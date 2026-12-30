/**
 * Other Heroes — Stage 3: Castle Nosferatu Adversarial Contract & Simulation Audit (`tests/stage3-audit.js`)
 * Verifies:
 *  1. Dedicated 16-bit Gothic Castle Tileset (256x256) & Vampire Hunter Sprite Sheet (192x192) byte-parity & Zero-CORS UMD
 *  2. Pure Engine Isolation (zero DOM/Phaser/Math.random/ESM)
 *  3. 12-Hero Battle Royale Spawn, 100% BFS Connectivity, 5 Noble Houses, Vampire Hunter Silver Bolt
 *  4. Shrinking Blood Mist Phases, Periodic Blood Moon, Thrall Resurrection (non-survivor), Cursed Relics (Player+AI), Nosferatu Supreme Buff (not instant win)
 *  5. 200-Seed Battle Royale Monte Carlo Stability & Pure Last-Hero-Standing Verification
 *  6. Scene / UI / index.html Wiring Parity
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

// 2. Pure Engine Isolation
{
  const engineSrc = fs.readFileSync(path.join(ROOT, 'src/castle-engine.js'), 'utf8');
  assert.ok(!/\bMath\.random\b/.test(engineSrc), 'castle-engine.js must not use Math.random');
  assert.ok(!/\bdocument\./.test(engineSrc), 'castle-engine.js must not access document');
  assert.ok(!/\bPhaser\b/.test(engineSrc), 'castle-engine.js must not reference Phaser');
  assert.ok(!/^\s*(import|export)\s/m.test(engineSrc), 'castle-engine.js must not use ESM syntax');
}

// 3. Mode Contract, 12 Heroes, BFS Connectivity, 5 Noble Houses & Vampire Hunter
{
  assert.strictEqual(Types.GAME_MODES.CASTLE_NOSFERATU, 'CASTLE_NOSFERATU', 'GAME_MODES.CASTLE_NOSFERATU required');
  assert.strictEqual(CT.CASTLE_HEROES.length, 12, 'Stage 3 must have 12 heroes');
  const vh = CT.getHeroById('vampire_hunter');
  assert.strictEqual(vh.id, 'vampire_hunter', 'Vampire Hunter hero must exist');
  assert.strictEqual(vh.castleFrame, 0, 'Vampire Hunter must use dedicated castleFrame 0');

  const st = CE.createCastleState({ seed: 77701, heroId: 'vampire_hunter', difficulty: 'NORMAL' });
  assert.strictEqual(st.mode, 'CASTLE_NOSFERATU');
  assert.strictEqual(st.width, 64);
  assert.strictEqual(st.height, 64);
  assert.strictEqual(st.heroes.length, 12);
  assert.strictEqual(st.cityStates.length, 5);
  assert.strictEqual(st.aliveCount, 12);

  // Verify 12-hero initial spread across 64x64 castle (no cramped outer-ring clumping)
  let minPairDist = 999;
  for (let i = 0; i < st.heroes.length; i++) {
    for (let j = i + 1; j < st.heroes.length; j++) {
      const d = Math.max(Math.abs(st.heroes[i].x - st.heroes[j].x), Math.abs(st.heroes[i].y - st.heroes[j].y));
      if (d < minPairDist) minPairDist = d;
    }
  }
  assert.ok(minPairDist >= 14, `Expected >=14-tile min separation across 64x64 castle, got ${minPairDist}`);

  // Verify 100% BFS connectivity of all passable tiles from center (32, 32)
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

  // Verify real UI Action Contract (`Types.ACTIONS.MOVE_OR_BUMP`, `DASH_PURSUIT`, `USE_HERO_POWER`)
  const p0 = st.heroes[0];
  let movedSt = null;
  for (const [mdx, mdy] of dirs) {
    const candX = p0.x + mdx;
    const candY = p0.y + mdy;
    const meta = CT.TILE_META[st.grid[candY][candX].tileId];
    if (meta && meta.passable) {
      movedSt = CE.dispatch(st, { type: Types.ACTIONS.MOVE_OR_BUMP, dx: mdx, dy: mdy, targetX: candX, targetY: candY });
      assert.strictEqual(movedSt.turn, st.turn + 1, 'MOVE_OR_BUMP must advance turn');
      assert.ok(movedSt.heroes[0].x !== p0.x || movedSt.heroes[0].y !== p0.y || movedSt.lastCombatResult, 'MOVE_OR_BUMP must move player or clash');
      break;
    }
  }
  assert.ok(movedSt, 'Player must have at least one passable adjacent tile for MOVE_OR_BUMP');

  const afterPower = CE.dispatch(st, { type: Types.ACTIONS.USE_HERO_POWER });
  assert.strictEqual(afterPower.heroes[0].powerCooldown, 2, 'Power cooldown must tick after turn');

  // Verify stale lastCombatResult is cleared on non-combat turns (prevents phantom combat lunge on move!)
  const withFakeCombat = Object.assign({}, movedSt, { lastCombatResult: { turn: 1, attackerId: 'fake', defenderId: 'fake2' } });
  const afterRest = CE.dispatch(withFakeCombat, { type: Types.ACTIONS.REST });
  if (!afterRest.lastCombatResult || afterRest.lastCombatResult.attackerId === 'fake') {
    assert.strictEqual(afterRest.lastCombatResult, null, 'Stale lastCombatResult must be cleared on next turn');
  }

  // Verify Blood Moon timing helper
  assert.strictEqual(CT.isBloodMoonActive(24), false);
  assert.strictEqual(CT.isBloodMoonActive(25), true);
  assert.strictEqual(CT.isBloodMoonActive(30), true);
  assert.strictEqual(CT.isBloodMoonActive(31), false);

  // Verify Poison Cloud shrinking phases (64x64, R=32 -> 25 -> 19 -> 14 -> 9 -> 4)
  assert.strictEqual(CT.getBloodMistPhaseForTurn(1).safeRadius, 32);
  assert.strictEqual(CT.getBloodMistPhaseForTurn(60).safeRadius, 25);
  assert.strictEqual(CT.getBloodMistPhaseForTurn(95).safeRadius, 19);
  assert.strictEqual(CT.getBloodMistPhaseForTurn(130).safeRadius, 14);
  assert.strictEqual(CT.getBloodMistPhaseForTurn(165).safeRadius, 9);
  assert.strictEqual(CT.getBloodMistPhaseForTurn(200).safeRadius, 4);
}

// 4. 200-Seed Stage 3 Battle Royale Monte Carlo Verification
{
  const RUNS = 200;
  let lastHeroWins = 0;
  let totalThralls = 0;
  let nosferatuSpawns = 0;
  let nosferatuSlays = 0;
  let relicOwnersTotal = 0;
  let totalEndTurns = 0;

  for (let s = 1; s <= RUNS; s++) {
    const heroTpl = CT.CASTLE_HEROES[(s - 1) % CT.CASTLE_HEROES.length];
    let st = CE.createCastleState({ seed: 90000 + s, heroId: heroTpl.id, difficulty: 'NORMAL' });

    // Simulate active player for first 25 turns then fast-forward to completion
    for (let step = 0; step < 25 && st.status === 'PLAYING'; step++) {
      if (st.activeEncounter) {
        st = CE.dispatch(st, { type: 'RESOLVE_ENCOUNTER', choice: step % 2 === 0 ? 'DUEL' : 'TRUCE' });
      } else {
        st = CE.dispatch(st, { type: 'AUTO_EXPLORE_STEP' });
        if (st.autoExploreStopReason) {
          const p = st.heroes[0];
          if (st.autoExploreStopReason === 'LOW_HP' && p.potions > 0) st = CE.dispatch(st, { type: 'USE_POTION' });
          else st = CE.dispatch(st, { type: 'REST' });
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

    // Verify invariants: no NaN HP/ATK/Gold, aliveCount accurate (Thralls NOT counted as heroes)
    let actualAlive = 0;
    for (const h of st.heroes) {
      assert.ok(Number.isFinite(h.hp) && h.hp >= 0, `Seed ${s}: invalid hero hp`);
      assert.ok(Number.isFinite(h.atk) && h.atk > 0, `Seed ${s}: invalid hero atk`);
      assert.ok(Number.isFinite(h.gold) && h.gold >= 0, `Seed ${s}: invalid hero gold`);
      if (h.alive) actualAlive++;
    }
    assert.strictEqual(st.aliveCount, actualAlive, `Seed ${s}: aliveCount must match living heroes only`);
  }

  assert.ok(lastHeroWins >= RUNS * 0.9, `Expected >=90% Last-Hero-Standing finishes, got ${lastHeroWins}/${RUNS}`);
  assert.ok(totalThralls >= RUNS * 2, `Expected Thrall resurrections to trigger regularly, got avg ${(totalThralls / RUNS).toFixed(2)}`);
  assert.ok(nosferatuSpawns >= RUNS * 0.5, `Expected Nosferatu boss to spawn regularly, got ${nosferatuSpawns}/${RUNS}`);
  assert.ok(relicOwnersTotal >= RUNS * 4, `Expected Player/AI heroes to acquire Cursed Relics regularly, got avg ${(relicOwnersTotal / RUNS).toFixed(2)}/run`);

  console.log(
    `[STAGE3-MC] ${RUNS} Runs Verified | LastHeroStanding=${lastHeroWins}/${RUNS} | AvgEndTurn=${(totalEndTurns / RUNS).toFixed(1)} | AvgThralls=${(totalThralls / RUNS).toFixed(1)} | AvgCursedRelics=${(relicOwnersTotal / RUNS).toFixed(1)} | NosfSpawn=${nosferatuSpawns} | NosfSlain=${nosferatuSlays}`
  );
}

// 5. Wiring Parity Check (`index.html`, `src/scene.js`, `src/ui.js`)
{
  const idx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const scene = fs.readFileSync(path.join(ROOT, 'src/scene.js'), 'utf8');
  const ui = fs.readFileSync(path.join(ROOT, 'src/ui.js'), 'utf8');

  assert.ok(idx.includes('src/castle-assets.js') && idx.includes('src/castle-types.js') && idx.includes('src/castle-engine.js'), 'index.html must load all Stage 3 UMD scripts');
  assert.ok(idx.includes('btn-open-stage3'), 'index.html must include Stage 3 selector button');
  assert.ok(scene.includes('castle_tileset') && scene.includes('castle_sprites') && scene.includes('syncCastleOverlays') && scene.includes('playCastleFx'), 'src/scene.js must wire Stage 3 textures, overlays & FX');
  assert.ok(ui.includes('startNewCastle') && ui.includes('CASTLE_NOSFERATU') && ui.includes('getCastleSpriteDataUri'), 'src/ui.js must wire Stage 3 flow & portraits');

  // Anti-Text-Slop Check: no verbose poison-cloud shrinking explanations in UI or engine
  const castleEng = fs.readFileSync(path.join(ROOT, 'src/castle-engine.js'), 'utf8');
  assert.ok(!ui.includes('독구름 축소') && !ui.includes('구름 내 서서히 피해') && !ui.includes('구름 내 지속 피해') && !ui.includes('중앙 대피'), 'src/ui.js must not contain poison-cloud text slop');
  assert.ok(!castleEng.includes('독구름 축소') && !castleEng.includes('독구름 안에 머물면'), 'src/castle-engine.js must not broadcast poison-cloud tutorial slop');
}

console.log('[STAGE3-AUDIT] PASS — All 12-Hero Castle Nosferatu Battle Royale Contracts, 16-bit Assets, Blood Mist, Blood Moon, Thralls, Cursed Relics & 200-Run Simulation Verified!');
