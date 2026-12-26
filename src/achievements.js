/**
 * Other Heroes (그 외의 영웅들) — Phase 1 (v1.5) Achievements & Cosmetics Meta Module (`src/achievements.js`)
 * Pure cosmetic & meta-progression UMD module. Zero impact on combat balance or deterministic engine.
 * Zero-CORS UMD: Safe in Browser (`file://`) and Node.js (`require`).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesAchievements = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesAchievements = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var STORAGE_KEY = 'other_heroes_meta_v1';

  // ============================================================================
  // 1. COSMETICS CATALOG (Pure Visual & Audio Rewards)
  // ============================================================================

  var HERO_SKINS = Object.freeze({
    paladin: Object.freeze([
      Object.freeze({ id: 'default', name: '기본 외형', tint: null, auraColor: null, sparkColor: null }),
      Object.freeze({ id: 'skin_paladin_gold', name: '황금 갑주 성기사', tint: 0xfff3c4, auraColor: 0xffb703, sparkColor: 0xfffbeb, unlockBy: 'master_paladin' })
    ]),
    berserker: Object.freeze([
      Object.freeze({ id: 'default', name: '기본 외형', tint: null, auraColor: null, sparkColor: null }),
      Object.freeze({ id: 'skin_berserker_blood', name: '혈월 광전사', tint: 0xffccd5, auraColor: 0xe11d48, sparkColor: 0xfde68a, unlockBy: 'master_berserker' })
    ]),
    rogue: Object.freeze([
      Object.freeze({ id: 'default', name: '기본 외형', tint: null, auraColor: null, sparkColor: null }),
      Object.freeze({ id: 'skin_rogue_abyss', name: '심연 그림자 닉스', tint: 0xe9d5ff, auraColor: 0x8b5cf6, sparkColor: 0xf5f3ff, unlockBy: 'master_rogue' })
    ]),
    archmage: Object.freeze([
      Object.freeze({ id: 'default', name: '기본 외형', tint: null, auraColor: null, sparkColor: null }),
      Object.freeze({ id: 'skin_archmage_nebula', name: '성운의 대현자', tint: 0xdbf4ff, auraColor: 0x22d3ee, sparkColor: 0xe0f2fe, unlockBy: 'master_archmage' })
    ]),
    ranger: Object.freeze([
      Object.freeze({ id: 'default', name: '기본 외형', tint: null, auraColor: null, sparkColor: null }),
      Object.freeze({ id: 'skin_ranger_silver', name: '백은빛 숲의 감시자', tint: 0xd1fae5, auraColor: 0x10b981, sparkColor: 0xfef3c7, unlockBy: 'master_ranger' })
    ]),
    diplomat: Object.freeze([
      Object.freeze({ id: 'default', name: '기본 외형', tint: null, auraColor: null, sparkColor: null }),
      Object.freeze({ id: 'skin_diplomat_imperial', name: '제국 대재상', tint: 0xfef3c7, auraColor: 0xf59e0b, sparkColor: 0xfef9c3, unlockBy: 'master_diplomat' })
    ]),
    darkknight: Object.freeze([
      Object.freeze({ id: 'default', name: '기본 외형', tint: null, auraColor: null, sparkColor: null }),
      Object.freeze({ id: 'skin_darkknight_wraith', name: '망령 군주', tint: 0xccfbf1, auraColor: 0x14b8a6, sparkColor: 0xa78bfa, unlockBy: 'master_darkknight' })
    ]),
    alchemist: Object.freeze([
      Object.freeze({ id: 'default', name: '기본 외형', tint: null, auraColor: null, sparkColor: null }),
      Object.freeze({ id: 'skin_alchemist_sage', name: '현자의 돌 연금술사', tint: 0xffedd5, auraColor: 0xf59e0b, sparkColor: 0xfef08a, unlockBy: 'master_alchemist' })
    ])
  });

  var FOOT_AURAS = Object.freeze([
    Object.freeze({ id: 'default', name: '기본 에메랄드 링', color: 0x52f2a8, ring2Color: 0x34d399, glowColor: null, sparkColor: null, width: 3 }),
    Object.freeze({ id: 'aura_gold_crown', name: '황금 왕관 링', color: 0xffe599, ring2Color: 0xffb703, glowColor: 0xfef3c7, sparkColor: 0xfffbeb, width: 3.4, unlockBy: 'win_normal' }),
    Object.freeze({ id: 'aura_pentagon', name: '오성 마법진', color: 0x22d3ee, ring2Color: 0x818cf8, glowColor: 0xbae6fd, sparkColor: 0xe0f2fe, width: 3.6, unlockBy: 'feat_pentagon' }),
    Object.freeze({ id: 'aura_relic_res', name: '영물 공명 링', color: 0xc084fc, ring2Color: 0xf472b6, glowColor: 0xf5d0fe, sparkColor: 0xfff1f2, width: 3.5, unlockBy: 'feat_relic_hunter' })
  ]);

  var HIT_VFXS = Object.freeze([
    Object.freeze({ id: 'default', name: '기본 타격', tint: null, sparkColor: null }),
    Object.freeze({ id: 'vfx_gold_bolt', name: '황금 번개 슬래시', tint: 0xffe599, sparkColor: 0x38bdf8, unlockBy: 'win_hard' }),
    Object.freeze({ id: 'vfx_dragon_flame', name: '용염 슬래시', tint: 0xfb923c, sparkColor: 0xfef08a, unlockBy: 'feat_bahamut' }),
    Object.freeze({ id: 'vfx_blood_moon', name: '혈월 참격', tint: 0xfb7185, sparkColor: 0xc084fc, unlockBy: 'feat_nosferatu' }),
    Object.freeze({ id: 'vfx_phoenix_flash', name: '불사조 섬광', tint: 0xfde047, sparkColor: 0xfb7185, unlockBy: 'feat_survivor' })
  ]);

  var TITLES = Object.freeze([
    Object.freeze({ id: 'none', name: '칭호 없음', label: '' }),
    Object.freeze({ id: 'title_pioneer', name: '대륙의 개척자', label: '[대륙의 개척자]', unlockBy: 'win_easy' }),
    Object.freeze({ id: 'title_immortal', name: '불멸의 정복왕', label: '[불멸의 정복왕]', unlockBy: 'win_hard' }),
    Object.freeze({ id: 'title_dragonslayer', name: '용살자', label: '[용살자]', unlockBy: 'feat_bahamut' }),
    Object.freeze({ id: 'title_vampireslayer', name: '진조 토벌자', label: '[진조 토벌자]', unlockBy: 'feat_nosferatu' }),
    Object.freeze({ id: 'title_peace', name: '평화의 군주', label: '[평화의 군주]', unlockBy: 'feat_peaceful_win' }),
    Object.freeze({ id: 'title_bond', name: '신뢰의 맹주', label: '[신뢰의 맹주]', unlockBy: 'feat_blood_bond' }),
    Object.freeze({ id: 'title_suzerain', name: '만국의 종주', label: '[만국의 종주]', unlockBy: 'feat_city_emperor' })
  ]);

  var FANFARES = Object.freeze([
    Object.freeze({ id: 'default', name: '기본 16-bit 팡파르' }),
    Object.freeze({ id: 'royal_organ', name: '왕실 오르간 팡파르', unlockBy: 'feat_peaceful_win' }),
    Object.freeze({ id: 'classic_chronicle', name: '고전 연대기 테마', unlockBy: 'feat_chronicle' })
  ]);

  // ============================================================================
  // 2. ACHIEVEMENTS CATALOG (20 Achievements)
  // ============================================================================

  var ACHIEVEMENTS = Object.freeze([
    // Difficulty Mastery (3)
    Object.freeze({ id: 'win_easy', category: 'DIFFICULTY', icon: '🏆', name: '아르카디아의 개척자', desc: '쉬움(EASY) 이상 난이도로 첫 우승', rewardText: '칭호 [대륙의 개척자]' }),
    Object.freeze({ id: 'win_normal', category: 'DIFFICULTY', icon: '👑', name: '아르카디아의 패자', desc: '보통(NORMAL) 이상 난이도로 우승', rewardText: '발밑 오라: 황금 왕관 링' }),
    Object.freeze({ id: 'win_hard', category: 'DIFFICULTY', icon: '⚡', name: '불멸의 정복왕', desc: '어려움(HARD) 난이도로 우승', rewardText: '타격 VFX: 황금 번개 슬래시 · 칭호 [불멸의 정복왕]' }),

    // Hero Mastery (8)
    Object.freeze({ id: 'master_paladin', category: 'HERO', heroId: 'paladin', icon: '🛡️', name: '성기사 마스터', desc: '레온하르트로 대륙 우승', rewardText: '스킨: 황금 갑주 성기사' }),
    Object.freeze({ id: 'master_berserker', category: 'HERO', heroId: 'berserker', icon: '🪓', name: '광전사 마스터', desc: '카르간으로 대륙 우승', rewardText: '스킨: 혈월 광전사' }),
    Object.freeze({ id: 'master_rogue', category: 'HERO', heroId: 'rogue', icon: '🗡️', name: '도적 마스터', desc: '닉스로 대륙 우승', rewardText: '스킨: 심연 그림자 닉스' }),
    Object.freeze({ id: 'master_archmage', category: 'HERO', heroId: 'archmage', icon: '🔮', name: '대마도사 마스터', desc: '이졸데로 대륙 우승', rewardText: '스킨: 성운의 대현자' }),
    Object.freeze({ id: 'master_ranger', category: 'HERO', heroId: 'ranger', icon: '🏹', name: '정찰가 마스터', desc: '실반으로 대륙 우승', rewardText: '스킨: 백은빛 숲의 감시자' }),
    Object.freeze({ id: 'master_diplomat', category: 'HERO', heroId: 'diplomat', icon: '📜', name: '외교관 마스터', desc: '발렌틴 경으로 대륙 우승', rewardText: '스킨: 제국 대재상' }),
    Object.freeze({ id: 'master_darkknight', category: 'HERO', heroId: 'darkknight', icon: '💀', name: '암흑기사 마스터', desc: '벨리온으로 대륙 우승', rewardText: '스킨: 망령 군주' }),
    Object.freeze({ id: 'master_alchemist', category: 'HERO', heroId: 'alchemist', icon: '⚗️', name: '연금술사 마스터', desc: '오르비스로 대륙 우승', rewardText: '스킨: 현자의 돌 연금술사' }),

    // Feats, Combat & Diplomacy (9)
    Object.freeze({ id: 'feat_pentagon', category: 'FEAT', icon: '★', name: '오성신기의 주인', desc: '5대 도시 성물 파츠로 『오성신기 펜타곤』 합체', rewardText: '발밑 오라: 오성 마법진' }),
    Object.freeze({ id: 'feat_bahamut', category: 'FEAT', icon: '🐉', name: '용살자', desc: '『심연의 재앙룡 바하무트』 막타 토벌', rewardText: '타격 VFX: 용염 슬래시 · 칭호 [용살자]' }),
    Object.freeze({ id: 'feat_nosferatu', category: 'FEAT', icon: '🦇', name: '혈월을 베는 자', desc: '히든 보스 『진조 노스페라투』 토벌', rewardText: '타격 VFX: 혈월 참격 · 칭호 [진조 토벌자]' }),
    Object.freeze({ id: 'feat_peaceful_win', category: 'FEAT', icon: '🕊️', name: '피 없는 대관식', desc: '도시 약탈 0회 · 현상금 0G 상태로 우승', rewardText: '팡파르: 왕실 오르간 · 칭호 [평화의 군주]' }),
    Object.freeze({ id: 'feat_blood_bond', category: 'FEAT', icon: '🤝', name: '피로 맺은 전우', desc: '동맹·연합 공동 토벌로 호감도 60 이상 달성', rewardText: '칭호 [신뢰의 맹주]' }),
    Object.freeze({ id: 'feat_relic_hunter', category: 'FEAT', icon: '💎', name: '고대 영물 수집가', desc: '한 판에서 고대 영물 3개 이상 동시 보유', rewardText: '발밑 오라: 영물 공명 링' }),
    Object.freeze({ id: 'feat_city_emperor', category: 'FEAT', icon: '🏰', name: '대륙의 종주', desc: '한 판에서 도시국가 3곳 이상 동시 종주국 달성', rewardText: '칭호 [만국의 종주]' }),
    Object.freeze({ id: 'feat_survivor', category: 'FEAT', icon: '🔥', name: '역전의 명수', desc: 'HP 15% 이하 상태로 라이벌 또는 보스 격파', rewardText: '타격 VFX: 불사조 섬광' }),
    Object.freeze({ id: 'feat_chronicle', category: 'FEAT', icon: '📖', name: '역사의 목격자', desc: '영구 탈락 후 사후 대륙 연대기 결산 도달', rewardText: '팡파르: 고전 연대기 테마' })
  ]);

  var ACHIEVEMENT_BY_ID = {};
  for (var ai = 0; ai < ACHIEVEMENTS.length; ai++) {
    ACHIEVEMENT_BY_ID[ACHIEVEMENTS[ai].id] = ACHIEVEMENTS[ai];
  }

  // ============================================================================
  // 3. PERSISTENT META STORAGE (Safe localStorage + In-Memory Fallback)
  // ============================================================================

  function createDefaultMeta() {
    return {
      version: 1,
      unlocked: {},
      stats: {
        gamesPlayed: 0,
        wins: 0,
        bahamutKills: 0,
        nosferatuKills: 0,
        pentagonsForged: 0
      },
      equipped: {
        skinsByHero: {},
        footAura: 'default',
        hitVfx: 'default',
        title: 'none',
        fanfare: 'default'
      }
    };
  }

  var memoryMeta = null;

  function normalizeMeta(raw) {
    var base = createDefaultMeta();
    if (!raw || typeof raw !== 'object') return base;
    if (raw.unlocked && typeof raw.unlocked === 'object') {
      var uKeys = Object.keys(raw.unlocked);
      for (var i = 0; i < uKeys.length; i++) {
        if (ACHIEVEMENT_BY_ID[uKeys[i]]) {
          base.unlocked[uKeys[i]] = raw.unlocked[uKeys[i]];
        }
      }
    }
    if (raw.stats && typeof raw.stats === 'object') {
      base.stats.gamesPlayed = Math.max(0, Number(raw.stats.gamesPlayed) || 0);
      base.stats.wins = Math.max(0, Number(raw.stats.wins) || 0);
      base.stats.bahamutKills = Math.max(0, Number(raw.stats.bahamutKills) || 0);
      base.stats.nosferatuKills = Math.max(0, Number(raw.stats.nosferatuKills) || 0);
      base.stats.pentagonsForged = Math.max(0, Number(raw.stats.pentagonsForged) || 0);
    }
    if (raw.equipped && typeof raw.equipped === 'object') {
      if (raw.equipped.skinsByHero && typeof raw.equipped.skinsByHero === 'object') {
        base.equipped.skinsByHero = Object.assign({}, raw.equipped.skinsByHero);
      }
      if (typeof raw.equipped.footAura === 'string') base.equipped.footAura = raw.equipped.footAura;
      if (typeof raw.equipped.hitVfx === 'string') base.equipped.hitVfx = raw.equipped.hitVfx;
      if (typeof raw.equipped.title === 'string') base.equipped.title = raw.equipped.title;
      if (typeof raw.equipped.fanfare === 'string') base.equipped.fanfare = raw.equipped.fanfare;
    }
    return base;
  }

  function loadMeta() {
    if (memoryMeta) return memoryMeta;
    try {
      if (typeof localStorage !== 'undefined') {
        var str = localStorage.getItem(STORAGE_KEY);
        if (str) {
          memoryMeta = normalizeMeta(JSON.parse(str));
          return memoryMeta;
        }
      }
    } catch (e) {
      // Private browsing or blocked storage fallback
    }
    memoryMeta = createDefaultMeta();
    return memoryMeta;
  }

  function saveMeta(meta) {
    memoryMeta = normalizeMeta(meta);
    try {
      if (typeof localStorage !== 'undefined') {
        localStorage.setItem(STORAGE_KEY, JSON.stringify(memoryMeta));
      }
    } catch (e) {
      // Ignore storage quota / privacy errors
    }
    return memoryMeta;
  }

  function isUnlocked(achId) {
    var meta = loadMeta();
    return Boolean(meta.unlocked && meta.unlocked[achId]);
  }

  function isCosmeticUnlocked(item) {
    if (!item || !item.unlockBy) return true;
    return isUnlocked(item.unlockBy);
  }

  function unlockAchievement(achId, context) {
    if (!ACHIEVEMENT_BY_ID[achId]) return null;
    var meta = loadMeta();
    if (meta.unlocked[achId]) return null;
    meta.unlocked[achId] = {
      unlockedAt: new Date().toISOString(),
      seed: context && context.seed ? context.seed : 0,
      heroId: context && context.heroId ? context.heroId : ''
    };
    saveMeta(meta);
    return ACHIEVEMENT_BY_ID[achId];
  }

  // ============================================================================
  // 4. PROGRESS EVALUATION ENGINE
  // ============================================================================

  function getPlayerHero(state) {
    if (!state || !Array.isArray(state.heroes)) return null;
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (h && (h.isPlayer || h.id === state.playerId)) return h;
    }
    return state.heroes[0] || null;
  }

  function countPlayerSuzerain(state, playerId) {
    if (!state || !Array.isArray(state.cityStates)) return 0;
    var count = 0;
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c && !c.isRuined && c.suzerainId === playerId) count++;
    }
    return count;
  }

  function getMaxAllyBond(hero) {
    if (!hero || !hero.allyBonds) return 0;
    var keys = Object.keys(hero.allyBonds);
    var maxVal = 0;
    for (var i = 0; i < keys.length; i++) {
      var v = Number(hero.allyBonds[keys[i]]) || 0;
      if (v > maxVal) maxVal = v;
    }
    return maxVal;
  }

  function evaluateProgress(prevState, nextState) {
    var newlyUnlocked = [];
    if (!nextState) return { newlyUnlocked: newlyUnlocked };

    var player = getPlayerHero(nextState);
    var prevPlayer = prevState ? getPlayerHero(prevState) : null;
    if (!player) return { newlyUnlocked: newlyUnlocked };

    var ctx = { seed: nextState.seed || 0, heroId: player.classId || player.id || '' };
    var statsDelta = { wins: 0, bahamutKills: 0, nosferatuKills: 0, pentagonsForged: 0 };

    function tryUnlock(id) {
      var ach = unlockAchievement(id, ctx);
      if (ach) newlyUnlocked.push(ach);
    }

    // 1. Pentagon Forged
    if (player.pentagonForged && (!prevPlayer || !prevPlayer.pentagonForged)) {
      statsDelta.pentagonsForged += 1;
      tryUnlock('feat_pentagon');
    }

    // 2. Bahamut Slain
    var prevRaidKills = prevPlayer ? (Number(prevPlayer.raidSlayerCount) || 0) : 0;
    var nextRaidKills = Number(player.raidSlayerCount) || 0;
    if (nextRaidKills > prevRaidKills) {
      statsDelta.bahamutKills += (nextRaidKills - prevRaidKills);
      tryUnlock('feat_bahamut');
    }

    // 3. Hidden Boss Nosferatu Slain
    var prevHiddenKills = prevPlayer ? (Number(prevPlayer.hiddenBossKills) || 0) : 0;
    var nextHiddenKills = Number(player.hiddenBossKills) || 0;
    if (nextHiddenKills > prevHiddenKills) {
      statsDelta.nosferatuKills += (nextHiddenKills - prevHiddenKills);
      tryUnlock('feat_nosferatu');
    }

    // 4. Ally Bond >= 60
    if (getMaxAllyBond(player) >= 60) {
      tryUnlock('feat_blood_bond');
    }

    // 5. 3+ Spirit Relics Held Simultaneously
    if (Array.isArray(player.spiritRelics) && player.spiritRelics.length >= 3) {
      tryUnlock('feat_relic_hunter');
    }

    // 6. 3+ City-State Suzerainties Simultaneously
    if (countPlayerSuzerain(nextState, player.id) >= 3) {
      tryUnlock('feat_city_emperor');
    }

    // 7. Survivor Comeback: killed a rival or boss while at <= 15% HP
    var prevKills = prevPlayer ? ((Number(prevPlayer.heroKills) || 0) + (Number(prevPlayer.bossKills) || 0)) : 0;
    var nextKills = (Number(player.heroKills) || 0) + (Number(player.bossKills) || 0);
    if (player.alive && nextKills > prevKills && player.maxHp > 0 && (player.hp / player.maxHp) <= 0.15) {
      tryUnlock('feat_survivor');
    }

    // 8. Victory Achievements
    var justWon = nextState.status === 'VICTORY' &&
      nextState.winner && nextState.winner.isPlayer &&
      (!prevState || prevState.status !== 'VICTORY');
    if (justWon) {
      statsDelta.wins += 1;

      var diff = String(nextState.difficulty || 'NORMAL').toUpperCase();
      tryUnlock('win_easy');
      if (diff === 'NORMAL' || diff === 'HARD') tryUnlock('win_normal');
      if (diff === 'HARD') tryUnlock('win_hard');

      var heroClass = player.classId || '';
      if (heroClass && ACHIEVEMENT_BY_ID['master_' + heroClass]) {
        tryUnlock('master_' + heroClass);
      }

      if ((Number(player.notoriety) || 0) <= 0 && (Number(player.citiesPlundered) || 0) <= 0) {
        tryUnlock('feat_peaceful_win');
      }
    }

    // 9. Post-Mortem Chronicle Witness
    var justPostMortem = nextState.status === 'POST_MORTEM_COMPLETE' &&
      (!prevState || prevState.status !== 'POST_MORTEM_COMPLETE');
    if (justPostMortem) {
      tryUnlock('feat_chronicle');
    }

    if (statsDelta.wins || statsDelta.bahamutKills || statsDelta.nosferatuKills || statsDelta.pentagonsForged) {
      var latestMeta = loadMeta();
      latestMeta.stats.wins += statsDelta.wins;
      latestMeta.stats.bahamutKills += statsDelta.bahamutKills;
      latestMeta.stats.nosferatuKills += statsDelta.nosferatuKills;
      latestMeta.stats.pentagonsForged += statsDelta.pentagonsForged;
      saveMeta(latestMeta);
    }

    return { newlyUnlocked: newlyUnlocked };
  }

  // ============================================================================
  // 5. EQUIP / QUERY / BACKUP API
  // ============================================================================

  function findById(list, id) {
    if (!Array.isArray(list)) return null;
    for (var i = 0; i < list.length; i++) {
      if (list[i].id === id) return list[i];
    }
    return list[0] || null;
  }

  function getEquippedCosmetics(heroClassId) {
    var meta = loadMeta();
    var eq = meta.equipped || {};
    var skinList = HERO_SKINS[heroClassId] || [];
    var chosenSkinId = (eq.skinsByHero && eq.skinsByHero[heroClassId]) || 'default';
    var skin = findById(skinList, chosenSkinId);
    if (skin && !isCosmeticUnlocked(skin)) skin = skinList[0] || { id: 'default', name: '기본 외형', tint: null, auraColor: null };

    var footAura = findById(FOOT_AURAS, eq.footAura || 'default');
    if (footAura && !isCosmeticUnlocked(footAura)) footAura = FOOT_AURAS[0];

    var hitVfx = findById(HIT_VFXS, eq.hitVfx || 'default');
    if (hitVfx && !isCosmeticUnlocked(hitVfx)) hitVfx = HIT_VFXS[0];

    var title = findById(TITLES, eq.title || 'none');
    if (title && !isCosmeticUnlocked(title)) title = TITLES[0];

    var fanfare = findById(FANFARES, eq.fanfare || 'default');
    if (fanfare && !isCosmeticUnlocked(fanfare)) fanfare = FANFARES[0];

    return {
      skin: skin || { id: 'default', name: '기본 외형', tint: null, auraColor: null },
      footAura: footAura || FOOT_AURAS[0],
      hitVfx: hitVfx || HIT_VFXS[0],
      title: title || TITLES[0],
      fanfare: fanfare || FANFARES[0]
    };
  }

  function equipCosmetic(category, itemId, heroClassId) {
    var meta = loadMeta();
    if (category === 'skin' && heroClassId) {
      var sList = HERO_SKINS[heroClassId] || [];
      var sItem = findById(sList, itemId);
      if (!sItem || !isCosmeticUnlocked(sItem)) return false;
      meta.equipped.skinsByHero[heroClassId] = sItem.id;
    } else if (category === 'footAura') {
      var aItem = findById(FOOT_AURAS, itemId);
      if (!aItem || !isCosmeticUnlocked(aItem)) return false;
      meta.equipped.footAura = aItem.id;
    } else if (category === 'hitVfx') {
      var vItem = findById(HIT_VFXS, itemId);
      if (!vItem || !isCosmeticUnlocked(vItem)) return false;
      meta.equipped.hitVfx = vItem.id;
    } else if (category === 'title') {
      var tItem = findById(TITLES, itemId);
      if (!tItem || !isCosmeticUnlocked(tItem)) return false;
      meta.equipped.title = tItem.id;
    } else if (category === 'fanfare') {
      var fItem = findById(FANFARES, itemId);
      if (!fItem || !isCosmeticUnlocked(fItem)) return false;
      meta.equipped.fanfare = fItem.id;
    } else {
      return false;
    }
    saveMeta(meta);
    return true;
  }

  function getSummary() {
    var meta = loadMeta();
    var unlockedCount = Object.keys(meta.unlocked || {}).length;
    return {
      total: ACHIEVEMENTS.length,
      unlockedCount: unlockedCount,
      meta: meta
    };
  }

  function exportMetaJson() {
    return JSON.stringify(loadMeta(), null, 2);
  }

  function importMetaJson(rawStr) {
    try {
      var parsed = JSON.parse(String(rawStr || ''));
      saveMeta(parsed);
      return true;
    } catch (e) {
      return false;
    }
  }

  return Object.freeze({
    STORAGE_KEY: STORAGE_KEY,
    ACHIEVEMENTS: ACHIEVEMENTS,
    HERO_SKINS: HERO_SKINS,
    FOOT_AURAS: FOOT_AURAS,
    HIT_VFXS: HIT_VFXS,
    TITLES: TITLES,
    FANFARES: FANFARES,
    loadMeta: loadMeta,
    saveMeta: saveMeta,
    isUnlocked: isUnlocked,
    isCosmeticUnlocked: isCosmeticUnlocked,
    evaluateProgress: evaluateProgress,
    getEquippedCosmetics: getEquippedCosmetics,
    equipCosmetic: equipCosmetic,
    getSummary: getSummary,
    exportMetaJson: exportMetaJson,
    importMetaJson: importMetaJson
  });
});
