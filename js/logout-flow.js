export function publicLandingPath(locationLike = {}) {
  const hostname = String(locationLike.hostname || '');
  const pathname = String(locationLike.pathname || '/');
  if (!hostname.endsWith('.github.io')) return '/';
  const segments = pathname.split('/').filter(Boolean);
  return segments.length ? `/${segments[0]}/` : '/';
}

export async function runLogoutSequence(operations = {}) {
  const isCurrent = () => operations.isCurrent?.() !== false;
  const canCleanup = () => operations.canCleanup?.() !== false;
  if (!isCurrent()) return false;
  // The durable, account-scoped outbox survives sign-out. An unavailable
  // network must not hold the authentication action hostage indefinitely.
  let timer;
  try {
    await Promise.race([
      Promise.resolve().then(() => operations.savePendingProfile?.()).catch(() => {}),
      new Promise(resolve => { timer = setTimeout(resolve, operations.saveTimeoutMs ?? 2000); }),
    ]);
  } finally { clearTimeout(timer); }
  if (!isCurrent()) return false;
  operations.prepareLogout?.();
  const accountCleanup = operations.waitForAccountCleanup?.() || Promise.resolve();
  if (!isCurrent()) return false;
  await operations.signOut?.();
  await accountCleanup;
  for (const step of ['clearAccountState', 'purgeGuestIsolationState', 'resetProfileState', 'closeLogoutUi', 'afterCleanup', 'navigateToLanding']) {
    if (!canCleanup()) return false;
    await operations[step]?.();
  }
  return true;
}
