import { escapeHtml, htmlPage, timeTag } from './html.mjs';

const ENTRY_LIMIT = 500;
const TEXT_LIMIT = 20_000;
const KINDS = {
  instruction: 'Instruction',
  reply: 'Reply',
  reasoning: 'Reasoning',
  tool: 'Tool',
  result: 'Result',
  error: 'Error',
};
const FOLDED = new Set(['tool', 'result', 'error']);

const shorten = (text) =>
  text.length > TEXT_LIMIT ? `${text.slice(0, TEXT_LIMIT)}\n[shortened]` : text;

function entryItem({ at, kind, name, title, text }, index) {
  const label = `<span class="tag ${kind}">${KINDS[kind]}</span>`;
  const shown = escapeHtml(shorten(text));
  let body = `<p>${label} <span class="muted">${timeTag(at)}</span></p><p class="text">${shown}</p>`;
  if (FOLDED.has(kind)) {
    const summary = title ?? text.replace(/\s+/g, ' ').slice(0, 100);
    body = `<details><summary>${label} ${name ? `<strong>${escapeHtml(name)}</strong> ` : ''}${escapeHtml(summary)}</summary><pre>${shown}</pre></details>`;
  } else if (!text) {
    body = `<p>${label} <span class="muted">${timeTag(at)}. The model reasoned here, but Claude Code saved no text for it.</span></p>`;
  }
  return `<li data-entry="${index}">${body}</li>`;
}

/** One agent's full transcript. New entries are added at the end while it works. */
export function renderTranscript({ agent, title }, entries) {
  const items = entries.map(entryItem).slice(-ENTRY_LIMIT);
  const note =
    entries.length > ENTRY_LIMIT
      ? `<p class="muted">Showing the newest ${ENTRY_LIMIT} of ${entries.length} entries.</p>`
      : '';
  return htmlPage(
    agent,
    `<p>${escapeHtml(title)}</p><p><a href="/">Back to the dashboard</a> <a href="#end">Go to the newest entry</a></p>
<main>${note}<ul class="feed" id="entries">${items.join('')}</ul><p id="end" class="muted">Newest entry</p></main>`,
  );
}
