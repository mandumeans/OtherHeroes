/**
 * Other Heroes (그 외의 영웅들) — Stage 2 Abyssal Dungeon Pure Engine (`src/abyss-engine.js`)
 * Contract-aligned with `src/types.js` (`GAME_MODES.ABYSS_DUNGEON`, `STAGE2_CONTRACT`).
 *  - Procedural varied 18x18 floors (B1F~B4F) with BFS-verified 100% connectivity
 *  - Floor-specific hazards (B1F pillars, B2F water channels, B3F lava fissures, B4F citadel)
 *  - Trap tiles (SPIKE / CURSE) with automatic SCOUT (실반) disarm & broadcast
 *  - 3-hero squad formation (Tank leads, Healer rear Slot 2) + leader handoff on death
 *  - Real-time `lastAbyssFx` VFX events (companion bolts, heal waves, synergy bursts,
 *    stairs unseal beams, trap trigger/disarm alerts)
 *  - B3F 3v3 Rival Faction Clash & B5F Abyss Dragon Allied Raid (Head vs Tail)
 * Zero-CORS UMD: Safe in Browser (`file://`) and Node.js (`require`).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesAbyssEngine = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesAbyssEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var MAP_W = 18;
  var MAP_H = 18;

  // Reuse tileset_clean frame IDs: 2=MOUNTAIN(Wall), 5=RUINS(Floor), 4=WATER, 3=WASTELAND(Lava), 6=SHRINE(Treasure), 7=HEALING_SPRING, 14=BOSS_DUNGEON(Stairs)
  var TILE = Object.freeze({
    WALL: 2,
    FLOOR: 5,
    WATER: 4,
    LAVA: 3,
    TREASURE: 6,
    SPRING: 7,
    STAIRS: 14
  });

  function getCoreTypes() {
    if (root && root.OtherHeroesTypes) return root.OtherHeroesTypes;
    if (typeof require === 'function') {
      try { return require('./types.js'); } catch (e) { return null; }
    }
    return null;
  }

  function getAbyssMode() {
    var CT = getCoreTypes();
    return (CT && CT.GAME_MODES && CT.GAME_MODES.ABYSS_DUNGEON) ? CT.GAME_MODES.ABYSS_DUNGEON : 'ABYSS_DUNGEON';
  }

  function getAbyssTypes() {
    if (root && root.OtherHeroesAbyssTypes) return root.OtherHeroesAbyssTypes;
    if (typeof require === 'function') {
      try { return require('./abyss-types.js'); } catch (e) { return null; }
    }
    return null;
  }

  function clamp(v, min, max) {
    var n = Number(v);
    if (!Number.isFinite(n)) return min;
    return Math.max(min, Math.min(max, Math.trunc(n)));
  }

  function makeRng(seed) {
    var s = (Number(seed) || 20260707) >>> 0;
    return function () {
      s = (s * 1664525 + 1013904223) >>> 0;
      return s / 4294967296;
    };
  }

  function buildUnit(heroDef, x, y, isLeader) {
    var AT = getAbyssTypes();
    var combatRole = (AT && AT.ROLE_COMBAT_MAP && AT.ROLE_COMBAT_MAP[heroDef.role]) || 'GUARDIAN';
    return {
      id: heroDef.id,
      classId: heroDef.id,
      name: heroDef.name,
      fullName: heroDef.name + ' (' + heroDef.title + ')',
      className: heroDef.title,
      role: heroDef.role,
      icon: heroDef.icon,
      spriteFrame: heroDef.spriteFrame,
      abyssFrame: typeof heroDef.abyssFrame === 'number' ? heroDef.abyssFrame : undefined,
      atk: heroDef.atk,
      hp: heroDef.maxHp,
      maxHp: heroDef.maxHp,
      armor: heroDef.maxArmor,
      maxArmor: heroDef.maxArmor,
      x: x,
      y: y,
      alive: true,
      isPlayer: Boolean(isLeader),
      level: 1,
      xp: 0,
      gold: 80,
      potions: 3,
      maxPotions: 5,
      notoriety: 0,
      xpToNext: 50,
      combatRole: combatRole,
      heroPower: null,
      heroPowerCooldown: 0,
      powerCooldown: 0,
      equipments: [],
      spiritRelics: []
    };
  }

  function isCellWalkable(grid, x, y) {
    if (x < 1 || x >= MAP_W - 1 || y < 1 || y >= MAP_H - 1) return false;
    return grid[y][x].tileId !== TILE.WALL;
  }

  function carveRect(grid, x0, y0, w, h, tid) {
    var tileId = tid !== undefined ? tid : TILE.FLOOR;
    for (var yy = y0; yy < y0 + h; yy++) {
      for (var xx = x0; xx < x0 + w; xx++) {
        if (xx > 0 && xx < MAP_W - 1 && yy > 0 && yy < MAP_H - 1) {
          grid[yy][xx].tileId = tileId;
        }
      }
    }
  }

  function carveCorridorL(grid, ax, ay, bx, by, width) {
    var w = width || 1;
    var x = ax;
    var y = ay;
    while (x !== bx) {
      carveRect(grid, x, y, 1, w, TILE.FLOOR);
      x += (bx > x ? 1 : -1);
    }
    while (y !== by) {
      carveRect(grid, x, y, w, 1, TILE.FLOOR);
      y += (by > y ? 1 : -1);
    }
    carveRect(grid, bx, by, 1, 1, TILE.FLOOR);
  }

  function bfsReachable(grid, start) {
    var visited = {};
    var queue = [{ x: start.x, y: start.y }];
    visited[start.x + ',' + start.y] = true;
    var head = 0;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length) {
      var cur = queue[head++];
      for (var d = 0; d < dirs.length; d++) {
        var nx = cur.x + dirs[d][0];
        var ny = cur.y + dirs[d][1];
        var key = nx + ',' + ny;
        if (!visited[key] && isCellWalkable(grid, nx, ny)) {
          visited[key] = true;
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return visited;
  }

  function placeFloorTraps(grid, floor, rng, forbiddenKeys) {
    var count = 3 + Math.min(3, floor);
    var candidates = [];
    for (var y = 2; y < MAP_H - 2; y++) {
      for (var x = 2; x < MAP_W - 2; x++) {
        if (grid[y][x].tileId !== TILE.FLOOR) continue;
        if (forbiddenKeys[x + ',' + y]) continue;
        // Prefer corridors / doorways / outer room edges
        var wallN = 0;
        if (grid[y - 1][x].tileId === TILE.WALL) wallN++;
        if (grid[y + 1][x].tileId === TILE.WALL) wallN++;
        if (grid[y][x - 1].tileId === TILE.WALL) wallN++;
        if (grid[y][x + 1].tileId === TILE.WALL) wallN++;
        if (wallN >= 1 && wallN <= 2) {
          candidates.push({ x: x, y: y, w: 2 });
        } else if (wallN === 0) {
          candidates.push({ x: x, y: y, w: 1 });
        }
      }
    }

    var placed = 0;
    var used = {};
    var guard = 0;
    while (placed < count && candidates.length > 0 && guard < 100) {
      guard++;
      var idx = Math.floor(rng() * candidates.length);
      var c = candidates.splice(idx, 1)[0];
      var key = c.x + ',' + c.y;
      if (used[key] || forbiddenKeys[key]) continue;
      // Avoid clustering traps orthogonally next to each other
      var adj = false;
      for (var dy = -1; dy <= 1; dy++) {
        for (var dx = -1; dx <= 1; dx++) {
          if (used[(c.x + dx) + ',' + (c.y + dy)]) { adj = true; break; }
        }
      }
      if (adj) continue;
      used[key] = true;
      var tType = (rng() < (floor >= 3 ? 0.52 : 0.35)) ? 'CURSE' : 'SPIKE';
      grid[c.y][c.x].trap = {
        type: tType,
        triggered: false,
        disarmed: false,
        damage: 4 + floor * 2
      };
      placed++;
    }
  }

  function generateFloorGrid(floor, rng) {
    var grid = [];
    for (var y = 0; y < MAP_H; y++) {
      var row = [];
      for (var x = 0; x < MAP_W; x++) {
        row.push({ tileId: TILE.WALL, fog: 0, footprintTurn: 0, trap: null });
      }
      grid.push(row);
    }

    if (floor === 5) {
      // B5F Grand Boss Arena (Abyss Dragon Lair)
      carveRect(grid, 2, 2, 14, 14, TILE.FLOOR);
      // Corner lava braziers / obsidian pillars for visual grandeur
      grid[2][2].tileId = TILE.LAVA;
      grid[2][15].tileId = TILE.LAVA;
      grid[15][2].tileId = TILE.LAVA;
      grid[15][15].tileId = TILE.LAVA;
      grid[5][5].tileId = TILE.WALL;
      grid[5][12].tileId = TILE.WALL;
      grid[12][5].tileId = TILE.WALL;
      grid[12][12].tileId = TILE.WALL;
      grid[3][3].tileId = TILE.SPRING;
      grid[14][14].tileId = TILE.SPRING;
      return {
        grid: grid,
        spawn: { x: 4, y: 9 },
        stairs: null,
        plaza: { x: 9, y: 9 },
        bossPos: { x: 9, y: 9 },
        allySpawn: { x: 14, y: 9 },
        treasure: null,
        spring: { x: 3, y: 3 },
        gatekeeperPos: null,
        monsterSpots: []
      };
    }

    // Seed + floor varied 5-room procedural dungeon layout
    var randInt = function (min, max) {
      return min + Math.floor(rng() * (max - min + 1));
    };

    var tlW = randInt(4, 5);
    var tlH = randInt(4, 5);
    var tlX = randInt(1, 2);
    var tlY = randInt(1, 2);

    var trW = randInt(4, 5);
    var trH = randInt(4, 5);
    var trX = randInt(11, MAP_W - 1 - trW);
    var trY = randInt(1, 2);

    var blW = randInt(4, 5);
    var blH = randInt(4, 5);
    var blX = randInt(1, 2);
    var blY = randInt(11, MAP_H - 1 - blH);

    var brW = randInt(4, 5);
    var brH = randInt(4, 5);
    var brX = randInt(11, MAP_W - 1 - brW);
    var brY = randInt(11, MAP_H - 1 - brH);

    // Keep Central Plaza overlapping (7..10, 7..10) so scout event & B3F clash stay consistent
    var pzX = randInt(6, 7);
    var pzY = randInt(6, 7);
    var pzW = randInt(5, 6);
    var pzH = randInt(5, 6);
    if (pzX + pzW < 11) pzW = 11 - pzX;
    if (pzY + pzH < 11) pzH = 11 - pzY;

    carveRect(grid, tlX, tlY, tlW, tlH, TILE.FLOOR);
    carveRect(grid, trX, trY, trW, trH, TILE.FLOOR);
    carveRect(grid, pzX, pzY, pzW, pzH, TILE.FLOOR);
    carveRect(grid, blX, blY, blW, blH, TILE.FLOOR);
    carveRect(grid, brX, brY, brW, brH, TILE.FLOOR);

    // Guarantee (7,6) and (7,7) are walkable for B1F/B2F scout plaza entry
    grid[6][7].tileId = TILE.FLOOR;
    grid[7][7].tileId = TILE.FLOOR;
    grid[8][8].tileId = TILE.FLOOR;
    grid[9][9].tileId = TILE.FLOOR;

    // Room centers
    var cTL = { x: tlX + Math.floor(tlW / 2), y: tlY + Math.floor(tlH / 2) };
    var cTR = { x: trX + Math.floor(trW / 2), y: trY + Math.floor(trH / 2) };
    var cPZ = { x: 8, y: 8 };
    var cBL = { x: blX + Math.floor(blW / 2), y: blY + Math.floor(blH / 2) };
    var cBR = { x: brX + Math.floor(brW / 2), y: brY + Math.floor(brH / 2) };

    // Rotate/swap treasure & spring rooms procedurally across seeds/floors
    var swapTS = rng() < 0.5;
    var treasureRoom = swapTS ? { x: blX, y: blY, w: blW, h: blH } : { x: trX, y: trY, w: trW, h: trH };
    var springRoom = swapTS ? { x: trX, y: trY, w: trW, h: trH } : { x: blX, y: blY, w: blW, h: blH };

    var treasurePos = {
      x: clamp(treasureRoom.x + 1 + randInt(0, Math.max(0, treasureRoom.w - 3)), 1, MAP_W - 2),
      y: clamp(treasureRoom.y + 1 + randInt(0, Math.max(0, treasureRoom.h - 3)), 1, MAP_H - 2)
    };
    var springPos = {
      x: clamp(springRoom.x + 1 + randInt(0, Math.max(0, springRoom.w - 3)), 1, MAP_W - 2),
      y: clamp(springRoom.y + 1 + randInt(0, Math.max(0, springRoom.h - 3)), 1, MAP_H - 2)
    };
    var spawnPos = {
      x: clamp(tlX + Math.min(2, tlW - 2), 2, tlX + tlW - 2),
      y: clamp(tlY + Math.min(2, tlH - 2), 2, tlY + tlH - 2)
    };
    // Ensure companion starting tiles & spawn+1 are walkable
    grid[spawnPos.y][spawnPos.x].tileId = TILE.FLOOR;
    grid[spawnPos.y][spawnPos.x - 1].tileId = TILE.FLOOR;
    grid[spawnPos.y][spawnPos.x + 1].tileId = TILE.FLOOR;
    grid[spawnPos.y - 1][spawnPos.x].tileId = TILE.FLOOR;

    // Stairs & Gatekeeper in bottom-right room with guaranteed left-adjacent walkable tile
    var stairsPos = {
      x: clamp(brX + brW - 1, brX + 2, MAP_W - 2),
      y: clamp(brY + brH - 1, brY + 2, MAP_H - 2)
    };
    var gkPos = {
      x: clamp(stairsPos.x - 1, brX + 1, MAP_W - 3),
      y: clamp(stairsPos.y - 1, brY + 1, MAP_H - 3)
    };
    grid[gkPos.y][gkPos.x].tileId = TILE.FLOOR;
    grid[gkPos.y][gkPos.x - 1].tileId = TILE.FLOOR;

    // Procedural corridors (always connect ring + hub for rich tactical loops)
    var corrW = rng() < 0.55 ? 2 : 1;
    carveCorridorL(grid, cTL.x, cTL.y, cTR.x, cTR.y, corrW);
    carveCorridorL(grid, cTL.x, cTL.y, cBL.x, cBL.y, corrW);
    carveCorridorL(grid, cTR.x, cTR.y, cBR.x, cBR.y, corrW);
    carveCorridorL(grid, cBL.x, cBL.y, cBR.x, cBR.y, corrW);
    carveCorridorL(grid, cTL.x, cTL.y, cPZ.x, cPZ.y, 1);
    carveCorridorL(grid, cPZ.x, cPZ.y, cBR.x, cBR.y, 1);
    if (rng() < 0.65) carveCorridorL(grid, cTR.x, cTR.y, cPZ.x, cPZ.y, 1);
    if (rng() < 0.65) carveCorridorL(grid, cBL.x, cBL.y, cPZ.x, cPZ.y, 1);

    // Optional bonus secret alcove carved off a side wall
    if (rng() < 0.7) {
      var sideX = randInt(7, 9);
      var sideY = rng() < 0.5 ? 2 : 14;
      carveRect(grid, sideX, sideY, 2, 2, TILE.FLOOR);
      carveCorridorL(grid, sideX, sideY, cPZ.x, cPZ.y, 1);
    }

    // Floor-specific environmental features (placed away from POI/spawn/gk/stairs)
    var protectedKeys = {};
    var markProtected = function (px, py, rad) {
      var r = rad || 0;
      for (var dy = -r; dy <= r; dy++) {
        for (var dx = -r; dx <= r; dx++) {
          protectedKeys[(px + dx) + ',' + (py + dy)] = true;
        }
      }
    };
    markProtected(spawnPos.x, spawnPos.y, 1);
    markProtected(stairsPos.x, stairsPos.y, 1);
    markProtected(gkPos.x, gkPos.y, 1);
    markProtected(treasurePos.x, treasurePos.y, 1);
    markProtected(springPos.x, springPos.y, 1);
    markProtected(7, 6, 0);
    markProtected(7, 7, 0);
    // Keep B3F rival plaza spawn row protected
    if (floor === 3) {
      markProtected(8, 9, 0);
      markProtected(9, 9, 0);
      markProtected(10, 9, 0);
    }

    if (floor === 1) {
      // B1F Crypt Pillars in outer plaza corners
      var pillars1 = [[pzX, pzY], [pzX + pzW - 1, pzY], [pzX, pzY + pzH - 1], [pzX + pzW - 1, pzY + pzH - 1]];
      for (var p1 = 0; p1 < pillars1.length; p1++) {
        var pl = pillars1[p1];
        if (!protectedKeys[pl[0] + ',' + pl[1]] && grid[pl[1]] && grid[pl[1]][pl[0]]) {
          grid[pl[1]][pl[0]].tileId = TILE.WALL;
        }
      }
    } else if (floor === 2) {
      // B2F Flooded Aqueduct water channels
      var wSpots = [[pzX + 1, pzY + pzH - 1], [pzX + 2, pzY + pzH - 1], [cTR.x, pzY], [cPZ.x + 1, cPZ.y + 1]];
      for (var wi = 0; wi < wSpots.length; wi++) {
        var ws = wSpots[wi];
        if (!protectedKeys[ws[0] + ',' + ws[1]] && grid[ws[1]] && grid[ws[1]][ws[0]] && grid[ws[1]][ws[0]].tileId === TILE.FLOOR) {
          grid[ws[1]][ws[0]].tileId = TILE.WATER;
        }
      }
    } else if (floor === 3) {
      // B3F Lava Fissures around central clash arena
      var lSpots = [[pzX, pzY + 1], [pzX + pzW - 1, pzY + pzH - 2], [pzX + 1, pzY], [pzX + pzW - 2, pzY + pzH - 1]];
      for (var li = 0; li < lSpots.length; li++) {
        var ls = lSpots[li];
        if (!protectedKeys[ls[0] + ',' + ls[1]] && grid[ls[1]] && grid[ls[1]][ls[0]] && grid[ls[1]][ls[0]].tileId === TILE.FLOOR) {
          grid[ls[1]][ls[0]].tileId = TILE.LAVA;
        }
      }
    } else if (floor === 4) {
      // B4F Abyss Citadel (obsidian pillars + lava edge accents)
      var cSpots = [[pzX, pzY], [pzX + pzW - 1, pzY + pzH - 1]];
      for (var ci = 0; ci < cSpots.length; ci++) {
        var cs = cSpots[ci];
        if (!protectedKeys[cs[0] + ',' + cs[1]] && grid[cs[1]] && grid[cs[1]][cs[0]]) {
          grid[cs[1]][cs[0]].tileId = TILE.WALL;
        }
      }
      var lSpots4 = [[pzX + pzW - 1, pzY], [pzX, pzY + pzH - 1]];
      for (var l4 = 0; l4 < lSpots4.length; l4++) {
        var s4 = lSpots4[l4];
        if (!protectedKeys[s4[0] + ',' + s4[1]] && grid[s4[1]] && grid[s4[1]][s4[0]] && grid[s4[1]][s4[0]].tileId === TILE.FLOOR) {
          grid[s4[1]][s4[0]].tileId = TILE.LAVA;
        }
      }
    }

    // Stamp POIs
    grid[treasurePos.y][treasurePos.x].tileId = TILE.TREASURE;
    grid[springPos.y][springPos.x].tileId = TILE.SPRING;
    grid[stairsPos.y][stairsPos.x].tileId = TILE.STAIRS;
    grid[spawnPos.y][spawnPos.x].tileId = TILE.FLOOR;
    grid[gkPos.y][gkPos.x].tileId = TILE.FLOOR;
    grid[gkPos.y][gkPos.x - 1].tileId = TILE.FLOOR;

    // BFS Connectivity Guarantee: spawn -> plaza -> treasure -> spring -> gatekeeper -> stairs
    var keyPOIs = [cPZ, treasurePos, springPos, gkPos, stairsPos];
    for (var k = 0; k < keyPOIs.length; k++) {
      var reach = bfsReachable(grid, spawnPos);
      var poi = keyPOIs[k];
      if (!reach[poi.x + ',' + poi.y]) {
        carveCorridorL(grid, spawnPos.x, spawnPos.y, poi.x, poi.y, 1);
      }
    }

    // Re-stamp critical POIs in case fallback corridor carved over something
    grid[treasurePos.y][treasurePos.x].tileId = TILE.TREASURE;
    grid[springPos.y][springPos.x].tileId = TILE.SPRING;
    grid[stairsPos.y][stairsPos.x].tileId = TILE.STAIRS;

    // Place traps on walkable floor cells outside protected zones
    placeFloorTraps(grid, floor, rng, protectedKeys);

    // Build 4 varied chaser spawn spots inside non-spawn rooms / plaza
    var monsterSpots = [
      { x: clamp(cPZ.x + randInt(0, 1), pzX, pzX + pzW - 1), y: clamp(cPZ.y + randInt(-1, 0), pzY, pzY + pzH - 1) },
      { x: clamp(cTR.x, 1, MAP_W - 2), y: clamp(cTR.y, 1, MAP_H - 2) },
      { x: clamp(cBL.x, 1, MAP_W - 2), y: clamp(cBL.y, 1, MAP_H - 2) },
      { x: clamp(brX + 1, 1, MAP_W - 2), y: clamp(brY + 1, 1, MAP_H - 2) }
    ];
    for (var ms = 0; ms < monsterSpots.length; ms++) {
      var msp = monsterSpots[ms];
      if (!isCellWalkable(grid, msp.x, msp.y) || (msp.x === stairsPos.x && msp.y === stairsPos.y)) {
        monsterSpots[ms] = { x: cPZ.x, y: cPZ.y };
      }
    }

    return {
      grid: grid,
      spawn: spawnPos,
      stairs: stairsPos,
      plaza: cPZ,
      treasure: treasurePos,
      spring: springPos,
      gatekeeperPos: gkPos,
      monsterSpots: monsterSpots
    };
  }

  function updateFog(state) {
    var leader = state.playerParty[0];
    if (!leader) return;
    for (var y = 0; y < state.height; y++) {
      for (var x = 0; x < state.width; x++) {
        if (state.grid[y][x].fog === 2) state.grid[y][x].fog = 1;
        var dist = Math.max(Math.abs(leader.x - x), Math.abs(leader.y - y));
        if (dist <= 4 || state.floor === 5) {
          state.grid[y][x].fog = 2;
        }
      }
    }
  }

  function spawnFloorEntities(state, layout) {
    var AT = getAbyssTypes();
    var fDef = AT.FLOORS[state.floor - 1] || AT.FLOORS[0];
    state.monsters = [];
    state.stairsPos = layout.stairs ? { x: layout.stairs.x, y: layout.stairs.y } : null;
    state.plazaPos = layout.plaza ? { x: layout.plaza.x, y: layout.plaza.y } : null;

    if (state.floor === 5) {
      state.stairsSealed = false;
      var pPow = state.playerParty.reduce(function (s, u) { return s + u.atk * 3 + u.maxHp; }, 0) + (state.b3ClashOutcome === 'PLAYER_WIN' ? 30 : 0);
      var rPow = state.rivalParty.reduce(function (s, u) { return s + u.atk * 3 + u.maxHp; }, 0) + (state.b3ClashOutcome === 'RIVAL_WIN' ? 30 : 0);
      state.dragonRolePlayer = pPow >= rPow ? 'HEAD' : 'TAIL';
      state.dragonRoleRival = pPow >= rPow ? 'TAIL' : 'HEAD';

      state.monsters.push({
        id: 'abyss_dragon_boss',
        name: '🐉 어비스 드래곤',
        category: 'WORLD_BOSS',
        spriteFrame: 12,
        abyssFrame: 3,
        tier: 5,
        atk: state.dragonRolePlayer === 'HEAD' ? 14 : 11,
        hp: 220,
        maxHp: 220,
        armor: 6,
        maxArmor: 6,
        x: layout.bossPos.x,
        y: layout.bossPos.y,
        alive: true
      });
      for (var ri = 0; ri < state.rivalParty.length; ri++) {
        state.rivalParty[ri].alive = true;
        state.rivalParty[ri].hp = state.rivalParty[ri].maxHp;
        state.rivalParty[ri].x = clamp(layout.allySpawn.x, 1, MAP_W - 2);
        state.rivalParty[ri].y = clamp(layout.allySpawn.y - 1 + ri, 1, MAP_H - 2);
      }
      return;
    }

    // Floor Gatekeeper Mini-Boss (B1F, B2F, B4F) — slain to unseal stairs & earn 3-choice Abyss Relic!
    state.stairsSealed = (state.floor < 5);
    var gkDef = AT.FLOOR_GATEKEEPERS && AT.FLOOR_GATEKEEPERS[state.floor];
    if (gkDef) {
      var gkPos = layout.gatekeeperPos || { x: 13, y: 13 };
      state.monsters.push({
        id: 'abyss_gatekeeper_f' + state.floor,
        name: gkDef.name,
        category: 'WORLD_BOSS',
        isGatekeeper: true,
        spriteFrame: gkDef.spriteFrame,
        tier: state.floor + 1,
        atk: gkDef.atk,
        hp: gkDef.hp,
        maxHp: gkDef.hp,
        armor: gkDef.armor,
        maxArmor: gkDef.armor,
        x: gkPos.x,
        y: gkPos.y,
        alive: true
      });
    }

    // Standard chasing dungeon monsters
    var spots = (layout.monsterSpots && layout.monsterSpots.length > 0)
      ? layout.monsterSpots
      : [{ x: 9, y: 8 }, { x: 12, y: 4 }, { x: 4, y: 12 }, { x: 12, y: 12 }];
    for (var i = 0; i < spots.length; i++) {
      // Avoid overlapping gatekeeper
      var sx = spots[i].x;
      var sy = spots[i].y;
      if (state.monsters.length > 0 && state.monsters[0].x === sx && state.monsters[0].y === sy) {
        continue;
      }
      state.monsters.push({
        id: 'abyss_mon_f' + state.floor + '_' + i,
        name: fDef.code + ' 심연 추격자',
        category: 'CHASER',
        spriteFrame: (state.floor % 2 === 0) ? 10 : 9,
        tier: state.floor,
        atk: Math.max(5, Math.floor(fDef.enemyAtk * 0.65)),
        hp: Math.floor(fDef.enemyHp * 0.55),
        maxHp: Math.floor(fDef.enemyHp * 0.55),
        armor: state.floor,
        maxArmor: state.floor,
        x: sx,
        y: sy,
        alive: true
      });
    }

    // B3F Rival Faction 3-Hero Squad in the Central Plaza!
    if (state.floor === 3 && !state.b3ClashOutcome) {
      for (var r = 0; r < state.rivalParty.length; r++) {
        state.rivalParty[r].alive = true;
        state.rivalParty[r].hp = state.rivalParty[r].maxHp;
        state.rivalParty[r].x = 8 + r;
        state.rivalParty[r].y = 9;
      }
    } else {
      for (var r2 = 0; r2 < state.rivalParty.length; r2++) {
        state.rivalParty[r2].x = -1;
        state.rivalParty[r2].y = -1;
      }
    }
  }

  /**
   * Contract-based render entity projection (`STAGE2_CONTRACT`).
   * Projects leader HUD stats, active synergy power, and on-map squad/rival units into `state.heroes`.
   */
  function projectRenderEntities(state) {
    var leader = state.playerParty[0];
    if (leader && state.playerSynergy) {
      var synCdMax = Math.max(2, 4 - (state.synCdReduce || 0));
      leader.heroPower = {
        id: state.playerSynergy.id,
        name: '✨ ' + state.playerSynergy.name,
        description: state.playerSynergy.desc,
        cooldown: synCdMax
      };
      leader.heroPowerCooldown = state.synergyCooldown || 0;
      leader.powerCooldown = state.synergyCooldown || 0;
      leader.gold = state.gold || 0;
    }
    var list = [];
    for (var i = 0; i < state.playerParty.length; i++) {
      state.playerParty[i].isAbyssAlly = !state.playerParty[i].isPlayer;
      list.push(state.playerParty[i]);
    }
    if (state.floor === 3 || state.floor === 5) {
      for (var j = 0; j < state.rivalParty.length; j++) {
        if (state.rivalParty[j].x >= 0) {
          state.rivalParty[j].isAbyssAlly = (state.floor === 5);
          list.push(state.rivalParty[j]);
        }
      }
    }
    state.heroes = list;
    state.playerId = state.playerParty[0].id;
  }

  function createAbyssState(opts) {
    var AT = getAbyssTypes();
    var options = opts || {};
    var seed = Number(options.seed) || 20260707;
    var rng = makeRng(seed);
    var factionId = options.faction === 'DARK' ? 'DARK' : 'LIGHT';
    var rivalFactionId = factionId === 'DARK' ? 'LIGHT' : 'DARK';

    var fPool = AT.getHeroesByFaction(factionId);
    var chosenIds = Array.isArray(options.heroIds) && options.heroIds.length === 3
      ? options.heroIds.slice(0, 3)
      : [fPool[0].id, fPool[1].id, fPool[2].id];
    // Role-Based Formation: TANK leads (Slot 0), DPS/Support mid (Slot 1), HEALER always back (Slot 2)
    var roleOrder = { TANK: 0, BRUISER: 1, ASSASSIN: 2, SCOUT: 3, MAGE: 4, SUPPORT: 5, ALCHEMIST: 6, HEALER: 9 };
    chosenIds.sort(function (aId, bId) {
      var aR = AT.getHeroById(aId).role;
      var bR = AT.getHeroById(bId).role;
      return (roleOrder[aR] !== undefined ? roleOrder[aR] : 5) - (roleOrder[bR] !== undefined ? roleOrder[bR] : 5);
    });
    var rPool = AT.getHeroesByFaction(rivalFactionId);
    var rivalIds = [rPool[0].id, rPool[1].id, rPool[2].id];

    var layout = generateFloorGrid(1, rng);
    var playerParty = [
      buildUnit(AT.getHeroById(chosenIds[0]), layout.spawn.x, layout.spawn.y, true),
      buildUnit(AT.getHeroById(chosenIds[1]), layout.spawn.x - 1, layout.spawn.y, false),
      buildUnit(AT.getHeroById(chosenIds[2]), layout.spawn.x, layout.spawn.y - 1, false)
    ];
    var rivalParty = rivalIds.map(function (id) { return buildUnit(AT.getHeroById(id), -1, -1, false); });

    var state = {
      mode: getAbyssMode(),
      status: 'PLAYING',
      seed: seed,
      turn: 1,
      floor: 1,
      width: MAP_W,
      height: MAP_H,
      grid: layout.grid,
      cityStates: [],
      worldRelics: [],
      monsters: [],
      heroes: [],
      playerId: playerParty[0].id,
      faction: factionId,
      rivalFaction: rivalFactionId,
      playerParty: playerParty,
      rivalParty: rivalParty,
      playerSynergy: AT.resolvePartySynergy(factionId, chosenIds),
      synergyCooldown: 0,
      synPowerBonus: 0,
      synCdReduce: 0,
      healBonus: 0,
      collectedRelics: [],
      pendingRelicChoices: null,
      pendingScoutEvent: null,
      scoutDoneFloors: {},
      stairsSealed: true,
      stairsPos: layout.stairs ? { x: layout.stairs.x, y: layout.stairs.y } : null,
      plazaPos: layout.plaza ? { x: layout.plaza.x, y: layout.plaza.y } : null,
      autoExploreStopReason: null,
      trapTriggerCount: 0,
      winner: null,
      gold: 80,
      b3ClashOutcome: null,
      dragonRolePlayer: null,
      dragonRoleRival: null,
      broadcasts: [
        { turn: 1, category: 'CENTRAL_RAID', text: '🐉 B1F 『왕궁 지하 납골당』 진입! 수호자를 처치해 계단 봉인을 해제하고 내려가세요.' },
        { turn: 1, category: 'ALLIANCE', text: '👣 반대 진영(' + AT.FACTIONS[rivalFactionId].name + ')의 흔적이 미궁 아래로 이어집니다.' }
      ],
      lastCombatResult: null,
      lastAbyssFx: []
    };

    spawnFloorEntities(state, layout);
    updateFog(state);
    projectRenderEntities(state);
    return state;
  }

  function isWalkable(state, x, y) {
    if (x < 0 || x >= state.width || y < 0 || y >= state.height) return false;
    return state.grid[y][x].tileId !== TILE.WALL;
  }

  function getEnemyAt(state, x, y) {
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m.alive && m.x === x && m.y === y) return { kind: 'MONSTER', entity: m };
    }
    if (state.floor === 3 && !state.b3ClashOutcome) {
      for (var r = 0; r < state.rivalParty.length; r++) {
        var rv = state.rivalParty[r];
        if (rv.alive && rv.x === x && rv.y === y) return { kind: 'RIVAL', entity: rv };
      }
    }
    return null;
  }

  function partyTotalAtk(party) {
    var sum = 0;
    for (var i = 0; i < party.length; i++) {
      if (party[i].alive) sum += party[i].atk;
    }
    return sum;
  }

  function findLivingRole(party, role) {
    for (var i = 0; i < party.length; i++) {
      if (party[i] && party[i].alive && party[i].role === role) return party[i];
    }
    return null;
  }

  function damageHero(u, dmg) {
    var rem = Math.max(1, dmg);
    if (u.armor > 0) {
      var ab = Math.min(u.armor, rem);
      u.armor -= ab;
      rem -= ab;
    }
    u.hp = Math.max(0, u.hp - rem);
    if (u.hp <= 0) u.alive = false;
  }

  function pushBroadcast(state, cat, text) {
    state.broadcasts.push({ turn: state.turn, category: cat, text: text });
  }

  function descendToNextFloor(state) {
    var AT = getAbyssTypes();
    state.floor += 1;
    var rng = makeRng(state.seed + state.floor * 97);
    var layout = generateFloorGrid(state.floor, rng);
    state.grid = layout.grid;
    state.playerParty[0].x = layout.spawn.x;
    state.playerParty[0].y = layout.spawn.y;
    var c1x = clamp(layout.spawn.x - 1, 1, MAP_W - 2);
    var c1y = layout.spawn.y;
    var c2x = layout.spawn.x;
    var c2y = clamp(layout.spawn.y - 1, 1, MAP_H - 2);
    state.playerParty[1].x = isWalkable(state, c1x, c1y) ? c1x : layout.spawn.x;
    state.playerParty[1].y = isWalkable(state, c1x, c1y) ? c1y : layout.spawn.y;
    state.playerParty[2].x = isWalkable(state, c2x, c2y) ? c2x : layout.spawn.x;
    state.playerParty[2].y = isWalkable(state, c2x, c2y) ? c2y : layout.spawn.y;
    for (var i = 0; i < state.playerParty.length; i++) {
      if (state.playerParty[i].alive) {
        state.playerParty[i].hp = clamp(state.playerParty[i].hp + 8, 1, state.playerParty[i].maxHp);
        state.playerParty[i].armor = state.playerParty[i].maxArmor;
      }
    }
    spawnFloorEntities(state, layout);
    var fDef = AT.FLOORS[state.floor - 1];
    pushBroadcast(state, 'CENTRAL_RAID', '🪜 ' + fDef.code + ' 『' + fDef.name + '』 진입! ' + fDef.desc);
    if (state.floor === 5) {
      pushBroadcast(state, 'ALLIANCE', '🤝 양 진영 임시 연합! 아군이 『' + (state.dragonRolePlayer === 'HEAD' ? '머리' : '꼬리') + '』, ' + AT.FACTIONS[state.rivalFaction].shortName + '이 『' + (state.dragonRoleRival === 'HEAD' ? '머리' : '꼬리') + '』를 맡아 협공합니다!');
    }
  }

  function rollRelicChoices(state, AT) {
    var pool = (AT.ABYSS_RELICS || []).filter(function (r) {
      return (state.collectedRelics || []).indexOf(r.id) === -1;
    });
    if (pool.length < 3) pool = (AT.ABYSS_RELICS || []).slice();
    var rng = makeRng(state.seed + state.floor * 131 + state.turn * 17);
    var out = [];
    while (out.length < 3 && pool.length > 0) {
      var idx = Math.floor(rng() * pool.length);
      out.push(pool.splice(idx, 1)[0]);
    }
    return out;
  }

  function emitCompanionBolts(state, target, AT) {
    var boltRoles = { MAGE: true, SCOUT: true, ALCHEMIST: true, SUPPORT: true, BRUISER: true, ASSASSIN: true };
    var colorMap = (AT && AT.ROLE_BOLT_COLORS) || {};
    for (var i = 1; i < state.playerParty.length; i++) {
      var comp = state.playerParty[i];
      if (!comp || !comp.alive) continue;
      if (!boltRoles[comp.role]) continue;
      state.lastAbyssFx.push({
        type: 'COMPANION_BOLT',
        fromX: comp.x,
        fromY: comp.y,
        toX: target.x,
        toY: target.y,
        color: colorMap[comp.role] !== undefined ? colorMap[comp.role] : 0xfde047,
        actorName: comp.name,
        role: comp.role
      });
    }
  }

  function resolveTrapIfPresent(state, leader, nx, ny, AT) {
    var cell = state.grid[ny] && state.grid[ny][nx];
    if (!cell || !cell.trap || cell.trap.triggered || cell.trap.disarmed) return;
    var trap = cell.trap;
    var trapDef = (AT && AT.TRAP_DEFS && AT.TRAP_DEFS[trap.type]) || { name: '함정', icon: '⚠️' };
    var scout = findLivingRole(state.playerParty, 'SCOUT');
    if (scout) {
      trap.disarmed = true;
      state.lastAbyssFx.push({
        type: 'TRAP_DISARM',
        x: nx,
        y: ny,
        trapType: trap.type,
        actorName: scout.name
      });
      pushBroadcast(state, 'DIPLOMACY', '🏹 [함정 해체!] 정찰가 ' + scout.name + '이(가) ' + trapDef.name + '을(를) 무피해로 해체했습니다!');
    } else {
      trap.triggered = true;
      state.trapTriggerCount = (state.trapTriggerCount || 0) + 1;
      var dmg = Math.max(1, trap.damage || 6);
      if (trap.type === 'CURSE') {
        leader.armor = Math.max(0, leader.armor - 1);
      }
      damageHero(leader, dmg);
      state.lastAbyssFx.push({
        type: 'TRAP_TRIGGER',
        x: nx,
        y: ny,
        trapType: trap.type,
        damage: dmg
      });
      pushBroadcast(state, 'PLUNDER', trapDef.icon + ' [' + trapDef.name + ' 발동!] ' + leader.name + '이(가) 피해 -' + dmg + '을(를) 입었습니다!' + (trap.type === 'CURSE' ? ' (저주: 방어도 -1)' : ''));
    }
  }

  function dispatchAbyssAction(prevState, action) {
    var AT = getAbyssTypes();
    var state = JSON.parse(JSON.stringify(prevState));
    if (!action || state.status !== 'PLAYING') return state;

    var leader = state.playerParty[0];
    if (!leader || !leader.alive) return state;

    var pay = action.payload || action;

    // Instant non-turn-consuming modal resolutions (Relic 3-choice & Scout 3-choice)
    if (action.type === 'PICK_ABYSS_RELIC' && Array.isArray(state.pendingRelicChoices)) {
      var chosen = null;
      for (var ri0 = 0; ri0 < state.pendingRelicChoices.length; ri0++) {
        if (state.pendingRelicChoices[ri0].id === pay.relicId) { chosen = state.pendingRelicChoices[ri0]; break; }
      }
      if (!chosen) chosen = state.pendingRelicChoices[0];
      if (chosen) {
        if (!Array.isArray(state.collectedRelics)) state.collectedRelics = [];
        state.collectedRelics.push(chosen.id);
        state.synPowerBonus = (state.synPowerBonus || 0) + (chosen.synPower || 0);
        state.synCdReduce = (state.synCdReduce || 0) + (chosen.synCdReduce || 0);
        state.healBonus = (state.healBonus || 0) + (chosen.healBonus || 0);
        if (chosen.bonusGold) state.gold += chosen.bonusGold;
        if (chosen.bonusPotions) leader.potions = clamp((leader.potions || 0) + chosen.bonusPotions, 0, 5);
        for (var u0 = 0; u0 < state.playerParty.length; u0++) {
          var pu = state.playerParty[u0];
          pu.atk += (chosen.atk || 0);
          pu.maxHp += (chosen.maxHp || 0);
          if (pu.alive) pu.hp = clamp(pu.hp + (chosen.maxHp || 0), 1, pu.maxHp);
          pu.maxArmor += (chosen.maxArmor || 0);
          if (pu.alive) pu.armor = clamp(pu.armor + (chosen.maxArmor || 0), 0, pu.maxArmor);
        }
        pushBroadcast(state, 'SPIRIT_RELIC', '👑 [심연 유물 획득!] ' + chosen.icon + ' 『' + chosen.name + '』 — ' + chosen.desc);
      }
      state.pendingRelicChoices = null;
      projectRenderEntities(state);
      return state;
    }

    if (action.type === 'RESOLVE_SCOUT_EVENT' && state.pendingScoutEvent) {
      var choice = pay.choice || 'EXCHANGE';
      if (choice === 'RAID') {
        state.gold += 90;
        for (var u1 = 0; u1 < state.playerParty.length; u1++) state.playerParty[u1].atk += 1;
        damageHero(leader, 6);
        pushBroadcast(state, 'PLUNDER', '⚔️ [정찰대 기습 약탈!] +90G · 전원 공격력 +1 획득! (리더 경상 -6 HP)');
      } else if (choice === 'EXCHANGE') {
        for (var fy = 0; fy < state.height; fy++) {
          for (var fx = 0; fx < state.width; fx++) {
            if (state.grid[fy][fx].fog === 0) state.grid[fy][fx].fog = 1;
          }
        }
        pushBroadcast(state, 'DIPLOMACY', '🗺️ [정보 교환!] 현재 층의 모든 안개가 걷혀 수호자·보물·계단 위치가 드러났습니다!');
      } else {
        for (var u2 = 0; u2 < state.playerParty.length; u2++) state.playerParty[u2].atk += 2;
        pushBroadcast(state, 'ALLIANCE', '🔥 [도발!] 투지가 끓어올라 파티 전원 공격력 +2 상승!');
      }
      state.pendingScoutEvent = null;
      projectRenderEntities(state);
      return state;
    }

    state.turn += 1;
    state.lastCombatResult = null;
    state.lastAbyssFx = [];
    if (state.synergyCooldown > 0) state.synergyCooldown -= 1;

    if (action.type === 'AUTO_EXPLORE_STEP') {
      state.autoExploreStopReason = null;
      if (leader.hp <= Math.floor(leader.maxHp * 0.28)) {
        state.autoExploreStopReason = 'LOW_HP';
        projectRenderEntities(state);
        return state;
      }
      var dirs = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
      var visited = {};
      var queue = [{ x: leader.x, y: leader.y, firstDir: null }];
      visited[leader.x + ',' + leader.y] = true;
      var chosenDir = null;
      var needHeal = leader.hp < Math.floor(leader.maxHp * 0.72);
      var hasLivingScout = Boolean(findLivingRole(state.playerParty, 'SCOUT'));
      var qHead = 0;

      // Priority pass 1: Gatekeeper / unlocked stairs / spring (when wounded) / treasure / enemy / unexplored
      // If floor is sealed, actively hunt gatekeeper or B3F rival squad!
      while (qHead < queue.length && !chosenDir) {
        var cur = queue[qHead++];
        for (var d = 0; d < dirs.length; d++) {
          var tx = cur.x + dirs[d].dx;
          var ty = cur.y + dirs[d].dy;
          var key = tx + ',' + ty;
          if (visited[key] || !isWalkable(state, tx, ty)) continue;
          visited[key] = true;
          var fDir = cur.firstDir || dirs[d];
          var tCell = state.grid[ty][tx];
          var hitCheck = getEnemyAt(state, tx, ty);
          var isVisibleTrap = Boolean(
            !hasLivingScout &&
            tCell.trap &&
            !tCell.trap.triggered &&
            !tCell.trap.disarmed &&
            tCell.fog === 2
          );
          var isGoal =
            (!state.stairsSealed && tCell.tileId === TILE.STAIRS) ||
            (needHeal && tCell.tileId === TILE.SPRING) ||
            Boolean(hitCheck && (hitCheck.kind === 'RIVAL' || hitCheck.entity.isGatekeeper || hitCheck.entity.id === 'abyss_dragon_boss')) ||
            tCell.tileId === TILE.TREASURE ||
            Boolean(hitCheck) ||
            tCell.fog === 0;
          if (isGoal) {
            chosenDir = fDir;
            break;
          }
          // Prefer stepping around un-disarmed visible traps if no scout
          if (isVisibleTrap && queue.length < 250) continue;
          queue.push({ x: tx, y: ty, firstDir: fDir });
        }
      }

      // Fallback BFS ignoring traps if path blocked by trap
      if (!chosenDir) {
        visited = {};
        queue = [{ x: leader.x, y: leader.y, firstDir: null }];
        visited[leader.x + ',' + leader.y] = true;
        qHead = 0;
        while (qHead < queue.length && !chosenDir) {
          var cur2 = queue[qHead++];
          for (var d2 = 0; d2 < dirs.length; d2++) {
            var tx2 = cur2.x + dirs[d2].dx;
            var ty2 = cur2.y + dirs[d2].dy;
            var key2 = tx2 + ',' + ty2;
            if (visited[key2] || !isWalkable(state, tx2, ty2)) continue;
            visited[key2] = true;
            var fDir2 = cur2.firstDir || dirs[d2];
            var tCell2 = state.grid[ty2][tx2];
            var isGoal2 = tCell2.fog === 0 ||
              tCell2.tileId === TILE.TREASURE ||
              (needHeal && tCell2.tileId === TILE.SPRING) ||
              Boolean(getEnemyAt(state, tx2, ty2)) ||
              (!state.stairsSealed && tCell2.tileId === TILE.STAIRS);
            if (isGoal2) {
              chosenDir = fDir2;
              break;
            }
            queue.push({ x: tx2, y: ty2, firstDir: fDir2 });
          }
        }
      }

      if (!chosenDir) {
        state.autoExploreStopReason = 'NO_MORE_TARGETS';
        projectRenderEntities(state);
        return state;
      }
      state.autoExploreStopReason = null;
      return dispatchAbyssAction(prevState, { type: 'MOVE_OR_BUMP', dx: chosenDir.dx, dy: chosenDir.dy });
    }

    if (action.type === 'USE_POTION') {
      if (leader.potions > 0 && leader.hp < leader.maxHp) {
        leader.potions -= 1;
        for (var ph = 0; ph < state.playerParty.length; ph++) {
          if (state.playerParty[ph].alive) {
            state.playerParty[ph].hp = clamp(state.playerParty[ph].hp + 12, 1, state.playerParty[ph].maxHp);
          }
        }
        state.lastAbyssFx.push({
          type: 'HEAL_WAVE',
          fromX: leader.x,
          fromY: leader.y,
          toX: leader.x,
          toY: leader.y,
          amount: 12,
          armorGain: 0,
          actorName: leader.name
        });
        pushBroadcast(state, 'DIPLOMACY', '🧪 치유 물약 사용! 3인 파티 전원 HP +12 회복.');
      }
      updateFog(state);
      projectRenderEntities(state);
      return state;
    }

    // 1. Synergy Skill (Hero Power button / Space)
    if (action.type === 'USE_HERO_POWER' || action.type === 'USE_SYNERGY') {
      if (state.synergyCooldown > 0) return state;
      var syn = state.playerSynergy;
      state.synergyCooldown = Math.max(2, 4 - (state.synCdReduce || 0));
      var synTotalPow = (syn.power || 0) + (state.synPowerBonus || 0);
      for (var p = 0; p < state.playerParty.length; p++) {
        var u = state.playerParty[p];
        if (!u.alive) continue;
        if (syn.heal) u.hp = clamp(u.hp + syn.heal + (state.healBonus || 0), 1, u.maxHp);
        if (syn.armor) u.armor = clamp(u.armor + syn.armor, 0, u.maxArmor);
      }
      if (synTotalPow > 0) {
        for (var m = 0; m < state.monsters.length; m++) {
          var mon = state.monsters[m];
          if (!mon.alive) continue;
          if (Math.max(Math.abs(leader.x - mon.x), Math.abs(leader.y - mon.y)) <= 4) {
            mon.hp = Math.max(0, mon.hp - synTotalPow);
            if (mon.hp <= 0) {
              mon.alive = false;
              if (mon.isGatekeeper) {
                state.stairsSealed = false;
                state.pendingRelicChoices = rollRelicChoices(state, AT);
                if (state.stairsPos) {
                  state.lastAbyssFx.push({ type: 'STAIRS_UNSEAL', x: state.stairsPos.x, y: state.stairsPos.y });
                }
                pushBroadcast(state, 'BOSS_SLAIN', '🔓 [층 수호자 격파!] ' + mon.name + ' 처치! 계단 봉인이 해제되고 심연의 유물 3지선다가 열렸습니다!');
              } else if (mon.id === 'abyss_dragon_boss') {
                state.status = 'VICTORY';
                state.winner = { isPlayer: true, name: leader.fullName, reason: '🤝 어비스 드래곤 토벌 & 양 진영 화해 엔딩!' };
                pushBroadcast(state, 'VICTORY', '🐉💥 협동기로 어비스 드래곤 격파! 빛과 어둠 두 진영이 전우애로 화해하며 심연을 봉인했습니다!');
              }
            }
          }
        }
      }
      state.lastAbyssFx.push({
        type: 'SYNERGY_BURST',
        x: leader.x,
        y: leader.y,
        name: syn.name,
        faction: state.faction
      });
      pushBroadcast(state, 'PENTAGON_FORGE', '✨ [협동기 발동!] 『' + syn.name + '』 — ' + syn.desc);
    } else if (action.type === 'REST') {
      for (var ri = 0; ri < state.playerParty.length; ri++) {
        if (state.playerParty[ri].alive) {
          state.playerParty[ri].hp = clamp(state.playerParty[ri].hp + 5, 1, state.playerParty[ri].maxHp);
          state.playerParty[ri].armor = clamp(state.playerParty[ri].armor + 2, 0, state.playerParty[ri].maxArmor);
        }
      }
    } else if (action.type === 'MOVE_OR_BUMP') {
      var dx = clamp(pay.dx, -1, 1);
      var dy = clamp(pay.dy, -1, 1);
      var nx = leader.x + dx;
      var ny = leader.y + dy;
      if (!isWalkable(state, nx, ny)) return prevState;

      var hit = getEnemyAt(state, nx, ny);
      if (hit) {
        // 3-Hero Squad Attack with Companion Bolt FX!
        var totalAtk = Math.max(leader.atk, Math.round(partyTotalAtk(state.playerParty) * 0.72));
        var target = hit.entity;
        var dealt = Math.max(1, totalAtk - Math.floor((target.armor || 0) * 0.4));
        target.hp = Math.max(0, target.hp - dealt);
        if (target.hp <= 0) target.alive = false;

        emitCompanionBolts(state, target, AT);

        if (target.alive) {
          damageHero(leader, target.atk);
        }
        state.lastCombatResult = {
          turn: state.turn,
          attackerId: leader.id,
          defenderId: target.id,
          attackerX: leader.x,
          attackerY: leader.y,
          defenderX: target.x,
          defenderY: target.y,
          attackerStrike: { hpDamage: dealt, armorDamage: 0, blockedByShield: false },
          defenderStrike: target.alive ? { hpDamage: target.atk, armorDamage: 0, blockedByShield: false } : null,
          attackerAfter: { hp: leader.hp, died: !leader.alive },
          defenderAfter: { hp: target.hp, died: !target.alive }
        };

        // Check Floor Gatekeeper Slain -> Unseal Stairs & Offer 3-Choice Abyss Relic!
        if (target.isGatekeeper && !target.alive) {
          state.stairsSealed = false;
          state.pendingRelicChoices = rollRelicChoices(state, AT);
          if (state.stairsPos) {
            state.lastAbyssFx.push({ type: 'STAIRS_UNSEAL', x: state.stairsPos.x, y: state.stairsPos.y });
          }
          pushBroadcast(state, 'BOSS_SLAIN', '🔓 [층 수호자 격파!] ' + target.name + ' 처치! 계단 봉인이 해제되고 심연의 유물 3지선다가 열렸습니다!');
        }

        // Check B3F Rival Clash Win!
        if (hit.kind === 'RIVAL') {
          var rivalLeft = state.rivalParty.some(function (rv) { return rv.alive; });
          if (!rivalLeft) {
            state.b3ClashOutcome = 'PLAYER_WIN';
            state.stairsSealed = false;
            state.pendingRelicChoices = rollRelicChoices(state, AT);
            if (state.stairsPos) {
              state.lastAbyssFx.push({ type: 'STAIRS_UNSEAL', x: state.stairsPos.x, y: state.stairsPos.y });
            }
            state.gold += 120;
            leader.gold = state.gold;
            for (var b = 0; b < state.playerParty.length; b++) {
              state.playerParty[b].atk += 3;
              state.playerParty[b].maxArmor += 2;
              state.playerParty[b].armor = state.playerParty[b].maxArmor;
            }
            pushBroadcast(state, 'VICTORY', '🏆 [B3F 힘싸움 승리!] 반대 진영이 퇴각하며 +120G·장비(공+3/방+2)와 심연 유물을 남겼습니다!');
          }
        }

        // Check B5F Abyss Dragon Slain -> Reconciliation Ending!
        if (target.id === 'abyss_dragon_boss' && !target.alive) {
          state.status = 'VICTORY';
          state.winner = { isPlayer: true, name: leader.fullName, reason: '🤝 어비스 드래곤 토벌 & 양 진영 화해 엔딩!' };
          pushBroadcast(state, 'VICTORY', '🐉💥 어비스 드래곤 격파! 빛과 어둠 두 진영이 전우애로 화해하며 심연의 미궁을 봉인했습니다!');
          updateFog(state);
          projectRenderEntities(state);
          return state;
        }
      } else {
        // Move formation: companions follow leader's previous trail!
        var prevX = leader.x;
        var prevY = leader.y;
        var prev1X = state.playerParty[1].x;
        var prev1Y = state.playerParty[1].y;
        leader.x = nx;
        leader.y = ny;
        state.grid[prevY][prevX].footprintTurn = state.turn;
        if (state.playerParty[1].alive) { state.playerParty[1].x = prevX; state.playerParty[1].y = prevY; }
        if (state.playerParty[2].alive) { state.playerParty[2].x = prev1X; state.playerParty[2].y = prev1Y; }

        // Check trap tile on stepped cell
        resolveTrapIfPresent(state, leader, nx, ny, AT);

        var cell = state.grid[ny][nx];
        if (cell.tileId === TILE.TREASURE) {
          cell.tileId = TILE.FLOOR;
          state.gold += 60;
          leader.gold = state.gold;
          for (var t = 0; t < state.playerParty.length; t++) state.playerParty[t].atk += 2;
          pushBroadcast(state, 'SPIRIT_RELIC', '💎 심연 보물상자 획득! +60G · 3인 파티 전원 공격력 +2');
        } else if (cell.tileId === TILE.SPRING) {
          cell.tileId = TILE.FLOOR;
          for (var s = 0; s < state.playerParty.length; s++) {
            if (state.playerParty[s].alive) {
              state.playerParty[s].hp = state.playerParty[s].maxHp;
              state.playerParty[s].armor = state.playerParty[s].maxArmor;
            }
          }
          state.lastAbyssFx.push({
            type: 'HEAL_WAVE',
            fromX: nx,
            fromY: ny,
            toX: nx,
            toY: ny,
            amount: 99,
            armorGain: 99,
            actorName: '치유의 샘'
          });
          pushBroadcast(state, 'DIPLOMACY', '⛲ 치유의 샘 발견! 3인 파티 전원 체력·방어도 완전 회복!');
        } else if (cell.tileId === TILE.STAIRS && state.floor < 5) {
          if (state.stairsSealed) {
            pushBroadcast(state, 'CORONATION_WARNING', '🔒 계단이 봉인되어 있습니다! 이 층의 수호자(보스)를 처치해야 내려갈 수 있습니다.');
          } else {
            descendToNextFloor(state);
          }
        }

        // B1F~B2F Rival Faction Scout Encounter in Central Plaza!
        if ((state.floor === 1 || state.floor === 2) && !state.scoutDoneFloors[state.floor] && nx >= 7 && nx <= 10 && ny >= 7 && ny <= 10) {
          state.scoutDoneFloors[state.floor] = true;
          state.pendingScoutEvent = {
            floor: state.floor,
            rivalName: AT.FACTIONS[state.rivalFaction].name
          };
        }
      }
    }

    // 2. Enemy Chasers move 1 step toward player's footprint/leader each turn!
    for (var mi = 0; mi < state.monsters.length; mi++) {
      var chaser = state.monsters[mi];
      if (!chaser.alive || chaser.id === 'abyss_dragon_boss') continue;
      var dist = Math.abs(chaser.x - leader.x) + Math.abs(chaser.y - leader.y);
      if (dist === 1) {
        damageHero(leader, chaser.atk);
      } else if (dist <= 7) {
        var sx = chaser.x + (leader.x > chaser.x ? 1 : (leader.x < chaser.x ? -1 : 0));
        var sy = chaser.y + (leader.y > chaser.y ? 1 : (leader.y < chaser.y ? -1 : 0));
        if (isWalkable(state, sx, chaser.y) && !getEnemyAt(state, sx, chaser.y) && !(sx === leader.x && chaser.y === leader.y)) {
          chaser.x = sx;
        } else if (isWalkable(state, chaser.x, sy) && !getEnemyAt(state, chaser.x, sy) && !(chaser.x === leader.x && sy === leader.y)) {
          chaser.y = sy;
        }
      }
    }

    // 2b. Passive +2 armor recovery out of combat & Rear-line AI Healer (Seraphina)
    if (!state.lastCombatResult && leader.alive) {
      leader.armor = clamp(leader.armor + 2, 0, leader.maxArmor);
    }
    for (var hc = 1; hc < state.playerParty.length; hc++) {
      var comp = state.playerParty[hc];
      if (comp && comp.alive && comp.role === 'HEALER' && state.turn % 2 === 0 && leader.alive && leader.hp < leader.maxHp) {
        var healAmt = 9 + (state.healBonus || 0);
        leader.hp = clamp(leader.hp + healAmt, 1, leader.maxHp);
        leader.armor = clamp(leader.armor + 3, 0, leader.maxArmor);
        state.lastAbyssFx.push({
          type: 'HEAL_WAVE',
          fromX: comp.x,
          fromY: comp.y,
          toX: leader.x,
          toY: leader.y,
          amount: healAmt,
          armorGain: 3,
          actorName: comp.name
        });
        pushBroadcast(state, 'DIPLOMACY', '✨ [후방 치유] ' + comp.name + '이(가) 뒤에서 전열 ' + leader.name + '의 HP +' + healAmt + ' · 방어도 +3을 지원했습니다!');
      }
    }

    // 3. B5F Allied Rival Party assists against Abyss Dragon every turn!
    if (state.floor === 5 && state.status === 'PLAYING') {
      var boss = state.monsters[0];
      if (boss && boss.alive) {
        var allyHit = state.dragonRoleRival === 'HEAD' ? 18 : 13;
        boss.hp = Math.max(0, boss.hp - allyHit);
        var allyUnit = state.rivalParty[0];
        if (allyUnit) {
          state.lastAbyssFx.push({
            type: 'COMPANION_BOLT',
            fromX: allyUnit.x,
            fromY: allyUnit.y,
            toX: boss.x,
            toY: boss.y,
            color: state.rivalFaction === 'DARK' ? 0xc084fc : 0xfde047,
            actorName: allyUnit.name,
            role: allyUnit.role
          });
        }
        if (boss.hp <= 0) {
          boss.alive = false;
          state.status = 'VICTORY';
          state.winner = { isPlayer: true, name: leader.fullName, reason: '🤝 어비스 드래곤 토벌 & 양 진영 화해 엔딩!' };
          pushBroadcast(state, 'VICTORY', '🐉💥 양 진영 협공으로 어비스 드래곤 격파! 두 진영이 화해하며 심연을 봉인했습니다!');
        }
      }
    }

    // 4. Leader defeat check: transfer control to next surviving party member! Only defeat when ALL 3 fall.
    if (!leader.alive) {
      var nextAliveIdx = -1;
      for (var na = 1; na < state.playerParty.length; na++) {
        if (state.playerParty[na] && state.playerParty[na].alive) {
          nextAliveIdx = na;
          break;
        }
      }
      if (nextAliveIdx !== -1) {
        var fallenName = leader.name;
        var nextLeader = state.playerParty[nextAliveIdx];
        leader.isPlayer = false;
        nextLeader.isPlayer = true;
        nextLeader.potions = leader.potions;
        nextLeader.gold = state.gold;
        state.playerParty[nextAliveIdx] = leader;
        state.playerParty[0] = nextLeader;
        pushBroadcast(state, 'HERO_SLAIN', '⚠️ [리더 교대] ' + fallenName + '이(가) 쓰러졌습니다! 이제 ' + nextLeader.name + '이(가) 원정대를 지휘합니다!');
      } else if (state.floor === 3 && !state.b3ClashOutcome) {
        state.b3ClashOutcome = 'RIVAL_WIN';
        state.stairsSealed = false;
        if (state.stairsPos) {
          state.lastAbyssFx.push({ type: 'STAIRS_UNSEAL', x: state.stairsPos.x, y: state.stairsPos.y });
        }
        var lostG = Math.floor(state.gold * 0.4);
        state.gold = Math.max(0, state.gold - lostG);
        for (var rev = 0; rev < state.playerParty.length; rev++) {
          state.playerParty[rev].alive = true;
          state.playerParty[rev].hp = Math.ceil(state.playerParty[rev].maxHp * 0.65);
          state.playerParty[rev].armor = state.playerParty[rev].maxArmor;
        }
        state.playerParty[0].gold = state.gold;
        var fallbackSpawn = { x: 3, y: 3 };
        if (!isWalkable(state, fallbackSpawn.x, fallbackSpawn.y)) {
          outer: for (var sy0 = 1; sy0 < 6; sy0++) {
            for (var sx0 = 1; sx0 < 6; sx0++) {
              if (isWalkable(state, sx0, sy0)) { fallbackSpawn = { x: sx0, y: sy0 }; break outer; }
            }
          }
        }
        state.playerParty[0].x = fallbackSpawn.x;
        state.playerParty[0].y = fallbackSpawn.y;
        // Reposition surviving companions adjacent to fallbackSpawn
        var adjOffsets = [[-1, 0], [0, -1], [1, 0], [0, 1], [-1, -1], [1, 1]];
        var compIdx = 1;
        for (var ao = 0; ao < adjOffsets.length && compIdx < state.playerParty.length; ao++) {
          var cx = fallbackSpawn.x + adjOffsets[ao][0];
          var cy = fallbackSpawn.y + adjOffsets[ao][1];
          if (isWalkable(state, cx, cy)) {
            state.playerParty[compIdx].x = cx;
            state.playerParty[compIdx].y = cy;
            compIdx++;
          }
        }
        for (; compIdx < state.playerParty.length; compIdx++) {
          state.playerParty[compIdx].x = fallbackSpawn.x;
          state.playerParty[compIdx].y = fallbackSpawn.y;
        }
        for (var rv2 = 0; rv2 < state.rivalParty.length; rv2++) { state.rivalParty[rv2].x = -1; state.rivalParty[rv2].y = -1; }
        pushBroadcast(state, 'PLUNDER', '🏃 [B3F 힘싸움 패배 — 도주!] -' + lostG + 'G를 빼앗기고 입구로 퇴각했습니다. 계단 봉인이 풀렸으니 B5F에서 설욕하세요!');
      } else {
        state.status = 'PLAYER_DEAD';
        pushBroadcast(state, 'HERO_SLAIN', '💀 원정대 전원(3인)이 심연 속에서 쓰러졌습니다...');
      }
    }

    updateFog(state);
    projectRenderEntities(state);
    return state;
  }

  return Object.freeze({
    TILE: TILE,
    generateFloorGrid: generateFloorGrid,
    projectRenderEntities: projectRenderEntities,
    createAbyssState: createAbyssState,
    dispatchAbyssAction: dispatchAbyssAction
  });
});
