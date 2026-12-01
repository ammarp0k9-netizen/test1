
  import { getApps, initializeApp }    from "https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js";
  import {
    getAuth, signInWithPopup, signInWithRedirect, signOut, signInWithCredential, getAdditionalUserInfo,
    browserLocalPersistence, inMemoryPersistence,
    GoogleAuthProvider, onIdTokenChanged, getRedirectResult, signInAnonymously, connectAuthEmulator,
    EmailAuthProvider, linkWithCredential, linkWithPopup, linkWithRedirect,
    signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail
  } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js";
  import {
    getFirestore, connectFirestoreEmulator, collection, addDoc, query,
    orderBy, deleteDoc, doc, updateDoc, onSnapshot, serverTimestamp,
    getDoc, setDoc, getDocs, getDocFromServer, getDocsFromServer, runTransaction, writeBatch,
    limit, startAfter, documentId, where, getCountFromServer
  } from "https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js";
  import { publicLandingPath, runLogoutSequence } from './logout-flow.js?v=auth-owner-1';
  import './profile-session.mjs?v=auth-owner-1';
  import { mountAppAuth } from './app-auth-ui.js?v=saved-guest-1';
  import { createGuestJourneyAuth, isPermanentAccount } from './guest-journey-auth.js?v=saved-guest-1';
  import { firebaseDemoConfig, firebaseEmulatorSelected } from './firebase-emulator-mode.js';
  import { createSavedGuestFlow, useGoogleRedirect } from './saved-guest-flow.js?v=runner-chests-1';

  const firebaseConfig = {
    apiKey:            "AIzaSyDQB5N4wxJw69-tb8suI2T2SfEfCpwFA2c",
    authDomain:        "quizapp-ede17.firebaseapp.com",
    projectId:         "quizapp-ede17",
    storageBucket:     "quizapp-ede17.firebasestorage.app",
    messagingSenderId: "473471031803",
    appId:             "1:473471031803:web:1b803237aeb0444040535e",
    measurementId:     "G-C06S6C7JYT"
  };

  const emulator = firebaseEmulatorSelected(location, sessionStorage);
  const app  = initializeApp(emulator ? firebaseDemoConfig : firebaseConfig);
  const auth = getAuth(app);
  const db   = getFirestore(app);
  if (emulator) {
    connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
    connectFirestoreEmulator(db, '127.0.0.1', 8080);
  }
  const guestAuth = createGuestJourneyAuth(auth, {
    signInAnonymously, EmailAuthProvider, linkWithCredential, linkWithPopup, linkWithRedirect,
    createUserWithEmailAndPassword, signInWithEmailAndPassword, signInWithPopup, signInWithRedirect, getRedirectResult,
  }, { beforeStart: () => window.preserveLegacyGuestProfile?.() });
  const savedGuest = createSavedGuestFlow({
    app, appSdk: { getApps, initializeApp }, auth, guestAuth, emulator, mainDb: db,
    sdk: { getAuth, connectAuthEmulator, onIdTokenChanged, signOut, signInWithEmailAndPassword, signInWithCredential,
      GoogleAuthProvider, getAdditionalUserInfo, browserLocalPersistence, inMemoryPersistence },
    openLogin: () => window.openAppAuth?.('login'),
    onAuthenticated(_user, action) {
      const message = action === 'merge' ? 'تم دمج تقدّم الضيف في حسابك.'
        : action === 'restore' ? 'تمت استعادة جلسة الضيف.' : 'تقدّم الضيف محفوظ. تقدر تستعيده من الملف الشخصي.';
      window.showToast?.(message, 'success', 3600);
    },
  });
  window.hasSavedGuestForOtherAccount = savedGuest.hasSavedGuestForOtherAccount;
  window.beginGuestJourneySession = async () => (await savedGuest.restoreForStart()) || guestAuth.start();
  window.db = db;
  window.auth = auth;
  let wordsUnsubscribe = null;
  let customWorldsUnsubscribe = null;
  let customWorldWordsUnsubscribe = null;
  let wordMasteryUnsubscribe = null;
  let suppressNextGuestLoad = false;
  const LOGIN_REDIRECT_PENDING_KEY = 'lootlinguaLoginRedirectPending';

  function isIOSDevice() {
    const ua = navigator.userAgent || '';
    const platform = navigator.platform || '';
    return /iPad|iPhone|iPod/i.test(ua) ||
      (platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }

  function setLoginLoading(isLoading, message = 'جاري توجيهك لتسجيل الدخول...') {
    const btn = document.getElementById('loginBtn');
    if (!btn) return;
    if (!btn.dataset.defaultHtml) btn.dataset.defaultHtml = btn.innerHTML;
    btn.disabled = !!isLoading;
    btn.classList.toggle('loading', !!isLoading);
    if (isLoading) {
      btn.innerHTML = `<i class="fas fa-spinner fa-spin" aria-hidden="true"></i> ${message}`;
    } else {
      btn.innerHTML = btn.dataset.defaultHtml;
    }
  }

  async function handleLoginRedirectResult() {
    if (sessionStorage.getItem(LOGIN_REDIRECT_PENDING_KEY)) {
      setLoginLoading(true, 'جاري إكمال تسجيل الدخول...');
    }
    try {
      const result = await savedGuest.finishRedirect();
      if (result?.user && typeof showToast === 'function') {
        showToast('تم تسجيل الدخول بنجاح', 'success', 3200);
      }
    } catch (e) {
      console.error(e.code || 'auth/redirect-error', e.message);
      if (typeof showToast === 'function') {
        showToast(e.code === 'guest-account/conflict' ? 'الحساب موجود. سجّل الدخول بطريقة الحساب الأصلية واختَر ما تريد فعله بتقدّم الضيف.' : 'صار خطأ أثناء تسجيل الدخول. جرّب مرة ثانية.', 'danger', 4200);
      }
    } finally {
      sessionStorage.removeItem(LOGIN_REDIRECT_PENDING_KEY);
      setLoginLoading(false);
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', handleLoginRedirectResult, { once: true });
  } else {
    handleLoginRedirectResult();
  }

  let observedUid;
  let observedAnonymous;
  function refreshAccountControls(user) {
    const registered = isPermanentAccount(user);
    document.getElementById('logoutBtn').style.display = registered ? 'block' : 'none';
    const loginButton = document.getElementById('loginBtn');
    loginButton.style.display = registered ? 'none' : 'block';
    if (registered) setLoginLoading(false);
    const label = loginButton.querySelector('[data-profile-auth-label]');
    if (label) {
      label.textContent = user?.isAnonymous === true ? 'اربط رحلة الضيف' : 'تسجيل الدخول';
      loginButton.dataset.defaultHtml = loginButton.innerHTML;
    }
    window.refreshGuestSearchLocks?.();
    if (registered && user.displayName) window.setLootlinguaDisplayName?.(user.displayName);
  }
  onIdTokenChanged(auth, (user) => {
    if ((user?.uid || '') !== (auth.currentUser?.uid || '')) return;
    const uid = user?.uid || '';
    const anonymous = user?.isAnonymous === true;
    if (observedUid === uid) {
      if (observedAnonymous && !anonymous) {
        observedAnonymous = false;
        window.__lootlinguaAuthUser = user;
        refreshAccountControls(user);
        window.dispatchEvent(new CustomEvent('lootlingua:guest-account-linked', { detail: { uid } }));
      }
      return;
    }
    observedUid = uid;
    observedAnonymous = anonymous;
    window.__lootlinguaAuthResolved = true;
    window.__lootlinguaAuthUser = user || null;
    window.__lootlinguaAuthGeneration = (Number(window.__lootlinguaAuthGeneration) || 0) + 1;
    window.__lootlinguaProfileSnapshot = null;
    window.__lootlinguaMasterySnapshot = null;
    window.__lootlinguaInitialDataReady = false;
    window._profileLoaded = false;
    window.closeRouteOverlays?.();
    window.LootLinguaProfileSession.activate(user);
    window.dispatchEvent(new CustomEvent('lootlingua:auth-state', { detail: { user: user || null } }));
    // Notify Smart Loading Overlay that auth state is resolved
    if (window.SmartLoadingOverlay && window.SmartLoadingOverlay.onAuthResolved) {
      window.SmartLoadingOverlay.onAuthResolved(user);
    }

    if (wordsUnsubscribe) {
      wordsUnsubscribe();
      wordsUnsubscribe = null;
    }
    window.LootLinguaDictionaryPages?.clear();
    if (customWorldsUnsubscribe) {
      customWorldsUnsubscribe();
      customWorldsUnsubscribe = null;
    }
    if (customWorldWordsUnsubscribe) {
      customWorldWordsUnsubscribe();
      customWorldWordsUnsubscribe = null;
    }
    if (wordMasteryUnsubscribe) {
      wordMasteryUnsubscribe();
      wordMasteryUnsubscribe = null;
    }
    refreshAccountControls(user);
    if (user) {
      if (typeof window.beginInitialFeatureLoad === "function") {
        window.beginInitialFeatureLoad(["words", "profile", "mastery"]);
      } else {
        window.__suppressUnlockNotices = true;
      }
      suppressNextGuestLoad = false;
      if (typeof window.prepareGuestMigrationForUser === 'function') {
        window.prepareGuestMigrationForUser(user);
      }
      // The startup gate remains up until Entry decides the first screen; an
      // empty intermediate dictionary render cannot be seen or used.
      if (typeof window.clearDictionaryState === 'function') window.clearDictionaryState({ renderView: false, resetSession: true });
      else window.words = [];
      loadWordsFromCloud(user);
      loadGlobalWordMasteryFromCloud(user);
      setTimeout(() => {
        if (typeof window.retryPendingCustomWorlds === 'function') {
          window.retryPendingCustomWorlds('auth-state');
        }
        if (typeof window.retryPendingXPEvents === 'function') {
          window.retryPendingXPEvents();
        }
      }, 0);
    } else {
      window.clearDictionaryState?.({ renderView: false, resetSession: true });
      if (suppressNextGuestLoad) {
        suppressNextGuestLoad = false;
        if (typeof window.clearDictionaryState === 'function') window.clearDictionaryState();
        else {
          window.words = [];
          if (typeof render === 'function') render();
        }
        if (typeof window.finishInitialFeatureLoad === "function") window.finishInitialFeatureLoad();
      } else if (typeof window.loadGuestDictionaryState === 'function') {
        window.loadGuestDictionaryState();
        if (typeof window.finishInitialFeatureLoad === "function") window.finishInitialFeatureLoad();
      } else if (typeof window.clearDictionaryState === 'function') {
        window.clearDictionaryState();
        if (typeof window.finishInitialFeatureLoad === "function") window.finishInitialFeatureLoad();
      } else {
        window.words = [];
        if (typeof render === 'function') render();
        if (typeof window.finishInitialFeatureLoad === "function") window.finishInitialFeatureLoad();
      }
    }
  });

  async function performGoogleLogin() {
    const provider = new GoogleAuthProvider();
    provider.setCustomParameters({ prompt: 'select_account' });
    const redirect = useGoogleRedirect(auth, isIOSDevice());
    setLoginLoading(true, redirect ? 'جاري توجيهك لتسجيل الدخول...' : 'جاري فتح تسجيل الدخول...');
    try {
      if (redirect) {
        sessionStorage.setItem(LOGIN_REDIRECT_PENDING_KEY, '1');
        await savedGuest.google(provider, true);
        return { redirecting: true };
      }
      const result = await savedGuest.google(provider);
      setLoginLoading(false);
      return result;
    } catch (e) {
      sessionStorage.removeItem(LOGIN_REDIRECT_PENDING_KEY);
      setLoginLoading(false);
      throw e;
    }
  }

  window.login = async function() {
    try {
      await performGoogleLogin();
      return true;
    } catch (e) {
      console.error(e.code, e.message);
      const message = e.code === 'auth/popup-blocked'
        ? 'منع المتصفح نافذة تسجيل الدخول. اسمح بالنوافذ المنبثقة ثم حاول مرة أخرى.'
        : (e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request')
          ? 'تم إغلاق تسجيل الدخول. لم نفقد أيًا من اختياراتك.'
          : e.code === 'guest-account/conflict'
            ? 'الحساب موجود. سجّل الدخول بطريقة الحساب الأصلية واختَر ما تريد فعله بتقدّم الضيف.'
            : 'لم يكتمل تسجيل الدخول. يمكنك المحاولة مرة أخرى.';
      window.showToast?.(message, e.code === 'auth/popup-blocked' ? 'danger' : 'info', 4600, { critical: true });
      return false;
    }
  };

  mountAppAuth({
    gateway: Object.freeze({
      observeAuth: (callback) => onIdTokenChanged(auth, callback),
      currentUser: () => auth.currentUser,
      hasPendingRedirect: () => false,
      clearPendingRedirect: () => sessionStorage.removeItem(LOGIN_REDIRECT_PENDING_KEY),
      finishRedirect: async () => null,
      signInWithGoogle: performGoogleLogin,
      signIn: savedGuest.signIn,
      createAccount: guestAuth.register,
      sendPasswordReset: (email) => sendPasswordResetEmail(auth, email),
    }),
  }).catch((error) => {
    console.error('app-auth-ui:', error?.message || error);
  });

  window.confirmLogout = async function() {
    if (window.__lootlinguaLogoutPending || !isPermanentAccount(auth.currentUser) ||
        !window.__lootlinguaAuthResolved || window.__lootlinguaAuthUser?.uid !== auth.currentUser.uid) return;
    const ownerUid = auth.currentUser.uid;
    const ownerGeneration = Number(window.__lootlinguaAuthGeneration) || 0;
    const isCurrent = () => auth.currentUser?.uid === ownerUid &&
      (Number(window.__lootlinguaAuthGeneration) || 0) === ownerGeneration;
    const canCleanup = () => !auth.currentUser && !window.__lootlinguaAuthUser &&
      (Number(window.__lootlinguaAuthGeneration) || 0) === ownerGeneration + 1;
    window.__lootlinguaLogoutPending = true;
    const logoutButtons = [...document.querySelectorAll('#logoutModal button')];
    const confirmButton = document.querySelector('#logoutModal .btn-confirm');
    const originalLabel = confirmButton?.textContent;
    logoutButtons.forEach(button => { button.disabled = true; });
    if (confirmButton) { confirmButton.textContent = 'جارٍ تسجيل الخروج…'; confirmButton.setAttribute('aria-busy', 'true'); }
    let authStateHandler = null;
    const waitForAccountCleanup = () => new Promise((resolve) => {
      if (window.__lootlinguaAuthResolved && !window.__lootlinguaAuthUser) {
        queueMicrotask(resolve);
        return;
      }
      authStateHandler = (event) => {
        if (event.detail?.user?.uid === ownerUid && isCurrent()) return;
        window.removeEventListener('lootlingua:auth-state', authStateHandler);
        authStateHandler = null;
        // The main Auth callback continues synchronously after dispatching this
        // event. Promise continuation therefore runs only after its listener
        // teardown and guest/account branch have finished.
        resolve();
      };
      window.addEventListener('lootlingua:auth-state', authStateHandler);
    });

    try {
      await runLogoutSequence({
        isCurrent, canCleanup,
        savePendingProfile: async () => {
          if (!isCurrent()) return;
          if (typeof window._saveProfileToCloudNow !== 'function') return;
          try { await window._saveProfileToCloudNow(); } catch (e) { console.warn('save-before-logout:', e); }
        },
        prepareLogout: () => { suppressNextGuestLoad = true; },
        waitForAccountCleanup,
        signOut: () => signOut(auth),
        clearAccountState: () => window.clearDictionaryState?.(),
        purgeGuestIsolationState: () => {
          if (!window.hasPreservedLegacyGuestProfile?.()) window.purgeStaleGuestLocalData?.();
        },
        resetProfileState: () => window.LootLinguaProfileSession
          ? window.LootLinguaProfileSession.activate(null)
          : window.resetLootlinguaProfileState?.({ clearDisplayName: true, resetTheme: true }),
        closeLogoutUi: () => hideModal('logoutModal'),
        afterCleanup: () => Promise.resolve(),
        navigateToLanding: () => location.assign(publicLandingPath(location)),
      });
    } catch (error) {
      suppressNextGuestLoad = false;
      if (authStateHandler) window.removeEventListener('lootlingua:auth-state', authStateHandler);
      console.error(error?.code || 'auth/logout-error', error?.message || error);
      window.showToast?.('تعذر تسجيل الخروج الآن. جرّب مرة أخرى.', 'danger', 4200, { critical: true });
    } finally {
      if (authStateHandler) window.removeEventListener('lootlingua:auth-state', authStateHandler);
      suppressNextGuestLoad = false;
      window.__lootlinguaLogoutPending = false;
      logoutButtons.forEach(button => { button.disabled = false; });
      if (confirmButton) { confirmButton.textContent = originalLabel; confirmButton.removeAttribute('aria-busy'); }
    }
  };

  function loadWordsFromCloud(user, requestedMode = window.getPersonalDictionaryQueryMode?.() || 'auto') {
    const listenerUid = user.uid;
    const reference = collection(db, 'users', listenerUid, 'words');
    let lastRows = null;
    const queryMode = ['newest', 'oldest'].includes(requestedMode) ? requestedMode : 'auto';
    const backoff = window.LootLinguaCloudBackoff;
    const backupKey = 'lootlingua:dictionary-preview:v1:' + encodeURIComponent(listenerUid) + ':' + queryMode;
    let recoveryTimer;
    let backupTimer;
    const chronological = queryMode !== 'auto', direction = queryMode === 'oldest' ? 'asc' : 'desc';
    const dateBounds = [
      [where('createdAt', '>=', ''), where('createdAt', '<=', '\uf8ff')],
      [where('createdAt', '>=', new Date(0)), where('createdAt', '<=', new Date('9999-12-31T23:59:59Z'))],
    ];
    const pageSize = 80;
    const headConstraints = chronological
      ? dateBounds.map(bounds => [...bounds, orderBy('createdAt', direction), limit(pageSize)])
      : [[orderBy('order', 'asc'), limit(pageSize)]];
    const headPages = new Map(), dateStreams = [], dateSeen = new Set();
    const stamp = item => { const value = item.data().createdAt; return value?.toMillis?.() ?? (Date.parse(value || '') || 0); };
    const dated = item => typeof item.createdAt === 'string' || typeof item.createdAt?.toMillis === 'function' || item.createdAt instanceof Date;
    let headIds = new Set(), visibleKey = '', visibleTimer = null, visibleStops = new Map();
    let resolveHead, rejectHead, useInitialHead = true;
    const initialHead = new Promise((resolve, reject) => { resolveHead = resolve; rejectHead = reject; });
    initialHead.catch(() => {});
    const current = () => auth.currentUser?.uid === listenerUid && window.LootLinguaDictionaryPages.current(listenerUid) === store;
    const finishInitial = () => {
      if (!current()) return;
      window.SmartLoadingOverlay?.onUserDataLoaded?.();
      window.markInitialFeatureLoadPartDone?.('words');
    };
    function restoreOfflineDictionary() {
      const complete = window.readPersonalDictionaryBackup?.(listenerUid);
      if (complete) { store.restoreBackup(complete); return; }
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(backupKey) || 'null');
      } catch (_) {}
      store.restoreBackup(Array.isArray(saved) ? saved : [], { complete: false });
    }

    function scheduleRecovery(delay = 10000) {
      clearTimeout(recoveryTimer);
      if (window.navigator?.onLine === false) return;
      recoveryTimer = setTimeout(() => {
        if (!current()) return;
        if (backoff?.remaining()) { scheduleRecovery(); return; }
        wordsUnsubscribe?.();
        loadWordsFromCloud(user, queryMode);
      }, Math.max(delay, backoff?.remaining() || 0));
    }
    const recoverOnline = () => { if (store.state().offline || store.state().error) scheduleRecovery(100); };
    const store = window.LootLinguaDictionaryPages.activate({
      ownerId: listenerUid,
      pageSize,
      queryMode,
      async fetchPage(cursor, size, counts) {
        if (!current()) throw Object.assign(new Error('Dictionary owner changed.'), { code: 'dictionary/stale' });
        window.LootLinguaCloudBackoff?.assertAvailable();
        const phase = cursor?.phase || 'ordered';
        if (chronological && phase !== 'legacy') {
          if (!dateStreams.length) {
            let pages;
            if (headPages.size === headConstraints.length) {
              pages = headConstraints.map((_, index) => headPages.get(index));
            } else if (useInitialHead) {
              useInitialHead = false;
              ({ pages } = await initialHead);
            } else {
              pages = await Promise.all(headConstraints.map(constraints => getDocs(query(reference, ...constraints))));
            }
            if (!current()) throw Object.assign(new Error('Dictionary owner changed.'), { code: 'dictionary/stale' });
            if (pages.some(page => page.metadata.fromCache)) throw Object.assign(new Error('Dictionary offline.'), { code: 'dictionary/offline' });
            pages.forEach((page, type) => dateStreams.push({ type, buffer: [...page.docs], last: page.docs.at(-1), done: page.size < size }));
          }
          const working = dateStreams.map(stream => ({ ...stream, buffer: [...stream.buffer] }));
          const seen = new Set(dateSeen);
          const selected = [];
          while (selected.length < size) {
            await Promise.all(working.filter(stream => !stream.buffer.length && !stream.done).map(async stream => {
              if (!current()) throw Object.assign(new Error('Dictionary owner changed.'), { code: 'dictionary/stale' });
              const constraints = [...dateBounds[stream.type], orderBy('createdAt', direction)];
              if (stream.last) constraints.push(startAfter(stream.last));
              constraints.push(limit(size));
              const page = await getDocs(query(reference, ...constraints));
              if (!current()) throw Object.assign(new Error('Dictionary owner changed.'), { code: 'dictionary/stale' });
              if (page.metadata.fromCache) throw Object.assign(new Error('Dictionary offline.'), { code: 'dictionary/offline' });
              stream.buffer = [...page.docs]; stream.last = page.docs.at(-1) || stream.last; stream.done = page.size < size;
            }));
            const available = working.filter(stream => stream.buffer.length).sort((a, b) => {
              const delta = stamp(a.buffer[0]) - stamp(b.buffer[0]);
              return (direction === 'asc' ? delta : -delta) || a.buffer[0].id.localeCompare(b.buffer[0].id);
            });
            if (!available.length) break;
            const item = available[0].buffer.shift();
            if (!seen.has(item.id)) { seen.add(item.id); selected.push(mapWordDoc(item)); }
          }
          dateStreams.splice(0, dateStreams.length, ...working);
          seen.forEach(id => dateSeen.add(id));
          const exhausted = dateStreams.every(stream => stream.done && !stream.buffer.length);
          const legacy = exhausted && (!counts || counts.total > dateSeen.size);
          return { words: selected, cursor: { phase: legacy ? 'legacy' : 'ordered' }, done: exhausted && !legacy, fromCache: false };
        }
        const constraints = [orderBy(phase === 'ordered' ? 'order' : documentId(), chronological ? direction : 'asc')];
        if (cursor?.last) constraints.push(startAfter(cursor.last));
        constraints.push(limit(size));
        let page;
        if (useInitialHead && !cursor) { useInitialHead = false; page = await initialHead; }
        else page = await getDocs(query(reference, ...constraints));
        const hasUnindexed = !counts || counts.total > counts.indexed;
        const exhausted = page.size < size;
        return {
          words: page.docs.filter(item => phase === 'ordered' || (chronological ? !dated(item.data()) : !Object.hasOwn(item.data(), 'order'))).map(mapWordDoc),
          cursor: exhausted && phase === 'ordered' && hasUnindexed
            ? { phase: 'legacy', last: null }
            : { phase, last: page.docs.at(-1) || cursor?.last || null },
          done: exhausted && (phase === 'legacy' || !hasUnindexed),
          fromCache: page.metadata.fromCache,
        };
      },
      async fetchCounts() {
        if (!current()) throw Object.assign(new Error('Dictionary owner changed.'), { code: 'dictionary/stale' });
        window.LootLinguaCloudBackoff?.assertAvailable();
        const results = await Promise.all([
          getCountFromServer(reference),
          getCountFromServer(query(reference, orderBy('order', 'asc'))),
          getCountFromServer(query(reference, where('starred', '==', true))),
        ]);
        return { total: results[0].data().count, indexed: results[1].data().count,
          starred: results[2].data().count };
      },
      onChange(rows, state) {
        if (!current()) return;
        if (rows !== lastRows && !window.__suppressCloudWordsSnapshot) {
          lastRows = rows;
          window.applyCloudWordsFromSnapshot?.(rows, { paged: true, fromOfflineCache: state.offline });
          if (!state.loading && (rows.length || state.complete) && !state.offline && !state.error) {
            clearTimeout(backupTimer);
            backupTimer = setTimeout(() => {
              if (!current()) return;
              try { localStorage.setItem(backupKey, JSON.stringify(rows.slice(0, 160))); }
              catch (_) { /* This is a read cache, not a save acknowledgement. */ }
            }, 600);
          }
        }
        window.dispatchEvent(new CustomEvent('lootlingua:dictionary-page-state', { detail: state }));
        if (!state.loading && (state.loaded || state.complete || state.error)) finishInitial();
      },
    });
    if (backoff?.reason?.()) {
      restoreOfflineDictionary(); finishInitial(); scheduleRecovery();
      window.addEventListener?.('online', recoverOnline);
      wordsUnsubscribe = () => {
        clearTimeout(recoveryTimer); clearTimeout(backupTimer); store.dispose();
        window.removeEventListener?.('online', recoverOnline);
      };
      return;
    }
    window.watchPersonalDictionaryRows = function(ids = []) {
      if (!current()) return;
      const wanted = [...new Set(ids.map(String))].filter(id => !headIds.has(id)).sort();
      const key = wanted.join('|');
      if (key === visibleKey) return;
      visibleKey = key;
      clearTimeout(visibleTimer);
      const wantedIds = new Set(wanted);
      visibleStops.forEach((entry, chunkKey) => {
        if (!entry.ids.every(id => wantedIds.has(id))) { entry.stop(); visibleStops.delete(chunkKey); }
      });
      if (!wanted.length) return;
      visibleTimer = setTimeout(() => {
        if (!current() || visibleKey !== key) return;
        const retained = new Set([...visibleStops.values()].flatMap(entry => entry.ids));
        const missing = wanted.filter(id => !retained.has(id));
        for (let offset = 0; offset < missing.length; offset += 30) {
          const idsChunk = missing.slice(offset, offset + 30), chunkKey = idsChunk.join('|');
          const stop = onSnapshot(query(reference, where(documentId(), 'in', idsChunk), limit(30)), snapshot => {
            if (!current() || visibleKey !== key || window.__suppressCloudWordsSnapshot) return;
            const changes = snapshot.docChanges();
            if (!changes.length) return;
            store.merge(changes.filter(change => change.type !== 'removed').map(change => mapWordDoc(change.doc)),
              changes.filter(change => change.type === 'removed').map(change => change.doc.id));
          }, error => console.warn('[Dictionary] Visible page listener:', error.code));
          visibleStops.set(chunkKey, { ids: idsChunk, stop });
        }
      }, 250);
    };
    store.refreshCounts().catch(error => console.warn('[Dictionary] Count unavailable:', error.code));
    (async () => {
      do { await store.next(); } while (!store.words().length && !store.state().complete);
    })().catch(error => {
      console.warn('loadWordsFromCloud:', error.code || error.message);
      if (current() && (error.code === 'dictionary/offline' || backoff?.classify?.(error).temporary)) {
        restoreOfflineDictionary();
      }
      finishInitial();
    });
    // A bounded head listener observes new records. It never subscribes to the
    // entire dictionary, and only merges into the page cache for this owner.
    let firstHead = true;
    const initialWaitTimer = setTimeout(() => rejectHead(Object.assign(new Error('Dictionary connection timed out.'), { code: 'dictionary/offline' })), 10000);
    const stopHeads = headConstraints.map((constraints, type) => onSnapshot(query(reference, ...constraints), { includeMetadataChanges: true }, snapshot => {
      if (!current() || window.__suppressCloudWordsSnapshot) return;
      if (firstHead) {
        if (snapshot.metadata.fromCache) return;
        headPages.set(type, snapshot);
        if (headPages.size < headConstraints.length) return;
        firstHead = false;
        headIds = new Set([...headPages.values()].flatMap(page => page.docs.map(item => item.id)));
        clearTimeout(initialWaitTimer);
        resolveHead(chronological ? { pages: headConstraints.map((_, index) => headPages.get(index)) } : snapshot);
        if (store.state().offline) { store.reset(); store.refreshCounts().catch(() => {}); store.next().catch(() => {}); }
        else if (store.state().error?.code === 'dictionary/offline') store.next().catch(() => {});
        return;
      }
      if (!snapshot.docChanges().length) return;
      if (snapshot.docs) { headPages.set(type, snapshot); headIds = new Set([...headPages.values()].flatMap(page => page.docs.map(item => item.id))); }
      const changed = snapshot.docChanges().filter(change => change.type !== 'removed').map(change => mapWordDoc(change.doc));
      if (chronological) changed.forEach(word => dateSeen.add(word.id));
      if (changed.length) store.merge(changed);
      snapshot.docChanges().filter(change => change.type === 'removed').forEach(async change => {
        try {
          const actual = await getDoc(change.doc.ref);
          if (current()) store.merge(actual.exists() ? [mapWordDoc(actual)] : [], actual.exists() ? [] : [change.doc.id]);
        } catch (_) { /* The next explicit refresh retries; do not infer deletion offline. */ }
      });
      store.refreshCounts().catch(() => {});
    }, error => {
      clearTimeout(initialWaitTimer); rejectHead(error);
      if (backoff?.classify?.(error).temporary) { backoff.pause(error); scheduleRecovery(); }
      else console.warn('[Dictionary] Head listener:', error.code);
    }));
    window.addEventListener?.('online', recoverOnline);
    wordsUnsubscribe = () => {
      clearTimeout(initialWaitTimer); clearTimeout(visibleTimer); clearTimeout(recoveryTimer); clearTimeout(backupTimer);
      window.removeEventListener?.('online', recoverOnline);
      visibleStops.forEach(entry => entry.stop()); stopHeads.forEach(stop => stop());
      rejectHead(Object.assign(new Error('Dictionary owner changed.'), { code: 'dictionary/stale' })); store.dispose();
    };
  }

  window.setPersonalDictionaryCloudSort = function(mode) {
    const user = auth.currentUser;
    if (!user) return false;
    if (window.LootLinguaDictionaryPages.current(user.uid)?.state().queryMode === mode) return true;
    window.cancelDictionaryFullDataRequest?.();
    wordsUnsubscribe?.();
    loadWordsFromCloud(user, mode);
    return true;
  };

  window.addEventListener?.('lootlingua:dictionary-outbox-confirmed', event => {
    const { item, result } = event.detail || {};
    if (item?.owner !== auth.currentUser?.uid || !result?.wordId) return;
    if (result.removedFrom && result.originalId) {
      const rows = readCustomWorldWordsFromStorage(result.removedFrom, item.owner).filter(word => String(word.id) !== result.originalId);
      writeCustomWorldWordsToStorage(result.removedFrom, rows, item.owner);
    }
    if (item.payload.worldId && !result.restored) {
      const worldId = item.payload.worldId;
      const rows = readCustomWorldWordsFromStorage(worldId, item.owner);
      if (result.removed) {
        writeCustomWorldWordsToStorage(worldId, rows.filter(word => String(word.id) !== result.wordId), item.owner);
      } else if (item.type === 'add' || item.type === 'transfer') {
        if (!rows.some(word => String(word.id) === result.wordId)) {
          writeCustomWorldWordsToStorage(worldId, [{ ...result.word, id: result.wordId }, ...rows], item.owner);
        }
      }
      return;
    }
    const favorites = window.__lootlinguaStarredViewSource;
    if (favorites?.owner === item.owner && favorites.words) {
      if (result.removed || result.hidden || item.payload.patch?.starred === false) favorites.words.delete(result.wordId);
      else if (item.payload.patch?.starred === true) favorites.words.set(result.wordId, { ...result.word, id: result.wordId });
    }
    if (result.removed || result.hidden || Object.hasOwn(item.payload.patch || {}, 'starred')) {
      try { localStorage.removeItem('lootlingua:personal-starred-preview:v1:' + encodeURIComponent(item.owner)); } catch (_) {}
    }
    const store = window.LootLinguaDictionaryPages?.current(item.owner);
    if (!store) return;
    const prior = store.words().find(word => String(word.id) === result.wordId);
    if (result.removed || result.hidden) {
      store.merge([], [result.wordId]);
    } else if (item.type === 'edit') {
      const patch = item.payload.patch;
      store.merge([{ ...(prior || item.payload.word), ...patch, id: result.wordId,
        ...(Object.hasOwn(patch, 'meaning') ? { translation: patch.meaning } : {}) }]);
    } else if (result.restored || item.type === 'transfer' || !prior) store.merge([{ ...prior, ...result.word, id: result.wordId }]);
  });
  window.addEventListener?.('lootlingua:dictionary-outbox', event => {
    const user = auth.currentUser;
    if (!user || event.detail?.owner !== user.uid) return;
    const store = window.LootLinguaDictionaryPages?.current(user.uid);
    if (store) window.applyCloudWordsFromSnapshot?.(store.words(), { paged: true, fromOfflineCache: store.state().offline });
    const worldId = window.getActiveCustomWorldId?.();
    if (worldId) window.applyCustomWorldWordsFromSnapshot?.(worldId, readCustomWorldWordsFromStorage(worldId, user.uid), { fromCache: true });
  });

  const starredReads = new Map();
  window.loadStarredPersonalWords = async function() {
    const user = auth.currentUser;
    if (!user) return [];
    const uid = user.uid;
    const generation = Number(window.__lootlinguaAuthGeneration) || 0;
    const current = () => auth.currentUser?.uid === uid && generation === (Number(window.__lootlinguaAuthGeneration) || 0);
    const store = window.LootLinguaDictionaryPages?.current(uid);
    if (store?.state().complete) return store.words();
    const backoff = window.LootLinguaCloudBackoff;
    const savedKey = 'lootlingua:personal-starred-preview:v1:' + encodeURIComponent(uid);
    const remembered = () => {
      try { return JSON.parse(localStorage.getItem(savedKey) || 'null'); }
      catch (_) { return null; }
    };
    const combine = (starred, authoritative) => {
      const ids = new Set(starred.map(word => String(word.id)));
      const available = store?.words() || [];
      return [...available.filter(word => !ids.has(String(word.id))).map(word => authoritative && word.starred ? { ...word, starred: false } : word), ...starred];
    };
    const saved = remembered();
    if (saved && Date.now() - saved.at < 30000 && !backoff?.reason?.()) return combine(saved.words, true);
    if (starredReads.has(uid)) return starredReads.get(uid);
    const promise = Promise.resolve().then(async () => {
      try {
        backoff?.assertAvailable?.();
        const snapshot = await getDocs(query(collection(db, 'users', uid, 'words'), where('starred', '==', true)));
        if (!current()) return [];
        if (snapshot.metadata?.fromCache) return combine(snapshot.docs.map(mapWordDoc), false);
        const words = snapshot.docs.map(mapWordDoc);
        try { localStorage.setItem(savedKey, JSON.stringify({ at: Date.now(), words })); } catch (_) {}
        return combine(words, true);
      } catch (error) {
        if (!current()) return [];
        if (!backoff?.classify?.(error).temporary) throw error;
        backoff.pause(error);
        return combine(saved?.words || [], false);
      }
    }).finally(() => { if (starredReads.get(uid) === promise) starredReads.delete(uid); });
    starredReads.set(uid, promise);
    return promise;
  };

  function mapWordDoc(d) {
    const data = d.data() || {};
    return {
      id:          d.id,
      word:        data.text || data.word || '',
      normalizedWord: data.normalizedWord || '',
      wordKey: data.wordKey || '',
      translation: data.translation || data.meaning || '',
      meaning:     data.meaning || data.translation || '',
      definition: data.definition || '',
      definition_ar: data.definition_ar || data.definitionAr || '',
      example:     data.example || '',
      exampleTranslation: data.exampleTranslation || '',
      partOfSpeech: data.partOfSpeech || '',
      category:    data.category || 'عام',
      level: data.level || data.difficulty || '',
      tags: Array.isArray(data.tags) ? data.tags : [],
      synonyms: Array.isArray(data.synonyms) ? data.synonyms : [],
      pronunciation: data.pronunciation || '',
      notes: data.notes || '',
      starred:     data.starred || false,
      forgetCount: data.forgetCount || 0,
      xpValue:     data.xpValue ?? 0,
      mastery_status: data.mastery_status || '',
      mastery_streak: Number(data.mastery_streak) || 0,
      last_recalled_at: data.last_recalled_at || null,
      first_recalled_at: data.first_recalled_at || null,
      last_recall_day: data.last_recall_day || '',
      last_recall_session_id: data.last_recall_session_id || '',
      last_quizzed_at: data.last_quizzed_at || null,
      quiz_seen_count: Number(data.quiz_seen_count) || 0,
      mastered_once: Boolean(data.mastered_once),
      firstMasteredAt: data.firstMasteredAt || null,
      hasEarnedMasteryXP: Boolean(data.hasEarnedMasteryXP),
      earnedTransitions: Array.isArray(data.earnedTransitions) ? data.earnedTransitions : [],
      remasteryAwardCount: Number(data.remasteryAwardCount) || 0,
      xpEconomyVersion: Number(data.xpEconomyVersion) || 0,
      hiddenFromDictionary: data.hiddenFromDictionary === true,
      hiddenFromDictionaryAt: data.hiddenFromDictionaryAt?.toDate
        ? data.hiddenFromDictionaryAt.toDate().toISOString()
        : (data.hiddenFromDictionaryAt || null),
      personalDictionaryState: data.personalDictionaryState === 'moved-to-private-world'
        ? 'moved-to-private-world'
        : 'active',
      order:       Number.isFinite(data.order) ? data.order : null,
      createdAt:   data.createdAt?.toDate ? data.createdAt.toDate().toISOString() : (data.createdAt || null)
    };
  }

  const USER_WORD_EDUCATIONAL_FIELDS = Object.freeze([
    'word', 'normalizedWord', 'wordKey', 'translation', 'definition',
    'definition_ar', 'example', 'exampleTranslation', 'partOfSpeech',
    'category', 'level', 'tags', 'synonyms', 'pronunciation', 'notes',
  ]);

  function wordLifecycleApi() {
    if (!window.LootLinguaWordLifecycle) {
      const error = new Error('Word lifecycle contract is unavailable.');
      error.code = 'word-lifecycle/unavailable';
      throw error;
    }
    return window.LootLinguaWordLifecycle;
  }

  function wordLifecycleError(code, message, cause) {
    const error = new Error(message || code, cause ? { cause } : undefined);
    error.code = code;
    return error;
  }

  function deterministicUserWordId(wordKey) {
    return `published_${String(wordKey || '').replace(/\//g, '_')}`.slice(0, 500);
  }

  function educationalWordFields(word, identity) {
    const source = word && typeof word === 'object' ? word : {};
    return {
      word: String(source.word || source.text || ''),
      normalizedWord: String(identity.normalizedWord || ''),
      wordKey: String(identity.wordKey || ''),
      translation: String(source.translation || source.meaning || ''),
      definition: String(source.definition || ''),
      definition_ar: String(source.definition_ar || source.definitionAr || ''),
      example: String(source.example || ''),
      exampleTranslation: String(source.exampleTranslation || ''),
      partOfSpeech: String(source.partOfSpeech || ''),
      category: String(source.category || ''),
      level: String(source.level || source.difficulty || source.cefrLevel || ''),
      tags: Array.isArray(source.tags) ? source.tags.map(String).filter(Boolean) : [],
      synonyms: Array.isArray(source.synonyms) ? source.synonyms.map(String).filter(Boolean) : [],
      pronunciation: String(source.pronunciation || ''),
      notes: String(source.notes || ''),
    };
  }

  function missingEducationalPatch(existing, incoming) {
    const patch = {};
    USER_WORD_EDUCATIONAL_FIELDS.forEach((field) => {
      const current = existing?.[field];
      const next = incoming?.[field];
      const currentEmpty = Array.isArray(current)
        ? current.length === 0
        : !String(current ?? '').trim() || (field === 'category' && current === 'عام' && next !== current);
      const nextPresent = Array.isArray(next)
        ? next.length > 0
        : Boolean(String(next ?? '').trim());
      if (currentEmpty && nextPresent) patch[field] = next;
    });
    if ((!existing?.text && !existing?.word) && incoming.word) patch.text = incoming.word;
    if (!existing?.meaning && incoming.translation) patch.meaning = incoming.translation;
    return patch;
  }

  function sourceIdentity(source, identity) {
    const lifecycle = wordLifecycleApi();
    const input = source && typeof source === 'object' ? source : {};
    const type = lifecycle.normalizeSourceType(input.type || input.addedFrom);
    const safe = (value) => String(value || '').trim().replace(/\//g, '_').slice(0, 500);
    let sourceId = '';
    if (type === 'published-gate') {
      sourceId = window.LootLinguaJourney.contentSourceId(input);
    } else if (type === 'level-placement') {
      sourceId = window.LootLinguaJourney.levelPlacementSourceId(input);
    } else if (type === 'private-world') {
      sourceId = `private_world_${safe(input.customWorldId)}`;
    } else if (type === 'dictionary-search') {
      sourceId = 'dictionary_search';
    } else if (type === 'import') {
      sourceId = `import_${safe(input.importId) || 'account'}`;
    } else {
      sourceId = 'manual';
    }
    if (!sourceId || sourceId.includes('/')) {
      throw wordLifecycleError('word-lifecycle/invalid-source', 'Word source is invalid.');
    }
    return { ...input, type, sourceId, wordKey: identity.wordKey };
  }

  function sourceDocumentPayload(source, operationId) {
    const payload = {
      addedFrom: source.type,
      operationId: String(operationId || `word-${source.sourceId}`).slice(0, 180),
      linkedAt: serverTimestamp(),
    };
    if (source.type === 'published-gate' || source.type === 'level-placement') {
      Object.assign(payload, {
        worldId: String(source.worldId || ''),
        rankId: String(source.rankId || ''),
        gateId: String(source.gateId || ''),
        contentWordId: String(source.contentWordId || ''),
      });
    }
    if (source.type === 'published-gate' && source.placementAssessmentId) {
      payload.placementAssessmentId = String(source.placementAssessmentId);
      payload.placementSeenAt = serverTimestamp();
    }
    if (source.type === 'level-placement') {
      Object.assign(payload, {
        type: 'level-placement',
        assessmentId: String(source.assessmentId || ''),
        cefrLevel: String(source.cefrLevel || ''),
        placementResult: source.placementResult === 'correct' ? 'correct' : 'incorrect',
      });
    }
    if (source.type === 'private-world') payload.customWorldId = String(source.customWorldId || '');
    if (source.type === 'import') payload.importId = String(source.importId || 'account');
    return payload;
  }

  function primarySourcePayload(source) {
    const payload = { sourceId: source.sourceId, addedFrom: source.type };
    ['worldId', 'rankId', 'gateId', 'contentWordId', 'customWorldId', 'importId']
      .forEach((field) => {
        if (source[field]) payload[field] = String(source[field]);
      });
    return payload;
  }

  function canonicalWordPayload(word, identity, legacyWordId, source) {
    const educational = educationalWordFields(word, identity);
    const hierarchy = source.type === 'published-gate' || source.type === 'level-placement';
    return {
      word: educational.word,
      normalizedWord: educational.normalizedWord,
      wordKey: educational.wordKey,
      translation: educational.translation,
      canonicalId: identity.wordKey,
      normalizationVersion: identity.normalizationVersion,
      masteryKey: identity.wordKey,
      legacyWordId,
      meaning: educational.translation,
      difficulty: educational.level,
      forgetCount: 0,
      ...(hierarchy ? {
        contentRefPath: `content_worlds/${source.worldId}/ranks/${source.rankId}/gates/${source.gateId}/words/${source.contentWordId}`,
      } : {}),
      primarySource: primarySourcePayload(source),
      sourceCount: 1,
      eligibleEvidenceCount: 0,
      lastEligibleEvidenceAt: null,
      lastEvidenceEventId: '',
      evidenceVersion: 1,
      schemaVersion: 1,
      createdAt: serverTimestamp(),
      joinedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  function legacyWordPayload(uid, word, identity, options) {
    const educational = educationalWordFields(word, identity);
    const hidden = options?.hiddenOnCreate === true;
    return {
      ...educational,
      text: educational.word,
      category: educational.category || 'عام',
      meaning: educational.translation,
      starred: Boolean(word?.starred),
      forgetCount: Number(word?.forgetCount) || 0,
      userId: uid,
      xpValue: word?.xpValue ?? 0,
      mastery_status: word?.mastery_status || 'New',
      mastery_streak: Number(word?.mastery_streak) || 0,
      last_recalled_at: word?.last_recalled_at || null,
      first_recalled_at: word?.first_recalled_at || null,
      last_recall_day: word?.last_recall_day || '',
      last_recall_session_id: word?.last_recall_session_id || '',
      last_quizzed_at: word?.last_quizzed_at || null,
      quiz_seen_count: Number(word?.quiz_seen_count) || 0,
      mastered_once: Boolean(word?.mastered_once),
      firstMasteredAt: word?.firstMasteredAt || null,
      hasEarnedMasteryXP: Boolean(word?.hasEarnedMasteryXP),
      earnedTransitions: Array.isArray(word?.earnedTransitions) ? word.earnedTransitions : [],
      remasteryAwardCount: Number(word?.remasteryAwardCount) || 0,
      xpEconomyVersion: Number(word?.xpEconomyVersion) || 0,
      hiddenFromDictionary: hidden,
      hiddenFromDictionaryAt: hidden ? serverTimestamp() : null,
      personalDictionaryState:
        (options?.personalDictionaryState || word?.personalDictionaryState) === 'moved-to-private-world'
          ? 'moved-to-private-world'
          : 'active',
      order: Number.isFinite(word?.order) ? word.order : 0,
      createdAt: word?.createdAt || serverTimestamp(),
    };
  }

  function privateWorldMembershipId(wordKey) {
    return deterministicUserWordId(wordKey);
  }

  function privateWorldMembershipRef(uid, worldId, wordKey) {
    return doc(
      db,
      'users',
      uid,
      'customWorlds',
      String(worldId),
      'words',
      privateWorldMembershipId(wordKey)
    );
  }

  async function upsertUserWordWithSource(input = {}) {
    const user = auth.currentUser;
    if (!user) throw wordLifecycleError('word-lifecycle/sign-in-required', 'Sign in is required.');
    const generation = Number(window.__lootlinguaAuthGeneration) || 0;
    const assertCurrent = () => {
      if (auth.currentUser?.uid !== user.uid || generation !== (Number(window.__lootlinguaAuthGeneration) || 0)) throw wordLifecycleError('auth/identity-changed', 'The account changed during the word write.');
    };
    window.LootLinguaCloudBackoff?.assertAvailable();
    if (auth.currentUser?.uid !== user.uid) throw wordLifecycleError('word-lifecycle/user-mismatch', 'Word owner changed.');
    if (input.uid && String(input.uid) !== user.uid) {
      throw wordLifecycleError('word-lifecycle/user-mismatch', 'Word owner does not match the signed-in user.');
    }
    const lifecycle = wordLifecycleApi();
    const word = input.word && typeof input.word === 'object' ? input.word : { word: input.word };
    const identity = lifecycle.normalizeIdentity(word);
    if (!identity.normalizedWord || !identity.wordKey) {
      throw wordLifecycleError('word-lifecycle/invalid-word', 'Word identity is invalid.');
    }
    if (word.wordKey && String(word.wordKey) !== identity.wordKey) {
      throw wordLifecycleError('word-lifecycle/identity-mismatch', 'Word identity is inconsistent.');
    }
    const source = sourceIdentity(input.source, identity);
    const canonicalRef = doc(db, 'users', user.uid, 'contentWords', identity.wordKey);
    const sourceRef = doc(canonicalRef, 'sources', source.sourceId);
    const membershipRef = input.privateWorldMembership === true && source.type === 'private-world'
      ? privateWorldMembershipRef(user.uid, source.customWorldId, identity.wordKey)
      : null;
    const removePrivateWorldId = String(input.removePrivateWorldId || '').trim();
    const removePrivateSource = removePrivateWorldId &&
      !(source.type === 'private-world' && source.customWorldId === removePrivateWorldId)
      ? sourceIdentity({ type: 'private-world', customWorldId: removePrivateWorldId }, identity)
      : null;
    const removePrivateSourceRef = removePrivateSource
      ? doc(canonicalRef, 'sources', removePrivateSource.sourceId)
      : null;
    const removePrivateMembershipId = String(
      input.removePrivateMembershipId || privateWorldMembershipId(identity.wordKey)
    ).replace(/\//g, '_').slice(0, 500);
    const removePrivateMembershipRef = removePrivateSource
      ? doc(
        db,
        'users',
        user.uid,
        'customWorlds',
        removePrivateWorldId,
        'words',
        removePrivateMembershipId
      )
      : null;
    const pages = window.LootLinguaDictionaryPages?.current(user.uid);
    let localWord = lifecycle.findUserWordByKey((pages?.words() || window.words || []).filter(row => !String(row.id || '').startsWith('pending-word-')), identity.wordKey);
    if (!input.existingWordId && !localWord) {
      if (pages && !pages.state().complete) {
        const candidate = await getDoc(canonicalRef);
        assertCurrent();
        if (!candidate.exists()) {
          if (pages.state().offline) throw wordLifecycleError('dictionary/offline', 'The server dictionary is still reconnecting.');
          await pages.ensureComplete();
        }
        localWord = lifecycle.findUserWordByKey(pages.words(), identity.wordKey);
      }
    }
    const splitLegacyProjection = source.type === 'published-gate' ||
      source.type === 'level-placement';
    const trace = window.LootLinguaOperations?.startTrace('word-source-upsert', {
      sourceType: source.type,
      hasPrivateWorldMembership: Boolean(membershipRef),
    });

    try {
      const result = await runTransaction(db, async (transaction) => {
        const [canonicalSnapshot, sourceSnapshot, removePrivateSourceSnapshot] = await Promise.all([
          transaction.get(canonicalRef),
          transaction.get(sourceRef),
          removePrivateSourceRef
            ? transaction.get(removePrivateSourceRef)
            : Promise.resolve(null),
        ]);
        trace?.count('firestoreReads', removePrivateSourceRef ? 3 : 2);
        const canonical = canonicalSnapshot.exists() ? canonicalSnapshot.data() : null;
        const legacyWordId = String(
          input.existingWordId || canonical?.legacyWordId || (String(localWord?.id || '').startsWith('pending-word-') ? '' : localWord?.id) ||
          deterministicUserWordId(identity.wordKey)
        );
        const legacyRef = doc(db, 'users', user.uid, 'words', legacyWordId);
        const [legacySnapshot, membershipSnapshot, removePrivateMembershipSnapshot] = await Promise.all([
          transaction.get(legacyRef),
          membershipRef ? transaction.get(membershipRef) : Promise.resolve(null),
          removePrivateMembershipRef
            ? transaction.get(removePrivateMembershipRef)
            : Promise.resolve(null),
        ]);
        trace?.count(
          'firestoreReads',
          1 + (membershipRef ? 1 : 0) + (removePrivateMembershipRef ? 1 : 0)
        );
        const legacy = legacySnapshot.exists() ? legacySnapshot.data() : null;
        if (input.replayTransfer === true && removePrivateSource && !removePrivateMembershipSnapshot?.exists()) {
          const same = source.type === 'manual' && sourceSnapshot.exists() && legacy &&
            lifecycle.getPersonalDictionaryState(legacy) === 'active' &&
            (legacy.word || legacy.text) === (word.word || word.text) &&
            (legacy.meaning ?? legacy.translation ?? '') === (word.meaning ?? word.translation ?? '');
          if (same || (membershipSnapshot?.exists() && sourceSnapshot.exists())) {
            return { wordId: legacyWordId, membershipWordId: membershipRef?.id || '', wordKey: identity.wordKey };
          }
          throw wordLifecycleError('failed-precondition', 'The source membership is no longer in this world.');
        }
        const incomingLegacy = legacyWordPayload(user.uid, word, identity, input);
        const educationalPatch = legacy ? missingEducationalPatch(legacy, incomingLegacy) : {};
        const movedDictionaryFields = {};
        if (source.type === 'manual' && removePrivateWorldId && !removePrivateMembershipSnapshot?.exists()) {
          throw wordLifecycleError(
            'word-lifecycle/source-membership-missing',
            'The source word is no longer in this private world. Reload before trying to move it again.'
          );
        }
        if (source.type === 'manual' && removePrivateMembershipSnapshot?.exists()) {
          const moved = removePrivateMembershipSnapshot.data() || {};
          const movedIdentity = lifecycle.normalizeIdentity(moved);
          if (movedIdentity.wordKey !== identity.wordKey ||
              (moved.wordKey && moved.wordKey !== identity.wordKey)) {
            throw wordLifecycleError('word-lifecycle/identity-mismatch', 'The moved word identity is inconsistent.');
          }
          // An explicit move must preserve the saved private dictionary edits
          // before deleting their only membership. Learning and identity stay
          // owned by the destination; canonical published content stays intact.
          ['example', 'category', 'starred', 'order'].forEach((field) => {
            if (Object.prototype.hasOwnProperty.call(moved, field)) movedDictionaryFields[field] = moved[field];
          });
          movedDictionaryFields.word = moved.word || moved.text;
          movedDictionaryFields.text = movedDictionaryFields.word;
          movedDictionaryFields.meaning = moved.meaning ?? moved.translation ?? '';
          movedDictionaryFields.translation = movedDictionaryFields.meaning;
        }
        const wasHidden = legacy?.hiddenFromDictionary === true;
        assertCurrent();
        const restored = Boolean(input.restoreHidden === true && wasHidden);
        const sourceLinked = !sourceSnapshot.exists();
        const sourceRemoved = Boolean(removePrivateSourceSnapshot?.exists());
        const created = !canonicalSnapshot.exists() && !legacySnapshot.exists();

        if (!canonicalSnapshot.exists()) {
          transaction.set(canonicalRef, canonicalWordPayload(
            word,
            identity,
            legacyWordId,
            source
          ));
          trace?.count('firestoreWrites');
        } else {
          const needsWordKey = splitLegacyProjection && !Object.hasOwn(canonical, 'wordKey') &&
            canonical.canonicalId === identity.wordKey && canonical.masteryKey === identity.wordKey &&
            canonical.normalizedWord === identity.normalizedWord;
          const countChanged = sourceLinked !== sourceRemoved;
          if (needsWordKey || countChanged) {
            const patch = needsWordKey ? { wordKey: identity.wordKey } : {};
            if (countChanged) patch.sourceCount = Math.max(
              0,
              (Number(canonical?.sourceCount) || 0) +
                (sourceLinked ? 1 : 0) -
                (sourceRemoved ? 1 : 0)
            );
            transaction.update(canonicalRef, { ...patch, updatedAt: serverTimestamp() });
            trace?.count('firestoreWrites');
          }
        }

        const legacyProjectionPending = splitLegacyProjection && !legacySnapshot.exists();
        if (!legacySnapshot.exists() && !legacyProjectionPending) {
          transaction.set(legacyRef, { ...incomingLegacy, ...movedDictionaryFields });
          trace?.count('firestoreWrites');
        } else if (legacySnapshot.exists()) {
          const patch = { ...educationalPatch, ...movedDictionaryFields };
          const requestedPersonalState = input.personalDictionaryState === 'moved-to-private-world'
            ? 'moved-to-private-world'
            : (input.personalDictionaryState === 'active' ? 'active' : '');
          if (
            requestedPersonalState &&
            lifecycle.getPersonalDictionaryState(legacy) !== requestedPersonalState
          ) {
            patch.personalDictionaryState = requestedPersonalState;
          }
          if (restored) {
            patch.hiddenFromDictionary = false;
            patch.hiddenFromDictionaryAt = null;
          }
          if (Object.keys(patch).length) {
            transaction.update(legacyRef, patch);
            trace?.count('firestoreWrites');
          }
        }
        if (sourceLinked) {
          transaction.set(sourceRef, sourceDocumentPayload(source, input.operationId));
          trace?.count('firestoreWrites');
        }
        const membershipLinked = Boolean(membershipRef && !membershipSnapshot?.exists());
        if (membershipLinked) {
          transaction.set(membershipRef, legacyWordPayload(user.uid, word, identity, {
            hiddenOnCreate: false,
            personalDictionaryState: input.personalDictionaryState,
          }));
          trace?.count('firestoreWrites');
        } else if (
          membershipRef &&
          membershipSnapshot?.exists() &&
          input.personalDictionaryState &&
          lifecycle.getPersonalDictionaryState(membershipSnapshot.data()) !==
            input.personalDictionaryState
        ) {
          transaction.update(membershipRef, {
            personalDictionaryState: input.personalDictionaryState,
          });
          trace?.count('firestoreWrites');
        }
        if (sourceRemoved) {
          transaction.delete(removePrivateSourceRef);
          trace?.count('firestoreWrites');
        }
        const membershipRemoved = Boolean(removePrivateMembershipSnapshot?.exists());
        if (membershipRemoved) {
          transaction.delete(removePrivateMembershipRef);
          trace?.count('firestoreWrites');
        }

        const updatedMissingFields = Object.keys(educationalPatch).length > 0;
        const flags = {
          created,
          restored,
          sourceLinked: !created && !restored && sourceLinked,
          alreadyLinked: !created && !restored && !sourceLinked && !updatedMissingFields,
          updatedMissingFields: !created && !restored && !sourceLinked && updatedMissingFields,
        };
        return {
          status: lifecycle.resultType(flags),
          ...flags,
          educationalFieldsUpdated: Object.keys(educationalPatch),
          hiddenPreserved: wasHidden && !restored,
          personalDictionaryState: input.personalDictionaryState ||
            lifecycle.getPersonalDictionaryState(legacy || incomingLegacy),
          wordKey: identity.wordKey,
          wordId: legacyWordId,
          sourceId: source.sourceId,
          sourceType: source.type,
          linked: sourceLinked,
          membershipLinked,
          membershipRemoved,
          sourceRemoved,
          membershipWordId: membershipRef ? privateWorldMembershipId(identity.wordKey) : '',
          existingWord: !created,
          restoredReady: restored,
          legacyProjectionPending,
          legacyProjection: legacyProjectionPending
            ? { reference: legacyRef, payload: incomingLegacy }
            : null,
        };
      });
      assertCurrent();
      if (result.legacyProjectionPending && result.legacyProjection) {
        const projection = result.legacyProjection;
        await runTransaction(db, async (transaction) => {
          const snapshot = await transaction.get(projection.reference);
          assertCurrent();
          trace?.count('firestoreReads');
          if (snapshot.exists()) return;
          transaction.set(projection.reference, projection.payload);
          trace?.count('firestoreWrites');
        });
      }
      delete result.legacyProjection;
      delete result.legacyProjectionPending;
      trace?.stage('transaction-complete').end({ status: result.status });
      return result;
    } catch (error) {
      trace?.warn(error?.code || error?.message || 'word-source-upsert-failed').end({ failed: true });
      if (!error.code) error.code = 'word-lifecycle/failed';
      throw error;
    }
  }

  function guestMigrationError(code, message, details = {}) {
    const error = wordLifecycleError(code, message);
    Object.assign(error, details);
    return error;
  }

  // Guest words are normally new for the destination account. Creating the
  // lifecycle trio in one transaction per chunk avoids a round-trip per word.
  // Existing records still use the transactional lifecycle writer so their
  // account data is merged rather than overwritten.
  async function migrateGuestWordsToCloud(guestWords, options = {}) {
    const user = auth.currentUser;
    if (!user) {
      throw guestMigrationError(
        'guest-migration/sign-in-required',
        'A signed-in user is required to migrate guest words.'
      );
    }
    const ownerId = user.uid;
    const ownerGeneration = Number(window.__lootlinguaAuthGeneration) || 0;
    const assertCurrentOwner = () => {
      if (auth.currentUser?.uid !== ownerId ||
          (Number(window.__lootlinguaAuthGeneration) || 0) !== ownerGeneration) {
        throw guestMigrationError(
          'guest-migration/identity-changed',
          'The signed-in user changed during guest migration.'
        );
      }
    };
    const lifecycle = wordLifecycleApi();
    const importId = String(options.importId || 'guest-migration').trim() || 'guest-migration';
    const operationId = String(options.operationId || 'guest-migration').trim() || 'guest-migration';
    const onProgress = typeof options.onProgress === 'function' ? options.onProgress : null;
    const unique = [];
    const seen = new Set();

    (Array.isArray(guestWords) ? guestWords : []).forEach((word, index) => {
      const identity = lifecycle.normalizeIdentity(word);
      if (!identity.wordKey || !identity.normalizedWord) {
        throw guestMigrationError(
          'guest-migration/invalid-word',
          'A guest word has no valid identity.',
          { wordIndex: index, word: word?.word || word?.text || '' }
        );
      }
      if (seen.has(identity.wordKey)) return;
      seen.add(identity.wordKey);
      unique.push({ word, identity, index });
    });

    const results = [];
    // Every item makes three writes and two existsAfter checks; six safely
    // remains below the Rules document-access limit for one atomic request.
    const batchSize = 6;
    const trace = window.LootLinguaOperations?.startTrace('guest-word-migration', {
      ownerId,
      wordCount: unique.length,
    });

    try {
      for (let offset = 0; offset < unique.length; offset += batchSize) {
        assertCurrentOwner();
        const chunk = unique.slice(offset, offset + batchSize).map((item) => {
          const source = sourceIdentity({ type: 'import', importId }, item.identity);
          const canonicalRef = doc(db, 'users', ownerId, 'contentWords', item.identity.wordKey);
          const legacyWordId = deterministicUserWordId(item.identity.wordKey);
          return {
            ...item,
            source,
            canonicalRef,
            sourceRef: doc(canonicalRef, 'sources', source.sourceId),
            legacyWordId,
            legacyRef: doc(db, 'users', ownerId, 'words', legacyWordId),
          };
        });
        assertCurrentOwner();
        let existing;
        try {
          // The Web SDK has no create-only batch operation. Read the destination
          // inside the transaction so a concurrent write reroutes to the merge.
          const completed = await runTransaction(db, async (transaction) => {
            assertCurrentOwner();
            const existence = await Promise.all(chunk.flatMap((item) => [
              transaction.get(item.canonicalRef),
              transaction.get(item.sourceRef),
              transaction.get(item.legacyRef),
            ]));
            assertCurrentOwner();
            trace?.count('firestoreReads', existence.length);
            const fresh = [];
            const known = [];
            chunk.forEach((item, index) => {
              const base = index * 3;
              if (existence.slice(base, base + 3).some(snapshot => snapshot.exists())) {
                known.push(item);
                return;
              }
              transaction.set(item.canonicalRef, canonicalWordPayload(
                item.word, item.identity, item.legacyWordId, item.source
              ));
              transaction.set(item.legacyRef, legacyWordPayload(ownerId, item.word, item.identity, {
                hiddenOnCreate: false,
                personalDictionaryState: 'active',
              }));
              transaction.set(item.sourceRef, sourceDocumentPayload(item.source, operationId));
              fresh.push(item);
            });
            return { fresh, known };
          });
          assertCurrentOwner();
          existing = completed.known;
          trace?.count('firestoreWrites', completed.fresh.length * 3);
          completed.fresh.forEach((item) => results.push({
            status: 'created',
            created: true,
            wordId: item.legacyWordId,
            wordKey: item.identity.wordKey,
            wordIndex: item.index,
          }));
        } catch (error) {
          assertCurrentOwner();
          if (error?.code === 'permission-denied' || error?.code === 'unauthenticated') {
            throw guestMigrationError(
              'guest-migration/firestore-write-denied',
              'Firestore rejected the guest-word migration transaction.',
              { cause: error, firestoreCode: error?.code || '' }
            );
          }
          existing = chunk;
        }

        for (const item of existing) {
          try {
            assertCurrentOwner();
            const result = await upsertUserWordWithSource({
              uid: ownerId,
              word: item.word,
              source: { type: 'import', importId },
              restoreHidden: true,
              personalDictionaryState: 'active',
              operationId,
            });
            assertCurrentOwner();
            results.push({ ...result, wordIndex: item.index });
          } catch (error) {
            assertCurrentOwner();
            throw guestMigrationError(
              'guest-migration/word-upsert-failed',
              'Firestore could not merge a guest word into the account.',
              {
                cause: error,
                firestoreCode: error?.code || '',
                wordIndex: item.index,
                word: item.word?.word || item.word?.text || '',
              }
            );
          }
        }
        onProgress?.({ completed: results.length, total: unique.length });
        assertCurrentOwner();
      }
      assertCurrentOwner();
      trace?.stage('complete').end({ migrated: results.length });
      return results;
    } catch (error) {
      assertCurrentOwner();
      trace?.warn(error?.code || error?.message || 'guest-word-migration-failed').end({ failed: true });
      throw error;
    }
  }

  async function getUserWordSourceSummary(wordOrKey) {
    const user = auth.currentUser;
    if (!user) throw wordLifecycleError('word-lifecycle/sign-in-required', 'Sign in is required.');
    const lifecycle = wordLifecycleApi();
    const wordKey = lifecycle.wordKeyOf(wordOrKey);
    if (!wordKey) return lifecycle.summarizeSources([]);
    const canonicalRef = doc(db, 'users', user.uid, 'contentWords', wordKey);
    const canonicalSnapshot = await getDoc(canonicalRef);
    if (!canonicalSnapshot.exists()) return lifecycle.summarizeSources([]);
    const snapshot = await getDocs(collection(canonicalRef, 'sources'));
    return lifecycle.summarizeSources(snapshot.docs.map((item) => ({
      sourceId: item.id,
      ...(item.data() || {}),
    })));
  }

  async function getPrivateWorldRemovalImpact(worldId, wordOrKey) {
    const user = auth.currentUser;
    if (!user) throw wordLifecycleError('word-lifecycle/sign-in-required', 'Sign in is required.');
    const lifecycle = wordLifecycleApi();
    const wordKey = lifecycle.wordKeyOf(wordOrKey);
    if (!wordKey) {
      return {
        wordKey: '',
        legacyWordId: '',
        personalDictionaryState: 'active',
        privateWorldCount: 0,
        hasJourneySource: false,
        requiresDisposition: false,
        sourceSummary: lifecycle.summarizeSources([]),
      };
    }
    window.LootLinguaCloudBackoff?.assertAvailable?.();
    const canonicalRef = doc(db, 'users', user.uid, 'contentWords', wordKey);
    const canonicalSnapshot = await getDocFromServer(canonicalRef);
    const canonical = canonicalSnapshot.exists() ? canonicalSnapshot.data() : {};
    const legacyWordId = String(canonical.legacyWordId || '');
    const [legacySnapshot, sourceSummary] = await Promise.all([
      legacyWordId
        ? getDocFromServer(doc(db, 'users', user.uid, 'words', legacyWordId))
        : Promise.resolve(null),
      canonicalSnapshot.exists() ? getDocsFromServer(collection(canonicalRef, 'sources')).then(snapshot =>
        lifecycle.summarizeSources(snapshot.docs.map(item => ({ sourceId: item.id, ...item.data() }))))
        : Promise.resolve(lifecycle.summarizeSources([])),
    ]);
    const personalDictionaryState = lifecycle.getPersonalDictionaryState(
      legacySnapshot?.exists() ? legacySnapshot.data() : wordOrKey
    );
    const privateWorldCount = sourceSummary.privateWorldSources.filter((source) =>
      String(source.customWorldId || '') !== ''
    ).length;
    return {
      wordKey,
      legacyWordId,
      personalDictionaryState,
      privateWorldCount,
      hasJourneySource: sourceSummary.hasJourneySource,
      requiresDisposition:
        personalDictionaryState === 'moved-to-private-world' && privateWorldCount <= 1,
      sourceSummary,
      canonicalSourceCount: Number(canonical.sourceCount) || 0,
      canonicalUpdatedAt: canonical.updatedAt?.toMillis?.() || 0,
      removingWorldId: String(worldId || ''),
    };
  }

  async function removePrivateWorldMembership(worldId, membershipWordId, wordOrKey, options = {}) {
    const user = auth.currentUser;
    if (!user || !worldId || !membershipWordId) {
      throw wordLifecycleError(
        'word-lifecycle/invalid-private-membership',
        'Private world membership is unavailable.'
      );
    }
    const lifecycle = wordLifecycleApi();
    const identity = lifecycle.normalizeIdentity(wordOrKey || {});
    const wordKey = identity.wordKey;
    const membershipRef = doc(
      db,
      'users',
      user.uid,
      'customWorlds',
      String(worldId),
      'words',
      String(membershipWordId)
    );
    if (!wordKey) {
      await deleteDoc(membershipRef);
      return { removed: true, sourceRemoved: false, sourceCount: null };
    }

    const impact = options.impact || await getPrivateWorldRemovalImpact(worldId, wordOrKey);
    const disposition = String(options.disposition || '');
    if (impact.requiresDisposition && !['return-personal', 'keep-hidden', 'delete'].includes(disposition)) {
      const error = wordLifecycleError(
        'word-lifecycle/disposition-required',
        'Choose what happens to the word after its final private-world membership is removed.'
      );
      error.impact = impact;
      throw error;
    }
    if (disposition === 'delete' && impact.hasJourneySource) {
      throw wordLifecycleError(
        'word-lifecycle/journey-delete-forbidden',
        'Journey-linked words cannot be deleted.'
      );
    }

    const canonicalRef = doc(db, 'users', user.uid, 'contentWords', wordKey);
    const source = sourceIdentity({ type: 'private-world', customWorldId: String(worldId) }, identity);
    const sourceRef = doc(canonicalRef, 'sources', source.sourceId);
    const trace = window.LootLinguaOperations?.startTrace('private-world-membership-remove');
    try {
      const result = await runTransaction(db, async (transaction) => {
        const [canonicalSnapshot, sourceSnapshot, membershipSnapshot] = await Promise.all([
          transaction.get(canonicalRef),
          transaction.get(sourceRef),
          transaction.get(membershipRef),
        ]);
        trace?.count('firestoreReads', 3);
        const canonical = canonicalSnapshot.exists() ? canonicalSnapshot.data() : null;
        const legacyWordId = String(canonical?.legacyWordId || '');
        if (!membershipSnapshot.exists() && !sourceSnapshot.exists()) return { removed: true, sourceRemoved: false };
        if (legacyWordId !== impact.legacyWordId || (Number(canonical?.sourceCount) || 0) !== impact.canonicalSourceCount ||
            (canonical?.updatedAt?.toMillis?.() || 0) !== impact.canonicalUpdatedAt) {
          throw wordLifecycleError('failed-precondition', 'Word membership changed on another device.');
        }
        const legacyRef = legacyWordId
          ? doc(db, 'users', user.uid, 'words', legacyWordId)
          : null;
        const legacySnapshot = legacyRef ? await transaction.get(legacyRef) : null;
        if (legacyRef) trace?.count('firestoreReads');

        if (auth.currentUser?.uid !== user.uid) throw wordLifecycleError('auth/identity-changed', 'The account changed.');
        const isMoved = legacySnapshot?.exists() &&
          lifecycle.getPersonalDictionaryState(legacySnapshot.data()) === 'moved-to-private-world';
        if (isMoved && impact.privateWorldCount <= 1 && !disposition) {
          const error = wordLifecycleError('word-lifecycle/disposition-required', 'Choose what should happen to the word.');
          error.impact = { ...impact, requiresDisposition: true };
          throw error;
        }
        if (membershipSnapshot.exists()) {
          transaction.delete(membershipRef);
          trace?.count('firestoreWrites');
        }
        const sourceRemoved = sourceSnapshot.exists();
        const deletePersonal = disposition === 'delete' && impact.privateWorldCount <= 1 && legacySnapshot?.exists();
        let sourceCount = Math.max(0, (Number(canonical?.sourceCount) || 0) - (sourceRemoved ? 1 : 0));
        if (sourceRemoved) {
          transaction.delete(sourceRef);
          trace?.count('firestoreWrites');
        }
        if (deletePersonal) {
          for (const existingSource of impact.sourceSummary.sources) {
            if (existingSource.sourceId === source.sourceId) continue;
            transaction.delete(doc(canonicalRef, 'sources', existingSource.sourceId));
            trace?.count('firestoreWrites');
          }
          sourceCount = 0;
        }
        if ((sourceRemoved || deletePersonal) && canonicalSnapshot.exists()) {
          transaction.update(canonicalRef, { sourceCount, updatedAt: serverTimestamp() });
          trace?.count('firestoreWrites');
        }
        const deleteOrphanedLegacy = Boolean(legacySnapshot?.exists() && disposition !== 'return-personal' &&
          (deletePersonal || (disposition !== 'keep-hidden' && legacySnapshot.data()?.hiddenFromDictionary === true && sourceCount === 0)));
        if (deleteOrphanedLegacy) {
          transaction.delete(legacyRef);
          trace?.count('firestoreWrites');
        } else if (disposition === 'return-personal' && legacySnapshot?.exists()) {
          const data = legacySnapshot.data();
          const patch = {};
          if (lifecycle.getPersonalDictionaryState(data) !== 'active') patch.personalDictionaryState = 'active';
          if (data.hiddenFromDictionary === true) Object.assign(patch, { hiddenFromDictionary: false, hiddenFromDictionaryAt: null });
          if (Object.keys(patch).length) {
            transaction.update(legacyRef, patch);
            trace?.count('firestoreWrites');
          }
        }
        return {
          removed: membershipSnapshot.exists(),
          sourceRemoved,
          sourceCount,
          deletedOrphanedWord: deleteOrphanedLegacy,
          disposition: disposition || 'remove-membership',
          impact,
        };
      });
      trace?.stage('transaction-complete').end(result);
      return result;
    } catch (error) {
      trace?.warn(error?.code || error?.message || 'private-membership-remove-failed')
        .end({ failed: true });
      throw error;
    }
  }

  async function setUserWordDictionaryVisibility(wordId, visible) {
    const user = auth.currentUser;
    if (!user || !wordId) throw wordLifecycleError('word-lifecycle/invalid-word', 'Word is unavailable.');
    await updateDoc(doc(db, 'users', user.uid, 'words', String(wordId)), {
      hiddenFromDictionary: !visible,
      hiddenFromDictionaryAt: visible ? null : serverTimestamp(),
    });
    return { wordId: String(wordId), hiddenFromDictionary: !visible };
  }

  async function setPersonalDictionaryState(wordId, state) {
    const user = auth.currentUser;
    if (!user || !wordId) throw wordLifecycleError('word-lifecycle/invalid-word', 'Word is unavailable.');
    const nextState = state === 'moved-to-private-world' ? 'moved-to-private-world' : 'active';
    await updateDoc(doc(db, 'users', user.uid, 'words', String(wordId)), {
      personalDictionaryState: nextState,
    });
    return { wordId: String(wordId), personalDictionaryState: nextState };
  }

  async function deletePersonalUserWord(wordId, wordOrKey, knownSourceSummary) {
    const user = auth.currentUser;
    if (!user || !wordId) {
      throw wordLifecycleError('word-lifecycle/invalid-word', 'Word is unavailable.');
    }
    const lifecycle = wordLifecycleApi();
    const wordKey = lifecycle.wordKeyOf(wordOrKey);
    const legacyRef = doc(db, 'users', user.uid, 'words', String(wordId));
    if (!wordKey) {
      await deleteDoc(legacyRef);
      return { deleted: true, wordId: String(wordId), sourceCount: 0 };
    }
    const canonicalRef = doc(db, 'users', user.uid, 'contentWords', wordKey);
    const summary = knownSourceSummary || await getUserWordSourceSummary(wordKey);
    if (summary?.hasJourneySource) {
      throw wordLifecycleError(
        'word-lifecycle/journey-delete-forbidden',
        'Journey-linked words must be hidden instead of deleted.'
      );
    }
    const canonicalSnapshot = await getDoc(canonicalRef);
    const batch = writeBatch(db);
    batch.delete(legacyRef);
    (summary?.sources || []).forEach((source) => {
      if (!source?.sourceId || lifecycle.isJourneySourceType(source.addedFrom)) return;
      batch.delete(doc(canonicalRef, 'sources', String(source.sourceId)));
    });
    if (
      canonicalSnapshot.exists() &&
      Number.isFinite(Number(canonicalSnapshot.data()?.sourceCount)) &&
      Number(canonicalSnapshot.data().sourceCount) > 0
    ) {
      batch.update(canonicalRef, { sourceCount: 0, updatedAt: serverTimestamp() });
    }
    await batch.commit();
    return {
      deleted: true,
      wordId: String(wordId),
      wordKey,
      sourceCount: (summary?.sources || []).length,
    };
  }

  window.LootLinguaWordLifecycleCloud = Object.freeze({
    upsertUserWordWithSource,
    migrateGuestWordsToCloud,
    getUserWordSourceSummary,
    setUserWordDictionaryVisibility,
    setPersonalDictionaryState,
    deletePersonalUserWord,
    getPrivateWorldRemovalImpact,
    removePrivateWorldMembership,
  });
  window.upsertUserWordWithSource = upsertUserWordWithSource;
  window.migrateGuestWordsToCloud = migrateGuestWordsToCloud;
  window.getUserWordSourceSummary = getUserWordSourceSummary;
  window.hideUserWordFromDictionary = (wordId) => setUserWordDictionaryVisibility(wordId, false);
  window.restoreUserWordToDictionary = (wordId) => setUserWordDictionaryVisibility(wordId, true);
  window.setPersonalDictionaryState = setPersonalDictionaryState;
  window.returnUserWordToPersonalDictionary = (wordId) => setPersonalDictionaryState(wordId, 'active');
  window.deletePersonalUserWord = deletePersonalUserWord;
  window.getPrivateWorldRemovalImpact = getPrivateWorldRemovalImpact;
  window.removePrivateWorldMembership = removePrivateWorldMembership;

  function loadCustomWorldsFromCloud(user) {
    if (!user) return;
    if (customWorldsUnsubscribe) return;
    const listenerUid = user.uid;
    const cachedWorlds = window.readCustomWorldsFromStorage?.(listenerUid) || [];
    if (cachedWorlds.length && auth.currentUser?.uid === listenerUid) {
      window.applyCustomWorldsFromCloud?.(cachedWorlds, { fromCache: true, hasPendingWrites: false });
    }
    const q = collection(db, "users", user.uid, "customWorlds");
    console.info("[LootLingua customWorlds] listener starting", {
      uid: listenerUid,
      path: `users/${listenerUid}/customWorlds`,
    });
    customWorldsUnsubscribe = onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
      if (auth.currentUser?.uid !== listenerUid) return;
      // An empty SDK memory cache is not a confirmed deletion of the saved
      // account list. Keep the instant local list until the server responds.
      if (cachedWorlds.length && snapshot.metadata.fromCache && !snapshot.metadata.hasPendingWrites && !snapshot.docs.length) return;
      console.info("[LootLingua customWorlds] snapshot", {
        uid: listenerUid,
        count: snapshot.docs.length,
        fromCache: snapshot.metadata.fromCache,
        hasPendingWrites: snapshot.metadata.hasPendingWrites,
      });
      const worlds = snapshot.docs.map(d => ({
        id: d.id,
        name: d.data().name || 'عالم جديد',
        description: d.data().description || '',
        emoji: d.data().emoji || '📘',
        createdAt: d.data().createdAt?.toDate ? d.data().createdAt.toDate().toISOString() : (d.data().createdAt || null),
        updatedAt: d.data().updatedAt?.toDate ? d.data().updatedAt.toDate().toISOString() : (d.data().updatedAt || null),
      })).sort((a, b) => {
        const at = Date.parse(a.createdAt || '') || 0;
        const bt = Date.parse(b.createdAt || '') || 0;
        return at - bt;
      });
      if (typeof window.applyCustomWorldsFromCloud === 'function') {
        window.applyCustomWorldsFromCloud(worlds, {
          fromCache: snapshot.metadata.fromCache,
          hasPendingWrites: snapshot.metadata.hasPendingWrites,
        });
      }
    }, (error) => {
      console.warn("[LootLingua customWorlds] listener error", {
        uid: listenerUid,
        path: `users/${listenerUid}/customWorlds`,
        code: error.code || '',
        message: error.message || '',
      }, error);
    });
  }

  window.ensureCustomWorldsFromCloud = function() {
    const user = auth.currentUser;
    if (!user) return false;
    loadCustomWorldsFromCloud(user);
    return true;
  };

  function loadGlobalWordMasteryFromCloud(user) {
    if (!user) return;
    const listenerUid = user.uid;
    wordMasteryUnsubscribe = onSnapshot(
      doc(db, "users", user.uid, "meta", "word_mastery"),
      (snapshot) => {
        if (auth.currentUser?.uid !== listenerUid) return;
        const entries = snapshot.exists() ? snapshot.data()?.entries : null;
        window.LootLinguaOperations?.diagnostic?.('cloud-mastery-listener-callback', {
          ownerId: listenerUid,
          entryCount: entries && typeof entries === 'object' ? Object.keys(entries).length : 0,
          pendingWrites: snapshot.metadata?.hasPendingWrites === true,
        });
        window.__lootlinguaMasterySnapshot = {
          uid: listenerUid,
          exists: snapshot.exists(),
          entryCount: entries && typeof entries === 'object' ? Object.keys(entries).length : 0,
          readFailed: false,
        };
        if (entries && typeof window.applyGlobalWordMasterySnapshot === 'function') {
          window.applyGlobalWordMasterySnapshot(entries);
        } else {
          window.dispatchEvent(new CustomEvent('lootlingua:word-mastery-snapshot', {
            detail: { wordKeys: [], uid: listenerUid },
          }));
        }
        window.markInitialFeatureLoadPartDone?.('mastery');
      },
      (error) => {
        if (auth.currentUser?.uid !== listenerUid) return;
        window.__lootlinguaMasterySnapshot = {
          uid: listenerUid,
          exists: false,
          entryCount: 0,
          readFailed: true,
        };
        window.dispatchEvent(new CustomEvent('lootlingua:word-mastery-snapshot', {
          detail: { wordKeys: [], uid: listenerUid, readFailed: true },
        }));
        window.markInitialFeatureLoadPartDone?.('mastery');
        console.warn('loadGlobalWordMasteryFromCloud:', error.code || error.message);
      }
    );
  }

  window.saveGlobalWordMasteryToCloud = async function(wordKey, state) {
    const user = auth.currentUser;
    if (!user || !wordKey || !state) return false;
    const cloudState = { ...state };
    if (cloudState.mastered_once !== true && cloudState.masteredOnce !== true) {
      delete cloudState.mastered_once;
      delete cloudState.masteredOnce;
    }
    try {
      await setDoc(doc(db, "users", user.uid, "meta", "word_mastery"), {
        entries: { [String(wordKey)]: cloudState },
        updatedAt: new Date(),
      }, { merge: true });
      return true;
    } catch (error) {
      console.warn('saveGlobalWordMasteryToCloud:', error.code || error.message);
      return false;
    }
  };

  function sanitizeMasteryCloudState(state = {}) {
    const cloudState = { ...state };
    if (cloudState.mastered_once !== true && cloudState.masteredOnce !== true) {
      delete cloudState.mastered_once;
      delete cloudState.masteredOnce;
    }
    return cloudState;
  }

  function buildQuizLearningCloudUpdate(data = {}) {
    // Quiz completion owns SRS state only. Sending lexical/dictionary fields
    // here turns harmless drift in legacy account documents (for example a
    // newly introduced order field) into a mixed SRS + dictionary update that
    // validLegacyWordUpdate correctly rejects.
    const update = {};
    if ('forgetCount' in data) update.forgetCount = data.forgetCount;
    if ('xpValue' in data) update.xpValue = data.xpValue;
    if ('mastery_status' in data) update.mastery_status = data.mastery_status;
    if ('mastery_streak' in data) update.mastery_streak = data.mastery_streak;
    if ('last_recalled_at' in data) update.last_recalled_at = data.last_recalled_at;
    if ('first_recalled_at' in data) update.first_recalled_at = data.first_recalled_at;
    if ('last_recall_day' in data) update.last_recall_day = data.last_recall_day;
    if ('last_recall_session_id' in data) update.last_recall_session_id = data.last_recall_session_id;
    if ('last_quizzed_at' in data) update.last_quizzed_at = data.last_quizzed_at;
    if ('quiz_seen_count' in data) update.quiz_seen_count = data.quiz_seen_count;
    if ('mastered_once' in data) update.mastered_once = data.mastered_once;
    if ('firstMasteredAt' in data) update.firstMasteredAt = data.firstMasteredAt;
    if ('hasEarnedMasteryXP' in data) update.hasEarnedMasteryXP = data.hasEarnedMasteryXP;
    if ('earnedTransitions' in data) update.earnedTransitions = data.earnedTransitions;
    if ('remasteryAwardCount' in data) update.remasteryAwardCount = data.remasteryAwardCount;
    if ('xpEconomyVersion' in data) update.xpEconomyVersion = data.xpEconomyVersion;
    return update;
  }

  function quizLearningTimestamp(state) {
    const value = state.last_quizzed_at || state.lastQuizzedAt;
    return value?.toMillis?.() || Number(value) || Date.parse(value || '') || 0;
  }

  window.commitQuizLearningBatchToCloud = async function(payload = {}) {
    const user = auth.currentUser;
    const ownerId = String(payload.ownerId || '');
    if (!user || !ownerId || user.uid !== ownerId) {
      return { saved: false, stale: true, firestoreWrites: 0 };
    }
    const operations = new Map();
    (Array.isArray(payload.personalWords) ? payload.personalWords : []).forEach((item) => {
      if (!item?.id) return;
      operations.set(`personal:${String(item.id)}`, {
        ref: doc(db, 'users', ownerId, 'words', String(item.id)),
        data: buildQuizLearningCloudUpdate(item.data || {}),
      });
    });
    (Array.isArray(payload.customWords) ? payload.customWords : []).forEach((item) => {
      if (!item?.worldId || !item?.id) return;
      operations.set(`custom:${String(item.worldId)}:${String(item.id)}`, {
        ref: doc(db, 'users', ownerId, 'customWorlds', String(item.worldId), 'words', String(item.id)),
        data: buildQuizLearningCloudUpdate(item.data || {}),
      });
    });
    const masteryEntries = Object.fromEntries(
      Object.entries(payload.masteryEntries && typeof payload.masteryEntries === 'object'
        ? payload.masteryEntries
        : {}).map(([key, state]) => [String(key), sanitizeMasteryCloudState(state)])
    );
    const wordOperations = [...operations.values()];
    const hasMastery = Object.keys(masteryEntries).length > 0;
    const maxWordWritesPerBatch = 400;
    let firestoreWrites = 0;
    let offset = 0;
    let firstBatch = true;
    window.LootLinguaOperations?.diagnostic?.('quiz-cloud-batch-start', {
      ownerId,
      wordWrites: wordOperations.length,
      masteryKeys: Object.keys(masteryEntries).length,
    });
    try {
      do {
        if (auth.currentUser?.uid !== ownerId) {
          return { saved: false, stale: true, firestoreWrites };
        }
        const chunk = wordOperations.slice(offset, offset + maxWordWritesPerBatch);
        const masteryRef = doc(db, 'users', ownerId, 'meta', 'word_mastery');
        if (payload.sessionId && (chunk.length || (firstBatch && hasMastery))) {
          firestoreWrites += await runTransaction(db, async transaction => {
            const [savedMastery, ...copies] = await Promise.all([
              firstBatch && hasMastery ? transaction.get(masteryRef) : Promise.resolve(null),
              ...chunk.map(operation => transaction.get(operation.ref)),
            ]);
            if (auth.currentUser?.uid !== ownerId) throw wordLifecycleError('auth/identity-changed', 'The account changed.');
            let writes = 0;
            if (savedMastery) {
              const previous = savedMastery.data()?.entries || {};
              const entries = Object.fromEntries(Object.entries(masteryEntries).filter(([key, state]) =>
                !previous[key] || quizLearningTimestamp(previous[key]) < quizLearningTimestamp(state)));
              if (Object.keys(entries).length) {
                transaction.set(masteryRef, { entries, updatedAt: new Date() }, { merge: true });
                writes++;
              }
            }
            chunk.forEach((operation, index) => {
              if (!copies[index].exists() || quizLearningTimestamp(copies[index].data()) >= quizLearningTimestamp(operation.data)) return;
              transaction.update(operation.ref, operation.data);
              writes++;
            });
            return writes;
          });
        } else if (chunk.length || (firstBatch && hasMastery)) {
          const batch = writeBatch(db);
          if (firstBatch && hasMastery) {
            batch.set(masteryRef, { entries: masteryEntries, updatedAt: new Date() }, { merge: true });
            firestoreWrites++;
          }
          chunk.forEach(operation => { batch.update(operation.ref, operation.data); firestoreWrites++; });
          await batch.commit();
        }
        offset += chunk.length;
        firstBatch = false;
      } while (offset < wordOperations.length);
      window.LootLinguaOperations?.diagnostic?.('quiz-cloud-batch-end', {
        ownerId,
        firestoreWrites,
      });
      return { saved: true, stale: false, firestoreWrites };
    } catch (error) {
      window.LootLinguaOperations?.diagnostic?.('quiz-cloud-batch-error', {
        ownerId,
        code: error?.code || '',
      });
      console.warn('commitQuizLearningBatchToCloud:', error.code || error.message);
      throw error;
    }
  };

  window.claimXPEventsInCloud = async function(payloads = []) {
    const user = auth.currentUser;
    const items = (Array.isArray(payloads) ? payloads : [])
      .map((payload, index) => ({
        index,
        eventId: String(payload?.eventId || '').replace(/\//g, '_').slice(0, 500),
        amount: Math.max(0, Math.floor(Number(payload?.amount) || 0)),
        reason: String(payload?.reason || ''),
        baselineXP: Math.max(0, Number(payload?.baselineXP) || 0),
        xpEconomyVersion: Number(payload?.xpEconomyVersion) || 2,
      }))
      .filter((item) => item.eventId && item.amount);
    if (!user || !items.length) return { results: [], userXP: 0 };

    const fixedAmounts = {
      word_transition_new_learning: 2,
      word_transition_learning_reviewing: 4,
      word_mastered_first: 8,
      word_remastered: 3,
    };
    const transitionSuffixes = {
      word_transition_new_learning: ':new_learning',
      word_transition_learning_reviewing: ':learning_reviewing',
      word_mastered_first: ':reviewing_mastered',
      word_remastered: ':remastered:1',
    };
    const profileRef = doc(db, 'users', user.uid, 'meta', 'profile');
    const eventRefs = items.map((item) => doc(db, 'users', user.uid, 'meta', `xp_event_${item.eventId}`));
    const trace = window.LootLinguaOperations?.startTrace('quiz-xp-batch', {
      eventCount: items.length,
    });

    try {
      const result = await runTransaction(db, async (transaction) => {
        const snapshots = await Promise.all([
          transaction.get(profileRef),
          ...eventRefs.map((ref) => transaction.get(ref)),
        ]);
        trace?.count('firestoreReads', snapshots.length);
        const profileSnapshot = snapshots[0];
        let nextXP = Math.max(
          Number(profileSnapshot.data()?.userXP) || 0,
          ...items.map((item) => item.baselineXP)
        );
        const seen = new Set();
        const results = items.map((item, index) => {
          const expectedAmount = fixedAmounts[item.reason];
          const valid = Boolean(
            expectedAmount &&
            item.amount === expectedAmount &&
            item.eventId.startsWith('word_transition:') &&
            item.eventId.endsWith(transitionSuffixes[item.reason])
          );
          if (!valid) return { eventId: item.eventId, awarded: false, invalid: true };
          if (seen.has(item.eventId) || snapshots[index + 1].exists()) {
            return { eventId: item.eventId, awarded: false, duplicate: true };
          }
          seen.add(item.eventId);
          nextXP += item.amount;
          transaction.set(eventRefs[index], {
            amount: item.amount,
            reason: item.reason,
            xpEconomyVersion: item.xpEconomyVersion,
            createdAt: new Date(),
          });
          trace?.count('firestoreWrites');
          return { eventId: item.eventId, awarded: true, duplicate: false };
        });
        if (results.some((item) => item.awarded)) {
          transaction.set(profileRef, {
            userXP: nextXP,
            xpEconomyVersion: Math.max(...items.map((item) => item.xpEconomyVersion)),
            _syncRevision: (Number(profileSnapshot.data()?._syncRevision) || 0) + 1,
            updatedAt: new Date(),
          }, { merge: true });
          trace?.count('firestoreWrites');
        }
        return { results, userXP: nextXP };
      });
      trace?.stage('transaction-complete').end({ awarded: result.results.filter((item) => item.awarded).length });
      return result;
    } catch (error) {
      trace?.warn(error?.code || error?.message || 'quiz-xp-batch-failed').end({ failed: true });
      throw error;
    }
  };

  window.claimXPEventInCloud = async function(payload = {}) {
    const user = auth.currentUser;
    const amount = Math.max(0, Math.floor(Number(payload.amount) || 0));
    const reason = String(payload.reason || '');
    const eventId = String(payload.eventId || '').replace(/\//g, '_').slice(0, 500);
    if (!user || !eventId || !amount) return { awarded: false, duplicate: false };
    const eventRef = doc(db, "users", user.uid, "meta", `xp_event_${eventId}`);
    const profileRef = doc(db, "users", user.uid, "meta", "profile");
    const generation = Number(window.__lootlinguaAuthGeneration) || 0;
    const current = () => auth.currentUser?.uid === user.uid && (Number(window.__lootlinguaAuthGeneration) || 0) === generation;
    const backoff = window.LootLinguaCloudBackoff;
    const claim = () => {
      backoff?.assertAvailable();
      if (!current()) return { awarded: false, stale: true };
      return runTransaction(db, async (transaction) => {
        const [eventSnap, profileSnap] = await Promise.all([transaction.get(eventRef), transaction.get(profileRef)]);
        if (!current()) throw Object.assign(new Error('XP claim account changed.'), { code: 'auth/identity-changed' });
        const currentXP = Math.max(
          Number(profileSnap.data()?.userXP) || 0,
          reason === 'daily_chest_unlock' ? 0 : Number(payload.baselineXP) || 0
        );
        const savedLoot = profileSnap.data()?.dailyLootState || {};
        const savedLockId = Number(savedLoot.lockStartedAt) || Number(savedLoot.lastOpenAt) || 0;
        const resolvesCurrentChest = reason === 'daily_chest_unlock' &&
          eventId === `daily_chest_unlock:${savedLockId}` && amount === (Number(savedLoot.lockedXP) || 0);
        const resolvedAt = Date.now();
        const resolvedLoot = () => ({ ...savedLoot, lockedXP: 0, lockStartedAt: 0,
          lockResolvedAt: resolvedAt, lockMasteredWordIds: [], lockHighAccuracyQuizIds: [] });
        if (eventSnap.exists()) {
          // Repair a legacy acknowledged claim only while its original lock is
          // still current; a different/newer chest must never be cleared.
          const claim = eventSnap.data() || {};
          if (claim.reason !== reason || Number(claim.amount) !== amount) {
            return { awarded: false, invalid: true, reason: 'xp-receipt-conflict', userXP: currentXP };
          }
          if (resolvesCurrentChest) {
            transaction.set(profileRef, {
              dailyLootState: resolvedLoot(), updatedAt: new Date(),
              _syncRevision: (Number(profileSnap.data()?._syncRevision) || 0) + 1,
            }, { merge: true });
          }
          return { awarded: false, duplicate: true, userXP: currentXP, dailyLootState: resolvesCurrentChest ? resolvedLoot() : savedLoot };
        }
        const fixedAmounts = {
          word_transition_new_learning: 2,
          word_transition_learning_reviewing: 4,
          word_mastered_first: 8,
          word_remastered: 3,
        };
        const transitionSuffixes = {
          word_transition_new_learning: ':new_learning',
          word_transition_learning_reviewing: ':learning_reviewing',
          word_mastered_first: ':reviewing_mastered',
          word_remastered: ':remastered:1',
        };
        const expectedAmount = fixedAmounts[reason];
        let valid = Boolean(expectedAmount && amount === expectedAmount &&
          eventId.startsWith('word_transition:') && eventId.endsWith(transitionSuffixes[reason]));
        if (reason === 'daily_chest_unlock') {
          valid = amount > 0 && amount <= 50 && resolvesCurrentChest;
        }
        if (!valid) return { awarded: false, duplicate: false, invalid: true, userXP: currentXP,
          reason: reason === 'daily_chest_unlock' ? 'chest-changed' : 'invalid-reward' };
        const nextXP = currentXP + amount;
        transaction.set(eventRef, {
          amount,
          reason,
          xpEconomyVersion: Number(payload.xpEconomyVersion) || 2,
          createdAt: new Date(),
        });
        transaction.set(profileRef, {
          userXP: nextXP,
          xpEconomyVersion: Number(payload.xpEconomyVersion) || 2,
          _syncRevision: (Number(profileSnap.data()?._syncRevision) || 0) + 1,
          ...(reason === 'daily_chest_unlock' ? { dailyLootState: resolvedLoot() } : {}),
          updatedAt: new Date(),
        }, { merge: true });
        return { awarded: true, duplicate: false, userXP: nextXP, dailyLootState: reason === 'daily_chest_unlock' ? resolvedLoot() : undefined };
      });
    };
    const attempt = async () => {
      try { return await claim(); }
      catch (error) {
        if (backoff?.classify(error).reason !== 'contention' || !current()) throw error;
        await new Promise(resolve => setTimeout(resolve, 300 + Math.floor(Math.random() * 200)));
        return claim();
      }
    };
    if (reason === 'daily_chest_unlock' && window.navigator?.locks) {
      return window.navigator.locks.request('lootlingua:profile-flush:' + user.uid, attempt);
    }
    return attempt();
  };

  window.listenCustomWorldWordsFromCloud = function(worldId) {
    const user = auth.currentUser;
    if (!user || !worldId) return;
    if (customWorldWordsUnsubscribe) {
      customWorldWordsUnsubscribe();
      customWorldWordsUnsubscribe = null;
    }
    const listenerUid = user.uid;
    const listenerWorldId = String(worldId);
    const q = query(collection(db, "users", user.uid, "customWorlds", listenerWorldId, "words"), orderBy("createdAt", "desc"));
    // The SDK can confirm identical cached rows with a metadata-only event.
    customWorldWordsUnsubscribe = onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
      if (auth.currentUser?.uid !== listenerUid) return;
      if (window.__suppressCloudWordsSnapshot) return;
      if (typeof window.isActiveCustomWorld !== 'function' || !window.isActiveCustomWorld(listenerWorldId)) return;
      const cloudWords = snapshot.docs.map(mapWordDoc);
      if (typeof window.applyCustomWorldWordsFromSnapshot === 'function') {
        window.applyCustomWorldWordsFromSnapshot(listenerWorldId, cloudWords, { fromCache: snapshot.metadata.fromCache, listener: true });
      }
    }, (error) => {
      console.warn("listenCustomWorldWordsFromCloud:", error.code || error.message, error);
    });
  };

  window.stopCustomWorldWordsCloudListener = function() {
    if (customWorldWordsUnsubscribe) {
      customWorldWordsUnsubscribe();
      customWorldWordsUnsubscribe = null;
    }
  };

  window.fetchCustomWorldWordsForQuiz = async function(worldId, expectedUid) {
    const user = auth.currentUser;
    const ownerId = String(expectedUid || user?.uid || '');
    const sourceId = String(worldId || '');
    if (!user || !ownerId || user.uid !== ownerId || !sourceId) {
      const error = new Error('Quiz source owner or world is unavailable.');
      error.code = 'quiz-source/owner-mismatch';
      throw error;
    }
    const q = query(
      collection(db, "users", ownerId, "customWorlds", sourceId, "words"),
      orderBy("createdAt", "desc")
    );
    const snapshot = await getDocs(q);
    return {
      ownerId,
      sourceId,
      words: snapshot.docs.map(mapWordDoc),
      fromCache: snapshot.metadata.fromCache,
      hasPendingWrites: snapshot.metadata.hasPendingWrites,
    };
  };

  window.saveCustomWorldToCloud = async function(world, options = {}) {
    const user = auth.currentUser;
    if (!user || !world?.id) return false;
    const worldId = String(world.id).replace(/\//g, '_').slice(0, 500);
    const path = `users/${user.uid}/customWorlds/${worldId}`;
    window.__lastCustomWorldSaveError = '';
    console.info("[LootLingua customWorlds] setDoc start", {
      uid: user.uid,
      worldId,
      path,
      hasAuth: Boolean(user),
    });
    try {
      window.LootLinguaCloudBackoff?.assertAvailable?.();
      const reference = doc(db, "users", user.uid, "customWorlds", worldId);
      const fields = {
        name: world.name || 'عالم جديد',
        description: world.description || '',
        emoji: world.emoji || '📘',
        userId: user.uid,
        createdAt: world.createdAt || new Date(),
        updatedAt: new Date(),
      };
      if (options.reconcile) {
        await runTransaction(db, async transaction => {
          const snapshot = await transaction.get(reference);
          if (auth.currentUser?.uid !== user.uid) throw Object.assign(new Error('The account changed.'), { code: 'auth/identity-changed' });
          const same = (a, b) => ['name', 'description', 'emoji'].every(field => String(a?.[field] || '') === String(b?.[field] || ''));
          const data = snapshot.data();
          if (data && same(data, fields)) return;
          if ((data && (!world.syncBase || !same(data, world.syncBase))) || (!data && world.syncBase)) {
            throw Object.assign(new Error('The private world changed on another device.'), { code: 'failed-precondition' });
          }
          transaction.set(reference, fields, { merge: true });
        });
      } else await setDoc(reference, fields, { merge: true });
      console.info("[LootLingua customWorlds] setDoc success", { uid: user.uid, worldId, path });
      return true;
    } catch (e) {
      window.__lastCustomWorldSaveError = `${e.code || 'unknown'}: ${e.message || e}`;
      if (options.propagate) throw e;
      console.warn("[LootLingua customWorlds] setDoc failed", {
        uid: user.uid,
        worldId,
        path,
        code: e.code || '',
        message: e.message || '',
      }, e);
      return false;
    }
  };

  window.deleteCustomWorldFromCloud = async function(worldId, options = {}) {
    const user = auth.currentUser;
    if (!user || !worldId) return false;
    try {
      window.LootLinguaCloudBackoff?.assertAvailable?.();
      const worldRef = doc(db, 'users', user.uid, 'customWorlds', String(worldId));
      const wordsRef = collection(db, "users", user.uid, "customWorlds", String(worldId), "words");
      const sameWorld = data => !data || ['name', 'description', 'emoji'].every(field => String(data[field] || '') === String(options.base?.[field] || ''));
      if (options.base && !sameWorld((await getDoc(worldRef)).data())) throw wordLifecycleError('failed-precondition', 'The world changed on another device.');
      const snap = await getDocs(wordsRef);
      if (options.wordIds && snap.docs.some(item => !options.wordIds.includes(item.id))) {
        throw wordLifecycleError('failed-precondition', 'New words appeared in this world before removal.');
      }
      const remove = async (item) => {
        if (auth.currentUser?.uid !== user.uid) throw wordLifecycleError('auth/identity-changed', 'The account changed.');
        if (options.base && options.action === 'move') {
          await upsertUserWordWithSource({ word: item.data(), source: { type: 'manual' },
            restoreHidden: true, personalDictionaryState: 'active', removePrivateWorldId: String(worldId),
            removePrivateMembershipId: item.id, replayTransfer: true, operationId: `remove-world:${worldId}` });
          return;
        }
        const impact = await getPrivateWorldRemovalImpact(String(worldId), item.data());
        const disposition = options.action === 'move'
          ? 'return-personal'
          : (impact.hasJourneySource ? 'keep-hidden' : 'delete');
        await removePrivateWorldMembership(
          String(worldId),
          item.id,
          item.data(),
          { impact, disposition }
        );
      };
      if (options.base) {
        for (const item of snap.docs) await remove(item);
        if (!(await getDocs(wordsRef)).empty) throw wordLifecycleError('failed-precondition', 'The private world has newer words.');
        await runTransaction(db, async transaction => {
          const observed = await transaction.get(worldRef);
          if (auth.currentUser?.uid !== user.uid) throw wordLifecycleError('auth/identity-changed', 'The account changed.');
          if (!sameWorld(observed.data())) throw wordLifecycleError('failed-precondition', 'The world changed before removal was confirmed.');
          if (observed.exists()) transaction.delete(worldRef);
        });
      } else {
        await Promise.all(snap.docs.map(remove));
        await deleteDoc(worldRef);
      }
      return true;
    } catch (e) {
      if (options.propagate) throw e;
      console.warn("deleteCustomWorldFromCloud:", e.message);
      return false;
    }
  };

  window.saveCustomWorldWordToCloud = async function(worldId, word = {}, options = {}) {
    const user = auth.currentUser;
    if (!user || !worldId) return null;
    try {
      const result = await upsertUserWordWithSource({
        word,
        source: { type: 'private-world', customWorldId: String(worldId) },
        privateWorldMembership: true,
        restoreHidden: options.restoreHidden === true,
        hiddenOnCreate: true,
        personalDictionaryState: word.personalDictionaryState || 'moved-to-private-world',
        operationId: word.operationId || `private-world:${String(worldId)}`,
        removePrivateWorldId: word.removePrivateWorldId,
        removePrivateMembershipId: word.removePrivateMembershipId,
      });
      return result.membershipWordId || null;
    } catch (e) {
      if (options.propagate) throw e;
      console.error("saveCustomWorldWordToCloud:", e);
      return null;
    }
  };

  window.updateCustomWorldWordInCloud = async function(worldId, docId, data) {
    const user = auth.currentUser;
    if (!user || !worldId || !docId) return;
    const update = buildQuizLearningCloudUpdate(data, user.uid);
    try { await updateDoc(doc(db, "users", user.uid, "customWorlds", String(worldId), "words", docId), update); }
    catch (e) { console.error("updateCustomWorldWordInCloud:", e); }
  };

  function dictionaryWordWriteError(message, code = 'dictionary/invalid-update') {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function dictionaryWordDocumentId(value) {
    if (typeof value !== 'string' || !value.trim() || value.includes('/') ||
        value === '.' || value === '..') {
      throw dictionaryWordWriteError('A valid dictionary document ID is required.');
    }
    return value;
  }

  function buildDictionaryWordCloudUpdate(data) {
    const allowed = ['word', 'meaning', 'example', 'category', 'starred', 'order'];
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        !Object.keys(data).length || Object.keys(data).some((key) => !allowed.includes(key))) {
      throw dictionaryWordWriteError('A dictionary update must contain only dictionary fields.');
    }
    const update = {};
    Object.keys(data).forEach((key) => {
      const value = data[key];
      if (key === 'starred') {
        if (typeof value !== 'boolean') throw dictionaryWordWriteError('starred must be a boolean.');
      } else if (key === 'order') {
        if (!Number.isSafeInteger(value) || value < 0) {
          throw dictionaryWordWriteError('order must be a non-negative integer.');
        }
      } else {
        const maxLength = { word: 500, meaning: 1000, example: 4000, category: 120 }[key];
        if (typeof value !== 'string' || value.length > maxLength ||
            (key === 'word' && !value.trim())) {
          throw dictionaryWordWriteError(`Invalid dictionary ${key}.`);
        }
      }
      update[key] = value;
      // Legacy readers prefer text; lifecycle readers also consume translation.
      // Keep each alias in the same write so a later snapshot cannot revive it.
      if (key === 'word') update.text = value;
      if (key === 'meaning') update.translation = value;
    });
    return update;
  }

  async function updateDictionaryWordDocument(docId, data, worldId, options = {}) {
    const user = auth.currentUser;
    if (!user) {
      const error = new Error('Sign in before updating a dictionary word.');
      error.code = 'dictionary/auth-required';
      throw error;
    }
    const owner = { uid: user.uid, generation: Number(window.__lootlinguaAuthGeneration) || 0 };
    const assertCurrentOwner = () => {
      if (auth.currentUser?.uid !== owner.uid ||
          (Number(window.__lootlinguaAuthGeneration) || 0) !== owner.generation) {
        throw dictionaryWordWriteError('Dictionary owner changed.', 'dictionary/stale-owner');
      }
    };
    const wordId = dictionaryWordDocumentId(docId);
    const path = worldId === undefined
      ? ['users', owner.uid, 'words', wordId]
      : ['users', owner.uid, 'customWorlds', dictionaryWordDocumentId(worldId), 'words', wordId];
    const update = buildDictionaryWordCloudUpdate(data);
    const ref = doc(db, ...path);
    const hasRename = Object.prototype.hasOwnProperty.call(update, 'word');
    function checkedExisting(snapshot) {
      assertCurrentOwner();
      if (!snapshot.exists()) {
        throw dictionaryWordWriteError('Dictionary word no longer exists.', 'dictionary/missing-document');
      }
      const existing = snapshot.data() || {};
      if (!hasRename) return existing;
      const lifecycle = wordLifecycleApi();
      const existingKey = String(existing.wordKey || lifecycle.normalizeIdentity(existing).wordKey || '');
      const nextKey = lifecycle.normalizeIdentity(update.word).wordKey;
      // Renaming an identity also requires migrating sources and learning data.
      if (!existingKey || !nextKey || existingKey !== nextKey) throw dictionaryWordWriteError('Add a different word as a new entry.', 'dictionary/identity-change');
      return existing;
    }
    window.LootLinguaCloudBackoff?.assertAvailable?.();
    if (options.expected) {
      await runTransaction(db, async transaction => {
        const existing = checkedExisting(await transaction.get(ref));
        const value = key => key === 'word' ? existing.text || existing.word || ''
          : key === 'meaning' ? existing.meaning ?? existing.translation ?? ''
            : existing[key] ?? (key === 'starred' ? false : '');
        const changed = Object.keys(data).filter(key => value(key) !== data[key]);
        if (changed.some(key => value(key) !== options.expected[key])) {
          throw dictionaryWordWriteError('The word was changed on another device.', 'failed-precondition');
        }
        if (changed.length) transaction.update(ref, update);
      });
      return true;
    }
    if (hasRename) checkedExisting(await getDoc(ref));
    assertCurrentOwner();
    // Propagate failures: callers decide whether to keep or roll back local edits.
    await updateDoc(ref, update);
    if (worldId === undefined && Object.hasOwn(update, 'starred')) {
      try { localStorage.removeItem('lootlingua:personal-starred-preview:v1:' + encodeURIComponent(owner.uid)); } catch (_) {}
    }
    return true;
  }

  window.updateDictionaryWordInCloud = async function(docId, data, options) {
    return updateDictionaryWordDocument(docId, data, undefined, options);
  };

  window.updateCustomWorldDictionaryWordInCloud = async function(worldId, docId, data, options) {
    // A missing custom-world ID must never fall back to the personal dictionary.
    return updateDictionaryWordDocument(docId, data, dictionaryWordDocumentId(worldId), options);
  };

  window.deleteCustomWorldWordFromCloud = async function(worldId, id, word, options = {}) {
    if (!auth.currentUser || !worldId || !id) return false;
    try {
      const result = await removePrivateWorldMembership(String(worldId), String(id), word || {}, options);
      return options.propagate ? result : true;
    } catch (error) {
      if (options.propagate) throw error;
      console.error('deleteCustomWorldWordFromCloud:', error);
      return false;
    }
  };

  window.saveWordToCloud = async function(wordText, wordCategory, meaning, example, order = 0, extra = {}) {
    const user = auth.currentUser;
    if (!user) return null;
    const source = extra && typeof extra === 'object' ? extra : {};
    try {
      const result = await upsertUserWordWithSource({
        word: {
          ...source,
          word: wordText || source.word || source.text || '',
          category: wordCategory || source.category || 'عام',
          meaning: meaning || source.meaning || '',
          example: example || source.example || '',
          order: Number.isFinite(order) ? order : source.order,
        },
        source: source.lifecycleSource || { type: 'manual' },
        restoreHidden: true,
        personalDictionaryState: source.personalDictionaryState || 'active',
        existingWordId: source.existingWordId,
        operationId: source.operationId || 'personal-word-upsert',
        removePrivateWorldId: source.removePrivateWorldId,
        removePrivateMembershipId: source.removePrivateMembershipId,
      });
      window.__lastUserWordLifecycleResult = result;
      return result.wordId;
    } catch (e) { console.error("فشل الرفع:", e); throw e; }
  };

  window.updateWordInCloud = async function(docId, data) {
    const user = auth.currentUser;
    if (!user || !docId) return;
    const update = buildQuizLearningCloudUpdate(data, user.uid);
    try { await updateDoc(doc(db, "users", user.uid, "words", docId), update); }
    catch (e) { console.error("خطأ في التحديث:", e); }
  };

  let activeQuizSessionWriteChain = Promise.resolve();

  const quizDraftKey = uid => 'lootlingua:quiz-checkpoint:v1:' + encodeURIComponent(uid);
  const readQuizDraft = uid => {
    try { return JSON.parse(localStorage.getItem(quizDraftKey(uid)) || 'null'); }
    catch (_) { return null; }
  };
  const quizDraftOutbox = window.LootLinguaOperations?.createOutbox?.('quiz-draft', async (item, current) => {
    const draft = readQuizDraft(item.owner);
    if (!draft?.revision) throw Object.assign(new Error('The local quiz checkpoint is missing.'), { code: 'sync/local-storage' });
    const reference = doc(db, 'users', item.owner, 'meta', 'active_quiz_session');
    const accepted = await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(reference);
      if (!current()) throw Object.assign(new Error('The quiz account changed.'), { code: 'auth/identity-changed' });
      const remote = snapshot.data();
      if (!draft.session) {
        if (remote?.id === draft.removedId) transaction.delete(reference);
        return null;
      }
      if (remote?.id !== draft.session.id && Number(remote?.createdAt || 0) > Number(draft.session.createdAt || 0)) return remote;
      if (remote?.id === draft.session.id && Number(remote.quizIndex || 0) > Number(draft.session.quizIndex || 0)) return remote;
      if (!remote || JSON.stringify(remote) !== JSON.stringify(draft.session)) transaction.set(reference, draft.session);
      return draft.session;
    });
    if (!current()) return;
    if (readQuizDraft(item.owner)?.revision !== draft.revision) return { retryLatest: true };
    localStorage.setItem(quizDraftKey(item.owner), JSON.stringify({ ...draft, session: accepted, confirmed: true }));
  });

  window.stageActiveQuizCheckpoint = function(session, expectedId) {
    const user = auth.currentUser;
    if (!user || !quizDraftOutbox) return false;
    const existing = readQuizDraft(user.uid);
    if (!session && expectedId && existing?.session && existing.session.id !== expectedId) return true;
    const removedId = expectedId || existing?.session?.id || existing?.removedId;
    if (!session && !removedId) return false;
    if (existing && JSON.stringify(existing.session) === JSON.stringify(session) && (session || removedId === existing.removedId)) return true;
    const revision = window.crypto?.randomUUID?.() || String(Date.now()) + Math.random();
    try {
      localStorage.setItem(quizDraftKey(user.uid), JSON.stringify({ revision, session, removedId }));
      quizDraftOutbox.enqueue('checkpoint', {}, { id: 'active', lane: 'active' });
      quizDraftOutbox.schedule(session ? 2500 : 600);
      window.LootLinguaOperations?.syncStorageFailure?.(user.uid, 'quiz-checkpoint', false);
      return true;
    } catch (error) {
      window.LootLinguaOperations?.syncStorageFailure?.(user.uid, 'quiz-checkpoint', true);
      throw error;
    }
  };
  window.clearCompletedQuizCheckpoint = async function(sessionId, owner) {
    if (auth.currentUser?.uid !== owner) return;
    const reference = doc(db, 'users', owner, 'meta', 'active_quiz_session');
    await runTransaction(db, async transaction => {
      const snapshot = await transaction.get(reference);
      if (auth.currentUser?.uid !== owner) throw wordLifecycleError('auth/identity-changed', 'The account changed.');
      if (snapshot.data()?.id === sessionId) transaction.delete(reference);
    });
    if (auth.currentUser?.uid === owner && readQuizDraft(owner)?.session?.id === sessionId) {
      window.stageActiveQuizCheckpoint(null, sessionId);
    }
  };
  window.addEventListener('lootlingua:auth-state', () => {
    const owner = auth.currentUser?.uid;
    if (!owner) return;
    const session = readQuizDraft(owner)?.session;
    if (session) {
      try { window.queueCompletedQuizResult?.(session); }
      catch (error) { console.error('[Quiz] Could not queue a saved result.', error?.name); }
    }
  });

  window.hasLocalQuizCheckpoint = function(sessionId) {
    const uid = auth.currentUser?.uid;
    return Boolean(uid && sessionId && readQuizDraft(uid)?.session?.id === sessionId);
  };

  window.saveActiveQuizSessionToCloud = async function(session) {
    const user = auth.currentUser;
    if (!user || !session) return false;
    activeQuizSessionWriteChain = activeQuizSessionWriteChain
      .catch(() => {})
      .then(async () => {
        if (auth.currentUser?.uid !== user.uid) return false;
        try {
          await setDoc(doc(db, "users", user.uid, "meta", "active_quiz_session"), session, { merge: false });
          return true;
        } catch (e) {
          console.warn("activeQuizSession save:", e.message);
          return false;
        }
      });
    return activeQuizSessionWriteChain;
  };

  window.loadActiveQuizSessionFromCloud = async function() {
    const user = auth.currentUser;
    if (!user) return null;
    const local = readQuizDraft(user.uid);
    if (local && !local.confirmed) return local.session;
    if (local?.session && window.isQuizResultQueued?.(user.uid, local.session.id)) return null;
    try {
      window.LootLinguaCloudBackoff?.assertAvailable();
      const snap = await getDoc(doc(db, "users", user.uid, "meta", "active_quiz_session"));
      if (auth.currentUser?.uid !== user.uid) return null;
      return snap.exists() ? snap.data() : null;
    } catch (e) {
      const backoff = window.LootLinguaCloudBackoff;
      if (backoff?.classify?.(e).temporary && auth.currentUser?.uid === user.uid) return readQuizDraft(user.uid)?.session || null;
      console.warn("activeQuizSession load:", e.message);
      return null;
    }
  };

  window.clearActiveQuizSessionFromCloud = async function() {
    const user = auth.currentUser;
    if (!user) return;
    activeQuizSessionWriteChain = activeQuizSessionWriteChain
      .catch(() => {})
      .then(async () => {
        if (auth.currentUser?.uid !== user.uid) return;
        try { await deleteDoc(doc(db, "users", user.uid, "meta", "active_quiz_session")); }
        catch (e) { console.warn("activeQuizSession clear:", e.message); }
      });
    return activeQuizSessionWriteChain;
  };

  window.deleteWordFromCloud = async function(id) {
    const user = auth.currentUser;
    if (!user || !id) return false;
    try {
      await deleteDoc(doc(db, "users", user.uid, "words", String(id)));
      return true;
    } catch (e) {
      console.error("خطأ بالحذف:", e);
      return false;
    }
  };

  const AI_CACHE_COLLECTION = 'ai_global_cache';

  function normalizeAiCacheDocId(word) {
    const id = String(word || '').toLowerCase().trim()
      .replace(/\//g, '_')
      .replace(/[^\w\-\u0600-\u06FF]+/g, '_')
      .replace(/^_+|_+$/g, '');
    return id ? id.slice(0, 500) : '';
  }

  function readCacheEntry(data, type) {
    if (!data) return null;
    const bucket = data.caches?.[type];
    if (bucket?.meanings && Array.isArray(bucket.meanings) && bucket.meanings.length) {
      return bucket.meanings;
    }
    if (data.type === type && Array.isArray(data.meanings) && data.meanings.length) {
      return data.meanings;
    }
    if (data.type === type && data.meaning != null) {
      return Array.isArray(data.meaning) ? data.meaning : [data.meaning];
    }
    return null;
  }

  /** قراءة معاني AI من الذاكرة المشتركة — Document ID = الكلمة، type = normal | gamer */
  window.getAiGlobalCache = async function(word, type) {
    const docId = normalizeAiCacheDocId(word);
    if (!docId || !type) return null;
    try {
      const snap = await getDoc(doc(db, AI_CACHE_COLLECTION, docId));
      if (!snap.exists()) return null;
      return readCacheEntry(snap.data(), type);
    } catch (e) {
      console.warn('getAiGlobalCache:', e);
      return null;
    }
  };

  /** حفظ نتائج AI للجميع — word, meanings, type, createdAt */
  window.saveAiGlobalCache = async function(word, type, meanings) {
    const docId = normalizeAiCacheDocId(word);
    if (!isPermanentAccount(auth.currentUser) || !docId || !type || !Array.isArray(meanings) || !meanings.length) return false;
    try {
      await setDoc(doc(db, AI_CACHE_COLLECTION, docId), {
        word: String(word).trim(),
        caches: {
          [type]: {
            type,
            meanings,
            createdAt: serverTimestamp(),
          },
        },
      }, { merge: true });
      return true;
    } catch (e) {
      console.warn('saveAiGlobalCache:', e);
      return false;
    }
  };

  /** اقتراح إضافة كلمة — Collection: suggestions (بدون XP) */
  window.submitWordSuggestion = async function(payload = {}) {
    const word = String(payload.word || '').trim();
    const ar = String(payload.ar || '').trim();
    const game = String(payload.game || '').trim();
    if (!word || !ar) return { ok: false, error: 'الكلمة والمعنى مطلوبان' };
    const user = auth.currentUser;
    if (!isPermanentAccount(user)) return { ok: false, error: 'سجّل دخولك أولاً' };
    try {
      await addDoc(collection(db, 'suggestions'), {
        word,
        ar,
        game,
        timestamp: serverTimestamp(),
        userId: user.uid,
        userEmail: user.email || '',
      });
      return { ok: true };
    } catch (e) {
      console.error('submitWordSuggestion:', e);
      return { ok: false, error: e.message || 'فشل الإرسال' };
    }
  };
