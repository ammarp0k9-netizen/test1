import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';
import { GUIDE_TOUR, guideStorageKey } from '../js/guide-coverage.mjs';
import { applyProfileIntent, profileOperationId, profileStorageIntents, mergeOnboardingProgress, treasureSlots } from '../js/profile-sync-policy.mjs';
import { needsStreakSettlement, streakCalendar, streakTimeZone } from '../js/daily-streak.mjs';

const source = (await readFile(new URL('../js/profile-cloud.js', import.meta.url), 'utf8')).replace(/^import .*;\r?\n/gm, '');
const clone = (value) => value === undefined ? undefined : structuredClone(value);
function deferred() { let resolve; const promise = new Promise((yes) => { resolve = yes; }); return { promise, resolve }; }
function storage() {
  const values = new Map();
  return { get length() { return values.size; }, key: (index) => [...values.keys()][index] ?? null,
    getItem: (key) => values.get(key) ?? null, setItem: (key, value) => values.set(key, String(value)), removeItem: (key) => values.delete(key) };
}
function database(profile = {}) {
  const docs = new Map([['users/A/meta/profile', clone(profile)]]);
  const versions = new Map();
  const controls = { pause: null, ackPause: null, loseAck: false, transactions: 0, commits: 0 };
  const snapshot = (ref) => { const value = clone(docs.get(ref)); return { exists: () => value !== undefined, data: () => clone(value) }; };
  const write = (ref, value, options = {}) => {
    docs.set(ref, options.merge ? { ...docs.get(ref), ...clone(value) } : clone(value));
    versions.set(ref, (versions.get(ref) || 0) + 1);
  };
  async function runTransaction(_db, callback) {
    for (let attempt = 0; attempt < 12; attempt++) {
      controls.transactions++;
      const reads = new Map(), writes = [];
      const result = await callback({
        async get(ref) {
          reads.set(ref, versions.get(ref) || 0);
          const snap = snapshot(ref);
          if (controls.pause && ref.endsWith('/profile')) {
            const pause = controls.pause; controls.pause = null;
            pause.started.resolve(); await pause.release.promise;
          }
          return snap;
        },
        set: (ref, value, options) => writes.push([ref, value, options]),
        delete: ref => writes.push([ref, undefined, { remove: true }]),
      });
      if ([...reads].some(([ref, version]) => version !== (versions.get(ref) || 0))) continue;
      writes.forEach(([ref, value, options]) => {
        if (options?.remove) { docs.delete(ref); versions.set(ref, (versions.get(ref) || 0) + 1); }
        else write(ref, value, options);
      });
      controls.commits++;
      if (controls.ackPause) {
        const pause = controls.ackPause; controls.ackPause = null;
        pause.started.resolve(); await pause.release.promise;
      }
      if (controls.loseAck) { controls.loseAck = false; throw Object.assign(new Error('Acknowledgement lost'), { code: 'unavailable' }); }
      return result;
    }
    throw new Error('Transaction retry limit');
  }
  return { docs, controls, snapshot, runTransaction, write, profile: () => docs.get('users/A/meta/profile') };
}
function client(db, options = {}) {
  const localStorage = options.storage || storage();
  const auth = { currentUser: { uid: 'A' } };
  const timers = new Map(); let timer = 0;
  let local = clone(options.local || db.profile());
  const errors = [];
  const subscribers = [];
  const root = {
    auth, __lootlinguaAuthGeneration: 1, announceDailyStreakFreeze: options.freezeNotice,
    LootLinguaOperations: options.operations, resumeDailyChestXP: options.resumeDailyChestXP,
    __lootlinguaProfileSnapshot: { uid: 'A', exists: true, data: clone(db.profile()), readFailed: false },
    getLootlinguaProfilePayload: () => clone(local),
    resetLootlinguaProfileState: () => { local = {}; },
    mergeLootlinguaProfileFromCloud: (data) => { Object.assign(local, clone(data)); },
    dispatchEvent() {}, addEventListener() {}, markInitialFeatureLoadPartDone() {},
    hasMeaningfulGuestLoot: ({ profile }) => Boolean(profile?.userXP || profile?.runnerCoins),
  };
  vm.runInNewContext(source, {
    window: root, localStorage, sessionStorage: storage(), Date, Math, JSON,
    applyProfileIntent, profileOperationId, profileStorageIntents, mergeOnboardingProgress, GUIDE_TOUR, guideStorageKey, queueMicrotask,
    needsStreakSettlement, streakCalendar, streakTimeZone,
    console: { error: (...args) => errors.push(args) },
    CustomEvent: class { constructor(type, init) { this.type = type; this.detail = init.detail; } },
    getApps: () => [{}], getFirestore: () => db, getAuth: () => auth, onAuthStateChanged() {},
    doc: (_db, ...parts) => parts.join('/'), getDoc: async (ref) => db.snapshot(ref),
    getDocFromServer: async (ref) => db.snapshot(ref),
    runTransaction: db.runTransaction, onSnapshot: (_ref, callback) => {
      const subscriber = { callback, active: true }; subscribers.push(subscriber);
      return () => { subscriber.active = false; };
    },
    setTimeout: (callback) => { timers.set(++timer, callback); return timer; }, clearTimeout: (id) => timers.delete(id),
  });
  return { root, errors, localStorage, get local() { return local; },
    emitProfile() { for (const subscriber of subscribers) if (subscriber.active) subscriber.callback(db.snapshot('users/A/meta/profile')); },
    switchTo(uid) { auth.currentUser = { uid }; root.__lootlinguaAuthGeneration++; },
    get pending() { return [...Array(localStorage.length)].map((_value, index) => localStorage.key(index)).filter((key) => key.startsWith('lootlingua:profile-outbox:')); },
  };
}

const runnerPickup = (index,runId='device-run-123') => ({type:'treasure-runner',day:'2026-12-01',runId,pickupIndex:index,kind:'silver',distance:900+index*1800,eventId:`runner:${runId}:${index}`,xpRoll:.7,freezeRoll:.9});
test('runner pickups racing across devices cannot occupy a fifth slot or pay a duplicate open',async()=>{
 const existing=Array.from({length:3},(_,i)=>({id:'old-'+i,slot:i,kind:'training',readyAt:0,xp:7,freezes:0}));
 const db=database({extraChests:existing,userXP:40,runnerCoins:8}),a=client(db),b=client(db);
 await Promise.all([a.root.commitProfileIntent(runnerPickup(0)),b.root.commitProfileIntent(runnerPickup(0,'other-run-123'))]);
 assert.equal(db.profile().extraChests.length,4);assert.equal(db.profile().runnerCoins,8);assert.equal(db.profile().userXP,40);
 const chest=db.profile().extraChests.find(c=>c.runnerKind==='silver');chest.readyAt=0;
 db.controls.loseAck=true;
 await a.root.commitProfileIntent({type:'treasure-open',chestId:chest.id,eventId:'runner-open-once'});
 await Promise.all([a.root.flushProfileIntents(),b.root.commitProfileIntent({type:'treasure-open',chestId:chest.id,eventId:'other-open'})]);
 assert.equal(db.profile().runnerCoins,8+chest.coins);assert.equal(db.profile().userXP,40+chest.xp);assert.equal(db.profile().extraChests.length,3);
 assert.equal(db.profile().extraChestState.transferred,undefined);
 const before=clone(db.profile());db.profile().extraChestState.runnerFinds={day:'2026-12-02',events:[]};
 const replay=await a.root.commitProfileIntent({...runnerPickup(0),day:'2026-12-03',eventId:'changed-event-id'});
 assert.equal(replay.reason,'extra-chest-unavailable');assert.equal(db.profile().runnerCoins,before.runnerCoins);assert.equal(db.profile().extraChests.length,3);
});
test('quota-deferred runner admissions survive reload, reserve slots locally and reconcile without a hidden overflow',async()=>{
 const db=database({extraChests:Array.from({length:2},(_,i)=>({id:'old-'+i,kind:'training',readyAt:0,xp:7,freezes:0}))});
 const localStore=storage(),a=client(db,{storage:localStore});
 a.root.__lootlinguaProfileSnapshot={uid:'A',data:db.profile(),readFailed:false};
 a.root.LootLinguaCloudBackoff={assertAvailable(){throw Object.assign(Error('quota'),{code:'resource-exhausted'})},classify:()=>({temporary:true,reason:'quota'}),pause:()=>60000,remaining:()=>60000};
 await a.root.commitProfileIntent(runnerPickup(0));await a.root.commitProfileIntent(runnerPickup(1));
 assert.equal(a.root.projectPendingTreasure(db.profile()).extraChests.length,4);assert.equal(db.profile().extraChests.length,2);
 const reloaded=client(db,{storage:localStore});assert.equal(reloaded.root.projectPendingTreasure(db.profile()).extraChests.length,4);
 const b=client(db);await b.root.commitProfileIntent(runnerPickup(0,'other-run-123'));
 await reloaded.root.flushProfileIntents();
 assert.equal(db.profile().extraChests.length,4);assert.equal(reloaded.pending.length,0);assert.equal(db.profile().extraChestState.transferred,undefined);
});

test('stale full snapshots cannot overwrite XP, spendable balances, counters or streak tuples', async () => {
  const db = database({ userXP: 500, runnerCoins: 2, streakFreezes: 0, dailyStreak: 1, lastActivityDate: '2026-11-04', perfectQuizzes: 9 });
  const stale = client(db, { local: { userXP: 100, runnerCoins: 100, streakFreezes: 5, dailyStreak: 90, perfectQuizzes: 0, xpEconomyVersion: 2 } });
  assert.equal(await stale.root._saveProfileToCloudNow(), true);
  assert.equal(db.profile().userXP, 500);
  assert.equal(db.profile().runnerCoins, 2);
  assert.equal(db.profile().streakFreezes, 0);
  assert.equal(db.profile().dailyStreak, 1);
  assert.equal(db.profile().perfectQuizzes, 9);
});

test('identity writes keep image bytes out of the profile and retries cannot revive an older image', async () => {
  const db = database({ userXP: 100, streakFreezes: 2 });
  const a = client(db);
  const photo = { mime: 'image/webp', data: 'UklGRg==', version: 'upload-one' };
  const upload = { type: 'identity', displayName: 'اسم عربي · Player',
    avatar: { kind: 'upload', id: '', version: 'upload-one' }, photo };
  db.controls.loseAck = true;
  await a.root.commitProfileIntent(upload);
  await a.root.flushProfileIntents();
  assert.equal(db.profile().displayName, upload.displayName);
  assert.deepEqual(db.profile().avatar, upload.avatar);
  assert.equal(db.profile().identityPhoto, undefined);
  assert.equal(db.profile().photo, undefined);
  assert.deepEqual(db.docs.get('users/A/meta/avatar'), photo);
  const catalog = { type: 'identity', displayName: 'Traveler',
    avatar: { kind: 'catalog', id: 'traveler', version: 'catalog-two' } };
  await a.root.commitProfileIntent(catalog);
  assert.equal(db.docs.has('users/A/meta/avatar'), false);
  assert.equal(db.profile().avatar.id, 'traveler');
  assert.deepEqual([db.profile().userXP, db.profile().streakFreezes], [100, 2]);
  const invalid = await a.root.commitProfileIntent({ ...catalog, displayName: '<'.repeat(31) });
  assert.equal(invalid.reason, 'identity/invalid');
  assert.equal(db.profile().displayName, 'Traveler');
});

test('guest identity adopts its photo with the profile and preserves an existing account identity', () => {
  const guest = { displayName: 'Guest', avatar: { kind: 'upload', id: '', version: 'guest-photo' },
    identityPhoto: { data: 'UklGRg==', mime: 'image/webp', version: 'guest-photo' } };
  const imported = applyProfileIntent({ userXP: 50 }, { type: 'guest-import', profile: guest });
  assert.deepEqual(imported.profile.avatar, guest.avatar);
  assert.deepEqual(imported.effects.identityPhoto, guest.identityPhoto);
  const existing = { displayName: 'Account', avatar: { kind: 'catalog', id: 'scholar', version: 'saved-avatar' } };
  const merged = applyProfileIntent(existing, { type: 'guest-import', profile: guest });
  assert.deepEqual(merged.profile.avatar, existing.avatar);
  assert.equal(merged.profile.displayName, 'Account');
  assert.equal(Object.hasOwn(merged.effects, 'identityPhoto'), false);
});

test('offline identity choices survive reload and only the last choice is restored to the same account', async () => {
  const db = database({ userXP: 90, streakFreezes: 3 });
  const cached = storage(), a = client(db, { storage: cached });
  a.root.LootLinguaCloudBackoff = {
    assertAvailable() { throw Object.assign(Error('Quota'), { code: 'resource-exhausted' }); },
    classify: () => ({ temporary: true, reason: 'quota' }), pause: () => 60000, remaining: () => 60000,
  };
  const first = { type: 'identity', displayName: 'First', avatar: { kind: 'catalog', id: 'knight', version: 'first' } };
  const last = { type: 'identity', displayName: 'آخر اختيار', avatar: { kind: 'catalog', id: 'scholar', version: 'second' } };
  assert.equal((await a.root.commitProfileIntent(first)).deferred, true);
  assert.equal((await a.root.commitProfileIntent(last)).deferred, true);
  assert.equal(db.profile().avatar, undefined);
  assert.deepEqual(a.root.getPendingLootlinguaIdentity('A'), last);
  a.switchTo('B');
  assert.equal(a.root.getPendingLootlinguaIdentity('A'), null);
  const reloaded = client(db, { storage: cached });
  assert.deepEqual(reloaded.root.getPendingLootlinguaIdentity('A'), last);
  assert.equal((await reloaded.root.flushProfileIntents()).saved, true);
  assert.deepEqual(db.profile().avatar, last.avatar);
  assert.equal(db.profile().displayName, last.displayName);
  assert.deepEqual([db.profile().userXP, db.profile().streakFreezes], [90, 3]);
  assert.equal(reloaded.pending.length, 0);
});

const chestRolls = { xpRoll: .999, freezeRoll: 0 };
const trainingChest = (game, eventId) => ({ type: 'treasure-training', day: '2026-11-13', game, score: 3, eventId, ...chestRolls });
const masteryChest = (id, eventId) => ({ type: 'treasure-achievement', awardId: id, eventId, ...chestRolls });

test('extra chest timing, single daily training reward and slot positions are independent of the daily lock', () => {
  const now = Date.now();
  let state = { userXP: 20, dailyLootState: { lockedXP: 30, lastOpenAt: now },
    motivationRewards: { rewards: { 'mastery:10': { kind: 'mastery' } } } };
  const apply = (command, at = now) => {
    const result = applyProfileIntent(state, command, { now: at });
    state = result.profile;
    return result;
  };
  assert.equal(apply({ ...trainingChest('runner', 'short'), score: 2 }).reason, 'training-not-qualified');
  assert.equal(apply(trainingChest('runner', 'run')).applied, true);
  assert.equal(apply(trainingChest('bots', 'fight')).reason, 'training-already-earned');
  assert.equal(apply(masteryChest('mastery:10', 'learn')).applied, true);
  const [training, mastery] = treasureSlots(state);
  assert.equal(training.readyAt, now + 20 * 60000);
  assert.equal(mastery.readyAt, now + 60 * 60000);
  const open = { type: 'treasure-open', chestId: training.id, eventId: 'open-first' };
  assert.equal(apply(open, training.readyAt - 1).reason, 'extra-chest-waiting');
  assert.deepEqual(apply(open, training.readyAt).effects.reward, { xp: 11, freezes: 1 });
  assert.equal(state.dailyLootState.lockedXP, 30);
  assert.equal(state.userXP, 31);
  assert.equal(state.streakFreezes, 1);
  assert.deepEqual(treasureSlots(state), [null, mastery, null, null]);
  assert.equal(apply(open, training.readyAt).reason, 'extra-chest-unavailable');
});

test('two devices racing for the last slot and retrying an open award each reward once', async () => {
  const old = Date.now() - 1000;
  const existing = ['first', 'second', 'third'].map((id, slot) => ({ id, slot, kind: 'mastery', readyAt: old, xp: 20, freezes: 1 }));
  const db = database({ userXP: 80, streakFreezes: 2, dailyLootState: { lockedXP: 40 }, extraChests: existing,
    motivationRewards: { rewards: { 'mastery:10': { kind: 'mastery' } } } });
  const a = client(db), b = client(db);
  const earned = await Promise.all([a.root.commitProfileIntent(trainingChest('runner', 'A')), b.root.commitProfileIntent(trainingChest('bots', 'B'))]);
  assert.equal(earned.filter(result => result.applied).length, 1);
  assert.equal(db.profile().extraChests.length, 4);
  assert.equal((await a.root.commitProfileIntent(masteryChest('mastery:10', 'full'))).reason, 'treasure-full');
  const open = { type: 'treasure-open', chestId: 'first', eventId: 'open-first' };
  db.controls.loseAck = true;
  assert.equal((await a.root.commitProfileIntent(open)).saved, false);
  const retried = await a.root.commitProfileIntent(open);
  assert.deepEqual(clone(retried.reward), { xp: 20, freezes: 1 });
  assert.equal((await b.root.commitProfileIntent({ ...open, eventId: 'other-device' })).applied, false);
  assert.equal(db.profile().userXP, 100);
  assert.equal(db.profile().streakFreezes, 3);
  assert.equal(db.profile().dailyLootState.lockedXP, 40);
  assert.equal((await b.root.commitProfileIntent(masteryChest('mastery:10', 'new-slot'))).applied, true);
  assert.equal(db.profile().extraChests.length, 4);
});

test('guest chest transfer retains an earned chest outside a full vault until a slot is available', async () => {
  const readyAt = Date.now() - 1000;
  const make = id => ({ id, kind: 'training', readyAt, xp: 8, freezes: 0 });
  const db = database({ extraChests: ['a', 'b', 'c', 'd'].map(make) });
  const a = client(db);
  const imported = { type: 'guest-import', eventId: 'guest-vault', profile: { extraChests: [make('guest')], extraChestState: { trainingDay: '2026-11-13' } } };
  await a.root.commitProfileIntent(imported);
  assert.equal(db.profile().extraChests.length, 4);
  assert.equal(db.profile().extraChestState.transferred[0].id, 'guest');
  await a.root.commitProfileIntent({ type: 'treasure-open', chestId: 'b', eventId: 'open-b' });
  assert.equal((await a.root.commitProfileIntent({ type: 'treasure-recover', chestId: 'guest', eventId: 'recover' })).applied, true);
  assert.equal(db.profile().extraChests.find(item => item.id === 'guest').readyAt, readyAt);
  assert.equal(db.profile().extraChestState.transferred.length, 0);
  await a.root.commitProfileIntent(imported);
  assert.equal(db.profile().extraChests.length, 4);
});

test('Loot Bots receipts merge distinct runs across devices and acknowledge a replay once', async () => {
  const db = database({ runnerCoins: 17, runnerBestDistance: 82, userXP: 300 });
  const a = client(db), b = client(db);
  const first = { type: 'bots-run', eventId: 'bots-round-a', run: { coins: 7, best: 410, bosses: 1, seconds: 90 } };
  const second = { type: 'bots-run', eventId: 'bots-round-b', run: { coins: 16, best: 290, bosses: 2, seconds: 180 } };
  db.controls.loseAck = true;
  await a.root.commitProfileIntent(first);
  await Promise.all([a.root.flushProfileIntents(), b.root.commitProfileIntent(second)]);
  await b.root.commitProfileIntent(first);
  assert.deepEqual(db.profile().lootBots, { coins: 23, best: 410, bosses: 2, seconds: 180, audio: {} });
  assert.equal(db.profile().runnerCoins, 17);
  assert.equal(db.profile().runnerBestDistance, 82);
  assert.equal(db.profile().userXP, 300);
});

test('Loot Bots audio switches merge independently and guest transfers retain their receipts', async () => {
  const db = database({ lootBots: { coins: 8, best: 300, bosses: 1, seconds: 92 } });
  const a = client(db), b = client(db);
  const set = (field, enabled, at) => ({ type: 'bots-audio', field, enabled, at, eventId: `${field}-${at}` });
  await Promise.all([a.root.commitProfileIntent(set('effects', false, 30)), b.root.commitProfileIntent(set('speech', false, 20))]);
  await a.root.commitProfileIntent(set('effects', true, 10));
  const guest = { type: 'guest-import', eventId: 'guest-bots', profile: { lootBots: { coins: 4, best: 200, bosses: 2, seconds: 100 } } };
  await b.root.commitProfileIntent(guest);
  await a.root.commitProfileIntent(guest);
  assert.deepEqual(db.profile().lootBots, { coins: 12, best: 300, bosses: 2, seconds: 100,
    audio: { effects: { enabled: false, at: 30 }, speech: { enabled: false, at: 20 } } });
});

test('two devices preserve legitimate wallet deltas through transaction retries', async () => {
  const db = database({ runnerCoins: 5, streakFreezes: 2 });
  const a = client(db), b = client(db);
  const results = await Promise.all([
    a.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: 4, eventId: 'run-A' }),
    b.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: 7, eventId: 'run-B' }),
  ]);
  assert.ok(results.every((result) => result.saved && result.applied));
  assert.equal(db.profile().runnerCoins, 16);
  assert.ok(db.controls.transactions > 2, 'the optimistic harness must exercise conflict retries');
  await b.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: -15, eventId: 'spend-B' });
  await a.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: 3, eventId: 'run-A2' });
  assert.equal(db.profile().runnerCoins, 4);
  const rejected = await a.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: -10, eventId: 'overdraw' });
  assert.equal(rejected.saved, true);
  assert.equal(rejected.applied, false);
  assert.equal(rejected.reason, 'insufficient-balance');
  assert.equal(a.local.runnerCoins, 4);
});

test('lost acknowledgements and another tab replay the same immutable operation without another credit', async () => {
  const db = database({ runnerCoins: 10 });
  const shared = storage();
  const a = client(db, { storage: shared });
  db.controls.loseAck = true;
  const intent = { type: 'wallet-delta', field: 'runnerCoins', amount: 5, eventId: 'same-run' };
  assert.equal((await a.root.commitProfileIntent(intent)).saved, false);
  assert.equal(db.profile().runnerCoins, 15);
  assert.equal(a.pending.length, 1);
  const b = client(db, { storage: shared });
  assert.equal((await b.root.flushProfileIntents()).saved, true);
  assert.equal(db.profile().runnerCoins, 15);
  assert.equal(b.pending.length, 0);
  assert.equal((await a.root.commitProfileIntent(intent)).saved, true);
  assert.equal(db.profile().runnerCoins, 15);
});

test('a new operation queued while an acknowledgement is pending is preserved and hydrated once', async () => {
  const db = database({ runnerCoins: 0 });
  const a = client(db);
  const pause = { started: deferred(), release: deferred() }; db.controls.pause = pause;
  const first = a.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: 2, eventId: 'first' });
  await pause.started.promise;
  const second = a.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: 3, eventId: 'second' });
  pause.release.resolve();
  const results = await Promise.all([first, second]);
  assert.ok(results.every((result) => result.saved && result.applied));
  assert.equal(db.profile().runnerCoins, 5);
  assert.equal(a.local.runnerCoins, 5);
  assert.equal(a.pending.length, 0);
});

test('ABA invalidates a pending transaction without applying A data into the newer session', async () => {
  const db = database({ runnerCoins: 10 });
  const a = client(db);
  const pause = { started: deferred(), release: deferred() }; db.controls.pause = pause;
  const saving = a.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: 5, eventId: 'held' });
  await pause.started.promise;
  a.switchTo('B'); a.switchTo('A');
  pause.release.resolve();
  assert.equal((await saving).saved, false);
  assert.equal(db.profile().runnerCoins, 10);
  assert.equal(a.pending.length, 1);
});

test('the same verified quiz on two devices increments activity, perfect count and protected day only once', async () => {
  const db = database({ dailyStreak: 8, maxStreak: 8, lastActivityDate: '2026-11-03', streakFreezes: 1, freezeSaves: 0 });
  const a = client(db), b = client(db);
  const intent = { type: 'quiz-activity', eventId: 'quiz:verified-session', day: '2026-11-05', answers: 10, perfect: true, advanceAfterFreeze: true };
  await Promise.all([a.root.commitProfileIntent(intent), b.root.commitProfileIntent(intent)]);
  assert.equal(db.profile().dailyStreak, 9);
  assert.equal(db.profile().streakFreezes, 0);
  assert.equal(db.profile().freezeSaves, 1);
  assert.equal(db.profile().activityMap['2026-11-05'], 10);
  assert.equal(db.profile().perfectQuizzes, 1);
  assert.equal(db.profile().dailyQuestState.flags.perfectQuiz, true);
});

test('guest snapshot receipts remain permanent after recovery cleanup and later spending', async () => {
  const db = database({ userXP: 100, runnerCoins: 10, streakFreezes: 0 });
  const a = client(db), b = client(db);
  const personalAt = Date.parse('2026-11-04T12:00:00Z');
  const imported = { type: 'guest-import', eventId: 'guest-snapshot', profile: { userXP: 180, runnerCoins: 5, streakFreezes: 1, lastPersonalTrustedQuizAt: personalAt } };
  assert.equal((await a.root.commitProfileIntent(imported)).saved, true);
  await b.root.commitProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: -7, eventId: 'spent' });
  await b.root.commitProfileIntent({ type: 'learning-day', day: '2026-11-05' });
  await b.root.commitProfileIntent({ type: 'quiz-activity', eventId: 'gate-quiz', day: '2026-11-05', answers: 4 });
  assert.equal(db.profile().lastPersonalTrustedQuizAt, personalAt);
  await b.root.commitProfileIntent({ type: 'quiz-activity', eventId: 'personal-quiz', day: '2026-11-05', answers: 4, personalAt: personalAt + 86400000 });
  await a.root.commitProfileIntent(imported);
  assert.equal(db.profile().runnerCoins, 8);
  assert.equal(db.profile().streakFreezes, 1);
  assert.equal(db.profile().userXP, 180);
  assert.equal(db.profile().lastPersonalTrustedQuizAt, personalAt + 86400000);
});

test('a guest migration with the same learning day retains the confirmed settlement and freeze balance across retries', async () => {
  const day = '2026-11-23';
  const streakState = { timeZone: 'Asia/Amman', settledThrough: '2026-11-24' };
  const db = database({ userXP: 100, dailyStreak: 5, maxStreak: 7, lastActivityDate: day,
    streakState: { timeZone: 'Asia/Amman', settledThrough: day }, streakFreezes: 1, freezeSaves: 0 });
  const guest = {
    userXP: 200, dailyStreak: 5, maxStreak: 8, lastActivityDate: day,
    streakState, streakFreezes: 2, freezeSaves: 1,
  };
  const key = 'lootlingua:guest-profile-migration:v1:user:A';
  const migration = { version: 1, uid: 'A', guestSnapshotId: 'guest-streak-snapshot', profile: guest };
  const a = client(db);
  a.localStorage.setItem(key, JSON.stringify(migration));
  assert.equal(await a.root.commitPendingGuestProfileMigration({ uid: 'A' }), true);
  assert.deepEqual(db.profile().streakState, streakState);
  assert.deepEqual([db.profile().userXP, db.profile().dailyStreak, db.profile().maxStreak,
    db.profile().streakFreezes, db.profile().freezeSaves], [200, 5, 8, 3, 1]);
  assert.deepEqual(a.local.streakState, streakState);
  const reloaded = client(db, { storage: a.localStorage });
  assert.equal(await reloaded.root.commitPendingGuestProfileMigration({ uid: 'A' }), true);
  await reloaded.root.commitProfileIntent({ type: 'streak-check', day: '2026-11-25', eventId: 'after-import' });
  assert.deepEqual([db.profile().dailyStreak, db.profile().streakFreezes, db.profile().freezeSaves], [5, 3, 1]);
  await reloaded.root.commitProfileIntent({ type: 'streak-check', day: '2026-11-26', eventId: 'new-missed-day' });
  assert.deepEqual([db.profile().dailyStreak, db.profile().streakFreezes, db.profile().freezeSaves], [5, 2, 2]);
  a.localStorage.setItem(key, JSON.stringify(migration));
  assert.equal(await a.root.commitPendingGuestProfileMigration({ uid: 'A' }), true);
  assert.deepEqual([db.profile().streakFreezes, db.profile().freezeSaves], [2, 2]);
});

test('guest streak reconciliation keeps newer account progress and accepts legacy guests', () => {
  const saved = { dailyStreak: 0, lastActivityDate: '2026-11-23', maxStreak: 8, streakFreezes: 0,
    streakState: { timeZone: 'Asia/Amman', settledThrough: '2026-11-25' } };
  const { profile: stale } = applyProfileIntent(saved, { type: 'guest-import', profile: {
    dailyStreak: 7, lastActivityDate: saved.lastActivityDate, streakFreezes: 2,
    streakState: { timeZone: 'Asia/Amman', settledThrough: '2026-11-24' },
  } });
  assert.equal(stale.dailyStreak, 0);
  assert.equal(stale.streakFreezes, 2);
  assert.deepEqual(stale.streakState, saved.streakState);
  const { profile: legacy } = applyProfileIntent(saved, { type: 'guest-import', profile: {
    dailyStreak: 1, lastActivityDate: '2026-11-26', streakFreezes: 2, streakState: null,
  } });
  assert.equal(legacy.dailyStreak, 1);
  assert.equal(legacy.streakFreezes, 2);
  assert.deepEqual(legacy.streakState, { timeZone: 'Asia/Amman', settledThrough: '2026-11-26' });
  const { profile: otherZone } = applyProfileIntent(legacy, { type: 'guest-import', profile: {
    dailyStreak: 3, lastActivityDate: '2026-11-27', streakFreezes: 1,
    streakState: { timeZone: 'America/New_York', settledThrough: '2026-11-27' },
  } });
  assert.equal(otherZone.dailyStreak, 3);
  assert.equal(otherZone.streakFreezes, 3);
  assert.deepEqual(otherZone.streakState, { timeZone: 'America/New_York', settledThrough: '2026-11-27' });
});

test('simultaneous chest openings confirm at most one reward and spent freezes do not reappear', async () => {
  const db = database({ streakFreezes: 0, dailyLootState: {} });
  const a = client(db), b = client(db);
  const at = new Date('2026-11-05T12:00:00Z').getTime();
  const results = await Promise.all(['a', 'b'].map((id, index) => [a, b][index].root.commitProfileIntent({ type: 'loot-open', eventId: id, day: '2026-11-05', at, reward: { type: 'freeze', freezes: 1 } })));
  assert.equal(results.filter((result) => result.applied).length, 1);
  assert.equal(db.profile().streakFreezes, 1);
  assert.equal(db.profile().dailyLootState.totalOpens, 1);
  await b.root.commitProfileIntent({ type: 'wallet-delta', field: 'streakFreezes', amount: -1, eventId: 'freeze-spend' });
  await a.root._saveProfileToCloudNow();
  assert.equal(db.profile().streakFreezes, 0);
});

test('old quest dates cannot replace newer claims; removed legacy extra chests cannot be resurrected', async () => {
  const db = database({ dailyQuestDate: '2026-11-05', dailyQuestState: { claimed: { today: true }, flags: {} }, extraChests: [{ id: 'legacy' }] });
  const a = client(db), b = client(db);
  await a.root.commitProfileIntent({ type: 'quest', day: '2026-11-04', state: { claimed: { yesterday: true } } });
  assert.equal(db.profile().dailyQuestDate, '2026-11-05');
  assert.equal(db.profile().dailyQuestState.claimed.today, true);
  await b.root.commitProfileIntent({ type: 'extra-remove', chestId: 'legacy', eventId: 'consume' });
  await a.root.commitProfileIntent({ type: 'extra-add', chests: [{ id: 'legacy' }], eventId: 'stale-copy' });
  assert.deepEqual(db.profile().extraChests, []);
});

test('each protected day spends one freeze even when a later absence breaks the streak', async () => {
  for (const [freezes, expectedBalance, expectedStreak, expectedSaves] of [[3, 1, 9, 2], [2, 0, 9, 2], [1, 0, 1, 1], [0, 0, 1, 0]]) {
    const db = database({ dailyStreak: 8, lastActivityDate: '2026-11-02', streakFreezes: freezes, freezeSaves: 0 });
    const a = client(db), b = client(db);
    await Promise.all([a, b].map(c => c.root.commitProfileIntent({ type: 'quiz-activity', eventId: 'same-session', day: '2026-11-05', answers: 4 })));
    assert.equal(db.profile().streakFreezes, expectedBalance);
    assert.equal(db.profile().dailyStreak, expectedStreak);
    assert.equal(db.profile().freezeSaves, expectedSaves);
    assert.equal(db.profile().activityMap['2026-11-05'], 4);
  }
});

test('account startup settles only ended days, with one charge and one notice across two devices', async () => {
  const at = Date.parse('2026-11-24T21:20:00Z'); // Wednesday in Amman, Tuesday in UTC.
  const notices = [];
  const db = database({ dailyStreak: 7, maxStreak: 7, lastActivityDate: '2026-11-23', streakFreezes: 1,
    streakState: { timeZone: 'Asia/Amman', settledThrough: '2026-11-23' } });
  const a = client(db, { freezeNotice: used => notices.push(used) });
  const b = client(db, { freezeNotice: used => notices.push(used) });
  assert.equal(a.root.checkCloudDailyStreak(at - 86400000), undefined);
  assert.equal(a.pending.length, 0);
  assert.equal(db.controls.transactions, 0);
  a.root.checkCloudDailyStreak(at);
  a.root.checkCloudDailyStreak(at);
  b.root.checkCloudDailyStreak(at);
  assert.equal(a.pending.length, 1);
  await Promise.all([a.root.flushProfileIntents(), b.root.flushProfileIntents()]);
  assert.equal(db.profile().dailyStreak, 7);
  assert.equal(db.profile().lastActivityDate, '2026-11-23');
  assert.equal(db.profile().streakState.settledThrough, '2026-11-24');
  assert.equal(db.profile().streakFreezes, 0);
  assert.deepEqual(notices, [1]);
  const transactions = db.controls.transactions;
  assert.equal(a.root.checkCloudDailyStreak(at), undefined);
  assert.equal(a.pending.length, 0);
  assert.equal(db.controls.transactions, transactions);
  a.root.recordCloudStreakLearningDay(at);
  b.root.queueProfileIntent({ type: 'quiz-activity', day: '2026-11-24', eventId: 'same-learning-date', answers: 4, streakAt: at });
  await Promise.all([a.root.flushProfileIntents(), b.root.flushProfileIntents()]);
  assert.equal(db.profile().dailyStreak, 8);
  assert.equal(db.profile().lastActivityDate, '2026-11-25');
  assert.equal(db.profile().streakFreezes, 0);
  assert.equal(db.profile().freezeSaves, 1);
  assert.equal(a.root.recordCloudStreakLearningDay(at), true);
  assert.equal(a.pending.length, 0);
});

test('a freeze from a new chest cannot protect an earlier unprotected day', async () => {
  const db = database({ dailyStreak: 7, maxStreak: 10, lastActivityDate: '2026-11-23', streakFreezes: 0 });
  const a = client(db);
  await a.root.commitProfileIntent({ type: 'loot-open', eventId: 'late-freeze', day: '2026-11-25',
    at: Date.parse('2026-11-25T12:00:00Z'), reward: { type: 'freeze', freezes: 1 } });
  assert.equal(db.profile().dailyStreak, 0);
  assert.equal(db.profile().maxStreak, 10);
  assert.equal(db.profile().streakFreezes, 1);
});

test('pending unconfirmed credits are not projected as spendable balances or counted twice', async () => {
  const db = database({ runnerCoins: 10, streakFreezes: 1, activityMap: {} });
  const a = client(db);
  a.root.queueProfileIntent({ type: 'wallet-delta', field: 'runnerCoins', amount: 20, eventId: 'pending-run' });
  assert.equal(a.local.runnerCoins, 10);
  a.root.queueProfileIntent({ type: 'quiz-activity', eventId: 'pending-quiz', day: '2026-11-05', answers: 5 });
  assert.deepEqual(a.local.activityMap, {});
  assert.equal((await a.root.flushProfileIntents()).saved, true);
  assert.equal(a.local.runnerCoins, 30);
  assert.equal(a.local.activityMap['2026-11-05'], 5);
});

test('a delayed older acknowledgement cannot revert a newer appearance revision', async () => {
  const db = database({ userXP: 100, theme: 'lootlingua', runnerCoins: 1 });
  const a = client(db), b = client(db);
  await a.root.loadProfileFromCloud({ uid: 'A' });
  const pause = { started: deferred(), release: deferred() }; db.controls.ackPause = pause;
  const old = a.root.commitProfileIntent({ type: 'quest', day: '2026-11-05', state: { flags: { openLoot: true } } });
  await pause.started.promise;
  assert.equal(await b.root.saveProfilePreferencesToCloud({ theme: 'ocean' }), true);
  a.emitProfile();
  assert.equal(a.local.theme, 'ocean');
  pause.release.resolve(); await old;
  assert.equal(a.local.theme, 'ocean');
  assert.equal(a.root.__lootlinguaProfileSnapshot.data.theme, 'ocean');
  assert.equal(db.profile().theme, 'ocean');
});

test('an older profile acknowledgement cannot revive a chest resolved by the actual XP transaction', async () => {
  const db = database({ userXP: 100, dailyLootState: { lockedXP: 20, lockStartedAt: 100, lastOpenAt: 100 } });
  const a = client(db);
  await a.root.loadProfileFromCloud({ uid: 'A' });
  const cloud = await readFile(new URL('../js/cloud.js', import.meta.url), 'utf8');
  vm.runInNewContext(cloud.slice(cloud.indexOf('  window.claimXPEventInCloud ='), cloud.indexOf('  window.listenCustomWorldWordsFromCloud =')), {
    window: a.root, auth: a.root.auth, db, Date, doc: (_db, ...parts) => parts.join('/'), runTransaction: db.runTransaction,
  });
  const pause = { started: deferred(), release: deferred() }; db.controls.ackPause = pause;
  const old = a.root.commitProfileIntent({ type: 'quest', day: '2026-11-05', state: { flags: { openLoot: true } } });
  await pause.started.promise;
  assert.equal((await a.root.claimXPEventInCloud({ amount: 20, reason: 'daily_chest_unlock', eventId: 'daily_chest_unlock:100', baselineXP: 100 })).awarded, true);
  a.emitProfile(); pause.release.resolve(); await old;
  assert.equal(db.profile().dailyLootState.lockedXP, 0);
  assert.equal(a.local.dailyLootState.lockedXP, 0);
  assert.equal(a.root.__lootlinguaProfileSnapshot.data.dailyLootState.lockedXP, 0);
  assert.equal(a.local.userXP, 120);
});

test('storage mutation hooks synchronize set/flag writes but cannot turn a cached balance into credits', async () => {
  const db = database({ userXP: 500, streakFreezes: 0, runnerCoins: 2, addedGameWords: [] });
  const a = client(db); await a.root.loadProfileFromCloud({ uid: 'A' });
  a.root.recordProfileStorageMutation('lootlinguaStreakFreezes', '0', '999');
  a.root.recordProfileStorageMutation('userXP', '500', '999999');
  a.root.recordProfileStorageMutation('addedGameWords', '[]', '["word"]');
  await a.root.flushProfileIntents();
  assert.equal(db.profile().streakFreezes, 0); assert.equal(db.profile().userXP, 500);
  assert.deepEqual(db.profile().addedGameWords, ['word']);
});


test('onboarding checkpoints merge monotonically without affecting rewards', () => {
  let profile = {userXP: 42, runnerCoins: 7};
  const apply = (tour, state) => { profile = applyProfileIntent(profile, {type: 'onboarding', tour, state}).profile; };
  apply('treasure', {status:'completed', completedAt:100, updatedAt:100});
  apply('treasure', {status:'in-progress', step:5, updatedAt:500});
  apply('quiz', {status:'completed', completedAt:200});
  apply('personal-dictionary', {phase:'completed', step:16, completedAt:300});
  apply('personal-dictionary', {phase:'intro', step:0, updatedAt:900});
  assert.equal(profile.onboardingProgress.treasure.status, 'completed');
  assert.equal(profile.onboardingProgress.quiz.status, 'completed');
  assert.equal(profile.onboardingProgress['personal-dictionary'].phase, 'completed');
  assert.equal(profile.userXP, 42); assert.equal(profile.runnerCoins, 7);
  assert.equal(mergeOnboardingProgress('quiz', {status:'in-progress',step:4}, {status:'in-progress',step:1,updatedAt:900}).step, 4);
  const worldGuide = (worldId, phase, updatedAt, extra = {}) => ({ version: 1, worldId, phase, updatedAt, ...extra });
  const old = worldGuide('old-world', 'awaiting-quiz-cta', 300);
  const next = worldGuide('new-world', 'awaiting-first-gate', 400, {
    placementStage: 'result', assessmentId: 'result-a', resultStep: 2,
  });
  assert.equal(mergeOnboardingProgress('public-world-guide', next, old).worldId, 'new-world');
  assert.equal(mergeOnboardingProgress('public-world-guide', old, next).resultStep, 2);
  assert.equal(mergeOnboardingProgress('public-world-guide', worldGuide('new-world', 'completed', 450), old).phase, 'completed');
});

test('account onboarding imports local completion and restores it to another device', async () => {
  const db = database({userXP:42}); const a = client(db);
  const key = 'lootlingua:feature-discovery:v1:user:A';
  a.localStorage.setItem(key, JSON.stringify({version:1,features:{treasure:{status:'completed',completedAt:100,updatedAt:100}}}));
  a.localStorage.setItem('lootlingua:personal-dictionary-onboarding:v1:user:A', JSON.stringify({version:1,phase:'completed',step:16,completedAt:100}));
  const guideKey = 'lootlingua:public-world-guide:v1:user:A';
  a.localStorage.setItem(guideKey, JSON.stringify({version:1,phase:'awaiting-first-gate',worldId:'world-b',placementStage:'result',assessmentId:'result-a',resultStep:2,updatedAt:200}));
  await a.root.loadProfileFromCloud({uid:'A'});
  await a.root.flushProfileIntents();
  assert.equal(db.profile().onboardingProgress.treasure.status, 'completed');
  const b = client(db); await b.root.loadProfileFromCloud({uid:'A'});
  assert.equal(JSON.parse(b.localStorage.getItem(key)).features.treasure.status, 'completed');
  assert.equal(JSON.parse(b.localStorage.getItem('lootlingua:personal-dictionary-onboarding:v1:user:A')).phase, 'completed');
  assert.equal(JSON.parse(b.localStorage.getItem(guideKey)).resultStep, 2);
  b.switchTo('B');
  assert.equal(b.localStorage.getItem('lootlingua:feature-discovery:v1:user:B'), null);
});


test('Firestore map field order cannot create an onboarding echo write',async()=>{
  const progress=mergeOnboardingProgress('treasure',null,{status:'completed',startedAt:100,completedAt:200,updatedAt:200});
  const reordered=Object.fromEntries(Object.entries(progress).sort(([a],[b])=>a.localeCompare(b)));
  const db=database({onboardingProgress:{treasure:reordered}}),a=client(db);
  for(let i=0;i<3;i++){await a.root.loadProfileFromCloud({uid:'A'});await a.root.flushProfileIntents()}
  assert.equal(a.pending.length,0);assert.equal(db.controls.transactions,0);assert.equal(db.controls.commits,0);
});

test('duplicate onboarding requests compact without dropping wallet rewards',async()=>{
  const db=database({runnerCoins:2}),a=client(db);
  for(let i=0;i<100;i++)a.root.queueProfileIntent({type:'onboarding',tour:'treasure',state:{status:i===99?'completed':'in-progress',step:i%5,updatedAt:i+1,completedAt:i===99?100:0}});
  a.root.queueProfileIntent({type:'wallet-delta',field:'runnerCoins',amount:7,eventId:'real-run'});
  await a.root.flushProfileIntents();
  assert.equal(db.profile().onboardingProgress.treasure.status,'completed');assert.equal(db.profile().runnerCoins,9);
  assert.equal(db.controls.commits,1);assert.equal(db.docs.size,3);assert.equal(a.pending.length,0);
});

test('quota-paused appearance requests remain durable and sync the latest choice after recovery',async()=>{
  const db=database({theme:'lootlingua',userXP:300}),a=client(db);let blocked=true;
  a.root.LootLinguaCloudBackoff={remaining:()=>blocked?60000:0,pause:()=>60000,recovered(){},assertAvailable(){if(blocked)throw Object.assign(new Error('quota'),{code:'resource-exhausted',capacityBackoff:true})}};
  assert.equal(await a.root.saveProfilePreferencesToCloud({theme:'ocean'}),false);
  assert.equal(await a.root.saveProfilePreferencesToCloud({theme:'golden'}),false);
  assert.equal(db.controls.transactions,0);assert.ok(a.pending.length>0);
  const b=client(db,{storage:a.localStorage});await b.root.flushProfileIntents();
  assert.equal(db.profile().theme,'golden');assert.equal(db.profile().userXP,300);assert.equal(b.pending.length,0);
});

test('a newer successful appearance cannot later be reverted by an older failed preference',async()=>{
  const db=database({theme:'lootlingua'}),a=client(db);let blocked=true;
  a.root.LootLinguaCloudBackoff={remaining:()=>blocked?60000:0,pause:()=>60000,recovered(){},assertAvailable(){if(blocked)throw Object.assign(new Error('quota'),{code:'resource-exhausted',capacityBackoff:true})}};
  await a.root.saveProfilePreferencesToCloud({theme:'ocean'});blocked=false;
  assert.equal(await a.root.saveProfilePreferencesToCloud({theme:'golden'}),true);await a.root.flushProfileIntents();
  assert.equal(db.profile().theme,'golden');assert.equal(a.pending.length,0);
});

test('guide coverage merges across devices and changes only with deliberate acknowledgement', async () => {
  const db = database({});
  const first = client(db), second = client(db);
  const coverage = topics => ({ version: 1, topics });
  await first.root.commitProfileIntent({ type: 'onboarding', tour: GUIDE_TOUR, state: coverage({ 'gate-review': 'seen', unknown: 'seen' }) });
  await second.root.commitProfileIntent({ type: 'onboarding', tour: GUIDE_TOUR, state: coverage({ 'gate-review': 'dismissed', dictionary: 'dismissed' }) });
  await second.root.commitProfileIntent({ type: 'onboarding', tour: GUIDE_TOUR, state: coverage({ dictionary: 'seen' }) });
  assert.deepEqual(db.profile().onboardingProgress[GUIDE_TOUR].topics, { 'gate-review': 'seen', dictionary: 'seen' });
  assert.equal(JSON.parse(second.localStorage.getItem(guideStorageKey('A'))).topics['gate-review'], 'seen');
  assert.equal(second.localStorage.getItem(guideStorageKey('B')), null);
});

function seedRejection(db, store, operation, reason, result = { applied: false, reason }) {
  const encoded = encodeURIComponent(operation.id);
  const key = 'lootlingua:profile-rejected:v1:A:' + encoded;
  store.setItem(key, JSON.stringify({ version: 1, uid: 'A', createdAt: 1, rejected: reason, ...operation }));
  const receipt = 'users/A/meta/xp_event_profile_sync_v1_' + encoded;
  db.write(receipt, { type: 'profile-sync-v1', operationId: operation.id, result });
  return { key, receipt };
}

test('reopening reconciles previously applied and expected outcomes without replaying them or hiding a true rejection', async () => {
  const db = database({ runnerCoins: 30, runnerBestDistance: 15 });
  const store = storage();
  const statuses = {};
  const diagnostics = [];
  const operations = {
    setSyncSource: (key, read) => { statuses[key] = read; },
    diagnostic: (name, payload) => diagnostics.push({ name, ...payload }),
  };
  const priorCoin = seedRejection(db, store, { id: 'wallet-delta:paid', commands: [
    { type: 'wallet-delta', field: 'runnerCoins', amount: 30 },
  ] }, 'invalid-wallet', { applied: true, reason: '' });
  const training = seedRejection(db, store, { id: 'treasure-training:claimed', commands: [trainingChest('runner', 'claimed')] },
    'training-already-earned');
  const invalid = seedRejection(db, store, { id: 'bots-run:broken', commands: [{ type: 'bots-run', run: { coins: -1 } }] },
    'invalid-bots-run');
  const reopened = client(db, { storage: store, operations });
  const newResult = await reopened.root.commitProfileIntent({ type: 'max', field: 'runnerBestDistance', value: 43, eventId: 'round' });
  assert.equal(newResult.applied, true);
  assert.equal(db.profile().runnerBestDistance, 43);
  assert.equal(db.profile().runnerCoins, 30);
  assert.equal(store.getItem(priorCoin.key), null);
  assert.equal(store.getItem(training.key), null);
  assert.equal(JSON.parse(store.getItem(invalid.key)).recoveryChecked, true);
  assert.equal(statuses.profile('A').rejections[0].reason, 'invalid-bots-run');
  assert.equal(diagnostics.filter(item => item.state === 'reconciled').length, 2);
  const count = db.controls.transactions;
  await client(db, { storage: store, operations }).root.flushProfileIntents();
  assert.equal(db.controls.transactions, count);
});

test('an older chest rejection stays pending until its matching receipt can safely resolve the lock', async () => {
  const lockId = 1763100000000;
  const db = database({ userXP: 100, dailyLootState: { lockedXP: 44, lockStartedAt: lockId } });
  const store = storage();
  const status = {};
  const operations = { setSyncSource: (key, read) => { status[key] = read; } };
  const earlier = seedRejection(db, store, { id: 'old-chest-resolution', commands: [
    { type: 'loot-progress', lockId, resolved: true, at: 1763100009000 },
  ] }, 'xp-not-confirmed');
  const reopened = client(db, { storage: store, operations });
  await reopened.root.flushProfileIntents();
  assert.equal(status.profile('A').rejected, 0);
  assert.equal(status.profile('A').pending, 1);
  assert.equal(db.profile().dailyLootState.lockedXP, 44);
  db.write('users/A/meta/xp_event_daily_chest_unlock:' + lockId, { amount: 44, reason: 'daily_chest_unlock' });
  db.write('users/A/meta/profile', { userXP: 144 }, { merge: true });
  await reopened.root.flushProfileIntents();
  assert.equal(db.profile().dailyLootState.lockedXP, 0);
  assert.equal(db.profile().userXP, 144);
  assert.equal(store.getItem(earlier.key), null);
  assert.equal(db.docs.get(earlier.receipt).result.reason, 'xp-not-confirmed');
  assert.equal(db.docs.get('users/A/meta/xp_event_profile_sync_v1_' + encodeURIComponent('repair:chest-v1:old-chest-resolution')).result.applied, true);
  assert.equal(status.profile('A').pending, 0);
});
