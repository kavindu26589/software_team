#!/usr/bin/env node
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { Board } from './lib/board.mjs';
import { renderJob } from './lib/dashboard.mjs';
import { loadRoles } from './lib/sources.mjs';
import { isClean, listTools, runScan } from './lib/tools.mjs';
import { build, findStale, install } from './lib/writer.mjs';

const AGENCY_DIR = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(AGENCY_DIR, '..');

const USAGE = `Usage: node agency/agency.mjs <command>

Team board
  job <job> "<title>"               Open a job
  plan <job> <plan.json>            Add tasks; rejects overlapping file ownership
  next <job>                        List tasks that can start now
  start <job> <task> [--by <name>]  Claim a task
  done <job> <task> "<handoff>"     Finish a task and tell the team what changed
  block <job> <task> "<reason>"     Stop a task that cannot continue
  post <job> decision|note "<text>" [--by <name>]
  show [job]                        Show the board
  dashboard                         Rebuild work/dashboard.html and work/DASHBOARD.md

Checks
  tools                             Show which quality, test and security tools are ready
  scan quality                      SonarQube analysis and quality gate
  scan security                     Code, secrets, dependencies and configuration
  scan web <local url>              Security, accessibility and performance of a running app

Setup
  build [--force]                   Generate the files for every tool
  check                             Fail if generated files are out of date
  install <folder> [--force]        Add the agency to another project`;

function reportBuild({ written, removed, kept }) {
  console.log(`${written} file(s) written, ${removed} removed.`);
  if (kept.length) {
    console.log(`Kept because they are yours or were edited (use --force to replace):`);
    for (const path of kept) console.log(`  ${path}`);
  }
}

function describeNext(tasks) {
  if (!tasks.length) return 'No task can start now.';
  return tasks
    .map(
      ({ id, role, title, files }) =>
        `${id} [${role}] ${title} | files: ${files.join(', ') || 'none'}`,
    )
    .join('\n');
}

function reportScan(results) {
  for (const { name, text } of results) {
    if (text) console.log(`--- ${name}\n${text}\n`);
  }
  for (const { name, result } of results) console.log(`${result.padEnd(16)} ${name}`);
  if (!isClean(results)) process.exitCode = 1;
}

function createCommands({ by, force }) {
  const board = () => new Board(ROOT, loadRoles(AGENCY_DIR));
  return {
    job: (job, title) => board().createJob(job, title),
    plan: (job, file) => {
      if (!file) throw new Error('Give the path of the plan file');
      board().addTasks(job, JSON.parse(readFileSync(file, 'utf8')).tasks);
    },
    next: (job) => console.log(describeNext(board().nextTasks(job))),
    start: (job, task) => board().start(job, task, by),
    done: (job, task, handoff) => board().finish(job, task, handoff),
    block: (job, task, reason) => board().block(job, task, reason),
    post: (job, kind, text) => board().post(job, kind, text, by),
    show: (job) => {
      const jobs = job ? [board().load(job)] : board().loadAll();
      console.log(jobs.map(renderJob).join('\n\n') || 'No jobs yet.');
    },
    tools: () => console.log(listTools().join('\n')),
    scan: async (scan, url) => reportScan(await runScan(scan, { root: ROOT, url })),
    dashboard: () => board().refresh(),
    build: () => reportBuild(build(ROOT, { force })),
    check: () => {
      const stale = findStale(ROOT);
      if (stale.length) throw new Error(`Run "build"; out of date:\n  ${stale.join('\n  ')}`);
      console.log('Generated files are up to date.');
    },
    install: (folder) => {
      if (!folder) throw new Error('Give the folder of the project');
      reportBuild(install(ROOT, folder, { force }));
    },
  };
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      by: { type: 'string' },
      force: { type: 'boolean', default: false },
      help: { type: 'boolean', short: 'h', default: false },
    },
  });
  const [name, ...args] = positionals;
  if (values.help || !name) {
    console.log(USAGE);
    return;
  }
  const commands = createCommands(values);
  if (!Object.hasOwn(commands, name)) throw new Error(`Unknown command "${name}"\n\n${USAGE}`);
  await commands[name](...args);
}

try {
  await main();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
