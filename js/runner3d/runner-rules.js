import {vehicleKind,canBoardFromRoof} from './motion.js';
/* City 3D adaptation of js/runner-engine.js. Prompt decks, gate locks, map rotation, hearts and the chest stream retain the Gate Runner rules. */
import { input, advanceBody, advanceTraffic, surfaceAt, poseAt, touchingLane, approachAllowed, decorate, initializeBody, bodyClearance } from './motion.js';
import {nextBeat,reserve,intersects,actionSpace} from './road-plan.js';
import {worlds,worldIds,mapAt} from './worlds.js';
const LANES = 3, MAX_HEARTS = 3, MAX_ENTITIES = 128, MAX_EVENTS = 16;
const SPAWN_Z = 130, GATE_SPAWN_Z = 183, BASE_SPEED = 14, MAX_SPEED = 32;
const NEAR = -15, VEHICLE_EXIT = 0;
const TUNNEL_LENGTH = 42, LONG_TUNNEL_MIN = 240;
const IMPACT_FREEZE_MS = 260, RECOVERY_START_MS = 140;
const GATE_BLOCKER_OFFSET = 6, GATE_COMMIT_Z = .22;
const MAP_INTERVAL_MIN = 34000, MAP_INTERVAL_MAX = 48000, MAP_TUNNEL_LENGTH = 92, MAP_SWITCH_DEPTH = -36;
const TUNNEL_GAP_MS = 8500, MAP_MERGE_WINDOW_MS = 8000;
const INVULNERABLE_MS = 1100;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const clean = value => String(value ?? '').trim().replace(/\s+/g, ' ');

function normalizeWords(words) {
  const seen = new Set();
  return (Array.isArray(words) ? words : []).map(item => ({
    word: clean(item?.word || item?.term),
    meaning: clean(item?.translation || item?.meaning || item?.ar || item?.definition),
  })).filter(item => {
    const key = item.word.toLowerCase() + '\u0000' + item.meaning;
    if (!item.word || !item.meaning || seen.has(key)) return false;
    seen.add(key); return true;
  });
}
function random(state) { return clamp(Number(state._random()) || 0, 0, 1 - Number.EPSILON); }
function choose(state, values) { return values[Math.floor(random(state) * values.length)]; }
function emit(state, event) {
  if (state.events.length < MAX_EVENTS) state.events.push(event);
}
function createState(words, options = {}) {
  const normalized = normalizeWords(words);
  const rng = typeof options.random === 'function' ? options.random : Math.random;
  return {
    words: normalized, lane: 1, hearts: MAX_HEARTS, coins: 0,
    distance: 0, speed: BASE_SPEED, elapsed: 0, running: true, paused: false, over: false,
    action: 'run', actionStartedAt: 0, actionUntil: 0, invulnerableUntil: 0,
    autoRecovery: options.autoRecovery !== false, impact: null, dizzyUntil: 0, edgeBumps: [], _corridors:[[],[],[]], _phrase:null,
    entities: [], gate: null, feedback: null, events: [], magnetUntil:0, _nextMagnet:Infinity,
    _random: rng, _gateLanes: [], _lastGateLane: -1, _queuedAction: null, _tunnelLengths: [],
    _promptDeck: [], _lastPrompt: '', _playedPromptCycle: false, _orderedPrompts: options.orderedPrompts === true,
    jumpOrigin: 0, fallOrigin: 0,
    chestsEnabled: false, chestSeed: 0, chestCount: 0, _nextChestDistance: 700, _chestRow: -1,
    _pool: Array.from({ length: MAX_ENTITIES }, () => ({})), _nextId: 1,
    _nextRowAt: 400, _nextGateAt: 30000 + Math.floor(clamp(Number(rng()) || 0, 0, 1) * 12000), _row: 0, _escapeLane: 1, _safeUntil: 0,
    _canGate: new Set(normalized.map(item => item.meaning)).size >= LANES,
    mapId: 'classic', mapTunnel: null, _mapOrder: [], _mapChoices: [], _nextMapAt: Infinity, _mapTime: 0, _outdoorSinceTunnel: TUNNEL_GAP_MS,
  };
}
function configureMaps(state, mapId, rotation = []) {
  state.mapId = mapId;
  state._mapChoices = [...new Set(rotation)];
  state._mapOrder = [];
  state._mapTime = 0;
  state._outdoorSinceTunnel = TUNNEL_GAP_MS;
  state._nextMapAt = state._mapChoices.length > 1 ? mapInterval(state) : Infinity;
}
function mapInterval(state) {
  return MAP_INTERVAL_MIN + random(state) * (MAP_INTERVAL_MAX - MAP_INTERVAL_MIN);
}
function nextMap(state) {
  if (!state._mapOrder.length) {
    state._mapOrder = state._mapChoices.filter(id => id !== state.mapId);
    for (let i = state._mapOrder.length - 1; i > 0; i--) {
      const j = Math.floor(random(state) * (i + 1));
      [state._mapOrder[i], state._mapOrder[j]] = [state._mapOrder[j], state._mapOrder[i]];
    }
  }
  return state._mapOrder.pop();
}
function maybeMapTunnel(state) {
  if (state.gate || state.mapTunnel || state._mapTime < state._nextMapAt) return;
  // Let an imminent question take the next entrance. It may carry the
  // change itself, and the next tunnel always gets an outdoor gap.
  if (hasGateWords(state) && state._nextGateAt - state.elapsed <= MAP_MERGE_WINDOW_MS) return;
  state.mapTunnel = { kind: 'passage', z: GATE_SPAWN_Z, length: MAP_TUNNEL_LENGTH, mapId: state.mapId, originEntry:state.mapEntry,destination: nextMap(state) };
}
function usable(state) { return state.running && !state.paused && !state.over; }
function move(state,lane) {
  if (!usable(state) || gateEntryLocked(state) || state.impact && state.elapsed<state.impact.freezeUntil) return false;
  if(state.noseDodge)return false;
  if(lane<0||lane>=LANES){
    if(state.edgeBumps.length<2)state.edgeBumps.push(Math.sign(lane-state.lane));
    return false;
  }
  const next=clamp(Math.round(lane),0,2);
  return input(state,next);
}
function perform(state,key) {
  if(!usable(state) || gateEntryLocked(state) || state.impact && state.elapsed<state.impact.freezeUntil)return false;
  return input(state,key);
}
function configureChests(state, enabled, seed = 0) {
  state.chestsEnabled = enabled === true;
  state.chestSeed = (Number(seed) || 0) >>> 0;
}
function sideOccupied(e,z) {
  return e.obstacleType==='train' ? z<=1.1 && z+e.length>-.6 : z<=.65 && z>=-1;
}
function lanePathOpen(s,lane) {
  return !s.entities.some(e=>e.lane===lane && e.kind==='obstacle' && sideOccupied(e,e.z) && (e.obstacleType==='train' ? e.variant==='closed' || surfaceAt(e,-e.z)>s.y+.18 : !clearsObstacle(e.obstacleType,getPose(s))));
}
function clearsObstacle(type, pose) {
  return type === 'train' || type === 'duckwall' && pose.action === 'slide' && pose.top <= .55 ||
    type === 'low' && pose.feet >= .47 || type === 'overhead' && (pose.top <= .6 || pose.feet >= .88) || type === 'wall' && pose.feet >= 1.4;
}
function chooseRecovery(state,collided) {
  let best=null;
  for(let lane=0;lane<LANES;lane++){
    if(collided.gateBarrier && lane!==state.gate?.correctLane)continue;
    if(!lanePathOpen(state,lane))continue;
    const order=['duckwall','overhead'].includes(collided.obstacleType)?['run','down','jump']:['run','jump','down'];
    for(const key of order){
      const cost=Math.abs(lane-state.lane)*2+(key==='run'?0:1);
      if(best && cost>=best.cost)continue;
      const probe={...state,entities:state.entities.filter(e=>e.kind==='obstacle' && e.lane===lane && e.z+(e.length||0)>=-1 && e.z<state.speed*.92).map(e=>({...e})),
        events:[],impact:null,support:null,x:(lane-1)*2.24,lane,vx:0};
      input(probe,key);let safe=true;
      for(let i=0;i<43&&safe;i++){
        const dt=1/60;
        for(const e of probe.entities)e.z-=(probe.speed-(e.velocity||0))*dt;
        probe.elapsed+=dt*1000;advanceBody(probe,dt);
        for(const e of probe.entities){
          if(e.z>.4 || e.z+(e.length||.4)<-.2 || e.gateBarrier && e.id===collided.id)continue;
          if(e.obstacleType==='train'?e.variant==='closed'||probe.y+.12<surfaceAt(e,-e.z):!clearsObstacle(e.obstacleType,getPose(probe))){safe=false;break;}
        }
      }
      if(safe)best={lane,action:key==='down'?'slide':key,cost};
    }
  }
  return best;
}
function getPose(state){return poseAt(state);}
function allocate(state, data) {
  const entity = state._pool.pop();
  if (!entity) return null;
  for (const key of Object.keys(entity)) delete entity[key];
  const mapId=mapAt(state,data.z);
  Object.assign(entity, { id: state._nextId++, active: true, resolved: false, bornAt: state.elapsed, mapId }, data);
  decorate(entity,state);
  state.entities.push(entity); return entity;
}
function retire(state, index) {
  const [entity] = state.entities.splice(index, 1);
  entity.active = false;
  if (state.gate === entity) state.gate = null;
  state._pool.push(entity);
}
function createWordGate(state) {
  const meanings = new Set(state.words.map(item => item.meaning));
  if (meanings.size < LANES) return null;
  if (!state._promptDeck.length) {
    const seen = new Set();
    state._promptDeck = state.words.filter(item => {
      const key = item.word.toLowerCase();
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!state._orderedPrompts || state._playedPromptCycle) {
      for (let i = state._promptDeck.length - 1; i > 0; i--) {
        const other = Math.floor(random(state) * (i + 1));
        [state._promptDeck[i], state._promptDeck[other]] = [state._promptDeck[other], state._promptDeck[i]];
      }
    }
    if (state._promptDeck.length > 1 && state._promptDeck[0].word.toLowerCase() === state._lastPrompt) {
      state._promptDeck.push(state._promptDeck.shift());
    }
    state._playedPromptCycle = true;
  }
  const prompt = state._promptDeck.shift();
  state._lastPrompt = prompt.word.toLowerCase();
  const alternatives = [...meanings].filter(meaning => meaning !== prompt.meaning);
  const first = choose(state, alternatives);
  const second = choose(state, alternatives.filter(meaning => meaning !== first));
  if (!state._gateLanes.length) {
    state._gateLanes = [0, 1, 2];
    for (let index = 2; index > 0; index--) {
      const other = Math.floor(random(state) * (index + 1));
      [state._gateLanes[index], state._gateLanes[other]] = [state._gateLanes[other], state._gateLanes[index]];
    }
    if (state._gateLanes[0] === state._lastGateLane) [state._gateLanes[0], state._gateLanes[1]] = [state._gateLanes[1], state._gateLanes[0]];
  }
  const correctLane = state._gateLanes.shift();
  state._lastGateLane = correctLane;
  const options = [first, second];
  for (let index = options.length - 1; index > 0; index--) {
    const other = Math.floor(random(state) * (index + 1));
    [options[index], options[other]] = [options[other], options[index]];
  }
  options.splice(correctLane, 0, prompt.meaning);
  if (!state._tunnelLengths.length) {
    state._tunnelLengths = [TUNNEL_LENGTH, 64, 256, 320, 384, 448];
    for (let i = state._tunnelLengths.length - 1; i > 0; i--) {
      const other = Math.floor(random(state) * (i + 1));
      [state._tunnelLengths[i], state._tunnelLengths[other]] = [state._tunnelLengths[other], state._tunnelLengths[i]];
    }
  }
  const length = state._tunnelLengths.pop();
  return { kind: 'gate', lane: 1, z: GATE_SPAWN_Z, length, mapId: state.mapId, originEntry:state.mapEntry,word: prompt.word,
    options, correctLane: options.indexOf(prompt.meaning), correctMeaning: prompt.meaning };
}
function hasGateWords(state) { return state._canGate; }
function prepareGateBarriers(state, gate) {
  if (gate.barriersCreated) return;
  // Reserve both wrong routes together; allocation never grows the pool.
  for (let i = state.entities.length - 1; state._pool.length < 2 && i >= 0; i--) {
    if (state.entities[i].kind === 'coin' && state.entities[i].z > 0) retire(state, i);
  }
  if (state._pool.length < 2) return;
  for (let lane = 0; lane < LANES; lane++) if (lane !== gate.correctLane) {
    allocate(state, { kind: 'obstacle', obstacleType: 'wall', lane, z: gate.z + GATE_BLOCKER_OFFSET,
      length: 0, gateBarrier: true, gateId: gate.id });
  }
  gate.barriersCreated = true;
}
function gateEntryLocked(state) {
  const gate = state.gate;
  if (!gate || gate.entryReleased || gate.z > GATE_COMMIT_Z) return false;
  if (gate.entryLane == null) { gate.entryLane = clamp(Math.round(state.x/2.24)+1,0,2); state.lane=gate.entryLane;state.vx=0; }
  return true;
}
function maybeGate(state) {
  if (state.elapsed < state._nextGateAt || state.gate || state.mapTunnel || !hasGateWords(state)) return;
  if(state.entities.some(e=>e.roofLeg!=null && e.z+e.length>GATE_SPAWN_Z-32))return;
  const data = createWordGate(state);
  const gate = data && allocate(state, data);
  if (!gate) return;
  // Schedule beyond the far clip and all queued traffic. The runner reaches
  // existing pickups normally; the approach needs no teardown of live rows.
  state.gate = gate;
  if (state._mapTime >= Math.max(MAP_INTERVAL_MIN, state._nextMapAt - MAP_MERGE_WINDOW_MS) && random(state) < .65) {
    gate.destination = nextMap(state);
    gate.length = Math.max(gate.length, MAP_TUNNEL_LENGTH);
  }
  prepareGateBarriers(state, gate);
  state._nextGateAt = state.elapsed + 30000 + random(state) * 18000;
}
function fillRoad(s){
  if(s.elapsed<s._nextRowAt)return;
  for(const lane of s._corridors)while(lane.length && lane[0].to<s.distance-18)lane.shift();
  while(s._nextRowDistance<=s.distance+SPAWN_Z){
    const world=s._nextRowDistance,z=world-s.distance,passage=s.gate||s.mapTunnel;
    const depth=passage?z-passage.z:-Infinity;
    // Keep all three approaches open for a question. Continue drafting the
    // tunnel beyond the doors, so the runner sees the road when the veil opens.
    if(s.gate && depth>=-31 && depth<29){
      s._nextRowDistance=s.distance+s.gate.z+30;
      s._escapeLane=s.gate.correctLane;
      continue;
    }
    if(s._pool.length<15)return;
    const indoor=passage && depth>=-20 && depth<passage.length+10;
    const beat=nextBeat(s,world,indoor);
    spawnRoadBeat(s,world,z,beat,indoor);
    let occupied=0;
    for(let i=s.entities.length-1;i>=0 && s.entities[i].row===s._row;i--){
      const e=s.entities[i];if(e.kind==='obstacle')occupied|=1<<e.lane;
    }
    s._emptyRuns??=[0,0,0];
    for(let l=0;l<3;l++)s._emptyRuns[l]=occupied&(1<<l)?0:s._emptyRuns[l]+1;
    s._nextRowDistance+=beat.gap;
  }
}
function fitsObstacle(s,lane,at,length,space,plannedAction=false){
  const world=s.distance+at;
  if(!plannedAction && intersects(s,lane,world-.8,world+length+.8))return false;
  return !s.entities.some(e=>e.lane===lane &&
    (e.kind==='obstacle'||e.kind==='magnet'||e.kind==='chest'||(e.kind==='coin'&&!e.requires&&!e.carrier)) &&
    e.z-(e.before||0)<at+length+space.after && e.z+(e.length||.6)+(e.after||0)>at-space.before);
}
function encounter(s,world,z,plan,indoor){
  const biome=mapAt(s,z),row=s._row+1,previous=s._escapeLane;
  const wide=!indoor && ['volcano','harbor','desert','forest'].includes(biome) && row>=(s._signatureDue[biome]||3) && ['hurdles','guide','channel'].includes(plan.beat);
  const stale=s._emptyRuns?.some(n=>n>=2);
  const pressure=world>55 && row>=(s._challengeDue||3) && !['pair','chase','scout','transfer','carrier'].includes(plan.beat) &&
    (stale || plan.phase!=='recovery'||row>=(s._challengeDue||3)+2);
  if(!wide&&!pressure)return false;
  const speed=Math.min(MAX_SPEED,BASE_SPEED+world/70),variant=s._challengeIndex||0;
  const route=wide?previous:previous===1?(plan.turn>0?2:0):1;
  const primary=wide?worlds[biome].action:variant%2?'duckwall':'low';
  const flanks=[['duckwall','train'],['train','wall'],['low','duckwall'],['train','train'],['wall','overhead'],['duckwall','low']];
  const pair=flanks[variant%flanks.length];
  const kinds=[0,1,2].map(l=>{
    if(wide||l===route)return primary;
    const flank=pair[Number(l===previous)];
    return indoor && flank==='train'?'duckwall':flank;
  });
  // Validate all three footprints together, including takeoff, landing and the
  // corridor used to change lanes. Never install part of a mandatory pattern.
  const cruise=4.8+plan.difficulty*7.4, coach=variant%flanks.length===3||variant%flanks.length===1;
  const bodyLength=coach?13.4:6.4;
  let at=z+2;
  for(;at<=z+17;at+=3){
    if(s.gate && z<s.gate.z && at+15>s.gate.z-31)return false;
    if(mapAt(s,at)!==biome)return false;
    // Give someone riding either moving roof time to land and line up for
    // the next mandatory action, including the deck's forward travel.
    if(s.entities.some(e=>e.obstacleType==='train' && e.variant!=='closed' && e.z<at &&
      e.z+e.length+Math.max(0,e.velocity||0)*at/speed > at-speed*.66))continue;
    if(kinds.some((k,l)=>!fitsObstacle(s,l,at,k==='train'?3+bodyLength:1,actionSpace(k,speed),true)))continue;
    if(s.entities.some(e=>e.kind==='obstacle' && [previous,route].includes(e.lane) &&
      e.z+(e.length||0)>at-speed*.68 && e.z<at))continue;
    break;
  }
  if(at>z+17)return false;
  const positions=kinds.map((k,l)=>k==='train'?at+(l===previous?3:0):at);
  for(let l=0;l<3;l++){
    const kind=kinds[l],space=actionSpace(kind,speed);
    allocate(s,{kind:'obstacle',obstacleType:kind,lane:l,z:positions[l],row,length:0,routeLane:route,
      requiredRow:true,wide,signature:wide?biome:null,before:space.before,after:space.after,pace:plan.phase,
      ...(kind==='train'?{variant:'closed',coach,velocity:-cruise,convoy:true}:{})});
  }
  s._nextRowDistance+=at-z;
  reserve(s,route,world+at-z-9,world+at-z+plan.gap+3);
  for(const f of [-1,0,1])allocate(s,{kind:'coin',lane:route,z:at+f*speed*.105,row,
    height:primary==='low'?(f?1.32:1.56):.22,requires:primary==='low'?'jump':'slide'});
  s._escapeLane=route;s._row=row;
  if(wide){s._signatureDue[biome]=row+8;s._challengeDue=row+2;}
  else{s._challengeIndex=variant+1;s._challengeDue=row+(world<210?3:2);}
  return true;
}
// An optional elevated route uses two lanes. The third stays open beyond the
// last bumper, including the distance needed to land and change lanes.
function roofRun(s,world,z,route,row,plan,speed){
  const feederLane=plan.mirror?2-route:1, receivingLane=plan.mirror?1:2-route, map=mapAt(s,z);
  const takeoff=vehicleKind.sand.ramp+2;
  const cruise=Math.min(3.4+plan.difficulty*2.6,12*speed/(z+takeoff));
  const approach=(z+takeoff)/speed;
  const offset=takeoff+cruise*approach+(speed+cruise)*.53-4;
  const roofs=[{lane:feederLane,offset:0,length:12,variant:'sand',velocity:0},
    {lane:receivingLane,offset,length:13.4,variant:'closed',velocity:-cruise,coach:map!=='forest' && row%2===1}];
  if(!roofs[1].coach)roofs[1].length=10;
  if((s._roofRuns||0)%3===1){
    roofs.push({lane:feederLane,offset:Math.max(offset+speed*.62,12+6+cruise*(approach+1)),length:13.4,variant:'closed',velocity:-cruise,coach:true});
  }
  const end=Math.max(...roofs.map(r=>r.offset+r.length));
  if(s._pool.length<roofs.length*4+4 || mapAt(s,z+end)!==map ||
    s.gate && z<s.gate.z && z+end>s.gate.z-31)return false;
  for(const r of roofs){
    // Reserve both the parked footprint and the pavement incoming traffic sweeps.
    const earliest=Math.max(0,r.offset+ r.velocity*(approach+1.55));
    if(!fitsObstacle(s,r.lane,z+earliest,r.offset+r.length-earliest,{before:speed*.42,after:3}))return false;
  }
  for(const [index,r] of roofs.entries()){
    const e=allocate(s,{kind:'obstacle',obstacleType:'train',lane:r.lane,z:z+r.offset,row,
      routeLane:route,pace:plan.phase,variant:r.variant,coach:!!r.coach,freight:index>0&&!r.coach,
      convoy:index>0,cruise:r.velocity,velocity:r.velocity,before:index===2?3.5:2,after:3,roofLeg:index});
    if(index===0 || (row+index)%3!==0){
      for(const f of [.42,.63,.82]){
        const rel=e.length*f;
        allocate(s,{kind:'coin',lane:e.lane,z:e.z+rel,height:(surfaceAt(e,rel)+.65)/1.65,row,velocity:e.velocity,carrier:e.id});
      }
    }
  }
  const clear=Math.max(plan.gap,end+speed*.34);
  reserve(s,route,world-9,world+clear+3);
  for(const d of [2,5,8])allocate(s,{kind:'coin',lane:route,z:z+d,row});
  s._nextRowDistance+=clear-plan.gap;s._roofRuns=(s._roofRuns||0)+1;
  return true;
}
function spawnRoadBeat(s,world,z,plan,indoor){
  if(encounter(s,world,z,plan,indoor))return;
  const previous=s._escapeLane, first=s._row===0;
  let route=previous;
  if(first)route=choose(s,[0,1,2]);
  else if(['bend','scout','transfer'].includes(plan.beat)){
    for(const candidate of [previous+plan.turn,previous-plan.turn]){
      if(candidate<0||candidate>2)continue;
      if(!s.entities.some(e=>e.kind==='obstacle' && e.lane===candidate &&
        e.z<z+7 && e.z+(e.length||1)>z-11)){route=candidate;break;}
    }
  }
  // When bending, leave both lanes clear for the entire crossing at speed 32.
  // The outgoing corridor continues up to the following beat's crossing.
  reserve(s,route,world-9,world+plan.gap+3);
  if(route!==previous && !first)reserve(s,previous,world-9,world+4);
  s._escapeLane=route;
  const lanes=[0,1,2].filter(l=>l!==route);
  if(plan.mirror)lanes.reverse();
  const row=++s._row, beat=plan.beat;
  const rooftopPair=beat==='carrier' && !indoor && route!==1 && random(s)<.60;
  const arrivalSpeed=Math.min(MAX_SPEED,BASE_SPEED+world/70);
  if(rooftopPair && roofRun(s,world,z,route,row,plan,arrivalSpeed))return;
  let kinds;
  if(beat==='pair'||beat==='chase')kinds=indoor?['duckwall','wall']:['oncoming',beat==='pair'?'oncoming':'freight'];
  else if(beat==='scout'||beat==='transfer'){
    const marker=indoor?'wall':beat==='scout'?'scout':'wall';
    kinds=lanes[0]===previous?[null,marker]:[marker,null];
  }
  else if(beat==='carrier')kinds=[indoor?'duckwall':'carrier',plan.companion];
  else if(beat==='hurdles')kinds=[plan.low,plan.low==='low'?'overhead':'low'];
  else if(beat==='channel')kinds=['wall','duckwall'];
  else if(beat==='guide')kinds=[plan.phase==='approach'?'wall':null,plan.low];
  else if(beat==='bend')kinds=lanes[0]===previous?[null,'wall']:['wall',null];
  else kinds=['wall',null];
  const pairSpeed=plan.cruise+random(s)*.75;
  const roofKind=beat==='carrier'?choose(s,['bus','car','sand']):null;
  const roofSpeed=2.8+plan.difficulty*2.5;
  for(let i=0;i<2;i++){
    let kind=kinds[i];const lane=lanes[i];
    if(!kind)continue;
    const biome=mapAt(s,z),signature=worlds[biome];
    const special=signature && !['volcano','harbor','forest'].includes(biome) && !indoor && row>=(s._signatureDue[biome]||2) &&
      (kind===signature.action || biome!=='classic' && ['low','overhead','duckwall'].includes(kind));
    if(special)kind=signature.action;
    const vehicle=['carrier','oncoming','freight','scout'].includes(kind);
    const offset=beat==='chase'?i*(3.1+plan.difficulty*3):kind==='oncoming'?i*1.8:0;
    let at=z+offset;
    const length=vehicle?15:1;
    let space=actionSpace(kind,arrivalSpeed);
    if(!fitsObstacle(s,lane,at,length,space)){
      if(vehicle)continue;
      // Stagger a static challenge within its beat before dropping it. Even
      // the simpler lane blocker must respect the preceding landing area.
      at+=Math.min(5,plan.gap*.24);
      if(!fitsObstacle(s,lane,at,length,space)){
        if(plan.phase==='recovery'||kind==='wall')continue;
        kind='overhead';space=actionSpace(kind,arrivalSpeed);
        if(!fitsObstacle(s,lane,at,length,space))continue;
      }
    }
    const data={kind:'obstacle',obstacleType:vehicle?'train':kind,length:0,lane,z:at,row,
      routeLane:route,pace:plan.phase,before:space.before,after:space.after,tunnelId:indoor?(s.gate||s.mapTunnel)?.id:null};
    if(kind==='carrier')Object.assign(data,{variant:roofKind,velocity:roofSpeed});
    if(vehicle && kind!=='carrier')Object.assign(data,{variant:'closed',convoy:true,coach:kind==='oncoming',freight:kind==='freight',velocity:-pairSpeed});
    const obstacle=allocate(s,data);
    if(!obstacle)continue;
    if(special && kind===signature.action){
      obstacle.signature=biome;s._signatureDue[biome]=row+5;
    }
    const ramp=vehicleKind[obstacle.variant]?.ramp;
    // Leave a grounded approach to every coin-bearing ramp. The same clearance
    // is used by moving traffic when it brakes for an earlier obstacle.
    if(ramp)obstacle.before=Math.max(obstacle.before,arrivalSpeed*.43);
    const approachFree=ramp && !s.entities.some(e=>e!==obstacle && e.kind==='obstacle' &&
      e.lane===lane && e.z<at && e.z+(e.length||1)+(e.after||0)>at-obstacle.before);
    if(approachFree && (first || random(s)<.83)){
      for(const f of [.16,.35,.54,.73,.91]){
        const rel=obstacle.length*f;
        allocate(s,{kind:'coin',lane,z:at+rel,height:(surfaceAt(obstacle,rel)+.65)/1.65,row,velocity:obstacle.velocity,carrier:obstacle.id});
      }
    }else if(['low','overhead','duckwall'].includes(kind) && random(s)<.43){
      for(const f of [-1,0,1])allocate(s,{kind:'coin',lane,z:at+f*arrivalSpeed*.105,height:kind==='low'?(f?1.32:1.56):.22,requires:kind==='low'?'jump':'slide',row});
    }
  }
  for(const offset of [1,3.35,5.7,8.05]){
    const at=z+offset;
    if(!s.entities.some(e=>e.kind==='obstacle' && e.lane===route && e.z-(e.before||1)<at && e.z+(e.length||1)+(e.after||1)>at))
      allocate(s,{kind:'coin',lane:route,z:at,row});
  }
}
function maybeMagnet(s){
  if(s.distance<s._nextMagnet || s.gate || s.mapTunnel || s._pool.length<10 || s._magnetRow===s._row)return;
  s._magnetRow=s._row;
  const z=SPAWN_Z-6;
  const lanes=[s._escapeLane,(s._escapeLane+1)%3,(s._escapeLane+2)%3];
  const lane=lanes.find(l=>approachAllowed(s,l,z) && !s.entities.some(e=>e.lane===l &&
    ['obstacle','chest'].includes(e.kind) && e.z<z+6 && e.z+(e.length||0)>z-8));
  if(lane==null)return;
  allocate(s,{kind:'magnet',lane,z});
  s._magnetSeed=(Math.imul(s._magnetSeed,1664525)+1013904223)>>>0;
  s._nextMagnet=s.distance+490+270*s._magnetSeed/4294967296;
}
function maybeChest(state) {
  if (!state.chestsEnabled || state.chestCount >= 2 || state.distance < state._nextChestDistance || state.gate || state.mapTunnel || state._pool.length < 8 || state._chestRow === state._row) return;
  state._chestRow = state._row;
  // A separate deterministic stream never consumes obstacle/question RNG.
  const hash = (Math.imul(state.chestSeed ^ state._row, 1664525) + 1013904223) >>> 0;
  const lane = hash % LANES, z = SPAWN_Z + 4;
  for (const item of state.entities) {
    if (item.lane !== lane || item.kind !== 'obstacle') continue;
    if (z >= item.z - 8 && z <= item.z + (item.length || 0) + 8) return;
  }
  const roll = (hash >>> 8) / 16777216;
  const chest = allocate(state, { kind: 'chest', chestKind: roll < .72 ? 'bronze' : roll < .97 ? 'silver' : 'gold', lane, z, height: 0, pickupIndex: state.chestCount });
  if (chest) { state.chestCount++; state._nextChestDistance = state.distance + 1300 + hash % 450; }
}
function damage(state, at, cause, obstacle) {
  if ((!obstacle?.gateBarrier && at < state.invulnerableUntil) || state.over) return false;
  state.hearts = Math.max(0, state.hearts - 1);
  state.invulnerableUntil = at + INVULNERABLE_MS;
  emit(state, { type: 'hit', cause, hearts: state.hearts });
  if (obstacle && state.hearts) {
    // Recoil the whole scene together, keeping row geometry and tunnel depth intact.
    const recoil = Math.max(0, 3 - obstacle.z);
    for (const item of state.entities) item.z += recoil;
    if (state.mapTunnel) state.mapTunnel.z += recoil;
    state.distance = Math.max(0, state.distance - recoil);
    state.roll=0;state.diving=false;state.vy=Math.min(0,state.vy);
    const plan = state.autoRecovery ? chooseRecovery(state, obstacle) : null;
    state.impact = { kind: 'hit', startedAt: state.elapsed, recoverAt: state.elapsed + RECOVERY_START_MS,
      freezeUntil: state.elapsed + IMPACT_FREEZE_MS, endAt: state.elapsed + 650, gateCrate:!!obstacle.gateBarrier, plan, applied: false };
    state._nextRowAt += IMPACT_FREEZE_MS; state._nextGateAt += IMPACT_FREEZE_MS;
    state.invulnerableUntil += IMPACT_FREEZE_MS;
  }
  if (!state.hearts) { state.over = true; state.running = false; emit(state, { type: 'over' }); }
  return true;
}
// Distinct side contacts share one grace window, including building edges.
function sideContact(state,direction){
  if(state.over || state.elapsed<state.invulnerableUntil)return;
  const repeat=state.elapsed<state.dizzyUntil;
  if(repeat)damage(state,state.elapsed,'side');
  state.dizzyUntil=repeat?0:state.elapsed+1450;
  state.starsUntil=state.elapsed+2600;
  state.impact={kind:'side',direction,startedAt:state.elapsed,freezeUntil:state.elapsed-1,endAt:state.elapsed+470,applied:true};
  emit(state,{type:'side-bump',repeat});
}
function cross(state, entity, at) {
  entity.resolved = true;
  // Exactly one contact across a continuous opening, including between lanes.
  if(entity.wide && entity.lane!==clamp(Math.round(state.x/2.24)+1,0,2))return;
  if(entity.signature){
    const clear=!touchingLane(state,entity,1.01)||clearsObstacle(entity.obstacleType,getPose(state));
    if(clear)entity.clearedAt=at;
  }
  if (entity.kind === 'gate') {
    prepareGateBarriers(state, entity);
    const correct = entity.entryLane === entity.correctLane;
    state.feedback = { correct, correctMeaning: entity.correctMeaning, chosenLane: state.lane, until: state.elapsed + 1200 };
    state._safeUntil = state.elapsed + 1200;
    emit(state, { type: 'gate', correct, word: entity.word, correctMeaning: entity.correctMeaning, chosenLane: state.lane });
  } else if(entity.kind==='magnet' && touchingLane(state,entity,.76) && state.y<1.95){
    entity.collected=true;state.magnetUntil=state.elapsed+6500;emit(state,{type:'magnet'});
  } else if (touchingLane(state,entity,.56) && entity.kind === 'chest') {
    const pose = getPose(state, at);
    if (pose.feet <= .5 && pose.top >= .18) {
      entity.collected = true;
      emit(state, { type: 'chest', id: entity.id, kind: entity.chestKind, pickupIndex: entity.pickupIndex, distance: Math.floor(state.distance) });
    }
  } else if (entity.kind==='coin' && (entity.pulling || touchingLane(state,entity,.60))) {
    const pose = getPose(state, at), height = entity.height ?? .44;
    const reachable = !entity.requires || entity.requires === 'jump' && pose.feet >= .37 || entity.requires === 'slide' && pose.top <= .6;
    if (entity.pulling || reachable && pose.feet <= height + .12 && pose.top >= height - .12) {
      entity.collected = true;entity.pickedAt=state.elapsed;entity.pickX=entity.pulling?state.x:(entity.lane-1)*2.24;entity.pickY=entity.pulling?state.y+.92:height*1.65;
      state.coins++; emit(state, { type: 'coin', id: entity.id, amount: 1, total: state.coins });
    }
  } else if (entity.kind === 'obstacle' && (entity.gateBarrier ? entity.lane===state.gate?.entryLane : entity.wide||touchingLane(state,entity,1.01))) {
    const pose = getPose(state, at);
    if (entity.gateBarrier) {
      if (state.gate?.id === entity.gateId) state.gate.entryReleased = true;
      damage(state, at, 'wall', entity);
    } else if(entity.id===state.sideBlock && entity.lastBumpIntent===state.moveIntent){
      return;
    } else if (entity.obstacleType==='train' ? entity.variant==='closed' && !canBoardFromRoof(state,entity,.01) || state.y+.09<surfaceAt(entity,.01) : !clearsObstacle(entity.obstacleType, pose)) {
      const offset=state.x-(entity.lane-1)*2.24;
      const side=Math.sign(state.lane-entity.lane), moveAge=state.elapsed-state.lastMoveAt;
      const leaving=side!==0 && Math.sign(state.vx)===side && offset*side>=0 &&
        moveAge<210 && (Math.abs(offset)>.32 || moveAge<70 && Math.abs(state.vx)>2) && lanePathOpen(state,state.lane) &&
        !state.entities.some(e=>e.kind==='obstacle' && e.lane===state.lane && e.z>0 && e.z<state.speed*.23);
      if(leaving && !entity.wide){
        const correction=.42-entity.z;
        for(const e of state.entities)e.z+=correction;
        if(state.mapTunnel)state.mapTunnel.z+=correction;
        state.distance=Math.max(0,state.distance-correction);
        state.noseDodge=entity;state.noseDodgeUntil=state.elapsed+165;sideContact(state,-side);
      }else if(!entity.wide && Math.abs(offset)>.73 && Math.abs(state.vx)>1){
        const side=Math.sign(offset);
        state.x=(entity.lane-1)*2.24+side*(bodyClearance(entity)+.002);state.vx=0;state.lane=clamp(entity.lane+side,0,2);
        state.sideBlock=entity.id;entity.lastBumpIntent=state.moveIntent;sideContact(state,-side);
      }else damage(state,at,entity.obstacleType,entity);
    }
  }
}
function update(state, dtMs) {
  state.events.length = 0;
  const dt = clamp(Number(dtMs) || 0, 0, 50);
  if (!usable(state) || !dt) return state;
  const before = state.elapsed;
  state.elapsed += dt;
  if (state.feedback && state.elapsed >= state.feedback.until) state.feedback = null;
  for(const direction of state.edgeBumps)sideContact(state,direction);
  state.edgeBumps.length=0;
  if(state.over)return state;
  const impact = state.impact;
  if (impact) {
    if (!impact.applied && state.elapsed >= impact.recoverAt) {
      impact.applied = true;
      if (impact.plan && state.autoRecovery) {
        if(impact.gateCrate)input(state,impact.plan.lane);
        else{state.lane=impact.plan.lane;state.vx=0;state.x=(state.lane-1)*2.24;}
        input(state,impact.plan.action==='slide'?'down':impact.plan.action);
        emit(state, { type: 'recovery', action: state.action, lane: state.lane });
      }
    }
    if (state.elapsed <= impact.freezeUntil) return state;
    if (state.elapsed >= impact.endAt) state.impact = null;
  }
  if (state._outdoorSinceTunnel >= TUNNEL_GAP_MS) {
    maybeGate(state);
    maybeMapTunnel(state);
  }
  const desired = Math.min(MAX_SPEED, BASE_SPEED + state.distance / 70);
  const recovery=impact?.kind==='side'?clamp((state.elapsed-impact.startedAt)/470,0,1):1;
  const activeGate=state.gate && !state.gate.resolved?state.gate:null;
  if(activeGate && activeGate.z<65 && !activeGate.announced){
    activeGate.announced=true;emit(state,{type:'gate-approach',id:activeGate.id,word:activeGate.word});
  }
  const readingSpeed=activeGate?12+(desired-12)*clamp((activeGate.z-47)/20,0,1):desired;
  state.speed=readingSpeed*(.70+.30*recovery);
  const movingDt = impact ? Math.min(dt, Math.max(0, state.elapsed - impact.freezeUntil)) : dt;
  advanceTraffic(state,movingDt/1000);
  const carry=state.grounded?(state.support?.velocity||0):state.airCarry;
  let travelled = (state.speed+carry) * movingDt / 1000;
  if(state.noseDodge){
    const edge=state.noseDodge;
    if(!touchingLane(state,edge,bodyClearance(edge)+.02))state.noseDodge=null;
    else if(state.elapsed>=state.noseDodgeUntil){state.noseDodge=null;damage(state,state.elapsed,edge.obstacleType,edge);return state;}
    else travelled=Math.min(travelled,Math.max(0,edge.z-.40)+(edge.velocity||0)*movingDt/1000);
  }
  state.distance += travelled;
  if (state.mapTunnel) state.mapTunnel.z -= travelled;
  for (const entity of state.entities) entity.z -= travelled-(entity.velocity||0)*movingDt/1000;
  advanceBody(state,movingDt/1000,sideContact);
  const passage = state.gate;
  if (passage && !passage.entryReleased) {
    gateEntryLocked(state);
    if (passage.resolved && passage.z < -GATE_BLOCKER_OFFSET - 3.2) passage.entryReleased = true;
  }
  for (const entity of state.entities) {
    const relativeStep=travelled-(entity.velocity||0)*movingDt/1000;
    // A landing or a graze may slow the runner. Keep a triggered obstacle open.
    if(entity.signature)entity.cueSeconds=Math.min(entity.cueSeconds??Infinity,entity.z/Math.max(1,state.speed+carry));
    if(entity.obstacleType==='train' && !entity.warnedAt && Math.abs(entity.velocity)>.65 && entity.z>2 &&
       Math.abs(state.x-(entity.lane-1)*2.24)<3.15 && entity.z<Math.min(35,(state.speed+carry-entity.velocity)*1.12) &&
       (!activeGate || entity.z<activeGate.z)){
      entity.warnedAt=state.elapsed;
      if(state.elapsed>=(state._nextHornAt||0)){
        emit(state,{type:'vehicle-warning',side:clamp(entity.lane-1-state.x/2.24,-1,1),coach:entity.coach||entity.variant==='bus'});
        state._nextHornAt=state.elapsed+1750;
      }
    }
    if(entity.kind==='coin' && !entity.resolved && entity.z>=0 && entity.z<7 &&
      state.elapsed<state.magnetUntil && (!activeGate || entity.z<activeGate.z))entity.pulling=true;
    const oldZ = entity.z + relativeStep;
    if (!entity.resolved && oldZ > 0 && entity.z <= 0) cross(state, entity, before + dt * oldZ / relativeStep);
    if (state.over || state.noseDodge===entity || state.impact && state.elapsed <= state.impact.freezeUntil) break;
  }
  const tunnel = state.gate || state.mapTunnel;
  if (tunnel) {
    const exit = tunnel.z + tunnel.length;
    if (tunnel.destination) {
      if (!tunnel.changed && exit <= MAP_TUNNEL_LENGTH + MAP_SWITCH_DEPTH) {
        tunnel.changed = true;
        state.mapId = tunnel.destination;
        state.mapEntry=state.distance+exit-56;
      }
      if (!tunnel.arrived && exit <= 14) {
        tunnel.arrived = true;
        emit(state, { type: 'map-arrival', mapId: state.mapId });
      }
    }
    if (exit < (tunnel.kind === 'gate' ? NEAR - 1 : NEAR)) {
      if (tunnel.kind === 'passage') state.mapTunnel = null;
      state._outdoorSinceTunnel = 0;
      if (tunnel.destination) { state._mapTime = 0; state._nextMapAt = mapInterval(state); }
    }
  } else {
    state._outdoorSinceTunnel += movingDt;
    if (state._mapChoices.length > 1) state._mapTime += movingDt;
  }
  for (let index = state.entities.length - 1; index >= 0; index--) {
    const entity = state.entities[index], span = (entity.length || 0) + (entity.obstacleType === 'train' ? VEHICLE_EXIT : 0);
    if (entity.z + span < NEAR - 1) retire(state, index);
  }

  if (!state.over) fillRoad(state);
  if (!state.over) maybeChest(state);
  if (!state.over) maybeMagnet(state);
  return state;
}

export function newRound(words,options={}) {
  const state=createState(words,options);
  initializeBody(state,options.tuning);
  const initial=worldIds.includes(options.mapId)?options.mapId:'classic';
  configureMaps(state,initial,options.rotateMaps?(options.ownedMaps||worldIds):[]);
  state.mapEntry=0;state._signatureDue={};
  configureChests(state,true,Math.floor(state._random()*4294967296));
  state._magnetSeed=state.chestSeed^0xbc63fa2d;
  state._nextMagnet=190+190*(state._magnetSeed>>>0)/4294967296;
  // The opening and the rest of the street use the same distance cursor.
  state.vehicleCount=0;state.nextRoadVehicle=random(state)<.5?'car':'bus';
  const first=17+random(state)*4;
  for(let z=5;z<first-4;z+=3)allocate(state,{kind:'coin',lane:1,z,row:0});
  state._nextRowDistance=first;state._nextRowAt=0;
  fillRoad(state);
  return state;
}
export {update,move,perform,getPose,createWordGate,normalizeWords,configureChests,gateEntryLocked};
