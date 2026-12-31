// Git telemetry and integration helpers. Read-only by default; merge/push
// functions require explicit confirmation at the API layer and never force.

import { spawn } from 'node:child_process';
import { classifyTier, isProtectedPath, safeJsonParse, IGNORED_CHANGED_PREFIXES } from './util.mjs';

export function git(cwd, args, options = {}) {
  const timeout = options.timeout || 20_000;

  return new Promise((resolve) => {
    const child = spawn('git', args, { cwd, windowsHide: true });
    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code,
        signal,
        stdout,
        stderr,
        ok: code === 0,
        error: code === 0 ? null : (stderr || stdout || `git exit ${code}`).trim(),
      });
    };

    const timer = setTimeout(() => {
      try {
        child.kill('SIGKILL');
      } catch {
        /* ignore */
      }
      finish(null, 'timeout');
    }, timeout);

    child.stdout.on('data', (d) => {
      stdout += d.toString('utf8');
      if (stdout.length > 12_000_000) stdout = stdout.slice(-6_000_000);
    });
    child.stderr.on('data', (d) => {
      stderr += d.toString('utf8');
      if (stderr.length > 4_000_000) stderr = stderr.slice(-2_000_000);
    });
    child.on('error', (err) => {
      stderr += `\n${err.message}`;
      finish(-1, null);
    });
    child.on('close', (code, signal) => finish(code, signal));
  });
}

export function parseStatusZ(output) {
  const records = output.split('\0');
  const files = [];

  for (let i = 0; i < records.length; i += 1) {
    const rec = records[i];
    if (!rec) continue;
    const x = rec[0] || ' ';
    const y = rec[1] || ' ';
    if (x === '!' && y === '!') continue;

    let filePath = rec.slice(3);
    let original = null;

    if (x === 'R' || x === 'C') {
      original = records[i + 1] || null;
      i += 1;
    }

    files.push({
      path: filePath,
      original,
      status: `${x}${y}`,
      index: x,
      worktree: y,
    });
  }

  return files;
}

export async function repoStatus(cwd, options = {}) {
  const baseBranch = options.baseBranch || (await detectDefaultBranch(cwd));

  const root = await git(cwd, ['rev-parse', '--show-toplevel']);
  if (!root.ok) throw new Error(`Not a git repository: ${cwd}`);

  const branch = (await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim() || 'HEAD';
  const head = (await git(cwd, ['rev-parse', 'HEAD'])).stdout.trim();
  const status = await git(cwd, ['status', '--porcelain=v1', '-z', '-uall']);
  const changed = parseStatusZ(status.stdout).filter(
    (f) => !IGNORED_CHANGED_PREFIXES.some((prefix) => f.path.startsWith(prefix)),
  );
  const dirty = changed.length > 0;

  const last = await git(cwd, ['log', '-1', '--format=%H%x1f%ci%x1f%s']);
  const [lastHash, lastDate, lastSubject] = last.stdout.split('\x1f');

  let ahead = null;
  let behind = null;
  const upstream = await git(cwd, ['rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}']);
  if (upstream.ok) {
    const counts = await git(cwd, ['rev-list', '--count', '--left-right', '@{u}...HEAD']);
    const parts = counts.stdout.trim().split(/\s+/).map(Number);
    if (parts.length === 2 && parts.every(Number.isFinite)) {
      behind = parts[0];
      ahead = parts[1];
    }
  }

  const tags = (await git(cwd, ['tag', '--sort=-v:refname'])).stdout
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean)
    .slice(0, 10);

  const diffStat = (await git(cwd, ['diff', 'HEAD', '--stat'])).stdout.trim();
  const staged = (await git(cwd, ['diff', '--cached', '--name-only'])).stdout
    .split('\n')
    .map((s) => s.trim())
    .filter(Boolean);

  const paths = changed.map((f) => f.path);
  const protectedFiles = paths.filter(isProtectedPath);
  let tier = classifyTier(paths);
  if (await hasVersionBump(cwd, baseBranch)) tier = 'C';

  return {
    cwd,
    toplevel: root.stdout.trim(),
    branch,
    baseBranch,
    head,
    shortHead: head.slice(0, 8),
    dirty,
    changed,
    changedCount: changed.length,
    stagedCount: staged.length,
    unstagedCount: changed.filter((f) => f.worktree !== ' ' && f.worktree !== '?').length,
    untrackedCount: changed.filter((f) => f.status === '??').length,
    ahead,
    behind,
    lastCommit: lastHash
      ? { hash: lastHash, date: lastDate, subject: lastSubject || '' }
      : null,
    tags,
    diffStat,
    protectedFiles,
    tier,
  };
}

export async function detectDefaultBranch(cwd) {
  for (const branch of ['main', 'master']) {
    const check = await git(cwd, ['rev-parse', '--verify', `--quiet`, `${branch}`]);
    if (check.ok) return branch;
  }
  const current = await git(cwd, ['rev-parse', '--abbrev-ref', 'HEAD']);
  return current.ok ? current.stdout.trim() : 'main';
}

export async function hasVersionBump(cwd, baseBranch) {
  if (!baseBranch) return false;
  const base = await git(cwd, ['rev-parse', '--verify', '--quiet', baseBranch]);
  if (!base.ok) return false;
  const diff = await git(cwd, ['diff', `${baseBranch}...HEAD`, '--', 'package.json']);
  return /^\+\s*"version"\s*:/m.test(diff.stdout);
}

export async function fileDiff(cwd, filePath, options = {}) {
  const base = options.base || 'HEAD';
  const maxBytes = options.maxBytes || 600_000;
  const ls = await git(cwd, ['ls-files', '--error-unmatch', '--', filePath]);
  const untracked = !ls.ok;

  let result;
  if (untracked) {
    result = await git(cwd, ['diff', '--no-index', '--', '/dev/null', filePath]);
    if (result.code !== 0 && result.code !== 1) {
      return { path: filePath, text: '', untracked: true, truncated: false, bytes: 0, error: result.error };
    }
  } else {
    result = await git(cwd, ['diff', base, '--', filePath]);
    if (!result.ok) {
      return { path: filePath, text: '', untracked: false, truncated: false, bytes: 0, error: result.error };
    }
  }

  let text = result.stdout;
  const truncated = Buffer.byteLength(text) > maxBytes;
  if (truncated) text = text.slice(0, maxBytes);
  const finalText = truncated ? `${text}\n\n[truncated — showing the first ${maxBytes} bytes]` : text;

  return {
    path: filePath,
    text: finalText,
    untracked,
    truncated,
    bytes: Buffer.byteLength(finalText),
  };
}

export async function changedDiff(cwd, options = {}) {
  const maxBytes = options.maxBytes || 1_200_000;
  const status = await git(cwd, ['status', '--porcelain=v1', '-z', '-uall']);
  const all = parseStatusZ(status.stdout);
  const files = all.filter((f) => f.status !== '??' && !IGNORED_CHANGED_PREFIXES.some((prefix) => f.path.startsWith(prefix)));
  const untracked = all.filter((f) => f.status === '??' && !IGNORED_CHANGED_PREFIXES.some((prefix) => f.path.startsWith(prefix)));

  const tracked = await git(cwd, ['diff', 'HEAD', '--stat']);
  const diff = await git(cwd, ['diff', 'HEAD']);
  let text = diff.stdout;
  let truncated = Buffer.byteLength(text) > maxBytes;
  if (truncated) text = text.slice(0, maxBytes);

  return {
    tracked: {
      text: truncated ? `${text}\n\n[truncated]` : text,
      truncated,
      bytes: Buffer.byteLength(text),
    },
    untracked: untracked.map((f) => f.path),
    stat: tracked.stdout.trim(),
  };
}

export async function getMergeCandidates(cwd, tasks, options = {}) {
  const base = options.baseBranch || (await detectDefaultBranch(cwd));
  const candidates = [];

  for (const task of tasks) {
    if (!['done', 'review'].includes(task.status)) continue;
    if (!task.branch_name) continue;

    const exists = await git(cwd, ['show-ref', '--verify', '--quiet', `refs/heads/${task.branch_name}`]);
    if (!exists.ok) continue;

    const ahead = await git(cwd, ['rev-list', '--count', `${base}..${task.branch_name}`]);
    const behind = await git(cwd, ['rev-list', '--count', `${task.branch_name}..${base}`]);
    const aheadN = ahead.ok ? Number(ahead.stdout.trim()) || 0 : 0;
    const behindN = behind.ok ? Number(behind.stdout.trim()) || 0 : 0;
    if (aheadN === 0) continue;

    const files = (await git(cwd, ['diff', '--name-only', `${base}...${task.branch_name}`])).stdout
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

    const stat = (await git(cwd, ['diff', '--shortstat', `${base}...${task.branch_name}`])).stdout.trim();

    const latestRun = task.runs?.length
      ? [...task.runs].sort((a, b) => new Date(a.startedIso || 0) - new Date(b.startedIso || 0)).at(-1)
      : null;

    candidates.push({
      taskId: task.id,
      title: task.title,
      branch: task.branch_name,
      status: task.status,
      assignee: task.assignee,
      ahead: aheadN,
      behind: behindN,
      files,
      fileCount: files.length,
      stat,
      protectedFiles: files.filter(isProtectedPath),
      tier: classifyTier(files),
      latestRun: latestRun
        ? {
            status: latestRun.status,
            outcome: latestRun.outcome,
            endedIso: latestRun.endedIso,
            durationMs: latestRun.durationMs,
            error: latestRun.error,
          }
        : null,
    });
  }

  return candidates;
}

export async function mergeBranch({ cwd, branch, title, taskId }) {
  const status = await repoStatus(cwd);
  if (status.dirty) {
    return { ok: false, code: 'dirty', error: 'Main working tree has uncommitted changes. Commit or stash them before merging.' };
  }
  if (status.branch !== 'main') {
    return { ok: false, code: 'wrong-branch', error: `Expected main to be checked out, currently on "${status.branch}".` };
  }

  const result = await git(cwd, [
    'merge',
    '--no-ff',
    '--no-edit',
    '-m',
    `Merge task ${taskId}: ${title}`,
    branch,
  ]);

  if (!result.ok) {
    const conflict = /conflict|automatic merge failed/i.test(`${result.stdout}\n${result.stderr}`);
    return {
      ok: false,
      code: conflict ? 'conflict' : 'merge-failed',
      error: `${result.stdout}\n${result.stderr}`.trim(),
    };
  }

  if (/Already up to date\./i.test(result.stdout)) {
    return { ok: true, alreadyMerged: true, mergeCommit: status.head };
  }

  const head = await git(cwd, ['rev-parse', 'HEAD']);
  return { ok: true, mergeCommit: head.stdout.trim() };
}

export async function revertMerge({ cwd, mergeCommit }) {
  const status = await repoStatus(cwd);
  if (status.dirty) {
    return { ok: false, code: 'dirty', error: 'Main working tree has uncommitted changes.' };
  }
  const result = await git(cwd, ['revert', '-m', '1', '--no-edit', mergeCommit]);
  if (!result.ok) {
    return { ok: false, code: 'revert-conflict', error: `${result.stdout}\n${result.stderr}`.trim() };
  }
  return { ok: true };
}

export async function pushMain({ cwd, timeout = 120_000 } = {}) {
  const result = await git(cwd, ['push', 'origin', 'main'], { timeout });
  if (!result.ok) {
    return { ok: false, error: `${result.stdout}\n${result.stderr}`.trim() };
  }
  return { ok: true, output: result.stdout.trim() };
}

export async function headCommit(cwd) {
  const result = await git(cwd, ['rev-parse', 'HEAD']);
  return result.ok ? result.stdout.trim() : null;
}
