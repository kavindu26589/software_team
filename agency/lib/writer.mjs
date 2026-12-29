import { createHash } from 'node:crypto';
import { cpSync, existsSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { readText } from './sources.mjs';
import { renderOutputs } from './targets.mjs';

const MANIFEST = 'agency/manifest.json';
const BLOCK_START = '<!-- agency:start -->';
const BLOCK_END = '<!-- agency:end -->';
/** Files a project is likely to own already: the agency only manages its own block in them. */
const SHARED_FILES = new Set(['AGENTS.md', 'CLAUDE.md']);

const hash = (text) => createHash('sha256').update(text).digest('hex');

const readIfExists = (path) => (existsSync(path) ? readText(path) : null);

function mergeBlock(current, content) {
  const block = `${BLOCK_START}\n${content}${BLOCK_END}\n`;
  if (!current?.trim()) return block;
  const start = current.indexOf(BLOCK_START);
  const end = current.indexOf(BLOCK_END);
  if (start < 0 || end < start) return `${current.trimEnd()}\n\n${block}`;
  return current.slice(0, start) + block + current.slice(end + BLOCK_END.length).replace(/^\n/, '');
}

function write(path, content) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
}

const readManifest = (root) => JSON.parse(readIfExists(join(root, MANIFEST)) ?? '{}');

const desiredContent = (path, content, current) =>
  SHARED_FILES.has(path) ? mergeBlock(current, content) : content;

/**
 * Writes the generated files. A file the agency did not write, or that was edited since,
 * is kept and reported unless `force` is set.
 */
export function build(root, { force = false } = {}) {
  const outputs = renderOutputs(join(root, 'agency'));
  const previous = readManifest(root);
  const manifest = {};
  const result = { written: 0, removed: 0, kept: [] };
  const isUntouched = (path, current) => previous[path] === hash(current);

  for (const [path, content] of outputs) {
    const target = join(root, path);
    const current = readIfExists(target);
    const desired = desiredContent(path, content, current);

    if (current !== null && current !== desired && !SHARED_FILES.has(path)) {
      if (!force && !isUntouched(path, current)) {
        result.kept.push(path);
        if (previous[path]) manifest[path] = previous[path];
        continue;
      }
    }
    if (current !== desired) {
      write(target, desired);
      result.written += 1;
    }
    if (!SHARED_FILES.has(path)) manifest[path] = hash(desired);
  }

  for (const path of Object.keys(previous).filter((path) => !outputs.has(path))) {
    const target = join(root, path);
    const current = readIfExists(target);
    if (current === null) continue;
    if (isUntouched(path, current)) {
      rmSync(target);
      result.removed += 1;
    } else {
      result.kept.push(path);
    }
  }

  write(join(root, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
  return result;
}

/** Lists generated files that are missing, outdated or left over. */
export function findStale(root) {
  const outputs = renderOutputs(join(root, 'agency'));
  const outdated = [...outputs].filter(([path, content]) => {
    const current = readIfExists(join(root, path));
    return current === null || current !== desiredContent(path, content, current);
  });
  const leftover = Object.keys(readManifest(root)).filter((path) => !outputs.has(path));
  return [...outdated.map(([path]) => path), ...leftover];
}

/** Copies the agency into another project and generates its files there. */
export function install(sourceRoot, targetDir, options) {
  const target = resolve(targetDir);
  if (!existsSync(target)) throw new Error(`Folder not found: ${target}`);
  if (relative(resolve(sourceRoot), target) === '') {
    throw new Error('The agency is already here; run "build" instead.');
  }
  const manifestPath = join(resolve(sourceRoot), MANIFEST);
  cpSync(join(sourceRoot, 'agency'), join(target, 'agency'), {
    recursive: true,
    filter: (path) => resolve(path) !== manifestPath,
  });
  return build(target, options);
}
