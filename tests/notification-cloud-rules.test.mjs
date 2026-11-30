// Real notification serializer/listener/queue against owner-scoped Firestore rules.
// Runs only on the isolated demo emulator, never on the production project.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import vm from 'node:vm';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import * as F from 'firebase/firestore';

const sourceRoot = process.env.NOTIFICATION_SOURCE_ROOT || resolve(import.meta.dirname, '..');
const host = value => value == null || typeof value !== 'object' || value instanceof Date || value instanceof F.Timestamp
  ? value : Array.isArray(value) ? Array.from(value, host)
    : Object.fromEntries(Object.entries(value).map(([key, item]) => [key, host(item)]));
const env = await initializeTestEnvironment({
  projectId: 'demo-lootlingua-notifications',
  firestore: { rules: await readFile(new URL('../firestore.rules', import.meta.url), 'utf8') },
});
try {
  await env.clearFirestore();
  const db = env.authenticatedContext('user-a').firestore(), disk = new Map();
  const root = {
    dispatchEvent() {}, addEventListener() {}, __lootlinguaAuthGeneration: 1, transactions: 0,
    LootLinguaCloudBackoff: { assertAvailable() {}, classify: error => ({ temporary: false, reason: error.code }) },
  };
  const localStorage = {
    getItem: key => disk.get(key) || null, setItem: (key, value) => disk.set(key, value),
    removeItem: key => disk.delete(key), get length() { return disk.size; }, key: i => [...disk.keys()][i],
  };
  const context = vm.createContext({
    window: root, localStorage, console, Date, Math, Set, Map, Object, String, Number, JSON, Promise, CustomEvent: class {}, ...F,
    // The VM creates foreign-realm plain objects; only this bridge converts their
    // prototypes for the Node SDK. Dates and exact Firebase timestamps survive.
    runTransaction: (database, fn) => {
      root.transactions++;
      if (root.denyWrites) return Promise.reject(Object.assign(Error('simulated write permission loss'), { code: 'permission-denied' }));
      return F.runTransaction(database, transaction => fn({
        get: ref => transaction.get(ref), set: (ref, data) => transaction.set(ref, host(data)),
      }));
    },
    getApps: () => [{}], getFirestore: () => db, getAuth: () => ({ currentUser: { uid: 'user-a' } }),
    onAuthStateChanged: (auth, callback) => { root.authCallback = callback; },
  });
  vm.runInContext(await readFile(resolve(sourceRoot, 'js/notification-store.js'), 'utf8'), context);
  let cloud = await readFile(resolve(sourceRoot, 'js/notification-cloud.js'), 'utf8');
  vm.runInContext(cloud.slice(cloud.indexOf('const app = getApps()[0];')), context);
  const api = root.LootLinguaNotificationCloud, store = root.LootLinguaNotificationStore;
  const record = store.normalizeRecord({
    id: 'nt3_demo', ownerId: 'user-a', kind: 'smart', notificationType: 'reminder.chest.ready',
    occurrenceKey: 'chest:today', status: 'active', title: 'جاهز', message: 'افتح الكنز', createdAt: 1700000000000,
  }, 'user-a');
  const ref = F.doc(db, 'users/user-a/notifications', record.id);
  await assertSucceeds(F.setDoc(ref, host(api.serialize(record, 'user-a'))));
  await assertSucceeds(api.writeRecords([{ ...record, readAt: 1700000000001 }]));
  await assertFails(F.getDoc(F.doc(env.authenticatedContext('user-b').firestore(), 'users/user-a/notifications', record.id)));
  const precise = new F.Timestamp(1700000000, 123456000); // Firestore stores microsecond precision.
  await env.withSecurityRulesDisabled(c => F.updateDoc(F.doc(c.firestore(), ref.path), { createdAt: precise, readAt: precise }));
  await assertSucceeds(api.writeRecords([{ ...record, status: 'dismissed', dismissedAt: 1700000000100, updatedAt: 1700000000100 }]));
  const saved = (await F.getDoc(ref)).data();
  assert.ok(saved.createdAt.isEqual(precise)); assert.ok(saved.readAt.isEqual(precise)); assert.equal(saved.status, 'dismissed');
  console.log('Normal writes, cross-account denial, terminal lifecycle and exact timestamps pass.');

  const key = 'lootlingua:notification-sync:v1:user-a:' + record.id;
  disk.set(key, JSON.stringify({ record, reason: 'permission-denied', contractVersion: 1 }));
  store.switchOwner('user-a'); await store.retryDeferredCloudWrites();
  assert.equal(JSON.parse(disk.get(key)).reason, 'permission-denied', 'old rejection waits for an authoritative owner snapshot');
  root.authCallback({ uid: 'user-a' });
  for (let i = 0; i < 100 && disk.has(key); i++) await new Promise(done => setTimeout(done, 25));
  api.stopSubscription();
  assert.equal(disk.has(key), false, 'fresh server snapshot revalidates the old rejection and verifies its transaction');
  assert.equal((await F.getDoc(ref)).data().status, 'dismissed', 'stale local active state must not reopen a dismissed notice');
  console.log('Previously denied record recovered through the real listener and transaction.');

  root.denyWrites = true;
  const blocked = { ...record, id: 'nt3_current_denial', occurrenceKey: 'current-denial' };
  store.upsert(blocked); await store.retryDeferredCloudWrites();
  const blockedKey = 'lootlingua:notification-sync:v1:user-a:' + blocked.id;
  assert.equal(JSON.parse(disk.get(blockedKey)).reason, 'permission-denied');
  assert.equal(JSON.parse(disk.get(blockedKey)).contractVersion, 2);
  const calls = root.transactions;
  for (let i = 0; i < 2; i++) {
    root.authCallback({ uid: 'user-a' }); await new Promise(done => setTimeout(done, 100)); api.stopSubscription();
  }
  assert.equal(root.transactions, calls, 'a fresh current denial is not retried on every listener/navigation');
  assert.equal(JSON.parse(disk.get(blockedKey)).reason, 'permission-denied', 'genuine failure remains visible and durable');
  root.denyWrites = false;
  store.upsert({ ...record, id: 'nt3_independent', occurrenceKey: 'independent' }); await store.retryDeferredCloudWrites();
  assert.ok((await F.getDoc(F.doc(db, 'users/user-a/notifications/nt3_independent'))).exists());
  assert.equal(store.deferredCloudWriteCount(), 1, 'the rejected item does not block independent notifications');
  console.log('A new denial stays blocked across fresh snapshots; independent notifications still sync.');
} finally { await env.cleanup(); }
