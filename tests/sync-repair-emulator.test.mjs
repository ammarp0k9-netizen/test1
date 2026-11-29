import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { assertFails, initializeTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, doc, getDoc, runTransaction, setDoc } from 'firebase/firestore';

const emulator = process.env.FIRESTORE_EMULATOR_HOST;
const source = name => readFileSync(new URL('../js/' + name, import.meta.url), 'utf8');
const extract = (name, from, to) => {
  const code = source(name);
  assert.ok(code.includes(from) && code.includes(to));
  return code.slice(code.indexOf(from), code.indexOf(to));
};

function storage() {
  const values = new Map();
  return { get length() { return values.size; }, key: index => [...values.keys()][index],
    getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key) };
}

test('deployed rules allow one 44 XP chest grant and preserve the winning notification creation across clients',
  { skip: !emulator }, async () => {
    assert.match(emulator, /^127\.0\.0\.1:\d+$/);
    const env = await initializeTestEnvironment({ projectId: 'demo-sync-repair', firestore: {
      rules: readFileSync(process.env.FIRESTORE_RULES_FILE || new URL('../firestore.rules', import.meta.url), 'utf8'),
    } });
    const uid = 'sync-repair-test';
    const lockId = 1763100000000;
    const eventId = 'daily_chest_unlock:' + lockId;
    const profile = ['users', uid, 'meta', 'profile'];
    const receipt = ['users', uid, 'meta', 'xp_event_' + eventId];
    const note = ['users', uid, 'notifications', 'treasure-ready'];
    const auth = { currentUser: { uid } };
    const boot = db => {
      const window = { __lootlinguaAuthGeneration: 1, auth };
      const bootClient = new Function('window', 'auth', 'db', 'doc', 'runTransaction', 'localStorage',
        source('cloud-backoff.js') + '\n' + source('notification-store.js') + '\n' +
        extract('cloud.js', '  window.claimXPEventInCloud =', '  window.listenCustomWorldWordsFromCloud =') +
        extract('notification-cloud.js', 'function timeValue(', 'async function latestTrustedQuizAt(') +
        '\nwindow.noteSync = { writeRecords };');
      bootClient(window, auth, db, doc, runTransaction, storage());
      return window;
    };
    try {
      await env.clearFirestore();
      const a = env.authenticatedContext(uid).firestore();
      const b = env.authenticatedContext(uid).firestore();
      const other = env.authenticatedContext('different-account').firestore();
      await setDoc(doc(a, ...profile), { _syncRevision: 1, userXP: 100, runnerCoins: 2,
        dailyLootState: { lockStartedAt: lockId, lockedXP: 44, lockMasteredWordIds: ['one', 'two'] } });
      const first = boot(a), second = boot(b);
      const claim = { eventId, reason: 'daily_chest_unlock', amount: 44, baselineXP: 700 };
      const results = await Promise.all([
        first.claimXPEventInCloud(claim), second.claimXPEventInCloud(claim),
        runTransaction(b, async tx => {
          const ref = doc(b, ...profile);
          const previous = (await tx.get(ref)).data();
          tx.set(ref, { runnerCoins: previous.runnerCoins + 9, _syncRevision: previous._syncRevision + 1 }, { merge: true });
        }),
      ]);
      assert.equal(results.filter(result => result?.awarded).length, 1);
      assert.equal(results.filter(result => result?.duplicate).length, 1);
      const reopened = boot(b);
      assert.equal((await reopened.claimXPEventInCloud(claim)).duplicate, true);
      const current = (await getDoc(doc(a, ...profile))).data();
      assert.equal(current.userXP, 144);
      assert.equal(current.runnerCoins, 11);
      assert.equal(current._syncRevision, 3);
      assert.equal(current.dailyLootState.lockedXP, 0);
      assert.equal((await getDoc(doc(a, ...receipt))).data().amount, 44);
      await assertFails(getDoc(doc(other, ...receipt)));

      const created = new Timestamp(1763100000, 123456000);
      const read = new Timestamp(1763100002, 456789000);
      const record = { id: note.at(-1), ownerId: uid, notificationType: 'reminder.chest.ready', kind: 'smart',
        schemaVersion: 3, policyVersion: 0, status: 'active', occurrenceKey: 'chest-2026-11-29', priority: 25,
        title: 'كنزك جاهز', message: 'افتح الصندوق', createdAt: created.toMillis(), updatedAt: created.toMillis() };
      assert.equal(await first.noteSync.writeRecords([record]), true);
      // Historical timestamps from older writers can have sub-millisecond precision.
      await env.withSecurityRulesDisabled(async admin => {
        await setDoc(doc(admin.firestore(), ...note), { createdAt: created, readAt: read }, { merge: true });
      });
      const later = { ...record, createdAt: created.toMillis() - 1000, updatedAt: created.toMillis() + 5000,
        priority: 28.9, message: 'a'.repeat(4100), readAt: read.toMillis() - 1000, status: 'dismissed' };
      await assertFails(setDoc(doc(b, ...note), { createdAt: new Date(later.createdAt) }, { merge: true }));
      assert.equal(await second.noteSync.writeRecords([later]), true);
      const persisted = (await getDoc(doc(b, ...note))).data();
      assert.ok(persisted.createdAt.isEqual(created));
      assert.ok(persisted.readAt.isEqual(read));
      assert.equal(persisted.priority, 28);
      assert.equal(persisted.message.length, 4000);
      assert.equal(persisted.status, 'dismissed');
      await reopened.noteSync.writeRecords([{ ...record, updatedAt: later.updatedAt + 1000 }]);
      assert.equal((await getDoc(doc(b, ...note))).data().status, 'dismissed');
      await assertFails(getDoc(doc(other, ...note)));
      await assertFails(setDoc(doc(other, ...note), { message: 'foreign update' }, { merge: true }));
    } finally {
      await env.cleanup();
    }
  });
