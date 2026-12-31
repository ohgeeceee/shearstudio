// Shear Mission Control — browser UI (vanilla JS, no build step).

const $ = (sel, root = document) => root.querySelector(sel);
const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

const STATUS_META = {
  triage: { label: 'Triage', cls: 'triage' },
  todo: { label: 'Todo', cls: 'todo' },
  ready: { label: 'Ready', cls: 'ready' },
  running: { label: 'Running', cls: 'running' },
  review: { label: 'Review', cls: 'review' },
  blocked: { label: 'Blocked', cls: 'blocked' },
  done: { label: 'Done', cls: 'done' },
};

const RUN_LABELS = {
  done: 'Passed',
  completed: 'Completed',
  failed: 'Failed',
  crashed: 'Crashed',
  timed_out: 'Timed out',
  rate_limited: 'Rate limited',
  spawn_failed: 'Spawn failed',
  running: 'Running',
  blocked: 'Blocked',
  reclaimed: 'Reclaimed',
  released: 'Released',
};

const state = {
  tab: 'overview',
  overview: null,
  board: null,
  agents: null,
  verify: null,
  verifyFocus: null,
  integration: null,
  release: null,
  task: null,
  drawerDraft: '',
  logTimer: null,
  verifyTimer: null,
  pendingMerge: null,
};

const modal = $('#modal');
const modalContent = $('#modalContent');
const modalBackdrop = $('#modalBackdrop');
const drawer = $('#drawer');
const drawerContent = $('#drawerContent');
const drawerBackdrop = $('#drawerBackdrop');

function esc(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function icon(name, cls = '') {
  const paths = {
    scissors: '<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><line x1="20" y1="4" x2="8.12" y2="15.88"/><line x1="14.47" y1="14.48" x2="20" y2="20"/><line x1="8.12" y1="8.12" x2="12" y2="12"/>',
    bot: '<rect x="4" y="7" width="16" height="12" rx="3"/><path d="M12 2v4M8 11h.01M16 11h.01M8 15h8"/>',
    board: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    terminal: '<polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/>',
    check: '<polyline points="20 6 9 17 4 12"/>',
    alert: '<path d="M12 9v4M12 17h.01"/><path d="M10.3 3.9 2.4 18a2 2 0 0 0 1.7 3h15.8a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z"/>',
    refresh: '<path d="M21 12a9 9 0 1 1-2.6-6.4M21 3v6h-6"/>',
    play: '<polygon points="6 3 20 12 6 21 6 3"/>',
    diff: '<circle cx="18" cy="18" r="3"/><circle cx="6" cy="6" r="3"/><path d="M13 6h3a2 2 0 0 1 0 4h-3M11 18H8a2 2 0 0 1 0-4h3"/>',
    rocket: '<path d="M4.5 16.5c-1.5 1.5-2 4-2 4s2.5-.5 4-2M12 15l-3-3a22 22 0 0 1 2-3.9A12 12 0 1 1 22 9c0 1.3-.5 2.4-1.1 3.4a22 22 0 0 1-3.9 2Z"/><path d="M9 12H4s.5-3 2-4c1.5-1 3 1 3 1M12 15v5s3-.5 4-2c1-1.5 0-3-1-3"/>',
    close: '<line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>',
    clock: '<circle cx="12" cy="12" r="9"/><polyline points="12 7 12 12 15 14"/>',
    file: '<path d="M14 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8z"/><polyline points="14 3 14 8 19 8"/>',
    branch: '<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><circle cx="18" cy="18" r="3"/><path d="M18 9a9 9 0 0 1-9 9"/>',
    shield: '<path d="M12 3 5 6v5c0 5 3.5 8.5 7 10 3.5-1.5 7-5 7-10V6z"/><path d="m9 12 2 2 4-4"/>',
    copy: '<rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>',
    checkCircle: '<circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/>',
    xCircle: '<circle cx="12" cy="12" r="9"/><line x1="15" y1="9" x2="9" y2="15"/><line x1="9" y1="9" x2="15" y2="15"/>',
    gitMerge: '<line x1="6" y1="3" x2="6" y2="15"/><circle cx="18" cy="6" r="3"/><path d="M18 9a9 9 0 0 1-9 9H6"/>',
    package: '<path d="M12 2 2 7l10 5 10-5-10-5Z"/><path d="M2 12l10 5 10-5M2 17l10 5 10-5"/>',
    lock: '<rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
    external: '<path d="M14 3h7v7"/><path d="M21 3l-9 9"/><path d="M19 14v5a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h5"/>',
    arrowRight: '<line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/>',
    plus: '<circle cx="12" cy="12" r="9"/><line x1="12" y1="8" x2="12" y2="16"/><line x1="8" y1="12" x2="16" y2="12"/>',
  };
  return `<svg class="icon ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths[name] || paths.clock}</svg>`;
}

function fmtTime(iso, options = {}) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString(undefined, {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    ...options,
  });
}

function fmtDur(ms) {
  if (!Number.isFinite(ms)) return '—';
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ${seconds % 60}s`;
  return `${Math.floor(minutes / 60)}h ${minutes % 60}m`;
}

function rel(iso) {
  if (!iso) return '';
  const ms = new Date(iso).getTime();
  if (Number.isNaN(ms)) return '';
  const diff = Math.round((ms - Date.now()) / 1000);
  const abs = Math.abs(diff);
  if (abs < 60) return `${abs}s`;
  if (abs < 3600) return `${Math.floor(abs / 60)}m`;
  if (abs < 86400) return `${Math.floor(abs / 3600)}h`;
  return `${Math.floor(abs / 86400)}d`;
}

function stripAnsi(value) {
  return String(value || '').replace(/\x1b\[[0-9;]*m/g, '');
}

function snippet(value, limit = 240) {
  const text = stripAnsi(value).replace(/\s+/g, ' ').trim();
  if (!text) return '';
  return text.length > limit ? `${text.slice(0, limit)}…` : text;
}

function statusPill(status) {
  const meta = STATUS_META[status] || { label: status || 'Unknown', cls: 'todo' };
  return `<span class="status ${meta.cls}"><span class="dot"></span>${esc(meta.label)}</span>`;
}

function runPill(status) {
  const label = RUN_LABELS[status] || status || 'Unknown';
  const cls = ['done', 'completed'].includes(status)
    ? 'ok'
    : ['failed', 'crashed', 'timed_out', 'spawn_failed'].includes(status)
      ? 'bad'
      : ['rate_limited', 'blocked', 'reclaimed'].includes(status)
        ? 'warn'
        : status === 'running'
          ? 'info'
          : 'info';
  return `<span class="badge ${cls}">${esc(label)}</span>`;
}

function tierBadge(tier) {
  if (!tier) return '';
  return `<span class="badge tier-${esc(tier)}">Tier ${esc(tier)}</span>`;
}

function issueBanner(issue) {
  if (!issue) return '';
  const warn = issue.severity === 'warn';
  return `<div class="issue-banner ${warn ? 'warn' : ''}">
    <div class="issue-icon">${icon(warn ? 'alert' : 'xCircle')}</div>
    <div><h4>${esc(issue.title)}</h4><p>${esc(issue.detail)}</p></div>
  </div>`;
}

function alertHtml(alert) {
  const action = alert.action
    ? `<button class="btn small ${alert.severity === 'error' ? 'danger' : 'ghost'}" data-action="task-${alert.action}" data-task="${esc(alert.taskId)}">${alert.action === 'reclaim' ? 'Reclaim' : 'Promote'}</button>`
    : '';
  return `<div class="alert ${alert.severity === 'error' ? 'error' : alert.severity === 'warn' ? 'warn' : 'info'}">
    <div class="alert-icon">${icon(alert.severity === 'error' ? 'xCircle' : alert.severity === 'warn' ? 'alert' : 'info')}</div>
    <div class="alert-body">
      <div class="alert-title">${esc(alert.title)} ${alert.taskId ? `<span class="dim small">· ${esc(alert.taskId)}</span>` : ''}</div>
      <div class="alert-detail">${esc(alert.detail)}</div>
      ${action ? `<div class="alert-action">${action}</div>` : ''}
    </div>
  </div>`;
}

function taskRowHtml(task) {
  const last = task.latestRun;
  return `<button class="task-row" data-action="open-task" data-task="${esc(task.id)}">
    <div class="task-main">
      <div class="task-title">${esc(task.title)}</div>
      <div class="task-meta">${statusPill(task.status)} ${tierBadge(task.tier)} <span>${esc(task.assignee || 'unassigned')}</span> <span>${rel(task.startedIso || task.createdIso)}</span></div>
      ${last ? `<div class="task-snippet">Last run: ${esc(RUN_LABELS[last.status] || last.status)}${last.error ? ` — ${esc(snippet(last.error, 180))}` : ''}</div>` : ''}
    </div>
    <div class="task-side">${task.priority != null ? `<span class="badge priority">P${esc(task.priority)}</span>` : ''}${task.issue ? '<span class="badge bad">!</span>' : ''}</div>
  </button>`;
}

function inlineNoCode(text) {
  let s = esc(text);
  s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  s = s.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  s = s.replace(/\[([^\]]+)\]\((https?:\/\/[^)\s]+|mailto:[^)\s]+)\)/g, '<a href="$2" target="_blank" rel="noreferrer">$1</a>');
  return s;
}

function inlineMarkdown(text) {
  const parts = String(text).split(/`([^`]+)`/);
  return parts
    .map((part, index) => (index % 2 === 1 ? `<code>${esc(part)}</code>` : inlineNoCode(part)))
    .join('');
}

function renderMarkdown(src) {
  const lines = String(src || '').replace(/\r/g, '').split('\n');
  const out = [];
  let para = [];
  const flushPara = () => {
    if (para.length) {
      out.push(`<p>${inlineMarkdown(para.join(' '))}</p>`);
      para = [];
    }
  };

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (/^```/.test(line)) {
      flushPara();
      const lang = line.slice(3).trim();
      i += 1;
      const code = [];
      while (i < lines.length && !/^```/.test(lines[i])) {
        code.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) i += 1;
      out.push(`<pre><code class="language-${esc(lang)}">${esc(code.join('\n'))}</code></pre>`);
      continue;
    }

    if (/^###\s+/.test(line)) {
      flushPara();
      out.push(`<h3>${inlineMarkdown(line.replace(/^###\s+/, ''))}</h3>`);
      i += 1;
      continue;
    }
    if (/^##\s+/.test(line)) {
      flushPara();
      out.push(`<h2>${inlineMarkdown(line.replace(/^##\s+/, ''))}</h2>`);
      i += 1;
      continue;
    }
    if (/^#\s+/.test(line)) {
      flushPara();
      out.push(`<h1>${inlineMarkdown(line.replace(/^#\s+/, ''))}</h1>`);
      i += 1;
      continue;
    }
    if (/^\s*>\s?/.test(line)) {
      flushPara();
      out.push(`<blockquote>${inlineMarkdown(line.replace(/^\s*>\s?/, ''))}</blockquote>`);
      i += 1;
      continue;
    }
    if (/^\s*---+\s*$/.test(line)) {
      flushPara();
      out.push('<hr>');
      i += 1;
      continue;
    }
    if (/^\s*[-*]\s+/.test(line)) {
      flushPara();
      const items = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*[-*]\s+/, ''));
        i += 1;
      }
      out.push(`<ul>${items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join('')}</ul>`);
      continue;
    }
    if (/^\s*\d+[.)]\s+/.test(line)) {
      flushPara();
      const items = [];
      while (i < lines.length && /^\s*\d+[.)]\s+/.test(lines[i])) {
        items.push(lines[i].replace(/^\s*\d+[.)]\s+/, ''));
        i += 1;
      }
      out.push(`<ol>${items.map((item) => `<li>${inlineMarkdown(item)}</li>`).join('')}</ol>`);
      continue;
    }
    if (line.trim() === '') {
      flushPara();
      i += 1;
      continue;
    }

    para.push(line.trim());
    i += 1;
  }
  flushPara();
  return out.join('\n');
}

function diffToHtml(text) {
  if (!String(text || '').trim()) return '<pre class="diff-pre"><span class="dim">(empty diff)</span></pre>';
  const lines = String(text).split('\n').slice(0, 6000);
  let html = '';
  for (const line of lines) {
    let cls = 'ctx';
    if (/^\+\+\+/.test(line) || /^---/.test(line)) cls = 'header';
    else if (/^@@/.test(line)) cls = 'hunk';
    else if (/^\+/.test(line)) cls = 'add';
    else if (/^-/.test(line)) cls = 'del';
    else if (/^(diff |index |new file |deleted file |old mode |new mode |similarity |rename |copy )/.test(line)) cls = 'header';

    html += `<span class="line ${cls}">${esc(line)}</span>`;
  }
  if (String(text).split('\n').length > 6000) {
    html += '<span class="line ctx">[truncated — too many lines to render]</span>';
  }
  return `<pre class="diff-pre">${html}</pre>`;
}

function isTyping() {
  const el = document.activeElement;
  return Boolean(el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT'));
}

async function api(path, options = {}) {
  const opts = { method: options.method || 'GET', headers: {} };
  if (options.body !== undefined) {
    opts.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
    opts.headers['Content-Type'] = 'application/json';
  }
  const res = await fetch(path, opts);
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = { raw: text };
  }
  if (!res.ok || (data && data.ok === false)) {
    throw new Error((data && (data.error || data.message)) || `HTTP ${res.status}`);
  }
  return data;
}

function toast(message, type = 'info', ms = 4500) {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = message;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), ms);
}

function openModal(html, className = 'modal-content') {
  modalContent.className = className;
  modalContent.innerHTML = html;
  modal.classList.add('open');
  modalBackdrop.classList.add('show');
}

function closeModal() {
  modal.classList.remove('open');
  modalBackdrop.classList.remove('show');
  modalContent.innerHTML = '';
}

function confirmModal({ title, body, confirmText = 'Confirm', danger = false }) {
  return new Promise((resolve) => {
    openModal(`<div class="modal-head"><h2 id="modalTitle">${esc(title)}</h2><button class="btn ghost icon" data-modal-action="cancel" aria-label="Close">${icon('close')}</button></div>
      <div class="modal-body"><p style="color:var(--muted)">${body}</p></div>
      <div class="modal-foot"><button class="btn" data-modal-action="cancel">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" data-modal-action="confirm">${esc(confirmText)}</button></div>`);
    $$('[data-modal-action]', modalContent).forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal();
        resolve(btn.dataset.modalAction === 'confirm');
      });
    });
  });
}

function promptModal({ title, label, value = '', multiline = false, confirmText = 'Submit', placeholder = '' }) {
  return new Promise((resolve) => {
    openModal(`<div class="modal-head"><h2 id="modalTitle">${esc(title)}</h2><button class="btn ghost icon" data-modal-action="cancel" aria-label="Close">${icon('close')}</button></div>
      <div class="modal-body"><div class="field"><label>${esc(label)}</label>${multiline ? `<textarea id="promptInput" placeholder="${esc(placeholder)}">${esc(value)}</textarea>` : `<input id="promptInput" type="text" value="${esc(value)}" placeholder="${esc(placeholder)}">`}</div></div>
      <div class="modal-foot"><button class="btn" data-modal-action="cancel">Cancel</button><button class="btn primary" data-modal-action="confirm">${esc(confirmText)}</button></div>`);
    const input = $('#promptInput');
    const finish = (result) => {
      closeModal();
      resolve(result);
    };
    $$('[data-modal-action]', modalContent).forEach((btn) => {
      btn.addEventListener('click', () => finish(btn.dataset.modalAction === 'confirm' ? input.value : null));
    });
    input.focus();
    if (!multiline) input.select();
  });
}

async function copyText(text, successMessage = 'Copied') {
  try {
    await navigator.clipboard.writeText(text);
    toast(successMessage, 'ok');
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
    toast(successMessage, 'ok');
  }
}

function renderTopbar(overview) {
  const repo = overview?.repo;
  if (repo) {
    $('#repoText').textContent = `${repo.branch} · ${String(repo.head).slice(0, 7)} · ${repo.dirty ? `${repo.changedCount} changes` : 'clean'}`;
    $('#repoDot').className = `status-dot ${repo.dirty ? 'dirty' : 'clean'}`;
  } else {
    $('#repoText').textContent = 'repo unavailable';
    $('#repoDot').className = 'status-dot bad';
  }
}

function setConn(ok, text) {
  $('#conn').className = `conn ${ok ? 'ok' : 'bad'}`;
  $('#connText').textContent = text;
}

/* Overview ------------------------------------------------------------- */

function stat(label, value, hint = '', alert = false) {
  return `<div class="stat ${alert ? 'alert-value' : ''}"><div class="label">${esc(label)}</div><div class="value">${esc(value)}</div><div class="hint">${esc(hint)}</div></div>`;
}

function renderOverview() {
  const d = state.overview;
  if (!d) {
    $('#view').innerHTML = '<div class="empty">Loading overview…</div>';
    return;
  }
  const repo = d.repo;
  const gate = d.latestVerify;
  const counts = d.counts || {};
  const alerts = d.alerts || [];
  const tasks = d.recentTasks || [];
  const runs = state.verify?.runs || [];

  $('#view').innerHTML = `<div class="page">
    <div class="page-head">
      <div>
        <h1>Mission Control</h1>
        <p>Live view of the Shear Studio kanban, worker logs, verification gate, and merge candidates. Protected paths and failing checks are called out before anything lands on main.</p>
      </div>
      <div class="btn-row">
        <button class="btn primary" data-action="run-gate">Run gate</button>
        <button class="btn" data-action="dispatch">Dispatch 1</button>
        <button class="btn" data-action="new-mission">New mission</button>
      </div>
    </div>

    <div class="hero">
      <div class="hero-card">
        <div class="hero-kicker">Autonomous build plane</div>
        <div class="hero-title">Shear Studio, observed and gated.</div>
        <div class="hero-sub">Agents work in isolated worktrees, report into the kanban, and must pass the full gate before merge. This page shows exactly what is running, what is blocked, and what is waiting for you.</div>
        <div class="hero-meta">
          <span class="pill"><strong>${esc(repo?.branch || '—')}</strong> ${esc(String(repo?.shortHead || '').slice(0, 7) || '—')}</span>
          <span class="pill">${repo?.dirty ? `${repo.changedCount} uncommitted` : 'clean tree'}</span>
          <span class="pill">${counts.running || 0} running</span>
          <span class="pill">${counts.done || 0} done</span>
          <span class="pill">${d.mergeCandidateCount || 0} merge candidate(s)</span>
        </div>
      </div>
      <div class="hero-side">
        <div class="mini-panel">
          <h3>Verification gate</h3>
          <div class="row spread"><span class="big-value" style="font-size:22px">${gate ? esc(gate.status) : '—'}</span>${gate ? runPill(gate.status) : ''}</div>
          <div class="tiny dim" style="margin-top:8px">${gate ? `${fmtTime(gate.startedIso)} · ${gate.status === 'passed' ? 'green' : 'red'}${gate.error ? ' · ' + esc(snippet(gate.error, 160)) : ''}` : 'Run the gate to see typecheck, lint, tests, and build.'}</div>
        </div>
        <div class="mini-panel">
          <h3>Board pulse</h3>
          <div class="kv-grid">
            <div class="kv"><div class="k">Ready</div><div class="v">${counts.ready || 0}</div></div>
            <div class="kv"><div class="k">Running</div><div class="v">${counts.running || 0}</div></div>
            <div class="kv"><div class="k">Review</div><div class="v">${counts.review || 0}</div></div>
            <div class="kv"><div class="k">Blocked</div><div class="v">${counts.blocked || 0}</div></div>
            <div class="kv"><div class="k">Done</div><div class="v">${counts.done || 0}</div></div>
            <div class="kv"><div class="k">Triage / todo</div><div class="v">${(counts.triage || 0) + (counts.todo || 0)}</div></div>
          </div>
          <div class="tiny dim" style="margin-top:10px">Alerts are listed below. Reclaim a blocked worker only after credentials or quota are restored.</div>
        </div>
      </div>
    </div>

    <div class="stat-grid">
      ${stat('Active tasks', counts.running || 0, 'running / review / ready')}
      ${stat('Ready', counts.ready || 0, 'queued for a worker', false)}
      ${stat('Done', counts.done || 0, 'completed tasks')}
      ${stat('Merge candidates', d.mergeCandidateCount || 0, 'awaiting review', (d.mergeCandidateCount || 0) > 0)}
    </div>

    <div class="grid two">
      <div class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Needs attention</div><div class="panel-sub">Worker issues, stale claims, or failing checks.</div></div>
          ${alerts.length ? `<span class="badge bad">${alerts.length}</span>` : '<span class="badge ok">clear</span>'}
        </div>
        <div class="panel-body"><div class="alert-list">${alerts.length ? alerts.map(alertHtml).join('') : '<div class="empty">All clear.</div>'}</div></div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Recent tasks</div><div class="panel-sub">Latest from the shearstudio board.</div></div>
          <button class="btn small" data-action="go-board">Open board</button>
        </div>
        <div class="panel-body"><div class="task-list">${tasks.map(taskRowHtml).join('') || '<div class="empty">No tasks yet.</div>'}</div></div>
      </div>
    </div>

    <div class="grid two">
      <div class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Recent verification</div><div class="panel-sub">Per-check results persisted under mission-control/runtime.</div></div>
          <button class="btn small" data-action="go-verify">Open gate</button>
        </div>
        <div class="panel-body">${verifyHistoryHtml(runs.slice(0, 5), runs[0]?.id)}</div>
      </div>
      <div class="panel">
        <div class="panel-head">
          <div><div class="panel-title">Merge queue</div><div class="panel-sub">Done/review tasks with branches not yet on main.</div></div>
          <button class="btn small" data-action="go-review">Open review</button>
        </div>
        <div class="panel-body">${d.mergeCandidateCount ? `<div class="empty">${d.mergeCandidateCount} candidate(s) waiting. Open Review to inspect and merge.</div>` : '<div class="empty">No merge candidates. Agents must finish and their branches must contain commits.</div>'}</div>
      </div>
    </div>
  </div>`;
}

function verifyHistoryHtml(runs, focusId = null) {
  if (!runs.length) return '<div class="empty">No verification runs yet.</div>';
  return `<div class="history-list">${runs.map((run) => {
    const passed = run.checks.filter((c) => c.status === 'passed').length;
    const total = run.checks.length;
    return `<button class="history-item" data-action="select-run" data-run="${esc(run.id)}">
      <div><div class="history-title">${esc(run.label || run.kind)} · ${esc(run.status)}</div><div class="history-sub">${fmtTime(run.startedIso)} · ${passed}/${total} checks passed · ${esc(String(run.head || '').slice(0, 7) || '—')}</div></div>
      <div class="history-side">${runPill(run.status)}<span class="tiny dim">${rel(run.startedIso)}</span></div>
    </button>`;
  }).join('')}</div>`;
}

/* Board ---------------------------------------------------------------- */

function renderBoard() {
  const board = state.board;
  if (!board) {
    $('#view').innerHTML = '<div class="empty">Loading board…</div>';
    return;
  }
  const columns = [
    ['triage', 'Triage'],
    ['todo', 'Todo'],
    ['ready', 'Ready'],
    ['running', 'Running'],
    ['review', 'Review'],
    ['blocked', 'Blocked'],
    ['done', 'Done'],
  ];

  const counts = {};
  for (const task of board.tasks) counts[task.status] = (counts[task.status] || 0) + 1;

  $('#view').innerHTML = `<div class="page">
    <div class="page-head">
      <div>
        <h1>Board</h1>
        <p>Three lanes are seeded. Tasks run in isolated worktrees; the board reflects the Hermes kanban in real time.</p>
      </div>
      <div class="btn-row">
        <button class="btn" data-action="dispatch">Dispatch ready</button>
        <button class="btn primary" data-action="new-mission">New mission</button>
      </div>
    </div>
    <div class="board">
      ${columns.map(([status, label]) => `<section class="board-column">
        <div class="column-head"><span>${label}</span><span class="column-count">${counts[status] || 0}</span></div>
        <div class="column-cards">${board.tasks.filter((t) => (t.status || 'todo') === status).map(cardHtml).join('') || '<div class="empty">—</div>'}</div>
      </section>`).join('')}
    </div>
  </div>`;
}

function cardHtml(task) {
  const last = task.runs?.length
    ? [...task.runs].sort((a, b) => new Date(b.startedIso || 0) - new Date(a.startedIso || 0))[0]
    : null;
  return `<button class="card" data-action="open-task" data-task="${esc(task.id)}">
    <div class="card-top"><div class="card-title">${esc(task.title)}</div></div>
    <div class="card-meta">${statusPill(task.status)} ${tierBadge(task.tier)} ${task.priority != null ? `<span class="badge priority">P${esc(task.priority)}</span>` : ''}<span class="badge assignee">${esc(task.assignee || 'unassigned')}</span></div>
    <div class="card-meta small dim">${esc(task.lane || 'no lane')}</div>
    ${last ? `<div class="card-run">${runPill(last.status)}<span class="mono">#${esc(String(last.id))}</span><span>${fmtDur(last.durationMs)}</span></div>` : ''}
    ${task.issue ? `<div class="card-issue">${icon('alert')}<span>${esc(task.issue.title)}</span></div>` : ''}
  </button>`;
}

async function openTask(id) {
  try {
    const data = await api(`/api/tasks/${id}`);
    state.task = data;
    state.drawerDraft = '';
    renderDrawer(data);
    drawer.classList.add('open');
    drawerBackdrop.classList.add('show');
    drawer.setAttribute('aria-hidden', 'false');
    startLogPolling();
  } catch (error) {
    toast(error.message, 'error');
  }
}

function renderDrawer(data) {
  const t = data.task;
  if (!t) return;
  const existingDraft = $('#commentText')?.value || '';
  if (existingDraft) state.drawerDraft = existingDraft;

  const issue = data.issue || null;
  const runs = [...(data.runs || [])].sort((a, b) => new Date(b.startedIso || 0) - new Date(a.startedIso || 0));
  const comments = data.comments || [];
  const events = (data.events || []).slice(-40).reverse();
  const log = stripAnsi(data.logTail || '');
  const agents = state.agents?.agents || [];
  const agentOptions = agents.length
    ? agents.map((a) => `<option value="${esc(a.name)}" ${a.name === t.assignee ? 'selected' : ''}>${esc(a.name)}</option>`).join('')
    : '<option value="default">default</option>';

  const actions = [];
  if (issue?.action === 'reclaim') actions.push('<button class="btn small danger" data-drawer-action="reclaim">Reclaim claim</button>');
  if (issue?.action === 'promote') actions.push('<button class="btn small" data-drawer-action="promote">Promote</button>');
  if (['todo', 'ready', 'blocked'].includes(t.status)) actions.push('<button class="btn small" data-drawer-action="promote">Promote to ready</button>');
  if (['running', 'review', 'done'].includes(t.status)) actions.push('<button class="btn small" data-drawer-action="review">Request review</button>');
  if (['running', 'review'].includes(t.status)) actions.push('<button class="btn small" data-drawer-action="complete">Complete</button>');
  if (t.status !== 'blocked') actions.push('<button class="btn small ghost" data-drawer-action="block">Block</button>');
  actions.push('<button class="btn small ghost" data-drawer-action="copy">Copy brief</button>');

  drawerContent.innerHTML = `<div class="drawer-head">
    <button class="btn ghost icon drawer-close" data-action="close-drawer" aria-label="Close">${icon('close')}</button>
    <div class="drawer-kicker">${statusPill(t.status)} ${tierBadge(t.tier)} ${t.priority != null ? `<span class="badge priority">P${esc(t.priority)}</span>` : ''}<span class="badge assignee">${esc(t.assignee || 'unassigned')}</span></div>
    <div class="drawer-title">${esc(t.title)}</div>
    <div class="btn-row" style="margin-top:12px">${actions.join('')}</div>
  </div>
  <div class="drawer-body">
    ${issueBanner(issue)}
    <div class="section">
      <div class="section-title">Workspace</div>
      <div class="kv-grid">
        <div class="kv"><div class="k">Branch</div><div class="v mono">${esc(t.branch_name || '—')}</div></div>
        <div class="kv"><div class="k">Worktree</div><div class="v mono small">${esc(t.workspace_path || '—')}</div></div>
        <div class="kv"><div class="k">Assignee</div><div class="v">${esc(t.assignee || 'unassigned')}</div></div>
        <div class="kv"><div class="k">Tier / lane</div><div class="v">${esc(t.tier || '—')} / ${esc(t.lane || '—')}</div></div>
        <div class="kv"><div class="k">Created</div><div class="v">${fmtTime(t.createdIso)}</div></div>
        <div class="kv"><div class="k">Started / completed</div><div class="v">${fmtTime(t.startedIso)} / ${fmtTime(t.completedIso)}</div></div>
      </div>
      <div class="row wrap">
        <label class="tiny dim" for="assignSelect">Reassign</label>
        <select id="assignSelect" style="max-width:220px">${agentOptions}</select>
      </div>
    </div>

    <div class="section">
      <div class="section-title">Mission brief</div>
      <div class="markdown">${renderMarkdown(t.body)}</div>
    </div>

    <div class="section">
      <div class="section-title">Worker runs</div>
      <div class="run-list">${runs.length ? runs.map((run) => `<div class="run-item">
        <div class="run-item-top"><div>${runPill(run.status)} <span class="mono">run #${esc(run.id)}</span></div><div class="tiny dim">${fmtTime(run.startedIso)} · ${fmtDur(run.durationMs)}</div></div>
        ${run.error ? `<div class="tiny" style="color:#ffb3b8;margin-top:6px;white-space:pre-wrap">${esc(snippet(run.error, 600))}</div>` : ''}
        ${run.summary ? `<div class="tiny dim" style="margin-top:4px">${esc(snippet(run.summary, 400))}</div>` : ''}
      </div>`).join('') : '<div class="empty">No worker runs yet.</div>'}</div>
    </div>

    <div class="section">
      <div class="section-title">Comments</div>
      <div class="comment-list">${comments.length ? comments.map((c) => `<div class="comment"><div class="comment-top"><span class="comment-author">${esc(c.author)}</span><span class="comment-time">${fmtTime(c.iso)}</span></div><div class="comment-body">${esc(c.body)}</div></div>`).join('') : '<div class="empty">No comments yet.</div>'}</div>
      <form id="commentForm" class="row">
        <textarea id="commentText" placeholder="Add a comment… (Ctrl/⌘+Enter to submit)" style="min-height:64px;flex:1">${esc(state.drawerDraft)}</textarea>
        <button class="btn primary" type="submit">Comment</button>
      </form>
    </div>

    <div class="section">
      <div class="section-title">Events</div>
      <div class="event-list">${events.length ? events.map((event) => `<div class="event event-${esc(event.kind)}">
        <div class="row spread"><span class="event-kind">${esc(String(event.kind).replace(/_/g, ' '))}</span><span class="event-time">${fmtTime(event.iso)}</span></div>
        ${event.payload ? `<div class="event-payload">${esc(JSON.stringify(event.payload).slice(0, 600))}</div>` : ''}
      </div>`).join('') : '<div class="empty">No events.</div>'}</div>
    </div>

    <div class="section">
      <div class="section-title">Worker log</div>
      <div class="log-block">
        <div class="log-head"><span>${t.status === 'running' ? 'Live · refreshing every ~2.5s' : 'Log'}</span><button class="btn small" data-drawer-action="refresh-log">Refresh</button></div>
        <pre id="workerLog" class="log-pre">${log ? esc(log) : '<span class="dim">No log output yet.</span>'}</pre>
      </div>
    </div>
  </div>`;

  const commentForm = $('#commentForm');
  if (commentForm) {
    commentForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      const value = $('#commentText').value.trim();
      if (!value) return;
      try {
        await api(`/api/tasks/${t.id}/comment`, { method: 'POST', body: { body: value } });
        state.drawerDraft = '';
        toast('Comment added', 'ok');
        await refreshAfterTaskChange();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  const assignSelect = $('#assignSelect');
  if (assignSelect) {
    assignSelect.addEventListener('change', async () => {
      try {
        await api(`/api/tasks/${t.id}/status`, { method: 'POST', body: { action: 'assign', profile: assignSelect.value } });
        toast(`Assigned to ${assignSelect.value}`, 'ok');
        await refreshAfterTaskChange();
      } catch (error) {
        toast(error.message, 'error');
      }
    });
  }

  const textarea = $('#commentText');
  if (textarea) {
    textarea.addEventListener('input', () => {
      state.drawerDraft = textarea.value;
    });
    textarea.addEventListener('keydown', (event) => {
      if ((event.metaKey || event.ctrlKey) && event.key === 'Enter') {
        event.preventDefault();
        commentForm.requestSubmit();
      }
    });
  }
}

async function refreshAfterTaskChange() {
  await Promise.all([loadBoard(), loadOverview()]);
  if (state.task) {
    try {
      const data = await api(`/api/tasks/${state.task.task.id}`);
      renderDrawer(data);
    } catch {
      /* ignore transient */
    }
  }
}

function startLogPolling() {
  stopLogPolling();
  state.logTimer = setInterval(async () => {
    if (!state.task || state.task.task.status !== 'running') return;
    try {
      const res = await fetch(`/api/tasks/${state.task.task.id}/log`);
      const text = stripAnsi(await res.text());
      const el = $('#workerLog');
      if (el) {
        el.textContent = text || 'No log output yet.';
        el.scrollTop = el.scrollHeight;
      }
    } catch {
      /* ignore transient network errors */
    }
  }, 2500);
}

function stopLogPolling() {
  if (state.logTimer) clearInterval(state.logTimer);
  state.logTimer = null;
}

function closeDrawer() {
  drawer.classList.remove('open');
  drawerBackdrop.classList.remove('show');
  drawer.setAttribute('aria-hidden', 'true');
  state.task = null;
  stopLogPolling();
}

async function handleDrawerAction(action) {
  if (!state.task) return;
  const id = state.task.task.id;

  try {
    if (action === 'reclaim') {
      const ok = await confirmModal({
        title: 'Reclaim stale claim?',
        body: 'This releases the current worker claim so the dispatcher can reassign the task. Use it when the run is stuck or the log shows an exit.',
        confirmText: 'Reclaim',
      });
      if (!ok) return;
      await api(`/api/tasks/${id}/status`, { method: 'POST', body: { action: 'reclaim', reason: 'Reclaimed from mission control' } });
      toast('Claim reclaimed', 'ok');
    } else if (action === 'promote') {
      await api(`/api/tasks/${id}/status`, { method: 'POST', body: { action: 'promote', reason: 'Promoted from mission control' } });
      toast('Task promoted to ready', 'ok');
    } else if (action === 'review') {
      const summary = await promptModal({
        title: 'Request review',
        label: 'Summary for the reviewer (optional)',
        multiline: true,
        placeholder: 'What changed, what passed, and what is left?',
      });
      if (summary === null) return;
      await api(`/api/tasks/${id}/status`, { method: 'POST', body: { action: 'review', summary: summary.trim() } });
      toast('Review requested', 'ok');
    } else if (action === 'complete') {
      const summary = await promptModal({
        title: 'Complete task',
        label: 'Completion summary (optional)',
        multiline: true,
        placeholder: 'Summarize the result, tests run, and any caveats.',
      });
      if (summary === null) return;
      await api(`/api/tasks/${id}/status`, { method: 'POST', body: { action: 'complete', summary: summary.trim() } });
      toast('Task completed', 'ok');
    } else if (action === 'block') {
      const reason = await promptModal({
        title: 'Block task',
        label: 'Reason (also recorded as a comment)',
        multiline: true,
        placeholder: 'Explain what is missing or needs a human decision.',
      });
      if (reason === null) return;
      await api(`/api/tasks/${id}/status`, { method: 'POST', body: { action: 'block', reason: reason.trim() } });
      toast('Task blocked', 'ok');
    } else if (action === 'copy') {
      await copyText(state.task.task.body || '', 'Brief copied');
      return;
    } else if (action === 'refresh-log') {
      const res = await fetch(`/api/tasks/${id}/log`);
      const el = $('#workerLog');
      if (el) {
        el.textContent = stripAnsi(await res.text()) || 'No log output yet.';
        el.scrollTop = el.scrollHeight;
      }
      return;
    }
  } catch (error) {
    toast(error.message, 'error');
    return;
  }

  await refreshAfterTaskChange();
}

/* Agents --------------------------------------------------------------- */

function renderAgents() {
  const data = state.agents;
  if (!data) {
    $('#view').innerHTML = '<div class="empty">Loading agents…</div>';
    return;
  }

  const runs = [];
  for (const task of data.tasks || []) {
    for (const run of task.runs || []) {
      runs.push({ ...run, taskId: task.id, taskTitle: task.title });
    }
  }
  runs.sort((a, b) => new Date(b.startedIso || 0) - new Date(a.startedIso || 0));

  $('#view').innerHTML = `<div class="page">
    <div class="page-head">
      <div>
        <h1>Agents</h1>
        <p>Profiles, active assignments, worker run history, and the failures that need a human.</p>
      </div>
      <div class="btn-row"><button class="btn" data-action="dispatch">Dispatch ready</button></div>
    </div>

    <div class="grid two">
      <div class="panel">
        <div class="panel-head"><div><div class="panel-title">Profiles</div><div class="panel-sub">Kanban assignees and their current load.</div></div></div>
        <div class="panel-body"><div class="agent-cards">${(data.agents || []).map((agent) => `
          <div class="agent-card">
            <div class="row spread"><div class="row"><span class="status-dot ${agent.activeCount ? 'dirty' : 'clean'}"></span><strong>${esc(agent.name)}</strong></div>${agent.onDisk ? '<span class="badge ok">on disk</span>' : ''}</div>
            <div class="agent-stats">
              <div><span>tasks</span><strong>${agent.taskCount ?? 0}</strong></div>
              <div><span>active</span><strong>${agent.activeCount ?? 0}</strong></div>
              <div><span>done</span><strong>${agent.completedCount ?? 0}</strong></div>
            </div>
            <div class="tiny dim">${esc(agent.counts || '—')}</div>
            ${agent.latestRun ? `<div class="tiny" style="margin-top:8px">Last run: ${esc(RUN_LABELS[agent.latestRun.status] || agent.latestRun.status)}${agent.latestRun.error ? ` — ${esc(snippet(agent.latestRun.error, 180))}` : ''}</div>` : ''}
            ${agent.activeTasks?.length ? `<div class="agent-active">${agent.activeTasks.map((t) => `<button class="chip" data-action="open-task" data-task="${esc(t.id)}">${esc(t.title)}</button>`).join('')}</div>` : ''}
          </div>`).join('') || '<div class="empty">No profiles.</div>'}</div>
      </div>
      <div class="panel">
        <div class="panel-head"><div><div class="panel-title">Worker runs</div><div class="panel-sub">Most recent attempts across the board.</div></div><span class="badge">${runs.length}</span></div>
        <div class="panel-body"><div class="history-list">${runs.length ? runs.slice(0, 30).map((run) => `<div class="history-item">
          <div><div class="history-title">${esc(run.taskTitle || run.taskId)}</div><div class="history-sub">${esc(RUN_LABELS[run.status] || run.status)} · ${fmtTime(run.startedIso)}${run.error ? ` · ${esc(snippet(run.error, 180))}` : ''}</div></div>
          <div class="history-side">${runPill(run.status)}<span class="tiny dim">${fmtDur(run.durationMs)}</span></div>
        </div>`).join('') : '<div class="empty">No runs yet.</div>'}</div></div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><div><div class="panel-title">Diagnostics</div><div class="panel-sub">Quota walls, credit exhaustion, and stale claims are surfaced here before they block the board.</div></div></div>
      <div class="panel-body"><div class="alert-list">${(state.overview?.alerts || []).length ? state.overview.alerts.map(alertHtml).join('') : '<div class="empty">No worker diagnostics.</div>'}</div></div>
    </div>
  </div>`;
}

/* Verify --------------------------------------------------------------- */

function checkCard(check, runId = null) {
  const status = check.status || 'pending';
  const iconName = status === 'passed' ? 'checkCircle' : status === 'failed' ? 'xCircle' : 'clock';
  return `<div class="check-card">
    <div class="check-head">
      <div class="check-icon ${status === 'passed' ? 'passed' : status === 'failed' ? 'failed' : status === 'running' ? 'running' : ''}">${icon(iconName)}</div>
      <div><div class="check-title">${esc(check.label || check.id)}</div><div class="check-sub">${esc(status)}${check.exitCode != null ? ` · exit ${esc(check.exitCode)}` : ''}${fmtDur(check.durationMs) ? ` · ${esc(fmtDur(check.durationMs))}` : ''}</div></div>
    </div>
    ${check.tail ? `<div class="check-body"><pre class="log-pre" style="max-height:180px">${esc(snippet(check.tail, 1800))}</pre></div>` : ''}
    <div class="check-meta">${check.log && runId ? `<button class="btn small" data-action="verify-log" data-run="${esc(runId)}" data-check="${esc(check.id)}">Full log</button>` : ''}${check.script ? `<code>${esc(check.script)}</code>` : ''}</div>
  </div>`;
}

function renderVerify() {
  const data = state.verify;
  if (!data) {
    $('#view').innerHTML = '<div class="empty">Loading verification…</div>';
    return;
  }
  const runs = data.runs || [];
  let run = null;
  if (state.verifyFocus) run = runs.find((r) => r.id === state.verifyFocus) || null;
  if (!run) run = runs.find((r) => r.kind === 'verify') || runs[0] || null;
  if (run) state.verifyFocus = run.id;

  const checks = run?.checks || [];
  const order = ['deps', 'typecheck', 'lint', 'test', 'build', 'install'];
  const byId = Object.fromEntries(checks.map((c) => [c.id, c]));
  const displayChecks = order.map((id) => byId[id]).filter(Boolean);

  const verdict = run
    ? `<span class="verdict ${esc(run.status)}">${esc(run.status)}</span>`
    : '<span class="verdict">no run</span>';

  $('#view').innerHTML = `<div class="page">
    <div class="page-head">
      <div>
        <h1>Verification Gate</h1>
        <p>Typecheck, lint, unit tests, and production build are run separately and persisted. The gate is the merge/release prerequisite.</p>
      </div>
      <div class="btn-row">
        <button class="btn" data-action="install-deps">Install dependencies</button>
        <button class="btn primary" data-action="run-gate">Run gate</button>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head">
        <div><div class="panel-title">${esc(run ? `${run.label || 'Verification'} · ${run.kind}` : 'No run yet')}</div><div class="panel-sub">${run ? `${esc(run.cwd)} · ${esc(run.branch || '—')} · ${esc(String(run.head || '').slice(0, 7) || '—')}` : 'Start a run to populate results.'}</div></div>
        ${verdict}
      </div>
      <div class="panel-body">
        ${run ? `<div class="verify-head" style="margin-bottom:14px">
          <div class="tiny dim">Started ${fmtTime(run.startedIso)} · finished ${fmtTime(run.finishedIso)} · ${fmtDur(run.finishedAt - run.startedAt)}</div>
          ${run.error ? `<div class="tiny" style="color:#ffb3b8">${esc(snippet(run.error, 500))}</div>` : ''}
        </div>
        <div class="check-grid">${displayChecks.map((c) => checkCard(c, run.id)).join('')}</div>` : '<div class="empty">No verification run has been recorded. Run the gate after dependencies are installed.</div>'}
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><div><div class="panel-title">Run history</div><div class="panel-sub">Latest first. Click a run to inspect its checks.</div></div><span class="badge">${runs.length}</span></div>
      <div class="panel-body"><div class="history-list">${runs.length ? runs.slice(0, 20).map((r) => `<button class="history-item" data-action="select-run" data-run="${esc(r.id)}">
        <div><div class="history-title">${esc(r.label || r.kind)} · ${esc(r.status)}</div><div class="history-sub">${fmtTime(r.startedIso)} · ${r.checks.filter((c) => c.status === 'passed').length}/${r.checks.length} checks passed</div></div>
        <div class="history-side">${runPill(r.status)}<span class="tiny dim">${rel(r.startedIso)}</span></div>
      </button>`).join('') : '<div class="empty">No runs yet.</div>'}</div></div>
    </div>
  </div>`;
}

async function startVerify() {
  try {
    const res = await api('/api/verify', { method: 'POST', body: {} });
    state.verifyFocus = res.run.id;
    toast('Verification started — this can take a minute.', 'ok', 3000);
    switchTab('verify');
    pollVerifyRun();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function startInstall() {
  try {
    const res = await api('/api/install', { method: 'POST', body: {} });
    toast('Dependency install started.', 'ok', 3000);
    state.verifyFocus = res.run.id;
    switchTab('verify');
    pollVerifyRun();
  } catch (error) {
    toast(error.message, 'error');
  }
}

let verifyPolling = false;
async function pollVerifyRun() {
  if (verifyPolling) return;
  verifyPolling = true;
  try {
    if (!state.verifyFocus) return;
    const res = await api(`/api/verify/${state.verifyFocus}`);
    const run = res.run;
    state.verify = state.verify || { runs: [] };
    const idx = state.verify.runs.findIndex((r) => r.id === run.id);
    if (idx >= 0) state.verify.runs[idx] = run;
    else state.verify.runs.unshift(run);
    state.verify.latest = run;
    renderVerify();
    if (run.status === 'running') setTimeout(pollVerifyRun, 2000);
  } catch (error) {
    if (!String(error.message).includes('not found')) toast(error.message, 'error');
  } finally {
    verifyPolling = false;
  }
}

async function loadVerify() {
  try {
    state.verify = await api('/api/verify');
    if (!state.verifyFocus) {
      state.verifyFocus = (state.verify.runs.find((r) => r.kind === 'verify') || state.verify.runs[0])?.id || null;
    }
    renderVerify();
    if ((state.verify.runs.find((r) => r.id === state.verifyFocus) || {}).status === 'running') pollVerifyRun();
  } catch (error) {
    $('#view').innerHTML = `<div class="empty">Could not load verification: ${esc(error.message)}</div>`;
  }
}

async function openVerifyLog(runId, checkId) {
  try {
    const res = await fetch(`/api/verify/${runId}/log/${checkId}`);
    const text = await res.text();
    openModal(`<div class="modal-head"><h2 id="modalTitle">Log · ${esc(checkId)}</h2><button class="btn ghost icon" data-modal-action="close" aria-label="Close">${icon('close')}</button></div>
      <div class="modal-body" style="padding:0"><pre class="log-pre" style="max-height:65vh">${esc(text || '(empty log)')}</pre></div>
      <div class="modal-foot"><button class="btn" data-modal-action="close">Close</button></div>`, 'modal-content diff-modal');
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* Review --------------------------------------------------------------- */

function candidateHtml(candidate) {
  const latest = candidate.latestRun;
  const protectedFiles = candidate.protectedFiles || [];
  const canMerge = protectedFiles.length === 0;
  return `<div class="candidate">
    <div class="candidate-head">
      <div>
        <div class="row wrap">${statusPill(candidate.status)} ${tierBadge(candidate.tier)} ${candidate.protectedFiles?.length ? '<span class="badge bad">protected path</span>' : ''}</div>
        <div class="candidate-title">${esc(candidate.title)}</div>
        <div class="candidate-meta"><span class="badge mono">${esc(candidate.branch)}</span><span class="badge assignee">${esc(candidate.assignee || 'unassigned')}</span><span class="badge">${candidate.ahead} ahead</span><span class="badge">${candidate.behind} behind</span></div>
      </div>
      <div class="row">
        <button class="btn small" data-action="candidate-files" data-task="${esc(candidate.taskId)}">Files</button>
        ${canMerge ? `<button class="btn small primary" data-action="merge" data-task="${esc(candidate.taskId)}">Merge &amp; test</button>` : '<span class="badge bad">Merge blocked</span>'}
      </div>
    </div>
    <div class="candidate-body">
      <div>
        <div class="tiny dim" style="margin-bottom:6px">Changed files (${candidate.fileCount})</div>
        <div class="small" style="max-height:150px;overflow:auto">${candidate.files.slice(0, 40).map((f) => `<div class="mono" style="color:var(--muted)">${esc(f)}</div>`).join('') || '<span class="dim">—</span>'}</div>
      </div>
      <div>
        <div class="candidate-stats">
          <div class="stat-inline"><div class="k">Stat</div><div class="v small">${esc(candidate.stat || '—')}</div></div>
          <div class="stat-inline"><div class="k">Latest run</div><div class="v small">${latest ? esc(RUN_LABELS[latest.status] || latest.status) : '—'}</div></div>
        </div>
        ${latest?.error ? `<div class="tiny" style="color:#ffb3b8;margin-top:8px">${esc(snippet(latest.error, 400))}</div>` : ''}
        ${protectedFiles.length ? `<div class="tiny" style="color:#f7cd85;margin-top:8px">Protected: ${esc(protectedFiles.join(', '))}. The pane will not merge a branch that touches a protected path; remove or reassign those files first.</div>` : ''}
      </div>
    </div>
  </div>`;
}

function renderReview() {
  const d = state.integration;
  if (!d) {
    $('#view').innerHTML = '<div class="empty">Loading integration state…</div>';
    return;
  }
  const repo = d.repo;
  const candidates = d.candidates || [];

  $('#view').innerHTML = `<div class="page">
    <div class="page-head">
      <div>
        <h1>Review</h1>
        <p>Inspect working-tree changes and merge candidates. Merges run the full gate on main and never force-push.</p>
      </div>
      <div class="btn-row"><button class="btn" data-action="refresh-review">Refresh</button><button class="btn primary" data-action="run-gate">Run gate</button></div>
    </div>

    ${state.pendingMerge ? pendingMergeHtml() : ''}

    <div class="panel">
      <div class="panel-head">
        <div><div class="panel-title">Main workspace</div><div class="panel-sub">${esc(repo.cwd)}</div></div>
        ${repo.dirty ? '<span class="badge warn">dirty</span>' : '<span class="badge ok">clean</span>'}
      </div>
      <div class="panel-body">
        <div class="repo-status">
          <div class="repo-stat"><div class="k">Branch</div><div class="v">${esc(repo.branch)}</div></div>
          <div class="repo-stat"><div class="k">Head</div><div class="v mono">${esc(String(repo.head).slice(0, 8))}</div></div>
          <div class="repo-stat"><div class="k">Ahead / behind</div><div class="v">${repo.ahead ?? '—'} / ${repo.behind ?? '—'}</div></div>
          <div class="repo-stat"><div class="k">Changed files</div><div class="v">${repo.changedCount}</div></div>
          <div class="repo-stat"><div class="k">Protected paths</div><div class="v">${repo.protectedFiles?.length || 0}</div></div>
          <div class="repo-stat"><div class="k">Tier</div><div class="v">${esc(repo.tier || '—')}</div></div>
        </div>
        <div class="divider" style="margin:14px 0"></div>
        <div class="row spread" style="margin-bottom:8px"><div class="panel-sub">Changed files</div><div class="tiny dim">${repo.untrackedCount || 0} untracked</div></div>
        <div style="max-height:360px;overflow:auto;border:1px solid var(--border);border-radius:10px">
          <table class="file-table">
            <thead><tr><th></th><th>Status</th><th>Path</th><th style="text-align:right">Protected</th></tr></thead>
            <tbody>${repo.changed.map((file) => `<tr data-action="diff" data-file="${esc(file.path)}" style="cursor:pointer">
              <td><span class="status-letter">${esc(file.status)}</span></td>
              <td class="mono small">${esc(file.status)}</td>
              <td><span class="mono small">${esc(file.path)}</span>${isProtected(file.path) ? ' <span class="badge bad">protected</span>' : ''}</td>
              <td style="text-align:right">${isProtected(file.path) ? '<span class="badge bad">yes</span>' : '<span class="dim">—</span>'}</td>
            </tr>`).join('') || '<tr><td colspan="4" class="dim" style="padding:18px;text-align:center">No changes.</td></tr>'}</tbody>
          </table>
        </div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><div><div class="panel-title">Merge candidates</div><div class="panel-sub">Done/review tasks with commits that are not on main.</div></div><span class="badge">${candidates.length}</span></div>
      <div class="panel-body"><div class="candidates">${candidates.length ? candidates.map(candidateHtml).join('') : '<div class="empty">No candidates. Finish a task and commit its branch first.</div>'}</div></div>
    </div>
  </div>`;
}

function isProtected(filePath) {
  const p = String(filePath).replace(/\\/g, '/');
  return p === 'src/types/shear.ts' || p === 'AGENTS.md' || p === 'LICENSE' || p.startsWith('.github/workflows/');
}

function pendingMergeHtml() {
  const pm = state.pendingMerge;
  const run = pm.run;
  const ok = run?.status === 'passed';
  return `<div class="panel" style="border-color:${ok ? 'rgba(47,214,168,.45)' : run?.status === 'failed' ? 'rgba(255,95,109,.45)' : 'var(--border-strong)'}">
    <div class="panel-head">
      <div><div class="panel-title">Merge ${esc(pm.taskId)}</div><div class="panel-sub">${esc(pm.mergeCommit ? `commit ${pm.mergeCommit.slice(0, 8)}` : 'merging…')} · main gate: ${esc(run ? run.status : 'running')}</div></div>
      <span class="verdict ${esc(run?.status || 'running')}">${esc(run ? run.status : 'running')}</span>
    </div>
    <div class="panel-body">
      ${run ? `<div class="check-grid">${run.checks.map((c) => checkCard(c, run.id)).join('')}</div>` : '<div class="empty">Starting verification on main…</div>'}
      <div class="btn-row" style="margin-top:12px">
        <button class="btn small danger" data-action="revert" data-commit="${esc(pm.mergeCommit || '')}">Revert merge</button>
        <button class="btn small" data-action="push">Push main to origin</button>
        <button class="btn small" data-action="refresh-review">Refresh</button>
      </div>
    </div>
  </div>`;
}

async function openCandidateFiles(taskId) {
  const candidate = (state.integration?.candidates || []).find((c) => c.taskId === taskId);
  if (!candidate) return;
  openModal(`<div class="modal-head"><div><h2 id="modalTitle">${esc(candidate.title)}</h2><div class="panel-sub">${candidate.fileCount} file(s) · ${esc(candidate.branch)}</div></div><button class="btn ghost icon" data-modal-action="close" aria-label="Close">${icon('close')}</button></div>
    <div class="modal-body" style="padding:12px 16px 16px"><div class="diff-file-list" style="max-height:none;border:0;padding:0">${candidate.files.map((f) => `<button class="diff-file" data-action="diff" data-file="${esc(f)}"><span class="status-letter">M</span><span class="mono">${esc(f)}</span></button>`).join('') || '<div class="empty">No files.</div>'}</div></div>
    <div class="modal-foot"><button class="btn" data-modal-action="close">Close</button></div>`, 'modal-content diff-modal');
}

async function openDiffModal(filePath) {
  try {
    const data = await api(`/api/diff?path=${encodeURIComponent(filePath)}`);
    openModal(`<div class="modal-head"><div><h2 id="modalTitle">${esc(filePath)}</h2><div class="panel-sub">${data.untracked ? 'Untracked file' : 'Diff vs HEAD'} · ${fmtDur(data.bytes)}</div></div><button class="btn ghost icon" data-modal-action="close" aria-label="Close">${icon('close')}</button></div>
      <div class="modal-body" style="padding:0">${diffToHtml(data.text)}</div>
      <div class="modal-foot"><button class="btn" data-modal-action="close">Close</button></div>`, 'modal-content diff-modal');
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function mergeCandidate(taskId) {
  const candidate = (state.integration?.candidates || []).find((c) => c.taskId === taskId);
  if (!candidate) return;
  const ok = await confirmModal({
    title: 'Merge into main?',
    body: `This will create a merge commit for <strong>${esc(candidate.title)}</strong> (${esc(candidate.branch)}), then run the full verification gate on main. It will not push. Review the gate result before pushing.`,
    confirmText: 'Merge & test',
  });
  if (!ok) return;

  try {
    const res = await api('/api/merge', { method: 'POST', body: { taskId, confirm: true } });
    if (!res.ok) throw new Error(res.error);
    if (res.merge.alreadyMerged) {
      toast('Task was already merged.', 'warn');
      await loadIntegration();
      return;
    }
    state.pendingMerge = {
      taskId,
      mergeCommit: res.merge.mergeCommit,
      verifyRunId: res.verifyRun?.id || null,
      run: null,
    };
    toast('Merged. Running gate on main…', 'ok');
    await pollPendingMerge();
    await loadIntegration();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function pollPendingMerge() {
  const pm = state.pendingMerge;
  if (!pm) return;
  if (!pm.verifyRunId) {
    pm.run = null;
    renderReview();
    return;
  }
  try {
    const res = await api(`/api/verify/${pm.verifyRunId}`);
    pm.run = res.run;
    renderReview();
    if (res.run.status === 'running') setTimeout(pollPendingMerge, 2000);
    else toast(`Merge gate ${res.run.status}.`, res.run.status === 'passed' ? 'ok' : 'error');
  } catch (error) {
    pm.run = null;
    renderReview();
    toast(error.message, 'error');
  }
}

async function revertMerge(mergeCommit) {
  const ok = await confirmModal({
    title: 'Revert merge?',
    body: `This creates a revert commit for merge ${String(mergeCommit).slice(0, 8)} on main. The original branch history is preserved.`,
    confirmText: 'Revert',
    danger: true,
  });
  if (!ok) return;
  try {
    const res = await api('/api/merge/revert', { method: 'POST', body: { mergeCommit, confirm: true } });
    if (!res.ok) throw new Error(res.error);
    toast('Revert committed.', 'ok');
    state.pendingMerge = null;
    await loadIntegration();
  } catch (error) {
    toast(error.message, 'error');
  }
}

async function pushMain() {
  const ok = await confirmModal({
    title: 'Push main to origin?',
    body: 'This pushes the current main branch. It does not force. Confirm the commit history and gate before doing this.',
    confirmText: 'Push main',
  });
  if (!ok) return;
  try {
    const res = await api('/api/merge/push', { method: 'POST', body: { confirm: true } });
    if (!res.ok) throw new Error(res.error);
    toast('Pushed main.', 'ok');
    await loadIntegration();
  } catch (error) {
    toast(error.message, 'error');
  }
}

/* Release -------------------------------------------------------------- */

function renderRelease() {
  const d = state.release;
  if (!d) {
    $('#view').innerHTML = '<div class="empty">Loading release metadata…</div>';
    return;
  }
  const checklist = d.checklist || [];
  $('#view').innerHTML = `<div class="page">
    <div class="page-head">
      <div>
        <h1>Release</h1>
        <p>Draft notes and guardrails. Tagging and pushing are intentionally manual, with the gate required first.</p>
      </div>
      <div class="btn-row"><button class="btn" data-action="copy-release">Copy notes</button></div>
    </div>

    <div class="release-hero">
      <div class="panel">
        <div class="panel-body">
          <div class="hero-kicker">Current / target</div>
          <div class="row spread" style="margin-top:8px">
            <div><div class="tiny dim">Current</div><div class="big-value" style="font-size:30px">v${esc(d.currentVersion)}</div></div>
            <div class="spacer"></div>
            <div style="text-align:right"><div class="tiny dim">Target (${esc(d.suggestedBump)})</div><div class="big-value" style="font-size:30px">v${esc(d.targetVersion)}</div></div>
          </div>
          <div class="row wrap" style="margin-top:16px">
            <span class="pill">Latest tag: <strong>${esc(d.latestTag || '—')}</strong></span>
            <span class="pill">Commits since tag: <strong>${d.commitCount}</strong></span>
            <span class="pill">Branch: <strong>${esc(d.repo.branch)}</strong></span>
            <span class="pill">Head: <strong>${esc(String(d.repo.head).slice(0, 7))}</strong></span>
          </div>
        </div>
      </div>
      <div class="panel">
        <div class="panel-head"><div><div class="panel-title">Guardrails</div><div class="panel-sub">All must be true before a tag.</div></div></div>
        <div class="panel-body"><div class="checklist">${checklist.map((item) => `<div class="check-item ${item.ok ? 'ok' : 'bad'}"><div class="check-icon">${icon(item.ok ? 'checkCircle' : 'xCircle')}</div><div><div class="check-title">${esc(item.label)}</div><div class="check-detail">${esc(item.detail)}</div></div></div>`).join('')}</div></div>
      </div>
    </div>

    <div class="panel">
      <div class="panel-head"><div><div class="panel-title">Changelog draft</div><div class="panel-sub">Generated from commits since the latest tag.</div></div><span class="badge">${esc(d.suggestedBump)}</span></div>
      <div class="panel-body"><div class="changelog">${d.changelog ? renderMarkdown(d.changelog) : '<div class="empty">No commits since the last tag.</div>'}</div></div>
    </div>

    <div class="panel">
      <div class="panel-head"><div><div class="panel-title">Commands</div><div class="panel-sub">Review and run manually. The pane never tags or pushes.</div></div></div>
      <div class="panel-body"><pre class="commands">${esc(d.commands)}</pre>
        <div class="btn-row" style="margin-top:12px"><button class="btn small" data-action="copy-commands">Copy commands</button><button class="btn small" data-action="copy-notes">Copy notes</button></div></div>
    </div>
  </div>`;
}

/* Mission creation ----------------------------------------------------- */

function slugify(value) {
  return String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48) || 'mission';
}

function openMissionModal() {
  const agentOptions = (state.agents?.agents || []).map((a) => `<option value="${esc(a.name)}">${esc(a.name)}</option>`).join('') || '<option value="default">default</option>';
  const template = `# Mission — New Shear Studio change

## Objective
Describe the outcome and the user-visible problem.

## Lane / tier
- Lane: \`src/components/**\`
- Tier: **B** — feature/core logic. Commit to your task branch only; do not push or merge to main.

## Context
Reference the locked contract, existing store/geometry, and the affected lane. Keep the diff reviewable.

## Acceptance criteria
1. The requested behavior works end to end.
2. \`npm run verify\` exits 0 (typecheck, lint, unit tests, production build).
3. No protected path is modified: \`src/types/shear.ts\`, \`.github/workflows/*\`, \`AGENTS.md\`, \`LICENSE\`.
4. If a protected path or contract change is required, stop and flag it instead of editing it.

## Working rules
- Work in the assigned git worktree/branch. Commit with a clear message.
- Do not push, force-push, or merge to main.
- Run the full gate after substantive changes; never fake or bypass a check.
- Report exact commands, exit codes, changed files, and residual risks.

## Report back with
- Files changed and why
- Verify result per check
- Manual steps verified
- Residual risks / next steps`;

  openModal(`<div class="modal-head"><h2 id="modalTitle">New mission</h2><button class="btn ghost icon" data-modal-action="cancel" aria-label="Close">${icon('close')}</button></div>
    <form id="missionForm">
      <div class="modal-body">
        <div class="form">
          <div class="field"><label for="mTitle">Title</label><input id="mTitle" type="text" placeholder="e.g. Add text-to-path conversion" /></div>
          <div class="form-row">
            <div class="field"><label for="mPriority">Priority</label><select id="mPriority"><option value="1">1 — urgent</option><option value="2" selected>2 — normal</option><option value="3">3 — backlog</option></select></div>
            <div class="field"><label for="mAssignee">Assignee</label><select id="mAssignee">${agentOptions}</select></div>
          </div>
          <div class="field"><label for="mBranch">Branch (optional)</label><input id="mBranch" type="text" placeholder="wt/mission-name" /><div class="hint">Generated from the title if left blank.</div></div>
          <div class="field"><label for="mBody">Mission brief (markdown)</label><textarea id="mBody">${esc(template)}</textarea></div>
        </div>
      </div>
      <div class="modal-foot"><button type="button" class="btn" data-modal-action="cancel">Cancel</button><button type="submit" class="btn primary">Create mission</button></div>
    </form>`, 'modal-content');

  const form = $('#missionForm');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const title = $('#mTitle').value.trim();
    const body = $('#mBody').value.trim();
    if (!title || !body) {
      toast('Title and mission body are required.', 'warn');
      return;
    }
    let branch = $('#mBranch').value.trim();
    if (!branch) branch = `wt/mc-${slugify(title)}-${Date.now().toString(36)}`;
    try {
      await api('/api/tasks', { method: 'POST', body: { title, body, priority: Number($('#mPriority').value), branch, assignee: $('#mAssignee').value } });
      closeModal();
      toast('Mission created and queued to ready.', 'ok');
      switchTab('board');
      await Promise.all([loadBoard(), loadOverview()]);
    } catch (error) {
      toast(error.message, 'error');
    }
  });
}

/* Tab loading ---------------------------------------------------------- */

async function loadBoard() {
  try {
    state.board = await api('/api/board');
    if (state.tab === 'board') renderBoard();
  } catch (error) {
    if (state.tab === 'board') $('#view').innerHTML = `<div class="empty">Could not load board: ${esc(error.message)}</div>`;
  }
}

async function loadOverview() {
  try {
    const [overview, verify] = await Promise.all([api('/api/overview'), api('/api/verify').catch(() => null)]);
    state.overview = overview;
    state.verify = verify || state.verify;
    renderTopbar(overview);
    if (state.tab === 'overview') renderOverview();
  } catch (error) {
    setConn(false, 'offline');
  }
}

async function loadAgentsData() {
  try {
    state.agents = await api('/api/agents');
    if (state.tab === 'agents') renderAgents();
  } catch (error) {
    if (state.tab === 'agents') $('#view').innerHTML = `<div class="empty">Could not load agents: ${esc(error.message)}</div>`;
  }
}

async function loadIntegration() {
  try {
    state.integration = await api('/api/integration');
    if (state.tab === 'review') renderReview();
  } catch (error) {
    if (state.tab === 'review') $('#view').innerHTML = `<div class="empty">Could not load integration: ${esc(error.message)}</div>`;
  }
}

async function loadRelease() {
  try {
    state.release = await api('/api/release');
    if (state.tab === 'release') renderRelease();
  } catch (error) {
    if (state.tab === 'release') $('#view').innerHTML = `<div class="empty">Could not load release: ${esc(error.message)}</div>`;
  }
}

async function refreshCurrent() {
  if (isTyping()) return;
  try {
    if (state.tab === 'overview') await loadOverview();
    else if (state.tab === 'board') await loadBoard();
    else if (state.tab === 'agents') await loadAgentsData();
    else if (state.tab === 'verify') await loadVerify();
    else if (state.tab === 'review') await loadIntegration();
    else if (state.tab === 'release') await loadRelease();
  } catch {
    /* individual loaders show their own errors */
  }
}

function switchTab(tab) {
  state.tab = tab;
  $$('.tab').forEach((btn) => btn.classList.toggle('active', btn.dataset.tab === tab));
  stopLogPolling();

  if (tab === 'overview') loadOverview();
  else if (tab === 'board') loadBoard();
  else if (tab === 'agents') loadAgentsData();
  else if (tab === 'verify') loadVerify();
  else if (tab === 'review') loadIntegration();
  else if (tab === 'release') loadRelease();
}

/* Modal actions -------------------------------------------------------- */

modalContent.addEventListener('click', (event) => {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;
  if (action === 'close') closeModal();
  else if (action === 'diff') openDiffModal(btn.dataset.file);
  else if (action === 'candidate-files') openCandidateFiles(btn.dataset.task);
  else if (action === 'verify-log') openVerifyLog(btn.dataset.run, btn.dataset.check);
});

$('#modalBackdrop').addEventListener('click', closeModal);

$('#view').addEventListener('click', async (event) => {
  const btn = event.target.closest('[data-action]');
  if (!btn) return;
  const action = btn.dataset.action;

  try {
    if (action === 'open-task') return openTask(btn.dataset.task);
    if (action === 'run-gate') return startVerify();
    if (action === 'install-deps') return startInstall();
    if (action === 'dispatch') return dispatchTasks(1);
    if (action === 'new-mission') return openMissionModal();
    if (action === 'go-board') return switchTab('board');
    if (action === 'go-verify') return switchTab('verify');
    if (action === 'go-review') return switchTab('review');
    if (action === 'go-release') return switchTab('release');
    if (action === 'go-agents') return switchTab('agents');
    if (action === 'select-run') {
      state.verifyFocus = btn.dataset.run;
      renderVerify();
      return;
    }
    if (action === 'refresh-review') return loadIntegration();
    if (action === 'candidate-files') return openCandidateFiles(btn.dataset.task);
    if (action === 'diff') return openDiffModal(btn.dataset.file);
    if (action === 'merge') return mergeCandidate(btn.dataset.task);
    if (action === 'revert') return revertMerge(btn.dataset.commit);
    if (action === 'push') return pushMain();
    if (action === 'copy-commands') {
      const commands = state.release?.commands || '';
      await copyText(commands, 'Commands copied');
      return;
    }
    if (action === 'copy-notes') {
      const notes = buildReleaseNotes();
      await copyText(notes, 'Release notes copied');
      return;
    }
    if (action === 'copy-release') {
      await copyText(buildReleaseNotes(), 'Release notes copied');
      return;
    }
    if (action === 'task-reclaim' || action === 'task-promote') {
      if (!state.overview) return;
      const task = (state.overview.recentTasks || []).find((t) => t.id === btn.dataset.task) ||
        (state.board?.tasks || []).find((t) => t.id === btn.dataset.task);
      if (!task) return;
      if (action === 'task-reclaim') {
        const ok = await confirmModal({ title: 'Reclaim claim?', body: 'Release the current worker claim so the dispatcher can reassign it.', confirmText: 'Reclaim' });
        if (!ok) return;
        await api(`/api/tasks/${task.id}/status`, { method: 'POST', body: { action: 'reclaim', reason: 'Reclaimed from mission control' } });
        toast('Claim reclaimed', 'ok');
      } else {
        await api(`/api/tasks/${task.id}/status`, { method: 'POST', body: { action: 'promote', reason: 'Promoted from mission control' } });
        toast('Task promoted to ready', 'ok');
      }
      await Promise.all([loadBoard(), loadOverview()]);
      return;
    }
  } catch (error) {
    toast(error.message, 'error');
  }
});

function buildReleaseNotes() {
  const d = state.release;
  if (!d) return '';
  return [
    '# Shear Studio — Release Notes',
    '',
    `## v${d.targetVersion} — ${new Date().toISOString().slice(0, 10)}`,
    '',
    d.changelog || '',
    '',
    '## Verification',
    d.latestVerify ? `Gate run \`${d.latestVerify.id}\`: **${d.latestVerify.status}**` : 'No gate run recorded.',
    '',
    '## Guardrails',
    '- Protected paths were not modified.',
    '- No force-push was used.',
    '',
  ].join('\n');
}

/* Global wiring -------------------------------------------------------- */

$$('.tab').forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

$('#refreshBtn').addEventListener('click', () => refreshCurrent());
$('#dispatchBtn').addEventListener('click', () => dispatchTasks(1));
$('#quickVerifyBtn').addEventListener('click', () => startVerify());

drawerBackdrop.addEventListener('click', closeDrawer);

document.addEventListener('keydown', (event) => {
  if (event.key === 'Escape') {
    if (modal.classList.contains('open')) closeModal();
    else if (drawer.classList.contains('open')) closeDrawer();
  }
});

function dispatchTasks(max = 1) {
  return api('/api/dispatch', { method: 'POST', body: { max } })
    .then((result) => {
      const spawned = result.spawned || [];
      toast(spawned.length ? `Dispatched ${spawned.length} task(s).` : 'No ready tasks to dispatch.', spawned.length ? 'ok' : 'warn');
      return Promise.all([loadBoard(), loadOverview()]);
    })
    .catch((error) => toast(error.message, 'error'));
}

async function pollPendingMergeSafe() {
  await pollPendingMerge();
}

// Expose a tiny hook for debugging in the console.
window.missionControl = {
  state,
  refresh: refreshCurrent,
  loadBoard,
  loadOverview,
  loadAgentsData,
  loadIntegration,
  loadRelease,
};

async function init() {
  $('#view').innerHTML = '<div class="empty">Loading mission control…</div>';
  await Promise.all([loadOverview(), loadBoard()]);
  setConn(true, 'live');
  setInterval(() => refreshCurrent(), 4000);
  setInterval(() => {
    if (state.pendingMerge) pollPendingMergeSafe();
  }, 2500);
}

init();
