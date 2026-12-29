import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdir, mkdtemp, realpath } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { buildCatalog } from '../dist/host/catalog.js';
import { createSessionDirectory } from '../dist/host/bridge/directory.js';
import { pathListed } from '../dist/host/config.js';
import { workspacePath } from '../dist/host/workspace-path.js';
import { createWorkspaceService } from '../dist/host/workspaces.js';
import { fakeWorkspaceRegistry } from './helpers.js';

const silent = { warn() {}, error() {}, info() {} };
const row = (sessionId, extra = {}) => ({ sessionId, updatedAt: 1, running: false, blank: false, ...extra });

/** A DSH 0.4 registry: Workspaces carry `defaultEnvironmentId`, never `path`. */
const modernRegistry = (workspaces = []) => fakeWorkspaceRegistry(workspaces, [], [], 'environment');
const legacyRegistry = (workspaces = []) => fakeWorkspaceRegistry(workspaces, [], [], 'path');

async function realDirectory(name) {
  const root = await mkdtemp(join(tmpdir(), 'wecom-ws-'));
  const path = join(root, name);
  await mkdir(path);
  return realpath(path);
}

test('the 0.4 fake registry really has no Workspace.path', () => {
  const registry = modernRegistry([{ id: 'w1', path: '/w/one', title: 'One' }]);
  assert.equal('path' in registry.list()[0], false);
  assert.equal(registry.list()[0].defaultEnvironmentId, 'env-w1');
  assert.equal(registry.environments.mainDirectory('env-w1'), '/w/one');
});

test('workspacePath reads path on older DSH, the default Environment on 0.4, and never throws', () => {
  const modern = modernRegistry([{ id: 'w1', path: '/w/one', title: 'One' }]);
  assert.equal(workspacePath(modern, modern.list()[0]), '/w/one');
  const legacy = legacyRegistry([{ id: 'w1', path: '/w/old', title: 'Old' }]);
  assert.equal(workspacePath(legacy, legacy.list()[0]), '/w/old');
  assert.equal(workspacePath(undefined, { path: '/w/p' }), '/w/p', 'a path needs no registry');
  assert.equal(workspacePath(modern, { defaultEnvironmentId: 'env-gone' }), undefined, 'mainDirectory throws for an unknown id');
  assert.equal(workspacePath(modern, {}), undefined, 'no path and no Environment');
  assert.equal(workspacePath(legacy, { defaultEnvironmentId: 'env-w1' }), undefined, 'an older registry has no environments table');
  assert.equal(workspacePath({ environments: { mainDirectory: () => 7 } }, { defaultEnvironmentId: 'e' }), undefined, 'a non-string answer is not a path');
  assert.equal(workspacePath({ environments: { mainDirectory: () => '' } }, { defaultEnvironmentId: 'e' }), undefined, 'an empty directory is not a path');
  assert.equal(workspacePath(modern, { path: '/w/p', defaultEnvironmentId: 'env-w1' }), '/w/p', 'path wins when both exist');
});

for (const shape of ['path', 'environment']) {
  test(`the catalog groups Sessions by Workspace directory (${shape})`, () => {
    const registry = fakeWorkspaceRegistry([
      { id: 'w1', path: '/w/one', title: '', sessionIds: ['a'] },
      { id: 'w2', path: '/w/two', title: 'default-workspace', sessionIds: ['b'] },
    ], [], [], shape);
    const catalog = buildCatalog([row('a'), row('b')], registry, 1);
    assert.deepEqual(catalog.groups.map(group => [group.title, group.path, group.sessions.map(s => s.sessionId)]), [
      ['one', '/w/one', ['a']],
      ['默认工作区', '/w/two', ['b']],
    ]);
    assert.equal(catalog.get('a').group.path, '/w/one');
  });
}

test('a Workspace whose directory cannot be read keeps its Sessions listed, without a path', async () => {
  const registry = modernRegistry([{ id: 'w1', path: '/w/one', title: 'Broken', sessionIds: ['a'] }]);
  // DSH answers an Environment it no longer knows with an exception.
  registry.environments.mainDirectory = () => { throw new Error('gone'); };
  const catalog = buildCatalog([row('a', { blank: true })], registry, 1);
  assert.equal(catalog.getBlank('a').group.path, undefined);
  assert.equal(catalog.getBlank('a').group.title, 'Broken');
  // An administrator limited to named Workspaces can never reach it …
  const scoped = createSessionDirectory({ load: async () => catalog }, { allow: entry => pathListed(['/w/one'], entry.group.path) });
  assert.equal(await scoped.permitted('a'), false);
  // … while an unscoped administrator still can.
  const open = createSessionDirectory({ load: async () => catalog }, { allow: entry => pathListed([], entry.group.path) });
  assert.equal(await open.permitted('a'), true);
  assert.equal((await open.describe('a')).workspacePath, '');
});

for (const shape of ['path', 'environment']) {
  test(`the Workspace service lists, resolves and registers by directory (${shape})`, async () => {
    const existing = await realDirectory('existing');
    const fresh = await realDirectory('fresh');
    const home = await realDirectory('home');
    const registry = fakeWorkspaceRegistry([{ id: 'w1', path: existing, title: 'Existing', sessionIds: ['s1', 's2'] }], ['s2'], [], shape);
    const service = createWorkspaceService({ registry: () => registry, defaultPath: home, log: silent });

    assert.deepEqual(service.list().map(w => [w.id, w.path, w.sessionCount, w.archivedSessionCount, w.pluginOwned]), [
      ['w1', existing, 1, 1, false],
    ]);
    // An already registered directory is found, not created twice.
    const found = await service.resolve(existing);
    assert.deepEqual([found.id, found.path, found.registered], ['w1', existing, true]);
    assert.equal(registry.list().length, 1);
    // A new directory is registered and reported by its real path.
    const created = await service.resolve(fresh);
    assert.equal(created.path, fresh);
    assert.equal(created.registered, true);
    assert.equal(registry.directoryOf(registry.get(created.id)), fresh);
    // The plugin's own Workspace is created on demand and recognised afterwards.
    const own = await service.resolve('');
    assert.equal(own.path, home);
    assert.equal(own.pluginOwned, true);
    service.invalidate();
    assert.equal((await service.describe(home)).id, own.id);
    assert.deepEqual(service.list().map(w => [w.path, w.pluginOwned]), [[existing, false], [fresh, false], [home, true]]);
  });
}

test('the Workspace service skips a Workspace it cannot read instead of listing an empty path', async () => {
  const existing = await realDirectory('existing');
  const registry = modernRegistry([
    { id: 'w1', path: existing, title: 'Existing' },
    { id: 'w2', path: '/w/lost', title: 'Lost' },
  ]);
  const real = registry.environments.mainDirectory;
  registry.environments.mainDirectory = id => { if (id === 'env-w2') throw new Error('gone'); return real(id); };
  const service = createWorkspaceService({ registry: () => registry, defaultPath: await realDirectory('home'), log: silent });
  assert.deepEqual(service.list().map(w => w.id), ['w1']);
  // And it never matches a directory by accident.
  assert.equal((await service.resolve(existing)).id, 'w1');
});
