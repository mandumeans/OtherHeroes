'use strict';

/**
 * Other Heroes (그 외의 영웅들) — 1,000-Run Continent Monte Carlo QA Simulation (`tests/qa-simulation.js`)
 *
 * Executes 1,000 full multi-turn episodes (`seed = 1..1000`) across 3 player archetypes:
 *   1. Diplomat Explorer (seeds 1..350, 350 runs)
 *   2. Raider Duelist    (seeds 351..700, 350 runs)
 *   3. Idle Wanderer     (seeds 701..1000, 300 runs)
 *
 * Verifies every invariant on every turn, AI ecosystem vitality, strategy differentiation,
 * win-rate balance band, Spirit Relic 50% vanish mechanics, and 100% Post-Mortem Chronicle completion.
 */

const assert = require('node:assert/strict');
const Engine = require('../src/engine.js');
const Types = require('../src/types.js');

function assertTurnInvariants(state, label, deadPositions) {
  assert.ok(state && typeof state === 'object', `${label}: state object exists`);
  assert.equal(state.width, Types.WORLD_CONFIG.width, `${label}: width`);
  assert.equal(state.height, Types.WORLD_CONFIG.height, `${label}: height`);
  assert.ok(Number.isInteger(state.turn) && state.turn >= 1 && state.turn <= state.maxTurns, `${label}: turn in bounds`);
  assert.equal(state.heroes.length, Types.WORLD_CONFIG.totalHeroes, `${label}: 8 heroes present`);

  for (const h of state.heroes) {
    for (const key of ['x', 'y', 'hp', 'maxHp', 'armor', 'maxArmor', 'atk', 'gold', 'level', 'xp', 'notoriety', 'powerCooldown', 'dashCooldown']) {
      assert.ok(typeof h[key] === 'number' && Number.isFinite(h[key]) && !Number.isNaN(h[key]), `${label}: hero ${h.id}.${key} finite`);
    }
    assert.ok(h.x >= 0 && h.x < state.width && h.y >= 0 && h.y < state.height, `${label}: hero ${h.id} in bounds`);
    assert.ok(h.gold >= 0, `${label}: hero ${h.id} non-negative gold`);
    assert.ok(h.hp >= 0 && h.hp <= h.maxHp, `${label}: hero ${h.id} hp clamped`);
    assert.ok(h.armor >= 0 && h.armor <= h.maxArmor, `${label}: hero ${h.id} armor clamped`);

    if (!h.alive) {
      assert.equal(h.hp, 0, `${label}: dead hero ${h.id} has 0 hp`);
      const prevDead = deadPositions.get(h.id);
      if (prevDead) {
        assert.ok(prevDead.x === h.x && prevDead.y === h.y, `${label}: dead hero ${h.id} must never move`);
      } else {
        deadPositions.set(h.id, { x: h.x, y: h.y });
      }
    }
  }

  for (const m of state.monsters) {
    for (const key of ['x', 'y', 'hp', 'maxHp', 'armor', 'maxArmor', 'atk']) {
      assert.ok(typeof m[key] === 'number' && Number.isFinite(m[key]) && !Number.isNaN(m[key]), `${label}: monster ${m.id}.${key} finite`);
    }
    assert.ok(m.x >= 0 && m.x < state.width && m.y >= 0 && m.y < state.height, `${label}: monster ${m.id} in bounds`);
    assert.ok(m.hp > 0 && m.hp <= m.maxHp, `${label}: active monster ${m.id} positive hp`);
  }
}

function bfsFirstStep(state, startX, startY, goalFn, avoidFn) {
  const W = state.width;
  const H = state.height;
  const visited = new Uint8Array(W * H);
  const queue = [];
  visited[startY * W + startX] = 1;

  for (const d of Types.CARDINAL_DIRS) {
    const nx = startX + d.dx;
    const ny = startY + d.dy;
    if (!Types.inBounds(nx, ny, W, H)) continue;
    if (!Types.isTilePassable(state.grid[ny][nx].tileId)) continue;
    if (avoidFn && avoidFn(nx, ny) && !goalFn(nx, ny, state.grid[ny][nx])) continue;
    if (goalFn(nx, ny, state.grid[ny][nx])) return d;
    visited[ny * W + nx] = 1;
    queue.push({ x: nx, y: ny, firstDir: d, depth: 1 });
  }

  let head = 0;
  while (head < queue.length) {
    const cur = queue[head++];
    if (cur.depth >= 42) continue;
    for (const d of Types.CARDINAL_DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (!Types.inBounds(nx, ny, W, H)) continue;
      const idx = ny * W + nx;
      if (visited[idx]) continue;
      if (!Types.isTilePassable(state.grid[ny][nx].tileId)) continue;
      const isGoal = goalFn(nx, ny, state.grid[ny][nx]);
      if (avoidFn && avoidFn(nx, ny) && !isGoal) continue;
      if (isGoal) return cur.firstDir;
      visited[idx] = 1;
      queue.push({ x: nx, y: ny, firstDir: cur.firstDir, depth: cur.depth + 1 });
    }
  }
  return null;
}

function chooseDiplomatAction(state, rng) {
  const p = Engine.getPlayer(state);
  if (state.activeEncounter) {
    const rv = Engine.getHeroById(state, state.activeEncounter.rivalId);
    if (rv) {
      const cl = Types.previewClash(p, rv);
      if (cl.defenderAfter.died && !cl.attackerAfter.died) {
        return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice: Types.ENCOUNTER_CHOICES.DUEL };
      }
    }
    const r = rng();
    const choice = r < 0.45 ? Types.ENCOUNTER_CHOICES.TRUCE_ALLY
      : (r < 0.8 ? Types.ENCOUNTER_CHOICES.SHARE_MAP : Types.ENCOUNTER_CHOICES.TRADE);
    return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice };
  }

  if (p.hp <= Math.floor(p.maxHp * 0.48) && p.potions > 0) {
    return { type: Types.ACTIONS.USE_POTION };
  }

  if (Engine.canUseHeroPower(state, p.id)) {
    const pType = p.heroPower.effectType;
    if (pType === 'DIPLOMATIC_EDICT' || pType === 'REVEAL_AND_SNIPE' || pType === 'RANGED_ARCANE_STRIKE' ||
        (pType === 'SHIELD_AND_HEAL' && (!p.shield || p.hp < p.maxHp - 3)) ||
        (pType === 'TRANSMUTE_ELIXIR' && (p.hp < p.maxHp - 5 || p.gold >= 40))) {
      return { type: Types.ACTIONS.USE_HERO_POWER };
    }
  }

  const adjCity = Engine.getAdjacentCity(state, p);
  if (adjCity && !adjCity.isRuined) {
    if (p.potions < 2 && p.gold >= 45 && p.hp < p.maxHp * 0.8) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.BUY_POTION };
    }
    if (Engine.canCompleteCityQuest(state, p, adjCity)) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.COMPLETE_QUEST };
    }
    if (adjCity.suzerainId !== p.id && p.gold >= 35) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.DONATE_GOLD };
    }
    if (p.equipments.length < 4 && p.gold >= 80) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.BUY_GEAR };
    }
  }

  if (p.hp <= Math.floor(p.maxHp * 0.42)) {
    const springDir = bfsFirstStep(
      state,
      p.x,
      p.y,
      (x, y, cell) => cell.tileId === Types.TILE_TYPES.HEALING_SPRING && (cell.springCooldown || 0) <= 0,
      (x, y) => Boolean(Engine.getEntityAt(state, x, y))
    );
    if (springDir) return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: springDir.dx, dy: springDir.dy };
    return { type: Types.ACTIONS.REST };
  }

  const goalDir = bfsFirstStep(
    state,
    p.x,
    p.y,
    (x, y, cell) => {
      if (Engine.getWorldRelicAt(state, x, y)) return true;
      if (cell.tileId === Types.TILE_TYPES.SHRINE) return true;
      const c = Engine.getCityAt(state, x, y);
      if (c && !c.isRuined && c.suzerainId !== p.id && (p.gold >= 35 || Engine.canCompleteCityQuest(state, p, c))) return true;
      const ent = Engine.getEntityAt(state, x, y);
      if (ent && ent.isMonster) {
        const cl = Types.previewClash(p, ent);
        if (ent.category === 'WORLD_BOSS') return p.level >= 6 && !cl.attackerAfter.died && (cl.defenderAfter.died || cl.attackerAfter.hp >= p.maxHp * 0.4);
        return !cl.attackerAfter.died && (cl.defenderAfter.died || cl.attackerAfter.hp >= p.maxHp * 0.55);
      }
      return false;
    },
    (x, y) => {
      const ent = Engine.getEntityAt(state, x, y);
      if (!ent) return false;
      const cl = Types.previewClash(p, ent);
      return cl.attackerAfter.died || (!cl.defenderAfter.died && cl.attackerAfter.hp < p.maxHp * 0.45);
    }
  );

  if (goalDir) {
    return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: goalDir.dx, dy: goalDir.dy };
  }
  return { type: Types.ACTIONS.AUTO_EXPLORE_STEP };
}

function chooseRaiderAction(state) {
  const p = Engine.getPlayer(state);
  if (state.activeEncounter) {
    const rv = Engine.getHeroById(state, state.activeEncounter.rivalId);
    if (rv) {
      const cl = Types.previewClash(p, rv);
      if (!cl.attackerAfter.died && (cl.defenderAfter.died || cl.defenderAfter.hpLost >= cl.attackerAfter.hpLost)) {
        return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice: Types.ENCOUNTER_CHOICES.DUEL };
      }
    }
    return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice: Types.ENCOUNTER_CHOICES.SHARE_MAP };
  }

  if (p.hp <= Math.floor(p.maxHp * 0.45) && p.potions > 0) {
    return { type: Types.ACTIONS.USE_POTION };
  }

  // Use Dash Pursuit aggressively when a killable or wounded rival is within 2-3 tiles!
  if (Engine.canUseDashPursuit(state, p.id) && p.hp >= p.maxHp * 0.55) {
    const dashTargets = Engine.findDashTargets(state, p);
    for (const dt of dashTargets) {
      if (dt.isHero && dt.dist >= 2) {
        const victim = Engine.getHeroById(state, dt.id);
        if (victim) {
          const cl = Types.previewClash(p, victim);
          if (!cl.attackerAfter.died && (cl.defenderAfter.died || dt.isPursuitExtended)) {
            return { type: Types.ACTIONS.DASH_PURSUIT, targetId: dt.id };
          }
        }
      }
    }
  }

  if (Engine.canUseHeroPower(state, p.id) && !p.tempBuff && p.hp >= p.maxHp * 0.55) {
    return { type: Types.ACTIONS.USE_HERO_POWER };
  }

  const adjCity = Engine.getAdjacentCity(state, p);
  if (adjCity && !adjCity.isRuined) {
    if (p.level >= 5 && adjCity.guard && !Types.previewClash(p, adjCity.guard).attackerAfter.died &&
        (Types.previewClash(p, adjCity.guard).defenderAfter.died || p.hp >= p.maxHp * 0.72)) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.PLUNDER_CITY };
    }
    if (p.potions < 2 && p.gold >= 40) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.BUY_POTION };
    }
    if (p.equipments.length < 5 && p.gold >= 80) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.BUY_GEAR };
    }
  }

  if (p.hp <= Math.floor(p.maxHp * 0.38)) {
    const springDir = bfsFirstStep(
      state,
      p.x,
      p.y,
      (x, y, cell) => cell.tileId === Types.TILE_TYPES.HEALING_SPRING && (cell.springCooldown || 0) <= 0,
      (x, y) => Boolean(Engine.getEntityAt(state, x, y))
    );
    if (springDir) return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: springDir.dx, dy: springDir.dy };
    return { type: Types.ACTIONS.REST };
  }

  const raidDir = bfsFirstStep(
    state,
    p.x,
    p.y,
    (x, y, cell) => {
      if (Engine.getWorldRelicAt(state, x, y)) return true;
      const ent = Engine.getEntityAt(state, x, y);
      if (ent && ent.isHero && ent.id !== p.id) {
        const cl = Types.previewClash(p, ent);
        if (!cl.attackerAfter.died && cl.defenderAfter.died) return true;
      }
      if (ent && ent.isMonster) {
        const cl = Types.previewClash(p, ent);
        if (ent.category === 'WORLD_BOSS') return p.level >= 6 && !cl.attackerAfter.died && (cl.defenderAfter.died || cl.attackerAfter.hp >= p.maxHp * 0.35);
        return !cl.attackerAfter.died && (cl.defenderAfter.died || cl.attackerAfter.hp >= p.maxHp * 0.5);
      }
      if (cell.tileId === Types.TILE_TYPES.SHRINE) return true;
      const c = Engine.getCityAt(state, x, y);
      if (c && !c.isRuined && p.level >= 5 && p.hp >= p.maxHp * 0.8) return true;
      return false;
    },
    (x, y) => {
      const ent = Engine.getEntityAt(state, x, y);
      if (!ent) return false;
      const cl = Types.previewClash(p, ent);
      return cl.attackerAfter.died || (!cl.defenderAfter.died && cl.attackerAfter.hp < p.maxHp * 0.4);
    }
  );

  if (raidDir) {
    return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: raidDir.dx, dy: raidDir.dy };
  }
  return { type: Types.ACTIONS.AUTO_EXPLORE_STEP };
}

function chooseIdleAction(state, rng) {
  if (state.activeEncounter) {
    return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice: Types.ENCOUNTER_CHOICES.PASS_BY };
  }
  const dirs = ['UP', 'DOWN', 'LEFT', 'RIGHT'];
  const dir = dirs[Math.floor(rng() * dirs.length)];
  return { type: Types.ACTIONS.MOVE_OR_BUMP, direction: dir };
}

function runEpisode(seed, archetype) {
  const heroClasses = Types.HERO_CLASSES;
  const playerClassId = archetype === 'DIPLOMAT'
    ? (seed % 2 === 0 ? 'diplomat' : heroClasses[seed % heroClasses.length].id)
    : archetype === 'RAIDER'
      ? (seed % 2 === 0 ? 'berserker' : heroClasses[seed % heroClasses.length].id)
      : heroClasses[seed % heroClasses.length].id;

  let state = Engine.createInitialState({ seed, playerClassId });
  const botRng = Types.createSeededRng(`${seed}:${archetype}`);
  const deadPositions = new Map();
  assertTurnInvariants(state, `seed=${seed}:init`, deadPositions);

  let earlyEncounters = 0;
  let guardSteps = 0;
  while (state.status === 'PLAYING' && guardSteps < 420) {
    guardSteps++;
    if (state.activeEncounter && state.turn <= 20) earlyEncounters++;

    const prevTurn = state.turn;
    const hadEnc = Boolean(state.activeEncounter);
    const action = archetype === 'DIPLOMAT'
      ? chooseDiplomatAction(state, botRng)
      : archetype === 'RAIDER'
        ? chooseRaiderAction(state, botRng)
        : chooseIdleAction(state, botRng);

    let next = Engine.dispatch(state, action, botRng);

    // Guarantee forward turn progress if chosen action was a blocked bump or stopped auto-explore
    if (next.status === 'PLAYING' && !next.activeEncounter && !hadEnc && next.turn === prevTurn) {
      let advanced = false;
      for (const d of Types.CARDINAL_DIRS) {
        const alt = Engine.dispatch(state, { type: Types.ACTIONS.MOVE_OR_BUMP, dx: d.dx, dy: d.dy }, botRng);
        if (alt.turn > prevTurn || alt.activeEncounter || alt.status !== 'PLAYING') {
          next = alt;
          advanced = true;
          break;
        }
      }
      if (!advanced) {
        next = Engine.dispatch(state, { type: Types.ACTIONS.REST }, botRng);
      }
    }

    state = next;
    assertTurnInvariants(state, `seed=${seed}:step=${guardSteps}`, deadPositions);
  }

  assert.notEqual(state.status, 'PLAYING', `seed=${seed}: episode must terminate cleanly within step cap`);

  const player = Engine.getPlayer(state);
  const playerWon = Boolean(state.status === 'VICTORY' && state.winner && state.winner.isPlayer);
  const playerScore = Types.computeHeroScore(player, state);
  const survivalTurn = player.alive ? state.turn : (player.deathTurn || state.turn);

  if (!player.alive) {
    assert.equal(state.status, 'POST_MORTEM_COMPLETE', `seed=${seed}: dead player state is POST_MORTEM_COMPLETE`);
    const pm = state.postMortemChronicle;
    assert.ok(pm && typeof pm === 'object', `seed=${seed}: postMortemChronicle present`);
    assert.ok(pm.winner && typeof pm.winner.heroId === 'string', `seed=${seed}: postMortemChronicle.winner present`);
    assert.ok(pm.playerEpitaph && pm.playerEpitaph.heroId === player.id, `seed=${seed}: playerEpitaph matches player`);
    assert.ok(Array.isArray(pm.aftermathEvents) && pm.aftermathEvents.length >= 3, `seed=${seed}: >= 3 aftermathEvents`);
    assert.ok(Array.isArray(pm.heroFates) && pm.heroFates.length === 8, `seed=${seed}: heroFates covers all 8 heroes`);
  }

  return {
    seed,
    archetype,
    won: playerWon,
    victoryType: state.winner ? state.winner.victoryType : null,
    winnerId: state.winner ? state.winner.heroId : null,
    playerAlive: player.alive,
    survivalTurn,
    endTurn: state.turn,
    score: playerScore,
    broadcastCount: state.broadcasts.length,
    vanishedCount: state.vanishedRelics.length,
    earlyEncounters,
    aiDeaths: state.heroes.filter(h => !h.isPlayer && !h.alive).length
  };
}

const tStart = Date.now();
const stats = {
  DIPLOMAT: { runs: 0, wins: 0, scoreSum: 0, survSum: 0, bcSum: 0, deaths: 0 },
  RAIDER: { runs: 0, wins: 0, scoreSum: 0, survSum: 0, bcSum: 0, deaths: 0 },
  IDLE: { runs: 0, wins: 0, scoreSum: 0, survSum: 0, bcSum: 0, deaths: 0 }
};

let totalBroadcasts = 0;
let totalVanishedRelics = 0;
let totalAiEliminations = 0;
let totalEarlyEncounters = 0;
let archmageTotalWins = 0;

for (let seed = 1; seed <= 1000; seed++) {
  const archetype = seed <= 350 ? 'DIPLOMAT' : (seed <= 700 ? 'RAIDER' : 'IDLE');
  const res = runEpisode(seed, archetype);
  const bucket = stats[archetype];
  bucket.runs++;
  if (res.won) bucket.wins++;
  if (!res.playerAlive) bucket.deaths++;
  bucket.scoreSum += res.score;
  bucket.survSum += res.survivalTurn;
  bucket.bcSum += res.broadcastCount;

  totalBroadcasts += res.broadcastCount;
  totalVanishedRelics += res.vanishedCount;
  totalAiEliminations += res.aiDeaths;
  totalEarlyEncounters += res.earlyEncounters;
  if (res.winnerId === 'archmage') archmageTotalWins++;
}

const dipWinRate = (stats.DIPLOMAT.wins / stats.DIPLOMAT.runs) * 100;
const raidWinRate = (stats.RAIDER.wins / stats.RAIDER.runs) * 100;
const activeWins = stats.DIPLOMAT.wins + stats.RAIDER.wins;
const activeRuns = stats.DIPLOMAT.runs + stats.RAIDER.runs;
const activeWinRate = (activeWins / activeRuns) * 100;
const idleWinRate = (stats.IDLE.wins / stats.IDLE.runs) * 100;

const avgDipScore = stats.DIPLOMAT.scoreSum / stats.DIPLOMAT.runs;
const avgRaidScore = stats.RAIDER.scoreSum / stats.RAIDER.runs;
const avgActiveScore = (stats.DIPLOMAT.scoreSum + stats.RAIDER.scoreSum) / activeRuns;
const avgIdleScore = stats.IDLE.scoreSum / stats.IDLE.runs;
const avgBroadcasts = totalBroadcasts / 1000;
const elapsedSec = ((Date.now() - tStart) / 1000).toFixed(2);

console.log('=== Other Heroes 1,000-Run Continent Monte Carlo Report ===');
console.log(`Elapsed: ${elapsedSec}s | Total Seeds: 1..1000 | Zero Invariant Violations`);
console.log(`  Diplomat Explorer (350): WinRate=${dipWinRate.toFixed(1)}% | AvgScore=${avgDipScore.toFixed(1)} | AvgSurv=${(stats.DIPLOMAT.survSum / 350).toFixed(1)}T`);
console.log(`  Raider Duelist    (350): WinRate=${raidWinRate.toFixed(1)}% | AvgScore=${avgRaidScore.toFixed(1)} | AvgSurv=${(stats.RAIDER.survSum / 350).toFixed(1)}T`);
console.log(`  Idle Wanderer     (300): WinRate=${idleWinRate.toFixed(1)}% | AvgScore=${avgIdleScore.toFixed(1)} | AvgSurv=${(stats.IDLE.survSum / 300).toFixed(1)}T`);
console.log(`  Active Combined   (700): WinRate=${activeWinRate.toFixed(1)}% | ScoreRatio(Active/Idle)=${(avgActiveScore / Math.max(1, avgIdleScore)).toFixed(2)}x`);
console.log(`  Ecosystem Vitality     : AvgBroadcasts=${avgBroadcasts.toFixed(1)}/game | AI Eliminations=${totalAiEliminations} | VanishedRelics=${totalVanishedRelics}`);
console.log(`  Pacing & Balance       : EarlyEncounters(<=T20)=${(totalEarlyEncounters / 1000).toFixed(2)}/game | ArchmageWinShare=${(archmageTotalWins / 10).toFixed(1)}%`);

// Mandatory Gate Assertions (`qa-mqs-gate/SKILL.md` & `qa-adversary.md`)
assert.ok(avgBroadcasts >= 8, `AI Ecosystem Vitality failed: avg broadcasts ${avgBroadcasts.toFixed(2)} < 8`);
assert.ok(totalAiEliminations >= 500, `AI Rivals must actively eliminate rivals across 1000 games (got ${totalAiEliminations})`);
assert.ok(totalVanishedRelics > 0, 'Spirit Relic 50% vanish rule must occur during hero kills');
assert.ok(avgDipScore > avgIdleScore * 1.4, `Diplomat score (${avgDipScore.toFixed(1)}) must exceed Idle (${avgIdleScore.toFixed(1)}) * 1.4`);
assert.ok(avgRaidScore > avgIdleScore * 1.4, `Raider score (${avgRaidScore.toFixed(1)}) must exceed Idle (${avgIdleScore.toFixed(1)}) * 1.4`);
assert.ok(activeWinRate >= 15 && activeWinRate <= 75, `Active combined win rate ${activeWinRate.toFixed(1)}% outside 15%..75% gate`);
assert.ok(idleWinRate <= 5, `Idle win rate ${idleWinRate.toFixed(1)}% too high (> 5%)`);

console.log('PASS 1,000-Run Continent Monte Carlo Gate (All Assertions Verified)!');
