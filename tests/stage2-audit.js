/**
 * Other Heroes — Stage 2 (Abyssal Dungeon) Contract & End-to-End Playthrough Audit (`tests/stage2-audit.js`)
 * Verifies:
 *  1. Dedicated Stage 2 sprite asset (`assets/abyss_sprites_clean.png` <-> `src/abyss-assets.js` byte identity, 192x192 RGBA, 0 neon magenta)
 *  2. STAGE2_CONTRACT.requiredFields completeness + 0 NaN/undefined HUD fields
 *  3. Procedural floor layout variation across seeds/floors + 100% BFS connectivity to all POIs
 *  4. Role-based formation (Tank leads, Healer Slot 2, abyssFrame 0/1/2/3)
 *  5. Trap trigger (`TRAP_TRIGGER`) vs Scout (`SCOUT` 실반) automatic disarm (`TRAP_DISARM`)
 *  6. B1F Scout 3-choice event, Gatekeeper -> `STAIRS_UNSEAL` + 3-choice Abyss Relic, Companion VFX (`COMPANION_BOLT`, `HEAL_WAVE`, `SYNERGY_BURST`)
 *  7. Leader handoff on death, B3F rival defeat non-softlock, 3-hero wipe (`PLAYER_DEAD`), B5F Abyss Dragon kill (`VICTORY`)
 *  8. Auto-Explore (`AUTO_EXPLORE_STEP`) descending B1F -> B2F + `autoExploreStopReason === 'LOW_HP'`
 *  9. Static regression & Stage 1 -> Stage 2 leak prevention in `src/ui.js` and `src/scene.js`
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
  assert.equal(state.width, CT.STAGE2_CONTRACT.mapWidth, `${ctx}: width=18`);
  assert.equal(state.height, CT.STAGE2_CONTRACT.mapHeight, `${ctx}: height=18`);
  for (const u of state.playerParty) {
    for (const numKey of ['x', 'y', 'atk', 'hp', 'maxHp', 'armor', 'maxArmor', 'gold', 'potions', 'powerCooldown']) {
      assert.ok(typeof u[numKey] === 'number' && Number.isFinite(u[numKey]) && !Number.isNaN(u[numKey]), `${ctx}: unit ${u.id}.${numKey} finite`);
    }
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
      if (grid[ny][nx].tileId === AE.TILE.WALL) continue;
      vis.add(key);
      q.push({ x: nx, y: ny });
    }
  }
  return vis;
}

// ----------------------------------------------------------------------------
// 1. Dedicated Stage 2 Sprite Bundle & Pixel Integrity
// ----------------------------------------------------------------------------
const abyssPngPath = path.join(root, 'assets', 'abyss_sprites_clean.png');
assert.ok(fs.existsSync(abyssPngPath), 'assets/abyss_sprites_clean.png must exist');
assert.ok(fs.existsSync(path.join(root, 'src', 'abyss-assets.js')), 'src/abyss-assets.js must exist');
const pngBuf = fs.readFileSync(abyssPngPath);
const bundleBuf = Buffer.from(AbyssAssets.dataUri.split(',')[1], 'base64');
assert.ok(pngBuf.equals(bundleBuf), 'src/abyss-assets.js must be byte-identical to assets/abyss_sprites_clean.png');
const pngStats = decodePngRgba(pngBuf);
assert.equal(pngStats.width, 192, 'abyss_sprites_clean.png width must be 192');
assert.equal(pngStats.height, 192, 'abyss_sprites_clean.png height must be 192');
assert.ok(pngStats.transparentPx / pngStats.totalPx >= 0.25, 'abyss_sprites_clean.png must have transparent background');
assert.equal(pngStats.magentaPx, 0, `abyss_sprites_clean.png must have 0 residual neon magenta pixels (found ${pngStats.magentaPx})`);
assert.equal(AT.PROLOGUE_SLIDES.length, 2, 'Prologue must have 2 non-spoiler slides');
assert.ok(AT.ABYSS_RELICS.length >= 7, 'Must have 7+ Abyss Relics');

// ----------------------------------------------------------------------------
// 2. Procedural Floor Variation + BFS 100% Connectivity
// ----------------------------------------------------------------------------
const layoutHashes = new Set();
for (const seed of [101, 202, 303, 404]) {
  for (let fl = 1; fl <= 4; fl++) {
    let s = (seed + fl * 97) >>> 0;
    const rng = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
    const lay = AE.generateFloorGrid(fl, rng);
    const sig = lay.grid.map(row => row.map(c => c.tileId).join('')).join('|');
    layoutHashes.add(sig);

    const reach = bfsReachable(lay.grid, lay.spawn);
    for (const [label, pt] of [
      ['plaza', lay.plaza],
      ['treasure', lay.treasure],
      ['spring', lay.spring],
      ['gatekeeperPos', lay.gatekeeperPos],
      ['stairs', lay.stairs]
    ]) {
      assert.ok(pt && reach.has(`${pt.x},${pt.y}`), `seed=${seed} B${fl}F: BFS must reach ${label} (${pt && pt.x},${pt && pt.y})`);
    }
  }
}
assert.ok(layoutHashes.size >= 10, `Procedural floor generator must vary layouts across seeds/floors (got ${layoutHashes.size} distinct)`);

// ----------------------------------------------------------------------------
// 3. Formation, STAGE2_CONTRACT & abyssFrame Dedication
// ----------------------------------------------------------------------------
let st = AE.createAbyssState({ seed: 777, faction: 'LIGHT', heroIds: ['healer', 'paladin', 'archmage'] });
assertStage2Contract(st, 'init-light');
assert.equal(st.playerParty[0].id, 'paladin', 'Tank must auto-lead even if healer picked first');
assert.equal(st.playerParty[2].id, 'healer', 'Healer must always be in rear Slot 2');
assert.equal(st.playerParty[2].abyssFrame, CT.ABYSS_SPRITE_FRAMES.SERAPHINA, 'Seraphina must use abyssFrame 0');
assert.ok(st.playerParty[0].heroPower && st.playerParty[0].heroPower.name, 'HUD heroPower contract must exist');
assert.equal(st.stairsSealed, true, 'Stairs must start sealed');

const stDark = AE.createAbyssState({ seed: 778, faction: 'DARK', heroIds: ['abyss_witch', 'phantom_knight', 'rogue'] });
assertStage2Contract(stDark, 'init-dark');
assert.equal(stDark.playerParty[0].abyssFrame, CT.ABYSS_SPRITE_FRAMES.PHANTOM_KNIGHT, 'Phantom Knight must use abyssFrame 1');
assert.equal(stDark.playerParty.find(u => u.id === 'abyss_witch').abyssFrame, CT.ABYSS_SPRITE_FRAMES.ABYSS_WITCH, 'Abyss Witch must use abyssFrame 2');

// ----------------------------------------------------------------------------
// 4. Trap Trigger (`TRAP_TRIGGER`) vs Scout (`SCOUT` 실반) Disarm (`TRAP_DISARM`)
// ----------------------------------------------------------------------------
{
  let stTrap = AE.createAbyssState({ seed: 801, faction: 'LIGHT', heroIds: ['paladin', 'archmage', 'healer'] });
  const ld = stTrap.playerParty[0];
  stTrap.monsters = [];
  stTrap.grid[ld.y][ld.x + 1].tileId = AE.TILE.FLOOR;
  stTrap.grid[ld.y][ld.x + 1].trap = { type: 'CURSE', triggered: false, disarmed: false, damage: 7 };
  const hpBefore = ld.hp + ld.armor;
  stTrap = AE.dispatchAbyssAction(stTrap, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
  assert.ok(stTrap.lastAbyssFx.some(fx => fx.type === 'TRAP_TRIGGER'), 'Non-scout party stepping on trap must emit TRAP_TRIGGER');
  assert.equal(stTrap.trapTriggerCount, 1, 'trapTriggerCount must increment on trap trigger');
  assert.ok(stTrap.playerParty[0].hp + stTrap.playerParty[0].armor < hpBefore, 'Trap must inflict damage/armor loss');

  let stScout = AE.createAbyssState({ seed: 802, faction: 'LIGHT', heroIds: ['paladin', 'ranger', 'healer'] });
  const ld2 = stScout.playerParty[0];
  stScout.monsters = [];
  stScout.grid[ld2.y][ld2.x + 1].tileId = AE.TILE.FLOOR;
  stScout.grid[ld2.y][ld2.x + 1].trap = { type: 'SPIKE', triggered: false, disarmed: false, damage: 9 };
  const hpBefore2 = ld2.hp;
  const armBefore2 = ld2.armor;
  stScout = AE.dispatchAbyssAction(stScout, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
  assert.ok(stScout.lastAbyssFx.some(fx => fx.type === 'TRAP_DISARM'), 'Party with SCOUT (실반) must emit TRAP_DISARM');
  assert.equal(stScout.grid[ld2.y][ld2.x + 1].trap.disarmed, true, 'Trap marked disarmed');
  assert.equal(stScout.trapTriggerCount, 0, 'Disarmed trap must not increment trapTriggerCount');
  assert.equal(stScout.playerParty[0].hp, hpBefore2, 'Scout disarm prevents HP damage');
  assert.ok(stScout.playerParty[0].armor >= armBefore2, 'Scout disarm prevents armor damage');
}

// ----------------------------------------------------------------------------
// 5. B1F Scout Event, Companion VFX (`COMPANION_BOLT`, `HEAL_WAVE`, `SYNERGY_BURST`, `STAIRS_UNSEAL`) & Relic 3-Choice
// ----------------------------------------------------------------------------
st.playerParty[0].x = 7; st.playerParty[0].y = 6;
st = AE.dispatchAbyssAction(st, { type: 'MOVE_OR_BUMP', dx: 0, dy: 1 });
assert.ok(st.pendingScoutEvent, 'B1F central plaza must trigger scout event');
st = AE.dispatchAbyssAction(st, { type: 'RESOLVE_SCOUT_EVENT', payload: { choice: 'EXCHANGE' } });
assert.equal(st.pendingScoutEvent, null);

// Synergy Burst FX
st = AE.dispatchAbyssAction(st, { type: 'USE_HERO_POWER' });
assert.ok(st.lastAbyssFx.some(fx => fx.type === 'SYNERGY_BURST'), 'USE_HERO_POWER must emit SYNERGY_BURST FX');
assert.ok(st.synergyCooldown > 0, 'Synergy skill must set cooldown');

// Companion Bolt + Gatekeeper Slain -> STAIRS_UNSEAL + 3-choice Abyss Relic + Healer HEAL_WAVE
const gk = st.monsters.find(m => m.isGatekeeper);
assert.ok(gk, 'B1F Gatekeeper must exist');
st.playerParty[0].x = gk.x - 1; st.playerParty[0].y = gk.y;
st.playerParty[0].hp = Math.max(10, st.playerParty[0].maxHp - 15);
if (st.turn % 2 === 0) st.turn += 1; // Ensure next turn is even so Healer triggers rear-line HEAL_WAVE
gk.hp = 1; gk.armor = 0;
st = AE.dispatchAbyssAction(st, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
assertStage2Contract(st, 'after-gk-kill');
assert.ok(st.lastAbyssFx.some(fx => fx.type === 'COMPANION_BOLT'), 'Party attack must emit COMPANION_BOLT FX');
assert.ok(st.lastAbyssFx.some(fx => fx.type === 'STAIRS_UNSEAL'), 'Gatekeeper kill must emit STAIRS_UNSEAL FX');
assert.ok(st.lastAbyssFx.some(fx => fx.type === 'HEAL_WAVE'), 'Rear-line Healer must emit HEAL_WAVE FX on even turn');
assert.equal(st.stairsSealed, false, 'Stairs must unseal when Gatekeeper dies');
assert.equal(st.pendingRelicChoices.length, 3, '3-choice Abyss Relic must open');
st = AE.dispatchAbyssAction(st, { type: 'PICK_ABYSS_RELIC', payload: { relicId: st.pendingRelicChoices[0].id } });
assert.equal(st.collectedRelics.length, 1);

// ----------------------------------------------------------------------------
// 6. Leader Handoff on Death, 3-Hero Wipe (`PLAYER_DEAD`), B3F Defeat Non-Softlock & B5F Abyss Dragon Kill (`VICTORY`)
// ----------------------------------------------------------------------------
{
  // 6A. Leader Handoff
  let stH = AE.createAbyssState({ seed: 901, faction: 'LIGHT', heroIds: ['paladin', 'archmage', 'healer'] });
  const m0 = stH.monsters[0];
  m0.x = stH.playerParty[0].x + 1; m0.y = stH.playerParty[0].y; m0.hp = 999; m0.atk = 999;
  stH.playerParty[0].hp = 1; stH.playerParty[0].armor = 0;
  stH = AE.dispatchAbyssAction(stH, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
  assert.equal(stH.status, 'PLAYING', 'Must continue playing with remaining party');
  assert.equal(stH.playerParty[0].id, 'archmage', 'Control must transfer to archmage');

  // 6B. All 3 Heroes Dead -> PLAYER_DEAD
  let stWipe = AE.createAbyssState({ seed: 902, faction: 'LIGHT', heroIds: ['paladin', 'archmage', 'healer'] });
  stWipe.playerParty[1].alive = false; stWipe.playerParty[1].hp = 0;
  stWipe.playerParty[2].alive = false; stWipe.playerParty[2].hp = 0;
  const mw = stWipe.monsters[0];
  mw.x = stWipe.playerParty[0].x + 1; mw.y = stWipe.playerParty[0].y; mw.hp = 999; mw.atk = 999;
  stWipe.playerParty[0].hp = 1; stWipe.playerParty[0].armor = 0;
  stWipe = AE.dispatchAbyssAction(stWipe, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
  assert.equal(stWipe.status, 'PLAYER_DEAD', '3-hero total wipe must set status === PLAYER_DEAD');

  // 6C. B3F Rival Clash Defeat Non-Softlock Check
  let stB3 = AE.createAbyssState({ seed: 903, faction: 'LIGHT', heroIds: ['paladin', 'archmage', 'healer'] });
  stB3.floor = 2;
  stB3.stairsSealed = false;
  stB3.playerParty[0].x = stB3.stairsPos.x - 1;
  stB3.playerParty[0].y = stB3.stairsPos.y;
  stB3.grid[stB3.stairsPos.y][stB3.stairsPos.x - 1].tileId = AE.TILE.FLOOR;
  stB3.monsters = [];
  stB3 = AE.dispatchAbyssAction(stB3, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 }); // Descend to B3F
  assert.equal(stB3.floor, 3, 'Descended to B3F');
  stB3.playerParty[1].alive = false; stB3.playerParty[1].hp = 0;
  stB3.playerParty[2].alive = false; stB3.playerParty[2].hp = 0;
  const rv0 = stB3.rivalParty[0];
  stB3.playerParty[0].x = rv0.x - 1; stB3.playerParty[0].y = rv0.y;
  stB3.playerParty[0].hp = 1; stB3.playerParty[0].armor = 0;
  rv0.hp = 999; rv0.atk = 999;
  stB3 = AE.dispatchAbyssAction(stB3, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
  assert.equal(stB3.b3ClashOutcome, 'RIVAL_WIN', 'B3F defeat sets b3ClashOutcome === RIVAL_WIN');
  assert.equal(stB3.status, 'PLAYING', 'B3F defeat revives party and continues playing');
  assert.equal(stB3.stairsSealed, false, 'B3F defeat must unseal B3F stairs (prevent permanent softlock since no B3F gatekeeper exists)');

  // 6D. B5F Abyss Dragon Kill -> VICTORY
  let stB5 = AE.createAbyssState({ seed: 904, faction: 'DARK', heroIds: ['phantom_knight', 'abyss_witch', 'rogue'] });
  stB5.floor = 4;
  stB5.stairsSealed = false;
  stB5.playerParty[0].x = stB5.stairsPos.x - 1;
  stB5.playerParty[0].y = stB5.stairsPos.y;
  stB5.grid[stB5.stairsPos.y][stB5.stairsPos.x - 1].tileId = AE.TILE.FLOOR;
  stB5.monsters = [];
  stB5 = AE.dispatchAbyssAction(stB5, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 }); // Descend to B5F
  assert.equal(stB5.floor, 5, 'Descended to B5F');
  const dragon = stB5.monsters.find(m => m.id === 'abyss_dragon_boss');
  assert.ok(dragon, 'B5F Abyss Dragon must spawn');
  assert.equal(dragon.abyssFrame, CT.ABYSS_SPRITE_FRAMES.ABYSS_DRAGON, 'Abyss Dragon must use abyssFrame 3');
  stB5.playerParty[0].x = dragon.x - 1;
  stB5.playerParty[0].y = dragon.y;
  dragon.hp = 1; dragon.armor = 0;
  stB5 = AE.dispatchAbyssAction(stB5, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
  assert.equal(stB5.status, 'VICTORY', 'Slaying B5F Abyss Dragon must set status === VICTORY');
  assert.ok(stB5.winner && stB5.winner.isPlayer === true, 'Victory winner must be player');
}

// ----------------------------------------------------------------------------
// 7. Auto-Explore B1F -> B2F & `autoExploreStopReason`
// ----------------------------------------------------------------------------
let stA = AE.createAbyssState({ seed: 950, faction: 'DARK' });
assert.equal(stA.playerParty[0].abyssFrame, CT.ABYSS_SPRITE_FRAMES.PHANTOM_KNIGHT, 'Phantom Knight must use abyssFrame 1');
let maxF = 1;
for (let i = 0; i < 100 && stA.status === 'PLAYING'; i++) {
  if (stA.pendingScoutEvent) stA = AE.dispatchAbyssAction(stA, { type: 'RESOLVE_SCOUT_EVENT', payload: { choice: 'TAUNT' } });
  else if (stA.pendingRelicChoices) stA = AE.dispatchAbyssAction(stA, { type: 'PICK_ABYSS_RELIC', payload: { relicId: stA.pendingRelicChoices[0].id } });
  else if (stA.synergyCooldown === 0) stA = AE.dispatchAbyssAction(stA, { type: 'USE_HERO_POWER' });
  else stA = AE.dispatchAbyssAction(stA, { type: 'AUTO_EXPLORE_STEP' });
  if (stA.floor > maxF) maxF = stA.floor;
}
assert.ok(maxF >= 2, 'Auto-explore must descend to B2F+, got B' + maxF + 'F');
assertStage2Contract(stA, 'after-auto-explore');

// Low HP stop reason
let stLow = AE.createAbyssState({ seed: 951, faction: 'LIGHT' });
stLow.playerParty[0].hp = Math.floor(stLow.playerParty[0].maxHp * 0.25);
stLow = AE.dispatchAbyssAction(stLow, { type: 'AUTO_EXPLORE_STEP' });
assert.equal(stLow.autoExploreStopReason, 'LOW_HP', 'Stage 2 Auto-Explore must stop with LOW_HP at <= 28% HP');

// ----------------------------------------------------------------------------
// 8. Static Regression & Stage 1 -> Stage 2 Leak Prevention
// ----------------------------------------------------------------------------
const uiSrc = fs.readFileSync(path.join(root, 'src', 'ui.js'), 'utf8');
const sceneSrc = fs.readFileSync(path.join(root, 'src', 'scene.js'), 'utf8');

assert.ok(!/abyssUiState\.view\s*===\s*['"]play['"]/.test(uiSrc), 'Legacy text-modal abyssUiState.view === "play" must not exist in src/ui.js');
assert.ok(/function openEndingModal[\s\S]{0,600}state\.mode\s*===\s*['"]ABYSS_DUNGEON['"]/.test(uiSrc), 'openEndingModal must have dedicated ABYSS_DUNGEON branch');
assert.ok(/function getEntityPortraitStyle[\s\S]{0,500}entity\.abyssFrame/.test(uiSrc), 'getEntityPortraitStyle must prioritize abyssFrame');
assert.ok(/isAbyssMode[\s\S]{0,3500}mon\.name/.test(sceneSrc), 'src/scene.js must display actual mon.name for ABYSS_DUNGEON bosses');
assert.ok(!/fillRect\s*\(/.test(sceneSrc), 'src/scene.js must have 0 fillRect hardcoded drawings');

// Stage 1 -> Stage 2 leak prevention checks in src/ui.js
const renderActionMatch = uiSrc.match(/function renderActionButtons\(\)[\s\S]*?\n  function /);
assert.ok(renderActionMatch, 'renderActionButtons found in src/ui.js');
const renderActionBody = renderActionMatch[0];
assert.ok(
  /s\.mode\s*!==\s*['"]ABYSS_DUNGEON['"][\s\S]{0,160}Engine\.findDashTargets/.test(renderActionBody),
  'renderActionButtons must not run Stage 1 Engine.findDashTargets in ABYSS_DUNGEON mode (prevents targeting own companions)'
);
assert.ok(
  /s\.mode\s*!==\s*['"]ABYSS_DUNGEON['"][\s\S]{0,160}Engine\.previewAutoExploreGoal/.test(renderActionBody),
  'renderActionButtons must not run Stage 1 Engine.previewAutoExploreGoal in ABYSS_DUNGEON mode'
);

const triggerDashMatch = uiSrc.match(/function triggerDashPursuit\(\)[\s\S]*?\n  \}/);
assert.ok(triggerDashMatch, 'triggerDashPursuit found in src/ui.js');
assert.ok(
  /ABYSS_DUNGEON/.test(triggerDashMatch[0]),
  'triggerDashPursuit must guard against ABYSS_DUNGEON mode (pressing F in Stage 2 must not dash companions)'
);

const renderCmdMatch = uiSrc.match(/function renderPlayerCommandCard\(state\)[\s\S]*?\n  function /);
assert.ok(renderCmdMatch, 'renderPlayerCommandCard found in src/ui.js');
assert.ok(
  /pentBar[\s\S]{0,250}ABYSS_DUNGEON/.test(renderCmdMatch[0]),
  'renderPlayerCommandCard must hide or adapt Stage 1 pentagon-parts-bar in ABYSS_DUNGEON mode'
);

const closeAbyssMatch = uiSrc.match(/byId\(['"]btn-close-abyss['"]\)[\s\S]{0,400}\}\);/);
assert.ok(closeAbyssMatch, 'btn-close-abyss handler found in src/ui.js');
assert.ok(
  /ABYSS_DUNGEON|abyssUiState\.view/.test(closeAbyssMatch[0]),
  'btn-close-abyss must not unconditionally open Stage 1 Hero Select while actively playing ABYSS_DUNGEON'
);

console.log(`STAGE2_AUDIT_PASS | all 8 Stage 2 contract & regression suites passed (layouts=${layoutHashes.size}, maxFloor=B${maxF}F, magenta=0)`);
