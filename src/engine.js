/**
 * Other Heroes (그 외의 영웅들) — Pure Deterministic Turn-Based Continent Engine (`src/engine.js`)
 *
 * Zero-CORS UMD Reducer:
 *   - Node.js: `module.exports = OtherHeroesEngine`
 *   - Browser: `root.OtherHeroesEngine`
 *
 * Strict Purity Guarantees:
 *   - Zero DOM / Renderer / Built-in non-seeded random dependencies.
 *   - 100% deterministic given `(seed, actions)` or injected `rng` function.
 *   - NaN-proof & bounds-clamped across all state transitions.
 */
(function (root, factory) {
  var types = (typeof module === 'object' && module.exports)
    ? require('./types.js')
    : (root && root.OtherHeroesTypes);
  var api = factory(types);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (Types) {
  'use strict';

  if (!Types) {
    throw new Error('OtherHeroesTypes must be loaded before OtherHeroesEngine.');
  }

  var W = Types.WORLD_CONFIG.width;
  var H = Types.WORLD_CONFIG.height;
  var GRID_SIZE = W * H;

  // ============================================================================
  // 1. ZERO-ALLOCATION DETERMINISTIC BFS SCRATCH BUFFERS
  // ============================================================================

  var bfsQueue = new Int16Array(GRID_SIZE);
  var bfsParent = new Int16Array(GRID_SIZE);
  var bfsDist = new Int16Array(GRID_SIZE);
  var bfsVisited = new Int32Array(GRID_SIZE);
  var bfsStamp = 1;

  function nextBfsStamp() {
    bfsStamp += 1;
    if (bfsStamp >= 2147483000) {
      bfsVisited.fill(0);
      bfsStamp = 1;
    }
    return bfsStamp;
  }

  // ============================================================================
  // 2. DETERMINISTIC PRNG STREAM WRAPPER
  // ============================================================================

  function hashSeedInt(seed) {
    var s = 0;
    if (typeof seed === 'string') {
      for (var i = 0; i < seed.length; i++) {
        s = (Math.imul(31, s) + seed.charCodeAt(i)) | 0;
      }
    } else {
      s = Types.safeInt(seed, 123456789);
    }
    if (s === 0) s = 0x6d2b79f5;
    return s >>> 0;
  }

  function stepRngState(rngState) {
    var st = (Types.safeInt(rngState, 0x6d2b79f5) + 0x6d2b79f5) | 0;
    var t = Math.imul(st ^ (st >>> 15), 1 | st);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    var val = ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    return { nextState: st >>> 0, value: val };
  }

  function createTurnRng(stateObj, externalRng) {
    return function nextRand() {
      var step = stepRngState(stateObj.rngState);
      stateObj.rngState = step.nextState;
      if (typeof externalRng === 'function') {
        var ext = externalRng();
        if (typeof ext === 'number' && Number.isFinite(ext)) {
          if (ext <= 0) return 0;
          if (ext >= 1) return 0.999999999;
          return ext;
        }
      }
      return step.value;
    };
  }

  function randInt(rng, minIncl, maxIncl) {
    var lo = Types.safeInt(minIncl, 0);
    var hi = Types.safeInt(maxIncl, lo);
    if (hi <= lo) return lo;
    return lo + Math.floor(rng() * (hi - lo + 1));
  }

  function shuffleInPlace(arr, rng) {
    for (var i = arr.length - 1; i > 0; i--) {
      var j = Math.floor(rng() * (i + 1));
      var tmp = arr[i];
      arr[i] = arr[j];
      arr[j] = tmp;
    }
    return arr;
  }

  // ============================================================================
  // 3. FAST COPY-ON-WRITE IMMUTABLE STATE CLONING
  // ============================================================================

  function cloneMapObject(obj) {
    if (!obj) return {};
    var out = {};
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i++) {
      out[keys[i]] = obj[keys[i]];
    }
    return out;
  }

  function cloneHero(h) {
    return {
      id: h.id,
      entityType: 'HERO',
      type: 'HERO',
      isHero: true,
      classId: h.classId,
      name: h.name,
      title: h.title,
      fullName: h.fullName,
      className: h.className,
      isPlayer: Boolean(h.isPlayer),
      alive: Boolean(h.alive),
      spriteFrame: h.spriteFrame,
      combatRole: h.combatRole,
      aiPersonality: h.aiPersonality,
      preferredVictory: h.preferredVictory,
      x: h.x,
      y: h.y,
      spawnX: h.spawnX !== undefined ? h.spawnX : h.x,
      spawnY: h.spawnY !== undefined ? h.spawnY : h.y,
      level: h.level,
      xp: h.xp,
      classBaseAtk: h.classBaseAtk,
      classBaseMaxArmor: h.classBaseMaxArmor,
      classBaseMaxHp: h.classBaseMaxHp,
      permAtkBonus: Number.isFinite(Number(h.permAtkBonus)) ? Math.max(0, Number(h.permAtkBonus)) : 0,
      permHpBonus: Types.safeInt(h.permHpBonus, 0),
      atk: h.atk,
      armor: h.armor,
      maxArmor: h.maxArmor,
      lastCombatTurn: Types.safeInt(h.lastCombatTurn, -9999),
      hp: h.hp,
      maxHp: h.maxHp,
      shield: Boolean(h.shield),
      innateKeywords: Array.isArray(h.innateKeywords) ? h.innateKeywords.slice() : [],
      keywords: Array.isArray(h.keywords) ? h.keywords.slice() : [],
      visionRadius: Types.safeInt(h.visionRadius, 4),
      gold: h.gold,
      potions: h.potions,
      notoriety: h.notoriety,
      equipments: Array.isArray(h.equipments) ? h.equipments.slice() : [],
      equippedGear: h.equippedGear || null,
      spiritRelics: Array.isArray(h.spiritRelics) ? h.spiritRelics.slice() : [],
      relicCatchupAtk: Types.safeInt(h.relicCatchupAtk, 0),
      relicCatchupMaxHp: Types.safeInt(h.relicCatchupMaxHp, 0),
      hasRelicAura: Boolean(h.hasRelicAura),
      heroPower: h.heroPower,
      powerCooldown: h.powerCooldown,
      dashCooldown: Types.safeInt(h.dashCooldown, 0),
      teleportScrolls: h.teleportScrolls !== undefined ? Math.max(0, Types.safeInt(h.teleportScrolls, 0)) : 1,
      teleportCooldown: Types.safeInt(h.teleportCooldown, 0),
      escapeGraceTurns: Types.safeInt(h.escapeGraceTurns, 0),
      teleportPendingTurns: Types.safeInt(h.teleportPendingTurns, 0),
      tempBuff: h.tempBuff
        ? {
            id: h.tempBuff.id,
            atk: h.tempBuff.atk,
            keywords: Array.isArray(h.tempBuff.keywords) ? h.tempBuff.keywords.slice() : [],
            turnsLeft: h.tempBuff.turnsLeft,
            bonusGoldOnKill: Types.safeInt(h.tempBuff.bonusGoldOnKill, 0),
            permHpOnKill: Types.safeInt(h.tempBuff.permHpOnKill, 0),
            killHeal: Types.safeInt(h.tempBuff.killHeal, 0)
          }
        : null,
      shopDiscountBuff: h.shopDiscountBuff
        ? { ratio: h.shopDiscountBuff.ratio, turnsLeft: h.shopDiscountBuff.turnsLeft }
        : null,
      truces: cloneMapObject(h.truces),
      allyBonds: cloneMapObject(h.allyBonds),
      encounterCooldowns: cloneMapObject(h.encounterCooldowns),
      relicParts: Array.isArray(h.relicParts) ? h.relicParts.slice() : [],
      pentagonForged: Boolean(h.pentagonForged),
      coalitionPact: h.coalitionPact ? cloneMapObject(h.coalitionPact) : null,
      coalitionCooldowns: cloneMapObject(h.coalitionCooldowns),
      dragonSoulTurns: Types.safeInt(h.dragonSoulTurns, 0),
      freeMoveUsedThisTurn: Boolean(h.freeMoveUsedThisTurn),
      raidSlayerCount: Types.safeInt(h.raidSlayerCount, 0),
      hiddenBossKills: Types.safeInt(h.hiddenBossKills, 0),
      coronationTurns: h.coronationTurns,
      ascensionTurns: Types.safeInt(h.ascensionTurns, 0),
      suzerainCount: Types.safeInt(h.suzerainCount, 0),
      heroKills: h.heroKills,
      bossKills: h.bossKills,
      monstersSlain: h.monstersSlain,
      shrinesLooted: h.shrinesLooted,
      questsCompleted: h.questsCompleted,
      citiesPlundered: Types.safeInt(h.citiesPlundered, 0),
      subjugationProof: Types.safeInt(h.subjugationProof, 0),
      bountyProof: Types.safeInt(h.bountyProof, 0),
      exploredRatio: h.exploredRatio,
      knownCoords: Array.isArray(h.knownCoords) ? h.knownCoords.slice() : [],
      autoExploreNotifiedPois: cloneMapObject(h.autoExploreNotifiedPois),
      lastPingTarget: h.lastPingTarget ? { x: h.lastPingTarget.x, y: h.lastPingTarget.y, label: h.lastPingTarget.label } : null,
      deathTurn: h.deathTurn,
      killerName: h.killerName
    };
  }

  function cloneMonster(m) {
    return {
      id: m.id,
      entityType: 'MONSTER',
      type: 'MONSTER',
      isMonster: true,
      templateId: m.templateId,
      name: m.name,
      tier: m.tier,
      spriteFrame: m.spriteFrame,
      category: m.category,
      footprintWidth: Types.safeInt(m.footprintWidth, m.category === 'CENTRAL_RAID' ? Types.CENTRAL_RAID_CONFIG.footprintWidth : 1),
      footprintHeight: Types.safeInt(m.footprintHeight, m.category === 'CENTRAL_RAID' ? Types.CENTRAL_RAID_CONFIG.footprintHeight : 1),
      anchoredAtCenter: Boolean(m.anchoredAtCenter || m.category === 'CENTRAL_RAID'),
      x: m.x,
      y: m.y,
      atk: m.atk,
      armor: m.armor,
      maxArmor: m.maxArmor,
      lastCombatTurn: Types.safeInt(m.lastCombatTurn, -9999),
      hp: m.hp,
      maxHp: m.maxHp,
      shield: Boolean(m.shield),
      keywords: Array.isArray(m.keywords) ? m.keywords.slice() : [],
      goldReward: m.goldReward,
      xpReward: m.xpReward,
      gearDropChance: m.gearDropChance,
      plunderNotoriety: Types.safeInt(m.plunderNotoriety, 0),
      spiritRelicId: m.spiritRelicId || null,
      cityId: m.cityId || null,
      lastAttackedTurn: Types.safeInt(m.lastAttackedTurn, 0)
    };
  }

  function cloneCity(c) {
    return {
      id: c.id,
      entityType: 'CITY',
      type: c.type,
      name: c.name,
      tileId: c.tileId,
      originalTileId: c.originalTileId !== undefined ? c.originalTileId : c.tileId,
      bannerColor: c.bannerColor,
      suzerainBonus: c.suzerainBonus,
      relicPart: c.relicPart || null,
      x: c.x,
      y: c.y,
      favorByHero: cloneMapObject(c.favorByHero),
      suzerainId: c.suzerainId || null,
      isRuined: Boolean(c.isRuined),
      isClosed: Boolean(c.isClosed),
      isImperialCabinet: Boolean(c.isImperialCabinet),
      imperialRelicClaimedBy: cloneMapObject(c.imperialRelicClaimedBy),
      ruinedTurnsLeft: Types.safeInt(c.ruinedTurnsLeft, 0),
      shopGearId: c.shopGearId || 'iron_sword',
      quest: c.quest
        ? {
            type: c.quest.type,
            name: c.quest.name,
            favorGain: c.quest.favorGain,
            xpGain: c.quest.xpGain,
            goldCost: Types.safeInt(c.quest.goldCost, 0),
            targetHeroId: c.quest.targetHeroId || null
          }
        : null,
      guard: c.guard ? cloneMonster(c.guard) : null
    };
  }

  function cloneState(state) {
    var nextGrid = new Array(state.height);
    for (var y = 0; y < state.height; y++) {
      nextGrid[y] = state.grid[y];
    }
    return {
      seed: state.seed,
      difficulty: state.difficulty || 'NORMAL',
      rngState: Types.safeInt(state.rngState, 0x6d2b79f5) >>> 0,
      nextEntitySeq: Types.safeInt(state.nextEntitySeq, 1000),
      turn: state.turn,
      maxTurns: state.maxTurns,
      status: state.status,
      continuedAfterVictory: Boolean(state.continuedAfterVictory),
      lateGamePhase: Boolean(state.lateGamePhase),
      imperialCabinetOpened: Boolean(state.imperialCabinetOpened),
      centralSanctuarySealed: Boolean(state.centralSanctuarySealed),
      width: state.width,
      height: state.height,
      passableTileCount: Types.safeInt(state.passableTileCount, 900),
      grid: nextGrid,
      _clonedRows: {},
      _clonedCells: {},
      playerId: state.playerId,
      heroes: state.heroes.map(cloneHero),
      monsters: state.monsters.map(cloneMonster),
      cityStates: state.cityStates.map(cloneCity),
      worldRelics: state.worldRelics.map(function (r) {
        return {
          id: r.id,
          relicId: r.relicId || r.id,
          name: r.name,
          x: r.x,
          y: r.y,
          source: r.source,
          descentTurn: Types.safeInt(r.descentTurn, 0),
          spriteFrame: r.spriteFrame,
          revealedToAll: Boolean(r.revealedToAll)
        };
      }),
      vanishedRelics: state.vanishedRelics.slice(),
      remoteHumanHeroIds: Array.isArray(state.remoteHumanHeroIds) ? state.remoteHumanHeroIds.slice() : [],
      broadcasts: state.broadcasts.slice(),
      activeEncounter: state.activeEncounter ? cloneMapObject(state.activeEncounter) : null,
      activeCoalitionOffer: state.activeCoalitionOffer ? cloneMapObject(state.activeCoalitionOffer) : null,
      lastCoalitionResult: state.lastCoalitionResult ? cloneMapObject(state.lastCoalitionResult) : null,
      playerCoalitionOfferCooldown: Types.safeInt(state.playerCoalitionOfferCooldown, 0),
      centralRaid: state.centralRaid
        ? {
            status: state.centralRaid.status || 'DORMANT',
            telegraph: state.centralRaid.telegraph
              ? Object.assign({}, state.centralRaid.telegraph, {
                  tiles: Array.isArray(state.centralRaid.telegraph.tiles)
                    ? state.centralRaid.telegraph.tiles.map(function (t) { return { x: t.x, y: t.y }; })
                    : []
                })
              : null,
            lastEvent: state.centralRaid.lastEvent ? cloneMapObject(state.centralRaid.lastEvent) : null,
            cycleStep: Types.safeInt(state.centralRaid.cycleStep, 0),
            restingTurn: state.centralRaid.restingTurn || null,
            slayerId: state.centralRaid.slayerId || null,
            slayerName: state.centralRaid.slayerName || null,
            slainTurn: state.centralRaid.slainTurn || null,
            deathX: state.centralRaid.deathX !== undefined ? state.centralRaid.deathX : 17,
            deathY: state.centralRaid.deathY !== undefined ? state.centralRaid.deathY : 17
          }
        : { status: 'DORMANT', telegraph: null, lastEvent: null, cycleStep: 0, slayerId: null, slayerName: null, slainTurn: null, deathX: 17, deathY: 17 },
      hiddenChallenge: state.hiddenChallenge
        ? {
            status: state.hiddenChallenge.status || 'DORMANT',
            bossId: state.hiddenChallenge.bossId || null,
            x: state.hiddenChallenge.x !== undefined ? state.hiddenChallenge.x : null,
            y: state.hiddenChallenge.y !== undefined ? state.hiddenChallenge.y : null,
            turnSpawned: state.hiddenChallenge.turnSpawned || null,
            slainTurn: state.hiddenChallenge.slainTurn || null,
            slayerId: state.hiddenChallenge.slayerId || null,
            slayerName: state.hiddenChallenge.slayerName || null,
            lastEvent: state.hiddenChallenge.lastEvent ? cloneMapObject(state.hiddenChallenge.lastEvent) : null
          }
        : { status: 'DORMANT', bossId: null, x: null, y: null, turnSpawned: null, slainTurn: null, slayerId: null, slayerName: null, lastEvent: null },
      autoExploreStopReason: state.autoExploreStopReason || null,
      autoExploreGoal: state.autoExploreGoal || null,
      lastAutoPos: state.lastAutoPos ? { x: state.lastAutoPos.x, y: state.lastAutoPos.y } : null,
      lastCombatResult: state.lastCombatResult || null,
      winner: state.winner || null,
      postMortemChronicle: state.postMortemChronicle || null
    };
  }

  function mutateTile(state, x, y) {
    if (!Types.inBounds(x, y, state.width, state.height)) return null;
    var key = y * state.width + x;
    if (state._clonedCells && state._clonedCells[key]) {
      return state.grid[y][x];
    }
    if (state._clonedRows && !state._clonedRows[y]) {
      state.grid[y] = state.grid[y].slice();
      state._clonedRows[y] = true;
    }
    var src = state.grid[y][x];
    var copy = {
      x: src.x,
      y: src.y,
      tileId: src.tileId,
      fog: src.fog,
      trace: src.trace,
      hasTombstone: Boolean(src.hasTombstone),
      springCooldown: Types.safeInt(src.springCooldown, 0),
      cityId: src.cityId || null,
      spiritRelicId: src.spiritRelicId || null
    };
    state.grid[y][x] = copy;
    if (state._clonedCells) {
      state._clonedCells[key] = true;
    }
    return copy;
  }

  function finalizeClonedState(state) {
    if (state._clonedRows) delete state._clonedRows;
    if (state._clonedCells) delete state._clonedCells;
    return state;
  }

  // ============================================================================
  // 4. PUBLIC QUERY HELPERS (UI & QA CONTRACT)
  // ============================================================================

  function getHeroById(state, id) {
    if (!state || !Array.isArray(state.heroes) || !id) return null;
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i].id === id) return state.heroes[i];
    }
    return null;
  }

  function getPlayer(state) {
    if (!state) return null;
    return getHeroById(state, state.playerId);
  }

  function getTileAt(state, x, y) {
    if (!state || !Array.isArray(state.grid)) return null;
    if (!Types.inBounds(x, y, state.width, state.height)) return null;
    return state.grid[y][x];
  }

  function getCityAt(state, x, y) {
    if (!state || !Array.isArray(state.cityStates)) return null;
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c.x === x && c.y === y) return c;
    }
    return null;
  }

  function getWorldRelicAt(state, x, y) {
    if (!state || !Array.isArray(state.worldRelics)) return null;
    for (var i = 0; i < state.worldRelics.length; i++) {
      var r = state.worldRelics[i];
      if (r.x === x && r.y === y) return r;
    }
    return null;
  }

  function getLivingHeroAt(state, x, y, excludeHeroId) {
    if (!state || !Array.isArray(state.heroes)) return null;
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (h.alive && h.x === x && h.y === y && h.id !== excludeHeroId) {
        return h;
      }
    }
    return null;
  }

  function getMonsterAt(state, x, y) {
    if (!state || !Array.isArray(state.monsters)) return null;
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m && m.hp > 0 && Types.monsterOccupiesTile(m, x, y)) return m;
    }
    return null;
  }

  function getEntityAt(state, x, y) {
    if (!state || !Types.inBounds(x, y, state.width, state.height)) return null;
    var hero = getLivingHeroAt(state, x, y, null);
    if (hero) return hero;
    var monster = getMonsterAt(state, x, y);
    if (monster) return monster;
    return null;
  }

  function getAdjacentCity(state, heroOrId) {
    if (!state || !Array.isArray(state.cityStates)) return null;
    var hero = typeof heroOrId === 'string' ? getHeroById(state, heroOrId) : heroOrId;
    if (!hero) hero = getPlayer(state);
    if (!hero) return null;

    var bestCity = null;
    var bestDist = 999;
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c.isRuined || c.isClosed) continue;
      var mDist = Types.manhattanDist(hero.x, hero.y, c.x, c.y);
      if (mDist <= 1 && mDist < bestDist) {
        bestDist = mDist;
        bestCity = c;
      }
    }
    if (bestCity) return bestCity;

    // Fallback diagonal adjacency
    for (var j = 0; j < state.cityStates.length; j++) {
      var c2 = state.cityStates[j];
      if (c2.isRuined || c2.isClosed) continue;
      if (Types.chebyshevDist(hero.x, hero.y, c2.x, c2.y) <= 1) {
        return c2;
      }
    }
    return null;
  }

  function getCombatPreview(state, attackerIdOrEntity, defenderEntityOrId) {
    if (!state) return null;
    var attacker = typeof attackerIdOrEntity === 'string'
      ? getHeroById(state, attackerIdOrEntity)
      : attackerIdOrEntity;
    if (!attacker) attacker = getPlayer(state);
    if (!attacker) return null;

    var defender = defenderEntityOrId;
    if (typeof defenderEntityOrId === 'string') {
      defender = getHeroById(state, defenderEntityOrId);
      if (!defender && Array.isArray(state.monsters)) {
        for (var i = 0; i < state.monsters.length; i++) {
          if (state.monsters[i].id === defenderEntityOrId) {
            defender = state.monsters[i];
            break;
          }
        }
      }
    } else if (defender && defender.entityType === 'CITY' && defender.guard) {
      defender = defender.guard;
    }
    if (!defender) return null;

    var assistHero = getCoalitionAssistHero(state, attacker, defender);
    var preview = Types.previewClash(attacker, defender, { assistHero: assistHero });
    var dmgPerTurn = preview.attackerStrike ? Math.max(1, preview.attackerStrike.hpDamage + preview.attackerStrike.armorDamage) : Math.max(1, attacker.atk);
    var defTotalPool = Math.max(1, Types.safeInt(defender.hp, 1) + Types.safeInt(defender.armor, 0));
    var estTurns = preview.defenderAfter.died ? 1 : Math.max(2, Math.ceil(defTotalPool / Math.max(1, preview.attackerStrike ? preview.attackerStrike.hpDamage || 1 : 1)));

    return {
      isHeroVsHero: preview.isHeroVsHero,
      attackerStrike: preview.attackerStrike,
      defenderStrike: preview.defenderStrike,
      assistStrike: preview.assistStrike || null,
      attackerAfter: preview.attackerAfter,
      defenderAfter: preview.defenderAfter,
      expectedDamageTaken: preview.attackerAfter.hpLost,
      expectedDamageDealt: preview.defenderAfter.hpLost,
      canOneShot: preview.defenderAfter.died,
      wouldDie: preview.attackerAfter.died,
      estimatedTurnsToKill: Math.min(99, estTurns),
      summaryPower: dmgPerTurn
    };
  }

  function findArcaneBoltTargets(state, hero) {
    var targets = [];
    if (!state || !hero || !hero.alive) return targets;
    var range = Types.safeInt(hero.heroPower && hero.heroPower.range, 3);

    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m.hp <= 0) continue;
      if (Types.manhattanDistToEntity(hero.x, hero.y, m) <= range) {
        var mVisible = !hero.isPlayer || m.category === 'CENTRAL_RAID' || state.grid[m.y][m.x].fog === Types.FOG_STATES.VISIBLE;
        if (mVisible) {
          targets.push(m);
        }
      }
    }

    for (var j = 0; j < state.heroes.length; j++) {
      var other = state.heroes[j];
      if (!other.alive || other.id === hero.id) continue;
      if (hero.truces && hero.truces[other.id] > 0) continue;
      if (Types.manhattanDist(hero.x, hero.y, other.x, other.y) <= range) {
        if (!hero.isPlayer || state.grid[other.y][other.x].fog === Types.FOG_STATES.VISIBLE || other.hasRelicAura || Types.safeInt(other.ascensionTurns, 0) > 0) {
          targets.push(other);
        }
      }
    }
    return targets;
  }

  function isPursuitExtendedTarget(target) {
    if (!target || !target.isHero || !target.alive) return false;
    var wounded = target.hp <= Math.floor(target.maxHp * 0.5);
    var wanted = Types.safeInt(target.notoriety, 0) >= 100;
    var relicAura = Boolean(target.hasRelicAura);
    var ascending = Types.safeInt(target.ascensionTurns, 0) > 0;
    return wounded || wanted || relicAura || ascending;
  }

  function findDashTargets(state, heroOrId) {
    var targets = [];
    var hero = typeof heroOrId === 'string' ? getHeroById(state, heroOrId) : heroOrId;
    if (!state || !hero || !hero.alive) return targets;
    var cfg = Types.WORLD_CONFIG.dashConfig || { baseRange: 2, pursuitRange: 3 };
    var baseRange = Types.safeInt(cfg.baseRange, 2);
    var pursuitRange = Types.safeInt(cfg.pursuitRange, 3);

    for (var j = 0; j < state.heroes.length; j++) {
      var other = state.heroes[j];
      if (!other.alive || other.id === hero.id) continue;
      if (hero.truces && hero.truces[other.id] > 0) continue;
      if (Types.safeInt(other.escapeGraceTurns, 0) > 0) continue;
      var dH = Types.manhattanDist(hero.x, hero.y, other.x, other.y);
      var extended = isPursuitExtendedTarget(other);
      var maxDist = extended ? pursuitRange : baseRange;
      if (dH < 1 || dH > maxDist) continue;
      if (hero.isPlayer) {
        var hFog = state.grid[other.y][other.x].fog;
        if (hFog !== Types.FOG_STATES.VISIBLE && !other.hasRelicAura && Types.safeInt(other.ascensionTurns, 0) <= 0) continue;
      }
      var landing = findDashLandingTile(state, hero, other.x, other.y, maxDist);
      if (!landing) continue;
      var reason = Types.safeInt(other.ascensionTurns, 0) > 0 ? '영물 각성 저지'
        : (other.hasRelicAura ? '영물 공명 추격'
          : (other.notoriety >= 100 ? '현상수배 추격'
            : (other.hp <= Math.floor(other.maxHp * 0.5) ? '부상 표적 추격' : '2칸 돌격')));
      targets.push({
        id: other.id,
        name: other.name,
        fullName: other.fullName,
        isHero: true,
        x: other.x,
        y: other.y,
        dist: dH,
        isPursuitExtended: extended,
        reason: reason,
        landingX: landing.x,
        landingY: landing.y
      });
    }

    targets.sort(function (a, b) {
      if (a.isPursuitExtended !== b.isPursuitExtended) return a.isPursuitExtended ? -1 : 1;
      return a.dist - b.dist;
    });
    return targets;
  }

  function findDashLandingTile(state, hero, targetX, targetY, maxSteps) {
    if (Types.manhattanDist(hero.x, hero.y, targetX, targetY) === 1) {
      return { x: hero.x, y: hero.y, steps: 0 };
    }
    var visited = new Int16Array(GRID_SIZE);
    visited.fill(-1);
    var qHead = 0;
    var qTail = 0;
    var startIdx = hero.y * W + hero.x;
    visited[startIdx] = 0;
    bfsQueue[qTail++] = startIdx;

    var bestLanding = null;
    var bestSteps = 999;

    while (qHead < qTail) {
      var cur = bfsQueue[qHead++];
      var steps = visited[cur];
      var cx = cur % W;
      var cy = (cur - cx) / W;

      if (Types.manhattanDist(cx, cy, targetX, targetY) === 1) {
        if (steps <= maxSteps && steps < bestSteps) {
          bestSteps = steps;
          bestLanding = { x: cx, y: cy, steps: steps };
        }
      }
      if (steps >= maxSteps) continue;

      for (var d = 0; d < Types.CARDINAL_DIRS.length; d++) {
        var nx = cx + Types.CARDINAL_DIRS[d].dx;
        var ny = cy + Types.CARDINAL_DIRS[d].dy;
        if (!Types.inBounds(nx, ny, W, H)) continue;
        var nIdx = ny * W + nx;
        if (visited[nIdx] !== -1) continue;
        if (!Types.isTilePassable(state.grid[ny][nx].tileId)) continue;
        if (nx === targetX && ny === targetY) continue;
        if (getLivingHeroAt(state, nx, ny, hero.id) || getMonsterAt(state, nx, ny)) continue;
        visited[nIdx] = steps + 1;
        bfsQueue[qTail++] = nIdx;
      }
    }
    return bestLanding;
  }

  function canUseDashPursuit(state, heroId) {
    if (!state || state.status !== 'PLAYING') return false;
    var hero = typeof heroId === 'object' && heroId !== null
      ? heroId
      : getHeroById(state, heroId || state.playerId);
    if (!hero || !hero.alive) return false;
    if (hero.isPlayer && state.activeEncounter) return false;
    return Types.safeInt(hero.dashCooldown, 0) <= 0;
  }

  function canUseHeroPower(state, heroId) {
    if (!state || state.status !== 'PLAYING') return false;
    var hero = typeof heroId === 'object' && heroId !== null
      ? heroId
      : getHeroById(state, heroId || state.playerId);
    if (!hero || !hero.alive) return false;
    if (hero.isPlayer && state.activeEncounter) return false;
    if (Types.safeInt(hero.powerCooldown, 0) > 0) return false;
    if (!hero.heroPower) return false;

    if (hero.heroPower.effectType === 'RANGED_ARCANE_STRIKE') {
      return findArcaneBoltTargets(state, hero).length > 0;
    }
    return true;
  }

  function canCompleteCityQuest(state, hero, city) {
    if (!state || !hero || !city || city.isRuined || city.isClosed || !city.quest) return false;
    var q = city.quest;
    if (q.type === 'TRIBUTE_GOLD') {
      var cost = getDiscountedPrice(state, hero, city, q.goldCost || 45);
      return hero.gold >= cost;
    }
    if (q.type === 'SLAY_CAMP') {
      return Types.safeInt(hero.subjugationProof, 0) >= 1;
    }
    if (q.type === 'HUNT_BOUNTY') {
      return Types.safeInt(hero.bountyProof, 0) >= 1;
    }
    return false;
  }

  function getLeaderboard(state) {
    if (!state || !Array.isArray(state.heroes)) return [];
    var list = state.heroes.map(function (h) {
      return {
        hero: h,
        score: Types.computeHeroScore(h, state)
      };
    });
    list.sort(function (a, b) {
      if (a.hero.alive !== b.hero.alive) return a.hero.alive ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return b.hero.level - a.hero.level;
    });
    return list;
  }

  // ============================================================================
  // 5. BROADCASTS, STATS SYNC, SUZERAINTY & PROGRESSION HELPERS
  // ============================================================================

  function pushBroadcast(state, category, text, meta) {
    var entry = {
      id: 'bc_' + state.turn + '_' + (state.broadcasts.length + 1),
      turn: state.turn,
      category: category,
      text: text,
      actorId: meta && meta.actorId ? meta.actorId : null,
      x: meta && meta.x !== undefined ? meta.x : null,
      y: meta && meta.y !== undefined ? meta.y : null
    };
    state.broadcasts.push(entry);
    return entry;
  }

  function getHeroSuzerainBonusSummary(state, heroId) {
    var sum = {
      atk: 0,
      maxArmor: 0,
      maxHp: 0,
      cooldownReduction: 0,
      visionBonus: 0,
      shopDiscount: 0,
      goldPer10Turns: 0,
      hpRegenPerTurn: 0,
      shieldEveryNTurns: 0,
      relicCatchupAtk: 0,
      relicCatchupMaxHp: 0,
      count: 0
    };
    if (!state || !Array.isArray(state.cityStates)) return sum;
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (!c || c.isRuined || c.suzerainId !== heroId) continue;
      var b = c.suzerainBonus || {};
      sum.count += 1;
      sum.atk += Types.safeInt(b.atk, 0);
      sum.maxArmor += Types.safeInt(b.maxArmor, 0);
      sum.maxHp += Types.safeInt(b.maxHp, 0);
      sum.cooldownReduction += Types.safeInt(b.cooldownReduction, 0);
      sum.visionBonus += Types.safeInt(b.visionBonus, 0);
      if (typeof b.shopDiscount === 'number' && b.shopDiscount > sum.shopDiscount) {
        sum.shopDiscount = b.shopDiscount;
      }
      sum.goldPer10Turns += Types.safeInt(b.goldPer10Turns, 0);
      sum.hpRegenPerTurn += Types.safeInt(b.hpRegenPerTurn, 0);
      if (Types.safeInt(b.shieldEveryNTurns, 0) > 0) {
        sum.shieldEveryNTurns = sum.shieldEveryNTurns === 0
          ? b.shieldEveryNTurns
          : Math.min(sum.shieldEveryNTurns, b.shieldEveryNTurns);
      }
    }
    var hero = getHeroById(state, heroId);
    if (hero && hero.alive && Array.isArray(state.heroes)) {
      var ownRelics = Array.isArray(hero.spiritRelics) ? hero.spiritRelics.length : 0;
      var maxRelics = ownRelics;
      for (var hIdx = 0; hIdx < state.heroes.length; hIdx++) {
        var rival = state.heroes[hIdx];
        if (!rival || !rival.alive) continue;
        maxRelics = Math.max(maxRelics, Array.isArray(rival.spiritRelics) ? rival.spiritRelics.length : 0);
      }
      var relicGap = maxRelics - ownRelics;
      var catchup = Types.RELIC_CATCHUP_CONFIG || {};
      if (relicGap >= Types.safeInt(catchup.strongGap, 4)) {
        sum.relicCatchupAtk = Types.safeInt(catchup.strongAtk, 3);
        sum.relicCatchupMaxHp = Types.safeInt(catchup.strongMaxHp, 10);
      } else if (relicGap >= Types.safeInt(catchup.firstGap, 2)) {
        sum.relicCatchupAtk = Types.safeInt(catchup.firstAtk, 2);
        sum.relicCatchupMaxHp = Types.safeInt(catchup.firstMaxHp, 6);
      }
      sum.atk += sum.relicCatchupAtk;
      sum.maxHp += sum.relicCatchupMaxHp;
    }
    return sum;
  }

  function recoverArmorAfterCombat(entity, currentTurn) {
    if (!entity || entity.hp <= 0) return;
    var rules = Types.COMBAT_RULES || {};
    var lastCombatTurn = Types.safeInt(entity.lastCombatTurn, -9999);
    var delay = Math.max(1, Types.safeInt(rules.armorRecoveryDelayTurns, 3));
    if (currentTurn - lastCombatTurn < delay) return;
    var recovery = Math.max(1, Types.safeInt(rules.armorRecoveryPerTurn, 2));
    entity.armor = Math.min(Types.safeInt(entity.maxArmor, 0), Types.safeInt(entity.armor, 0) + recovery);
  }

  function syncHeroStats(hero, state, opts) {
    if (!hero) return;
    var options = opts || {};
    var prevMaxHp = Types.safeInt(hero.maxHp, hero.classBaseMaxHp);
    var prevMaxArmor = Types.safeInt(hero.maxArmor, hero.classBaseMaxArmor);

    var suz = getHeroSuzerainBonusSummary(state, hero.id);
    hero.suzerainCount = suz.count;
    hero.relicCatchupAtk = Types.safeInt(suz.relicCatchupAtk, 0);
    hero.relicCatchupMaxHp = Types.safeInt(suz.relicCatchupMaxHp, 0);

    // Reset transient hero.keywords to innateKeywords before computing effective keywords
    hero.keywords = Array.isArray(hero.innateKeywords) ? hero.innateKeywords.slice() : [];
    var eff = Types.computeHeroEffectiveStats(hero, suz);

    // Ensure DIVINE_SHIELD keyword matches current boolean `hero.shield`
    var filteredKw = [];
    for (var i = 0; i < eff.keywords.length; i++) {
      if (eff.keywords[i] === Types.KEYWORDS.DIVINE_SHIELD && !hero.shield) continue;
      filteredKw.push(eff.keywords[i]);
    }
    if (hero.shield && filteredKw.indexOf(Types.KEYWORDS.DIVINE_SHIELD) === -1) {
      filteredKw.push(Types.KEYWORDS.DIVINE_SHIELD);
    }

    hero.atk = eff.atk;
    hero.maxArmor = eff.maxArmor;
    hero.maxHp = eff.maxHp;
    hero.keywords = filteredKw;
    hero.equippedGear = eff.equippedGear;
    hero.hasRelicAura = eff.hasRelicAura;

    var classDef = Types.HERO_BY_ID[hero.classId] || Types.HERO_CLASSES[0];
    hero.visionRadius = Types.clamp(Types.safeInt(classDef.visionRadius, 4) + suz.visionBonus, 2, 10);

    if (!hero.alive) {
      hero.hp = 0;
      hero.armor = 0;
      hero.shield = false;
      return;
    }

    if (options.grantMaxHpDelta && hero.maxHp > prevMaxHp) {
      hero.hp += (hero.maxHp - prevMaxHp);
    }
    if (options.grantArmorDelta && hero.maxArmor > prevMaxArmor) {
      hero.armor += (hero.maxArmor - prevMaxArmor);
    }

    hero.hp = Types.clamp(hero.hp, 1, hero.maxHp);
    hero.armor = Types.clamp(hero.armor, 0, hero.maxArmor);
  }

  function updateAllSuzerains(state, silent) {
    if (!state || !Array.isArray(state.cityStates)) return;
    var threshold = Types.CITY_STATE_CONFIG.suzerainThreshold;

    var prevSuzCounts = {};
    for (var pIdx = 0; pIdx < state.heroes.length; pIdx++) {
      var ph = state.heroes[pIdx];
      prevSuzCounts[ph.id] = ph.alive ? getHeroSuzerainBonusSummary(state, ph.id).count : 0;
    }

    for (var i = 0; i < state.cityStates.length; i++) {
      var city = state.cityStates[i];
      if (city.isRuined || city.isClosed) {
        if (city.isRuined) city.suzerainId = null;
        continue;
      }

      var prevId = city.suzerainId;
      var prevHero = prevId ? getHeroById(state, prevId) : null;
      var bestId = null;
      var bestFavor = threshold - 1;

      // If incumbent is alive and still >= threshold, they hold ties
      if (prevHero && prevHero.alive) {
        var incFavor = Types.safeInt(city.favorByHero[prevId], 0);
        if (incFavor >= threshold) {
          bestId = prevId;
          bestFavor = incFavor;
        }
      }

      for (var h = 0; h < state.heroes.length; h++) {
        var hero = state.heroes[h];
        if (!hero.alive) continue;
        var fav = Types.safeInt(city.favorByHero[hero.id], 0);
        if (fav > bestFavor) {
          bestFavor = fav;
          bestId = hero.id;
        }
      }

      if (bestId !== prevId) {
        city.suzerainId = bestId;
        if (!silent && bestId) {
          var newSuz = getHeroById(state, bestId);
          if (newSuz) {
            if (prevHero && prevHero.alive) {
              pushBroadcast(
                state,
                Types.BROADCAST_CATEGORIES.DIPLOMACY,
                '👑 ' + newSuz.fullName + '이(가) ' + prevHero.name + '을(를) 제치고 『' + city.name + '』의 새 종주국이 되었습니다!',
                { actorId: newSuz.id, x: city.x, y: city.y }
              );
            } else {
              pushBroadcast(
                state,
                Types.BROADCAST_CATEGORIES.DIPLOMACY,
                '🏛️ ' + newSuz.fullName + '이(가) 『' + city.name + '』의 종주국으로 추대되었습니다!',
                { actorId: newSuz.id, x: city.x, y: city.y }
              );
            }
          }
        }
      }
    }

    for (var k = 0; k < state.heroes.length; k++) {
      var hk = state.heroes[k];
      if (hk.alive) {
        syncHeroStats(hk, state, { grantMaxHpDelta: true, grantArmorDelta: true });
      } else {
        hk.suzerainCount = 0;
      }
    }
    checkAndGrantCityRelicParts(state, silent);
  }

  function heroHasRelicPart(hero, partId) {
    if (!hero || !Array.isArray(hero.relicParts)) return false;
    for (var i = 0; i < hero.relicParts.length; i++) {
      var p = hero.relicParts[i];
      if ((typeof p === 'string' && p === partId) || (p && p.id === partId)) return true;
    }
    return false;
  }

  function checkAndGrantCityRelicParts(state, silent) {
    if (!state || !Array.isArray(state.cityStates) || !Array.isArray(state.heroes)) return;
    var threshold = Types.CITY_STATE_CONFIG.partUnlockFavorThreshold || 50;
    for (var c = 0; c < state.cityStates.length; c++) {
      var city = state.cityStates[c];
      if (!city || city.isRuined || city.isClosed) continue;
      if (city.isImperialCabinet) {
        var impThreshold = (Types.LATE_GAME_CONFIG && Types.LATE_GAME_CONFIG.imperialCabinetRelicFavor) || 50;
        if (!city.imperialRelicClaimedBy) city.imperialRelicClaimedBy = {};
        for (var ih = 0; ih < state.heroes.length; ih++) {
          var iHero = state.heroes[ih];
          if (!iHero || !iHero.alive) continue;
          var iFavor = Types.safeInt(city.favorByHero && city.favorByHero[iHero.id], 0);
          if (iFavor < impThreshold) continue;
          if (city.imperialRelicClaimedBy[iHero.id]) continue;
          city.imperialRelicClaimedBy[iHero.id] = true;
          var fb = (Types.IMPERIAL_CABINET_CITY && Types.IMPERIAL_CABINET_CITY.fallbackBonus) || { atk: 3, maxArmor: 1, maxHp: 8 };
          awardUnclaimedSpiritRelicOrBonus(state, iHero, '황실 내각 하사', fb);
        }
        continue;
      }
      if (!city.relicPart) continue;
      for (var h = 0; h < state.heroes.length; h++) {
        var hero = state.heroes[h];
        if (!hero || !hero.alive) continue;
        var favor = Types.safeInt(city.favorByHero && city.favorByHero[hero.id], 0);
        if (favor < threshold) continue;
        if (heroHasRelicPart(hero, city.relicPart.id)) continue;

        if (!Array.isArray(hero.relicParts)) hero.relicParts = [];
        hero.relicParts.push(city.relicPart);
        syncHeroStats(hero, state, { grantMaxHpDelta: true, grantArmorDelta: true });

        if (!silent) {
          pushBroadcast(
            state,
            Types.BROADCAST_CATEGORIES.DIPLOMACY,
            '✨ [성물 파츠 해금] ' + hero.fullName + '이(가) 『' + city.name + '』 우호 ' + threshold + ' 달성으로 『' +
              city.relicPart.symbol + ' ' + city.relicPart.name + '』을(를) 획득했습니다! (' + hero.relicParts.length + '/5)',
            { actorId: hero.id, x: city.x, y: city.y }
          );
        }

        if (hero.relicParts.length >= 5 && !hero.pentagonForged) {
          hero.pentagonForged = true;
          if (!Types.heroHasPentagonRelic(hero)) {
            hero.spiritRelics.push(Types.PENTAGON_RELIC);
          }
          hero.shield = true;
          // Grant +2 levels on Pentagon completion (clamped to maxLevel)
          var targetPentLv = Math.min(Types.PROGRESSION.maxLevel, Types.safeInt(hero.level, 1) + 2);
          while (hero.level < targetPentLv) {
            var nextNeed = Types.PROGRESSION.xpThresholds[hero.level] || 9999;
            var needDelta = Math.max(1, nextNeed - Types.safeInt(hero.xp, 0));
            gainXp(state, hero, needDelta);
          }
          syncHeroStats(hero, state, { grantMaxHpDelta: true, grantArmorDelta: true });
          if (!silent) {
            pushBroadcast(
              state,
              Types.BROADCAST_CATEGORIES.PENTAGON_FORGE,
              '🌟 [오성신기 펜타곤 각성!] ' + hero.fullName + '이(가) 5대 도시국가 성물 파츠를 모두 모아 『오성신기 펜타곤』을 합체했습니다!',
              { actorId: hero.id, x: hero.x, y: hero.y }
            );
          }
        }
      }
    }
  }

  function gainXp(state, hero, amount) {
    if (!hero || !hero.alive) return;
    var xpDelta = Types.safeInt(amount, 0);
    if (xpDelta <= 0) return;

    // Catch-up XP bonus: +55% per level behind the current living leader (cap +275%), plus 1.5x in lateGamePhase
    if (state && state.lateGamePhase) {
      xpDelta = Math.max(1, Math.round(xpDelta * 1.5));
    }
    if (state && Array.isArray(state.heroes)) {
      var maxLevel = hero.level;
      for (var li = 0; li < state.heroes.length; li++) {
        var lh = state.heroes[li];
        if (lh && lh.alive && Types.safeInt(lh.level, 1) > maxLevel) {
          maxLevel = Types.safeInt(lh.level, 1);
        }
      }
      var levelGap = maxLevel - Types.safeInt(hero.level, 1);
      if (levelGap >= 1) {
        var bonusPct = Math.min(275, levelGap * 55);
        xpDelta = Math.max(1, Math.round(xpDelta * (1 + bonusPct / 100)));
      }
    }

    if (state && state.difficulty) {
      var diffPresetXp = getDifficultyPreset(state.difficulty);
      var xpScale = hero.isPlayer
        ? (diffPresetXp.playerXpScale || 1.0)
        : (diffPresetXp.rivalXpScale || 1.0);
      if (xpScale !== 1.0) {
        xpDelta = Math.max(1, Math.round(xpDelta * xpScale));
      }
    }

    hero.xp = Math.max(0, Types.safeInt(hero.xp, 0) + xpDelta);

    var newLevel = Types.getLevelForXp(hero.xp);
    while (hero.level < newLevel && hero.level < Types.PROGRESSION.maxLevel) {
      hero.level += 1;
      syncHeroStats(hero, state, { grantArmorDelta: true });
      hero.hp = Types.clamp(hero.hp + Types.PROGRESSION.perLevelGains.healOnLevelUp, 1, hero.maxHp);
      if (hero.level === 5 || hero.level === 8 || hero.level === 10) {
        pushBroadcast(
          state,
          Types.BROADCAST_CATEGORIES.LEVEL_MILESTONE,
          '⚔️ ' + hero.fullName + '이(가) 대륙의 강자 Lv.' + hero.level + ' 경지에 올랐습니다!',
          { actorId: hero.id, x: hero.x, y: hero.y }
        );
      }
    }
  }

  function rollGearDrop(tier, rng) {
    var commons = [];
    var rares = [];
    var epics = [];
    for (var i = 0; i < Types.GEAR_CATALOG.length; i++) {
      var g = Types.GEAR_CATALOG[i];
      if (g.rarity === 'COMMON') commons.push(g);
      else if (g.rarity === 'RARE') rares.push(g);
      else epics.push(g);
    }

    var pool = commons;
    var r = rng();
    if (tier >= 4) {
      pool = epics;
    } else if (tier === 3) {
      pool = r < 0.55 ? epics : rares;
    } else if (tier === 2) {
      if (r < 0.08) pool = epics;
      else if (r < 0.62) pool = rares;
      else pool = commons;
    } else {
      pool = r < 0.22 ? rares : commons;
    }

    if (!pool || pool.length === 0) pool = Types.GEAR_CATALOG;
    return pool[Math.floor(rng() * pool.length)];
  }

  function grantGearToHero(state, hero, gear) {
    if (!hero || !hero.alive || !gear) return;
    hero.equipments.push(gear);
    syncHeroStats(hero, state, { grantMaxHpDelta: true, grantArmorDelta: true });
  }

  function getDiscountedPrice(state, hero, city, basePrice) {
    var suz = getHeroSuzerainBonusSummary(state, hero.id);
    var disc = suz.shopDiscount || 0;
    if (hero.shopDiscountBuff && hero.shopDiscountBuff.turnsLeft > 0) {
      disc += hero.shopDiscountBuff.ratio || 0;
    }
    if (hero.aiPersonality === Types.AI_PERSONALITIES.DIPLOMAT) {
      disc += 0.25;
    }
    disc = Math.min(0.65, Math.max(0, disc));
    return Math.max(10, Math.round(Types.safeInt(basePrice, 35) * (1 - disc)));
  }

  function generateCityQuest(state, city, rng) {
    var notoriousHero = null;
    if (state && Array.isArray(state.heroes)) {
      for (var i = 0; i < state.heroes.length; i++) {
        var h = state.heroes[i];
        if (h.alive && h.notoriety >= 100) {
          notoriousHero = h;
          break;
        }
      }
    }

    var roll = rng();
    if (notoriousHero && roll < 0.4) {
      var qb = Types.CITY_QUEST_TYPES.HUNT_BOUNTY;
      return {
        type: qb.type,
        name: qb.name + ' (' + notoriousHero.name + ')',
        favorGain: qb.favorGain,
        xpGain: qb.xpGain,
        goldCost: 0,
        targetHeroId: notoriousHero.id
      };
    }
    if (roll < 0.62) {
      var qs = Types.CITY_QUEST_TYPES.SLAY_CAMP;
      return {
        type: qs.type,
        name: qs.name,
        favorGain: qs.favorGain,
        xpGain: qs.xpGain,
        goldCost: 0,
        targetHeroId: null
      };
    }
    var qt = Types.CITY_QUEST_TYPES.TRIBUTE_GOLD;
    return {
      type: qt.type,
      name: qt.name,
      favorGain: qt.favorGain,
      xpGain: qt.xpGain,
      goldCost: qt.goldCost,
      targetHeroId: null
    };
  }

  // ============================================================================
  // 6. FOG OF WAR & KNOWLEDGE TRACKING
  // ============================================================================

  function recordKnownCoord(hero, x, y, width, passableCount) {
    if (!hero || !Types.inBounds(x, y, width, H)) return;
    var idx = y * width + x;
    if (!Array.isArray(hero.knownCoords)) hero.knownCoords = [];
    if (hero.knownCoords.indexOf(idx) === -1) {
      hero.knownCoords.push(idx);
    }
    var denom = Math.max(100, Types.safeInt(passableCount, 900));
    hero.exploredRatio = Math.min(1, hero.knownCoords.length / denom);
  }

  function updateHeroLocalExploration(state, hero) {
    if (!hero || !hero.alive) return;
    var r = hero.isPlayer ? Types.safeInt(hero.visionRadius, 4) : 2;
    for (var dy = -r; dy <= r; dy++) {
      for (var dx = -r; dx <= r; dx++) {
        var nx = hero.x + dx;
        var ny = hero.y + dy;
        if (!Types.inBounds(nx, ny, state.width, state.height)) continue;
        recordKnownCoord(hero, nx, ny, state.width, state.passableTileCount);
      }
    }
  }

  function updatePlayerFog(state) {
    var player = getPlayer(state);
    if (!player) return;

    // Demote previous VISIBLE tiles to EXPLORED
    for (var y = 0; y < state.height; y++) {
      var row = state.grid[y];
      for (var x = 0; x < state.width; x++) {
        if (row[x].fog === Types.FOG_STATES.VISIBLE) {
          mutateTile(state, x, y).fog = Types.FOG_STATES.EXPLORED;
        }
      }
    }

    if (!player.alive) return;

    var vr = Types.safeInt(player.visionRadius, Types.WORLD_CONFIG.defaultVisionRadius);
    for (var dy = -vr; dy <= vr; dy++) {
      for (var dx = -vr; dx <= vr; dx++) {
        var tx = player.x + dx;
        var ty = player.y + dy;
        if (!Types.inBounds(tx, ty, state.width, state.height)) continue;
        var dist = Math.max(Math.abs(dx), Math.abs(dy));
        var cell = state.grid[ty][tx];
        var meta = Types.TILE_METADATA[cell.tileId];
        var stealth = meta ? Types.safeInt(meta.stealthPenalty, 0) : 0;

        // Forest stealth hides active occupants at extreme outer rim of vision, while revealing terrain
        var targetFog = (dist > 1 && dist > vr - stealth)
          ? Types.FOG_STATES.EXPLORED
          : Types.FOG_STATES.VISIBLE;

        if (cell.fog !== targetFog) {
          mutateTile(state, tx, ty).fog = targetFog;
        }
        recordKnownCoord(player, tx, ty, state.width, state.passableTileCount);
      }
    }

    // Shared vision from active Truce Allies
    if (player.truces) {
      var allyIds = Object.keys(player.truces);
      for (var a = 0; a < allyIds.length; a++) {
        if (Types.safeInt(player.truces[allyIds[a]], 0) <= 0) continue;
        var ally = getHeroById(state, allyIds[a]);
        if (!ally || !ally.alive) continue;
        for (var ady = -3; ady <= 3; ady++) {
          for (var adx = -3; adx <= 3; adx++) {
            var ax = ally.x + adx;
            var ay = ally.y + ady;
            if (!Types.inBounds(ax, ay, state.width, state.height)) continue;
            if (state.grid[ay][ax].fog !== Types.FOG_STATES.VISIBLE) {
              mutateTile(state, ax, ay).fog = Types.FOG_STATES.VISIBLE;
            }
          }
        }
      }
    }

    // Global Relic Aura & Imminent Victory Exposure (`spiritRelics.length >= 2`, Pentagon, Dragon Soul, or Ascension)
    if (state.lateGamePhase) {
      // Late-game showdown: lift fog across the entire continent so all heroes & objectives are visible!
      for (var ly = 0; ly < state.height; ly++) {
        var lRow = state.grid[ly];
        for (var lx = 0; lx < state.width; lx++) {
          if (lRow[lx].fog !== Types.FOG_STATES.VISIBLE) {
            mutateTile(state, lx, ly).fog = Types.FOG_STATES.VISIBLE;
          }
        }
      }
    }
    for (var h = 0; h < state.heroes.length; h++) {
      var rh = state.heroes[h];
      if (rh.alive && (rh.hasRelicAura || Types.safeInt(rh.ascensionTurns, 0) > 0 || Types.safeInt(rh.dragonSoulTurns, 0) > 0)) {
        if (state.grid[rh.y][rh.x].fog !== Types.FOG_STATES.VISIBLE) {
          mutateTile(state, rh.x, rh.y).fog = Types.FOG_STATES.VISIBLE;
        }
      }
    }
    if (state.centralRaid && state.centralRaid.status === 'ACTIVE') {
      for (var cm = 0; cm < state.monsters.length; cm++) {
        var cMon = state.monsters[cm];
        if (cMon && cMon.category === 'CENTRAL_RAID' && cMon.hp > 0) {
          var fwC = Math.max(1, Types.safeInt(cMon.footprintWidth, Types.CENTRAL_RAID_CONFIG.footprintWidth));
          var fhC = Math.max(1, Types.safeInt(cMon.footprintHeight, Types.CENTRAL_RAID_CONFIG.footprintHeight));
          for (var fy = 0; fy < fhC; fy++) {
            for (var fx = 0; fx < fwC; fx++) {
              var bx = cMon.x + fx;
              var by = cMon.y + fy;
              if (Types.inBounds(bx, by, state.width, state.height) && state.grid[by][bx].fog !== Types.FOG_STATES.VISIBLE) {
                mutateTile(state, bx, by).fog = Types.FOG_STATES.VISIBLE;
              }
            }
          }
        }
      }
    }
    for (var w = 0; w < state.worldRelics.length; w++) {
      var wr = state.worldRelics[w];
      if (wr.revealedToAll && state.grid[wr.y][wr.x].fog === Types.FOG_STATES.UNEXPLORED) {
        mutateTile(state, wr.x, wr.y).fog = Types.FOG_STATES.EXPLORED;
      }
    }

    // Compute accurate player exploredRatio from grid
    var exploredCount = 0;
    for (var gy = 0; gy < state.height; gy++) {
      for (var gx = 0; gx < state.width; gx++) {
        if (state.grid[gy][gx].fog >= Types.FOG_STATES.EXPLORED) exploredCount++;
      }
    }
    player.exploredRatio = Math.min(1, exploredCount / (state.width * state.height));
  }

  // ============================================================================
  // 7. PROCEDURAL 36x36 CONTINENT GENERATOR + 100% BFS CONNECTIVITY
  // ============================================================================

  var DIFFICULTY_PRESETS = {
    EASY: {
      id: 'EASY',
      label: '쉬움',
      rivalAtkDelta: -2,
      rivalHpScale: 0.72,
      rivalXpScale: 0.72,
      monsterAtkScale: 0.7,
      monsterHpScale: 0.72,
      monsterArmorDelta: -1,
      playerAtkDelta: 1,
      playerHpBonus: 6,
      playerBonusGold: 40,
      playerBonusPotions: 2,
      playerXpScale: 1.3
    },
    NORMAL: {
      id: 'NORMAL',
      label: '보통',
      rivalAtkDelta: 0,
      rivalHpScale: 1.0,
      rivalXpScale: 1.0,
      monsterAtkScale: 1.0,
      monsterHpScale: 1.0,
      monsterArmorDelta: 0,
      playerAtkDelta: 0,
      playerHpBonus: 0,
      playerBonusGold: 0,
      playerBonusPotions: 0,
      playerXpScale: 1.0
    },
    HARD: {
      id: 'HARD',
      label: '어려움',
      rivalAtkDelta: 1,
      rivalHpScale: 1.15,
      rivalXpScale: 1.15,
      monsterAtkScale: 1.15,
      monsterHpScale: 1.15,
      monsterArmorDelta: 0,
      playerAtkDelta: 0,
      playerHpBonus: 0,
      playerBonusGold: 0,
      playerBonusPotions: 0,
      playerXpScale: 1.0
    }
  };

  function getDifficultyPreset(diffId) {
    return DIFFICULTY_PRESETS[diffId] || DIFFICULTY_PRESETS.NORMAL;
  }

  function createMonsterInstance(state, templateKey, x, y, extra) {
    var tpl = Types.MONSTER_TEMPLATES[templateKey];
    state.nextEntitySeq = Types.safeInt(state.nextEntitySeq, 1000) + 1;
    var diff = getDifficultyPreset(state && state.difficulty);
    var scaledAtk = Math.max(1, Math.round(tpl.atk * diff.monsterAtkScale));
    var scaledMaxHp = Math.max(4, Math.round(tpl.maxHp * diff.monsterHpScale));
    var scaledMaxArmor = Math.max(0, Types.safeInt(tpl.maxArmor, 0) + Types.safeInt(diff.monsterArmorDelta, 0));
    var hasShield = Array.isArray(tpl.keywords) && tpl.keywords.indexOf(Types.KEYWORDS.DIVINE_SHIELD) !== -1;
    return {
      id: (extra && extra.id) || (templateKey + '_' + state.nextEntitySeq),
      entityType: 'MONSTER',
      type: 'MONSTER',
      isMonster: true,
      templateId: tpl.id,
      name: (extra && extra.name) || tpl.name,
      tier: tpl.tier,
      spriteFrame: tpl.spriteFrame,
      category: (extra && extra.category) || tpl.category,
      footprintWidth: Types.safeInt((extra && extra.footprintWidth) || tpl.footprintWidth, 1),
      footprintHeight: Types.safeInt((extra && extra.footprintHeight) || tpl.footprintHeight, 1),
      anchoredAtCenter: Boolean((extra && extra.anchoredAtCenter) || tpl.anchoredAtCenter),
      x: x,
      y: y,
      atk: scaledAtk,
      armor: scaledMaxArmor,
      maxArmor: scaledMaxArmor,
      hp: scaledMaxHp,
      maxHp: scaledMaxHp,
      shield: hasShield,
      keywords: tpl.keywords.slice(),
      goldReward: (extra && extra.goldReward !== undefined) ? extra.goldReward : tpl.goldReward,
      xpReward: (extra && extra.xpReward !== undefined) ? extra.xpReward : tpl.xpReward,
      gearDropChance: tpl.gearDropChance,
      plunderNotoriety: (extra && extra.plunderNotoriety !== undefined) ? Types.safeInt(extra.plunderNotoriety, 0) : Types.safeInt(tpl.plunderNotoriety, 0),
      spiritRelicId: (extra && extra.spiritRelicId) || null,
      cityId: (extra && extra.cityId) || null
    };
  }

  function deterministicNoise2D(x, y, seedInt) {
    var h = (Math.imul(x + 37, 374761393) + Math.imul(y + 91, 668265263) + Math.imul(seedInt, 1442695041)) | 0;
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  }

  function smoothContinentNoise(x, y, seedInt) {
    var n0 = deterministicNoise2D(Math.floor(x / 4), Math.floor(y / 4), seedInt);
    var n1 = deterministicNoise2D(Math.floor(x / 2), Math.floor(y / 2), seedInt ^ 0x5bd1e995);
    var n2 = deterministicNoise2D(x, y, seedInt ^ 0x27d4eb2d);
    return n0 * 0.5 + n1 * 0.32 + n2 * 0.18;
  }

  function generateContinentTerrain(seedInt) {
    var grid = new Array(H);
    var cx = (W - 1) * 0.5;
    var cy = (H - 1) * 0.5;

    for (var y = 0; y < H; y++) {
      var row = new Array(W);
      for (var x = 0; x < W; x++) {
        var tileId = Types.TILE_TYPES.PLAINS;
        var edgeDist = Math.min(x, y, W - 1 - x, H - 1 - y);
        var dx = (x - cx) / cx;
        var dy = (y - cy) / cy;
        var radial = Math.sqrt(dx * dx + dy * dy);
        var elev = smoothContinentNoise(x, y, seedInt) - radial * 0.22;
        var moisture = smoothContinentNoise(x + 53, y + 29, seedInt ^ 0x1b873593);

        if (edgeDist === 0 || (edgeDist === 1 && elev < 0.34)) {
          tileId = Types.TILE_TYPES.WATER;
        } else if (elev < 0.16 && radial > 0.45) {
          tileId = Types.TILE_TYPES.WATER;
        } else if (elev > 0.64 && edgeDist >= 4) {
          tileId = Types.TILE_TYPES.MOUNTAIN;
        } else if (radial < 0.42 && moisture < 0.48) {
          tileId = Types.TILE_TYPES.WASTELAND;
        } else if (moisture > 0.54) {
          tileId = Types.TILE_TYPES.FOREST;
        } else if (elev > 0.56 && radial < 0.55) {
          tileId = Types.TILE_TYPES.WASTELAND;
        } else {
          tileId = Types.TILE_TYPES.PLAINS;
        }

        // Seal central sanctuary initially; simplify outer arena ring around it into open passable PLAINS
        var raidCx = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerX, 17) : 17;
        var raidCy = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerY, 17) : 17;
        var clearRad = Types.LATE_GAME_CONFIG ? Types.safeInt(Types.LATE_GAME_CONFIG.arenaClearRadius, 6) : 6;
        var sealRad = Types.LATE_GAME_CONFIG ? Types.safeInt(Types.LATE_GAME_CONFIG.sealRadius, 4) : 4;
        var centerCheb = Math.max(Math.abs(x - raidCx), Math.abs(y - raidCy));
        var tileTrace = null;
        if (centerCheb <= clearRad) {
          if (centerCheb <= sealRad) {
            tileId = Types.TILE_TYPES.MOUNTAIN;
            tileTrace = '봉인된 중앙 성역 — 후반 결전 또는 바하무트 강림 시 개방';
          } else {
            tileId = Types.TILE_TYPES.PLAINS;
          }
        }

        row[x] = {
          x: x,
          y: y,
          tileId: tileId,
          fog: Types.FOG_STATES.UNEXPLORED,
          trace: tileTrace,
          hasTombstone: false,
          springCooldown: 0,
          cityId: null,
          spiritRelicId: null
        };
      }
      grid[y] = row;
    }
    return grid;
  }

  function pickCandidatePoint(grid, occupiedSet, rng, filterFn, fallbackFilterFn) {
    var candidates = [];
    for (var y = 2; y < H - 2; y++) {
      for (var x = 2; x < W - 2; x++) {
        var idx = y * W + x;
        if (occupiedSet[idx]) continue;
        if (filterFn(x, y, grid[y][x])) {
          candidates.push({ x: x, y: y });
        }
      }
    }
    if (candidates.length === 0 && fallbackFilterFn) {
      for (var fy = 2; fy < H - 2; fy++) {
        for (var fx = 2; fx < W - 2; fx++) {
          var fIdx = fy * W + fx;
          if (occupiedSet[fIdx]) continue;
          if (fallbackFilterFn(fx, fy, grid[fy][fx])) {
            candidates.push({ x: fx, y: fy });
          }
        }
      }
    }
    if (candidates.length === 0) return null;
    return candidates[Math.floor(rng() * candidates.length)];
  }

  function generateHeroSpawns(grid, occupiedSet, rng) {
    // 8 wide perimeter corner/edge anchors around outer belt (guaranteed >= 13 Manhattan separation)
    var baseAnchors = [
      { x: 3, y: 3 },
      { x: 17, y: 2 },
      { x: 32, y: 3 },
      { x: 33, y: 17 },
      { x: 32, y: 32 },
      { x: 18, y: 33 },
      { x: 3, y: 32 },
      { x: 2, y: 18 }
    ];

    var spawns = [];
    var minHeroDist = Types.WORLD_CONFIG.minHeroSpawnDistance;

    for (var i = 0; i < baseAnchors.length; i++) {
      var anchor = baseAnchors[i];
      var chosen = null;
      var localCandidates = [];
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          var cx = Types.clamp(anchor.x + dx, 2, W - 3);
          var cy = Types.clamp(anchor.y + dy, 2, H - 3);
          var ok = true;
          for (var s = 0; s < spawns.length; s++) {
            if (Types.manhattanDist(cx, cy, spawns[s].x, spawns[s].y) < minHeroDist) {
              ok = false;
              break;
            }
          }
          if (ok) localCandidates.push({ x: cx, y: cy });
        }
      }
      if (localCandidates.length > 0) {
        chosen = localCandidates[Math.floor(rng() * localCandidates.length)];
      } else {
        chosen = { x: anchor.x, y: anchor.y };
      }
      if (!Types.isTilePassable(grid[chosen.y][chosen.x].tileId)) {
        grid[chosen.y][chosen.x].tileId = Types.TILE_TYPES.PLAINS;
      }
      occupiedSet[chosen.y * W + chosen.x] = 1;
      spawns.push(chosen);
    }

    return shuffleInPlace(spawns, rng);
  }

  function ensureContinentConnectivity(grid, anchorPoints) {
    if (!anchorPoints || anchorPoints.length === 0) return;
    var rootPt = anchorPoints[0];
    if (!Types.isTilePassable(grid[rootPt.y][rootPt.x].tileId)) {
      grid[rootPt.y][rootPt.x].tileId = Types.TILE_TYPES.PLAINS;
    }

    var connected = new Uint8Array(GRID_SIZE);

    function rebuildConnectedSet() {
      connected.fill(0);
      var qHead = 0;
      var qTail = 0;
      var startIdx = rootPt.y * W + rootPt.x;
      connected[startIdx] = 1;
      bfsQueue[qTail++] = startIdx;

      while (qHead < qTail) {
        var cur = bfsQueue[qHead++];
        var cx = cur % W;
        var cy = (cur - cx) / W;
        for (var d = 0; d < Types.CARDINAL_DIRS.length; d++) {
          var nx = cx + Types.CARDINAL_DIRS[d].dx;
          var ny = cy + Types.CARDINAL_DIRS[d].dy;
          if (!Types.inBounds(nx, ny, W, H)) continue;
          var nIdx = ny * W + nx;
          if (connected[nIdx]) continue;
          if (Types.isTilePassable(grid[ny][nx].tileId)) {
            connected[nIdx] = 1;
            bfsQueue[qTail++] = nIdx;
          }
        }
      }
    }

    rebuildConnectedSet();

    for (var i = 1; i < anchorPoints.length; i++) {
      var target = anchorPoints[i];
      var tIdx = target.y * W + target.x;
      if (connected[tIdx]) continue;

      // Find nearest already-connected tile and carve a stone road (`RUINS`) across obstacles
      var bestCx = rootPt.x;
      var bestCy = rootPt.y;
      var bestDist = 999999;
      for (var idx = 0; idx < GRID_SIZE; idx++) {
        if (!connected[idx]) continue;
        var px = idx % W;
        var py = (idx - px) / W;
        var dist = Types.manhattanDist(target.x, target.y, px, py);
        if (dist < bestDist) {
          bestDist = dist;
          bestCx = px;
          bestCy = py;
        }
      }

      var curX = target.x;
      var curY = target.y;
      var guard = 0;
      while ((curX !== bestCx || curY !== bestCy) && guard < 120) {
        guard++;
        if (!Types.isTilePassable(grid[curY][curX].tileId)) {
          grid[curY][curX].tileId = Types.TILE_TYPES.RUINS;
        }
        if (Math.abs(bestCx - curX) >= Math.abs(bestCy - curY)) {
          curX += bestCx > curX ? 1 : -1;
        } else {
          curY += bestCy > curY ? 1 : -1;
        }
        if (!Types.isTilePassable(grid[curY][curX].tileId)) {
          grid[curY][curX].tileId = Types.TILE_TYPES.RUINS;
        }
        if (connected[curY * W + curX]) break;
      }
      rebuildConnectedSet();
    }

    return connected;
  }

  function minDistToPoints(x, y, points) {
    var best = 9999;
    for (var i = 0; i < points.length; i++) {
      var d = Types.manhattanDist(x, y, points[i].x, points[i].y);
      if (d < best) best = d;
    }
    return best;
  }

  function createInitialState(options, externalRng) {
    var opts = options || {};
    var seedNum = typeof opts.seed === 'number' && Number.isFinite(opts.seed)
      ? Math.trunc(opts.seed)
      : (typeof opts.seed === 'string' ? hashSeedInt(opts.seed) : 1);
    var difficultyId = (opts.difficulty === 'EASY' || opts.difficulty === 'HARD') ? opts.difficulty : 'NORMAL';
    var diffPreset = getDifficultyPreset(difficultyId);
    var seedStateHolder = {
      rngState: hashSeedInt(seedNum),
      nextEntitySeq: 1000,
      difficulty: difficultyId
    };
    var rng = createTurnRng(seedStateHolder, externalRng);

    var playerClassId = opts.playerClassId && Types.HERO_BY_ID[opts.playerClassId]
      ? opts.playerClassId
      : Types.HERO_CLASSES[0].id;

    var terrainSeed = (opts.seed === undefined && typeof externalRng === 'function')
      ? (Math.floor(rng() * 2147483646) + 1)
      : seedStateHolder.rngState;
    var grid = generateContinentTerrain(terrainSeed);
    var occupied = new Uint8Array(GRID_SIZE);
    var connectivityAnchors = [];
    var sealRaidCx = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerX, 17) : 17;
    var sealRaidCy = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerY, 17) : 17;
    var sealRadius = Types.LATE_GAME_CONFIG ? Types.safeInt(Types.LATE_GAME_CONFIG.sealRadius, 4) : 4;
    var sealSafeMargin = sealRadius + 1;
    function isOutsideCentralSeal(x, y) {
      return Math.max(Math.abs(x - sealRaidCx), Math.abs(y - sealRaidCy)) > sealSafeMargin;
    }

    // 1. Spawn 8 Heroes (1 Player + 7 AI Rivals)
    var heroSpawns = generateHeroSpawns(grid, occupied, rng);
    var heroes = [];
    for (var hIdx = 0; hIdx < Types.HERO_CLASSES.length; hIdx++) {
      var hDef = Types.HERO_CLASSES[hIdx];
      var sp = heroSpawns[hIdx];
      connectivityAnchors.push(sp);
      var isPlayer = hDef.id === playerClassId;
      var scaledHeroAtk = isPlayer
        ? Math.max(2, hDef.baseAtk + Types.safeInt(diffPreset.playerAtkDelta, 0))
        : Math.max(2, hDef.baseAtk + diffPreset.rivalAtkDelta);
      var scaledHeroMaxHp = isPlayer
        ? Math.max(12, hDef.baseMaxHp + Types.safeInt(diffPreset.playerHpBonus, 0))
        : Math.max(12, Math.round(hDef.baseMaxHp * diffPreset.rivalHpScale));
      var startGold = isPlayer
        ? hDef.startGold + Types.safeInt(diffPreset.playerBonusGold, 0)
        : hDef.startGold;
      var startPotions = isPlayer
        ? Math.min(Types.PROGRESSION.potions.maxPotions, Types.PROGRESSION.potions.startPotions + Types.safeInt(diffPreset.playerBonusPotions, 0))
        : Types.PROGRESSION.potions.startPotions;

      var heroObj = {
        id: hDef.id,
        entityType: 'HERO',
        type: 'HERO',
        isHero: true,
        classId: hDef.id,
        name: hDef.name,
        title: hDef.title,
        fullName: hDef.fullName,
        className: hDef.className,
        isPlayer: isPlayer,
        alive: true,
        spriteFrame: hDef.spriteFrame,
        combatRole: hDef.combatRole,
        aiPersonality: hDef.aiPersonality,
        preferredVictory: hDef.preferredVictory,
        x: sp.x,
        y: sp.y,
        spawnX: sp.x,
        spawnY: sp.y,
        level: 1,
        xp: 0,
        classBaseAtk: scaledHeroAtk,
        classBaseMaxArmor: hDef.baseMaxArmor,
        classBaseMaxHp: scaledHeroMaxHp,
        permAtkBonus: 0,
        permHpBonus: 0,
        atk: scaledHeroAtk,
        armor: hDef.baseMaxArmor,
        maxArmor: hDef.baseMaxArmor,
        hp: scaledHeroMaxHp,
        maxHp: scaledHeroMaxHp,
        shield: false,
        innateKeywords: [],
        keywords: [],
        visionRadius: hDef.visionRadius,
        gold: startGold,
        potions: startPotions,
        notoriety: 0,
        equipments: [],
        equippedGear: null,
        spiritRelics: [],
        hasRelicAura: false,
        heroPower: hDef.heroPower,
        powerCooldown: 0,
        dashCooldown: 0,
        teleportScrolls: 1,
        teleportCooldown: 0,
        escapeGraceTurns: 0,
        teleportPendingTurns: 0,
        tempBuff: null,
        shopDiscountBuff: null,
        truces: {},
        allyBonds: {},
        encounterCooldowns: {},
        relicParts: [],
        pentagonForged: false,
        coalitionPact: null,
        coalitionCooldowns: {},
        dragonSoulTurns: 0,
        freeMoveUsedThisTurn: false,
        raidSlayerCount: 0,
        hiddenBossKills: 0,
        coronationTurns: 0,
        ascensionTurns: 0,
        suzerainCount: 0,
        heroKills: 0,
        bossKills: 0,
        monstersSlain: 0,
        shrinesLooted: 0,
        questsCompleted: 0,
        citiesPlundered: 0,
        subjugationProof: 0,
        bountyProof: 0,
        exploredRatio: 0,
        knownCoords: [],
        autoExploreNotifiedPois: {},
        lastPingTarget: null,
        deathTurn: null,
        killerName: null
      };
      heroes.push(heroObj);
    }

    // 2. Place 5 City-States
    var cityStates = [];
    var cityPoints = [];
    for (var cIdx = 0; cIdx < Types.CITY_STATES.length; cIdx++) {
      var cDef = Types.CITY_STATES[cIdx];
      var cPt = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y) {
          return x >= 5 && x <= W - 6 && y >= 5 && y <= H - 6 &&
            isOutsideCentralSeal(x, y) &&
            minDistToPoints(x, y, heroSpawns) >= 5 &&
            minDistToPoints(x, y, cityPoints) >= Types.WORLD_CONFIG.minCityDistance;
        },
        function (x, y) {
          return x >= 4 && x <= W - 5 && y >= 4 && y <= H - 5 &&
            isOutsideCentralSeal(x, y) &&
            minDistToPoints(x, y, cityPoints) >= 6;
        }
      );
      occupied[cPt.y * W + cPt.x] = 1;
      cityPoints.push(cPt);
      connectivityAnchors.push(cPt);

      grid[cPt.y][cPt.x].tileId = cDef.tileId;
      grid[cPt.y][cPt.x].cityId = cDef.id;

      var favorMap = {};
      for (var f = 0; f < heroes.length; f++) {
        favorMap[heroes[f].id] = Types.CITY_STATE_CONFIG.initialFavor;
      }

      var shopGear = rollGearDrop(2, rng);
      var cityObj = {
        id: cDef.id,
        entityType: 'CITY',
        type: cDef.type,
        name: cDef.name,
        tileId: cDef.tileId,
        originalTileId: cDef.tileId,
        bannerColor: cDef.bannerColor,
        suzerainBonus: cDef.suzerainBonus,
        relicPart: cDef.relicPart || null,
        x: cPt.x,
        y: cPt.y,
        favorByHero: favorMap,
        suzerainId: null,
        isRuined: false,
        ruinedTurnsLeft: 0,
        shopGearId: shopGear.id,
        quest: null,
        guard: createMonsterInstance(seedStateHolder, 'guard_captain', cPt.x, cPt.y, {
          id: 'guard_' + cDef.id,
          name: cDef.name + ' 수비대장',
          cityId: cDef.id
        })
      };
      cityObj.quest = generateCityQuest(null, cityObj, rng);
      cityStates.push(cityObj);
    }

    // 3. Place 3 Ancient Red Dragon Boss Dungeons (each guarding a BOSS_DUNGEON Spirit Relic)
    var bossRelics = Types.SPIRIT_RELICS.filter(function (r) { return r.source === 'BOSS_DUNGEON'; });
    var bossPoints = [];
    var monsters = [];
    for (var bIdx = 0; bIdx < Types.WORLD_CONFIG.poiCounts.bossDungeons; bIdx++) {
      var bRelic = bossRelics[bIdx % bossRelics.length];
      var bPt = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y) {
          return x >= 8 && x <= W - 9 && y >= 8 && y <= H - 9 &&
            isOutsideCentralSeal(x, y) &&
            minDistToPoints(x, y, heroSpawns) >= 7 &&
            minDistToPoints(x, y, bossPoints) >= Types.WORLD_CONFIG.minBossDistance &&
            minDistToPoints(x, y, cityPoints) >= 4;
        },
        function (x, y) {
          return x >= 6 && x <= W - 7 && y >= 6 && y <= H - 7 &&
            isOutsideCentralSeal(x, y) &&
            minDistToPoints(x, y, bossPoints) >= 7;
        }
      );
      occupied[bPt.y * W + bPt.x] = 1;
      bossPoints.push(bPt);
      connectivityAnchors.push(bPt);
      grid[bPt.y][bPt.x].tileId = Types.TILE_TYPES.BOSS_DUNGEON;

      monsters.push(createMonsterInstance(seedStateHolder, 'ancient_dragon', bPt.x, bPt.y, {
        id: 'boss_dragon_' + (bIdx + 1),
        spiritRelicId: bRelic.id
      }));
    }

    // 4. Place 1 Initial Spirit Altar (`INITIAL_ALTAR`) + 1 Guarded Imperial Vault (`VAULT_GUARD`)
    var initialRelics = Types.SPIRIT_RELICS.filter(function (r) { return r.source === 'INITIAL_ALTAR'; });
    var worldRelics = [];
    var altarPoints = [];
    for (var aIdx = 0; aIdx < Types.WORLD_CONFIG.poiCounts.initialSpiritAltars; aIdx++) {
      var iRelic = initialRelics[aIdx % initialRelics.length];
      var aPt = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y) {
          return x >= 9 && x <= W - 10 && y >= 9 && y <= H - 10 &&
            isOutsideCentralSeal(x, y) &&
            minDistToPoints(x, y, heroSpawns) >= 8 &&
            minDistToPoints(x, y, altarPoints) >= 8;
        },
        function (x, y) {
          return x >= 6 && x <= W - 7 && y >= 6 && y <= H - 7 &&
            isOutsideCentralSeal(x, y);
        }
      );
      occupied[aPt.y * W + aPt.x] = 1;
      altarPoints.push(aPt);
      connectivityAnchors.push(aPt);

      grid[aPt.y][aPt.x].tileId = Types.TILE_TYPES.SHRINE;
      grid[aPt.y][aPt.x].spiritRelicId = iRelic.id;
      worldRelics.push({
        id: iRelic.id,
        relicId: iRelic.id,
        name: iRelic.name,
        x: aPt.x,
        y: aPt.y,
        source: 'INITIAL_ALTAR',
        descentTurn: 1,
        spriteFrame: iRelic.spriteFrame,
        revealedToAll: true
      });
    }

    var vaultRelics = Types.SPIRIT_RELICS.filter(function (r) { return r.source === 'VAULT_GUARD'; });
    for (var vIdx = 0; vIdx < vaultRelics.length; vIdx++) {
      var vRelic = vaultRelics[vIdx];
      var vPt = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y) {
          return x >= 11 && x <= W - 12 && y >= 11 && y <= H - 12 &&
            isOutsideCentralSeal(x, y) &&
            minDistToPoints(x, y, heroSpawns) >= 9 &&
            minDistToPoints(x, y, bossPoints) >= 5 &&
            minDistToPoints(x, y, cityPoints) >= 4;
        },
        function (x, y) {
          return x >= 8 && x <= W - 9 && y >= 8 && y <= H - 9 &&
            isOutsideCentralSeal(x, y);
        }
      );
      if (vPt) {
        occupied[vPt.y * W + vPt.x] = 1;
        connectivityAnchors.push(vPt);
        grid[vPt.y][vPt.x].tileId = Types.TILE_TYPES.RUINS;
        grid[vPt.y][vPt.x].trace = '고대 제국 비고 — 『' + vRelic.name + '』을(를) 수호대장이 지키고 있습니다';
        monsters.push(createMonsterInstance(seedStateHolder, 'guard_captain', vPt.x, vPt.y, {
          id: 'vault_guardian_' + (vIdx + 1),
          name: '제국 비고 수호대장',
          category: 'VAULT_GUARD',
          plunderNotoriety: 0,
          goldReward: 130,
          xpReward: 85,
          spiritRelicId: vRelic.id
        }));
      }
    }

    // 5. Place 10 Treasure Shrines
    for (var sIdx = 0; sIdx < Types.WORLD_CONFIG.poiCounts.treasureShrines; sIdx++) {
      var sPt = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y) {
          return isOutsideCentralSeal(x, y) && minDistToPoints(x, y, heroSpawns) >= 3;
        },
        function (x, y) { return isOutsideCentralSeal(x, y); }
      );
      if (sPt) {
        occupied[sPt.y * W + sPt.x] = 1;
        connectivityAnchors.push(sPt);
        grid[sPt.y][sPt.x].tileId = Types.TILE_TYPES.SHRINE;
      }
    }

    // 6. Place 12 Bandit Camps + Camp Leaders
    for (var campIdx = 0; campIdx < Types.WORLD_CONFIG.poiCounts.banditCamps; campIdx++) {
      var campPt = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y) {
          return isOutsideCentralSeal(x, y) && minDistToPoints(x, y, heroSpawns) >= 4;
        },
        function (x, y) {
          return isOutsideCentralSeal(x, y) && minDistToPoints(x, y, heroSpawns) >= 2;
        }
      );
      if (campPt) {
        occupied[campPt.y * W + campPt.x] = 1;
        connectivityAnchors.push(campPt);
        grid[campPt.y][campPt.x].tileId = Types.TILE_TYPES.BANDIT_CAMP;

        var centerDist = Types.chebyshevDist(campPt.x, campPt.y, 18, 18);
        var leaderKey = (campIdx >= 7 || centerDist <= 7) ? 'orc_warlord' : 'goblin_bandit';
        monsters.push(createMonsterInstance(seedStateHolder, leaderKey, campPt.x, campPt.y));
      }
    }

    // 7. Place 6 Healing Springs
    for (var spIdx = 0; spIdx < Types.WORLD_CONFIG.poiCounts.healingSprings; spIdx++) {
      var spPt = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y) {
          return isOutsideCentralSeal(x, y) && minDistToPoints(x, y, heroSpawns) >= 3;
        },
        function (x, y) { return isOutsideCentralSeal(x, y); }
      );
      if (spPt) {
        occupied[spPt.y * W + spPt.x] = 1;
        connectivityAnchors.push(spPt);
        grid[spPt.y][spPt.x].tileId = Types.TILE_TYPES.HEALING_SPRING;
        grid[spPt.y][spPt.x].springCooldown = 0;
      }
    }

    // 8. Guarantee 100% BFS Reachability Across All Heroes, Cities, Bosses & POIs
    var connectedMask = ensureContinentConnectivity(grid, connectivityAnchors);

    var passableCount = 0;
    for (var py = 0; py < H; py++) {
      for (var px = 0; px < W; px++) {
        if (Types.isTilePassable(grid[py][px].tileId)) {
          if (connectedMask[py * W + px] === 0) {
            var pEdge = Math.min(px, py, W - 1 - px, H - 1 - py);
            grid[py][px].tileId = pEdge <= 2 ? Types.TILE_TYPES.WATER : Types.TILE_TYPES.MOUNTAIN;
          } else {
            passableCount++;
          }
        }
      }
    }

    // 9. Spawn Guaranteed Early-Growth Farming Goblin Near Each Hero Spawn + Wild Monsters
    var spawnedWild = 0;
    for (var hs = 0; hs < heroSpawns.length; hs++) {
      var hsp = heroSpawns[hs];
      var nearGob = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y, cell) {
          var d = Types.manhattanDist(x, y, hsp.x, hsp.y);
          return connectedMask[y * W + x] === 1 &&
            Types.isTilePassable(cell.tileId) &&
            !cell.cityId && !cell.spiritRelicId &&
            d >= 2 && d <= 5;
        },
        null
      );
      if (nearGob) {
        occupied[nearGob.y * W + nearGob.x] = 1;
        monsters.push(createMonsterInstance(seedStateHolder, 'goblin_scout', nearGob.x, nearGob.y));
        spawnedWild++;
      }
    }

    var minWildDist = Types.WORLD_CONFIG.wildMonsterConfig.minDistanceFromHeroSpawn;
    for (var wIdx = spawnedWild; wIdx < Types.WORLD_CONFIG.wildMonsterConfig.initialCount; wIdx++) {
      var wPt = pickCandidatePoint(
        grid,
        occupied,
        rng,
        function (x, y, cell) {
          return connectedMask[y * W + x] === 1 &&
            Types.isTilePassable(cell.tileId) &&
            isOutsideCentralSeal(x, y) &&
            minDistToPoints(x, y, heroSpawns) >= minWildDist;
        },
        function (x, y, cell) {
          return connectedMask[y * W + x] === 1 &&
            Types.isTilePassable(cell.tileId) &&
            isOutsideCentralSeal(x, y);
        }
      );
      if (wPt) {
        occupied[wPt.y * W + wPt.x] = 1;
        var inland = Types.chebyshevDist(wPt.x, wPt.y, 18, 18) <= 8;
        var wildKey = (inland && rng() < 0.55) || rng() < 0.2 ? 'wild_orc' : 'goblin_scout';
        monsters.push(createMonsterInstance(seedStateHolder, wildKey, wPt.x, wPt.y));
      }
    }

    var initialState = {
      seed: seedNum,
      difficulty: difficultyId,
      rngState: seedStateHolder.rngState,
      nextEntitySeq: seedStateHolder.nextEntitySeq,
      turn: 1,
      maxTurns: Types.WORLD_CONFIG.maxTurns,
      status: 'PLAYING',
      continuedAfterVictory: false,
      lateGamePhase: false,
      imperialCabinetOpened: false,
      centralSanctuarySealed: true,
      width: W,
      height: H,
      passableTileCount: passableCount,
      grid: grid,
      _clonedRows: {},
      _clonedCells: {},
      playerId: playerClassId,
      heroes: heroes,
      monsters: monsters,
      cityStates: cityStates,
      worldRelics: worldRelics,
      vanishedRelics: [],
      broadcasts: [],
      activeEncounter: null,
      activeCoalitionOffer: null,
      lastCoalitionResult: null,
      playerCoalitionOfferCooldown: 0,
      centralRaid: {
        status: 'DORMANT',
        telegraph: null,
        lastEvent: null,
        cycleStep: 0,
        slayerId: null,
        slayerName: null,
        slainTurn: null,
        deathX: 17,
        deathY: 17
      },
      hiddenChallenge: {
        status: 'DORMANT',
        bossId: null,
        x: null,
        y: null,
        turnSpawned: null,
        slainTurn: null,
        slayerId: null,
        slayerName: null,
        lastEvent: null
      },
      autoExploreStopReason: null,
      autoExploreGoal: null,
      lastCombatResult: null,
      winner: null,
      postMortemChronicle: null
    };

    for (var hi = 0; hi < initialState.heroes.length; hi++) {
      syncHeroStats(initialState.heroes[hi], initialState, { grantMaxHpDelta: true, grantArmorDelta: true });
      updateHeroLocalExploration(initialState, initialState.heroes[hi]);
    }

    pushBroadcast(
      initialState,
      Types.BROADCAST_CATEGORIES.SPIRIT_DESCENT,
      '📜 아르카디아 대륙에 8인의 영웅이 출정했습니다! 내륙 영물 제단 1곳과 적룡 보스 던전 3곳이 패왕을 기다립니다.',
      { actorId: playerClassId }
    );

    updatePlayerFog(initialState);
    sanitizeState(initialState);
    return finalizeClonedState(initialState);
  }

  // ============================================================================
  // 8. TILE ENTRY, HERO DEATH, LOOT & 1V1 CLASH RESOLUTION
  // ============================================================================

  function awardSpiritRelic(state, hero, relicId, sourceLabel) {
    var relic = Types.SPIRIT_RELIC_BY_ID[relicId];
    if (!hero || !hero.alive || !relic) return;

    // Prevent duplicate IDs just in case
    for (var i = 0; i < hero.spiritRelics.length; i++) {
      if (hero.spiritRelics[i].id === relic.id) return;
    }

    hero.spiritRelics.push(relic);
    if (Array.isArray(relic.keywords) && relic.keywords.indexOf(Types.KEYWORDS.DIVINE_SHIELD) !== -1) {
      hero.shield = true;
    }
    syncHeroStats(hero, state, { grantMaxHpDelta: true, grantArmorDelta: true });

    var auraNote = hero.hasRelicAura ? ' (영물 공명 오라 발현 — 대륙 전체에 위치 노출!)' : '';
    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.SPIRIT_RELIC,
      '✨ ' + hero.fullName + '이(가) ' + sourceLabel + ' 영물 『' + relic.name + '』을(를) 획득했습니다!' + auraNote,
      { actorId: hero.id, x: hero.x, y: hero.y }
    );
  }

  function awardUnclaimedSpiritRelicOrBonus(state, hero, sourceLabel, fallbackBonus) {
    if (!state || !hero || !hero.alive) return null;
    var ownedIds = {};
    for (var i = 0; i < hero.spiritRelics.length; i++) {
      ownedIds[hero.spiritRelics[i].id] = true;
    }
    var candidate = null;
    // Prefer relics not currently held by this hero (and if possible not held by anyone)
    var globallyHeld = {};
    for (var hi = 0; hi < state.heroes.length; hi++) {
      var oh = state.heroes[hi];
      if (!oh || !Array.isArray(oh.spiritRelics)) continue;
      for (var ri = 0; ri < oh.spiritRelics.length; ri++) {
        globallyHeld[oh.spiritRelics[ri].id] = true;
      }
    }
    for (var s1 = 0; s1 < Types.SPIRIT_RELICS.length; s1++) {
      var rel1 = Types.SPIRIT_RELICS[s1];
      if (!ownedIds[rel1.id] && !globallyHeld[rel1.id]) {
        candidate = rel1;
        break;
      }
    }
    if (!candidate) {
      for (var s2 = 0; s2 < Types.SPIRIT_RELICS.length; s2++) {
        var rel2 = Types.SPIRIT_RELICS[s2];
        if (!ownedIds[rel2.id]) {
          candidate = rel2;
          break;
        }
      }
    }
    if (candidate) {
      awardSpiritRelic(state, hero, candidate.id, sourceLabel);
      return { type: 'RELIC', relic: candidate };
    }
    var fb = fallbackBonus || { atk: 3, maxArmor: 1, maxHp: 8 };
    hero.permAtkBonus = Types.safeInt(hero.permAtkBonus, 0) + Types.safeInt(fb.atk, 3);
    hero.permArmorBonus = Types.safeInt(hero.permArmorBonus, 0) + Types.safeInt(fb.maxArmor, 1);
    hero.permHpBonus = Types.safeInt(hero.permHpBonus, 0) + Types.safeInt(fb.maxHp, 8);
    syncHeroStats(hero, state, { grantMaxHpDelta: true, grantArmorDelta: true });
    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.SPIRIT_RELIC,
      '✨ ' + hero.fullName + '이(가) ' + sourceLabel + '으로 고대 유물 대신 영구 축복(공격 +' +
        Types.safeInt(fb.atk, 3) + ', 방어 +' + Types.safeInt(fb.maxArmor, 1) + ', 체력 +' + Types.safeInt(fb.maxHp, 8) + ')을 받았습니다!',
      { actorId: hero.id, x: hero.x, y: hero.y }
    );
    return { type: 'BONUS', bonus: fb };
  }

  function applyTileEntryEffects(state, hero, rng) {
    if (!hero || !hero.alive) return;
    var x = hero.x;
    var y = hero.y;
    var cell = state.grid[y][x];

    // 1. Check World Spirit Relic Altar
    for (var w = 0; w < state.worldRelics.length; w++) {
      var wr = state.worldRelics[w];
      if (wr.x === x && wr.y === y) {
        state.worldRelics.splice(w, 1);
        var mCell = mutateTile(state, x, y);
        mCell.spiritRelicId = null;
        if (mCell.tileId === Types.TILE_TYPES.SHRINE) {
          mCell.tileId = Types.TILE_TYPES.RUINS;
        }
        mCell.trace = state.turn + '턴 · ' + hero.fullName + '이(가) 영물 『' + wr.name + '』을(를) 각성시킴';
        awardSpiritRelic(state, hero, wr.relicId || wr.id, '제단');
        gainXp(state, hero, 35);
        break;
      }
    }

    cell = state.grid[y][x];

    // 2. Check Standard Treasure Shrine
    if (cell.tileId === Types.TILE_TYPES.SHRINE && !cell.spiritRelicId) {
      var goldFound = randInt(rng, 26, 46);
      hero.gold += goldFound;
      hero.shrinesLooted += 1;
      gainXp(state, hero, 22);

      var roll = rng();
      if (roll < 0.32) {
        grantGearToHero(state, hero, rollGearDrop(1, rng));
      } else if (roll < 0.65 && hero.potions < Types.PROGRESSION.potions.maxPotions) {
        hero.potions += 1;
      } else {
        hero.hp = Types.clamp(hero.hp + 3, 1, hero.maxHp);
      }

      var shrineCell = mutateTile(state, x, y);
      shrineCell.tileId = Types.TILE_TYPES.RUINS;
      shrineCell.trace = state.turn + '턴 · ' + hero.name + '이(가) 황금 유적을 탐사함';
    }

    // 3. Check Healing Spring
    if (cell.tileId === Types.TILE_TYPES.HEALING_SPRING && Types.safeInt(cell.springCooldown, 0) <= 0) {
      if (hero.hp < hero.maxHp || hero.armor < hero.maxArmor) {
        var healAmt = Math.max(5, Math.ceil(hero.maxHp * Types.WORLD_CONFIG.healingSpringConfig.healMaxHpPercent));
        hero.hp = Types.clamp(hero.hp + healAmt, 1, hero.maxHp);
        hero.armor = hero.maxArmor;
        var spCell = mutateTile(state, x, y);
        spCell.springCooldown = Types.WORLD_CONFIG.healingSpringConfig.cooldownTurns;
        spCell.trace = state.turn + '턴 · ' + hero.name + '이(가) 치유의 샘물로 회복함';
      }
    }

    // 4. Check Allied / Suzerain City Hospitality
    var city = getCityAt(state, x, y);
    if (city && !city.isRuined) {
      if (city.suzerainId === hero.id) {
        hero.hp = Types.clamp(hero.hp + Math.ceil(hero.maxHp * 0.5), 1, hero.maxHp);
        hero.armor = hero.maxArmor;
      } else if (Types.safeInt(city.favorByHero[hero.id], 0) >= 25) {
        hero.hp = Types.clamp(hero.hp + 5, 1, hero.maxHp);
      }
    }

    updateHeroLocalExploration(state, hero);
  }

  function handleHeroDeath(state, victim, killer, killerTempBuff, rng) {
    if (!victim || !victim.alive) return null;

    var killerName = killer ? (killer.fullName || killer.name) : '미지의 재앙';
    victim.alive = false;
    victim.hp = 0;
    victim.armor = 0;
    victim.shield = false;
    victim.deathTurn = state.turn;
    victim.killerName = killerName;

    var tombCell = mutateTile(state, victim.x, victim.y);
    tombCell.hasTombstone = true;
    tombCell.trace = state.turn + '턴 · ' + victim.fullName + ' 전사지 (' + killerName + '에게 패배)';

    // Clear truces & bonds involving victim, and reward coalition/truce allies who defeated a common enemy!
    var killerHero = killer && killer.isHero && killer.alive ? killer : null;
    if (killerHero) {
      var bondedPartners = {};
      if (killerHero.coalitionPact && killerHero.coalitionPact.targetType === 'HERO' && killerHero.coalitionPact.targetId === victim.id) {
        var kp = getHeroById(state, killerHero.coalitionPact.partnerId);
        if (kp && kp.alive && kp.id !== killerHero.id) {
          bondedPartners[kp.id] = { hero: kp, amount: 40 };
        }
      }
      for (var bi = 0; bi < state.heroes.length; bi++) {
        var allyCand = state.heroes[bi];
        if (!allyCand || !allyCand.alive || allyCand.id === killerHero.id || allyCand.id === victim.id) continue;
        if (allyCand.coalitionPact && allyCand.coalitionPact.targetType === 'HERO' && allyCand.coalitionPact.targetId === victim.id && allyCand.coalitionPact.partnerId === killerHero.id) {
          bondedPartners[allyCand.id] = { hero: allyCand, amount: 40 };
        } else if (!bondedPartners[allyCand.id] && killerHero.truces && Types.safeInt(killerHero.truces[allyCand.id], 0) > 0 && Types.manhattanDist(allyCand.x, allyCand.y, victim.x, victim.y) <= 6) {
          bondedPartners[allyCand.id] = { hero: allyCand, amount: 30 };
        }
      }
      var bpKeys = Object.keys(bondedPartners);
      for (var bk = 0; bk < bpKeys.length; bk++) {
        var entry = bondedPartners[bpKeys[bk]];
        grantAllyBond(state, killerHero, entry.hero, entry.amount, victim.fullName + ' 공동 토벌');
      }
    }

    victim.truces = {};
    victim.allyBonds = {};
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (h.truces && h.truces[victim.id]) {
        delete h.truces[victim.id];
      }
      if (h.allyBonds && h.allyBonds[victim.id]) {
        delete h.allyBonds[victim.id];
      }
    }

    var lootSummary = {
      gearsTransferred: 0,
      goldLooted: 0,
      bountyClaimed: 0,
      relicsLooted: [],
      relicsVanished: []
    };

    if (killerHero) {
      killerHero.heroKills += 1;

      if (killerTempBuff) {
        if (Types.safeInt(killerTempBuff.bonusGoldOnKill, 0) > 0) {
          killerHero.gold += killerTempBuff.bonusGoldOnKill;
        }
        if (Types.safeInt(killerTempBuff.permHpOnKill, 0) > 0) {
          killerHero.permHpBonus = Types.safeInt(killerHero.permHpBonus, 0) + killerTempBuff.permHpOnKill;
          syncHeroStats(killerHero, state, { grantMaxHpDelta: true });
        }
        if (Types.safeInt(killerTempBuff.killHeal, 0) > 0) {
          killerHero.hp = Types.clamp(killerHero.hp + Types.safeInt(killerTempBuff.killHeal, 0), 1, killerHero.maxHp);
        }
      }
      if (killerHero.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE) {
        gainXp(state, killerHero, 20);
        killerHero.hp = Types.clamp(killerHero.hp + 3, 1, killerHero.maxHp);
      }

      // 100% Standard Gear Transfer
      for (var g = 0; g < victim.equipments.length; g++) {
        killerHero.equipments.push(victim.equipments[g]);
        lootSummary.gearsTransferred += 1;
      }
      victim.equipments = [];
      victim.equippedGear = null;

      // 50% Gold + 100% Notoriety Bounty
      var stolenGold = Math.floor(Math.max(0, victim.gold) * Types.COMBAT_RULES.heroKillLootRules.goldStealRatio);
      var bountyGold = Math.max(0, victim.notoriety);
      victim.gold = Math.max(0, victim.gold - stolenGold);
      if (victim.notoriety >= 100) {
        killerHero.bountyProof = Types.safeInt(killerHero.bountyProof, 0) + 1;
        // Favor boost across law-abiding cities for slaying a wanted raider
        for (var ci = 0; ci < state.cityStates.length; ci++) {
          var cs = state.cityStates[ci];
          if (!cs.isRuined) {
            cs.favorByHero[killerHero.id] = Types.clamp(Types.safeInt(cs.favorByHero[killerHero.id], 0) + 12, 0, 100);
          }
        }
      }
      victim.notoriety = 0;
      killerHero.gold += stolenGold + bountyGold;
      lootSummary.goldLooted = stolenGold;
      lootSummary.bountyClaimed = bountyGold;

      // 50% Spirit Relic Loot / 50% Permanent Vanish
      var victimRelics = victim.spiritRelics.slice();
      victim.spiritRelics = [];
      victim.hasRelicAura = false;

      for (var r = 0; r < victimRelics.length; r++) {
        var rel = victimRelics[r];
        if (rng() < Types.COMBAT_RULES.heroKillLootRules.spiritRelicLootChance) {
          lootSummary.relicsLooted.push(rel.name);
          awardSpiritRelic(state, killerHero, rel.id, victim.name + '에게서 강탈한');
        } else {
          lootSummary.relicsVanished.push(rel.name);
          state.vanishedRelics.push({
            id: rel.id,
            name: rel.name,
            vanishedTurn: state.turn,
            previousOwnerId: victim.id,
            previousOwnerName: victim.fullName,
            killerName: killerHero.fullName
          });
          pushBroadcast(
            state,
            Types.BROADCAST_CATEGORIES.RELIC_VANISHED,
            '💥 격전의 여파로 영물 『' + rel.name + '』이(가) 산산조각 나 대륙에서 영구 소멸했습니다!',
            { actorId: killerHero.id, x: victim.x, y: victim.y }
          );
        }
      }

      syncHeroStats(killerHero, state, { grantMaxHpDelta: true, grantArmorDelta: true });

      var killXp = Types.COMBAT_RULES.heroKillLootRules.baseKillXp +
        victim.level * Types.COMBAT_RULES.heroKillLootRules.perVictimLevelKillXp;
      gainXp(state, killerHero, killXp);
    } else {
      // Slain by monster or mutual destruction: Spirit Relics shatter rather than littering the ground!
      var droppedRelics = victim.spiritRelics.slice();
      victim.spiritRelics = [];
      victim.hasRelicAura = false;
      for (var dr = 0; dr < droppedRelics.length; dr++) {
        var dRel = droppedRelics[dr];
        state.vanishedRelics.push({
          id: dRel.id,
          name: dRel.name,
          vanishedTurn: state.turn,
          previousOwnerId: victim.id,
          previousOwnerName: victim.fullName,
          killerName: killerName
        });
        pushBroadcast(
          state,
          Types.BROADCAST_CATEGORIES.RELIC_VANISHED,
          '💥 주인을 잃은 영물 『' + dRel.name + '』이(가) 폭주하여 영구 소멸했습니다!',
          { x: victim.x, y: victim.y }
        );
      }
    }

    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.HERO_SLAIN,
      '💀 ' + victim.fullName + '이(가) ' + killerName + '과의 사투 끝에 아르카디아에서 영구 탈락했습니다!',
      { actorId: killerHero ? killerHero.id : victim.id, x: victim.x, y: victim.y }
    );

    var aliveRem = 0;
    for (var ar = 0; ar < state.heroes.length; ar++) {
      if (state.heroes[ar].alive) aliveRem++;
    }
    if (aliveRem === 3 || aliveRem === 2) {
      pushBroadcast(
        state,
        Types.BROADCAST_CATEGORIES.CORONATION_WARNING,
        '⚔️ [패권 승리 임박] 대륙 생존 영웅이 단 ' + aliveRem + '명 남았습니다! 최후의 1인이 되면 즉시 패권 승리합니다!',
        { actorId: killerHero ? killerHero.id : victim.id, x: victim.x, y: victim.y }
      );
    }

    updateAllSuzerains(state, false);
    return lootSummary;
  }

  function handleMonsterDeath(state, monster, killerHero, killerTempBuff, rng) {
    if (!monster) return null;

    // Remove from `state.monsters` if present
    for (var i = state.monsters.length - 1; i >= 0; i--) {
      if (state.monsters[i].id === monster.id) {
        state.monsters.splice(i, 1);
        break;
      }
    }

    if (!killerHero || !killerHero.alive) return null;

    var loot = {
      gold: monster.goldReward,
      xp: monster.xpReward,
      gearDropped: null,
      spiritRelicDropped: null
    };

    killerHero.monstersSlain += 1;
    killerHero.gold += monster.goldReward;

    if (killerTempBuff) {
      if (Types.safeInt(killerTempBuff.bonusGoldOnKill, 0) > 0) {
        killerHero.gold += killerTempBuff.bonusGoldOnKill;
        loot.gold += killerTempBuff.bonusGoldOnKill;
      }
      if (Types.safeInt(killerTempBuff.permHpOnKill, 0) > 0) {
        killerHero.permHpBonus = Types.safeInt(killerHero.permHpBonus, 0) + killerTempBuff.permHpOnKill;
        syncHeroStats(killerHero, state, { grantMaxHpDelta: true });
      }
    }

    if (rng() < monster.gearDropChance) {
      var gear = rollGearDrop(monster.tier, rng);
      grantGearToHero(state, killerHero, gear);
      loot.gearDropped = gear.name;
    }

    if (monster.category === 'WILD') {
      killerHero.subjugationProof = Types.safeInt(killerHero.subjugationProof, 0) + 1;
    } else if (monster.category === 'CAMP') {
      killerHero.subjugationProof = Types.safeInt(killerHero.subjugationProof, 0) + 2;
      var campCell = mutateTile(state, monster.x, monster.y);
      if (campCell.tileId === Types.TILE_TYPES.BANDIT_CAMP) {
        campCell.tileId = Types.TILE_TYPES.RUINS;
      }
      campCell.trace = state.turn + '턴 · ' + killerHero.name + '이(가) 야만인 야영지를 토벌함';

      // Nearby city gratitude favor
      var nearestCity = null;
      var bestDist = 14;
      for (var c = 0; c < state.cityStates.length; c++) {
        var cs = state.cityStates[c];
        if (cs.isRuined) continue;
        var d = Types.manhattanDist(monster.x, monster.y, cs.x, cs.y);
        if (d < bestDist) {
          bestDist = d;
          nearestCity = cs;
        }
      }
      if (nearestCity) {
        nearestCity.favorByHero[killerHero.id] = Types.clamp(
          Types.safeInt(nearestCity.favorByHero[killerHero.id], 0) + 12,
          0,
          100
        );
        updateAllSuzerains(state, false);
      }
    } else if (monster.category === 'WORLD_BOSS') {
      killerHero.bossKills += 1;
      var bossCell = mutateTile(state, monster.x, monster.y);
      if (bossCell.tileId === Types.TILE_TYPES.BOSS_DUNGEON) {
        bossCell.tileId = Types.TILE_TYPES.RUINS;
      }
      bossCell.trace = state.turn + '턴 · ' + killerHero.fullName + '이(가) 고대 적룡을 토벌함!';

      pushBroadcast(
        state,
        Types.BROADCAST_CATEGORIES.BOSS_SLAIN,
        '🐉 [위업] ' + killerHero.fullName + '이(가) 고대 적룡 월드보스를 단독 토벌했습니다!',
        { actorId: killerHero.id, x: monster.x, y: monster.y }
      );

      if (monster.spiritRelicId) {
        loot.spiritRelicDropped = monster.spiritRelicId;
        awardSpiritRelic(state, killerHero, monster.spiritRelicId, '적룡 수호');
      }
    } else if (monster.category === 'VAULT_GUARD') {
      var vaultCell = mutateTile(state, monster.x, monster.y);
      vaultCell.trace = state.turn + '턴 · ' + killerHero.fullName + '이(가) 제국 비고 수호대장을 격파함!';
      if (monster.spiritRelicId) {
        loot.spiritRelicDropped = monster.spiritRelicId;
        awardSpiritRelic(state, killerHero, monster.spiritRelicId, '제국 비고');
      }
    } else if (monster.category === 'CENTRAL_RAID') {
      var raidCell = mutateTile(state, monster.x, monster.y);
      raidCell.trace = state.turn + '턴 · ' + killerHero.fullName + '이(가) 심연의 재앙룡 바하무트의 막타를 꽂음!';
      if (!state.centralRaid) {
        state.centralRaid = {
          status: 'SLAIN',
          telegraph: null,
          lastEvent: null,
          cycleStep: 0,
          slayerId: killerHero.id,
          slayerName: killerHero.fullName,
          slainTurn: state.turn,
          deathX: monster.x,
          deathY: monster.y
        };
      } else {
        state.centralRaid.status = 'SLAIN';
        state.centralRaid.telegraph = null;
        state.centralRaid.slayerId = killerHero.id;
        state.centralRaid.slayerName = killerHero.fullName;
        state.centralRaid.slainTurn = state.turn;
        state.centralRaid.deathX = monster.x;
        state.centralRaid.deathY = monster.y;
      }
      state.centralRaid.lastEvent = {
        turn: state.turn,
        type: 'SLAIN',
        x: monster.x,
        y: monster.y,
        footprintWidth: monster.footprintWidth || 2,
        footprintHeight: monster.footprintHeight || 2,
        slayerId: killerHero.id,
        slayerName: killerHero.fullName,
        slayerShortName: killerHero.name,
        slayerX: killerHero.x,
        slayerY: killerHero.y,
        spriteFrame: monster.spriteFrame
      };
      killerHero.bossKills += 1;
      killerHero.raidSlayerCount = Types.safeInt(killerHero.raidSlayerCount, 0) + 1;
      var dsCfg = Types.CENTRAL_RAID_CONFIG.dragonSoulBuff;
      var dsDuration = dsCfg.durationTurns || 30;
      killerHero.dragonSoulTurns = dsDuration + 1; // +1 because tickEndOfWorldTurnSystems ticks down at end of turn
      killerHero.shield = true;
      syncHeroStats(killerHero, state, { grantMaxHpDelta: true, grantArmorDelta: true });
      killerHero.hp = Types.clamp(killerHero.hp + Math.ceil(killerHero.maxHp * 0.3), 1, killerHero.maxHp);

      // Reward RAID coalition partners with Ally Bond before clearing RAID coalition pacts
      var raidBonded = {};
      for (var rh = 0; rh < state.heroes.length; rh++) {
        var otherHero = state.heroes[rh];
        if (!otherHero) continue;
        if (otherHero.coalitionPact && otherHero.coalitionPact.targetType === 'RAID') {
          var rpId = otherHero.coalitionPact.partnerId;
          if (otherHero.id === killerHero.id && rpId && !raidBonded[rpId]) {
            var rpHero = getHeroById(state, rpId);
            if (rpHero && rpHero.alive) {
              raidBonded[rpId] = true;
              grantAllyBond(state, killerHero, rpHero, 45, '심연의 재앙룡 바하무트 공동 토벌');
            }
          } else if (rpId === killerHero.id && otherHero.alive && !raidBonded[otherHero.id]) {
            raidBonded[otherHero.id] = true;
            grantAllyBond(state, killerHero, otherHero, 45, '심연의 재앙룡 바하무트 공동 토벌');
          }
          otherHero.coalitionPact = null;
        }
        if (otherHero.alive && otherHero.id !== killerHero.id) {
          killerHero.encounterCooldowns[otherHero.id] = Math.max(Types.safeInt(killerHero.encounterCooldowns[otherHero.id], 0), 3);
          otherHero.encounterCooldowns[killerHero.id] = Math.max(Types.safeInt(otherHero.encounterCooldowns[killerHero.id], 0), 3);
        }
      }

      var awarded = awardUnclaimedSpiritRelicOrBonus(state, killerHero, '바하무트 토벌 보상', { atk: 4, maxArmor: 1, maxHp: 8 });
      var rewardNote = awarded && awarded.type === 'RELIC' && awarded.relic
        ? (' · 고대 영물 『' + awarded.relic.name + '』 획득!')
        : ' · 용신의 축복(+4공/+1방/+8체) 획득!';
      pushBroadcast(
        state,
        Types.BROADCAST_CATEGORIES.DRAGON_SOUL,
        '🔥🐉 [용신의 화신 각성!] ' + killerHero.fullName + '이(가) 『심연의 재앙룡 바하무트』의 막타를 꽂아 ' +
          dsDuration + '턴간 『용신의 화신』으로 각성했습니다! (HP 30% 회복·이속 2배' + rewardNote + ')',
        { actorId: killerHero.id, x: monster.x, y: monster.y }
      );
      maybeSpawnHiddenVampireBoss(state, rng);
    } else if (monster.category === 'HIDDEN_BOSS') {
      var hbCell = mutateTile(state, monster.x, monster.y);
      hbCell.trace = state.turn + '턴 · ' + killerHero.fullName + '이(가) 진조 흡혈마제 노스페라투를 토벌함!';
      killerHero.bossKills += 1;
      killerHero.hiddenBossKills = Types.safeInt(killerHero.hiddenBossKills, 0) + 1;
      var hbReward = (Types.HIDDEN_BOSS_CONFIG && Types.HIDDEN_BOSS_CONFIG.crimsonSovereignReward) || {};
      killerHero.permAtkBonus = Types.safeInt(killerHero.permAtkBonus, 0) + (hbReward.permAtkBonus || 10);
      killerHero.permHpBonus = Types.safeInt(killerHero.permHpBonus, 0) + (hbReward.permMaxHpBonus || 25);
      syncHeroStats(killerHero, state, { grantMaxHpDelta: true, grantArmorDelta: true });
      killerHero.hp = Types.clamp(killerHero.hp + Math.ceil(killerHero.maxHp * 0.3), 1, killerHero.maxHp);
      killerHero.shield = true;

      if (!state.hiddenChallenge) {
        state.hiddenChallenge = {};
      }
      state.hiddenChallenge.status = 'SLAIN';
      state.hiddenChallenge.slayerId = killerHero.id;
      state.hiddenChallenge.slayerName = killerHero.fullName;
      state.hiddenChallenge.slainTurn = state.turn;
      state.hiddenChallenge.lastEvent = {
        turn: state.turn,
        type: 'SLAIN',
        x: monster.x,
        y: monster.y,
        slayerId: killerHero.id,
        slayerName: killerHero.fullName,
        spriteFrame: monster.spriteFrame
      };

      pushBroadcast(
        state,
        Types.BROADCAST_CATEGORIES.HIDDEN_BOSS,
        '🩸👑 [신화 달성: 혈월의 정복자!] ' + killerHero.fullName + '이(가) 불가능이라 불리던 히든 보스 『진조 흡혈마제 노스페라투』를 1:1 혈투 끝에 토벌하고 진정한 대륙의 신화가 되었습니다! (+1,000점)',
        { actorId: killerHero.id, x: monster.x, y: monster.y }
      );

      if (state.continuedAfterVictory && killerHero.isPlayer) {
        state.winner = buildWinnerSummary(killerHero, Types.VICTORY_TYPES.DOMINATION, state);
        state.postMortemChronicle = buildChronicleObject(state, state.winner, 0);
        state.status = 'VICTORY';
      }
    }

    gainXp(state, killerHero, monster.xpReward);
    return loot;
  }

  function countAliveHeroes(state) {
    if (!state || !Array.isArray(state.heroes)) return 0;
    var count = 0;
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i] && state.heroes[i].alive) count++;
    }
    return count;
  }

  function getAllyBond(hero, otherId) {
    if (!hero || !otherId || !hero.allyBonds) return 0;
    return Types.clamp(Types.safeInt(hero.allyBonds[otherId], 0), 0, 100);
  }

  function grantAllyBond(state, heroA, heroB, amount, reasonLabel) {
    if (!heroA || !heroB || heroA.id === heroB.id || !heroA.alive || !heroB.alive) return 0;
    if (!heroA.allyBonds) heroA.allyBonds = {};
    if (!heroB.allyBonds) heroB.allyBonds = {};
    var delta = Math.max(1, Types.safeInt(amount, 30));
    var nextA = Types.clamp(Types.safeInt(heroA.allyBonds[heroB.id], 0) + delta, 0, 100);
    var nextB = Types.clamp(Types.safeInt(heroB.allyBonds[heroA.id], 0) + delta, 0, 100);
    heroA.allyBonds[heroB.id] = nextA;
    heroB.allyBonds[heroA.id] = nextB;
    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.ALLIANCE,
      '🤝✨ [전우애 상승] ' + heroA.name + '와(과) ' + heroB.name + '이(가) ' + reasonLabel + '으로 깊은 신뢰를 쌓았습니다! (호감도 ' + nextA + ' · 상호 공격 우선순위 대폭 하락)',
      { actorId: heroA.id, x: heroA.x, y: heroA.y }
    );
    return nextA;
  }

  function getCoalitionAssistHero(state, attacker, defender) {
    if (!state || !attacker || !defender || !attacker.isHero || !attacker.coalitionPact) return null;
    var pact = attacker.coalitionPact;
    if (Types.safeInt(pact.turnsLeft, 0) <= 0) return null;

    var matchesTarget = (pact.targetType === 'HERO' && defender.isHero && defender.id === pact.targetId) ||
      (pact.targetType === 'RAID' && !defender.isHero && defender.category === 'CENTRAL_RAID');
    if (!matchesTarget) return null;

    var partner = getHeroById(state, pact.partnerId);
    if (!partner || !partner.alive || partner.id === attacker.id) return null;
    var range = Types.COALITION_CONFIG.assistRangeTiles || 3;
    if (Types.chebyshevDistToEntity(partner.x, partner.y, defender) <= range) {
      return partner;
    }
    return null;
  }

  function resolveClash(state, attacker, defender, context, rng) {
    var ctx = context || {};
    attacker.lastCombatTurn = state.turn;
    defender.lastCombatTurn = state.turn;
    if (attacker.isHero) syncHeroStats(attacker, state);
    if (defender.isHero) syncHeroStats(defender, state);

    // Breaking truce or attacking a bonded ally triggers Betrayal / breaks trust
    if (attacker.isHero && defender.isHero) {
      if (attacker.allyBonds && attacker.allyBonds[defender.id]) delete attacker.allyBonds[defender.id];
      if (defender.allyBonds && defender.allyBonds[attacker.id]) delete defender.allyBonds[attacker.id];
      if ((attacker.truces && attacker.truces[defender.id] > 0) || (defender.truces && defender.truces[attacker.id] > 0)) {
        delete attacker.truces[defender.id];
        delete defender.truces[attacker.id];
        pushBroadcast(
          state,
          Types.BROADCAST_CATEGORIES.BETRAYAL,
          '🗡️ [배신] ' + attacker.fullName + '이(가) 불가침 맹약을 깨고 ' + defender.name + '의 등 뒤를 기습했습니다!',
          { actorId: attacker.id, x: defender.x, y: defender.y }
        );
      }
    }

    var assistHero = getCoalitionAssistHero(state, attacker, defender);
    var clash = Types.previewClash(attacker, defender, { assistHero: assistHero });
    var atkTempBuff = attacker.isHero ? attacker.tempBuff : null;
    var defTempBuff = defender.isHero ? defender.tempBuff : null;

    if (attacker.isHero && attacker.tempBuff) attacker.tempBuff = null;
    if (defender.isHero && defender.tempBuff) defender.tempBuff = null;

    attacker.hp = clash.attackerAfter.hp;
    attacker.armor = clash.attackerAfter.armor;
    attacker.shield = clash.attackerAfter.shield;

    defender.hp = clash.defenderAfter.hp;
    defender.armor = clash.defenderAfter.armor;
    defender.shield = clash.defenderAfter.shield;

    if (attacker.isHero && attacker.hp > 0) syncHeroStats(attacker, state);
    if (defender.isHero && defender.hp > 0) syncHeroStats(defender, state);

    var lootSummary = null;
    var defX = defender.x;
    var defY = defender.y;

    if (clash.defenderAfter.died) {
      if (defender.isHero) {
        var preDefGold = Types.safeInt(defender.gold, 0);
        lootSummary = handleHeroDeath(state, defender, attacker, atkTempBuff, rng);
        if (assistHero && assistHero.alive) {
          var assistGold = Math.floor(preDefGold * 0.25);
          assistHero.gold += assistGold;
          gainXp(state, assistHero, 45);
          if (lootSummary) {
            lootSummary.assistPartnerId = assistHero.id;
            lootSummary.assistGold = assistGold;
            lootSummary.assistXp = 45;
          }
        }
      } else if (defender.category !== 'CITY_GUARD') {
        lootSummary = handleMonsterDeath(state, defender, attacker.hp > 0 ? attacker : null, atkTempBuff, rng);
        if (ctx.advanceIntoTile && attacker.isHero && attacker.hp > 0 && !getLivingHeroAt(state, defX, defY, attacker.id)) {
          attacker.x = defX;
          attacker.y = defY;
          applyTileEntryEffects(state, attacker, rng);
        }
      }
    } else if (!defender.isHero && defender.hp > 0) {
      defender.lastAttackedTurn = state.turn;
    }

    if (clash.attackerAfter.died && attacker.isHero) {
      handleHeroDeath(state, attacker, defender, defTempBuff, rng);
    }

    var isPlayerInvolved = Boolean(attacker.isPlayer || defender.isPlayer);
    if (isPlayerInvolved || !state.lastCombatResult || !state.lastCombatResult.isPlayerInvolved) {
      state.lastCombatResult = {
        turn: state.turn,
        mode: ctx.mode || 'MELEE_CLASH',
        isPlayerInvolved: isPlayerInvolved,
        isHeroVsHero: clash.isHeroVsHero,
        attackerId: attacker.id,
        attackerName: attacker.fullName || attacker.name,
        attackerIsHero: Boolean(attacker.isHero),
        attackerX: attacker.x,
        attackerY: attacker.y,
        defenderId: defender.id,
        defenderName: defender.fullName || defender.name,
        defenderIsHero: Boolean(defender.isHero),
        defenderX: defX,
        defenderY: defY,
        attackerStrike: clash.attackerStrike,
        defenderStrike: clash.defenderStrike,
        assistStrike: clash.assistStrike || null,
        attackerAfter: clash.attackerAfter,
        defenderAfter: clash.defenderAfter,
        lootSummary: lootSummary
      };
    }

    return clash;
  }

  // ============================================================================
  // 9. HERO POWERS, CITY INTERACTIONS & ENCOUNTER SYSTEM
  // ============================================================================

  function executeHeroPower(state, hero, action, rng) {
    if (!canUseHeroPower(state, hero.id)) return false;
    var suz = getHeroSuzerainBonusSummary(state, hero.id);
    var pwr = hero.heroPower;
    var effectiveCd = Math.max(2, Types.safeInt(pwr.cooldown, 4) - suz.cooldownReduction);

    if (pwr.effectType === 'SHIELD_AND_HEAL') {
      hero.shield = true;
      hero.hp = Types.clamp(hero.hp + Types.safeInt(pwr.heal, 3), 1, hero.maxHp);
      if (Types.safeInt(pwr.tempAtk, 0) > 0) {
        hero.tempBuff = {
          id: pwr.id,
          atk: Types.safeInt(pwr.tempAtk, 4),
          keywords: pwr.tempKeywords ? pwr.tempKeywords.slice() : [],
          turnsLeft: Types.safeInt(pwr.buffDurationTurns, 3) + 1,
          bonusGoldOnKill: 0,
          permHpOnKill: 0,
          killHeal: 0
        };
      }
      syncHeroStats(hero, state);
    } else if (pwr.effectType === 'SELF_COST_BUFF') {
      var selfCost = Types.safeInt(pwr.hpCost, 0);
      if (selfCost > 0) {
        hero.hp = Math.max(1, hero.hp - selfCost);
      }
      hero.tempBuff = {
        id: pwr.id,
        atk: Types.safeInt(pwr.tempAtk, 5),
        keywords: pwr.tempKeywords ? pwr.tempKeywords.slice() : [Types.KEYWORDS.PIERCE],
        turnsLeft: Types.safeInt(pwr.buffDurationTurns, 3) + 1,
        bonusGoldOnKill: 0,
        permHpOnKill: 0,
        killHeal: Types.safeInt(pwr.killHeal, 0)
      };
      syncHeroStats(hero, state);
    } else if (pwr.effectType === 'AMBUSH_BUFF') {
      hero.tempBuff = {
        id: pwr.id,
        atk: Types.safeInt(pwr.tempAtk, 2),
        keywords: pwr.tempKeywords ? pwr.tempKeywords.slice() : [Types.KEYWORDS.FIRST_STRIKE],
        turnsLeft: Types.safeInt(pwr.buffDurationTurns, 3) + 1,
        bonusGoldOnKill: Types.safeInt(pwr.killBonusGold, 30),
        permHpOnKill: 0
      };
      syncHeroStats(hero, state);
    } else if (pwr.effectType === 'RANGED_ARCANE_STRIKE') {
      var candidates = findArcaneBoltTargets(state, hero);
      if (candidates.length === 0) return false;

      var chosen = null;
      var payload = (action && action.payload) || action || {};
      if (payload.targetId) {
        for (var i = 0; i < candidates.length; i++) {
          if (candidates[i].id === payload.targetId) {
            chosen = candidates[i];
            break;
          }
        }
      }
      if (!chosen && payload.targetX !== undefined && payload.targetY !== undefined) {
        for (var j = 0; j < candidates.length; j++) {
          if (candidates[j].x === payload.targetX && candidates[j].y === payload.targetY) {
            chosen = candidates[j];
            break;
          }
        }
      }
      syncHeroStats(hero, state);
      var baseFixed = Types.safeInt(pwr.baseFixedDamage, 3);
      var perLvDmg = Types.safeInt(pwr.perLevelDamage, 1);
      var scaledAtk = Math.max(3, baseFixed + Types.safeInt(hero.level, 1) * perLvDmg);
      var rangedKw = [];
      for (var rk = 0; rk < hero.keywords.length; rk++) {
        if (hero.keywords[rk] !== Types.KEYWORDS.LIFESTEAL) {
          rangedKw.push(hero.keywords[rk]);
        }
      }
      var rangedCaster = {
        atk: scaledAtk,
        hp: hero.hp,
        maxHp: hero.maxHp,
        keywords: rangedKw,
        combatRole: hero.combatRole
      };

      if (!chosen) {
        // Auto-select killable target first, then lowest HP enemy
        candidates.sort(function (a, b) {
          var hitA = Types.previewSingleHit(rangedCaster, a, {
            isHeroVsHero: Boolean(a.isHero),
            extraBonusDamage: Types.safeInt(pwr.bonusDamage, 0),
            extraIgnoreArmor: Types.safeInt(pwr.ignoreArmor, 1)
          });
          var hitB = Types.previewSingleHit(rangedCaster, b, {
            isHeroVsHero: Boolean(b.isHero),
            extraBonusDamage: Types.safeInt(pwr.bonusDamage, 0),
            extraIgnoreArmor: Types.safeInt(pwr.ignoreArmor, 1)
          });
          var killA = hitA.nextDefenderHp <= 0 ? 1 : 0;
          var killB = hitB.nextDefenderHp <= 0 ? 1 : 0;
          if (killA !== killB) return killB - killA;
          return a.hp - b.hp;
        });
        chosen = candidates[0];
      }

      var hit = Types.previewSingleHit(rangedCaster, chosen, {
        isHeroVsHero: Boolean(chosen.isHero),
        extraBonusDamage: Types.safeInt(pwr.bonusDamage, 0),
        extraIgnoreArmor: Types.safeInt(pwr.ignoreArmor, 1)
      });

      chosen.hp = hit.nextDefenderHp;
      chosen.armor = hit.nextDefenderArmor;
      chosen.shield = hit.nextDefenderShield;
      chosen.lastCombatTurn = state.turn;

      var loot = null;
      if (chosen.hp <= 0) {
        if (chosen.isHero) {
          loot = handleHeroDeath(state, chosen, hero, hero.tempBuff, rng);
        } else {
          loot = handleMonsterDeath(state, chosen, hero, hero.tempBuff, rng);
        }
      } else if (chosen.isHero) {
        syncHeroStats(chosen, state);
      } else if (chosen.hp > 0) {
        chosen.lastAttackedTurn = state.turn;
      }

      var boltPlayerInvolved = Boolean(hero.isPlayer || chosen.isPlayer);
      if (boltPlayerInvolved || !state.lastCombatResult || !state.lastCombatResult.isPlayerInvolved) {
        state.lastCombatResult = {
          turn: state.turn,
          mode: 'ARCANE_BOLT',
          isPlayerInvolved: boltPlayerInvolved,
          isHeroVsHero: Boolean(chosen.isHero),
          attackerId: hero.id,
          attackerName: hero.fullName,
          attackerIsHero: true,
          attackerX: hero.x,
          attackerY: hero.y,
          defenderId: chosen.id,
          defenderName: chosen.fullName || chosen.name,
          defenderIsHero: Boolean(chosen.isHero),
          defenderX: chosen.x,
          defenderY: chosen.y,
          attackerStrike: hit,
          defenderStrike: null,
          attackerAfter: { hp: hero.hp, armor: hero.armor, shield: hero.shield, hpLost: 0, died: false },
          defenderAfter: { hp: chosen.hp, armor: chosen.armor, shield: chosen.shield, hpLost: hit.hpDamage, died: chosen.hp <= 0 },
          lootSummary: loot
        };
      }
    } else if (pwr.effectType === 'REVEAL_AND_SNIPE') {
      var revRad = Types.safeInt(pwr.revealRadius, 8);
      for (var dy = -revRad; dy <= revRad; dy++) {
        for (var dx = -revRad; dx <= revRad; dx++) {
          var rx = hero.x + dx;
          var ry = hero.y + dy;
          if (!Types.inBounds(rx, ry, state.width, state.height)) continue;
          recordKnownCoord(hero, rx, ry, state.width, state.passableTileCount);
          if (hero.isPlayer && state.grid[ry][rx].fog === Types.FOG_STATES.UNEXPLORED) {
            mutateTile(state, rx, ry).fog = Types.FOG_STATES.EXPLORED;
          }
        }
      }

      // Ping nearest Spirit Relic or Treasure Shrine
      var bestPoi = null;
      var bestPoiDist = 9999;
      for (var wr = 0; wr < state.worldRelics.length; wr++) {
        var relObj = state.worldRelics[wr];
        var dRel = Types.manhattanDist(hero.x, hero.y, relObj.x, relObj.y);
        if (dRel < bestPoiDist) {
          bestPoiDist = dRel;
          bestPoi = { x: relObj.x, y: relObj.y, label: relObj.name };
        }
      }
      if (!bestPoi) {
        for (var sy = 0; sy < state.height; sy++) {
          for (var sx = 0; sx < state.width; sx++) {
            if (state.grid[sy][sx].tileId === Types.TILE_TYPES.SHRINE) {
              var ds = Types.manhattanDist(hero.x, hero.y, sx, sy);
              if (ds < bestPoiDist) {
                bestPoiDist = ds;
                bestPoi = { x: sx, y: sy, label: '황금 보물 유적' };
              }
            }
          }
        }
      }
      if (bestPoi) {
        hero.lastPingTarget = bestPoi;
        if (hero.isPlayer) {
          for (var py = -1; py <= 1; py++) {
            for (var px = -1; px <= 1; px++) {
              if (Types.inBounds(bestPoi.x + px, bestPoi.y + py, state.width, state.height)) {
                if (state.grid[bestPoi.y + py][bestPoi.x + px].fog === Types.FOG_STATES.UNEXPLORED) {
                  mutateTile(state, bestPoi.x + px, bestPoi.y + py).fog = Types.FOG_STATES.EXPLORED;
                }
              }
            }
          }
        }
      }

      hero.tempBuff = {
        id: pwr.id,
        atk: Types.safeInt(pwr.tempAtk, 2),
        keywords: pwr.tempKeywords ? pwr.tempKeywords.slice() : [Types.KEYWORDS.FIRST_STRIKE],
        turnsLeft: Types.safeInt(pwr.buffDurationTurns, 3) + 1,
        bonusGoldOnKill: 0,
        permHpOnKill: 0
      };
      syncHeroStats(hero, state);
    } else if (pwr.effectType === 'DIPLOMATIC_EDICT') {
      var targetCity = getAdjacentCity(state, hero);
      if (!targetCity) {
        var bestCDist = 9999;
        for (var c = 0; c < state.cityStates.length; c++) {
          var cs = state.cityStates[c];
          if (cs.isRuined) continue;
          var isExplored = hero.isPlayer
            ? state.grid[cs.y][cs.x].fog >= Types.FOG_STATES.EXPLORED
            : hero.knownCoords.indexOf(cs.y * state.width + cs.x) !== -1;
          var distC = Types.manhattanDist(hero.x, hero.y, cs.x, cs.y);
          if (isExplored && distC < bestCDist) {
            bestCDist = distC;
            targetCity = cs;
          }
        }
      }
      if (!targetCity) {
        // Fallback to nearest non-ruined city on continent via royal courier
        var nearDist = 9999;
        for (var c2 = 0; c2 < state.cityStates.length; c2++) {
          var cs2 = state.cityStates[c2];
          if (cs2.isRuined) continue;
          var d2 = Types.manhattanDist(hero.x, hero.y, cs2.x, cs2.y);
          if (d2 < nearDist) {
            nearDist = d2;
            targetCity = cs2;
          }
        }
        if (targetCity && hero.isPlayer && state.grid[targetCity.y][targetCity.x].fog === Types.FOG_STATES.UNEXPLORED) {
          mutateTile(state, targetCity.x, targetCity.y).fog = Types.FOG_STATES.EXPLORED;
        }
      }

      if (targetCity) {
        targetCity.favorByHero[hero.id] = Types.clamp(
          Types.safeInt(targetCity.favorByHero[hero.id], 0) + Types.safeInt(pwr.favorGain, 25),
          0,
          100
        );
        updateAllSuzerains(state, false);
      }

      hero.hp = Types.clamp(hero.hp + Types.safeInt(pwr.heal, 2), 1, hero.maxHp);
      hero.shopDiscountBuff = {
        ratio: pwr.discountRatio || 0.3,
        turnsLeft: Types.safeInt(pwr.discountTurns, 5) + 1
      };
      syncHeroStats(hero, state);
    } else if (pwr.effectType === 'LIFESTEAL_AND_GROW') {
      hero.tempBuff = {
        id: pwr.id,
        atk: Types.safeInt(pwr.tempAtk, 2),
        keywords: pwr.tempKeywords ? pwr.tempKeywords.slice() : [Types.KEYWORDS.LIFESTEAL],
        turnsLeft: Types.safeInt(pwr.buffDurationTurns, 3) + 1,
        bonusGoldOnKill: 0,
        permHpOnKill: Types.safeInt(pwr.killPermMaxHp, 2)
      };
      syncHeroStats(hero, state);
    } else if (pwr.effectType === 'TRANSMUTE_ELIXIR') {
      hero.hp = Types.clamp(hero.hp + Types.safeInt(pwr.heal, 5), 1, hero.maxHp);
      var gCost = Types.safeInt(pwr.goldCostForPermAtk, 40);
      if (hero.gold >= gCost) {
        hero.gold = Math.max(0, hero.gold - gCost);
        var curPermAtk = Number.isFinite(Number(hero.permAtkBonus)) ? Number(hero.permAtkBonus) : 0;
        var gainPermAtk = Number.isFinite(Number(pwr.permAtkGain)) ? Number(pwr.permAtkGain) : 0.5;
        hero.permAtkBonus = Math.round((curPermAtk + gainPermAtk) * 10) / 10;
      }
      syncHeroStats(hero, state, { grantArmorDelta: true });
      hero.armor = Math.min(hero.maxArmor, hero.armor + 2);
    }

    // Add +1 because `advanceWorldTurn` ticks powerCooldown down by 1 at end of turn
    hero.powerCooldown = effectiveCd + 1;
    return true;
  }

  function executeCityInteraction(state, hero, city, subAction, gearId, rng) {
    if (!hero || !hero.alive || !city || city.isRuined || city.isClosed) return false;
    if (Types.chebyshevDist(hero.x, hero.y, city.x, city.y) > 1) return false;

    if (subAction === Types.CITY_SUB_ACTIONS.DONATE_GOLD) {
      var donateCost = getDiscountedPrice(state, hero, city, Types.CITY_STATE_CONFIG.donateGoldCost);
      if (hero.gold < donateCost) return false;
      hero.gold -= donateCost;
      city.favorByHero[hero.id] = Types.clamp(
        Types.safeInt(city.favorByHero[hero.id], 0) + Types.CITY_STATE_CONFIG.donateFavorGain,
        0,
        100
      );
      gainXp(state, hero, Types.CITY_STATE_CONFIG.donateXpGain);
      updateAllSuzerains(state, false);
      if (city.suzerainId === hero.id) {
        hero.hp = Types.clamp(hero.hp + Math.ceil(hero.maxHp * 0.3), 1, hero.maxHp);
      } else {
        hero.hp = Types.clamp(hero.hp + 2, 1, hero.maxHp);
      }
      return true;
    }

    if (subAction === Types.CITY_SUB_ACTIONS.BUY_POTION) {
      if (hero.potions >= Types.PROGRESSION.potions.maxPotions) return false;
      var potCost = getDiscountedPrice(state, hero, city, Types.PROGRESSION.potions.shopPrice);
      if (hero.gold < potCost) return false;
      hero.gold -= potCost;
      hero.potions += 1;
      city.favorByHero[hero.id] = Types.clamp(Types.safeInt(city.favorByHero[hero.id], 0) + 4, 0, 100);
      updateAllSuzerains(state, false);
      return true;
    }

    if (subAction === Types.CITY_SUB_ACTIONS.BUY_GEAR) {
      var chosenGear = (gearId && Types.GEAR_BY_ID[gearId]) || Types.GEAR_BY_ID[city.shopGearId] || rollGearDrop(2, rng);
      var baseCost = gearId && Types.GEAR_BY_ID[gearId]
        ? chosenGear.price
        : Types.CITY_STATE_CONFIG.buyGearCost;
      var gearCost = getDiscountedPrice(state, hero, city, baseCost);
      if (hero.gold < gearCost) return false;
      hero.gold -= gearCost;
      grantGearToHero(state, hero, chosenGear);
      city.shopGearId = rollGearDrop(2, rng).id;
      city.favorByHero[hero.id] = Types.clamp(Types.safeInt(city.favorByHero[hero.id], 0) + 6, 0, 100);
      updateAllSuzerains(state, false);
      return true;
    }

    if (subAction === Types.CITY_SUB_ACTIONS.COMPLETE_QUEST) {
      if (!canCompleteCityQuest(state, hero, city)) return false;
      var q = city.quest;
      if (q.type === 'TRIBUTE_GOLD') {
        var tCost = getDiscountedPrice(state, hero, city, q.goldCost || 45);
        hero.gold = Math.max(0, hero.gold - tCost);
      } else if (q.type === 'SLAY_CAMP') {
        hero.subjugationProof = Math.max(0, Types.safeInt(hero.subjugationProof, 0) - 1);
      } else if (q.type === 'HUNT_BOUNTY') {
        hero.bountyProof = Math.max(0, Types.safeInt(hero.bountyProof, 0) - 1);
        hero.gold += 40;
      }

      hero.questsCompleted += 1;
      city.favorByHero[hero.id] = Types.clamp(
        Types.safeInt(city.favorByHero[hero.id], 0) + Types.safeInt(q.favorGain, 25),
        0,
        100
      );
      gainXp(state, hero, Types.safeInt(q.xpGain, 25));
      city.quest = generateCityQuest(state, city, rng);
      updateAllSuzerains(state, false);
      if (city.suzerainId === hero.id) {
        hero.hp = Types.clamp(hero.hp + Math.ceil(hero.maxHp * 0.3), 1, hero.maxHp);
      }
      return true;
    }

    if (subAction === Types.CITY_SUB_ACTIONS.PLUNDER_CITY) {
      city.favorByHero[hero.id] = 0;
      if (city.suzerainId === hero.id) {
        city.suzerainId = null;
        updateAllSuzerains(state, true);
      }

      if (!city.guard || city.guard.hp <= 0) {
        city.guard = createMonsterInstance(state, 'guard_captain', city.x, city.y, {
          id: 'guard_' + city.id,
          name: city.name + ' 수비대장',
          cityId: city.id
        });
      }

      city.guard.lastAttackedTurn = state.turn;
      var atkBuffBefore = hero.tempBuff;
      var clash = resolveClash(state, hero, city.guard, { mode: 'CITY_PLUNDER', targetX: city.x, targetY: city.y }, rng);

      if (clash.defenderAfter.died && hero.alive) {
        var plunderGold = Types.CITY_STATE_CONFIG.plunderRewardGold +
          (atkBuffBefore ? Types.safeInt(atkBuffBefore.bonusGoldOnKill, 0) : 0);
        if (atkBuffBefore && Types.safeInt(atkBuffBefore.permHpOnKill, 0) > 0) {
          hero.permHpBonus = Types.safeInt(hero.permHpBonus, 0) + atkBuffBefore.permHpOnKill;
        }
        hero.gold += plunderGold;
        hero.notoriety = Types.clamp(hero.notoriety + Types.CITY_STATE_CONFIG.plunderNotoriety, 0, 9999);
        hero.citiesPlundered = Types.safeInt(hero.citiesPlundered, 0) + 1;

        var epicGear = rollGearDrop(3, rng);
        grantGearToHero(state, hero, epicGear);
        gainXp(state, hero, city.guard.xpReward);

        city.isRuined = true;
        city.ruinedTurnsLeft = Types.CITY_STATE_CONFIG.ruinedRecoveryTurns;
        city.suzerainId = null;

        var ruinCell = mutateTile(state, city.x, city.y);
        ruinCell.tileId = Types.TILE_TYPES.RUINED_CITY;
        ruinCell.trace = state.turn + '턴 · ' + hero.fullName + '이(가) 『' + city.name + '』을(를) 약탈해 불태움!';

        updateAllSuzerains(state, true);

        pushBroadcast(
          state,
          Types.BROADCAST_CATEGORIES.PLUNDER,
          '🔥 [도시 약탈] ' + hero.fullName + '이(가) 『' + city.name + '』을(를) 함락·약탈했습니다! (현상금 ' + hero.notoriety + 'G 수배)',
          { actorId: hero.id, x: city.x, y: city.y }
        );

        // Alert other cities to issue HUNT_BOUNTY quests
        for (var k = 0; k < state.cityStates.length; k++) {
          var otherCity = state.cityStates[k];
          if (!otherCity.isRuined && otherCity.quest && otherCity.quest.type !== 'HUNT_BOUNTY' && rng() < 0.5) {
            var qb = Types.CITY_QUEST_TYPES.HUNT_BOUNTY;
            otherCity.quest = {
              type: qb.type,
              name: qb.name + ' (' + hero.name + ')',
              favorGain: qb.favorGain,
              xpGain: qb.xpGain,
              goldCost: 0,
              targetHeroId: hero.id
            };
          }
        }
      }
      return true;
    }

    return false;
  }

  function maybeTriggerPlayerEncounter(state) {
    var player = getPlayer(state);
    if (!player || !player.alive || state.status !== 'PLAYING' || state.activeEncounter) return false;
    if (Types.safeInt(player.escapeGraceTurns, 0) > 0) return false;

    for (var i = 0; i < state.heroes.length; i++) {
      var rival = state.heroes[i];
      if (!rival.alive || rival.isPlayer) continue;
      if (Types.safeInt(rival.escapeGraceTurns, 0) > 0) continue;
      if (Types.manhattanDist(player.x, player.y, rival.x, rival.y) <= 1) {
        // Never pop up an encounter modal against an active Truce Ally or Coalition Partner!
        var isAllied = Boolean(
          (player.truces && Types.safeInt(player.truces[rival.id], 0) > 0) ||
          (player.coalitionPact && player.coalitionPact.partnerId === rival.id && Types.safeInt(player.coalitionPact.turnsLeft, 0) > 0)
        );
        if (isAllied) {
          continue;
        }
        if (player.encounterCooldowns && Types.safeInt(player.encounterCooldowns[rival.id], 0) > 0) {
          continue;
        }
        var classDef = Types.HERO_BY_ID[rival.classId] || Types.HERO_CLASSES[0];
        state.activeEncounter = {
          turn: state.turn,
          rivalId: rival.id,
          rivalName: rival.name,
          rivalFullName: rival.fullName,
          rivalClassName: rival.className,
          rivalSpriteFrame: rival.spriteFrame,
          rivalPersonality: rival.aiPersonality,
          rivalPersonalityLabel: Types.AI_PERSONALITY_LABELS[rival.aiPersonality] || rival.aiPersonality,
          rivalRole: rival.combatRole,
          rivalQuote: classDef.quote,
          rivalStats: {
            level: rival.level,
            atk: rival.atk,
            armor: rival.armor,
            maxArmor: rival.maxArmor,
            hp: rival.hp,
            maxHp: rival.maxHp,
            shield: rival.shield,
            keywords: rival.keywords.slice(),
            spiritRelicsCount: rival.spiritRelics.length,
            notoriety: rival.notoriety
          },
          hasTruce: Boolean(player.truces && player.truces[rival.id] > 0),
          combatPreview: getCombatPreview(state, player.id, rival),
          choices: Types.ENCOUNTER_CHOICE_LIST
        };
        return true;
      }
    }
    return false;
  }

  function resolvePlayerEncounter(state, choiceKey, rng) {
    if (!state.activeEncounter) return false;
    var enc = state.activeEncounter;
    var player = getPlayer(state);
    var rival = getHeroById(state, enc.rivalId);
    state.activeEncounter = null;
    state.activeCoalitionOffer = null;

    if (!player || !player.alive || !rival || !rival.alive) return false;

    player.encounterCooldowns[rival.id] = 12;
    rival.encounterCooldowns[player.id] = 12;

    if (choiceKey === Types.ENCOUNTER_CHOICES.SHARE_MAP) {
      // Exchange explored map tiles
      var rivalCoords = Array.isArray(rival.knownCoords) ? rival.knownCoords : [];
      for (var i = 0; i < rivalCoords.length; i++) {
        var idx = rivalCoords[i];
        var mx = idx % state.width;
        var my = (idx - mx) / state.width;
        if (Types.inBounds(mx, my, state.width, state.height) && state.grid[my][mx].fog === Types.FOG_STATES.UNEXPLORED) {
          mutateTile(state, mx, my).fog = Types.FOG_STATES.EXPLORED;
        }
      }
      // Also guarantee local sector around rival is revealed
      for (var dy = -5; dy <= 5; dy++) {
        for (var dx = -5; dx <= 5; dx++) {
          var rx = rival.x + dx;
          var ry = rival.y + dy;
          if (Types.inBounds(rx, ry, state.width, state.height) && state.grid[ry][rx].fog === Types.FOG_STATES.UNEXPLORED) {
            mutateTile(state, rx, ry).fog = Types.FOG_STATES.EXPLORED;
          }
        }
      }
      gainXp(state, player, 12);
      gainXp(state, rival, 12);
      updatePlayerFog(state);
      return true;
    }

    if (choiceKey === Types.ENCOUNTER_CHOICES.TRADE) {
      if (player.potions < Types.PROGRESSION.potions.maxPotions && player.gold >= 25) {
        player.gold -= 25;
        rival.gold += 25;
        player.potions += 1;
      } else if (player.gold >= 55) {
        player.gold -= 55;
        rival.gold += 55;
        var tradedGear = rival.equipments.length > 0
          ? rival.equipments[rival.equipments.length - 1]
          : rollGearDrop(1, rng);
        grantGearToHero(state, player, tradedGear);
      } else {
        // Mutual field ration & intel trade when low on gold
        player.gold += 15;
        player.hp = Types.clamp(player.hp + 2, 1, player.maxHp);
        rival.hp = Types.clamp(rival.hp + 2, 1, rival.maxHp);
      }
      return true;
    }

    if (choiceKey === Types.ENCOUNTER_CHOICES.TRUCE_ALLY) {
      var rivalClashPreview = Types.previewClash(rival, player);
      var rivalPower = Types.computeHeroCombatPower(rival);
      var playerPower = Types.computeHeroCombatPower(player);
      var rejectTruce = !rivalClashPreview.attackerAfter.died && (
        (rival.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE && (player.notoriety >= 150 || rivalClashPreview.defenderAfter.died)) ||
        (rivalPower >= playerPower * 1.25 && rng() < 0.65)
      );

      if (rejectTruce) {
        pushBroadcast(state, Types.BROADCAST_CATEGORIES.BETRAYAL, rival.fullName + '이(가) 동맹 제안을 거부하고 기습을 감행했습니다!', { actorId: rival.id, x: rival.x, y: rival.y });
        resolveClash(state, rival, player, { mode: 'ENCOUNTER_DUEL' }, rng);
      } else {
        player.truces[rival.id] = 26;
        rival.truces[player.id] = 26;
        pushBroadcast(
          state,
          Types.BROADCAST_CATEGORIES.ALLIANCE,
          '🤝 ' + player.name + '와(과) ' + rival.name + '이(가) 25턴간 불가침 동맹을 체결했습니다.',
          { actorId: player.id, x: player.x, y: player.y }
        );
        updatePlayerFog(state);
      }
      return true;
    }

    if (choiceKey === 'POWER_DUEL') {
      state.activeEncounter = null;
      if (player.alive && player.heroPower && Types.safeInt(player.powerCooldown, 0) <= 0) {
        executeHeroPower(state, player, { targetId: rival.id, targetX: rival.x, targetY: rival.y }, rng);
      }
      if (player.alive && rival.alive) {
        resolveClash(state, player, rival, { mode: 'ENCOUNTER_DUEL' }, rng);
      }
      return true;
    }

    if (choiceKey === Types.ENCOUNTER_CHOICES.DUEL) {
      resolveClash(state, player, rival, { mode: 'ENCOUNTER_DUEL' }, rng);
      return true;
    }

    if (choiceKey === Types.ENCOUNTER_CHOICES.PASS_BY) {
      var passClash = Types.previewClash(rival, player);
      var rivalStronger = Types.computeHeroCombatPower(rival) >= Types.computeHeroCombatPower(player) * 1.1;
      var ambushChance = rival.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE
        ? 0.65
        : (rivalStronger || player.notoriety >= 150 ? 0.55 : 0.25);
      var hostileAmbush = !player.truces[rival.id] &&
        !passClash.attackerAfter.died &&
        (passClash.defenderAfter.died || rng() < ambushChance);

      if (hostileAmbush) {
        resolveClash(state, rival, player, { mode: 'ENCOUNTER_DUEL' }, rng);
      }
      return true;
    }

    return false;
  }

  // ============================================================================
  // 10. PATHFINDING & AUTO-EXPLORE (`AUTO_EXPLORE_STEP`)
  // ============================================================================

  function findFirstStepTowardPredicate(state, hero, isGoalFn, isBlockedTileFn, maxSteps) {
    var limit = Types.safeInt(maxSteps, 60);
    var stamp = nextBfsStamp();
    var startIdx = hero.y * state.width + hero.x;
    var qHead = 0;
    var qTail = 0;

    bfsVisited[startIdx] = stamp;
    bfsParent[startIdx] = -1;
    bfsDist[startIdx] = 0;
    bfsQueue[qTail++] = startIdx;

    while (qHead < qTail) {
      var cur = bfsQueue[qHead++];
      var curD = bfsDist[cur];
      if (curD >= limit) continue;

      var cx = cur % state.width;
      var cy = (cur - cx) / state.width;

      for (var d = 0; d < Types.CARDINAL_DIRS.length; d++) {
        var nx = cx + Types.CARDINAL_DIRS[d].dx;
        var ny = cy + Types.CARDINAL_DIRS[d].dy;
        if (!Types.inBounds(nx, ny, state.width, state.height)) continue;

        var nIdx = ny * state.width + nx;
        if (bfsVisited[nIdx] === stamp) continue;

        var cell = state.grid[ny][nx];
        if (!Types.isTilePassable(cell.tileId)) continue;

        var goalHere = isGoalFn(nx, ny, cell, curD + 1);
        if (!goalHere && isBlockedTileFn && isBlockedTileFn(nx, ny, cell)) {
          continue;
        }

        bfsVisited[nIdx] = stamp;
        bfsParent[nIdx] = cur;
        bfsDist[nIdx] = curD + 1;

        if (goalHere) {
          var stepIdx = nIdx;
          while (bfsParent[stepIdx] !== startIdx && bfsParent[stepIdx] !== -1) {
            stepIdx = bfsParent[stepIdx];
          }
          var sx = stepIdx % state.width;
          var sy = (stepIdx - sx) / state.width;
          return { x: sx, y: sy, dx: sx - hero.x, dy: sy - hero.y, dist: curD + 1, goalX: nx, goalY: ny };
        }

        bfsQueue[qTail++] = nIdx;
      }
    }

    return null;
  }

  function canSafelyAutoSlayMonster(player, mon) {
    if (!player || !player.alive || !mon || mon.hp <= 0) return false;
    var lowRatio = Types.WORLD_CONFIG.autoExploreConfig.lowHpStopRatio || 0.4;
    var firstClash = Types.previewClash(player, mon);
    if (firstClash.attackerAfter.died) return false;
    if (firstClash.defenderAfter.died) {
      return firstClash.attackerAfter.hp > Math.floor(player.maxHp * lowRatio);
    }

    var pSim = {
      atk: player.atk,
      armor: player.armor,
      maxArmor: player.maxArmor,
      hp: player.hp,
      maxHp: player.maxHp,
      shield: Boolean(player.shield),
      keywords: Array.isArray(player.keywords) ? player.keywords.slice() : [],
      combatRole: player.combatRole
    };
    var mSim = {
      atk: mon.atk,
      armor: mon.armor,
      maxArmor: mon.maxArmor,
      hp: mon.hp,
      maxHp: mon.maxHp,
      shield: Boolean(mon.shield),
      keywords: Array.isArray(mon.keywords) ? mon.keywords.slice() : [],
      combatRole: null
    };

    for (var round = 0; round < 10; round++) {
      var cl = Types.previewClash(pSim, mSim);
      pSim.hp = cl.attackerAfter.hp;
      pSim.shield = cl.attackerAfter.shield;
      if (!pSim.shield) {
        pSim.keywords = pSim.keywords.filter(function (k) { return k !== Types.KEYWORDS.DIVINE_SHIELD; });
      }
      mSim.hp = cl.defenderAfter.hp;
      mSim.shield = cl.defenderAfter.shield;
      if (!mSim.shield) {
        mSim.keywords = mSim.keywords.filter(function (k) { return k !== Types.KEYWORDS.DIVINE_SHIELD; });
      }

      if (pSim.hp <= 0) return false;
      if (mSim.hp <= 0) {
        var isBossOrVault = mon.category === 'WORLD_BOSS' || mon.category === 'VAULT_GUARD';
        var bossRatio = (player.level >= 6) ? 0.22 : 0.28;
        var minSafeRemain = isBossOrVault
          ? Math.max(5, Math.floor(player.maxHp * bossRatio))
          : Math.ceil(player.maxHp * 0.5);
        return pSim.hp >= minSafeRemain;
      }

      pSim.armor = pSim.maxArmor;
      mSim.armor = mSim.maxArmor;
    }
    return false;
  }

  function isEnemyDangerousToPlayer(player, enemy) {
    if (!enemy) return false;
    if (enemy.isMonster || enemy.category) {
      return !canSafelyAutoSlayMonster(player, enemy);
    }
    var clash = Types.previewClash(player, enemy);
    if (clash.attackerAfter.died) return true;
    if (!clash.defenderAfter.died && clash.attackerAfter.hp <= Math.ceil(player.maxHp * 0.42)) {
      return true;
    }
    return false;
  }

  function markVisibleRivalsNotified(state, player) {
    for (var i = 0; i < state.heroes.length; i++) {
      var rv = state.heroes[i];
      if (!rv.alive || rv.isPlayer) continue;
      var inSight = state.grid[rv.y][rv.x].fog === Types.FOG_STATES.VISIBLE &&
        Types.chebyshevDist(player.x, player.y, rv.x, rv.y) <= player.visionRadius;
      if (inSight) {
        player.autoExploreNotifiedPois['rival_' + rv.id] = 1;
      }
    }
  }

  function refreshRivalSightMemory(state, player) {
    for (var i = 0; i < state.heroes.length; i++) {
      var rv = state.heroes[i];
      if (rv.isPlayer) continue;
      var rKey = 'rival_' + rv.id;
      if (!rv.alive) {
        delete player.autoExploreNotifiedPois[rKey];
        continue;
      }
      var inSight = state.grid[rv.y][rv.x].fog === Types.FOG_STATES.VISIBLE &&
        Types.chebyshevDist(player.x, player.y, rv.x, rv.y) <= player.visionRadius;
      if (!inSight && player.autoExploreNotifiedPois[rKey]) {
        delete player.autoExploreNotifiedPois[rKey];
      }
    }
  }

  function markVisibleDangerousMonstersNotified(state, player) {
    var radius = Math.max(3, Types.safeInt(player.visionRadius, 4));
    for (var m = 0; m < state.monsters.length; m++) {
      var mon = state.monsters[m];
      if (mon.hp <= 0) continue;
      if (
        state.grid[mon.y][mon.x].fog === Types.FOG_STATES.VISIBLE &&
        Types.chebyshevDist(player.x, player.y, mon.x, mon.y) <= radius &&
        isEnemyDangerousToPlayer(player, mon)
      ) {
        player.autoExploreNotifiedPois['danger_' + mon.id] = 1;
        if (mon.category === 'WORLD_BOSS') {
          player.autoExploreNotifiedPois['boss_' + mon.id] = 1;
        }
      }
    }
  }

  function checkAutoExplorePreStop(state, player) {
    if (state.activeEncounter) {
      return Types.AUTO_EXPLORE_STOP_REASONS.ENCOUNTER_TRIGGERED;
    }
    if (player.hp <= Math.floor(player.maxHp * Types.WORLD_CONFIG.autoExploreConfig.lowHpStopRatio)) {
      return Types.AUTO_EXPLORE_STOP_REASONS.LOW_HP;
    }

    refreshRivalSightMemory(state, player);

    // Check visible rivals (non-truced) — notify once per sighting, then allow continuing past!
    for (var i = 0; i < state.heroes.length; i++) {
      var rival = state.heroes[i];
      if (!rival.alive || rival.isPlayer) continue;
      if (player.truces && player.truces[rival.id] > 0) continue;
      if (
        state.grid[rival.y][rival.x].fog === Types.FOG_STATES.VISIBLE &&
        Types.chebyshevDist(player.x, player.y, rival.x, rival.y) <= player.visionRadius
      ) {
        var rKey = 'rival_' + rival.id;
        if (!player.autoExploreNotifiedPois[rKey]) {
          markVisibleRivalsNotified(state, player);
          return Types.AUTO_EXPLORE_STOP_REASONS.RIVAL_SPOTTED;
        }
      }
    }

    // Dangerous monsters are already avoided by auto-explore pathfinding; mark as seen without interrupting flow!
    markVisibleDangerousMonstersNotified(state, player);

    return null;
  }

  function checkAutoExplorePostStop(state, player) {
    if (!player || !player.alive) return null;
    if (state.activeEncounter) {
      return Types.AUTO_EXPLORE_STOP_REASONS.ENCOUNTER_TRIGGERED;
    }
    if (player.hp <= Math.floor(player.maxHp * Types.WORLD_CONFIG.autoExploreConfig.lowHpStopRatio)) {
      return Types.AUTO_EXPLORE_STOP_REASONS.LOW_HP;
    }

    refreshRivalSightMemory(state, player);

    // Adjacent unclaimed Spirit Relic
    for (var w = 0; w < state.worldRelics.length; w++) {
      var wr = state.worldRelics[w];
      if (Types.manhattanDist(player.x, player.y, wr.x, wr.y) === 1) {
        var wKey = 'relic_' + wr.id;
        if (!player.autoExploreNotifiedPois[wKey]) {
          player.autoExploreNotifiedPois[wKey] = 1;
          return Types.AUTO_EXPLORE_STOP_REASONS.SPIRIT_RELIC_ADJACENT;
        }
      }
    }

    // Adjacent unvisited City-State or Boss Dungeon (only if not already notified via danger_ or boss_!)
    for (var c = 0; c < state.cityStates.length; c++) {
      var city = state.cityStates[c];
      if (!city.isRuined && !city.isClosed && Types.manhattanDist(player.x, player.y, city.x, city.y) === 1) {
        var cKey = 'city_' + city.id;
        if (!player.autoExploreNotifiedPois[cKey]) {
          player.autoExploreNotifiedPois[cKey] = 1;
          return Types.AUTO_EXPLORE_STOP_REASONS.ADJACENT_CITY_OR_BOSS;
        }
      }
    }
    // Boss dungeons & dangerous monsters are avoided automatically by pathfinding — do not break auto-explore flow!
    markVisibleDangerousMonstersNotified(state, player);

    // Newly spotted Rival (once per sighting)
    for (var h = 0; h < state.heroes.length; h++) {
      var rv = state.heroes[h];
      if (!rv.alive || rv.isPlayer) continue;
      if (player.truces && player.truces[rv.id] > 0) continue;
      if (
        state.grid[rv.y][rv.x].fog === Types.FOG_STATES.VISIBLE &&
        Types.chebyshevDist(player.x, player.y, rv.x, rv.y) <= player.visionRadius
      ) {
        var rvKey = 'rival_' + rv.id;
        if (!player.autoExploreNotifiedPois[rvKey]) {
          markVisibleRivalsNotified(state, player);
          return Types.AUTO_EXPLORE_STOP_REASONS.RIVAL_SPOTTED;
        }
      }
    }

    return null;
  }

  function countAdjacentUnexplored(state, x, y, preferWastelandBonus) {
    var count = 0;
    for (var d = 0; d < Types.CARDINAL_DIRS.length; d++) {
      var nx = x + Types.CARDINAL_DIRS[d].dx;
      var ny = y + Types.CARDINAL_DIRS[d].dy;
      if (Types.inBounds(nx, ny, state.width, state.height)) {
        if (state.grid[ny][nx].fog === Types.FOG_STATES.UNEXPLORED) {
          count += 1;
        }
      }
    }
    if (preferWastelandBonus && count > 0) {
      var hereTile = state.grid[y][x].tileId;
      if (hereTile === Types.TILE_TYPES.WASTELAND || hereTile === Types.TILE_TYPES.RUINS) {
        count += 2;
      }
    }
    return count;
  }

  function hasAdjacentUnexplored(state, x, y) {
    return countAdjacentUnexplored(state, x, y, false) > 0;
  }

  function selectGreedyAutoExploreStep(state, player, isTileUnsafeForAutoExplore) {
    var stamp = nextBfsStamp();
    var startIdx = player.y * state.width + player.x;
    var qHead = 0;
    var qTail = 0;

    bfsVisited[startIdx] = stamp;
    bfsParent[startIdx] = -1;
    bfsDist[startIdx] = 0;
    bfsQueue[qTail++] = startIdx;

    while (qHead < qTail) {
      var cur = bfsQueue[qHead++];
      var curD = bfsDist[cur];
      if (curD >= 140) continue;

      var cx = cur % state.width;
      var cy = (cur - cx) / state.width;

      for (var d = 0; d < Types.CARDINAL_DIRS.length; d++) {
        var nx = cx + Types.CARDINAL_DIRS[d].dx;
        var ny = cy + Types.CARDINAL_DIRS[d].dy;
        if (!Types.inBounds(nx, ny, state.width, state.height)) continue;

        var nIdx = ny * state.width + nx;
        if (bfsVisited[nIdx] === stamp) continue;

        var cell = state.grid[ny][nx];
        if (!Types.isTilePassable(cell.tileId)) continue;
        if (isTileUnsafeForAutoExplore(nx, ny)) continue;

        bfsVisited[nIdx] = stamp;
        bfsParent[nIdx] = cur;
        bfsDist[nIdx] = curD + 1;
        bfsQueue[qTail++] = nIdx;
      }
    }

    function firstStepToTile(tx, ty) {
      var tIdx = ty * state.width + tx;
      if (tIdx === startIdx || bfsVisited[tIdx] !== stamp) return null;
      var stepIdx = tIdx;
      while (bfsParent[stepIdx] !== startIdx && bfsParent[stepIdx] !== -1) {
        stepIdx = bfsParent[stepIdx];
      }
      var sx = stepIdx % state.width;
      var sy = (stepIdx - sx) / state.width;
      return {
        x: sx,
        y: sy,
        dx: sx - player.x,
        dy: sy - player.y,
        dist: bfsDist[tIdx],
        goalX: tx,
        goalY: ty
      };
    }

    function bestApproachStepAround(tx, ty) {
      var direct = firstStepToTile(tx, ty);
      if (direct) return direct;
      var bestAdjIdx = -1;
      var bestAdjDist = 99999;
      for (var r = 1; r <= 2; r++) {
        for (var dy = -r; dy <= r; dy++) {
          for (var dx = -r; dx <= r; dx++) {
            if (Math.abs(dx) + Math.abs(dy) !== r) continue;
            var ax = tx + dx;
            var ay = ty + dy;
            if (!Types.inBounds(ax, ay, state.width, state.height)) continue;
            var aIdx = ay * state.width + ax;
            if (aIdx !== startIdx && bfsVisited[aIdx] === stamp && bfsDist[aIdx] < bestAdjDist) {
              bestAdjDist = bfsDist[aIdx];
              bestAdjIdx = aIdx;
            }
          }
        }
        if (bestAdjIdx !== -1) {
          var gx = bestAdjIdx % state.width;
          var gy = (bestAdjIdx - gx) / state.width;
          return firstStepToTile(gx, gy);
        }
      }
      return null;
    }

    var isMidLate = Types.safeInt(player.level, 1) >= 6;
    var hasKnownSlayableBoss = false;
    var bestBossAnchor = null;
    var bestBossScore = -999999;

    // Evaluate Dragon / Imperial Vault anchors first when Lv.6+
    if (isMidLate) {
      for (var bi = 0; bi < state.monsters.length; bi++) {
        var bMon = state.monsters[bi];
        if (!bMon || bMon.hp <= 0) continue;
        if (bMon.category !== 'WORLD_BOSS' && bMon.category !== 'VAULT_GUARD') continue;

        var bCell = state.grid[bMon.y][bMon.x];
        var bExplored = bCell.fog >= Types.FOG_STATES.EXPLORED;
        var bSlayable = canSafelyAutoSlayMonster(player, bMon);

        if (bExplored && bSlayable) {
          var bStep = firstStepToTile(bMon.x, bMon.y);
          if (bStep) {
            hasKnownSlayableBoss = true;
            var bBase = bMon.category === 'WORLD_BOSS' ? 440 : 390;
            var bSc = bBase - bStep.dist * 4;
            if (bSc > bestBossScore) {
              bestBossScore = bSc;
              bestBossAnchor = { x: bMon.x, y: bMon.y, dist: bStep.dist, step: bStep, kind: bMon.category };
            }
          }
        } else if (
          bExplored &&
          bMon.category === 'WORLD_BOSS' &&
          !player.autoExploreNotifiedPois['boss_' + bMon.id] &&
          !player.autoExploreNotifiedPois['danger_' + bMon.id] &&
          player.hp >= Math.floor(player.maxHp * 0.72) &&
          Types.manhattanDist(player.x, player.y, bMon.x, bMon.y) > 2
        ) {
          // Scout toward newly discovered un-notified Ancient Dragon dungeon
          var scoutStep = bestApproachStepAround(bMon.x, bMon.y);
          if (scoutStep) {
            var scoutSc = 320 - scoutStep.dist * 4;
            if (scoutSc > bestBossScore) {
              bestBossScore = scoutSc;
              bestBossAnchor = { x: bMon.x, y: bMon.y, dist: scoutStep.dist, step: scoutStep, kind: 'SCOUT_BOSS' };
            }
          }
        }
      }
    }

    // 1. Healing Spring Check (only seek Healing Spring when HP drops below 30%)
    var needSpring = player.hp < Math.ceil(player.maxHp * 0.3);
    if (needSpring) {
      var bestSpringStep = null;
      var bestSpringDist = 99999;
      var maxSpringDist = 28;
      for (var sy = 0; sy < state.height; sy++) {
        for (var sx = 0; sx < state.width; sx++) {
          var sCell = state.grid[sy][sx];
          if (sCell.fog >= Types.FOG_STATES.EXPLORED &&
              sCell.tileId === Types.TILE_TYPES.HEALING_SPRING &&
              Types.safeInt(sCell.springCooldown, 0) <= 0) {
            var sIdx = sy * state.width + sx;
            if (sIdx !== startIdx && bfsVisited[sIdx] === stamp && bfsDist[sIdx] <= maxSpringDist && bfsDist[sIdx] < bestSpringDist) {
              bestSpringDist = bfsDist[sIdx];
              bestSpringStep = firstStepToTile(sx, sy);
            }
          }
        }
      }
      if (bestSpringStep) {
        bestSpringStep.goalLabel = '회복 이동';
        return bestSpringStep;
      }
    }

    // 2. Unclaimed Spirit Relics (`state.worldRelics`) — globally revealed (`revealedToAll: true`), NEVER ignore even in UNEXPLORED fog!
    var bestRelicAnchor = null;
    var bestRelicDist = 99999;
    if (Array.isArray(state.worldRelics)) {
      for (var rw = 0; rw < state.worldRelics.length; rw++) {
        var wr = state.worldRelics[rw];
        if (!wr || wr.claimed || wr.collected) continue;
        var isRevealed = wr.revealedToAll !== false || state.grid[wr.y][wr.x].fog >= Types.FOG_STATES.EXPLORED;
        if (!isRevealed) continue;

        var rStep = firstStepToTile(wr.x, wr.y);
        if (!rStep) {
          rStep = bestApproachStepAround(wr.x, wr.y);
        }
        if (rStep && rStep.dist < bestRelicDist) {
          bestRelicDist = rStep.dist;
          bestRelicAnchor = { x: wr.x, y: wr.y, dist: rStep.dist, step: rStep, kind: 'SPIRIT_RELIC' };
        }
      }
    }

    // If literally adjacent (`dist === 1`) to a safe Spirit Relic or Slayable Boss, grab/strike immediately without detouring!
    if (bestRelicAnchor && bestRelicAnchor.dist === 1 && firstStepToTile(bestRelicAnchor.x, bestRelicAnchor.y)) {
      bestRelicAnchor.step.goalLabel = '영물 목표 추적중';
      return bestRelicAnchor.step;
    }
    if (bestBossAnchor && bestBossAnchor.dist === 1 && bestBossAnchor.kind !== 'SCOUT_BOSS') {
      bestBossAnchor.step.goalLabel = bestBossAnchor.kind === 'WORLD_BOSS' ? '적룡 보스 추적' : '비고 보스 추적';
      return bestBossAnchor.step;
    }

    // Choose Macro Strategic Anchor:
    //   - Spirit Relic generally takes top priority; at Lv.6+, an already-close slayable Dragon can beat a very distant relic.
    var macroAnchor = null;
    if (bestRelicAnchor && bestBossAnchor) {
      if (isMidLate && bestBossAnchor.kind === 'WORLD_BOSS' && bestBossAnchor.dist + 5 < bestRelicAnchor.dist) {
        macroAnchor = bestBossAnchor;
      } else {
        macroAnchor = bestRelicAnchor;
      }
    } else {
      macroAnchor = bestRelicAnchor || bestBossAnchor;
    }

    // 3. Greedy En-Route Opportunistic Detour (`가는 길 고블린/오크 캠프 및 보물 유적 그리디 정리`)
    if (macroAnchor) {
      var bestDetourStep = null;
      var bestDetourScore = -999999;

      // 3a. En-route Bandit Camps (`CAMP`) & Vault Guards (and adjacent 1-step blocking monsters)
      for (var mi = 0; mi < state.monsters.length; mi++) {
        var cMon = state.monsters[mi];
        if (!cMon || cMon.hp <= 0) continue;
        var mCell = state.grid[cMon.y][cMon.x];
        if (mCell.fog < Types.FOG_STATES.EXPLORED) continue;
        if (!canSafelyAutoSlayMonster(player, cMon)) continue;

        var mIdx = cMon.y * state.width + cMon.x;
        if (mIdx === startIdx || bfsVisited[mIdx] !== stamp) continue;
        var dToMon = bfsDist[mIdx];
        var detour = dToMon + Types.manhattanDist(cMon.x, cMon.y, macroAnchor.x, macroAnchor.y) - macroAnchor.dist;

        if (cMon.category === 'CAMP' || cMon.category === 'VAULT_GUARD') {
          var maxCampDetour = isMidLate ? 4 : 3;
          var closeGrabDist = isMidLate ? 3 : 2;
          if ((detour <= maxCampDetour && dToMon <= macroAnchor.dist + 2) || dToMon <= closeGrabDist) {
            var campVal = (cMon.category === 'VAULT_GUARD' ? 280 : (cMon.tier >= 2 ? 210 : 190)) - dToMon * 6 - Math.max(0, detour) * 14;
            if (campVal > bestDetourScore) {
              bestDetourScore = campVal;
              bestDetourStep = firstStepToTile(cMon.x, cMon.y);
            }
          }
        } else if (cMon.category === 'WILD') {
          // At Lv.6+, do NOT chase off-route wild goblins; only clear if literally adjacent (`dToMon === 1`) and directly on route (`detour <= 0`)
          if (isMidLate) {
            if (dToMon === 1 && detour <= 0) {
              var onPathWildVal = (cMon.tier >= 2 ? 130 : 115);
              if (onPathWildVal > bestDetourScore) {
                bestDetourScore = onPathWildVal;
                bestDetourStep = firstStepToTile(cMon.x, cMon.y);
              }
            }
          } else if (dToMon <= 2 && detour <= 2) {
            var earlyWildVal = 140 - dToMon * 8 - Math.max(0, detour) * 14;
            if (earlyWildVal > bestDetourScore) {
              bestDetourScore = earlyWildVal;
              bestDetourStep = firstStepToTile(cMon.x, cMon.y);
            }
          }
        }
      }

      // 3b. En-route Explored Treasure Shrines (`TILE_TYPES.SHRINE`)
      for (var shy = 0; shy < state.height; shy++) {
        for (var shx = 0; shx < state.width; shx++) {
          if (shx === macroAnchor.x && shy === macroAnchor.y) continue;
          var shCell = state.grid[shy][shx];
          if (shCell.fog < Types.FOG_STATES.EXPLORED || shCell.tileId !== Types.TILE_TYPES.SHRINE) continue;
          var shIdx = shy * state.width + shx;
          if (shIdx === startIdx || bfsVisited[shIdx] !== stamp) continue;
          var dToSh = bfsDist[shIdx];
          var shDetour = dToSh + Types.manhattanDist(shx, shy, macroAnchor.x, macroAnchor.y) - macroAnchor.dist;
          if ((shDetour <= 4 && dToSh <= macroAnchor.dist + 2) || dToSh <= 2) {
            var shVal = 195 - dToSh * 6 - Math.max(0, shDetour) * 14;
            if (shVal > bestDetourScore) {
              bestDetourScore = shVal;
              bestDetourStep = firstStepToTile(shx, shy);
            }
          }
        }
      }

      if (bestDetourStep) {
        bestDetourStep.goalLabel = bestDetourStep.goalLabel || '레벨업 사냥';
        return bestDetourStep;
      }
      if (macroAnchor.step) {
        macroAnchor.step.goalLabel = macroAnchor.kind === 'SPIRIT_RELIC'
          ? '영물 목표 추적중'
          : (macroAnchor.kind === 'VAULT_GUARD' ? '비고 보스 추적' : '적룡 보스 추적');
      }
      return macroAnchor.step;
    }

    // 4. General Greedy Utility Scoring (when no active Spirit Relic or known Dragon anchor is available)
    var bestGoalStep = null;
    var bestGoalScore = -999999;
    var lastPos = state.lastAutoPos || null;
    function isBacktrackStep(step) {
      return Boolean(lastPos && step && step.x === lastPos.x && step.y === lastPos.y);
    }
    var centerX = Math.floor(state.width / 2);
    var centerY = Math.floor(state.height / 2);

    // 4a. Score Safely Slayable Monsters (Camps >> Wild Orcs >> Wild Goblins at Lv.6+)
    for (var mIdx2 = 0; mIdx2 < state.monsters.length; mIdx2++) {
      var mon = state.monsters[mIdx2];
      if (!mon || mon.hp <= 0) continue;
      var monCell = state.grid[mon.y][mon.x];
      if (monCell.fog < Types.FOG_STATES.EXPLORED) continue;
      if (!canSafelyAutoSlayMonster(player, mon)) continue;

      var monFlat = mon.y * state.width + mon.x;
      if (monFlat === startIdx || bfsVisited[monFlat] !== stamp) continue;
      var monDist = bfsDist[monFlat];
      var monScore = -999999;

      if (mon.category === 'WORLD_BOSS') {
        monScore = 440 - monDist * 4;
      } else if (mon.category === 'VAULT_GUARD') {
        monScore = 390 - monDist * 4;
      } else if (mon.category === 'CAMP') {
        // Bandit / Orc Camps are always valuable greedy targets even at Lv.6+
        monScore = (isMidLate ? (mon.tier >= 2 ? 215 : 195) : (mon.tier >= 2 ? 190 : 175)) - monDist * 5;
      } else if (mon.category === 'WILD') {
        if (isMidLate) {
          // Lv.6+: stop wandering after tier-1 wild goblins (`goblin_scout`); only clear if adjacent (`dist === 1`), or nearby tier-2 orc
          if (Types.safeInt(mon.tier, 1) <= 1) {
            monScore = (monDist === 1) ? 95 : -999999;
          } else {
            monScore = (monDist <= 4) ? (122 - monDist * 10) : -999999;
          }
        } else {
          monScore = (Types.safeInt(mon.tier, 1) >= 2 ? 160 : 148) - monDist * 6;
        }
      }

      if (monScore > bestGoalScore) {
        var monStep = firstStepToTile(mon.x, mon.y);
        var effMonScore = (monDist > 1 && isBacktrackStep(monStep)) ? (monScore - 28) : monScore;
        if (monStep && effMonScore > bestGoalScore) {
          bestGoalScore = effMonScore;
          bestGoalStep = monStep;
          bestGoalStep.goalLabel = mon.category === 'WORLD_BOSS'
            ? '적룡 보스 추적'
            : (mon.category === 'VAULT_GUARD' ? '비고 보스 추적' : '레벨업 사냥');
        }
      }
    }

    // 4b. Score Explored Shrines, Un-notified Actionable Cities, and Frontier Fog (biased toward inland Wasteland at Lv.6+ to locate Dragons!)
    for (var gy = 0; gy < state.height; gy++) {
      for (var gx = 0; gx < state.width; gx++) {
        var gIdx = gy * state.width + gx;
        if (gIdx === startIdx || bfsVisited[gIdx] !== stamp) continue;
        var gDist = bfsDist[gIdx];
        var gCell = state.grid[gy][gx];
        var tileScore = -999999;

        if (gCell.fog >= Types.FOG_STATES.EXPLORED) {
          if (gCell.tileId === Types.TILE_TYPES.SHRINE) {
            tileScore = (isMidLate ? 205 : 185) - gDist * 5;
          } else {
            var cityHere = getCityAt(state, gx, gy);
            if (cityHere && !cityHere.isRuined && !cityHere.isClosed && !player.autoExploreNotifiedPois['city_' + cityHere.id]) {
              if (player.gold >= 35 || canCompleteCityQuest(state, player, cityHere)) {
                tileScore = (isMidLate ? 155 : 162) - gDist * 5;
              }
            }
          }

          if (tileScore < 0) {
            var adjUnexp = countAdjacentUnexplored(state, gx, gy, isMidLate);
            if (adjUnexp > 0) {
              var inlandBonus = 0;
              if (isMidLate) {
                // Ancient Red Dragons spawn inland (`8 <= x,y <= W-9`); bias Lv.6+ frontier toward continental interior & wasteland!
                var distFromCenter = Types.chebyshevDist(gx, gy, centerX, centerY);
                inlandBonus = Math.max(0, 14 - distFromCenter) * 2 + Math.min(8, adjUnexp * 2);
              }
              tileScore = (isMidLate ? 125 : 128) + inlandBonus - gDist * (isMidLate ? 4 : 5);
            }
          }
        } else if (gCell.fog === Types.FOG_STATES.UNEXPLORED) {
          var unexpInland = isMidLate ? Math.max(0, 14 - Types.chebyshevDist(gx, gy, centerX, centerY)) * 2 : 0;
          tileScore = 105 + unexpInland - gDist * (isMidLate ? 4 : 5);
        }

        if (tileScore > bestGoalScore) {
          var candStep = firstStepToTile(gx, gy);
          var effTileScore = (gDist > 1 && isBacktrackStep(candStep)) ? (tileScore - 28) : tileScore;
          if (candStep && effTileScore > bestGoalScore) {
            bestGoalScore = effTileScore;
            bestGoalStep = candStep;
            if (gCell.fog >= Types.FOG_STATES.EXPLORED && gCell.tileId === Types.TILE_TYPES.SHRINE) {
              bestGoalStep.goalLabel = '유적 탐색';
            } else if (gCell.fog >= Types.FOG_STATES.EXPLORED && getCityAt(state, gx, gy)) {
              bestGoalStep.goalLabel = '도시 이동';
            } else {
              bestGoalStep.goalLabel = '미탐사 개척';
            }
          }
        }
      }
    }

    // 4c. Smart PvP Rival Pursuit: if player is dominant (or Dragon Soul active, or endgame <= 3 alive / no fog left), hunt visible non-truced rivals!
    var aliveRivals = [];
    for (var ri = 0; ri < state.heroes.length; ri++) {
      var rv = state.heroes[ri];
      if (!rv || !rv.alive || rv.isPlayer) continue;
      if (player.truces && player.truces[rv.id] > 0) continue;
      aliveRivals.push(rv);
    }
    var myPower = Types.computeHeroCombatPower(player);
    var isDragonSoul = Types.safeInt(player.dragonSoulTurns, 0) > 0;
    var isEndgameDuel = aliveRivals.length <= 2 || !bestGoalStep;

    for (var rj = 0; rj < aliveRivals.length; rj++) {
      var targetRv = aliveRivals[rj];
      var rvVisible = Boolean(
        state.lateGamePhase ||
        targetRv.hasRelicAura ||
        Types.safeInt(targetRv.dragonSoulTurns, 0) > 0 ||
        (state.grid[targetRv.y] && state.grid[targetRv.y][targetRv.x] && state.grid[targetRv.y][targetRv.x].fog === Types.FOG_STATES.VISIBLE)
      );
      if (!rvVisible) continue;

      var rvPower = Types.computeHeroCombatPower(targetRv);
      var canDominate = isDragonSoul || (myPower >= rvPower * 1.15 && player.hp >= Math.ceil(player.maxHp * 0.55));
      if (!canDominate && !isEndgameDuel) continue;

      // Find reachable adjacent tile to rival (or direct tile if manhattanDist === 1)
      var rvStep = null;
      var rvDist = 9999;
      if (Types.manhattanDist(player.x, player.y, targetRv.x, targetRv.y) === 1) {
        rvStep = { dx: targetRv.x - player.x, dy: targetRv.y - player.y };
        rvDist = 1;
      } else {
        for (var rd = 0; rd < Types.CARDINAL_DIRS.length; rd++) {
          var ax = targetRv.x + Types.CARDINAL_DIRS[rd].dx;
          var ay = targetRv.y + Types.CARDINAL_DIRS[rd].dy;
          if (!Types.inBounds(ax, ay, state.width, state.height)) continue;
          var aIdx = ay * state.width + ax;
          if (bfsVisited[aIdx] === stamp && bfsDist[aIdx] < rvDist) {
            var candRvStep = firstStepToTile(ax, ay);
            if (candRvStep) {
              rvDist = bfsDist[aIdx];
              rvStep = candRvStep;
            }
          }
        }
      }

      if (rvStep) {
        var rvScore = (isDragonSoul ? 360 : (canDominate ? 250 : 140)) - rvDist * 4;
        if (!bestGoalStep || rvScore > bestGoalScore) {
          bestGoalScore = rvScore;
          bestGoalStep = rvStep;
          bestGoalStep.goalLabel = '⚔️ 라이벌 추격 (' + targetRv.name + ')';
        }
      }
    }

    // 4d. Never idle if safe monsters remain anywhere on the explored continent (e.g., endgame farming)
    if (!bestGoalStep) {
      var fallbackMonDist = 9999;
      for (var fm = 0; fm < state.monsters.length; fm++) {
        var fMon = state.monsters[fm];
        if (!fMon || fMon.hp <= 0) continue;
        if (!canSafelyAutoSlayMonster(player, fMon)) continue;
        var fIdx = fMon.y * state.width + fMon.x;
        if (bfsVisited[fIdx] === stamp && bfsDist[fIdx] < fallbackMonDist) {
          var fStep = firstStepToTile(fMon.x, fMon.y);
          if (fStep) {
            fallbackMonDist = bfsDist[fIdx];
            bestGoalStep = fStep;
            bestGoalStep.goalLabel = '레벨업 사냥';
          }
        }
      }
    }

    return bestGoalStep;
  }

  function previewAutoExploreGoal(state) {
    if (!state || state.status !== 'PLAYING') return null;
    var player = getPlayer(state);
    if (!player || !player.alive) return null;
    if (state.pendingEncounter) return '조우 대기중';
    if (player.hp <= Math.floor(player.maxHp * Types.WORLD_CONFIG.autoExploreConfig.lowHpStopRatio)) {
      return '체력 낮음 · 회복 필요';
    }
    function isTileUnsafeForPreview(x, y) {
      var rival = getLivingHeroAt(state, x, y, player.id);
      if (rival) return true;
      var mon = getMonsterAt(state, x, y);
      if (mon) return !canSafelyAutoSlayMonster(player, mon);
      return false;
    }
    var step = selectGreedyAutoExploreStep(state, player, isTileUnsafeForPreview);
    return step ? (step.goalLabel || '미탐사 개척') : '목표 없음';
  }

  function executeAutoExploreStep(state, rng) {
    var player = getPlayer(state);
    if (!player || !player.alive) return false;

    state.autoExploreStopReason = null;

    var preStop = checkAutoExplorePreStop(state, player);
    if (preStop) {
      state.autoExploreStopReason = preStop;
      return false;
    }

    function isTileUnsafeForAutoExplore(x, y) {
      var rival = getLivingHeroAt(state, x, y, player.id);
      if (rival) return true;
      var mon = getMonsterAt(state, x, y);
      if (mon) {
        return !canSafelyAutoSlayMonster(player, mon);
      }
      return false;
    }

    var step = selectGreedyAutoExploreStep(state, player, isTileUnsafeForAutoExplore);

    if (!step) {
      state.autoExploreGoal = null;
      state.autoExploreStopReason = Types.AUTO_EXPLORE_STOP_REASONS.NO_MORE_TARGETS;
      return false;
    }

    // Hero Power Timing Assist: pause right before bumping a monster (or within ranged strike range) when combat Hero Power is ready
    if (player.heroPower && Types.safeInt(player.powerCooldown, 0) <= 0) {
      var hpType = player.heroPower.effectType;
      var isPreCombatBuff = (
        hpType === 'AMBUSH_BUFF' ||
        hpType === 'SELF_COST_BUFF' ||
        hpType === 'LIFESTEAL_AND_GROW' ||
        hpType === 'SHIELD_AND_HEAL' ||
        hpType === 'REVEAL_AND_SNIPE'
      );
      var nextTileMon = getMonsterAt(state, player.x + step.dx, player.y + step.dy);
      if (isPreCombatBuff && nextTileMon && nextTileMon.hp > 0 && !player.tempBuff) {
        var canUsePower = true;
        if (hpType === 'SELF_COST_BUFF' && player.hp <= 2) canUsePower = false;
        if (hpType === 'SHIELD_AND_HEAL' && player.shield) canUsePower = false;
        var hpMonKey = 'hero_power_mon_' + nextTileMon.id;
        if (canUsePower && !player.autoExploreNotifiedPois[hpMonKey]) {
          player.autoExploreNotifiedPois[hpMonKey] = 1;
          state.autoExploreGoal = nextTileMon.name + ' 앞 · 영능 대기';
          state.autoExploreStopReason = Types.AUTO_EXPLORE_STOP_REASONS.HERO_POWER_READY;
          return false;
        }
      } else if (hpType === 'RANGED_ARCANE_STRIKE') {
        var rRange = Types.safeInt(player.heroPower.range, 3);
        var rangedTarget = null;
        for (var rm = 0; rm < state.monsters.length; rm++) {
          var candMon = state.monsters[rm];
          if (!candMon || candMon.hp <= 0) continue;
          if (
            state.grid[candMon.y][candMon.x].fog === Types.FOG_STATES.VISIBLE &&
            Types.manhattanDistToEntity(player.x, player.y, candMon) <= rRange &&
            !player.autoExploreNotifiedPois['hero_power_mon_' + candMon.id]
          ) {
            rangedTarget = candMon;
            break;
          }
        }
        if (rangedTarget) {
          player.autoExploreNotifiedPois['hero_power_mon_' + rangedTarget.id] = 1;
          state.autoExploreGoal = rangedTarget.name + ' 사거리 · 영능 대기';
          state.autoExploreStopReason = Types.AUTO_EXPLORE_STOP_REASONS.HERO_POWER_READY;
          return false;
        }
      }
    }

    state.lastAutoPos = { x: player.x, y: player.y };
    state.autoExploreGoal = step.goalLabel || '미탐사 개척';

    var moved = executeHeroMoveOrBump(state, player, step.dx, step.dy, rng);
    if (!moved) {
      state.autoExploreStopReason = Types.AUTO_EXPLORE_STOP_REASONS.NO_MORE_TARGETS;
      return false;
    }

    // Ranger passive: Windstrider — bonus 1 step (2 tiles/turn) when chasing an unclaimed Spirit Relic
    if (player.alive && player.heroPower && player.heroPower.relicStridePassive && step.goalLabel === '영물 목표 추적중') {
      var bonusStep = selectGreedyAutoExploreStep(state, player, isTileUnsafeForAutoExplore);
      if (bonusStep && bonusStep.goalLabel === '영물 목표 추적중') {
        var bHero = getLivingHeroAt(state, player.x + bonusStep.dx, player.y + bonusStep.dy, player.id);
        var bMon = getMonsterAt(state, player.x + bonusStep.dx, player.y + bonusStep.dy);
        if (!bHero && !bMon) {
          executeHeroMoveOrBump(state, player, bonusStep.dx, bonusStep.dy, rng);
        }
      }
    }

    advanceWorldTurn(state, rng);

    var postStop = checkAutoExplorePostStop(state, getPlayer(state));
    if (postStop) {
      state.autoExploreStopReason = postStop;
    }
    return true;
  }

  // ============================================================================
  // 11. PLAYER & AI HERO MOVEMENT / BUMP DISPATCHER
  // ============================================================================

  function executeHeroMoveOrBump(state, hero, dx, dy, rng) {
    if (!hero || !hero.alive) return false;
    var nx = hero.x + Types.clamp(dx, -1, 1);
    var ny = hero.y + Types.clamp(dy, -1, 1);
    if (nx === hero.x && ny === hero.y) return false;
    if (Math.abs(nx - hero.x) + Math.abs(ny - hero.y) !== 1) return false;
    if (!Types.inBounds(nx, ny, state.width, state.height)) return false;

    var targetCell = state.grid[ny][nx];
    if (!Types.isTilePassable(targetCell.tileId)) return false;

    // 1. Check Living Hero on Target Tile
    var otherHero = getLivingHeroAt(state, nx, ny, hero.id);
    if (otherHero) {
      hero.encounterCooldowns[otherHero.id] = Math.max(Types.safeInt(hero.encounterCooldowns[otherHero.id], 0), 4);
      otherHero.encounterCooldowns[hero.id] = Math.max(Types.safeInt(otherHero.encounterCooldowns[hero.id], 0), 4);
      resolveClash(state, hero, otherHero, { mode: 'MELEE_CLASH', advanceIntoTile: false }, rng);
      return true;
    }

    // 2. Check Living Monster on Target Tile
    var monster = getMonsterAt(state, nx, ny);
    if (monster) {
      resolveClash(state, hero, monster, { mode: 'MELEE_CLASH', advanceIntoTile: true }, rng);
      return true;
    }

    // 3. Move onto Passable Tile
    hero.x = nx;
    hero.y = ny;

    if (!hero.isPlayer && rng() < 0.18 && !targetCell.trace) {
      mutateTile(state, nx, ny).trace = state.turn + '턴 · ' + hero.name + '의 발자국이 남아 있음';
    }

    applyTileEntryEffects(state, hero, rng);
    return true;
  }

  function executeDashPursuit(state, hero, action, rng) {
    if (!hero || !hero.alive || Types.safeInt(hero.dashCooldown, 0) > 0) return false;
    var cfg = Types.WORLD_CONFIG.dashConfig || { cooldown: 4, baseRange: 2, pursuitRange: 3 };
    var baseRange = Types.safeInt(cfg.baseRange, 2);
    var dashCd = Types.safeInt(cfg.cooldown, 4);
    var payload = (action && action.payload) || action || {};

    var dashTargets = findDashTargets(state, hero);
    var chosenTarget = null;

    if (payload.targetId) {
      for (var i = 0; i < dashTargets.length; i++) {
        if (dashTargets[i].id === payload.targetId) {
          chosenTarget = dashTargets[i];
          break;
        }
      }
    }

    var tx = payload.targetX !== undefined ? payload.targetX : payload.x;
    var ty = payload.targetY !== undefined ? payload.targetY : payload.y;

    if (!chosenTarget && tx !== undefined && ty !== undefined) {
      for (var j = 0; j < dashTargets.length; j++) {
        if (dashTargets[j].x === tx && dashTargets[j].y === ty) {
          chosenTarget = dashTargets[j];
          break;
        }
      }
    }

    if (!chosenTarget && tx === undefined && ty === undefined && payload.dx === undefined && payload.dy === undefined && !payload.direction) {
      if (dashTargets.length > 0) {
        chosenTarget = dashTargets[0];
      }
    }

    if (chosenTarget) {
      var targetEntity = chosenTarget.isHero
        ? getHeroById(state, chosenTarget.id)
        : (function () {
            for (var m = 0; m < state.monsters.length; m++) {
              if (state.monsters[m].id === chosenTarget.id && state.monsters[m].hp > 0) return state.monsters[m];
            }
            return null;
          })();
      if (!targetEntity) return false;

      if (hero.x !== chosenTarget.landingX || hero.y !== chosenTarget.landingY) {
        hero.x = chosenTarget.landingX;
        hero.y = chosenTarget.landingY;
        applyTileEntryEffects(state, hero, rng);
        if (!hero.alive) {
          hero.dashCooldown = dashCd + 1;
          return true;
        }
      }

      resolveClash(state, hero, targetEntity, {
        mode: 'DASH_PURSUIT',
        advanceIntoTile: !chosenTarget.isHero
      }, rng);
      hero.dashCooldown = dashCd + 1;
      return true;
    }

    var movedSteps = 0;
    if (tx !== undefined && ty !== undefined && Types.inBounds(tx, ty, state.width, state.height)) {
      for (var stepIdx = 0; stepIdx < baseRange; stepIdx++) {
        if (hero.x === tx && hero.y === ty) break;
        var nextStep = findFirstStepTowardPredicate(
          state,
          hero,
          function (gx, gy) { return gx === tx && gy === ty; },
          function (gx, gy) {
            if (gx === tx && gy === ty) return false;
            return Boolean(getLivingHeroAt(state, gx, gy, hero.id) || getMonsterAt(state, gx, gy));
          },
          16
        );
        if (!nextStep) break;
        var nx = hero.x + nextStep.dx;
        var ny = hero.y + nextStep.dy;
        if (getLivingHeroAt(state, nx, ny, hero.id) || getMonsterAt(state, nx, ny)) {
          executeHeroMoveOrBump(state, hero, nextStep.dx, nextStep.dy, rng);
          movedSteps++;
          break;
        }
        if (executeHeroMoveOrBump(state, hero, nextStep.dx, nextStep.dy, rng)) {
          movedSteps++;
          if (!hero.alive) break;
        } else {
          break;
        }
      }
    } else {
      var dDelta = extractMoveDelta(state, hero, action);
      if (dDelta && (dDelta.dx !== 0 || dDelta.dy !== 0)) {
        for (var ds = 0; ds < baseRange; ds++) {
          var sx = hero.x + dDelta.dx;
          var sy = hero.y + dDelta.dy;
          if (!Types.inBounds(sx, sy, state.width, state.height)) break;
          if (!Types.isTilePassable(state.grid[sy][sx].tileId)) break;
          var hitEntity = Boolean(getLivingHeroAt(state, sx, sy, hero.id) || getMonsterAt(state, sx, sy));
          if (executeHeroMoveOrBump(state, hero, dDelta.dx, dDelta.dy, rng)) {
            movedSteps++;
            if (hitEntity || !hero.alive) break;
          } else {
            break;
          }
        }
      }
    }

    if (movedSteps > 0) {
      hero.dashCooldown = dashCd + 1;
      return true;
    }
    return false;
  }

  // ============================================================================
  // 12. COALITION PACTS, CENTRAL RAID & AUTONOMOUS AI RIVAL 7-HERO FSM
  // ============================================================================

  function findCentralRaidBoss(state) {
    if (!state || !Array.isArray(state.monsters)) return null;
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m && m.category === 'CENTRAL_RAID' && m.hp > 0) return m;
    }
    return null;
  }

  function isTileInRaidTelegraph(state, x, y) {
    var tel = state && state.centralRaid && state.centralRaid.telegraph;
    if (!tel || !Array.isArray(tel.tiles)) return false;
    for (var i = 0; i < tel.tiles.length; i++) {
      if (tel.tiles[i].x === x && tel.tiles[i].y === y) return true;
    }
    return false;
  }

  function isHeroCoalitionThreat(hero, perspectiveHero) {
    if (!hero || !hero.alive) return false;
    if (hero.hasRelicAura || Types.safeInt(hero.ascensionTurns, 0) > 0 || Types.safeInt(hero.dragonSoulTurns, 0) > 0) {
      return true;
    }
    if (perspectiveHero) {
      var ratio = Types.COALITION_CONFIG.threatPowerRatio || 1.35;
      if (Types.computeHeroCombatPower(hero) >= Types.computeHeroCombatPower(perspectiveHero) * ratio) {
        return true;
      }
    }
    return false;
  }

  function isTileCurrentlyVisibleToPlayer(state, x, y) {
    if (!state || !Array.isArray(state.grid)) return false;
    if (!Types.inBounds(x, y, state.width, state.height)) return false;
    return state.grid[y][x].fog === Types.FOG_STATES.VISIBLE;
  }

  function isHeroInDirectPlayerLineOfSight(state, hero) {
    var player = getPlayer(state);
    if (!state || !player || !player.alive || !hero || !hero.alive || hero.id === player.id) return false;
    var suz = getHeroSuzerainBonusSummary(state, player.id);
    var cell = state.grid[hero.y] && state.grid[hero.y][hero.x];
    var penalty = cell && cell.tileId === Types.TILE_TYPES.FOREST ? Types.WORLD_CONFIG.forestStealthVisionPenalty : 0;
    var effVision = Math.max(2, Types.safeInt(player.visionRadius, Types.WORLD_CONFIG.defaultVisionRadius) + suz.visionBonus - penalty);
    if (Types.chebyshevDist(player.x, player.y, hero.x, hero.y) <= effVision) {
      return true;
    }
    // Also allow if hero is inside an active truce ally's shared vision AND tile is VISIBLE
    return isTileCurrentlyVisibleToPlayer(state, hero.x, hero.y) && Types.chebyshevDist(player.x, player.y, hero.x, hero.y) <= effVision + 2;
  }

  function findCoalitionThreatTarget(state, hero) {
    if (!state || !hero) return null;
    var raidBoss = findCentralRaidBoss(state);
    var nearRaidDist = Types.COALITION_CONFIG.raidNearRadiusTiles || 5;
    if (
      raidBoss &&
      state.centralRaid &&
      state.centralRaid.status === 'ACTIVE' &&
      Types.chebyshevDistToEntity(hero.x, hero.y, raidBoss) <= nearRaidDist
    ) {
      return {
        targetType: 'RAID',
        targetId: raidBoss.id,
        targetName: raidBoss.name,
        targetEntity: raidBoss
      };
    }
    var bestThreat = null;
    var bestPower = -1;
    var isPlayerHero = Boolean(hero.isPlayer);
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (!h || !h.alive || h.id === hero.id) continue;
      if (!isHeroCoalitionThreat(h, hero)) continue;
      if (isPlayerHero) {
        if (!isTileCurrentlyVisibleToPlayer(state, h.x, h.y) && !h.hasRelicAura && Types.safeInt(h.dragonSoulTurns, 0) <= 0 && Types.safeInt(h.ascensionTurns, 0) <= 0) {
          continue;
        }
      } else if (Types.chebyshevDist(hero.x, hero.y, h.x, h.y) > 8 && !h.hasRelicAura && Types.safeInt(h.dragonSoulTurns, 0) <= 0) {
        continue;
      }
      var pwr = Types.computeHeroCombatPower(h);
      if (pwr > bestPower) {
        bestPower = pwr;
        bestThreat = h;
      }
    }
    if (!bestThreat) return null;
    return {
      targetType: 'HERO',
      targetId: bestThreat.id,
      targetName: bestThreat.fullName,
      targetEntity: bestThreat
    };
  }

  function formCoalitionPact(state, heroA, heroB, targetType, targetId, targetName, silent) {
    if (!heroA || !heroB || !heroA.alive || !heroB.alive || heroA.id === heroB.id) return false;
    var turns = Types.COALITION_CONFIG.pactDurationTurns || 25;
    var postCd = turns + (Types.COALITION_CONFIG.messageCooldownTurns || 25);
    heroA.coalitionPact = {
      partnerId: heroB.id,
      partnerName: heroB.fullName || heroB.name,
      targetType: targetType,
      targetId: targetId,
      targetName: targetName,
      turnsLeft: turns
    };
    heroB.coalitionPact = {
      partnerId: heroA.id,
      partnerName: heroA.fullName || heroA.name,
      targetType: targetType,
      targetId: targetId,
      targetName: targetName,
      turnsLeft: turns
    };
    if (!heroA.coalitionCooldowns) heroA.coalitionCooldowns = {};
    if (!heroB.coalitionCooldowns) heroB.coalitionCooldowns = {};
    heroA.coalitionCooldowns[heroB.id] = Math.max(Types.safeInt(heroA.coalitionCooldowns[heroB.id], 0), postCd);
    heroB.coalitionCooldowns[heroA.id] = Math.max(Types.safeInt(heroB.coalitionCooldowns[heroA.id], 0), postCd);
    if (heroA.isPlayer || heroB.isPlayer) {
      state.playerCoalitionOfferCooldown = Math.max(
        Types.safeInt(state.playerCoalitionOfferCooldown, 0),
        turns + (Types.COALITION_CONFIG.globalOfferCooldownTurns || 18)
      );
    }
    heroA.truces[heroB.id] = Math.max(Types.safeInt(heroA.truces[heroB.id], 0), turns);
    heroB.truces[heroA.id] = Math.max(Types.safeInt(heroB.truces[heroB.id], 0), turns);
    if (!silent) {
      pushBroadcast(
        state,
        Types.BROADCAST_CATEGORIES.COALITION,
        '🕊️ [공동 전선 체결] ' + heroA.name + '와(과) ' + heroB.name + '이(가) 『' + targetName + '』 토벌을 위해 ' + turns + '턴 연합 협공을 결의했습니다!',
        { actorId: heroA.id, x: heroA.x, y: heroA.y }
      );
    }
    return true;
  }

  function handleSendCoalitionOffer(state, player, payload, rng) {
    if (!player || !player.alive || player.coalitionPact) return false;
    var partnerId = payload.partnerId || payload.targetPartnerId;
    var partner = partnerId ? getHeroById(state, partnerId) : null;
    if (!partner || !partner.alive || partner.isPlayer || partner.coalitionPact) return false;
    if (Types.safeInt(player.coalitionCooldowns && player.coalitionCooldowns[partner.id], 0) > 0) return false;

    // Require partner to be inside Player's current vision (FOG_STATES.VISIBLE / direct LoS)!
    if (Types.COALITION_CONFIG.requireLineOfSight !== false) {
      if (!isHeroInDirectPlayerLineOfSight(state, partner) && !isTileCurrentlyVisibleToPlayer(state, partner.x, partner.y)) {
        return false;
      }
    }

    var targetType = payload.targetType;
    var targetId = payload.targetId;
    var targetName = '';
    var targetEntity = null;
    var nearRaidDist = Types.COALITION_CONFIG.raidNearRadiusTiles || 5;

    if (!targetType || !targetId) {
      var autoTarget = findCoalitionThreatTarget(state, player);
      if (autoTarget) {
        targetType = autoTarget.targetType;
        targetId = autoTarget.targetId;
        targetName = autoTarget.targetName;
        targetEntity = autoTarget.targetEntity;
      } else {
        // Fallback: strongest VISIBLE rival other than partner
        var strongest = null;
        var bestPow = -1;
        for (var i = 0; i < state.heroes.length; i++) {
          var rh = state.heroes[i];
          if (!rh.alive || rh.id === player.id || rh.id === partner.id) continue;
          if (!isTileCurrentlyVisibleToPlayer(state, rh.x, rh.y) && !rh.hasRelicAura && Types.safeInt(rh.dragonSoulTurns, 0) <= 0) continue;
          var pw = Types.computeHeroCombatPower(rh);
          if (pw > bestPow) {
            bestPow = pw;
            strongest = rh;
          }
        }
        if (!strongest) return false;
        targetType = 'HERO';
        targetId = strongest.id;
        targetName = strongest.fullName;
        targetEntity = strongest;
      }
    } else if (targetType === 'RAID') {
      targetEntity = findCentralRaidBoss(state);
      if (!targetEntity) return false;
      if (Types.chebyshevDistToEntity(player.x, player.y, targetEntity) > nearRaidDist) return false;
      targetId = targetEntity.id;
      targetName = targetEntity.name;
    } else {
      targetEntity = getHeroById(state, targetId);
      if (!targetEntity || !targetEntity.alive || targetEntity.id === partner.id || targetEntity.id === player.id) return false;
      if (Types.COALITION_CONFIG.requireLineOfSight !== false &&
          !isTileCurrentlyVisibleToPlayer(state, targetEntity.x, targetEntity.y) &&
          !targetEntity.hasRelicAura &&
          Types.safeInt(targetEntity.dragonSoulTurns, 0) <= 0) {
        return false;
      }
      targetName = targetEntity.fullName;
    }

    var accepted = false;
    if (targetType === 'RAID') {
      accepted = !(partner.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE && rng() < 0.15);
    } else {
      var isThreat = isHeroCoalitionThreat(targetEntity, partner) ||
        Types.computeHeroCombatPower(targetEntity) >= Types.computeHeroCombatPower(partner) * 1.1;
      if (isThreat || partner.aiPersonality === Types.AI_PERSONALITIES.DIPLOMAT) {
        accepted = true;
      } else if (partner.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE &&
          Types.computeHeroCombatPower(partner) > Types.computeHeroCombatPower(targetEntity) * 1.1) {
        accepted = rng() < 0.3;
      } else {
        accepted = rng() < 0.75;
      }
    }

    if (accepted) {
      formCoalitionPact(state, player, partner, targetType, targetId, targetName, false);
      state.lastCoalitionResult = { accepted: true, partnerId: partner.id, partnerName: partner.fullName, targetName: targetName };
    } else {
      if (!player.coalitionCooldowns) player.coalitionCooldowns = {};
      player.coalitionCooldowns[partner.id] = Types.COALITION_CONFIG.messageCooldownTurns || 25;
      state.lastCoalitionResult = { accepted: false, partnerId: partner.id, partnerName: partner.fullName, targetName: targetName };
    }
    return true;
  }

  function handleRespondCoalitionOffer(state, player, accept) {
    var offer = state.activeCoalitionOffer;
    if (!offer) return false;
    state.activeCoalitionOffer = null;
    if (!player || !player.alive) return false;

    if (accept && !player.coalitionPact) {
      var sender = getHeroById(state, offer.senderId);
      if (sender && sender.alive && !sender.coalitionPact) {
        formCoalitionPact(state, player, sender, offer.targetType, offer.targetId, offer.targetName, false);
        state.lastCoalitionResult = { accepted: true, partnerId: sender.id, partnerName: sender.fullName, targetName: offer.targetName };
        return true;
      }
    }
    if (!player.coalitionCooldowns) player.coalitionCooldowns = {};
    player.coalitionCooldowns[offer.senderId] = Types.COALITION_CONFIG.messageCooldownTurns || 25;
    state.playerCoalitionOfferCooldown = Math.max(
      Types.safeInt(state.playerCoalitionOfferCooldown, 0),
      Types.COALITION_CONFIG.globalOfferCooldownTurns || 18
    );
    state.lastCoalitionResult = { accepted: false, partnerId: offer.senderId, partnerName: offer.senderName || offer.senderId, targetName: offer.targetName };
    return true;
  }

  function maybeProposeCoalitionToPlayer(state) {
    var player = getPlayer(state);
    if (!player || !player.alive || player.coalitionPact || state.activeCoalitionOffer || state.activeEncounter) return;
    if (Types.safeInt(state.playerCoalitionOfferCooldown, 0) > 0) return;

    var pactTurns = Types.COALITION_CONFIG.pactDurationTurns || 25;
    var nearRaidDist = Types.COALITION_CONFIG.raidNearRadiusTiles || 5;
    var raidBoss = findCentralRaidBoss(state);
    var isRaidActive = Boolean(raidBoss && state.centralRaid && state.centralRaid.status === 'ACTIVE');

    // 1. Bahamut Raid Coalition: ONLY when Player is actually near Bahamut (<= 5 tiles) AND sender AI is inside Player's direct vision AND near Bahamut!
    if (isRaidActive && Types.chebyshevDistToEntity(player.x, player.y, raidBoss) <= nearRaidDist) {
      for (var i = 0; i < state.heroes.length; i++) {
        var ai = state.heroes[i];
        if (!ai.alive || ai.isPlayer || ai.coalitionPact) continue;
        if (Types.safeInt(player.coalitionCooldowns && player.coalitionCooldowns[ai.id], 0) > 0) continue;
        if (!isHeroInDirectPlayerLineOfSight(state, ai)) continue;
        if (Types.chebyshevDistToEntity(ai.x, ai.y, raidBoss) <= nearRaidDist + 1) {
          state.playerCoalitionOfferCooldown = Types.COALITION_CONFIG.globalOfferCooldownTurns || 18;
          if (!player.coalitionCooldowns) player.coalitionCooldowns = {};
          player.coalitionCooldowns[ai.id] = Types.COALITION_CONFIG.messageCooldownTurns || 25;
          state.activeCoalitionOffer = {
            senderId: ai.id,
            senderName: ai.fullName,
            senderClass: ai.className,
            senderSprite: ai.spriteFrame,
            targetType: 'RAID',
            targetId: raidBoss.id,
            targetName: raidBoss.name,
            reasonText: '눈앞의 『' + raidBoss.name + '』 토벌을 위해 ' + pactTurns + '턴 공동 전선 협공을 제안합니다!',
            turn: state.turn
          };
          return;
        }
      }
    }

    // 2. Strong Hero Hunt Coalition: ONLY when BOTH the strong Threat Hero AND the proposing AI are inside Player's direct line of sight!
    var bestThreat = null;
    var bestPower = -1;
    for (var t = 0; t < state.heroes.length; t++) {
      var candT = state.heroes[t];
      if (!candT.alive || candT.isPlayer) continue;
      if (!isHeroCoalitionThreat(candT, player)) continue;
      if (!isHeroInDirectPlayerLineOfSight(state, candT)) continue;
      var pw = Types.computeHeroCombatPower(candT);
      if (pw > bestPower) {
        bestPower = pw;
        bestThreat = candT;
      }
    }
    if (!bestThreat) return;

    for (var j = 0; j < state.heroes.length; j++) {
      var ally = state.heroes[j];
      if (!ally.alive || ally.isPlayer || ally.id === bestThreat.id || ally.coalitionPact) continue;
      if (Types.safeInt(player.coalitionCooldowns && player.coalitionCooldowns[ally.id], 0) > 0) continue;
      if (!isHeroInDirectPlayerLineOfSight(state, ally)) continue;
      state.playerCoalitionOfferCooldown = Types.COALITION_CONFIG.globalOfferCooldownTurns || 18;
      if (!player.coalitionCooldowns) player.coalitionCooldowns = {};
      player.coalitionCooldowns[ally.id] = Types.COALITION_CONFIG.messageCooldownTurns || 25;
      state.activeCoalitionOffer = {
        senderId: ally.id,
        senderName: ally.fullName,
        senderClass: ally.className,
        senderSprite: ally.spriteFrame,
        targetType: 'HERO',
        targetId: bestThreat.id,
        targetName: bestThreat.fullName,
        reasonText: '시야 앞의 강자 『' + bestThreat.fullName + '』을(를) 함께 처단하기 위해 ' + pactTurns + '턴 연합 협공을 요청합니다!',
        turn: state.turn
      };
      return;
    }
  }

  function executeDragonlordHuntAiTurn(state, ai, rng) {
    // 1. Emergency Potion if wounded (<= 40% HP)
    if (ai.hp <= Math.floor(ai.maxHp * 0.4) && ai.potions > 0) {
      ai.potions -= 1;
      ai.hp = Types.clamp(ai.hp + Types.PROGRESSION.potions.healAmount, 1, ai.maxHp);
      return;
    }

    // 2. Active Dragonlord Hero Power Usage (Ranged snipe, shield/heal, or combat buffs)
    if (canUseHeroPower(state, ai.id)) {
      var dlPowerType = ai.heroPower.effectType;
      if (dlPowerType === 'RANGED_ARCANE_STRIKE') {
        var boltTargets = findArcaneBoltTargets(state, ai);
        for (var bt = 0; bt < boltTargets.length; bt++) {
          if (boltTargets[bt].isHero && boltTargets[bt].alive) {
            if (executeHeroPower(state, ai, { targetId: boltTargets[bt].id, targetX: boltTargets[bt].x, targetY: boltTargets[bt].y }, rng)) {
              return;
            }
          }
        }
      } else if (dlPowerType === 'SHIELD_AND_HEAL' && (!ai.shield || ai.hp <= ai.maxHp - 5)) {
        if (executeHeroPower(state, ai, {}, rng)) return;
      } else if (dlPowerType === 'TRANSMUTE_ELIXIR' && (ai.hp <= ai.maxHp - 6 || ai.gold >= 40)) {
        if (executeHeroPower(state, ai, {}, rng)) return;
      } else if (
        (dlPowerType === 'SELF_COST_BUFF' ||
          dlPowerType === 'AMBUSH_BUFF' ||
          dlPowerType === 'LIFESTEAL_AND_GROW' ||
          dlPowerType === 'REVEAL_AND_SNIPE') &&
        !ai.tempBuff
      ) {
        var heroWithin4 = false;
        for (var nh4 = 0; nh4 < state.heroes.length; nh4++) {
          var cand4 = state.heroes[nh4];
          if (cand4.alive && cand4.id !== ai.id && Types.manhattanDist(ai.x, ai.y, cand4.x, cand4.y) <= 4) {
            heroWithin4 = true;
            break;
          }
        }
        if (heroWithin4 && executeHeroPower(state, ai, {}, rng)) return;
      }
    }

    function isAlliedWithAi(otherHero) {
      if (!otherHero) return false;
      if (ai.truces && Types.safeInt(ai.truces[otherHero.id], 0) > 0) return true;
      if (ai.coalitionPact && ai.coalitionPact.partnerId === otherHero.id && Types.safeInt(ai.coalitionPact.turnsLeft, 0) > 0) return true;
      return false;
    }

    // 3. Adjacent Living Hero Immediate Strike (respects active truces & coalition pacts!)
    var bestAdjHero = null;
    var bestAdjLethal = false;
    var bestAdjHp = 99999;
    for (var hi = 0; hi < state.heroes.length; hi++) {
      var th = state.heroes[hi];
      if (!th.alive || th.id === ai.id) continue;
      if (isAlliedWithAi(th)) continue;
      if (Types.safeInt(th.escapeGraceTurns, 0) > 0) continue;
      if (Types.manhattanDist(ai.x, ai.y, th.x, th.y) !== 1) continue;
      if (state.lastCombatResult &&
          state.lastCombatResult.turn === state.turn &&
          state.lastCombatResult.attackerId === th.id &&
          state.lastCombatResult.defenderId === ai.id) {
        continue;
      }
      var cl = Types.previewClash(ai, th);
      if (!cl.attackerAfter.died) {
        var isLethal = Boolean(cl.defenderAfter.died);
        if (
          !bestAdjHero ||
          (isLethal && !bestAdjLethal) ||
          (isLethal === bestAdjLethal && th.hp < bestAdjHp)
        ) {
          bestAdjHero = th;
          bestAdjLethal = isLethal;
          bestAdjHp = th.hp;
        }
      }
    }
    if (bestAdjHero) {
      executeHeroMoveOrBump(state, ai, bestAdjHero.x - ai.x, bestAdjHero.y - ai.y, rng);
      return;
    }

    // 4. Use Dash Pursuit (`DASH_PURSUIT`) to close gap onto any hero within 2~3 tiles!
    if (canUseDashPursuit(state, ai)) {
      var dashTargets = findDashTargets(state, ai);
      for (var dt = 0; dt < dashTargets.length; dt++) {
        var dCand = dashTargets[dt];
        if (!dCand.isHero) continue;
        var dVictim = getHeroById(state, dCand.id);
        if (dVictim && dVictim.alive && !isAlliedWithAi(dVictim) && !Types.previewClash(ai, dVictim).attackerAfter.died) {
          if (executeDashPursuit(state, ai, { targetId: dVictim.id }, rng)) return;
        }
      }
    }

    // 5. Find nearest huntable hero for distance check & opportunistic 0~1 tile detour loot/cleave
    var nearestTargetHero = null;
    var minTargetDist = 9999;
    for (var thIdx = 0; thIdx < state.heroes.length; thIdx++) {
      var candTarget = state.heroes[thIdx];
      if (!candTarget.alive || candTarget.id === ai.id) continue;
      if (isAlliedWithAi(candTarget)) continue;
      if (Types.safeInt(candTarget.escapeGraceTurns, 0) > 0) continue;
      if (Types.previewClash(ai, candTarget).attackerAfter.died) continue;
      var distToCand = Types.manhattanDist(ai.x, ai.y, candTarget.x, candTarget.y);
      if (distToCand < minTargetDist) {
        minTargetDist = distToCand;
        nearestTargetHero = candTarget;
      }
    }

    if (nearestTargetHero) {
      for (var od = 0; od < Types.CARDINAL_DIRS.length; od++) {
        var odx = Types.CARDINAL_DIRS[od].dx;
        var ody = Types.CARDINAL_DIRS[od].dy;
        var onx = ai.x + odx;
        var ony = ai.y + ody;
        if (!Types.inBounds(onx, ony, state.width, state.height)) continue;
        if (!Types.isTilePassable(state.grid[ony][onx].tileId)) continue;
        if (isTileInRaidTelegraph(state, onx, ony)) continue;
        if (Types.manhattanDist(onx, ony, nearestTargetHero.x, nearestTargetHero.y) > minTargetDist) continue;
        var oMon = getMonsterAt(state, onx, ony);
        if (oMon) {
          var oCl = Types.previewClash(ai, oMon);
          if (oCl.defenderAfter.died && !oCl.attackerAfter.died) {
            if (executeHeroMoveOrBump(state, ai, odx, ody, rng)) return;
          }
          continue;
        }
        if (getLivingHeroAt(state, onx, ony, ai.id)) continue;
        var oCell = state.grid[ony][onx];
        if (oCell.tileId === Types.TILE_TYPES.SHRINE || getWorldRelicAt(state, onx, ony)) {
          if (executeHeroMoveOrBump(state, ai, odx, ody, rng)) return;
        }
      }
    }

    // 6. Full-Continent Relentless BFS Hunt toward the NEAREST living hero (ignoring truces, cleaving 1-shot mobs!)
    var huntStep = findFirstStepTowardPredicate(
      state,
      ai,
      function (x, y) {
        var targetH = getLivingHeroAt(state, x, y, ai.id);
        return Boolean(targetH && !Types.previewClash(ai, targetH).attackerAfter.died);
      },
      function (x, y) {
        if (isTileInRaidTelegraph(state, x, y)) return true;
        var blockMon = getMonsterAt(state, x, y);
        if (blockMon) {
          var mCl = Types.previewClash(ai, blockMon);
          if (mCl.attackerAfter.died || !mCl.defenderAfter.died) return true;
        }
        return false;
      },
      72
    );

    if (huntStep && executeHeroMoveOrBump(state, ai, huntStep.dx, huntStep.dy, rng)) {
      return;
    }
  }

  function executeCoalitionPactStep(state, ai, rng) {
    if (!ai || !ai.alive || !ai.coalitionPact || Types.safeInt(ai.coalitionPact.turnsLeft, 0) <= 0) return false;
    var pact = ai.coalitionPact;
    var target = pact.targetType === 'RAID'
      ? findCentralRaidBoss(state)
      : getHeroById(state, pact.targetId);
    if (!target || target.hp <= 0 || (target.isHero && !target.alive)) return false;

    var distance = Types.chebyshevDistToEntity(ai.x, ai.y, target);
    if (distance <= 1) {
      for (var d = 0; d < Types.CARDINAL_DIRS.length; d++) {
        var dir = Types.CARDINAL_DIRS[d];
        var nx = ai.x + dir.dx;
        var ny = ai.y + dir.dy;
        if (!Types.inBounds(nx, ny, state.width, state.height)) continue;
        if (getLivingHeroAt(state, nx, ny, ai.id) === target || getMonsterAt(state, nx, ny) === target) {
          return executeHeroMoveOrBump(state, ai, dir.dx, dir.dy, rng);
        }
      }
    }

    var step = findFirstStepTowardPredicate(
      state,
      ai,
      function (x, y) { return Types.chebyshevDistToEntity(x, y, target) <= 1; },
      function (x, y) {
        if (isTileInRaidTelegraph(state, x, y)) return true;
        var occupant = getLivingHeroAt(state, x, y, ai.id);
        if (occupant && occupant !== target) return true;
        var monster = getMonsterAt(state, x, y);
        return Boolean(monster && monster !== target);
      },
      80
    );
    if (!step) return false;
    return executeHeroMoveOrBump(state, ai, step.dx, step.dy, rng);
  }

  function isTileInsideCentralSeal(state, x, y) {
    if (!state || !state.centralSanctuarySealed) return false;
    var raidCx = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerX, 17) : 17;
    var raidCy = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerY, 17) : 17;
    var clearRad = Types.LATE_GAME_CONFIG ? Types.safeInt(Types.LATE_GAME_CONFIG.arenaClearRadius, 6) : 6;
    return Math.abs(x - raidCx) <= clearRad && Math.abs(y - raidCy) <= clearRad;
  }

  function findSafeTeleportDestination(state, hero, rng) {
    var tiers = [
      { minOrigin: 7, minEnemy: 3 },
      { minOrigin: 7, minEnemy: 2 },
      { minOrigin: 5, minEnemy: 2 },
      { minOrigin: 4, minEnemy: 1 }
    ];
    for (var ti = 0; ti < tiers.length; ti++) {
      var tier = tiers[ti];
      var preferred = [];
      var fallback = [];
      for (var y = 0; y < state.height; y++) {
        for (var x = 0; x < state.width; x++) {
          var cell = state.grid[y] && state.grid[y][x];
          if (!cell || !Types.isTilePassable(cell.tileId)) continue;
          if (isTileInsideCentralSeal(state, x, y)) continue;
          if (isTileInRaidTelegraph(state, x, y)) continue;
          if (Types.manhattanDist(hero.x, hero.y, x, y) < tier.minOrigin) continue;
          if (getLivingHeroAt(state, x, y, hero.id) || getMonsterAt(state, x, y)) continue;

          var safe = true;
          for (var hi = 0; hi < state.heroes.length; hi++) {
            var oh = state.heroes[hi];
            if (!oh || !oh.alive || oh.id === hero.id) continue;
            if (Types.manhattanDist(x, y, oh.x, oh.y) < tier.minEnemy) {
              safe = false;
              break;
            }
          }
          if (!safe) continue;
          for (var mi = 0; mi < state.monsters.length; mi++) {
            var mon = state.monsters[mi];
            if (!mon || mon.hp <= 0) continue;
            if (Types.manhattanDistToEntity(x, y, mon) < tier.minEnemy) {
              safe = false;
              break;
            }
          }
          if (!safe) continue;

          var city = getCityAt(state, x, y);
          var isFriendlyCity = Boolean(
            city && !city.isRuined && !city.isClosed &&
            (city.suzerainId === hero.id || Types.safeInt(city.favorByHero && city.favorByHero[hero.id], 0) > 0)
          );
          if (isFriendlyCity || cell.tileId === Types.TILE_TYPES.PLAINS) {
            preferred.push({ x: x, y: y, friendly: isFriendlyCity });
          } else {
            fallback.push({ x: x, y: y });
          }
        }
      }
      if (preferred.length > 0) {
        var friendlyCities = [];
        for (var fi = 0; fi < preferred.length; fi++) {
          if (preferred[fi].friendly) friendlyCities.push(preferred[fi]);
        }
        var pool = friendlyCities.length > 0 ? friendlyCities : preferred;
        return pool[Math.floor(rng() * pool.length)];
      }
      if (fallback.length > 0) {
        return fallback[Math.floor(rng() * fallback.length)];
      }
    }
    return null;
  }

  function executeUseTeleportScroll(state, hero, rng) {
    if (!state || !hero || !hero.alive) return false;
    if (Types.safeInt(hero.teleportScrolls, 0) <= 0) return false;
    if (Types.safeInt(hero.teleportCooldown, 0) > 0) return false;
    if (Types.safeInt(hero.teleportPendingTurns, 0) > 0) return false;

    hero.teleportScrolls = Math.max(0, Types.safeInt(hero.teleportScrolls, 0) - 1);
    hero.teleportPendingTurns = 3; // 1 tick fires at end of this turn -> executes 2 full turns later!

    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.LEVEL_MILESTONE,
      hero.fullName + '이(가) 텔레포트 주문서를 영창하기 시작했습니다! (2턴 후 이동)',
      { actorId: hero.id, x: hero.x, y: hero.y }
    );
    return true;
  }

  function completePendingTeleport(state, hero, rng) {
    if (!state || !hero || !hero.alive) return false;
    var dest = findSafeTeleportDestination(state, hero, rng);
    if (!dest) return false;

    hero.x = dest.x;
    hero.y = dest.y;
    hero.teleportCooldown = 3;
    hero.escapeGraceTurns = 3;

    if (hero.isPlayer) {
      updatePlayerFog(state);
    } else if (typeof revealAreaForAi === 'function') {
      revealAreaForAi(state, hero, hero.visionRadius);
    }

    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.LEVEL_MILESTONE,
      hero.fullName + '이(가) 텔레포트 주문서로 위기에서 탈출했습니다!',
      { actorId: hero.id, x: hero.x, y: hero.y }
    );
    return true;
  }

  function executeSingleAiTurn(state, ai, rng, isSecondDragonAction) {
    if (!ai || !ai.alive || ai.isPlayer || state.status === 'VICTORY') return;

    syncHeroStats(ai, state);

    // 0. DRAGONLORD APEX PREDATOR MODE (`dragonSoulTurns > 0`): Stop farming/resting and relentlessly hunt the nearest hero at 2x speed!
    if (Types.safeInt(ai.dragonSoulTurns, 0) > 0) {
      executeDragonlordHuntAiTurn(state, ai, rng);
      return;
    }

    // 0a. Flee from Dragonlord (`dragonSoulTurns > 0`) within 7 tiles unless AI can lethal-kill
    if (Types.safeInt(ai.dragonSoulTurns, 0) <= 0) {
      var nearestDragonlord = null;
      var minDlDist = 8;
      for (var dlIdx = 0; dlIdx < state.heroes.length; dlIdx++) {
        var dlh = state.heroes[dlIdx];
        if (!dlh.alive || dlh.id === ai.id || Types.safeInt(dlh.dragonSoulTurns, 0) <= 0) continue;
        var dlDist = Types.chebyshevDist(ai.x, ai.y, dlh.x, dlh.y);
        if (dlDist < minDlDist) {
          minDlDist = dlDist;
          nearestDragonlord = dlh;
        }
      }
      if (nearestDragonlord && !Types.previewClash(ai, nearestDragonlord).defenderAfter.died) {
        var fleeDirs = Types.CARDINAL_DIRS.slice();
        var bestFlee = null;
        var bestFleeDist = Types.manhattanDist(ai.x, ai.y, nearestDragonlord.x, nearestDragonlord.y);
        for (var fd = 0; fd < fleeDirs.length; fd++) {
          var fx = ai.x + fleeDirs[fd].dx;
          var fy = ai.y + fleeDirs[fd].dy;
          if (!Types.inBounds(fx, fy, state.width, state.height)) continue;
          if (!Types.isTilePassable(state.grid[fy][fx].tileId)) continue;
          if (getMonsterAt(state, fx, fy) || getLivingHeroAt(state, fx, fy, ai.id)) continue;
          if (isTileInRaidTelegraph(state, fx, fy)) continue;
          var fDist = Types.manhattanDist(fx, fy, nearestDragonlord.x, nearestDragonlord.y);
          if (fDist > bestFleeDist) {
            bestFleeDist = fDist;
            bestFlee = fleeDirs[fd];
          }
        }
        if (bestFlee && executeHeroMoveOrBump(state, ai, bestFlee.dx, bestFlee.dy, rng)) {
          return;
        }
      }
    }

    // 0b. Autonomous AI-vs-AI Coalition Formation against Threat or Active Central Raid (only when nearby & off cooldown!)
    if (!ai.coalitionPact && !isSecondDragonAction && rng() < 0.12) {
      var aiThreat = findCoalitionThreatTarget(state, ai);
      if (aiThreat) {
        for (var cp = 0; cp < state.heroes.length; cp++) {
          var partnerCand = state.heroes[cp];
          if (!partnerCand.alive || partnerCand.isPlayer || partnerCand.id === ai.id || partnerCand.id === aiThreat.targetId) continue;
          if (partnerCand.coalitionPact) continue;
          if (Types.safeInt(ai.coalitionCooldowns && ai.coalitionCooldowns[partnerCand.id], 0) > 0) continue;
          var nearPartner = Types.chebyshevDist(ai.x, ai.y, partnerCand.x, partnerCand.y) <= 4;
          var nearTarget = aiThreat.targetEntity
            ? Types.chebyshevDistToEntity(partnerCand.x, partnerCand.y, aiThreat.targetEntity) <= 6
            : false;
          if (nearPartner && nearTarget) {
            formCoalitionPact(state, ai, partnerCand, aiThreat.targetType, aiThreat.targetId, aiThreat.targetName, false);
            break;
          }
        }
      }
    }

    // 1. Pre-emptive & Emergency Teleport Scroll when a Strong Enemy enters AI threat radius
    // (Teleport takes 2 turns to fire, so AI pre-casts at radius 4~5 based on class/personality!)
    if (
      Types.safeInt(ai.teleportScrolls, 0) > 0 &&
      Types.safeInt(ai.teleportCooldown, 0) <= 0 &&
      Types.safeInt(ai.teleportPendingTurns, 0) <= 0
    ) {
      var senseRadius = ai.classId === 'ranger' ? 5 : 4;
      var isLowHp = ai.hp <= Math.floor(ai.maxHp * 0.45);
      var hasStrongThreat = false;

      for (var tHi = 0; tHi < state.heroes.length; tHi++) {
        var threatHero = state.heroes[tHi];
        if (!threatHero || !threatHero.alive || threatHero.id === ai.id) continue;
        if (ai.truces && ai.truces[threatHero.id] > 0) continue;
        if (ai.coalitionPact && ai.coalitionPact.partnerId === threatHero.id) continue;
        if (getAllyBond(ai, threatHero.id) >= 30) continue;
        var hDist = Types.manhattanDist(ai.x, ai.y, threatHero.x, threatHero.y);
        if (hDist <= senseRadius) {
          var heroCl = Types.previewClash(ai, threatHero);
          var threatStrong = heroCl.attackerAfter.died ||
            (isLowHp && hDist <= 3) ||
            (threatHero.atk >= ai.atk + 3 && !heroCl.defenderAfter.died) ||
            (Types.safeInt(threatHero.dragonSoulTurns, 0) > 0 && !heroCl.defenderAfter.died);
          if (threatStrong) {
            hasStrongThreat = true;
            break;
          }
        }
      }

      if (!hasStrongThreat) {
        for (var tMi = 0; tMi < state.monsters.length; tMi++) {
          var threatMon = state.monsters[tMi];
          if (!threatMon || threatMon.hp <= 0) continue;
          var mDist = Types.manhattanDistToEntity(ai.x, ai.y, threatMon);
          if (mDist <= (isLowHp ? 3 : 2)) {
            var monPrev = Types.previewClash(ai, threatMon);
            if (monPrev.attackerAfter.died || (isLowHp && (Types.safeInt(threatMon.tier, 1) >= 3 || threatMon.atk >= ai.atk))) {
              hasStrongThreat = true;
              break;
            }
          }
        }
      }

      if (hasStrongThreat) {
        var tpChance = 0.42;
        if (ai.classId === 'ranger') tpChance = 0.78;
        else if (ai.classId === 'berserker') tpChance = 0.15;
        else if (ai.classId === 'darkknight') tpChance = 0.22;
        else if (ai.classId === 'paladin') tpChance = 0.28;
        else if (ai.aiPersonality === Types.AI_PERSONALITIES.DIPLOMAT) tpChance = 0.62;
        else if (ai.aiPersonality === Types.AI_PERSONALITIES.EXPLORER) tpChance = 0.58;
        else if (ai.aiPersonality === Types.AI_PERSONALITIES.OPPORTUNIST) tpChance = 0.50;
        else if (ai.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE) tpChance = 0.20;

        if (isLowHp) tpChance = Math.min(0.95, tpChance + 0.22);

        if (rng() < tpChance && executeUseTeleportScroll(state, ai, rng)) {
          return;
        }
      }
    }

    // 1. Emergency Healing: use a potion before HP becomes critical.
    if (!isTileInRaidTelegraph(state, ai.x, ai.y) && ai.hp <= Math.floor(ai.maxHp * 0.5) && ai.potions > 0) {
      ai.potions -= 1;
      ai.hp = Types.clamp(ai.hp + Types.PROGRESSION.potions.healAmount, 1, ai.maxHp);
      return;
    }

    // 1b. Bahamut Telegraph Emergency Dodge (BEFORE Hero Power & scoutingPauseChance!)
    if (isTileInRaidTelegraph(state, ai.x, ai.y)) {
      var raidBossAdj = findCentralRaidBoss(state);
      if (raidBossAdj && Types.chebyshevDistToEntity(ai.x, ai.y, raidBossAdj) <= 1) {
        var rbCl = Types.previewClash(ai, raidBossAdj, { assistHero: getCoalitionAssistHero(state, ai, raidBossAdj) });
        if (rbCl.defenderAfter.died && !rbCl.attackerAfter.died) {
          for (var kd = 0; kd < Types.CARDINAL_DIRS.length; kd++) {
            var kdx = Types.CARDINAL_DIRS[kd].dx;
            var kdy = Types.CARDINAL_DIRS[kd].dy;
            if (getMonsterAt(state, ai.x + kdx, ai.y + kdy) === raidBossAdj) {
              if (executeHeroMoveOrBump(state, ai, kdx, kdy, rng)) return;
            }
          }
        }
      }
      var safeStep = null;
      for (var sd = 0; sd < Types.CARDINAL_DIRS.length; sd++) {
        var sdx = Types.CARDINAL_DIRS[sd].dx;
        var sdy = Types.CARDINAL_DIRS[sd].dy;
        var snx = ai.x + sdx;
        var sny = ai.y + sdy;
        if (!Types.inBounds(snx, sny, state.width, state.height)) continue;
        if (!Types.isTilePassable(state.grid[sny][snx].tileId)) continue;
        if (isTileInRaidTelegraph(state, snx, sny)) continue;
        if (getMonsterAt(state, snx, sny) || getLivingHeroAt(state, snx, sny, ai.id)) continue;
        safeStep = { dx: sdx, dy: sdy };
        break;
      }
      if (!safeStep) {
        safeStep = findFirstStepTowardPredicate(
          state,
          ai,
          function (x, y) {
            return !isTileInRaidTelegraph(state, x, y) && !getMonsterAt(state, x, y) && !getLivingHeroAt(state, x, y, ai.id);
          },
          function (x, y) {
            return Boolean(getMonsterAt(state, x, y) || getLivingHeroAt(state, x, y, ai.id));
          },
          4
        );
      }
      if (safeStep && executeHeroMoveOrBump(state, ai, safeStep.dx, safeStep.dy, rng)) {
        return;
      }
    }

    // 1b. Always grab an immediately adjacent unoccupied Spirit Relic before using hero power or resting!
    for (var adjRd = 0; adjRd < Types.CARDINAL_DIRS.length; adjRd++) {
      var adjRx = ai.x + Types.CARDINAL_DIRS[adjRd].dx;
      var adjRy = ai.y + Types.CARDINAL_DIRS[adjRd].dy;
      if (!Types.inBounds(adjRx, adjRy, state.width, state.height)) continue;
      var adjWorldRelic = getWorldRelicAt(state, adjRx, adjRy);
      if (adjWorldRelic && !getLivingHeroAt(state, adjRx, adjRy, ai.id) && !getMonsterAt(state, adjRx, adjRy)) {
        if (executeHeroMoveOrBump(state, ai, Types.CARDINAL_DIRS[adjRd].dx, Types.CARDINAL_DIRS[adjRd].dy, rng)) return;
      }
    }

    // 2. Opportunistic Hero Power Usage
    if (canUseHeroPower(state, ai.id)) {
      var pType = ai.heroPower.effectType;
      if (pType === 'SHIELD_AND_HEAL') {
        var shieldEnemyNear = false;
        for (var shh = 0; shh < state.heroes.length; shh++) {
          var shOther = state.heroes[shh];
          if (shOther.alive && shOther.id !== ai.id && Types.manhattanDist(ai.x, ai.y, shOther.x, shOther.y) <= 2) {
            shieldEnemyNear = true;
            break;
          }
        }
        if (!shieldEnemyNear) {
          for (var shm = 0; shm < state.monsters.length; shm++) {
            var shMon = state.monsters[shm];
            if (shMon.hp > 0 && shMon.tier >= 2 && Types.manhattanDist(ai.x, ai.y, shMon.x, shMon.y) <= 2) {
              shieldEnemyNear = true;
              break;
            }
          }
        }
        if ((shieldEnemyNear && (!ai.shield || !ai.tempBuff)) || ai.hp <= Math.floor(ai.maxHp * 0.65)) {
          if (executeHeroPower(state, ai, {}, rng)) return;
        }
      } else if (pType === 'RANGED_ARCANE_STRIKE') {
        if (executeHeroPower(state, ai, {}, rng)) return;
      } else if (pType === 'TRANSMUTE_ELIXIR' && (ai.hp <= ai.maxHp - 6 || ai.gold >= 45)) {
        if (executeHeroPower(state, ai, {}, rng)) return;
      } else if (pType === 'DIPLOMATIC_EDICT' && rng() < 0.65) {
        if (executeHeroPower(state, ai, {}, rng)) return;
      } else if (pType === 'REVEAL_AND_SNIPE' && !ai.tempBuff && rng() < 0.55) {
        if (executeHeroPower(state, ai, {}, rng)) return;
      } else if ((pType === 'SELF_COST_BUFF' || pType === 'AMBUSH_BUFF' || pType === 'LIFESTEAL_AND_GROW') && !ai.tempBuff && ai.hp >= Math.ceil(ai.maxHp * 0.65)) {
        // Use combat buff if an enemy is within 2 tiles
        var enemyNear = false;
        for (var m = 0; m < state.monsters.length; m++) {
          if (state.monsters[m].hp > 0 && Types.manhattanDist(ai.x, ai.y, state.monsters[m].x, state.monsters[m].y) <= 2) {
            enemyNear = true;
            break;
          }
        }
        if (!enemyNear) {
          for (var h = 0; h < state.heroes.length; h++) {
            var oh = state.heroes[h];
            if (oh.alive && oh.id !== ai.id && Types.manhattanDist(ai.x, ai.y, oh.x, oh.y) <= 2) {
              enemyNear = true;
              break;
            }
          }
        }
        if (enemyNear && executeHeroPower(state, ai, {}, rng)) return;
      }
    }

    // Prefer an available healing spring before taking another field fight.
    if (ai.hp <= Math.floor(ai.maxHp * 0.65)) {
      var aiSpringStep = findFirstStepTowardPredicate(
        state,
        ai,
        function (x, y, cell) {
          return cell.tileId === Types.TILE_TYPES.HEALING_SPRING && Types.safeInt(cell.springCooldown, 0) <= 0;
        },
        function (x, y) {
          return isUnsafeAiStep(x, y);
        },
        14
      );
      if (aiSpringStep && executeHeroMoveOrBump(state, ai, aiSpringStep.dx, aiSpringStep.dy, rng)) return;
    }

    // At critical HP, disengage from nearby fights and head toward safer ground.
    if (ai.hp <= Math.floor(ai.maxHp * 0.35)) {
      var nearestThreatDistanceAt = function (x, y) {
        var minDist = 9999;
        for (var th = 0; th < state.heroes.length; th++) {
          var rivalThreat = state.heroes[th];
          if (!rivalThreat.alive || rivalThreat.id === ai.id || (ai.truces && ai.truces[rivalThreat.id] > 0)) continue;
          if (ai.coalitionPact && ai.coalitionPact.partnerId === rivalThreat.id) continue;
          minDist = Math.min(minDist, Types.manhattanDist(x, y, rivalThreat.x, rivalThreat.y));
        }
        for (var tm = 0; tm < state.monsters.length; tm++) {
          var threatMonster = state.monsters[tm];
          if (threatMonster.hp <= 0) continue;
          minDist = Math.min(minDist, Types.manhattanDist(x, y, threatMonster.x, threatMonster.y));
        }
        return minDist;
      };

      var currentThreatDist = nearestThreatDistanceAt(ai.x, ai.y);
      var retreatStep = null;
      var safestDist = currentThreatDist;
      for (var retreatDir = 0; retreatDir < Types.CARDINAL_DIRS.length; retreatDir++) {
        var rdx = Types.CARDINAL_DIRS[retreatDir].dx;
        var rdy = Types.CARDINAL_DIRS[retreatDir].dy;
        var rnx = ai.x + rdx;
        var rny = ai.y + rdy;
        if (!Types.inBounds(rnx, rny, state.width, state.height)) continue;
        if (!Types.isTilePassable(state.grid[rny][rnx].tileId)) continue;
        if (isTileInRaidTelegraph(state, rnx, rny) || getMonsterAt(state, rnx, rny) || getLivingHeroAt(state, rnx, rny, ai.id)) continue;
        var retreatDist = nearestThreatDistanceAt(rnx, rny);
        if (retreatDist > safestDist) {
          safestDist = retreatDist;
          retreatStep = { dx: rdx, dy: rdy };
        }
      }
      if (retreatStep && executeHeroMoveOrBump(state, ai, retreatStep.dx, retreatStep.dy, rng)) return;
      if (currentThreatDist > 1) {
        var safeMeta = Types.TILE_METADATA[state.grid[ai.y][ai.x].tileId];
        ai.hp = Types.clamp(ai.hp + Math.max(1, safeMeta ? Types.safeInt(safeMeta.restHeal, 1) : 1), 1, ai.maxHp);
        return;
      }
    }

    // 3. Adjacent Hero Interactions (AI-vs-AI Alliance / Betrayal / Duel, or AI-vs-Player)
    for (var hi = 0; hi < state.heroes.length; hi++) {
      var targetHero = state.heroes[hi];
      if (!targetHero.alive || targetHero.id === ai.id) continue;
      if (Types.safeInt(targetHero.escapeGraceTurns, 0) > 0) continue;
      if (Types.manhattanDist(ai.x, ai.y, targetHero.x, targetHero.y) !== 1) continue;

      // Enforce 1V1_SINGLE_CLASH_PER_TURN: if targetHero already clashed with ai this turn, do not double-clash
      if (state.lastCombatResult &&
          state.lastCombatResult.turn === state.turn &&
          state.lastCombatResult.attackerId === targetHero.id &&
          state.lastCombatResult.defenderId === ai.id) {
        continue;
      }

      var hasTruce = Boolean(ai.truces && ai.truces[targetHero.id] > 0);
      var allyBond = getAllyBond(ai, targetHero.id);
      var aliveCountNow = countAliveHeroes(state);
      var clashPrev = Types.previewClash(ai, targetHero);

      // If target is Player and encounter cooldown is ready, let 5-choice encounter modal trigger first
      if (targetHero.isPlayer && Types.safeInt(ai.encounterCooldowns[targetHero.id], 0) <= 0 && !hasTruce) {
        continue;
      }

      if (hasTruce) {
        // Opportunist or Aggressive AI betrays if lethal kill on a relic holder (suppressed when Ally Bond >= 30 unless final 2)!
        var canBetrayKill = (allyBond < 30 || aliveCountNow <= 2) &&
          (ai.aiPersonality === Types.AI_PERSONALITIES.OPPORTUNIST || ai.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE) &&
          clashPrev.defenderAfter.died &&
          !clashPrev.attackerAfter.died &&
          (targetHero.spiritRelics.length > 0 || rng() < 0.3);
        if (canBetrayKill) {
          executeHeroMoveOrBump(state, ai, targetHero.x - ai.x, targetHero.y - ai.y, rng);
          return;
        }
        continue;
      }

      // Non-truced adjacent AI-vs-AI diplomatic truce chance (boosted by Ally Bond)
      if (
        !targetHero.isPlayer &&
        Types.safeInt(ai.encounterCooldowns[targetHero.id], 0) <= 0 &&
        (ai.aiPersonality === Types.AI_PERSONALITIES.DIPLOMAT || ai.aiPersonality === Types.AI_PERSONALITIES.EXPLORER || allyBond >= 30) &&
        targetHero.notoriety < 100 &&
        !clashPrev.defenderAfter.died &&
        rng() < Math.min(0.85, 0.35 + allyBond * 0.005)
      ) {
        ai.truces[targetHero.id] = 20;
        targetHero.truces[ai.id] = 20;
        ai.encounterCooldowns[targetHero.id] = 12;
        targetHero.encounterCooldowns[ai.id] = 12;
        pushBroadcast(
          state,
          Types.BROADCAST_CATEGORIES.ALLIANCE,
          '🤝 ' + ai.name + '와(과) ' + targetHero.name + '이(가) 대륙 중원에서 상호 불가침 협정을 맺었습니다.',
          { actorId: ai.id, x: ai.x, y: ai.y }
        );
        break;
      }

      // Attack if lethal kill OR strong favorable exchange (hold back early growth phase vs player & bonded allies)
      var earlyPhase = state.turn <= Types.safeInt(Types.WORLD_CONFIG.earlyGrowthPhaseTurns, 22);
      var isDomFocus = ai.preferredVictory === 'DOMINATION';
      var targetImminentWin = Types.safeInt(targetHero.ascensionTurns, 0) > 0 ||
        Types.safeInt(targetHero.coronationTurns, 0) > 0 ||
        Types.safeInt(targetHero.suzerainCount, 0) >= 2;
      var criticalHp = ai.hp <= Math.floor(ai.maxHp * 0.35);
      // Bonded allies have drastically reduced attack priority unless imminent victory or final 2 duel
      if (allyBond >= 60 && !targetImminentWin && aliveCountNow > 2) {
        continue;
      }
      if (allyBond >= 30 && !targetImminentWin && aliveCountNow > 2 && rng() < 0.8) {
        continue;
      }
      var wantsAttack = !clashPrev.attackerAfter.died && (!criticalHp || clashPrev.defenderAfter.died) && (
        clashPrev.defenderAfter.died ||
        (!earlyPhase && (ai.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE || isDomFocus || state.turn >= 100) && clashPrev.defenderAfter.hpLost >= clashPrev.attackerAfter.hpLost && ai.hp >= Math.ceil(ai.maxHp * 0.5)) ||
        (targetHero.notoriety >= 100 && clashPrev.attackerAfter.hp >= Math.ceil(ai.maxHp * 0.45)) ||
        (targetHero.hasRelicAura && clashPrev.attackerAfter.hp >= Math.ceil(ai.maxHp * 0.5)) ||
        (targetImminentWin && clashPrev.attackerAfter.hp >= Math.ceil(ai.maxHp * 0.35))
      );

      if (wantsAttack && (!targetHero.isPlayer || (!earlyPhase && rng() < 0.65))) {
        executeHeroMoveOrBump(state, ai, targetHero.x - ai.x, targetHero.y - ai.y, rng);
        return;
      }
    }

    // 3b. Mid/Late-Game AI Pursuit Dash against Wounded / Relic Aura / Imminent Victory Targets!
    var earlyGrowthActive = state.turn <= Types.safeInt(Types.WORLD_CONFIG.earlyGrowthPhaseTurns, 22);
    var aiPrefVic = ai.preferredVictory || 'DOMINATION';
    if (!earlyGrowthActive && canUseDashPursuit(state, ai) && ai.hp >= Math.ceil(ai.maxHp * 0.55)) {
      var aiDashTargets = findDashTargets(state, ai);
      for (var dt = 0; dt < aiDashTargets.length; dt++) {
        var dCand = aiDashTargets[dt];
        if (!dCand.isHero || dCand.dist < 2) continue;
        var dVictim = getHeroById(state, dCand.id);
        if (!dVictim || !dVictim.alive) continue;
        var dPrev = Types.previewClash(ai, dVictim);
        var dImminent = Types.safeInt(dVictim.ascensionTurns, 0) > 0 || Types.safeInt(dVictim.coronationTurns, 0) > 0;
        if (getAllyBond(ai, dVictim.id) >= 30 && !dImminent && countAliveHeroes(state) > 2) continue;
        if (!dPrev.attackerAfter.died && (dPrev.defenderAfter.died || dImminent || (dCand.isPursuitExtended && (aiPrefVic === 'DOMINATION' || ai.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE)))) {
          if (executeDashPursuit(state, ai, { targetId: dVictim.id }, rng)) return;
        }
      }
    }

    // 4. Adjacent City-State Actions (Quest, Donate, Shop, or Plunder!)
    var adjCity = getAdjacentCity(state, ai);
    if (adjCity && !adjCity.isRuined && !adjCity.isClosed) {
      // Plunder consideration for Domination / Aggressive AI (especially to block a rival's Diplomatic Victory!)
      var playerRef = getPlayer(state);
      var pAlive = Boolean(playerRef && playerRef.alive);
      var suzOwner = adjCity.suzerainId ? getHeroById(state, adjCity.suzerainId) : null;
      var blockDiploWin = Boolean(suzOwner && suzOwner.id !== ai.id && Types.safeInt(suzOwner.suzerainCount, 0) >= 2);
      var wantsPlunder = (aiPrefVic === 'DOMINATION' || ai.aiPersonality === Types.AI_PERSONALITIES.AGGRESSIVE ||
        (ai.aiPersonality === Types.AI_PERSONALITIES.OPPORTUNIST && blockDiploWin)) &&
        adjCity.suzerainId !== ai.id &&
        ai.level >= (pAlive ? 5 : 4) &&
        adjCity.guard &&
        !Types.previewClash(ai, adjCity.guard).attackerAfter.died &&
        (Types.previewClash(ai, adjCity.guard).defenderAfter.died || ai.hp >= Math.ceil(ai.maxHp * 0.72)) &&
        rng() < (blockDiploWin ? 0.65 : (pAlive ? 0.24 : 0.36));

      if (wantsPlunder) {
        if (executeCityInteraction(state, ai, adjCity, Types.CITY_SUB_ACTIONS.PLUNDER_CITY, null, rng)) return;
      }

      if (ai.potions < 2 && ai.gold >= 50 && ai.hp <= Math.floor(ai.maxHp * 0.75)) {
        if (executeCityInteraction(state, ai, adjCity, Types.CITY_SUB_ACTIONS.BUY_POTION, null, rng)) return;
      }

      if (canCompleteCityQuest(state, ai, adjCity)) {
        if (executeCityInteraction(state, ai, adjCity, Types.CITY_SUB_ACTIONS.COMPLETE_QUEST, null, rng)) return;
      }

      var wantDiplomacy = aiPrefVic === 'DIPLOMATIC' ||
        ai.aiPersonality === Types.AI_PERSONALITIES.DIPLOMAT ||
        (blockDiploWin && aiPrefVic !== 'DOMINATION');
      var needsRelicPart = Boolean(adjCity.relicPart && !heroHasRelicPart(ai, adjCity.relicPart.id) && Types.safeInt(adjCity.favorByHero[ai.id], 0) < (Types.CITY_STATE_CONFIG.partUnlockFavorThreshold || 50));
      var actualDonateCost = getDiscountedPrice(state, ai, adjCity, Types.CITY_STATE_CONFIG.donateGoldCost || 30);
      var donateThresholdGold = (aiPrefVic === 'DIPLOMATIC' || needsRelicPart) ? actualDonateCost : (actualDonateCost + 20);
      if ((wantDiplomacy || needsRelicPart) && ai.gold >= donateThresholdGold && Types.safeInt(adjCity.favorByHero[ai.id], 0) < (needsRelicPart ? 55 : 90) && rng() < (aiPrefVic === 'DIPLOMATIC' || needsRelicPart ? 0.85 : 0.5)) {
        if (executeCityInteraction(state, ai, adjCity, Types.CITY_SUB_ACTIONS.DONATE_GOLD, null, rng)) return;
      }

      var actualGearCost = getDiscountedPrice(state, ai, adjCity, Types.CITY_STATE_CONFIG.buyGearCost || 75);
      if (ai.equipments.length < 6 && ai.gold >= actualGearCost) {
        if (executeCityInteraction(state, ai, adjCity, Types.CITY_SUB_ACTIONS.BUY_GEAR, null, rng)) return;
      }
    }

    // 5. Low HP Recovery: seek Healing Spring or Rest
    if (ai.hp <= Math.floor(ai.maxHp * 0.45)) {
      var springStep = findFirstStepTowardPredicate(
        state,
        ai,
        function (x, y, cell) {
          return cell.tileId === Types.TILE_TYPES.HEALING_SPRING && Types.safeInt(cell.springCooldown, 0) <= 0;
        },
        function (x, y) {
          return Boolean(getMonsterAt(state, x, y) || getLivingHeroAt(state, x, y, ai.id));
        },
        14
      );
      if (springStep && executeHeroMoveOrBump(state, ai, springStep.dx, springStep.dy, rng)) {
        return;
      }
      var restTileMeta = Types.TILE_METADATA[state.grid[ai.y][ai.x].tileId];
      var rHeal = Math.max(2, restTileMeta ? Types.safeInt(restTileMeta.restHeal, 2) : 2);
      ai.hp = Types.clamp(ai.hp + rHeal, 1, ai.maxHp);
      return;
    }

    // Natural human-like scouting cadence while player is alive; fast-forward full speed during post-mortem
    var playerEntity = getPlayer(state);
    var playerIsAlive = Boolean(playerEntity && playerEntity.alive);
    var scoutingPauseChance = playerIsAlive ? 0.42 : 0.08;
    if (rng() < scoutingPauseChance) {
      var curMeta = Types.TILE_METADATA[state.grid[ai.y][ai.x].tileId];
      ai.hp = Types.clamp(ai.hp + Math.max(1, curMeta ? curMeta.restHeal : 1), 1, ai.maxHp);
      return;
    }

    // 6. Goal-Directed Movement via BFS
    function isUnsafeAiStep(x, y) {
      var mon = getMonsterAt(state, x, y);
      if (isTileInRaidTelegraph(state, x, y)) {
        if (!(mon && mon.category === 'CENTRAL_RAID' && Types.previewClash(ai, mon, { assistHero: getCoalitionAssistHero(state, ai, mon) }).defenderAfter.died)) {
          return true;
        }
      }
      if (mon) {
        var cl = Types.previewClash(ai, mon, { assistHero: getCoalitionAssistHero(state, ai, mon) });
        if (mon.category === 'HIDDEN_BOSS') {
          if (cl.attackerAfter.died || (!cl.defenderAfter.died && (ai.atk < 38 || cl.attackerAfter.hp < Math.ceil(ai.maxHp * 0.55)))) {
            return true;
          }
        } else {
          if (cl.attackerAfter.died) return true;
          if (!cl.defenderAfter.died && cl.attackerAfter.hp <= Math.floor(ai.maxHp * 0.4)) return true;
        }
      }
      var oh = getLivingHeroAt(state, x, y, ai.id);
      if (oh) {
        if (state.lastCombatResult &&
            state.lastCombatResult.turn === state.turn &&
            state.lastCombatResult.attackerId === oh.id &&
            state.lastCombatResult.defenderId === ai.id) {
          return true;
        }
        if (ai.truces && ai.truces[oh.id] > 0) return true;
        var hCl = Types.previewClash(ai, oh, { assistHero: getCoalitionAssistHero(state, ai, oh) });
        if (hCl.attackerAfter.died || (!hCl.defenderAfter.died && hCl.attackerAfter.hp <= Math.floor(ai.maxHp * 0.45))) {
          return true;
        }
      }
      return false;
    }

    var aliveHeroCount = 0;
    for (var ah = 0; ah < state.heroes.length; ah++) {
      if (state.heroes[ah].alive) aliveHeroCount++;
    }
    var endGameRoyale = state.turn >= 110 || aliveHeroCount <= 4;
    var localAwareRadius = playerIsAlive ? (earlyGrowthActive ? 5 : 6) : 45;
    var bfsHorizon = playerIsAlive ? (endGameRoyale ? 36 : (earlyGrowthActive ? 14 : 22)) : 48;
    var aiSpawnX = Types.safeInt(ai.spawnX, ai.x);
    var aiSpawnY = Types.safeInt(ai.spawnY, ai.y);

    if (ai.coalitionPact && executeCoalitionPactStep(state, ai, rng)) return;

    var goalStep = findFirstStepTowardPredicate(
      state,
      ai,
      function (x, y, cell) {
        if (playerIsAlive && earlyGrowthActive && Types.manhattanDist(x, y, aiSpawnX, aiSpawnY) > 10) {
          return false;
        }
        var isLocallyKnown = !playerIsAlive ||
          Types.chebyshevDist(ai.x, ai.y, x, y) <= localAwareRadius;

        // A. Unclaimed Spirit Relic Altars — AI actively contests globally revealed relics just like player Auto-Explore!
        var wr = getWorldRelicAt(state, x, y);
        if (wr && (wr.revealedToAll !== false || !playerIsAlive || isLocallyKnown)) {
          return !isUnsafeAiStep(x, y);
        }

        // B. Treasure Shrines (within scouting awareness)
        if (isLocallyKnown && cell.tileId === Types.TILE_TYPES.SHRINE) {
          return !isUnsafeAiStep(x, y);
        }

        // C. Winnable Monsters, Central Raid, Imperial Vault & Boss Dungeons
        var m = getMonsterAt(state, x, y);
        if (m) {
          var mAssist = getCoalitionAssistHero(state, ai, m);
          var mCl = Types.previewClash(ai, m, { assistHero: mAssist });
          if (m.category === 'CENTRAL_RAID') {
            var raidReady = (ai.level >= 7 || Boolean(ai.coalitionPact && ai.coalitionPact.targetType === 'RAID') || m.hp <= 45) &&
              (!mCl.attackerAfter.died && (mCl.defenderAfter.died || (ai.hp >= Math.ceil(ai.maxHp * 0.65) && mCl.attackerAfter.hp >= Math.ceil(ai.maxHp * 0.45))));
            return raidReady;
          }
          if (m.category === 'HIDDEN_BOSS') {
            return !mCl.attackerAfter.died && (mCl.defenderAfter.died || (ai.atk >= 38 && mCl.attackerAfter.hp >= Math.ceil(ai.maxHp * 0.55)));
          }
          if (m.category === 'WORLD_BOSS' || m.category === 'VAULT_GUARD') {
            var minBossTurn = aiPrefVic === 'FEAT' ? 40 : 55;
            var minBossLvl = m.category === 'VAULT_GUARD' ? 5 : (aiPrefVic === 'FEAT' ? 6 : 7);
            var bossReady = (!playerIsAlive && ai.level >= 5) || (!earlyGrowthActive && state.turn >= minBossTurn && ai.level >= minBossLvl);
            return bossReady && !mCl.attackerAfter.died && (mCl.defenderAfter.died || mCl.attackerAfter.hp >= Math.ceil(ai.maxHp * 0.45));
          }
          if (isLocallyKnown) {
            return !mCl.attackerAfter.died && (mCl.defenderAfter.died || mCl.attackerAfter.hp >= Math.ceil(ai.maxHp * 0.55));
          }
        }

        // D. City-State Diplomacy (Relic Parts & Suzerain) / Quest / Plunder Targets
        var c = getCityAt(state, x, y);
        if (c && !c.isRuined && !c.isClosed) {
          var knowsCity = !playerIsAlive || isLocallyKnown || ai.knownCoords.indexOf(y * state.width + x) !== -1;
          var wantsPart = Boolean(c.relicPart && !heroHasRelicPart(ai, c.relicPart.id) && Types.safeInt(c.favorByHero[ai.id], 0) < (Types.CITY_STATE_CONFIG.partUnlockFavorThreshold || 50));
          if ((aiPrefVic === 'DIPLOMATIC' || ai.aiPersonality === Types.AI_PERSONALITIES.DIPLOMAT) && knowsCity && wantsPart && ai.gold >= 35) {
            return true;
          }
          if (aiPrefVic === 'DIPLOMATIC' && knowsCity && c.suzerainId !== ai.id && ai.gold >= 35) {
            return true;
          }
          if (knowsCity && canCompleteCityQuest(state, ai, c)) {
            return true;
          }
          var citySuzHero = c.suzerainId ? getHeroById(state, c.suzerainId) : null;
          var isDiploRivalCity = Boolean(citySuzHero && citySuzHero.id !== ai.id && Types.safeInt(citySuzHero.suzerainCount, 0) >= 2);
          if (!earlyGrowthActive && (aiPrefVic === 'DOMINATION' || isDiploRivalCity) && knowsCity && ai.level >= 5 && c.suzerainId !== ai.id && ai.hp >= Math.ceil(ai.maxHp * 0.78)) {
            return true;
          }
        }

        // E. Coalition Target / Bounty Hunting / Relic Aura / End-Game Battle Royale Hunting
        var rv = getLivingHeroAt(state, x, y, ai.id);
        if (rv && Types.safeInt(rv.escapeGraceTurns, 0) <= 0 && !earlyGrowthActive && !(ai.truces && ai.truces[rv.id] > 0)) {
          var isCoalitionTarget = Boolean(ai.coalitionPact && ai.coalitionPact.targetType === 'HERO' && ai.coalitionPact.targetId === rv.id);
          var isUrgentLeader = Types.safeInt(rv.ascensionTurns, 0) > 0 || Types.safeInt(rv.relicParts && rv.relicParts.length, 0) >= 4 || rv.pentagonForged;
          var rvBond = getAllyBond(ai, rv.id);
          if (rvBond >= 30 && !isCoalitionTarget && !isUrgentLeader && countAliveHeroes(state) > 2) {
            return false;
          }
          var canSpotRival = endGameRoyale || isCoalitionTarget || isUrgentLeader || rv.hasRelicAura || rv.notoriety >= 100 || isLocallyKnown;
          var rvCl = Types.previewClash(ai, rv, { assistHero: getCoalitionAssistHero(state, ai, rv) });
          var endGameWantsFight = endGameRoyale && !rvCl.attackerAfter.died &&
            (rvCl.defenderAfter.died || (ai.hp >= Math.ceil(ai.maxHp * 0.55) && rvCl.defenderAfter.hpLost >= rvCl.attackerAfter.hpLost));
          if (endGameWantsFight || (canSpotRival &&
              (isCoalitionTarget || isUrgentLeader || rv.notoriety >= 100 || rv.hasRelicAura || aiPrefVic === 'DOMINATION') &&
              !rvCl.attackerAfter.died &&
              (isCoalitionTarget || isUrgentLeader || rvCl.defenderAfter.died))) {
            return true;
          }
        }

        return false;
      },
      isUnsafeAiStep,
      bfsHorizon
    );

    if (!goalStep && (!playerIsAlive || rng() < 0.45)) {
      goalStep = findFirstStepTowardPredicate(
        state,
        ai,
        function (x, y) {
          return ai.knownCoords.indexOf(y * state.width + x) === -1 && !isUnsafeAiStep(x, y);
        },
        isUnsafeAiStep,
        bfsHorizon
      );
    }

    if (goalStep && executeHeroMoveOrBump(state, ai, goalStep.dx, goalStep.dy, rng)) {
      // Diplomat envoy stride: when marching toward an open City-State, take 1 bonus step toward it
      if (ai.alive && ai.aiPersonality === Types.AI_PERSONALITIES.DIPLOMAT && goalStep.goalX !== undefined && goalStep.goalY !== undefined) {
        var destCity = getCityAt(state, goalStep.goalX, goalStep.goalY);
        if (destCity && !destCity.isRuined && !destCity.isClosed && Types.manhattanDist(ai.x, ai.y, destCity.x, destCity.y) > 1) {
          var step2 = findFirstStepTowardPredicate(state, ai, function (x, y) {
            return x === destCity.x && y === destCity.y;
          }, isUnsafeAiStep, 24);
          if (step2) {
            var next2Hero = getLivingHeroAt(state, ai.x + step2.dx, ai.y + step2.dy, ai.id);
            var next2Mon = getMonsterAt(state, ai.x + step2.dx, ai.y + step2.dy);
            if (!next2Hero && !next2Mon) {
              executeHeroMoveOrBump(state, ai, step2.dx, step2.dy, rng);
            }
          }
        }
      }
      // Ranger passive: Windstrider — bonus 1 step (2 tiles/turn) when chasing an unclaimed Spirit Relic
      if (ai.alive && ai.heroPower && ai.heroPower.relicStridePassive && goalStep.goalX !== undefined && goalStep.goalY !== undefined) {
        var destRelic = getWorldRelicAt(state, goalStep.goalX, goalStep.goalY);
        if (destRelic && !destRelic.claimed && !destRelic.collected && Types.manhattanDist(ai.x, ai.y, destRelic.x, destRelic.y) >= 1) {
          var rStep2 = findFirstStepTowardPredicate(state, ai, function (x, y) {
            return x === destRelic.x && y === destRelic.y;
          }, isUnsafeAiStep, 28);
          if (rStep2) {
            var rNext2Hero = getLivingHeroAt(state, ai.x + rStep2.dx, ai.y + rStep2.dy, ai.id);
            var rNext2Mon = getMonsterAt(state, ai.x + rStep2.dx, ai.y + rStep2.dy);
            if (!rNext2Hero && !rNext2Mon) {
              executeHeroMoveOrBump(state, ai, rStep2.dx, rStep2.dy, rng);
            }
          }
        }
      }
      return;
    }

    // Fallback random valid cardinal step
    var dirs = Types.CARDINAL_DIRS.slice();
    shuffleInPlace(dirs, rng);
    for (var d = 0; d < dirs.length; d++) {
      var nx = ai.x + dirs[d].dx;
      var ny = ai.y + dirs[d].dy;
      if (!Types.inBounds(nx, ny, state.width, state.height)) continue;
      if (!Types.isTilePassable(state.grid[ny][nx].tileId)) continue;
      if (isUnsafeAiStep(nx, ny)) continue;
      if (executeHeroMoveOrBump(state, ai, dirs[d].dx, dirs[d].dy, rng)) return;
    }
  }

  function runAiTurnWithDragonSoul(state, ai, rng) {
    executeSingleAiTurn(state, ai, rng, false);
    if (ai.alive && Types.safeInt(ai.dragonSoulTurns, 0) > 0 && !ai.freeMoveUsedThisTurn && state.status === 'PLAYING') {
      ai.freeMoveUsedThisTurn = true;
      executeSingleAiTurn(state, ai, rng, true);
    }
  }

  // ============================================================================
  // 13. WORLD TURN ADVANCEMENT, VICTORY & POST-MORTEM CHRONICLE
  // ============================================================================

  function unsealCentralSanctuary(state) {
    if (!state || !state.centralSanctuarySealed) return false;
    var raidCx = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerX, 17) : 17;
    var raidCy = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerY, 17) : 17;
    var clearRad = Types.LATE_GAME_CONFIG ? Types.safeInt(Types.LATE_GAME_CONFIG.arenaClearRadius, 6) : 6;
    var sealTrace = '봉인된 중앙 성역 — 후반 결전 또는 바하무트 강림 시 개방';

    for (var y = raidCy - clearRad; y <= raidCy + clearRad; y++) {
      for (var x = raidCx - clearRad; x <= raidCx + clearRad; x++) {
        if (!Types.inBounds(x, y, state.width, state.height)) continue;
        var cell = state.grid[y][x];
        if (!cell) continue;
        if (cell.cityId) continue;
        if (
          cell.tileId === Types.TILE_TYPES.BOSS_DUNGEON ||
          cell.tileId === Types.TILE_TYPES.SHRINE ||
          cell.tileId === Types.TILE_TYPES.HEALING_SPRING
        ) continue;
        if (cell.tileId === Types.TILE_TYPES.MOUNTAIN || cell.trace === sealTrace) {
          var t = mutateTile(state, x, y);
          t.tileId = Types.TILE_TYPES.PLAINS;
          if (t.trace === sealTrace) t.trace = null;
        }
      }
    }

    // Place 4 symmetric tactical POIs around the unsealed Central Sanctuary (2 Healing Springs E/W, 2 Treasure Shrines N/S)
    var tacticalPois = [
      { x: raidCx - 5, y: raidCy, tileId: Types.TILE_TYPES.HEALING_SPRING, trace: '중앙 성역 서쪽 치유의 샘' },
      { x: raidCx + 5, y: raidCy, tileId: Types.TILE_TYPES.HEALING_SPRING, trace: '중앙 성역 동쪽 치유의 샘' },
      { x: raidCx, y: raidCy - 5, tileId: Types.TILE_TYPES.SHRINE, trace: '중앙 성역 북쪽 고대 유적' },
      { x: raidCx, y: raidCy + 5, tileId: Types.TILE_TYPES.SHRINE, trace: '중앙 성역 남쪽 고대 유적' }
    ];
    for (var tpi = 0; tpi < tacticalPois.length; tpi++) {
      var tp = tacticalPois[tpi];
      if (!Types.inBounds(tp.x, tp.y, state.width, state.height)) continue;
      var tpCell = state.grid[tp.y][tp.x];
      if (!tpCell || tpCell.cityId || getEntityAt(state, tp.x, tp.y)) continue;
      var mTp = mutateTile(state, tp.x, tp.y);
      mTp.tileId = tp.tileId;
      mTp.springCooldown = 0;
      mTp.trace = tp.trace;
    }

    state.centralSanctuarySealed = false;

    var passableCount = 0;
    for (var py = 0; py < state.height; py++) {
      for (var px = 0; px < state.width; px++) {
        if (Types.isTilePassable(state.grid[py][px].tileId)) passableCount++;
      }
    }
    state.passableTileCount = passableCount;

    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.CENTRAL_RAID,
      '중앙 성역의 고대 결계가 해제되었습니다! 결전장이 열립니다.',
      { x: raidCx, y: raidCy }
    );
    return true;
  }

  function spawnCentralRaidBoss(state, rng) {
    unsealCentralSanctuary(state);
    var cfg = Types.CENTRAL_RAID_CONFIG;
    var cx = cfg.centerX !== undefined ? cfg.centerX : 17;
    var cy = cfg.centerY !== undefined ? cfg.centerY : 17;
    var fw = Math.max(1, Types.safeInt(cfg.footprintWidth, 2));
    var fh = Math.max(1, Types.safeInt(cfg.footprintHeight, 2));
    var rad = cfg.arenaRadius || 3;

    // Flatten mountain/water within arena around the 2x2 throne (preserving cities & boss dungeons)
    for (var ty = cy - rad; ty < cy + fh + rad; ty++) {
      for (var tx = cx - rad; tx < cx + fw + rad; tx++) {
        if (!Types.inBounds(tx, ty, state.width, state.height)) continue;
        var cell = state.grid[ty][tx];
        var onFootprint = tx >= cx && tx < cx + fw && ty >= cy && ty < cy + fh;
        if (onFootprint && !cell.cityId && cell.tileId !== Types.TILE_TYPES.BOSS_DUNGEON) {
          var fTile = mutateTile(state, tx, ty);
          fTile.tileId = Types.TILE_TYPES.RUINS;
        } else if (!Types.isTilePassable(cell.tileId) && !cell.cityId && cell.tileId !== Types.TILE_TYPES.BOSS_DUNGEON) {
          mutateTile(state, tx, ty).tileId = Types.TILE_TYPES.WASTELAND;
        }
      }
    }

    // Displace any heroes or monsters standing inside the 2x2 Bahamut footprint `(cx..cx+fw-1, cy..cy+fh-1)`
    for (var fy = 0; fy < fh; fy++) {
      for (var fx = 0; fx < fw; fx++) {
        var bx = cx + fx;
        var by = cy + fy;
        var occHero = getLivingHeroAt(state, bx, by, null);
        var occMon = getMonsterAt(state, bx, by);
        if (occHero || occMon) {
          var placed = false;
          for (var ring = 1; ring <= 4 && !placed; ring++) {
            for (var oy = cy - ring; oy < cy + fh + ring && !placed; oy++) {
              for (var ox = cx - ring; ox < cx + fw + ring && !placed; ox++) {
                if (ox >= cx && ox < cx + fw && oy >= cy && oy < cy + fh) continue;
                if (!Types.inBounds(ox, oy, state.width, state.height)) continue;
                if (!Types.isTilePassable(state.grid[oy][ox].tileId)) continue;
                if (getLivingHeroAt(state, ox, oy, null) || getMonsterAt(state, ox, oy)) continue;
                if (occHero) { occHero.x = ox; occHero.y = oy; }
                if (occMon && occMon.category !== 'CENTRAL_RAID') { occMon.x = ox; occMon.y = oy; }
                placed = true;
              }
            }
          }
        }
      }
    }

    var boss = createMonsterInstance(state, cfg.bossId || 'raid_bahamut', cx, cy, {
      id: 'raid_bahamut_boss',
      footprintWidth: fw,
      footprintHeight: fh,
      anchoredAtCenter: true
    });
    state.monsters.push(boss);
    state.centralRaid = {
      status: 'ACTIVE',
      telegraph: null,
      lastEvent: null,
      cycleStep: 0,
      slayerId: null,
      slayerName: null,
      slainTurn: null,
      deathX: cx,
      deathY: cy
    };

    var dsDurText = (cfg.dragonSoulBuff && cfg.dragonSoulBuff.durationTurns ? cfg.dragonSoulBuff.durationTurns : 30) + '턴간';
    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.CENTRAL_RAID,
      '🐉🔥 [중앙 재앙 강림!] 맵 정중앙(' + cx + '~' + (cx + fw - 1) + ',' + cy + '~' + (cy + fh - 1) + ' 2×2 권좌)에 거대 재앙룡 『' + boss.name + '』이(가) 강림했습니다! 막타 영웅은 ' + dsDurText + ' 『용신의 화신』이 됩니다!',
      { x: cx, y: cy }
    );
  }

  function tickCentralRaidSystem(state, rng) {
    if (!state.centralRaid) {
      state.centralRaid = {
        status: 'DORMANT',
        telegraph: null,
        lastEvent: null,
        cycleStep: 0,
        slayerId: null,
        slayerName: null,
        slainTurn: null,
        deathX: 17,
        deathY: 17
      };
    }
    var cfg = Types.CENTRAL_RAID_CONFIG;
    var fw = Math.max(1, Types.safeInt(cfg.footprintWidth, 2));
    var fh = Math.max(1, Types.safeInt(cfg.footprintHeight, 2));

    if (state.turn === cfg.warningTurn && state.centralRaid.status === 'DORMANT') {
      state.centralRaid.status = 'WARNING';
      pushBroadcast(
        state,
        Types.BROADCAST_CATEGORIES.CENTRAL_RAID,
        '🌋 [중앙 레이드 전조] ' + (cfg.spawnTurn - cfg.warningTurn) + '턴 뒤 맵 중앙(' + cfg.centerX + ',' + cfg.centerY + ' 2×2)에서 거대 재앙룡 『' + cfg.bossName + '』이(가) 깨어납니다!',
        { x: cfg.centerX, y: cfg.centerY }
      );
      return;
    }

    if (state.turn === cfg.spawnTurn && (state.centralRaid.status === 'DORMANT' || state.centralRaid.status === 'WARNING')) {
      spawnCentralRaidBoss(state, rng);
    }

    var raidBoss = findCentralRaidBoss(state);
    if (state.centralRaid.status !== 'ACTIVE' || !raidBoss) return;

    // Bahamut NEVER wanders off its central 2x2 throne!
    raidBoss.x = cfg.centerX !== undefined ? cfg.centerX : 17;
    raidBoss.y = cfg.centerY !== undefined ? cfg.centerY : 17;
    raidBoss.footprintWidth = fw;
    raidBoss.footprintHeight = fh;

    // 1. Execute existing telegraph from previous turn (stationary Breath OR Wing-Slam Charge Shockwave + Knockback!)
    var tel = state.centralRaid.telegraph;
    if (tel) {
      var hitHeroIds = [];
      if (tel.type === 'BREATH') {
        var bDmg = cfg.breathDamage || 18;
        for (var i = 0; i < state.heroes.length; i++) {
          var h = state.heroes[i];
          if (!h.alive) continue;
          var onTile = false;
          for (var t = 0; t < tel.tiles.length; t++) {
            if (tel.tiles[t].x === h.x && tel.tiles[t].y === h.y) {
              onTile = true;
              break;
            }
          }
          if (!onTile) continue;
          hitHeroIds.push(h.id);
          if (h.shield) {
            h.shield = false;
          } else {
            var effArm = Math.floor(Types.safeInt(h.armor, 0) * 0.5);
            var dmg = Math.max(1, bDmg - effArm);
            h.lastCombatTurn = state.turn;
            h.hp -= dmg;
            if (h.hp <= 0) {
              handleHeroDeath(state, h, raidBoss, null, rng);
            } else {
              syncHeroStats(h, state);
            }
          }
        }
        state.centralRaid.lastEvent = {
          turn: state.turn,
          type: 'BREATH',
          dx: tel.dx,
          dy: tel.dy,
          tiles: tel.tiles,
          hitHeroIds: hitHeroIds
        };
        state.centralRaid.telegraph = null;
      } else if (tel.type === 'CHARGE') {
        // Anchored Lunge Slam: Bahamut lunges forward from its 2x2 central throne and snaps right back,
        // dealing chargeDamage along the 2-tile-wide charge lane and knocking heroes outward!
        var cDmg = cfg.chargeDamage || 18;
        var knockbacks = [];
        var perpX = tel.dy !== 0 ? 1 : 0;
        var perpY = tel.dx !== 0 ? 1 : 0;

        for (var hi = 0; hi < state.heroes.length; hi++) {
          var hitHero = state.heroes[hi];
          if (!hitHero.alive) continue;
          var inChargeLane = false;
          for (var ct = 0; ct < tel.tiles.length; ct++) {
            if (tel.tiles[ct].x === hitHero.x && tel.tiles[ct].y === hitHero.y) {
              inChargeLane = true;
              break;
            }
          }
          if (!inChargeLane) continue;

          hitHeroIds.push(hitHero.id);
          if (hitHero.shield) {
            hitHero.shield = false;
          } else {
            var effArmC = Math.floor(Types.safeInt(hitHero.armor, 0) * 0.5);
            var dmgC = Math.max(1, cDmg - effArmC);
            hitHero.lastCombatTurn = state.turn;
            hitHero.hp -= dmgC;
          }

          if (hitHero.hp <= 0) {
            handleHeroDeath(state, hitHero, raidBoss, null, rng);
          } else {
            var kbDist = cfg.chargeKnockbackTiles || 1;
            var kbX = hitHero.x;
            var kbY = hitHero.y;
            var dirsKb = [1, -1];
            var foundKb = false;
            for (var kStep = kbDist; kStep >= 1 && !foundKb; kStep--) {
              for (var ds = 0; ds < dirsKb.length && !foundKb; ds++) {
                var candX = hitHero.x + perpX * dirsKb[ds] * kStep;
                var candY = hitHero.y + perpY * dirsKb[ds] * kStep;
                if (!Types.inBounds(candX, candY, state.width, state.height)) continue;
                if (!Types.isTilePassable(state.grid[candY][candX].tileId)) continue;
                if (getLivingHeroAt(state, candX, candY, null) || getMonsterAt(state, candX, candY)) continue;
                kbX = candX;
                kbY = candY;
                foundKb = true;
              }
            }
            if (!foundKb) {
              // Push backward along charge direction if side tiles blocked
              var pushX = hitHero.x + (tel.dx || 0) * kbDist;
              var pushY = hitHero.y + (tel.dy || 0) * kbDist;
              if (Types.inBounds(pushX, pushY, state.width, state.height) &&
                  Types.isTilePassable(state.grid[pushY][pushX].tileId) &&
                  !getLivingHeroAt(state, pushX, pushY, null) &&
                  !getMonsterAt(state, pushX, pushY)) {
                kbX = pushX;
                kbY = pushY;
              }
            }
            if (kbX !== hitHero.x || kbY !== hitHero.y) {
              knockbacks.push({
                heroId: hitHero.id,
                fromX: hitHero.x,
                fromY: hitHero.y,
                toX: kbX,
                toY: kbY
              });
              hitHero.x = kbX;
              hitHero.y = kbY;
            }
            syncHeroStats(hitHero, state);
          }
        }

        state.centralRaid.lastEvent = {
          turn: state.turn,
          type: 'CHARGE',
          dx: tel.dx,
          dy: tel.dy,
          fromX: raidBoss.x,
          fromY: raidBoss.y,
          toX: raidBoss.x,
          toY: raidBoss.y,
          tiles: tel.tiles,
          hitHeroIds: hitHeroIds,
          knockbacks: knockbacks
        };
        state.centralRaid.telegraph = null;
      }
    }

    // 2. Schedule next turn telegraph from Bahamut's 2x2 footprint edge!
    if (raidBoss.hp > 0 && !state.centralRaid.telegraph) {
      var centerMidX = raidBoss.x + (fw - 1) * 0.5;
      var centerMidY = raidBoss.y + (fh - 1) * 0.5;
      var nearest = null;
      var minD = 9999;
      for (var nh = 0; nh < state.heroes.length; nh++) {
        var candH = state.heroes[nh];
        if (!candH.alive) continue;
        var distH = Types.manhattanDistToEntity(candH.x, candH.y, raidBoss);
        if (distH < minD) {
          minD = distH;
          nearest = candH;
        }
      }
      var dx = 0;
      var dy = 1;
      if (nearest) {
        var diffX = nearest.x - centerMidX;
        var diffY = nearest.y - centerMidY;
        if (Math.abs(diffX) >= Math.abs(diffY)) {
          dx = diffX >= 0 ? 1 : -1;
          dy = 0;
        } else {
          dx = 0;
          dy = diffY >= 0 ? 1 : -1;
        }
      }

      // Front edge coordinate outside the 2x2 footprint
      var startEdgeX = dx > 0 ? (raidBoss.x + fw - 1) : raidBoss.x;
      var startEdgeY = dy > 0 ? (raidBoss.y + fh - 1) : raidBoss.y;

      state.centralRaid.cycleStep = Types.safeInt(state.centralRaid.cycleStep, 0) + 1;
      var stepMod = state.centralRaid.cycleStep % 3;
      if (stepMod === 1) {
        // 4-tile-wide (spanning 2x2 dragon width + 1 tile margin on each side) x 10-tile-long colossal Breath!
        var bLen = cfg.breathLength || 10;
        var bTiles = [];
        for (var s = 1; s <= bLen; s++) {
          if (dx !== 0) {
            for (var wy = raidBoss.y - 1; wy <= raidBoss.y + fh; wy++) {
              var bx = startEdgeX + dx * s;
              if (Types.inBounds(bx, wy, state.width, state.height)) {
                bTiles.push({ x: bx, y: wy });
              }
            }
          } else {
            for (var wx = raidBoss.x - 1; wx <= raidBoss.x + fw; wx++) {
              var by = startEdgeY + dy * s;
              if (Types.inBounds(wx, by, state.width, state.height)) {
                bTiles.push({ x: wx, y: by });
              }
            }
          }
        }
        state.centralRaid.telegraph = {
          type: 'BREATH',
          dx: dx,
          dy: dy,
          originX: raidBoss.x,
          originY: raidBoss.y,
          tiles: bTiles
        };
      } else if (stepMod === 2) {
        // Resting turn (숨고르기): No telegraph placed so heroes can safely approach and strike Bahamut!
        state.centralRaid.telegraph = null;
        state.centralRaid.restingTurn = state.turn;
      } else {
        // 2-tile-wide (matching 2x2 dragon body) x 5-tile-long Stationary Slam Charge + Knockback!
        var cLen = cfg.chargeLength || 5;
        var cTiles = [];
        for (var cs = 1; cs <= cLen; cs++) {
          if (dx !== 0) {
            for (var cyOff = 0; cyOff < fh; cyOff++) {
              var cx2 = startEdgeX + dx * cs;
              var cy2 = raidBoss.y + cyOff;
              if (Types.inBounds(cx2, cy2, state.width, state.height)) {
                cTiles.push({ x: cx2, y: cy2 });
              }
            }
          } else {
            for (var cxOff = 0; cxOff < fw; cxOff++) {
              var cx3 = raidBoss.x + cxOff;
              var cy3 = startEdgeY + dy * cs;
              if (Types.inBounds(cx3, cy3, state.width, state.height)) {
                cTiles.push({ x: cx3, y: cy3 });
              }
            }
          }
        }
        state.centralRaid.telegraph = {
          type: 'CHARGE',
          dx: dx,
          dy: dy,
          fromX: raidBoss.x,
          fromY: raidBoss.y,
          toX: raidBoss.x,
          toY: raidBoss.y,
          tiles: cTiles
        };
      }
    }
  }

  function spawnScheduledSpiritRelics(state, rng) {
    for (var i = 0; i < Types.SPIRIT_RELICS.length; i++) {
      var relic = Types.SPIRIT_RELICS[i];
      if (relic.source !== 'SCHEDULED_DESCENT' || relic.descentTurn !== state.turn) continue;

      // Ensure not already spawned or owned or vanished
      var exists = false;
      for (var w = 0; w < state.worldRelics.length; w++) {
        if (state.worldRelics[w].id === relic.id) exists = true;
      }
      for (var h = 0; h < state.heroes.length; h++) {
        for (var r = 0; r < state.heroes[h].spiritRelics.length; r++) {
          if (state.heroes[h].spiritRelics[r].id === relic.id) exists = true;
        }
      }
      for (var v = 0; v < state.vanishedRelics.length; v++) {
        if (state.vanishedRelics[v].id === relic.id) exists = true;
      }
      if (exists) continue;

      var candidates = [];
      for (var y = 7; y <= state.height - 8; y++) {
        for (var x = 7; x <= state.width - 8; x++) {
          var cell = state.grid[y][x];
          if (
            (cell.tileId === Types.TILE_TYPES.PLAINS ||
              cell.tileId === Types.TILE_TYPES.WASTELAND ||
              cell.tileId === Types.TILE_TYPES.FOREST ||
              cell.tileId === Types.TILE_TYPES.RUINS) &&
            !cell.cityId &&
            !cell.spiritRelicId &&
            !getEntityAt(state, x, y) &&
            !getWorldRelicAt(state, x, y)
          ) {
            candidates.push({ x: x, y: y });
          }
        }
      }

      if (candidates.length > 0) {
        var pt = candidates[Math.floor(rng() * candidates.length)];
        var mTile = mutateTile(state, pt.x, pt.y);
        mTile.tileId = Types.TILE_TYPES.SHRINE;
        mTile.spiritRelicId = relic.id;
        mTile.trace = 'T' + state.turn + ' - 하늘이 갈라지며 영물 『' + relic.name + '』의 제단이 강림함!';
        if (mTile.fog === Types.FOG_STATES.UNEXPLORED) {
          mTile.fog = Types.FOG_STATES.EXPLORED;
        }

        state.worldRelics.push({
          id: relic.id,
          relicId: relic.id,
          name: relic.name,
          x: pt.x,
          y: pt.y,
          source: 'SCHEDULED_DESCENT',
          descentTurn: state.turn,
          spriteFrame: relic.spriteFrame,
          revealedToAll: true
        });

        pushBroadcast(
          state,
          Types.BROADCAST_CATEGORIES.SPIRIT_DESCENT,
          '🌠 [영물 강림] 대륙 내륙 (' + pt.x + ',' + pt.y + ')에 고대 영물 『' + relic.name + '』의 제단이 강림했습니다!',
          { x: pt.x, y: pt.y }
        );
      }
    }
  }

  function maybeEnterLateGamePhase(state, rng) {
    if (!state || state.lateGamePhase) return false;
    var cfg = Types.LATE_GAME_CONFIG || { lateGameTurn: 200, revealAllAliveThreshold: 4, centralRadius: 9 };
    var aliveCount = 0;
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i] && state.heroes[i].alive) aliveCount++;
    }
    var triggerByTurn = Types.safeInt(state.turn, 1) >= Types.safeInt(cfg.lateGameTurn, 200);
    var triggerByAlive = aliveCount <= Types.safeInt(cfg.revealAllAliveThreshold, 4);
    if (!triggerByTurn && !triggerByAlive) return false;

    state.lateGamePhase = true;
    unsealCentralSanctuary(state);

    // 1. Close outer 5 city-states
    var closedCount = 0;
    for (var c = 0; c < state.cityStates.length; c++) {
      var city = state.cityStates[c];
      if (!city || city.isImperialCabinet) continue;
      if (!city.isClosed) {
        city.isClosed = true;
        closedCount++;
      }
    }

    // 2. Open inland Imperial Cabinet City near central battlefield
    if (!state.imperialCabinetOpened && Types.IMPERIAL_CABINET_CITY) {
      var icDef = Types.IMPERIAL_CABINET_CITY;
      var raidCx = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerX, 17) : 17;
      var raidCy = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerY, 17) : 17;
      var targetX = Types.clamp(raidCx + Types.safeInt(icDef.offsetX, -4), 2, state.width - 3);
      var targetY = Types.clamp(raidCy + Types.safeInt(icDef.offsetY, 3), 2, state.height - 3);

      var chosen = null;
      var bestDist = 999;
      for (var dy = -2; dy <= 2; dy++) {
        for (var dx = -2; dx <= 2; dx++) {
          var tx = Types.clamp(targetX + dx, 2, state.width - 3);
          var ty = Types.clamp(targetY + dy, 2, state.height - 3);
          var cell = state.grid[ty][tx];
          if (!Types.isTilePassable(cell.tileId) || cell.cityId) continue;
          if (getMonsterAt(state, tx, ty)) continue;
          var dist = Math.abs(dx) + Math.abs(dy);
          if (dist < bestDist) {
            bestDist = dist;
            chosen = { x: tx, y: ty };
          }
        }
      }
      if (!chosen) chosen = { x: targetX, y: targetY };

      var icCell = mutateTile(state, chosen.x, chosen.y);
      icCell.tileId = icDef.tileId;
      icCell.cityId = icDef.id;
      icCell.fog = Types.FOG_STATES.VISIBLE;

      var favorMap = {};
      for (var f = 0; f < state.heroes.length; f++) {
        favorMap[state.heroes[f].id] = Types.CITY_STATE_CONFIG.initialFavor;
      }
      var icCity = {
        id: icDef.id,
        entityType: 'CITY',
        type: icDef.type,
        name: icDef.name,
        tileId: icDef.tileId,
        originalTileId: icDef.tileId,
        bannerColor: icDef.bannerColor,
        suzerainBonus: icDef.suzerainBonus,
        relicPart: null,
        x: chosen.x,
        y: chosen.y,
        favorByHero: favorMap,
        suzerainId: null,
        isRuined: false,
        isClosed: false,
        isImperialCabinet: true,
        imperialRelicClaimedBy: {},
        ruinedTurnsLeft: 0,
        shopGearId: rollGearDrop(3, rng).id,
        quest: null,
        guard: null
      };
      icCity.quest = generateCityQuest(state, icCity, rng);
      state.cityStates.push(icCity);
      state.imperialCabinetOpened = true;
    }

    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.CENTRAL_RAID,
      '⚔️ 후반 결전 개시! 전 대륙의 안개가 걷히고 모든 영웅의 위치가 드러납니다.' +
        (closedCount > 0 ? (' 외곽 ' + closedCount + '개 도시국가가 폐쇄되고 중앙 내륙에 『황실 내각』이 성문을 열었습니다!') : ''),
      {}
    );
    updatePlayerFog(state);
    return true;
  }

  function respawnWildMonstersIfDue(state, rng) {
    var cfg = Types.WORLD_CONFIG.wildMonsterConfig;
    if (state.turn % cfg.respawnIntervalTurns !== 0) return;

    var lateCfg = Types.LATE_GAME_CONFIG || { centralRadius: 9 };
    var raidCx = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerX, 17) : 17;
    var raidCy = Types.CENTRAL_RAID_CONFIG ? Types.safeInt(Types.CENTRAL_RAID_CONFIG.centerY, 17) : 17;
    var centralRad = Types.safeInt(lateCfg.centralRadius, 9);

    var wildCount = 0;
    for (var i = 0; i < state.monsters.length; i++) {
      if (state.monsters[i].hp > 0 && state.monsters[i].category === 'WILD') {
        wildCount++;
      }
    }
    var needed = Math.min(cfg.respawnBatchCount, cfg.maxWildMonsters - wildCount);
    if (needed <= 0) return;

    var candidates = [];
    for (var y = 2; y < state.height - 2; y++) {
      for (var x = 2; x < state.width - 2; x++) {
        // In late-game phase, stop outer spawns and concentrate wild spawns inside central radius
        if (state.lateGamePhase && Math.max(Math.abs(x - raidCx), Math.abs(y - raidCy)) > centralRad) {
          continue;
        }
        var cell = state.grid[y][x];
        if (
          (cell.tileId === Types.TILE_TYPES.PLAINS ||
            cell.tileId === Types.TILE_TYPES.FOREST ||
            cell.tileId === Types.TILE_TYPES.WASTELAND ||
            cell.tileId === Types.TILE_TYPES.RUINS) &&
          !cell.cityId &&
          !cell.spiritRelicId &&
          !getEntityAt(state, x, y) &&
          !getWorldRelicAt(state, x, y)
        ) {
          var farEnough = true;
          for (var h = 0; h < state.heroes.length; h++) {
            if (state.heroes[h].alive && Types.manhattanDist(x, y, state.heroes[h].x, state.heroes[h].y) < 3) {
              farEnough = false;
              break;
            }
          }
          if (farEnough) candidates.push({ x: x, y: y });
        }
      }
    }

    shuffleInPlace(candidates, rng);
    var count = Math.min(needed, candidates.length);
    var orcChance = state.lateGamePhase ? 0.9 : (state.turn >= cfg.midGameScalingTurn ? 0.65 : 0.28);

    for (var k = 0; k < count; k++) {
      var pt = candidates[k];
      var tplKey = rng() < orcChance ? 'wild_orc' : 'goblin_scout';
      state.monsters.push(createMonsterInstance(state, tplKey, pt.x, pt.y));
    }
  }

  function buildWinnerSummary(hero, victoryType, state) {
    var vMeta = Types.VICTORY_CONFIG[victoryType] || Types.VICTORY_CONFIG.SCORE;
    return {
      heroId: hero.id,
      id: hero.id,
      name: hero.name,
      fullName: hero.fullName,
      className: hero.className,
      spriteFrame: hero.spriteFrame,
      isPlayer: Boolean(hero.isPlayer),
      victoryType: victoryType,
      victoryName: vMeta.name,
      turn: state.turn,
      level: hero.level,
      atk: hero.atk,
      maxArmor: hero.maxArmor,
      maxHp: hero.maxHp,
      hp: hero.hp,
      spiritRelics: hero.spiritRelics.map(function (r) { return r.name; }),
      equipmentsCount: hero.equipments.length,
      heroKills: hero.heroKills,
      bossKills: hero.bossKills,
      score: Types.computeHeroScore(hero, state)
    };
  }

  function buildChronicleObject(state, winnerSummary, deathBroadcastStartIdx) {
    var player = getPlayer(state);
    var ranked = state.heroes.map(function (h) {
      return {
        hero: h,
        isWinner: Boolean(winnerSummary && winnerSummary.heroId === h.id),
        score: Types.computeHeroScore(h, state)
      };
    });

    ranked.sort(function (a, b) {
      if (a.isWinner !== b.isWinner) return a.isWinner ? -1 : 1;
      if (a.hero.alive !== b.hero.alive) return a.hero.alive ? -1 : 1;
      if (b.score !== a.score) return b.score - a.score;
      return Types.safeInt(b.hero.deathTurn, 180) - Types.safeInt(a.hero.deathTurn, 180);
    });

    var playerRank = 8;
    var heroFates = [];
    for (var i = 0; i < ranked.length; i++) {
      var entry = ranked[i];
      var h = entry.hero;
      var rankNum = i + 1;
      if (h.isPlayer) playerRank = rankNum;

      var statusLabel = '생존';
      var fateText = '';
      if (entry.isWinner) {
        statusLabel = '최종 패왕 (' + winnerSummary.victoryName + ')';
        fateText = winnerSummary.turn + '턴에 ' + winnerSummary.victoryName + '을(를) 달성하여 아르카디아 대륙을 제패함.';
      } else if (h.alive) {
        statusLabel = '최후 생존 (위업 ' + entry.score + '점)';
        fateText = 'Lv.' + h.level + '까지 성장하며 끝까지 살아남았으나 패권 경쟁에서 ' + rankNum + '위에 머묾.';
      } else {
        statusLabel = (h.deathTurn || state.turn) + '턴 전사';
        fateText = (h.deathTurn || state.turn) + '턴에 ' + (h.killerName || '강적') + '에게 패배하여 전사함 (Lv.' + h.level + ').';
      }

      heroFates.push({
        rank: rankNum,
        heroId: h.id,
        id: h.id,
        name: h.name,
        fullName: h.fullName,
        className: h.className,
        spriteFrame: h.spriteFrame,
        isPlayer: Boolean(h.isPlayer),
        alive: Boolean(h.alive),
        statusLabel: statusLabel,
        victoryType: entry.isWinner ? winnerSummary.victoryType : null,
        deathTurn: h.deathTurn,
        killerName: h.killerName,
        level: h.level,
        atk: h.atk,
        maxArmor: h.maxArmor,
        maxHp: h.maxHp,
        hp: h.hp,
        spiritRelicsCount: h.spiritRelics.length,
        heroKills: h.heroKills,
        bossKills: h.bossKills,
        score: entry.score,
        fateText: fateText
      });
    }

    var aftermath = [];
    var startIdx = Math.max(0, Types.safeInt(deathBroadcastStartIdx, 0));
    for (var b = startIdx; b < state.broadcasts.length; b++) {
      var bc = state.broadcasts[b];
      aftermath.push({
        turn: bc.turn,
        category: bc.category,
        text: bc.text
      });
    }

    // Guarantee >= 4 narrative aftermath chronicle events even if player died on the climax turn!
    if (aftermath.length < 4) {
      if (winnerSummary) {
        aftermath.push({
          turn: state.turn,
          category: Types.BROADCAST_CATEGORIES.VICTORY,
          text: '👑 ' + winnerSummary.fullName + '이(가) 『' + winnerSummary.victoryName + '』으로 아르카디아의 새 시대를 열었습니다.'
        });
      }
      aftermath.push({
        turn: state.turn,
        category: Types.BROADCAST_CATEGORIES.DIPLOMACY,
        text: '🏛️ 전란이 끝난 5대 도시국가가 대관식 서약에 서명하며 대륙 질서가 재편되었습니다.'
      });
      aftermath.push({
        turn: state.turn,
        category: Types.BROADCAST_CATEGORIES.SPIRIT_RELIC,
        text: '✨ 소멸한 영물 ' + state.vanishedRelics.length + '구와 현존 영물들이 왕가의 비고에 봉인되었습니다.'
      });
      aftermath.push({
        turn: state.turn,
        category: Types.BROADCAST_CATEGORIES.VICTORY,
        text: '📜 사관들이 전사한 영웅들과 최후 승자의 행적을 『아르카디아 사후 연대기』로 기록했습니다.'
      });
    }

    if (aftermath.length > 16) {
      aftermath = aftermath.slice(aftermath.length - 16);
    }

    var pScore = player ? Types.computeHeroScore(player, state) : 0;
    var playerEpitaph = {
      heroId: player ? player.id : state.playerId,
      name: player ? player.name : '',
      fullName: player ? player.fullName : '',
      className: player ? player.className : '',
      deathTurn: player && player.deathTurn ? player.deathTurn : state.turn,
      killerName: player && player.killerName ? player.killerName : (player && player.alive ? null : '운명의 시련'),
      levelReached: player ? player.level : 1,
      heroKills: player ? player.heroKills : 0,
      bossKills: player ? player.bossKills : 0,
      monstersSlain: player ? player.monstersSlain : 0,
      spiritRelicsCount: player ? player.spiritRelics.length : 0,
      suzerainCount: player ? player.suzerainCount : 0,
      score: pScore,
      finalRank: playerRank,
      summaryText: player && player.alive
        ? player.fullName + '은(는) T' + state.turn + '까지 대륙을 누비며 최종 ' + playerRank + '위(점수 ' + pScore + '점)를 기록했습니다.'
        : player.fullName + '은(는) T' + (player.deathTurn || state.turn) + '에 ' + (player.killerName || '강적') +
          '에게 쓰러졌으나, 그 외의 영웅들의 역사는 T' + state.turn + '까지 이어졌습니다. (최종 ' + playerRank + '위)'
    };

    return {
      playerEpitaph: playerEpitaph,
      winner: winnerSummary,
      aftermathEvents: aftermath,
      heroFates: heroFates
    };
  }

  function evaluateWorldVictory(state) {
    if (state.winner) return state.winner;

    // Sort living heroes so player wins simultaneous ties, otherwise highest score
    var living = [];
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i].alive) living.push(state.heroes[i]);
    }

    if (!state.continuedAfterVictory) {
      living.sort(function (a, b) {
        if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
        return Types.computeHeroScore(b, state) - Types.computeHeroScore(a, state);
      });

      for (var j = 0; j < living.length; j++) {
        var h = living[j];
        var vType = Types.checkHeroVictory(h, state);
        if (vType) {
          var winSum = buildWinnerSummary(h, vType, state);
          state.winner = winSum;
          pushBroadcast(
            state,
            Types.BROADCAST_CATEGORIES.VICTORY,
            '🏆 [대륙 제패] ' + h.fullName + '이(가) 『' + winSum.victoryName + '』을(를) 달성하여 아르카디아의 패왕에 등극했습니다!',
            { actorId: h.id, x: h.x, y: h.y }
          );
          return winSum;
        }
      }
    }

    if (state.turn >= state.maxTurns && living.length > 0) {
      var scoreRanked = living.slice().sort(function (a, b) {
        var diff = Types.computeHeroScore(b, state) - Types.computeHeroScore(a, state);
        if (diff !== 0) return diff;
        if (a.isPlayer !== b.isPlayer) return a.isPlayer ? -1 : 1;
        return b.level - a.level;
      });
      var topHero = scoreRanked[0];
      var scoreWin = buildWinnerSummary(topHero, Types.VICTORY_TYPES.SCORE, state);
      state.winner = scoreWin;
      pushBroadcast(
        state,
        Types.BROADCAST_CATEGORIES.VICTORY,
        '⏱️ [연대기 완결] ' + state.maxTurns + '턴 대장정 끝에 ' + topHero.fullName + '이(가) 최고 위업 점수(' + scoreWin.score + '점)로 우승했습니다!',
        { actorId: topHero.id, x: topHero.x, y: topHero.y }
      );
      return scoreWin;
    }

    // Fallback if literally all 8 heroes perished simultaneously
    if (living.length === 0) {
      var bestDead = state.heroes.slice().sort(function (a, b) {
        return Types.computeHeroScore(b, state) - Types.computeHeroScore(a, state);
      })[0];
      var fallbackWin = buildWinnerSummary(bestDead, Types.VICTORY_TYPES.SCORE, state);
      state.winner = fallbackWin;
      return fallbackWin;
    }

    return null;
  }

  function tickEndOfWorldTurnSystems(state, rng) {
    // 0a. Periodic AI rival scaling (+2 ATK, +5 MaxHP every 25 turns) so mid/late-game rivals stay genuinely threatening
    if (state.turn > 0 && state.turn % 25 === 0 && Array.isArray(state.heroes)) {
      for (var sIdx = 0; sIdx < state.heroes.length; sIdx++) {
        var sHero = state.heroes[sIdx];
        if (!sHero || !sHero.alive || sHero.isPlayer) continue;
        sHero.permAtkBonus = Math.round(((Number(sHero.permAtkBonus) || 0) + 2) * 10) / 10;
        sHero.permHpBonus = Types.safeInt(sHero.permHpBonus, 0) + 5;
        syncHeroStats(sHero, state, { grantMaxHpDelta: true });
      }
    }

    // 0. Late-game passive level catch-up so trailing survivors rapidly close the level gap
    if (state.lateGamePhase && Array.isArray(state.heroes)) {
      var leaderLv = 1;
      for (var lhi = 0; lhi < state.heroes.length; lhi++) {
        var lhCheck = state.heroes[lhi];
        if (lhCheck && lhCheck.alive && Types.safeInt(lhCheck.level, 1) > leaderLv) {
          leaderLv = Types.safeInt(lhCheck.level, 1);
        }
      }
      for (var thi = 0; thi < state.heroes.length; thi++) {
        var trailHero = state.heroes[thi];
        if (!trailHero || !trailHero.alive) continue;
        var trailGap = leaderLv - Types.safeInt(trailHero.level, 1);
        if (trailGap >= 1) {
          gainXp(state, trailHero, trailGap * 14);
        }
      }
    }

    // 1. Tick city ruin recovery, guard heal, and quest refresh if stale
    for (var c = 0; c < state.cityStates.length; c++) {
      var city = state.cityStates[c];
      if (city.isRuined) {
        city.ruinedTurnsLeft = Math.max(0, Types.safeInt(city.ruinedTurnsLeft, 0) - 1);
        if (city.ruinedTurnsLeft === 0) {
          city.isRuined = false;
          var rebuiltCell = mutateTile(state, city.x, city.y);
          rebuiltCell.tileId = city.originalTileId;
          rebuiltCell.trace = state.turn + '턴 · 『' + city.name + '』이(가) 잿더미에서 재건됨';
          city.guard = createMonsterInstance(state, 'guard_captain', city.x, city.y, {
            id: 'guard_' + city.id,
            name: city.name + ' 수비대장',
            cityId: city.id
          });
          city.quest = generateCityQuest(state, city, rng);
          pushBroadcast(
            state,
            Types.BROADCAST_CATEGORIES.DIPLOMACY,
            '🔨 폐허가 되었던 도시국가 『' + city.name + '』이(가) 재건을 마치고 성문을 다시 열었습니다!',
            { x: city.x, y: city.y }
          );
        }
      } else {
        if (city.guard && city.guard.hp > 0 && city.guard.hp < city.guard.maxHp) {
          var guardUnderSiege = city.guard.lastAttackedTurn === state.turn;
          if (!guardUnderSiege && state.turn % 2 === 0) {
            city.guard.hp = Types.clamp(city.guard.hp + 1, 1, city.guard.maxHp);
          }
        }
        if (city.guard) {
          city.guard.armor = city.guard.maxArmor;
        }
        if (city.quest && city.quest.type === 'HUNT_BOUNTY' && city.quest.targetHeroId) {
          var th = getHeroById(state, city.quest.targetHeroId);
          if (!th || !th.alive || th.notoriety < 50) {
            city.quest = generateCityQuest(state, city, rng);
          }
        }
      }
    }

    // 2. Tick Healing Springs cooldown
    for (var sy = 0; sy < state.height; sy++) {
      var row = state.grid[sy];
      for (var sx = 0; sx < state.width; sx++) {
        if (row[sx].springCooldown > 0) {
          var sp = mutateTile(state, sx, sy);
          sp.springCooldown = Math.max(0, sp.springCooldown - 1);
        }
      }
    }

    updateAllSuzerains(state, false);

    // 3. Advance Turn Counter (`1..maxTurns`)
    if (state.turn < state.maxTurns) {
      state.turn += 1;
    }
    maybeEnterLateGamePhase(state, rng);
    if (Types.safeInt(state.playerCoalitionOfferCooldown, 0) > 0) {
      state.playerCoalitionOfferCooldown = Math.max(0, state.playerCoalitionOfferCooldown - 1);
    }

    // 4. Tick Hero Cooldowns, Passives, Coronation & FULL ARMOR REFILL!
    for (var h = 0; h < state.heroes.length; h++) {
      var hero = state.heroes[h];
      if (!hero.alive) continue;

      hero.powerCooldown = Math.max(0, Types.safeInt(hero.powerCooldown, 0) - 1);
      var standingOnRuins = state.grid[hero.y] && state.grid[hero.y][hero.x] &&
        state.grid[hero.y][hero.x].tileId === Types.TILE_TYPES.RUINS;
      var dashCdTick = 1 + (standingOnRuins ? Types.safeInt(Types.WORLD_CONFIG.dashConfig && Types.WORLD_CONFIG.dashConfig.ruinsCooldownBonus, 1) : 0);
      hero.dashCooldown = Math.max(0, Types.safeInt(hero.dashCooldown, 0) - dashCdTick);
      hero.teleportCooldown = Math.max(0, Types.safeInt(hero.teleportCooldown, 0) - 1);
      hero.escapeGraceTurns = Math.max(0, Types.safeInt(hero.escapeGraceTurns, 0) - 1);
      if (Types.safeInt(hero.teleportPendingTurns, 0) > 0) {
        hero.teleportPendingTurns -= 1;
        if (hero.teleportPendingTurns === 0 && hero.alive) {
          completePendingTeleport(state, hero, rng);
        }
      }

      if (hero.tempBuff) {
        hero.tempBuff.turnsLeft -= 1;
        if (hero.tempBuff.turnsLeft <= 0) {
          hero.tempBuff = null;
        }
      }

      if (hero.shopDiscountBuff) {
        hero.shopDiscountBuff.turnsLeft -= 1;
        if (hero.shopDiscountBuff.turnsLeft <= 0) {
          hero.shopDiscountBuff = null;
        }
      }

      if (hero.truces) {
        var tKeys = Object.keys(hero.truces);
        for (var tk = 0; tk < tKeys.length; tk++) {
          hero.truces[tKeys[tk]] -= 1;
          if (hero.truces[tKeys[tk]] <= 0) delete hero.truces[tKeys[tk]];
        }
      }

      if (hero.encounterCooldowns) {
        var eKeys = Object.keys(hero.encounterCooldowns);
        for (var ek = 0; ek < eKeys.length; ek++) {
          hero.encounterCooldowns[eKeys[ek]] -= 1;
          if (hero.encounterCooldowns[eKeys[ek]] <= 0) delete hero.encounterCooldowns[eKeys[ek]];
        }
      }

      if (hero.notoriety > 0) {
        hero.notoriety = Math.max(0, hero.notoriety - 1);
      }

      var suz = getHeroSuzerainBonusSummary(state, hero.id);
      if (suz.hpRegenPerTurn > 0) {
        hero.hp = Types.clamp(hero.hp + suz.hpRegenPerTurn, 1, hero.maxHp);
      }
      if (suz.goldPer10Turns > 0 && state.turn % 10 === 0) {
        hero.gold += suz.goldPer10Turns;
      }
      if (suz.shieldEveryNTurns > 0 && state.turn % suz.shieldEveryNTurns === 0) {
        hero.shield = true;
      }

      // Spirit Relic periodic shield refresh
      for (var sr = 0; sr < hero.spiritRelics.length; sr++) {
        var rel = hero.spiritRelics[sr];
        if (Types.safeInt(rel.shieldRefreshTurns, 0) > 0 && state.turn % rel.shieldRefreshTurns === 0) {
          hero.shield = true;
        }
      }

      // Coalition pact & cooldown ticking
      if (hero.coalitionPact) {
        hero.coalitionPact.turnsLeft -= 1;
        var pactPartner = getHeroById(state, hero.coalitionPact.partnerId);
        var pactTargetAlive = hero.coalitionPact.targetType === 'RAID'
          ? Boolean(findCentralRaidBoss(state))
          : Boolean(getHeroById(state, hero.coalitionPact.targetId) && getHeroById(state, hero.coalitionPact.targetId).alive);
        if (hero.coalitionPact.turnsLeft <= 0 || !pactPartner || !pactPartner.alive || !pactTargetAlive) {
          var prevPartnerId = hero.coalitionPact.partnerId;
          hero.coalitionPact = null;
          if (prevPartnerId) {
            if (!hero.coalitionCooldowns) hero.coalitionCooldowns = {};
            hero.coalitionCooldowns[prevPartnerId] = Math.max(
              Types.safeInt(hero.coalitionCooldowns[prevPartnerId], 0),
              Types.COALITION_CONFIG.messageCooldownTurns || 25
            );
          }
          if (hero.isPlayer) {
            state.playerCoalitionOfferCooldown = Math.max(
              Types.safeInt(state.playerCoalitionOfferCooldown, 0),
              Types.COALITION_CONFIG.globalOfferCooldownTurns || 18
            );
          }
        }
      }
      if (hero.coalitionCooldowns) {
        var cKeys = Object.keys(hero.coalitionCooldowns);
        for (var ck = 0; ck < cKeys.length; ck++) {
          hero.coalitionCooldowns[cKeys[ck]] -= 1;
          if (hero.coalitionCooldowns[cKeys[ck]] <= 0) delete hero.coalitionCooldowns[cKeys[ck]];
        }
      }

      // Dragon Soul buff ticking, shield refresh, HP regen & free move reset
      if (Types.safeInt(hero.dragonSoulTurns, 0) > 0) {
        hero.dragonSoulTurns = Math.max(0, hero.dragonSoulTurns - 1);
        if (hero.dragonSoulTurns > 0) {
          var dsCfgTick = Types.CENTRAL_RAID_CONFIG.dragonSoulBuff || {};
          var dragonShieldEvery = Math.max(1, Types.safeInt(dsCfgTick.shieldRefreshEveryNTurns, 1));
          if (dsCfgTick.refreshShieldEachTurn !== false || state.turn % dragonShieldEvery === 0) {
            hero.shield = true;
          }
          var dsRegen = Types.safeInt(dsCfgTick.hpRegenPerTurn, 3);
          if (dsRegen > 0) {
            hero.hp = Types.clamp(hero.hp + dsRegen, 1, hero.maxHp);
          }
        }
      }
      hero.freeMoveUsedThisTurn = false;
      hero.coronationTurns = 0;

      // FEAT Spirit Ascension Victory deprecated: always keep ascensionTurns at 0
      hero.ascensionTurns = 0;

      syncHeroStats(hero, state);
      recoverArmorAfterCombat(hero, state.turn);
    }

    // Armor recovers gradually only after several combat-free turns.
    for (var m = 0; m < state.monsters.length; m++) {
      var mon = state.monsters[m];
      if (mon.hp > 0) {
        recoverArmorAfterCombat(mon, state.turn);
      }
    }

    // 6. Scheduled Spirit Relic Descents (T20, T45, T70), Wild Monster Respawn, Central Raid & Hidden Boss
    spawnScheduledSpiritRelics(state, rng);
    respawnWildMonstersIfDue(state, rng);
    tickCentralRaidSystem(state, rng);
    tickHiddenChallengeSystem(state, rng);
  }

  function findHiddenVampireBoss(state) {
    if (!state || !Array.isArray(state.monsters)) return null;
    for (var i = 0; i < state.monsters.length; i++) {
      if (state.monsters[i].category === 'HIDDEN_BOSS' && state.monsters[i].hp > 0) {
        return state.monsters[i];
      }
    }
    return null;
  }

  function spawnHiddenVampireBoss(state, rng) {
    if (!state || findHiddenVampireBoss(state)) return null;
    var cfg = Types.HIDDEN_BOSS_CONFIG || {};
    var player = getPlayer(state);
    var px = player ? player.x : 18;
    var py = player ? player.y : 18;
    var raidCfg = Types.CENTRAL_RAID_CONFIG || {};
    var centerX = Types.clamp(Types.safeInt(raidCfg.centerX, Math.floor(state.width / 2) - 1), 0, state.width - 1);
    var centerY = Types.clamp(Types.safeInt(raidCfg.centerY, Math.floor(state.height / 2) - 1), 0, state.height - 1);
    var centerRadius = Math.max(1, Types.safeInt(cfg.spawnNearCenterRadius, 6));
    var minPlayerDistance = Math.max(1, Types.safeInt(cfg.spawnMinDistanceFromPlayer, 4));
    var bestPt = null;
    var candidates = [];
    var fallback = [];
    var outerFallback = [];

    for (var y = 2; y < state.height - 2; y++) {
      for (var x = 2; x < state.width - 2; x++) {
        var cell = state.grid[y][x];
        if (!Types.isTilePassable(cell.tileId)) continue;
        if (cell.cityId || getMonsterAt(state, x, y) || getLivingHeroAt(state, x, y, null)) continue;
        if (x >= 17 && x <= 18 && y >= 17 && y <= 18) continue;
        var centerDist = Types.chebyshevDist(x, y, centerX, centerY);
        var distP = Types.manhattanDist(x, y, px, py);
        if (centerDist <= centerRadius && distP >= minPlayerDistance) {
          if (cell.tileId === Types.TILE_TYPES.RUINS || cell.tileId === Types.TILE_TYPES.WASTELAND) {
            candidates.push({ x: x, y: y });
          } else {
            fallback.push({ x: x, y: y });
          }
        } else if (centerDist <= centerRadius + 2 && distP >= Math.max(1, minPlayerDistance - 2)) {
          outerFallback.push({ x: x, y: y, centerDist: centerDist });
        }
      }
    }
    if (candidates.length > 0) {
      bestPt = candidates[Math.floor(rng() * candidates.length)];
    } else if (fallback.length > 0) {
      bestPt = fallback[Math.floor(rng() * fallback.length)];
    } else if (outerFallback.length > 0) {
      outerFallback.sort(function (a, b) { return a.centerDist - b.centerDist; });
      var outerBestDist = outerFallback[0].centerDist;
      var outerTies = outerFallback.filter(function (pt) { return pt.centerDist === outerBestDist; });
      bestPt = outerTies[Math.floor(rng() * outerTies.length)];
    } else {
      var globalFallback = [];
      for (var fy = 1; fy < state.height - 1; fy++) {
        for (var fx = 1; fx < state.width - 1; fx++) {
          var fCell = state.grid[fy][fx];
          if (Types.isTilePassable(fCell.tileId) && !fCell.cityId && !(fx >= 17 && fx <= 18 && fy >= 17 && fy <= 18) &&
              !getMonsterAt(state, fx, fy) && !getLivingHeroAt(state, fx, fy, null)) {
            globalFallback.push({ x: fx, y: fy, centerDist: Types.chebyshevDist(fx, fy, centerX, centerY) });
          }
        }
      }
      if (globalFallback.length > 0) {
        globalFallback.sort(function (a, b) { return a.centerDist - b.centerDist; });
        bestPt = globalFallback[0];
      }
    }
    if (!bestPt) return null;

    var altarCell = mutateTile(state, bestPt.x, bestPt.y);
    altarCell.tileId = Types.TILE_TYPES.BOSS_DUNGEON;
    altarCell.trace = '🩸 혈월의 진조 『노스페라투』가 강림한 심연의 혈성';

    var vamp = createMonsterInstance(state, cfg.bossId || 'hidden_crimson_vampire', bestPt.x, bestPt.y, {
      id: 'hidden_crimson_vampire_boss',
      shield: true
    });
    state.monsters.push(vamp);
    state.hiddenChallenge = {
      status: 'ACTIVE',
      bossId: vamp.id,
      x: vamp.x,
      y: vamp.y,
      turnSpawned: state.turn,
      slainTurn: null,
      slayerId: null,
      slayerName: null,
      lastEvent: null
    };

    pushBroadcast(
      state,
      Types.BROADCAST_CATEGORIES.HIDDEN_BOSS,
      '🦇🩸 [히든 챌린지 강림!] 붉은 달 아래 초월적 히든 보스 『진조 흡혈마제 노스페라투』(⚔️' +
        vamp.atk + ' 🛡️' + vamp.maxArmor + ' ❤️' + vamp.maxHp +
        ' · 선제/관통/흡혈/보호막)가 (' + vamp.x + ',' + vamp.y + ')에 모습을 드러냈습니다! 압도적 스펙 없이는 절대 접근하지 마십시오!',
      { x: vamp.x, y: vamp.y }
    );
    return vamp;
  }

  function maybeSpawnHiddenVampireBoss(state, rng) {
    if (!state) return;
    if (!state.hiddenChallenge) {
      state.hiddenChallenge = {
        status: 'DORMANT',
        bossId: null,
        x: null,
        y: null,
        turnSpawned: null,
        slainTurn: null,
        slayerId: null,
        slayerName: null,
        lastEvent: null
      };
    }
    if (state.hiddenChallenge.status !== 'DORMANT') return;
    var raidSlain = Boolean(state.centralRaid && state.centralRaid.status === 'SLAIN');
    if (!raidSlain) return;

    var aliveCount = 0;
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i].alive) aliveCount++;
    }
    if (state.continuedAfterVictory === true || (state.turn >= 165 && aliveCount <= 2)) {
      spawnHiddenVampireBoss(state, rng);
    }
  }

  function tickHiddenChallengeSystem(state, rng) {
    maybeSpawnHiddenVampireBoss(state, rng);
    var vamp = findHiddenVampireBoss(state);
    if (!vamp) return;

    if (state.hiddenChallenge) {
      state.hiddenChallenge.x = vamp.x;
      state.hiddenChallenge.y = vamp.y;
    }
    var cfg = Types.HIDDEN_BOSS_CONFIG || {};
    if (state.turn - Types.safeInt(vamp.lastCombatTurn, -9999) > 1) {
      var regen = Types.safeInt(cfg.hpRegenIdlePerTurn, 8);
      vamp.hp = Types.clamp(vamp.hp + regen, 1, vamp.maxHp);
    }
    var shieldEvery = Math.max(1, Types.safeInt(cfg.shieldRefreshEveryNTurns, 3));
    if (state.turn % shieldEvery === 0) {
      vamp.shield = true;
    }
  }

  function simulatePostMortemToCompletion(state, rng, deathBroadcastStartIdx) {
    var player = getPlayer(state);
    if (player && player.alive) {
      player.alive = false;
      player.hp = 0;
      player.armor = 0;
      player.shield = false;
      player.deathTurn = state.turn;
      player.killerName = player.killerName || '운명의 심판';
      updateAllSuzerains(state, true);
    }

    state.activeEncounter = null;
    state.activeCoalitionOffer = null;

    var startIdx = deathBroadcastStartIdx !== undefined
      ? deathBroadcastStartIdx
      : state.broadcasts.length;

    var safetyCounter = 0;
    while (!state.winner && state.turn < state.maxTurns && safetyCounter < state.maxTurns + 40) {
      safetyCounter++;

      for (var i = 0; i < state.heroes.length; i++) {
        var ai = state.heroes[i];
        if (ai.alive && !ai.isPlayer) {
          runAiTurnWithDragonSoul(state, ai, rng);
          if (evaluateWorldVictory(state)) break;
        }
      }
      if (state.winner) break;

      tickEndOfWorldTurnSystems(state, rng);
      if (evaluateWorldVictory(state)) break;
    }

    if (!state.winner) {
      state.turn = state.maxTurns;
      evaluateWorldVictory(state);
    }

    state.postMortemChronicle = buildChronicleObject(state, state.winner, startIdx);
    state.status = 'POST_MORTEM_COMPLETE';
    return state;
  }

  function advanceWorldTurn(state, rng) {
    var player = getPlayer(state);
    var preBroadcastIdx = state.broadcasts.length;

    // 1. Check immediate player victory or player death right after player's action
    if (!player || !player.alive) {
      simulatePostMortemToCompletion(state, rng, preBroadcastIdx);
      updatePlayerFog(state);
      return;
    }

    if (evaluateWorldVictory(state)) {
      state.status = 'VICTORY';
      state.postMortemChronicle = buildChronicleObject(state, state.winner, 0);
      updatePlayerFog(state);
      return;
    }

    // 2. Check if player stepped adjacent to a Rival (Direct 5-Choice Encounter).
    // An encounter suspends the world turn: do not let AI actions invalidate the
    // rival or combat preview while the player is choosing a response.
    if (maybeTriggerPlayerEncounter(state)) {
      updatePlayerFog(state);
      return;
    }

    // 2b. Execute queued remote human P2P actions (if any) before AI rivals act
    if (Array.isArray(state._pendingRemoteActions) && state._pendingRemoteActions.length > 0) {
      var rActs = state._pendingRemoteActions;
      state._pendingRemoteActions = null;
      for (var ra = 0; ra < rActs.length; ra++) {
        var rItem = rActs[ra];
        if (!rItem || !rItem.heroId || !rItem.action) continue;
        var rHero = getHeroById(state, rItem.heroId);
        if (!rHero || !rHero.alive) continue;
        var rAct = rItem.action;
        var rPay = rAct.payload || rAct;
        if (rAct.type === Types.ACTIONS.MOVE_OR_BUMP) {
          var rdx = Types.safeInt(rPay.dx, 0);
          var rdy = Types.safeInt(rPay.dy, 0);
          if (rdx !== 0 || rdy !== 0) executeHeroMoveOrBump(state, rHero, rdx, rdy, rng);
        } else if (rAct.type === Types.ACTIONS.REST) {
          var rMeta = Types.TILE_METADATA[state.grid[rHero.y][rHero.x].tileId];
          rHero.hp = Types.clamp(rHero.hp + Math.max(1, rMeta ? Types.safeInt(rMeta.restHeal, 1) : 1), 1, rHero.maxHp);
        } else if (rAct.type === Types.ACTIONS.USE_POTION && rHero.potions > 0 && rHero.hp < rHero.maxHp) {
          rHero.potions -= 1;
          rHero.hp = Types.clamp(rHero.hp + Types.PROGRESSION.potions.healAmount, 1, rHero.maxHp);
        } else if (rAct.type === Types.ACTIONS.USE_HERO_POWER) {
          executeHeroPower(state, rHero, rPay, rng);
        } else if (rAct.type === Types.ACTIONS.DASH_PURSUIT) {
          executeDashPursuit(state, rHero, rPay, rng);
        } else if (rAct.type === Types.ACTIONS.USE_TELEPORT_SCROLL) {
          executeUseTeleportScroll(state, rHero, rng);
        }
      }
    }

    // 3. Autonomous Turn for All AI Rivals (skip remote human P2P heroes!)
    for (var i = 0; i < state.heroes.length; i++) {
      var ai = state.heroes[i];
      if (!ai.alive || ai.isPlayer) continue;
      if (Array.isArray(state.remoteHumanHeroIds) && state.remoteHumanHeroIds.indexOf(ai.id) !== -1) continue;
      runAiTurnWithDragonSoul(state, ai, rng);

      if (!player.alive) {
        simulatePostMortemToCompletion(state, rng, state.broadcasts.length);
        updatePlayerFog(state);
        return;
      }
      if (evaluateWorldVictory(state)) {
        state.status = 'VICTORY';
        state.postMortemChronicle = buildChronicleObject(state, state.winner, 0);
        updatePlayerFog(state);
        return;
      }
    }

    // 4. End-of-Turn Refills, Descents, Respawns & Central Raid
    tickEndOfWorldTurnSystems(state, rng);

    // Check if player died from Central Raid Breath/Charge!
    if (!player.alive) {
      simulatePostMortemToCompletion(state, rng, state.broadcasts.length);
      updatePlayerFog(state);
      return;
    }

    // 5. Check Turn-Limit / Victory
    if (evaluateWorldVictory(state)) {
      state.status = 'VICTORY';
      state.postMortemChronicle = buildChronicleObject(state, state.winner, 0);
      updatePlayerFog(state);
      return;
    }

    // 6. Refresh Player Fog, Check Encounter & Propose Coalition Offer
    maybeEnterLateGamePhase(state, rng);
    updatePlayerFog(state);
    maybeTriggerPlayerEncounter(state);
    maybeProposeCoalitionToPlayer(state);
  }

  // ============================================================================
  // 14. INVARIANT SANITIZER (ZERO NaN / ZERO OOB / ZERO NEGATIVE GOLD)
  // ============================================================================

  function sanitizeState(state) {
    if (!state) return state;
    state.turn = Types.clamp(state.turn, 1, Types.safeInt(state.maxTurns, 360));

    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      h.x = Types.clamp(h.x, 0, state.width - 1);
      h.y = Types.clamp(h.y, 0, state.height - 1);
      h.level = Types.clamp(h.level, Types.PROGRESSION.minLevel, Types.PROGRESSION.maxLevel);
      h.xp = Math.max(0, Types.safeInt(h.xp, 0));
      h.maxHp = Math.max(1, Types.safeInt(h.maxHp, 20));
      h.maxArmor = Types.clamp(h.maxArmor, 0, Types.COMBAT_RULES.maxArmorCap);
      h.atk = Math.max(1, Types.safeInt(h.atk, 1));
      h.gold = Math.max(0, Types.safeInt(h.gold, 0));
      h.potions = Types.clamp(h.potions, 0, Types.PROGRESSION.potions.maxPotions);
      h.notoriety = Math.max(0, Types.safeInt(h.notoriety, 0));
      h.powerCooldown = Math.max(0, Types.safeInt(h.powerCooldown, 0));
      h.dashCooldown = Math.max(0, Types.safeInt(h.dashCooldown, 0));
      h.teleportScrolls = h.teleportScrolls !== undefined ? Math.max(0, Types.safeInt(h.teleportScrolls, 0)) : 1;
      h.teleportCooldown = Math.max(0, Types.safeInt(h.teleportCooldown, 0));
      h.escapeGraceTurns = Math.max(0, Types.safeInt(h.escapeGraceTurns, 0));
      h.teleportPendingTurns = Math.max(0, Types.safeInt(h.teleportPendingTurns, 0));
      h.coronationTurns = Math.max(0, Types.safeInt(h.coronationTurns, 0));
      h.ascensionTurns = Math.max(0, Types.safeInt(h.ascensionTurns, 0));
      h.dragonSoulTurns = Math.max(0, Types.safeInt(h.dragonSoulTurns, 0));
      h.hiddenBossKills = Math.max(0, Types.safeInt(h.hiddenBossKills, 0));
      h.exploredRatio = (typeof h.exploredRatio === 'number' && Number.isFinite(h.exploredRatio))
        ? Math.max(0, Math.min(1, h.exploredRatio))
        : 0;

      if (!h.alive || h.hp <= 0) {
        h.alive = false;
        h.hp = 0;
        h.armor = 0;
        h.shield = false;
      } else {
        h.hp = Types.clamp(h.hp, 1, h.maxHp);
        h.armor = Types.clamp(h.armor, 0, h.maxArmor);
      }
    }

    for (var m = state.monsters.length - 1; m >= 0; m--) {
      var mon = state.monsters[m];
      if (!mon || mon.hp <= 0) {
        state.monsters.splice(m, 1);
        continue;
      }
      mon.x = Types.clamp(mon.x, 0, state.width - 1);
      mon.y = Types.clamp(mon.y, 0, state.height - 1);
      mon.maxHp = Math.max(1, Types.safeInt(mon.maxHp, 10));
      mon.hp = Types.clamp(mon.hp, 1, mon.maxHp);
      mon.maxArmor = Types.clamp(mon.maxArmor, 0, Types.COMBAT_RULES.maxArmorCap);
      mon.armor = Types.clamp(mon.armor, 0, mon.maxArmor);
      mon.atk = Math.max(1, Types.safeInt(mon.atk, 1));
    }

    for (var c = 0; c < state.cityStates.length; c++) {
      var city = state.cityStates[c];
      city.x = Types.clamp(city.x, 0, state.width - 1);
      city.y = Types.clamp(city.y, 0, state.height - 1);
      city.ruinedTurnsLeft = Math.max(0, Types.safeInt(city.ruinedTurnsLeft, 0));
      var fKeys = Object.keys(city.favorByHero || {});
      for (var fk = 0; fk < fKeys.length; fk++) {
        city.favorByHero[fKeys[fk]] = Types.clamp(
          city.favorByHero[fKeys[fk]],
          Types.CITY_STATE_CONFIG.minFavor,
          Types.CITY_STATE_CONFIG.maxFavor
        );
      }
    }

    return state;
  }

  // ============================================================================
  // 15. PURE REDUCER ENTRYPOINT (`dispatch(state, action, rng)`)
  // ============================================================================

  function extractMoveDelta(state, player, action) {
    var payload = (action && action.payload) || action || {};
    if (payload.direction && Types.DIRECTIONS[payload.direction]) {
      return {
        dx: Types.DIRECTIONS[payload.direction].dx,
        dy: Types.DIRECTIONS[payload.direction].dy
      };
    }
    if (payload.dx !== undefined || payload.dy !== undefined) {
      return {
        dx: Types.clamp(payload.dx, -1, 1),
        dy: Types.clamp(payload.dy, -1, 1)
      };
    }
    var tx = payload.targetX !== undefined ? payload.targetX : payload.x;
    var ty = payload.targetY !== undefined ? payload.targetY : payload.y;
    if (tx !== undefined && ty !== undefined && Types.inBounds(tx, ty, state.width, state.height)) {
      if (Math.abs(tx - player.x) + Math.abs(ty - player.y) === 1) {
        return { dx: tx - player.x, dy: ty - player.y };
      }
      var step = findFirstStepTowardPredicate(
        state,
        player,
        function (gx, gy) { return gx === tx && gy === ty; },
        null,
        72
      );
      if (step) {
        return { dx: step.dx, dy: step.dy };
      }
    }
    return null;
  }

  function dispatch(prevState, action, externalRng) {
    if (!action || typeof action.type !== 'string') {
      return prevState;
    }

    var payload = action.payload || action;

    if (action.type === Types.ACTIONS.INIT_GAME || !prevState) {
      return createInitialState(payload, externalRng);
    }

    var state = cloneState(prevState);
    var rng = createTurnRng(state, externalRng);
    var player = getPlayer(state);

    // Handle Post-Mortem Simulation explicitly anytime
    if (action.type === Types.ACTIONS.SIMULATE_POST_MORTEM) {
      if (!state.postMortemChronicle) {
        simulatePostMortemToCompletion(state, rng, state.broadcasts.length);
        updatePlayerFog(state);
      } else {
        state.status = 'POST_MORTEM_COMPLETE';
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    // Civilization-style "One More Turn..." continuation after victory
    if (action.type === Types.ACTIONS.CONTINUE_AFTER_VICTORY) {
      if (player && player.alive && (state.status === 'VICTORY' || state.continuedAfterVictory)) {
        var extraTurns = (Types.VICTORY_CONFIG.DOMINATION && Types.VICTORY_CONFIG.DOMINATION.continueExtraTurns) || 240;
        state.status = 'PLAYING';
        state.continuedAfterVictory = true;
        state.winner = null;
        state.maxTurns = Math.max(Types.safeInt(state.maxTurns, 360), state.turn + extraTurns);
        if (state.centralRaid && (state.centralRaid.status === 'DORMANT' || state.centralRaid.status === 'WARNING')) {
          spawnCentralRaidBoss(state, rng);
        }
        maybeSpawnHiddenVampireBoss(state, rng);
        pushBroadcast(
          state,
          Types.BROADCAST_CATEGORIES.VICTORY,
          '👑 [문명식 연장전 개시] 패왕 ' + player.fullName + '이(가) 왕좌에 안주하지 않고 대륙에 남아 초월적 시련에 도전합니다!',
          { actorId: player.id, x: player.x, y: player.y }
        );
        updatePlayerFog(state);
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    // Ignore gameplay actions once game has concluded
    if (state.status !== 'PLAYING' || !player || !player.alive) {
      if (player && !player.alive && !state.postMortemChronicle) {
        simulatePostMortemToCompletion(state, rng, state.broadcasts.length);
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    // Clear transient per-action markers
    state.lastCombatResult = null;
    state.lastCoalitionResult = null;
    if (action.type !== Types.ACTIONS.AUTO_EXPLORE_STEP) {
      state.autoExploreStopReason = null;
    }

    // Instant non-turn-consuming Coalition Diplomatic Actions
    if (action.type === Types.ACTIONS.SEND_COALITION_OFFER) {
      handleSendCoalitionOffer(state, player, payload, rng);
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.RESPOND_COALITION_OFFER) {
      handleRespondCoalitionOffer(state, player, Boolean(payload.accept));
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    // Auto-dismiss open coalition offer if player/bot takes another gameplay action
    if (state.activeCoalitionOffer) {
      handleRespondCoalitionOffer(state, player, false);
    }

    // While an AI Direct Encounter modal is active, only RESOLVE_ENCOUNTER is processed
    if (state.activeEncounter && action.type !== Types.ACTIONS.RESOLVE_ENCOUNTER) {
      if (action.type === Types.ACTIONS.AUTO_EXPLORE_STEP) {
        state.autoExploreStopReason = Types.AUTO_EXPLORE_STOP_REASONS.ENCOUNTER_TRIGGERED;
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.RESOLVE_ENCOUNTER) {
      var choice = payload.choice || payload.choiceId || Types.ENCOUNTER_CHOICES.PASS_BY;
      if (resolvePlayerEncounter(state, choice, rng)) {
        if (!player.alive) {
          simulatePostMortemToCompletion(state, rng, state.broadcasts.length);
          updatePlayerFog(state);
        } else if (evaluateWorldVictory(state)) {
          state.status = 'VICTORY';
          state.postMortemChronicle = buildChronicleObject(state, state.winner, 0);
          updatePlayerFog(state);
        } else {
          updatePlayerFog(state);
        }
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.MOVE_OR_BUMP) {
      var delta = extractMoveDelta(state, player, action);
      if (delta) {
        var isFreeSwiftCandidate = Types.safeInt(player.dragonSoulTurns, 0) > 0 && !player.freeMoveUsedThisTurn;
        if (executeHeroMoveOrBump(state, player, delta.dx, delta.dy, rng)) {
          if (isFreeSwiftCandidate && !state.lastCombatResult && !state.activeEncounter && player.alive) {
            player.freeMoveUsedThisTurn = true;
            updatePlayerFog(state);
            maybeTriggerPlayerEncounter(state);
          } else {
            advanceWorldTurn(state, rng);
          }
        }
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.DASH_PURSUIT) {
      if (executeDashPursuit(state, player, action, rng)) {
        advanceWorldTurn(state, rng);
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.AUTO_EXPLORE_STEP) {
      executeAutoExploreStep(state, rng);
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.USE_HERO_POWER) {
      if (executeHeroPower(state, player, action, rng)) {
        advanceWorldTurn(state, rng);
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.USE_POTION) {
      if (player.potions > 0) {
        player.potions = Math.max(0, player.potions - 1);
        player.hp = Types.clamp(player.hp + Types.PROGRESSION.potions.healAmount + 2, 1, player.maxHp);
        advanceWorldTurn(state, rng);
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action && Array.isArray(action.remoteActions) && action.remoteActions.length > 0) {
      state._pendingRemoteActions = action.remoteActions;
    }

    if (action.type === Types.ACTIONS.USE_TELEPORT_SCROLL) {
      if (executeUseTeleportScroll(state, player, rng)) {
        advanceWorldTurn(state, rng);
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.SUMMON_RAID_EARLY) {
      if (state.centralRaid && (state.centralRaid.status === 'DORMANT' || state.centralRaid.status === 'WARNING')) {
        spawnCentralRaidBoss(state, rng);
        updatePlayerFog(state);
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.REST) {
      var cellMeta = Types.TILE_METADATA[state.grid[player.y][player.x].tileId];
      var restHeal = Math.max(1, (cellMeta ? Types.safeInt(cellMeta.restHeal, 2) : 2) + 1);
      player.hp = Types.clamp(player.hp + restHeal, 1, player.maxHp);
      applyTileEntryEffects(state, player, rng);
      advanceWorldTurn(state, rng);
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    if (action.type === Types.ACTIONS.INTERACT_CITY) {
      var city = payload.cityId
        ? (function () {
            for (var i = 0; i < state.cityStates.length; i++) {
              if (state.cityStates[i].id === payload.cityId) return state.cityStates[i];
            }
            return null;
          })()
        : getAdjacentCity(state, player);
      var subAction = payload.subAction || payload.actionType || payload.choice;
      if (city && subAction && executeCityInteraction(state, player, city, subAction, payload.gearId, rng)) {
        advanceWorldTurn(state, rng);
      }
      sanitizeState(state);
      return finalizeClonedState(state);
    }

    sanitizeState(state);
    return finalizeClonedState(state);
  }

  return Object.freeze({
    createInitialState: createInitialState,
    dispatch: dispatch,
    findCoalitionThreatTarget: findCoalitionThreatTarget,
    isHeroInDirectPlayerLineOfSight: isHeroInDirectPlayerLineOfSight,
    getPlayer: getPlayer,
    getHeroById: getHeroById,
    getTileAt: getTileAt,
    getCityAt: getCityAt,
    getWorldRelicAt: getWorldRelicAt,
    getEntityAt: getEntityAt,
    getAdjacentCity: getAdjacentCity,
    getCombatPreview: getCombatPreview,
    canUseHeroPower: canUseHeroPower,
    canUseDashPursuit: canUseDashPursuit,
    findDashTargets: findDashTargets,
    canCompleteCityQuest: canCompleteCityQuest,
    getLeaderboard: getLeaderboard,
    findCoalitionThreatTarget: findCoalitionThreatTarget,
    getCoalitionAssistHero: getCoalitionAssistHero,
    previewAutoExploreGoal: previewAutoExploreGoal,
    unsealCentralSanctuary: unsealCentralSanctuary
  });
});
