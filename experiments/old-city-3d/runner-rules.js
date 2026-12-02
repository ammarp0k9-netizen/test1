/* City 3D adaptation of js/runner-engine.js at 5514506. The prompt deck, gate locks, formation bag, map scheduler, hearts and chest stream retain the Gate Runner rules. */
import { input, advanceBody, advanceTraffic, surfaceAt, poseAt, touchingLane, approachAllowed, decorate, initializeBody, bodyClearance } from './motion.js';
const LANES = 3, MAX_HEARTS = 3, MAX_ENTITIES = 128, MAX_EVENTS = 16;
const FAR = 112, SPAWN_Z = 96, GATE_SPAWN_Z = 183, BASE_SPEED = 14, MAX_SPEED = 32;
const NEAR = -15, VEHICLE_EXIT = 0;
const TUNNEL_LENGTH = 42, LONG_TUNNEL_MIN = 240, MIN_ROW_MS = 780;
const IMPACT_FREEZE_MS = 260, RECOVERY_START_MS = 140;
const GATE_BLOCKER_OFFSET = 6, GATE_COMMIT_Z = .22;
const MAP_INTERVAL_MIN = 34000, MAP_INTERVAL_MAX = 48000, MAP_TUNNEL_LENGTH = 92, MAP_SWITCH_DEPTH = -36;
const TUNNEL_GAP_MS = 8500, MAP_MERGE_WINDOW_MS = 8000;
const MAX_VEHICLE_LENGTH = 20;
// Templates describe relationships, then lanes are shuffled. A truck can
// accompany any normal hazard, not just another truck.
const FORMATIONS = [
  ['train', 'wall', null], ['train', 'low', null], ['train', 'overhead', null],
  ['train', 'wall', 'wall'], ['train', 'low', 'wall'], ['train', 'overhead', 'wall'],
  ['train', 'low', 'overhead'], ['train', 'train', null], ['train', 'train', 'low'],
  ['train', 'train', 'overhead'], ['train', 'train', 'wall'], ['train', 'train', 'train'],
  ['train', 'duckwall', null], ['train', 'duckwall', 'low'], ['train', 'train', 'duckwall'],
  ['duckwall', 'wall', 'low'], ['duckwall', 'overhead', 'train'],
];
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
    autoRecovery: options.autoRecovery !== false, impact: null, dizzyUntil: 0, edgeBumps: [], _nextTrafficRow: 1,
    entities: [], gate: null, feedback: null, events: [], magnetUntil:0, _nextMagnet:Infinity,
    _random: rng, _gateLanes: [], _lastGateLane: -1, _queuedAction: null, _formationBag: [], _tunnelLengths: [],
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
  state.mapTunnel = { kind: 'passage', z: SPAWN_Z, length: MAP_TUNNEL_LENGTH, mapId: state.mapId, destination: nextMap(state) };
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
  const passage = state.gate || state.mapTunnel;
  const mapId = passage?.destination && data.z >= passage.z + passage.length ? passage.destination : state.mapId;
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
  return { kind: 'gate', lane: 1, z: GATE_SPAWN_Z, length, mapId: state.mapId, word: prompt.word,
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
  const firstRow=gate.z+(gate.length<80?gate.length+9:44);
  state._escapeLane=gate.correctLane;
  spawnRow(state,firstRow);
  spawnRow(state,firstRow+29);
  state._nextGateAt = state.elapsed + 30000 + random(state) * 18000;
}
function spawnRow(state, seededZ = null) {
  const seeded = Number.isFinite(seededZ);
  if (!seeded && (state.elapsed < state._nextRowAt || state.elapsed < state._safeUntil)) return;
  const reading = state.gate && !state.gate.resolved && state.gate.z<SPAWN_Z+53 && !seeded;
  if(reading)return;
  // Do not queue hidden hazards behind the reading veil: returning to full
  // speed would compress their spacing and reveal them too close together.
  const spawnZ = seeded ? seededZ : SPAWN_Z;
  const passage = state.gate || state.mapTunnel;
  // A vehicle spawned before the entrance must clear the tunnel with its
  // complete ramp and roof. Reserve that space while the approach moves in.
  const intersectsTravel = passage?.kind === 'passage' && spawnZ + MAX_VEHICLE_LENGTH + VEHICLE_EXIT >= passage.z && spawnZ <= passage.z + passage.length;
  const insideTunnel = passage && spawnZ >= passage.z && spawnZ <= passage.z + passage.length;
  const tunnelSafe = !insideTunnel || spawnZ-passage.z>=28 && passage.z+passage.length-spawnZ>=12;
  const draining = !tunnelSafe;
  const escapeOptions = [0, 1, 2].filter(lane => Math.abs(lane - state._escapeLane) <= 1 && (lane === state._escapeLane || !state.entities.some(item => item.kind === 'obstacle' && item.lane === lane && sideOccupied(item, item.z - spawnZ))));
  const reachable=escapeOptions.filter(lane=>approachAllowed(state,lane,spawnZ));
  if(!reachable.length){if(!seeded)state._nextRowAt=state.elapsed+100;return;}
  const pairedRoute=seeded?null:state._pairedRoute;
  const escape=pairedRoute!=null && reachable.includes(pairedRoute)?pairedRoute:choose(state,reachable);
  const blocked = [0, 1, 2].filter(lane => lane !== escape);
  if (random(state) > .5) blocked.reverse();
  const difficulty = clamp((state.distance - 180) / 1600, 0, 1);
  const fullRow = state.distance > 240 && random(state) < .14 + difficulty * .24;
  const obstacleCount = fullRow ? 3 : random(state)<.84+difficulty*.11 ? 2 : 1;
  if (fullRow) blocked.push(escape);
  if (state._pool.length < 22) return;
  const row = ++state._row;
  let layout = [null, null, null], route = escape;
  const occupiedByTruck = lane => !approachAllowed(state,lane,spawnZ);
  const trafficDue = !draining && !insideTunnel && !intersectsTravel && row>=state._nextTrafficRow;
  if (trafficDue) {
    if (!state._formationBag.length) {
      state._formationBag = FORMATIONS.map((_, index) => index).filter(index => state.distance > 500 || index < 8);
      for (let i = state._formationBag.length - 1; i > 0; i--) {
        const other = Math.floor(random(state) * (i + 1));
        [state._formationBag[i], state._formationBag[other]] = [state._formationBag[other], state._formationBag[i]];
      }
    }
    layout = FORMATIONS[state._formationBag.pop()].slice();
    for (let i = 2; i > 0; i--) {
      const other = Math.floor(random(state) * (i + 1));
      [layout[i], layout[other]] = [layout[other], layout[i]];
    }
    if (layout[route] === 'wall') {
      const passable = layout.findIndex(type => type !== 'wall');
      [layout[route], layout[passable]] = [layout[passable], layout[route]];
    }
  } else if (!draining) {
    for (let index = 0; index < obstacleCount; index++) {
      const lane = blocked[index];
      layout[lane] = lane === escape ? choose(state, ['low', 'overhead', 'duckwall']) : choose(state, ['low', 'overhead', 'wall', 'duckwall']);
    }
  }
  if(pairedRoute!=null)layout[route]=null;
  for (let lane = 0; lane < LANES; lane++) {
    const type = layout[lane];
    if (!type || occupiedByTruck(lane)) continue;
    const z = spawnZ;
    const end=z+(type==='train'?15:.55);
    if(state.entities.some(e=>(e.kind==='obstacle'||e.kind==='magnet'||e.kind==='chest') && e.lane===lane && e.z<end+1.4 && e.z+(e.length||.55)>z-1.4))continue;
    const obstacle=allocate(state, { kind: 'obstacle', obstacleType: type, length: type === 'train' ? MAX_VEHICLE_LENGTH : 0, lane, z, row, safeRoute: lane === route, routeLane: route, tunnelId: insideTunnel ? passage.id : null });
    if(type==='train' && obstacle)state._nextTrafficRow=row+2+Math.floor(random(state)*2);
    if (type==='train' && obstacle && obstacle.variant!=='closed' && (obstacle.safeRoute || random(state)<.78)) for(const offset of [.16,.35,.54,.73,.91]){
      const rel=obstacle.length*offset;
      allocate(state,{kind:'coin',lane,z:z+rel,height:(surfaceAt(obstacle,rel)+.65)/1.65,row,velocity:obstacle.velocity,carrier:obstacle.id});
    }
    if (['low', 'overhead', 'duckwall'].includes(type) && random(state) < .65) {
      for (const offset of [-1.8,0,2]) allocate(state, { kind: 'coin', lane, z: spawnZ + offset,
        height: type === 'low' ? 1.5 : .22, requires: type === 'low' ? 'jump' : 'slide', row });
    }
  }
  if ((!layout[route] || draining) && !occupiedByTruck(route)) {
    for(const offset of [1,3.35,5.7,8.05])allocate(state,{kind:'coin',lane:escape,z:spawnZ+offset,row});
  }
  if (!draining) state._escapeLane = escape;
  if (!seeded) {
    // Keep ordinary rows readable at top speed; occasional paired rows have
    // a shorter physical gap and retain the same escape lane.
    const paired=difficulty>.35 && row%7===0 && !layout[route];
    state._nextRowAt=state.elapsed+(paired?Math.max(520,8500/state.speed):Math.max(MIN_ROW_MS,960-difficulty*160))+random(state)*90;
    state._pairedRoute=paired?route:null;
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
      freezeUntil: state.elapsed + IMPACT_FREEZE_MS, endAt: state.elapsed + 650, plan, applied: false };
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
  } else if (entity.kind === 'obstacle' && (entity.gateBarrier ? entity.lane===state.gate?.entryLane : touchingLane(state,entity,1.01))) {
    const pose = getPose(state, at);
    if (entity.gateBarrier) {
      if (state.gate?.id === entity.gateId) state.gate.entryReleased = true;
      damage(state, at, 'wall', entity);
    } else if(entity.id===state.sideBlock && entity.lastBumpIntent===state.moveIntent){
      return;
    } else if (entity.obstacleType==='train' ? entity.variant==='closed' || state.y+.09<surfaceAt(entity,.01) : !clearsObstacle(entity.obstacleType, pose)) {
      const offset=state.x-(entity.lane-1)*2.24;
      const side=Math.sign(state.lane-entity.lane), moveAge=state.elapsed-state.lastMoveAt;
      const leaving=side!==0 && Math.sign(state.vx)===side && offset*side>=0 &&
        moveAge<210 && (Math.abs(offset)>.32 || moveAge<70 && Math.abs(state.vx)>2) && lanePathOpen(state,state.lane) &&
        !state.entities.some(e=>e.kind==='obstacle' && e.lane===state.lane && e.z>0 && e.z<state.speed*.23);
      if(leaving){
        const correction=.42-entity.z;
        for(const e of state.entities)e.z+=correction;
        if(state.mapTunnel)state.mapTunnel.z+=correction;
        state.distance=Math.max(0,state.distance-correction);
        state.noseDodge=entity;state.noseDodgeUntil=state.elapsed+165;sideContact(state,-side);
      }else if(Math.abs(offset)>.73 && Math.abs(state.vx)>1){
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
        state.lane = impact.plan.lane;
        state.vx=0;state.x=(state.lane-1)*2.24;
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
  const carry=state.support?.velocity || 0;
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

  if (!state.over) spawnRow(state);
  if (!state.over) maybeChest(state);
  if (!state.over) maybeMagnet(state);
  return state;
}

export function newRound(words,options={}) {
  const state=createState(words,options);
  initializeBody(state,options.tuning);
  configureMaps(state,'market',['market','viaduct']);
  configureChests(state,true,Math.floor(state._random()*4294967296));
  state._magnetSeed=state.chestSeed^0xbc63fa2d;
  state._nextMagnet=190+190*(state._magnetSeed>>>0)/4294967296;
  // Seed the visible street with the same shuffled formations as the ongoing run.
  state.vehicleCount=0;state.nextRoadVehicle=random(state)<.5?'car':'bus';
  const first=17+random(state)*4;
  for(let z=5;z<first-4;z+=3)allocate(state,{kind:'coin',lane:1,z,row:0});
  for(let z=first;z<86;z+=15+random(state)*4)spawnRow(state,z);
  state._nextRowAt=200;
  return state;
}
export {update,move,perform,getPose,createWordGate,normalizeWords,configureChests,gateEntryLocked};
