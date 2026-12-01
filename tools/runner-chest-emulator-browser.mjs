// Full application + actual Firebase SDK/transactions/rules, synthetic account.
import assert from 'node:assert/strict';
import {initializeApp,deleteApp} from 'firebase-admin/app';
import {getFirestore} from 'firebase-admin/firestore';
import {browser} from './games-browser-harness.mjs';
import {mkdir,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
const root=resolve(import.meta.dirname,'..'),out=resolve(root,'reports/runner-motion');await mkdir(out,{recursive:true});
process.env.FIRESTORE_EMULATOR_HOST='127.0.0.1:8080';
const admin=initializeApp({projectId:'demo-lootlingua'},'runner-chests-'+Date.now()),db=getFirestore(admin);let app;
const result={checks:[]};
try{
 const email='runner-'+Date.now()+'@example.test',password='LocalOnly_9273_Test';
 const signup=await fetch('http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo-lootlingua',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password,returnSecureToken:true})});assert.ok(signup.ok);const {localId:uid}=await signup.json();
 const day=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Amman',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const ref=db.doc(`users/${uid}/meta/profile`);
 await ref.set({displayName:'Runner Test',userXP:100,xpEconomyVersion:2,runnerCoins:10,streakFreezes:2,dailyStreak:1,lastActivityDate:day,streakState:{timeZone:'Asia/Amman',settledThrough:day},_syncRevision:1,extraChests:[0,1,2].map(i=>({id:'old-'+i,kind:'training',slot:i,readyAt:Date.now()-1000,xp:7,freezes:0}))});
 app=await browser(root,{fixture:false});
 await app.send('Network.setBlockedURLs',{urls:['https://firestore.googleapis.com/*','https://identitytoolkit.googleapis.com/*','https://securetoken.googleapis.com/*','https://*.cloudfunctions.net/*','https://www.googletagmanager.com/*','https://www.google-analytics.com/*']});
 const ready=async()=>{await app.until(()=>window.__lootlinguaAuthResolved===true&&typeof getLootlinguaProfilePayload==='function');await app.run(()=>{window.LootLinguaEntryExperienceController?.close?.({silent:true});window.SmartLoadingOverlay?.forceHide();window.finishInitialFeatureLoad?.()})};
 const page=app.url+'/app/dictionary?firebaseEmulator=1';await app.send('Page.navigate',{url:page});await ready();
 await app.run(async(email,password)=>{const S=await import('https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js');await S.signInWithEmailAndPassword(auth,email,password)},email,password);await app.until(()=>window._profileLoaded&&getLootlinguaProfilePayload().userXP===100&&window.LootLinguaTreasure);
 await app.run(()=>{window.originalBackoff=LootLinguaCloudBackoff;window.LootLinguaCloudBackoff={...originalBackoff,assertAvailable(){throw Object.assign(Error('Synthetic quota'),{code:'resource-exhausted'})},classify:()=>({temporary:true,reason:'quota'}),pause:()=>60000,remaining:()=>60000}});
 const deferred=await app.run(()=>LootLinguaTreasure.collectRunner('emulator-run-123',{kind:'silver',pickupIndex:0,distance:900}));assert.equal(deferred.deferred,true);assert.equal((await ref.get()).data().extraChests.length,3);
 assert.equal(await app.run(()=>LootLinguaTreasure.runnerAvailability().full),true);
 assert.ok((await app.run(()=>LootLinguaTreasure.training('runner','late-round-123',4))).includes('جاهزة'));
 result.checks.push('Actual quota path: fourth admission is durable locally, no Firestore award or fifth end-round chest.');
 // Keep the synthetic quota active through a full reload, before queued flushes.
 await app.send('Page.addScriptToEvaluateOnNewDocument',{source:"let realBackoff;Object.defineProperty(window,'LootLinguaCloudBackoff',{configurable:true,get(){return realBackoff},set(value){window.savedRealBackoff=value;realBackoff={...value,assertAvailable(){throw Object.assign(Error('Synthetic quota'),{code:'resource-exhausted'})},classify:()=>({temporary:true,reason:'quota'}),pause:()=>60000,remaining:()=>60000}}});"});
 await app.send('Page.reload');await ready();await app.until(()=>window._profileLoaded&&auth.currentUser&&window.LootLinguaTreasure);assert.equal(await app.run(()=>LootLinguaTreasure.runnerAvailability().full),true);
 await app.run(()=>{const original=window.savedRealBackoff;Object.defineProperty(window,'LootLinguaCloudBackoff',{configurable:true,writable:true,value:original})});
 await app.run(()=>flushProfileIntents());await app.until(()=>window.__lootlinguaProfileSnapshot?.data?.extraChests?.length===4);
 let profile=(await ref.get()).data();assert.equal(profile.extraChests.length,4);assert.equal(profile.userXP,100);assert.equal(profile.runnerCoins,10);const chest=profile.extraChests.find(c=>c.runnerKind==='silver');assert.ok(chest);assert.ok(chest.readyAt>=Date.now()+3.9*3600000);
 result.checks.push('Real reload preserves the pending reservation; recovery admits exactly one chest with a fresh verified wait and no early XP/coins.');
 const waiting=await app.run(id=>commitProfileIntent({type:'treasure-open',chestId:id,eventId:'premature-open'}),chest.id);assert.equal(waiting.reason,'extra-chest-waiting');
 await ref.update({extraChests:profile.extraChests.map(c=>c.id===chest.id?{...c,readyAt:Date.now()-1}:c),_syncRevision:profile._syncRevision+1});
 const open=await app.run(async id=>{const intent={type:'treasure-open',chestId:id,eventId:'emulator-open-once'};return await Promise.all([commitProfileIntent(intent),commitProfileIntent(intent)])},chest.id);
 profile=(await ref.get()).data();assert.equal(profile.extraChests.length,3);assert.equal(profile.runnerCoins,10+chest.coins);assert.equal(profile.userXP,100+chest.xp);assert.equal(profile.streakFreezes,2+chest.freezes);
 result.checks.push('Actual SDK + current Firestore Rules: waiting open rejected, duplicate open receipted once, correct coins/XP and existing freezes preserved.');
 // Real theme and vault rendering; the game fixtures above do not impersonate users.
 await app.viewport(390,844,true);await app.run(()=>{document.querySelectorAll('.view').forEach(v=>v.style.display='none');document.getElementById('treasureView').style.display='block';LootLinguaTreasure.refresh();document.getElementById('treasureVault').scrollIntoView({block:'center'})});await app.shot(resolve(out,'vault-account-mobile.png'));
 result.errors=app.errors;assert.deepEqual(app.errors,[]);await writeFile(resolve(out,'emulator.json'),JSON.stringify(result,null,2));console.log(JSON.stringify(result));
}catch(error){if(app)await app.shot(resolve(out,'emulator-failure.png')).catch(()=>{});await writeFile(resolve(out,'emulator-failure.json'),JSON.stringify({error:String(error.stack),errors:app?.errors},null,2));throw error}finally{app?.close();await deleteApp(admin)}
