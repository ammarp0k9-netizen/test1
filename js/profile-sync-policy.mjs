import { GUIDE_TOUR, mergeGuideCoverage } from './guide-coverage.mjs?v=identity-1';
import { recordDailyStreak, settleDailyStreak, streakCalendar, streakTimeZone } from './daily-streak.mjs?v=streak-days-1';
import { normalizeIdentity, adoptGuestIdentity } from './identity-policy.mjs';

// Profile synchronization operations are not XP awards. XP remains owned by
// the existing XP-event transactions; only a receipted guest import can seed it.
import { purchaseRunnerItem, runnerUnlocks } from './runner-shop.mjs?v=20261114-runner-shop-1';

const number = (value) => Math.max(0, Number(value) || 0);
const copy = (value) => JSON.parse(JSON.stringify(value));
const unique = (values = []) => [...new Set(values.filter(Boolean))];
const dayPattern = /^\d{4}-\d{2}-\d{2}$/;
function calendarTime(day) {
  if (!dayPattern.test(day || '')) return NaN;
  const date = new Date(`${day}T12:00:00Z`);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === day ? date.getTime() : NaN;
}

function streakSettlementDay(profile) {
  const settled = profile.streakState?.settledThrough;
  return Number.isFinite(calendarTime(settled)) && settled > profile.lastActivityDate
    ? settled : profile.lastActivityDate;
}

function mergeGuestStreak(profile, guest) {
  const guestDay = calendarTime(guest.lastActivityDate);
  if (!Number.isFinite(guestDay)) return;
  const savedDay = calendarTime(profile.lastActivityDate);
  const guestSettlement = streakSettlementDay(guest);
  const savedSettlement = streakSettlementDay(profile);
  // Keep the streak and its calendar together. For the same learning day,
  // use the more recent settlement so already-protected days aren't charged again.
  const sameDayWithNewerState = guestDay === savedDay && (
    guestSettlement > savedSettlement ||
    (guestSettlement === savedSettlement && number(guest.dailyStreak) > number(profile.dailyStreak))
  );
  if (Number.isFinite(savedDay) && guestDay <= savedDay && !sameDayWithNewerState) return;
  profile.lastActivityDate = guest.lastActivityDate;
  profile.dailyStreak = number(guest.dailyStreak);
  profile.streakState = {
    settledThrough: guestSettlement,
    timeZone: streakTimeZone(guest, streakTimeZone(profile)),
  };
}
export const PROFILE_SYNC_VERSION = 1;
export const TREASURE_CAPACITY = 4;
export const TREASURE_TYPES = Object.freeze({
  training: Object.freeze({ label: 'تدريب', minutes: 20, minXP: 7, maxXP: 11, freezeChance: .08 }),
  mastery: Object.freeze({ label: 'إتقان', minutes: 60, minXP: 13, maxXP: 20, freezeChance: .12 }),
  station: Object.freeze({ label: 'محطة', minutes: 180, minXP: 22, maxXP: 30, freezeChance: .18 }),
  bronze: Object.freeze({ label: 'برونزي', tone: '#b97744', minutes: 30, minXP: 0, maxXP: 1, minCoins: 18, maxCoins: 28, freezeChance: .005 }),
  silver: Object.freeze({ label: 'فضي', tone: '#9eb7c9', minutes: 240, minXP: 1, maxXP: 2, minCoins: 38, maxCoins: 58, freezeChance: .01 }),
  gold: Object.freeze({ label: 'ذهبي', tone: '#e9bf62', minutes: 1440, minXP: 2, maxXP: 4, minCoins: 80, maxCoins: 110, freezeChance: .025 }),
});

export function treasureChests(profile) {
  return (Array.isArray(profile?.extraChests) ? profile.extraChests : [])
    .filter(chest => chest?.id && Object.hasOwn(TREASURE_TYPES, chest.kind) && Number.isFinite(chest.readyAt))
    .slice(0, TREASURE_CAPACITY);
}

export function treasureSlots(profile) {
  const slots = Array(TREASURE_CAPACITY).fill(null);
  const overflow = [];
  for (const chest of treasureChests(profile)) {
    if (Number.isInteger(chest.slot) && chest.slot >= 0 && chest.slot < TREASURE_CAPACITY && !slots[chest.slot]) slots[chest.slot] = chest;
    else overflow.push(chest);
  }
  for (const chest of overflow) slots[slots.indexOf(null)] = chest;
  return slots;
}

function treasureCommand(profile, intent, context, effects) {
  const now = context.now ?? Date.now();
  const stored = Array.isArray(profile.extraChests) ? profile.extraChests : [];
  const chests = treasureChests(profile);
  const state = { ...(profile.extraChestState || {}) };
  const { eventId, type } = intent;
  if (typeof eventId !== 'string' || !eventId || eventId.length > 450) return 'invalid-chest';
  if (type === 'treasure-open') {
    const chest = chests.find(item => item.id === intent.chestId);
    if (!chest || context.consumedExtraIds?.has(chest.id)) return 'extra-chest-unavailable';
    if (chest.readyAt > now) return 'extra-chest-waiting';
    const policy = TREASURE_TYPES[chest.runnerKind || chest.kind];
    if (!policy) return 'invalid-chest';
    if (!Number.isInteger(chest.xp) || chest.xp < policy.minXP || chest.xp > policy.maxXP ||
        ![0, 1].includes(chest.freezes)) return 'invalid-chest';
    const coins = Number(chest.coins) || 0;
    if (policy.minCoins && (!Number.isSafeInteger(coins) || coins < policy.minCoins || coins > policy.maxCoins)) return 'invalid-chest';
    if (chest.freezes) updateStreak(profile, { ...intent, streakAt: intent.streakAt || now }, effects, false);
    profile.userXP = number(profile.userXP) + chest.xp;
    profile.streakFreezes = number(profile.streakFreezes) + chest.freezes;
    if (coins) profile.runnerCoins = number(profile.runnerCoins) + coins;
    profile.extraChests = stored.filter(item => item.id !== chest.id);
    effects.consumedExtraId = chest.id;
    effects.reward = { xp: chest.xp, freezes: chest.freezes, ...(coins ? { coins } : {}) };
    return '';
  }
  if (chests.length >= TREASURE_CAPACITY) return 'treasure-full';
  if (type === 'treasure-recover') {
    const chest = state.transferred?.find(item => item.id === intent.chestId);
    if (!chest || context.consumedExtraIds?.has(chest.id) || chests.some(item => item.id === chest.id)) return 'extra-chest-unavailable';
    profile.extraChests = [...stored, { ...chest, slot: treasureSlots(profile).indexOf(null) }];
    profile.extraChestState = { ...state, transferred: state.transferred.filter(item => item.id !== chest.id) };
    return '';
  }
  let kind, id;
  if (type === 'treasure-runner') {
    if (!Number.isFinite(calendarTime(intent.day)) || !['bronze','silver','gold'].includes(intent.kind) ||
        typeof intent.runId !== 'string' || !/^[a-zA-Z0-9-]{8,80}$/.test(intent.runId) ||
        ![0,1].includes(intent.pickupIndex) || !Number.isSafeInteger(intent.distance) || intent.distance < 650) return 'runner-chest-invalid';
    id = `runner:${intent.runId}:${intent.pickupIndex}`;
    const finds = state.runnerFinds || {};
    if (finds.day > intent.day || finds.events?.includes(id)) return 'runner-chest-already-earned';
    const events = finds.day === intent.day ? finds.events || [] : [];
    if (events.length >= 2) return 'runner-chest-daily-limit';
    kind = intent.kind;
    state.runnerFinds = { day: intent.day, events: [...events, id] };
  } else if (type === 'treasure-training') {
    if (!Number.isFinite(calendarTime(intent.day))) return 'invalid-chest';
    if (!['runner', 'bots'].includes(intent.game) || !Number.isSafeInteger(intent.score) ||
        intent.score < (intent.game === 'runner' ? 3 : 1)) return 'training-not-qualified';
    if (String(state.trainingDay || '') >= intent.day) return 'training-already-earned';
    kind = 'training';
    id = `training:${intent.day}`;
    state.trainingDay = intent.day;
  } else {
    const award = profile.motivationRewards?.rewards?.[intent.awardId];
    if (!award || !['mastery', 'station'].includes(award.kind)) return 'unknown-achievement';
    if (state.achievements?.[intent.awardId] === true) return 'achievement-already-claimed';
    kind = award.kind;
    id = `award:${intent.awardId}`;
    state.achievements = { ...state.achievements, [intent.awardId]: true };
  }
  if (stored.some(item => item.id === id) || context.consumedExtraIds?.has(id)) return 'extra-chest-unavailable';
  if (![intent.xpRoll, intent.freezeRoll].every(roll => Number.isFinite(roll) && roll >= 0 && roll < 1)) return 'invalid-chest';
  const policy = TREASURE_TYPES[kind];
  profile.extraChests = [...stored, {
    // Older open tabs must still count these in the SAME four-slot vault.
    // They recognize training, while current clients resolve the runner tier.
    id, kind: type === 'treasure-runner' ? 'training' : kind,
    ...(type === 'treasure-runner' ? { runnerKind: kind } : {}),
    slot: treasureSlots(profile).indexOf(null), readyAt: now + policy.minutes * 60000,
    xp: policy.minXP + Math.floor(intent.xpRoll * (policy.maxXP - policy.minXP + 1)),
    freezes: intent.freezeRoll < policy.freezeChance ? 1 : 0,
    ...(policy.minCoins ? { coins: policy.minCoins + Math.floor(intent.xpRoll * (policy.maxCoins - policy.minCoins + 1)) } : {}),
  }];
  profile.extraChestState = state;
  return '';
}
// Onboarding completion is monotonic across devices; replaying an older tour
// checkpoint must never reopen a completed tour.
export function mergeOnboardingProgress(tour, left, right) {
  if (tour === GUIDE_TOUR) return mergeGuideCoverage(left, right);
  if (tour === 'public-world-guide') {
    const normalize = value => {
      const phases = ['choosing-world', 'awaiting-first-gate', 'first-gate-opened', 'awaiting-quiz-cta', 'completed'];
      if (value?.version !== 1 || !phases.includes(value.phase) || (!value.worldId && value.phase !== 'choosing-world')) return null;
      const id = field => typeof value[field] === 'string' ? value[field].trim().slice(0, 128) : '';
      return {
        version: 1, audience: 'new', phase: value.phase, worldId: id('worldId'),
        suggestedWorldId: id('suggestedWorldId'), gateId: id('gateId'), rankId: id('rankId'),
        placementStage: ['assessment', 'result', 'offer', 'continue'].includes(value.placementStage) ? value.placementStage : '',
        placementLevel: id('placementLevel').slice(0, 8), assessmentId: id('assessmentId'),
        resultStep: Math.min(2, Math.floor(number(value.resultStep))), guestDictionaryAvailable: value.guestDictionaryAvailable === true,
        startedAt: number(value.startedAt), updatedAt: number(value.updatedAt),
        completedAt: value.phase === 'completed' ? number(value.completedAt) : 0,
      };
    };
    const a = normalize(left), b = normalize(right);
    if (!a || !b) return a || b;
    if ((a.phase === 'completed') !== (b.phase === 'completed')) return a.phase === 'completed' ? a : b;
    return a.updatedAt >= b.updatedAt ? a : b;
  }
  const personal = tour === 'personal-dictionary';
  if (!personal && !['treasure', 'quiz', 'starred', 'custom-worlds'].includes(tour)) return null;
  const phases = personal ? ['awaiting-journey', 'intro', 'awaiting-first-word', 'completed'] : ['available', 'in-progress', 'skipped', 'completed'];
  const field = personal ? 'phase' : 'status';
  const normalize = value => {
    if (!value || !phases.includes(value[field])) return null;
    const next = { version: 1, [field]: value[field], step: Math.min(personal ? 16 : 10, Math.floor(number(value.step))), updatedAt: number(value.updatedAt), completedAt: number(value.completedAt) };
    if (personal) { next.requiresFirstWord = value.requiresFirstWord === true; next.firstWordSavedAt = number(value.firstWordSavedAt); }
    else next.startedAt = number(value.startedAt);
    return next;
  };
  const a = normalize(left), b = normalize(right);
  if (!a || !b) return a || b;
  const rank = value => phases.indexOf(value[field]);
  if (rank(a) !== rank(b)) return rank(a) > rank(b) ? a : b;
  if (a.step !== b.step) return a.step > b.step ? a : b;
  return a.updatedAt >= b.updatedAt ? a : b;
}
export function profileOperationId(intent) {
  if (intent.type === 'learning-day') return `learning-day:${intent.day}`;
  if (intent.type === 'streak-check') return `streak-check:${intent.day}`;
  if (intent.eventId) return `${intent.type}:${intent.eventId}`;
  return null;
}
export function previousCalendarDay(day, amount = 1) {
  if (!dayPattern.test(day || '')) return '';
  const date = new Date(`${day}T12:00:00Z`);
  date.setUTCDate(date.getUTCDate() - amount);
  return date.toISOString().slice(0, 10);
}
function updateStreak(profile, intent, effects, learning) {
  const timeZone = streakTimeZone(profile, intent.streakTimeZone);
  const at = Number(intent.streakAt);
  const day = Number.isSafeInteger(at) && at > 0 && at <= 8640000000000000 ? streakCalendar(at, timeZone).today : intent.day;
  const used = learning
    ? recordDailyStreak(profile, day, timeZone, intent.advanceAfterFreeze !== false)
    : settleDailyStreak(profile, day, timeZone);
  if (used) effects.streakFreezesUsed = used;
}
function quest(profile, day, patch) {
  if (!dayPattern.test(day || '')) return;
  const byDay = { ...(profile.dailyQuestsByDay || {}) };
  const old = byDay[day] || (profile.dailyQuestDate === day ? profile.dailyQuestState : null) || {};
  const state = {
    claimed: { ...(old.claimed || {}) }, flags: { ...(old.flags || {}) },
  };
  for (const field of ['claimed', 'flags']) {
    for (const [key, value] of Object.entries(patch?.[field] || {})) if (value === true) state[field][key] = true;
  }
  byDay[day] = state;
  // Keep legacy readers on the newest date; old queued claims never reset it.
  profile.dailyQuestsByDay = Object.fromEntries(Object.entries(byDay).sort(([a], [b]) => b.localeCompare(a)).slice(0, 60));
  if (!profile.dailyQuestDate || day >= profile.dailyQuestDate) {
    profile.dailyQuestDate = day;
    profile.dailyQuestState = state;
  }
}
function lootOpen(profile, intent) {
  const loot = { ...(profile.dailyLootState || {}) };
  const at = number(intent.at);
  if (number(loot.lockedXP) > 0) return 'chest-locked';
  if (number(loot.lastOpenAt) > 0 && at < number(loot.lastOpenAt) + 24 * 60 * 60 * 1000) return 'chest-cooldown';
  const reward = intent.reward || {};
  if (reward.type === 'freeze' && number(reward.freezes) === 1) {
    profile.streakFreezes = number(profile.streakFreezes) + 1;
    loot.freezesEarned = number(loot.freezesEarned) + 1;
  } else if (reward.type === 'xp' && number(reward.xp) > 0 && number(reward.xp) <= 50) {
    loot.lockedXP = number(reward.xp);
    loot.lockStartedAt = at;
    loot.lockResolvedAt = 0;
    loot.lockMasteredWordIds = [];
    loot.lockHighAccuracyQuizIds = [];
  } else return 'invalid-reward';
  if (loot.lastOpenDay !== intent.day) {
    loot.streak = loot.lastOpenDay === previousCalendarDay(intent.day) ? number(loot.streak) + 1 : 1;
  }
  loot.lastOpenDay = intent.day;
  loot.lastOpenAt = at;
  loot.totalOpens = number(loot.totalOpens) + 1;
  loot.rewards = [{ at, ...reward }, ...(loot.rewards || [])].slice(0, 12);
  profile.dailyLootState = loot;
  quest(profile, intent.day, { flags: { openLoot: true } });
  return '';
}
export function applyProfileIntent(remote, intent, context = {}) {
  const profile = copy(remote || {});
  const before = JSON.stringify(profile);
  let reason = '';
  const effects = {};
  switch (intent.type) {
    case 'identity': {
      try {
        const identity = normalizeIdentity(intent);
        profile.displayName = identity.displayName;
        profile.avatar = identity.avatar;
        effects.identityPhoto = identity.photo;
      } catch (_) { reason = 'identity/invalid'; }
      break;
    }
    case 'treasure-training':
    case 'treasure-runner':
    case 'treasure-achievement':
    case 'treasure-recover':
    case 'treasure-open':
      reason = treasureCommand(profile, intent, context, effects);
      break;
    case 'bots-run': {
      if (!intent.eventId || !intent.run || !['coins', 'best', 'bosses', 'seconds'].every(key => Number.isSafeInteger(intent.run[key]) && intent.run[key] >= 0)) {
        reason = 'invalid-bots-run'; break;
      }
      profile.lootBots = mergeBotsProgress(profile.lootBots, intent.run);
      break;
    }
    case 'bots-audio': {
      if (!['effects', 'speech'].includes(intent.field) || typeof intent.enabled !== 'boolean' || !Number.isSafeInteger(intent.at) || intent.at <= 0) {
        reason = 'invalid-bots-audio'; break;
      }
      profile.lootBots = mergeBotsProgress(profile.lootBots, { audio: { [intent.field]: { enabled: intent.enabled, at: intent.at } } });
      break;
    }
    case 'onboarding': {
      const merged = mergeOnboardingProgress(intent.tour, profile.onboardingProgress?.[intent.tour], intent.state);
      if (!merged) { reason = 'invalid-onboarding'; break; }
      profile.onboardingProgress = { ...(profile.onboardingProgress || {}), [intent.tour]: merged };
      break;
    }
    case 'acknowledge': break;
    case 'runner-purchase': {
      const result = purchaseRunnerItem(profile, intent.item);
      if (result.reason === 'already-owned') break;
      if (result.reason) { reason = result.reason; break; }
      Object.assign(profile, result.profile);
      break;
    }
    case 'wallet-delta': {
      if (!['runnerCoins', 'streakFreezes'].includes(intent.field) || !Number.isFinite(intent.amount)) { reason = 'invalid-wallet'; break; }
      const balance = number(profile[intent.field]) + intent.amount;
      if (balance < 0) { reason = 'insufficient-balance'; break; }
      profile[intent.field] = balance;
      break;
    }
    case 'streak-check': updateStreak(profile, intent, effects, false); break;
    case 'learning-day': updateStreak(profile, intent, effects, true); break;
    case 'quiz-activity': {
      if (!dayPattern.test(intent.day || '') || !(number(intent.answers) > 0)) { reason = 'invalid-activity'; break; }
      if (number(intent.personalAt)) profile.lastPersonalTrustedQuizAt = Math.max(number(profile.lastPersonalTrustedQuizAt), number(intent.personalAt));
      profile.activityMap = { ...(profile.activityMap || {}), [intent.day]: number(profile.activityMap?.[intent.day]) + number(intent.answers) };
      if (intent.perfect) {
        profile.perfectQuizzes = number(profile.perfectQuizzes) + 1;
        quest(profile, intent.day, { flags: { perfectQuiz: true } });
      }
      updateStreak(profile, intent, effects, true);
      break;
    }
    case 'counter-delta':
      if (['gameDictAdds', 'perfectQuizzes', 'freezeSaves'].includes(intent.field) && number(intent.amount) > 0) {
        profile[intent.field] = number(profile[intent.field]) + number(intent.amount);
      } else reason = 'invalid-counter';
      break;
    case 'max':
      if (['maxStreak', 'runnerBestDistance', 'xpEconomyVersion'].includes(intent.field)) {
        profile[intent.field] = Math.max(number(profile[intent.field]), number(intent.value));
      } else reason = 'invalid-max';
      break;
    case 'quest': quest(profile, intent.day, intent.state); break;
    case 'titles': {
      const old = profile.titlesState || {};
      const timestamps = { ...(old.lastUnlockedAt || {}) };
      for (const [key, value] of Object.entries(intent.state?.lastUnlockedAt || {})) timestamps[key] = Math.max(number(timestamps[key]), number(value));
      profile.titlesState = { unlocked: unique([...(old.unlocked || []), ...(intent.state?.unlocked || [])]), lastUnlockedAt: timestamps };
      break;
    }
    case 'union':
      if (['addedGameWords', 'themeIntroSeen'].includes(intent.field)) profile[intent.field] = unique([...(profile[intent.field] || []), ...(intent.values || [])]);
      else reason = 'invalid-union';
      break;
    case 'appearance':
      for (const key of ['theme', 'oasisMode', 'displayName', 'activeTitleId']) if (Object.hasOwn(intent.patch || {}, key)) profile[key] = intent.patch[key];
      if (intent.patch?.themeIntroSeen) profile.themeIntroSeen = unique([...(profile.themeIntroSeen || []), ...intent.patch.themeIntroSeen]);
      break;
    case 'exposure': {
      const byId = new Map((profile.quizExposureHistory || []).map((entry) => [entry.sessionId, entry]));
      for (const entry of intent.entries || []) if (entry.sessionId && number(entry.at) >= number(byId.get(entry.sessionId)?.at)) byId.set(entry.sessionId, entry);
      profile.quizExposureHistory = [...byId.values()].sort((a, b) => number(b.at) - number(a.at)).slice(0, 3);
      break;
    }
    case 'loot-open':
      if (intent.reward?.type === 'freeze') updateStreak(profile, { ...intent, streakAt: intent.at }, effects, false);
      reason = lootOpen(profile, intent);
      break;
    case 'loot-progress': {
      const loot = { ...(profile.dailyLootState || {}) };
      const lockId = number(loot.lockStartedAt) || number(loot.lastOpenAt);
      if (!number(loot.lockedXP) || lockId !== number(intent.lockId)) break;
      loot.lockMasteredWordIds = unique([...(loot.lockMasteredWordIds || []), ...(intent.mastered || [])]);
      loot.lockHighAccuracyQuizIds = unique([...(loot.lockHighAccuracyQuizIds || []), ...(intent.quizzes || [])]);
      if (intent.resolved) {
        if (!context.confirmedXP) { reason = 'xp-not-confirmed'; break; }
        loot.lockedXP = 0; loot.lockStartedAt = 0; loot.lockResolvedAt = number(intent.at);
        loot.lockMasteredWordIds = []; loot.lockHighAccuracyQuizIds = [];
      }
      profile.dailyLootState = loot;
      break;
    }
    case 'extra-add': {
      const existing = new Map((profile.extraChests || []).map((chest) => [String(chest.id), chest]));
      for (const chest of intent.chests || []) if (chest.id && !context.consumedExtraIds?.has(String(chest.id)) && !existing.has(String(chest.id))) existing.set(String(chest.id), chest);
      profile.extraChests = [...existing.values()];
      break;
    }
    case 'extra-remove': {
      const id = String(intent.chestId || '');
      const chest = (profile.extraChests || []).find((item) => String(item.id) === id);
      if (!chest || context.consumedExtraIds?.has(id)) { reason = 'extra-chest-unavailable'; break; }
      profile.extraChests = (profile.extraChests || []).filter((item) => String(item.id) !== id);
      effects.consumedExtraId = id;
      break;
    }
    case 'guest-import': {
      // A durable receipt, scoped by the immutable guest snapshot ID, protects
      // this import even after local recovery markers have been finalized.
      const guest = intent.profile || {};
      profile.userXP = Math.max(number(profile.userXP), number(guest.userXP));
      for (const field of ['runnerCoins', 'streakFreezes']) profile[field] = number(profile[field]) + number(guest[field]);
      if (Array.isArray(guest.runnerUnlocks)) {
        profile.runnerUnlocks = runnerUnlocks([...runnerUnlocks(profile.runnerUnlocks), ...guest.runnerUnlocks]);
      }
      for (const field of ['freezeSaves', 'gameDictAdds', 'perfectQuizzes', 'maxStreak', 'runnerBestDistance']) profile[field] = Math.max(number(profile[field]), number(guest[field]));
      if (number(guest.lastPersonalTrustedQuizAt)) {
        profile.lastPersonalTrustedQuizAt = Math.max(number(profile.lastPersonalTrustedQuizAt), number(guest.lastPersonalTrustedQuizAt));
      }
      if (guest.lootBots) profile.lootBots = mergeBotsProgress(profile.lootBots, guest.lootBots);
      const identity = adoptGuestIdentity(profile, guest);
      if (identity) {
        profile.displayName = identity.displayName;
        profile.avatar = identity.avatar;
        effects.identityPhoto = identity.photo;
      }
      mergeGuestStreak(profile, guest);
      for (const [day, amount] of Object.entries(guest.activityMap || {})) profile.activityMap = { ...(profile.activityMap || {}), [day]: Math.max(number(profile.activityMap?.[day]), number(amount)) };
      profile.addedGameWords = unique([...(profile.addedGameWords || []), ...(guest.addedGameWords || [])]);
      const titles = applyProfileIntent(profile, { type: 'titles', state: guest.titlesState || {} }).profile;
      profile.titlesState = titles.titlesState;
      const extras = applyProfileIntent(profile, { type: 'extra-add', chests: guest.extraChests || [] }, context).profile;
      profile.extraChests = extras.extraChests;
      if (guest.extraChestState || treasureChests(guest).length) {
        const current = profile.extraChestState || {}, incoming = guest.extraChestState || {};
        const vault = profile.extraChests.filter(item => treasureChests({ extraChests: [item] }).length);
        const overflow = vault.slice(TREASURE_CAPACITY);
        const overflowIds = new Set(overflow.map(item => item.id));
        profile.extraChests = profile.extraChests.filter(item => !overflowIds.has(item.id));
        const slots = treasureSlots(profile);
        profile.extraChests = profile.extraChests.map(item => {
          const slot = slots.indexOf(item);
          return slot < 0 ? item : { ...item, slot };
        });
        const present = new Set(profile.extraChests.map(item => item.id));
        const transferred = new Map([...(current.transferred || []), ...(incoming.transferred || []), ...overflow.filter(item => !String(item.id).startsWith('runner:'))]
          .filter(item => item?.id && !present.has(item.id) && !context.consumedExtraIds?.has(item.id))
          .map(item => [item.id, item]));
        profile.extraChestState = {
          runnerFinds: mergeRunnerFinds(current.runnerFinds, incoming.runnerFinds),
          trainingDay: [current.trainingDay || '', incoming.trainingDay || ''].sort().at(-1),
          achievements: { ...current.achievements, ...incoming.achievements },
          transferred: [...transferred.values()],
        };
      }
      if (!profile.dailyLootState && guest.dailyLootState) profile.dailyLootState = copy(guest.dailyLootState);
      if (guest.dailyQuestDate) quest(profile, guest.dailyQuestDate, guest.dailyQuestState);
      if (guest.motivationRewards?.version === 1) {
        const saved = profile.motivationRewards || {}, incoming = guest.motivationRewards;
        // XP was already imported above. Carry reward receipts too, so the
        // same guest achievements cannot pay again after signing in.
        profile.motivationRewards = { version: 1,
          masteredKeys: unique([...(saved.masteredKeys || []), ...(incoming.masteredKeys || [])]).slice(0, 100),
          worlds: saved.worlds || {}, rewards: { ...(incoming.rewards || {}), ...(saved.rewards || {}) } };
      }
      break;
    }
    default: reason = 'unsupported-intent';
  }
  return { profile: reason ? copy(remote || {}) : profile, applied: !reason && JSON.stringify(profile) !== before, reason, effects: reason ? {} : effects };
}
function mergeRunnerFinds(left = {}, right = {}) {
  const day = [left.day || '', right.day || ''].sort().at(-1);
  return { day, events: unique([...(left.day === day ? left.events || [] : []), ...(right.day === day ? right.events || [] : [])]).slice(0,2) };
}

function mergeBotsProgress(saved = {}, incoming = {}) {
  const count = value => Number.isSafeInteger(value) && value >= 0 ? value : 0;
  const left = saved || {}, right = incoming || {};
  const audio = {};
  for (const field of ['effects', 'speech']) {
    const choices = [left.audio?.[field], right.audio?.[field]].filter(value => typeof value?.enabled === 'boolean' && count(value.at));
    if (choices.length) audio[field] = choices.reduce((a, b) => b.at >= a.at ? b : a);
  }
  return { coins: Math.min(Number.MAX_SAFE_INTEGER, count(left.coins) + count(right.coins)),
    best: Math.max(count(left.best), count(right.best)), bosses: Math.max(count(left.bosses), count(right.bosses)),
    seconds: Math.max(count(left.seconds), count(right.seconds)), audio };
}

export function profileStorageIntents(key, beforeText, afterText) {
  let before, after;
  try { before = JSON.parse(beforeText || 'null'); after = JSON.parse(afterText || 'null'); } catch { return []; }
  if (JSON.stringify(before) === JSON.stringify(after)) return [];
  if (key === 'lootlinguaMaxStreak') return [{ type: 'max', field: 'maxStreak', value: after }];
  if (key === 'lootlinguaTitlesState') return [{ type: 'titles', state: after }];
  if (key === 'addedGameWords') return [{ type: 'union', field: 'addedGameWords', values: (after || []).filter((item) => !(before || []).includes(item)) }];
  if (key.startsWith('lootlinguaDailyQuests_')) return [{ type: 'quest', day: key.slice('lootlinguaDailyQuests_'.length), state: after }];
  if (key === 'lootlinguaExtraChests') {
    const added = (after || []).filter((chest) => !(before || []).some((old) => old.id === chest.id));
    const removed = (before || []).filter((chest) => !(after || []).some((item) => item.id === chest.id));
    return [...(added.length ? [{ type: 'extra-add', chests: added }] : []), ...removed.map((chest) => ({ type: 'extra-remove', chestId: chest.id }))];
  }
  if (key === 'lootlinguaDailyLootState' && before && after) {
    const lockId = number(before.lockStartedAt) || number(before.lastOpenAt);
    if (!lockId) return [];
    return [{ type: 'loot-progress', lockId, mastered: after.lockMasteredWordIds || [], quizzes: after.lockHighAccuracyQuizIds || [], resolved: number(before.lockedXP) > 0 && number(after.lockedXP) === 0, at: after.lockResolvedAt || 0 }];
  }
  return [];
}
