// Verification gate: runs typecheck/lint/test/build as separate checks,
// persists per-check logs, and exposes one lock so two gates cannot race.

import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {
  RUNTIME_DIR,
  REPO_PATH,
  ensureDirs,
  makeRunId,
  nowIso,
  readJson,
  writeJsonAtomic,
} from './util.mjs';

const RUNS_DIR = path.join(RUNTIME_DIR, 'runs');
const LOGS_DIR = path.join(RUNTIME_DIR, 'logs');
const LOCK_FILE = path.join(RUNTIME_DIR, 'verify.lock');
const LATEST_FILE = path.join(RUNTIME_DIR, 'latest-verify.json');
const LOCK_TTL_MS = 30 * 60 * 1000;

ensureDirs();

export const CHECKS = [
  { id: 'typecheck', label: 'Typecheck', script: 'typecheck', timeout: 600_000 },
  { id: 'lint', label: 'Lint', script: 'lint', timeout: 600_000 },
  { id: 'test', label: 'Unit tests', script: 'test:run', timeout: 600_000 },
  { id: 'build', label: 'Production build', script: 'build', timeout: 900_000 },
];

function npmCommand() {
  return process.platform === 'win32' ? 'npm.cmd' : 'npm';
}

function isAlive(pid) {
  if (!pid || !Number.isFinite(Number(pid))) return false;
  try {
    process.kill(Number(pid), 0);
    return true;
  } catch {
    return false;
  }
}

export function acquireLock(kind, cwd) {
  const existing = readJson(LOCK_FILE, null);
  if (existing && isAlive(existing.pid)) {
    const age = Date.now() - Number(existing.startedAt || 0);
    if (age < LOCK_TTL_MS) return { ok: false, existing };
    return {
      ok: false,
      existing,
      error:
        'A live verification run has been active for over 30 minutes. Inspect runtime/verify.lock before forcing it clear.',
    };
  }
  const lock = { pid: process.pid, kind, cwd, startedAt: Date.now() };
  writeJsonAtomic(LOCK_FILE, lock);
  return { ok: true, lock };
}

export function releaseLock() {
  try {
    fs.rmSync(LOCK_FILE, { force: true });
  } catch {
    /* ignore */
  }
}

function headInfo(cwd) {
  return new Promise((resolve) => {
    const child = spawn('git', ['rev-parse', '--short', 'HEAD'], { cwd, windowsHide: true });
    let stdout = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.on('close', (code) => resolve(code === 0 ? stdout.trim() : null));
    child.on('error', () => resolve(null));
  });
}

function branchInfo(cwd) {
  return new Promise((resolve) => {
    const child = spawn('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { cwd, windowsHide: true });
    let stdout = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.on('close', (code) => resolve(code === 0 ? stdout.trim() : null));
    child.on('error', () => resolve(null));
  });
}

function gitOutput(cwd, args) {
  return new Promise((resolve) => {
    const child = spawn('git', args, { cwd, windowsHide: true });
    let stdout = '';
    child.stdout.on('data', (d) => (stdout += d));
    child.on('close', (code) => resolve(code === 0 ? stdout : null));
    child.on('error', () => resolve(null));
  });
}

async function isDirty(cwd) {
  const output = await gitOutput(cwd, ['status', '--porcelain']);
  return output !== null && output.trim().length > 0;
}

function writeCheckLog(runDir, checkId, text) {
  const logFile = path.join(runDir, `${checkId}.log`);
  fs.writeFileSync(logFile, text, 'utf8');
  return logFile;
}

function execute({ cwd, command, args = [], label, runDir, checkId, timeout = 600_000, shell = false }) {
  return new Promise((resolve) => {
    const logFile = path.join(runDir, `${checkId}.log`);
    const out = fs.createWriteStream(logFile, { flags: 'w' });
    let child;
    let stdout = '';
    let stderr = '';
    let settled = false;

    const finish = (status, exitCode, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      out.end();
      resolve({
        id: checkId,
        label,
        status,
        exitCode,
        signal: signal || null,
        durationMs: Date.now() - startedAt,
        log: logFile,
        tail: `${stdout}\n${stderr}`.slice(-8000),
        bytes: Buffer.byteLength(`${stdout}\n${stderr}`),
        timedOut: status === 'timeout',
      });
    };

    const startedAt = Date.now();
    const timer = setTimeout(() => {
      try {
        if (process.platform === 'win32') {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { windowsHide: true });
        } else {
          child.kill('SIGKILL');
        }
      } catch {
        /* ignore */
      }
      finish('timeout', null, 'timeout');
    }, timeout);

    try {
      child = spawn(command, args, { cwd, windowsHide: true, shell });
    } catch (err) {
      out.write(`${err.message}\n`);
      out.end();
      return finish('failed', -1, null);
    }

    child.stdout.on('data', (d) => {
      const text = d.toString('utf8');
      stdout += text;
      out.write(text);
    });
    child.stderr.on('data', (d) => {
      const text = d.toString('utf8');
      stderr += text;
      out.write(text);
    });
    child.on('error', (err) => {
      out.write(`${err.message}\n`);
      out.end();
      finish('failed', -1, null);
    });
    child.on('close', (code, signal) => {
      finish(code === 0 ? 'passed' : 'failed', code, signal);
    });
  });
}

function depsAvailable(cwd) {
  const candidates = [
    path.join(cwd, 'node_modules/.bin/vite'),
    path.join(cwd, 'node_modules/.bin/vite.cmd'),
    path.join(cwd, 'node_modules/.bin/vite.ps1'),
  ];
  return candidates.some((p) => {
    try {
      return fs.existsSync(p);
    } catch {
      return false;
    }
  });
}

async function executeRun(run, repoDir, { install = false } = {}) {
  try {
    if (install) {
      const result = await execute({
        cwd: repoDir,
        command: npmCommand(),
        args: ['install'],
        label: 'npm install',
        runDir: path.join(RUNS_DIR, run.id),
        checkId: 'install',
        timeout: 1_800_000,
        shell: process.platform === 'win32',
      });
      run.checks.push(result);
      if (result.status !== 'passed') run.error = result.tail || 'npm install failed.';
    } else {
      const pkgPath = path.join(repoDir, 'package.json');
      if (!fs.existsSync(pkgPath)) {
        run.checks.push({
          id: 'deps',
          label: 'Dependencies',
          status: 'failed',
          exitCode: null,
          durationMs: 0,
          log: null,
          tail: `No package.json found in ${repoDir}.`,
          log: writeCheckLog(runDir, 'deps', `No package.json found in ${repoDir}.\n`),
          bytes: Buffer.byteLength(`No package.json found in ${repoDir}.\n`),
          timedOut: false,
        });
        run.error = 'No package.json in the selected workspace.';
      } else if (!depsAvailable(repoDir)) {
        run.checks.push({
          id: 'deps',
          label: 'Dependencies',
          status: 'failed',
          exitCode: null,
          durationMs: 0,
          log: null,
          tail: 'Dependencies are not installed (no node_modules/.bin/vite). Install dependencies first, then run the gate.',
          log: writeCheckLog(
            runDir,
            'deps',
            'Dependencies are not installed (no node_modules/.bin/vite).\n',
          ),
          bytes: Buffer.byteLength(
            'Dependencies are not installed (no node_modules/.bin/vite).\n',
          ),
          timedOut: false,
        });
        run.error = 'Dependencies not installed.';
      } else {
        for (const check of CHECKS) {
          const result = await execute({
            cwd: repoDir,
            command: npmCommand(),
            args: ['run', check.script],
            label: check.label,
            runDir: path.join(RUNS_DIR, run.id),
            checkId: check.id,
            timeout: check.timeout,
            shell: process.platform === 'win32',
          });
          run.checks.push(result);
          writeJsonAtomic(path.join(RUNS_DIR, `${run.id}.json`), run);
        }
      }
    }

    run.finishedAt = Date.now();
    run.finishedIso = nowIso(new Date(run.finishedAt));
    run.status =
      run.checks.length > 0 && run.checks.every((c) => c.status === 'passed') ? 'passed' : 'failed';
    writeJsonAtomic(path.join(RUNS_DIR, `${run.id}.json`), run);
    writeJsonAtomic(LATEST_FILE, run);
    return run;
  } catch (err) {
    run.status = 'failed';
    run.error = err.message;
    run.finishedAt = Date.now();
    run.finishedIso = nowIso(new Date(run.finishedAt));
    writeJsonAtomic(path.join(RUNS_DIR, `${run.id}.json`), run);
    writeJsonAtomic(LATEST_FILE, run);
    return run;
  } finally {
    releaseLock();
  }
}

function createRun({ kind, cwd, label, trigger }) {
  const id = makeRunId(kind === 'install' ? 'install' : 'v');
  const runDir = path.join(RUNS_DIR, id);
  const logDir = path.join(LOGS_DIR, id);
  fs.mkdirSync(runDir, { recursive: true });
  fs.mkdirSync(logDir, { recursive: true });

  const startedAt = Date.now();
  const run = {
    id,
    kind,
    label: kind === 'install' ? 'Install dependencies' : label,
    trigger,
    cwd,
    status: 'running',
    startedAt,
    finishedAt: null,
    startedIso: nowIso(new Date(startedAt)),
    finishedIso: null,
    branch: null,
    head: null,
    dirty: false,
    checks: [],
    error: null,
  };
  writeJsonAtomic(path.join(runDir, 'run.json'), run);
  return run;
}

export async function startVerify({ cwd, label = 'main', trigger = 'ui' } = {}) {
  const repoDir = path.resolve(cwd || REPO_PATH);
  const lock = acquireLock('verify', repoDir);
  if (!lock.ok) {
    return { ok: false, code: 'busy', existing: lock.existing, error: 'A verification run is already active.' };
  }

  const run = createRun({ kind: 'verify', cwd: repoDir, label, trigger });
  run.branch = await branchInfo(repoDir);
  run.head = await headInfo(repoDir);
  run.dirty = await isDirty(repoDir);
  writeJsonAtomic(path.join(RUNS_DIR, `${run.id}.json`), run);

  const done = executeRun(run, repoDir, { install: false });
  return { ok: true, run, done };
}

export async function runVerify(options = {}) {
  const started = await startVerify(options);
  if (!started.ok) return started;
  return { ok: true, run: await started.done };
}

export async function startInstall({ cwd, trigger = 'ui' } = {}) {
  const repoDir = path.resolve(cwd || REPO_PATH);
  const lock = acquireLock('install', repoDir);
  if (!lock.ok) {
    return { ok: false, code: 'busy', existing: lock.existing, error: 'Another dependency or verification run is active.' };
  }

  const run = createRun({ kind: 'install', cwd: repoDir, label: 'Install dependencies', trigger });
  run.branch = await branchInfo(repoDir);
  run.head = await headInfo(repoDir);
  run.dirty = await isDirty(repoDir);
  writeJsonAtomic(path.join(RUNS_DIR, `${run.id}.json`), run);

  const done = executeRun(run, repoDir, { install: true });
  return { ok: true, run, done };
}

export async function runInstall(options = {}) {
  const started = await startInstall(options);
  if (!started.ok) return started;
  return { ok: true, run: await started.done };
}

export function getRun(runId) {
  if (!/^[A-Za-z0-9_-]+$/.test(String(runId))) return null;
  return readJson(path.join(RUNS_DIR, `${runId}.json`), null);
}

export function listRuns(limit = 20) {
  if (!fs.existsSync(RUNS_DIR)) return [];
  return fs
    .readdirSync(RUNS_DIR)
    .filter((f) => f.endsWith('.json'))
    .map((f) => readJson(path.join(RUNS_DIR, f), null))
    .filter(Boolean)
    .sort((a, b) => Number(b.startedAt || 0) - Number(a.startedAt || 0))
    .slice(0, limit);
}

export function checkLog(runId, checkId) {
  const run = getRun(runId);
  if (!run) return null;
  const check = run.checks.find((c) => c.id === checkId);
  if (!check?.log) return null;
  try {
    return fs.readFileSync(check.log, 'utf8');
  } catch {
    return '';
  }
}
