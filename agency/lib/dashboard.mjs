import { undelivered } from './messages.mjs';

export const STATUSES = { doing: 'In progress', blocked: 'Blocked', todo: 'To do', done: 'Done' };

const inline = (value) => String(value).replace(/\s+/g, ' ').trim();
export const count = (tasks, status) => tasks.filter((task) => task.status === status).length;
export const byStatus = (tasks) =>
  Object.keys(STATUSES).flatMap((status) => tasks.filter((task) => task.status === status));
export const time = (iso) => `${iso.slice(0, 16).replace('T', ' ')} UTC`;

function taskLine(task) {
  const details = [
    task.worker && task.status !== 'todo' ? `by ${inline(task.worker)}` : `for ${task.role}`,
    task.files.length ? `files: ${task.files.join(', ')}` : null,
    task.dependsOn.length ? `after: ${task.dependsOn.join(', ')}` : null,
  ].filter(Boolean);
  return `- [${STATUSES[task.status]}] ${task.id}: ${inline(task.title)} (${details.join('; ')})`;
}

export const logLine = (entry) =>
  `- ${time(entry.at)} ${entry.kind}${entry.task ? ` ${entry.task}` : ''}, ${inline(entry.by)}${entry.to ? ` to ${inline(entry.to)}` : ''}: ${inline(entry.text)}`;

/** The newest entry of a task in progress, which shows how far it is and whether it went quiet. */
export const lastUpdate = (task, log) => log.findLast((entry) => entry.task === task.id);

function section(title, lines) {
  return lines.length ? ['', `### ${title}`, ...lines] : [];
}

/** The view agents read: who is doing what, which files are taken, and what was handed over. */
export function renderJob(state) {
  const { job, title, tasks, log } = state;
  const doing = tasks.filter((task) => task.status === 'doing');
  const ofKind = (kind) => log.filter((entry) => entry.kind === kind).map(logLine);
  return [
    `## ${job}: ${inline(title)}`,
    `${count(tasks, 'done')} of ${tasks.length} tasks done`,
    ...section('Tasks', byStatus(tasks).map(taskLine)),
    ...section(
      'Latest from work in progress',
      doing.map((task) => logLine(lastUpdate(task, log))),
    ),
    ...section('Messages', ofKind('message')),
    ...section('Messages not read yet', undelivered(state).map(logLine)),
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
