import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

/** Same in-memory localStorage as the other controller tests. */
function installStorage(seed = {}) {
  const store = new Map(Object.entries(seed));
  vi.stubGlobal('localStorage', {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, String(v)),
    removeItem: (k) => void store.delete(k),
    key: (i) => [...store.keys()][i] ?? null,
    get length() {
      return store.size;
    },
  });
  return store;
}

/** The module reads its settings once at import, so each test imports fresh. */
async function loadSync(url = 'https://sync.example') {
  vi.stubEnv('VITE_SYNC_URL', url);
  vi.stubEnv('VITE_GOOGLE_CLIENT_ID', 'client');
  vi.resetModules();
  return import('./syncController.js');
}

const SESSION = JSON.stringify({ token: 'a'.repeat(64), family: 'f1' });
const device = (extra = {}) => ({
  'vizuly.children.v1': JSON.stringify({ active: 'c1', children: [{ id: 'c1', name: 'A', age: 3 }] }),
  'vizuly.ratings.v1': JSON.stringify({ c1: { 'es.mesa': 1 } }),
  'vizuly.correction.v1.es.papá': 'pin:31146',
  // Derivable and deliberately local: it must not travel.
  'vizuly.pictogram.v1.es.agua': '2248',
  ...extra,
});

/** A server holding these records, remembering what is pushed to it. */
function server(records = []) {
  const pushed = [];
  vi.stubGlobal('fetch', async (url, { method, body }) => {
    if (method === 'GET') return { ok: true, json: async () => ({ rev: 5, records }) };
    pushed.push(...JSON.parse(body).changes);
    return { ok: true, json: async () => ({ rev: 6 }) };
  });
  return pushed;
}

beforeEach(() => installStorage());

afterEach(() => {
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

describe('syncController', () => {
  it('splits what syncs into one record per thing, never the pictogram cache', async () => {
    installStorage(device());
    const { localRecords } = await loadSync();
    expect(Object.keys(localRecords()).sort()).toEqual([
      'child.c1',
      'correction.es.papá',
      'rating.c1.es.mesa',
    ]);
  });

  it('on first sign in sends what is only here and takes the account where both have it', async () => {
    const store = installStorage(device({ 'vizuly.sync.session.v1': SESSION }));
    const { syncNow } = await loadSync();
    const pushed = server([
      { key: 'rating.c1.es.mesa', value: '3' },
      { key: 'rating.c1.es.sol', value: '-2' },
    ]);

    expect([...(await syncNow())]).toEqual(['rating']);
    expect(JSON.parse(store.get('vizuly.ratings.v1')).c1).toEqual({ 'es.mesa': 3, 'es.sol': -2 });
    expect(pushed.map((c) => c.key).sort()).toEqual(['child.c1', 'correction.es.papá']);
  });

  it('keeps a change made here since the last sync, then sends only that', async () => {
    const store = installStorage(device({ 'vizuly.sync.session.v1': SESSION }));
    const { syncNow } = await loadSync();
    server();
    await syncNow();

    store.set('vizuly.ratings.v1', JSON.stringify({ c1: { 'es.mesa': 2 } }));
    const pushed = server([{ key: 'rating.c1.es.mesa', value: '-3' }]);
    await syncNow();
    expect(pushed).toEqual([{ key: 'rating.c1.es.mesa', value: '2' }]);
  });

  it('carries deletions both ways', async () => {
    const store = installStorage(device({ 'vizuly.sync.session.v1': SESSION }));
    const { syncNow } = await loadSync();
    server();
    await syncNow();

    store.delete('vizuly.correction.v1.es.papá');
    const pushed = server([{ key: 'child.c1', value: null }]);
    await syncNow();
    expect(pushed).toContainEqual({ key: 'correction.es.papá', value: null });
    expect(JSON.parse(store.get('vizuly.children.v1')).children).toEqual([]);
  });

  it('does nothing signed out or with no Worker configured', async () => {
    installStorage(device());
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    const signedOut = await loadSync();
    await signedOut.syncNow();
    await signedOut.flush();

    installStorage(device({ 'vizuly.sync.session.v1': SESSION }));
    const noWorker = await loadSync('');
    expect(noWorker.syncAvailable()).toBe(false);
    await noWorker.syncNow();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('is silent offline, and forgets a session the server rejects', async () => {
    const store = installStorage(device({ 'vizuly.sync.session.v1': SESSION }));
    const { syncNow, getSession } = await loadSync();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new Error('offline')));
    expect((await syncNow()).size).toBe(0);
    expect(getSession()).not.toBeNull();

    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 401, json: async () => ({}) }));
    await syncNow();
    expect(getSession()).toBeNull();
    expect(store.get('vizuly.ratings.v1')).toBeDefined();
  });
});
