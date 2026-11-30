import { AVATARS, normalizeIdentity } from './identity-policy.mjs';

const root = window;
const owner = () => root.auth?.currentUser?.uid || 'guest';
const key = uid => 'lootlingua:identity:v1:' + uid;
let photoRequest = null, pendingSave = null, editor = null, editorOwner = '', draft = null, crop = null, cropRequest = 0;
const en = () => document.documentElement.lang.startsWith('en');
const text = (ar, english) => en() ? english : ar;
function read(uid = owner()) {
  try { return JSON.parse(localStorage.getItem(key(uid)) || 'null'); } catch (_) { return null; }
}
function write(value, uid = owner()) { localStorage.setItem(key(uid), JSON.stringify(value)); }
function photoURL(value) {
  if (value?.avatar?.kind === 'catalog') return 'assets/avatars/' + value.avatar.id + '.webp?v=1';
  if (value?.avatar?.kind === 'upload' && value.photo?.version === value.avatar.version) return 'data:' + value.photo.mime + ';base64,' + value.photo.data;
  return '';
}
function imageAt(node, value) {
  if (!node) return;
  const url = photoURL(value);
  const previous = node.querySelector(':scope > img.identity-avatar');
  if (!url) { previous?.remove(); return; }
  const image = previous || document.createElement('img');
  image.className = 'identity-avatar'; image.alt = '';
  image.width = image.height = 256; image.decoding = 'async';
  if (image.getAttribute('src') !== url) image.src = url;
  image.onerror = () => { image.remove(); };
  if (!previous) node.append(image);
}
function paint() {
  const value = read();
  for (const id of ['heroAvatarCircle', 'profileModalAvatar']) imageAt(document.getElementById(id), value);
  const name = document.getElementById('heroDisplayName');
  if (name) { name.textContent = value?.displayName || ''; name.hidden = !name.textContent; }
}
async function accept(profile, uid) {
  if (!uid || uid !== owner()) return;
  const queued = root.getPendingLootlinguaIdentity?.(uid);
  if (queued) {
    try {
      write(normalizeIdentity(queued), uid); root.syncHeroAvatar?.(); paint(); return;
    } catch (_) { /* Keep the confirmed profile if a stored command is invalid. */ }
  }
  const prior = read(uid);
  if (!profile.avatar) { paint(); return; }
  const value = { displayName: profile.displayName || '', avatar: profile.avatar,
    photo: pendingSave?.uid === uid && pendingSave.value.avatar.version === profile.avatar.version
      ? pendingSave.value.photo : prior?.avatar?.version === profile.avatar.version ? prior.photo : null };
  try { write(value, uid); } catch (_) {}
  root.syncHeroAvatar?.(); paint();
  if (value.avatar.kind !== 'upload' || value.photo || !root.loadLootlinguaAvatar ||
      photoRequest === uid + ':' + value.avatar.version || root.LootLinguaCloudBackoff?.reason()) return;
  const request = uid + ':' + value.avatar.version;
  photoRequest = request;
  try {
    const photo = await root.loadLootlinguaAvatar(uid);
    if (owner() !== uid || read(uid)?.avatar.version !== value.avatar.version || photo?.version !== value.avatar.version) return;
    const checked = normalizeIdentity({ ...value, photo });
    write(checked, uid); paint();
  } catch (error) {
    root.LootLinguaCloudBackoff?.pause(error);
    console.warn('[Avatar] Image is available after connection recovery.', error.code || error.message);
  }
  finally { if (photoRequest === request) photoRequest = null; }
}
function element(tag, cls, content) {
  const node = document.createElement(tag); if (cls) node.className = cls;
  if (content) node.textContent = content; return node;
}
function button(label, callback, cls = 'entry-secondary') {
  const node = element('button', cls, label); node.type = 'button'; node.addEventListener('click', callback); return node;
}
function releaseCrop() {
  cropRequest++;
  if (!crop) return;
  URL.revokeObjectURL(crop.url);
  crop.image.src = ''; crop = null;
}
function close() {
  if (!editor) return;
  releaseCrop(); root.LootLinguaModalFocus?.close(editor); root.unlockBackgroundScroll?.('identity');
  editor.remove(); editor = null; draft = null;
}
function preview() {
  const avatar = editor.querySelector('.identity-preview-avatar');
  avatar.replaceChildren(element('span', '', draft.displayName?.charAt(0) || 'L'));
  imageAt(avatar, draft);
  editor.querySelector('[data-identity-preview-name]').textContent = draft.displayName || text('اسمك', 'Your name');
  editor.querySelectorAll('[data-avatar-id]').forEach(node => {
    node.setAttribute('aria-pressed', String(draft.avatar.kind === 'catalog' && draft.avatar.id === node.dataset.avatarId));
  });
}
function revealPreview() {
  const panel = editor?.querySelector('.identity-editor-card'), target = editor?.querySelector('.identity-preview');
  if (!panel || !target) return;
  const box = panel.getBoundingClientRect(), item = target.getBoundingClientRect();
  if (item.top >= box.top + 12 && item.bottom <= box.bottom - 12) return;
  panel.scrollTo({ top: Math.max(0, panel.scrollTop + item.top - box.top - 16),
    behavior: root.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}
function showEditor() {
  if (editor) return;
  root.LootLinguaSmartOnboarding?.close?.();
  root.LootLinguaGuide?.acknowledge?.('profile-identity');
  editorOwner = owner();
  const snapshot = root.__lootlinguaProfileSnapshot;
  const accountName = (snapshot?.uid === editorOwner && snapshot.data?.displayName) || root.auth?.currentUser?.displayName || getProfileDisplayName();
  draft = structuredClone(read() || { displayName: accountName, avatar: { kind: 'default', id: '', version: crypto.randomUUID() }, photo: null });
  if (!draft.displayName) draft.displayName = accountName || '';
  editor = element('section', 'identity-editor');
  editor.setAttribute('role', 'dialog'); editor.setAttribute('aria-modal', 'true'); editor.setAttribute('aria-labelledby', 'identityEditorTitle');
  editor.innerHTML = `<div class="identity-editor-card" tabindex="-1">
    <header class="identity-editor-heading"><h2 id="identityEditorTitle">${text('تعديل الملف الشخصي', 'Edit profile')}</h2></header>
    <div class="identity-preview"><span class="identity-preview-avatar"></span><strong dir="auto" data-identity-preview-name></strong></div>
    <label class="identity-name-label">${text('اسم العرض', 'Display name')}<input id="identityName" dir="auto" autocomplete="nickname" maxlength="60"></label>
    <div class="identity-source-actions"></div>
    <input id="identityUpload" type="file" accept="image/jpeg,image/png,image/webp" hidden>
    <div class="identity-crop" hidden></div><div class="identity-gallery"></div>
    <p class="identity-error" role="status"></p><footer class="identity-editor-actions"></footer></div>`;
  const name = editor.querySelector('#identityName'); name.value = draft.displayName;
  name.addEventListener('input', () => { draft.displayName = name.value; preview(); });
  const upload = editor.querySelector('#identityUpload');
  const actions = editor.querySelector('.identity-source-actions');
  actions.append(button(text('رفع صورة', 'Upload photo'), () => upload.click()),
    button(text('الصورة الافتراضية', 'Default avatar'), () => {
      releaseCrop(); editor.querySelector('.identity-crop').hidden = true;
      draft.avatar = { kind: 'default', id: '', version: crypto.randomUUID() }; draft.photo = null; preview();
    }));
  upload.addEventListener('change', () => { if (upload.files[0]) void loadCrop(upload.files[0]); upload.value = ''; });
  const groups = { explorers: ['المستكشفون', 'The Explorers'], legends: ['الأساطير', 'The Legends'], heroes: ['أبطال LootLingua', 'The Loot Heroes'] };
  const gallery = editor.querySelector('.identity-gallery');
  for (const [group, names] of Object.entries(groups)) {
    const section = element('section'); section.append(element('h3', '', text(...names)));
    const grid = element('div', 'identity-avatar-grid');
    for (const item of AVATARS.filter(item => item.group === group)) {
      const choice = button('', () => {
        releaseCrop(); editor.querySelector('.identity-crop').hidden = true;
        draft.avatar = { kind: 'catalog', id: item.id, version: crypto.randomUUID() }; draft.photo = null; preview();
        revealPreview();
      }, 'identity-avatar-choice');
      choice.dataset.avatarId = item.id; choice.setAttribute('aria-label', text(item.ar, item.en));
      const image = document.createElement('img');
      image.src = 'assets/avatars/' + item.id + '.webp?v=1'; image.alt = ''; image.loading = 'lazy'; image.decoding = 'async'; image.width = image.height = 256;
      choice.append(image, element('span', '', text(item.ar, item.en))); grid.append(choice);
    }
    section.append(grid); gallery.append(section);
  }
  editor.querySelector('.identity-editor-heading').append(button('×', close, 'world-manage-back'));
  editor.querySelector('.identity-editor-actions').append(button(text('إلغاء', 'Cancel'), close),
    button(text('حفظ التغييرات', 'Save changes'), save, 'btn-main identity-save'));
  document.body.append(editor); root.lockBackgroundScroll?.('identity'); root.LootLinguaModalFocus?.open(editor, {
    dialog: editor.firstElementChild, onEscape: close,
  });
  preview(); name.focus({ preventScroll: true });
}
async function save() {
  const message = editor.querySelector('.identity-error'), submit = editor.querySelector('.identity-save');
  if (crop) { message.textContent = text('اعتمد القص أو ألغِه أولًا.', 'Apply or cancel the crop first.'); return; }
  try {
    const value = normalizeIdentity({ ...draft, avatar: { ...draft.avatar, version: crypto.randomUUID() } });
    if (owner() !== editorOwner) return close();
    const uid = editorOwner;
    submit.disabled = true;
    // Queue persistence must succeed before an optimistic image is exposed.
    if (uid !== 'guest') {
      if (!root.commitProfileIntent) throw Error('identity/not-ready');
      pendingSave = { uid, value };
      const result = await root.commitProfileIntent({ type: 'identity', ...value });
      if (owner() !== uid) return;
      if ((!result?.saved && !result?.deferred) || result?.reason === 'identity/invalid') throw Error('identity/save');
    }
    write(value, uid);
    localStorage.setItem('lootlinguaDisplayName', value.displayName);
    if (uid === 'guest') markGuestDataDirty();
    syncHeroAvatar(); close();
  } catch (error) {
    if (editor) {
      message.textContent = error.message === 'identity/name'
        ? text('اكتب اسمًا من 1 إلى 30 حرفًا دون رموز تحكم.', 'Use 1–30 characters without control characters.')
        : text('تعذّر إكمال الحفظ الآن. تعديلاتك ما زالت مفتوحة ويمكنك إعادة المحاولة.', 'Could not finish saving. Your changes are still open; please try again.');
      submit.disabled = false;
    }
  } finally { pendingSave = null; }
}
async function decodeFile(file) {
  if (file.size > 12 * 1024 * 1024) throw Error('identity/large');
  const buffer = await file.arrayBuffer();
  const header = new Uint8Array(buffer);
  const ascii = (a, b) => String.fromCharCode(...header.slice(a, b));
  const valid = header[0] === 255 && header[1] === 216 && header[2] === 255 ||
    ascii(0, 8) === '\x89PNG\r\n\x1a\n' || ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP';
  if (!valid) throw Error('identity/format');
  const view = new DataView(buffer);
  let width = 0, height = 0;
  if (ascii(1, 4) === 'PNG') {
    width = view.getUint32(16); height = view.getUint32(20);
  } else if (ascii(8, 12) === 'WEBP') {
    const type = ascii(12, 16);
    const uint24 = index => header[index] | header[index + 1] << 8 | header[index + 2] << 16;
    if (type === 'VP8X') { width = uint24(24) + 1; height = uint24(27) + 1; }
    if (type === 'VP8 ') { width = view.getUint16(26, true) & 16383; height = view.getUint16(28, true) & 16383; }
    if (type === 'VP8L') {
      const bits = view.getUint32(21, true);
      width = (bits & 16383) + 1; height = (bits >>> 14 & 16383) + 1;
    }
  } else {
    for (let index = 2; index + 8 < header.length;) {
      if (header[index] !== 255) break;
      const marker = header[index + 1], length = view.getUint16(index + 2);
      if (length < 2) break;
      if ([192, 193, 194, 195, 197, 198, 199, 201, 202, 203, 205, 206, 207].includes(marker)) {
        height = view.getUint16(index + 5); width = view.getUint16(index + 7); break;
      }
      index += length + 2;
    }
  }
  if (!width || !height || width * height > 24000000 || Math.max(width, height) > 10000) throw Error('identity/large');
  const url = URL.createObjectURL(file), image = new Image();
  try {
    image.src = url; await image.decode();
    if (!image.naturalWidth || !image.naturalHeight || image.naturalWidth * image.naturalHeight > 24000000 || Math.max(image.naturalWidth, image.naturalHeight) > 10000) throw Error('identity/large');
    return { image, url };
  } catch (error) { URL.revokeObjectURL(url); throw error; }
}
async function loadCrop(file) {
  const host = editor?.querySelector('.identity-crop'), message = editor?.querySelector('.identity-error');
  const requestedEditor = editor;
  const request = ++cropRequest;
  if (!host) return;
  message.textContent = text('جارٍ تجهيز الصورة…', 'Preparing image…');
  try {
    const { image, url } = await decodeFile(file);
    if (request !== cropRequest || editor !== requestedEditor || editorOwner !== owner()) { URL.revokeObjectURL(url); return; }
    releaseCrop();
    host.replaceChildren(); host.hidden = false;
    const canvas = document.createElement('canvas'); canvas.width = canvas.height = 512;
    canvas.className = 'identity-crop-canvas'; canvas.setAttribute('aria-label', text('اسحب لضبط الصورة داخل الدائرة', 'Drag to position the photo'));
    const slider = document.createElement('input'); slider.type = 'range'; slider.min = 1; slider.max = 4; slider.step = .01; slider.value = 1;
    slider.setAttribute('aria-label', text('تكبير الصورة', 'Zoom photo'));
    crop = { image, url, canvas, zoom: 1, rotation: 0, x: 0, y: 0, points: new Map() };
    const controls = element('div', 'identity-crop-actions');
    controls.append(button(text('تدوير', 'Rotate'), () => { crop.rotation = (crop.rotation + 1) % 4; crop.x = crop.y = 0; drawCrop(); }),
      button(text('إعادة ضبط', 'Reset'), () => { crop.zoom = 1; crop.rotation = 0; crop.x = crop.y = 0; slider.value = 1; drawCrop(); }),
      button(text('اعتماد القص', 'Apply crop'), () => void applyCrop()),
      button(text('إلغاء القص', 'Cancel crop'), () => { releaseCrop(); host.hidden = true; }));
    host.append(element('p', '', text('اسحب الصورة واضبط التكبير داخل المعاينة الدائرية.', 'Drag and zoom within the circular preview.')), canvas, slider, controls);
    slider.addEventListener('input', () => { crop.zoom = Number(slider.value); drawCrop(); });
    canvas.addEventListener('pointerdown', event => {
      canvas.setPointerCapture(event.pointerId);
      crop.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
    });
    canvas.addEventListener('pointermove', event => {
      if (!crop?.points.has(event.pointerId)) return;
      const old = [...crop.points.values()], before = crop.points.get(event.pointerId);
      crop.points.set(event.pointerId, { x: event.clientX, y: event.clientY });
      const next = [...crop.points.values()];
      if (next.length === 2) {
        const distance = points => Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        crop.zoom = Math.max(1, Math.min(4, crop.zoom * distance(next) / Math.max(1, distance(old))));
        slider.value = crop.zoom;
      } else {
        const scale = 512 / canvas.getBoundingClientRect().width;
        crop.x += (event.clientX - before.x) * scale; crop.y += (event.clientY - before.y) * scale;
      }
      drawCrop();
    });
    for (const name of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(name, event => crop?.points.delete(event.pointerId));
    canvas.addEventListener('wheel', event => {
      event.preventDefault(); crop.zoom = Math.max(1, Math.min(4, crop.zoom * (event.deltaY < 0 ? 1.07 : .93))); slider.value = crop.zoom; drawCrop();
    }, { passive: false });
    drawCrop(); message.textContent = '';
    host.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  } catch (_) {
    if (request === cropRequest && editor === requestedEditor) message.textContent = text('اختر JPEG أو PNG أو WebP صالحًا بحجم حتى 12 MB وأبعاد حتى 24 مليون بكسل.', 'Choose a valid JPEG, PNG or WebP up to 12 MB and 24 megapixels.');
  }
}
function drawCrop(target = crop?.canvas, overlay = true) {
  if (!crop || !target) return;
  const { image, zoom, rotation } = crop;
  const rotated = rotation % 2;
  const width = rotated ? image.naturalHeight : image.naturalWidth;
  const height = rotated ? image.naturalWidth : image.naturalHeight;
  const scale = Math.max(512 / width, 512 / height) * zoom;
  crop.x = Math.max(-(width * scale - 512) / 2, Math.min(crop.x, (width * scale - 512) / 2));
  crop.y = Math.max(-(height * scale - 512) / 2, Math.min(crop.y, (height * scale - 512) / 2));
  const ctx = target.getContext('2d'); ctx.clearRect(0, 0, target.width, target.height); ctx.save();
  ctx.scale(target.width / 512, target.height / 512);
  ctx.translate(256 + crop.x, 256 + crop.y); ctx.rotate(rotation * Math.PI / 2);
  ctx.imageSmoothingQuality = 'high'; ctx.drawImage(image, -image.naturalWidth * scale / 2, -image.naturalHeight * scale / 2, image.naturalWidth * scale, image.naturalHeight * scale);
  ctx.restore();
  if (overlay) {
    ctx.fillStyle = '#02061799'; ctx.beginPath(); ctx.rect(0, 0, 512, 512); ctx.arc(256, 256, 253, 0, 2 * Math.PI, true); ctx.fill('evenodd');
    ctx.strokeStyle = '#ffffffb0'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(256, 256, 253, 0, 2 * Math.PI); ctx.stroke();
  }
}
async function applyCrop() {
  if (!crop) return;
  const activeCrop = crop, activeEditor = editor;
  const canvas = document.createElement('canvas'); canvas.width = canvas.height = 256;
  drawCrop(canvas, false);
  let blob, quality = .85;
  do {
    blob = await new Promise(done => canvas.toBlob(done, 'image/webp', quality));
    if (blob?.type !== 'image/webp') blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', quality));
    quality -= .08;
  } while (blob && blob.size > 25600 && quality >= .37);
  if (crop !== activeCrop || editor !== activeEditor) return;
  if (!blob || blob.size > 40960) { editor.querySelector('.identity-error').textContent = text('تعذّر ضغط الصورة. جرّب صورة أخرى.', 'Could not compress this photo. Try another.'); return; }
  const data = await new Promise(done => { const reader = new FileReader(); reader.onload = () => done(reader.result.split(',')[1]); reader.readAsDataURL(blob); });
  if (crop !== activeCrop || editor !== activeEditor) return;
  const version = crypto.randomUUID();
  draft.avatar = { kind: 'upload', id: '', version }; draft.photo = { data, mime: blob.type, version };
  releaseCrop(); editor.querySelector('.identity-crop').hidden = true; preview();
}
function mountProfile() {
  const body = document.querySelector('#profileModal .profile-modal-body');
  const settings = element('div', 'profile-settings-column'), identity = element('div', 'profile-identity-column');
  [...body.children].forEach((section, index) => (index < 3 ? identity : settings).append(section));
  body.append(identity, settings);
  const edit = button(text('تعديل الملف الشخصي', 'Edit profile'), showEditor, 'profile-edit-identity');
  document.querySelector('.profile-modal-hero').append(edit);
  const name = element('strong'); name.id = 'heroDisplayName'; name.dir = 'auto';
  document.getElementById('heroLevelBadge')?.before(name);
}
root.LootLinguaIdentity = Object.freeze({
  current: read, paint, accept, open: showEditor,
  payload(uid = owner()) {
    const value = read(uid);
    return value?.avatar ? { displayName: value.displayName, avatar: value.avatar, ...(value.photo ? { identityPhoto: value.photo } : {}) } : {};
  },
});
mountProfile(); paint();
root.dispatchEvent(new Event('lootlingua:profile-identity-ready'));
const refresh = () => {
  const snapshot = root.__lootlinguaProfileSnapshot;
  if (snapshot?.uid === owner() && snapshot.data) void accept(snapshot.data, owner());
};
root.addEventListener('lootlingua:auth-state', () => { close(); photoRequest = null; paint(); });
root.addEventListener('lootlingua:profile-snapshot', refresh);
root.addEventListener('lootlingua:profile-loaded', refresh);
root.addEventListener('online', refresh);
root.addEventListener('lootlingua:cloud-capacity-change', refresh);
root.addEventListener('storage', event => { if (event.key === key(owner())) { syncHeroAvatar(); } });
refresh();
