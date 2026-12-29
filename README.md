# AI Software Agency

A software agency made of AI agents. It has 24 roles in 9 departments, workflows from brief to release, and a shared board so every agent knows what the others are doing.

It works in Claude Code, OpenCode, Cursor, GitHub Copilot and Antigravity, for projects in any programming language.

## Add it to a project

You need Node.js 20 or newer. From this folder:

```
node agency/agency.mjs install "path/to/your/project"
```

This copies `agency/` into the project and creates the files each tool reads. Your own files are kept: in `AGENTS.md` and `CLAUDE.md` the agency adds a marked section, and any other file you already have is left alone and listed. Run the command again to update; this replaces the agency's own files in the project's `agency/` folder, but keeps roles and skills you added there.

Then open the project in your tool and restart any session that was already running. Approve the project's hooks and MCP servers if the tool asks.

## Give it work

Describe what you want and name the workflow:

> Use the agency-ship skill to build a booking page for our clinic.

- `agency-intake`: turn a rough idea into a brief
- `agency-plan`: requirements, design and task plan, for your approval
- `agency-ship`: the full pipeline, from requirements to reviewed and tested code
- `agency-fix`: find the cause of a bug and fix it
- `agency-review`: review and security audit, without edits
- `agency-release`: prepare a release; you approve before anything is deployed
- `agency-research`: a checked answer with sources
- `agency-proposal`: a client proposal, for you to approve and send
- `agency-incident`: respond to a live problem
- `agency-hire`: add a new role

In Claude Code you can also type `/agency-ship <request>`. OpenCode starts with `delivery-manager` as its main agent. In Copilot and Antigravity, choose `delivery-manager` as the agent.

## See who is doing what

Start the live dashboard from this folder and open the address it prints:

```
node agency/agency.mjs serve
```

One page covers this folder and every project you installed the agency into:

- **Working now:** each active agent, its task and files, its latest update, and how long ago that was. The time turns red after 15 minutes without an update.
- **Team conversation:** the messages, progress updates, decisions and handoffs agents write to each other. Filter by job or agent.
- **Full transcripts:** everything each agent was told, wrote, ran and got back, for the 10 newest sessions of each project. Claude Code only. Transcripts can contain anything the agent read, so take care when sharing your screen.
- **Jobs and departments:** every task with its status, worker and files

The dashboard is read-only and can be opened only on your machine. Transcripts show reasoning only when Claude Code saves a summary of it; the model's raw reasoning is not available. If a project is missing, run `install` for it again.

Each project also has `work/dashboard.html`, which shows that project alone without a server. Agents read the same board with `node agency/agency.mjs show`.

The board also keeps parallel work safe:

- Two tasks that can run at the same time may not own the same file.
- A task can be claimed only once, and only after the tasks it depends on are done.
- At most 6 agents work at once. Change `MAX_WORKERS` in `agency/lib/board.mjs` to adjust this.

## Quality, testing and security tools

See what is ready on your machine, and how to install the rest:

```
node agency/agency.mjs tools
```

Agents run the tools with one command each, and you can too:

- `scan quality`: SonarQube analysis, quality gate and open issues, used by the code reviewer
- `scan security`: Semgrep, Gitleaks, OSV-Scanner and Trivy, used by the security auditor
- `scan web http://localhost:3000`: OWASP ZAP and Lighthouse on a running app, used by the test engineer and security auditor

The test engineer also controls a real browser with Playwright, checks accessibility with axe, and uses k6 for load tests.

A tool that is missing is shown as `NOT RUN`, never as a pass. Web scans work only on apps running on your own machine.

### Set up SonarQube once

1. Start Docker, then run `docker compose -f agency/config/sonarqube.compose.yml up -d`.
2. Open `http://localhost:9000`, sign in with `admin` / `admin`, and choose a new password.
3. Under My Account, Security, create a user token.
4. Set the environment variables `SONARQUBE_URL` to `http://localhost:9000` and `SONARQUBE_TOKEN` to the token, then restart your coding tool.

For SonarQube Cloud, skip steps 1 and 2, use `https://sonarcloud.io`, and also set `SONARQUBE_ORG`. The server analyses all your projects, so you need only one.

## Change the agency

Edit only the files in `agency/`, then run `npm run build`. The tool folders are generated.

- `agency/roles/`: who does the work. `access` is `read`, `write` or `manage`; `tier` picks the model in Claude Code.
- `agency/skills/`: workflows and standards
- `agency/handbook.md`: the instructions every session gets
- `agency/protocol.md`: how every agent uses the board
- `agency/templates/`: brief, specification, proposal and other documents
- `agency/config/mcp.json`: external tools. GitHub and SonarQube Cloud are off until you enable them and sign in.

```
npm install
npm run build     # generate the tool files
npm test
npm run lint
npm run check     # fail if generated files are out of date
```

## Safety

`agency/guard.mjs` refuses commands that push to `main` or `master`, force-push, or read secret files. It runs as a hook in Claude Code, Copilot, Cursor and Antigravity; OpenCode uses permission rules instead. It prevents honest mistakes and is not a sandbox, so protect your main branch on GitHub too.

## Known limits

- Cursor and Antigravity cannot enforce read-only roles here, so those roles are read-only by instruction.
- Copilot reads both `.github/agents` and `.claude/agents`, so a role may be listed twice. Both copies do the same job.
- OpenCode's files use the version 1 format. They were checked with version 1.19.4.
