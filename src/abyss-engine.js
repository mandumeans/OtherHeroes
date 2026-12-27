/**
 * Other Heroes (그 외의 영웅들) — Phase 3 (v3.0) Pure Deterministic Abyssal Dungeon Engine (`src/abyss-engine.js`)
 * Implements B1F~B5F Multi-Floor Dungeon, Pursuit Pressure, Light vs Dark 3v3 Faction Clash on B3F
 * (loser retreats & loses gold/gear), and B5F Abyss Dragon Allied Raid (Head vs Tail + Reconciliation Ending).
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

  function buildPartyUnit(heroDef, bonusAtk, bonusHp, bonusArmor) {
    var maxHp = heroDef.maxHp + (bonusHp || 0);
    var maxArmor = heroDef.maxArmor + (bonusArmor || 0);
    return {
      id: heroDef.id,
      name: heroDef.name,
      title: heroDef.title,
      icon: heroDef.icon,
      role: heroDef.role,
      spriteFrame: heroDef.spriteFrame,
      atk: heroDef.atk + (bonusAtk || 0),
      hp: maxHp,
      maxHp: maxHp,
      armor: maxArmor,
      maxArmor: maxArmor,
      alive: true
    };
  }

  function sumPartyPower(party) {
    var total = 0;
    for (var i = 0; i < party.length; i++) {
      var u = party[i];
      if (!u) continue;
      total += u.atk * 3 + u.maxHp + u.maxArmor * 2;
    }
    return total;
  }

  function sumPartyAtk(party) {
    var atk = 0;
    for (var i = 0; i < party.length; i++) {
      if (party[i] && party[i].alive) atk += party[i].atk;
    }
    return atk;
  }

  function applyDamageToParty(party, rawDmg) {
    var alive = party.filter(function (u) { return u.alive; });
    if (alive.length === 0) return 0;
    var perUnit = Math.max(1, Math.ceil(rawDmg / alive.length));
    var totalHpLost = 0;
    for (var i = 0; i < alive.length; i++) {
      var u = alive[i];
      var rem = perUnit;
      if (u.armor > 0) {
        var abs = Math.min(u.armor, rem);
        u.armor -= abs;
        rem -= abs;
      }
      if (rem > 0) {
        var before = u.hp;
        u.hp = Math.max(0, u.hp - rem);
        totalHpLost += (before - u.hp);
        if (u.hp <= 0) u.alive = false;
      }
    }
    return totalHpLost;
  }

  function healParty(party, hpAmt, armorAmt) {
    for (var i = 0; i < party.length; i++) {
      var u = party[i];
      if (!u.alive) continue;
      if (hpAmt > 0) u.hp = clamp(u.hp + hpAmt, 1, u.maxHp);
      if (armorAmt > 0) u.armor = clamp(u.armor + armorAmt, 0, u.maxArmor);
    }
  }

  function createAbyssState(opts) {
    var AT = getAbyssTypes();
    var options = opts || {};
    var factionId = options.faction === 'DARK' ? 'DARK' : 'LIGHT';
    var rivalFactionId = factionId === 'DARK' ? 'LIGHT' : 'DARK';

    var factionPool = AT.getHeroesByFaction(factionId);
    var chosenIds = Array.isArray(options.heroIds) && options.heroIds.length === 3
      ? options.heroIds.slice(0, 3)
      : [factionPool[0].id, factionPool[1].id, factionPool[2].id];

    var rivalPool = AT.getHeroesByFaction(rivalFactionId);
    var rivalIds = [rivalPool[0].id, rivalPool[1].id, rivalPool[2].id];

    var playerParty = chosenIds.map(function (id) { return buildPartyUnit(AT.getHeroById(id), 0, 0, 0); });
    var rivalParty = rivalIds.map(function (id) { return buildPartyUnit(AT.getHeroById(id), 0, 0, 0); });

    var playerSynergy = AT.resolvePartySynergy(factionId, chosenIds);
    var rivalSynergy = AT.resolvePartySynergy(rivalFactionId, rivalIds);

    return {
      mode: 'ABYSS_DUNGEON',
      status: 'EXPLORING', // 'EXPLORING' | 'COMBAT' | 'FLOOR_CLEAR' | 'RECONCILIATION_VICTORY' | 'DEFEAT'
      turn: 1,
      floor: 1,
      room: 1,
      maxRoomsOnFloor: AT.FLOORS[0].rooms,
      pursuitGauge: 15,
      gold: 80,
      gearBonusAtk: 0,
      gearBonusArmor: 0,
      faction: factionId,
      rivalFaction: rivalFactionId,
      playerParty: playerParty,
      rivalParty: rivalParty,
      playerSynergy: playerSynergy,
      rivalSynergy: rivalSynergy,
      synergyCooldown: 0,
      b3ClashOutcome: null, // 'PLAYER_WIN' | 'RIVAL_WIN'
      dragonRolePlayer: null, // 'HEAD' | 'TAIL'
      dragonRoleRival: null, // 'TAIL' | 'HEAD'
      activeEncounter: null,
      logs: [
        '📜 ' + AT.FACTIONS[factionId].name + ' 3인 원정대가 B1F 『왕궁 지하 납골당』에 진입했습니다.',
        '👀 멀리서 ' + AT.FACTIONS[rivalFactionId].name + '의 횃불 흔적이 어렴풋이 포착됩니다.'
      ]
    };
  }

  function pushLog(state, text) {
    state.logs.unshift('T' + state.turn + ' · ' + text);
    if (state.logs.length > 30) state.logs.length = 30;
  }

  function spawnFloorEncounter(state, kind) {
    var AT = getAbyssTypes();
    var fDef = AT.FLOORS[state.floor - 1] || AT.FLOORS[0];
    if (kind === 'RIVAL_CLASH') {
      var rAtk = Math.round(sumPartyAtk(state.rivalParty) * 0.72);
      var rHp = 95;
      state.activeEncounter = {
        kind: 'RIVAL_CLASH',
        name: AT.FACTIONS[state.rivalFaction].name + ' 3인 원정대',
        icon: state.rivalFaction === 'DARK' ? '💀' : '🛡️',
        atk: rAtk,
        hp: rHp,
        maxHp: rHp,
        desc: '지하 3층 광장에서 숙적 진영과 정면 충돌! 패배 시 전리품을 빼앗기고 도주합니다.'
      };
      state.status = 'COMBAT';
      pushLog(state, '⚔️ [B3F 정면 충돌!] ' + state.activeEncounter.name + '와(과) 3 vs 3 힘싸움이 시작되었습니다!');
      return;
    }
    if (kind === 'ABYSS_DRAGON') {
      var pPower = sumPartyPower(state.playerParty) + (state.b3ClashOutcome === 'PLAYER_WIN' ? 30 : 0);
      var rPower = sumPartyPower(state.rivalParty) + (state.b3ClashOutcome === 'RIVAL_WIN' ? 30 : 0);
      var playerStronger = pPower >= rPower;
      state.dragonRolePlayer = playerStronger ? 'HEAD' : 'TAIL';
      state.dragonRoleRival = playerStronger ? 'TAIL' : 'HEAD';
      state.activeEncounter = {
        kind: 'ABYSS_DRAGON',
        name: '심연의 지배자 어비스 드래곤',
        icon: '🐉',
        atk: playerStronger ? 26 : 19,
        hp: 260,
        maxHp: 260,
        allyDps: playerStronger ? 16 : 22,
        desc: playerStronger
          ? '강한 팀인 아군이 『머리(Head)』를 정면 담당하고, 반대 진영이 『꼬리(Tail)』를 협공합니다!'
          : '강한 팀인 반대 진영이 『머리(Head)』를 맡고, 아군이 『꼬리(Tail)』를 노려 협공합니다!'
      };
      state.status = 'COMBAT';
      pushLog(state, '🤝 [임시 연합 체결!] 양 진영이 어비스 드래곤을 향해 협공을 개시합니다! (아군: ' + (playerStronger ? '머리 담당' : '꼬리 담당') + ')');
      return;
    }

    var isAmbush = kind === 'AMBUSH';
    var hp = fDef.enemyHp + (isAmbush ? 14 : 0);
    var atk = fDef.enemyAtk + (isAmbush ? 3 : 0);
    state.activeEncounter = {
      kind: isAmbush ? 'AMBUSH' : 'SQUAD',
      name: isAmbush ? (fDef.code + ' 심연 추격대 (기습!)') : (fDef.code + ' 심연 수호 무리'),
      icon: isAmbush ? '👁️' : '👹',
      atk: atk,
      hp: hp,
      maxHp: hp,
      desc: isAmbush ? '발자국을 쫓아온 추격대가 매복해 있었습니다!' : '미궁 통로를 지키는 심연 몬스터 무리입니다.'
    };
    state.status = 'COMBAT';
    pushLog(state, (isAmbush ? '⚠️ ' : '⚔️ ') + state.activeEncounter.name + '와(과) 교전 개시!');
  }

  function dispatchAbyssAction(prevState, action) {
    var AT = getAbyssTypes();
    var state = JSON.parse(JSON.stringify(prevState));
    if (!action || state.status === 'RECONCILIATION_VICTORY' || state.status === 'DEFEAT') return state;

    state.turn += 1;
    if (state.synergyCooldown > 0) state.synergyCooldown -= 1;

    if (action.type === 'EXPLORE' && state.status === 'EXPLORING') {
      state.room += 1;
      state.pursuitGauge = clamp(state.pursuitGauge + 28, 0, 100);
      var fDef = AT.FLOORS[state.floor - 1] || AT.FLOORS[0];

      // B3F final room triggers Rival Faction 3v3 Clash!
      if (state.floor === 3 && state.room >= state.maxRoomsOnFloor && !state.b3ClashOutcome) {
        spawnFloorEncounter(state, 'RIVAL_CLASH');
        return state;
      }

      if (state.pursuitGauge >= 100) {
        state.pursuitGauge = 20;
        spawnFloorEncounter(state, 'AMBUSH');
        return state;
      }

      if (state.room % 2 === 0) {
        spawnFloorEncounter(state, 'SQUAD');
      } else {
        // Treasure / Indirect rival sighting
        var foundGold = 35 + state.floor * 15;
        state.gold += foundGold;
        state.gearBonusAtk += 1;
        for (var i = 0; i < state.playerParty.length; i++) {
          state.playerParty[i].atk += 1;
        }
        pushLog(state, '💎 심연 보물상자 발견! +' + foundGold + 'G · 파티 전원 공격력 +1');
        if (state.floor <= 2) {
          pushLog(state, '👣 [전령] ' + AT.FACTIONS[state.rivalFaction].name + '도 ' + fDef.code + ' 깊은 곳으로 이동 중입니다.');
        }
        if (state.room >= state.maxRoomsOnFloor) {
          state.status = 'FLOOR_CLEAR';
          pushLog(state, '🪜 ' + fDef.code + ' 돌파 완료! 다음 층 계단이 열렸습니다.');
        }
      }
      return state;
    }

    if (action.type === 'REST_CAMP' && (state.status === 'EXPLORING' || state.status === 'FLOOR_CLEAR')) {
      healParty(state.playerParty, 10, 4);
      state.pursuitGauge = clamp(state.pursuitGauge + 20, 0, 100);
      pushLog(state, '⛺ 임시 야영: 아군 전원 HP +10 / 방어도 +4 회복 (추격 압박 +20%)');
      if (state.pursuitGauge >= 100 && state.status === 'EXPLORING') {
        state.pursuitGauge = 20;
        spawnFloorEncounter(state, 'AMBUSH');
      }
      return state;
    }

    if (action.type === 'DESCEND_FLOOR' && state.status === 'FLOOR_CLEAR') {
      if (state.floor < 5) {
        state.floor += 1;
        state.room = 1;
        state.pursuitGauge = 15;
        var nextF = AT.FLOORS[state.floor - 1];
        state.maxRoomsOnFloor = nextF.rooms;
        healParty(state.playerParty, 8, 6);
        pushLog(state, '🪜 ' + nextF.code + ' 『' + nextF.name + '』 진입! ' + nextF.desc);
        if (nextF.isBossFloor) {
          spawnFloorEncounter(state, 'ABYSS_DRAGON');
        } else {
          state.status = 'EXPLORING';
        }
      }
      return state;
    }

    if ((action.type === 'FIGHT_ATTACK' || action.type === 'USE_SYNERGY') && state.status === 'COMBAT' && state.activeEncounter) {
      var enc = state.activeEncounter;
      var useSyn = action.type === 'USE_SYNERGY' && state.synergyCooldown <= 0;
      var dmg = sumPartyAtk(state.playerParty);

      if (useSyn) {
        var syn = state.playerSynergy;
        dmg += (syn.power || 15);
        healParty(state.playerParty, syn.heal || 0, syn.armor || 0);
        if (syn.bonusGold) state.gold += syn.bonusGold;
        state.synergyCooldown = 4;
        pushLog(state, '✨ [협동기 발동!] 『' + syn.name + '』 — ' + dmg + ' 합동 피해!');
      } else {
        pushLog(state, '⚔️ 3인 일제 공격으로 ' + enc.name + '에게 ' + dmg + ' 피해!');
      }

      enc.hp = Math.max(0, enc.hp - dmg);

      // Allied rival party assists against Abyss Dragon!
      if (enc.kind === 'ABYSS_DRAGON' && enc.hp > 0) {
        var allyHit = enc.allyDps || 18;
        enc.hp = Math.max(0, enc.hp - allyHit);
        pushLog(state, '🤝 ' + AT.FACTIONS[state.rivalFaction].shortName + '(' + (state.dragonRoleRival === 'HEAD' ? '머리' : '꼬리') + ')이(가) 협공으로 ' + allyHit + ' 추가 피해!');
      }

      if (enc.hp <= 0) {
        if (enc.kind === 'ABYSS_DRAGON') {
          state.activeEncounter = null;
          state.status = 'RECONCILIATION_VICTORY';
          pushLog(state, '🐉💥 어비스 드래곤 격파! 빛과 어둠 두 진영이 전우애로 화해하며 심연의 미궁을 봉인했습니다!');
          return state;
        }
        if (enc.kind === 'RIVAL_CLASH') {
          state.b3ClashOutcome = 'PLAYER_WIN';
          state.gold += 120;
          state.gearBonusAtk += 3;
          state.gearBonusArmor += 2;
          for (var w = 0; w < state.playerParty.length; w++) {
            state.playerParty[w].atk += 3;
            state.playerParty[w].maxArmor += 2;
            state.playerParty[w].armor = state.playerParty[w].maxArmor;
          }
          state.activeEncounter = null;
          state.status = 'FLOOR_CLEAR';
          pushLog(state, '🏆 [B3F 힘싸움 승리!] 반대 진영이 퇴각하며 +120G와 장비(공+3/방+2)를 떨어뜨렸습니다!');
          return state;
        }
        var lootG = 30 + state.floor * 12;
        state.gold += lootG;
        state.activeEncounter = null;
        if (state.room >= state.maxRoomsOnFloor) {
          state.status = 'FLOOR_CLEAR';
          pushLog(state, '🪜 격파 완료 (+' + lootG + 'G)! 다음 층 계단이 열렸습니다.');
        } else {
          state.status = 'EXPLORING';
          pushLog(state, '✅ 교전 승리! +' + lootG + 'G 획득.');
        }
        return state;
      }

      // Enemy counter-attack
      var lost = applyDamageToParty(state.playerParty, enc.atk);
      pushLog(state, '💥 ' + enc.name + '의 반격! 파티 총 HP -' + lost);

      var anyAlive = state.playerParty.some(function (u) { return u.alive; });
      if (!anyAlive) {
        if (enc.kind === 'RIVAL_CLASH') {
          // B3F Rival Clash defeat: retreat instead of permadeath, lose gold & gear!
          state.b3ClashOutcome = 'RIVAL_WIN';
          var lostGold = Math.floor(state.gold * 0.4);
          state.gold = Math.max(0, state.gold - lostGold);
          for (var r = 0; r < state.playerParty.length; r++) {
            state.playerParty[r].alive = true;
            state.playerParty[r].hp = Math.max(8, Math.ceil(state.playerParty[r].maxHp * 0.55));
            state.playerParty[r].armor = state.playerParty[r].maxArmor;
          }
          state.activeEncounter = null;
          state.status = 'FLOOR_CLEAR';
          pushLog(state, '🏃 [B3F 힘싸움 패배 — 전략적 도주!] -' + lostGold + 'G를 빼앗기고 퇴각했습니다. 최하층에서 설욕하세요!');
          return state;
        }
        state.status = 'DEFEAT';
        pushLog(state, '💀 원정대가 심연 속에서 쓰러졌습니다...');
      }
      return state;
    }

    return state;
  }

  return Object.freeze({
    createAbyssState: createAbyssState,
    dispatchAbyssAction: dispatchAbyssAction
  });
});
