// The legacy profile keys are a display projection, not a guest/account identity.
// Bind that projection before auth listeners render or start cloud work.
export const PROFILE_DISPLAY_OWNER_KEY = 'lootlingua:profile-display-owner:v1';
const RETAINED_GUEST_KEY = 'lootlingua:retained-guest-profile:v1';
const UNATTRIBUTED_CACHE_KEY = 'lootlingua:unattributed-profile-cache:v1';
const ownerOf = user => user?.uid ? 'user:' + user.uid : 'guest';

export function createProfileSession(root, storage = root.localStorage) {
  let activeOwner = null;
  const storedOwner = () => storage?.getItem(PROFILE_DISPLAY_OWNER_KEY) || '';
  function canReadGuestProjection() {
    const owner = activeOwner || storedOwner();
    return owner === 'guest' || (!owner && root.hasDirtyGuestData?.() === true);
  }
  function retainGuest(data) {
    const serialized = JSON.stringify(data || {});
    if (storage.getItem(RETAINED_GUEST_KEY) !== serialized) storage.setItem(RETAINED_GUEST_KEY, serialized);
  }
  function activate(user) {
    // An older queued auth callback must not reset a newer login.
    if ((user?.uid || '') !== (root.auth?.currentUser?.uid || '')) return false;
    const next = ownerOf(user), previous = activeOwner || storedOwner();
    if (previous === next) { activeOwner = next; return true; }
    const guestOwned = canReadGuestProjection();
    const guest = root.getGuestProgressSnapshot?.() || {};
    if (guestOwned) retainGuest(guest);
    else if (!previous) {
      const data = root.getLootlinguaProfilePayload?.();
      // Keep the pre-upgrade cache for recovery without attributing it to a
      // guest or importing it into a different account.
      if (data && (data.userXP || data.maxStreak || data.displayName || data.titlesState?.unlocked?.length)) {
        storage.setItem(UNATTRIBUTED_CACHE_KEY, JSON.stringify({ data, at: Date.now() }));
      }
    }
    const applying = root.__applyingCloudProfile, hydrating = root.__profileHydrating;
    root.__applyingCloudProfile = root.__profileHydrating = true;
    try {
      root.resetLootlinguaProfileState?.({ clearDisplayName: true, resetTheme: Boolean(previous) });
      if (next === 'guest') {
        // Guest words, mastery and saved anonymous sessions stay in their own
        // existing namespaces. Only a genuine guest profile may be restored.
        if (Object.keys(guest).length) {
          if (root.applyCanonicalLootlinguaProfile) root.applyCanonicalLootlinguaProfile(guest);
          else root.mergeLootlinguaProfileFromCloud?.(guest, { canonical: true });
        }
        const scoped = root.getGuestLootSnapshot?.();
        if (!storage.getItem(RETAINED_GUEST_KEY) && scoped && root.hasMeaningfulGuestLoot?.({ ...scoped, profile: guest })) retainGuest(guest);
      }
      storage.setItem(PROFILE_DISPLAY_OWNER_KEY, next);
      activeOwner = next;
    } finally {
      root.__applyingCloudProfile = applying;
      root.__profileHydrating = hydrating;
    }
    return true;
  }
  return Object.freeze({
    activate, canReadGuestProjection, owner: () => activeOwner || storedOwner(),
    isCurrent(uid) {
      const expected = uid ? 'user:' + uid : 'guest';
      return (!activeOwner || activeOwner === expected) && (!storedOwner() || storedOwner() === expected);
    },
  });
}
if (typeof window !== 'undefined' && !window.LootLinguaProfileSession) {
  window.LootLinguaProfileSession = createProfileSession(window);
}
