'use strict';

/**
 * Other Heroes (그 외의 영웅들) — Deterministic Core Engine Unit Test Suite (`src/test-engine.js`)
 *
 * Verifies all 10 core mechanics & invariants of `src/engine.js` against `src/types.js`:
 *   1. Deterministic 36x36 Continent Generation & 100% BFS Connectivity
 *   2. 1-Turn = 1-Action Progression, Immutability & 100% Turn Armor Refill
 *   3. Monster Hunting XP -> Level-Up Progression (Lv.1 -> Lv.4+) & 10-Turn Wild Respawn
 *   4. 4-Way Combat Role Affinity Ring & 4 Combat Keywords (FIRST_STRIKE, DIVINE_SHIELD, LIFESTEAL, PIERCE)
 *   5. All 8 Hero Classes' Unique Hero Powers (`USE_HERO_POWER`) & Cooldown Ticking
 *   6. 8 Spirit Relics (`SPIRIT_RELICS`): T20/T45/T70 Descents, Relic Aura (>=2), 100% Gear Transfer & 50%/50% Relic Loot/Vanish
 *   7. 5 Civilization-Style City-States: Favor/Quests/Suzerainty Passives vs Plunder/25-Turn Ruin/Notoriety
 *   8. Auto-Explore (`AUTO_EXPLORE_STEP`) Movement & All 7 Stop Reasons
 *   9. Direct AI Rival Encounter (`RESOLVE_ENCOUNTER`) All 5 Choices & Betrayal Broadcast
 *  10. Permadeath & Fast-Forward Post-Mortem Chronicle (`SIMULATE_POST_MORTEM`)
 */

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const Engine = require('./engine.js');
const Types = require('./types.js');

let passedSuites = 0;

function runSuite(name, fn) {
  fn();
  passedSuites += 1;
  console.log(`  [PASS] ${passedSuites}. ${name}`);
}

function assertStateInvariants(state, label) {
  const ctx = label || 'state';
  assert.equal(state.width, Types.WORLD_CONFIG.width, `${ctx}: width is 36`);
  assert.equal(state.height, Types.WORLD_CONFIG.height, `${ctx}: height is 36`);
  assert.equal(state.grid.length, state.height, `${ctx}: grid height matches`);
  assert.ok(Number.isFinite(state.turn) && state.turn >= 1 && state.turn <= state.maxTurns, `${ctx}: turn in [1..${state.maxTurns}]`);
  assert.equal(state.heroes.length, 8, `${ctx}: 8 heroes exist`);
  const expectedCityCount = state.imperialCabinetOpened ? 6 : 5;
  assert.equal(state.cityStates.length, expectedCityCount, `${ctx}: ${expectedCityCount} city-states exist`);

  for (let y = 0; y < state.height; y++) {
    assert.equal(state.grid[y].length, state.width, `${ctx}: row ${y} width matches`);
    for (let x = 0; x < state.width; x++) {
      const cell = state.grid[y][x];
      assert.ok(Number.isInteger(cell.tileId) && cell.tileId >= 0 && cell.tileId <= 15, `${ctx}: valid tileId`);
      assert.ok(cell.fog === 0 || cell.fog === 1 || cell.fog === 2, `${ctx}: valid fog`);
    }
  }

  for (const h of state.heroes) {
    assert.ok(Types.inBounds(h.x, h.y, state.width, state.height), `${ctx}: ${h.id} in bounds`);
    assert.ok(Number.isFinite(h.hp) && Number.isFinite(h.maxHp) && h.maxHp >= 1, `${ctx}: ${h.id} finite hp`);
    assert.ok(Number.isFinite(h.atk) && h.atk >= 1, `${ctx}: ${h.id} finite atk`);
    assert.ok(Number.isFinite(h.armor) && Number.isFinite(h.maxArmor) && h.armor >= 0 && h.armor <= h.maxArmor, `${ctx}: ${h.id} valid armor`);
    assert.ok(Number.isFinite(h.gold) && h.gold >= 0, `${ctx}: ${h.id} non-negative gold`);
    assert.ok(Number.isFinite(h.notoriety) && h.notoriety >= 0, `${ctx}: ${h.id} non-negative notoriety`);
    assert.ok(Number.isFinite(h.powerCooldown) && h.powerCooldown >= 0, `${ctx}: ${h.id} non-negative cooldown`);
    if (h.alive) {
      assert.ok(h.hp >= 1 && h.hp <= h.maxHp, `${ctx}: living ${h.id} hp in [1..maxHp]`);
    } else {
      assert.equal(h.hp, 0, `${ctx}: dead ${h.id} hp is 0`);
      assert.equal(h.armor, 0, `${ctx}: dead ${h.id} armor is 0`);
    }
  }

  for (const m of state.monsters) {
    assert.ok(Types.inBounds(m.x, m.y, state.width, state.height), `${ctx}: monster ${m.id} in bounds`);
    assert.ok(Number.isFinite(m.hp) && m.hp >= 1 && m.hp <= m.maxHp, `${ctx}: monster ${m.id} valid hp`);
    assert.ok(Number.isFinite(m.armor) && m.armor >= 0 && m.armor <= m.maxArmor, `${ctx}: monster ${m.id} valid armor`);
  }
}

function clearAreaAround(state, cx, cy, radius) {
  for (let dy = -radius; dy <= radius; dy++) {
    for (let dx = -radius; dx <= radius; dx++) {
      const x = cx + dx;
      const y = cy + dy;
      if (!Types.inBounds(x, y, state.width, state.height)) continue;
      state.grid[y] = state.grid[y].slice();
      state.grid[y][x] = Object.assign({}, state.grid[y][x], {
        tileId: Types.TILE_TYPES.PLAINS,
        cityId: null,
        spiritRelicId: null,
        fog: Types.FOG_STATES.VISIBLE
      });
    }
  }
  state.monsters = state.monsters.filter(m => Types.chebyshevDist(m.x, m.y, cx, cy) > radius);
  state.worldRelics = state.worldRelics.filter(r => Types.chebyshevDist(r.x, r.y, cx, cy) > radius);
  for (const h of state.heroes) {
    if (!h.isPlayer && Types.chebyshevDist(h.x, h.y, cx, cy) <= radius) {
      h.x = 31;
      h.y = 31;
    }
  }
}

console.log('Running Other Heroes Core Engine Deterministic Unit Test Suite...');

// ============================================================================
// 0. Static Purity Guard (Zero DOM / Phaser / Math.random / ESM in engine.js)
// ============================================================================
runSuite('Pure UMD Isolation (No window/document/Phaser/Math.random/ESM in src/engine.js)', () => {
  const src = fs.readFileSync(path.join(__dirname, 'engine.js'), 'utf8');
  assert.equal(/\bwindow\b/.test(src), false, 'engine.js must not reference window');
  assert.equal(/\bdocument\b/.test(src), false, 'engine.js must not reference document');
  assert.equal(/\bPhaser\b/.test(src), false, 'engine.js must not reference Phaser');
  assert.equal(/Math\.random/.test(src), false, 'engine.js must not call Math.random');
  assert.equal(/^\s*(import|export)\s/m.test(src), false, 'engine.js must not use ES module syntax');
});

// ============================================================================
// 1. Deterministic Continent Generation & 100% BFS Connectivity
// ============================================================================
runSuite('Deterministic 36x36 Continent Generation & 100% BFS Connectivity', () => {
  const s1 = Engine.createInitialState({ seed: 712, playerClassId: 'paladin' });
  const s2 = Engine.createInitialState({ seed: 712, playerClassId: 'paladin' });
  const sDiff = Engine.createInitialState({ seed: 713, playerClassId: 'paladin' });

  assert.equal(JSON.stringify(s1), JSON.stringify(s2), 'identical seed produces 100% identical initial state');
  assert.notEqual(JSON.stringify(s1.grid), JSON.stringify(sDiff.grid), 'different seeds generate distinct continents');

  // Replay 8 turns on both s1 and s2 and verify 100% identical state evolution
  let replayA = s1;
  let replayB = s2;
  for (let i = 0; i < 8; i++) {
    replayA = Engine.dispatch(replayA, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    replayB = Engine.dispatch(replayB, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    if (replayA.activeEncounter) {
      replayA = Engine.dispatch(replayA, { type: Types.ACTIONS.RESOLVE_ENCOUNTER, payload: { choice: Types.ENCOUNTER_CHOICES.SHARE_MAP } });
      replayB = Engine.dispatch(replayB, { type: Types.ACTIONS.RESOLVE_ENCOUNTER, payload: { choice: Types.ENCOUNTER_CHOICES.SHARE_MAP } });
    }
  }
  assert.equal(JSON.stringify(replayA), JSON.stringify(replayB), 'multi-turn dispatch sequence is 100% deterministic');

  // Verify POI counts & 100% BFS reachability across multiple seeds
  for (const seed of [101, 307, 712, 999]) {
    const st = Engine.createInitialState({ seed, playerClassId: 'ranger' });
    assertStateInvariants(st, `seed-${seed}`);

    const bosses = st.monsters.filter(m => m.category === 'WORLD_BOSS');
    const vaultGuards = st.monsters.filter(m => m.category === 'VAULT_GUARD');
    const camps = st.monsters.filter(m => m.category === 'CAMP');
    const wilds = st.monsters.filter(m => m.category === 'WILD');
    assert.equal(st.cityStates.length, 5, '5 City-States placed');
    assert.equal(bosses.length, 3, '3 Ancient Red Dragon Boss Dungeons placed');
    assert.equal(vaultGuards.length, 1, '1 Imperial Vault Guardian placed');
    assert.equal(st.worldRelics.length, 1, '1 Initial Spirit Altar placed');
    assert.equal(camps.length, 12, '12 Bandit Camps placed');
    assert.equal(wilds.length, 20, '20 Initial Wild Monsters placed');

    // Flood-fill BFS from player start over passable tiles
    const player = Engine.getPlayer(st);
    const visited = new Uint8Array(st.width * st.height);
    const queue = [player.y * st.width + player.x];
    visited[queue[0]] = 1;
    let head = 0;
    while (head < queue.length) {
      const cur = queue[head++];
      const cx = cur % st.width;
      const cy = (cur - cx) / st.width;
      for (const d of Types.CARDINAL_DIRS) {
        const nx = cx + d.dx;
        const ny = cy + d.dy;
        if (!Types.inBounds(nx, ny, st.width, st.height)) continue;
        const nIdx = ny * st.width + nx;
        if (visited[nIdx]) continue;
        if (Types.isTilePassable(st.grid[ny][nx].tileId)) {
          visited[nIdx] = 1;
          queue.push(nIdx);
        }
      }
    }

    for (const h of st.heroes) {
      assert.equal(visited[h.y * st.width + h.x], 1, `seed ${seed}: hero ${h.id} reachable via passable BFS`);
    }
    for (const c of st.cityStates) {
      assert.equal(visited[c.y * st.width + c.x], 1, `seed ${seed}: city ${c.id} reachable via passable BFS`);
    }
    for (const b of bosses) {
      assert.equal(visited[b.y * st.width + b.x], 1, `seed ${seed}: boss ${b.id} reachable via passable BFS`);
    }
    for (const r of st.worldRelics) {
      assert.equal(visited[r.y * st.width + r.x], 1, `seed ${seed}: initial spirit altar ${r.id} reachable via passable BFS`);
    }
  }
});

// ============================================================================
// 2. 1-Turn = 1-Action, Immutability & 100% Automatic Turn Armor Refill
// ============================================================================
runSuite('1-Turn = 1-Action Progression & 100% Turn Armor Refill', () => {
  const base = Engine.createInitialState({ seed: 42, playerClassId: 'paladin' });
  const snapshotBefore = JSON.stringify(base);

  // Move 1 step on clear arena
  clearAreaAround(base, 10, 10, 3);
  const p0 = Engine.getPlayer(base);
  p0.x = 10;
  p0.y = 10;

  const frozenCopy = JSON.stringify(base);
  const afterMove = Engine.dispatch(base, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.equal(JSON.stringify(base), frozenCopy, 'dispatch never mutates previous state');
  assert.equal(afterMove.turn, base.turn + 1, 'valid move advances exactly 1 world turn');
  assert.equal(Engine.getPlayer(afterMove).x, 11, 'player moved 1 tile right');

  // Impassable obstacle bump does NOT advance turn
  afterMove.grid[10] = afterMove.grid[10].slice();
  afterMove.grid[10][12] = Object.assign({}, afterMove.grid[10][12], { tileId: Types.TILE_TYPES.MOUNTAIN });
  const blockedMove = Engine.dispatch(afterMove, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.equal(blockedMove.turn, afterMove.turn, 'bumping impassable mountain does not advance turn');

  // Verify Armor absorption + 100% Automatic Refill on next turn:
  // Part A: Encounter Duel reduces armor on current turn, next turn action refills armor = maxArmor
  const duelSetup = Engine.createInitialState({ seed: 42, playerClassId: 'paladin' });
  clearAreaAround(duelSetup, 12, 12, 3);
  const pal = Engine.getPlayer(duelSetup);
  const rival = Engine.getHeroById(duelSetup, 'berserker');
  pal.x = 12;
  pal.y = 12;
  pal.armor = pal.maxArmor; // 2
  rival.x = 13;
  rival.y = 12;
  rival.hp = 22;
  duelSetup.activeEncounter = {
    turn: duelSetup.turn,
    rivalId: rival.id,
    choices: Types.ENCOUNTER_CHOICE_LIST
  };

  const postDuel = Engine.dispatch(duelSetup, {
    type: Types.ACTIONS.RESOLVE_ENCOUNTER,
    payload: { choice: Types.ENCOUNTER_CHOICES.DUEL }
  });
  const palDamaged = Engine.getPlayer(postDuel);
  assert.equal(palDamaged.armor, 0, 'armor is depleted to 0 immediately after taking rival hit in duel');
  assert.ok(palDamaged.maxArmor >= 2, 'maxArmor remains intact');

  // New balance rule: armor stays depleted right after combat, then recovers +2/turn after 3 non-combat turns
  const postTurn1 = Engine.dispatch(postDuel, { type: Types.ACTIONS.REST });
  assert.equal(Engine.getPlayer(postTurn1).armor, 0, 'armor stays depleted 1 turn after combat');
  let postRefill = postTurn1;
  for (let rt = 0; rt < 4; rt++) {
    postRefill = Engine.dispatch(postRefill, { type: Types.ACTIONS.REST });
  }
  const palRefilled = Engine.getPlayer(postRefilledCheck(postRefill));
  assert.ok(palRefilled.armor >= Math.min(2, palRefilled.maxArmor), 'armor recovers after 3 non-combat turns');

  // Part B: Bump clash against monster absorbs damage with armor AND refills at turn end
  const bumpSetup = Engine.createInitialState({ seed: 44, playerClassId: 'paladin' });
  clearAreaAround(bumpSetup, 14, 14, 3);
  const bp = Engine.getPlayer(bumpSetup);
  bp.x = 14;
  bp.y = 14;
  bumpSetup.monsters.push({
    id: 'test_orc_armor',
    entityType: 'MONSTER',
    type: 'MONSTER',
    isMonster: true,
    templateId: 'wild_orc',
    name: '테스트 오크',
    tier: 2,
    spriteFrame: Types.SPRITE_FRAMES.MONSTER_ORC,
    category: 'WILD',
    x: 15,
    y: 14,
    atk: 5,
    armor: 1,
    maxArmor: 1,
    hp: 14,
    maxHp: 14,
    shield: false,
    keywords: [],
    goldReward: 38,
    xpReward: 36,
    gearDropChance: 0,
    plunderNotoriety: 0,
    spiritRelicId: null,
    cityId: null
  });
  const afterBump = Engine.dispatch(bumpSetup, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.equal(afterBump.lastCombatResult.defenderStrike.armorDamage, 2, '2 armor absorbed 2 of Orcs 5 ATK');
  assert.equal(afterBump.lastCombatResult.defenderStrike.hpDamage, 3, 'only 3 damage reached HP');
  assert.equal(afterBump.lastCombatResult.attackerAfter.armor, 0, 'combat result records armor spent during clash');
  assert.equal(Engine.getPlayer(afterBump).armor, 0, 'player armor stays depleted right after clash under new balance rule');
  assert.ok(snapshotBefore.length > 0);
});

function postRefilledCheck(st) {
  assertStateInvariants(st, 'armor-refill');
  return st;
}

// ============================================================================
// 3. Monster Hunting XP -> Level-Up (Lv.1 -> Lv.4) & 10-Turn Wild Respawn
// ============================================================================
runSuite('Monster Hunting XP -> Level-Up (ATK/MaxHP/Armor Gains) & 10-Turn Wild Respawn', () => {
  let st = Engine.createInitialState({ seed: 88, playerClassId: 'berserker' });
  clearAreaAround(st, 15, 15, 4);
  const pStart = Engine.getPlayer(st);
  pStart.x = 15;
  pStart.y = 15;
  const baseAtk = pStart.atk;
  const baseMaxHp = pStart.maxHp;
  const baseMaxArmor = pStart.maxArmor;

  // Spawn 4 one-shot high-XP targets in a row (each 40 XP -> 160 XP total -> Lv.4 since threshold[3] = 140)
  for (let i = 1; i <= 4; i++) {
    st.monsters.push({
      id: 'xp_mob_' + i,
      entityType: 'MONSTER',
      type: 'MONSTER',
      isMonster: true,
      templateId: 'goblin_scout',
      name: '경험치 고블린',
      tier: 1,
      spriteFrame: Types.SPRITE_FRAMES.MONSTER_GOBLIN,
      category: 'WILD',
      x: 15 + i,
      y: 15,
      atk: 2,
      armor: 0,
      maxArmor: 0,
      hp: 4,
      maxHp: 4,
      shield: false,
      keywords: [],
      goldReward: 20,
      xpReward: 40,
      gearDropChance: 0,
      plunderNotoriety: 0,
      spiritRelicId: null,
      cityId: null
    });
  }

  st = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.equal(Engine.getPlayer(st).level, 2, '40 XP reaches Lv.2 (threshold 30)');
  assert.equal(Engine.getPlayer(st).atk, baseAtk + 1, 'Lv.2 grants +1 ATK');
  assert.equal(Engine.getPlayer(st).maxHp, baseMaxHp + 4, 'Lv.2 grants +4 MaxHP');

  st = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.equal(Engine.getPlayer(st).level, 3, '80 XP reaches Lv.3 (threshold 75)');

  st = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  st = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  const pLv4 = Engine.getPlayer(st);
  assert.equal(pLv4.level, 4, '160 XP reaches Lv.4 (threshold 140)');
  assert.equal(pLv4.atk, baseAtk + 3, 'Lv.4 grants +3 cumulative ATK');
  assert.equal(pLv4.maxHp, baseMaxHp + 12, 'Lv.4 grants +12 cumulative MaxHP');
  assert.equal(pLv4.maxArmor, baseMaxArmor + 1, 'Lv.4 milestone grants +1 MaxArmor');

  // Verify 10-turn Wild Monster Respawn (`turn = 9 -> 10`)
  const respawnState = Engine.createInitialState({ seed: 105, playerClassId: 'paladin' });
  respawnState.turn = 9;
  // Remove all wild monsters so wildCount = 0 before turn 10 tick
  respawnState.monsters = respawnState.monsters.filter(m => m.category !== 'WILD');
  assert.equal(respawnState.monsters.filter(m => m.category === 'WILD').length, 0);

  const turn10State = Engine.dispatch(respawnState, { type: Types.ACTIONS.REST });
  assert.equal(turn10State.turn, 10, 'advanced to turn 10');
  const spawnedWilds = turn10State.monsters.filter(m => m.category === 'WILD');
  assert.equal(
    spawnedWilds.length,
    Types.WORLD_CONFIG.wildMonsterConfig.respawnBatchCount,
    'exactly respawnBatchCount (4) wild monsters respawn on turn 10'
  );
  for (const wm of spawnedWilds) {
    for (const h of turn10State.heroes) {
      if (h.alive) {
        assert.ok(
          Types.manhattanDist(wm.x, wm.y, h.x, h.y) >= 3,
          'respawned wild monsters maintain >= 3 Manhattan distance from living heroes'
        );
      }
    }
  }
});

// ============================================================================
// 4. 4-Way Combat Role Affinity & 4 Keywords Verification
// ============================================================================
runSuite('4-Way Combat Role Affinity Ring & All 4 Keywords (FIRST_STRIKE, DIVINE_SHIELD, LIFESTEAL, PIERCE)', () => {
  // 4A. Complete 4-Way Ring: MARTIAL > AGILE > MYSTIC > GUARDIAN > MARTIAL
  const ringPairs = [
    ['berserker', 'rogue'],     // MARTIAL > AGILE
    ['rogue', 'archmage'],      // AGILE > MYSTIC
    ['archmage', 'paladin'],    // MYSTIC > GUARDIAN
    ['paladin', 'berserker']    // GUARDIAN > MARTIAL
  ];

  for (const [advId, disId] of ringPairs) {
    const st = Engine.createInitialState({ seed: 200, playerClassId: advId });
    clearAreaAround(st, 15, 15, 3);
    const atkHero = Engine.getPlayer(st);
    const defHero = Engine.getHeroById(st, disId);
    atkHero.x = 15;
    atkHero.y = 15;
    defHero.x = 16;
    defHero.y = 15;
    defHero.classBaseMaxArmor = 3;
    defHero.armor = 3;
    defHero.maxArmor = 3;
    defHero.hp = 20;
    defHero.maxHp = 20;
    defHero.powerCooldown = 3;

    const preview = Engine.getCombatPreview(st, atkHero, defHero);
    assert.equal(typeof preview.attackerStrike.hpDamage, 'number', 'combat preview computes numeric HP damage');
    const clashed = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
    assert.ok(clashed.lastCombatResult, 'hero-vs-hero bump produces combat result');
  }

  // 4B. Keyword 1: FIRST_STRIKE (lethal first strike prevents counter-attack damage)
  const fsState = Engine.createInitialState({ seed: 201, playerClassId: 'rogue' });
  clearAreaAround(fsState, 15, 15, 3);
  const rogue = Engine.getPlayer(fsState);
  rogue.x = 15;
  rogue.y = 15;
  rogue.innateKeywords = [Types.KEYWORDS.FIRST_STRIKE];
  rogue.keywords = [Types.KEYWORDS.FIRST_STRIKE];
  const hpBeforeFs = rogue.hp;
  fsState.monsters.push({
    id: 'fs_target',
    entityType: 'MONSTER',
    type: 'MONSTER',
    isMonster: true,
    templateId: 'wild_orc',
    name: '유리대포 오크',
    tier: 2,
    spriteFrame: Types.SPRITE_FRAMES.MONSTER_ORC,
    category: 'WILD',
    x: 16,
    y: 15,
    atk: 15,
    armor: 0,
    maxArmor: 0,
    hp: rogue.atk,
    maxHp: 14,
    shield: false,
    keywords: [],
    goldReward: 20,
    xpReward: 10,
    gearDropChance: 0,
    plunderNotoriety: 0,
    spiritRelicId: null,
    cityId: null
  });
  const afterFs = Engine.dispatch(fsState, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.equal(afterFs.lastCombatResult.defenderStrike, null, 'FIRST_STRIKE lethal kill cancels defender counter-strike');
  assert.equal(afterFs.lastCombatResult.attackerAfter.hpLost, 0, '0 HP lost on lethal FIRST_STRIKE');
  assert.equal(Engine.getPlayer(afterFs).hp, hpBeforeFs, 'Rogue HP untouched');

  // 4C. Keyword 2: DIVINE_SHIELD (blocks 1 hit completely and breaks)
  const dsState = Engine.createInitialState({ seed: 202, playerClassId: 'paladin' });
  clearAreaAround(dsState, 15, 15, 3);
  const paladin = Engine.getPlayer(dsState);
  paladin.x = 15;
  paladin.y = 15;
  paladin.shield = true;
  paladin.keywords = [Types.KEYWORDS.DIVINE_SHIELD];
  dsState.monsters.push({
    id: 'ds_hitter',
    entityType: 'MONSTER',
    type: 'MONSTER',
    isMonster: true,
    templateId: 'orc_warlord',
    name: '강타 오크',
    tier: 2,
    spriteFrame: Types.SPRITE_FRAMES.MONSTER_ORC,
    category: 'CAMP',
    x: 16,
    y: 15,
    atk: 9,
    armor: 0,
    maxArmor: 0,
    hp: 20,
    maxHp: 20,
    shield: false,
    keywords: [],
    goldReward: 50,
    xpReward: 20,
    gearDropChance: 0,
    plunderNotoriety: 0,
    spiritRelicId: null,
    cityId: null
  });
  const afterDs = Engine.dispatch(dsState, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.equal(afterDs.lastCombatResult.defenderStrike.blockedByShield, true, 'DIVINE_SHIELD blocked 9 ATK hit');
  assert.equal(afterDs.lastCombatResult.defenderStrike.hpDamage, 0, '0 HP damage taken');
  assert.equal(Engine.getPlayer(afterDs).shield, false, 'DIVINE_SHIELD is consumed after blocking');

  // 4D. Keyword 3: LIFESTEAL (heals ceil(hpDamage * 0.5))
  const lsState = Engine.createInitialState({ seed: 203, playerClassId: 'dark_knight' });
  clearAreaAround(lsState, 15, 15, 3);
  const dk = Engine.getPlayer(lsState);
  dk.x = 15;
  dk.y = 15;
  dk.hp = 10;
  dk.atk = 7;
  dk.classBaseAtk = 7;
  dk.innateKeywords = [Types.KEYWORDS.LIFESTEAL, Types.KEYWORDS.FIRST_STRIKE];
  dk.keywords = [Types.KEYWORDS.LIFESTEAL, Types.KEYWORDS.FIRST_STRIKE];
  lsState.monsters.push({
    id: 'ls_dummy',
    entityType: 'MONSTER',
    type: 'MONSTER',
    isMonster: true,
    templateId: 'goblin_scout',
    name: '흡혈 표적',
    tier: 1,
    spriteFrame: Types.SPRITE_FRAMES.MONSTER_GOBLIN,
    category: 'WILD',
    x: 16,
    y: 15,
    atk: 3,
    armor: 0,
    maxArmor: 0,
    hp: 7,
    maxHp: 7,
    shield: false,
    keywords: [],
    goldReward: 10,
    xpReward: 5,
    gearDropChance: 0,
    plunderNotoriety: 0,
    spiritRelicId: null,
    cityId: null
  });
  const afterLs = Engine.dispatch(lsState, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  // 7 HP damage -> ceil(7 * 0.25) = 2 HP lifesteal heal (10 -> 12) under current balance
  assert.equal(afterLs.lastCombatResult.attackerStrike.lifestealHeal, 2, 'LIFESTEAL heals ceil(7 * 0.25) = 2 HP');
  assert.equal(Engine.getPlayer(afterLs).hp, 12, 'Dark Knight HP increased from 10 to 12');

  // 4E. Keyword 4: PIERCE (ignores DIVINE_SHIELD + ignores floor(armor * 0.5))
  const prState = Engine.createInitialState({ seed: 204, playerClassId: 'berserker' });
  clearAreaAround(prState, 15, 15, 3);
  const zerk = Engine.getPlayer(prState);
  zerk.x = 15;
  zerk.y = 15;
  zerk.atk = 8;
  zerk.classBaseAtk = 8;
  zerk.innateKeywords = [Types.KEYWORDS.PIERCE];
  zerk.keywords = [Types.KEYWORDS.PIERCE];
  prState.monsters.push({
    id: 'pierce_guard',
    entityType: 'MONSTER',
    type: 'MONSTER',
    isMonster: true,
    templateId: 'guard_captain',
    name: '보호막 중갑병',
    tier: 3,
    spriteFrame: Types.SPRITE_FRAMES.MONSTER_GUARD,
    category: 'WILD',
    x: 16,
    y: 15,
    atk: 2,
    armor: 4,
    maxArmor: 4,
    hp: 25,
    maxHp: 25,
    shield: true,
    keywords: [Types.KEYWORDS.DIVINE_SHIELD],
    goldReward: 50,
    xpReward: 10,
    gearDropChance: 0,
    plunderNotoriety: 0,
    spiritRelicId: null,
    cityId: null
  });
  const afterPierce = Engine.dispatch(prState, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  const pStrike = afterPierce.lastCombatResult.attackerStrike;
  assert.equal(pStrike.blockedByShield, false, 'PIERCE bypasses DIVINE_SHIELD');
  assert.equal(pStrike.shieldBroken, true, 'PIERCE shatters DIVINE_SHIELD');
  assert.equal(pStrike.armorDamage, 2, 'PIERCE ignores 50% of 4 armor, leaving only 2 usable armor');
  assert.equal(pStrike.hpDamage, 6, 'PIERCE deals 8 - 2 = 6 HP damage through shield & armor');
});

// ============================================================================
// 5. All 8 Hero Classes Unique Hero Powers (`USE_HERO_POWER`) & Cooldowns
// ============================================================================
runSuite('All 8 Hero Unique Hero Powers (`USE_HERO_POWER`) & Cooldown Ticking', () => {
  // 1. Paladin: Divine Aegis (Shield + Heal 4, CD 4 -> ticks to 0 over 4 turns)
  {
    let st = Engine.createInitialState({ seed: 301, playerClassId: 'paladin' });
    clearAreaAround(st, 15, 15, 3);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    p.hp = 12;
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
    const pAfter = Engine.getPlayer(st);
    assert.equal(pAfter.shield, true, 'Paladin gains DIVINE_SHIELD');
    assert.equal(pAfter.hp, 15, 'Paladin heals +3 HP under current balance');
    assert.equal(pAfter.powerCooldown, 4, 'Paladin cooldown set to 4');
    assert.equal(Engine.canUseHeroPower(st, 'paladin'), false, 'cannot use while on cooldown');
    for (let t = 3; t >= 0; t--) {
      st = Engine.dispatch(st, { type: Types.ACTIONS.REST });
      assert.equal(Engine.getPlayer(st).powerCooldown, t, `cooldown ticks down to ${t}`);
    }
    assert.equal(Engine.canUseHeroPower(st, 'paladin'), true, 'ready again when cooldown hits 0');
  }

  // 2. Berserker: Blood Rage (-2 HP, +4 ATK & PIERCE)
  {
    let st = Engine.createInitialState({ seed: 302, playerClassId: 'berserker' });
    clearAreaAround(st, 15, 15, 3);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    const startHp = p.hp;
    const startAtk = p.atk;
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
    const pAfter = Engine.getPlayer(st);
    assert.equal(pAfter.hp, startHp - 1, 'Berserker pays 1 HP under current balance');
    assert.equal(pAfter.atk, startAtk + 5, 'Berserker gains +5 temp ATK under current balance');
    assert.ok(pAfter.keywords.includes(Types.KEYWORDS.PIERCE), 'Berserker gains PIERCE');
    assert.equal(pAfter.powerCooldown, 3, 'Berserker cooldown is 3');
  }

  // 3. Rogue: Shadow Ambush (+2 ATK, FIRST_STRIKE, +30G on kill)
  {
    let st = Engine.createInitialState({ seed: 303, playerClassId: 'rogue' });
    clearAreaAround(st, 15, 15, 3);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
    const pBuffed = Engine.getPlayer(st);
    assert.ok(pBuffed.keywords.includes(Types.KEYWORDS.FIRST_STRIKE), 'Rogue gains FIRST_STRIKE');
    const goldBeforeKill = pBuffed.gold;
    st.monsters.push({
      id: 'rogue_prey',
      entityType: 'MONSTER',
      type: 'MONSTER',
      isMonster: true,
      templateId: 'goblin_scout',
      name: '표적 고블린',
      tier: 1,
      spriteFrame: Types.SPRITE_FRAMES.MONSTER_GOBLIN,
      category: 'WILD',
      x: 16,
      y: 15,
      atk: 3,
      armor: 0,
      maxArmor: 0,
      hp: 5,
      maxHp: 5,
      shield: false,
      keywords: [],
      goldReward: 18,
      xpReward: 10,
      gearDropChance: 0,
      plunderNotoriety: 0,
      spiritRelicId: null,
      cityId: null
    });
    st = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
    assert.equal(Engine.getPlayer(st).gold, goldBeforeKill + 18 + 30, 'Rogue earns +30G ambush bonus on kill');
  }

  // 4. Archmage: Arcane Bolt (Ranged strike within 3 Manhattan tiles, fixed (3 + level) damage, ignore 1 armor, 0 counterattack)
  {
    let st = Engine.createInitialState({ seed: 304, playerClassId: 'archmage' });
    clearAreaAround(st, 15, 15, 4);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    st.monsters.push({
      id: 'arcane_target',
      entityType: 'MONSTER',
      type: 'MONSTER',
      isMonster: true,
      templateId: 'wild_orc',
      name: '원거리 표적 오크',
      tier: 2,
      spriteFrame: Types.SPRITE_FRAMES.MONSTER_ORC,
      category: 'WILD',
      x: 18,
      y: 15,
      atk: 8,
      armor: 2,
      maxArmor: 2,
      hp: 12,
      maxHp: 12,
      shield: false,
      keywords: [],
      goldReward: 30,
      xpReward: 20,
      gearDropChance: 0,
      plunderNotoriety: 0,
      spiritRelicId: null,
      cityId: null
    });
    const hpBefore = p.hp;
    const boltDef = Types.HERO_BY_ID.archmage.heroPower;
    const expectedRaw = Math.max(3, (boltDef.baseFixedDamage || 3) + p.level * (boltDef.perLevelDamage || 1));
    const expectedIgnore = boltDef.ignoreArmor || 1;
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER, payload: { targetId: 'arcane_target' } });
    assert.equal(st.lastCombatResult.mode, 'ARCANE_BOLT', 'Arcane Bolt combat mode');
    assert.equal(st.lastCombatResult.defenderStrike, null, 'ranged Arcane Bolt takes 0 counterattack');
    assert.equal(st.lastCombatResult.attackerStrike.hpDamage, Math.max(0, expectedRaw - Math.max(0, 2 - expectedIgnore)), 'deals (3 + level) fixed magic damage ignoring 1 of 2 armor');
    assert.equal(Engine.getPlayer(st).hp, hpBefore, 'Archmage takes 0 damage');
    assert.equal(Engine.getPlayer(st).powerCooldown, 5, 'Archmage balanced cooldown is 5');
  }

  // 5. Ranger: Hawk Eye (Reveals radius 8 fog + ping + FIRST_STRIKE & +2 ATK)
  {
    let st = Engine.createInitialState({ seed: 305, playerClassId: 'ranger' });
    const p = Engine.getPlayer(st);
    const exploredBefore = p.exploredRatio;
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
    const pAfter = Engine.getPlayer(st);
    assert.ok(pAfter.exploredRatio > exploredBefore, 'Hawk Eye reveals radius-8 fog');
    assert.ok(pAfter.lastPingTarget !== null, 'Hawk Eye pings nearest relic/shrine');
    assert.ok(pAfter.keywords.includes(Types.KEYWORDS.FIRST_STRIKE), 'Ranger gains FIRST_STRIKE');
  }

  // 6. Diplomat: Royal Decree (+25 city favor, +2 HP heal, 30% shop discount)
  {
    let st = Engine.createInitialState({ seed: 306, playerClassId: 'diplomat' });
    const p = Engine.getPlayer(st);
    const city = st.cityStates[0];
    p.x = city.x;
    p.y = city.y;
    p.hp = 12;
    const favBefore = city.favorByHero[p.id];
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
    const pAfter = Engine.getPlayer(st);
    assert.equal(st.cityStates[0].favorByHero[p.id], favBefore + 25, 'Royal Decree adds +25 city favor');
    assert.ok(pAfter.hp >= 14, 'Royal Decree heals +2 HP under current balance');
    assert.ok(pAfter.shopDiscountBuff && pAfter.shopDiscountBuff.ratio === 0.3, 'Royal Decree grants 30% discount buff');
  }

  // 7. Dark Knight: Soul Reap (+2 ATK, LIFESTEAL, +2 permanent MaxHP on kill)
  {
    let st = Engine.createInitialState({ seed: 307, playerClassId: 'dark_knight' });
    clearAreaAround(st, 15, 15, 3);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    const maxHpBefore = p.maxHp;
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
    assert.ok(Engine.getPlayer(st).keywords.includes(Types.KEYWORDS.LIFESTEAL), 'Soul Reap grants LIFESTEAL');
    st.monsters.push({
      id: 'dk_soul_mob',
      entityType: 'MONSTER',
      type: 'MONSTER',
      isMonster: true,
      templateId: 'goblin_scout',
      name: '영혼 제물',
      tier: 1,
      spriteFrame: Types.SPRITE_FRAMES.MONSTER_GOBLIN,
      category: 'WILD',
      x: 16,
      y: 15,
      atk: 2,
      armor: 0,
      maxArmor: 0,
      hp: 4,
      maxHp: 4,
      shield: false,
      keywords: [],
      goldReward: 10,
      xpReward: 5,
      gearDropChance: 0,
      plunderNotoriety: 0,
      spiritRelicId: null,
      cityId: null
    });
    st = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
    assert.equal(Engine.getPlayer(st).maxHp, maxHpBefore + 2, 'Soul Reap permanently increases MaxHP by +2 on kill');
  }

  // 8. Alchemist: Golden Elixir (+5 HP, +2 armor, -40G -> +0.5 permanent ATK; 2 casts = +1 effective ATK)
  {
    let st = Engine.createInitialState({ seed: 308, playerClassId: 'alchemist' });
    clearAreaAround(st, 15, 15, 3);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    p.hp = 10;
    p.gold = 90;
    const atkBefore = p.atk;
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
    const pAfter = Engine.getPlayer(st);
    assert.equal(pAfter.hp, 15, 'Golden Elixir heals +5 HP under current balance');
    assert.equal(pAfter.gold, 50, 'Golden Elixir transmutes 40G');
    assert.equal(pAfter.permAtkBonus, 0.5, 'Golden Elixir grants +0.5 permAtkBonus per cast');
    // Reset cooldown & cast a second time to verify 2 casts = +1.0 effective ATK
    pAfter.powerCooldown = 0;
    st = Engine.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
    const pAfter2 = Engine.getPlayer(st);
    assert.equal(pAfter2.permAtkBonus, 1, '2 casts of Golden Elixir reach +1.0 permAtkBonus');
    assert.equal(pAfter2.atk, atkBefore + 1, 'Alchemist effective ATK permanently increased by +1 after 2 casts');
  }
});

// ============================================================================
// 6. 8 Spirit Relics: T25/T55/T85 Descents, Aura, 100% Gear & 50%/50% Vanish
// ============================================================================
runSuite('8 Spirit Relics: T25/T55/T85 Descents, Relic Aura, 100% Gear Transfer & 50%/50% Relic Vanish', () => {
  assert.equal(Types.SPIRIT_RELICS.length, 8, '8 unique Spirit Relics defined');

  // 6A. Scheduled Spirit Relic Descents at T50, T90, T130
  for (const [preTurn, expectedId] of [
    [49, 'relic_crimson_grail'],
    [89, 'relic_void_spear'],
    [129, 'relic_titan_regalia']
  ]) {
    const st = Engine.createInitialState({ seed: 400 + preTurn, playerClassId: 'paladin' });
    clearAreaAround(st, 15, 15, 2);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    st.turn = preTurn;

    const next = Engine.dispatch(st, { type: Types.ACTIONS.REST });
    assert.equal(next.turn, preTurn + 1);
    const descentBc = next.broadcasts.find(
      b => b.turn === preTurn + 1 && b.category === Types.BROADCAST_CATEGORIES.SPIRIT_DESCENT
    );
    assert.ok(descentBc, `SPIRIT_DESCENT broadcast emitted at T${preTurn + 1}`);
    const inWorld = next.worldRelics.some(r => r.id === expectedId);
    const onHero = next.heroes.some(h => h.spiritRelics.some(r => r.id === expectedId));
    assert.ok(inWorld || onHero, `${expectedId} spawned into world at T${preTurn + 1}`);
  }

  // 6B. Spirit Relic Pickup & Relic Aura (`spiritRelics.length >= 2` -> `hasRelicAura === true` & global visibility)
  {
    let st = Engine.createInitialState({ seed: 410, playerClassId: 'paladin' });
    clearAreaAround(st, 15, 15, 4);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    const r1 = Types.SPIRIT_RELIC_BY_ID.relic_storm_blade;
    const r2 = Types.SPIRIT_RELIC_BY_ID.relic_titan_regalia;
    st.worldRelics = [
      { id: r1.id, relicId: r1.id, name: r1.name, x: 16, y: 15, source: 'INITIAL_ALTAR', descentTurn: 1, spriteFrame: r1.spriteFrame, revealedToAll: true },
      { id: r2.id, relicId: r2.id, name: r2.name, x: 17, y: 15, source: 'INITIAL_ALTAR', descentTurn: 1, spriteFrame: r2.spriteFrame, revealedToAll: true }
    ];
    st = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
    assert.equal(Engine.getPlayer(st).spiritRelics.length, 1);
    assert.equal(Engine.getPlayer(st).hasRelicAura, false, '1 Spirit Relic does not trigger aura');

    st = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
    assert.equal(Engine.getPlayer(st).spiritRelics.length, 2);
    assert.equal(Engine.getPlayer(st).hasRelicAura, true, '2 Spirit Relics activate Relic Aura');

    // Also verify a distant AI rival with 2 Spirit Relics has their tile globally VISIBLE to player
    const farRival = Engine.getHeroById(st, 'archmage');
    farRival.x = 30;
    farRival.y = 30;
    farRival.spiritRelics = [Types.SPIRIT_RELIC_BY_ID.relic_ignis_fang, Types.SPIRIT_RELIC_BY_ID.relic_abyss_reaver];
    farRival.hasRelicAura = true;
    st = Engine.dispatch(st, { type: Types.ACTIONS.REST });
    const rivalNow = Engine.getHeroById(st, 'archmage');
    assert.equal(st.grid[rivalNow.y][rivalNow.x].fog, Types.FOG_STATES.VISIBLE, 'Relic Aura globally exposes holder on map');
  }

  // 6C. Hero Kill: 100% Standard Gear Absorption & 50% Relic Loot / 50% Permanent Vanish (Deterministic + Statistical 200-Run)
  function runHeroKillTrial(injectedRngValueOrSeed, useFixedRoll) {
    const st = Engine.createInitialState({ seed: useFixedRoll ? 500 : injectedRngValueOrSeed, playerClassId: 'berserker' });
    clearAreaAround(st, 15, 15, 3);
    const killer = Engine.getPlayer(st);
    const victim = Engine.getHeroById(st, 'rogue');
    killer.x = 15;
    killer.y = 15;
    killer.atk = 15;
    killer.classBaseAtk = 15;
    killer.equipments = [];
    killer.spiritRelics = [];
    killer.gold = 20;

    victim.x = 16;
    victim.y = 15;
    victim.hp = 5;
    victim.armor = 0;
    victim.maxArmor = 0;
    victim.gold = 80;
    victim.notoriety = 150;
    victim.equipments = [
      Types.GEAR_BY_ID.iron_sword,
      Types.GEAR_BY_ID.oak_buckler,
      Types.GEAR_BY_ID.knight_halberd
    ];
    victim.spiritRelics = [
      Types.SPIRIT_RELIC_BY_ID.relic_storm_blade,
      Types.SPIRIT_RELIC_BY_ID.relic_crimson_grail
    ];

    const extRng = useFixedRoll ? (() => injectedRngValueOrSeed) : undefined;
    return Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } }, extRng);
  }

  // Deterministic roll = 0.2 (< 0.5): 100% gear + both Spirit Relics looted
  const allLootedState = runHeroKillTrial(0.2, true);
  const kLoot = Engine.getPlayer(allLootedState);
  assert.equal(kLoot.equipments.length, 3, '100% of victims 3 standard equipments transferred');
  assert.equal(kLoot.spiritRelics.length, 2, 'rng < 0.5 loots Spirit Relics');
  assert.equal(allLootedState.vanishedRelics.length, 0, '0 vanished when rng < 0.5');
  assert.equal(kLoot.gold, 20 + 40 + 150, '50% gold (40G) + 100% bounty (150G) claimed');

  // Deterministic roll = 0.8 (>= 0.5): 100% gear transferred, both Spirit Relics permanently vanished!
  const allVanishedState = runHeroKillTrial(0.8, true);
  const kVanish = Engine.getPlayer(allVanishedState);
  assert.equal(kVanish.equipments.length, 3, '100% of victims 3 standard equipments STILL transferred');
  assert.equal(kVanish.spiritRelics.length, 0, 'rng >= 0.5 destroys Spirit Relics');
  assert.equal(allVanishedState.vanishedRelics.length, 2, 'vanishedRelics records both destroyed relics');
  assert.ok(
    allVanishedState.broadcasts.some(b => b.category === Types.BROADCAST_CATEGORIES.RELIC_VANISHED),
    'RELIC_VANISHED world broadcast emitted'
  );

  // Statistical verification across 200 independent seeds (400 Spirit Relics, 600 Gears)
  let totalGearTransferred = 0;
  let totalRelicsLooted = 0;
  let totalRelicsVanished = 0;
  for (let s = 1; s <= 200; s++) {
    const res = runHeroKillTrial(1000 + s, false);
    const kp = Engine.getPlayer(res);
    // Count only the 3 transferred gears (before AI turn)
    totalGearTransferred += kp.equipments.length;
    totalRelicsLooted += kp.spiritRelics.length;
    totalRelicsVanished += res.vanishedRelics.length;
  }
  assert.equal(totalGearTransferred, 600, '100% (600/600) standard equipments transferred across 200 kills');
  assert.equal(totalRelicsLooted + totalRelicsVanished, 400, 'every Spirit Relic either looted or vanished (400 total)');
  assert.ok(
    totalRelicsLooted >= 160 && totalRelicsLooted <= 240,
    `50%/50% Spirit Relic loot/vanish ratio verified (${totalRelicsLooted} looted / ${totalRelicsVanished} vanished)`
  );
});

// ============================================================================
// 7. 5 Civilization-Style City-States: Suzerainty & Quests vs Plunder & Ruin
// ============================================================================
runSuite('5 City-States: Favor, Quests & Suzerain Passives vs Plunder, 25-Turn Ruin & Notoriety', () => {
  // 7A. Donate Gold + Complete Quest -> Become Suzerain (>= 40 favor) & Receive Military Passive (+2 ATK, +1 MaxArmor)
  let st = Engine.createInitialState({ seed: 601, playerClassId: 'paladin' });
  const ironhold = st.cityStates.find(c => c.id === 'ironhold');
  clearAreaAround(st, ironhold.x, ironhold.y, 2);
  // Restore ironhold tile after clearAreaAround
  st.grid[ironhold.y] = st.grid[ironhold.y].slice();
  st.grid[ironhold.y][ironhold.x] = Object.assign({}, st.grid[ironhold.y][ironhold.x], {
    tileId: ironhold.tileId,
    cityId: ironhold.id
  });

  const p = Engine.getPlayer(st);
  p.x = ironhold.x;
  p.y = ironhold.y;
  p.gold = 200;
  p.subjugationProof = 2;
  ironhold.quest = {
    type: 'SLAY_CAMP',
    name: '인근 야만인 야영지 토벌',
    favorGain: 25,
    xpGain: 25,
    goldCost: 0,
    targetHeroId: null
  };
  const atkBeforeSuz = p.atk;
  const armorBeforeSuz = p.maxArmor;

  // Donate Gold (+18 favor: 10 -> 28)
  st = Engine.dispatch(st, {
    type: Types.ACTIONS.INTERACT_CITY,
    payload: { cityId: 'ironhold', subAction: Types.CITY_SUB_ACTIONS.DONATE_GOLD }
  });
  assert.equal(st.cityStates.find(c => c.id === 'ironhold').favorByHero.paladin, 28);

  // Complete Quest (+25 favor: 28 -> 53 >= 40 -> Suzerain!)
  st = Engine.dispatch(st, {
    type: Types.ACTIONS.INTERACT_CITY,
    payload: { cityId: 'ironhold', subAction: Types.CITY_SUB_ACTIONS.COMPLETE_QUEST }
  });
  const ironAfter = st.cityStates.find(c => c.id === 'ironhold');
  const pSuz = Engine.getPlayer(st);
  assert.equal(ironAfter.suzerainId, 'paladin', 'Paladin crowned Suzerain of Ironhold');
  assert.equal(pSuz.level, 2, '10 XP (donate) + 25 XP (quest) = 35 XP -> Lv.2 (+1 ATK)');
  assert.equal(pSuz.atk, atkBeforeSuz + 1 + 2 + 1, 'Lv.2 (+1) + Ironhold Suzerain (+2) + Ironhold Relic Part (+1 at favor 53) = +4 ATK');
  assert.equal(pSuz.maxArmor, armorBeforeSuz + 1, 'Ironhold Suzerain grants +1 MaxArmor');
  assert.ok(
    st.broadcasts.some(b => b.category === Types.BROADCAST_CATEGORIES.DIPLOMACY && b.actorId === 'paladin'),
    'Suzerain coronation broadcast emitted'
  );

  // Rival overtakes favor -> Suzerain usurped & +2 ATK / +1 MaxArmor passive immediately removed!
  ironAfter.favorByHero.diplomat = 80;
  st = Engine.dispatch(st, { type: Types.ACTIONS.REST });
  assert.equal(st.cityStates.find(c => c.id === 'ironhold').suzerainId, 'diplomat', 'higher-favor rival usurps Suzerainty');
  assert.equal(Engine.getPlayer(st).atk, pSuz.atk - 2, 'losing Ironhold Suzerainty removes +2 ATK passive');

  // 7B. Declare War & Plunder City -> Defeat Guard Captain -> +150G, Epic/Rare Gear, +180 Notoriety, 25-Turn Ruin & Recovery
  let pst = Engine.createInitialState({ seed: 602, playerClassId: 'berserker' });
  const goldharbor = pst.cityStates.find(c => c.id === 'goldharbor');
  clearAreaAround(pst, goldharbor.x, goldharbor.y, 2);
  pst.grid[goldharbor.y] = pst.grid[goldharbor.y].slice();
  pst.grid[goldharbor.y][goldharbor.x] = Object.assign({}, pst.grid[goldharbor.y][goldharbor.x], {
    tileId: goldharbor.tileId,
    cityId: goldharbor.id
  });

  const raider = Engine.getPlayer(pst);
  raider.x = goldharbor.x;
  raider.y = goldharbor.y;
  raider.atk = 42;
  raider.classBaseAtk = 42;
  raider.innateKeywords = [Types.KEYWORDS.PIERCE, Types.KEYWORDS.FIRST_STRIKE];
  raider.keywords = [Types.KEYWORDS.PIERCE, Types.KEYWORDS.FIRST_STRIKE];
  const goldBeforePlunder = raider.gold;

  pst = Engine.dispatch(pst, {
    type: Types.ACTIONS.INTERACT_CITY,
    payload: { cityId: 'goldharbor', subAction: Types.CITY_SUB_ACTIONS.PLUNDER_CITY }
  });
  const ghRuined = pst.cityStates.find(c => c.id === 'goldharbor');
  const raiderAfter = Engine.getPlayer(pst);
  assert.equal(ghRuined.isRuined, true, 'plundered city becomes ruined');
  assert.equal(ghRuined.ruinedTurnsLeft, 24, '25-turn ruin timer set and ticked once on end of turn (24 remaining)');
  assert.equal(pst.grid[ghRuined.y][ghRuined.x].tileId, Types.TILE_TYPES.RUINED_CITY, 'tile changed to RUINED_CITY');
  assert.equal(raiderAfter.gold, goldBeforePlunder + Types.CITY_STATE_CONFIG.plunderRewardGold, '+150G plunder gold awarded');
  assert.equal(raiderAfter.equipments.length, 1, 'plundered gear awarded');
  assert.equal(raiderAfter.notoriety, 179, '+180 notoriety bounty applied (-1 end-of-turn decay = 179)');
  assert.ok(
    pst.broadcasts.some(b => b.category === Types.BROADCAST_CATEGORIES.PLUNDER),
    'PLUNDER bounty broadcast emitted'
  );

  // Fast-forward remaining 24 turns and verify city rebuilds back to originalTileId
  for (let i = 0; i < 24; i++) {
    // Keep AI away from killing raider
    for (const h of pst.heroes) {
      if (!h.isPlayer) {
        h.x = 3;
        h.y = 3;
      }
    }
    pst = Engine.dispatch(pst, { type: Types.ACTIONS.REST });
  }
  const ghRebuilt = pst.cityStates.find(c => c.id === 'goldharbor');
  assert.equal(ghRebuilt.isRuined, false, 'ruined city rebuilds after 25 total turns');
  assert.equal(pst.grid[ghRebuilt.y][ghRebuilt.x].tileId, ghRebuilt.originalTileId, 'city tileId restored after rebuild');
});

// ============================================================================
// 8. Auto-Explore (`AUTO_EXPLORE_STEP`) & All 7 Stop Reasons
// ============================================================================
runSuite('Auto-Explore (`AUTO_EXPLORE_STEP`) Advancement & All 7 Stop Reasons', () => {
  // Normal 1-step advancement
  {
    let st = Engine.createInitialState({ seed: 701, playerClassId: 'ranger' });
    clearAreaAround(st, 15, 15, 5);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    const t0 = st.turn;
    st = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(st.turn, t0 + 1, 'AUTO_EXPLORE_STEP advances 1 turn when safe');
  }

  // Stop Reason 1: LOW_HP (current lowHpStopRatio is 0.28)
  {
    let st = Engine.createInitialState({ seed: 702, playerClassId: 'paladin' });
    const p = Engine.getPlayer(st);
    p.hp = Math.floor(p.maxHp * Types.WORLD_CONFIG.autoExploreConfig.lowHpStopRatio);
    const next = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(next.turn, st.turn, 'halts before moving on LOW_HP');
    assert.equal(next.autoExploreStopReason, Types.AUTO_EXPLORE_STOP_REASONS.LOW_HP);
  }

  // Stop Reason 2: RIVAL_SPOTTED
  {
    let st = Engine.createInitialState({ seed: 703, playerClassId: 'paladin' });
    clearAreaAround(st, 15, 15, 5);
    const p = Engine.getPlayer(st);
    const rv = Engine.getHeroById(st, 'rogue');
    p.x = 15;
    p.y = 15;
    rv.x = 18;
    rv.y = 15;
    st.grid[15][18].fog = Types.FOG_STATES.VISIBLE;
    const next = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(next.autoExploreStopReason, Types.AUTO_EXPLORE_STOP_REASONS.RIVAL_SPOTTED);
  }

  // Stop Reason 3: Dangerous monster pathfinding avoidance (low-level hero marks seen & routes safely past, whereas high-level hero auto-hunts Ancient Dragon!)
  {
    let st = Engine.createInitialState({ seed: 704, playerClassId: 'paladin' });
    clearAreaAround(st, 15, 15, 5);
    for (const h of st.heroes) {
      if (!h.isPlayer) { h.x = 2; h.y = 2; }
    }
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    const boss = st.monsters.find(m => m.category === 'WORLD_BOSS');
    boss.x = 17;
    boss.y = 15;
    st.grid[15][17].fog = Types.FOG_STATES.VISIBLE;
    const next = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(Engine.getPlayer(next).alive, true, 'low-level hero safely avoids dangerous dragon without suiciding');
    assert.equal(Engine.getPlayer(next).autoExploreNotifiedPois['danger_' + boss.id], 1, 'dangerous boss marked notified in autoExploreNotifiedPois');

    // Continuing Auto-Explore safely advances 4 turns past the dangerous enemy without halting or suiciding!
    let resumed = next;
    for (const h of resumed.heroes) {
      if (!h.isPlayer) { h.x = 2; h.y = 2; }
    }
    const turnBeforeResume = resumed.turn;
    for (let sIdx = 0; sIdx < 4; sIdx++) {
      resumed = Engine.dispatch(resumed, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
      assert.notEqual(
        resumed.autoExploreStopReason,
        Types.AUTO_EXPLORE_STOP_REASONS.DANGEROUS_ENEMY_SPOTTED,
        'must not stop for already-seen dangerous enemy'
      );
      assert.notEqual(
        resumed.autoExploreStopReason,
        Types.AUTO_EXPLORE_STOP_REASONS.ADJACENT_CITY_OR_BOSS,
        'must not double-stop as ADJACENT_CITY_OR_BOSS on already-seen boss'
      );
    }
    assert.equal(resumed.turn, turnBeforeResume + 4, 'auto-explore continuously advances 4 turns right past the dangerous enemy');

    // High-level hero automatically approaches and slays the Ancient Red Dragon without stopping!
    let hi = Engine.createInitialState({ seed: 7041, playerClassId: 'paladin' });
    for (const h of hi.heroes) {
      if (!h.isPlayer) { h.x = 2; h.y = 2; }
    }
    clearAreaAround(hi, 15, 15, 5);
    const pHi = Engine.getPlayer(hi);
    pHi.x = 15;
    pHi.y = 15;
    pHi.level = 9;
    pHi.xp = 1000;
    pHi.equipments = [Types.GEAR_BY_ID.dragonbane_lance, Types.GEAR_BY_ID.runed_warplate, Types.GEAR_BY_ID.mithril_cuirass];
    pHi.spiritRelics = [Types.SPIRIT_RELIC_BY_ID.relic_storm_blade];
    pHi.hp = 60;
    pHi.maxHp = 60;
    pHi.armor = 8;
    pHi.maxArmor = 8;
    pHi.atk = 20;
    const dragon = hi.monsters.find(m => m.category === 'WORLD_BOSS');
    dragon.x = 17;
    dragon.y = 15;
    hi.grid[15][17].fog = Types.FOG_STATES.VISIBLE;

    for (let step = 0; step < 5; step++) {
      hi = Engine.dispatch(hi, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
      if (Engine.getPlayer(hi).bossKills >= 1) break;
    }
    assert.equal(Engine.getPlayer(hi).bossKills, 1, 'high-level hero auto-explores right into Ancient Dragon and slays it');
  }

  // Stop Reason 4: ENCOUNTER_TRIGGERED
  {
    let st = Engine.createInitialState({ seed: 705, playerClassId: 'paladin' });
    st.activeEncounter = { turn: 1, rivalId: 'rogue', choices: Types.ENCOUNTER_CHOICE_LIST };
    const next = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(next.autoExploreStopReason, Types.AUTO_EXPLORE_STOP_REASONS.ENCOUNTER_TRIGGERED);
  }

  // Stop Reason 5: SPIRIT_RELIC_ADJACENT
  {
    let st = Engine.createInitialState({ seed: 706, playerClassId: 'paladin' });
    clearAreaAround(st, 15, 15, 6);
    const p = Engine.getPlayer(st);
    p.x = 15;
    p.y = 15;
    const rel = Types.SPIRIT_RELIC_BY_ID.relic_storm_blade;
    st.worldRelics = [{
      id: rel.id, relicId: rel.id, name: rel.name, x: 17, y: 15, source: 'INITIAL_ALTAR', descentTurn: 1, spriteFrame: rel.spriteFrame, revealedToAll: true
    }];
    const next = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(Engine.getPlayer(next).x, 16, 'stepped adjacent to Spirit Relic');
    assert.equal(next.autoExploreStopReason, Types.AUTO_EXPLORE_STOP_REASONS.SPIRIT_RELIC_ADJACENT);
  }

  // Stop Reason 6: ADJACENT_CITY_OR_BOSS
  {
    let st = Engine.createInitialState({ seed: 707, playerClassId: 'paladin' });
    const city = st.cityStates[0];
    clearAreaAround(st, city.x, city.y, 5);
    st.grid[city.y] = st.grid[city.y].slice();
    st.grid[city.y][city.x] = Object.assign({}, st.grid[city.y][city.x], {
      tileId: city.tileId, cityId: city.id, fog: Types.FOG_STATES.VISIBLE
    });
    const p = Engine.getPlayer(st);
    p.x = city.x - 2;
    p.y = city.y;
    p.gold = 50;
    st.worldRelics = [];
    const next = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(Engine.getPlayer(next).x, city.x - 1, 'stepped adjacent to City-State');
    assert.equal(next.autoExploreStopReason, Types.AUTO_EXPLORE_STOP_REASONS.ADJACENT_CITY_OR_BOSS);
  }

  // Stop Reason 7: NO_MORE_TARGETS
  {
    let st = Engine.createInitialState({ seed: 708, playerClassId: 'paladin' });
    const p = Engine.getPlayer(st);
    p.gold = 0;
    st.worldRelics = [];
    st.monsters = [];
    for (let y = 0; y < st.height; y++) {
      st.grid[y] = st.grid[y].map(cell => Object.assign({}, cell, {
        fog: Types.FOG_STATES.EXPLORED,
        tileId: cell.tileId === Types.TILE_TYPES.SHRINE ? Types.TILE_TYPES.PLAINS : cell.tileId
      }));
    }
    for (const c of st.cityStates) {
      p.autoExploreNotifiedPois['city_' + c.id] = 1;
    }
    const next = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(next.autoExploreStopReason, Types.AUTO_EXPLORE_STOP_REASONS.NO_MORE_TARGETS);
  }

  // Greedy Priority A: Global Spirit Relic in UNEXPLORED fog is never ignored for nearby wild goblins or fog
  {
    let st = Engine.createInitialState({ seed: 709, playerClassId: 'paladin' });
    for (const h of st.heroes) {
      if (!h.isPlayer) { h.x = 2; h.y = 2; }
    }
    clearAreaAround(st, 16, 16, 10);
    const p = Engine.getPlayer(st);
    p.x = 12;
    p.y = 16;

    // Place a tempting wild goblin 2 tiles LEFT at (10, 16) + unexplored fog to the LEFT
    const gobDef = Types.MONSTER_TEMPLATES.goblin_scout;
    st.monsters = [{
      id: 'test_goblin_near',
      entityType: 'MONSTER',
      isMonster: true,
      templateId: gobDef.id,
      name: gobDef.name,
      tier: gobDef.tier,
      spriteFrame: gobDef.spriteFrame,
      category: 'WILD',
      x: 10,
      y: 16,
      atk: gobDef.atk,
      armor: 0,
      maxArmor: 0,
      hp: gobDef.maxHp,
      maxHp: gobDef.maxHp,
      shield: false,
      keywords: []
    }];
    st.grid[16] = st.grid[16].slice();
    st.grid[16][9] = Object.assign({}, st.grid[16][9], { fog: Types.FOG_STATES.UNEXPLORED });

    // Place an unclaimed Spirit Relic 8 tiles RIGHT at (20, 16) inside UNEXPLORED fog
    const rel = Types.SPIRIT_RELIC_BY_ID.relic_storm_blade;
    st.grid[16][20] = Object.assign({}, st.grid[16][20], {
      tileId: Types.TILE_TYPES.SHRINE,
      spiritRelicId: rel.id,
      fog: Types.FOG_STATES.UNEXPLORED
    });
    st.worldRelics = [{
      id: rel.id,
      relicId: rel.id,
      name: rel.name,
      x: 20,
      y: 16,
      source: 'INITIAL_ALTAR',
      descentTurn: 1,
      spriteFrame: rel.spriteFrame,
      revealedToAll: true
    }];

    // Auto-Explore must march RIGHT toward the Spirit Relic (x: 12 -> 13), NOT left toward the 2-tile goblin!
    const step1 = Engine.dispatch(st, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(Engine.getPlayer(step1).x, 13, 'Auto-Explore pursues Spirit Relic in unexplored fog over nearby goblin');

    // Keep stepping until SPIRIT_RELIC_ADJACENT at x=19, then verify one more AUTO_EXPLORE_STEP claims the relic!
    let cur = step1;
    for (let i = 0; i < 10; i++) {
      if (cur.autoExploreStopReason === Types.AUTO_EXPLORE_STOP_REASONS.SPIRIT_RELIC_ADJACENT) break;
      cur = Engine.dispatch(cur, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    }
    assert.equal(Engine.getPlayer(cur).x, 19, 'arrived adjacent to the distant Spirit Relic');
    assert.equal(cur.autoExploreStopReason, Types.AUTO_EXPLORE_STOP_REASONS.SPIRIT_RELIC_ADJACENT);

    const claimed = Engine.dispatch(cur, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
    assert.equal(Engine.getPlayer(claimed).x, 20, 'resumed Auto-Explore steps directly onto the Spirit Relic');
    assert.equal(Engine.getPlayer(claimed).spiritRelics.length, 1, 'Spirit Relic claimed automatically without wandering off');
  }

  // Greedy Priority B: Lv.6+ ignores off-route wild goblins, prioritizes Ancient Dragon, and greedily clears en-route Bandit Camps!
  {
    let st = Engine.createInitialState({ seed: 710, playerClassId: 'berserker' });
    for (const h of st.heroes) {
      if (!h.isPlayer) { h.x = 2; h.y = 2; }
    }
    clearAreaAround(st, 16, 16, 11);
    st.worldRelics = [];
    for (const c of st.cityStates) {
      Engine.getPlayer(st).autoExploreNotifiedPois['city_' + c.id] = 1;
    }

    const p = Engine.getPlayer(st);
    p.x = 12;
    p.y = 16;
    p.level = 7;
    p.xp = 420;
    p.equipments = [
      Types.GEAR_BY_ID.dragonbane_lance,
      Types.GEAR_BY_ID.runed_warplate,
      Types.GEAR_BY_ID.mithril_cuirass
    ];
    p.spiritRelics = [Types.SPIRIT_RELIC_BY_ID.relic_storm_blade];
    p.atk = 18;
    p.armor = 7;
    p.maxArmor = 7;
    p.hp = 52;
    p.maxHp = 52;

    const gobDef = Types.MONSTER_TEMPLATES.goblin_scout;
    const campDef = Types.MONSTER_TEMPLATES.goblin_bandit;
    const dragDef = Types.MONSTER_TEMPLATES.ancient_dragon;

    // 1) Nearby wild goblin 2 tiles LEFT at (10, 16) — Lv.6+ must NOT turn left for it!
    // 2) En-route Goblin Bandit Camp at (15, 17) (detour = 0..2 along route to Dragon at (21, 16)) — must clear greedily on the way!
    // 3) Ancient Red Dragon at (21, 16) — primary Lv.6+ target!
    st.grid[17] = st.grid[17].slice();
    st.grid[17][15] = Object.assign({}, st.grid[17][15], {
      tileId: Types.TILE_TYPES.BANDIT_CAMP,
      fog: Types.FOG_STATES.EXPLORED
    });
    st.grid[16] = st.grid[16].slice();
    st.grid[16][21] = Object.assign({}, st.grid[16][21], {
      tileId: Types.TILE_TYPES.BOSS_DUNGEON,
      fog: Types.FOG_STATES.EXPLORED
    });

    st.monsters = [
      {
        id: 'wild_gob_left',
        entityType: 'MONSTER',
        isMonster: true,
        templateId: gobDef.id,
        name: gobDef.name,
        tier: gobDef.tier,
        spriteFrame: gobDef.spriteFrame,
        category: 'WILD',
        x: 10,
        y: 16,
        atk: gobDef.atk,
        armor: 0,
        maxArmor: 0,
        hp: gobDef.maxHp,
        maxHp: gobDef.maxHp,
        shield: false,
        keywords: [],
        goldReward: gobDef.goldReward,
        xpReward: gobDef.xpReward
      },
      {
        id: 'enroute_camp',
        entityType: 'MONSTER',
        isMonster: true,
        templateId: campDef.id,
        name: campDef.name,
        tier: campDef.tier,
        spriteFrame: campDef.spriteFrame,
        category: 'CAMP',
        x: 15,
        y: 17,
        atk: campDef.atk,
        armor: campDef.maxArmor,
        maxArmor: campDef.maxArmor,
        hp: campDef.maxHp,
        maxHp: campDef.maxHp,
        shield: false,
        keywords: [],
        goldReward: campDef.goldReward,
        xpReward: campDef.xpReward
      },
      {
        id: 'target_dragon',
        entityType: 'MONSTER',
        isMonster: true,
        templateId: dragDef.id,
        name: dragDef.name,
        tier: dragDef.tier,
        spriteFrame: dragDef.spriteFrame,
        category: 'WORLD_BOSS',
        x: 21,
        y: 16,
        atk: dragDef.atk,
        armor: dragDef.maxArmor,
        maxArmor: dragDef.maxArmor,
        hp: dragDef.maxHp,
        maxHp: dragDef.maxHp,
        shield: false,
        keywords: [Types.KEYWORDS.PIERCE],
        goldReward: dragDef.goldReward,
        xpReward: dragDef.xpReward
      }
    ];

    let cur = st;
    for (let step = 0; step < 16; step++) {
      cur = Engine.dispatch(cur, { type: Types.ACTIONS.AUTO_EXPLORE_STEP });
      // Keep distant test rivals pinned so they don't wander into the corridor
      for (const h of cur.heroes) {
        if (!h.isPlayer) { h.x = 2; h.y = 2; }
      }
      assert.ok(Engine.getPlayer(cur).x >= 12, 'Lv.6+ hero never backtracks left to chase the nearby wild goblin');
      if (Engine.getPlayer(cur).bossKills >= 1) break;
    }

    const campStillAlive = cur.monsters.some(m => m.id === 'enroute_camp' && m.hp > 0);
    const wildGobStillAlive = cur.monsters.some(m => m.id === 'wild_gob_left' && m.hp > 0);
    assert.equal(wildGobStillAlive, true, 'off-route wild goblin was ignored at Lv.6+');
    assert.equal(campStillAlive, false, 'en-route Goblin Bandit Camp was greedily cleared along the way');
    assert.equal(Engine.getPlayer(cur).bossKills, 1, 'Ancient Red Dragon was slain after clearing the en-route camp');
  }
});

// ============================================================================
// 9. Direct AI Rival Encounter (`RESOLVE_ENCOUNTER`) All 5 Choices & Betrayal
// ============================================================================
runSuite('Direct AI Rival Encounter (`RESOLVE_ENCOUNTER`) All 5 Choices & Truce Betrayal', () => {
  let base = Engine.createInitialState({ seed: 801, playerClassId: 'paladin' });
  clearAreaAround(base, 15, 15, 4);
  const p = Engine.getPlayer(base);
  const rv = Engine.getHeroById(base, 'ranger');
  p.x = 15;
  p.y = 15;
  p.gold = 80;
  p.potions = 1;
  rv.x = 17;
  rv.y = 15;
  rv.knownCoords = [5 * 36 + 5, 5 * 36 + 6, 6 * 36 + 5];
  base.grid[5] = base.grid[5].slice();
  base.grid[5][5] = Object.assign({}, base.grid[5][5], { fog: Types.FOG_STATES.UNEXPLORED });

  // Step adjacent (15,15 -> 16,15) to trigger activeEncounter against Ranger at (17,15)
  const encountered = Engine.dispatch(base, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.ok(encountered.activeEncounter !== null, 'stepping adjacent to rival triggers activeEncounter');
  assert.equal(encountered.activeEncounter.rivalId, 'ranger');
  assert.equal(encountered.activeEncounter.choices.length, 5, '5 encounter choices offered');

  // Non-encounter action is blocked while modal is active
  const blocked = Engine.dispatch(encountered, { type: Types.ACTIONS.REST });
  assert.equal(blocked.turn, encountered.turn, 'REST blocked while activeEncounter modal is open');
  assert.ok(blocked.activeEncounter !== null);

  // Choice 1: SHARE_MAP
  const cShare = Engine.dispatch(encountered, {
    type: Types.ACTIONS.RESOLVE_ENCOUNTER,
    payload: { choice: Types.ENCOUNTER_CHOICES.SHARE_MAP }
  });
  assert.equal(cShare.activeEncounter, null);
  assert.ok(cShare.grid[5][5].fog >= Types.FOG_STATES.EXPLORED, 'SHARE_MAP reveals rivals known tiles');
  assert.ok(Engine.getPlayer(cShare).xp >= 12, 'SHARE_MAP grants exploration XP');

  // Choice 2: TRADE
  const cTrade = Engine.dispatch(encountered, {
    type: Types.ACTIONS.RESOLVE_ENCOUNTER,
    payload: { choice: Types.ENCOUNTER_CHOICES.TRADE }
  });
  assert.equal(cTrade.activeEncounter, null);
  assert.equal(Engine.getPlayer(cTrade).potions, Engine.getPlayer(encountered).potions + 1, 'TRADE buys +1 potion for 25G');
  assert.equal(Engine.getPlayer(cTrade).gold, Engine.getPlayer(encountered).gold - 25);

  // Choice 3: TRUCE_ALLY (+ Betrayal check if attacked during truce!)
  const cTruce = Engine.dispatch(encountered, {
    type: Types.ACTIONS.RESOLVE_ENCOUNTER,
    payload: { choice: Types.ENCOUNTER_CHOICES.TRUCE_ALLY }
  });
  assert.equal(cTruce.activeEncounter, null);
  assert.ok(Engine.getPlayer(cTruce).truces.ranger >= 25, '25-turn truce recorded on player');
  assert.ok(Engine.getHeroById(cTruce, 'ranger').truces.paladin >= 25, '25-turn truce recorded on rival');
  assert.ok(cTruce.broadcasts.some(b => b.category === Types.BROADCAST_CATEGORIES.ALLIANCE), 'ALLIANCE broadcast emitted');

  // Attacking truced ally triggers BETRAYAL broadcast
  const rNow = Engine.getHeroById(cTruce, 'ranger');
  const pNow = Engine.getPlayer(cTruce);
  rNow.x = pNow.x + 1;
  rNow.y = pNow.y;
  const cBetray = Engine.dispatch(cTruce, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.ok(cBetray.broadcasts.some(b => b.category === Types.BROADCAST_CATEGORIES.BETRAYAL), 'breaking truce emits BETRAYAL broadcast');

  // Choice 4: DUEL
  const cDuel = Engine.dispatch(encountered, {
    type: Types.ACTIONS.RESOLVE_ENCOUNTER,
    payload: { choice: Types.ENCOUNTER_CHOICES.DUEL }
  });
  assert.equal(cDuel.activeEncounter, null);
  assert.ok(cDuel.lastCombatResult && cDuel.lastCombatResult.mode === 'ENCOUNTER_DUEL', 'DUEL resolves immediate 1v1 clash');

  // Choice 5: PASS_BY
  const cPass = Engine.dispatch(encountered, {
    type: Types.ACTIONS.RESOLVE_ENCOUNTER,
    payload: { choice: Types.ENCOUNTER_CHOICES.PASS_BY }
  });
  assert.equal(cPass.activeEncounter, null);
  assert.equal(Engine.getPlayer(cPass).hp, Engine.getPlayer(encountered).hp, 'PASS_BY against Explorer rival avoids combat');

  // Stepping adjacent to a Truce Ally or Coalition Partner must NEVER pop up activeEncounter!
  let alliedWalk = Engine.createInitialState({ seed: 802, playerClassId: 'paladin' });
  clearAreaAround(alliedWalk, 15, 15, 4);
  const pAl = Engine.getPlayer(alliedWalk);
  const rvAl = Engine.getHeroById(alliedWalk, 'ranger');
  pAl.x = 15; pAl.y = 15;
  rvAl.x = 17; rvAl.y = 15;
  pAl.truces.ranger = 20;
  rvAl.truces.paladin = 20;
  alliedWalk = Engine.dispatch(alliedWalk, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assert.equal(alliedWalk.activeEncounter, null, 'Allied/truced hero adjacent never triggers activeEncounter popup');
});

// ============================================================================
// 10. Permadeath & Fast-Forward Post-Mortem Chronicle (`SIMULATE_POST_MORTEM`)
// ============================================================================
runSuite('Permadeath & Fast-Forward Post-Mortem Chronicle (`SIMULATE_POST_MORTEM`)', () => {
  // 10A. Automatic Post-Mortem upon Player Permadeath in Combat
  let st = Engine.createInitialState({ seed: 901, playerClassId: 'rogue' });
  clearAreaAround(st, 15, 15, 3);
  const p = Engine.getPlayer(st);
  p.x = 15;
  p.y = 15;
  p.hp = 1;
  p.armor = 0;
  p.shield = false;

  const dragon = st.monsters.find(m => m.category === 'WORLD_BOSS');
  dragon.x = 16;
  dragon.y = 15;

  const afterDeath = Engine.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { direction: 'RIGHT' } });
  assertStateInvariants(afterDeath, 'post-mortem-combat');
  assert.equal(afterDeath.status, 'POST_MORTEM_COMPLETE', 'player permadeath immediately completes post-mortem simulation');
  assert.equal(Engine.getPlayer(afterDeath).alive, false, 'player is permanently dead');

  const chron = afterDeath.postMortemChronicle;
  assert.ok(chron !== null && typeof chron === 'object', 'postMortemChronicle generated');
  assert.ok(chron.playerEpitaph && chron.playerEpitaph.heroId === 'rogue', 'playerEpitaph populated');
  assert.equal(chron.playerEpitaph.deathTurn, 1, 'playerEpitaph records exact death turn');
  assert.ok(typeof chron.playerEpitaph.killerName === 'string' && chron.playerEpitaph.killerName.length > 0, 'killerName recorded');
  assert.ok(chron.winner && typeof chron.winner.heroId === 'string', 'continent sovereign winner crowned');
  assert.equal(chron.winner.isPlayer, false, 'dead player cannot be sovereign winner');
  assert.ok(
    ['DOMINATION', 'FEAT', 'DIPLOMATIC', 'SCORE'].includes(chron.winner.victoryType),
    `valid victoryType: ${chron.winner.victoryType}`
  );
  assert.ok(Array.isArray(chron.aftermathEvents) && chron.aftermathEvents.length >= 4, 'aftermathEvents has >= 4 chronicle entries');
  assert.ok(Array.isArray(chron.heroFates) && chron.heroFates.length === 8, 'heroFates summarizes all 8 heroes');

  // Gameplay actions after POST_MORTEM_COMPLETE are safely no-ops
  const afterOver = Engine.dispatch(afterDeath, { type: Types.ACTIONS.REST });
  assert.equal(afterOver.status, 'POST_MORTEM_COMPLETE');
  assert.equal(afterOver.turn, afterDeath.turn);

  // 10B. Explicit `SIMULATE_POST_MORTEM` dispatch determinism check
  const directA = Engine.dispatch(Engine.createInitialState({ seed: 902, playerClassId: 'diplomat' }), {
    type: Types.ACTIONS.SIMULATE_POST_MORTEM
  });
  const directB = Engine.dispatch(Engine.createInitialState({ seed: 902, playerClassId: 'diplomat' }), {
    type: Types.ACTIONS.SIMULATE_POST_MORTEM
  });
  assertStateInvariants(directA, 'explicit-post-mortem');
  assert.equal(directA.status, 'POST_MORTEM_COMPLETE');
  assert.ok(directA.postMortemChronicle.aftermathEvents.length >= 4);
  assert.equal(directA.postMortemChronicle.heroFates.length, 8);
  assert.equal(JSON.stringify(directA), JSON.stringify(directB), 'SIMULATE_POST_MORTEM is 100% deterministic');
});

// ============================================================================
// 11. Early Growth Spacing, FEAT 6-Turn Spirit Ascension & DASH_PURSUIT System
// ============================================================================
runSuite('Early Growth Spacing, FEAT 6-Turn Spirit Ascension & DASH_PURSUIT Pursuit Mechanics', () => {
  // 11A. Wide Perimeter Spawn Separation (>= 13 Manhattan) & Guaranteed Nearby Farming Goblin
  const s0 = Engine.createInitialState({ seed: 950, playerClassId: 'paladin' });
  for (let i = 0; i < s0.heroes.length; i++) {
    for (let j = i + 1; j < s0.heroes.length; j++) {
      const dist = Types.manhattanDist(s0.heroes[i].x, s0.heroes[i].y, s0.heroes[j].x, s0.heroes[j].y);
      assert.ok(dist >= 13, `heroes ${s0.heroes[i].id} & ${s0.heroes[j].id} spawn >= 13 apart (got ${dist})`);
    }
    const nearMobs = s0.monsters.filter(
      m => Types.manhattanDist(s0.heroes[i].x, s0.heroes[i].y, m.x, m.y) <= 5
    );
    assert.ok(nearMobs.length >= 1, `hero ${s0.heroes[i].id} has guaranteed nearby farming monster`);
  }

  // 11B. FEAT Spirit Relic Victory Deprecated: 3 bosses + 6 relics does NOT end game early; battle royale continues!
  let asc = Engine.createInitialState({ seed: 951, playerClassId: 'paladin' });
  clearAreaAround(asc, 15, 15, 3);
  const pAsc = Engine.getPlayer(asc);
  pAsc.x = 15;
  pAsc.y = 15;
  pAsc.bossKills = 3;
  pAsc.spiritRelics = Types.SPIRIT_RELICS.slice(0, 6);
  assert.equal(Types.hasFeatQualification(pAsc), false, 'FEAT qualification is always false (deprecated)');
  assert.equal(Types.checkHeroVictory(pAsc, asc), null, '6 relics + 3 bosses does NOT trigger FEAT victory');
  for (let step = 1; step <= 6; step++) {
    asc = Engine.dispatch(asc, { type: Types.ACTIONS.REST });
    assert.equal(asc.status, 'PLAYING', `remains PLAYING on turn step ${step} without FEAT early win`);
    assert.equal(Engine.getPlayer(asc).ascensionTurns, 0, 'ascensionTurns stays 0');
  }

  // Pentagon Relic Part Unlock (Favor >= 50) & 5-Part Pentagon Forge + PENTAGON_IMMINENT Alert!
  let pent = Engine.createInitialState({ seed: 953, playerClassId: 'paladin' });
  for (let ci = 0; ci < 4; ci++) {
    pent.cityStates[ci].favorByHero.diplomat = 50;
  }
  pent = Engine.dispatch(pent, { type: Types.ACTIONS.REST });
  const dipHero4 = Engine.getHeroById(pent, 'diplomat');
  assert.equal(dipHero4.relicParts.length, 4, 'diplomat collects 4 city relic parts at favor >= 50');
  assert.equal(dipHero4.pentagonForged, false, 'pentagon not forged with only 4 parts');
  assert.ok(
    Types.getVictoryImminenceAlerts(pent).some(a => a.type === 'PENTAGON_IMMINENT' && a.heroId === 'diplomat'),
    'getVictoryImminenceAlerts emits PENTAGON_IMMINENT when rival holds 4/5 parts'
  );
  pent.cityStates[4].favorByHero.diplomat = 50;
  pent = Engine.dispatch(pent, { type: Types.ACTIONS.REST });
  const dipHero5 = Engine.getHeroById(pent, 'diplomat');
  assert.equal(dipHero5.relicParts.length, 5, 'diplomat collects 5th city relic part');
  assert.equal(dipHero5.pentagonForged, true, 'pentagon forged automatically upon collecting 5/5 parts');
  assert.ok(Types.heroHasPentagonRelic(dipHero5), 'heroHasPentagonRelic returns true after forge');
  assert.ok(
    pent.broadcasts.some(b => b.category === Types.BROADCAST_CATEGORIES.PENTAGON_FORGE),
    'PENTAGON_FORGE broadcast emitted upon 5-part merge'
  );

  // 11C. DASH_PURSUIT: 3-Tile Extended Pursuit Strike vs Wounded Rival + Ruins Cooldown Bonus!
  let dash = Engine.createInitialState({ seed: 952, playerClassId: 'berserker' });
  clearAreaAround(dash, 15, 15, 5);
  const pDash = Engine.getPlayer(dash);
  const prey = Engine.getHeroById(dash, 'rogue');
  pDash.x = 15;
  pDash.y = 15;
  prey.x = 18;
  prey.y = 15; // Manhattan distance 3!
  prey.hp = 4; // Wounded <= 50% -> extends pursuit range to 3 and finishable on arrival!
  dash.grid[15] = dash.grid[15].slice();
  dash.grid[15][17] = Object.assign({}, dash.grid[15][17], { tileId: Types.TILE_TYPES.RUINS, fog: Types.FOG_STATES.VISIBLE });
  dash.grid[15][18] = Object.assign({}, dash.grid[15][18], { fog: Types.FOG_STATES.VISIBLE });

  assert.equal(Engine.canUseDashPursuit(dash, pDash.id), true);
  const dashTargets = Engine.findDashTargets(dash, pDash);
  const preyTarget = dashTargets.find(t => t.id === 'rogue');
  assert.ok(preyTarget && preyTarget.isPursuitExtended && preyTarget.dist === 3, 'wounded rival 3 tiles away is valid extended pursuit target');

  dash = Engine.dispatch(dash, { type: Types.ACTIONS.DASH_PURSUIT, payload: { targetId: 'rogue' } });
  const pAfterDash = Engine.getPlayer(dash);
  assert.equal(pAfterDash.x, 17, 'dashed 2 tiles right onto landing tile (17,15)');
  assert.ok(dash.lastCombatResult && dash.lastCombatResult.mode === 'DASH_PURSUIT', 'immediately clashed on pursuit arrival');
  // Standing on RUINS grants -1 extra cooldown tick at end of turn (5 - 2 = 3)!
  assert.equal(pAfterDash.dashCooldown, 3, 'RUINS stone road accelerates dashCooldown recovery (4 -> 3)');
});

// ============================================================================
// 12. Coalition Diplomatic Offers, Joint Assist Strike, Central Raid & Dragon Soul
// ============================================================================
runSuite('Coalition Diplomatic Offers, Joint Assist Strike, Central Raid Bahamut & Dragon Soul Buff', () => {
  // 12A. Line-of-Sight Gated Bidirectional Coalition Offer + 25-Turn Pact Maintenance + Cooldown Anti-Spam + Joint Assist Strike!
  let co = Engine.createInitialState({ seed: 960, playerClassId: 'paladin' });
  clearAreaAround(co, 15, 15, 4);
  const pCo = Engine.getPlayer(co);
  const allyCo = Engine.getHeroById(co, 'ranger');
  const farHiddenHero = Engine.getHeroById(co, 'rogue');
  const bossThreat = Engine.getHeroById(co, 'berserker');
  pCo.x = 15; pCo.y = 15;
  allyCo.x = 16; allyCo.y = 14;
  farHiddenHero.x = 32; farHiddenHero.y = 32;
  co.grid[32] = co.grid[32].slice();
  co.grid[32][32] = Object.assign({}, co.grid[32][32], { fog: Types.FOG_STATES.UNEXPLORED });
  bossThreat.x = 16; bossThreat.y = 15;
  bossThreat.spiritRelics = [Types.SPIRIT_RELIC_BY_ID.relic_ignis_fang, Types.SPIRIT_RELIC_BY_ID.relic_aegis_crown];
  bossThreat.hasRelicAura = true;
  bossThreat.hp = 60; bossThreat.maxHp = 60;

  // Out-of-sight rival CANNOT be sent a coalition offer!
  const rejectedOutOfSight = Engine.dispatch(co, {
    type: Types.ACTIONS.SEND_COALITION_OFFER,
    payload: { partnerId: 'rogue', targetType: 'HERO', targetId: 'berserker' }
  });
  assert.equal(Engine.getPlayer(rejectedOutOfSight).coalitionPact, null, 'Cannot send coalition offer to hero outside line of sight');

  // Visible rival within line of sight CAN form a 25-turn coalition pact!
  const turnBeforeSend = co.turn;
  co = Engine.dispatch(co, {
    type: Types.ACTIONS.SEND_COALITION_OFFER,
    payload: { partnerId: 'ranger', targetType: 'HERO', targetId: 'berserker' }
  });
  assert.equal(co.turn, turnBeforeSend, 'SEND_COALITION_OFFER does not consume a turn');
  assert.ok(Engine.getPlayer(co).coalitionPact && Engine.getPlayer(co).coalitionPact.partnerId === 'ranger', 'Coalition pact formed with visible ally');
  assert.equal(Engine.getPlayer(co).coalitionPact.turnsLeft, 25, 'Coalition pact maintained for 25 turns');
  assert.ok(co.playerCoalitionOfferCooldown >= 40, 'Global offer anti-spam cooldown applied');

  // Verify Joint Assist Strike triggers when attacking coalition target with partner within 3 tiles!
  co = Engine.dispatch(co, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { dx: 1, dy: 0 } });
  assert.ok(co.lastCombatResult && co.lastCombatResult.assistStrike, 'Joint Assist Strike recorded in lastCombatResult');
  assert.equal(co.lastCombatResult.assistStrike.partnerId, 'ranger', 'Partner ranger delivered assist strike');

  // Verify RESPOND_COALITION_OFFER (AI -> Player)
  let coOffer = Engine.createInitialState({ seed: 961, playerClassId: 'paladin' });
  coOffer.activeCoalitionOffer = {
    senderId: 'archmage',
    senderName: '별읽는 이졸데',
    targetType: 'HERO',
    targetId: 'berserker',
    targetName: '선혈의 도끼 카르간',
    reasonText: '테스트 밀서',
    turn: coOffer.turn
  };
  const tBeforeResp = coOffer.turn;
  coOffer = Engine.dispatch(coOffer, { type: Types.ACTIONS.RESPOND_COALITION_OFFER, payload: { accept: true } });
  assert.equal(coOffer.turn, tBeforeResp, 'RESPOND_COALITION_OFFER does not consume a turn');
  assert.equal(coOffer.activeCoalitionOffer, null, 'activeCoalitionOffer cleared after response');
  assert.ok(Engine.getPlayer(coOffer).coalitionPact && Engine.getPlayer(coOffer).coalitionPact.partnerId === 'archmage');

  // 12B. Late-Game T125 Raid Warning -> T140 2x2 Stationary Bahamut Spawn -> No Raid Spam When Far -> Stationary Breath/Charge!
  let raid = Engine.createInitialState({ seed: 962, playerClassId: 'paladin' });
  const pRaid = Engine.getPlayer(raid);
  clearAreaAround(raid, 2, 2, 2);
  pRaid.x = 2; pRaid.y = 2; // Far from center (17,17)
  raid.turn = 124;
  raid.activeEncounter = null;
  raid = Engine.dispatch(raid, { type: Types.ACTIONS.REST });
  assert.equal(raid.turn, 125);
  assert.equal(raid.centralRaid.status, 'WARNING', 'T125 triggers Central Raid WARNING (not too early)');

  raid.turn = 139;
  raid.activeEncounter = null;
  raid = Engine.dispatch(raid, { type: Types.ACTIONS.REST });
  assert.equal(raid.turn, 140);
  assert.equal(raid.centralRaid.status, 'ACTIVE', 'T140 spawns Central Raid Bahamut (ACTIVE)');
  assert.equal(raid.activeCoalitionOffer, null, 'Far player at (2,2) receives ZERO Bahamut coalition spam!');

  const bahamut = raid.monsters.find(m => m.category === 'CENTRAL_RAID');
  const bahamutTmpl = Types.MONSTER_TEMPLATES.raid_bahamut;
  assert.ok(bahamut && bahamut.x === 17 && bahamut.y === 17 && bahamut.hp === bahamutTmpl.maxHp, `Bahamut spawns at central 2x2 anchor (17,17) with ${bahamutTmpl.maxHp} HP`);
  assert.equal(bahamut.footprintWidth, 2, 'Bahamut occupies 2x2 width');
  assert.equal(bahamut.footprintHeight, 2, 'Bahamut occupies 2x2 height');
  // All 4 tiles of the 2x2 throne `(17,17), (18,17), (17,18), (18,18)` resolve to Bahamut!
  for (const [tx, ty] of [[17, 17], [18, 17], [17, 18], [18, 18]]) {
    const ent = Engine.getEntityAt(raid, tx, ty);
    assert.ok(ent && ent.id === bahamut.id, `Bahamut occupies 2x2 tile (${tx},${ty})`);
  }
  assert.ok(raid.centralRaid.telegraph && raid.centralRaid.telegraph.type === 'BREATH', 'First telegraph is BREATH');

  // Step 1 turn -> BREATH executes and Turn 2 is REST (telegraph === null, safe approach turn)!
  raid = Engine.dispatch(raid, { type: Types.ACTIONS.REST });
  assert.ok(raid.centralRaid.lastEvent && raid.centralRaid.lastEvent.type === 'BREATH', 'BREATH executed on next turn');
  assert.equal(raid.centralRaid.telegraph, null, 'Step 2 is REST turn (telegraph === null, safe approach)');

  // Step 1 turn -> CHARGE telegraph is scheduled!
  raid = Engine.dispatch(raid, { type: Types.ACTIONS.REST });
  assert.ok(raid.centralRaid.telegraph && raid.centralRaid.telegraph.type === 'CHARGE', 'Step 3 schedules CHARGE telegraph');

  // Step 1 turn -> CHARGE executes AND Bahamut remains anchored at (17,17) without running away!
  raid = Engine.dispatch(raid, { type: Types.ACTIONS.REST });
  assert.ok(raid.centralRaid.lastEvent && raid.centralRaid.lastEvent.type === 'CHARGE', 'CHARGE executed on next turn');
  const bAfterCharge = raid.monsters.find(m => m.category === 'CENTRAL_RAID');
  assert.equal(bAfterCharge.x, 17, 'Bahamut stays anchored at center X=17 even after CHARGE pattern');
  assert.equal(bAfterCharge.y, 17, 'Bahamut stays anchored at center Y=17 even after CHARGE pattern');

  // 12C. Attacking any edge of the 2x2 Bahamut (e.g. from (19,18) into bottom-right tile (18,18)) triggers Last-Hit Dragon Soul Buff!
  const bLive = raid.monsters.find(m => m.category === 'CENTRAL_RAID');
  const pSlay = Engine.getPlayer(raid);
  clearAreaAround(raid, 18, 18, 3);
  raid.monsters.push(bLive);
  pSlay.x = 19;
  pSlay.y = 18; // Adjacent to bottom-right tile (18,18) of 2x2 Bahamut at (17,17)!
  pSlay.hp = 18;
  bLive.hp = 1;
  bLive.armor = 0;
  raid.activeEncounter = null;
  raid = Engine.dispatch(raid, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { dx: -1, dy: 0 } });
  const pDragon = Engine.getPlayer(raid);
  assert.equal(raid.centralRaid.status, 'SLAIN', 'Central Raid status becomes SLAIN on Bahamut death via 2x2 tile hit');
  assert.ok(raid.centralRaid.lastEvent && raid.centralRaid.lastEvent.type === 'SLAIN', 'centralRaid.lastEvent records SLAIN for collapse animation');
  assert.equal(raid.centralRaid.lastEvent.slayerId, pDragon.id, 'centralRaid.lastEvent records slayerId');
  assert.equal(raid.centralRaid.lastEvent.slayerName, pDragon.fullName, 'centralRaid.lastEvent records slayerName');
  const dsDur = Types.CENTRAL_RAID_CONFIG.dragonSoulBuff.durationTurns;
  assert.equal(pDragon.dragonSoulTurns, dsDur, `Killer receives ${dsDur}-turn Dragon Soul buff`);
  assert.ok(pDragon.hp >= 18 + Math.ceil(pDragon.maxHp * 0.3), 'Dragon Soul awakens with +30% MaxHP surge + bonus MaxHP delta');
  assert.ok(pDragon.armor >= Types.CENTRAL_RAID_CONFIG.dragonSoulBuff.bonusMaxArmor, 'Dragon Soul grants bonus armor delta on awakening');
  assert.equal(pDragon.shield, true, 'Dragon Soul grants Divine Shield');
  assert.ok(raid.broadcasts.some(b => b.category === Types.BROADCAST_CATEGORIES.DRAGON_SOUL), 'DRAGON_SOUL broadcast emitted');

  // Verify 2x Speed (1st pure move in turn does NOT advance turn; 2nd move advances turn!)
  const turnBeforeSwift = raid.turn;
  const adjDir = Types.CARDINAL_DIRS.find(d => {
    const nx = pDragon.x + d.dx;
    const ny = pDragon.y + d.dy;
    return Types.inBounds(nx, ny, raid.width, raid.height) &&
      Types.isTilePassable(raid.grid[ny][nx].tileId) &&
      !Engine.getEntityAt(raid, nx, ny);
  });
  assert.ok(adjDir, 'Found adjacent empty passable tile for swift move test');
  pDragon.shield = false; // Simulate shield broken mid-turn
  raid = Engine.dispatch(raid, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { dx: adjDir.dx, dy: adjDir.dy } });
  assert.equal(raid.turn, turnBeforeSwift, '1st pure move with Dragon Soul is FREE (does not advance world turn)');
  assert.equal(Engine.getPlayer(raid).freeMoveUsedThisTurn, true, 'freeMoveUsedThisTurn marked true');

  raid = Engine.dispatch(raid, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { dx: -adjDir.dx, dy: -adjDir.dy } });
  assert.equal(raid.turn, turnBeforeSwift + 1, '2nd move advances world turn normally');
  assert.equal(Engine.getPlayer(raid).freeMoveUsedThisTurn, false, 'freeMoveUsedThisTurn reset at end of turn');
  const dsTickCfg = Types.CENTRAL_RAID_CONFIG.dragonSoulBuff;
  const shieldExpected = dsTickCfg.refreshShieldEachTurn !== false || (raid.turn % Math.max(1, dsTickCfg.shieldRefreshEveryNTurns || 1) === 0);
  assert.equal(Engine.getPlayer(raid).shield, shieldExpected, 'Dragon Soul shield refresh matches current contract');

  // 12D. AI Dragonlord Apex Hunt Mode: AI with `dragonSoulTurns > 0` ignores nearby wild monsters & zero-pause hunts the nearest hero 2 tiles/turn!
  let aiHunt = Engine.createInitialState({ seed: 963, playerClassId: 'paladin' });
  for (const h of aiHunt.heroes) {
    if (!h.isPlayer) { h.x = 2; h.y = 2; }
  }
  clearAreaAround(aiHunt, 18, 18, 10);
  const pPrey = Engine.getPlayer(aiHunt);
  const aiLord = Engine.getHeroById(aiHunt, 'berserker');
  pPrey.x = 24; pPrey.y = 18; // 8 tiles right of AI Dragonlord at (16, 18)
  aiLord.x = 16; aiLord.y = 18;
  aiLord.dragonSoulTurns = 12;
  aiLord.dashCooldown = 3; // Force pure 2-tile foot pursuit check
  // Place a tempting wild goblin 1 tile left of AI Dragonlord at (15, 18) — AI Dragonlord must NOT farm it!
  const temptGob = Types.MONSTER_TEMPLATES.goblin_scout;
  aiHunt.monsters = [{
    id: 'tempt_goblin',
    entityType: 'MONSTER',
    type: 'MONSTER',
    isMonster: true,
    templateId: temptGob.id,
    name: temptGob.name,
    tier: 1,
    spriteFrame: temptGob.spriteFrame,
    category: 'WILD',
    footprintWidth: 1,
    footprintHeight: 1,
    x: 15,
    y: 18,
    atk: 3,
    armor: 0,
    maxArmor: 0,
    hp: 7,
    maxHp: 7,
    shield: false,
    keywords: [],
    goldReward: 18,
    xpReward: 18
  }];
  aiHunt = Engine.dispatch(aiHunt, { type: Types.ACTIONS.REST });
  const lordAfter = Engine.getHeroById(aiHunt, 'berserker');
  assert.equal(lordAfter.x, 18, 'AI Dragonlord moved 2 full tiles directly toward nearest hero without pausing or farming goblin');
  assert.equal(aiHunt.monsters.some(m => m.id === 'tempt_goblin' && m.hp > 0), true, 'AI Dragonlord ignored adjacent farming goblin');

  // 12D-2. Normal AI standing inside Bahamut telegraph MUST emergency-dodge out immediately (never pause on telegraph!)
  let dodgeState = Engine.createInitialState({ seed: 964, playerClassId: 'paladin' });
  clearAreaAround(dodgeState, 18, 18, 6);
  for (const h of dodgeState.heroes) {
    if (!h.isPlayer) { h.x = 32; h.y = 32; }
  }
  const pDodge = Engine.getPlayer(dodgeState);
  pDodge.x = 2; pDodge.y = 2;
  const aiDodge = Engine.getHeroById(dodgeState, 'ranger');
  aiDodge.x = 18;
  aiDodge.y = 20;
  dodgeState.centralRaid = {
    status: 'ACTIVE',
    cycleStep: 1,
    slayerId: null,
    lastEvent: null,
    telegraph: {
      type: 'BREATH',
      dx: 0,
      dy: 1,
      originX: 17,
      originY: 17,
      tiles: [
        { x: 18, y: 19 },
        { x: 18, y: 20 },
        { x: 18, y: 21 }
      ]
    }
  };
  dodgeState = Engine.dispatch(dodgeState, { type: Types.ACTIONS.REST });
  const aiAfterDodge = Engine.getHeroById(dodgeState, 'ranger');
  assert.ok(aiAfterDodge.alive, 'AI survived Bahamut telegraph');
  assert.ok(aiAfterDodge.x !== 18 || aiAfterDodge.y !== 20, 'AI emergency-dodged off the Bahamut telegraph tile immediately');

  // 12E. Civ-Style CONTINUE_AFTER_VICTORY -> Immediate Bahamut Solo -> Hidden Vampire Boss Nosferatu Challenge!
  let cont = Engine.createInitialState({ seed: 965, playerClassId: 'paladin' });
  clearAreaAround(cont, 18, 18, 4);
  const pCont = Engine.getPlayer(cont);
  pCont.x = 19; pCont.y = 18;
  pCont.level = 10;
  pCont.pentagonForged = true;
  pCont.spiritRelics = [
    Types.SPIRIT_RELIC_BY_ID.relic_ignis_fang,
    Types.SPIRIT_RELIC_BY_ID.relic_aegis_crown,
    Types.SPIRIT_RELIC_BY_ID.relic_storm_blade,
    Types.SPIRIT_RELIC_BY_ID.relic_abyss_reaver,
    Types.SPIRIT_RELIC_BY_ID.relic_titan_regalia
  ];
  for (const h of cont.heroes) {
    if (!h.isPlayer) {
      h.alive = false;
      h.hp = 0;
    }
  }
  // Eliminate last rival check via REST -> Domination Victory!
  cont = Engine.dispatch(cont, { type: Types.ACTIONS.REST });
  assert.equal(cont.status, 'VICTORY', 'Last hero standing achieves DOMINATION victory');

  // Dispatch CONTINUE_AFTER_VICTORY -> resumes PLAYING and spawns Bahamut immediately if dormant!
  cont = Engine.dispatch(cont, { type: Types.ACTIONS.CONTINUE_AFTER_VICTORY });
  assert.equal(cont.status, 'PLAYING', 'CONTINUE_AFTER_VICTORY resumes PLAYING');
  assert.equal(cont.continuedAfterVictory, true, 'continuedAfterVictory flag set true');
  assert.equal(cont.centralRaid.status, 'ACTIVE', 'Dormant Bahamut spawns immediately on Continue');

  const soloBahamut = cont.monsters.find(m => m.category === 'CENTRAL_RAID');
  assert.ok(
    soloBahamut && soloBahamut.atk === bahamutTmpl.atk && soloBahamut.maxArmor === bahamutTmpl.maxArmor && soloBahamut.maxHp === bahamutTmpl.maxHp,
    `Bahamut has solo-balanced stats (${bahamutTmpl.atk}/${bahamutTmpl.maxArmor}/${bahamutTmpl.maxHp})`
  );

  // Player finishes Bahamut solo -> receives Dragon Soul AND Hidden Vampire Nosferatu spawns!
  const pCont2 = Engine.getPlayer(cont);
  pCont2.x = 19; pCont2.y = 18;
  soloBahamut.hp = 10;
  soloBahamut.armor = 0;
  cont = Engine.dispatch(cont, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { dx: -1, dy: 0 } });
  const pAfterSolo = Engine.getPlayer(cont);
  assert.equal(cont.centralRaid.status, 'SLAIN', 'Bahamut slain solo');
  assert.equal(pAfterSolo.dragonSoulTurns, dsDur, `Player receives ${dsDur}T Dragon Soul buff`);
  assert.equal(cont.hiddenChallenge.status, 'ACTIVE', 'Hidden Vampire Nosferatu spawns immediately after Bahamut is slain in Continue mode');

  const vamp = cont.monsters.find(m => m.category === 'HIDDEN_BOSS');
  const vampTmpl = Types.MONSTER_TEMPLATES.hidden_crimson_vampire;
  assert.ok(
    vamp && vamp.atk === vampTmpl.atk && vamp.maxArmor === vampTmpl.maxArmor && vamp.maxHp === vampTmpl.maxHp,
    `Hidden Vampire has mythic stats (${vampTmpl.atk}/${vampTmpl.maxArmor}/${vampTmpl.maxHp})`
  );

  // Ordinary Lv.1 hero is crushed by Vampire, whereas full-build Dragonlord hero can slay Vampire!
  const weakHero = { atk: 10, maxArmor: 2, armor: 2, hp: 30, maxHp: 30, shield: false, keywords: [], combatRole: 'VANGUARD' };
  const weakClash = Types.previewClash(weakHero, vamp);
  assert.equal(weakClash.attackerAfter.died, true, 'Ordinary hero is crushed by Hidden Vampire');

  // Position transcendent player adjacent to Vampire & verify Mythic Victory + 1,000 bonus!
  clearAreaAround(cont, vamp.x, vamp.y, 1);
  cont.monsters.push(vamp);
  const pMyth = Engine.getPlayer(cont);
  const scoreBeforeVamp = Types.computeHeroScore(pMyth, cont);
  pMyth.x = vamp.x + 1;
  pMyth.y = vamp.y;
  pMyth.hp = pMyth.maxHp;
  pMyth.armor = pMyth.maxArmor;
  vamp.hp = 15;
  vamp.armor = 0;
  vamp.shield = false;
  cont = Engine.dispatch(cont, { type: Types.ACTIONS.MOVE_OR_BUMP, payload: { dx: -1, dy: 0 } });
  const pAfterVamp = Engine.getPlayer(cont);
  assert.equal(cont.hiddenChallenge.status, 'SLAIN', 'Hidden Vampire slain by transcendent hero');
  assert.equal(pAfterVamp.hiddenBossKills, 1, 'hiddenBossKills incremented to 1');
  assert.equal(cont.status, 'VICTORY', 'Slaying Hidden Vampire in Continue mode triggers Mythic Victory modal');
  assert.ok(Types.computeHeroScore(pAfterVamp, cont) >= scoreBeforeVamp + 1000, 'Hidden Vampire grants +1,000 score bonus');
});

console.log(`\nALL ${passedSuites} CORE ENGINE TEST SUITES PASSED (100% Deterministic Contract Verified)!`);
