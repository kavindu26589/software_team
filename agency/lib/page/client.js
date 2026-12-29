const REFRESH_MS = 5000;
const QUIET_MINUTES = 15;
const filters = document.getElementById('filters');
const state = document.getElementById('state');
const entries = document.getElementById('entries');
const { job, person, events } = filters?.elements ?? {};

function age(minutes) {
  if (minutes < 1) return 'just now';
  if (minutes < 60) return `${minutes} min ago`;
  return `${Math.floor(minutes / 60)} h ${minutes % 60} min ago`;
}

function showTimes() {
  for (const tag of document.querySelectorAll('time')) {
    const date = new Date(tag.dateTime);
    const minutes = Math.max(0, Math.floor((Date.now() - date) / 60_000));
    tag.title = date.toLocaleString();
    tag.textContent = 'age' in tag.dataset ? age(minutes) : date.toLocaleString();
    tag.classList.toggle('quiet', 'quiet' in tag.dataset && minutes >= QUIET_MINUTES);
  }
}

const peopleOf = (item) => item.dataset.people.split('|');

function fillOptions(select, values) {
  const wanted = [...new Set(values)].sort();
  const known = new Set([...select.options].map((option) => option.value));
  for (const value of wanted) if (!known.has(value)) select.add(new Option(value, value));
}

function applyFilters() {
  for (const item of document.querySelectorAll('[data-job]')) {
    const otherJob = job.value && item.dataset.job !== job.value;
    const people = item.dataset.people ? peopleOf(item) : [];
    const otherPerson = person.value && people.length && !people.includes(person.value);
    item.hidden = Boolean(otherJob || otherPerson || ('event' in item.dataset && !events.checked));
  }
  for (const list of document.querySelectorAll('[data-empty]')) {
    list.querySelector('.empty')?.remove();
    if (list.querySelector('li:not([hidden])')) continue;
    const empty = document.createElement('li');
    empty.className = 'empty muted';
    empty.textContent = list.dataset.empty;
    list.append(empty);
  }
}

/** Transcripts only grow, so new entries are added without closing what the reader has open. */
function addEntries(page) {
  const last = Number(entries.lastElementChild?.dataset.entry ?? -1);
  for (const item of page.querySelectorAll('[data-entry]')) {
    if (Number(item.dataset.entry) > last) entries.append(item);
  }
  showTimes();
}

function replaceDashboard(page) {
  if (!getSelection().isCollapsed) return;
  const live = document.getElementById('live');
  const opened = [...live.querySelectorAll('details')].map(({ open }) => open);
  live.replaceWith(page.getElementById('live'));
  document.querySelectorAll('#live details').forEach((item, index) => {
    item.open = opened[index] ?? false;
  });
  update();
}

function update() {
  const items = [...document.querySelectorAll('[data-job]')];
  fillOptions(
    job,
    items.map((item) => item.dataset.job),
  );
  fillOptions(person, items.filter((item) => item.dataset.people).flatMap(peopleOf));
  showTimes();
  applyFilters();
}

function restoreFilters() {
  const saved = new URLSearchParams(location.hash.slice(1));
  job.value = saved.get('job') ?? '';
  person.value = saved.get('person') ?? '';
  events.checked = saved.has('events');
  // A saved choice may no longer exist, which would leave the list blank.
  if (job.selectedIndex < 0) job.value = '';
  if (person.selectedIndex < 0) person.value = '';
}

async function refresh() {
  try {
    const response = await fetch(location.pathname);
    if (!response.ok) throw new Error(await response.text());
    const page = new DOMParser().parseFromString(await response.text(), 'text/html');
    if (entries) addEntries(page);
    else replaceDashboard(page);
    state.textContent = 'Live';
  } catch {
    state.textContent = 'Not connected. Start the dashboard again with "serve".';
  }
}

if (filters) {
  filters.addEventListener('change', () => {
    history.replaceState(null, '', `#${new URLSearchParams(new FormData(filters))}`);
    applyFilters();
  });
  update();
  restoreFilters();
  applyFilters();
} else {
  showTimes();
}

if (location.protocol === 'file:') {
  state.textContent = 'Refreshes every few seconds';
  setInterval(() => {
    if (!filters.contains(document.activeElement)) location.reload();
  }, REFRESH_MS);
} else {
  state.textContent = 'Live';
  setInterval(refresh, REFRESH_MS);
}
