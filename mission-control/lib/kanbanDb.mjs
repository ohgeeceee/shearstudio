// Read the kanban board directly from its SQLite DB. The Hermes CLI takes
// ~2.8s per invocation, which is too slow for live polling; writes still go
// through the CLI so claim/lease semantics stay authoritative.

import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { BOARD_SLUG, parseLane, parseTier, safeJsonParse } from './util.mjs';

function candidates() {
  const home = process.env.HERMES_HOME || path.join(os.homedir(), '.hermes');
  const local = process.env.LOCALAPPDATA
    ? path.join(process.env.LOCALAPPDATA, 'hermes')
    : path.join(os.homedir(), '.hermes');
  return [
    process.env.MC_KANBAN_DB,
    path.join(home, 'kanban/boards', BOARD_SLUG, 'kanban.db'),
    path.join(local, 'kanban/boards', BOARD_SLUG, 'kanban.db'),
    path.join(os.homedir(), '.hermes/kanban/boards', BOARD_SLUG, 'kanban.db'),
  ].filter(Boolean);
}

export function findKanbanDb() {
  for (const candidate of candidates()) {
    try {
      if (fs.existsSync(candidate)) return path.resolve(candidate);
    } catch {
      /* try next */
    }
  }
  throw new Error(`Kanban database not found for board "${BOARD_SLUG}". Set MC_KANBAN_DB.`);
}

let db = null;

function getDb() {
  if (db) return db;
  const file = findKanbanDb();
  try {
    db = new DatabaseSync(file, { readOnly: true });
  } catch {
    db = new DatabaseSync(file);
    db.exec('PRAGMA query_only = ON');
  }
  return db;
}

function isoSeconds(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return null;
  return new Date(n * 1000).toISOString();
}

function normalizeTask(row) {
  if (!row) return null;
  return {
    ...row,
    createdIso: isoSeconds(row.created_at),
    startedIso: isoSeconds(row.started_at),
    completedIso: isoSeconds(row.completed_at),
    tier: parseTier(row.body || ''),
    lane: parseLane(row.body || ''),
  };
}

function normalizeRun(row) {
  if (!row) return row;
  const startedIso = isoSeconds(row.started_at);
  const endedIso = isoSeconds(row.ended_at);
  return {
    ...row,
    startedIso,
    endedIso,
    durationMs: startedIso && endedIso ? new Date(endedIso).getTime() - new Date(startedIso).getTime() : null,
    metadata: safeJsonParse(row.metadata, row.metadata),
  };
}

function normalizeComment(row) {
  if (!row) return row;
  return { ...row, iso: isoSeconds(row.created_at) };
}

function normalizeEvent(row) {
  if (!row) return row;
  return {
    ...row,
    iso: isoSeconds(row.created_at),
    payload: safeJsonParse(row.payload, row.payload),
  };
}

export function listTasksFromDb() {
  const rows = getDb()
    .prepare('SELECT * FROM tasks ORDER BY priority ASC, created_at ASC')
    .all();
  return rows.map(normalizeTask);
}

export function showTaskFromDb(taskId) {
  const db = getDb();
  const task = normalizeTask(db.prepare('SELECT * FROM tasks WHERE id = ?').get(taskId));
  if (!task) throw new Error(`Task not found: ${taskId}`);

  const runs = db.prepare('SELECT * FROM task_runs WHERE task_id = ? ORDER BY id ASC').all(taskId).map(normalizeRun);
  const comments = db.prepare('SELECT * FROM task_comments WHERE task_id = ? ORDER BY id ASC').all(taskId).map(normalizeComment);
  const events = db.prepare('SELECT * FROM task_events WHERE task_id = ? ORDER BY id ASC').all(taskId).map(normalizeEvent);
  const parents = db.prepare('SELECT parent_id FROM task_links WHERE child_id = ?').all(taskId).map((r) => r.parent_id);
  const children = db.prepare('SELECT child_id FROM task_links WHERE parent_id = ?').all(taskId).map((r) => r.child_id);

  return {
    task,
    latest_summary: null,
    parents,
    children,
    comments,
    events,
    runs,
  };
}

export function taskLogFromDisk(taskId, tail = 24000) {
  const logDir = path.join(path.dirname(findKanbanDb()), 'logs');
  const file = path.join(logDir, `${taskId}.log`);
  try {
    const stat = fs.statSync(file);
    const start = Math.max(0, stat.size - tail);
    return fs.readFileSync(file, 'utf8').slice(start);
  } catch {
    return '';
  }
}

export function agentsFromDb() {
  const rows = getDb()
    .prepare('SELECT assignee, COUNT(*) AS count FROM tasks GROUP BY assignee ORDER BY count DESC')
    .all();
  return rows.map((row) => ({
    name: row.assignee || 'unassigned',
    onDisk: 'yes',
    counts: `${row.count} task(s)`,
  }));
}
