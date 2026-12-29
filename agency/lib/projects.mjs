import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { prepareWorkDir } from './board.mjs';

/** Folders the agency was installed into. The list stays on this machine: work/.gitignore skips it. */
const listPath = (root) => join(root, 'work', 'projects.json');

function readList(root) {
  const path = listPath(root);
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : [];
}

export function rememberProject(root, folder) {
  const projects = new Set([...readList(root), resolve(folder)]);
  prepareWorkDir(join(root, 'work'));
  writeFileSync(listPath(root), `${JSON.stringify([...projects], null, 2)}\n`);
}

/** The agency itself and every project that still exists. */
export const listProjects = (root) => [root, ...readList(root).filter((path) => existsSync(path))];
