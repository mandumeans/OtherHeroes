/**
 * Other Heroes — Stage 3: Castle Nosferatu Pure Deterministic Engine (`src/castle-engine.js`)
 * 12-Hero Gothic Vampire Castle Battle Royale
 *
 * Pure Node.js & Browser UMD deterministic reducer (Zero DOM/Browser globals).
 * Exports `OtherHeroesCastleEngine` (`window.OtherHeroesCastleEngine` & `module.exports`).
 */
(function (root, factory) {
  var Types = null;
  var CT = null;
  if (typeof module === 'object' && module.exports) {
    Types = require('./types.js');
    CT = require('./castle-types.js');
  } else {
    Types = root ? root.OtherHeroesTypes : null;
    CT = root ? root.OtherHeroesCastleTypes : null;
  }
  var api = factory(Types, CT);
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.OtherHeroesCastleEngine = api;
  if (typeof window !== 'undefined') window.OtherHeroesCastleEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (Types, CT) {
  'use strict';

  var W = CT.WORLD_CONFIG.width;
  var H = CT.WORLD_CONFIG.height;
  var CX = CT.WORLD_CONFIG.centerX;
  var CY = CT.WORLD_CONFIG.centerY;
  var TT = CT.TILE_TYPES;

  var DIRS4 = [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 }
  ];

  // ============================================================================
  // 1. PURE DETERMINISTIC UTILITIES
  // ============================================================================

  function createRng(seed) {
    var s = (Number(seed) >>> 0) || 0x9e3779b9;
    return function next() {
      s = (s + 0x6d2b79f5) >>> 0;
      var t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  function rngNext(state) {
    state._rngState = ((state._rngState || state.seed || 1) + 0x6d2b79f5) >>> 0;
    var s = state._rngState;
    var t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  function rngInt(state, min, max) {
    if (max <= min) return min;
    return min + Math.floor(rngNext(state) * (max - min + 1));
  }

  function clamp(v, lo, hi) {
    var n = Number(v);
    if (!Number.isFinite(n)) return lo;
    return n < lo ? lo : (n > hi ? hi : n);
  }

  function safeInt(v, fallback) {
    var n = Number(v);
    return Number.isFinite(n) ? Math.trunc(n) : (fallback || 0);
  }

  function inBounds(x, y) {
    return x >= 0 && y >= 0 && x < W && y < H;
  }

  function chebyshev(x1, y1, x2, y2) {
    return Math.max(Math.abs(x1 - x2), Math.abs(y1 - y2));
  }

  function manhattan(x1, y1, x2, y2) {
    return Math.abs(x1 - x2) + Math.abs(y1 - y2);
  }

  function cloneState(s) {
    return JSON.parse(JSON.stringify(s));
  }

  function isPassable(grid, x, y) {
    if (!inBounds(x, y)) return false;
    var meta = CT.TILE_META[grid[y][x].tileId];
    return Boolean(meta && meta.passable);
  }

  function getPlayer(state) {
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i].id === state.playerId) return state.heroes[i];
    }
    return state.heroes[0] || null;
  }

  function getHeroById(state, id) {
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i].id === id) return state.heroes[i];
    }
    return null;
  }

  function getAliveHeroes(state) {
    var list = [];
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i].alive) list.push(state.heroes[i]);
    }
    return list;
  }

  function getCityById(state, id) {
    for (var i = 0; i < state.cityStates.length; i++) {
      if (state.cityStates[i].id === id) return state.cityStates[i];
    }
    return null;
  }

  function getMonsterAt(state, x, y) {
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m.alive !== false && m.hp > 0 && m.x === x && m.y === y) return m;
    }
    return null;
  }

  function getHeroAt(state, x, y, excludeId) {
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (h.alive && h.id !== excludeId && h.x === x && h.y === y) return h;
    }
    return null;
  }

  function isCellVisibleToPlayer(state, x, y) {
    return inBounds(x, y) && state.grid[y][x].fog === 2;
  }

  function pushBroadcast(state, category, message) {
    if (!Array.isArray(state.broadcasts)) state.broadcasts = [];
    state.broadcasts.push({
      id: 'cb_' + state.turn + '_' + (state.broadcasts.length + 1),
      turn: state.turn,
      category: category || 'WORLD',
      message: message
    });
    if (state.broadcasts.length > 140) {
      state.broadcasts = state.broadcasts.slice(state.broadcasts.length - 140);
    }
  }

  function pushFx(state, fx) {
    if (!Array.isArray(state.lastCastleFx)) state.lastCastleFx = [];
    if (state.lastCastleFx.length < 32) {
      state.lastCastleFx.push(fx);
    }
  }

  // Never let an off-player AI skirmish overwrite the player's own combat result in the same turn
  function setCombatResult(state, cr) {
    if (!cr) return;
    var involvesPlayer = cr.attackerId === state.playerId || cr.defenderId === state.playerId;
    if (state.lastCombatResult && !involvesPlayer) {
      var prevPlayer = state.lastCombatResult.attackerId === state.playerId || state.lastCombatResult.defenderId === state.playerId;
      if (prevPlayer) return;
    }
    state.lastCombatResult = cr;
  }

  function hasKeyword(entity, kw) {
    return Array.isArray(entity.keywords) && entity.keywords.indexOf(kw) >= 0;
  }

  function addKeyword(entity, kw) {
    if (!kw) return;
    if (!Array.isArray(entity.keywords)) entity.keywords = [];
    if (entity.keywords.indexOf(kw) < 0) entity.keywords.push(kw);
  }

  function computeEffectiveStats(state, hero) {
    var atk = safeInt(hero.atk, 10);
    var maxHp = safeInt(hero.maxHp, 34);
    var maxArmor = safeInt(hero.maxArmor, 4);
    var vision = CT.WORLD_CONFIG.defaultVisionRadius;
    var kws = Array.isArray(hero.keywords) ? hero.keywords.slice() : [];
    var addKw = function (k) { if (k && kws.indexOf(k) < 0) kws.push(k); };

    // Noble House Suzerain Bonuses
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c.suzerainId === hero.id && !c.isRuined && c.suzerainBonus) {
        if (c.suzerainBonus.atk) atk += c.suzerainBonus.atk;
        if (c.suzerainBonus.maxHp) maxHp += c.suzerainBonus.maxHp;
        if (c.suzerainBonus.maxArmor) maxArmor += c.suzerainBonus.maxArmor;
        if (c.suzerainBonus.visionBonus) vision += c.suzerainBonus.visionBonus;
        if (c.suzerainBonus.keyword) addKw(c.suzerainBonus.keyword);
      }
    }

    // Blood Moon Bonus
    if (state.bloodMoon && state.bloodMoon.active) {
      atk += CT.BLOOD_MOON_CONFIG.heroAtkBonus;
    }

    // Temporary hero power buffs
    if (hero.nextAttackBonus) atk += safeInt(hero.nextAttackBonus, 0);
    if (hero.nextAttackPierce) addKw('PIERCE');
    if (hero.nextAttackFirstStrike) addKw('FIRST_STRIKE');

    // Weakened debuff
    if (hero.weakenedTurns > 0) {
      atk = Math.max(3, atk - safeInt(hero.weakenedAmt, 2));
    }

    return {
      atk: Math.max(1, atk),
      maxHp: Math.max(10, maxHp),
      maxArmor: clamp(maxArmor, 0, 22),
      vision: clamp(vision, 3, 7),
      keywords: kws
    };
  }

  function updateHeroScore(state, hero) {
    var score = 0;
    score += safeInt(hero.heroKills, 0) * 260;
    score += safeInt(hero.bossKills, 0) * 350;
    score += safeInt(hero.thrallKills, 0) * 90;
    score += safeInt(hero.monsterKills, 0) * 18;
    score += safeInt(hero.shrinesClaimed, 0) * 35;
    score += safeInt(hero.questsCompleted, 0) * 55;
    score += (Array.isArray(hero.cursedRelics) ? hero.cursedRelics.length : 0) * 80;
    score += hero.sovereignOfBlood ? 450 : 0;
    score += Math.floor(safeInt(hero.gold, 0) * 0.2);
    score += safeInt(hero.level, 1) * 30;
    hero.score = score;
    return score;
  }

  function recomputeFog(state) {
    var player = getPlayer(state);
    for (var y = 0; y < H; y++) {
      for (var x = 0; x < W; x++) {
        if (state.grid[y][x].fog === 2) state.grid[y][x].fog = 1;
      }
    }
    if (!player || !player.alive) return;
    var eff = computeEffectiveStats(state, player);
    var r = eff.vision;
    for (var dy = -r; dy <= r; dy++) {
      for (var dx = -r; dx <= r; dx++) {
        var nx = player.x + dx;
        var ny = player.y + dy;
        if (!inBounds(nx, ny)) continue;
        if (dx * dx + dy * dy <= r * r + 2) {
          state.grid[ny][nx].fog = 2;
        }
      }
    }
  }

  // ============================================================================
  // 2. PROCEDURAL 64x64 GOTHIC CASTLE GENERATION (100% BFS CONNECTED)
  // ============================================================================

  function generateCastleGrid(rng) {
    var grid = [];
    for (var y = 0; y < H; y++) {
      var row = [];
      for (var x = 0; x < W; x++) {
        var d = chebyshev(x, y, CX, CY);
        var tileId = TT.COURTYARD;
        if (d <= 3) {
          tileId = TT.THRONE_HALL;
        } else if (x === CX || y === CY) {
          tileId = TT.CARPET_HALL;
        } else if (d >= 24) {
          var rOuter = rng();
          tileId = rOuter < 0.42 ? TT.ROSE_GARDEN : (rOuter < 0.72 ? TT.ASH_CRYPT : TT.COURTYARD);
        } else if (d >= 14 && d <= 23) {
          var rMid = rng();
          tileId = rMid < 0.28 ? TT.ROSE_GARDEN : (rMid < 0.48 ? TT.ASH_CRYPT : TT.COURTYARD);
        } else {
          tileId = rng() < 0.3 ? TT.CARPET_HALL : TT.COURTYARD;
        }
        row.push({
          x: x,
          y: y,
          tileId: tileId,
          fog: 0,
          trace: null,
          shrineClaimed: false,
          springCooldown: 0,
          cityId: null
        });
      }
      grid.push(row);
    }

    // Solid perimeter gothic battlements (outer border 0 and W-1/H-1)
    for (var b = 0; b < W; b++) {
      grid[0][b].tileId = TT.CASTLE_WALL;
      grid[H - 1][b].tileId = TT.CASTLE_WALL;
      grid[b][0].tileId = TT.CASTLE_WALL;
      grid[b][W - 1].tileId = TT.CASTLE_WALL;
    }

    // Concentric Gothic Castle Walls & Blood Moats with wide cardinal + diagonal archways (64x64 scale)
    var rings = [
      { rad: 22, wallTile: TT.BLOOD_MOAT, gateWidth: 3 },
      { rad: 12, wallTile: TT.CASTLE_WALL, gateWidth: 3 }
    ];
    for (var ri = 0; ri < rings.length; ri++) {
      var rg = rings[ri];
      for (var gy = CY - rg.rad; gy <= CY + rg.rad; gy++) {
        for (var gx = CX - rg.rad; gx <= CX + rg.rad; gx++) {
          if (!inBounds(gx, gy)) continue;
          if (chebyshev(gx, gy, CX, CY) !== rg.rad) continue;
          var onCardinal = Math.abs(gx - CX) <= rg.gateWidth || Math.abs(gy - CY) <= rg.gateWidth;
          var onDiag = Math.abs(Math.abs(gx - CX) - Math.abs(gy - CY)) <= 1;
          if (!onCardinal && !onDiag && rng() < 0.72) {
            grid[gy][gx].tileId = rg.wallTile;
          }
        }
      }
    }

    // Scattered Gothic Pillars / Wall Clusters for tactical cover (64x64 scale)
    for (var c = 0; c < 84; c++) {
      var px = 2 + Math.floor(rng() * (W - 4));
      var py = 2 + Math.floor(rng() * (H - 4));
      if (chebyshev(px, py, CX, CY) <= 4 || px === CX || py === CY) continue;
      grid[py][px].tileId = rng() < 0.75 ? TT.CASTLE_WALL : TT.BLOOD_MOAT;
    }

    // Guarantee 100% BFS connectivity from center (CX, CY)
    var visited = {};
    var queue = [{ x: CX, y: CY }];
    visited[CX + ',' + CY] = true;
    while (queue.length > 0) {
      var cur = queue.shift();
      for (var d4 = 0; d4 < 4; d4++) {
        var nx = cur.x + DIRS4[d4].dx;
        var ny = cur.y + DIRS4[d4].dy;
        if (!inBounds(nx, ny)) continue;
        var key = nx + ',' + ny;
        if (!visited[key] && isPassable(grid, nx, ny)) {
          visited[key] = true;
          queue.push({ x: nx, y: ny });
        }
      }
    }
    // Convert any unreachable passable pocket to wall across full 36x36 grid
    for (var uy = 0; uy < H; uy++) {
      for (var ux = 0; ux < W; ux++) {
        if (isPassable(grid, ux, uy) && !visited[ux + ',' + uy]) {
          grid[uy][ux].tileId = TT.CASTLE_WALL;
        }
      }
    }

    return grid;
  }

  function findOpenTiles(grid, pred) {
    var out = [];
    for (var y = 1; y < H - 1; y++) {
      for (var x = 1; x < W - 1; x++) {
        if (isPassable(grid, x, y) && (!pred || pred(x, y, grid[y][x]))) {
          out.push({ x: x, y: y });
        }
      }
    }
    return out;
  }

  function pickSpacedTile(rng, candidates, usedList, minDist) {
    if (candidates.length === 0) return null;
    for (var attempt = 0; attempt < 180; attempt++) {
      var pick = candidates[Math.floor(rng() * candidates.length)];
      var ok = true;
      for (var u = 0; u < usedList.length; u++) {
        if (chebyshev(pick.x, pick.y, usedList[u].x, usedList[u].y) < minDist) {
          ok = false;
          break;
        }
      }
      if (ok) return pick;
    }
    // Fallback: farthest from existing
    var best = candidates[0];
    var bestScore = -1;
    for (var i = 0; i < candidates.length; i++) {
      var cand = candidates[i];
      var minD = 999;
      for (var j = 0; j < usedList.length; j++) {
        var dist = chebyshev(cand.x, cand.y, usedList[j].x, usedList[j].y);
        if (dist < minD) minD = dist;
      }
      if (minD > bestScore) {
        bestScore = minD;
        best = cand;
      }
    }
    return best;
  }

  // ============================================================================
  // 3. STATE CREATION (`createCastleState`)
  // ============================================================================

  function createCastleState(options) {
    var opts = options || {};
    var seed = safeInt(opts.seed, 100001);
    var playerHeroId = opts.heroId || 'vampire_hunter';
    var diffKey = (opts.difficulty && CT.DIFFICULTY_CONFIGS[opts.difficulty]) ? opts.difficulty : 'NORMAL';
    var diff = CT.DIFFICULTY_CONFIGS[diffKey];
    var rng = createRng(seed);

    var grid = generateCastleGrid(rng);
    var usedPois = [{ x: CX, y: CY }];

    // 1. Place 5 Vampire Noble Houses in ring distance 12..23 from center (64x64 scale)
    var houseCandidates = findOpenTiles(grid, function (x, y) {
      var d = chebyshev(x, y, CX, CY);
      return d >= 12 && d <= 23;
    });
    var cityStates = [];
    var HOUSE_COLORS = {
      CRIMSON: '#e11d48',
      IRON: '#94a3b8',
      ARCANE: '#a855f7',
      FAITH: '#f43f5e',
      GOLD: '#eab308'
    };
    for (var hi = 0; hi < CT.NOBLE_HOUSES.length; hi++) {
      var hTpl = CT.NOBLE_HOUSES[hi];
      var hPos = pickSpacedTile(rng, houseCandidates, usedPois, 14) || { x: CX + 14, y: CY };
      usedPois.push(hPos);
      grid[hPos.y][hPos.x].tileId = hTpl.tileId;
      grid[hPos.y][hPos.x].cityId = hTpl.id;
      cityStates.push({
        id: hTpl.id,
        name: hTpl.name,
        shortName: hTpl.shortName,
        type: '혈족 가문',
        theme: hTpl.theme,
        bannerColor: HOUSE_COLORS[hTpl.theme] || '#e11d48',
        x: hPos.x,
        y: hPos.y,
        tileId: hTpl.tileId,
        suzerainId: null,
        suzerainSummary: hTpl.suzerainSummary,
        suzerainBonus: Object.assign({ description: hTpl.suzerainSummary }, hTpl.suzerainBonus),
        favorByHero: {},
        quest: {
          type: 'SLAY_MONSTERS',
          name: hTpl.questTitle,
          title: hTpl.questTitle,
          description: hTpl.questTitle + ' (우호 +45 · +35G)',
          favorGain: 45,
          xpGain: 30,
          targetCount: 2,
          progressByHero: {}
        },
        guard: {
          name: hTpl.guardName,
          atk: Math.round(hTpl.guardAtk * diff.monsterStatScale),
          hp: Math.round(hTpl.guardHp * diff.monsterStatScale),
          maxHp: Math.round(hTpl.guardHp * diff.monsterStatScale),
          armor: hTpl.guardArmor,
          maxArmor: hTpl.guardArmor,
          castleFrame: 2
        },
        isRuined: false,
        ruinedTurnsLeft: 0
      });
    }

    // 2. Place 18 Cursed Relic Shrines across spacious 64x64 castle
    var shrineCandidates = findOpenTiles(grid, function (x, y, c) {
      return c.tileId !== TT.THRONE_HALL && !c.cityId && chebyshev(x, y, CX, CY) >= 6;
    });
    for (var si = 0; si < 18; si++) {
      var sPos = pickSpacedTile(rng, shrineCandidates, usedPois, 8);
      if (sPos) {
        usedPois.push(sPos);
        grid[sPos.y][sPos.x].tileId = TT.CURSED_SHRINE;
      }
    }

    // 3. Place 10 Holy Water Fountains
    for (var fi = 0; fi < 10; fi++) {
      var fPos = pickSpacedTile(rng, shrineCandidates, usedPois, 10);
      if (fPos) {
        usedPois.push(fPos);
        grid[fPos.y][fPos.x].tileId = TT.HOLY_FOUNTAIN;
      }
    }

    // 4. Place 28 Vampire Dens across 64x64 castle
    var denPositions = [];
    for (var di = 0; di < 28; di++) {
      var dPos = pickSpacedTile(rng, shrineCandidates, usedPois, 5);
      if (dPos) {
        usedPois.push(dPos);
        grid[dPos.y][dPos.x].tileId = TT.VAMPIRE_DEN;
        denPositions.push(dPos);
      }
    }

    // 5. Spawn 12 Heroes distributed across the FULL 64x64 castle (8 outer ring + 4 staggered mid ring)
    // Guarantees wide initial separation (~16..20 tiles apart) so early exploration feels spacious!
    var outerSpawnCandidates = findOpenTiles(grid, function (x, y, c) {
      var d = chebyshev(x, y, CX, CY);
      return d >= 23 && d <= 29 && !c.cityId && c.tileId !== TT.CURSED_SHRINE && c.tileId !== TT.VAMPIRE_DEN;
    });
    var midSpawnCandidates = findOpenTiles(grid, function (x, y, c) {
      var d = chebyshev(x, y, CX, CY);
      return d >= 10 && d <= 17 && !c.cityId && c.tileId !== TT.CURSED_SHRINE && c.tileId !== TT.VAMPIRE_DEN && c.tileId !== TT.THRONE_HALL;
    });
    var allSpawnCandidates = outerSpawnCandidates.concat(midSpawnCandidates);
    var heroUsed = [];
    var heroes = [];
    var orderedTemplates = [];
    var chosenTpl = CT.getHeroById(playerHeroId);
    orderedTemplates.push(chosenTpl);
    for (var th = 0; th < CT.CASTLE_HEROES.length; th++) {
      if (CT.CASTLE_HEROES[th].id !== chosenTpl.id) {
        orderedTemplates.push(CT.CASTLE_HEROES[th]);
      }
    }

    var angleOffset = rng() * Math.PI * 2;
    for (var idx = 0; idx < orderedTemplates.length; idx++) {
      var tpl = orderedTemplates[idx];
      var isPlayer = idx === 0;
      var inOuter = idx < 8;
      var sectorAngle = inOuter
        ? (angleOffset + (idx * Math.PI * 2) / 8)
        : (angleOffset + Math.PI / 4 + ((idx - 8) * Math.PI * 2) / 4);
      var targetRadius = inOuter ? 26.5 : 13.5;
      var targetX = Math.round(CX + Math.cos(sectorAngle) * targetRadius);
      var targetY = Math.round(CY + Math.sin(sectorAngle) * targetRadius);
      var pool = inOuter ? outerSpawnCandidates : midSpawnCandidates;
      var pos = null;
      var bestSectorDist = 9999;
      for (var ciS = 0; ciS < pool.length; ciS++) {
        var candS = pool[ciS];
        var tooClose = false;
        for (var uS = 0; uS < heroUsed.length; uS++) {
          if (chebyshev(candS.x, candS.y, heroUsed[uS].x, heroUsed[uS].y) < 14) { tooClose = true; break; }
        }
        if (tooClose) continue;
        var sd = manhattan(candS.x, candS.y, targetX, targetY);
        if (sd < bestSectorDist) { bestSectorDist = sd; pos = candS; }
      }
      if (!pos) pos = pickSpacedTile(rng, allSpawnCandidates, heroUsed, 14) || { x: 4 + (idx * 5) % (W - 8), y: 4 };
      heroUsed.push(pos);

      var baseAtk = isPlayer ? (tpl.atk + diff.playerBonusAtk) : Math.max(7, Math.round(tpl.atk * diff.aiStatScale));
      var baseHp = isPlayer ? (tpl.maxHp + diff.playerBonusHp) : Math.max(24, Math.round(tpl.maxHp * diff.aiStatScale));
      var baseArm = tpl.maxArmor;

      heroes.push({
        id: tpl.id,
        classId: tpl.id,
        className: tpl.title,
        name: tpl.name,
        title: tpl.title,
        fullName: tpl.fullName,
        roleLabel: tpl.roleLabel,
        combatRole: tpl.combatRole,
        aiPersonality: tpl.aiPersonality,
        isPlayer: isPlayer,
        spriteFrame: tpl.spriteFrame,
        abyssFrame: typeof tpl.abyssFrame === 'number' ? tpl.abyssFrame : undefined,
        castleFrame: typeof tpl.castleFrame === 'number' ? tpl.castleFrame : undefined,
        x: pos.x,
        y: pos.y,
        homeX: pos.x,
        homeY: pos.y,
        level: 1,
        xp: 0,
        xpToNext: 45,
        atk: baseAtk,
        hp: baseHp,
        maxHp: baseHp,
        armor: baseArm,
        maxArmor: baseArm,
        keywords: tpl.keywords.slice(),
        power: Object.assign({}, tpl.power),
        heroPower: Object.assign({ description: tpl.power.desc }, tpl.power),
        powerCooldown: 0,
        dashCooldown: 0,
        gold: isPlayer ? (40 + diff.playerBonusGold) : 40,
        potions: isPlayer ? diff.playerStartPotions : 2,
        maxPotions: 4,
        cursedRelics: [],
        spiritRelics: [],
        equipments: [],
        sovereignOfBlood: false,
        nextAttackBonus: 0,
        nextAttackPierce: false,
        nextAttackFirstStrike: false,
        onKillBuff: null,
        weakenedTurns: 0,
        weakenedAmt: 0,
        truceTurnsByHero: {},
        truces: {},
        notoriety: 0,
        alive: true,
        eliminatedTurn: null,
        eliminatedBy: null,
        heroKills: 0,
        monsterKills: 0,
        thrallKills: 0,
        bossKills: 0,
        shrinesClaimed: 0,
        questsCompleted: 0,
        plunders: 0,
        score: 0
      });
    }

    // 6. Spawn Wild Castle Monsters & Den Guardians
    var monsters = [];
    var monIdx = 1;
    var spawnMon = function (tpl, x, y, category) {
      var mHp = Math.max(10, Math.round(tpl.maxHp * diff.monsterStatScale));
      var mAtk = Math.max(4, Math.round(tpl.atk * diff.monsterStatScale));
      monsters.push({
        id: 'cmon_' + (monIdx++),
        templateId: tpl.id,
        name: tpl.name,
        category: category || 'WILD',
        isVampire: Boolean(tpl.isVampire),
        isBoss: false,
        x: x,
        y: y,
        atk: mAtk,
        hp: mHp,
        maxHp: mHp,
        armor: tpl.maxArmor || 0,
        maxArmor: tpl.maxArmor || 0,
        xpReward: tpl.xp,
        goldReward: tpl.gold,
        castleFrame: tpl.castleFrame,
        keywords: Array.isArray(tpl.keywords) ? tpl.keywords.slice() : [],
        weakenedTurns: 0,
        alive: true
      });
    };

    for (var dn = 0; dn < denPositions.length; dn++) {
      var dtpl = CT.MONSTER_TEMPLATES[dn % CT.MONSTER_TEMPLATES.length];
      spawnMon(dtpl, denPositions[dn].x, denPositions[dn].y, 'DEN');
    }
    var wildCandidates = findOpenTiles(grid, function (x, y, c) {
      if (c.cityId || c.tileId === TT.THRONE_HALL) return false;
      for (var hu = 0; hu < heroUsed.length; hu++) {
        if (chebyshev(x, y, heroUsed[hu].x, heroUsed[hu].y) <= 2) return false;
      }
      return true;
    });
    var wildUsed = denPositions.slice();
    for (var wi = 0; wi < 82; wi++) {
      var wPos = pickSpacedTile(rng, wildCandidates, wildUsed, 3);
      if (!wPos) break;
      wildUsed.push(wPos);
      var wtpl = CT.MONSTER_TEMPLATES[Math.floor(rng() * (wi % 5 === 0 ? 3 : 2))];
      spawnMon(wtpl, wPos.x, wPos.y, 'WILD');
    }

    var phase0 = CT.getBloodMistPhaseForTurn(1);
    var nextP = CT.getNextBloodMistPhase(1);
    var state = {
      mode: 'CASTLE_NOSFERATU',
      status: 'PLAYING',
      seed: seed,
      _rngState: (seed * 2654435761) >>> 0,
      difficulty: diffKey,
      turn: 1,
      maxTurns: CT.WORLD_CONFIG.maxTurns,
      width: W,
      height: H,
      grid: grid,
      playerId: chosenTpl.id,
      heroes: heroes,
      monsters: monsters,
      cityStates: cityStates,
      worldRelics: [],
      vanishedRelics: [],
      telegraphs: [],
      bloodMist: {
        phase: phase0.phase,
        safeRadius: phase0.safeRadius,
        damagePerTurn: phase0.damagePerTurn,
        centerX: CX,
        centerY: CY,
        nextPhaseTurn: nextP ? nextP.startTurn : null,
        nextSafeRadius: nextP ? nextP.safeRadius : phase0.safeRadius,
        warningActive: false,
        label: phase0.label
      },
      bloodMoon: {
        active: false,
        turnsLeft: 0,
        nextTurn: CT.BLOOD_MOON_CONFIG.intervalTurns,
        warningActive: false
      },
      nosferatuStatus: 'DORMANT',
      nosferatuSlayerId: null,
      nosferatuPos: { x: CX, y: CY },
      thrallsSpawned: 0,
      cursedRelicsGranted: 0,
      aliveCount: heroes.length,
      activeEncounter: null,
      autoExploreStopReason: null,
      lastCombatResult: null,
      lastCastleFx: [],
      broadcasts: [],
      winner: null,
      postMortemChronicle: null
    };

    for (var sh = 0; sh < state.heroes.length; sh++) updateHeroScore(state, state.heroes[sh]);
    recomputeFog(state);
    pushBroadcast(
      state,
      'WORLD',
      '🏰 노스페라투성에 12인의 영웅이 모였습니다.'
    );
    return state;
  }

  // ============================================================================
  // 4. CURSED RELICS (ACTIVE GIMMICKS FOR BOTH PLAYER & AI RIVALS)
  // ============================================================================

  function grantCursedRelic(state, hero, relicId, sourceLabel) {
    if (!hero || !hero.alive) return null;
    if (!Array.isArray(hero.cursedRelics)) hero.cursedRelics = [];
    var tpl = relicId ? CT.getCursedRelicById(relicId) : CT.CURSED_RELICS[rngInt(state, 0, CT.CURSED_RELICS.length - 1)];
    if (!tpl) return null;

    // Check existing for Lv.2 upgrade
    for (var i = 0; i < hero.cursedRelics.length; i++) {
      if (hero.cursedRelics[i].id === tpl.id) {
        if (hero.cursedRelics[i].level < 2) {
          hero.cursedRelics[i].level = 2;
          if (tpl.atk) hero.atk += tpl.atk;
          if (tpl.maxHp) { hero.maxHp += tpl.maxHp; hero.hp = Math.min(hero.maxHp, hero.hp + tpl.maxHp); }
          if (tpl.maxArmor) { hero.maxArmor = Math.min(20, hero.maxArmor + tpl.maxArmor); hero.armor = hero.maxArmor; }
          pushBroadcast(state, 'RELIC', '⚡ [' + (sourceLabel || '저주 성물 진화') + '] ' + hero.fullName + '의 『' + tpl.name + '』이(가) Lv.2로 각성했습니다!');
          return hero.cursedRelics[i];
        }
        // Already Lv.2 -> convert to bonus stats & gold
        hero.atk += 1;
        hero.gold += 35;
        return hero.cursedRelics[i];
      }
    }

    // If slots full (max 2), upgrade an owned Lv.1 relic or grant power overflow
    if (hero.cursedRelics.length >= CT.WORLD_CONFIG.maxCursedRelics) {
      for (var u = 0; u < hero.cursedRelics.length; u++) {
        if (hero.cursedRelics[u].level < 2) {
          hero.cursedRelics[u].level = 2;
          hero.atk += 1;
          pushBroadcast(state, 'RELIC', '⚡ [성물 공명] ' + hero.fullName + '이(가) 『' + hero.cursedRelics[u].name + '』을 Lv.2로 강화했습니다!');
          return hero.cursedRelics[u];
        }
      }
      hero.atk += 2;
      hero.maxHp += 5;
      hero.hp = Math.min(hero.maxHp, hero.hp + 5);
      return null;
    }

    var entry = {
      id: tpl.id,
      name: tpl.name,
      tier: tpl.tier,
      gimmick: tpl.gimmick,
      level: 1,
      maxLevel: 2,
      artAtlas: tpl.artAtlas,
      artFrame: tpl.artFrame,
      auraColor: tpl.auraColor
    };
    hero.cursedRelics.push(entry);
    state.cursedRelicsGranted = safeInt(state.cursedRelicsGranted, 0) + 1;
    if (tpl.atk) hero.atk += tpl.atk;
    if (tpl.maxHp) { hero.maxHp += tpl.maxHp; hero.hp = Math.min(hero.maxHp, hero.hp + tpl.maxHp); }
    if (tpl.maxArmor) { hero.maxArmor = Math.min(20, hero.maxArmor + tpl.maxArmor); hero.armor = hero.maxArmor; }
    if (tpl.keyword) addKeyword(hero, tpl.keyword);

    pushBroadcast(state, 'RELIC', '🔮 [' + (sourceLabel || '저주 성물') + '] ' + hero.fullName + '이(가) 『' + tpl.name + '』을(를) 장착했습니다!');
    return entry;
  }

  function applyDirectGimmickDamage(state, attacker, target, rawDmg, isHeroTarget, gimmickName) {
    var mult = attacker.sovereignOfBlood ? CT.NOSFERATU_BOSS_CONFIG.supremeBuff.gimmickDamageMult : 1.0;
    var dmg = Math.max(1, Math.round(rawDmg * mult));
    if (isHeroTarget) {
      if (!target.alive) return 0;
      target.hp = Math.max(0, target.hp - dmg);
      if (target.isPlayer) {
        pushBroadcast(state, 'COMBAT', '⚡ ' + attacker.fullName + '의 저주 성물(' + (gimmickName || '기믹') + ')에 ' + dmg + ' 관통 피해를 입었습니다!');
      }
      if (target.hp <= 0) {
        handleHeroElimination(state, target, attacker, '저주 성물 일격');
      }
      return dmg;
    } else {
      if (target.alive === false || target.hp <= 0) return 0;
      target.hp = Math.max(0, target.hp - dmg);
      if (target.hp <= 0) {
        handleMonsterSlain(state, attacker, target);
      }
      return dmg;
    }
  }

  function collectNearbyHostiles(state, hero, range, maxTargets, opts) {
    var o = opts || {};
    var found = [];
    // Enemy monsters / thralls / boss
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m.alive === false || m.hp <= 0) continue;
      var d = chebyshev(hero.x, hero.y, m.x, m.y);
      if (d <= range) found.push({ isHero: false, entity: m, dist: d });
    }
    // Hostile rival heroes (not in truce)
    for (var j = 0; j < state.heroes.length; j++) {
      var other = state.heroes[j];
      if (!other.alive || other.id === hero.id) continue;
      if (safeInt(hero.truceTurnsByHero[other.id], 0) > 0) continue;
      var dh = chebyshev(hero.x, hero.y, other.x, other.y);
      if (dh > range) continue;
      // Prevent invisible/unprovoked off-screen AI passive/ranged sniping of the player!
      if (!hero.isPlayer && other.isPlayer) {
        if (o.excludePlayerPassive && (dh > 1 || state.turn < 35)) continue;
        if (o.forAiPower && (state.turn < 35 || !isCellVisibleToPlayer(state, hero.x, hero.y))) continue;
      }
      found.push({ isHero: true, entity: other, dist: dh });
    }
    found.sort(function (a, b) { return a.dist - b.dist; });
    return maxTargets ? found.slice(0, maxTargets) : found;
  }

  function triggerCursedRelics(state, hero, phase, primaryTarget, primaryIsHero) {
    if (!hero || !hero.alive || !Array.isArray(hero.cursedRelics) || hero.cursedRelics.length === 0) return;
    var vis = hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y);

    for (var i = 0; i < hero.cursedRelics.length; i++) {
      var rel = hero.cursedRelics[i];
      var tpl = CT.getCursedRelicById(rel.id);
      if (!tpl) continue;
      var spec = rel.level >= 2 ? tpl.lv2 : tpl.lv1;

      if (phase === 'ON_ATTACK') {
        if (tpl.gimmick === 'INFERNO' && primaryTarget) {
          var cx = primaryTarget.x;
          var cy = primaryTarget.y;
          var hits = [];
          var hitPlayerInf = false;
          var all = collectNearbyHostiles(state, { id: hero.id, x: cx, y: cy, isPlayer: hero.isPlayer, truceTurnsByHero: hero.truceTurnsByHero }, spec.radius, 6, { excludePlayerPassive: !(primaryIsHero && primaryTarget.isPlayer) });
          for (var a = 0; a < all.length; a++) {
            var dInf = applyDirectGimmickDamage(state, hero, all[a].entity, spec.damage, all[a].isHero, tpl.name);
            if (dInf > 0) {
              if (all[a].isHero && all[a].entity.isPlayer) hitPlayerInf = true;
              hits.push({ x: all[a].entity.x, y: all[a].entity.y, dmg: dInf, label: (all[a].isHero && all[a].entity.isPlayer) ? ('🔥 성물 -' + dInf) : ('-' + dInf) });
            }
          }
          if ((vis || hitPlayerInf) && hits.length > 0) {
            pushFx(state, { kind: 'INFERNO', fromX: hero.x, fromY: hero.y, x: cx, y: cy, targets: hits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'VAMP_BATS') {
          var bTargets = collectNearbyHostiles(state, hero, spec.range, spec.targets, { excludePlayerPassive: !(primaryIsHero && primaryTarget && primaryTarget.isPlayer) });
          var bHits = [];
          var hitPlayerBat = false;
          var totalHeal = 0;
          for (var b = 0; b < bTargets.length; b++) {
            var db = applyDirectGimmickDamage(state, hero, bTargets[b].entity, spec.damage, bTargets[b].isHero, tpl.name);
            if (db > 0) {
              if (bTargets[b].isHero && bTargets[b].entity.isPlayer) hitPlayerBat = true;
              bHits.push({ x: bTargets[b].entity.x, y: bTargets[b].entity.y, dmg: db, label: (bTargets[b].isHero && bTargets[b].entity.isPlayer) ? ('🦇 박쥐 -' + db) : ('-' + db) });
              totalHeal += spec.heal;
            }
          }
          if (totalHeal > 0) {
            var effH = computeEffectiveStats(state, hero);
            hero.hp = Math.min(effH.maxHp, hero.hp + totalHeal);
          }
          if ((vis || hitPlayerBat) && bHits.length > 0) {
            pushFx(state, { kind: 'VAMP_BATS', fromX: hero.x, fromY: hero.y, targets: bHits, heal: totalHeal, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'VOID_CHAIN') {
          var vTargets = collectNearbyHostiles(state, hero, spec.range, spec.targets, { excludePlayerPassive: !(primaryIsHero && primaryTarget && primaryTarget.isPlayer) });
          var vHits = [];
          var hitPlayerVoid = false;
          for (var v = 0; v < vTargets.length; v++) {
            var dv = applyDirectGimmickDamage(state, hero, vTargets[v].entity, spec.damage, vTargets[v].isHero, tpl.name);
            if (dv > 0) {
              if (vTargets[v].isHero && vTargets[v].entity.isPlayer) hitPlayerVoid = true;
              vHits.push({ x: vTargets[v].entity.x, y: vTargets[v].entity.y, dmg: dv, label: (vTargets[v].isHero && vTargets[v].entity.isPlayer) ? ('⚡ 공허 -' + dv) : ('-' + dv) });
            }
          }
          if ((vis || hitPlayerVoid) && vHits.length > 0) {
            pushFx(state, { kind: 'VOID_CHAIN', fromX: hero.x, fromY: hero.y, targets: vHits, color: tpl.auraColor });
          }
        }
      } else if (phase === 'ON_ACTION') {
        if (tpl.gimmick === 'SHADOW_BLADES') {
          var sTargets = collectNearbyHostiles(state, hero, spec.radius, 4, { excludePlayerPassive: true });
          var sHits = [];
          var hitPlayerSh = false;
          for (var s = 0; s < sTargets.length; s++) {
            var ds = applyDirectGimmickDamage(state, hero, sTargets[s].entity, spec.damage, sTargets[s].isHero, tpl.name);
            if (ds > 0) {
              if (sTargets[s].isHero && sTargets[s].entity.isPlayer) hitPlayerSh = true;
              sHits.push({ x: sTargets[s].entity.x, y: sTargets[s].entity.y, dmg: ds, label: (sTargets[s].isHero && sTargets[s].entity.isPlayer) ? ('⚔ 분신 -' + ds) : ('-' + ds) });
            }
          }
          if ((vis || hitPlayerSh) && sHits.length > 0) {
            pushFx(state, { kind: 'SHADOW_BLADES', x: hero.x, y: hero.y, radius: spec.radius, targets: sHits, color: tpl.auraColor });
          }
        }
      } else if (phase === 'TURN_END') {
        if (tpl.gimmick === 'LIGHTNING' && state.turn % spec.interval === 0) {
          var lTargets = collectNearbyHostiles(state, hero, spec.range, spec.targets, { excludePlayerPassive: true });
          var lHits = [];
          var hitPlayerLt = false;
          for (var l = 0; l < lTargets.length; l++) {
            var dl = applyDirectGimmickDamage(state, hero, lTargets[l].entity, spec.damage, lTargets[l].isHero, tpl.name);
            if (dl > 0) {
              if (lTargets[l].isHero && lTargets[l].entity.isPlayer) hitPlayerLt = true;
              lHits.push({ x: lTargets[l].entity.x, y: lTargets[l].entity.y, dmg: dl, label: (lTargets[l].isHero && lTargets[l].entity.isPlayer) ? ('⚡ 낙뢰 -' + dl) : ('-' + dl) });
            }
          }
          if ((vis || hitPlayerLt) && lHits.length > 0) {
            pushFx(state, { kind: 'LIGHTNING', fromX: hero.x, fromY: hero.y, targets: lHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'ORBIT_BLADES') {
          var oTargets = collectNearbyHostiles(state, hero, spec.radius, 6, { excludePlayerPassive: true });
          var oHits = [];
          var hitPlayerOb = false;
          for (var o = 0; o < oTargets.length; o++) {
            var dob = applyDirectGimmickDamage(state, hero, oTargets[o].entity, spec.damage, oTargets[o].isHero, tpl.name);
            if (dob > 0) {
              if (oTargets[o].isHero && oTargets[o].entity.isPlayer) hitPlayerOb = true;
              oHits.push({ x: oTargets[o].entity.x, y: oTargets[o].entity.y, dmg: dob, label: (oTargets[o].isHero && oTargets[o].entity.isPlayer) ? ('⚔ 성검 -' + dob) : ('-' + dob) });
            }
          }
          if ((vis || hitPlayerOb) && oHits.length > 0) {
            pushFx(state, { kind: 'ORBIT_BLADES', x: hero.x, y: hero.y, radius: spec.radius, targets: oHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'FROST_NOVA' && state.turn % spec.interval === 0) {
          var fTargets = collectNearbyHostiles(state, hero, spec.radius, 6, { excludePlayerPassive: true });
          var fHits = [];
          var hitPlayerFr = false;
          for (var f = 0; f < fTargets.length; f++) {
            var ent = fTargets[f].entity;
            ent.weakenedTurns = Math.max(safeInt(ent.weakenedTurns, 0), 2);
            ent.weakenedAmt = spec.weaken;
            var df = applyDirectGimmickDamage(state, hero, ent, spec.damage, fTargets[f].isHero, tpl.name);
            if (df > 0) {
              if (fTargets[f].isHero && ent.isPlayer) hitPlayerFr = true;
              fHits.push({ x: ent.x, y: ent.y, dmg: df, label: (fTargets[f].isHero && ent.isPlayer) ? ('❄ 서리 -' + df) : ('-' + df) });
            }
          }
          if ((vis || hitPlayerFr) && fHits.length > 0) {
            pushFx(state, { kind: 'FROST_NOVA', x: hero.x, y: hero.y, radius: spec.radius, targets: fHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'HOLY_GRAIL' && state.turn % spec.interval === 0) {
          var gTargets = collectNearbyHostiles(state, hero, spec.radius, 6, { excludePlayerPassive: true });
          var gHits = [];
          var hitPlayerGr = false;
          for (var g = 0; g < gTargets.length; g++) {
            var dg = applyDirectGimmickDamage(state, hero, gTargets[g].entity, spec.damage, gTargets[g].isHero, tpl.name);
            if (dg > 0) {
              if (gTargets[g].isHero && gTargets[g].entity.isPlayer) hitPlayerGr = true;
              gHits.push({ x: gTargets[g].entity.x, y: gTargets[g].entity.y, dmg: dg, label: (gTargets[g].isHero && gTargets[g].entity.isPlayer) ? ('✨ 성광 -' + dg) : ('-' + dg) });
            }
          }
          var effG = computeEffectiveStats(state, hero);
          hero.hp = Math.min(effG.maxHp, hero.hp + spec.heal);
          hero.armor = Math.min(effG.maxArmor, hero.armor + spec.armorGain);
          if (vis || hitPlayerGr) {
            pushFx(state, { kind: 'HOLY_GRAIL', x: hero.x, y: hero.y, radius: spec.radius, targets: gHits, heal: spec.heal, color: tpl.auraColor });
          }
        }
      }
    }
  }

  // ============================================================================
  // 5. 1:1 HEARTHSTONE-STYLE COMBAT, LEVEL-UP, THRALL RESURRECTION & NOSFERATU
  // ============================================================================

  function grantXp(state, hero, rawXp) {
    if (!hero || !hero.alive || rawXp <= 0) return;
    var diff = CT.DIFFICULTY_CONFIGS[state.difficulty] || CT.DIFFICULTY_CONFIGS.NORMAL;
    var gain = hero.isPlayer ? Math.round(rawXp * diff.xpMult) : rawXp;
    hero.xp += gain;
    while (hero.level < 12 && hero.xp >= hero.xpToNext) {
      hero.xp -= hero.xpToNext;
      hero.level += 1;
      hero.xpToNext = Math.round(hero.xpToNext * 1.28 + 15);
      hero.atk += 2;
      hero.maxHp += 5;
      hero.hp = Math.min(hero.maxHp, hero.hp + 7);
      if (hero.level % 2 === 0) hero.maxArmor = Math.min(20, hero.maxArmor + 1);
      hero.armor = hero.maxArmor;
      if (hero.isPlayer) {
        pushBroadcast(state, 'LEVEL', '⭐ ' + hero.fullName + ' Lv.' + hero.level + ' 달성! (공+2 · 최대HP+5)');
      }
    }
  }

  function advanceHouseKillQuests(state, hero) {
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c.isRuined || !c.quest) continue;
      if (c.quest.type === 'SLAY_MONSTERS') {
        var cur = safeInt(c.quest.progressByHero[hero.id], 0) + 1;
        c.quest.progressByHero[hero.id] = cur;
        if (cur >= c.quest.targetCount) {
          c.quest.progressByHero[hero.id] = 0;
          c.favorByHero[hero.id] = safeInt(c.favorByHero[hero.id], 0) + 45;
          hero.questsCompleted += 1;
          hero.gold += 35;
          checkHouseSuzerain(state, c, hero);
        }
      }
    }
  }

  function checkHouseSuzerain(state, city, hero) {
    var fav = safeInt(city.favorByHero[hero.id], 0);
    if (fav < 50) return;
    var curSuz = city.suzerainId ? safeInt(city.favorByHero[city.suzerainId], 0) : 0;
    if (city.suzerainId !== hero.id && fav > curSuz) {
      city.suzerainId = hero.id;
      pushBroadcast(state, 'DIPLOMACY', '🏰 [혈족 종주] ' + hero.fullName + '이(가) 『' + city.name + '』과 혈맹을 맺었습니다! (' + city.suzerainSummary + ')');
    }
  }

  function findFreeNearbyTile(state, cx, cy) {
    for (var rad = 0; rad <= 4; rad++) {
      for (var dy = -rad; dy <= rad; dy++) {
        for (var dx = -rad; dx <= rad; dx++) {
          if (Math.max(Math.abs(dx), Math.abs(dy)) !== rad) continue;
          var nx = cx + dx;
          var ny = cy + dy;
          if (!isPassable(state.grid, nx, ny)) continue;
          if (getHeroAt(state, nx, ny, null) || getMonsterAt(state, nx, ny)) continue;
          return { x: nx, y: ny };
        }
      }
    }
    return null;
  }

  function spawnBloodThrallFromHero(state, fallenHero) {
    if (!fallenHero || fallenHero.isPlayer) return;
    var chance = (state.bloodMoon && state.bloodMoon.active)
      ? CT.BLOOD_MOON_CONFIG.bloodMoonThrallChance
      : CT.BLOOD_MOON_CONFIG.normalThrallChance;
    if (rngNext(state) > chance) return;

    var spawnPos = findFreeNearbyTile(state, fallenHero.x, fallenHero.y);
    if (!spawnPos) return;

    var thrallHp = Math.max(24, Math.round(fallenHero.maxHp * 0.8));
    var thrallAtk = Math.max(9, Math.round(fallenHero.atk * 0.85));
    var thrallArm = Math.max(2, Math.round(fallenHero.maxArmor * 0.7));
    state.thrallsSpawned = safeInt(state.thrallsSpawned, 0) + 1;
    var thrall = {
      id: 'thrall_' + fallenHero.id + '_' + state.turn,
      templateId: 'blood_thrall',
      originHeroId: fallenHero.id,
      name: '혈월 권속 · ' + fallenHero.name,
      category: 'THRALL',
      isVampire: true,
      isBoss: false,
      x: spawnPos.x,
      y: spawnPos.y,
      atk: thrallAtk,
      hp: thrallHp,
      maxHp: thrallHp,
      armor: thrallArm,
      maxArmor: thrallArm,
      xpReward: 42,
      goldReward: 55,
      castleFrame: 3,
      keywords: ['LIFESTEAL'],
      weakenedTurns: 0,
      alive: true
    };
    state.monsters.push(thrall);
    pushBroadcast(
      state,
      'THRALL',
      '🩸👻 [권속 부활!] 탈락한 ' + fallenHero.fullName + '의 시신이 노스페라투의 저주로 『' + thrall.name + '』이(가) 되어 생존자들을 추격합니다!'
    );
  }

  function handleHeroElimination(state, victim, killer, reason) {
    if (!victim || !victim.alive) return;
    victim.alive = false;
    victim.hp = 0;
    victim.eliminatedTurn = state.turn;
    victim.eliminatedBy = killer ? killer.fullName : (reason || '혈월 안개');

    // Release Noble House suzerainties
    for (var ci = 0; ci < state.cityStates.length; ci++) {
      if (state.cityStates[ci].suzerainId === victim.id) {
        state.cityStates[ci].suzerainId = null;
      }
    }

    if (killer && killer.id !== victim.id) {
      killer.heroKills = safeInt(killer.heroKills, 0) + 1;
      var lootGold = Math.round(safeInt(victim.gold, 0) * 0.65) + 45 + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.killGoldBonus : 0);
      killer.gold += lootGold;
      grantXp(state, killer, 55 + victim.level * 12);

      // Apply on-kill hero power rewards
      if (killer.onKillBuff === 'BLOOD_FURY') {
        killer.hp = Math.min(computeEffectiveStats(state, killer).maxHp, killer.hp + 8);
      } else if (killer.onKillBuff === 'SHADOW_AMBUSH') {
        killer.gold += 45;
        killer.hp = Math.min(computeEffectiveStats(state, killer).maxHp, killer.hp + 6);
      } else if (killer.onKillBuff === 'SOUL_SIPHON') {
        killer.maxHp += 3;
        killer.hp += 3;
      }
      killer.onKillBuff = null;

      // 50% steal / 50% vanish for victim's Cursed Relics!
      if (Array.isArray(victim.cursedRelics) && victim.cursedRelics.length > 0) {
        for (var r = 0; r < victim.cursedRelics.length; r++) {
          var vRel = victim.cursedRelics[r];
          if (rngNext(state) < 0.5) {
            grantCursedRelic(state, killer, vRel.id, '전리품 강탈');
          } else {
            state.vanishedRelics.push({ id: vRel.id, name: vRel.name, turn: state.turn });
            pushBroadcast(state, 'RELIC', '💨 ' + victim.fullName + '의 저주 성물 『' + vRel.name + '』이(가) 주인과 함께 소멸했습니다.');
          }
        }
      }
      victim.cursedRelics = [];
    }

    var aliveNow = getAliveHeroes(state);
    state.aliveCount = aliveNow.length;

    pushBroadcast(
      state,
      'ELIMINATION',
      '💀 [영구 탈락 · 생존 ' + aliveNow.length + '/12] ' + victim.fullName + '이(가) ' + (killer ? killer.fullName : (reason || '혈월 안개')) + '에게 쓰러졌습니다!'
    );

    // Resurrect fallen AI rival as Blood Thrall!
    if (!victim.isPlayer) {
      spawnBloodThrallFromHero(state, victim);
    } else {
      state.status = 'PLAYER_DEAD';
    }

    checkLastHeroStanding(state);
  }

  function handleMonsterSlain(state, killer, mon) {
    if (!mon || mon.alive === false) return;
    mon.alive = false;
    mon.hp = 0;
    if (!killer || !killer.alive) return;

    killer.gold += safeInt(mon.goldReward, 25);
    grantXp(state, killer, safeInt(mon.xpReward, 25));

    if (mon.category === 'NOSFERATU_BOSS') {
      killer.bossKills = safeInt(killer.bossKills, 0) + 1;
      state.nosferatuStatus = 'SLAIN';
      state.nosferatuSlayerId = killer.id;
      state.telegraphs = [];
      // Grant Supreme Buff (NOT instant victory!)
      var sb = CT.NOSFERATU_BOSS_CONFIG.supremeBuff;
      killer.sovereignOfBlood = true;
      killer.atk += sb.atkBonus;
      killer.maxHp += sb.maxHpBonus;
      killer.maxArmor = Math.min(22, killer.maxArmor + sb.maxArmorBonus);
      var eff = computeEffectiveStats(state, killer);
      killer.hp = eff.maxHp;
      killer.armor = eff.maxArmor;
      for (var k = 0; k < sb.keywords.length; k++) addKeyword(killer, sb.keywords[k]);
      grantCursedRelic(state, killer, null, '진조의 유산');
      pushBroadcast(
        state,
        'HIDDEN_BOSS',
        '🩸👑 [진조 노스페라투 토벌!] ' + killer.fullName + '이(가) 알현실의 진조를 쓰러뜨리고 최강 버프 『' + sb.name + '』(공+' + sb.atkBonus + '·HP+' + sb.maxHpBonus + '·성물 강화)을 각성했습니다! 최후의 1인 결전이 격화됩니다!'
      );
      return;
    }

    if (mon.category === 'THRALL') {
      killer.thrallKills = safeInt(killer.thrallKills, 0) + 1;
      advanceHouseKillQuests(state, killer);
      if (rngNext(state) < 0.45) {
        grantCursedRelic(state, killer, null, '권속 정화');
      }
      if (killer.isPlayer) {
        pushBroadcast(state, 'THRALL', '⚔️ ' + killer.fullName + '이(가) 『' + mon.name + '』을 정화했습니다! (+' + mon.goldReward + 'G)');
      }
    } else {
      killer.monsterKills = safeInt(killer.monsterKills, 0) + 1;
      advanceHouseKillQuests(state, killer);
    }

    if (killer.onKillBuff === 'BLOOD_FURY') {
      killer.hp = Math.min(computeEffectiveStats(state, killer).maxHp, killer.hp + 8);
    } else if (killer.onKillBuff === 'SHADOW_AMBUSH') {
      killer.gold += 45;
      killer.hp = Math.min(computeEffectiveStats(state, killer).maxHp, killer.hp + 6);
    } else if (killer.onKillBuff === 'SOUL_SIPHON') {
      killer.maxHp += 3;
      killer.hp += 3;
    }
    killer.onKillBuff = null;
  }

  function resolveSingleStrike(state, atkStats, defEntity, defArmor, defKws, bonusDmg) {
    var dmg = Math.max(1, atkStats.atk + safeInt(bonusDmg, 0));
    var shielded = defKws.indexOf('DIVINE_SHIELD') >= 0 && !defEntity._shieldBrokenThisTurn;
    if (shielded) {
      defEntity._shieldBrokenThisTurn = true;
      return { hpDamage: 0, armorDamage: 0, shieldBroken: true };
    }
    var pierce = atkStats.keywords.indexOf('PIERCE') >= 0;
    var effArmor = pierce ? Math.floor(defArmor * 0.5) : defArmor;
    var armorAbsorbed = Math.min(effArmor, dmg);
    var hpDmg = Math.max(1, dmg - armorAbsorbed);
    defEntity.armor = Math.max(0, safeInt(defEntity.armor, 0) - armorAbsorbed);
    defEntity.hp = Math.max(0, safeInt(defEntity.hp, 0) - hpDmg);
    return { hpDamage: hpDmg, armorDamage: armorAbsorbed, shieldBroken: false };
  }

  function resolveClashHeroVsMonster(state, hero, mon) {
    var hEff = computeEffectiveStats(state, hero);
    var mAtk = safeInt(mon.atk, 6) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.monsterAtkBonus : 0);
    if (mon.weakenedTurns > 0) mAtk = Math.max(2, mAtk - safeInt(mon.weakenedAmt, 2));
    var mKws = Array.isArray(mon.keywords) ? mon.keywords : [];

    var hit1 = resolveSingleStrike(state, hEff, mon, safeInt(mon.armor, 0), mKws, 0);
    if (hEff.keywords.indexOf('LIFESTEAL') >= 0 && hit1.hpDamage > 0) {
      var lsHeal = Math.max(2, Math.floor(hit1.hpDamage * 0.4)) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.lifestealBonus : 0);
      hero.hp = Math.min(hEff.maxHp, hero.hp + lsHeal);
    }

    var hit2 = { hpDamage: 0, armorDamage: 0, shieldBroken: false };
    var firstStrikeKilled = mon.hp <= 0 && hEff.keywords.indexOf('FIRST_STRIKE') >= 0;
    if (!firstStrikeKilled && mon.hp > 0) {
      hit2 = resolveSingleStrike(state, { atk: mAtk, keywords: mKws }, hero, safeInt(hero.armor, 0), hEff.keywords, 0);
      if (mKws.indexOf('LIFESTEAL') >= 0 && hit2.hpDamage > 0) {
        mon.hp = Math.min(mon.maxHp, mon.hp + Math.max(2, Math.floor(hit2.hpDamage * 0.45)));
      }
    }

    // Consume one-shot buffs
    hero.nextAttackBonus = 0;
    hero.nextAttackPierce = false;
    hero.nextAttackFirstStrike = false;

    if (hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y)) {
      setCombatResult(state, {
        turn: state.turn,
        attackerId: hero.id,
        attackerName: hero.fullName,
        attackerX: hero.x,
        attackerY: hero.y,
        defenderId: mon.id,
        defenderName: mon.name,
        defenderX: mon.x,
        defenderY: mon.y,
        attackerStrike: { hpDamage: hit1.hpDamage, armorDamage: hit1.armorDamage, blockedByShield: hit1.shieldBroken },
        defenderStrike: { hpDamage: hit2.hpDamage, armorDamage: hit2.armorDamage, blockedByShield: hit2.shieldBroken },
        attackerHpLost: hit2.hpDamage,
        defenderHpLost: hit1.hpDamage,
        damageToDefender: hit1.hpDamage,
        damageToAttacker: hit2.hpDamage,
        attackerAfter: { hp: hero.hp, armor: hero.armor },
        defenderAfter: { hp: mon.hp, armor: mon.armor },
        defenderDied: mon.hp <= 0,
        attackerDied: hero.hp <= 0,
        defenderSlain: mon.hp <= 0,
        attackerSlain: hero.hp <= 0
      });
    }

    triggerCursedRelics(state, hero, 'ON_ATTACK', mon, false);

    if (mon.hp <= 0) {
      var mx = mon.x, my = mon.y;
      handleMonsterSlain(state, hero, mon);
      if (hero.alive && !getHeroAt(state, mx, my, hero.id) && !getMonsterAt(state, mx, my)) {
        hero.x = mx;
        hero.y = my;
      }
    }
    if (hero.hp <= 0 && hero.alive) {
      handleHeroElimination(state, hero, null, mon.name);
    }
  }

  function resolveMonsterAttackHero(state, mon, hero) {
    if (!mon || mon.alive === false || mon.hp <= 0 || !hero || !hero.alive) return;
    var hEff = computeEffectiveStats(state, hero);
    var mAtk = safeInt(mon.atk, 6) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.monsterAtkBonus : 0);
    if (mon.weakenedTurns > 0) mAtk = Math.max(2, mAtk - safeInt(mon.weakenedAmt, 2));
    var mKws = Array.isArray(mon.keywords) ? mon.keywords : [];

    // Monster strikes hero first
    var hitM = resolveSingleStrike(state, { atk: mAtk, keywords: mKws }, hero, safeInt(hero.armor, 0), hEff.keywords, 0);
    if (mKws.indexOf('LIFESTEAL') >= 0 && hitM.hpDamage > 0) {
      mon.hp = Math.min(mon.maxHp, mon.hp + Math.max(2, Math.floor(hitM.hpDamage * 0.45)));
    }

    // Hero counter-strikes if alive (WITHOUT teleporting onto monster tile!)
    var hitH = { hpDamage: 0, armorDamage: 0, shieldBroken: false };
    if (hero.hp > 0) {
      hitH = resolveSingleStrike(state, hEff, mon, safeInt(mon.armor, 0), mKws, 0);
      if (hEff.keywords.indexOf('LIFESTEAL') >= 0 && hitH.hpDamage > 0) {
        var lsHeal = Math.max(2, Math.floor(hitH.hpDamage * 0.4)) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.lifestealBonus : 0);
        hero.hp = Math.min(hEff.maxHp, hero.hp + lsHeal);
      }
    }

    if (hero.isPlayer || isCellVisibleToPlayer(state, mon.x, mon.y)) {
      setCombatResult(state, {
        turn: state.turn,
        attackerId: mon.id,
        attackerName: mon.name,
        attackerX: mon.x,
        attackerY: mon.y,
        defenderId: hero.id,
        defenderName: hero.fullName,
        defenderX: hero.x,
        defenderY: hero.y,
        attackerStrike: { hpDamage: hitM.hpDamage, armorDamage: hitM.armorDamage, blockedByShield: hitM.shieldBroken },
        defenderStrike: { hpDamage: hitH.hpDamage, armorDamage: hitH.armorDamage, blockedByShield: hitH.shieldBroken },
        attackerHpLost: hitH.hpDamage,
        defenderHpLost: hitM.hpDamage,
        damageToDefender: hitM.hpDamage,
        damageToAttacker: hitH.hpDamage,
        attackerAfter: { hp: mon.hp, armor: mon.armor },
        defenderAfter: { hp: hero.hp, armor: hero.armor },
        defenderDied: hero.hp <= 0,
        attackerDied: mon.hp <= 0,
        defenderSlain: hero.hp <= 0,
        attackerSlain: mon.hp <= 0
      });
    }

    if (mon.hp <= 0) {
      handleMonsterSlain(state, hero, mon);
    }
    if (hero.hp <= 0 && hero.alive) {
      handleHeroElimination(state, hero, null, mon.name);
    }
  }

  function resolveClashHeroVsHero(state, attacker, defender) {
    if (!attacker.alive || !defender.alive) return;
    // Break truce if attacking
    attacker.truceTurnsByHero[defender.id] = 0;
    defender.truceTurnsByHero[attacker.id] = 0;

    var aEff = computeEffectiveStats(state, attacker);
    var dEff = computeEffectiveStats(state, defender);

    // 4-Way Combat Role Affinity bonus
    var affA = (Types && Types.getAffinityAdvantage) ? Types.getAffinityAdvantage(attacker.combatRole, defender.combatRole) : 0;
    var affD = (Types && Types.getAffinityAdvantage) ? Types.getAffinityAdvantage(defender.combatRole, attacker.combatRole) : 0;
    var bonusA = affA > 0 ? 2 : 0;
    var bonusD = affD > 0 ? 2 : 0;

    var hit1 = resolveSingleStrike(state, aEff, defender, safeInt(defender.armor, 0), dEff.keywords, bonusA);
    if (aEff.keywords.indexOf('LIFESTEAL') >= 0 && hit1.hpDamage > 0) {
      var lsA = Math.max(2, Math.floor(hit1.hpDamage * 0.4)) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.lifestealBonus : 0);
      attacker.hp = Math.min(aEff.maxHp, attacker.hp + lsA);
    }

    var hit2 = { hpDamage: 0, armorDamage: 0, shieldBroken: false };
    var firstStrikeKill = defender.hp <= 0 && aEff.keywords.indexOf('FIRST_STRIKE') >= 0;
    if (!firstStrikeKill && defender.hp > 0) {
      hit2 = resolveSingleStrike(state, dEff, attacker, safeInt(attacker.armor, 0), aEff.keywords, bonusD);
      if (dEff.keywords.indexOf('LIFESTEAL') >= 0 && hit2.hpDamage > 0) {
        var lsD = Math.max(2, Math.floor(hit2.hpDamage * 0.4)) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.lifestealBonus : 0);
        defender.hp = Math.min(dEff.maxHp, defender.hp + lsD);
      }
    }

    attacker.nextAttackBonus = 0;
    attacker.nextAttackPierce = false;
    attacker.nextAttackFirstStrike = false;

    if (attacker.isPlayer || defender.isPlayer || isCellVisibleToPlayer(state, attacker.x, attacker.y)) {
      setCombatResult(state, {
        turn: state.turn,
        attackerId: attacker.id,
        attackerName: attacker.fullName,
        attackerX: attacker.x,
        attackerY: attacker.y,
        defenderId: defender.id,
        defenderName: defender.fullName,
        defenderX: defender.x,
        defenderY: defender.y,
        attackerStrike: { hpDamage: hit1.hpDamage, armorDamage: hit1.armorDamage, blockedByShield: hit1.shieldBroken, affinityAdvantage: bonusA > 0 },
        defenderStrike: { hpDamage: hit2.hpDamage, armorDamage: hit2.armorDamage, blockedByShield: hit2.shieldBroken, affinityAdvantage: bonusD > 0 },
        attackerHpLost: hit2.hpDamage,
        defenderHpLost: hit1.hpDamage,
        damageToDefender: hit1.hpDamage,
        damageToAttacker: hit2.hpDamage,
        attackerAfter: { hp: attacker.hp, armor: attacker.armor },
        defenderAfter: { hp: defender.hp, armor: defender.armor },
        defenderDied: defender.hp <= 0,
        attackerDied: attacker.hp <= 0,
        defenderSlain: defender.hp <= 0,
        attackerSlain: attacker.hp <= 0
      });
    }

    triggerCursedRelics(state, attacker, 'ON_ATTACK', defender, true);
    if (defender.alive) {
      triggerCursedRelics(state, defender, 'ON_ATTACK', attacker, true);
    }

    if (defender.hp <= 0 && defender.alive) {
      handleHeroElimination(state, defender, attacker, attacker.fullName);
    }
    if (attacker.hp <= 0 && attacker.alive) {
      handleHeroElimination(state, attacker, defender, defender.fullName);
    }
  }

  // ============================================================================
  // 6. TILE ENTRY, HERO POWERS, NOBLE HOUSES & DIRECT ENCOUNTERS
  // ============================================================================

  function handleTileEntry(state, hero) {
    if (!hero || !hero.alive) return;
    var cell = state.grid[hero.y][hero.x];
    if (!cell) return;

    if (cell.tileId === TT.CURSED_SHRINE && !cell.shrineClaimed) {
      cell.shrineClaimed = true;
      hero.shrinesClaimed += 1;
      hero.gold += 35;
      grantXp(state, hero, 25);
      grantCursedRelic(state, hero, null, '저주 성물 제단');
    } else if (cell.tileId === TT.HOLY_FOUNTAIN && cell.springCooldown <= 0) {
      cell.springCooldown = CT.WORLD_CONFIG.healingFountainCooldown;
      var eff = computeEffectiveStats(state, hero);
      var heal = Math.max(8, Math.round(eff.maxHp * CT.WORLD_CONFIG.healingFountainRatio));
      hero.hp = Math.min(eff.maxHp, hero.hp + heal);
      hero.armor = eff.maxArmor;
      if (hero.isPlayer) {
        pushBroadcast(state, 'WORLD', '⛲ 은빛 성수 분수로 HP +' + heal + ' 및 방어도 풀회복!');
      }
    }
  }

  function executeHeroPower(state, hero, payload) {
    if (!hero || !hero.alive || hero.powerCooldown > 0) return false;
    var p = hero.power;
    var eff = computeEffectiveStats(state, hero);
    hero.powerCooldown = p.cooldown;

    if (p.id === 'SILVER_BOLT' || p.id === 'ARCANE_BOLT' || p.id === 'DREAD_CHARGE' || p.id === 'DARK_SURGE' || p.id === 'HAWKEYE_SHOT') {
      var range = p.range || 3;
      var target = null;
      var targetIsHero = false;

      if (payload && typeof payload.x === 'number' && typeof payload.y === 'number') {
        var mAt = getMonsterAt(state, payload.x, payload.y);
        var hAt = getHeroAt(state, payload.x, payload.y, hero.id);
        if (mAt && chebyshev(hero.x, hero.y, mAt.x, mAt.y) <= range) { target = mAt; targetIsHero = false; }
        else if (hAt && chebyshev(hero.x, hero.y, hAt.x, hAt.y) <= range) { target = hAt; targetIsHero = true; }
      }
      if (!target) {
        var near = collectNearbyHostiles(state, hero, range, 1, { forAiPower: !hero.isPlayer });
        if (near.length > 0) { target = near[0].entity; targetIsHero = near[0].isHero; }
      }

      if (p.id === 'HAWKEYE_SHOT') {
        hero.nextAttackBonus += 3;
        if (hero.isPlayer) {
          for (var ry = -8; ry <= 8; ry++) {
            for (var rx = -8; rx <= 8; rx++) {
              if (inBounds(hero.x + rx, hero.y + ry) && state.grid[hero.y + ry][hero.x + rx].fog === 0) {
                state.grid[hero.y + ry][hero.x + rx].fog = 1;
              }
            }
          }
        }
      }

      if (target) {
        var bonus = 2;
        if (p.id === 'SILVER_BOLT') {
          hero.nextAttackPierce = true;
          if (!targetIsHero && target.isVampire) bonus += 5;
          if (targetIsHero && target.sovereignOfBlood) bonus += 5;
        } else if (p.id === 'DARK_SURGE') {
          bonus = 3;
        } else if (p.id === 'HAWKEYE_SHOT') {
          bonus = 1;
        }
        var dmg = Math.max(4, eff.atk + bonus);
        if (!hero.isPlayer && targetIsHero && target.isPlayer) {
          // Fair PvP ranged Hero Power damage: absorb 50% of player armor & cap burst so AI never silently 2-shots from afar
          var absorbed = Math.floor(safeInt(target.armor, 0) * 0.5);
          dmg = clamp(Math.round(dmg * 0.65) - absorbed, 4, 14);
        }
        applyDirectGimmickDamage(state, hero, target, dmg, targetIsHero, p.name);
        if (p.id === 'DREAD_CHARGE' && target.hp > 0) {
          target.weakenedTurns = 2;
          target.weakenedAmt = 3;
        } else if (p.id === 'DARK_SURGE') {
          hero.hp = Math.min(eff.maxHp, hero.hp + Math.round(dmg * 0.5));
        }
        if (hero.isPlayer || (targetIsHero && target.isPlayer) || isCellVisibleToPlayer(state, hero.x, hero.y)) {
          var pLabel = (targetIsHero && target.isPlayer) ? ('✨ ' + p.name + ' -' + dmg) : ('-' + dmg);
          pushFx(state, { kind: 'VOID_CHAIN', fromX: hero.x, fromY: hero.y, targets: [{ x: target.x, y: target.y, dmg: dmg, label: pLabel }], color: p.id === 'SILVER_BOLT' ? 0xe2e8f0 : 0xc084fc });
        }
      } else {
        // Self-buff fallback if no enemy in range
        hero.nextAttackBonus += 3;
        hero.nextAttackPierce = true;
      }
      return true;
    }

    // Self-buff Hero Powers
    if (p.id === 'DIVINE_AEGIS') {
      hero.hp = Math.min(eff.maxHp, hero.hp + 5);
      hero.armor = eff.maxArmor;
      hero._shieldBrokenThisTurn = false;
      addKeyword(hero, 'DIVINE_SHIELD');
      hero.nextAttackBonus += 3;
      hero.nextAttackPierce = true;
    } else if (p.id === 'BLOOD_FURY') {
      hero.hp = Math.max(1, hero.hp - 2);
      hero.armor = Math.min(eff.maxArmor, hero.armor + 3);
      hero.nextAttackBonus += 5;
      hero.nextAttackPierce = true;
      hero.nextAttackFirstStrike = true;
      hero.onKillBuff = 'BLOOD_FURY';
    } else if (p.id === 'SHADOW_AMBUSH') {
      hero.nextAttackBonus += 5;
      hero.nextAttackPierce = true;
      hero.nextAttackFirstStrike = true;
      hero.onKillBuff = 'SHADOW_AMBUSH';
    } else if (p.id === 'ROYAL_DECREE') {
      hero.hp = Math.min(eff.maxHp, hero.hp + 5);
      hero.armor = eff.maxArmor;
      hero.gold += 25;
      hero.nextAttackBonus += 3;
    } else if (p.id === 'SOUL_SIPHON') {
      hero.nextAttackBonus += 4;
      hero.onKillBuff = 'SOUL_SIPHON';
    } else if (p.id === 'GOLDEN_ELIXIR') {
      hero.hp = Math.min(eff.maxHp, hero.hp + 7);
      hero.armor = Math.min(eff.maxArmor, hero.armor + 3);
      if (hero.gold >= 35) {
        hero.gold -= 35;
        hero.atk += 1;
      }
    } else if (p.id === 'HOLY_BLESSING') {
      hero.hp = Math.min(eff.maxHp, hero.hp + 9);
      hero._shieldBrokenThisTurn = false;
      addKeyword(hero, 'DIVINE_SHIELD');
      hero.nextAttackBonus += 4;
      hero.nextAttackPierce = true;
    }
    return true;
  }

  function handleCityAction(state, hero, payload) {
    var city = getCityById(state, payload && payload.cityId);
    if (!city || !hero || !hero.alive) return false;
    var sub = payload.subAction;

    if (city.isRuined) return false;

    if (sub === 'TRIBUTE' || sub === 'DONATE' || sub === 'DONATE_GOLD') {
      if (hero.gold < 40) return false;
      hero.gold -= 40;
      city.favorByHero[hero.id] = safeInt(city.favorByHero[hero.id], 0) + 35;
      checkHouseSuzerain(state, city, hero);
      return true;
    }
    if (sub === 'HEAL' || sub === 'REST') {
      var cost = city.suzerainId === hero.id ? 0 : 25;
      if (hero.gold < cost) return false;
      hero.gold -= cost;
      var eff = computeEffectiveStats(state, hero);
      hero.hp = eff.maxHp;
      hero.armor = eff.maxArmor;
      return true;
    }
    if (sub === 'BUY_POTION') {
      if (hero.gold < 30 || hero.potions >= hero.maxPotions) return false;
      hero.gold -= 30;
      hero.potions += 1;
      return true;
    }
    if (sub === 'BUY_RELIC' || sub === 'BUY_GEAR' || sub === 'QUEST' || sub === 'COMPLETE_QUEST') {
      if (hero.gold < 75) return false;
      hero.gold -= 75;
      city.favorByHero[hero.id] = safeInt(city.favorByHero[hero.id], 0) + 25;
      grantCursedRelic(state, hero, null, city.shortName + ' 혈족 금고');
      checkHouseSuzerain(state, city, hero);
      return true;
    }
    if (sub === 'PLUNDER' || sub === 'PLUNDER_CITY') {
      // Fight House Guard!
      var g = city.guard;
      var guardClone = {
        id: 'guard_' + city.id,
        name: g.name,
        atk: g.atk,
        hp: g.hp,
        maxHp: g.maxHp,
        armor: g.armor,
        maxArmor: g.maxArmor,
        keywords: ['PIERCE'],
        x: city.x,
        y: city.y,
        category: 'GUARD',
        xpReward: 50,
        goldReward: 0,
        alive: true
      };
      resolveClashHeroVsMonster(state, hero, guardClone);
      if (hero.alive && guardClone.hp <= 0) {
        city.isRuined = true;
        city.ruinedTurnsLeft = 25;
        city.suzerainId = null;
        state.grid[city.y][city.x].tileId = TT.RUINED_HOUSE;
        hero.gold += 110;
        hero.plunders += 1;
        hero.notoriety += 2;
        grantCursedRelic(state, hero, null, city.shortName + ' 약탈 전리품');
        pushBroadcast(state, 'PLUNDER', '🔥 [혈족 성관 약탈!] ' + hero.fullName + '이(가) 『' + city.name + '』을 불태우고 110G와 저주 성물을 약탈했습니다!');
      } else {
        g.hp = Math.max(1, guardClone.hp);
      }
      return true;
    }
    return false;
  }

  function handleResolveEncounter(state, payload) {
    var enc = state.activeEncounter;
    if (!enc) return false;
    var player = getPlayer(state);
    var rival = getHeroById(state, enc.rivalId);
    var choice = payload && payload.choice;
    state.activeEncounter = null;

    if (!player || !player.alive || !rival || !rival.alive) return true;

    if (choice === 'POWER_DUEL') {
      if (player.powerCooldown <= 0) {
        executeHeroPower(state, player, { x: rival.x, y: rival.y });
      }
      if (player.alive && rival.alive) {
        resolveClashHeroVsHero(state, player, rival);
      }
    } else if (choice === 'DUEL') {
      resolveClashHeroVsHero(state, player, rival);
    } else if (choice === 'TRUCE') {
      player.truceTurnsByHero[rival.id] = 12;
      rival.truceTurnsByHero[player.id] = 12;
      player.truces[rival.id] = 12;
      rival.truces[player.id] = 12;
      pushBroadcast(state, 'DIPLOMACY', '🤝 ' + player.fullName + '과(와) ' + rival.fullName + '이(가) 12턴간 성채 임시 혈맹을 맺었습니다.');
    } else if (choice === 'TRADE') {
      if (player.gold >= 30 && player.potions < player.maxPotions) {
        player.gold -= 30;
        rival.gold += 30;
        player.potions += 1;
      } else {
        var effT = computeEffectiveStats(state, player);
        player.hp = Math.min(effT.maxHp, player.hp + 6);
      }
      player.truceTurnsByHero[rival.id] = 5;
      rival.truceTurnsByHero[player.id] = 5;
      player.truces[rival.id] = 5;
      rival.truces[player.id] = 5;
    } else if (choice === 'SHARE_MAPS' || choice === 'SHARE_MAP') {
      // Reveal rival surroundings & nearby shrines
      for (var dy = -5; dy <= 5; dy++) {
        for (var dx = -5; dx <= 5; dx++) {
          if (inBounds(rival.x + dx, rival.y + dy) && state.grid[rival.y + dy][rival.x + dx].fog === 0) {
            state.grid[rival.y + dy][rival.x + dx].fog = 1;
          }
        }
      }
      player.truceTurnsByHero[rival.id] = 4;
      rival.truceTurnsByHero[player.id] = 4;
      player.truces[rival.id] = 4;
      rival.truces[player.id] = 4;
    } else {
      // PASS: brief grace
      player.truceTurnsByHero[rival.id] = 2;
      rival.truceTurnsByHero[player.id] = 2;
      player.truces[rival.id] = 2;
      rival.truces[player.id] = 2;
    }
    return true;
  }

  // ============================================================================
  // 7. WORLD SIMULATION: AI RIVALS, THRALLS, BLOOD MIST, BLOOD MOON, NOSFERATU
  // ============================================================================

  function stepToward(state, entity, tx, ty, canAttackHero, isMonster) {
    var best = null;
    var bestScore = 99999;
    for (var i = 0; i < 4; i++) {
      var nx = entity.x + DIRS4[i].dx;
      var ny = entity.y + DIRS4[i].dy;
      if (!isPassable(state.grid, nx, ny)) continue;
      if (isMonster && getMonsterAt(state, nx, ny)) continue;
      var dist = manhattan(nx, ny, tx, ty);
      var mistPenalty = chebyshev(nx, ny, CX, CY) > state.bloodMist.safeRadius ? 12 : 0;
      var sc = dist + mistPenalty;
      if (sc < bestScore) {
        bestScore = sc;
        best = { x: nx, y: ny };
      }
    }
    return best;
  }

  function runAiHeroTurn(state, hero) {
    if (!hero.alive || hero.isPlayer) return;
    var eff = computeEffectiveStats(state, hero);

    // 1. Heal with potion if low HP
    if (hero.hp <= eff.maxHp * 0.42 && hero.potions > 0) {
      hero.potions -= 1;
      hero.hp = Math.min(eff.maxHp, hero.hp + 15);
      return;
    }

    // 2. Escape Blood Mist if outside safe zone (or warned!)
    var targetSafeR = state.bloodMist.warningActive ? state.bloodMist.nextSafeRadius : state.bloodMist.safeRadius;
    var curDist = chebyshev(hero.x, hero.y, CX, CY);
    if (curDist > targetSafeR) {
      var stepIn = stepToward(state, hero, CX, CY, false, false);
      if (stepIn) {
        var mBlock = getMonsterAt(state, stepIn.x, stepIn.y);
        var hBlock = getHeroAt(state, stepIn.x, stepIn.y, hero.id);
        if (mBlock) resolveClashHeroVsMonster(state, hero, mBlock);
        else if (hBlock) {
          if (hBlock.isPlayer && state.turn < 25) return;
          if (hBlock.isPlayer && !state.activeEncounter && state.turn < 90 && hero.aiPersonality !== 'RAIDER') {
            state.activeEncounter = { rivalId: hero.id, rivalName: hero.fullName, turn: state.turn };
            return;
          }
          resolveClashHeroVsHero(state, hero, hBlock);
        }
        else { hero.x = stepIn.x; hero.y = stepIn.y; handleTileEntry(state, hero); }
        triggerCursedRelics(state, hero, 'ON_ACTION', null, false);
        return;
      }
    }

    // 3. Use Hero Power if ready and enemy within 3 tiles
    var hostilesNear = collectNearbyHostiles(state, hero, 3, 1, { forAiPower: true });
    if (hero.powerCooldown <= 0 && (hostilesNear.length > 0 || hero.hp < eff.maxHp * 0.65)) {
      var tgt = hostilesNear.length > 0 ? hostilesNear[0].entity : null;
      executeHeroPower(state, hero, tgt ? { x: tgt.x, y: tgt.y } : null);
      return;
    }

    // 4. Direct adjacent clash (prioritize rival heroes in late game / blood mist / raider)
    for (var d4 = 0; d4 < 4; d4++) {
      var ax = hero.x + DIRS4[d4].dx;
      var ay = hero.y + DIRS4[d4].dy;
      var adjHero = getHeroAt(state, ax, ay, hero.id);
      if (adjHero && safeInt(hero.truceTurnsByHero[adjHero.id], 0) <= 0) {
        if (adjHero.isPlayer) {
          if (state.turn < 20) continue; // Early growth protection: no unprovoked AI ambush on player!
          if (!state.activeEncounter && state.turn < 95 && hero.aiPersonality !== 'RAIDER') {
            state.activeEncounter = {
              rivalId: hero.id,
              rivalName: hero.fullName,
              turn: state.turn
            };
            return;
          }
        } else if (state.turn < 18 && hero.aiPersonality !== 'RAIDER') {
          continue;
        }
        resolveClashHeroVsHero(state, hero, adjHero);
        triggerCursedRelics(state, hero, 'ON_ACTION', null, false);
        return;
      }
      var adjMon = getMonsterAt(state, ax, ay);
      if (adjMon && (adjMon.category !== 'NOSFERATU_BOSS' || hero.level >= 4 || hero.hp > eff.maxHp * 0.65)) {
        resolveClashHeroVsMonster(state, hero, adjMon);
        triggerCursedRelics(state, hero, 'ON_ACTION', null, false);
        return;
      }
    }

    // 5. Noble House interaction if standing on one
    var curCell = state.grid[hero.y][hero.x];
    if (curCell && curCell.cityId) {
      var city = getCityById(state, curCell.cityId);
      if (city && !city.isRuined) {
        if (hero.aiPersonality === 'RAIDER' && hero.hp > eff.maxHp * 0.7 && hero.level >= 3) {
          handleCityAction(state, hero, { cityId: city.id, subAction: 'PLUNDER' });
          return;
        }
        if (hero.gold >= 75 && hero.cursedRelics.length < CT.WORLD_CONFIG.maxCursedRelics) {
          handleCityAction(state, hero, { cityId: city.id, subAction: 'BUY_RELIC' });
          return;
        }
        if (hero.gold >= 40 && city.suzerainId !== hero.id) {
          handleCityAction(state, hero, { cityId: city.id, subAction: 'TRIBUTE' });
          return;
        }
      }
    }

    // 6. Pick strategic goal: Shrine -> Low-HP Rival / Any Rival (late game) -> Fountain (if hurt) -> Monster -> Center
    var goal = null;
    var bestG = 999;

    // Hurt -> seek fountain
    if (hero.hp < eff.maxHp * 0.55) {
      for (var fy = 1; fy < H - 1; fy++) {
        for (var fx = 1; fx < W - 1; fx++) {
          if (state.grid[fy][fx].tileId === TT.HOLY_FOUNTAIN && state.grid[fy][fx].springCooldown <= 0 && chebyshev(fx, fy, CX, CY) <= state.bloodMist.safeRadius) {
            var df = manhattan(hero.x, hero.y, fx, fy);
            if (df < bestG) { bestG = df; goal = { x: fx, y: fy }; }
          }
        }
      }
    }

    // Seek unclaimed Cursed Shrine in local wing
    if (!goal && hero.cursedRelics.length < CT.WORLD_CONFIG.maxCursedRelics) {
      for (var sy = 1; sy < H - 1; sy++) {
        for (var sx = 1; sx < W - 1; sx++) {
          if (state.grid[sy][sx].tileId === TT.CURSED_SHRINE && !state.grid[sy][sx].shrineClaimed && chebyshev(sx, sy, CX, CY) <= state.bloodMist.safeRadius) {
            var ds = manhattan(hero.x, hero.y, sx, sy);
            if (ds < bestG && ds <= 14) { bestG = ds; goal = { x: sx, y: sy }; }
          }
        }
      }
    }

    // Hunt nearby rivals once Poison Cloud starts pushing heroes inward (T55+)
    if (!goal && state.turn >= 55) {
      var huntRange = state.turn >= 115 ? W : (hero.aiPersonality === 'RAIDER' || hero.aiPersonality === 'SLAYER' ? 14 : 8);
      for (var oh = 0; oh < state.heroes.length; oh++) {
        var o = state.heroes[oh];
        if (!o.alive || o.id === hero.id) continue;
        if (safeInt(hero.truceTurnsByHero[o.id], 0) > 0) continue;
        var dh = manhattan(hero.x, hero.y, o.x, o.y);
        if (dh <= huntRange && dh < bestG) {
          bestG = dh;
          goal = { x: o.x, y: o.y };
        }
      }
    }

    // Seek nearby monster in local wing to level up
    if (!goal) {
      for (var mi = 0; mi < state.monsters.length; mi++) {
        var m = state.monsters[mi];
        if (m.alive === false || m.hp <= 0) continue;
        if (m.category === 'NOSFERATU_BOSS' && hero.level < 4) continue;
        var dm = manhattan(hero.x, hero.y, m.x, m.y);
        if (dm <= 11 && dm < bestG) {
          bestG = dm;
          goal = { x: m.x, y: m.y };
        }
      }
    }

    // Early game (<T55): patrol own wing instead of funneling all 11 AI into center!
    if (!goal) {
      if (state.turn < 55) {
        var hx = safeInt(hero.homeX, hero.x);
        var hy = safeInt(hero.homeY, hero.y);
        var patrolAngle = ((state.turn * 0.35) + (hero.id.charCodeAt(0) * 0.7)) % (Math.PI * 2);
        var pxT = clamp(Math.round(hx + Math.cos(patrolAngle) * 7), 2, W - 3);
        var pyT = clamp(Math.round(hy + Math.sin(patrolAngle) * 7), 2, H - 3);
        goal = { x: pxT, y: pyT };
      } else {
        goal = { x: CX, y: CY };
      }
    }
    var nxt = stepToward(state, hero, goal.x, goal.y, true, false);
    if (nxt) {
      var mN = getMonsterAt(state, nxt.x, nxt.y);
      var hN = getHeroAt(state, nxt.x, nxt.y, hero.id);
      if (mN) resolveClashHeroVsMonster(state, hero, mN);
      else if (hN) {
        if (hN.isPlayer && state.turn < 20) return;
        if (hN.isPlayer && !state.activeEncounter && state.turn < 95 && hero.aiPersonality !== 'RAIDER') {
          state.activeEncounter = { rivalId: hero.id, rivalName: hero.fullName, turn: state.turn };
          return;
        }
        resolveClashHeroVsHero(state, hero, hN);
      }
      else { hero.x = nxt.x; hero.y = nxt.y; handleTileEntry(state, hero); }
      triggerCursedRelics(state, hero, 'ON_ACTION', null, false);
    }
  }

  function runMonstersAndBossTurn(state) {
    // 1. Resolve Nosferatu telegraphs first
    if (Array.isArray(state.telegraphs) && state.telegraphs.length > 0) {
      for (var ti = 0; ti < state.telegraphs.length; ti++) {
        var tgObj = state.telegraphs[ti];
        var tgList = Array.isArray(tgObj.tiles) ? tgObj.tiles : [tgObj];
        var tdmg = tgObj.damage || 13;
        for (var tl = 0; tl < tgList.length; tl++) {
          var tg = tgList[tl];
          for (var hi = 0; hi < state.heroes.length; hi++) {
            var h = state.heroes[hi];
            if (h.alive && h.x === tg.x && h.y === tg.y) {
              h.hp = Math.max(0, h.hp - tdmg);
              if (h.isPlayer) {
                pushFx(state, { kind: 'INFERNO', x: h.x, y: h.y, radius: 1, targets: [{ x: h.x, y: h.y, dmg: tdmg, label: '🔥 장판 -' + tdmg }], color: 0xe11d48 });
              }
              if (h.hp <= 0) handleHeroElimination(state, h, null, '노스페라투 혈월 폭풍');
            }
          }
        }
      }
      state.telegraphs = [];
    }

    // 2. Active Monsters, Thralls, and Nosferatu Boss AI
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m.alive === false || m.hp <= 0) continue;
      if (m.weakenedTurns > 0) m.weakenedTurns -= 1;
      m._shieldBrokenThisTurn = false;
      m.armor = m.maxArmor;

      // Find nearest alive hero (restrained chase radius for wild monsters, relentless for Thralls/Boss)
      var chaseR = m.category === 'THRALL' ? 6 : (m.category === 'NOSFERATU_BOSS' ? 5 : 2);
      var bestH = null;
      var bestD = 999;
      for (var j = 0; j < state.heroes.length; j++) {
        var h2 = state.heroes[j];
        if (!h2.alive) continue;
        var d = chebyshev(m.x, m.y, h2.x, h2.y);
        if (d <= chaseR && d < bestD) { bestD = d; bestH = h2; }
      }
      if (!bestH) continue;

      // Nosferatu casts telegraphed blood nova every 2 turns when hero nearby
      if (m.category === 'NOSFERATU_BOSS' && state.turn % 2 === 0 && bestD <= 4) {
        var tTiles = [];
        for (var dy = -1; dy <= 1; dy++) {
          for (var dx = -1; dx <= 1; dx++) {
            var tx = bestH.x + dx;
            var ty = bestH.y + dy;
            if (inBounds(tx, ty) && isPassable(state.grid, tx, ty)) {
              tTiles.push({ x: tx, y: ty });
            }
          }
        }
        state.telegraphs = [{ kind: 'BLOOD_NOVA', damage: 13, sourceName: m.name, tiles: tTiles }];
        continue;
      }

      if (manhattan(m.x, m.y, bestH.x, bestH.y) === 1) {
        // Monster attacks hero (hero counter-attacks in place, no teleport!)
        resolveMonsterAttackHero(state, m, bestH);
      } else {
        var mv = stepToward(state, m, bestH.x, bestH.y, false, true);
        if (mv && !getHeroAt(state, mv.x, mv.y, null) && !getMonsterAt(state, mv.x, mv.y)) {
          m.x = mv.x;
          m.y = mv.y;
        }
      }
    }
  }

  function advanceWorldTurn(state) {
    if (state.status !== 'PLAYING' && state.status !== 'PLAYER_DEAD') return;

    // 1. Run all AI rivals (11 rivals)
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (!h.alive || h.isPlayer) continue;
      runAiHeroTurn(state, h);
      if (state.status === 'VICTORY') return;
    }

    // 2. Monsters, Thralls & Nosferatu turn
    runMonstersAndBossTurn(state);
    if (state.status === 'VICTORY') return;

    // 3. Turn-end Cursed Relic Gimmicks for ALL alive heroes (Player + AI!)
    for (var g = 0; g < state.heroes.length; g++) {
      if (state.heroes[g].alive) {
        triggerCursedRelics(state, state.heroes[g], 'TURN_END', null, false);
      }
    }

    // 4. Advance Turn Counter
    state.turn += 1;

    // 5. Poison Cloud (Battle Royale Shrinking Zone) Update & Gradual Damage (visual discovery — no text slop)
    var curPhaseObj = CT.getBloodMistPhaseForTurn(state.turn);
    var nextPhaseObj = CT.getNextBloodMistPhase(state.turn);
    var warnNow = Boolean(nextPhaseObj && state.turn >= nextPhaseObj.warnTurn && state.turn < nextPhaseObj.startTurn);
    state.bloodMist = {
      phase: curPhaseObj.phase,
      safeRadius: curPhaseObj.safeRadius,
      damagePerTurn: curPhaseObj.damagePerTurn,
      centerX: CX,
      centerY: CY,
      nextPhaseTurn: nextPhaseObj ? nextPhaseObj.startTurn : null,
      nextSafeRadius: nextPhaseObj ? nextPhaseObj.safeRadius : curPhaseObj.safeRadius,
      warningActive: warnNow,
      label: curPhaseObj.label
    };

    // Apply Poison Cloud gradual damage to heroes outside safe radius
    if (curPhaseObj.damagePerTurn > 0) {
      for (var mh = 0; mh < state.heroes.length; mh++) {
        var heroM = state.heroes[mh];
        if (!heroM.alive) continue;
        if (chebyshev(heroM.x, heroM.y, CX, CY) > curPhaseObj.safeRadius) {
          heroM.hp = Math.max(0, heroM.hp - curPhaseObj.damagePerTurn);
          if (heroM.isPlayer) {
            pushFx(state, { kind: 'BLOOD_MIST', x: heroM.x, y: heroM.y, targets: [{ x: heroM.x, y: heroM.y, dmg: curPhaseObj.damagePerTurn, label: '☠️ -' + curPhaseObj.damagePerTurn }], color: 0x84cc16 });
          }
          if (heroM.hp <= 0) {
            handleHeroElimination(state, heroM, null, '독기 침식');
          }
        }
      }
    }

    // 6. Periodic Blood Moon Frenzy Update
    var bmActive = CT.isBloodMoonActive(state.turn);
    var bmNext = Math.ceil((state.turn + 1) / CT.BLOOD_MOON_CONFIG.intervalTurns) * CT.BLOOD_MOON_CONFIG.intervalTurns;
    var bmWarn = !bmActive && (bmNext - state.turn) <= CT.BLOOD_MOON_CONFIG.warnBeforeTurns && (bmNext - state.turn) > 0;
    if (bmActive && !state.bloodMoon.active) {
      pushBroadcast(state, 'BLOOD_MOON', '🩸 붉은 달이 성채 위로 떠올랐습니다.');
    }
    var bmTurnsLeft = bmActive ? (CT.BLOOD_MOON_CONFIG.durationTurns - ((state.turn - CT.BLOOD_MOON_CONFIG.intervalTurns) % CT.BLOOD_MOON_CONFIG.intervalTurns)) : 0;
    state.bloodMoon = {
      active: bmActive,
      turnsLeft: bmTurnsLeft,
      nextTurn: bmNext,
      warningActive: bmWarn
    };

    // 7. Central Throne Boss: Progenitor Nosferatu Spawn
    var nCfg = CT.NOSFERATU_BOSS_CONFIG;
    if (state.nosferatuStatus === 'DORMANT' && state.turn >= nCfg.warnTurn && state.turn < nCfg.spawnTurn) {
      state.nosferatuStatus = 'WARNING';
    } else if ((state.nosferatuStatus === 'DORMANT' || state.nosferatuStatus === 'WARNING') && state.turn >= nCfg.spawnTurn) {
      var nSpot = findFreeNearbyTile(state, CX, CY) || { x: CX, y: CY };
      state.nosferatuStatus = 'ACTIVE';
      state.nosferatuPos = { x: nSpot.x, y: nSpot.y };
      var diffN = CT.DIFFICULTY_CONFIGS[state.difficulty] || CT.DIFFICULTY_CONFIGS.NORMAL;
      state.monsters.push({
        id: nCfg.id,
        templateId: 'nosferatu',
        name: nCfg.name,
        category: 'NOSFERATU_BOSS',
        isVampire: true,
        isBoss: true,
        x: nSpot.x,
        y: nSpot.y,
        atk: Math.round(nCfg.atk * diffN.bossStatScale),
        hp: Math.round(nCfg.maxHp * diffN.bossStatScale),
        maxHp: Math.round(nCfg.maxHp * diffN.bossStatScale),
        armor: nCfg.maxArmor,
        maxArmor: nCfg.maxArmor,
        xpReward: nCfg.xpReward,
        goldReward: nCfg.goldReward,
        extFrame: nCfg.extFrame,
        keywords: nCfg.keywords.slice(),
        weakenedTurns: 0,
        alive: true
      });
      pushBroadcast(state, 'HIDDEN_BOSS', '🦇 중앙 알현실에서 『' + nCfg.name + '』이 깨어났습니다.');
    }

    // 7.5 Periodic Wild & Den Monster Respawn inside Safe Zone (keeps 64x64 castle lively)
    if (state.turn % 10 === 0) {
      var keptMons = [];
      var livingWildCount = 0;
      for (var pm = 0; pm < state.monsters.length; pm++) {
        var monP = state.monsters[pm];
        if (monP && monP.alive !== false && monP.hp > 0) {
          keptMons.push(monP);
          if (monP.category === 'WILD' || monP.category === 'DEN') livingWildCount += 1;
        }
      }
      state.monsters = keptMons;

      var safeR = state.bloodMist ? safeInt(state.bloodMist.safeRadius, 32) : 32;
      var areaRatio = Math.max(0.12, (safeR * safeR) / (32 * 32));
      var targetWild = clamp(Math.round(95 * areaRatio), 12, 95);
      var toSpawn = Math.min(10, targetWild - livingWildCount);
      if (toSpawn > 0) {
        var diffR = CT.DIFFICULTY_CONFIGS[state.difficulty] || CT.DIFFICULTY_CONFIGS.NORMAL;
        var minC = Math.max(1, CX - safeR);
        var maxC = Math.min(W - 2, CX + safeR);
        var minR = Math.max(1, CY - safeR);
        var maxR = Math.min(H - 2, CY + safeR);
        var spawned = 0;
        for (var att = 0; att < toSpawn * 18 && spawned < toSpawn; att++) {
          var rx = rngInt(state, minC, maxC);
          var ry = rngInt(state, minR, maxR);
          var rCell = state.grid[ry][rx];
          if (!isPassable(state.grid, rx, ry) || rCell.cityId || rCell.tileId === TT.THRONE_HALL) continue;
          if (getMonsterAt(state, rx, ry) || getHeroAt(state, rx, ry, null)) continue;
          var nearHero = false;
          for (var nh = 0; nh < state.heroes.length; nh++) {
            var hhN = state.heroes[nh];
            if (hhN.alive && chebyshev(rx, ry, hhN.x, hhN.y) < 4) { nearHero = true; break; }
          }
          if (nearHero) continue;
          var tplPoolMax = state.turn >= 45 ? CT.MONSTER_TEMPLATES.length - 1 : 1;
          var rTpl = CT.MONSTER_TEMPLATES[rngInt(state, 0, tplPoolMax)];
          var rHp = Math.max(10, Math.round(rTpl.maxHp * diffR.monsterStatScale));
          var rAtk = Math.max(4, Math.round(rTpl.atk * diffR.monsterStatScale));
          spawned += 1;
          state.monsters.push({
            id: 'cmon_r_' + state.turn + '_' + spawned,
            templateId: rTpl.id,
            name: rTpl.name,
            category: rCell.tileId === TT.VAMPIRE_DEN ? 'DEN' : 'WILD',
            isVampire: Boolean(rTpl.isVampire),
            isBoss: false,
            x: rx,
            y: ry,
            atk: rAtk,
            hp: rHp,
            maxHp: rHp,
            armor: rTpl.maxArmor || 0,
            maxArmor: rTpl.maxArmor || 0,
            xpReward: rTpl.xp,
            goldReward: rTpl.gold,
            castleFrame: rTpl.castleFrame,
            keywords: Array.isArray(rTpl.keywords) ? rTpl.keywords.slice() : [],
            weakenedTurns: 0,
            alive: true
          });
        }
      }
    }

    // 8. Tick cooldowns, armor refill, suzerain passive income/regen, fountain cooldowns, ruined house recovery
    for (var hy = 0; hy < H; hy++) {
      for (var hx = 0; hx < W; hx++) {
        if (state.grid[hy][hx].springCooldown > 0) state.grid[hy][hx].springCooldown -= 1;
      }
    }
    for (var ci = 0; ci < state.cityStates.length; ci++) {
      var c = state.cityStates[ci];
      if (c.isRuined) {
        c.ruinedTurnsLeft -= 1;
        if (c.ruinedTurnsLeft <= 0) {
          c.isRuined = false;
          c.guard.hp = c.guard.maxHp;
          state.grid[c.y][c.x].tileId = c.tileId;
        }
      }
    }
    for (var th = 0; th < state.heroes.length; th++) {
      var hh = state.heroes[th];
      if (!hh.alive) continue;
      var effT = computeEffectiveStats(state, hh);
      hh.armor = effT.maxArmor;
      hh._shieldBrokenThisTurn = false;
      if (hh.powerCooldown > 0) hh.powerCooldown -= 1;
      if (hh.dashCooldown > 0) hh.dashCooldown -= 1;
      if (hh.weakenedTurns > 0) hh.weakenedTurns -= 1;
      // Decrement truces
      var tKeys = Object.keys(hh.truceTurnsByHero || {});
      for (var tk = 0; tk < tKeys.length; tk++) {
        if (hh.truceTurnsByHero[tKeys[tk]] > 0) hh.truceTurnsByHero[tKeys[tk]] -= 1;
        if (hh.truces) hh.truces[tKeys[tk]] = hh.truceTurnsByHero[tKeys[tk]];
      }
      // Suzerain passive gold/regen
      for (var sc = 0; sc < state.cityStates.length; sc++) {
        var scity = state.cityStates[sc];
        if (scity.suzerainId === hh.id && !scity.isRuined && scity.suzerainBonus) {
          if (scity.suzerainBonus.goldPerTurn) hh.gold += scity.suzerainBonus.goldPerTurn;
          if (scity.suzerainBonus.regen) hh.hp = Math.min(effT.maxHp, hh.hp + scity.suzerainBonus.regen);
        }
      }
      updateHeroScore(state, hh);
    }

    // 9. Check Pure Last Hero Standing Victory or Max Turns
    checkLastHeroStanding(state);
    recomputeFog(state);
  }

  function checkLastHeroStanding(state) {
    var alive = getAliveHeroes(state);
    state.aliveCount = alive.length;
    if (alive.length === 1) {
      var champ = alive[0];
      updateHeroScore(state, champ);
      state.winner = {
        heroId: champ.id,
        heroName: champ.fullName,
        isPlayer: champ.isPlayer,
        victoryType: 'LAST_HERO_STANDING',
        turn: state.turn,
        score: champ.score,
        heroKills: champ.heroKills,
        sovereignOfBlood: Boolean(champ.sovereignOfBlood),
        reason: '👑 노스페라투성 12인 배틀로얄에서 최후의 1인으로 살아남아 성채를 제패했습니다!'
      };
      if (state.status === 'PLAYING') state.status = 'VICTORY';
      return true;
    }
    if (alive.length === 0) {
      var sortedAll = state.heroes.slice().sort(function (a, b) {
        return (safeInt(b.eliminatedTurn, 0) - safeInt(a.eliminatedTurn, 0)) || (safeInt(b.score, 0) - safeInt(a.score, 0));
      });
      var lastStanding = sortedAll[0];
      state.winner = {
        heroId: lastStanding.id,
        heroName: lastStanding.fullName,
        isPlayer: lastStanding.isPlayer,
        victoryType: 'LAST_HERO_STANDING',
        turn: state.turn,
        score: lastStanding.score,
        heroKills: lastStanding.heroKills,
        sovereignOfBlood: Boolean(lastStanding.sovereignOfBlood),
        reason: '🩸 혈월 안개 속 최후까지 버틴 영웅으로 기록되었습니다.'
      };
      if (state.status === 'PLAYING') state.status = 'VICTORY';
      return true;
    }
    if (state.turn >= state.maxTurns) {
      alive.sort(function (a, b) { return (b.heroKills - a.heroKills) || (b.score - a.score); });
      var top = alive[0];
      state.winner = {
        heroId: top.id,
        heroName: top.fullName,
        isPlayer: top.isPlayer,
        victoryType: 'SCORE_DECISION',
        turn: state.turn,
        score: top.score,
        heroKills: top.heroKills,
        sovereignOfBlood: Boolean(top.sovereignOfBlood),
        reason: '🌕 260턴 혈월 결전 종료 시 최다 처치·위업 점수로 노스페라투성의 패자가 되었습니다!'
      };
      if (state.status === 'PLAYING') state.status = 'VICTORY';
      return true;
    }
    return false;
  }

  // ============================================================================
  // 8. AUTO-EXPLORE, DASH PURSUIT & POST-MORTEM CHRONICLE
  // ============================================================================

  function findDashTargets(state, hero) {
    if (!hero || !hero.alive || hero.dashCooldown > 0) return [];
    var targets = [];
    var dirs = [
      { dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 },
      { dx: 1, dy: 1 }, { dx: 1, dy: -1 }, { dx: -1, dy: 1 }, { dx: -1, dy: -1 }
    ];
    for (var i = 0; i < dirs.length; i++) {
      for (var step = 2; step <= 3; step++) {
        var tx = hero.x + dirs[i].dx * step;
        var ty = hero.y + dirs[i].dy * step;
        if (!inBounds(tx, ty) || !isPassable(state.grid, tx, ty)) break;
        if (getHeroAt(state, tx, ty, hero.id) || getMonsterAt(state, tx, ty)) continue;
        targets.push({ x: tx, y: ty, dist: step });
      }
    }
    return targets;
  }

  function findAutoExploreStep(state, player) {
    var eff = computeEffectiveStats(state, player);
    if (player.hp <= eff.maxHp * 0.38) return { stop: 'LOW_HP' };

    // Stop if hostile rival or boss spotted nearby
    for (var i = 0; i < state.heroes.length; i++) {
      var other = state.heroes[i];
      if (!other.alive || other.id === player.id) continue;
      if (safeInt(player.truceTurnsByHero[other.id], 0) > 0) continue;
      if (chebyshev(player.x, player.y, other.x, other.y) <= 3 && isCellVisibleToPlayer(state, other.x, other.y)) {
        return { stop: 'RIVAL_SPOTTED' };
      }
    }
    for (var m = 0; m < state.monsters.length; m++) {
      var mon = state.monsters[m];
      if (mon.alive === false || mon.hp <= 0) continue;
      if ((mon.category === 'NOSFERATU_BOSS' || mon.category === 'THRALL') && chebyshev(player.x, player.y, mon.x, mon.y) <= 3) {
        return { stop: 'DANGEROUS_ENEMY_SPOTTED' };
      }
    }

    // BFS to nearest desirable tile inside safe zone
    var safeR = state.bloodMist.warningActive ? state.bloodMist.nextSafeRadius : state.bloodMist.safeRadius;
    var outsideNow = chebyshev(player.x, player.y, CX, CY) > safeR;
    var visited = {};
    var parent = {};
    var q = [{ x: player.x, y: player.y }];
    visited[player.x + ',' + player.y] = true;
    var found = null;

    while (q.length > 0) {
      var cur = q.shift();
      if (!(cur.x === player.x && cur.y === player.y)) {
        var cell = state.grid[cur.y][cur.x];
        var inSafe = chebyshev(cur.x, cur.y, CX, CY) <= safeR;
        if (outsideNow && inSafe) { found = cur; break; }
        if (inSafe) {
          if (cell.tileId === TT.CURSED_SHRINE && !cell.shrineClaimed) { found = cur; break; }
          if (cell.tileId === TT.HOLY_FOUNTAIN && cell.springCooldown <= 0 && player.hp < eff.maxHp * 0.8) { found = cur; break; }
          if (cell.fog === 0) { found = cur; break; }
        }
      }
      for (var d = 0; d < 4; d++) {
        var nx = cur.x + DIRS4[d].dx;
        var ny = cur.y + DIRS4[d].dy;
        var k = nx + ',' + ny;
        if (!inBounds(nx, ny) || visited[k] || !isPassable(state.grid, nx, ny)) continue;
        visited[k] = true;
        parent[k] = cur;
        q.push({ x: nx, y: ny });
      }
    }

    if (!found) {
      // Move toward center safe zone if nothing unexplored
      var stepC = stepToward(state, player, CX, CY, false, false);
      if (stepC) return { dx: stepC.x - player.x, dy: stepC.y - player.y };
      return { stop: 'NO_MORE_TARGETS' };
    }

    var trace = found;
    while (true) {
      var pk = trace.x + ',' + trace.y;
      var pnode = parent[pk];
      if (!pnode || (pnode.x === player.x && pnode.y === player.y)) break;
      trace = pnode;
    }
    return { dx: trace.x - player.x, dy: trace.y - player.y };
  }

  function simulatePostMortem(prevState) {
    var state = cloneState(prevState);
    var startTurn = state.turn;
    var events = [];
    var guard = 0;
    while (!state.winner && state.turn < state.maxTurns && guard < 310) {
      guard += 1;
      var beforeLen = state.broadcasts.length;
      advanceWorldTurn(state);
      for (var i = beforeLen; i < state.broadcasts.length; i++) {
        var b = state.broadcasts[i];
        if (b.category === 'ELIMINATION' || b.category === 'HIDDEN_BOSS' || b.category === 'BLOOD_MIST' || b.category === 'THRALL') {
          events.push({ turn: b.turn, category: b.category, text: b.message });
        }
      }
      if (state.winner) break;
    }
    if (!state.winner) checkLastHeroStanding(state);
    state.status = 'POST_MORTEM_COMPLETE';
    var standings = state.heroes.slice().sort(function (a, b) {
      if (a.alive !== b.alive) return a.alive ? -1 : 1;
      return (safeInt(b.eliminatedTurn, 999) - safeInt(a.eliminatedTurn, 999)) || (safeInt(b.score, 0) - safeInt(a.score, 0));
    });
    state.postMortemChronicle = {
      startTurn: startTurn,
      endTurn: state.turn,
      winner: state.winner,
      events: events.slice(0, 40),
      aftermathEvents: events.slice(0, 40).map(function (ev) { return { turn: ev.turn, category: ev.category, message: ev.text, text: ev.text }; }),
      finalStandings: standings.map(function (h, idx) {
        return {
          rank: idx + 1,
          heroId: h.id,
          id: h.id,
          fullName: h.fullName,
          name: h.fullName,
          isPlayer: h.isPlayer,
          alive: h.alive,
          eliminatedTurn: h.eliminatedTurn,
          eliminatedBy: h.eliminatedBy,
          heroKills: h.heroKills,
          relicCount: Array.isArray(h.cursedRelics) ? h.cursedRelics.length : 0,
          sovereignOfBlood: Boolean(h.sovereignOfBlood),
          score: h.score
        };
      }),
      standings: standings.map(function (h, idx) {
        return {
          rank: idx + 1,
          id: h.id,
          name: h.fullName,
          isPlayer: h.isPlayer,
          alive: h.alive,
          eliminatedTurn: h.eliminatedTurn,
          eliminatedBy: h.eliminatedBy,
          heroKills: h.heroKills,
          sovereignOfBlood: Boolean(h.sovereignOfBlood),
          score: h.score
        };
      })
    };
    return state;
  }

  // ============================================================================
  // 9. MAIN DISPATCH REDUCER
  // ============================================================================

  function dispatch(prevState, action) {
    if (!prevState || !action) return prevState;
    if (action.type === 'SIMULATE_POST_MORTEM') {
      return simulatePostMortem(prevState);
    }

    var state = cloneState(prevState);
    state.lastCombatResult = null;
    state.lastCastleFx = [];
    state.autoExploreStopReason = null;

    if (state.status !== 'PLAYING') return state;
    var player = getPlayer(state);
    if (!player || !player.alive) return state;

    var payload = action.payload || {};
    var consumedTurn = false;

    if (action.type === 'RESOLVE_ENCOUNTER') {
      consumedTurn = handleResolveEncounter(state, { choice: payload.choice || action.choice });
    } else if (state.activeEncounter) {
      return state;
    } else if (action.type === 'MOVE' || action.type === 'MOVE_OR_BUMP') {
      var rawDx = payload.dx !== undefined ? payload.dx : action.dx;
      var rawDy = payload.dy !== undefined ? payload.dy : action.dy;
      var dx = clamp(safeInt(rawDx, 0), -1, 1);
      var dy = clamp(safeInt(rawDy, 0), -1, 1);
      if (dx === 0 && dy === 0 && typeof action.targetX === 'number' && typeof action.targetY === 'number') {
        dx = clamp(action.targetX - player.x, -1, 1);
        dy = clamp(action.targetY - player.y, -1, 1);
      }
      var nx = player.x + dx;
      var ny = player.y + dy;
      if ((dx !== 0 || dy !== 0) && inBounds(nx, ny) && isPassable(state.grid, nx, ny)) {
        var targetHero = getHeroAt(state, nx, ny, player.id);
        var targetMon = getMonsterAt(state, nx, ny);
        if (targetHero) {
          if (safeInt(player.truceTurnsByHero[targetHero.id], 0) <= 0 && !payload.forceDuel && state.turn < 130 && rngNext(state) < 0.4) {
            state.activeEncounter = {
              rivalId: targetHero.id,
              rivalName: targetHero.fullName,
              turn: state.turn
            };
            recomputeFog(state);
            return state;
          }
          resolveClashHeroVsHero(state, player, targetHero);
        } else if (targetMon) {
          resolveClashHeroVsMonster(state, player, targetMon);
        } else {
          player.x = nx;
          player.y = ny;
          handleTileEntry(state, player);
        }
        triggerCursedRelics(state, player, 'ON_ACTION', null, false);
        consumedTurn = true;
      }
    } else if (action.type === 'REST') {
      var effR = computeEffectiveStats(state, player);
      var tileMeta = CT.TILE_META[state.grid[player.y][player.x].tileId];
      var rHeal = (tileMeta ? tileMeta.restHeal : 2) + 2;
      player.hp = Math.min(effR.maxHp, player.hp + rHeal);
      player.armor = effR.maxArmor;
      consumedTurn = true;
    } else if (action.type === 'USE_POTION') {
      if (player.potions > 0) {
        var effP = computeEffectiveStats(state, player);
        player.potions -= 1;
        player.hp = Math.min(effP.maxHp, player.hp + 16);
        consumedTurn = true;
      }
    } else if (action.type === 'USE_HERO_POWER') {
      var pxP = payload.x !== undefined ? payload.x : action.targetX;
      var pyP = payload.y !== undefined ? payload.y : action.targetY;
      consumedTurn = executeHeroPower(state, player, { x: pxP, y: pyP });
    } else if (action.type === 'DASH_PURSUIT') {
      var dtx = payload.x !== undefined ? payload.x : action.targetX;
      var dty = payload.y !== undefined ? payload.y : action.targetY;
      var ddx = payload.dx !== undefined ? payload.dx : action.dx;
      var ddy = payload.dy !== undefined ? payload.dy : action.dy;
      if (player.dashCooldown <= 0 && typeof dtx !== 'number' && (ddx || ddy)) {
        var stepDx = clamp(safeInt(ddx, 0), -1, 1);
        var stepDy = clamp(safeInt(ddy, 0), -1, 1);
        for (var ds = 2; ds >= 1; ds--) {
          var candX = player.x + stepDx * ds;
          var candY = player.y + stepDy * ds;
          if (inBounds(candX, candY) && isPassable(state.grid, candX, candY) && !getHeroAt(state, candX, candY, player.id) && !getMonsterAt(state, candX, candY)) {
            dtx = candX;
            dty = candY;
            break;
          }
        }
      }
      if (player.dashCooldown <= 0 && typeof dtx === 'number' && typeof dty === 'number') {
        var tx = safeInt(dtx, player.x);
        var ty = safeInt(dty, player.y);
        var distD = chebyshev(player.x, player.y, tx, ty);
        if (distD >= 1 && distD <= 3 && inBounds(tx, ty) && isPassable(state.grid, tx, ty) && !getHeroAt(state, tx, ty, player.id) && !getMonsterAt(state, tx, ty)) {
          player.x = tx;
          player.y = ty;
          var onCarpet = state.grid[ty][tx].tileId === TT.CARPET_HALL;
          player.dashCooldown = onCarpet ? 3 : CT.WORLD_CONFIG.dashCooldown;
          handleTileEntry(state, player);
          triggerCursedRelics(state, player, 'ON_ACTION', null, false);
          consumedTurn = true;
        }
      }
    } else if (action.type === 'CITY_ACTION' || action.type === 'INTERACT_CITY') {
      consumedTurn = handleCityAction(state, player, {
        cityId: payload.cityId || action.cityId,
        subAction: payload.subAction || action.subAction
      });
    } else if (action.type === 'AUTO_EXPLORE_STEP') {
      var step = findAutoExploreStep(state, player);
      if (step.stop) {
        state.autoExploreStopReason = step.stop;
        return state;
      }
      return dispatch(state, { type: 'MOVE', payload: { dx: step.dx, dy: step.dy } });
    }

    if (consumedTurn) {
      if (state.status === 'PLAYING') {
        advanceWorldTurn(state);
      }
      // If player died during turn resolution, keep status PLAYER_DEAD so UI triggers Post-Mortem Chronicle
      if (state.status === 'PLAYER_DEAD' && !state.postMortemChronicle) {
        state = simulatePostMortem(state);
      }
    }

    return state;
  }

  return Object.freeze({
    createCastleState: createCastleState,
    dispatch: dispatch,
    simulatePostMortem: simulatePostMortem,
    findDashTargets: findDashTargets,
    computeEffectiveStats: computeEffectiveStats
  });
});
