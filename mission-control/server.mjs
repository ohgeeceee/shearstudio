// Shear Mission Control — local control plane for the shearstudio repo and
// the Hermes kanban board. Binds to 127.0.0.1 by default.

import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  ROOT,
  RUNTIME_DIR,
  REPO_PATH,
  BOARD_SLUG,
  PROJECT_SLUG,
  ensureDirs,
  nowIso,
  escapeHtml,
} from './lib/util.mjs';
import {
  listTasks,
  showTask,
  taskLog,
  createTask,
  addComment,
  setTaskStatus,
  dispatch,
  agents,
  resolveHermes,
} from './lib/kanban.mjs';
import {
  repoStatus,
  fileDiff,
  changedDiff,
  getMergeCandidates,
  mergeBranch,
  revertMerge,
  pushMain,
  headCommit,
} from './lib/repo.mjs';
import { startVerify, startInstall, getRun, listRuns, checkLog } from './lib/verify.mjs';
import { getReleaseInfo } from './lib/release.mjs';

const PUBLIC_DIR = path.join(ROOT, 'public');
const BOARD_TTL_MS = 2000;
const HOST_ALLOWED = /^(?:127\.0\.0\.1|localhost|\[::1\])(?::\d+)?$/;

let boardCache = { at: 0, data: null };
let liteCache = { at: 0, data: null };

ensureDirs();

function isTrustedRequest(req) {
  const host = String(req.headers.host || '');
  if (!HOST_ALLOWED.test(host)) return false;

  const origin = req.headers.origin;
  if (origin) {
    try {
      return new URL(origin).host === host;
    } catch {
      return false;
    }
  }

  const site = req.headers['sec-fetch-site'];
  if (site && site !== 'same-origin' && site !== 'none') return false;
  return true;
}

function greenForHead(head) {
  if (!head) return null;
  return (
    listRuns(200).find(
      (run) => run.kind === 'verify' && run.status === 'passed' && run.head === head,
    ) || null
  );
}

function sendJson(res, status, data) {
  const body = JSON.stringify(data, null, 2);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(body);
}

function sendText(res, status, text, contentType = 'text/plain; charset=utf-8') {
  res.writeHead(status, {
    'Content-Type': contentType,
    'Cache-Control': 'no-store',
  });
  res.end(text);
}

async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 1_000_000) throw new Error('Request body too large (max 1 MB).');
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  return text ? JSON.parse(text) : {};
}

function diagnoseTask(task, detail, log, runs) {
  const text = log || '';
  const lower = text.toLowerCase();
  const sorted = [...(runs || [])].sort(
    (a, b) => new Date(b.startedIso || 0).getTime() - new Date(a.startedIso || 0).getTime(),
  );
  const latest = sorted[0] || null;

  if (/402|credits exhausted|no nous account/i.test(lower)) {
    return {
      kind: 'credits',
      severity: 'error',
      title: 'Worker stopped: billing/credits',
      detail:
        'The worker hit HTTP 402 (insufficient credits or no Nous login). The task was requeued or its claim may be stale. Sign in / add credits, then reclaim and re-dispatch.',
      action: 'reclaim',
      latestRun: latest?.status || null,
    };
  }

  if (/rate\.limit|quota wall|rc=75/i.test(lower)) {
    return {
      kind: 'rate_limit',
      severity: 'warn',
      title: 'Rate limited / quota wall',
      detail:
        'The worker hit a quota wall and was requeued without counting a failure. Wait for the window, then re-dispatch or promote the task.',
      action: 'promote',
      latestRun: latest?.status || null,
    };
  }

  if (task.status === 'running' && latest?.status === 'running' && /\[kanban-worker-exit\]/.test(text)) {
    return {
      kind: 'stale',
      severity: 'error',
      title: 'Running but worker exited',
      detail:
        'The task is marked running but its log contains a worker exit. Reclaim the stale claim so the dispatcher can reassign it, then re-run.',
      action: 'reclaim',
      latestRun: latest.status,
    };
  }

  if (task.status === 'blocked') {
    return {
      kind: 'blocked',
      severity: 'warn',
      title: 'Blocked',
      detail: 'This task needs a human decision or an unmet dependency.',
      action: null,
      latestRun: latest?.status || null,
    };
  }

  if (task.status === 'ready' && latest && ['failed', 'rate_limited', 'crashed', 'timed_out', 'spawn_failed'].includes(latest.status)) {
    return {
      kind: 'retry',
      severity: 'warn',
      title: 'Previous attempt failed',
      detail: `Last run: ${latest.status}${latest.error ? ` — ${latest.error}` : ''}. Promote/re-dispatch when ready.`,
      action: 'promote',
      latestRun: latest.status,
    };
  }

  return null;
}

function liteIssue(task) {
  const failure = String(task.last_failure_error || '');
  if (/402|credits exhausted|no nous account/i.test(failure)) {
    return {
      kind: 'credits',
      severity: 'error',
      title: 'Worker stopped: billing/credits',
      detail: 'The worker hit HTTP 402 (insufficient credits or no Nous login). Reclaim the claim, sign in / add credits, then re-dispatch.',
      action: 'reclaim',
    };
  }
  if (/rate\.limit|quota wall|rc=75/i.test(failure)) {
    return {
      kind: 'rate_limit',
      severity: 'warn',
      title: 'Rate limited / quota wall',
      detail: 'The worker hit a quota wall and was requeued without counting a failure. Wait for the window, then re-dispatch or promote.',
      action: 'promote',
    };
  }
  if (task.status === 'blocked') {
    return {
      kind: 'blocked',
      severity: 'warn',
      title: 'Blocked',
      detail: failure || 'This task needs a human decision or an unmet dependency.',
      action: null,
    };
  }
  if (failure) {
    return {
      kind: 'retry',
      severity: 'warn',
      title: 'Last attempt failed',
      detail: failure,
      action: 'promote',
    };
  }
  return null;
}

async function getBoardData(force = false, lite = false) {
  const cache = lite ? liteCache : boardCache;
  if (!force && cache.data && Date.now() - cache.at < BOARD_TTL_MS) {
    return cache.data;
  }

  const [tasks, repo] = await Promise.all([
    listTasks().catch((error) => []),
    repoStatus(REPO_PATH).catch(() => null),
  ]);

  const detailed = [];
  for (const task of tasks.slice(0, 60)) {
    if (lite) {
      detailed.push({
        ...task,
        runs: task.runs || [],
        comments: [],
        events: [],
        logTail: '',
        issue: liteIssue(task),
      });
      continue;
    }

    const [detail, log] = await Promise.all([
      showTask(task.id).catch(() => null),
      taskLog(task.id, 6000).catch(() => ''),
    ]);
    const runs = detail?.runs || task.runs || [];
    detailed.push({
      ...task,
      runs,
      comments: detail?.comments || [],
      events: detail?.events || [],
      logTail: log,
      issue: diagnoseTask(task, detail, log, runs),
    });
  }

  const data = {
    board: BOARD_SLUG,
    project: PROJECT_SLUG,
    repo,
    tasks: detailed,
    fetchedAt: nowIso(),
  };
  if (lite) liteCache = { at: Date.now(), data };
  else boardCache = { at: Date.now(), data };
  return data;
}

function statusCounts(tasks) {
  const statuses = ['triage', 'todo', 'ready', 'running', 'review', 'blocked', 'done'];
  const counts = Object.fromEntries(statuses.map((s) => [s, 0]));
  for (const task of tasks) counts[task.status] = (counts[task.status] || 0) + 1;
  return counts;
}

function taskSummary(task) {
  return {
    id: task.id,
    title: task.title,
    status: task.status,
    priority: task.priority,
    assignee: task.assignee,
    branch: task.branch_name,
    tier: task.tier,
    lane: task.lane,
    createdAt: task.createdIso || null,
    startedIso: task.startedIso || null,
    completedIso: task.completedIso || null,
    latestRun: task.runs?.length
      ? [...task.runs].sort((a, b) => new Date(b.startedIso || 0) - new Date(a.startedIso || 0))[0]
      : null,
    runs: task.runs || [],
    issue: task.issue || null,
  };
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
};

function serveStatic(req, res, pathname) {
  const rel = pathname === '/' ? '/index.html' : pathname;
  const file = path.join(PUBLIC_DIR, rel);
  if (!file.startsWith(PUBLIC_DIR)) {
    sendText(res, 404, 'Not found');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) {
      sendText(res, 404, 'Not found');
      return;
    }
    res.writeHead(200, {
      'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
      'Cache-Control': 'no-cache',
    });
    res.end(data);
  });
}

async function handleApi(req, res, url) {
  const method = req.method || 'GET';
  const pathname = url.pathname;

  if (method === 'POST') {
    if (!String(req.headers['content-type'] || '').toLowerCase().includes('application/json')) {
      return sendJson(res, 415, { ok: false, error: 'Content-Type must be application/json.' });
    }
    if (!isTrustedRequest(req)) {
      return sendJson(res, 403, { ok: false, error: 'Untrusted origin or host.' });
    }
  }

  if (method === 'GET' && pathname === '/api/health') {
    return sendJson(res, 200, {
      ok: true,
      service: 'shear-mission-control',
      time: nowIso(),
      repo: REPO_PATH,
      board: BOARD_SLUG,
      project: PROJECT_SLUG,
      hermes: resolveHermes(),
      runtime: RUNTIME_DIR,
    });
  }

  if (method === 'GET' && pathname === '/api/overview') {
    const board = await getBoardData(false, true);
    const runs = listRuns(30);
    const latestVerify = runs.find((r) => r.kind === 'verify') || null;
    const alerts = board.tasks
      .filter((t) => t.issue)
      .map((t) => ({ ...t.issue, taskId: t.id, title: t.title, status: t.status }));
    const mergeCandidateCount = board.tasks.filter(
      (t) => ['done', 'review'].includes(t.status) && t.branch_name,
    ).length;
    return sendJson(res, 200, {
      ok: true,
      board: BOARD_SLUG,
      repo: board.repo,
      counts: statusCounts(board.tasks),
      activeCount: board.tasks.filter((t) => ['ready', 'running', 'review'].includes(t.status)).length,
      alerts,
      latestVerify,
      recentTasks: board.tasks.slice(0, 8).map(taskSummary),
      mergeCandidateCount,
    });
  }

  if (method === 'GET' && pathname === '/api/board') {
    const board = await getBoardData();
    return sendJson(res, 200, { ok: true, ...board });
  }

  if (method === 'GET' && pathname === '/api/agents') {
    const [rows, board] = await Promise.all([agents().catch(() => []), getBoardData(true)]);
    const tasks = board.tasks;
    const list = rows.length
      ? rows
      : [...new Set(tasks.map((t) => t.assignee).filter(Boolean))].map((name) => ({ name, onDisk: 'yes', counts: '—' }));

    const enriched = list.map((row) => {
      const mine = tasks.filter((t) => (t.assignee || 'unassigned') === row.name);
      const active = mine.filter((t) => ['ready', 'running', 'review'].includes(t.status));
      const completed = mine.filter((t) => t.status === 'done').length;
      const allRuns = mine.flatMap((t) => t.runs || []);
      const latest = allRuns.sort(
        (a, b) => new Date(b.startedIso || 0).getTime() - new Date(a.startedIso || 0).getTime(),
      )[0];
      return {
        ...row,
        taskCount: mine.length,
        activeCount: active.length,
        completedCount: completed,
        latestRun: latest
          ? { status: latest.status, outcome: latest.outcome, startedIso: latest.startedIso, error: latest.error }
          : null,
        activeTasks: active.map(taskSummary),
      };
    });

    return sendJson(res, 200, { ok: true, agents: enriched, tasks: tasks.map(taskSummary) });
  }

  if (method === 'GET' && pathname === '/api/repo') {
    const [repo, diff] = await Promise.all([repoStatus(REPO_PATH), changedDiff(REPO_PATH)]);
    return sendJson(res, 200, { ok: true, repo, trackedDiff: diff.tracked, untracked: diff.untracked, stat: diff.stat });
  }

  if (method === 'GET' && pathname === '/api/diff') {
    const filePath = url.searchParams.get('path') || '';
    if (!filePath) return sendJson(res, 400, { ok: false, error: 'Missing ?path=' });
    const base = url.searchParams.get('base') || 'HEAD';
    const diff = await fileDiff(REPO_PATH, filePath, { base });
    return sendJson(res, 200, { ok: true, ...diff });
  }

  if (method === 'GET' && pathname === '/api/verify') {
    const runs = listRuns(30);
    return sendJson(res, 200, {
      ok: true,
      latest: runs.find((r) => r.kind === 'verify') || null,
      latestInstall: runs.find((r) => r.kind === 'install') || null,
      runs,
    });
  }

  if (method === 'POST' && pathname === '/api/verify') {
    const body = await readBody(req).catch(() => ({}));
    const started = await startVerify({ cwd: REPO_PATH, label: body.label || 'main', trigger: 'ui' });
    if (!started.ok) {
      return sendJson(res, 409, { ok: false, code: started.code, error: started.error, existing: started.existing });
    }
    return sendJson(res, 202, { ok: true, run: started.run });
  }

  if (method === 'POST' && pathname === '/api/install') {
    const body = await readBody(req).catch(() => ({}));
    const started = await startInstall({ cwd: REPO_PATH, trigger: 'ui' });
    if (!started.ok) {
      return sendJson(res, 409, { ok: false, code: started.code, error: started.error, existing: started.existing });
    }
    return sendJson(res, 202, { ok: true, run: started.run });
  }

  const verifyMatch = pathname.match(/^\/api\/verify\/([A-Za-z0-9_-]+)$/);
  if (method === 'GET' && verifyMatch) {
    const run = getRun(verifyMatch[1]);
    if (!run) return sendJson(res, 404, { ok: false, error: 'Run not found' });
    return sendJson(res, 200, { ok: true, run });
  }

  const logMatch = pathname.match(/^\/api\/verify\/([A-Za-z0-9_-]+)\/log\/([A-Za-z0-9_-]+)$/);
  if (method === 'GET' && logMatch) {
    const text = checkLog(logMatch[1], logMatch[2]);
    if (text === null) return sendJson(res, 404, { ok: false, error: 'Run or check log not found' });
    return sendText(res, 200, text);
  }

  if (method === 'GET' && pathname === '/api/integration') {
    const board = await getBoardData(true);
    const [repo, candidates] = await Promise.all([
      repoStatus(REPO_PATH),
      getMergeCandidates(REPO_PATH, board.tasks),
    ]);
    return sendJson(res, 200, {
      ok: true,
      repo,
      candidates,
      defaultBranch: repo.baseBranch,
      latestVerify: listRuns(10).find((r) => r.kind === 'verify') || null,
    });
  }

  if (method === 'POST' && pathname === '/api/merge') {
    const body = await readBody(req).catch(() => ({}));
    if (body.confirm !== true) {
      return sendJson(res, 400, { ok: false, error: 'Explicit confirmation required.' });
    }
    const board = await getBoardData(true);
    const task = board.tasks.find((t) => t.id === body.taskId);
    if (!task) return sendJson(res, 404, { ok: false, error: 'Task not found' });
    if (!['done', 'review'].includes(task.status)) {
      return sendJson(res, 409, { ok: false, error: `Task is "${task.status}", not done/review.` });
    }
    if (!task.branch_name) return sendJson(res, 400, { ok: false, error: 'Task has no branch.' });

    const candidate = (await getMergeCandidates(REPO_PATH, board.tasks)).find((c) => c.taskId === task.id);
    if (candidate?.protectedFiles?.length) {
      return sendJson(res, 409, {
        ok: false,
        code: 'protected-paths',
        error: `Branch touches protected paths: ${candidate.protectedFiles.join(', ')}. Resolve or reassign them before merging.`,
        protectedFiles: candidate.protectedFiles,
      });
    }

    const merge = await mergeBranch({
      cwd: REPO_PATH,
      branch: task.branch_name,
      title: task.title,
      taskId: task.id,
    });
    if (!merge.ok) {
      return sendJson(res, 409, { ok: false, ...merge });
    }

    const verify = await startVerify({ cwd: REPO_PATH, label: `merge:${task.id}`, trigger: 'merge' });
    const head = await headCommit(REPO_PATH);
    const green = greenForHead(head);
    return sendJson(res, 202, {
      ok: true,
      merge,
      verifyStarted: verify.ok,
      verifyRun: verify.ok ? verify.run : null,
      verifyError: verify.ok ? null : verify.error,
      gate: { head, greenId: green?.id || null, required: true },
    });
  }

  if (method === 'POST' && pathname === '/api/merge/revert') {
    const body = await readBody(req).catch(() => ({}));
    if (body.confirm !== true || !body.mergeCommit) {
      return sendJson(res, 400, { ok: false, error: 'Confirmation and merge commit are required.' });
    }
    const result = await revertMerge({ cwd: REPO_PATH, mergeCommit: body.mergeCommit });
    return sendJson(res, result.ok ? 200 : 409, { ok: result.ok, ...result });
  }

  if (method === 'POST' && pathname === '/api/merge/push') {
    const body = await readBody(req).catch(() => ({}));
    if (body.confirm !== true) {
      return sendJson(res, 400, { ok: false, error: 'Explicit confirmation required.' });
    }
    const status = await repoStatus(REPO_PATH);
    if (status.dirty) {
      return sendJson(res, 409, {
        ok: false,
        code: 'dirty',
        error: 'Main working tree has uncommitted changes. Commit or stash them before pushing.',
      });
    }
    const head = await headCommit(REPO_PATH);
    const green = greenForHead(head);
    if (!green) {
      return sendJson(res, 409, {
        ok: false,
        code: 'no-green-gate',
        error: `No passing verification run for HEAD ${head?.slice(0, 7) || 'unknown'}. Merge and run the gate before pushing.`,
        head,
        latest: listRuns(10).find((run) => run.kind === 'verify') || null,
      });
    }
    const result = await pushMain({ cwd: REPO_PATH });
    return sendJson(res, result.ok ? 200 : 500, { ok: result.ok, ...result });
  }

  if (method === 'GET' && pathname === '/api/release') {
    const info = await getReleaseInfo(REPO_PATH);
    return sendJson(res, 200, { ok: true, ...info });
  }

  if (method === 'POST' && pathname === '/api/tasks') {
    const body = await readBody(req).catch(() => ({}));
    const title = String(body.title || '').trim();
    const text = String(body.body || '').trim();
    if (!title) return sendJson(res, 400, { ok: false, error: 'Title is required.' });
    if (!text) return sendJson(res, 400, { ok: false, error: 'Mission body is required.' });

    const branch = String(body.branch || `wt/mc-${Date.now().toString(36)}`).trim();
    const priority = Number.isFinite(Number(body.priority)) ? Number(body.priority) : 2;
    const assignee = String(body.assignee || 'default').trim() || 'default';

    try {
      const task = await createTask({ title, body: text, priority, branch, assignee });
      return sendJson(res, 201, { ok: true, task });
    } catch (error) {
      return sendJson(res, 400, { ok: false, error: error.message });
    }
  }

  const taskMatch = pathname.match(/^\/api\/tasks\/([A-Za-z0-9_-]+)$/);
  if (method === 'GET' && taskMatch) {
    try {
      const detail = await showTask(taskMatch[1]);
      const log = await taskLog(taskMatch[1], 30000).catch(() => '');
      const runs = detail.runs || [];
      return sendJson(res, 200, {
        ok: true,
        ...detail,
        logTail: log,
        issue: diagnoseTask(detail.task, detail, log, runs),
      });
    } catch (error) {
      return sendJson(res, 404, { ok: false, error: error.message });
    }
  }

  const taskLogMatch = pathname.match(/^\/api\/tasks\/([A-Za-z0-9_-]+)\/log$/);
  if (method === 'GET' && taskLogMatch) {
    try {
      const text = await taskLog(taskLogMatch[1], 40000);
      return sendText(res, 200, text);
    } catch (error) {
      return sendText(res, 502, `Log unavailable: ${error.message}`);
    }
  }

  const commentMatch = pathname.match(/^\/api\/tasks\/([A-Za-z0-9_-]+)\/comment$/);
  if (method === 'POST' && commentMatch) {
    const body = await readBody(req).catch(() => ({}));
    const text = String(body.body || '').trim();
    if (!text) return sendJson(res, 400, { ok: false, error: 'Comment body is required.' });
    try {
      await addComment(commentMatch[1], text, body.author || 'mission-control');
      return sendJson(res, 200, { ok: true });
    } catch (error) {
      return sendJson(res, 502, { ok: false, error: error.message });
    }
  }

  const statusMatch = pathname.match(/^\/api\/tasks\/([A-Za-z0-9_-]+)\/status$/);
  if (method === 'POST' && statusMatch) {
    const body = await readBody(req).catch(() => ({}));
    const action = String(body.action || '');
    const allowed = ['complete', 'block', 'review', 'promote', 'reclaim', 'assign'];
    if (!allowed.includes(action)) return sendJson(res, 400, { ok: false, error: `Unknown action: ${action}` });
    try {
      const result = await setTaskStatus(statusMatch[1], action, body);
      return sendJson(res, 200, { ok: true, ...result });
    } catch (error) {
      return sendJson(res, 502, { ok: false, error: error.message });
    }
  }

  if (method === 'POST' && pathname === '/api/dispatch') {
    const body = await readBody(req).catch(() => ({}));
    const max = Math.max(1, Math.min(10, Number(body.max) || 1));
    try {
      const result = await dispatch(max);
      return sendJson(res, 200, { ok: true, ...result });
    } catch (error) {
      return sendJson(res, 502, { ok: false, error: error.message });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url, `http://${req.headers.host || '127.0.0.1'}`);
    if (url.pathname.startsWith('/api/')) {
      await handleApi(req, res, url);
      return;
    }
    if (req.method === 'GET' || req.method === 'HEAD') {
      return serveStatic(req, res, url.pathname);
    }
    sendText(res, 405, 'Method not allowed');
  } catch (error) {
    if (error?.message === 'Request body too large (max 1 MB).') {
      return sendJson(res, 413, { ok: false, error: error.message });
    }
    console.error('[mission-control] error:', error);
    if (!res.headersSent) sendJson(res, 500, { ok: false, error: error.message });
    else res.end();
  }
});

const port = Number(process.env.MC_PORT || 4310);
const host = process.env.MC_HOST || '127.0.0.1';

server.listen(port, host, () => {
  console.log('');
  console.log('  Shear Mission Control');
  console.log('  ─────────────────────');
  console.log(`  URL      http://${host}:${port}`);
  console.log(`  Repo     ${REPO_PATH}`);
  console.log(`  Board    ${BOARD_SLUG} (${PROJECT_SLUG})`);
  console.log(`  Hermes   ${resolveHermes()}`);
  console.log('  Local-only. Do not expose this port to an untrusted network.');
  console.log('');
});

for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 3000).unref();
  });
}
