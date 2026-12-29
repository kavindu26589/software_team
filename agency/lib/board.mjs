import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  renameSync,
  rmdirSync,
  statSync,
  writeFileSync,
} from 'node:fs';
import { join } from 'node:path';
import { renderHtml, renderMarkdown } from './dashboard.mjs';

export const MAX_WORKERS = 6;
export const POST_KINDS = ['decision', 'note'];

const SLUG = /^[a-z0-9]+(-[a-z0-9]+)*$/;
/** Everything here is rebuilt by commands; only the boards and job documents belong in Git. */
const GIT_IGNORE = 'dashboard.html\nDASHBOARD.md\nreports/\n.lock/\n';
const LOCK_WAIT_MS = 15_000;
const LOCK_STALE_MS = 30_000;
const LOCK_RETRY_MS = 40;

const sleep = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

function fail(message) {
  throw new Error(message);
}

/** Normalizes an owned path. A trailing slash means the whole folder. */
export function normalizePath(path) {
  const clean = String(path).trim().replaceAll('\\', '/').replace(/^\.\//, '').toLowerCase();
  if (!clean || clean.startsWith('/') || /^[a-z]:/.test(clean) || clean.split('/').includes('..')) {
    fail(`Invalid file "${path}": use a path inside the project`);
  }
  if (/[*?]/.test(clean)) fail(`Invalid file "${path}": use "folder/" instead of a wildcard`);
  return clean;
}

const covers = (a, b) => a === b || (a.endsWith('/') && b.startsWith(a));

export function sharedFiles(first, second) {
  const others = second.files.map(normalizePath);
  return first.files.filter((file) => {
    const path = normalizePath(file);
    return others.some((other) => covers(path, other) || covers(other, path));
  });
}

function dependencyClosure(tasks) {
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const closure = new Map();
  const visit = (id, trail) => {
    if (trail.includes(id)) fail(`Circular dependency: ${[...trail, id].join(' -> ')}`);
    if (closure.has(id)) return closure.get(id);
    const task = byId.get(id) ?? fail(`Unknown dependency "${id}"`);
    const all = new Set(task.dependsOn);
    for (const next of task.dependsOn) {
      for (const inherited of visit(next, [...trail, id])) all.add(inherited);
    }
    closure.set(id, all);
    return all;
  };
  for (const { id } of tasks) visit(id, []);
  return closure;
}

/** Rejects plans in which two tasks that could run together own the same file. */
export function validateTasks(tasks, roleNames) {
  const ids = new Set();
  for (const task of tasks) {
    if (!SLUG.test(task.id)) fail(`Invalid task id "${task.id}": use lowercase words and hyphens`);
    if (ids.has(task.id)) fail(`Duplicate task id "${task.id}"`);
    ids.add(task.id);
    if (!task.title) fail(`Task "${task.id}" needs a title`);
    if (!roleNames.has(task.role)) fail(`Task "${task.id}" has unknown role "${task.role}"`);
    task.files.forEach(normalizePath);
  }

  const closure = dependencyClosure(tasks);
  tasks.forEach((first, index) => {
    for (const second of tasks.slice(index + 1)) {
      const ordered = closure.get(first.id).has(second.id) || closure.get(second.id).has(first.id);
      const shared = ordered ? [] : sharedFiles(first, second);
      if (shared.length) {
        fail(
          `"${first.id}" and "${second.id}" both own ${shared.join(', ')}. ` +
            'Split the files or make one task depend on the other.',
        );
      }
    }
  });
}

function toTask(input) {
  return {
    id: String(input.id ?? ''),
    title: String(input.title ?? ''),
    role: String(input.role ?? ''),
    files: input.files ?? [],
    dependsOn: input.dependsOn ?? [],
    status: 'todo',
    worker: null,
    startedAt: null,
    finishedAt: null,
  };
}

/** The shared team board. Each job lives in work/<job>/board.json. */
export class Board {
  constructor(root, roles, { now = () => new Date().toISOString() } = {}) {
    this.workDir = join(root, 'work');
    this.departments = new Map(roles.map((role) => [role.name, role.department]));
    this.now = now;
  }

  #path(job) {
    if (!SLUG.test(job ?? '')) fail(`Invalid job name "${job}": use lowercase words and hyphens`);
    return join(this.workDir, job, 'board.json');
  }

  #save(state) {
    const path = this.#path(state.job);
    mkdirSync(join(this.workDir, state.job), { recursive: true });
    writeFileSync(`${path}.tmp`, `${JSON.stringify(state, null, 2)}\n`);
    renameSync(`${path}.tmp`, path);
  }

  #withLock(action) {
    mkdirSync(this.workDir, { recursive: true });
    const lock = join(this.workDir, '.lock');
    const deadline = Date.now() + LOCK_WAIT_MS;
    while (!this.#tryLock(lock)) {
      if (Date.now() > deadline) fail('The board is busy; try again.');
      sleep(LOCK_RETRY_MS);
    }
    try {
      return action();
    } finally {
      rmdirSync(lock);
    }
  }

  #tryLock(lock) {
    try {
      mkdirSync(lock);
      return true;
    } catch (error) {
      // Windows reports EPERM while another process is removing the folder.
      if (error.code !== 'EEXIST' && error.code !== 'EPERM') throw error;
    }
    try {
      if (Date.now() - statSync(lock).mtimeMs > LOCK_STALE_MS) rmdirSync(lock);
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'EPERM') throw error;
    }
    return false;
  }

  #update(job, change) {
    return this.#withLock(() => {
      const state = this.load(job);
      const result = change(state);
      this.#save(state);
      this.#renderDashboards();
      return result;
    });
  }

  #renderDashboards() {
    const jobs = this.loadAll();
    writeFileSync(join(this.workDir, '.gitignore'), GIT_IGNORE);
    const context = { departments: this.departments, updatedAt: this.now() };
    writeFileSync(join(this.workDir, 'DASHBOARD.md'), renderMarkdown(jobs, context));
    writeFileSync(join(this.workDir, 'dashboard.html'), renderHtml(jobs, context));
  }

  #log(state, kind, by, text, task = null) {
    state.log.push({ at: this.now(), kind, by, task, text });
  }

  load(job) {
    const path = this.#path(job);
    if (!existsSync(path)) fail(`Unknown job "${job}"`);
    return JSON.parse(readFileSync(path, 'utf8'));
  }

  loadAll() {
    if (!existsSync(this.workDir)) return [];
    return readdirSync(this.workDir, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && SLUG.test(entry.name))
      .filter((entry) => existsSync(this.#path(entry.name)))
      .map((entry) => this.load(entry.name))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  createJob(job, title) {
    if (!title) fail('A job needs a title');
    this.#withLock(() => {
      if (existsSync(this.#path(job))) fail(`Job "${job}" already exists`);
      this.#save({ job, title, createdAt: this.now(), tasks: [], log: [] });
      this.#renderDashboards();
    });
  }

  addTasks(job, inputs) {
    if (!Array.isArray(inputs) || !inputs.length) fail('The plan needs a non-empty "tasks" list');
    this.#update(job, (state) => {
      const tasks = [...state.tasks, ...inputs.map(toTask)];
      validateTasks(tasks, this.departments);
      state.tasks = tasks;
      this.#log(state, 'plan', 'delivery-manager', `Added ${inputs.length} task(s)`);
    });
  }

  #activeTasks() {
    return this.loadAll().flatMap(({ job, tasks }) =>
      tasks.filter((task) => task.status === 'doing').map((task) => ({ ...task, job })),
    );
  }

  #obstacle(state, task, active) {
    const waiting = task.dependsOn.filter(
      (id) => state.tasks.find((other) => other.id === id).status !== 'done',
    );
    if (waiting.length) return `waits for ${waiting.join(', ')}`;
    const rival = active.find((other) => sharedFiles(task, other).length);
    return rival ? `${rival.job}/${rival.id} is working on the same files` : null;
  }

  /** Tasks that can start now, limited to the free worker slots across all jobs. */
  nextTasks(job) {
    const state = this.load(job);
    const active = this.#activeTasks();
    return state.tasks
      .filter((task) => task.status === 'todo' && !this.#obstacle(state, task, active))
      .slice(0, Math.max(0, MAX_WORKERS - active.length));
  }

  start(job, id, worker) {
    return this.#update(job, (state) => {
      const task = this.#find(state, id);
      if (task.status === 'doing') fail(`"${id}" is already taken by ${task.worker}`);
      if (task.status === 'done') fail(`"${id}" is already done`);
      const active = this.#activeTasks();
      if (active.length >= MAX_WORKERS) fail(`All ${MAX_WORKERS} worker slots are in use`);
      const obstacle = this.#obstacle(state, task, active);
      if (obstacle) fail(`"${id}" cannot start: ${obstacle}`);
      task.status = 'doing';
      task.worker = worker || task.role;
      task.startedAt = this.now();
      this.#log(state, 'start', task.worker, task.title, id);
    });
  }

  finish(job, id, handoff) {
    if (!handoff) fail('Describe the handoff: what changed and what others need to know');
    this.#close(job, id, 'done', 'handoff', handoff);
  }

  block(job, id, reason) {
    if (!reason) fail('Give the reason the task is blocked');
    this.#close(job, id, 'blocked', 'blocked', reason);
  }

  #close(job, id, status, kind, text) {
    this.#update(job, (state) => {
      const task = this.#find(state, id);
      if (task.status !== 'doing') fail(`"${id}" is ${task.status}, not in progress`);
      task.status = status;
      task.finishedAt = status === 'done' ? this.now() : null;
      this.#log(state, kind, task.worker, text, id);
    });
  }

  post(job, kind, text, by) {
    if (!POST_KINDS.includes(kind)) fail(`Post kind must be one of: ${POST_KINDS.join(', ')}`);
    if (!text) fail('The post is empty');
    this.#update(job, (state) => this.#log(state, kind, by || 'delivery-manager', text));
  }

  refresh() {
    this.#withLock(() => this.#renderDashboards());
  }

  #find(state, id) {
    return state.tasks.find((task) => task.id === id) ?? fail(`Unknown task "${id}"`);
  }
}
