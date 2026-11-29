const LOOT_BOX_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const LOOT_STATE_KEY = 'lootlinguaDailyLootState';
const TITLE_STATE_KEY = 'lootlinguaTitlesState';
const JOURNEY_TITLE_PROGRESS_KEY = 'lootlinguaJourneyTitleProgress';
const ACTIVE_TITLE_KEY = 'lootlinguaActiveTitleId';
const ACTIVE_TITLE_NONE = '__none';
const STREAK_FREEZE_KEY = 'lootlinguaStreakFreezes';
const FREEZE_SAVES_KEY = 'lootlinguaFreezeSaves';

const TITLE_DEFS = [
  {
    id: 'first_spark',
    icon: 'fa-solid fa-bolt',
    color: '#facc15',
    name: 'أول شرارة',
    how: 'افتح أول صندوق يومي.',
    unlocked: () => getLootState().totalOpens >= 1,
  },
  {
    id: 'loot_hunter',
    icon: 'fa-solid fa-box-open',
    color: '#f59e0b',
    name: 'صياد اللوت',
    how: 'افتح 7 صناديق يومية متتالية.',
    unlocked: () => getLootState().streak >= 7,
  },
  {
    id: 'streak_savior',
    icon: 'fa-solid fa-shield-halved',
    color: '#38bdf8',
    name: 'درع الستريك',
    how: 'خلّي Streak Freeze ينقذ سلسلتك مرة واحدة.',
    unlocked: () => loadInt(FREEZE_SAVES_KEY, 0) >= 1,
  },
  {
    id: 'word_collector',
    icon: 'fa-solid fa-layer-group',
    color: '#22c55e',
    name: 'جامع الكلمات',
    how: 'اجمع 25 كلمة في قاموسك.',
    unlocked: () => getDictionaryWordCount() >= 25,
  },
  {
    id: 'dictionary_keeper',
    icon: 'fa-solid fa-book-bookmark',
    color: '#06b6d4',
    name: 'أمين القاموس',
    how: 'وصل قاموسك إلى 50 كلمة.',
    unlocked: () => getDictionaryWordCount() >= 50,
  },
  {
    id: 'star_chaser',
    icon: 'fa-solid fa-star',
    color: '#fbbf24',
    name: 'صائد الصعب',
    how: 'علّم 10 كلمات ككلمات صعبة.',
    unlocked: () => getDictionaryStarredCount() >= 10,
  },
  {
    id: 'first_mastery',
    icon: 'fa-solid fa-gem',
    color: '#22d3ee',
    name: 'صاقل الجوهرة',
    how: 'أتقن أول كلمة في قاموسك.',
    unlocked: () => getDictionaryMasteredCount() >= 1,
  },
  {
    id: 'mastery_circle',
    icon: 'fa-solid fa-crown',
    color: '#eab308',
    name: 'تاج الإتقان',
    how: 'أتقن 10 كلمات في قاموسك.',
    unlocked: () => getDictionaryMasteredCount() >= 10,
  },
  {
    id: 'strategist',
    icon: 'fa-solid fa-chess-knight',
    color: '#f472b6',
    name: 'الخبير الاستراتيجي',
    how: 'أنهِ 10 اختبارات كاملة بدون ولا غلطة.',
    unlocked: () => loadInt('lootlinguaPerfectQuizzes', 0) >= 10,
  },
  {
    id: 'streak_guard',
    icon: 'fa-solid fa-fire-flame-curved',
    color: '#fb7185',
    name: 'لهيب الأسبوع',
    how: 'حافظ على Streak لمدة 7 أيام.',
    unlocked: () => loadInt('dailyStreak', 0) >= 7,
  },
  {
    id: 'level_climber',
    icon: 'fa-solid fa-mountain-sun',
    color: '#84cc16',
    name: 'متسلّق المستويات',
    how: 'وصل إلى Level 5.',
    unlocked: () => getLevelFromXP(loadInt('userXP', 0)) >= 5,
  },
  {
    id: 'gatebreaker',
    icon: 'fa-solid fa-flag-checkered',
    color: '#fb923c',
    name: 'فاتح البوابات',
    how: 'اجتز أول تحدٍّ لبوابة في رحلة منشورة.',
    unlocked: () => getJourneyTitleProgress().clearedGateIds.length >= 1,
  },
  {
    id: 'pathfinder',
    icon: 'fa-solid fa-compass',
    color: '#38bdf8',
    name: 'دليل المسار',
    how: 'اجتز تحدّي 3 بوابات مختلفة.',
    unlocked: () => getJourneyTitleProgress().clearedGateIds.length >= 3,
  },
  {
    id: 'world_legend',
    icon: 'fa-solid fa-earth-americas',
    color: '#a78bfa',
    name: 'أسطورة عالم',
    how: 'أكمل جميع البوابات المنشورة في عالم واحد.',
    unlocked: () => getJourneyTitleProgress().completedWorldIds.length >= 1,
  },
];

const TITLE_CUSTOM_ICON_URLS = {
  first_spark: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/26a1.svg',
  loot_hunter: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/1f4e6.svg',
  streak_savior: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/1f6e1.svg',
  game_explorer: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/1f3b2.svg',
  word_collector: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/1f5c2.svg',
  dictionary_keeper: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/1f4d6.svg',
  star_chaser: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/2b50.svg',
  strategist: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/265f.svg',
  streak_guard: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/1f525.svg',
  level_climber: 'https://raw.githubusercontent.com/twitter/twemoji/master/assets/svg/26f0.svg',
};

function getTitleIconUrl(def) {
  return def?.iconUrl || TITLE_CUSTOM_ICON_URLS[def?.id] || '';
}

function renderTitleIcon(def, className = 'title-custom-icon') {
  const color = escapeHtml(def?.color || 'var(--accent)');
  return `<i class="${escapeHtml(className)} ${escapeHtml(def?.icon || 'fa-solid fa-medal')}" style="--title-color:${color};" aria-hidden="true"></i>`;
}

function getUnlockedTitleDefs() {
  const unlocked = new Set(getTitleState().unlocked || []);
  return TITLE_DEFS.filter(def => unlocked.has(def.id));
}

function getActiveTitleId() {
  const unlocked = new Set(getTitleState().unlocked || []);
  const saved = localStorage.getItem(ACTIVE_TITLE_KEY) || '';
  if (saved === ACTIVE_TITLE_NONE) return '';
  if (saved && unlocked.has(saved)) return saved;
  return [...unlocked][0] || '';
}

function getActiveTitleDef() {
  const id = getActiveTitleId();
  return id ? TITLE_DEFS.find(def => def.id === id) || null : null;
}

window.setActiveLootlinguaTitle = function(titleId) {
  const unlocked = new Set(getTitleState().unlocked || []);
  const next = unlocked.has(titleId) ? titleId : '';
  if (next) localStorage.setItem(ACTIVE_TITLE_KEY, next);
  else localStorage.setItem(ACTIVE_TITLE_KEY, ACTIVE_TITLE_NONE);
  markGuestProfileDataDirty(ACTIVE_TITLE_KEY);
  requestProfileCloudSave();
  syncHeroAvatar();
};

function renderProfileTitlePicker() {
  const picker = document.getElementById('profileTitlePicker');
  if (!picker) return;
  const unlocked = getUnlockedTitleDefs();
  if (!unlocked.length) {
    picker.innerHTML = '<p class="profile-title-empty">افتح أول لقب من صفحة الكنز حتى يظهر هنا.</p>';
    return;
  }
  picker.innerHTML = `
    <button type="button" class="profile-title-choice ${!activeId ? 'active' : ''}" onclick="setActiveLootlinguaTitle('')" aria-pressed="${!activeId}">
      <span class="profile-title-choice-icon"><i class="fa-solid fa-eye-slash" aria-hidden="true"></i></span>
      <span>بدون لقب</span>
    </button>
    ${unlocked.map(def => `
      <button type="button" class="profile-title-choice ${activeId === def.id ? 'active' : ''}" onclick="setActiveLootlinguaTitle('${escapeHtml(def.id)}')" aria-pressed="${activeId === def.id}">
        <span class="profile-title-choice-icon">${renderTitleIcon(def, 'profile-title-choice-img')}</span>
        <span>${escapeHtml(def.name)}</span>
      </button>
    `).join('')}
  `;
}

function getLootState() {
  return loadJSON(LOOT_STATE_KEY, {
    lastOpenAt: 0,
    streak: 0,
    totalOpens: 0,
    lastOpenDay: '',
    rewards: [],
    freezesEarned: 0,
    lockedXP: 0,
    lockStartedAt: 0,
    lockResolvedAt: 0,
    lockMasteredWordIds: [],
    lockHighAccuracyQuizIds: []
  });
}

function renderProfileTitlePicker() {
  const picker = document.getElementById('profileTitlePicker');
  if (!picker) return;
  const unlocked = getUnlockedTitleDefs();
  if (!unlocked.length) {
    picker.innerHTML = '<p class="profile-title-empty">افتح أول لقب من صفحة الكنز حتى يظهر هنا.</p>';
    return;
  }
  picker.innerHTML = unlocked.map(def => `
    <span class="profile-title-chip" title="${escapeHtml(def.name)}">
      ${renderTitleIcon(def, 'profile-title-choice-img')}
      <span>${escapeHtml(def.name)}</span>
    </span>
  `).join('');
}

function saveLootState(state) {
  saveJSON(LOOT_STATE_KEY, state);
  if (!hasSignedInUser()) markGuestDataDirty();
  requestProfileCloudSave();
  window.dispatchEvent(new CustomEvent('lootlingua:learning-data-changed', {
    detail: { source: 'loot-state' },
  }));
}

function getTitleState() {
  return loadJSON(TITLE_STATE_KEY, { unlocked: [], lastUnlockedAt: {} });
}

function getJourneyTitleProgress() {
  const state = loadJSON(JOURNEY_TITLE_PROGRESS_KEY, {
    clearedGateIds: [],
    completedWorldIds: [],
  });
  return {
    clearedGateIds: [...new Set(Array.isArray(state?.clearedGateIds) ? state.clearedGateIds.map(String) : [])],
    completedWorldIds: [...new Set(Array.isArray(state?.completedWorldIds) ? state.completedWorldIds.map(String) : [])],
  };
}

function recordJourneyTitleProgress(world, rank, gate, result) {
  if (result?.result?.passed !== true) return [];
  const state = getJourneyTitleProgress();
  const gateKey = [world?.worldId, rank?.rankId, gate?.gateId]
    .map((value) => String(value || '').trim())
    .join('/');
  if (gateKey && !gateKey.includes('//')) state.clearedGateIds.push(gateKey);
  if (result?.worldCompleted === true && world?.worldId) {
    state.completedWorldIds.push(String(world.worldId));
  }
  state.clearedGateIds = [...new Set(state.clearedGateIds)].slice(-1000);
  state.completedWorldIds = [...new Set(state.completedWorldIds)].slice(-200);
  saveJSON(JOURNEY_TITLE_PROGRESS_KEY, state);
  if (!hasSignedInUser()) markGuestDataDirty();
  return evaluateTitleUnlocks(false);
}

function saveTitleState(state) {
  saveJSON(TITLE_STATE_KEY, state);
  if (!hasSignedInUser()) markGuestDataDirty();
  requestProfileCloudSave();
}

function formatLootTime(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}س ${String(m).padStart(2, '0')}د`;
  if (m > 0) return `${m}د ${String(s).padStart(2, '0')}ث`;
  return `${s}ث`;
}

function getLootAvailability() {
  const state = getLootState();
  const lockedXP = Number(state.lockedXP) || 0;
  const nextAt = (state.lastOpenAt || 0) + LOOT_BOX_COOLDOWN_MS;
  const remaining = nextAt - Date.now();
  return { state, ready: lockedXP <= 0 && (!state.lastOpenAt || remaining <= 0), remaining: Math.max(0, remaining), lockedXP };
}

function pickDailyLootReward() {
  const roll = Math.random();
  if (roll < 0.10) return { type: 'freeze', freezes: 1, label: 'حماية السلسلة اليومية' };
  if (roll < 0.58) return { type: 'xp', xp: 5 + Math.floor(Math.random() * 16), label: 'XP سريع' };
  if (roll < 0.88) return { type: 'xp', xp: 21 + Math.floor(Math.random() * 20), label: 'XP محترم' };
  return { type: 'xp', xp: 41 + Math.floor(Math.random() * 10), label: 'ضربة ذهبية' };
}

function updateLootStreak(state) {
  const today = todayStr();
  const yesterday = window.LootLinguaLocalTime?.previousLocalDateKey?.(new Date()) ||
    (() => { const date = new Date(); date.setDate(date.getDate() - 1); return localDateKey(date); })();
  if (state.lastOpenDay === today) return state.streak || 0;
  if (state.lastOpenDay === yesterday) return (state.streak || 0) + 1;
  return 1;
}

function getStreakFreezeCount() {
  return loadInt(STREAK_FREEZE_KEY, 0);
}

function saveStreakFreezeCount(count) {
  saveInt(STREAK_FREEZE_KEY, Math.max(0, Number(count) || 0));
  if (typeof renderStreakFreezeStatus === 'function') renderStreakFreezeStatus();
  if (!hasSignedInUser()) markGuestDataDirty();
  requestProfileCloudSave();
}


function describeLootReward(reward) {
  if (!reward) return 'لوت غامض';
  if (reward.type === 'freeze') return `${reward.label}: يحمي السلسلة اليومية يوم غياب واحد`;
  return `${reward.label} +${reward.xp || 0} XP مقفولة`;
}

const CHEST_MASTERED_WORDS_REQUIRED = 2;
const CHEST_XP_UNLOCK_TEXT = `أتقن ${CHEST_MASTERED_WORDS_REQUIRED} كلمات أو أكمل اختبارين موثقين بدقة 90%+ لفتح XP هذا الصندوق.`;

function saveChestProgressState(state) {
  saveLootState(state);
  if (typeof renderLootSummary === 'function' && currentView === 'treasure') renderLootSummary();
}

const chestXPUnlockInFlight = new Map();

async function unlockChestXP(reason = '') {
  const owner = getStorageUserId();
  const generation = Number(window.__lootlinguaAuthGeneration) || 0;
  const operationKey = JSON.stringify([owner, generation]);
  const isCurrent = () => getStorageUserId() === owner && (Number(window.__lootlinguaAuthGeneration) || 0) === generation;
  if (chestXPUnlockInFlight.has(operationKey)) return chestXPUnlockInFlight.get(operationKey);
  const operation = (async () => {
  const state = getLootState();
  const amount = Number(state.lockedXP) || 0;
  if (amount <= 0) return false;
  const eventId = `daily_chest_unlock:${state.lockStartedAt || state.lastOpenAt || todayStr()}`;
  const metadata = { eventId, queueOnFailure: Boolean(window.auth?.currentUser) };
  const awarded = await awardXP(amount, 'daily_chest_unlock', metadata);
  if (!isCurrent() || !['awarded', 'duplicate'].includes(metadata.awardStatus)) return false;
  const current = getLootState();
  const currentEventId = `daily_chest_unlock:${current.lockStartedAt || current.lastOpenAt || todayStr()}`;
  if (currentEventId !== eventId) return false;
  if (!window.auth?.currentUser && Number(current.lockedXP) === amount) {
    current.lockedXP = 0;
    current.lockStartedAt = 0;
    current.lockResolvedAt = Date.now();
    current.lockMasteredWordIds = [];
    current.lockHighAccuracyQuizIds = [];
    saveChestProgressState(current);
  }
  if (awarded > 0) {
    showXPBadge(awarded, 'dailyLootChest', false);
    showToast(`انفتح الxp المقفل!+${awarded} XP${reason ? ` — ${reason}` : ''}`, 'success', 5200);
  }
  return true;
  })();
  chestXPUnlockInFlight.set(operationKey, operation);
  try {
    return await operation;
  } finally {
    chestXPUnlockInFlight.delete(operationKey);
  }
}

window.acceptConfirmedDailyChestXP = function(saved, eventId) {
  const local = getLootState();
  const current = `daily_chest_unlock:${local.lockStartedAt || local.lastOpenAt || 0}`;
  if (current !== eventId || !local.lockedXP || saved.lockedXP) return;
  // The transaction already saved the authoritative chest. Avoid a second
  // profile intent from the storage watcher for this acknowledgement.
  const hydrating = window.__profileHydrating;
  window.__profileHydrating = true;
  try { saveChestProgressState({ ...local, ...saved }); }
  finally { window.__profileHydrating = hydrating; }
};

function evaluateChestXPUnlock(state = getLootState()) {
  if ((Number(state.lockedXP) || 0) <= 0) return false;
  const mastered = new Set(state.lockMasteredWordIds || []).size;
  const quizzes = new Set(state.lockHighAccuracyQuizIds || []).size;
  if (mastered >= CHEST_MASTERED_WORDS_REQUIRED) return unlockChestXP(`أتقنت ${CHEST_MASTERED_WORDS_REQUIRED} كلمات`);
  if (quizzes >= 2) return unlockChestXP('أكملت اختبارين بدقة عالية');
  return false;
}

let resumedChestXP;
window.resumeDailyChestXP = function() {
  const state = getLootState();
  const identity = JSON.stringify([getStorageUserId(), window.__lootlinguaAuthGeneration, state.lockStartedAt || state.lastOpenAt]);
  if (identity === resumedChestXP) return;
  const unlock = evaluateChestXPUnlock(state);
  if (!unlock) return;
  resumedChestXP = identity;
  void unlock.catch(() => {
    window.LootLinguaOperations?.diagnostic?.('sync-xp-outcome', {
      type: 'daily_chest_unlock', reason: 'local-recovery-failed', state: 'deferred',
    });
  });
};

function recordChestMasteredWords(wordIds) {
  const ids = [...(wordIds instanceof Set ? wordIds : new Set(wordIds || []))].filter(Boolean);
  if (!ids.length) return;
  const state = getLootState();
  if ((Number(state.lockedXP) || 0) <= 0) return;
  state.lockMasteredWordIds = [...new Set([...(state.lockMasteredWordIds || []), ...ids])];
  saveChestProgressState(state);
  evaluateChestXPUnlock(state);
}

function recordHighAccuracyVerifiedQuiz(sessionId) {
  if (!sessionId) return;
  const state = getLootState();
  if ((Number(state.lockedXP) || 0) <= 0) return;
  state.lockHighAccuracyQuizIds = [...new Set([...(state.lockHighAccuracyQuizIds || []), sessionId])];
  saveChestProgressState(state);
  evaluateChestXPUnlock(state);
}

function captureLootOpening() {
  return { owner: getStorageUserId(), generation: Number(window.__lootlinguaAuthGeneration) || 0,
    eventId: window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}` };
}

function isLootOpeningCurrent(operation) {
  return operation.owner === getStorageUserId() && operation.generation === (Number(window.__lootlinguaAuthGeneration) || 0);
}

async function revealDailyLootReward(state, reward, operation = captureLootOpening()) {
  if (!isLootOpeningCurrent(operation)) return false;
  if (operation.owner !== 'guest') {
    if (window.hasPendingProfileIntent?.('loot-open')) return false;
    try {
      if (typeof window.commitProfileIntent !== 'function') throw new Error('Profile sync is not ready.');
      const result = await window.commitProfileIntent({
        type: 'loot-open', eventId: operation.eventId, reward, at: Date.now(), day: todayStr(),
      });
      if (!isLootOpeningCurrent(operation)) return false;
      if (result?.deferred) { renderTreasureRoom(); return false; }
      if (result?.saved !== true || result?.applied !== true) {
        showToast(result?.saved === true ? 'لم يُفتح صندوق جديد. تم تحديث حالته من حسابك.' :
          'تعذّر تأكيد فتح الصندوق. ستتحدث حالته عند عودة المزامنة.', 'warning', 5000);
        renderTreasureRoom(); return false;
      }
    } catch (error) {
      if (isLootOpeningCurrent(operation)) {
        showToast('تعذّر تأكيد فتح الصندوق. ستتحدث حالته عند عودة المزامنة.', 'warning', 5000);
        renderTreasureRoom();
      }
      return false;
    }
    launchConfetti();
    showToast(`طلع لك: ${describeLootReward(reward)}. ${CHEST_XP_UNLOCK_TEXT}`, 'success', 6500);
    evaluateTitleUnlocks(true); updateDailyQuestsBadge(); renderTreasureRoom();
    return true;
  }
  if ((Number(state.lockedXP) || 0) > 0) {
    showToast(`عندك ${Number(state.lockedXP) || 0} XP مقفولة من الصندوق اليومي. حرّرها قبل فتح اليومي مرة ثانية.`, 'warning', 5200);
    renderTreasureRoom();
    return;
  }
  state.streak = updateLootStreak(state);
  state.totalOpens = (state.totalOpens || 0) + 1;
  state.lastOpenAt = Date.now();
  state.lastOpenDay = todayStr();
  if (reward.type === 'freeze') {
    window.checkAndUpdateStreak?.();
    saveStreakFreezeCount(getStreakFreezeCount() + (reward.freezes || 1));
    state.freezesEarned = (state.freezesEarned || 0) + (reward.freezes || 1);
  }
  state.rewards = [{ at: state.lastOpenAt, ...reward }, ...(state.rewards || [])].slice(0, 12);

  if (reward.xp) {
    state.lockedXP = (Number(state.lockedXP) || 0) + (Number(reward.xp) || 0);
    state.lockStartedAt = state.lockStartedAt || state.lastOpenAt;
    state.lockResolvedAt = 0;
    state.lockMasteredWordIds = state.lockMasteredWordIds || [];
    state.lockHighAccuracyQuizIds = state.lockHighAccuracyQuizIds || [];
  }
  saveLootState(state);
  launchConfetti();
  setTimeout(() => showToast(`طلع لك: ${describeLootReward(reward)}. ${CHEST_XP_UNLOCK_TEXT}`, 'success', 6500), 90);
  evaluateTitleUnlocks(true);
  markDailyQuestFlag('openLoot');
  updateDailyQuestsBadge();
  renderTreasureRoom();
  requestProfileCloudSave();
  return true;
}

window.startLootChestCharge = function(event) {
  if (event?.pointerType !== 'touch') event?.preventDefault();
  window.__lootPointerStart = event ? { x: event.clientX, y: event.clientY } : null;
  const chest = document.getElementById('dailyLootChest');
  const preview = document.getElementById('lootRewardPreview');
  const availability = getLootAvailability();
  if (availability.lockedXP > 0) {
    window.__lootPointerStart = null;
    window.openDailyLootBox();
    return;
  }
  if (!availability.ready) {
    window.__lootPointerStart = null;
    window.openDailyLootBox();
    return;
  }
  if ((window.__lootOpening && isLootOpeningCurrent(window.__lootOpening)) || window.__lootHoldTimer) {
    window.__lootPointerStart = null;
    return;
  }
  chest?.classList.add('is-charging');
  if (preview) preview.textContent = 'ثبّت ضغطتك شوي... الصندوق بدأ يتشقق.';
  const holdOwner = captureLootOpening();
  window.__lootHoldTimer = setTimeout(() => {
    window.__lootHoldTimer = null;
    if (isLootOpeningCurrent(holdOwner)) window.openDailyLootBox();
  }, 820);
};

window.moveLootChestCharge = function(event) {
  if (!window.__lootHoldTimer || !window.__lootPointerStart || !event) return;
  const dx = event.clientX - window.__lootPointerStart.x;
  const dy = event.clientY - window.__lootPointerStart.y;
  if (Math.hypot(dx, dy) > 14) {
    window.cancelLootChestCharge();
  }
};

window.releaseLootChestCharge = function(event) {
  if (event?.pointerType !== 'touch') event?.preventDefault();
  window.__lootPointerStart = null;
  if (!window.__lootHoldTimer) return;
  clearTimeout(window.__lootHoldTimer);
  window.__lootHoldTimer = null;
  document.getElementById('dailyLootChest')?.classList.remove('is-charging');
  const preview = document.getElementById('lootRewardPreview');
  if (preview) preview.textContent = 'ثبّت الضغط شوي عشان الصندوق يفقع.';
};

window.cancelLootChestCharge = function(event) {
  window.__lootPointerStart = null;
  window.releaseLootChestCharge(event);
};

window.openDailyLootBox = function() {
  const availability = getLootAvailability();
  if (availability.lockedXP > 0) {
    showToast(`عندك ${availability.lockedXP} XP مقفولة من الصندوق اليومي. حرّرها قبل فتح اليومي مرة ثانية.`, 'warning', 5200);
    renderTreasureRoom();
    return;
  }
  if (!availability.ready) {
    showToast(`الصندوق يستنى الرسبون: ${formatLootTime(availability.remaining)}`, 'info', 3600);
    renderTreasureRoom();
    return;
  }
  if (window.__lootOpening && isLootOpeningCurrent(window.__lootOpening)) return;
  const operation = captureLootOpening();
  window.__lootOpening = operation;
  clearTimeout(window.__lootHoldTimer);
  window.__lootHoldTimer = null;
  const chest = document.getElementById('dailyLootChest');
  const preview = document.getElementById('lootRewardPreview');
  if (chest) {
    chest.disabled = true;
    chest.setAttribute('aria-busy', 'true');
  }
  chest?.classList.remove('is-charging');
  chest?.classList.add('is-opening');
  if (preview) preview.textContent = 'الصندوق فتح... بنفرز اللوت الآن!';
  const state = availability.state;
  const reward = pickDailyLootReward();
  setTimeout(async () => {
    try {
      await revealDailyLootReward(state, reward, operation);
    } finally {
      if (window.__lootOpening === operation) {
        if (isLootOpeningCurrent(operation)) {
          chest?.classList.remove('is-opening');
          if (chest) { chest.disabled = false; chest.setAttribute('aria-busy', 'false'); }
        }
        window.__lootOpening = false;
      }
    }
  }, 900);
};

function getTitleProgressMetrics() {
  const loot = getLootState();
  const words = getPersonalDictionaryWordsSnapshot();
  const journeyTitles = getJourneyTitleProgress();
  return {
    loot,
    wordCount: getDictionaryWordCount(),
    starred: getDictionaryStarredCount(),
    perfect: loadInt('lootlinguaPerfectQuizzes', 0),
    freezeSaves: loadInt(FREEZE_SAVES_KEY, 0),
    level: getLevelFromXP(loadInt('userXP', 0)),
    streak: loadInt('dailyStreak', 0),
    masteredWords: getDictionaryMasteredCount(),
    clearedGates: journeyTitles.clearedGateIds.length,
    completedWorlds: journeyTitles.completedWorldIds.length,
  };
}

function getTitleProgress(def, metrics = getTitleProgressMetrics()) {
  const {
    loot,
    wordCount,
    starred,
    perfect,
    freezeSaves,
    gameAdds,
    level,
    streak,
    masteredWords,
    clearedGates,
    completedWorlds,
  } = metrics;
  const map = {
    first_spark: `${Math.min(loot.totalOpens || 0, 1)} / 1`,
    loot_hunter: `${Math.min(loot.streak || 0, 7)} / 7`,
    streak_savior: `${Math.min(freezeSaves, 1)} / 1`,
    word_collector: `${Math.min(wordCount, 25)} / 25`,
    dictionary_keeper: `${Math.min(wordCount, 50)} / 50`,
    star_chaser: `${Math.min(starred, 10)} / 10`,
    first_mastery: `${Math.min(masteredWords, 1)} / 1`,
    mastery_circle: `${Math.min(masteredWords, 10)} / 10`,
    strategist: `${Math.min(perfect, 10)} / 10`,
    streak_guard: `${Math.min(streak, 7)} / 7`,
    level_climber: `${Math.min(level, 5)} / 5`,
    gatebreaker: `${Math.min(clearedGates, 1)} / 1`,
    pathfinder: `${Math.min(clearedGates, 3)} / 3`,
    world_legend: `${Math.min(completedWorlds, 1)} / 1`,
  };
  return map[def.id] || '';
}

function showTitleUnlockMoment(definitions) {
  const titles = Array.isArray(definitions) ? definitions.filter(Boolean) : [];
  if (titles.length && window.LootLinguaMotivation?.queueTitles?.(titles)) return;
  if (!titles.length || document.getElementById('titleUnlockMoment')) return;
  const primary = titles[0];
  const shell = document.createElement('section');
  shell.id = 'titleUnlockMoment';
  shell.className = 'title-unlock-moment';
  shell.setAttribute('role', 'dialog');
  shell.setAttribute('aria-modal', 'true');
  shell.setAttribute('aria-label', 'لقب جديد مفتوح');
  shell.innerHTML = `
    <div class="title-unlock-moment-glow" aria-hidden="true"></div>
    <div class="title-unlock-moment-card">
      <span class="title-unlock-moment-kicker"><i class="fa-solid fa-sparkles" aria-hidden="true"></i> إنجاز جديد</span>
      <span class="title-unlock-moment-icon">${renderTitleIcon(primary, 'title-unlock-moment-icon-art')}</span>
      <p>فتحت لقبًا جديدًا</p>
      <h2>${escapeHtml(primary.name)}</h2>
      <span class="title-unlock-moment-how">${escapeHtml(primary.how)}</span>
      ${titles.length > 1 ? `<small>و${titles.length - 1} لقب إضافي.</small>` : ''}
      <div class="title-unlock-moment-actions">
        <button type="button" class="title-unlock-use">استخدم اللقب</button>
        <button type="button" class="title-unlock-close">لاحقًا</button>
      </div>
    </div>`;
  const close = () => shell.remove();
  shell.querySelector('.title-unlock-use')?.addEventListener('click', () => {
    window.setActiveLootlinguaTitle?.(primary.id);
    close();
  });
  shell.querySelector('.title-unlock-close')?.addEventListener('click', close);
  document.body.append(shell);
  try { window.launchConfetti?.(); } catch (_) {}
  try { navigator.vibrate?.([35, 35, 75]); } catch (_) {}
  try { window.playUnlockSound?.(); } catch (_) {}
  requestAnimationFrame(() => shell.classList.add('is-visible'));
  shell.querySelector('.title-unlock-use')?.focus();
}

function evaluateTitleUnlocks(celebrate = false) {
  const run = () => evaluateTitleUnlocksFromData(celebrate);
  return typeof window.withWordMasterySnapshot === 'function' ? window.withWordMasterySnapshot(run) : run();
}

function evaluateTitleUnlocksFromData(celebrate = false) {
  const state = getTitleState();
  const unlocked = new Set(state.unlocked || []);
  const newly = [];
  TITLE_DEFS.forEach(def => {
    if (!unlocked.has(def.id) && def.unlocked()) {
      unlocked.add(def.id);
      state.lastUnlockedAt[def.id] = Date.now();
      newly.push(def);
    }
  });
  state.unlocked = [...unlocked];
  if (localStorage.getItem(ACTIVE_TITLE_KEY) &&
      localStorage.getItem(ACTIVE_TITLE_KEY) !== ACTIVE_TITLE_NONE &&
      !unlocked.has(localStorage.getItem(ACTIVE_TITLE_KEY))) {
    localStorage.removeItem(ACTIVE_TITLE_KEY);
  }
  if (newly.length) saveTitleState(state);
  if (newly.length && (celebrate || window.LootLinguaMotivation?.isLearningCommitActive?.()) && !isJsonImportBatchActive()) {
    showTitleUnlockMoment(newly);
  }
  renderTitlesGrid();
  syncHeroAvatar();
  return newly;
}

function renderTitlesGrid() {
  const grid = document.getElementById('titlesGrid');
  if (!grid) return;
  const state = getTitleState();
  const unlocked = new Set(state.unlocked || []);
  const unlockedCount = TITLE_DEFS.filter(def => unlocked.has(def.id)).length;
  const metrics = getTitleProgressMetrics();
  const progress = document.getElementById('titleProgressText');
  if (progress) progress.textContent = `فتحت ${unlockedCount} من ${TITLE_DEFS.length} ألقاب.`;
  grid.innerHTML = TITLE_DEFS.map(def => {
    const isUnlocked = unlocked.has(def.id);
    const cls = isUnlocked ? 'title-card unlocked' : 'title-card locked';
    const progressText = getTitleProgress(def, metrics);
    return `
      <article class="${cls}" title="${escapeHtml(def.how)}">
        <div class="title-icon">${renderTitleIcon(def)}</div>
        <div class="title-info">
          <h3>${escapeHtml(isUnlocked ? def.name : 'لقب مخفي')}</h3>
          <p>${escapeHtml(def.how)}</p>
          <span>${escapeHtml(progressText)}</span>
        </div>
      </article>`;
  }).join('');
}

function renderLootSummary() {
  const { state, ready, remaining } = getLootAvailability();
  const chest = document.getElementById('dailyLootChest');
  const status = document.getElementById('lootStatusText');
  const count = document.getElementById('lootCountdownText');
  const preview = document.getElementById('lootRewardPreview');
  const lockedXP = Number(state.lockedXP) || 0;
  if (chest) chest.classList.toggle('is-locked', lockedXP > 0 || !ready);
  const statusHtml = lockedXP > 0
    ? `<i class="fa-solid fa-lock" aria-hidden="true"></i> ${lockedXP} XP مقفولة`
    : (ready
      ? '<i class="fa-solid fa-box-open" aria-hidden="true"></i> الصندوق اليومي جاهز'
      : '<i class="fa-regular fa-clock" aria-hidden="true"></i> الصندوق يرجع بعد');
  if (status && status.innerHTML !== statusHtml) status.innerHTML = statusHtml;
  if (count) {
    const countHtml = lockedXP > 0
      ? `الإتقان: ${(state.lockMasteredWordIds || []).length}/${CHEST_MASTERED_WORDS_REQUIRED} <button type="button" class="mastery-help-btn" onclick="showMasteryHelp(event)" aria-label="ما معنى إتقان الكلمة؟"><i class="fa-solid fa-question" aria-hidden="true"></i></button> | الاختبارات: ${(state.lockHighAccuracyQuizIds || []).length}/2`
      : (ready ? 'افتحه الآن' : formatLootTime(remaining));
    if (count.innerHTML !== countHtml) count.innerHTML = countHtml;
  }
  if (preview) {
    const previewText = lockedXP > 0
      ? CHEST_XP_UNLOCK_TEXT
      : ready
      ? 'فيه XP عشوائي، ومعه فرصة نادرة لـ Streak Freeze. ثبّت ضغطتك وافتحه.'
      : `سلسلة صناديقك: ${state.streak || 0} يوم | Freeze عندك: ${getStreakFreezeCount()} | مجموع الفتحات: ${state.totalOpens || 0}`;
    if (preview.textContent !== previewText) preview.textContent = previewText;
  }
  const stats = document.getElementById('dailyLootStats');
  if (stats) stats.textContent = `سلسلة الصناديق: ${state.streak || 0} يوم · رصيد تجميد السلسلة: ${getStreakFreezeCount()}`;
  const nextDaily = document.getElementById('dailyLootNext');
  if (nextDaily) {
    nextDaily.hidden = !state.lastOpenAt;
    const status = remaining > 0
      ? `بعد ${formatLootTime(remaining)}${lockedXP > 0 ? ' · بانتظار تحرير XP السابقة' : ''}`
      : lockedXP > 0 ? `وصل موعده · حرّر ${lockedXP} XP من اليومي السابق لفتحه` : 'جاهز للفتح';
    const nextStatus = document.getElementById('dailyLootNextStatus');
    if (nextStatus.textContent !== status) nextStatus.textContent = status;
    const open = document.getElementById('dailyLootNextOpen');
    open.hidden = !ready;
  }
  return { ready, lockedXP, remaining };
}

function renderTreasureRoom() {
  evaluateTitleUnlocks(false);
  const summary = renderLootSummary();
  window.LootLinguaTreasure?.refresh?.();
  clearInterval(window.__lootCountdownTimer);
  window.__lootCountdownTimer = null;
  if (!summary?.remaining) return;
  window.__lootCountdownTimer = setInterval(() => {
    if (currentView !== 'treasure') {
      clearInterval(window.__lootCountdownTimer);
      window.__lootCountdownTimer = null;
      return;
    }
    const nextSummary = renderLootSummary();
    if (!nextSummary.remaining) {
      clearInterval(window.__lootCountdownTimer);
      window.__lootCountdownTimer = null;
    }
  }, 1000);
}

const viewScrollY = { personal: 0, worlds: 0, starred: 0, quiz: 0, treasure: 0 };

function saveCurrentViewScroll() {
  const key = isEditableDictionaryView() ? getActiveDictionaryStorageScope() : currentView;
  viewScrollY[key] = window.scrollY || window.pageYOffset || 0;
}

function restoreViewScroll(viewKey) {
  const targetY = viewScrollY[viewKey] || 0;
  requestAnimationFrame(() => {
    window.scrollTo({ top: targetY, behavior: 'auto' });
  });
}

// ═══════════════════════════════════════════════════════
function setTreasureMode(active) {
  document.body.classList.toggle('treasure-mode', Boolean(active));
  if (active) {
    closeSidebarIfOpen();
    document.getElementById('overlay')?.classList.remove('show');
  }
}

function setTreasureEntryVisible(visible) {
  document.body.classList.toggle('treasure-dock-visible', Boolean(visible));
  document.body.classList.toggle('legend-dock-visible', Boolean(visible));
  document.body.classList.remove('treasure-side-next-visible', 'treasure-side-back-visible');
  const dock = document.getElementById('legendDock') || document.getElementById('treasureDock');
  if (dock) dock.style.display = visible ? 'flex' : 'none';
}

function setTreasureDockActive(viewKey) {
  const dockKey = ['starred', 'custom-worlds'].includes(viewKey) ? 'worlds' : viewKey;
  const buttons = document.querySelectorAll('#legendDock .treasure-dock-btn, #treasureDock .treasure-dock-btn');
  buttons.forEach(btn => {
    btn.classList.remove('active', 'dock-tip-show');
    btn.removeAttribute('aria-current');
  });
  buttons.forEach(btn => {
    if (btn.dataset.dockView === dockKey) {
      btn.classList.add('active');
      btn.setAttribute('aria-current', 'page');
    }
  });
  if (document.activeElement?.classList?.contains('treasure-dock-btn')) {
    document.activeElement.blur();
  }
}

function unloadListForView(nextView) {
  const usesList = ['personal', 'starred'];
  if (!usesList.includes(nextView)) {
    const list = document.getElementById('list');
    if (list) list.innerHTML = '';
  }
}

function animateTreasureRoute(direction) {
  document.body.classList.remove('treasure-route-next', 'treasure-route-back');
  void document.body.offsetWidth;
  document.body.classList.add(direction === 'back' ? 'treasure-route-back' : 'treasure-route-next');
  clearTimeout(window.__treasureRouteTimer);
  window.__treasureRouteTimer = setTimeout(() => {
    document.body.classList.remove('treasure-route-next', 'treasure-route-back');
  }, 360);
}

const WORLDS_VIEWS = new Set(['worlds', 'starred', 'customWorld']);

function animateWorldsRoute(direction) {
  document.body.classList.remove('worlds-route-next', 'worlds-route-back');
  void document.body.offsetWidth;
  document.body.classList.add(direction === 'back' ? 'worlds-route-back' : 'worlds-route-next');
  clearTimeout(window.__worldsRouteTimer);
  window.__worldsRouteTimer = setTimeout(() => {
    document.body.classList.remove('worlds-route-next', 'worlds-route-back');
  }, 360);
}

function unloadPersonalListForTreasure() {
  const list = document.getElementById('list');
  if (list) list.innerHTML = '';
}

let appSwipeStartX = null;
let appSwipeStartY = null;
let appSwipeTracking = false;
let appSwipeHorizontal = false;
let appSwipeTargetView = null;

function isMobileSwipeDevice() {
  return window.matchMedia('(max-width: 768px)').matches;
}

function isAppSwipeNavigationAvailable() {
  if (window.__lootlinguaRunnerInputActive) return false;
  const dock = document.getElementById('legendDock');
  if (!dock || getComputedStyle(dock).display === 'none') return false;
  return document.body.classList.contains('legend-dock-visible') ||
    document.body.classList.contains('treasure-dock-visible');
}

function isSwipeBlockedTarget(target) {
  if (window.__lootlinguaRunnerInputActive) return true;
  if (!target?.closest) return false;
  return Boolean(target.closest([
    'input',
    'textarea',
    'select',
    '.legend-dock',
    '.legend-top-bar',
    '.custom-modal',
    '.profile-modal.open',
    '.sidebar.open',
    '.notif-hub',
    '.daily-quests-sheet.open',
    '.sound-btn',
    '.edit-btn',
    '.del-btn',
    '.star-btn',
    '.btn-add-mine',
    '.performance-level-slider'
  ].join(', ')));
}

function getSwipeTargetView(direction) {
  const view = currentView;
  const rightToLeftTargets = {
    personal: 'treasure',
    worlds: 'personal',
    starred: 'worlds',
    quiz: 'worlds'
  };
  const leftToRightTargets = {
    treasure: 'personal',
    personal: 'worlds',
    worlds: 'quiz',
    starred: 'quiz'
  };
  return direction === 'right-to-left' ? rightToLeftTargets[view] : leftToRightTargets[view];
}

function goToSwipeTarget(viewKey) {
  if (!viewKey || viewKey === currentView) return;
  if (viewKey === 'treasure') loadTreasureView();
  else if (viewKey === 'personal') loadPersonalDictionary();
  else if (viewKey === 'worlds') loadWorldsView();
  else if (viewKey === 'quiz') loadQuizView();
}

function resetAppSwipeState() {
  appSwipeStartX = null;
  appSwipeStartY = null;
  appSwipeTracking = false;
  appSwipeHorizontal = false;
  appSwipeTargetView = null;
}

function initTreasureSwipeNavigation() {
  if (window.__treasureSwipeReady) return;
  window.__treasureSwipeReady = true;
  document.addEventListener('touchstart', (event) => {
    if (!isMobileSwipeDevice()) return;
    if (event.touches?.length !== 1) return;
    if (!isAppSwipeNavigationAvailable()) return;
    if (isSwipeBlockedTarget(event.target)) return;
    const t = event.touches && event.touches[0];
    if (!t) return;
    appSwipeStartX = t.clientX;
    appSwipeStartY = t.clientY;
    appSwipeTracking = true;
    appSwipeHorizontal = false;
    appSwipeTargetView = null;
  }, { passive: true });
  document.addEventListener('touchmove', (event) => {
    if (!appSwipeTracking || appSwipeStartX == null || appSwipeStartY == null) return;
    const t = event.touches && event.touches[0];
    if (!t) return;
    const dx = t.clientX - appSwipeStartX;
    const dy = t.clientY - appSwipeStartY;
    if (!appSwipeHorizontal && Math.abs(dy) > 14 && Math.abs(dy) > Math.abs(dx) * 1.15) {
      resetAppSwipeState();
      return;
    }
    if (!appSwipeHorizontal && Math.abs(dx) > 18 && Math.abs(dx) > Math.abs(dy) * 1.25) {
      appSwipeHorizontal = true;
      appSwipeTargetView = getSwipeTargetView(dx < 0 ? 'right-to-left' : 'left-to-right');
    }
    if (appSwipeHorizontal) {
      const direction = dx < 0 ? 'right-to-left' : 'left-to-right';
      appSwipeTargetView = getSwipeTargetView(direction);
      if (appSwipeTargetView) event.preventDefault();
    }
  }, { passive: false });
  document.addEventListener('touchend', (event) => {
    if (!appSwipeTracking || appSwipeStartX == null || appSwipeStartY == null) return;
    const t = event.changedTouches && event.changedTouches[0];
    if (!t) {
      resetAppSwipeState();
      return;
    }
    const dx = t.clientX - appSwipeStartX;
    const dy = t.clientY - appSwipeStartY;
    const wasHorizontal = appSwipeHorizontal;
    const targetView = appSwipeTargetView || getSwipeTargetView(dx < 0 ? 'right-to-left' : 'left-to-right');
    resetAppSwipeState();
    if (!wasHorizontal || Math.abs(dx) < 46 || Math.abs(dx) < Math.abs(dy) * 1.15) return;
    goToSwipeTarget(targetView);
  }, { passive: true });
  document.addEventListener('touchcancel', resetAppSwipeState, { passive: true });
}

window.addEventListener('lootlingua:runner-input-active', resetAppSwipeState);
window.addEventListener('lootlingua:runner-input-inactive', resetAppSwipeState);

initTreasureSwipeNavigation();


window.playWordSound = function(word, event) {
  if (event) event.stopPropagation();
  if (!word || !('speechSynthesis' in window)) return;
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(String(word).trim());
  utterance.lang = 'en-US';
  utterance.rate = 0.9;
  const voice = window.speechSynthesis.getVoices().find((item) => item.lang.startsWith('en'));
  if (voice) utterance.voice = voice;
  window.speechSynthesis.speak(utterance);
};

function hideAllViewElements() {
  document.body.classList.remove('admin-mode');
  document.getElementById('personalControls').style.display = 'none';
  document.querySelector('.search-bar-row').style.display   = 'none';
  document.getElementById('selectionActionBar').hidden      = true;
  document.getElementById('bulkDeleteBar').style.display    = 'none';
  document.querySelector('.backup-zone').style.display      = 'none';
  document.getElementById('starredSearchBar').style.display = 'none';
  document.getElementById('quizView').style.display         = 'none';
  const treasureView = document.getElementById('treasureView');
  if (treasureView) treasureView.style.display = 'none';
  const worldsView = document.getElementById('worldsView');
  if (worldsView) worldsView.style.display = 'none';
  const adminView = document.getElementById('adminView');
  if (adminView) {
    adminView.hidden = true;
    adminView.style.display = 'none';
  }
  setTreasureEntryVisible(false);
  document.getElementById('list').style.display = 'none';
}


// ── Worlds Hub ──
const publishedContentState = {
  tab: 'published',
  route: { key: 'worlds', params: {} },
  worlds: [],
  world: null,
  rank: null,
  gate: null,
  ranks: [],
  gates: [],
  gatesByRank: new Map(),
  journey: null,
  activeJourney: null,
  activeJourneyDestination: null,
  levelPlacementOverviews: new Map(),
  journeyGraph: null,
  gateProgress: null,
  gateProgressById: new Map(),
  gateMasteryView: null,
  gateProgressUnsubscribe: null,
  masteryRefreshTimer: null,
  newGateWords: [],
  journeyAction: null,
  journeyError: null,
  placementBundle: null,
  placementPending: false,
  placementFeedback: null,
  placementFinalizationKey: '',
  levelPlacementBundle: null,
  levelPlacementPending: false,
  levelPlacementFeedback: null,
  levelPlacementReviewOpen: false,
  gateClearBundle: null,
  gateClearPending: false,
  gateClearFeedback: null,
  shownGateClearCelebrations: new Set(),
  shownRankCompletionCelebrations: new Set(),
  shownWorldCompletionCelebrations: new Set(),
  readinessTimer: null,
  wordPager: null,
  wordSnapshot: null,
  wordPageRequest: null,
  generation: 0,
  loading: false,
  error: null,
};

// Keep in-flight work independent from route DOM. A rerender clears the view state,
// but the task and its progress survive and can restore the counter on the new panel.
const publishedGateLoadTasks = new Map();

function publishedGateLoadTaskKey(syncOnly, world, rank, gate) {
  return JSON.stringify([
    String(window.auth?.currentUser?.uid || ''),
    String(world?.worldId || ''),
    String(rank?.rankId || ''),
    String(gate?.gateId || ''),
    syncOnly ? 'sync' : 'load',
  ]);
}

function canRecoverInterruptedGateLoad(progress) {
  if (progress?.loadedAt) return false;
  if (!progress?.status || progress.status === 'available') return true;
  return progress.status === 'cleared' &&
    progress.clearedBy === 'level-placement' &&
    progress.placementClearedWithoutLoad === true;
}

const WORLDS_TOUCH_TARGET_SELECTOR = [
  '.published-card',
  '.published-word-card',
  '.world-card',
  '.worlds-tab',
].join(', ');

function isCoarseWorldsPointer(event) {
  return event?.pointerType === 'touch' ||
    (event?.pointerType === 'pen' && window.matchMedia?.('(pointer: coarse)').matches);
}

function initWorldsTouchFeedback() {
  if (window.__worldsTouchFeedbackReady) return;
  const root = document.getElementById('worldsView');
  if (!root) return;
  window.__worldsTouchFeedbackReady = true;
  const activeTargets = new Map();

  root.addEventListener('pointerdown', (event) => {
    if (!isCoarseWorldsPointer(event)) return;
    const target = event.target.closest?.(WORLDS_TOUCH_TARGET_SELECTOR);
    if (!target || target.matches(':disabled')) return;
    target.classList.remove('is-touch-pop');
    target.classList.add('is-touch-pressed');
    activeTargets.set(event.pointerId, target);
    target.setPointerCapture?.(event.pointerId);
  }, { passive: true });

  const finishTouch = (event, shouldPop) => {
    const target = activeTargets.get(event.pointerId);
    if (!target) return;
    activeTargets.delete(event.pointerId);
    target.classList.remove('is-touch-pressed');
    if (!shouldPop || !target.isConnected) return;
    void target.offsetWidth;
    target.classList.add('is-touch-pop');
    clearTimeout(target.__worldsTouchPopTimer);
    target.__worldsTouchPopTimer = setTimeout(() => {
      target.classList.remove('is-touch-pop');
    }, 260);
  };

  root.addEventListener('pointerup', (event) => finishTouch(event, true), { passive: true });
  root.addEventListener('pointercancel', (event) => finishTouch(event, false), { passive: true });
  root.addEventListener('lostpointercapture', (event) => finishTouch(event, false), { passive: true });
}

initWorldsTouchFeedback();

function publishedRouteDepth(key) {
  return { worlds: 0, world: 1, rank: 2, gate: 3 }[key] ?? 0;
}

function animatePublishedRouteChange(nextKey) {
  const currentKey = publishedContentState.route?.key || 'worlds';
  if (currentKey === nextKey) return;
  animateWorldsRoute(
    publishedRouteDepth(nextKey) < publishedRouteDepth(currentKey) ? 'back' : 'next'
  );
}

function getPublishedContentApi() {
  const api = window.LootLinguaPublishedContent;
  if (!api) {
    const error = new Error('Published content API is unavailable.');
    error.code = 'published/unavailable';
    throw error;
  }
  return api;
}

function getJourneyContract() {
  const api = window.LootLinguaJourney;
  if (!api) {
    const error = new Error('Journey contract is unavailable.');
    error.code = 'journey/unavailable';
    throw error;
  }
  return api;
}

function getJourneyCloudApi() {
  const api = window.LootLinguaJourneyCloud;
  if (!api) {
    const error = new Error('Journey storage is unavailable.');
    error.code = 'journey/unavailable';
    throw error;
  }
  return api;
}

function getPlacementContract() {
  const api = window.LootLinguaPlacement;
  if (!api) {
    const error = new Error('Placement contract is unavailable.');
    error.code = 'placement/unavailable';
    throw error;
  }
  return api;
}

function getLevelPlacementContract() {
  const api = window.LootLinguaLevelPlacement;
  if (!api) {
    const error = new Error('Level Placement contract is unavailable.');
    error.code = 'level-placement/unavailable';
    throw error;
  }
  return api;
}

function setPublishedPlacementMode(active) {
  document.body.classList.toggle('published-placement-mode', Boolean(active));
  if (active) setTreasureEntryVisible(false);
}

function clearPublishedJourneyViewState(options) {
  clearTimeout(publishedContentState.readinessTimer);
  publishedContentState.readinessTimer = null;
  clearTimeout(publishedContentState.masteryRefreshTimer);
  publishedContentState.masteryRefreshTimer = null;
  if (typeof publishedContentState.gateProgressUnsubscribe === 'function') {
    publishedContentState.gateProgressUnsubscribe();
  }
  publishedContentState.gateProgressUnsubscribe = null;
  if (!options?.preserveJourney) {
    publishedContentState.journey = null;
    publishedContentState.activeJourney = null;
    publishedContentState.levelPlacementOverviews = new Map();
    publishedContentState.journeyGraph = null;
  }
  publishedContentState.activeJourneyDestination = null;
  publishedContentState.gateProgress = null;
  publishedContentState.gateProgressById = new Map();
  publishedContentState.gatesByRank = new Map();
  publishedContentState.gateMasteryView = null;
  publishedContentState.newGateWords = [];
  publishedContentState.journeyAction = null;
  publishedContentState.placementBundle = null;
  publishedContentState.placementPending = false;
  publishedContentState.placementFeedback = null;
  publishedContentState.placementFinalizationKey = '';
  publishedContentState.levelPlacementBundle = null;
  publishedContentState.levelPlacementPending = false;
  publishedContentState.levelPlacementFeedback = null;
  publishedContentState.levelPlacementReviewOpen = false;
  publishedContentState.gateClearBundle = null;
  publishedContentState.gateClearPending = false;
  publishedContentState.gateClearFeedback = null;
  if (options?.clearError) publishedContentState.journeyError = null;
  setPublishedPlacementMode(false);
}

async function readPublishedJourneyContext(worldId, options) {
  if (!window.auth?.currentUser) {
    return { journey: null, activeJourney: null };
  }
  const fallbackJourney = String(publishedContentState.journey?.worldId || '') ===
    String(worldId || '') ? publishedContentState.journey : null;
  const fallbackActiveJourney = publishedContentState.activeJourney;
  try {
    const api = getJourneyCloudApi();
    const reconciliation = options?.reconcile
      ? await api.reconcileLevelPlacementJourney(worldId, options)
      : null;
    const [journey, activeJourney] = await Promise.all([
      reconciliation ? Promise.resolve(reconciliation.journey) : api.getJourney(worldId, options),
      api.getActiveJourney(options),
    ]);
    return {
      journey,
      activeJourney,
      levelPlacementOverviews: reconciliation?.levelPlacementOverviews || null,
      graph: reconciliation?.graph || null,
      preserved: false,
    };
  } catch (error) {
    logPublishedContentError('journey-read', error);
    const retry = () => retryPublishedJourneyReconciliation(worldId);
    setPublishedJourneyError(error, 'journey-reconciliation', retry, worldId);
    return {
      journey: fallbackJourney || (window.LootLinguaCloudBackoff?.classify?.(error).temporary
        ? window.LootLinguaJourneyCloud?.cachedJourneyForLearning?.(worldId) : null),
      activeJourney: fallbackActiveJourney,
      levelPlacementOverviews: publishedContentState.levelPlacementOverviews,
      graph: publishedContentState.journeyGraph,
      preserved: true,
      error,
    };
  }
}

async function retryPublishedJourneyReconciliation(worldId) {
  try {
    const api = getJourneyCloudApi();
    const [reconciliation, activeJourney] = await Promise.all([
      api.reconcileLevelPlacementJourney(worldId, { force: true }),
      api.getActiveJourney({ force: true }),
    ]);
    publishedContentState.journey = reconciliation.journey;
    publishedContentState.activeJourney = activeJourney;
    publishedContentState.levelPlacementOverviews =
      reconciliation.levelPlacementOverviews || new Map();
    publishedContentState.journeyGraph = reconciliation.graph || null;
    clearPublishedJourneyError();
    rerenderPublishedRoute();
    return reconciliation;
  } catch (error) {
    const journeyError = setPublishedJourneyError(
      error,
      'journey-reconciliation',
      () => retryPublishedJourneyReconciliation(worldId),
      worldId
    );
    rerenderPublishedRoute();
    showToast(journeyError.text, 'danger', 4800);
    return null;
  }
}

async function readPublishedLevelPlacementOverviews(worldId, ranks, options) {
  if (!window.auth?.currentUser) return new Map();
  try {
    return await getJourneyCloudApi().getLevelPlacementOverviews(worldId, ranks, options);
  } catch (error) {
    logPublishedContentError('level-placement-overviews', error);
    return new Map();
  }
}

async function readActivePublishedJourney(options) {
  if (!window.auth?.currentUser) return null;
  try {
    return await getJourneyCloudApi().getActiveJourney(options);
  } catch (error) {
    logPublishedContentError('active-journey-read', error);
    return null;
  }
}

async function readPublishedAccountJourneyDestination(options) {
  if (!window.auth?.currentUser) {
    return {
      type: 'unavailable',
      classification: 'no-actionable-journey',
      journey: null,
      worldId: '',
    };
  }
  try {
    return await getJourneyCloudApi().resolveAccountJourneyDestination(options);
  } catch (error) {
    logPublishedContentError('account-journey-destination', error);
    throw error;
  }
}

async function readPublishedRankGateProgress(worldId, rankId, journey, options) {
  if (!journey || !window.auth?.currentUser) return new Map();
  try {
    return await getJourneyCloudApi().listRankGateProgress(worldId, rankId, options);
  } catch (error) {
    logPublishedContentError('gate-progress-list', error);
    return new Map();
  }
}

async function readPublishedGateProgress(worldId, rankId, gateId, journey, options) {
  if (!journey || !window.auth?.currentUser) return null;
  try {
    return await getJourneyCloudApi().getGateProgress(
      worldId,
      rankId,
      gateId,
      options
    );
  } catch (error) {
    logPublishedContentError('gate-progress-read', error);
    return null;
  }
}

function firstJourneyRank(ranks) {
  return getJourneyContract()
    .stableRankOrder(ranks)
    .find((rank) => getJourneyContract().canAccessRank(rank, null)) || null;
}

function publishedGateMasteryIndex(progress) {
  const index = new Map();
  const keys = Array.from(new Set(
    (progress?.loadedWordKeys || []).map(String).filter(Boolean)
  ));
  keys.forEach((wordKey) => {
    const state = window.getSharedWordMasteryByKey?.(wordKey);
    if (state) index.set(wordKey, state);
  });
  return index;
}

function publishedRankProgressView(rank, gates, journey, progressByGate, ranks) {
  const masteryByWordKey = new Map();
  (progressByGate instanceof Map ? [...progressByGate.values()] : [])
    .forEach((progress) => {
      publishedGateMasteryIndex(progress).forEach((state, wordKey) => {
        masteryByWordKey.set(wordKey, state);
      });
    });
  const level = getLevelPlacementContract().normalizeLevel(rank?.cefrLevel);
  const placementHistory = publishedContentState.levelPlacementOverviews.get(level)?.history || null;
  return getJourneyContract().deriveRankProgressView({
    rank,
    gates,
    progressByGate,
    journey,
    ranks,
    masteryByWordKey,
    placementHistory,
  });
}

function publishedWorldProgressView(world, ranks, journey) {
  const graph = publishedContentState.journeyGraph || {};
  const progressByRank = graph.progressByRank instanceof Map
    ? graph.progressByRank
    : new Map();
  const masteryByWordKey = new Map();
  progressByRank.forEach((progressByGate) => {
    if (!(progressByGate instanceof Map)) return;
    progressByGate.forEach((progress) => {
      publishedGateMasteryIndex(progress).forEach((state, wordKey) => {
        masteryByWordKey.set(wordKey, state);
      });
    });
  });
  const placementHistoryByRank = new Map();
  (Array.isArray(ranks) ? ranks : []).forEach((rank) => {
    const level = getLevelPlacementContract().normalizeLevel(rank?.cefrLevel);
    placementHistoryByRank.set(
      String(rank?.rankId || ''),
      publishedContentState.levelPlacementOverviews.get(level)?.history || null
    );
  });
  return getJourneyContract().deriveWorldProgressView({
    worldId: world?.worldId,
    journey,
    ranks,
    gatesByRank: graph.gatesByRank,
    progressByRank,
    masteryByWordKey,
    placementHistoryByRank,
  });
}

function publishedGateJourneyState(gate, rank, gates, ranks, journey, progress) {
  const contract = getJourneyContract();
  const orderedGates = contract.stableContentOrder(gates, 'gateId');
  const firstRank = firstJourneyRank(ranks);
  const firstGate = orderedGates[0] || null;
  const isFirstEligibleGate = Boolean(
    !journey &&
    firstRank &&
    firstGate &&
    String(firstRank.rankId) === String(rank?.rankId) &&
    String(firstGate.gateId) === String(gate?.gateId)
  );
  const progressionState = contract.getJourneyGateState(journey, progress, gate, {
    rank,
    isFirstEligibleGate,
  });
  return progressionState === 'locked'
    ? progressionState
    : contract.gatePresentationState(
      progress,
      progressionState,
      publishedGateMasteryIndex(progress)
    );
}

function canRevealPublishedGateWords(gateState, journey) {
  const adminState = typeof window.getLootLinguaAdminState === 'function'
    ? window.getLootLinguaAdminState()
    : null;
  if (adminState?.resolved && adminState.isAdmin) return true;
  return Boolean(journey && gateState !== 'locked');
}

function rerenderPublishedRoute() {
  const routeKey = publishedContentState.route?.key;
  if (routeKey === 'worlds' && publishedContentState.worlds.length) {
    renderPublishedWorlds(
      publishedContentState.worlds,
      publishedContentState.activeJourney,
      publishedContentState.activeJourneyDestination
    );
  } else if (routeKey === 'world' && publishedContentState.world) {
    renderPublishedRanks(
      publishedContentState.world,
      publishedContentState.ranks,
      publishedContentState.journey,
      publishedContentState.activeJourney
    );
  } else if (routeKey === 'rank' && publishedContentState.world && publishedContentState.rank) {
    renderPublishedGates(
      publishedContentState.world,
      publishedContentState.rank,
      publishedContentState.gates,
      publishedContentState.ranks,
      publishedContentState.journey,
      publishedContentState.activeJourney,
      publishedContentState.gateProgressById
    );
  } else if (
    routeKey === 'gate' &&
    !publishedContentState.gateClearBundle &&
    publishedContentState.world &&
    publishedContentState.rank &&
    publishedContentState.gate
  ) {
    renderPublishedGateWords(
      publishedContentState.world,
      publishedContentState.rank,
      publishedContentState.gate,
      publishedContentState.wordSnapshot
    );
  }
}

window.addEventListener('lootlingua:entry-state-ready', () => {
  if (currentView === 'worlds' && publishedContentState.tab === 'published') {
    rerenderPublishedRoute();
  }
});

function isPublishedGateRoute(worldId, rankId, gateId) {
  const params = publishedContentState.route?.params || {};
  return publishedContentState.route?.key === 'gate' &&
    String(params.worldId || '') === String(worldId || '') &&
    String(params.rankId || '') === String(rankId || '') &&
    String(params.gateId || '') === String(gateId || '');
}

function isCurrentPublishedGate(worldId, rankId, gateId, generation) {
  return generation === publishedContentState.generation &&
    isPublishedGateRoute(worldId, rankId, gateId);
}

async function refreshPublishedGateMasteryView(
  worldId,
  rankId,
  gateId,
  progress,
  generation,
  forceWords = false,
  options = {}
) {
  // Gate-progress snapshots can arrive once per linked word. During a load,
  // keep the in-memory state fresh but never rebuild the route mid-operation.
  if (!isCurrentPublishedGate(worldId, rankId, gateId, generation)) return false;
  if (!progress?.loadedAt) {
    publishedContentState.gateMasteryView = null;
    publishedContentState.newGateWords = [];
    if (!options.suppressRender) rerenderPublishedRoute();
    return true;
  }
  try {
    const view = await getJourneyCloudApi().getGateMasteryView(
      worldId,
      rankId,
      gateId,
      { progress, force: forceWords }
    );
    if (!isCurrentPublishedGate(worldId, rankId, gateId, generation)) return false;
    publishedContentState.gateMasteryView = view;
    publishedContentState.newGateWords = view.newContentWords || [];
    // Rerendering is safe during a load: the pending action owns the spinner and counter.
    if (!options.suppressRender) rerenderPublishedRoute();
    return true;
  } catch (error) {
    logPublishedContentError('gate-mastery-view', error);
    return false;
  }
}

function watchPublishedGateProgress(worldId, rankId, gateId, initialProgress, generation) {
  if (!window.auth?.currentUser) return;
  if (typeof publishedContentState.gateProgressUnsubscribe === 'function') {
    publishedContentState.gateProgressUnsubscribe();
  }
  try {
    let firstSnapshot = true;
    publishedContentState.gateProgressUnsubscribe = getJourneyCloudApi().subscribeGateProgress(
      worldId,
      rankId,
      gateId,
      (progress) => {
        if (!isCurrentPublishedGate(worldId, rankId, gateId, generation)) return;
        publishedContentState.gateProgress = progress || initialProgress || null;
        if (progress) publishedContentState.gateProgressById.set(String(gateId), progress);
        activePublishedGatePicker?.syncTrainingLocks();
        const forceWords = firstSnapshot;
        firstSnapshot = false;
        // Keep the cloud listener live during a load; its rerender is safe now
        // because journeyAction retains the real per-word completion counter.
        refreshPublishedGateMasteryView(
          worldId,
          rankId,
          gateId,
          publishedContentState.gateProgress,
          generation,
          forceWords
        );
      },
      (error) => logPublishedContentError('gate-progress-listener', error)
    );
  } catch (error) {
    logPublishedContentError('gate-progress-listener', error);
    refreshPublishedGateMasteryView(
      worldId,
      rankId,
      gateId,
      initialProgress,
      generation
    );
  }
}

function requestJourneySignIn(intent) {
  const entryController = window.LootLinguaEntryExperienceController;
  if (entryController?.requestJourneyAuth) {
    const pending = entryController.requestJourneyAuth(intent);
    if (pending) return pending;
  }
  showToast('تعذّر تجهيز رحلة الضيف الآن. حاول مرة ثانية.', 'warning', 4200);
  return null;
}

async function resumePendingJourneyIntent(intent, world) {
  const action = String(intent?.action || '');
  if (!world || String(world.worldId || '') !== String(intent?.worldId || '')) {
    throw new Error('Pending Journey intent no longer matches the published world.');
  }
  const previousError = publishedContentState.journeyError;
  if (currentView !== 'worlds' || publishedContentState.tab !== 'published' ||
      publishedContentState.route?.params?.worldId !== world.worldId) {
    const opening = window.openPublishedWorld(world.worldId);
    const navigation = window.__dictionaryNavigationGeneration;
    await opening;
    if (currentView !== 'worlds' || navigation !== window.__dictionaryNavigationGeneration) return { restored: false };
  }
  let result;
  if (action === 'start-journey') result = await startOrResumePublishedJourney(world);
  else if (action === 'begin-journey-from-start') result = await beginPublishedJourneyFromStart(world);
  else if (action === 'start-placement') result = await beginPublishedPlacement(world);
  if (action === 'start-level-placement') {
    result = await beginPublishedLevelPlacement(world, intent.cefrLevel);
  } else if (!['start-journey', 'begin-journey-from-start', 'start-placement'].includes(action)) {
    throw new Error('Unsupported pending Journey intent.');
  }
  const nextError = publishedContentState.journeyError;
  if (nextError && nextError !== previousError) {
    throw nextError.error || Object.assign(new Error(nextError.text || 'Journey restore failed.'), {
      code: nextError.code || 'journey/restore-failed',
    });
  }
  return { restored: result != null || (action === 'start-journey' && publishedContentState.journeyAction?.type === 'choose-start'), result };
}

Object.defineProperty(window, 'LootLinguaJourneyEntryActions', {
  value: Object.freeze({ resumePendingIntent: resumePendingJourneyIntent }),
  configurable: false,
  enumerable: true,
  writable: false,
});

function publishedJourneyErrorText(error) {
  const code = String(error?.code || '');
  const operation = String(error?.operation || '');
  if (operation === 'start-new-ranks-placement') {
    return 'تعذر بدء اختبار المحتوى الجديد. لم يتم تغيير تقدمك.';
  }
  if ([
    'journey-reconciliation',
    'progression-unlock',
  ].includes(operation)) {
    return 'تعذر تحديث تقدم العالم. لم يتم تغيير تقدمك.';
  }
  if (operation === 'apply-level-placement-result' || operation === 'apply-placement-outcome') {
    return 'تم حفظ إجاباتك، لكن تعذر تثبيت نتيجة الاختبار. أعد المحاولة.';
  }
  if (
    operation === 'save-level-placement-words' ||
    operation === 'save-level-placement-word-receipt'
  ) {
    return 'تم حفظ نتيجة الاختبار وتقدم الرحلة، لكن تعذر حفظ كلمات الاختبار. أعد محاولة الكلمات فقط.';
  }
  if (
    (code === 'permission-denied' || code === 'firestore/permission-denied') &&
    (
      operation === 'save-placement-gate-result' ||
      operation === 'complete-placement-session' ||
      operation === 'advance-placement-journey'
    )
  ) {
    return 'أضيفت الكلمات، لكن تعذر حفظ نتيجة الاختبار وتقدم الرحلة.';
  }
  if (
    (code === 'permission-denied' || code === 'firestore/permission-denied') &&
    operation === 'save-placement-answer'
  ) {
    return 'تعذر تثبيت إجابتك الأخيرة. أعد محاولة الحفظ.';
  }
  const messages = {
    'journey/sign-in-required': 'سجّل دخولك أولًا لبدء الرحلة.',
    'journey/rank-locked': 'لا توجد بوابة متاحة لبدء الرحلة.',
    'journey/gate-locked': 'البوابة الأولى مقفلة من إعدادات المحتوى.',
    'journey/not-active': 'فعّل هذه الرحلة أولًا ثم أعد المحاولة.',
    'placement/choice-required': 'اختر اختبار تحديد المستوى أو ابدأ من البداية.',
    'placement/content-changed': 'تغيّرت كلمات البوابة. ألغِ الاختبار وابدأ من البداية.',
    'placement/gate-load-incomplete': 'لم يكتمل تحميل كلمات البوابة. أعد المحاولة.',
    'level-placement/locked': 'أكمل المستوى السابق قبل بدء هذا الاختبار.',
    'level-placement/legacy-active': 'لديك اختبار بوابة قديم غير مكتمل. أكمله أو ألغِه أولًا.',
    'level-placement/no-words': 'لا توجد كلمات كافية لبناء اختبار هذا المستوى.',
    'level-placement/session-active': 'لديك اختبار مستوى نشط بالفعل.',
    'journey/no-published-words': 'لا توجد كلمات منشورة في هذه البوابة لتحميلها.',
  };
  if (
    (code === 'permission-denied' || code === 'firestore/permission-denied') &&
    ['load-gate-words', 'sync-gate-words', 'link-published-word'].includes(operation)
  ) {
    return 'تعذر حفظ كلمات الرحلة في حسابك. أعد المحاولة.';
  }
  return messages[error?.code] || 'تعذر إكمال العملية الآن. أعد المحاولة.';
}

function setPublishedJourneyError(error, operation, retry, worldId) {
  const resolvedOperation = String(error?.operation || operation || 'journey');
  const journeyError = {
    code: String(error?.code || 'journey/operation-failed'),
    message: String(error?.message || 'Journey operation failed.'),
    stack: String(error?.stack || ''),
    operation: resolvedOperation,
    worldId: String(
      worldId ||
      publishedContentState.world?.worldId ||
      publishedContentState.journey?.worldId ||
      ''
    ),
    text: publishedJourneyErrorText({
      code: error?.code,
      operation: resolvedOperation,
    }),
    retry: typeof retry === 'function' ? retry : null,
  };
  publishedContentState.journeyError = journeyError;
  return journeyError;
}

function clearPublishedJourneyError() {
  publishedContentState.journeyError = null;
}

function currentPublishedJourneyError(worldId) {
  const error = publishedContentState.journeyError;
  if (!error) return null;
  if (!error.worldId || String(error.worldId) === String(worldId || '')) return error;
  return null;
}

async function retryPublishedJourneyError() {
  const error = publishedContentState.journeyError;
  if (!error?.retry) return;
  const retry = error.retry;
  clearPublishedJourneyError();
  await retry();
}

async function openPublishedJourneyDestination(worldId, options) {
  const destination = await getJourneyCloudApi().resolveAccountJourneyDestination({
    force: options?.force === true,
    resumePausedLevelPlacement: options?.resumePausedLevelPlacement === true,
  });
  if (options?.isCurrent?.() === false) return null;
  const destinationWorldId = String(destination.worldId || worldId || '');
  publishedContentState.activeJourneyDestination = destination;
  if (destination.type === 'level-placement') {
    return showPublishedLevelPlacementResume(destinationWorldId);
  }
  if (destination.type === 'level-placement-result' && destination.requiresApply) {
    try {
      const bundle = await getJourneyCloudApi().applyPlacementOutcome(
        destinationWorldId,
        destination.session.assessmentId
      );
      if (options?.isCurrent?.() === false) return null;
      publishedContentState.levelPlacementBundle = bundle;
      publishedContentState.journey = bundle.journey;
      publishedContentState.activeJourney = bundle.journey;
      clearPublishedJourneyError();
      renderPublishedLevelPlacementResult(bundle);
      return { ...destination, applied: true, bundle };
    } catch (error) {
      if (options?.isCurrent?.() === false) return null;
      const journeyError = setPublishedJourneyError(
        error,
        'apply-level-placement-result',
        () => openPublishedJourneyDestination(destinationWorldId, options),
        destinationWorldId
      );
      rerenderPublishedRoute();
      showToast(journeyError.text, 'danger', 5200);
      return { ...destination, error };
    }
  }
  if (destination.type === 'placement') {
    return showPublishedPlacementResume(destinationWorldId);
  }
  if (destination.type === 'new-rank-assessment') {
    window.openPublishedRank(destinationWorldId, destination.rank.rankId);
    return destination;
  }
  if (destination.type === 'gate' || destination.type === 'gate-clear') {
    if (options?.guidePlacement) window.LootLinguaGuidedFirstJourney?.placementGate?.({
      worldId: destinationWorldId, rankId: destination.rank.rankId, gateId: destination.gate.gateId,
    });
    window.openPublishedGate(
      destinationWorldId,
      destination.rank.rankId,
      destination.gate.gateId
    );
    return destination;
  }
  if (destination.type === 'completed-current-content') {
    window.openPublishedWorldsRoot();
    return destination;
  }
  if (options?.guidePlacement && destinationWorldId) {
    await window.openPublishedWorld(destinationWorldId);
    return destination;
  }
  await loadPublishedWorlds({ force: true });
  return destination;
}

async function startOrResumePublishedJourney(world) {
  if (!window.auth?.currentUser) {
    requestJourneySignIn({ action: 'start-journey', worldId: world?.worldId, source: 'world' });
    return null;
  }
  const owner = window.auth.currentUser.uid;
  const generation = window.__dictionaryNavigationGeneration;
  const activeJourney = publishedContentState.activeJourney ||
    await getJourneyCloudApi().getActiveJourney();
  if (
    activeJourney &&
    String(activeJourney.worldId) !== String(world.worldId) &&
    !window.confirm('لديك رحلة نشطة في عالم آخر. هل تريد تبديل الرحلة النشطة؟')
  ) {
    return null;
  }

  const journey = (publishedContentState.journey?.worldId === world.worldId && publishedContentState.journey) ||
    await getJourneyCloudApi().getJourney(world.worldId, { force: true });
  if (owner !== window.auth?.currentUser?.uid || generation !== window.__dictionaryNavigationGeneration) return null;
  if (!journey || journey.placementStatus === 'not-started') {
    publishedContentState.journeyAction = { type: 'choose-start', pending: false };
    rerenderPublishedRoute();
    return null;
  }
  publishedContentState.journeyAction = { type: 'start', pending: true };
  rerenderPublishedRoute();
  try {
    const api = getJourneyCloudApi();
    const sameActiveWorld = activeJourney &&
      String(activeJourney.worldId) === String(world.worldId) &&
      String(activeJourney.status || publishedContentState.journey?.status || '') === 'active';
    const resumed = sameActiveWorld
      ? (publishedContentState.journey || activeJourney)
      : (activeJourney && String(activeJourney.worldId) !== String(world.worldId)
        ? await api.switchActiveJourney(world.worldId)
        : await api.startJourney(world.worldId));
    if (window.auth?.currentUser?.uid !== owner) return null;
    window.LootLinguaGuidedFirstJourney?.journeyStarted?.(resumed);
    if (generation !== window.__dictionaryNavigationGeneration) return resumed;
    publishedContentState.journey = resumed;
    publishedContentState.activeJourney = resumed;
    publishedContentState.journeyAction = null;
    clearPublishedJourneyError();
    const guide = window.LootLinguaGuidedFirstJourney?.getState?.();
    const continuingWithoutTest = guide?.worldId === resumed.worldId && guide.placementStage === 'continue';
    await openPublishedJourneyDestination(resumed.worldId, {
      resumePausedLevelPlacement: !continuingWithoutTest,
      guidePlacement: continuingWithoutTest,
      isCurrent: () => generation === window.__dictionaryNavigationGeneration && owner === window.auth?.currentUser?.uid,
    });
    return resumed;
  } catch (error) {
    const journeyError = setPublishedJourneyError(
      error,
      'start-journey',
      () => startOrResumePublishedJourney(world),
      world.worldId
    );
    publishedContentState.journeyAction = {
      type: 'start',
      pending: false,
    };
    rerenderPublishedRoute();
    showToast(journeyError.text, 'danger', 4800);
    return null;
  }
}

async function beginPublishedJourneyFromStart(world) {
  if (!window.auth?.currentUser) {
    requestJourneySignIn({ action: 'begin-journey-from-start', worldId: world?.worldId, source: 'world' });
    return null;
  }
  const owner = window.auth.currentUser.uid;
  const generation = window.__dictionaryNavigationGeneration;
  const activeJourney = publishedContentState.activeJourney ||
    await getJourneyCloudApi().getActiveJourney();
  if (owner !== window.auth?.currentUser?.uid || generation !== window.__dictionaryNavigationGeneration) return null;
  if (
    activeJourney &&
    String(activeJourney.worldId) !== String(world.worldId) &&
    !window.confirm('لديك رحلة نشطة في عالم آخر. هل تريد تبديل الرحلة النشطة؟')
  ) {
    return null;
  }
  publishedContentState.journeyAction = { type: 'beginning', pending: true };
  rerenderPublishedRoute();
  try {
    const journey = await getJourneyCloudApi().beginJourneyFromStart(world.worldId);
    if (window.auth?.currentUser?.uid !== owner) return null;
    window.LootLinguaGuidedFirstJourney?.journeyStarted?.(journey);
    if (generation !== window.__dictionaryNavigationGeneration) return journey;
    publishedContentState.journey = journey;
    publishedContentState.activeJourney = journey;
    publishedContentState.journeyAction = null;
    clearPublishedJourneyError();
    showToast('بدأت رحلتك من البوابة الأولى.', 'success', 3600);
    window.openPublishedGate(
      journey.worldId,
      journey.activeRankId,
      journey.activeGateId
    );
    return journey;
  } catch (error) {
    const journeyError = setPublishedJourneyError(
      error,
      'begin-journey-from-start',
      () => beginPublishedJourneyFromStart(world),
      world.worldId
    );
    publishedContentState.journeyAction = {
      type: 'beginning',
      pending: false,
    };
    rerenderPublishedRoute();
    showToast(journeyError.text, 'danger', 4800);
    return null;
  }
}

async function beginPublishedPlacement(world) {
  if (!window.auth?.currentUser) {
    requestJourneySignIn({ action: 'start-placement', worldId: world?.worldId, source: 'placement' });
    return null;
  }
  const activeJourney = publishedContentState.activeJourney ||
    await getJourneyCloudApi().getActiveJourney();
  if (
    activeJourney &&
    String(activeJourney.worldId) !== String(world.worldId) &&
    !window.confirm('لديك رحلة نشطة في عالم آخر. هل تريد تبديل الرحلة النشطة؟')
  ) {
    return null;
  }
  publishedContentState.journeyAction = { type: 'placement-start', pending: true };
  rerenderPublishedRoute();
  try {
    const bundle = await getJourneyCloudApi().startPlacement(world.worldId);
    publishedContentState.journey = bundle.journey;
    publishedContentState.activeJourney = bundle.journey;
    publishedContentState.journeyAction = null;
    clearPublishedJourneyError();
    renderPublishedPlacementAssessment(bundle);
    return bundle;
  } catch (error) {
    const journeyError = setPublishedJourneyError(
      error,
      'start-placement',
      () => beginPublishedPlacement(world),
      world.worldId
    );
    publishedContentState.journeyAction = {
      type: 'placement-start',
      pending: false,
    };
    rerenderPublishedRoute();
    showToast(journeyError.text, 'danger', 4800);
    return null;
  }
}

function publishedLevelState(cefrLevel, journey) {
  const level = getLevelPlacementContract().normalizeLevel(cefrLevel);
  if (level === 'unclassified') return 'unclassified';
  if (
    String(journey?.activeLevelPlacementCefrLevel || '') === level &&
    ['active', 'awaiting-decision', 'paused'].includes(journey?.levelPlacementStatus)
  ) return 'in-progress';
  const overview = publishedContentState.levelPlacementOverviews.get(level);
  if (overview?.history && overview.unassessedRankIds?.length) return 'new-content';
  if ((journey?.passedCefrLevels || []).includes(level)) return 'passed';
  if ((journey?.partialCefrLevels || []).includes(level)) return 'partially-passed';
  return getLevelPlacementContract().canStartLevelPlacement(level, journey)
    ? 'available'
    : 'locked';
}

async function beginPublishedLevelPlacement(world, cefrLevel) {
  if (!window.auth?.currentUser) {
    requestJourneySignIn({
      action: 'start-level-placement',
      worldId: world?.worldId,
      cefrLevel,
      source: 'placement',
    });
    return null;
  }
  if (publishedContentState.levelPlacementPending) return null;
  const resultView = publishedViewRoot()?.querySelector('.published-level-placement-result');
  if (resultView) resultView.querySelectorAll('[data-guide-placement-destination] button').forEach((button) => { button.disabled = true; });
  const owner = window.auth.currentUser.uid;
  const generation = window.__dictionaryNavigationGeneration;
  publishedContentState.levelPlacementPending = true;
  if (!resultView) rerenderPublishedRoute();
  try {
    const bundle = await getJourneyCloudApi().startLevelPlacement(
      world.worldId,
      cefrLevel
    );
    if (window.auth?.currentUser?.uid !== owner) return null;
    window.LootLinguaGuidedFirstJourney?.journeyStarted?.(bundle.journey);
    window.LootLinguaGuidedFirstJourney?.setPlacement?.({
      worldId: world.worldId, placementStage: 'assessment', placementLevel: bundle.session.cefrLevel,
      assessmentId: bundle.session.assessmentId,
    });
    if (generation !== window.__dictionaryNavigationGeneration) return bundle;
    publishedContentState.levelPlacementPending = false;
    publishedContentState.levelPlacementBundle = bundle;
    publishedContentState.journey = bundle.journey;
    publishedContentState.activeJourney = bundle.journey;
    clearPublishedJourneyError();
    renderPublishedLevelPlacementAssessment(bundle);
    return bundle;
  } catch (error) {
    if (window.auth?.currentUser?.uid !== owner || generation !== window.__dictionaryNavigationGeneration) return null;
    publishedContentState.levelPlacementPending = false;
    const overview = publishedContentState.levelPlacementOverviews.get(
      getLevelPlacementContract().normalizeLevel(cefrLevel)
    );
    const operation = overview?.history && overview.unassessedRankIds?.length
      ? 'start-new-ranks-placement'
      : 'start-level-placement';
    const journeyError = setPublishedJourneyError(
      error,
      operation,
      () => beginPublishedLevelPlacement(world, cefrLevel),
      world.worldId
    );
    if (resultView?.isConnected) resultView.querySelectorAll('[data-guide-placement-destination] button').forEach((button) => { button.disabled = false; });
    else rerenderPublishedRoute();
    showToast(journeyError.text, 'danger', 4800);
    return null;
  }
}

async function maybeRenderPublishedLevelPlacementResume(journey, generation) {
  const pending = window.LootLinguaJourneyCloud?.readPendingLevelPlacement?.(journey?.worldId || publishedContentState.route?.params?.worldId);
  if (pending) {
    if (generation === publishedContentState.generation) renderPublishedLevelPlacementAssessment(pending);
    return true;
  }
  const placement = getLevelPlacementContract();
  if (!placement.shouldResumeLevelPlacement(null, journey)) return false;
  try {
    const bundle = await getJourneyCloudApi().resumeLevelPlacement(journey.worldId);
    if (generation !== publishedContentState.generation) return true;
    if (!placement.shouldResumeLevelPlacement(bundle.session, bundle.journey)) return false;
    publishedContentState.levelPlacementBundle = bundle;
    renderPublishedLevelPlacementResumePrompt(bundle);
    return true;
  } catch (error) {
    if (generation !== publishedContentState.generation) return true;
    setPublishedJourneyError(
      error,
      'resume-level-placement',
      () => showPublishedLevelPlacementResume(journey.worldId),
      journey.worldId
    );
    return false;
  }
}

async function showPublishedLevelPlacementResume(worldId) {
  try {
    const bundle = await getJourneyCloudApi().resumeLevelPlacement(worldId);
    publishedContentState.levelPlacementBundle = bundle;
    if (bundle.session.status === 'active' || bundle.session.status === 'paused') {
      renderPublishedLevelPlacementResumePrompt(bundle);
    } else renderPublishedLevelPlacementResult(bundle);
    return bundle;
  } catch (error) {
    setPublishedJourneyError(
      error,
      'resume-level-placement',
      () => showPublishedLevelPlacementResume(worldId),
      worldId
    );
    rerenderPublishedRoute();
    return null;
  }
}

async function showPublishedLevelPlacementResult(worldId, assessmentId) {
  const generation = window.__dictionaryNavigationGeneration;
  const owner = window.auth?.currentUser?.uid;
  try {
    const bundle = await getJourneyCloudApi().getLevelPlacementResult(
      worldId,
      assessmentId,
      { force: true }
    );
    if (owner !== window.auth?.currentUser?.uid || generation !== window.__dictionaryNavigationGeneration) return null;
    if (bundle.session.status !== 'completed' || bundle.session.resultApplied !== true) return null;
    publishedContentState.levelPlacementBundle = bundle;
    publishedContentState.journey = bundle.journey;
    renderPublishedLevelPlacementResult(bundle);
    return bundle;
  } catch (error) {
    showToast(publishedJourneyErrorText(error), 'danger', 5200);
    return null;
  }
}

async function continuePublishedLevelPlacement(bundle) {
  if (publishedContentState.levelPlacementPending) return null;
  if (bundle.session.status !== 'paused') {
    renderPublishedLevelPlacementAssessment(bundle);
    return bundle;
  }
  const generation = window.__dictionaryNavigationGeneration;
  const owner = window.auth?.currentUser?.uid;
  const isCurrent = () => generation === window.__dictionaryNavigationGeneration && owner === window.auth?.currentUser?.uid;
  publishedContentState.levelPlacementPending = true;
  try {
    const next = await getJourneyCloudApi().continueLevelPlacement(bundle.journey.worldId);
    if (!isCurrent()) return null;
    publishedContentState.levelPlacementPending = false;
    publishedContentState.levelPlacementBundle = next;
    publishedContentState.journey = next.journey;
    publishedContentState.activeJourney = next.journey;
    if (next.session.status === 'active') renderPublishedLevelPlacementAssessment(next);
    else renderPublishedLevelPlacementResult(next);
    return next;
  } catch (error) {
    if (!isCurrent()) return null;
    showToast(publishedJourneyErrorText(error), 'danger', 5200);
    renderPublishedLevelPlacementResumePrompt(bundle);
    return null;
  } finally {
    if (isCurrent()) publishedContentState.levelPlacementPending = false;
  }
}

function renderPublishedLevelPlacementResumePrompt(bundle) {
  const root = publishedViewRoot();
  if (!root) return;
  setPublishedPlacementMode(false);
  const session = bundle.session;
  const section = publishedElement('section', 'published-placement-resume published-level-placement-resume');
  const icon = publishedElement('span', 'published-placement-resume-icon');
  icon.append(publishedIcon('fa-solid fa-chart-line'));
  const copy = publishedElement('div', 'published-placement-resume-copy');
  copy.append(
    publishedElement('strong', '', 'لديك اختبار مستوى غير مكتمل'),
    publishedElement(
      'p',
      '',
      `${session.cefrLevel} · السؤال ${Number(session.currentQuestionIndex) + 1} من ${session.orderedQuestionIds.length}`
    )
  );
  const actions = publishedElement('div', 'published-placement-resume-actions');
  actions.append(
    publishedButton(
      'متابعة الاختبار',
      'published-action-btn published-placement-primary',
      () => continuePublishedLevelPlacement(bundle),
      'fa-solid fa-play'
    ),
    publishedButton(
      'إلغاء الاختبار',
      'published-action-btn published-placement-secondary',
      () => abandonPublishedLevelPlacement(bundle),
      'fa-solid fa-xmark'
    ),
    publishedButton(
      'العودة للبوابات',
      'published-action-btn published-placement-secondary',
      () => void stopPublishedLevelPlacement(bundle),
      'fa-solid fa-arrow-right'
    )
  );
  section.append(icon, copy, actions);
  root.replaceChildren(section);
  window.LootLinguaGuidedFirstJourney?.applyRoute?.({ type: 'placement-resume', worldId: bundle.journey.worldId, root });
}

function renderPublishedLevelPlacementAssessment(bundle) {
  const root = publishedViewRoot();
  if (!root) return;
  const session = bundle.session;
  if (bundle.pendingCloud && session.status !== 'active') {
    setPublishedPlacementMode(true);
    publishedContentState.levelPlacementBundle = bundle;
    const section = publishedElement('section', 'published-placement-view published-level-placement-view');
    section.append(
      publishedElement('h2', '', 'إجابات اختبار المستوى محفوظة'),
      publishedElement('p', '', 'النتيجة بانتظار الاعتماد السحابي. يمكنك متابعة التعلّم على المحتوى المتاح.'),
      publishedButton('العودة إلى العوالم', 'published-action-btn', () => window.openPublishedWorldsRoot()),
    );
    root.replaceChildren(section);
    return;
  }
  if (session.status !== 'active') {
    renderPublishedLevelPlacementResult(bundle);
    return;
  }
  const question = getLevelPlacementContract().buildQuestion(session);
  if (!question) {
    renderPublishedLevelPlacementResult(bundle);
    return;
  }
  setPublishedPlacementMode(true);
  if (publishedContentState.route?.key === 'world' && publishedContentState.route.params?.assessmentId) {
    delete publishedContentState.route.params.assessmentId;
    setPublishedContentRoute('world', { worldId: bundle.journey.worldId }, { replace: true });
  }
  window.LootLinguaGuidedFirstJourney?.applyRoute?.({ type: 'assessment', worldId: bundle.journey.worldId, root });
  publishedContentState.levelPlacementBundle = bundle;
  const feedback = publishedContentState.levelPlacementFeedback;
  const pending = publishedContentState.levelPlacementPending;
  const section = publishedElement('section', 'published-placement-view published-level-placement-view');
  const top = publishedElement('header', 'published-placement-top');
  const identity = publishedElement('div', 'published-placement-identity');
  identity.append(
    publishedElement('small', '', bundle.world.title || 'العالم'),
    publishedElement('strong', '', `اختبار مستوى ${session.cefrLevel}`),
    publishedElement('span', '', 'اختبار مختصر عبر بوابات المستوى')
  );
  const exit = publishedElement('button', 'published-placement-exit');
  exit.type = 'button';
  exit.title = 'الخروج من اختبار المستوى';
  exit.setAttribute('aria-label', 'الخروج من اختبار المستوى');
  exit.append(publishedIcon('fa-solid fa-xmark'));
  exit.addEventListener('click', () => renderPublishedLevelPlacementExit(bundle));
  top.append(identity, exit);

  const progress = publishedElement('div', 'published-placement-progress');
  const progressLabel = publishedElement('span', 'published-placement-progress-label');
  progressLabel.append(
    publishedElement('strong', '', `${question.questionNumber} / ${question.totalQuestions}`),
    publishedElement('small', '', session.adaptiveRound ? 'جولة التحديد الإضافية' : 'السؤال الحالي')
  );
  const track = publishedElement('span', 'published-placement-progress-track');
  const fill = publishedElement('span', 'published-placement-progress-fill');
  fill.style.width = `${Math.max(4, (session.currentQuestionIndex / question.totalQuestions) * 100)}%`;
  track.append(fill);
  progress.append(progressLabel, track);

  const questionBox = publishedElement('div', 'published-placement-question');
  questionBox.append(
    publishedElement('small', '', 'اختر المعنى الصحيح'),
    publishedElement('h3', '', question.prompt)
  );
  questionBox.querySelector('h3')?.setAttribute('dir', 'ltr');
  const options = publishedElement('div', 'published-placement-options');
  question.options.forEach((option, index) => {
    const button = publishedElement('button', 'published-placement-option');
    button.type = 'button';
    button.disabled = pending || Boolean(feedback);
    button.append(
      publishedElement('span', 'published-placement-option-key', String(index + 1)),
      publishedElement('span', 'published-placement-option-text', option.text)
    );
    if (feedback) {
      const isCorrect = option.questionId === question.questionId;
      const isSelected = option.questionId === feedback.selectedId;
      if (isCorrect) button.classList.add('is-correct');
      if (isSelected && !isCorrect) button.classList.add('is-incorrect');
    }
    button.addEventListener('click', () => submitPublishedLevelPlacementAnswer(
      bundle,
      question,
      option.questionId
    ));
    options.append(button);
  });
  const feedbackText = publishedElement(
    'p',
    'published-placement-feedback',
    feedback ? (feedback.correct ? 'إجابة صحيحة.' : 'تم تثبيت الإجابة.') : ''
  );
  feedbackText.setAttribute('aria-live', 'polite');
  section.append(top, progress, questionBox, options, feedbackText);
  root.replaceChildren(section);
}

async function submitPublishedLevelPlacementAnswer(bundle, question, selectedId) {
  if (publishedContentState.levelPlacementPending || publishedContentState.levelPlacementFeedback) return;
  const correct = String(selectedId) === String(question.questionId);
  const owner = window.auth?.currentUser?.uid;
  const generation = window.__dictionaryNavigationGeneration;
  const current = () => owner === window.auth?.currentUser?.uid && generation === window.__dictionaryNavigationGeneration;
  const cloud = getJourneyCloudApi();
  const backoff = window.LootLinguaCloudBackoff;
  const saveLocally = () => {
    const draft = cloud.stageLevelPlacementAnswer(bundle, selectedId);
    if (!current()) return;
    publishedContentState.levelPlacementPending = false;
    publishedContentState.levelPlacementFeedback = null;
    renderPublishedLevelPlacementAssessment(draft);
  };
  if ((bundle.pendingCloud || backoff?.reason?.()) && cloud.stageLevelPlacementAnswer) {
    try { saveLocally(); }
    catch (error) { showToast('تعذّر حفظ هذه الإجابة على الجهاز. أعد المحاولة.', 'danger', 4800); }
    return;
  }
  publishedContentState.levelPlacementPending = true;
  publishedContentState.levelPlacementFeedback = { selectedId: String(selectedId), correct };
  renderPublishedLevelPlacementAssessment(bundle);
  const trace = window.LootLinguaOperations?.startTrace('level-placement-ui-answer');
  trace?.stage('feedback-visible');
  const operationUi = window.LootLinguaOperations?.beginStatus({
    scope: 'level-placement-answer',
    host: document.querySelector('.published-level-placement-view'),
    loadingMessage: 'جارٍ تثبيت الإجابة...',
    longWaitMessage: 'تستغرق المزامنة وقتًا أطول من المعتاد، وإجابتك ما زالت محفوظة هنا.',
  });
  try {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const beforeRound = Number(bundle.session.adaptiveRound || 0);
    const savePromise = cloud.answerLevelPlacementQuestion(
      bundle.journey.worldId,
      bundle.session.assessmentId,
      selectedId,
      { expectedIndex: Number(bundle.session.currentQuestionIndex) }
    );
    const [next] = await Promise.all([
      savePromise,
      new Promise((resolve) => setTimeout(resolve, reduceMotion ? 100 : 520)),
    ]);
    if (!current()) { operationUi?.clear(); return; }
    trace?.stage('answer-saved');
    publishedContentState.levelPlacementPending = false;
    publishedContentState.levelPlacementFeedback = null;
    publishedContentState.levelPlacementBundle = next;
    publishedContentState.journey = next.journey;
    publishedContentState.activeJourney = next.journey;
    if (next.session.status === 'active') {
      if (Number(next.session.adaptiveRound || 0) > beforeRound) {
        showToast('نحتاج سؤالين إضافيين لتحديد مكانك بدقة.', 'info', 3600);
      }
      renderPublishedLevelPlacementAssessment(next);
      trace?.count('rerenderCount').stage('next-question-visible').end({
        questionIndex: next.session.currentQuestionIndex,
      });
      operationUi?.clear();
      return;
    }
    renderPublishedLevelPlacementResult(next);
    trace?.count('rerenderCount').stage('result-visible').end({ completed: true });
    operationUi?.clear();
  } catch (error) {
    if (!current()) { operationUi?.clear(); return; }
    if (backoff?.classify?.(error).temporary && cloud.stageLevelPlacementAnswer) {
      backoff.pause(error);
      try { saveLocally(); operationUi?.clear(); return; }
      catch (localError) {
        showToast('تعذّر حفظ هذه الإجابة على الجهاز. أعد المحاولة.', 'danger', 4800);
      }
    }
    publishedContentState.levelPlacementPending = false;
    publishedContentState.levelPlacementFeedback = null;
    const resultSaveFailed = String(error?.operation || '') === 'apply-placement-outcome';
    const failureText = resultSaveFailed
      ? 'تم حفظ إجابتك الأخيرة، لكن تعذر تثبيت نتيجة الاختبار. أعد محاولة النتيجة فقط.'
      : 'تعذر تثبيت الإجابة. أعد هذه الخطوة فقط.';
    showToast(resultSaveFailed ? failureText : publishedJourneyErrorText(error), 'danger', 4800);
    renderPublishedLevelPlacementAssessment(bundle);
    const retryUi = window.LootLinguaOperations?.beginStatus({
      scope: 'level-placement-answer-retry',
      host: document.querySelector('.published-level-placement-view'),
      loadingMessage: resultSaveFailed ? 'تعذر تثبيت نتيجة الاختبار.' : 'تعذر تثبيت الإجابة.',
    });
    retryUi?.fail(failureText, () => {
      retryUi.clear();
      submitPublishedLevelPlacementAnswer(bundle, question, selectedId);
    });
    operationUi?.clear();
    trace?.warn(error?.code || error?.message || 'level-placement-ui-failed')
      .end({ failed: true });
  }
}

window.addEventListener('lootlingua:level-placement-synchronized', event => {
  const { owner, bundle } = event.detail || {};
  const previous = publishedContentState.levelPlacementBundle;
  if (owner !== window.auth?.currentUser?.uid || !previous?.pendingCloud || !bundle?.session ||
      previous.session.assessmentId !== bundle.session.assessmentId ||
      !document.querySelector('.published-level-placement-view')) return;
  publishedContentState.levelPlacementBundle = bundle;
  publishedContentState.journey = bundle.journey;
  renderPublishedLevelPlacementAssessment(bundle);
});

function appendPublishedLevelPlacementStats(section, session) {
  if (!publishedContentState.levelPlacementReviewOpen) return;
  const list = publishedElement('div', 'published-level-result-list');
  (session.orderedRankIds || []).forEach((rankId, index) => {
    const stat = session.perRankStats?.[rankId] || {};
    const row = publishedElement('div', 'published-level-result-row');
    row.append(
      publishedElement('strong', '', `جزء ${index + 1} من المستوى`),
      publishedElement('span', '', `${Number(stat.correct) || 0} / ${Number(stat.asked) || 0}`),
      publishedElement('small', '', {
        passed: 'متجاوزة',
        failed: 'نقطة تعلم',
        ambiguous: 'تحتاج مراجعة',
        'insufficient-sample': 'عينة محدودة',
      }[stat.status] || '')
    );
    list.append(row);
  });
  section.append(list);
}

function renderPublishedLevelPlacementResult(bundle) {
  const root = publishedViewRoot();
  if (!root) return;
  setPublishedPlacementMode(false);
  const session = bundle.session;
  const passedLevel = Boolean(session.passedLevel);
  const nextLevel = passedLevel && !session.completedCurrentContent && session.nextCefrLevel &&
    !bundle.journey?.passedCefrLevels?.includes(session.nextCefrLevel) &&
    getLevelPlacementContract().canStartLevelPlacement(session.nextCefrLevel, bundle.journey) ? session.nextCefrLevel : '';
  const recommendedGateId = String(session.recommendedStartGateId || '');
  const section = publishedElement(
    'section',
    `published-placement-result published-level-placement-result ${passedLevel ? 'is-passed' : 'is-learning'}`
  );
  section.append(
    publishedIcon(passedLevel ? 'fa-solid fa-circle-check' : 'fa-solid fa-location-dot'),
    publishedElement(
      'strong',
      '',
      passedLevel
        ? `اجتزت مستوى ${session.cefrLevel}.`
        : 'حددنا أفضل نقطة لبداية رحلتك.'
    ),
    publishedElement(
      'p',
      '',
      passedLevel
        ? (session.completedCurrentContent
          ? 'أنهيت البوابات المنشورة حاليًا. استكشف عوالم أخرى، وارجع هنا عند نشر بوابات أو مستويات جديدة.'
          : 'تم حفظ نتيجتك. اختر كيف تتابع رحلتك أدناه.')
        : `أساسياتك جيدة. أفضل نقطة تبدأ منها هي البوابة ${recommendedGateId ? 'المقترحة' : 'الأولى المتاحة'}.`
    ),
    publishedElement(
      'span',
      'published-placement-result-score',
      `${Number(session.correctCount) || 0} / ${(session.answers || []).length}`
    )
  );

  if (bundle.progressReconciliationError) {
    const reconciliationPanel = publishedElement('div', 'published-level-save-panel');
    reconciliationPanel.append(
      publishedElement('strong', '', 'تم حفظ تقدم الرحلة، وما زالت مزامنة تفاصيل بعض البوابات معلّقة.'),
      publishedElement('span', 'published-level-save-summary', 'يمكنك متابعة الرحلة الآن أو إعادة محاولة المزامنة بشكل مستقل.'),
      publishedButton(
        'إعادة مزامنة تفاصيل البوابات',
        'published-action-btn published-placement-secondary',
        () => retryPublishedPlacementProgressReconciliation(bundle),
        'fa-solid fa-rotate-right'
      )
    );
    section.append(reconciliationPanel);
  }

  const savePanel = publishedElement('div', 'published-level-save-panel');
  savePanel.dataset.guidePlacementSave = '';
  savePanel.append(publishedElement('strong', '', 'هل تريد حفظ كلمات الاختبار للمراجعة؟'));
  const saveActions = publishedElement('div', 'published-placement-resume-actions');
  const pendingWordIds = session.saveWordPendingIds || [];
  const saveChoiceResolved = session.saveWordChoice !== 'undecided';
  if (pendingWordIds.length) {
    saveActions.append(publishedButton(
      'إعادة حفظ الكلمات المتعثرة',
      'published-action-btn published-placement-primary',
      () => savePublishedLevelPlacementWords(bundle, session.saveWordChoice),
      'fa-solid fa-rotate-right'
    ));
  } else if (!saveChoiceResolved) {
    saveActions.append(
      publishedButton(
        'حفظ الكلمات التي أخطأت بها فقط',
        'published-action-btn published-placement-primary',
        () => savePublishedLevelPlacementWords(bundle, 'incorrect-only'),
        'fa-solid fa-bookmark'
      ),
      publishedButton(
        'حفظ جميع كلمات الاختبار',
        'published-action-btn',
        () => savePublishedLevelPlacementWords(bundle, 'all'),
        'fa-solid fa-layer-group'
      ),
      publishedButton(
        'عدم حفظ الكلمات',
        'published-action-btn published-placement-secondary',
        () => savePublishedLevelPlacementWords(bundle, 'none'),
        'fa-solid fa-ban'
      )
    );
  } else {
    const summary = session.saveWordSummary || {};
    savePanel.append(publishedElement(
      'span',
      'published-level-save-summary',
      session.saveWordChoice === 'none'
        ? 'اخترت عدم حفظ كلمات الاختبار.'
        : levelPlacementSaveSummaryText(summary)
    ));
    if (session.saveWordChoice !== 'none' && (session.saveWordSavedIds || []).length) {
      saveActions.append(publishedButton(
        'إنشاء عالم للكلمات',
        'published-action-btn',
        () => openLevelPlacementWorldSuggestion(bundle),
        'fa-solid fa-plus'
      ));
    }
  }
  savePanel.append(saveActions);
  section.append(savePanel);

  const actions = publishedElement('div', 'published-placement-resume-actions');
  const destinationActions = publishedElement('div', 'published-placement-resume-actions');
  destinationActions.dataset.guidePlacementDestination = '';
  if (nextLevel) {
    destinationActions.append(publishedButton(
      `اختبار مستوى ${nextLevel}`,
      'published-action-btn published-placement-secondary',
      () => beginPublishedLevelPlacement(bundle.world || { worldId: bundle.journey.worldId }, nextLevel),
      'fa-solid fa-location-crosshairs'
    ));
  }
  if (session.resultStartRankId && session.resultStartGateId) {
    destinationActions.append(publishedButton(
      'ابدأ من البوابة المقترحة',
      'published-action-btn published-placement-primary',
      () => beginPublishedJourneyAtLevelResult(bundle),
      'fa-solid fa-route'
    ));
  } else if (nextLevel) {
    destinationActions.append(publishedButton(
      `متابعة الرحلة في ${nextLevel}`,
      'published-action-btn published-placement-primary',
      () => continueToNextPublishedLevel(bundle),
      'fa-solid fa-route'
    ));
  } else if (session.completedCurrentContent) {
    destinationActions.append(publishedButton(
      'استكشف العوالم',
      'published-action-btn published-placement-primary',
      () => {
        void openPublishedJourneyDestination(bundle.journey.worldId);
        window.LootLinguaGuidedFirstJourney?.worldCompleted?.(bundle.journey.worldId);
      },
      'fa-solid fa-circle-check'
    ));
  } else {
    destinationActions.append(publishedButton(
      'العودة للبوابات',
      'published-action-btn published-placement-primary',
      () => window.openPublishedWorld(bundle.journey.worldId),
      'fa-solid fa-arrow-right'
    ));
  }
  actions.append(
    publishedButton(
      publishedContentState.levelPlacementReviewOpen ? 'إخفاء النتيجة' : 'مراجعة النتيجة',
      'published-action-btn',
      () => {
        publishedContentState.levelPlacementReviewOpen = !publishedContentState.levelPlacementReviewOpen;
        renderPublishedLevelPlacementResult(bundle);
      },
      'fa-solid fa-list-check'
    ),
    publishedButton(
      'التوقف هنا',
      'published-action-btn published-placement-secondary',
      () => stopPublishedLevelPlacement(bundle),
      'fa-regular fa-clock'
    )
  );
  section.append(destinationActions);
  section.append(actions);
  appendPublishedLevelPlacementStats(section, session);
  root.replaceChildren(section);
  if (publishedContentState.route?.key === 'world' && publishedContentState.route.params?.worldId === bundle.journey.worldId &&
      session.assessmentId) {
    const params = { worldId: bundle.journey.worldId, assessmentId: session.assessmentId };
    publishedContentState.route.params = params;
    setPublishedContentRoute('world', params, { replace: true });
  }
  window.LootLinguaGuidedFirstJourney?.applyRoute?.({
    type: 'placement-result', worldId: bundle.journey.worldId, root, assessmentId: session.assessmentId,
    nextLevel, canChooseWords: !saveChoiceResolved, worldCompleted: session.completedCurrentContent === true,
    hasGate: Boolean(session.resultStartRankId && session.resultStartGateId),
  });
  if (bundle.worldCompletionRecorded === true) {
    const completionId = String(bundle.worldCompletionId || bundle.journey?.worldId || '');
    if (!publishedContentState.shownWorldCompletionCelebrations.has(completionId)) {
      publishedContentState.shownWorldCompletionCelebrations.add(completionId);
      try {
        launchConfetti();
        showToast(
          `اكتمل عالم ${bundle.world?.title || ''} عبر اختبار المستوى. حُفظ تقدمك دون إضافة إتقان لم تحققه.`,
          'success',
          6500,
          {
            persist: true,
            importance: 'achievement',
            dedupeKey: completionId,
          }
        );
      } catch (error) {
        console.warn('[Journey] World placement celebration unavailable.', error?.message || error);
      }
    }
  }
}

async function retryPublishedPlacementProgressReconciliation(bundle) {
  if (publishedContentState.levelPlacementPending) return;
  publishedContentState.levelPlacementPending = true;
  try {
    const next = await getJourneyCloudApi().applyPlacementOutcome(
      bundle.journey.worldId,
      bundle.session.assessmentId
    );
    publishedContentState.levelPlacementBundle = next;
    showToast(
      next.progressReconciliationError
        ? 'بقيت مزامنة بعض تفاصيل البوابات معلّقة، لكن تقدم الرحلة محفوظ.'
        : 'اكتملت مزامنة تفاصيل البوابات.',
      next.progressReconciliationError ? 'warning' : 'success',
      5200
    );
    renderPublishedLevelPlacementResult(next);
  } catch (error) {
    showToast(publishedJourneyErrorText(error), 'danger', 5200);
    renderPublishedLevelPlacementResult(bundle);
  } finally {
    publishedContentState.levelPlacementPending = false;
  }
}

function levelPlacementSaveSummaryText(summary) {
  const parts = [
    `${Number(summary?.created) || 0} جديدة`,
    `${Number(summary?.sourceLinked) || 0} موجودة وربطناها بالاختبار`,
    `${Number(summary?.alreadyLinked) || 0} مرتبطة مسبقًا`,
  ];
  if (Number(summary?.updatedMissingFields) > 0) {
    parts.push(`أكملنا بيانات ${Number(summary.updatedMissingFields)} موجودة`);
  }
  if (Number(summary?.restored) > 0) {
    parts.push(`استعدنا ${Number(summary.restored)} مخفية مع تقدمها`);
  }
  return `تم حفظ كلمات الاختبار: ${parts.join('، ')}.`;
}

async function savePublishedLevelPlacementWords(bundle, choice) {
  if (publishedContentState.levelPlacementPending) return;
  publishedContentState.levelPlacementPending = true;
  try {
    const result = await getJourneyCloudApi().saveLevelPlacementWords(
      bundle.journey.worldId,
      bundle.session.assessmentId,
      choice
    );
    publishedContentState.levelPlacementPending = false;
    const next = { ...bundle, session: result.session };
    publishedContentState.levelPlacementBundle = next;
    const summary = result.summary;
    const message = result.partial
      ? `تم حفظ ${result.saved} من ${result.total} كلمات. تعذر حفظ ${result.failures.length} ويمكنك إعادة المحاولة.`
      : (choice === 'none'
        ? 'لم تُحفظ أي كلمة من الاختبار.'
        : levelPlacementSaveSummaryText(summary));
    showToast(message, result.partial ? 'warning' : 'success', 6200, {
      importance: 'multi-result',
      partialFailure: result.partial === true,
      resultCount: result.total,
      operationId: String(bundle.session.assessmentId || ''),
      dedupeKey: `level-placement-save:${bundle.session.assessmentId}:${choice}`,
    });
    renderPublishedLevelPlacementResult(next);
  } catch (error) {
    publishedContentState.levelPlacementPending = false;
    showToast(publishedJourneyErrorText(error), 'danger', 5200);
    renderPublishedLevelPlacementResult(bundle);
  }
}

async function beginPublishedJourneyAtLevelResult(bundle) {
  await openPublishedJourneyDestination(bundle.journey.worldId, { guidePlacement: true });
}

async function continueToNextPublishedLevel(bundle) {
  await openPublishedJourneyDestination(bundle.journey.worldId, { guidePlacement: true });
}

function offerPublishedLevelPlacementAgain(bundle) {
  window.LootLinguaGuidedFirstJourney?.setPlacement?.({
    worldId: bundle.journey.worldId, placementStage: 'offer',
    placementLevel: bundle.session.cefrLevel, assessmentId: bundle.session.assessmentId,
  });
}

async function pausePublishedLevelPlacement(bundle) {
  const journey = await getJourneyCloudApi().finishLevelPlacement(
    bundle.journey.worldId,
    bundle.session.assessmentId,
    'pause'
  );
  publishedContentState.journey = journey;
  publishedContentState.activeJourney = journey;
  offerPublishedLevelPlacementAgain(bundle);
  setPublishedPlacementMode(false);
  return journey;
}

async function stopPublishedLevelPlacement(bundle) {
  if (publishedContentState.levelPlacementPending) return null;
  if (bundle.session.resultApplied === true || bundle.session.status === 'completed') {
    setPublishedPlacementMode(false);
    window.openPublishedWorld(bundle.journey.worldId);
    return bundle.journey;
  }
  publishedContentState.levelPlacementPending = true;
  try {
    const journey = await pausePublishedLevelPlacement(bundle);
    window.openPublishedWorld(bundle.journey.worldId);
    return journey;
  } catch (error) {
    showToast(publishedJourneyErrorText(error), 'danger', 5200);
    renderPublishedLevelPlacementResult(bundle);
    return null;
  } finally {
    publishedContentState.levelPlacementPending = false;
  }
}

function renderPublishedLevelPlacementExit(bundle) {
  openLevelPlacementExitModal(bundle, 'pause');
}

let pendingLevelPlacementExit = null;

function openLevelPlacementExitModal(bundle, mode = 'pause') {
  if (publishedContentState.levelPlacementPending) return;
  pendingLevelPlacementExit = { bundle, mode };
  const title = document.getElementById('levelPlacementExitTitle');
  const text = document.querySelector('#levelPlacementExitModal .modal-content > p');
  const leave = document.getElementById('levelPlacementLeaveBtn');
  if (mode === 'abandon') {
    if (title) title.textContent = 'إلغاء اختبار المستوى؟';
    if (text) text.textContent = 'سيتم إغلاق هذه المحاولة، مع بقاء رحلة العالم محفوظة.';
    if (leave) leave.textContent = 'إلغاء الاختبار';
  } else {
    if (title) title.textContent = 'مغادرة اختبار المستوى؟';
    if (text) text.textContent = 'سيتم حفظ تقدمك، ويمكنك العودة إلى الاختبار لاحقًا.';
    if (leave) leave.textContent = 'المغادرة والحفظ';
  }
  showModal('levelPlacementExitModal');
}

window.closeLevelPlacementExitModal = function() {
  if (publishedContentState.levelPlacementPending) return;
  hideModal('levelPlacementExitModal');
  pendingLevelPlacementExit = null;
};

window.confirmLevelPlacementExit = async function() {
  if (!pendingLevelPlacementExit || publishedContentState.levelPlacementPending) return;
  const { bundle, mode } = pendingLevelPlacementExit;
  const leave = document.getElementById('levelPlacementLeaveBtn');
  publishedContentState.levelPlacementPending = true;
  if (leave) {
    leave.disabled = true;
    leave.setAttribute('aria-busy', 'true');
  }
  const runtime = window.LootLinguaOperations;
  const operationUi = runtime?.beginStatus({
    scope: 'level-placement-leave',
    host: document.querySelector('#levelPlacementExitModal .modal-content'),
    buttons: [leave].filter(Boolean),
    loadingMessage: 'جارٍ حفظ تقدمك...',
    longWaitMessage: 'ما زلنا نحفظ الجلسة، أبقِ هذه النافذة مفتوحة.',
  });
  const runner = runtime?.runExclusive || ((scope, task) => task());
  try {
    await runner(`level-placement-leave:${bundle.session.assessmentId}`, async () => {
      if (mode === 'abandon') {
        await getJourneyCloudApi().abandonLevelPlacement(bundle.journey.worldId);
        offerPublishedLevelPlacementAgain(bundle);
        setPublishedPlacementMode(false);
      } else {
        await pausePublishedLevelPlacement(bundle);
      }
      hideModal('levelPlacementExitModal');
      pendingLevelPlacementExit = null;
      operationUi?.complete('تم حفظ الجلسة.');
    });
  } catch (error) {
    showToast(publishedJourneyErrorText(error), 'danger', 5200);
    operationUi?.fail('تعذر حفظ الجلسة. أعد المحاولة.', () => {
      operationUi.clear();
      window.confirmLevelPlacementExit();
    });
    return;
  } finally {
    publishedContentState.levelPlacementPending = false;
    if (leave) {
      leave.disabled = false;
      leave.setAttribute('aria-busy', 'false');
    }
    if (operationUi?.state !== 'retryable-error') operationUi?.clear();
  }
  try {
    window.openPublishedWorld(bundle.journey.worldId);
  } catch (navigationError) {
    logPublishedContentError('level-placement-leave-navigation', navigationError);
  }
};

async function abandonPublishedLevelPlacement(bundle, confirmed = false) {
  if (!confirmed) {
    openLevelPlacementExitModal(bundle, 'abandon');
    return;
  }
  await getJourneyCloudApi().abandonLevelPlacement(bundle.journey.worldId);
  offerPublishedLevelPlacementAgain(bundle);
  setPublishedPlacementMode(false);
  window.openPublishedWorld(bundle.journey.worldId);
}

function openLevelPlacementWorldSuggestion(bundle) {
  window.__pendingLevelPlacementWorldContext = {
    assessmentId: bundle.session.assessmentId,
    worldId: bundle.session.worldId,
    cefrLevel: bundle.session.cefrLevel,
    selectedContentWordIds: bundle.session.selectedContentWordIds,
  };
  window.openCustomWorldModal({
    suggestedName: `ثغراتي في ${bundle.session.cefrLevel}`,
    suggestedDescription: 'كلمات من اختبار تحديد المستوى',
    levelPlacementAssessmentId: bundle.session.assessmentId,
  });
}

function updatePublishedGateProgressText(progress) {
  const target = document.querySelector('.published-journey-progress');
  if (!target) return;
  target.textContent = `تم تحميل ${progress.completed} من ${progress.total}`;
}

function isPublishedGateWordsLoading() {
  const action = publishedContentState.journeyAction;
  return Boolean(action?.pending && ['load', 'sync'].includes(String(action.type || '')));
}

async function runPublishedGateLoad(syncOnly, resumeOptions = {}) {
  const { world, rank, gate } = publishedContentState;
  if (!world || !rank || !gate) return;
  const taskKey = publishedGateLoadTaskKey(syncOnly, world, rank, gate);
  const activeTask = publishedGateLoadTasks.get(taskKey);
  if (activeTask) {
    if (isPublishedGateRoute(world.worldId, rank.rankId, gate.gateId)) {
      publishedContentState.journeyAction = {
        type: activeTask.type,
        pending: true,
        completed: activeTask.completed,
        total: activeTask.total,
        resumed: true,
      };
      rerenderPublishedRoute();
    }
    return activeTask.promise;
  }
  if (isPublishedGateWordsLoading() && resumeOptions.resume !== true) return;

  const initial = resumeOptions.initialProgress || {};
  const taskState = {
    type: syncOnly ? 'sync' : 'load',
    completed: Math.max(0, Number(initial.completed) || 0),
    total: Math.max(
      0,
      Number(initial.total) || (syncOnly
        ? publishedContentState.newGateWords.length
        : Number(gate.wordCount) || 0)
    ),
    promise: null,
  };
  const task = performPublishedGateLoad(syncOnly, resumeOptions, taskState);
  taskState.promise = task;
  publishedGateLoadTasks.set(taskKey, taskState);
  try {
    return await task;
  } finally {
    if (publishedGateLoadTasks.get(taskKey) === taskState) {
      publishedGateLoadTasks.delete(taskKey);
    }
  }
}

async function performPublishedGateLoad(syncOnly, resumeOptions, taskState) {
  const { world, rank, gate } = publishedContentState;
  if (!world || !rank || !gate) return;
  if (!window.auth?.currentUser) {
    requestJourneySignIn({ action: 'start-journey', worldId: world?.worldId, source: 'world' });
    return;
  }
  const activeForWorld = String(publishedContentState.activeJourney?.worldId || '') ===
    String(world.worldId);
  if (!activeForWorld) {
    await startOrResumePublishedJourney(world);
    return;
  }

  const expectedTotal = Math.max(
    0,
    Number(resumeOptions.initialProgress?.total) ||
      taskState.total ||
      (syncOnly ? publishedContentState.newGateWords.length : Number(gate.wordCount) || 0)
  );
  taskState.total = expectedTotal;
  taskState.completed = Math.min(expectedTotal || Number.MAX_SAFE_INTEGER, taskState.completed);
  publishedContentState.journeyAction = {
    type: syncOnly ? 'sync' : 'load',
    pending: true,
    completed: taskState.completed,
    total: expectedTotal,
    resumed: resumeOptions.resume === true || taskState.completed > 0,
  };
  rerenderPublishedRoute();
  try {
    const api = getJourneyCloudApi();
    const operationOptions = {
      onProgress(progress) {
        taskState.completed = Math.max(0, Number(progress.completed) || 0);
        taskState.total = Math.max(0, Number(progress.total) || 0);
        if (!isPublishedGateRoute(world.worldId, rank.rankId, gate.gateId)) return;
        publishedContentState.journeyAction = {
          ...publishedContentState.journeyAction,
          type: syncOnly ? 'sync' : 'load',
          ...progress,
          pending: true,
        };
        updatePublishedGateProgressText(progress);
      },
    };
    const result = syncOnly
      ? await api.syncNewGateWords(world.worldId, rank.rankId, gate.gateId, operationOptions)
      : await api.loadGateWords(world.worldId, rank.rankId, gate.gateId, operationOptions);

    if (result.advancement?.advanced && isPublishedGateRoute(world.worldId, rank.rankId, gate.gateId)) {
      const journeyContext = await readPublishedJourneyContext(world.worldId, { force: true });
      publishedContentState.journey = journeyContext.journey;
      publishedContentState.activeJourney = journeyContext.activeJourney;
    }
    const freshGateProgress = await api.getGateProgress(
      world.worldId,
      rank.rankId,
      gate.gateId,
      { force: true }
    );
    const stillOnThisGate = isPublishedGateRoute(world.worldId, rank.rankId, gate.gateId);
    if (stillOnThisGate) {
      publishedContentState.gateProgress = freshGateProgress;
      publishedContentState.gateProgressById.set(String(gate.gateId), freshGateProgress);
      publishedContentState.newGateWords = result.partial
        ? publishedContentState.newGateWords
        : [];
      if (result.partial) {
        const partialError = new Error(
          result.errorMessage ||
            `Gate loaded ${result.completed} of ${result.total} words.`
        );
        partialError.code = result.errorCode || 'journey/gate-load-incomplete';
        partialError.operation = result.errorOperation || 'link-published-word';
        const journeyError = setPublishedJourneyError(
          partialError,
          partialError.operation,
          () => runPublishedGateLoad(syncOnly),
          world.worldId
        );
        publishedContentState.journeyAction = {
          type: syncOnly ? 'sync' : 'load',
          pending: false,
          completed: result.completed,
          total: result.total,
          partial: true,
        };
      } else {
        publishedContentState.journeyAction = null;
        clearPublishedJourneyError();
      }
    }

    if (!result.partial && !syncOnly) {
      void window.LootLinguaGuidedFirstJourney?.gateWordsLoaded?.({
        worldId: world.worldId,
        gateId: gate.gateId,
      });
    }

    if (stillOnThisGate) {
      await refreshPublishedGateMasteryView(
        world.worldId,
        rank.rankId,
        gate.gateId,
        freshGateProgress,
        publishedContentState.generation,
        true,
        { suppressRender: true }
      );
      if (isPublishedGateRoute(world.worldId, rank.rankId, gate.gateId)) {
        rerenderPublishedRoute();
      }
    }

    if (!result.advancement?.advanced) {
      const summary = result.summary || {};
      const parts = [
        Number(summary.created) ? `${Number(summary.created)} جديدة` : '',
        Number(summary.sourceLinked) ? `${Number(summary.sourceLinked)} موجودة رُبطت بالرحلة` : '',
        Number(summary.updatedMissingFields) ? `${Number(summary.updatedMissingFields)} اكتملت بياناتها` : '',
        Number(summary.alreadyLinked) ? `${Number(summary.alreadyLinked)} مرتبطة مسبقًا` : '',
        Number(summary.hiddenPreserved) ? `${Number(summary.hiddenPreserved)} مخفية بقيت محفوظة` : '',
      ].filter(Boolean);
      showToast(
        result.partial
          ? `تمت معالجة ${result.completed} من ${result.total}. تعذر حفظ ${result.failures.length} ويمكنك إعادة المحاولة.`
          : (parts.length
            ? `تم تحميل كلمات البوابة: ${parts.join('، ')}.`
            : (syncOnly ? 'تمت مزامنة الكلمات الجديدة.' : 'تم تحميل البوابة وبدء التعلم.')),
        result.partial ? 'warning' : 'success',
        5600,
        {
          importance: result.partial ? 'partial-failure' : 'multi-result',
          partialFailure: result.partial === true,
          resultCount: result.total,
          operationId: String(result.operationId || ''),
          dedupeKey: result.operationId ? `journey-gate-load:${result.operationId}` : '',
        }
      );
    }
  } catch (error) {
    if (!isPublishedGateRoute(world.worldId, rank.rankId, gate.gateId)) return;
    const journeyError = setPublishedJourneyError(
      error,
      syncOnly ? 'sync-gate-words' : 'load-gate-words',
      () => runPublishedGateLoad(syncOnly),
      world.worldId
    );
    publishedContentState.journeyAction = {
      type: syncOnly ? 'sync' : 'load',
      pending: false,
      completed: taskState.completed,
      total: taskState.total,
    };
    if (publishedContentState.gateProgress?.loadedAt) {
      await refreshPublishedGateMasteryView(
        world.worldId,
        rank.rankId,
        gate.gateId,
        publishedContentState.gateProgress,
        publishedContentState.generation,
        true,
        { suppressRender: true }
      );
    }
    rerenderPublishedRoute();
    showToast(journeyError.text, 'danger', 4800);
  }
}

function syncPublishedPlacementRoute(bundle) {
  const params = {
    worldId: String(bundle?.journey?.worldId || ''),
    rankId: String(bundle?.session?.rankId || ''),
    gateId: String(bundle?.session?.currentGateId || ''),
  };
  if (!params.worldId || !params.rankId || !params.gateId) return;
  publishedContentState.route = { key: 'gate', params };
  setPublishedContentRoute('gate', params, {
    replace: true,
    source: 'placement',
  });
}

async function showPublishedPlacementResume(worldId) {
  try {
    const bundle = await getJourneyCloudApi().resumePlacement(worldId);
    clearPublishedJourneyError();
    renderPublishedPlacementResumePrompt(bundle);
    return bundle;
  } catch (error) {
    setPublishedJourneyError(
      error,
      'resume-placement',
      () => showPublishedPlacementResume(worldId),
      worldId
    );
    rerenderPublishedRoute();
    return null;
  }
}

function renderPublishedPlacementResumePrompt(bundle) {
  const root = publishedViewRoot();
  if (!root) return;
  if (['submitting', 'completed'].includes(bundle?.session?.status)) {
    retryPublishedPlacementFinalization(bundle);
    return;
  }
  setPublishedPlacementMode(false);
  publishedContentState.placementBundle = bundle;
  publishedContentState.journey = bundle.journey;
  publishedContentState.activeJourney = bundle.journey;
  syncPublishedPlacementRoute(bundle);

  const section = publishedElement('section', 'published-placement-resume');
  const icon = publishedElement('span', 'published-placement-resume-icon');
  icon.append(publishedIcon('fa-solid fa-location-crosshairs'));
  const copy = publishedElement('div', 'published-placement-resume-copy');
  copy.append(
    publishedElement('strong', '', 'لديك اختبار تحديد غير مكتمل'),
    publishedElement(
      'p',
      '',
      `${bundle.rank.cefrLevel || 'المستوى'} · ${bundle.gate.title || 'البوابة'} · السؤال ${Number(bundle.session.currentQuestionIndex) + 1} من ${bundle.session.totalQuestions}`
    )
  );
  const actions = publishedElement('div', 'published-placement-resume-actions');
  actions.append(
    publishedButton(
      'متابعة الاختبار',
      'published-action-btn published-placement-primary',
      () => renderPublishedPlacementAssessment(bundle),
      'fa-solid fa-play'
    ),
    publishedButton(
      'إلغاء والبدء من البداية',
      'published-action-btn published-placement-secondary',
      () => abandonPublishedPlacement(bundle),
      'fa-solid fa-arrow-rotate-left'
    )
  );
  section.append(icon, copy, actions);
  root.replaceChildren(section);
}

function renderPublishedPlacementAssessment(bundle) {
  const root = publishedViewRoot();
  if (!root) return;
  if (['submitting', 'completed'].includes(bundle?.session?.status)) {
    retryPublishedPlacementFinalization(bundle);
    return;
  }
  const question = getPlacementContract().buildQuestion(bundle.words, bundle.session);
  if (!question) {
    renderPublishedPlacementResult({
      passed: false,
      journeyCompleted: false,
      bundle,
      error: 'تعذر العثور على السؤال الحالي.',
    });
    return;
  }
  publishedContentState.placementBundle = bundle;
  setPublishedPlacementMode(true);
  syncPublishedPlacementRoute(bundle);

  const session = bundle.session;
  const feedback = publishedContentState.placementFeedback;
  const pending = publishedContentState.placementPending;
  const section = publishedElement('section', 'published-placement-view');
  const top = publishedElement('header', 'published-placement-top');
  const identity = publishedElement('div', 'published-placement-identity');
  identity.append(
    publishedElement('small', '', bundle.world.title || 'العالم'),
    publishedElement('strong', '', bundle.rank.cefrLevel || 'المستوى'),
    publishedElement('span', '', bundle.gate.title || 'البوابة')
  );
  const exit = publishedElement('button', 'published-placement-exit');
  exit.type = 'button';
  exit.title = 'الخروج من اختبار تحديد المستوى';
  exit.setAttribute('aria-label', 'الخروج من اختبار تحديد المستوى');
  exit.append(publishedIcon('fa-solid fa-xmark'));
  exit.addEventListener('click', () => renderPublishedPlacementExit(bundle));
  top.append(identity, exit);

  const progress = publishedElement('div', 'published-placement-progress');
  const progressLabel = publishedElement('span', 'published-placement-progress-label');
  progressLabel.append(
    publishedElement('strong', '', `${question.questionNumber} / ${question.totalQuestions}`),
    publishedElement('small', '', 'السؤال الحالي')
  );
  const track = publishedElement('span', 'published-placement-progress-track');
  const fill = publishedElement('span', 'published-placement-progress-fill');
  fill.style.width = `${Math.max(
    4,
    (Number(session.currentQuestionIndex) / Number(session.totalQuestions)) * 100
  )}%`;
  track.append(fill);
  progress.append(progressLabel, track);

  const questionBox = publishedElement('div', 'published-placement-question');
  questionBox.append(
    publishedElement('small', '', 'اختر المعنى الصحيح'),
    publishedElement('h3', '', question.prompt)
  );
  questionBox.querySelector('h3')?.setAttribute('dir', 'ltr');

  const options = publishedElement('div', 'published-placement-options');
  question.options.forEach((option, index) => {
    const button = publishedElement('button', 'published-placement-option');
    button.type = 'button';
    button.disabled = pending || Boolean(feedback);
    button.dataset.optionId = option.contentWordId;
    button.append(
      publishedElement('span', 'published-placement-option-key', String(index + 1)),
      publishedElement('span', 'published-placement-option-text', option.text)
    );
    if (feedback) {
      const isCorrect = option.contentWordId === question.contentWordId;
      const isSelected = option.contentWordId === feedback.selectedId;
      if (isCorrect) button.classList.add('is-correct');
      if (isSelected && !isCorrect) button.classList.add('is-incorrect');
    }
    button.addEventListener('click', () => submitPublishedPlacementAnswer(
      bundle,
      question,
      option.contentWordId
    ));
    options.append(button);
  });

  const feedbackText = publishedElement(
    'p',
    'published-placement-feedback',
    feedback
      ? (feedback.correct ? 'إجابة صحيحة.' : 'تم تثبيت الإجابة. نكمل للسؤال التالي.')
      : ''
  );
  feedbackText.setAttribute('aria-live', 'polite');
  section.append(top, progress, questionBox, options, feedbackText);
  root.replaceChildren(section);
}

async function submitPublishedPlacementAnswer(bundle, question, selectedId) {
  if (publishedContentState.placementPending || publishedContentState.placementFeedback) return;
  const cloud = getJourneyCloudApi();
  const backoff = window.LootLinguaCloudBackoff;
  const owner = window.auth?.currentUser?.uid;
  const navigation = window.__dictionaryNavigationGeneration;
  const current = () => owner === window.auth?.currentUser?.uid && navigation === window.__dictionaryNavigationGeneration;
  const stage = () => showPendingLegacyPlacement(cloud.stageLegacyPlacementAnswer(bundle, selectedId));
  if ((bundle.pendingCloud || backoff?.reason?.()) && cloud.stageLegacyPlacementAnswer) {
    try { stage(); }
    catch (_) { showToast('تعذّر حفظ هذه الإجابة على الجهاز. أعد المحاولة.', 'danger', 4800); }
    return;
  }
  const correct = String(selectedId) === String(question.contentWordId);
  const finalAnswer = question.questionNumber === question.totalQuestions;
  publishedContentState.placementPending = true;
  publishedContentState.placementFeedback = { selectedId: String(selectedId), correct };
  renderPublishedPlacementAssessment(bundle);
  try {
    const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    await new Promise((resolve) => setTimeout(resolve, reduceMotion ? 120 : 820));
    if (finalAnswer) renderPublishedPlacementSaving(bundle);
    const result = await cloud.answerPlacementQuestion(
      bundle.journey.worldId,
      bundle.session.assessmentId,
      selectedId, { expectedIndex: Number(bundle.session.currentQuestionIndex) }
    );
    if (!current()) return;
    publishedContentState.placementPending = false;
    publishedContentState.placementFeedback = null;
    publishedContentState.placementFinalizationKey = '';
    if (!result.completed) {
      renderPublishedPlacementAssessment(result.bundle);
      return;
    }
    if (result.continuationAvailable) {
      renderPublishedPlacementDecision(result);
      return;
    }
    renderPublishedPlacementResult(result);
  } catch (error) {
    if (!current()) return;
    publishedContentState.placementPending = false;
    publishedContentState.placementFeedback = null;
    if (backoff?.classify?.(error).temporary && cloud.stageLegacyPlacementAnswer) {
      backoff.pause(error);
      try { stage(); return; }
      catch (_) { showToast('تعذّر حفظ هذه الإجابة على الجهاز. أعد المحاولة.', 'danger', 4800); }
    }
    if (finalAnswer) {
      renderPublishedPlacementSaveError(bundle, selectedId, error);
      return;
    }
    showToast(publishedJourneyErrorText(error), 'danger', 4800);
    renderPublishedPlacementAssessment(bundle);
  }
}

function showPendingLegacyPlacement(bundle) {
  publishedContentState.placementPending = false;
  publishedContentState.placementFeedback = null;
  publishedContentState.placementBundle = bundle;
  if (bundle.session.status === 'active') { renderPublishedPlacementAssessment(bundle); return; }
  const root = publishedViewRoot();
  if (!root) return;
  setPublishedPlacementMode(true);
  const state = publishedElement('section', 'published-placement-transition');
  state.append(publishedElement('strong', '', 'إجابات الاختبار محفوظة'),
    publishedElement('span', '', 'النتيجة بانتظار الاعتماد السحابي.'),
    publishedButton('العودة إلى العوالم', 'published-action-btn', () => window.openPublishedWorldsRoot()));
  root.replaceChildren(state);
}

window.addEventListener('lootlingua:legacy-placement-synchronized', event => {
  const { owner, bundle: result, assessment } = event.detail || {};
  const pending = publishedContentState.placementBundle;
  if (owner !== window.auth?.currentUser?.uid || !pending?.pendingCloud || pending.session.assessmentId !== assessment || !result ||
      !document.querySelector('.published-placement-view, .published-placement-transition')) return;
  if (!result.completed) renderPublishedPlacementAssessment(result.bundle);
  else if (result.continuationAvailable) renderPublishedPlacementDecision(result);
  else renderPublishedPlacementResult(result);
});

function renderPublishedPlacementSaving(bundle) {
  const root = publishedViewRoot();
  if (!root) return;
  setPublishedPlacementMode(true);
  if (bundle) syncPublishedPlacementRoute(bundle);
  const state = publishedElement('section', 'published-placement-transition');
  state.append(
    publishedIcon('fa-solid fa-circle-notch fa-spin'),
    publishedElement('strong', '', 'جارٍ حفظ نتيجتك وكلمات البوابة...'),
    publishedElement('span', '', 'لن تحتاج إلى إعادة الإجابة عن السؤال الأخير.')
  );
  state.setAttribute('role', 'status');
  state.setAttribute('aria-live', 'polite');
  root.replaceChildren(state);
}

function renderPublishedPlacementSaveError(bundle, selectedId, error) {
  const root = publishedViewRoot();
  if (!root) return;
  setPublishedPlacementMode(true);
  const operation = String(error?.operation || '');
  const answerWasSaved = operation === 'save-placement-gate-result' ||
    operation === 'complete-placement-session' ||
    operation === 'advance-placement-journey';
  const gateResultWasSaved = operation === 'complete-placement-session' ||
    operation === 'advance-placement-journey';
  const sessionWasCompleted = operation === 'advance-placement-journey';
  const state = publishedElement('section', 'published-placement-result is-learning');
  state.append(
    publishedIcon('fa-solid fa-triangle-exclamation'),
    publishedElement('strong', '', 'تعذر إكمال حفظ نتيجة الاختبار.'),
    publishedElement(
      'p',
      '',
      sessionWasCompleted
        ? 'حُفظت نتيجة البوابة واكتملت الجلسة، لكن تعذر تحديث نقطة الرحلة. أعد محاولة هذه الخطوة فقط.'
        : gateResultWasSaved
          ? 'حُفظت نتيجة البوابة، لكن تعذر إتمام الجلسة. أعد محاولة هذه الخطوة فقط.'
        : answerWasSaved
          ? 'أضيفت كلمات البوابة وثُبتت إجابتك الأخيرة، لكن تعذر حفظ نتيجة البوابة. أعد محاولة هذه الخطوة فقط.'
        : 'لم نتلق تأكيد تثبيت الإجابة الأخيرة. أعد المحاولة؛ إن كانت وصلت إلى الخادم فسيُستكمل الحفظ دون تكرارها.'
    )
  );
  const code = String(error?.code || '').trim();
  if (code) state.append(publishedElement('span', 'published-placement-result-score', code));
  state.append(publishedButton(
    'إعادة محاولة الحفظ',
    'published-action-btn published-placement-primary',
    () => retryPublishedPlacementFinalization(bundle, selectedId),
    'fa-solid fa-rotate-right'
  ));
  root.replaceChildren(state);
}

async function retryPublishedPlacementFinalization(bundle, selectedId) {
  if (!bundle?.journey?.worldId || !bundle?.session?.assessmentId) return;
  if (publishedContentState.placementPending) return;
  const key = `${bundle.journey.worldId}/${bundle.session.assessmentId}`;
  publishedContentState.placementPending = true;
  publishedContentState.placementFinalizationKey = key;
  renderPublishedPlacementSaving(bundle);
  try {
    const api = getJourneyCloudApi();
    const result = selectedId
      ? await api.answerPlacementQuestion(
        bundle.journey.worldId,
        bundle.session.assessmentId,
        selectedId
      )
      : await api.finalizePlacementResult(
        bundle.journey.worldId,
        bundle.session.assessmentId
      );
    publishedContentState.placementPending = false;
    publishedContentState.placementFeedback = null;
    publishedContentState.placementFinalizationKey = '';
    if (result.continuationAvailable) {
      renderPublishedPlacementDecision(result);
    } else {
      renderPublishedPlacementResult(result);
    }
  } catch (error) {
    publishedContentState.placementPending = false;
    publishedContentState.placementFinalizationKey = '';
    renderPublishedPlacementSaveError(bundle, selectedId, error);
  }
}

function renderPublishedPlacementDecision(result) {
  const root = publishedViewRoot();
  if (!root) return;
  setPublishedPlacementMode(false);
  const session = result.session || {};
  const nextGateName = result.nextGate?.title || 'البوابة التالية';
  const section = publishedElement('section', 'published-placement-result is-passed');
  section.append(
    publishedIcon('fa-solid fa-circle-check'),
    publishedElement('strong', '', 'أحسنت، اجتزت هذه البوابة.'),
    publishedElement(
      'p',
      '',
      `نقطة التحديد التالية: ${nextGateName}`
    ),
    publishedElement(
      'span',
      'published-placement-result-score',
      `${Number(session.correctCount) || 0} / ${Number(session.totalQuestions) || 0}`
    )
  );
  const actions = publishedElement('div', 'published-placement-resume-actions');
  actions.append(
    publishedButton(
      'اختبر البوابة التالية',
      'published-action-btn published-placement-primary',
      () => continuePublishedPlacement(result),
      'fa-solid fa-arrow-left'
    ),
    publishedButton(
      'توقف هنا وابدأ رحلتك',
      'published-action-btn published-placement-secondary',
      () => stopPublishedPlacement(result),
      'fa-solid fa-book-open-reader'
    )
  );
  section.append(actions);
  root.replaceChildren(section);
}

async function continuePublishedPlacement(result) {
  if (publishedContentState.placementPending) return;
  publishedContentState.placementPending = true;
  const root = publishedViewRoot();
  if (root) {
    const state = publishedElement('section', 'published-placement-transition');
    state.append(
      publishedIcon('fa-solid fa-circle-notch fa-spin'),
      publishedElement('strong', '', 'جارٍ تجهيز البوابة التالية...'),
      publishedElement('span', '', result.nextGate?.title || 'البوابة التالية')
    );
    root.replaceChildren(state);
  }
  try {
    const bundle = await getJourneyCloudApi().continuePlacement(result.journey.worldId);
    publishedContentState.placementPending = false;
    publishedContentState.journey = bundle.journey;
    publishedContentState.activeJourney = bundle.journey;
    renderPublishedPlacementAssessment(bundle);
  } catch (error) {
    publishedContentState.placementPending = false;
    showToast(publishedJourneyErrorText(error), 'danger', 4800);
    renderPublishedPlacementDecision(result);
  }
}

async function stopPublishedPlacement(result) {
  if (publishedContentState.placementPending) return;
  publishedContentState.placementPending = true;
  try {
    const journey = await getJourneyCloudApi().stopPlacement(result.journey.worldId);
    publishedContentState.placementPending = false;
    publishedContentState.journey = journey;
    publishedContentState.activeJourney = journey;
    setPublishedPlacementMode(false);
    await openPublishedJourneyDestination(journey.worldId);
  } catch (error) {
    publishedContentState.placementPending = false;
    showToast(publishedJourneyErrorText(error), 'danger', 4800);
    renderPublishedPlacementDecision(result);
  }
}

function renderPublishedPlacementResult(result) {
  const root = publishedViewRoot();
  if (!root) return;
  setPublishedPlacementMode(false);
  const passed = Boolean(result.passed);
  const resultSession = result.session || result.bundle?.session || null;
  const section = publishedElement(
    'section',
    `published-placement-result ${passed ? 'is-passed' : 'is-learning'}`
  );
  section.append(publishedIcon(
    passed ? 'fa-solid fa-flag-checkered' : 'fa-solid fa-location-dot'
  ));
  section.append(publishedElement(
    'strong',
    '',
    result.error
      ? result.error
      : passed
        ? 'تم تحديد مستواك عند نهاية المحتوى المتاح.'
        : 'هذه أفضل نقطة لبدء رحلتك.'
  ));
  section.append(publishedElement(
    'p',
    '',
    passed
      ? 'تم اجتياز المحتوى المتاح في اختبار التحديد، وتبقى الكلمات ضمن رحلة المراجعة.'
      : 'أصبحت كلمات هذه البوابة في قاموسك، ويمكنك البدء بتعلّمها الآن.'
  ));
  if (resultSession?.totalQuestions) {
    section.append(publishedElement(
      'span',
      'published-placement-result-score',
      `${Number(resultSession.correctCount) || 0} / ${Number(resultSession.totalQuestions) || 0}`
    ));
  }
  const action = publishedButton(
    passed ? 'مراجعة العالم' : 'ابدأ رحلة التعلم',
    'published-action-btn published-placement-primary',
    () => {
      if (passed) {
        window.openPublishedWorld(result.journey?.worldId || result.session?.worldId);
      } else {
        window.loadPersonalDictionary();
      }
    },
    passed ? 'fa-solid fa-earth-americas' : 'fa-solid fa-book-open-reader'
  );
  section.append(action);
  root.replaceChildren(section);
}

function renderPublishedPlacementExit(bundle) {
  const root = publishedViewRoot();
  if (!root) return;
  const section = publishedElement('section', 'published-placement-exit-view');
  section.append(
    publishedIcon('fa-solid fa-door-open'),
    publishedElement('strong', '', 'ماذا تريد أن تفعل؟'),
    publishedElement('p', '', 'يمكنك متابعة الاختبار لاحقًا من نفس السؤال، أو إلغاؤه والبدء من أول بوابة.')
  );
  const actions = publishedElement('div', 'published-placement-exit-actions');
  actions.append(
    publishedButton(
      'متابعة الاختبار',
      'published-action-btn published-placement-primary',
      () => renderPublishedPlacementAssessment(bundle),
      'fa-solid fa-play'
    ),
    publishedButton(
      'متابعة لاحقًا',
      'published-action-btn',
      () => {
        setPublishedPlacementMode(false);
        window.openPublishedWorldsRoot();
      },
      'fa-regular fa-clock'
    ),
    publishedButton(
      'إلغاء والبدء من البداية',
      'published-action-btn published-placement-secondary',
      () => abandonPublishedPlacement(bundle),
      'fa-solid fa-arrow-rotate-left'
    )
  );
  section.append(actions);
  root.replaceChildren(section);
}

async function abandonPublishedPlacement(bundle) {
  if (publishedContentState.placementPending) return;
  publishedContentState.placementPending = true;
  try {
    const journey = await getJourneyCloudApi().abandonPlacementAndStartBeginning(
      bundle.journey.worldId
    );
    publishedContentState.placementPending = false;
    publishedContentState.placementBundle = null;
    publishedContentState.journey = journey;
    publishedContentState.activeJourney = journey;
    setPublishedPlacementMode(false);
    showToast('تم إلغاء اختبار التحديد وبدء الرحلة من البداية.', 'info', 4200);
    await openPublishedJourneyDestination(journey.worldId);
  } catch (error) {
    publishedContentState.placementPending = false;
    showToast(publishedJourneyErrorText(error), 'danger', 4800);
    renderPublishedPlacementExit(bundle);
  }
}

async function maybeRenderPublishedPlacementResume(journey, generation) {
  const pending = window.LootLinguaJourneyCloud?.readPendingLegacyPlacement?.(journey?.worldId || publishedContentState.route?.params?.worldId);
  if (pending) {
    if (generation === publishedContentState.generation) showPendingLegacyPlacement(pending);
    return true;
  }
  if (!journey || journey.placementStatus !== 'active') return false;
  try {
    const bundle = await getJourneyCloudApi().resumePlacement(journey.worldId);
    if (generation !== publishedContentState.generation) return true;
    clearPublishedJourneyError();
    renderPublishedPlacementResumePrompt(bundle);
  } catch (error) {
    if (generation !== publishedContentState.generation) return true;
    setPublishedJourneyError(
      error,
      'resume-placement',
      () => showPublishedPlacementResume(journey.worldId),
      journey.worldId
    );
    return false;
  }
  return true;
}

function publishedElement(tag, className, text) {
  const element = document.createElement(tag);
  if (className) element.className = className;
  if (text !== undefined && text !== null) element.textContent = String(text);
  return element;
}

function publishedIcon(className) {
  const icon = publishedElement('i', className || 'fa-solid fa-book-open');
  icon.setAttribute('aria-hidden', 'true');
  return icon;
}

function publishedButton(label, className, onClick, iconClass) {
  const button = publishedElement('button', className);
  button.type = 'button';
  if (iconClass) button.append(publishedIcon(iconClass));
  button.append(document.createTextNode(label));
  button.addEventListener('click', onClick);
  return button;
}

function setPublishedTabState(tab) {
  const published = tab !== 'custom';
  const nextTab = published ? 'published' : 'custom';
  const changed = publishedContentState.tab !== nextTab;
  publishedContentState.tab = nextTab;
  const publishedTab = document.getElementById('publishedWorldsTab');
  const customTab = document.getElementById('customWorldsTab');
  const publishedPanel = document.getElementById('publishedWorldsPanel');
  const customPanel = document.getElementById('customWorldsPanel');
  const tabs = document.querySelector('#worldsView .worlds-tabs');
  if (tabs) tabs.dataset.activeTab = nextTab;
  publishedTab?.classList.toggle('active', published);
  customTab?.classList.toggle('active', !published);
  publishedTab?.setAttribute('aria-selected', String(published));
  customTab?.setAttribute('aria-selected', String(!published));
  if (publishedPanel) publishedPanel.hidden = !published;
  if (customPanel) customPanel.hidden = published;
  const activePanel = published ? publishedPanel : customPanel;
  if (changed && activePanel) {
    activePanel.classList.remove('worlds-tab-panel-enter');
    void activePanel.offsetWidth;
    activePanel.classList.add('worlds-tab-panel-enter');
    clearTimeout(activePanel.__worldsTabEnterTimer);
    activePanel.__worldsTabEnterTimer = setTimeout(() => {
      activePanel.classList.remove('worlds-tab-panel-enter');
    }, 280);
  }
}

function setPublishedTabsVisible(visible) {
  const tabs = document.querySelector('#worldsView .worlds-tabs');
  if (tabs) tabs.hidden = !visible;
}

function publishedViewRoot() {
  return document.getElementById('publishedContentView');
}

function renderPublishedLoading(message) {
  const root = publishedViewRoot();
  if (!root) return;
  const loading = publishedElement('div', 'published-loading');
  const state = publishedElement('div', 'published-state published-state-loading');
  state.setAttribute('role', 'status');
  state.setAttribute('aria-live', 'polite');
  state.append(publishedIcon('fa-solid fa-circle-notch fa-spin'));
  state.append(publishedElement('strong', '', message || 'جارٍ تحميل المحتوى الجاهز...'));
  const skeletons = publishedElement('div', 'published-skeleton-list');
  for (let index = 0; index < 3; index += 1) {
    const skeleton = publishedElement('div', 'published-skeleton-card');
    skeleton.append(
      publishedElement('span', 'published-skeleton-visual'),
      publishedElement('span', 'published-skeleton-lines')
    );
    skeletons.append(skeleton);
  }
  loading.append(state, skeletons);
  root.replaceChildren(loading);
}

function logPublishedContentError(context, error) {
  const localHost = ['localhost', '127.0.0.1', '::1'].includes(location.hostname);
if (localHost) console.error(`[published-content:${context}]`, error);}

function publishedErrorMessage(level, error) {
  if (error?.code === 'published/not-found') return 'هذا المحتوى غير موجود أو لم يعد منشورًا.';
  const messages = {
    worlds: 'تعذر تحميل العوالم الجاهزة.',
    ranks: 'تعذر تحميل الرتب.',
    gates: 'تعذر تحميل البوابات.',
    words: 'تعذر تحميل كلمات البوابة.',
  };
  return messages[level] || 'تعذر تحميل المحتوى الجاهز.';
}

function renderPublishedError(level, error, retry) {
  const unavailable = window.LootLinguaCloudBackoff?.classify?.(error).temporary;
  if (!unavailable) console.error(`[published-content:${level}]`, error);


  const root = publishedViewRoot();
  if (!root) return;
  const notFound = error?.code === 'published/not-found';
  const state = publishedElement('div', 'published-state published-state-error');
  state.setAttribute('role', 'alert');
  state.append(publishedIcon(notFound
    ? 'fa-solid fa-map-location-dot'
    : 'fa-solid fa-triangle-exclamation'));
  state.append(publishedElement('strong', '', notFound ? 'المحتوى غير موجود' : 'تعذر التحميل'));
  state.append(publishedElement('p', '', unavailable
    ? 'هذا الجزء غير متاح على الجهاز الآن. أعد المحاولة عند عودة الاتصال أو الخدمة.'
    : publishedErrorMessage(level, error)));
  if (!notFound && typeof retry === 'function') {
    state.append(publishedButton(
      'إعادة المحاولة',
      'published-action-btn',
      retry,
      'fa-solid fa-rotate-right'
    ));
  } else {
    state.append(publishedButton(
      'العودة للعوالم الجاهزة',
      'published-action-btn',
      () => window.openPublishedWorldsRoot(),
      'fa-solid fa-arrow-right'
    ));
  }
  root.replaceChildren(state);
}

function renderPublishedEmpty(message, iconClass) {
  const state = publishedElement('div', 'published-state published-state-empty');
  state.setAttribute('role', 'status');
  state.append(publishedIcon(iconClass || 'fa-regular fa-folder-open'));
  state.append(publishedElement('strong', '', message));
  return state;
}

const PUBLISHED_WORLD_RECOMMENDATION_COPY = Object.freeze({
  matched: 'مقترح حسب اهتماماتك',
  available: 'متاح حاليًا',
});

function normalizePublishedInterestIds(values) {
  const schema = window.LootLinguaContentSchema;
  if (
    !Array.isArray(schema?.WORLD_INTEREST_IDS) ||
    typeof schema.normalizeWorldInterestTags !== 'function'
  ) return [];
  const allowed = new Set(schema.WORLD_INTEREST_IDS);
  return schema.normalizeWorldInterestTags(values).filter((interestId) => allowed.has(interestId));
}

function getPublishedViewerInterestIds() {
  try {
    const state = window.LootLinguaEntryExperienceController?.getState?.();
    if (state?.interestsStatus !== 'selected') return [];
    return normalizePublishedInterestIds(state.interestIds);
  } catch (_) {
    return [];
  }
}

function getPublishedWorldRecommendation(world, viewerInterestIds) {
  const schema = window.LootLinguaContentSchema;
  const selected = normalizePublishedInterestIds(viewerInterestIds);
  const primaryInterest = typeof schema?.normalizeWorldInterest === 'function'
    ? schema.normalizeWorldInterest(world?.primaryInterest)
    : 'unknown';
  const interestTags = normalizePublishedInterestIds(world?.interestTags);
  const matchedInterestId = selected.find((interestId) => (
    interestId === primaryInterest || interestTags.includes(interestId)
  ));
  if (matchedInterestId) {
    return {
      kind: 'interest-match',
      label: PUBLISHED_WORLD_RECOMMENDATION_COPY.matched,
      matchedInterestId,
    };
  }
  if (world?.comingSoon === true || world?.isComingSoon === true) {
    return { kind: 'upcoming', label: '', matchedInterestId: '' };
  }
  return {
    kind: 'available',
    label: PUBLISHED_WORLD_RECOMMENDATION_COPY.available,
    matchedInterestId: '',
  };
}

async function loadEntryWorldChoices(interestIds, options) {
  const api = getPublishedContentApi();
  const worlds = await api.listPublishedWorlds({ force: Boolean(options?.force) });
  return worlds.filter((world) => world?.comingSoon !== true && world?.isComingSoon !== true)
    .map((world, index) => ({
      ...world,
      recommendation: getPublishedWorldRecommendation(world, interestIds),
      __entryOrder: index,
    }))
    .sort((left, right) => {
      const leftMatched = left.recommendation?.kind === 'interest-match' ? 0 : 1;
      const rightMatched = right.recommendation?.kind === 'interest-match' ? 0 : 1;
      return leftMatched - rightMatched || left.__entryOrder - right.__entryOrder;
    })
    .map(({ __entryOrder, ...world }) => world);
}

async function loadEntryWorldStructure(worldId, options) {
  const api = getPublishedContentApi();
  const settings = { force: Boolean(options?.force) };
  const [world, ranks] = await Promise.all([
    api.getPublishedWorld(worldId),
    api.listPublishedRanks(worldId, settings),
  ]);
  const gatesByRank = new Map(await Promise.all(ranks.map(async (rank) => [
    String(rank.rankId || ''),
    await api.listPublishedGates(worldId, rank.rankId, settings),
  ])));
  const gates = ranks.flatMap((rank) => (gatesByRank.get(String(rank.rankId || '')) || []).map((gate) => ({
    ...gate,
    rankId: String(rank.rankId || ''),
    cefrLevel: rank.cefrLevel || 'unclassified',
  })));
  return { world, ranks, gates };
}

async function loadEntryRankPreview(worldId, rankId, options) {
  const api = getPublishedContentApi();
  const settings = { force: Boolean(options?.force) };
  const [rank, gates] = await Promise.all([
    api.getPublishedRank(worldId, rankId),
    api.listPublishedGates(worldId, rankId, settings),
  ]);
  return { rank, gates };
}

async function loadEntryGatePreview(worldId, rankId, gateId) {
  const api = getPublishedContentApi();
  const [gate, page] = await Promise.all([
    api.getPublishedGate(worldId, rankId, gateId),
    api.listPublishedGateWords(worldId, rankId, gateId, { pageSize: 3 }),
  ]);
  return {
    gate,
    words: Array.isArray(page?.items) ? page.items.slice(0, 3) : [],
  };
}

async function loadEntryJourneyContext(journey, options) {
  const worldId = String(journey?.worldId || '');
  if (!worldId) return { world: null, rank: null, gate: null };
  const api = getPublishedContentApi();
  const settings = { force: Boolean(options?.force) };
  const world = await api.getPublishedWorld(worldId);
  const rankId = String(journey?.activeRankId || journey?.currentRankId || '');
  const gateId = String(journey?.activeGateId || journey?.currentGateId || '');
  const rank = rankId ? await api.getPublishedRank(worldId, rankId) : null;
  const gate = rankId && gateId ? await api.getPublishedGate(worldId, rankId, gateId) : null;
  return { world, rank, gate };
}

const ENTRY_PREVIEW_API = Object.freeze({
  loadWorldChoices: loadEntryWorldChoices,
  loadWorldStructure: loadEntryWorldStructure,
  loadRankPreview: loadEntryRankPreview,
  loadGatePreview: loadEntryGatePreview,
  loadJourneyContext: loadEntryJourneyContext,
});

Object.defineProperty(window, 'LootLinguaWorldsEntryPreview', {
  value: ENTRY_PREVIEW_API,
  configurable: false,
  enumerable: true,
  writable: false,
});

window.dispatchEvent(new CustomEvent('lootlingua:worlds-entry-preview-ready'));

function appendMetaChip(container, text, iconClass, className) {
  if (text === undefined || text === null || text === '') return;
  const chip = publishedElement(
    'span',
    ['published-meta-chip', String(className || '').trim()].filter(Boolean).join(' ')
  );
  if (iconClass) chip.append(publishedIcon(iconClass));
  chip.append(document.createTextNode(String(text)));
  container.append(chip);
}

function getPublishedVisualFallback(item, kind) {
  const identity = [
    item?.title,
    item?.name,
    item?.category,
    item?.theme,
    item?.description,
  ].filter(Boolean).join(' ').toLowerCase();
  const themed = [
    { match: /game|gaming|minecraft|pubg|لعب|ألعاب/, theme: 'games', icon: 'fa-solid fa-gamepad' },
    { match: /film|movie|cinema|فيلم|سينما/, theme: 'cinema', icon: 'fa-solid fa-film' },
    { match: /treasure|loot|chest|كنز|صندوق/, theme: 'loot', icon: 'fa-solid fa-box-open' },
    { match: /battle|combat|war|sword|fantasy|قتال|حرب|سيف/, theme: 'adventure', icon: 'fa-solid fa-shield-halved' },
    { match: /space|science|planet|فضاء|علوم|كوكب/, theme: 'science', icon: 'fa-solid fa-rocket' },
    { match: /star|legend|hero|نجم|أسطور|بطل/, theme: 'legend', icon: 'fa-solid fa-star' },
    { match: /book|language|dictionary|word|كتاب|لغة|قاموس|كلمات/, theme: 'knowledge', icon: 'fa-solid fa-book-open' },
  ].find((entry) => entry.match.test(identity));
  if (themed) return themed;
  const defaults = {
    world: { theme: 'world', icon: 'fa-solid fa-earth-americas' },
    rank: { theme: 'rank', icon: 'fa-solid fa-ranking-star' },
    gate: { theme: 'gate', icon: 'fa-solid fa-dungeon' },
  };
  return defaults[kind] || { theme: 'knowledge', icon: 'fa-solid fa-book-open' };
}

function appendPublishedVisual(card, item, kind) {
  const visual = publishedElement('span', 'published-card-visual');
  const cover = String(item.cover || item.coverUrl || item.imageUrl || item.image || '').trim();
  const icon = String(item.icon || '').trim();
  const fallback = getPublishedVisualFallback(item, kind);
  visual.classList.add(`published-visual-${fallback.theme}`);
  const showFallback = () => {
    visual.replaceChildren(publishedIcon(fallback.icon));
    visual.classList.add('published-card-visual-fallback');
  };
  if (cover) {
    const image = document.createElement('img');
    image.src = cover;
    image.alt = '';
    image.loading = 'lazy';
    image.decoding = 'async';
    image.addEventListener('error', showFallback, { once: true });
    visual.append(image);
  } else if (/^(fa-|fas |far |fab )/.test(icon)) {
    visual.append(publishedIcon(icon));
  } else if (icon && /\p{Extended_Pictographic}/u.test(icon)) {
    visual.append(publishedElement('span', 'published-card-emoji', icon));
  } else {
    showFallback();
  }
  card.append(visual);
}

function makePublishedHierarchyCard(kind, item, onClick, options) {
  const journeyState = String(options?.journeyState || '');
  const blocked = Boolean(options?.blocked);
  const stateClass = journeyState ? ` published-card-journey-${journeyState}` : '';
  const card = publishedElement(
    'button',
    `published-card published-card-${kind}${stateClass}`
  );
  card.type = 'button';
  if (blocked) {
    card.setAttribute('aria-disabled', 'true');
    card.addEventListener('click', (event) => {
      event.preventDefault();
      event.stopPropagation();
      card.classList.remove('published-card-lock-nudge');
      void card.offsetWidth;
      card.classList.add('published-card-lock-nudge');
      clearTimeout(card.__publishedLockTimer);
      card.__publishedLockTimer = setTimeout(() => {
        card.classList.remove('published-card-lock-nudge');
      }, 360);
      showToast('أكمل البوابة السابقة لفتح هذه البوابة.', 'info', 3200);
    });
  } else {
    card.addEventListener('click', onClick);
  }
  appendPublishedVisual(card, item, kind);
  if (journeyState === 'locked') {
    const lock = publishedElement('span', 'published-card-lock');
    lock.append(
      publishedIcon('fa-solid fa-lock'),
      publishedElement('span', '', kind === 'rank' ? 'رتبة مقفلة' : 'بوابة مقفلة')
    );
    card.append(lock);
  }

  const body = publishedElement('span', 'published-card-body');
  body.append(publishedElement('strong', 'published-card-title', item.title || item.name || 'بدون اسم'));
  const description = item.description || item.subtitle;
  if (description) body.append(publishedElement('span', 'published-card-description', description));
  const meta = publishedElement('span', 'published-card-meta');
  const recommendation = kind === 'world' ? options?.recommendation : null;
  if (recommendation?.label) {
    appendMetaChip(
      meta,
      recommendation.label,
      recommendation.kind === 'interest-match'
        ? 'fa-solid fa-wand-magic-sparkles'
        : 'fa-solid fa-circle-check',
      recommendation.kind === 'interest-match'
        ? 'published-meta-chip-recommendation'
        : 'published-meta-chip-availability'
    );
    card.dataset.recommendation = recommendation.kind;
  }
  if (item.difficulty) appendMetaChip(meta, item.difficulty, 'fa-solid fa-signal');
  if (item.category) appendMetaChip(meta, item.category, 'fa-solid fa-tag');
  if (kind === 'world' && Number.isFinite(Number(item.gateCount))) {
    appendMetaChip(meta, `${Number(item.gateCount)} بوابة`, 'fa-solid fa-dungeon');
  }
  if (kind === 'rank' && Number.isFinite(Number(item.gateCount))) {
    appendMetaChip(meta, `${Number(item.gateCount)} بوابة`, 'fa-solid fa-dungeon');
  }
  if (kind === 'gate' && Number.isFinite(Number(item.wordCount))) {
    appendMetaChip(meta, `${Number(item.wordCount)} كلمة`, 'fa-solid fa-language');
  }
  if (kind !== 'world' && Number.isFinite(Number(item.order))) {
    appendMetaChip(meta, `الترتيب ${Number(item.order) + 1}`, 'fa-solid fa-arrow-down-1-9');
  }
  if (item.comingSoon === true || item.isComingSoon === true) {
    appendMetaChip(meta, 'قريبًا', 'fa-regular fa-clock');
  }
  if (journeyState) {
    const stateIcons = {
      locked: 'fa-solid fa-lock',
      available: 'fa-solid fa-unlock-keyhole',
      learning: 'fa-solid fa-book-open-reader',
      ready: 'fa-solid fa-circle-check',
      cleared: 'fa-solid fa-flag-checkered',
      mastered: 'fa-solid fa-crown',
    };
    appendMetaChip(
      meta,
      getJourneyContract().gateStatusLabel(journeyState),
      stateIcons[journeyState] || 'fa-solid fa-lock'
    );
  }
  if (kind === 'rank' && options?.rankProgress?.completed) {
    appendMetaChip(meta, 'رتبة مكتملة', 'fa-solid fa-trophy');
  }
  if (kind === 'rank' && options?.rankProgress?.mastered) {
    appendMetaChip(meta, 'رتبة متقنة', 'fa-solid fa-crown');
  } else if (kind === 'rank' && options?.rankProgress?.hasNewContent) {
    appendMetaChip(meta, 'محتوى جديد', 'fa-solid fa-sparkles');
  }
  const footer = publishedElement('span', 'published-card-footer');
  footer.append(meta);
  const actionLabels = {
    world: 'استكشف العالم',
    rank: 'عرض البوابات',
    gate: 'معاينة الكلمات',
  };
  const action = publishedElement('span', 'published-card-action');
  action.append(
    document.createTextNode(actionLabels[kind] || 'فتح'),
    publishedIcon('fa-solid fa-arrow-left')
  );
  footer.append(action);
  body.append(footer);
  card.append(body);
  return card;
}

const PUBLISHED_JOURNEY_PRESENTATION = Object.freeze({
  locked: Object.freeze({ label: 'مقفلة', icon: 'fa-solid fa-lock' }),
  available: Object.freeze({ label: 'متاحة', icon: 'fa-solid fa-unlock-keyhole' }),
  learning: Object.freeze({ label: 'قيد التعلم', icon: 'fa-solid fa-book-open-reader' }),
  ready: Object.freeze({ label: 'جاهزة للاجتياز', icon: 'fa-solid fa-flag-checkered' }),
  cleared: Object.freeze({ label: 'مكتملة', icon: 'fa-solid fa-circle-check' }),
  mastered: Object.freeze({ label: 'متقنة', icon: 'fa-solid fa-crown' }),
});

function publishedJourneyPresentation(state) {
  return PUBLISHED_JOURNEY_PRESENTATION[state] || PUBLISHED_JOURNEY_PRESENTATION.locked;
}

function publishedRankJourneyState(rank, journey, activeJourney, rankProgress) {
  if (rankProgress?.mastered) return 'mastered';
  if (rankProgress?.completed) return 'cleared';
  if (!getJourneyContract().canAccessRank(rank, journey)) return 'locked';
  if (
    String(activeJourney?.worldId || '') === String(rank?.worldId || journey?.worldId || '') &&
    String(activeJourney?.activeRankId || '') === String(rank?.rankId || '')
  ) return 'learning';
  return 'available';
}

function bindPublishedLockedNode(node, message) {
  node.setAttribute('aria-disabled', 'true');
  node.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    node.classList.remove('published-journey-node-nudge');
    void node.offsetWidth;
    node.classList.add('published-journey-node-nudge');
    clearTimeout(node.__publishedLockTimer);
    node.__publishedLockTimer = setTimeout(() => {
      node.classList.remove('published-journey-node-nudge');
    }, 360);
    showToast(message, 'info', 3200);
  });
}

function makePublishedRankJourneyNode(world, rank, state, rankProgress, activeJourney, onClick) {
  const presentation = publishedJourneyPresentation(state);
  const current = String(activeJourney?.worldId || '') === String(world?.worldId || '') &&
    String(activeJourney?.activeRankId || '') === String(rank?.rankId || '');
  const node = publishedElement('button', `published-journey-node published-rank-node is-${state}${current ? ' is-current' : ''}`);
  node.type = 'button';
  node.dataset.journeyState = state;
  node.dataset.gateId = String(gate.gateId || '');
  const marker = publishedElement('span', 'published-journey-node-marker');
  marker.append(publishedIcon(presentation.icon));
  const copy = publishedElement('span', 'published-journey-node-copy');
  const heading = publishedElement('span', 'published-journey-node-heading');
  heading.append(
    publishedElement('strong', '', rank.title || 'رتبة بلا اسم'),
    publishedElement('small', `published-journey-status is-${state}`, presentation.label)
  );
  copy.append(heading);
  if (current) copy.append(publishedElement('small', 'published-journey-current-marker', '\u0623\u0646\u062a \u0647\u0646\u0627'));
  const summaryParts = [];
  if (Number.isFinite(Number(rank.gateCount))) summaryParts.push(`${Number(rank.gateCount)} بوابة`);
  if (Number.isFinite(Number(rank.wordCount))) summaryParts.push(`${Number(rank.wordCount)} كلمة`);
  if (rank.description || rank.subtitle) {
    copy.append(publishedElement('span', 'published-journey-node-description', rank.description || rank.subtitle));
  }
  if (summaryParts.length) copy.append(publishedElement('small', 'published-journey-node-meta', summaryParts.join(' · ')));
  if (rankProgress?.hasNewContent) {
    copy.append(publishedElement('small', 'published-journey-new-content', 'أضيف محتوى جديد'));
  }
  const actionLabels = {
    locked: 'تُفتح بعد الرتبة السابقة',
    available: 'عرض البوابات',
    learning: 'متابعة البوابات',
    cleared: 'مراجعة البوابات',
    mastered: 'مراجعة البوابات',
  };
  const action = publishedElement('span', 'published-journey-node-action', actionLabels[state] || 'عرض البوابات');
  if (state !== 'locked') action.append(publishedIcon('fa-solid fa-arrow-left'));
  node.append(marker, copy, action);
  if (state === 'locked') {
    bindPublishedLockedNode(node, 'أكمل الرتبة السابقة لفتح هذه الرتبة.');
  } else {
    node.addEventListener('click', onClick);
  }
  node.setAttribute('aria-label', `${rank.title || 'الرتبة'} — ${presentation.label}`);
  return node;
}

function publishedGateProgressPercent(state, progress) {
  if (state === 'ready' || state === 'cleared' || state === 'mastered') return 100;
  if (state !== 'learning') return 0;
  const steps = Math.max(0, Number(progress?.evidenceStepCount) || 0);
  const totalSteps = Math.max(steps, Number(progress?.totalEvidenceSteps) || 0);
  if (totalSteps) return Math.min(100, Math.round((steps / totalSteps) * 100));
  const ready = Math.max(0, Number(progress?.readyWordCount) || 0);
  const total = Math.max(ready, Number(progress?.requiredWordCount) || Number(progress?.wordCountAtLoad) || 0);
  return total ? Math.min(100, Math.round((ready / total) * 100)) : 0;
}

function animatePublishedGateProgress(fill, percent) {
  if (!fill) return;
  const next = Math.max(0, Math.min(100, Number(percent) || 0));
  fill.style.width = '0%';
  requestAnimationFrame(() => requestAnimationFrame(() => {
    if (fill.isConnected) fill.style.width = `${next}%`;
  }));
}

// Presentation only: translates existing journey state into one immediate
// objective and one real outcome. It does not alter SRS, XP, Gate Clear, or
// any journey data.
function publishedGateMissionBrief(gate, state, progress, action, review) {
  const wordCount = Math.max(0, Number(gate?.wordCount) || 0);
  const continueText = action === 'next' ? 'تابع إلى البوابة التالية.' : (action === 'explore' ? 'استكشف العوالم.' : '');
  const missionByState = {
    locked: {
      label: 'المهمة التالية',
      objective: 'أكمل البوابة السابقة حتى يصبح هذا الطريق متاحًا.',
      outcome: 'يفتح مسار جديد في رحلتك.',
      icon: 'fa-solid fa-lock',
    },
    available: {
      label: 'مهمة جديدة',
      objective: action === 'choose-start' ? 'اختر نقطة البداية.' : action === 'start' ? 'ابدأ رحلتك في هذا العالم.'
        : (wordCount ? `أضف كلمات البوابة (${wordCount}) إلى قاموسك.` : 'أضف كلمات البوابة إلى قاموسك.'),
      outcome: ['start', 'choose-start'].includes(action) ? '' : 'بعد الإضافة، راجع الكلمات من هذه البوابة.',
      icon: 'fa-solid fa-scroll',
    },
    learning: {
      label: 'المهمة الحالية',
      objective: review?.kind === 'due' ? 'ابدأ المراجعة الرسمية.'
        : (review?.kind === 'waiting' ? 'تدرّب لحد موعد المراجعة.' : 'راجع كلمات البوابة.'),
      outcome: '',
      icon: 'fa-solid fa-crosshairs',
    },
    ready: {
      label: 'تحدّي البوابة',
      objective: progress?.activeClearAttemptId
        ? 'أكمل التحدّي الذي بدأته.'
        : 'ابدأ اختبار اجتياز البوابة.',
      outcome: 'النجاح يفتح الطريق التالي في الرحلة.',
      icon: 'fa-solid fa-flag-checkered',
    },
    cleared: {
      label: 'مهمة مكتملة',
      objective: continueText || 'اجتزت هذه البوابة.',
      outcome: '',
      icon: 'fa-solid fa-unlock-keyhole',
    },
    mastered: {
      label: 'إتقان مُكتسب',
      objective: continueText || 'أتقنت كلمات هذه البوابة.',
      outcome: 'شارة الإتقان محفوظة لك.',
      icon: 'fa-solid fa-crown',
    },
  };
  return missionByState[state] || missionByState.available;
}

function makePublishedGateMissionBrief(gate, state, progress, action, review) {
  const mission = publishedGateMissionBrief(gate, state, progress, action, review);
  const block = publishedElement('aside', `published-gate-mission is-${state}`);
  const icon = publishedElement('span', 'published-gate-mission-icon');
  icon.append(publishedIcon(mission.icon));
  const copy = publishedElement('span', 'published-gate-mission-copy');
  copy.append(
    publishedElement('small', '', mission.label),
    publishedElement('strong', '', mission.objective)
  );
  if (mission.outcome) copy.append(publishedElement('span', 'published-gate-mission-outcome', mission.outcome));
  block.append(icon, copy);
  return block;
}

const GATE_QUIZ_MODE_CARDS = [
  { id: 'flashcards', icon: 'fa-solid fa-layer-group', title: 'بطاقات الذاكرة', copy: 'تدريب على كلمات البوابة فقط، بدون رفع الإتقان أو جاهزية البوابة.' },
  { id: 'timeAttack', icon: 'fa-solid fa-stopwatch', title: 'الهروب من النسيان', copy: 'تحدٍّ سريع بكلمات هذه البوابة فقط.' },
  { id: 'scramble', icon: 'fa-solid fa-shuffle', title: 'الصندوق المشفّر', copy: 'رتّب الحروف لتثبيت كلمات هذه البوابة.' },
  { id: 'matching', icon: 'fa-solid fa-link', title: 'مطابقة الكلمات', copy: 'اربط كلمات البوابة بمعانيها.' },
];

let activePublishedGatePicker = null;

function publishedLessonContext(world, rank, gate) {
  return { worldId: world.worldId, rankId: rank.rankId, gateId: gate.gateId };
}

async function openPublishedGateQuizPicker(world, rank, gate, { gamesOnly = false } = {}) {
  if (!gamesOnly && isPublishedGateWordsLoading()) {
    showToast('استنى لحد ما يكتمل تحميل كلمات البوابة، وبعدها ابدأ الاختبار.', 'info', 4200);
    return;
  }
  activePublishedGatePicker?.close(false);
  const progress = publishedContentState.gateProgress;
  const origin = currentView;
  const owner = window.__lootlinguaAuthGeneration;
  const navigation = window.__dictionaryNavigationGeneration;
  const pickerCurrent = () => currentView === origin && window.__lootlinguaAuthGeneration === owner &&
    window.__dictionaryNavigationGeneration === navigation &&
    (origin !== 'worlds' || isPublishedGateRoute(world.worldId, rank.rankId, gate.gateId));
  const currentProgress = () => publishedContentState.gateProgress || progress;
  const lesson = publishedLessonContext(world, rank, gate);
  if (!(await getJourneyCloudApi().getGateLessonAccess(lesson).catch(() => null))?.allowed) {
    if (pickerCurrent()) showToast('أكمل تعلّم كلمات البوابة أولًا.', 'info');
    return false;
  }
  let words = [];
  let quizError = '';
  if (!gamesOnly) {
    try {
      words = await getJourneyCloudApi().getGateQuizWords(world.worldId, rank.rankId, gate.gateId, { progress, force: true });
    } catch (error) {
      quizError = publishedJourneyErrorText(error);
    }
    if (!quizError && !words.length) quizError = 'لا توجد كلمات محمّلة لاختبارات هذه البوابة.';
  }
  if (!pickerCurrent() || activePublishedGatePicker) return;
  const dueWordKeys = progress?.status === 'learning' ? words.map((word) => {
    const status = window.LootLinguaLearningEvidence?.getWordGateReadiness?.(word)?.status;
    return ['needs-first-review', 'second-review-available', 'next-day-review-available'].includes(status) ? String(window.LootLinguaWordLifecycle?.wordKeyOf?.(word) || word?.wordKey || '') : '';
  }).filter(Boolean) : [];
  const officialReviewDueWordKeys = window.LootLinguaGateRunner?.reviewIsDue(progress) ? dueWordKeys : [];
  const isOfficialReview = dueWordKeys.length > 0;
  const reviewFirst = !gamesOnly && (isOfficialReview || (progress?.status === 'learning' && publishedGateReviewPresentation(progress).kind === 'due'));
  const pickerTitle = gamesOnly ? 'خيارات التدريب' : (reviewFirst ? 'المراجعة الرسمية للبوابة' : 'مراجعة كلمات البوابة');
  const shell = document.createElement('section');
  shell.id = 'publishedGateQuizPicker';
  shell.className = 'published-gate-quiz-picker';
  shell.setAttribute('role', 'dialog');
  shell.setAttribute('aria-modal', 'true');
  shell.setAttribute('aria-label', pickerTitle);
  const listeners = new AbortController();
  let lockTimer = null;
  const close = (returnToGate = true) => {
    clearTimeout(lockTimer);
    listeners.abort();
    if (activePublishedGatePicker?.close === close) activePublishedGatePicker = null;
    window.LootLinguaModalFocus?.close(shell, { restoreFocus: returnToGate });
    shell.remove();
    if (returnToGate && origin !== 'worlds') window.openPublishedGate(world.worldId, rank.rankId, gate.gateId);
  };
  const practiceLocked = () => currentProgress()?.status === 'ready' || window.LootLinguaGateRunner?.reviewIsDue(currentProgress()) === true;
  const flashcardsLocked = () => {
    const current = currentProgress();
    return current?.status === 'learning' && ((current === progress && isOfficialReview) || publishedGateReviewPresentation(current).kind === 'due');
  };
  shell.innerHTML = `
    <button type="button" class="published-gate-quiz-backdrop" aria-label="إغلاق"></button>
    <div class="published-gate-quiz-card">
      <button type="button" class="published-gate-quiz-close" aria-label="إغلاق"><i class="fa-solid fa-xmark" aria-hidden="true"></i></button>
      <span class="published-gate-quiz-kicker"><i class="fa-solid fa-crosshairs" aria-hidden="true"></i> ${pickerTitle}</span>
      <h2>${escapeHtml(gate.title || 'البوابة الحالية')}</h2>
      ${words.length ? `<p>الأسئلة من <strong>هذه البوابة فقط (${words.length})</strong>.${isOfficialReview ? ` كلمات مستحقة الآن: ${new Set(dueWordKeys).size}.` : ''}</p>` : ''}
      ${quizError ? `<p id="publishedGateQuizUnavailable">${escapeHtml(quizError)}</p>` : ''}
      <div class="published-gate-quiz-modes"></div>
      <small class="published-gate-quiz-note">${gamesOnly ? 'التدريب ما بيرفع الإتقان أو جاهزية البوابة.' : 'الإجابات الصح قد تطوّر الإتقان حسب شروط المراجعة. جاهزية البوابة إلها أدلتها وشروطها. التدريب ما بيرفع أيًّا منهما.'}</small>
    </div>`;
  const choose = async (mode) => {
    if (!pickerCurrent() || !words.length || (mode === 'flashcards' && flashcardsLocked())) return;
    close(false);
    const started = await window.startGateQuiz?.(mode, {
      words,
      worldId: world.worldId,
      rankId: rank.rankId,
      gateId: gate.gateId,
      isGateFlashcardsLocked: flashcardsLocked,
      officialReviewGate: officialReviewDueWordKeys.length ? { worldId: world.worldId, rankId: rank.rankId, gateId: gate.gateId } : null,
      officialReviewDueWordKeys,
    });
    if (!started) window.openPublishedGate(world.worldId, rank.rankId, gate.gateId);
  };
  const modes = shell.querySelector('.published-gate-quiz-modes');
  const [flashcards, ...progressModes] = GATE_QUIZ_MODE_CARDS;
  const addMode = mode => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = `published-gate-quiz-mode is-${mode.id}`;
    button.innerHTML = `<i class="${mode.icon}" aria-hidden="true"></i><span><strong>${mode.title}</strong><small>${mode.copy}</small></span>`;
    button.disabled = !words.length;
    if (!words.length) button.setAttribute('aria-describedby', 'publishedGateQuizUnavailable');
    button.addEventListener('click', () => { void choose(mode.id); });
    modes.append(button);
    return button;
  };
  const addProgressModes = () => {
    modes.append(publishedElement('h3', 'published-gate-quiz-group-label quiz-category-title is-progress', 'اختبارات التقدّم'));
    progressModes.forEach(addMode);
  };
  if (reviewFirst) addProgressModes();
  const practiceTitle = publishedElement('h3', 'published-gate-quiz-group-label quiz-category-title', 'العب وتدرّب');
  practiceTitle.append(publishedElement('span', 'quiz-category-tag', 'تدريب فقط'));
  modes.append(practiceTitle);
  const lockNote = publishedElement('p', 'gate-runner-review-lock');
  lockNote.id = 'publishedGatePracticeLock';
  lockNote.setAttribute('role', 'status');
  modes.append(lockNote);
  const flashcardButton = gamesOnly ? null : addMode(flashcards);
  const gameInputs = {
    worldId: world.worldId, rankId: rank.rankId, gateId: gate.gateId, title: gate.title, progress, practiceLocked,
    isCurrent: () => pickerCurrent() && shell.isConnected, isSourceCurrent: () => pickerCurrent() && shell.isConnected,
  };
  const games = [
    ['learning', 'ready'].includes(progress?.status) && window.LootLinguaGateRunner?.render?.(gameInputs),
    ['learning', 'ready', 'cleared', 'mastered'].includes(progress?.status) && window.LootLinguaBots?.renderGate?.(gameInputs),
  ].filter(Boolean);
  modes.append(...games);
  if (!gamesOnly && !reviewFirst) addProgressModes();

  function syncTrainingLocks() {
    clearTimeout(lockTimer);
    const gamesLocked = games.length > 0 && practiceLocked();
    const cardsLocked = flashcardButton && flashcardsLocked();
    lockNote.hidden = !gamesLocked && !cardsLocked;
    if (gamesLocked && currentProgress()?.status === 'ready') {
      lockNote.textContent = 'الألعاب مقفلة حتى تجتاز البوابة.';
    } else if (gamesLocked || cardsLocked) {
      const locked = gamesLocked && cardsLocked ? 'الألعاب وبطاقات الذاكرة' : (gamesLocked ? 'الألعاب' : 'بطاقات الذاكرة');
      lockNote.textContent = locked + ' مقفلة حتى تكمّل المراجعة الرسمية.';
    }
    if (flashcardButton) {
      flashcardButton.disabled = !words.length || Boolean(cardsLocked);
      if (cardsLocked) flashcardButton.setAttribute('aria-describedby', lockNote.id);
      else if (!words.length) flashcardButton.setAttribute('aria-describedby', 'publishedGateQuizUnavailable');
      else flashcardButton.removeAttribute('aria-describedby');
    }
    for (const game of games) {
      const button = game.querySelector('.gate-runner-launch');
      if (!button) continue;
      if (button.getAttribute('aria-busy') !== 'true') button.disabled = gamesLocked;
      if (gamesLocked) button.setAttribute('aria-describedby', lockNote.id);
      else button.removeAttribute('aria-describedby');
    }
    const delay = publishedTimestampMillis(currentProgress()?.readinessNextAt) - publishedEffectiveNow();
    if (delay > 0) lockTimer = setTimeout(syncTrainingLocks, Math.min(delay, 2147483647));
  }
  activePublishedGatePicker = { close, syncTrainingLocks };
  for (const event of ['lootlingua:dictionary-navigation', 'lootlingua:auth-state']) {
    window.addEventListener(event, () => close(false), { signal: listeners.signal });
  }
  syncTrainingLocks();
  shell.querySelector('.published-gate-quiz-backdrop')?.addEventListener('click', close);
  shell.querySelector('.published-gate-quiz-close')?.addEventListener('click', close);
  shell.addEventListener('keydown', (event) => { if (event.key === 'Escape') close(); });
  document.body.append(shell);
  requestAnimationFrame(() => shell.classList.add('is-visible'));
  if (window.LootLinguaModalFocus) window.LootLinguaModalFocus.open(shell, { dialog: shell.querySelector('.published-gate-quiz-card'), onEscape: close });
  else shell.querySelector('.published-gate-quiz-mode')?.focus();
  return true;
}

// Smart Journey notifications use this entry point instead of the general
// Quiz page. The complete hierarchy and its loaded progress are fetched before
// the picker opens, so the notification stays restricted to this exact Gate.
window.openPublishedGatePractice = async function openPublishedGatePractice(worldId, rankId, gateId) {
  try {
    const content = getPublishedContentApi();
    const journey = getJourneyCloudApi();
    const [world, rank, gate, progress] = await Promise.all([
      content.getPublishedWorld(worldId),
      content.getPublishedRank(worldId, rankId),
      content.getPublishedGate(worldId, rankId, gateId),
      journey.getGateProgress(worldId, rankId, gateId, { force: true }),
    ]);
    if (!world || !rank || !gate || !progress?.loadedAt ||
      !['learning', 'ready', 'cleared'].includes(String(progress.status || ''))) {
      await window.openPublishedGate?.(worldId, rankId, gateId);
      return false;
    }
    publishedContentState.gateProgress = progress;
    publishedContentState.gateProgressById.set(String(gateId), progress);
    if (!(await journey.getGateLessonAccess({ worldId, rankId, gateId }, { progress })).allowed) {
      await window.openPublishedGate(worldId, rankId, gateId);
      return false;
    }
    // Pass guided:true so the onboarding guard does not block this legitimate
    // gate-practice entry point (notification-triggered practice on the user's
    // active gate should always open during an active guided journey).
    const viewOpened = window.loadQuizView?.({ skipResume: true, guided: true });
    if (viewOpened === false) return false;
    return await openPublishedGateQuizPicker(world, rank, gate) !== false;
  } catch (error) {
    showToast(publishedJourneyErrorText(error), 'danger', 4800);
    return false;
  }
};

function makePublishedGateJourneyNode(world, rank, gate, state, progress, activeJourney, onClick) {
  const presentation = publishedJourneyPresentation(state);
  const current = String(activeJourney?.worldId || '') === String(world?.worldId || '') &&
    String(activeJourney?.activeGateId || '') === String(gate?.gateId || '');
  const node = publishedElement(
    'button',
    `published-journey-node published-gate-node is-${state}${current ? ' is-current' : ''}`
  );
  node.type = 'button';
  node.dataset.journeyState = state;
  node.dataset.gateId = String(gate.gateId || '');
  const marker = publishedElement('span', 'published-journey-node-marker');
  marker.append(publishedIcon(presentation.icon));
  const copy = publishedElement('span', 'published-journey-node-copy');
  const heading = publishedElement('span', 'published-journey-node-heading');
  heading.append(
    publishedElement('strong', '', gate.title || 'بوابة بلا اسم'),
    publishedElement('small', `published-journey-status is-${state}`, presentation.label)
  );
  copy.append(heading);
  if (current) copy.append(publishedElement('small', 'published-journey-current-marker', '\u0623\u0646\u062a \u0647\u0646\u0627'));
  if (gate.description || gate.subtitle) {
    copy.append(publishedElement('span', 'published-journey-node-description', gate.description || gate.subtitle));
  }
  const mission = publishedGateMissionBrief(gate, state, progress);
  copy.append(publishedElement('small', 'published-journey-node-mission', mission.label));
  const meta = [];
  if (Number.isFinite(Number(gate.wordCount))) meta.push(`${Number(gate.wordCount)} كلمة`);
  if (current) meta.push('موضعك الحالي');
  if (meta.length) copy.append(publishedElement('small', 'published-journey-node-meta', meta.join(' · ')));
  const percent = publishedGateProgressPercent(state, progress);
  if (state === 'learning' || state === 'ready') {
    const track = publishedElement('span', 'published-journey-node-progress');
    const fill = publishedElement('span', 'published-journey-node-progress-fill');
    fill.style.width = `${percent}%`;
    track.append(fill);
    copy.append(track);
  }
  const actionLabels = {
    locked: 'أكمل البوابة السابقة',
    available: 'افتح البوابة',
    learning: 'تابع التعلم',
    ready: 'ابدأ اختبار الاجتياز',
    cleared: 'راجع الكلمات',
    mastered: 'راجع الكلمات',
  };
  const action = publishedElement('span', 'published-journey-node-action', actionLabels[state] || 'افتح البوابة');
  if (state !== 'locked') action.append(publishedIcon('fa-solid fa-arrow-left'));
  node.append(marker, copy, action);
  if (state === 'locked') {
    bindPublishedLockedNode(node, 'أكمل البوابة السابقة لفتح هذه البوابة.');
  } else {
    node.addEventListener('click', onClick);
  }
  node.setAttribute('aria-label', `${gate.title || 'البوابة'} — ${presentation.label}`);
  return node;
}

function makePublishedGateSwitcher(world, rank, gates, ranks, journey, activeJourney, progressByGate, selectedGateId) {
  if (!Array.isArray(gates) || gates.length < 2) return null;
  const section = publishedElement('section', 'published-gate-switcher');
  const heading = publishedElement('div', 'published-gate-switcher-heading');
  heading.append(
    publishedElement('small', '', `بوابات مستوى ${rank.cefrLevel || ''}`.trim()),
    publishedElement('strong', '', 'انتقل بينها من هنا')
  );
  const rail = publishedElement('div', 'published-gate-switcher-rail');
  rail.setAttribute('role', 'tablist');
  rail.setAttribute('aria-label', `بوابات مستوى ${rank.cefrLevel || ''}`.trim());
  const select = publishedElement('select', 'published-gate-switcher-select');
  select.setAttribute('aria-label', `اختر بوابة من مستوى ${rank.cefrLevel || ''}`.trim());
  gates.forEach((gate, index) => {
    const progress = progressByGate?.get(String(gate.gateId)) || null;
    const state = publishedGateJourneyState(gate, rank, gates, ranks, journey, progress);
    const presentation = publishedJourneyPresentation(state);
    const selected = String(gate.gateId || '') === String(selectedGateId || '');
    const button = publishedElement(
      'button',
      `published-gate-switcher-item is-${state}${selected ? ' selected' : ''}`
    );
    button.type = 'button';
    button.setAttribute('role', 'tab');
    button.setAttribute('aria-selected', String(selected));
    button.append(
      publishedElement('span', '', String(index + 1)),
      publishedElement('strong', '', gate.title || `البوابة ${index + 1}`),
      publishedIcon(presentation.icon)
    );
    if (state === 'locked') {
      bindPublishedLockedNode(button, 'أكمل البوابة السابقة لفتح هذه البوابة.');
    } else {
      button.addEventListener('click', () => window.openPublishedGate(world.worldId, rank.rankId, gate.gateId));
    }
    rail.append(button);

    const option = publishedElement('option', '', `${gate.title || `البوابة ${index + 1}`} — ${presentation.label}`);
    option.value = String(gate.gateId || '');
    option.selected = selected;
    option.disabled = state === 'locked';
    select.append(option);
  });
  select.addEventListener('change', () => {
    if (select.value && select.value !== String(selectedGateId || '')) {
      window.openPublishedGate(world.worldId, rank.rankId, select.value);
    }
  });
  section.append(heading, rail, select);
  return section;
}

function makePublishedJourneyPanel(world, ranks, journey, activeJourney) {
  const panel = publishedElement('section', 'published-journey-panel');
  const copy = publishedElement('div', 'published-journey-copy');
  const existing = Boolean(journey);
  const worldProgress = existing
    ? publishedWorldProgressView(world, ranks, journey)
    : null;
  const worldCompleted = Boolean(worldProgress?.completed);
  const worldMastered = Boolean(worldProgress?.mastered);
  const completedCurrentContent = Boolean(
    journey?.contentJourneyStatus === 'completed-current-content' &&
    worldProgress?.currentContentCompleted
  );
  const active = existing &&
    String(activeJourney?.worldId || '') === String(world.worldId || '');
  const firstRank = firstJourneyRank(ranks);
  const journeyError = currentPublishedJourneyError(world.worldId);
  copy.append(
    publishedElement(
      'strong',
      '',
      worldMastered
        ? 'العالم مكتمل ومتقن'
        : (worldProgress?.hasNewContent
          ? 'العالم مكتمل — محتوى جديد متاح'
          : (worldCompleted
            ? 'اكتمل هذا العالم'
            : (existing ? 'رحلتك في هذا العالم محفوظة' : 'ابدأ رحلة هذا العالم')))
    ),
    publishedElement(
      'span',
      '',
      worldMastered
        ? 'أكملت جميع البوابات الحالية، وأتقنت كلماتها.'
        : (worldProgress?.hasNewContent
          ? 'إنجازك التاريخي محفوظ، وهناك محتوى منشور جديد يمكنك متابعته دون فقدان الشارة.'
          : (completedCurrentContent
            ? 'أنهيت جميع البوابات المنشورة حاليًا. الكلمات غير المتقنة تبقى للمراجعة ولا تمنع الإكمال.'
        : existing
        ? (active
          ? 'تابع من البوابة النشطة دون فقدان تقدمك.'
          : 'يمكنك جعل هذا العالم رحلتك النشطة مع بقاء تقدم العالم الآخر محفوظًا.')
        : (!window.auth?.currentUser
          ? 'ابدأ كضيف وتعلّم كلمات أول بوابة.'
          : 'ابدأ بأول بوابة وتعلّم كلماتها.')))
    )
  );
  panel.append(copy);
  if (worldCompleted) {
    const achievement = publishedElement(
      'div',
      `published-world-achievement${worldMastered ? ' is-mastered' : ''}`
    );
    achievement.append(
      publishedIcon(worldMastered ? 'fa-solid fa-crown' : 'fa-solid fa-trophy'),
      publishedElement('strong', '', worldMastered ? 'العالم متقن' : 'العالم مكتمل'),
      publishedElement(
        'span',
        '',
        worldProgress?.hasNewContent
          ? 'محتوى جديد متاح'
          : 'اكتمل محتوى العالم الحالي'
      )
    );
    panel.append(achievement);
  }

  const choosing = publishedContentState.journeyAction?.type === 'choose-start';
  const startsAtFirstGate = !existing || journey.placementStatus === 'not-started';
  const pending = Boolean(
    ['start', 'beginning', 'placement-start'].includes(
      publishedContentState.journeyAction?.type
    ) && publishedContentState.journeyAction.pending
  );
  if (completedCurrentContent) {
    panel.classList.add('published-journey-completed');
    panel.append(publishedElement('small', 'published-journey-message',
      'استكشف عوالم أخرى. تابع هذا العالم عند نشر بوابات أو مستويات جديدة.'));
  } else if (choosing) {
    const choices = publishedElement('div', 'published-journey-start-choices');
    const beginning = publishedButton(
      'ابدأ من البداية',
      'published-action-btn published-journey-btn published-journey-cta',
      () => beginPublishedJourneyFromStart(world),
      'fa-solid fa-forward-step'
    );
    beginning.disabled = !firstRank;
    if (!beginning.disabled) beginning.dataset.guideStartWorld = '';
    choices.append(beginning);
    panel.append(choices);
  } else {
  const button = publishedButton(
    pending
      ? 'جارٍ تجهيز الرحلة'
      : (startsAtFirstGate ? 'ابدأ من البداية' : 'تابع رحلتك'),
    'published-action-btn published-journey-btn published-journey-cta' + (startsAtFirstGate ? ' published-first-journey-start' : ''),
    () => startsAtFirstGate ? beginPublishedJourneyFromStart(world) : startOrResumePublishedJourney(world),
    pending ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-route'
  );
  button.disabled = pending || (!existing && !firstRank);
  if (startsAtFirstGate && !button.disabled) button.dataset.guideStartWorld = '';
  panel.append(button);
  }
  const placementLevel = firstRank?.cefrLevel;
  if (startsAtFirstGate && placementLevel && publishedLevelState(placementLevel, journey) === 'available') {
    const placement = publishedButton('اختبار المستوى', 'published-action-btn',
      () => beginPublishedLevelPlacement(world, placementLevel), 'fa-solid fa-list-check');
    placement.disabled = pending;
    placement.dataset.initialPlacementLevel = placementLevel;
    panel.append(placement);
  }
  if (!existing && !firstRank) {
    panel.append(publishedElement(
      'small',
      'published-journey-message',
      'لا توجد بوابة متاحة لبدء الرحلة حاليًا.'
    ));
  } else if (publishedContentState.journeyAction?.error || journeyError) {
    panel.append(
      publishedElement(
        'small',
        'published-journey-message published-journey-error',
        publishedContentState.journeyAction?.error || journeyError.text
      )
    );
    if (journeyError?.retry) {
      panel.append(publishedButton(
        'إعادة المحاولة',
        'published-action-btn published-journey-retry-btn',
        () => retryPublishedJourneyError(),
        'fa-solid fa-rotate-right'
      ));
    }
  }
  return panel;
}

function focusPublishedWorldChoices() {
  const grid = document.querySelector('.published-card-grid');
  grid?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
  const firstChoice = grid?.querySelector('button, [tabindex="0"]');
  firstChoice?.focus?.({ preventScroll: true });
}

function makeActiveJourneyBanner(activeJourney, worlds, accountDestination) {
  const destination = accountDestination || (
    activeJourney
      ? { classification: 'actionable-journey', journey: activeJourney, worldId: activeJourney.worldId }
      : null
  );
  if (!destination || destination.classification === 'no-actionable-journey') return null;
  const journey = destination.journey || activeJourney;
  const world = (Array.isArray(worlds) ? worlds : []).find(
    (item) => String(item.worldId) === String(destination.worldId || journey?.worldId || '')
  );
  const completed = destination.classification === 'world-completed';
  const banner = publishedElement(
    'section',
    `published-active-journey${completed ? ' is-completed' : ''}`
  );
  const copy = publishedElement('span', 'published-active-journey-copy');
  copy.append(
    publishedElement('small', '', completed ? 'أنهيت هذا العالم 🎉' : 'الرحلة النشطة'),
    publishedElement(
      'strong',
      '',
      completed
        ? `${world?.title || 'العالم'} مكتمل — اختر عالمك التالي`
        : (world?.title || 'عالم المحتوى الجاهز')
    )
  );
  banner.append(
    publishedIcon(completed ? 'fa-solid fa-trophy' : 'fa-solid fa-route'),
    copy,
    publishedButton(
      completed ? 'استكشف العوالم' : 'تابع رحلتك',
      'published-action-btn',
      completed
        ? () => focusPublishedWorldChoices()
        : () => openPublishedJourneyDestination(destination.worldId, {
          resumePausedLevelPlacement: true,
        }),
      completed ? 'fa-solid fa-compass' : 'fa-solid fa-arrow-left'
    )
  );
  return banner;
}

async function beginPublishedGateClear(world, rank, gate) {
  const pending = window.LootLinguaJourneyCloud?.readPendingGateClear?.(world.worldId, rank.rankId, gate.gateId);
  if (pending) { renderPublishedGateClearAssessment(world, rank, gate, pending); return; }
  if (publishedContentState.gateClearPending) return null;
  const generation = publishedContentState.generation;
  const navigation = window.__dictionaryNavigationGeneration;
  const isCurrent = () => currentView === 'worlds' && window.__dictionaryNavigationGeneration === navigation &&
    isCurrentPublishedGate(world.worldId, rank.rankId, gate.gateId, generation);
  publishedContentState.gateClearPending = true;
  let bundle;
  try {
    const api = getJourneyCloudApi();
    bundle = publishedContentState.gateProgress?.activeClearAttemptId
      ? await api.resumeGateClearAttempt(world.worldId, rank.rankId, gate.gateId)
      : await api.startGateClearAttempt(world.worldId, rank.rankId, gate.gateId);
    if (!bundle?.question && !bundle?.result) throw new Error('gate-clear/session-unavailable');
  } catch (error) {
    if (isCurrent()) {
      publishedContentState.gateClearPending = false;
      rerenderPublishedRoute();
      showToast(publishedJourneyErrorText(error), 'danger', 5200);
    }
    return null;
  }
  if (!isCurrent()) return null;
  publishedContentState.gateClearPending = false;
  publishedContentState.gateClearBundle = bundle;
  renderPublishedGateClearAssessment(world, rank, gate, bundle);
  return bundle;
}

function renderPublishedGateClearAssessment(world, rank, gate, bundle) {
  const root = publishedViewRoot();
  if (!root || !bundle?.attempt) return;
  if (bundle.result) {
    renderPublishedGateClearResult(world, rank, gate, bundle);
    return;
  }
  publishedContentState.gateClearBundle = bundle;
  if (bundle.pendingCloud && !bundle.question) {
    setPublishedPlacementMode(true);
    const state = publishedElement('section', 'published-placement-view published-gate-clear-view');
    state.append(publishedElement('h2', '', 'إجابات اجتياز البوابة محفوظة'),
      publishedElement('p', '', 'اجتياز البوابة بانتظار الاعتماد السحابي.'),
      publishedButton('العودة للبوابة', 'published-action-btn', () => {
        setPublishedPlacementMode(false);
        window.openPublishedGate(world.worldId, rank.rankId, gate.gateId);
      }));
    root.replaceChildren(state);
    return;
  }
  const question = bundle.question;
  if (!question) return;
  setPublishedPlacementMode(true);
  const attempt = bundle.attempt;
  const section = publishedElement('section', 'published-placement-view published-gate-clear-view');
  const top = publishedElement('div', 'published-placement-top');
  const identity = publishedElement('div', 'published-placement-identity');
  identity.append(
    publishedElement('small', '', world.title || 'العالم'),
    publishedElement('strong', '', rank.cefrLevel || 'المستوى'),
    publishedElement('span', '', gate.title || 'البوابة')
  );
  const exit = publishedButton(
    'الخروج',
    'published-placement-exit',
    () => {
      setPublishedPlacementMode(false);
      window.openPublishedGate(world.worldId, rank.rankId, gate.gateId);
    },
    'fa-solid fa-xmark'
  );
  top.append(identity, exit);
  const progress = publishedElement('div', 'published-placement-progress');
  const progressLabel = publishedElement('div', 'published-placement-progress-label');
  progressLabel.append(
    publishedElement('strong', '', `السؤال ${Number(attempt.currentQuestionIndex) + 1}`),
    publishedElement('small', '', `من ${attempt.totalCount}`)
  );
  const track = publishedElement('div', 'published-placement-progress-track');
  const fill = publishedElement('span', 'published-placement-progress-fill');
  fill.style.width = `${Math.round((Number(attempt.currentQuestionIndex) / Number(attempt.totalCount)) * 100)}%`;
  track.append(fill);
  progress.append(progressLabel, track);
  const card = publishedElement('div', 'published-placement-question');
  card.append(
    publishedElement('small', '', 'اختر الكلمة الإنجليزية المطابقة'),
    publishedElement('h3', '', question.prompt)
  );
  const options = publishedElement('div', 'published-placement-options');
  const feedback = publishedContentState.gateClearFeedback;
  question.options.forEach((option, index) => {
    const button = publishedButton(
      option.text,
      'published-placement-option',
      () => submitPublishedGateClearAnswer(world, rank, gate, bundle, option.contentWordId)
    );
    button.prepend(publishedElement('span', 'published-placement-option-key', String(index + 1)));
    button.disabled = publishedContentState.gateClearPending || Boolean(feedback);
    if (feedback && option.contentWordId === question.correctContentWordId) button.classList.add('is-correct');
    if (feedback?.selectedId === option.contentWordId && !feedback.correct) button.classList.add('is-incorrect');
    options.append(button);
  });
  card.append(options);
  if (feedback) {
    card.append(publishedElement(
      'div',
      'published-placement-feedback',
      feedback.correct ? 'إجابة صحيحة' : 'ثبّتنا إجابتك وننتقل للسؤال التالي.'
    ));
  }
  section.append(top, progress, card);
  root.replaceChildren(section);
}

async function submitPublishedGateClearAnswer(world, rank, gate, bundle, selectedId) {
  if (publishedContentState.gateClearPending || publishedContentState.gateClearFeedback) return;
  const owner = window.auth?.currentUser?.uid;
  const generation = window.__dictionaryNavigationGeneration;
  const current = () => owner === window.auth?.currentUser?.uid && generation === window.__dictionaryNavigationGeneration;
  const cloud = getJourneyCloudApi();
  const backoff = window.LootLinguaCloudBackoff;
  function stage() {
    const draft = cloud.stageGateClearAnswer(world.worldId, rank.rankId, gate.gateId, bundle, selectedId);
    publishedContentState.gateClearPending = false;
    publishedContentState.gateClearFeedback = null;
    renderPublishedGateClearAssessment(world, rank, gate, draft);
  }
  if ((bundle.pendingCloud || backoff?.reason?.()) && cloud.stageGateClearAnswer) {
    try { stage(); }
    catch (_) { showToast('تعذّر حفظ هذه الإجابة على الجهاز. أعد المحاولة.', 'danger', 4800); }
    return;
  }
  const correct = String(selectedId) === String(bundle.question?.correctContentWordId);
  publishedContentState.gateClearPending = true;
  publishedContentState.gateClearFeedback = { selectedId: String(selectedId), correct };
  renderPublishedGateClearAssessment(world, rank, gate, bundle);
  try {
    const request = cloud.answerGateClearQuestion(
      world.worldId,
      rank.rankId,
      gate.gateId,
      bundle.attempt.attemptId,
      selectedId, { expectedIndex: Number(bundle.attempt.currentQuestionIndex) }
    );
    const [next] = await Promise.all([
      request,
      new Promise((resolve) => setTimeout(resolve, 420)),
    ]);
    if (!current()) return;
    publishedContentState.gateClearPending = false;
    publishedContentState.gateClearFeedback = null;
    publishedContentState.gateClearBundle = next;
    renderPublishedGateClearAssessment(world, rank, gate, next);
  } catch (error) {
    if (!current()) return;
    publishedContentState.gateClearPending = false;
    publishedContentState.gateClearFeedback = null;
    if (backoff?.classify?.(error).temporary && cloud.stageGateClearAnswer) {
      backoff.pause(error);
      try { stage(); return; }
      catch (_) { showToast('تعذّر حفظ هذه الإجابة على الجهاز. أعد المحاولة.', 'danger', 4800); }
    }
    showToast(publishedJourneyErrorText(error), 'danger', 5200);
    renderPublishedGateClearAssessment(world, rank, gate, bundle);
  }
}

window.addEventListener('lootlingua:gate-clear-synchronized', event => {
  const { owner, bundle, world, rank, gate } = event.detail || {};
  const current = publishedContentState;
  if (owner !== window.auth?.currentUser?.uid || !current.gateClearBundle?.pendingCloud ||
      current.world?.worldId !== world || current.rank?.rankId !== rank || current.gate?.gateId !== gate ||
      current.gateClearBundle.attempt?.attemptId !== bundle?.attempt?.attemptId || !document.querySelector('.published-gate-clear-view')) return;
  current.gateClearBundle = bundle;
  renderPublishedGateClearAssessment(current.world, current.rank, current.gate, bundle);
});

function renderPublishedGateClearResult(world, rank, gate, bundle) {
  const root = publishedViewRoot();
  if (!root) return;
  setPublishedPlacementMode(true);
  const passed = bundle.result?.result?.passed === true;
  const rankCompleted = passed && bundle.result?.rankCompleted === true;
  const completedCurrentContent = rankCompleted &&
    bundle.result?.completedCurrentContent === true;
  const worldCompleted = completedCurrentContent &&
    bundle.result?.worldCompleted === true;
  const attempt = bundle.attempt;
  const section = publishedElement(
    'section',
    `published-placement-result ${passed ? 'is-passed' : 'is-learning'}`
  );
  if (passed) {
    const reveal = publishedElement('div', 'published-gate-clear-victory');
    const destinationLabel = worldCompleted
      ? 'اكتمل العالم'
      : (rankCompleted ? 'اكتمل هذا المستوى' : 'فُتح الطريق التالي');
    const rail = publishedElement('div', 'published-gate-clear-victory-rail');
    const cleared = publishedElement('span', 'is-cleared');
    cleared.append(publishedIcon('fa-solid fa-flag-checkered'));
    const unlocked = publishedElement('span', 'is-unlocked');
    unlocked.append(publishedIcon(worldCompleted ? 'fa-solid fa-earth-americas' : 'fa-solid fa-lock-open'));
    rail.append(cleared, publishedElement('i', 'published-gate-clear-victory-line'), unlocked);
    reveal.append(
      rail,
      publishedElement('strong', '', destinationLabel),
      publishedElement('small', '', 'تم حفظ إنجازك وفتح التقدم التالي.'),
    );
    section.append(reveal);
  }
  section.append(
    publishedIcon(
      worldCompleted
        ? 'fa-solid fa-earth-americas'
        : (rankCompleted
        ? 'fa-solid fa-trophy'
        : (passed ? 'fa-solid fa-flag-checkered' : 'fa-solid fa-book-open-reader'))
    ),
    publishedElement(
      'strong',
      '',
      worldCompleted ? `اكتمل عالم ${world.title || ''}` :
        (rankCompleted ? `اكتملت بوابات مستوى ${rank.cefrLevel || ''}` :
        (passed ? 'تم اجتياز البوابة' : 'تحتاج إلى مراجعة إضافية'))
    ),
    publishedElement(
      'p',
      '',
      passed
        ? (completedCurrentContent
          ? 'أكملت البوابات المنشورة حاليًا. استكشف عوالم أخرى، وتابع هذا العالم عند نشر بوابات أو مستويات جديدة.'
          : (rankCompleted
            ? 'حُفظ إنجازك، وأصبحت خطوتك التالية متاحة. الكلمات المتبقية للمراجعة لا تعيق تقدمك.'
            : 'فُتحت الخطوة التالية في رحلتك، ولن تبدأ تلقائيًا.'))
        : 'بقيت البوابة جاهزة، ويمكنك إعادة المحاولة لاحقًا دون فقدان أدلتك.'
    ),
    publishedElement(
      'span',
      'published-placement-result-score',
      `${Number(attempt.correctCount) || 0} / ${Number(attempt.totalCount) || 0}`
    )
  );
  section.append(publishedButton(
    passed
      ? (worldCompleted ? 'استكشف العوالم' : (rankCompleted ? 'متابعة الوجهة التالية' : 'متابعة الرحلة'))
      : 'العودة إلى البوابة',
    'published-action-btn published-placement-primary',
    () => {
      setPublishedPlacementMode(false);
      if (passed) {
        openPublishedJourneyDestination(world.worldId, {
          resumePausedLevelPlacement: true,
        });
      } else {
        window.openPublishedGate(world.worldId, rank.rankId, gate.gateId);
      }
    },
    'fa-solid fa-arrow-right'
  ));
  root.replaceChildren(section);
  if (passed) {
    const celebrationKey = [
      world.worldId,
      rank.rankId,
      gate.gateId,
      attempt?.attemptId || '',
    ].join(':');
    if (!publishedContentState.shownGateClearCelebrations.has(celebrationKey)) {
      publishedContentState.shownGateClearCelebrations.add(celebrationKey);
      const titles = recordJourneyTitleProgress(world, rank, gate, bundle.result);
      window.LootLinguaMotivation?.observeGates?.(world, rank, [{ worldId: world.worldId, rankId: rank.rankId, gateId: gate.gateId, clearedBy: 'gate-clear', lastClearResult: 'passed', status: 'cleared' }]);
      if (!rankCompleted) {
        try { window.launchConfetti?.(); } catch (_) {}
      }
      try { navigator.vibrate?.([35, 35, 85]); } catch (_) {}
      try { window.playUnlockSound?.(); } catch (_) {}
      if (titles.length) showTitleUnlockMoment(titles);
    }
  }
  if (worldCompleted && bundle.result?.worldCompletionRecorded === true) {
    window.LootLinguaGuidedFirstJourney?.worldCompleted?.(world.worldId);
    const completionId = String(bundle.result?.worldCompletionId || world.worldId || '');
    if (!publishedContentState.shownWorldCompletionCelebrations.has(completionId)) {
      publishedContentState.shownWorldCompletionCelebrations.add(completionId);
      try {
        launchConfetti();
        showToast(
          `اكتمل عالم ${world.title || ''}. إنجازك محفوظ، ويمكنك متابعة الكلمات غير المتقنة لاحقًا.`,
          'success',
          6500,
          {
            persist: true,
            importance: 'achievement',
            dedupeKey: completionId,
          }
        );
      } catch (error) {
        console.warn('[Journey] World celebration unavailable.', error?.message || error);
      }
    }
  } else if (rankCompleted) {
    const celebrationKey = [
      world.worldId,
      rank.rankId,
      bundle.result?.rankCompletionVersion || 1,
      attempt?.attemptId || '',
    ].join(':');
    if (!publishedContentState.shownRankCompletionCelebrations.has(celebrationKey)) {
      publishedContentState.shownRankCompletionCelebrations.add(celebrationKey);
      try { launchConfetti(); } catch (error) {
        console.warn('[Journey] Rank celebration unavailable.', error?.message || error);
      }
    }
  }
}

function publishedTimestampMillis(value) {
  if (!value) return 0;
  if (typeof value.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0;
  if (Number.isFinite(Number(value.seconds))) {
    return (Number(value.seconds) * 1000) + Math.floor(Number(value.nanoseconds || 0) / 1e6);
  }
  const parsed = Date.parse(value);
  return Number.isFinite(parsed) ? parsed : 0;
}

function publishedEffectiveNow() {
  return typeof window.LootLinguaTestClock?.effectiveNow === 'function'
    ? window.LootLinguaTestClock.effectiveNow()
    : Date.now();
}

function confirmedGateCount(value) {
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
}

function publishedGateReviewPresentation(progress, now = publishedEffectiveNow()) {
  const nextAt = publishedTimestampMillis(progress?.readinessNextAt);
  const deadlinePassed = nextAt > 0 && nextAt <= now;
  // The aggregate predates a crossed deadline. A review is available, but
  // the exact count needs a newer projection or the picker's existing read.
  const dueCount = deadlinePassed ? null : confirmedGateCount(progress?.availableForReviewNowCount);
  const waitingSecond = deadlinePassed ? null : confirmedGateCount(progress?.waitingLaterTodayCount);
  const waitingNextDay = deadlinePassed ? null : confirmedGateCount(progress?.waitingNextDayCount);
  const kind = Number(progress?.availableForReviewNowCount) > 0 || deadlinePassed || window.LootLinguaGateRunner?.reviewIsDue(progress, now)
    ? 'due'
    : (nextAt > now || Number(progress?.waitingLaterTodayCount) > 0 || Number(progress?.waitingNextDayCount) > 0
      ? 'waiting' : 'practice');
  return { kind, dueCount, waitingSecond, waitingNextDay, nextAt: nextAt > now ? nextAt : 0 };
}

function schedulePublishedReadinessTimer(nextAt, statusElement) {
  clearTimeout(publishedContentState.readinessTimer);
  publishedContentState.readinessTimer = null;
  const delay = nextAt - publishedEffectiveNow();
  if (delay <= 0) return;
  const update = () => {
    publishedContentState.readinessTimer = null;
    if (!statusElement.isConnected) return;
    const remaining = nextAt - publishedEffectiveNow();
    if (remaining > 0) {
      publishedContentState.readinessTimer = setTimeout(update, Math.min(remaining, 60000));
      return;
    }
    if (currentView === 'worlds' && publishedContentState.tab === 'published') rerenderPublishedRoute();
    window.LootLinguaNotificationRuntime?.requestEvaluation?.('gate-review-due');
  };
  publishedContentState.readinessTimer = setTimeout(update, Math.min(delay, 60000));
}

window.addEventListener('lootlingua:test-clock-changed', () => {
  const readinessCopy = document.querySelector('.published-gate-readiness-copy');
  if (readinessCopy && publishedContentState.gateProgress) {
    rerenderPublishedRoute();
  }
});

window.openGateReadinessInfo = function() {
  const modal = document.getElementById('gateReadinessInfoModal');
  if (modal && modal.dataset.escapeReady !== '1') {
    modal.dataset.escapeReady = '1';
    modal.addEventListener('keydown', (event) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        hideModal('gateReadinessInfoModal');
      }
    });
  }
  showModal('gateReadinessInfoModal');
};

function makePublishedGateJourneyPanel(world, rank, gate) {
  // A retired client may have left its local-only overlay/state behind. The
  // migration is idempotent and does not touch journey, SRS, XP, or Gate Clear.
  window.LootLinguaGateGameMigration?.migrate?.();
  const progress = publishedContentState.gateProgress;
  const masteryView = publishedContentState.gateMasteryView;
  const state = publishedGateJourneyState(
    gate,
    rank,
    publishedContentState.gates,
    publishedContentState.ranks,
    publishedContentState.journey,
    progress
  );
  const panel = publishedElement(
    'section',
    `published-gate-journey published-gate-journey-${state} published-gate-state-card`
  );
  const isRenderedGate = () => publishedContentState.tab === 'published' &&
    isPublishedGateRoute(world.worldId, rank.rankId, gate.gateId);
  const isCurrentGate = () => currentView === 'worlds' && isRenderedGate();
  const clearedWithoutLoad = Boolean(
    progress?.status === 'cleared' &&
    progress?.clearedBy === 'level-placement' &&
    progress?.placementClearedWithoutLoad === true
  );
  const clearedWithGap = Boolean(
    progress?.status === 'cleared' &&
    masteryView?.derivedState === 'cleared-with-gap'
  );
  const gapCount = Math.max(0, Number(masteryView?.gapCount) || 0);
  const review = state === 'learning' ? publishedGateReviewPresentation(progress) : null;
  const activeJourney = publishedContentState.activeJourney;
  const journey = publishedContentState.journey;
  const activeForWorld = String(activeJourney?.worldId || '') === String(world.worldId);
  const needsPlacementChoice = publishedContentState.journeyAction?.type === 'choose-start' || journey?.placementStatus === 'not-started';
  const cleared = state === 'cleared' || state === 'mastered';
  const worldComplete = journey?.contentJourneyStatus === 'completed-current-content';
  const hasNextGate = !worldComplete && activeForWorld && Boolean(activeJourney.activeGateId) &&
    (String(activeJourney.activeGateId) !== String(gate.gateId) || String(activeJourney.activeRankId || rank.rankId) !== String(rank.rankId));
  const entryAction = needsPlacementChoice ? 'choose-start' : (!journey || !activeForWorld ? 'start' : 'load');
  const missionAction = hasNextGate ? 'next' : (cleared && worldComplete ? 'explore' : entryAction);
  const lessonContext = publishedLessonContext(world, rank, gate);
  const lesson = window.LootLinguaGateLessonView;
  const lessonStatus = lesson?.status(lessonContext);
  if (lesson && state !== 'locked' && canRevealPublishedGateWords(state, journey) && !needsPlacementChoice && !lessonStatus.allowed) {
    const actions = publishedElement('div', 'published-journey-actions');
    const existingLesson = Boolean(lessonStatus.state);
    const hasAttempt = Boolean(progress?.activeClearAttemptId);
    const button = publishedButton(hasAttempt ? 'استأنف اختبار الاجتياز' :
      existingLesson ? 'أكمل تعلّم كلماتك' : 'تعلّم كلمات البوابة',
      'published-action-btn published-journey-cta',
      async () => {
        if (hasAttempt) return beginPublishedGateClear(world, rank, gate);
        if (!window.auth?.currentUser || !activeForWorld) return startOrResumePublishedJourney(world);
        return openPublishedLesson(world, rank, gate, progress, isCurrentGate);
      }, 'fa-solid fa-book-open-reader');
    if (activeForWorld && !existingLesson && !hasAttempt) button.dataset.guideLearnGate = '';
    actions.append(button);
    panel.append(actions);
    return panel;
  }
  const presentation = publishedJourneyPresentation(state);
  const stateIcon = publishedElement('span', `published-gate-state-icon is-${state}`);
  stateIcon.append(publishedIcon(presentation.icon));
  const copy = publishedElement('div', 'published-journey-copy');
  const stateTitles = {
    locked: 'هذه البوابة مقفلة',
    available: 'هذه البوابة متاحة',
    learning: 'البوابة قيد التعلم',
    ready: 'البوابة جاهزة للاجتياز',
    cleared: 'اكتملت هذه البوابة',
    mastered: 'متقنة',
  };
  const stateDescriptions = {
    locked: 'أكمل البوابة السابقة لفتحها.',
    available: '',
    learning: '',
    ready: 'اكتملت جاهزية البوابة.',
    cleared: 'حُفظ اجتياز البوابة.',
    mastered: 'شارة الإتقان محفوظة.',
  };
  const heading = publishedElement('strong');
  if (state === 'mastered') heading.append(publishedIcon('fa-solid fa-crown'));
  heading.append(document.createTextNode(
    clearedWithoutLoad
      ? 'مكتملة باختبار المستوى — الكلمات غير مضافة'
      : clearedWithGap
        ? `مكتملة — بقي ${gapCount} كلمات لإتقانها`
        : (stateTitles[state] || getJourneyContract().gateStatusLabel(state))
  ));
  copy.append(heading);
  const description = clearedWithoutLoad ? 'إتقان كلمات البوابة متاح بعد إضافتها.' : stateDescriptions[state];
  if (description) copy.append(publishedElement('span', '', description));
  const actions = publishedElement('div', 'published-journey-actions');
  let hasReviewPicker = false;
  panel.append(stateIcon, copy, makePublishedGateMissionBrief(gate, state, progress, missionAction, review), actions);

  if (state === 'learning' || state === 'ready') {
    const readiness = publishedElement('div', 'published-gate-readiness');
    const heading = publishedElement('div', 'published-gate-readiness-heading');
    heading.append(publishedElement('strong', '', 'جاهزية البوابة'));
    const info = publishedElement('button', 'published-readiness-info-btn');
    info.type = 'button';
    info.title = 'كيف يتقدم التحدّي؟';
    info.setAttribute('aria-label', 'شرح الاستعداد لاجتياز البوابة');
    info.append(publishedIcon('fa-solid fa-question'));
    info.addEventListener('click', () => window.openGateReadinessInfo());
    heading.append(info);
    const readinessCopy = publishedElement('p', 'published-gate-readiness-copy');
    if (state === 'ready') {
      readinessCopy.textContent = 'اختبار الاجتياز متاح الآن.';
    } else if (review.kind === 'due') {
      readinessCopy.textContent = 'المراجعة الرسمية متاحة الآن.';
    } else if (!review.nextAt) {
      readinessCopy.textContent = 'موعد المراجعة التالية غير متاح الآن.';
    }
    if (review?.nextAt) {
      const next = new Date(review.nextAt);
      const localTime = new Intl.DateTimeFormat('ar-JO', {
        weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit',
      }).format(next);
      const time = publishedElement('time', '', localTime);
      time.dateTime = next.toISOString();
      const dateRow = publishedElement('span', 'published-gate-review-time');
      if (state === 'learning' && review.kind === 'waiting') dateRow.dataset.onboardingGateReview = 'waiting';
      dateRow.append(review.kind === 'due' ? 'أقرب موعد للكلمات المنتظرة' : 'موعد المراجعة التالية', time);
      readinessCopy.append(dateRow);
    }

    readiness.append(heading);
    if (review) {
      const facts = publishedElement('dl', 'published-gate-review-facts');
      const confirmedWaiting = review.waitingSecond !== null && review.waitingNextDay !== null;
      const summaries = [
        ['كلمات مستحقة الآن', review.dueCount, 'is-due'],
        ...(confirmedWaiting ? [['كلمات تنتظر المراجعة', review.waitingSecond + review.waitingNextDay]] : [
          ['كلمات تنتظر المراجعة الثانية', review.waitingSecond],
          ['كلمات تنتظر يومًا جديدًا', review.waitingNextDay],
        ]),
      ];
      for (const [label, value, tone] of summaries) {
        if (value === null) continue;
        const fact = publishedElement('div', 'published-gate-review-fact' + (tone && value > 0 ? ' ' + tone : ''));
        fact.append(publishedElement('dt', '', label), publishedElement('dd', '', value));
        facts.append(fact);
      }
      if (facts.children.length) readiness.append(facts);
    }
    readiness.append(readinessCopy);

    const completedSteps = confirmedGateCount(progress?.evidenceStepCount);
    const totalSteps = confirmedGateCount(progress?.totalEvidenceSteps);
    if (completedSteps !== null && totalSteps > 0 && completedSteps <= totalSteps) {
      const track = publishedElement('span', 'published-gate-readiness-track');
      const fill = publishedElement('span', 'published-gate-readiness-fill');
      track.setAttribute('role', 'progressbar');
      track.setAttribute('aria-label', 'خطوات جاهزية البوابة');
      track.setAttribute('aria-valuenow', completedSteps);
      track.setAttribute('aria-valuemax', totalSteps);
      track.append(fill);
      readiness.append(track);
      animatePublishedGateProgress(fill, Math.round((completedSteps / totalSteps) * 100));
    }
    const counts = publishedElement('div', 'published-gate-readiness-counts');
    const readyWordCount = confirmedGateCount(progress?.readyWordCount);
    const requiredWordCount = confirmedGateCount(progress?.requiredWordCount);
    for (const [label, done, total] of [
      ['خطوات الجاهزية', completedSteps, totalSteps],
      ['كلمات مكتملة الجاهزية', readyWordCount, requiredWordCount],
    ]) {
      if (done === null || !(total > 0) || done > total) continue;
      const item = publishedElement('span', 'published-meta-chip');
      const fraction = publishedElement('bdi', '', `${done} / ${total}`);
      fraction.dir = 'ltr';
      item.append(label, fraction);
      counts.append(item);
    }
    if (counts.children.length) readiness.append(counts);
    readiness.append(publishedElement('p', 'published-gate-readiness-copy', 'الجاهزية تفتح اختبار الاجتياز. إتقان الكلمات له مراجعاته الخاصة.'));
    panel.append(readiness);
    if (review) schedulePublishedReadinessTimer(review.nextAt, readinessCopy);
  }

  const action = publishedContentState.journeyAction;
  const journeyError = currentPublishedJourneyError(world.worldId);
  const pending = Boolean(action?.pending);
  const gateLoadPending = isPublishedGateWordsLoading();
  const retryable = !pending && Boolean(action?.error || journeyError);
  const primaryClass = 'published-action-btn published-journey-btn' + (retryable ? '' : ' published-journey-cta');
  if (retryable) {
    actions.append(publishedButton(
      'إعادة المحاولة',
      'published-action-btn published-journey-retry-btn published-gate-practice-cta',
      () => journeyError?.retry ? retryPublishedJourneyError() : runPublishedGateLoad(action?.type === 'sync'),
      'fa-solid fa-rotate-right'
    ));
  }

  if (gateLoadPending) {
    const loading = publishedButton(
      action?.type === 'sync' ? 'جارٍ مزامنة الكلمات' : 'نضيف الكلمات',
      primaryClass,
      () => {},
      'fa-solid fa-circle-notch fa-spin'
    );
    loading.disabled = true;
    actions.append(loading);
  } else if (state === 'locked') {
    const locked = publishedButton(
      'تحميل البوابة',
      'published-action-btn published-journey-btn',
      () => {},
      'fa-solid fa-lock'
    );
    locked.disabled = true;
    actions.append(locked);
  } else if (cleared && (hasNextGate || worldComplete)) {
    actions.append(publishedButton(
      hasNextGate ? 'تابع إلى البوابة التالية' : 'استكشف العوالم',
      primaryClass,
      hasNextGate ? () => openPublishedJourneyDestination(activeJourney.worldId) : () => window.openPublishedWorldsRoot(),
      hasNextGate ? 'fa-solid fa-arrow-left' : 'fa-solid fa-compass'
    ));
  } else if (entryAction === 'choose-start') {
    const beginning = publishedButton(
      pending ? 'نجهّز رحلتك' : 'ابدأ من البداية',
      primaryClass,
      () => beginPublishedJourneyFromStart(world),
      pending ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-forward-step'
    );
    beginning.disabled = pending;
    actions.append(beginning);
  } else if (entryAction === 'start' && !(state === 'ready' && progress?.activeClearAttemptId)) {
    const start = publishedButton(
      pending ? 'نجهّز رحلتك' : (journey ? 'تابع رحلة هذا العالم' : 'ابدأ رحلة التعلم'),
      primaryClass,
      () => startOrResumePublishedJourney(world),
      pending ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-route'
    );
    start.disabled = pending;
    actions.append(start);
  } else if (state === 'available') {
    const load = publishedButton(
      pending ? 'نضيف الكلمات' : 'أضف كلمات البوابة',
      primaryClass,
      () => runPublishedGateLoad(false),
      pending ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-download'
    );
    load.disabled = pending;
    actions.append(load);
  } else if (state === 'learning') {
    hasReviewPicker = true;
    const reviewButton = publishedButton(
      review.kind === 'due' ? 'ابدأ المراجعة الرسمية'
        : (review.kind === 'waiting' ? 'تدرّب على كلمات البوابة' : 'راجع كلمات البوابة'),
      (review.kind === 'due' ? primaryClass : 'published-action-btn published-journey-btn') +
        (retryable ? '' : ' published-gate-practice-cta'),
      () => {
        // Do NOT call completeFromQuizCta here — opening the picker is not
        // completion. The guided-first-journey controller listens for
        // lootlingua:trusted-quiz-completed and will complete the journey only
        // after the actual gate quiz finishes successfully.
        void openPublishedGateQuizPicker(world, rank, gate);
      },
      'fa-solid fa-crosshairs'
    );
    if (review.kind === 'due' && !retryable && !pending && isRenderedGate()) {
      reviewButton.dataset.onboardingGateReview = 'due';
      queueMicrotask(() => {
        if (reviewButton.isConnected) window.dispatchEvent(new CustomEvent('lootlingua:gate-guide-state'));
      });
    }
    actions.append(reviewButton);
    if (publishedContentState.newGateWords.length) {
      const sync = publishedButton(
        pending ? 'جارٍ مزامنة الكلمات' : 'مزامنة الكلمات الجديدة',
        'published-action-btn published-journey-sync-btn',
        () => runPublishedGateLoad(true),
        pending ? 'fa-solid fa-circle-notch fa-spin' : 'fa-solid fa-rotate'
      );
      sync.disabled = pending;
      actions.append(sync);
    }
  } else if (state === 'ready') {
    const clear = publishedButton(
      progress?.activeClearAttemptId ? 'استأنف اختبار الاجتياز' : 'ابدأ اختبار الاجتياز',
      primaryClass,
      () => {
        clear.disabled = true;
        return beginPublishedGateClear(world, rank, gate);
      },
      'fa-solid fa-flag-checkered'
    );
    clear.disabled = pending || publishedContentState.gateClearPending;
    actions.append(clear);
  } else if (cleared) {
    actions.append(publishedButton(
      'العودة للبوابات', primaryClass,
      () => window.openPublishedRank(world.worldId, rank.rankId),
      'fa-solid fa-arrow-right'
    ));
  }

  if (!hasReviewPicker && ['learning', 'ready', 'cleared', 'mastered'].includes(state)) {
    actions.append(publishedButton(
      'خيارات التدريب', 'published-action-btn published-journey-btn',
      () => openPublishedGateQuizPicker(world, rank, gate, { gamesOnly: true }), 'fa-solid fa-gamepad'
    ));
  }

  if (!gateLoadPending && clearedWithoutLoad && (activeForWorld || worldComplete)) {
    const learn = publishedButton(
      activeForWorld ? 'أضف كلمات البوابة للإتقان' : 'تابع رحلة هذا العالم لإضافة الكلمات',
      'published-action-btn published-journey-btn',
      () => runPublishedGateLoad(false),
      'fa-solid fa-book-open-reader'
    );
    learn.disabled = pending;
    actions.append(learn);
  } else if (!gateLoadPending && clearedWithGap) {
    actions.append(publishedButton(
      'راجع الكلمات المتبقية للإتقان',
      'published-action-btn published-journey-btn',
      () => window.startGateGapReview?.(masteryView.gapWordKeys, {
        worldId: world.worldId,
        rankId: rank.rankId,
        gateId: gate.gateId,
      }),
      'fa-solid fa-arrows-rotate'
    ));
  }

  if (publishedContentState.newGateWords.length) {
    panel.append(publishedElement(
      'small',
      'published-journey-message published-journey-new-words',
      state === 'mastered'
        ? `يوجد محتوى جديد (${publishedContentState.newGateWords.length})، وشارة إتقانك محفوظة.`
        : `توجد كلمات جديدة في هذه البوابة (${publishedContentState.newGateWords.length}).`
    ));
  }
  if (pending) {
    panel.append(publishedElement(
      'small',
      'published-journey-progress',
      `تم تحميل ${Number(action?.completed) || 0} من ${Number(action?.total) || 0}`
    ));
  } else if (retryable) {
    panel.append(publishedElement('small', 'published-journey-message published-journey-error', action?.error || journeyError.text));
  }
  return panel;
}

function appendPublishedHeader(root, options) {
  const header = publishedElement(
    'header',
    `published-view-header${options.journey ? ' published-journey-header' : ''}`
  );
  if (options.back) {
    header.append(publishedButton(
      options.backLabel || 'رجوع',
      'published-back-btn',
      options.back,
      'fa-solid fa-arrow-right'
    ));
  }
  if (options.breadcrumbs?.length) {
    const breadcrumbs = publishedElement('nav', 'published-breadcrumb');
    breadcrumbs.setAttribute('aria-label', 'موقعك في العالم');
    options.breadcrumbs.forEach((item, index) => {
      if (index > 0) {
        breadcrumbs.append(publishedElement('span', 'published-breadcrumb-separator', '›'));
      }
      if (item.onClick) {
        breadcrumbs.append(publishedButton(
          item.label,
          'published-breadcrumb-link',
          item.onClick,
          item.iconClass
        ));
      } else {
        breadcrumbs.append(publishedElement('span', 'published-breadcrumb-current', item.label));
      }
    });
    header.append(breadcrumbs);
  }
  const heading = publishedElement('div', 'published-heading');
  if (options.contextLabel) heading.append(publishedElement('small', 'published-heading-context', options.contextLabel));
  heading.append(publishedElement('h3', '', options.title));
  if (options.description) heading.append(publishedElement('p', '', options.description));
  header.append(heading);
  root.append(header);
}

function renderPublishedWorlds(items, activeJourney, accountDestination) {
  const root = publishedViewRoot();
  if (!root) return;
  const content = document.createDocumentFragment();
  if (!items.length) {
    content.append(renderPublishedEmpty(
      'لا توجد عوالم منشورة حاليًا.',
      'fa-solid fa-earth-americas'
    ));
  } else {
    const activeBanner = makeActiveJourneyBanner(activeJourney, items, accountDestination);
    if (activeBanner) content.append(activeBanner);
    const intro = publishedElement('header', 'published-hub-intro');
    const introIcon = publishedElement('span', 'published-hub-icon');
    introIcon.append(publishedIcon('fa-solid fa-compass'));
    const introCopy = publishedElement('span', 'published-hub-copy');
    introCopy.append(
      publishedElement('strong', '', 'اختر عالمك التالي'),
      publishedElement('span', '', 'محتوى منظّم حسب المستوى والبوابات، جاهز للتصفح كلمة بكلمة.')
    );
    intro.append(
      introIcon,
      introCopy,
      publishedElement('span', 'published-hub-count', `${items.length} عوالم`)
    );
    content.append(intro);
    const grid = publishedElement('div', 'published-card-grid');
    const viewerInterestIds = getPublishedViewerInterestIds();
    items.forEach((world) => {
      const card = makePublishedHierarchyCard(
        'world',
        world,
        () => {
          window.LootLinguaGuidedFirstJourney?.selectWorld?.(world.worldId);
          window.openPublishedWorld(world.worldId);
        },
        { recommendation: getPublishedWorldRecommendation(world, viewerInterestIds) }
      );
      card.dataset.guidedWorld = world.worldId;
      const marker = publishedElement('span', 'guided-world-choice-label');
      marker.hidden = true;
      card.append(marker);
      grid.append(card);
    });
    content.append(grid);
  }
  root.replaceChildren(content);
  window.LootLinguaGuidedFirstJourney?.applyRoute?.({ type: 'worlds', root });
}

function makePublishedLevelSection(world, cefrLevel, ranks, journey, activeJourney, initialPlacementLevel) {
  const schema = window.LootLinguaContentSchema;
  const meta = schema.CEFR_LEVEL_META[cefrLevel];
  const state = publishedLevelState(cefrLevel, journey);
  const overview = publishedContentState.levelPlacementOverviews.get(cefrLevel);
  const newRankCount = overview?.unassessedRankIds?.length || 0;
  const section = publishedElement(
    'section',
    `published-level-section published-level-${cefrLevel.toLowerCase()} published-level-state-${state}`
  );
  const header = publishedElement('header', 'published-level-header');
  const copy = publishedElement('div', 'published-level-header-copy');
  copy.append(
    publishedElement('strong', '', meta.label),
    publishedElement('span', '', meta.name),
    publishedElement('small', '', meta.description)
  );
  const gateCount = ranks.reduce((sum, rank) => sum + (Number(rank.gateCount) || 0), 0);
  const wordCount = ranks.reduce((sum, rank) => sum + (Number(rank.wordCount) || 0), 0);
  const summary = publishedElement('div', 'published-level-summary');
  summary.append(publishedElement(
    'span',
    '',
    `${gateCount} بوابة${wordCount ? ` · ${wordCount} كلمة` : ''}`
  ));
  if (cefrLevel !== 'unclassified') {
    const labels = {
      locked: 'اختبار المستوى مقفل',
      available: `اختبار مستوى ${cefrLevel}`,
      'in-progress': 'متابعة اختبار المستوى',
      'new-content': 'اختبار المحتوى الجديد',
      passed: 'تم اجتياز المستوى',
      'partially-passed': 'متابعة من نقطة البداية',
    };
    const button = publishedButton(
      labels[state] || `اختبار مستوى ${cefrLevel}`,
      'published-action-btn published-level-test-btn',
      () => {
        if (state === 'in-progress') showPublishedLevelPlacementResume(world.worldId);
        else if (state === 'partially-passed') {
          openPublishedJourneyDestination(world.worldId, { resumePausedLevelPlacement: true });
        }
        else beginPublishedLevelPlacement(world, cefrLevel);
      },
      state === 'passed'
        ? 'fa-solid fa-circle-check'
        : (state === 'locked' ? 'fa-solid fa-lock' : 'fa-solid fa-location-crosshairs')
    );
    button.disabled = state === 'locked' || state === 'passed' ||
      publishedContentState.levelPlacementPending;
    if (['available', 'in-progress', 'new-content'].includes(state)) button.dataset.guidePlacementLevel = cefrLevel;
    if (state !== 'available' || cefrLevel !== initialPlacementLevel) summary.append(button);
    const history = overview?.history;
    const pendingWordDecision = history?.resultApplied === true &&
      history?.status === 'completed' &&
      (
        history?.saveWordChoice === 'undecided' ||
        (history?.saveWordPendingIds || []).length > 0
      );
    if (pendingWordDecision && history?.assessmentId) {
      summary.append(publishedButton(
        (history.saveWordPendingIds || []).length
          ? 'إعادة حفظ كلمات الاختبار'
          : 'حفظ كلمات الاختبار لاحقًا',
        'published-action-btn published-placement-secondary',
        () => showPublishedLevelPlacementResult(world.worldId, history.assessmentId),
        'fa-solid fa-bookmark'
      ));
    }
    if (state === 'new-content') {
      summary.append(publishedElement(
        'small',
        'published-level-new-count',
        newRankCount ? 'محتوى جديد متاح' : ''
      ));
    }
  }
  header.append(copy, summary);
  section.append(header);
  const grid = publishedElement('div', 'published-journey-rail published-gate-rail');
  ranks.forEach((rank) => {
    const rankId = String(rank.rankId || '');
    const gates = publishedContentState.gatesByRank.get(rankId) || [];
    const progressByGate = publishedContentState.journeyGraph?.progressByRank?.get(rankId) || new Map();
    gates.forEach((gate) => {
      const progress = progressByGate.get(String(gate.gateId)) || null;
      const gateState = publishedGateJourneyState(gate, rank, gates, ranks, journey, progress);
      grid.append(makePublishedGateJourneyNode(
        world,
        rank,
        gate,
        gateState,
        progress,
        activeJourney,
        () => window.openPublishedGate(world.worldId, rankId, gate.gateId)
      ));
    });
  });
  section.append(grid);
  return section;
}

function renderPublishedRanks(world, ranks, journey, activeJourney) {
  const root = publishedViewRoot();
  if (!root) return;
  const content = document.createDocumentFragment();
  const section = publishedElement('section', 'published-route-view');
  appendPublishedHeader(section, {
    journey: true,
    contextLabel: 'رحلة التعلم في هذا العالم',
    title: world.title || 'العالم',
    description: world.description || world.subtitle || '',
    backLabel: 'العودة للعوالم',
    back: () => window.openPublishedWorldsRoot(),
    breadcrumbs: [
      {
        label: 'العوالم الجاهزة',
        onClick: () => window.openPublishedWorldsRoot(),
        iconClass: 'fa-solid fa-earth-americas',
      },
      { label: world.title || 'العالم' },
    ],
  });
  const journeyPanel = makePublishedJourneyPanel(world, ranks, journey, activeJourney);
  section.append(journeyPanel);
  const initialPlacementLevel = journeyPanel.querySelector('[data-initial-placement-level]')?.dataset.initialPlacementLevel;
  const rewardGoal = window.LootLinguaMotivation?.makeGoal?.(world.worldId, null, { gateCount: world.gateCount, complete: journey?.contentJourneyStatus === 'completed-current-content' });
  if (rewardGoal) section.append(rewardGoal);
  if (!ranks.length) {
    section.append(renderPublishedEmpty('لا توجد مستويات أو بوابات منشورة في هذا العالم.', 'fa-solid fa-dungeon'));
  } else {
    const groups = window.LootLinguaContentSchema.groupRanksByCefrLevel(ranks);
    window.LootLinguaContentSchema.CEFR_LEVELS.forEach((level) => {
      const levelRanks = groups.get(level) || [];
      if (levelRanks.length) {
        section.append(makePublishedLevelSection(world, level, levelRanks, journey, activeJourney, initialPlacementLevel));
      }
    });
  }
  content.append(section);
  root.replaceChildren(content);
  const guided = window.LootLinguaGuidedFirstJourney;
  if (journey?.contentJourneyStatus === 'completed-current-content' && section.querySelector('.published-journey-completed')) {
    guided?.worldCompleted?.(world.worldId);
  } else guided?.applyRoute?.({ type: 'world', worldId: world.worldId, root });
}

function renderPublishedGates(
  world,
  rank,
  gates,
  ranks,
  journey,
  activeJourney,
  gateProgressById
) {
  const root = publishedViewRoot();
  if (!root) return;
  const section = publishedElement('section', 'published-route-view');
  appendPublishedHeader(section, {
    journey: true,
    contextLabel: world.title || 'العالم',
    title: rank.title || 'الرتبة',
    description: rank.description || rank.subtitle || '',
    backLabel: 'العودة للرتب',
    back: () => window.openPublishedWorld(world.worldId),
    breadcrumbs: [
      {
        label: 'العوالم الجاهزة',
        onClick: () => window.openPublishedWorldsRoot(),
        iconClass: 'fa-solid fa-earth-americas',
      },
      { label: world.title || 'العالم', onClick: () => window.openPublishedWorld(world.worldId) },
      { label: rank.title || 'الرتبة' },
    ],
  });
  const rankProgress = publishedRankProgressView(
    rank,
    gates,
    journey,
    gateProgressById,
    ranks
  );
  window.LootLinguaMotivation?.observeGates?.(world, rank, gateProgressById);
  const rewardGoal = window.LootLinguaMotivation?.makeGoal?.(world.worldId, null, { gateCount: world.gateCount, complete: journey?.contentJourneyStatus === 'completed-current-content' });
  if (rewardGoal) section.append(rewardGoal);
  if (rankProgress.completed) {
    const achievement = publishedElement(
      'section',
      `published-rank-achievement${rankProgress.mastered ? ' is-mastered' : ''}`
    );
    achievement.append(
      publishedIcon(rankProgress.mastered ? 'fa-solid fa-crown' : 'fa-solid fa-trophy'),
      publishedElement(
        'strong',
        '',
        rankProgress.mastered ? 'رتبة مكتملة ومتقنة' : 'رتبة مكتملة'
      ),
      publishedElement(
        'span',
        '',
        rankProgress.mastered
          ? 'أتقنت كلمات جميع بوابات هذه الرتبة.'
          : (rankProgress.hasNewContent
            ? 'إنجازك التاريخي محفوظ، ويوجد محتوى أحدث من نسخة الإكمال.'
            : 'اجتزت جميع البوابات المطلوبة. الكلمات المتبقية تظل ضمن المراجعات ولا تعيق تقدمك.')
      )
    );
    section.append(achievement);
  }
  const level = getLevelPlacementContract().normalizeLevel(rank.cefrLevel);
  const overview = publishedContentState.levelPlacementOverviews.get(level);
  if (overview?.unassessedRankIds?.map(String).includes(String(rank.rankId))) {
    const panel = publishedElement('div', 'published-journey-panel');
    panel.append(
      publishedElement('strong', '', 'هذه رتبة جديدة'),
      publishedElement('p', '', 'اختبر الرتب الجديدة لتحديد نقطة المتابعة المناسبة دون تغيير تقدمك السابق.')
    );
    const button = publishedButton(
      publishedContentState.levelPlacementPending ? 'جارٍ بدء الاختبار...' : 'اختبر الرتب الجديدة',
      'published-action-btn published-level-test-btn',
      () => beginPublishedLevelPlacement(world, level),
      publishedContentState.levelPlacementPending
        ? 'fa-solid fa-circle-notch fa-spin'
        : 'fa-solid fa-location-crosshairs'
    );
    button.disabled = publishedContentState.levelPlacementPending;
    button.setAttribute('aria-busy', String(publishedContentState.levelPlacementPending));
    panel.append(button);
    section.append(panel);
  }
  if (!gates.length) {
    section.append(renderPublishedEmpty('لا توجد بوابات منشورة في هذه الرتبة.', 'fa-solid fa-dungeon'));
  } else {
    const grid = publishedElement('div', 'published-journey-rail published-gate-rail');
    gates.forEach((gate) => {
      const progress = gateProgressById?.get(String(gate.gateId)) || null;
      const gateState = publishedGateJourneyState(
        gate,
        rank,
        gates,
        ranks,
        journey,
        progress
      );
      grid.append(makePublishedGateJourneyNode(
        world,
        rank,
        gate,
        gateState,
        progress,
        activeJourney,
        () => window.openPublishedGate(world.worldId, rank.rankId, gate.gateId)
      ));
    });
    section.append(grid);
  }
  root.replaceChildren(section);
}

function publishedDetailText(value) {
  if (Array.isArray(value)) return value.filter(Boolean).join('، ');
  if (value && typeof value === 'object') {
    return Object.values(value).filter(Boolean).join('، ');
  }
  return String(value || '').trim();
}

function getPublishedPersonalWords() {
  return readWordsFromStorage('normal', window.auth?.currentUser?.uid);
}

function getPublishedUserWord(word) {
  return window.LootLinguaWordLifecycle?.findUserWordByKey(
    getPublishedPersonalWords(),
    word
  ) || null;
}

async function restorePublishedGateWord(userWord, publishedWord, button) {
  if (!userWord || !isDictionaryWordHidden(userWord)) return;
  const operationUi = window.LootLinguaOperations?.beginStatus({
    scope: `published-word-restore:${String(userWord.id)}`,
    host: button?.closest('.published-word-card'),
    buttons: button ? [button] : [],
    buttonBusyLabel: 'جارٍ الاستعادة...',
    loadingMessage: 'جارٍ استعادة الكلمة...',
    longWaitMessage: 'تستغرق الاستعادة وقتًا أطول من المعتاد، ولن تتكرر العملية.',
  });
  try {
    await window.restoreDictionaryWordById(userWord.id, { notify: false });
    operationUi?.complete('تمت استعادة الكلمة.');
    const word = publishedWord?.word || userWord.word || userWord.text || '';
    showToast(`تمت استعادة كلمة ”${word}“ إلى قاموسك، وتقدمها السابق محفوظ.`, 'success', 4800);
    renderPublishedGateWords(
      publishedContentState.world,
      publishedContentState.rank,
      publishedContentState.gate,
      publishedContentState.wordSnapshot
    );
  } catch (error) {
    operationUi?.fail(
      'تعذرت الاستعادة. يمكنك إعادة المحاولة بأمان.',
      () => restorePublishedGateWord(userWord, publishedWord, button)
    );
    showToast('تعذر استعادة الكلمة الآن. لم يتغير تقدمها.', 'danger', 4400);
  }
}

function makePublishedWordCard(word) {
  const userWord = getPublishedUserWord(word);
  const hidden = isDictionaryWordHidden(userWord);
  const card = publishedElement(
    'article',
    `published-word-card${hidden ? ' published-word-hidden' : ''}`
  );
  const content = publishedElement('div', 'published-word-content');
  const identity = publishedElement('div', 'published-word-identity');
  const wordText = publishedElement('strong', 'published-word-text', word.word || '');
  wordText.setAttribute('dir', 'ltr');
  wordText.setAttribute('lang', 'en');
  const translation = publishedElement(
    'span',
    'published-word-translation',
    word.translation || word.meaning || ''
  );
  translation.setAttribute('dir', 'rtl');
  identity.append(wordText, translation);
  content.append(identity);

  const meta = publishedElement('div', 'published-word-meta');
  appendMetaChip(meta, word.level, 'fa-solid fa-signal');
  appendMetaChip(meta, word.partOfSpeech, 'fa-solid fa-font');
  appendMetaChip(meta, word.category, 'fa-solid fa-tag');
  if (hidden) appendMetaChip(meta, 'مخفية من قاموسك', 'fa-solid fa-eye-slash');
  if (meta.childElementCount) content.append(meta);

  if (word.example) {
    const example = publishedElement('p', 'published-word-example');
    example.setAttribute('dir', 'ltr');
    example.setAttribute('lang', 'en');
    example.append(
      publishedIcon('fa-solid fa-quote-left'),
      document.createTextNode(String(word.example))
    );
    content.append(example);
  }

  const detailValues = [
    ['التعريف', word.definition],
    ['التعريف بالعربية', word.definition_ar || word.definitionAr],
    ['المثال', word.example],
    ['ترجمة المثال', word.exampleTranslation],
    ['الوسوم', word.tags],
    ['المرادفات', word.synonyms],
  ].map(([label, value]) => [label, publishedDetailText(value)])
    .filter((item) => item[1]);

  const actions = publishedElement('div', 'published-word-actions');
  const spokenWord = String(word.word || '').trim();
  const soundAvailable = Boolean(
    spokenWord &&
    'speechSynthesis' in window &&
    typeof window.playWordSound === 'function'
  );
  const sound = publishedElement('button', 'published-word-icon-btn published-word-sound');
  sound.type = 'button';
  sound.setAttribute('aria-label', soundAvailable ? `لفظ ${spokenWord}` : 'اللفظ غير متاح');
  sound.title = soundAvailable ? 'استمع إلى اللفظ' : 'اللفظ غير متاح على هذا الجهاز';
  sound.disabled = !soundAvailable;
  sound.append(publishedIcon('fa-solid fa-volume-high'));
  if (soundAvailable) {
    sound.addEventListener('click', (event) => {
      sound.classList.add('is-speaking');
      window.playWordSound(spokenWord, event);
      clearTimeout(sound.__publishedSpeakingTimer);
      sound.__publishedSpeakingTimer = setTimeout(() => {
        sound.classList.remove('is-speaking');
      }, 1100);
    });
  }
  actions.append(sound);
  if (hidden) {
    const restore = publishedButton(
      'استعادة إلى القاموس',
      'published-word-restore',
      () => restorePublishedGateWord(userWord, word, restore),
      'fa-solid fa-rotate-left'
    );
    actions.append(restore);
  }

  let details = null;
  if (detailValues.length) {
    details = publishedElement('div', 'published-word-details');
    details.hidden = true;
    detailValues.forEach(([label, value]) => {
      const row = publishedElement('p', '');
      row.append(publishedElement('strong', '', `${label}: `));
      row.append(document.createTextNode(value));
      details.append(row);
    });
    const toggle = publishedElement(
      'button',
      'published-word-icon-btn published-word-toggle'
    );
    toggle.type = 'button';
    toggle.title = 'عرض التفاصيل';
    toggle.setAttribute('aria-label', 'عرض تفاصيل الكلمة');
    toggle.setAttribute('aria-expanded', 'false');
    toggle.append(publishedIcon('fa-solid fa-circle-info'));
    toggle.addEventListener('click', () => {
      details.hidden = !details.hidden;
      const expanded = !details.hidden;
      toggle.setAttribute('aria-expanded', String(expanded));
      toggle.setAttribute('aria-label', expanded ? 'إخفاء تفاصيل الكلمة' : 'عرض تفاصيل الكلمة');
      toggle.title = expanded ? 'إخفاء التفاصيل' : 'عرض التفاصيل';
      card.classList.toggle('published-word-expanded', expanded);
    });
    actions.append(toggle);
  }

  card.append(content, actions);
  if (details) card.append(details);
  return card;
}

function getPublishedWordPageMeta(gate, snapshot) {
  const page = snapshot?.currentPage;
  const pageNumber = Math.max(1, Number(snapshot?.currentPageIndex ?? 0) + 1);
  const pageSize = Math.max(1, Number(snapshot?.pageSize) || 25);
  const countValue = gate?.wordCount;
  const rawCount = Number(countValue);
  const knownCount = countValue !== undefined &&
    countValue !== null &&
    String(countValue).trim() !== '' &&
    Number.isFinite(rawCount) &&
    rawCount >= 0
    ? rawCount
    : null;
  const observedCount = ((pageNumber - 1) * pageSize) + (page?.items?.length || 0);
  const reachedPublishedEnd = Boolean(page) && !page.hasNext;
  const countMatchesPublishedPages = knownCount !== null &&
    !(reachedPublishedEnd && knownCount > observedCount);
  const totalPages = page?.hasNext
    ? (knownCount !== null
      ? Math.max(pageNumber + 1, Math.ceil(knownCount / pageSize))
      : null)
    : pageNumber;
  const countLabel = countMatchesPublishedPages
    ? `${knownCount} كلمة منشورة`
    : (knownCount !== null && reachedPublishedEnd
      ? `${knownCount} كلمة في البوابة · ${observedCount} منشورة حاليًا`
    : (page?.hasNext
      ? `أكثر من ${pageNumber * pageSize} كلمة`
      : `${observedCount} كلمة منشورة`));
  return {
    pageNumber,
    totalPages,
    indicator: totalPages ? `${pageNumber} / ${totalPages}` : `${pageNumber} / …`,
    countLabel,
  };
}

function makePublishedPagination(snapshot, meta) {
  const page = snapshot?.currentPage;
  if (!page) return null;
  const controls = publishedElement('nav', 'published-pagination');
  controls.setAttribute('aria-label', 'التنقل بين صفحات كلمات البوابة');
  const previous = publishedButton(
    'السابق',
    'published-page-btn published-page-previous',
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      loadPublishedWordPage('previous');
    },
    'fa-solid fa-chevron-right'
  );
  const next = publishedButton(
    'التالي',
    'published-page-btn published-page-next',
    (event) => {
      event.preventDefault();
      event.stopPropagation();
      loadPublishedWordPage('next');
    },
    'fa-solid fa-chevron-left'
  );
  previous.disabled = !page.hasPrevious;
  next.disabled = !page.hasNext;

  const status = publishedElement('span', 'published-page-status');
  status.append(
    publishedElement('strong', '', meta.indicator),
    publishedElement('small', '', 'صفحة')
  );
  controls.append(previous, status, next);
  return controls;
}

function renderPublishedGateWords(world, rank, gate, snapshot) {
  const root = publishedViewRoot();
  if (!root) return;
  if (publishedContentState.journey?.worldId === world.worldId) {
    const guide = window.LootLinguaGuidedFirstJourney;
    const checkpoint = guide?.getState?.();
    if (checkpoint?.worldId === world.worldId && publishedContentState.journey.activeGateId === gate.gateId) {
      if (checkpoint.phase === 'awaiting-first-gate') {
        guide.gateOpened({ worldId: world.worldId, rankId: rank.rankId, gateId: gate.gateId });
      }
      if (publishedContentState.gateProgress?.loadedAt) {
        guide.gateWordsLoaded({ worldId: world.worldId, gateId: gate.gateId });
      }
    }
  }
  const section = publishedElement('section', 'published-route-view');
  appendPublishedHeader(section, {
    journey: true,
    contextLabel: `${world.title || 'العالم'} · ${rank.cefrLevel || 'المستوى'}`,
    title: gate.title || 'البوابة',
    description: gate.description || gate.subtitle || '',
    backLabel: 'العودة للبوابات',
    back: () => window.openPublishedRank(world.worldId, rank.rankId),
    breadcrumbs: [
      {
        label: 'العوالم الجاهزة',
        onClick: () => window.openPublishedWorldsRoot(),
        iconClass: 'fa-solid fa-earth-americas',
      },
      { label: world.title || 'العالم', onClick: () => window.openPublishedWorld(world.worldId) },
      { label: gate.title || 'البوابة' },
    ],
  });
  const gateSwitcher = makePublishedGateSwitcher(
    world,
    rank,
    publishedContentState.gates,
    publishedContentState.ranks,
    publishedContentState.journey,
    publishedContentState.activeJourney,
    publishedContentState.gateProgressById,
    gate.gateId
  );
  if (gateSwitcher) section.append(gateSwitcher);
  section.append(makePublishedGateJourneyPanel(world, rank, gate));
  const rewardGoal = window.LootLinguaMotivation?.makeGoal?.(world.worldId, publishedContentState.gateProgress, { gateCount: world.gateCount, complete: publishedContentState.journey?.contentJourneyStatus === 'completed-current-content' });
  if (rewardGoal) section.append(rewardGoal);
  const gateState = publishedGateJourneyState(
    gate,
    rank,
    publishedContentState.gates,
    publishedContentState.ranks,
    publishedContentState.journey,
    publishedContentState.gateProgress
  );
  if (!canRevealPublishedGateWords(gateState, publishedContentState.journey)) {
    section.append(renderPublishedEmpty(
      gateState === 'locked'
        ? 'أكمل البوابة السابقة لفتح كلمات هذه البوابة.'
        : 'تظهر كلمات هذه البوابة بعد بدء التعلم.',
      'fa-solid fa-lock'
    ));
    root.replaceChildren(section);
    window.LootLinguaGuidedFirstJourney?.applyRoute?.({
      type: 'gate',
      worldId: world.worldId,
      gateId: gate.gateId,
      root,
    });
    return;
  }

  const pageMeta = getPublishedWordPageMeta(gate, snapshot);
  const toolbar = publishedElement('div', 'published-word-toolbar');
  const summary = publishedElement('div', 'published-word-summary');
  summary.setAttribute('aria-live', 'polite');
  summary.append(
    publishedElement('strong', '', 'كلمات البوابة'),
    publishedElement('span', '', pageMeta.countLabel)
  );
  toolbar.append(summary);
  section.append(toolbar);

  const hiddenWordKeys = new Set(getPublishedPersonalWords()
    .filter((word) => isDictionaryWordHidden(word))
    .map((word) => window.LootLinguaWordLifecycle?.wordKeyOf(word))
    .filter(Boolean));
  const gateWordKeys = new Set(
    (publishedContentState.gateProgress?.loadedWordKeys || []).map(String)
  );
  const hiddenCount = [...hiddenWordKeys].filter((key) => gateWordKeys.has(key)).length;
  if (hiddenCount) {
    const notice = publishedElement('div', 'published-hidden-words-note');
    notice.append(
      publishedIcon('fa-solid fa-eye-slash'),
      document.createTextNode(
        hiddenCount === 1
          ? 'لديك كلمة مخفية من هذه البوابة. تقدمها محفوظ وستظل تظهر في المراجعات والاختبارات.'
          : `لديك ${hiddenCount} كلمات مخفية من هذه البوابة. تقدمها محفوظ وستظل تظهر في المراجعات والاختبارات.`
      )
    );
    section.append(notice);
  }

  const page = snapshot?.currentPage;
  if (!page || !page.items.length) {
    section.append(renderPublishedEmpty('لا توجد كلمات منشورة في هذه البوابة.', 'fa-solid fa-language'));
  } else {
    const list = publishedElement('div', 'published-word-list');
    page.items.forEach((word) => list.append(makePublishedWordCard(word)));
    section.append(list);
  }

  const pagination = makePublishedPagination(snapshot, pageMeta);
  if (pagination) section.append(pagination);
  root.replaceChildren(section);
  window.LootLinguaGuidedFirstJourney?.applyRoute?.({ type: 'gate', worldId: world.worldId, gateId: gate.gateId, root });
}

function createPublishedWordPager(worldId, rankId, gateId) {
  const listData = window.LootLinguaWordListData;
  if (!listData || typeof listData.createPagedWordSource !== 'function') {
    const error = new Error('Published word pagination is unavailable.');
    error.code = 'published/unavailable';
    throw error;
  }
  const api = getPublishedContentApi();
  const queryState = {
    sourceType: 'published-gate-words',
    worldId,
    rankId,
    gateId,
    sort: 'order',
    filters: { status: 'published' },
    pageSize: api.PAGE_SIZE,
  };
  return listData.createPagedWordSource({
    query: queryState,
    pageSize: api.PAGE_SIZE,
    maxCachedPages: 3,
    getItemId: (item) => String(item?.contentWordId || ''),
    fetchPage: ({ pageSize, direction, cursor }) =>
      api.listPublishedGateWords(worldId, rankId, gateId, {
        pageSize,
        direction,
        cursor,
      }),
  });
}

async function loadPublishedWordPage(direction) {
  const pager = publishedContentState.wordPager;
  if (!pager) return null;
  const pageDirection = direction === 'previous' ? 'previous' : 'next';
  const currentSnapshot = pager.getSnapshot();
  const currentPage = currentSnapshot.currentPage;
  if (!currentPage) return currentSnapshot;
  if (pageDirection === 'previous' && !currentPage.hasPrevious) return currentSnapshot;
  if (pageDirection === 'next' && !currentPage.hasNext) return currentSnapshot;
  if (publishedContentState.wordPageRequest) {
    return publishedContentState.wordPageRequest;
  }

  const generation = publishedContentState.generation;
  const previousPageIndex = currentSnapshot.currentPageIndex;
  const method = pageDirection === 'previous' ? 'loadPreviousPage' : 'loadNextPage';
  const task = pager[method]();
  publishedContentState.wordPageRequest = task;

  try {
    const result = await task;
    if (generation !== publishedContentState.generation) return result;
    publishedContentState.wordSnapshot = result;
    renderPublishedGateWords(
      publishedContentState.world,
      publishedContentState.rank,
      publishedContentState.gate,
      result
    );
    if (result.currentPageIndex !== previousPageIndex) {
      requestAnimationFrame(() => {
        const list = document.querySelector('.published-word-list') ||
          document.querySelector('.published-word-summary');
        if (!list) return;
        const reduceMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        list.scrollIntoView({ block: 'start', behavior: reduceMotion ? 'auto' : 'smooth' });
      });
    }
    return result;
  } catch (error) {
    if (generation !== publishedContentState.generation) return null;
    logPublishedContentError('words-page', error);
    renderPublishedError('words', error, () => loadPublishedWordPage(pageDirection));
    return null;
  } finally {
    if (publishedContentState.wordPageRequest === task) {
      publishedContentState.wordPageRequest = null;
    }
  }
}

function prepareWorldsShell() {
  window.saveActiveAddFormDraft?.();
  cleanupQuizSessionIfActive();
  if (currentView === 'personal') animateWorldsRoute('next');
  else if (WORLDS_VIEWS.has(currentView) && currentView !== 'worlds') animateWorldsRoute('back');
  beginViewSwitch();
  saveCurrentViewScroll();
  closeSidebarIfOpen();
  if (window.stopCustomWorldWordsCloudListener) window.stopCustomWorldWordsCloudListener();
  activeCustomWorldId = null;
  unloadListForView('worlds');
  currentView = 'worlds';

  setActiveNavLink(null);
  setTreasureMode(false);

  hideAllViewElements();
  setViewBackBar(false);
  setTreasureEntryVisible(true);
  setTreasureDockActive('worlds');

  const worldsView = document.getElementById('worldsView');
  if (worldsView) worldsView.style.display = 'block';

  syncWorldCardsLockUi();
  renderCustomWorldCards();

  document.querySelector('.page-header h1').innerHTML =
    '<i class="fa-solid fa-earth-americas" aria-hidden="true"></i> عوالم الأساطير';
  refreshFeatureUnlockUI();
}

async function loadPublishedWorlds(options) {
  const settings = options || {};
  const generation = ++publishedContentState.generation;
  publishedContentState.route = { key: 'worlds', params: {} };
  publishedContentState.wordPager?.invalidate();
  publishedContentState.wordPager = null;
  publishedContentState.wordSnapshot = null;
  publishedContentState.wordPageRequest = null;
  publishedContentState.ranks = [];
  publishedContentState.gates = [];
  publishedContentState.gatesByRank = new Map();
  clearPublishedJourneyViewState();
  publishedContentState.loading = true;
  renderPublishedLoading('جارٍ تحميل العوالم الجاهزة...');
  try {
    const [items, accountDestination] = await Promise.all([
      getPublishedContentApi().listPublishedWorlds({ force: settings.force }),
      readPublishedAccountJourneyDestination({ force: settings.force }),
    ]);
    if (generation !== publishedContentState.generation) return;
    const activeJourney = accountDestination.classification === 'actionable-journey'
      ? accountDestination.journey
      : null;
    publishedContentState.activeJourney = activeJourney;
    publishedContentState.activeJourneyDestination = accountDestination;
    publishedContentState.worlds = items;
    renderPublishedWorlds(items, activeJourney, accountDestination);
    return true;
  } catch (error) {
    if (generation !== publishedContentState.generation) return;
    logPublishedContentError('worlds', error);
    renderPublishedError('worlds', error, () => loadPublishedWorlds({ force: true }));
    return false;
  } finally {
    if (generation === publishedContentState.generation) publishedContentState.loading = false;
  }
}

window.showPublishedWorldsTab = function() {
  setPublishedTabState('published');
  setPublishedTabsVisible(true);
  setAppViewRoute('worlds');
  loadPublishedWorlds();
};

window.showCustomWorldsTab = function() {
  if (window.LootLinguaGuidedFirstJourney?.shouldAllowSurface?.('custom-worlds') === false) return;
  window.ensureCustomWorldsFromCloud?.();
  ++publishedContentState.generation;
  publishedContentState.wordPager?.invalidate();
  publishedContentState.wordPager = null;
  publishedContentState.wordSnapshot = null;
  publishedContentState.wordPageRequest = null;
  publishedContentState.ranks = [];
  publishedContentState.gates = [];
  clearPublishedJourneyViewState();
  window.LootLinguaGuidedFirstJourney?.clearCoach?.();
  setPublishedTabState('custom');
  setTreasureDockActive('custom-worlds');
  setPublishedTabsVisible(true);
  renderCustomWorldCards();
  setAppViewRoute('worlds', { tab: 'custom' });
};

window.loadWorldsView = function() {
  window.ensureCustomWorldsFromCloud?.();
  prepareWorldsShell();
  setPublishedTabState('published');
  setPublishedTabsVisible(true);
  const loaded = loadPublishedWorlds();
  restoreViewScroll('worlds');
  setAppViewRoute('worlds');
  return loaded;
};

async function loadPublishedRouteData(route, options) {
  const key = route?.key || 'not-found';
  const params = route?.params || {};
  const journeyOptions = { ...(options || {}), reconcile: true };
  const generation = ++publishedContentState.generation;
  const preserveJourney = String(publishedContentState.journey?.worldId || '') ===
    String(params.worldId || '');
  publishedContentState.route = { key, params: { ...params } };
  publishedContentState.wordPager?.invalidate();
  publishedContentState.wordPager = null;
  publishedContentState.wordSnapshot = null;
  publishedContentState.wordPageRequest = null;
  publishedContentState.ranks = [];
  publishedContentState.gates = [];
  clearPublishedJourneyViewState({ preserveJourney });
  publishedContentState.loading = true;
  const level = key === 'world' ? 'gates' : key === 'rank' ? 'gates' : 'words';
  renderPublishedLoading(
    key === 'world'
      ? 'جارٍ تحميل المستويات والبوابات...'
      : key === 'rank'
        ? 'جارٍ تحميل البوابات...'
        : 'جارٍ تحميل كلمات البوابة...'
  );
  try {
    if (generation !== publishedContentState.generation) return;
    const api = getPublishedContentApi();
    if (key === 'not-found') {
      const notFound = new Error('Published route was not found.');
      notFound.code = 'published/not-found';
      throw notFound;
    }
    const world = await api.getPublishedWorld(params.worldId);
    if (generation !== publishedContentState.generation) return;
    publishedContentState.world = world;
    if (key === 'world') {
      const [ranks, journeyContext] = await Promise.all([
        api.listPublishedRanks(params.worldId, options),
        readPublishedJourneyContext(params.worldId, journeyOptions),
      ]);
      if (generation !== publishedContentState.generation) return;
      const gatesByRank = new Map(await Promise.all(ranks.map(async (rank) => [
        String(rank.rankId || ''),
        await api.listPublishedGates(params.worldId, rank.rankId, options),
      ])));
      if (generation !== publishedContentState.generation) return;
      const levelPlacementOverviews = journeyContext.levelPlacementOverviews ||
        await readPublishedLevelPlacementOverviews(params.worldId, ranks, options);
      if (generation !== publishedContentState.generation) return;
      publishedContentState.ranks = ranks;
      publishedContentState.gatesByRank = gatesByRank;
      publishedContentState.levelPlacementOverviews = levelPlacementOverviews;
      publishedContentState.journeyGraph = journeyContext.graph || null;
      publishedContentState.journey = journeyContext.journey;
      publishedContentState.activeJourney = journeyContext.activeJourney;
      const guide = window.LootLinguaGuidedFirstJourney?.getState?.();
      const resultArrivedWhileAway = guide?.worldId === params.worldId && guide.placementStage === 'assessment' &&
        journeyContext.journey?.levelPlacementAssessmentIds?.[guide.placementLevel] === guide.assessmentId;
      const assessmentId = options?.assessmentId || params.assessmentId || (resultArrivedWhileAway && guide.assessmentId);
      if (assessmentId && window.auth?.currentUser) {
        if (await showPublishedLevelPlacementResult(params.worldId, assessmentId)) return;
        if (generation !== publishedContentState.generation) return;
      }
      if (await maybeRenderPublishedLevelPlacementResume(journeyContext.journey, generation)) {
        return;
      }
      if (await maybeRenderPublishedPlacementResume(journeyContext.journey, generation)) {
        return;
      }
      renderPublishedRanks(
        world,
        ranks,
        journeyContext.journey,
        journeyContext.activeJourney
      );
      return;
    }
    const rank = await api.getPublishedRank(params.worldId, params.rankId);
    if (generation !== publishedContentState.generation) return;
    publishedContentState.rank = rank;
    if (key === 'rank') {
      const [gates, ranks, journeyContext] = await Promise.all([
        api.listPublishedGates(params.worldId, params.rankId, options),
        api.listPublishedRanks(params.worldId, options),
        readPublishedJourneyContext(params.worldId, journeyOptions),
      ]);
      if (generation !== publishedContentState.generation) return;
      const gateProgressById = await readPublishedRankGateProgress(
        params.worldId,
        params.rankId,
        journeyContext.journey,
        options
      );
      if (generation !== publishedContentState.generation) return;
      publishedContentState.ranks = ranks;
      publishedContentState.gates = gates;
      publishedContentState.journey = journeyContext.journey;
      publishedContentState.activeJourney = journeyContext.activeJourney;
      publishedContentState.journeyGraph = journeyContext.graph || null;
      publishedContentState.gateProgressById = gateProgressById;
      if (await maybeRenderPublishedLevelPlacementResume(journeyContext.journey, generation)) {
        return;
      }
      if (await maybeRenderPublishedPlacementResume(journeyContext.journey, generation)) {
        return;
      }
      renderPublishedGates(
        world,
        rank,
        gates,
        ranks,
        journeyContext.journey,
        journeyContext.activeJourney,
        gateProgressById
      );
      return;
    }
    const gate = await api.getPublishedGate(params.worldId, params.rankId, params.gateId);
    if (generation !== publishedContentState.generation) return;
    publishedContentState.gate = gate;
    const [ranks, gates, journeyContext] = await Promise.all([
      api.listPublishedRanks(params.worldId, options),
      api.listPublishedGates(params.worldId, params.rankId, options),
      readPublishedJourneyContext(params.worldId, journeyOptions),
    ]);
    if (generation !== publishedContentState.generation) return;
    const [gateProgress, gateProgressById] = await Promise.all([
      readPublishedGateProgress(
        params.worldId,
        params.rankId,
        params.gateId,
        journeyContext.journey,
        options
      ),
      readPublishedRankGateProgress(
        params.worldId,
        params.rankId,
        journeyContext.journey,
        options
      ),
    ]);
    if (generation !== publishedContentState.generation) return;
    publishedContentState.ranks = ranks;
    publishedContentState.gates = gates;
    publishedContentState.journey = journeyContext.journey;
    publishedContentState.activeJourney = journeyContext.activeJourney;
    publishedContentState.journeyGraph = journeyContext.graph || null;
    publishedContentState.gateProgress = gateProgress;
    publishedContentState.gateProgressById = gateProgressById;
    if (gateProgress) {
      publishedContentState.gateProgressById.set(String(params.gateId), gateProgress);
    }
    if (await maybeRenderPublishedLevelPlacementResume(journeyContext.journey, generation)) {
      return;
    }
    if (await maybeRenderPublishedPlacementResume(journeyContext.journey, generation)) {
      return;
    }
    const gateState = publishedGateJourneyState(
      gate,
      rank,
      gates,
      ranks,
      journeyContext.journey,
      gateProgress
    );
    await window.LootLinguaGateLessonView?.inspect(publishedLessonContext(world, rank, gate), gateProgress);
    if (generation !== publishedContentState.generation) return;
    let gateLoadResume = null;
    if (
      window.auth?.currentUser &&
      String(journeyContext.activeJourney?.worldId || '') === String(params.worldId || '') &&
      canRevealPublishedGateWords(gateState, journeyContext.journey)
    ) {
      const loadTask = publishedGateLoadTasks.get(
        publishedGateLoadTaskKey(false, world, rank, gate)
      );
      const syncTask = publishedGateLoadTasks.get(
        publishedGateLoadTaskKey(true, world, rank, gate)
      );
      const activeTask = loadTask || syncTask;
      if (activeTask) {
        gateLoadResume = {
          type: activeTask.type,
          completed: activeTask.completed,
          total: activeTask.total,
          active: true,
        };
      } else if (gateState === 'available' && canRecoverInterruptedGateLoad(gateProgress)) {
        try {
          const cloudProgress = await getJourneyCloudApi().getGateLoadProgress(
            params.worldId, params.rankId, params.gateId, { force: true }
          );
          if (generation !== publishedContentState.generation) return;
          if (cloudProgress.total > 0 && cloudProgress.completed > 0) {
            gateLoadResume = { type: 'load', ...cloudProgress, active: false };
          }
        } catch (error) {
          // If inspection fails, leave the normal load button available.
          logPublishedContentError('gate-load-progress-recovery', error);
        }
      } else if (gateState === 'learning' && gateProgress?.loadedAt) {
        try {
          const cloudProgress = await getJourneyCloudApi().getGateLoadProgress(
            params.worldId, params.rankId, params.gateId,
            { force: true, onlyNew: true, progress: gateProgress }
          );
          if (generation !== publishedContentState.generation) return;
          if (cloudProgress.total > 0 && cloudProgress.completed > 0) {
            gateLoadResume = { type: 'sync', ...cloudProgress, active: false };
          }
        } catch (error) {
          logPublishedContentError('gate-sync-progress-recovery', error);
        }
      }
      if (gateLoadResume) {
        publishedContentState.journeyAction = {
          type: gateLoadResume.type,
          pending: true,
          completed: gateLoadResume.completed,
          total: gateLoadResume.total,
          resumed: true,
        };
      }
    }
    if (!canRevealPublishedGateWords(gateState, journeyContext.journey)) {
      renderPublishedGateWords(world, rank, gate, null);
      return;
    }
    const pager = createPublishedWordPager(params.worldId, params.rankId, params.gateId);
    publishedContentState.wordPager = pager;
    const snapshot = await pager.loadInitialPage();
    if (generation !== publishedContentState.generation) return;
    publishedContentState.wordSnapshot = snapshot;
    renderPublishedGateWords(world, rank, gate, snapshot);
    watchPublishedGateProgress(
      params.worldId,
      params.rankId,
      params.gateId,
      gateProgress,
      generation
    );
    if (gateLoadResume) {
      void runPublishedGateLoad(
        gateLoadResume.type === 'sync',
        { resume: true, initialProgress: gateLoadResume }
      );
    }
  } catch (error) {
    if (generation !== publishedContentState.generation) return;
    logPublishedContentError(key, error);
    renderPublishedError(level, error, () => loadPublishedRouteData(route, { force: true }));
  } finally {
    if (generation === publishedContentState.generation) publishedContentState.loading = false;
  }
}

window.loadPublishedContentRoute = function(route, options) {
  // Rank URLs are retained only as backwards-compatible deep links.  The
  // product surface no longer exposes Rank as a navigation destination.
  if (route?.key === 'rank') {
    const legacyWorldId = String(route?.params?.worldId || '');
    const replacement = { key: 'world', params: { worldId: legacyWorldId } };
    setPublishedContentRoute(replacement.key, replacement.params, {
      replace: true,
      source: 'legacy-rank-route',
    });
    route = replacement;
  }
  animatePublishedRouteChange(route?.key || 'not-found');
  prepareWorldsShell();
  setPublishedTabState('published');
  setPublishedTabsVisible(false);
  window.scrollTo({ top: 0, behavior: 'auto' });
  // History is already synchronized by the caller. The ready event follows
  // beginViewSwitch so stale transitions cannot revive another page's guide.
  setPublishedContentRoute(route.key, route.params, { replace: true });
  return loadPublishedRouteData(route, options);
};

window.openPublishedWorldsRoot = function() {
  animatePublishedRouteChange('worlds');
  setAppViewRoute('worlds');
  window.loadWorldsView();
};

window.openPublishedWorld = function(worldId, options) {
  const route = { key: 'world', params: { worldId: String(worldId || ''), ...(options?.assessmentId ? { assessmentId: options.assessmentId } : {}) } };
  setPublishedContentRoute(route.key, route.params);
  return window.loadPublishedContentRoute(route, options);
};

window.openPublishedRank = function(worldId, rankId) {
  // Kept as an internal/legacy entry point for existing callers and links.
  // A user always returns to the World → Level → Gates surface.
  void rankId;
  window.openPublishedWorld(worldId);
};

window.openPublishedGate = function(worldId, rankId, gateId) {
  void window.LootLinguaGuidedFirstJourney?.gateOpened?.({ worldId, rankId, gateId });
  const route = {
    key: 'gate',
    params: {
      worldId: String(worldId || ''),
      rankId: String(rankId || ''),
      gateId: String(gateId || ''),
    },
  };
  setPublishedContentRoute(route.key, route.params);
  return window.loadPublishedContentRoute(route);
};

function openPublishedLesson(world, rank, gate, progress, isCurrentGate) {
  return window.LootLinguaGateLessonView?.open({
    context: publishedLessonContext(world, rank, gate), title: gate.title || 'البوابة', world: world.title || 'العالم', progress,
    prepare: !progress?.loadedAt ? () => runPublishedGateLoad(false) : null,
    onClose: () => { if (isCurrentGate()) rerenderPublishedRoute(); },
  });
}

window.resumePublishedGateLesson = async function({ worldId, rankId, gateId }, expectedUid) {
  if (!expectedUid || window.auth?.currentUser?.uid !== expectedUid) return false;
  await window.openPublishedGate(worldId, rankId, gateId);
  const current = () => window.auth?.currentUser?.uid === expectedUid && isPublishedGateRoute(worldId, rankId, gateId);
  if (!current()) return false;
  const { world, rank, gate, gateProgress, activeJourney } = publishedContentState;
  if (!world || !rank || !gate || activeJourney?.worldId !== worldId || activeJourney?.activeRankId !== rankId ||
      activeJourney?.activeGateId !== gateId || gateProgress?.activeClearAttemptId ||
      window.LootLinguaGateLessonView?.status({ worldId, rankId, gateId }).allowed) return false;
  return openPublishedLesson(world, rank, gate, gateProgress, current);
};

window.resumePublishedLearning = async function(worldId) {
  const loading = window.loadWorldsView();
  const navigation = window.__dictionaryNavigationGeneration;
  const owner = window.auth?.currentUser?.uid;
  const isCurrent = () => currentView === 'worlds' && navigation === window.__dictionaryNavigationGeneration &&
    owner === window.auth?.currentUser?.uid;
  await loading;
  if (!isCurrent()) return false;
  return openPublishedJourneyDestination(worldId, { resumePausedLevelPlacement: true, isCurrent });
};

window.addEventListener('lootlingua:gate-lesson-changed', async ({ detail }) => {
  if (detail.uid !== window.auth?.currentUser?.uid || !isPublishedGateRoute(detail.worldId, detail.rankId, detail.gateId)) return;
  await window.LootLinguaGateLessonView?.inspect(detail, publishedContentState.gateProgress);
  if (detail.uid === window.auth?.currentUser?.uid && isPublishedGateRoute(detail.worldId, detail.rankId, detail.gateId)) {
    rerenderPublishedRoute();
  }
});

window.addEventListener('lootlingua:auth-state', () => {
  clearPublishedJourneyViewState({ clearError: true });
  if (currentView !== 'worlds' || publishedContentState.tab !== 'published') return;
  const route = publishedContentState.route;
  if (!route || route.key === 'worlds') {
    loadPublishedWorlds({ force: true });
  } else {
    loadPublishedRouteData(route, { force: true });
  }
});

function scheduleCurrentGateMasteryRefresh() {
  const route = publishedContentState.route;
  clearTimeout(publishedContentState.masteryRefreshTimer);
  if (route?.key === 'rank') {
    publishedContentState.masteryRefreshTimer = setTimeout(() => {
      rerenderPublishedRoute();
    }, 100);
    return;
  }
  if (route?.key !== 'gate' || !publishedContentState.gateProgress?.loadedAt) return;
  const generation = publishedContentState.generation;
  publishedContentState.masteryRefreshTimer = setTimeout(() => {
    refreshPublishedGateMasteryView(
      route.params.worldId,
      route.params.rankId,
      route.params.gateId,
      publishedContentState.gateProgress,
      generation
    );
  }, 100);
}

window.addEventListener('lootlingua:gate-mastery-local-change', scheduleCurrentGateMasteryRefresh);
window.addEventListener('lootlingua:word-mastery-snapshot', scheduleCurrentGateMasteryRefresh);

window.addEventListener('lootlingua:journey-changed', (event) => {
  const detail = event.detail || {};
  // Readiness projections feed the contextual reminder. Replaying the generic
  // progress notice here would announce the same review on every projection.
  if (['gate-readiness', 'gate-ready'].includes(detail.type)) return;
  const message = detail.type === 'world-completed'
    ? 'أحسنت! أكملت آخر بوابة في هذا العالم.'
    : detail.nextGateId
      ? 'نجحت! فُتحت البوابة التالية في رحلتك.'
      : 'تم حفظ تقدّمك في الرحلة.';
  if (typeof pushNotification === 'function') pushNotification(message, 'success');
  showToast(message, 'success', 6500);
});

function normalizeCustomWorldPayload({ name, description, emoji, id } = {}) {
  const cleanName = String(name || '').trim().slice(0, 40);
  const cleanId = String(id || `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`)
    .replace(/\//g, '_')
    .slice(0, 500);
  return {
    id: cleanId,
    name: cleanName,
    description: String(description || '').trim().slice(0, 140),
    emoji: String(emoji || '📘').trim().slice(0, 4) || '📘',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function renderCustomWorldCards() {
  const grid = document.getElementById('worldsGrid');
  if (!grid) return;
  grid.querySelectorAll('.custom-world-generated, .world-card-add').forEach(el => el.remove());
  const frag = document.createDocumentFragment();
  customWorlds = dedupeCustomWorlds(customWorlds);
  customWorlds.forEach((world) => {
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'world-card custom-world-generated world-card-custom';
    card.dataset.worldId = world.id;
    card.onclick = () => loadCustomWorld(world.id);
    card.innerHTML = `
      <span class="world-card-icon custom-world-emoji" aria-hidden="true">${escapeHtml(world.emoji || '📘')}</span>
      <strong>${escapeHtml(world.name || 'عالم جديد')}</strong>
      <span class="world-card-desc">${escapeHtml(world.description || 'قاموس خاص بك')}</span>
    `;
    frag.appendChild(card);
  });
  const addCard = document.createElement('button');
  addCard.type = 'button';
  addCard.className = 'world-card world-card-add';
  addCard.setAttribute('aria-label', 'إنشاء عالم جديد');
  addCard.onclick = () => openCustomWorldModal();
  addCard.innerHTML = '<span class="world-add-plus" aria-hidden="true">+</span>';
  frag.appendChild(addCard);
  grid.appendChild(frag);
  window.LootLinguaFeatureDiscovery?.requestEvaluation?.();
}

function setEmojiPickerValue(emoji) {
  const input = document.getElementById('customWorldEmojiInput');
  if (input) input.value = emoji || '📘';
  document.querySelectorAll('#customWorldEmojiPicker [data-emoji]').forEach(btn => {
    btn.classList.toggle('active', btn.dataset.emoji === (emoji || '📘'));
  });
}

window.openCustomWorldModal = function(options = {}) {
  if (window.LootLinguaGuidedFirstJourney?.shouldAllowSurface?.('custom-worlds') === false) return;
  pendingCustomWorldModalMode = options.mode || 'create';
  pendingCustomWorldEditId = options.worldId || null;
  const world = pendingCustomWorldEditId
    ? customWorlds.find(item => String(item.id) === String(pendingCustomWorldEditId))
    : null;
  const title = document.getElementById('customWorldModalTitle');
  const saveBtn = document.getElementById('customWorldSaveBtn');
  const icon = document.getElementById('customWorldModalIcon');
  const nameInput = document.getElementById('customWorldNameInput');
  const descInput = document.getElementById('customWorldDescInput');
  if (title) title.textContent = world ? 'تعديل العالم' : 'إنشاء عالم جديد';
  if (saveBtn) saveBtn.textContent = world ? 'حفظ التعديل' : 'إنشاء عالم';
  if (icon) icon.textContent = world?.emoji || '+';
  if (nameInput) nameInput.value = world?.name || String(options.suggestedName || '');
  if (descInput) descInput.value = world?.description || String(options.suggestedDescription || '');
  if (options.levelPlacementAssessmentId) {
    document.getElementById('customWorldModal')?.setAttribute(
      'data-level-placement-assessment-id',
      String(options.levelPlacementAssessmentId)
    );
  } else {
    document.getElementById('customWorldModal')?.removeAttribute(
      'data-level-placement-assessment-id'
    );
  }
  setEmojiPickerValue(world?.emoji || '📘');
  if (options.worldManage && worldManageFlow) {
    worldManageFlow.phase = 'create';
    renderWorldManageFlow();
  } else {
    showModal('customWorldModal', { onEscape: window.closeCustomWorldModal });
  }
  if (!world && !options.levelPlacementAssessmentId) window.dispatchEvent(new CustomEvent('lootlingua:custom-world-form-opened'));
  setTimeout(() => nameInput?.focus(), 60);
};

window.closeCustomWorldModal = function() {
  if (document.getElementById('customWorldSaveBtn')?.disabled) return;
  if (worldManageFlow?.phase === 'create') {
    worldManageFlow.phase = 'targets';
    renderWorldManageFlow();
  } else {
    hideModal('customWorldModal');
  }
};

window.saveCustomWorldFromModal = async function() {
  const nameInput = document.getElementById('customWorldNameInput');
  const descInput = document.getElementById('customWorldDescInput');
  const emojiInput = document.getElementById('customWorldEmojiInput');
  const saveBtn = document.getElementById('customWorldSaveBtn');
  if (saveBtn?.disabled) return;
  const transfer = worldManageFlow?.phase === 'create' ? worldManageFlow : null;
  const name = String(nameInput?.value || '').trim();
  if (!name) {
    showToast('اسم العالم مطلوب');
    nameInput?.focus();
    return;
  }
  const existing = pendingCustomWorldEditId
    ? customWorlds.find(world => String(world.id) === String(pendingCustomWorldEditId))
    : null;
  const next = {
    ...normalizeCustomWorldPayload({
      id: existing?.id,
      name,
      description: descInput?.value || '',
      emoji: emojiInput?.value || '📘',
    }),
    createdAt: existing?.createdAt || new Date().toISOString(),
  };
  const uid = window.auth?.currentUser?.uid;
  const signedIn = Boolean(uid);
  let cloudSaved = !signedIn;
  let cloudError = '';
  const backoff = window.LootLinguaCloudBackoff;
  const offlineAtSave = signedIn && Boolean(backoff?.reason?.() || navigator.onLine === false || existing?.syncStatus === 'pending');
  if (saveBtn) saveBtn.disabled = true;
  if (signedIn) {
    console.info('[LootLingua customWorlds] save requested', {
      uid,
      worldId: next.id,
      path: `users/${uid}/customWorlds/${next.id}`,
      mode: existing ? 'edit' : 'create',
    });
    if (!offlineAtSave) {
      try { cloudSaved = await window.saveCustomWorldToCloud?.(next, { propagate: true }); }
      catch (error) {
        if (!backoff?.classify?.(error).temporary) {
          if (saveBtn) saveBtn.disabled = false;
          showToast('تعذّر حفظ العالم في الحساب. تحقق من الصلاحية أو البيانات وأعد المحاولة.', 'danger', 5200);
          return;
        }
        backoff.pause(error);
      }
    }
    if (window.auth?.currentUser?.uid !== uid) { if (saveBtn) saveBtn.disabled = false; return; }
    if (cloudSaved === true && !offlineAtSave) {
      clearPendingCustomWorld(next.id, uid);
      delete next.syncStatus;
      delete next.lastSyncError;
    } else {
      cloudError = offlineAtSave ? 'offline-pending-server-confirmation' : (window.__lastCustomWorldSaveError || 'cloud-save-failed');
      next.syncStatus = 'pending';
      next.lastSyncError = cloudError;
      next.syncBase = existing?.syncStatus === 'pending' ? existing.syncBase : existing
        ? { name: existing.name, description: existing.description, emoji: existing.emoji } : null;
      try { upsertPendingCustomWorld(next, cloudError, uid); }
      catch (error) {
        if (saveBtn) saveBtn.disabled = false;
        showToast('تعذّر حفظ العالم على الجهاز. أعد المحاولة بعد التحقق من مساحة التخزين.', 'danger', 5200);
        return;
      }
      scheduleCustomWorldSync();
    }
  }
  const nextWorlds = existing
    ? customWorlds.map(world => String(world.id) === String(existing.id) ? next : world)
    : dedupeCustomWorlds([...customWorlds, next]);
  try {
    writeCustomWorldsToStorage(nextWorlds, uid);
  } catch (error) {
    if (saveBtn) saveBtn.disabled = false;
    if (!signedIn || !cloudSaved) {
      showToast('تعذّر حفظ العالم على الجهاز. تحقق من مساحة التخزين وحاول مجددًا.', 'danger');
      return;
    }
    console.warn('[LootLingua customWorlds] Local cache was not updated.', error);
  }
  customWorlds = nextWorlds;
  console.info('[LootLingua customWorlds] local state saved', {
    uid: uid || 'guest',
    worldId: next.id,
    cloudSaved,
    syncStatus: next.syncStatus || 'synced-or-guest',
    cloudError,
  });
  renderCustomWorldCards();
  if (saveBtn) saveBtn.disabled = false;
  if (transfer && transfer === worldManageFlow) {
    transfer.targetId = String(next.id);
    transfer.phase = 'choice';
    renderWorldManageFlow();
  } else if (!transfer) {
    hideModal('customWorldModal');
  }
  window.dispatchEvent(new CustomEvent('lootlingua:custom-world-saved', { detail: { worldId: next.id } }));
  if (isCustomWorldView() && String(activeCustomWorldId) === String(next.id)) updateCustomWorldHeader();
  if (!signedIn || cloudSaved === true) {
    showToast(existing ? 'تم تعديل العالم' : 'تم إنشاء العالم', 'success');
  }
};

function updateCustomWorldHeader() {
  const world = getActiveCustomWorld();
  const title = document.querySelector('.page-header h1');
  if (!title || !world) return;
  title.innerHTML = `
    <span class="custom-world-title-emoji">${escapeHtml(world.emoji || '📘')}</span>
    <span>${escapeHtml(world.name || 'عالم جديد')}</span>
    <button type="button" class="custom-world-title-action" onclick="openCustomWorldModal({ mode: 'edit', worldId: '${escapeHtml(String(world.id))}' })" aria-label="تعديل العالم" title="تعديل العالم"><i class="fa-solid fa-pen" aria-hidden="true"></i></button>
    <button type="button" class="custom-world-title-action danger" onclick="openDeleteCustomWorldModal('${escapeHtml(String(world.id))}')" aria-label="حذف العالم" title="حذف العالم"><i class="fa-solid fa-trash-can" aria-hidden="true"></i></button>
  `;
}

window.loadCustomWorld = function(worldId) {
  window.saveActiveAddFormDraft?.();
  const world = customWorlds.find(item => String(item.id) === String(worldId));
  if (!world) {
    showToast('هذا العالم غير موجود');
    renderCustomWorldCards();
    return;
  }
  cleanupQuizSessionIfActive();
  if (isBulkDeleteMode) window.exitBulkDeleteMode();
  if (currentView === 'worlds' || currentView === 'personal') animateWorldsRoute('next');
  beginViewSwitch();
  saveCurrentViewScroll();
  closeSidebarIfOpen();
  activeCustomWorldId = String(world.id);
  currentView = 'customWorld';
  viewBackTarget = 'worlds';
  currentFilter = 'all';
  loadDictionarySortPrefs();
  const privateRows = readCustomWorldWordsFromStorage(activeCustomWorldId);
  const owner = window.auth?.currentUser?.uid;
  window.words = applyStoredWordOrder(window.LootLinguaDictionarySync?.project(privateRows, owner, activeCustomWorldId, true) || privateRows);
  if (dictionarySortMode !== 'auto') window.words = sortDictionaryWords(window.words);
  renderLimit = 20;
  setTreasureMode(false);
  hideAllViewElements();
  document.getElementById('personalControls').style.display = 'block';
  document.querySelector('.search-bar-row').style.display   = '';
  document.getElementById('selectionActionBar').hidden = true;
  document.getElementById('bulkDeleteBar').style.display    = 'none';
  document.querySelector('.backup-zone').style.display      = '';
  document.getElementById('list').style.display             = '';
  restoreActiveAddFormDraft();
  setViewBackBar(true, 'رجوع لعوالم الأساطير');
  setTreasureEntryVisible(true);
  setTreasureDockActive('custom-worlds');
  updateCustomWorldHeader();
  setActiveNavLink(null);
  clearInterval(window.__lootCountdownTimer);
  render();
  restoreViewScroll(getActiveDictionaryStorageScope());
  refreshFeatureUnlockUI();
  if (window.listenCustomWorldWordsFromCloud) window.listenCustomWorldWordsFromCloud(activeCustomWorldId);
  setAppViewRoute('customWorld', { params: { worldId: activeCustomWorldId } });
};

function getSelectedWordsForWorldManage() {
  const wordsById = new Map(window.words.map(word => [String(word.id), word]));
  return [...bulkSelectedWordIds]
    .map(id => wordsById.get(String(id)))
    .filter(Boolean);
}

function makeCopiedWord(word, operationId = '', options = {}) {
  return applyKnownSharedMastery({
    ...word,
    order: 0,
    operationId,
    removePrivateWorldId: options.removePrivateWorldId || '',
    removePrivateMembershipId: options.removePrivateMembershipId || '',
    createdAt: new Date().toISOString(),
  });
}

function getWorldManageWordKey(word) {
  return window.LootLinguaWordLifecycle?.wordKeyOf?.(word) ||
    normalizeWord(word?.word || word?.text || '');
}

function getWorldManageOperationId(targetId, mode, words) {
  const keys = words.map(getWorldManageWordKey).filter(Boolean).sort();
  return `world-manage:${mode}:${String(targetId)}:${keys.join(',')}`.slice(0, 180);
}

function getTargetDictionaryWords(targetId) {
  const uid = window.auth?.currentUser?.uid;
  if (targetId === 'personal') return readWordsFromStorage('normal', uid);
  return window.isActiveCustomWorld?.(targetId)
    ? getActiveDictionaryWords()
    : readCustomWorldWordsFromStorage(targetId, uid);
}

function getTargetDictionaryLabel(targetId) {
  if (targetId === 'personal') return 'القاموس الشخصي';
  const world = customWorlds.find(item => String(item.id) === String(targetId));
  return world ? `${world.emoji || '📘'} ${world.name || 'العالم'}` : 'العالم المحدد';
}

function splitWordsByExistingInTarget(targetId, words) {
  const existing = new Set(getTargetDictionaryWords(targetId)
    .map(word => normalizeWord(word.word || word.text))
    .filter(Boolean));
  const movable = [];
  const skipped = [];
  words.forEach((word) => {
    const key = normalizeWord(word.word || word.text);
    if (key && existing.has(key)) {
      skipped.push(word);
      return;
    }
    movable.push(word);
    if (key) existing.add(key);
  });
  return { movable, skipped };
}

function getWorldManageTargets() {
  const targets = [];
  if (isCustomWorldView()) {
    targets.push({ type: 'personal', id: 'personal', label: 'القاموس الشخصي', emoji: '📘', desc: 'قاموسك الأساسي' });
  }
  customWorlds.forEach((world) => {
    if (isCustomWorldView() && String(world.id) === String(activeCustomWorldId)) return;
    targets.push({
      type: 'custom',
      id: world.id,
      label: world.name || 'عالم جديد',
      emoji: world.emoji || '📘',
      desc: world.description || 'عالم خاص',
    });
  });
  return targets;
}

function renderWorldManageTargets() {
  const wrap = document.getElementById('worldManageTargets');
  const summary = document.getElementById('worldManageSummary');
  if (!wrap) return;
  if (summary) summary.textContent = `الكلمات المحددة: ${bulkSelectedWordIds.size}`;
  const targets = getWorldManageTargets();
  const targetHtml = targets.filter(target => target.id !== 'personal' || worldManageFlow?.mode !== 'copy').map(target => `
    <button type="button" class="world-manage-target${String(target.id) === worldManageFlow?.targetId ? ' is-selected' : ''}" data-world-target="${escapeHtml(String(target.id))}" aria-pressed="${String(target.id) === worldManageFlow?.targetId}">
      <span aria-hidden="true">${escapeHtml(target.emoji)}</span>
      <strong dir="auto">${escapeHtml(target.label)}</strong>
      <small dir="auto">${escapeHtml(target.desc)}</small>
    </button>
  `).join('');
  wrap.innerHTML = `
    ${targetHtml || '<p class="world-manage-empty">لا يوجد عوالم خاصة بعد.</p>'}
    <button type="button" class="world-manage-target world-manage-add" data-world-manage-new>
      <span aria-hidden="true">+</span><strong>إنشاء عالم جديد</strong>
    </button>
  `;
}

let worldManageFlow = null;
let worldManageSurface = null;
const WORLD_MANAGE_SURFACES = {
  targets: ['worldManageModal', 'worldManageTitle'],
  choice: ['worldManageChoiceModal', 'worldManageChoiceTitle'],
  create: ['customWorldModal', 'customWorldModalTitle'],
};

function renderWorldManageFlow() {
  const host = document.getElementById('dictionaryWorldManage');
  const phase = worldManageFlow?.phase;
  const [id, titleId] = WORLD_MANAGE_SURFACES[phase] || [];
  const inline = Boolean(id && dictionaryDetailMedia.matches);
  const previous = worldManageSurface;
  const changed = previous?.id !== id || previous?.inline !== inline;
  if (previous && changed) {
    if (previous.inline) document.getElementById(previous.id).append(previous.content);
    else hideModal(previous.id);
  }
  if (host) host.hidden = !inline;
  if (!id) { worldManageSurface = null; return; }
  const title = document.getElementById(titleId);
  const content = title.closest('.modal-content');
  if (phase === 'targets') {
    title.textContent = worldManageFlow.mode === 'move' ? 'النقل إلى عالم' :
      worldManageFlow.mode === 'copy' ? 'النسخ إلى عالم' : 'اختر العالم';
    renderWorldManageTargets();
  } else if (phase === 'choice') {
    const { targetId, mode } = worldManageFlow;
    title.textContent = mode === 'move' || targetId === 'personal' ? 'تأكيد النقل' :
      mode === 'copy' ? 'تأكيد النسخ' : 'كيف تريد إضافة الكلمات إلى هذا العالم؟';
    document.getElementById('worldManageChoiceTarget').textContent = getTargetDictionaryLabel(targetId);
    content.querySelectorAll('[data-world-manage-action]').forEach(button => {
      const action = button.dataset.worldManageAction;
      button.hidden = (targetId === 'personal' && action !== 'move') || Boolean(mode && mode !== action);
      button.querySelector('strong').textContent = action === 'move'
        ? (mode || targetId === 'personal' ? 'تأكيد النقل' : 'نقل') : (mode ? 'تأكيد النسخ' : 'نسخ');
      button.querySelector('small').textContent = action === 'copy'
        ? 'تبقى الكلمات في مكانها الحالي وتُضاف أيضًا إلى الوجهة.'
        : isCustomWorldView() ? 'تنتقل الكلمات من هذا العالم إلى الوجهة، ويبقى تقدمها محفوظًا.'
          : 'تختفي الكلمات من قاموسك الشخصي واختباراته، وتبقى داخل العالم المختار.';
    });
  }
  worldManageSurface = { id, inline, content };
  if (changed) {
    if (inline) {
      host.append(content);
      const focus = phase === 'create' ? document.getElementById('customWorldNameInput') : title;
      focus?.focus({ preventScroll: true });
      if (focus) focus.scrollIntoView({ block: 'nearest' });
    } else {
      const onEscape = phase === 'create' ? window.closeCustomWorldModal :
        phase === 'choice' ? window.closeWorldManageChoiceModal : window.closeWorldManageFlow;
      showModal(id, { onEscape: () => onEscape() });
    }
  }
  window.updateWorldManageSelection();
}

window.updateWorldManageSelection = function() {
  if (!worldManageFlow) return;
  const count = bulkSelectedWordIds.size;
  const busy = Boolean(worldManageOperationPromise);
  worldManageSurface?.content.setAttribute('aria-busy', String(busy));
  const summary = document.getElementById('worldManageSummary');
  const target = document.getElementById('worldManageChoiceTarget');
  if (summary) summary.textContent = `الكلمات المحددة: ${count}`;
  if (target && worldManageFlow.phase === 'choice') {
    const destination = getTargetDictionaryLabel(worldManageFlow.targetId);
    target.textContent = worldManageSurface?.inline ? destination : `${destination} · ${count} محددة`;
  }
  document.querySelectorAll('[data-world-manage-action], #worldManageTargets button').forEach(button => {
    button.disabled = !count || busy;
  });
};

window.openWorldManageModal = function(mode = '') {
  if (!isEditableDictionaryView() || !bulkSelectedWordIds.size || window.isWorldManageBusy()) return;
  worldManageFlow?.status?.clear();
  worldManageFlow = { mode, targetId: '', phase: 'targets', context: captureDictionaryWriteContext() };
  renderWorldManageFlow();
};

window.closeWorldManageFlow = function({ force = false } = {}) {
  if (!worldManageFlow || (!force && window.isWorldManageBusy())) return;
  worldManageFlow.status?.clear();
  worldManageFlow = null;
  renderWorldManageFlow();
};

window.selectWorldManageTarget = function(targetId) {
  if (!worldManageFlow || window.isWorldManageBusy() ||
      !getWorldManageTargets().some(target => String(target.id) === String(targetId))) return;
  worldManageFlow.targetId = String(targetId);
  worldManageFlow.phase = 'choice';
  renderWorldManageFlow();
};

window.closeWorldManageChoiceModal = function() {
  if (!worldManageFlow || window.isWorldManageBusy()) return;
  worldManageFlow.status?.clear();
  worldManageFlow.status = null;
  worldManageFlow.phase = 'targets';
  renderWorldManageFlow();
};

window.confirmWorldManageChoice = function(action) {
  const { targetId, mode, phase } = worldManageFlow || {};
  if (phase !== 'choice' || !targetId || (mode && mode !== action) || (targetId === 'personal' && action !== 'move')) return;
  return window.applyWorldManageToTarget(targetId, action);
};

document.addEventListener('DOMContentLoaded', () => {
  dictionaryDetailMedia.addEventListener('change', () => {
    if (worldManageFlow) renderWorldManageFlow();
  });
  document.getElementById('worldManageTargets')?.addEventListener('click', event => {
    const button = event.target.closest('button');
    if (!button || window.isWorldManageBusy()) return;
    if (button.hasAttribute('data-world-manage-new')) window.openCustomWorldModal({ worldManage: true });
    else window.selectWorldManageTarget(button.dataset.worldTarget);
  });
});
window.addEventListener('lootlingua:auth-state', () => {
  if (worldManageFlow && !isDictionaryWriteContextCurrent(worldManageFlow.context)) {
    window.exitSelectionMode({ renderView: false });
  }
});

async function saveWordsToTarget(targetId, wordsToAdd, options = {}) {
  if (!wordsToAdd.length) return [];
  const uid = window.auth?.currentUser?.uid;
  const signedIn = Boolean(window.auth?.currentUser);
  async function upload(saveWord) {
    for (let offset = 0; offset < wordsToAdd.length; offset += 12) {
      if (options.isCurrent?.() === false) throw new Error('stale-transfer');
      const results = await Promise.allSettled(wordsToAdd.slice(offset, offset + 12).map(saveWord));
      const failure = results.find(result => result.status === 'rejected');
      if (failure) throw failure.reason;
    }
    if (options.isCurrent?.() === false) throw new Error('stale-transfer');
  }
  if (targetId === 'personal') {
    const currentPersonal = isCustomWorldView()
      ? readWordsFromStorage('normal', uid)
      : window.words;
    if (signedIn && window.saveWordToCloud) {
      await upload(async (word) => {
        const realId = await window.saveWordToCloud(
          word.word,
          word.category || 'عام',
          word.meaning || '',
          word.example || '',
          word.order ?? 0,
          {
            ...word,
            lifecycleSource: { type: 'manual' },
            operationId: options.operationId,
          }
        );
        if (!realId) throw new Error('target-personal-upload-failed');
        word.id = realId;
      });
    }
    const movedPrivateKeys = new Set(wordsToAdd
      .filter((word) => word.removePrivateWorldId)
      .map(getWorldManageWordKey));
    wordsToAdd.forEach((word) => {
      delete word.operationId;
      delete word.removePrivateWorldId;
      delete word.removePrivateMembershipId;
    });
    const incomingByKey = new Map(wordsToAdd.map((word) => [getWorldManageWordKey(word), word]));
    const existingKeys = new Set(currentPersonal.map(getWorldManageWordKey));
    const next = currentPersonal.map((word) => {
      const incoming = incomingByKey.get(getWorldManageWordKey(word));
      if (incoming && movedPrivateKeys.has(getWorldManageWordKey(word))) {
        const dictionaryFields = {};
        ['example', 'category', 'starred', 'order'].forEach((field) => {
          if (Object.prototype.hasOwnProperty.call(incoming, field)) dictionaryFields[field] = incoming[field];
        });
        const text = incoming.word || incoming.text;
        const meaning = incoming.meaning ?? incoming.translation ?? '';
        return {
          ...word, ...dictionaryFields, word: text, text, meaning, translation: meaning,
          personalDictionaryState: 'active', hiddenFromDictionary: false, hiddenFromDictionaryAt: null,
        };
      }
      return incoming
        ? { ...incoming, ...word, personalDictionaryState: 'active' }
        : word;
    });
    wordsToAdd.forEach((word) => {
      if (!existingKeys.has(getWorldManageWordKey(word))) next.unshift(word);
    });
    reindexWordOrder(next);
    writeWordsToStorage(next, 'normal', uid);
    if (!isCustomWorldView()) window.words = next;
    return next;
  }
  const targetWords = window.isActiveCustomWorld?.(targetId)
    ? window.words
    : readCustomWorldWordsFromStorage(targetId, uid);
  if (signedIn && window.saveCustomWorldWordToCloud) {
    await upload(async (word) => {
      const realId = await window.saveCustomWorldWordToCloud(targetId, {
        ...word,
        operationId: options.operationId,
      }, { propagate: true });
      if (!realId) throw new Error('target-world-upload-failed');
      word.id = realId;
    });
  } else {
    wordsToAdd.forEach((word) => {
      const key = getWorldManageWordKey(word);
      if (key) word.id = `private_${key}`.slice(0, 500);
    });
  }
  wordsToAdd.forEach((word) => {
    delete word.operationId;
    delete word.removePrivateWorldId;
    delete word.removePrivateMembershipId;
  });
  const targetKeys = new Set(targetWords.map(getWorldManageWordKey));
  const next = [...targetWords];
  wordsToAdd.forEach((word) => {
    if (!targetKeys.has(getWorldManageWordKey(word))) next.unshift(word);
  });
  reindexWordOrder(next);
  writeCustomWorldWordsToStorage(targetId, next, uid);
  if (window.isActiveCustomWorld?.(targetId)) window.words = next;
  return next;
}

function showSkippedDuplicateWordsNotice(skipped, targetId = 'personal', operationId = '') {
  if (!skipped?.length) return;
  const names = skipped.map(word => word.word).filter(Boolean).slice(0, 5).join('، ');
  const more = skipped.length > 5 ? ` و${skipped.length - 5} غيرها` : '';
  showToast(
    `لم يتم نقل ${skipped.length} كلمة لأنها موجودة مسبقاً في ${getTargetDictionaryLabel(targetId)}: ${names}${more}`,
    'warning',
    6200,
    {
      importance: 'multi-result',
      resultCount: skipped.length,
      operationId,
      dedupeKey: operationId ? `${operationId}:skipped` : '',
    }
  );
}

let worldManageOperationPromise = null;
window.isWorldManageBusy = () => Boolean(worldManageOperationPromise ||
  (worldManageFlow?.phase === 'create' && document.getElementById('customWorldSaveBtn')?.disabled));

window.applyWorldManageToTarget = async function(targetId, action = 'move') {
  if (worldManageOperationPromise) return worldManageOperationPromise;
  const selected = getSelectedWordsForWorldManage();
  if (!selected.length) return false;
  if (!getWorldManageTargets().some(target => String(target.id) === String(targetId))) {
    showToast('هذه الوجهة غير متاحة الآن. اختر عالمًا آخر.', 'warning');
    window.closeWorldManageChoiceModal();
    return false;
  }
  const flow = worldManageFlow;
  const context = captureDictionaryWriteContext();
  const navigation = window.__dictionaryNavigationGeneration;
  const isCurrent = () => isDictionaryWriteContextCurrent(context) &&
    window.__dictionaryNavigationGeneration === navigation;
  const owner = window.auth?.currentUser?.uid;
  const mode = action === 'copy' ? 'copy' : 'move';
  const sourceCustomWorldId = context.worldId;
  const operationId = getWorldManageOperationId(targetId, mode, selected);
  const sync = window.LootLinguaDictionarySync;
  const finishSelection = () => {
    if (!isCurrent()) return;
    window.exitSelectionMode({ renderView: false });
    render();
  };
  const defer = () => {
    const target = targetId === 'personal' ? '' : String(targetId);
    try {
      for (const word of selected) sync.transfer(sourceCustomWorldId, target, {
        ...word,
        personalDictionaryState: target === '' ? 'active' : !sourceCustomWorldId && mode === 'move'
          ? 'moved-to-private-world' : window.LootLinguaWordLifecycle?.getPersonalDictionaryState?.(word) || 'active',
      }, mode === 'move', operationId);
    } catch (error) {
      showToast('تعذّر حفظ كل عمليات النقل على الجهاز. راجع حالة المزامنة.', 'danger', 5200);
      return false;
    }
    finishSelection();
    return true;
  };
  const operationScope = `world-manage:${operationId}`;

  const task = async () => {
    if (!isCurrent()) return false;
    if (owner && sync?.unavailable()) return defer();
    if (mode === 'move' && !sourceCustomWorldId && await window.LootLinguaDictionaryPages?.requireComplete() === false) {
      return isCurrent() && owner && sync?.unavailable() ? defer() : false;
    }
    if (!isCurrent()) return false;
    const operationUi = window.LootLinguaOperations?.beginStatus({
      scope: operationScope,
      host: document.getElementById('worldManageChoiceTarget')?.parentElement,
      loadingMessage: mode === 'copy' ? 'جارٍ نسخ الكلمات…' : 'جارٍ نقل الكلمات…',
      longWaitMessage: 'تستغرق المزامنة وقتًا أطول من المعتاد، ولم نكرر العملية.',
    });
    if (flow) flow.status = operationUi;
    const trace = window.LootLinguaOperations?.startTrace('world-manage-words', {
      mode,
      source: sourceCustomWorldId ? 'private-world' : 'personal',
      target: targetId === 'personal' ? 'personal' : 'private-world',
      wordCount: selected.length,
    });
    let failed = false;
    try {
      trace?.stage('validation-complete');
      const movable = selected;
      const removeSourceMembership = mode === 'move' &&
        sourceCustomWorldId &&
        String(targetId) !== sourceCustomWorldId;
      const copiedWords = movable.map((word) => makeCopiedWord({
        ...word,
        personalDictionaryState: targetId === 'personal'
          ? 'active'
          : (!sourceCustomWorldId && mode === 'move'
            ? 'moved-to-private-world'
            : window.LootLinguaWordLifecycle?.getPersonalDictionaryState?.(word) || 'active'),
      }, operationId, {
        removePrivateWorldId: removeSourceMembership ? sourceCustomWorldId : '',
        removePrivateMembershipId: removeSourceMembership ? String(word.id) : '',
      }));
      await saveWordsToTarget(targetId, copiedWords, { operationId, isCurrent });
      trace?.stage(
        removeSourceMembership ? 'memberships-moved-atomically' : 'target-memberships-saved',
        { saved: copiedWords.length }
      );

      if (removeSourceMembership) {
        const movedIds = new Set(movable.map((word) => String(word.id)));
        const sourceWords = readCustomWorldWordsFromStorage(sourceCustomWorldId, owner)
          .filter((word) => !movedIds.has(String(word.id)));
        reindexWordOrder(sourceWords);
        writeCustomWorldWordsToStorage(sourceCustomWorldId, sourceWords, owner);
        if (isCurrent()) {
          window.words = sourceWords;
        }
        trace?.stage('source-membership-removed', { removed: movable.length });
      }

      const movedFromPersonal = mode === 'move' && !sourceCustomWorldId && targetId !== 'personal';
      if (movedFromPersonal) {
        const movedKeys = new Set(movable.map(getWorldManageWordKey));
        const personalWords = readWordsFromStorage('normal', owner).map((word) =>
          movedKeys.has(getWorldManageWordKey(word))
            ? { ...word, personalDictionaryState: 'moved-to-private-world' }
            : word
        );
        writeWordsToStorage(personalWords, 'normal', owner);
        if (isCurrent()) window.words = personalWords;
        renderLimit = 20;
      }

      operationUi?.complete('اكتملت مزامنة الكلمات.');
      operationUi?.clear();
      finishSelection();
      const linkedFromPersonal = !sourceCustomWorldId && targetId !== 'personal';
      const targetName = getTargetDictionaryLabel(targetId);
      showToast(
        linkedFromPersonal
          ? (mode === 'copy'
            ? `تم نسخ ${movable.length} كلمات إلى عالم «${targetName}». بقيت الكلمات أيضًا في قاموسك الشخصي.`
            : `تم نقل ${movable.length} كلمات إلى عالم «${targetName}». لن تظهر بعد الآن في قاموسك الشخصي أو اختباراته، لكن تقدمها محفوظ.`)
          : (mode === 'copy' ? `تم نسخ ${movable.length} كلمة` : `تم نقل ${movable.length} كلمة`),
        'success',
        5600,
        {
          importance: 'multi-result',
          resultCount: movable.length,
          operationId,
          dedupeKey: `${operationId}:success`,
        }
      );
      trace?.stage('ui-complete');
      return true;
    } catch (err) {
      if (!isCurrent()) { operationUi?.clear(); return false; }
      if (owner && sync?.temporary(err)) {
        operationUi?.clear();
        return defer();
      }
      failed = true;
      console.warn('worldManage:', err);
      operationUi?.fail(
        'تعذر إكمال المزامنة. الكلمات الناجحة لن تتكرر عند إعادة المحاولة.',
        () => setTimeout(() => {
          if (isCurrent() && flow === worldManageFlow && bulkSelectedWordIds.size === selected.length &&
              selected.every(word => bulkSelectedWordIds.has(String(word.id)))) {
            void window.applyWorldManageToTarget(targetId, mode);
          } else {
            operationUi?.clear();
          }
        }, 0)
      );
      showToast(
        'تعذّر إكمال العملية. يمكنك متابعة المحاولة للكلمات المتبقية.',
        'danger',
        5200,
        {
          importance: 'action-required',
          operationId,
          dedupeKey: `${operationId}:failure`,
        }
      );
      trace?.warn(err?.code || err?.message || 'world-manage-failed');
      return false;
    } finally {
      trace?.end({ failed });
    }
  };

  const runner = window.LootLinguaOperations?.runExclusive || ((scope, callback) => callback());
  worldManageOperationPromise = Promise.resolve().then(() => runner(operationScope, task)).finally(() => {
    worldManageOperationPromise = null;
    updateBulkDeleteBar();
  });
  updateBulkDeleteBar();
  return worldManageOperationPromise;
};

window.returnPrivateWordToPersonalDictionary = function(wordId, event) {
  event?.stopPropagation?.();
  if (!isCustomWorldView()) return Promise.resolve(false);
  const word = window.words.find((item) => String(item.id) === String(wordId));
  if (!word) return Promise.resolve(false);
  const worldId = String(activeCustomWorldId || '');
  const wordKey = getWorldManageWordKey(word);
  const scope = `return-personal:${worldId}:${wordKey}`;
  const runner = window.LootLinguaOperations?.runExclusive || ((key, task) => task());
  return runner(scope, async () => {
    const button = event?.target?.closest?.('button');
    const ui = window.LootLinguaOperations?.beginStatus({
      scope,
      host: button?.closest?.('.word-card') || document.getElementById('list'),
      buttons: button ? [button] : [],
      buttonBusyLabel: '...',
      loadingMessage: 'جارٍ إعادة الكلمة إلى قاموسك...',
      longWaitMessage: 'يستغرق الحفظ وقتًا أطول من المعتاد.',
    });
    const owner = window.auth?.currentUser?.uid;
    const sync = window.LootLinguaDictionarySync;
    const defer = () => {
      sync.restorePersonal(worldId, word, scope);
      ui?.clear();
      return true;
    };
    try {
      if (owner && sync && (sync.unavailable() || String(word.id).startsWith('pending-word-'))) return defer();
      if (owner && window.saveCustomWorldWordToCloud) {
        const saved = await window.saveCustomWorldWordToCloud(worldId, {
          ...word,
          personalDictionaryState: 'active',
          operationId: scope,
        }, { propagate: true, restoreHidden: true });
        if (window.auth?.currentUser?.uid !== owner) return false;
        if (!saved) throw new Error('return-personal-save-failed');
      }
      const personal = readWordsFromStorage('normal');
      const index = personal.findIndex((item) => getWorldManageWordKey(item) === wordKey);
      const restored = { ...word, personalDictionaryState: 'active' };
      if (index >= 0) personal[index] = { ...restored, ...personal[index], personalDictionaryState: 'active' };
      else personal.unshift(restored);
      writeWordsToStorage(reindexWordOrder(personal), 'normal');
      window.words = window.words.map((item) => String(item.id) === String(wordId)
        ? { ...item, personalDictionaryState: 'active' }
        : item);
      writeCustomWorldWordsToStorage(worldId, window.words);
      render();
      ui?.complete('عادت الكلمة إلى قاموسك الشخصي.');
      ui?.clear();
      showToast('عادت الكلمة إلى قاموسك الشخصي وبقيت في هذا العالم.', 'success', 4200);
      return true;
    } catch (error) {
      if (owner && owner === window.auth?.currentUser?.uid && sync?.temporary(error)) {
        try { return defer(); } catch (_) {}
      }
      ui?.fail('تعذر إعادة الكلمة الآن.', () => window.returnPrivateWordToPersonalDictionary(wordId));
      showToast('تعذر إعادة الكلمة إلى القاموس الشخصي.', 'danger', 4200);
      return false;
    }
  });
};

window.openDeleteCustomWorldModal = function(worldId) {
  const world = customWorlds.find(item => String(item.id) === String(worldId));
  if (!world) return;
  pendingDeleteWorldId = String(worldId);
  const title = document.getElementById('deleteWorldTitle');
  if (title) title.textContent = `حذف ${world.emoji || '📘'} ${world.name || 'العالم'}`;
  showModal('deleteWorldModal');
};

window.confirmDeleteCustomWorld = async function(action) {
  const worldId = pendingDeleteWorldId;
  if (!worldId) return;
  const uid = window.auth?.currentUser?.uid;
  const generation = Number(window.__lootlinguaAuthGeneration) || 0;
  const current = () => uid === window.auth?.currentUser?.uid && generation === (Number(window.__lootlinguaAuthGeneration) || 0);
  const worldWords = window.isActiveCustomWorld?.(worldId)
    ? [...window.words]
    : readCustomWorldWordsFromStorage(worldId, uid);
  const candidate = customWorlds.find(world => String(world.id) === String(worldId));
  const defer = () => {
    if (!uid || !current() || !queueCustomWorldRemoval(candidate, worldWords.map(word => word.id), action)) return false;
    customWorlds = customWorlds.filter(world => String(world.id) !== String(worldId));
    hideModal('deleteWorldModal');
    pendingDeleteWorldId = null;
    renderCustomWorldCards();
    if (window.isActiveCustomWorld?.(worldId)) loadWorldsView();
    return true;
  };
  try {
    if (uid && window.LootLinguaCloudBackoff?.reason?.() && defer()) return;
    let skippedDuplicates = [];
    if (action === 'move' && worldWords.length) {
      const { movable, skipped } = splitWordsByExistingInTarget('personal', worldWords);
      skippedDuplicates = skipped;
      if (movable.length) await saveWordsToTarget('personal', movable.map(makeCopiedWord));
    }
    if (!current()) return;
    if (uid && window.deleteCustomWorldFromCloud) {
      const deleted = await window.deleteCustomWorldFromCloud(worldId, { action, propagate: true });
      if (!current()) return;
      if (!deleted) throw new Error('delete-world-cloud-failed');
    }
    customWorlds = customWorlds.filter(world => String(world.id) !== String(worldId));
    clearPendingCustomWorld(worldId, uid);
    writeCustomWorldsToStorage(customWorlds, uid);
    removeCustomWorldWordsFromStorage(worldId, uid);
    hideModal('deleteWorldModal');
    pendingDeleteWorldId = null;
    renderCustomWorldCards();
    if (window.isActiveCustomWorld?.(worldId)) loadWorldsView();
    if (skippedDuplicates.length) showSkippedDuplicateWordsNotice(skippedDuplicates, 'personal');
    else showToast(action === 'move' ? 'تم نقل كل الكلمات وحذف العالم' : 'تم حذف العالم', 'success');
  } catch (err) {
    if (!current()) return;
    if (window.LootLinguaCloudBackoff?.classify(err).temporary) {
      try { if (defer()) return; } catch (storageError) { console.warn('deleteCustomWorld local:', storageError?.code); }
    }
    console.warn('deleteCustomWorld:', err);
    showToast('ما قدرنا نحذف العالم سحابياً الآن. لم يتم حذف بياناته.', 'danger', 5200);
  }
};

// ── Treasure Full-Page View ──
window.loadTreasureView = function() {
  window.saveActiveAddFormDraft?.();
  cleanupQuizSessionIfActive();
  if (window.LootLinguaGuidedFirstJourney?.shouldAllowSurface?.('treasure') === false) return;
  if (!isFeatureUnlocked('treasure')) {
    openUnlockExplainModal('treasure');
    refreshFeatureUnlockUI();
    return;
  }
  animateTreasureRoute('next');
  beginViewSwitch();
  saveCurrentViewScroll();
  closeSidebarIfOpen();
  unloadListForView('treasure');
  unloadPersonalListForTreasure();
  currentView = 'treasure';

  setActiveNavLink(null);

  hideAllViewElements();
  setViewBackBar(false);
  setTreasureMode(true);
  setTreasureEntryVisible(true);
  setTreasureDockActive('treasure');

  const view = document.getElementById('treasureView');
  if (view) view.style.display = 'block';
  const trace = window.LootLinguaOperations?.startTrace('treasure-open');
  const operationUi = window.LootLinguaOperations?.beginStatus({
    scope: 'treasure-open',
    host: view,
    loadingMessage: 'جارٍ تجهيز الكنز...',
    longWaitMessage: 'يستغرق تجهيز الكنز وقتًا أطول من المعتاد...',
  });
  trace?.stage('shell-visible');
  (window.LootLinguaOperations?.nextPaint?.() || Promise.resolve()).then(() => {
    if (currentView !== 'treasure') {
      operationUi?.clear();
      trace?.warn('route-changed-before-render').end({ cancelled: true });
      return;
    }
    renderTreasureRoom();
    trace?.count('rerenderCount').stage('treasure-rendered').end({
      firestoreReads: 0,
      activeCountdownListeners: window.__lootCountdownTimer ? 1 : 0,
    });
    operationUi?.complete('الكنز جاهز.');
    setTimeout(() => operationUi?.clear(), 180);
  }).catch((error) => {
    operationUi?.fail('تعذر تجهيز الكنز.', () => window.loadTreasureView());
    trace?.warn(error?.message || error).end({ failed: true });
  });

  document.querySelector('.page-header h1').innerHTML = '<i class="fa-solid fa-gem" aria-hidden="true"></i> صفحة الكنز';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  refreshFeatureUnlockUI();
  setAppViewRoute('treasure');
};

// ── Starred Words View ──
window.loadStarredView = async function() {
  window.saveActiveAddFormDraft?.();
  cleanupQuizSessionIfActive();
  if (window.LootLinguaGuidedFirstJourney?.shouldAllowSurface?.('starred') === false) return;
  if (!isFeatureUnlocked('starred')) {
    openUnlockExplainModal('starred');
    refreshFeatureUnlockUI();
    return;
  }
  const uid = window.auth?.currentUser?.uid;
  const navigation = window.__dictionaryNavigationGeneration;
  let learned;
  if (uid && window.loadStarredPersonalWords) {
    try { learned = await window.loadStarredPersonalWords(); }
    catch (_) { showToast('تعذّر تحميل الكلمات المميزة من حسابك.', 'warning', 4500); return; }
    if (uid !== window.auth?.currentUser?.uid || navigation !== window.__dictionaryNavigationGeneration) return;
  }
  if (currentView === 'personal' || currentView === 'worlds') animateWorldsRoute('next');
  beginViewSwitch();
  saveCurrentViewScroll();
  closeSidebarIfOpen();
  if (window.stopCustomWorldWordsCloudListener) window.stopCustomWorldWordsCloudListener();
  activeCustomWorldId = null;
  let base = learned || readWordsFromStorage('normal', uid);
  window.__lootlinguaStarredViewSource = { owner: uid, words: new Map(base.filter(word => word.starred).map(word => [String(word.id), word])) };
  base = window.LootLinguaDictionarySync?.project(base, uid, '') || base;
  window.words = applyStoredWordOrder(base);
  currentView = 'starred';
  viewBackTarget = 'worlds';

  setActiveNavLink('starred');

  setTreasureMode(false);

  hideAllViewElements();
  setViewBackBar(true, 'رجوع لعوالم الأساطير');
  setTreasureEntryVisible(true);
  setTreasureDockActive('starred');
  document.getElementById('starredSearchBar').style.display = 'block';
  document.getElementById('starredSearchInput').value = '';
  document.getElementById('bulkDeleteBar').style.display = '';
  document.getElementById('list').style.display = '';

  document.querySelector('.page-header h1').innerHTML = '<i class="fas fa-star" aria-hidden="true"></i> الكلمات الصعبة';

  renderStarredWords();
  restoreViewScroll('starred');
  refreshFeatureUnlockUI();
  setAppViewRoute('starred');
};

function renderStarredWords() {
  const query = (document.getElementById('starredSearchInput')?.value || '').toLowerCase().trim();
  let starred = window.words.filter(w =>
    w.starred && window.LootLinguaWordLifecycle?.isVisibleInDictionaryList(w) !== false
  );

  if (query) {
    starred = starred.filter(w =>
      w.word.toLowerCase().includes(query) ||
      (w.meaning || '').toLowerCase().includes(query)
    );
    starred.sort((a, b) => {
      const aStarts = a.word.toLowerCase().startsWith(query);
      const bStarts = b.word.toLowerCase().startsWith(query);
      if (aStarts && !bStarts) return -1;
      if (!aStarts && bStarts) return 1;
      return a.word.localeCompare(b.word);
    });
  }

  const listEl = document.getElementById('list');
  if (!listEl) return;

  if (starred.length === 0) {
    listEl.innerHTML = `
      <li style="list-style:none;text-align:center;padding:40px 20px;color:var(--text-gray);">
        <div style="font-size:32px;margin-bottom:10px;"><i class="fas fa-star" aria-hidden="true"></i></div>
        ${query ? 'ما في نتائج للبحث' : 'ما عندك كلمات صعبة بعد!'}
      </li>`;
    return;
  }

  listEl.innerHTML = starred.map(w => {
    const ri = window.words.findIndex(x => x.id === w.id);
    const safeId = w.id.replace(/'/g, "\\'");
    const dispWord   = query ? highlightText(w.word, query) : escapeHtml(w.word);
    const dispMeaning = query ? highlightText(w.meaning, query) : escapeHtml(w.meaning);
    const cls = ['word-card',
      isBulkDeleteMode && bulkSelectedWordIds.has(String(w.id)) ? 'bulk-selected' : '',
      w.expanded ? 'show-example' : ''
    ].filter(Boolean).join(' ');
    return `
      <li class="${cls}" data-action="toggle-expand" data-index="${ri}" data-id="${safeId}">
        <div class="word-body" style="flex:1;min-width:0;" data-action="toggle-expand" data-index="${ri}">
          <div style="display:flex;align-items:flex-start;gap:8px;margin-bottom:4px;">
            <button class="star-btn active" data-tip="صعبة" data-action="star" data-id="${safeId}">
              <i class="fas fa-star"></i>
            </button>
            <div>
              <div class="word-text">
                ${dispWord}
                <span class="cat-tag tag-${safeClassToken(w.category)}">${escapeHtml(w.category)}</span>
                ${renderMasteryIndicator(w)}
              </div>
              <div class="meaning-text">${dispMeaning}</div>
            </div>
          </div>
          ${w.example ? `<div class="example-box"><b>Ex:</b> ${highlightText(w.example, query)}</div>` : ''}
        </div>
        <div class="actions">
          <button class="icon-circle sound-btn" data-tip="نطق" data-action="sound" data-id="${safeId}"><i class="fas fa-volume-up"></i></button>
          <button class="icon-circle edit-btn"  data-tip="تعديل" data-action="edit" data-id="${safeId}"><i class="fas fa-edit"></i></button>
          <button class="icon-circle del-btn"   data-tip="حذف" data-action="delete" data-id="${safeId}"><i class="fas fa-trash-alt"></i></button>
        </div>
      </li>`;
  }).join('');
}

// ── Quiz Full-Page View ──
window.loadQuizView = function(options = {}) {
  window.ensureCustomWorldsFromCloud?.();
  window.saveActiveAddFormDraft?.();
  if (window.LootLinguaGuidedFirstJourney?.shouldAllowSurface?.('quiz', options) === false) return false;
  if (!isFeatureUnlocked('quiz')) {
    openUnlockExplainModal('quiz');
    refreshFeatureUnlockUI();
    return false;
  }
  beginViewSwitch();
  saveCurrentViewScroll();
  closeSidebarIfOpen();
  unloadListForView('quiz');
  currentView = 'quiz';

  setActiveNavLink('quiz');

  // Remove game background
  setTreasureMode(false);

  // Hide personal controls, show only quiz view
  hideAllViewElements();
  setViewBackBar(false);
  setTreasureEntryVisible(true);
  setTreasureDockActive('quiz');
  document.getElementById('quizView').style.display = 'block';
  showQuizModes({ guideOrigin: options.guided ? 'journey' : 'general' });
  if (options?.skipResume !== true) {
    const owner = window.auth?.currentUser?.uid;
    const generation = window.__dictionaryNavigationGeneration;
    const isCurrent = () => currentView === 'quiz' && owner === window.auth?.currentUser?.uid &&
      generation === window.__dictionaryNavigationGeneration;
    loadStoredActiveQuizSession().then(async (session) => {
      if (!isCurrent()) return;
      if (!isResumableQuizSession(session)) {
        if (session) clearActiveQuizSessionStorage();
        return;
      }
      if (!await canOpenGateQuiz(session, true) || !isCurrent()) return;
      window.__pendingQuizResumeSession = session;
      showQuizResumePrompt();
    });
  } else {
    hideQuizResumePrompt();
  }

  document.querySelector('.page-header h1').innerHTML = '<i class="fas fa-gamepad" aria-hidden="true"></i> الاختبار';

  // Update available words count
  refreshQuizAvailableCount();

  restoreViewScroll('quiz');
  refreshFeatureUnlockUI();
  setAppViewRoute('quiz');
  return true;
};

window.loadPersonalDictionary = function(options = {}) {
  if (window.LootLinguaGuidedFirstJourney?.shouldAllowSurface?.('personal', options) === false) return false;
  if (currentView === 'admin' && typeof window.canLeaveAdminView === 'function' &&
      window.canLeaveAdminView('personal') === false) return false;
  window.saveActiveAddFormDraft?.();
  cleanupQuizSessionIfActive();
  if (isBulkDeleteMode) window.exitBulkDeleteMode();
  const returningFromTreasure = currentView === 'treasure';
  const returningFromWorlds = WORLDS_VIEWS.has(currentView) || currentView === 'quiz';
  if (returningFromTreasure) animateTreasureRoute('back');
  else if (returningFromWorlds) animateWorldsRoute('back');
  beginViewSwitch();
  saveCurrentViewScroll();
  if (window.stopCustomWorldWordsCloudListener) window.stopCustomWorldWordsCloudListener();
  activeCustomWorldId = null;
  closeSidebarIfOpen();
  currentView = 'personal';
  loadDictionarySortPrefs();
  window.words = applyStoredWordOrder(readWordsFromStorage('normal', window.auth?.currentUser?.uid));
  if (dictionarySortMode !== 'auto') {
    window.words = sortDictionaryWords(window.words);
  }
  // لو كان فلتر الصعبة مفعّل — يرجع للكل
  if (currentFilter !== 'all') {
    currentFilter = 'all';
  }

  // إزالة خلفية اللعبة
  document.body.classList.remove('admin-mode');
  setTreasureMode(false);

  // إظهار كل عناصر القاموس الشخصي
  document.getElementById('personalControls').style.display = 'block';
  document.querySelector('.search-bar-row').style.display   = '';
  document.getElementById('bulkDeleteBar').style.display    = '';
  document.querySelector('.backup-zone').style.display      = '';
  document.getElementById('list').style.display             = '';
  restoreActiveAddFormDraft();

  // إخفاء search bar الألعاب والكلمات الصعبة والكويز
  document.getElementById('starredSearchBar').style.display = 'none';
  document.getElementById('quizView').style.display         = 'none';
  const treasureView = document.getElementById('treasureView');
  if (treasureView) treasureView.style.display = 'none';
  const worldsView = document.getElementById('worldsView');
  if (worldsView) worldsView.style.display = 'none';
  const adminView = document.getElementById('adminView');
  if (adminView) {
    adminView.hidden = true;
    adminView.style.display = 'none';
  }
  setTreasureEntryVisible(true);
  setTreasureDockActive('personal');

  document.querySelector('.page-header h1').innerHTML = '<i class="fa-solid fa-sword" aria-hidden="true"></i> قاموسك الشخصي';
  setActiveNavLink('personal');
  setViewBackBar(false);
  clearInterval(window.__lootCountdownTimer);
  render();
  updateDailyQuestsBadge();
  restoreViewScroll('personal');
  refreshFeatureUnlockUI();
  setAppViewRoute('personal');
  return true;
};

// Render (القاموس الشخصي)
// ═══════════════════════════════════════════════════════
