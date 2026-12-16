const test = require('node:test');
const assert = require('node:assert/strict');
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node' },
});
const { collaborationAuth } = require('../src/lib/collaboration-auth');

function mockFetch(t, implementation) {
  const original = global.fetch;
  t.after(() => { global.fetch = original; });
  return global.fetch = t.mock.fn(implementation);
}

test('healthy authentication needs one request and no session refresh', async t => {
  const request = mockFetch(t, async () => Response.json({ token: 'test' }));
  assert.deepEqual(await collaborationAuth(assert.fail), { token: 'test' });
  assert.equal(request.mock.callCount(), 1);
});

test('expired cookie prompts one authenticated retry', async t => {
  const request = mockFetch(t, async (_, options) =>
    options.headers.Authorization === 'Bearer refreshed'
      ? Response.json({ token: 'test' }) : new Response(null, { status: 401 }));
  assert.deepEqual(await collaborationAuth(async () => 'refreshed'), { token: 'test' });
  assert.equal(request.mock.callCount(), 2);
});

test('signed-out requests stop without retrying indefinitely', async t => {
  const request = mockFetch(t, async () => new Response(null, { status: 401 }));
  assert.equal((await collaborationAuth(async () => null)).error, 'forbidden');
  assert.equal(request.mock.callCount(), 1);
});

test('a transient fetch failure recovers on the second request', async t => {
  const request = mockFetch(t, async () => Response.json({ token: 'test' }));
  request.mock.mockImplementationOnce(async () => { throw TypeError('Failed to fetch'); });
  assert.deepEqual(await collaborationAuth(assert.fail), { token: 'test' });
  assert.equal(request.mock.callCount(), 2);
});
