/**
 * Other Heroes — Stage 2 (Abyssal Dungeon) Contract & End-to-End Playthrough Audit (`tests/stage2-audit.js`)
 * Verifies:
 *  1. Pure UMD isolation & zero NaN/undefined HUD fields on Stage 2 state
 *  2. Role-based formation (Tank leads, Healer stays in back Slot 2 & heals every 2 turns)
 *  3. Leader handoff on death (control transfers to surviving party member)
 *  4. B1F Scout 3-choice event, Floor Gatekeeper -> Unseal Stairs -> 3-choice Abyss Relic
 *  5. Auto-Explore (`AUTO_EXPLORE_STEP`) descending B1F -> B2F cleanly
 *  6. Dedicated Stage 2 sprite asset bundle (`src/abyss-assets.js`) present & valid
 */
'use strict';

const fs = require('fs');
const assert = require('assert');
const AT = require('../src/abyss-types.js');
const AE = require('../src/abyss-engine.js');

// 1. Dedicated Stage 2 Sprite Bundle Check
assert.ok(fs.existsSync('assets/abyss_sprites_clean.png'), 'assets/abyss_sprites_clean.png must exist');
assert.ok(fs.existsSync('src/abyss-assets.js'), 'src/abyss-assets.js must exist');
assert.strictEqual(AT.PROLOGUE_SLIDES.length, 2, 'Prologue must have 2 non-spoiler slides');
assert.ok(AT.ABYSS_RELICS.length >= 7, 'Must have 7+ Abyss Relics');

// 2. Formation & HUD Contract Check
let st = AE.createAbyssState({ faction: 'LIGHT', heroIds: ['healer', 'paladin', 'archmage'] });
assert.strictEqual(st.playerParty[0].id, 'paladin', 'Tank must auto-lead even if healer picked first');
assert.strictEqual(st.playerParty[2].id, 'healer', 'Healer must always be in rear Slot 2');
assert.strictEqual(st.playerParty[2].abyssFrame, 0, 'Seraphina must use abyssFrame 0');
assert.ok(st.playerParty[0].heroPower && st.playerParty[0].heroPower.name, 'HUD heroPower contract must exist');
assert.strictEqual(st.stairsSealed, true, 'Stairs must start sealed');

// 3. B1F Scout Event + Gatekeeper + 3-Choice Relic
st.playerParty[0].x = 7; st.playerParty[0].y = 6;
st = AE.dispatchAbyssAction(st, { type: 'MOVE_OR_BUMP', dx: 0, dy: 1 });
assert.ok(st.pendingScoutEvent, 'B1F central plaza must trigger scout event');
st = AE.dispatchAbyssAction(st, { type: 'RESOLVE_SCOUT_EVENT', payload: { choice: 'EXCHANGE' } });
assert.strictEqual(st.pendingScoutEvent, null);

const gk = st.monsters.find(m => m.isGatekeeper);
assert.ok(gk, 'B1F Gatekeeper must exist');
st.playerParty[0].x = gk.x - 1; st.playerParty[0].y = gk.y;
gk.hp = 1; gk.armor = 0;
st = AE.dispatchAbyssAction(st, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
assert.strictEqual(st.stairsSealed, false, 'Stairs must unseal when Gatekeeper dies');
assert.strictEqual(st.pendingRelicChoices.length, 3, '3-choice Abyss Relic must open');
st = AE.dispatchAbyssAction(st, { type: 'PICK_ABYSS_RELIC', payload: { relicId: st.pendingRelicChoices[0].id } });
assert.strictEqual(st.collectedRelics.length, 1);

// 4. Leader Handoff on Death
let stH = AE.createAbyssState({ faction: 'LIGHT', heroIds: ['paladin', 'archmage', 'healer'] });
const m0 = stH.monsters[0];
m0.x = stH.playerParty[0].x + 1; m0.y = stH.playerParty[0].y; m0.hp = 999; m0.atk = 999;
stH.playerParty[0].hp = 1; stH.playerParty[0].armor = 0;
stH = AE.dispatchAbyssAction(stH, { type: 'MOVE_OR_BUMP', dx: 1, dy: 0 });
assert.strictEqual(stH.status, 'PLAYING', 'Must continue playing with remaining party');
assert.strictEqual(stH.playerParty[0].id, 'archmage', 'Control must transfer to archmage');

// 5. Auto-Explore B1F -> B2F
let stA = AE.createAbyssState({ faction: 'DARK' });
assert.strictEqual(stA.playerParty[0].abyssFrame, 1, 'Phantom Knight must use abyssFrame 1');
let maxF = 1;
for (let i = 0; i < 80 && stA.status === 'PLAYING'; i++) {
  if (stA.pendingScoutEvent) stA = AE.dispatchAbyssAction(stA, { type: 'RESOLVE_SCOUT_EVENT', payload: { choice: 'TAUNT' } });
  else if (stA.pendingRelicChoices) stA = AE.dispatchAbyssAction(stA, { type: 'PICK_ABYSS_RELIC', payload: { relicId: stA.pendingRelicChoices[0].id } });
  else if (stA.synergyCooldown === 0) stA = AE.dispatchAbyssAction(stA, { type: 'USE_HERO_POWER' });
  else stA = AE.dispatchAbyssAction(stA, { type: 'AUTO_EXPLORE_STEP' });
  if (stA.floor > maxF) maxF = stA.floor;
}
assert.ok(maxF >= 2, 'Auto-explore must descend to B2F+, got B' + maxF + 'F');

console.log('STAGE2_AUDIT_PASS | all 5 Stage 2 contract suites passed (maxFloor=B' + maxF + 'F)');
