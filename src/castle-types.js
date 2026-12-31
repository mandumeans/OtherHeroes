/**
 * Other Heroes — Stage 3: Castle Nosferatu (`src/castle-types.js`)
 * 12-Hero Turn-Based Hack-and-Slash Roguelite Battle Royale Contract
 *
 * Core Pillars:
 *  - 64x64 Gothic Castle + 6-Phase Shrinking Poison Cloud (Battle Royale Zone)
 *  - 12 Heroes mapped to 4 Archetypes (STRIKE / RANGED / SURVIVAL / TRACK)
 *  - 8 Builds x 5 Tiers (AoE Farming vs Hero Duel per Archetype, Lv.1..5)
 *  - 11 Stage 2 Common Relics ported & rebalanced for 12-Hero Battle Royale (3 slots, Lv.1..3)
 *  - Gold-Free Progression: 3-Choice Rewards on Initial Build Fork, Level-Up, Cursed Shrines, Noble House Plunder & Boss/Thrall kills
 *  - 5 Vampire Noble Houses (Combat Quest Suzerain Passives, Cooldown Rest/Supply, Guard Plunder -> 3-Choice)
 *  - Periodic Blood Moon Frenzy, Fallen AI Thrall Resurrection, Central Throne Boss Nosferatu & Post-Mortem Chronicle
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
    width: 64,
    height: 64,
    centerX: 32,
    centerY: 32,
    maxTurns: 340,
    totalHeroes: 12,
    playerCount: 1,
    aiRivalCount: 11,
    defaultVisionRadius: 4,
    stealthVisionPenalty: 1,
    minHeroSpawnDistance: 15,
    maxCommonRelicSlots: 3,
    maxCommonRelicLevel: 3,
    maxBuildTier: 5,
    maxCursedRelics: 3,
    healingFountainCooldown: 18,
    healingFountainRatio: 0.4,
    houseHealCooldown: 12,
    houseSuzerainHealCooldown: 6,
    housePotionCooldown: 16,
    maxEventBudgetPerTurn: 28,
    maxChainDashPerTurn: 3,
    maxChainMarkExplosionsPerTurn: 6,
    maxSurvivalEnergy: 100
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
    5: Object.freeze({ id: 5, key: 'CARPET_HALL', name: '진홍 대성당 회랑', passable: true, restHeal: 2, stealthPenalty: 0, desc: '붉은 융단이 깔린 성채 내부 회랑.' }),
    6: Object.freeze({ id: 6, key: 'CURSED_SHRINE', name: '저주 성물 제단', passable: true, restHeal: 2, stealthPenalty: 0, desc: '고대 권능이 봉인된 성소. 진입 시 3지선다 성장 보상 획득!' }),
    7: Object.freeze({ id: 7, key: 'HOLY_FOUNTAIN', name: '은빛 성수 분수', passable: true, restHeal: 4, stealthPenalty: 0, desc: '축복받은 성수. 진입 시 체력 40% 회복 (18턴 쿨).' }),
    8: Object.freeze({ id: 8, key: 'HOUSE_CARMILLA', name: '카르밀라 진홍 성관', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 토벌 혈맹 · 성관 회복 · 약탈(3지선다).' }),
    9: Object.freeze({ id: 9, key: 'HOUSE_VLAD', name: '블라드 철가시 요새', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 토벌 혈맹 · 성관 회복 · 약탈(3지선다).' }),
    10: Object.freeze({ id: 10, key: 'HOUSE_ORLOK', name: '오를록 어둠 첨탑', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 토벌 혈맹 · 성관 회복 · 약탈(3지선다).' }),
    11: Object.freeze({ id: 11, key: 'HOUSE_BATHORY', name: '바토리 피의 대성당', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 토벌 혈맹 · 성관 회복 · 약탈(3지선다).' }),
    12: Object.freeze({ id: 12, key: 'HOUSE_DRACUL', name: '드라쿨 혈월 납골당', passable: true, restHeal: 3, stealthPenalty: 0, desc: '5대 혈족 가문 거점 — 토벌 혈맹 · 성관 회복 · 약탈(3지선다).' }),
    13: Object.freeze({ id: 13, key: 'VAMPIRE_DEN', name: '권속의 소굴', passable: true, restHeal: 1, stealthPenalty: 0, desc: '흡혈귀 권속과 가고일이 둥지를 튼 위험 구역.' }),
    14: Object.freeze({ id: 14, key: 'THRONE_HALL', name: '혈월의 알현실', passable: true, restHeal: 2, stealthPenalty: 0, desc: '성채 정중앙의 알현실.' }),
    15: Object.freeze({ id: 15, key: 'RUINED_HOUSE', name: '불타는 혈족 폐허', passable: true, restHeal: 1, stealthPenalty: 0, desc: '폐허가 된 혈족 성관.' })
  });

  // ============================================================================
  // 1. FOUR COMBAT ARCHETYPES & 8 BUILDS x 5 TIERS (SINGLE SOURCE OF TRUTH)
  // ============================================================================

  var ARCHETYPES = Object.freeze({
    STRIKE: Object.freeze({
      id: 'STRIKE',
      name: '타격',
      icon: '⚔️',
      actionId: 'DASH_STRIKE',
      actionName: '질주',
      targetMode: 'DIRECTION_OR_TILE',
      color: 0xf97316,
      badgeBg: '#7c2d12',
      summary: '이동과 공격을 결합해 적을 관통·추격합니다.',
      builds: Object.freeze(['strike_cleave', 'strike_pursuit'])
    }),
    RANGED: Object.freeze({
      id: 'RANGED',
      name: '사격',
      icon: '🏹',
      actionId: 'PROJECTILE_FIRE',
      actionName: '투사체 발사',
      targetMode: 'DIRECTION_OR_TARGET',
      color: 0x38bdf8,
      badgeBg: '#0c4a6e',
      summary: '방향과 사거리를 조절해 원거리 투사체를 발사합니다.',
      builds: Object.freeze(['ranged_spread', 'ranged_snipe'])
    }),
    SURVIVAL: Object.freeze({
      id: 'SURVIVAL',
      name: '생존',
      icon: '🛡️',
      actionId: 'ENERGY_RELEASE',
      actionName: '에너지 방출',
      targetMode: 'SELF_OR_TARGET',
      color: 0x34d399,
      badgeBg: '#064e3b',
      summary: '피격·보호막·회복·흡혈로 축적한 생존 에너지를 방출합니다.',
      builds: Object.freeze(['survival_shockwave', 'survival_counter'])
    }),
    TRACK: Object.freeze({
      id: 'TRACK',
      name: '추적',
      icon: '🎯',
      actionId: 'APPLY_MARK',
      actionName: '표식 부여',
      targetMode: 'RANGED_ENEMY',
      color: 0xc084fc,
      badgeBg: '#4c1d95',
      summary: '적에게 표식을 새겨 위치를 추적하고 폭발·약화시킵니다.',
      builds: Object.freeze(['track_chain', 'track_hunt'])
    })
  });

  var ARCHETYPE_BUILDS = Object.freeze({
    // ---------------- 4.1 STRIKE (타격계 — 질주) ----------------
    strike_cleave: Object.freeze({
      id: 'strike_cleave',
      archetype: 'STRIKE',
      style: 'FARMING',
      styleLabel: '광역 파밍',
      name: '폭쇄 질주',
      icon: '💥',
      artAtlas: 'spritesheet_ext_clean',
      artFrame: 12,
      auraColor: 0xf97316,
      targetMode: 'DIRECTION_OR_TILE',
      desc: '경로상 적을 관통하며 쓸어버리는 광역 질주 빌드.',
      tiers: Object.freeze([
        Object.freeze({
          tier: 1, range: 2, cooldown: 2, width: 0, aftershockDmg: 0, killCdReduce: 0, chainMax: 0,
          monsterMult: 1.0, heroMult: 0.85, flatBonus: 3, dashArmorGain: 2,
          trigger: '능동 [F] · 방향/타일 지정', target: '경로상 모든 적',
          desc: '2칸 직선 질주하며 경로상 모든 적 타격 (공 100% +3 · 영웅 85% · 방어 +2 · 쿨 2턴)',
          upgradeNote: '폭쇄 질주 해금 · 2칸 경로 관통'
        }),
        Object.freeze({
          tier: 2, range: 3, cooldown: 2, width: 0, aftershockDmg: 0, killCdReduce: 0, chainMax: 0,
          monsterMult: 1.1, heroMult: 0.92, flatBonus: 4, dashArmorGain: 3,
          trigger: '능동 [F] · 방향/타일 지정', target: '3칸 경로상 모든 적',
          desc: '3칸 직선 질주하며 경로상 적 강타 (공 110% +4 · 영웅 92% · 방어 +3 · 쿨 2턴)',
          upgradeNote: '사거리 2→3칸 · 피해 계수 100%→110%'
        }),
        Object.freeze({
          tier: 3, range: 3, cooldown: 2, width: 1, aftershockDmg: 0, killCdReduce: 0, chainMax: 0,
          monsterMult: 1.18, heroMult: 0.95, flatBonus: 5, dashArmorGain: 3,
          trigger: '능동 [F] · 방향/타일 지정', target: '3칸 경로 + 양옆 1칸',
          desc: '3칸 질주 시 경로 양옆 1칸까지 광역 타격 확장 (공 118% +5 · 영웅 95% · 쿨 2턴)',
          upgradeNote: '경로 양옆 1칸 광역 타격 확장!'
        }),
        Object.freeze({
          tier: 4, range: 3, cooldown: 2, width: 1, aftershockDmg: 8, killCdReduce: 1, chainMax: 0,
          monsterMult: 1.24, heroMult: 1.0, flatBonus: 6, dashArmorGain: 4,
          trigger: '능동 [F] · 처치 시 쿨 -1', target: '경로 + 양옆 + 폭발 잔상',
          desc: '지나간 경로에 폭발 잔상(관통 8) 생성 & 처치 시 쿨타임 -1 (공 124% +6 · 쿨 2턴)',
          upgradeNote: '폭발 잔상(+8) · 처치 시 쿨 -1'
        }),
        Object.freeze({
          tier: 5, range: 4, cooldown: 2, width: 1, aftershockDmg: 12, killCdReduce: 1, chainMax: 3,
          monsterMult: 1.32, heroMult: 1.05, flatBonus: 8, dashArmorGain: 5,
          trigger: '능동 [F] · 처치 시 연쇄 질주(최대 3회)', target: '4칸 연쇄 경로 + 전체 연쇄 폭발',
          desc: '★ 5단계 각성: 4칸 질주 + 경로 전체 연쇄 폭발(관통 12) + 처치 시 다음 적에게 자동 연쇄 질주(턴당 최대 3회)',
          upgradeNote: '★ 각성: 4칸 연쇄 질주(최대 3연쇄) + 연쇄 폭발 12!'
        })
      ])
    }),

    strike_pursuit: Object.freeze({
      id: 'strike_pursuit',
      archetype: 'STRIKE',
      style: 'DUEL',
      styleLabel: '영웅전',
      name: '맹추격',
      icon: '⚡',
      artAtlas: 'spritesheet_ext_clean',
      artFrame: 10,
      auraColor: 0xf43f5e,
      targetMode: 'DIRECTION_OR_TILE',
      desc: '표적에게 집요하게 파고들어 일격에 제압하는 영웅전 질주 빌드.',
      tiers: Object.freeze([
        Object.freeze({
          tier: 1, range: 2, cooldown: 2, stackBonus: 0, maxStacks: 0, armorBreakRatio: 0, finisherHits: 1, finisherBonus: 0,
          monsterMult: 1.08, heroMult: 1.16, flatBonus: 4, dashArmorGain: 2,
          trigger: '능동 [F] · 표적/방향 지정', target: '단일 목표 (사거리 2칸)',
          desc: '2칸 내 목표에게 질주 접근해 집중 강타 (공 108% +4 · 영웅 116% · 쿨 2턴)',
          upgradeNote: '맹추격 해금 · 2칸 단일 집중 돌진'
        }),
        Object.freeze({
          tier: 2, range: 3, cooldown: 2, stackBonus: 0, maxStacks: 0, armorBreakRatio: 0, finisherHits: 1, finisherBonus: 0,
          monsterMult: 1.18, heroMult: 1.26, flatBonus: 5, dashArmorGain: 3,
          trigger: '능동 [F] · 표적/방향 지정', target: '단일 목표 (사거리 3칸)',
          desc: '추격 사거리 3칸 증가 및 집중 강타 강화 (공 118% +5 · 영웅 126% · 쿨 2턴)',
          upgradeNote: '추격 거리 2→3칸 · 영웅 계수 116%→126%'
        }),
        Object.freeze({
          tier: 3, range: 3, cooldown: 2, stackBonus: 0.25, maxStacks: 3, armorBreakRatio: 0, finisherHits: 1, finisherBonus: 0,
          monsterMult: 1.22, heroMult: 1.32, flatBonus: 6, dashArmorGain: 3,
          trigger: '능동 [F] · 동일 대상 연속 누적', target: '단일 목표 (추격 중첩 최대 3)',
          desc: '같은 적을 연속 타격 시 추격 중첩마다 피해 +25%(최대 3중첩) 누적 (쿨 2턴)',
          upgradeNote: '동일 대상 연속 타격 중첩(+25%×3) 해금!'
        }),
        Object.freeze({
          tier: 4, range: 4, cooldown: 2, stackBonus: 0.28, maxStacks: 3, armorBreakRatio: 0.55, finisherHits: 1, finisherBonus: 3,
          monsterMult: 1.28, heroMult: 1.4, flatBonus: 7, dashArmorGain: 4,
          trigger: '능동 [F] · 방어도 파쇄 + 4칸 추격', target: '단일 목표 (사거리 4칸)',
          desc: '4칸 추격 · 대상 방어도 55% 파쇄(2턴 약화) & 집중 타격 (영웅 140% · 쿨 2턴)',
          upgradeNote: '4칸 추격 · 방어도 55% 파쇄'
        }),
        Object.freeze({
          tier: 5, range: 4, cooldown: 2, stackBonus: 0.3, maxStacks: 3, armorBreakRatio: 0.7, finisherHits: 2, finisherBonus: 11,
          monsterMult: 1.38, heroMult: 1.56, flatBonus: 8, dashArmorGain: 5,
          trigger: '능동 [F] · 연속 2단 돌진 마무리', target: '단일 목표 (방어 70% 관통 2연격)',
          desc: '★ 5단계 각성: 4칸 연속 돌진 후 관통 마무리 일격(+11 고정 피해 · 처치 시 방어도 풀충전)',
          upgradeNote: '★ 각성: 연속 돌진 마무리(+11 고정 · 처치 방어 충전)!'
        })
      ])
    }),

    // ---------------- 4.2 RANGED (사격계 — 투사체 발사) ----------------
    ranged_spread: Object.freeze({
      id: 'ranged_spread',
      archetype: 'RANGED',
      style: 'FARMING',
      styleLabel: '광역 파밍',
      name: '확산 사격',
      icon: '✴️',
      artAtlas: 'spritesheet_ext_clean',
      artFrame: 13,
      auraColor: 0x38bdf8,
      targetMode: 'DIRECTION_OR_TARGET',
      desc: '적을 일직선으로 몰아 관통·분열 포격으로 섬멸하는 광역 사격 빌드.',
      tiers: Object.freeze([
        Object.freeze({
          tier: 1, range: 3, cooldown: 2, pierceAll: false, splashRadius: 0, splashDmg: 0, fanRays: 1,
          monsterMult: 1.0, heroMult: 0.9, flatBonus: 4, armorRestore: 2,
          trigger: '능동 [F] · 방향/대상 사격', target: '직선 첫 적 (사거리 3칸)',
          desc: '3칸 직선 투사체 발사 (공 100% +4 · 영웅 90% · 방어 +2 · 쿨 2턴)',
          upgradeNote: '확산 사격 해금 · 3칸 직선 투사체'
        }),
        Object.freeze({
          tier: 2, range: 4, cooldown: 2, pierceAll: false, splashRadius: 0, splashDmg: 0, fanRays: 1,
          monsterMult: 1.1, heroMult: 0.96, flatBonus: 5, armorRestore: 2,
          trigger: '능동 [F] · 방향/대상 사격', target: '직선 첫 적 (사거리 4칸)',
          desc: '사거리 4칸 증가 및 투사체 위력 강화 (공 110% +5 · 영웅 96% · 쿨 2턴)',
          upgradeNote: '사거리 3→4칸 · 피해 계수 100%→110%'
        }),
        Object.freeze({
          tier: 3, range: 4, cooldown: 2, pierceAll: true, splashRadius: 0, splashDmg: 0, fanRays: 1,
          monsterMult: 1.18, heroMult: 1.02, flatBonus: 6, armorRestore: 3,
          trigger: '능동 [F] · 경로 관통 사격', target: '4칸 일직선 모든 적 관통',
          desc: '투사체가 경로상의 모든 적을 관통해 후방까지 타격 (공 118% +6 · 쿨 2턴)',
          upgradeNote: '경로 완전 관통 해금!'
        }),
        Object.freeze({
          tier: 4, range: 5, cooldown: 2, pierceAll: true, splashRadius: 1, splashDmg: 9, fanRays: 1,
          monsterMult: 1.24, heroMult: 1.06, flatBonus: 7, armorRestore: 3,
          trigger: '능동 [F] · 관통 + 착탄 포격', target: '5칸 관통 + 착탄 3×3 포격',
          desc: '5칸 관통 사격 + 적중 지점에 3×3 분열 포격(관통 9) 추가 발생 (쿨 2턴)',
          upgradeNote: '사거리 5칸 · 적중 지점 3×3 분열 포격(+9)!'
        }),
        Object.freeze({
          tier: 5, range: 5, cooldown: 2, pierceAll: true, splashRadius: 1, splashDmg: 12, fanRays: 3,
          monsterMult: 1.34, heroMult: 1.12, flatBonus: 8, armorRestore: 4,
          trigger: '능동 [F] · 3갈래 확산 + 연쇄 포격', target: '부채꼴 3방향 5칸 관통 + 3×3 포격',
          desc: '★ 5단계 각성: 부채꼴 3갈래 확산 관통 사격 + 각 적중 지점 광역 연쇄 포격(관통 12)',
          upgradeNote: '★ 각성: 3갈래 확산 관통 + 광역 연쇄 포격(12)!'
        })
      ])
    }),

    ranged_snipe: Object.freeze({
      id: 'ranged_snipe',
      archetype: 'RANGED',
      style: 'DUEL',
      styleLabel: '영웅전',
      name: '집중 저격',
      icon: '🎯',
      artAtlas: 'spritesheet_ext_clean',
      artFrame: 6,
      auraColor: 0x60a5fa,
      targetMode: 'DIRECTION_OR_TARGET',
      desc: '방어도를 꿰뚫고 동일 표적에 집중 중첩을 쌓아 저격하는 영웅전 빌드.',
      tiers: Object.freeze([
        Object.freeze({
          tier: 1, range: 3, cooldown: 2, armorPierceRatio: 0.4, focusStackBonus: 0, maxFocusStacks: 0, detonatePerStack: 0,
          monsterMult: 1.12, heroMult: 1.22, flatBonus: 5, armorRestore: 2,
          trigger: '능동 [F] · 단일 대상 저격', target: '사거리 3칸 단일 목표',
          desc: '3칸 내 목표에게 정밀 저격탄 발사 (공 112% +5 · 영웅 122% · 쿨 2턴)',
          upgradeNote: '집중 저격 해금 · 3칸 단일 저격'
        }),
        Object.freeze({
          tier: 2, range: 4, cooldown: 2, armorPierceRatio: 0.5, focusStackBonus: 0, maxFocusStacks: 0, detonatePerStack: 0,
          monsterMult: 1.22, heroMult: 1.32, flatBonus: 6, armorRestore: 2,
          trigger: '능동 [F] · 단일 대상 저격', target: '사거리 4칸 단일 목표',
          desc: '사거리 4칸 증가 및 집중 저격 피해 강화 (공 122% +6 · 영웅 132% · 쿨 2턴)',
          upgradeNote: '사거리 3→4칸 · 영웅 계수 122%→132%'
        }),
        Object.freeze({
          tier: 3, range: 5, cooldown: 2, armorPierceRatio: 0.75, focusStackBonus: 0, maxFocusStacks: 0, detonatePerStack: 0,
          monsterMult: 1.28, heroMult: 1.42, flatBonus: 7, armorRestore: 3, pinWeaken: 2,
          trigger: '능동 [F] · 장거리 방어 관통', target: '사거리 5칸 단일 목표(방어 75% 관통)',
          desc: '5칸 장거리 저격 · 방어도 75% 관통 + 1턴 적 공격력 -2 제압 (쿨 2턴)',
          upgradeNote: '5칸 사거리 · 방어도 75% 관통 · 적 제압!'
        }),
        Object.freeze({
          tier: 4, range: 5, cooldown: 2, armorPierceRatio: 0.85, focusStackBonus: 0.3, maxFocusStacks: 3, detonatePerStack: 0,
          monsterMult: 1.36, heroMult: 1.5, flatBonus: 8, armorRestore: 3, pinWeaken: 3,
          trigger: '능동 [F] · 동일 대상 집중 중첩', target: '사거리 5칸 (중첩당 +30% · 최대 3)',
          desc: '동일 대상 연속 명중 시 집중 중첩(+30%/스택, 최대 3중첩) + 방어 85% 관통 (쿨 2턴)',
          upgradeNote: '동일 대상 집중 중첩(+30%×3) 해금!'
        }),
        Object.freeze({
          tier: 5, range: 6, cooldown: 2, armorPierceRatio: 1.0, focusStackBonus: 0.35, maxFocusStacks: 3, detonatePerStack: 10,
          monsterMult: 1.46, heroMult: 1.66, flatBonus: 10, armorRestore: 4, pinWeaken: 3,
          trigger: '능동 [F] · 집중 폭발 초장거리 저격', target: '사거리 6칸 방어 100% 관통 + 중첩 폭발',
          desc: '★ 5단계 각성: 6칸 방어도 100% 관통 저격 + 누적 집중 중첩 폭발(중첩당 관통 +10 추가 피해)',
          upgradeNote: '★ 각성: 6칸 방어 완전 관통 + 집중 중첩 대폭발!'
        })
      ])
    }),

    // ---------------- 4.3 SURVIVAL (생존계 — 에너지 방출) ----------------
    survival_shockwave: Object.freeze({
      id: 'survival_shockwave',
      archetype: 'SURVIVAL',
      style: 'FARMING',
      styleLabel: '광역 파밍',
      name: '광역 충격파',
      icon: '🌊',
      artAtlas: 'spritesheet_ext_clean',
      artFrame: 5,
      auraColor: 0x34d399,
      targetMode: 'SELF_AOE',
      desc: '생존 에너지를 사방 충격파로 터뜨려 몰려드는 적을 일소하는 파밍 빌드.',
      tiers: Object.freeze([
        Object.freeze({
          tier: 1, radius: 1, cooldown: 2, energyCost: 40, energyGainMult: 1.0, baseDmg: 5, energyScale: 0.14, heroMult: 0.62, killEnergyRefund: 0, autoWaveAtFull: false,
          trigger: '능동 [F] · 즉시 광역 방출', target: '주변 1칸(3×3) 모든 적',
          desc: '축적 에너지 방출 → 주변 1칸 모든 적 충격파(관통 5 + 에너지 14% · 영웅 62% · 쿨 2턴)',
          upgradeNote: '광역 충격파 해금 · 3×3 에너지 방출'
        }),
        Object.freeze({
          tier: 2, radius: 1, cooldown: 2, energyCost: 40, energyGainMult: 1.25, baseDmg: 7, energyScale: 0.17, heroMult: 0.64, killEnergyRefund: 0, autoWaveAtFull: false,
          trigger: '능동 [F] · 에너지 효율 +25%', target: '주변 1칸(3×3) 모든 적',
          desc: '에너지 획득 효율 +25% · 충격파 위력 강화(관통 7 + 에너지 17% · 쿨 2턴)',
          upgradeNote: '에너지 수급 +25% · 충격파 계수 강화'
        }),
        Object.freeze({
          tier: 3, radius: 2, cooldown: 2, energyCost: 40, energyGainMult: 1.3, baseDmg: 8, energyScale: 0.19, heroMult: 0.66, killEnergyRefund: 0, autoWaveAtFull: false,
          trigger: '능동 [F] · 5×5 범위 확대', target: '주변 2칸(5×5) 모든 적 + 약화',
          desc: '충격파 반경 2칸(5×5) 확대 + 적 공격력 1턴 약화(-2) (관통 8 + 에너지 19%)',
          upgradeNote: '충격파 반경 1→2칸(5×5) 확대 + 적 약화!'
        }),
        Object.freeze({
          tier: 4, radius: 2, cooldown: 2, energyCost: 40, energyGainMult: 1.35, baseDmg: 9, energyScale: 0.21, heroMult: 0.68, killEnergyRefund: 15, autoWaveAtFull: false,
          trigger: '능동 [F] · 처치당 에너지 +15 반환', target: '주변 2칸(5×5) 모든 적',
          desc: '충격파로 적 처치 시 에너지 +15 반환(턴당 최대 45) + 피해 강화(관통 9 + 에너지 21%)',
          upgradeNote: '처치 시 에너지 반환(+15) 해금!'
        }),
        Object.freeze({
          tier: 5, radius: 3, cooldown: 2, energyCost: 45, energyGainMult: 1.45, baseDmg: 11, energyScale: 0.24, heroMult: 0.7, killEnergyRefund: 18, autoWaveAtFull: true,
          trigger: '능동 [F] + 에너지 100 자동 대파동', target: '주변 3칸(7×7) 대규모 충격파',
          desc: '★ 5단계 각성: 반경 3칸 대규모 2연속 충격파 + 에너지 100 충전 시 턴 종료 자동 대파동 발동',
          upgradeNote: '★ 각성: 반경 3칸 2연속 파동 + 100% 자동 방출!'
        })
      ])
    }),

    survival_counter: Object.freeze({
      id: 'survival_counter',
      archetype: 'SURVIVAL',
      style: 'DUEL',
      styleLabel: '영웅전',
      name: '응축 반격',
      icon: '🛡️',
      artAtlas: 'spritesheet_ext_clean',
      artFrame: 11,
      auraColor: 0x10b981,
      targetMode: 'SELF_OR_TARGET',
      desc: '받아낸 피해와 에너지를 한 점에 응축해 적 영웅에게 되돌려주는 반격 빌드.',
      tiers: Object.freeze([
        Object.freeze({
          tier: 1, range: 2, cooldown: 2, energyCost: 35, energyGainMult: 1.0, baseDmg: 7, energyScale: 0.24, heroMult: 1.12, attackerBonusMult: 1.0, takenDamageReturnRatio: 0, dumpAllEnergy: false,
          trigger: '능동 [F] · 단일 응축 방출', target: '사거리 2칸 단일 대상',
          desc: '축적 에너지를 1명에게 집중 방출 (관통 7 + 에너지 24% · 영웅 112% · 쿨 2턴)',
          upgradeNote: '응축 반격 해금 · 단일 에너지 폭발'
        }),
        Object.freeze({
          tier: 2, range: 2, cooldown: 2, energyCost: 35, energyGainMult: 1.3, baseDmg: 9, energyScale: 0.3, heroMult: 1.18, attackerBonusMult: 1.0, takenDamageReturnRatio: 0, dumpAllEnergy: false,
          trigger: '능동 [F] · 에너지 효율 +30%', target: '사거리 2칸 단일 대상',
          desc: '에너지 저장/획득 효율 +30% 및 응축 피해 대폭 강화 (관통 9 + 에너지 30%)',
          upgradeNote: '에너지 효율 +30% · 계수 24%→30%'
        }),
        Object.freeze({
          tier: 3, range: 3, cooldown: 2, energyCost: 35, energyGainMult: 1.35, baseDmg: 11, energyScale: 0.34, heroMult: 1.24, attackerBonusMult: 1.35, takenDamageReturnRatio: 0, dumpAllEnergy: false,
          trigger: '능동 [F] · 최근 공격자 1.35배 반격', target: '사거리 3칸 (공격한 적 강화 반격)',
          desc: '사거리 3칸 · 자신을 공격한 적에게 1.35배 강화 반격 + 방어도 +3 회복 (쿨 2턴)',
          upgradeNote: '3칸 사거리 · 공격자 1.35배 강화 반격 + 방어 회복!'
        }),
        Object.freeze({
          tier: 4, range: 3, cooldown: 2, energyCost: 40, energyGainMult: 1.45, baseDmg: 13, energyScale: 0.38, heroMult: 1.3, attackerBonusMult: 1.4, takenDamageReturnRatio: 0.7, dumpAllEnergy: false,
          trigger: '능동 [F] · 받은 피해 70% 반사 추가', target: '사거리 3칸 단일 대상',
          desc: '직전 턴 받은 피해의 70%(최대 +18)를 반격 피해에 가산 + 관통 (쿨 2턴)',
          upgradeNote: '받은 피해 70% 반격 위력 가산 해금!'
        }),
        Object.freeze({
          tier: 5, range: 3, cooldown: 2, energyCost: 0, energyGainMult: 1.6, baseDmg: 16, energyScale: 0.48, heroMult: 1.42, attackerBonusMult: 1.45, takenDamageReturnRatio: 0.85, dumpAllEnergy: true,
          trigger: '능동 [F] · 에너지 전량 응축 폭발', target: '사거리 3칸 단일 대형 폭발 + 보호막',
          desc: '★ 5단계 각성: 축적 에너지 전량 방출 대형 단일 관통 폭발 + 방어도 풀충전 & 보호막 충전',
          upgradeNote: '★ 각성: 에너지 전량 단일 대폭발 + 보호막 충전!'
        })
      ])
    }),

    // ---------------- 4.4 TRACK (추적계 — 표식 부여) ----------------
    track_chain: Object.freeze({
      id: 'track_chain',
      archetype: 'TRACK',
      style: 'FARMING',
      styleLabel: '광역 파밍',
      name: '표식 연쇄',
      icon: '🔮',
      artAtlas: 'spritesheet_ext_clean',
      artFrame: 14,
      auraColor: 0xc084fc,
      targetMode: 'RANGED_ENEMY',
      desc: '다수에게 표식을 심고 처치 폭발로 전장을 연쇄 초토화하는 파밍 빌드.',
      tiers: Object.freeze([
        Object.freeze({
          tier: 1, range: 3, cooldown: 2, multiTargets: 1, markDuration: 4, castDmg: 4, markBonusDmg: 3, heroMult: 0.74, explodeRadius: 0, explodeDmg: 0, spreadOnExplode: false, chainExplode: false,
          trigger: '능동 [F] · 표식 새김', target: '사거리 3칸 적 1명',
          desc: '3칸 내 적에게 표식(4턴 · 즉시 4) 부여 · 표식 대상 공격 시 추가 피해 +3 (쿨 2턴)',
          upgradeNote: '표식 연쇄 해금 · 3칸 표식 부여'
        }),
        Object.freeze({
          tier: 2, range: 4, cooldown: 2, multiTargets: 1, markDuration: 4, castDmg: 5, markBonusDmg: 4, heroMult: 0.76, explodeRadius: 0, explodeDmg: 0, spreadOnExplode: false, chainExplode: false,
          trigger: '능동 [F] · 위치 투시 + 추가 피해', target: '사거리 4칸 적 1명 (안개 투시)',
          desc: '사거리 4칸 · 표식 대상 위치 영구 투시 및 추가 피해 +4 강화 (즉시 5 · 쿨 2턴)',
          upgradeNote: '4칸 사거리 · 표식 위치 추적 + 추가 피해 +4'
        }),
        Object.freeze({
          tier: 3, range: 4, cooldown: 2, multiTargets: 3, markDuration: 4, castDmg: 6, markBonusDmg: 5, heroMult: 0.78, explodeRadius: 0, explodeDmg: 0, spreadOnExplode: false, chainExplode: false,
          trigger: '능동 [F] · 최대 3명 동시 표식', target: '지정 대상 + 주변 최대 3명',
          desc: '지정 대상과 인근 적 최대 3명에게 동시 표식 부여 (각 즉시 6 · 추가 피해 +5)',
          upgradeNote: '최대 3명 동시 표식 부여 해금!'
        }),
        Object.freeze({
          tier: 4, range: 5, cooldown: 2, multiTargets: 3, markDuration: 5, castDmg: 7, markBonusDmg: 6, heroMult: 0.8, explodeRadius: 2, explodeDmg: 9, spreadOnExplode: true, chainExplode: false,
          trigger: '능동 [F] + 처치 시 폭발·전이', target: '표식 처치 시 반경 2칸 폭발(9)',
          desc: '표식 대상 처치 시 폭발(반경 2칸 관통 9) 및 주변 적에게 표식 자동 전이 (쿨 2턴)',
          upgradeNote: '표식 처치 폭발(9) & 주변 전이 해금!'
        }),
        Object.freeze({
          tier: 5, range: 5, cooldown: 2, multiTargets: 3, markDuration: 5, castDmg: 8, markBonusDmg: 8, heroMult: 0.82, explodeRadius: 2, explodeDmg: 12, spreadOnExplode: true, chainExplode: true,
          trigger: '능동 [F] + 연쇄 폭발 전파', target: '폭발 처치 시 연쇄 폭발(최대 6연쇄)',
          desc: '★ 5단계 각성: 폭발로 처치된 적도 연쇄 폭발(관통 12) 및 표식 연쇄 전파(최대 6회 · 쿨 2턴)',
          upgradeNote: '★ 각성: 처치 연쇄 대폭발(12) 전파!'
        })
      ])
    }),

    track_hunt: Object.freeze({
      id: 'track_hunt',
      archetype: 'TRACK',
      style: 'DUEL',
      styleLabel: '영웅전',
      name: '집요한 추적',
      icon: '👁️',
      artAtlas: 'spritesheet_ext_clean',
      artFrame: 15,
      auraColor: 0xa855f7,
      targetMode: 'RANGED_ENEMY',
      desc: '단일 사냥감에 표식을 중첩해 약화시키고 극폭발로 마무리하는 영웅전 빌드.',
      tiers: Object.freeze([
        Object.freeze({
          tier: 1, range: 3, cooldown: 2, maxStacks: 1, markDuration: 4, castDmg: 4, markBonusPerStack: 4, heroMult: 1.0, armorShredPerStack: 0, atkWeakenPerStack: 0, maxStackDetonateDmg: 0,
          trigger: '능동 [F] · 단일 추적 표식', target: '사거리 3칸 적 1명',
          desc: '3칸 내 표적에게 추적 표식(4턴 · 즉시 4) · 표식 추가 피해 +4 (쿨 2턴)',
          upgradeNote: '집요한 추적 해금 · 단일 표식 집중'
        }),
        Object.freeze({
          tier: 2, range: 4, cooldown: 2, maxStacks: 1, markDuration: 5, castDmg: 6, markBonusPerStack: 5, heroMult: 1.08, armorShredPerStack: 0, atkWeakenPerStack: 0, maxStackDetonateDmg: 0,
          trigger: '능동 [F] · 위치 추적 + 집중 피해', target: '사거리 4칸 (안개 투시)',
          desc: '4칸 표식 · 대상 위치 영구 추적 및 표식 추가 피해 +5 (즉시 6 · 쿨 2턴)',
          upgradeNote: '4칸 사거리 · 안개 추적 + 추가 피해 +5'
        }),
        Object.freeze({
          tier: 3, range: 4, cooldown: 2, maxStacks: 3, markDuration: 5, castDmg: 7, markBonusPerStack: 4, heroMult: 1.12, armorShredPerStack: 0, atkWeakenPerStack: 0, maxStackDetonateDmg: 0,
          trigger: '능동 [F] · 동일 대상 3중첩', target: '단일 표적 (최대 3중첩 · 중첩당 +4)',
          desc: '동일 대상에게 표식 최대 3중첩 가능(공격 시 중첩당 +4 추가 피해 · 쿨 2턴)',
          upgradeNote: '표식 최대 3중첩 해금!'
        }),
        Object.freeze({
          tier: 4, range: 5, cooldown: 2, maxStacks: 3, markDuration: 5, castDmg: 8, markBonusPerStack: 5, heroMult: 1.18, armorShredPerStack: 2, atkWeakenPerStack: 1, maxStackDetonateDmg: 0,
          trigger: '능동 [F] · 중첩 방어·공격 약화', target: '5칸 단일 표적 (중첩당 방-2 · 공-1)',
          desc: '5칸 추적 · 표식 중첩당 대상 방어도 -2 & 공격력 -1 약화 (쿨 2턴)',
          upgradeNote: '5칸 추적 · 중첩당 방어 -2 · 공격 -1 약화!'
        }),
        Object.freeze({
          tier: 5, range: 5, cooldown: 2, maxStacks: 3, markDuration: 6, castDmg: 9, markBonusPerStack: 6, heroMult: 1.26, armorShredPerStack: 2, atkWeakenPerStack: 2, maxStackDetonateDmg: 17,
          trigger: '능동 [F] + 3중첩 대폭발', target: '3중첩 도달 시 집중 관통 대폭발(17)',
          desc: '★ 5단계 각성: 표식 3중첩 도달 시 즉시 집중 관통 대폭발(관통 17 + 방어 파쇄 · 쿨 2턴)',
          upgradeNote: '★ 각성: 3중첩 집중 관통 대폭발(17)!'
        })
      ])
    })
  });

  // ============================================================================
  // 2. 6-PHASE POISON CLOUD, BLOOD MOON & NOSFERATU BOSS
  // ============================================================================

  var BLOOD_MIST_PHASES = Object.freeze([
    Object.freeze({ phase: 0, startTurn: 1,   warnTurn: 1,   safeRadius: 32, damagePerTurn: 0,  label: '성채 외곽' }),
    Object.freeze({ phase: 1, startTurn: 60,  warnTurn: 55,  safeRadius: 25, damagePerTurn: 2,  label: '외곽 정원' }),
    Object.freeze({ phase: 2, startTurn: 95,  warnTurn: 90,  safeRadius: 19, damagePerTurn: 3,  label: '외성벽' }),
    Object.freeze({ phase: 3, startTurn: 130, warnTurn: 125, safeRadius: 14, damagePerTurn: 5,  label: '내성 회랑' }),
    Object.freeze({ phase: 4, startTurn: 165, warnTurn: 160, safeRadius: 9,  damagePerTurn: 7,  label: '대성당' }),
    Object.freeze({ phase: 5, startTurn: 200, warnTurn: 195, safeRadius: 4,  damagePerTurn: 10, label: '알현실' })
  ]);

  var BLOOD_MOON_CONFIG = Object.freeze({
    intervalTurns: 25,
    durationTurns: 6,
    warnBeforeTurns: 2,
    heroAtkBonus: 2,
    lifestealBonus: 3,
    monsterAtkBonus: 2,
    killXpBonus: 18,
    normalThrallChance: 0.55,
    bloodMoonThrallChance: 0.85
  });

  var NOSFERATU_BOSS_CONFIG = Object.freeze({
    warnTurn: 55,
    spawnTurn: 60,
    id: 'castle_boss_nosferatu',
    name: '진조 흡혈마제 노스페라투',
    atk: 19,
    maxHp: 145,
    maxArmor: 8,
    xpReward: 130,
    extFrame: 1,
    keywords: Object.freeze(['LIFESTEAL', 'PIERCE']),
    supremeBuff: Object.freeze({
      id: 'SOVEREIGN_OF_BLOOD',
      name: '진조의 혈관',
      atkBonus: 6,
      maxHpBonus: 20,
      maxArmorBonus: 4,
      gimmickDamageMult: 1.35,
      keywords: Object.freeze(['LIFESTEAL', 'PIERCE'])
    })
  });

  // ============================================================================
  // 3. 12 PLAYABLE & AI RIVAL HEROES (4 ARCHETYPES, ZERO GOLD DEPENDENCY)
  // ============================================================================

  var CASTLE_HEROES = Object.freeze([
    // --- STRIKE (타격계: 카르간, 닉스) ---
    Object.freeze({
      id: 'berserker', name: '카르간', title: '광전사', fullName: '광전사 카르간',
      archetype: 'STRIKE', archetypeLabel: '타격', roleLabel: '무투', combatRole: 'MARTIAL', aiPersonality: 'RAIDER',
      preferredBuild: 'strike_cleave',
      icon: '🪓', spriteFrame: 1,
      atk: 13, maxHp: 40, maxArmor: 4, keywords: Object.freeze(['PIERCE']),
      power: Object.freeze({
        id: 'BLOOD_FURY', name: '피의 격노', cooldown: 2, targetType: 'SELF',
        desc: 'HP 2 소모 → 방어 +3 · 다음 교전/질주 선제·공+5·관통, 처치 시 HP +8 회복'
      })
    }),
    Object.freeze({
      id: 'rogue', name: '닉스', title: '그림자 도적', fullName: '그림자 도적 닉스',
      archetype: 'STRIKE', archetypeLabel: '타격', roleLabel: '기교', combatRole: 'AGILE', aiPersonality: 'OPPORTUNIST',
      preferredBuild: 'strike_pursuit',
      icon: '🗡️', spriteFrame: 2,
      atk: 13, maxHp: 38, maxArmor: 5, keywords: Object.freeze(['FIRST_STRIKE']),
      power: Object.freeze({
        id: 'SHADOW_AMBUSH', name: '기습 일격', cooldown: 2, targetType: 'SELF',
        desc: '다음 교전/질주 선제·공+5·관통, 영능 처치 시 추가 경험치 +28 & HP +5'
      })
    }),

    // --- RANGED (사격계: 반 헬싱, 이졸데) ---
    Object.freeze({
      id: 'vampire_hunter', name: '반 헬싱', title: '뱀파이어 헌터', fullName: '뱀파이어 헌터 반 헬싱',
      archetype: 'RANGED', archetypeLabel: '사격', roleLabel: '기교', combatRole: 'AGILE', aiPersonality: 'SLAYER',
      preferredBuild: 'ranged_snipe',
      icon: '🦇', spriteFrame: 4, castleFrame: 0, isNewCastleHero: true,
      atk: 13, maxHp: 40, maxArmor: 6, keywords: Object.freeze(['FIRST_STRIKE']),
      passive: Object.freeze({ kind: 'VAMPIRE_SLAYER', bonusRatio: 0.25, desc: '패시브: 투사체가 뱀파이어·권속·보스에게 +25% 추가 피해' }),
      power: Object.freeze({
        id: 'SILVER_BOLT', name: '은탄 사냥', cooldown: 2, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 은탄 사격(ATK+2, 뱀파이어·권속·보스 +6 추가) + 다음 교전 관통'
      })
    }),
    Object.freeze({
      id: 'archmage', name: '이졸데', title: '대마도사', fullName: '대마도사 이졸데',
      archetype: 'RANGED', archetypeLabel: '사격', roleLabel: '비전', combatRole: 'MYSTIC', aiPersonality: 'EXPLORER',
      preferredBuild: 'ranged_spread',
      icon: '🔮', spriteFrame: 3,
      atk: 13, maxHp: 38, maxArmor: 5, keywords: Object.freeze(['PIERCE']),
      passive: Object.freeze({ kind: 'ARCANE_PIERCE', armorIgnoreRatio: 0.5, desc: '패시브: 투사체가 대상 방어도의 50%를 추가 관통' }),
      power: Object.freeze({
        id: 'ARCANE_BOLT', name: '비전 화살', cooldown: 2, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 방어도 완전 무시 관통 마법 피해 (ATK+3)'
      })
    }),

    // --- SURVIVAL (생존계: 레온하르트, 벨리온, 세라피나, 오르비스) ---
    Object.freeze({
      id: 'paladin', name: '레온하르트', title: '성기사', fullName: '성기사 레온하르트',
      archetype: 'SURVIVAL', archetypeLabel: '생존', roleLabel: '수호', combatRole: 'GUARDIAN', aiPersonality: 'DIPLOMAT',
      preferredBuild: 'survival_counter',
      icon: '🛡️', spriteFrame: 0,
      atk: 10, maxHp: 38, maxArmor: 6, keywords: Object.freeze(['DIVINE_SHIELD']),
      passive: Object.freeze({ kind: 'AEGIS_CHARGE', shieldEnergyBonus: 14, desc: '패시브: 보호막으로 피해 차단 시 생존 에너지 대폭 충전' }),
      power: Object.freeze({
        id: 'DIVINE_AEGIS', name: '신성한 방패', cooldown: 3, targetType: 'SELF',
        desc: '보호막 충전 + 방어 풀회복 + HP +5 회복(에너지 축적) + 다음 교전 공+3·관통'
      })
    }),
    Object.freeze({
      id: 'darkknight', name: '벨리온', title: '암흑기사', fullName: '암흑기사 벨리온',
      archetype: 'SURVIVAL', archetypeLabel: '생존', roleLabel: '무투', combatRole: 'MARTIAL', aiPersonality: 'SLAYER',
      preferredBuild: 'survival_shockwave',
      icon: '💀', spriteFrame: 6,
      atk: 11, maxHp: 37, maxArmor: 5, keywords: Object.freeze(['LIFESTEAL']),
      passive: Object.freeze({ kind: 'BLOOD_BATTERY', lifestealEnergyMult: 1.4, desc: '패시브: 흡혈 회복이 생존 에너지로 빠르게 전환' }),
      power: Object.freeze({
        id: 'SOUL_SIPHON', name: '영혼 착취', cooldown: 3, targetType: 'SELF',
        desc: '다음 교전 흡혈 강화·공+4, 처치 시 영구 최대 HP +3 & 에너지 +18'
      })
    }),
    Object.freeze({
      id: 'healer', name: '세라피나', title: '성녀', fullName: '성녀 세라피나',
      archetype: 'SURVIVAL', archetypeLabel: '생존', roleLabel: '비전', combatRole: 'MYSTIC', aiPersonality: 'DIPLOMAT',
      preferredBuild: 'survival_shockwave',
      icon: '✨', spriteFrame: 5, abyssFrame: 0,
      atk: 10, maxHp: 36, maxArmor: 5, keywords: Object.freeze(['DIVINE_SHIELD']),
      passive: Object.freeze({ kind: 'RADIANT_MEND', healEnergyMult: 1.35, desc: '패시브: 실제 HP 회복 시 생존 에너지 전환 효율 +35%' }),
      power: Object.freeze({
        id: 'HOLY_BLESSING', name: '성광의 축복', cooldown: 3, targetType: 'SELF',
        desc: 'HP +9 회복(에너지 대량 전환) + 보호막 충전 + 다음 교전 공+3·관통'
      })
    }),
    Object.freeze({
      id: 'alchemist', name: '오르비스', title: '연금술사', fullName: '연금술사 오르비스',
      archetype: 'SURVIVAL', archetypeLabel: '생존', roleLabel: '비전', combatRole: 'MYSTIC', aiPersonality: 'OPPORTUNIST',
      preferredBuild: 'survival_counter',
      icon: '⚗️', spriteFrame: 7,
      atk: 10, maxHp: 35, maxArmor: 5, keywords: Object.freeze(['LIFESTEAL']),
      passive: Object.freeze({ kind: 'ELIXIR_MASTERY', stacksPerGrowth: 2, desc: '패시브: 황금 비약 2회 누적 시 영구 공+1·최대HP+4·에너지 효율+15%' }),
      power: Object.freeze({
        id: 'GOLDEN_ELIXIR', name: '황금 비약', cooldown: 3, targetType: 'SELF',
        desc: 'HP +8 & 방어 +4 회복(에너지 전환) · 2회 누적마다 영구 공+1·최대HP+4·에너지 효율+15%'
      })
    }),

    // --- TRACK (추적계: 실반, 유령기사, 심연의 마녀, 발렌틴 경) ---
    Object.freeze({
      id: 'ranger', name: '실반', title: '정찰가', fullName: '정찰가 실반',
      archetype: 'TRACK', archetypeLabel: '추적', roleLabel: '기교', combatRole: 'AGILE', aiPersonality: 'EXPLORER',
      preferredBuild: 'track_hunt',
      icon: '🏹', spriteFrame: 4,
      atk: 11, maxHp: 34, maxArmor: 4, keywords: Object.freeze(['FIRST_STRIKE']),
      passive: Object.freeze({ kind: 'SCOUT_MARK', visionBonus: 1, desc: '패시브: 기본 시야 +1 · 발견한 표적에게 표식 피해 +2' }),
      power: Object.freeze({
        id: 'HAWKEYE_SHOT', name: '매의 추적', cooldown: 3, targetType: 'SELF_OR_RANGED', range: 4,
        desc: '반경 8칸 안개 영구 제거 + 사거리 4칸 적에게 추적 표식 & 선제 화살(ATK+1)'
      })
    }),
    Object.freeze({
      id: 'phantom_knight', name: '유령기사', title: '망령 기사', fullName: '망령 기사 유령기사',
      archetype: 'TRACK', archetypeLabel: '추적', roleLabel: '수호', combatRole: 'GUARDIAN', aiPersonality: 'SLAYER',
      preferredBuild: 'track_hunt',
      icon: '👻', spriteFrame: 6, abyssFrame: 1,
      atk: 12, maxHp: 37, maxArmor: 6, keywords: Object.freeze(['PIERCE']),
      passive: Object.freeze({ kind: 'DREAD_MARK', extraWeaken: 2, desc: '패시브: 표식을 새긴 적의 공격력을 추가로 -2 약화' }),
      power: Object.freeze({
        id: 'DREAD_CHARGE', name: '공포의 낙인', cooldown: 3, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 관통 원혼 일격(ATK+2) + 공포 표식 부여(2턴간 적 공격력 -4 약화)'
      })
    }),
    Object.freeze({
      id: 'abyss_witch', name: '심연의 마녀', title: '심연 마녀', fullName: '심연 마녀',
      archetype: 'TRACK', archetypeLabel: '추적', roleLabel: '비전', combatRole: 'MYSTIC', aiPersonality: 'RAIDER',
      preferredBuild: 'track_chain',
      icon: '🧙‍♀️', spriteFrame: 3, abyssFrame: 2,
      atk: 12, maxHp: 33, maxArmor: 4, keywords: Object.freeze(['PIERCE']),
      passive: Object.freeze({ kind: 'CURSE_MARK', dotDamage: 3, desc: '패시브: 표식을 새긴 적에게 매 턴 저주 지속 피해(관통 3)' }),
      power: Object.freeze({
        id: 'DARK_SURGE', name: '심연의 저주', cooldown: 3, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 암흑 피해(ATK+2) + 저주 표식 부여(3턴간 매 턴 관통 4 지속 피해)'
      })
    }),
    Object.freeze({
      id: 'diplomat', name: '발렌틴 경', title: '외교관', fullName: '외교관 발렌틴 경',
      archetype: 'TRACK', archetypeLabel: '추적', roleLabel: '수호', combatRole: 'GUARDIAN', aiPersonality: 'DIPLOMAT',
      preferredBuild: 'track_chain',
      icon: '📜', spriteFrame: 5,
      atk: 10, maxHp: 36, maxArmor: 5, keywords: Object.freeze(['DIVINE_SHIELD']),
      passive: Object.freeze({ kind: 'ROYAL_BOUNTY', desc: '패시브: 현상수배 표적 처치 시 3지선다 리롤 토큰 +1 & 경험치 +25' }),
      power: Object.freeze({
        id: 'ROYAL_DECREE', name: '왕실 현상수배', cooldown: 3, targetType: 'SELF_OR_RANGED', range: 4,
        desc: '사거리 4칸 적에게 현상수배 표식 부여 + 방어 풀회복·HP +4 (표적 처치 시 리롤 +1 & XP +25)'
      })
    })
  ]);

  // ============================================================================
  // 4. 5 VAMPIRE NOBLE HOUSES (COMBAT-DRIVEN, ZERO GOLD)
  // ============================================================================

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
      questTitle: '적대 권속 또는 야수 2체 토벌',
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
      id: 'house_dracul', name: '드라쿨 혈월 납골당', shortName: '드라쿨',
      tileId: TILE_TYPES.HOUSE_DRACUL, theme: 'GOLD',
      suzerainSummary: '경험치 +20% · 공격력 +1 · 최대 방어 +2',
      suzerainBonus: Object.freeze({ atk: 1, maxArmor: 2, xpBonusRatio: 0.2 }),
      questTitle: '적대 권속 또는 야수 2체 토벌',
      guardName: '드라쿨 황금 수호장', guardAtk: 11, guardHp: 33, guardArmor: 5
    })
  ]);

  // ============================================================================
  // 5. 11 STAGE 2 COMMON RELICS PORTED FOR STAGE 3 (3 SLOTS, Lv.1..3)
  // ============================================================================

  var OVERFLOW_BLESSING = Object.freeze({
    id: 'crel_overflow_ascension',
    kind: 'OVERFLOW',
    icon: '🌟',
    name: '혈월 초월 각성',
    tier: 'legendary',
    badge: '★ 초월',
    artAtlas: 'spritesheet_ext_clean',
    artFrame: 15,
    gimmick: null,
    auraColor: 0xfde047,
    maxLevel: 1,
    isOverflowFallback: true,
    atk: 3,
    maxHp: 10,
    desc: '빌드 5단계 및 유물 3슬롯이 모두 극에 달했습니다. 영구 공격력 +3 · 최대 HP +10 · HP/방어 풀회복.',
    upgradeNote: '영구 공+3 · 최대HP+10 · 완전 회복'
  });

  var CURSED_RELICS = Object.freeze([
    // --- 전설 3종 ---
    Object.freeze({
      id: 'crel_lightning', name: '천둥군주의 왕관', icon: '⚡', tier: 'legendary', gimmick: 'LIGHTNING',
      artAtlas: 'spritesheet_ext_clean', artFrame: 15, auraColor: 0xfacc15,
      heroDamageScale: 0.72, bossDamageScale: 0.85,
      maxLevel: 3, atk: 2, maxHp: 4,
      levels: Object.freeze([
        Object.freeze({ level: 1, interval: 2, range: 4, damage: 6, targets: 1, atk: 2, maxHp: 4, trigger: '매 2턴 종료', target: '4칸 내 적 1체', desc: '매 2턴 종료 시 4칸 내 적 1체에게 하늘 낙뢰(관통 6) 강타', upgradeNote: '매 2턴 · 4칸 1체 · 관통 6' }),
        Object.freeze({ level: 2, interval: 2, range: 4, damage: 9, targets: 2, atk: 1, maxHp: 4, trigger: '매 2턴 종료', target: '4칸 내 적 2체', desc: '매 2턴 종료 시 4칸 내 적 2체에게 하늘 낙뢰(관통 9) 강타', upgradeNote: '1체→2체 · 피해 6→9' }),
        Object.freeze({ level: 3, interval: 1, range: 5, damage: 11, targets: 2, atk: 2, maxHp: 5, trigger: '매 턴 종료', target: '5칸 내 적 2체', desc: '매 턴 종료 시 5칸 내 적 2체에게 천둥 낙뢰(관통 11) 자동 강타', upgradeNote: '매 2턴→매 턴 · 5칸 · 피해 9→11' })
      ]),
      desc: '턴 종료마다 주변 적에게 하늘 낙뢰(관통) 자동 강타'
    }),
    Object.freeze({
      id: 'crel_inferno', name: '용염의 심장', icon: '🔥', tier: 'legendary', gimmick: 'INFERNO',
      artAtlas: 'spritesheet_ext_clean', artFrame: 13, auraColor: 0xf97316,
      heroDamageScale: 0.7, bossDamageScale: 0.85,
      maxLevel: 3, atk: 2, maxHp: 4,
      levels: Object.freeze([
        Object.freeze({ level: 1, radius: 1, damage: 5, atk: 2, maxHp: 4, trigger: '공격·계열 타격 시', target: '대상 중심 3×3', desc: '공격 시 대상 주변 3×3 모든 적에게 용염 폭발(관통 5)', upgradeNote: '3×3 폭발 · 관통 5' }),
        Object.freeze({ level: 2, radius: 1, damage: 8, atk: 2, maxHp: 4, trigger: '공격·계열 타격 시', target: '대상 중심 3×3', desc: '공격 시 대상 주변 3×3 모든 적에게 용염 폭발(관통 8)', upgradeNote: '폭발 피해 5→8' }),
        Object.freeze({ level: 3, radius: 2, damage: 11, atk: 2, maxHp: 6, trigger: '공격·계열 타격 시', target: '대상 중심 5×5', desc: '공격 시 대상 주변 5×5 광역 용염 대폭발(관통 11)', upgradeNote: '3×3→5×5 · 피해 8→11' })
      ]),
      desc: '공격 시 대상 중심 광역 화염 폭발'
    }),
    Object.freeze({
      id: 'crel_orbit_blades', name: '궤도 성검진', icon: '⚔️', tier: 'legendary', gimmick: 'ORBIT_BLADES',
      artAtlas: 'spritesheet_ext_clean', artFrame: 12, auraColor: 0xfde047,
      heroDamageScale: 0.72, bossDamageScale: 0.85,
      maxLevel: 3, atk: 1, maxArmor: 2,
      levels: Object.freeze([
        Object.freeze({ level: 1, radius: 1, damage: 5, atk: 1, maxArmor: 2, trigger: '매 턴 종료', target: '주변 1칸(3×3) 모든 적', desc: '매 턴 종료 시 주변 1칸 모든 적을 회전 성검으로 참격(관통 5)', upgradeNote: '1칸(3×3) · 관통 5' }),
        Object.freeze({ level: 2, radius: 2, damage: 7, atk: 1, maxArmor: 1, trigger: '매 턴 종료', target: '주변 2칸(5×5) 모든 적', desc: '매 턴 종료 시 주변 2칸 모든 적을 회전 성검으로 참격(관통 7)', upgradeNote: '1칸→2칸(5×5) · 피해 5→7' }),
        Object.freeze({ level: 3, radius: 2, damage: 10, atk: 2, maxArmor: 2, trigger: '매 턴 종료', target: '주변 2칸(5×5) 모든 적', desc: '매 턴 종료 시 주변 2칸 황금 성검진 대참격(관통 10)', upgradeNote: '피해 7→10 · 공+2 · 방+2' })
      ]),
      desc: '턴 종료마다 주변 적에게 자동 회전 참격'
    }),

    // --- 영웅 4종 ---
    Object.freeze({
      id: 'crel_vamp_bats', name: '진홍 박쥐 군주', icon: '🩸', tier: 'epic', gimmick: 'VAMP_BATS',
      artAtlas: 'spritesheet_ext_clean', artFrame: 14, auraColor: 0xe11d48,
      heroDamageScale: 0.75, bossDamageScale: 0.85,
      maxLevel: 3, maxHp: 5, keyword: 'LIFESTEAL',
      levels: Object.freeze([
        Object.freeze({ level: 1, range: 2, targets: 1, damage: 4, heal: 3, maxHp: 5, keyword: 'LIFESTEAL', trigger: '공격·계열 타격 시', target: '2칸 내 1체', desc: '영구 『흡혈』 · 공격 시 2칸 내 적 1체에게 박쥐 타격(관통 4 · HP +3)', upgradeNote: '1체 · 관통 4 · 흡혈 +3' }),
        Object.freeze({ level: 2, range: 2, targets: 2, damage: 7, heal: 5, maxHp: 5, trigger: '공격·계열 타격 시', target: '2칸 내 2체', desc: '공격 시 2칸 내 적 2체에게 박쥐 습격(관통 7 · HP +5)', upgradeNote: '1체→2체 · 피해 4→7 · 흡혈 +5' }),
        Object.freeze({ level: 3, range: 3, targets: 3, damage: 10, heal: 7, maxHp: 6, atk: 2, trigger: '공격·계열 타격 시', target: '3칸 내 3체', desc: '공격 시 3칸 내 적 3체에게 진홍 박쥐 폭풍(관통 10 · HP +7)', upgradeNote: '3칸 3체 · 피해 7→10 · 흡혈 +7' })
      ]),
      desc: '공격 시 진홍 박쥐 떼가 추가 타격 및 체력 흡수'
    }),
    Object.freeze({
      id: 'crel_void_chain', name: '공허 연쇄 창', icon: '🔱', tier: 'epic', gimmick: 'VOID_CHAIN',
      artAtlas: 'spritesheet_ext_clean', artFrame: 6, auraColor: 0xc084fc,
      heroDamageScale: 0.75, bossDamageScale: 0.85,
      maxLevel: 3, atk: 2, keyword: 'PIERCE',
      levels: Object.freeze([
        Object.freeze({ level: 1, range: 2, targets: 2, damage: 5, soloBonus: 0, atk: 2, keyword: 'PIERCE', trigger: '공격·계열 타격 시', target: '2칸 내 최대 2체 연쇄', desc: '영구 『관통』 · 공격 시 2칸 내 적 2체에게 공허 번개(관통 5) 연쇄', upgradeNote: '2칸 2체 · 관통 5' }),
        Object.freeze({ level: 2, range: 3, targets: 3, damage: 8, soloBonus: 3, atk: 1, trigger: '공격·계열 타격 시', target: '3칸 내 최대 3체 연쇄', desc: '공격 시 3칸 내 적 3체에게 공허 번개(관통 8 · 단일 +3) 연쇄', upgradeNote: '3칸 3체 · 피해 5→8 · 단일 +3' }),
        Object.freeze({ level: 3, range: 4, targets: 4, damage: 11, soloBonus: 5, atk: 2, trigger: '공격·계열 타격 시', target: '4칸 내 최대 4체 연쇄', desc: '공격 시 4칸 내 적 4체에게 공허 뇌창 대연쇄(관통 11 · 단일 +5)', upgradeNote: '4칸 4체 · 피해 8→11 · 단일 +5' })
      ]),
      desc: '공격 시 주변 적에게 공허 번개 연쇄 폭발'
    }),
    Object.freeze({
      id: 'crel_frost_nova', name: '서리 수호 결계', icon: '❄️', tier: 'epic', gimmick: 'FROST_NOVA',
      artAtlas: 'spritesheet_ext_clean', artFrame: 11, auraColor: 0x38bdf8,
      heroDamageScale: 0.72, bossDamageScale: 0.85,
      maxLevel: 3, maxArmor: 2, keyword: 'DIVINE_SHIELD',
      levels: Object.freeze([
        Object.freeze({ level: 1, interval: 2, radius: 2, damage: 5, weaken: 2, armorGain: 1, maxArmor: 2, keyword: 'DIVINE_SHIELD', trigger: '매 2턴 종료', target: '주변 2칸 모든 적', desc: '영구 『보호막』 · 매 2턴 2칸 서리 파동(관통 5 · 공-2 약화 · 방어 +1)', upgradeNote: '매 2턴 · 2칸 · 관통 5 · 공-2' }),
        Object.freeze({ level: 2, interval: 2, radius: 2, damage: 8, weaken: 3, armorGain: 2, maxArmor: 1, trigger: '매 2턴 종료', target: '주변 2칸 모든 적', desc: '매 2턴 2칸 서리 파동(관통 8 · 공-3 약화 · 방어 +2)', upgradeNote: '피해 5→8 · 약화 -3 · 방어 +2' }),
        Object.freeze({ level: 3, interval: 1, radius: 3, damage: 10, weaken: 4, armorGain: 2, maxArmor: 2, trigger: '매 턴 종료', target: '주변 3칸 모든 적', desc: '매 턴 3칸 절대영도 폭발(관통 10 · 공-4 약화 · 방어 +2)', upgradeNote: '매 턴 · 3칸 · 피해 8→10 · 공-4' })
      ]),
      desc: '주기적 서리 파동으로 적 약화 및 방어도 회복'
    }),
    Object.freeze({
      id: 'crel_shadow_blades', name: '그림자 분신 검무', icon: '💨', tier: 'epic', gimmick: 'SHADOW_BLADES',
      artAtlas: 'spritesheet_ext_clean', artFrame: 8, auraColor: 0xa855f7,
      heroDamageScale: 0.72, bossDamageScale: 0.85,
      maxLevel: 3, atk: 1, keyword: 'FIRST_STRIKE',
      levels: Object.freeze([
        Object.freeze({ level: 1, radius: 1, damage: 4, atk: 1, keyword: 'FIRST_STRIKE', trigger: '매 턴 행동 시', target: '주변 1칸 모든 적', desc: '영구 『선제타격』 · 이동·공격 시 1칸 내 적에게 분신 참격(관통 4)', upgradeNote: '1칸 · 관통 4' }),
        Object.freeze({ level: 2, radius: 2, damage: 7, atk: 2, trigger: '매 턴 행동 시', target: '주변 2칸 모든 적', desc: '매 턴 행동 시 2칸 내 적에게 분신 쌍검 난무(관통 7)', upgradeNote: '1칸→2칸 · 피해 4→7' }),
        Object.freeze({ level: 3, radius: 2, damage: 10, atk: 2, trigger: '매 턴 행동 시', target: '주변 2칸 모든 적', desc: '매 턴 행동 시 2칸 내 적에게 그림자 폭풍 연참(관통 10)', upgradeNote: '피해 7→10 · 공+2' })
      ]),
      desc: '매 턴 행동 시 주변 적에게 그림자 분신 참격'
    }),

    // --- 희귀 4종 (Stage 2 4종 전면 이식: 성배 · 포격기 · 회오리 · 유성우) ---
    Object.freeze({
      id: 'crel_holy_grail', name: '성광의 심판 성배', icon: '🏆', tier: 'rare', gimmick: 'HOLY_GRAIL',
      artAtlas: 'spritesheet_ext_clean', artFrame: 5, auraColor: 0x34d399,
      heroDamageScale: 0.72, bossDamageScale: 0.85,
      maxLevel: 3, maxHp: 4,
      levels: Object.freeze([
        Object.freeze({ level: 1, interval: 3, radius: 2, damage: 5, heal: 4, armorGain: 1, maxHp: 4, trigger: '매 3턴 종료', target: '주변 2칸 + 자신 회복', desc: '매 3턴 2칸 성광 심판(관통 5) + HP +4 · 방어 +1 회복', upgradeNote: '매 3턴 · 2칸 · 관통 5 · +4♥' }),
        Object.freeze({ level: 2, interval: 2, radius: 2, damage: 8, heal: 6, armorGain: 2, maxHp: 5, trigger: '매 2턴 종료', target: '주변 2칸 + 자신 회복', desc: '매 2턴 2칸 성광 심판(관통 8) + HP +6 · 방어 +2 회복', upgradeNote: '매 2턴 · 피해 5→8 · +6♥ +2🛡' }),
        Object.freeze({ level: 3, interval: 2, radius: 3, damage: 11, heal: 8, armorGain: 3, maxHp: 6, trigger: '매 2턴 종료', target: '주변 3칸 + 자신 회복', desc: '매 2턴 3칸 대성광 심판(관통 11) + HP +8 · 방어 +3 회복', upgradeNote: '3칸 · 피해 8→11 · +8♥ +3🛡' })
      ]),
      desc: '주기적 광역 성광 심판과 HP·방어도 회복 (생존 에너지 연계)'
    }),
    Object.freeze({
      id: 'crel_abyss_bombard', name: '심연 연쇄 포격기', icon: '💣', tier: 'rare', gimmick: 'ABYSS_BOMBARD',
      artAtlas: 'spritesheet_clean', artFrame: 15, auraColor: 0xf97316,
      heroDamageScale: 0.68, bossDamageScale: 0.85,
      maxLevel: 3, atk: 1,
      levels: Object.freeze([
        Object.freeze({ level: 1, interval: 2, range: 4, volleys: 1, splashRadius: 1, damage: 6, atk: 1, trigger: '매 2턴 종료', target: '4칸 내 3×3 포격 1발', desc: '매 2턴 4칸 내 적에게 3×3 광역 포격 1발 투하(관통 6)', upgradeNote: '매 2턴 · 1발 · 3×3 관통 6' }),
        Object.freeze({ level: 2, interval: 2, range: 4, volleys: 2, splashRadius: 1, damage: 8, atk: 1, trigger: '매 2턴 종료', target: '4칸 내 3×3 포격 2연발', desc: '매 2턴 4칸 내 적에게 3×3 광역 포격 2연발(각 관통 8)', upgradeNote: '1발→2연발 · 피해 6→8' }),
        Object.freeze({ level: 3, interval: 1, range: 5, volleys: 2, splashRadius: 1, damage: 10, atk: 2, trigger: '매 턴 종료', target: '5칸 내 3×3 융단 포격 2연발', desc: '매 턴 5칸 내 적에게 3×3 융단 포격 2연발(각 관통 10)', upgradeNote: '매 턴 · 5칸 2연발 · 피해 8→10' })
      ]),
      desc: '자동 광역 포격 투하, 성장 시 다연발 융단 포격'
    }),
    Object.freeze({
      id: 'crel_gale_cyclone', name: '질풍 회오리 칼날', icon: '🌪️', tier: 'rare', gimmick: 'GALE_CYCLONE',
      artAtlas: 'spritesheet_ext_clean', artFrame: 7, auraColor: 0x2dd4bf,
      heroDamageScale: 0.7, bossDamageScale: 0.85,
      maxLevel: 3, atk: 1,
      levels: Object.freeze([
        Object.freeze({ level: 1, interval: 2, range: 3, dirs: 4, damage: 6, armorBreak: false, atk: 1, trigger: '매 2턴 종료', target: '십자 4방향 3칸 직선 관통', desc: '매 2턴 십자 4방향 3칸 직선 관통 검기 발사(관통 6)', upgradeNote: '매 2턴 · 4방향 3칸 · 관통 6' }),
        Object.freeze({ level: 2, interval: 2, range: 4, dirs: 8, damage: 8, armorBreak: false, atk: 1, trigger: '매 2턴 종료', target: '전방위 8방향 4칸 직선 관통', desc: '매 2턴 8방향(십자+대각) 4칸 폭풍 검기 발사(관통 8)', upgradeNote: '4방향→8방향(4칸) · 피해 6→8' }),
        Object.freeze({ level: 3, interval: 1, range: 4, dirs: 8, damage: 10, armorBreak: true, atk: 2, trigger: '매 턴 종료', target: '8방향 4칸 관통 + 방어 파쇄', desc: '매 턴 8방향 4칸 태풍 대검기 발사(관통 10 · 적 방어 50% 파쇄)', upgradeNote: '매 턴 · 피해 8→10 · 방어 파쇄!' })
      ]),
      desc: '여러 방향 직선 관통 검기로 사방 적 일소'
    }),
    Object.freeze({
      id: 'crel_starfall_prism', name: '유성우 프리즘', icon: '☄️', tier: 'rare', gimmick: 'STARFALL_PRISM',
      artAtlas: 'spritesheet_ext_clean', artFrame: 10, auraColor: 0x60a5fa,
      heroDamageScale: 0.7, bossDamageScale: 0.85,
      maxLevel: 3, atk: 1,
      levels: Object.freeze([
        Object.freeze({ level: 1, range: 3, meteors: 1, damage: 5, splash: 0, atk: 1, trigger: '공격·계열 타격 시', target: '3칸 내 유성 1발 낙하', desc: '공격 시 대상 위로 별빛 유성 1발 낙하(관통 5)', upgradeNote: '유성 1발 · 관통 5' }),
        Object.freeze({ level: 2, range: 3, meteors: 2, damage: 7, splash: 4, atk: 1, maxHp: 4, trigger: '공격·계열 타격 시', target: '3칸 내 유성 2발 + 3×3 파편', desc: '공격 시 3칸 내 유성 2발(관통 7) + 착탄 3×3 파편(4)', upgradeNote: '1→2발 · 3×3 파편(4) 해금' }),
        Object.freeze({ level: 3, range: 4, meteors: 3, damage: 9, splash: 5, atk: 2, maxHp: 4, trigger: '공격·계열 타격 시', target: '4칸 내 유성 3발 + 3×3 파편', desc: '공격 시 4칸 내 대유성우 3발(관통 9) + 착탄 3×3 파편(5)', upgradeNote: '4칸 3발 · 피해 7→9 · 파편 5' })
      ]),
      desc: '공격 연계 유성 낙하 및 착탄 3×3 별빛 파편'
    })
  ]);

  // Castle Wild & Den Monster Templates (Zero Gold — Pure XP & Combat Growth)
  var MONSTER_TEMPLATES = Object.freeze([
    Object.freeze({ id: 'gargoyle', name: '핏빛 가고일', atk: 6, maxHp: 18, maxArmor: 2, xp: 24, castleFrame: 1, isVampire: true }),
    Object.freeze({ id: 'night_stalker', name: '야행성 흡혈귀', atk: 8, maxHp: 22, maxArmor: 2, xp: 30, castleFrame: 3, isVampire: true, keywords: Object.freeze(['LIFESTEAL']) }),
    Object.freeze({ id: 'crimson_knight', name: '혈족 근위기사', atk: 10, maxHp: 30, maxArmor: 4, xp: 42, castleFrame: 2, isVampire: true, keywords: Object.freeze(['PIERCE']) })
  ]);

  var DIFFICULTY_CONFIGS = Object.freeze({
    EASY: Object.freeze({
      id: 'EASY', label: '쉬움',
      playerBonusAtk: 2, playerBonusHp: 8, playerStartPotions: 3,
      xpMult: 1.25, aiStatScale: 0.88, monsterStatScale: 0.82, bossStatScale: 0.82
    }),
    NORMAL: Object.freeze({
      id: 'NORMAL', label: '보통',
      playerBonusAtk: 0, playerBonusHp: 0, playerStartPotions: 2,
      xpMult: 1.0, aiStatScale: 1.0, monsterStatScale: 1.0, bossStatScale: 1.0
    }),
    HARD: Object.freeze({
      id: 'HARD', label: '어려움',
      playerBonusAtk: 0, playerBonusHp: -2, playerStartPotions: 1,
      xpMult: 0.95, aiStatScale: 1.1, monsterStatScale: 1.12, bossStatScale: 1.15
    })
  });

  function getHeroById(heroId) {
    for (var i = 0; i < CASTLE_HEROES.length; i++) {
      if (CASTLE_HEROES[i].id === heroId) return CASTLE_HEROES[i];
    }
    return CASTLE_HEROES[0];
  }

  function getArchetype(archetypeId) {
    return ARCHETYPES[archetypeId] || ARCHETYPES.STRIKE;
  }

  function getBuildById(buildId) {
    return ARCHETYPE_BUILDS[buildId] || null;
  }

  function getBuildTierSpec(buildId, tier) {
    var b = getBuildById(buildId);
    if (!b || !Array.isArray(b.tiers) || b.tiers.length === 0) return null;
    var idx = Math.max(0, Math.min(b.tiers.length - 1, (Number(tier) || 1) - 1));
    return b.tiers[idx];
  }

  function getBuildsForArchetype(archetypeId) {
    var arch = getArchetype(archetypeId);
    var out = [];
    for (var i = 0; i < arch.builds.length; i++) {
      var b = getBuildById(arch.builds[i]);
      if (b) out.push(b);
    }
    return out;
  }

  function getCursedRelicById(relicId) {
    if (relicId === OVERFLOW_BLESSING.id) return OVERFLOW_BLESSING;
    for (var i = 0; i < CURSED_RELICS.length; i++) {
      if (CURSED_RELICS[i].id === relicId) return CURSED_RELICS[i];
    }
    return null;
  }

  function getCursedRelicLevelSpec(relicOrId, level) {
    var rel = typeof relicOrId === 'string' ? getCursedRelicById(relicOrId) : relicOrId;
    if (!rel) return null;
    if (!Array.isArray(rel.levels) || rel.levels.length === 0) return rel;
    var idx = Math.max(0, Math.min(rel.levels.length - 1, (Number(level) || 1) - 1));
    return rel.levels[idx];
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
    ARCHETYPES: ARCHETYPES,
    ARCHETYPE_BUILDS: ARCHETYPE_BUILDS,
    BLOOD_MIST_PHASES: BLOOD_MIST_PHASES,
    BLOOD_MOON_CONFIG: BLOOD_MOON_CONFIG,
    NOSFERATU_BOSS_CONFIG: NOSFERATU_BOSS_CONFIG,
    CASTLE_HEROES: CASTLE_HEROES,
    NOBLE_HOUSES: NOBLE_HOUSES,
    OVERFLOW_BLESSING: OVERFLOW_BLESSING,
    CURSED_RELICS: CURSED_RELICS,
    MONSTER_TEMPLATES: MONSTER_TEMPLATES,
    DIFFICULTY_CONFIGS: DIFFICULTY_CONFIGS,
    getHeroById: getHeroById,
    getArchetype: getArchetype,
    getBuildById: getBuildById,
    getBuildTierSpec: getBuildTierSpec,
    getBuildsForArchetype: getBuildsForArchetype,
    getCursedRelicById: getCursedRelicById,
    getCursedRelicLevelSpec: getCursedRelicLevelSpec,
    getBloodMistPhaseForTurn: getBloodMistPhaseForTurn,
    getNextBloodMistPhase: getNextBloodMistPhase,
    isBloodMoonActive: isBloodMoonActive
  });
});
