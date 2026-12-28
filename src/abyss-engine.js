/**
 * Other Heroes (그 외의 영웅들) — Stage 2 Solo Hardcore Abyssal Dungeon Pure Engine (`src/abyss-engine.js`)
 * Completely redesigned from scratch — ZERO party formation, ZERO fake rival AI.
 * Pure deterministic 1-Hero Hardcore Multi-Floor Roguelike (B1F ~ B5F, 24x24):
 *  - Procedural 7~9 room + loop-corridor dungeons with 100% BFS connectivity
 *  - Dedicated 16-bit underground tileset (Crypt/Obsidian Walls, Stone/Moss/Lava/Lair Floors,
 *    Water Chasm, Spike/Curse Traps, Treasure, Healing Well, Dark Altar, Black-Market Merchant, Stairs)
 *  - All 11 Solo Heroes with REAL active Hero Powers + 4-Way Affinity + 4 Keywords + Dash ([F])
 *  - Floor Gatekeepers (B1F~B4F) with telegraphed AoE patterns -> Stairs Unseal + 3-Choice Abyss Relic
 *  - B5F 2-Phase Abyss Dragon Boss Fight with telegraphed Breath / Tail Sweep / Abyss Meteor & Dodge-Vulnerable windows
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

  function getCoreTypes() {
    if (root && root.OtherHeroesTypes) return root.OtherHeroesTypes;
    if (typeof require === 'function') {
      try { return require('./types.js'); } catch (e) { return null; }
    }
    return null;
  }

  function getAbyssTypes() {
    if (root && root.OtherHeroesAbyssTypes) return root.OtherHeroesAbyssTypes;
    if (typeof require === 'function') {
      try { return require('./abyss-types.js'); } catch (e) { return null; }
    }
    return null;
  }

  var AT_STATIC = getAbyssTypes();
  var MAP_W = AT_STATIC ? AT_STATIC.MAP_WIDTH : 24;
  var MAP_H = AT_STATIC ? AT_STATIC.MAP_HEIGHT : 24;
  var TILE = AT_STATIC ? AT_STATIC.TILE : Object.freeze({
    WALL_CRYPT: 0, WALL_OBSIDIAN: 1, FLOOR_STONE: 2, FLOOR_MOSS: 3,
    FLOOR_LAVA: 4, WATER_CHASM: 5, TRAP_SPIKE: 6, TRAP_CURSE: 7,
    TREASURE_CHEST: 8, HEALING_WELL: 9, DARK_ALTAR: 10, MERCHANT_CAMP: 11,
    STAIRS_LOCKED: 12, STAIRS_OPEN: 13, FLOOR_LAIR: 14, FLOOR_DEBRIS: 15
  });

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

  function isTilePassable(tileId) {
    return tileId !== TILE.WALL_CRYPT && tileId !== TILE.WALL_OBSIDIAN && tileId !== TILE.WATER_CHASM;
  }

  function inBounds(x, y) {
    return x >= 0 && x < MAP_W && y >= 0 && y < MAP_H;
  }

  function isWalkable(state, x, y) {
    if (x < 1 || x >= MAP_W - 1 || y < 1 || y >= MAP_H - 1) return false;
    return isTilePassable(state.grid[y][x].tileId);
  }

  function pushBroadcast(state, category, text) {
    state.broadcasts.push({
      id: 'ab_' + state.turn + '_' + state.broadcasts.length,
      turn: state.turn,
      category: category || 'BOSS_SLAIN',
      text: text
    });
    if (state.broadcasts.length > 80) {
      state.broadcasts = state.broadcasts.slice(state.broadcasts.length - 80);
    }
  }

  function bfsReachable(grid, start) {
    var visited = {};
    var queue = [{ x: start.x, y: start.y }];
    visited[start.x + ',' + start.y] = 0;
    var head = 0;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    while (head < queue.length) {
      var cur = queue[head++];
      var curDist = visited[cur.x + ',' + cur.y];
      for (var d = 0; d < dirs.length; d++) {
        var nx = cur.x + dirs[d][0];
        var ny = cur.y + dirs[d][1];
        var key = nx + ',' + ny;
        if (nx > 0 && nx < MAP_W - 1 && ny > 0 && ny < MAP_H - 1 && visited[key] === undefined && isTilePassable(grid[ny][nx].tileId)) {
          visited[key] = curDist + 1;
          queue.push({ x: nx, y: ny });
        }
      }
    }
    return visited;
  }

  function carveRect(grid, x0, y0, w, h, tid) {
    for (var yy = y0; yy < y0 + h; yy++) {
      for (var xx = x0; xx < x0 + w; xx++) {
        if (xx > 0 && xx < MAP_W - 1 && yy > 0 && yy < MAP_H - 1) {
          grid[yy][xx].tileId = tid;
        }
      }
    }
  }

  function carveCorridor(grid, ax, ay, bx, by, floorTile, horizFirst) {
    var x = ax;
    var y = ay;
    if (horizFirst) {
      while (x !== bx) {
        if (x > 0 && x < MAP_W - 1 && y > 0 && y < MAP_H - 1) grid[y][x].tileId = floorTile;
        x += (bx > x ? 1 : -1);
      }
      while (y !== by) {
        if (x > 0 && x < MAP_W - 1 && y > 0 && y < MAP_H - 1) grid[y][x].tileId = floorTile;
        y += (by > y ? 1 : -1);
      }
    } else {
      while (y !== by) {
        if (x > 0 && x < MAP_W - 1 && y > 0 && y < MAP_H - 1) grid[y][x].tileId = floorTile;
        y += (by > y ? 1 : -1);
      }
      while (x !== bx) {
        if (x > 0 && x < MAP_W - 1 && y > 0 && y < MAP_H - 1) grid[y][x].tileId = floorTile;
        x += (bx > x ? 1 : -1);
      }
    }
    if (bx > 0 && bx < MAP_W - 1 && by > 0 && by < MAP_H - 1) grid[by][bx].tileId = floorTile;
  }

  // ============================================================================
  // 1. PROCEDURAL 24x24 DUNGEON GENERATOR (B1F ~ B5F)
  // ============================================================================

  function generateFloorGrid(floor, rng) {
    var AT = getAbyssTypes();
    var theme = AT.getFloorTheme(floor);
    var wallTile = theme.wallTile;
    var floorTile = theme.floorTile;
    var randInt = function (min, max) {
      return min + Math.floor(rng() * (max - min + 1));
    };

    var grid = [];
    for (var y = 0; y < MAP_H; y++) {
      var row = [];
      for (var x = 0; x < MAP_W; x++) {
        row.push({ tileId: wallTile, fog: 0, trap: null, used: false });
      }
      grid.push(row);
    }

    // === B5F: Grand Abyss Dragon Boss Arena ===
    if (floor === 5) {
      carveRect(grid, 3, 3, 18, 18, TILE.FLOOR_LAIR);
      // Octagonal corners for epic arena silhouette
      var cornerCuts = [
        [3, 3], [4, 3], [3, 4], [20, 3], [19, 3], [20, 4],
        [3, 20], [4, 20], [3, 19], [20, 20], [19, 20], [20, 19]
      ];
      for (var cc = 0; cc < cornerCuts.length; cc++) {
        grid[cornerCuts[cc][1]][cornerCuts[cc][0]].tileId = TILE.WALL_OBSIDIAN;
      }
      // Four tactical obsidian cover pillars
      var pillars = [[7, 7], [16, 7], [7, 16], [16, 16]];
      for (var pi = 0; pi < pillars.length; pi++) {
        grid[pillars[pi][1]][pillars[pi][0]].tileId = TILE.WALL_OBSIDIAN;
      }
      // Corner lava braziers
      var braziers = [[5, 4], [18, 4], [5, 19], [18, 19]];
      for (var bi = 0; bi < braziers.length; bi++) {
        grid[braziers[bi][1]][braziers[bi][0]].tileId = TILE.FLOOR_LAVA;
      }
      // Two side healing wells for emergency sustain + Final Black-Market Merchant at entrance safe zone
      grid[12][5].tileId = TILE.HEALING_WELL;
      grid[12][18].tileId = TILE.HEALING_WELL;
      grid[18][10].tileId = TILE.MERCHANT_CAMP;

      return {
        grid: grid,
        rooms: [{ x: 3, y: 3, w: 18, h: 18, cx: 12, cy: 12 }],
        spawn: { x: 12, y: 18 },
        stairs: null,
        gatekeeperPos: null,
        bossPos: { x: 12, y: 9 },
        monsterSpots: [],
        poiPositions: [{ x: 5, y: 12 }, { x: 18, y: 12 }, { x: 10, y: 18 }]
      };
    }

    // === B1F ~ B4F: Multi-Room Procedural Roguelike Dungeon (7~9 non-overlapping rooms + loop corridors) ===
    var rooms = [];
    var targetRooms = 7 + Math.min(2, Math.floor((floor + 1) / 2));
    var attempts = 0;
    while (rooms.length < targetRooms && attempts < 140) {
      attempts++;
      var rw = randInt(3, 6);
      var rh = randInt(3, 6);
      var rx = randInt(1, MAP_W - rw - 2);
      var ry = randInt(1, MAP_H - rh - 2);
      var overlaps = false;
      for (var ri = 0; ri < rooms.length; ri++) {
        var o = rooms[ri];
        if (rx <= o.x + o.w + 1 && rx + rw + 1 >= o.x && ry <= o.y + o.h + 1 && ry + rh + 1 >= o.y) {
          overlaps = true;
          break;
        }
      }
      if (!overlaps) {
        var room = { x: rx, y: ry, w: rw, h: rh, cx: rx + Math.floor(rw / 2), cy: ry + Math.floor(rh / 2) };
        rooms.push(room);
        carveRect(grid, rx, ry, rw, rh, floorTile);
      }
    }

    // Guarantee at least 5 rooms even on extreme RNG
    if (rooms.length < 5) {
      var fallback = [
        { x: 2, y: 2, w: 4, h: 4 }, { x: 17, y: 2, w: 4, h: 4 },
        { x: 9, y: 9, w: 5, h: 5 }, { x: 2, y: 17, w: 4, h: 4 }, { x: 17, y: 17, w: 4, h: 4 }
      ];
      for (var fi = 0; fi < fallback.length; fi++) {
        var fr = fallback[fi];
        fr.cx = fr.x + Math.floor(fr.w / 2);
        fr.cy = fr.y + Math.floor(fr.h / 2);
        rooms.push(fr);
        carveRect(grid, fr.x, fr.y, fr.w, fr.h, floorTile);
      }
    }

    // Connect all rooms via Minimum Spanning Tree (guarantees 100% connectivity)
    var connected = [0];
    var unconnected = [];
    for (var ui = 1; ui < rooms.length; ui++) unconnected.push(ui);
    while (unconnected.length > 0) {
      var bestDist = 99999;
      var bestA = 0;
      var bestBIdx = 0;
      for (var ci = 0; ci < connected.length; ci++) {
        var rA = rooms[connected[ci]];
        for (var uii = 0; uii < unconnected.length; uii++) {
          var rB = rooms[unconnected[uii]];
          var d = Math.abs(rA.cx - rB.cx) + Math.abs(rA.cy - rB.cy);
          if (d < bestDist) {
            bestDist = d;
            bestA = connected[ci];
            bestBIdx = uii;
          }
        }
      }
      var targetIdx = unconnected.splice(bestBIdx, 1)[0];
      connected.push(targetIdx);
      carveCorridor(grid, rooms[bestA].cx, rooms[bestA].cy, rooms[targetIdx].cx, rooms[targetIdx].cy, floorTile, rng() < 0.5);
    }

    // Add 2~3 extra loop corridors for tactical flanking & retreat routes
    var extraLoops = 2 + (rng() < 0.5 ? 1 : 0);
    for (var li = 0; li < extraLoops; li++) {
      var idxA = randInt(0, rooms.length - 1);
      var idxB = randInt(0, rooms.length - 1);
      if (idxA !== idxB) {
        carveCorridor(grid, rooms[idxA].cx, rooms[idxA].cy, rooms[idxB].cx, rooms[idxB].cy, floorTile, rng() < 0.5);
      }
    }

    // Floor-specific environmental texture & safe hazards
    if (floor === 1 || floor === 4) {
      for (var dy = 2; dy < MAP_H - 2; dy++) {
        for (var dx = 2; dx < MAP_W - 2; dx++) {
          if (grid[dy][dx].tileId === floorTile && rng() < 0.08) {
            grid[dy][dx].tileId = TILE.FLOOR_DEBRIS;
          }
        }
      }
    }

    // Pick Spawn room (random room 0) and farthest room by BFS for Stairs + Gatekeeper
    var spawnRoom = rooms[0];
    var spawn = { x: spawnRoom.cx, y: spawnRoom.cy };
    var distMap = bfsReachable(grid, spawn);

    var farthestRoom = rooms[rooms.length - 1];
    var maxRoomDist = -1;
    for (var frIdx = 1; frIdx < rooms.length; frIdx++) {
      var rm = rooms[frIdx];
      var rd = distMap[rm.cx + ',' + rm.cy] || 0;
      if (rd > maxRoomDist) {
        maxRoomDist = rd;
        farthestRoom = rm;
      }
    }

    var stairs = { x: farthestRoom.cx, y: farthestRoom.cy };
    grid[stairs.y][stairs.x].tileId = TILE.STAIRS_LOCKED;

    var forbidden = {};
    var markForbidden = function (x, y) { forbidden[x + ',' + y] = true; };
    markForbidden(spawn.x, spawn.y);
    markForbidden(stairs.x, stairs.y);

    // Gatekeeper guards right beside the sealed stairs
    var gatekeeperPos = null;
    var gkOffsets = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, 1]];
    for (var go = 0; go < gkOffsets.length; go++) {
      var gx = stairs.x + gkOffsets[go][0];
      var gy = stairs.y + gkOffsets[go][1];
      if (gx > 0 && gx < MAP_W - 1 && gy > 0 && gy < MAP_H - 1 && isTilePassable(grid[gy][gx].tileId) && !forbidden[gx + ',' + gy]) {
        gatekeeperPos = { x: gx, y: gy };
        markForbidden(gx, gy);
        break;
      }
    }
    if (!gatekeeperPos) {
      gatekeeperPos = { x: Math.max(1, stairs.x - 1), y: stairs.y };
      grid[gatekeeperPos.y][gatekeeperPos.x].tileId = floorTile;
      markForbidden(gatekeeperPos.x, gatekeeperPos.y);
    }

    // Distribute POIs across remaining rooms: Merchant, Dark Altar, Healing Well, 2~3 Treasure Chests
    var middleRooms = [];
    for (var mri = 1; mri < rooms.length; mri++) {
      if (rooms[mri] !== farthestRoom) middleRooms.push(rooms[mri]);
    }
    // Shuffle middle rooms
    for (var sh = middleRooms.length - 1; sh > 0; sh--) {
      var sw = Math.floor(rng() * (sh + 1));
      var tmp = middleRooms[sh];
      middleRooms[sh] = middleRooms[sw];
      middleRooms[sw] = tmp;
    }

    var poiPositions = [stairs];
    var placePoiInRoom = function (rm, tid) {
      if (!rm) return null;
      var candidates = [
        { x: rm.cx, y: rm.cy },
        { x: rm.x + 1, y: rm.y + 1 },
        { x: rm.x + rm.w - 1, y: rm.y + rm.h - 1 },
        { x: rm.x, y: rm.y + rm.h - 1 }
      ];
      for (var c = 0; c < candidates.length; c++) {
        var pt = candidates[c];
        if (pt.x > 0 && pt.x < MAP_W - 1 && pt.y > 0 && pt.y < MAP_H - 1 && isTilePassable(grid[pt.y][pt.x].tileId) && !forbidden[pt.x + ',' + pt.y]) {
          grid[pt.y][pt.x].tileId = tid;
          markForbidden(pt.x, pt.y);
          poiPositions.push(pt);
          return pt;
        }
      }
      return null;
    };

    placePoiInRoom(middleRooms[0] || rooms[1], TILE.MERCHANT_CAMP);
    placePoiInRoom(middleRooms[1] || rooms[2], TILE.HEALING_WELL);
    placePoiInRoom(middleRooms[2] || rooms[3], TILE.DARK_ALTAR);
    placePoiInRoom(middleRooms[3] || rooms[1], TILE.TREASURE_CHEST);
    placePoiInRoom(middleRooms[4] || rooms[2], TILE.TREASURE_CHEST);
    if (middleRooms[5]) placePoiInRoom(middleRooms[5], TILE.HEALING_WELL);

    // Add floor-specific hazards (B2F water pockets, B3F/B4F lava patches) while verifying 100% BFS connectivity
    if (floor === 2) {
      // Water chasm pockets near walls in larger rooms (never breaking connectivity)
      for (var wi = 1; wi < rooms.length; wi++) {
        var wrm = rooms[wi];
        if (wrm.w >= 4 && wrm.h >= 4) {
          var wx = wrm.x + (rng() < 0.5 ? 0 : wrm.w - 1);
          var wy = wrm.y + (rng() < 0.5 ? 0 : wrm.h - 1);
          if (!forbidden[wx + ',' + wy]) {
            var oldTid = grid[wy][wx].tileId;
            grid[wy][wx].tileId = TILE.WATER_CHASM;
            var checkVis = bfsReachable(grid, spawn);
            var allOk = true;
            for (var pk = 0; pk < poiPositions.length; pk++) {
              if (checkVis[poiPositions[pk].x + ',' + poiPositions[pk].y] === undefined) { allOk = false; break; }
            }
            if (!allOk) grid[wy][wx].tileId = oldTid;
            else markForbidden(wx, wy);
          }
        }
      }
    } else if (floor === 3 || floor === 4) {
      var lavaBudget = floor === 3 ? 10 : 7;
      var lavaPlaced = 0;
      for (var ly = 2; ly < MAP_H - 2 && lavaPlaced < lavaBudget; ly++) {
        for (var lx = 2; lx < MAP_W - 2 && lavaPlaced < lavaBudget; lx++) {
          if (grid[ly][lx].tileId === floorTile && !forbidden[lx + ',' + ly] && Math.abs(lx - spawn.x) + Math.abs(ly - spawn.y) >= 4) {
            if (rng() < 0.045) {
              grid[ly][lx].tileId = TILE.FLOOR_LAVA;
              markForbidden(lx, ly);
              lavaPlaced++;
            }
          }
        }
      }
    }

    // Place Spike & Curse Traps in corridors / room entries
    var trapCandidates = [];
    for (var ty = 2; ty < MAP_H - 2; ty++) {
      for (var tx = 2; tx < MAP_W - 2; tx++) {
        if ((grid[ty][tx].tileId === floorTile || grid[ty][tx].tileId === TILE.FLOOR_DEBRIS) && !forbidden[tx + ',' + ty]) {
          if (Math.abs(tx - spawn.x) + Math.abs(ty - spawn.y) < 3) continue;
          trapCandidates.push({ x: tx, y: ty });
        }
      }
    }
    var trapsPlaced = 0;
    var usedTraps = {};
    while (trapsPlaced < theme.trapCount && trapCandidates.length > 0) {
      var tIdx = Math.floor(rng() * trapCandidates.length);
      var tc = trapCandidates.splice(tIdx, 1)[0];
      var nearTrap = false;
      for (var ndy = -1; ndy <= 1; ndy++) {
        for (var ndx = -1; ndx <= 1; ndx++) {
          if (usedTraps[(tc.x + ndx) + ',' + (tc.y + ndy)]) { nearTrap = true; break; }
        }
      }
      if (nearTrap) continue;
      usedTraps[tc.x + ',' + tc.y] = true;
      var isCurse = rng() < (floor >= 2 ? 0.45 : 0.3);
      grid[tc.y][tc.x].tileId = isCurse ? TILE.TRAP_CURSE : TILE.TRAP_SPIKE;
      grid[tc.y][tc.x].trap = {
        type: isCurse ? 'CURSE' : 'SPIKE',
        triggered: false,
        disarmed: false,
        damage: 4 + floor * 2
      };
      markForbidden(tc.x, tc.y);
      trapsPlaced++;
    }

    // Collect monster spawn spots (avoid spawn room, traps, POIs)
    var monsterSpots = [];
    var spotPool = [];
    for (var sy = 2; sy < MAP_H - 2; sy++) {
      for (var sx = 2; sx < MAP_W - 2; sx++) {
        if ((grid[sy][sx].tileId === floorTile || grid[sy][sx].tileId === TILE.FLOOR_DEBRIS) && !forbidden[sx + ',' + sy]) {
          if (Math.abs(sx - spawn.x) + Math.abs(sy - spawn.y) >= 4) {
            spotPool.push({ x: sx, y: sy });
          }
        }
      }
    }
    while (monsterSpots.length < theme.monsterCount && spotPool.length > 0) {
      var mIdx = Math.floor(rng() * spotPool.length);
      var sp = spotPool.splice(mIdx, 1)[0];
      monsterSpots.push(sp);
    }

    return {
      grid: grid,
      rooms: rooms,
      spawn: spawn,
      stairs: stairs,
      gatekeeperPos: gatekeeperPos,
      bossPos: null,
      monsterSpots: monsterSpots,
      poiPositions: poiPositions
    };
  }

  // ============================================================================
  // 2. UNIT, MONSTER & FLOOR SETUP
  // ============================================================================

  function createSoloHero(heroDef, x, y) {
    var baseKws = Array.isArray(heroDef.keywords) ? heroDef.keywords.slice() : [];
    return {
      id: heroDef.id,
      classId: heroDef.id,
      name: heroDef.name,
      fullName: heroDef.name + ' (' + heroDef.title + ')',
      className: heroDef.title,
      roleLabel: heroDef.roleLabel,
      combatRole: heroDef.combatRole,
      icon: heroDef.icon,
      spriteFrame: heroDef.spriteFrame,
      abyssFrame: typeof heroDef.abyssFrame === 'number' ? heroDef.abyssFrame : undefined,
      isPlayer: true,
      alive: true,
      x: x,
      y: y,
      level: 1,
      xp: 0,
      xpToNext: 35,
      atk: heroDef.atk,
      hp: heroDef.maxHp,
      maxHp: heroDef.maxHp,
      armor: heroDef.maxArmor,
      maxArmor: heroDef.maxArmor,
      gold: 80,
      potions: 3,
      maxPotions: 5,
      guardTurns: 0,
      notoriety: 0,
      keywords: baseKws,
      hasDivineShield: baseKws.indexOf('DIVINE_SHIELD') !== -1,
      heroPower: {
        id: heroDef.power.id,
        name: heroDef.power.name,
        desc: heroDef.power.desc,
        cooldown: heroDef.power.cooldown,
        targetType: heroDef.power.targetType,
        range: heroDef.power.range || 0
      },
      powerCooldown: 0,
      heroPowerCooldown: 0,
      dashCooldown: 0,
      activeBuff: null,
      equipments: [],
      spiritRelics: []
    };
  }

  function spawnFloorMonsters(floor, layout, rng, AT) {
    var theme = AT.getFloorTheme(floor);
    var monsters = [];

    if (floor === 5) {
      var bDef = theme.boss;
      monsters.push({
        id: bDef.id,
        name: bDef.name,
        kind: 'ABYSS_DRAGON',
        category: 'ABYSS_BOSS',
        isGatekeeper: false,
        isBoss: true,
        combatRole: bDef.combatRole,
        spriteFrame: bDef.spriteFrame,
        abyssFrame: bDef.abyssFrame,
        x: layout.bossPos.x,
        y: layout.bossPos.y,
        atk: bDef.atk,
        hp: bDef.maxHp,
        maxHp: bDef.maxHp,
        armor: bDef.maxArmor,
        maxArmor: bDef.maxArmor,
        keywords: [],
        alive: true,
        xpReward: 0,
        goldReward: 0,
        weakenTurns: 0,
        weakenAmt: 0,
        vulnerableTurns: 0,
        patternStep: 0
      });
      return monsters;
    }

    // Floor Gatekeeper
    if (theme.gatekeeper && layout.gatekeeperPos) {
      var gk = theme.gatekeeper;
      monsters.push({
        id: 'gatekeeper_b' + floor,
        name: gk.name,
        kind: 'GATEKEEPER',
        category: 'GATEKEEPER',
        isGatekeeper: true,
        isBoss: false,
        combatRole: gk.combatRole,
        spriteFrame: gk.spriteFrame,
        x: layout.gatekeeperPos.x,
        y: layout.gatekeeperPos.y,
        atk: gk.atk,
        hp: gk.maxHp,
        maxHp: gk.maxHp,
        armor: gk.maxArmor,
        maxArmor: gk.maxArmor,
        keywords: floor >= 3 ? ['PIERCE'] : [],
        alive: true,
        xpReward: gk.xpReward,
        goldReward: gk.goldReward,
        telegraphKind: gk.telegraphKind,
        telegraphInterval: gk.telegraphInterval,
        telegraphDamage: gk.telegraphDamage,
        telegraphName: gk.telegraphName,
        telegraphCd: 1,
        weakenTurns: 0,
        weakenAmt: 0,
        vulnerableTurns: 0
      });
    }

    // Floor Monsters scaled by floor depth
    for (var i = 0; i < layout.monsterSpots.length; i++) {
      var spot = layout.monsterSpots[i];
      var tpl = AT.MONSTER_TEMPLATES[(i + floor + Math.floor(rng() * AT.MONSTER_TEMPLATES.length)) % AT.MONSTER_TEMPLATES.length];
      var atk = tpl.atkBase + Math.floor((floor - 1) * 1.8);
      var maxHp = tpl.hpBase + (floor - 1) * 9;
      var maxArmor = tpl.armorBase + Math.floor((floor - 1) * 0.6);
      monsters.push({
        id: 'mon_b' + floor + '_' + i,
        name: tpl.name + ' (B' + floor + 'F)',
        kind: tpl.kind,
        category: 'DUNGEON_MONSTER',
        isGatekeeper: false,
        isBoss: false,
        combatRole: tpl.combatRole,
        spriteFrame: tpl.spriteFrame,
        x: spot.x,
        y: spot.y,
        atk: atk,
        hp: maxHp,
        maxHp: maxHp,
        armor: maxArmor,
        maxArmor: maxArmor,
        keywords: Array.isArray(tpl.keywords) ? tpl.keywords.slice() : [],
        alive: true,
        xpReward: tpl.xp + (floor - 1) * 7,
        goldReward: tpl.gold + (floor - 1) * 8,
        weakenTurns: 0,
        weakenAmt: 0,
        vulnerableTurns: 0
      });
    }
    return monsters;
  }

  function updateFog(state, extraRadius) {
    var hero = state.heroes[0];
    if (!hero) return;
    for (var y = 0; y < MAP_H; y++) {
      for (var x = 0; x < MAP_W; x++) {
        if (state.grid[y][x].fog === 2) state.grid[y][x].fog = 1;
      }
    }
    var radius = state.floor === 5 ? 12 : (extraRadius || 5);
    for (var dy = -radius; dy <= radius; dy++) {
      for (var dx = -radius; dx <= radius; dx++) {
        var nx = hero.x + dx;
        var ny = hero.y + dy;
        if (inBounds(nx, ny) && (dx * dx + dy * dy) <= radius * radius + 2) {
          state.grid[ny][nx].fog = 2;
        }
      }
    }
  }

  function getMonsterAt(state, x, y) {
    for (var i = 0; i < state.monsters.length; i++) {
      if (state.monsters[i].alive && state.monsters[i].x === x && state.monsters[i].y === y) {
        return state.monsters[i];
      }
    }
    return null;
  }

  function checkAffinity(attackerRole, defenderRole) {
    var CT = getCoreTypes();
    if (!CT || !CT.CLASS_AFFINITY) return false;
    return CT.CLASS_AFFINITY[attackerRole] === defenderRole;
  }

  function hasKeyword(unit, kw) {
    return Array.isArray(unit.keywords) && unit.keywords.indexOf(kw) !== -1;
  }

  function addKeyword(unit, kw) {
    if (!Array.isArray(unit.keywords)) unit.keywords = [];
    if (unit.keywords.indexOf(kw) === -1) unit.keywords.push(kw);
    if (kw === 'DIVINE_SHIELD') unit.hasDivineShield = true;
  }

  function getHeroEffectiveAtk(state, hero) {
    var bonus = 0;
    if (state.lowHpAtkBonus && hero.hp <= Math.floor(hero.maxHp * 0.5)) {
      bonus += state.lowHpAtkBonus;
    }
    return hero.atk + bonus;
  }

  function getGimmickLevel(state, key) {
    if (!state || !state.gimmickLevels) return 0;
    return Number(state.gimmickLevels[key]) || 0;
  }

  function hasGimmick(state, key) {
    return getGimmickLevel(state, key) > 0;
  }

  function applyDamageToHero(state, hero, rawDmg, opts) {
    var o = opts || {};
    var dmg = Math.max(0, Math.round(rawDmg));
    if (hero.guardTurns > 0 && dmg > 0) {
      dmg = Math.max(1, Math.floor(dmg * 0.5));
    }
    if (dmg <= 0) return { hpDamage: 0, armorDamage: 0, blockedByShield: false };
    if (hero.hasDivineShield && !o.ignoreShield) {
      hero.hasDivineShield = false;
      return { hpDamage: 0, armorDamage: 0, blockedByShield: true };
    }
    var armorDmg = 0;
    if (!o.pierce && hero.armor > 0) {
      var effArmor = Math.max(0, hero.armor - (o.ignoreArmor || 0));
      armorDmg = Math.min(effArmor, dmg);
      hero.armor = Math.max(0, hero.armor - armorDmg);
      dmg -= armorDmg;
    }
    var hpDmg = Math.max(0, dmg);
    hero.hp = Math.max(0, hero.hp - hpDmg);
    if (hero.hp <= 0) hero.alive = false;
    return { hpDamage: hpDmg, armorDamage: armorDmg, blockedByShield: false };
  }

  function applyDamageToMonster(monster, rawDmg, opts) {
    var o = opts || {};
    var dmg = Math.max(1, Math.round(rawDmg));
    if (monster.vulnerableTurns > 0) {
      dmg = Math.round(dmg * 1.5);
    }
    var armorDmg = 0;
    if (!o.pierce && monster.armor > 0) {
      var effArmor = Math.max(0, monster.armor - (o.ignoreArmor || 0));
      armorDmg = Math.min(effArmor, Math.floor(dmg * 0.6));
      monster.armor = Math.max(0, monster.armor - armorDmg);
      dmg = Math.max(1, dmg - armorDmg);
    }
    monster.hp = Math.max(0, monster.hp - dmg);
    if (monster.hp <= 0) monster.alive = false;
    return { hpDamage: dmg, armorDamage: armorDmg, blockedByShield: false };
  }

  function grantXpAndLevelUp(state, hero, xpGain) {
    if (!xpGain || xpGain <= 0 || !hero.alive) return;
    hero.xp += xpGain;
    while (hero.xp >= hero.xpToNext && hero.level < 12) {
      hero.xp -= hero.xpToNext;
      hero.level += 1;
      hero.xpToNext = Math.round(hero.xpToNext * 1.32 + 12);
      hero.atk += 1;
      hero.maxHp += 5;
      hero.hp = clamp(hero.hp + 8, 1, hero.maxHp);
      if (hero.level % 2 === 0) {
        hero.maxArmor = Math.min(16, hero.maxArmor + 1);
        hero.armor = clamp(hero.armor + 1, 0, hero.maxArmor);
      }
      state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: 8, armorGain: 1, actorName: '레벨업!' });
      pushBroadcast(state, 'LEVEL_MILESTONE', '▲ [레벨 업! Lv.' + hero.level + '] 공격력 +1 · 최대 HP +5 · 체력 +8 회복!');
    }
  }

  function buildGimmickOffer(rel, curLv, AT) {
    if (rel.isOverflowFallback) {
      return {
        id: rel.id,
        icon: rel.icon,
        name: rel.name,
        tier: rel.tier,
        badge: rel.badge,
        artAtlas: rel.artAtlas,
        artFrame: rel.artFrame,
        gimmick: null,
        auraColor: rel.auraColor,
        flavor: rel.flavor,
        currentLevel: 0,
        nextLevel: 1,
        maxLevel: 1,
        isUpgrade: false,
        isOverflowFallback: true,
        shopCost: rel.shopCost || 60,
        visualTag: rel.visualTag,
        desc: rel.desc,
        upgradeNote: '공 +3 · 최대 HP +10 · HP/방어 풀회복',
        atk: rel.atk || 0,
        maxHp: rel.maxHp || 0
      };
    }
    var maxLv = rel.maxLevel || 1;
    var nextLv = Math.min(maxLv, curLv + 1);
    var prevSpec = curLv > 0 ? AT.getRelicLevelSpec(rel, curLv) : null;
    var nextSpec = AT.getRelicLevelSpec(rel, nextLv) || rel;
    return {
      id: rel.id,
      icon: rel.icon,
      name: rel.name,
      tier: rel.tier,
      badge: rel.badge,
      artAtlas: rel.artAtlas,
      artFrame: rel.artFrame,
      gimmick: rel.gimmick,
      auraColor: rel.auraColor,
      flavor: rel.flavor,
      currentLevel: curLv,
      nextLevel: nextLv,
      maxLevel: maxLv,
      isUpgrade: curLv > 0,
      isOverflowFallback: false,
      shopCost: rel.shopCost || (rel.tier === 'epic' ? 80 : 50),
      visualTag: nextSpec.visualTag || rel.visualTag,
      desc: nextSpec.desc || rel.desc,
      upgradeNote: nextSpec.upgradeNote || '',
      prevSpec: prevSpec ? {
        level: prevSpec.level,
        visualTag: prevSpec.visualTag,
        damage: prevSpec.damage,
        range: prevSpec.range,
        radius: prevSpec.radius,
        interval: prevSpec.interval
      } : null,
      atk: nextSpec.atk || 0,
      maxHp: nextSpec.maxHp || 0,
      maxArmor: nextSpec.maxArmor || 0,
      keyword: nextSpec.keyword || null,
      dashCdReduce: nextSpec.dashCdReduce || 0,
      powerCdReduce: nextSpec.powerCdReduce || 0,
      trapImmune: Boolean(nextSpec.trapImmune),
      trapResist: Boolean(nextSpec.trapResist)
    };
  }

  function rollGimmickChoices(state, AT, source, salt) {
    var allowedTiers = source === 'MERCHANT' ? ['epic', 'rare'] : ['legendary', 'epic'];
    var maxSlots = state.maxGimmickSlots || AT.MAX_GIMMICK_SLOTS || 4;
    var ownedCount = Array.isArray(state.collectedRelics) ? state.collectedRelics.length : 0;
    var slotsFull = ownedCount >= maxSlots;

    var ownedUpgrades = [];
    var freshPool = [];
    for (var i = 0; i < AT.ABYSS_RELICS.length; i++) {
      var rel = AT.ABYSS_RELICS[i];
      if (allowedTiers.indexOf(rel.tier) === -1) continue;
      var curLv = getGimmickLevel(state, rel.gimmick);
      var maxLv = rel.maxLevel || 1;
      if (curLv >= maxLv) continue;
      if (curLv > 0) {
        ownedUpgrades.push({ rel: rel, curLv: curLv });
      } else if (!slotsFull) {
        freshPool.push({ rel: rel, curLv: 0 });
      }
    }

    var allEligible = ownedUpgrades.concat(freshPool);
    if (allEligible.length === 0) {
      return [buildGimmickOffer(AT.OVERFLOW_BLESSING, 0, AT)];
    }

    var rng = makeRng(state.seed + state.floor * 7919 + state.turn * 31 + (salt || 0) * 1301 + (source === 'MERCHANT' ? 503 : 107));
    var shuffle = function (arr) {
      var copy = arr.slice();
      for (var k = copy.length - 1; k > 0; k--) {
        var j = Math.floor(rng() * (k + 1));
        var t = copy[k];
        copy[k] = copy[j];
        copy[j] = t;
      }
      return copy;
    };

    var picks = [];
    var pickedIds = {};
    var addPick = function (entry) {
      if (!entry || pickedIds[entry.rel.id] || picks.length >= 3) return false;
      pickedIds[entry.rel.id] = true;
      picks.push(buildGimmickOffer(entry.rel, entry.curLv, AT));
      return true;
    };

    var shOwned = shuffle(ownedUpgrades);
    var shFresh = shuffle(freshPool);

    if (source === 'MERCHANT') {
      // Guarantee at least 1 owned-gimmick evolution card when available (helps Rare Lv.5 / Epic Lv.3 builds!)
      if (shOwned.length > 0) addPick(shOwned[0]);
      // Ensure mix of rare & epic when slots aren't full
      var rest = shuffle(shOwned.slice(1).concat(shFresh));
      for (var m = 0; m < rest.length && picks.length < 3; m++) addPick(rest[m]);
    } else {
      // GATEKEEPER: Legendary ~ Epic! Guarantee at least 1 Legendary when eligible and slots allow
      var legFresh = shuffle(freshPool.filter(function (e) { return e.rel.tier === 'legendary'; }));
      if (legFresh.length > 0) addPick(legFresh[0]);
      if (shOwned.length > 0 && picks.length < 3) addPick(shOwned[0]);
      var restG = shuffle(shOwned.slice(1).concat(shFresh));
      for (var g = 0; g < restG.length && picks.length < 3; g++) addPick(restG[g]);
    }

    return picks;
  }

  function applyGimmickPick(state, hero, relicId, AT) {
    var rel = AT.getRelicById(relicId);
    if (!rel) return null;

    if (rel.isOverflowFallback) {
      hero.atk += (rel.atk || 3);
      hero.maxHp += (rel.maxHp || 10);
      hero.hp = hero.maxHp;
      hero.armor = hero.maxArmor;
      state.lastAbyssFx.push({
        type: 'RELIC_AWAKEN',
        x: hero.x,
        y: hero.y,
        name: rel.name,
        tier: 'legendary',
        color: rel.auraColor || 0xfde047,
        level: 1,
        maxLevel: 1,
        isUpgrade: false
      });
      pushBroadcast(state, 'SPIRIT_RELIC', '🌟 [심연 초월 각성!] 영구 공+3 · 최대 HP+10 · HP/방어 완전 회복!');
      return { relic: rel, level: 1, isUpgrade: false };
    }

    if (!state.gimmickLevels) state.gimmickLevels = {};
    if (!Array.isArray(state.activeGimmicks)) state.activeGimmicks = [];
    if (!Array.isArray(state.collectedRelics)) state.collectedRelics = [];

    var maxSlots = state.maxGimmickSlots || AT.MAX_GIMMICK_SLOTS || 4;
    var prevLv = getGimmickLevel(state, rel.gimmick);
    var maxLv = rel.maxLevel || 1;
    if (prevLv >= maxLv) return null;
    if (prevLv === 0 && state.collectedRelics.length >= maxSlots) return null;

    var nextLv = prevLv + 1;
    var spec = AT.getRelicLevelSpec(rel, nextLv) || rel;
    state.gimmickLevels[rel.gimmick] = nextLv;
    if (rel.gimmick && state.activeGimmicks.indexOf(rel.gimmick) === -1) {
      state.activeGimmicks.push(rel.gimmick);
    }

    // Update existing slot or append new slot (strictly <= MAX_GIMMICK_SLOTS)
    var updated = false;
    for (var i = 0; i < state.collectedRelics.length; i++) {
      if (state.collectedRelics[i].id === rel.id) {
        state.collectedRelics[i] = {
          id: rel.id,
          icon: rel.icon,
          name: rel.name,
          tier: rel.tier,
          badge: rel.badge,
          gimmick: rel.gimmick,
          auraColor: rel.auraColor,
          level: nextLv,
          maxLevel: maxLv,
          visualTag: spec.visualTag || rel.visualTag,
          desc: spec.desc || rel.desc
        };
        updated = true;
        break;
      }
    }
    if (!updated) {
      state.collectedRelics.push({
        id: rel.id,
        icon: rel.icon,
        name: rel.name,
        tier: rel.tier,
        badge: rel.badge,
        gimmick: rel.gimmick,
        auraColor: rel.auraColor,
        level: nextLv,
        maxLevel: maxLv,
        visualTag: spec.visualTag || rel.visualTag,
        desc: spec.desc || rel.desc
      });
    }

    // Apply per-level stat/keyword/passive upgrades
    if (spec.atk) hero.atk += spec.atk;
    if (spec.maxHp) { hero.maxHp += spec.maxHp; hero.hp = clamp(hero.hp + spec.maxHp, 1, hero.maxHp); }
    if (spec.maxArmor) { hero.maxArmor = Math.min(18, hero.maxArmor + spec.maxArmor); hero.armor = hero.maxArmor; }
    if (spec.keyword) addKeyword(hero, spec.keyword);
    if (spec.powerCdReduce) state.powerCdReduce = Math.min(2, (state.powerCdReduce || 0) + spec.powerCdReduce);
    if (spec.dashCdReduce) state.dashCdReduce = Math.min(2, (state.dashCdReduce || 0) + spec.dashCdReduce);
    if (spec.trapResist) state.trapResist = true;
    if (spec.trapImmune) state.trapImmune = true;

    var lvLabel = maxLv === 1 ? '★ 전설 완성' : ('Lv.' + nextLv + '/' + maxLv + (nextLv === maxLv ? ' 초월!' : ' 진화!'));
    state.lastAbyssFx.push({
      type: 'RELIC_AWAKEN',
      x: hero.x,
      y: hero.y,
      name: rel.name + ' [' + lvLabel + ']',
      tier: rel.tier || 'rare',
      color: rel.auraColor || 0xfacc15,
      level: nextLv,
      maxLevel: maxLv,
      isUpgrade: prevLv > 0
    });
    pushBroadcast(
      state,
      'SPIRIT_RELIC',
      (prevLv > 0 ? '⚡ [기믹 진화!] ' : '✨ [기믹 장착!] ') + '『' + rel.name + '』 (' + lvLabel + ') — ' + (spec.visualTag || spec.desc)
    );
    return { relic: rel, level: nextLv, maxLevel: maxLv, isUpgrade: prevLv > 0 };
  }

  function handleMonsterDeath(state, hero, mon, AT) {
    state.stats.monstersSlain += 1;
    if (mon.goldReward > 0) hero.gold += mon.goldReward;
    // Battle Momentum: slaying a foe restores +4 HP, +2 Armor, and recharges Divine Shield if owned!
    if (hero.alive) {
      hero.hp = clamp(hero.hp + 4, 1, hero.maxHp);
      hero.armor = clamp(hero.armor + 2, 0, hero.maxArmor);
      if (hasKeyword(hero, 'DIVINE_SHIELD')) hero.hasDivineShield = true;
    }
    grantXpAndLevelUp(state, hero, mon.xpReward || 0);

    // Clear any telegraphs belonging to this dead monster
    state.telegraphs = state.telegraphs.filter(function (tg) { return tg.ownerId !== mon.id; });

    if (mon.isGatekeeper) {
      state.stairsSealed = false;
      if (state.stairsPos && inBounds(state.stairsPos.x, state.stairsPos.y)) {
        state.grid[state.stairsPos.y][state.stairsPos.x].tileId = TILE.STAIRS_OPEN;
        state.lastAbyssFx.push({ type: 'STAIRS_UNSEAL', x: state.stairsPos.x, y: state.stairsPos.y });
      }
      state.pendingRelicChoices = rollGimmickChoices(state, AT, 'GATEKEEPER', 0);
      pushBroadcast(state, 'BOSS_SLAIN', '🔓 [층 수호자 격파!] ' + mon.name + ' 토벌! 하강 계단 봉인이 해제되고 전설~영웅 기믹 3지선다가 열렸습니다!');
    } else if (mon.id === 'abyss_dragon_boss') {
      state.status = 'VICTORY';
      state.winner = {
        isPlayer: true,
        name: hero.fullName,
        reason: '🐉 단신으로 B5F 『어비스 드래곤』을 토벌하고 심연의 미궁을 제패했습니다!'
      };
      pushBroadcast(state, 'VICTORY', '👑🐉 [심연 제패!] ' + hero.fullName + '이(가) 단신으로 어비스 드래곤을 토벌했습니다!');
    }
  }

  // ============================================================================
  // 3. TELEGRAPH PATTERN GENERATORS (GATEKEEPERS & 2-PHASE ABYSS DRAGON)
  // ============================================================================

  function collectValidTiles(state, rawCoords) {
    var seen = {};
    var out = [];
    for (var i = 0; i < rawCoords.length; i++) {
      var x = rawCoords[i][0];
      var y = rawCoords[i][1];
      var key = x + ',' + y;
      if (!seen[key] && isWalkable(state, x, y)) {
        seen[key] = true;
        out.push({ x: x, y: y });
      }
    }
    return out;
  }

  function buildGatekeeperTelegraph(state, gk, hero) {
    var coords = [];
    var k = gk.telegraphKind;
    if (k === 'CROSS') {
      for (var d = 1; d <= 3; d++) {
        coords.push([gk.x + d, gk.y], [gk.x - d, gk.y], [gk.x, gk.y + d], [gk.x, gk.y - d]);
      }
    } else if (k === 'RING3X3') {
      for (var ry = -2; ry <= 2; ry++) {
        for (var rx = -2; rx <= 2; rx++) {
          if (Math.abs(rx) + Math.abs(ry) >= 1 && Math.abs(rx) + Math.abs(ry) <= 2) {
            coords.push([gk.x + rx, gk.y + ry]);
          }
        }
      }
    } else if (k === 'LINE') {
      var sdx = hero.x === gk.x ? 0 : (hero.x > gk.x ? 1 : -1);
      var sdy = hero.y === gk.y ? 0 : (hero.y > gk.y ? 1 : -1);
      if (Math.abs(hero.x - gk.x) >= Math.abs(hero.y - gk.y)) sdy = 0;
      else sdx = 0;
      for (var step = 1; step <= 4; step++) {
        coords.push([gk.x + sdx * step, gk.y + sdy * step]);
        if (sdx !== 0) {
          coords.push([gk.x + sdx * step, gk.y - 1], [gk.x + sdx * step, gk.y + 1]);
        } else {
          coords.push([gk.x - 1, gk.y + sdy * step], [gk.x + 1, gk.y + sdy * step]);
        }
      }
    } else {
      // STAR (Cross + Diagonal 2 tiles)
      for (var s = 1; s <= 2; s++) {
        coords.push(
          [gk.x + s, gk.y], [gk.x - s, gk.y], [gk.x, gk.y + s], [gk.x, gk.y - s],
          [gk.x + s, gk.y + s], [gk.x - s, gk.y - s], [gk.x + s, gk.y - s], [gk.x - s, gk.y + s]
        );
      }
    }
    var tiles = collectValidTiles(state, coords);
    if (tiles.length === 0) return null;
    return {
      id: 'tg_' + gk.id + '_' + state.turn,
      ownerId: gk.id,
      kind: k,
      name: gk.telegraphName || '수호자 강타',
      damage: gk.telegraphDamage || 14,
      turnsLeft: 1,
      tiles: tiles
    };
  }

  function buildDragonTelegraph(state, boss, hero, AT) {
    var bDef = AT.getFloorTheme(5).boss;
    var step = boss.patternStep % (state.bossPhase >= 2 ? 3 : 2);
    boss.patternStep += 1;
    var coords = [];
    var kind = 'BREATH';
    var name = '심연 화염 브레스';
    var dmg = bDef.breathDamage;

    if (step === 0) {
      // Cone / wide beam toward player (length 6, width 3)
      kind = 'BREATH';
      name = '심연 화염 브레스';
      dmg = bDef.breathDamage + (state.bossPhase >= 2 ? 3 : 0);
      var dx = hero.x - boss.x;
      var dy = hero.y - boss.y;
      var dirX = 0;
      var dirY = 0;
      if (Math.abs(dx) >= Math.abs(dy)) dirX = dx >= 0 ? 1 : -1;
      else dirY = dy >= 0 ? 1 : -1;
      for (var l = 1; l <= 6; l++) {
        var cx = boss.x + dirX * l;
        var cy = boss.y + dirY * l;
        var spread = l >= 3 ? 1 : 0;
        for (var sp = -spread; sp <= spread; sp++) {
          coords.push([dirX !== 0 ? cx : cx + sp, dirY !== 0 ? cy : cy + sp]);
        }
      }
    } else if (step === 1) {
      // Tail Sweep ring around Dragon (radius 2)
      kind = 'TAIL_SWEEP';
      name = '어비스 꼬리 휩쓸기';
      dmg = bDef.tailDamage + (state.bossPhase >= 2 ? 2 : 0);
      for (var ty = -2; ty <= 2; ty++) {
        for (var tx = -2; tx <= 2; tx++) {
          if (tx === 0 && ty === 0) continue;
          if (Math.max(Math.abs(tx), Math.abs(ty)) <= 2) {
            coords.push([boss.x + tx, boss.y + ty]);
          }
        }
      }
    } else {
      // Phase 2 Signature: Abyss Meteor Strike (targeted cross on player + 3 random arena pockets)
      kind = 'ABYSS_METEOR';
      name = '멸망의 심연 낙뢰';
      dmg = bDef.meteorDamage;
      var rng = makeRng(state.seed + state.turn * 97 + boss.hp);
      var centers = [{ x: hero.x, y: hero.y }];
      for (var m = 0; m < 3; m++) {
        centers.push({ x: 5 + Math.floor(rng() * 14), y: 5 + Math.floor(rng() * 14) });
      }
      for (var c = 0; c < centers.length; c++) {
        var pt = centers[c];
        coords.push([pt.x, pt.y], [pt.x + 1, pt.y], [pt.x - 1, pt.y], [pt.x, pt.y + 1], [pt.x, pt.y - 1]);
      }
    }

    var tiles = collectValidTiles(state, coords);
    if (tiles.length === 0) return null;
    return {
      id: 'tg_dragon_' + state.turn,
      ownerId: boss.id,
      kind: kind,
      name: name,
      damage: dmg,
      turnsLeft: 1,
      tiles: tiles
    };
  }

  function resolveTelegraphs(state, hero) {
    if (!Array.isArray(state.telegraphs) || state.telegraphs.length === 0) return;
    var remaining = [];
    for (var i = 0; i < state.telegraphs.length; i++) {
      var tg = state.telegraphs[i];
      tg.turnsLeft -= 1;
      if (tg.turnsLeft > 0) {
        remaining.push(tg);
        continue;
      }
      var hitPlayer = false;
      for (var t = 0; t < tg.tiles.length; t++) {
        if (tg.tiles[t].x === hero.x && tg.tiles[t].y === hero.y) {
          hitPlayer = true;
          break;
        }
      }
      if (hitPlayer && hero.alive) {
        var res = applyDamageToHero(state, hero, tg.damage, { pierce: false });
        state.lastAbyssFx.push({
          type: 'TELEGRAPH_BLAST',
          tiles: tg.tiles,
          hitPlayer: true,
          damage: res.hpDamage,
          blocked: res.blockedByShield,
          name: tg.name
        });
        if (res.blockedByShield) {
          pushBroadcast(state, 'DIPLOMACY', '🛡️ [보호막 방어!] 『' + tg.name + '』 장판 피해를 보호막으로 완벽히 막아냈습니다!');
        } else {
          pushBroadcast(state, 'CENTRAL_RAID', '🔥 [장판 피격!] 『' + tg.name + '』에 적중! HP -' + res.hpDamage + (res.armorDamage > 0 ? ' (방어 -' + res.armorDamage + ')' : ''));
        }
      } else {
        // Player dodged! Reward with 1-turn Boss Vulnerability (+35% damage taken!)
        state.stats.telegraphsDodged += 1;
        state.lastAbyssFx.push({
          type: 'TELEGRAPH_BLAST',
          tiles: tg.tiles,
          hitPlayer: false,
          name: tg.name
        });
        for (var m = 0; m < state.monsters.length; m++) {
          if (state.monsters[m].id === tg.ownerId && state.monsters[m].alive) {
            state.monsters[m].vulnerableTurns = 2;
            pushBroadcast(state, 'SPIRIT_RELIC', '⚡ [그로기 빈틈 노출!] 『' + tg.name + '』 회피 성공! ' + state.monsters[m].name + ' 반격 불가 · 받는 피해 +50%!');
            break;
          }
        }
      }
    }
    state.telegraphs = remaining;
  }

  // ============================================================================
  // 4. STATE INITIALIZATION & FLOOR DESCENT
  // ============================================================================

  function createAbyssState(config) {
    var cfg = config || {};
    var CT = getCoreTypes();
    var AT = getAbyssTypes();
    var seed = Number(cfg.seed) || 20260707;
    var heroId = cfg.heroId || cfg.heroClassId || 'paladin';
    var heroDef = AT.getHeroById(heroId);
    var rng = makeRng(seed + 101);
    var layout = generateFloorGrid(1, rng);
    var hero = createSoloHero(heroDef, layout.spawn.x, layout.spawn.y);
    var monsters = spawnFloorMonsters(1, layout, rng, AT);

    var state = {
      mode: (CT && CT.GAME_MODES) ? CT.GAME_MODES.ABYSS_DUNGEON : 'ABYSS_DUNGEON',
      variant: 'SOLO_HARDCORE',
      status: 'PLAYING',
      seed: seed,
      turn: 1,
      floor: 1,
      width: MAP_W,
      height: MAP_H,
      grid: layout.grid,
      heroes: [hero],
      monsters: monsters,
      cityStates: [],
      worldRelics: [],
      playerId: hero.id,
      stairsSealed: true,
      stairsPos: layout.stairs,
      collectedRelics: [],
      activeGimmicks: [],
      gimmickLevels: {},
      maxGimmickSlots: AT.MAX_GIMMICK_SLOTS || 4,
      pendingRelicChoices: null,
      pendingAltarEvent: null,
      pendingMerchantEvent: null,
      telegraphs: [],
      bossPhase: 1,
      healBonus: 0,
      powerCdReduce: 0,
      dashCdReduce: 0,
      passiveArmorRegen: 0,
      trapResist: false,
      trapImmune: hero.id === 'ranger',
      lowHpAtkBonus: 0,
      autoExploreStopReason: null,
      lastCombatResult: null,
      lastAbyssFx: [],
      broadcasts: [],
      stats: {
        monstersSlain: 0,
        trapsDisarmed: 0,
        telegraphsDodged: 0,
        maxFloorReached: 1,
        heroPowersUsed: 0
      },
      winner: null
    };

    updateFog(state);
    pushBroadcast(state, 'CENTRAL_RAID', '🕳️ [B1F 왕궁 지하 납골당] ' + hero.fullName + ' 단신 출정! 층 수호자를 쓰러뜨려 계단 봉인을 해제하세요.');
    return state;
  }

  function descendToNextFloor(state) {
    var AT = getAbyssTypes();
    var nextFloor = clamp(state.floor + 1, 1, 5);
    state.floor = nextFloor;
    state.stats.maxFloorReached = Math.max(state.stats.maxFloorReached, nextFloor);
    var rng = makeRng(state.seed + nextFloor * 4099 + state.turn * 17);
    var layout = generateFloorGrid(nextFloor, rng);
    state.grid = layout.grid;
    state.stairsPos = layout.stairs;
    state.stairsSealed = nextFloor < 5;
    state.telegraphs = [];
    state.pendingAltarEvent = null;
    state.pendingMerchantEvent = null;
    state.bossPhase = 1;

    var hero = state.heroes[0];
    hero.x = layout.spawn.x;
    hero.y = layout.spawn.y;
    hero.hp = clamp(hero.hp + Math.round(hero.maxHp * 0.2), 1, hero.maxHp);
    hero.armor = hero.maxArmor;
    if (hasKeyword(hero, 'DIVINE_SHIELD')) hero.hasDivineShield = true;

    state.monsters = spawnFloorMonsters(nextFloor, layout, rng, AT);
    updateFog(state);

    var theme = AT.getFloorTheme(nextFloor);
    if (nextFloor === 5) {
      pushBroadcast(state, 'CENTRAL_RAID', '🐉 [B5F 어비스 드래곤의 둥지!] 최하층 보스 결전 개시! 붉은 예고 장판을 질주([F])로 회피하고 빈틈을 노리세요!');
    } else {
      pushBroadcast(state, 'BOSS_SLAIN', '⬇️ [' + theme.code + ' ' + theme.name + '] 도착! 방어도 완전 충전 · 체력 20% 회복.');
    }
  }

  // ============================================================================
  // 5. DASH & HERO POWER TARGET HELPERS
  // ============================================================================

  function findDashTargets(state) {
    var hero = state.heroes[0];
    if (!hero || !hero.alive || state.status !== 'PLAYING' || hero.dashCooldown > 0) return [];
    var out = [];
    for (var dy = -2; dy <= 2; dy++) {
      for (var dx = -2; dx <= 2; dx++) {
        var dist = Math.abs(dx) + Math.abs(dy);
        if (dist < 1 || dist > 2) continue;
        var nx = hero.x + dx;
        var ny = hero.y + dy;
        if (!isWalkable(state, nx, ny)) continue;
        if (getMonsterAt(state, nx, ny)) continue;
        out.push({ x: nx, y: ny, distance: dist });
      }
    }
    return out;
  }

  function findPowerTargets(state) {
    var hero = state.heroes[0];
    if (!hero || !hero.alive || !hero.heroPower) return [];
    var range = hero.heroPower.range || 0;
    if (range <= 0) return [];
    var out = [];
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (!m.alive) continue;
      var d = Math.abs(m.x - hero.x) + Math.abs(m.y - hero.y);
      if (d <= range && state.grid[m.y][m.x].fog === 2) {
        out.push({ x: m.x, y: m.y, id: m.id, name: m.name, distance: d });
      }
    }
    out.sort(function (a, b) { return a.distance - b.distance; });
    return out;
  }

  // ============================================================================
  // 6. COMBAT, TRAPS & HERO POWER RESOLUTION
  // ============================================================================

  function resolveSoloClash(state, hero, target, AT) {
    var buff = hero.activeBuff;
    hero.activeBuff = null;

    var heroHasAff = checkAffinity(hero.combatRole, target.combatRole);
    var monHasAff = checkAffinity(target.combatRole, hero.combatRole);

    var heroAtk = getHeroEffectiveAtk(state, hero) + (heroHasAff ? 2 : 0) + (buff && buff.bonusAtk ? buff.bonusAtk : 0);
    var heroPierce = hasKeyword(hero, 'PIERCE') || Boolean(buff && buff.pierce);
    var heroFirst = hasKeyword(hero, 'FIRST_STRIKE') || Boolean(buff && buff.firstStrike);
    var heroLifesteal = hasKeyword(hero, 'LIFESTEAL') || Boolean(buff && buff.lifesteal);

    var monEffAtk = Math.max(1, target.atk - (target.weakenTurns > 0 ? (target.weakenAmt || 0) : 0) + (monHasAff ? 2 : 0));
    var monPierce = hasKeyword(target, 'PIERCE');
    var monFirst = hasKeyword(target, 'FIRST_STRIKE');
    var monStaggered = target.vulnerableTurns > 0;

    var atkRes = null;
    var defRes = null;
    var heroLifestealHeal = 0;

    if (monStaggered) {
      // Staggered boss/gatekeeper (from dodging telegraph!): FREE counter-free punish with +50% damage!
      atkRes = applyDamageToMonster(target, heroAtk, { pierce: heroPierce, ignoreArmor: heroHasAff ? 2 : 0 });
      if (heroLifesteal && atkRes.hpDamage > 0 && hero.alive) {
        heroLifestealHeal = Math.max(2, Math.round(atkRes.hpDamage * (buff && buff.lifesteal ? 0.55 : 0.38)));
        hero.hp = clamp(hero.hp + heroLifestealHeal, 1, hero.maxHp);
      }
      defRes = null;
    } else if (monFirst && !heroFirst) {
      // Defender has exclusive First Strike: strikes hero first
      defRes = applyDamageToHero(state, hero, monEffAtk, { pierce: monPierce, ignoreArmor: monHasAff ? 2 : 0 });
      if (hasKeyword(target, 'LIFESTEAL') && defRes.hpDamage > 0 && target.alive) {
        target.hp = clamp(target.hp + Math.max(2, Math.round(defRes.hpDamage * 0.35)), 1, target.maxHp);
      }
      if (hero.alive) {
        atkRes = applyDamageToMonster(target, heroAtk, { pierce: heroPierce, ignoreArmor: heroHasAff ? 2 : 0 });
        if (heroLifesteal && atkRes.hpDamage > 0) {
          heroLifestealHeal = Math.max(2, Math.round(atkRes.hpDamage * (buff && buff.lifesteal ? 0.55 : 0.38)));
          hero.hp = clamp(hero.hp + heroLifestealHeal, 1, hero.maxHp);
        }
      } else {
        atkRes = { hpDamage: 0, armorDamage: 0, blockedByShield: false };
      }
    } else if (heroFirst && !monFirst) {
      // Attacker has exclusive First Strike: kills prevent counterattack!
      atkRes = applyDamageToMonster(target, heroAtk, { pierce: heroPierce, ignoreArmor: heroHasAff ? 2 : 0 });
      if (heroLifesteal && atkRes.hpDamage > 0 && hero.alive) {
        heroLifestealHeal = Math.max(2, Math.round(atkRes.hpDamage * (buff && buff.lifesteal ? 0.55 : 0.38)));
        hero.hp = clamp(hero.hp + heroLifestealHeal, 1, hero.maxHp);
      }
      if (target.alive) {
        defRes = applyDamageToHero(state, hero, monEffAtk, { pierce: monPierce, ignoreArmor: monHasAff ? 2 : 0 });
        if (hasKeyword(target, 'LIFESTEAL') && defRes.hpDamage > 0 && target.alive) {
          target.hp = clamp(target.hp + Math.max(2, Math.round(defRes.hpDamage * 0.35)), 1, target.maxHp);
        }
      }
    } else {
      // Simultaneous Hearthstone 1v1 exchange (both strike simultaneously)
      atkRes = applyDamageToMonster(target, heroAtk, { pierce: heroPierce, ignoreArmor: heroHasAff ? 2 : 0 });
      if (heroLifesteal && atkRes.hpDamage > 0 && hero.alive) {
        heroLifestealHeal = Math.max(2, Math.round(atkRes.hpDamage * (buff && buff.lifesteal ? 0.55 : 0.38)));
        hero.hp = clamp(hero.hp + heroLifestealHeal, 1, hero.maxHp);
      }
      defRes = applyDamageToHero(state, hero, monEffAtk, { pierce: monPierce, ignoreArmor: monHasAff ? 2 : 0 });
      if (hasKeyword(target, 'LIFESTEAL') && defRes.hpDamage > 0 && target.alive) {
        target.hp = clamp(target.hp + Math.max(2, Math.round(defRes.hpDamage * 0.35)), 1, target.maxHp);
      }
    }

    if (atkRes) {
      atkRes.affinityAdvantage = heroHasAff;
      atkRes.lifestealHeal = heroLifestealHeal;
    }
    if (defRes) {
      defRes.affinityAdvantage = monHasAff;
    }

    // Apply on-kill buff rewards (Berserker Blood Fury, Rogue Ambush, Dark Knight Soul Siphon)
    if (!target.alive && hero.alive && buff) {
      if (buff.onKillHeal) {
        hero.hp = clamp(hero.hp + buff.onKillHeal, 1, hero.maxHp);
        pushBroadcast(state, 'DIPLOMACY', '🩸 [처치 회복] ' + hero.name + ' 체력 +' + buff.onKillHeal + ' 회복!');
      }
      if (buff.onKillGold) {
        hero.gold += buff.onKillGold;
        hero.armor = clamp(hero.armor + (buff.onKillArmor || 0), 0, hero.maxArmor);
        pushBroadcast(state, 'PLUNDER', '💰 [기습 강탈] +' + buff.onKillGold + 'G 획득!');
      }
      if (buff.onKillMaxHp) {
        hero.maxHp += buff.onKillMaxHp;
        hero.hp = clamp(hero.hp + buff.onKillMaxHp, 1, hero.maxHp);
        pushBroadcast(state, 'SPIRIT_RELIC', '💀 [영혼 흡수] 영구 최대 체력 +' + buff.onKillMaxHp + '!');
      }
    }

    state.lastCombatResult = {
      turn: state.turn + 1,
      isPlayerInvolved: true,
      attackerId: hero.id,
      attackerName: hero.fullName || hero.name,
      defenderId: target.id,
      defenderName: target.name,
      attackerX: hero.x,
      attackerY: hero.y,
      defenderX: target.x,
      defenderY: target.y,
      attackerAdvantage: heroHasAff,
      defenderAdvantage: monHasAff,
      attackerStrike: atkRes,
      defenderStrike: defRes,
      attackerAfter: { hp: hero.hp, died: !hero.alive },
      defenderAfter: { hp: target.hp, died: !target.alive }
    };

    if (!target.alive) {
      handleMonsterDeath(state, hero, target, AT);
    }

    triggerOnAttackGimmicks(state, hero, target, AT);
  }

  function triggerOnAttackGimmicks(state, hero, target, AT) {
    if (!hero || !hero.alive || !target || state.status !== 'PLAYING') return;

    // 1. INFERNO (★ Legendary Lv.1) — 3x3 Flame Nova on target & adjacent foes (damage 11, 50% armor pierce)
    var infLv = getGimmickLevel(state, 'INFERNO');
    if (infLv > 0) {
      var infSpec = AT.getRelicLevelSpec('rel_inferno', infLv);
      var infDmg = (infSpec && infSpec.damage) || 11;
      var flameHits = 0;
      for (var fi = 0; fi < state.monsters.length; fi++) {
        var fm = state.monsters[fi];
        if (!fm.alive) continue;
        if (Math.max(Math.abs(fm.x - target.x), Math.abs(fm.y - target.y)) <= 1) {
          applyDamageToMonster(fm, infDmg, { ignoreArmor: Math.ceil(fm.armor * 0.5) });
          flameHits++;
          if (!fm.alive) handleMonsterDeath(state, hero, fm, AT);
        }
      }
      state.lastAbyssFx.push({ type: 'FLAME_NOVA', x: target.x, y: target.y, damage: infDmg, hits: flameHits, level: infLv });
      if (flameHits > 0) pushBroadcast(state, 'CENTRAL_RAID', '🔥 [용염의 심장!] 3×3 용염 폭발로 ' + flameHits + '체 강타(-' + infDmg + ')!');
    }

    // 2. VAMP_BATS (◆ Epic Lv.1~3) — Unconditional bat swarm on every attack!
    var batLv = getGimmickLevel(state, 'VAMP_BATS');
    if (batLv > 0 && state.status === 'PLAYING') {
      var batSpec = AT.getRelicLevelSpec('rel_vamp_bats', batLv);
      var batRange = (batSpec && batSpec.range) || 1;
      var batMaxTargets = (batSpec && batSpec.targets) || 1;
      var batDmg = (batSpec && batSpec.damage) || 5;
      var batHeal = (batSpec && batSpec.heal) || 4;
      var batCandidates = [];
      if (target.alive) batCandidates.push({ m: target, d: 0 });
      for (var bi = 0; bi < state.monsters.length; bi++) {
        var bm = state.monsters[bi];
        if (!bm.alive || bm.id === target.id) continue;
        var bd = Math.abs(bm.x - target.x) + Math.abs(bm.y - target.y);
        if (bd <= batRange) batCandidates.push({ m: bm, d: bd });
      }
      batCandidates.sort(function (a, b) { return a.d - b.d; });
      var batPicked = batCandidates.slice(0, batMaxTargets);
      for (var bp = 0; bp < batPicked.length; bp++) {
        var bMon = batPicked[bp].m;
        if (!bMon.alive) continue;
        applyDamageToMonster(bMon, batDmg, { pierce: true });
        state.lastAbyssFx.push({ type: 'BAT_SWARM', fromX: hero.x, fromY: hero.y, toX: bMon.x, toY: bMon.y, damage: batDmg, heal: bp === 0 ? batHeal : 0, level: batLv });
        if (!bMon.alive) handleMonsterDeath(state, hero, bMon, AT);
      }
      if (batPicked.length === 0) {
        state.lastAbyssFx.push({ type: 'BAT_SWARM', fromX: hero.x, fromY: hero.y, toX: target.x, toY: target.y, damage: batDmg, heal: batHeal, level: batLv });
      }
      hero.hp = clamp(hero.hp + batHeal, 1, hero.maxHp);
      if (batPicked.length > 0) {
        pushBroadcast(state, 'SPIRIT_RELIC', '🩸 [진홍 박쥐 군주 Lv.' + batLv + '] ' + batPicked.length + '체 흡혈 타격(관통 ' + batDmg + ' · +' + batHeal + '♥)!');
      }
    }

    // 3. VOID_CHAIN (◆ Epic Lv.1~3) — Unconditional chain lightning on EVERY attack!
    var vcLv = getGimmickLevel(state, 'VOID_CHAIN');
    if (vcLv > 0 && state.status === 'PLAYING') {
      var vcSpec = AT.getRelicLevelSpec('rel_void_chain', vcLv);
      var vcRange = (vcSpec && vcSpec.range) || 2;
      var vcTargets = (vcSpec && vcSpec.targets) || 2;
      var vcDmg = (vcSpec && vcSpec.damage) || 6;
      var vcSoloBonus = (vcSpec && vcSpec.soloBonus) || 0;
      var chainPool = [];
      for (var ci = 0; ci < state.monsters.length; ci++) {
        var cm = state.monsters[ci];
        if (!cm.alive) continue;
        var cd = Math.abs(cm.x - target.x) + Math.abs(cm.y - target.y);
        if (cd <= vcRange) chainPool.push({ m: cm, d: cm.id === target.id ? 0 : cd });
      }
      chainPool.sort(function (a, b) { return a.d - b.d; });
      var chained = chainPool.slice(0, vcTargets);
      if (chained.length === 1 && chained[0].m.alive) {
        var soloDmg = vcDmg + vcSoloBonus;
        var sr = applyDamageToMonster(chained[0].m, soloDmg, { pierce: true });
        state.lastAbyssFx.push({ type: 'VOID_CHAIN', fromX: hero.x, fromY: hero.y, toX: chained[0].m.x, toY: chained[0].m.y, damage: sr.hpDamage, level: vcLv });
        pushBroadcast(state, 'SPIRIT_RELIC', '🔱 [공허 연쇄 창 Lv.' + vcLv + '] ' + chained[0].m.name + '에게 공허 공명 뇌창(-' + sr.hpDamage + ')!');
        if (!chained[0].m.alive) handleMonsterDeath(state, hero, chained[0].m, AT);
      } else if (chained.length > 1) {
        var prevX = hero.x;
        var prevY = hero.y;
        var totalHits = 0;
        for (var ch = 0; ch < chained.length; ch++) {
          var chMon = chained[ch].m;
          if (!chMon.alive) continue;
          var cr = applyDamageToMonster(chMon, vcDmg, { pierce: true });
          state.lastAbyssFx.push({ type: 'VOID_CHAIN', fromX: prevX, fromY: prevY, toX: chMon.x, toY: chMon.y, damage: cr.hpDamage, level: vcLv });
          prevX = chMon.x;
          prevY = chMon.y;
          totalHits++;
          if (!chMon.alive) handleMonsterDeath(state, hero, chMon, AT);
        }
        if (totalHits > 0) {
          pushBroadcast(state, 'SPIRIT_RELIC', '🔱 [공허 연쇄 창 Lv.' + vcLv + '] ' + totalHits + '체 대연쇄 공허 번개(관통 ' + vcDmg + ')!');
        }
      }
    }

    // 4. STARFALL_PRISM (● Rare Lv.1~5) — Unconditional starfall meteors on EVERY attack!
    var sfLv = getGimmickLevel(state, 'STARFALL_PRISM');
    if (sfLv > 0 && state.status === 'PLAYING') {
      var sfSpec = AT.getRelicLevelSpec('rel_starfall_prism', sfLv);
      var sfRange = (sfSpec && sfSpec.range) || 2;
      var sfMeteors = (sfSpec && sfSpec.meteors) || 1;
      var sfDmg = (sfSpec && sfSpec.damage) || 4;
      var sfSplash = (sfSpec && sfSpec.splash) || 0;
      var sfPool = [];
      for (var si = 0; si < state.monsters.length; si++) {
        var sm = state.monsters[si];
        if (!sm.alive) continue;
        var sd = Math.abs(sm.x - target.x) + Math.abs(sm.y - target.y);
        if (sd <= sfRange) sfPool.push({ m: sm, d: sm.id === target.id ? 0 : sd });
      }
      sfPool.sort(function (a, b) { return a.d - b.d; });
      if (sfPool.length > 0) {
        var hitCountMap = {};
        var meteorsDropped = 0;
        for (var mi = 0; mi < sfMeteors; mi++) {
          var aliveNow = sfPool.filter(function (e) { return e.m.alive; });
          if (aliveNow.length === 0) break;
          var pick = aliveNow[mi % aliveNow.length].m;
          var prevHits = hitCountMap[pick.id] || 0;
          hitCountMap[pick.id] = prevHits + 1;
          // Subsequent meteors hitting the exact same boss scale to 60% to keep Rare Lv.5 balanced with Epic Lv.3
          var mDmg = prevHits === 0 ? sfDmg : Math.max(2, Math.round(sfDmg * 0.6));
          var resM = applyDamageToMonster(pick, mDmg, { pierce: true });
          meteorsDropped++;
          state.lastAbyssFx.push({ type: 'STARFALL', x: pick.x, y: pick.y, damage: resM.hpDamage, splash: sfSplash, level: sfLv, index: mi });
          if (!pick.alive) handleMonsterDeath(state, hero, pick, AT);
          if (sfSplash > 0) {
            for (var sp = 0; sp < state.monsters.length; sp++) {
              var spm = state.monsters[sp];
              if (!spm.alive || spm.id === pick.id) continue;
              if (Math.max(Math.abs(spm.x - pick.x), Math.abs(spm.y - pick.y)) <= 1) {
                applyDamageToMonster(spm, sfSplash, { pierce: true });
                if (!spm.alive) handleMonsterDeath(state, hero, spm, AT);
              }
            }
          }
        }
        if (meteorsDropped > 0) {
          pushBroadcast(state, 'SPIRIT_RELIC', '☄️ [유성우 프리즘 Lv.' + sfLv + '] 별빛 유성 ' + meteorsDropped + '발 낙하(관통 ' + sfDmg + (sfSplash > 0 ? ' + 파편 ' + sfSplash : '') + ')!');
        }
      }
    }
  }

  function resolveHeroPower(state, hero, payload, AT) {
    if (hero.powerCooldown > 0) return false;
    var p = hero.heroPower;
    if (!p) return false;

    var baseCd = Math.max(1, p.cooldown - (state.powerCdReduce || 0));
    var pid = p.id;
    state.stats.heroPowersUsed += 1;

    // Ranged enemy targeting helper
    var pickRangedTarget = function (maxRange) {
      if (payload && typeof payload.targetX === 'number' && typeof payload.targetY === 'number') {
        var explicit = getMonsterAt(state, payload.targetX, payload.targetY);
        if (explicit && Math.abs(explicit.x - hero.x) + Math.abs(explicit.y - hero.y) <= maxRange) {
          return explicit;
        }
      }
      var list = findPowerTargets(state);
      return list.length > 0 ? getMonsterAt(state, list[0].x, list[0].y) : null;
    };

    if (pid === 'DIVINE_AEGIS') {
      hero.hasDivineShield = true;
      hero.hp = clamp(hero.hp + 6 + (state.healBonus || 0), 1, hero.maxHp);
      hero.armor = clamp(hero.armor + 2, 0, hero.maxArmor);
      hero.activeBuff = { name: p.name, bonusAtk: 3, pierce: true };
      state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: 6, armorGain: 2, actorName: p.name });
      pushBroadcast(state, 'DIPLOMACY', '🛡️ [영능: 신성한 방패] 보호막 충전 + HP 회복 + 다음 교전 공+3·관통!');
    } else if (pid === 'BLOOD_FURY') {
      if (hero.hp > 2) hero.hp -= 2;
      hero.armor = clamp(hero.armor + 3, 0, hero.maxArmor);
      hero.activeBuff = { name: p.name, bonusAtk: 6, pierce: true, firstStrike: true, onKillHeal: 10 };
      state.lastAbyssFx.push({ type: 'POWER_BURST', x: hero.x, y: hero.y, color: 0xef4444, name: p.name });
      pushBroadcast(state, 'PLUNDER', '🪓 [영능: 피의 격노] 방어 +3 · 다음 교전 선제·공+6·관통 (처치 시 HP +10)!');
    } else if (pid === 'SHADOW_AMBUSH') {
      hero.activeBuff = { name: p.name, bonusAtk: 5, firstStrike: true, pierce: true, onKillGold: 45, onKillHeal: 6, onKillArmor: 3 };
      state.lastAbyssFx.push({ type: 'POWER_BURST', x: hero.x, y: hero.y, color: 0xa855f7, name: p.name });
      pushBroadcast(state, 'PLUNDER', '🗡️ [영능: 기습 일격] 다음 교전 선제·공+5·관통 (처치 시 +45G · HP +6)!');
    } else if (pid === 'ARCANE_BOLT') {
      var mTarget = pickRangedTarget(4);
      if (!mTarget) {
        pushBroadcast(state, 'CORONATION_WARNING', '🔮 사거리 4칸 내에 비전 화살을 발사할 적이 없습니다.');
        return false;
      }
      var mDmg = getHeroEffectiveAtk(state, hero) + 3;
      var mRes = applyDamageToMonster(mTarget, mDmg, { pierce: true });
      state.lastAbyssFx.push({ type: 'HERO_BOLT', fromX: hero.x, fromY: hero.y, toX: mTarget.x, toY: mTarget.y, color: 0x60a5fa, damage: mRes.hpDamage, actorName: p.name });
      pushBroadcast(state, 'SPIRIT_RELIC', '🔮 [영능: 비전 화살] ' + mTarget.name + '에게 반격 없는 관통 피해 ' + mRes.hpDamage + '!');
      if (!mTarget.alive) handleMonsterDeath(state, hero, mTarget, AT);
      triggerOnAttackGimmicks(state, hero, mTarget, AT);
    } else if (pid === 'HAWKEYE_SHOT') {
      updateFog(state, 9);
      hero.activeBuff = { name: p.name, bonusAtk: 3, firstStrike: true };
      var rTarget = pickRangedTarget(4);
      if (rTarget) {
        var rDmg = getHeroEffectiveAtk(state, hero) + 2;
        var rRes = applyDamageToMonster(rTarget, rDmg, { pierce: false });
        state.lastAbyssFx.push({ type: 'HERO_BOLT', fromX: hero.x, fromY: hero.y, toX: rTarget.x, toY: rTarget.y, color: 0x4ade80, damage: rRes.hpDamage, actorName: p.name });
        pushBroadcast(state, 'SPIRIT_RELIC', '🏹 [영능: 매의 저격] 반경 9칸 시야 확보 + ' + rTarget.name + '에게 원거리 저격 ' + rRes.hpDamage + '!');
        if (!rTarget.alive) handleMonsterDeath(state, hero, rTarget, AT);
        triggerOnAttackGimmicks(state, hero, rTarget, AT);
      } else {
        state.lastAbyssFx.push({ type: 'POWER_BURST', x: hero.x, y: hero.y, color: 0x4ade80, name: p.name });
        pushBroadcast(state, 'DIPLOMACY', '🏹 [영능: 매의 저격] 반경 9칸 안개 제거 + 다음 교전 선제·공+3!');
      }
    } else if (pid === 'ROYAL_DECREE') {
      hero.hp = clamp(hero.hp + 6 + (state.healBonus || 0), 1, hero.maxHp);
      hero.armor = hero.maxArmor;
      hero.gold += 25;
      hero.activeBuff = { name: p.name, bonusAtk: 3 };
      state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: 6, armorGain: hero.maxArmor, actorName: p.name });
      pushBroadcast(state, 'DIPLOMACY', '📜 [영능: 왕실 지휘령] HP +6 · 방어도 풀충전 · +25G · 다음 교전 공+3!');
    } else if (pid === 'SOUL_SIPHON') {
      hero.activeBuff = { name: p.name, bonusAtk: 4, lifesteal: true, onKillMaxHp: 3 };
      state.lastAbyssFx.push({ type: 'POWER_BURST', x: hero.x, y: hero.y, color: 0x9333ea, name: p.name });
      pushBroadcast(state, 'PLUNDER', '💀 [영능: 영혼 착취] 다음 교전 흡혈 강화·공+4 (처치 시 영구 최대HP +3)!');
    } else if (pid === 'GOLDEN_ELIXIR') {
      hero.hp = clamp(hero.hp + 8 + (state.healBonus || 0), 1, hero.maxHp);
      hero.armor = clamp(hero.armor + 3, 0, hero.maxArmor);
      var forged = false;
      if (hero.gold >= 35) {
        hero.gold -= 35;
        hero.atk += 1;
        forged = true;
      }
      state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: 8, armorGain: 3, actorName: p.name });
      pushBroadcast(state, 'SPIRIT_RELIC', '⚗️ [영능: 황금 비약] HP +8 · 방어 +3' + (forged ? ' · 35G 연성(영구 공+1)!' : '!'));
    } else if (pid === 'HOLY_BLESSING') {
      // Seraphina's Dedicated Solo Hero Power
      hero.hasDivineShield = true;
      hero.hp = clamp(hero.hp + 10 + (state.healBonus || 0), 1, hero.maxHp);
      hero.armor = clamp(hero.armor + 3, 0, hero.maxArmor);
      hero.activeBuff = { name: p.name, bonusAtk: 4, pierce: true };
      state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: 10, armorGain: 3, actorName: p.name });
      pushBroadcast(state, 'DIPLOMACY', '✨ [영능: 성광의 축복] HP +10 · 보호막 충전 · 다음 공격 신성 관통(공+4)!');
    } else if (pid === 'DREAD_CHARGE') {
      // Phantom Knight's Dedicated Solo Hero Power
      var pkTarget = pickRangedTarget(3);
      if (!pkTarget) {
        pushBroadcast(state, 'CORONATION_WARNING', '👻 사거리 3칸 내에 공포의 돌격을 날릴 적이 없습니다.');
        return false;
      }
      var pkDmg = getHeroEffectiveAtk(state, hero) + 2;
      var pkRes = applyDamageToMonster(pkTarget, pkDmg, { pierce: true });
      pkTarget.weakenTurns = 2;
      pkTarget.weakenAmt = 4;
      state.lastAbyssFx.push({ type: 'HERO_BOLT', fromX: hero.x, fromY: hero.y, toX: pkTarget.x, toY: pkTarget.y, color: 0x38bdf8, damage: pkRes.hpDamage, actorName: p.name });
      pushBroadcast(state, 'BOSS_SLAIN', '👻 [영능: 공포의 돌격] ' + pkTarget.name + '에게 관통 일격 ' + pkRes.hpDamage + ' + 2턴간 공격력 -4 약화!');
      if (!pkTarget.alive) handleMonsterDeath(state, hero, pkTarget, AT);
      triggerOnAttackGimmicks(state, hero, pkTarget, AT);
    } else if (pid === 'DARK_SURGE') {
      // Abyss Witch's Dedicated Solo Hero Power
      var awTarget = pickRangedTarget(3);
      if (!awTarget) {
        pushBroadcast(state, 'CORONATION_WARNING', '🧙‍♀️ 사거리 3칸 내에 암흑 쇄도를 시전할 적이 없습니다.');
        return false;
      }
      awTarget.armor = 0;
      var awDmg = getHeroEffectiveAtk(state, hero) + 4;
      var awRes = applyDamageToMonster(awTarget, awDmg, { pierce: true });
      var drain = Math.max(3, Math.round(awRes.hpDamage * 0.5));
      hero.hp = clamp(hero.hp + drain, 1, hero.maxHp);
      state.lastAbyssFx.push({ type: 'HERO_BOLT', fromX: hero.x, fromY: hero.y, toX: awTarget.x, toY: awTarget.y, color: 0xc084fc, damage: awRes.hpDamage, actorName: p.name });
      pushBroadcast(state, 'SPIRIT_RELIC', '🧙‍♀️ [영능: 암흑 쇄도] ' + awTarget.name + ' 방어 파쇄 + 피해 ' + awRes.hpDamage + ' + 흡혈 HP +' + drain + '!');
      if (!awTarget.alive) handleMonsterDeath(state, hero, awTarget, AT);
      triggerOnAttackGimmicks(state, hero, awTarget, AT);
    }

    hero.powerCooldown = baseCd;
    hero.heroPowerCooldown = baseCd;
    return true;
  }

  function resolveTileInteractions(state, hero, x, y, AT) {
    var cell = state.grid[y][x];
    var floorTheme = AT.getFloorTheme(state.floor);

    // 1. Lava Floor Hazard
    if (cell.tileId === TILE.FLOOR_LAVA && !state.trapImmune) {
      var lavaRaw = state.trapResist ? 2 : 3;
      var burn = applyDamageToHero(state, hero, lavaRaw, { pierce: true, ignoreShield: false });
      state.lastAbyssFx.push({ type: 'TRAP_TRIGGER', x: x, y: y, trapType: 'LAVA', damage: burn.hpDamage });
      pushBroadcast(state, 'PLUNDER', '🔥 용암 균열을 밟아 화상 피해 ' + burn.hpDamage + '!');
    }

    // 2. Trap Tile (Spike / Curse)
    if (cell.trap && !cell.trap.triggered && !cell.trap.disarmed) {
      if (state.trapImmune || hero.id === 'ranger') {
        cell.trap.disarmed = true;
        cell.tileId = floorTheme.floorTile;
        var disarmGold = 15;
        hero.gold += disarmGold;
        state.stats.trapsDisarmed += 1;
        state.lastAbyssFx.push({ type: 'TRAP_DISARM', x: x, y: y, actorName: hero.name, gold: disarmGold });
        pushBroadcast(state, 'DIPLOMACY', '🔧 [함정 해체!] ' + hero.name + '이(가) 함정을 무력화하고 +' + disarmGold + 'G를 회수했습니다!');
      } else {
        cell.trap.triggered = true;
        cell.tileId = floorTheme.floorTile;
        var trapScale = state.trapResist ? 0.5 : 1.0;
        if (cell.trap.type === 'CURSE') {
          hero.armor = 0;
          hero.powerCooldown = Math.min(5, hero.powerCooldown + 1);
          hero.heroPowerCooldown = hero.powerCooldown;
          var cRes = applyDamageToHero(state, hero, Math.max(2, Math.floor(cell.trap.damage * 0.7 * trapScale)), { pierce: true });
          state.lastAbyssFx.push({ type: 'TRAP_TRIGGER', x: x, y: y, trapType: 'CURSE', damage: cRes.hpDamage });
          pushBroadcast(state, 'PLUNDER', '🔮 [저주 룬 함정!] 방어도 파쇄 · 영능 쿨 +1 · HP -' + cRes.hpDamage + '!');
        } else {
          var sRes = applyDamageToHero(state, hero, Math.max(2, Math.floor(cell.trap.damage * trapScale)), { pierce: false });
          state.lastAbyssFx.push({ type: 'TRAP_TRIGGER', x: x, y: y, trapType: 'SPIKE', damage: sRes.hpDamage });
          pushBroadcast(state, 'PLUNDER', '🗡️ [가시 함정 발동!] HP -' + sRes.hpDamage + ' 피해!');
        }
      }
    }

    // 3. Treasure Chest
    if (cell.tileId === TILE.TREASURE_CHEST) {
      cell.tileId = floorTheme.floorTile;
      var gBonus = 45 + state.floor * 15;
      hero.gold += gBonus;
      hero.atk += 1;
      var gotPot = false;
      if (hero.potions < hero.maxPotions) {
        hero.potions += 1;
        gotPot = true;
      }
      state.lastAbyssFx.push({ type: 'POWER_BURST', x: x, y: y, color: 0xfacc15, name: '보물상자' });
      pushBroadcast(state, 'SPIRIT_RELIC', '💎 [보물상자!] +' + gBonus + 'G · 공격력 +1' + (gotPot ? ' · 물약 +1' : '') + ' 획득!');
    }

    // 4. Healing Well
    if (cell.tileId === TILE.HEALING_WELL) {
      cell.tileId = floorTheme.floorTile;
      var heal = Math.round(hero.maxHp * 0.7) + (state.healBonus || 0);
      hero.hp = clamp(hero.hp + heal, 1, hero.maxHp);
      hero.armor = hero.maxArmor;
      if (hasKeyword(hero, 'DIVINE_SHIELD')) hero.hasDivineShield = true;
      state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: x, fromY: y, toX: x, toY: y, amount: heal, armorGain: hero.maxArmor, actorName: '성수 샘' });
      pushBroadcast(state, 'DIPLOMACY', '⛲ [성수의 치유 샘] 체력 +' + heal + ' 회복 · 방어도 완전 충전!');
    }

    // 5. Dark Altar (3-Choice High-Risk/High-Reward Modal)
    if (cell.tileId === TILE.DARK_ALTAR && !cell.used) {
      cell.used = true;
      cell.tileId = floorTheme.floorTile;
      state.pendingAltarEvent = {
        floor: state.floor,
        choices: AT.ALTAR_CHOICES
      };
    }

    // 6. Black-Market Merchant (Gimmick Shop Modal — 3 Epic/Rare cards, pick 1 per floor!)
    if (cell.tileId === TILE.MERCHANT_CAMP) {
      if (cell.used) {
        pushBroadcast(state, 'DIPLOMACY', '🛒 이 층의 암시장 기믹 거래는 이미 완료되었습니다.');
      } else {
        var discRatio = hero.id === 'diplomat' ? 0.7 : 1.0;
        if (!cell.shopState) {
          cell.shopState = {
            offers: rollGimmickChoices(state, AT, 'MERCHANT', 0),
            rerollsLeft: 1,
            rerollCount: 0
          };
        }
        state.pendingMerchantEvent = {
          floor: state.floor,
          x: x,
          y: y,
          discountRatio: discRatio,
          offers: cell.shopState.offers,
          rerollsLeft: cell.shopState.rerollsLeft,
          rerollCost: Math.round((AT.SHOP_REROLL_COST || 20) * discRatio),
          potionCost: Math.round((AT.SHOP_POTION_COST || 30) * discRatio)
        };
      }
    }

    // 7. Stairs Descent
    if (cell.tileId === TILE.STAIRS_LOCKED) {
      pushBroadcast(state, 'CORONATION_WARNING', '🔒 계단이 봉인되어 있습니다! 이 층의 수호자(보스)를 격파해야 내려갈 수 있습니다.');
    } else if (cell.tileId === TILE.STAIRS_OPEN && state.floor < 5) {
      descendToNextFloor(state);
    }
  }

  // ============================================================================
  // 7. MONSTER & 2-PHASE ABYSS DRAGON AI TURN
  // ============================================================================

  function stepMonstersAndBoss(state, hero, AT) {
    if (!hero.alive || state.status !== 'PLAYING') return;

    var clashedMonsterId = (state.lastCombatResult && state.lastCombatResult.defenderId) ? state.lastCombatResult.defenderId : null;

    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (!m.alive) continue;

      if (m.weakenTurns > 0) m.weakenTurns -= 1;
      if (m.vulnerableTurns > 0) m.vulnerableTurns -= 1;

      // Skip melee double-attack for the monster that ALREADY exchanged blows with the player this turn!
      var alreadyClashed = Boolean(clashedMonsterId && m.id === clashedMonsterId);

      var dist = Math.abs(m.x - hero.x) + Math.abs(m.y - hero.y);

      // === B5F Abyss Dragon 2-Phase Boss AI ===
      if (m.id === 'abyss_dragon_boss') {
        var bDef = AT.getFloorTheme(5).boss;
        var justAwakenedP2 = false;
        if (state.bossPhase === 1 && m.hp <= Math.floor(m.maxHp * bDef.phase2Ratio)) {
          state.bossPhase = 2;
          justAwakenedP2 = true;
          m.atk += bDef.phase2AtkBonus;
          m.armor = clamp(m.armor + 4, 0, m.maxArmor);
          // Ignite extra outer lava fissures on Phase 2 awakening
          var p2Lava = [[4, 9], [19, 9], [4, 14], [19, 14]];
          for (var pl = 0; pl < p2Lava.length; pl++) {
            var lx = p2Lava[pl][0];
            var ly = p2Lava[pl][1];
            if (!(lx === hero.x && ly === hero.y)) state.grid[ly][lx].tileId = TILE.FLOOR_LAVA;
          }
          state.lastAbyssFx.push({ type: 'POWER_BURST', x: m.x, y: m.y, color: 0xdc2626, name: '심연 각성' });
          pushBroadcast(state, 'CENTRAL_RAID', '🐉🔥 [Phase 2: 심연 각성!] 어비스 드래곤이 광폭화했습니다! 공격력 +3 · 『멸망의 심연 낙뢰』 패턴 해금!');
        }

        // Cast telegraph if none active from dragon (never while staggered!)
        var hasActiveTg = state.telegraphs.some(function (tg) { return tg.ownerId === m.id; });
        if (!hasActiveTg && m.vulnerableTurns <= 0 && (justAwakenedP2 || (state.bossPhase >= 2 ? state.turn % 2 === 1 : state.turn % 3 === 1))) {
          var dtg = buildDragonTelegraph(state, m, hero, AT);
          if (dtg) {
            state.telegraphs.push(dtg);
            pushBroadcast(state, 'CORONATION_WARNING', '⚠️ [보스 패턴 예고!] 어비스 드래곤이 『' + dtg.name + '』을 준비합니다! 다음 턴 붉은 장판을 피하세요!');
            continue;
          }
        }

        if (alreadyClashed || m.vulnerableTurns > 0) continue;

        if (dist === 1) {
          var dAff = checkAffinity(m.combatRole, hero.combatRole);
          var dAtk = Math.max(1, m.atk - (m.weakenTurns > 0 ? m.weakenAmt : 0) + (dAff ? 2 : 0));
          var dHit = applyDamageToHero(state, hero, dAtk, { pierce: hasKeyword(m, 'PIERCE'), ignoreArmor: dAff ? 2 : 0 });
          pushBroadcast(state, 'CENTRAL_RAID', '🐉 어비스 드래곤의 발톱 강타! HP -' + dHit.hpDamage);
        } else {
          // Stalk closer toward player
          var bx = m.x + (hero.x > m.x ? 1 : (hero.x < m.x ? -1 : 0));
          var by = m.y + (hero.y > m.y ? 1 : (hero.y < m.y ? -1 : 0));
          if (bx !== m.x && isWalkable(state, bx, m.y) && !(bx === hero.x && m.y === hero.y)) m.x = bx;
          else if (by !== m.y && isWalkable(state, m.x, by) && !(m.x === hero.x && by === hero.y)) m.y = by;
        }
        continue;
      }

      // === Floor Gatekeeper AI (Telegraph + Guard/Chase) ===
      if (m.isGatekeeper) {
        if (m.telegraphCd > 0) m.telegraphCd -= 1;
        var gkHasTg = state.telegraphs.some(function (tg) { return tg.ownerId === m.id; });
        if (dist <= 5 && !gkHasTg && m.vulnerableTurns <= 0 && m.telegraphCd <= 0) {
          var gtg = buildGatekeeperTelegraph(state, m, hero);
          if (gtg) {
            state.telegraphs.push(gtg);
            m.telegraphCd = Math.max(3, m.telegraphInterval || 3);
            pushBroadcast(state, 'CORONATION_WARNING', '⚠️ [수호자 예고!] ' + m.name + '이(가) 『' + gtg.name + '』을 준비합니다!');
            continue;
          }
        }
      }

      if (alreadyClashed) continue;

      // === Regular Monster & Gatekeeper Chase / Attack ===
      // Only aggro regular monsters when visible (fog === 2) and within 4 tiles — allows 1v1 tactical pulling!
      var monInVision = state.grid[m.y] && state.grid[m.y][m.x] && state.grid[m.y][m.x].fog === 2;
      if (dist === 1) {
        if (m.vulnerableTurns > 0) continue; // Staggered foe cannot strike this turn!
        var mAff = checkAffinity(m.combatRole, hero.combatRole);
        var effAtk = Math.max(1, m.atk - (m.weakenTurns > 0 ? m.weakenAmt : 0) + (mAff ? 2 : 0));
        var mHit = applyDamageToHero(state, hero, effAtk, { pierce: hasKeyword(m, 'PIERCE'), ignoreArmor: mAff ? 2 : 0 });
        if (hasKeyword(m, 'LIFESTEAL') && mHit.hpDamage > 0 && m.alive) {
          m.hp = clamp(m.hp + Math.max(2, Math.round(mHit.hpDamage * 0.35)), 1, m.maxHp);
        }
        if (mHit.hpDamage > 0) {
          pushBroadcast(state, 'PLUNDER', '⚔️ ' + m.name + '의 공격! HP -' + mHit.hpDamage);
        }
      } else if (monInVision && dist <= (m.isGatekeeper ? 5 : 4)) {
        var sx = m.x + (hero.x > m.x ? 1 : (hero.x < m.x ? -1 : 0));
        var sy = m.y + (hero.y > m.y ? 1 : (hero.y < m.y ? -1 : 0));
        var canStep = function (tx, ty) {
          if (!isWalkable(state, tx, ty)) return false;
          if (tx === hero.x && ty === hero.y) return false;
          if (getMonsterAt(state, tx, ty)) return false;
          if (state.grid[ty][tx].tileId === TILE.FLOOR_LAVA) return false;
          return true;
        };
        if (sx !== m.x && canStep(sx, m.y)) m.x = sx;
        else if (sy !== m.y && canStep(m.x, sy)) m.y = sy;
      }
    }
  }

  // ============================================================================
  // 8. SMART AUTO-EXPLORE (SOLO DUNGEON)
  // ============================================================================

  function computeAutoExploreMove(state, hero) {
    if (state.pendingRelicChoices || state.pendingAltarEvent || state.pendingMerchantEvent) {
      return { stopReason: 'ENCOUNTER_TRIGGERED' };
    }
    if (hero.hp <= Math.floor(hero.maxHp * 0.32)) {
      return { stopReason: 'LOW_HP' };
    }
    if (state.telegraphs.length > 0) {
      return { stopReason: 'DANGEROUS_ENEMY_SPOTTED' };
    }

    // Stop if boss or gatekeeper is adjacent and ready to clash
    for (var mi = 0; mi < state.monsters.length; mi++) {
      var mon = state.monsters[mi];
      if (!mon.alive) continue;
      var md = Math.abs(mon.x - hero.x) + Math.abs(mon.y - hero.y);
      if (md <= 2 && (mon.isBoss || mon.isGatekeeper)) {
        return { stopReason: 'DANGEROUS_ENEMY_SPOTTED' };
      }
    }

    // BFS to nearest goal: open stairs -> healing well (if hurt) -> treasure -> unexplored tile -> gatekeeper
    var isTargetTile = function (x, y) {
      var cell = state.grid[y][x];
      if (!state.stairsSealed && cell.tileId === TILE.STAIRS_OPEN) return 1;
      if (hero.hp < hero.maxHp * 0.75 && cell.tileId === TILE.HEALING_WELL) return 2;
      if (cell.tileId === TILE.TREASURE_CHEST) return 3;
      if (cell.fog === 0) return 4;
      var mAt = getMonsterAt(state, x, y);
      if (mAt && mAt.isGatekeeper) return 5;
      if (mAt && !mAt.isBoss) return 6;
      return 0;
    };

    var queue = [{ x: hero.x, y: hero.y, firstDx: 0, firstDy: 0 }];
    var vis = {};
    vis[hero.x + ',' + hero.y] = true;
    var dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
    var bestGoal = null;
    var bestPrio = 99;
    var head = 0;

    while (head < queue.length) {
      var cur = queue[head++];
      for (var d = 0; d < dirs.length; d++) {
        var nx = cur.x + dirs[d][0];
        var ny = cur.y + dirs[d][1];
        var key = nx + ',' + ny;
        if (vis[key] || !isWalkable(state, nx, ny)) continue;
        // Avoid stepping onto known un-disarmed traps or lava during auto-explore
        var cell = state.grid[ny][nx];
        if (!state.trapImmune && cell.fog >= 1 && (cell.tileId === TILE.FLOOR_LAVA || (cell.trap && !cell.trap.triggered && !cell.trap.disarmed))) {
          continue;
        }
        vis[key] = true;
        var fdx = cur.firstDx === 0 && cur.firstDy === 0 ? dirs[d][0] : cur.firstDx;
        var fdy = cur.firstDx === 0 && cur.firstDy === 0 ? dirs[d][1] : cur.firstDy;
        var prio = isTargetTile(nx, ny);
        if (prio > 0 && prio < bestPrio) {
          bestPrio = prio;
          bestGoal = { dx: fdx, dy: fdy };
          if (prio <= 3) return bestGoal;
        }
        queue.push({ x: nx, y: ny, firstDx: fdx, firstDy: fdy });
      }
    }

    if (bestGoal) return bestGoal;
    return { stopReason: 'NO_MORE_TARGETS' };
  }

  // ============================================================================
  // 9. MAIN PURE REDUCER: dispatchAbyssAction(prevState, action)
  // ============================================================================

  function dispatchAbyssAction(prevState, action) {
    if (!prevState || !action) return prevState;
    var AT = getAbyssTypes();
    var state = JSON.parse(JSON.stringify(prevState));
    state.lastCombatResult = null;
    state.lastAbyssFx = [];
    state.autoExploreStopReason = null;

    var hero = state.heroes[0];
    if (!hero) return prevState;
    var pay = (action.payload && typeof action.payload === 'object') ? action.payload : action;

    // === Modal-Resolution Actions (do not advance monster turns) ===
    if (action.type === 'CHOOSE_RELIC') {
      if (!state.pendingRelicChoices) return prevState;
      var picked = null;
      for (var r = 0; r < state.pendingRelicChoices.length; r++) {
        if (state.pendingRelicChoices[r].id === pay.relicId) { picked = state.pendingRelicChoices[r]; break; }
      }
      if (!picked) picked = state.pendingRelicChoices[0];
      if (picked) {
        applyGimmickPick(state, hero, picked.id, AT);
      }
      state.pendingRelicChoices = null;
      return state;
    }

    if (action.type === 'ALTAR_CHOICE') {
      if (!state.pendingAltarEvent) return prevState;
      var cid = pay.choiceId || 'humble_prayer';
      if (cid === 'blood_pact') {
        var costHp = Math.max(4, Math.floor(hero.hp * 0.25));
        hero.hp = Math.max(1, hero.hp - costHp);
        hero.atk += 4;
        addKeyword(hero, 'LIFESTEAL');
        state.lastAbyssFx.push({ type: 'RELIC_AWAKEN', x: hero.x, y: hero.y, name: '피의 서약 · 흡혈 각성', tier: 'legendary', color: 0xe11d48 });
        pushBroadcast(state, 'PLUNDER', '🩸 [피의 서약] HP -' + costHp + ' 봉헌 → 영구 공격력 +4 · 영구 『흡혈』 각성!');
      } else if (cid === 'shadow_blessing') {
        if (hero.gold >= 50) {
          hero.gold -= 50;
          hero.maxArmor = Math.min(18, hero.maxArmor + 2);
          hero.armor = hero.maxArmor;
          hero.hp = hero.maxHp;
          state.lastAbyssFx.push({ type: 'RELIC_AWAKEN', x: hero.x, y: hero.y, name: '그림자 봉헌', tier: 'epic', color: 0xc084fc });
          pushBroadcast(state, 'DIPLOMACY', '🌑 [그림자 봉헌] 50G 봉헌 → HP/방어도 완전 회복 & 최대 방어도 +2!');
        } else {
          hero.hp = clamp(hero.hp + 10, 1, hero.maxHp);
          state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: 10, armorGain: 0, actorName: '축복' });
          pushBroadcast(state, 'DIPLOMACY', '✨ 골드 부족으로 가벼운 축복(HP +10)을 받았습니다.');
        }
      } else {
        hero.hp = clamp(hero.hp + 12 + (state.healBonus || 0), 1, hero.maxHp);
        hero.powerCooldown = 0;
        hero.heroPowerCooldown = 0;
        hero.dashCooldown = 0;
        state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: 12, armorGain: 0, actorName: '성광 기도' });
        pushBroadcast(state, 'DIPLOMACY', '✨ [경건한 기도] HP +12 회복 및 영능·질주 쿨타임 초기화!');
      }
      state.pendingAltarEvent = null;
      return state;
    }

    if (action.type === 'MERCHANT_REROLL') {
      if (!state.pendingMerchantEvent) return prevState;
      var mevR = state.pendingMerchantEvent;
      if ((mevR.rerollsLeft || 0) <= 0) {
        pushBroadcast(state, 'CORONATION_WARNING', '🎲 이 층 암시장에서는 이미 새로고침을 사용했습니다.');
        return state;
      }
      var rCost = mevR.rerollCost || Math.round((AT.SHOP_REROLL_COST || 20) * (mevR.discountRatio || 1.0));
      if (hero.gold < rCost) {
        pushBroadcast(state, 'CORONATION_WARNING', '💰 새로고침 골드가 부족합니다! (필요: ' + rCost + 'G)');
        return state;
      }
      hero.gold -= rCost;
      var mCellR = (inBounds(mevR.x, mevR.y) && state.grid[mevR.y][mevR.x]) ? state.grid[mevR.y][mevR.x] : null;
      var nextCount = (mCellR && mCellR.shopState ? (mCellR.shopState.rerollCount || 0) : 0) + 1;
      var newOffers = rollGimmickChoices(state, AT, 'MERCHANT', nextCount);
      if (mCellR) {
        mCellR.shopState = { offers: newOffers, rerollsLeft: 0, rerollCount: nextCount };
      }
      state.pendingMerchantEvent = {
        floor: mevR.floor,
        x: mevR.x,
        y: mevR.y,
        discountRatio: mevR.discountRatio,
        offers: newOffers,
        rerollsLeft: 0,
        rerollCost: rCost,
        potionCost: mevR.potionCost
      };
      pushBroadcast(state, 'DIPLOMACY', '🎲 [암시장 새로고침] 새로운 기믹 3종이 진열되었습니다 (-' + rCost + 'G)!');
      return state;
    }

    if (action.type === 'MERCHANT_BUY_POTION' || (action.type === 'MERCHANT_BUY' && pay.itemId === 'buy_potion')) {
      if (!state.pendingMerchantEvent) return prevState;
      var discP = state.pendingMerchantEvent.discountRatio || 1.0;
      var potPrice = Math.round((AT.SHOP_POTION_COST || 30) * discP);
      if (hero.gold < potPrice) {
        pushBroadcast(state, 'CORONATION_WARNING', '💰 골드가 부족합니다! (필요: ' + potPrice + 'G)');
        return state;
      }
      if (hero.potions >= hero.maxPotions) {
        pushBroadcast(state, 'CORONATION_WARNING', '🧪 물약이 이미 최대치(' + hero.maxPotions + '개)입니다!');
        return state;
      }
      hero.gold -= potPrice;
      hero.potions = Math.min(hero.maxPotions, hero.potions + 1);
      pushBroadcast(state, 'DIPLOMACY', '🧪 [보급] 치유 물약 +1 보충 (-' + potPrice + 'G)');
      return state;
    }

    if (action.type === 'MERCHANT_BUY') {
      if (!state.pendingMerchantEvent) return prevState;
      var mevB = state.pendingMerchantEvent;
      var disc = mevB.discountRatio || 1.0;
      var targetId = pay.relicId || pay.itemId;
      var offers = Array.isArray(mevB.offers) ? mevB.offers : [];
      var offer = null;
      for (var mi = 0; mi < offers.length; mi++) {
        if (offers[mi].id === targetId) { offer = offers[mi]; break; }
      }
      if (!offer) return prevState;
      var price = Math.round((offer.shopCost || 50) * disc);
      if (hero.gold < price) {
        pushBroadcast(state, 'CORONATION_WARNING', '💰 골드가 부족합니다! (필요: ' + price + 'G)');
        return state;
      }
      var applied = applyGimmickPick(state, hero, offer.id, AT);
      if (!applied) {
        pushBroadcast(state, 'CORONATION_WARNING', '⚠ 기믹 슬롯(최대 ' + (state.maxGimmickSlots || 4) + '개) 또는 최대 강화에 도달했습니다!');
        return state;
      }
      hero.gold -= price;
      if (inBounds(mevB.x, mevB.y) && state.grid[mevB.y][mevB.x]) {
        state.grid[mevB.y][mevB.x].used = true;
      }
      state.pendingMerchantEvent = null;
      return state;
    }

    if (action.type === 'CLOSE_MERCHANT') {
      state.pendingMerchantEvent = null;
      return state;
    }

    // Stop gameplay actions if not PLAYING or modal is blocking
    if (state.status !== 'PLAYING' || !hero.alive) return prevState;
    if (state.pendingRelicChoices || state.pendingAltarEvent) return prevState;
    if (state.pendingMerchantEvent && action.type !== 'MOVE_OR_BUMP') {
      state.pendingMerchantEvent = null;
    }

    // === Auto-Explore Wrapper ===
    if (action.type === 'AUTO_EXPLORE_STEP') {
      var move = computeAutoExploreMove(state, hero);
      if (move.stopReason) {
        state.autoExploreStopReason = move.stopReason;
        return state;
      }
      return dispatchAbyssAction(prevState, { type: 'MOVE_OR_BUMP', payload: { dx: move.dx, dy: move.dy } });
    }

    // === Turn-Advancing Player Actions ===
    var turnConsumed = false;
    var enteredNewFloor = false;
    var floorBefore = state.floor;

    if (action.type === 'USE_POTION') {
      if (hero.potions <= 0 || hero.hp >= hero.maxHp) return prevState;
      hero.potions -= 1;
      var potHeal = 14 + (state.healBonus || 0);
      hero.hp = clamp(hero.hp + potHeal, 1, hero.maxHp);
      state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: potHeal, armorGain: 0, actorName: '물약' });
      pushBroadcast(state, 'DIPLOMACY', '🧪 치유 물약 사용! HP +' + potHeal + ' 회복 (남은 물약 ' + hero.potions + '개)');
      turnConsumed = true;
    } else if (action.type === 'USE_HERO_POWER') {
      var okPower = resolveHeroPower(state, hero, pay, AT);
      if (!okPower) return state;
      turnConsumed = true;
    } else if (action.type === 'DASH' || action.type === 'DASH_PURSUIT') {
      if (hero.dashCooldown > 0) return prevState;
      var tx;
      var ty;
      if (pay.targetX !== undefined && pay.targetY !== undefined) {
        tx = clamp(pay.targetX, 0, MAP_W - 1);
        ty = clamp(pay.targetY, 0, MAP_H - 1);
      } else {
        var ddx = clamp(pay.dx || 0, -1, 1);
        var ddy = clamp(pay.dy || 0, -1, 1);
        if (ddx === 0 && ddy === 0) return prevState;
        var tx2 = clamp(hero.x + ddx * 2, 0, MAP_W - 1);
        var ty2 = clamp(hero.y + ddy * 2, 0, MAP_H - 1);
        if (isWalkable(state, tx2, ty2) && !getMonsterAt(state, tx2, ty2)) {
          tx = tx2;
          ty = ty2;
        } else {
          tx = clamp(hero.x + ddx, 0, MAP_W - 1);
          ty = clamp(hero.y + ddy, 0, MAP_H - 1);
        }
      }
      var dDist = Math.abs(tx - hero.x) + Math.abs(ty - hero.y);
      if (dDist < 1 || dDist > 2 || !isWalkable(state, tx, ty) || getMonsterAt(state, tx, ty)) {
        return prevState;
      }
      var fromX = hero.x;
      var fromY = hero.y;
      hero.x = tx;
      hero.y = ty;
      hero.dashCooldown = Math.max(2, 4 - (state.dashCdReduce || 0));
      state.pendingMerchantEvent = null;
      state.lastAbyssFx.push({ type: 'HERO_DASH', fromX: fromX, fromY: fromY, toX: tx, toY: ty });
      resolveTileInteractions(state, hero, tx, ty, AT);
      if (state.floor !== floorBefore) enteredNewFloor = true;
      turnConsumed = true;
    } else if (action.type === 'REST') {
      var hasNearThreat = state.monsters.some(function (m) {
        return m.alive && Math.abs(m.x - hero.x) + Math.abs(m.y - hero.y) <= 2;
      });
      var restHeal = (hasNearThreat ? 4 : 8) + (state.healBonus || 0);
      hero.hp = clamp(hero.hp + restHeal, 1, hero.maxHp);
      hero.armor = hasNearThreat ? clamp(hero.armor + 4, 0, hero.maxArmor) : hero.maxArmor;
      hero.guardTurns = 1; // Defensive stance: halves incoming damage this turn!
      state.lastAbyssFx.push({ type: 'HEAL_WAVE', fromX: hero.x, fromY: hero.y, toX: hero.x, toY: hero.y, amount: restHeal, armorGain: hasNearThreat ? 4 : hero.maxArmor, actorName: hasNearThreat ? '방어 태세' : '숨 고르기' });
      turnConsumed = true;
    } else if (action.type === 'MOVE_OR_BUMP') {
      var dx = clamp(pay.dx, -1, 1);
      var dy = clamp(pay.dy, -1, 1);
      if (dx === 0 && dy === 0) return prevState;
      var nx = hero.x + dx;
      var ny = hero.y + dy;
      if (!isWalkable(state, nx, ny)) return prevState;

      state.pendingMerchantEvent = null;
      var enemy = getMonsterAt(state, nx, ny);
      if (enemy) {
        resolveSoloClash(state, hero, enemy, AT);
      } else {
        hero.x = nx;
        hero.y = ny;
        resolveTileInteractions(state, hero, nx, ny, AT);
        if (state.floor !== floorBefore) enteredNewFloor = true;
      }
      turnConsumed = true;
    }

    if (!turnConsumed) return prevState;

    // Advance turn counters & cooldowns
    state.turn += 1;
    if (action.type !== 'USE_HERO_POWER' && hero.powerCooldown > 0) {
      hero.powerCooldown -= 1;
      hero.heroPowerCooldown = hero.powerCooldown;
    }
    if (action.type !== 'DASH' && action.type !== 'DASH_PURSUIT' && hero.dashCooldown > 0) {
      hero.dashCooldown -= 1;
    }

    // Passive out-of-combat armor recovery
    if (!state.lastCombatResult && hero.alive) {
      var regen = 1 + (state.passiveArmorRegen || 0);
      hero.armor = clamp(hero.armor + regen, 0, hero.maxArmor);
    }

    // Unconditional End-of-Turn Active Gimmicks (All 7 periodic/action gimmicks fire with ZERO conditional hoops!)
    if (!enteredNewFloor && state.status === 'PLAYING' && hero.alive) {
      // 1. ORBIT_BLADES (★ Legendary Lv.1): Every turn, slash all foes within 2 tiles (5x5) for 9 pierce!
      var orbLv = getGimmickLevel(state, 'ORBIT_BLADES');
      if (orbLv > 0 && state.status === 'PLAYING') {
        var orbSpec = AT.getRelicLevelSpec('rel_orbit_blades', orbLv);
        var orbRad = (orbSpec && orbSpec.radius) || 2;
        var orbDmg = (orbSpec && orbSpec.damage) || 9;
        var orbHits = 0;
        for (var oi = 0; oi < state.monsters.length; oi++) {
          var om = state.monsters[oi];
          if (!om.alive) continue;
          if (Math.max(Math.abs(om.x - hero.x), Math.abs(om.y - hero.y)) <= orbRad) {
            applyDamageToMonster(om, orbDmg, { pierce: true });
            orbHits++;
            if (!om.alive) handleMonsterDeath(state, hero, om, AT);
          }
        }
        if (orbHits > 0) {
          state.lastAbyssFx.push({ type: 'ORBIT_SLASH', x: hero.x, y: hero.y, damage: orbDmg, hits: orbHits, radius: orbRad, level: orbLv });
          pushBroadcast(state, 'SPIRIT_RELIC', '⚔️ [궤도 성검진!] 2칸 성검 참격으로 ' + orbHits + '체 관통(-' + orbDmg + ')!');
        }
      }

      // 2. LIGHTNING (★ Legendary Lv.1): Every turn, strike up to 2 visible foes within 5 tiles for 12 pierce!
      var ligLv = getGimmickLevel(state, 'LIGHTNING');
      if (ligLv > 0 && state.status === 'PLAYING') {
        var ligSpec = AT.getRelicLevelSpec('rel_lightning', ligLv);
        var ligRange = (ligSpec && ligSpec.range) || 5;
        var ligMax = (ligSpec && ligSpec.targets) || 2;
        var ligDmg = (ligSpec && ligSpec.damage) || 12;
        var ligCands = [];
        for (var li = 0; li < state.monsters.length; li++) {
          var lm = state.monsters[li];
          if (!lm.alive) continue;
          var ld = Math.abs(lm.x - hero.x) + Math.abs(lm.y - hero.y);
          if (ld <= ligRange && state.grid[lm.y][lm.x].fog === 2) {
            ligCands.push({ m: lm, d: ld });
          }
        }
        ligCands.sort(function (a, b) { return a.d - b.d; });
        var ligPicked = ligCands.slice(0, ligMax);
        for (var lp = 0; lp < ligPicked.length; lp++) {
          var boltMon = ligPicked[lp].m;
          if (!boltMon.alive) continue;
          var lRes = applyDamageToMonster(boltMon, ligDmg, { pierce: true });
          state.lastAbyssFx.push({ type: 'LIGHTNING_STRIKE', x: boltMon.x, y: boltMon.y, damage: lRes.hpDamage, level: ligLv });
          pushBroadcast(state, 'SPIRIT_RELIC', '⚡ [천둥군주의 왕관!] 하늘 낙뢰가 ' + boltMon.name + '을 강타(-' + lRes.hpDamage + ')!');
          if (!boltMon.alive) handleMonsterDeath(state, hero, boltMon, AT);
        }
      }

      // 3. FROST_NOVA (◆ Epic Lv.1~3): Unconditional periodic/every-turn freezing nova!
      var frLv = getGimmickLevel(state, 'FROST_NOVA');
      if (frLv > 0 && state.status === 'PLAYING') {
        var frSpec = AT.getRelicLevelSpec('rel_frost_nova', frLv);
        var frInt = (frSpec && frSpec.interval) || 1;
        if (state.turn % frInt === 0) {
          var frRad = (frSpec && frSpec.radius) || 2;
          var frDmg = (frSpec && frSpec.damage) || 6;
          var frWeak = (frSpec && frSpec.weaken) || 2;
          var frArm = (frSpec && frSpec.armorGain) || 0;
          if (frArm > 0) hero.armor = clamp(hero.armor + frArm, 0, hero.maxArmor);
          var frHits = 0;
          for (var fri = 0; fri < state.monsters.length; fri++) {
            var fm2 = state.monsters[fri];
            if (!fm2.alive) continue;
            if (Math.abs(fm2.x - hero.x) + Math.abs(fm2.y - hero.y) <= frRad) {
              applyDamageToMonster(fm2, frDmg, { pierce: true });
              fm2.weakenTurns = Math.max(fm2.weakenTurns || 0, 2);
              fm2.weakenAmt = Math.max(fm2.weakenAmt || 0, frWeak);
              frHits++;
              if (!fm2.alive) handleMonsterDeath(state, hero, fm2, AT);
            }
          }
          if (frHits > 0) {
            state.lastAbyssFx.push({ type: 'FROST_NOVA', x: hero.x, y: hero.y, count: frHits, damage: frDmg, radius: frRad, level: frLv });
            pushBroadcast(state, 'DIPLOMACY', '❄️ [서리 수호 결계 Lv.' + frLv + '] ' + frRad + '칸 서리 폭발로 ' + frHits + '체 빙결(관통 ' + frDmg + ' · 공-' + frWeak + ')!');
          }
        }
      }

      // 4. SHADOW_BLADES (◆ Epic Lv.1~3): Unconditional shadow clone slash on every turn action!
      var sbLv = getGimmickLevel(state, 'SHADOW_BLADES');
      if (sbLv > 0 && state.status === 'PLAYING') {
        var sbSpec = AT.getRelicLevelSpec('rel_shadow_blades', sbLv);
        var sbRad = (sbSpec && sbSpec.radius) || 1;
        var sbDmg = (sbSpec && sbSpec.damage) || 6;
        var sbHits = 0;
        for (var sbi = 0; sbi < state.monsters.length; sbi++) {
          var sbm = state.monsters[sbi];
          if (!sbm.alive) continue;
          if (Math.max(Math.abs(sbm.x - hero.x), Math.abs(sbm.y - hero.y)) <= sbRad) {
            applyDamageToMonster(sbm, sbDmg, { pierce: true });
            sbHits++;
            if (!sbm.alive) handleMonsterDeath(state, hero, sbm, AT);
          }
        }
        if (sbHits > 0) {
          state.lastAbyssFx.push({ type: 'SHADOW_BURST', x: hero.x, y: hero.y, damage: sbDmg, hits: sbHits, radius: sbRad, level: sbLv });
          pushBroadcast(state, 'SPIRIT_RELIC', '💨 [그림자 분신 검무 Lv.' + sbLv + '] ' + sbRad + '칸 분신 참격으로 ' + sbHits + '체 베어냄(관통 ' + sbDmg + ')!');
        }
      }

      // 5. HOLY_GRAIL (● Rare Lv.1~5): Unconditional periodic Holy Judgment Wave (AoE pierce + HP/Armor heal)!
      var hgLv = getGimmickLevel(state, 'HOLY_GRAIL');
      if (hgLv > 0 && state.status === 'PLAYING') {
        var hgSpec = AT.getRelicLevelSpec('rel_holy_grail', hgLv);
        var hgInt = (hgSpec && hgSpec.interval) || 3;
        if (state.turn % hgInt === 0) {
          var hgRad = (hgSpec && hgSpec.radius) || 2;
          var hgDmg = (hgSpec && hgSpec.damage) || 5;
          var hgHeal = (hgSpec && hgSpec.heal) || 4;
          var hgArm = (hgSpec && hgSpec.armorGain) || 1;
          var hgHits = 0;
          for (var hgi = 0; hgi < state.monsters.length; hgi++) {
            var hgm = state.monsters[hgi];
            if (!hgm.alive) continue;
            if (Math.abs(hgm.x - hero.x) + Math.abs(hgm.y - hero.y) <= hgRad) {
              applyDamageToMonster(hgm, hgDmg, { pierce: true });
              hgHits++;
              if (!hgm.alive) handleMonsterDeath(state, hero, hgm, AT);
            }
          }
          var needHeal = hero.hp < hero.maxHp || hero.armor < hero.maxArmor;
          hero.hp = clamp(hero.hp + hgHeal, 1, hero.maxHp);
          hero.armor = clamp(hero.armor + hgArm, 0, hero.maxArmor);
          if (hgHits > 0 || needHeal) {
            state.lastAbyssFx.push({ type: 'HOLY_NOVA', x: hero.x, y: hero.y, damage: hgDmg, hits: hgHits, heal: hgHeal, armorGain: hgArm, radius: hgRad, level: hgLv });
            if (hgHits > 0) {
              pushBroadcast(state, 'SPIRIT_RELIC', '🏆 [성광의 심판 성배 Lv.' + hgLv + '] ' + hgRad + '칸 성광 심판(' + hgHits + '체 관통 ' + hgDmg + ' · +' + hgHeal + '♥ +' + hgArm + '🛡)!');
            }
          }
        }
      }

      // 6. ABYSS_BOMBARD (● Rare Lv.1~5): Unconditional automatic artillery bombardment (1->3 volleys, 3x3 splash)!
      var abLv = getGimmickLevel(state, 'ABYSS_BOMBARD');
      if (abLv > 0 && state.status === 'PLAYING') {
        var abSpec = AT.getRelicLevelSpec('rel_abyss_bombard', abLv);
        var abInt = (abSpec && abSpec.interval) || 2;
        if (state.turn % abInt === 0) {
          var abRange = (abSpec && abSpec.range) || 3;
          var abVolleys = (abSpec && abSpec.volleys) || 1;
          var abSplash = (abSpec && abSpec.splashRadius) || 0;
          var abDmg = (abSpec && abSpec.damage) || 6;
          var abCands = [];
          for (var abi = 0; abi < state.monsters.length; abi++) {
            var abm = state.monsters[abi];
            if (!abm.alive) continue;
            var abd = Math.abs(abm.x - hero.x) + Math.abs(abm.y - hero.y);
            if (abd <= abRange && state.grid[abm.y][abm.x].fog === 2) {
              abCands.push({ m: abm, d: abd });
            }
          }
          abCands.sort(function (a, b) { return a.d - b.d; });
          if (abCands.length > 0) {
            var bombHitsById = {};
            var shotsFired = 0;
            for (var v = 0; v < abVolleys; v++) {
              var aliveAb = abCands.filter(function (e) { return e.m.alive; });
              if (aliveAb.length === 0) break;
              var centerMon = aliveAb[v % aliveAb.length].m;
              var cx = centerMon.x;
              var cy = centerMon.y;
              shotsFired++;
              state.lastAbyssFx.push({ type: 'BOMBARD', fromX: hero.x, fromY: hero.y, x: cx, y: cy, damage: abDmg, splashRadius: abSplash, level: abLv, volley: v });
              for (var sp2 = 0; sp2 < state.monsters.length; sp2++) {
                var targetM = state.monsters[sp2];
                if (!targetM.alive) continue;
                var inZone = abSplash > 0
                  ? (Math.max(Math.abs(targetM.x - cx), Math.abs(targetM.y - cy)) <= abSplash)
                  : (targetM.id === centerMon.id);
                if (!inZone) continue;
                var prevB = bombHitsById[targetM.id] || 0;
                bombHitsById[targetM.id] = prevB + 1;
                var bDmg = prevB === 0 ? abDmg : Math.max(3, Math.round(abDmg * 0.6));
                applyDamageToMonster(targetM, bDmg, { pierce: true });
                if (!targetM.alive) handleMonsterDeath(state, hero, targetM, AT);
              }
            }
            if (shotsFired > 0) {
              pushBroadcast(state, 'PLUNDER', '💣 [심연 연쇄 포격기 Lv.' + abLv + '] ' + shotsFired + '연발 ' + (abSplash > 0 ? '3×3 광역 ' : '') + '포격 투하(관통 ' + abDmg + ')!');
            }
          }
        }
      }

      // 7. GALE_CYCLONE (● Rare Lv.1~5): Unconditional 4-way -> 8-way piercing wind blades!
      var gcLv = getGimmickLevel(state, 'GALE_CYCLONE');
      if (gcLv > 0 && state.status === 'PLAYING') {
        var gcSpec = AT.getRelicLevelSpec('rel_gale_cyclone', gcLv);
        var gcInt = (gcSpec && gcSpec.interval) || 2;
        if (state.turn % gcInt === 0) {
          var gcRange = (gcSpec && gcSpec.range) || 2;
          var gcDirsCount = (gcSpec && gcSpec.dirs) || 4;
          var gcDmg = (gcSpec && gcSpec.damage) || 6;
          var gcBreak = Boolean(gcSpec && gcSpec.armorBreak);
          var dirs = gcDirsCount >= 8
            ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
            : [[1, 0], [-1, 0], [0, 1], [0, -1]];
          var galeHits = 0;
          var hitIds = {};
          for (var dIdx = 0; dIdx < dirs.length; dIdx++) {
            var ddxG = dirs[dIdx][0];
            var ddyG = dirs[dIdx][1];
            for (var step = 1; step <= gcRange; step++) {
              var gx = hero.x + ddxG * step;
              var gy = hero.y + ddyG * step;
              if (!inBounds(gx, gy)) break;
              var tidG = state.grid[gy][gx].tileId;
              if (tidG === TILE.WALL_CRYPT || tidG === TILE.WALL_OBSIDIAN) break;
              var gMon = getMonsterAt(state, gx, gy);
              if (gMon && gMon.alive && !hitIds[gMon.id]) {
                hitIds[gMon.id] = true;
                if (gcBreak) gMon.armor = 0;
                applyDamageToMonster(gMon, gcDmg, { pierce: true });
                galeHits++;
                if (!gMon.alive) handleMonsterDeath(state, hero, gMon, AT);
              }
            }
          }
          if (galeHits > 0) {
            state.lastAbyssFx.push({ type: 'GALE_CYCLONE', x: hero.x, y: hero.y, dirs: gcDirsCount, range: gcRange, damage: gcDmg, hits: galeHits, level: gcLv });
            pushBroadcast(state, 'SPIRIT_RELIC', '🌪️ [질풍 회오리 칼날 Lv.' + gcLv + '] ' + gcDirsCount + '방향 ' + gcRange + '칸 관통 검기(' + galeHits + '체 -' + gcDmg + (gcBreak ? ' · 방어파쇄' : '') + ')!');
          }
        }
      }
    }

    // Resolve telegraphs & monster AI if still playing on the same floor
    if (!enteredNewFloor && state.status === 'PLAYING' && hero.alive) {
      resolveTelegraphs(state, hero);
      if (hero.alive && state.status === 'PLAYING') {
        stepMonstersAndBoss(state, hero, AT);
      }
    }
    hero.guardTurns = 0;

    // Permadeath check
    if (!hero.alive && state.status === 'PLAYING') {
      state.status = 'PLAYER_DEAD';
      state.winner = {
        isPlayer: false,
        name: hero.fullName,
        reason: '💀 B' + state.floor + 'F 심연 속에서 단신 영웅이 쓰러졌습니다...'
      };
      pushBroadcast(state, 'HERO_SLAIN', '💀 [영구 탈락] ' + hero.fullName + '이(가) B' + state.floor + 'F 심연에서 쓰러졌습니다.');
    }

    updateFog(state);
    return state;
  }

  return Object.freeze({
    TILE: TILE,
    MAP_W: MAP_W,
    MAP_H: MAP_H,
    generateFloorGrid: generateFloorGrid,
    createAbyssState: createAbyssState,
    dispatchAbyssAction: dispatchAbyssAction,
    findDashTargets: findDashTargets,
    findPowerTargets: findPowerTargets
  });
});
