export const AVATARS = Object.freeze([
  ['word-explorer', 'مستكشف الكلمات', 'Word Explorer', 'explorers'],
  ['traveler', 'الرحّالة', 'The Traveler', 'explorers'],
  ['world-discoverer', 'مكتشف العوالم', 'World Discoverer', 'explorers'],
  ['scholar', 'الباحثة', 'The Scholar', 'explorers'],
  ['crown-guardian', 'حارس التاج', 'Crown Guardian', 'legends'],
  ['knight', 'الفارسة', 'The Knight', 'legends'],
  ['word-mage', 'ساحر الكلمات', 'Word Mage', 'legends'],
  ['scroll-guardian', 'حارسة المخطوطة', 'Scroll Guardian', 'legends'],
  ['loot-bot', 'روبوت الغنائم', 'Loot Bot', 'heroes'],
  ['gate-runner', 'عدّاء البوابة', 'Gate Runner', 'heroes'],
  ['treasure-guardian', 'حارس الكنز', 'Treasure Guardian', 'heroes'],
  ['gate-protector', 'حامي البوابات', 'Gate Protector', 'heroes'],
].map(([id, ar, en, group]) => Object.freeze({ id, ar, en, group })));
export const avatarIds = AVATARS.map(row => row.id);

export function normalizeIdentity(input) {
  if (!input || typeof input !== 'object') throw Error('identity/invalid');
  const displayName = String(input.displayName || '').trim().normalize('NFC');
  if (!displayName || [...displayName].length > 30 || /[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/u.test(displayName)) throw Error('identity/name');
  const avatar = input.avatar || { kind: 'default', id: '', version: input.version || '' };
  if (!['default', 'catalog', 'upload'].includes(avatar.kind) || typeof avatar.version !== 'string' ||
      !/^[a-zA-Z0-9-]{1,100}$/.test(avatar.version)) throw Error('identity/avatar');
  if (avatar.kind === 'catalog' && !avatarIds.includes(avatar.id)) throw Error('identity/avatar');
  let photo = null;
  if (avatar.kind === 'upload') {
    const data = input.photo;
    if (!data || !['image/webp', 'image/jpeg', 'image/png'].includes(data.mime) ||
        typeof data.data !== 'string' || !/^[A-Za-z0-9+/]+={0,2}$/.test(data.data) ||
        data.data.length > 54616 || !data.data.length) throw Error('identity/photo');
    const padding = data.data.endsWith('==') ? 2 : data.data.endsWith('=') ? 1 : 0;
    const size = data.data.length * 3 / 4 - padding;
    if (!Number.isInteger(size) || size > 40960) throw Error('identity/photo');
    photo = { mime: data.mime, data: data.data, version: avatar.version };
  }
  return {
    displayName,
    avatar: { kind: avatar.kind, id: avatar.kind === 'catalog' ? avatar.id : '', version: avatar.version },
    photo,
  };
}

export function adoptGuestIdentity(profile, guest) {
  if (profile.avatar || !guest.avatar) return null;
  try {
    const identity = normalizeIdentity({
      displayName: guest.displayName,
      avatar: guest.avatar, photo: guest.identityPhoto,
    });
    if (profile.displayName) identity.displayName = profile.displayName;
    return identity;
  } catch (_) { return null; }
}
