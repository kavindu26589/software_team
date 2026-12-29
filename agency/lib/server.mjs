import { createServer } from 'node:http';
import { Board } from './board.mjs';
import { renderPage } from './page.mjs';
import { renderTranscript } from './transcript-page.mjs';
import { listSessions, readTranscript } from './transcripts.mjs';

export const DEFAULT_PORT = 4600;
const HOST = '127.0.0.1';

function loadProject(root, roles) {
  const board = new Board(root, roles);
  const project = { project: board.project, sessions: listSessions(root) };
  try {
    return { ...project, jobs: board.loadAll() };
  } catch (error) {
    return { ...project, jobs: [], error: error.message };
  }
}

/** Serves the dashboard, read-only and only to this machine. Returns its address. */
export function serve(listRoots, roles, port = DEFAULT_PORT, { signal } = {}) {
  const departments = new Map(roles.map((role) => [role.name, role.department]));
  const server = createServer((request, response) => {
    const send = (status, type, body) => {
      response.writeHead(status, {
        'content-type': `${type}; charset=utf-8`,
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
        'x-frame-options': 'DENY',
      });
      response.end(body);
    };
    // Refusing other host names stops a website from reading the board through the browser.
    const local = /^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? '');
    if (!local) return send(403, 'text/plain', 'Open this page through localhost.');
    if (request.method !== 'GET') return send(405, 'text/plain', 'Read-only.');
    try {
      if (request.url !== '/') {
        // Only listed transcripts can be opened, so an address can never reach another file.
        const all = listRoots().flatMap((root) => listSessions(root).flat());
        const transcript = all.find(({ url }) => url === request.url);
        if (!transcript) return send(404, 'text/plain', 'Not found.');
        return send(
          200,
          'text/html',
          renderTranscript(transcript, readTranscript(transcript.path)),
        );
      }
      const projects = listRoots().map((root) => loadProject(root, roles));
      send(
        200,
        'text/html',
        renderPage(projects, { departments, updatedAt: new Date().toISOString() }),
      );
    } catch (error) {
      send(500, 'text/plain', error.message);
    }
  });

  return new Promise((done, reject) => {
    server.once('error', (error) =>
      reject(
        error.code === 'EADDRINUSE'
          ? new Error(`Port ${port} is in use. The dashboard may already be open; or use --port.`)
          : error,
      ),
    );
    server.listen({ port, host: HOST, signal }, () =>
      done(`http://localhost:${server.address().port}/`),
    );
  });
}
