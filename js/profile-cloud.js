
// نستورد setDoc و getDoc بشكل منفصل عشان ما يكسر الـ module الأول
import { getApps }  from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
import { getFirestore, doc, getDoc, getDocFromServer, runTransaction, onSnapshot } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
import { getAuth, onAuthStateChanged } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
import { GUIDE_TOUR, guideStorageKey } from './guide-coverage.mjs?v=identity-1';
import { applyProfileIntent, profileOperationId, profileStorageIntents, mergeOnboardingProgress } from './profile-sync-policy.mjs?v=runner-chests-1';
import { needsStreakSettlement, streakCalendar, streakTimeZone } from './daily-streak.mjs?v=streak-days-1';
import './profile-session.mjs?v=auth-owner-1';

// استخدم التطبيق الموجود فقط بدون إعادة تعريف إذا كان معرف مسبقًا
let profileApp  = getApps()[0];
let profileDb   = getFirestore(profileApp);
let profileAuth = getAuth(profileApp);
window.loadLootlinguaAvatar = async function(uid) {
  if (profileAuth.currentUser?.uid !== uid) return null;
  window.LootLinguaCloudBackoff?.assertAvailable();
  const snapshot = await getDocFromServer(doc(profileDb, 'users', uid, 'meta', 'avatar'));
  if (profileAuth.currentUser?.uid !== uid) return null;
  return snapshot.exists() ? snapshot.data() : null;
};

function pendingGuestProfileMigrationKey(user) {
  return window.LootLinguaEntryExperience?.profileMigrationStorageKey({ uid: user?.uid }) ||
    `lootlingua:guest-profile-migration:v1:user:${user?.uid || ''}`;
}

function readPendingGuestProfileMigration(user) {
  if (!user?.uid) return null;
  try {
    const value = JSON.parse(localStorage.getItem(pendingGuestProfileMigrationKey(user)) || 'null');
    const profiles = Array.isArray(value?.profiles)
      ? value.profiles.filter((profile) => profile && typeof profile === 'object' && !Array.isArray(profile))
      : [];
    const fallbackProfile = value?.profile && typeof value.profile === 'object' && !Array.isArray(value.profile)
      ? value.profile
      : null;
    if (
      value?.version !== 1 ||
      value?.uid !== user.uid ||
      (!profiles.length && !fallbackProfile)
    ) return null;
    return {
      ...value,
      profile: fallbackProfile || profiles[profiles.length - 1],
      profiles: profiles.length ? profiles : [fallbackProfile],
    };
  } catch (_) {
    return null;
  }
}

function completePendingGuestProfileMigration(user, saved, hasExplicitTheme) {
  if (saved !== true) return false;
  const pending = readPendingGuestProfileMigration(user);
  if (!pending) return false;
  // Do not consume this recovery record yet: notification migration can still
  // fail after the profile write.  Retaining a verified marker lets retries
  // skip the already-applied guest balance without deleting guest data early.
  const committed = { ...pending, profileCommittedAt: Number(pending.profileCommittedAt) || Date.now(), updatedAt: Date.now() };
  localStorage.setItem(pendingGuestProfileMigrationKey(user), JSON.stringify(committed));
  window.__acceptedGuestProfileMigration = committed;
  if (hasExplicitTheme) {
    sessionStorage.removeItem('lootlingua:guest-theme-explicit:v1');
  }
  return true;
}

window.finalizePendingGuestProfileMigration = function(user) {
  if (!user?.uid) return false;
  localStorage.removeItem(pendingGuestProfileMigrationKey(user));
  if (window.__acceptedGuestProfileMigration?.uid === user.uid) {
    window.__acceptedGuestProfileMigration = null;
  }
  return true;
};

function diagnosticProfileValue(value, seen = new WeakSet()) {
  if (value instanceof Date) return value.toISOString();
  if (value && typeof value.toDate === 'function') return value.toDate().toISOString();
  if (Array.isArray(value)) return value.map((item) => diagnosticProfileValue(item, seen));
  if (!value || typeof value !== 'object') return value;
  if (seen.has(value)) return '[circular]';
  seen.add(value);
  return Object.fromEntries(
    Object.entries(value).map(([key, item]) => [key, diagnosticProfileValue(item, seen)])
  );
}

function persistedProfileValueMatches(actual, expected) {
  if (expected instanceof Date) {
    const actualMillis = typeof actual?.toMillis === 'function'
      ? actual.toMillis()
      : (actual instanceof Date ? actual.getTime() : NaN);
    return actualMillis === expected.getTime();
  }
  if (Array.isArray(expected)) {
    return Array.isArray(actual) && actual.length === expected.length &&
      expected.every((item, index) => persistedProfileValueMatches(actual[index], item));
  }
  if (expected && typeof expected === 'object') {
    return actual && typeof actual === 'object' && !Array.isArray(actual) &&
      Object.keys(expected).every((key) => persistedProfileValueMatches(actual[key], expected[key]));
  }
  return Object.is(actual, expected);
}

function profileVerificationError(snapshot, expectedRevision, expectedValues = {}) {
  const exists = snapshot?.exists?.() === true;
  const actual = exists ? snapshot.data() : null;
  const mismatchedFields = Object.keys(expectedValues).filter((field) =>
    !persistedProfileValueMatches(actual?.[field], expectedValues[field])
  );
  return Object.assign(new Error('Profile write could not be verified against the server'), {
    code: 'profile/write-verification-failed',
    verification: {
      exists,
      fromCache: snapshot?.metadata?.fromCache === true,
      expectedRevision: Number(expectedRevision) || 0,
      actualRevision: Number(actual?._syncRevision) || 0,
      mismatchedFields,
    },
  });
}

function reportProfileSaveFailure(error, referencePath, operation, payload) {
  const diagnostic = {
    path: referencePath,
    operation,
    writeMethod: 'transaction-sync',
    code: String(error?.code || 'profile/save-failed'),
    message: String(error?.message || error || 'Unknown profile save failure'),
    name: String(error?.name || 'Error'),
    payload: diagnosticProfileValue(payload),
    ...(error?.verification ? { verification: diagnosticProfileValue(error.verification) } : {}),
  };
  window.__lootlinguaLastProfileSaveFailure = diagnostic;
  // Preserve the original Firebase error object, including its code and stack.
  if (!error?.capacityBackoff) console.error('saveProfile:', diagnostic, error);
  return diagnostic;
}

let _saveProfileDebounce = null;
let _profileAuthEpoch = 0;
let _profileLoadSequence = 0;
let _activeProfileLoad = null;
const _profilePreferenceSaves = new Map();
const _profileTaskQueues = new Map();
let _profileSnapshotUnsubscribe = null;
let _profileRetryTimer = null;
let _profileReadRetryTimer = null;
let _profileOperationSequence = 0;
let _profileOperationClock = 0;
const _profileLocalBaselines = new Map();
const profilePreviewKey = uid => 'lootlingua:profile-preview:v1:' + encodeURIComponent(uid);

function rememberConfirmedProfile(uid, data) {
  try {
    if (!data) { localStorage.removeItem(profilePreviewKey(uid)); return; }
    const value = JSON.stringify({ data, at: Date.now() });
    if (value.length <= 350000) localStorage.setItem(profilePreviewKey(uid), value);
  } catch (_) {}
}

function readProfilePreview(uid) {
  try {
    const cached = JSON.parse(localStorage.getItem(profilePreviewKey(uid)) || 'null');
    return cached?.data && Date.now() - cached.at < 7 * 86400000 ? cached.data : null;
  } catch (_) { return null; }
}

function scheduleProfileReadRecovery(user, delay = 10000) {
  clearTimeout(_profileReadRetryTimer);
  if (!user?.uid || window.navigator?.onLine === false) return;
  const owner = captureProfileOwner(user);
  if (!owner) return;
  _profileReadRetryTimer = setTimeout(() => {
    if (!isProfileOwnerCurrent(owner) || !window.__lootlinguaProfileSnapshot?.readFailed) return;
    if (window.LootLinguaCloudBackoff?.reason?.()) { scheduleProfileReadRecovery(user); return; }
    void window.loadProfileFromCloud(user, { profileOwner: owner });
  }, Math.max(delay, window.LootLinguaCloudBackoff?.remaining() || 0));
}

function profileOutboxPrefix(uid) { return `lootlingua:profile-outbox:v1:${uid}:`; }
function botsOutboxPrefix(uid) { return `lootlingua:profile-outbox:bots-v1:${uid}:`; }
function treasureOutboxPrefix(uid) { return `lootlingua:profile-outbox:treasure-v1:${uid}:`; }
function runnerTreasureOutboxPrefix(uid) { return `lootlingua:profile-outbox:treasure-v2:${uid}:`; }
function runnerOutboxPrefix(uid) { return `lootlingua:profile-outbox:runner-v1:${uid}:`; }
function streakOutboxPrefix(uid) { return `lootlingua:profile-outbox:streak-v1:${uid}:`; }
function identityOutboxPrefix(uid) { return `lootlingua:profile-outbox:identity-v1:${uid}:`; }
function rejectedProfilePrefix(uid) { return `lootlingua:profile-rejected:v1:${uid}:`; }
function profileOutboxPrefixes(uid) {
  return [profileOutboxPrefix(uid), botsOutboxPrefix(uid), treasureOutboxPrefix(uid), runnerTreasureOutboxPrefix(uid), runnerOutboxPrefix(uid), streakOutboxPrefix(uid), identityOutboxPrefix(uid)];
}
function profileReceiptId(id) {
  const encoded = encodeURIComponent(id);
  if (encoded.length > 1200) throw new Error('Profile operation identifier is too long');
  return `xp_event_profile_sync_v1_${encoded}`;
}
function readProfileOutbox(uid, includeRejected = false) {
  const prefixes = profileOutboxPrefixes(uid);
  if (includeRejected) prefixes.push(rejectedProfilePrefix(uid));
  const operations = [];
  for (let index = 0; index < localStorage.length; index++) {
    const key = localStorage.key(index);
    if (!key || !prefixes.some(prefix => key.startsWith(prefix))) continue;
    try {
      const operation = JSON.parse(localStorage.getItem(key));
      if (operation?.version === 1 && operation.uid === uid && operation.id && Array.isArray(operation.commands) &&
          (includeRejected || !operation.rejected)) operations.push({ ...operation, key });
    } catch (_) {}
  }
  return operations.sort((a, b) => a.createdAt - b.createdAt || a.id.localeCompare(b.id));
}
function expectedProfileOutcome(commands, reason) {
  const type = commands.length === 1 && commands[0].type;
  return (type === 'treasure-runner' && ['runner-chest-already-earned', 'runner-chest-daily-limit', 'extra-chest-unavailable', 'treasure-full'].includes(reason)) ||
    (type === 'treasure-training' && ['training-already-earned', 'training-not-qualified', 'treasure-full'].includes(reason)) ||
    (type === 'treasure-achievement' && ['achievement-already-claimed', 'treasure-full'].includes(reason)) ||
    (['treasure-open', 'treasure-recover'].includes(type) && ['extra-chest-unavailable', 'extra-chest-waiting', 'treasure-full'].includes(reason)) ||
    (type === 'loot-open' && reason === 'chest-cooldown');
}

// Reuse the durable profile queue when a raw server snapshot reaches the avatar UI.
// A queued newer choice must remain visible until that same queue is confirmed.
window.getPendingLootlinguaIdentity = uid => {
  if (profileAuth.currentUser?.uid !== uid) return null;
  return readProfileOutbox(uid).flatMap(operation => operation.commands)
    .filter(command => command.type === 'identity').at(-1) || null;
};

function recoverableProfileRejection(operation) {
  if (operation.recoveryChecked || !operation.rejected) return false;
  return expectedProfileOutcome(operation.commands, operation.rejected) || canRepairLootProgress(operation);
}

function canRepairLootProgress(operation) {
  const command = operation.commands[0];
  return operation.rejected === 'xp-not-confirmed' && operation.commands.length === 1 && command?.type === 'loot-progress' &&
    command.resolved === true && Number.isSafeInteger(command.lockId) && command.lockId > 0;
}

function readProfileWork(uid) {
  return readProfileOutbox(uid, true).filter(operation => !operation.rejected || !operation.recoveryChecked || recoverableProfileRejection(operation));
}

window.LootLinguaOperations?.setSyncSource?.('profile', uid => {
  const items = readProfileOutbox(uid, true);
  const rejected = items.filter(item => item.rejected && !recoverableProfileRejection(item));
  return { pending: items.length - rejected.length, rejected: rejected.length,
    rejections: rejected.map(item => ({ scope: 'profile', type: item.commands[0]?.type, reason: item.rejected })) };
});
function enqueueProfileTask(owner, task) {
  const key = JSON.stringify([owner?.uid, owner?.generation, owner?.epoch]);
  const previous = _profileTaskQueues.get(key) || Promise.resolve();
  const running = previous.catch(() => {}).then(() => {
    if (!isProfileOwnerCurrent(owner)) return { saved: false, reason: 'auth/identity-changed' };
    return task();
  });
  _profileTaskQueues.set(key, running);
  running.finally(() => { if (_profileTaskQueues.get(key) === running) _profileTaskQueues.delete(key); }).catch(() => {});
  return running;
}
function syncOnboardingProgress(data, owner) {
  const discoveryKey = `lootlingua:feature-discovery:v1:user:${owner.uid}`;
  const personalKey = `lootlingua:personal-dictionary-onboarding:v1:user:${owner.uid}`;
  const worldGuideKey = `lootlingua:public-world-guide:v1:user:${owner.uid}`;
  const read = key => { try { return JSON.parse(localStorage.getItem(key) || 'null'); } catch (_) { return null; } };
  const discovery = read(discoveryKey) || { version: 1, features: {} };
  const features = { ...(discovery.features || {}) };
  let changed = false;
  for (const tour of ['treasure', 'quiz', 'starred', 'custom-worlds', 'personal-dictionary', 'public-world-guide', GUIDE_TOUR]) {
    const separateKey = tour === 'personal-dictionary' ? personalKey : tour === 'public-world-guide' ? worldGuideKey : tour === GUIDE_TOUR ? guideStorageKey(owner.uid) : '';
    const local = separateKey ? read(separateKey) : features[tour];
    const remote = data.onboardingProgress?.[tour];
    const merged = mergeOnboardingProgress(tour, remote, local);
    if (!merged) continue;
    if (JSON.stringify(mergeOnboardingProgress(tour, local, null)) !== JSON.stringify(merged)) {
      changed = true;
      if (separateKey) localStorage.setItem(separateKey, JSON.stringify(merged));
      else features[tour] = merged;
    }
    // Firestore maps can return fields in a different order. Compare the
    // normalized values, never the serialization order of a server map.
    if (JSON.stringify(mergeOnboardingProgress(tour, remote, null)) !== JSON.stringify(merged)) {
      // Hydration suppresses intents. Import the account's local checkpoints
      // after hydration, guarded against sign-out/account switching.
      queueMicrotask(() => {
        if (isProfileOwnerCurrent(owner)) window.queueProfileIntent?.({ type: 'onboarding', tour, state: merged });
      });
    }
  }
  if (changed) {
    localStorage.setItem(discoveryKey, JSON.stringify({ version: 1, features }));
    window.dispatchEvent(new CustomEvent('lootlingua:onboarding-cloud-change', { detail: { uid: owner.uid } }));
  }
}
function applyCanonicalProfile(data, owner) {
  if (!isProfileOwnerCurrent(owner)) return;
  const known = window.__lootlinguaProfileSnapshot;
  if (known?.uid === owner.uid && Number(known.data?._syncRevision || 0) > Number(data?._syncRevision || 0)) data = known.data;
  let projected = data || {};
  const verifiedUnlocks = known?.uid === owner.uid && !known.readFailed && Array.isArray(data?.runnerUnlocks)
    ? new Set(data.runnerUnlocks) : new Set();
  for (const operation of readProfileOutbox(owner.uid, true)) {
    if (operation.rejected) {
      const command = operation.commands[0];
      if (operation.rejected === 'insufficient-balance' && operation.commands.length === 1 &&
          command?.type === 'runner-purchase' && verifiedUnlocks.has(command.item)) {
        try {
          localStorage.removeItem(operation.key);
          window.LootLinguaOperations?.syncNotify?.();
        } catch (_) { window.LootLinguaOperations?.syncStorageFailure?.(owner.uid, 'profile', true); }
      }
      continue;
    }
    // Only idempotent presentation/set projections are safe before a receipt.
    // A lost acknowledgement may already be present in this snapshot; replaying
    // an additive counter or wallet locally would display it twice.
    for (const command of operation.commands) {
      if (['identity', 'max', 'titles', 'union', 'appearance', 'quest', 'exposure', 'loot-progress', 'onboarding', 'bots-audio'].includes(command.type)) {
        projected = applyProfileIntent(projected, command).profile;
      }
    }
  }
  const wasHydrating = window.__profileHydrating === true;
  window.__profileHydrating = true;
  try {
    if (typeof window.applyCanonicalLootlinguaProfile === 'function') window.applyCanonicalLootlinguaProfile(projected);
    else window.mergeLootlinguaProfileFromCloud?.(projected, { canonical: true });
    window.LootLinguaIdentity?.accept(projected, owner.uid);
    syncOnboardingProgress(projected, owner);
    window.LootLinguaGateRunner?.acceptProfile?.(projected, owner.uid);
    window.LootLinguaBots?.acceptProfile?.(projected, owner.uid);
    _profileLocalBaselines.set(owner.uid, window.getLootlinguaProfilePayload?.() || projected);
    try { window.LootLinguaMotivation?.acceptProfile?.(data, owner.uid); }
    catch (error) { console.warn('[Motivation] Profile presentation deferred.', error); }
    window.LootLinguaTreasure?.refresh?.();
  } finally { window.__profileHydrating = wasHydrating; }
}
function scheduleProfileFlush() {
  clearTimeout(_profileRetryTimer);
  _profileRetryTimer = setTimeout(() => { window.flushProfileIntents?.(); }, Math.max(450, window.LootLinguaCloudBackoff?.remaining() || 0));
}
window.addEventListener?.('lootlingua:cloud-capacity-change', scheduleProfileFlush);
window.addEventListener?.('lootlingua:chest-xp-confirmed', scheduleProfileFlush);

function compactPresentationIntents(owner) {
  const groups = new Map();
  for (const operation of readProfileOutbox(owner.uid)) {
    if (operation.commands.length !== 1) continue;
    const command = operation.commands[0];
    if (!['onboarding', 'appearance'].includes(command.type)) continue;
    if (command.type === 'appearance' && Object.keys(command.patch || {}).some(field => !['theme', 'oasisMode', 'themeIntroSeen'].includes(field))) continue;
    const key = command.type === 'appearance' ? 'appearance' : `onboarding:${command.tour}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(operation);
  }
  for (const operations of groups.values()) {
    if (operations.length < 2) continue;
    let merged = {};
    for (const operation of operations) merged = applyProfileIntent(merged, operation.commands[0]).profile;
    const last = operations.at(-1), command = last.commands[0];
    const combined = command.type === 'onboarding'
      ? { type: 'onboarding', tour: command.tour, state: merged.onboardingProgress?.[command.tour] }
      : { type: 'appearance', patch: Object.fromEntries(['theme', 'oasisMode', 'themeIntroSeen'].filter(field => Object.hasOwn(merged, field)).map(field => [field, merged[field]])) };
    // Persist the replacement before removing duplicates. Only idempotent
    // presentation intents are compacted; wallet/XP receipts stay untouched.
    const id = `presentation-compact:${Date.now()}-${++_profileOperationSequence}-${Math.random().toString(36).slice(2)}`;
    if (queueProfileCommands([combined], { id, project: false })) for (const operation of operations) localStorage.removeItem(operation.key);
  }
}
function queueProfileCommands(commands, options = {}) {
  const owner = captureProfileOwner();
  if (!owner || window.__profileHydrating || !commands.length) return null;
  const id = options.id || (commands.length === 1 ? profileOperationId(commands[0]) : null) ||
    window.crypto?.randomUUID?.() || `${Date.now()}-${++_profileOperationSequence}-${Math.random().toString(36).slice(2)}`;
  profileReceiptId(id);
  // Older open tabs can still flush the ordinary outbox. Keep new commands
  // out of their queue so they cannot receipt a game command as unsupported.
  const hasRunnerPurchase = commands.some(command => command.type === 'runner-purchase' ||
    command.type === 'guest-import' && command.profile?.runnerUnlocks?.length);
  const prefix = commands.some(command => command.type === 'treasure-runner' || command.type === 'treasure-open' && String(command.chestId).startsWith('runner:'))
    ? runnerTreasureOutboxPrefix(owner.uid)
    : commands.some(command => command.type === 'identity' || command.type === 'guest-import' && command.profile?.avatar)
    ? identityOutboxPrefix(owner.uid)
    : commands.some(command => command.type === 'streak-check' || command.streakAt)
    ? streakOutboxPrefix(owner.uid)
    : hasRunnerPurchase ? runnerOutboxPrefix(owner.uid)
    : commands.every(command => command.type.startsWith('treasure-') || command.type === 'guest-import' && command.profile?.extraChestState)
    ? treasureOutboxPrefix(owner.uid)
    : commands.every(command => command.type.startsWith('bots-')) ? botsOutboxPrefix(owner.uid) : profileOutboxPrefix(owner.uid);
  const key = `${prefix}${encodeURIComponent(id)}`;
  if (localStorage.getItem(rejectedProfilePrefix(owner.uid) + encodeURIComponent(id))) return id;
  if (localStorage.getItem(key) && options.skipQueued) return id;
  if (!localStorage.getItem(key)) {
    _profileOperationClock = Math.max(Date.now(), _profileOperationClock + 1);
    try {
      localStorage.setItem(key, JSON.stringify({ version: 1, uid: owner.uid, id, commands, createdAt: _profileOperationClock }));
      window.LootLinguaOperations?.syncStorageFailure?.(owner.uid, 'profile', false);
    } catch (error) {
      window.LootLinguaOperations?.syncStorageFailure?.(owner.uid, 'profile', true);
      throw error;
    }
  }
  if (options.project !== false && window.__lootlinguaProfileSnapshot?.uid === owner.uid) {
    applyCanonicalProfile(window.__lootlinguaProfileSnapshot.data, owner);
  }
  scheduleProfileFlush();
  return id;
}
window.queueProfileIntent = function(intent) {
  if (!intent || typeof intent !== 'object' || !intent.type) return null;
  return queueProfileCommands([JSON.parse(JSON.stringify(intent))]);
};
function currentStreakProfile() {
  const owner = captureProfileOwner();
  const snapshot = window.__lootlinguaProfileSnapshot;
  return owner && snapshot?.uid === owner.uid && !snapshot.readFailed ? snapshot.data : null;
}

window.checkCloudDailyStreak = function(at = Date.now()) {
  const profile = currentStreakProfile();
  if (!profile) return;
  const timeZone = streakTimeZone(profile);
  const { today } = streakCalendar(at, timeZone);
  if (!needsStreakSettlement(profile, today)) return;
  return queueProfileCommands([{ type: 'streak-check', day: today, streakAt: at, streakTimeZone: timeZone }], { project: false, skipQueued: true });
};

window.recordCloudStreakLearningDay = function(at = Date.now()) {
  const profile = currentStreakProfile();
  const timeZone = streakTimeZone(profile);
  const { today } = streakCalendar(at, timeZone);
  if (profile?.lastActivityDate >= today) return true;
  return queueProfileCommands([{ type: 'learning-day', day: today, streakAt: at, streakTimeZone: timeZone }], { project: false, skipQueued: true });
};

window.recordProfileStorageMutation = function(key, before, after) {
  if (window.__profileHydrating || !profileAuth.currentUser || !_profileLocalBaselines.has(profileAuth.currentUser.uid)) return;
  const commands = profileStorageIntents(key, before, after);
  if (commands.length) queueProfileCommands(commands, { project: false });
};

async function transactProfileOutbox(owner, options = {}) {
  const current = () => isProfileOwnerCurrent(owner) &&
    (!options.profileLoadOwner || isProfileOperationCurrent(owner, options.profileLoadOwner));
  const reference = doc(profileDb, 'users', owner.uid, 'meta', 'profile');
  const results = {};
  let persistedData = null;
  let streakFreezesUsed = 0;
  let rejectedRunnerChest = false;
  const deferred = new Set();
  while (current()) {
    const operations = readProfileWork(owner.uid).filter(operation => !deferred.has(operation.key)).slice(0, 20);
    if (!operations.length) break;
    const receiptRefs = operations.map((operation) => doc(profileDb, 'users', owner.uid, 'meta', profileReceiptId(operation.id)));
    const repairs = operations.filter(operation => canRepairLootProgress({
      ...operation, rejected: operation.rejected || 'xp-not-confirmed',
    }));
    const repairRefs = repairs.map(operation => doc(profileDb, 'users', owner.uid, 'meta', profileReceiptId('repair:chest-v1:' + operation.id)));
    const consumedIds = [...new Set(operations.flatMap((operation) => operation.commands.flatMap((command) =>
      command.type === 'extra-add' ? (command.chests || []).map((chest) => String(chest.id)) :
        command.type === 'treasure-runner' ? [`runner:${command.runId}:${command.pickupIndex}`] :
        ['extra-remove', 'treasure-open', 'treasure-recover'].includes(command.type) ? [String(command.chestId)] :
        command.type === 'guest-import' ? [...(command.profile?.extraChests || []), ...(command.profile?.extraChestState?.transferred || [])]
          .map(chest => String(chest.id)) : [])))];
    const consumedRefs = consumedIds.map((id) => doc(profileDb, 'users', owner.uid, 'meta', profileReceiptId(`extra-consumed:${id}`)));
    const unlockIds = [...new Set(operations.flatMap((operation) => operation.commands
      .filter((command) => command.type === 'loot-progress' && command.resolved)
      .map((command) => String(command.lockId))))];
    const unlockRefs = unlockIds.map((id) => doc(profileDb, 'users', owner.uid, 'meta', `xp_event_daily_chest_unlock:${id}`));
    const result = await runTransaction(profileDb, async (transaction) => {
      const [profileSnapshot, receipts, consumedRows, unlockRows, repairRows] = await Promise.all([
        transaction.get(reference), Promise.all(receiptRefs.map(ref => transaction.get(ref))),
        Promise.all(consumedRefs.map(ref => transaction.get(ref))), Promise.all(unlockRefs.map(ref => transaction.get(ref))),
        Promise.all(repairRefs.map(ref => transaction.get(ref))),
      ]);
      if (!current()) throw Object.assign(new Error('Authenticated user changed during profile synchronization'), { code: 'auth/identity-changed' });
      const original = profileSnapshot.exists() ? profileSnapshot.data() : {};
      let profile = original;
      const outcomes = {};
      let committedFreezes = 0;
      const consumed = new Set(consumedIds.filter((_id, index) => consumedRows[index].exists()));
      const unlocked = new Map(unlockIds.map((id, index) => [id, unlockRows[index].data()]));
      const newConsumed = new Set();
      let identityPhoto;
      for (const [index, operation] of operations.entries()) {
        const receipt = receipts[index].data();
        const repairIndex = repairs.indexOf(operation);
        const repair = repairIndex >= 0 && repairRows[repairIndex].data();
        const validReceipt = receipt?.type === 'profile-sync-v1' && receipt.operationId === operation.id;
        if (validReceipt && receipt.result?.reason === 'xp-not-confirmed' &&
            repair?.type === 'profile-sync-v1' && repair.operationId === 'repair:chest-v1:' + operation.id) {
          outcomes[operation.id] = repair.result;
          continue;
        }
        if (receipts[index].exists() && !validReceipt) {
          outcomes[operation.id] = { applied: false, reason: 'profile/receipt-conflict' };
          continue;
        }
        const needsRepair = validReceipt && receipt.result?.reason === 'xp-not-confirmed' && canRepairLootProgress({
          ...operation, rejected: 'xp-not-confirmed',
        });
        if (validReceipt && !needsRepair) {
          outcomes[operation.id] = receipt.result || { applied: false, reason: 'profile/receipt-conflict' };
          continue;
        }
        if (operation.rejected && !needsRepair) {
          outcomes[operation.id] = { applied: false, reason: operation.rejected, recoveryChecked: true };
          continue;
        }
        if (needsRepair && repairIndex < 0) {
          outcomes[operation.id] = { applied: false, reason: 'xp-not-confirmed' };
          continue;
        }
        const before = profile;
        let applied = false, reason = '', reward;
        let freezes = 0;
        const consumedHere = new Set();
        let operationPhoto;
        for (const command of operation.commands) {
          const event = unlocked.get(String(command.lockId));
          const lockedXP = Number(profile.dailyLootState?.lockedXP) || 0;
          const confirmedXP = event?.reason === 'daily_chest_unlock' && Number.isSafeInteger(event.amount) &&
            event.amount > 0 && (!lockedXP || lockedXP === event.amount);
          const next = applyProfileIntent(profile, command, { consumedExtraIds: new Set([...consumed, ...consumedHere]), confirmedXP });
          if (next.reason) { reason = next.reason; profile = before; break; }
          profile = next.profile;
          applied ||= next.applied;
          if (next.effects.reward) reward = next.effects.reward;
          freezes += next.effects.streakFreezesUsed || 0;
          if (next.effects.consumedExtraId) consumedHere.add(next.effects.consumedExtraId);
          if (Object.hasOwn(next.effects, 'identityPhoto')) operationPhoto = next.effects.identityPhoto;
        }
        if (reason === 'xp-not-confirmed') {
          outcomes[operation.id] = { applied: false, reason, deferred: true };
          continue;
        }
        const result = { applied: !reason && applied, reason, ...(!reason && reward ? { reward } : {}) };
        outcomes[operation.id] = result;
        if (!reason && applied) {
          if (operationPhoto !== undefined) identityPhoto = operationPhoto;
          committedFreezes += freezes;
          for (const id of consumedHere) { consumed.add(id); newConsumed.add(id); }
        }
        const receiptId = needsRepair ? 'repair:chest-v1:' + operation.id : operation.id;
        transaction.set(needsRepair ? repairRefs[repairIndex] : receiptRefs[index], {
          type: 'profile-sync-v1', operationId: receiptId, result, createdAt: new Date(),
        });
      }
      // A monotonic revision lets hydration discard an older transaction's
      // acknowledgement after a newer snapshot has already been observed.
      if (JSON.stringify(profile) !== JSON.stringify(original) || !profileSnapshot.exists()) {
        profile = { ...profile, updatedAt: new Date(), _syncRevision: (Number(original._syncRevision) || 0) + 1 };
        transaction.set(reference, profile, { merge: true });
      }
      if (identityPhoto !== undefined) {
        const avatarRef = doc(profileDb, 'users', owner.uid, 'meta', 'avatar');
        if (identityPhoto) transaction.set(avatarRef, identityPhoto);
        else if (original.avatar?.kind === 'upload') transaction.delete(avatarRef);
      }
      for (const id of newConsumed) transaction.set(doc(profileDb, 'users', owner.uid, 'meta', profileReceiptId(`extra-consumed:${id}`)), { type: 'profile-extra-consumed-v1', createdAt: new Date() });
      return { profile, outcomes, committedFreezes };
    });
    if (!current()) return { saved: false, reason: 'auth/identity-changed' };
    if (options.verify === true) {
      const verification = await getDocFromServer(reference);
      if (!current()) return { saved: false, reason: 'auth/identity-changed' };
      const verifiedProfile = verification.exists() ? verification.data() : null;
      if (!verification.exists() ||
          Number(verifiedProfile?._syncRevision || 0) < Number(result.profile?._syncRevision || 0)) {
        throw profileVerificationError(verification, result.profile?._syncRevision);
      }
      result.profile = verifiedProfile;
    }
    persistedData = result.profile;
    streakFreezesUsed += result.committedFreezes;
    Object.assign(results, result.outcomes);
    for (const operation of operations) {
      const outcome = result.outcomes[operation.id];
      const failure = outcome?.reason;
      if (failure === 'treasure-full' && operation.commands.some(command => command.type === 'treasure-runner')) rejectedRunnerChest = true;
      if (outcome?.deferred) { deferred.add(operation.key); continue; }
      if ((failure && !expectedProfileOutcome(operation.commands, failure)) || outcome?.recoveryChecked) {
        const { key, ...stored } = operation;
        const rejectedKey = rejectedProfilePrefix(owner.uid) + encodeURIComponent(operation.id);
        if (window.LootLinguaOperations) {
          localStorage.setItem(rejectedKey, JSON.stringify({ ...stored, rejected: failure, recoveryChecked: true }));
          window.LootLinguaOperations.diagnostic?.('sync-profile-outcome', {
            type: operation.commands[0]?.type, reason: failure, state: 'rejected',
          });
        }
        if (key !== rejectedKey || !window.LootLinguaOperations) localStorage.removeItem(key);
      } else {
        localStorage.removeItem(operation.key);
        if (operation.rejected) window.LootLinguaOperations?.diagnostic?.('sync-profile-outcome', {
          type: operation.commands[0]?.type, reason: operation.rejected, state: 'reconciled',
        });
      }
    }
    const known = window.__lootlinguaProfileSnapshot;
    if (known?.uid !== owner.uid || Number(known.data?._syncRevision || 0) <= Number(persistedData?._syncRevision || 0)) {
      window.__lootlinguaProfileSnapshot = { uid: owner.uid, exists: true, data: persistedData, readFailed: false };
    }
  }
  if (current() && rejectedRunnerChest) window.dispatchEvent(new CustomEvent('lootlingua:runner-chest-full', { detail:{ uid:owner.uid } }));
  return { saved: current(), profile: persistedData, results, streakFreezesUsed };
}
window.flushProfileIntents = function(options = {}) {
  const owner = options.profileOwner || captureProfileOwner();
  if (!isProfileOwnerCurrent(owner)) return Promise.resolve({ saved: false, reason: 'auth/identity-changed' });
  const work = async () => {
    if (!readProfileWork(owner.uid).length) {
      window.LootLinguaOperations?.syncActivity?.(owner.uid, 'profile', {});
      return { saved: true, profile: null, results: {} };
    }
    const operations = window.LootLinguaOperations;
    let reason, rejected;
    operations?.syncActivity?.(owner.uid, 'profile', { active: true });
    try {
      compactPresentationIntents(owner);
      window.LootLinguaCloudBackoff?.assertAvailable();
      const outcome = await transactProfileOutbox(owner, options);
      if (outcome.saved && outcome.profile) {
        applyCanonicalProfile(outcome.profile, owner);
        rememberConfirmedProfile(owner.uid, outcome.profile);
        if (outcome.streakFreezesUsed) window.announceDailyStreakFreeze?.(outcome.streakFreezesUsed);
      }
      if (outcome.saved && outcome.profile) { window.LootLinguaCloudBackoff?.recovered(); }
      return outcome;
    } catch (error) {
      if (isProfileOwnerCurrent(owner)) {
        const failure = window.LootLinguaCloudBackoff?.classify(error);
        if (!failure?.temporary) reportProfileSaveFailure(error, 'users/{owner}/meta/profile', 'transaction-sync', {});
        reason = failure?.reason;
        if (failure?.temporary === false) rejected = failure.reason;
        clearTimeout(_profileRetryTimer);
        const quotaDelay = window.LootLinguaCloudBackoff?.pause(error) || (error?.code === 'resource-exhausted' ? 60000 : 0);
        if (failure?.temporary !== false && reason !== 'offline') {
          const retry = reason !== 'contention' || options.contentionRetried !== true;
          if (retry) _profileRetryTimer = setTimeout(() => window.flushProfileIntents?.({ contentionRetried: true }),
            Math.max(reason === 'contention' ? 12000 : 5000, quotaDelay));
        }
      }
      return { saved: false, deferred: Boolean(reason && !rejected), reason: error?.code || 'profile/sync-failed' };
    } finally { operations?.syncActivity?.(owner.uid, 'profile', { reason, failure: rejected }); }
  };
  const locked = () => window.navigator?.locks
    ? window.navigator.locks.request('lootlingua:profile-flush:' + owner.uid, () => isProfileOwnerCurrent(owner) ? work() : { saved: false, reason: 'auth/identity-changed' })
    : work();
  return options.insideProfileTask ? locked() : enqueueProfileTask(owner, locked);
};
window.commitProfileIntent = async function(intent) {
  const owner = captureProfileOwner();
  const id = queueProfileCommands([JSON.parse(JSON.stringify(intent))], { project: false });
  if (!id || !isProfileOwnerCurrent(owner)) return { saved: false, applied: false, reason: 'auth/identity-changed' };
  const outcome = await window.flushProfileIntents({ profileOwner: owner });
  if (!outcome.saved || !isProfileOwnerCurrent(owner)) return { ...outcome, applied: false, operationId: id };
  let result = outcome.results?.[id];
  if (!result) {
    const receipt = await getDoc(doc(profileDb, 'users', owner.uid, 'meta', profileReceiptId(id)));
    if (!isProfileOwnerCurrent(owner)) return { saved: false, applied: false, reason: 'auth/identity-changed' };
    result = receipt.exists() ? receipt.data().result : { applied: false, reason: 'profile/receipt-missing' };
  }
  return { ...outcome, ...result, operationId: id };
};
window.hasPendingProfileIntent = function(type) {
  const uid = profileAuth.currentUser?.uid;
  return Boolean(uid && readProfileOutbox(uid).some(item => item.commands.some(command => command.type === type)));
};
// Read the existing durable outbox; this does not read Firebase or grant a reward.
// Only admissions are projected, so an unconfirmed open never frees a slot.
window.projectPendingTreasure = function(data) {
  const uid = profileAuth.currentUser?.uid;
  if (!uid || window.__lootlinguaProfileSnapshot?.uid !== uid) return data;
  let projected = data;
  for (const operation of readProfileOutbox(uid)) for (const command of operation.commands) {
    if (!['treasure-runner','treasure-training','treasure-achievement','treasure-recover'].includes(command.type)) continue;
    const before = new Set((projected?.extraChests || []).map(chest => chest.id));
    const next = applyProfileIntent(projected, command, { now: operation.createdAt });
    if (next.reason) continue;
    projected = next.profile;
    projected.extraChests = (projected.extraChests || []).map(chest => before.has(chest.id) ? chest : { ...chest, pending: true });
  }
  return projected;
};
window.addEventListener?.('online', () => {
  window.flushProfileIntents?.();
  if (window.__lootlinguaProfileSnapshot?.readFailed) scheduleProfileReadRecovery(profileAuth.currentUser, 150);
});
window.addEventListener?.('storage', (event) => {
  const uid = profileAuth.currentUser?.uid || '';
  if (uid && event.key?.startsWith(rejectedProfilePrefix(uid))) window.LootLinguaOperations?.syncNotify?.();
  if (uid && event.key?.startsWith('lootlingua:profile-outbox:') &&
      profileOutboxPrefixes(uid).some(prefix => event.key.startsWith(prefix))) {
    window.LootLinguaOperations?.syncNotify?.();
    scheduleProfileFlush();
  }
});

function captureProfileOwner(user = profileAuth.currentUser) {
  if (!user?.uid || profileAuth.currentUser?.uid !== user.uid) return null;
  if (window.LootLinguaProfileSession && !window.LootLinguaProfileSession.isCurrent(user.uid)) return null;
  return {
    uid: user.uid,
    generation: Number(window.__lootlinguaAuthGeneration) || 0,
    epoch: _profileAuthEpoch,
    loadSequence: _profileLoadSequence,
  };
}

function isProfileOwnerCurrent(owner) {
  return Boolean(owner && profileAuth.currentUser?.uid === owner.uid &&
    owner.generation === (Number(window.__lootlinguaAuthGeneration) || 0) &&
    owner.epoch === _profileAuthEpoch);
}

function isProfileOperationCurrent(owner, loadOwner = null) {
  return isProfileOwnerCurrent(owner) && owner.loadSequence === _profileLoadSequence &&
    (!loadOwner || _activeProfileLoad === loadOwner);
}

async function writeProfileData(data, options, owner) {
  // Preferences share the profile revision but never write progress fields.
  const fields = ['theme', 'oasisMode', 'themeIntroSeen'];
  if (!data || Object.keys(data).some(key => !fields.includes(key))) return false;
  const isCurrent = () => isProfileOperationCurrent(owner, options.profileLoadOwner);
  if (!isCurrent()) return false;
  const referencePath = `users/${owner.uid}/meta/profile`;
  const reference = doc(profileDb, 'users', owner.uid, 'meta', 'profile');
  const appearance = {};
  const pendingAppearance = readProfileOutbox(owner.uid).filter(operation => operation.commands.length === 1 && operation.commands[0].type === 'appearance' && Object.keys(operation.commands[0].patch || {}).every(key => fields.includes(key)));
  for (const operation of pendingAppearance) Object.assign(appearance, operation.commands[0].patch);
  for (const key of fields) if (Object.hasOwn(data, key)) appearance[key] = data[key];
  let patch;
  let knownSnapshot = window.__lootlinguaProfileSnapshot;
  try {
    window.LootLinguaCloudBackoff?.assertAvailable();
    let persistedData = await runTransaction(profileDb, async transaction => {
      const current = await transaction.get(reference);
      if (!isCurrent()) throw Object.assign(new Error('Authenticated user changed'), { code: 'auth/identity-changed' });
      const remote = current.exists() ? current.data() : {};
      knownSnapshot = { uid: owner.uid, exists: current.exists(), data: remote, readFailed: false };
      patch = { ...appearance, updatedAt: new Date(), _syncRevision: (Number(remote._syncRevision) || 0) + 1 };
      transaction.set(reference, patch, { merge: true });
      return { ...remote, ...patch };
    });
    if (!isCurrent()) return false;
    if (options.verify === true) {
      const verification = await getDocFromServer(reference);
      if (!isCurrent()) return false;
      persistedData = verification.exists() ? verification.data() : null;
      const verifiedRevision = Number(persistedData?._syncRevision || 0);
      const appearanceMatches = Object.keys(appearance).every((field) =>
        persistedProfileValueMatches(persistedData?.[field], appearance[field])
      );
      // The preference write is confirmed by the authoritative field values.
      // A lagging shared profile revision alone must not report a failed save.
      if (!verification.exists() || (verifiedRevision <= patch._syncRevision && !appearanceMatches)) {
        throw profileVerificationError(verification, patch._syncRevision, appearance);
      }
    }
    const newest = window.__lootlinguaProfileSnapshot;
    if (newest?.uid === owner.uid && Number(newest.data?._syncRevision || 0) > Number(persistedData?._syncRevision || 0)) {
      persistedData = newest.data;
    }
    window.__lootlinguaProfileSnapshot = { uid: owner.uid, exists: true, data: persistedData, readFailed: false };
    // Keep the last failure available for inspection after a later successful save.
    for (const operation of pendingAppearance) localStorage.removeItem(operation.key);
    window.LootLinguaCloudBackoff?.recovered();
    return true;
  } catch (error) {
    if (!isCurrent()) return false;
    const operation = knownSnapshot?.uid === owner.uid ? (knownSnapshot.exists ? 'merge-update' : 'create-with-merge') : 'preflight-read';
    const backoff = window.LootLinguaCloudBackoff;
    const temporary = backoff?.classify?.(error)?.temporary ??
      ['resource-exhausted', 'unavailable', 'deadline-exceeded'].includes(error?.code);
    if (temporary) {
      backoff?.pause(error);
      queueProfileCommands([{ type: 'appearance', patch: appearance }], { project: false });
    } else reportProfileSaveFailure(error, referencePath, operation, patch);
    return false;
  }
}

async function performProfileSave(force = false, options = {}, owner = captureProfileOwner()) {
  if (!isProfileOwnerCurrent(owner)) return false;
  if (!force && window.__profileHydrating) return false;
  const base = window.getLootlinguaProfilePayload?.();
  if (!base) return false;
  if (options.guestMigration) {
    const migration = options.guestMigration;
    const snapshotId = migration.guestSnapshotId || localStorage.getItem('lootlingua:guest-migration-snapshot:v1:guest') || ('legacy-' + (migration.createdAt || 0));
    queueProfileCommands([{ type: 'guest-import', eventId: snapshotId, profile: migration.profile || {} }], { project: false });
  } else {
    // Financial/progress fields never originate from a cached full payload.
    // Their explicit intents were persisted at the mutation's call site.
    const baseline = _profileLocalBaselines.get(owner.uid);
    const commands = [];
    if (baseline) {
      const patch = {};
      for (const field of ['displayName', 'activeTitleId']) if (base[field] !== baseline[field]) patch[field] = base[field];
      if (Object.keys(patch).length) commands.push({ type: 'appearance', patch });
      if (JSON.stringify(base.quizExposureHistory || []) !== JSON.stringify(baseline.quizExposureHistory || [])) commands.push({ type: 'exposure', entries: base.quizExposureHistory || [] });
    }
    for (const field of ['maxStreak', 'runnerBestDistance', 'xpEconomyVersion']) {
      if (Number(base[field]) > Number(baseline?.[field] || 0)) commands.push({ type: 'max', field, value: base[field] });
    }
    if (commands.length) queueProfileCommands(commands, { project: false });
  }
  const outcome = await window.flushProfileIntents({ ...options, profileOwner: owner });
  return outcome.saved === true;
}

// Explicit appearance changes write only these fields, even when the local
// learning state is older than another device's progress.
const PROFILE_PREFERENCE_FIELDS = Object.freeze(['theme', 'oasisMode', 'themeIntroSeen']);
const PROFILE_THEME_IDS = Object.freeze(['lootlingua', 'golden', 'scroll', 'ocean', 'glass']);
window.saveProfilePreferencesToCloud = async function(patch, options = {}) {
  const owner = captureProfileOwner();
  if (!owner || !patch || typeof patch !== 'object' || Array.isArray(patch)) return false;
  if (Object.keys(patch).some((field) => !PROFILE_PREFERENCE_FIELDS.includes(field))) return false;
  const data = {};
  for (const field of PROFILE_PREFERENCE_FIELDS) {
    if (!Object.prototype.hasOwnProperty.call(patch, field)) continue;
    const value = patch[field];
    if (field === 'theme') {
      if (!PROFILE_THEME_IDS.includes(value)) return false;
      data.theme = value;
    }
    if (field === 'oasisMode') {
      if (!['light', 'dark'].includes(value)) return false;
      data.oasisMode = value;
    }
    if (field === 'themeIntroSeen') {
      if (!Array.isArray(value) || value.length > 12 ||
          !value.every((theme) => PROFILE_THEME_IDS.includes(theme))) return false;
      data.themeIntroSeen = [...new Set(value)];
    }
  }
  if (!Object.keys(data).length) return false;
  // Preserve the order of explicit appearance changes through delayed preflight
  // reads. A different auth session has its own queue and never waits for this one.
  const queueKey = JSON.stringify([owner.uid, owner.generation, owner.epoch, owner.loadSequence]);
  const previous = _profilePreferenceSaves.get(queueKey) || Promise.resolve();
  const writeOptions = { verify: options.verify === true };
  const saving = previous.then(() => enqueueProfileTask(owner, () => writeProfileData(data, writeOptions, owner)));
  _profilePreferenceSaves.set(queueKey, saving);
  try {
    return await saving;
  } finally {
    if (_profilePreferenceSaves.get(queueKey) === saving) _profilePreferenceSaves.delete(queueKey);
  }
};

// حفظ مؤجل — يتجنب استدعاءات كثيرة ويأخذ القيم من script.js
window.saveProfileToCloud = function() {
  if (window.__applyingCloudProfile || window.isInitialLoad || window.__suppressUnlockNotices) return;
  clearTimeout(_saveProfileDebounce);
  const owner = captureProfileOwner();
  if (!owner) return;
  _saveProfileDebounce = setTimeout(() => performProfileSave(false, {}, owner), 450);
};

window._saveProfileToCloudNow = function(options = {}) {
  clearTimeout(_saveProfileDebounce);
  return performProfileSave(true, options, options.profileOwner || captureProfileOwner());
};

// ── loadProfileFromCloud ────────────────────────────
window.loadProfileFromCloud = async function(user, options = {}) {
  const outcome = { loaded: false, pendingProfileCommitted: false };
  const owner = options.profileOwner || captureProfileOwner(user);
  if (!isProfileOperationCurrent(owner) || owner.uid !== user?.uid) return outcome;
  const loadOwner = { sequence: ++_profileLoadSequence };
  owner.loadSequence = _profileLoadSequence;
  _activeProfileLoad = loadOwner;
  const isCurrent = () => isProfileOperationCurrent(owner, loadOwner);
  const abandoned = () => ({ loaded: false, pendingProfileCommitted: false });
  let profileReadCompleted = false;
  let accepted = null;
  window.__applyingCloudProfile = true;
  try {
    for (let w = 0; w < 30 && typeof window.getLootlinguaProfilePayload !== "function"; w++) {
      await new Promise((r) => setTimeout(r, 40));
      if (!isCurrent()) return abandoned();
    }
    if (!isCurrent()) return abandoned();
    window.LootLinguaCloudBackoff?.assertAvailable?.();
    const snap = await getDoc(doc(profileDb, "users", user.uid, "meta", "profile"));
    if (!isCurrent()) return abandoned();
    if (snap.metadata?.fromCache) throw Object.assign(new Error('A server profile is not available.'), { code: 'unavailable' });
    profileReadCompleted = true;
    outcome.loaded = true;
    const cloudData = snap.exists() ? snap.data() : null;
    rememberConfirmedProfile(user.uid, cloudData);
    window.__lootlinguaProfileSnapshot = {
      uid: user.uid,
      exists: snap.exists(),
      data: cloudData,
      readFailed: false,
    };
    window.dispatchEvent(new CustomEvent('lootlingua:profile-snapshot', {
      detail: window.__lootlinguaProfileSnapshot,
    }));
    if (!isCurrent()) return abandoned();
    if (typeof window.resetLootlinguaProfileState === "function") {
      // Keep the early cached appearance until a confirmed cloud theme replaces
      // it below. Profiles without a theme retain the established default reset.
      window.resetLootlinguaProfileState({
        clearDisplayName: true,
        resetTheme: !cloudData?.theme,
      });
    }
    if (!isCurrent()) return abandoned();
    if (user.displayName && !window.LootLinguaIdentity?.current()?.displayName && typeof window.setLootlinguaDisplayName === "function") {
      window.setLootlinguaDisplayName(user.displayName);
    }
    if (!isCurrent()) return abandoned();
    if (cloudData) applyCanonicalProfile(cloudData, owner);
    else {
      window.LootLinguaGateRunner?.acceptProfile?.({}, owner.uid);
      window.LootLinguaBots?.acceptProfile?.({}, owner.uid);
    }
    if (!isCurrent()) return abandoned();
    const inMemoryMigration = window.__acceptedGuestProfileMigration;
    const persistedMigration = readPendingGuestProfileMigration(user);
    accepted = inMemoryMigration?.uid === user.uid
      ? inMemoryMigration
      : persistedMigration;
    const profileAlreadyCommitted = Number(accepted?.profileCommittedAt) > 0;
    const guestProfiles = accepted?.uid === user.uid && !profileAlreadyCommitted
      ? (
        Array.isArray(accepted.profiles) && accepted.profiles.length
          ? accepted.profiles
          : [accepted.profile]
      ).filter((profile) => profile && typeof profile === 'object' && !Array.isArray(profile))
      : [];
    let explicitThemeSession = null;
    try {
      explicitThemeSession = JSON.parse(
        sessionStorage.getItem('lootlingua:guest-theme-explicit:v1') || 'null'
      );
    } catch (_) {}
    const explicitThemeId = ['lootlingua', 'ocean'].includes(explicitThemeSession?.themeId)
      ? explicitThemeSession.themeId
      : '';
    const explicitOasisMode = ['light', 'dark'].includes(explicitThemeSession?.oasisMode)
      ? explicitThemeSession.oasisMode
      : 'light';
    const hasCurrentExplicitTheme = Boolean(
      explicitThemeId &&
      explicitThemeSession?.targetUid === user.uid &&
      Number(explicitThemeSession?.entryUpdatedAt) > 0 &&
      Date.now() - Number(explicitThemeSession?.at || 0) < 24 * 60 * 60 * 1000
    );
    const mergeableGuestProfiles = typeof window.hasMeaningfulGuestLoot === "function"
      ? guestProfiles.filter((profile) => window.hasMeaningfulGuestLoot({ words: [], profile }))
      : [];
    const shouldMergeGuestProfile = mergeableGuestProfiles.length > 0;
    const shouldMergeGuestState = Boolean(
      accepted || shouldMergeGuestProfile || hasCurrentExplicitTheme
    );
    if (hasCurrentExplicitTheme) {
      queueProfileCommands([{ type: 'appearance', patch: { theme: explicitThemeId, oasisMode: explicitOasisMode } }], { project: false });
    }
    if (!isCurrent()) return abandoned();
    // Do not create/backfill a profile merely because it was read. A write is
    // warranted only after an explicit guest-data merge or a later user action.
    if (profileAlreadyCommitted) {
      // A verified marker from an older client predates server receipts. Seal
      // the same snapshot ID without importing its already credited balances.
      const snapshotId = accepted.guestSnapshotId || localStorage.getItem('lootlingua:guest-migration-snapshot:v1:guest') || ('legacy-' + (accepted.createdAt || 0));
      queueProfileCommands([{ type: 'acknowledge' }], { id: profileOperationId({ type: 'guest-import', eventId: snapshotId }), project: false });
      const sealed = await window.flushProfileIntents({ profileOwner: owner, profileLoadOwner: loadOwner, verify: true });
      if (!isCurrent()) return abandoned();
      outcome.pendingProfileCommitted = sealed.saved === true;
    } else if (shouldMergeGuestState && window._saveProfileToCloudNow) {
      const saved = await window._saveProfileToCloudNow({
        verify: Boolean(persistedMigration || options.requirePendingProfileCommit),
        profileOwner: owner,
        profileLoadOwner: loadOwner,
        guestMigration: accepted || null,
      });
      if (!isCurrent()) return abandoned();
      outcome.pendingProfileCommitted = completePendingGuestProfileMigration(
        user,
        saved,
        hasCurrentExplicitTheme
      );
      if (options.requirePendingProfileCommit && !outcome.pendingProfileCommitted) {
        if (accepted?.profile && typeof window.resetLootlinguaProfileState === 'function') {
          window.resetLootlinguaProfileState({ clearDisplayName: true, resetTheme: true });
          if (isCurrent()) window.mergeLootlinguaProfileFromCloud?.(accepted.profile);
        }
        return outcome;
      }
    }
    if (!isCurrent()) return abandoned();
    _profileLocalBaselines.set(owner.uid, window.getLootlinguaProfilePayload?.() || cloudData || {});
    _profileSnapshotUnsubscribe?.();
    _profileSnapshotUnsubscribe = onSnapshot(doc(profileDb, 'users', owner.uid, 'meta', 'profile'), (snapshot) => {
      if (!isCurrent() || snapshot.metadata?.hasPendingWrites || snapshot.metadata?.fromCache || !snapshot.exists()) return;
      const data = snapshot.data();
      const known = window.__lootlinguaProfileSnapshot;
      if (known?.uid === owner.uid && Number(known.data?._syncRevision || 0) > Number(data?._syncRevision || 0)) return;
      window.__lootlinguaProfileSnapshot = { uid: owner.uid, exists: true, data, readFailed: false };
      rememberConfirmedProfile(owner.uid, data);
      applyCanonicalProfile(data, owner);
      if (Number(data?.dailyLootState?.lockedXP) > 0) window.resumeDailyChestXP?.();
      if (Number(known?.data?.dailyLootState?.lockedXP) > 0 && !Number(data?.dailyLootState?.lockedXP) &&
          readProfileWork(owner.uid).some(operation => operation.commands[0]?.type === 'loot-progress')) scheduleProfileFlush();
    }, (error) => {
      if (isCurrent()) console.error('loadProfile: live synchronization unavailable', error);
    });
    if (readProfileWork(owner.uid).length) scheduleProfileFlush();
    // Older clients could leave an eligible chest without a queued XP claim.
    // Recheck after confirmed hydration, including local mastery projections.
    if (Number(cloudData?.dailyLootState?.lockedXP) > 0) queueMicrotask(() => {
      if (isCurrent()) window.resumeDailyChestXP?.();
    });
  } catch (e) {
    if (!isCurrent()) return abandoned();
    const backoff = window.LootLinguaCloudBackoff;
    const temporary = backoff?.classify?.(e).temporary;
    if (!profileReadCompleted) {
      const cached = temporary ? readProfilePreview(owner.uid) : null;
      window.__lootlinguaProfileSnapshot = {
        uid: user?.uid || '',
        exists: false,
        data: cached,
        readFailed: true,
      };
      window.dispatchEvent(new CustomEvent('lootlingua:profile-snapshot', {
        detail: window.__lootlinguaProfileSnapshot,
      }));
      if (cached && isCurrent()) {
        applyCanonicalProfile(cached, owner);
        outcome.loaded = true;
      }
      if (temporary) { backoff.pause(e); scheduleProfileReadRecovery(user); }
    }
    if (accepted?.profile && options.requirePendingProfileCommit &&
        typeof window.resetLootlinguaProfileState === 'function') {
      window.resetLootlinguaProfileState({ clearDisplayName: true, resetTheme: true });
      if (isCurrent()) window.mergeLootlinguaProfileFromCloud?.(accepted.profile);
    }
    if (!temporary) console.error("loadProfile:", { code: e?.code, message: e?.message }, e);
  }
  finally {
    if (isCurrent()) {
      window.__applyingCloudProfile = false;
      if (typeof window.markInitialFeatureLoadPartDone === "function") window.markInitialFeatureLoadPartDone("profile");
    }
  }
  return outcome;
};

window.commitPendingGuestProfileMigration = async function(user) {
  const owner = captureProfileOwner(user);
  if (!isProfileOwnerCurrent(owner)) return false;
  const pending = readPendingGuestProfileMigration(user);
  if (!pending) return false;
  if (Number(pending.profileCommittedAt) > 0) return true;
  const outcome = await window.loadProfileFromCloud(user, { requirePendingProfileCommit: true, profileOwner: owner });
  return isProfileOperationCurrent(owner) && outcome.pendingProfileCommitted === true;
};

// ── شوف إذا المستخدم مسجل دخول وحمّل الـ profile ──
onAuthStateChanged(profileAuth, (user) => {
  if ((user?.uid || '') !== (profileAuth.currentUser?.uid || '')) return;
  _profileAuthEpoch++;
  clearTimeout(_saveProfileDebounce);
  _saveProfileDebounce = null;
  _activeProfileLoad = null;
  _profileSnapshotUnsubscribe?.();
  _profileSnapshotUnsubscribe = null;
  clearTimeout(_profileRetryTimer);
  clearTimeout(_profileReadRetryTimer);
  _profileRetryTimer = null;
  window.__applyingCloudProfile = false;
  window._profileLoaded = false;
  if (window.LootLinguaProfileSession) window.LootLinguaProfileSession.activate(user);
  else if (!user) window.resetLootlinguaProfileState?.({ clearDisplayName: true, resetTheme: true });
  const authOwner = captureProfileOwner(user);
  if (user && window.loadProfileFromCloud) {
    Promise.resolve().then(() => {
      if (!isProfileOwnerCurrent(authOwner)) return;
      return typeof window.prepareGuestMigrationForUser === "function"
        ? window.prepareGuestMigrationForUser(user)
        : undefined;
    }).then(async () => {
      if (!isProfileOwnerCurrent(authOwner)) return;
      // Guest migration may have loaded and committed a profile while this
      // decision was pending. Begin a fresh load within the same auth session.
      const owner = captureProfileOwner(user);
      const loading = window.loadProfileFromCloud(user, { profileOwner: owner });
      const loadOwner = _activeProfileLoad;
      const outcome = await loading;
      if (!isProfileOperationCurrent(owner, loadOwner) || !outcome.loaded) return;
      window._profileLoaded = true;
      if (window.checkAndUpdateStreak) window.checkAndUpdateStreak();
    }).catch((error) => {
      if (isProfileOwnerCurrent(authOwner)) console.error('loadProfile: guest preparation failed', error);
    });
  }
});
