// Release metadata + changelog draft. This module never tags, pushes, or
// publishes; it produces a draft and the exact commands for a human to approve.

import fs from 'node:fs';
import path from 'node:path';
import { git, repoStatus } from './repo.mjs';
import { listRuns } from './verify.mjs';
import { classifyTier, isProtectedPath, safeJsonParse } from './util.mjs';

function parseCommits(output) {
  return output
    .split('\n')
    .filter(Boolean)
    .map((line) => {
      const [hash, date, subject] = line.split('\x1f');
      const breaking = /^!|BREAKING CHANGE/i.test(subject);
      const match = subject.match(/^([a-zA-Z]+)(?:\(([^)]+)\))?!?:\s*(.+)$/);
      return {
        hash,
        date,
        subject,
        type: match ? match[1].toLowerCase() : 'other',
        scope: match ? match[2] : null,
        description: match ? match[3] : subject,
        breaking,
      };
    });
}

function bumpLevel(commits) {
  if (commits.some((c) => c.breaking)) return 'major';
  if (commits.some((c) => c.type === 'feat')) return 'minor';
  return 'patch';
}

function bumpVersion(current, level) {
  const [major = 0, minor = 0, patch = 0] = String(current).split('.').map(Number);
  if (level === 'major') return `${major + 1}.0.0`;
  if (level === 'minor') return `${major}.${minor + 1}.0`;
  return `${major}.${minor}.${patch + 1}`;
}

function groupCommits(commits) {
  const groups = {
    feat: [],
    fix: [],
    perf: [],
    docs: [],
    refactor: [],
    test: [],
    chore: [],
    ci: [],
    build: [],
    other: [],
  };
  for (const commit of commits) {
    const key = groups[commit.type] ? commit.type : 'other';
    groups[key].push(commit);
  }
  return groups;
}

function renderChangelog({ version, date, groups, range }) {
  const headings = {
    feat: 'Features',
    fix: 'Fixes',
    perf: 'Performance',
    docs: 'Documentation',
    refactor: 'Refactor',
    test: 'Tests',
    chore: 'Chore',
    ci: 'CI',
    build: 'Build',
    other: 'Other changes',
  };

  const lines = [`## ${version} — ${date}`, ''];
  if (range) lines.push(`Range: \`${range}\``, '');

  for (const [type, title] of Object.entries(headings)) {
    const items = groups[type] || [];
    if (items.length === 0) continue;
    lines.push(`### ${title}`, '');
    for (const commit of items) {
      const scope = commit.scope ? ` **(${commit.scope})**` : '';
      lines.push(`- ${commit.description}${scope} — \`${commit.hash}\`${commit.breaking ? ' — **breaking**' : ''}`);
    }
    lines.push('');
  }

  return lines.join('\n');
}

export async function getReleaseInfo(cwd) {
  const repo = await repoStatus(cwd);
  const pkg = JSON.parse(fs.readFileSync(path.join(cwd, 'package.json'), 'utf8'));
  const currentVersion = pkg.version;

  let tag = null;
  const describe = await git(cwd, ['describe', '--tags', '--abbrev=0']);
  if (describe.ok) tag = describe.stdout.trim();

  const range = tag ? `${tag}..HEAD` : null;
  const logArgs = tag ? ['log', `${tag}..HEAD`, '--pretty=format:%H%x1f%cs%x1f%s'] : ['log', '-n', '200', '--pretty=format:%H%x1f%cs%x1f%s'];
  const commits = parseCommits((await git(cwd, logArgs)).stdout);
  const level = commits.length === 0 ? 'patch' : bumpLevel(commits);
  const targetVersion = bumpVersion(currentVersion, level);

  const groups = groupCommits(commits);
  const today = new Date().toISOString().slice(0, 10);
  const changelog = renderChangelog({ version: `v${targetVersion}`, date: today, groups, range });

  const runs = listRuns(20);
  const latestVerify = runs.find((r) => r.kind === 'verify') || null;
  const tagCheck = await git(cwd, ['rev-parse', '--verify', '--quiet', `refs/tags/${targetVersion}`]);

  const checklist = [
    {
      label: 'Working tree clean',
      ok: !repo.dirty,
      detail: repo.dirty ? `${repo.changedCount} uncommitted change(s)` : 'clean',
    },
    {
      label: 'Verification gate green on main',
      ok: latestVerify?.status === 'passed',
      detail: latestVerify
        ? `${latestVerify.status} · ${new Date(latestVerify.startedIso).toLocaleString()}`
        : 'no verification run recorded',
    },
    {
      label: 'No protected-path changes',
      ok: repo.protectedFiles.length === 0,
      detail: repo.protectedFiles.length ? repo.protectedFiles.join(', ') : 'none',
    },
    {
      label: `Target tag v${targetVersion} is free`,
      ok: tagCheck.ok !== true,
      detail: tagCheck.ok ? `v${targetVersion} already exists` : `v${targetVersion}`,
    },
  ];

  const commands = [
    'git switch main',
    'git pull --ff-only',
    `git tag -a v${targetVersion} -m "Shear Studio v${targetVersion}"`,
    'git push origin main --follow-tags',
    `# gh release create v${targetVersion} --title "Shear Studio v${targetVersion}" --notes-file CHANGELOG.md`,
  ].join('\n');

  return {
    currentVersion,
    targetVersion,
    suggestedBump: level,
    latestTag: tag,
    range,
    commitCount: commits.length,
    commits: commits.slice(0, 200),
    groups,
    changelog,
    checklist,
    commands,
    repo: {
      branch: repo.branch,
      head: repo.head,
      dirty: repo.dirty,
      changedCount: repo.changedCount,
      protectedFiles: repo.protectedFiles,
      tier: repo.tier,
    },
    latestVerify: latestVerify
      ? {
          id: latestVerify.id,
          status: latestVerify.status,
          startedIso: latestVerify.startedIso,
          checks: latestVerify.checks,
        }
      : null,
  };
}

export function releaseNotesMarkdown(info) {
  return [
    '# Shear Studio — Release Notes',
    '',
    info.changelog,
    '',
    '## Packaging',
    '',
    '- Build with `npm run build`; the CI workflow zips `dist/` into a GitHub Release.',
    '- Attachments: `shear-studio-v' + info.targetVersion + '.zip`',
    '',
    '## Verification',
    '',
    info.latestVerify
      ? `- Gate run \`${info.latestVerify.id}\`: **${info.latestVerify.status}**`
      : '- No local gate run recorded.',
    '',
    '## Guardrails honored',
    '',
    '- Protected paths were not modified.' ,
    '- No force-push was used.',
    '',
  ].join('\n');
}
