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
    11: Object.freeze({ id: 11, key: 'MERCHANT_CAMP', name: '지하 암시장 상인', passable: true, desc: '골드로 무기·갑옷·물약·체력 각인을 구매할 수 있습니다.' }),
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

  // 9 Visually Distinct Active-Gimmick Abyss Relics (3-choice on Gatekeeper kill — every pick transforms your hero visually & tactically!)
  var ABYSS_RELICS = Object.freeze([
    // ★ 전설 (LEGENDARY — Gold)
    Object.freeze({
      id: 'rel_lightning', icon: '⚡', name: '천둥군주의 왕관', tier: 'legendary', badge: '★ 전설',
      artAtlas: 'spritesheet_ext_clean', artFrame: 15, gimmick: 'LIGHTNING', auraColor: 0xfacc15,
      flavor: '착용자의 머리 위로 심연의 뇌운이 따라다닌다.',
      visualTag: '⚡ 매 2턴 하늘 낙뢰 자동 강타 (피해 10)',
      desc: '매 2턴마다 시야 4칸 적에게 하늘 낙뢰(관통 10) 자동 강타 · 공격력 +2',
      atk: 2, maxHp: 4
    }),
    Object.freeze({
      id: 'rel_inferno', icon: '🔥', name: '용염의 심장', tier: 'legendary', badge: '★ 전설',
      artAtlas: 'spritesheet_ext_clean', artFrame: 13, gimmick: 'INFERNO', auraColor: 0xf97316,
      flavor: '검을 휘두를 때마다 용의 숨결이 주변을 불태운다.',
      visualTag: '🔥 매 타격 주변 3×3 용염 폭발 (피해 7)',
      desc: '공격할 때마다 대상 및 인접 모든 적에게 용염 폭발(피해 7) · 공격력 +3',
      atk: 3, maxHp: 6
    }),
    Object.freeze({
      id: 'rel_orbit_blades', icon: '⚔️', name: '궤도 성검진', tier: 'legendary', badge: '★ 전설',
      artAtlas: 'spritesheet_ext_clean', artFrame: 12, gimmick: 'ORBIT_BLADES', auraColor: 0xfde047,
      flavor: '황금빛 검날이 주인을 호위하며 끊임없이 공전한다.',
      visualTag: '⚔️ 황금 검날 상시 공전 · 매턴 인접 적 6 자동 베기',
      desc: '매 턴 종료 시 주변 1칸 모든 적을 황금 검날로 자동 참격(피해 6) · 최대 방어 +2',
      maxArmor: 2, atk: 1
    }),
    // ◆ 영웅 (EPIC — Purple)
    Object.freeze({
      id: 'rel_vamp_bats', icon: '🩸', name: '진홍 박쥐 군주', tier: 'epic', badge: '◆ 영웅',
      artAtlas: 'spritesheet_ext_clean', artFrame: 14, gimmick: 'VAMP_BATS', auraColor: 0xe11d48,
      flavor: '공격할 때마다 진홍 박쥐 떼가 적의 피를 빨아온다.',
      visualTag: '🦇 매 타격 박쥐 떼 출격 (+4 피해 · +4 흡혈)',
      desc: '영구 『흡혈』 · 매 공격마다 박쥐 떼 추가 타격(피해 4 & HP +4 흡수) · 최대 HP +8',
      maxHp: 8, keyword: 'LIFESTEAL'
    }),
    Object.freeze({
      id: 'rel_void_chain', icon: '🔱', name: '공허 연쇄 창', tier: 'epic', badge: '◆ 영웅',
      artAtlas: 'spritesheet_ext_clean', artFrame: 6, gimmick: 'VOID_CHAIN', auraColor: 0xc084fc,
      flavor: '쓰러진 적의 영혼이 보라빛 번개가 되어 다음 적을 꿰뚫는다.',
      visualTag: '🔱 적 처치 시 3칸 내 다른 적에게 연쇄 번개(피해 12)',
      desc: '영구 『관통』 · 적 처치 시 3칸 내 다른 적에게 보라 공허 번개(피해 12) 연쇄 · 공 +2',
      atk: 2, keyword: 'PIERCE'
    }),
    Object.freeze({
      id: 'rel_frost_nova', icon: '❄️', name: '서리 수호 결계', tier: 'epic', badge: '◆ 영웅',
      artAtlas: 'spritesheet_ext_clean', artFrame: 11, gimmick: 'FROST_NOVA', auraColor: 0x38bdf8,
      flavor: '적의 일격이 닿는 순간 사방이 얼어붙는다.',
      visualTag: '❄️ 피격 시 2칸 서리 폭발 (피해 5 · 적 공-4 빙결)',
      desc: '영구 『보호막』 · 피격 시 주변 2칸 서리 파동(피해 5 & 2턴 공-4 약화) · 최대 방어 +3',
      maxArmor: 3, keyword: 'DIVINE_SHIELD', passiveArmorRegen: 1
    }),
    Object.freeze({
      id: 'rel_shadow_dash', icon: '💨', name: '그림자 분신 망토', tier: 'epic', badge: '◆ 영웅',
      artAtlas: 'spritesheet_ext_clean', artFrame: 8, gimmick: 'SHADOW_DASH', auraColor: 0xa855f7,
      flavor: '질주한 자리에 분신이 남아 주변 적을 베어낸다.',
      visualTag: '💨 질주([F]) 쿨 -1 · 착지 시 주변 1칸 그림자 베기(피해 10)',
      desc: '영구 『선제타격』 · 질주 쿨타임 -1 · 질주 착지 시 인접 적에게 그림자 베기(피해 10)',
      keyword: 'FIRST_STRIKE', dashCdReduce: 1, atk: 1
    }),
    // ● 희귀 (RARE — Blue)
    Object.freeze({
      id: 'rel_holy_grail', icon: '🏆', name: '성녀의 재생 성배', tier: 'rare', badge: '● 희귀',
      artAtlas: 'spritesheet_ext_clean', artFrame: 5, gimmick: 'HOLY_GRAIL', auraColor: 0x34d399,
      flavor: '성배에서 황금빛 치유 파동이 주기적으로 솟아난다.',
      visualTag: '✨ 매 3턴 자동 성광 치유 파동 (+5♥ +2🛡)',
      desc: '매 3턴마다 자동으로 HP +5 · 방어 +2 성광 파동 발동 · 물약/휴식 회복 +6 · 최대 HP +8',
      maxHp: 8, healBonus: 6
    }),
    Object.freeze({
      id: 'rel_trap_bomb', icon: '🔧', name: '심연 폭파 해체기', tier: 'rare', badge: '● 희귀',
      artAtlas: 'spritesheet_clean', artFrame: 15, gimmick: 'TRAP_BOMB', auraColor: 0x38bdf8,
      flavor: '지하의 함정과 용암을 역이용해 적에게 되돌려 쏜다.',
      visualTag: '💣 함정·용암 면역 · 해체 시 +30G & 적에게 폭탄 발사(피해 10)',
      desc: '모든 함정·용암 면역 · 함정 해체 시 +30G & 3칸 내 적에게 역폭파(피해 10) · 공 +2',
      trapImmune: true, atk: 2, powerCdReduce: 1
    })
  ]);

  var MERCHANT_ITEMS = Object.freeze([
    Object.freeze({ id: 'buy_weapon', icon: '⚔️', name: '심연 단조 검', cost: 60, desc: '영구 공격력 +3', atk: 3 }),
    Object.freeze({ id: 'buy_armor', icon: '🛡️', name: '흑요석 판금', cost: 55, desc: '최대 방어도 +2 & 즉시 풀충전', maxArmor: 2 }),
    Object.freeze({ id: 'buy_vitality', icon: '❤️', name: '심연 활력 각인', cost: 50, desc: '최대 HP +10 & HP +10 즉시 회복', maxHp: 10, heal: 10 }),
    Object.freeze({ id: 'buy_potion', icon: '🧪', name: '치유 물약', cost: 30, desc: '물약 +1개 보충 (최대 5개)', potions: 1 })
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

  return Object.freeze({
    MAP_WIDTH: MAP_WIDTH,
    MAP_HEIGHT: MAP_HEIGHT,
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
    getFloorTheme: getFloorTheme
  });
});
