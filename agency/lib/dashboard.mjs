const STATUSES = { doing: 'In progress', blocked: 'Blocked', todo: 'To do', done: 'Done' };
const FEED_LIMIT = 40;

const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

const inline = (value) => String(value).replace(/\s+/g, ' ').trim();
const count = (tasks, status) => tasks.filter((task) => task.status === status).length;
const byStatus = (tasks) =>
  Object.keys(STATUSES).flatMap((status) => tasks.filter((task) => task.status === status));
const time = (iso) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

function taskLine(task) {
  const details = [
    task.worker && task.status !== 'todo' ? `by ${inline(task.worker)}` : `for ${task.role}`,
    task.files.length ? `files: ${task.files.join(', ')}` : null,
    task.dependsOn.length ? `after: ${task.dependsOn.join(', ')}` : null,
  ].filter(Boolean);
  return `- [${STATUSES[task.status]}] ${task.id}: ${inline(task.title)} (${details.join('; ')})`;
}

const logLine = (entry) =>
  `- ${time(entry.at)} ${entry.kind}${entry.task ? ` ${entry.task}` : ''}, ${inline(entry.by)}: ${inline(entry.text)}`;

function section(title, lines) {
  return lines.length ? ['', `### ${title}`, ...lines] : [];
}

/** The view agents read: who is doing what, which files are taken, and what was handed over. */
export function renderJob({ job, title, tasks, log }) {
  const ofKind = (kind) => log.filter((entry) => entry.kind === kind).map(logLine);
  return [
    `## ${job}: ${inline(title)}`,
    `${count(tasks, 'done')} of ${tasks.length} tasks done`,
    ...section('Tasks', byStatus(tasks).map(taskLine)),
    ...section('Decisions', ofKind('decision')),
    ...section('Handoffs', ofKind('handoff')),
    ...section('Blocked', ofKind('blocked')),
    ...section('Notes', ofKind('note')),
  ].join('\n');
}

export function renderMarkdown(jobs, { updatedAt }) {
  const body = jobs.length ? jobs.map(renderJob).join('\n\n') : 'No jobs yet.';
  return `# Agency dashboard\n\nUpdated ${time(updatedAt)}\n\n${body}\n`;
}

const STYLE = `
:root{color-scheme:light dark;--bg:light-dark(#f6f7f8,#15181b);--card:light-dark(#fff,#1e2226);
--text:light-dark(#1c2126,#e6e9ec);--muted:light-dark(#5b656e,#9aa5af);--line:light-dark(#dde2e6,#32383e);
--doing:light-dark(#1d5fbf,#7db0f5);--blocked:light-dark(#b3261e,#f2938c);--done:light-dark(#1b7a43,#74cf98)}
*{box-sizing:border-box}
body{margin:0 auto;max-width:1200px;padding:24px 16px;background:var(--bg);color:var(--text);font:15px/1.5 system-ui,sans-serif}
h1{font-size:24px;margin:0}h2{font-size:18px;margin:0}h3{font-size:15px;margin:20px 0 8px}
p{margin:4px 0}.muted{color:var(--muted)}
section{background:var(--card);border:1px solid var(--line);border-radius:8px;padding:16px;margin-top:16px}
progress{width:100%;height:8px;accent-color:var(--done)}
.scroll{overflow-x:auto}table{width:100%;border-collapse:collapse}
th,td{text-align:left;vertical-align:top;padding:8px 12px 8px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}
th{font-weight:600;color:var(--muted);border:0;white-space:nowrap}td:first-child{white-space:nowrap}
.doing{color:var(--doing)}.blocked{color:var(--blocked)}.done{color:var(--done)}.todo{color:var(--muted)}
ul{list-style:none;margin:0;padding:0}li{padding:6px 0;border-top:1px solid var(--line);overflow-wrap:anywhere}`;

function htmlTable(headings, rows) {
  const head = headings.map((heading) => `<th scope="col">${heading}</th>`).join('');
  const body = rows
    .map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
    .join('');
  return `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

const statusCell = (status) => `<span class="${status}">${STATUSES[status]}</span>`;

function htmlJob({ job, title, tasks, log }) {
  const done = count(tasks, 'done');
  const rows = byStatus(tasks).map((task) => [
    statusCell(task.status),
    `${escapeHtml(task.title)}<br><span class="muted">${escapeHtml(task.id)}</span>`,
    escapeHtml(task.worker ?? task.role),
    escapeHtml(task.files.join(', ') || 'none'),
    escapeHtml(task.dependsOn.join(', ') || 'none'),
  ]);
  const feed = log
    .slice(-FEED_LIMIT)
    .reverse()
    .map(
      (entry) =>
        `<li><strong>${escapeHtml(entry.by)}</strong> ${escapeHtml(entry.kind)}${entry.task ? ` ${escapeHtml(entry.task)}` : ''}: ${escapeHtml(entry.text)} <span class="muted">${time(entry.at)}</span></li>`,
    );
  return `<section><h2>${escapeHtml(title)}</h2><p class="muted">${escapeHtml(job)}: ${done} of ${tasks.length} tasks done</p>
<progress max="${tasks.length || 1}" value="${done}" aria-label="Tasks done"></progress>
${rows.length ? htmlTable(['Status', 'Task', 'Worker', 'Files', 'After'], rows) : '<p>No tasks planned yet.</p>'}
<h3>Activity</h3><ul>${feed.join('') || '<li>Nothing yet.</li>'}</ul></section>`;
}

function htmlDepartments(jobs, departments) {
  const tasks = jobs.flatMap((job) => job.tasks);
  const rows = [...new Set(departments.values())].map((department) => {
    const own = tasks.filter((task) => departments.get(task.role) === department);
    return [escapeHtml(department), ...Object.keys(STATUSES).map((status) => count(own, status))];
  });
  return `<section><h2>Departments</h2>${htmlTable(['Department', ...Object.values(STATUSES)], rows)}</section>`;
}

/** The view people read. It reloads itself, so it can stay open while agents work. */
export function renderHtml(jobs, { departments, updatedAt }) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="refresh" content="10"><title>Agency dashboard</title><style>${STYLE}</style></head>
<body><h1>Agency dashboard</h1><p class="muted">Updated ${time(updatedAt)}</p>
${jobs.map(htmlJob).join('\n') || '<section><p>No jobs yet.</p></section>'}
${htmlDepartments(jobs, departments)}
</body></html>
`;
}
