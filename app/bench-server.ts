/**
 * Local development only: the translation benchmark's bookkeeping (see ../translation-benchmark.md). The dev
 * server keeps the frozen texts, the list of jobs and their results in bench-data/, which git ignores because
 * the texts are publishers' articles. App windows take jobs and run them with the app's own code; a window
 * runs OpenRouter jobs only if it holds a key, so the key never leaves the browser except to OpenRouter.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync, appendFileSync } from 'node:fs';
import { join } from 'node:path';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Plugin } from 'vite';

const DIR = join(import.meta.dirname, 'bench-data');
/** OpenRouter spending stops here: no paid job is handed out once results report this much. */
const CAP_DOLLARS = 0.95;
/** A taken job not reported back within this long is handed out again. */
const STALE_MS = 15 * 60_000;

interface Job {
  id: string;
  kind: 'translate' | 'judge';
  provider: 'openrouter' | 'claude-code';
  model: string;
  textId: string;
  lang: string;
  takenAt?: number;
  done?: boolean;
  attempts?: number;
  failed?: boolean;
}

const file = (name: string) => join(DIR, name);
const readJson = <T>(name: string, fallback: T): T => (existsSync(file(name)) ? JSON.parse(readFileSync(file(name), 'utf8')) : fallback);
const writeJson = (name: string, data: unknown) => {
  mkdirSync(DIR, { recursive: true });
  writeFileSync(file(name), JSON.stringify(data, null, 1));
};
const results = (): Record<string, unknown>[] =>
  existsSync(file('results.jsonl'))
    ? readFileSync(file('results.jsonl'), 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l))
    : [];
const spent = () => results().reduce((sum, r) => sum + (Number(r.cost) || 0), 0);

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

export function benchServer(): Plugin {
  return {
    name: 'bench',
    apply: 'serve',
    configureServer(server) {
      server.middlewares.use('/api/bench', async (req, res) => {
        const origin = req.headers.origin;
        if (origin && origin !== `http://${req.headers.host}`) return send(res, 403, { error: 'Forbidden origin' });
        const path = (req.url ?? '/').split('?')[0];
        try {
          const body = req.method === 'POST' ? JSON.parse((await readBody(req)) || '{}') : {};
          if (path === '/texts' && req.method === 'GET') return send(res, 200, readJson('texts.json', []));
          if (path === '/texts' && req.method === 'POST') {
            writeJson('texts.json', body);
            return send(res, 200, { ok: true });
          }
          if (path === '/jobs' && req.method === 'POST') {
            // Adds jobs; ones already listed (same id) are kept as they are.
            const jobs = readJson<Job[]>('jobs.json', []);
            for (const j of body as Job[]) if (!jobs.some((k) => k.id === j.id)) jobs.push(j);
            writeJson('jobs.json', jobs);
            return send(res, 200, { jobs: jobs.length });
          }
          if (path === '/status') {
            const jobs = readJson<Job[]>('jobs.json', []);
            return send(res, 200, {
              spent: spent(),
              cap: CAP_DOLLARS,
              jobs: jobs.length,
              done: jobs.filter((j) => j.done).length,
              failed: jobs.filter((j) => j.failed).map((j) => j.id),
              running: jobs.filter((j) => !j.done && j.takenAt).map((j) => j.id),
            });
          }
          if (path === '/take' && req.method === 'POST') {
            // The window says which kinds of job it can run; it gets the next free one of those.
            const { providers, window } = body as { providers: string[]; window: string };
            const jobs = readJson<Job[]>('jobs.json', []);
            const capped = spent() >= CAP_DOLLARS;
            const job = jobs.find(
              (j) =>
                !j.done &&
                (!j.takenAt || Date.now() - j.takenAt > STALE_MS) &&
                providers.includes(j.provider) &&
                !(capped && j.provider === 'openrouter'),
            );
            if (!job) return send(res, 200, { job: null, capped });
            job.takenAt = Date.now();
            writeJson('jobs.json', jobs);
            appendFileSync(file('log.txt'), `${new Date().toISOString()} ${window} took ${job.id}\n`);
            return send(res, 200, { job });
          }
          if (path === '/result' && req.method === 'POST') {
            appendFileSync(file('results.jsonl'), JSON.stringify(body) + '\n');
            const jobs = readJson<Job[]>('jobs.json', []);
            const job = jobs.find((j) => j.id === body.jobId);
            if (job) {
              // A failed job gets one more try, so a model that cannot do the task doesn't keep spending.
              job.attempts = (job.attempts ?? 0) + 1;
              if (body.error && job.attempts < 2) delete job.takenAt;
              else Object.assign(job, { done: true, failed: !!body.error });
            }
            writeJson('jobs.json', jobs);
            return send(res, 200, { ok: true });
          }
          if (path === '/results') return send(res, 200, results());
          send(res, 404, { error: 'Unknown' });
        } catch (e) {
          send(res, 500, { error: e instanceof Error ? e.message : String(e) });
        }
      });
    },
  };
}
