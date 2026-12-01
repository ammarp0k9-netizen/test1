/* LootLingua Runner: visual projection only. No DOM reads, rewards or physics. */
(function(root) {
  'use strict';
  const FAR = 112;
  const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
  const smooth = value => {
    const t = clamp(value, 0, 1);
    return t * t * (3 - 2 * t);
  };
  const laneColors = ['#53e5d2', '#f6c56a', '#82a8ff'];
  const palette = Object.freeze({ sky: '#071722', dark: '#061019', stone: '#24414b', edge: '#4d7272', gold: '#efc578', teal: '#5be6d1' });
  const profiles = {
    classic:  { roof: [0,.55,.75,.55,0], facade: [.8,1.6,1.8,1.55,.85] },
    volcano:  { roof: [0,.42,.68,.35,0], facade: [.75,1.35,2.25,1.62,.88] },
    forest:   { roof: [0,.46,.74,.46,0], facade: [.62,1.52,1.94,1.52,.62] },
    summit:   { roof: [0,.56,.78,.62,0], facade: [.68,1.72,2.38,1.48,.75] },
    desert:   { roof: [0,.36,.36,.36,0], facade: [.65,1.24,1.24,1.24,.65] },
    harbor:   { roof: [0,.2,.2,.2,0], facade: [1.15,1.48,1.48,1.48,1.15] },
    neon:     { roof: [0,.3,.3,.3,0], facade: [.72,1.32,1.32,1.32,.72] },
  };
  const profile = style => profiles[style?.scene] || profiles.classic;

  function createRenderer(canvas, options = {}) {
    const { NEAR, VEHICLE_HEIGHT, VEHICLE_RAMP, VEHICLE_EXIT } = root.LootLinguaRunnerEngine.constants;
    const context = canvas?.getContext?.('2d', { alpha: false });
    if (!context) throw new Error('Runner needs a 2D canvas.');
    const document = canvas.ownerDocument || root.document;
    const background = document.createElement('canvas');
    const back = background.getContext('2d', { alpha: false });
    const reducedMotion = root.matchMedia?.('(prefers-reduced-motion: reduce)');
    let width = 1, height = 1, dpr = 1, laneWidth = 1, horizon = 1, ground = 1, actorHeight = 1;
    let resolution = 1;
    let destroyed = false, visualLane = 1, lastElapsed = null, activeTime = 0, horizonFog, travelFog, travelFogStyle, interiorFog, interiorFogStyle;
    const getMap = id => root.LootLinguaRunnerMaps?.get(id);
    let map = getMap('classic'), distance = 0, mapOrigin = 0, lastTunnelExit = -Infinity, curve = 0, climb = 0;
    let cameraLane = 0, cameraY = 0, cameraRoll = 0, laneLean = 0, lastJump = false, landingAt = -Infinity, sceneryStyle, wallStyle;
    const dust = Array.from({ length: 6 }, (_, i) => ({ side: i % 2 ? 1 : -1, spread: .035 + i * .018, age: 1, lane: 1, floor: 0 }));
    const chestStyles = {
      bronze:{face:'#b97744',shade:'#75462b',edge:'#d29b6d',metal:'#e6c69a'},
      silver:{face:'#9eb7c9',shade:'#596f84',edge:'#c4d9e5',metal:'#e7eef0'},
      gold:{face:'#e9bf62',shade:'#98722e',edge:'#ffda8c',metal:'#fff0bd'},
    };
    let pickupAt = -Infinity, pickupLane = 1, lastPickup = 0, wasSliding = false, crouchReleaseAt = -Infinity;
    const vehicleModels = new Map(); let modelsBuilt = 0;
    const ordered = [], vehicles = [], clipBuffer = [], clipIntersections = [];
    let scenerySprite = null, coinFace = null;
    const wallGeometry = [], blockVertices = Array.from({ length: 8 }, () => [0, 0, 0]);
    const rockX = [-.36, -.34, -.22, .18, .36, .36], rockY = [0, .55, 1, .96, .55, 0];
    const rock = Array.from({ length: 12 }, () => [0, 0, 0]);
    const rockFront = rock.slice(0, 6), rockTop = [rock[2], rock[3], rock[9], rock[8]];
    const rockLeft = [rock[0],rock[1],rock[2],rock[8],rock[7],rock[6]], rockRight = [rock[3],rock[4],rock[5],rock[11],rock[10],rock[9]];
    const blockFront = [blockVertices[0], blockVertices[1], blockVertices[2], blockVertices[3]];
    const blockTop = [blockVertices[3], blockVertices[2], blockVertices[6], blockVertices[7]];
    const blockLeft = [blockVertices[0], blockVertices[3], blockVertices[7], blockVertices[4]];
    const blockRight = [blockVertices[1], blockVertices[5], blockVertices[6], blockVertices[2]];
    const metrics = { drawn: 0, culled: 0, dpr: 1 };
    function paintDepth(entity) {
      if (entity.kind === 'coin' && (entity.height ?? .44) >= VEHICLE_HEIGHT) {
        for (const truck of vehicles) if (truck.lane === entity.lane && entity.z >= truck.z + VEHICLE_RAMP && entity.z <= truck.z + truck.length) return truck.z - .001;
      }
      return entity.z;
    }
    const byDepth = (a, b) => paintDepth(b) - paintDepth(a) || b.z - a.z || (a.id || 0) - (b.id || 0);

    function rounded(ctx, x, y, w, h, radius) {
      const r = Math.min(radius, w / 2, h / 2);
      ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r); ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
    }
    function quad(ctx, ax, ay, bx, by, cx, cy, dx, dy, color) {
      ctx.fillStyle = color; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by);
      ctx.lineTo(cx, cy); ctx.lineTo(dx, dy); ctx.closePath(); ctx.fill();
    }
    function line(ctx, ax, ay, bx, by, color, size = 1) {
      ctx.strokeStyle = color; ctx.lineWidth = size; ctx.beginPath(); ctx.moveTo(ax, ay); ctx.lineTo(bx, by); ctx.stroke();
    }
    function clipWorld(vertices, closed) {
      const result = clipBuffer;
      result.length = 0;
      let intersection = 0;
      for (let i = 0; i < vertices.length; i++) {
        const a = vertices[i], b = vertices[(i + 1) % vertices.length];
        if (a[1] >= NEAR) result.push(a);
        if ((!closed && i === vertices.length - 1) || (a[1] >= NEAR) === (b[1] >= NEAR)) continue;
        const t = (NEAR - a[1]) / (b[1] - a[1]);
        const point = clipIntersections[intersection] || (clipIntersections[intersection] = [0, NEAR, 0]);
        intersection++; point[0] = a[0] + (b[0] - a[0]) * t; point[2] = a[2] + (b[2] - a[2]) * t; result.push(point);
      }
      return result;
    }
    function mesh(vertices, color, stroke = 0) {
      const clipped = clipWorld(vertices, !stroke);
      if (clipped.length < (stroke ? 2 : 3)) return;
      context.beginPath();
      for (let i = 0; i < clipped.length; i++) {
        const v = clipped[i], depth = Number(v[1]) || 0, scale = 20 / Math.max(2, 20 + depth);
        const sweep = curve || climb ? Math.max(0, 1 - scale) : 0;
        const bend = sweep * sweep;
        const x = width / 2 + (v[0] - 1 - cameraLane) * laneWidth * scale + curve * bend * laneWidth * 3;
        const y = horizon + (ground - horizon) * scale - climb * bend * height * .55 - actorHeight * v[2] * scale + cameraY;
        if (i) context.lineTo(x, y); else context.moveTo(x, y);
      }
      if (stroke) { context.strokeStyle = color; context.lineWidth = stroke; context.stroke(); }
      else { context.closePath(); context.fillStyle = color; context.fill(); }
    }
    function project(lane, z) {
      const depth = Number(z) || 0, scale = 20 / Math.max(2, 20 + depth);
      // A bounded perspective term keeps the road monotonic even downhill.
      // The former linear grade flattened the far downhill road;
      // clamping depth at 78 also introduced a sharp kink in every bend.
      const sweep = curve || climb ? Math.max(0, 1 - scale) : 0;
      const bend = curve * sweep * sweep * laneWidth * 3;
      const grade = climb * sweep * sweep * height * .55;
      const y = horizon + (ground - horizon) * scale - grade + cameraY;
      return { x: width / 2 + ((Number(lane) || 0) - 1 - cameraLane) * laneWidth * scale + bend,
        y, scale, laneWidth: laneWidth * scale, visible: depth >= NEAR && depth <= FAR,
        gateTop: y - actorHeight * 1.48 * scale, labelY: y - actorHeight * 1.16 * scale };
    }
    function polygon(ctx, points, fill) {
      ctx.fillStyle = fill; ctx.beginPath(); ctx.moveTo(points[0], points[1]);
      for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i], points[i + 1]);
      ctx.closePath(); ctx.fill();
    }
    function landscape() {
      const sky = back.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, map.sky); sky.addColorStop(.42, map.horizon); sky.addColorStop(1, map.ground);
      back.fillStyle = sky; back.fillRect(0, 0, width, height);
      const y = horizon, unit = height * .14, scene = map.scene;
      const lightX = width * (scene === 'volcano' ? .36 : .74);
      back.fillStyle = map.light; back.beginPath(); back.arc(lightX, y * .42, Math.max(3, unit * .28), 0, Math.PI * 2); back.fill();
      for (let i = 0; i < 15; i++) {
        const x = i * width / 13 - width * .07, w = width * (.075 + i % 4 * .009), h = unit * (.45 + (i * 7 % 11) * .11);
        if (scene === 'forest') {
          for (let branch = 0; branch < 3; branch++) {
            const top = y - h + branch * h * .22;
            polygon(back, [x, top, x - w * .4 - branch * w * .08, top + h * .59, x + w * .4 + branch * w * .08, top + h * .59], i % 2 ? '#32574b' : '#416454');
          }
        } else if (scene === 'summit' || scene === 'volcano' || scene === 'desert') {
          const peak = y - h * (i === 6 && scene === 'volcano' ? 1.75 : 1);
          polygon(back, [x - w, y + unit * .4, x - w * .16, peak, x + w * .16, peak + unit * .055, x + w, y + unit * .4], i % 2 ? map.shade : map.face);
          if (scene === 'summit') polygon(back, [x - w * .4, peak + h * .4, x - w * .16, peak, x + w * .16, peak + unit * .055, x + w * .42, peak + h * .39, x, peak + h * .27], '#c9e3e9');
          if (i === 6 && scene === 'volcano') polygon(back, [x - w * .14, peak, x + w * .12, peak, x + w * .55, y + unit * .18, x + w * .19, y - unit * .1], '#e06d42');
        } else if (scene === 'harbor') {
          back.fillStyle = map.shade; back.fillRect(x - w / 2, y - h * .18, w, h * .42);
          if (i % 3 === 0) { line(back, x, y, x, y - h, map.face, 3); line(back, x - w * .25, y - h, x + w, y - h, map.face, 3); line(back, x + w * .68, y - h, x + w * .68, y - h * .48, map.light); }
        } else {
          back.fillStyle = i % 2 ? map.shade : map.dark; back.fillRect(x - w / 2, y - h, w * .76, h + unit * .3);
          for (let row = 0; row < 4; row++) { back.fillStyle = row % 2 ? map.edge : map.light; back.fillRect(x - w * .26, y - h * (.82 - row * .17), w * .11, Math.max(1, h * .035)); }
        }
      }
      back.fillStyle = map.ground; back.fillRect(0, y + unit * .2, width, height);
    }
    function cacheBackground() {
      back.setTransform(dpr, 0, 0, dpr, 0, 0);
      if (map && map.scene !== 'classic') { landscape(); return; }
      const sky = back.createLinearGradient(0, 0, 0, height);
      sky.addColorStop(0, '#06121f'); sky.addColorStop(.38, '#12373e'); sky.addColorStop(1, '#0a1c25');
      back.fillStyle = sky; back.fillRect(0, 0, width, height);
      const glow = back.createRadialGradient(width * .5, horizon * .86, 1, width * .5, horizon, width * .62);
      glow.addColorStop(0, 'rgba(94,230,199,.19)'); glow.addColorStop(.55, 'rgba(43,103,112,.07)'); glow.addColorStop(1, 'rgba(8,23,35,0)');
      back.fillStyle = glow; back.fillRect(0, 0, width, height);
      for (let index = 0; index < 24; index++) {
        const x = (index * 137.51 % 100) / 100 * width, y = (index * 31.73 % 100) / 100 * horizon * .74;
        back.fillStyle = index % 4 ? 'rgba(187,222,218,.28)' : 'rgba(246,197,106,.55)';
        back.fillRect(x, y, index % 4 ? 1 : 2, index % 4 ? 1 : 2);
      }
      // A distant original ruin-city silhouette stays cached; nearby columns
      // below move in world space and establish the player's forward motion.
      for (let index = 0; index < 22; index++) {
        const x = index * width / 21 - width * .025;
        const w = width * (.035 + index % 4 * .008), h = height * (.045 + index * 13 % 8 * .012);
        back.fillStyle = index % 2 ? '#102c36' : '#15343d'; back.fillRect(x, horizon - h, w, h + height * .1);
        quad(back, x - 2, horizon - h, x + w / 2, horizon - h - w * .4, x + w + 2, horizon - h, x + w / 2, horizon - h + 2, '#1a3e46');
        if (index % 3 === 0) {
          back.fillStyle = '#b59558'; back.fillRect(x + w * .4, horizon - h * .65, Math.max(1, w * .12), h * .16);
        }
      }
      const floor = back.createLinearGradient(0, horizon, 0, height);
      floor.addColorStop(0, '#17333b'); floor.addColorStop(1, '#07151f');
      back.fillStyle = floor; back.fillRect(0, horizon, width, height - horizon);
      // Cached outer masonry fills wide desktop margins without adding more
      // moving entities, textures, or per-frame gradients.
      for (const side of [-1, 1]) {
        const inner = width / 2 + side * laneWidth * 2.2, outer = side < 0 ? 0 : width;
        quad(back, inner, horizon, outer, horizon * .65, outer, height, inner, height, '#112a33');
        for (let band = 0; band < 8; band++) {
          const y = horizon + band * (height - horizon) / 7;
          line(back, outer, y, inner, y, '#1e3941', 1);
        }
      }
      // The sky arch is architecture, not an option gate: no text or symbols.
      const radius = width * .23;
      back.strokeStyle = '#294950'; back.lineWidth = Math.max(8, width * .025);
      back.beginPath(); back.arc(width / 2, horizon * 1.03, radius, Math.PI, 0); back.stroke();
      back.strokeStyle = 'rgba(240,197,120,.4)'; back.lineWidth = 1;
      back.beginPath(); back.arc(width / 2, horizon * 1.03, Math.max(0, radius - Math.max(5, width * .013)), Math.PI, 0); back.stroke();
    }
    function resize(nextWidth, nextHeight) {
      if (destroyed) return;
      const nextW = clamp(Math.round(Number(nextWidth) || 1), 1, 4096);
      const nextH = clamp(Math.round(Number(nextHeight) || 1), 1, 4096);
      const pixelScale = Math.max(.945, 1 - Math.max(0, .9 - resolution) * .55);
      const nextDpr = Math.min(Number(root.devicePixelRatio) || 1, Math.min(2, Number(options.dprCap) || 1.5), Math.sqrt(1250000 / (nextW * nextH))) * pixelScale;
      if (width === nextW && height === nextH && dpr === nextDpr && canvas.width === Math.round(nextW * nextDpr) && background.width === canvas.width) return;
      width = nextW; height = nextH; dpr = nextDpr;
      canvas.width = background.width = Math.round(width * dpr);
      canvas.height = background.height = Math.round(height * dpr);
      // A lower virtual camera: about 2.7 standing bodies above the road,
      // rather than the distant overhead view imposed by a lane-width cap.
      laneWidth = Math.min(width * .91, height * 1.18) / 3;
      horizon = height * .39; ground = height * .88;
      actorHeight = clamp(Math.min(height * .18, width * .39), 48, 176);
      metrics.dpr = dpr; travelFog = interiorFog = null; cacheScene();
    }
    function cacheScene() {
      cacheBackground(); cacheScenery(); cacheWalls();
      if (map?.vehicle) vehicleModel(map, 20);
      const fog = map?.fog || '#355b60';
      const tint = [1, 3, 5].map(offset => Number.parseInt(fog.slice(offset, offset + 2), 16)).join(',');
      horizonFog = context.createLinearGradient(0, horizon - height * .05, 0, horizon + height * .16);
      const stops = [[0, 0], [.18, .35], [.34, .86], [.53, .88], [.70, .68], [.86, .22], [1, 0]];
      for (const [stop, alpha] of stops) horizonFog.addColorStop(stop, `rgba(${tint},${alpha})`);
    }
    function strip(left, right, front, end, color, step = 12) {
      const count = Math.max(1, Math.ceil((end - front) / step));
      context.beginPath();
      for (let i = 0; i <= count; i++) {
        const p = project(left, front + (end - front) * i / count);
        if (i) context.lineTo(p.x, p.y); else context.moveTo(p.x, p.y);
      }
      for (let i = count; i >= 0; i--) {
        const p = project(right, front + (end - front) * i / count);
        context.lineTo(p.x, p.y);
      }
      context.closePath(); context.fillStyle = color; context.fill();
    }
    function biomeRoad() {
      strip(-.64, 2.64, -8, FAR, map.shade);
      strip(-.53, 2.53, -8, FAR, map.road);
      const forest = map.scene === 'forest', city = map.scene === 'neon', dock = map.scene === 'harbor';
      const pitch = forest ? 4 : city || dock ? 12 : 8;
      const offset = distance % pitch;
      for (let z = 92 - offset; z > -8; z -= pitch) {
        if (resolution < .9 && z > 78) continue;
        const a = project(-.5, z), b = project(2.5, z);
        if (!city && !dock) line(context, a.x, a.y, b.x, b.y, map.shade, Math.max(.6, a.scale * (forest ? 2.8 : 1.5)));
        if (city || dock) for (const lane of [.5, 1.5]) strip(lane - .014, lane + .014, z, z + 4, map.mark);
        else if (map.scene === 'volcano') {
          const shard = Math.floor((distance + z) / pitch) % 3;
          const x = .7 + shard * .31;
          mesh([[x,z,0],[x+.22,z+1.2,0],[x+.12,z+2.1,0]],map.edge);
        } else if (map.scene === 'desert') {
          const side = Math.floor((distance + z) / pitch) % 2 === 0 ? 0 : 2;
          strip(side - .22, side + .22, z, z + .7, map.face);
        } else if (map.scene === 'summit') {
          mesh([[-.48,z,0],[-.28,z+2,0],[-.46,z+3.1,0]],map.mark);
          mesh([[2.48,z+2,0],[2.17,z+3.8,0],[2.48,z+5,0]],map.edge);
        }
      }
      for (const lane of [-.49, 2.49]) strip(lane - .024, lane + .024, -8, FAR, map.edge);
      if (!city && !dock) for (const lane of [.5, 1.5]) strip(lane - .012, lane + .012, -8, FAR, map.mark);
    }
    function road(distance) {
      if (map?.road) { biomeRoad(); return; }
      const nearLeft = project(-.54, -6), nearRight = project(2.54, -6);
      const farLeft = project(-.54, FAR), farRight = project(2.54, FAR);
      quad(context, farLeft.x, farLeft.y, farRight.x, farRight.y, nearRight.x, nearRight.y, nearLeft.x, nearLeft.y, '#183039');
      // Continuous lane dividers and small moving inlays, no alternating tiles
      // or phase reset that flashes the entire road at high speed.
      for (const boundary of [.5, 1.5]) {
        const front = project(boundary, -6), rear = project(boundary, FAR);
        line(context, rear.x, rear.y, front.x, front.y, 'rgba(95,207,193,.4)', Math.max(.8, front.scale * 1.5));
      }
      const offset = distance % 12;
      for (let index = 7; index >= -1; index--) {
        const z = index * 12 - offset;
        const front = project(1, z), rear = project(1, z + 2);
        line(context, rear.x, rear.y, front.x, front.y, 'rgba(239,197,120,.2)', Math.max(1, front.scale * 2));
      }
      for (const edge of [-.53, 2.53]) {
        const a = project(edge, -6), b = project(edge, FAR);
        line(context, a.x, a.y, b.x, b.y, '#c3a76a', Math.max(1, width * .004));
        const c = project(edge < 1 ? edge - .06 : edge + .06, -6), d = project(edge < 1 ? edge - .06 : edge + .06, FAR);
        line(context, c.x, c.y, d.x, d.y, '#47b7a9', Math.max(1, width * .006));
      }
    }
    function column(lane, z, index) {
      const p = project(lane, z), w = laneWidth * .18 * p.scale, h = height * (.34 + index % 3 * .025) * p.scale;
      if (p.x + w < 0 || p.x - w > width) return;
      const x = p.x - w / 2, y = p.y - h, side = w * .3;
      quad(context, x + w, y, x + w + side, y - side, x + w + side, p.y - side, x + w, p.y, '#122d37');
      const stone = context.createLinearGradient(x, 0, x + w, 0);
      stone.addColorStop(0, '#304d54'); stone.addColorStop(.4, '#43666a'); stone.addColorStop(1, '#24434b');
      context.fillStyle = stone; context.fillRect(x, y, w, h);
      context.fillStyle = '#b79c64'; context.fillRect(x - w * .15, y, w * 1.3, Math.max(2, h * .035));
      context.fillStyle = '#416266'; context.fillRect(x - w * .12, p.y - h * .08, w * 1.24, h * .08);
      for (let row = 1; row < 4; row++) line(context, x, y + h * row / 4, x + w, y + h * row / 4, '#1a3740', Math.max(.5, p.scale));
      context.fillStyle = '#dfba72'; context.beginPath(); context.moveTo(p.x, y + h * .18);
      context.lineTo(p.x + w * .17, y + h * .26); context.lineTo(p.x, y + h * .34); context.lineTo(p.x - w * .17, y + h * .26); context.fill();
      line(context, p.x, y + h * .43, p.x, y + h * .7, '#65c5b4', Math.max(.7, w * .045));
    }
    function environment(distance) {
      if (map?.road) { biomeScenery(); return; }
      const offset = distance % 12;
      const segment = Math.floor(distance / 12);
      // Continuous shoulders meet the road; the buildings behind them remain
      // depth-based geometry rather than a sparse row floating over a void.
      for (const side of [-1, 1]) {
        const lane = side < 0 ? -.56 : 2.56, outer = lane + side * 3.5;
        const a = project(lane, NEAR), b = project(outer, NEAR), c = project(outer, FAR), d = project(lane, FAR);
        quad(context, a.x, a.y, b.x, b.y, c.x, c.y, d.x, d.y, '#203a40');
      }
      for (let index = 8; index >= -1; index--) {
        const z = index * 12 - offset;
        if (z + 12 < NEAR || z > FAR) continue;
        const worldIndex = segment + index;
        context.globalAlpha = clamp((FAR - z) / 10, 0, 1) * clamp((z + 12 - NEAR) / 4, 0, 1);
        for (const lane of [-.97, 2.97]) {
          const side = lane < 1 ? -1 : 1, wallLane = lane + side * .14;
          const p = project(wallLane, z), far = project(wallLane, z + 12);
          const h = height * (.29 + ((worldIndex % 3 + 3) % 3) * .025), nearTop = p.y - h * p.scale, farTop = far.y - h * far.scale;
          quad(context, p.x, p.y, far.x, far.y, far.x, farTop, p.x, nearTop, worldIndex % 2 ? '#193640' : '#1c3c44');
          line(context, p.x, nearTop, far.x, farTop, '#466567', Math.max(1, p.scale * 1.4));
          const a = project(wallLane, z + 3.5), b = project(wallLane, z + 8.5);
          const ay = a.y - h * .72 * a.scale, by = b.y - h * .72 * b.scale;
          const ab = a.y - h * .34 * a.scale, bb = b.y - h * .34 * b.scale;
          // Recessed bays follow the wall's perspective instead of floating
          // flat rectangles. Fine bevels are omitted at the horizon.
          quad(context, a.x, ay, b.x, by, b.x, bb, a.x, ab, '#102630');
          if (p.scale > .28) {
            const lip = Math.max(1, 3 * a.scale);
            quad(context, a.x, ay, b.x, by, b.x, by + lip, a.x + side * lip, ay + lip, '#587477');
            line(context, a.x, ay + lip, a.x, ab, '#091c27', Math.max(1, a.scale * 3));
            line(context, a.x, ab, b.x, bb, '#3c5c63', Math.max(1, a.scale * 2));
            line(context, p.x, p.y - h * .18 * p.scale, far.x, far.y - h * .18 * far.scale, '#102c36', Math.max(1, p.scale));
          }
          const niche = project(wallLane, z + 6), nw = laneWidth * .035 * niche.scale;
          context.fillStyle = '#a88e5a'; context.fillRect(niche.x - nw / 2, niche.y - h * .58 * niche.scale, nw, h * .11 * niche.scale);
          if (z >= NEAR) column(lane, z, (worldIndex % 3 + 3) % 3);
        }
      }
      context.globalAlpha = 1;
    }
    function cacheScenery() {
      if (sceneryStyle === map && scenerySprite) return;
      sceneryStyle = map;
      if (scenerySprite) scenerySprite.width = scenerySprite.height = 1;
      scenerySprite = null;
      if (!map || ['classic', 'harbor', 'neon'].includes(map.scene)) return;
      const { scene, face, shade, light, edge } = map;
      const sheet = document.createElement('canvas'); sheet.width = 256; sheet.height = 400;
      const c = sheet.getContext('2d'), x = 128, y = 370, w = 104, h = 116;
      c.fillStyle = '#00000026'; c.beginPath(); c.ellipse(x, y, w * .82, h * .10, 0, 0, Math.PI * 2); c.fill();
      if (scene === 'forest') {
        c.fillStyle = face; c.fillRect(x - w * .12, y - h * 2.1, w * .24, h * 2.1);
        for (let k = 0; k < 3; k++) polygon(c, [x, y - h * (3 - k * .44), x - w * (.55 + k * .16), y - h * (1.98 - k * .49), x + w * (.55 + k * .16), y - h * (1.98 - k * .49)], k % 2 ? shade : '#39654a');
        polygon(c, [x,y-h*3,x+w*.26,y-h*1.08,x+w*.87,y-h,x,y-h*1.39], '#60845b');
      } else if (scene === 'volcano' || scene === 'summit') {
        polygon(c, [x-w*.62,y,x-w*.52,y-h*.7,x-w*.22,y-h*1.58,x+w*.24,y-h*1.44,x+w*.65,y-h*.58,x+w*.7,y], face);
        polygon(c, [x-w*.22,y-h*1.58,x+w*.24,y-h*1.44,x+w*.65,y-h*.58,x,y-h*.79], scene === 'summit' ? light : shade);
        if (scene === 'volcano') line(c,x-w*.32,y-h*.82,x+w*.11,y-h*.16,edge,2);
      } else if (scene === 'desert') {
        polygon(c, [x-w*.38,y,x-w*.27,y-h*1.66,x,y-h*2.03,x+w*.24,y-h*1.66,x+w*.36,y], face);
        polygon(c, [x,y-h*2.03,x+w*.24,y-h*1.66,x+w*.36,y,x,y], shade);
        for (let k=1;k<4;k++) line(c,x-w*.16,y-h*k*.32,x+w*.14,y-h*k*.32,light,1);
      }
      scenerySprite = sheet;
    }
    function biomeScenery() {
      const { scene, face, shade, light, edge, dark } = map;
      const gap = scene === 'forest' ? 13 : 17;
      for (const side of [-1, 1]) {
        const lane = side < 0 ? -.65 : 2.65;
        strip(Math.min(lane, lane + side * 4), Math.max(lane, lane + side * 4), -8, FAR, shade);
      }
      const far = 100 - distance % gap;
      for (let z = far; z >= -9; z -= gap) {
        if (resolution < .9 && z > 86) continue;
        context.globalAlpha = clamp((96 - z) / 21, 0, 1);
        for (const lane of [-1.41, 3.41]) {
          const p = project(lane, z), x = p.x, y = p.y, w = laneWidth * p.scale * .65, h = actorHeight * p.scale;
          if (x < -w * 2 || x > width + w * 2) continue;
          if (scene === 'harbor' || scene === 'neon') {
            const level = scene === 'harbor' ? 1.04 : 2.45;
            worldBlock(lane, z, -.4, .4, 0, level, scene === 'harbor' ? 6 : 4, map, p.scale > .18);
            const detailAlpha = smooth((p.scale - .15) / .15), baseAlpha = context.globalAlpha;
            if (detailAlpha > 0) {
              context.globalAlpha *= detailAlpha;
              for (let k = 1; k < 5; k++) {
                if (scene === 'harbor') line(context, x-w*.61+k*w*.22, y-h*level, x-w*.61+k*w*.22, y, dark, Math.max(1,p.scale*2));
                else line(context, x-w*.51, y-h*level+k*h*.37, x+w*.38, y-h*level+k*h*.37, k%2?edge:light, Math.max(1,p.scale*3));
              }
              context.globalAlpha = baseAlpha;
            }
            continue;
          }
          context.drawImage(scenerySprite, x - 128 / 104 * w, y - 370 / 116 * h, 256 / 104 * w, 400 / 116 * h);
        }
      }
      context.globalAlpha = 1;
      biomeWalls();
    }
    function cacheWalls() {
      if (wallStyle === map && wallGeometry.length) return;
      wallStyle = map;
      wallGeometry.length = 0;
      const scene = map?.scene;
      if (!map?.road) return;
      const level = scene === 'forest' ? .62 : scene === 'harbor' || scene === 'neon' ? 1.06 : 1.28;
      for (const side of [-1, 1]) {
        const inner = 1 + side * 1.67, outer = inner + side * .23;
        const surface = (lane, height, reverse) => Array.from({ length: 9 }, (_, i) =>
          [lane, reverse ? FAR - i * (FAR - NEAR) / 8 : NEAR + i * (FAR - NEAR) / 8, height]);
        wallGeometry.push({ face: [...surface(inner, 0, false), ...surface(inner, level, true)],
          cap: [...surface(inner, level, false), ...surface(outer, level, true)], trim: surface(inner, level * .28, false) });
      }
    }
    function biomeWalls() {
      const { scene, face, shade, edge, dark, mark } = map;
      const wallHeight = scene === 'forest' ? .62 : scene === 'harbor' || scene === 'neon' ? 1.06 : 1.28;
      const joints = distance % 14;
      for (const side of [-1, 1]) {
        const inner = 1 + side * 1.67, outer = inner + side * .23;
        // Draw the continuous wall over the feet of the scenery behind it.
        const geometry = wallGeometry[side < 0 ? 0 : 1];
        mesh(geometry.face, face); mesh(geometry.cap, edge); mesh(geometry.trim, shade, 1.5);
        for (let z = 70 - joints; z >= NEAR; z -= 14) {
          if (resolution < .9 && z > 58) continue;
          const p = project(inner, z), top = p.y - actorHeight * wallHeight * p.scale;
          line(context, p.x, p.y, p.x, top, dark, Math.max(1, p.scale * 3));
          if (z < 39) {
            const a = project(inner, z + 3), b = project(inner, z + 8), h = wallHeight * .63;
            mesh([[inner,z+3,h],[inner,z+8,h],[inner,z+8,h*.62],[inner,z+3,h*.62]], shade);
            line(context, a.x, a.y - actorHeight * h * a.scale, b.x, b.y - actorHeight * h * b.scale, mark, Math.max(.7, a.scale * 1.5));
          }
        }
      }
    }
    function shadow(x, y, w, h, alpha = .3) {
      context.fillStyle = `rgba(0,7,12,${alpha})`; context.beginPath(); context.ellipse(x, y, w, h, 0, 0, Math.PI * 2); context.fill();
    }
    function paintCoinFace(c, radius) {
      const metal = c.createLinearGradient(-radius, -radius, radius, radius);
      metal.addColorStop(0, '#fff0a5'); metal.addColorStop(.45, '#f7c558'); metal.addColorStop(1, '#a96520');
      c.fillStyle = metal; c.strokeStyle = '#ffdc80'; c.lineWidth = Math.max(.5, radius * .12);
      c.beginPath(); c.arc(0, 0, radius, 0, Math.PI * 2); c.fill(); c.stroke();
      c.strokeStyle = '#9c6d2a'; c.lineWidth = Math.max(.6, radius * .07);
      c.beginPath(); c.arc(0, 0, radius * .65, 0, Math.PI * 2); c.stroke();
      c.fillStyle = '#fff0a6'; c.beginPath(); c.moveTo(0, -radius * .45); c.lineTo(radius * .3, 0); c.lineTo(0, radius * .45); c.lineTo(-radius * .3, 0); c.fill();
    }
    function coin(entity, p, time) {
      const phase = time * .005 + (Number(entity.id) || 0), radius = laneWidth * .095 * p.scale;
      const x = p.x, y = p.y - actorHeight * (entity.height ?? .44) * p.scale + Math.sin(phase * 1.7) * radius * .12;
      shadow(x, p.y + 1, radius * 1.25, radius * .28, .23);
      const face = Math.max(.14, Math.abs(Math.cos(phase))), thickness = radius * .25 * Math.abs(Math.sin(phase));
      context.save(); context.translate(x, y);
      context.fillStyle = '#a66d26'; context.beginPath(); context.ellipse(thickness, 0, radius * face, radius, 0, 0, Math.PI * 2); context.fill();
      context.fillRect(0, -radius, thickness, radius * 2);
      context.scale(face, 1);
      if (!map?.road) { paintCoinFace(context, radius); context.restore(); return; }
      if (!coinFace) {
        coinFace = document.createElement('canvas'); coinFace.width = coinFace.height = 80;
        const c = coinFace.getContext('2d'), radius = 32; c.translate(40, 40);
        paintCoinFace(c, radius);
      }
      context.drawImage(coinFace, -radius * 1.25, -radius * 1.25, radius * 2.5, radius * 2.5); context.restore();
    }
    // One world-space prism is shared by the front, cap and inward side.
    // Geometry is projected at its actual depth; no screen-space extrusion.
    function worldBlock(lane, z, left, right, bottom, top, depth, style, detail) {
      for (let i = 0; i < 8; i++) {
        const v = blockVertices[i], rear = i >= 4, corner = i % 4;
        v[0] = lane + (corner === 0 || corner === 3 ? left : right);
        v[1] = z + (rear ? depth : 0); v[2] = corner < 2 ? bottom : top;
      }
      mesh(blockTop, style.edge);
      mesh(lane < 1 ? blockRight : blockLeft, style.shade);
      mesh(blockFront, style.face);
    }
    function chest(entity,p,time) {
      const style=chestStyles[entity.chestKind]||chestStyles.bronze;
      shadow(p.x,p.y,laneWidth*.22*p.scale,actorHeight*.035*p.scale,.3);
      worldBlock(entity.lane,entity.z,-.22,.22,0,.28,2.1,style);
      worldBlock(entity.lane,entity.z,-.23,.23,.28,.44,2.15,{face:style.edge,edge:style.metal,shade:style.shade});
      worldBlock(entity.lane,entity.z-.015,-.05,.05,.21,.36,.04,{face:style.metal,shade:style.shade,edge:style.edge});
      const y=p.y-actorHeight*.29*p.scale;
      line(context,p.x-laneWidth*.21*p.scale,y,p.x+laneWidth*.21*p.scale,y,style.shade,Math.max(.6,p.scale));
      // One small glint, no shadow blur or expanding bitmap cache.
      const pulse=reducedMotion?.matches ? 0 : Math.max(0,Math.sin(time*.003+entity.id));
      if(p.scale>.16){const x=p.x+laneWidth*.15*p.scale,sy=p.y-actorHeight*.54*p.scale,r=Math.max(1,actorHeight*.045*p.scale);
        context.globalAlpha*=.5+pulse*.5;line(context,x-r,sy,x+r,sy,style.metal,1);line(context,x,sy-r,x,sy+r,style.metal,1);}
    }
    function pickupSparkles(state) {
      for(const event of state.events||[])if(event.type==='chest'&&event.id!==lastPickup){lastPickup=event.id;pickupAt=state.elapsed;pickupLane=visualLane;}
      const t=(state.elapsed-pickupAt)/520;
      if(t<0||t>1||reducedMotion?.matches)return;
      const p=project(pickupLane,0);
      for(let i=0;i<6;i++){const angle=i*Math.PI/3,x=p.x+Math.cos(angle)*actorHeight*t*.65,y=p.y-actorHeight*(.4+t*.5)+Math.sin(angle)*actorHeight*t*.3;
        context.globalAlpha=(1-t)*.8;line(context,x-2,y,x+2,y,'#ffdf94',2);line(context,x,y-2,x,y+2,'#fff1c8',1);}
      context.globalAlpha=1;
    }
    function worldRock(lane, z, level, style, detail) {
      for (let i = 0; i < 12; i++) { const v = rock[i], corner = i % 6;
        v[0] = lane + rockX[corner] * (i < 6 ? 1 : .88); v[1] = z + (i < 6 ? 0 : 2.7); v[2] = rockY[corner] * level;
      }
      mesh(rockTop, style.scene === 'summit' ? style.light : style.scene === 'forest' ? '#809956' : style.edge); mesh(lane < 1 ? rockRight : rockLeft, style.shade);
      mesh(rockFront, style.face);
    }
    function biomeObstacle(entity, p, w, h, style) {
      const type = entity.obstacleType || entity.type, lane = entity.lane, z = entity.z;
      const { scene, face, shade, light, edge, dark } = style;
      const detail = p.scale > (resolution < .9 ? .26 : .22), low = type === 'low' || type === 'lowbar';
      if (type === 'overhead' || type === 'duckwall') {
        const top = type === 'duckwall' ? 1.65 : .76;
        for (const side of [-1, 1]) worldBlock(lane, z, side * .32 - .045, side * .32 + .045, 0, top, 1.4, style, detail);
        worldBlock(lane, z, -.36, .36, .58, top, 1.4, style, detail);
        line(context, p.x - w / 2, p.y - h * .58, p.x + w / 2, p.y - h * .58, light, Math.max(1, p.scale * 2));
        if (type === 'duckwall' && detail) for (let i = -1; i <= 1; i++) {
          const center = p.x + i * w * .24, mid = p.y - h * (top + .58) / 2;
          line(context, center-w*.07, mid-h*.08, center, mid, edge, Math.max(1,p.scale*3));
          line(context, center, mid, center+w*.07, mid-h*.08, edge, Math.max(1,p.scale*3));
        }
        return;
      }
      const level = low ? .37 : 1.4;
      const organic = scene === 'forest' || scene === 'summit' || scene === 'volcano';
      if (organic) worldRock(lane, z, level, style, detail);
      else worldBlock(lane, z, -.36, .36, 0, level, low ? 2 : 3.2, style, detail);
      const a = p.x - w / 2, b = p.x + w / 2, top = p.y - h * level;
      if (!detail) return;
      if (scene === 'forest' || scene === 'summit' || scene === 'volcano') {
        // Bevels retain rock/ice identity, anchored to the projected front face.

        if(scene==='volcano') line(context,a+w*.25,top+(p.y-top)*.45,a+w*.60,p.y-h*.07,edge,Math.max(1,p.scale*2));
      } else if (scene === 'desert') {
        for(let i=1;i<=(low?1:4);i++) line(context,a+w*.16,top+(p.y-top)*i/5,b-w*.16,top+(p.y-top)*i/5,dark,Math.max(1,p.scale));
      } else if (scene === 'harbor') {
        for(let i=1;i<6;i++) line(context,a+w*i/6,top+h*.07,a+w*i/6,p.y-h*.05,dark,Math.max(1,p.scale*2));
      } else {
        quad(context,a+w*.22,top+(p.y-top)*.25,b-w*.22,top+(p.y-top)*.25,b-w*.13,p.y-(p.y-top)*.35,a+w*.13,p.y-(p.y-top)*.35,dark);
        line(context,a+w*.19,p.y-(p.y-top)*.32,b-w*.19,p.y-(p.y-top)*.32,light,Math.max(1,p.scale*3));
      }
    }
    // Build each vehicle mesh once; frames only translate its existing points.
    function vehicleModel(map, length) {
      const key = map.id + ':' + length;
      if (vehicleModels.has(key)) return vehicleModels.get(key);
      if (vehicleModels.size >= 2) vehicleModels.delete(vehicleModels.keys().next().value);
      const points = [], bases = [], commands = [], unique = new Map(), entity = { length };
      const vertex = (offset, side, level = root.LootLinguaRunnerEngine.vehicleSurface(entity, -offset)) => {
        const x = side * .38, id = x + ':' + offset + ':' + level;
        if (unique.has(id)) return unique.get(id);
        const point = [x, offset, level]; points.push(point); bases.push(x, offset); unique.set(id, point); return point;
      };
      const mesh = (vertices, color, stroke = 0) => commands.push({ vertices, color, stroke });
      const face = (from, to, color) => mesh([vertex(from,-1),vertex(to,-1),vertex(to,1),vertex(from,1)],color);
      const edge = (from,to,side,color,size=1) => mesh([vertex(from,side),vertex(to,side)],color,size);
      const end = length;

          const tracked = map.vehicle === 'crawler' || map.vehicle === 'snow';
          const slats = map.vehicle === 'timber' || map.vehicle === 'freight';
          const nose = map.vehicle === 'metro' ? 4.6 : map.vehicle === 'expedition' ? 3.8 : 2.8;
          face(end, end + VEHICLE_EXIT, map.road);
          for (const side of [-1, 1]) {
            mesh([vertex(0,side,0),vertex(VEHICLE_RAMP,side),vertex(end,side),vertex(end,side,.09),vertex(VEHICLE_RAMP,side,.09)], map.shade);
            if (tracked) {
              mesh([vertex(5,side,.09),vertex(end-.4,side,.09),vertex(end-.4,side,.31),vertex(5,side,.31)], map.dark);
              for (const z of [7, 11, 15, 18]) mesh([vertex(z,side,.12),vertex(z+1.5,side,.12),vertex(z+1.5,side,.27),vertex(z,side,.27)], map.mark);
            } else for (const z of [7, end-2]) {
              mesh([vertex(z-1.1,side,.07),vertex(z+1.1,side,.07),vertex(z+.7,side,.35),vertex(z-.7,side,.35)], map.dark);
            }
            mesh([vertex(end-nose,side,.89),vertex(end-.35,side,.89),vertex(end-.35,side,.53),vertex(end-nose,side,.53)], map.dark);
            for (const z of slats ? [8,10,12,14,16] : [9,15]) mesh([vertex(z,side,.36),vertex(z,side,.85)], map.edge, 1.5);
            if (map.vehicle === 'metro') mesh([vertex(7,side,.45),vertex(end-.5,side,.45)],map.light,3);
            if (map.vehicle === 'expedition') mesh([vertex(7,side,.58),vertex(10,side,.58),vertex(12,side,.35),vertex(9,side,.35)],map.light);
            if (map.vehicle === 'timber') for (const z of [7.6,10.4,13.2]) {
              mesh([vertex(z,side,.51),vertex(z+2.4,side,.51),vertex(z+2.4,side,.72),vertex(z,side,.72)], '#9d774c');
            }
          }
          mesh([vertex(end,-1),vertex(end,1),vertex(end,1,.07),vertex(end,-1,.07)], map.face);
          mesh([vertex(end,-.82,.88),vertex(end,.82,.88),vertex(end,.82,.57),vertex(end,-.82,.57)],map.dark);
          for (const side of [-1,1]) mesh([vertex(end,side*.65,.42),vertex(end,side*.91,.42),vertex(end,side*.91,.28),vertex(end,side*.65,.28)],map.light);
          face(VEHICLE_RAMP,end,map.face); face(end-nose,end,map.edge); face(0,VEHICLE_RAMP,map.shade);
          for (const z of [1,2.2,3.4,4.6,5.6]) mesh([vertex(z,-.91),vertex(z,.91)],map.mark,1);
          mesh([vertex(1.4,-.16),vertex(3.5,-.16),vertex(3.5,-.47),vertex(5.3,0),vertex(3.5,.47),vertex(3.5,.16),vertex(1.4,.16)],map.light);
          for (const side of [-1, 1]) {
            edge(0,VEHICLE_RAMP,side,map.edge,2); edge(VEHICLE_RAMP,end,side,map.mark,2);
            if (slats) for (const z of [8,11,14]) mesh([vertex(z,side*.86),vertex(z,side*.34)],map.mark,1.5);
            else edge(8,end-nose,side*.68,map.light,2);
          }
      const model = { points, bases, commands }; vehicleModels.set(key, model); modelsBuilt++; return model;
    }
    function drawVehicle(entity, style) {
      const model = vehicleModel(style, entity.length || 20);
      for (let i = 0; i < model.points.length; i++) { const p = model.points[i]; p[0] = entity.lane + model.bases[i*2]; p[1] = entity.z + model.bases[i*2+1]; }
      for (const command of model.commands) mesh(command.vertices, command.color, command.stroke);
    }
    function obstacle(entity, p, foreground = false, style = map) {
      const map = entity.mapId ? getMap(entity.mapId) : style;
      const type = entity.obstacleType || entity.type;
      const w = laneWidth * .72 * p.scale, h = actorHeight * p.scale;
      if (!foreground && (type !== 'train' || entity.z >= NEAR)) shadow(p.x, p.y, w * .58, h * .1, .36);
      if (type === 'train') {
        if (map?.vehicle) { drawVehicle(entity, map); return; }
        // Fixed world vertices; clip faces at the camera instead of sliding
        // individual roof/ramp vertices along the truck as it passes.
        const vertex = (offset, side, level = root.LootLinguaRunnerEngine.vehicleSurface(entity, -offset)) => [entity.lane + side * .38, entity.z + offset, level];
        const face = (from, to, color) => mesh([vertex(from, -1), vertex(to, -1), vertex(to, 1), vertex(from, 1)], color);
        const edge = (from, to, side, color, size = 1) => mesh([vertex(from, side), vertex(to, side)], color, size);
        const end = entity.length, cab = end - 3;

        face(end, end + VEHICLE_EXIT, '#526768');
        for (const offset of [7.5, entity.length - 3]) {
          if (entity.z + offset < NEAR) continue;
          const axle = project(entity.lane, entity.z + offset), aw = laneWidth * .76 * axle.scale;
          for (const side of [-1, 1]) {
            const x = axle.x + side * aw * .48, y = axle.y - actorHeight * .08 * axle.scale;
            context.fillStyle = '#070d12'; context.beginPath(); context.ellipse(x, y, aw * .095, actorHeight * .17 * axle.scale, 0, 0, Math.PI * 2); context.fill();
            context.fillStyle = '#7b8d91'; context.beginPath(); context.ellipse(x, y, aw * .04, actorHeight * .075 * axle.scale, 0, 0, Math.PI * 2); context.fill();
          }
        }
        for (const side of [-1, 1]) {
          mesh([vertex(VEHICLE_RAMP, side), vertex(end, side), vertex(end, side, .09), vertex(VEHICLE_RAMP, side, .09)], side < 0 ? '#325b64' : '#23444e');
          // A solid loading platform, with its sides tied to the same slope
          // that supports the runner; no independent moving stair pieces.
          mesh([vertex(0, side), vertex(VEHICLE_RAMP, side), vertex(VEHICLE_RAMP, side, .09)], side < 0 ? '#77603c' : '#57462e');
        }
        mesh([vertex(end, -1), vertex(end, 1), vertex(end, 1, .1), vertex(end, -1, .1)], '#907443');
        // Paint the far cab face before its roof, preserving solid occlusion.
        mesh([vertex(end, -.82, .92), vertex(end, .82, .92), vertex(end, .82, .59), vertex(end, -.82, .59)], '#173c49');
        mesh([vertex(end, 0, .92), vertex(end, 0, .59)], '#d5b77a', 2);
        mesh([vertex(end, -.55, .4), vertex(end, .55, .4), vertex(end, .55, .27), vertex(end, -.55, .27)], '#253c42');
        for (const side of [-1, 1]) mesh([vertex(end, side * .63, .43), vertex(end, side * .88, .43), vertex(end, side * .88, .3), vertex(end, side * .63, .3)], '#ffe4a4');
        mesh([vertex(end, -.95, .16), vertex(end, .95, .16)], '#526d75', 3);
        face(VEHICLE_RAMP, end, '#719096');
        for (const offset of [10, 15]) {
          mesh([vertex(offset, -.4), vertex(offset + .65, -.4), vertex(offset + .65, .4), vertex(offset, .4)], '#aec0ba');
        }
        for (let offset = 8; offset < entity.length - 3; offset += 2.5) {
          mesh([vertex(offset, -.92), vertex(offset, .92)], '#4b6e76', Math.max(1, project(1, entity.z + offset).scale));
          for (const side of [-1, 1]) mesh([vertex(offset, side), vertex(offset, side, .2)], '#719095', 1);
        }
        face(cab, end, '#c09d61');
        mesh([vertex(cab + .6, -.45), vertex(cab + 1.3, -.45), vertex(cab + 1.3, .45), vertex(cab + .6, .45)], '#d3b47b');
        for (const side of [-1, 1]) {
          mesh([vertex(cab + .3, side, .91), vertex(end - .25, side, .91), vertex(end - .25, side, .52), vertex(cab + .3, side, .52)], '#173c49');
          mesh([vertex(cab + .45, side, .85), vertex(end - .55, side, .85), vertex(cab + .45, side, .66)], '#427582');
          mesh([vertex(cab + .2, side, .4), vertex(end - .2, side, .4)], '#e3c589', 1);
        }
        face(0, VEHICLE_RAMP, '#9c8558');
        // Grip strips and a painted uphill arrow make the loading ramp clear.
        for (const side of [-1, 1]) mesh([vertex(.3, side * .7), vertex(5.7, side * .7)], '#dfc98c', 2);
        for (let offset = 1; offset < VEHICLE_RAMP; offset++) {
          mesh([vertex(offset, -.94), vertex(offset, .94)], '#4b5a55', Math.max(1, project(1, entity.z + offset).scale * 1.5));
        }
        mesh([vertex(1.3, -.12), vertex(3.7, -.12), vertex(3.7, -.4), vertex(5.1, 0), vertex(3.7, .4), vertex(3.7, .12), vertex(1.3, .12)], '#f3d68e');
        for (const side of [-1, 1]) {
          edge(0, VEHICLE_RAMP, side, '#d1b579', 2);
          edge(VEHICLE_RAMP, end, side, '#294b55', 2);
          for (const offset of [8, 13, 18]) {
            mesh([vertex(offset, side * .92), vertex(offset, side)], '#c8ae75', 2);
          }
        }
        return;
      }
      if (map?.road) { biomeObstacle(entity, p, w, h, map); return; }
      if (type === 'duckwall') {
        const left = p.x - w / 2, top = p.y - h * 1.65, bottom = p.y - h * .58, panelHeight = bottom - top, depth = h * .1;
        for (const post of [left, left + w * .9]) {
          context.fillStyle = '#35515b'; context.fillRect(post, top, w * .1, h * 1.65);
          quad(context, post + w * .1, top, post + w * .1 + depth, top - depth, post + w * .1 + depth, p.y - depth, post + w * .1, p.y, '#1b303a');
        }
        quad(context, left, top, left + depth, top - depth, left + w + depth, top - depth, left + w, top, '#e1bd79');
        quad(context, left + w, top, left + w + depth, top - depth, left + w + depth, bottom - depth, left + w, bottom, '#755d39');
        context.fillStyle = '#d3a65d'; context.fillRect(left, top, w, panelHeight);
        context.fillStyle = '#28434c'; context.fillRect(left + w * .06, top + panelHeight * .06, w * .88, panelHeight * .88);
        for (const level of [.2, .53]) {
          const y = top + panelHeight * level;
          quad(context, p.x, y + panelHeight * .23, left + w * .92, y, left + w * .92, y + panelHeight * .13, p.x, y + panelHeight * .36, '#e4bc70');
          quad(context, left + w * .08, y, p.x, y + panelHeight * .23, p.x, y + panelHeight * .36, left + w * .08, y + panelHeight * .13, '#e4bc70');
        }
        for (const side of [left + w * .07, left + w * .93]) for (const y of [top + panelHeight * .07, bottom - panelHeight * .07]) {
          context.fillStyle = '#182f3b'; context.beginPath(); context.arc(side, y, w * .045, 0, Math.PI * 2); context.fill();
        }
        line(context, left, bottom, left + w, bottom, '#f4d18a', Math.max(1, h * .035));
        return;
      }
      if (type === 'overhead') {
        const left = p.x - w / 2, right = p.x + w / 2, beamY = p.y - h * .72, thickness = h * .14;
        context.fillStyle = '#344c57'; context.fillRect(left, beamY, w * .08, h * .72); context.fillRect(right - w * .08, beamY, w * .08, h * .72);
        for (const post of [left, right - w * .08]) {
          quad(context, post + w * .08, beamY, post + w * .08 + h * .04, beamY - h * .06, post + w * .08 + h * .04, p.y - h * .06, post + w * .08, p.y, '#1b313d');
          line(context, post, beamY, post, p.y, '#718780', Math.max(.7, p.scale));
        }
        quad(context, left, beamY, right, beamY, right + h * .05, beamY - h * .07, left + h * .05, beamY - h * .07, '#c58a48');
        context.fillStyle = '#dbac5e'; context.fillRect(left, beamY, w, thickness);
        for (let part = 0; part < 5; part++) quad(context, left + part * w / 5, beamY, left + (part + .5) * w / 5, beamY, left + (part + 1) * w / 5, beamY + thickness, left + (part + .5) * w / 5, beamY + thickness, '#453c38');
        line(context, left, beamY + thickness, right, beamY + thickness, '#f7d38b', Math.max(.7, p.scale * 2));
        line(context, left + h * .025, beamY + thickness + h * .025, right, beamY + thickness + h * .025, '#233943', Math.max(1, p.scale * 2));
        return;
      }
      const low = type === 'low' || type === 'lowbar';
      const blockHeight = h * (low ? .37 : 1.4), x = p.x - w / 2, y = p.y - blockHeight, depth = h * .12;
      quad(context, x, y, x + depth, y - depth, x + w + depth, y - depth, x + w, y, low ? '#e0b86d' : '#94724b');
      quad(context, x + w, y, x + w + depth, y - depth, x + w + depth, p.y - depth, x + w, p.y, low ? '#7c663b' : '#5b4a37');
      context.fillStyle = low ? '#b88d48' : '#6e593e'; context.fillRect(x, y, w, blockHeight);
      line(context, x, y, x + w, y, low ? '#f4d28b' : '#c4a06a', Math.max(1, h * .025));
      line(context, x + w, y, x + w, p.y, '#3d3629', Math.max(1, h * .03));
      context.strokeStyle = low ? '#ffcf70' : '#b28d57'; context.lineWidth = Math.max(1, h * .035); context.strokeRect(x + w * .07, y + blockHeight * .08, w * .86, blockHeight * .82);
      if (low) {
        for (let part = 0; part < 4; part++) quad(context, x + part * w / 4, y, x + (part + .5) * w / 4, y, x + (part + 1) * w / 4, p.y, x + (part + .5) * w / 4, p.y, '#30444a');
      } else {
        if (p.scale > .28) {
          context.fillStyle = '#3e362b'; context.fillRect(x + w * .1, y + blockHeight * .13, w * .8, blockHeight * .74);
          context.fillStyle = '#715c40'; context.fillRect(x + w * .12, y + blockHeight * .16, w * .76, blockHeight * .68);
        }
        line(context, x + w * .08, y + blockHeight * .1, x + w * .92, y + blockHeight * .9, '#b38c57', Math.max(1, h * .05));
        line(context, x + w * .92, y + blockHeight * .1, x + w * .08, y + blockHeight * .9, '#b38c57', Math.max(1, h * .05));
      }
    }
    function archPath(x, y, w, foot, scene, open = false) {
      context.moveTo(x, foot);
      if (scene === 'harbor' || scene === 'neon' || scene === 'desert') {
        const bevel = w * (scene === 'neon' ? .19 : scene === 'desert' ? .12 : .045);
        context.lineTo(x, y + bevel); context.lineTo(x + bevel, y); context.lineTo(x + w - bevel, y);
        context.lineTo(x + w, y + bevel);
      } else if (scene === 'volcano') {
        context.lineTo(x, y + w * .52); context.lineTo(x + w * .22, y + w * .11);
        context.lineTo(x + w * .59, y); context.lineTo(x + w * .88, y + w * .19); context.lineTo(x + w, y + w * .48);
      } else if (scene === 'summit') {
        context.lineTo(x, y + w * .63); context.lineTo(x + w * .31, y + w * .14);
        context.lineTo(x + w * .48, y); context.lineTo(x + w * .77, y + w * .22); context.lineTo(x + w, y + w * .58);
      } else if (scene === 'forest') {
        context.lineTo(x, y + w * .52);
        context.quadraticCurveTo(x + w * .06, y + w * .20, x + w * .5, y);
        context.quadraticCurveTo(x + w * .94, y + w * .20, x + w, y + w * .52);
      } else {
        context.lineTo(x, y + w * .48);
        context.quadraticCurveTo(x, y, x + w / 2, y); context.quadraticCurveTo(x + w, y, x + w, y + w * .48);
      }
      context.lineTo(x + w, foot); if (!open) context.closePath();
    }
    function tunnelHeadroom(style) {
      return style?.road ? 2.85 : Math.max(2.4, (ground - horizon) / actorHeight + .7);
    }
    function portalPath(z, transit, style, open = false) {
      if (transit) { ringPath(tunnelRing(z, style), open); return; }
      const headroom = tunnelHeadroom(style);
      for (let lane = 0; lane < 3; lane++) {
        const p = project(lane, z), w = laneWidth * .9 * p.scale, h = actorHeight * headroom * p.scale;
        archPath(p.x - w / 2, p.y - h, w, p.y, style?.scene, open);
      }
    }
    function tunnelFloor(entity) {
      const front = Math.max(NEAR, entity.z), end = Math.min(FAR + 12, entity.z + (entity.length || 42));
      if (end <= front) return;
      const style = entity.mapId ? getMap(entity.mapId) : map;
      strip(-.62, 2.62, front, end, style?.dark || '#10232d');
      for (const lane of [.5, 1.5]) {
        const half = style?.road ? .009 : .006;
        strip(lane - half, lane + half, front, end, style?.mark || '#406a70');
      }
    }
    function tunnelRing(z, style = map) {
      const headroom = tunnelHeadroom(style);
      const rises = profile(style).roof;
      return [0, .25, .5, .75, 1].map((t, index) => {
        const p = project(-.62 + 3.24 * t, z), h = headroom + rises[index];
        return { x: p.x, y: p.y - actorHeight * h * p.scale, ground: p.y, scale: p.scale };
      });
    }
    function ringPath(arch, open = false) {
      context.moveTo(arch[0].x, arch[0].ground);
      for (const p of arch) context.lineTo(p.x, p.y);
      context.lineTo(arch[4].x, arch[4].ground);
      if (!open) context.closePath();
    }
    function clipToTunnel(entity, passage) {
      const end = passage ? passage.z + (passage.length || 42) : NEAR;
      if (!passage || entity.z < passage.z || end <= NEAR) return;
      context.beginPath();
      const style = passage.mapId ? getMap(passage.mapId) : map;
      if (passage.z >= 0) portalPath(passage.z, passage.kind === 'passage', style);
      else {
        // Bound each depth slice to the same ceiling and walls as the shell.
        // Beyond the exit, the visible world is framed by the exit aperture.
        ringPath(tunnelRing(Math.max(NEAR, Math.min(entity.z, end)), style));
      }
      context.clip();
    }
    function tunnelInterior(entity) {
      const length = entity.length || 42, front = Math.max(NEAR, entity.z), end = entity.z + length;
      const style = entity.mapId ? getMap(entity.mapId) : map, transit = entity.kind === 'passage';
      if (end < NEAR) return;
      context.save();
      if (entity.z > NEAR) { context.beginPath(); portalPath(entity.z, transit, style); context.clip(); }
      const ring = z => tunnelRing(z, style);
      const near = ring(front), far = ring(end);
      if (entity.z <= NEAR) {
        // An opaque shell backing closes subpixel gaps between wall faces.
        // The outdoor world is visible only through the far opening.
        context.beginPath(); context.rect(0, 0, width, height);
        ringPath(far);
        context.fillStyle = style?.dark || '#10232d'; context.fill('evenodd');
        tunnelFloor(entity);
      }
      if (entity.destination) {
        // Keep the exit opaque across the map swap. Reveal the new landscape
        // through the aperture only after it has been drawn behind the shell.
        const alpha = travelHaze(entity);
        if (alpha > 0) {
          if (!travelFog || travelFogStyle !== style) {
            travelFogStyle = style;
            travelFog = context.createLinearGradient(0, horizon - height * .12, 0, horizon + height * .25);
            travelFog.addColorStop(0, style?.shade || '#203d46');
            travelFog.addColorStop(.62, style?.fog || '#355b60');
            travelFog.addColorStop(1, style?.dark || '#10232d');
          }
          const previous = context.globalAlpha;
          context.globalAlpha = previous * alpha;
          context.beginPath(); ringPath(far);
          context.fillStyle = travelFog; context.fill();
          context.strokeStyle = travelFog; context.lineWidth = 1.5; context.stroke();
          context.globalAlpha = previous;
        }
      }
      quad(context, near[0].x, near[0].ground, far[0].x, far[0].ground, far[0].x, far[0].y, near[0].x, near[0].y, style?.face || '#203d46');
      quad(context, near[4].x, near[4].ground, far[4].x, far[4].ground, far[4].x, far[4].y, near[4].x, near[4].y, style?.shade || '#132c38');
      for (let i = 0; i < 4; i++) quad(context, near[i].x, near[i].y, near[i + 1].x, near[i + 1].y, far[i + 1].x, far[i + 1].y, far[i].x, far[i].y, i < 2 ? style?.shade || '#1b3541' : style?.dark || '#122a36');
      for (let offset = length; offset >= 0; offset -= 6) {
        const z = entity.z + offset;
        if (z < NEAR || z > FAR) continue;
        const arch = ring(z);
        context.strokeStyle = offset === length ? style?.edge || '#7ca7a0' : style?.face || '#36575f'; context.lineWidth = Math.max(1, arch[0].scale * 4);
        context.beginPath(); ringPath(arch, true); context.stroke();
      }
      for (let offset = 8; offset < length; offset += 18) {
        const z = entity.z + offset;
        if (z < NEAR || z > FAR) continue;
        for (const lane of [-.6, 2.6]) {
          const p = project(lane, z), y = p.y - actorHeight * .95 * p.scale;
          context.fillStyle = style?.light || '#dfbc70'; context.fillRect(p.x - p.scale * 2, y, p.scale * 4, actorHeight * .14 * p.scale);
        }
      }
      context.restore();
    }
    function travelHaze(passage) {
      return 1 - smooth((54 - (passage.z + passage.length)) / 56);
    }
    const interiorFogDepth = 30;
    function paintInteriorFog(passage, end) {
      const alpha = smooth(-passage.z / 12) * smooth((end - interiorFogDepth) / 18);
      if (alpha <= 0) return;
      const style = passage.mapId ? getMap(passage.mapId) : map;
      const arch = tunnelRing(interiorFogDepth, style);
      if (!interiorFog || interiorFogStyle !== style) {
        interiorFogStyle = style;
        const tint = style?.fog || '#355b60';
        interiorFog = context.createLinearGradient(0, arch[2].y, 0, arch[2].ground);
        interiorFog.addColorStop(0, tint + '12');
        interiorFog.addColorStop(.57, tint + '40');
        interiorFog.addColorStop(.81, tint + '27');
        interiorFog.addColorStop(1, tint + '00');
      }
      context.save();
      context.globalAlpha = alpha;
      context.beginPath(); ringPath(arch);
      context.fillStyle = interiorFog; context.fill();
      context.restore();
    }
    function gate(entity, state) {
      if (entity.z <= NEAR) return;
      const style = entity.mapId ? getMap(entity.mapId) : map;
      const headroom = tunnelHeadroom(style);
      const scene = style?.scene, transit = entity.kind === 'passage';
      if (!entity.resolved && !transit) {
        context.beginPath(); portalPath(entity.z, false, style);
        context.fillStyle = style?.road ? style.dark : '#030a12'; context.fill();
        if (style?.road) {
          const alpha = context.globalAlpha;
          context.globalAlpha = alpha * .68; context.fillStyle = '#030a12'; context.fill();
          context.globalAlpha = alpha;
        }
      }
      const left = project(-2.4, entity.z), right = project(4.4, entity.z), center = project(1, entity.z);
      const unit = actorHeight * center.scale, roofBase = center.y - headroom * unit;
      const crest = profile(style).facade;
      // Footings occupy the same ground plane as the shoulders. Leave the
      // lane openings clear and build the facade up from these foundations.
      for (const side of [-1, 1]) {
        const inner = 1 + side * 1.48, outer = 1 + side * 3.4;
        mesh([[inner,entity.z,0],[outer,entity.z,0],[outer,entity.z-4,0],[inner,entity.z-4,0]], style?.shade || '#28414b');
        mesh([[inner,entity.z,0],[inner,entity.z-4,0],[inner,entity.z-4,.32],[inner,entity.z,.32]], style?.face || '#3c565d');
      }
      const mountainPath = () => {
        context.moveTo(left.x, left.y);
        if (!style?.road) {
          const peak = roofBase - unit * 1.8;
          context.lineTo(left.x, peak + unit); context.lineTo(center.x - laneWidth * center.scale, peak + unit * .2);
          context.lineTo(center.x + laneWidth * .3 * center.scale, peak); context.lineTo(right.x, peak + unit * .95);
        } else {
          crest.forEach((h, i) => context.lineTo(left.x + (right.x - left.x) * i / (crest.length - 1), roofBase - h * unit));
        }
        context.lineTo(right.x, right.y); context.closePath();
      };
      context.save(); context.beginPath(); mountainPath(); portalPath(entity.z, transit, style); context.clip('evenodd');
      const peak = roofBase - unit * (style?.road ? 2.45 : 1.8);
      context.fillStyle = style?.shade || '#28414b'; context.fillRect(0, 0, width, height);
      quad(context, left.x, left.y, left.x, peak, center.x, peak, center.x - laneWidth * center.scale, center.y, style?.face || '#3c565d');
      quad(context, center.x, peak, right.x, peak, right.x, right.y, center.x + laneWidth * .8 * center.scale, center.y, style?.dark || '#1d3440');
      if (!style?.road) {
        line(context, left.x, roofBase - unit * .8, right.x, roofBase - unit * .85, '#526c6d', Math.max(1, center.scale * 3));
      } else {
        const built = scene === 'desert' || scene === 'harbor' || scene === 'neon';
        for (let i = -3; i <= 3; i++) {
          const p = project(1 + i * .78, entity.z);
          const dx = built ? 0 : laneWidth * center.scale * (.21 + i * .04);
          line(context, p.x - dx, peak, p.x + dx, p.y, style.face, Math.max(1, center.scale * 6));
        }
        if (built) {
          line(context, left.x, roofBase - unit * .74, right.x, roofBase - unit * .74, style.edge, Math.max(1, center.scale * 3));
          line(context, left.x, roofBase - unit * .46, right.x, roofBase - unit * .46, style.mark, Math.max(1, center.scale * 2));
          for (const side of [-1, 1]) {
            const x = center.x + side * laneWidth * center.scale * 1.97;
            const w = laneWidth * center.scale * (scene === 'desert' ? .32 : .56);
            const y = roofBase + unit * .56;
            context.fillStyle = style.dark; context.fillRect(x - w / 2, y, w, unit * .65);
            for (let i = 0; i < 3; i++) {
              const stripe = y + unit * (.14 + i * .16);
              line(context, x - w * .35, stripe, x + w * .35, stripe, style.light, Math.max(1, center.scale * 2));
            }
          }
        } else {
          for (const side of [-1, 1]) {
            const x = center.x + side * laneWidth * center.scale * 1.94;
            const w = laneWidth * center.scale * .76;
            if (scene === 'forest') {
              polygon(context, [x-w*.63,center.y,x-w*.3,roofBase-unit*.3,x-w*.08,roofBase-unit*1.12,x+w*.16,roofBase-unit*.32,x+w*.55,center.y], '#344936');
              line(context, x-w*.14, center.y, x-w*.06, roofBase-unit*.93, style.mark, Math.max(1, center.scale * 4));
            } else {
              const color = scene === 'summit' ? style.light : style.edge;
              polygon(context, [x-w*.57,center.y-unit*.75,x-w*.16,roofBase-unit*.49,x+w*.32,roofBase-unit*.83,x+w*.04,roofBase+unit*.33,x+w*.42,roofBase+unit*.57], color);
            }
          }
        }
      }
      context.restore();
      if (transit) {
        context.beginPath(); portalPath(entity.z, true, style, true);
        context.strokeStyle = style?.edge || '#7ca7a0'; context.lineWidth = Math.max(2, center.scale * 7); context.stroke();
        return;
      }
      for (let lane = 0; lane < 3; lane++) {
        const p = project(lane, entity.z), w = laneWidth * .9 * p.scale, h = actorHeight * headroom * p.scale;
        const x = p.x - w / 2, y = p.y - h, rim = Math.max(2, w * .085);
        context.strokeStyle = style?.face || '#405861'; context.lineWidth = rim * 1.5;
        context.beginPath(); archPath(x, y, w, p.y, scene, true); context.stroke();
        context.strokeStyle = entity.resolved && state.feedback?.chosenLane === lane ? state.feedback.correct ? '#81f6a5' : '#fa8278' : laneColors[lane];
        context.lineWidth = Math.max(1, rim * .25); context.stroke();
      }
    }
    function limb(ax, ay, bx, by, cx, cy, color, thickness) {
      context.strokeStyle = color; context.lineWidth = thickness; context.lineCap = 'round'; context.lineJoin = 'round';
      context.beginPath(); context.moveTo(ax, ay); context.lineTo(bx, by); context.lineTo(cx, cy); context.stroke();
      // A narrow lit face gives limbs volume without meshes or blur passes.
      const alpha = context.globalAlpha, offset = thickness * .17;
      context.globalAlpha = alpha * .16; context.strokeStyle = '#d3e8d6'; context.lineWidth = thickness * .24;
      context.beginPath(); context.moveTo(ax - offset, ay); context.lineTo(bx - offset, by); context.lineTo(cx - offset, cy); context.stroke();
      context.globalAlpha = alpha;
    }
    function head(x, y, radius) {
      context.fillStyle = '#d8a579'; context.beginPath(); context.arc(x, y, radius, 0, Math.PI * 2); context.fill();
      context.fillStyle = '#b88059'; context.beginPath(); context.arc(x, y, radius, -Math.PI / 2, Math.PI / 2);
      context.quadraticCurveTo(x + radius * .24, y, x, y - radius); context.fill();
      context.fillStyle = '#edbf8b'; context.beginPath(); context.ellipse(x - radius * .44, y - radius * .08, radius * .2, radius * .58, -.12, 0, Math.PI * 2); context.fill();
    }
    function cameraAndLanding(state, delta) {
      const target = clamp(Number(state.lane) || 0, 0, 2), previousLane = visualLane;
      visualLane += (target - visualLane) * (1 - Math.exp(-delta / 72));
      const pose = root.LootLinguaRunnerEngine.getPose(state);
      const airborne = pose.action === 'jump' || pose.action === 'fall';
      const landed = lastJump && !airborne && !state.impact;
      if (landed) {
        landingAt = state.elapsed;
        if (!reducedMotion?.matches) for (const particle of dust) { particle.age = 0; particle.lane = visualLane; particle.floor = pose.floor; }
      }
      lastJump = airborne;
      if (reducedMotion?.matches) { cameraLane = cameraY = cameraRoll = laneLean = 0; for (const particle of dust) particle.age = 1; return; }
      cameraLane += ((visualLane - 1) * .35 - cameraLane) * (1 - Math.exp(-delta / 155));
      const landing = Math.max(0, 1 - (state.elapsed - landingAt) / 130);
      cameraY += (pose.lift * actorHeight * .14 + landing * actorHeight * .04 - cameraY) * (1 - Math.exp(-delta / 100));
      const velocity = delta > 0 ? (visualLane - previousLane) * 16.67 / delta : 0;
      cameraRoll += (clamp(-velocity * .12, -.016, .016) - cameraRoll) * (1 - Math.exp(-delta / 95));
      laneLean += (clamp(-velocity * 1.4, -.20, .20) - laneLean) * (1 - Math.exp(-delta / 65));
      for (const particle of dust) particle.age += delta / 1000;
    }
    function landingDust() {
      if (reducedMotion?.matches) return;
      for (const particle of dust) {
        const t = particle.age / .32;
        if (t >= 1 || t < 0) continue;
        const p = project(particle.lane + particle.side * particle.spread * (1 + t * 3), -t * 3.2);
        context.globalAlpha = (1 - t) * .22;
        context.fillStyle = map?.scene === 'summit' ? '#c9e3e9' : map?.mark || '#c3a77c';
        context.beginPath(); context.ellipse(p.x, p.y - particle.floor * actorHeight * p.scale, actorHeight * (.025 + t * .045), actorHeight * (.014 + t * .02), 0, 0, Math.PI * 2); context.fill();
      }
      context.globalAlpha = 1;
    }
    function actor(state, delta) {
      const p = project(visualLane, 0), h = actorHeight, phase = (Number(state.distance) || 0) * 1.55;
      const pose = root.LootLinguaRunnerEngine.getPose(state);
      if(wasSliding&&pose.action==='run')crouchReleaseAt=state.elapsed;
      wasSliding=pose.action==='slide';
      const jumping = pose.action === 'jump' || pose.action === 'fall', sliding = pose.action === 'slide';
      const elevation = pose.feet * h;
      const sway = jumping || sliding ? 0 : -Math.abs(Math.sin(phase)) * h * .025;
      shadow(p.x, p.y - pose.floor * h + h * .025, h * (sliding ? .34 : .25) * (1 - pose.lift * .18), h * .065, .4 - pose.lift * .18);
      context.save(); context.translate(p.x, p.y - elevation + sway);
      if (!reducedMotion?.matches) {
        const launch = jumping ? Math.sin(Math.PI * Math.min(1, pose.fraction / .34)) * (pose.fraction < .34 ? 1 : 0) : 0;
        const landing = Math.max(0, 1 - (state.elapsed - landingAt) / 150);
        context.rotate(laneLean);
        context.scale(1 - launch * .025 + landing * .05, 1 + launch * .065 - landing * .075);
      }
      const impact = state.impact, age = impact ? state.elapsed - impact.startedAt : Infinity;
      if (impact && age < 320) {
        const kick = Math.sin(Math.PI * clamp(age / 320, 0, 1));
        context.translate((impact.kind === 'side' ? -impact.direction : 0) * h * .14 * kick, h * .045 * kick);
        context.rotate((impact.kind === 'side' ? -impact.direction * .2 : -.13) * kick);
        if (impact.kind === 'hit' && age < 140) context.scale(1.07, .9);
      }
      if ((!impact || state.elapsed > impact.freezeUntil) && Number(state.invulnerableUntil) > Number(state.elapsed) && Math.floor(activeTime / 80) % 2) context.globalAlpha = .58;
      const recovery=1-(state.elapsed-crouchReleaseAt)/110;
      drawCharacter(state, h, phase, pose.action==='run'&&recovery>0?{...pose,action:'recover',tuck:smooth(recovery)}:pose);
      context.restore();
    }
    function drawCharacter(state, h, phase, pose) {
      const catalog = root.LootLinguaRunnerCharacters;
      const character = catalog?.get(state.characterId);
      if (['slide','fall','recover'].includes(pose.action) && catalog?.drawTumble) catalog.drawTumble(context, character, h, pose);
      else if (character && character.id !== 'explorer') catalog.draw(context, character, h, phase, pose);
      else drawExplorer(state, h, phase, pose);
    }
    function portrait(character) {
      if (destroyed) return;
      const x = width / 2, y = height * .85, h = height * .64;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      context.globalAlpha = 1;
      context.lineCap = 'butt';
      const backdrop = context.createRadialGradient(x, height * .5, 0, x, height * .5, width * .48);
      backdrop.addColorStop(0, character.accent + '42');
      backdrop.addColorStop(1, '#091923');
      context.fillStyle = '#091923'; context.fillRect(0, 0, width, height);
      context.fillStyle = backdrop; context.fillRect(0, 0, width, height);
      context.strokeStyle = character.accent + '45'; context.lineWidth = 1;
      for (const radius of [height * .36, height * .42]) {
        context.beginPath(); context.arc(x, height * .49, radius, 0, Math.PI * 2); context.stroke();
      }
      context.fillStyle = '#122d39'; context.beginPath();
      context.ellipse(x, y + h * .05, h * .52, h * .095, 0, 0, Math.PI * 2); context.fill();
      context.strokeStyle = character.accent + '8c'; context.stroke();
      shadow(x, y + h * .03, h * .31, h * .065, .64);
      context.save(); context.translate(x, y);
      drawCharacter({ characterId: character.id }, h, .24, { action: 'run', fraction: 0 });
      context.restore();
    }
    function drawExplorer(state, h, phase, pose) {
      const jumping = pose.action === 'jump', sliding = pose.action === 'slide';
      if (sliding) {
        // One leg extends toward the camera while the other stays folded.
        // All visual points remain within the shared .43-body crouch height.
        const settle = Math.min(1, Math.max(0, (state.elapsed - state.actionStartedAt) / 100));
        const tuck = h * (.025 + settle * .025);
        limb(-h * .06, -h * .15, -h * .11, -h * .075, -h * .12, 0, '#173d51', h * .12);
        limb(h * .065, -h * .15, h * .12, -h * .11, h * .13, -tuck, '#244d5e', h * .12);
        line(context, -h * .17, 0, -h * .07, 0, '#dbbe85', h * .055);
        line(context, h * .08, -tuck, h * .18, -tuck, '#dbbe85', h * .055);
        quad(context, -h * .17, -h * .27, h * .13, -h * .29, h * .18, -h * .13, -h * .15, -h * .12, '#317e80');
        quad(context, -h * .17, -h * .27, -h * .11, -h * .29, -h * .08, -h * .13, -h * .15, -h * .12, '#4a9390');
        quad(context, h * .13, -h * .29, h * .18, -h * .13, h * .12, -h * .12, h * .08, -h * .28, '#20565f');
        quad(context, -h * .09, -h * .29, h * .065, -h * .31, h * .11, -h * .17, -h * .07, -h * .15, '#0e2c3a');
        context.fillStyle = '#234b58'; rounded(context, -h * .085, -h * .28, h * .16, h * .12, h * .025); context.fill();
        line(context, -h * .07, -h * .27, h * .055, -h * .27, '#c5a46d', h * .016);
        quad(context, -h * .005, -h * .255, h * .025, -h * .22, -h * .005, -h * .19, -h * .035, -h * .22, '#f1c879');
        for (const side of [-1, 1]) limb(side * h * .16, -h * .24, side * h * .22, -h * .135, side * h * .2, -h * .065, '#d2a077', h * .07);
        head(h * .015, -h * .325, h * .095);
        context.fillStyle = '#284551'; context.beginPath(); context.arc(h * .015, -h * .335, h * .09, Math.PI, Math.PI * 2); context.fill();
        context.fillStyle = '#3f5c65'; context.beginPath(); context.ellipse(0, -h * .38, h * .055, h * .025, -.1, 0, Math.PI * 2); context.fill();
        line(context, -h * .07, -h * .325, h * .1, -h * .325, '#f4ca7a', h * .03);
      } else {
        const stride = Math.sin(phase);
        const tuck = jumping ? Math.sin(Math.PI * pose.fraction) : 0;
        const armRaise = jumping ? Math.sin(Math.PI * pose.fraction ** .7) : 0;
        // Viewed from behind: feet cycle in depth/height, never sweep sideways.
        for (const side of [-1, 1]) {
          const swing = stride * side, x = side * h * .09;
          const kneeY = -h * (.17 + (jumping ? tuck * (.11 + side * .035) : Math.max(0, swing) * .08));
          const footY = -h * (jumping ? tuck * (.16 + side * .055) : Math.max(0, swing) * .2);
          limb(x, -h * .34, x + side * h * (.018 + tuck * .045), kneeY, x - side * h * tuck * .035, footY, side < 0 ? '#173747' : '#285366', h * .125);
          const shoeX = x - side * h * tuck * .035;
          line(context, shoeX - h * .045, footY, shoeX + h * .045, footY, '#dbbe85', h * .065);
        }
        for (const side of [-1, 1]) {
          const swing = jumping ? 0 : -side * stride;
          limb(side * h * .19, -h * .68, side * h * (.27 + armRaise * .06), -h * (.47 + swing * .08 + armRaise * .18),
            side * h * (.2 + armRaise * .08), -h * (.35 + swing * .1 + armRaise * .44), '#d9ab7c', h * .09);
        }
        // Teal explorer jacket, brass belt and a small geometric loot backpack.
        context.fillStyle = '#2b7478'; rounded(context, -h * .2, -h * .76, h * .4, h * .45, h * .08); context.fill();
        quad(context, -h * .19, -h * .69, -h * .11, -h * .75, -h * .1, -h * .34, -h * .19, -h * .38, '#448f8d');
        quad(context, h * .12, -h * .75, h * .2, -h * .68, h * .19, -h * .36, h * .12, -h * .33, '#20555e');
        quad(context, -h * .12, -h * .68, -h * .085, -h * .715, h * .155, -h * .715, h * .12, -h * .68, '#3c6570');
        quad(context, h * .12, -h * .68, h * .155, -h * .715, h * .155, -h * .445, h * .12, -h * .41, '#0d2b39');
        context.fillStyle = '#143d4c'; rounded(context, -h * .12, -h * .68, h * .24, h * .27, h * .04); context.fill();
        context.strokeStyle = '#c5a46d'; context.lineWidth = h * .025; context.stroke();
        context.fillStyle = '#f1c879'; context.beginPath(); context.moveTo(0, -h * .62); context.lineTo(h * .055, -h * .55); context.lineTo(0, -h * .48); context.lineTo(-h * .055, -h * .55); context.fill();
        line(context, -h * .18, -h * .34, h * .18, -h * .34, '#cfa76a', h * .045);
        head(0, -h * .875, h * .12);
        context.fillStyle = '#284551'; context.beginPath(); context.arc(0, -h * .9, h * .122, Math.PI * .86, Math.PI * 2.14); context.fill();
        context.fillStyle = '#3f5c65'; context.beginPath(); context.ellipse(-h * .025, -h * .95, h * .075, h * .035, -.12, 0, Math.PI * 2); context.fill();
        line(context, -h * .11, -h * .87, h * .11, -h * .87, '#e6bd6c', h * .035);
        // A short scarf trails toward the camera; its flap never obscures lanes.
        quad(context, -h * .11, -h * .76, -h * .03, -h * .74, -h * (.12 + .035 * Math.sin(phase * .7)), -h * .58, -h * .18, -h * .62, '#edbd65');
      }
    }
    function opacity(entity, elapsed) {
      const span = (entity.length || 0) + (entity.obstacleType === 'train' ? VEHICLE_EXIT : 0);
      const vehicle = entity.obstacleType === 'train';
      const birth = !vehicle && Number.isFinite(entity.bornAt) ? clamp((elapsed - entity.bornAt) / 260, 0, 1) : 1;
      const spawn = root.LootLinguaRunnerEngine.constants.SPAWN_Z;
      // Vehicle faces become fully opaque within the distant fog strip,
      // before approaching the visible road; no see-through roof or sides.
      const progress = clamp((spawn - entity.z) / (vehicle ? 6 : map?.road ? 38 : 34), 0, 1);
      // Zero visibility at allocation, with a zero-slope reveal driven by
      // distance, not an observable timed fade at the spawn plane.
      const reveal = entity.kind === 'gate' ? clamp((FAR - entity.z) / 10, 0, 1) : progress * progress * (3 - 2 * progress);
      return birth * reveal * clamp((entity.z + span - NEAR) / 3, 0, 1);
    }
    function inViewport(entity) {
      const vehicle = entity.obstacleType === 'train';
      const span = (entity.length || 0) + (vehicle ? VEHICLE_EXIT : 0);
      const a = project(entity.lane ?? 1, entity.z), b = project(entity.lane ?? 1, entity.z + span);
      const half = laneWidth * (entity.kind === 'gate' ? 3.5 : .65);
      const body = entity.kind === 'gate' ? ground - horizon + actorHeight * 2.6 : actorHeight * (entity.kind === 'coin' ? (entity.height ?? .44) + .2 : 1.9);
      return Math.max(a.x + half * a.scale, b.x + half * b.scale) >= 0 &&
        Math.min(a.x - half * a.scale, b.x - half * b.scale) <= width &&
        Math.min(a.y - body * a.scale, b.y - body * b.scale) <= height && Math.max(a.y, b.y) >= 0;
    }
    function draw(input = {}) {
      if (destroyed) return metrics;
      const state = input.engine || input;
      distance = Math.max(0, Number(state.distance) || 0);
      const nextMap = getMap(state.mapId);
      if (nextMap !== map) {
        map = nextMap;
        mapOrigin = distance;
        cacheScene();
      }
      const corridor = state.mapTunnel;
      const tunnel = state.gate || corridor || (state.entities || []).find(item => item.kind === 'gate' && item.active !== false);
      const tunnelEnd = tunnel ? tunnel.z + (tunnel.length || 42) : NEAR;
      if (tunnel) lastTunnelExit = distance + Math.max(0, tunnelEnd - NEAR);
      const travelled = Math.max(0, distance - mapOrigin);
      const section = Math.floor(travelled / 310);
      const progress = (travelled % 310 - 90) / 135;
      const pulse = progress > 0 && progress < 1 ? Math.sin(progress * Math.PI) ** 2 : 0;
      // Leave straight stretches between bends and rises, and lead into
      // each portal along a level road without changing lane coordinates.
      const clearance = tunnel ? smooth((tunnel.z - 22) / 42) : smooth((distance - lastTunnelExit) / 30);
      const tilt = reducedMotion?.matches ? 0 : pulse * clearance;
      const direction = section % 4 < 2 ? 1 : -1;
      curve = section % 2 === 0 ? (map?.curve || 0) * tilt * direction : 0;
      climb = section % 2 === 1 ? (map?.climb || 0) * tilt * direction : 0;
      const elapsed = Number(state.elapsed) || 0;
      const delta = lastElapsed === null ? 16 : clamp(elapsed - lastElapsed, 0, 80);
      if (lastElapsed === null || elapsed < lastElapsed) visualLane = clamp(Number(state.lane) || 0, 0, 2);
      lastElapsed = elapsed; activeTime += delta; cameraAndLanding(state, delta);
      context.setTransform(dpr, 0, 0, dpr, 0, 0); context.globalAlpha = 1;
      const overscan = Math.max(4, Math.abs(cameraLane * laneWidth * .12) + height * Math.abs(cameraRoll), Math.abs(cameraY) + width * Math.abs(cameraRoll));
      context.save(); context.translate(width / 2, height * .5); context.rotate(cameraRoll); context.translate(-width / 2, -height * .5);
      context.drawImage(background, 0, 0, background.width, background.height, -overscan - cameraLane * laneWidth * .12, -overscan + cameraY * .06, width + overscan * 2, height + overscan * 2);
      road(distance); environment(distance);
      const inside = tunnel && tunnel.z <= 0;
      const paintFog = () => {
        context.fillStyle = horizonFog;
        context.fillRect(0, horizon - height * .05, width, height * .21);
      };
      const passage = tunnel && tunnel.z <= FAR && tunnelEnd > NEAR ? tunnel : null;
      if (inside) paintFog();
      ordered.length = vehicles.length = 0; metrics.drawn = 0; metrics.culled = 0; metrics.foreground = 0;
      for (const entity of state.entities || []) {
        if (!entity || entity.active === false || entity.z + (entity.length || 0) + (entity.obstacleType === 'train' ? VEHICLE_EXIT : 0) < NEAR || entity.z > FAR || entity.collected || entity.hit || !inViewport(entity)) { metrics.culled++; continue; }
        ordered.push(entity);
        if (entity.obstacleType === 'train') vehicles.push(entity);
      }
      ordered.sort(byDepth);
      const readingGate = passage?.kind === 'gate' && !passage.resolved ? passage : null;
      const tunnelAlpha = passage?.kind === 'passage' ? clamp((96 - passage.z) / 17, 0, 1) : passage ? opacity(passage, elapsed) : 0;
      if (passage) { context.globalAlpha = tunnelAlpha; tunnelFloor(passage); tunnelInterior(passage); context.globalAlpha = 1; }
      const pose = root.LootLinguaRunnerEngine.getPose(state);
      const inFront = entity => entity.kind === 'obstacle' && entity.obstacleType !== 'train' && entity.z < 0 && (entity.obstacleType !== 'overhead' || pose.floor < .88);
      const drawEntity = entity => {
        if (readingGate && entity !== readingGate && entity.z > readingGate.z) { metrics.culled++; return; }
        if (entity.kind === 'gate' || inFront(entity)) return;
        const exitReveal = passage?.destination && entity.z >= tunnelEnd ? 1 - travelHaze(passage) : 1;
        const alpha = opacity(entity, elapsed) * exitReveal;
        if (alpha <= 0) { metrics.culled++; return; }
        context.save(); clipToTunnel(entity, passage);
        context.globalAlpha = alpha;
        const p = project(entity.lane ?? 1, entity.z);
        if (entity.kind === 'chest') chest(entity,p,elapsed);
        else if (entity.kind === 'coin') coin(entity, p, elapsed);
        else obstacle(entity, p, false, passage?.destination && entity.z < tunnelEnd ? getMap(passage.mapId) : map);
        context.restore();
        metrics.drawn++;
      };
      let interiorFogPending = inside && passage;
      for (const entity of ordered) {
        if (interiorFogPending && entity.z < interiorFogDepth) {
          paintInteriorFog(passage, tunnelEnd);
          interiorFogPending = false;
        }
        if (!passage || entity.z >= passage.z) drawEntity(entity);
      }
      if (interiorFogPending) paintInteriorFog(passage, tunnelEnd);
      context.globalAlpha = 1;
      // One cached gradient softens distant births without hiding the road's
      // nearby hazards. The tunnel facade stays opaque in front of this haze.
      if (!inside) paintFog();
      if (passage) { context.globalAlpha = tunnelAlpha; gate(passage, state); metrics.drawn++; }
      context.globalAlpha = 1;
      if (passage) for (const entity of ordered) if (entity.z < passage.z) drawEntity(entity);
      landingDust(); actor(state, delta); pickupSparkles(state);
      // The vehicle supports the feet, so it stays behind the actor. A beam
      // already passed by the feet is in front of the crouched body instead.
      for (const entity of ordered) {
        if (!inFront(entity)) continue;
        context.save(); clipToTunnel(entity, passage);
        context.globalAlpha = opacity(entity, elapsed);
        obstacle(entity, project(entity.lane, entity.z), true); metrics.drawn++; metrics.foreground++;
        context.restore();
      }
      context.globalAlpha = 1;
      // Soft foreground vignette keeps HUD text in the DOM readable.
      context.fillStyle = 'rgba(3,12,20,.12)'; context.fillRect(0, 0, width, height * .12);
      context.restore();
      return metrics;
    }
    function destroy() {
      if (destroyed) return;
      destroyed = true; vehicleModels.clear(); ordered.length = vehicles.length = clipBuffer.length = clipIntersections.length = 0;
      if (scenerySprite) scenerySprite.width = scenerySprite.height = 1; scenerySprite = null;
      if (coinFace) coinFace.width = coinFace.height = 1; coinFace = null;
      background.width = background.height = 1;
      context.clearRect(0, 0, canvas.width, canvas.height);
      if (!options.keepCanvasSize || !canvas.isConnected) canvas.width = canvas.height = 1;
    }
    function setQuality(value) {
      const next = Math.max(.8, Math.min(1, value));
      if (destroyed || Math.abs(next - resolution) < .01) return false;
      resolution = next; resize(width, height); return true;
    }
    function diagnostics() {
      return { ...metrics, resolution, destroyed, modelsBuilt, vehicleModels: vehicleModels.size, cameraLane, cameraRoll, actorHeight,
        bitmapBytes: (canvas.width * canvas.height + background.width * background.height + (scenerySprite ? scenerySprite.width * scenerySprite.height : 0) + (coinFace ? coinFace.width * coinFace.height : 0)) * 4 };
    }
    resize(options.width || 1, options.height || 1);
    return Object.freeze({ resize, draw, portrait, project, destroy, setQuality, diagnostics });
  }
  root.LootLinguaRunnerRenderer = Object.freeze({ createRenderer, FAR, laneColors, palette });
})(window);
