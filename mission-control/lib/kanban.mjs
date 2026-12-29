// Thin wrapper around the Hermes CLI. All kanban mutations go through the
// official CLI so board semantics (claims, leases, events) stay authoritative.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { BOARD_SLUG, PROJECT_SLUG, RUNTIME_DIR, safeJsonParse } from './util.mjs';
import { listTasksFromDb, showTaskFromDb, taskLogFromDisk, agentsFromDb } from './kanbanDb.mjs';

const CANDIDATES = [
  process.env.HERMES_BIN,
  process.env.HERMES_EXECUTABLE,
  process.platform === 'win32'
    ? path.join(process.env.LOCALAPPDATA || '', 'hermes/hermes-agent/.hermes/bin/hermes.exe')
    : null,
  process.env.HERMES_HOME
    ? path.join(process.env.HERMES_HOME, 'hermes-agent/.hermes/bin/hermes.exe')
    : null,
  path.join(os.homedir(), '.local/bin/hermes'),
  'hermes',
].filter(Boolean);

export function resolveHermes() {
  for (const candidate of CANDIDATES) {
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      /* try next */
    }
  }
  return 'hermes';
}

export function hermes(args = [], options = {}) {
  const bin = resolveHermes();
  const timeout = options.timeout || 30_000;

  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(bin, args, {
        cwd: options.cwd,
        env: process.env,
        windowsHide: true,
      });
    } catch (err) {
      resolve({ code: -1, stdout: '', stderr: '', ok: false, error: err.message });
      return;
    }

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
        error: code === 0 ? null : (stderr || stdout || `exit ${code}`).trim(),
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
      if (stdout.length > 4_000_000) stdout = stdout.slice(-2_000_000);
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

export function kanban(args, options = {}) {
  return hermes(['kanban', '--board', BOARD_SLUG, ...args], options);
}

export function isoFromSeconds(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000).toISOString();
}

export function normalizeRun(run) {
  if (!run) return null;
  const startedAt = isoFromSeconds(run.started_at);
  const endedAt = isoFromSeconds(run.ended_at);
  return {
    ...run,
    startedIso: startedAt,
    endedIso: endedAt,
    durationMs: startedAt && endedAt ? new Date(endedAt).getTime() - new Date(startedAt).getTime() : null,
    metadata: safeJsonParse(run.metadata, run.metadata),
  };
}

export function normalizeComment(comment) {
  if (!comment) return comment;
  return {
    ...comment,
    iso: new Date(Number(comment.created_at) * 1000).toISOString(),
  };
}

export function normalizeEvent(event) {
  if (!event) return event;
  return {
    ...event,
    iso: new Date(Number(event.created_at) * 1000).toISOString(),
    payload: safeJsonParse(event.payload, event.payload),
  };
}

export async function listTasks() {
  return listTasksFromDb();
}

export async function showTask(taskId) {
  return showTaskFromDb(taskId);
}

export async function taskLog(taskId, tail = 24000) {
  return taskLogFromDisk(taskId, tail);
}

export async function createTask({
  title,
  body,
  priority = 2,
  branch,
  assignee = 'default',
}) {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  const bodyFile = path.join(RUNTIME_DIR, 'tmp', `task-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.md`);
  fs.writeFileSync(bodyFile, body, 'utf8');

  try {
    const args = [
      'create',
      title,
      '--body-file',
      bodyFile,
      '--assignee',
      assignee,
      '--project',
      PROJECT_SLUG,
      '--workspace',
      'worktree',
      '--branch',
      branch,
      '--priority',
      String(priority),
      '--json',
    ];
    const result = await kanban(args, { timeout: 30_000 });
    if (!result.ok) throw new Error(result.error || 'kanban create failed');
    return JSON.parse(result.stdout);
  } finally {
    fs.rmSync(bodyFile, { force: true });
  }
}

export async function addComment(taskId, body, author = 'mission-control') {
  const result = await kanban(['comment', taskId, '--author', author, body], { timeout: 20_000 });
  if (!result.ok) throw new Error(result.error || 'comment failed');
  return result.stdout.trim();
}

export async function setTaskStatus(taskId, action, options = {}) {
  const args = [];
  switch (action) {
    case 'complete':
      args.push('complete', taskId);
      if (options.summary) args.push('--summary', options.summary);
      if (options.result) args.push('--result', options.result);
      if (options.metadata) args.push('--metadata', JSON.stringify(options.metadata));
      break;
    case 'block':
      args.push('block', taskId);
      if (options.kind) args.push('--kind', options.kind);
      if (options.reason) args.push(options.reason);
      break;
    case 'review':
      args.push('request-review', taskId);
      if (options.summary) args.push('--summary', options.summary);
      if (options.reviewer) args.push('--reviewer', options.reviewer);
      break;
    case 'promote':
      args.push('promote', taskId, '--reason', options.reason || 'promoted from mission control', '--json');
      break;
    case 'reclaim':
      args.push('reclaim', taskId, '--reason', options.reason || 'reclaimed from mission control');
      break;
    case 'assign':
      args.push('assign', taskId, options.profile || 'default');
      break;
    default:
      throw new Error(`Unknown status action: ${action}`);
  }

  const result = await kanban(args, { timeout: 30_000 });
  if (!result.ok) throw new Error(result.error || `${action} failed`);
  return { ok: true, stdout: result.stdout.trim(), data: safeJsonParse(result.stdout, null) };
}

export async function dispatch(max = 1) {
  const result = await kanban(['dispatch', '--max', String(max), '--json'], { timeout: 60_000 });
  if (!result.ok) throw new Error(result.error || 'dispatch failed');
  return JSON.parse(result.stdout);
}

export async function agents() {
  return agentsFromDb();
}
