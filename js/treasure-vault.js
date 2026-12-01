import { applyProfileIntent, TREASURE_CAPACITY, TREASURE_TYPES, treasureChests, treasureSlots } from './profile-sync-policy.mjs?v=runner-chests-1';

const root = window;
const guestKey = 'lootlingua:guest-treasure:v1';
const owner = () => root.auth?.currentUser?.uid || 'guest';
const generation = () => Number(root.__lootlinguaAuthGeneration) || 0;
const byId = id => document.getElementById(id);
let pending = false;
let clock;
let lastDraw = '';

function readGuest() {
  const record = JSON.parse(localStorage.getItem(guestKey) || '{}');
  return record && typeof record === 'object' ? record : {};
}

async function finishGuestReward(vault) {
  if (!vault.pendingReward) return vault;
  const session = generation();
  const { userXP, streakFreezes, coins, eventId } = vault.pendingReward;
  if (coins) {
    const result = await root.LootLinguaGateRunner?.RunnerCoinWallet.credit(coins,eventId);
    if (!result?.saved) throw Error('Guest coin reward could not be saved');
  }
  if (owner() !== 'guest' || generation() !== session) throw Error('Guest reward owner changed');
  root.applyCanonicalLootlinguaProfile({
    userXP: Math.max(userXP,root.getLootlinguaProfilePayload().userXP || 0), streakFreezes: Math.max(streakFreezes, getStreakFreezeCount()),
  });
  delete vault.pendingReward;
  localStorage.setItem(guestKey, JSON.stringify(vault));
  return vault;
}

function profile() {
  if (owner() === 'guest') {
    try { return readGuest(); } catch { return {}; }
  }
  const snapshot = root.__lootlinguaProfileSnapshot;
  // The existing owner-scoped confirmed preview remains useful while quota or
  // connectivity blocks a read. Admissions reserve locally; opening still needs
  // the existing receipted cloud transaction and never pays from this preview.
  const data = snapshot?.uid === owner() ? snapshot.data || (!snapshot.readFailed ? {} : null) : null;
  return data && (root.projectPendingTreasure?.(data) || data);
}

function describe(chest) {
  const type = TREASURE_TYPES[chest.runnerKind || chest.kind];
  return `صندوق ${type.label}${type.minCoins ? ` · ${type.minCoins}–${type.maxCoins} عملة جري` : ''} · ${type.minXP}–${type.maxXP} XP · فرصة تجميد السلسلة ${type.freezeChance * 100}٪`;
}

async function commit(command) {
  const uid = owner(), session = generation();
  const isCurrent = () => owner() === uid && generation() === session;
  try {
    if (uid !== 'guest') {
      const admission = ['treasure-runner','treasure-training','treasure-achievement','treasure-recover'].includes(command.type);
      const work = () => {
        if (!isCurrent()) return { reason:'owner-changed' };
        if (admission && (!profile() || treasureChests(profile()).length >= TREASURE_CAPACITY)) return { reason:'treasure-full' };
        return root.commitProfileIntent?.(command);
      };
      const result = admission && navigator.locks ? await navigator.locks.request('lootlingua:treasure-admission:'+uid,work) : await work();
      if (result?.reason === 'treasure-full') return result;
      return isCurrent() && (result?.saved || result?.deferred) ? result : { reason: isCurrent() ? 'save-failed' : 'owner-changed' };
    }
    const work = async () => {
      if (!isCurrent()) return { reason: 'owner-changed' };
      const guest = await finishGuestReward(readGuest());
      if (!isCurrent()) return { reason: 'owner-changed' };
      if (command.type === 'treasure-open') root.checkAndUpdateStreak?.();
      const current = root.getLootlinguaProfilePayload();
      const next = applyProfileIntent({
        ...guest, motivationRewards: root.LootLinguaMotivation?.getGuestState?.(),
        userXP: current.userXP, streakFreezes: current.streakFreezes,
      }, command);
      if (next.reason) return { reason: next.reason };
      const { reward } = next.effects;
      const { extraChests, extraChestState } = next.profile;
      const vault = { extraChests, extraChestState };
      if (reward) vault.pendingReward = { userXP: next.profile.userXP, streakFreezes: next.profile.streakFreezes,
        coins: reward.coins || 0, eventId: 'treasure:' + command.chestId };
      localStorage.setItem(guestKey, JSON.stringify(vault));
      markGuestDataDirty();
      await finishGuestReward(vault);
      return { applied: true, reward };
    };
    return navigator.locks ? await navigator.locks.request(guestKey, work) : work();
  } catch (error) {
    console.warn('[Treasure] Could not confirm chest action.', error?.message || error);
    return { reason: 'save-failed' };
  } finally {
    if (isCurrent()) {
      refresh();
      root.dispatchEvent(new Event('lootlingua:treasure-changed'));
    }
  }
}

function awardRolls() {
  return { xpRoll: Math.random(), freezeRoll: Math.random() };
}

async function training(game, runId, score) {
  if (!runId || score < (game === 'runner' ? 3 : 1)) return '';
  if (treasureChests(profile()).length >= TREASURE_CAPACITY) return fullMessage();
  const day = todayStr();
  const result = await commit({ type: 'treasure-training', day, eventId: `${day}:${game}:${runId}`, game, score, ...awardRolls() });
  if (result.applied) {
    try { root.LootLinguaNotificationStore?.upsert?.({
      ownerId: owner(), kind: 'legacy', notificationType: 'achievement.treasure',
      occurrenceKey: 'training-chest:' + day, title: 'صندوق تدريب جديد في خزنتك',
      message: 'كسبته من اللعب والتعلّم. يجهز بعد 20 دقيقة، وستجده في الكنز.',
      priority: 80, visualType: 'success', status: 'active', createdAt: Date.now(),
      cta: { id: 'open-motivation-rewards', label: 'افتح الكنز' },
    }); } catch (error) { console.warn('[Treasure] Notice unavailable; the chest is already saved.', error?.message); }
    return 'كسبت صندوق تدريب. يجهز بعد 20 دقيقة.';
  }
  if (result.reason === 'treasure-full') return fullMessage();
  if (result.reason === 'training-already-earned') return 'استلمت صندوق التدريب لهذا اليوم.';
  if (result.reason === 'save-failed') return 'تعذّر تأكيد صندوق التدريب الآن. راجع الخزنة بعد المزامنة.';
  return '';
}
function fullMessage() {
  const ready = treasureChests(profile()).some(chest => !chest.pending && chest.readyAt <= Date.now());
  return ready ? 'خزنة الصناديق ممتلئة! لديك صناديق جاهزة للفتح. افتحها في الكنز لتوفير مساحة للمكافآت القادمة.'
    : 'خزنة الصناديق ممتلئة. انتظر حتى يجهز أحد الصناديق ثم افتحه في الكنز لتوفير مساحة.';
}
function runnerAvailability() {
  const data = profile(), finds = data?.extraChestState?.runnerFinds;
  return { available: !!data && treasureChests(data).length < TREASURE_CAPACITY && !(finds?.day === todayStr() && finds.events?.length >= 2),
    full: !!data && treasureChests(data).length >= TREASURE_CAPACITY };
}
async function collectRunner(runId,event) {
  if (!runnerAvailability().available) return { applied:false, reason:runnerAvailability().full?'treasure-full':'runner-chest-daily-limit', text:runnerAvailability().full ? fullMessage() : '' };
  const result = await commit({type:'treasure-runner',day:todayStr(),runId,pickupIndex:event.pickupIndex,kind:event.kind,
    distance:event.distance,eventId:`runner:${runId}:${event.pickupIndex}`,...awardRolls()});
  return {...result,text:result.applied ? `جمعت صندوقًا ${TREASURE_TYPES[event.kind].label}! ستجده في الكنز.`
    : result.deferred ? 'الصندوق محفوظ محليًا بانتظار تأكيد المزامنة. ستجده في الكنز.'
    : result.reason === 'treasure-full' ? fullMessage() : result.reason === 'save-failed' ? 'تعذّر حفظ الصندوق. لم تُحتسب مكافأة.' : ''};
}

function achievement(award) {
  return { type: 'treasure-achievement', awardId: award.id, eventId: root.crypto.randomUUID(), ...awardRolls() };
}

function pendingAchievements() {
  const data = profile();
  const state = data?.extraChestState || {};
  const awards = owner() === 'guest' ? root.LootLinguaMotivation?.getState?.()?.rewards : data?.motivationRewards?.rewards;
  return Object.values(awards || {})
    .filter(award => ['mastery', 'station'].includes(award.kind) && !Object.hasOwn(state.achievements || {}, award.id));
}

async function offerAchievements(awards) {
  const uid = owner(), session = generation();
  for (const award of awards) {
    if (uid !== owner() || session !== generation() || treasureChests(profile()).length >= TREASURE_CAPACITY) break;
    const result = await commit(achievement(award));
    if (result.reason === 'treasure-full' || result.reason === 'save-failed') break;
  }
}

function actionButton(label, callback) {
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = label;
  button.addEventListener('click', callback);
  return button;
}

async function runAction(command) {
  if (pending) return;
  pending = true;
  const uid = owner(), session = generation();
  const panel = byId('treasureVault');
  panel?.setAttribute('aria-busy', 'true');
  try {
    const result = await commit(command);
    if (uid !== owner() || session !== generation()) return;
    if (result.reward && result.applied) {
      const { xp, freezes, coins } = result.reward;
      root.showToast?.(`فتحت الصندوق وحصلت على ${coins ? coins + ' عملة جري · ' : ''}${xp} XP${freezes ? ' وتجميد سلسلة' : ''}.`, 'success', { persist: false });
      root.launchConfetti?.();
      if (typeof renderLootSummary === 'function') renderLootSummary();
    } else if (result.reason === 'treasure-full') {
      root.showToast?.('الخزنة ممتلئة. افتح صندوقًا لتستلم مكافأتك.', 'info', { persist: false });
    } else if (result.reason === 'extra-chest-waiting') {
      root.showToast?.('هذا الصندوق لسه بانتظار موعده.', 'info', { persist: false });
    } else if (result.reason === 'save-failed') {
      root.showToast?.('تعذّر تأكيد العملية الآن. راجع الخزنة بعد المزامنة.', 'warning', { persist: false });
    }
    return result;
  } finally {
    pending = false;
    panel?.removeAttribute('aria-busy');
    refresh();
    if (uid === owner() && session === generation() && panel?.isConnected &&
        document.activeElement === document.body && !panel.closest('[inert]')) {
      byId('treasureVaultHeading')?.focus({ preventScroll: true });
    }
  }
}

let reveal = null;
function chestArt() {
  const art = document.createElement('span'); art.className = 'treasure-vault-icon'; art.setAttribute('aria-hidden', 'true');
  for (const part of ['lid', 'lock']) {
    const layer = document.createElement('span'); layer.className = 'vault-chest-' + part; art.append(layer);
  }
  return art;
}
function revealChest(chest, source) {
  if (reveal || pending) return;
  const uid = owner(), session = generation();
  const shell = document.createElement('section');
  shell.className = 'chest-reveal'; shell.setAttribute('role', 'dialog'); shell.setAttribute('aria-modal', 'true');
  shell.setAttribute('aria-labelledby', 'chestRevealTitle');
  shell.innerHTML = '<div class="chest-reveal-card" tabindex="-1"><h2 id="chestRevealTitle"></h2><p>اضغط مطولًا على الصندوق لتكشف مكافأتك.</p><button type="button" class="chest-reveal-open" aria-label="اضغط مطولًا لفتح الصندوق"></button><div class="chest-reveal-result" role="status"></div><button type="button" class="entry-secondary chest-reveal-close">لاحقًا</button></div>';
  const kind = chest.runnerKind || chest.kind;
  shell.dataset.kind = kind;
  if (TREASURE_TYPES[kind].tone) shell.style.setProperty('--chest-tone',TREASURE_TYPES[kind].tone);
  if (source) shell.style.setProperty('--chest-tone', getComputedStyle(source).getPropertyValue('--chest-tone'));
  shell.querySelector('h2').textContent = 'صندوق ' + TREASURE_TYPES[kind].label;
  const card = shell.firstElementChild, trigger = shell.querySelector('.chest-reveal-open'), message = shell.querySelector('.chest-reveal-result');
  const art = chestArt(); trigger.append(art);
  let frame = 0, started = 0, opening = false;
  const reset = () => { cancelAnimationFrame(frame); frame = 0; started = 0; trigger.style.setProperty('--hold', 0); trigger.classList.remove('is-holding'); };
  shell.cancelHold = reset;
  const close = () => {
    if (opening || reveal !== shell) return;
    reset(); root.LootLinguaModalFocus?.close(shell); root.unlockBackgroundScroll?.('extra-chest'); shell.remove(); reveal = null;
  };
  const open = async () => {
    if (opening || trigger.disabled || uid !== owner() || session !== generation()) return;
    trigger.classList.remove('is-holding');
    opening = true; trigger.disabled = true; card.classList.add('is-opening'); message.textContent = 'جارٍ تأكيد المكافأة…';
    try {
      const result = await runAction({ type: 'treasure-open', chestId: chest.id, eventId: (chest.runnerKind ? 'open:runner-v2:' : 'open:') + chest.id });
      if (uid !== owner() || session !== generation()) return;
      if (result?.reward && result.applied) {
        message.textContent = (result.reward.coins ? '+' + result.reward.coins + ' عملة جري · ' : '') + '+' + result.reward.xp + ' XP' + (result.reward.freezes ? ' · تجميد سلسلة' : '');
        card.querySelector('p').textContent = 'مكافأتك محفوظة. تستحق هذا الإنجاز!';
        shell.querySelector('.chest-reveal-close').textContent = 'متابعة المغامرة';
        card.classList.add('is-revealed');
      } else {
        message.textContent = result?.deferred ? 'الصندوق محفوظ. سنؤكد مكافأته عند عودة المزامنة.' : 'تعذّر تأكيد الفتح. يمكنك العودة إلى خزنتك وإعادة المحاولة.';
        trigger.disabled = Boolean(result?.deferred);
        card.classList.remove('is-opening');
      }
    } finally { opening = false; }
  };
  const tick = now => {
    if (!started) started = now;
    trigger.classList.add('is-holding');
    const amount = Math.min(1, (now - started) / 850);
    trigger.style.setProperty('--hold', amount);
    if (amount === 1) { frame = 0; void open(); } else frame = requestAnimationFrame(tick);
  };
  trigger.addEventListener('pointerdown', event => { if (event.button !== 0 || opening || frame || trigger.disabled) return; trigger.setPointerCapture(event.pointerId); frame = requestAnimationFrame(tick); });
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) trigger.addEventListener(name, reset);
  trigger.addEventListener('keydown', event => { if (['Enter', ' '].includes(event.key) && !event.repeat) { event.preventDefault(); if (!frame && !opening && !trigger.disabled) frame = requestAnimationFrame(tick); } });
  trigger.addEventListener('keyup', reset);
  trigger.addEventListener('blur', reset);
  shell.querySelector('.chest-reveal-close').addEventListener('click', close);
  document.body.append(shell); reveal = shell;
  root.lockBackgroundScroll?.('extra-chest'); root.LootLinguaModalFocus?.open(shell, { dialog: card, onEscape: close });
  trigger.focus();
  if (source && !root.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    const from = source.querySelector('.treasure-vault-icon').getBoundingClientRect(), to = art.getBoundingClientRect();
    art.animate([{ transform: `translate(${from.x + from.width / 2 - to.x - to.width / 2}px, ${from.y + from.height / 2 - to.y - to.height / 2}px) scale(${from.width / to.width}, ${from.height / to.height})` },
      { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.2,.8,.2,1)' });
  }
}

function draw() {
  const grid = byId('treasureSlots');
  if (!grid) return;
  const data = profile();
  const slots = treasureSlots(data);
  const chests = slots.filter(Boolean);
  const awards = data ? pendingAchievements() : [];
  const transfers = data?.extraChestState?.transferred || [];
  const now = Date.now(), full = chests.length >= TREASURE_CAPACITY;
  const signature = JSON.stringify([owner(), !!data, slots.map(chest => chest && [chest.id,chest.kind,chest.runnerKind,chest.pending,chest.readyAt,chest.readyAt <= now]), awards.map(award => award.id), transfers.map(chest => chest.id)]);
  if (lastDraw !== signature) {
    lastDraw = signature;
    byId('treasureVaultCapacity').textContent = `${chests.length}/${TREASURE_CAPACITY}`;
    grid.replaceChildren();
    for (let index = 0; index < TREASURE_CAPACITY; index++) {
      const chest = slots[index];
      const slot = document.createElement(chest ? 'button' : 'span');
      slot.className = 'treasure-vault-slot';
      const icon = chestArt();
      slot.append(icon);
      if (chest) {
        slot.type = 'button';
        const kind = chest.runnerKind || chest.kind;
        slot.dataset.kind = kind;
        if (TREASURE_TYPES[kind].tone) slot.style.setProperty('--chest-tone',TREASURE_TYPES[kind].tone);
        slot.dataset.chestId = chest.id;
        const ready = !chest.pending && chest.readyAt <= now;
        slot.classList.toggle('is-ready', ready);
        slot.setAttribute('aria-label', `${describe(chest)} · ${chest.pending ? 'بانتظار تأكيد المزامنة' : ready ? 'جاهز للفتح' : 'بانتظار موعد الفتح'}`);
        const name = document.createElement('strong'), time = document.createElement('small');
        name.textContent = TREASURE_TYPES[kind].label;
        time.dataset.chestTime = '';
        slot.append(name, time);
        slot.addEventListener('click', () => {
          if (chest.pending) root.showToast?.('الصندوق محفوظ محليًا. انتظر تأكيد المزامنة قبل فتحه.', 'info', { persist:false });
          else if (chest.readyAt <= Date.now()) revealChest(chest, slot);
          else root.showToast?.(`${describe(chest)}. يفتح بعد ${formatLootTime(chest.readyAt - Date.now())}.`, 'info', { persist: false });
        });
      } else slot.setAttribute('aria-label', 'خانة فارغة');
      grid.append(slot);
    }
    const deferred = byId('treasureVaultDeferred');
    deferred.replaceChildren();
    if (!data) deferred.textContent = 'جارٍ تحميل خزنة حسابك…';
    else if (awards.length || transfers.length) {
      const total = awards.length + transfers.length;
      const text = document.createElement('p');
      text.textContent = full ? `الخزنة ممتلئة. لديك ${total} مكافآت محفوظة بانتظار خانة.` : `مكافآت بانتظار الاستلام · ${total}`;
      deferred.append(text);
      if (!full) {
        const transfer = transfers[0], award = awards[0];
        const label = transfer ? `استلم صندوق ${TREASURE_TYPES[transfer.kind]?.label || 'الضيف'}` : `استلم صندوق ${TREASURE_TYPES[award.kind].label} · ${award.title}`;
        deferred.append(actionButton(label, () => void runAction(transfer
          ? { type: 'treasure-recover', chestId: transfer.id, eventId: root.crypto.randomUUID() } : achievement(award))));
      }
    }
  }
  slots.forEach((chest, index) => {
    if (!chest) return;
    const time = grid.children[index]?.querySelector('[data-chest-time]');
    if (!time) return;
    const text = chest.pending ? 'بانتظار المزامنة' : chest.readyAt <= now ? 'افتح' : formatLootTime(chest.readyAt - now);
    if (time.textContent !== text) time.textContent = text;
  });
}

function facts(now = Date.now()) {
  const data = profile();
  if (!data) return { complete: false };
  const chests = treasureChests(data);
  const ready = chests.filter(chest => !chest.pending && chest.readyAt <= now);
  return {
    complete: true,
    count: ready.length,
    readyAt: ready.length ? Math.min(...ready.map(chest => chest.readyAt)) : 0,
    readyKey: ready.map(chest => chest.id).sort().join('|'),
    nextAt: chests.filter(chest => chest.readyAt > now).reduce((next, chest) => Math.min(next || chest.readyAt, chest.readyAt), 0),
  };
}

function refresh() {
  clearInterval(clock);
  const view = byId('treasureView');
  if (view && view.style.display !== 'none') {
    draw();
    clock = setInterval(() => {
      if (view.style.display === 'none') { clearInterval(clock); return; }
      draw();
    }, 1000);
  }
  root.LootLinguaNotificationRuntime?.requestEvaluation?.('treasure-vault');
}

root.LootLinguaTreasure = Object.freeze({
  refresh, facts, training, offerAchievements, runnerAvailability, collectRunner, fullMessage,
  hasPendingAchievement: id => pendingAchievements().some(award => award.id === id),
  canClaimAchievement: () => !!profile() && treasureChests(profile()).length < TREASURE_CAPACITY,
  claimAchievement: award => runAction(achievement(award)),
  guestProfile() {
    try {
      const { extraChests, extraChestState } = readGuest();
      return extraChestState || extraChests?.length ? { extraChests: extraChests || [], extraChestState: extraChestState || {} } : null;
    } catch { return null; }
  },
});
for (const name of ['lootlingua:auth-state', 'lootlingua:profile-loaded', 'lootlingua:surface-ready']) {
  root.addEventListener(name, refresh);
}
root.addEventListener('lootlingua:auth-state', () => {
  if (!reveal) return;
  reveal.cancelHold?.();
  root.LootLinguaModalFocus?.close(reveal); root.unlockBackgroundScroll?.('extra-chest'); reveal.remove(); reveal = null;
});
root.addEventListener('storage', event => {
  if (event.key === guestKey && owner() === 'guest' || event.key?.startsWith('lootlingua:profile-outbox:treasure-')) {
    refresh(); root.dispatchEvent(new Event('lootlingua:treasure-changed'));
  }
});
function recoverGuestReward() {
  if (owner() !== 'guest') return;
  const work = () => owner() === 'guest' ? finishGuestReward(readGuest()) : null;
  void (navigator.locks ? navigator.locks.request(guestKey, work) : work()).catch(error => console.warn('[Treasure] Guest reward will be retried.', error?.message));
}
root.addEventListener('lootlingua:auth-state', recoverGuestReward);
root.addEventListener('lootlingua:runner-chest-full', event => {
  if(event.detail?.uid===owner()&&!root.__lootlinguaRunnerInputActive)root.showToast?.(fullMessage(),'info',{persist:false});
});
recoverGuestReward();
refresh();
