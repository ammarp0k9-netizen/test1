import { getApps } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  collection,
  doc,
  getDocs,
  getFirestore,
  limit,
  onSnapshot,
  orderBy,
  query,
  runTransaction,
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { getAuth, onAuthStateChanged } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';

const app = getApps()[0];
const db = getFirestore(app);
const auth = getAuth(app);
let unsubscribeNotifications = null;
let subscriptionGeneration = 0;
let trustedQuizCache = null;
let releaseNotificationListener, notificationSubscriptionSignal, notificationRetry;

function timeValue(value) {
  if (!value) return 0;
  if (typeof value?.toMillis === 'function') return value.toMillis();
  if (value instanceof Date) return value.getTime();
  return Math.max(0, Number(value) || 0);
}

function dateOrNull(value) {
  const time = timeValue(value);
  return time > 0 ? new Date(time) : null;
}

function cleanMap(value) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
  return Object.fromEntries(Object.entries(value)
    .filter(([, item]) => ['string', 'number', 'boolean'].includes(typeof item) || item === null)
    .sort(([left], [right]) => left.localeCompare(right))
    .map(([key, item]) => [String(key).slice(0, 80), typeof item === 'string' ? item.slice(0, 500) : item]));
}

function serialize(record, uid) {
  const normalized = window.LootLinguaNotificationStore.normalizeRecord(record, uid);
  return {
    id: normalized.id,
    schemaVersion: normalized.schemaVersion,
    ownerId: uid,
    kind: normalized.kind,
    notificationType: normalized.notificationType,
    occurrenceKey: normalized.occurrenceKey,
    actionGroup: normalized.actionGroup,
    priority: Math.trunc(normalized.priority),
    severity: normalized.severity,
    status: normalized.status,
    visualType: normalized.visualType,
    title: normalized.title,
    message: normalized.message.slice(0, 4000),
    cta: normalized.cta ? {
      id: normalized.cta.id,
      label: normalized.cta.label,
      args: cleanMap(normalized.cta.args),
    } : null,
    context: cleanMap(normalized.context),
    createdAt: dateOrNull(normalized.createdAt),
    updatedAt: dateOrNull(normalized.updatedAt),
    eligibleSince: dateOrNull(normalized.eligibleSince),
    eligibleAt: dateOrNull(normalized.eligibleAt),
    firstShownAt: dateOrNull(normalized.firstShownAt),
    lastShownAt: dateOrNull(normalized.lastShownAt),
    showCount: normalized.showCount,
    shownSlots: normalized.shownSlots.slice(0, 12),
    readAt: dateOrNull(normalized.readAt),
    resolvedAt: dateOrNull(normalized.resolvedAt),
    dismissedAt: dateOrNull(normalized.dismissedAt),
    resolutionReason: normalized.resolutionReason,
    expiresAt: dateOrNull(normalized.expiresAt),
    policyVersion: normalized.policyVersion,
  };
}

function cloudPayload(record, uid, existing) {
  const store = window.LootLinguaNotificationStore;
  if (!existing) return serialize(record, uid);
  if (existing.occurrenceKey && record.occurrenceKey && existing.occurrenceKey !== record.occurrenceKey) {
    throw Object.assign(new Error('The notification ID already belongs to a different occurrence.'), { code: 'notification/identity-conflict' });
  }
  const payload = serialize(store.mergePair(existing, record, uid), uid);
  // Keep Firebase Timestamp precision and the original occurrence committed
  // by the first device. Local number/Date conversions are millisecond-based.
  payload.createdAt = existing.createdAt ?? null;
  payload.occurrenceKey = existing.occurrenceKey ?? '';
  if (existing.readAt != null && timeValue(existing.readAt) >= timeValue(payload.readAt)) payload.readAt = existing.readAt;
  return payload;
}

async function writeOne(record, expectedUid, generation) {
  const current = () => auth.currentUser?.uid === expectedUid &&
    (Number(window.__lootlinguaAuthGeneration) || 0) === generation;
  if (!current()) return false;
  window.LootLinguaCloudBackoff?.assertAvailable();
  const target = doc(db, 'users', expectedUid, 'notifications', String(record.id));
  await runTransaction(db, async transaction => {
    const snapshot = await transaction.get(target);
    if (!current()) return;
    const existing = snapshot.exists() ? snapshot.data() : null;
    const payload = cloudPayload(record, expectedUid, existing);
    const comparable = existing && serialize(existing, expectedUid);
    if (comparable) {
      comparable.createdAt = existing.createdAt ?? null;
      comparable.occurrenceKey = existing.occurrenceKey ?? '';
      comparable.readAt = existing.readAt ?? null;
      comparable.priority = existing.priority;
      comparable.message = existing.message;
    }
    if (!existing || JSON.stringify(payload) !== JSON.stringify(comparable)) transaction.set(target, payload);
  });
  return current();
}

async function writeRecords(values) {
  const user = auth.currentUser;
  if (!user) return false;
  const uid = user.uid;
  const generation = Number(window.__lootlinguaAuthGeneration) || 0;
  const unique = [...new Map((Array.isArray(values) ? values : [])
    .filter(record => record?.id && record.ownerId === uid)
    .map(record => [String(record.id), record])).values()];
  for (const record of unique) {
    try {
      if (!await writeOne(record, uid, generation)) return false;
      window.LootLinguaNotificationStore?.confirmDeferredCloudRecords?.([record], uid);
    } catch (error) {
      if (auth.currentUser?.uid !== uid || generation !== (Number(window.__lootlinguaAuthGeneration) || 0)) return false;
      const backoff = window.LootLinguaCloudBackoff;
      const failure = backoff?.classify(error);
      if (!failure || failure.temporary) {
        backoff?.pause(error);
        throw error;
      }
      const reason = error?.code === 'notification/identity-conflict' ? 'notification-conflict' : failure.reason;
      window.LootLinguaNotificationStore?.rejectDeferredCloudRecord?.(record, uid, reason);
      window.LootLinguaOperations?.diagnostic?.('sync-notification-outcome', {
        type: record.notificationType, state: 'rejected', reason,
      });
    }
  }
  return true;
}

async function migrateRecords(values) {
  return writeRecords(values);
}

async function latestTrustedQuizAt() {
  const user = auth.currentUser;
  if (!user) return 0;
  if (trustedQuizCache?.uid === user.uid && trustedQuizCache.until > Date.now()) {
    if (trustedQuizCache.error) throw trustedQuizCache.error;
    return trustedQuizCache.pending || trustedQuizCache.value;
  }
  const entry = { uid: user.uid, until: Date.now() + 300000 };
  trustedQuizCache = entry;
  entry.pending = Promise.resolve().then(() => {
    window.LootLinguaCloudBackoff?.assertAvailable();
    return getDocs(query(
    collection(db, 'users', user.uid, 'quizEvidenceSessions'),
    orderBy('completedAt', 'desc'),
    limit(1)
    ));
  }).then(snapshot => { entry.value = snapshot.empty ? 0 : timeValue(snapshot.docs[0].data()?.completedAt); return entry.value; })
    .catch(error => { entry.error = error; entry.until = Date.now() + (window.LootLinguaCloudBackoff?.pause(error) || 30000); throw error; })
    .finally(() => { entry.pending = null; });
  return entry.pending;
}
window.addEventListener('lootlingua:trusted-quiz-completed', () => { trustedQuizCache = null; });

function stopSubscription() {
  subscriptionGeneration += 1;
  if (notificationRetry != null) clearTimeout(notificationRetry);
  if (unsubscribeNotifications) unsubscribeNotifications();
  unsubscribeNotifications = null;
  notificationSubscriptionSignal?.abort();
  notificationSubscriptionSignal = null;
  releaseNotificationListener?.();
  releaseNotificationListener = null;
}

function subscribeForUser(user) {
  stopSubscription();
  if (!user) return;
  const generation = subscriptionGeneration;
  const ownerId = user.uid;
  const locks = window.navigator?.locks;
  if (!locks || !window.AbortController) { connectNotificationListener(ownerId, generation); return; }
  notificationSubscriptionSignal = new window.AbortController();
  locks.request('lootlingua:notification-listener:' + ownerId, { signal: notificationSubscriptionSignal.signal }, () => {
    if (generation !== subscriptionGeneration || auth.currentUser?.uid !== ownerId) return;
    connectNotificationListener(ownerId, generation);
    return new Promise(resolve => { releaseNotificationListener = resolve; });
  }).catch(error => {
    if (error?.name !== 'AbortError' && generation === subscriptionGeneration) connectNotificationListener(ownerId, generation);
  });
}

function connectNotificationListener(ownerId, generation) {
  if (generation !== subscriptionGeneration || auth.currentUser?.uid !== ownerId) return;
  const backoff = window.LootLinguaCloudBackoff;
  if (backoff?.reason?.()) {
    notificationRetry = setTimeout(() => connectNotificationListener(ownerId, generation), Math.max(10000, backoff.remaining()));
    return;
  }
  const target = query(
    collection(db, 'users', ownerId, 'notifications'),
    orderBy('updatedAt', 'desc'),
    limit(250)
  );
  let receivedFirstSnapshot = false;
  unsubscribeNotifications = onSnapshot(target, { includeMetadataChanges: true }, (snapshot) => {
    if (generation !== subscriptionGeneration || auth.currentUser?.uid !== ownerId) return;
    if (snapshot.metadata?.fromCache && !receivedFirstSnapshot) return;
    // Receive the first server acknowledgement even when its records equal
    // the cache. Subsequent metadata-only acknowledgements need no rerender.
    if (receivedFirstSnapshot && snapshot.docChanges().length === 0) return;
    const cloudRecords = snapshot.docs.map((item) => ({
      ...(item.data() || {}),
      id: item.id,
      ownerId,
    }));
    const store = window.LootLinguaNotificationStore;
    const cloudById = new Map(cloudRecords.map(record => [record.id, record]));
    const pending = !receivedFirstSnapshot ? (store?.getAll?.() || []).filter(record => {
      if (store?.hasDeferredCloudRecord?.(ownerId, record.id)) return false;
      const cloud = cloudById.get(record.id);
      if (!cloud) return true;
      if (cloud.occurrenceKey && cloud.occurrenceKey !== record.occurrenceKey) return false;
      return JSON.stringify(cloudPayload(record, ownerId, cloud)) !== JSON.stringify(cloudPayload(cloud, ownerId, cloud));
    }) : [];
    store?.mergeCloud(cloudRecords);
    if (!receivedFirstSnapshot) {
      receivedFirstSnapshot = true;
      store?.recheckLegacyCloudRejections?.(ownerId);
      // Upload local account-cache records that were created offline. Every
      // transaction performs a monotonic merge before writing.
      store?.queueLocalCloudRecords?.(pending);
    }
  }, (error) => {
    if (generation !== subscriptionGeneration) return;
    unsubscribeNotifications = null;
    if (backoff?.classify?.(error).temporary) {
      const wait = backoff.pause(error);
      notificationRetry = setTimeout(() => connectNotificationListener(ownerId, generation), Math.max(10000, wait));
    } else console.warn('[NotificationCloud] Snapshot unavailable; local cache remains active.', error?.message || error);
  });
}

const adapter = Object.freeze({ writeRecords, migrateRecords });
window.LootLinguaNotificationStore?.registerCloudAdapter(adapter);

const API = Object.freeze({
  writeRecords,
  migrateRecords,
  latestTrustedQuizAt,
  serialize,
  stopSubscription,
});
Object.defineProperty(window, 'LootLinguaNotificationCloud', {
  value: API,
  configurable: false,
  enumerable: true,
  writable: false,
});

onAuthStateChanged(auth, (user) => {
  trustedQuizCache = null;
  const ownerId = user?.uid || 'guest';
  window.LootLinguaNotificationStore?.switchOwner(ownerId);
  subscribeForUser(user);
  if (user) void window.LootLinguaNotificationStore?.retryDeferredCloudWrites?.();
});

window.addEventListener('beforeunload', stopSubscription, { once: true });
