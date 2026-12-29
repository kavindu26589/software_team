import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, join } from 'node:path';

const SESSION_LIMIT = 10;
const CLAIM = /agency\.mjs start ([a-z0-9-]+) ([a-z0-9-]+)(?: --by ([\w-]+))?/g;

/** Claude Code keeps one folder per project, named after its path. */
function sessionsDir(root) {
  const home = process.env.CLAUDE_CONFIG_DIR ?? join(homedir(), '.claude');
  return join(home, 'projects', root.replace(/[^a-zA-Z0-9]/g, '-'));
}

/** Reads saved lines. The last one may still be half written, so unreadable lines are skipped. */
function readRecords(path) {
  return readFileSync(path, 'utf8')
    .split('\n')
    .flatMap((line) => {
      try {
        return [JSON.parse(line)];
      } catch {
        return [];
      }
    });
}

const asText = (content) =>
  typeof content === 'string'
    ? content
    : (content ?? []).map((part) => part.text ?? `[${part.type}]`).join('\n');

function toEntry(role, block) {
  if (block.type === 'text')
    return { kind: role === 'user' ? 'instruction' : 'reply', text: block.text };
  if (block.type === 'thinking') return { kind: 'reasoning', text: block.thinking };
  if (block.type === 'tool_use') {
    const { description, ...input } = block.input;
    return {
      kind: 'tool',
      name: block.name,
      title: description,
      text: JSON.stringify(input, null, 2),
    };
  }
  if (block.type === 'tool_result') {
    return { kind: block.is_error ? 'error' : 'result', text: asText(block.content) };
  }
  return null;
}

/** Everything one agent was told, wrote, ran and got back, oldest first. */
export function readTranscript(path) {
  return readRecords(path)
    .filter(({ type, isMeta }) => (type === 'user' || type === 'assistant') && !isMeta)
    .flatMap(({ message, timestamp }) => {
      const { role, content } = message;
      const blocks = typeof content === 'string' ? [{ type: 'text', text: content }] : content;
      return blocks.map((block) => ({ at: timestamp, ...toEntry(role, block) }));
    })
    .filter(({ kind, text }) => kind && (text?.trim() || kind === 'reasoning'));
}

const cache = new Map();

/** Files are read again only after they change, because the dashboard refreshes often. */
function describe(path) {
  const { mtimeMs, size } = statSync(path);
  const known = cache.get(path);
  if (known?.mtimeMs === mtimeMs && known.size === size) return known.details;

  const entries = readTranscript(path);
  const commands = entries.filter(({ kind }) => kind === 'tool').map(({ text }) => text);
  const claimed = [...commands.join('\n').matchAll(CLAIM)];
  const details = {
    path,
    updatedAt: new Date(mtimeMs).toISOString(),
    firstText: entries.find(({ kind }) => kind === 'instruction')?.text ?? '',
    claims: new Set(claimed.map(([, job, task]) => `${job}/${task}`)),
    worker: claimed[0]?.[3],
  };
  cache.set(path, { mtimeMs, size, details });
  return details;
}

function subagents(folder) {
  if (!existsSync(folder)) return [];
  return readdirSync(folder)
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => {
      const details = describe(join(folder, name));
      const metaPath = join(folder, name.replace('.jsonl', '.meta.json'));
      const meta = existsSync(metaPath) ? JSON.parse(readFileSync(metaPath, 'utf8')) : {};
      return {
        ...details,
        agent: details.worker ?? meta.agentType ?? 'agent',
        title: meta.description ?? '',
      };
    });
}

/** The newest sessions of a project: each is the main agent followed by the agents it started. */
export function listSessions(root) {
  const dir = sessionsDir(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((name) => name.endsWith('.jsonl'))
    .map((name) => join(dir, name))
    .sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)
    .slice(0, SESSION_LIMIT)
    .map((path) => {
      const main = describe(path);
      const title = main.firstText.replace(/\s+/g, ' ').slice(0, 120);
      const agents = subagents(join(path.replace('.jsonl', ''), 'subagents'));
      return [
        // The main agent also posts for others, so its claims would point to the wrong transcript.
        { ...main, agent: 'Main session', title, claims: new Set() },
        ...agents.sort((a, b) => a.updatedAt.localeCompare(b.updatedAt)),
      ].map((item) => ({
        ...item,
        url: `/transcripts/${basename(dir)}/${basename(path, '.jsonl')}/${basename(item.path, '.jsonl')}`,
      }));
    });
}
