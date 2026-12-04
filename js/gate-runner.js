/* Gate Runner: cosmetic only; it never changes SRS, XP, Gate Clear, or progress. */
(function () {
  'use strict';
  const MAX_HEARTS = 3, COIN_KEY = 'lootlingua.runner.coins.v1', BEST_DISTANCE_KEY = 'lootlingua.runner.best-distance.v1';
  const GUEST_SHOP_KEY = 'lootlingua.runner.shop.v1:guest';
  const accountProgressKey = (uid, field) => `lootlingua.runner.progress.v1:user:${encodeURIComponent(uid)}:${field}`;
  const coinCount = value => Math.max(0, Math.floor(Number(value) || 0));
  let shop, graphicsModule;
  function progressValue(field, guestKey) {
    try {
      const uid = window.auth?.currentUser?.uid;
      return Math.max(0, Number(localStorage.getItem(uid ? accountProgressKey(uid, field) : guestKey)) || 0);
    } catch { return 0; }
  }
  function readShopState(uid = window.auth?.currentUser?.uid) {
    try {
      const key = uid ? accountProgressKey(uid, 'shop') : GUEST_SHOP_KEY;
      return JSON.parse(localStorage.getItem(key)) || null;
    } catch { return null; }
  }
  function walletProfile() {
    return readShopState() || { runnerCoins: progressValue('runnerCoins', COIN_KEY), runnerUnlocks: [] };
  }
  function guestShopProfile() {
    return readShopState('');
  }
  function refreshProgressUI() {
    if (typeof document === 'undefined') return;
    document.querySelectorAll('[data-runner-wallet]').forEach(el => { el.textContent = String(RunnerCoinWallet.balance()); });
    document.querySelectorAll('[data-runner-best]').forEach(el => { el.textContent = String(RunnerBestDistance.value()); });
    activeRun?.refreshShop?.();
  }
  function acceptProfile(profile, uid) {
    if (!uid || window.auth?.currentUser?.uid !== uid) return;
    try {
      localStorage.setItem(accountProgressKey(uid, 'shop'), JSON.stringify({
        runnerCoins: coinCount(profile?.runnerCoins), runnerUnlocks: profile?.runnerUnlocks || [],
      }));
      localStorage.setItem(accountProgressKey(uid, 'runnerBestDistance'), String(Math.max(0, Number(profile?.runnerBestDistance) || 0)));
    } catch {}
    refreshProgressUI();
  }
  function normalizeWords(words) { const seen = new Set(); return (Array.isArray(words) ? words : []).map((x) => ({ word: String(x?.word || x?.term || '').trim(), meaning: String(x?.translation || x?.meaning || x?.ar || x?.definition || '').trim() })).filter((x) => x.word && x.meaning && !seen.has(`${x.word}\u0000${x.meaning}`) && seen.add(`${x.word}\u0000${x.meaning}`)); }
  function saveGuestShop(profile) {
    localStorage.setItem(GUEST_SHOP_KEY, JSON.stringify(profile));
    window.markGuestProfileDataDirty?.(GUEST_SHOP_KEY);
    refreshProgressUI();
  }
  function updateGuestWallet(action) {
    return window.navigator?.locks ? window.navigator.locks.request(GUEST_SHOP_KEY, action) : action();
  }
  const RunnerCoinWallet = Object.freeze({ balance() { return coinCount(walletProfile().runnerCoins); }, credit(amount, eventId) {
    const value = Math.max(0, Math.floor(Number(amount) || 0));
    if (!value) return;
    if (window.auth?.currentUser) {
      const intent = { type: 'wallet-delta', field: 'runnerCoins', amount: value,
        eventId: eventId || window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}` };
      if (typeof window.queueProfileIntent === 'function') {
        try {
          if (window.queueProfileIntent(intent)) return Promise.resolve({ saved: false, deferred: true });
        } catch (_) { return Promise.resolve({ saved: false, applied: false }); }
      }
      if (typeof window.commitProfileIntent !== 'function') return;
      return window.commitProfileIntent(intent).catch(error => {
          console.warn('[Runner] Coin synchronization pending', error?.message || error);
          return { saved: false, applied: false };
        });
    }
    const owner = captureRunnerOwner();
    try {
      return Promise.resolve(updateGuestWallet(() => {
        if (!runnerOwnerCurrent(owner)) return;
        if (!eventId && !guestShopProfile()) {
          localStorage.setItem(COIN_KEY,String(this.balance()+value));
          window.markGuestProfileDataDirty?.(COIN_KEY); refreshProgressUI(); return {saved:true};
        }
        const guest = guestShopProfile() || walletProfile();
        const receipts = guest.coinReceipts || [];
        if (eventId && receipts.includes(eventId)) return { saved: true };
        saveGuestShop({ ...guest, runnerCoins: coinCount(guest.runnerCoins) + value,
          coinReceipts: eventId ? [...receipts,eventId].slice(-64) : receipts });
        return { saved: true };
      })).catch(() => ({ saved: false }));
    } catch { return; }
  } });
  async function purchaseItem(item, owner, eventId) {
    if (!runnerOwnerCurrent(owner)) return { saved: false, reason: 'auth/identity-changed' };
    try {
      if (owner.uid) {
        if (!window.commitProfileIntent) return { saved: false, reason: 'profile/unavailable' };
        return await window.commitProfileIntent({ type: 'runner-purchase', item, eventId });
      }
      return await updateGuestWallet(() => {
        if (!runnerOwnerCurrent(owner)) return { saved: false, reason: 'auth/identity-changed' };
        const result = shop.purchaseRunnerItem(walletProfile(), item);
        if (result.reason) return { saved: true, reason: result.reason };
        saveGuestShop(result.profile);
        return { saved: true, applied: true };
      });
    } catch { return { saved: false, reason: 'profile/sync-failed' }; }
  }
  const RunnerBestDistance = Object.freeze({ value() { return Math.floor(progressValue('runnerBestDistance', BEST_DISTANCE_KEY)); }, save(distance) {
    const next = Math.max(0, Math.floor(Number(distance) || 0));
    if (next <= this.value()) return false;
    try {
      if (window.auth?.currentUser) {
        if (!window.queueProfileIntent?.({ type: 'max', field: 'runnerBestDistance', value: next })) return false;
        const key = accountProgressKey(window.auth.currentUser.uid, 'runnerBestDistance');
        localStorage.setItem(key, String(Math.max(next, Number(localStorage.getItem(key)) || 0)));
      }
      localStorage.setItem(BEST_DISTANCE_KEY, String(next));
      refreshProgressUI();
    } catch { return false; }
    return true;
  } });
  function captureRunnerOwner() { return { uid: window.auth?.currentUser?.uid || '', generation: Number(window.__lootlinguaAuthGeneration) || 0 }; }
  function runnerOwnerCurrent(owner) { return owner.uid === (window.auth?.currentUser?.uid || '') && owner.generation === (Number(window.__lootlinguaAuthGeneration) || 0); }
  const node = (tag, cls, text) => { const el = document.createElement(tag); if (cls) el.className = cls; if (text != null) el.textContent = text; return el; };
  function reviewIsDue(progress, now = window.LootLinguaTestClock?.effectiveNow?.() ?? Date.now()) {
    if (progress?.status && progress.status !== 'learning') return false;
    const due = Array.from(new Set((progress?.runnerReviewDueWordKeys || []).map(String).filter(Boolean)));
    const completed = new Set((progress?.runnerReviewCompletedDueWordKeys || []).map(String));
    const next = progress?.readinessNextAt;
    const nextAt = Number(next?.toMillis?.() ?? (next?.seconds != null ? next.seconds * 1000 + (next.nanoseconds || 0) / 1e6 : next)) || 0;
    const unresolvedDue = Number(progress?.availableForReviewNowCount) > 0 && (!due.length || due.some((key) => !completed.has(key)));
    return unresolvedDue || (nextAt > 0 && nextAt <= now);
  }
  function practiceLocked(context) {
    return Boolean(context?.practiceLocked ? context.practiceLocked() : context?.progress?.status === 'ready' || reviewIsDue(context?.progress));
  }
  function render(context) {
    const card = node('aside', 'gate-runner-card'), copy = node('div', 'gate-runner-card-copy');
    const totals = node('small', 'gate-runner-cosmetic'), wallet = node('span'), best = node('span');
    wallet.dataset.runnerWallet = ''; wallet.textContent = String(RunnerCoinWallet.balance());
    best.dataset.runnerBest = ''; best.textContent = String(RunnerBestDistance.value());
    totals.append('عملاتك: ', wallet, ' · أفضل مسافة: ', best, ' م');
    copy.append(node('strong', '', 'جري البوابات'),
      node('span', '', 'تفادَ العوائق واعبر بوابة المعنى الصحيح. الجري للتدريب وجمع العملات.'),
      totals);
    const play = node('button', 'gate-runner-launch', 'ابدأ الجري'); play.type = 'button';
    const due = practiceLocked(context); play.disabled = due;
    play.addEventListener('click', async () => {
      if (play.disabled) return; play.disabled = true; play.setAttribute('aria-busy', 'true'); play.textContent = 'جارٍ تجهيز الطريق…';
      try { await launch(context); }
      finally { play.disabled = practiceLocked(context); play.removeAttribute('aria-busy'); play.textContent = 'ابدأ الجري'; }
    });
    card.append(copy, play);
    return card;
  }
  async function getWords(context) {
    if (context?.source === 'dictionary') return normalizeWords(context.words);
    const api = window.LootLinguaPublishedContent;
    if (!api?.listAllPublishedGateWords) return [];
    const words = await api.listAllPublishedGateWords(context.worldId, context.rankId, context.gateId);
    return normalizeWords(window.orderRunnerGateWords?.(words) || words);
  }

  let activeRun = null, launchPending = null, resources = null;
  let practiceBreak = { rounds: 0, until: 0 };
  const recentPrompts = new Map();
  function practiceBreakActive(context) {
    return context?.source === 'dictionary' && context.onPractice && practiceBreak.until > Date.now();
  }
  const engine = () => window.LootLinguaRunnerEngine;
  function ensureResources() {
    if (resources) return resources;
    const module = (name, file) => window[name] ? Promise.resolve() : new Promise((resolve, reject) => {
      const script = document.createElement('script'); script.src = file;
      script.onload = () => window[name] ? resolve() : reject(new Error('Runner module unavailable'));
      script.onerror = () => { script.remove(); reject(new Error('Runner module unavailable')); };
      document.head.append(script);
    });
    const css = document.querySelector('link[data-runner-style]');
    const styles = css ? Promise.resolve() : new Promise((resolve, reject) => {
      const link = document.createElement('link'); link.rel = 'stylesheet'; link.href = 'runner.css?v=runner-roofs-3';
      link.dataset.runnerStyle = ''; link.onload = resolve; link.onerror = () => { link.remove(); reject(new Error('Runner styles unavailable')); };
      document.head.append(link);
    });
    resources = Promise.all([
      import('./game-graphics.mjs?v=games-life-2').then(module => { graphicsModule = module; }),
      styles,
      module('LootLinguaRunnerMaps', 'js/runner-maps.js?v=20261114-maps-3'),
      module('LootLinguaRunnerEngine', 'js/runner-engine.js?v=runner-motion-1'),
      module('LootLinguaRunnerCharacters', 'js/runner-characters.js?v=runner-motion-1'),
      module('LootLinguaRunnerRenderer', 'js/runner-renderer.js?v=runner-motion-1'),
      import('./runner-shop.mjs?v=20261114-runner-shop-1').then(module => { shop = module; }),
    ]).catch(error => { resources = null; throw error; });
    return resources;
  }
  function button(label, cls, action) {
    const result = node('button', cls, label); result.type = 'button'; result.addEventListener('click', action); return result;
  }
  async function launch(context) {
    if (activeRun) { activeRun.focus(); return false; }
    if (practiceBreakActive(context)) {
      window.showToast?.('استراحة قصيرة من الجري. جرّب المطابقة لرفع الإتقان، أو ارجع للجري بعد دقيقتين.', 'info');
      context.onPractice();
      return false;
    }
    const owner = captureRunnerOwner();
    if (context?.source !== 'dictionary') {
      if (!context?.worldId || !context.rankId || !context.gateId ||
          !(await window.LootLinguaJourneyCloud?.getGateLessonAccess(context).catch(() => null))?.allowed ||
          !runnerOwnerCurrent(owner)) return false;
    }
    if (launchPending && runnerOwnerCurrent(launchPending.owner)) return false;
    if (practiceLocked(context) || (context?.isCurrent && !context.isCurrent())) return false;
    const operation = { owner }; launchPending = operation;
    let words, three;
    try { [three, , words] = await Promise.all([import('./runner3d/site-view.js?v=runner-roofs-3'), ensureResources(), getWords(context)]); }
    catch (error) { if (runnerOwnerCurrent(owner)) window.showToast?.('تعذّر تحميل اللعبة أو كلمات البوابة. حاول مجددًا.', 'warning'); return false; }
    finally { if (launchPending === operation) launchPending = null; }
    if (!runnerOwnerCurrent(owner) || practiceLocked(context) || activeRun || (context?.isCurrent && !context.isCurrent())) return false;

    const scope = context?.source === 'dictionary' ? context.scope || 'personal' : JSON.stringify([context?.worldId, context?.rankId, context?.gateId]);
    const recent = recentPrompts.get(scope) || [];
    const promptKey = word => String(word).toLowerCase();
    const recentSet = new Set(recent);
    const repeated = words.filter(item => recentSet.has(promptKey(item.word)));
    repeated.sort((a, b) => recent.indexOf(promptKey(a.word)) - recent.indexOf(promptKey(b.word)));
    const orderedWords = [...words.filter(item => !recentSet.has(promptKey(item.word))), ...repeated];
    let state = three.fresh({words:orderedWords, orderedPrompts:true});
    state.running = false;
    let answeredGate = false, correctGates = 0;
    const recoveryKey = 'lootlingua.runner.recovery.v1';
    const hintsKey = 'lootlingua.runner.hints.v1';
    let showObstacleHints = true;
    try { state.autoRecovery = localStorage.getItem(recoveryKey) !== 'off'; } catch {}
    try { showObstacleHints = localStorage.getItem(hintsKey) !== 'off'; } catch {}
    const runId = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
    const returnFocus = document.activeElement;
    const overlay = node('div', 'runner-overlay llr-overlay'), game = node('section', 'llr-game');
    game.setAttribute('role', 'dialog'); game.setAttribute('aria-modal', 'true'); game.setAttribute('aria-label', 'لووت رنر — جري البوابات'); game.tabIndex = -1;
    const header = node('header', 'llr-header'), brand = node('div', 'llr-brand');
    brand.append(node('small', '', 'LOOT RUNNER'), node('strong', '', 'جري البوابات'));
    const audio = three.createCoinAudio();
    const speech = three.createQuestionSpeech();
    const sound = button('', 'llr-icon-button llr-sound', () => { audio.toggle(); syncSound(); });
    function syncSound() { sound.textContent = audio.enabled ? 'المؤثرات: مفعّلة' : 'المؤثرات: متوقفة'; sound.setAttribute('aria-label', audio.enabled ? 'كتم أصوات اللعبة' : 'تشغيل أصوات اللعبة'); sound.setAttribute('aria-pressed', String(audio.enabled)); }
    syncSound();
    const pause = button('Ⅱ', 'llr-icon-button llr-pause-button', () => setPaused(!state.paused));
    pause.setAttribute('aria-label','إيقاف مؤقت');
    const settingsButton = button('⚙', 'llr-icon-button llr-settings-button', () => openSettings());
    settingsButton.setAttribute('aria-label','إعدادات الجري');
    const full=button('⛶','llr-icon-button',()=>{
      if(document.fullscreenElement===game)void document.exitFullscreen().catch(()=>{});
      else void game.requestFullscreen?.().then(()=>ownsFullscreen=true).catch(()=>{});
    });
    full.hidden=!game.requestFullscreen || !document.fullscreenEnabled;
    full.setAttribute('aria-label','ملء الشاشة');
    header.append(brand,settingsButton,pause,full);
    const viewport = node('div', 'llr-viewport'), canvas = node('canvas', 'llr-canvas');
    canvas.setAttribute('aria-hidden', 'true'); viewport.tabIndex = 0;
    viewport.setAttribute('aria-label', 'ثلاثة مسارات. الأسهم يمين ويسار للحركة، أعلى للقفز وأسفل للانزلاق. على الهاتف اسحب في الاتجاه نفسه.');
    const hud = node('div', 'llr-hud');
    // Update character data in place. Replacing HUD nodes wakes page-wide DOM observers.
    const health=document.createTextNode(''),coins=document.createTextNode(''),distance=document.createTextNode('');
    for(const value of [health,coins,distance]){const cell=node('span');cell.append(value);hud.append(cell);}
    const challenge = node('div', 'llr-challenge'), kicker = node('small', '', 'اعبر البوابة التي تحمل المعنى الصحيح'), wordLabel = node('strong');
    challenge.append(kicker, wordLabel); challenge.hidden = true;
    const options = node('div', 'llr-gate-labels'); options.hidden = true;
    const labels = [0, 1, 2].map(lane => { const label = node('div', 'llr-gate-label'); label.dataset.lane = String(lane); options.append(label); return label; });
    const status = node('p', 'llr-status'); status.setAttribute('role', 'status'); status.setAttribute('aria-live', 'polite');
    const mapNotice = node('div', 'llr-map-notice'); mapNotice.setAttribute('role', 'status'); mapNotice.hidden = true;
    const screen = node('div', 'llr-screen');
    const surface = node('div','llr-scene-surface'); surface.append(canvas);
    const magnet = node('div','llr-magnet-meter');
    magnet.id='magnet-meter'; magnet.hidden=true;
    magnet.setAttribute('role','progressbar'); magnet.setAttribute('aria-label','مدة المغناطيس المتبقية');
    magnet.setAttribute('aria-valuemin','0'); magnet.setAttribute('aria-valuemax','7');
    magnet.innerHTML='<canvas id="magnet-icon" width="80" height="80" aria-hidden="true"></canvas><svg viewBox="0 0 48 48" aria-hidden="true"><rect class="track" x="2" y="2" width="44" height="44" rx="11"/><rect id="magnet-time" x="2" y="2" width="44" height="44" rx="11" pathLength="1" stroke-dasharray="1 1"/></svg>';
    const magnetLine=magnet.querySelector('#magnet-time');
    challenge.append(options);
    viewport.append(surface, magnet, hud, challenge, status, mapNotice, screen);
    function input(key){if(three.action(state,key))audio.movement(key==='left'?-1:key==='right'?1:0,key==='left'||key==='right'?'lane':key);}
    const move = lane => { if(lane!==state.lane)input(lane<state.lane?'left':'right'); };
    const hint = node('p', 'llr-hint', 'الهاتف: اسحب في الاتجاه المطلوب · الكمبيوتر: الأسهم أو WASD · ↓ أثناء القفز للنزول السريع');
    game.append(header, viewport, hint); overlay.append(game); document.body.append(overlay);
    document.body.classList.add('runner-input-active','llr-round-active'); window.__lootlinguaRunnerInputActive = true;
    window.dispatchEvent(new CustomEvent('lootlingua:runner-input-active'));
    window.lockBackgroundScroll?.('runner');
    let renderer, accumulator = 0, resizeObserver, raf = 0, previous = 0, destroyed = false, settled = false, gateId = null, feedbackUntil = 0, lastMeters = -1, lastHealth = -1, lastCoins = -1, rect, lastDueCheck = 0, gesture = null;
    let mapNoticeUntil = 0, paintPicker;
    let ownsFullscreen = false, chestNoticeUntil = 0, fullVaultNotified = false, collectingChest = false;
    const chestNotice = node('p','llr-pickup-notice'); chestNotice.setAttribute('role','status'); chestNotice.hidden = true; viewport.append(chestNotice);
    const updateChestAvailability = () => { state.chestsEnabled = !collectingChest && window.LootLinguaTreasure?.runnerAvailability?.().available === true; };
    function notifyChest(text) { if (!text || destroyed) return; chestNotice.textContent = text; chestNotice.hidden = false; chestNoticeUntil = state.elapsed + 5200; }
    const deferredChestFull = event => { if(event.detail?.uid===owner.uid&&!fullVaultNotified){fullVaultNotified=true;notifyChest(window.LootLinguaTreasure.fullMessage());} };
    window.addEventListener('lootlingua:runner-chest-full',deferredChestFull);
    function immersive() {
      if (!window.matchMedia('(max-width: 900px) and (pointer: coarse)').matches || document.fullscreenElement || !game.requestFullscreen) return;
      void game.requestFullscreen({navigationUI:'hide'}).then(()=>{ownsFullscreen=true;if(destroyed&&document.fullscreenElement===game)void document.exitFullscreen().catch(()=>{});}).catch(()=>{});
    }
    const fullscreenChanged = () => { if (ownsFullscreen && !document.fullscreenElement) { ownsFullscreen=false; if(state.running&&!state.paused)setPaused(true); } };
    document.addEventListener('fullscreenchange',fullscreenChanged);
    window.addEventListener('lootlingua:treasure-changed',updateChestAvailability);
    let settingsOpen = false, resumeAfterSettings = false, demoRaf = 0, demoState = null, demoPrevious = 0, demoIndex = 0;
    let demoPlaying = !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const settings = node('section', 'llr-settings'); settings.hidden = true; settings.tabIndex = -1;
    settings.setAttribute('role', 'dialog'); settings.setAttribute('aria-modal', 'true'); settings.setAttribute('aria-label', 'إعدادات الجري');
    const closeSettingsButton = button('العودة إلى اللعبة', 'llr-secondary', closeSettings);
    const recovery = button('', 'llr-secondary llr-recovery', () => {
      state.autoRecovery = !state.autoRecovery;
      try { localStorage.setItem(recoveryKey, state.autoRecovery ? 'on' : 'off'); } catch {}
      syncRecovery();
    });
    function syncRecovery() {
      recovery.textContent = `مساعدة بعد الاصطدام: ${state.autoRecovery ? 'مفعّلة' : 'متوقفة'}`;
      recovery.setAttribute('aria-pressed', String(state.autoRecovery));
      modeDescription.textContent = state.autoRecovery
        ? 'بعد الاصطدام تخسر قلبًا وتتوقف الحركة للحظة، ثم تختار المساعدة حركة تجاوز واحدة آمنة ويعود التحكم إليك. إذا لم تجد مسارًا آمنًا تمر الشخصية مع الوميض.'
        : 'المساعدة متوقفة: بعد الاصطدام تخسر قلبًا وتتوقف الحركة للحظة، ثم تمر الشخصية عبر العائق وهي تومض. لا تغيّر المسار ولا تقفز ولا تنزلق تلقائيًا؛ تبقى الحركة مسؤوليتك.';
      demoIndex = 0;
      if (settingsOpen) resetDemo();
    }
    const modeDescription = node('p', 'llr-recovery-description');
    const demo = node('div', 'llr-recovery-demo');
    const demoTitle = node('strong'), demoStage = node('div','llr-demo-stage');
    const demoDescription = node('p'), demoControls = node('div', 'llr-settings-actions');
    function resetDemo() {
      demoState=three.exampleRound(demoIndex,state.autoRecovery,state.running||state.over?state.mapId:maps[mapIndex].id);
      demoTitle.textContent=(state.autoRecovery?'':'دون مساعدة · ')+three.recoveryExamples[demoIndex].title;
      demoDescription.textContent=state.autoRecovery?'شاهد حركة التجاوز بعد الاصطدام.':'تتابع الشخصية الجري في مسارها بعد الاصطدام.';
      demoPrevious=0; renderer.present(demoStage,demoState,roster[characterIndex]);
    }
    function demoFrame(now) {
      if(destroyed || !settingsOpen || document.hidden || !demoPlaying)return;
      const dt=demoPrevious?Math.min(.1,(now-demoPrevious)/1000):0;
      const ticks=Math.floor(dt/three.STEP);
      if(ticks){
        for(let i=0;i<ticks;i++)three.step(demoState,three.STEP);
        demoPrevious+=ticks*three.STEP*1000;
        renderer.draw(demoState,ticks*three.STEP);
      }else if(!demoPrevious)demoPrevious=now;
      if(demoState.elapsed>3500){demoIndex=(demoIndex+1)%three.recoveryExamples.length;resetDemo();}
      demoRaf=requestAnimationFrame(demoFrame);
    }
    function resumeDemo() { cancelAnimationFrame(demoRaf); demoPrevious = 0; if (settingsOpen && !demo.hidden && !document.hidden && demoPlaying) demoRaf = requestAnimationFrame(demoFrame); }
    const demoPlay = button(demoPlaying ? 'إيقاف العرض' : 'تشغيل العرض', 'llr-icon-button', () => { demoPlaying = !demoPlaying; demoPlay.textContent = demoPlaying ? 'إيقاف العرض' : 'تشغيل العرض'; resumeDemo(); });
    demoControls.append(demoPlay);
    demo.append(node('small', '', 'عرض توضيحي — لا يغيّر تقدمك'), demoTitle, demoStage, demoDescription, demoControls);
    const hintsToggle = button('', 'llr-secondary llr-hints-toggle', () => {
      showObstacleHints = !showObstacleHints;
      try { localStorage.setItem(hintsKey, showObstacleHints ? 'on' : 'off'); } catch {}
      syncHints(); syncHUD();
    });
    function syncHints() { hintsToggle.textContent = `تلميحات العوائق: ${showObstacleHints ? 'ظاهرة' : 'مخفية'}`; hintsToggle.setAttribute('aria-pressed', String(showObstacleHints)); }
    syncHints();
    const speechToggle = button('', 'llr-secondary llr-speech-toggle', () => { speech.toggle(); syncSpeech(); });
    function syncSpeech() { speechToggle.textContent = speech.supported ? `نطق السؤال: ${speech.enabled ? 'مفعّل' : 'متوقف'}` : 'النطق غير مدعوم على هذا المتصفح'; speechToggle.disabled = !speech.supported; speechToggle.setAttribute('aria-pressed', String(speech.enabled && speech.supported)); }
    syncSpeech();
    function settingRow(description, control) { const row = node('div', 'llr-setting-row'); row.append(node('p', '', description), control); return row; }
    const qualityKey='lootlingua.runner.quality.v1';
    const choices={auto:'تلقائي',ultra:'أقصى جرافيك',stable:'أداء مستقر',turbo:'توربو'};
    const qualityMenus=[];
    let qualityMode='auto';
    try{const saved=localStorage.getItem(qualityKey);if(Object.hasOwn(choices,saved))qualityMode=saved;}catch{}
    function effectiveQuality(){
      if(qualityMode!=='auto')return qualityMode;
      let siteMode;
      try{siteMode=localStorage.getItem('lootlinguaPerformanceMode');}catch{}
      if(siteMode==='on')return 'turbo';
      if(siteMode==='off')return 'ultra';
      if(['stable','ultra','turbo'].includes(siteMode))return siteMode;
      if(!siteMode && ((navigator.hardwareConcurrency||4)<=2 || (navigator.deviceMemory||4)<=2))return 'turbo';
      const detected=graphicsModule.graphicsPreset();
      return ['ultra','turbo'].includes(detected)?detected:'stable';
    }
    function qualityControl(){
      const label=node('label','llr-quality-choice','جودة الرسومات ');
      const menu=node('select');menu.setAttribute('aria-label','جودة الرسومات');
      for(const [value,name] of Object.entries(choices))menu.add(new Option(name,value));
      menu.value=qualityMode;qualityMenus.push(menu);label.append(menu);
      menu.onchange=()=>{
        qualityMode=menu.value;
        try{localStorage.setItem(qualityKey,qualityMode);}catch{}
        for(const other of qualityMenus)other.value=qualityMode;
        renderer?.setQuality(effectiveQuality());
      };
      return label;
    }
    const audioSettings = node('section', 'llr-settings-group');
    audioSettings.append(node('h3', '', 'الصوت والقراءة'),
      settingRow('أصوات جمع العملات والإجابة الصحيحة.', sound),
      settingRow('قراءة الكلمة الإنجليزية تلقائيًا عند ظهور السؤال، دون قراءة المعاني. هذا الخيار مستقل عن المؤثرات.', speechToggle));
    const playSettings = node('section', 'llr-settings-group');
    playSettings.append(node('h3', '', 'إرشادات اللعب'), settingRow('إظهار تعليمات القفز والانزلاق وتغيير المسار قرب العوائق.', hintsToggle));
    const recoverySettings = node('section', 'llr-settings-group');
    recoverySettings.append(node('h3', '', 'مساعدة بعد الاصطدام'), recovery, modeDescription,
      node('p', '', 'الاصطدام بجانب الشاحنة يصدّك عن جانبها دون خسارة قلب.'), demo);
    settings.append(node('h2', '', 'إعدادات الجري'), closeSettingsButton, qualityControl(), audioSettings, playSettings, recoverySettings);
    syncRecovery();
    game.append(settings);
    function setFocusSurface(dialog, onEscape) {
      window.LootLinguaModalFocus?.close(overlay, { restoreFocus: false });
      window.LootLinguaModalFocus?.open(overlay, { dialog, onEscape });
    }
    function openSettings() {
      if (settingsOpen || destroyed) return;
      resumeAfterSettings = state.running && !state.paused && !state.over;
      if (resumeAfterSettings) setPaused(true);
      settingsOpen = true; settings.hidden = false; gesture = null;
      resetDemo();
      for (const el of [header, viewport, hint]) el.inert = true;
      setFocusSurface(settings, closeSettings); closeSettingsButton.focus({ preventScroll: true }); resumeDemo();
    }
    function closeSettings() {
      if (!settingsOpen) return;
      settingsOpen = false; settings.hidden = true; cancelAnimationFrame(demoRaf);
      if(paintPicker)paintPicker();else renderer.present(viewport,state,roster[characterIndex]);
      for (const el of [header, viewport, hint]) el.inert = false;
      setFocusSurface(game, () => state.running && !state.over ? setPaused(!state.paused) : cleanup());
      if (resumeAfterSettings && !document.hidden) setPaused(false);
      else settingsButton.focus({ preventScroll: true });
    }
    const startingBest = RunnerBestDistance.value();
    const resize = () => { rect = viewport.getBoundingClientRect(); };
    const catalog = window.LootLinguaRunnerMaps;
    const maps = [...catalog.maps].sort((a, b) => shop.runnerPrice(`map:${a.id}`) - shop.runnerPrice(`map:${b.id}`));
    const mapIds = maps.map(map => map.id);
    const characters = window.LootLinguaRunnerCharacters;
    const roster = [...characters.list].sort((a, b) => shop.runnerPrice(`character:${a.id}`) - shop.runnerPrice(`character:${b.id}`));
    const mapKey = 'lootlingua.runner.map.v1';
    const characterKey = 'lootlingua.runner.character.v1';
    let mapIndex = 0, characterIndex = 0, rotateMaps = false;
    try {
      const preference = JSON.parse(localStorage.getItem(mapKey));
      mapIndex = Math.max(0, mapIds.indexOf(preference?.mapId)); rotateMaps = preference?.rotate === true;
    } catch {}
    try { characterIndex = roster.indexOf(characters.get(localStorage.getItem(characterKey))); } catch {}
    function runPicker(free) {
      const panel = node('div', 'llr-map-picker');
      let choosingCharacter = false, pickerReady = false, angle=0, sample, unlockTransition;
      let purchasePending = null, messageItem = '', purchaseMessage = '';
      const waitingForSync = new Set();
      const statusText = {
        open: 'انفتح وصار جاهز للجري!',
        pending: 'الشراء قيد المزامنة. رح يظهر الفتح بعد تأكيد الحفظ.',
      };
      const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
      const tabs = node('div', 'llr-picker-tabs');
      tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', 'تجهيز الجولة');
      const mapsButton = button('الخريطة', 'llr-picker-tab', () => switchPicker(false));
      const charactersButton = button('الشخصية', 'llr-picker-tab', () => switchPicker(true));
      tabs.append(mapsButton, charactersButton);
      const toggle = node('label', 'llr-map-toggle'), checkbox = node('input'); checkbox.type = 'checkbox'; checkbox.checked = rotateMaps;
      toggle.append(checkbox, node('span', '', 'التنقّل بين الخرائط'));
      checkbox.addEventListener('change', () => { rotateMaps = checkbox.checked; });
      const carousel = node('div', 'llr-map-carousel'); carousel.dir = 'ltr';
      const card=node('figure','llr-map-card');
      const stage=node('div','llr-picker-stage');
      const expand=button('تكبير المعاينة','llr-preview-expand',()=>{
        const large=panel.classList.toggle('llr-expanded');
        expand.textContent=large?'تصغير المعاينة':'تكبير المعاينة';
        expand.setAttribute('aria-pressed',String(large));
      });
      expand.setAttribute('aria-pressed','false');
      const rotate=button('تدوير ↻','llr-preview-rotate',()=>{angle+=Math.PI/4;paintPreview();});
      const lock = node('div', 'llr-shop-lock');
      const lockIcon = node('span', 'llr-shop-lock-icon');
      lockIcon.append(node('span', 'llr-shop-shackle'));
      lock.append(lockIcon);
      lock.setAttribute('aria-hidden', 'true'); lock.hidden = true;
      stage.append(lock, toggle, expand, rotate);
      const caption = node('figcaption'), title = node('strong'), count = node('small'), description = node('span');
      caption.dir = 'rtl'; caption.setAttribute('aria-live', 'polite'); caption.append(title, count, description); card.append(stage, caption);
      const select = step => {
        if (choosingCharacter) characterIndex = (characterIndex + step + roster.length) % roster.length;
        else mapIndex = (mapIndex + step + maps.length) % maps.length;
        paint();
      };
      const prev = button('‹', 'llr-map-arrow', () => select(-1)), next = button('›', 'llr-map-arrow', () => select(1));
      carousel.append(prev, card, next);
      const shopRow = node('div', 'llr-shop-row');
      const balance = node('span', 'llr-shop-balance');
      const purchase = button('', 'llr-shop-buy', () => void buySelected());
      const message = node('small', 'llr-shop-message');
      message.setAttribute('role', 'status');
      shopRow.append(balance, purchase, message);
      panel.append(tabs, carousel, shopRow, qualityControl(), node('p', 'llr-map-tip', free ? 'جري حر · لا توجد معانٍ كافية لبوابات الأسئلة.' : 'اعبر بوابة المعنى الصحيح أثناء الجري.'));
      const motionAllowed = () => !reduceMotion.matches && !document.body.classList.contains('perf-turbo');
      const selectedItem = () => choosingCharacter ? `character:${roster[characterIndex].id}` : `map:${maps[mapIndex].id}`;
      const ownedMapIds = (profile = walletProfile()) => mapIds.filter(id => shop.runnerOwns(profile, `map:${id}`));
      const formatCoins = new Intl.NumberFormat('ar-JO');
      const primary = screen.querySelector('.llr-primary');
      function paintShop() {
        const wallet = walletProfile();
        const item = selectedItem(), price = shop.runnerPrice(item);
        const owned = shop.runnerOwns(wallet, item);
        const locked = !owned || purchasePending?.item === item;
        const available = coinCount(wallet.runnerCoins);
        const animating = lock.hasAttribute('data-unlocking');
        if (locked && animating) {
          unlockTransition?.cancel();
          lock.removeAttribute('data-unlocking');
        }
        if (!animating || locked) lock.hidden = !locked;
        balance.textContent = `رصيدك ${formatCoins.format(available)} عملة`;
        purchase.hidden = !locked;
        purchase.textContent = purchasePending?.item === item ? 'جارٍ الفتح…' : `فتح بـ ${formatCoins.format(price)} عملة`;
        purchase.disabled = Boolean(purchasePending) || available < price;
        const canRotate = ownedMapIds(wallet).length > 1;
        checkbox.disabled = !canRotate;
        checkbox.checked = canRotate && rotateMaps;
        toggle.title = canRotate ? '' : 'افتح خريطة ثانية لتفعيل التنقّل';
        toggle.setAttribute('aria-label', canRotate ? 'التنقّل بين الخرائط' : 'التنقّل بين الخرائط يتطلب فتح خريطة ثانية');
        primary.disabled = Boolean(purchasePending) ||
          !shop.runnerOwns(wallet, `map:${maps[mapIndex].id}`) ||
          !shop.runnerOwns(wallet, `character:${roster[characterIndex].id}`);
        const confirmed = owned && waitingForSync.delete(item);
        if (confirmed) { messageItem = item; purchaseMessage = statusText.open; }
        message.textContent = messageItem === item && purchaseMessage ? purchaseMessage
          : waitingForSync.has(item) ? statusText.pending
          : locked && available < price ? `ناقصك ${formatCoins.format(price - available)} عملة`
          : !locked && primary.disabled && !purchasePending ? 'اختَر عنصرًا مفتوحًا من القسم الآخر لبدء الجولة.' : '';
        message.hidden = !message.textContent;
        if (confirmed) animateUnlock();
      }
      function animateUnlock() {
        if (!motionAllowed() || !lock.animate) return;
        unlockTransition?.cancel();
        lock.hidden = false; lock.setAttribute('data-unlocking', '');
        unlockTransition = lock.animate([{ opacity: 1 }, { opacity: 1, offset: .36 }, { opacity: 0 }], { duration: 570, easing: 'ease-out' });
        unlockTransition.onfinish = () => { lock.hidden = true; lock.removeAttribute('data-unlocking'); };
      }
      async function buySelected() {
        if (purchasePending || purchase.disabled || purchase.hidden) return;
        const item = selectedItem();
        const eventId = window.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
        purchasePending = { item };
        messageItem = item; purchaseMessage = '';
        paintShop();
        const result = await purchaseItem(item, owner, eventId);
        if (destroyed || !runnerOwnerCurrent(owner)) return;
        purchasePending = null;
        const opened = shop.runnerOwns(walletProfile(), item);
        if (!opened && !result.saved && result.operationId) waitingForSync.add(item);
        purchaseMessage = opened ? statusText.open
          : result.reason === 'insufficient-balance' ? 'رصيدك الحالي ما بكفّي للفتح.'
          : waitingForSync.has(item) ? statusText.pending
          : 'تعذّر إتمام الشراء. جرّب مرة ثانية.';
        paintShop();
        if (opened && selectedItem() === item) {
          animateUnlock();
          const focusTarget = primary.disabled ? (choosingCharacter ? mapsButton : charactersButton) : primary;
          focusTarget.focus({ preventScroll: true });
        }
      }
      function switchPicker(character) {
        if (pickerReady && character === choosingCharacter) return;
        angle=0; rotate.hidden=!character;
        choosingCharacter = character;
        pickerReady = true;
        tabs.toggleAttribute('data-character', character);
        mapsButton.setAttribute('aria-pressed', String(!character));
        charactersButton.setAttribute('aria-pressed', String(character));
        toggle.hidden = character;
        prev.setAttribute('aria-label', character ? 'الشخصية السابقة' : 'الخريطة السابقة');
        next.setAttribute('aria-label', character ? 'الشخصية التالية' : 'الخريطة التالية');
        paint();
      }
      function paint() {
        unlockTransition?.cancel();
        lock.removeAttribute('data-unlocking');
        const character = roster[characterIndex];
        const item = choosingCharacter ? character : maps[mapIndex];
        const index = choosingCharacter ? characterIndex : mapIndex;
        const total = choosingCharacter ? roster.length : maps.length;
        title.textContent = item.name; count.textContent = `${index + 1} / ${total}`; description.textContent = item.description;
        angle=0;
        sample=three.fresh({words:[],random:()=>.42,mapId:maps[mapIndex].id});
        paintPreview();
        paintShop();
      }
      function paintPreview(){
        if(!settingsOpen)renderer.present(stage,sample,roster[characterIndex],choosingCharacter?angle:null);
      }
      paintPicker=paintPreview;
      let touchX = null, startAngle=0;
      card.addEventListener('pointerdown', event => {
        if (event.target.closest('button,.llr-map-toggle')) return;
        startAngle=angle; touchX = event.clientX; card.setPointerCapture?.(event.pointerId);
      });
      card.addEventListener('pointermove',event=>{
        if(touchX===null || !choosingCharacter)return;
        angle=startAngle+(event.clientX-touchX)*.016;paintPreview();
      });
      card.addEventListener('pointerup', event => {
        if (!choosingCharacter && touchX !== null && Math.abs(event.clientX - touchX) > 30) select(event.clientX < touchX ? 1 : -1);
        touchX = null;
      });
      card.addEventListener('pointercancel', () => { touchX = null; });
      carousel.addEventListener('keydown', event => {
        if (event.target.closest('select') || !['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
        event.preventDefault(); select(event.key === 'ArrowLeft' ? -1 : 1);
      });
      switchPicker(false);
      return { panel, refresh: paintShop, ownedMapIds, release: () => {
        unlockTransition?.cancel(); paintPicker=null;
      } };
    }
    let releasePicker;
    const saveRun = () => {
      if (settled || !runnerOwnerCurrent(owner)) return;
      settled = true; RunnerBestDistance.save(Math.floor(state.distance));
      if (state.coins > 0) void RunnerCoinWallet.credit(state.coins, runId);
    };
    function cleanup() {
      if (destroyed) return; saveRun(); destroyed = true; cancelAnimationFrame(raf);
      releasePicker?.(); releasePicker = null;
      cancelAnimationFrame(demoRaf);
      resizeObserver?.disconnect(); renderer?.destroy(); audio.destroy(); speech.cancel();
      window.removeEventListener('blur',loseFocus);
      window.removeEventListener('pagehide',loseFocus);
      document.removeEventListener('pointerdown',pauseOutside,true);
      document.removeEventListener('focusin',pauseOutside,true);
      window.removeEventListener('resize', resize); window.removeEventListener('keydown', keyboard, true);
      document.removeEventListener('visibilitychange', visibility);
      window.removeEventListener('lootlingua:auth-state', authChanged);
      window.removeEventListener('lootlingua:treasure-changed',updateChestAvailability);
      window.removeEventListener('lootlingua:runner-chest-full',deferredChestFull);
      document.removeEventListener('fullscreenchange',fullscreenChanged);
      if (ownsFullscreen && document.fullscreenElement === game) void document.exitFullscreen().catch(()=>{});
      window.LootLinguaModalFocus?.close(overlay);
      window.unlockBackgroundScroll?.('runner');
      document.body.classList.remove('runner-input-active','llr-round-active'); window.__lootlinguaRunnerInputActive = false;
      window.dispatchEvent(new CustomEvent('lootlingua:runner-input-inactive'));
      overlay.remove(); activeRun = null;
      if (returnFocus?.isConnected) returnFocus.focus({ preventScroll: true });
    }
    function showScreen(title, description, cta, action) {
      const primary = button(cta, 'llr-primary', action);
      let touch;
      primary.addEventListener('pointerdown', event => {
        if (event.pointerType === 'touch') touch = { id: event.pointerId, x: event.clientX, y: event.clientY };
      });
      primary.addEventListener('pointercancel', () => { touch = null; });
      primary.addEventListener('pointerup', event => {
        if (event.pointerId !== touch?.id) return;
        const tap = Math.hypot(event.clientX - touch.x, event.clientY - touch.y) < 14;
        touch = null;
        if (tap && !screen.hidden && primary.isConnected) { event.preventDefault(); primary.click(); }
      });
      screen.replaceChildren(node('small', 'llr-screen-kicker', 'LOOT RUNNER'), node('h2', '', title), node('p', '', description), primary);
      screen.hidden = false;
      requestAnimationFrame(() => { if (!destroyed && primary.isConnected && !screen.hidden) primary.focus({ preventScroll: true }); });
    }
    function setPaused(value) {
      if (!state.running || state.over || state.paused === value) return;
      state.paused = value; pause.textContent = value ? '▶' : 'Ⅱ'; pause.setAttribute('aria-label',value ? 'متابعة الجري' : 'إيقاف مؤقت');
      if (value) { speech.cancel(); audio.pause(); }
      if (value) {
        cancelAnimationFrame(raf); showScreen('استراحة قصيرة', 'خذ وقتك. الطريق ينتظرك.', 'متابعة الجري', () => setPaused(false));
        screen.append(node('p','llr-pause-help',hint.textContent),button('الإعدادات','llr-secondary',openSettings),button('إنهاء الجولة والعودة','llr-exit-button',cleanup));
      }
      else { accumulator=0; audio.unlock(); screen.hidden = true; previous = performance.now(); raf = requestAnimationFrame(frame); viewport.focus({ preventScroll: true }); }
    }
    function finish(reason) {
      speech.cancel();
      state.running = false; cancelAnimationFrame(raf); saveRun(); challenge.hidden = options.hidden = true;
      if (state.over && answeredGate && context?.source === 'dictionary' && context.onPractice && ++practiceBreak.rounds >= 2) {
        practiceBreak = { rounds: 0, until: Date.now() + 120000 };
      }
      const needsPractice = practiceBreakActive(context);
      const stats = `${Math.floor(state.distance)} متر · ${state.coins} عملة${state.distance > startingBest ? ' · رقم قياسي جديد!' : ''}`;
      const message = needsPractice
        ? 'الجري وبطاقات الذاكرة لا يرفعان الإتقان. جرّب المطابقة الآن، أو ارجع للجري بعد دقيقتين.'
        : 'الجري تدريب لا يزيد الإتقان.';
      showScreen(reason, `${stats}. ${message}`, needsPractice ? 'جرّب مطابقة الكلمات' : 'جولة جديدة', () => {
        cleanup();
        if (needsPractice) context.onPractice();
        else void launch(context);
      });
      screen.append(button(context?.source === 'dictionary' ? 'العودة إلى إعدادات اللعبة' : 'العودة إلى البوابة', 'llr-secondary', cleanup));
      if (state.over && correctGates >= 3 && runnerOwnerCurrent(owner)) {
        const chestNotice = node('p', 'llr-chest-result');
        chestNotice.setAttribute('role', 'status');
        screen.append(chestNotice);
        void window.LootLinguaTreasure?.training('runner', runId, correctGates).then(text => { chestNotice.textContent = text; });
      }
      pause.disabled = true;
    }
    function syncHUD() {
      const meters=Math.floor(state.distance);
      if(lastMeters!==meters){lastMeters=meters;distance.data=meters+' م';}
      if(lastHealth!==state.hearts){lastHealth=state.hearts;health.data='♥ '+state.hearts+' فرص';}
      if(lastCoins!==state.coins){lastCoins=state.coins;coins.data=state.coins+' عملة';}
      const remaining=Math.max(0,state.magnetUntil-state.elapsed);
      const hideMeter=!state.running || state.paused || !remaining;
      if(magnet.hidden!==hideMeter)magnet.hidden=hideMeter;
      if(!magnet.hidden){
        magnetLine.setAttribute('stroke-dashoffset',String(1-Math.min(1,remaining/6500)));
        const seconds=String(Math.ceil(remaining/1000));
        if(magnet.getAttribute('aria-valuenow')!==seconds)magnet.setAttribute('aria-valuenow',seconds);
        magnet.classList.toggle('expiring',remaining<1450);
      }
      const gate = state.gate;
      if (gate?.announced && !gate.resolved) {
        if(challenge.hidden){challenge.hidden=false;options.hidden=false;}
        if (gate.id !== gateId) { gateId = gate.id; wordLabel.textContent = gate.word; labels.forEach((label, lane) => { label.textContent = gate.options[lane]; }); if (state.running && !state.paused) speech.read(gate); }
        labels.forEach((label, lane) => label.classList.toggle('is-selected', lane === state.lane));
      } else if(!challenge.hidden){challenge.hidden=true;options.hidden=true;gateId=null;speech.cancel();}
      if (state.feedback && state.feedback.until !== feedbackUntil) {
        feedbackUntil = state.feedback.until;
        status.textContent = state.feedback.correct ? 'بوابة صحيحة! أحسنت.' : `إجابة خاطئة — المعنى الصحيح: ${state.feedback.correctMeaning || ''}`;
        status.dataset.tone = state.feedback.correct ? 'correct' : 'wrong';
      } else if (!state.feedback) {
        const nearby = state.entities.find(item => item.kind === 'obstacle' && item.lane === state.lane && item.z > 0 && item.z / state.speed < (item.obstacleType === 'low' ? .48 : ['overhead', 'duckwall'].includes(item.obstacleType) ? .4 : 1.1));
        const text = showObstacleHints && nearby ? nearby.signature ? three.worlds[nearby.signature].hint : nearby.variant==='closed'?'← غيّر المسار →':({ low: '↑ اقفز فوق الحاجز', overhead: '↓ انزلق تحت العارضة', duckwall: '↓ انزلق تحت اللوح — القفز لا يتجاوزه', wall: '← غيّر المسار →', train: 'منحدر أمامك — اصعد إلى سطح العربة' }[nearby.obstacleType] || '') : '';
        if (status.textContent !== text) status.textContent = text;
        if(status.dataset.tone!=='hint')status.dataset.tone='hint';
      }
    }
    function frame(now) {
      if (destroyed) return;
      if (!runnerOwnerCurrent(owner)) { cleanup(); return; }
      if (now - lastDueCheck > 1000) { lastDueCheck = now; if (practiceLocked(context)) { finish('حان وقت الاختبار الموثوق'); return; } }
      const delta = Math.min(.2, Math.max(0, now - previous)/1000); previous = now;
      accumulator+=delta;
      while(accumulator>=three.STEP && !state.over){
        three.step(state,three.STEP); handleEvents(); accumulator-=three.STEP;
      }
      renderer.draw(state,delta,Math.min(1,accumulator/three.STEP));renderer.budget(delta);syncHUD();
      if (state.over) finish('رحلة جميلة! حاول تحطيم رقمك');
      else if (!state.paused && state.running) raf = requestAnimationFrame(frame);
    }
    function handleEvents(){
      if (chestNoticeUntil && state.elapsed >= chestNoticeUntil) { chestNotice.hidden = true; chestNoticeUntil = 0; }
      if (mapNoticeUntil && state.elapsed >= mapNoticeUntil) { mapNotice.hidden = true; mapNoticeUntil = 0; }
      if(!state.events.length)return;
      for (const event of state.events) {
        if(event.type==='vehicle-warning')audio.horn(event.side,event.coach);
        if (event.type === 'chest') {
          collectingChest = true; updateChestAvailability();
          void window.LootLinguaTreasure?.collectRunner?.(runId,event).then(result=>{
            if (!runnerOwnerCurrent(owner) || destroyed) return;
            const full = window.LootLinguaTreasure.runnerAvailability().full;
            if (!full || !fullVaultNotified) notifyChest(result.text);
            if (result.reason==='treasure-full') fullVaultNotified = true;
          }).catch(()=>notifyChest('تعذّر تأكيد الصندوق الآن. راجع الخزنة بعد المزامنة.')).finally(()=>{collectingChest=false;updateChestAvailability();});
        }
        if (event.type === 'map-arrival') {
          mapNotice.textContent = catalog.get(event.mapId).name;
          mapNotice.hidden = false; mapNoticeUntil = state.elapsed + 2200;
        }
        if (event.type === 'gate') {
          answeredGate = true;
          if (event.correct) correctGates++;
        }
        if (event.type !== 'gate-approach') continue;
        const key = promptKey(event.word);
        const history = (recentPrompts.get(scope) || []).filter(word => word !== key);
        history.push(key);
        if (!recentPrompts.has(scope) && recentPrompts.size >= 20) recentPrompts.delete(recentPrompts.keys().next().value);
        recentPrompts.set(scope, history.slice(-12));
      }
      if (state.events.some(event => event.type === 'gate' && event.correct)) audio.play('gate');
      else if (state.events.some(event => event.type === 'coin')) audio.play();
    }
    function keyboard(event) {
      if (event.key === 'Tab') return;
      if (settingsOpen) { if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); closeSettings(); } return; }
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); if (state.running && !state.over) setPaused(!state.paused); else cleanup(); return; }
      if (event.target?.closest?.('.llr-map-picker,select')) return;
      if (event.target?.closest?.('button') && ['Enter', ' '].includes(event.key)) return;
      if(event.ctrlKey || event.metaKey || event.altKey)return;
      const physical={KeyW:'w',KeyA:'a',KeyS:'s',KeyD:'d',KeyP:'p'};
      const key=physical[event.code] || event.key.toLowerCase();
      const actions = { arrowleft: () => move(state.lane - 1), a: () => move(state.lane - 1), arrowright: () => move(state.lane + 1), d: () => move(state.lane + 1), arrowup: () => input('jump'), w: () => input('jump'), ' ': () => input('jump'), arrowdown: () => input('down'), s: () => input('down'), p: () => setPaused(!state.paused) };
      if (actions[key]) { event.preventDefault(); event.stopImmediatePropagation(); if (!event.repeat) actions[key](); }
    }
    function pauseOutside(event){
      if(state.running && !state.paused && !settingsOpen && !game.contains(event.target))setPaused(true);
    }
    const loseFocus=()=>{if(state.running && !state.paused)setPaused(true);};
    const visibility = () => { if (document.hidden) setPaused(true); resumeDemo(); };
    const authChanged = () => { if (!runnerOwnerCurrent(owner)) cleanup(); };
    viewport.addEventListener('pointerdown', event => {
      if (event.target.closest('.llr-screen, button') || (event.button != null && event.button !== 0)) return;
      gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, lane: state.lane, acted: false };
      viewport.setPointerCapture?.(event.pointerId); event.preventDefault();
    });
    viewport.addEventListener('pointermove', event => {
      if (!gesture || gesture.id !== event.pointerId || gesture.acted) return;
      const dx = event.clientX - gesture.x, dy = event.clientY - gesture.y;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < Math.max(9,Math.min(19,Math.min(rect.width,rect.height)*.033))) return;
      gesture.acted = true;
      if (Math.abs(dx) > Math.abs(dy)) move(gesture.lane + Math.sign(dx));
      else if (dy < 0) input('jump'); else input('down');
      event.preventDefault();
    });
    viewport.addEventListener('pointerup', event => {
      if (gesture?.id !== event.pointerId) return;
      if (!gesture.acted) {
        const x = event.clientX - rect.left;
        const lane=Math.min(2,Math.max(0,Math.floor(x/rect.width*3)));
        move(lane);
      }
      gesture = null;
    });
    viewport.addEventListener('pointercancel', () => { gesture = null; });
    try {
      renderer=three.siteView(canvas,roster[characterIndex],effectiveQuality());
      resize(); resizeObserver = typeof ResizeObserver === 'function' ? new ResizeObserver(resize) : null; resizeObserver?.observe(viewport);
      window.addEventListener('blur',loseFocus);
      window.addEventListener('pagehide',loseFocus);
      document.addEventListener('pointerdown',pauseOutside,true);
      document.addEventListener('focusin',pauseOutside,true);
      window.addEventListener('resize', resize); window.addEventListener('keydown', keyboard, true); document.addEventListener('visibilitychange', visibility);
      window.addEventListener('lootlingua:auth-state', authChanged);
      activeRun = { get state(){return state;}, focus: () => game.focus(), close: cleanup };
      window.LootLinguaModalFocus?.open(overlay, { dialog: game, onEscape: () => state.running && !state.over ? setPaused(!state.paused) : cleanup() });
      syncHUD();
      const free = new Set(words.map(w => w.meaning)).size < 3;
      showScreen('جهّز جولتك', '', 'انطلق', () => {
        if (state.running || destroyed) return;
        const mapId = maps[mapIndex].id;
        const characterId = roster[characterIndex].id;
        const wallet = walletProfile(), ownedMaps = picker.ownedMapIds(wallet);
        if (!ownedMaps.includes(mapId) || !shop.runnerOwns(wallet, `character:${characterId}`)) return;
        state=three.fresh({words:orderedWords,orderedPrompts:true,mapId,rotateMaps,ownedMaps,autoRecovery:state.autoRecovery});
        updateChestAvailability();
        immersive();
        state.characterId = characterId;
        try {
          localStorage.setItem(mapKey, JSON.stringify({ mapId, rotate: rotateMaps }));
          localStorage.setItem(characterKey, state.characterId);
        } catch {}
        releasePicker?.(); releasePicker = null;
        activeRun.refreshShop = null;
        screen.classList.remove('llr-map-screen');
        renderer.present(viewport,state,roster[characterIndex]);
        audio.unlock(); screen.hidden = true; state.running = true; state.paused = false; previous = performance.now(); viewport.focus({ preventScroll: true }); raf = requestAnimationFrame(frame);
      });
      screen.classList.add('llr-map-screen');
      const wallet = walletProfile();
      if (!shop.runnerOwns(wallet, `map:${maps[mapIndex].id}`)) mapIndex = 0;
      if (!shop.runnerOwns(wallet, `character:${roster[characterIndex].id}`)) characterIndex = 0;
      const picker = runPicker(free); releasePicker = picker.release;
      activeRun.refreshShop = picker.refresh;
      screen.append(button('العودة','llr-secondary',cleanup));
      screen.querySelector('p').replaceWith(picker.panel); paintPicker();
      return true;
    } catch (error) { cleanup(); window.showToast?.('تعذّر تشغيل الرسومات. حاول مجددًا.', 'warning'); return false; }
  }
  function mountPreview(video){
    if(video?.tagName==='VIDEO' && video.isConnected)
      return import('./runner-preview-clip.mjs').then(module=>module.mountRunnerClip(video));
  }
  window.LootLinguaGateRunner = {
    render, launch, mountPreview, acceptProfile, refreshProgressUI, guestShopProfile, reviewIsDue, normalizeWords, RunnerCoinWallet, RunnerBestDistance, MAX_HEARTS,
    createState: (...args) => engine().createState(...args), step: (...args) => engine().update(...args), chooseLane: (...args) => engine().move(...args),
    getDiagnostics: () => {
      if(!activeRun)return null;
      const {lane,roll,grounded,diving,paused,entities,distance,mapId}=activeRun.state;
      const action=grounded?(roll?'slide':'run'):(diving?'fall':'jump');
      return {lane,action,paused,entities:entities.length,distance,mapId};
    },
  };
  window.addEventListener?.('lootlingua:trusted-quiz-completed', () => { practiceBreak = { rounds: 0, until: 0 }; });
  window.addEventListener?.('storage', event => {
    const uid = window.auth?.currentUser?.uid;
    if (event.key === null || (uid ? event.key === accountProgressKey(uid, 'shop') : [GUEST_SHOP_KEY, COIN_KEY].includes(event.key))) refreshProgressUI();
  });
  window.addEventListener?.('lootlingua:auth-state', () => {
    practiceBreak = { rounds: 0, until: 0 };
    recentPrompts.clear();
    refreshProgressUI();
  });
  const initialProfile = window.__lootlinguaProfileSnapshot;
  if (initialProfile?.uid && initialProfile.uid === window.auth?.currentUser?.uid) acceptProfile(initialProfile.data, initialProfile.uid);
})();
