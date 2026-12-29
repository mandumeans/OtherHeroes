/**
 * Other Heroes — Stage 3: Castle Nosferatu (`src/castle-types.js`)
 * 12-Hero Gothic Vampire Castle Battle Royale Contract
 *
 * Core Pillars:
 *  - 36x36 Gothic Castle + 5-Phase Shrinking Blood Mist (Battle Royale Zone)
 *  - 12 Heroes (8 Classic + 3 Abyss + NEW Vampire Hunter 'Van Helsing') — 1 Player + 11 Autonomous AI Rivals
 *  - 5 Vampire Noble Houses (Suzerain Blood Pact vs Siege Plunder)
 *  - Periodic Blood Moon Frenzy (every 25 turns, 6-turn frenzy)
 *  - Fallen AI Rival Resurrection as Hostile Blood Thralls (non-survivor hunters)
 *  - 8 Active-Gimmick Cursed Relics usable by BOTH Player and AI Rivals (max 2 slots, Lv.1~2)
 *  - Central Throne Boss 'Progenitor Nosferatu' -> Slay for Supreme Sovereign Buff (Not instant win)
 *  - Pure Last Hero Standing Victory + Fast-Forward Post-Mortem Chronicle
 *
 * Zero-CORS UMD Module (`window.OtherHeroesCastleTypes` & `module.exports`).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.OtherHeroesCastleTypes = api;
  if (typeof window !== 'undefined') window.OtherHeroesCastleTypes = api;
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  var WORLD_CONFIG = Object.freeze({
    name: '노스페라투성 (Castle Nosferatu)',
    width: 48,
    height: 48,
    centerX: 24,
    centerY: 24,
    maxTurns: 300,
    totalHeroes: 12,
    playerCount: 1,
    aiRivalCount: 11,
    defaultVisionRadius: 4,
    stealthVisionPenalty: 1,
    minHeroSpawnDistance: 12,
    maxCursedRelics: 2,
    healingFountainCooldown: 20,
    healingFountainRatio: 0.35,
    dashCooldown: 4,
    dashBaseRange: 2,
    dashPursuitRange: 3
  });

  var TILE_TYPES = Object.freeze({
    COURTYARD: 0,
    ROSE_GARDEN: 1,
    CASTLE_WALL: 2,
    ASH_CRYPT: 3,
    BLOOD_MOAT: 4,
    CARPET_HALL: 5,
    CURSED_SHRINE: 6,
    HOLY_FOUNTAIN: 7,
    HOUSE_CARMILLA: 8,
    HOUSE_VLAD: 9,
    HOUSE_ORLOK: 10,
    HOUSE_BATHORY: 11,
    HOUSE_DRACUL: 12,
    VAMPIRE_DEN: 13,
    THRONE_HALL: 14,
    RUINED_HOUSE: 15
  });

  var TILE_META = Object.freeze({
    0: Object.freeze({ id: 0, key: 'COURTYARD', name: '월광 석조 안뜰', passable: true, restHeal: 2, stealthPenalty: 0, desc: '달빛이 비치는 성채 석조 바닥. 휴식 시 HP +2.' }),
    1: Object.freeze({ id: 1, key: 'ROSE_GARDEN', name: '검은 장미 정원', passable: true, restHeal: 3, stealthPenalty: 1, desc: '가시 덩굴과 안개 속 은신 구역. 적 시야 -1, 휴식 HP +3.' }),
    2: Object.freeze({ id: 2, key: 'CASTLE_WALL', name: '고딕 검은 성벽', passable: false, restHeal: 0, stealthPenalty: 0, desc: '통행 불가한 육중한 석조 성벽.' }),
    3: Object.freeze({ id: 3, key: 'ASH_CRYPT', name: '잿빛 납골 묘지', passable: true, restHeal: 1, stealthPenalty: 0, desc: '오래된 석관이 놓인 묘역. 휴식 시 HP +1.' }),
    4: Object.freeze({ id: 4, key: 'BLOOD_MOAT', name: '핏빛 해자', passable: false, restHeal: 0, stealthPenalty: 0, desc: '건널 수 없는 붉은 혈액의 해자.' }),
    5: Object.freeze({ id: 5, key: 'CARPET_HALL', name: '진홍 대성당 회랑', passable: true, restHeal: 2, stealthPenalty: 0, desc: '붉은 융단이 깔린 성채 내부 회랑. 질주 쿨 보너스.' }),
    6: Object.freeze({ id: 6, key: 'CURSED_SHRINE', name: '저주 성물 제단', passable: true, restHeal: 2, stealthPenalty: 0, desc: '고대 흡혈 기믹이 봉인된 성소. 진입 시 저주 성물 획득!' }),
    7: Object.freeze({ id: 7, key: 'HOLY_FOUNTAIN', name: '은빛 성수 분수', passable: true, restHeal: 4, stealthPenalty: 0, desc: '축복받은 성수. 진입 시 체력 35% 회복 (20턴 쿨).' }),
    8: Object.freeze({ id: 8, key: 'HOUSE_CARMILLA', name: '카르밀라 진홍 성관', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 외교 혈맹 또는 성관 약탈.' }),
    9: Object.freeze({ id: 9, key: 'HOUSE_VLAD', name: '블라드 철가시 요새', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 외교 혈맹 또는 성관 약탈.' }),
    10: Object.freeze({ id: 10, key: 'HOUSE_ORLOK', name: '오를록 어둠 첨탑', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 외교 혈맹 또는 성관 약탈.' }),
    11: Object.freeze({ id: 11, key: 'HOUSE_BATHORY', name: '바토리 피의 대성당', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 외교 혈맹 또는 성관 약탈.' }),
    12: Object.freeze({ id: 12, key: 'HOUSE_DRACUL', name: '드라쿨 황금 납골당', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 외교 혈맹 또는 성관 약탈.' }),
    13: Object.freeze({ id: 13, key: 'VAMPIRE_DEN', name: '권속의 소굴', passable: true, restHeal: 1, stealthPenalty: 0, desc: '흡혈귀 권속과 가고일이 둥지를 튼 위험 구역.' }),
    14: Object.freeze({ id: 14, key: 'THRONE_HALL', name: '혈월의 알현실', passable: true, restHeal: 2, stealthPenalty: 0, desc: '성채 정중앙 옥좌. 40턴에 진조 노스페라투가 강림합니다.' }),
    15: Object.freeze({ id: 15, key: 'RUINED_HOUSE', name: '불타는 혈족 폐허', passable: true, restHeal: 1, stealthPenalty: 0, desc: '약탈당해 불타는 혈족 성관. 25턴 후 복구됩니다.' })
  });

  // 6-Phase Shrinking Poison Cloud (Chebyshev distance from center (24, 24))
  var BLOOD_MIST_PHASES = Object.freeze([
    Object.freeze({ phase: 0, startTurn: 1,   warnTurn: 1,   safeRadius: 24, damagePerTurn: 0,  label: '성채 외곽 개방 (독구름 대기)' }),
    Object.freeze({ phase: 1, startTurn: 55,  warnTurn: 50,  safeRadius: 19, damagePerTurn: 2,  label: '1차 독구름 축소 (외곽 정원 오염)' }),
    Object.freeze({ phase: 2, startTurn: 90,  warnTurn: 85,  safeRadius: 15, damagePerTurn: 3,  label: '2차 독구름 축소 (외성벽 봉쇄)' }),
    Object.freeze({ phase: 3, startTurn: 125, warnTurn: 120, safeRadius: 11, damagePerTurn: 5,  label: '3차 독구름 축소 (내성 회랑 압박)' }),
    Object.freeze({ phase: 4, startTurn: 160, warnTurn: 155, safeRadius: 7,  damagePerTurn: 7,  label: '4차 독구름 축소 (대성당 포위)' }),
    Object.freeze({ phase: 5, startTurn: 195, warnTurn: 190, safeRadius: 3,  damagePerTurn: 10, label: '최종 독구름 (알현실 최후 결전)' })
  ]);

  // Periodic Blood Moon Frenzy
  var BLOOD_MOON_CONFIG = Object.freeze({
    intervalTurns: 25,
    durationTurns: 6,
    warnBeforeTurns: 2,
    heroAtkBonus: 2,
    lifestealBonus: 3,
    monsterAtkBonus: 2,
    killGoldBonus: 40,
    normalThrallChance: 0.55,
    bloodMoonThrallChance: 0.85
  });

  // Central Throne Boss: Progenitor Nosferatu (Slay -> Supreme Buff, NOT instant win)
  var NOSFERATU_BOSS_CONFIG = Object.freeze({
    warnTurn: 55,
    spawnTurn: 60,
    id: 'castle_boss_nosferatu',
    name: '진조 흡혈마제 노스페라투',
    atk: 19,
    maxHp: 140,
    maxArmor: 8,
    xpReward: 140,
    goldReward: 240,
    extFrame: 1,
    keywords: Object.freeze(['LIFESTEAL', 'PIERCE']),
    supremeBuff: Object.freeze({
      id: 'SOVEREIGN_OF_BLOOD',
      name: '진조의 혈관',
      atkBonus: 6,
      maxHpBonus: 20,
      maxArmorBonus: 4,
      gimmickDamageMult: 1.4,
      keywords: Object.freeze(['LIFESTEAL', 'PIERCE'])
    })
  });

  // 12 Playable & AI Rival Heroes (8 Classics + 3 Abyss + NEW Vampire Hunter)
  var CASTLE_HEROES = Object.freeze([
    Object.freeze({
      id: 'vampire_hunter', name: '반 헬싱', title: '뱀파이어 헌터', fullName: '뱀파이어 헌터 반 헬싱',
      roleLabel: '기교', combatRole: 'AGILE', aiPersonality: 'SLAYER',
      icon: '🦇', spriteFrame: 4, castleFrame: 0, isNewCastleHero: true,
      atk: 12, maxHp: 35, maxArmor: 5, keywords: Object.freeze(['FIRST_STRIKE']),
      power: Object.freeze({
        id: 'SILVER_BOLT', name: '은탄 사냥', cooldown: 3, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 반격 없는 은탄 사격(ATK+2, 뱀파이어/권속/보스 +5 추가 피해) + 다음 교전 관통'
      })
    }),
    Object.freeze({
      id: 'paladin', name: '레온하르트', title: '성기사', fullName: '성기사 레온하르트',
      roleLabel: '수호', combatRole: 'GUARDIAN', aiPersonality: 'DIPLOMAT',
      icon: '🛡️', spriteFrame: 0,
      atk: 10, maxHp: 38, maxArmor: 6, keywords: Object.freeze(['DIVINE_SHIELD']),
      power: Object.freeze({
        id: 'DIVINE_AEGIS', name: '신성한 방패', cooldown: 3, targetType: 'SELF',
        desc: '보호막 충전 + HP +5 회복 + 다음 교전 공+3·관통'
      })
    }),
    Object.freeze({
      id: 'berserker', name: '카르간', title: '광전사', fullName: '광전사 카르간',
      roleLabel: '무투', combatRole: 'MARTIAL', aiPersonality: 'RAIDER',
      icon: '🪓', spriteFrame: 1,
      atk: 13, maxHp: 40, maxArmor: 4, keywords: Object.freeze(['PIERCE']),
      power: Object.freeze({
        id: 'BLOOD_FURY', name: '피의 격노', cooldown: 2, targetType: 'SELF',
        desc: 'HP 2 소모 → 방어 +3 · 다음 교전 선제·공+5·관통, 처치 시 HP +8 회복'
      })
    }),
    Object.freeze({
      id: 'rogue', name: '닉스', title: '그림자 도적', fullName: '그림자 도적 닉스',
      roleLabel: '기교', combatRole: 'AGILE', aiPersonality: 'OPPORTUNIST',
      icon: '🗡️', spriteFrame: 2,
      atk: 12, maxHp: 34, maxArmor: 5, keywords: Object.freeze(['FIRST_STRIKE']),
      power: Object.freeze({
        id: 'SHADOW_AMBUSH', name: '기습 일격', cooldown: 2, targetType: 'SELF',
        desc: '다음 교전 선제·공+5·관통, 처치 시 +45G 강탈 & HP +6'
      })
    }),
    Object.freeze({
      id: 'archmage', name: '이졸데', title: '대마도사', fullName: '대마도사 이졸데',
      roleLabel: '비전', combatRole: 'MYSTIC', aiPersonality: 'EXPLORER',
      icon: '🔮', spriteFrame: 3,
      atk: 12, maxHp: 31, maxArmor: 4, keywords: Object.freeze(['PIERCE']),
      power: Object.freeze({
        id: 'ARCANE_BOLT', name: '비전 화살', cooldown: 3, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 반격 없는 관통 마법 피해 (ATK+2)'
      })
    }),
    Object.freeze({
      id: 'ranger', name: '실반', title: '정찰가', fullName: '정찰가 실반',
      roleLabel: '기교', combatRole: 'AGILE', aiPersonality: 'EXPLORER',
      icon: '🏹', spriteFrame: 4,
      atk: 11, maxHp: 34, maxArmor: 4, keywords: Object.freeze(['FIRST_STRIKE']),
      power: Object.freeze({
        id: 'HAWKEYE_SHOT', name: '매의 저격', cooldown: 3, targetType: 'SELF_OR_RANGED', range: 4,
        desc: '반경 8칸 안개 제거 + 사거리 4칸 선제 화살(ATK+1) + 다음 교전 공+3'
      })
    }),
    Object.freeze({
      id: 'diplomat', name: '발렌틴 경', title: '외교관', fullName: '외교관 발렌틴 경',
      roleLabel: '수호', combatRole: 'GUARDIAN', aiPersonality: 'DIPLOMAT',
      icon: '📜', spriteFrame: 5,
      atk: 10, maxHp: 36, maxArmor: 5, keywords: Object.freeze(['DIVINE_SHIELD']),
      power: Object.freeze({
        id: 'ROYAL_DECREE', name: '혈족 칙령', cooldown: 3, targetType: 'SELF',
        desc: 'HP +5 · 방어도 풀충전 · +25G · 다음 교전 공+3'
      })
    }),
    Object.freeze({
      id: 'darkknight', name: '벨리온', title: '암흑기사', fullName: '암흑기사 벨리온',
      roleLabel: '무투', combatRole: 'MARTIAL', aiPersonality: 'SLAYER',
      icon: '💀', spriteFrame: 6,
      atk: 11, maxHp: 36, maxArmor: 5, keywords: Object.freeze(['LIFESTEAL']),
      power: Object.freeze({
        id: 'SOUL_SIPHON', name: '영혼 착취', cooldown: 3, targetType: 'SELF',
        desc: '다음 교전 흡혈 강화·공+4, 처치 시 영구 최대 HP +3'
      })
    }),
    Object.freeze({
      id: 'alchemist', name: '오르비스', title: '연금술사', fullName: '연금술사 오르비스',
      roleLabel: '비전', combatRole: 'MYSTIC', aiPersonality: 'OPPORTUNIST',
      icon: '⚗️', spriteFrame: 7,
      atk: 10, maxHp: 34, maxArmor: 4, keywords: Object.freeze(['LIFESTEAL']),
      power: Object.freeze({
        id: 'GOLDEN_ELIXIR', name: '황금 비약', cooldown: 3, targetType: 'SELF',
        desc: 'HP +7 & 방어 +3 회복, 35G 이상이면 자동 연성(영구 공+1)'
      })
    }),
    Object.freeze({
      id: 'healer', name: '세라피나', title: '성녀', fullName: '성녀 세라피나',
      roleLabel: '비전', combatRole: 'MYSTIC', aiPersonality: 'DIPLOMAT',
      icon: '✨', spriteFrame: 5, abyssFrame: 0,
      atk: 10, maxHp: 36, maxArmor: 5, keywords: Object.freeze(['DIVINE_SHIELD']),
      power: Object.freeze({
        id: 'HOLY_BLESSING', name: '성광의 축복', cooldown: 3, targetType: 'SELF',
        desc: 'HP +9 회복 + 보호막 충전 + 다음 교전 신성 관통(공+4·관통)'
      })
    }),
    Object.freeze({
      id: 'phantom_knight', name: '유령기사', title: '망령 기사', fullName: '망령 기사 유령기사',
      roleLabel: '수호', combatRole: 'GUARDIAN', aiPersonality: 'SLAYER',
      icon: '👻', spriteFrame: 6, abyssFrame: 1,
      atk: 12, maxHp: 37, maxArmor: 6, keywords: Object.freeze(['PIERCE']),
      power: Object.freeze({
        id: 'DREAD_CHARGE', name: '공포의 돌격', cooldown: 3, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 관통 원혼 일격(ATK+2) + 2턴간 적 공격력 -3 약화'
      })
    }),
    Object.freeze({
      id: 'abyss_witch', name: '심연의 마녀', title: '심연 마녀', fullName: '심연 마녀',
      roleLabel: '비전', combatRole: 'MYSTIC', aiPersonality: 'RAIDER',
      icon: '🧙‍♀️', spriteFrame: 3, abyssFrame: 2,
      atk: 12, maxHp: 32, maxArmor: 4, keywords: Object.freeze(['LIFESTEAL', 'PIERCE']),
      power: Object.freeze({
        id: 'DARK_SURGE', name: '암흑 쇄도', cooldown: 3, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 반격 없는 암흑 피해(ATK+3) + 피해 50% 흡혈'
      })
    })
  ]);

  // 5 Vampire Noble Houses (City-State Equivalent — Suzerain Blood Pact vs Siege Plunder)
  var NOBLE_HOUSES = Object.freeze([
    Object.freeze({
      id: 'house_carmilla', name: '카르밀라 진홍 성관', shortName: '카르밀라',
      tileId: TILE_TYPES.HOUSE_CARMILLA, theme: 'CRIMSON',
      suzerainSummary: '공격력 +2 · 영구 흡혈',
      suzerainBonus: Object.freeze({ atk: 2, keyword: 'LIFESTEAL' }),
      questTitle: '적대 권속 또는 야수 2체 토벌',
      guardName: '카르밀라 혈족 근위장', guardAtk: 10, guardHp: 32, guardArmor: 4
    }),
    Object.freeze({
      id: 'house_vlad', name: '블라드 철가시 요새', shortName: '블라드',
      tileId: TILE_TYPES.HOUSE_VLAD, theme: 'IRON',
      suzerainSummary: '최대 방어 +3 · 영구 관통',
      suzerainBonus: Object.freeze({ maxArmor: 3, keyword: 'PIERCE' }),
      questTitle: '적대 권속 또는 야수 2체 토벌',
      guardName: '블라드 철갑 수문장', guardAtk: 11, guardHp: 35, guardArmor: 5
    }),
    Object.freeze({
      id: 'house_orlok', name: '오를록 어둠 첨탑', shortName: '오를록',
      tileId: TILE_TYPES.HOUSE_ORLOK, theme: 'ARCANE',
      suzerainSummary: '시야 +1 · 공격력 +2 · 선제타격',
      suzerainBonus: Object.freeze({ atk: 2, visionBonus: 1, keyword: 'FIRST_STRIKE' }),
      questTitle: '저주 성물 성소 또는 성채 탐험',
      guardName: '오를록 비전 수호자', guardAtk: 10, guardHp: 30, guardArmor: 4
    }),
    Object.freeze({
      id: 'house_bathory', name: '바토리 피의 대성당', shortName: '바토리',
      tileId: TILE_TYPES.HOUSE_BATHORY, theme: 'FAITH',
      suzerainSummary: '최대 HP +10 · 보호막 · 턴당 회복 +1',
      suzerainBonus: Object.freeze({ maxHp: 10, regen: 1, keyword: 'DIVINE_SHIELD' }),
      questTitle: '적대 권속 또는 야수 2체 토벌',
      guardName: '바토리 성당 기사장', guardAtk: 10, guardHp: 36, guardArmor: 5
    }),
    Object.freeze({
      id: 'house_dracul', name: '드라쿨 황금 납골당', shortName: '드라쿨',
      tileId: TILE_TYPES.HOUSE_DRACUL, theme: 'GOLD',
      suzerainSummary: '턴당 +6G · 공격력 +1 · 최대 방어 +2',
      suzerainBonus: Object.freeze({ atk: 1, maxArmor: 2, goldPerTurn: 6 }),
      questTitle: '혈족 헌납 또는 야수 2체 토벌',
      guardName: '드라쿨 황금 수호장', guardAtk: 11, guardHp: 33, guardArmor: 5
    })
  ]);

  // 8 Active-Gimmick Cursed Relics (Shared by Player AND AI Rivals! Max 2 slots, Lv.1~2)
  var CURSED_RELICS = Object.freeze([
    Object.freeze({
      id: 'crel_lightning', name: '뇌운의 혈관', tier: 'legendary', gimmick: 'LIGHTNING',
      artAtlas: 'spritesheet_ext_clean', artFrame: 15, auraColor: 0xfacc15,
      atk: 2, maxHp: 4,
      lv1: Object.freeze({ interval: 2, range: 4, damage: 7, targets: 1 }),
      lv2: Object.freeze({ interval: 1, range: 4, damage: 10, targets: 2 }),
      desc: '주기적으로 주변 적에게 하늘 낙뢰(관통) 자동 강타'
    }),
    Object.freeze({
      id: 'crel_inferno', name: '용염의 혈석', tier: 'legendary', gimmick: 'INFERNO',
      artAtlas: 'spritesheet_ext_clean', artFrame: 13, auraColor: 0xf97316,
      atk: 3, maxHp: 4,
      lv1: Object.freeze({ radius: 1, damage: 6 }),
      lv2: Object.freeze({ radius: 1, damage: 10 }),
      desc: '공격 시 대상 주변 3×3 모든 적에게 화염 폭발'
    }),
    Object.freeze({
      id: 'crel_orbit_blades', name: '혈월 성검진', tier: 'epic', gimmick: 'ORBIT_BLADES',
      artAtlas: 'spritesheet_ext_clean', artFrame: 12, auraColor: 0xfde047,
      atk: 1, maxArmor: 2,
      lv1: Object.freeze({ radius: 1, damage: 5 }),
      lv2: Object.freeze({ radius: 2, damage: 8 }),
      desc: '턴 종료 시 주변 적을 회전 성검으로 자동 참격'
    }),
    Object.freeze({
      id: 'crel_vamp_bats', name: '진홍 박쥐 군주', tier: 'epic', gimmick: 'VAMP_BATS',
      artAtlas: 'spritesheet_ext_clean', artFrame: 14, auraColor: 0xe11d48,
      maxHp: 5, keyword: 'LIFESTEAL',
      lv1: Object.freeze({ range: 2, targets: 1, damage: 5, heal: 3 }),
      lv2: Object.freeze({ range: 3, targets: 2, damage: 8, heal: 6 }),
      desc: '공격 시 박쥐 떼가 출격해 관통 피해 및 체력 흡수'
    }),
    Object.freeze({
      id: 'crel_void_chain', name: '공허 연쇄 창', tier: 'epic', gimmick: 'VOID_CHAIN',
      artAtlas: 'spritesheet_ext_clean', artFrame: 6, auraColor: 0xc084fc,
      atk: 2, keyword: 'PIERCE',
      lv1: Object.freeze({ range: 2, targets: 2, damage: 5 }),
      lv2: Object.freeze({ range: 3, targets: 3, damage: 8 }),
      desc: '공격 시 주변 적에게 공허 번개가 연쇄 폭발'
    }),
    Object.freeze({
      id: 'crel_frost_nova', name: '서리 결계 갑주', tier: 'rare', gimmick: 'FROST_NOVA',
      artAtlas: 'spritesheet_ext_clean', artFrame: 11, auraColor: 0x38bdf8,
      maxArmor: 2, keyword: 'DIVINE_SHIELD',
      lv1: Object.freeze({ interval: 2, radius: 2, damage: 5, weaken: 2 }),
      lv2: Object.freeze({ interval: 1, radius: 2, damage: 7, weaken: 3 }),
      desc: '주기적으로 주변 적에게 서리 폭발 및 공격력 약화'
    }),
    Object.freeze({
      id: 'crel_shadow_blades', name: '그림자 분신검', tier: 'rare', gimmick: 'SHADOW_BLADES',
      artAtlas: 'spritesheet_ext_clean', artFrame: 8, auraColor: 0xa855f7,
      atk: 1, keyword: 'FIRST_STRIKE',
      lv1: Object.freeze({ radius: 1, damage: 4 }),
      lv2: Object.freeze({ radius: 2, damage: 7 }),
      desc: '매 턴 행동 시 주변 적에게 그림자 분신 참격'
    }),
    Object.freeze({
      id: 'crel_holy_grail', name: '은빛 성배', tier: 'rare', gimmick: 'HOLY_GRAIL',
      artAtlas: 'spritesheet_ext_clean', artFrame: 5, auraColor: 0x34d399,
      maxHp: 4,
      lv1: Object.freeze({ interval: 3, radius: 2, damage: 4, heal: 4, armorGain: 1 }),
      lv2: Object.freeze({ interval: 2, radius: 2, damage: 7, heal: 6, armorGain: 2 }),
      desc: '주기적으로 성광 파동을 방출해 광역 피해와 체력 회복'
    })
  ]);

  // Castle Wild & Den Monster Templates
  var MONSTER_TEMPLATES = Object.freeze([
    Object.freeze({ id: 'gargoyle', name: '핏빛 가고일', atk: 6, maxHp: 18, maxArmor: 2, xp: 24, gold: 28, castleFrame: 1, isVampire: true }),
    Object.freeze({ id: 'night_stalker', name: '야행성 흡혈귀', atk: 8, maxHp: 22, maxArmor: 2, xp: 30, gold: 34, castleFrame: 3, isVampire: true, keywords: Object.freeze(['LIFESTEAL']) }),
    Object.freeze({ id: 'crimson_knight', name: '혈족 근위기사', atk: 10, maxHp: 30, maxArmor: 4, xp: 42, gold: 48, castleFrame: 2, isVampire: true, keywords: Object.freeze(['PIERCE']) })
  ]);

  var DIFFICULTY_CONFIGS = Object.freeze({
    EASY: Object.freeze({
      id: 'EASY', label: '쉬움',
      playerBonusAtk: 2, playerBonusHp: 8, playerBonusGold: 45, playerStartPotions: 3,
      xpMult: 1.25, aiStatScale: 0.88, monsterStatScale: 0.82, bossStatScale: 0.82
    }),
    NORMAL: Object.freeze({
      id: 'NORMAL', label: '보통',
      playerBonusAtk: 0, playerBonusHp: 0, playerBonusGold: 20, playerStartPotions: 2,
      xpMult: 1.0, aiStatScale: 1.0, monsterStatScale: 1.0, bossStatScale: 1.0
    }),
    HARD: Object.freeze({
      id: 'HARD', label: '어려움',
      playerBonusAtk: 0, playerBonusHp: -2, playerBonusGold: 0, playerStartPotions: 1,
      xpMult: 0.95, aiStatScale: 1.1, monsterStatScale: 1.12, bossStatScale: 1.15
    })
  });

  function getHeroById(heroId) {
    for (var i = 0; i < CASTLE_HEROES.length; i++) {
      if (CASTLE_HEROES[i].id === heroId) return CASTLE_HEROES[i];
    }
    return CASTLE_HEROES[0];
  }

  function getCursedRelicById(relicId) {
    for (var i = 0; i < CURSED_RELICS.length; i++) {
      if (CURSED_RELICS[i].id === relicId) return CURSED_RELICS[i];
    }
    return null;
  }

  function getBloodMistPhaseForTurn(turn) {
    var t = Number(turn) || 1;
    var active = BLOOD_MIST_PHASES[0];
    for (var i = 0; i < BLOOD_MIST_PHASES.length; i++) {
      if (t >= BLOOD_MIST_PHASES[i].startTurn) active = BLOOD_MIST_PHASES[i];
    }
    return active;
  }

  function getNextBloodMistPhase(turn) {
    var t = Number(turn) || 1;
    for (var i = 0; i < BLOOD_MIST_PHASES.length; i++) {
      if (t < BLOOD_MIST_PHASES[i].startTurn) return BLOOD_MIST_PHASES[i];
    }
    return null;
  }

  function isBloodMoonActive(turn) {
    var t = Number(turn) || 1;
    if (t < BLOOD_MOON_CONFIG.intervalTurns) return false;
    var mod = (t - BLOOD_MOON_CONFIG.intervalTurns) % BLOOD_MOON_CONFIG.intervalTurns;
    return mod >= 0 && mod < BLOOD_MOON_CONFIG.durationTurns;
  }

  return Object.freeze({
    WORLD_CONFIG: WORLD_CONFIG,
    TILE_TYPES: TILE_TYPES,
    TILE_META: TILE_META,
    BLOOD_MIST_PHASES: BLOOD_MIST_PHASES,
    BLOOD_MOON_CONFIG: BLOOD_MOON_CONFIG,
    NOSFERATU_BOSS_CONFIG: NOSFERATU_BOSS_CONFIG,
    CASTLE_HEROES: CASTLE_HEROES,
    NOBLE_HOUSES: NOBLE_HOUSES,
    CURSED_RELICS: CURSED_RELICS,
    MONSTER_TEMPLATES: MONSTER_TEMPLATES,
    DIFFICULTY_CONFIGS: DIFFICULTY_CONFIGS,
    getHeroById: getHeroById,
    getCursedRelicById: getCursedRelicById,
    getBloodMistPhaseForTurn: getBloodMistPhaseForTurn,
    getNextBloodMistPhase: getNextBloodMistPhase,
    isBloodMoonActive: isBloodMoonActive
  });
});
