import assert from 'node:assert/strict';
import test from 'node:test';
import { createProfileHarness } from './profile-cloud-harness.mjs';
import { runLogoutSequence } from '../js/logout-flow.js';

test('a signed-out auth transition clears the previous account projection', () => {
  const h = createProfileHarness({ localProfile: { userXP: 4281, displayName: 'Account A', maxStreak: 25 } });
  h.notifyAuth(null);
  assert.equal(Number(h.profile.userXP) || 0, 0);
  assert.equal(h.profile.displayName || '', '');
  assert.equal(Number(h.profile.maxStreak) || 0, 0);
});

test('a logout waiting on a save cannot sign out a newer login', async () => {
  let release;
  const save = new Promise(done => { release = done; });
  const calls = []; let owner = 'A';
  const task = runLogoutSequence({
    isCurrent: () => owner === 'A',
    savePendingProfile: () => save,
    signOut: () => { calls.push('sign-out'); owner = ''; },
    resetProfileState: () => calls.push('reset'), navigateToLanding: () => calls.push('navigate'),
  });
  await Promise.resolve(); owner = 'B'; release(); await task;
  assert.deepEqual(calls, []);
});
import { readFile } from 'node:fs/promises';
import { createProfileSession, PROFILE_DISPLAY_OWNER_KEY } from '../js/profile-session.mjs';
const scriptSource = await readFile(new URL('../js/script.js', import.meta.url), 'utf8');
const snapshotCode = scriptSource.slice(scriptSource.indexOf('function getGuestProgressSnapshot()'), scriptSource.indexOf('function getGuestProgressSummary('));
const retainedKey = 'lootlingua:retained-guest-profile:v1';
function sessionFixture({ marker, dirty = false, guest, profile = { userXP: 4281, maxStreak: 25, displayName: 'Account A' }, current = null } = {}) {
  const disk = new Map(), reset = [], payloadOwners = [];
  if (marker) disk.set(PROFILE_DISPLAY_OWNER_KEY, marker);
  if (guest) disk.set(retainedKey, JSON.stringify(guest));
  disk.set('lootlingua:profile-outbox:v1:A:pending', 'pending A');
  disk.set('lootlingua:profile-preview:v1:A', 'confirmed A');
  disk.set('words_normal_A', 'account A words');
  disk.set('words_normal_guest', 'guest words');
  let state = structuredClone(profile);
  const localStorage = { getItem: k => disk.get(k) || null, setItem: (k,v) => disk.set(k,String(v)) };
  const root = {
    auth: { currentUser: current }, localStorage,
    hasDirtyGuestData: () => dirty,
    getLootlinguaProfilePayload: uid => { payloadOwners.push(uid); return structuredClone(state); },
    resetLootlinguaProfileState(settings) { reset.push(settings); state = { userXP: 0, dailyStreak: 0, maxStreak: 0, displayName: '' }; },
    applyCanonicalLootlinguaProfile: data => { state = { ...state, ...structuredClone(data) }; },
  };
  const read = (k,fallback) => JSON.parse(disk.get(k) || JSON.stringify(fallback));
  root.getGuestProgressSnapshot = new Function('window','loadJSON','LEGACY_GUEST_PROFILE_KEY','hasDirtyGuestData', snapshotCode+'\nreturn getGuestProgressSnapshot;')(root,read,retainedKey,root.hasDirtyGuestData);
  root.LootLinguaProfileSession = createProfileSession(root);
  return { root, disk, localStorage, reset, payloadOwners, session: root.LootLinguaProfileSession, get state() { return state; }, setState: v => { state = structuredClone(v); } };
}

test('pre-upgrade account cache is preserved for recovery but is never projected as guest progress', () => {
  const h = sessionFixture(); h.session.activate(null);
  assert.equal(h.state.userXP,0); assert.equal(h.state.displayName,''); assert.equal(h.state.maxStreak,0);
  assert.equal(h.disk.get(PROFILE_DISPLAY_OWNER_KEY),'guest');
  assert.equal(JSON.parse(h.disk.get('lootlingua:unattributed-profile-cache:v1')).data.userXP,4281);
  for (const k of ['words_normal_A','words_normal_guest','lootlingua:profile-outbox:v1:A:pending','lootlingua:profile-preview:v1:A']) assert.ok(h.disk.has(k));
});

test('external sign-out restores only the independent guest profile including freeze settlement', () => {
  const guest = { userXP: 22, maxStreak: 3, dailyStreak: 2, displayName:'Guest', streakFreezes:2,
    streakState:{timeZone:'Asia/Amman',settledThrough:'2026-11-30'} };
  const h = sessionFixture({marker:'user:A',guest}); h.session.activate(null);
  assert.equal(h.state.userXP,22); assert.equal(h.state.displayName,'Guest'); assert.equal(h.state.maxStreak,3);
  assert.equal(h.state.streakFreezes,2); assert.deepEqual(h.state.streakState,guest.streakState);
  const count=h.reset.length;h.session.activate(null);assert.equal(h.reset.length,count,'logout cleanup cannot erase the restored guest a second time');
});

test('account switch clears A before B data arrives; stale auth callbacks cannot reset B', () => {
  const h = sessionFixture({marker:'user:A',current:{uid:'B'}}); h.session.activate({uid:'B'});
  assert.equal(h.state.userXP,0); assert.equal(h.state.displayName,'');
  h.root.applyCanonicalLootlinguaProfile({userXP:12,displayName:'B',maxStreak:1});
  assert.equal(h.session.activate({uid:'A'}),false);assert.equal(h.state.userXP,12);assert.equal(h.state.displayName,'B');
  assert.equal(h.session.isCurrent('B'),true);assert.equal(h.session.isCurrent('A'),false);
});

test('guest-to-account transition saves the latest genuine guest snapshot for future restoration', () => {
  const h = sessionFixture({marker:'guest',dirty:true,guest:{userXP:10},profile:{userXP:31,displayName:'Guest',streakFreezes:4},current:{uid:'A'}});
  h.session.activate({uid:'A'}); assert.equal(h.state.userXP,0);
  assert.equal(JSON.parse(h.disk.get(retainedKey)).userXP,31);
  assert.ok(h.payloadOwners.includes('guest'),'the guest identity is requested explicitly after SDK auth changes');
  h.root.applyCanonicalLootlinguaProfile({userXP:4281,displayName:'Account A'});
  h.root.auth.currentUser=null;h.session.activate(null);
  assert.equal(h.state.userXP,31);assert.equal(h.state.displayName,'Guest');assert.equal(h.state.streakFreezes,4);
});

test('same-account refresh/link retains its projection and cannot import stale dirty flags into a guest', () => {
  const h = sessionFixture({marker:'user:A',dirty:true,current:{uid:'A'}});h.session.activate({uid:'A',isAnonymous:true});h.session.activate({uid:'A',isAnonymous:false});
  assert.equal(h.reset.length,0);assert.equal(h.state.userXP,4281);assert.deepEqual(h.root.getGuestProgressSnapshot(),{});
});

test('failed preservation never clears the only genuine guest profile', () => {
  const h = sessionFixture({marker:'guest',profile:{userXP:31,displayName:'Guest'},current:{uid:'A'}});
  h.localStorage.setItem=()=>{throw Error('quota')};assert.throws(()=>h.session.activate({uid:'A'}),/quota/);
  assert.equal(h.state.userXP,31);assert.equal(h.reset.length,0);assert.equal(h.disk.get(PROFILE_DISPLAY_OWNER_KEY),'guest');
});

test('another tab changing the projection owner blocks stale account writes immediately', async () => {
  const h = createProfileHarness();
  h.root.LootLinguaProfileSession = { isCurrent: uid => uid === 'B' };
  assert.equal(await h.root._saveProfileToCloudNow(),false);assert.equal(h.reads.length,0);assert.equal(h.writes.length,0);
});

test('a login arriving after sign-out but before cleanup cannot be reset or navigated away', async () => {
  let release;const barrier=new Promise(done=>{release=done});let generation=1,user='A';const calls=[];
  const logout=runLogoutSequence({isCurrent:()=>user==='A'&&generation===1,canCleanup:()=>!user&&generation===2,
    signOut:()=>{user='';generation=2;calls.push('sign-out')},waitForAccountCleanup:()=>barrier,
    clearAccountState:()=>calls.push('clear'),resetProfileState:()=>calls.push('reset'),navigateToLanding:()=>calls.push('navigate')});
  await new Promise(done=>setImmediate(done));user='B';generation=3;release();assert.equal(await logout,false);assert.deepEqual(calls,['sign-out']);
});

test('a later login with the same UID also invalidates the old logout', async () => {
  let release;const saved=new Promise(done=>{release=done});let generation=1;const calls=[];
  const logout=runLogoutSequence({isCurrent:()=>generation===1,savePendingProfile:()=>saved,signOut:()=>calls.push('out')});
  await Promise.resolve();generation=3;release();assert.equal(await logout,false);assert.deepEqual(calls,[]);
});
