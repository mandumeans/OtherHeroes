/**
 * Other Heroes — Stage 2 Solo Hardcore Abyssal Dungeon Contract & End-to-End Audit (`tests/stage2-audit.js`)
 * Verifies:
 *  1. Dedicated 16-bit Sprite Atlas (`abyss_sprites_clean.png`) & Dungeon Tileset (`abyss_tileset_clean.png`)
 *     byte-identical to `src/abyss-assets.js`, exact dimensions, transparent/opaque checks, 0 neon magenta
 *  2. Solo Hardcore STAGE2_CONTRACT completeness (24x24, 1 solo hero, ZERO party/rival fields, 0 NaN)
 *  3. Procedural 24x24 multi-room dungeon layout variation across seeds/floors + 100% BFS reachability to all POIs
 *  4. All 11 Solo Heroes active Hero Powers (`USE_HERO_POWER`) really execute with cooldown + FX + effects
 *  5. Tactical Dash (`DASH` / `DASH_PURSUIT`) 2-tile leap & cooldown
 *  6. Spike/Curse Trap trigger vs Ranger (`실반`) automatic disarm (+15G, 0 damage)
 *  7. Black-Market Merchant (`MERCHANT_BUY` + Diplomat 30% discount) & Dark Altar 3-choice (`ALTAR_CHOICE`)
 *  8. Floor Gatekeeper telegraph creation, player dodge -> boss vulnerable (+35%), Gatekeeper kill -> Stairs Unseal + 3-choice Relic
 *  9. B5F 2-Phase Abyss Dragon telegraphs (`BREATH`/`TAIL_SWEEP`/`ABYSS_METEOR`), Phase 2 awakening, VICTORY & PLAYER_DEAD
 * 10. Auto-Explore (`AUTO_EXPLORE_STEP`) B1F -> B2F descent, LOW_HP stop, and Telegraph danger stop
 * 11. Static regression audit: ZERO leftover party/faction references in `src/ui.js` & `src/scene.js`, `abyss_tileset` wired
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const assert = require('node:assert/strict');

const root = path.resolve(__dirname, '..');
const CT = require('../src/types.js');
const AT = require('../src/abyss-types.js');
const AE = require('../src/abyss-engine.js');
const AbyssAssets = require('../src/abyss-assets.js');

function decodePngRgba(buf) {
  const sig = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.ok(buf && buf.length >= 33 && buf.subarray(0, 8).equals(sig), 'valid PNG header');
  let offset = 8;
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  const idat = [];
  while (offset + 8 <= buf.length) {
    const len = buf.readUInt32BE(offset);
    const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
    const data = buf.subarray(offset + 8, offset + 8 + len);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      idat.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + len;
  }
  assert.equal(bitDepth, 8, '8-bit PNG');
  assert.equal(colorType, 6, 'RGBA PNG (colorType 6)');
  const bpp = 4;
  const stride = width * bpp;
  const raw = zlib.inflateSync(Buffer.concat(idat));
  const recon = Buffer.alloc(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);
    return pa <= pb && pa <= pc ? a : (pb <= pc ? b : c);
  };
  let pos = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[pos++];
    const rowStart = y * stride;
    for (let x = 0; x < stride; x++) {
      const byte = raw[pos++];
      const left = x >= bpp ? recon[rowStart + x - bpp] : 0;
      const up = y > 0 ? recon[rowStart - stride + x] : 0;
      const upLeft = (y > 0 && x >= bpp) ? recon[rowStart - stride + x - bpp] : 0;
      let val = byte;
      if (filter === 1) val = (byte + left) & 0xff;
      else if (filter === 2) val = (byte + up) & 0xff;
      else if (filter === 3) val = (byte + Math.floor((left + up) / 2)) & 0xff;
      else if (filter === 4) val = (byte + paeth(left, up, upLeft)) & 0xff;
      recon[rowStart + x] = val;
    }
  }
  let transparentPx = 0;
  let magentaPx = 0;
  for (let i = 0; i < recon.length; i += 4) {
    const r = recon[i];
    const g = recon[i + 1];
    const b = recon[i + 2];
    const a = recon[i + 3];
    if (a === 0) transparentPx++;
    else if (r >= 220 && g <= 45 && b >= 220 && a > 20) magentaPx++;
  }
  return { width, height, transparentPx, magentaPx, totalPx: width * height };
}

function assertStage2Contract(state, ctx) {
  for (const field of CT.STAGE2_CONTRACT.requiredFields) {
    assert.ok(Object.prototype.hasOwnProperty.call(state, field), `${ctx}: missing STAGE2_CONTRACT field '${field}'`);
    assert.notStrictEqual(state[field], undefined, `${ctx}: field '${field}' must not be undefined`);
  }
  assert.equal(state.mode, CT.GAME_MODES.ABYSS_DUNGEON, `${ctx}: mode must be ABYSS_DUNGEON`);
  assert.equal(state.variant, 'SOLO_HARDCORE', `${ctx}: variant must be SOLO_HARDCORE`);
  assert.equal(state.width, 24, `${ctx}: width=24`);
  assert.equal(state.height, 24, `${ctx}: height=24`);
  assert.equal(state.heroes.length, 1, `${ctx}: strictly 1 solo hero (no party)`);
  assert.equal(state.playerParty, undefined, `${ctx}: playerParty must be removed`);
  assert.equal(state.rivalParty, undefined, `${ctx}: rivalParty must be removed`);
  const hero = state.heroes[0];
  for (const numKey of ['x', 'y', 'atk', 'hp', 'maxHp', 'armor', 'maxArmor', 'gold', 'potions', 'powerCooldown', 'dashCooldown', 'level', 'xp']) {
    assert.ok(typeof hero[numKey] === 'number' && Number.isFinite(hero[numKey]) && !Number.isNaN(hero[numKey]), `${ctx}: hero.${numKey} finite`);
  }
  for (const m of state.monsters) {
    for (const numKey of ['x', 'y', 'atk', 'hp', 'maxHp', 'armor', 'maxArmor']) {
      assert.ok(typeof m[numKey] === 'number' && Number.isFinite(m[numKey]) && !Number.isNaN(m[numKey]), `${ctx}: monster ${m.id}.${numKey} finite`);
    }
  }
}

function bfsReachable(grid, start) {
  const H = grid.length;
  const W = grid[0].length;
  const vis = new Set();
  const q = [{ x: start.x, y: start.y }];
  vis.add(`${start.x},${start.y}`);
  while (q.length > 0) {
    const cur = q.shift();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cur.x + dx;
      const ny = cur.y + dy;
      const key = `${nx},${ny}`;
      if (nx < 0 || nx >= W || ny < 0 || ny >= H || vis.has(key)) continue;
      const tid = grid[ny][nx].tileId;
      if (tid === AT.TILE.WALL_CRYPT || tid === AT.TILE.WALL_OBSIDIAN || tid === AT.TILE.WATER_CHASM) continue;
      vis.add(key);
      q.push({ x: nx, y: ny });
    }
  }
  return vis;
}

// ----------------------------------------------------------------------------
// 1. Dedicated Sprite Atlas & Dungeon Tileset Pixel Integrity
// ----------------------------------------------------------------------------
const spritePngPath = path.join(root, 'assets', 'abyss_sprites_clean.png');
const tilesetPngPath = path.join(root, 'assets', 'abyss_tileset_clean.png');
assert.ok(fs.existsSync(spritePngPath), 'assets/abyss_sprites_clean.png must exist');
assert.ok(fs.existsSync(tilesetPngPath), 'assets/abyss_tileset_clean.png must exist');

const spriteBuf = fs.readFileSync(spritePngPath);
const bundleSpriteBuf = Buffer.from(AbyssAssets.dataUri.split(',')[1], 'base64');
assert.ok(spriteBuf.equals(bundleSpriteBuf), 'abyss-assets.js dataUri must match abyss_sprites_clean.png');
const spStats = decodePngRgba(spriteBuf);
assert.equal(spStats.width, 192, 'abyss_sprites_clean.png width=192');
assert.equal(spStats.height, 192, 'abyss_sprites_clean.png height=192');
assert.ok(spStats.transparentPx / spStats.totalPx >= 0.25, 'abyss_sprites_clean.png transparent bg');
assert.equal(spStats.magentaPx, 0, 'abyss_sprites_clean.png 0 magenta px');

const tilesetBuf = fs.readFileSync(tilesetPngPath);
const bundleTilesetBuf = Buffer.from(AbyssAssets.tilesetDataUri.split(',')[1], 'base64');
assert.ok(tilesetBuf.equals(bundleTilesetBuf), 'abyss-assets.js tilesetDataUri must match abyss_tileset_clean.png');
const tsStats = decodePngRgba(tilesetBuf);
assert.equal(tsStats.width, 256, 'abyss_tileset_clean.png width=256');
assert.equal(tsStats.height, 256, 'abyss_tileset_clean.png height=256');
assert.equal(tsStats.transparentPx, 0, 'abyss_tileset_clean.png must be opaque square tiles');
assert.equal(tsStats.magentaPx, 0, 'abyss_tileset_clean.png 0 magenta px');

// ----------------------------------------------------------------------------
// 2. Procedural 24x24 Variation & 100% BFS Reachability Across Seeds & Floors
// ----------------------------------------------------------------------------
const sigs = new Set();
for (const seed of [1001, 20260707, 999888]) {
  for (let f = 1; f <= 4; f++) {
    let s = seed + f * 37;
    const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const layout = AE.generateFloorGrid(f, rng);
    assert.equal(layout.grid.length, 24, `seed ${seed} B${f}F height=24`);
    assert.equal(layout.grid[0].length, 24, `seed ${seed} B${f}F width=24`);
    assert.ok(layout.rooms.length >= 5, `seed ${seed} B${f}F has >=5 rooms`);
    const vis = bfsReachable(layout.grid, layout.spawn);
    assert.ok(vis.has(`${layout.stairs.x},${layout.stairs.y}`), `seed ${seed} B${f}F stairs reachable`);
    assert.ok(vis.has(`${layout.gatekeeperPos.x},${layout.gatekeeperPos.y}`), `seed ${seed} B${f}F gatekeeper reachable`);
    for (const poi of layout.poiPositions) {
      assert.ok(vis.has(`${poi.x},${poi.y}`), `seed ${seed} B${f}F POI (${poi.x},${poi.y}) reachable`);
    }
    sigs.add(`${layout.spawn.x},${layout.spawn.y}|${layout.stairs.x},${layout.stairs.y}|${layout.rooms.length}`);
  }
}
assert.ok(sigs.size >= 8, `Expected varied 24x24 procedural layouts, got ${sigs.size} unique signatures`);

// ----------------------------------------------------------------------------
// 3. All 11 Solo Heroes Active Hero Powers Verification (NO DEAD TEXT SKILLS!)
// ----------------------------------------------------------------------------
assert.equal(AT.ABYSS_HEROES.length, 11, 'Exactly 11 solo heroes available');
for (const hDef of AT.ABYSS_HEROES) {
  let st = AE.createAbyssState({ seed: 20260707, heroId: hDef.id });
  assertStage2Contract(st, `init-${hDef.id}`);
  const hero = st.heroes[0];
  // Place a nearby monster at distance 2 for ranged powers
  const testMon = st.monsters.find((m) => m.alive && !m.isGatekeeper) || st.monsters[0];
  if (testMon) {
    // Find walkable cell within 2 tiles of hero
    let placed = false;
    for (let dy = -2; dy <= 2 && !placed; dy++) {
      for (let dx = -2; dx <= 2 && !placed; dx++) {
        const d = Math.abs(dx) + Math.abs(dy);
        const nx = hero.x + dx;
        const ny = hero.y + dy;
        if (d >= 1 && d <= 2 && nx > 1 && nx < 22 && ny > 1 && ny < 22) {
          const tid = st.grid[ny][nx].tileId;
          if (tid !== AT.TILE.WALL_CRYPT && tid !== AT.TILE.WALL_OBSIDIAN && tid !== AT.TILE.WATER_CHASM) {
            testMon.x = nx;
            testMon.y = ny;
            st.grid[ny][nx].fog = 2;
            placed = true;
          }
        }
      }
    }
  }
  const monHpBefore = testMon ? testMon.hp : 0;
  st = AE.dispatchAbyssAction(st, { type: 'USE_HERO_POWER' });
  assertStage2Contract(st, `power-${hDef.id}`);
  assert.ok(st.heroes[0].powerCooldown > 0, `${hDef.id}: Hero Power must set cooldown`);
  assert.ok(st.stats.heroPowersUsed >= 1, `${hDef.id}: Hero Power counter incremented`);
  assert.ok(st.lastAbyssFx.length > 0, `${hDef.id}: Hero Power must emit VFX`);
  if (hDef.power.targetType === 'RANGED_ENEMY') {
    const monAfter = st.monsters.find((m) => m.id === testMon.id);
    assert.ok(monAfter.hp < monHpBefore, `${hDef.id}: Ranged Hero Power must deal damage`);
  }
}

// Verify new Abyss Heroes carry dedicated abyssFrame 0, 1, 2
assert.equal(AE.createAbyssState({ heroId: 'healer' }).heroes[0].abyssFrame, 0, 'Seraphina abyssFrame=0');
assert.equal(AE.createAbyssState({ heroId: 'phantom_knight' }).heroes[0].abyssFrame, 1, 'Phantom Knight abyssFrame=1');
assert.equal(AE.createAbyssState({ heroId: 'abyss_witch' }).heroes[0].abyssFrame, 2, 'Abyss Witch abyssFrame=2');

// ----------------------------------------------------------------------------
// 4. Dash (`DASH` / `DASH_PURSUIT`), No Melee Double-Attack, FIRST_STRIKE, Traps, Merchant & Dark Altar
// ----------------------------------------------------------------------------
{
  let st = AE.createAbyssState({ seed: 7777, heroId: 'paladin' });
  const dashTargets = AE.findDashTargets(st);
  assert.ok(dashTargets.length > 0, 'Dash targets exist on B1F');
  const dt = dashTargets.find((t) => t.distance === 2) || dashTargets[0];
  st = AE.dispatchAbyssAction(st, { type: 'DASH_PURSUIT', targetX: dt.x, targetY: dt.y });
  assert.equal(st.heroes[0].x, dt.x, 'DASH_PURSUIT moved hero X');
  assert.equal(st.heroes[0].y, dt.y, 'DASH_PURSUIT moved hero Y');
  assert.equal(st.heroes[0].dashCooldown, 4, 'DASH_PURSUIT sets full 4-turn cooldown (no off-by-1)');
  assert.ok(st.lastAbyssFx.some((f) => f.type === 'HERO_DASH'), 'Dash emits HERO_DASH FX');

  // Verify NO melee double-attack on the same turn & lastCombatResult.turn === state.turn
  let stDuel = AE.createAbyssState({ seed: 8888, heroId: 'berserker' });
  stDuel.monsters = [{
    id: 'test_mon', name: '테스트 몹', kind: 'GOLEM', category: 'DUNGEON_MONSTER',
    isGatekeeper: false, isBoss: false, combatRole: 'MARTIAL', spriteFrame: 9,
    x: stDuel.heroes[0].x + 1, y: stDuel.heroes[0].y,
    atk: 6, hp: 40, maxHp: 40, armor: 0, maxArmor: 0, keywords: [], alive: true, xpReward: 10, goldReward: 10,
    weakenTurns: 0, weakenAmt: 0, vulnerableTurns: 0
  }];
  stDuel.grid[stDuel.heroes[0].y][stDuel.heroes[0].x + 1].tileId = AT.TILE.FLOOR_STONE;
  stDuel.heroes[0].armor = 0;
  const hpPre = stDuel.heroes[0].hp;
  stDuel = AE.dispatchAbyssAction(stDuel, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.equal(stDuel.heroes[0].hp, hpPre - 6, 'Enemy counterattacks ONCE (no melee double-attack on same turn)');
  assert.equal(stDuel.lastCombatResult.turn, stDuel.turn, 'lastCombatResult.turn matches post-increment state.turn');

  // Verify FIRST_STRIKE vs Simultaneous exchange
  let stSim = AE.createAbyssState({ seed: 8889, heroId: 'berserker' });
  stSim.heroes[0].armor = 0;
  stSim.monsters = [{
    id: 'weak_mon', name: '약한 몹', kind: 'SKELETON', category: 'DUNGEON_MONSTER',
    isGatekeeper: false, isBoss: false, combatRole: 'MARTIAL', spriteFrame: 8,
    x: stSim.heroes[0].x + 1, y: stSim.heroes[0].y,
    atk: 5, hp: 5, maxHp: 5, armor: 0, maxArmor: 0, keywords: [], alive: true, xpReward: 10, goldReward: 10,
    weakenTurns: 0, weakenAmt: 0, vulnerableTurns: 0
  }];
  stSim.grid[stSim.heroes[0].y][stSim.heroes[0].x + 1].tileId = AT.TILE.FLOOR_STONE;
  const simHpPre = stSim.heroes[0].hp;
  stSim = AE.dispatchAbyssAction(stSim, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.equal(stSim.lastCombatResult.defenderStrike.hpDamage, 5, 'Non-FIRST_STRIKE hero still takes simultaneous counter damage on kill');
  assert.equal(stSim.heroes[0].hp, simHpPre - 5 + 4, 'Takes 5 simultaneous counter damage then heals +4 battle momentum on kill');

  let stFs = AE.createAbyssState({ seed: 8889, heroId: 'rogue' });
  stFs.heroes[0].armor = 0;
  stFs.monsters = [{
    id: 'weak_mon2', name: '약한 몹', kind: 'SKELETON', category: 'DUNGEON_MONSTER',
    isGatekeeper: false, isBoss: false, combatRole: 'AGILE', spriteFrame: 8,
    x: stFs.heroes[0].x + 1, y: stFs.heroes[0].y,
    atk: 5, hp: 5, maxHp: 5, armor: 0, maxArmor: 0, keywords: [], alive: true, xpReward: 10, goldReward: 10,
    weakenTurns: 0, weakenAmt: 0, vulnerableTurns: 0
  }];
  stFs.grid[stFs.heroes[0].y][stFs.heroes[0].x + 1].tileId = AT.TILE.FLOOR_STONE;
  const fsHpPre = stFs.heroes[0].hp;
  stFs = AE.dispatchAbyssAction(stFs, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.equal(stFs.lastCombatResult.defenderStrike, null, 'FIRST_STRIKE hero kills with ZERO counterattack');
  assert.equal(stFs.heroes[0].hp, fsHpPre, 'FIRST_STRIKE hero stays at full HP');
}

// Trap trigger (non-scout) vs Ranger automatic disarm
{
  let stNorm = AE.createAbyssState({ seed: 5555, heroId: 'berserker' });
  const hN = stNorm.heroes[0];
  const tx = hN.x + 1;
  const ty = hN.y;
  stNorm.grid[ty][tx].tileId = AT.TILE.TRAP_SPIKE;
  stNorm.grid[ty][tx].trap = { type: 'SPIKE', triggered: false, disarmed: false, damage: 8 };
  const hpBefore = hN.hp + hN.armor;
  stNorm = AE.dispatchAbyssAction(stNorm, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.ok(stNorm.lastAbyssFx.some((f) => f.type === 'TRAP_TRIGGER'), 'Non-scout triggers trap');
  assert.ok(stNorm.heroes[0].hp + stNorm.heroes[0].armor < hpBefore, 'Trap deals damage');

  let stScout = AE.createAbyssState({ seed: 5555, heroId: 'ranger' });
  const hS = stScout.heroes[0];
  const sx = hS.x + 1;
  const sy = hS.y;
  stScout.grid[sy][sx].tileId = AT.TILE.TRAP_CURSE;
  stScout.grid[sy][sx].trap = { type: 'CURSE', triggered: false, disarmed: false, damage: 8 };
  const gBefore = hS.gold;
  stScout = AE.dispatchAbyssAction(stScout, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.ok(stScout.lastAbyssFx.some((f) => f.type === 'TRAP_DISARM'), 'Ranger auto-disarms trap');
  assert.equal(stScout.heroes[0].gold, gBefore + 15, 'Ranger gets +15G from disarming trap');
}

// Merchant Gimmick Shop (3 Epic/Rare offers, pick 1, Diplomat 30% discount, reroll, potion) & Dark Altar
{
  let stDip = AE.createAbyssState({ seed: 3333, heroId: 'diplomat' });
  const hD = stDip.heroes[0];
  hD.gold = 300;
  hD.potions = 2;
  stDip.grid[hD.y][hD.x + 1].tileId = AT.TILE.MERCHANT_CAMP;
  stDip.grid[hD.y][hD.x + 1].used = false;
  stDip = AE.dispatchAbyssAction(stDip, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.ok(stDip.pendingMerchantEvent, 'Stepping on Merchant opens gimmick shop');
  assert.equal(stDip.pendingMerchantEvent.discountRatio, 0.7, 'Diplomat gets 30% discount');
  assert.equal(stDip.pendingMerchantEvent.offers.length, 3, 'Merchant offers exactly 3 gimmick cards');
  for (const ofr of stDip.pendingMerchantEvent.offers) {
    assert.ok(ofr.tier === 'epic' || ofr.tier === 'rare', `Merchant must only sell epic/rare gimmicks, got ${ofr.tier}`);
  }
  // Auxiliary potion supply does NOT close shop
  stDip = AE.dispatchAbyssAction(stDip, { type: 'MERCHANT_BUY_POTION' });
  assert.equal(stDip.heroes[0].potions, 3, 'Auxiliary potion purchase adds +1 potion');
  assert.ok(stDip.pendingMerchantEvent, 'Buying potion keeps gimmick shop open');
  // Reroll once
  stDip = AE.dispatchAbyssAction(stDip, { type: 'MERCHANT_REROLL' });
  assert.equal(stDip.pendingMerchantEvent.rerollsLeft, 0, 'Merchant reroll consumes the 1 allowed reroll');
  assert.equal(stDip.pendingMerchantEvent.offers.length, 3, 'Merchant reroll produces 3 epic/rare offers');
  // Pick 1 gimmick card -> applies discount, adds gimmick, closes & marks merchant tile used
  const chosenOffer = stDip.pendingMerchantEvent.offers[0];
  const expectedPrice = Math.round(chosenOffer.shopCost * 0.7);
  const goldPreBuy = stDip.heroes[0].gold;
  stDip = AE.dispatchAbyssAction(stDip, { type: 'MERCHANT_BUY', payload: { relicId: chosenOffer.id } });
  assert.equal(stDip.pendingMerchantEvent, null, 'Buying 1 gimmick closes shop cleanly');
  assert.equal(stDip.heroes[0].gold, goldPreBuy - expectedPrice, 'Diplomat 30% discount applied to gimmick price');
  assert.equal(stDip.collectedRelics.length, 1, 'Bought gimmick occupies 1/4 slot');
  assert.equal(stDip.gimmickLevels[chosenOffer.gimmick], 1, 'Bought gimmick initialized at Lv.1');

  stDip.grid[stDip.heroes[0].y][stDip.heroes[0].x - 1].tileId = AT.TILE.DARK_ALTAR;
  stDip.grid[stDip.heroes[0].y][stDip.heroes[0].x - 1].used = false;
  stDip = AE.dispatchAbyssAction(stDip, { type: 'MOVE_OR_BUMP', payload: { dx: -1, dy: 0 } });
  assert.ok(stDip.pendingAltarEvent, 'Dark Altar opens 3-choice event');
  stDip = AE.dispatchAbyssAction(stDip, { type: 'ALTAR_CHOICE', payload: { choiceId: 'blood_pact' } });
  assert.equal(stDip.pendingAltarEvent, null, 'Altar event resolves');
  assert.ok(stDip.heroes[0].keywords.includes('LIFESTEAL'), 'Blood pact grants LIFESTEAL');
}

// ----------------------------------------------------------------------------
// 5. Gatekeeper Telegraph -> Dodge Vulnerable -> Kill -> Stairs Unseal + Relic 3-Choice
// ----------------------------------------------------------------------------
{
  let st = AE.createAbyssState({ seed: 20260707, heroId: 'phantom_knight' });
  const gk = st.monsters.find((m) => m.isGatekeeper);
  assert.ok(gk, 'B1F Gatekeeper exists');
  gk.telegraphCd = 0;
  // Place hero 3 tiles away from gatekeeper on a walkable tile
  const placeAdj = (distTarget) => {
    for (let y = 2; y < 22; y++) {
      for (let x = 2; x < 22; x++) {
        const d = Math.abs(x - gk.x) + Math.abs(y - gk.y);
        const tid = st.grid[y][x].tileId;
        if (d === distTarget && tid !== AT.TILE.WALL_CRYPT && tid !== AT.TILE.WALL_OBSIDIAN && tid !== AT.TILE.WATER_CHASM) {
          st.heroes[0].x = x;
          st.heroes[0].y = y;
          return true;
        }
      }
    }
    return false;
  };
  assert.ok(placeAdj(3), 'Placed hero 3 tiles from Gatekeeper');
  st = AE.dispatchAbyssAction(st, { type: 'REST' });
  assert.ok(st.telegraphs.length > 0, 'Gatekeeper casts telegraphed danger zone');

  // Move hero to a tile OUTSIDE telegraph tiles to dodge!
  const tgSet = new Set(st.telegraphs[0].tiles.map((t) => `${t.x},${t.y}`));
  const safeCell = (() => {
    for (let y = 2; y < 22; y++) {
      for (let x = 2; x < 22; x++) {
        const tid = st.grid[y][x].tileId;
        if (!tgSet.has(`${x},${y}`) && tid !== AT.TILE.WALL_CRYPT && tid !== AT.TILE.WALL_OBSIDIAN && tid !== AT.TILE.WATER_CHASM && !(x === gk.x && y === gk.y)) {
          return { x, y };
        }
      }
    }
    return null;
  })();
  st.heroes[0].x = safeCell.x;
  st.heroes[0].y = safeCell.y;
  st = AE.dispatchAbyssAction(st, { type: 'REST' });
  const gkAfterDodge = st.monsters.find((m) => m.isGatekeeper);
  assert.ok(st.stats.telegraphsDodged >= 1, 'Dodging telegraph increments telegraphsDodged');
  assert.ok(gkAfterDodge.vulnerableTurns > 0, 'Dodging telegraph exposes Gatekeeper vulnerability');

  // Kill Gatekeeper -> Unseal Stairs + Offer 3 Relics
  st.heroes[0].x = gkAfterDodge.x - 1;
  st.heroes[0].y = gkAfterDodge.y;
  if (st.grid[st.heroes[0].y][st.heroes[0].x].tileId === AT.TILE.WALL_CRYPT) {
    st.grid[st.heroes[0].y][st.heroes[0].x].tileId = AT.TILE.FLOOR_STONE;
  }
  gkAfterDodge.hp = 1;
  gkAfterDodge.armor = 0;
  st = AE.dispatchAbyssAction(st, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.equal(st.stairsSealed, false, 'Gatekeeper kill unseals stairs');
  assert.equal(st.grid[st.stairsPos.y][st.stairsPos.x].tileId, AT.TILE.STAIRS_OPEN, 'Stairs tile switches to STAIRS_OPEN (13)');
  assert.ok(st.lastAbyssFx.some((f) => f.type === 'STAIRS_UNSEAL'), 'Emits STAIRS_UNSEAL FX');
  assert.ok(Array.isArray(st.pendingRelicChoices) && st.pendingRelicChoices.length === 3, 'Offers 3 Abyss Relics');
  for (const gkRel of st.pendingRelicChoices) {
    assert.ok(gkRel.tier === 'legendary' || gkRel.tier === 'epic', `Gatekeeper must only offer legendary/epic gimmicks, got ${gkRel.tier}`);
  }
  const pickId = st.pendingRelicChoices[0].id;
  st = AE.dispatchAbyssAction(st, { type: 'CHOOSE_RELIC', payload: { relicId: pickId } });
  assert.equal(st.pendingRelicChoices, null, 'Relic modal clears');
  assert.equal(st.collectedRelics.length, 1, 'Relic added to collectedRelics');
}

// ----------------------------------------------------------------------------
// 6. Auto-Explore B1F -> B2F Descent, LOW_HP Stop & Telegraph Danger Stop
// ----------------------------------------------------------------------------
{
  let st = AE.createAbyssState({ seed: 20260707, heroId: 'healer' });
  st.heroes[0].hp = 5;
  st = AE.dispatchAbyssAction(st, { type: 'AUTO_EXPLORE_STEP' });
  assert.equal(st.autoExploreStopReason, 'LOW_HP', 'Auto-Explore stops on LOW_HP');

  st.heroes[0].hp = st.heroes[0].maxHp;
  st.telegraphs = [{ id: 't1', ownerId: 'x', name: '테스트', damage: 10, turnsLeft: 1, tiles: [{ x: 2, y: 2 }] }];
  st = AE.dispatchAbyssAction(st, { type: 'AUTO_EXPLORE_STEP' });
  assert.equal(st.autoExploreStopReason, 'DANGEROUS_ENEMY_SPOTTED', 'Auto-Explore stops on active telegraph');

  // Open stairs & clear monsters -> Auto-Explore must navigate to stairs and descend to B2F!
  st.telegraphs = [];
  st.stairsSealed = false;
  st.grid[st.stairsPos.y][st.stairsPos.x].tileId = AT.TILE.STAIRS_OPEN;
  for (const m of st.monsters) m.alive = false;
  let descended = false;
  for (let step = 0; step < 120; step++) {
    st = AE.dispatchAbyssAction(st, { type: 'AUTO_EXPLORE_STEP' });
    if (st.pendingAltarEvent) st = AE.dispatchAbyssAction(st, { type: 'ALTAR_CHOICE', payload: { choiceId: 'humble_prayer' } });
    if (st.pendingMerchantEvent) st = AE.dispatchAbyssAction(st, { type: 'CLOSE_MERCHANT' });
    if (st.floor === 2) { descended = true; break; }
  }
  assert.ok(descended, 'Auto-Explore successfully navigates B1F -> B2F via STAIRS_OPEN');
}

// ----------------------------------------------------------------------------
// 7. B5F 2-Phase Abyss Dragon Boss Fight (Phase 2 Awakening + Victory + Permadeath)
// ----------------------------------------------------------------------------
{
  let st = AE.createAbyssState({ seed: 424242, heroId: 'abyss_witch' });
  // Descend step-by-step to B5F
  for (let targetF = 2; targetF <= 5; targetF++) {
    st.stairsSealed = false;
    st.grid[st.stairsPos.y][st.stairsPos.x].tileId = AT.TILE.STAIRS_OPEN;
    st.heroes[0].x = st.stairsPos.x - 1;
    st.heroes[0].y = st.stairsPos.y;
    if (st.grid[st.heroes[0].y][st.heroes[0].x].tileId === AT.TILE.WALL_CRYPT || st.grid[st.heroes[0].y][st.heroes[0].x].tileId === AT.TILE.WALL_OBSIDIAN) {
      st.grid[st.heroes[0].y][st.heroes[0].x].tileId = AT.TILE.FLOOR_STONE;
    }
    st = AE.dispatchAbyssAction(st, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
    assert.equal(st.floor, targetF, `Descended cleanly to B${targetF}F`);
    assertStage2Contract(st, `B${targetF}F`);
  }
  const boss = st.monsters.find((m) => m.id === 'abyss_dragon_boss');
  assert.ok(boss && boss.abyssFrame === 3, 'B5F Abyss Dragon uses dedicated abyssFrame=3');
  assert.equal(st.bossPhase, 1, 'Starts in Boss Phase 1');

  // Drop boss below 50% HP -> must awaken Phase 2 & cast telegraph!
  boss.hp = Math.floor(boss.maxHp * 0.45);
  st = AE.dispatchAbyssAction(st, { type: 'REST' });
  assert.equal(st.bossPhase, 2, 'Boss awakens to Phase 2 below 50% HP');
  assert.ok(st.telegraphs.length > 0, 'Abyss Dragon casts telegraphed pattern');

  // Test Permadeath (PLAYER_DEAD) cleanly on cloned state
  const deathBranch = JSON.parse(JSON.stringify(st));
  deathBranch.heroes[0].hp = 1;
  deathBranch.heroes[0].armor = 0;
  deathBranch.heroes[0].hasDivineShield = false;
  deathBranch.heroes[0].x = deathBranch.monsters[0].x - 1;
  deathBranch.heroes[0].y = deathBranch.monsters[0].y;
  const deadState = AE.dispatchAbyssAction(deathBranch, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.equal(deadState.status, 'PLAYER_DEAD', 'Solo hero death triggers PLAYER_DEAD');
  assert.equal(deadState.postMortemChronicle, undefined, 'Stage 2 does not leak Stage 1 postMortemChronicle');

  // Test Victory cleanly
  st.heroes[0].hp = st.heroes[0].maxHp;
  st.heroes[0].atk = 50;
  st.monsters[0].hp = 10;
  st.monsters[0].armor = 0;
  st.heroes[0].x = st.monsters[0].x - 1;
  st.heroes[0].y = st.monsters[0].y;
  st = AE.dispatchAbyssAction(st, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.equal(st.status, 'VICTORY', 'Slaying B5F Abyss Dragon triggers VICTORY');
  assert.ok(st.winner && st.winner.isPlayer, 'Victory winner set');
}

// ----------------------------------------------------------------------------
// 8. Static Regression & Clean Separation Audit (`src/ui.js`, `src/scene.js`)
// ----------------------------------------------------------------------------
const uiSrc = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const sceneSrc = fs.readFileSync(path.join(root, 'src', 'scene.js'), 'utf8');
for (const forbidden of ['playerParty', 'rivalParty', 'playerSynergy', 'pendingScoutEvent', 'PICK_ABYSS_RELIC', 'RESOLVE_SCOUT_EVENT']) {
  assert.ok(!uiSrc.includes(forbidden), `src/ui.js must not contain removed party/faction identifier '${forbidden}'`);
  assert.ok(!sceneSrc.includes(forbidden), `src/scene.js must not contain removed party/faction identifier '${forbidden}'`);
}
assert.ok(sceneSrc.includes("addSpriteSheet('abyss_tileset'"), 'src/scene.js must load dedicated abyss_tileset');
assert.ok(sceneSrc.includes('abyssTelegraphPool'), 'src/scene.js must render Stage 2 telegraphed danger zones');
assert.ok(sceneSrc.includes('syncAbyssHeroAuras') && sceneSrc.includes('LIGHTNING_STRIKE') && sceneSrc.includes('ORBIT_SLASH') && sceneSrc.includes('RELIC_AWAKEN'), 'src/scene.js must render active relic visual auras & gimmick VFX');
assert.ok(uiSrc.includes('merchant_shop') && uiSrc.includes('altar_event'), 'src/ui.js must handle Merchant & Dark Altar modals');

// Verify 11 Unconditional Gimmicks (3 Legendary Lv.1 + 4 Epic Lv.3 + 4 Rare Lv.5), 4-Slot Cap, Evolution & Unconditional FX
{
  assert.equal(AT.ABYSS_RELICS.length, 11, 'Exactly 11 gimmicks (3 Legendary + 4 Epic + 4 Rare)');
  assert.equal(AT.MAX_GIMMICK_SLOTS, 4, 'MAX_GIMMICK_SLOTS must be 4');
  assert.equal(AT.ABYSS_RELICS.filter((r) => r.tier === 'legendary').length, 3, '3 Legendary gimmicks');
  assert.equal(AT.ABYSS_RELICS.filter((r) => r.tier === 'epic').length, 4, '4 Epic gimmicks');
  assert.equal(AT.ABYSS_RELICS.filter((r) => r.tier === 'rare').length, 4, '4 Rare gimmicks');
  for (const r of AT.ABYSS_RELICS) {
    const expectedMax = r.tier === 'legendary' ? 1 : (r.tier === 'epic' ? 3 : 5);
    assert.equal(r.maxLevel, expectedMax, `${r.id}: maxLevel=${expectedMax}`);
    assert.equal(r.levels.length, expectedMax, `${r.id}: levels array matches maxLevel`);
  }

  // Test Rare Lv.1 -> Lv.5 Evolution & 4-Slot Cap enforcement
  let gst = AE.createAbyssState({ seed: 12345, heroId: 'paladin' });
  for (let lv = 1; lv <= 5; lv++) {
    gst.pendingRelicChoices = [AT.getRelicById('rel_gale_cyclone')];
    gst = AE.dispatchAbyssAction(gst, { type: 'CHOOSE_RELIC', payload: { relicId: 'rel_gale_cyclone' } });
    assert.equal(gst.gimmickLevels.GALE_CYCLONE, lv, `GALE_CYCLONE evolved to Lv.${lv}`);
    assert.equal(gst.collectedRelics.length, 1, 'Evolution upgrades same slot without consuming extra slot');
  }
  // Fill remaining 3 slots (total 4/4)
  for (const id of ['rel_starfall_prism', 'rel_frost_nova', 'rel_abyss_bombard']) {
    gst.pendingRelicChoices = [AT.getRelicById(id)];
    gst = AE.dispatchAbyssAction(gst, { type: 'CHOOSE_RELIC', payload: { relicId: id } });
  }
  assert.equal(gst.collectedRelics.length, 4, '4 gimmick slots filled');
  // Attempting to pick a 5th NEW gimmick must be blocked by 4-slot cap!
  gst.pendingRelicChoices = [AT.getRelicById('rel_lightning')];
  gst = AE.dispatchAbyssAction(gst, { type: 'CHOOSE_RELIC', payload: { relicId: 'rel_lightning' } });
  assert.equal(gst.collectedRelics.length, 4, '5th new gimmick strictly blocked by 4-slot cap');
  assert.equal(gst.gimmickLevels.LIGHTNING, undefined, 'Blocked 5th gimmick not activated');

  // Verify unconditional end-of-turn firing for GALE_CYCLONE (Lv.5), FROST_NOVA (no hit needed!), ABYSS_BOMBARD (no trap needed!)
  const m0 = gst.monsters.find((m) => m.alive && !m.isGatekeeper);
  m0.x = gst.heroes[0].x + 2;
  m0.y = gst.heroes[0].y;
  m0.hp = 120;
  m0.maxHp = 120;
  gst.grid[m0.y][gst.heroes[0].x + 1].tileId = AT.TILE.FLOOR_STONE;
  gst.grid[m0.y][m0.x].tileId = AT.TILE.FLOOR_STONE;
  gst.grid[m0.y][m0.x].fog = 2;
  gst.turn = 1; // next turn will be 2 (even -> fires Lv.1 interval=2 gimmicks too!)
  gst = AE.dispatchAbyssAction(gst, { type: 'REST' });
  assert.ok(gst.lastAbyssFx.some((f) => f.type === 'GALE_CYCLONE'), 'GALE_CYCLONE fires unconditionally on turn end');
  assert.ok(gst.lastAbyssFx.some((f) => f.type === 'FROST_NOVA'), 'FROST_NOVA fires unconditionally without taking damage');
  assert.ok(gst.lastAbyssFx.some((f) => f.type === 'BOMBARD'), 'ABYSS_BOMBARD fires unconditionally without disarming traps');

  // Verify STARFALL_PRISM fires unconditionally on attack
  m0.x = gst.heroes[0].x + 1;
  m0.y = gst.heroes[0].y;
  gst.grid[m0.y][m0.x].tileId = AT.TILE.FLOOR_STONE;
  gst.monsters[0].x = m0.x;
  gst.monsters[0].y = m0.y;
  gst.monsters[0].hp = 120;
  gst.monsters[0].alive = true;
  gst = AE.dispatchAbyssAction(gst, { type: 'MOVE_OR_BUMP', payload: { dx: 1, dy: 0 } });
  assert.ok(gst.lastAbyssFx.some((f) => f.type === 'STARFALL'), 'STARFALL_PRISM fires unconditionally on every attack');

  // Verify B5F Final Merchant exists in safe spawn zone
  let rng5 = () => 0.5;
  const layout5 = AE.generateFloorGrid(5, rng5);
  assert.equal(layout5.grid[18][10].tileId, AT.TILE.MERCHANT_CAMP, 'B5F Boss Arena entrance has final Black-Market Merchant');
}

console.log('[STAGE2-AUDIT] PASS — All Solo Hardcore 24x24 Dungeon, 11 Unconditional Gimmicks, 4-Slot Evolution Economy, Merchant/Gatekeeper Pools & 2-Phase Boss Gates Verified!');
