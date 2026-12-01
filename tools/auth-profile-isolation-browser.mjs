// Real Firebase Auth + Firestore emulators, real app DOM and shared-tab persistence.
// All accounts are synthetic and every database request is loopback-only.
import assert from 'node:assert/strict';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { initializeApp, deleteApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';
import { browser } from './games-browser-harness.mjs';

const root=resolve(import.meta.dirname,'..'), out=resolve(process.argv[2]||resolve(root,'../session-isolation-private/browser'));
await mkdir(out,{recursive:true});
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
process.env.FIREBASE_AUTH_EMULATOR_HOST='127.0.0.1:9099';
const admin=initializeApp({projectId:'demo-lootlingua'},'auth-isolation-'+Date.now()),db=getFirestore(admin);
const report={checks:[],snapshots:[]};let app;
const password='LocalOnly_9273_Test';
async function register(label){const email=label+'-'+Date.now()+'@example.test';const response=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-lootlingua',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});assert.ok(response.ok);const value=await response.json();return{uid:value.localId,email}}
try{
const A=await register('account-a'),B=await register('account-b');
const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
for(const[user,xp,name,max]of[[A,4281,'Account A',25],[B,12,'Account B',1]]){
await db.doc(`users/${user.uid}/meta/profile`).set({userXP:xp,xpEconomyVersion:2,displayName:name,maxStreak:max,dailyStreak:1,lastActivityDate:today,streakFreezes:3,streakState:{timeZone:'Asia/Amman',settledThrough:today},_syncRevision:1});
await db.doc(`users/${user.uid}/words/word-${name.slice(-1)}`).set({text:name==='Account A'?'journey':'river',meaning:name==='Account A'?'رحلة':'نهر',category:'عام',order:1,createdAt:new Date(),userId:user.uid});
}
app=await browser(root,{fixture:false});
await app.send('Network.setBlockedURLs',{urls:['https://firestore.googleapis.com/*','https://identitytoolkit.googleapis.com/*','https://securetoken.googleapis.com/*','https://*.cloudfunctions.net/*','https://www.googletagmanager.com/*','https://www.google-analytics.com/*']});
await app.viewport(1366,900);
await app.send('Page.addScriptToEvaluateOnNewDocument',{source:`if(!localStorage.getItem('fixture-isolation-seeded')){localStorage.setItem('fixture-isolation-seeded','1');localStorage.setItem('userXP','4281');localStorage.setItem('lootlinguaMaxStreak','25');localStorage.setItem('lootlinguaDisplayName','Account A');}`});
const page=app.url+'/app/dictionary?firebaseEmulator=1';
const ready=async()=>{await app.until(()=>window.__lootlinguaAuthResolved===true&&typeof getLootlinguaProfilePayload==='function'&&window.LootLinguaProfileSession);await app.run(()=>{window.LootLinguaEntryExperienceController?.close?.({silent:true});window.SmartLoadingOverlay?.forceHide();window.finishInitialFeatureLoad?.()})};
const snapshot=async(label)=>{const row=await app.run(label=>({label,uid:auth.currentUser?.uid||'',projection:localStorage.getItem('lootlingua:profile-display-owner:v1'),payload:getLootlinguaProfilePayload(),words:(window.words||[]).map(x=>x.text||x.word),loginVisible:getComputedStyle(document.getElementById('loginBtn')).display!=='none',hero:document.getElementById('heroLevelBadge')?.textContent}),label);report.snapshots.push(row);return row};
const login=async user=>{await app.run(async(email,password)=>{const sdk=await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js');await sdk.signInWithEmailAndPassword(auth,email,password)},user.email,password);await app.until(uid=>auth.currentUser?.uid===uid,user.uid)};
const settled=async(user,xp)=>{await app.until((uid,xp)=>auth.currentUser?.uid===uid&&window._profileLoaded&&getLootlinguaProfilePayload().userXP===xp&&window.words?.length===1,user.uid,xp)};
await app.send('Page.navigate',{url:page});await ready();
let row=await snapshot('unsigned boot with old account cache');assert.equal(row.uid,'');assert.equal(row.payload.userXP,0);assert.equal(row.payload.maxStreak,0);assert.equal(row.payload.displayName,'');assert.equal(row.loginVisible,true);
await app.run(()=>showModal('profileModal'));await app.shot(resolve(out,'guest-clean-profile.png'));await app.run(()=>hideModal('profileModal'));
report.checks.push('Old unscoped XP/name/streak never appear in an unsigned session.');

await login(A);await settled(A,4281);row=await snapshot('A signed in');assert.equal(row.payload.displayName,'Account A');assert.equal(row.payload.maxStreak,25);assert.equal(row.loginVisible,false);
await app.send('Page.reload');await ready();await settled(A,4281);await snapshot('A survives full reload');
report.checks.push('Actual Firebase local persistence retains A on a full reload.');

await app.run(async()=>{const sdk=await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js');await sdk.signOut(auth)});await app.until(()=>!auth.currentUser&&getLootlinguaProfilePayload().userXP===0);row=await snapshot('external SDK sign-out');assert.equal(row.payload.displayName,'');assert.equal(row.payload.maxStreak,0);assert.equal(row.words.length,0);
report.checks.push('External auth-null transition resets all visible account data and words.');

await app.run(()=>{const applying=window.__applyingCloudProfile;window.__applyingCloudProfile=true;applyCanonicalLootlinguaProfile({userXP:31,maxStreak:3,dailyStreak:2,lastActivityDate:'2026-11-30',displayName:'Guest Local',streakFreezes:2,streakState:{timeZone:'Asia/Amman',settledThrough:'2026-11-30'}});window.__applyingCloudProfile=applying;writeWordsToStorage([{id:'guest-word',text:'guest',meaning:'ضيف',category:'عام'}],'normal','guest');loadGuestDictionaryState()});
await login(A);await app.until(()=>!!window.__guestMigrationSummary||window._profileLoaded);await app.run(()=>{if(window.__guestMigrationSummary)declineGuestMigration()});await settled(A,4281);
await app.run(()=>{window.otherTab=window.open('/app/dictionary?firebaseEmulator=1','isolation-second-tab')});await app.until(()=>otherTab?.__lootlinguaAuthResolved===true&&otherTab.auth?.currentUser?.uid===auth.currentUser.uid);
await app.run(async(email,password)=>{const A=await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js'),S=await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js');const secondary=A.initializeApp(A.getApps()[0].options,'isolation-target');const other=S.getAuth(secondary);S.connectAuthEmulator(other,'http://127.0.0.1:9099',{disableWarnings:true});await S.setPersistence(other,S.inMemoryPersistence);window.targetUser=(await S.signInWithEmailAndPassword(other,email,password)).user;window.authSdk=S;window.releaseLogoutSave=null;window.originalSave=window._saveProfileToCloudNow;window._saveProfileToCloudNow=()=>new Promise(done=>{window.releaseLogoutSave=done});window.staleLogout=confirmLogout();await auth.updateCurrentUser(targetUser);releaseLogoutSave();await staleLogout;window._saveProfileToCloudNow=originalSave},B.email,password);
await app.until(()=>!!window.__guestMigrationSummary||window._profileLoaded);await app.run(()=>{if(window.__guestMigrationSummary)declineGuestMigration()});await settled(B,12);assert.equal(await app.run(()=>location.pathname),'/app/dictionary');
row=await snapshot('B survives delayed logout requested by A');assert.equal(row.payload.displayName,'Account B');assert.equal(row.payload.maxStreak,1);
await app.until(uid=>otherTab.auth.currentUser?.uid===uid,B.uid);report.checks.push('Delayed logout from A cannot sign out/reset B; the second tab follows B.');
await app.run(()=>otherTab.eval("import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js').then(S=>S.signOut(auth))"));
await app.until(()=>!auth.currentUser&&getLootlinguaProfilePayload().userXP===31);row=await snapshot('guest restored after second-tab logout');assert.equal(row.payload.displayName,'Guest Local');assert.equal(row.payload.maxStreak,3);assert.equal(row.payload.streakFreezes,2);assert.equal(row.words[0],'guest');
assert.deepEqual(row.payload.streakState,{timeZone:'Asia/Amman',settledThrough:'2026-11-30'});report.checks.push('Second-tab logout restores only genuine guest progress, words and freeze state.');
await app.run(()=>otherTab.close());
await app.send('Page.reload');await ready();row=await snapshot('guest survives reload');assert.equal(row.payload.userXP,31);assert.equal(row.payload.displayName,'Guest Local');
await app.run(()=>showModal('profileModal'));await app.shot(resolve(out,'guest-preserved-profile.png'));await app.run(()=>hideModal('profileModal'));
report.errors=app.errors;assert.deepEqual(app.errors,[]);await writeFile(resolve(out,'browser-results.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({checks:report.checks,errors:app.errors},null,2));
}catch(error){if(app)await app.shot(resolve(out,'failure.png')).catch(()=>{});const details=app?await app.run(()=>({authReady:window.__lootlinguaAuthResolved,uid:window.auth?.currentUser?.uid,payload:window.getLootlinguaProfilePayload?.(),profileLoaded:window._profileLoaded,initialReady:window.__lootlinguaInitialDataReady,migration:window.__guestMigrationSummary?.uid,body:document.body.innerText.slice(-1800)})).catch(()=>null):null;await writeFile(resolve(out,'failed.json'),JSON.stringify({error:String(error.stack),details,errors:app?.errors},null,2));throw error}finally{app?.close();await deleteApp(admin)}
