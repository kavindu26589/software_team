import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const ACCESS_LEVELS = ['manage', 'write', 'read'];
const TIERS = ['deep', 'standard'];
const NAME = /^[a-z0-9]+(-[a-z0-9]+)*$/;

export const normalize = (text) => text.replaceAll('\r\n', '\n');

export const readText = (path) => normalize(readFileSync(path, 'utf8'));

/** Parses `key: value` frontmatter. Nested YAML is deliberately unsupported. */
export function parseDocument(text, source) {
  const match = /^---\n([\s\S]*?)\n---\n([\s\S]*)$/.exec(normalize(text));
  if (!match) throw new Error(`${source}: missing frontmatter`);

  const meta = {};
  for (const line of match[1].split('\n')) {
    const separator = line.indexOf(':');
    if (separator < 1) throw new Error(`${source}: invalid frontmatter line "${line}"`);
    meta[line.slice(0, separator).trim()] = line.slice(separator + 1).trim();
  }
  return { meta, body: match[2].trim() };
}

function requireValid(condition, message) {
  if (!condition) throw new Error(message);
}

function validateIdentity({ name, description }, expectedName, source) {
  requireValid(NAME.test(name ?? ''), `${source}: name must be lowercase words joined by hyphens`);
  requireValid(name === expectedName, `${source}: name must match its path ("${expectedName}")`);
  requireValid(description, `${source}: description is required`);
  requireValid(description.length <= 1024, `${source}: description exceeds 1024 characters`);
}

export function loadRoles(agencyDir) {
  const dir = join(agencyDir, 'roles');
  return readdirSync(dir)
    .filter((file) => file.endsWith('.md'))
    .sort()
    .map((file) => {
      const { meta, body } = parseDocument(readText(join(dir, file)), file);
      validateIdentity(meta, file.slice(0, -3), file);
      requireValid(meta.department, `${file}: department is required`);
      requireValid(ACCESS_LEVELS.includes(meta.access), `${file}: access must be ${ACCESS_LEVELS}`);
      requireValid(TIERS.includes(meta.tier), `${file}: tier must be ${TIERS}`);
      return { ...meta, body };
    });
}

export function loadSkills(agencyDir) {
  const dir = join(agencyDir, 'skills');
  return readdirSync(dir)
    .sort()
    .map((name) => {
      const path = join(dir, name, 'SKILL.md');
      requireValid(existsSync(path), `skills/${name}: SKILL.md is missing`);
      const { meta, body } = parseDocument(readText(path), `skills/${name}`);
      validateIdentity(meta, name, `skills/${name}`);
      return { ...meta, body };
    });
}

export const loadConfig = (agencyDir, name) =>
  JSON.parse(readText(join(agencyDir, 'config', name)));
