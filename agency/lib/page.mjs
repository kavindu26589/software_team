import { byStatus, count, lastUpdate, STATUSES } from './dashboard.mjs';
import { escapeHtml, htmlPage, timeTag } from './html.mjs';

const FEED_LIMIT = 300;

const KINDS = {
  message: 'Message',
  progress: 'Progress',
  decision: 'Decision',
  handoff: 'Handoff',
  blocked: 'Blocked',
  note: 'Note',
  start: 'Started',
  plan: 'Plan',
};
/** What agents write to each other, as opposed to events the board records by itself. */
const SPOKEN = new Set(['message', 'progress', 'decision', 'handoff', 'blocked', 'note']);

function table(headings, rows) {
  const head = headings.map((heading) => `<th scope="col">${heading}</th>`).join('');
  const body = rows
    .map((cells) => `<tr>${cells.map((cell) => `<td>${cell}</td>`).join('')}</tr>`)
    .join('');
  return `<div class="scroll"><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></div>`;
}

const place = ({ project, job }) => `${project} / ${job}`;
const scope = (job) => `data-job="${escapeHtml(place(job))}"`;

function workingCard({ job, task }) {
  const chat = job.sessions?.flat().find(({ claims }) => claims.has(`${job.job}/${task.id}`));
  const update = lastUpdate(task, job.log);
  const news =
    update.kind === 'start'
      ? '<p class="muted">No update posted yet.</p>'
      : `<p class="quote">${escapeHtml(update.text)}</p>`;
  return `<li class="card" ${scope(job)} data-people="${escapeHtml(task.worker)}">
<h3>${escapeHtml(task.worker)}</h3><p>${escapeHtml(task.title)}</p>${news}
<p class="muted">Started ${timeTag(task.startedAt, 'data-age')}, last update ${timeTag(update.at, 'data-age data-quiet')}</p>
<p class="muted">${escapeHtml(place(job))}<br>Files: ${escapeHtml(task.files.join(', ') || 'none')}</p>
${chat ? `<p><a href="${escapeHtml(chat.url)}">Open full transcript</a></p>` : ''}</li>`;
}

function feedItem({ job, entry }) {
  const people = [entry.by, entry.to].filter(Boolean).join('|');
  const to = entry.to
    ? ` <span class="muted">to</span> <strong>${escapeHtml(entry.to)}</strong>`
    : '';
  const task = entry.task ? `, ${escapeHtml(entry.task)}` : '';
  return `<li ${scope(job)} data-people="${escapeHtml(people)}" ${SPOKEN.has(entry.kind) ? '' : 'data-event'}>
<p><span class="tag ${entry.kind}">${KINDS[entry.kind]}</span> <strong>${escapeHtml(entry.by)}</strong>${to}</p>
<p class="text">${escapeHtml(entry.text)}</p>
<p class="muted">${timeTag(entry.at)}, ${escapeHtml(place(job))}${task}</p></li>`;
}

function jobSection(job) {
  const { title, tasks } = job;
  const done = count(tasks, 'done');
  const rows = byStatus(tasks).map((task) => [
    `<span class="${task.status}">${STATUSES[task.status]}</span>`,
    `${escapeHtml(task.title)}<br><span class="muted">${escapeHtml(task.id)}</span>`,
    escapeHtml(task.worker ?? task.role),
    escapeHtml(task.files.join(', ') || 'none'),
    escapeHtml(task.dependsOn.join(', ') || 'none'),
  ]);
  return `<section ${scope(job)}><h3>${escapeHtml(title)}</h3>
<p class="muted">${escapeHtml(place(job))}: ${done} of ${tasks.length} tasks done</p>
<progress max="${tasks.length || 1}" value="${done}" aria-label="Tasks done"></progress>
${rows.length ? table(['Status', 'Task', 'Worker', 'Files', 'After'], rows) : '<p>No tasks planned yet.</p>'}</section>`;
}

function departmentTable(tasks, departments) {
  const rows = [...new Set(departments.values())].map((department) => {
    const own = tasks.filter((task) => departments.get(task.role) === department);
    return [escapeHtml(department), ...Object.keys(STATUSES).map((status) => count(own, status))];
  });
  return table(['Department', ...Object.values(STATUSES)], rows);
}

function transcriptItem({ url, agent, title, updatedAt }) {
  return `<li><a href="${escapeHtml(url)}">${escapeHtml(agent)}</a>: ${escapeHtml(title)}
<span class="muted">${timeTag(updatedAt, 'data-age')}</span></li>`;
}

/** Transcripts need the live server, so the page saved as a file only says where to find them. */
function transcriptLists(projects) {
  const lists = projects.filter(({ sessions }) => sessions?.length);
  if (!lists.length) {
    return '<p class="muted">None here. Claude Code sessions appear when you open this through "serve".</p>';
  }
  return lists
    .map(
      ({ project, sessions }) => `<details><summary>${escapeHtml(project)}</summary>
${sessions.map((session) => `<ul class="session">${session.map(transcriptItem).join('')}</ul>`).join('')}</details>`,
    )
    .join('');
}

/** The page people read. It works as a file and through the live server, and refreshes itself. */
export function renderPage(projects, { departments, updatedAt }) {
  const jobs = projects.flatMap(({ project, jobs, sessions }) =>
    jobs.map((job) => ({ ...job, project, sessions })),
  );
  const tasks = jobs.flatMap((job) => job.tasks);
  const working = jobs.flatMap((job) =>
    job.tasks.filter((task) => task.status === 'doing').map((task) => ({ job, task })),
  );
  const feed = jobs
    .flatMap((job) => job.log.map((entry) => ({ job, entry })))
    .sort((a, b) => b.entry.at.localeCompare(a.entry.at));
  const errors = projects.filter(({ error }) => error);
  const totals = Object.entries(STATUSES)
    .map(
      ([status, label]) =>
        `<li><strong class="${status}">${count(tasks, status)}</strong> ${label}</li>`,
    )
    .join('');

  return htmlPage(
    'Agency dashboard',
    `<form id="filters"><label>Job <select name="job"><option value="">All jobs</option></select></label>
<label>Agent <select name="person"><option value="">All agents</option></select></label>
<label><input type="checkbox" name="events"> Show starts and plans</label></form>
<main id="live"><p class="muted">Updated ${timeTag(updatedAt)}</p>
${errors.map(({ project, error }) => `<p class="blocked">Could not read ${escapeHtml(project)}: ${escapeHtml(error)}</p>`).join('')}
<ul class="totals">${totals}</ul>
<h2>Working now</h2><ul class="cards" data-empty="No agent is working on this right now.">${working.map(workingCard).join('')}</ul>
<h2>Team conversation</h2>${feed.length > FEED_LIMIT ? `<p class="muted">Showing the newest ${FEED_LIMIT} of ${feed.length} entries.</p>` : ''}
<ul class="feed" data-empty="Nothing posted yet.">${feed.slice(0, FEED_LIMIT).map(feedItem).join('')}</ul>
<h2>Full transcripts</h2>${transcriptLists(projects)}
<h2>Jobs</h2>${jobs.map(jobSection).join('') || '<p>No jobs yet.</p>'}
<h2>Departments</h2><section>${departmentTable(tasks, departments)}</section></main>`,
  );
}
