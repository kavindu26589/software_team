import { spawnSync } from 'node:child_process';
import { accessSync, constants, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';

const WINDOWS = process.platform === 'win32';
/** On Windows the `semgrep` launcher cannot find its own engine, so the engine is run directly. */
const SEMGREP = WINDOWS ? 'pysemgrep' : 'semgrep';
const REPORTS = 'work/reports';
const SONAR_DIR = `${REPORTS}/quality`;
const LIGHTHOUSE_REPORT = `${REPORTS}/web/lighthouse.json`;
const MAX_ISSUES = 100;
/** The agency's own files would distort the project's quality figures. */
const AGENCY_FILES = ['agency', 'work', '.claude', '.agents', '.cursor', '.opencode'];

/** Only apps running on this machine may be scanned. */
const LOCAL_URL = /^https?:\/\/(localhost|127\.0\.0\.1)(:\d{1,5})?(\/[\w./~-]*)?$/;

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

export function findOnPath(command, env = process.env) {
  const extensions = WINDOWS ? ['.exe', '.cmd'] : [''];
  const folders = (env.PATH ?? env.Path ?? '').split(delimiter).filter(Boolean);
  return folders
    .flatMap((folder) => extensions.map((extension) => join(folder, command + extension)))
    .find((path) => {
      try {
        accessSync(path, constants.X_OK);
        return true;
      } catch {
        return false;
      }
    });
}

/** On Windows npx is a script that needs a shell, so its JavaScript file is run instead. */
function commandLine(command, env) {
  if (!WINDOWS || command !== 'npx') return [command];
  const folder = dirname(findOnPath('npx', env));
  return [process.execPath, join(folder, 'node_modules/npm/bin/npx-cli.js')];
}

const needs = (command) => (env) =>
  findOnPath(command, env) ? null : 'not found (restart the terminal if you just installed it)';

function dockerProblem(env) {
  if (!findOnPath('docker', env)) return 'Docker is not installed';
  const { status } = spawnSync('docker', ['info'], { env, stdio: 'ignore', timeout: 20_000 });
  return status === 0 ? null : 'Docker is not running';
}

function sonarProblem(env) {
  const missing = ['SONARQUBE_URL', 'SONARQUBE_TOKEN'].filter((name) => !env[name]);
  return missing.length ? `${missing.join(' and ')} not set` : null;
}

/**
 * Docker reaches this machine under another name than localhost. The original name is kept in
 * the Host header, because well-protected apps refuse unknown names.
 */
function zapArgs({ url }) {
  const { host } = new URL(url);
  const replaceHost = {
    description: 'host',
    enabled: true,
    matchtype: 'REQ_HEADER',
    matchstr: 'Host',
    regex: false,
    replacement: host,
  };
  const options = Object.entries(replaceHost)
    .map(([key, value]) => `-config replacer.full_list(0).${key}=${value}`)
    .join(' ');
  return [
    'run',
    '--rm',
    '--add-host=host.docker.internal:host-gateway',
    'ghcr.io/zaproxy/zaproxy:2.17.1',
    'zap-baseline.py',
    '-t',
    url.replace(/\/\/(localhost|127\.0\.0\.1)/, '//host.docker.internal'),
    '-z',
    options,
  ];
}

function sonarArgs({ root, env }) {
  const projectKey = slug(root.split(/[\\/]/).pop());
  return [
    '-y',
    '@sonar/scan@5.1.0',
    '-Dsonar.qualitygate.wait=true',
    `-Dsonar.working.directory=${SONAR_DIR}`,
    ...(existsSync(join(root, 'sonar-project.properties'))
      ? []
      : [
          `-Dsonar.projectKey=${projectKey}`,
          `-Dsonar.exclusions=${AGENCY_FILES.map((folder) => `${folder}/**`).join(',')}`,
        ]),
    ...(env.SONARQUBE_ORG ? [`-Dsonar.organization=${slug(env.SONARQUBE_ORG)}`] : []),
  ];
}

async function sonarGet(env, path, query) {
  const url = new URL(path, `${env.SONARQUBE_URL.replace(/\/$/, '')}/`);
  url.search = new URLSearchParams(query);
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${env.SONARQUBE_TOKEN}` },
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(`SonarQube answered ${response.status} for ${path}`);
  return response.json();
}

/** The scanner prints only pass or fail, so the reasons are fetched for the agents. */
async function sonarFindings({ root, env }) {
  const report = readFileSync(join(root, SONAR_DIR, 'report-task.txt'), 'utf8');
  const projectKey = /^projectKey=(.+)$/m.exec(report)[1].trim();
  const [{ projectStatus }, { issues, paging }] = await Promise.all([
    sonarGet(env, 'api/qualitygates/project_status', { projectKey }),
    sonarGet(env, 'api/issues/search', {
      [env.SONARQUBE_ORG ? 'componentKeys' : 'components']: projectKey,
      resolved: 'false',
      ps: String(MAX_ISSUES),
    }),
  ]);

  const conditions = projectStatus.conditions
    .filter(({ status }) => status === 'ERROR')
    .map(({ metricKey, actualValue, errorThreshold }) => {
      return `- ${metricKey} is ${actualValue}, limit ${errorThreshold}`;
    });
  const lines = issues.map(({ severity, impacts, component, line, message, rule }) => {
    const level = impacts?.map((impact) => impact.severity).join('/') || severity;
    return `${level} ${component.split(':').pop()}:${line ?? 1} ${message} (${rule})`;
  });
  const gate = `Quality gate: ${projectStatus.status}`;
  return {
    found: paging.total,
    text: [gate, ...conditions, `Open issues: ${paging.total}`, ...lines].join('\n'),
  };
}

/**
 * `args` builds the command line, `findings` are the exit codes that mean problems were found,
 * `empty` is the exit code for "nothing to check", and `failure` is output that proves the tool
 * could not do its work. Any other exit code is a failed run.
 */
export const TOOLS = [
  {
    name: 'SonarQube',
    scan: 'quality',
    purpose: 'bugs, maintainability, duplication and the quality gate',
    command: 'npx',
    args: sonarArgs,
    findings: [1, 2, 3],
    problem: sonarProblem,
    details: sonarFindings,
    install: 'see the "code-quality" skill',
  },
  {
    name: 'Semgrep',
    scan: 'security',
    purpose: 'insecure code patterns',
    command: SEMGREP,
    args: () => ['scan', '--config=p/default', '--error', '--metrics=off', '--quiet', '--json'],
    findings: [1],
    problem: needs(SEMGREP),
    details: semgrepFindings,
    install: 'uv tool install semgrep   or   pipx install semgrep',
  },
  {
    name: 'Gitleaks files',
    scan: 'security',
    purpose: 'secrets in the current files',
    command: 'gitleaks',
    args: () => [
      'dir',
      '.',
      '--redact',
      '--no-banner',
      '--no-color',
      '--verbose',
      '--exit-code=10',
    ],
    findings: [10],
    problem: needs('gitleaks'),
    install: 'winget install Gitleaks.Gitleaks   or   brew install gitleaks',
  },
  {
    name: 'Gitleaks history',
    scan: 'security',
    purpose: 'secrets in the Git history',
    command: 'gitleaks',
    args: () => [
      'git',
      '.',
      '--redact',
      '--no-banner',
      '--no-color',
      '--verbose',
      '--exit-code=10',
    ],
    findings: [10],
    problem: needs('gitleaks'),
    install: 'winget install Gitleaks.Gitleaks   or   brew install gitleaks',
  },
  {
    name: 'OSV-Scanner',
    scan: 'security',
    purpose: 'known vulnerabilities in dependencies',
    command: 'osv-scanner',
    args: () => ['scan', 'source', '--recursive', '.'],
    findings: [1],
    empty: 128,
    problem: needs('osv-scanner'),
    install: 'winget install Google.OSVScanner   or   brew install osv-scanner',
  },
  {
    name: 'Trivy',
    scan: 'security',
    purpose: 'unsafe container and infrastructure settings',
    command: 'trivy',
    args: () => ['config', '--severity=HIGH,CRITICAL', '--exit-code=10', '--quiet', '.'],
    findings: [10],
    problem: needs('trivy'),
    install: 'winget install AquaSecurity.Trivy   or   brew install trivy (0.72.0 or newer)',
  },
  {
    name: 'OWASP ZAP',
    scan: 'web',
    purpose: 'security problems in a running local web app',
    command: 'docker',
    args: zapArgs,
    failure: /Job spider error/,
    findings: [1, 2],
    problem: dockerProblem,
    install: 'install and start Docker',
  },
  {
    name: 'Lighthouse',
    scan: 'web',
    purpose: 'accessibility, performance and best practices',
    command: 'npx',
    args: ({ url }) => [
      '-y',
      'lighthouse@13.9.1',
      url,
      '--quiet',
      '--chrome-flags=--headless=new',
      '--output=json',
      `--output-path=${LIGHTHOUSE_REPORT}`,
    ],
    findings: [],
    problem: needs('npx'),
    details: lighthouseScores,
    install: 'install Node.js and Chrome',
  },
  {
    name: 'k6',
    purpose: 'load tests; run it with a script',
    problem: needs('k6'),
    install: 'winget install GrafanaLabs.k6   or   brew install k6',
  },
];

const GOOD_SCORE = 0.9;

function lighthouseScores({ root }) {
  const report = JSON.parse(readFileSync(join(root, LIGHTHOUSE_REPORT), 'utf8'));
  const categories = Object.values(report.categories);
  const failed = categories.flatMap(({ auditRefs }) =>
    auditRefs
      .filter(({ id, weight }) => weight > 0 && (report.audits[id].score ?? 1) < GOOD_SCORE)
      .map(({ id }) => `- ${report.audits[id].title} (${id})`),
  );
  const scores = categories.map(({ title, score }) => `${title}: ${Math.round(score * 100)}`);
  return {
    found: categories.filter(({ score }) => score < GOOD_SCORE).length,
    text: [...scores, ...failed].join('\n'),
  };
}

export const SCANS = [...new Set(TOOLS.map(({ scan }) => scan).filter(Boolean))];

export function listTools(env = process.env) {
  return TOOLS.map(({ name, purpose, problem, install }) => {
    const reason = problem(env);
    return reason
      ? `MISSING ${name}: ${purpose}\n        ${reason}; ${install}`
      : `READY   ${name}: ${purpose}`;
  });
}

const childEnv = (env) => ({
  ...env,
  PYTHONUTF8: '1',
  NO_COLOR: '1',
  ...(env.SONARQUBE_URL && { SONAR_HOST_URL: env.SONARQUBE_URL }),
  ...(env.SONARQUBE_TOKEN && { SONAR_TOKEN: env.SONARQUBE_TOKEN }),
});

async function runTool(tool, context) {
  const problem = tool.problem(context.env);
  if (problem) return { result: 'NOT RUN', text: `${problem}; ${tool.install}` };

  const [command, ...prefix] = commandLine(tool.command, context.env);
  const args = [...prefix, ...tool.args(context)];
  // Commands and arguments come from the list above; the only outside value is the checked URL.
  // nosemgrep: javascript.lang.security.detect-child-process.detect-child-process
  const { status, stdout, stderr, error } = spawnSync(command, args, {
    cwd: context.root,
    env: childEnv(context.env),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  const output = `${stdout ?? ''}${stderr ?? ''}`.trim();
  if (error) return { result: 'FAILED', text: error.message };
  if (status === tool.empty) return { result: 'NOTHING TO CHECK', text: '' };
  if (tool.failure?.test(output)) return { result: 'FAILED', text: output };
  if (status !== 0 && !tool.findings.includes(status)) return { result: 'FAILED', text: output };
  if (!tool.details) {
    return status === 0 ? { result: 'PASSED', text: '' } : { result: 'FINDINGS', text: output };
  }

  try {
    const { found, text } = await tool.details(context, stdout);
    return { result: status === 0 && !found ? 'PASSED' : 'FINDINGS', text };
  } catch (cause) {
    return { result: 'FAILED', text: `${output}\n${cause.message}` };
  }
}

/** Leaves out the matching code, because it may contain a secret. */
function semgrepFindings(_context, output) {
  const { results, errors } = JSON.parse(output);
  const lines = results.map(
    ({ path, start, extra, check_id }) =>
      `${extra.severity} ${path}:${start.line} ${extra.message} (${check_id})`,
  );
  if (errors.length) lines.push(`${errors.length} file(s) could not be fully checked`);
  return { found: results.length, text: lines.join('\n') };
}

/** Runs every tool of a scan. A tool that did not run is never counted as a pass. */
export async function runScan(scan, { root, url, env = process.env, tools = TOOLS }) {
  if (!SCANS.includes(scan)) throw new Error(`Scan must be one of: ${SCANS.join(', ')}`);
  if (scan === 'web' && !LOCAL_URL.test(url ?? '')) {
    throw new Error('Give the address of an app on this machine, such as http://localhost:3000');
  }
  // Old reports must not be mistaken for new ones when a tool fails.
  const reports = join(root, REPORTS, scan);
  rmSync(reports, { recursive: true, force: true });
  mkdirSync(reports, { recursive: true });

  const results = [];
  for (const tool of tools.filter((candidate) => candidate.scan === scan)) {
    results.push({ name: tool.name, ...(await runTool(tool, { root, url, env })) });
  }
  return results;
}

export const isClean = (results) =>
  results.every(({ result }) => result === 'PASSED' || result === 'NOTHING TO CHECK');
