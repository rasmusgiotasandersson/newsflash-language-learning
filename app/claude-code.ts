/**
 * Local development only: lets the app send its model calls to Claude Code on this computer, so they run
 * on the person's Claude subscription instead of an OpenRouter key. The Vite dev server answers
 * /api/claude by running `claude -p` with every tool turned off; the deployed app has no such endpoint.
 */
import { spawn } from 'node:child_process';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const MODELS = new Set(['haiku', 'sonnet', 'opus']);
const TIMEOUT_MS = 5 * 60_000;

// An empty folder to run in, so no project's CLAUDE.md or settings reach the prompt.
let workdir: string | undefined;
const cwd = () => (workdir ??= mkdtempSync(join(tmpdir(), 'language-learning-')));

function run(args: string[], stdin = ''): Promise<{ code: number | null; stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn('claude', args, { cwd: cwd(), env: process.env });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
    child.stdout.on('data', (d) => (stdout += d));
    child.stderr.on('data', (d) => (stderr += d));
    child.on('error', (e) => {
      clearTimeout(timer);
      reject(e);
    });
    child.on('close', (code) => {
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
    child.stdin.end(stdin);
  });
}

async function status(): Promise<{ available: boolean; loggedIn: boolean; detail?: string }> {
  try {
    const { stdout } = await run(['auth', 'status', '--json']);
    const s = JSON.parse(stdout);
    return { available: true, loggedIn: !!s.loggedIn, detail: s.subscriptionType ?? s.authMethod };
  } catch (e) {
    return { available: false, loggedIn: false, detail: e instanceof Error ? e.message : String(e) };
  }
}

/**
 * Runs one request and streams the answer's text to `res` as it arrives. A NUL character followed by a
 * message signals an error, since the response has already begun by then.
 */
function streamCompletion(system: string, user: string, model: string, res: ServerResponse) {
  const args = [
    '-p',
    '--system-prompt', system,
    '--model', MODELS.has(model) ? model : 'haiku',
    '--tools', '', // no tools: article text is untrusted, so the model must not be able to act on it
    // Thinking first multiplies the time to answer many times over, and translation doesn't need it.
    '--settings', JSON.stringify({ alwaysThinkingEnabled: false }),
    '--effort', 'low',
    '--output-format', 'stream-json',
    '--verbose',
    '--include-partial-messages',
    '--no-session-persistence',
    '--strict-mcp-config',
    '--disable-slash-commands',
  ];
  const child = spawn('claude', args, { cwd: cwd(), env: process.env });
  const timer = setTimeout(() => child.kill(), TIMEOUT_MS);
  res.statusCode = 200;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache');

  let buffer = '';
  let stderr = '';
  let finished = false;
  const fail = (message: string) => {
    if (finished) return;
    finished = true;
    res.end(`\u0000${message}`);
  };
  child.stdout.on('data', (d) => {
    buffer += d;
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      if (!line.trim()) continue;
      let e;
      try {
        e = JSON.parse(line);
      } catch {
        continue;
      }
      if (e.type === 'stream_event' && e.event?.type === 'content_block_delta' && e.event.delta?.type === 'text_delta') {
        if (!finished) res.write(e.event.delta.text);
      } else if (e.type === 'result') {
        if (e.is_error) fail(String(e.result ?? 'Claude Code failed'));
        else if (!finished) {
          finished = true;
          res.end();
        }
      }
    }
  });
  child.stderr.on('data', (d) => (stderr += d));
  child.on('error', (e) => fail(e.message));
  child.on('close', (code) => {
    clearTimeout(timer);
    fail(`Claude Code exited with ${code}${stderr ? `: ${stderr.slice(0, 300)}` : ''}`);
  });
  // Stop the work if the page goes away. (The request's own 'close' fires as soon as its body is read.)
  res.on('close', () => {
    if (!finished) child.kill();
  });
  child.stdin.end(user);
}

function readBody(req: IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (d) => (body += d));
    req.on('end', () => resolve(body));
    req.on('error', reject);
  });
}

function send(res: ServerResponse, status: number, data: unknown) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify(data));
}

export function claudeCode(): Plugin {
  return {
    name: 'claude-code',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/claude', async (req, res) => {
        // Only this app's own pages may use it: other sites open in the browser can reach localhost too.
        const origin = req.headers.origin;
        if (origin && origin !== `http://${req.headers.host}`) return send(res, 403, { error: 'Forbidden origin' });
        try {
          if (req.method === 'GET') return send(res, 200, await status());
          if (req.method !== 'POST' || !req.headers['content-type']?.startsWith('application/json')) {
            return send(res, 405, { error: 'POST JSON only' });
          }
          const { system, user, model } = JSON.parse(await readBody(req));
          if (typeof system !== 'string' || typeof user !== 'string') return send(res, 400, { error: 'system and user are required' });
          streamCompletion(system, user, String(model ?? 'haiku'), res);
        } catch (e) {
          send(res, 500, { error: e instanceof Error ? e.message : String(e) });
        }
      });
    },
  };
}
