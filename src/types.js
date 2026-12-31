/**
 * Other Heroes (그 외의 영웅들) — Core Type & Balance Contract (`src/types.js`)
 * Single Source of Truth shared across Pure Engine (`src/engine.js`),
 * Phaser 3 Scene/HUD (`src/scene.js`, `src/ui.js`, `src/audio.js`), and QA (`tests/`).
 *
 * Zero-CORS UMD Module: Compatible with Node.js (`module.exports`) and Browser (`window.OtherHeroesTypes`).
 * DO NOT use ES Module `import` / `export` syntax.
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesTypes = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesTypes = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  // ============================================================================
  // 0. SHARED STAGE 1 / STAGE 2 MODE CONTRACT
  // ============================================================================

  var GAME_MODES = Object.freeze({
    CONTINENT: 'CONTINENT',
    ABYSS_DUNGEON: 'ABYSS_DUNGEON',
    CASTLE_NOSFERATU: 'CASTLE_NOSFERATU'
  });

  var CASTLE_SPRITE_FRAMES = Object.freeze({
    VAMPIRE_HUNTER: 0,
    BLOOD_GARGOYLE: 1,
    CRIMSON_KNIGHT: 2,
    BLOOD_THRALL: 3
  });

  var CASTLE_TILESET_FRAMES = Object.freeze({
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

  var STAGE3_CONTRACT = Object.freeze({
    mode: GAME_MODES.CASTLE_NOSFERATU,
    mapWidth: 64,
    mapHeight: 64,
    maxTurns: 340,
    totalHeroes: 12,
    archetypes: Object.freeze(['STRIKE', 'RANGED', 'SURVIVAL', 'TRACK']),
    buildsPerArchetype: 2,
    maxBuildTier: 5,
    maxCommonRelicSlots: 3,
    maxCommonRelicLevel: 3,
    goldFreeProgression: true,
    castleTilesetTextureKey: 'castle_tileset',
    castleTilesetFrames: CASTLE_TILESET_FRAMES,
    castleSpriteTextureKey: 'castle_sprites',
    castleSpriteFrames: CASTLE_SPRITE_FRAMES
  });

  var ABYSS_SPRITE_FRAMES = Object.freeze({
    SERAPHINA: 0,
    PHANTOM_KNIGHT: 1,
    ABYSS_WITCH: 2,
    ABYSS_DRAGON: 3
  });

  var ABYSS_TILESET_FRAMES = Object.freeze({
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

  var STAGE2_CONTRACT = Object.freeze({
    mode: GAME_MODES.ABYSS_DUNGEON,
    variant: 'SOLO_HARDCORE',
    mapWidth: 24,
    mapHeight: 24,
    floors: 5,
    partySize: 1,
    requiredFields: Object.freeze([
      'mode', 'variant', 'status', 'seed', 'turn', 'floor', 'width', 'height', 'grid',
      'heroes', 'monsters', 'cityStates', 'worldRelics', 'playerId',
      'stairsSealed', 'stairsPos', 'collectedRelics',
      'pendingRelicChoices', 'pendingAltarEvent', 'pendingMerchantEvent',
      'telegraphs', 'bossPhase', 'autoExploreStopReason',
      'lastCombatResult', 'lastAbyssFx', 'broadcasts', 'stats', 'winner'
    ]),
    abyssTilesetTextureKey: 'abyss_tileset',
    abyssTilesetFrames: ABYSS_TILESET_FRAMES,
    abyssSpriteTextureKey: 'abyss_sprites',
    abyssSpriteFrames: ABYSS_SPRITE_FRAMES
  });

  // ============================================================================
  // 1. WORLD, FOG OF WAR & DIRECTION CONSTANTS
  // ============================================================================

  var WORLD_CONFIG = Object.freeze({
    continentName: '아르카디아 (Arkadia)',
    width: 36,
    height: 36,
    maxTurns: 360,
    totalHeroes: 8,
    playerCount: 1,
    aiRivalCount: 7,
    defaultVisionRadius: 4,
    forestStealthVisionPenalty: 1,
    minHeroSpawnDistance: 13,
    earlyGrowthPhaseTurns: 22,
    minCityDistance: 8,
    minBossDistance: 10,
    dashConfig: Object.freeze({
      cooldown: 4,
      baseRange: 2,
      pursuitRange: 3,
      ruinsCooldownBonus: 1
    }),
    poiCounts: Object.freeze({
      cityStates: 5,
      bossDungeons: 3,
      initialSpiritAltars: 1,
      scheduledSpiritDescents: 3,
      treasureShrines: 10,
      banditCamps: 12,
      healingSprings: 6
    }),
    wildMonsterConfig: Object.freeze({
      initialCount: 20,
      maxWildMonsters: 22,
      respawnIntervalTurns: 10,
      respawnBatchCount: 4,
      minDistanceFromHeroSpawn: 3,
      midGameScalingTurn: 45
    }),
    healingSpringConfig: Object.freeze({
      healMaxHpPercent: 0.65,
      cooldownTurns: 10
    }),
    autoExploreConfig: Object.freeze({
      lowHpStopRatio: 0.28,
      stepDelayMs: 120
    })
  });

  var FOG_STATES = Object.freeze({
    UNEXPLORED: 0,
    EXPLORED: 1,
    VISIBLE: 2
  });

  var DIRECTIONS = Object.freeze({
    UP: Object.freeze({ key: 'UP', dx: 0, dy: -1 }),
    DOWN: Object.freeze({ key: 'DOWN', dx: 0, dy: 1 }),
    LEFT: Object.freeze({ key: 'LEFT', dx: -1, dy: 0 }),
    RIGHT: Object.freeze({ key: 'RIGHT', dx: 1, dy: 0 })
  });

  var CARDINAL_DIRS = Object.freeze([
    DIRECTIONS.UP,
    DIRECTIONS.DOWN,
    DIRECTIONS.LEFT,
    DIRECTIONS.RIGHT
  ]);

  // ============================================================================
  // 2. 16-BIT PNG ATLAS INDICES (`tileset_clean` 0..15 & `spritesheet_clean` 0..15)
  // ============================================================================

  var TILE_TYPES = Object.freeze({
    PLAINS: 0,
    FOREST: 1,
    MOUNTAIN: 2,
    WASTELAND: 3,
    WATER: 4,
    RUINS: 5,
    SHRINE: 6,
    HEALING_SPRING: 7,
    CITY_MILITARY: 8,
    CITY_COMMERCE: 9,
    CITY_MAGIC: 10,
    CITY_FAITH: 11,
    CITY_INDUSTRY: 12,
    BANDIT_CAMP: 13,
    BOSS_DUNGEON: 14,
    RUINED_CITY: 15
  });

  var TILE_METADATA = Object.freeze({
    0: Object.freeze({ id: 0, key: 'PLAINS', name: '푸른 초원', passable: true, restHeal: 3, stealthPenalty: 0 }),
    1: Object.freeze({ id: 1, key: 'FOREST', name: '에메랄드 숲', passable: true, restHeal: 3, stealthPenalty: 1 }),
    2: Object.freeze({ id: 2, key: 'MOUNTAIN', name: '험준한 설산', passable: false, restHeal: 0, stealthPenalty: 0 }),
    3: Object.freeze({ id: 3, key: 'WASTELAND', name: '화산 황무지', passable: true, restHeal: 2, stealthPenalty: 0 }),
    4: Object.freeze({ id: 4, key: 'WATER', name: '깊은 바다/강', passable: false, restHeal: 0, stealthPenalty: 0 }),
    5: Object.freeze({ id: 5, key: 'RUINS', name: '고대 폐허 바닥', passable: true, restHeal: 3, stealthPenalty: 0 }),
    6: Object.freeze({ id: 6, key: 'SHRINE', name: '황금 보물 유적', passable: true, restHeal: 3, stealthPenalty: 0 }),
    7: Object.freeze({ id: 7, key: 'HEALING_SPRING', name: '치유의 샘', passable: true, restHeal: 5, stealthPenalty: 0 }),
    8: Object.freeze({ id: 8, key: 'CITY_MILITARY', name: '군사 도시국가 성채', passable: true, restHeal: 5, stealthPenalty: 0 }),
    9: Object.freeze({ id: 9, key: 'CITY_COMMERCE', name: '상업 도시국가 항구', passable: true, restHeal: 5, stealthPenalty: 0 }),
    10: Object.freeze({ id: 10, key: 'CITY_MAGIC', name: '마법 도시국가 비전탑', passable: true, restHeal: 5, stealthPenalty: 0 }),
    11: Object.freeze({ id: 11, key: 'CITY_FAITH', name: '신앙 도시국가 황금신전', passable: true, restHeal: 5, stealthPenalty: 0 }),
    12: Object.freeze({ id: 12, key: 'CITY_INDUSTRY', name: '공업 도시국가 대장간', passable: true, restHeal: 5, stealthPenalty: 0 }),
    13: Object.freeze({ id: 13, key: 'BANDIT_CAMP', name: '야만인 야영지', passable: true, restHeal: 3, stealthPenalty: 0 }),
    14: Object.freeze({ id: 14, key: 'BOSS_DUNGEON', name: '고대 보스 던전', passable: true, restHeal: 3, stealthPenalty: 0 }),
    15: Object.freeze({ id: 15, key: 'RUINED_CITY', name: '불타는 폐허 도시', passable: true, restHeal: 2, stealthPenalty: 0 })
  });

  var SPRITE_FRAMES = Object.freeze({
    HERO_PALADIN: 0,
    HERO_BERSERKER: 1,
    HERO_ROGUE: 2,
    HERO_ARCHMAGE: 3,
    HERO_RANGER: 4,
    HERO_DIPLOMAT: 5,
    HERO_DARK_KNIGHT: 6,
    HERO_ALCHEMIST: 7,
    MONSTER_GOBLIN: 8,
    MONSTER_ORC: 9,
    MONSTER_GUARD: 10,
    MONSTER_DRAGON: 11,
    RELIC_CROWN: 12,
    RELIC_SWORD: 13,
    BOUNTY_SKULL: 14,
    LOOT_BAG: 15
  });

  /**
   * Extended 4x4 16-Bit AI Sprite Atlas (`spritesheet_ext_clean`, 0..15)
   * Dedicated Bosses, Sacred Relics, Distinct Gear Icons & Pixel Combat VFX!
   */
  var SPRITE_EXT_FRAMES = Object.freeze({
    BOSS_BAHAMUT: 0,
    BOSS_NOSFERATU: 1,
    BOSS_VAULT_TITAN: 2,
    ALTAR_BLOOD_CASTLE: 3,
    RELIC_PENTAGON: 4,
    RELIC_CRIMSON_GRAIL: 5,
    RELIC_VOID_SPEAR: 6,
    RELIC_TITAN_ORB: 7,
    GEAR_WEAPON_COMMON: 8,
    GEAR_SHIELD_ARMOR: 9,
    GEAR_HALBERD_RARE: 10,
    GEAR_WARPLATE_EPIC: 11,
    VFX_PIXEL_SLASH: 12,
    VFX_DRAGON_FIRE: 13,
    VFX_BLOOD_BATS: 14,
    VFX_DRAGON_CREST: 15
  });

  // ============================================================================
  // 3. LEVELING PROGRESSION (`Lv.1 ~ Lv.10`), ROLES, AFFINITY & KEYWORDS
  // ============================================================================

  var PROGRESSION = Object.freeze({
    minLevel: 1,
    maxLevel: 10,
    xpThresholds: Object.freeze([0, 30, 75, 140, 230, 350, 505, 700, 940, 1240]),
    xpToNext: Object.freeze([30, 45, 65, 90, 120, 155, 195, 240, 300, 0]),
    perLevelGains: Object.freeze({
      atk: 1,
      maxHp: 4,
      healOnLevelUp: 3,
      armorBonusLevels: Object.freeze([4, 7, 10]),
      armorPerBonusLevel: 1
    }),
    potions: Object.freeze({
      startPotions: 1,
      maxPotions: 3,
      healAmount: 8,
      shopPrice: 35
    })
  });

  var COMBAT_ROLES = Object.freeze({
    MARTIAL: 'MARTIAL',     // 무투 (광전사, 암흑기사) -> AGILE에 우위
    AGILE: 'AGILE',         // 기교 (그림자 도적, 정찰가) -> MYSTIC에 우위
    MYSTIC: 'MYSTIC',       // 비전 (대마도사, 연금술사) -> GUARDIAN에 우위
    GUARDIAN: 'GUARDIAN'    // 수호 (성기사, 외교관) -> MARTIAL에 우위
  });

  var COMBAT_ROLE_LABELS = Object.freeze({
    MARTIAL: '무투',
    AGILE: '기교',
    MYSTIC: '비전',
    GUARDIAN: '수호'
  });

  /**
   * 4-Way Combat Affinity Ring:
   * MARTIAL > AGILE > MYSTIC > GUARDIAN > MARTIAL
   */
  var CLASS_AFFINITY = Object.freeze({
    MARTIAL: 'AGILE',
    AGILE: 'MYSTIC',
    MYSTIC: 'GUARDIAN',
    GUARDIAN: 'MARTIAL'
  });

  var AFFINITY_BONUS = Object.freeze({
    bonusAtk: 2,
    ignoreArmor: 2
  });

  var KEYWORDS = Object.freeze({
    FIRST_STRIKE: 'FIRST_STRIKE',
    DIVINE_SHIELD: 'DIVINE_SHIELD',
    LIFESTEAL: 'LIFESTEAL',
    PIERCE: 'PIERCE'
  });

  var KEYWORD_LABELS = Object.freeze({
    FIRST_STRIKE: '선제타격',
    DIVINE_SHIELD: '보호막',
    LIFESTEAL: '흡혈',
    PIERCE: '관통'
  });

  var COMBAT_RULES = Object.freeze({
    mode: '1V1_SINGLE_CLASH_PER_TURN',
    forbidMinionSwarms: true,
    armorRefillsEveryTurn: false,
    armorRecoveryDelayTurns: 3,
    armorRecoveryPerTurn: 2,
    maxArmorCap: 16,
    gearBonusCaps: Object.freeze({
      atk: 10,
      maxArmor: 4,
      maxHp: 20
    }),
    heroKillLootRules: Object.freeze({
      transferAllStandardGear: true,
      goldStealRatio: 0.5,
      claimFullNotorietyBounty: true,
      spiritRelicLootChance: 0.5,
      spiritRelicVanishChance: 0.5,
      baseKillXp: 60,
      perVictimLevelKillXp: 20
    })
  });

  var RELIC_CATCHUP_CONFIG = Object.freeze({
    firstGap: 2,
    firstAtk: 2,
    firstMaxHp: 6,
    strongGap: 4,
    strongAtk: 3,
    strongMaxHp: 10
  });

  var AI_PERSONALITIES = Object.freeze({
    AGGRESSIVE: 'AGGRESSIVE',
    DIPLOMAT: 'DIPLOMAT',
    EXPLORER: 'EXPLORER',
    OPPORTUNIST: 'OPPORTUNIST'
  });

  var AI_PERSONALITY_LABELS = Object.freeze({
    AGGRESSIVE: '호전적 정복자',
    DIPLOMAT: '신중한 외교관',
    EXPLORER: '유물 개척가',
    OPPORTUNIST: '교활한 기회주의자'
  });

  // ============================================================================
  // 4. 8 HERO ROSTER (`HERO_CLASSES`) — 1 Player + 7 Autonomous AI Rivals
  // ============================================================================

  var HERO_CLASSES = Object.freeze([
    Object.freeze({
      id: 'paladin',
      name: '레온하르트',
      title: '백은의 방패',
      fullName: '백은의 방패 레온하르트',
      className: '성기사',
      spriteFrame: SPRITE_FRAMES.HERO_PALADIN,
      combatRole: COMBAT_ROLES.GUARDIAN,
      baseAtk: 4,
      baseMaxArmor: 2,
      baseMaxHp: 25,
      startGold: 30,
      visionRadius: 4,
      aiPersonality: AI_PERSONALITIES.DIPLOMAT,
      preferredVictory: 'DIPLOMATIC',
      heroPower: Object.freeze({
        id: 'divine_aegis',
        name: '신성한 방패',
        cooldown: 4,
        effectType: 'SHIELD_AND_HEAL',
        heal: 3,
        grantShield: true,
        tempAtk: 2,
        tempKeywords: Object.freeze([KEYWORDS.PIERCE]),
        buffDurationTurns: 3,
        description: '자신에게 보호막(1회 피해 무효)을 부여하고 체력 +3 회복, 다음 교전 공격력 +2 및 관통을 얻습니다.'
      }),
      quote: '약탈자가 아니라면 검을 거두시오. 질서를 지키는 자에겐 언제든 길을 열어두겠소.'
    }),
    Object.freeze({
      id: 'berserker',
      name: '카르간',
      title: '선혈의 도끼',
      fullName: '선혈의 도끼 카르간',
      className: '광전사',
      spriteFrame: SPRITE_FRAMES.HERO_BERSERKER,
      combatRole: COMBAT_ROLES.MARTIAL,
      baseAtk: 5,
      baseMaxArmor: 2,
      baseMaxHp: 26,
      startGold: 20,
      visionRadius: 4,
      aiPersonality: AI_PERSONALITIES.AGGRESSIVE,
      preferredVictory: 'DOMINATION',
      heroPower: Object.freeze({
        id: 'blood_rage',
        name: '피의 격노',
        cooldown: 3,
        effectType: 'SELF_COST_BUFF',
        hpCost: 1,
        tempAtk: 5,
        killHeal: 5,
        tempKeywords: Object.freeze([KEYWORDS.PIERCE]),
        buffDurationTurns: 3,
        description: '체력을 1 소모(최소 1 유지)하고 다음 1회 교전에서 공격력 +5 및 관통을 얻으며, 적 처치 시 체력을 +5 회복합니다.'
      }),
      quote: '하! 네놈 가방에서 영물 냄새가 진동하는군. 비켜라, 아니면 여기서 끝장을 보던가!'
    }),
    Object.freeze({
      id: 'rogue',
      name: '닉스',
      title: '밤안개의 그림자',
      fullName: '밤안개의 닉스',
      className: '그림자 도적',
      spriteFrame: SPRITE_FRAMES.HERO_ROGUE,
      combatRole: COMBAT_ROLES.AGILE,
      baseAtk: 6,
      baseMaxArmor: 1,
      baseMaxHp: 23,
      startGold: 45,
      visionRadius: 4,
      aiPersonality: AI_PERSONALITIES.OPPORTUNIST,
      preferredVictory: 'DOMINATION',
      heroPower: Object.freeze({
        id: 'shadow_ambush',
        name: '기습 일격',
        cooldown: 3,
        effectType: 'AMBUSH_BUFF',
        tempAtk: 2,
        tempKeywords: Object.freeze([KEYWORDS.FIRST_STRIKE]),
        killBonusGold: 30,
        buffDurationTurns: 3,
        description: '다음 1회 교전에 선제타격과 공격력 +2를 얻고, 적 처치 시 +30G를 추가 강탈합니다.'
      }),
      quote: '긴장 풀라고, 친구. 지금은 네 등 뒤에 칼 꽂을 생각 없으니까… 짭짤한 거래 어때?'
    }),
    Object.freeze({
      id: 'archmage',
      name: '이졸데',
      title: '별읽는 마도사',
      fullName: '별읽는 이졸데',
      className: '대마도사',
      spriteFrame: SPRITE_FRAMES.HERO_ARCHMAGE,
      combatRole: COMBAT_ROLES.MYSTIC,
      baseAtk: 4,
      baseMaxArmor: 1,
      baseMaxHp: 21,
      startGold: 35,
      visionRadius: 4,
      aiPersonality: AI_PERSONALITIES.EXPLORER,
      preferredVictory: 'FEAT',
      heroPower: Object.freeze({
        id: 'arcane_bolt',
        name: '비전 화살',
        cooldown: 5,
        effectType: 'RANGED_ARCANE_STRIKE',
        range: 3,
        baseFixedDamage: 3,
        perLevelDamage: 1,
        ignoreArmor: 1,
        description: '거리 3칸 내 적 1명에게 반격 없이 즉시 (3 + 레벨) 고정 마법 피해(방어력 1 무시)를 입힙니다.'
      }),
      quote: '별들의 궤적이 이미 아르카디아의 주인을 가리키고 있어요. 제 연구를 방해하지 마세요.'
    }),
    Object.freeze({
      id: 'ranger',
      name: '실반',
      title: '바람추적자',
      fullName: '바람추적자 실반',
      className: '정찰가',
      spriteFrame: SPRITE_FRAMES.HERO_RANGER,
      combatRole: COMBAT_ROLES.AGILE,
      baseAtk: 4,
      baseMaxArmor: 1,
      baseMaxHp: 22,
      startGold: 30,
      visionRadius: 5,
      aiPersonality: AI_PERSONALITIES.EXPLORER,
      preferredVictory: 'FEAT',
      heroPower: Object.freeze({
        id: 'hawk_eye',
        name: '매의 눈',
        cooldown: 4,
        effectType: 'REVEAL_AND_SNIPE',
        revealRadius: 8,
        tempAtk: 3,
        tempKeywords: Object.freeze([KEYWORDS.FIRST_STRIKE]),
        buffDurationTurns: 3,
        relicStridePassive: true,
        description: '반경 8칸 안개를 영구 제거하고 최근접 영물/보물 위치를 탐지하며, 다음 교전 선제타격·공격력 +3을 얻습니다. [패시브] 영물 추적 시 이동속도 +1(2칸 이동).'
      }),
      quote: '북쪽 화산 지대는 내가 이미 훑어봤소. 지도를 나눌 뜻이 있다면 얘기를 들어보지.'
    }),
    Object.freeze({
      id: 'diplomat',
      name: '발렌틴 경',
      title: '황금혀의 귀공자',
      fullName: '황금혀 발렌틴 경',
      className: '외교관',
      spriteFrame: SPRITE_FRAMES.HERO_DIPLOMAT,
      combatRole: COMBAT_ROLES.GUARDIAN,
      baseAtk: 3,
      baseMaxArmor: 2,
      baseMaxHp: 20,
      startGold: 65,
      visionRadius: 4,
      aiPersonality: AI_PERSONALITIES.DIPLOMAT,
      preferredVictory: 'DIPLOMATIC',
      heroPower: Object.freeze({
        id: 'royal_decree',
        name: '왕실 칙령',
        cooldown: 5,
        effectType: 'DIPLOMATIC_EDICT',
        favorGain: 25,
        heal: 2,
        discountRatio: 0.3,
        discountTurns: 5,
        description: '인접 또는 가장 가까운 탐사 도시국가의 우호도를 +25 올리고, 체력 +2 회복 및 5턴간 상점/헌납 30% 할인을 받습니다.'
      }),
      quote: '칼부림은 야만인들의 방식이지요. 다섯 도시의 지지를 얻는 자가 곧 아르카디아의 왕입니다.'
    }),
    Object.freeze({
      id: 'dark_knight',
      name: '벨리온',
      title: '심연의 마검',
      fullName: '심연의 검 벨리온',
      className: '암흑기사',
      spriteFrame: SPRITE_FRAMES.HERO_DARK_KNIGHT,
      combatRole: COMBAT_ROLES.MARTIAL,
      baseAtk: 5,
      baseMaxArmor: 2,
      baseMaxHp: 23,
      startGold: 25,
      visionRadius: 4,
      aiPersonality: AI_PERSONALITIES.AGGRESSIVE,
      preferredVictory: 'DOMINATION',
      heroPower: Object.freeze({
        id: 'soul_reap',
        name: '영혼 착취',
        cooldown: 4,
        effectType: 'LIFESTEAL_AND_GROW',
        tempAtk: 2,
        tempKeywords: Object.freeze([KEYWORDS.LIFESTEAL]),
        killPermMaxHp: 2,
        buffDurationTurns: 3,
        description: '다음 1회 교전에 흡혈과 공격력 +2를 부여하며, 적 처치 시 영구 최대 체력이 +2 증가합니다.'
      }),
      quote: '네 영혼도 제법 묵직하군. 내 마검의 그릇을 채우기에 부족함이 없겠어.'
    }),
    Object.freeze({
      id: 'alchemist',
      name: '오르비스',
      title: '만능비약의 연성사',
      fullName: '만능비약의 오르비스',
      className: '연금술사',
      spriteFrame: SPRITE_FRAMES.HERO_ALCHEMIST,
      combatRole: COMBAT_ROLES.MYSTIC,
      baseAtk: 4,
      baseMaxArmor: 1,
      baseMaxHp: 19,
      startGold: 50,
      visionRadius: 4,
      aiPersonality: AI_PERSONALITIES.OPPORTUNIST,
      preferredVictory: 'FEAT',
      heroPower: Object.freeze({
        id: 'golden_elixir',
        name: '황금 비약',
        cooldown: 5,
        effectType: 'TRANSMUTE_ELIXIR',
        heal: 5,
        goldCostForPermAtk: 40,
        permAtkGain: 0.5,
        description: '즉시 체력을 +5 회복하고 방어도 +2를 회복합니다. 보유 골드가 40G 이상이면 40G를 연성해 영구 공격력 +0.5(2회당 +1)를 얻습니다.'
      }),
      quote: '특제 회복약? 영구 근력 비약? 금화만 충분하다면 등가교환은 언제든 환영이라네!'
    })
  ]);

  var HERO_BY_ID = (function () {
    var map = {};
    for (var i = 0; i < HERO_CLASSES.length; i++) {
      map[HERO_CLASSES[i].id] = HERO_CLASSES[i];
    }
    return Object.freeze(map);
  })();

  // ============================================================================
  // 5. CUMULATIVE GEAR CATALOG (`GEAR_CATALOG`) & 8 SPIRIT RELICS (`SPIRIT_RELICS`)
  // ============================================================================

  var GEAR_CATALOG = Object.freeze([
    Object.freeze({ id: 'iron_sword', name: '강철 장검', rarity: 'COMMON', powerScore: 2, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_WEAPON_COMMON, price: 60, atk: 1, maxArmor: 0, maxHp: 0 }),
    Object.freeze({ id: 'oak_buckler', name: '참나무 둥근방패', rarity: 'COMMON', powerScore: 2, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_SHIELD_ARMOR, price: 60, atk: 0, maxArmor: 1, maxHp: 2 }),
    Object.freeze({ id: 'hunter_longbow', name: '사냥꾼의 각궁', rarity: 'COMMON', powerScore: 3, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_WEAPON_COMMON, price: 70, atk: 2, maxArmor: 0, maxHp: 0 }),
    Object.freeze({ id: 'chainmail_vest', name: '강철 사슬갑옷', rarity: 'COMMON', powerScore: 3, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_SHIELD_ARMOR, price: 75, atk: 0, maxArmor: 1, maxHp: 0 }),
    Object.freeze({ id: 'knight_halberd', name: '기사의 미늘창', rarity: 'RARE', powerScore: 5, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_HALBERD_RARE, price: 105, atk: 2, maxArmor: 1, maxHp: 0 }),
    Object.freeze({ id: 'guardian_shield', name: '수호자의 성방패', rarity: 'RARE', powerScore: 5, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_SHIELD_ARMOR, price: 110, atk: 0, maxArmor: 1, maxHp: 4 }),
    Object.freeze({ id: 'blood_greataxe', name: '선혈의 전투도끼', rarity: 'RARE', powerScore: 6, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_HALBERD_RARE, price: 120, atk: 3, maxArmor: 0, maxHp: 0 }),
    Object.freeze({ id: 'mithril_cuirass', name: '미스릴 흉갑', rarity: 'RARE', powerScore: 7, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_WARPLATE_EPIC, price: 130, atk: 1, maxArmor: 2, maxHp: 2 }),
    Object.freeze({ id: 'runed_warplate', name: '룬문자 전신갑주', rarity: 'EPIC', powerScore: 9, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_WARPLATE_EPIC, price: 160, atk: 1, maxArmor: 2, maxHp: 6 }),
    Object.freeze({ id: 'dragonbane_lance', name: '용살자의 성창', rarity: 'EPIC', powerScore: 9, spriteFrame: SPRITE_FRAMES.LOOT_BAG, extFrame: SPRITE_EXT_FRAMES.GEAR_VOID_LANCE !== undefined ? SPRITE_EXT_FRAMES.GEAR_VOID_LANCE : SPRITE_EXT_FRAMES.RELIC_VOID_SPEAR, price: 165, atk: 3, maxArmor: 1, maxHp: 4 })
  ]);

  var GEAR_BY_ID = (function () {
    var map = {};
    for (var i = 0; i < GEAR_CATALOG.length; i++) {
      map[GEAR_CATALOG[i].id] = GEAR_CATALOG[i];
    }
    return Object.freeze(map);
  })();

  var SPIRIT_DESCENT_TURNS = Object.freeze([50, 90, 130]);
  var RELIC_AURA_THRESHOLD = 2;

  var SPIRIT_RELICS = Object.freeze([
    Object.freeze({
      id: 'relic_ignis_fang',
      name: '적룡왕의 심장검 이그니스',
      source: 'BOSS_DUNGEON',
      descentTurn: 0,
      spriteFrame: SPRITE_FRAMES.RELIC_SWORD,
      atk: 6,
      maxArmor: 1,
      maxHp: 6,
      keywords: Object.freeze([KEYWORDS.PIERCE]),
      description: '공격력 +6, 최대 방어도 +1, 최대체력 +6, 관통 부여.'
    }),
    Object.freeze({
      id: 'relic_aegis_crown',
      name: '천공제의 성관 아이기스',
      source: 'BOSS_DUNGEON',
      descentTurn: 0,
      spriteFrame: SPRITE_FRAMES.RELIC_CROWN,
      atk: 4,
      maxArmor: 3,
      maxHp: 8,
      keywords: Object.freeze([KEYWORDS.DIVINE_SHIELD]),
      shieldRefreshTurns: 6,
      description: '공격력 +4, 최대 방어도 +3, 최대체력 +8, 보호막(6턴마다 재충전) 부여.'
    }),
    Object.freeze({
      id: 'relic_abyss_reaver',
      name: '심연포식자 그림리퍼',
      source: 'BOSS_DUNGEON',
      descentTurn: 0,
      spriteFrame: SPRITE_FRAMES.RELIC_SWORD,
      atk: 5,
      maxArmor: 2,
      maxHp: 6,
      keywords: Object.freeze([KEYWORDS.LIFESTEAL]),
      description: '공격력 +5, 최대 방어도 +2, 최대체력 +6, 흡혈 부여.'
    }),
    Object.freeze({
      id: 'relic_storm_blade',
      name: '뇌신검 발키리온',
      source: 'INITIAL_ALTAR',
      descentTurn: 1,
      spriteFrame: SPRITE_FRAMES.RELIC_SWORD,
      atk: 2,
      maxArmor: 1,
      maxHp: 2,
      keywords: Object.freeze([KEYWORDS.FIRST_STRIKE]),
      description: '[초반 제단] 공격력 +2, 최대 방어도 +1, 최대체력 +2, 선제타격 부여.'
    }),
    Object.freeze({
      id: 'relic_titan_regalia',
      name: '거신왕의 금강보주',
      source: 'SCHEDULED_DESCENT',
      descentTurn: 130,
      spriteFrame: SPRITE_FRAMES.RELIC_CROWN,
      extFrame: SPRITE_EXT_FRAMES.RELIC_TITAN_ORB,
      atk: 6,
      maxArmor: 3,
      maxHp: 12,
      keywords: Object.freeze([KEYWORDS.DIVINE_SHIELD]),
      shieldRefreshTurns: 8,
      description: '[130턴 강림] 공격력 +6, 최대 방어도 +3, 최대체력 +12, 보호막(8턴마다 재충전) 부여.'
    }),
    Object.freeze({
      id: 'relic_crimson_grail',
      name: '영생의 선혈성배',
      source: 'SCHEDULED_DESCENT',
      descentTurn: 50,
      spriteFrame: SPRITE_FRAMES.RELIC_CROWN,
      extFrame: SPRITE_EXT_FRAMES.RELIC_CRIMSON_GRAIL,
      atk: 4,
      maxArmor: 2,
      maxHp: 8,
      keywords: Object.freeze([KEYWORDS.LIFESTEAL]),
      description: '[50턴 강림] 공격력 +4, 최대 방어도 +2, 최대체력 +8, 흡혈 부여.'
    }),
    Object.freeze({
      id: 'relic_void_spear',
      name: '차원파괴창 롱기누스',
      source: 'SCHEDULED_DESCENT',
      descentTurn: 90,
      spriteFrame: SPRITE_FRAMES.RELIC_SWORD,
      extFrame: SPRITE_EXT_FRAMES.RELIC_VOID_SPEAR,
      atk: 7,
      maxArmor: 2,
      maxHp: 6,
      keywords: Object.freeze([KEYWORDS.PIERCE, KEYWORDS.FIRST_STRIKE]),
      description: '[90턴 강림] 공격력 +7, 최대 방어도 +2, 최대체력 +6, 관통 및 선제타격 부여.'
    }),
    Object.freeze({
      id: 'relic_sovereign_diadem',
      name: '아르카디아 패왕의 면류관',
      source: 'VAULT_GUARD',
      descentTurn: 0,
      spriteFrame: SPRITE_FRAMES.RELIC_CROWN,
      atk: 6,
      maxArmor: 2,
      maxHp: 10,
      keywords: Object.freeze([KEYWORDS.FIRST_STRIKE, KEYWORDS.LIFESTEAL]),
      description: '[제국 비고 수호] 공격력 +6, 최대 방어도 +2, 최대체력 +10, 선제타격 및 흡혈 부여.'
    })
  ]);

  var PENTAGON_RELIC = Object.freeze({
    id: 'relic_sacred_pentagon',
    name: '오성신기 펜타곤',
    source: 'PENTAGON_FORGE',
    descentTurn: 0,
    spriteFrame: SPRITE_FRAMES.RELIC_CROWN,
    extFrame: SPRITE_EXT_FRAMES.RELIC_PENTAGON,
    atk: 12,
    maxArmor: 5,
    maxHp: 28,
    keywords: Object.freeze([KEYWORDS.FIRST_STRIKE, KEYWORDS.DIVINE_SHIELD, KEYWORDS.LIFESTEAL]),
    shieldRefreshTurns: 5,
    description: '[5대 도시국가 합체 신화 영물] 공격력 +12, 최대 방어도 +5, 최대체력 +28, 완성 시 +2레벨업, 선제타격·보호막(5턴 재생)·흡혈 부여.'
  });

  var SPIRIT_RELIC_BY_ID = (function () {
    var map = {};
    for (var i = 0; i < SPIRIT_RELICS.length; i++) {
      map[SPIRIT_RELICS[i].id] = SPIRIT_RELICS[i];
    }
    map[PENTAGON_RELIC.id] = PENTAGON_RELIC;
    return Object.freeze(map);
  })();

  // ============================================================================
  // 6. MONSTER TEMPLATES (`MONSTER_TEMPLATES`) & CITY-STATES (`CITY_STATES`)
  // ============================================================================

  var MONSTER_TEMPLATES = Object.freeze({
    goblin_scout: Object.freeze({
      id: 'goblin_scout',
      name: '야생 고블린 정찰병',
      tier: 1,
      spriteFrame: SPRITE_FRAMES.MONSTER_GOBLIN,
      category: 'WILD',
      atk: 4,
      maxArmor: 0,
      maxHp: 9,
      keywords: Object.freeze([]),
      goldReward: 18,
      xpReward: 18,
      gearDropChance: 0.15
    }),
    goblin_bandit: Object.freeze({
      id: 'goblin_bandit',
      name: '고블린 도적단 두목',
      tier: 1,
      spriteFrame: SPRITE_FRAMES.MONSTER_GOBLIN,
      category: 'CAMP',
      atk: 5,
      maxArmor: 1,
      maxHp: 13,
      keywords: Object.freeze([]),
      goldReward: 30,
      xpReward: 26,
      gearDropChance: 0.55
    }),
    wild_orc: Object.freeze({
      id: 'wild_orc',
      name: '황무지 오크 약탈병',
      tier: 2,
      spriteFrame: SPRITE_FRAMES.MONSTER_ORC,
      category: 'WILD',
      atk: 7,
      maxArmor: 1,
      maxHp: 18,
      keywords: Object.freeze([]),
      goldReward: 38,
      xpReward: 36,
      gearDropChance: 0.35
    }),
    orc_warlord: Object.freeze({
      id: 'orc_warlord',
      name: '오크 전쟁군주',
      tier: 2,
      spriteFrame: SPRITE_FRAMES.MONSTER_ORC,
      category: 'CAMP',
      atk: 9,
      maxArmor: 2,
      maxHp: 23,
      keywords: Object.freeze([]),
      goldReward: 65,
      xpReward: 50,
      gearDropChance: 0.85
    }),
    guard_captain: Object.freeze({
      id: 'guard_captain',
      name: '도시국가 수비대장',
      tier: 3,
      spriteFrame: SPRITE_FRAMES.MONSTER_GUARD,
      category: 'CITY_GUARD',
      atk: 11,
      maxArmor: 2,
      maxHp: 35,
      keywords: Object.freeze([KEYWORDS.DIVINE_SHIELD]),
      goldReward: 150,
      xpReward: 75,
      gearDropChance: 1.0,
      plunderNotoriety: 180
    }),
    ancient_dragon: Object.freeze({
      id: 'ancient_dragon',
      name: '고대 적룡 월드보스',
      tier: 4,
      spriteFrame: SPRITE_FRAMES.MONSTER_DRAGON,
      category: 'WORLD_BOSS',
      atk: 13,
      maxArmor: 2,
      maxHp: 48,
      keywords: Object.freeze([KEYWORDS.PIERCE]),
      goldReward: 200,
      xpReward: 120,
      gearDropChance: 1.0,
      dropsBossSpiritRelic: true
    }),
    raid_bahamut: Object.freeze({
      id: 'raid_bahamut',
      name: '심연의 재앙룡 바하무트',
      tier: 5,
      spriteFrame: SPRITE_FRAMES.MONSTER_DRAGON,
      extFrame: SPRITE_EXT_FRAMES.BOSS_BAHAMUT,
      category: 'CENTRAL_RAID',
      footprintWidth: 2,
      footprintHeight: 2,
      anchoredAtCenter: true,
      atk: 17,
      maxArmor: 2,
      maxHp: 155,
      keywords: Object.freeze([KEYWORDS.PIERCE]),
      goldReward: 350,
      xpReward: 240,
      gearDropChance: 1.0,
      grantsDragonSoul: true
    }),
    hidden_crimson_vampire: Object.freeze({
      id: 'hidden_crimson_vampire',
      name: '진조 흡혈마제 노스페라투',
      tier: 6,
      spriteFrame: SPRITE_FRAMES.HERO_DARK_KNIGHT,
      extFrame: SPRITE_EXT_FRAMES.BOSS_NOSFERATU,
      category: 'HIDDEN_BOSS',
      footprintWidth: 1,
      footprintHeight: 1,
      atk: 54,
      maxArmor: 16,
      maxHp: 720,
      keywords: Object.freeze([KEYWORDS.FIRST_STRIKE, KEYWORDS.PIERCE, KEYWORDS.LIFESTEAL, KEYWORDS.DIVINE_SHIELD]),
      goldReward: 1000,
      xpReward: 500,
      gearDropChance: 1.0,
      isHiddenChallengeBoss: true
    })
  });

  var CITY_STATE_CONFIG = Object.freeze({
    initialFavor: 10,
    minFavor: 0,
    maxFavor: 100,
    suzerainThreshold: 40,
    partUnlockFavorThreshold: 40,
    donateGoldCost: 30,
    donateFavorGain: 18,
    donateXpGain: 20,
    buyGearCost: 75,
    ruinedRecoveryTurns: 25,
    plunderRewardGold: 150,
    plunderNotoriety: 180
  });

  var CITY_QUEST_TYPES = Object.freeze({
    SLAY_CAMP: Object.freeze({ type: 'SLAY_CAMP', name: '인근 야만인 야영지 토벌', favorGain: 25, xpGain: 25 }),
    HUNT_BOUNTY: Object.freeze({ type: 'HUNT_BOUNTY', name: '대륙 현상수배 약탈자 처단', favorGain: 30, xpGain: 35 }),
    TRIBUTE_GOLD: Object.freeze({ type: 'TRIBUTE_GOLD', name: '도시 재건 발전 기금 헌납', goldCost: 45, favorGain: 24, xpGain: 20 })
  });

  var CITY_SUB_ACTIONS = Object.freeze({
    DONATE_GOLD: 'DONATE_GOLD',
    BUY_POTION: 'BUY_POTION',
    BUY_GEAR: 'BUY_GEAR',
    COMPLETE_QUEST: 'COMPLETE_QUEST',
    PLUNDER_CITY: 'PLUNDER_CITY'
  });

  var CITY_STATES = Object.freeze([
    Object.freeze({
      id: 'ironhold',
      type: 'MILITARY',
      name: '철벽요새 아이언홀드',
      tileId: TILE_TYPES.CITY_MILITARY,
      bannerColor: '#e05252',
      suzerainBonus: Object.freeze({
        atk: 2,
        maxArmor: 1,
        maxHp: 0,
        description: '공격력 +2, 최대 방어력 +1'
      }),
      relicPart: Object.freeze({
        id: 'part_ironhold',
        cityId: 'ironhold',
        name: '강철의 파편',
        symbol: '🔺',
        atk: 1,
        maxArmor: 0,
        maxHp: 0,
        description: '공격력 +1 (아이언홀드 우호 50 달성)'
      })
    }),
    Object.freeze({
      id: 'goldharbor',
      type: 'COMMERCE',
      name: '황금항구 골드하버',
      tileId: TILE_TYPES.CITY_COMMERCE,
      bannerColor: '#d4af37',
      suzerainBonus: Object.freeze({
        atk: 0,
        maxArmor: 0,
        maxHp: 0,
        goldPer10Turns: 30,
        shopDiscount: 0.25,
        description: '매 10턴마다 배당금 +30G 및 도시 거래 25% 할인'
      }),
      relicPart: Object.freeze({
        id: 'part_goldharbor',
        cityId: 'goldharbor',
        name: '풍요의 파편',
        symbol: '🔸',
        atk: 1,
        maxArmor: 0,
        maxHp: 2,
        description: '공격력 +1, 최대체력 +2 (골드하버 우호 50 달성)'
      })
    }),
    Object.freeze({
      id: 'astral_spire',
      type: 'MAGIC',
      name: '창공비전탑 아스트랄',
      tileId: TILE_TYPES.CITY_MAGIC,
      bannerColor: '#5aa9e6',
      suzerainBonus: Object.freeze({
        atk: 1,
        maxArmor: 0,
        maxHp: 0,
        cooldownReduction: 1,
        visionBonus: 1,
        description: '공격력 +1, 고유 영능 쿨타임 -1턴(최소 2턴), 시야 +1칸'
      }),
      relicPart: Object.freeze({
        id: 'part_astral_spire',
        cityId: 'astral_spire',
        name: '비전의 파편',
        symbol: '🔹',
        atk: 1,
        maxArmor: 1,
        maxHp: 0,
        description: '공격력 +1, 방어력 +1 (아스트랄 우호 50 달성)'
      })
    }),
    Object.freeze({
      id: 'solaris_sanctum',
      type: 'FAITH',
      name: '태양성소 솔라리스',
      tileId: TILE_TYPES.CITY_FAITH,
      bannerColor: '#f4d35e',
      suzerainBonus: Object.freeze({
        atk: 0,
        maxArmor: 1,
        maxHp: 0,
        shieldEveryNTurns: 6,
        hpRegenPerTurn: 1,
        description: '최대 방어력 +1, 매 턴 체력 +1 재생, 6턴마다 보호막 자동 축복'
      }),
      relicPart: Object.freeze({
        id: 'part_solaris_sanctum',
        cityId: 'solaris_sanctum',
        name: '태양의 파편',
        symbol: '☀️',
        atk: 0,
        maxArmor: 0,
        maxHp: 4,
        description: '최대체력 +4 (솔라리스 우호 50 달성)'
      })
    }),
    Object.freeze({
      id: 'vulcan_forge',
      type: 'INDUSTRY',
      name: '용광로성채 불칸',
      tileId: TILE_TYPES.CITY_INDUSTRY,
      bannerColor: '#ff8c42',
      suzerainBonus: Object.freeze({
        atk: 0,
        maxArmor: 1,
        maxHp: 6,
        description: '최대 방어력 +1, 최대 체력 +6'
      }),
      relicPart: Object.freeze({
        id: 'part_vulcan_forge',
        cityId: 'vulcan_forge',
        name: '불꽃의 파편',
        symbol: '🛡️',
        atk: 0,
        maxArmor: 1,
        maxHp: 2,
        description: '방어력 +1, 최대체력 +2 (불칸 우호 50 달성)'
      })
    })
  ]);

  var RELIC_PART_BY_ID = (function () {
    var map = {};
    for (var i = 0; i < CITY_STATES.length; i++) {
      var rp = CITY_STATES[i].relicPart;
      if (rp) map[rp.id] = rp;
    }
    return Object.freeze(map);
  })();

  var COALITION_CONFIG = Object.freeze({
    pactDurationTurns: 25,
    assistRangeTiles: 3,
    assistAtkRatio: 0.75,
    counterReductionRatio: 0.3,
    messageCooldownTurns: 25,
    globalOfferCooldownTurns: 18,
    threatPowerRatio: 1.35,
    proposeRadiusTiles: 5,
    raidNearRadiusTiles: 5,
    requireLineOfSight: true
  });

  var CENTRAL_RAID_CONFIG = Object.freeze({
    warningTurn: 125,
    spawnTurn: 140,
    centerX: 17,
    centerY: 17,
    footprintWidth: 2,
    footprintHeight: 2,
    anchoredAtCenter: true,
    arenaRadius: 3,
    bossId: 'raid_bahamut',
    bossName: '심연의 재앙룡 바하무트',
    atk: 14,
    maxArmor: 2,
    maxHp: 125,
    keywords: Object.freeze([KEYWORDS.PIERCE]),
    patternCycle: Object.freeze(['BREATH', 'REST', 'CHARGE']),
    breathLength: 10,
    breathHalfWidth: 1,
    breathDamage: 18,
    chargeLength: 5,
    chargeDamage: 18,
    chargeKnockbackTiles: 1,
    dragonSoulBuff: Object.freeze({
      id: 'dragon_soul_awakening',
      name: '용신의 화신',
      durationTurns: 30,
      bonusAtk: 12,
      bonusMaxArmor: 5,
      bonusMaxHp: 12,
      hpRegenPerTurn: 1,
      refreshShieldEachTurn: false,
      shieldRefreshEveryNTurns: 3,
      freeMovesPerTurn: 1,
      keywords: Object.freeze([KEYWORDS.PIERCE, KEYWORDS.FIRST_STRIKE, KEYWORDS.DIVINE_SHIELD]),
      description: '30턴간 매턴 첫 1칸 무료 신속 이동(이속 2배), 공격력 +12, 방어력 +5, 최대체력 +12, 매턴 체력 +1 재생 및 3턴마다 보호막 자동 갱신, 관통·선제타격 부여.'
    })
  });

  var HIDDEN_BOSS_CONFIG = Object.freeze({
    bossId: 'hidden_crimson_vampire',
    bossName: '진조 흡혈마제 노스페라투',
    title: '혈월의 진조 (히든 챌린지 보스)',
    spriteFrame: SPRITE_FRAMES.HERO_DARK_KNIGHT,
    atk: 54,
    maxArmor: 16,
    maxHp: 720,
    hpRegenIdlePerTurn: 8,
    shieldRefreshEveryNTurns: 3,
    chaseSenseRadius: 10,
    spawnNearCenterRadius: 6,
    spawnMinDistanceFromPlayer: 4,
    scoreBonusOnSlay: 1000,
    goldReward: 1000,
    xpReward: 500,
    keywords: Object.freeze([KEYWORDS.FIRST_STRIKE, KEYWORDS.PIERCE, KEYWORDS.LIFESTEAL, KEYWORDS.DIVINE_SHIELD]),
    crimsonSovereignReward: Object.freeze({
      permAtkBonus: 10,
      permMaxHpBonus: 25,
      relicId: 'relic_blood_moon_crown',
      relicName: '혈월진조의 불멸왕관',
      description: '[히든 챌린지 정복 증표] 영구 공격력 +10, 최대체력 +25, 모든 전투 키워드 완성.'
    })
  });

  var LATE_GAME_CONFIG = Object.freeze({
    lateGameTurn: 200,
    revealAllAliveThreshold: 4,
    centralRadius: 9,
    arenaClearRadius: 6,
    sealRadius: 4,
    imperialCabinetRelicFavor: 50
  });

  var IMPERIAL_CABINET_CITY = Object.freeze({
    id: 'imperial_cabinet',
    type: 'IMPERIAL',
    name: '황실 내각',
    tileId: TILE_TYPES.CITY_FAITH,
    bannerColor: '#f59e0b',
    offsetX: -7,
    offsetY: 7,
    isImperialCabinet: true,
    relicFavorThreshold: 50,
    suzerainBonus: Object.freeze({
      atk: 2,
      maxArmor: 1,
      maxHp: 6,
      description: '후반 결전 특전: 공격력 +2, 최대 방어도 +1, 최대 체력 +6'
    }),
    fallbackBonus: Object.freeze({
      atk: 3,
      maxArmor: 1,
      maxHp: 8,
      description: '황실 내각 하사품: 영구 공격력 +3, 최대 방어도 +1, 최대 체력 +8'
    })
  });

  // ============================================================================
  // 7. ACTIONS, ENCOUNTERS, BROADCASTS & VICTORY CONDITIONS
  // ============================================================================

  var ACTIONS = Object.freeze({
    INIT_GAME: 'INIT_GAME',
    MOVE_OR_BUMP: 'MOVE_OR_BUMP',
    DASH_PURSUIT: 'DASH_PURSUIT',
    USE_ARCHETYPE_ACTION: 'USE_ARCHETYPE_ACTION',
    CHOOSE_RELIC: 'CHOOSE_RELIC',
    REROLL_RELIC_CHOICES: 'REROLL_RELIC_CHOICES',
    AUTO_EXPLORE_STEP: 'AUTO_EXPLORE_STEP',
    USE_HERO_POWER: 'USE_HERO_POWER',
    USE_POTION: 'USE_POTION',
    USE_TELEPORT_SCROLL: 'USE_TELEPORT_SCROLL',
    REST: 'REST',
    INTERACT_CITY: 'INTERACT_CITY',
    RESOLVE_ENCOUNTER: 'RESOLVE_ENCOUNTER',
    SEND_COALITION_OFFER: 'SEND_COALITION_OFFER',
    RESPOND_COALITION_OFFER: 'RESPOND_COALITION_OFFER',
    CONTINUE_AFTER_VICTORY: 'CONTINUE_AFTER_VICTORY',
    SUMMON_RAID_EARLY: 'SUMMON_RAID_EARLY',
    SIMULATE_POST_MORTEM: 'SIMULATE_POST_MORTEM'
  });

  var AUTO_EXPLORE_STOP_REASONS = Object.freeze({
    RIVAL_SPOTTED: 'RIVAL_SPOTTED',
    DANGEROUS_ENEMY_SPOTTED: 'DANGEROUS_ENEMY_SPOTTED',
    ENCOUNTER_TRIGGERED: 'ENCOUNTER_TRIGGERED',
    ADJACENT_CITY_OR_BOSS: 'ADJACENT_CITY_OR_BOSS',
    SPIRIT_RELIC_ADJACENT: 'SPIRIT_RELIC_ADJACENT',
    HERO_POWER_READY: 'HERO_POWER_READY',
    LOW_HP: 'LOW_HP',
    NO_MORE_TARGETS: 'NO_MORE_TARGETS'
  });

  var ENCOUNTER_CHOICES = Object.freeze({
    SHARE_MAP: 'SHARE_MAP',
    TRADE: 'TRADE',
    TRUCE_ALLY: 'TRUCE_ALLY',
    DUEL: 'DUEL',
    PASS_BY: 'PASS_BY'
  });

  var ENCOUNTER_CHOICE_LIST = Object.freeze([
    Object.freeze({ id: ENCOUNTER_CHOICES.SHARE_MAP, label: '지도 교환', description: '서로 탐사한 대륙 지도를 공유하고 우호도를 높입니다.' }),
    Object.freeze({ id: ENCOUNTER_CHOICES.TRADE, label: '물물교환 (거래)', description: '금화를 지불해 상대의 여분 장비나 회복 물약을 구매합니다.' }),
    Object.freeze({ id: ENCOUNTER_CHOICES.TRUCE_ALLY, label: '임시 동맹 (25턴 불가침)', description: '25턴간 서로 공격하지 않고 시야를 공유합니다.' }),
    Object.freeze({ id: ENCOUNTER_CHOICES.DUEL, label: '1:1 결투 / 기습', description: '즉시 1:1 교전을 개시합니다! 처치 시 일반 장비 100% 및 영물 50% 강탈!' }),
    Object.freeze({ id: ENCOUNTER_CHOICES.PASS_BY, label: '경계하며 지나가기', description: '싸움을 피하고 물러납니다. (호전적 영웅이나 현상수배 시 기습 위험)' })
  ]);

  var BROADCAST_CATEGORIES = Object.freeze({
    SPIRIT_RELIC: 'SPIRIT_RELIC',
    SPIRIT_DESCENT: 'SPIRIT_DESCENT',
    PENTAGON_FORGE: 'PENTAGON_FORGE',
    DIPLOMACY: 'DIPLOMACY',
    COALITION: 'COALITION',
    CORONATION_WARNING: 'CORONATION_WARNING',
    CENTRAL_RAID: 'CENTRAL_RAID',
    DRAGON_SOUL: 'DRAGON_SOUL',
    HIDDEN_BOSS: 'HIDDEN_BOSS',
    PLUNDER: 'PLUNDER',
    ALLIANCE: 'ALLIANCE',
    BETRAYAL: 'BETRAYAL',
    HERO_SLAIN: 'HERO_SLAIN',
    RELIC_VANISHED: 'RELIC_VANISHED',
    BOSS_SLAIN: 'BOSS_SLAIN',
    LEVEL_MILESTONE: 'LEVEL_MILESTONE',
    VICTORY: 'VICTORY'
  });

  var VICTORY_TYPES = Object.freeze({
    DOMINATION: 'DOMINATION',
    FEAT: 'FEAT',
    DIPLOMATIC: 'DIPLOMATIC',
    SCORE: 'SCORE'
  });

  var PREFERRED_VICTORY_LABELS = Object.freeze({
    DOMINATION: '⚔️ 전투·패권 특화',
    DIPLOMATIC: '🏛️ 도시국가 외교 빌드',
    FEAT: '👑 영물·보스 사냥 빌드',
    SCORE: '⏱️ 연대기 특화'
  });

  var VICTORY_CONFIG = Object.freeze({
    DOMINATION: Object.freeze({
      id: VICTORY_TYPES.DOMINATION,
      name: '패권 승리 (최후의 생존자)',
      allowContinueAfterWin: true,
      continueExtraTurns: 240,
      description: '영물 조기 종료 없이 끝까지 치고받으며 경쟁 영웅 7명을 모두 제압하고 최후의 생존자 등극! (승리 후 문명식 연장전 가능)'
    }),
    FEAT: Object.freeze({
      id: VICTORY_TYPES.FEAT,
      name: '영물·위업 승리 (폐지 → 결전 무장)',
      deprecated: true,
      minBossKills: 99,
      minSpiritRelics: 99,
      altMinBossKills: 99,
      altMinSpiritRelics: 99,
      ascensionTurnsRequired: 999,
      description: '폐지됨: 영물 수집만으로 게임이 끝나지 않으며, 최후의 1인이 될 때까지 패권 결전을 벌입니다.'
    }),
    DIPLOMATIC: Object.freeze({
      id: VICTORY_TYPES.DIPLOMATIC,
      name: '외교 승리 (폐지 → 오성 펜타곤)',
      deprecated: true,
      requiredSuzerainCities: 99,
      coronationTurnsRequired: 999,
      description: '폐지됨: 5대 도시국가 우호도 50 달성으로 성물 파츠 5종을 모아 오성신기 펜타곤으로 합체하세요.'
    }),
    SCORE: Object.freeze({
      id: VICTORY_TYPES.SCORE,
      name: '연대기 점수 승리',
      turnLimit: 360,
      weights: Object.freeze({
        perLevel: 35,
        perHeroKill: 140,
        perBossKill: 180,
        perSpiritRelic: 160,
        perGear: 25,
        perSuzerain: 110,
        perMonsterKill: 12,
        perShrine: 18,
        perQuest: 35,
        goldFactor: 0.25,
        explorePercentFactor: 100
      }),
      description: '360턴 종료 시 생존 영웅 중 종합 대륙 위업 점수 1위 달성'
    })
  });

  // ============================================================================
  // 8. PURE DETERMINISTIC NUMERIC, PRNG & COMBAT / SCORE FORMULA HELPERS
  // ============================================================================

  /**
   * NaN-safe integer conversion.
   * @param {*} value
   * @param {number} [fallback=0]
   * @returns {number}
   */
  function safeInt(value, fallback) {
    var fb = typeof fallback === 'number' && Number.isFinite(fallback) ? Math.trunc(fallback) : 0;
    if (typeof value !== 'number' || !Number.isFinite(value)) return fb;
    return Math.trunc(value);
  }

  /**
   * NaN-safe integer clamping.
   * @param {*} value
   * @param {number} min
   * @param {number} max
   * @returns {number}
   */
  function clamp(value, min, max) {
    var lo = safeInt(min, 0);
    var hi = safeInt(max, lo);
    if (hi < lo) hi = lo;
    var n = safeInt(value, lo);
    if (n < lo) return lo;
    if (n > hi) return hi;
    return n;
  }

  /**
   * Checks whether (x, y) lies inside map boundaries.
   * @param {number} x
   * @param {number} y
   * @param {number} [width=36]
   * @param {number} [height=36]
   * @returns {boolean}
   */
  function inBounds(x, y, width, height) {
    var w = safeInt(width, WORLD_CONFIG.width);
    var h = safeInt(height, WORLD_CONFIG.height);
    return Number.isInteger(x) && Number.isInteger(y) && x >= 0 && x < w && y >= 0 && y < h;
  }

  function manhattanDist(x1, y1, x2, y2) {
    return Math.abs(safeInt(x1, 0) - safeInt(x2, 0)) + Math.abs(safeInt(y1, 0) - safeInt(y2, 0));
  }

  function chebyshevDist(x1, y1, x2, y2) {
    return Math.max(Math.abs(safeInt(x1, 0) - safeInt(x2, 0)), Math.abs(safeInt(y1, 0) - safeInt(y2, 0)));
  }

  function isTilePassable(tileId) {
    var meta = TILE_METADATA[tileId];
    return Boolean(meta && meta.passable);
  }

  /**
   * Mulberry32 deterministic PRNG returning floats in [0, 1).
   * @param {number|string} seed
   * @returns {function(): number}
   */
  function createSeededRng(seed) {
    var s = 0;
    if (typeof seed === 'string') {
      for (var i = 0; i < seed.length; i++) {
        s = (Math.imul(31, s) + seed.charCodeAt(i)) | 0;
      }
    } else {
      s = safeInt(seed, 123456789);
    }
    if (s === 0) s = 0x6d2b79f5;
    var state = s >>> 0;
    return function nextRandom() {
      state = (state + 0x6d2b79f5) | 0;
      var t = Math.imul(state ^ (state >>> 15), 1 | state);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  /**
   * Returns expected hero level (1..10) for cumulative XP.
   * @param {number} xp
   * @returns {number}
   */
  function getLevelForXp(xp) {
    var safeXp = Math.max(0, safeInt(xp, 0));
    var thresholds = PROGRESSION.xpThresholds;
    var lvl = 1;
    for (var i = thresholds.length - 1; i >= 0; i--) {
      if (safeXp >= thresholds[i]) {
        lvl = i + 1;
        break;
      }
    }
    return clamp(lvl, PROGRESSION.minLevel, PROGRESSION.maxLevel);
  }

  function getNextLevelXpThreshold(level) {
    var lvl = clamp(level, PROGRESSION.minLevel, PROGRESSION.maxLevel);
    if (lvl >= PROGRESSION.maxLevel) return PROGRESSION.xpThresholds[PROGRESSION.xpThresholds.length - 1];
    return PROGRESSION.xpThresholds[lvl];
  }

  /**
   * Evaluates 4-way Combat Role Affinity between two heroes.
   * @param {string|null|undefined} attackerRole
   * @param {string|null|undefined} defenderRole
   * @returns {{ hasAdvantage: boolean, isDisadvantaged: boolean, bonusAtk: number, ignoreArmor: number }}
   */
  function getAffinityAdvantage(_attackerRole, _defenderRole) {
    return { hasAdvantage: false, isDisadvantaged: false, bonusAtk: 0, ignoreArmor: 0 };
  }

  /**
   * Computes cumulative bonuses and highest-tier representative `equippedGear` from `hero.equipments`.
   * @param {Array<Object|string>} equipments
   * @returns {{ atkBonus: number, maxArmorBonus: number, maxHpBonus: number, equippedGear: Object|null }}
   */
  function applyLogDiminishing(raw, linearThreshold, logFactor) {
    var v = Math.max(0, safeInt(raw, 0));
    if (v <= linearThreshold) return v;
    return linearThreshold + Math.floor(Math.log2(1 + (v - linearThreshold)) * logFactor);
  }

  function computeEquipmentBonuses(equipments) {
    if (!Array.isArray(equipments) || equipments.length === 0) {
      return { atkBonus: 0, maxArmorBonus: 0, maxHpBonus: 0, equippedGear: null };
    }
    var rawAtk = 0;
    var rawArmor = 0;
    var rawHp = 0;
    var bestGear = null;
    var bestScore = -1;

    for (var i = 0; i < equipments.length; i++) {
      var item = typeof equipments[i] === 'string' ? GEAR_BY_ID[equipments[i]] : equipments[i];
      if (!item) continue;
      rawAtk += safeInt(item.atk, 0);
      rawArmor += safeInt(item.maxArmor, 0);
      rawHp += safeInt(item.maxHp, 0);
      var score = safeInt(item.powerScore, safeInt(item.atk, 0) * 2 + safeInt(item.maxArmor, 0) * 2 + safeInt(item.maxHp, 0));
      if (score > bestScore) {
        bestScore = score;
        bestGear = item;
      }
    }

    return {
      atkBonus: applyLogDiminishing(rawAtk, 6, 2.5),
      maxArmorBonus: applyLogDiminishing(rawArmor, 3, 1.2),
      maxHpBonus: applyLogDiminishing(rawHp, 12, 5.0),
      equippedGear: bestGear
    };
  }

  /**
   * Computes total stat bonuses, active keywords, and aura flag from `hero.spiritRelics`.
   * @param {Array<Object|string>} spiritRelics
   * @returns {{ atkBonus: number, maxArmorBonus: number, maxHpBonus: number, keywords: string[], hasRelicAura: boolean }}
   */
  function computeSpiritRelicBonuses(spiritRelics) {
    if (!Array.isArray(spiritRelics) || spiritRelics.length === 0) {
      return { atkBonus: 0, maxArmorBonus: 0, maxHpBonus: 0, keywords: [], hasRelicAura: false };
    }
    var atk = 0;
    var armor = 0;
    var hp = 0;
    var kwSet = {};

    for (var i = 0; i < spiritRelics.length; i++) {
      var relic = typeof spiritRelics[i] === 'string' ? SPIRIT_RELIC_BY_ID[spiritRelics[i]] : spiritRelics[i];
      if (!relic) continue;
      atk += safeInt(relic.atk, 0);
      armor += safeInt(relic.maxArmor, 0);
      hp += safeInt(relic.maxHp, 0);
      if (Array.isArray(relic.keywords)) {
        for (var k = 0; k < relic.keywords.length; k++) {
          kwSet[relic.keywords[k]] = true;
        }
      }
    }

    return {
      atkBonus: Math.max(0, atk),
      maxArmorBonus: Math.max(0, armor),
      maxHpBonus: Math.max(0, hp),
      keywords: Object.keys(kwSet),
      hasRelicAura: spiritRelics.length >= RELIC_AURA_THRESHOLD
    };
  }

  function monsterOccupiesTile(monster, x, y) {
    if (!monster) return false;
    var fw = Math.max(1, safeInt(monster.footprintWidth, monster.category === 'CENTRAL_RAID' ? CENTRAL_RAID_CONFIG.footprintWidth : 1));
    var fh = Math.max(1, safeInt(monster.footprintHeight, monster.category === 'CENTRAL_RAID' ? CENTRAL_RAID_CONFIG.footprintHeight : 1));
    return x >= monster.x && x < monster.x + fw && y >= monster.y && y < monster.y + fh;
  }

  function chebyshevDistToEntity(px, py, entity) {
    if (!entity) return 9999;
    var fw = entity.isMonster ? Math.max(1, safeInt(entity.footprintWidth, entity.category === 'CENTRAL_RAID' ? CENTRAL_RAID_CONFIG.footprintWidth : 1)) : 1;
    var fh = entity.isMonster ? Math.max(1, safeInt(entity.footprintHeight, entity.category === 'CENTRAL_RAID' ? CENTRAL_RAID_CONFIG.footprintHeight : 1)) : 1;
    var cx = clamp(px, entity.x, entity.x + fw - 1);
    var cy = clamp(py, entity.y, entity.y + fh - 1);
    return Math.max(Math.abs(px - cx), Math.abs(py - cy));
  }

  function manhattanDistToEntity(px, py, entity) {
    if (!entity) return 9999;
    var fw = entity.isMonster ? Math.max(1, safeInt(entity.footprintWidth, entity.category === 'CENTRAL_RAID' ? CENTRAL_RAID_CONFIG.footprintWidth : 1)) : 1;
    var fh = entity.isMonster ? Math.max(1, safeInt(entity.footprintHeight, entity.category === 'CENTRAL_RAID' ? CENTRAL_RAID_CONFIG.footprintHeight : 1)) : 1;
    var cx = clamp(px, entity.x, entity.x + fw - 1);
    var cy = clamp(py, entity.y, entity.y + fh - 1);
    return Math.abs(px - cx) + Math.abs(py - cy);
  }
  function heroHasPentagonRelic(hero) {
    if (!hero || !Array.isArray(hero.spiritRelics)) return false;
    for (var i = 0; i < hero.spiritRelics.length; i++) {
      var r = hero.spiritRelics[i];
      var rid = typeof r === 'string' ? r : (r && r.id);
      if (rid === PENTAGON_RELIC.id) return true;
    }
    return false;
  }

  /**
   * Computes stat bonuses from unmerged City-State `relicParts` (ignored once Pentagon is forged).
   * @param {Array<Object|string>} relicParts
   * @param {boolean} [pentagonForged=false]
   * @returns {{ atkBonus: number, maxArmorBonus: number, maxHpBonus: number, partCount: number }}
   */
  function computeRelicPartBonuses(relicParts, pentagonForged) {
    if (pentagonForged || !Array.isArray(relicParts) || relicParts.length === 0) {
      return { atkBonus: 0, maxArmorBonus: 0, maxHpBonus: 0, partCount: Array.isArray(relicParts) ? relicParts.length : 0 };
    }
    var atk = 0;
    var armor = 0;
    var hp = 0;
    var seen = {};
    var count = 0;
    for (var i = 0; i < relicParts.length; i++) {
      var part = typeof relicParts[i] === 'string' ? RELIC_PART_BY_ID[relicParts[i]] : relicParts[i];
      if (!part || !part.id || seen[part.id]) continue;
      seen[part.id] = true;
      count++;
      atk += safeInt(part.atk, 0);
      armor += safeInt(part.maxArmor, 0);
      hp += safeInt(part.maxHp, 0);
    }
    return {
      atkBonus: Math.max(0, atk),
      maxArmorBonus: Math.max(0, armor),
      maxHpBonus: Math.max(0, hp),
      partCount: count
    };
  }

  /**
   * Computes effective `atk`, `maxArmor`, `maxHp`, and active `keywords` for a hero.
   * @param {Object} hero
   * @param {Object} [suzerainBonusSummary] - { atk, maxArmor, maxHp, cooldownReduction, visionBonus }
   * @returns {{ atk: number, maxArmor: number, maxHp: number, keywords: string[], equippedGear: Object|null, hasRelicAura: boolean }}
   */
  function computeHeroEffectiveStats(hero, suzerainBonusSummary) {
    var suz = suzerainBonusSummary || {};
    var gear = computeEquipmentBonuses(hero && hero.equipments);
    var relics = computeSpiritRelicBonuses(hero && hero.spiritRelics);
    var hasPentagon = Boolean((hero && hero.pentagonForged) || heroHasPentagonRelic(hero));
    var parts = computeRelicPartBonuses(hero && hero.relicParts, hasPentagon);

    var dragonTurns = safeInt(hero && hero.dragonSoulTurns, 0);
    var dsCfg = CENTRAL_RAID_CONFIG.dragonSoulBuff;
    var dragonAtk = dragonTurns > 0 ? dsCfg.bonusAtk : 0;
    var dragonArmor = dragonTurns > 0 ? dsCfg.bonusMaxArmor : 0;
    var dragonHp = dragonTurns > 0 ? dsCfg.bonusMaxHp : 0;

    var level = clamp(hero && hero.level, PROGRESSION.minLevel, PROGRESSION.maxLevel);
    var levelDiff = level - 1;
    var veteranArmor = 0;
    var armorLevels = PROGRESSION.perLevelGains.armorBonusLevels;
    for (var i = 0; i < armorLevels.length; i++) {
      if (level >= armorLevels[i]) veteranArmor += PROGRESSION.perLevelGains.armorPerBonusLevel;
    }

    var classBaseAtk = safeInt(hero && hero.classBaseAtk !== undefined ? hero.classBaseAtk : (hero && hero.baseAtk), 4);
    var classBaseArmor = safeInt(hero && hero.classBaseMaxArmor !== undefined ? hero.classBaseMaxArmor : (hero && hero.baseMaxArmor), 1);
    var classBaseHp = safeInt(hero && hero.classBaseMaxHp !== undefined ? hero.classBaseMaxHp : (hero && hero.baseMaxHp), 20);

    // If engine stores pre-leveled `baseAtk` vs `classBaseAtk`, avoid double-counting level gains:
    var leveledAtk = hero && hero.classBaseAtk !== undefined
      ? classBaseAtk + levelDiff * PROGRESSION.perLevelGains.atk
      : classBaseAtk;
    var leveledArmor = hero && hero.classBaseMaxArmor !== undefined
      ? classBaseArmor + veteranArmor
      : classBaseArmor;
    var leveledHp = hero && hero.classBaseMaxHp !== undefined
      ? classBaseHp + levelDiff * PROGRESSION.perLevelGains.maxHp
      : classBaseHp;

    var permAtk = safeInt(hero && hero.permAtkBonus, 0);
    var permHp = safeInt(hero && hero.permHpBonus, 0);
    var tempAtk = safeInt(hero && hero.tempBuff && hero.tempBuff.atk, 0);

    var totalAtk = Math.max(1, leveledAtk + gear.atkBonus + relics.atkBonus + parts.atkBonus + dragonAtk + safeInt(suz.atk, 0) + permAtk + tempAtk);
    var armorCap = dragonTurns > 0 ? COMBAT_RULES.maxArmorCap + dsCfg.bonusMaxArmor : COMBAT_RULES.maxArmorCap;
    var totalMaxArmor = clamp(
      leveledArmor + gear.maxArmorBonus + relics.maxArmorBonus + parts.maxArmorBonus + dragonArmor + safeInt(suz.maxArmor, 0),
      0,
      armorCap
    );
    if (hero && hero.heroPower && hero.heroPower.shieldBashPassive && totalMaxArmor > 0) {
      totalAtk += Math.floor(totalMaxArmor * 0.3);
    }
    var totalMaxHp = Math.max(1, leveledHp + gear.maxHpBonus + relics.maxHpBonus + parts.maxHpBonus + dragonHp + safeInt(suz.maxHp, 0) + permHp);

    var kwMap = {};
    for (var r = 0; r < relics.keywords.length; r++) kwMap[relics.keywords[r]] = true;
    if (dragonTurns > 0) {
      for (var dk = 0; dk < dsCfg.keywords.length; dk++) kwMap[dsCfg.keywords[dk]] = true;
    }
    if (hero && Array.isArray(hero.keywords)) {
      for (var hk = 0; hk < hero.keywords.length; hk++) kwMap[hero.keywords[hk]] = true;
    }
    if (hero && hero.tempBuff && Array.isArray(hero.tempBuff.keywords)) {
      for (var tk = 0; tk < hero.tempBuff.keywords.length; tk++) kwMap[hero.tempBuff.keywords[tk]] = true;
    }
    if ((hero && hero.shield) || dragonTurns > 0) {
      kwMap[KEYWORDS.DIVINE_SHIELD] = true;
    }

    return {
      atk: totalAtk,
      maxArmor: totalMaxArmor,
      maxHp: totalMaxHp,
      keywords: Object.keys(kwMap),
      equippedGear: gear.equippedGear,
      hasRelicAura: Boolean(relics.hasRelicAura || hasPentagon || dragonTurns > 0)
    };
  }

  /**
   * Pure single-strike calculator used by both Engine combat resolution and UI tooltips.
   * Respects DIVINE_SHIELD, PIERCE (ignores shield + 50% floor of armor), ARMOR priority, LIFESTEAL, and CLASS_AFFINITY.
   *
   * @param {Object} attacker - { atk, hp, maxHp, keywords, combatRole }
   * @param {Object} defender - { armor, hp, shield, keywords, combatRole }
   * @param {Object} [options] - { isHeroVsHero: boolean, extraBonusDamage: number, extraIgnoreArmor: number }
   * @returns {{ blockedByShield: boolean, shieldBroken: boolean, rawDamage: number, armorDamage: number, hpDamage: number, lifestealHeal: number, nextDefenderArmor: number, nextDefenderHp: number, nextDefenderShield: boolean, affinityAdvantage: boolean }}
   */
  function previewSingleHit(attacker, defender, options) {
    var opts = options || {};
    var atkKeywords = Array.isArray(attacker && attacker.keywords) ? attacker.keywords : [];
    var hasPierce = atkKeywords.indexOf(KEYWORDS.PIERCE) !== -1;
    var hasLifesteal = atkKeywords.indexOf(KEYWORDS.LIFESTEAL) !== -1;

    var affinity = opts.isHeroVsHero
      ? getAffinityAdvantage(attacker && attacker.combatRole, defender && defender.combatRole)
      : { hasAdvantage: false, bonusAtk: 0, ignoreArmor: 0 };

    var rawDmg = Math.max(0, safeInt(attacker && attacker.atk, 1) + affinity.bonusAtk + safeInt(opts.extraBonusDamage, 0));
    var defShield = Boolean(defender && defender.shield);
    var defArmor = Math.max(0, safeInt(defender && defender.armor, 0));
    var defHp = Math.max(0, safeInt(defender && defender.hp, 1));

    if (defShield && !hasPierce) {
      return {
        blockedByShield: true,
        shieldBroken: true,
        rawDamage: rawDmg,
        armorDamage: 0,
        hpDamage: 0,
        lifestealHeal: 0,
        nextDefenderArmor: defArmor,
        nextDefenderHp: defHp,
        nextDefenderShield: false,
        affinityAdvantage: affinity.hasAdvantage
      };
    }

    var totalIgnoreArmor = affinity.ignoreArmor + safeInt(opts.extraIgnoreArmor, 0);
    var afterIgnoreArmor = Math.max(0, defArmor - totalIgnoreArmor);
    // PIERCE ignores 50% (floor) of remaining armor, leaving ceil(armor * 0.5) usable
    var usableArmor = hasPierce ? Math.ceil(afterIgnoreArmor * 0.5) : afterIgnoreArmor;
    var armorDmg = Math.min(usableArmor, rawDmg);
    var nextArmor = Math.max(0, defArmor - armorDmg);
    var hpDmg = Math.max(0, rawDmg - armorDmg);
    var nextHp = Math.max(0, defHp - hpDmg);

    var lifestealHeal = 0;
    if (hasLifesteal && hpDmg > 0) {
      lifestealHeal = Math.ceil(hpDmg * 0.25);
    }

    return {
      blockedByShield: false,
      shieldBroken: defShield,
      rawDamage: rawDmg,
      armorDamage: armorDmg,
      hpDamage: hpDmg,
      lifestealHeal: lifestealHeal,
      nextDefenderArmor: nextArmor,
      nextDefenderHp: nextHp,
      nextDefenderShield: false,
      affinityAdvantage: affinity.hasAdvantage
    };
  }

  /**
   * Computes a hero's combat threat power rating for Coalition Pact targeting.
   * @param {Object} hero
   * @returns {number}
   */
  function computeHeroCombatPower(hero) {
    if (!hero) return 0;
    var relicCount = Array.isArray(hero.spiritRelics) ? hero.spiritRelics.length : 0;
    var hasPent = heroHasPentagonRelic(hero);
    var dragonBonus = safeInt(hero.dragonSoulTurns, 0) > 0 ? 28 : 0;
    return (
      Math.max(1, safeInt(hero.atk, 4)) * 2.1 +
      Math.max(0, safeInt(hero.maxArmor, 1)) * 1.6 +
      Math.max(1, safeInt(hero.hp, 15)) * 0.45 +
      relicCount * 4 +
      (hasPent ? 8 : 0) +
      dragonBonus
    );
  }

  /**
   * Pure 1-round 1v1 Clash Preview (`1 Turn = 1 Clash`), with optional Joint Pincer Assist (`options.assistHero`).
   * Handles FIRST_STRIKE (no counter-attack if defender dies on first strike), simultaneous clashes,
   * and Coalition Partner Assist (+75% partner ATK ignoring half armor, -30% counter-attack damage).
   *
   * @param {Object} attacker - { atk, armor, hp, maxHp, shield, keywords, combatRole, isHero }
   * @param {Object} defender - { atk, armor, hp, maxHp, shield, keywords, combatRole, isHero }
   * @param {Object} [options] - { assistHero?: Object|null }
   * @returns {Object} Full preview of resulting HP, Armor, Shield, assistStrike, and lethality for both sides.
   */
  function previewClash(attacker, defender, options) {
    var opts = options || {};
    var assistHero = (opts.assistHero && opts.assistHero.alive !== false && safeInt(opts.assistHero.hp, 1) > 0)
      ? opts.assistHero
      : null;
    var isHeroVsHero = Boolean(attacker && defender && attacker.combatRole && defender.combatRole);
    var atkKw = Array.isArray(attacker && attacker.keywords) ? attacker.keywords : [];
    var defKw = Array.isArray(defender && defender.keywords) ? defender.keywords : [];
    var atkFirst = atkKw.indexOf(KEYWORDS.FIRST_STRIKE) !== -1;
    var defFirst = defKw.indexOf(KEYWORDS.FIRST_STRIKE) !== -1;

    var aMaxHp = Math.max(1, safeInt(attacker && attacker.maxHp, safeInt(attacker && attacker.hp, 20)));
    var dMaxHp = Math.max(1, safeInt(defender && defender.maxHp, safeInt(defender && defender.hp, 10)));
    var aHp = clamp(attacker && attacker.hp, 0, aMaxHp);
    var dHp = clamp(defender && defender.hp, 0, dMaxHp);
    var aArmor = Math.max(0, safeInt(attacker && attacker.armor, 0));
    var dArmor = Math.max(0, safeInt(defender && defender.armor, 0));
    var aShield = Boolean(attacker && attacker.shield);
    var dShield = Boolean(defender && defender.shield);

    var counterDefender = defender;
    if (assistHero && defender) {
      var reducedAtk = Math.max(1, Math.round(safeInt(defender.atk, 1) * (1 - COALITION_CONFIG.counterReductionRatio)));
      counterDefender = Object.assign({}, defender, { atk: reducedAtk });
    }

    function applyAssistFollowUp() {
      if (!assistHero || dHp <= 0) return null;
      var assistAtk = Math.max(1, Math.round(safeInt(assistHero.atk, 4) * COALITION_CONFIG.assistAtkRatio));
      var ignoreHalf = Math.floor(dArmor * 0.5);
      var assistVirtual = {
        atk: assistAtk,
        hp: safeInt(assistHero.hp, 20),
        maxHp: safeInt(assistHero.maxHp, 20),
        keywords: [],
        combatRole: assistHero.combatRole
      };
      var hit = previewSingleHit(
        assistVirtual,
        { armor: dArmor, hp: dHp, shield: dShield, combatRole: defender && defender.combatRole },
        { isHeroVsHero: false, extraIgnoreArmor: ignoreHalf }
      );
      dHp = hit.nextDefenderHp;
      dArmor = hit.nextDefenderArmor;
      dShield = hit.nextDefenderShield;
      return {
        partnerId: assistHero.id,
        partnerName: assistHero.name || assistHero.fullName,
        assistAtk: assistAtk,
        blockedByShield: hit.blockedByShield,
        armorDamage: hit.armorDamage,
        hpDamage: hit.hpDamage
      };
    }

    var strikeA = null;
    var strikeB = null;
    var assistStrike = null;

    if (atkFirst && !defFirst) {
      strikeA = previewSingleHit(attacker, defender, { isHeroVsHero: isHeroVsHero });
      dHp = strikeA.nextDefenderHp;
      dArmor = strikeA.nextDefenderArmor;
      dShield = strikeA.nextDefenderShield;
      aHp = clamp(aHp + strikeA.lifestealHeal, 0, aMaxHp);
      assistStrike = applyAssistFollowUp();

      if (dHp > 0) {
        strikeB = previewSingleHit(counterDefender, { armor: aArmor, hp: aHp, shield: aShield, combatRole: attacker.combatRole }, { isHeroVsHero: isHeroVsHero });
        aHp = clamp(strikeB.nextDefenderHp, 0, aMaxHp);
        aArmor = strikeB.nextDefenderArmor;
        aShield = strikeB.nextDefenderShield;
        dHp = clamp(dHp + strikeB.lifestealHeal, 0, dMaxHp);
      }
    } else if (defFirst && !atkFirst) {
      strikeB = previewSingleHit(counterDefender, attacker, { isHeroVsHero: isHeroVsHero });
      aHp = strikeB.nextDefenderHp;
      aArmor = strikeB.nextDefenderArmor;
      aShield = strikeB.nextDefenderShield;
      dHp = clamp(dHp + strikeB.lifestealHeal, 0, dMaxHp);

      if (aHp > 0) {
        strikeA = previewSingleHit(attacker, { armor: dArmor, hp: dHp, shield: dShield, combatRole: defender.combatRole }, { isHeroVsHero: isHeroVsHero });
        dHp = clamp(strikeA.nextDefenderHp, 0, dMaxHp);
        dArmor = strikeA.nextDefenderArmor;
        dShield = strikeA.nextDefenderShield;
        aHp = clamp(aHp + strikeA.lifestealHeal, 0, aMaxHp);
        assistStrike = applyAssistFollowUp();
      }
    } else {
      // Simultaneous exchange
      strikeA = previewSingleHit(attacker, defender, { isHeroVsHero: isHeroVsHero });
      strikeB = previewSingleHit(counterDefender, attacker, { isHeroVsHero: isHeroVsHero });

      dHp = strikeA.nextDefenderHp;
      dArmor = strikeA.nextDefenderArmor;
      dShield = strikeA.nextDefenderShield;

      aHp = strikeB.nextDefenderHp;
      aArmor = strikeB.nextDefenderArmor;
      aShield = strikeB.nextDefenderShield;

      if (aHp > 0) {
        assistStrike = applyAssistFollowUp();
      }

      if (aHp > 0 && strikeA.lifestealHeal > 0) {
        aHp = clamp(aHp + strikeA.lifestealHeal, 0, aMaxHp);
      }
      if (dHp > 0 && strikeB.lifestealHeal > 0) {
        dHp = clamp(dHp + strikeB.lifestealHeal, 0, dMaxHp);
      }
    }

    return {
      isHeroVsHero: isHeroVsHero,
      attackerStrike: strikeA,
      defenderStrike: strikeB,
      assistStrike: assistStrike,
      attackerAfter: {
        hp: aHp,
        armor: aArmor,
        shield: aShield,
        hpLost: Math.max(0, safeInt(attacker && attacker.hp, 0) - aHp),
        died: aHp <= 0
      },
      defenderAfter: {
        hp: dHp,
        armor: dArmor,
        shield: dShield,
        hpLost: Math.max(0, safeInt(defender && defender.hp, 0) - dHp),
        died: dHp <= 0
      }
    };
  }

  /**
   * Computes a hero's Chronicle Score (`SCORE` victory & Leaderboard ranking).
   * @param {Object} hero
   * @param {Object} [state]
   * @returns {number}
   */
  function computeHeroScore(hero, state) {
    if (!hero) return 0;
    var w = VICTORY_CONFIG.SCORE.weights;
    var suzerainCount = safeInt(hero.suzerainCount, 0);
    if (state && Array.isArray(state.cityStates)) {
      suzerainCount = 0;
      for (var i = 0; i < state.cityStates.length; i++) {
        var c = state.cityStates[i];
        if (c && !c.isRuined && c.suzerainId === hero.id) suzerainCount++;
      }
    }

    var exploredRatio = typeof hero.exploredRatio === 'number' && Number.isFinite(hero.exploredRatio)
      ? Math.max(0, Math.min(1, hero.exploredRatio))
      : 0;

    var partBonusScore = Array.isArray(hero.relicParts) ? hero.relicParts.length * 35 : 0;
    var raidKillBonus = safeInt(hero.raidSlayerCount, 0) * 260;
    var vampireKillBonus = safeInt(hero.hiddenBossKills, 0) * (HIDDEN_BOSS_CONFIG.scoreBonusOnSlay || 1000);

    var score =
      clamp(hero.level, 1, 10) * w.perLevel +
      Math.max(0, safeInt(hero.heroKills, 0)) * w.perHeroKill +
      Math.max(0, safeInt(hero.bossKills, 0)) * w.perBossKill +
      (Array.isArray(hero.spiritRelics) ? hero.spiritRelics.length : 0) * w.perSpiritRelic +
      (Array.isArray(hero.equipments) ? hero.equipments.length : 0) * w.perGear +
      suzerainCount * w.perSuzerain +
      Math.max(0, safeInt(hero.monstersSlain, 0)) * w.perMonsterKill +
      Math.max(0, safeInt(hero.shrinesLooted, 0)) * w.perShrine +
      Math.max(0, safeInt(hero.questsCompleted, 0)) * w.perQuest +
      Math.floor(Math.max(0, safeInt(hero.gold, 0)) * w.goldFactor) +
      Math.round(exploredRatio * w.explorePercentFactor) +
      partBonusScore +
      raidKillBonus +
      vampireKillBonus;

    return Math.max(0, safeInt(score, 0));
  }

  function hasFeatQualification(hero) {
    // FEAT early victory is abolished — battles continue until the last surviving hero!
    if (!hero || !hero.alive || VICTORY_CONFIG.FEAT.deprecated) return false;
    var bossKills = Math.max(0, safeInt(hero.bossKills, 0));
    var relicCount = Array.isArray(hero.spiritRelics) ? hero.spiritRelics.length : 0;
    return (
      (bossKills >= VICTORY_CONFIG.FEAT.minBossKills && relicCount >= VICTORY_CONFIG.FEAT.minSpiritRelics) ||
      (bossKills >= VICTORY_CONFIG.FEAT.altMinBossKills && relicCount >= VICTORY_CONFIG.FEAT.altMinSpiritRelics)
    );
  }

  function isNearFeatQualification(hero) {
    if (!hero || !hero.alive || VICTORY_CONFIG.FEAT.deprecated || hasFeatQualification(hero)) return null;
    var bossKills = Math.max(0, safeInt(hero.bossKills, 0));
    var relicCount = Array.isArray(hero.spiritRelics) ? hero.spiritRelics.length : 0;

    var needBossA = Math.max(0, VICTORY_CONFIG.FEAT.minBossKills - bossKills);
    var needRelicA = Math.max(0, VICTORY_CONFIG.FEAT.minSpiritRelics - relicCount);
    if (needBossA + needRelicA === 1) {
      return needRelicA === 1 ? '영물 1개만 더 모으면' : '적룡 보스 1마리만 더 토벌하면';
    }

    var needBossB = Math.max(0, VICTORY_CONFIG.FEAT.altMinBossKills - bossKills);
    var needRelicB = Math.max(0, VICTORY_CONFIG.FEAT.altMinSpiritRelics - relicCount);
    if (needBossB + needRelicB === 1) {
      return needRelicB === 1 ? '영물 1개만 더 모으면' : '적룡 보스 1마리만 더 토벌하면';
    }

    if (relicCount >= VICTORY_CONFIG.FEAT.minSpiritRelics - 1 && bossKills >= 1) {
      return '영물 ' + relicCount + '개 확보 중 — 보스/영물 1개만 추가하면';
    }
    return null;
  }

  function getVictoryImminenceAlerts(state) {
    var alerts = [];
    if (!state || !Array.isArray(state.heroes)) return alerts;

    var aliveHeroes = [];
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i] && state.heroes[i].alive) aliveHeroes.push(state.heroes[i]);
    }

    for (var hIdx = 0; hIdx < aliveHeroes.length; hIdx++) {
      var h = aliveHeroes[hIdx];
      var suzCount = 0;
      var suzCities = [];
      var nearSuzCity = null;
      var suzThreshold = CITY_STATE_CONFIG.suzerainThreshold || 40;
      if (Array.isArray(state.cityStates)) {
        for (var c = 0; c < state.cityStates.length; c++) {
          var cs = state.cityStates[c];
          if (!cs || cs.isRuined) continue;
          if (cs.suzerainId === h.id) {
            suzCount++;
            suzCities.push(cs);
          } else if (cs.favorByHero) {
            var hFav = safeInt(cs.favorByHero[h.id], 0);
            var curSuzFav = cs.suzerainId ? safeInt(cs.favorByHero[cs.suzerainId], 0) : 0;
            var needFav = Math.max(suzThreshold, curSuzFav + 1) - hFav;
            if (hFav >= 24 && needFav > 0 && needFav <= 20) {
              if (!nearSuzCity || needFav < nearSuzCity.needFav) {
                nearSuzCity = { city: cs, fav: hFav, needFav: needFav };
              }
            }
          }
        }
      }

      var ascTurns = safeInt(h.ascensionTurns, 0);
      var ascReq = VICTORY_CONFIG.FEAT.ascensionTurnsRequired || 6;
      if (hasFeatQualification(h) || ascTurns > 0) {
        alerts.push({
          severity: 'CRITICAL',
          type: 'FEAT_COUNTDOWN',
          heroId: h.id,
          heroName: h.fullName || h.name,
          isPlayer: Boolean(h.isPlayer),
          x: h.x,
          y: h.y,
          text: '🚨 [영물 승리 카운트다운] ' + h.name + ' 대각성 진행 중 (' + ascTurns + '/' + ascReq + '턴) — 클릭해 추적·저지하세요!'
        });
      } else {
        var nearFeatMsg = isNearFeatQualification(h);
        if (nearFeatMsg) {
          alerts.push({
            severity: 'WARNING',
            type: 'FEAT_IMMINENT',
            heroId: h.id,
            heroName: h.fullName || h.name,
            isPlayer: Boolean(h.isPlayer),
            x: h.x,
            y: h.y,
            text: '⚠️ [영물 승리 임박] ' + h.name + ' — ' + nearFeatMsg + ' 영물 승리 각성이 시작됩니다!'
          });
        }
      }

      var dsTurns = safeInt(h.dragonSoulTurns, 0);
      if (dsTurns > 0) {
        alerts.push({
          severity: 'CRITICAL',
          type: 'DRAGON_SOUL_ACTIVE',
          heroId: h.id,
          heroName: h.fullName || h.name,
          isPlayer: Boolean(h.isPlayer),
          x: h.x,
          y: h.y,
          text: h.isPlayer
            ? '🔥 [용신의 화신 각성 중] 남은 ' + dsTurns + '턴 동안 매턴 첫 1칸 무료 이동(이속 2배) + 압도적 무력으로 라이벌을 제압하십시오!'
            : '🚨 [재앙 경보: 용신의 화신] ' + h.name + '이(가) 용의 힘을 흡수했습니다! (' + dsTurns + '턴 남음 · 이속 2배) — 소멸까지 도망치십시오!'
        });
      }

      var partCount = Array.isArray(h.relicParts) ? h.relicParts.length : 0;
      if (!h.pentagonForged && !heroHasPentagonRelic(h) && partCount === 4) {
        alerts.push({
          severity: 'WARNING',
          type: 'PENTAGON_IMMINENT',
          heroId: h.id,
          heroName: h.fullName || h.name,
          isPlayer: Boolean(h.isPlayer),
          x: h.x,
          y: h.y,
          text: '🌟 [오성 펜타곤 임박] ' + h.name + ' 성물 파츠 4/5 확보! 도시 1곳만 더 우호 50 달성 시 신화 영물 『오성신기 펜타곤』이 합체됩니다!'
        });
      }
    }

    if (state.centralRaid) {
      var cr = state.centralRaid;
      if (cr.status === 'ACTIVE') {
        var raidBoss = null;
        if (Array.isArray(state.monsters)) {
          for (var m = 0; m < state.monsters.length; m++) {
            if (state.monsters[m] && state.monsters[m].category === 'CENTRAL_RAID' && state.monsters[m].hp > 0) {
              raidBoss = state.monsters[m];
              break;
            }
          }
        }
        if (raidBoss) {
          var patText = cr.telegraph
            ? (cr.telegraph.type === 'BREATH' ? '🔥 정면 화염 브레스 예고!' : '💥 직선 폭주 돌진·넉백 예고!')
            : '⚡ 숨고르기 턴(장판 없음 · 안전 근접 찬스!) — 처치 시 30턴 용신의 화신!';
          alerts.push({
            severity: cr.telegraph ? 'CRITICAL' : 'WARNING',
            type: 'CENTRAL_RAID_ACTIVE',
            x: raidBoss.x,
            y: raidBoss.y,
            text: '🐲 [중앙 레이드] ' + raidBoss.name + ' (HP ' + raidBoss.hp + '/' + raidBoss.maxHp + ') — ' + patText
          });
        }
      } else if (cr.status === 'WARNING') {
        var leftRaid = Math.max(0, CENTRAL_RAID_CONFIG.spawnTurn - safeInt(state.turn, 1));
        alerts.push({
          severity: leftRaid <= 3 ? 'CRITICAL' : 'WARNING',
          type: 'CENTRAL_RAID_WARNING',
          x: CENTRAL_RAID_CONFIG.centerX,
          y: CENTRAL_RAID_CONFIG.centerY,
          text: '🌋 [중앙 레이드 전조] ' + leftRaid + '턴 뒤 맵 중앙(' + CENTRAL_RAID_CONFIG.centerX + ',' + CENTRAL_RAID_CONFIG.centerY + ')에 심연의 재앙룡 바하무트가 강림합니다!'
        });
      }
    }

    if (state.hiddenChallenge && state.hiddenChallenge.status === 'ACTIVE') {
      var vampBoss = null;
      if (Array.isArray(state.monsters)) {
        for (var vm = 0; vm < state.monsters.length; vm++) {
          if (state.monsters[vm] && state.monsters[vm].category === 'HIDDEN_BOSS' && state.monsters[vm].hp > 0) {
            vampBoss = state.monsters[vm];
            break;
          }
        }
      }
      if (vampBoss) {
        alerts.push({
          severity: 'CRITICAL',
          type: 'HIDDEN_VAMPIRE_ACTIVE',
          x: vampBoss.x,
          y: vampBoss.y,
          text: '🦇🩸 [히든 챌린지: 혈월의 진조] 『' + vampBoss.name + '』 (⚔️' + vampBoss.atk + ' 🛡️' + vampBoss.armor + ' ❤️' + vampBoss.hp + '/' + vampBoss.maxHp + ') 출현! 초월 스펙(용신·펜타곤·영물)을 갖춰 도전하세요!'
        });
      }
    } else if (state.continuedAfterVictory && state.centralRaid && state.centralRaid.status !== 'ACTIVE' && state.centralRaid.status !== 'SLAIN') {
      alerts.push({
        severity: 'WARNING',
        type: 'POST_VICTORY_CHALLENGE_GUIDE',
        x: CENTRAL_RAID_CONFIG.centerX,
        y: CENTRAL_RAID_CONFIG.centerY,
        text: '👑 [문명식 대륙 연장전] 영물과 펜타곤을 파밍하며 T' + CENTRAL_RAID_CONFIG.spawnTurn + ' 바하무트 솔플 및 히든 보스 『진조 뱀파이어』 토벌에 도전하세요!'
      });
    }

    if (aliveHeroes.length <= 3 && aliveHeroes.length >= 2) {
      var rivalLeft = null;
      for (var r = 0; r < aliveHeroes.length; r++) {
        if (!aliveHeroes[r].isPlayer) { rivalLeft = aliveHeroes[r]; break; }
      }
      var refH = rivalLeft || aliveHeroes[0];
      alerts.push({
        severity: aliveHeroes.length === 2 ? 'CRITICAL' : 'WARNING',
        type: 'DOMINATION_IMMINENT',
        heroId: refH.id,
        heroName: refH.name,
        isPlayer: Boolean(refH.isPlayer),
        x: refH.x,
        y: refH.y,
        text: '⚔️ [패권 결전 임박] 대륙 생존 영웅 단 ' + aliveHeroes.length + '명! 최후의 1인이 곧 결정됩니다!'
      });
    }

    if (safeInt(state.turn, 1) >= safeInt(state.maxTurns, 360) - 20) {
      var sortedByScore = aliveHeroes.slice().sort(function (a, b) {
        return computeHeroScore(b, state) - computeHeroScore(a, state);
      });
      if (sortedByScore.length > 0) {
        var leader = sortedByScore[0];
        var leftT = Math.max(0, safeInt(state.maxTurns, 360) - safeInt(state.turn, 1));
        alerts.push({
          severity: leftT <= 10 ? 'CRITICAL' : 'WARNING',
          type: 'SCORE_IMMINENT',
          heroId: leader.id,
          heroName: leader.name,
          isPlayer: Boolean(leader.isPlayer),
          x: leader.x,
          y: leader.y,
          text: '⏱️ [연대기 종료 ' + leftT + '턴 전] 현재 점수 1위: ' + leader.name + ' (' + computeHeroScore(leader, state) + '점)'
        });
      }
    }

    alerts.sort(function (a, b) {
      if (a.severity !== b.severity) return a.severity === 'CRITICAL' ? -1 : 1;
      return 0;
    });
    return alerts;
  }

  /**
   * Evaluates immediate non-turn-limit victory conditions (`DOMINATION`, `FEAT`, `DIPLOMATIC`) for a living hero.
   * @param {Object} hero
   * @param {Object} state
   * @returns {string|null} Victory type key or null
   */
  function checkHeroVictory(hero, state) {
    if (!hero || !hero.alive || !state) return null;

    // 1. DOMINATION: Sole surviving hero
    if (Array.isArray(state.heroes)) {
      var aliveCount = 0;
      var lastAliveId = null;
      for (var i = 0; i < state.heroes.length; i++) {
        if (state.heroes[i] && state.heroes[i].alive) {
          aliveCount++;
          lastAliveId = state.heroes[i].id;
        }
      }
      if (aliveCount === 1 && lastAliveId === hero.id) {
        return VICTORY_TYPES.DOMINATION;
      }
    }

    // 2. FEAT & DIPLOMATIC early victories are abolished — ONLY last-man-standing DOMINATION (or turn-limit SCORE) wins!
    return null;
  }

  // ============================================================================
  // 9. JSDOC STATE TREE & ENTITY CONTRACTS FOR ENGINE / UI / QA
  // ============================================================================

  /**
   * @typedef {Object} TileCell
   * @property {number} x
   * @property {number} y
   * @property {number} tileId - 0..15 (`TILE_TYPES`)
   * @property {number} fog - Player fog state: 0 (`UNEXPLORED`), 1 (`EXPLORED`), 2 (`VISIBLE`)
   * @property {string|null} trace - Indirect field trace message (e.g., "T24 - 닉스가 유물을 선점함")
   * @property {boolean} [hasTombstone] - True if a hero died here (`SPRITE_FRAMES.BOUNTY_SKULL`)
   * @property {number} [springCooldown] - Remaining cooldown turns for `HEALING_SPRING`
   * @property {string|null} [cityId]
   * @property {string|null} [spiritRelicId]
   */

  /**
   * @typedef {Object} HeroEntity
   * @property {string} id - Unique hero id (e.g. 'paladin'..'alchemist')
   * @property {string} classId
   * @property {string} name
   * @property {string} title
   * @property {string} fullName
   * @property {string} className
   * @property {boolean} isPlayer
   * @property {boolean} alive
   * @property {number} spriteFrame - 0..7
   * @property {string} combatRole - 'MARTIAL' | 'AGILE' | 'MYSTIC' | 'GUARDIAN'
   * @property {string} aiPersonality - 'AGGRESSIVE' | 'DIPLOMAT' | 'EXPLORER' | 'OPPORTUNIST'
   * @property {string} preferredVictory
   * @property {number} x
   * @property {number} y
   * @property {number} level - 1..10
   * @property {number} xp
   * @property {number} classBaseAtk
   * @property {number} classBaseMaxArmor
   * @property {number} classBaseMaxHp
   * @property {number} atk - Effective total ATK
   * @property {number} armor - Current armor pool; recovers gradually after combat ends
   * @property {number} maxArmor - Effective max armor
   * @property {number} hp - Current HP
   * @property {number} maxHp - Effective max HP
   * @property {boolean} shield - True if DIVINE_SHIELD is currently active
   * @property {string[]} keywords - Active combat keywords
   * @property {number} gold
   * @property {number} potions - Healing potions count (0..3)
   * @property {number} notoriety - Bounty gold on head (>= 100 triggers bounty hunters)
   * @property {Object[]} equipments - Cumulative looted standard gears (`100%` transferred on hero kill)
   * @property {Object|null} equippedGear - Highest-tier representative gear for UI display
   * @property {Object[]} spiritRelics - Unique Spirit Relics held (`50%` looted / `50%` vanished on hero kill)
   * @property {boolean} hasRelicAura - True when `spiritRelics.length >= 2` (exposes position globally)
   * @property {Object} heroPower - Hero Power definition
   * @property {number} powerCooldown - Remaining turns until Hero Power is ready (0 = ready)
   * @property {Object|null} tempBuff - Active temporary buff `{ atk, keywords, turnsLeft, bonusGoldOnKill, permHpOnKill }`
   * @property {Object.<string, number>} truces - Map of `otherHeroId -> remainingTruceTurns`
   * @property {number} coronationTurns - Consecutive turns holding >= 3 City-State suzerainties
   * @property {number} heroKills
   * @property {number} bossKills
   * @property {number} monstersSlain
   * @property {number} shrinesLooted
   * @property {number} questsCompleted
   * @property {number} exploredRatio - 0.0 ~ 1.0
   * @property {number|null} deathTurn
   * @property {string|null} killerName
   */

  /**
   * @typedef {Object} PostMortemChronicle
   * @property {Object} playerEpitaph - { heroId, fullName, className, deathTurn, killerName, levelReached, heroKills, bossKills, finalRank, summaryText }
   * @property {Object} winner - { heroId, name, fullName, className, isPlayer, victoryType, turn, level, atk, maxArmor, maxHp, spiritRelics, score }
   * @property {Array<{turn: number, category: string, text: string}>} aftermathEvents - >= 3 post-death continent events
   * @property {Array<Object>} heroFates - Length 8 array of all heroes' final fates & rankings
   */

  /**
   * @typedef {Object} GameState
   * @property {number} seed
   * @property {number} turn - 1..360
   * @property {number} maxTurns - 360
   * @property {string} status - 'PLAYING' | 'PLAYER_DEAD' | 'VICTORY' | 'POST_MORTEM_COMPLETE'
   * @property {number} width - 36
   * @property {number} height - 36
   * @property {TileCell[][]} grid - 36x36 2D grid (`grid[y][x]`)
   * @property {string} playerId
   * @property {HeroEntity[]} heroes - 8 heroes (1 player + 7 AI rivals)
   * @property {Object[]} monsters - Active wild monsters, camp leaders, and 3 Ancient Red Dragons
   * @property {Object[]} cityStates - 5 City-States with `favorByHero`, `suzerainId`, `quest`, `guard`, `isRuined`, `ruinedTurnsLeft`
   * @property {Object[]} worldRelics - Unclaimed Spirit Relics on the map (`revealedToAll: true`)
   * @property {Object[]} vanishedRelics - Spirit Relics permanently destroyed via the 50% hero-kill rule
   * @property {Object[]} broadcasts - Chronological World Broadcast log (`state.broadcasts`)
   * @property {Object|null} activeEncounter - Non-null when Player & AI Rival trigger direct 5-choice modal
   * @property {string|null} autoExploreStopReason - Populated when `AUTO_EXPLORE_STEP` halts
   * @property {Object|null} lastCombatResult - Latest 1v1 clash breakdown for Phaser animations & SFX
   * @property {Object|null} winner - Final continent sovereign summary
   * @property {PostMortemChronicle|null} postMortemChronicle - Auto-generated when player dies (and via `SIMULATE_POST_MORTEM`)
   */

  return Object.freeze({
    GAME_MODES: GAME_MODES,
    ABYSS_SPRITE_FRAMES: ABYSS_SPRITE_FRAMES,
    STAGE2_CONTRACT: STAGE2_CONTRACT,
    CASTLE_SPRITE_FRAMES: CASTLE_SPRITE_FRAMES,
    CASTLE_TILESET_FRAMES: CASTLE_TILESET_FRAMES,
    STAGE3_CONTRACT: STAGE3_CONTRACT,
    WORLD_CONFIG: WORLD_CONFIG,
    FOG_STATES: FOG_STATES,
    DIRECTIONS: DIRECTIONS,
    CARDINAL_DIRS: CARDINAL_DIRS,
    TILE_TYPES: TILE_TYPES,
    TILE_METADATA: TILE_METADATA,
    SPRITE_FRAMES: SPRITE_FRAMES,
    SPRITE_EXT_FRAMES: SPRITE_EXT_FRAMES,
    PROGRESSION: PROGRESSION,
    COMBAT_ROLES: COMBAT_ROLES,
    COMBAT_ROLE_LABELS: COMBAT_ROLE_LABELS,
    CLASS_AFFINITY: CLASS_AFFINITY,
    AFFINITY_BONUS: AFFINITY_BONUS,
    KEYWORDS: KEYWORDS,
    KEYWORD_LABELS: KEYWORD_LABELS,
    COMBAT_RULES: COMBAT_RULES,
    RELIC_CATCHUP_CONFIG: RELIC_CATCHUP_CONFIG,
    AI_PERSONALITIES: AI_PERSONALITIES,
    AI_PERSONALITY_LABELS: AI_PERSONALITY_LABELS,
    HERO_CLASSES: HERO_CLASSES,
    HERO_BY_ID: HERO_BY_ID,
    GEAR_CATALOG: GEAR_CATALOG,
    GEAR_BY_ID: GEAR_BY_ID,
    SPIRIT_DESCENT_TURNS: SPIRIT_DESCENT_TURNS,
    RELIC_AURA_THRESHOLD: RELIC_AURA_THRESHOLD,
    SPIRIT_RELICS: SPIRIT_RELICS,
    PENTAGON_RELIC: PENTAGON_RELIC,
    SPIRIT_RELIC_BY_ID: SPIRIT_RELIC_BY_ID,
    MONSTER_TEMPLATES: MONSTER_TEMPLATES,
    CITY_STATE_CONFIG: CITY_STATE_CONFIG,
    CITY_QUEST_TYPES: CITY_QUEST_TYPES,
    CITY_SUB_ACTIONS: CITY_SUB_ACTIONS,
    CITY_STATES: CITY_STATES,
    RELIC_PART_BY_ID: RELIC_PART_BY_ID,
    COALITION_CONFIG: COALITION_CONFIG,
    CENTRAL_RAID_CONFIG: CENTRAL_RAID_CONFIG,
    HIDDEN_BOSS_CONFIG: HIDDEN_BOSS_CONFIG,
    LATE_GAME_CONFIG: LATE_GAME_CONFIG,
    IMPERIAL_CABINET_CITY: IMPERIAL_CABINET_CITY,
    ACTIONS: ACTIONS,
    AUTO_EXPLORE_STOP_REASONS: AUTO_EXPLORE_STOP_REASONS,
    ENCOUNTER_CHOICES: ENCOUNTER_CHOICES,
    ENCOUNTER_CHOICE_LIST: ENCOUNTER_CHOICE_LIST,
    BROADCAST_CATEGORIES: BROADCAST_CATEGORIES,
    VICTORY_TYPES: VICTORY_TYPES,
    PREFERRED_VICTORY_LABELS: PREFERRED_VICTORY_LABELS,
    VICTORY_CONFIG: VICTORY_CONFIG,

    // Pure Helpers
    safeInt: safeInt,
    clamp: clamp,
    inBounds: inBounds,
    manhattanDist: manhattanDist,
    chebyshevDist: chebyshevDist,
    monsterOccupiesTile: monsterOccupiesTile,
    chebyshevDistToEntity: chebyshevDistToEntity,
    manhattanDistToEntity: manhattanDistToEntity,
    isTilePassable: isTilePassable,
    createSeededRng: createSeededRng,
    getLevelForXp: getLevelForXp,
    getNextLevelXpThreshold: getNextLevelXpThreshold,
    getAffinityAdvantage: getAffinityAdvantage,
    computeEquipmentBonuses: computeEquipmentBonuses,
    computeSpiritRelicBonuses: computeSpiritRelicBonuses,
    heroHasPentagonRelic: heroHasPentagonRelic,
    computeRelicPartBonuses: computeRelicPartBonuses,
    computeHeroEffectiveStats: computeHeroEffectiveStats,
    computeHeroCombatPower: computeHeroCombatPower,
    previewSingleHit: previewSingleHit,
    previewClash: previewClash,
    computeHeroScore: computeHeroScore,
    hasFeatQualification: hasFeatQualification,
    isNearFeatQualification: isNearFeatQualification,
    getVictoryImminenceAlerts: getVictoryImminenceAlerts,
    checkHeroVictory: checkHeroVictory
  });
});
