import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { Readable } from 'node:stream';
import test from 'node:test';
import { predictiveAiProxy } from './predictiveAi.js';

function install(options) {
  let handler;
  predictiveAiProxy(options).configureServer({
    middlewares: {
      use(route, fn) {
        assert.equal(route, '/api/predictive/analyze');
        handler = fn;
      },
    },
  });
  return async ({
    method = 'POST',
    url = '/',
    headers = {},
    address = '127.0.0.1',
    body = '{"prompt":"A short question."}',
  } = {}) => {
    const req = Object.assign(Readable.from([Buffer.from(body)]), {
      method,
      url,
      socket: { remoteAddress: address },
      headers: {
        host: 'localhost:4173',
        origin: 'http://localhost:4173',
        'content-type': 'application/json',
        ...headers,
      },
    });
    const res = Object.assign(new EventEmitter(), {
      writeHead(status) {
        this.statusCode = status;
      },
      setHeader() {},
      end(data) {
        this.body = JSON.parse(data);
      },
    });
    await handler(req, res);
    return { status: res.statusCode, body: res.body };
  };
}

test('status never starts inference and a missing local model has no remote fallback', async () => {
  const send = install({ available: () => false, generate: assert.fail });
  const result = await send({ method: 'GET' });
  assert.equal(result.status, 200);
  assert.equal(result.body.available, false);
  assert.match(result.body.model, /Qwen3/);
  assert.equal((await send()).status, 503);
});

test('local analyst rejects non-local, cross-origin, malformed or oversized input', async () => {
  const send = install({ available: () => true, generate: assert.fail });
  for (const [options, expected] of [
    [{ address: '192.168.1.2' }, 403],
    [
      { headers: { host: 'elsewhere.test', origin: 'http://elsewhere.test' } },
      403,
    ],
    [{ headers: { origin: undefined } }, 403],
    [{ headers: { origin: 'http://localhost:1234' } }, 403],
    [{ headers: { 'sec-fetch-site': 'cross-site' } }, 403],
    [{ headers: { 'x-forwarded-for': '127.0.0.1' } }, 403],
    [{ method: 'PUT' }, 405],
    [{ url: '/extra' }, 404],
    [{ headers: { 'content-type': 'text/plain' } }, 415],
    [{ headers: { 'content-type': 'application/jsonp' } }, 415],
    [{ body: '{' }, 400],
    [{ body: '{"prompt": " "}' }, 400],
    [{ body: JSON.stringify({ prompt: 'a'.repeat(6001) }) }, 413],
    [{ body: 'x'.repeat(25 * 1024) }, 413],
  ])
    assert.equal((await send(options)).status, expected);
});

test('keeps prompts single-flight, bounds request rate and hides errors', async () => {
  const started = Promise.withResolvers();
  const complete = Promise.withResolvers();
  let calls = 0;
  const send = install({
    available: () => true,
    generate: async (prompt) => {
      calls++;
      started.resolve();
      await complete.promise;
      if (calls === 2) throw new Error('sensitive process error');
      return 'Analysis of ' + prompt;
    },
  });
  const first = send();
  await started.promise;
  assert.equal((await send()).status, 429);
  complete.resolve();
  assert.deepEqual(await first, {
    status: 200,
    body: { text: 'Analysis of A short question.' },
  });
  const failure = await send();
  assert.equal(failure.status, 503);
  assert.doesNotMatch(failure.body.error, /sensitive/);
  for (let k = 0; k < 6; k++) assert.equal((await send()).status, 200);
  assert.equal((await send()).status, 429);
  assert.equal(calls, 8);
});

test(
  'optional on-device inference smoke test',
  { skip: process.env.GEV_TEST_LOCAL_AI !== '1' },
  async () => {
    const send = install();
    const prompt =
      'Evidence: ' +
      'Quarterly sales unavailable. '.repeat(110) +
      'In one short sentence, explain what data would help assess consumer spending.';
    const result = await send({ body: JSON.stringify({ prompt }) });
    assert.equal(result.status, 200);
    assert.ok(result.body.text.length > 10);
    assert.doesNotMatch(result.body.text, /<\/?think>|\[end of text\]/);
  },
);
