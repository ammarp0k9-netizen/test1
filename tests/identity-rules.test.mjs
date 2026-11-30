import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { initializeTestEnvironment, assertSucceeds, assertFails } from '@firebase/rules-unit-testing';
import { doc, getDoc, setDoc, deleteDoc, writeBatch } from 'firebase/firestore';
const projectId = 'demo-lootlingua-identity';
const [host, port] = (process.env.FIRESTORE_EMULATOR_HOST || '127.0.0.1:8080').split(':');
const environment = await initializeTestEnvironment({ projectId, firestore: {
  host, port: Number(port), rules: readFileSync(new URL('../firestore.rules', import.meta.url), 'utf8'),
} });
const avatar = { kind: 'upload', id: '', version: 'image-one' };
const image = { data: 'UklGRg==', mime: 'image/webp', version: 'image-one' };
try {
  const a = environment.authenticatedContext('a').firestore();
  const b = environment.authenticatedContext('b').firestore();
  const profile = doc(a, 'users/a/meta/profile'), photo = doc(a, 'users/a/meta/avatar');
  const batch = writeBatch(a);
  batch.set(profile, { userXP: 50, displayName: 'اسم Player', avatar, _syncRevision: 1 });
  batch.set(photo, image);
  await assertSucceeds(batch.commit());
  await assertSucceeds(getDoc(photo));
  await assertFails(getDoc(doc(b, 'users/a/meta/avatar')));
  await assertFails(setDoc(doc(b, 'users/a/meta/avatar'), image));
  await assertFails(setDoc(photo, { ...image, version: 'stale' }));
  await assertFails(setDoc(photo, { ...image, data: 'A'.repeat(54616) }));
  await assertFails(setDoc(photo, { ...image, mime: 'image/svg+xml' }));
  await assertFails(setDoc(profile, { avatar: { ...avatar, kind: 'catalog', id: 'unknown' } }, { merge: true }));
  const replace = writeBatch(a);
  replace.set(profile, { avatar: { kind: 'catalog', id: 'scholar', version: 'catalog' }, _syncRevision: 2 }, { merge: true });
  replace.delete(photo);
  await assertSucceeds(replace.commit());
  assert.equal((await getDoc(photo)).exists(), false);
  await assertSucceeds(setDoc(doc(a, 'users/a/meta/profile'), { displayName: 'Legacy', userXP: 55, _syncRevision: 3 }, { merge: true }));
  await assertSucceeds(deleteDoc(photo));
  console.log('Owner isolation, image bounds, stale versions, replacements and legacy profile writes passed.');
} finally { await environment.cleanup(); }
