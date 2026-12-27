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

function isTelegraphTile(state, x, y) {
  const tele = state.centralRaid && state.centralRaid.telegraph;
  if (!tele || !Array.isArray(tele.tiles)) return false;
  for (let i = 0; i < tele.tiles.length; i++) {
    if (tele.tiles[i].x === x && tele.tiles[i].y === y) return true;
  }
  return false;
}

function isFavorableRivalClash(p, rv, aggressive) {
  const cl = Types.previewClash(p, rv);
  if (cl.attackerAfter.died) return false;
  if (cl.defenderAfter.died) return true;
  const minRemainHp = Math.floor(p.maxHp * (aggressive ? 0.38 : 0.48));
  if (cl.attackerAfter.hp < minRemainHp) return false;
  const myDmg = Math.max(1, (cl.attackerStrike && cl.attackerStrike.hpDamage) || cl.defenderAfter.hpLost || 0);
  const theirDmg = Math.max(0, (cl.defenderStrike && cl.defenderStrike.hpDamage) || cl.attackerAfter.hpLost || 0);
  const turnsToKill = Math.ceil(Math.max(1, rv.hp) / myDmg);
  const turnsToDie = theirDmg > 0 ? Math.ceil(Math.max(1, p.hp) / theirDmg) : 99;
  if (turnsToKill <= 3 && turnsToKill < turnsToDie) return true;
  return aggressive ? (myDmg >= theirDmg * 1.15 && turnsToKill <= 4) : (myDmg >= theirDmg * 1.35 && turnsToKill <= 3);
}

function needsCityPart(p, c) {
  if (!c || c.isRuined || c.isClosed || !c.relicPart) return false;
  const owned = Array.isArray(p.relicParts) && p.relicParts.some(rp => (typeof rp === 'string' ? rp : rp.id) === c.relicPart.id);
  return !owned;
}

function isLethalRival(p, rv) {
  if (!rv || !rv.alive || rv.id === p.id) return false;
  if (p.truces && p.truces[rv.id] > 0) return false;
  if (p.coalitionPact && p.coalitionPact.partnerId === rv.id) return false;
  const clTheir = Types.previewClash(rv, p);
  const clMine = Types.previewClash(p, rv);
  if (clTheir.defenderAfter.died) return true;
  if (clMine.attackerAfter.died && !clMine.defenderAfter.died) return true;
  const myDmg = Math.max(1, (clMine.attackerStrike && clMine.attackerStrike.hpDamage) || clMine.defenderAfter.hpLost || 0);
  const theirDmg = Math.max(0, (clMine.defenderStrike && clMine.defenderStrike.hpDamage) || clMine.attackerAfter.hpLost || 0);
  const tKill = Math.ceil(Math.max(1, rv.hp) / myDmg);
  const tDie = theirDmg > 0 ? Math.ceil(Math.max(1, p.hp) / theirDmg) : 99;
  return tDie <= tKill && tDie <= 2;
}

function findNearbyLethalRival(state, p, maxDist) {
  let worst = null;
  let bestDist = maxDist + 1;
  for (const h of state.heroes) {
    if (!h.alive || h.id === p.id) continue;
    const d = Types.manhattanDist(p.x, p.y, h.x, h.y);
    if (d <= maxDist && d < bestDist && isLethalRival(p, h)) {
      bestDist = d;
      worst = h;
    }
  }
  return worst;
}

function kiteAwayFrom(state, p, threat) {
  let bestDir = null;
  let bestScore = -9999;
  for (const d of Types.CARDINAL_DIRS) {
    const nx = p.x + d.dx;
    const ny = p.y + d.dy;
    if (!Types.inBounds(nx, ny, state.width, state.height)) continue;
    if (!Types.isTilePassable(state.grid[ny][nx].tileId)) continue;
    if (isTelegraphTile(state, nx, ny)) continue;
    if (Engine.getEntityAt(state, nx, ny)) continue;
    const dist = Types.manhattanDist(nx, ny, threat.x, threat.y);
    const tileBonus = state.grid[ny][nx].tileId === Types.TILE_TYPES.HEALING_SPRING ? 3 : 0;
    const sc = dist * 10 + tileBonus;
    if (sc > bestScore) {
      bestScore = sc;
      bestDir = d;
    }
  }
  return bestDir;
}

function canSafelyBeatMonster(p, m) {
  const cl = Types.previewClash(p, m);
  if (cl.attackerAfter.died) return false;
  if (cl.defenderAfter.died) return cl.attackerAfter.hp >= Math.floor(p.maxHp * 0.25);
  const myDmg = Math.max(1, (cl.attackerStrike && cl.attackerStrike.hpDamage) || cl.defenderAfter.hpLost || 0);
  const theirDmg = Math.max(0, (cl.defenderStrike && cl.defenderStrike.hpDamage) || cl.attackerAfter.hpLost || 0);
  const tKill = Math.ceil(Math.max(1, m.hp) / myDmg);
  const tDie = theirDmg > 0 ? Math.ceil(Math.max(1, p.hp) / theirDmg) : 99;
  return tKill < tDie && (p.hp - theirDmg * (tKill - 1)) >= Math.floor(p.maxHp * 0.3);
}

function chooseSmartAction(state, rng, archetype) {
  const p = Engine.getPlayer(state);
  const isRaider = archetype === 'RAIDER';

  if (state.activeCoalitionOffer) {
    return { type: Types.ACTIONS.RESPOND_COALITION_OFFER, payload: { accept: true } };
  }

  if (state.activeEncounter) {
    const rv = Engine.getHeroById(state, state.activeEncounter.rivalId);
    if (rv && isFavorableRivalClash(p, rv, isRaider || Boolean(p.pentagonForged || p.dragonSoulTurns > 0))) {
      return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice: Types.ENCOUNTER_CHOICES.DUEL };
    }
    if (isRaider) {
      if (p.potions < 3 && p.gold >= 25) {
        return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice: Types.ENCOUNTER_CHOICES.TRADE };
      }
      return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice: rng() < 0.55 ? Types.ENCOUNTER_CHOICES.TRUCE_ALLY : Types.ENCOUNTER_CHOICES.SHARE_MAP };
    }
    const r = rng();
    const choice = (p.potions < 3 && p.gold >= 25 && r < 0.35)
      ? Types.ENCOUNTER_CHOICES.TRADE
      : (r < 0.72 ? Types.ENCOUNTER_CHOICES.TRUCE_ALLY : Types.ENCOUNTER_CHOICES.SHARE_MAP);
    return { type: Types.ACTIONS.RESOLVE_ENCOUNTER, choice };
  }

  // 1. Emergency dodge off Bahamut telegraph tile
  if (isTelegraphTile(state, p.x, p.y)) {
    for (const d of Types.CARDINAL_DIRS) {
      const nx = p.x + d.dx;
      const ny = p.y + d.dy;
      if (Types.inBounds(nx, ny, state.width, state.height) &&
          Types.isTilePassable(state.grid[ny][nx].tileId) &&
          !isTelegraphTile(state, nx, ny) &&
          !Engine.getEntityAt(state, nx, ny)) {
        return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: d.dx, dy: d.dy };
      }
    }
  }

  // 2. Drink potion before entering danger or when wounded
  const nearLethal = findNearbyLethalRival(state, p, 3);
  if (p.potions > 0 && (p.hp <= Math.floor(p.maxHp * 0.55) || (nearLethal && p.hp <= Math.floor(p.maxHp * 0.8)))) {
    return { type: Types.ACTIONS.USE_POTION };
  }

  // 3. Survive lethal rival: teleport scroll or kite away
  if (nearLethal) {
    if (p.hp <= Math.floor(p.maxHp * 0.65) && p.teleportScrolls > 0 && (p.teleportCooldown || 0) <= 0 && (p.teleportPendingTurns || 0) <= 0) {
      return { type: Types.ACTIONS.USE_TELEPORT_SCROLL };
    }
    const kiteDir = kiteAwayFrom(state, p, nearLethal);
    if (kiteDir) return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: kiteDir.dx, dy: kiteDir.dy };
  }

  // 4. Use Hero Power proactively
  if (Engine.canUseHeroPower(state, p.id)) {
    const pType = p.heroPower.effectType;
    if (pType === 'DIPLOMATIC_EDICT' || pType === 'REVEAL_AND_SNIPE' || pType === 'RANGED_ARCANE_STRIKE' ||
        (pType === 'SHIELD_AND_HEAL' && (!p.shield || p.hp < p.maxHp - 3)) ||
        (pType === 'TRANSMUTE_ELIXIR' && (p.hp < p.maxHp - 5 || p.gold >= 40)) ||
        (!p.tempBuff && p.hp >= p.maxHp * 0.52)) {
      return { type: Types.ACTIONS.USE_HERO_POWER };
    }
  }

  // 5. Dash Pursuit on favorable/killable rivals (2-3 tiles)
  if (Engine.canUseDashPursuit(state, p.id) && p.hp >= p.maxHp * 0.5) {
    const dashTargets = Engine.findDashTargets(state, p);
    for (const dt of dashTargets) {
      if (dt.isHero && dt.dist >= 2) {
        const victim = Engine.getHeroById(state, dt.id);
        if (victim && isFavorableRivalClash(p, victim, true)) {
          return { type: Types.ACTIONS.DASH_PURSUIT, targetId: dt.id };
        }
      }
    }
  }

  // 6. Adjacent City-State Optimization (Potions -> Quest -> Pentagon Part -> Gear -> Suzerain/Plunder)
  const adjCity = Engine.getAdjacentCity(state, p);
  if (adjCity && !adjCity.isRuined && !adjCity.isClosed) {
    if (p.potions < 3 && p.gold >= 35) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.BUY_POTION };
    }
    if (Engine.canCompleteCityQuest(state, p, adjCity)) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.COMPLETE_QUEST };
    }
    const fav = (adjCity.favorByHero && adjCity.favorByHero[p.id]) || 0;
    if (needsCityPart(p, adjCity) && fav < 50 && p.gold >= 35) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.DONATE_GOLD };
    }
    const gearStats = Types.computeEquipmentBonuses(p.equipments || []);
    const gearAtCap = gearStats.atkBonus >= Types.COMBAT_RULES.gearBonusCaps.atk &&
      gearStats.maxArmorBonus >= Types.COMBAT_RULES.gearBonusCaps.maxArmor &&
      gearStats.maxHpBonus >= Types.COMBAT_RULES.gearBonusCaps.maxHp;
    if (!gearAtCap && p.gold >= 75) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.BUY_GEAR };
    }
    if (!isRaider && adjCity.suzerainId !== p.id && p.gold >= 45) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.DONATE_GOLD };
    }
    if (isRaider && !needsCityPart(p, adjCity) && p.level >= 5 && adjCity.guard && canSafelyBeatMonster(p, adjCity.guard)) {
      return { type: Types.ACTIONS.INTERACT_CITY, cityId: adjCity.id, subAction: Types.CITY_SUB_ACTIONS.PLUNDER_CITY };
    }
  }

  const avoidUnsafe = (x, y) => {
    if (isTelegraphTile(state, x, y)) return true;
    const ent = Engine.getEntityAt(state, x, y);
    if (!ent) return false;
    if (ent.isHero && ent.id !== p.id) return !isFavorableRivalClash(p, ent, true);
    if (ent.isMonster) return !canSafelyBeatMonster(p, ent);
    return false;
  };

  // 7. Heal when low HP
  if (p.hp <= Math.floor(p.maxHp * 0.45)) {
    const springDir = bfsFirstStep(
      state,
      p.x,
      p.y,
      (x, y, cell) => cell.tileId === Types.TILE_TYPES.HEALING_SPRING && (cell.springCooldown || 0) <= 0,
      avoidUnsafe
    );
    if (springDir) return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: springDir.dx, dy: springDir.dy };
    return { type: Types.ACTIONS.REST };
  }

  // 8. Priority Tier 1: Spirit Relics on map, Killable World Bosses (drop Spirit Relics!), Killable Bahamut, or Easy High-Value Rival Kills
  const tier1Dir = bfsFirstStep(
    state,
    p.x,
    p.y,
    (x, y) => {
      if (Engine.getWorldRelicAt(state, x, y)) return true;
      const ent = Engine.getEntityAt(state, x, y);
      if (ent && ent.isMonster && (ent.category === 'WORLD_BOSS' || ent.category === 'CENTRAL_RAID')) {
        return canSafelyBeatMonster(p, ent);
      }
      if (ent && ent.isHero && ent.id !== p.id && ent.alive && !(p.truces && p.truces[ent.id] > 0)) {
        const hasLoot = (ent.spiritRelics && ent.spiritRelics.length > 0) || ent.pentagonForged || isRaider || state.turn >= 80 || p.dragonSoulTurns > 0;
        if (hasLoot && isFavorableRivalClash(p, ent, true)) return true;
      }
      return false;
    },
    avoidUnsafe
  );
  if (tier1Dir) return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: tier1Dir.dx, dy: tier1Dir.dy };

  // 9. Priority Tier 2: Pentagon City Parts (when gold >= 70 or quest ready) + Treasure Shrines
  const tier2Dir = bfsFirstStep(
    state,
    p.x,
    p.y,
    (x, y, cell) => {
      if (cell.tileId === Types.TILE_TYPES.SHRINE) return true;
      const c = Engine.getCityAt(state, x, y);
      if (c && !c.isRuined && !c.isClosed) {
        if (Engine.canCompleteCityQuest(state, p, c)) return true;
        if (needsCityPart(p, c) && p.gold >= 70) return true;
        if (p.potions < 2 && p.gold >= 50) return true;
      }
      return false;
    },
    avoidUnsafe
  );
  if (tier2Dir) return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: tier2Dir.dx, dy: tier2Dir.dy };

  // 10. Priority Tier 3: Leveling up on Bandit Camps / Wild Monsters / Any Favorable Rival
  const tier3Dir = bfsFirstStep(
    state,
    p.x,
    p.y,
    (x, y) => {
      const ent = Engine.getEntityAt(state, x, y);
      if (ent && ent.isHero && ent.id !== p.id && ent.alive && !(p.truces && p.truces[ent.id] > 0)) {
        return isFavorableRivalClash(p, ent, true);
      }
      if (ent && ent.isMonster) {
        return canSafelyBeatMonster(p, ent);
      }
      return false;
    },
    avoidUnsafe
  );
  if (tier3Dir) return { type: Types.ACTIONS.MOVE_OR_BUMP, dx: tier3Dir.dx, dy: tier3Dir.dy };

  return { type: Types.ACTIONS.AUTO_EXPLORE_STEP };
}

function chooseDiplomatAction(state, rng) {
  return chooseSmartAction(state, rng, 'DIPLOMAT');
}

function chooseRaiderAction(state, rng) {
  return chooseSmartAction(state, rng, 'RAIDER');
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
