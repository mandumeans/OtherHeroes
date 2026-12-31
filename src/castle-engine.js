/**
 * Other Heroes — Stage 3: Castle Nosferatu Pure Deterministic Engine (`src/castle-engine.js`)
 * 12-Hero Turn-Based Hack-and-Slash Roguelite Battle Royale
 *
 * Pure Node.js & Browser UMD deterministic reducer (Zero DOM/Browser globals, seeded Mulberry32 PRNG).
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

  var DIRS8 = [
    { dx: 0, dy: -1 }, { dx: 1, dy: -1 }, { dx: 1, dy: 0 }, { dx: 1, dy: 1 },
    { dx: 0, dy: 1 }, { dx: -1, dy: 1 }, { dx: -1, dy: 0 }, { dx: -1, dy: -1 }
  ];

  // ============================================================================
  // 1. PURE DETERMINISTIC UTILITIES & FAST STRUCTURAL CLONING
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

  function cloneMarksMap(m) {
    if (!m) return {};
    var out = {};
    for (var k in m) {
      if (Object.prototype.hasOwnProperty.call(m, k)) {
        out[k] = Object.assign({}, m[k]);
      }
    }
    return out;
  }

  function cloneState(s) {
    var grid = new Array(s.grid.length);
    for (var y = 0; y < s.grid.length; y++) {
      var srcRow = s.grid[y];
      var dstRow = new Array(srcRow.length);
      for (var x = 0; x < srcRow.length; x++) {
        var c = srcRow[x];
        dstRow[x] = {
          x: c.x,
          y: c.y,
          tileId: c.tileId,
          fog: c.fog,
          trace: c.trace,
          shrineClaimed: c.shrineClaimed,
          springCooldown: c.springCooldown,
          cityId: c.cityId
        };
      }
      grid[y] = dstRow;
    }

    var heroes = new Array(s.heroes.length);
    for (var hi = 0; hi < s.heroes.length; hi++) {
      var h = s.heroes[hi];
      var ch = Object.assign({}, h);
      ch.keywords = Array.isArray(h.keywords) ? h.keywords.slice() : [];
      ch.cursedRelics = Array.isArray(h.cursedRelics) ? h.cursedRelics.map(function (r) { return Object.assign({}, r); }) : [];
      ch.spiritRelics = Array.isArray(h.spiritRelics) ? h.spiritRelics.slice() : [];
      ch.equipments = Array.isArray(h.equipments) ? h.equipments.slice() : [];
      ch.truceTurnsByHero = Object.assign({}, h.truceTurnsByHero || {});
      ch.truces = Object.assign({}, h.truces || {});
      ch.marksByOwner = cloneMarksMap(h.marksByOwner);
      ch.recentDamageSources = Array.isArray(h.recentDamageSources) ? h.recentDamageSources.slice() : [];
      ch.power = h.power ? Object.assign({}, h.power) : null;
      ch.heroPower = h.heroPower ? Object.assign({}, h.heroPower) : null;
      heroes[hi] = ch;
    }

    var monsters = new Array(s.monsters.length);
    for (var mi = 0; mi < s.monsters.length; mi++) {
      var m = s.monsters[mi];
      var cm = Object.assign({}, m);
      cm.keywords = Array.isArray(m.keywords) ? m.keywords.slice() : [];
      cm.marksByOwner = cloneMarksMap(m.marksByOwner);
      monsters[mi] = cm;
    }

    var cityStates = new Array(s.cityStates.length);
    for (var ci = 0; ci < s.cityStates.length; ci++) {
      var cs = s.cityStates[ci];
      var ccs = Object.assign({}, cs);
      ccs.favorByHero = Object.assign({}, cs.favorByHero || {});
      ccs.healCooldownByHero = Object.assign({}, cs.healCooldownByHero || {});
      ccs.potionCooldownByHero = Object.assign({}, cs.potionCooldownByHero || {});
      if (cs.quest) {
        ccs.quest = Object.assign({}, cs.quest, {
          progressByHero: Object.assign({}, cs.quest.progressByHero || {})
        });
      }
      if (cs.guard) ccs.guard = Object.assign({}, cs.guard);
      cityStates[ci] = ccs;
    }

    return Object.assign({}, s, {
      grid: grid,
      heroes: heroes,
      monsters: monsters,
      cityStates: cityStates,
      shrineTiles: Array.isArray(s.shrineTiles) ? s.shrineTiles.slice() : [],
      fountainTiles: Array.isArray(s.fountainTiles) ? s.fountainTiles.slice() : [],
      worldRelics: Array.isArray(s.worldRelics) ? s.worldRelics.slice() : [],
      vanishedRelics: Array.isArray(s.vanishedRelics) ? s.vanishedRelics.slice() : [],
      telegraphs: Array.isArray(s.telegraphs) ? s.telegraphs.map(function (t) {
        return Object.assign({}, t, { tiles: Array.isArray(t.tiles) ? t.tiles.slice() : [] });
      }) : [],
      bloodMist: s.bloodMist ? Object.assign({}, s.bloodMist) : null,
      bloodMoon: s.bloodMoon ? Object.assign({}, s.bloodMoon) : null,
      nosferatuPos: s.nosferatuPos ? Object.assign({}, s.nosferatuPos) : null,
      activeEncounter: s.activeEncounter ? Object.assign({}, s.activeEncounter) : null,
      pendingRelicChoices: Array.isArray(s.pendingRelicChoices) ? s.pendingRelicChoices.map(function (c) { return Object.assign({}, c); }) : null,
      pendingRewardQueue: Array.isArray(s.pendingRewardQueue) ? s.pendingRewardQueue.map(function (q) { return Object.assign({}, q); }) : [],
      broadcasts: Array.isArray(s.broadcasts) ? s.broadcasts.slice() : [],
      lastCastleFx: Array.isArray(s.lastCastleFx) ? s.lastCastleFx.slice() : [],
      lastTurnPlayerHits: Array.isArray(s.lastTurnPlayerHits) ? s.lastTurnPlayerHits.slice() : [],
      playerDeathBreakdown: Array.isArray(s.playerDeathBreakdown) ? s.playerDeathBreakdown.slice() : null,
      winner: s.winner ? Object.assign({}, s.winner) : null,
      postMortemChronicle: s.postMortemChronicle ? Object.assign({}, s.postMortemChronicle) : null
    });
  }

  function isPassable(grid, x, y) {
    if (!inBounds(x, y)) return false;
    var meta = CT.TILE_META[grid[y][x].tileId];
    return Boolean(meta && meta.passable);
  }

  function isWallTile(grid, x, y) {
    if (!inBounds(x, y)) return true;
    var tid = grid[y][x].tileId;
    return tid === TT.CASTLE_WALL;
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
    if (state.lastCastleFx.length < 44) {
      state.lastCastleFx.push(fx);
    }
  }

  function setCombatResult(state, cr) {
    if (!cr) return;
    var involvesPlayer = cr.attackerId === state.playerId || cr.defenderId === state.playerId;
    if (state.lastCombatResult && !involvesPlayer) {
      var prevPlayer = state.lastCombatResult.attackerId === state.playerId || state.lastCombatResult.defenderId === state.playerId;
      if (prevPlayer) return;
    }
    state.lastCombatResult = cr;
  }

  function addKeyword(entity, kw) {
    if (!kw) return;
    if (!Array.isArray(entity.keywords)) entity.keywords = [];
    if (entity.keywords.indexOf(kw) < 0) entity.keywords.push(kw);
  }

  function resetTurnBudget(state) {
    state._turnBudget = {
      events: 0,
      chainDashes: 0,
      chainExplosions: 0,
      energyRefundedByHero: {},
      onAttackProccedByHero: {},
      playerDamageThisTurn: 0,
      playerStartHpThisTurn: (function () {
        var p = getPlayer(state);
        return p ? safeInt(p.hp, 60) : 60;
      })()
    };
  }

  function recordPlayerHit(state, attackerName, sourceName, dmg, hpAfter) {
    if (!dmg || dmg <= 0) return;
    var p = getPlayer(state);
    if (!p) return;
    var rec = {
      turn: state.turn,
      attackerName: attackerName || '적',
      sourceName: sourceName || '공격',
      dmg: dmg,
      hpAfter: Math.max(0, safeInt(hpAfter, 0))
    };
    if (!Array.isArray(state.lastTurnPlayerHits)) state.lastTurnPlayerHits = [];
    state.lastTurnPlayerHits.push(rec);
    if (!Array.isArray(p.recentDamageSources)) p.recentDamageSources = [];
    p.recentDamageSources.push(rec);
    if (p.recentDamageSources.length > 8) {
      p.recentDamageSources = p.recentDamageSources.slice(p.recentDamageSources.length - 8);
    }
  }

  function clampPlayerOffTurnBurst(state, target, proposedHpDmg) {
    if (!target || !target.isPlayer || proposedHpDmg <= 0) return proposedHpDmg;
    if (!state._turnBudget) resetTurnBudget(state);
    var effMax = computeEffectiveStats(state, target).maxHp;
    // If player started the turn healthy (>35% HP), cap total off-turn burst to 40% MaxHP so player ALWAYS gets tiki-taka reaction turns!
    if (state._turnBudget.playerStartHpThisTurn > effMax * 0.35) {
      var turnCap = Math.max(14, Math.round(effMax * 0.4));
      var rem = Math.max(0, turnCap - safeInt(state._turnBudget.playerDamageThisTurn, 0));
      if (rem <= 0) return 0;
      var capped = Math.min(proposedHpDmg, rem);
      state._turnBudget.playerDamageThisTurn = safeInt(state._turnBudget.playerDamageThisTurn, 0) + capped;
      return capped;
    }
    state._turnBudget.playerDamageThisTurn = safeInt(state._turnBudget.playerDamageThisTurn, 0) + proposedHpDmg;
    return proposedHpDmg;
  }

  function consumeEventBudget(state) {
    if (!state._turnBudget) resetTurnBudget(state);
    if (state._turnBudget.events >= CT.WORLD_CONFIG.maxEventBudgetPerTurn) return false;
    state._turnBudget.events += 1;
    return true;
  }

  function getMark(entity, ownerId) {
    if (!entity || !entity.marksByOwner || !ownerId) return null;
    var mk = entity.marksByOwner[ownerId];
    return (mk && mk.turnsLeft > 0 && mk.stacks > 0) ? mk : null;
  }

  function getTotalMarkDebuffs(entity) {
    var atkWeaken = 0;
    var armorShred = 0;
    if (!entity || !entity.marksByOwner) return { atkWeaken: 0, armorShred: 0 };
    var keys = Object.keys(entity.marksByOwner);
    for (var i = 0; i < keys.length; i++) {
      var mk = entity.marksByOwner[keys[i]];
      if (!mk || mk.turnsLeft <= 0 || mk.stacks <= 0) continue;
      atkWeaken += safeInt(mk.atkWeaken, 0) * mk.stacks + safeInt(mk.dreadWeaken, 0);
      armorShred += safeInt(mk.armorShred, 0) * mk.stacks;
    }
    return { atkWeaken: Math.min(8, atkWeaken), armorShred: Math.min(10, armorShred) };
  }

  function computeEffectiveStats(state, hero) {
    var atk = safeInt(hero.atk, 10);
    var maxHp = safeInt(hero.maxHp, 34);
    var maxArmor = safeInt(hero.maxArmor, 4);
    var vision = CT.WORLD_CONFIG.defaultVisionRadius;
    var xpBonusRatio = 0;
    var kws = Array.isArray(hero.keywords) ? hero.keywords.slice() : [];
    var addKw = function (k) { if (k && kws.indexOf(k) < 0) kws.push(k); };

    // Hero passive vision bonus (Sylvan)
    var hTpl = CT.getHeroById(hero.id);
    if (hTpl && hTpl.passive && hTpl.passive.visionBonus) {
      vision += hTpl.passive.visionBonus;
    }

    // Noble House Suzerain Bonuses (zero gold!)
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c.suzerainId === hero.id && !c.isRuined && c.suzerainBonus) {
        if (c.suzerainBonus.atk) atk += c.suzerainBonus.atk;
        if (c.suzerainBonus.maxHp) maxHp += c.suzerainBonus.maxHp;
        if (c.suzerainBonus.maxArmor) maxArmor += c.suzerainBonus.maxArmor;
        if (c.suzerainBonus.visionBonus) vision += c.suzerainBonus.visionBonus;
        if (c.suzerainBonus.xpBonusRatio) xpBonusRatio += c.suzerainBonus.xpBonusRatio;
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

    // Weakened + Mark debuffs
    var markDeb = getTotalMarkDebuffs(hero);
    var totalWeaken = (hero.weakenedTurns > 0 ? safeInt(hero.weakenedAmt, 2) : 0) + markDeb.atkWeaken;
    if (totalWeaken > 0) {
      atk = Math.max(3, atk - totalWeaken);
    }

    // Armor break debuff
    var armorPenalty = (hero.armorShredTurns > 0 ? safeInt(hero.armorShredAmt, 0) : 0) + markDeb.armorShred;
    maxArmor = clamp(maxArmor - armorPenalty, 0, 22);

    return {
      atk: Math.max(1, atk),
      maxHp: Math.max(10, maxHp),
      maxArmor: maxArmor,
      vision: clamp(vision, 3, 7),
      xpBonusRatio: xpBonusRatio,
      keywords: kws
    };
  }

  function updateHeroScore(state, hero) {
    var score = 0;
    score += safeInt(hero.heroKills, 0) * 260;
    score += safeInt(hero.bossKills, 0) * 350;
    score += safeInt(hero.thrallKills, 0) * 90;
    score += safeInt(hero.monsterKills, 0) * 20;
    score += safeInt(hero.shrinesClaimed, 0) * 40;
    score += safeInt(hero.questsCompleted, 0) * 55;
    score += safeInt(hero.buildTier, 0) * 65;
    if (Array.isArray(hero.cursedRelics)) {
      for (var i = 0; i < hero.cursedRelics.length; i++) {
        score += 55 * safeInt(hero.cursedRelics[i].level, 1);
      }
    }
    score += hero.sovereignOfBlood ? 450 : 0;
    score += safeInt(hero.level, 1) * 35;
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
    // Track archetype Lv.2+ reveals marked enemies through fog!
    if (player.archetype === 'TRACK' && safeInt(player.buildTier, 0) >= 2) {
      for (var hi = 0; hi < state.heroes.length; hi++) {
        var oh = state.heroes[hi];
        if (oh.alive && getMark(oh, player.id) && inBounds(oh.x, oh.y)) {
          state.grid[oh.y][oh.x].fog = 2;
        }
      }
      for (var mi = 0; mi < state.monsters.length; mi++) {
        var om = state.monsters[mi];
        if (om.alive !== false && om.hp > 0 && getMark(om, player.id) && inBounds(om.x, om.y)) {
          state.grid[om.y][om.x].fog = 2;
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

    for (var b = 0; b < W; b++) {
      grid[0][b].tileId = TT.CASTLE_WALL;
      grid[H - 1][b].tileId = TT.CASTLE_WALL;
      grid[b][0].tileId = TT.CASTLE_WALL;
      grid[b][W - 1].tileId = TT.CASTLE_WALL;
    }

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
  // 3. STANDARD EVENT PIPELINE (SURVIVAL ENERGY, HEALING, DAMAGE, MARKS, KILLS)
  // ============================================================================

  function gainSurvivalEnergy(state, hero, rawAmount, isNonCombatHeal) {
    if (!hero || !hero.alive || hero.archetype !== 'SURVIVAL' || rawAmount <= 0) return 0;
    if (isNonCombatHeal) {
      var used = safeInt(hero.nonCombatEnergyWindow, 0);
      if (used >= 25) return 0;
      rawAmount = Math.min(rawAmount, 25 - used);
      hero.nonCombatEnergyWindow = used + rawAmount;
    }
    var mult = 1.0 + (safeInt(hero.elixirEnergyBonusPct, 0) / 100);
    if (hero.buildId && safeInt(hero.buildTier, 0) >= 1) {
      var bSpec = CT.getBuildTierSpec(hero.buildId, hero.buildTier);
      if (bSpec && bSpec.energyGainMult) mult *= bSpec.energyGainMult;
    }
    var gain = Math.max(1, Math.round(rawAmount * mult));
    var prev = safeInt(hero.survivalEnergy, 0);
    hero.survivalEnergy = clamp(prev + gain, 0, CT.WORLD_CONFIG.maxSurvivalEnergy);
    return hero.survivalEnergy - prev;
  }

  function applyEventHeal(state, hero, amount, opts) {
    if (!hero || !hero.alive || amount <= 0) return 0;
    var o = opts || {};
    var eff = computeEffectiveStats(state, hero);
    var before = safeInt(hero.hp, 0);
    hero.hp = clamp(before + Math.round(amount), 1, eff.maxHp);
    var actual = hero.hp - before;
    if (actual > 0 && hero.archetype === 'SURVIVAL') {
      var hTpl = CT.getHeroById(hero.id);
      var healMult = 1.8;
      if (hTpl && hTpl.passive) {
        if (o.isLifesteal && hTpl.passive.lifestealEnergyMult) healMult *= hTpl.passive.lifestealEnergyMult;
        else if (hTpl.passive.healEnergyMult) healMult *= hTpl.passive.healEnergyMult;
      }
      gainSurvivalEnergy(state, hero, Math.round(actual * healMult), Boolean(o.isNonCombat));
    }
    return actual;
  }

  function applyMark(state, owner, target, targetIsHero, opts) {
    if (!owner || !owner.alive || !target || (targetIsHero ? !target.alive : (target.alive === false || target.hp <= 0))) return null;
    if (!target.marksByOwner) target.marksByOwner = {};
    var o = opts || {};
    var maxStacks = Math.max(1, safeInt(o.maxStacks, 1));
    var existing = target.marksByOwner[owner.id];
    var nextStacks = existing && existing.turnsLeft > 0 ? Math.min(maxStacks, safeInt(existing.stacks, 0) + 1) : 1;

    var hTpl = CT.getHeroById(owner.id);
    var dreadWeaken = (hTpl && hTpl.passive && hTpl.passive.kind === 'DREAD_MARK') ? hTpl.passive.extraWeaken : 0;
    var curseDot = (hTpl && hTpl.passive && hTpl.passive.kind === 'CURSE_MARK') ? hTpl.passive.dotDamage : 0;
    if (o.curseDot) curseDot = Math.max(curseDot, safeInt(o.curseDot, 0));
    if (o.dreadWeaken) dreadWeaken = Math.max(dreadWeaken, safeInt(o.dreadWeaken, 0));

    var entry = {
      ownerId: owner.id,
      stacks: nextStacks,
      maxStacks: maxStacks,
      turnsLeft: Math.max(safeInt(o.duration, 4), existing ? safeInt(existing.turnsLeft, 0) : 0),
      bonusDmg: Math.max(safeInt(o.bonusDmg, 4), existing ? safeInt(existing.bonusDmg, 0) : 0),
      armorShred: Math.max(safeInt(o.armorShred, 0), existing ? safeInt(existing.armorShred, 0) : 0),
      atkWeaken: Math.max(safeInt(o.atkWeaken, 0), existing ? safeInt(existing.atkWeaken, 0) : 0),
      dreadWeaken: dreadWeaken,
      curseDot: curseDot,
      isBounty: Boolean(o.isBounty || (existing && existing.isBounty)),
      kind: o.kind || (existing && existing.kind) || 'TRACK'
    };
    target.marksByOwner[owner.id] = entry;

    // Track Hunt Lv.5: reaching 3 stacks immediately triggers Focused Mark Detonation!
    if (owner.buildId === 'track_hunt' && safeInt(owner.buildTier, 0) >= 5 && entry.stacks >= 3 && !o.skipDetonate) {
      var bSpec = CT.getBuildTierSpec('track_hunt', 5);
      entry.stacks = 0;
      entry.turnsLeft = 0;
      delete target.marksByOwner[owner.id];
      var detDmg = bSpec.maxStackDetonateDmg + Math.min(8, Math.round((target.maxHp || 30) * 0.1));
      var dealt = applyEventDamage(state, owner, target, detDmg, targetIsHero, {
        sourceName: '집요한 추적 대폭발',
        armorPierceRatio: 1.0,
        heroScale: 0.9,
        skipMarkBonus: true,
        isChainEvent: true
      });
      if (dealt > 0 && (owner.isPlayer || (targetIsHero && target.isPlayer) || isCellVisibleToPlayer(state, target.x, target.y))) {
        pushFx(state, {
          kind: 'MARK_DETONATE',
          x: target.x,
          y: target.y,
          radius: 1,
          color: 0xa855f7,
          targets: [{ x: target.x, y: target.y, dmg: dealt, label: '👁️ 3중첩 폭발 -' + dealt }]
        });
      }
    }
    return entry;
  }

  function triggerTrackMarkExplosionOnKill(state, killer, victim, victimIsHero) {
    if (!killer || !killer.alive || killer.buildId !== 'track_chain') return;
    var tier = safeInt(killer.buildTier, 0);
    if (tier < 4) return;
    if (!state._turnBudget) resetTurnBudget(state);
    if (state._turnBudget.chainExplosions >= CT.WORLD_CONFIG.maxChainMarkExplosionsPerTurn) return;

    var mk = getMark(victim, killer.id);
    if (!mk) return;
    // Prevent re-exploding same corpse
    if (victim._markExploded) return;
    victim._markExploded = true;
    state._turnBudget.chainExplosions += 1;

    var spec = CT.getBuildTierSpec('track_chain', tier);
    var nearby = collectNearbyHostiles(state, {
      id: killer.id,
      x: victim.x,
      y: victim.y,
      isPlayer: killer.isPlayer,
      truceTurnsByHero: killer.truceTurnsByHero
    }, spec.explodeRadius || 2, 8, { excludePlayerPassive: !killer.isPlayer && !(victimIsHero && victim.isPlayer) });

    var hits = [];
    for (var i = 0; i < nearby.length; i++) {
      var nb = nearby[i];
      if (nb.entity === victim) continue;
      if (spec.spreadOnExplode) {
        applyMark(state, killer, nb.entity, nb.isHero, {
          maxStacks: 1,
          duration: spec.markDuration,
          bonusDmg: spec.markBonusDmg,
          kind: 'CHAIN',
          skipDetonate: true
        });
      }
      var dmg = applyEventDamage(state, killer, nb.entity, spec.explodeDmg, nb.isHero, {
        sourceName: '표식 연쇄 폭발',
        armorPierceRatio: 1.0,
        heroScale: spec.heroMult || 0.82,
        skipMarkBonus: true,
        allowChainMarkKill: Boolean(spec.chainExplode),
        isChainEvent: true
      });
      if (dmg > 0) {
        hits.push({ x: nb.entity.x, y: nb.entity.y, dmg: dmg, label: '🔮 -' + dmg });
      }
    }
    if (hits.length > 0 && (killer.isPlayer || isCellVisibleToPlayer(state, victim.x, victim.y))) {
      pushFx(state, {
        kind: 'MARK_CHAIN',
        x: victim.x,
        y: victim.y,
        radius: spec.explodeRadius || 2,
        color: 0xc084fc,
        targets: hits
      });
    }
  }

  function applyEventDamage(state, attacker, target, rawDmg, targetIsHero, meta) {
    var m = meta || {};
    if (!attacker || !attacker.alive) return 0;
    if (!target || (targetIsHero ? !target.alive : (target.alive === false || target.hp <= 0))) return 0;
    if (m.isChainEvent && !consumeEventBudget(state)) return 0;

    var mult = 1.0;
    if (attacker.sovereignOfBlood && m.isRelic) {
      mult *= CT.NOSFERATU_BOSS_CONFIG.supremeBuff.gimmickDamageMult;
    }
    if (targetIsHero && typeof m.heroScale === 'number') {
      mult *= m.heroScale;
    } else if (!targetIsHero && target.isBoss && typeof m.bossScale === 'number') {
      mult *= m.bossScale;
    }

    var dmg = Math.max(1, Math.round(rawDmg * mult));

    // Add Track Mark bonus damage if attacker marked this target
    if (!m.skipMarkBonus) {
      var mk = getMark(target, attacker.id);
      if (mk) {
        var mkBonus = safeInt(mk.bonusDmg, 0) * Math.max(1, mk.stacks);
        var aTpl = CT.getHeroById(attacker.id);
        if (aTpl && aTpl.passive && aTpl.passive.kind === 'SCOUT_MARK') mkBonus += 2;
        dmg += mkBonus;
      }
    }

    // Shield check (unless full pierce ignores shield or non-shieldable)
    var targetKws = targetIsHero ? computeEffectiveStats(state, target).keywords : (Array.isArray(target.keywords) ? target.keywords : []);
    var armorPierce = typeof m.armorPierceRatio === 'number' ? clamp(m.armorPierceRatio, 0, 1) : 1.0;
    var shielded = targetKws.indexOf('DIVINE_SHIELD') >= 0 && !target._shieldBrokenThisTurn && !m.bypassShield;
    if (shielded) {
      target._shieldBrokenThisTurn = true;
      if (targetIsHero && target.archetype === 'SURVIVAL') {
        var tTpl = CT.getHeroById(target.id);
        var shBonus = (tTpl && tTpl.passive && tTpl.passive.shieldEnergyBonus) ? tTpl.passive.shieldEnergyBonus : 0;
        gainSurvivalEnergy(state, target, 22 + shBonus, false);
      }
      return 0;
    }

    var effArmor = Math.max(0, Math.floor(safeInt(target.armor, 0) * (1 - armorPierce)));
    var armorAbsorbed = Math.min(effArmor, dmg);
    var hpDmg = Math.max(1, dmg - armorAbsorbed);

    // PvP Burst Cap: no single skill/power/relic hit can 1-shot a hero (keeps duels 4-6 turn tiki-taka!)
    if (targetIsHero) {
      var tEffMax = computeEffectiveStats(state, target).maxHp;
      var perHitCap = m.isRelic
        ? Math.max(5, Math.round(tEffMax * 0.12))
        : Math.max(10, Math.round(tEffMax * 0.28));
      hpDmg = Math.min(hpDmg, perHitCap);
      if (target.isPlayer && !attacker.isPlayer) {
        hpDmg = clampPlayerOffTurnBurst(state, target, hpDmg);
        if (hpDmg <= 0) return 0;
      }
    }

    target.armor = Math.max(0, safeInt(target.armor, 0) - armorAbsorbed);
    target.hp = Math.max(0, safeInt(target.hp, 0) - hpDmg);

    if (targetIsHero) {
      target.lastAttackerId = attacker.id;
      target.recentDamageTaken = Math.min(40, safeInt(target.recentDamageTaken, 0) + hpDmg + armorAbsorbed);
      if (target.archetype === 'SURVIVAL') {
        gainSurvivalEnergy(state, target, (hpDmg + armorAbsorbed) * 2.0, false);
      }
      if (target.isPlayer && !attacker.isPlayer) {
        recordPlayerHit(state, attacker.fullName, m.sourceName || '스킬 공격', hpDmg, target.hp);
        // Populate lastCombatResult when an AI rival hits player with skill/power so camera & terminal cinematic clearly show WHO hit!
        if (!m.isRelic && !state.lastCombatResult) {
          setCombatResult(state, {
            turn: state.turn,
            attackerId: attacker.id, attackerName: attacker.fullName, attackerX: attacker.x, attackerY: attacker.y,
            defenderId: target.id, defenderName: target.fullName, defenderX: target.x, defenderY: target.y,
            skillName: m.sourceName || '스킬',
            attackerStrike: { hpDamage: hpDmg, armorDamage: armorAbsorbed, blockedByShield: false },
            defenderStrike: { hpDamage: 0, armorDamage: 0, blockedByShield: false },
            attackerHpLost: 0, defenderHpLost: hpDmg,
            damageToDefender: hpDmg, damageToAttacker: 0,
            attackerAfter: { hp: attacker.hp, armor: attacker.armor }, defenderAfter: { hp: target.hp, armor: target.armor },
            defenderDied: target.hp <= 0, attackerDied: false,
            defenderSlain: target.hp <= 0, attackerSlain: false
          });
        }
        if (m.sourceName && !m.quietBroadcast) {
          pushBroadcast(state, 'COMBAT', '⚔️ ' + attacker.fullName + ' · ' + m.sourceName + ' (-' + hpDmg + ')');
        }
      }
    }

    // Check death strictly once
    if (target.hp <= 0) {
      var allowChain = m.allowChainMarkKill !== false;
      if (allowChain) {
        triggerTrackMarkExplosionOnKill(state, attacker, target, targetIsHero);
      }
      if (targetIsHero) {
        handleHeroElimination(state, target, attacker, m.sourceName || attacker.fullName);
      } else {
        handleMonsterSlain(state, attacker, target);
      }
    }
    return hpDmg;
  }

  // ============================================================================
  // 4. 3-CHOICE REWARD ENGINE (BUILD Lv.1..5 + 11 COMMON RELICS Lv.1..3)
  // ============================================================================

  function buildBuildOffer(buildObj, curTier) {
    var nextTier = curTier + 1;
    var spec = CT.getBuildTierSpec(buildObj.id, nextTier);
    var arch = CT.getArchetype(buildObj.archetype);
    return {
      id: 'build:' + buildObj.id + ':' + nextTier,
      kind: 'BUILD',
      buildId: buildObj.id,
      archetype: buildObj.archetype,
      archetypeName: arch.name,
      style: buildObj.style,
      styleLabel: buildObj.styleLabel,
      name: buildObj.name,
      icon: buildObj.icon,
      tier: nextTier === 5 ? 'legendary' : (nextTier >= 3 ? 'epic' : 'rare'),
      badge: arch.name + ' · ' + buildObj.styleLabel,
      artAtlas: buildObj.artAtlas || 'spritesheet_ext_clean',
      artFrame: typeof buildObj.artFrame === 'number' ? buildObj.artFrame : 12,
      currentLevel: curTier,
      nextLevel: nextTier,
      maxLevel: CT.WORLD_CONFIG.maxBuildTier,
      isUpgrade: curTier > 0,
      trigger: spec ? spec.trigger : '',
      target: spec ? spec.target : '',
      cooldown: spec ? spec.cooldown : 2,
      range: spec ? (spec.range || spec.radius || 0) : 0,
      desc: spec ? spec.desc : buildObj.desc,
      upgradeNote: spec ? spec.upgradeNote : ''
    };
  }

  function buildRelicOffer(relObj, curLv) {
    var nextLv = curLv + 1;
    var spec = CT.getCursedRelicLevelSpec(relObj, nextLv) || relObj;
    return {
      id: 'relic:' + relObj.id + ':' + nextLv,
      kind: 'RELIC',
      relicId: relObj.id,
      gimmick: relObj.gimmick,
      name: relObj.name,
      icon: relObj.icon || '🔮',
      tier: relObj.tier || 'rare',
      badge: relObj.tier === 'legendary' ? '전설 유물' : (relObj.tier === 'epic' ? '영웅 유물' : '희귀 유물'),
      artAtlas: relObj.artAtlas || 'spritesheet_ext_clean',
      artFrame: typeof relObj.artFrame === 'number' ? relObj.artFrame : 4,
      currentLevel: curLv,
      nextLevel: nextLv,
      maxLevel: relObj.maxLevel || CT.WORLD_CONFIG.maxCommonRelicLevel,
      isUpgrade: curLv > 0,
      trigger: spec.trigger || '',
      target: spec.target || '',
      cooldown: spec.interval || 0,
      range: spec.range || spec.radius || 0,
      atk: spec.atk || 0,
      maxHp: spec.maxHp || 0,
      maxArmor: spec.maxArmor || 0,
      keyword: spec.keyword || null,
      desc: spec.desc || relObj.desc,
      upgradeNote: spec.upgradeNote || ''
    };
  }

  function buildOverflowOffer() {
    var ov = CT.OVERFLOW_BLESSING;
    return {
      id: 'overflow:' + ov.id,
      kind: 'OVERFLOW',
      relicId: ov.id,
      name: ov.name,
      icon: ov.icon,
      tier: 'legendary',
      badge: '초월 각성',
      artAtlas: ov.artAtlas,
      artFrame: ov.artFrame,
      currentLevel: 0,
      nextLevel: 1,
      maxLevel: 1,
      isUpgrade: false,
      isOverflowFallback: true,
      atk: ov.atk,
      maxHp: ov.maxHp,
      desc: ov.desc,
      upgradeNote: ov.upgradeNote
    };
  }

  function getOwnedRelicLevel(hero, relicId) {
    if (!hero || !Array.isArray(hero.cursedRelics)) return 0;
    for (var i = 0; i < hero.cursedRelics.length; i++) {
      if (hero.cursedRelics[i].id === relicId) return safeInt(hero.cursedRelics[i].level, 1);
    }
    return 0;
  }

  function rollStage3Choices(state, hero, source, salt) {
    if (!hero) return [];
    var archBuilds = CT.getBuildsForArchetype(hero.archetype);

    // 1. Initial Build Fork (choose 1 of 2 builds in hero's archetype -> Lv.1)
    if (!hero.buildId) {
      var forkPicks = [];
      for (var bi = 0; bi < archBuilds.length; bi++) {
        forkPicks.push(buildBuildOffer(archBuilds[bi], 0));
      }
      return forkPicks;
    }

    var picks = [];
    var pickedKeys = {};
    var curTier = safeInt(hero.buildTier, 0);
    var maxTier = CT.WORLD_CONFIG.maxBuildTier;

    // 2. Guarantee at least 1 Archetype Build Upgrade card until Lv.5!
    if (curTier < maxTier) {
      var bObj = CT.getBuildById(hero.buildId);
      if (bObj) {
        var bOffer = buildBuildOffer(bObj, curTier);
        picks.push(bOffer);
        pickedKeys[bOffer.id] = true;
      }
    }

    // 3. Collect eligible Common Relics (owned < maxLevel, plus fresh if slots < 3)
    var maxSlots = CT.WORLD_CONFIG.maxCommonRelicSlots;
    var ownedCount = Array.isArray(hero.cursedRelics) ? hero.cursedRelics.length : 0;
    var slotsFull = ownedCount >= maxSlots;
    var ownedUpgrades = [];
    var freshPool = [];

    for (var i = 0; i < CT.CURSED_RELICS.length; i++) {
      var rel = CT.CURSED_RELICS[i];
      var lv = getOwnedRelicLevel(hero, rel.id);
      var maxLv = rel.maxLevel || CT.WORLD_CONFIG.maxCommonRelicLevel;
      if (lv >= maxLv) continue;
      if (lv > 0) ownedUpgrades.push({ rel: rel, lv: lv });
      else if (!slotsFull) freshPool.push({ rel: rel, lv: 0 });
    }

    // Deterministic seeded shuffle
    var seedHash = (state.seed * 31 + state.turn * 131 + hero.id.charCodeAt(0) * 977 + (salt || 0) * 1597 + (source ? source.length * 53 : 17)) >>> 0;
    var localRng = createRng(seedHash);
    var shuffle = function (arr) {
      var copy = arr.slice();
      for (var k = copy.length - 1; k > 0; k--) {
        var j = Math.floor(localRng() * (k + 1));
        var tmp = copy[k]; copy[k] = copy[j]; copy[j] = tmp;
      }
      return copy;
    };

    var shOwned = shuffle(ownedUpgrades);
    var shFresh = shuffle(freshPool);
    var addRel = function (item) {
      if (!item || picks.length >= 3) return;
      var offer = buildRelicOffer(item.rel, item.lv);
      if (pickedKeys[offer.id]) return;
      pickedKeys[offer.id] = true;
      picks.push(offer);
    };

    // Prefer mixing 1 owned upgrade + 1 fresh when available
    if (shOwned.length > 0 && picks.length < 3) addRel(shOwned[0]);
    if (shFresh.length > 0 && picks.length < 3) addRel(shFresh[0]);
    var rest = shuffle(shOwned.slice(1).concat(shFresh.slice(1)));
    for (var r = 0; r < rest.length && picks.length < 3; r++) addRel(rest[r]);

    if (picks.length === 0) {
      return [buildOverflowOffer()];
    }
    return picks;
  }

  function applyStage3Choice(state, hero, choice, sourceLabel) {
    if (!hero || !hero.alive || !choice) return null;

    if (choice.kind === 'OVERFLOW' || choice.isOverflowFallback) {
      var ov = CT.OVERFLOW_BLESSING;
      hero.atk += ov.atk;
      hero.maxHp += ov.maxHp;
      var effOv = computeEffectiveStats(state, hero);
      hero.hp = effOv.maxHp;
      hero.armor = effOv.maxArmor;
      if (hero.isPlayer) {
        pushBroadcast(state, 'RELIC', '🌟 [초월 각성] 영구 공+' + ov.atk + ' · 최대 HP+' + ov.maxHp + ' · 완전 회복!');
      }
      return choice;
    }

    if (choice.kind === 'BUILD') {
      var bObj = CT.getBuildById(choice.buildId);
      if (!bObj) return null;
      if (!hero.buildId) {
        hero.buildId = bObj.id;
        hero.buildName = bObj.name;
        hero.buildStyle = bObj.style;
        hero.buildTier = 1;
      } else if (hero.buildId === bObj.id && hero.buildTier < CT.WORLD_CONFIG.maxBuildTier) {
        hero.buildTier += 1;
      } else {
        return null;
      }
      // Keep raw stat inflation restrained so skill evolution drives power (prevents stat-stick snowball)
      hero.maxHp += 2;
      hero.hp = Math.min(computeEffectiveStats(state, hero).maxHp, hero.hp + 2);
      if (hero.buildTier === 5) {
        hero.atk += 1;
        hero.maxHp += 5;
        hero.hp = Math.min(computeEffectiveStats(state, hero).maxHp, hero.hp + 5);
        pushBroadcast(state, 'RELIC', '★ [5단계 각성!] ' + hero.fullName + '이(가) 『' + bObj.name + '』 Lv.5를 완성했습니다!');
        if (hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y)) {
          pushFx(state, { kind: 'TIER5_AWAKEN', x: hero.x, y: hero.y, name: bObj.name + ' Lv.5 각성!', color: bObj.auraColor });
        }
      } else if (hero.isPlayer) {
        pushBroadcast(state, 'RELIC', '⚡ [' + (sourceLabel || '빌드 강화') + '] 『' + bObj.name + '』 Lv.' + hero.buildTier + ' 달성!');
      }
      return choice;
    }

    if (choice.kind === 'RELIC') {
      var rel = CT.getCursedRelicById(choice.relicId);
      if (!rel) return null;
      if (!Array.isArray(hero.cursedRelics)) hero.cursedRelics = [];
      var existing = null;
      for (var i = 0; i < hero.cursedRelics.length; i++) {
        if (hero.cursedRelics[i].id === rel.id) { existing = hero.cursedRelics[i]; break; }
      }
      var maxLv = rel.maxLevel || CT.WORLD_CONFIG.maxCommonRelicLevel;
      if (existing) {
        if (existing.level >= maxLv) return null;
        existing.level += 1;
        var upSpec = CT.getCursedRelicLevelSpec(rel, existing.level) || {};
        if (upSpec.atk) hero.atk += upSpec.atk;
        if (upSpec.maxHp) { hero.maxHp += upSpec.maxHp; hero.hp = Math.min(computeEffectiveStats(state, hero).maxHp, hero.hp + upSpec.maxHp); }
        if (upSpec.maxArmor) { hero.maxArmor = Math.min(22, hero.maxArmor + upSpec.maxArmor); hero.armor = Math.min(22, hero.armor + upSpec.maxArmor); }
        if (upSpec.keyword) addKeyword(hero, upSpec.keyword);
        state.cursedRelicsGranted = safeInt(state.cursedRelicsGranted, 0) + 1;
        if (hero.isPlayer) {
          pushBroadcast(state, 'RELIC', '🔮 [' + (sourceLabel || '유물 진화') + '] 『' + rel.name + '』 Lv.' + existing.level + ' 강화!');
        }
        return existing;
      }

      if (hero.cursedRelics.length >= CT.WORLD_CONFIG.maxCommonRelicSlots) return null;
      var lv1Spec = CT.getCursedRelicLevelSpec(rel, 1) || {};
      var entry = {
        id: rel.id,
        name: rel.name,
        tier: rel.tier,
        gimmick: rel.gimmick,
        level: 1,
        maxLevel: maxLv,
        artAtlas: rel.artAtlas,
        artFrame: rel.artFrame,
        auraColor: rel.auraColor
      };
      hero.cursedRelics.push(entry);
      state.cursedRelicsGranted = safeInt(state.cursedRelicsGranted, 0) + 1;
      if (lv1Spec.atk) hero.atk += lv1Spec.atk;
      if (lv1Spec.maxHp) { hero.maxHp += lv1Spec.maxHp; hero.hp = Math.min(computeEffectiveStats(state, hero).maxHp, hero.hp + lv1Spec.maxHp); }
      if (lv1Spec.maxArmor) { hero.maxArmor = Math.min(22, hero.maxArmor + lv1Spec.maxArmor); hero.armor = Math.min(22, hero.armor + lv1Spec.maxArmor); }
      if (lv1Spec.keyword) addKeyword(hero, lv1Spec.keyword);
      pushBroadcast(state, 'RELIC', '🔮 [' + (sourceLabel || '공용 유물') + '] ' + hero.fullName + '이(가) 『' + rel.name + '』을 장착했습니다!');
      return entry;
    }
    return null;
  }

  function queueOrResolveReward(state, hero, sourceLabel) {
    if (!hero || !hero.alive) return;
    if (hero.isPlayer) {
      if (!Array.isArray(state.pendingRewardQueue)) state.pendingRewardQueue = [];
      // Cap queue length to prevent runaway stacking
      if (state.pendingRewardQueue.length >= 4) return;
      state.pendingRewardQueue.push({ source: sourceLabel || '성장 보상', rerollsUsed: 0 });
      if (!Array.isArray(state.pendingRelicChoices) || state.pendingRelicChoices.length === 0) {
        popNextPlayerReward(state);
      }
    } else {
      // AI rival uses the EXACT SAME 3-choice pool & rules!
      var aiOffers = rollStage3Choices(state, hero, sourceLabel || 'AI', safeInt(hero.aiPickCount, 0));
      hero.aiPickCount = safeInt(hero.aiPickCount, 0) + 1;
      if (aiOffers.length === 0) return;

      var picked = aiOffers[0];
      if (!hero.buildId) {
        var hTpl = CT.getHeroById(hero.id);
        // 65% preferred build, 35% alternate build for full 8-build replay variety!
        var prefer = hTpl && hTpl.preferredBuild;
        if (prefer && rngNext(state) < 0.65) {
          for (var a = 0; a < aiOffers.length; a++) {
            if (aiOffers[a].buildId === prefer) { picked = aiOffers[a]; break; }
          }
        } else {
          picked = aiOffers[rngInt(state, 0, aiOffers.length - 1)];
        }
      } else {
        // Score each offer deterministically: favor build upgrade up to Lv.5 & owned relic upgrades
        var bestScore = -1;
        for (var i = 0; i < aiOffers.length; i++) {
          var o = aiOffers[i];
          var sc = 10 + rngNext(state) * 6;
          if (o.kind === 'BUILD') sc += (hero.buildTier < 5 ? (hero.buildTier === 4 ? 18 : 11) : 0);
          else if (o.kind === 'RELIC') {
            sc += o.isUpgrade ? 9 : 7;
            if (o.tier === 'legendary') sc += 3;
            if (hero.archetype === 'SURVIVAL' && (o.gimmick === 'HOLY_GRAIL' || o.gimmick === 'VAMP_BATS' || o.gimmick === 'FROST_NOVA')) sc += 5;
          }
          if (sc > bestScore) { bestScore = sc; picked = o; }
        }
      }
      applyStage3Choice(state, hero, picked, sourceLabel);
    }
  }

  function popNextPlayerReward(state) {
    var player = getPlayer(state);
    if (!player || !player.alive) {
      state.pendingRelicChoices = null;
      state.pendingRewardQueue = [];
      return;
    }
    if (!Array.isArray(state.pendingRewardQueue) || state.pendingRewardQueue.length === 0) {
      state.pendingRelicChoices = null;
      state.pendingRewardSource = null;
      return;
    }
    var head = state.pendingRewardQueue[0];
    state.pendingRewardSource = head.source || '성장 보상';
    state.pendingRelicChoices = rollStage3Choices(state, player, head.source, safeInt(head.rerollsUsed, 0) + safeInt(player.rewardChoicesResolved, 0));
  }

  // ============================================================================
  // 5. STATE CREATION (`createCastleState`)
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
    var shrineTiles = [];
    var fountainTiles = [];

    // 1. Place 5 Vampire Noble Houses
    var houseCandidates = findOpenTiles(grid, function (x, y) {
      var d = chebyshev(x, y, CX, CY);
      return d >= 12 && d <= 23;
    });
    var cityStates = [];
    var HOUSE_COLORS = {
      CRIMSON: '#e11d48', IRON: '#94a3b8', ARCANE: '#a855f7', FAITH: '#f43f5e', GOLD: '#eab308'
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
        healCooldownByHero: {},
        potionCooldownByHero: {},
        quest: {
          type: 'SLAY_MONSTERS',
          name: hTpl.questTitle,
          title: hTpl.questTitle,
          description: hTpl.questTitle + ' (우호 +50 · 경험치 +25)',
          favorGain: 50,
          xpGain: 25,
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

    // 2. Place 18 Cursed Shrines
    var shrineCandidates = findOpenTiles(grid, function (x, y, c) {
      return c.tileId !== TT.THRONE_HALL && !c.cityId && chebyshev(x, y, CX, CY) >= 6;
    });
    for (var si = 0; si < 18; si++) {
      var sPos = pickSpacedTile(rng, shrineCandidates, usedPois, 8);
      if (sPos) {
        usedPois.push(sPos);
        grid[sPos.y][sPos.x].tileId = TT.CURSED_SHRINE;
        shrineTiles.push({ x: sPos.x, y: sPos.y });
      }
    }

    // 3. Place 10 Holy Water Fountains
    for (var fi = 0; fi < 10; fi++) {
      var fPos = pickSpacedTile(rng, shrineCandidates, usedPois, 10);
      if (fPos) {
        usedPois.push(fPos);
        grid[fPos.y][fPos.x].tileId = TT.HOLY_FOUNTAIN;
        fountainTiles.push({ x: fPos.x, y: fPos.y });
      }
    }

    // 4. Place 28 Vampire Dens
    var denPositions = [];
    for (var di = 0; di < 28; di++) {
      var dPos = pickSpacedTile(rng, shrineCandidates, usedPois, 5);
      if (dPos) {
        usedPois.push(dPos);
        grid[dPos.y][dPos.x].tileId = TT.VAMPIRE_DEN;
        denPositions.push(dPos);
      }
    }

    // 5. Spawn 12 Heroes across 64x64 castle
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
        archetype: tpl.archetype,
        archetypeLabel: tpl.archetypeLabel,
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
        xpToNext: 36,
        atk: baseAtk,
        hp: baseHp,
        maxHp: baseHp,
        armor: baseArm,
        maxArmor: baseArm,
        keywords: tpl.keywords.slice(),
        power: Object.assign({}, tpl.power),
        heroPower: Object.assign({ description: tpl.power.desc }, tpl.power),
        powerCooldown: 0,
        actionCooldown: 0,
        dashCooldown: 0,
        buildId: null,
        buildName: null,
        buildStyle: null,
        buildTier: 0,
        survivalEnergy: tpl.archetype === 'SURVIVAL' ? 35 : 0,
        nonCombatEnergyWindow: 0,
        nonCombatWindowTick: 0,
        recentDamageTaken: 0,
        lastAttackerId: null,
        pursuitTargetId: null,
        pursuitStacks: 0,
        focusTargetId: null,
        focusStacks: 0,
        elixirStacks: 0,
        elixirEnergyBonusPct: 0,
        rerollTokens: 0,
        rewardChoicesResolved: 0,
        aiPickCount: 0,
        potions: isPlayer ? diff.playerStartPotions : 2,
        maxPotions: 4,
        cursedRelics: [],
        spiritRelics: [],
        equipments: [],
        marksByOwner: {},
        recentDamageSources: [],
        sovereignOfBlood: false,
        nextAttackBonus: 0,
        nextAttackPierce: false,
        nextAttackFirstStrike: false,
        onKillBuff: null,
        weakenedTurns: 0,
        weakenedAmt: 0,
        armorShredTurns: 0,
        armorShredAmt: 0,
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

    // 6. Spawn Wild & Den Monsters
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
        castleFrame: tpl.castleFrame,
        keywords: Array.isArray(tpl.keywords) ? tpl.keywords.slice() : [],
        marksByOwner: {},
        weakenedTurns: 0,
        weakenedAmt: 0,
        armorShredTurns: 0,
        armorShredAmt: 0,
        alive: true
      });
    };

    var occupiedMon = {};
    var spawnMonChecked = function (tpl, x, y, category) {
      var k = x + ',' + y;
      if (!inBounds(x, y) || !isPassable(grid, x, y) || occupiedMon[k]) return false;
      for (var hu2 = 0; hu2 < heroUsed.length; hu2++) {
        if (heroUsed[hu2].x === x && heroUsed[hu2].y === y) return false;
      }
      occupiedMon[k] = true;
      spawnMon(tpl, x, y, category);
      return true;
    };

    for (var dn = 0; dn < denPositions.length; dn++) {
      var dp = denPositions[dn];
      var dtpl = CT.MONSTER_TEMPLATES[dn % CT.MONSTER_TEMPLATES.length];
      spawnMonChecked(dtpl, dp.x, dp.y, 'DEN');
      // Spawn 1-2 pack escorts adjacent to each den for juicy AoE hack-and-slash packs!
      var escorts = 1 + (dn % 2);
      var escSpawned = 0;
      for (var ed = 0; ed < DIRS8.length && escSpawned < escorts; ed++) {
        var ex = dp.x + DIRS8[ed].dx;
        var ey = dp.y + DIRS8[ed].dy;
        if (spawnMonChecked(CT.MONSTER_TEMPLATES[0], ex, ey, 'DEN')) escSpawned += 1;
      }
    }

    // Guarantee 5 early-game monsters near player's outer ring (dist 3..6) so action starts right away!
    var pSpawn = heroUsed[0];
    if (pSpawn) {
      var nearPlayerSpawned = 0;
      for (var npAtt = 0; npAtt < 90 && nearPlayerSpawned < 5; npAtt++) {
        var npx = pSpawn.x + Math.floor(rng() * 13) - 6;
        var npy = pSpawn.y + Math.floor(rng() * 13) - 6;
        var dnp = chebyshev(npx, npy, pSpawn.x, pSpawn.y);
        if (dnp < 3 || dnp > 6 || !inBounds(npx, npy) || grid[npy][npx].cityId) continue;
        if (spawnMonChecked(CT.MONSTER_TEMPLATES[nearPlayerSpawned % 2], npx, npy, 'WILD')) {
          nearPlayerSpawned += 1;
        }
      }
    }

    var wildCandidates = findOpenTiles(grid, function (x, y, c) {
      if (c.cityId || c.tileId === TT.THRONE_HALL) return false;
      for (var hu = 0; hu < heroUsed.length; hu++) {
        if (chebyshev(x, y, heroUsed[hu].x, heroUsed[hu].y) <= 2) return false;
      }
      return true;
    });
    // Spawn ~175 wild monsters in packs (1..2 buddies) across 64x64 (~245 total monsters!)
    var wildPacks = 95;
    for (var wi = 0; wi < wildPacks && wildCandidates.length > 0; wi++) {
      var wPos = wildCandidates[Math.floor(rng() * wildCandidates.length)];
      if (!wPos) break;
      var wtpl = CT.MONSTER_TEMPLATES[Math.floor(rng() * (wi % 5 === 0 ? 3 : 2))];
      if (spawnMonChecked(wtpl, wPos.x, wPos.y, 'WILD')) {
        // 75% chance to spawn a pack mate 1 tile away
        if (rng() < 0.75) {
          var bd = DIRS8[Math.floor(rng() * DIRS8.length)];
          spawnMonChecked(CT.MONSTER_TEMPLATES[Math.floor(rng() * 2)], wPos.x + bd.dx, wPos.y + bd.dy, 'WILD');
        }
      }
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
      shrineTiles: shrineTiles,
      fountainTiles: fountainTiles,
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
      pendingRelicChoices: null,
      pendingRewardSource: null,
      pendingRewardQueue: [],
      autoExploreStopReason: null,
      lastCombatResult: null,
      lastCastleFx: [],
      lastTurnPlayerHits: [],
      playerDeathBreakdown: null,
      broadcasts: [],
      winner: null,
      postMortemChronicle: null
    };

    // Initial Build Fork on Turn 1: AI rivals pick immediately; Player gets Build Fork modal!
    for (var ih = 0; ih < state.heroes.length; ih++) {
      queueOrResolveReward(state, state.heroes[ih], '출정 빌드 선택');
      updateHeroScore(state, state.heroes[ih]);
    }

    recomputeFog(state);
    pushBroadcast(state, 'WORLD', '🏰 노스페라투성에 12인의 영웅이 모였습니다.');
    return state;
  }

  // ============================================================================
  // 6. 11 COMMON RELICS TRIGGER ENGINE (PLAYER + AI RIVALS)
  // ============================================================================

  function collectNearbyHostiles(state, hero, range, maxTargets, opts) {
    var o = opts || {};
    var found = [];
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m.alive === false || m.hp <= 0) continue;
      var d = chebyshev(hero.x, hero.y, m.x, m.y);
      if (d <= range) found.push({ isHero: false, entity: m, dist: d });
    }
    for (var j = 0; j < state.heroes.length; j++) {
      var other = state.heroes[j];
      if (!other.alive || other.id === hero.id) continue;
      if (safeInt(hero.truceTurnsByHero[other.id], 0) > 0) continue;
      var dh = chebyshev(hero.x, hero.y, other.x, other.y);
      if (dh > range) continue;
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
    if (!state._turnBudget) resetTurnBudget(state);
    if (phase === 'ON_ATTACK') {
      if (state._turnBudget.onAttackProccedByHero[hero.id]) return;
      state._turnBudget.onAttackProccedByHero[hero.id] = true;
    }

    var vis = hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y);

    for (var i = 0; i < hero.cursedRelics.length; i++) {
      if (!hero.alive) return;
      var rel = hero.cursedRelics[i];
      var tpl = CT.getCursedRelicById(rel.id);
      if (!tpl) continue;
      var lv = clamp(safeInt(rel.level, 1), 1, tpl.maxLevel || 3);
      var spec = CT.getCursedRelicLevelSpec(tpl, lv);
      if (!spec) continue;
      var dmgMeta = {
        sourceName: tpl.name,
        isRelic: true,
        isChainEvent: true,
        heroScale: tpl.heroDamageScale || 0.72,
        bossScale: tpl.bossDamageScale || 0.85,
        armorPierceRatio: 1.0
      };

      if (phase === 'ON_ATTACK') {
        if (tpl.gimmick === 'INFERNO' && primaryTarget) {
          var cx = primaryTarget.x;
          var cy = primaryTarget.y;
          var hits = [];
          var hitPInf = false;
          var all = collectNearbyHostiles(state, { id: hero.id, x: cx, y: cy, isPlayer: hero.isPlayer, truceTurnsByHero: hero.truceTurnsByHero }, spec.radius, 8, { excludePlayerPassive: !(primaryIsHero && primaryTarget.isPlayer) });
          for (var a = 0; a < all.length; a++) {
            var dInf = applyEventDamage(state, hero, all[a].entity, spec.damage, all[a].isHero, dmgMeta);
            if (dInf > 0) {
              if (all[a].isHero && all[a].entity.isPlayer) hitPInf = true;
              hits.push({ x: all[a].entity.x, y: all[a].entity.y, dmg: dInf, label: '🔥 -' + dInf });
            }
          }
          if ((vis || hitPInf) && hits.length > 0) {
            pushFx(state, { kind: 'INFERNO', level: lv, fromX: hero.x, fromY: hero.y, x: cx, y: cy, radius: spec.radius, damage: spec.damage, targets: hits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'VAMP_BATS') {
          var bTargets = collectNearbyHostiles(state, hero, spec.range, spec.targets, { excludePlayerPassive: !(primaryIsHero && primaryTarget && primaryTarget.isPlayer) });
          var bHits = [];
          var hitPBat = false;
          var totalHeal = 0;
          for (var b = 0; b < bTargets.length; b++) {
            var db = applyEventDamage(state, hero, bTargets[b].entity, spec.damage, bTargets[b].isHero, dmgMeta);
            if (db > 0) {
              if (bTargets[b].isHero && bTargets[b].entity.isPlayer) hitPBat = true;
              bHits.push({ x: bTargets[b].entity.x, y: bTargets[b].entity.y, dmg: db, label: '🦇 -' + db });
              totalHeal += spec.heal;
            }
          }
          if (totalHeal > 0) applyEventHeal(state, hero, totalHeal, { isLifesteal: true });
          if ((vis || hitPBat) && bHits.length > 0) {
            pushFx(state, { kind: 'VAMP_BATS', level: lv, fromX: hero.x, fromY: hero.y, targets: bHits, heal: totalHeal, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'VOID_CHAIN') {
          var vTargets = collectNearbyHostiles(state, hero, spec.range, spec.targets, { excludePlayerPassive: !(primaryIsHero && primaryTarget && primaryTarget.isPlayer) });
          var vHits = [];
          var hitPVoid = false;
          var soloAdd = vTargets.length === 1 ? safeInt(spec.soloBonus, 0) : 0;
          for (var v = 0; v < vTargets.length; v++) {
            var dv = applyEventDamage(state, hero, vTargets[v].entity, spec.damage + soloAdd, vTargets[v].isHero, dmgMeta);
            if (dv > 0) {
              if (vTargets[v].isHero && vTargets[v].entity.isPlayer) hitPVoid = true;
              vHits.push({ x: vTargets[v].entity.x, y: vTargets[v].entity.y, dmg: dv, label: '🔱 -' + dv });
            }
          }
          if ((vis || hitPVoid) && vHits.length > 0) {
            pushFx(state, { kind: 'VOID_CHAIN', level: lv, fromX: hero.x, fromY: hero.y, targets: vHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'STARFALL_PRISM') {
          var stTargets = collectNearbyHostiles(state, hero, spec.range, spec.meteors, { excludePlayerPassive: !(primaryIsHero && primaryTarget && primaryTarget.isPlayer) });
          var stHits = [];
          var hitPStar = false;
          for (var st = 0; st < stTargets.length; st++) {
            var stEnt = stTargets[st].entity;
            var dSt = applyEventDamage(state, hero, stEnt, spec.damage, stTargets[st].isHero, dmgMeta);
            if (dSt > 0) {
              if (stTargets[st].isHero && stEnt.isPlayer) hitPStar = true;
              stHits.push({ x: stEnt.x, y: stEnt.y, dmg: dSt, label: '☄️ -' + dSt, splash: spec.splash || 0, index: st });
            }
            if (spec.splash > 0) {
              var spNear = collectNearbyHostiles(state, { id: hero.id, x: stEnt.x, y: stEnt.y, isPlayer: hero.isPlayer, truceTurnsByHero: hero.truceTurnsByHero }, 1, 5, { excludePlayerPassive: true });
              for (var sp = 0; sp < spNear.length; sp++) {
                if (spNear[sp].entity === stEnt) continue;
                applyEventDamage(state, hero, spNear[sp].entity, spec.splash, spNear[sp].isHero, dmgMeta);
              }
            }
          }
          if ((vis || hitPStar) && stHits.length > 0) {
            pushFx(state, { kind: 'STARFALL_PRISM', level: lv, fromX: hero.x, fromY: hero.y, targets: stHits, splash: spec.splash || 0, color: tpl.auraColor });
          }
        }
      } else if (phase === 'ON_ACTION') {
        if (tpl.gimmick === 'SHADOW_BLADES') {
          var sTargets = collectNearbyHostiles(state, hero, spec.radius, 5, { excludePlayerPassive: true });
          var sHits = [];
          var hitPSh = false;
          for (var s = 0; s < sTargets.length; s++) {
            var ds = applyEventDamage(state, hero, sTargets[s].entity, spec.damage, sTargets[s].isHero, dmgMeta);
            if (ds > 0) {
              if (sTargets[s].isHero && sTargets[s].entity.isPlayer) hitPSh = true;
              sHits.push({ x: sTargets[s].entity.x, y: sTargets[s].entity.y, dmg: ds, label: '💨 -' + ds });
            }
          }
          if ((vis || hitPSh) && sHits.length > 0) {
            pushFx(state, { kind: 'SHADOW_BLADES', level: lv, x: hero.x, y: hero.y, radius: spec.radius, damage: spec.damage, targets: sHits, color: tpl.auraColor });
          }
        }
      } else if (phase === 'TURN_END') {
        if (tpl.gimmick === 'LIGHTNING' && state.turn % spec.interval === 0) {
          var lTargets = collectNearbyHostiles(state, hero, spec.range, spec.targets, { excludePlayerPassive: true });
          var lHits = [];
          var hitPLt = false;
          for (var l = 0; l < lTargets.length; l++) {
            var dl = applyEventDamage(state, hero, lTargets[l].entity, spec.damage, lTargets[l].isHero, dmgMeta);
            if (dl > 0) {
              if (lTargets[l].isHero && lTargets[l].entity.isPlayer) hitPLt = true;
              lHits.push({ x: lTargets[l].entity.x, y: lTargets[l].entity.y, dmg: dl, label: '⚡ -' + dl });
            }
          }
          if ((vis || hitPLt) && lHits.length > 0) {
            pushFx(state, { kind: 'LIGHTNING', level: lv, fromX: hero.x, fromY: hero.y, targets: lHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'ORBIT_BLADES') {
          var oTargets = collectNearbyHostiles(state, hero, spec.radius, 6, { excludePlayerPassive: true });
          var oHits = [];
          var hitPOb = false;
          for (var o = 0; o < oTargets.length; o++) {
            var dob = applyEventDamage(state, hero, oTargets[o].entity, spec.damage, oTargets[o].isHero, dmgMeta);
            if (dob > 0) {
              if (oTargets[o].isHero && oTargets[o].entity.isPlayer) hitPOb = true;
              oHits.push({ x: oTargets[o].entity.x, y: oTargets[o].entity.y, dmg: dob, label: '⚔️ -' + dob });
            }
          }
          if ((vis || hitPOb) && oHits.length > 0) {
            pushFx(state, { kind: 'ORBIT_BLADES', level: lv, x: hero.x, y: hero.y, radius: spec.radius, damage: spec.damage, targets: oHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'FROST_NOVA' && state.turn % spec.interval === 0) {
          var fTargets = collectNearbyHostiles(state, hero, spec.radius, 6, { excludePlayerPassive: true });
          var fHits = [];
          var hitPFr = false;
          for (var f = 0; f < fTargets.length; f++) {
            var ent = fTargets[f].entity;
            ent.weakenedTurns = Math.max(safeInt(ent.weakenedTurns, 0), 2);
            ent.weakenedAmt = Math.max(safeInt(ent.weakenedAmt, 0), spec.weaken);
            var df = applyEventDamage(state, hero, ent, spec.damage, fTargets[f].isHero, dmgMeta);
            if (df > 0) {
              if (fTargets[f].isHero && ent.isPlayer) hitPFr = true;
              fHits.push({ x: ent.x, y: ent.y, dmg: df, label: '❄️ -' + df });
            }
          }
          var effFr = computeEffectiveStats(state, hero);
          hero.armor = Math.min(effFr.maxArmor, hero.armor + safeInt(spec.armorGain, 0));
          if ((vis || hitPFr) && fHits.length > 0) {
            pushFx(state, { kind: 'FROST_NOVA', level: lv, x: hero.x, y: hero.y, radius: spec.radius, damage: spec.damage, targets: fHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'HOLY_GRAIL' && state.turn % spec.interval === 0) {
          var gTargets = collectNearbyHostiles(state, hero, spec.radius, 6, { excludePlayerPassive: true });
          var gHits = [];
          var hitPGr = false;
          for (var g = 0; g < gTargets.length; g++) {
            var dg = applyEventDamage(state, hero, gTargets[g].entity, spec.damage, gTargets[g].isHero, dmgMeta);
            if (dg > 0) {
              if (gTargets[g].isHero && gTargets[g].entity.isPlayer) hitPGr = true;
              gHits.push({ x: gTargets[g].entity.x, y: gTargets[g].entity.y, dmg: dg, label: '🏆 -' + dg });
            }
          }
          applyEventHeal(state, hero, spec.heal, { isNonCombat: gHits.length === 0 });
          var effG = computeEffectiveStats(state, hero);
          hero.armor = Math.min(effG.maxArmor, hero.armor + safeInt(spec.armorGain, 0));
          if (vis || hitPGr) {
            pushFx(state, { kind: 'HOLY_GRAIL', level: lv, x: hero.x, y: hero.y, radius: spec.radius, damage: spec.damage, heal: spec.heal, targets: gHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'ABYSS_BOMBARD' && state.turn % spec.interval === 0) {
          var abTargets = collectNearbyHostiles(state, hero, spec.range, spec.volleys, { excludePlayerPassive: true });
          var abHits = [];
          var hitPAb = false;
          for (var ab = 0; ab < abTargets.length; ab++) {
            var centerT = abTargets[ab].entity;
            var splashList = collectNearbyHostiles(state, { id: hero.id, x: centerT.x, y: centerT.y, isPlayer: hero.isPlayer, truceTurnsByHero: hero.truceTurnsByHero }, spec.splashRadius || 1, 6, { excludePlayerPassive: true });
            for (var sl = 0; sl < splashList.length; sl++) {
              var dab = applyEventDamage(state, hero, splashList[sl].entity, spec.damage, splashList[sl].isHero, dmgMeta);
              if (dab > 0 && splashList[sl].isHero && splashList[sl].entity.isPlayer) hitPAb = true;
            }
            abHits.push({ x: centerT.x, y: centerT.y, dmg: spec.damage, label: '💣 -' + spec.damage, volley: ab, splashRadius: spec.splashRadius || 1 });
          }
          if ((vis || hitPAb) && abHits.length > 0) {
            pushFx(state, { kind: 'ABYSS_BOMBARD', level: lv, fromX: hero.x, fromY: hero.y, damage: spec.damage, targets: abHits, color: tpl.auraColor });
          }
        } else if (tpl.gimmick === 'GALE_CYCLONE' && state.turn % spec.interval === 0) {
          var gcDirs = spec.dirs >= 8 ? DIRS8 : DIRS4;
          var gcHits = [];
          var hitPGc = false;
          var gcHitIds = {};
          for (var gd = 0; gd < gcDirs.length; gd++) {
            for (var stp = 1; stp <= spec.range; stp++) {
              var gx = hero.x + gcDirs[gd].dx * stp;
              var gy = hero.y + gcDirs[gd].dy * stp;
              if (!inBounds(gx, gy) || isWallTile(state.grid, gx, gy)) break;
              var gm = getMonsterAt(state, gx, gy);
              var gh = getHeroAt(state, gx, gy, hero.id);
              if (gm && !gcHitIds[gm.id]) {
                gcHitIds[gm.id] = true;
                if (spec.armorBreak) gm.armor = Math.floor(safeInt(gm.armor, 0) * 0.5);
                var dgm = applyEventDamage(state, hero, gm, spec.damage, false, dmgMeta);
                if (dgm > 0) gcHits.push({ x: gm.x, y: gm.y, dmg: dgm, label: '🌪️ -' + dgm });
              }
              if (gh && !gcHitIds[gh.id] && safeInt(hero.truceTurnsByHero[gh.id], 0) <= 0) {
                if (!hero.isPlayer && gh.isPlayer && state.turn < 35) continue;
                gcHitIds[gh.id] = true;
                if (spec.armorBreak) gh.armor = Math.floor(safeInt(gh.armor, 0) * 0.5);
                var dgh = applyEventDamage(state, hero, gh, spec.damage, true, dmgMeta);
                if (dgh > 0) {
                  if (gh.isPlayer) hitPGc = true;
                  gcHits.push({ x: gh.x, y: gh.y, dmg: dgh, label: '🌪️ -' + dgh });
                }
              }
            }
          }
          if ((vis || hitPGc) && gcHits.length > 0) {
            pushFx(state, { kind: 'GALE_CYCLONE', level: lv, x: hero.x, y: hero.y, range: spec.range, dirs: spec.dirs, damage: spec.damage, targets: gcHits, color: tpl.auraColor });
          }
        }
      }
    }
  }

  // ============================================================================
  // 7. UNIFIED 4-ARCHETYPE ACTIVE ACTION ENGINE (8 BUILDS x 5 TIERS)
  // ============================================================================

  function getLineTiles(x0, y0, x1, y1, maxRange) {
    var out = [];
    var dx = Math.abs(x1 - x0);
    var dy = Math.abs(y1 - y0);
    var sx = x0 < x1 ? 1 : (x0 > x1 ? -1 : 0);
    var sy = y0 < y1 ? 1 : (y0 > y1 ? -1 : 0);
    var err = dx - dy;
    var cx = x0;
    var cy = y0;
    var steps = 0;
    while (steps < maxRange) {
      var e2 = err * 2;
      if (e2 > -dy) { err -= dy; cx += sx; }
      if (e2 < dx) { err += dx; cy += sy; }
      steps += 1;
      if (!inBounds(cx, cy)) break;
      out.push({ x: cx, y: cy });
      if (cx === x1 && cy === y1) break;
    }
    return out;
  }

  function hasClearLineOfSight(grid, x0, y0, x1, y1, maxRange) {
    var tiles = getLineTiles(x0, y0, x1, y1, maxRange);
    for (var i = 0; i < tiles.length; i++) {
      if (isWallTile(grid, tiles[i].x, tiles[i].y)) return false;
    }
    return true;
  }

  function findArchetypeTargets(state, hero) {
    if (!hero || !hero.alive || !hero.buildId || safeInt(hero.buildTier, 0) < 1) return [];
    var spec = CT.getBuildTierSpec(hero.buildId, hero.buildTier);
    if (!spec) return [];
    var range = spec.range || spec.radius || 2;

    if (hero.archetype === 'STRIKE') {
      var out = [];
      for (var d = 0; d < DIRS8.length; d++) {
        for (var step = 1; step <= range; step++) {
          var tx = hero.x + DIRS8[d].dx * step;
          var ty = hero.y + DIRS8[d].dy * step;
          if (!inBounds(tx, ty) || !isPassable(state.grid, tx, ty)) break;
          out.push({ x: tx, y: ty, dist: step, hasEnemy: Boolean(getMonsterAt(state, tx, ty) || getHeroAt(state, tx, ty, hero.id)) });
        }
      }
      return out;
    }

    if (hero.archetype === 'SURVIVAL' && hero.buildId === 'survival_shockwave') {
      return [{ x: hero.x, y: hero.y, dist: 0 }];
    }

    var near = collectNearbyHostiles(state, hero, range, 12, { forAiPower: !hero.isPlayer });
    var res = [];
    for (var i = 0; i < near.length; i++) {
      var e = near[i].entity;
      if (hero.archetype === 'RANGED' && !hasClearLineOfSight(state.grid, hero.x, hero.y, e.x, e.y, range)) continue;
      res.push({ id: e.id, x: e.x, y: e.y, dist: near[i].dist, isHero: near[i].isHero, name: e.fullName || e.name });
    }
    return res;
  }

  function executeStrikeAction(state, hero, payload, spec) {
    var eff = computeEffectiveStats(state, hero);
    var range = spec.range || 2;
    var vis = hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y);

    if (hero.buildId === 'strike_cleave') {
      // Determine dash direction (from dx/dy, target tile, or nearest enemy)
      var dirX = clamp(safeInt(payload && payload.dx, 0), -1, 1);
      var dirY = clamp(safeInt(payload && payload.dy, 0), -1, 1);
      var ptx = payload && typeof payload.x === 'number' ? safeInt(payload.x, hero.x) : null;
      var pty = payload && typeof payload.y === 'number' ? safeInt(payload.y, hero.y) : null;
      if (dirX === 0 && dirY === 0 && ptx !== null && pty !== null && (ptx !== hero.x || pty !== hero.y)) {
        dirX = clamp(ptx - hero.x, -1, 1);
        dirY = clamp(pty - hero.y, -1, 1);
      }
      if (dirX === 0 && dirY === 0) {
        var near = collectNearbyHostiles(state, hero, range + 1, 6, { forAiPower: !hero.isPlayer });
        for (var ni = 0; ni < near.length; ni++) {
          if (hasClearLineOfSight(state.grid, hero.x, hero.y, near[ni].entity.x, near[ni].entity.y, range + 1)) {
            ptx = near[ni].entity.x;
            pty = near[ni].entity.y;
            dirX = clamp(ptx - hero.x, -1, 1);
            dirY = clamp(pty - hero.y, -1, 1);
            break;
          }
        }
        if (dirX === 0 && dirY === 0) {
          dirX = clamp(safeInt(hero.lastMoveDx, 0), -1, 1);
          dirY = clamp(safeInt(hero.lastMoveDy, 0), -1, 1);
          if (dirX === 0 && dirY === 0) {
            dirX = clamp(CX - hero.x, -1, 1);
            dirY = clamp(CY - hero.y, -1, 1);
          }
          if (dirX === 0 && dirY === 0) dirX = 1;
        }
      }

      var executeOneCleaveDash = function (dX, dY, isChain, aimX, aimY) {
        var startX = hero.x;
        var startY = hero.y;
        var rawPath = (typeof aimX === 'number' && typeof aimY === 'number' && (aimX !== startX || aimY !== startY))
          ? getLineTiles(startX, startY, startX + (aimX - startX) * range, startY + (aimY - startY) * range, range)
          : (function () {
              var arr = [];
              for (var s = 1; s <= range; s++) arr.push({ x: startX + dX * s, y: startY + dY * s });
              return arr;
            })();
        var pathTiles = [];
        var landPos = null;
        for (var s = 0; s < rawPath.length; s++) {
          var nx = rawPath[s].x;
          var ny = rawPath[s].y;
          if (!inBounds(nx, ny) || !isPassable(state.grid, nx, ny)) break; // Hard wall stop!
          pathTiles.push({ x: nx, y: ny });
          if (!getHeroAt(state, nx, ny, hero.id) && !getMonsterAt(state, nx, ny)) {
            landPos = { x: nx, y: ny };
          }
        }
        if (pathTiles.length === 0) return { moved: false, killedAny: false, primary: null, primaryIsHero: false };

        // Collect strike tiles (path + perpendicular width at Lv.3+)
        var strikeMap = {};
        var strikeTiles = [];
        var addTile = function (tx, ty) {
          if (!inBounds(tx, ty) || isWallTile(state.grid, tx, ty)) return;
          var k = tx + ',' + ty;
          if (!strikeMap[k]) { strikeMap[k] = true; strikeTiles.push({ x: tx, y: ty }); }
        };
        for (var p = 0; p < pathTiles.length; p++) {
          addTile(pathTiles[p].x, pathTiles[p].y);
          if (spec.width >= 1) {
            var perpX = -dY;
            var perpY = dX;
            if (perpX === 0 && perpY === 0) { perpX = 1; perpY = 0; }
            addTile(pathTiles[p].x + perpX, pathTiles[p].y + perpY);
            addTile(pathTiles[p].x - perpX, pathTiles[p].y - perpY);
          }
        }

        var hits = [];
        var killedAny = false;
        var primary = null;
        var primaryIsHero = false;
        var hitIds = {};
        var rawMon = Math.round(eff.atk * spec.monsterMult) + safeInt(spec.flatBonus, 0);
        var heroRatio = spec.heroMult / Math.max(0.1, spec.monsterMult);

        for (var st = 0; st < strikeTiles.length; st++) {
          var tile = strikeTiles[st];
          var tm = getMonsterAt(state, tile.x, tile.y);
          if (tm && !hitIds[tm.id]) {
            hitIds[tm.id] = true;
            if (!primary) { primary = tm; primaryIsHero = false; }
            var dmgM = applyEventDamage(state, hero, tm, rawMon, false, {
              sourceName: '폭쇄 질주',
              armorPierceRatio: eff.keywords.indexOf('PIERCE') >= 0 ? 0.65 : 0.35,
              isChainEvent: isChain
            });
            if (dmgM > 0) hits.push({ x: tm.x, y: tm.y, dmg: dmgM, label: '💥 -' + dmgM });
            if (tm.hp <= 0) killedAny = true;
          }
          var th = getHeroAt(state, tile.x, tile.y, hero.id);
          if (th && !hitIds[th.id] && safeInt(hero.truceTurnsByHero[th.id], 0) <= 0) {
            if (!hero.isPlayer && th.isPlayer && state.turn < 30) continue;
            hitIds[th.id] = true;
            if (!primary) { primary = th; primaryIsHero = true; }
            var dmgH = applyEventDamage(state, hero, th, rawMon, true, {
              sourceName: '폭쇄 질주',
              armorPierceRatio: eff.keywords.indexOf('PIERCE') >= 0 ? 0.65 : 0.35,
              heroScale: heroRatio,
              isChainEvent: isChain
            });
            if (dmgH > 0) hits.push({ x: th.x, y: th.y, dmg: dmgH, label: '💥 -' + dmgH });
            if (!th.alive) killedAny = true;
          }
        }

        // Lv.4+ Aftershock Explosion along path
        if (spec.aftershockDmg > 0 && hero.alive) {
          for (var af = 0; af < pathTiles.length; af++) {
            var aft = pathTiles[af];
            var am = getMonsterAt(state, aft.x, aft.y);
            if (am && am.hp > 0) {
              var daM = applyEventDamage(state, hero, am, spec.aftershockDmg, false, { sourceName: '폭쇄 잔상', armorPierceRatio: 1.0, isChainEvent: true });
              if (daM > 0) hits.push({ x: am.x, y: am.y, dmg: daM, label: '🔥 -' + daM });
              if (am.hp <= 0) killedAny = true;
            }
            var ah = getHeroAt(state, aft.x, aft.y, hero.id);
            if (ah && ah.alive && safeInt(hero.truceTurnsByHero[ah.id], 0) <= 0) {
              if (!hero.isPlayer && ah.isPlayer && state.turn < 30) continue;
              var daH = applyEventDamage(state, hero, ah, spec.aftershockDmg, true, { sourceName: '폭쇄 잔상', armorPierceRatio: 1.0, heroScale: 0.72, isChainEvent: true });
              if (daH > 0) hits.push({ x: ah.x, y: ah.y, dmg: daH, label: '🔥 -' + daH });
              if (!ah.alive) killedAny = true;
            }
          }
        }

        // Recheck landing tile after kills (can land on newly cleared final path tile!)
        for (var lp = pathTiles.length - 1; lp >= 0; lp--) {
          var pt = pathTiles[lp];
          if (!getHeroAt(state, pt.x, pt.y, hero.id) && !getMonsterAt(state, pt.x, pt.y)) {
            landPos = pt;
            break;
          }
        }
        if (landPos && hero.alive) {
          hero.x = landPos.x;
          hero.y = landPos.y;
          if (spec.dashArmorGain) {
            var effD = computeEffectiveStats(state, hero);
            hero.armor = Math.min(effD.maxArmor, hero.armor + spec.dashArmorGain);
          }
          handleTileEntry(state, hero);
        }

        if (vis || hero.isPlayer) {
          pushFx(state, {
            kind: 'STRIKE_CLEAVE',
            tier: hero.buildTier,
            fromX: startX,
            fromY: startY,
            toX: hero.x,
            toY: hero.y,
            path: pathTiles,
            aftershock: spec.aftershockDmg > 0,
            color: 0xf97316,
            targets: hits
          });
        }
        return { moved: Boolean(landPos || hits.length > 0), killedAny: killedAny, primary: primary, primaryIsHero: primaryIsHero };
      };

      var firstRes = executeOneCleaveDash(dirX, dirY, false, ptx, pty);
      if (!firstRes.moved) return false;

      // Consume one-shot hero power buffs
      hero.nextAttackBonus = 0;
      hero.nextAttackPierce = false;
      hero.nextAttackFirstStrike = false;

      if (firstRes.primary && hero.alive) {
        triggerCursedRelics(state, hero, 'ON_ATTACK', firstRes.primary, firstRes.primaryIsHero);
      }

      var cd = spec.cooldown;
      if (firstRes.killedAny && spec.killCdReduce > 0) {
        cd = Math.max(1, cd - spec.killCdReduce);
      }

      // Lv.5 Chain Dash on Kill (strictly capped at maxChainDashPerTurn = 3!)
      if (hero.alive && firstRes.killedAny && spec.chainMax > 0) {
        var chainsDone = 0;
        var maxChains = Math.min(spec.chainMax, CT.WORLD_CONFIG.maxChainDashPerTurn);
        while (hero.alive && chainsDone < maxChains) {
          var nextNear = collectNearbyHostiles(state, hero, range, 1, { forAiPower: !hero.isPlayer });
          if (nextNear.length === 0) break;
          var nt = nextNear[0].entity;
          var ndx = clamp(nt.x - hero.x, -1, 1);
          var ndy = clamp(nt.y - hero.y, -1, 1);
          if (ndx === 0 && ndy === 0) break;
          chainsDone += 1;
          var chRes = executeOneCleaveDash(ndx, ndy, true, nt.x, nt.y);
          if (!chRes.killedAny) break;
        }
      }

      hero.actionCooldown = cd;
      hero.dashCooldown = cd;
      return true;
    }

    // --- strike_pursuit (맹추격 — 영웅전) ---
    var target = null;
    var targetIsHero = false;
    if (payload && typeof payload.x === 'number' && typeof payload.y === 'number') {
      var mAt = getMonsterAt(state, payload.x, payload.y);
      var hAt = getHeroAt(state, payload.x, payload.y, hero.id);
      if (mAt && chebyshev(hero.x, hero.y, mAt.x, mAt.y) <= range) { target = mAt; targetIsHero = false; }
      else if (hAt && chebyshev(hero.x, hero.y, hAt.x, hAt.y) <= range) { target = hAt; targetIsHero = true; }
    }
    if (!target) {
      var pNear = collectNearbyHostiles(state, hero, range, 6, { forAiPower: !hero.isPlayer });
      for (var pni = 0; pni < pNear.length; pni++) {
        if (hasClearLineOfSight(state.grid, hero.x, hero.y, pNear[pni].entity.x, pNear[pni].entity.y, range)) {
          target = pNear[pni].entity;
          targetIsHero = pNear[pni].isHero;
          break;
        }
      }
    }
    if (!target) {
      // Allow immediate forward mobility lunge when pressing [F] with no enemy in range
      var fDx = clamp(safeInt(payload && payload.dx, 0), -1, 1);
      var fDy = clamp(safeInt(payload && payload.dy, 0), -1, 1);
      if (fDx === 0 && fDy === 0) {
        fDx = clamp(safeInt(hero.lastMoveDx, 0), -1, 1);
        fDy = clamp(safeInt(hero.lastMoveDy, 0), -1, 1);
        if (fDx === 0 && fDy === 0) {
          fDx = clamp(CX - hero.x, -1, 1);
          fDy = clamp(CY - hero.y, -1, 1);
        }
      }
      var bestMob = null;
      if (payload && typeof payload.x === 'number' && typeof payload.y === 'number') {
        var clx = safeInt(payload.x, hero.x);
        var cly = safeInt(payload.y, hero.y);
        if ((clx !== hero.x || cly !== hero.y) && chebyshev(hero.x, hero.y, clx, cly) <= range && inBounds(clx, cly) && isPassable(state.grid, clx, cly) && !getHeroAt(state, clx, cly, hero.id) && !getMonsterAt(state, clx, cly) && hasClearLineOfSight(state.grid, hero.x, hero.y, clx, cly, range)) {
          bestMob = { x: clx, y: cly };
        }
      } else if (fDx !== 0 || fDy !== 0) {
        for (var ms = 1; ms <= range; ms++) {
          var mx = hero.x + fDx * ms;
          var my = hero.y + fDy * ms;
          if (!inBounds(mx, my) || !isPassable(state.grid, mx, my)) break;
          if (!getHeroAt(state, mx, my, hero.id) && !getMonsterAt(state, mx, my)) bestMob = { x: mx, y: my };
        }
      }
      if (bestMob) {
        var oldX = hero.x, oldY = hero.y;
        hero.x = bestMob.x; hero.y = bestMob.y;
        handleTileEntry(state, hero);
        hero.actionCooldown = spec.cooldown;
        hero.dashCooldown = spec.cooldown;
        if (vis || hero.isPlayer) pushFx(state, { kind: 'STRIKE_PURSUIT', tier: hero.buildTier, fromX: oldX, fromY: oldY, toX: bestMob.x, toY: bestMob.y, color: 0xf43f5e, targets: [] });
        return true;
      }
      return false;
    }

    if (!hasClearLineOfSight(state.grid, hero.x, hero.y, target.x, target.y, range)) return false;

    // Move to open passable tile adjacent to target (or stay if already adjacent)
    var pStartX = hero.x;
    var pStartY = hero.y;
    if (chebyshev(hero.x, hero.y, target.x, target.y) > 1) {
      var line = getLineTiles(hero.x, hero.y, target.x, target.y, range);
      var bestSpot = null;
      for (var li = line.length - 1; li >= 0; li--) {
        var lt = line[li];
        if (lt.x === target.x && lt.y === target.y) continue;
        if (isPassable(state.grid, lt.x, lt.y) && !getHeroAt(state, lt.x, lt.y, hero.id) && !getMonsterAt(state, lt.x, lt.y)) {
          bestSpot = lt;
          break;
        }
      }
      if (bestSpot) {
        hero.x = bestSpot.x;
        hero.y = bestSpot.y;
        handleTileEntry(state, hero);
      }
    }

    // Track consecutive pursuit stacks (Lv.3+)
    if (spec.maxStacks > 0) {
      if (hero.pursuitTargetId === target.id) {
        hero.pursuitStacks = Math.min(spec.maxStacks, safeInt(hero.pursuitStacks, 0) + 1);
      } else {
        hero.pursuitTargetId = target.id;
        hero.pursuitStacks = 1;
      }
    }
    var stackMult = 1 + (safeInt(hero.pursuitStacks, 0) > 1 ? (hero.pursuitStacks - 1) * (spec.stackBonus || 0) : 0);

    // Lv.4+ armor shred
    if (spec.armorBreakRatio > 0) {
      var shredAmt = Math.max(2, Math.round(safeInt(target.maxArmor, 4) * spec.armorBreakRatio));
      target.armor = Math.max(0, safeInt(target.armor, 0) - shredAmt);
      target.armorShredTurns = 2;
      target.armorShredAmt = Math.max(safeInt(target.armorShredAmt, 0), shredAmt);
    }

    var baseMult = targetIsHero ? spec.heroMult : spec.monsterMult;
    var dmg1 = Math.round((eff.atk * baseMult + safeInt(spec.flatBonus, 0)) * stackMult);
    var hitsP = [];
    var d1 = applyEventDamage(state, hero, target, dmg1, targetIsHero, {
      sourceName: '맹추격',
      armorPierceRatio: Math.max(spec.armorBreakRatio || 0, eff.keywords.indexOf('PIERCE') >= 0 ? 0.65 : 0.35)
    });
    if (d1 > 0) hitsP.push({ x: target.x, y: target.y, dmg: d1, label: '⚡ -' + d1 });

    // Lv.5 Finisher Second Strike
    if (spec.finisherHits >= 2 && hero.alive && (targetIsHero ? target.alive : target.hp > 0)) {
      var d2 = applyEventDamage(state, hero, target, Math.round(eff.atk * 0.65) + safeInt(spec.finisherBonus, 9), targetIsHero, {
        sourceName: '맹추격 마무리',
        armorPierceRatio: 1.0,
        isChainEvent: true
      });
      if (d2 > 0) hitsP.push({ x: target.x, y: target.y, dmg: d2, label: '★ 마무리 -' + d2 });
    }

    if (spec.finisherHits >= 2 && hero.alive && (targetIsHero ? !target.alive : target.hp <= 0)) {
      hero.armor = computeEffectiveStats(state, hero).maxArmor;
    }

    hero.nextAttackBonus = 0;
    hero.nextAttackPierce = false;
    hero.nextAttackFirstStrike = false;

    if (hero.alive) triggerCursedRelics(state, hero, 'ON_ATTACK', target, targetIsHero);

    if (vis || hero.isPlayer || (targetIsHero && target.isPlayer)) {
      pushFx(state, {
        kind: 'STRIKE_PURSUIT',
        tier: hero.buildTier,
        fromX: pStartX,
        fromY: pStartY,
        toX: hero.x,
        toY: hero.y,
        color: 0xf43f5e,
        targets: hitsP
      });
    }

    hero.actionCooldown = spec.cooldown;
    hero.dashCooldown = spec.cooldown;
    return true;
  }

  function executeRangedAction(state, hero, payload, spec) {
    var eff = computeEffectiveStats(state, hero);
    var hTpl = CT.getHeroById(hero.id);
    var isVanHelsing = hTpl && hTpl.passive && hTpl.passive.kind === 'VAMPIRE_SLAYER';
    var isIsolde = hTpl && hTpl.passive && hTpl.passive.kind === 'ARCANE_PIERCE';
    var range = spec.range || 3;
    var vis = hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y);

    var calcRangedArmorPierce = function (baseRatio) {
      var r = baseRatio || 0.25;
      if (eff.keywords.indexOf('PIERCE') >= 0) r = Math.max(r, 0.55);
      if (isIsolde) r = Math.min(1.0, r + 0.5);
      return r;
    };
    var calcVampireBonus = function (ent, isHero) {
      if (!isVanHelsing) return 1.0;
      if (!isHero && (ent.isVampire || ent.category === 'THRALL' || ent.isBoss)) return 1.25;
      if (isHero && ent.sovereignOfBlood) return 1.25;
      return 1.0;
    };

    if (hero.buildId === 'ranged_spread') {
      var aimX = payload && typeof payload.x === 'number' ? safeInt(payload.x, hero.x) : null;
      var aimY = payload && typeof payload.y === 'number' ? safeInt(payload.y, hero.y) : null;
      var dx = clamp(safeInt(payload && payload.dx, 0), -1, 1);
      var dy = clamp(safeInt(payload && payload.dy, 0), -1, 1);
      if (dx === 0 && dy === 0 && aimX !== null && aimY !== null && (aimX !== hero.x || aimY !== hero.y)) {
        dx = clamp(aimX - hero.x, -1, 1);
        dy = clamp(aimY - hero.y, -1, 1);
      }
      if (dx === 0 && dy === 0) {
        var nearR = collectNearbyHostiles(state, hero, range, 6, { forAiPower: !hero.isPlayer });
        for (var nri = 0; nri < nearR.length; nri++) {
          if (hasClearLineOfSight(state.grid, hero.x, hero.y, nearR[nri].entity.x, nearR[nri].entity.y, range)) {
            aimX = nearR[nri].entity.x;
            aimY = nearR[nri].entity.y;
            dx = clamp(aimX - hero.x, -1, 1);
            dy = clamp(aimY - hero.y, -1, 1);
            break;
          }
        }
        if (dx === 0 && dy === 0) return false;
      }

      // Build 1 or 3 fan rays (center ray uses exact Bresenham line to aimX/aimY!)
      var baseDirIdx = 0;
      for (var d8 = 0; d8 < DIRS8.length; d8++) {
        if (DIRS8[d8].dx === dx && DIRS8[d8].dy === dy) { baseDirIdx = d8; break; }
      }
      var rayPaths = [];
      var centerRay = (aimX !== null && aimY !== null && (aimX !== hero.x || aimY !== hero.y))
        ? getLineTiles(hero.x, hero.y, hero.x + (aimX - hero.x) * range, hero.y + (aimY - hero.y) * range, range)
        : (function () {
            var a = [];
            for (var s0 = 1; s0 <= range; s0++) a.push({ x: hero.x + dx * s0, y: hero.y + dy * s0 });
            return a;
          })();
      rayPaths.push(centerRay);
      if (spec.fanRays >= 3) {
        var sideDirs = [DIRS8[(baseDirIdx + 7) % 8], DIRS8[(baseDirIdx + 1) % 8]];
        for (var sd = 0; sd < sideDirs.length; sd++) {
          var sArr = [];
          for (var ss = 1; ss <= range; ss++) sArr.push({ x: hero.x + sideDirs[sd].dx * ss, y: hero.y + sideDirs[sd].dy * ss });
          rayPaths.push(sArr);
        }
      }

      var hits = [];
      var rayEnds = [];
      var hitIds = {};
      var primary = null;
      var primaryIsHero = false;
      var rawBase = Math.round(eff.atk * spec.monsterMult) + safeInt(spec.flatBonus, 0);
      var heroScale = spec.heroMult / Math.max(0.1, spec.monsterMult);

      for (var ri = 0; ri < rayPaths.length; ri++) {
        var rPath = rayPaths[ri];
        var lastOpen = { x: hero.x, y: hero.y };
        var impactPoints = [];

        for (var st = 0; st < rPath.length; st++) {
          var rx = rPath[st].x;
          var ry = rPath[st].y;
          if (!inBounds(rx, ry) || isWallTile(state.grid, rx, ry)) break; // Wall blocks projectile!
          lastOpen = { x: rx, y: ry };

          var rm = getMonsterAt(state, rx, ry);
          if (rm && !hitIds[rm.id]) {
            hitIds[rm.id] = true;
            if (!primary) { primary = rm; primaryIsHero = false; }
            var dmgM = applyEventDamage(state, hero, rm, Math.round(rawBase * calcVampireBonus(rm, false)), false, {
              sourceName: '확산 사격',
              armorPierceRatio: calcRangedArmorPierce(0.25)
            });
            if (dmgM > 0) hits.push({ x: rm.x, y: rm.y, dmg: dmgM, label: '✴️ -' + dmgM });
            impactPoints.push({ x: rx, y: ry });
            if (!spec.pierceAll) break;
          }

          var rh = getHeroAt(state, rx, ry, hero.id);
          if (rh && !hitIds[rh.id] && safeInt(hero.truceTurnsByHero[rh.id], 0) <= 0) {
            if (!hero.isPlayer && rh.isPlayer && state.turn < 30) continue;
            hitIds[rh.id] = true;
            if (!primary) { primary = rh; primaryIsHero = true; }
            var dmgH = applyEventDamage(state, hero, rh, Math.round(rawBase * calcVampireBonus(rh, true)), true, {
              sourceName: '확산 사격',
              armorPierceRatio: calcRangedArmorPierce(0.25),
              heroScale: heroScale
            });
            if (dmgH > 0) hits.push({ x: rh.x, y: rh.y, dmg: dmgH, label: '✴️ -' + dmgH });
            impactPoints.push({ x: rx, y: ry });
            if (!spec.pierceAll) break;
          }
        }
        rayEnds.push(lastOpen);

        // Lv.4+ Splash artillery at hit points (or ray end)
        if (spec.splashRadius > 0 && spec.splashDmg > 0 && hero.alive) {
          var blasts = impactPoints.length > 0 ? impactPoints.slice(0, 2) : [lastOpen];
          for (var bl = 0; bl < blasts.length; bl++) {
            var bp = blasts[bl];
            var spList = collectNearbyHostiles(state, { id: hero.id, x: bp.x, y: bp.y, isPlayer: hero.isPlayer, truceTurnsByHero: hero.truceTurnsByHero }, spec.splashRadius, 6, { excludePlayerPassive: !hero.isPlayer });
            for (var sp = 0; sp < spList.length; sp++) {
              var dSp = applyEventDamage(state, hero, spList[sp].entity, spec.splashDmg, spList[sp].isHero, {
                sourceName: '확산 포격',
                armorPierceRatio: 1.0,
                heroScale: 0.72,
                isChainEvent: true
              });
              if (dSp > 0) hits.push({ x: spList[sp].entity.x, y: spList[sp].entity.y, dmg: dSp, label: '💥 -' + dSp });
            }
          }
        }
      }

      hero.nextAttackBonus = 0;
      hero.nextAttackPierce = false;
      hero.nextAttackFirstStrike = false;
      if (spec.armorRestore && hero.alive) {
        hero.armor = Math.min(eff.maxArmor, hero.armor + spec.armorRestore);
      }
      if (primary && hero.alive) triggerCursedRelics(state, hero, 'ON_ATTACK', primary, primaryIsHero);

      if (vis || hero.isPlayer) {
        pushFx(state, {
          kind: 'RANGED_SPREAD',
          tier: hero.buildTier,
          fromX: hero.x,
          fromY: hero.y,
          rayEnds: rayEnds,
          splash: spec.splashRadius > 0,
          color: isIsolde ? 0xc084fc : 0x38bdf8,
          targets: hits
        });
      }

      hero.actionCooldown = spec.cooldown;
      hero.dashCooldown = spec.cooldown;
      return true;
    }

    // --- ranged_snipe (집중 저격 — 영웅전) ---
    var sTarget = null;
    var sIsHero = false;
    if (payload && typeof payload.x === 'number' && typeof payload.y === 'number') {
      var sm = getMonsterAt(state, payload.x, payload.y);
      var sh = getHeroAt(state, payload.x, payload.y, hero.id);
      if (sm && chebyshev(hero.x, hero.y, sm.x, sm.y) <= range && hasClearLineOfSight(state.grid, hero.x, hero.y, sm.x, sm.y, range)) { sTarget = sm; sIsHero = false; }
      else if (sh && chebyshev(hero.x, hero.y, sh.x, sh.y) <= range && hasClearLineOfSight(state.grid, hero.x, hero.y, sh.x, sh.y, range)) { sTarget = sh; sIsHero = true; }
    }
    if (!sTarget) {
      var cands = findArchetypeTargets(state, hero);
      if (cands.length === 0) return false;
      var bestC = cands[0];
      sTarget = bestC.isHero ? getHeroById(state, bestC.id) : getMonsterAt(state, bestC.x, bestC.y);
      sIsHero = bestC.isHero;
    }
    if (!sTarget) return false;

    if (spec.maxFocusStacks > 0) {
      if (hero.focusTargetId === sTarget.id) {
        hero.focusStacks = Math.min(spec.maxFocusStacks, safeInt(hero.focusStacks, 0) + 1);
      } else {
        hero.focusTargetId = sTarget.id;
        hero.focusStacks = 1;
      }
    }
    var fMult = 1 + (safeInt(hero.focusStacks, 0) > 1 ? (hero.focusStacks - 1) * (spec.focusStackBonus || 0) : 0);
    var snipeMult = sIsHero ? spec.heroMult : spec.monsterMult;
    var snipeRaw = Math.round((eff.atk * snipeMult + safeInt(spec.flatBonus, 0)) * fMult * calcVampireBonus(sTarget, sIsHero));
    var snipeHits = [];
    var dSn = applyEventDamage(state, hero, sTarget, snipeRaw, sIsHero, {
      sourceName: '집중 저격',
      armorPierceRatio: calcRangedArmorPierce(spec.armorPierceRatio)
    });
    if (dSn > 0) snipeHits.push({ x: sTarget.x, y: sTarget.y, dmg: dSn, label: '🎯 -' + dSn });

    // Lv.5 Focus Stack Detonation!
    if (spec.detonatePerStack > 0 && safeInt(hero.focusStacks, 0) >= 2 && hero.alive && (sIsHero ? sTarget.alive : sTarget.hp > 0)) {
      var detDmg = hero.focusStacks * spec.detonatePerStack;
      hero.focusStacks = 0;
      var dDet = applyEventDamage(state, hero, sTarget, detDmg, sIsHero, {
        sourceName: '집중 폭발 저격',
        armorPierceRatio: 1.0,
        isChainEvent: true
      });
      if (dDet > 0) snipeHits.push({ x: sTarget.x, y: sTarget.y, dmg: dDet, label: '★ 폭발 -' + dDet });
    }

    hero.nextAttackBonus = 0;
    hero.nextAttackPierce = false;
    hero.nextAttackFirstStrike = false;
    if (spec.armorRestore && hero.alive) {
      hero.armor = Math.min(eff.maxArmor, hero.armor + spec.armorRestore);
    }
    if (spec.pinWeaken && (sIsHero ? sTarget.alive : sTarget.hp > 0)) {
      sTarget.weakenedTurns = Math.max(safeInt(sTarget.weakenedTurns, 0), 1);
      sTarget.weakenedAmt = Math.max(safeInt(sTarget.weakenedAmt, 0), spec.pinWeaken);
    }
    if (hero.alive) triggerCursedRelics(state, hero, 'ON_ATTACK', sTarget, sIsHero);

    if (vis || hero.isPlayer || (sIsHero && sTarget.isPlayer)) {
      pushFx(state, {
        kind: 'RANGED_SNIPE',
        tier: hero.buildTier,
        fromX: hero.x,
        fromY: hero.y,
        toX: sTarget.x,
        toY: sTarget.y,
        color: isIsolde ? 0xe879f9 : 0x60a5fa,
        targets: snipeHits
      });
    }

    hero.actionCooldown = spec.cooldown;
    hero.dashCooldown = spec.cooldown;
    return true;
  }

  function executeSurvivalAction(state, hero, payload, spec, isAutoWave) {
    var energy = safeInt(hero.survivalEnergy, 0);
    var vis = hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y);
    if (!state._turnBudget) resetTurnBudget(state);

    if (hero.buildId === 'survival_shockwave') {
      var spent = isAutoWave ? Math.min(energy, 70) : Math.min(energy, spec.energyCost || 40);
      hero.survivalEnergy = Math.max(0, energy - spent);

      var waves = (!isAutoWave && hero.buildTier >= 5) ? 2 : 1;
      var waveDmg = Math.round(spec.baseDmg + (spent + energy * 0.2) * spec.energyScale);
      if (waves === 2) waveDmg = Math.max(5, Math.round(waveDmg * 0.68));

      var allHits = [];
      var primary = null;
      var primaryIsHero = false;

      for (var w = 0; w < waves; w++) {
        if (!hero.alive) break;
        var nearS = collectNearbyHostiles(state, hero, spec.radius || 1, 10, { excludePlayerPassive: isAutoWave && !hero.isPlayer });
        for (var i = 0; i < nearS.length; i++) {
          var ent = nearS[i].entity;
          if (!primary) { primary = ent; primaryIsHero = nearS[i].isHero; }
          if (hero.buildTier >= 3) {
            ent.weakenedTurns = Math.max(safeInt(ent.weakenedTurns, 0), 1);
            ent.weakenedAmt = Math.max(safeInt(ent.weakenedAmt, 0), 2);
          }
          var dealt = applyEventDamage(state, hero, ent, waveDmg, nearS[i].isHero, {
            sourceName: '광역 충격파',
            armorPierceRatio: 1.0,
            heroScale: spec.heroMult || 0.78,
            isChainEvent: w > 0 || Boolean(isAutoWave)
          });
          if (dealt > 0) allHits.push({ x: ent.x, y: ent.y, dmg: dealt, label: '🌊 -' + dealt });
          if (spec.killEnergyRefund > 0 && (nearS[i].isHero ? !ent.alive : ent.hp <= 0)) {
            var alreadyRef = safeInt(state._turnBudget.energyRefundedByHero[hero.id], 0);
            if (alreadyRef < 54) {
              var addRef = Math.min(spec.killEnergyRefund, 54 - alreadyRef);
              state._turnBudget.energyRefundedByHero[hero.id] = alreadyRef + addRef;
              hero.survivalEnergy = clamp(hero.survivalEnergy + addRef, 0, CT.WORLD_CONFIG.maxSurvivalEnergy);
            }
          }
        }
      }

      if (primary && hero.alive && !isAutoWave) triggerCursedRelics(state, hero, 'ON_ATTACK', primary, primaryIsHero);

      if (vis || hero.isPlayer) {
        pushFx(state, {
          kind: 'SURVIVAL_SHOCKWAVE',
          tier: hero.buildTier,
          waves: waves,
          x: hero.x,
          y: hero.y,
          radius: spec.radius || 1,
          color: 0x34d399,
          targets: allHits
        });
      }
      if (!isAutoWave) {
        hero.actionCooldown = spec.cooldown;
        hero.dashCooldown = spec.cooldown;
      }
      return true;
    }

    // --- survival_counter (응축 반격 — 영웅전) ---
    var cRange = spec.range || 2;
    var cTarget = null;
    var cIsHero = false;
    if (payload && typeof payload.x === 'number' && typeof payload.y === 'number') {
      var cm = getMonsterAt(state, payload.x, payload.y);
      var ch = getHeroAt(state, payload.x, payload.y, hero.id);
      if (cm && chebyshev(hero.x, hero.y, cm.x, cm.y) <= cRange) { cTarget = cm; cIsHero = false; }
      else if (ch && chebyshev(hero.x, hero.y, ch.x, ch.y) <= cRange) { cTarget = ch; cIsHero = true; }
    }
    if (!cTarget && hero.lastAttackerId) {
      var lastAtt = getHeroById(state, hero.lastAttackerId);
      if (lastAtt && lastAtt.alive && chebyshev(hero.x, hero.y, lastAtt.x, lastAtt.y) <= cRange) {
        cTarget = lastAtt; cIsHero = true;
      }
    }
    if (!cTarget) {
      var cNear = collectNearbyHostiles(state, hero, cRange, 1, { forAiPower: !hero.isPlayer });
      if (cNear.length === 0) return false;
      cTarget = cNear[0].entity;
      cIsHero = cNear[0].isHero;
    }

    var spentC = spec.dumpAllEnergy ? energy : Math.min(energy, spec.energyCost || 35);
    hero.survivalEnergy = Math.max(0, energy - spentC);

    var energyBonus = Math.min(24, Math.round(spentC * spec.energyScale));
    var rawCounter = spec.baseDmg + energyBonus;
    if (spec.takenDamageReturnRatio > 0 && safeInt(hero.recentDamageTaken, 0) > 0) {
      rawCounter += Math.min(10, Math.round(hero.recentDamageTaken * spec.takenDamageReturnRatio));
    }
    if (hero.lastAttackerId && cTarget.id === hero.lastAttackerId && spec.attackerBonusMult > 1) {
      rawCounter = Math.round(rawCounter * spec.attackerBonusMult);
    }

    var dCnt = applyEventDamage(state, hero, cTarget, rawCounter, cIsHero, {
      sourceName: '응축 반격',
      armorPierceRatio: hero.buildTier >= 4 ? 0.75 : 0.45,
      heroScale: spec.heroMult || 0.95
    });

    var effC = computeEffectiveStats(state, hero);
    if (hero.buildTier >= 3) hero.armor = Math.min(effC.maxArmor, hero.armor + 3);
    if (spec.dumpAllEnergy && hero.alive) {
      hero.armor = effC.maxArmor;
      hero._shieldBrokenThisTurn = false;
      addKeyword(hero, 'DIVINE_SHIELD');
    }
    if (hero.alive) triggerCursedRelics(state, hero, 'ON_ATTACK', cTarget, cIsHero);

    if (vis || hero.isPlayer || (cIsHero && cTarget.isPlayer)) {
      pushFx(state, {
        kind: 'SURVIVAL_COUNTER',
        tier: hero.buildTier,
        fromX: hero.x,
        fromY: hero.y,
        toX: cTarget.x,
        toY: cTarget.y,
        color: 0x10b981,
        targets: dCnt > 0 ? [{ x: cTarget.x, y: cTarget.y, dmg: dCnt, label: '🛡️ 반격 -' + dCnt }] : []
      });
    }

    hero.actionCooldown = spec.cooldown;
    hero.dashCooldown = spec.cooldown;
    return true;
  }

  function executeTrackAction(state, hero, payload, spec) {
    var range = spec.range || 4;
    var vis = hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y);
    var target = null;
    var targetIsHero = false;

    if (payload && typeof payload.x === 'number' && typeof payload.y === 'number') {
      var tm = getMonsterAt(state, payload.x, payload.y);
      var th = getHeroAt(state, payload.x, payload.y, hero.id);
      if (tm && chebyshev(hero.x, hero.y, tm.x, tm.y) <= range && hasClearLineOfSight(state.grid, hero.x, hero.y, tm.x, tm.y, range)) { target = tm; targetIsHero = false; }
      else if (th && chebyshev(hero.x, hero.y, th.x, th.y) <= range && hasClearLineOfSight(state.grid, hero.x, hero.y, th.x, th.y, range)) { target = th; targetIsHero = true; }
    }
    if (!target) {
      var tNear = collectNearbyHostiles(state, hero, range, 6, { forAiPower: !hero.isPlayer });
      for (var ti = 0; ti < tNear.length; ti++) {
        var candT = tNear[ti].entity;
        if (hasClearLineOfSight(state.grid, hero.x, hero.y, candT.x, candT.y, range)) {
          target = candT; targetIsHero = tNear[ti].isHero; break;
        }
      }
      if (!target) return false;
    }

    var hits = [];
    if (hero.buildId === 'track_chain') {
      var list = [{ entity: target, isHero: targetIsHero }];
      if (spec.multiTargets > 1) {
        var extra = collectNearbyHostiles(state, { id: hero.id, x: target.x, y: target.y, isPlayer: hero.isPlayer, truceTurnsByHero: hero.truceTurnsByHero }, 2, spec.multiTargets, { forAiPower: !hero.isPlayer });
        for (var e = 0; e < extra.length && list.length < spec.multiTargets; e++) {
          if (extra[e].entity.id !== target.id) list.push(extra[e]);
        }
      }
      for (var i = 0; i < list.length; i++) {
        var ent = list[i].entity;
        var isH = list[i].isHero;
        applyMark(state, hero, ent, isH, {
          maxStacks: 1,
          duration: spec.markDuration,
          bonusDmg: spec.markBonusDmg,
          kind: 'CHAIN',
          skipDetonate: true
        });
        var dTc = applyEventDamage(state, hero, ent, spec.castDmg, isH, {
          sourceName: '표식 연쇄',
          armorPierceRatio: 0.7,
          heroScale: spec.heroMult || 0.8,
          skipMarkBonus: true
        });
        if (dTc > 0) hits.push({ x: ent.x, y: ent.y, dmg: dTc, label: '🔮 표식 -' + dTc });
      }
      if (hero.alive) triggerCursedRelics(state, hero, 'ON_ATTACK', target, targetIsHero);
      if (vis || hero.isPlayer) {
        pushFx(state, { kind: 'MARK_CAST', tier: hero.buildTier, fromX: hero.x, fromY: hero.y, color: 0xc084fc, targets: hits });
      }
    } else {
      // track_hunt (집요한 추적)
      applyMark(state, hero, target, targetIsHero, {
        maxStacks: spec.maxStacks || 1,
        duration: spec.markDuration,
        bonusDmg: spec.markBonusPerStack || 5,
        armorShred: spec.armorShredPerStack || 0,
        atkWeaken: spec.atkWeakenPerStack || 0,
        kind: 'HUNT'
      });
      if (targetIsHero ? target.alive : target.hp > 0) {
        var dTh = applyEventDamage(state, hero, target, spec.castDmg, targetIsHero, {
          sourceName: '집요한 추적',
          armorPierceRatio: 0.75,
          heroScale: spec.heroMult || 1.12,
          skipMarkBonus: true
        });
        if (dTh > 0) hits.push({ x: target.x, y: target.y, dmg: dTh, label: '👁️ 추적 -' + dTh });
      }
      if (hero.alive) triggerCursedRelics(state, hero, 'ON_ATTACK', target, targetIsHero);
      if (vis || hero.isPlayer || (targetIsHero && target.isPlayer)) {
        pushFx(state, { kind: 'MARK_CAST', tier: hero.buildTier, fromX: hero.x, fromY: hero.y, color: 0xa855f7, targets: hits });
      }
    }

    hero.actionCooldown = spec.cooldown;
    hero.dashCooldown = spec.cooldown;
    return true;
  }

  function executeArchetypeAction(state, hero, payload) {
    if (!hero || !hero.alive || !hero.buildId || safeInt(hero.buildTier, 0) < 1) return false;
    if (safeInt(hero.actionCooldown, 0) > 0) return false;
    var spec = CT.getBuildTierSpec(hero.buildId, hero.buildTier);
    if (!spec) return false;

    if (hero.archetype === 'STRIKE') return executeStrikeAction(state, hero, payload, spec);
    if (hero.archetype === 'RANGED') return executeRangedAction(state, hero, payload, spec);
    if (hero.archetype === 'SURVIVAL') return executeSurvivalAction(state, hero, payload, spec, false);
    if (hero.archetype === 'TRACK') return executeTrackAction(state, hero, payload, spec);
    return false;
  }

  // ============================================================================
  // 8. 1:1 COMBAT, LEVEL-UP -> 3-CHOICE, THRALL RESURRECTION & NOSFERATU
  // ============================================================================

  function grantXp(state, hero, rawXp) {
    if (!hero || !hero.alive || rawXp <= 0) return;
    var diff = CT.DIFFICULTY_CONFIGS[state.difficulty] || CT.DIFFICULTY_CONFIGS.NORMAL;
    var eff = computeEffectiveStats(state, hero);
    // AI has broader autonomous action throughput; scale AI XP to 0.78x so player stays competitive!
    var baseMult = hero.isPlayer ? diff.xpMult : 0.78;
    var mult = baseMult * (1 + (eff.xpBonusRatio || 0));
    var gain = Math.max(1, Math.round(rawXp * mult));
    hero.xp += gain;
    while (hero.level < 12 && hero.xp >= hero.xpToNext) {
      hero.xp -= hero.xpToNext;
      hero.level += 1;
      hero.xpToNext = Math.round(hero.xpToNext * 1.24 + 14);
      hero.atk += 2;
      hero.maxHp += 8;
      applyEventHeal(state, hero, 12, { isNonCombat: false });
      if (hero.level % 2 === 0) hero.maxArmor = Math.min(20, hero.maxArmor + 1);
      hero.armor = computeEffectiveStats(state, hero).maxArmor;
      if (hero.isPlayer) {
        pushBroadcast(state, 'LEVEL', '⭐ ' + hero.fullName + ' Lv.' + hero.level + ' 달성! (3지선다 성장 선택)');
      }
      queueOrResolveReward(state, hero, 'Lv.' + hero.level + ' 레벨업 보상');
    }
  }

  function advanceHouseKillQuests(state, hero) {
    // Only advance the SINGLE closest Noble House within 22 tiles (prevents 5-house simultaneous snowball!)
    var closest = null;
    var bestD = 23;
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c.isRuined || !c.quest || c.quest.type !== 'SLAY_MONSTERS') continue;
      var d = manhattan(hero.x, hero.y, c.x, c.y);
      if (d < bestD) { bestD = d; closest = c; }
    }
    if (!closest) return;
    var cur = safeInt(closest.quest.progressByHero[hero.id], 0) + 1;
    closest.quest.progressByHero[hero.id] = cur;
    if (cur >= closest.quest.targetCount) {
      closest.quest.progressByHero[hero.id] = 0;
      closest.favorByHero[hero.id] = safeInt(closest.favorByHero[hero.id], 0) + 30;
      hero.questsCompleted += 1;
      grantXp(state, hero, 16);
      checkHouseSuzerain(state, closest, hero);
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

    var thrallHp = Math.max(24, Math.round(fallenHero.maxHp * 0.78));
    var thrallAtk = Math.max(9, Math.round(fallenHero.atk * 0.82));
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
      xpReward: 44,
      castleFrame: 3,
      keywords: ['LIFESTEAL'],
      marksByOwner: {},
      weakenedTurns: 0,
      weakenedAmt: 0,
      armorShredTurns: 0,
      armorShredAmt: 0,
      alive: true
    };
    state.monsters.push(thrall);
    pushBroadcast(
      state,
      'THRALL',
      '🩸👻 [권속 부활!] 탈락한 ' + fallenHero.fullName + '의 시신이 『' + thrall.name + '』이(가) 되어 생존자들을 추격합니다!'
    );
  }

  function applyOnKillBonuses(state, killer, victim) {
    if (!killer || !killer.alive) return;
    // Valentin Bounty Mark check!
    var bMk = getMark(victim, killer.id);
    if (bMk && bMk.isBounty) {
      killer.rerollTokens = Math.min(5, safeInt(killer.rerollTokens, 0) + 1);
      grantXp(state, killer, 25);
      if (killer.isPlayer) {
        pushBroadcast(state, 'RELIC', '📜 [현상수배 처치!] 3지선다 리롤 토큰 +1 & 경험치 +25 획득!');
      }
    }

    if (killer.onKillBuff === 'BLOOD_FURY') {
      applyEventHeal(state, killer, 8, { isNonCombat: false });
    } else if (killer.onKillBuff === 'SHADOW_AMBUSH') {
      grantXp(state, killer, 28);
      applyEventHeal(state, killer, 5, { isNonCombat: false });
    } else if (killer.onKillBuff === 'SOUL_SIPHON') {
      killer.maxHp += 3;
      applyEventHeal(state, killer, 3, { isLifesteal: true });
      gainSurvivalEnergy(state, killer, 18, false);
    }
    killer.onKillBuff = null;
  }

  function handleHeroElimination(state, victim, killer, reason) {
    if (!victim || !victim.alive || victim._deathProcessed) return;
    victim._deathProcessed = true;
    victim.alive = false;
    victim.hp = 0;
    victim.eliminatedTurn = state.turn;
    victim.deathTurn = state.turn;
    var killerLabel = killer ? (killer.fullName + (reason && reason !== killer.fullName ? (' · ' + reason) : '')) : (reason || '독기 침식');
    victim.eliminatedBy = killerLabel;
    victim.killerName = killerLabel;
    if (victim.isPlayer) {
      state.playerDeathBreakdown = Array.isArray(victim.recentDamageSources) ? victim.recentDamageSources.slice(-5) : [];
    }

    for (var ci = 0; ci < state.cityStates.length; ci++) {
      if (state.cityStates[ci].suzerainId === victim.id) {
        state.cityStates[ci].suzerainId = null;
      }
    }

    if (killer && killer.id !== victim.id && killer.alive) {
      killer.heroKills = safeInt(killer.heroKills, 0) + 1;
      var bmXp = (state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.killXpBonus : 0;
      applyOnKillBonuses(state, killer, victim);
      grantXp(state, killer, 60 + victim.level * 14 + bmXp);
      // Hero kill grants 1 immediate 3-choice spoils reward!
      queueOrResolveReward(state, killer, victim.name + ' 격파 전리품');
      victim.cursedRelics = [];
    }

    var aliveNow = getAliveHeroes(state);
    state.aliveCount = aliveNow.length;

    pushBroadcast(
      state,
      'ELIMINATION',
      '💀 [영구 탈락 · 생존 ' + aliveNow.length + '/12] ' + victim.fullName + '이(가) ' + (killer ? killer.fullName : (reason || '독기 침식')) + '에게 쓰러졌습니다!'
    );

    if (!victim.isPlayer) {
      spawnBloodThrallFromHero(state, victim);
    } else {
      state.status = 'PLAYER_DEAD';
      state.pendingRelicChoices = null;
      state.pendingRewardQueue = [];
    }

    checkLastHeroStanding(state);
  }

  function handleMonsterSlain(state, killer, mon) {
    if (!mon || mon.alive === false || mon._deathProcessed) return;
    mon._deathProcessed = true;
    mon.alive = false;
    mon.hp = 0;
    if (!killer || !killer.alive) return;

    applyOnKillBonuses(state, killer, mon);
    grantXp(state, killer, safeInt(mon.xpReward, 25));

    if (mon.category === 'NOSFERATU_BOSS') {
      killer.bossKills = safeInt(killer.bossKills, 0) + 1;
      state.nosferatuStatus = 'SLAIN';
      state.nosferatuSlayerId = killer.id;
      state.telegraphs = [];
      var sb = CT.NOSFERATU_BOSS_CONFIG.supremeBuff;
      killer.sovereignOfBlood = true;
      killer.atk += sb.atkBonus;
      killer.maxHp += sb.maxHpBonus;
      killer.maxArmor = Math.min(22, killer.maxArmor + sb.maxArmorBonus);
      var eff = computeEffectiveStats(state, killer);
      killer.hp = eff.maxHp;
      killer.armor = eff.maxArmor;
      for (var k = 0; k < sb.keywords.length; k++) addKeyword(killer, sb.keywords[k]);
      queueOrResolveReward(state, killer, '진조 노스페라투 토벌 보상');
      pushBroadcast(
        state,
        'HIDDEN_BOSS',
        '🩸👑 [진조 노스페라투 토벌!] ' + killer.fullName + '이(가) 최강 버프 『' + sb.name + '』을 각성했습니다!'
      );
      return;
    }

    if (mon.category === 'THRALL') {
      killer.thrallKills = safeInt(killer.thrallKills, 0) + 1;
      advanceHouseKillQuests(state, killer);
      if (rngNext(state) < 0.45) {
        queueOrResolveReward(state, killer, '혈월 권속 정화 보상');
      }
      if (killer.isPlayer) {
        pushBroadcast(state, 'THRALL', '⚔️ ' + killer.fullName + '이(가) 『' + mon.name + '』을 정화했습니다!');
      }
    } else {
      killer.monsterKills = safeInt(killer.monsterKills, 0) + 1;
      advanceHouseKillQuests(state, killer);
    }
  }

  function resolveSingleStrike(state, atkStats, defEntity, defArmor, defKws, bonusDmg, defIsHero, isPvpDuel) {
    var raw = Math.max(1, atkStats.atk + safeInt(bonusDmg, 0));
    var dmg = isPvpDuel ? Math.max(4, Math.round(raw * 0.66)) : raw;
    var shielded = defKws.indexOf('DIVINE_SHIELD') >= 0 && !defEntity._shieldBrokenThisTurn;
    if (shielded) {
      defEntity._shieldBrokenThisTurn = true;
      if (defIsHero && defEntity.archetype === 'SURVIVAL') {
        var dTpl = CT.getHeroById(defEntity.id);
        var shBonus = (dTpl && dTpl.passive && dTpl.passive.shieldEnergyBonus) ? dTpl.passive.shieldEnergyBonus : 0;
        gainSurvivalEnergy(state, defEntity, 22 + shBonus, false);
      }
      return { hpDamage: 0, armorDamage: 0, shieldBroken: true };
    }
    var pierce = atkStats.keywords.indexOf('PIERCE') >= 0;
    var effArmor = pierce ? Math.floor(defArmor * 0.5) : defArmor;
    var armorAbsorbed = Math.min(effArmor, dmg);
    var hpDmg = Math.max(1, dmg - armorAbsorbed);
    if (isPvpDuel && defIsHero) {
      var dMax = computeEffectiveStats(state, defEntity).maxHp;
      hpDmg = Math.min(hpDmg, Math.max(10, Math.round(dMax * 0.26)));
    }
    defEntity.armor = Math.max(0, safeInt(defEntity.armor, 0) - armorAbsorbed);
    defEntity.hp = Math.max(0, safeInt(defEntity.hp, 0) - hpDmg);
    if (defIsHero) {
      defEntity.recentDamageTaken = Math.min(40, safeInt(defEntity.recentDamageTaken, 0) + hpDmg + armorAbsorbed);
      if (defEntity.archetype === 'SURVIVAL') {
        gainSurvivalEnergy(state, defEntity, (hpDmg + armorAbsorbed) * 2.0, false);
      }
    }
    return { hpDamage: hpDmg, armorDamage: armorAbsorbed, shieldBroken: false };
  }

  function resolveClashHeroVsMonster(state, hero, mon) {
    if (!hero.alive || mon.alive === false || mon.hp <= 0) return;
    var hEff = computeEffectiveStats(state, hero);
    var mMarkDeb = getTotalMarkDebuffs(mon);
    var mAtk = safeInt(mon.atk, 6) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.monsterAtkBonus : 0);
    var mWeak = (mon.weakenedTurns > 0 ? safeInt(mon.weakenedAmt, 2) : 0) + mMarkDeb.atkWeaken;
    if (mWeak > 0) mAtk = Math.max(2, mAtk - mWeak);
    var mArmor = Math.max(0, safeInt(mon.armor, 0) - mMarkDeb.armorShred);
    var mKws = Array.isArray(mon.keywords) ? mon.keywords : [];

    // Mark bonus on bump attack
    var mk = getMark(mon, hero.id);
    var mkBonus = mk ? (safeInt(mk.bonusDmg, 0) * Math.max(1, mk.stacks)) : 0;
    var hTpl = CT.getHeroById(hero.id);
    if (mk && hTpl && hTpl.passive && hTpl.passive.kind === 'SCOUT_MARK') mkBonus += 2;

    var hit1 = resolveSingleStrike(state, hEff, mon, mArmor, mKws, mkBonus, false);
    if (hEff.keywords.indexOf('LIFESTEAL') >= 0 && hit1.hpDamage > 0) {
      var lsHeal = Math.max(2, Math.floor(hit1.hpDamage * 0.4)) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.lifestealBonus : 0);
      applyEventHeal(state, hero, lsHeal, { isLifesteal: true });
    }

    var hit2 = { hpDamage: 0, armorDamage: 0, shieldBroken: false };
    var firstStrikeKilled = mon.hp <= 0 && hEff.keywords.indexOf('FIRST_STRIKE') >= 0;
    if (!firstStrikeKilled && mon.hp > 0) {
      hit2 = resolveSingleStrike(state, { atk: mAtk, keywords: mKws }, hero, safeInt(hero.armor, 0), hEff.keywords, 0, true);
      if (mKws.indexOf('LIFESTEAL') >= 0 && hit2.hpDamage > 0) {
        mon.hp = Math.min(mon.maxHp, mon.hp + Math.max(2, Math.floor(hit2.hpDamage * 0.45)));
      }
    }

    hero.nextAttackBonus = 0;
    hero.nextAttackPierce = false;
    hero.nextAttackFirstStrike = false;

    if (hero.isPlayer || isCellVisibleToPlayer(state, hero.x, hero.y)) {
      setCombatResult(state, {
        turn: state.turn,
        attackerId: hero.id, attackerName: hero.fullName, attackerX: hero.x, attackerY: hero.y,
        defenderId: mon.id, defenderName: mon.name, defenderX: mon.x, defenderY: mon.y,
        attackerStrike: { hpDamage: hit1.hpDamage, armorDamage: hit1.armorDamage, blockedByShield: hit1.shieldBroken },
        defenderStrike: { hpDamage: hit2.hpDamage, armorDamage: hit2.armorDamage, blockedByShield: hit2.shieldBroken },
        attackerHpLost: hit2.hpDamage, defenderHpLost: hit1.hpDamage,
        damageToDefender: hit1.hpDamage, damageToAttacker: hit2.hpDamage,
        attackerAfter: { hp: hero.hp, armor: hero.armor }, defenderAfter: { hp: mon.hp, armor: mon.armor },
        defenderDied: mon.hp <= 0, attackerDied: hero.hp <= 0,
        defenderSlain: mon.hp <= 0, attackerSlain: hero.hp <= 0
      });
    }

    if (hero.hp > 0) {
      triggerCursedRelics(state, hero, 'ON_ATTACK', mon, false);
    }

    if (mon.hp <= 0 && mon.alive !== false) {
      var mx = mon.x, my = mon.y;
      triggerTrackMarkExplosionOnKill(state, hero, mon, false);
      handleMonsterSlain(state, hero, mon);
      if (hero.alive && hero.hp > 0 && !getHeroAt(state, mx, my, hero.id) && !getMonsterAt(state, mx, my)) {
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
    var mMarkDeb = getTotalMarkDebuffs(mon);
    var mAtk = safeInt(mon.atk, 6) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.monsterAtkBonus : 0);
    var mWeak = (mon.weakenedTurns > 0 ? safeInt(mon.weakenedAmt, 2) : 0) + mMarkDeb.atkWeaken;
    if (mWeak > 0) mAtk = Math.max(2, mAtk - mWeak);
    var mKws = Array.isArray(mon.keywords) ? mon.keywords : [];

    var hitM = resolveSingleStrike(state, { atk: mAtk, keywords: mKws }, hero, safeInt(hero.armor, 0), hEff.keywords, 0, true);
    if (mKws.indexOf('LIFESTEAL') >= 0 && hitM.hpDamage > 0) {
      mon.hp = Math.min(mon.maxHp, mon.hp + Math.max(2, Math.floor(hitM.hpDamage * 0.45)));
    }

    var hitH = { hpDamage: 0, armorDamage: 0, shieldBroken: false };
    if (hero.hp > 0) {
      var mArmor = Math.max(0, safeInt(mon.armor, 0) - mMarkDeb.armorShred);
      hitH = resolveSingleStrike(state, hEff, mon, mArmor, mKws, 0, false);
      if (hEff.keywords.indexOf('LIFESTEAL') >= 0 && hitH.hpDamage > 0) {
        var lsHeal = Math.max(2, Math.floor(hitH.hpDamage * 0.4)) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.lifestealBonus : 0);
        applyEventHeal(state, hero, lsHeal, { isLifesteal: true });
      }
    }

    if (hero.isPlayer || isCellVisibleToPlayer(state, mon.x, mon.y)) {
      setCombatResult(state, {
        turn: state.turn,
        attackerId: mon.id, attackerName: mon.name, attackerX: mon.x, attackerY: mon.y,
        defenderId: hero.id, defenderName: hero.fullName, defenderX: hero.x, defenderY: hero.y,
        attackerStrike: { hpDamage: hitM.hpDamage, armorDamage: hitM.armorDamage, blockedByShield: hitM.shieldBroken },
        defenderStrike: { hpDamage: hitH.hpDamage, armorDamage: hitH.armorDamage, blockedByShield: hitH.shieldBroken },
        attackerHpLost: hitH.hpDamage, defenderHpLost: hitM.hpDamage,
        damageToDefender: hitM.hpDamage, damageToAttacker: hitH.hpDamage,
        attackerAfter: { hp: mon.hp, armor: mon.armor }, defenderAfter: { hp: hero.hp, armor: hero.armor },
        defenderDied: hero.hp <= 0, attackerDied: mon.hp <= 0,
        defenderSlain: hero.hp <= 0, attackerSlain: mon.hp <= 0
      });
    }

    if (mon.hp <= 0 && mon.alive !== false) {
      triggerTrackMarkExplosionOnKill(state, hero, mon, false);
      handleMonsterSlain(state, hero, mon);
    }
    if (hero.hp <= 0 && hero.alive) {
      handleHeroElimination(state, hero, null, mon.name);
    }
  }

  function resolveClashHeroVsHero(state, attacker, defender) {
    if (!attacker.alive || !defender.alive) return;
    attacker.truceTurnsByHero[defender.id] = 0;
    defender.truceTurnsByHero[attacker.id] = 0;

    var aEff = computeEffectiveStats(state, attacker);
    var dEff = computeEffectiveStats(state, defender);

    var affA = (Types && Types.getAffinityAdvantage) ? Types.getAffinityAdvantage(attacker.combatRole, defender.combatRole) : 0;
    var affD = (Types && Types.getAffinityAdvantage) ? Types.getAffinityAdvantage(defender.combatRole, attacker.combatRole) : 0;
    var mkA = getMark(defender, attacker.id);
    var mkD = getMark(attacker, defender.id);
    var bonusA = (affA > 0 ? 2 : 0) + (mkA ? safeInt(mkA.bonusDmg, 0) * Math.max(1, mkA.stacks) : 0);
    var bonusD = (affD > 0 ? 2 : 0) + (mkD ? safeInt(mkD.bonusDmg, 0) * Math.max(1, mkD.stacks) : 0);

    defender.lastAttackerId = attacker.id;
    var hit1 = resolveSingleStrike(state, aEff, defender, Math.min(safeInt(defender.armor, 0), dEff.maxArmor), dEff.keywords, bonusA, true, true);
    if (defender.isPlayer && hit1.hpDamage > 0) {
      recordPlayerHit(state, attacker.fullName, '근접 교전', hit1.hpDamage, defender.hp);
    }
    if (aEff.keywords.indexOf('LIFESTEAL') >= 0 && hit1.hpDamage > 0) {
      var lsA = Math.max(2, Math.floor(hit1.hpDamage * 0.4)) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.lifestealBonus : 0);
      applyEventHeal(state, attacker, lsA, { isLifesteal: true });
    }

    var hit2 = { hpDamage: 0, armorDamage: 0, shieldBroken: false };
    var firstStrikeKill = defender.hp <= 0 && aEff.keywords.indexOf('FIRST_STRIKE') >= 0;
    if (!firstStrikeKill && defender.hp > 0) {
      attacker.lastAttackerId = defender.id;
      hit2 = resolveSingleStrike(state, dEff, attacker, Math.min(safeInt(attacker.armor, 0), aEff.maxArmor), aEff.keywords, bonusD, true, true);
      if (attacker.isPlayer && hit2.hpDamage > 0) {
        recordPlayerHit(state, defender.fullName, '반격', hit2.hpDamage, attacker.hp);
      }
      if (dEff.keywords.indexOf('LIFESTEAL') >= 0 && hit2.hpDamage > 0) {
        var lsD = Math.max(2, Math.floor(hit2.hpDamage * 0.4)) + ((state.bloodMoon && state.bloodMoon.active) ? CT.BLOOD_MOON_CONFIG.lifestealBonus : 0);
        applyEventHeal(state, defender, lsD, { isLifesteal: true });
      }
    }

    attacker.nextAttackBonus = 0;
    attacker.nextAttackPierce = false;
    attacker.nextAttackFirstStrike = false;

    if (attacker.isPlayer || defender.isPlayer || isCellVisibleToPlayer(state, attacker.x, attacker.y)) {
      setCombatResult(state, {
        turn: state.turn,
        attackerId: attacker.id, attackerName: attacker.fullName, attackerX: attacker.x, attackerY: attacker.y,
        defenderId: defender.id, defenderName: defender.fullName, defenderX: defender.x, defenderY: defender.y,
        attackerStrike: { hpDamage: hit1.hpDamage, armorDamage: hit1.armorDamage, blockedByShield: hit1.shieldBroken, affinityAdvantage: affA > 0 },
        defenderStrike: { hpDamage: hit2.hpDamage, armorDamage: hit2.armorDamage, blockedByShield: hit2.shieldBroken, affinityAdvantage: affD > 0 },
        attackerHpLost: hit2.hpDamage, defenderHpLost: hit1.hpDamage,
        damageToDefender: hit1.hpDamage, damageToAttacker: hit2.hpDamage,
        attackerAfter: { hp: attacker.hp, armor: attacker.armor }, defenderAfter: { hp: defender.hp, armor: defender.armor },
        defenderDied: defender.hp <= 0, attackerDied: attacker.hp <= 0,
        defenderSlain: defender.hp <= 0, attackerSlain: attacker.hp <= 0
      });
    }

    // Dead hero must NOT fire follow-up relic attacks!
    if (attacker.hp > 0 && attacker.alive) {
      triggerCursedRelics(state, attacker, 'ON_ATTACK', defender, true);
    }
    if (defender.hp > 0 && defender.alive) {
      triggerCursedRelics(state, defender, 'ON_ATTACK', attacker, true);
    }

    if (defender.hp <= 0 && defender.alive) {
      triggerTrackMarkExplosionOnKill(state, attacker, defender, true);
      handleHeroElimination(state, defender, attacker, attacker.fullName);
    }
    if (attacker.hp <= 0 && attacker.alive) {
      triggerTrackMarkExplosionOnKill(state, defender, attacker, true);
      handleHeroElimination(state, attacker, defender, defender.fullName);
    }
  }

  // ============================================================================
  // 9. TILE ENTRY, 12 HERO POWERS, NOBLE HOUSES (NO GOLD) & ENCOUNTERS
  // ============================================================================

  function handleTileEntry(state, hero) {
    if (!hero || !hero.alive) return;
    var cell = state.grid[hero.y][hero.x];
    if (!cell) return;

    if (cell.tileId === TT.CURSED_SHRINE && !cell.shrineClaimed) {
      cell.shrineClaimed = true;
      hero.shrinesClaimed += 1;
      grantXp(state, hero, 24);
      queueOrResolveReward(state, hero, '저주 성물 제단');
    } else if (cell.tileId === TT.HOLY_FOUNTAIN && cell.springCooldown <= 0) {
      cell.springCooldown = CT.WORLD_CONFIG.healingFountainCooldown;
      var eff = computeEffectiveStats(state, hero);
      var heal = Math.max(8, Math.round(eff.maxHp * CT.WORLD_CONFIG.healingFountainRatio));
      applyEventHeal(state, hero, heal, { isNonCombat: true });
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

    if (p.id === 'SILVER_BOLT' || p.id === 'ARCANE_BOLT' || p.id === 'DREAD_CHARGE' || p.id === 'DARK_SURGE' || p.id === 'HAWKEYE_SHOT' || p.id === 'ROYAL_DECREE') {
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
        hero.nextAttackBonus += 2;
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

      if (p.id === 'ROYAL_DECREE') {
        applyEventHeal(state, hero, 4, { isNonCombat: false });
        hero.armor = eff.maxArmor;
        if (target) {
          applyMark(state, hero, target, targetIsHero, {
            maxStacks: hero.buildId === 'track_hunt' && hero.buildTier >= 3 ? 3 : 1,
            duration: 5,
            bonusDmg: 5,
            isBounty: true,
            kind: 'BOUNTY'
          });
          if (hero.isPlayer || isCellVisibleToPlayer(state, target.x, target.y)) {
            pushFx(state, { kind: 'MARK_CAST', tier: hero.buildTier || 1, fromX: hero.x, fromY: hero.y, color: 0xfacc15, targets: [{ x: target.x, y: target.y, dmg: 0, label: '📜 현상수배!' }] });
          }
        } else {
          hero.nextAttackBonus += 3;
        }
        return true;
      }

      if (target) {
        var bonus = 2;
        var pierceRatio = 0.7;
        if (p.id === 'SILVER_BOLT') {
          hero.nextAttackPierce = true;
          if (!targetIsHero && (target.isVampire || target.category === 'THRALL' || target.isBoss)) bonus += 6;
          if (targetIsHero && target.sovereignOfBlood) bonus += 6;
        } else if (p.id === 'ARCANE_BOLT') {
          bonus = 3;
          pierceRatio = 1.0;
        } else if (p.id === 'HAWKEYE_SHOT') {
          bonus = 1;
          applyMark(state, hero, target, targetIsHero, {
            maxStacks: hero.buildId === 'track_hunt' && hero.buildTier >= 3 ? 3 : 1,
            duration: 5,
            bonusDmg: 5,
            kind: 'SCOUT'
          });
        } else if (p.id === 'DREAD_CHARGE') {
          applyMark(state, hero, target, targetIsHero, {
            maxStacks: hero.buildId === 'track_hunt' && hero.buildTier >= 3 ? 3 : 1,
            duration: 4,
            bonusDmg: 4,
            dreadWeaken: 4,
            kind: 'DREAD'
          });
        } else if (p.id === 'DARK_SURGE') {
          applyMark(state, hero, target, targetIsHero, {
            maxStacks: hero.buildId === 'track_hunt' && hero.buildTier >= 3 ? 3 : 1,
            duration: 4,
            bonusDmg: 4,
            curseDot: 4,
            kind: 'CURSE'
          });
        }

        var dmg = Math.max(4, eff.atk + bonus);
        if (!hero.isPlayer && targetIsHero && target.isPlayer) {
          var absorbed = Math.floor(safeInt(target.armor, 0) * 0.5);
          dmg = clamp(Math.round(dmg * 0.65) - absorbed, 4, 14);
        }

        var dealt = applyEventDamage(state, hero, target, dmg, targetIsHero, {
          sourceName: p.name,
          armorPierceRatio: pierceRatio
        });

        if (p.id === 'DREAD_CHARGE' && (targetIsHero ? target.alive : target.hp > 0)) {
          target.weakenedTurns = Math.max(safeInt(target.weakenedTurns, 0), 2);
          target.weakenedAmt = Math.max(safeInt(target.weakenedAmt, 0), 4);
        }

        if (hero.isPlayer || (targetIsHero && target.isPlayer) || isCellVisibleToPlayer(state, hero.x, hero.y)) {
          var pLabel = (targetIsHero && target.isPlayer) ? ('✨ ' + p.name + ' -' + dealt) : ('-' + dealt);
          pushFx(state, { kind: 'VOID_CHAIN', fromX: hero.x, fromY: hero.y, targets: [{ x: target.x, y: target.y, dmg: dealt, label: pLabel }], color: p.id === 'SILVER_BOLT' ? 0xe2e8f0 : 0xc084fc });
        }
      } else {
        hero.nextAttackBonus += 3;
        hero.nextAttackPierce = true;
      }
      return true;
    }

    // Self-buff Hero Powers
    if (p.id === 'DIVINE_AEGIS') {
      applyEventHeal(state, hero, 5, { isNonCombat: false });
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
    } else if (p.id === 'SOUL_SIPHON') {
      hero.nextAttackBonus += 4;
      hero.onKillBuff = 'SOUL_SIPHON';
    } else if (p.id === 'GOLDEN_ELIXIR') {
      // Orbis (Survival): zero gold! Heals HP + Armor (feeds Survival Energy) + permanent growth every 2 casts
      applyEventHeal(state, hero, 8, { isNonCombat: false });
      hero.armor = Math.min(eff.maxArmor, hero.armor + 4);
      gainSurvivalEnergy(state, hero, 10, false);
      hero.elixirStacks = safeInt(hero.elixirStacks, 0) + 1;
      if (hero.elixirStacks % 2 === 0) {
        hero.atk += 1;
        hero.maxHp += 4;
        hero.hp = Math.min(computeEffectiveStats(state, hero).maxHp, hero.hp + 4);
        hero.elixirEnergyBonusPct = Math.min(75, safeInt(hero.elixirEnergyBonusPct, 0) + 15);
        if (hero.isPlayer) {
          pushBroadcast(state, 'LEVEL', '⚗️ [비약 누적 각성!] 오르비스 영구 공+1 · 최대 HP+4 · 에너지 효율 +15%!');
        }
      }
    } else if (p.id === 'HOLY_BLESSING') {
      applyEventHeal(state, hero, 9, { isNonCombat: false });
      hero._shieldBrokenThisTurn = false;
      addKeyword(hero, 'DIVINE_SHIELD');
      hero.nextAttackBonus += 3;
      hero.nextAttackPierce = true;
    }
    return true;
  }

  function handleCityAction(state, hero, payload) {
    var city = getCityById(state, payload && payload.cityId);
    if (!city || !hero || !hero.alive || city.isRuined) return false;
    var sub = payload.subAction;

    if (sub === 'HEAL' || sub === 'REST') {
      var cdLeft = safeInt(city.healCooldownByHero && city.healCooldownByHero[hero.id], 0);
      if (cdLeft > 0) return false;
      var eff = computeEffectiveStats(state, hero);
      applyEventHeal(state, hero, eff.maxHp, { isNonCombat: true });
      hero.armor = eff.maxArmor;
      city.healCooldownByHero[hero.id] = city.suzerainId === hero.id
        ? CT.WORLD_CONFIG.houseSuzerainHealCooldown
        : CT.WORLD_CONFIG.houseHealCooldown;
      return true;
    }

    if (sub === 'SUPPLY_POTION' || sub === 'BUY_POTION') {
      var pCdLeft = safeInt(city.potionCooldownByHero && city.potionCooldownByHero[hero.id], 0);
      if (pCdLeft > 0 || hero.potions >= hero.maxPotions) return false;
      hero.potions += 1;
      city.potionCooldownByHero[hero.id] = CT.WORLD_CONFIG.housePotionCooldown;
      return true;
    }

    if (sub === 'PLUNDER' || sub === 'PLUNDER_CITY') {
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
        marksByOwner: {},
        x: city.x,
        y: city.y,
        category: 'GUARD',
        xpReward: 50,
        alive: true
      };
      resolveClashHeroVsMonster(state, hero, guardClone);
      if (hero.alive && guardClone.hp <= 0) {
        city.isRuined = true;
        city.ruinedTurnsLeft = 25;
        city.suzerainId = null;
        state.grid[city.y][city.x].tileId = TT.RUINED_HOUSE;
        hero.plunders += 1;
        hero.notoriety += 2;
        queueOrResolveReward(state, hero, city.shortName + ' 성관 약탈 전리품');
        pushBroadcast(state, 'PLUNDER', '🔥 [혈족 성관 약탈!] ' + hero.fullName + '이(가) 『' + city.name + '』을 정복하고 성장 보상을 탈취했습니다!');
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
    } else if (choice === 'TRUCE' || choice === 'TRUCE_ALLY') {
      player.truceTurnsByHero[rival.id] = 12;
      rival.truceTurnsByHero[player.id] = 12;
      player.truces[rival.id] = 12;
      rival.truces[player.id] = 12;
      pushBroadcast(state, 'DIPLOMACY', '🤝 ' + player.fullName + '과(와) ' + rival.fullName + '이(가) 12턴간 성채 임시 혈맹을 맺었습니다.');
    } else if (choice === 'TRADE') {
      // Zero-gold supply exchange
      if (player.potions < player.maxPotions) {
        player.potions += 1;
      } else {
        applyEventHeal(state, player, 10, { isNonCombat: true });
      }
      player.truceTurnsByHero[rival.id] = 5;
      rival.truceTurnsByHero[player.id] = 5;
      player.truces[rival.id] = 5;
      rival.truces[player.id] = 5;
    } else if (choice === 'SHARE_MAPS' || choice === 'SHARE_MAP') {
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
      player.truceTurnsByHero[rival.id] = 2;
      rival.truceTurnsByHero[player.id] = 2;
      player.truces[rival.id] = 2;
      rival.truces[player.id] = 2;
    }
    return true;
  }

  // ============================================================================
  // 10. WORLD SIMULATION: AI RIVALS (WITH ARCHETYPE ACTIONS!), MONSTERS, ZONES
  // ============================================================================

  function stepToward(state, entity, tx, ty, canAttackHero, isMonster, monOcc) {
    var best = null;
    var bestScore = 99999;
    for (var i = 0; i < 4; i++) {
      var nx = entity.x + DIRS4[i].dx;
      var ny = entity.y + DIRS4[i].dy;
      if (!isPassable(state.grid, nx, ny)) continue;
      if (isMonster) {
        if (monOcc ? monOcc[(ny << 6) | nx] : getMonsterAt(state, nx, ny)) continue;
      }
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
      applyEventHeal(state, hero, 16, { isNonCombat: false });
      return;
    }

    // 2. Escape Poison Cloud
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
        } else {
          hero.x = stepIn.x; hero.y = stepIn.y;
          handleTileEntry(state, hero);
        }
        triggerCursedRelics(state, hero, 'ON_ACTION', null, false);
        return;
      }
    }

    // 3. Use Archetype Active Action [F] if off cooldown and valid target in range!
    if (hero.buildId && safeInt(hero.actionCooldown, 0) <= 0) {
      var bSpec = CT.getBuildTierSpec(hero.buildId, hero.buildTier);
      var aRange = bSpec ? (bSpec.range || bSpec.radius || 2) : 2;
      var aiTargets = collectNearbyHostiles(state, hero, aRange, 2, { forAiPower: true });
      var shouldCastArchetype = aiTargets.length > 0;
      if (hero.archetype === 'SURVIVAL' && safeInt(hero.survivalEnergy, 0) < 25) shouldCastArchetype = false;
      if (shouldCastArchetype) {
        var primaryT = aiTargets[0].entity;
        var castOk = executeArchetypeAction(state, hero, {
          x: primaryT.x,
          y: primaryT.y,
          dx: clamp(primaryT.x - hero.x, -1, 1),
          dy: clamp(primaryT.y - hero.y, -1, 1)
        });
        if (castOk) {
          triggerCursedRelics(state, hero, 'ON_ACTION', null, false);
          return;
        }
      }
    }

    // 4. Use Hero Power if ready
    var hostilesNear = collectNearbyHostiles(state, hero, 3, 1, { forAiPower: true });
    if (hero.powerCooldown <= 0 && (hostilesNear.length > 0 || hero.hp < eff.maxHp * 0.65)) {
      var tgt = hostilesNear.length > 0 ? hostilesNear[0].entity : null;
      executeHeroPower(state, hero, tgt ? { x: tgt.x, y: tgt.y } : null);
      return;
    }

    // 5. Direct adjacent clash
    for (var d4 = 0; d4 < 4; d4++) {
      var ax = hero.x + DIRS4[d4].dx;
      var ay = hero.y + DIRS4[d4].dy;
      var adjHero = getHeroAt(state, ax, ay, hero.id);
      if (adjHero && safeInt(hero.truceTurnsByHero[adjHero.id], 0) <= 0) {
        if (adjHero.isPlayer) {
          if (state.turn < 20) continue;
          if (!state.activeEncounter && state.turn < 95 && hero.aiPersonality !== 'RAIDER') {
            state.activeEncounter = { rivalId: hero.id, rivalName: hero.fullName, turn: state.turn };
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

    // 6. Noble House interaction (Zero Gold: Rest / Supply / Plunder)
    var curCell = state.grid[hero.y][hero.x];
    if (curCell && curCell.cityId) {
      var city = getCityById(state, curCell.cityId);
      if (city && !city.isRuined) {
        if (hero.hp < eff.maxHp * 0.7 && safeInt(city.healCooldownByHero[hero.id], 0) <= 0) {
          handleCityAction(state, hero, { cityId: city.id, subAction: 'REST' });
          return;
        }
        if (hero.potions < hero.maxPotions && safeInt(city.potionCooldownByHero[hero.id], 0) <= 0) {
          handleCityAction(state, hero, { cityId: city.id, subAction: 'SUPPLY_POTION' });
          return;
        }
        if (hero.aiPersonality === 'RAIDER' && hero.hp > eff.maxHp * 0.7 && hero.level >= 3) {
          handleCityAction(state, hero, { cityId: city.id, subAction: 'PLUNDER' });
          return;
        }
      }
    }

    // 7. Pick strategic goal using CACHED POI arrays (O(18) instead of O(4096)!)
    var goal = null;
    var bestG = 999;

    if (hero.hp < eff.maxHp * 0.55 && Array.isArray(state.fountainTiles)) {
      for (var fi = 0; fi < state.fountainTiles.length; fi++) {
        var ft = state.fountainTiles[fi];
        var fCell = state.grid[ft.y][ft.x];
        if (fCell.springCooldown <= 0 && chebyshev(ft.x, ft.y, CX, CY) <= state.bloodMist.safeRadius) {
          var df = manhattan(hero.x, hero.y, ft.x, ft.y);
          if (df < bestG) { bestG = df; goal = ft; }
        }
      }
    }

    if (!goal && Array.isArray(state.shrineTiles)) {
      for (var si = 0; si < state.shrineTiles.length; si++) {
        var st = state.shrineTiles[si];
        var sCell = state.grid[st.y][st.x];
        if (!sCell.shrineClaimed && chebyshev(st.x, st.y, CX, CY) <= state.bloodMist.safeRadius) {
          var ds = manhattan(hero.x, hero.y, st.x, st.y);
          if (ds < bestG && ds <= 6) { bestG = ds; goal = st; }
        }
      }
    }

    if (!goal && state.turn >= 55) {
      var huntRange = state.turn >= 115 ? W : (hero.aiPersonality === 'RAIDER' || hero.aiPersonality === 'SLAYER' ? 14 : 8);
      for (var oh = 0; oh < state.heroes.length; oh++) {
        var o = state.heroes[oh];
        if (!o.alive || o.id === hero.id) continue;
        if (safeInt(hero.truceTurnsByHero[o.id], 0) > 0) continue;
        var dh = manhattan(hero.x, hero.y, o.x, o.y);
        if (dh <= huntRange && dh < bestG) { bestG = dh; goal = { x: o.x, y: o.y }; }
      }
    }

    if (!goal) {
      for (var mi = 0; mi < state.monsters.length; mi++) {
        var m = state.monsters[mi];
        if (m.alive === false || m.hp <= 0) continue;
        if (m.category === 'NOSFERATU_BOSS' && hero.level < 4) continue;
        var dm = manhattan(hero.x, hero.y, m.x, m.y);
        if (dm <= 6 && dm < bestG) { bestG = dm; goal = { x: m.x, y: m.y }; }
      }
    }

    if (!goal) {
      if (state.turn < 55) {
        var hx = safeInt(hero.homeX, hero.x);
        var hy = safeInt(hero.homeY, hero.y);
        var patrolAngle = ((state.turn * 0.35) + (hero.id.charCodeAt(0) * 0.7)) % (Math.PI * 2);
        goal = {
          x: clamp(Math.round(hx + Math.cos(patrolAngle) * 7), 2, W - 3),
          y: clamp(Math.round(hy + Math.sin(patrolAngle) * 7), 2, H - 3)
        };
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
      } else {
        hero.x = nxt.x; hero.y = nxt.y;
        handleTileEntry(state, hero);
      }
      triggerCursedRelics(state, hero, 'ON_ACTION', null, false);
    }
  }

  function tickMarksOnEntity(state, entity, isHero) {
    if (!entity || !entity.marksByOwner) return;
    var marks = entity.marksByOwner;
    for (var ownerId in marks) {
      if (!Object.prototype.hasOwnProperty.call(marks, ownerId)) continue;
      var mk = marks[ownerId];
      if (!mk) continue;
      if (safeInt(mk.curseDot, 0) > 0 && (isHero ? entity.alive : (entity.alive !== false && entity.hp > 0))) {
        var owner = getHeroById(state, ownerId);
        if (owner && owner.alive) {
          applyEventDamage(state, owner, entity, mk.curseDot, isHero, {
            sourceName: '저주 표식',
            armorPierceRatio: 1.0,
            heroScale: 0.75,
            skipMarkBonus: true,
            isChainEvent: true,
            quietBroadcast: true
          });
        }
      }
      mk.turnsLeft -= 1;
      if (mk.turnsLeft <= 0) delete marks[ownerId];
    }
  }

  function runMonstersAndBossTurn(state) {
    // 1. Resolve Nosferatu telegraphs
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
              h.recentDamageTaken = Math.min(40, safeInt(h.recentDamageTaken, 0) + tdmg);
              if (h.archetype === 'SURVIVAL') gainSurvivalEnergy(state, h, tdmg * 2.5, false);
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

    // 2. Active Monsters, Thralls & Nosferatu (O(1) spatial occupancy map for 215+ monsters!)
    var monOcc = new Uint8Array(W * H);
    for (var om = 0; om < state.monsters.length; om++) {
      var m0 = state.monsters[om];
      if (m0 && m0.alive !== false && m0.hp > 0) monOcc[(m0.y << 6) | m0.x] = 1;
    }
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m.alive === false || m.hp <= 0) continue;
      tickMarksOnEntity(state, m, false);
      if (m.alive === false || m.hp <= 0) {
        monOcc[(m.y << 6) | m.x] = 0;
        continue;
      }

      if (m.weakenedTurns > 0) m.weakenedTurns -= 1;
      if (m.armorShredTurns > 0) m.armorShredTurns -= 1;
      m._shieldBrokenThisTurn = false;
      m.armor = m.maxArmor;

      var chaseR = m.category === 'THRALL' ? 6 : (m.category === 'NOSFERATU_BOSS' ? 5 : 3);
      var bestH = null;
      var bestD = 999;
      for (var j = 0; j < state.heroes.length; j++) {
        var h2 = state.heroes[j];
        if (!h2.alive) continue;
        var d = chebyshev(m.x, m.y, h2.x, h2.y);
        if (d <= chaseR && d < bestD) { bestD = d; bestH = h2; }
      }
      if (!bestH) continue;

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
        resolveMonsterAttackHero(state, m, bestH);
        if (m.alive === false || m.hp <= 0) monOcc[(m.y << 6) | m.x] = 0;
      } else {
        var mv = stepToward(state, m, bestH.x, bestH.y, false, true, monOcc);
        if (mv && !monOcc[(mv.y << 6) | mv.x] && !getHeroAt(state, mv.x, mv.y, null)) {
          monOcc[(m.y << 6) | m.x] = 0;
          m.x = mv.x;
          m.y = mv.y;
          monOcc[(m.y << 6) | m.x] = 1;
        }
      }
    }
  }

  function advanceWorldTurn(state) {
    if (state.status !== 'PLAYING' && state.status !== 'PLAYER_DEAD') return;

    // 1. AI Rivals
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (!h.alive || h.isPlayer) continue;
      runAiHeroTurn(state, h);
      if (state.status === 'VICTORY') return;
    }

    // 2. Monsters, Thralls & Nosferatu
    runMonstersAndBossTurn(state);
    if (state.status === 'VICTORY') return;

    // 3. Turn-end Common Relics + Survival Lv.5 Auto Shockwave (at 100 energy)
    for (var g = 0; g < state.heroes.length; g++) {
      var hg = state.heroes[g];
      if (!hg.alive) continue;
      triggerCursedRelics(state, hg, 'TURN_END', null, false);
      if (hg.alive && hg.buildId === 'survival_shockwave' && safeInt(hg.buildTier, 0) >= 5 && safeInt(hg.survivalEnergy, 0) >= CT.WORLD_CONFIG.maxSurvivalEnergy) {
        var nearAuto = collectNearbyHostiles(state, hg, 3, 1, { excludePlayerPassive: !hg.isPlayer });
        if (nearAuto.length > 0) {
          executeSurvivalAction(state, hg, null, CT.getBuildTierSpec('survival_shockwave', 5), true);
        }
      }
    }

    // 4. Advance Turn Counter
    state.turn += 1;

    // 5. Poison Cloud Update & Damage (no text slop!)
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

    if (curPhaseObj.damagePerTurn > 0) {
      for (var mh = 0; mh < state.heroes.length; mh++) {
        var heroM = state.heroes[mh];
        if (!heroM.alive) continue;
        if (chebyshev(heroM.x, heroM.y, CX, CY) > curPhaseObj.safeRadius) {
          heroM.hp = Math.max(0, heroM.hp - curPhaseObj.damagePerTurn);
          if (heroM.isPlayer) {
            pushFx(state, { kind: 'BLOOD_MIST', x: heroM.x, y: heroM.y, targets: [{ x: heroM.x, y: heroM.y, dmg: curPhaseObj.damagePerTurn, label: '☠️ -' + curPhaseObj.damagePerTurn }], color: 0x84cc16 });
          }
          if (heroM.hp <= 0) handleHeroElimination(state, heroM, null, '독기 침식');
        }
      }
    }

    // 6. Blood Moon Frenzy
    var bmActive = CT.isBloodMoonActive(state.turn);
    var bmNext = Math.ceil((state.turn + 1) / CT.BLOOD_MOON_CONFIG.intervalTurns) * CT.BLOOD_MOON_CONFIG.intervalTurns;
    var bmWarn = !bmActive && (bmNext - state.turn) <= CT.BLOOD_MOON_CONFIG.warnBeforeTurns && (bmNext - state.turn) > 0;
    if (bmActive && !state.bloodMoon.active) {
      pushBroadcast(state, 'BLOOD_MOON', '🩸 붉은 달이 성채 위로 떠올랐습니다.');
    }
    var bmTurnsLeft = bmActive ? (CT.BLOOD_MOON_CONFIG.durationTurns - ((state.turn - CT.BLOOD_MOON_CONFIG.intervalTurns) % CT.BLOOD_MOON_CONFIG.intervalTurns)) : 0;
    state.bloodMoon = { active: bmActive, turnsLeft: bmTurnsLeft, nextTurn: bmNext, warningActive: bmWarn };

    // 7. Nosferatu Spawn
    var nCfg = CT.NOSFERATU_BOSS_CONFIG;
    if (state.nosferatuStatus === 'DORMANT' && state.turn >= nCfg.warnTurn && state.turn < nCfg.spawnTurn) {
      state.nosferatuStatus = 'WARNING';
    } else if ((state.nosferatuStatus === 'DORMANT' || state.nosferatuStatus === 'WARNING') && state.turn >= nCfg.spawnTurn) {
      var nSpot = findFreeNearbyTile(state, CX, CY) || { x: CX, y: CY };
      state.nosferatuStatus = 'ACTIVE';
      state.nosferatuPos = { x: nSpot.x, y: nSpot.y };
      var diffN = CT.DIFFICULTY_CONFIGS[state.difficulty] || CT.DIFFICULTY_CONFIGS.NORMAL;
      state.monsters.push({
        id: nCfg.id, templateId: 'nosferatu', name: nCfg.name,
        category: 'NOSFERATU_BOSS', isVampire: true, isBoss: true,
        x: nSpot.x, y: nSpot.y,
        atk: Math.round(nCfg.atk * diffN.bossStatScale),
        hp: Math.round(nCfg.maxHp * diffN.bossStatScale),
        maxHp: Math.round(nCfg.maxHp * diffN.bossStatScale),
        armor: nCfg.maxArmor, maxArmor: nCfg.maxArmor,
        xpReward: nCfg.xpReward, extFrame: nCfg.extFrame,
        keywords: nCfg.keywords.slice(),
        marksByOwner: {}, weakenedTurns: 0, weakenedAmt: 0, armorShredTurns: 0, armorShredAmt: 0,
        alive: true
      });
      pushBroadcast(state, 'HIDDEN_BOSS', '🦇 중앙 알현실에서 『' + nCfg.name + '』이 깨어났습니다.');
    }

    // 7.5 Periodic Hack-and-Slash Pack Respawn inside Safe Zone (every 5 turns, rich density!)
    if (state.turn % 5 === 0) {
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
      var areaRatio = Math.max(0.16, (safeR * safeR) / (32 * 32));
      var targetWild = clamp(Math.round(215 * areaRatio), 28, 215);
      var toSpawn = Math.min(24, targetWild - livingWildCount);
      if (toSpawn > 0) {
        var diffR = CT.DIFFICULTY_CONFIGS[state.difficulty] || CT.DIFFICULTY_CONFIGS.NORMAL;
        var minC = Math.max(1, CX - safeR), maxC = Math.min(W - 2, CX + safeR);
        var minR = Math.max(1, CY - safeR), maxR = Math.min(H - 2, CY + safeR);
        var playerR = getPlayer(state);
        var spawned = 0;
        for (var att = 0; att < toSpawn * 16 && spawned < toSpawn; att++) {
          var rx, ry;
          // 35% of wave spawns in player's outer approach ring (dist 6..10) so packs flow toward player!
          if (playerR && playerR.alive && att < toSpawn * 5) {
            rx = clamp(playerR.x + rngInt(state, -10, 10), minC, maxC);
            ry = clamp(playerR.y + rngInt(state, -10, 10), minR, maxR);
            var dp = chebyshev(rx, ry, playerR.x, playerR.y);
            if (dp < 6 || dp > 10) continue;
          } else {
            rx = rngInt(state, minC, maxC);
            ry = rngInt(state, minR, maxR);
          }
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
          spawned += 1;
          state.monsters.push({
            id: 'cmon_r_' + state.turn + '_' + spawned,
            templateId: rTpl.id, name: rTpl.name,
            category: rCell.tileId === TT.VAMPIRE_DEN ? 'DEN' : 'WILD',
            isVampire: Boolean(rTpl.isVampire), isBoss: false,
            x: rx, y: ry,
            atk: Math.max(4, Math.round(rTpl.atk * diffR.monsterStatScale)),
            hp: Math.max(10, Math.round(rTpl.maxHp * diffR.monsterStatScale)),
            maxHp: Math.max(10, Math.round(rTpl.maxHp * diffR.monsterStatScale)),
            armor: rTpl.maxArmor || 0, maxArmor: rTpl.maxArmor || 0,
            xpReward: rTpl.xp, castleFrame: rTpl.castleFrame,
            keywords: Array.isArray(rTpl.keywords) ? rTpl.keywords.slice() : [],
            marksByOwner: {}, weakenedTurns: 0, weakenedAmt: 0, armorShredTurns: 0, armorShredAmt: 0,
            alive: true
          });
        }
      }
    }

    // 8. Tick cooldowns, fountains (via cache!), house cooldowns, marks, survival non-combat window
    if (Array.isArray(state.fountainTiles)) {
      for (var ftIdx = 0; ftIdx < state.fountainTiles.length; ftIdx++) {
        var fPos = state.fountainTiles[ftIdx];
        if (state.grid[fPos.y][fPos.x].springCooldown > 0) state.grid[fPos.y][fPos.x].springCooldown -= 1;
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
      var hKeys = Object.keys(c.healCooldownByHero || {});
      for (var hk = 0; hk < hKeys.length; hk++) {
        if (c.healCooldownByHero[hKeys[hk]] > 0) c.healCooldownByHero[hKeys[hk]] -= 1;
      }
      var pKeys = Object.keys(c.potionCooldownByHero || {});
      for (var pk = 0; pk < pKeys.length; pk++) {
        if (c.potionCooldownByHero[pKeys[pk]] > 0) c.potionCooldownByHero[pKeys[pk]] -= 1;
      }
    }
    for (var th = 0; th < state.heroes.length; th++) {
      var hh = state.heroes[th];
      if (!hh.alive) continue;
      tickMarksOnEntity(state, hh, true);
      if (!hh.alive) continue;

      var effT = computeEffectiveStats(state, hh);
      hh.armor = effT.maxArmor;
      hh._shieldBrokenThisTurn = false;
      hh.recentDamageTaken = Math.floor(safeInt(hh.recentDamageTaken, 0) * 0.5);
      if (hh.powerCooldown > 0) hh.powerCooldown -= 1;
      if (hh.actionCooldown > 0) hh.actionCooldown -= 1;
      hh.dashCooldown = hh.actionCooldown;
      if (hh.weakenedTurns > 0) hh.weakenedTurns -= 1;
      if (hh.armorShredTurns > 0) hh.armorShredTurns -= 1;

      hh.nonCombatWindowTick = safeInt(hh.nonCombatWindowTick, 0) + 1;
      if (hh.nonCombatWindowTick >= 3) {
        hh.nonCombatWindowTick = 0;
        hh.nonCombatEnergyWindow = 0;
      }

      var tKeys = Object.keys(hh.truceTurnsByHero || {});
      for (var tk = 0; tk < tKeys.length; tk++) {
        if (hh.truceTurnsByHero[tKeys[tk]] > 0) hh.truceTurnsByHero[tKeys[tk]] -= 1;
        if (hh.truces) hh.truces[tKeys[tk]] = hh.truceTurnsByHero[tKeys[tk]];
      }

      for (var sc = 0; sc < state.cityStates.length; sc++) {
        var scity = state.cityStates[sc];
        if (scity.suzerainId === hh.id && !scity.isRuined && scity.suzerainBonus && scity.suzerainBonus.regen) {
          applyEventHeal(state, hh, scity.suzerainBonus.regen, { isNonCombat: true });
        }
      }
      updateHeroScore(state, hh);
    }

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
        heroId: champ.id, heroName: champ.fullName, isPlayer: champ.isPlayer,
        victoryType: 'LAST_HERO_STANDING', turn: state.turn,
        score: champ.score, heroKills: champ.heroKills,
        buildId: champ.buildId, buildName: champ.buildName, buildTier: champ.buildTier,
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
        heroId: lastStanding.id, heroName: lastStanding.fullName, isPlayer: lastStanding.isPlayer,
        victoryType: 'LAST_HERO_STANDING', turn: state.turn,
        score: lastStanding.score, heroKills: lastStanding.heroKills,
        buildId: lastStanding.buildId, buildName: lastStanding.buildName, buildTier: lastStanding.buildTier,
        sovereignOfBlood: Boolean(lastStanding.sovereignOfBlood),
        reason: '🩸 최후까지 버틴 영웅으로 기록되었습니다.'
      };
      if (state.status === 'PLAYING') state.status = 'VICTORY';
      return true;
    }
    if (state.turn >= state.maxTurns) {
      alive.sort(function (a, b) { return (b.heroKills - a.heroKills) || (b.score - a.score); });
      var top = alive[0];
      state.winner = {
        heroId: top.id, heroName: top.fullName, isPlayer: top.isPlayer,
        victoryType: 'SCORE_DECISION', turn: state.turn,
        score: top.score, heroKills: top.heroKills,
        buildId: top.buildId, buildName: top.buildName, buildTier: top.buildTier,
        sovereignOfBlood: Boolean(top.sovereignOfBlood),
        reason: '🌕 결전 종료 시 최다 처치·위업 점수로 노스페라투성의 패자가 되었습니다!'
      };
      if (state.status === 'PLAYING') state.status = 'VICTORY';
      return true;
    }
    return false;
  }

  // ============================================================================
  // 11. AUTO-EXPLORE & POST-MORTEM CHRONICLE
  // ============================================================================

  function findAutoExploreStep(state, player) {
    if (Array.isArray(state.pendingRelicChoices) && state.pendingRelicChoices.length > 0) {
      return { stop: 'REWARD_CHOICE_PENDING' };
    }
    var eff = computeEffectiveStats(state, player);
    if (player.hp <= eff.maxHp * 0.38) return { stop: 'LOW_HP' };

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
    while (!state.winner && state.turn < state.maxTurns && guard < 340) {
      guard += 1;
      resetTurnBudget(state);
      var beforeLen = state.broadcasts.length;
      advanceWorldTurn(state);
      for (var i = beforeLen; i < state.broadcasts.length; i++) {
        var b = state.broadcasts[i];
        if (b.category === 'ELIMINATION' || b.category === 'HIDDEN_BOSS' || b.category === 'THRALL' || b.category === 'RELIC') {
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
    var pHeroPm = getPlayer(state);
    state.postMortemChronicle = {
      startTurn: startTurn,
      endTurn: state.turn,
      winner: state.winner,
      playerEpitaph: pHeroPm ? {
        fullName: pHeroPm.fullName,
        className: pHeroPm.className,
        deathTurn: pHeroPm.eliminatedTurn || state.turn,
        killerName: pHeroPm.eliminatedBy || '독기 침식',
        levelReached: pHeroPm.level,
        heroKills: safeInt(pHeroPm.heroKills, 0),
        bossKills: safeInt(pHeroPm.bossKills, 0),
        summaryText: (pHeroPm.eliminatedBy || '전투') + '에게 패배',
        deathBreakdown: Array.isArray(state.playerDeathBreakdown) ? state.playerDeathBreakdown.slice() : []
      } : null,
      events: events.slice(0, 40),
      aftermathEvents: events.slice(0, 40).map(function (ev) { return { turn: ev.turn, category: ev.category, message: ev.text, text: ev.text }; }),
      finalStandings: standings.map(function (h, idx) {
        return {
          rank: idx + 1, heroId: h.id, id: h.id, fullName: h.fullName, name: h.fullName,
          isPlayer: h.isPlayer, alive: h.alive, eliminatedTurn: h.eliminatedTurn, eliminatedBy: h.eliminatedBy,
          heroKills: h.heroKills, buildName: h.buildName, buildTier: h.buildTier,
          relicCount: Array.isArray(h.cursedRelics) ? h.cursedRelics.length : 0,
          sovereignOfBlood: Boolean(h.sovereignOfBlood), score: h.score
        };
      }),
      standings: standings.map(function (h, idx) {
        return {
          rank: idx + 1, id: h.id, name: h.fullName, isPlayer: h.isPlayer,
          alive: h.alive, eliminatedTurn: h.eliminatedTurn, eliminatedBy: h.eliminatedBy,
          heroKills: h.heroKills, buildName: h.buildName, buildTier: h.buildTier,
          sovereignOfBlood: Boolean(h.sovereignOfBlood), score: h.score
        };
      })
    };
    return state;
  }

  // ============================================================================
  // 12. MAIN DETERMINISTIC DISPATCH REDUCER
  // ============================================================================

  function dispatch(prevState, action) {
    if (!prevState || !action) return prevState;
    if (action.type === 'SIMULATE_POST_MORTEM') {
      return simulatePostMortem(prevState);
    }

    var state = cloneState(prevState);
    resetTurnBudget(state);
    state.lastCombatResult = null;
    state.lastCastleFx = [];
    state.lastTurnPlayerHits = [];
    state.autoExploreStopReason = null;

    if (state.status !== 'PLAYING') return state;
    var player = getPlayer(state);
    if (!player || !player.alive) return state;

    var payload = action.payload || {};

    // --- 3-Choice Reward Resolution (Zero turn cost, blocks other actions until resolved!) ---
    if (action.type === 'CHOOSE_RELIC') {
      if (!Array.isArray(state.pendingRelicChoices) || state.pendingRelicChoices.length === 0) return prevState;
      var choiceId = payload.choiceId || payload.relicId || action.choiceId || action.relicId;
      var chosen = null;
      for (var ci = 0; ci < state.pendingRelicChoices.length; ci++) {
        if (state.pendingRelicChoices[ci].id === choiceId || state.pendingRelicChoices[ci].relicId === choiceId || state.pendingRelicChoices[ci].buildId === choiceId) {
          chosen = state.pendingRelicChoices[ci];
          break;
        }
      }
      if (!chosen) return prevState;
      applyStage3Choice(state, player, chosen, state.pendingRewardSource || '성장 보상');
      player.rewardChoicesResolved = safeInt(player.rewardChoicesResolved, 0) + 1;
      if (Array.isArray(state.pendingRewardQueue) && state.pendingRewardQueue.length > 0) {
        state.pendingRewardQueue.shift();
      }
      popNextPlayerReward(state);
      updateHeroScore(state, player);
      recomputeFog(state);
      return state;
    }

    if (action.type === 'REROLL_RELIC_CHOICES') {
      if (!Array.isArray(state.pendingRelicChoices) || state.pendingRelicChoices.length === 0) return prevState;
      if (!player.buildId || safeInt(player.rerollTokens, 0) <= 0) return prevState;
      player.rerollTokens -= 1;
      if (Array.isArray(state.pendingRewardQueue) && state.pendingRewardQueue.length > 0) {
        state.pendingRewardQueue[0].rerollsUsed = safeInt(state.pendingRewardQueue[0].rerollsUsed, 0) + 1;
      }
      popNextPlayerReward(state);
      return state;
    }

    // Block normal turn actions while a 3-choice reward modal is pending (prevents skip/duplicate!)
    if (Array.isArray(state.pendingRelicChoices) && state.pendingRelicChoices.length > 0) {
      if (action.type === 'AUTO_EXPLORE_STEP') {
        state.autoExploreStopReason = 'REWARD_CHOICE_PENDING';
        return state;
      }
      return prevState;
    }

    var consumedTurn = false;

    if (action.type === 'AUTO_EXPLORE_STEP') {
      var step = findAutoExploreStep(state, player);
      if (step.stop) {
        state.autoExploreStopReason = step.stop;
        return state;
      }
      action = { type: 'MOVE', payload: { dx: step.dx, dy: step.dy } };
      payload = action.payload;
    }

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
        player.lastMoveDx = dx;
        player.lastMoveDy = dy;
        var targetHero = getHeroAt(state, nx, ny, player.id);
        var targetMon = getMonsterAt(state, nx, ny);
        if (targetHero) {
          if (safeInt(player.truceTurnsByHero[targetHero.id], 0) <= 0 && !payload.forceDuel && state.turn < 130 && rngNext(state) < 0.4) {
            state.activeEncounter = { rivalId: targetHero.id, rivalName: targetHero.fullName, turn: state.turn };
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
      applyEventHeal(state, player, rHeal, { isNonCombat: true });
      player.armor = effR.maxArmor;
      consumedTurn = true;
    } else if (action.type === 'USE_POTION') {
      if (player.potions > 0) {
        var effPot = computeEffectiveStats(state, player);
        var potAmt = Math.max(24, Math.round(effPot.maxHp * 0.34));
        player.potions -= 1;
        applyEventHeal(state, player, potAmt, { isNonCombat: false });
        consumedTurn = true;
      }
    } else if (action.type === 'USE_HERO_POWER') {
      var pxP = payload.x !== undefined ? payload.x : action.targetX;
      var pyP = payload.y !== undefined ? payload.y : action.targetY;
      consumedTurn = executeHeroPower(state, player, { x: pxP, y: pyP });
    } else if (action.type === 'USE_ARCHETYPE_ACTION' || action.type === 'DASH_PURSUIT') {
      var atx = payload.x !== undefined ? payload.x : action.targetX;
      var aty = payload.y !== undefined ? payload.y : action.targetY;
      var adx = payload.dx !== undefined ? payload.dx : action.dx;
      var ady = payload.dy !== undefined ? payload.dy : action.dy;
      consumedTurn = executeArchetypeAction(state, player, { x: atx, y: aty, dx: adx, dy: ady });
      if (consumedTurn) triggerCursedRelics(state, player, 'ON_ACTION', null, false);
    } else if (action.type === 'CITY_ACTION' || action.type === 'INTERACT_CITY') {
      consumedTurn = handleCityAction(state, player, {
        cityId: payload.cityId || action.cityId,
        subAction: payload.subAction || action.subAction
      });
    }

    if (consumedTurn) {
      if (state.status === 'PLAYING') {
        advanceWorldTurn(state);
      }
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
    findDashTargets: findArchetypeTargets,
    findArchetypeTargets: findArchetypeTargets,
    rollStage3Choices: rollStage3Choices,
    computeEffectiveStats: computeEffectiveStats
  });
});
