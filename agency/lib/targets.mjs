import { join } from 'node:path';
import { loadConfig, loadRoles, loadSkills, readText } from './sources.mjs';

const toJson = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** JSON strings are valid YAML, so quoting this way keeps any text safe. */
const quote = (value) => JSON.stringify(value);

const markdown = (fields, body) => `---\n${fields.join('\n')}\n---\n\n${body}\n`;

const CLAUDE_MODELS = { deep: 'opus', standard: 'sonnet' };
const CLAUDE_BLOCKED_TOOLS = {
  manage: '',
  write: 'Agent',
  read: 'Agent, Edit, Write, NotebookEdit',
};
const COPILOT_TOOLS = {
  manage: ['*'],
  write: ['read', 'search', 'edit', 'execute', 'web', 'todo'],
  read: ['read', 'search', 'execute', 'web'],
};

const identity = ({ name, description }) => [`name: ${name}`, `description: ${quote(description)}`];

const roleTargets = {
  claude: {
    path: (name) => `.claude/agents/${name}.md`,
    fields: (role) => {
      const blocked = CLAUDE_BLOCKED_TOOLS[role.access];
      return [
        ...identity(role),
        ...(blocked ? [`disallowedTools: ${blocked}`] : []),
        `model: ${CLAUDE_MODELS[role.tier]}`,
      ];
    },
  },
  opencode: {
    path: (name) => `.opencode/agents/${name}.md`,
    fields: (role) => [
      `description: ${quote(role.description)}`,
      `mode: ${role.access === 'manage' ? 'primary' : 'subagent'}`,
      'permission:',
      `  edit: ${role.access === 'read' ? 'deny' : 'allow'}`,
      `  task: ${role.access === 'manage' ? 'allow' : 'deny'}`,
    ],
  },
  // Cursor's `readonly` also blocks the board command, so read access is by instruction there.
  cursor: { path: (name) => `.cursor/agents/${name}.md`, fields: identity },
  copilot: {
    path: (name) => `.github/agents/${name}.agent.md`,
    fields: (role) => [...identity(role), `tools: ${JSON.stringify(COPILOT_TOOLS[role.access])}`],
  },
  // A misspelled tool name can hang an Antigravity agent, so its default tool set is kept.
  antigravity: {
    path: (name) => `.agents/agents/${name}.md`,
    fields: (role) => [
      ...identity(role),
      `mainAgent: ${role.access === 'manage'}`,
      `subagent: ${role.access !== 'manage'}`,
    ],
  },
};

const ACCESS_NOTE = {
  manage: '',
  write: '',
  read: '\n\nYou are read-only: never create, edit or delete project files. The board command is allowed.',
};

function renderRoles(roles, protocol) {
  return roles.flatMap((role) => {
    const body = `${role.body}${ACCESS_NOTE[role.access]}\n\n${protocol}`;
    return Object.values(roleTargets).map(({ path, fields }) => [
      path(role.name),
      markdown(fields(role), body),
    ]);
  });
}

/** Claude Code, Cursor, OpenCode and Copilot read .claude/skills; Antigravity reads .agents/skills. */
const renderSkills = (skills) =>
  skills.flatMap((skill) =>
    ['.claude', '.agents'].map((root) => [
      `${root}/skills/${skill.name}/SKILL.md`,
      markdown(identity(skill), skill.body),
    ]),
  );

function renderMcp(servers) {
  const enabled = Object.entries(servers).filter(([, server]) => server.enabled);
  const map = (render) =>
    Object.fromEntries(enabled.map(([name, server]) => [name, render(server)]));

  const local = ({ command: [command, ...args] }) => ({ command, args });
  const standard = map((server) =>
    server.url ? { type: 'http', url: server.url } : { type: 'stdio', ...local(server) },
  );
  return {
    standard,
    cursor: map((server) => (server.url ? { url: server.url } : local(server))),
    antigravity: map((server) => (server.url ? { serverUrl: server.url } : local(server))),
    opencode: map((server) =>
      server.url
        ? { type: 'remote', url: server.url, enabled: true }
        : { type: 'local', command: server.command, enabled: true },
    ),
  };
}

// Works in bash, cmd and PowerShell, and from any folder when Claude Code sets the variable.
const CLAUDE_GUARD =
  "node -e \"import(require('url').pathToFileURL((process.env.CLAUDE_PROJECT_DIR||'.')+'/agency/guard.mjs'))\"";

function renderSettings(mcp) {
  return {
    // Copilot also reads the hooks in .claude/settings.json.
    '.claude/settings.json': {
      showThinkingSummaries: true,
      permissions: {
        allow: ['Bash(node agency/agency.mjs *)', 'PowerShell(node agency/agency.mjs *)'],
        deny: ['Read(**/.env)', 'Read(**/*.pem)', 'Read(**/*.key)', 'Read(**/id_rsa*)'],
      },
      hooks: {
        PreToolUse: [
          {
            matcher: 'Bash|PowerShell|Read|Edit|Write|Grep',
            hooks: [{ type: 'command', command: CLAUDE_GUARD, timeout: 10 }],
          },
        ],
      },
    },
    '.mcp.json': { mcpServers: mcp.standard },
    '.cursor/mcp.json': { mcpServers: mcp.cursor },
    '.cursor/hooks.json': {
      version: 1,
      hooks: Object.fromEntries(
        ['beforeShellExecution', 'beforeReadFile'].map((event) => [
          event,
          [{ command: 'node agency/guard.mjs', timeout: 10 }],
        ]),
      ),
    },
    '.vscode/mcp.json': { servers: mcp.standard },
    '.agents/mcp_config.json': { mcpServers: mcp.antigravity },
    '.agents/hooks.json': {
      'agency-guard': {
        PreToolUse: [
          {
            matcher: 'run_command|read_file|write_file|edit_file',
            hooks: [{ type: 'command', command: 'node ../agency/guard.mjs --json', timeout: 10 }],
          },
        ],
      },
    },
    'opencode.json': {
      $schema: 'https://opencode.ai/config.json',
      default_agent: 'delivery-manager',
      permission: {
        read: {
          '*': 'allow',
          '*.env': 'deny',
          '*.env.*': 'deny',
          '*.env.example': 'allow',
          '*.pem': 'deny',
          '*.key': 'deny',
        },
        bash: {
          '*': 'ask',
          'node agency/agency.mjs *': 'allow',
          'git status*': 'allow',
          'git diff*': 'allow',
          'git log*': 'allow',
          'git push*': 'ask',
          'git push*--force*': 'deny',
          'git push* -f*': 'deny',
          'git push* main*': 'deny',
          'git push* master*': 'deny',
        },
      },
      mcp: mcp.opencode,
    },
  };
}

function renderRoster(roles) {
  const departments = new Map();
  for (const { department, name } of roles) {
    departments.set(department, [...(departments.get(department) ?? []), name]);
  }
  return [...departments]
    .map(([department, names]) => `- **${department}:** ${names.join(', ')}`)
    .join('\n');
}

/** Returns every generated file as a Map of relative path to content. */
export function renderOutputs(agencyDir) {
  const roles = loadRoles(agencyDir);
  const protocol = readText(join(agencyDir, 'protocol.md')).trim();
  const handbook = readText(join(agencyDir, 'handbook.md')).trim();
  const settings = renderSettings(renderMcp(loadConfig(agencyDir, 'mcp.json')));

  return new Map([
    ['AGENTS.md', `${handbook.replace('{{roster}}', renderRoster(roles))}\n`],
    // Claude Code skips AGENTS.md when any parent folder has a CLAUDE.md.
    ['CLAUDE.md', '@AGENTS.md\n'],
    ...renderRoles(roles, protocol),
    ...renderSkills(loadSkills(agencyDir)),
    ...Object.entries(settings).map(([path, value]) => [path, toJson(value)]),
  ]);
}
