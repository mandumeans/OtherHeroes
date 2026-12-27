/**
 * Other Heroes (그 외의 영웅들) — Phase 3 (v3.0) Abyssal Dungeon Data Contracts (`src/abyss-types.js`)
 * Strictly isolated from Stage 1 Continent Mode (`src/types.js`, `src/engine.js`).
 * Zero-CORS UMD: Safe in Browser (`file://`) and Node.js (`require`).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesAbyssTypes = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesAbyssTypes = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  var FACTIONS = Object.freeze({
    LIGHT: Object.freeze({
      id: 'LIGHT',
      name: '빛의 수호 진영',
      shortName: '왕국 연합',
      color: '#fde047',
      desc: '아르카디아 왕국의 수호자들. 회복·보호막·균형 잡힌 화력으로 심연을 정화합니다.'
    }),
    DARK: Object.freeze({
      id: 'DARK',
      name: '어둠의 원정대',
      shortName: '심연 군단',
      color: '#c084fc',
      desc: '힘과 패권을 추구하는 어둠의 강자들. 관통·흡혈·저주·폭발적 화력으로 미궁을 제압합니다.'
    })
  });

  var PROLOGUE_SLIDES = Object.freeze([
    Object.freeze({
      step: '1 / 2',
      title: '재앙의 흔적 — 왕궁 지하의 균열',
      text: '심연의 재앙룡 바하무트가 아르카디아 왕궁을 휩쓸고 지나간 자리— 무너진 왕궁 지하 깊은 곳의 지반이 갈라지며 끝없는 어둠의 『심연의 미궁(어비스)』이 모습을 드러냈다.'
    }),
    Object.freeze({
      step: '2 / 2',
      title: '두 진영의 출정 — 빛과 어둠의 경쟁',
      text: '미궁 최하층의 『어비스 드래곤』은 왕국 수호 진영에도, 어둠의 원정대에게도 공멸을 부르는 골칫덩어리였다. 두 숙적 진영은 각자 3인 파티를 꾸려 지하로 내려간다.'
    })
  ]);

  var ABYSS_HEROES = Object.freeze([
    // LIGHT FACTION (6)
    Object.freeze({ id: 'healer', faction: 'LIGHT', name: '세라피나', title: '성녀 힐러', role: 'HEALER', icon: '✨', spriteFrame: 5, abyssFrame: 0, atk: 8, maxHp: 44, maxArmor: 6, skillName: '성광의 축복', skillDesc: '아군 전원 HP +8 회복 및 보호막' }),
    Object.freeze({ id: 'paladin', faction: 'LIGHT', name: '레온하르트', title: '성기사', role: 'TANK', icon: '🛡️', spriteFrame: 0, atk: 11, maxHp: 58, maxArmor: 10, skillName: '수호의 서약', skillDesc: '아군 방어도 +4 및 신성 반격' }),
    Object.freeze({ id: 'archmage', faction: 'LIGHT', name: '이졸데', title: '대마도사', role: 'MAGE', icon: '🔮', spriteFrame: 3, atk: 14, maxHp: 40, maxArmor: 5, skillName: '비전 연쇄', skillDesc: '적 파티 전체에 관통 마법 피해' }),
    Object.freeze({ id: 'ranger', faction: 'LIGHT', name: '실반', title: '정찰가', role: 'SCOUT', icon: '🏹', spriteFrame: 4, atk: 13, maxHp: 44, maxArmor: 6, skillName: '심연 추적', skillDesc: '선제 사격 + 함정 회피' }),
    Object.freeze({ id: 'diplomat', faction: 'LIGHT', name: '발렌틴 경', title: '외교관', role: 'SUPPORT', icon: '📜', spriteFrame: 5, atk: 10, maxHp: 48, maxArmor: 7, skillName: '원정대 지휘', skillDesc: '아군 전원 공격력 +3 버프' }),
    Object.freeze({ id: 'alchemist', faction: 'LIGHT', name: '오르비스', title: '연금술사', role: 'ALCHEMIST', icon: '⚗️', spriteFrame: 7, atk: 11, maxHp: 46, maxArmor: 6, skillName: '비약 투척', skillDesc: '아군 HP +5 & 적 방어도 파쇄' }),

    // DARK FACTION (5)
    Object.freeze({ id: 'phantom_knight', faction: 'DARK', name: '유령기사', title: '망령 기사', role: 'TANK', icon: '👻', spriteFrame: 6, abyssFrame: 1, atk: 13, maxHp: 54, maxArmor: 9, skillName: '공포의 돌격', skillDesc: '방어 무시 돌진 + 적 공격력 약화' }),
    Object.freeze({ id: 'abyss_witch', faction: 'DARK', name: '심연의 마녀', title: '심연 마녀', role: 'MAGE', icon: '🧙‍♀️', spriteFrame: 3, abyssFrame: 2, atk: 15, maxHp: 39, maxArmor: 5, skillName: '암흑 쇄도', skillDesc: '광역 저주 피해 + 적 회복 감소' }),
    Object.freeze({ id: 'darkknight', faction: 'DARK', name: '벨리온', title: '암흑기사', role: 'TANK', icon: '💀', spriteFrame: 6, atk: 12, maxHp: 56, maxArmor: 9, skillName: '영혼 착취', skillDesc: '강력한 흡혈 일격' }),
    Object.freeze({ id: 'berserker', faction: 'DARK', name: '카르간', title: '광전사', role: 'BRUISER', icon: '🪓', spriteFrame: 1, atk: 15, maxHp: 48, maxArmor: 6, skillName: '피의 격노', skillDesc: 'HP 소모 → 폭발적 관통 강타' }),
    Object.freeze({ id: 'rogue', faction: 'DARK', name: '닉스', title: '그림자 도적', role: 'ASSASSIN', icon: '🗡️', spriteFrame: 2, atk: 14, maxHp: 42, maxArmor: 6, skillName: '그림자 습격', skillDesc: '선제 급소 타격 + 골드 강탈' })
  ]);

  var SYNERGY_SKILLS = Object.freeze([
    // LIGHT (5)
    Object.freeze({ id: 'syn_sanctuary', faction: 'LIGHT', requires: ['paladin', 'healer'], name: '성역의 방벽', desc: '아군 전원 HP +6 & 방어도 +6 충전', power: 0, heal: 6, armor: 6 }),
    Object.freeze({ id: 'syn_starlight', faction: 'LIGHT', requires: ['archmage', 'healer'], name: '성광 대마법진', desc: '적 전체 16 광역 피해 + 아군 HP +5', power: 16, heal: 5, armor: 0 }),
    Object.freeze({ id: 'syn_judgment', faction: 'LIGHT', requires: ['paladin', 'archmage'], name: '심판의 돌격', desc: '적 전체 20 관통 일격', power: 20, heal: 0, armor: 2 }),
    Object.freeze({ id: 'syn_venom_rain', faction: 'LIGHT', requires: ['ranger', 'alchemist'], name: '맹독 화살비', desc: '적 전체 18 방어무시 피해', power: 18, heal: 2, armor: 0 }),
    Object.freeze({ id: 'syn_royal_march', faction: 'LIGHT', requires: ['diplomat'], name: '왕국의 진군', desc: '적 전체 15 피해 + 아군 HP +4 & 방어도 +3', power: 15, heal: 4, armor: 3 }),

    // DARK (5)
    Object.freeze({ id: 'syn_abyss_storm', faction: 'DARK', requires: ['phantom_knight', 'abyss_witch'], name: '망령의 심연폭풍', desc: '적 전체 20 관통 마법 폭풍', power: 20, heal: 0, armor: 2 }),
    Object.freeze({ id: 'syn_blood_frenzy', faction: 'DARK', requires: ['darkknight', 'berserker'], name: '혈맹의 광란', desc: '적 전체 19 강타 + 아군 흡혈 HP +5', power: 19, heal: 5, armor: 0 }),
    Object.freeze({ id: 'syn_shadow_ambush', faction: 'DARK', requires: ['rogue', 'abyss_witch'], name: '어둠의 암살진', desc: '적 전체 21 선제 급소 피해', power: 21, heal: 0, armor: 0 }),
    Object.freeze({ id: 'syn_undying_wall', faction: 'DARK', requires: ['phantom_knight', 'darkknight'], name: '불사의 철벽', desc: '적 전체 14 피해 + 아군 방어도 +7 충전', power: 14, heal: 3, armor: 7 }),
    Object.freeze({ id: 'syn_raider_blitz', faction: 'DARK', requires: ['berserker', 'rogue'], name: '약탈자의 맹공', desc: '적 전체 18 연쇄 강타 + 골드 +40G', power: 18, heal: 0, armor: 0, bonusGold: 40 })
  ]);

  var ABYSS_RELICS = Object.freeze([
    Object.freeze({ id: 'rel_blade', icon: '⚔️', name: '심연의 검기', desc: '파티 전원 공격력 +4', atk: 4, maxHp: 0, maxArmor: 0, synPower: 0, synCdReduce: 0, healBonus: 0 }),
    Object.freeze({ id: 'rel_chalice', icon: '🏆', name: '성녀의 성배', desc: '후방 치유량 +6 · 전원 최대 HP +8', atk: 0, maxHp: 8, maxArmor: 0, synPower: 0, synCdReduce: 0, healBonus: 6 }),
    Object.freeze({ id: 'rel_aegis', icon: '🛡️', name: '불굴의 갑주', desc: '전원 최대 HP +14 · 최대 방어도 +4', atk: 0, maxHp: 14, maxArmor: 4, synPower: 0, synCdReduce: 0, healBonus: 0 }),
    Object.freeze({ id: 'rel_storm', icon: '⚡', name: '연쇄 번개', desc: '협동기 피해 +15 · 전원 공격력 +2', atk: 2, maxHp: 0, maxArmor: 0, synPower: 15, synCdReduce: 0, healBonus: 0 }),
    Object.freeze({ id: 'rel_hourglass', icon: '⏳', name: '가속의 모래시계', desc: '협동기 쿨타임 1턴 단축 · 방어도 +2', atk: 0, maxHp: 0, maxArmor: 2, synPower: 0, synCdReduce: 1, healBonus: 0 }),
    Object.freeze({ id: 'rel_plunder', icon: '💰', name: '약탈자의 주머니', desc: '즉시 +120G · 물약 +2개 보충 · 공 +2', atk: 2, maxHp: 0, maxArmor: 0, synPower: 0, synCdReduce: 0, healBonus: 0, bonusGold: 120, bonusPotions: 2 }),
    Object.freeze({ id: 'rel_crown', icon: '👑', name: '심연의 왕관', desc: '전원 공 +3 · 체 +10 · 방 +3', atk: 3, maxHp: 10, maxArmor: 3, synPower: 0, synCdReduce: 0, healBonus: 0 })
  ]);

  var FLOOR_GATEKEEPERS = Object.freeze({
    1: Object.freeze({ name: 'B1F 납골당 군주 (수호자)', spriteFrame: 10, atk: 9, hp: 52, armor: 3 }),
    2: Object.freeze({ name: 'B2F 수로 히드라 (수호자)', spriteFrame: 12, atk: 12, hp: 74, armor: 4 }),
    4: Object.freeze({ name: 'B4F 심연의 문지기 (수호자)', spriteFrame: 12, atk: 16, hp: 110, armor: 6 })
  });

  var FLOORS = Object.freeze([
    Object.freeze({ floor: 1, code: 'B1F', name: '왕궁 지하 납골당', rooms: 4, enemyAtk: 10, enemyHp: 42, desc: '바하무트의 흔적이 남은 지하 입구. 반대 진영의 발자국이 어렴풋이 보인다.' }),
    Object.freeze({ floor: 2, code: 'B2F', name: '침수된 마법 수로', rooms: 4, enemyAtk: 13, enemyHp: 56, desc: '어둠 속에서 추격자들이 흔적을 쫓아온다. 반대 진영도 빠르게 내려가고 있다.' }),
    Object.freeze({ floor: 3, code: 'B3F', name: '용암 균열 회랑', rooms: 4, enemyAtk: 16, enemyHp: 72, isRivalClashFloor: true, desc: '⚔️ 반대 진영 3인 원정대와 정면 충돌! 패배 시 전리품을 뺏기고 도주하게 된다.' }),
    Object.freeze({ floor: 4, code: 'B4F', name: '심연의 성채', rooms: 4, enemyAtk: 19, enemyHp: 88, desc: '최하층 직전의 성채. 전열을 정비하고 어비스 드래곤과의 결전을 준비하라.' }),
    Object.freeze({ floor: 5, code: 'B5F', name: '어비스 드래곤의 둥지', rooms: 1, isBossFloor: true, desc: '🐉 양 진영 임시 연합! 강한 팀은 『머리』, 약한 팀은 『꼬리』를 맡아 협공한다.' })
  ]);

  function getHeroById(id) {
    for (var i = 0; i < ABYSS_HEROES.length; i++) {
      if (ABYSS_HEROES[i].id === id) return ABYSS_HEROES[i];
    }
    return ABYSS_HEROES[0];
  }

  function getHeroesByFaction(factionId) {
    var out = [];
    for (var i = 0; i < ABYSS_HEROES.length; i++) {
      if (ABYSS_HEROES[i].faction === factionId) out.push(ABYSS_HEROES[i]);
    }
    return out;
  }

  var ROLE_COMBAT_MAP = Object.freeze({
    TANK: 'GUARDIAN',
    SUPPORT: 'GUARDIAN',
    BRUISER: 'MARTIAL',
    ASSASSIN: 'AGILE',
    SCOUT: 'AGILE',
    MAGE: 'MYSTIC',
    ALCHEMIST: 'MYSTIC',
    HEALER: 'MYSTIC'
  });

  var ROLE_BOLT_COLORS = Object.freeze({
    MAGE: 0xc084fc,
    SCOUT: 0x86efac,
    ALCHEMIST: 0xfbbf24,
    SUPPORT: 0x7dd3fc,
    BRUISER: 0xf87171,
    ASSASSIN: 0xe879f9,
    HEALER: 0xfde047
  });

  var TRAP_DEFS = Object.freeze({
    SPIKE: Object.freeze({ type: 'SPIKE', name: '가시 함정', icon: '🗡️', desc: '바닥에서 강철 가시가 솟아오릅니다.' }),
    CURSE: Object.freeze({ type: 'CURSE', name: '저주 룬 함정', icon: '🔮', desc: '심연의 저주가 방어도를 깎고 체력을 갉아먹습니다.' })
  });

  function resolvePartySynergy(factionId, heroIds) {
    var ids = Array.isArray(heroIds) ? heroIds : [];
    for (var i = 0; i < SYNERGY_SKILLS.length; i++) {
      var syn = SYNERGY_SKILLS[i];
      if (syn.faction !== factionId) continue;
      var ok = true;
      for (var r = 0; r < syn.requires.length; r++) {
        if (ids.indexOf(syn.requires[r]) === -1) { ok = false; break; }
      }
      if (ok) return syn;
    }
    return factionId === 'DARK'
      ? Object.freeze({ id: 'syn_dark_default', faction: 'DARK', name: '어둠의 일제 사격', desc: '적 전체 16 관통 피해', power: 16, heal: 2, armor: 2 })
      : Object.freeze({ id: 'syn_light_default', faction: 'LIGHT', name: '빛의 일제 돌격', desc: '적 전체 15 피해 + 아군 HP +4', power: 15, heal: 4, armor: 2 });
  }

  return Object.freeze({
    FACTIONS: FACTIONS,
    PROLOGUE_SLIDES: PROLOGUE_SLIDES,
    ABYSS_HEROES: ABYSS_HEROES,
    SYNERGY_SKILLS: SYNERGY_SKILLS,
    ABYSS_RELICS: ABYSS_RELICS,
    FLOOR_GATEKEEPERS: FLOOR_GATEKEEPERS,
    FLOORS: FLOORS,
    ROLE_COMBAT_MAP: ROLE_COMBAT_MAP,
    ROLE_BOLT_COLORS: ROLE_BOLT_COLORS,
    TRAP_DEFS: TRAP_DEFS,
    getHeroById: getHeroById,
    getHeroesByFaction: getHeroesByFaction,
    resolvePartySynergy: resolvePartySynergy
  });
});
