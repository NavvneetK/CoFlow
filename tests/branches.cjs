// Run with node --test tests/branches.cjs. No Clerk or Liveblocks credentials needed.
const test = require('node:test');
const assert = require('node:assert/strict');
const Y = require('yjs');
require('ts-node').register({
  transpileOnly: true,
  compilerOptions: { module: 'CommonJS', moduleResolution: 'node' },
});

const rooms = new Map();
const liveblocks = {
  getRoom: async id => rooms.get(id),
  getRooms: async ({ query, startingAfter }) => {
    const items = [...rooms.values()].filter(r => Object.entries(query.metadata).every(([key, value]) => r.metadata[key] === value));
    const offset = Number(startingAfter || 0);
    return { data: items.slice(offset, offset + 1), nextCursor: offset + 1 < items.length ? String(offset + 1) : null };
  },
  createRoom: async (id, options) => {
    if (rooms.has(id)) throw Object.assign(Error('Duplicate'), { status: 409 });
    rooms.set(id, { id, metadata: {}, usersAccesses: {}, ...options, doc: new Y.Doc() });
  },
  updateRoom: async (id, patch) => {
    const room = rooms.get(id);
    return Object.assign(room, patch, { metadata: { ...room.metadata, ...patch.metadata } });
  },
  deleteRoom: async id => rooms.delete(id),
  getYjsDocumentAsBinaryUpdate: async id => Y.encodeStateAsUpdate(rooms.get(id).doc).buffer,
  sendYjsBinaryUpdate: async (id, bytes) => Y.applyUpdate(rooms.get(id).doc, bytes),
};
let emailAddress = 'editor@example.org';
require.cache[require.resolve('@clerk/nextjs/server')] = {
  exports: { currentUser: async () => ({ emailAddresses: [{ emailAddress }] }) },
};
require.cache[require.resolve('../src/lib/liveblocks')] = { exports: { liveblocks } };
const { createBranch, refreshBranches } = require('../src/lib/actions/branch.actions');
const { branchId } = require('../src/lib/branches');
const { uniqueBranches } = require('../src/lib/branch-name');
const { compareBranch, mergeBranch } = require('../src/lib/actions/merge.actions');
const { compareLines, changedPhrase } = require('../src/lib/branch-diff');
const { reviewRequest } = require('../src/lib/actions/merge.actions');
const { manageBranch, workspace, saveRevision, restoreRevision } = require('../src/lib/actions/history.actions');
const { POST: comparePreview } = require('../src/app/api/compare/route');

test('compare endpoint returns a private diff without fork history and enforces access', async () => {
  const preview = (branch = 'draft') => comparePreview(new Request('http://localhost/api/compare', {
    method: 'POST', body: JSON.stringify({ id: 'doc', branch, choices: {} }),
  }));
  await liveblocks.createRoom('doc', { usersAccesses: { [emailAddress]: ['room:write'] } });
  await createBranch('doc', 'main', 'draft');
  const draft = rooms.get(branchId('doc', 'draft'));
  draft.doc.get('root', Y.XmlText).insert(0, 'new paragraph');
  rooms.delete(draft.metadata.fork);
  const response = await preview();
  assert.equal(response.status, 200);
  assert.match(response.headers.get('cache-control'), /no-store/);
  const review = await response.json();
  assert.equal(review.hasFork, false);
  assert.equal(review.after, 'new paragraph');
  assert.equal(await mergeBranch('doc', 'draft', review.version), 'merged');
  assert.equal((await (await preview()).json()).changed, false);
  assert.equal((await preview('main')).status, 400);
  emailAddress = 'outsider@example.org';
  assert.equal((await preview()).status, 403);
});

test('review assignment gates merging and approval expires on edits', async () => {
  const author = emailAddress;
  const peer = 'peer@example.org';
  await liveblocks.createRoom('doc', { usersAccesses: { [author]: ['room:write'], [peer]: ['room:write'] } });
  await createBranch('doc', 'main', 'draft');
  const draft = rooms.get(branchId('doc', 'draft')).doc.get('root', Y.XmlText);
  draft.insert(0, 'request');
  const { version } = await compareBranch('doc', 'draft');
  await reviewRequest('doc', 'draft', version, 'request', peer);
  await assert.rejects(reviewRequest('doc', 'draft', version, 'approve'));
  await assert.rejects(mergeBranch('doc', 'draft', version));
  emailAddress = peer;
  await reviewRequest('doc', 'draft', version, 'approve');
  draft.insert(0, 'changed ');
  const next = await compareBranch('doc', 'draft');
  assert.equal(next.approved, false);
  await assert.rejects(mergeBranch('doc', 'draft', next.version));
  await reviewRequest('doc', 'draft', next.version, 'approve');
  assert.equal(await mergeBranch('doc', 'draft', next.version), 'merged');
  assert.equal((await workspace('doc', 'main')).history.length, 1);
});

test('resolve overlapping paragraph edits, restore a checkpoint and manage a branch', async () => {
  await liveblocks.createRoom('doc', { usersAccesses: { [emailAddress]: ['room:write'] } });
  const root = rooms.get('doc').doc.get('root', Y.XmlText);
  const p = new Y.XmlText();
  root.insertEmbed(0, p);
  p.setAttribute('__tag', 'h1');
  const marker = new Y.Map();
  marker.set('__type', 'text');
  p.insertEmbed(0, marker);
  p.insert(1, 'original');
  await saveRevision('doc', 'main', 'Initial');
  const { key } = (await workspace('doc', 'main')).history[0];
  await createBranch('doc', 'main', 'draft');
  const draft = rooms.get(branchId('doc', 'draft')).doc.get('root', Y.XmlText).toDelta()[0].insert;
  p.insert(1, 'main ');
  draft.insert(1, 'draft ');
  const review = await compareBranch('doc', 'draft');
  const choices = { [review.overlaps[0].key]: 'draft' };
  assert.equal((await compareBranch('doc', 'draft', choices)).after, '# draft original');
  assert.equal(await mergeBranch('doc', 'draft', review.version, choices), 'merged');
  assert.equal((await compareBranch('doc', 'draft')).before, '# draft original');
  const version = await restoreRevision('doc', 'main', key);
  await assert.rejects(restoreRevision('doc', 'main', key, 'stale'));
  assert.equal(await restoreRevision('doc', 'main', key, version), 'restored');
  assert.equal((await compareBranch('doc', 'draft')).before, '# original');
  await manageBranch('doc', 'draft', 'rename', 'proposal');
  assert.equal((await workspace('doc', 'main')).tree[0].label, 'proposal');
  for (const state of ['archived', 'trash']) {
    await manageBranch('doc', 'draft', state);
    assert.deepEqual(await refreshBranches('doc'), ['main']);
    await assert.rejects(compareBranch('doc', 'draft'));
    await manageBranch('doc', 'draft', 'active');
    assert.deepEqual(await refreshBranches('doc'), ['main', 'draft']);
  }
});

test('comparison groups nearby replacements and bounds large rewrites', () => {
  const shared = 'unchanged\n'.repeat(5000);
  const diff = compareLines(shared + 'ship Monday\nend', shared + 'ship Friday\nend');
  assert.equal(diff.large, false);
  assert.equal(diff.added, 1);
  assert.equal(diff.removed, 1);
  assert.equal(diff.sections[1].oldLine, 5001);
  assert.deepEqual(changedPhrase('ship Friday', 'ship Monday'), ['ship ', 'Friday', '']);
  assert.equal(compareLines(shared, 'different\n'.repeat(5000)).large, true);
  assert.equal(compareLines('', 'first').added, 1);
  assert.equal(compareLines('last', '').removed, 1);
});

test('a concurrent write during confirmation requires checking main', async t => {
  await liveblocks.createRoom('doc', { usersAccesses: { [emailAddress]: ['room:write'] } });
  const main = rooms.get('doc').doc.get('root', Y.XmlText);
  main.insert(0, 'original');
  await createBranch('doc', 'main', 'draft');
  rooms.get(branchId('doc', 'draft')).doc.get('root', Y.XmlText).insert(0, 'draft ');
  const review = await compareBranch('doc', 'draft');
  const send = liveblocks.sendYjsBinaryUpdate;
  t.mock.method(liveblocks, 'sendYjsBinaryUpdate', async (id, bytes) => {
    if (id === 'doc') main.insert(0, 'concurrent ');
    await send(id, bytes);
  });
  assert.equal(await mergeBranch('doc', 'draft', review.version), 'unverified');
  assert.match(main.toString(), /concurrent/);
  assert.match(main.toString(), /draft/);
});

test('snapshot failure releases a new reservation and preserves duplicates', async t => {
  await liveblocks.createRoom('doc', { usersAccesses: { [emailAddress]: ['room:write'] } });
  await createBranch('doc', 'main', 'existing');
  t.mock.method(liveblocks, 'getYjsDocumentAsBinaryUpdate', async () => { throw Error('offline'); });
  assert.ok(await createBranch('doc', 'main', 'retry'));
  assert.ok(await createBranch('doc', 'main', 'existing'));
  assert.deepEqual(await refreshBranches('doc'), ['main', 'existing']);
});

test('format-only edits appear in the proposed result', async () => {
  await liveblocks.createRoom('doc', { usersAccesses: { [emailAddress]: ['room:write'] } });
  const root = rooms.get('doc').doc.get('root', Y.XmlText);
  const paragraph = new Y.XmlText();
  root.insertEmbed(0, paragraph);
  const marker = new Y.Map();
  marker.set('__type', 'text');
  paragraph.insertEmbed(0, marker);
  paragraph.insert(1, 'notice');
  await createBranch('doc', 'main', 'draft');
  const draft = rooms.get(branchId('doc', 'draft')).doc.get('root', Y.XmlText);
  draft.toDelta()[0].insert.toDelta()[0].insert.set('__format', 1);
  const review = await compareBranch('doc', 'draft');
  assert.equal(review.before, 'notice');
  assert.equal(review.after, '[bold] notice [/]');
  assert.equal(await mergeBranch('doc', 'draft', review.version), 'merged');
});

test('initial and refreshed menus contain one main and one row per branch', () => {
  assert.deepEqual(uniqueBranches(['main', 'main', 'draft', 'draft'], 'draft'), ['main', 'draft']);
  assert.deepEqual(uniqueBranches(['draft', 'main'], 'new'), ['main', 'draft', 'new']);
  assert.deepEqual(uniqueBranches([]), ['main']);
});

test.beforeEach(() => {
  rooms.clear();
  emailAddress = 'editor@example.org';
});

test('preview combines independent edits, blocks stale merges and applies exactly once', async () => {
  await liveblocks.createRoom('doc', { usersAccesses: {
    [emailAddress]: ['room:write'], 'reader@example.org': ['room:read'],
  } });
  const main = rooms.get('doc').doc.get('root', Y.XmlText);
  const paragraph = new Y.XmlText();
  main.insertEmbed(0, paragraph);
  const marker = new Y.Map();
  marker.set('__type', 'text');
  paragraph.insertEmbed(0, marker);
  paragraph.insert(1, 'base');
  assert.equal(await createBranch('doc', 'main', 'draft'), null);
  const draft = rooms.get(branchId('doc', 'draft')).doc.get('root', Y.XmlText).toDelta()[0].insert;
  draft.insert(5, ' draft');
  const first = await compareBranch('doc', 'draft');
  assert.equal(first.canMerge, true);
  assert.equal(first.sourceText, 'base draft');
  paragraph.insert(1, 'main ');
  assert.equal(await mergeBranch('doc', 'draft', first.version), 'stale');
  const preview = await compareBranch('doc', 'draft');
  assert.equal(preview.before, 'main base');
  assert.equal(preview.after, 'main base draft');
  emailAddress = 'reader@example.org';
  assert.equal((await compareBranch('doc', 'draft')).canMerge, false);
  assert.equal((await compareBranch('doc', 'draft')).after, preview.after);
  await assert.rejects(mergeBranch('doc', 'draft', preview.version), /Forbidden/);
  emailAddress = 'editor@example.org';
  assert.equal(await mergeBranch('doc', 'draft', preview.version), 'merged');
  const done = await compareBranch('doc', 'draft');
  assert.equal(done.before, preview.after);
  assert.equal(done.sourceText, first.sourceText);
  assert.equal(done.changed, false);
  assert.equal(await mergeBranch('doc', 'draft', done.version), 'unchanged');
  draft.delete(5, 6);
  const deletion = await compareBranch('doc', 'draft');
  assert.equal(deletion.after, 'main base');
  assert.equal(await mergeBranch('doc', 'draft', deletion.version), 'merged');
  assert.equal((await compareBranch('doc', 'draft')).before, 'main base');
});

test('fork, independent edits, nested fork, duplicate and viewer protection', async () => {
  await liveblocks.createRoom('doc', {
    usersAccesses: { [emailAddress]: ['room:write'], 'reader@example.org': ['room:read'] },
  });
  const content = name => rooms.get(branchId('doc', name)).doc.getText('root');
  content('main').insert(0, 'original', { bold: true });
  assert.equal(await createBranch('doc', 'main', 'draft'), null);
  assert.deepEqual(content('draft').toDelta(), content('main').toDelta());
  content('main').insert(0, 'main ');
  content('draft').insert(0, 'draft ');
  assert.ok(await createBranch('doc', 'main', 'draft'));
  assert.equal(content('draft').toString(), 'draft original');
  assert.equal(content('main').toString(), 'main original');
  assert.equal(await createBranch('doc', 'draft', 'copy'), null);
  assert.equal(content('copy').toString(), 'draft original');
  for (const name of ['main', 'MAIN', '', 'a:b', '../x', 'x'.repeat(41)]) {
    assert.ok(await createBranch('doc', 'main', name));
  }
  emailAddress = 'reader@example.org';
  assert.ok(await createBranch('doc', 'main', 'denied'));
  assert.equal(rooms.size, 5); // main, two branches and their private fork snapshots
});

test('concurrent creation reserves one name, lists all pages and checks source access', async () => {
  await liveblocks.createRoom('doc', { usersAccesses: { [emailAddress]: ['room:write'] } });
  const results = await Promise.all([1, 2].map(() => createBranch('doc', 'main', 'same')));
  assert.equal(results.filter(result => result === null).length, 1);
  assert.match(results.find(Boolean), /already exists/);
  assert.equal(await createBranch('doc', 'main', 'another'), null);
  assert.deepEqual(await refreshBranches('doc'), ['main', 'another', 'same']);
  rooms.get(branchId('doc', 'same')).usersAccesses = {};
  assert.deepEqual(await refreshBranches('doc'), ['main', 'another']);
  assert.ok(await createBranch('doc', 'same', 'restricted'));
  emailAddress = 'outsider@example.org';
  await assert.rejects(refreshBranches('doc'), /Forbidden/);
});

test('failed seeding leaves no room and a lost publish response preserves the branch', async t => {
  await liveblocks.createRoom('doc', { usersAccesses: { [emailAddress]: ['room:write'] } });
  const seed = t.mock.method(liveblocks, 'sendYjsBinaryUpdate', async id => {
    assert.deepEqual(rooms.get(id).usersAccesses, {});
    throw Error('Failed upload');
  });
  assert.ok(await createBranch('doc', 'main', 'retry'));
  assert.equal(rooms.size, 1);
  seed.mock.restore();
  const update = liveblocks.updateRoom;
  t.mock.method(liveblocks, 'updateRoom', async (...args) => {
    await update(...args);
    throw Error('Lost response');
  });
  assert.equal(await createBranch('doc', 'main', 'retry'), null);
  assert.deepEqual(await refreshBranches('doc'), ['main', 'retry']);
});

test('two Yjs sessions converge within their branch without changing main', async () => {
  await liveblocks.createRoom('doc', { usersAccesses: { [emailAddress]: ['room:write'] } });
  rooms.get('doc').doc.getText('root').insert(0, 'base');
  assert.equal(await createBranch('doc', 'main', 'shared'), null);
  const id = branchId('doc', 'shared');
  const sessions = [new Y.Doc(), new Y.Doc()];
  for (const [index, session] of sessions.entries()) {
    Y.applyUpdate(session, Y.encodeStateAsUpdate(rooms.get(id).doc));
    session.getText('root').insert(0, String(index));
  }
  for (const session of sessions) await liveblocks.sendYjsBinaryUpdate(id, Y.encodeStateAsUpdate(session));
  for (const session of sessions) Y.applyUpdate(session, Y.encodeStateAsUpdate(rooms.get(id).doc));
  assert.equal(sessions[0].getText('root').toString(), sessions[1].getText('root').toString());
  assert.match(sessions[0].getText('root').toString(), /^(01|10)base$/);
  assert.equal(rooms.get('doc').doc.getText('root').toString(), 'base');
});
