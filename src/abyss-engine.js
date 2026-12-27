/**
 * Other Heroes (그 외의 영웅들) — Phase 3 (v3.0) Real 2D Tilemap Abyssal Dungeon Engine (`src/abyss-engine.js`)
 * Pure deterministic 2D grid dungeon (18x18 per floor, B1F~B5F):
 *  - Procedural dungeon rooms & corridors with 3-stage Fog of War
 *  - 3-hero squad formation (leader + 2 AI companions following on adjacent tiles)
 *  - Enemy squads & chasers that actively follow player footprints every turn
 *  - B3F 3v3 Rival Faction Clash on the map (loser retreats & loses gold/gear)
 *  - B5F Abyss Dragon Allied Raid on the map (Head vs Tail + Reconciliation Ending)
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
      maxPotions: 3,
      notoriety: 0,
      xpToNext: 50,
      combatRole: 'GUARDIAN',
      heroPower: null,
      heroPowerCooldown: 0,
      equipments: [],
      spiritRelics: []
    };
  }

  function generateFloorGrid(floor, rng) {
    var grid = [];
    for (var y = 0; y < MAP_H; y++) {
      var row = [];
      for (var x = 0; x < MAP_W; x++) {
        row.push({ tileId: TILE.WALL, fog: 0, footprintTurn: 0 });
      }
      grid.push(row);
    }

    function carveRect(x0, y0, w, h, tid) {
      for (var yy = y0; yy < y0 + h; yy++) {
        for (var xx = x0; xx < x0 + w; xx++) {
          if (xx > 0 && xx < MAP_W - 1 && yy > 0 && yy < MAP_H - 1) {
            grid[yy][xx].tileId = tid !== undefined ? tid : TILE.FLOOR;
          }
        }
      }
    }

    if (floor === 5) {
      // B5F Grand Boss Arena (Abyss Dragon Lair)
      carveRect(2, 2, 14, 14, TILE.FLOOR);
      grid[3][3].tileId = TILE.SPRING;
      grid[14][14].tileId = TILE.SPRING;
      return { grid: grid, spawn: { x: 4, y: 9 }, stairs: null, bossPos: { x: 9, y: 9 }, allySpawn: { x: 14, y: 9 } };
    }

    // 4 interconnected rooms + central plaza (for 3v3 clashes!)
    carveRect(2, 2, 5, 5, TILE.FLOOR);       // Top-Left Spawn Room
    carveRect(11, 2, 5, 5, TILE.FLOOR);      // Top-Right Room
    carveRect(6, 6, 6, 6, TILE.FLOOR);       // Central 6x6 Squad Clash Plaza
    carveRect(2, 11, 5, 5, TILE.FLOOR);      // Bottom-Left Room
    carveRect(11, 11, 5, 5, TILE.FLOOR);     // Bottom-Right Stairs Room

    // Corridors connecting rooms
    carveRect(6, 4, 6, 2, TILE.FLOOR);
    carveRect(4, 6, 2, 6, TILE.FLOOR);
    carveRect(12, 6, 2, 6, TILE.FLOOR);
    carveRect(6, 12, 6, 2, TILE.FLOOR);

    // Floor hazards/features
    if (floor === 2) {
      grid[8][8].tileId = TILE.WATER;
      grid[9][9].tileId = TILE.WATER;
    } else if (floor === 3) {
      grid[7][7].tileId = TILE.LAVA;
      grid[10][10].tileId = TILE.LAVA;
    }

    grid[3][13].tileId = TILE.TREASURE;
    grid[13][3].tileId = TILE.SPRING;
    grid[14][14].tileId = TILE.STAIRS;

    return {
      grid: grid,
      spawn: { x: 3, y: 3 },
      stairs: { x: 14, y: 14 },
      plaza: { x: 9, y: 9 }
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

    if (state.floor === 5) {
      // B5F Abyss Dragon (Boss) + Allied Rival Party on opposite side!
      var pPow = state.playerParty.reduce(function (s, u) { return s + u.atk * 3 + u.maxHp; }, 0) + (state.b3ClashOutcome === 'PLAYER_WIN' ? 30 : 0);
      var rPow = state.rivalParty.reduce(function (s, u) { return s + u.atk * 3 + u.maxHp; }, 0) + (state.b3ClashOutcome === 'RIVAL_WIN' ? 30 : 0);
      state.dragonRolePlayer = pPow >= rPow ? 'HEAD' : 'TAIL';
      state.dragonRoleRival = pPow >= rPow ? 'TAIL' : 'HEAD';

      state.monsters.push({
        id: 'abyss_dragon_boss',
        name: '어비스 드래곤',
        category: 'WORLD_BOSS',
        spriteFrame: 12, // Dragon frame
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
      // Place allied rival party on the opposite side of the dragon!
      for (var ri = 0; ri < state.rivalParty.length; ri++) {
        state.rivalParty[ri].alive = true;
        state.rivalParty[ri].hp = state.rivalParty[ri].maxHp;
        state.rivalParty[ri].x = clamp(layout.allySpawn.x, 1, MAP_W - 2);
        state.rivalParty[ri].y = clamp(layout.allySpawn.y - 1 + ri, 1, MAP_H - 2);
      }
      return;
    }

    // Floor Gatekeeper Mini-Boss (B1F, B2F, B4F) — must be slain to unseal stairs & earn 3-choice Abyss Relic!
    state.stairsSealed = (state.floor < 5);
    var gkDef = AT.FLOOR_GATEKEEPERS && AT.FLOOR_GATEKEEPERS[state.floor];
    if (gkDef) {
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
        x: 13,
        y: 13,
        alive: true
      });
    }

    // Standard chasing dungeon monsters
    var spots = [
      { x: 9, y: 8 },
      { x: 12, y: 4 },
      { x: 4, y: 12 },
      { x: 12, y: 12 }
    ];
    for (var i = 0; i < spots.length; i++) {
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
        x: spots[i].x,
        y: spots[i].y,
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
      // Off-map on non-clash floors
      for (var r2 = 0; r2 < state.rivalParty.length; r2++) {
        state.rivalParty[r2].x = -1;
        state.rivalParty[r2].y = -1;
      }
    }
  }

  function syncCompatHeroesList(state) {
    // Expose `state.heroes` and HUD fields so Phaser WorldScene & UI HUD render natively with zero NaN/undefined!
    var leader = state.playerParty[0];
    if (leader && state.playerSynergy) {
      leader.heroPower = {
        name: '✨ ' + state.playerSynergy.name,
        description: state.playerSynergy.desc,
        cooldown: 4
      };
      leader.heroPowerCooldown = state.synergyCooldown || 0;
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
    // Enforce Role-Based Formation: TANK leads in front (Slot 0), DPS/Support mid (Slot 1), HEALER always in back (Slot 2)!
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
      mode: 'ABYSS_DUNGEON',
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
      gold: 80,
      b3ClashOutcome: null,
      dragonRolePlayer: null,
      dragonRoleRival: null,
      broadcasts: [
        { turn: 1, category: 'CENTRAL_RAID', text: '🐉 B1F 『왕궁 지하 납골당』 진입! 방향키/클릭으로 탐험하고 계단(우측 하단)으로 내려가세요.' },
        { turn: 1, category: 'ALLIANCE', text: '👣 반대 진영(' + AT.FACTIONS[rivalFactionId].name + ')의 흔적이 미궁 아래로 이어집니다.' }
      ],
      lastCombatResult: null
    };

    spawnFloorEntities(state, layout);
    updateFog(state);
    syncCompatHeroesList(state);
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
    state.playerParty[1].x = clamp(layout.spawn.x - 1, 1, MAP_W - 2);
    state.playerParty[1].y = layout.spawn.y;
    state.playerParty[2].x = layout.spawn.x;
    state.playerParty[2].y = clamp(layout.spawn.y - 1, 1, MAP_H - 2);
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
      syncCompatHeroesList(state);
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
      syncCompatHeroesList(state);
      return state;
    }

    state.turn += 1;
    state.lastCombatResult = null;
    if (state.synergyCooldown > 0) state.synergyCooldown -= 1;

    if (action.type === 'AUTO_EXPLORE_STEP') {
      state.autoExploreStopReason = null;
      if (leader.hp <= Math.floor(leader.maxHp * 0.28)) {
        state.autoExploreStopReason = 'LOW_HP';
        return state;
      }
      // BFS to nearest unexplored tile, treasure, spring (if wounded), enemy, or stairs
      var dirs = [{ dx: 1, dy: 0 }, { dx: -1, dy: 0 }, { dx: 0, dy: 1 }, { dx: 0, dy: -1 }];
      var visited = {};
      var queue = [{ x: leader.x, y: leader.y, firstDir: null }];
      visited[leader.x + ',' + leader.y] = true;
      var chosenDir = null;
      var needHeal = leader.hp < Math.floor(leader.maxHp * 0.72);
      var qHead = 0;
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
          var hasEnemy = Boolean(getEnemyAt(state, tx, ty));
          var isGoal = tCell.fog === 0 ||
            tCell.tileId === TILE.TREASURE ||
            (needHeal && tCell.tileId === TILE.SPRING) ||
            hasEnemy ||
            (!state.stairsSealed && tCell.tileId === TILE.STAIRS);
          if (isGoal) {
            chosenDir = fDir;
            break;
          }
          queue.push({ x: tx, y: ty, firstDir: fDir });
        }
      }
      if (!chosenDir) {
        state.autoExploreStopReason = 'NO_MORE_TARGETS';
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
        pushBroadcast(state, 'DIPLOMACY', '🧪 치유 물약 사용! 3인 파티 전원 HP +12 회복.');
      }
      updateFog(state);
      syncCompatHeroesList(state);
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
            if (mon.hp <= 0) mon.alive = false;
          }
        }
      }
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
        // 3-Hero Squad Attack!
        var totalAtk = Math.max(leader.atk, Math.round(partyTotalAtk(state.playerParty) * 0.72));
        var target = hit.entity;
        var dealt = Math.max(1, totalAtk - Math.floor((target.armor || 0) * 0.4));
        target.hp = Math.max(0, target.hp - dealt);
        if (target.hp <= 0) target.alive = false;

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
          pushBroadcast(state, 'BOSS_SLAIN', '🔓 [층 수호자 격파!] ' + target.name + ' 처치! 계단 봉인이 해제되고 심연의 유물 3지선다가 열렸습니다!');
        }

        // Check B3F Rival Clash Win!
        if (hit.kind === 'RIVAL') {
          var rivalLeft = state.rivalParty.some(function (rv) { return rv.alive; });
          if (!rivalLeft) {
            state.b3ClashOutcome = 'PLAYER_WIN';
            state.stairsSealed = false;
            state.pendingRelicChoices = rollRelicChoices(state, AT);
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
          syncCompatHeroesList(state);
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

    // 2b. Rear-line AI Healer (Seraphina) stays in the back and heals wounded front-line leader every 2 turns!
    // Plus passive +2 armor recovery when moving out of combat.
    if (!state.lastCombatResult && leader.alive) {
      leader.armor = clamp(leader.armor + 2, 0, leader.maxArmor);
    }
    for (var hc = 1; hc < state.playerParty.length; hc++) {
      var comp = state.playerParty[hc];
      if (comp && comp.alive && comp.role === 'HEALER' && state.turn % 2 === 0 && leader.alive && leader.hp < leader.maxHp) {
        leader.hp = clamp(leader.hp + 9 + (state.healBonus || 0), 1, leader.maxHp);
        leader.armor = clamp(leader.armor + 3, 0, leader.maxArmor);
        pushBroadcast(state, 'DIPLOMACY', '✨ [후방 치유] ' + comp.name + '이(가) 뒤에서 전열 ' + leader.name + '의 HP +9 · 방어도 +3을 지원했습니다!');
      }
    }

    // 3. B5F Allied Rival Party assists against Abyss Dragon every turn!
    if (state.floor === 5) {
      var boss = state.monsters[0];
      if (boss && boss.alive) {
        var allyHit = state.dragonRoleRival === 'HEAD' ? 18 : 13;
        boss.hp = Math.max(0, boss.hp - allyHit);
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
        var lostG = Math.floor(state.gold * 0.4);
        state.gold = Math.max(0, state.gold - lostG);
        for (var rev = 0; rev < state.playerParty.length; rev++) {
          state.playerParty[rev].alive = true;
          state.playerParty[rev].hp = Math.ceil(state.playerParty[rev].maxHp * 0.65);
          state.playerParty[rev].armor = state.playerParty[rev].maxArmor;
        }
        state.playerParty[0].gold = state.gold;
        state.playerParty[0].x = 3;
        state.playerParty[0].y = 3;
        for (var rv2 = 0; rv2 < state.rivalParty.length; rv2++) { state.rivalParty[rv2].x = -1; state.rivalParty[rv2].y = -1; }
        pushBroadcast(state, 'PLUNDER', '🏃 [B3F 힘싸움 패배 — 도주!] -' + lostG + 'G를 빼앗기고 입구로 퇴각했습니다. B5F에서 설욕하세요!');
      } else {
        state.status = 'PLAYER_DEAD';
        pushBroadcast(state, 'HERO_SLAIN', '💀 원정대 전원(3인)이 심연 속에서 쓰러졌습니다...');
      }
    }

    updateFog(state);
    syncCompatHeroesList(state);
    return state;
  }

  return Object.freeze({
    TILE: TILE,
    createAbyssState: createAbyssState,
    dispatchAbyssAction: dispatchAbyssAction
  });
});
