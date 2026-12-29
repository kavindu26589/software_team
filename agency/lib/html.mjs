import { readFileSync } from 'node:fs';
import { time } from './dashboard.mjs';

const asset = (name) => readFileSync(new URL(`./page/${name}`, import.meta.url), 'utf8');
const STYLE = asset('style.css');
const SCRIPT = asset('client.js');

export const escapeHtml = (value) =>
  String(value).replace(
    /[&<>"']/g,
    (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char],
  );

/** The browser turns these into local time, or into "5 min ago" for ages. */
export const timeTag = (iso, attributes = '') =>
  `<time datetime="${escapeHtml(iso)}" ${attributes}>${time(iso)}</time>`;

/** The frame shared by both pages. Styles and script are inline so a saved page works alone. */
export const htmlPage = (title, body) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escapeHtml(title)}</title><link rel="icon" href="data:,"><style>${STYLE}</style></head>
<body><header><h1>${escapeHtml(title)}</h1><p class="muted" id="state" role="status"></p></header>
${body}
<script>${SCRIPT}</script></body></html>
`;
