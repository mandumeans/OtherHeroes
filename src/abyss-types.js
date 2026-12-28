/**
 * Other Heroes (그 외의 영웅들) — Stage 2 Solo Hardcore Abyssal Dungeon Data Contracts (`src/abyss-types.js`)
 * Pure 1-Hero Hardcore Multi-Floor Roguelike (B1F ~ B5F, 24x24 Dedicated 16-Bit Dungeon Tileset).
 * No party formation, no rival AI — pure tactical dungeon crawl with:
 *  - All 11 heroes with real active Hero Powers + 4-Way Affinity + 4 Keywords
 *  - 16 dedicated dungeon tiles (Crypt/Obsidian Walls, Stone/Moss/Lava/Lair Floors, Water Chasm,
 *    Spike/Curse Traps, Treasure, Healing Well, Dark Altar, Black-Market Merchant, Sealed/Open Stairs)
 *  - 10 Abyss Relics (3-choice roguelike build-up on every Gatekeeper kill)
 *  - Floor Gatekeepers & 2-Phase Abyss Dragon with telegraphed AoE danger zones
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

  var MAP_WIDTH = 24;
  var MAP_HEIGHT = 24;

  // Dedicated 4x4 16-bit Abyssal Dungeon Tileset (assets/abyss_tileset_clean.png, 256x256, 64x64)
  var TILE = Object.freeze({
    WALL_CRYPT: 0,
    WALL_OBSIDIAN: 1,
    FLOOR_STONE: 2,
    FLOOR_MOSS: 3,
    FLOOR_LAVA: 4,
    WATER_CHASM: 5,
    TRAP_SPIKE: 6,
    TRAP_CURSE: 7,
    TREASURE_CHEST: 8,
    HEALING_WELL: 9,
    DARK_ALTAR: 10,
    MERCHANT_CAMP: 11,
    STAIRS_LOCKED: 12,
    STAIRS_OPEN: 13,
    FLOOR_LAIR: 14,
    FLOOR_DEBRIS: 15
  });

  var TILE_META = Object.freeze({
    0: Object.freeze({ id: 0, key: 'WALL_CRYPT', name: '고대 석조 벽', passable: false, desc: '견고한 지하 납골당의 석벽.' }),
    1: Object.freeze({ id: 1, key: 'WALL_OBSIDIAN', name: '심연 흑요석 벽', passable: false, desc: '열기와 어둠이 서린 흑요석 암벽.' }),
    2: Object.freeze({ id: 2, key: 'FLOOR_STONE', name: '지하 석재 바닥', passable: true, desc: '차가운 지하 미궁의 돌바닥.' }),
    3: Object.freeze({ id: 3, key: 'FLOOR_MOSS', name: '침수된 이끼 바닥', passable: true, desc: '축축한 이끼가 낀 지하 수로 바닥.' }),
    4: Object.freeze({ id: 4, key: 'FLOOR_LAVA', name: '용암 균열 바닥', passable: true, hazardDamage: 3, desc: '밟을 때마다 화상 피해 3! 우회하거나 질주([F])로 넘으세요.' }),
    5: Object.freeze({ id: 5, key: 'WATER_CHASM', name: '심연 수로 / 낭떠러지', passable: false, desc: '건널 수 없는 깊은 지하 수로.' }),
    6: Object.freeze({ id: 6, key: 'TRAP_SPIKE', name: '강철 가시 함정', passable: true, desc: '밟으면 날카로운 가시가 솟아 큰 피해를 줍니다.' }),
    7: Object.freeze({ id: 7, key: 'TRAP_CURSE', name: '저주 룬 함정', passable: true, desc: '방어도를 파쇄하고 영웅 능력 쿨타임을 늘립니다.' }),
    8: Object.freeze({ id: 8, key: 'TREASURE_CHEST', name: '황금 보물상자', passable: true, desc: '골드와 장비(ATK/HP/방어) 또는 물약을 획득합니다.' }),
    9: Object.freeze({ id: 9, key: 'HEALING_WELL', name: '성수의 치유 샘', passable: true, desc: '체력 70% 회복 및 방어도 완전 충전 (1회 사용).' }),
    10: Object.freeze({ id: 10, key: 'DARK_ALTAR', name: '심연의 제단', passable: true, desc: '위험을 감수하고 강력한 영구 축복을 거래하는 고대 제단.' }),
    11: Object.freeze({ id: 11, key: 'MERCHANT_CAMP', name: '지하 암시장 상인', passable: true, desc: '영웅~희귀 심연 기믹 3종 중 1종을 골라 구매·진화합니다 (층당 1회).' }),
    12: Object.freeze({ id: 12, key: 'STAIRS_LOCKED', name: '봉인된 하강 계단', passable: true, desc: '이 층의 수호자(보스)를 처치해야 봉인이 해제됩니다.' }),
    13: Object.freeze({ id: 13, key: 'STAIRS_OPEN', name: '개방된 하강 계단', passable: true, desc: '진입하면 다음 심층으로 내려갑니다.' }),
    14: Object.freeze({ id: 14, key: 'FLOOR_LAIR', name: '어비스 드래곤의 둥지', passable: true, desc: '심연의 지배자가 웅크린 최하층 결전장.' }),
    15: Object.freeze({ id: 15, key: 'FLOOR_DEBRIS', name: '고대 잔해 바닥', passable: true, desc: '먼저 내려간 모험가들의 흔적이 남은 돌바닥.' })
  });

  var PROLOGUE_SLIDES = Object.freeze([
    Object.freeze({
      step: '1 / 2',
      title: '왕궁 지하의 심연 — 단신 출정',
      text: '바하무트가 남긴 대지의 상처 아래, 고대의 『심연의 미궁』이 열렸다. 좁고 치명적인 지하 미궁에는 동료도, 구원도 없다. 오직 단 한 명의 영웅만이 자신의 검과 영능을 믿고 내려간다.'
    }),
    Object.freeze({
      step: '2 / 2',
      title: '5개의 심층, 그리고 어비스 드래곤',
      text: '각 층의 수호자를 쓰러뜨려 계단 봉인을 풀고 심연의 유물로 빌드를 완성하라. 최하층 B5F에서 예고된 브레스와 낙뢰 장판을 피해 『어비스 드래곤』을 토벌하라!'
    })
  ]);

  // All 11 Solo Heroes: Stage 1's 8 Classics + 3 Dedicated Abyss Heroes — EVERY hero has a real active Hero Power!
  var ABYSS_HEROES = Object.freeze([
    Object.freeze({
      id: 'paladin', name: '레온하르트', title: '성기사', roleLabel: '수호', combatRole: 'GUARDIAN',
      icon: '🛡️', spriteFrame: 0, isNewAbyssHero: false,
      atk: 10, maxHp: 38, maxArmor: 6, keywords: ['DIVINE_SHIELD'],
      power: Object.freeze({
        id: 'DIVINE_AEGIS', name: '신성한 방패', cooldown: 3, targetType: 'SELF',
        desc: '보호막 충전 + 체력 +6 회복 + 다음 교전 공+3·관통'
      })
    }),
    Object.freeze({
      id: 'berserker', name: '카르간', title: '광전사', roleLabel: '무투', combatRole: 'MARTIAL',
      icon: '🪓', spriteFrame: 1, isNewAbyssHero: false,
      atk: 13, maxHp: 42, maxArmor: 4, keywords: ['PIERCE'],
      power: Object.freeze({
        id: 'BLOOD_FURY', name: '피의 격노', cooldown: 2, targetType: 'SELF',
        desc: 'HP 2 소모 → 방어 +3 · 다음 교전 선제·공+6·관통, 처치 시 HP +10 회복'
      })
    }),
    Object.freeze({
      id: 'rogue', name: '닉스', title: '그림자 도적', roleLabel: '기교', combatRole: 'AGILE',
      icon: '🗡️', spriteFrame: 2, isNewAbyssHero: false,
      atk: 13, maxHp: 38, maxArmor: 5, keywords: ['FIRST_STRIKE'],
      power: Object.freeze({
        id: 'SHADOW_AMBUSH', name: '기습 일격', cooldown: 2, targetType: 'SELF',
        desc: '다음 교전 선제타격·공+5·관통, 처치 시 +45G 강탈 & HP +6·방어 +3'
      })
    }),
    Object.freeze({
      id: 'archmage', name: '이졸데', title: '대마도사', roleLabel: '비전', combatRole: 'MYSTIC',
      icon: '🔮', spriteFrame: 3, isNewAbyssHero: false,
      atk: 12, maxHp: 30, maxArmor: 4, keywords: ['PIERCE'],
      power: Object.freeze({
        id: 'ARCANE_BOLT', name: '비전 화살', cooldown: 2, targetType: 'RANGED_ENEMY', range: 4,
        desc: '사거리 4칸 적에게 반격 없는 관통 마법 피해 (ATK+3)'
      })
    }),
    Object.freeze({
      id: 'ranger', name: '실반', title: '정찰가', roleLabel: '기교', combatRole: 'AGILE',
      icon: '🏹', spriteFrame: 4, isNewAbyssHero: false,
      atk: 11, maxHp: 34, maxArmor: 4, keywords: ['FIRST_STRIKE'],
      passiveDesc: '패시브: 모든 함정 자동 해체 (+15G)',
      power: Object.freeze({
        id: 'HAWKEYE_SHOT', name: '매의 저격', cooldown: 3, targetType: 'SELF_OR_RANGED', range: 4,
        desc: '반경 9칸 안개 제거 + 사거리 4칸 선제 화살(ATK+2) + 다음 교전 공+3'
      })
    }),
    Object.freeze({
      id: 'diplomat', name: '발렌틴 경', title: '외교관', roleLabel: '수호', combatRole: 'GUARDIAN',
      icon: '📜', spriteFrame: 5, isNewAbyssHero: false,
      atk: 10, maxHp: 36, maxArmor: 5, keywords: ['DIVINE_SHIELD'],
      passiveDesc: '패시브: 지하 암시장 상점 30% 할인',
      power: Object.freeze({
        id: 'ROYAL_DECREE', name: '왕실 지휘령', cooldown: 3, targetType: 'SELF',
        desc: 'HP +6 · 방어도 풀충전 · +25G 조달 · 다음 교전 공+3'
      })
    }),
    Object.freeze({
      id: 'darkknight', name: '벨리온', title: '암흑기사', roleLabel: '무투', combatRole: 'MARTIAL',
      icon: '💀', spriteFrame: 6, isNewAbyssHero: false,
      atk: 11, maxHp: 36, maxArmor: 5, keywords: ['LIFESTEAL'],
      power: Object.freeze({
        id: 'SOUL_SIPHON', name: '영혼 착취', cooldown: 3, targetType: 'SELF',
        desc: '다음 교전 흡혈 강화·공+4, 처치 시 영구 최대 HP +3'
      })
    }),
    Object.freeze({
      id: 'alchemist', name: '오르비스', title: '연금술사', roleLabel: '비전', combatRole: 'MYSTIC',
      icon: '⚗️', spriteFrame: 7, isNewAbyssHero: false,
      atk: 10, maxHp: 34, maxArmor: 4, keywords: ['LIFESTEAL'],
      power: Object.freeze({
        id: 'GOLDEN_ELIXIR', name: '황금 비약', cooldown: 3, targetType: 'SELF',
        desc: 'HP +8 & 방어 +3 회복, 35G 이상이면 자동 연성(영구 공+1)'
      })
    }),
    // === 3 Dedicated Abyssal Dungeon Heroes (Custom 16-bit Sprites!) ===
    Object.freeze({
      id: 'healer', name: '세라피나', title: '성녀', roleLabel: '비전', combatRole: 'MYSTIC',
      icon: '✨', spriteFrame: 5, abyssFrame: 0, isNewAbyssHero: true,
      atk: 10, maxHp: 36, maxArmor: 5, keywords: ['DIVINE_SHIELD'],
      power: Object.freeze({
        id: 'HOLY_BLESSING', name: '성광의 축복', cooldown: 3, targetType: 'SELF',
        desc: 'HP +10 회복 + 보호막 충전 + 다음 교전 신성 관통(공+4·관통)'
      })
    }),
    Object.freeze({
      id: 'phantom_knight', name: '유령기사', title: '망령 기사', roleLabel: '수호', combatRole: 'GUARDIAN',
      icon: '👻', spriteFrame: 6, abyssFrame: 1, isNewAbyssHero: true,
      atk: 12, maxHp: 38, maxArmor: 6, keywords: ['PIERCE'],
      power: Object.freeze({
        id: 'DREAD_CHARGE', name: '공포의 돌격', cooldown: 3, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 관통 원혼 일격(ATK+2) + 2턴간 적 공격력 -4 약화'
      })
    }),
    Object.freeze({
      id: 'abyss_witch', name: '심연의 마녀', title: '심연 마녀', roleLabel: '비전', combatRole: 'MYSTIC',
      icon: '🧙‍♀️', spriteFrame: 3, abyssFrame: 2, isNewAbyssHero: true,
      atk: 13, maxHp: 31, maxArmor: 4, keywords: ['LIFESTEAL', 'PIERCE'],
      power: Object.freeze({
        id: 'DARK_SURGE', name: '암흑 쇄도', cooldown: 3, targetType: 'RANGED_ENEMY', range: 3,
        desc: '사거리 3칸 적에게 반격 없는 암흑 피해(ATK+4) + 피해 50% 흡혈 & 방어 파쇄'
      })
    })
  ]);

  // Gimmick Slot & Evolution Economy Contract
  var MAX_GIMMICK_SLOTS = 4;
  var SHOP_REROLL_COST = 20;
  var SHOP_POTION_COST = 30;

  var TIER_RULES = Object.freeze({
    legendary: Object.freeze({ tier: 'legendary', maxLevel: 1, shopCost: 0, badge: '★ 전설', label: '전설' }),
    epic:      Object.freeze({ tier: 'epic',      maxLevel: 3, shopCost: 80, badge: '◆ 영웅', label: '영웅' }),
    rare:      Object.freeze({ tier: 'rare',      maxLevel: 5, shopCost: 50, badge: '● 희귀', label: '희귀' })
  });

  // Fallback reward only when all 4 owned gimmick slots are already at MAX level
  var OVERFLOW_BLESSING = Object.freeze({
    id: 'rel_overflow_ascension',
    icon: '🌟',
    name: '심연 초월 각성',
    tier: 'legendary',
    badge: '★ 초월',
    artAtlas: 'spritesheet_ext_clean',
    artFrame: 15,
    gimmick: null,
    auraColor: 0xfde047,
    maxLevel: 1,
    shopCost: 60,
    isOverflowFallback: true,
    flavor: '모든 기믹 슬롯이 극에 달해 순수한 심연의 힘으로 승화합니다.',
    visualTag: '🌟 영구 공+3 · 최대 HP+10 · HP/방어 풀회복',
    desc: '보유한 4개 기믹 슬롯이 모두 최대 강화에 도달했습니다. 영구 공격력 +3 · 최대 HP +10 · HP/방어 풀회복을 얻습니다.',
    atk: 3,
    maxHp: 10
  });

  // 11 Unconditional Active-Gimmick Relics (3 Legendary Lv.1 + 4 Epic Lv.1~3 + 4 Rare Lv.1~5)
  // Power Curve: Rare Lv.5 ≈ Epic Lv.3 > Legendary Lv.1 (zero conditional triggers!)
  var ABYSS_RELICS = Object.freeze([
    // ==================== ★ 전설 (LEGENDARY · Lv.1 즉시 완성 · 수호자 전용) ====================
    Object.freeze({
      id: 'rel_lightning', icon: '⚡', name: '천둥군주의 왕관', tier: 'legendary', badge: '★ 전설',
      maxLevel: 1, shopCost: 0,
      artAtlas: 'spritesheet_ext_clean', artFrame: 15, gimmick: 'LIGHTNING', auraColor: 0xfacc15,
      flavor: '착용하는 순간 심연의 뇌운이 머리 위를 지배한다.',
      visualTag: '⚡ 매 턴 종료 시 5칸 내 최대 2체 하늘 낙뢰 (관통 12)',
      desc: '매 턴 종료 시 시야 5칸 내 적 최대 2체에게 하늘 낙뢰(관통 12) 자동 강타 · 공+3 · 최대 HP+6',
      atk: 3, maxHp: 6,
      levels: Object.freeze([
        Object.freeze({
          level: 1, interval: 1, range: 5, targets: 2, damage: 12,
          atk: 3, maxHp: 6,
          visualTag: '⚡ 매 턴 5칸 내 2체 하늘 낙뢰 (관통 12)',
          desc: '매 턴 종료 시 5칸 내 적 최대 2체에게 하늘 낙뢰(관통 12) 자동 강타',
          upgradeNote: '즉시 완성 · 매 턴 2체 낙뢰 (관통 12)'
        })
      ])
    }),
    Object.freeze({
      id: 'rel_inferno', icon: '🔥', name: '용염의 심장', tier: 'legendary', badge: '★ 전설',
      maxLevel: 1, shopCost: 0,
      artAtlas: 'spritesheet_ext_clean', artFrame: 13, gimmick: 'INFERNO', auraColor: 0xf97316,
      flavor: '일격마다 고대 용의 숨결이 사방을 잿더미로 만든다.',
      visualTag: '🔥 매 공격 시 대상 중심 3×3 용염 대폭발 (피해 11)',
      desc: '매 공격 시 대상 및 주변 3×3 모든 적에게 용염 대폭발(피해 11, 방어 50% 관통) · 공+4 · 최대 HP+8',
      atk: 4, maxHp: 8,
      levels: Object.freeze([
        Object.freeze({
          level: 1, radius: 1, damage: 11,
          atk: 4, maxHp: 8,
          visualTag: '🔥 매 공격 시 3×3 용염 대폭발 (피해 11)',
          desc: '매 공격 시 대상 중심 3×3 모든 적에게 용염 대폭발(피해 11, 방어 50% 관통)',
          upgradeNote: '즉시 완성 · 매 공격 3×3 폭발 (피해 11)'
        })
      ])
    }),
    Object.freeze({
      id: 'rel_orbit_blades', icon: '⚔️', name: '궤도 성검진', tier: 'legendary', badge: '★ 전설',
      maxLevel: 1, shopCost: 0,
      artAtlas: 'spritesheet_ext_clean', artFrame: 12, gimmick: 'ORBIT_BLADES', auraColor: 0xfde047,
      flavor: '황금 성검 4자루가 주인의 사방을 영원히 베어낸다.',
      visualTag: '⚔️ 매 턴 종료 시 2칸(5×5) 모든 적 성검 참격 (관통 9)',
      desc: '매 턴 종료 시 주변 2칸(5×5) 모든 적을 황금 성검진으로 자동 참격(관통 9) · 공+2 · 최대 방어+3',
      atk: 2, maxArmor: 3,
      levels: Object.freeze([
        Object.freeze({
          level: 1, radius: 2, damage: 9,
          atk: 2, maxArmor: 3,
          visualTag: '⚔️ 매 턴 2칸(5×5) 모든 적 성검 참격 (관통 9)',
          desc: '매 턴 종료 시 주변 2칸 내 모든 적에게 황금 성검 회전 참격(관통 9)',
          upgradeNote: '즉시 완성 · 매 턴 2칸(5×5) 관통 9'
        })
      ])
    }),

    // ==================== ◆ 영웅 (EPIC · Lv.1~3 진화 · 상점 80G & 수호자 공통) ====================
    Object.freeze({
      id: 'rel_vamp_bats', icon: '🩸', name: '진홍 박쥐 군주', tier: 'epic', badge: '◆ 영웅',
      maxLevel: 3, shopCost: 80,
      artAtlas: 'spritesheet_ext_clean', artFrame: 14, gimmick: 'VAMP_BATS', auraColor: 0xe11d48,
      flavor: '강화될수록 밤하늘을 뒤덮는 진홍 박쥐 폭풍이 적의 피를 빨아온다.',
      visualTag: '🦇 매 공격 시 박쥐 떼 출격 (관통 피해 + HP 흡혈)',
      desc: '매 공격 시 무조건 진홍 박쥐 떼가 출격해 적을 물어뜯고 HP를 흡수합니다 (최대 3강).',
      maxHp: 5, keyword: 'LIFESTEAL',
      levels: Object.freeze([
        Object.freeze({
          level: 1, range: 1, targets: 1, damage: 5, heal: 4,
          maxHp: 5, keyword: 'LIFESTEAL',
          visualTag: '🦇 Lv.1 · 매 공격 1체 박쥐 타격 (관통 5 · +4♥)',
          desc: '영구 『흡혈』 · 매 공격 시 대상에게 박쥐 떼 추가 타격(관통 5 & HP +4 흡혈)',
          upgradeNote: '1체 · 관통 5 · 흡혈 +4'
        }),
        Object.freeze({
          level: 2, range: 2, targets: 2, damage: 9, heal: 7,
          maxHp: 5,
          visualTag: '🦇 Lv.2 · 매 공격 2칸 2체 박쥐 습격 (관통 9 · +7♥)',
          desc: '매 공격 시 2칸 내 적 최대 2체에게 박쥐 떼 출격(관통 9 & HP +7 흡혈)',
          upgradeNote: '1체→2체(2칸) · 피해 5→9 · 흡혈 4→7'
        }),
        Object.freeze({
          level: 3, range: 3, targets: 3, damage: 14, heal: 11,
          maxHp: 8, atk: 2,
          visualTag: '🦇 Lv.3 각성 · 매 공격 3칸 3체 박쥐 폭풍 (관통 14 · +11♥)',
          desc: '매 공격 시 3칸 내 적 최대 3체에게 진홍 박쥐 폭풍(관통 14 & HP +11 흡혈) · 공+2',
          upgradeNote: '2체→3체(3칸) · 피해 9→14 · 흡혈 7→11'
        })
      ])
    }),
    Object.freeze({
      id: 'rel_void_chain', icon: '🔱', name: '공허 연쇄 창', tier: 'epic', badge: '◆ 영웅',
      maxLevel: 3, shopCost: 80,
      artAtlas: 'spritesheet_ext_clean', artFrame: 6, gimmick: 'VOID_CHAIN', auraColor: 0xc084fc,
      flavor: '공격할 때마다 보라빛 공허 번개가 전장을 가로질러 연쇄 폭발한다.',
      visualTag: '🔱 매 공격 시 무조건 공허 연쇄 번개 방출',
      desc: '매 공격 시 조건 없이 주변 적에게 보라 공허 번개가 연쇄 튕깁니다 (최대 3강).',
      atk: 1, keyword: 'PIERCE',
      levels: Object.freeze([
        Object.freeze({
          level: 1, range: 2, targets: 2, damage: 6, soloBonus: 0,
          atk: 1, keyword: 'PIERCE',
          visualTag: '🔱 Lv.1 · 매 공격 2칸 2체 공허 연쇄 (관통 6)',
          desc: '영구 『관통』 · 매 공격 시 2칸 내 적 최대 2체에게 공허 번개(관통 6) 연쇄',
          upgradeNote: '2칸 2체 · 관통 6'
        }),
        Object.freeze({
          level: 2, range: 3, targets: 3, damage: 10, soloBonus: 4,
          atk: 2,
          visualTag: '🔱 Lv.2 · 매 공격 3칸 3체 공허 연쇄 (관통 10)',
          desc: '매 공격 시 3칸 내 적 최대 3체에게 공허 번개(관통 10, 단일 보스 시 공명 +4)',
          upgradeNote: '2→3칸(3체) · 피해 6→10 · 단일 공명+4'
        }),
        Object.freeze({
          level: 3, range: 4, targets: 4, damage: 16, soloBonus: 8,
          atk: 3,
          visualTag: '🔱 Lv.3 각성 · 매 공격 4칸 4체 공허 뇌창 (관통 16)',
          desc: '매 공격 시 4칸 내 적 최대 4체에게 대연쇄 공허 뇌창(관통 16, 단일 보스 시 공명 +8)',
          upgradeNote: '3→4칸(4체) · 피해 10→16 · 단일 공명+8'
        })
      ])
    }),
    Object.freeze({
      id: 'rel_frost_nova', icon: '❄️', name: '서리 수호 결계', tier: 'epic', badge: '◆ 영웅',
      maxLevel: 3, shopCost: 80,
      artAtlas: 'spritesheet_ext_clean', artFrame: 11, gimmick: 'FROST_NOVA', auraColor: 0x38bdf8,
      flavor: '다가오는 모든 적을 자동으로 얼어붙게 만드는 절대영도의 결계.',
      visualTag: '❄️ 턴 종료 자동 서리 폭발 (관통 피해 + 적 공 약화)',
      desc: '피격 여부와 무관하게 턴 종료 시 자동으로 서리 파동을 방출해 적을 빙결시킵니다 (최대 3강).',
      maxArmor: 1, keyword: 'DIVINE_SHIELD',
      levels: Object.freeze([
        Object.freeze({
          level: 1, interval: 2, radius: 2, damage: 6, weaken: 2, armorGain: 0,
          maxArmor: 1, keyword: 'DIVINE_SHIELD',
          visualTag: '❄️ Lv.1 · 매 2턴 2칸 서리 파동 (관통 6 · 공-2)',
          desc: '영구 『보호막』 · 매 2턴 종료 시 2칸 내 적에게 서리 파동(관통 6 · 공-2 약화)',
          upgradeNote: '매 2턴 · 2칸 · 관통 6 · 공-2'
        }),
        Object.freeze({
          level: 2, interval: 1, radius: 2, damage: 8, weaken: 3, armorGain: 1,
          maxArmor: 2,
          visualTag: '❄️ Lv.2 · 매 턴 2칸 서리 파동 (관통 8 · 공-3)',
          desc: '매 턴 종료 시 2칸 내 모든 적에게 서리 파동(관통 8 · 공-3 약화) & 방어 +1',
          upgradeNote: '매 2턴→매 턴 · 피해 6→8 · 공-3'
        }),
        Object.freeze({
          level: 3, interval: 1, radius: 3, damage: 14, weaken: 5, armorGain: 2,
          maxArmor: 3,
          visualTag: '❄️ Lv.3 각성 · 매 턴 3칸 절대영도 폭발 (관통 14 · 공-5)',
          desc: '매 턴 종료 시 3칸 내 모든 적에게 절대영도 대폭발(관통 14 · 공-5 빙결) & 방어 +2',
          upgradeNote: '2칸→3칸 · 피해 8→14 · 공-5 · 방어+2'
        })
      ])
    }),
    Object.freeze({
      id: 'rel_shadow_blades', icon: '💨', name: '그림자 분신 검무', tier: 'epic', badge: '◆ 영웅',
      maxLevel: 3, shopCost: 80,
      artAtlas: 'spritesheet_ext_clean', artFrame: 8, gimmick: 'SHADOW_BLADES', auraColor: 0xa855f7,
      flavor: '영웅이 한 걸음 내딛을 때마다 어둠의 분신이 사방을 난도질한다.',
      visualTag: '💨 매 턴 행동 시 주변 모든 적 그림자 분신 참격',
      desc: '이동이나 공격 등 매 턴 행동할 때마다 조건 없이 그림자 분신이 주변 적을 베어냅니다 (최대 3강).',
      atk: 1, keyword: 'FIRST_STRIKE',
      levels: Object.freeze([
        Object.freeze({
          level: 1, radius: 1, damage: 6,
          atk: 1, keyword: 'FIRST_STRIKE',
          visualTag: '💨 Lv.1 · 매 턴 1칸 그림자 분신 참격 (관통 6)',
          desc: '영구 『선제타격』 · 매 턴 행동 시 1칸 내 모든 적에게 분신 참격(관통 6)',
          upgradeNote: '1칸 · 관통 6'
        }),
        Object.freeze({
          level: 2, radius: 2, damage: 10,
          atk: 2,
          visualTag: '💨 Lv.2 · 매 턴 2칸 분신 쌍검 난무 (관통 10)',
          desc: '매 턴 행동 시 2칸 내 모든 적에게 그림자 쌍검 난무(관통 10)',
          upgradeNote: '1칸→2칸 · 피해 6→10'
        }),
        Object.freeze({
          level: 3, radius: 3, damage: 15,
          atk: 3,
          visualTag: '💨 Lv.3 각성 · 매 턴 3칸 그림자 폭풍 연참 (관통 15)',
          desc: '매 턴 행동 시 3칸 내 모든 적에게 그림자 폭풍 연참(관통 15)',
          upgradeNote: '2칸→3칸 · 피해 10→15'
        })
      ])
    }),

    // ==================== ● 희귀 (RARE · Lv.1~5 초월 진화 · 상점 50G 전용) ====================
    Object.freeze({
      id: 'rel_holy_grail', icon: '🏆', name: '성광의 심판 성배', tier: 'rare', badge: '● 희귀',
      maxLevel: 5, shopCost: 50,
      artAtlas: 'spritesheet_ext_clean', artFrame: 5, gimmick: 'HOLY_GRAIL', auraColor: 0x34d399,
      flavor: '성배가 가득 찰수록 치유의 빛이 사방을 태우는 심판의 파동으로 변모한다.',
      visualTag: '✨ 주기 자동 성광 심판 파동 (광역 관통 + HP/방어 회복)',
      desc: '조건 없이 주기적으로 황금 성광 파동을 방출해 회복과 광역 심판 피해를 동시에 입힙니다 (최대 5강).',
      maxHp: 4,
      levels: Object.freeze([
        Object.freeze({
          level: 1, interval: 3, radius: 2, damage: 5, heal: 4, armorGain: 1,
          maxHp: 4,
          visualTag: '✨ Lv.1 · 매 3턴 2칸 성광 파동 (관통 5 · +4♥ +1🛡)',
          desc: '매 3턴 자동 성광 파동: 2칸 적 관통 5 + HP +4 · 방어 +1',
          upgradeNote: '매 3턴 · 2칸 · 관통 5 · +4♥'
        }),
        Object.freeze({
          level: 2, interval: 2, radius: 2, damage: 8, heal: 5, armorGain: 2,
          maxHp: 4,
          visualTag: '✨ Lv.2 · 매 2턴 2칸 성광 파동 (관통 8 · +5♥ +2🛡)',
          desc: '매 2턴 자동 성광 파동: 2칸 적 관통 8 + HP +5 · 방어 +2',
          upgradeNote: '매 3턴→매 2턴 · 피해 5→8 · +5♥'
        }),
        Object.freeze({
          level: 3, interval: 2, radius: 3, damage: 12, heal: 7, armorGain: 3,
          maxHp: 5,
          visualTag: '✨ Lv.3 · 매 2턴 3칸 성광 심판 (관통 12 · +7♥ +3🛡)',
          desc: '매 2턴 자동 성광 심판: 3칸 적 관통 12 + HP +7 · 방어 +3',
          upgradeNote: '2칸→3칸 · 피해 8→12 · +7♥ +3🛡'
        }),
        Object.freeze({
          level: 4, interval: 1, radius: 3, damage: 12, heal: 7, armorGain: 3,
          maxHp: 5,
          visualTag: '✨ Lv.4 · 매 턴 3칸 성광 심판 (관통 12 · +7♥ +3🛡)',
          desc: '매 턴 자동 성광 심판: 3칸 모든 적 관통 12 + HP +7 · 방어 +3',
          upgradeNote: '매 2턴→매 턴 발동! (전설 추월)'
        }),
        Object.freeze({
          level: 5, interval: 1, radius: 4, damage: 17, heal: 10, armorGain: 4,
          maxHp: 8, atk: 2,
          visualTag: '✨ Lv.5 초월 · 매 턴 4칸 대성광 심판 (관통 17 · +10♥ +4🛡)',
          desc: '매 턴 대성광 심판: 4칸 모든 적 관통 17 + HP +10 · 방어 +4 · 공+2',
          upgradeNote: '3→4칸 · 피해 12→17 · +10♥ +4🛡'
        })
      ])
    }),
    Object.freeze({
      id: 'rel_abyss_bombard', icon: '💣', name: '심연 연쇄 포격기', tier: 'rare', badge: '● 희귀',
      maxLevel: 5, shopCost: 50,
      artAtlas: 'spritesheet_clean', artFrame: 15, gimmick: 'ABYSS_BOMBARD', auraColor: 0xf97316,
      flavor: '소형 폭탄 투척기가 5강에 이르면 전장을 뒤덮는 융단 포격기로 진화한다.',
      visualTag: '💣 주기 자동 심연 폭탄 포격 (진화 시 3×3 다연발)',
      desc: '조건 없이 자동으로 주변 적에게 심연 폭탄을 투하합니다. 3강부터 함정·용암 완전 면역 (최대 5강).',
      atk: 1,
      levels: Object.freeze([
        Object.freeze({
          level: 1, interval: 2, range: 3, volleys: 1, splashRadius: 0, damage: 6,
          atk: 1, trapResist: true,
          visualTag: '💣 Lv.1 · 매 2턴 3칸 폭탄 1발 (관통 6)',
          desc: '매 2턴 3칸 내 적 1체에게 심연 폭탄 투하(관통 6) · 함정/용암 피해 50% 감소',
          upgradeNote: '매 2턴 · 1발 · 관통 6'
        }),
        Object.freeze({
          level: 2, interval: 2, range: 3, volleys: 1, splashRadius: 1, damage: 10,
          atk: 1,
          visualTag: '💣 Lv.2 · 매 2턴 3칸 3×3 광역 폭탄 1발 (관통 10)',
          desc: '매 2턴 3칸 내 적에게 3×3 광역 폭탄 투하(관통 10)',
          upgradeNote: '단일→3×3 광역 · 피해 6→10'
        }),
        Object.freeze({
          level: 3, interval: 1, range: 4, volleys: 1, splashRadius: 1, damage: 11,
          atk: 1, trapImmune: true,
          visualTag: '💣 Lv.3 · 매 턴 4칸 3×3 광역 폭탄 1발 (관통 11 · 함정면역)',
          desc: '매 턴 4칸 내 적에게 3×3 광역 폭탄 투하(관통 11) · 모든 함정/용암 면역',
          upgradeNote: '매 2턴→매 턴 · 4칸 · 함정·용암 면역'
        }),
        Object.freeze({
          level: 4, interval: 1, range: 4, volleys: 2, splashRadius: 1, damage: 13,
          atk: 2,
          visualTag: '💣 Lv.4 · 매 턴 4칸 3×3 폭탄 2연발 (각 관통 13)',
          desc: '매 턴 4칸 내 적에게 3×3 광역 폭탄 2연발 융단 포격(각 관통 13)',
          upgradeNote: '1발→2연발 · 피해 11→13 (전설 추월)'
        }),
        Object.freeze({
          level: 5, interval: 1, range: 5, volleys: 3, splashRadius: 1, damage: 16,
          atk: 2,
          visualTag: '💣 Lv.5 초월 · 매 턴 5칸 3×3 대융단 3연발 (각 관통 16)',
          desc: '매 턴 5칸 내 적에게 3×3 광역 폭탄 3연발 대융단 포격(각 관통 16)',
          upgradeNote: '2연발→3연발(5칸) · 피해 13→16'
        })
      ])
    }),
    Object.freeze({
      id: 'rel_gale_cyclone', icon: '🌪️', name: '질풍 회오리 칼날', tier: 'rare', badge: '● 희귀',
      maxLevel: 5, shopCost: 50,
      artAtlas: 'spritesheet_ext_clean', artFrame: 7, gimmick: 'GALE_CYCLONE', auraColor: 0x2dd4bf,
      flavor: '미약한 돌풍이 5강에 이르면 사방 8방향을 갈라놓는 태풍 검기로 각성한다.',
      visualTag: '🌪️ 주기 자동 전방위 관통 회오리 검기 발사',
      desc: '조건 없이 주기적으로 직선 관통 회오리 검기를 사방으로 날려 일직선상의 모든 적을 꿰뚫습니다 (최대 5강).',
      atk: 1,
      levels: Object.freeze([
        Object.freeze({
          level: 1, interval: 2, range: 2, dirs: 4, damage: 6, armorBreak: false,
          atk: 1,
          visualTag: '🌪️ Lv.1 · 매 2턴 십자(4방향) 2칸 검기 (관통 6)',
          desc: '매 2턴 십자 4방향 2칸 직선 회오리 검기 발사(관통 6)',
          upgradeNote: '매 2턴 · 4방향 2칸 · 관통 6'
        }),
        Object.freeze({
          level: 2, interval: 2, range: 3, dirs: 4, damage: 9, armorBreak: false,
          atk: 1,
          visualTag: '🌪️ Lv.2 · 매 2턴 십자(4방향) 3칸 검기 (관통 9)',
          desc: '매 2턴 십자 4방향 3칸 직선 회오리 검기 발사(관통 9)',
          upgradeNote: '사거리 2→3칸 · 피해 6→9'
        }),
        Object.freeze({
          level: 3, interval: 1, range: 3, dirs: 4, damage: 10, armorBreak: false,
          atk: 1, dashCdReduce: 1,
          visualTag: '🌪️ Lv.3 · 매 턴 십자(4방향) 3칸 검기 (관통 10 · 질주쿨-1)',
          desc: '매 턴 십자 4방향 3칸 회오리 검기 발사(관통 10) · 질주 쿨타임 -1',
          upgradeNote: '매 2턴→매 턴 · 질주 쿨 -1'
        }),
        Object.freeze({
          level: 4, interval: 1, range: 4, dirs: 8, damage: 13, armorBreak: false,
          atk: 2,
          visualTag: '🌪️ Lv.4 · 매 턴 8방향 전방위 4칸 폭풍 검기 (관통 13)',
          desc: '매 턴 8방향(십자+대각) 4칸 폭풍 검기 발사(관통 13)',
          upgradeNote: '4방향→8방향(4칸) · 피해 10→13'
        }),
        Object.freeze({
          level: 5, interval: 1, range: 5, dirs: 8, damage: 17, armorBreak: true,
          atk: 2, maxHp: 6,
          visualTag: '🌪️ Lv.5 초월 · 매 턴 8방향 5칸 태풍 대검기 (관통 17 · 방어파쇄)',
          desc: '매 턴 8방향 5칸 태풍 대검기 발사(관통 17 + 적 방어 완전 파쇄)',
          upgradeNote: '4→5칸 · 피해 13→17 · 방어 파쇄!'
        })
      ])
    }),
    Object.freeze({
      id: 'rel_starfall_prism', icon: '☄️', name: '유성우 프리즘', tier: 'rare', badge: '● 희귀',
      maxLevel: 5, shopCost: 50,
      artAtlas: 'spritesheet_ext_clean', artFrame: 10, gimmick: 'STARFALL_PRISM', auraColor: 0x60a5fa,
      flavor: '프리즘이 진화할수록 일격마다 밤하늘의 유성우가 쏟아져 내린다.',
      visualTag: '☄️ 매 공격 시 하늘에서 별빛 유성우 자동 낙하',
      desc: '매 공격 시 조건 없이 하늘에서 별빛 유성이 쏟아져 적과 주변을 강타합니다 (최대 5강).',
      atk: 1,
      levels: Object.freeze([
        Object.freeze({
          level: 1, range: 2, meteors: 1, damage: 4, splash: 0,
          atk: 1,
          visualTag: '☄️ Lv.1 · 매 공격 시 유성 1발 낙하 (관통 4)',
          desc: '매 공격 시 대상 위로 별빛 유성 1발 낙하(관통 4)',
          upgradeNote: '유성 1발 · 관통 4'
        }),
        Object.freeze({
          level: 2, range: 2, meteors: 2, damage: 5, splash: 0,
          atk: 1, maxHp: 4,
          visualTag: '☄️ Lv.2 · 매 공격 시 2칸 유성 2발 낙하 (각 관통 5)',
          desc: '매 공격 시 2칸 내 적에게 별빛 유성 2발 낙하(각 관통 5)',
          upgradeNote: '1발→2발 · 피해 4→5'
        }),
        Object.freeze({
          level: 3, range: 3, meteors: 2, damage: 7, splash: 4,
          atk: 1,
          visualTag: '☄️ Lv.3 · 매 공격 시 3칸 유성 2발 (관통 7 + 3×3 파편 4)',
          desc: '매 공격 시 3칸 내 적에게 유성 2발(관통 7) + 착탄 3×3 별빛 파편(4)',
          upgradeNote: '3칸 · 피해 5→7 · 3×3 스플래시 해금'
        }),
        Object.freeze({
          level: 4, range: 3, meteors: 3, damage: 8, splash: 5,
          atk: 2, maxHp: 4,
          visualTag: '☄️ Lv.4 · 매 공격 시 3칸 유성 3발 (관통 8 + 3×3 파편 5)',
          desc: '매 공격 시 3칸 내 적에게 유성 3발(관통 8) + 착탄 3×3 파편(5)',
          upgradeNote: '2발→3발 · 피해 7→8 (전설 추월)'
        }),
        Object.freeze({
          level: 5, range: 4, meteors: 4, damage: 10, splash: 6,
          atk: 2, maxHp: 6,
          visualTag: '☄️ Lv.5 초월 · 매 공격 시 4칸 대유성우 4발 (관통 10 + 3×3 파편 6)',
          desc: '매 공격 시 4칸 내 적에게 대유성우 4발 낙하(각 관통 10) + 3×3 파편(6)',
          upgradeNote: '3발→4발(4칸) · 피해 8→10 + 파편 6'
        })
      ])
    })
  ]);

  // Auxiliary potion supply only (black-market merchant sells Gimmick Cards, NOT stat gear!)
  var MERCHANT_ITEMS = Object.freeze([
    Object.freeze({ id: 'buy_potion', icon: '🧪', name: '치유 물약', cost: SHOP_POTION_COST, desc: '물약 +1개 보충 (최대 5개)', potions: 1 })
  ]);

  var ALTAR_CHOICES = Object.freeze([
    Object.freeze({ id: 'blood_pact', icon: '🩸', name: '피의 서약', desc: '현재 HP 25% 제물 → 영구 공격력 +4 & 『흡혈』 획득' }),
    Object.freeze({ id: 'shadow_blessing', icon: '🌑', name: '그림자 봉헌', desc: '50G 봉헌 → HP·방어도 완전 회복 & 영구 최대 방어도 +2' }),
    Object.freeze({ id: 'humble_prayer', icon: '✨', name: '경건한 기도', desc: '대가 없음 → HP +12 회복 & 영능/질주 쿨타임 초기화' })
  ]);

  var FLOOR_THEMES = Object.freeze({
    1: Object.freeze({
      floor: 1, code: 'B1F', name: '왕궁 지하 납골당',
      wallTile: TILE.WALL_CRYPT, floorTile: TILE.FLOOR_STONE, hazardTile: null,
      monsterCount: 7, trapCount: 6,
      desc: '바하무트가 갈라놓은 지하 납골당. 가시 함정과 언데드 수비대를 뚫고 납골당 군주를 격파하라.',
      gatekeeper: Object.freeze({
        name: '납골당 군주 (B1F 수호자)', spriteFrame: 10, combatRole: 'GUARDIAN',
        atk: 9, maxHp: 42, maxArmor: 3, xpReward: 55, goldReward: 80,
        telegraphKind: 'CROSS', telegraphInterval: 2, telegraphDamage: 12,
        telegraphName: '망자의 십자 충격파'
      })
    }),
    2: Object.freeze({
      floor: 2, code: 'B2F', name: '침수된 마법 수로',
      wallTile: TILE.WALL_CRYPT, floorTile: TILE.FLOOR_MOSS, hazardTile: TILE.WATER_CHASM,
      monsterCount: 7, trapCount: 6,
      desc: '지하 수로와 저주 룬 함정이 도사리는 마법 수로. 수로 히드라의 산성 장판을 피해 그로기 빈틈을 노려라.',
      gatekeeper: Object.freeze({
        name: '수로 히드라 (B2F 수호자)', spriteFrame: 9, combatRole: 'MYSTIC',
        atk: 11, maxHp: 56, maxArmor: 4, xpReward: 75, goldReward: 100,
        telegraphKind: 'RING3X3', telegraphInterval: 2, telegraphDamage: 14,
        telegraphName: '맹독 산성 분출'
      })
    }),
    3: Object.freeze({
      floor: 3, code: 'B3F', name: '용암 균열 회랑',
      wallTile: TILE.WALL_OBSIDIAN, floorTile: TILE.FLOOR_STONE, hazardTile: TILE.FLOOR_LAVA,
      monsterCount: 8, trapCount: 6,
      desc: '들끓는 용암 균열이 발목을 잡는 지옥 회랑. 질주([F])로 용암과 화염 돌진 장판을 뛰어넘어라.',
      gatekeeper: Object.freeze({
        name: '용암 화염군주 (B3F 수호자)', spriteFrame: 9, combatRole: 'MARTIAL',
        atk: 13, maxHp: 72, maxArmor: 5, xpReward: 95, goldReward: 120,
        telegraphKind: 'LINE', telegraphInterval: 2, telegraphDamage: 16,
        telegraphName: '작열하는 화염 돌진'
      })
    }),
    4: Object.freeze({
      floor: 4, code: 'B4F', name: '심연의 성채',
      wallTile: TILE.WALL_OBSIDIAN, floorTile: TILE.FLOOR_DEBRIS, hazardTile: TILE.FLOOR_LAVA,
      monsterCount: 8, trapCount: 7,
      desc: '최하층 직전의 금지된 성채. 암시장과 제단에서 빌드를 완성하고 심연의 대심판관을 넘으라.',
      gatekeeper: Object.freeze({
        name: '심연의 대심판관 (B4F 수호자)', spriteFrame: 10, combatRole: 'AGILE',
        atk: 15, maxHp: 88, maxArmor: 6, xpReward: 120, goldReward: 150,
        telegraphKind: 'STAR', telegraphInterval: 2, telegraphDamage: 18,
        telegraphName: '심연의 별빛 참격'
      })
    }),
    5: Object.freeze({
      floor: 5, code: 'B5F', name: '어비스 드래곤의 둥지',
      wallTile: TILE.WALL_OBSIDIAN, floorTile: TILE.FLOOR_LAIR, hazardTile: TILE.FLOOR_LAVA,
      monsterCount: 0, trapCount: 0, isBossFloor: true,
      desc: '🐉 최하층 결전장! 예고된 장판을 피하면 드래곤이 1턴 그로기(반격 불가 + 피해 +50%) 상태가 됩니다!',
      boss: Object.freeze({
        id: 'abyss_dragon_boss', name: '심연의 지배자 어비스 드래곤',
        abyssFrame: 3, spriteFrame: 11, combatRole: 'MARTIAL',
        atk: 15, maxHp: 170, maxArmor: 7,
        phase2Ratio: 0.5, phase2AtkBonus: 3,
        breathDamage: 18, tailDamage: 15, meteorDamage: 19
      })
    })
  });

  var MONSTER_TEMPLATES = Object.freeze([
    Object.freeze({ kind: 'SKELETON', name: '납골당 해골병', spriteFrame: 8, combatRole: 'MARTIAL', atkBase: 5, hpBase: 17, armorBase: 1, xp: 20, gold: 24 }),
    Object.freeze({ kind: 'STALKER', name: '심연 암살자', spriteFrame: 8, combatRole: 'AGILE', atkBase: 6, hpBase: 15, armorBase: 1, keywords: ['FIRST_STRIKE'], xp: 22, gold: 28 }),
    Object.freeze({ kind: 'ACOLYTE', name: '저주 사제', spriteFrame: 10, combatRole: 'MYSTIC', atkBase: 6, hpBase: 18, armorBase: 1, keywords: ['PIERCE'], xp: 24, gold: 28 }),
    Object.freeze({ kind: 'GOLEM', name: '흑요석 파수꾼', spriteFrame: 9, combatRole: 'GUARDIAN', atkBase: 5, hpBase: 24, armorBase: 3, xp: 26, gold: 32 }),
    Object.freeze({ kind: 'BRUTE', name: '심연 파괴자', spriteFrame: 9, combatRole: 'MARTIAL', atkBase: 7, hpBase: 21, armorBase: 2, keywords: ['LIFESTEAL'], xp: 28, gold: 34 })
  ]);

  function getHeroById(id) {
    for (var i = 0; i < ABYSS_HEROES.length; i++) {
      if (ABYSS_HEROES[i].id === id) return ABYSS_HEROES[i];
    }
    return ABYSS_HEROES[0];
  }

  function getFloorTheme(floor) {
    return FLOOR_THEMES[floor] || FLOOR_THEMES[1];
  }

  function getRelicById(id) {
    if (id === OVERFLOW_BLESSING.id) return OVERFLOW_BLESSING;
    for (var i = 0; i < ABYSS_RELICS.length; i++) {
      if (ABYSS_RELICS[i].id === id) return ABYSS_RELICS[i];
    }
    return null;
  }

  function getRelicByGimmick(gimmickKey) {
    for (var i = 0; i < ABYSS_RELICS.length; i++) {
      if (ABYSS_RELICS[i].gimmick === gimmickKey) return ABYSS_RELICS[i];
    }
    return null;
  }

  function getRelicLevelSpec(relicOrId, level) {
    var rel = (typeof relicOrId === 'string') ? getRelicById(relicOrId) : relicOrId;
    if (!rel) return null;
    var lvls = Array.isArray(rel.levels) ? rel.levels : null;
    if (!lvls || lvls.length === 0) return rel;
    var idx = Math.max(0, Math.min(lvls.length - 1, (Number(level) || 1) - 1));
    return lvls[idx];
  }

  return Object.freeze({
    MAP_WIDTH: MAP_WIDTH,
    MAP_HEIGHT: MAP_HEIGHT,
    MAX_GIMMICK_SLOTS: MAX_GIMMICK_SLOTS,
    SHOP_REROLL_COST: SHOP_REROLL_COST,
    SHOP_POTION_COST: SHOP_POTION_COST,
    TIER_RULES: TIER_RULES,
    OVERFLOW_BLESSING: OVERFLOW_BLESSING,
    TILE: TILE,
    TILE_META: TILE_META,
    PROLOGUE_SLIDES: PROLOGUE_SLIDES,
    ABYSS_HEROES: ABYSS_HEROES,
    ABYSS_RELICS: ABYSS_RELICS,
    MERCHANT_ITEMS: MERCHANT_ITEMS,
    ALTAR_CHOICES: ALTAR_CHOICES,
    FLOOR_THEMES: FLOOR_THEMES,
    MONSTER_TEMPLATES: MONSTER_TEMPLATES,
    getHeroById: getHeroById,
    getFloorTheme: getFloorTheme,
    getRelicById: getRelicById,
    getRelicByGimmick: getRelicByGimmick,
    getRelicLevelSpec: getRelicLevelSpec
  });
});
