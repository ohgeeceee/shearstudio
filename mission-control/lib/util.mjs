// Shared helpers for Shear Mission Control. No dependencies.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const LIB_DIR = path.dirname(fileURLToPath(import.meta.url));

export const ROOT = process.env.MC_ROOT
  ? path.resolve(process.env.MC_ROOT)
  : path.resolve(LIB_DIR, '..');

export const RUNTIME_DIR = process.env.MC_RUNTIME
  ? path.resolve(process.env.MC_RUNTIME)
  : path.join(ROOT, 'runtime');

export const REPO_PATH = process.env.MC_REPO
  ? path.resolve(process.env.MC_REPO)
  : path.resolve(ROOT, '..');

export const BOARD_SLUG = process.env.MC_BOARD || 'shearstudio';
export const PROJECT_SLUG = process.env.MC_PROJECT || 'shear-studio';

export const PROTECTED_PATHS = [
  'src/types/shear.ts',
  'AGENTS.md',
  'LICENSE',
  '.github/workflows/',
];

export const IGNORED_CHANGED_PREFIXES = [
  'mission-control/runtime/',
  '.worktrees/',
  'node_modules/',
  'dist/',
];

export function ensureDirs() {
  fs.mkdirSync(RUNTIME_DIR, { recursive: true });
  fs.mkdirSync(path.join(RUNTIME_DIR, 'runs'), { recursive: true });
  fs.mkdirSync(path.join(RUNTIME_DIR, 'logs'), { recursive: true });
  fs.mkdirSync(path.join(RUNTIME_DIR, 'tmp'), { recursive: true });
}

export function nowIso(date = new Date()) {
  return date.toISOString();
}

export function stamp(date = new Date()) {
  return date.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
}

export function shortId(len = 6) {
  return Math.random().toString(36).slice(2, 2 + len);
}

export function makeRunId(prefix = 'run') {
  return `${prefix}_${stamp()}_${shortId(4)}`;
}

export function readJson(file, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

export function writeJsonAtomic(file, value) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  fs.renameSync(tmp, file);
}

export function appendLine(file, line) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${line}\n`, 'utf8');
}

export function tailFile(file, maxBytes = 20000) {
  try {
    const st = fs.statSync(file);
    const start = Math.max(0, st.size - maxBytes);
    return fs.readFileSync(file, 'utf8').slice(start);
  } catch {
    return '';
  }
}

export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatDuration(ms) {
  if (!Number.isFinite(ms)) return '—';
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function relativeTime(isoOrMs, now = Date.now()) {
  const ms = typeof isoOrMs === 'number' ? isoOrMs : Date.parse(isoOrMs);
  if (!Number.isFinite(ms)) return '—';
  const diff = Math.round((ms - now) / 1000);
  const abs = Math.abs(diff);
  const suffix = diff < 0 ? ' ago' : '';
  if (abs < 60) return `${abs}s${suffix}`;
  if (abs < 3600) return `${Math.floor(abs / 60)}m${suffix}`;
  if (abs < 86400) return `${Math.floor(abs / 3600)}h${suffix}`;
  return `${Math.floor(abs / 86400)}d${suffix}`;
}

export function parseTier(body = '') {
  const match = String(body).match(/Tier:\s*\*\*([ABC]|REVIEW)\*\*/i);
  if (match) return match[1].toUpperCase();
  const any = String(body).match(/Tier:\s*([ABC]|REVIEW)/i);
  return any ? any[1].toUpperCase() : null;
}

export function parseLane(body = '') {
  const match = String(body).match(/Lane:\s*(.+)/);
  return match ? match[1].replace(/[`*]/g, '').trim() : null;
}

export function parseTimeSeconds(value) {
  if (!value) return null;
  const n = Number(value);
  if (!Number.isFinite(n)) return null;
  return n * 1000;
}

export function durationMs(startedAt, endedAt) {
  if (!startedAt || !endedAt) return null;
  return Math.max(0, endedAt - startedAt);
}

export function isProtectedPath(filePath) {
  const p = String(filePath).replace(/\\/g, '/');
  if (p === 'src/types/shear.ts' || p === 'AGENTS.md' || p === 'LICENSE') return true;
  if (p.startsWith('.github/workflows/')) return true;
  return false;
}

export function classifyTier(paths = []) {
  const files = paths.map((p) => String(p).replace(/\\/g, '/'));
  if (files.some(isProtectedPath)) return 'REVIEW';

  const core = /(^src\/(geometry|features|export|store)\/|^src\/components\/|^src\/lib\/)/;
  const safe = /(^docs\/|^\.github\/(?!workflows\/)|\.md$|(^|\/)tests?\/|(^|.*\.)test\.[cm]?[jt]sx?|(^|.*\.)spec\.[cm]?[jt]sx?|vite\.config\.|tsconfig|eslint|tailwind\.config|\.gitignore)/;

  if (files.length > 0 && files.every((f) => safe.test(f))) return 'A';
  if (files.some((f) => core.test(f))) return 'B';
  return 'B';
}

export function safeJsonParse(text, fallback = null) {
  if (typeof text !== 'string') return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}
