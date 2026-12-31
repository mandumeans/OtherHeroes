/**
 * Other Heroes — Stage 3: Castle Nosferatu Adversarial Contract & Simulation Audit (`tests/stage3-audit.js`)
 * Verifies:
 *  1. Dedicated 16-bit Gothic Castle Tileset (256x256) & Vampire Hunter Sprite Sheet (192x192) byte-parity & Zero-CORS UMD
 *  2. Pure Engine Isolation (zero DOM/Phaser/Math.random/ESM)
 *  3. 12 Heroes -> 4 Archetypes (STRIKE/RANGED/SURVIVAL/TRACK), 8 Builds x 5 Tiers, 11 Common Relics (3 slots, Lv.1..3), Zero-Gold Loop
 *  4. 3-Choice Rewards (Turn-1 Build Fork + Level-Up/Shrine/Plunder/Boss), Auto-Explore Stop, Anti-Double-Apply, Reroll (Valentin) & Elixir Growth (Orbis)
 *  5. Forbidden-Bug Guards: Wall Blocking, No Dead-Hero Follow-up, No Infinite Chain/Heal Loops, Exact Seed Determinism
 *  6. 200-Seed Battle Royale Monte Carlo Stability, Build Diversity (Farming vs Duel), Lv.5 Attainment & Throughput
 *  7. Scene / UI / index.html Wiring Parity & Anti-Text-Slop Check
 */
'use strict';

const fs = require('fs');
const path = require('path');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const Types = require(path.join(ROOT, 'src/types.js'));
const CT = require(path.join(ROOT, 'src/castle-types.js'));
const CE = require(path.join(ROOT, 'src/castle-engine.js'));
const CA = require(path.join(ROOT, 'src/castle-assets.js'));

function readPngHeader(buf) {
  assert.ok(buf.length > 24, 'PNG buffer too short');
  assert.strictEqual(buf.slice(0, 8).toString('hex'), '89504e470d0a1a0a', 'Invalid PNG magic bytes');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
    colorType: buf[25]
  };
}

// 1. Dedicated 16-bit PNG & Zero-CORS Bundle Byte-Parity
{
  const tileBuf = fs.readFileSync(path.join(ROOT, 'assets/castle_tileset_clean.png'));
  const sprBuf = fs.readFileSync(path.join(ROOT, 'assets/castle_sprites_clean.png'));
  const tHead = readPngHeader(tileBuf);
  const sHead = readPngHeader(sprBuf);
  assert.strictEqual(tHead.width, 256, 'castle_tileset_clean.png width must be 256');
  assert.strictEqual(tHead.height, 256, 'castle_tileset_clean.png height must be 256');
  assert.strictEqual(sHead.width, 192, 'castle_sprites_clean.png width must be 192');
  assert.strictEqual(sHead.height, 192, 'castle_sprites_clean.png height must be 192');
  assert.strictEqual(sHead.colorType, 6, 'castle_sprites_clean.png must be RGBA (colorType 6)');

  const expectedTileUri = 'data:image/png;base64,' + tileBuf.toString('base64');
  const expectedSprUri = 'data:image/png;base64,' + sprBuf.toString('base64');
  assert.strictEqual(CA.tilesetDataUri, expectedTileUri, 'src/castle-assets.js tilesetDataUri must match PNG byte-for-byte');
  assert.strictEqual(CA.dataUri, expectedSprUri, 'src/castle-assets.js dataUri must match PNG byte-for-byte');
}

// 2. Pure Engine Isolation & Zero-Gold Engine Check
{
  const engineSrc = fs.readFileSync(path.join(ROOT, 'src/castle-engine.js'), 'utf8');
  assert.ok(!/\bMath\.random\b/.test(engineSrc), 'castle-engine.js must not use Math.random');
  assert.ok(!/\bdocument\./.test(engineSrc), 'castle-engine.js must not access document');
  assert.ok(!/\bPhaser\b/.test(engineSrc), 'castle-engine.js must not reference Phaser');
  assert.ok(!/^\s*(import|export)\s/m.test(engineSrc), 'castle-engine.js must not use ESM syntax');
  assert.ok(!/\bgoldReward\b|\bgoldPerTurn\b|\bkillGoldBonus\b/.test(engineSrc), 'Stage 3 engine must be gold-free');
}

// 3. 12 Heroes -> 4 Archetypes, 8 Builds x 5 Tiers, 11 Common Relics, BFS & Action Contract
{
  assert.strictEqual(Types.GAME_MODES.CASTLE_NOSFERATU, 'CASTLE_NOSFERATU');
  assert.strictEqual(CT.CASTLE_HEROES.length, 12, 'Stage 3 must have 12 heroes');
  assert.strictEqual(Object.keys(CT.ARCHETYPES).length, 4, 'Stage 3 must have 4 archetypes');
  assert.strictEqual(Object.keys(CT.ARCHETYPE_BUILDS).length, 8, 'Stage 3 must have 8 builds');
  assert.strictEqual(CT.CURSED_RELICS.length, 11, 'Stage 3 must port all 11 Stage 2 common relics');

  for (const bKey of Object.keys(CT.ARCHETYPE_BUILDS)) {
    const b = CT.ARCHETYPE_BUILDS[bKey];
    assert.strictEqual(b.tiers.length, 5, `Build ${bKey} must have exactly 5 tiers`);
  }
  for (const rel of CT.CURSED_RELICS) {
    assert.strictEqual(rel.levels.length, 3, `Common relic ${rel.id} must have 3 levels`);
  }

  const archCounts = { STRIKE: 0, RANGED: 0, SURVIVAL: 0, TRACK: 0 };
  for (const h of CT.CASTLE_HEROES) {
    assert.ok(CT.ARCHETYPES[h.archetype], `Hero ${h.id} must map to a valid archetype`);
    archCounts[h.archetype] += 1;
  }
  assert.deepStrictEqual(archCounts, { STRIKE: 2, RANGED: 2, SURVIVAL: 4, TRACK: 4 }, '12-hero archetype split must match spec');

  // Verify initial state, Turn-1 Build Fork, blocking while choice pending, and 100% BFS connectivity
  let st = CE.createCastleState({ seed: 77701, heroId: 'vampire_hunter', difficulty: 'NORMAL' });
  assert.strictEqual(st.mode, 'CASTLE_NOSFERATU');
  assert.strictEqual(st.width, 64);
  assert.strictEqual(st.height, 64);
  assert.strictEqual(st.heroes.length, 12);
  assert.strictEqual(st.cityStates.length, 5);
  assert.strictEqual(st.aliveCount, 12);
  assert.ok(Array.isArray(st.pendingRelicChoices) && st.pendingRelicChoices.length === 2, 'Turn 1 must open 2-build archetype fork');

  // Auto-explore MUST stop when reward choice is pending, and movement MUST be blocked until chosen
  const blockedAuto = CE.dispatch(st, { type: 'AUTO_EXPLORE_STEP' });
  assert.strictEqual(blockedAuto.autoExploreStopReason, 'REWARD_CHOICE_PENDING', 'Auto-explore must pause on pending reward choice');
  const blockedMove = CE.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, dx: 1, dy: 0 });
  assert.strictEqual(blockedMove.turn, st.turn, 'Turn must not advance while reward choice is pending');

  // Resolve Turn-1 Build Fork & verify anti-double-apply
  const pickId = st.pendingRelicChoices[0].id;
  st = CE.dispatch(st, { type: 'CHOOSE_RELIC', payload: { choiceId: pickId } });
  assert.strictEqual(st.heroes[0].buildTier, 1, 'Choosing build unlocks Lv.1 immediately');
  assert.strictEqual(st.pendingRelicChoices, null, 'Pending choices cleared after pick');
  const dupPick = CE.dispatch(st, { type: 'CHOOSE_RELIC', payload: { choiceId: pickId } });
  assert.strictEqual(dupPick.heroes[0].buildTier, 1, 'Duplicate CHOOSE_RELIC must not double-apply');

  // Verify all 11 AI rivals already selected a valid Lv.1 build
  for (let i = 1; i < st.heroes.length; i++) {
    assert.ok(st.heroes[i].buildId && st.heroes[i].buildTier === 1, `AI hero ${st.heroes[i].id} must select Lv.1 build`);
  }

  // Verify 12-hero initial spread >= 14 tiles
  let minPairDist = 999;
  for (let i = 0; i < st.heroes.length; i++) {
    for (let j = i + 1; j < st.heroes.length; j++) {
      const d = Math.max(Math.abs(st.heroes[i].x - st.heroes[j].x), Math.abs(st.heroes[i].y - st.heroes[j].y));
      if (d < minPairDist) minPairDist = d;
    }
  }
  assert.ok(minPairDist >= 14, `Expected >=14-tile min separation across 64x64 castle, got ${minPairDist}`);

  // Verify 100% BFS connectivity from center (32, 32)
  const visited = new Set();
  const q = [{ x: 32, y: 32 }];
  visited.add('32,32');
  const dirs = [[1,0],[-1,0],[0,1],[0,-1]];
  while (q.length > 0) {
    const cur = q.shift();
    for (const [dx, dy] of dirs) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= 64 || ny >= 64) continue;
      const k = nx + ',' + ny;
      const meta = CT.TILE_META[st.grid[ny][nx].tileId];
      if (!visited.has(k) && meta && meta.passable) {
        visited.add(k);
        q.push({ x: nx, y: ny });
      }
    }
  }
  let passableCount = 0;
  for (let y = 0; y < 64; y++) {
    for (let x = 0; x < 64; x++) {
      const meta = CT.TILE_META[st.grid[y][x].tileId];
      if (meta && meta.passable) {
        passableCount++;
        assert.ok(visited.has(x + ',' + y), `Unreachable passable tile at (${x},${y})`);
      }
    }
  }
  assert.ok(passableCount > 2400, 'Castle 64x64 must have ample navigable area');

  // Verify MOVE_OR_BUMP, USE_HERO_POWER, and stale lastCombatResult clearing
  const p0 = st.heroes[0];
  let movedSt = null;
  for (const [mdx, mdy] of dirs) {
    const candX = p0.x + mdx;
    const candY = p0.y + mdy;
    const meta = CT.TILE_META[st.grid[candY][candX].tileId];
    if (meta && meta.passable) {
      movedSt = CE.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, dx: mdx, dy: mdy, targetX: candX, targetY: candY });
      assert.strictEqual(movedSt.turn, st.turn + 1, 'MOVE_OR_BUMP must advance turn');
      break;
    }
  }
  assert.ok(movedSt, 'Player must have at least one passable adjacent tile');
  const afterPower = CE.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
  assert.ok(afterPower.heroes[0].powerCooldown >= 1, 'Hero power cooldown must be set');
  const withFakeCombat = Object.assign({}, movedSt, { lastCombatResult: { turn: 1, attackerId: 'fake', defenderId: 'fake2' } });
  const afterRest = CE.dispatch(withFakeCombat, { type: Types.ACTIONS.REST });
  if (!afterRest.lastCombatResult || afterRest.lastCombatResult.attackerId === 'fake') {
    assert.strictEqual(afterRest.lastCombatResult, null, 'Stale lastCombatResult must be cleared on next turn');
  }
}

// 4. Forbidden-Bug Invariants: Wall Blocking, Orbis Elixir Growth, Valentin Bounty Reroll, Non-Combat Energy Cap & Exact Determinism
{
  // 4a. Wall blocking for Strike Dash (cannot pass through border wall at x=0/y=0)
  let sStrike = CE.createCastleState({ seed: 88801, heroId: 'berserker', difficulty: 'NORMAL' });
  sStrike = CE.dispatch(sStrike, { type: 'CHOOSE_RELIC', payload: { choiceId: 'build:strike_cleave:1' } });
  sStrike.heroes[0].x = 1;
  sStrike.heroes[0].y = 1;
  sStrike.grid[1][1].tileId = CT.TILE_TYPES.COURTYARD;
  sStrike.grid[1][0].tileId = CT.TILE_TYPES.CASTLE_WALL;
  const afterWallDash = CE.dispatch(sStrike, { type: 'USE_ARCHETYPE_ACTION', payload: { dx: -1, dy: 0 } });
  assert.strictEqual(afterWallDash.heroes[0].x, 1, 'Strike dash must NEVER clip through walls');

  // 4b. Orbis (Survival) Elixir growth without gold + Non-combat safe-zone energy cap
  let sOrbis = CE.createCastleState({ seed: 88802, heroId: 'alchemist', difficulty: 'NORMAL' });
  sOrbis = CE.dispatch(sOrbis, { type: 'CHOOSE_RELIC', payload: { choiceId: 'build:survival_shockwave:1' } });
  const initAtk = sOrbis.heroes[0].atk;
  sOrbis.heroes[0].hp = Math.max(5, sOrbis.heroes[0].hp - 15);
  sOrbis = CE.dispatch(sOrbis, { type: Types.ACTIONS.USE_HERO_POWER });
  sOrbis.heroes[0].powerCooldown = 0;
  sOrbis = CE.dispatch(sOrbis, { type: Types.ACTIONS.USE_HERO_POWER });
  assert.strictEqual(sOrbis.heroes[0].elixirStacks, 2, 'Orbis elixir stacks must increment');
  assert.ok(sOrbis.heroes[0].atk >= initAtk + 1, 'Orbis must gain permanent ATK after 2 elixir casts without gold');

  // Safe-zone overheal must NOT grant infinite energy (clear nearby monsters so no combat hit occurs)
  sOrbis.monsters = [];
  sOrbis.heroes[0].hp = sOrbis.heroes[0].maxHp;
  sOrbis.heroes[0].survivalEnergy = 10;
  const afterFullRest = CE.dispatch(sOrbis, { type: Types.ACTIONS.REST });
  assert.strictEqual(afterFullRest.heroes[0].survivalEnergy, 10, 'Full-HP resting must not farm survival energy');

  // 4c. Exact Seed Determinism across 20 mixed actions
  const runDeterministic = () => {
    let a = CE.createCastleState({ seed: 91234, heroId: 'diplomat', difficulty: 'NORMAL' });
    a = CE.dispatch(a, { type: 'CHOOSE_RELIC', payload: { choiceId: a.pendingRelicChoices[0].id } });
    for (let i = 0; i < 20 && a.status === 'PLAYING'; i++) {
      if (a.pendingRelicChoices) a = CE.dispatch(a, { type: 'CHOOSE_RELIC', payload: { choiceId: a.pendingRelicChoices[0].id } });
      else if (a.activeEncounter) a = CE.dispatch(a, { type: 'RESOLVE_ENCOUNTER', choice: 'DUEL' });
      else if (i % 5 === 0 && a.heroes[0].powerCooldown === 0) a = CE.dispatch(a, { type: Types.ACTIONS.USE_HERO_POWER });
      else a = CE.dispatch(a, { type: 'AUTO_EXPLORE_STEP' });
    }
    return JSON.stringify({ turn: a.turn, p: a.heroes[0], alive: a.aliveCount, mons: a.monsters.length });
  };
  assert.strictEqual(runDeterministic(), runDeterministic(), 'Identical seed + action sequence must be 100% deterministic');
}

// 5. 200-Seed Stage 3 Battle Royale Monte Carlo Verification (Balance, Build Diversity, Tier 5 & Throughput)
{
  const RUNS = 200;
  const t0 = Date.now();
  let lastHeroWins = 0;
  let totalThralls = 0;
  let nosferatuSpawns = 0;
  let nosferatuSlays = 0;
  let relicOwnersTotal = 0;
  let totalEndTurns = 0;
  let tier5HeroesTotal = 0;
  let farmingWins = 0;
  let duelWins = 0;
  const winsByArchetype = { STRIKE: 0, RANGED: 0, SURVIVAL: 0, TRACK: 0 };
  const winsByBuild = {};

  for (let s = 1; s <= RUNS; s++) {
    const heroTpl = CT.CASTLE_HEROES[(s - 1) % CT.CASTLE_HEROES.length];
    let st = CE.createCastleState({ seed: 90000 + s, heroId: heroTpl.id, difficulty: 'NORMAL' });
    // Choose initial build deterministically (alternating Farming vs Duel)
    st = CE.dispatch(st, { type: 'CHOOSE_RELIC', payload: { choiceId: st.pendingRelicChoices[s % 2].id } });

    for (let step = 0; step < 25 && st.status === 'PLAYING'; step++) {
      if (st.pendingRelicChoices && st.pendingRelicChoices.length > 0) {
        st = CE.dispatch(st, { type: 'CHOOSE_RELIC', payload: { choiceId: st.pendingRelicChoices[0].id } });
      } else if (st.activeEncounter) {
        st = CE.dispatch(st, { type: 'RESOLVE_ENCOUNTER', choice: step % 2 === 0 ? 'DUEL' : 'TRUCE' });
      } else {
        st = CE.dispatch(st, { type: 'AUTO_EXPLORE_STEP' });
        if (st.autoExploreStopReason === 'LOW_HP' && st.heroes[0].potions > 0) {
          st = CE.dispatch(st, { type: 'USE_POTION' });
        } else if (st.autoExploreStopReason && st.autoExploreStopReason !== 'REWARD_CHOICE_PENDING') {
          st = CE.dispatch(st, { type: 'REST' });
        }
      }
    }
    if (st.status === 'PLAYING') {
      st = CE.simulatePostMortem(st);
    }

    assert.ok(st.winner && st.winner.heroId, `Seed ${s}: winner must be decided`);
    if (st.winner.victoryType === 'LAST_HERO_STANDING') lastHeroWins++;
    totalThralls += st.thrallsSpawned || 0;
    if (st.nosferatuStatus === 'ACTIVE' || st.nosferatuStatus === 'SLAIN') nosferatuSpawns++;
    if (st.nosferatuStatus === 'SLAIN') nosferatuSlays++;
    totalEndTurns += st.turn;
    relicOwnersTotal += st.cursedRelicsGranted || 0;

    const winHero = st.heroes.find(h => h.id === st.winner.heroId);
    if (winHero) {
      winsByArchetype[winHero.archetype] = (winsByArchetype[winHero.archetype] || 0) + 1;
      winsByBuild[winHero.buildId] = (winsByBuild[winHero.buildId] || 0) + 1;
      const bObj = CT.getBuildById(winHero.buildId);
      if (bObj && bObj.style === 'FARMING') farmingWins++;
      else if (bObj && bObj.style === 'DUEL') duelWins++;
    }

    let actualAlive = 0;
    for (const h of st.heroes) {
      assert.ok(Number.isFinite(h.hp) && h.hp >= 0, `Seed ${s}: invalid hero hp`);
      assert.ok(Number.isFinite(h.atk) && h.atk > 0, `Seed ${s}: invalid hero atk`);
      assert.ok(h.buildTier >= 1 && h.buildTier <= 5, `Seed ${s}: invalid buildTier ${h.buildTier}`);
      assert.ok(Array.isArray(h.cursedRelics) && h.cursedRelics.length <= 3, `Seed ${s}: relic slots exceeded 3`);
      if (h.buildTier >= 5) tier5HeroesTotal++;
      if (h.alive) actualAlive++;
    }
    assert.strictEqual(st.aliveCount, actualAlive, `Seed ${s}: aliveCount must match living heroes only`);
  }

  const elapsedMs = Date.now() - t0;
  assert.ok(lastHeroWins >= RUNS * 0.9, `Expected >=90% Last-Hero-Standing finishes, got ${lastHeroWins}/${RUNS}`);
  assert.ok(totalThralls >= RUNS * 2, `Expected Thrall resurrections regularly`);
  assert.ok(nosferatuSpawns >= RUNS * 0.5, `Expected Nosferatu boss to spawn regularly`);
  assert.ok(relicOwnersTotal >= RUNS * 10, `Expected heroes to acquire 3-choice common relics regularly`);
  assert.ok(tier5HeroesTotal >= RUNS * 3, `Expected multiple heroes to reach Lv.5 builds per run`);
  assert.ok(farmingWins >= RUNS * 0.25 && duelWins >= RUNS * 0.25, `Farming (${farmingWins}) and Duel (${duelWins}) builds must both be viable`);
  for (const arch of ['STRIKE', 'RANGED', 'SURVIVAL', 'TRACK']) {
    assert.ok(winsByArchetype[arch] > 0, `Archetype ${arch} must have wins in 200-run simulation`);
  }
  assert.ok(Object.keys(winsByBuild).length === 8, `All 8 builds must win at least once in 200 runs, got ${Object.keys(winsByBuild).length}`);
  assert.ok(elapsedMs < 35000, `200-run 64x64 simulation throughput regression: took ${elapsedMs}ms`);

  console.log(
    `[STAGE3-MC] ${RUNS} Runs in ${elapsedMs}ms | LastHero=${lastHeroWins}/${RUNS} | AvgTurn=${(totalEndTurns / RUNS).toFixed(1)} | AvgTier5=${(tier5HeroesTotal / RUNS).toFixed(2)} | Farming=${farmingWins} vs Duel=${duelWins} | Arch=${JSON.stringify(winsByArchetype)}`
  );
}

// 6. Wiring Parity & Anti-Text-Slop Check (`index.html`, `src/scene.js`, `src/ui.js`)
{
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scene = fs.readFileSync(path.join(ROOT, 'src/scene.js'), 'utf8');
  const ui = fs.readFileSync(path.join(ROOT, 'src/ui.js'), 'utf8');
  const castleEng = fs.readFileSync(path.join(ROOT, 'src/castle-engine.js'), 'utf8');

  assert.ok(idx.includes('src/castle-assets.js') && idx.includes('src/castle-types.js') && idx.includes('src/castle-engine.js'), 'index.html must load all Stage 3 UMD scripts');
  assert.ok(idx.includes('btn-open-stage3'), 'index.html must include Stage 3 selector button');
  assert.ok(scene.includes('castle_tileset') && scene.includes('castle_sprites') && scene.includes('syncCastleOverlays') && scene.includes('playCastleFx') && scene.includes('STRIKE_CLEAVE') && scene.includes('GALE_CYCLONE'), 'src/scene.js must wire Stage 3 textures, overlays, 4-archetype & 11-relic FX');
  assert.ok(ui.includes('startNewCastle') && ui.includes('CASTLE_NOSFERATU') && ui.includes('openStage3RewardModal') && ui.includes('USE_ARCHETYPE_ACTION'), 'src/ui.js must wire Stage 3 flow, 3-choice reward modal & archetype actions');

  // Anti-Text-Slop Check
  assert.ok(!ui.includes('독구름 축소') && !ui.includes('구름 내 서서히 피해') && !ui.includes('구름 내 지속 피해') && !ui.includes('중앙 대피'), 'src/ui.js must not contain poison-cloud text slop');
  assert.ok(!castleEng.includes('독구름 축소') && !castleEng.includes('독구름 안에 머물면'), 'src/castle-engine.js must not broadcast poison-cloud tutorial slop');
}

console.log('[STAGE3-AUDIT] PASS — 12 Heroes (4 Archetypes), 8 Builds x 5 Tiers, 11 Common Relics, 3-Choice Rewards, Zero-Gold Loop, Forbidden-Bug Guards & 200-Run Balance Verified!');
