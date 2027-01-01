/**
 * Other Heroes (그 외의 영웅들) — Fake-MMO Continent HUD, Modals & Chronicle UI (`src/ui.js`)
 * Connects Pure Deterministic Engine (`OtherHeroesEngine`), Phaser 3 `WorldScene` (`OtherHeroesScene`),
 * and 16-Bit Web Audio Synthesizer (`OtherHeroesAudio`).
 * Zero-CORS UMD Module: Safe in both Browser (`file://`) and Node.js (`require`).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesUI = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesUI = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var STOP_REASON_KO = {
    RIVAL_SPOTTED: '경쟁 영웅 포착 — 탐험 중지',
    DANGEROUS_ENEMY_SPOTTED: '강적 포착 — 탐험 중지',
    ENCOUNTER_TRIGGERED: '라이벌 조우',
    ADJACENT_CITY_OR_BOSS: '도시·보스 던전 인접',
    SPIRIT_RELIC_ADJACENT: '영물 제단 인접',
    HERO_POWER_READY: '영웅 능력 사용 타이밍 — [Space]로 발동하세요',
    LOW_HP: '체력 28% 이하 — 탐험 중지',
    NO_MORE_TARGETS: '미탐사 지형 없음'
  };

  var AUTO_TARGET_STEP_DELAY_MS = 135;

  var BROADCAST_CATEGORY_META = {
    SPIRIT_RELIC: { label: '영물 획득', cls: 'cat-gold', icon: '👑' },
    SPIRIT_DESCENT: { label: '영물 강림', cls: 'cat-gold', icon: '◆' },
    PENTAGON_FORGE: { label: '펜타곤 각성', cls: 'cat-gold', icon: '★' },
    DIPLOMACY: { label: '외교·종주', cls: 'cat-emerald', icon: '🏰' },
    COALITION: { label: '연합 협공', cls: 'cat-blue', icon: '⚑' },
    CORONATION_WARNING: { label: '대권 경보', cls: 'cat-crimson', icon: '!' },
    CENTRAL_RAID: { label: '중앙 레이드', cls: 'cat-crimson', icon: '◈' },
    HIDDEN_BOSS: { label: '히든 보스', cls: 'cat-crimson', icon: '◈' },
    DRAGON_SOUL: { label: '용신 각성', cls: 'cat-gold', icon: '◆' },
    PLUNDER: { label: '도시 약탈', cls: 'cat-crimson', icon: '×' },
    ALLIANCE: { label: '임시 동맹', cls: 'cat-blue', icon: '⚑' },
    BETRAYAL: { label: '동맹 배신', cls: 'cat-crimson', icon: '!' },
    HERO_SLAIN: { label: '영웅 탈락', cls: 'cat-crimson', icon: '†' },
    RELIC_VANISHED: { label: '영물 소멸', cls: 'cat-violet', icon: '·' },
    BOSS_SLAIN: { label: '보스 토벌', cls: 'cat-gold', icon: '★' },
    LEVEL_MILESTONE: { label: '성장', cls: 'cat-blue', icon: '▲' },
    VICTORY: { label: '대륙 제패', cls: 'cat-gold', icon: '👑' }
  };

  var MINIMAP_TERRAIN_COLORS = {
    0: '#3c6e37',  // PLAINS
    1: '#24522a',  // FOREST
    2: '#7a7e8a',  // MOUNTAIN
    3: '#59372c',  // WASTELAND
    4: '#1d4e89',  // WATER
    5: '#6d6a61',  // RUINS
    6: '#d4af37',  // SHRINE
    7: '#2dd4bf',  // HEALING_SPRING
    8: '#e05252',  // CITY_MILITARY
    9: '#eab308',  // CITY_COMMERCE
    10: '#5aa9e6', // CITY_MAGIC
    11: '#fde047', // CITY_FAITH
    12: '#fb923c', // CITY_INDUSTRY
    13: '#991b1b', // BANDIT_CAMP
    14: '#7f1d1d', // BOSS_DUNGEON
    15: '#451a1a'  // RUINED_CITY
  };

  var uiState = {
    initialized: false,
    gameState: null,
    rng: null,
    selectedStage: 1,
    selectedHeroClassId: 'paladin',
    currentSeed: 20260707,
    autoExploreTimer: null,
    isAutoExploring: false,
    autoTargetOrder: null,
    autoTargetTimer: null,
    targetingPower: false,
    targetingDash: false,
    activeCityModalId: null,
    chronicleFilter: 'ALL',
    chronicleDrawerOpen: false,
    mobileTab: 'map',
    mobileTopExpanded: false,
    intelSubTab: 'ranks',
    endingSubTab: 'summary',
    mobilePinnedTooltip: null,
    desktopCmdTab: 'command',
    lastBroadcastCount: 0,
    shownVictoryMilestones: {},
    endingShownForTurnStatus: null,
    terminalCinematicActive: false,
    terminalCinematicTimer: null,
    terminalSkipTimer: null,
    terminalCinematicState: null,
    chronicleRevealTimers: [],
    minimapCells: []
  };

  function getTypes() {
    if (root && root.OtherHeroesTypes) return root.OtherHeroesTypes;
    if (typeof require === 'function') {
      try { return require('./types.js'); } catch (e) { return null; }
    }
    return null;
  }

  function getEngine() {
    if (root && root.OtherHeroesEngine) return root.OtherHeroesEngine;
    if (typeof window !== 'undefined' && window.OtherHeroesEngine) return window.OtherHeroesEngine;
    if (typeof require === 'function') {
      try { return require('./engine.js'); } catch (e) { return null; }
    }
    return null;
  }

  function getAudio() {
    if (root && root.OtherHeroesAudio) return root.OtherHeroesAudio;
    return null;
  }

  function getSceneApi() {
    if (root && root.OtherHeroesScene) return root.OtherHeroesScene;
    return null;
  }

  function getAssetBundle() {
    if (root && root.SnowmanAssetBundle) return root.SnowmanAssetBundle;
    if (typeof window !== 'undefined' && window.SnowmanAssetBundle) return window.SnowmanAssetBundle;
    return null;
  }

  function escapeHtml(str) {
    if (str === null || str === undefined) return '';
    return String(str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function byId(id) {
    if (typeof document === 'undefined') return null;
    return document.getElementById(id);
  }

  /**
   * Generates inline style string for a 4x4 atlas CSS sprite (`spritesheet_clean` or `tileset_clean`).
   */
  function getAtlasSpriteStyle(atlasKey, frameIndex, sizePx) {
    var bundle = getAssetBundle();
    var T = getTypes();
    var safeFrame = T ? T.clamp(frameIndex, 0, 15) : Math.max(0, Math.min(15, Number(frameIndex) || 0));
    var col = safeFrame % 4;
    var row = Math.floor(safeFrame / 4);
    var posX = (col * 100) / 3;
    var posY = (row * 100) / 3;
    var uri = '';
    if (bundle && bundle.PNG_TEXTURES && bundle.PNG_TEXTURES[atlasKey]) {
      uri = bundle.PNG_TEXTURES[atlasKey].dataUri;
    }
    var sz = Number(sizePx) || 56;
    return (
      'width:' + sz + 'px;height:' + sz + 'px;' +
      (uri ? 'background-image:url(\'' + uri + '\');' : '') +
      'background-size:400% 400%;' +
      'background-position:' + posX.toFixed(4) + '% ' + posY.toFixed(4) + '%;'
    );
  }

  function getAbyssSpriteDataUri() {
    var ab = (typeof window !== 'undefined' && window.AbyssSpriteBundle) ? window.AbyssSpriteBundle : null;
    return (ab && ab.dataUri) ? ab.dataUri : '';
  }

  function getCastleSpriteDataUri() {
    var cb = (typeof window !== 'undefined' && window.CastleSpriteBundle) ? window.CastleSpriteBundle : null;
    return (cb && cb.dataUri) ? cb.dataUri : '';
  }

  function getCastleTileStyle(tileId, sizePx) {
    var cb = (typeof window !== 'undefined' && window.CastleSpriteBundle) ? window.CastleSpriteBundle : null;
    var uri = (cb && cb.tilesetDataUri) ? cb.tilesetDataUri : '';
    var safe = Math.max(0, Math.min(15, Math.trunc(Number(tileId) || 0)));
    var col = safe % 4;
    var row = Math.floor(safe / 4);
    var posX = (col * 100) / 3;
    var posY = (row * 100) / 3;
    var sz = Number(sizePx) || 64;
    return (
      'width:' + sz + 'px;height:' + sz + 'px;' +
      (uri ? 'background-image:url(\'' + uri + '\');' : '') +
      'background-size:400% 400%;' +
      'background-position:' + posX.toFixed(4) + '% ' + posY.toFixed(4) + '%;'
    );
  }

  function getAbyssTileStyle(tileId, sizePx) {
    var ab = (typeof window !== 'undefined' && window.AbyssSpriteBundle) ? window.AbyssSpriteBundle : null;
    var uri = (ab && ab.tilesetDataUri) ? ab.tilesetDataUri : '';
    var safe = Math.max(0, Math.min(15, Math.trunc(Number(tileId) || 0)));
    var col = safe % 4;
    var row = Math.floor(safe / 4);
    var posX = (col * 100) / 3;
    var posY = (row * 100) / 3;
    var sz = Number(sizePx) || 64;
    return (
      'width:' + sz + 'px;height:' + sz + 'px;' +
      (uri ? 'background-image:url(\'' + uri + '\');' : '') +
      'background-size:400% 400%;' +
      'background-position:' + posX.toFixed(4) + '% ' + posY.toFixed(4) + '%;'
    );
  }

  /**
   * Unified entity portrait style helper across Stage 1 & Stage 2:
   * Priority: abyssFrame (2x2 AbyssSpriteBundle) -> extFrame (4x4 spritesheet_ext_clean) -> spriteFrame (4x4 spritesheet_clean)
   */
  function getEntityPortraitStyle(entity, sizePx, fallbackFrame) {
    var sz = Number(sizePx) || 48;
    var cbUri = getCastleSpriteDataUri();
    if (cbUri && entity && typeof entity.castleFrame === 'number' && Number.isFinite(entity.castleFrame)) {
      var cf = Math.max(0, Math.min(3, Math.trunc(entity.castleFrame)));
      var ccol = cf % 2;
      var crow = Math.floor(cf / 2);
      return (
        'width:' + sz + 'px;height:' + sz + 'px;' +
        'background-image:url(\'' + cbUri + '\');' +
        'background-size:200% 200%;' +
        'background-position:' + (ccol * 100) + '% ' + (crow * 100) + '%;'
      );
    }
    var abUri = getAbyssSpriteDataUri();
    if (abUri && entity && typeof entity.abyssFrame === 'number' && Number.isFinite(entity.abyssFrame)) {
      var af = Math.max(0, Math.min(3, Math.trunc(entity.abyssFrame)));
      var acol = af % 2;
      var arow = Math.floor(af / 2);
      return (
        'width:' + sz + 'px;height:' + sz + 'px;' +
        'background-image:url(\'' + abUri + '\');' +
        'background-size:200% 200%;' +
        'background-position:' + (acol * 100) + '% ' + (arow * 100) + '%;'
      );
    }
    var bundle = getAssetBundle();
    var hasExt = Boolean(bundle && bundle.PNG_TEXTURES && bundle.PNG_TEXTURES.spritesheet_ext_clean);
    if (hasExt && entity && typeof entity.extFrame === 'number' && Number.isFinite(entity.extFrame)) {
      return getAtlasSpriteStyle('spritesheet_ext_clean', entity.extFrame, sz);
    }
    var baseFrame = (entity && typeof entity.spriteFrame === 'number' && Number.isFinite(entity.spriteFrame))
      ? entity.spriteFrame
      : (fallbackFrame !== undefined ? fallbackFrame : 0);
    return getAtlasSpriteStyle('spritesheet_clean', baseFrame, sz);
  }

  function applyEntityPortraitToElement(el, entity, fallbackFrame) {
    if (!el) return;
    var cbUri = getCastleSpriteDataUri();
    if (cbUri && entity && typeof entity.castleFrame === 'number' && Number.isFinite(entity.castleFrame)) {
      var cf = Math.max(0, Math.min(3, Math.trunc(entity.castleFrame)));
      var ccol = cf % 2;
      var crow = Math.floor(cf / 2);
      el.style.backgroundImage = 'url("' + cbUri + '")';
      el.style.backgroundSize = '200% 200%';
      el.style.backgroundPosition = (ccol * 100) + '% ' + (crow * 100) + '%';
      return;
    }
    var abUri = getAbyssSpriteDataUri();
    if (abUri && entity && typeof entity.abyssFrame === 'number' && Number.isFinite(entity.abyssFrame)) {
      var af = Math.max(0, Math.min(3, Math.trunc(entity.abyssFrame)));
      var acol = af % 2;
      var arow = Math.floor(af / 2);
      el.style.backgroundImage = 'url("' + abUri + '")';
      el.style.backgroundSize = '200% 200%';
      el.style.backgroundPosition = (acol * 100) + '% ' + (arow * 100) + '%';
      return;
    }
    var bundle = getAssetBundle();
    var hasExt = Boolean(bundle && bundle.PNG_TEXTURES && bundle.PNG_TEXTURES.spritesheet_ext_clean);
    if (hasExt && entity && typeof entity.extFrame === 'number' && Number.isFinite(entity.extFrame)) {
      applyAtlasSpriteToElement(el, 'spritesheet_ext_clean', entity.extFrame);
      return;
    }
    var baseFrame = (entity && typeof entity.spriteFrame === 'number' && Number.isFinite(entity.spriteFrame))
      ? entity.spriteFrame
      : (fallbackFrame !== undefined ? fallbackFrame : 0);
    applyAtlasSpriteToElement(el, 'spritesheet_clean', baseFrame);
  }

  function applyAtlasSpriteToElement(el, atlasKey, frameIndex) {
    if (!el) return;
    var bundle = getAssetBundle();
    var T = getTypes();
    var safeFrame = T ? T.clamp(frameIndex, 0, 15) : Math.max(0, Math.min(15, Number(frameIndex) || 0));
    var col = safeFrame % 4;
    var row = Math.floor(safeFrame / 4);
    if (bundle && bundle.PNG_TEXTURES && bundle.PNG_TEXTURES[atlasKey]) {
      el.style.backgroundImage = 'url("' + bundle.PNG_TEXTURES[atlasKey].dataUri + '")';
    }
    el.style.backgroundSize = '400% 400%';
    el.style.backgroundPosition = ((col * 100) / 3).toFixed(4) + '% ' + ((row * 100) / 3).toFixed(4) + '%';
  }

  // ============================================================================
  // STATE QUERY HELPERS
  // ============================================================================

  function getPlayerHero(state) {
    if (!state || !Array.isArray(state.heroes)) return null;
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (h && (h.isPlayer || h.id === state.playerId)) return h;
    }
    return state.heroes[0] || null;
  }

  function getHeroById(state, id) {
    if (!state || !id || !Array.isArray(state.heroes)) return null;
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i] && state.heroes[i].id === id) return state.heroes[i];
    }
    return null;
  }

  function getAdjacentInteractableCity(state) {
    var T = getTypes();
    var player = getPlayerHero(state);
    if (!T || !state || !player || !player.alive || !Array.isArray(state.cityStates)) return null;
    var best = null;
    var bestDist = 99;
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (!c || c.isRuined || c.isClosed) continue;
      var dist = T.manhattanDist(player.x, player.y, c.x, c.y);
      if (dist <= 1 && dist < bestDist) {
        best = c;
        bestDist = dist;
      }
    }
    return best;
  }

  function getVisibleTargetsInRange(state, range) {
    var T = getTypes();
    var player = getPlayerHero(state);
    if (!T || !state || !player || !player.alive) return [];
    var targets = [];

    if (Array.isArray(state.heroes)) {
      for (var i = 0; i < state.heroes.length; i++) {
        var r = state.heroes[i];
        if (!r || !r.alive || r.id === player.id) continue;
        var dH = T.manhattanDist(player.x, player.y, r.x, r.y);
        if (dH > range) continue;
        var hCell = state.grid && state.grid[r.y] ? state.grid[r.y][r.x] : null;
        if ((hCell && hCell.fog === T.FOG_STATES.VISIBLE) || r.hasRelicAura || T.safeInt(r.ascensionTurns, 0) > 0) {
          targets.push({ kind: 'HERO', id: r.id, name: r.name, x: r.x, y: r.y, hp: r.hp, dist: dH, priority: 2 });
        }
      }
    }

    if (Array.isArray(state.monsters)) {
      for (var m = 0; m < state.monsters.length; m++) {
        var mon = state.monsters[m];
        if (!mon || mon.alive === false || mon.hp <= 0) continue;
        var dM = T.manhattanDist(player.x, player.y, mon.x, mon.y);
        if (dM > range) continue;
        var mCell = state.grid && state.grid[mon.y] ? state.grid[mon.y][mon.x] : null;
        if (mCell && mCell.fog === T.FOG_STATES.VISIBLE) {
          targets.push({ kind: 'MONSTER', id: mon.id, name: mon.name, x: mon.x, y: mon.y, hp: mon.hp, dist: dM, priority: 1 });
        }
      }
    }

    targets.sort(function (a, b) {
      if (a.dist !== b.dist) return a.dist - b.dist;
      return b.priority - a.priority;
    });
    return targets;
  }

  function countHeroSuzerainties(state, heroId) {
    if (!state || !Array.isArray(state.cityStates)) return 0;
    var count = 0;
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c && !c.isRuined && c.suzerainId === heroId) count++;
    }
    return count;
  }

  // ============================================================================
  // TOAST NOTIFICATIONS
  // ============================================================================

  function isMobileViewport() {
    if (typeof window === 'undefined') return false;
    var clientW = typeof document !== 'undefined' && document.documentElement ? document.documentElement.clientWidth : 0;
    if (clientW > 0 && clientW <= 640) return true;
    return Boolean((window.matchMedia && window.matchMedia('(max-width: 640px)').matches) || window.innerWidth <= 640);
  }

  function setMobileTab(tabName) {
    var nextTab = tabName || 'map';
    if (nextTab === 'chronicle') {
      toggleChronicleDrawer(true);
      return;
    }
    if (uiState.chronicleDrawerOpen) {
      toggleChronicleDrawer(false);
    }
    uiState.mobileTab = nextTab;
    var layoutEl = byId('game-layout');
    if (layoutEl) {
      layoutEl.setAttribute('data-mobile-tab', nextTab);
    }
    var sheetTitleEl = byId('mobile-sheet-title');
    if (sheetTitleEl) {
      sheetTitleEl.textContent = nextTab === 'intel' ? '대륙 현황' : '영웅 · 장비 · 영물';
    }
    var intelSubBar = byId('intel-subtab-bar');
    if (intelSubBar) {
      intelSubBar.classList.toggle('hidden', nextTab !== 'intel');
    }
    var cmdPanel = byId('command-panel');
    if (cmdPanel && nextTab !== 'map') {
      cmdPanel.scrollTop = 0;
    }
    syncMobileTabButtons();
    if (nextTab === 'map') {
      var sceneApi = getSceneApi();
      var ws = sceneApi && sceneApi.getWorldScene ? sceneApi.getWorldScene() : null;
      var game = ws ? ws.game : null;
      if (game && game.scale) {
        var restoreMapCanvas = function () {
          var host = byId('phaser-container');
          if (host && host.clientWidth > 0 && host.clientHeight > 0 && typeof game.scale.resize === 'function') {
            game.scale.resize(host.clientWidth, host.clientHeight);
          }
          if (typeof game.scale.refresh === 'function') {
            game.scale.refresh();
          }
          if (ws && ws.cameras && ws.cameras.main) {
            ws.cameras.main.dirty = true;
          }
          if (ws && ws.currentState && typeof ws.syncState === 'function') {
            ws.syncState(ws.currentState);
          }
        };
        restoreMapCanvas();
        setTimeout(restoreMapCanvas, 40);
      }
    } else {
      hideHoverTooltip();
    }
  }

  function setIntelSubTab(subKey) {
    var key = subKey === 'map' ? 'map' : 'ranks';
    uiState.intelSubTab = key;
    var intelPanel = byId('intel-panel');
    if (intelPanel) {
      intelPanel.setAttribute('data-intel-view', key);
    }
    var bar = byId('intel-subtab-bar');
    if (bar) {
      var btns = bar.querySelectorAll('[data-intel-sub]');
      for (var i = 0; i < btns.length; i++) {
        btns[i].classList.toggle('active', btns[i].getAttribute('data-intel-sub') === key);
      }
    }
  }

  function setMobileTopExpanded(expanded) {
    var nextExpanded = Boolean(expanded);
    uiState.mobileTopExpanded = nextExpanded;
    var shellEl = (typeof document !== 'undefined' && document.querySelector) ? document.querySelector('.app-shell') : null;
    if (shellEl) {
      shellEl.classList.toggle('mobile-top-expanded', nextExpanded);
    }
    var expandBtn = byId('btn-mobile-top-expand');
    if (expandBtn) {
      expandBtn.setAttribute('aria-expanded', nextExpanded ? 'true' : 'false');
      expandBtn.setAttribute('aria-label', nextExpanded ? '상단 정보 접기' : '상단 정보 펼치기');
      expandBtn.textContent = nextExpanded ? '▴' : '▾';
    }
    var sceneApi = getSceneApi();
    var game = sceneApi && sceneApi.getWorldScene && sceneApi.getWorldScene() ? sceneApi.getWorldScene().game : null;
    if (game && game.scale && typeof game.scale.refresh === 'function') {
      setTimeout(function () { game.scale.refresh(); }, 30);
    }
  }

  function syncMobileTabButtons() {
    var tabBar = byId('mobile-tab-bar');
    if (!tabBar) return;
    var activeKey = uiState.chronicleDrawerOpen ? 'chronicle' : (uiState.mobileTab || 'map');
    var btns = tabBar.querySelectorAll('[data-mobile-nav]');
    for (var i = 0; i < btns.length; i++) {
      var k = btns[i].getAttribute('data-mobile-nav');
      var isAct = k === activeKey;
      btns[i].classList.toggle('active', isAct);
      btns[i].setAttribute('aria-current', isAct ? 'true' : 'false');
    }
  }

  function showToast(message, tone) {
    var container = byId('toast-container');
    if (!container || !message) return;

    var isMobile = window.matchMedia && window.matchMedia('(max-width: 640px)').matches;
    if (isMobile) {
      // Keep the mobile HUD quiet: replace stale notices instead of stacking them.
      while (container.firstChild) container.removeChild(container.firstChild);
    }

    var toast = document.createElement('div');
    toast.className = 'retro-toast ' + (tone || 'tone-gold');
    toast.textContent = message;
    container.appendChild(toast);

    while (container.children.length > (isMobile ? 1 : 4)) {
      container.removeChild(container.firstChild);
    }

    setTimeout(function () {
      toast.classList.add('toast-fade');
      setTimeout(function () {
        if (toast.parentNode) toast.parentNode.removeChild(toast);
      }, 320);
    }, isMobile ? 1700 : 2800);
  }

  // ============================================================================
  // ENGINE INITIALIZATION & ACTION DISPATCHER
  // ============================================================================

  function startNewContinent(playerClassId, rawSeed) {
    stopAutoExplore();
    stopAutoTargetOrder();
    setTargetingPowerMode(false);
    setTargetingDashMode(false);
    clearChronicleTimers();

    var T = getTypes();
    var Engine = getEngine();
    var Audio = getAudio();

    if (!T || !Engine || typeof Engine.createInitialState !== 'function') {
      showToast('엔진 모듈을 불러오지 못했습니다.', 'tone-crimson');
      return null;
    }

    var parsedSeed = parseInt(String(rawSeed || '').trim(), 10);
    if (!Number.isFinite(parsedSeed) || parsedSeed === 0) {
      parsedSeed = Math.floor(100000 + Math.random() * 899999);
    }

    var heroId = playerClassId || uiState.selectedHeroClassId || 'paladin';
    uiState.selectedHeroClassId = heroId;
    uiState.currentSeed = parsedSeed;
    uiState.rng = T.createSeededRng(parsedSeed + ':dispatch');
    uiState.activeCityModalId = null;
    uiState.endingShownForTurnStatus = null;
    uiState.terminalCinematicActive = false;
    uiState.lowHpHealPrompted = false;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('blood-moon-active');
    }

    var initialState = Engine.createInitialState({
      seed: parsedSeed,
      playerClassId: heroId,
      difficulty: uiState.selectedDifficulty || getRecommendedDifficulty()
    });

    uiState.gameState = initialState;
    uiState.lastBroadcastCount = Array.isArray(initialState.broadcasts) ? initialState.broadcasts.length : 0;
    uiState.mobilePinnedTooltip = null;
    uiState.shownVictoryMilestones = {};

    setMobileTab('map');
    closeHeroSelectModal();
    closeCityModal();
    closeEncounterModal();
    closeEndingModal();
    hideHoverTooltip();
    var termOv = byId('terminal-cinematic-overlay');
    if (termOv) termOv.classList.add('hidden');
    var coalMod = byId('coalition-modal');
    if (coalMod) coalMod.classList.add('hidden');
    var vicWarnMod = byId('victory-warning-modal');
    if (vicWarnMod) vicWarnMod.classList.add('hidden');
    var chronDr = byId('chronicle-drawer');
    if (chronDr) chronDr.classList.add('hidden');

    if (Audio) {
      Audio.unlock();
      Audio.playWorldBroadcast();
    }

    var sceneApi = getSceneApi();
    var worldScene = sceneApi ? sceneApi.getWorldScene() : null;
    if (worldScene) {
      worldScene.lastAnimatedCombatKey = null;
      worldScene.syncState(initialState, { forceCenter: true, skipCombatAnim: true });
    }

    renderAll();
    var player = getPlayerHero(initialState);
    if (player) {
      showToast('[시드 #' + parsedSeed + '] ' + player.fullName + ' 출정', 'tone-gold');
    }
    if (typeof window !== 'undefined' && window.OtherHeroesPlayLog) {
      window.OtherHeroesPlayLog.startSession(initialState);
    }
    return initialState;
  }

  function startNewCastle(playerHeroId, rawSeed) {
    stopAutoExplore();
    stopAutoTargetOrder();
    setTargetingPowerMode(false);
    setTargetingDashMode(false);
    clearChronicleTimers();

    var T = getTypes();
    var CE = (typeof window !== 'undefined' && window.OtherHeroesCastleEngine) ? window.OtherHeroesCastleEngine : null;
    var Audio = getAudio();
    if (!T || !CE || typeof CE.createCastleState !== 'function') {
      showToast('Stage 3 노스페라투성 엔진을 불러오지 못했습니다.', 'tone-crimson');
      return null;
    }

    var parsedSeed = parseInt(String(rawSeed || '').trim(), 10);
    if (!Number.isFinite(parsedSeed) || parsedSeed === 0) {
      parsedSeed = Math.floor(100000 + Math.random() * 899999);
    }

    var heroId = playerHeroId || uiState.selectedHeroClassId || 'vampire_hunter';
    uiState.selectedHeroClassId = heroId;
    uiState.selectedStage = 3;
    uiState.currentSeed = parsedSeed;
    uiState.rng = T.createSeededRng(parsedSeed + ':castle');
    uiState.activeCityModalId = null;
    uiState.endingShownForTurnStatus = null;
    uiState.terminalCinematicActive = false;
    uiState.lowHpHealPrompted = false;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('blood-moon-active');
    }

    var castleState = CE.createCastleState({
      seed: parsedSeed,
      heroId: heroId,
      difficulty: uiState.selectedDifficulty || getRecommendedDifficulty()
    });

    uiState.gameState = castleState;
    uiState.lastBroadcastCount = Array.isArray(castleState.broadcasts) ? castleState.broadcasts.length : 0;
    uiState.mobilePinnedTooltip = null;
    uiState.shownVictoryMilestones = {};

    setMobileTab('map');
    closeHeroSelectModal();
    closeCityModal();
    closeEncounterModal();
    closeEndingModal();
    hideHoverTooltip();
    var termOv = byId('terminal-cinematic-overlay');
    if (termOv) termOv.classList.add('hidden');
    var coalMod = byId('coalition-modal');
    if (coalMod) coalMod.classList.add('hidden');
    var vicWarnMod = byId('victory-warning-modal');
    if (vicWarnMod) vicWarnMod.classList.add('hidden');
    var chronDr = byId('chronicle-drawer');
    if (chronDr) chronDr.classList.add('hidden');

    if (Audio) {
      Audio.unlock();
      Audio.playWorldBroadcast();
    }

    var sceneApi = getSceneApi();
    var worldScene = sceneApi ? sceneApi.getWorldScene() : null;
    if (worldScene) {
      worldScene.lastAnimatedCombatKey = null;
      worldScene.lastAnimatedCastleFxKey = null;
      worldScene.syncState(castleState, { forceCenter: true, skipCombatAnim: true });
    }

    renderAll();
    if (Array.isArray(castleState.pendingRelicChoices) && castleState.pendingRelicChoices.length > 0) {
      openStage3RewardModal();
    }
    if (typeof window !== 'undefined' && window.OtherHeroesPlayLog) {
      window.OtherHeroesPlayLog.startSession(castleState);
    }
    return castleState;
  }

  function dispatchAction(action, opts) {
    var Engine = getEngine();
    var T = getTypes();
    var Audio = getAudio();
    if (!Engine || !T || !uiState.gameState) return null;

    var options = opts || {};
    if (uiState.terminalCinematicActive) return uiState.gameState;
    if (isMobileViewport()) {
      hideHoverTooltip();
    }
    var prevState = uiState.gameState;
    var prevPlayer = getPlayerHero(prevState);
    var prevSuz = prevPlayer ? countHeroSuzerainties(prevState, prevPlayer.id) : 0;
    var prevRelics = prevPlayer && Array.isArray(prevPlayer.spiritRelics) ? prevPlayer.spiritRelics.length : 0;
    var prevGears = prevPlayer && Array.isArray(prevPlayer.equipments) ? prevPlayer.equipments.length : 0;
    var prevBroadcastLen = Array.isArray(prevState.broadcasts) ? prevState.broadcasts.length : 0;

    var nextState = (prevState.mode === 'ABYSS_DUNGEON' && typeof window !== 'undefined' && window.OtherHeroesAbyssEngine)
      ? window.OtherHeroesAbyssEngine.dispatchAbyssAction(prevState, action)
      : ((prevState.mode === 'CASTLE_NOSFERATU' && typeof window !== 'undefined' && window.OtherHeroesCastleEngine)
        ? window.OtherHeroesCastleEngine.dispatch(prevState, action)
        : Engine.dispatch(prevState, action, uiState.rng));
    if (!nextState) return prevState;

    var terminalCombat = createTerminalCombatDescriptor(prevState, nextState);

    // If player died in Battle Royale (Stage 1 / Stage 3) and post-mortem hasn't run yet, fast-forward Chronicle!
    var nextPlayer = getPlayerHero(nextState);
    if (nextState.mode !== 'ABYSS_DUNGEON' && (nextState.status === 'PLAYER_DEAD' || (nextPlayer && !nextPlayer.alive)) && !nextState.postMortemChronicle) {
      var pmState = (nextState.mode === 'CASTLE_NOSFERATU' && typeof window !== 'undefined' && window.OtherHeroesCastleEngine)
        ? window.OtherHeroesCastleEngine.simulatePostMortem(nextState)
        : Engine.dispatch(nextState, { type: T.ACTIONS.SIMULATE_POST_MORTEM }, uiState.rng);
      if (pmState) nextState = pmState;
      nextPlayer = getPlayerHero(nextState);
    }

    uiState.gameState = nextState;
    if (typeof window !== 'undefined' && window.OtherHeroesPlayLog) {
      window.OtherHeroesPlayLog.recordAction(action, prevState, nextState);
    }
    if (nextState.mode !== 'ABYSS_DUNGEON' && typeof window !== 'undefined' && window.OtherHeroesAchievements) {
      var achRes = window.OtherHeroesAchievements.evaluateProgress(prevState, nextState);
      if (achRes && Array.isArray(achRes.newlyUnlocked) && achRes.newlyUnlocked.length > 0) {
        if (Audio && typeof Audio.playAchievementUnlock === 'function') Audio.playAchievementUnlock();
        for (var au = 0; au < achRes.newlyUnlocked.length; au++) {
          var unlockedItem = achRes.newlyUnlocked[au];
          showToast('🏆 위업 달성: ' + unlockedItem.name + ' (' + unlockedItem.rewardText + ')', 'tone-gold');
        }
      }
    }
    if (terminalCombat) beginTerminalCinematic(terminalCombat, nextState);

    // Sync Phaser 3 WorldScene
    var sceneApi = getSceneApi();
    var worldScene = sceneApi ? sceneApi.getWorldScene() : null;
    if (worldScene) {
      var heroPowerFxPayload = null;
      if (nextState.mode !== 'ABYSS_DUNGEON' && action.type === T.ACTIONS.USE_HERO_POWER && prevPlayer) {
        // Prevent double VFX in Stage 3 when engine already emitted a ranged power FX (`VOID_CHAIN` / `MARK_CAST`)
        var castleEmittedRangedPower = Boolean(
          nextState.mode === 'CASTLE_NOSFERATU' &&
          Array.isArray(nextState.lastCastleFx) &&
          nextState.lastCastleFx.some(function (f) { return f && (f.kind === 'VOID_CHAIN' || f.kind === 'MARK_CAST'); })
        );
        if (!castleEmittedRangedPower) {
          var pName = (prevPlayer.heroPower && prevPlayer.heroPower.name) || (prevPlayer.power && prevPlayer.power.name) || '영웅 능력';
          heroPowerFxPayload = {
            gx: nextPlayer ? nextPlayer.x : prevPlayer.x,
            gy: nextPlayer ? nextPlayer.y : prevPlayer.y,
            label: pName,
            targetX: action.targetX,
            targetY: action.targetY,
            heroClassId: prevPlayer.classId || prevPlayer.id
          };
        }
      }
      var floorChanged = Boolean(nextState.mode === 'ABYSS_DUNGEON' && prevState && nextState.floor !== prevState.floor);
      worldScene.syncState(nextState, {
        forceCenter: floorChanged,
        panToPlayer: !options.keepCamera,
        isDashAction: Boolean(nextState.mode === 'CONTINENT' && action.type === T.ACTIONS.DASH_PURSUIT),
        heroPowerFx: heroPowerFxPayload,
        terminalCombat: terminalCombat,
        onTerminalComplete: terminalCombat ? function () { completeTerminalCinematic(true); } : null
      });
    }

    // Trigger Contextual 16-Bit SFX & Toasts
    handleTransitionFeedback(prevState, nextState, prevPlayer, nextPlayer, {
      action: action,
      prevSuz: prevSuz,
      prevRelics: prevRelics,
      prevGears: prevGears,
      prevBroadcastLen: prevBroadcastLen,
      terminalCombat: terminalCombat
    });

    renderAll();
    if (nextState && nextState.mode === 'ABYSS_DUNGEON' && nextState.status === 'PLAYING') {
      if (Array.isArray(nextState.pendingRelicChoices) && nextState.pendingRelicChoices.length > 0) {
        stopAutoExplore();
        stopAutoTargetOrder();
        openAbyssModal('relic_pick');
      } else if (nextState.pendingAltarEvent) {
        stopAutoExplore();
        stopAutoTargetOrder();
        openAbyssModal('altar_event');
      } else if (nextState.pendingMerchantEvent) {
        stopAutoExplore();
        stopAutoTargetOrder();
        openAbyssModal('merchant_shop');
      }
    } else if (nextState && nextState.mode === 'CASTLE_NOSFERATU' && nextState.status === 'PLAYING') {
      if (Array.isArray(nextState.pendingRelicChoices) && nextState.pendingRelicChoices.length > 0) {
        stopAutoExplore();
        stopAutoTargetOrder();
        openStage3RewardModal();
      }
    }
    return nextState;
  }

  function findEntityByIdOrName(state, id, name) {
    if (!state) return null;
    var collections = [state.heroes || [], state.monsters || []];
    if (id) {
      for (var c = 0; c < collections.length; c++) {
        for (var i = 0; i < collections[c].length; i++) {
          if (collections[c][i] && collections[c][i].id === id) return collections[c][i];
        }
      }
    }
    if (name) {
      for (var c2 = 0; c2 < collections.length; c2++) {
        for (var i2 = 0; i2 < collections[c2].length; i2++) {
          var ent = collections[c2][i2];
          if (ent && (ent.fullName === name || ent.name === name)) return ent;
        }
      }
    }
    return null;
  }

  function createTerminalCombatDescriptor(prevState, nextState) {
    var prevPlayer = getPlayerHero(prevState);
    var player = getPlayerHero(nextState);
    if (!prevPlayer || !player) return null;

    var result = nextState && nextState.lastCombatResult;
    var playerDied = Boolean(
      prevPlayer.alive &&
      (!player.alive || nextState.status === 'PLAYER_DEAD' || nextState.status === 'POST_MORTEM_COMPLETE')
    );
    var hasMatchingCombat = Boolean(
      result &&
      result.turn === nextState.turn &&
      (result.isPlayerInvolved || result.attackerId === player.id || result.defenderId === player.id)
    );
    var playerWonByCombat = Boolean(
      hasMatchingCombat &&
      nextState.status === 'VICTORY' &&
      nextState.winner &&
      nextState.winner.isPlayer &&
      prevState.status !== 'VICTORY'
    );
    if (!playerDied && !playerWonByCombat) return null;

    var defeatedId = playerDied
      ? player.id
      : (result.defenderAfter && result.defenderAfter.died && result.defenderId !== player.id
        ? result.defenderId
        : (result.attackerAfter && result.attackerAfter.died && result.attackerId !== player.id ? result.attackerId : null));
    var defeated = findEntityByIdOrName(nextState, defeatedId, null) || findEntityByIdOrName(prevState, defeatedId, null);
    if (!defeated && playerDied) defeated = player;
    if (!defeated) return null;

    var killerId = null;
    var killerName = null;
    var damageDealt = 0;
    var isBreath = false;
    var deathCause = null;
    var combatResult = hasMatchingCombat ? result : null;

    if (playerDied) {
      var raidEv = nextState && nextState.centralRaid && nextState.centralRaid.lastEvent;
      var killedByRaidEvent = Boolean(
        raidEv &&
        raidEv.turn === nextState.turn &&
        Array.isArray(raidEv.hitHeroIds) &&
        raidEv.hitHeroIds.indexOf(player.id) !== -1
      );

      if (hasMatchingCombat) {
        if (result.defenderId === player.id) {
          killerId = result.attackerId || null;
          killerName = result.attackerName || null;
          if (result.attackerStrike) {
            damageDealt = Math.max(
              0,
              (Number(result.attackerStrike.hpDamage) || 0) + (Number(result.attackerStrike.armorDamage) || 0)
            );
          }
        } else if (result.attackerId === player.id) {
          killerId = result.defenderId || null;
          killerName = result.defenderName || null;
          if (result.defenderStrike) {
            damageDealt = Math.max(
              0,
              (Number(result.defenderStrike.hpDamage) || 0) + (Number(result.defenderStrike.armorDamage) || 0)
            );
          }
        }
        deathCause = result.mode || 'MELEE_CLASH';
      }

      if (!killerName && player.killerName) {
        killerName = player.killerName;
      }

      if (killedByRaidEvent && (!hasMatchingCombat || !killerId)) {
        isBreath = raidEv.type === 'BREATH';
        deathCause = raidEv.type || 'RAID_EVENT';
        var raidBoss = nextState.centralRaid && nextState.centralRaid.bossId
          ? findEntityByIdOrName(nextState, nextState.centralRaid.bossId, null) || findEntityByIdOrName(prevState, nextState.centralRaid.bossId, null)
          : null;
        if (!raidBoss) {
          raidBoss = findEntityByIdOrName(nextState, null, killerName || '적룡 바하무트') ||
            findEntityByIdOrName(prevState, null, killerName || '적룡 바하무트');
        }
        if (raidBoss) {
          killerId = raidBoss.id;
          killerName = killerName || raidBoss.fullName || raidBoss.name;
        } else {
          killerName = killerName || '적룡 바하무트';
        }
      }

      if (!killerId && killerName) {
        var foundKiller = findEntityByIdOrName(nextState, null, killerName) || findEntityByIdOrName(prevState, null, killerName);
        if (foundKiller) killerId = foundKiller.id;
      }

      if (damageDealt <= 0 && prevPlayer.hp > 0) {
        damageDealt = Math.max(1, Number(prevPlayer.hp) || 0);
      }

      if (!combatResult) {
        var killerEnt = findEntityByIdOrName(nextState, killerId, killerName) || findEntityByIdOrName(prevState, killerId, killerName);
        combatResult = {
          turn: nextState.turn,
          mode: deathCause || 'LETHAL_STRIKE',
          isPlayerInvolved: true,
          attackerId: killerId || 'unknown_killer',
          attackerName: killerName || '미지의 강적',
          attackerX: killerEnt && Number.isFinite(killerEnt.x) ? killerEnt.x : player.x,
          attackerY: killerEnt && Number.isFinite(killerEnt.y) ? killerEnt.y : player.y,
          defenderId: player.id,
          defenderName: player.fullName || player.name || '영웅',
          defenderX: Number.isFinite(player.x) ? player.x : prevPlayer.x,
          defenderY: Number.isFinite(player.y) ? player.y : prevPlayer.y,
          attackerStrike: { hpDamage: damageDealt, armorDamage: 0, blockedByShield: false },
          defenderStrike: null,
          attackerAfter: { died: false },
          defenderAfter: { hp: 0, died: true }
        };
      }
    }

    return {
      outcome: playerDied ? 'DEFEAT' : 'LAST_RIVAL',
      killerId: killerId,
      killerName: killerName,
      damageDealt: damageDealt,
      deathCause: deathCause,
      isBreath: isBreath,
      combatResult: combatResult,
      defeatedActor: {
        id: defeated.id,
        name: defeated.fullName || defeated.name || '영웅',
        x: Number.isFinite(defeated.x) ? defeated.x : (combatResult && defeatedId === combatResult.attackerId ? combatResult.attackerX : (combatResult ? combatResult.defenderX : prevPlayer.x)),
        y: Number.isFinite(defeated.y) ? defeated.y : (combatResult && defeatedId === combatResult.attackerId ? combatResult.attackerY : (combatResult ? combatResult.defenderY : prevPlayer.y)),
        spriteFrame: Number.isFinite(defeated.spriteFrame) ? defeated.spriteFrame : 0,
        abyssFrame: typeof defeated.abyssFrame === 'number' ? defeated.abyssFrame : undefined
      }
    };
  }

  function beginTerminalCinematic(descriptor, state) {
    uiState.terminalCinematicActive = true;
    uiState.terminalCinematicState = state;
    stopAutoExplore();
    stopAutoTargetOrder();

    var overlay = byId('terminal-cinematic-overlay');
    var title = byId('terminal-cinematic-title');
    var detail = byId('terminal-cinematic-detail');
    var skip = byId('btn-terminal-continue');
    if (title) title.textContent = descriptor.outcome === 'DEFEAT' ? '전사' : '최후의 결전';
    if (detail) {
      if (descriptor.outcome === 'DEFEAT') {
        var dmgSuffix = descriptor.damageDealt > 0 ? ' (-' + descriptor.damageDealt + ')' : '';
        if (descriptor.killerName) {
          var isDragonDeath = descriptor.isBreath || String(descriptor.killerName).indexOf('바하무트') !== -1 || String(descriptor.killerName).indexOf('적룡') !== -1;
          detail.textContent = isDragonDeath && descriptor.isBreath
            ? descriptor.killerName + '의 브레스에 쓰러졌습니다' + dmgSuffix
            : descriptor.killerName + '의 일격에 쓰러졌습니다' + dmgSuffix;
        } else {
          detail.textContent = descriptor.defeatedActor.name + '이(가) 전사했습니다' + dmgSuffix;
        }
      } else {
        detail.textContent = descriptor.defeatedActor.name + ' 격파';
      }
    }
    if (skip) skip.classList.add('hidden');
    if (overlay) overlay.classList.add('hidden');
    if (uiState.terminalOverlayTimer) window.clearTimeout(uiState.terminalOverlayTimer);
    if (uiState.terminalSkipTimer) window.clearTimeout(uiState.terminalSkipTimer);
    uiState.terminalOverlayTimer = window.setTimeout(function () {
      uiState.terminalOverlayTimer = null;
      if (!uiState.terminalCinematicActive) return;
      if (overlay) overlay.classList.remove('hidden');
      if (skip) skip.classList.remove('hidden');
    }, 1450);

    if (uiState.terminalCinematicTimer) window.clearTimeout(uiState.terminalCinematicTimer);
    uiState.terminalCinematicTimer = window.setTimeout(function () {
      completeTerminalCinematic(false);
    }, 6200);
  }

  function completeTerminalCinematic(fromScene) {
    if (!uiState.terminalCinematicActive) return;
    uiState.terminalCinematicActive = false;
    if (uiState.terminalCinematicTimer) window.clearTimeout(uiState.terminalCinematicTimer);
    if (uiState.terminalOverlayTimer) window.clearTimeout(uiState.terminalOverlayTimer);
    if (uiState.terminalSkipTimer) window.clearTimeout(uiState.terminalSkipTimer);
    uiState.terminalCinematicTimer = null;
    uiState.terminalOverlayTimer = null;
    uiState.terminalSkipTimer = null;
    if (typeof document !== 'undefined' && document.body) {
      document.body.classList.remove('death-hit-flash');
    }
    var state = uiState.terminalCinematicState;
    uiState.terminalCinematicState = null;
    var overlay = byId('terminal-cinematic-overlay');
    if (overlay) overlay.classList.add('hidden');

    if (!fromScene) {
      var sceneApi = getSceneApi();
      var worldScene = sceneApi ? sceneApi.getWorldScene() : null;
      if (worldScene && worldScene.finishTerminalCombatSequence) worldScene.finishTerminalCombatSequence();
    }

    if (state) {
      var sig = state.status + ':' + state.turn;
      uiState.endingShownForTurnStatus = sig;
      openEndingModal(state);
    }
  }

  function handleTransitionFeedback(prevState, nextState, prevPlayer, nextPlayer, meta) {
    var Audio = getAudio();
    var T = getTypes();
    if (!T) return;

    var action = meta.action;
    var playerJustDied = Boolean(prevPlayer && prevPlayer.alive && nextPlayer && !nextPlayer.alive);
    var isPlayerVictory = Boolean(nextState.status === 'VICTORY' && nextState.winner && nextState.winner.isPlayer);

    if (playerJustDied || nextState.status === 'PLAYER_DEAD' || nextState.status === 'POST_MORTEM_COMPLETE') {
      stopAutoExplore();
      stopAutoTargetOrder();
      if (Audio && playerJustDied && !meta.terminalCombat) Audio.playHeroDeath();
      return;
    }

    if (isPlayerVictory && prevState.status !== 'VICTORY') {
      stopAutoExplore();
      stopAutoTargetOrder();
      if (Audio && !meta.terminalCombat) Audio.playVictoryFanfare();
      if (nextState.mode !== 'ABYSS_DUNGEON') {
        promoteDifficultyOnVictory(nextState.difficulty || uiState.selectedDifficulty || 'EASY');
      }
      return;
    }

    // Stage 2 Solo Hardcore Abyssal Dungeon Contextual 16-Bit SFX
    if (nextState.mode === 'ABYSS_DUNGEON') {
      var sumRelLv = function (stObj) {
        var list = (stObj && Array.isArray(stObj.collectedRelics)) ? stObj.collectedRelics : [];
        var sum = 0;
        for (var q = 0; q < list.length; q++) sum += (list[q] && list[q].level ? list[q].level : 1);
        return sum;
      };
      var prevSumLv = sumRelLv(prevState);
      var nextSumLv = sumRelLv(nextState);
      if (nextSumLv > prevSumLv) {
        if (Audio) {
          if (Audio.playRelicChime) Audio.playRelicChime();
          else Audio.playRelicFound();
        }
        var prevCnt = Array.isArray(prevState.collectedRelics) ? prevState.collectedRelics.length : 0;
        var nextCnt = Array.isArray(nextState.collectedRelics) ? nextState.collectedRelics.length : 0;
        showToast(nextCnt > prevCnt ? '⚡ 신규 심연 기믹 장착!' : '⚡ 심연 기믹 진화 완료!', 'tone-gold');
      }
      if ((nextState.pendingAltarEvent && !prevState.pendingAltarEvent) || (nextState.pendingMerchantEvent && !prevState.pendingMerchantEvent)) {
        stopAutoExplore();
        stopAutoTargetOrder();
        if (Audio) Audio.playEncounterAlert();
      }
      if (nextState.floor > prevState.floor) {
        if (Audio && Audio.playLevelUp) Audio.playLevelUp();
        showToast('🪜 B' + nextState.floor + 'F 진입!', 'tone-blue');
      }
      if (Array.isArray(nextState.lastAbyssFx) && Audio) {
        for (var fxI = 0; fxI < nextState.lastAbyssFx.length; fxI++) {
          var fx = nextState.lastAbyssFx[fxI];
          if (!fx) continue;
          if (fx.type === 'HERO_BOLT' || fx.type === 'POWER_BURST') {
            if (Audio.playHeroPower) Audio.playHeroPower(nextPlayer ? nextPlayer.id : '');
          } else if (fx.type === 'HERO_DASH') {
            if (Audio.playStep) Audio.playStep();
          } else if (fx.type === 'TELEGRAPH_BLAST') {
            if (fx.hitPlayer && Audio.playCityPlunder) Audio.playCityPlunder();
            else if (!fx.hitPlayer && Audio.playShieldBlock) Audio.playShieldBlock();
          } else if (fx.type === 'STAIRS_UNSEAL') {
            if (Audio.playCityAlly) Audio.playCityAlly();
            showToast('🔓 수호자 격파! 계단 봉인이 해제되었습니다!', 'tone-emerald');
          } else if (fx.type === 'TRAP_TRIGGER') {
            if (Audio.playCityPlunder) Audio.playCityPlunder();
            showToast((fx.trapType === 'LAVA' ? '🔥 용암 화상! -' : '⚠️ 함정 발동! -') + (fx.damage || 6), 'tone-crimson');
          } else if (fx.type === 'TRAP_DISARM') {
            if (Audio.playShieldBlock) Audio.playShieldBlock();
            showToast('🔧 함정 해체 성공! (+15G)', 'tone-emerald');
          } else if (fx.type === 'HEAL_WAVE') {
            if (Audio.playHeal) Audio.playHeal();
          } else if (fx.type === 'RELIC_AWAKEN') {
            if (Audio.playPentagonForge) Audio.playPentagonForge();
            else if (Audio.playRelicFound) Audio.playRelicFound();
          } else if (fx.type === 'LIGHTNING_STRIKE' || fx.type === 'FLAME_NOVA' || fx.type === 'ORBIT_SLASH' || fx.type === 'VOID_CHAIN' || fx.type === 'FROST_NOVA' || fx.type === 'SHADOW_BURST' || fx.type === 'BAT_SWARM') {
            if (Audio.playCriticalHit) Audio.playCriticalHit();
            else if (Audio.playBumpHit) Audio.playBumpHit();
          }
        }
      }
      if (nextState.lastCombatResult && Audio) {
        if (Audio.playBumpHit) Audio.playBumpHit();
      } else if (action.type === 'AUTO_EXPLORE_STEP' && Audio) {
        Audio.playAutoTick();
      } else if (action.type === 'MOVE_OR_BUMP' && prevPlayer && nextPlayer && (prevPlayer.x !== nextPlayer.x || prevPlayer.y !== nextPlayer.y)) {
        if (Audio) Audio.playStep();
      } else if (action.type === 'USE_POTION' && Audio) {
        Audio.playHeal();
        showToast('🧪 치유 물약: HP +' + (14 + T.safeInt(nextState.healBonus, 0)), 'tone-emerald');
      }
      if (nextState.status === 'PLAYING' && nextState.autoExploreStopReason === 'LOW_HP') {
        stopAutoExplore();
        showToast('⚠️ 체력 위험 — 자동탐험 중지', 'tone-crimson');
      }
      return;
    }

    if (nextPlayer && prevPlayer) {
      var nextRelics = Array.isArray(nextPlayer.spiritRelics) ? nextPlayer.spiritRelics.length : 0;
      var nextGears = Array.isArray(nextPlayer.equipments) ? nextPlayer.equipments.length : 0;
      var nextSuz = countHeroSuzerainties(nextState, nextPlayer.id);

      if (nextRelics > meta.prevRelics) {
        var latestRelic = nextPlayer.spiritRelics[nextRelics - 1];
        var rDef = typeof latestRelic === 'string' ? T.SPIRIT_RELIC_BY_ID[latestRelic] : latestRelic;
        if (Audio) {
          if (Audio.playRelicChime) Audio.playRelicChime();
          else Audio.playRelicFound();
        }
        showToast('영물 획득: ' + (rDef && rDef.name ? rDef.name : '전설 영물'), 'tone-gold');
      } else if (nextPlayer.level > prevPlayer.level) {
        if (Audio) Audio.playLevelUp();
        showToast('레벨 업: Lv.' + nextPlayer.level, 'tone-blue');
      } else if (action.type === T.ACTIONS.INTERACT_CITY && action.subAction === T.CITY_SUB_ACTIONS.PLUNDER_CITY) {
        if (Audio) Audio.playCityPlunder();
        showToast('도시국가 약탈 개시', 'tone-crimson');
      } else if (nextSuz > meta.prevSuz) {
        if (Audio) Audio.playCityAlly();
        showToast('종주국 획득 (' + nextSuz + '/5)', 'tone-emerald');
      } else if (action.type === 'USE_ARCHETYPE_ACTION') {
        if (Audio && (!Array.isArray(nextState.lastCastleFx) || nextState.lastCastleFx.length === 0)) {
          Audio.playHeroPower(nextPlayer.classId || nextPlayer.id);
        }
      } else if (action.type === T.ACTIONS.DASH_PURSUIT) {
        if (Audio) Audio.playHeroPower(nextPlayer.classId || nextPlayer.id);
        showToast('질주 돌격', 'tone-gold');
      } else if (action.type === T.ACTIONS.USE_HERO_POWER) {
        if (Audio) Audio.playHeroPower(nextPlayer.classId || nextPlayer.id);
        showToast('영능: ' + (nextPlayer.heroPower ? nextPlayer.heroPower.name : '영웅 능력'), 'tone-blue');
      } else if (action.type === T.ACTIONS.USE_POTION) {
        if (Audio) Audio.playHeal();
        showToast('물약 사용: 체력 회복', 'tone-emerald');
      } else if (action.type === T.ACTIONS.USE_TELEPORT_SCROLL) {
        if (Audio) Audio.playHeroPower(nextPlayer.classId || nextPlayer.id);
        showToast('📜 텔레포트 탈출! 3턴간 추격 유예', 'tone-blue');
      } else if (action.type === T.ACTIONS.REST) {
        if (Audio) Audio.playHeal();
      } else if (nextGears > meta.prevGears && !nextState.lastCombatResult) {
        if (Audio) Audio.playRelicFound();
        var latestGear = nextPlayer.equipments[nextGears - 1];
        var gDef = typeof latestGear === 'string' ? T.GEAR_BY_ID[latestGear] : latestGear;
        showToast('무구 획득: ' + (gDef && gDef.name ? gDef.name : '전투 무구'), 'tone-gold');
      } else if (!nextState.lastCombatResult) {
        if (nextPlayer.hp > prevPlayer.hp + 3) {
          if (Audio) Audio.playHeal();
          showToast('치유의 샘: 체력 회복', 'tone-emerald');
        } else if (action.type === T.ACTIONS.AUTO_EXPLORE_STEP) {
          if (Audio) Audio.playAutoTick();
        } else if (action.type === T.ACTIONS.MOVE_OR_BUMP) {
          if (nextPlayer.x !== prevPlayer.x || nextPlayer.y !== prevPlayer.y) {
            if (Audio) Audio.playStep();
          } else if (nextState.turn === prevState.turn) {
            if (Audio) Audio.playError();
          }
        }
      }
    }

    // Encounter Alert
    if (nextState.activeEncounter && !prevState.activeEncounter) {
      stopAutoExplore();
      stopAutoTargetOrder();
      if (Audio) Audio.playEncounterAlert();
    }

    // Auto-open City-State Modal when stepping onto a town/city tile
    if (
      nextPlayer &&
      prevPlayer &&
      nextPlayer.alive &&
      !nextState.activeEncounter &&
      (nextPlayer.x !== prevPlayer.x || nextPlayer.y !== prevPlayer.y) &&
      Array.isArray(nextState.cityStates)
    ) {
      for (var ec = 0; ec < nextState.cityStates.length; ec++) {
        var enteredCity = nextState.cityStates[ec];
        if (
          enteredCity &&
          !enteredCity.isRuined &&
          !enteredCity.isClosed &&
          enteredCity.x === nextPlayer.x &&
          enteredCity.y === nextPlayer.y
        ) {
          stopAutoExplore();
          stopAutoTargetOrder();
          openCityModal(enteredCity.id);
          break;
        }
      }
    }

    // Low HP Recovery Guide Popup (triggers once when dropping <= 35% HP, resets when recovered >= 50%)
    if (nextPlayer && nextPlayer.alive && nextState.status === 'PLAYING') {
      var hpRatioNow = nextPlayer.hp / Math.max(1, nextPlayer.maxHp);
      if (hpRatioNow >= 0.5) {
        uiState.lowHpPopupShown = false;
      } else if (
        hpRatioNow <= 0.35 &&
        !uiState.lowHpPopupShown &&
        !nextState.activeEncounter &&
        !isAnyBlockingModalOpen()
      ) {
        uiState.lowHpPopupShown = true;
        stopAutoExplore();
        openLowHpModal(nextState);
      }
    }

    // World Broadcast Fanfare & Auto-Explore Safety Pause for major continental warnings
    var nextBroadcasts = Array.isArray(nextState.broadcasts) ? nextState.broadcasts : [];
    if (nextBroadcasts.length > meta.prevBroadcastLen) {
      var playedWarningFanfare = false;
      for (var bi = meta.prevBroadcastLen; bi < nextBroadcasts.length; bi++) {
        var bItem = nextBroadcasts[bi];
        if (!bItem) continue;
        var bCat = bItem.category;
        var bMsg = bItem.text || bItem.message || '';
        if (bCat === 'CORONATION_WARNING') {
          if (!playedWarningFanfare && Audio) {
            Audio.playWorldBroadcast();
            playedWarningFanfare = true;
          }
          showToast(bMsg, 'tone-crimson');
        } else if (bCat === 'DRAGON_SOUL') {
          showToast('⚠️ ' + bMsg, 'tone-crimson');
          var isSlainThisTurn = Boolean(
            nextState.centralRaid &&
            nextState.centralRaid.lastEvent &&
            nextState.centralRaid.lastEvent.type === 'SLAIN' &&
            nextState.centralRaid.lastEvent.turn === nextState.turn
          );
          if (!playedWarningFanfare && Audio && !isSlainThisTurn && Audio.playPentagonForge) {
            Audio.playPentagonForge();
            playedWarningFanfare = true;
          }
        } else if (bMsg.indexOf('텔레포트 주문서') !== -1) {
          showToast('🌀 ' + bMsg, 'tone-blue');
        } else if (bCat === 'HIDDEN_BOSS') {
          showToast(bMsg, 'tone-crimson');
          if (!playedWarningFanfare && Audio) {
            if (Audio.playBloodMoon) Audio.playBloodMoon();
            else Audio.playWorldBroadcast();
            playedWarningFanfare = true;
          }
        } else if (bCat === 'CENTRAL_RAID') {
          showToast(bMsg, 'tone-crimson');
          var isRaidSlain = Boolean(
            nextState.centralRaid &&
            nextState.centralRaid.lastEvent &&
            nextState.centralRaid.lastEvent.type === 'SLAIN' &&
            nextState.centralRaid.lastEvent.turn === nextState.turn
          );
          if (!playedWarningFanfare && Audio && !isRaidSlain) {
            if (Audio.playBahamutRoar) Audio.playBahamutRoar();
            else Audio.playWorldBroadcast();
            playedWarningFanfare = true;
          }
        } else if (bCat === 'SPIRIT_DESCENT') {
          if (!playedWarningFanfare && Audio) {
            Audio.playWorldBroadcast();
            playedWarningFanfare = true;
          }
          showToast(bMsg || '고대 영물이 강림했습니다.', 'tone-gold');
        } else if (bCat === 'BLOOD_MIST' || bCat === 'BLOOD_MOON') {
          showToast(bMsg, 'tone-crimson');
          if (!playedWarningFanfare && Audio) {
            Audio.playWorldBroadcast();
            playedWarningFanfare = true;
          }
        } else if ((bCat === 'HERO_SLAIN' || bCat === 'RELIC_VANISHED') && !playedWarningFanfare) {
          if (Audio && !nextState.activeEncounter && !nextState.lastCombatResult) {
            Audio.playWorldBroadcast();
            playedWarningFanfare = true;
          }
        }
      }
    }

    // Stage 3 transparent HP-loss feedback: ALWAYS show who hit player & with what skill!
    if (nextState.mode === 'CASTLE_NOSFERATU' && prevPlayer && nextPlayer && nextPlayer.hp < prevPlayer.hp) {
      var hpDrop = prevPlayer.hp - nextPlayer.hp;
      var hitsList = Array.isArray(nextState.lastTurnPlayerHits) ? nextState.lastTurnPlayerHits : [];
      if (hitsList.length > 0) {
        var partsH = [];
        for (var hi3 = 0; hi3 < Math.min(3, hitsList.length); hi3++) {
          var hItem = hitsList[hi3];
          partsH.push(hItem.attackerName + ' · ' + hItem.sourceName + ' -' + hItem.dmg);
        }
        showToast('⚔️ ' + partsH.join(' / '), 'tone-crimson');
        if (Audio) Audio.playBumpHit();
      } else {
        var cr3 = nextState.lastCombatResult;
        var hadDirectCombat = Boolean(cr3 && (cr3.attackerId === nextPlayer.id || cr3.defenderId === nextPlayer.id));
        if (!hadDirectCombat) {
          var fxArr = Array.isArray(nextState.lastCastleFx) ? nextState.lastCastleFx : [];
          var mistHit = fxArr.some(function (f) { return f && f.kind === 'BLOOD_MIST'; });
          showToast(mistHit ? ('☠️ -' + hpDrop + ' HP') : ('피해 -' + hpDrop + ' HP'), 'tone-crimson');
          if (Audio) Audio.playBumpHit();
        }
      }
    }
  }

  // ============================================================================
  // AUTO-EXPLORE (`O` KEY / 120ms STEP ENGINE) & HERO POWER TARGETING
  // ============================================================================

  function toggleAutoExplore() {
    if (uiState.isAutoExploring) {
      stopAutoExplore('자동탐험 중지');
    } else {
      startAutoExplore();
    }
  }

  function findNearestHealDestination(state, player) {
    var T = getTypes();
    if (!T || !state || !player || !state.grid) return null;
    var best = null;
    var bestDist = 99999;

    // 1. Check explored active Healing Springs
    for (var y = 0; y < state.height; y++) {
      for (var x = 0; x < state.width; x++) {
        var cell = state.grid[y][x];
        if (
          cell &&
          cell.fog >= T.FOG_STATES.EXPLORED &&
          cell.tileId === (state.mode === 'ABYSS_DUNGEON' ? 9 : T.TILE_TYPES.HEALING_SPRING) &&
          T.safeInt(cell.springCooldown, 0) <= 0
        ) {
          var d = Math.abs(x - player.x) + Math.abs(y - player.y);
          if (d > 0 && d < bestDist) {
            bestDist = d;
            best = { kind: 'TILE', x: x, y: y, tx: x, ty: y, label: state.mode === 'ABYSS_DUNGEON' ? '성수의 치유 샘' : '치유의 샘' };
          }
        }
      }
    }

    // 2. Check explored open City-States (Stage 1 only)
    if (state.mode !== 'ABYSS_DUNGEON' && Array.isArray(state.cityStates)) {
      for (var i = 0; i < state.cityStates.length; i++) {
        var c = state.cityStates[i];
        if (!c || c.isRuined || c.isClosed) continue;
        var cCell = state.grid[c.y] && state.grid[c.y][c.x];
        if (!cCell || cCell.fog < T.FOG_STATES.EXPLORED) continue;
        var cd = Math.abs(c.x - player.x) + Math.abs(c.y - player.y);
        if (cd > 0 && cd < bestDist) {
          bestDist = cd;
          best = { kind: 'CITY', cityId: c.id, tx: c.x, ty: c.y, label: c.name || '도시국가' };
        }
      }
    }

    return best;
  }

  function startAutoExplore() {
    var T = getTypes();
    var state = uiState.gameState;
    var player = getPlayerHero(state);
    if (!T || !state || state.status !== 'PLAYING' || !player || !player.alive) return;
    if (state.activeEncounter || isAnyBlockingModalOpen()) return;

    var lowRatio = state.mode === 'ABYSS_DUNGEON'
      ? 0.32
      : ((T.WORLD_CONFIG && T.WORLD_CONFIG.autoExploreConfig && T.WORLD_CONFIG.autoExploreConfig.lowHpStopRatio) || 0.4);
    var isLowHp = player.hp <= Math.floor(player.maxHp * lowRatio);
    if (isLowHp) {
      if (uiState.lowHpHealPrompted) {
        uiState.lowHpHealPrompted = false;
        var healTarget = findNearestHealDestination(state, player);
        if (healTarget) {
          showToast('💚 가까운 ' + healTarget.label + '으로 회복 이동합니다.', 'tone-emerald');
          startAutoTargetOrder(healTarget);
          return;
        }
        showToast(state.mode === 'ABYSS_DUNGEON' ? '주변에 밝혀진 성수 샘이 없어 휴식합니다.' : '주변에 밝혀진 샘·도시가 없어 휴식합니다.', 'tone-gold');
        dispatchAction({ type: T.ACTIONS.REST });
        return;
      }
      uiState.lowHpHealPrompted = true;
      showToast(state.mode === 'ABYSS_DUNGEON'
        ? '체력이 낮습니다! 한 번 더 누르면 가까운 성수 샘으로 이동하거나 휴식합니다.'
        : '체력이 낮습니다! 한 번 더 누르면 가까운 샘·도시로 회복 이동합니다.', 'tone-crimson');
      return;
    }
    uiState.lowHpHealPrompted = false;

    stopAutoTargetOrder();
    setTargetingPowerMode(false);
    closeCityModal();

    uiState.isAutoExploring = true;
    renderActionButtons();

    var delayMs = (T.WORLD_CONFIG && T.WORLD_CONFIG.autoExploreConfig && T.WORLD_CONFIG.autoExploreConfig.stepDelayMs) || 120;
    if (uiState.autoExploreTimer) clearInterval(uiState.autoExploreTimer);

    // Execute first step immediately for snappy response
    if (!runSingleAutoExploreStep()) return;

    uiState.autoExploreTimer = setInterval(function () {
      runSingleAutoExploreStep();
    }, delayMs);
  }

  function runSingleAutoExploreStep() {
    var T = getTypes();
    var s = uiState.gameState;
    var p = getPlayerHero(s);
    if (!uiState.isAutoExploring || !T || !s || s.status !== 'PLAYING' || !p || !p.alive || s.activeEncounter) {
      stopAutoExplore();
      return false;
    }

    var prevX = p.x;
    var prevY = p.y;
    var prevTurn = s.turn;

    var next = dispatchAction({ type: T.ACTIONS.AUTO_EXPLORE_STEP });
    if (!next) {
      stopAutoExplore();
      return false;
    }

    var nextP = getPlayerHero(next);
    if (next.autoExploreStopReason === 'REWARD_CHOICE_PENDING' || (Array.isArray(next.pendingRelicChoices) && next.pendingRelicChoices.length > 0)) {
      stopAutoExplore();
      return false;
    }
    if (next.autoExploreStopReason) {
      if (next.autoExploreStopReason === T.AUTO_EXPLORE_STOP_REASONS.LOW_HP) {
        uiState.lowHpHealPrompted = true;
        stopAutoExplore('체력이 낮습니다! 한 번 더 누르면 가까운 샘·도시로 회복 이동합니다.');
        return false;
      }
      if (next.autoExploreStopReason === T.AUTO_EXPLORE_STOP_REASONS.HERO_POWER_READY) {
        var hpName = (nextP && nextP.heroPower && nextP.heroPower.name) ? nextP.heroPower.name : '영웅 능력';
        stopAutoExplore('⚡ [' + hpName + '] 사용 가능! [Space]로 발동 후 공격하거나 [O]로 계속 진행하세요.');
        return false;
      }
      var reasonMsg = (next.mode === 'ABYSS_DUNGEON' && next.autoExploreStopReason === 'ENCOUNTER_TRIGGERED')
        ? '던전 이벤트 발생 — 탐험 중지'
        : (STOP_REASON_KO[next.autoExploreStopReason] || ('자동탐험 정지: ' + next.autoExploreStopReason));
      stopAutoExplore(reasonMsg);
      return false;
    }
    if (next.activeEncounter || next.status !== 'PLAYING' || !nextP || !nextP.alive) {
      stopAutoExplore();
      return false;
    }
    if (nextP.x === prevX && nextP.y === prevY && next.turn === prevTurn) {
      stopAutoExplore(STOP_REASON_KO.NO_MORE_TARGETS);
      return false;
    }
    return true;
  }

  function stopAutoExplore(optionalToastMsg) {
    var wasRunning = uiState.isAutoExploring;
    uiState.isAutoExploring = false;
    if (uiState.autoExploreTimer) {
      clearInterval(uiState.autoExploreTimer);
      uiState.autoExploreTimer = null;
    }
    if (wasRunning && optionalToastMsg) {
      showToast(optionalToastMsg, 'tone-gold');
    }
    renderActionButtons();
  }

  function setTargetingPowerMode(enabled) {
    uiState.targetingPower = Boolean(enabled);
    var banner = byId('targeting-banner');
    if (banner) {
      if (uiState.targetingPower) {
        banner.textContent = isMobileViewport()
          ? '영능 조준: 적 타일 탭 (취소: 배너)'
          : '영능 대상 선택 (취소: Esc)';
      }
      banner.hidden = !uiState.targetingPower;
      banner.classList.toggle('hidden', !uiState.targetingPower);
    }
    var sceneApi = getSceneApi();
    var worldScene = sceneApi ? sceneApi.getWorldScene() : null;
    if (worldScene) {
      worldScene.setTargetingMode(uiState.targetingPower);
    }
    renderActionButtons();
  }

  function triggerHeroPowerAction() {
    var T = getTypes();
    var Audio = getAudio();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || s.status !== 'PLAYING' || !player || !player.alive || s.activeEncounter) return;

    stopAutoExplore();
    stopAutoTargetOrder();

    if (T.safeInt(player.powerCooldown, 0) > 0) {
      if (Audio) Audio.playError();
      showToast('영능 대기 (' + player.powerCooldown + '턴 남음)', 'tone-crimson');
      return;
    }

    var power = player.heroPower || player.power || (T.HERO_BY_ID[player.classId || player.id] && T.HERO_BY_ID[player.classId || player.id].heroPower);
    if ((s.mode === 'ABYSS_DUNGEON' || s.mode === 'CASTLE_NOSFERATU') && power && power.targetType === 'RANGED_ENEMY') {
      var abRange = power.range || 3;
      var AE = (s.mode === 'ABYSS_DUNGEON' && typeof window !== 'undefined' && window.OtherHeroesAbyssEngine) ? window.OtherHeroesAbyssEngine : null;
      var abTargets = (AE && typeof AE.findPowerTargets === 'function') ? AE.findPowerTargets(s) : getVisibleTargetsInRange(s, abRange);
      if (abTargets.length === 0) {
        if (s.mode === 'CASTLE_NOSFERATU') {
          setTargetingPowerMode(false);
          dispatchAction({ type: T.ACTIONS.USE_HERO_POWER, targetX: player.x, targetY: player.y });
          return;
        }
        if (Audio) Audio.playError();
        showToast('사거리(' + abRange + '칸) 내 시야의 적이 없습니다.', 'tone-crimson');
        setTargetingPowerMode(false);
        return;
      }
      if (abTargets.length === 1 || uiState.targetingPower) {
        var abChosen = abTargets[0];
        setTargetingPowerMode(false);
        dispatchAction({
          type: T.ACTIONS.USE_HERO_POWER,
          targetId: abChosen.id,
          targetX: abChosen.x,
          targetY: abChosen.y
        });
        return;
      }
      setTargetingPowerMode(true);
      if (Audio) Audio.playUiClick();
      showToast(power.name + ' 조준 (사거리 ' + abRange + '칸 · Space 최근접)', 'tone-blue');
      return;
    }
    if (power && power.effectType === 'RANGED_ARCANE_STRIKE') {
      var range = power.range || 4;
      var targets = getVisibleTargetsInRange(s, range);
      if (targets.length === 0) {
        if (Audio) Audio.playError();
        showToast('사거리(' + range + '칸) 내 적 없음', 'tone-crimson');
        setTargetingPowerMode(false);
        return;
      }
      if (targets.length === 1 || uiState.targetingPower) {
        var chosen = targets[0];
        setTargetingPowerMode(false);
        dispatchAction({
          type: T.ACTIONS.USE_HERO_POWER,
          targetId: chosen.id,
          targetX: chosen.x,
          targetY: chosen.y
        });
        return;
      }
      setTargetingPowerMode(true);
      if (Audio) Audio.playUiClick();
      showToast('비전 화살 조준 (사거리 4칸 · Space 최근접)', 'tone-blue');
      return;
    }

    // Diplomat or self-cast hero powers
    var adjCity = getAdjacentInteractableCity(s);
    setTargetingPowerMode(false);
    dispatchAction({
      type: T.ACTIONS.USE_HERO_POWER,
      targetId: adjCity ? adjCity.id : null,
      targetX: adjCity ? adjCity.x : player.x,
      targetY: adjCity ? adjCity.y : player.y
    });
  }

  function handleTargetPowerTileClick(gx, gy) {
    var T = getTypes();
    var Audio = getAudio();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || !player) {
      setTargetingPowerMode(false);
      return;
    }
    var range = (player.heroPower && player.heroPower.range) || 3;
    var targets = getVisibleTargetsInRange(s, range);
    for (var i = 0; i < targets.length; i++) {
      if (targets[i].x === gx && targets[i].y === gy) {
        setTargetingPowerMode(false);
        dispatchAction({
          type: T.ACTIONS.USE_HERO_POWER,
          targetId: targets[i].id,
          targetX: gx,
          targetY: gy
        });
        return;
      }
    }
    if (Audio) Audio.playError();
    showToast('사거리 내 시야의 적을 선택하세요.', 'tone-crimson');
  }

  function setTargetingDashMode(active) {
    uiState.targetingDash = Boolean(active);
    if (uiState.targetingDash) {
      setTargetingPowerMode(false);
    }
    var banner = byId('targeting-banner');
    if (banner) {
      if (uiState.targetingDash) {
        var s = uiState.gameState;
        var p = getPlayerHero(s);
        if (s && s.mode === 'CASTLE_NOSFERATU' && p && p.buildName) {
          var rangeTxt = '';
          var CT3b = (typeof window !== 'undefined' && window.OtherHeroesCastleTypes) ? window.OtherHeroesCastleTypes : null;
          var sp3 = (CT3b && p.buildId) ? CT3b.getBuildTierSpec(p.buildId, p.buildTier || 1) : null;
          if (sp3 && (sp3.range || sp3.radius)) rangeTxt = ' (' + (sp3.range || sp3.radius) + '칸)';
          banner.textContent = isMobileViewport()
            ? (p.buildName + rangeTxt + ': 대상/타일 탭 (취소: 배너)')
            : (p.buildName + rangeTxt + ': 방향키/타일 클릭 · [F] 최근접 자동 (Esc 취소)');
        } else {
          banner.textContent = isMobileViewport()
            ? '질주 돌격: 2칸 내 타일 탭 (취소: 배너)'
            : '질주 돌격: 2칸 내 타일 선택 (Esc 취소)';
        }
        banner.hidden = false;
        banner.classList.remove('hidden');
      } else if (!uiState.targetingPower) {
        banner.textContent = '영능 대상 선택 (취소: 탭)';
        banner.hidden = true;
        banner.classList.add('hidden');
      }
    }
    renderActionButtons();
  }

  function triggerDashPursuit() {
    var T = getTypes();
    var Engine = getEngine();
    var Audio = getAudio();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || s.status !== 'PLAYING' || !player || !player.alive || s.activeEncounter) return;
    if (s.mode !== 'ABYSS_DUNGEON' && !Engine) return;
    stopAutoExplore();
    stopAutoTargetOrder();

    var cd = s.mode === 'CASTLE_NOSFERATU' ? T.safeInt(player.actionCooldown !== undefined ? player.actionCooldown : player.dashCooldown, 0) : T.safeInt(player.dashCooldown, 0);
    if (cd > 0) {
      if (Audio) Audio.playError();
      showToast((s.mode === 'CASTLE_NOSFERATU' && player.buildName ? player.buildName : '질주') + ' 대기 (' + cd + '턴 남음)', 'tone-crimson');
      return;
    }

    if (s.mode === 'CASTLE_NOSFERATU') {
      if (!player.buildId || T.safeInt(player.buildTier, 0) < 1) {
        if (Array.isArray(s.pendingRelicChoices) && s.pendingRelicChoices.length > 0) openStage3RewardModal();
        return;
      }
      setTargetingDashMode(false);
      var resCast = dispatchAction({ type: 'USE_ARCHETYPE_ACTION' });
      if (!resCast || resCast === s || resCast.turn === s.turn) {
        if (Audio) Audio.playError();
        showToast('사거리 내 적 없음', 'tone-crimson');
      }
      return;
    }

    if (uiState.targetingDash) {
      setTargetingDashMode(false);
      return;
    }

    if (s.mode === 'ABYSS_DUNGEON') {
      setTargetingDashMode(true);
      if (Audio) Audio.playUiClick();
      showToast('💨 질주 도약: 2~3칸 내 타일 클릭 또는 방향키(WASD)', 'tone-blue');
      return;
    }

    var targets = typeof Engine.findDashTargets === 'function' ? Engine.findDashTargets(s, player) : [];
    if (targets.length > 0) {
      var best = targets[0];
      setTargetingDashMode(false);
      dispatchAction({
        type: T.ACTIONS.DASH_PURSUIT,
        targetId: best.id,
        targetX: best.x,
        targetY: best.y
      });
      return;
    }

    setTargetingDashMode(true);
    showToast('질주 돌격: 2칸 내 타일 선택 (WASD 가능)', 'tone-blue');
  }

  // ============================================================================
  // ONE-CLICK CONTINUOUS AUTO-MOVE & AUTO-COMBAT LOCK-ON (`autoTargetOrder`)
  // ============================================================================

  function stopAutoTargetOrder(optionalToastMsg, tone) {
    var wasActive = Boolean(uiState.autoTargetOrder);
    uiState.autoTargetOrder = null;
    if (uiState.autoTargetTimer) {
      clearInterval(uiState.autoTargetTimer);
      uiState.autoTargetTimer = null;
    }
    var sceneApi = getSceneApi();
    var ws = sceneApi ? sceneApi.getWorldScene() : null;
    if (ws && typeof ws.setAutoTargetMarker === 'function') {
      ws.setAutoTargetMarker(null);
    }
    var banner = byId('targeting-banner');
    if (banner && !uiState.targetingPower && !uiState.targetingDash) {
      banner.hidden = true;
      banner.classList.add('hidden');
    }
    if (wasActive && optionalToastMsg) {
      showToast(optionalToastMsg, tone || 'tone-gold');
    }
    renderActionButtons();
  }

  function isRivalLocatableByPlayer(state, rival, T) {
    if (!state || !rival || !rival.alive || !T) return false;
    if (rival.isPlayer) return true;
    var relCnt = Array.isArray(rival.spiritRelics) ? rival.spiritRelics.length : 0;
    if (rival.hasRelicAura || relCnt >= T.RELIC_AURA_THRESHOLD) return true;
    if (T.safeInt(rival.ascensionTurns, 0) > 0 || T.safeInt(rival.coronationTurns, 0) > 0) return true;
    if (countHeroSuzerainties(state, rival.id) >= 2) return true;
    var cell = state.grid && state.grid[rival.y] ? state.grid[rival.y][rival.x] : null;
    return Boolean(cell && cell.fog === T.FOG_STATES.VISIBLE);
  }

  function findActiveMonsterById(state, monsterId) {
    if (!state || !monsterId || !Array.isArray(state.monsters)) return null;
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (m && m.id === monsterId && m.alive !== false && m.hp > 0) return m;
    }
    return null;
  }

  function findUnclaimedWorldRelicAt(state, gx, gy) {
    if (!state || !Array.isArray(state.worldRelics)) return null;
    for (var i = 0; i < state.worldRelics.length; i++) {
      var wr = state.worldRelics[i];
      if (wr && !wr.claimed && !wr.collected && wr.x === gx && wr.y === gy) return wr;
    }
    return null;
  }

  function updateAutoTargetBannerAndMarker(order, gx, gy, isCombat) {
    var sceneApi = getSceneApi();
    var ws = sceneApi ? sceneApi.getWorldScene() : null;
    if (ws && typeof ws.setAutoTargetMarker === 'function') {
      ws.setAutoTargetMarker(gx, gy, isCombat, order.label || '목표');
    }
    var banner = byId('targeting-banner');
    if (banner && !uiState.targetingPower && !uiState.targetingDash) {
      banner.textContent = (isCombat ? '추격: ' : '이동: ') +
        (order.label || '목표') + (isMobileViewport() ? ' (탭 중지)' : ' (Esc 중지)');
      banner.hidden = false;
      banner.classList.remove('hidden');
    }
  }

  function startAutoTargetOrder(order) {
    var T = getTypes();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || s.status !== 'PLAYING' || !player || !player.alive || s.activeEncounter) return;

    stopAutoExplore();
    stopAutoTargetOrder();
    setTargetingPowerMode(false);
    setTargetingDashMode(false);
    closeCityModal();

    if (order.x === undefined && order.tx !== undefined) order.x = order.tx;
    if (order.y === undefined && order.ty !== undefined) order.y = order.ty;
    order.ticks = 0;
    order.startedAt = Date.now();
    uiState.autoTargetOrder = order;

    if (!runSingleAutoTargetStep()) {
      return;
    }

    if (uiState.autoTargetOrder) {
      uiState.autoTargetTimer = setInterval(function () {
        runSingleAutoTargetStep();
      }, AUTO_TARGET_STEP_DELAY_MS);
    }
  }

  function runSingleAutoTargetStep() {
    var T = getTypes();
    var Engine = getEngine();
    var sceneApi = getSceneApi();
    var order = uiState.autoTargetOrder;
    var s = uiState.gameState;
    var player = getPlayerHero(s);

    if (!order || !T || !s || s.status !== 'PLAYING' || !player || !player.alive || s.activeEncounter || isAnyBlockingModalOpen()) {
      stopAutoTargetOrder();
      return false;
    }

    if (order.kind === 'CITY') {
      var city = findCityById(s, order.cityId);
      if (!city || city.isRuined || city.isClosed) {
        stopAutoTargetOrder('목표 도시 폐허화 — 중지', 'tone-crimson');
        return false;
      }
      if (T.manhattanDist(player.x, player.y, city.x, city.y) <= 1) {
        stopAutoTargetOrder();
        openCityModal(city.id);
        return false;
      }
      var cStep = sceneApi ? sceneApi.findNextStepBfs(s, player.x, player.y, city.x, city.y) : null;
      if (!cStep) {
        stopAutoTargetOrder('경로 없음', 'tone-crimson');
        return false;
      }
      updateAutoTargetBannerAndMarker(order, city.x, city.y, false);
      order.ticks++;
      var prevTurnC = s.turn;
      var prevXC = player.x;
      var prevYC = player.y;
      var nextC = dispatchAction({
        type: T.ACTIONS.MOVE_OR_BUMP,
        dx: cStep.dx,
        dy: cStep.dy,
        targetX: cStep.nextX,
        targetY: cStep.nextY
      });
      var pAfterC = getPlayerHero(nextC);
      if (!nextC || nextC.activeEncounter || nextC.status !== 'PLAYING' || !pAfterC || !pAfterC.alive || (nextC.turn === prevTurnC && pAfterC.x === prevXC && pAfterC.y === prevYC)) {
        stopAutoTargetOrder();
        return false;
      }
      var cityAfter = findCityById(nextC, order.cityId);
      if (pAfterC && cityAfter && !cityAfter.isRuined && !cityAfter.isClosed && T.manhattanDist(pAfterC.x, pAfterC.y, cityAfter.x, cityAfter.y) <= 1) {
        stopAutoTargetOrder();
        openCityModal(cityAfter.id);
        return false;
      }
      return true;
    }

    if (order.kind === 'TILE') {
      if (player.x === order.x && player.y === order.y) {
        stopAutoTargetOrder();
        return false;
      }
      if (order.isRelic && !findUnclaimedWorldRelicAt(s, order.x, order.y)) {
        stopAutoTargetOrder('영물 선점됨 — 이동 중지', 'tone-crimson');
        return false;
      }
      var tStep = sceneApi ? sceneApi.findNextStepBfs(s, player.x, player.y, order.x, order.y) : null;
      if (!tStep) {
        stopAutoTargetOrder('경로 없음', 'tone-crimson');
        return false;
      }
      updateAutoTargetBannerAndMarker(order, order.x, order.y, false);
      order.ticks++;
      var prevTurnT = s.turn;
      var prevFloorT = s.floor;
      var prevXT = player.x;
      var prevYT = player.y;
      var nextT = dispatchAction({
        type: T.ACTIONS.MOVE_OR_BUMP,
        dx: tStep.dx,
        dy: tStep.dy,
        targetX: tStep.nextX,
        targetY: tStep.nextY
      });
      var pAfterT = getPlayerHero(nextT);
      if (!nextT || nextT.activeEncounter || nextT.status !== 'PLAYING' || !pAfterT || !pAfterT.alive || (nextT.mode === 'ABYSS_DUNGEON' && nextT.floor !== prevFloorT) || (nextT.turn === prevTurnT && pAfterT.x === prevXT && pAfterT.y === prevYT)) {
        stopAutoTargetOrder();
        return false;
      }
      if (pAfterT && pAfterT.x === order.x && pAfterT.y === order.y) {
        stopAutoTargetOrder();
        return false;
      }
      return true;
    }

    if (order.kind === 'ENTITY') {
      var target = order.isHero
        ? getHeroById(s, order.targetId)
        : findActiveMonsterById(s, order.targetId);

      if (!target || (order.isHero && !target.alive)) {
        stopAutoTargetOrder();
        return false;
      }
      if (order.isHero && !isRivalLocatableByPlayer(s, target, T)) {
        stopAutoTargetOrder('표적 소실 — 추적 중지', 'tone-gold');
        return false;
      }

      var targetTileX = target.x;
      var targetTileY = target.y;
      if (!order.isHero && typeof T.manhattanDistToEntity === 'function') {
        var fwT = Math.max(1, T.safeInt(target.footprintWidth, target.category === 'CENTRAL_RAID' ? 2 : 1));
        var fhT = Math.max(1, T.safeInt(target.footprintHeight, target.category === 'CENTRAL_RAID' ? 2 : 1));
        targetTileX = T.clamp(player.x, target.x, target.x + fwT - 1);
        targetTileY = T.clamp(player.y, target.y, target.y + fhT - 1);
      }
      var dist = (!order.isHero && typeof T.manhattanDistToEntity === 'function')
        ? T.manhattanDistToEntity(player.x, player.y, target)
        : T.manhattanDist(player.x, player.y, targetTileX, targetTileY);
      var clashCheck = T.previewClash(player, target);

      // Safety brake on automated follow-up clashes (prevents accidental permadeath during continuous lock-on!)
      if (dist === 1 && order.ticks > 0) {
        if (clashCheck.attackerAfter.died || (!clashCheck.defenderAfter.died && clashCheck.attackerAfter.hp <= Math.max(2, Math.floor(player.maxHp * 0.18)))) {
          stopAutoTargetOrder('사망 위험 — 자동전투 정지', 'tone-crimson');
          return false;
        }
      }

      updateAutoTargetBannerAndMarker(order, target.x, target.y, true);

      // Automatic Dash Pursuit ONLY when chasing rival heroes (monsters are always fought in melee)
      if (order.isHero && dist >= 2 && dist <= 3 && s.mode === 'CONTINENT' && Engine && typeof Engine.canUseDashPursuit === 'function' && Engine.canUseDashPursuit(s, player.id)) {
        var dashCandidates = typeof Engine.findDashTargets === 'function' ? Engine.findDashTargets(s, player) : [];
        for (var d = 0; d < dashCandidates.length; d++) {
          if (dashCandidates[d].isHero && dashCandidates[d].id === target.id && !clashCheck.attackerAfter.died) {
            order.ticks++;
            var nextD = dispatchAction({
              type: T.ACTIONS.DASH_PURSUIT,
              targetId: target.id,
              targetX: target.x,
              targetY: target.y
            });
            if (!nextD || nextD.activeEncounter || nextD.status !== 'PLAYING') {
              stopAutoTargetOrder();
              return false;
            }
            var afterDashTarget = getHeroById(nextD, order.targetId);
            if (!afterDashTarget || !afterDashTarget.alive) {
              stopAutoTargetOrder();
              return false;
            }
            updateAutoTargetBannerAndMarker(order, afterDashTarget.x, afterDashTarget.y, true);
            return true;
          }
        }
      }

      if (dist === 1) {
        order.ticks++;
        var prevTurnE = s.turn;
        var nextE = dispatchAction({
          type: T.ACTIONS.MOVE_OR_BUMP,
          dx: targetTileX - player.x,
          dy: targetTileY - player.y,
          targetX: targetTileX,
          targetY: targetTileY
        });
        if (!nextE || nextE.activeEncounter || nextE.status !== 'PLAYING' || nextE.turn === prevTurnE) {
          stopAutoTargetOrder();
          return false;
        }
        var remTarget = order.isHero ? getHeroById(nextE, order.targetId) : findActiveMonsterById(nextE, order.targetId);
        if (!remTarget || (order.isHero && !remTarget.alive)) {
          stopAutoTargetOrder();
          return false;
        }
        updateAutoTargetBannerAndMarker(order, remTarget.x, remTarget.y, true);
        return true;
      }

      var eStep = sceneApi ? sceneApi.findNextStepBfs(s, player.x, player.y, targetTileX, targetTileY) : null;
      if (!eStep) {
        stopAutoTargetOrder('경로 없음', 'tone-crimson');
        return false;
      }
      order.ticks++;
      var prevTurnM = s.turn;
      var nextM = dispatchAction({
        type: T.ACTIONS.MOVE_OR_BUMP,
        dx: eStep.dx,
        dy: eStep.dy,
        targetX: eStep.nextX,
        targetY: eStep.nextY
      });
      if (!nextM || nextM.activeEncounter || nextM.status !== 'PLAYING' || nextM.turn === prevTurnM) {
        stopAutoTargetOrder();
        return false;
      }
      var movedTarget = order.isHero ? getHeroById(nextM, order.targetId) : findActiveMonsterById(nextM, order.targetId);
      if (!movedTarget || (order.isHero && !movedTarget.alive)) {
        stopAutoTargetOrder();
        return false;
      }
      updateAutoTargetBannerAndMarker(order, movedTarget.x, movedTarget.y, true);
      return true;
    }

    stopAutoTargetOrder();
    return false;
  }

  // ============================================================================
  // MAP CLICK, KEYBOARD & CAMERA INTERACTIONS
  // ============================================================================

  function handleMapTileClick(gx, gy) {
    var T = getTypes();
    var Audio = getAudio();
    var sceneApi = getSceneApi();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || s.status !== 'PLAYING' || !player || !player.alive) return;
    if (s.activeEncounter || isAnyBlockingModalOpen()) return;

    if (uiState.mobilePinnedTooltip) {
      hideHoverTooltip();
    }

    if (uiState.isAutoExploring) {
      stopAutoExplore('자동탐험 중지');
    }

    if (uiState.targetingDash) {
      stopAutoTargetOrder();
      setTargetingDashMode(false);
      if (gx === player.x && gy === player.y) return;
      dispatchAction({
        type: s.mode === 'CASTLE_NOSFERATU' ? 'USE_ARCHETYPE_ACTION' : T.ACTIONS.DASH_PURSUIT,
        targetX: gx,
        targetY: gy
      });
      return;
    }

    // Clicking own tile cancels active auto-target or rests 1 turn
    if (gx === player.x && gy === player.y) {
      if (uiState.autoTargetOrder) {
        stopAutoTargetOrder('자동 이동 중지');
        return;
      }
      dispatchAction({ type: T.ACTIONS.REST });
      return;
    }

    // 1. Living Rival Hero on clicked tile (if visible or globally exposed): ALWAYS prioritize combat/encounter over city tile!
    if (Array.isArray(s.heroes)) {
      for (var h = 0; h < s.heroes.length; h++) {
        var rv = s.heroes[h];
        if (rv && rv.alive && !rv.isPlayer && rv.x === gx && rv.y === gy && isRivalLocatableByPlayer(s, rv, T)) {
          if (T.manhattanDist(player.x, player.y, gx, gy) === 1) {
            stopAutoTargetOrder();
            dispatchAction({
              type: T.ACTIONS.MOVE_OR_BUMP,
              dx: gx - player.x,
              dy: gy - player.y,
              targetX: gx,
              targetY: gy
            });
            return;
          }
          if (uiState.autoTargetOrder && uiState.autoTargetOrder.kind === 'ENTITY' && uiState.autoTargetOrder.targetId === rv.id) {
            return;
          }
          startAutoTargetOrder({ kind: 'ENTITY', targetId: rv.id, isHero: true, label: rv.name });
          return;
        }
      }
    }

    // 2. Intact & Open City-State on clicked tile: open modal if adjacent, otherwise auto-walk to gates & open!
    if (Array.isArray(s.cityStates)) {
      for (var i = 0; i < s.cityStates.length; i++) {
        var city = s.cityStates[i];
        if (city && !city.isRuined && !city.isClosed && city.x === gx && city.y === gy) {
          if (T.manhattanDist(player.x, player.y, gx, gy) <= 1) {
            stopAutoTargetOrder();
            openCityModal(city.id);
          } else {
            startAutoTargetOrder({ kind: 'CITY', cityId: city.id, x: gx, y: gy, label: city.name });
          }
          return;
        }
      }
    }

    // 3. Living Monster / Boss / Vault Guardian on clicked tile (if explored/visible): manual 1-hit if adjacent, auto-move if distant!
    var cellClicked = s.grid && s.grid[gy] ? s.grid[gy][gx] : null;
    if (cellClicked && cellClicked.fog >= T.FOG_STATES.EXPLORED && Array.isArray(s.monsters)) {
      for (var m = 0; m < s.monsters.length; m++) {
        var mon = s.monsters[m];
        if (mon && mon.alive !== false && mon.hp > 0 && mon.x === gx && mon.y === gy) {
          if (T.manhattanDist(player.x, player.y, gx, gy) === 1) {
            stopAutoTargetOrder();
            dispatchAction({
              type: T.ACTIONS.MOVE_OR_BUMP,
              dx: gx - player.x,
              dy: gy - player.y,
              targetX: gx,
              targetY: gy
            });
            return;
          }
          if (uiState.autoTargetOrder && uiState.autoTargetOrder.kind === 'ENTITY' && uiState.autoTargetOrder.targetId === mon.id) {
            return;
          }
          startAutoTargetOrder({ kind: 'ENTITY', targetId: mon.id, isHero: false, label: mon.name });
          return;
        }
      }
    }

    // 4. Unclaimed Spirit Relic Altar: 1-click continuous auto-move & pickup!
    var relicHere = findUnclaimedWorldRelicAt(s, gx, gy);
    if (relicHere) {
      if (T.manhattanDist(player.x, player.y, gx, gy) === 1) {
        stopAutoTargetOrder();
        dispatchAction({
          type: T.ACTIONS.MOVE_OR_BUMP,
          dx: gx - player.x,
          dy: gy - player.y,
          targetX: gx,
          targetY: gy
        });
      } else {
        startAutoTargetOrder({ kind: 'TILE', x: gx, y: gy, isRelic: true, label: relicHere.name });
      }
      return;
    }

    // 5. Adjacent empty tile (1 step) vs Distant tile (continuous auto-walk!)
    var step = sceneApi ? sceneApi.findNextStepBfs(s, player.x, player.y, gx, gy) : null;
    if (!step) {
      stopAutoTargetOrder();
      if (Audio) Audio.playError();
      showToast('경로 없음', 'tone-crimson');
      return;
    }

    if (T.manhattanDist(player.x, player.y, gx, gy) === 1) {
      stopAutoTargetOrder();
      dispatchAction({
        type: T.ACTIONS.MOVE_OR_BUMP,
        dx: step.dx,
        dy: step.dy,
        targetX: step.nextX,
        targetY: step.nextY
      });
      return;
    }

    if (uiState.autoTargetOrder && uiState.autoTargetOrder.kind === 'TILE' && uiState.autoTargetOrder.x === gx && uiState.autoTargetOrder.y === gy) {
      return;
    }
    var destMeta = null;
    if (s.mode === 'ABYSS_DUNGEON' && cellClicked && typeof window !== 'undefined' && window.OtherHeroesAbyssTypes && window.OtherHeroesAbyssTypes.TILE_META) {
      destMeta = window.OtherHeroesAbyssTypes.TILE_META[cellClicked.tileId] || { name: '지하 바닥' };
    } else if (s.mode === 'CASTLE_NOSFERATU' && cellClicked && typeof window !== 'undefined' && window.OtherHeroesCastleTypes && window.OtherHeroesCastleTypes.TILE_META) {
      destMeta = window.OtherHeroesCastleTypes.TILE_META[cellClicked.tileId] || { name: '성채 석조 바닥' };
    } else {
      destMeta = cellClicked ? (T.TILE_METADATA[cellClicked.tileId] || T.TILE_METADATA[0]) : T.TILE_METADATA[0];
    }
    startAutoTargetOrder({ kind: 'TILE', x: gx, y: gy, isRelic: false, label: destMeta.name + '(' + gx + ',' + gy + ')' });
  }

  function stepPlayerCardinal(dx, dy) {
    var T = getTypes();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || s.status !== 'PLAYING' || !player || !player.alive) return;
    if (s.activeEncounter || isAnyBlockingModalOpen()) return;

    stopAutoExplore();
    stopAutoTargetOrder();
    setTargetingPowerMode(false);

    if (uiState.targetingDash) {
      setTargetingDashMode(false);
      dispatchAction({
        type: s.mode === 'CASTLE_NOSFERATU' ? 'USE_ARCHETYPE_ACTION' : T.ACTIONS.DASH_PURSUIT,
        dx: dx,
        dy: dy
      });
      return;
    }

    var nx = player.x + dx;
    var ny = player.y + dy;
    if (!T.inBounds(nx, ny, s.width, s.height)) {
      var Audio = getAudio();
      if (Audio) Audio.playError();
      return;
    }

    dispatchAction({
      type: T.ACTIONS.MOVE_OR_BUMP,
      dx: dx,
      dy: dy,
      targetX: nx,
      targetY: ny
    });
  }

  function isAnyBlockingModalOpen() {
    var heroModal = byId('hero-select-modal');
    var abyssModal = byId('abyss-modal');
    var cityModal = byId('city-modal');
    var encModal = byId('encounter-modal');
    var endModal = byId('ending-modal');
    var victoryWarningModal = byId('victory-warning-modal');
    var lowHpModal = byId('low-hp-modal');
    return Boolean(
      (heroModal && !heroModal.classList.contains('hidden')) ||
      (abyssModal && !abyssModal.classList.contains('hidden')) ||
      (cityModal && !cityModal.classList.contains('hidden')) ||
      (encModal && !encModal.classList.contains('hidden')) ||
      (endModal && !endModal.classList.contains('hidden')) ||
      (victoryWarningModal && !victoryWarningModal.classList.contains('hidden')) ||
      (lowHpModal && !lowHpModal.classList.contains('hidden'))
    );
  }

  function openLowHpModal(state) {
    var s = state || uiState.gameState;
    var player = getPlayerHero(s);
    var modal = byId('low-hp-modal');
    var body = byId('low-hp-modal-body');
    if (!modal || !body || !player) return;

    var potions = Math.max(0, player.potions || 0);
    var healTarget = findNearestHealDestination(s, player);
    var healMoveBtn = byId('btn-low-hp-heal-move');
    var potionBtn = byId('btn-low-hp-potion');

    body.innerHTML =
      '<p style="margin:0 0 10px;line-height:1.55;">현재 체력이 <strong>❤️ ' + player.hp + ' / ' + player.maxHp + '</strong>로 위험합니다! 무리하게 전투하면 영구 탈락할 수 있습니다.</p>' +
      '<ul style="margin:0;padding-left:18px;line-height:1.65;font-size:0.93em;">' +
        '<li><strong>🧪 회복 물약 [Q]</strong>: 즉시 체력 회복 (보유: ' + potions + '개)</li>' +
        '<li><strong>⛲ 치유의 샘 / 도시국가</strong>: 샘 진입 시 체력 65% + 방어도 풀회복' + (healTarget ? ' (가장 가까운 곳: ' + healTarget.label + ')' : '') + '</li>' +
        '<li><strong>⛺ 제자리 휴식 [R]</strong>: 1턴 야영하여 안전하게 체력 회복</li>' +
      '</ul>';

    if (potionBtn) {
      potionBtn.disabled = potions <= 0;
      potionBtn.textContent = potions > 0 ? ('🧪 물약 마시기 [Q] (' + potions + ')') : '🧪 물약 없음';
    }
    if (healMoveBtn) {
      healMoveBtn.disabled = !healTarget;
      healMoveBtn.textContent = healTarget ? ('⛲ ' + healTarget.label + ' 이동') : '⛲ 탐사된 샘·도시 없음';
    }

    modal.classList.remove('hidden');
  }

  function closeLowHpModal() {
    var modal = byId('low-hp-modal');
    if (modal) modal.classList.add('hidden');
  }

  function bindKeyboardShortcuts() {
    if (typeof window === 'undefined') return;
    window.addEventListener('keydown', function (e) {
      var tag = e.target && e.target.tagName ? e.target.tagName.toUpperCase() : '';
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;

      var code = e.code || '';
      var key = (e.key || '').toLowerCase();

      if (uiState.terminalCinematicActive) return;

      if (key === 'escape') {
        var openAbyssEsc = byId('abyss-modal');
        if (openAbyssEsc && !openAbyssEsc.classList.contains('hidden')) {
          if (abyssUiState.view === 'merchant_shop') {
            openAbyssEsc.classList.add('hidden');
            dispatchAction({ type: 'CLOSE_MERCHANT' });
          } else if (abyssUiState.view === 'prologue' || abyssUiState.view === 'setup') {
            openAbyssEsc.classList.add('hidden');
            if (!uiState.gameState || uiState.gameState.mode !== 'ABYSS_DUNGEON' || uiState.gameState.status !== 'PLAYING') {
              openHeroSelectModal();
            }
          }
          return;
        }
        if (uiState.targetingDash) {
          setTargetingDashMode(false);
          return;
        }
        if (uiState.targetingPower) {
          setTargetingPowerMode(false);
          return;
        }
        if (uiState.autoTargetOrder) {
          stopAutoTargetOrder('자동 이동 중지');
          return;
        }
        if (uiState.isAutoExploring) {
          stopAutoExplore('자동탐험 중지');
          return;
        }
        if (uiState.activeCityModalId) {
          closeCityModal();
          return;
        }
        if (uiState.chronicleDrawerOpen) {
          toggleChronicleDrawer(false);
          return;
        }
        return;
      }

      if (isAnyBlockingModalOpen()) {
        var openAbyssNum = byId('abyss-modal');
        if (openAbyssNum && !openAbyssNum.classList.contains('hidden') && (key === '1' || key === '2' || key === '3')) {
          var pickIdx = Number(key) - 1;
          var choiceSelector = (abyssUiState.view === 'relic_pick' || abyssUiState.view === 'stage3_pick')
            ? '.ab-relic-pick'
            : (abyssUiState.view === 'altar_event' ? '.ab-altar-btn' : (abyssUiState.view === 'merchant_shop' ? '.ab-shop-btn' : ''));
          if (choiceSelector) {
            var choiceBtns = openAbyssNum.querySelectorAll(choiceSelector);
            var targetBtn = choiceBtns[pickIdx];
            if (targetBtn && !targetBtn.disabled) {
              e.preventDefault();
              targetBtn.click();
            }
          }
        }
        return;
      }
      if (!uiState.gameState || uiState.gameState.status !== 'PLAYING') return;

      if (key === 'w' || code === 'ArrowUp') {
        e.preventDefault();
        stepPlayerCardinal(0, -1);
      } else if (key === 's' || code === 'ArrowDown') {
        e.preventDefault();
        stepPlayerCardinal(0, 1);
      } else if (key === 'a' || code === 'ArrowLeft') {
        e.preventDefault();
        stepPlayerCardinal(-1, 0);
      } else if (key === 'd' || code === 'ArrowRight') {
        e.preventDefault();
        stepPlayerCardinal(1, 0);
      } else if (key === 'o') {
        e.preventDefault();
        toggleAutoExplore();
      } else if (code === 'Space' || key === ' ') {
        e.preventDefault();
        triggerHeroPowerAction();
      } else if (key === 'f') {
        e.preventDefault();
        triggerDashPursuit();
      } else if (key === 'q') {
        e.preventDefault();
        triggerUsePotion();
      } else if (key === '.' || code === 'Period') {
        e.preventDefault();
        stopAutoExplore();
        stopAutoTargetOrder();
        dispatchAction({ type: 'REST' });
      } else if (key === 'e' || code === 'Enter') {
        var adjCity = getAdjacentInteractableCity(uiState.gameState);
        if (adjCity) {
          e.preventDefault();
          openCityModal(adjCity.id);
        }
      } else if (key === 'c') {
        e.preventDefault();
        centerCameraOnPlayer();
      }
    });
  }

  function centerCameraOnPlayer() {
    var sceneApi = getSceneApi();
    var worldScene = sceneApi ? sceneApi.getWorldScene() : null;
    if (worldScene) {
      worldScene.centerOnPlayer(true);
    }
  }

  function triggerUsePotion() {
    var T = getTypes();
    var Audio = getAudio();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || s.status !== 'PLAYING' || !player || !player.alive || s.activeEncounter) return;
    stopAutoExplore();
    stopAutoTargetOrder();
    if (T.safeInt(player.potions, 0) <= 0) {
      if (Audio) Audio.playError();
      showToast('물약 없음 (도시에서 구매)', 'tone-crimson');
      return;
    }
    if (player.hp >= player.maxHp) {
      if (Audio) Audio.playError();
      showToast('체력이 이미 최대입니다.', 'tone-gold');
      return;
    }
    dispatchAction({ type: T.ACTIONS.USE_POTION });
  }

  function triggerUseTeleportScroll() {
    var T = getTypes();
    var Audio = getAudio();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || s.status !== 'PLAYING' || !player || !player.alive || s.activeEncounter) return;
    stopAutoExplore();
    stopAutoTargetOrder();
    if (T.safeInt(player.teleportScrolls, 0) <= 0) {
      if (Audio) Audio.playError();
      showToast('텔레포트 주문서 소진 (상점 구매 불가)', 'tone-crimson');
      return;
    }
    if (T.safeInt(player.teleportCooldown, 0) > 0) {
      if (Audio) Audio.playError();
      showToast('텔레포트 재사용 대기 ' + T.safeInt(player.teleportCooldown, 0) + '턴', 'tone-gold');
      return;
    }
    dispatchAction({ type: T.ACTIONS.USE_TELEPORT_SCROLL });
  }

  // ============================================================================
  // MASTER RENDER PIPELINE
  // ============================================================================

  function syncAudioAndAtmosphere(state) {
    var Audio = getAudio();
    var monsters = state && Array.isArray(state.monsters) ? state.monsters : [];
    var vampAlive = false;
    for (var m = 0; m < monsters.length; m++) {
      if (monsters[m] && monsters[m].category === 'HIDDEN_BOSS' && monsters[m].hp > 0 && monsters[m].alive !== false) {
        vampAlive = true;
        break;
      }
    }
    var isBloodMoon = Boolean(state && state.hiddenChallenge && state.hiddenChallenge.status === 'ACTIVE' && vampAlive);
    var isBahamutActive = Boolean(state && state.centralRaid && state.centralRaid.status === 'ACTIVE');

    if (typeof document !== 'undefined' && document.body && document.body.classList) {
      document.body.classList.toggle('blood-moon-active', isBloodMoon);
    }

    if (!Audio || typeof Audio.setBgmMood !== 'function') return;
    if (isBloodMoon) {
      Audio.setBgmMood('NOSFERATU');
      return;
    }
    if (isBahamutActive) {
      Audio.setBgmMood('BAHAMUT');
      return;
    }
    var heroes = state && Array.isArray(state.heroes) ? state.heroes : [];
    var aliveCount = 0;
    var hasUrgentThreat = false;
    for (var h = 0; h < heroes.length; h++) {
      var hero = heroes[h];
      if (!hero || !hero.alive) continue;
      aliveCount++;
      if ((hero.coronationTurns || 0) > 0 || (hero.ascensionTurns || 0) > 0) {
        hasUrgentThreat = true;
      }
    }
    if ((state && state.turn >= 90) || hasUrgentThreat || (aliveCount > 0 && aliveCount <= 3)) {
      Audio.setBgmMood('TENSION');
    } else {
      Audio.setBgmMood('EXPLORE');
    }
  }

  function renderAll() {
    if (typeof document === 'undefined') return;
    var s = uiState.gameState;
    if (!s) return;

    syncAudioAndAtmosphere(s);
    renderTopBroadcastBar(s);
    renderVictoryTrackerBar(s);
    renderPlayerCommandCard(s);
    renderActionButtons();
    renderArsenalSection(s);
    renderMinimap(s);
    renderRivalLeaderboard(s);
    renderPlayerTileStatusBar(s);

    if (uiState.chronicleDrawerOpen) {
      renderChronicleDrawerList(s);
    }

    if (uiState.activeCityModalId) {
      var city = findCityById(s, uiState.activeCityModalId);
      if (city && !city.isRuined && !city.isClosed && s.status === 'PLAYING') {
        renderCityModalContent(s, city);
      } else {
        closeCityModal();
      }
    }

    // Auto-popup Encounter Modal when `state.activeEncounter` is present
    if (s.activeEncounter && s.status === 'PLAYING') {
      openEncounterModal(s);
    } else {
      closeEncounterModal();
    }

    // Auto-popup Coalition Offer Modal when `state.activeCoalitionOffer` is present
    if (s.activeCoalitionOffer && s.status === 'PLAYING' && !s.activeEncounter) {
      openCoalitionModal(s);
    } else {
      closeCoalitionModal();
    }

    // Auto-popup Victory or Sepia Post-Mortem Chronicle Ending Overlay
    var player = getPlayerHero(s);
    if (!uiState.terminalCinematicActive && (s.status === 'VICTORY' || s.status === 'PLAYER_DEAD' || s.status === 'POST_MORTEM_COMPLETE' || (player && !player.alive))) {
      var sig = s.status + ':' + s.turn;
      if (uiState.endingShownForTurnStatus !== sig) {
        uiState.endingShownForTurnStatus = sig;
        openEndingModal(s);
      }
    }
  }

  // ----------------------------------------------------------------------------
  // 1. TOP REAL-TIME WORLD BROADCAST BAR & DESCENT COUNTDOWN
  // ----------------------------------------------------------------------------

  function renderTopBroadcastBar(state) {
    var T = getTypes();
    if (!T) return;

    var turnBadge = byId('turn-badge');
    if (turnBadge) {
      if (state.mode === 'ABYSS_DUNGEON') {
        turnBadge.textContent = 'B' + T.safeInt(state.floor, 1) + 'F · ' + T.safeInt(state.turn, 1) + '턴';
        turnBadge.style.cursor = '';
        turnBadge.title = 'Stage 2 심연의 미궁';
      } else if (state.continuedAfterVictory) {
        turnBadge.textContent = '👑 연장 ' + T.safeInt(state.turn, 1) + '턴';
        turnBadge.style.cursor = 'pointer';
        turnBadge.title = '클릭하여 명예의 전당 결산창 열기';
      } else {
        turnBadge.textContent = T.safeInt(state.turn, 1) + ' / ' + T.safeInt(state.maxTurns, 360) + '턴';
        turnBadge.style.cursor = '';
        turnBadge.title = '';
      }
    }

    var descentEl = byId('descent-countdown');
    if (descentEl) {
      descentEl.textContent = '';
    }

    var broadcasts = Array.isArray(state.broadcasts) ? state.broadcasts : [];
    var countBadge = byId('broadcast-count-badge');
    if (countBadge) {
      countBadge.textContent = isMobileViewport() ? String(broadcasts.length) : ('연대기 (' + broadcasts.length + ')');
    }
    var mobTabLogs = byId('mobile-tab-logs');
    if (mobTabLogs) {
      mobTabLogs.textContent = String(broadcasts.length);
    }

    var catEl = byId('ticker-category');
    var txtEl = byId('ticker-text');
    if (catEl && txtEl) {
      if (broadcasts.length === 0) {
        catEl.className = 'ticker-cat cat-gold';
        catEl.textContent = '세계 방송';
        txtEl.textContent = '8인의 영웅이 대륙에 출정했습니다.';
      } else {
        var latest = broadcasts[broadcasts.length - 1];
        var meta = BROADCAST_CATEGORY_META[latest.category] || { label: '대륙 소식', cls: 'cat-gold', icon: '·' };
        catEl.className = 'ticker-cat ' + meta.cls;
        catEl.textContent = meta.icon + ' ' + T.safeInt(latest.turn, state.turn) + '턴 · ' + meta.label;
        var msg = latest.text || latest.message || '';
        if (txtEl.textContent !== msg) {
          txtEl.classList.remove('ticker-slide-anim');
          void txtEl.offsetWidth;
          txtEl.textContent = msg;
          txtEl.classList.add('ticker-slide-anim');
        }
      }
    }
  }

  function renderVictoryTrackerBar(state) {
    var T = getTypes();
    var barEl = byId('victory-tracker-bar');
    if (!T || !barEl || !state) return;

    if (state.mode === 'ABYSS_DUNGEON') {
      var AT = (typeof window !== 'undefined' && window.OtherHeroesAbyssTypes) ? window.OtherHeroesAbyssTypes : null;
      var fDef = (AT && typeof AT.getFloorTheme === 'function') ? AT.getFloorTheme(state.floor) : { code: 'B' + state.floor + 'F', name: '심연의 미궁' };
      var relCount = Array.isArray(state.collectedRelics) ? state.collectedRelics.length : 0;
      var slainCnt = state.stats ? T.safeInt(state.stats.monstersSlain, 0) : 0;
      barEl.className = 'victory-tracker-bar vt-mode-abyss';
      barEl.innerHTML =
        '<div class="vt-calm-grid vt-abyss-row">' +
          '<span class="vt-goal-pill"><strong>' + escapeHtml(fDef.code) + '</strong> ' + escapeHtml(fDef.name) + '</span>' +
          '<span class="vt-goal-pill">👑 <strong>' + relCount + '</strong></span>' +
          '<span class="vt-goal-pill">⚔ <strong>' + slainCnt + '</strong></span>' +
          '<button type="button" class="vt-track-btn vt-abyss-return-btn" id="btn-abyss-to-continent">🗺️ 대륙</button>' +
        '</div>';
      var retBtn = barEl.querySelector('#btn-abyss-to-continent');
      if (retBtn) {
        retBtn.addEventListener('click', function () {
          stopAutoExplore();
          stopAutoTargetOrder();
          openHeroSelectModal();
        });
      }
      return;
    }

    if (state.mode === 'CASTLE_NOSFERATU') {
      var aliveC = 0;
      var totalC = Array.isArray(state.heroes) ? state.heroes.length : 12;
      if (Array.isArray(state.heroes)) {
        for (var ci3 = 0; ci3 < state.heroes.length; ci3++) {
          if (state.heroes[ci3] && state.heroes[ci3].alive) aliveC++;
        }
      }
      var bMoon3 = state.bloodMoon || { active: false, turnsLeft: 0 };
      if (typeof document !== 'undefined' && document.body) {
        document.body.classList.toggle('blood-moon-active', Boolean(bMoon3.active));
      }
      var moonPill = bMoon3.active ? '<span class="vt-goal-pill vt-castle-danger">🩸 적월</span>' : '';
      var nosfLabel = state.nosferatuStatus === 'ACTIVE'
        ? '<span class="vt-goal-pill vt-castle-danger">🦇 노스페라투</span>'
        : '';
      barEl.className = 'victory-tracker-bar ' + (bMoon3.active ? 'vt-mode-critical' : 'vt-mode-castle');
      barEl.innerHTML =
        '<div class="vt-calm-grid vt-castle-row">' +
          '<span class="vt-goal-pill">🏰 생존 <strong>' + aliveC + '/' + totalC + '</strong></span>' +
          moonPill +
          nosfLabel +
        '</div>';
      return;
    }

    var alerts = typeof T.getVictoryImminenceAlerts === 'function' ? T.getVictoryImminenceAlerts(state) : [];
    maybeShowVictoryPopup(alerts, state, T);
    if (alerts.length > 0) {
      var top = alerts[0];
      var isCrit = top.severity === 'CRITICAL';
      barEl.className = 'victory-tracker-bar ' + (isCrit ? 'vt-mode-critical' : 'vt-mode-warning');

      var moreHtml = alerts.length > 1
        ? '<span class="vt-more-badge">외 ' + (alerts.length - 1) + '건 임박</span>'
        : '';
      var trackBtnHtml = '';
      if (typeof top.x === 'number' && typeof top.y === 'number') {
        trackBtnHtml =
          '<button type="button" class="vt-track-btn" data-vt-x="' + top.x + '" data-vt-y="' + top.y + '"' +
            (!top.isPlayer && top.heroId ? ' data-vt-hero="' + escapeHtml(top.heroId) + '"' : '') + '>' +
            (top.isPlayer ? '⌖ 내 위치' : '위치 추적') +
          '</button>';
      }

      barEl.innerHTML =
        '<div class="vt-alert-row">' +
          '<span class="vt-alert-text">' + escapeHtml(top.text) + '</span>' +
          '<div class="vt-alert-actions">' + moreHtml + trackBtnHtml + '</div>' +
        '</div>';
      return;
    }

    barEl.className = 'victory-tracker-bar';
    var aliveCnt = 0;
    var totalHeroes = Array.isArray(state.heroes) ? state.heroes.length : 8;
    if (Array.isArray(state.heroes)) {
      for (var i = 0; i < state.heroes.length; i++) {
        if (state.heroes[i] && state.heroes[i].alive) aliveCnt++;
      }
    }
    var raidSt = state.centralRaid ? state.centralRaid.status : 'DORMANT';
    var raidPill = raidSt === 'ACTIVE'
      ? '<span class="vt-goal-pill"><strong>바하무트</strong></span>'
      : '';
    var hidSt = state.hiddenChallenge ? state.hiddenChallenge.status : 'DORMANT';
    var hidPill = hidSt === 'ACTIVE'
      ? '<span class="vt-goal-pill"><strong>노스페라투</strong></span>'
      : '';

    barEl.innerHTML =
      '<div class="vt-calm-grid">' +
        '<span class="vt-goal-pill">생존 <strong>' + aliveCnt + '/' + totalHeroes + '</strong></span>' +
        raidPill +
        hidPill +
      '</div>';
  }

  function maybeShowVictoryPopup(alerts, state, T) {
    if (!Array.isArray(alerts) || !state || !Array.isArray(state.heroes)) return;
    if (!uiState.shownVictoryMilestones) uiState.shownVictoryMilestones = {};

    for (var i = 0; i < alerts.length; i++) {
      var alert = alerts[i];
      if (!alert || alert.isPlayer) continue;
      if (alert.type !== 'PENTAGON_IMMINENT') {
        continue;
      }

      var rival = null;
      for (var h = 0; h < state.heroes.length; h++) {
        if (state.heroes[h] && state.heroes[h].id === alert.heroId) { rival = state.heroes[h]; break; }
      }
      if (!rival) continue;

      var milestone = 'PENTAGON_4_5';
      var popupTitle = '오성신기 합체 임박';
      var popupMsg = rival.fullName + ' — 성물 파츠 4/5 보유 (1곳 남음)';
      var targetX = typeof alert.x === 'number' ? alert.x : rival.x;
      var targetY = typeof alert.y === 'number' ? alert.y : rival.y;

      var milestoneKey = alert.type + ':' + rival.id + ':' + milestone;
      if (uiState.shownVictoryMilestones[milestoneKey]) continue;

      var popup = byId('victory-warning-modal');
      var title = byId('victory-warning-title');
      var message = byId('victory-warning-message');
      var locate = byId('btn-victory-warning-locate');
      if (!popup || !title || !message || !locate) return;

      stopAutoExplore();
      stopAutoTargetOrder();
      uiState.shownVictoryMilestones[milestoneKey] = state.turn;
      var Audio = getAudio();
      if (Audio) Audio.playEncounterAlert();

      title.textContent = popupTitle;
      message.textContent = popupMsg;
      locate.textContent = '위치 확인';
      locate.setAttribute('data-warning-x', String(targetX));
      locate.setAttribute('data-warning-y', String(targetY));
      popup.classList.remove('hidden');
      return;
    }
  }

  function closeVictoryWarningPopup() {
    var popup = byId('victory-warning-modal');
    if (popup) popup.classList.add('hidden');
  }

  // ----------------------------------------------------------------------------
  // 2. RIGHT COMMAND PANEL — MY HERO & 3-STAT HEARTHSTONE BADGES
  // ----------------------------------------------------------------------------

  function renderPlayerCommandCard(state) {
    var T = getTypes();
    var player = getPlayerHero(state);
    if (!T || !player) return;

    var portraitEl = byId('player-portrait');
    if (portraitEl) {
      applyEntityPortraitToElement(portraitEl, player, player.spriteFrame);
      portraitEl.classList.toggle('has-divine-shield', Boolean(player.shield || player.hasDivineShield));
    }

    var nameEl = byId('player-fullname');
    if (nameEl) {
      var titlePrefix = '';
      if (typeof window !== 'undefined' && window.OtherHeroesAchievements) {
        var eqTitle = window.OtherHeroesAchievements.getEquippedCosmetics(player.classId || '');
        if (eqTitle && eqTitle.title && eqTitle.title.label) titlePrefix = eqTitle.title.label + ' ';
      }
      nameEl.textContent = titlePrefix + (player.fullName || player.name);
    }

    var roleLabel = T.COMBAT_ROLE_LABELS[player.combatRole] || player.combatRole;
    var vicFocusLabel = (T.PREFERRED_VICTORY_LABELS && T.PREFERRED_VICTORY_LABELS[player.preferredVictory]) || '';
    var classRoleEl = byId('player-class-role');
    if (classRoleEl) {
      classRoleEl.textContent = player.className + ' · ' + roleLabel;
      classRoleEl.title = player.className + ' · ' + roleLabel + (vicFocusLabel ? ' · ' + vicFocusLabel : '');
    }

    var lvl = T.clamp(player.level, 1, 12);
    var xp = T.safeInt(player.xp, 0);
    var curBaseXp = (state.mode === 'ABYSS_DUNGEON' || state.mode === 'CASTLE_NOSFERATU') ? 0 : (T.PROGRESSION.xpThresholds[lvl - 1] || 0);
    var nextXp = (state.mode === 'ABYSS_DUNGEON' || state.mode === 'CASTLE_NOSFERATU') ? Math.max(1, T.safeInt(player.xpToNext, 45)) : T.getNextLevelXpThreshold(lvl);
    var maxLvl = (state.mode === 'ABYSS_DUNGEON' || state.mode === 'CASTLE_NOSFERATU') ? 12 : 10;
    var ratio = lvl >= maxLvl ? 100 : Math.max(0, Math.min(100, Math.round(((xp - curBaseXp) / Math.max(1, nextXp - curBaseXp)) * 100)));

    var lvlBadge = byId('player-level-badge');
    if (lvlBadge) lvlBadge.textContent = 'Lv.' + lvl;
    var xpFill = byId('player-xp-fill');
    if (xpFill) xpFill.style.width = ratio + '%';
    var xpTxt = byId('player-xp-text');
    if (xpTxt) xpTxt.textContent = lvl >= maxLvl ? '최고 (' + xp + ' 경험치)' : (xp + ' / ' + nextXp + ' 경험치');

    var suzCount = countHeroSuzerainties(state, player.id);
    var goldEl = byId('stat-gold');
    if (goldEl) {
      if (state.mode === 'CASTLE_NOSFERATU') {
        var archLbl = player.archetypeLabel || '전투';
        var bLabel = player.buildName ? (player.buildName + ' Lv.' + T.safeInt(player.buildTier, 1)) : (archLbl + ' 미선택');
        goldEl.textContent = '⚡ ' + bLabel;
      } else {
        goldEl.textContent = '💰 ' + T.safeInt(player.gold, 0) + 'G';
      }
    }
    var potEl = byId('stat-potions');
    if (potEl) {
      var maxPots = state.mode === 'ABYSS_DUNGEON' ? T.safeInt(player.maxPotions, 5) : (state.mode === 'CASTLE_NOSFERATU' ? T.safeInt(player.maxPotions, 4) : 3);
      potEl.textContent = '🧪 물약 ' + T.safeInt(player.potions, 0) + '/' + maxPots;
    }
    var notEl = byId('stat-notoriety');
    if (notEl) {
      if (state.mode === 'ABYSS_DUNGEON') {
        notEl.textContent = state.floor === 5 ? '🐉 최종 보스층' : (state.stairsSealed ? '🔒 수호자 생존' : '🔓 계단 개방');
        notEl.classList.toggle('bounty-danger', Boolean(state.stairsSealed && state.floor < 5));
        notEl.classList.remove('muted-zero');
      } else if (state.mode === 'CASTLE_NOSFERATU') {
        if (player.archetype === 'SURVIVAL') {
          notEl.textContent = '🛡️ 에너지 ' + T.safeInt(player.survivalEnergy, 0) + '/100';
        } else if (T.safeInt(player.rerollTokens, 0) > 0) {
          notEl.textContent = '🎲 리롤 ' + T.safeInt(player.rerollTokens, 0);
        } else {
          notEl.textContent = '🏰 생존 ' + T.safeInt(state.aliveCount, 12) + '/12';
        }
        notEl.classList.remove('bounty-danger', 'muted-zero');
      } else {
        var bounty = T.safeInt(player.notoriety, 0);
        notEl.textContent = '💀 현상금 ' + bounty + 'G';
        notEl.classList.toggle('bounty-danger', bounty >= 100);
        notEl.classList.toggle('muted-zero', bounty === 0);
      }
    }
    var suzEl = byId('stat-suzerain');
    if (suzEl) {
      if (state.mode === 'ABYSS_DUNGEON') {
        var abRelCnt = Array.isArray(state.collectedRelics) ? state.collectedRelics.length : 0;
        var abMaxSl = state.maxGimmickSlots || 4;
        suzEl.textContent = '⚡ 기믹 ' + abRelCnt + '/' + abMaxSl;
      } else if (state.mode === 'CASTLE_NOSFERATU') {
        var cRelCnt = Array.isArray(player.cursedRelics) ? player.cursedRelics.length : 0;
        suzEl.textContent = '🔮 유물 ' + cRelCnt + '/3';
      } else {
        suzEl.textContent = '👑 종주 ' + suzCount + '/5';
      }
    }

    // Hearthstone 3-Stat Big Badges
    var atkVal = byId('val-atk');
    var atkSub = byId('sub-atk');
    if (atkVal) atkVal.textContent = String(T.safeInt(player.atk, 4));
    if (atkSub) {
      var tempAtk = player.tempBuff ? T.safeInt(player.tempBuff.atk, 0) : (player.activeBuff ? T.safeInt(player.activeBuff.bonusAtk, 0) : 0);
      atkSub.textContent = tempAtk > 0 ? ('+' + tempAtk + ' 버프') : '';
    }

    var armVal = byId('val-armor');
    if (armVal) {
      armVal.textContent = T.safeInt(player.armor, 0) + ' / ' + T.safeInt(player.maxArmor, 0);
    }

    var hpVal = byId('val-hp');
    var hpBadge = byId('badge-hp');
    if (hpVal) {
      hpVal.textContent = T.safeInt(player.hp, 0) + ' / ' + T.safeInt(player.maxHp, 20);
    }
    if (hpBadge) {
      hpBadge.classList.toggle('low-hp-pulse', player.alive && player.hp <= player.maxHp * 0.4);
    }

    // Sync Compact Mobile Hero Summary Bar (`#mobile-hero-hud`)
    var mhhPortrait = byId('mhh-portrait');
    if (mhhPortrait) {
      applyEntityPortraitToElement(mhhPortrait, player, player.spriteFrame);
      mhhPortrait.classList.toggle('has-divine-shield', Boolean(player.shield || player.hasDivineShield));
    }
    var mhhName = byId('mhh-name');
    if (mhhName) {
      mhhName.textContent = player.name || player.fullName;
    }
    var mhhSub = byId('mhh-sub');
    if (mhhSub) {
      if (state.mode === 'ABYSS_DUNGEON') {
        var abRelM = Array.isArray(state.collectedRelics) ? state.collectedRelics.length : 0;
        var abMaxM = state.maxGimmickSlots || 4;
        mhhSub.textContent = 'B' + T.safeInt(state.floor, 1) + 'F · 💰' + T.safeInt(player.gold, 0) + 'G · ⚡' + abRelM + '/' + abMaxM + (state.stairsSealed ? ' · 🔒' : ' · 🔓');
      } else if (state.mode === 'CASTLE_NOSFERATU') {
        var cRelM = Array.isArray(player.cursedRelics) ? player.cursedRelics.length : 0;
        var bTxtM = player.buildName ? (player.buildName + ' Lv.' + T.safeInt(player.buildTier, 1)) : '빌드 대기';
        mhhSub.textContent = 'Lv.' + lvl + ' · ' + bTxtM + ' · 🔮' + cRelM + '/3';
      } else {
        var relCntM = Array.isArray(player.spiritRelics) ? player.spiritRelics.length : 0;
        mhhSub.textContent = 'Lv.' + lvl + ' · 💰' + T.safeInt(player.gold, 0) + 'G · 👑' + suzCount + ' · ✨' + relCntM;
      }
    }
    var mhhAtk = byId('mhh-atk');
    if (mhhAtk) mhhAtk.textContent = String(T.safeInt(player.atk, 4));
    var mhhHp = byId('mhh-hp');
    if (mhhHp) mhhHp.textContent = T.safeInt(player.hp, 0) + '/' + T.safeInt(player.maxHp, 20);
    var mhhHpBox = byId('mhh-hp-box');
    if (mhhHpBox) mhhHpBox.classList.toggle('low-hp-pulse', player.alive && player.hp <= player.maxHp * 0.4);
    var mhhArmor = byId('mhh-armor');
    if (mhhArmor) mhhArmor.textContent = String(T.safeInt(player.armor, 0));

    // Active Keywords & Temp Buffs
    var pentBar = byId('pentagon-parts-bar');
    if (pentBar) {
      if (state.mode === 'ABYSS_DUNGEON') {
        pentBar.classList.add('hidden');
        pentBar.classList.remove('pentagon-forged');
        pentBar.innerHTML = '';
      } else if (state.mode === 'CASTLE_NOSFERATU') {
        pentBar.classList.remove('hidden');
        pentBar.classList.toggle('pentagon-forged', Boolean(player.sovereignOfBlood || T.safeInt(player.buildTier, 0) >= 5));
        var cRelics = Array.isArray(player.cursedRelics) ? player.cursedRelics : [];
        var cHtml = player.sovereignOfBlood ? '<span style="color:#fde047;font-weight:800;">👑 진조의 혈관</span> · ' : '';
        if (player.buildName) {
          cHtml += '<span><strong>' + escapeHtml(player.buildName) + ' Lv.' + T.safeInt(player.buildTier, 1) + '/5</strong></span> · ';
        }
        if (cRelics.length === 0) {
          cHtml += '<span>공용 유물 0/3</span>';
        } else {
          var namesC = [];
          for (var cr3 = 0; cr3 < cRelics.length; cr3++) {
            namesC.push(escapeHtml(cRelics[cr3].name) + ' Lv.' + (cRelics[cr3].level || 1));
          }
          cHtml += '<span>🔮 유물 (' + cRelics.length + '/3): <strong>' + namesC.join(' · ') + '</strong></span>';
        }
        pentBar.innerHTML = cHtml;
      } else {
        pentBar.classList.remove('hidden');
        var pForged = Boolean(player.pentagonForged || T.heroHasPentagonRelic(player));
        pentBar.classList.toggle('pentagon-forged', pForged);
        if (pForged) {
          pentBar.innerHTML = '<span><strong>오성신기 각성</strong> (+7공 +3방 +18체 · 선제/보호막/흡혈)</span>';
        } else {
          var ownedMap = {};
          var pParts = Array.isArray(player.relicParts) ? player.relicParts : [];
          for (var pi = 0; pi < pParts.length; pi++) {
            var pid = typeof pParts[pi] === 'string' ? pParts[pi] : (pParts[pi] && pParts[pi].id);
            if (pid) ownedMap[pid] = true;
          }
          var slotsHtml = '';
          for (var ci = 0; ci < T.CITY_STATES.length; ci++) {
            var cs = T.CITY_STATES[ci];
            var rp = cs.relicPart;
            if (!rp) continue;
            var hasRp = Boolean(ownedMap[rp.id]);
            slotsHtml += '<span class="pentagon-slot ' + (hasRp ? 'unlocked' : '') + '" title="' + escapeHtml(cs.name + ' 우호 50: ' + rp.name + ' (' + rp.description + ')') + '">' + rp.symbol + '</span>';
          }
          pentBar.innerHTML = '<span>펜타곤 파츠 ' + pParts.length + '/5</span> ' + slotsHtml;
        }
      }
    }

    var kwRow = byId('player-keywords-row');
    if (kwRow) {
      var kws = Array.isArray(player.keywords) ? player.keywords.slice() : [];
      if ((player.shield || player.hasDivineShield) && kws.indexOf('DIVINE_SHIELD') === -1) kws.push('DIVINE_SHIELD');
      if (player.tempBuff && Array.isArray(player.tempBuff.keywords)) {
        for (var k = 0; k < player.tempBuff.keywords.length; k++) {
          if (kws.indexOf(player.tempBuff.keywords[k]) === -1) kws.push(player.tempBuff.keywords[k]);
        }
      }

      var chipsHtml = '';
      var kwIcons = { FIRST_STRIKE: '⚡', DIVINE_SHIELD: '🛡️', LIFESTEAL: '🩸', PIERCE: '🗡️' };
      for (var i = 0; i < kws.length; i++) {
        var key = kws[i];
        var label = T.KEYWORD_LABELS[key] || key;
        chipsHtml += '<span class="kw-chip kw-' + key.toLowerCase() + '">' + (kwIcons[key] || '✨') + ' ' + escapeHtml(label) + '</span>';
      }
      if (player.activeBuff && player.activeBuff.name) {
        chipsHtml += '<span class="kw-chip kw-buff">✨ ' + escapeHtml(player.activeBuff.name) + ' (+' + T.safeInt(player.activeBuff.bonusAtk, 0) + '공)</span>';
      }
      if (player.tempBuff && T.safeInt(player.tempBuff.turnsLeft, 0) > 0) {
        chipsHtml += '<span class="kw-chip kw-buff">영능 태세 (' + T.safeInt(player.tempBuff.turnsLeft, 1) + '턴)</span>';
      }
      if (T.safeInt(player.dragonSoulTurns, 0) > 0) {
        chipsHtml += '<span class="kw-chip kw-dragon-soul">용신 ' + player.dragonSoulTurns + '턴' + (!player.freeMoveUsedThisTurn ? ' · 신속이동' : '') + '</span>';
      }
      if (player.coalitionPact && T.safeInt(player.coalitionPact.turnsLeft, 0) > 0) {
        chipsHtml += '<span class="kw-chip kw-coalition">연합: ' + escapeHtml(player.coalitionPact.partnerName || '') + ' (' + player.coalitionPact.turnsLeft + '턴)</span>';
      }
      if (T.safeInt(player.relicCatchupAtk, 0) > 0 || T.safeInt(player.relicCatchupMaxHp, 0) > 0) {
        chipsHtml += '<span class="kw-chip kw-buff">추격 보정 (+' + T.safeInt(player.relicCatchupAtk, 0) + '공 · +' + T.safeInt(player.relicCatchupMaxHp, 0) + '체)</span>';
      }
      if (!chipsHtml) {
        kwRow.innerHTML = '';
        kwRow.classList.add('hidden');
      } else {
        kwRow.classList.remove('hidden');
        kwRow.innerHTML = chipsHtml;
      }
    }
  }

  function renderActionButtons() {
    var T = getTypes();
    var s = uiState.gameState;
    var player = getPlayerHero(s);
    if (!T || !s || !player) return;

    var hpBtn = byId('btn-hero-power');
    var hpNameEl = byId('hero-power-title');
    var hpCdEl = byId('hero-power-cd');
    var hpDescEl = byId('hero-power-desc');

    var heroDef = T.HERO_BY_ID[player.classId || player.id];
    var power = player.heroPower || (heroDef && heroDef.heroPower) || { name: '영웅 능력', cooldown: 4, description: '' };
    var cd = T.safeInt(player.powerCooldown, 0);

    if (hpNameEl) {
      hpNameEl.textContent = (uiState.targetingPower ? '[조준] ' : '') + power.name + ' [Space]';
    }
    if (hpCdEl) {
      hpCdEl.textContent = cd === 0 ? '준비' : ('대기 ' + cd + '턴');
      hpCdEl.className = 'power-cd-pill ' + (cd === 0 ? 'cd-ready' : 'cd-wait');
    }
    if (hpDescEl) {
      var fullDesc = power.description || power.desc || '';
      hpDescEl.textContent = fullDesc.length > 22 ? (fullDesc.slice(0, 21) + '…') : fullDesc;
    }
    if (hpBtn) {
      hpBtn.title = power.description || power.desc || '';
      hpBtn.disabled = !player.alive || s.status !== 'PLAYING' || cd > 0;
      hpBtn.classList.toggle('power-targeting-active', uiState.targetingPower);
    }

    var Engine = getEngine();
    var dashBtn = byId('btn-dash-pursuit');
    var dashTitleEl = byId('dash-pursuit-title');
    var dashDescEl = byId('dash-pursuit-desc');
    var dashCdEl = byId('dash-pursuit-cd');
    var isAbyssAct = s.mode === 'ABYSS_DUNGEON';
    var isCastleAct = s.mode === 'CASTLE_NOSFERATU';
    var dashCd = isCastleAct ? T.safeInt(player.actionCooldown !== undefined ? player.actionCooldown : player.dashCooldown, 0) : T.safeInt(player.dashCooldown, 0);
    var dashTargets = (s.mode === 'CONTINENT' && Engine && typeof Engine.findDashTargets === 'function' && player.alive && s.status === 'PLAYING')
      ? Engine.findDashTargets(s, player)
      : [];
    var topDashTarget = dashTargets.length > 0 ? dashTargets[0] : null;
    if (dashTitleEl) {
      if (isCastleAct) {
        var bNameBtn = player.buildName || '계열 액션';
        var bTierBtn = T.safeInt(player.buildTier, 0);
        var bLvTag = bTierBtn > 0 ? (' Lv.' + bTierBtn) : '';
        dashTitleEl.textContent = (uiState.targetingDash ? '[조준] ' : '') + bNameBtn + bLvTag + ' [F]';
      } else if (uiState.targetingDash) {
        dashTitleEl.textContent = '[질주 도약 선택] [F]';
      } else if (isAbyssAct) {
        dashTitleEl.textContent = '질주 도약 [F]';
      } else if (dashCd === 0 && topDashTarget) {
        dashTitleEl.textContent = '추격: ' + topDashTarget.name + ' (' + topDashTarget.dist + '칸) [F]';
      } else {
        dashTitleEl.textContent = '질주 [F]';
      }
    }
    if (dashDescEl) {
      if (isAbyssAct) {
        dashDescEl.textContent = '2칸 도약 · 장판·함정·용암 회피';
      } else if (isCastleAct) {
        var CT3a = (typeof window !== 'undefined' && window.OtherHeroesCastleTypes) ? window.OtherHeroesCastleTypes : null;
        var spAct = (CT3a && player.buildId) ? CT3a.getBuildTierSpec(player.buildId, player.buildTier || 1) : null;
        if (player.archetype === 'SURVIVAL') {
          dashDescEl.textContent = '에너지 ' + T.safeInt(player.survivalEnergy, 0) + '/100 · ' + (spAct ? spAct.target : '에너지 방출');
        } else {
          dashDescEl.textContent = spAct ? spAct.target : '빌드 선택 후 해금';
        }
      } else if (dashCd === 0 && topDashTarget) {
        dashDescEl.textContent = topDashTarget.reason + ' · 즉시 교전';
      } else {
        dashDescEl.textContent = '2칸 이동 · 3칸 추격 · 돌길 쿨감';
      }
    }
    if (dashCdEl) {
      dashCdEl.textContent = dashCd === 0 ? (topDashTarget ? '추격!' : '준비') : ('대기 ' + dashCd + '턴');
      dashCdEl.className = 'power-cd-pill ' + (dashCd === 0 ? 'cd-ready' : 'cd-wait');
    }
    if (dashBtn) {
      dashBtn.disabled = !player.alive || s.status !== 'PLAYING' || dashCd > 0;
      dashBtn.classList.toggle('dash-ready-pursuit', !isAbyssAct && !isCastleAct && dashCd === 0 && Boolean(topDashTarget));
      dashBtn.classList.toggle('dash-targeting-active', uiState.targetingDash);
    }

    var isMob = isMobileViewport();
    var potBtn = byId('btn-use-potion');
    if (potBtn) {
      var pots = T.safeInt(player.potions, 0);
      var maxPotsBtn = isAbyssAct ? T.safeInt(player.maxPotions, 5) : (isCastleAct ? T.safeInt(player.maxPotions, 4) : 3);
      var potHealLbl = isAbyssAct ? (14 + T.safeInt(s.healBonus, 0)) : (isCastleAct ? Math.max(24, Math.round(T.safeInt(player.maxHp, 60) * 0.34)) : 12);
      potBtn.innerHTML = isMob
        ? ('<span>🧪</span><small>물약 ' + pots + '/' + maxPotsBtn + '</small>')
        : ('<span><i class="act-ico" aria-hidden="true">🧪</i>물약 [Q]</span><small>+' + potHealLbl + '♥ (' + pots + '/' + maxPotsBtn + ')</small>');
      potBtn.setAttribute('aria-label', '물약 사용 (' + pots + '/' + maxPotsBtn + ')');
      potBtn.disabled = !player.alive || s.status !== 'PLAYING' || pots <= 0 || player.hp >= player.maxHp;
    }

    var tpBtn = byId('btn-teleport-scroll');
    if (tpBtn) {
      var tpScrolls = player.teleportScrolls !== undefined ? T.safeInt(player.teleportScrolls, 0) : (isCastleAct ? 0 : 1);
      var tpCd = T.safeInt(player.teleportCooldown, 0);
      var tpPending = T.safeInt(player.teleportPendingTurns, 0);
      var escapeGrace = T.safeInt(player.escapeGraceTurns, 0);
      var tpSubText = isMob
        ? (tpPending > 0
            ? ('영창' + tpPending)
            : (escapeGrace > 0
                ? ('도주' + escapeGrace)
                : (tpCd > 0 ? ('대기' + tpCd) : ('텔포 ' + tpScrolls + '/1'))))
        : (tpPending > 0
            ? ('영창 ' + tpPending + '턴')
            : (escapeGrace > 0
                ? ('도주 ' + escapeGrace + '턴 · ' + tpScrolls + '/1')
                : (tpCd > 0 ? ('대기 ' + tpCd + '턴 · ' + tpScrolls + '/1') : (tpScrolls + '/1'))));
      tpBtn.innerHTML = isMob
        ? ('<span>📜</span><small>' + escapeHtml(tpSubText) + '</small>')
        : ('<span><i class="act-ico" aria-hidden="true">📜</i>텔레포트</span><small>' + escapeHtml(tpSubText) + '</small>');
      tpBtn.setAttribute('aria-label', '텔레포트 (' + tpSubText + ')');
      tpBtn.title = '사용 후 2턴 뒤 안전한 곳으로 순간이동합니다. (초기 1개 지급, 상점 구매 불가)';
      tpBtn.disabled = isAbyssAct || isCastleAct || !player.alive || s.status !== 'PLAYING' || tpScrolls <= 0 || tpCd > 0 || tpPending > 0;
    }

    var autoBtn = byId('btn-auto-explore');
    if (autoBtn) {
      var activeGoalText = '';
      if (uiState.autoTargetOrder) {
        var ord = uiState.autoTargetOrder;
        if (ord.kind === 'RIVAL') {
          activeGoalText = '결투 · ' + (ord.label || '라이벌') + ' 추적 중';
        } else if (ord.isRelic) {
          activeGoalText = '영물 목표 추적중';
        } else if (ord.kind === 'MONSTER') {
          activeGoalText = (ord.label || '몬스터') + ' 추적중';
        } else {
          activeGoalText = (ord.label || '목표') + ' 이동중';
        }
      } else if (uiState.isAutoExploring) {
        activeGoalText = isAbyssAct
          ? (s.floor === 5 ? '어비스 드래곤 결전' : (s.stairsSealed ? '수호자·미탐험 자동탐험' : '계단·보물 자동탐험'))
          : (isCastleAct ? '안전 구역·성물 자동탐험' : (s.autoExploreGoal || '미탐사 개척'));
      }

      var previewGoal = '';
      if (!uiState.isAutoExploring && !uiState.autoTargetOrder) {
        if (s.mode === 'CONTINENT' && Engine && Engine.previewAutoExploreGoal) {
          previewGoal = Engine.previewAutoExploreGoal(s);
        } else if (isAbyssAct) {
          previewGoal = s.floor === 5
            ? '보스 결전'
            : (s.stairsSealed ? '봉인 해제 전: 수호자·미탐험' : '봉인 해제 후: 계단·보물');
        } else if (isCastleAct) {
          previewGoal = '안전 구역·저주 성물·성채 탐험';
        }
      }

      if (isMob) {
        autoBtn.innerHTML = (uiState.isAutoExploring || uiState.autoTargetOrder)
          ? '<span>⏹️</span><small>정지</small>'
          : '<span>🧭</span><small>자동</small>';
        autoBtn.setAttribute('aria-label', (uiState.isAutoExploring || uiState.autoTargetOrder) ? '자동탐험 정지' : '자동탐험');
      } else {
        autoBtn.innerHTML = (uiState.isAutoExploring || uiState.autoTargetOrder)
          ? ('<span><i class="act-ico" aria-hidden="true">⏹️</i>탐험 정지 [O]</span><small>' + escapeHtml(activeGoalText) + '</small>')
          : ('<span><i class="act-ico" aria-hidden="true">🧭</i>자동탐험 [O]</span>' + (previewGoal ? ('<small>' + escapeHtml(previewGoal) + '</small>') : ''));
      }
      autoBtn.classList.toggle('btn-active-pulse', Boolean(uiState.isAutoExploring || uiState.autoTargetOrder));
      autoBtn.disabled = !player.alive || s.status !== 'PLAYING';
    }
    var restBtn = byId('btn-rest');
    if (restBtn) {
      var cell = s.grid && s.grid[player.y] ? s.grid[player.y][player.x] : null;
      var CT3 = (s.mode === 'CASTLE_NOSFERATU' && typeof window !== 'undefined' && window.OtherHeroesCastleTypes) ? window.OtherHeroesCastleTypes : null;
      var tMeta = (CT3 && cell && CT3.TILE_META && CT3.TILE_META[cell.tileId])
        ? CT3.TILE_META[cell.tileId]
        : (cell ? (T.TILE_METADATA[cell.tileId] || T.TILE_METADATA[0]) : T.TILE_METADATA[0]);
      var restHealUi = s.mode === 'ABYSS_DUNGEON' ? (8 + T.safeInt(s.healBonus, 0)) : (T.safeInt(tMeta.restHeal, 2) + 1);
      restBtn.innerHTML = isMob
        ? ('<span>🛡️</span><small>' + (s.mode === 'ABYSS_DUNGEON' ? '방어·휴식' : ('휴식 +' + restHealUi)) + '</small>')
        : (s.mode === 'ABYSS_DUNGEON'
          ? ('<span><i class="act-ico" aria-hidden="true">🛡️</i>방어·휴식 [.]</span><small>안전+' + restHealUi + '♥ · 근접피해-50%</small>')
          : ('<span><i class="act-ico" aria-hidden="true">🏕️</i>휴식 [.]</span><small>+' + restHealUi + '♥</small>'));
      restBtn.setAttribute('aria-label', '휴식 (+' + restHealUi + ' 체력)');
      restBtn.disabled = !player.alive || s.status !== 'PLAYING';
    }

    var cityBtn = byId('btn-city-visit');
    if (cityBtn) {
      var adjCity = getAdjacentInteractableCity(s);
      if (adjCity) {
        var shortN = (adjCity.name || '').split(' ').pop();
        cityBtn.innerHTML = isMob
          ? ('<span>' + escapeHtml(shortN) + '</span><small>외교·약탈</small>')
          : ('<span><i class="act-ico" aria-hidden="true">🏛️</i>' + escapeHtml(shortN) + ' [E]</span><small>외교·약탈</small>');
        cityBtn.disabled = false;
        cityBtn.classList.add('btn-city-ready');
      } else {
        cityBtn.innerHTML = isMob
          ? '<span>도시</span><small>인접 시</small>'
          : '<span><i class="act-ico" aria-hidden="true">🏛️</i>도시 [E]</span><small>인접 시</small>';
        cityBtn.disabled = true;
        cityBtn.classList.remove('btn-city-ready');
      }
    }

    var Audio = getAudio();
    if (Audio) {
      var bgmBtn = byId('btn-bgm-toggle');
      if (bgmBtn) {
        var bgmPlaying = Audio.isBgmPlaying();
        bgmBtn.textContent = bgmPlaying ? '🎵 BGM ON' : '🎵 BGM OFF';
        bgmBtn.classList.toggle('active-toggle', bgmPlaying);
      }
      var muteBtn = byId('btn-mute-toggle');
      if (muteBtn) {
        var mutedNow = Audio.isMuted();
        muteBtn.textContent = mutedNow ? '🔇 음소거' : '🔊 사운드';
        muteBtn.classList.toggle('muted-toggle', mutedNow);
      }
      var topMuteBtn = byId('btn-top-mute');
      if (topMuteBtn) {
        var topMuted = Audio.isMuted();
        topMuteBtn.textContent = topMuted ? '🔇' : '🔊';
        topMuteBtn.classList.toggle('muted-toggle', topMuted);
        topMuteBtn.setAttribute('aria-label', topMuted ? '사운드 켜기' : '사운드 음소거');
      }
    }
  }

  // ----------------------------------------------------------------------------
  // 3. CUMULATIVE GEAR & 『영물(靈物)』 ARSENAL SECTION
  // ----------------------------------------------------------------------------

  function getItemSpriteStyle(item, fallbackFrame, sizePx) {
    var bundle = getAssetBundle();
    var hasExt = Boolean(bundle && bundle.PNG_TEXTURES && bundle.PNG_TEXTURES.spritesheet_ext_clean);
    if (hasExt && item && typeof item.extFrame === 'number' && Number.isFinite(item.extFrame)) {
      return getAtlasSpriteStyle('spritesheet_ext_clean', item.extFrame, sizePx);
    }
    var baseFrame = (item && typeof item.spriteFrame === 'number') ? item.spriteFrame : fallbackFrame;
    return getAtlasSpriteStyle('spritesheet_clean', baseFrame, sizePx);
  }

  function renderArsenalSection(state) {
    var T = getTypes();
    var player = getPlayerHero(state);
    if (!T || !player) return;

    if (state.mode === 'ABYSS_DUNGEON') {
      var gearBoxA = byId('gear-summary-box');
      if (gearBoxA) {
        var hpObj = player.heroPower || { name: '영웅 능력', desc: '' };
        gearBoxA.innerHTML =
          '<div class="gear-rep-row">' +
            '<div style="font-size:26px;width:38px;text-align:center;">' + escapeHtml(player.icon || '⚔️') + '</div>' +
            '<div class="gear-rep-info">' +
              '<div class="gear-rep-title">고유 영능: <strong>' + escapeHtml(hpObj.name) + '</strong></div>' +
              '<div class="gear-rep-bonus">' + escapeHtml(hpObj.desc || hpObj.description || '') + '</div>' +
            '</div>' +
          '</div>';
      }
      var colList = Array.isArray(state.collectedRelics) ? state.collectedRelics : [];
      var maxSlotsHud = state.maxGimmickSlots || 4;
      var vanishedBadgeA = byId('vanished-relics-badge');
      if (vanishedBadgeA) vanishedBadgeA.textContent = '기믹 슬롯 ' + colList.length + ' / ' + maxSlotsHud;
      var cmdTabRelicsA = byId('cmd-tab-relics');
      if (cmdTabRelicsA) cmdTabRelicsA.textContent = colList.length + '/' + maxSlotsHud;
      var relicSlotsA = byId('spirit-relic-slots');
      if (relicSlotsA) {
        if (colList.length === 0) {
          relicSlotsA.innerHTML = '<div class="empty-relic-hint">장착된 심연 기믹 없음 (0/' + maxSlotsHud + ' · 암시장 상인 또는 수호자 격파로 획득)</div>';
        } else {
          var relHtml = '';
          for (var ar = 0; ar < colList.length; ar++) {
            var rObj = colList[ar];
            if (!rObj || !rObj.name) continue;
            var rLv = rObj.level || 1;
            var rMax = rObj.maxLevel || 1;
            var rTag = rMax === 1 ? '★ MAX' : ('Lv.' + rLv + '/' + rMax + (rLv >= rMax ? ' MAX' : ''));
            relHtml += '<div class="relic-slot-card abyss-relic-chip"><span class="abyss-relic-ico">' + escapeHtml(rObj.icon || '⚡') + '</span><div><strong>' + escapeHtml(rObj.name) + ' <span class="abyss-slot-pill">' + escapeHtml(rTag) + '</span></strong><small>' + escapeHtml(rObj.visualTag || rObj.desc || '') + '</small></div></div>';
          }
          relicSlotsA.innerHTML = relHtml;
        }
      }
      return;
    }

    var gearBox = byId('gear-summary-box');
    if (gearBox) {
      var equipments = Array.isArray(player.equipments) ? player.equipments : [];
      var gearStats = T.computeEquipmentBonuses(equipments);
      var best = player.equippedGear || gearStats.equippedGear;

      var gearIconStyle = best
        ? getItemSpriteStyle(best, T.SPRITE_FRAMES.LOOT_BAG, 38)
        : getAtlasSpriteStyle('spritesheet_clean', T.SPRITE_FRAMES.LOOT_BAG, 38);
      if (best) {
        var gNames = [];
        var gChipHtml = '';
        for (var i = 0; i < equipments.length; i++) {
          var gItem = typeof equipments[i] === 'string' ? T.GEAR_BY_ID[equipments[i]] : equipments[i];
          if (gItem && gItem.name) gNames.push(gItem.name);
        }
        var recentGears = equipments.slice(-6);
        for (var gi = 0; gi < recentGears.length; gi++) {
          var gObj = typeof recentGears[gi] === 'string' ? T.GEAR_BY_ID[recentGears[gi]] : recentGears[gi];
          if (!gObj) continue;
          var chipStyle = getItemSpriteStyle(gObj, T.SPRITE_FRAMES.LOOT_BAG, 26);
          gChipHtml += '<span class="pixel-sprite gear-chip-icon" title="' + escapeHtml(gObj.name) + '" style="' + chipStyle + '"></span>';
        }
        var rarUpper = String(best.rarity || 'COMMON').toUpperCase();
        var rarLower = rarUpper.toLowerCase();
        gearBox.innerHTML =
          '<div class="gear-rep-row">' +
            '<div class="pixel-sprite gear-icon" style="' + gearIconStyle + '"></div>' +
            '<div class="gear-rep-info">' +
              '<div class="gear-rep-title">대표 무구: <strong>' + escapeHtml(best.name) + '</strong> <span class="rarity-tag rarity-' + escapeHtml(rarUpper) + ' rarity-' + escapeHtml(rarLower) + '">' + escapeHtml(rarUpper) + '</span></div>' +
              '<div class="gear-rep-bonus">누적 ' + equipments.length + '종 합산: +' + gearStats.atkBonus + '⚔️ · +' + gearStats.maxArmorBonus + '🛡️ · +' + gearStats.maxHpBonus + '❤️</div>' +
            '</div>' +
          '</div>' +
          (gChipHtml ? '<div class="gear-icon-strip">' + gChipHtml + '</div>' : '') +
          '<div class="gear-list-line" title="' + escapeHtml(gNames.join(', ')) + '">보유 목록: ' + escapeHtml(gNames.slice(-4).join(', ')) + (gNames.length > 4 ? ' 외 ' + (gNames.length - 4) + '종' : '') + '</div>';
      } else {
        gearBox.innerHTML =
          '<div class="gear-rep-row">' +
            '<div class="pixel-sprite gear-icon dim-sprite" style="' + gearIconStyle + '"></div>' +
            '<div class="gear-rep-info">' +
              '<div class="gear-rep-title">보유 무구 없음</div>' +
              '<div class="gear-rep-bonus">야영지 · 유적 · 도시 · 영웅 처치로 획득</div>' +
            '</div>' +
          '</div>';
      }
    }

    var vanishedBadge = byId('vanished-relics-badge');
    var vanishedList = Array.isArray(state.vanishedRelics) ? state.vanishedRelics : [];
    if (vanishedBadge) {
      vanishedBadge.textContent = '소멸 ' + vanishedList.length + '/8';
    }

    var relicSlots = byId('spirit-relic-slots');
    if (relicSlots) {
      if (state.mode === 'CASTLE_NOSFERATU') {
        var CT3r = (typeof window !== 'undefined' && window.OtherHeroesCastleTypes) ? window.OtherHeroesCastleTypes : null;
        var myCursed = Array.isArray(player.cursedRelics) ? player.cursedRelics : [];
        var cCmdTab = byId('cmd-tab-relics');
        if (cCmdTab) cCmdTab.textContent = String(myCursed.length);
        var cSlotHtml = '';
        if (player.sovereignOfBlood) {
          cSlotHtml += '<div class="aura-warning-strip">👑 진조의 혈관 각성 (공+6 · 체+20 · 유물 +35%)</div>';
        }
        if (player.buildId && CT3r && typeof CT3r.getBuildById === 'function') {
          var bObjPanel = CT3r.getBuildById(player.buildId);
          var bSpecPanel = CT3r.getBuildTierSpec(player.buildId, player.buildTier || 1);
          if (bObjPanel && bSpecPanel) {
            var bArt = getAtlasSpriteStyle(bObjPanel.artAtlas || 'spritesheet_ext_clean', bObjPanel.artFrame || 12, 36);
            cSlotHtml +=
              '<div class="relic-item-card">' +
                '<div class="pixel-sprite relic-sprite" style="' + bArt + '"></div>' +
                '<div class="relic-item-body">' +
                  '<div class="relic-item-name">' + escapeHtml(bObjPanel.icon + ' ' + bObjPanel.name) + ' <small>Lv.' + (player.buildTier || 1) + '/5 · ' + escapeHtml(bObjPanel.styleLabel) + '</small></div>' +
                  '<div class="relic-item-desc">' + escapeHtml(bSpecPanel.desc) + '</div>' +
                '</div>' +
              '</div>';
          }
        }
        if (myCursed.length === 0) {
          cSlotHtml += '<div class="empty-relic-hint">보유 공용 유물 없음 (0/3 · 레벨업·제단·약탈·보스 3지선다)</div>';
        } else {
          for (var cr = 0; cr < myCursed.length; cr++) {
            var crel = myCursed[cr];
            var cTpl = CT3r && typeof CT3r.getCursedRelicById === 'function' ? CT3r.getCursedRelicById(crel.id) : null;
            var cSpec = cTpl && CT3r.getCursedRelicLevelSpec ? CT3r.getCursedRelicLevelSpec(cTpl, crel.level || 1) : null;
            var cArt = getAtlasSpriteStyle((cTpl && cTpl.artAtlas) || crel.artAtlas || 'spritesheet_ext_clean', (cTpl && typeof cTpl.artFrame === 'number') ? cTpl.artFrame : (crel.artFrame || 4), 36);
            cSlotHtml +=
              '<div class="relic-item-card">' +
                '<div class="pixel-sprite relic-sprite" style="' + cArt + '"></div>' +
                '<div class="relic-item-body">' +
                  '<div class="relic-item-name">' + escapeHtml(crel.name) + ' <small>Lv.' + (crel.level || 1) + '/3</small></div>' +
                  '<div class="relic-item-desc">' + escapeHtml((cSpec && cSpec.desc) || (cTpl && cTpl.desc) || '공용 유물') + '</div>' +
                '</div>' +
              '</div>';
          }
        }
        relicSlots.innerHTML = cSlotHtml;
        return;
      }

      var myRelics = Array.isArray(player.spiritRelics) ? player.spiritRelics : [];
      var hasAura = Boolean(player.hasRelicAura || myRelics.length >= T.RELIC_AURA_THRESHOLD);
      var html = '';

      if (hasAura) {
        html += '<div class="aura-warning-strip">영물 공명: 위치 노출 중</div>';
      }

      var cmdTabRelics = byId('cmd-tab-relics');
      if (cmdTabRelics) cmdTabRelics.textContent = String(myRelics.length);

      if (myRelics.length === 0) {
        html += '<div class="empty-relic-hint">보유 영물 없음 (보스 던전·제단)</div>';
      } else {
        for (var r = 0; r < myRelics.length; r++) {
          var rel = typeof myRelics[r] === 'string' ? T.SPIRIT_RELIC_BY_ID[myRelics[r]] : myRelics[r];
          if (!rel) continue;
          var rStyle = getItemSpriteStyle(rel, T.SPRITE_FRAMES.RELIC_CROWN, 36);
          html +=
            '<div class="relic-item-card">' +
              '<div class="pixel-sprite relic-sprite" style="' + rStyle + '"></div>' +
              '<div class="relic-item-body">' +
                '<div class="relic-item-name">' + escapeHtml(rel.name) + '</div>' +
                '<div class="relic-item-desc">' + escapeHtml(rel.description || ('+' + rel.atk + '⚔️ +' + rel.maxArmor + '🛡️ +' + rel.maxHp + '❤️')) + '</div>' +
              '</div>' +
            '</div>';
        }
      }
      relicSlots.innerHTML = html;
    }
  }

  // ----------------------------------------------------------------------------
  // 4. INTERACTIVE 36x36 DOM MINIMAP & LIVE 8-HERO LEADERBOARD
  // ----------------------------------------------------------------------------

  function ensureMinimapCells(width, height) {
    var gridEl = byId('minimap-grid');
    if (!gridEl) return;
    if (uiState.minimapCells.length === width * height) return;

    gridEl.style.gridTemplateColumns = 'repeat(' + width + ', minmax(0, 1fr))';
    gridEl.innerHTML = '';
    uiState.minimapCells = [];
    var frag = document.createDocumentFragment();

    for (var y = 0; y < height; y++) {
      for (var x = 0; x < width; x++) {
        var cell = document.createElement('span');
        cell.className = 'mm-cell';
        cell.dataset.x = String(x);
        cell.dataset.y = String(y);
        frag.appendChild(cell);
        uiState.minimapCells.push(cell);
      }
    }
    gridEl.appendChild(frag);
  }

  function renderMinimap(state) {
    var T = getTypes();
    if (!T || !state || !Array.isArray(state.grid)) return;
    var w = T.safeInt(state.width, 36);
    var h = T.safeInt(state.height, 36);
    ensureMinimapCells(w, h);
    if (uiState.minimapCells.length !== w * h) return;

    var player = getPlayerHero(state);

    var abyssMinimapColors = {
      0: '#1c1926', 1: '#2a1624', 2: '#474c5c', 3: '#36524b',
      4: '#ea580c', 5: '#1e3a5f', 6: '#dc2626', 7: '#9333ea',
      8: '#facc15', 9: '#2dd4bf', 10: '#be123c', 11: '#fbbf24',
      12: '#ef4444', 13: '#4ade80', 14: '#312042', 15: '#52525b'
    };

    var castleMinimapColors = {
      0: '#35384a', 1: '#3b2434', 2: '#1c1b24', 3: '#4a4d57',
      4: '#6e1423', 5: '#6d2134', 6: '#a855f7', 7: '#60a5fa',
      8: '#e11d48', 9: '#94a3b8', 10: '#8b5cf6', 11: '#f43f5e',
      12: '#eab308', 13: '#7f1d1d', 14: '#b91c1c', 15: '#451a1a'
    };

    // Base terrain + fog
    for (var y = 0; y < h; y++) {
      var row = state.grid[y];
      for (var x = 0; x < w; x++) {
        var idx = y * w + x;
        var domCell = uiState.minimapCells[idx];
        var cell = row ? row[x] : null;
        var fog = cell && typeof cell.fog === 'number' ? cell.fog : 0;
        var tileId = cell && typeof cell.tileId === 'number' ? cell.tileId : 0;

        domCell.className = 'mm-cell';
        var inMistMm = false;
        if (state.mode === 'CASTLE_NOSFERATU' && state.bloodMist && state.bloodMist.damagePerTurn > 0) {
          var bmMmCx = state.bloodMist.centerX !== undefined ? state.bloodMist.centerX : Math.floor(w / 2);
          var bmMmCy = state.bloodMist.centerY !== undefined ? state.bloodMist.centerY : Math.floor(h / 2);
          var dm3 = Math.max(Math.abs(x - bmMmCx), Math.abs(y - bmMmCy));
          inMistMm = dm3 > state.bloodMist.safeRadius;
        }
        if (fog === T.FOG_STATES.UNEXPLORED) {
          domCell.style.backgroundColor = inMistMm ? '#1b3018' : '#0d0b16';
          domCell.style.opacity = '1';
        } else {
          domCell.style.backgroundColor = state.mode === 'ABYSS_DUNGEON'
            ? (abyssMinimapColors[tileId] || '#474c5c')
            : (state.mode === 'CASTLE_NOSFERATU'
              ? (inMistMm ? '#335927' : (castleMinimapColors[tileId] || '#35384a'))
              : (MINIMAP_TERRAIN_COLORS[tileId] || '#3c6e37'));
          domCell.style.opacity = fog === T.FOG_STATES.VISIBLE ? '1' : '0.55';
        }
      }
    }

    if (state.mode === 'ABYSS_DUNGEON' && Array.isArray(state.telegraphs)) {
      for (var tgi = 0; tgi < state.telegraphs.length; tgi++) {
        var tgObj = state.telegraphs[tgi];
        if (!tgObj || !Array.isArray(tgObj.tiles)) continue;
        for (var tgt = 0; tgt < tgObj.tiles.length; tgt++) {
          var tgp = tgObj.tiles[tgt];
          if (T.inBounds(tgp.x, tgp.y, w, h)) {
            var tgDom = uiState.minimapCells[tgp.y * w + tgp.x];
            tgDom.style.backgroundColor = '#ff2e4c';
            tgDom.style.opacity = '1';
          }
        }
      }
    }

    // Explored City-States (or enemy Diplomatic Threat Suzerain City-States even in fog!)
    if (Array.isArray(state.cityStates)) {
      for (var c = 0; c < state.cityStates.length; c++) {
        var city = state.cityStates[c];
        if (!city || !T.inBounds(city.x, city.y, w, h)) continue;
        var cTile = state.grid[city.y][city.x];
        var suzH = city.suzerainId ? getHeroById(state, city.suzerainId) : null;
        var exposeThreatCity = Boolean(suzH && suzH.alive && !suzH.isPlayer && (T.safeInt(suzH.suzerainCount, 0) >= 2 || T.safeInt(suzH.coronationTurns, 0) > 0));
        if ((cTile && cTile.fog !== T.FOG_STATES.UNEXPLORED) || exposeThreatCity) {
          var cDom = uiState.minimapCells[city.y * w + city.x];
          cDom.style.backgroundColor = city.isRuined ? '#7f1d1d' : (city.bannerColor || '#fde047');
          cDom.style.opacity = '1';
        }
      }
    }

    // Global Unclaimed Spirit Relics (always visible on minimap!)
    if (Array.isArray(state.worldRelics)) {
      for (var r = 0; r < state.worldRelics.length; r++) {
        var wr = state.worldRelics[r];
        if (!wr || wr.claimed || wr.collected || !T.inBounds(wr.x, wr.y, w, h)) continue;
        var rDom = uiState.minimapCells[wr.y * w + wr.x];
        rDom.style.backgroundColor = '#ffd54f';
        rDom.style.opacity = '1';
        rDom.classList.add('mm-relic');
      }
    }

      // Visible Monsters / World Bosses & 2x2 Central Raid Bahamut
    if (Array.isArray(state.monsters)) {
      for (var m = 0; m < state.monsters.length; m++) {
        var mon = state.monsters[m];
        if (!mon || mon.alive === false || mon.hp <= 0 || !T.inBounds(mon.x, mon.y, w, h)) continue;
        var mTile = state.grid[mon.y][mon.x];
        if (mon.category === 'CENTRAL_RAID') {
          var fwMm = Math.max(2, T.safeInt(mon.footprintWidth, 2));
          var fhMm = Math.max(2, T.safeInt(mon.footprintHeight, 2));
          for (var my = 0; my < fhMm; my++) {
            for (var mx = 0; mx < fwMm; mx++) {
              if (T.inBounds(mon.x + mx, mon.y + my, w, h)) {
                var rCellDom = uiState.minimapCells[(mon.y + my) * w + (mon.x + mx)];
                rCellDom.style.backgroundColor = '#dc2626';
                rCellDom.style.opacity = '1';
              }
            }
          }
        } else if (mon.category === 'HIDDEN_BOSS' || mon.category === 'NOSFERATU_BOSS') {
          var hbDom = uiState.minimapCells[mon.y * w + mon.x];
          hbDom.style.backgroundColor = '#e11d48';
          hbDom.style.opacity = '1';
        } else if (mon.category === 'THRALL' && mTile && mTile.fog === T.FOG_STATES.VISIBLE) {
          var thDom = uiState.minimapCells[mon.y * w + mon.x];
          thDom.style.backgroundColor = '#c084fc';
          thDom.style.opacity = '1';
        } else if (mTile && mTile.fog === T.FOG_STATES.VISIBLE) {
          var mDom = uiState.minimapCells[mon.y * w + mon.x];
          mDom.style.backgroundColor = mon.category === 'WORLD_BOSS' ? '#ef4444' : '#fb923c';
          mDom.style.opacity = '1';
        }
      }
    }

    // Visible Rivals + Global Relic Aura Rivals + Player
    if (Array.isArray(state.heroes)) {
      for (var i = 0; i < state.heroes.length; i++) {
        var hero = state.heroes[i];
        if (!hero || !hero.alive || !T.inBounds(hero.x, hero.y, w, h)) continue;
        var hDom = uiState.minimapCells[hero.y * w + hero.x];
        if (player && hero.id === player.id) {
          hDom.style.backgroundColor = '#48c78e';
          hDom.style.opacity = '1';
          hDom.classList.add('mm-player');
        } else {
          var hTile = state.grid[hero.y][hero.x];
          var relCnt = Array.isArray(hero.spiritRelics) ? hero.spiritRelics.length : 0;
          var hasDragonSoul = T.safeInt(hero.dragonSoulTurns, 0) > 0;
          var hasAura = Boolean(hasDragonSoul || hero.hasRelicAura || relCnt >= T.RELIC_AURA_THRESHOLD || T.safeInt(hero.ascensionTurns, 0) > 0 || T.safeInt(hero.coronationTurns, 0) > 0 || countHeroSuzerainties(state, hero.id) >= 2);
          if ((hTile && hTile.fog === T.FOG_STATES.VISIBLE) || hasAura) {
            hDom.style.backgroundColor = hasDragonSoul ? '#fb923c' : (hasAura ? '#e879f9' : '#f43f5e');
            hDom.style.opacity = '1';
            if (hasAura) hDom.classList.add('mm-aura');
          }
        }
      }
    }
  }

  function renderRivalLeaderboard(state) {
    var T = getTypes();
    var boardEl = byId('rival-leaderboard');
    if (!T || !boardEl || !Array.isArray(state.heroes)) return;

    if (state.mode === 'ABYSS_DUNGEON') {
      var AT = (typeof window !== 'undefined' && window.OtherHeroesAbyssTypes) ? window.OtherHeroesAbyssTypes : null;
      var fInfo = (AT && typeof AT.getFloorTheme === 'function') ? AT.getFloorTheme(state.floor) : { code: 'B' + state.floor + 'F', name: '심연의 미궁', desc: '' };
      var mons = Array.isArray(state.monsters) ? state.monsters : [];
      var aliveMons = mons.filter(function (m) { return m && m.alive; });
      var bossMon = null;
      for (var bm = 0; bm < aliveMons.length; bm++) {
        if (aliveMons[bm].isBoss || aliveMons[bm].isGatekeeper) { bossMon = aliveMons[bm]; break; }
      }
      var headerBadgeA = byId('rival-alive-badge');
      if (headerBadgeA) headerBadgeA.textContent = fInfo.code + ' · 적 ' + aliveMons.length;
      var mobAliveBadgeA = byId('mobile-tab-alive');
      if (mobAliveBadgeA) mobAliveBadgeA.textContent = fInfo.code;
      var cmdAliveBadgeA = byId('cmd-tab-alive');
      if (cmdAliveBadgeA) cmdAliveBadgeA.textContent = String(aliveMons.length);

      var st = state.stats || {};
      var pHtml = '<div class="abyss-side-header" style="color:#c084fc;">🕳️ ' + escapeHtml(fInfo.code + ' ' + fInfo.name) + '</div>';
      pHtml += '<div class="abyss-side-card"><div class="abyss-side-meta"><div class="abyss-side-role">' + escapeHtml(fInfo.desc) + '</div></div></div>';
      if (bossMon) {
        var bRole = T.COMBAT_ROLE_LABELS[bossMon.combatRole] || '';
        pHtml +=
          '<div class="abyss-side-card is-leader">' +
            '<div class="pixel-sprite abyss-hero-portrait" style="' + getEntityPortraitStyle(bossMon, 42, bossMon.spriteFrame) + 'flex:0 0 42px;"></div>' +
            '<div class="abyss-side-meta">' +
              '<div class="abyss-side-title"><strong>' + escapeHtml(bossMon.name) + '</strong><span class="abyss-slot-pill">' + (bossMon.isBoss ? ('P' + T.safeInt(state.bossPhase, 1)) : '수호자') + '</span></div>' +
              '<div class="abyss-side-role">상성: ' + escapeHtml(bRole) + (bossMon.vulnerableTurns > 0 ? ' · ⚡빈틈 노출!' : '') + '</div>' +
              '<div class="abyss-side-stats">⚔' + bossMon.atk + ' · ♥' + bossMon.hp + '/' + bossMon.maxHp + ' · 🛡' + bossMon.armor + '</div>' +
            '</div>' +
          '</div>';
      } else if (state.floor < 5) {
        pHtml += '<div class="abyss-side-rival" style="color:#6ee7b7;">🔓 층 수호자 격파 완료! 하강 계단으로 내려가세요.</div>';
      }
      pHtml +=
        '<div class="abyss-side-card"><div class="abyss-side-meta">' +
          '<div class="abyss-side-title"><strong>단신 원정 기록</strong></div>' +
          '<div class="abyss-side-stats">⚔ 처치 ' + T.safeInt(st.monstersSlain, 0) + ' · ⚡ 장판회피 ' + T.safeInt(st.telegraphsDodged, 0) + ' · 🔧 함정해체 ' + T.safeInt(st.trapsDisarmed, 0) + '</div>' +
        '</div></div>';
      boardEl.innerHTML = pHtml;
      return;
    }

    var player = getPlayerHero(state);
    var ranked = state.heroes.slice().map(function (h) {
      return {
        hero: h,
        score: T.computeHeroScore(h, state),
        suzerains: countHeroSuzerainties(state, h.id),
        relicCount: Array.isArray(h.spiritRelics) ? h.spiritRelics.length : 0
      };
    });

    ranked.sort(function (a, b) {
      if (a.hero.alive !== b.hero.alive) return a.hero.alive ? -1 : 1;
      return b.score - a.score;
    });

    var aliveTotal = 0;
    for (var a = 0; a < ranked.length; a++) {
      if (ranked[a].hero.alive) aliveTotal++;
    }
    var headerBadge = byId('rival-alive-badge');
    if (headerBadge) {
      headerBadge.textContent = '생존 ' + aliveTotal + ' / ' + ranked.length + '인';
    }
    var mobAliveBadge = byId('mobile-tab-alive');
    if (mobAliveBadge) {
      mobAliveBadge.textContent = aliveTotal + '/' + ranked.length;
    }
    var cmdAliveBadge = byId('cmd-tab-alive');
    if (cmdAliveBadge) {
      cmdAliveBadge.textContent = String(aliveTotal);
    }

    var rowsHtml = '';
    for (var i = 0; i < ranked.length; i++) {
      var item = ranked[i];
      var h = item.hero;
      var isMe = Boolean(player && h.id === player.id);
      var hasAura = Boolean(h.alive && (h.hasRelicAura || item.relicCount >= T.RELIC_AURA_THRESHOLD || T.safeInt(h.ascensionTurns, 0) > 0 || T.safeInt(h.dragonSoulTurns, 0) > 0));
      var hTile = state.grid && state.grid[h.y] ? state.grid[h.y][h.x] : null;
      var canLocate = Boolean(h.alive && (isMe || hasAura || (hTile && hTile.fog === T.FOG_STATES.VISIBLE)));
      var pStyle = getEntityPortraitStyle(h, 28, h.spriteFrame);
      var roleText = T.COMBAT_ROLE_LABELS[h.combatRole] || '';
      var truceTurns = !isMe && player && player.truces ? T.safeInt(player.truces[h.id], 0) : 0;
      var ascMax = (T.VICTORY_CONFIG && T.VICTORY_CONFIG.FEAT && T.VICTORY_CONFIG.FEAT.ascensionTurnsRequired) || 6;
      var prefShort = h.preferredVictory === 'DIPLOMATIC' ? '🏛️도시외교' : (h.preferredVictory === 'FEAT' ? '👑영물' : '⚔️패권');
      var prefCls = 'vic-focus-' + String(h.preferredVictory || 'DOMINATION').toLowerCase();
      var partCnt = Array.isArray(h.relicParts) ? h.relicParts.length : 0;
      var EngForLb = getEngine();
      var inDirectLoS = Boolean(
        !isMe && h.alive && player && player.alive &&
        ((EngForLb && typeof EngForLb.isHeroInDirectPlayerLineOfSight === 'function' && EngForLb.isHeroInDirectPlayerLineOfSight(state, h)) ||
          (hTile && hTile.fog === T.FOG_STATES.VISIBLE && T.chebyshevDist(player.x, player.y, h.x, h.y) <= 6))
      );
      var hasEligibleThreat = Boolean(
        EngForLb && typeof EngForLb.findCoalitionThreatTarget === 'function' && player && EngForLb.findCoalitionThreatTarget(state, player)
      );
      var canSendOffer = Boolean(
        inDirectLoS && hasEligibleThreat && state.status === 'PLAYING' &&
        !player.coalitionPact && !h.coalitionPact &&
        !(player.coalitionCooldowns && T.safeInt(player.coalitionCooldowns[h.id], 0) > 0)
      );

      var statusMeta = '';
      if (!h.alive) {
        statusMeta = '<span class="lb-dead-tag">' + T.safeInt(h.deathTurn, state.turn) + '턴 전사' + (h.killerName ? ' (' + escapeHtml(h.killerName) + ')' : '') + '</span>';
      } else {
        var tags = [];
        if (T.safeInt(h.dragonSoulTurns, 0) > 0) tags.push('<span class="lb-tag kw-dragon-soul">용신 ' + h.dragonSoulTurns + '턴</span>');
        if (h.pentagonForged || T.heroHasPentagonRelic(h)) tags.push('<span class="lb-tag lb-relic">펜타곤</span>');
        else if (partCnt > 0) tags.push('<span class="lb-tag lb-suz">파츠 ' + partCnt + '/5</span>');
        if (item.relicCount > 0) tags.push('<span class="lb-tag lb-relic">영물 ' + item.relicCount + (hasAura ? '!' : '') + '</span>');
        if (T.safeInt(h.ascensionTurns, 0) > 0) tags.push('<span class="lb-tag lb-ascend">각성 ' + h.ascensionTurns + '/' + ascMax + '</span>');
        if (item.suzerains > 0) tags.push('<span class="lb-tag lb-suz">종주 ' + item.suzerains + '</span>');
        if (T.safeInt(h.notoriety, 0) >= 100) tags.push('<span class="lb-tag lb-bounty">현상 ' + h.notoriety + 'G</span>');
        if (truceTurns > 0) tags.push('<span class="lb-tag lb-truce">동맹 ' + truceTurns + '턴</span>');
        statusMeta = tags.join(' ');
      }

      rowsHtml +=
        '<div class="lb-row ' + (isMe ? 'lb-me ' : '') + (!h.alive ? 'lb-dead ' : '') + (canLocate ? 'lb-locatable' : '') + '" ' +
          (canLocate ? 'data-pan-x="' + h.x + '" data-pan-y="' + h.y + '"' + (!isMe ? ' data-lock-hero="' + escapeHtml(h.id) + '"' : '') : '') + '>' +
          '<span class="lb-rank">#' + (i + 1) + '</span>' +
          '<div class="pixel-sprite lb-portrait" style="' + pStyle + '"></div>' +
          '<div class="lb-main">' +
            '<div class="lb-name-line">' +
              '<strong>' + escapeHtml(h.name) + '</strong>' +
              '<small>Lv.' + T.safeInt(h.level, 1) + ' ' + escapeHtml(roleText) + '</small>' +
            '</div>' +
            '<div class="lb-sub-line">' + (statusMeta || '<span class="lb-neutral">대륙 개척 중</span>') + '</div>' +
          '</div>' +
          (canSendOffer ? '<button type="button" class="lb-coalition-btn" data-coalition-hero="' + escapeHtml(h.id) + '" title="연합 밀서 발송 (무소모)">밀서</button>' : '') +
          (canLocate && !isMe ? '<button type="button" class="lb-track-btn" data-track-hero="' + escapeHtml(h.id) + '" title="추적">추적</button>' : '') +
          '<span class="lb-score">' + item.score + '점</span>' +
        '</div>';
    }
    boardEl.innerHTML = rowsHtml;
  }

  // ----------------------------------------------------------------------------
  // 5. FLOATING 1-SECOND CLASH PREVIEW TOOLTIP & BOTTOM STATUS BAR
  // ----------------------------------------------------------------------------

  function renderPlayerTileStatusBar(state) {
    var T = getTypes();
    var statusEl = byId('tile-status-info');
    var player = getPlayerHero(state);
    if (!T || !statusEl || !player || !state.grid) return;

    var cell = state.grid[player.y] ? state.grid[player.y][player.x] : null;
    if (!cell) return;
    if (state.mode === 'ABYSS_DUNGEON') {
      var ATBar = (typeof window !== 'undefined' && window.OtherHeroesAbyssTypes) ? window.OtherHeroesAbyssTypes : null;
      var tMetaA = (ATBar && ATBar.TILE_META && ATBar.TILE_META[cell.tileId]) ? ATBar.TILE_META[cell.tileId] : { name: '지하 석재 바닥' };
      var aMsg = 'B' + state.floor + 'F (' + player.x + ',' + player.y + ') ' + tMetaA.name;
      if (cell.trap) {
        aMsg += cell.trap.disarmed ? ' · ✓ 함정 해체됨' : (cell.trap.triggered ? ' · × 함정 발동됨' : ' · ⚠ 함정!');
      }
      if (Array.isArray(state.telegraphs) && state.telegraphs.length > 0) {
        aMsg += ' · ⚠️ 보스 장판 예고! 질주([F]) 회피!';
      } else if (state.floor < 5) {
        aMsg += state.stairsSealed ? ' · 🔒 수호자 처치 필요' : ' · 🔓 계단으로 내려가세요';
      }
      statusEl.textContent = aMsg;
      return;
    }
    var CTt = (state.mode === 'CASTLE_NOSFERATU' && typeof window !== 'undefined' && window.OtherHeroesCastleTypes) ? window.OtherHeroesCastleTypes : null;
    var meta = (CTt && CTt.TILE_META && CTt.TILE_META[cell.tileId])
      ? CTt.TILE_META[cell.tileId]
      : (T.TILE_METADATA[cell.tileId] || T.TILE_METADATA[0]);
    var msg = '📍 (' + player.x + ',' + player.y + ') ' + meta.name + ' · 휴식 +' + meta.restHeal + '❤️';
    if (cell.trace) {
      msg += ' · 👣 ' + cell.trace;
    }
    statusEl.textContent = msg;
  }

  function updateHoverTooltip(tipData, clientX, clientY, options) {
    var opts = options || {};
    var isTouchSheet = Boolean(opts.pinnedTouch);
    var tipEl = byId('clash-tooltip');
    var statusEl = byId('tile-status-info');
    if (!tipEl || !tipData) {
      hideHoverTooltip();
      return;
    }

    if (!isTouchSheet && isMobileViewport()) {
      return;
    }

    if (!isTouchSheet && uiState.mobilePinnedTooltip) {
      return;
    }

    if (statusEl) {
      var barTxt = '🔍 (' + tipData.x + ', ' + tipData.y + ') ' + tipData.terrainName;
      if (tipData.restHeal > 0) barTxt += ' · 휴식 +' + tipData.restHeal + '❤️';
      if (tipData.trace) barTxt += '  |  👣 ' + tipData.trace;
      statusEl.textContent = barTxt;
    }

    var hasRichContent = Boolean(
      isTouchSheet ||
      tipData.combatPreview ||
      tipData.worldRelic ||
      tipData.auraRivalInFog ||
      tipData.cityInfo ||
      tipData.trace ||
      tipData.hasTombstone
    );

    if (!hasRichContent) {
      tipEl.classList.add('hidden');
      return;
    }

    var html = '<div class="tip-header"><span>(' + tipData.x + ', ' + tipData.y + ') ' + escapeHtml(tipData.terrainName) + '</span>' +
      '<span class="tip-header-right">' +
      (tipData.restHeal > 0 ? '<small>휴식 +' + tipData.restHeal + '❤️</small>' : '') +
      (isTouchSheet ? '<button type="button" class="tip-close-btn" data-tip-close="1" aria-label="전술 정보 닫기">×</button>' : '') +
      '</span></div>';

    if (tipData.worldRelic) {
      html +=
        '<div class="tip-section tip-relic-box">' +
          '<div class="tip-sec-title">고대 영물 제단</div>' +
          '<div><strong>' + escapeHtml(tipData.worldRelic.name) + '</strong></div>' +
          '<div class="tip-muted">' + escapeHtml(tipData.worldRelic.description) + '</div>' +
        '</div>';
    }

    if (tipData.auraRivalInFog) {
      html +=
        '<div class="tip-section tip-aura-box">' +
          '<div class="tip-sec-title">영물 공명 감지</div>' +
          '<div><strong>' + escapeHtml(tipData.auraRivalInFog.name) + '</strong> (' + escapeHtml(tipData.auraRivalInFog.className) + ')</div>' +
          '<div class="tip-muted">영물 ' + tipData.auraRivalInFog.relicCount + '개 보유 · 위치 노출 중</div>' +
        '</div>';
    }

    if (tipData.cityInfo) {
      var ci = tipData.cityInfo;
      html +=
        '<div class="tip-section tip-city-box">' +
          '<div class="tip-sec-title">' + escapeHtml(ci.name) + (ci.isRuined ? ' [폐허]' : '') + '</div>' +
          '<div>' + (ci.isRuined ? ('재건 ' + ci.ruinedTurnsLeft + '턴') : ('종주국: ' + escapeHtml(ci.suzerainName || '중립') + ' · 우호 ' + ci.myFavor + '/100')) + '</div>' +
          '<div class="tip-muted">' + escapeHtml(ci.bonusDesc) + '</div>' +
        '</div>';
    }

    if (tipData.combatPreview) {
      var cp = tipData.combatPreview;
      var clash = cp.clash;
      var affBadge = '';

      var verdict = '';
      if (clash.defenderAfter.died && clash.attackerAfter.hpLost === 0) {
        verdict = '<span class="verdict-perfect">1합 무피해 처치</span>';
      } else if (clash.defenderAfter.died && !clash.attackerAfter.died) {
        verdict = '<span class="verdict-kill">1합 처치 (내 체력 -' + clash.attackerAfter.hpLost + ')</span>';
      } else if (clash.attackerAfter.died) {
        verdict = '<span class="verdict-danger">위험: 반격 사망 가능</span>';
      } else {
        verdict = '<span class="verdict-trade">약 ' + cp.estTurns + '합 예상 (이번 합 -' + clash.attackerAfter.hpLost + ')</span>';
      }

      html +=
        '<div class="tip-section tip-clash-box">' +
          '<div class="tip-clash-title">' +
            '<strong>' + escapeHtml(cp.targetName) + '</strong> ' +
            '<small>Lv.' + cp.targetLevel + ' · ' + escapeHtml(cp.targetClass) + '</small>' +
          '</div>' +
          affBadge +
          '<div class="tip-vs-grid">' +
            '<div class="vs-col">' +
              '<div class="vs-lbl">나 (교전 전 → 1합 후)</div>' +
              '<div>⚔️' + cp.playerStats.atk + ' · 🛡️' + cp.playerStats.armor + '→<strong>' + clash.attackerAfter.armor + '</strong> · ❤️' + cp.playerStats.hp + '→<strong>' + clash.attackerAfter.hp + '</strong></div>' +
            '</div>' +
            '<div class="vs-col">' +
              '<div class="vs-lbl">상대 (교전 전 → 1합 후)</div>' +
              '<div>⚔️' + cp.targetStats.atk + ' · 🛡️' + cp.targetStats.armor + '→<strong>' + clash.defenderAfter.armor + '</strong> · ❤️' + cp.targetStats.hp + '→<strong>' + clash.defenderAfter.hp + '</strong></div>' +
            '</div>' +
          '</div>' +
          '<div class="tip-verdict-row">' + verdict + '</div>' +
          '<div class="tip-loot-row">처치: ' + escapeHtml(cp.lootHint) + '</div>' +
        '</div>';
    }

    if (tipData.hasTombstone) {
      html += '<div class="tip-trace-line">영웅이 전사한 자리</div>';
    }
    if (tipData.trace) {
      html += '<div class="tip-trace-line">👣 ' + escapeHtml(tipData.trace) + '</div>';
    }

    if (isTouchSheet) {
      var actLabel = tipData.combatPreview
        ? (escapeHtml(tipData.combatPreview.targetName) + ' 추격')
        : (tipData.cityInfo && !tipData.cityInfo.isRuined
          ? (escapeHtml(tipData.cityInfo.name) + ' 방문')
          : (tipData.worldRelic
            ? '제단 이동'
            : (tipData.passable ? '이동' : '')));
      html +=
        '<div class="tip-touch-actions">' +
          (actLabel
            ? '<button type="button" class="primary-button tip-act-btn" data-tip-go-x="' + tipData.x + '" data-tip-go-y="' + tipData.y + '">' + actLabel + '</button>'
            : '') +
          '<button type="button" class="secondary-button tip-dismiss-btn" data-tip-close="1">닫기</button>' +
        '</div>';
    }

    tipEl.innerHTML = html;
    tipEl.classList.toggle('clash-tooltip-pinned', isTouchSheet);
    tipEl.classList.remove('hidden');

    if (isTouchSheet) {
      uiState.mobilePinnedTooltip = { x: tipData.x, y: tipData.y, openedAt: Date.now() };
      tipEl.style.left = '';
      tipEl.style.top = '';
      return;
    }

    var vw = window.innerWidth || 1280;
    var vh = window.innerHeight || 720;
    var rect = tipEl.getBoundingClientRect();
    var left = clientX + 18;
    var top = clientY + 18;
    if (left + rect.width > vw - 16) left = Math.max(12, clientX - rect.width - 18);
    if (top + rect.height > vh - 16) top = Math.max(58, vh - rect.height - 16);
    tipEl.style.left = Math.round(left) + 'px';
    tipEl.style.top = Math.round(top) + 'px';
  }

  function handleTileLongPress(tipData, clientX, clientY) {
    if (!tipData) return;
    updateHoverTooltip(tipData, clientX, clientY, { pinnedTouch: true });
  }

  function hideHoverTooltip() {
    uiState.mobilePinnedTooltip = null;
    var tipEl = byId('clash-tooltip');
    if (tipEl) {
      tipEl.classList.add('hidden');
      tipEl.classList.remove('clash-tooltip-pinned');
    }
    if (uiState.gameState) renderPlayerTileStatusBar(uiState.gameState);
  }

  // ============================================================================
  // CHRONICLE BROADCAST LOG DRAWER
  // ============================================================================

  function toggleChronicleDrawer(forceOpen) {
    var drawer = byId('chronicle-drawer');
    if (!drawer) return;
    uiState.chronicleDrawerOpen = typeof forceOpen === 'boolean' ? forceOpen : !uiState.chronicleDrawerOpen;
    drawer.classList.toggle('hidden', !uiState.chronicleDrawerOpen);
    syncMobileTabButtons();
    var Audio = getAudio();
    if (Audio) Audio.playUiClick();
    if (uiState.chronicleDrawerOpen && uiState.gameState) {
      renderChronicleDrawerList(uiState.gameState);
    }
  }

  function renderChronicleDrawerList(state) {
    var T = getTypes();
    var listEl = byId('chronicle-log-list');
    if (!T || !listEl) return;

    var broadcasts = Array.isArray(state.broadcasts) ? state.broadcasts : [];
    var filter = uiState.chronicleFilter || 'ALL';
    var items = [];

    for (var i = broadcasts.length - 1; i >= 0; i--) {
      var b = broadcasts[i];
      if (!b) continue;
      var cat = b.category || '';
      if (filter === 'RELIC' && cat !== 'SPIRIT_RELIC' && cat !== 'SPIRIT_DESCENT' && cat !== 'RELIC_VANISHED' && cat !== 'BOSS_SLAIN') continue;
      if (filter === 'DIPLOMACY' && cat !== 'DIPLOMACY' && cat !== 'CORONATION_WARNING' && cat !== 'PLUNDER' && cat !== 'ALLIANCE') continue;
      if (filter === 'COMBAT' && cat !== 'HERO_SLAIN' && cat !== 'BETRAYAL' && cat !== 'PLUNDER' && cat !== 'BOSS_SLAIN') continue;
      items.push(b);
    }

    if (items.length === 0) {
      listEl.innerHTML = '<div class="drawer-empty">기록 없음</div>';
      return;
    }

    var html = '';
    for (var j = 0; j < items.length; j++) {
      var ev = items[j];
      var meta = BROADCAST_CATEGORY_META[ev.category] || { label: '기록', cls: 'cat-gold', icon: '📜' };
      var hasCoords = typeof ev.x === 'number' && typeof ev.y === 'number';
      html +=
        '<div class="drawer-log-item ' + (hasCoords ? 'log-clickable' : '') + '" ' +
          (hasCoords ? 'data-pan-x="' + ev.x + '" data-pan-y="' + ev.y + '"' : '') + '>' +
          '<div class="drawer-log-top">' +
            '<span class="ticker-cat ' + meta.cls + '">' + meta.icon + ' ' + meta.label + '</span>' +
            '<span class="drawer-turn">' + T.safeInt(ev.turn, 1) + '턴</span>' +
          '</div>' +
          '<div class="drawer-log-msg">' + escapeHtml(ev.text || ev.message || '') + '</div>' +
        '</div>';
    }
    listEl.innerHTML = html;
  }

  // ============================================================================
  // MODAL 1 — HERO SELECTION & SEED START OVERLAY
  // ============================================================================

  var DIFFICULTY_META = {
    EASY: { label: '쉬움' },
    NORMAL: { label: '보통' },
    HARD: { label: '어려움' }
  };

  function isDifficultyUnlocked(diffId) {
    if (diffId === 'EASY') return true;
    try {
      if (!window.localStorage) return false;
      if (window.localStorage.getItem('other_heroes_secret_unlock_' + diffId) === '1') return true;
      if (diffId === 'NORMAL') {
        return window.localStorage.getItem('other_heroes_played_once_v1') === '1' ||
          window.localStorage.getItem('other_heroes_won_once_v1') === '1';
      }
      if (diffId === 'HARD') {
        return window.localStorage.getItem('other_heroes_won_once_v1') === '1';
      }
    } catch (_err) { /* ignore */ }
    return false;
  }

  function markPlayedOnceForDifficulty() {
    try {
      if (window.localStorage) {
        window.localStorage.setItem('other_heroes_played_once_v1', '1');
      }
    } catch (_err) { /* ignore */ }
  }

  function unlockDifficultySecretly(diffId) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem('other_heroes_secret_unlock_' + diffId, '1');
      }
    } catch (_err) { /* ignore */ }
  }

  function getRecommendedDifficulty() {
    try {
      var saved = window.localStorage && window.localStorage.getItem('other_heroes_rec_diff_v1');
      if ((saved === 'EASY' || saved === 'NORMAL' || saved === 'HARD') && isDifficultyUnlocked(saved)) {
        return saved;
      }
    } catch (_err) { /* ignore */ }
    return 'EASY';
  }

  function setRecommendedDifficulty(diffId) {
    try {
      if (window.localStorage && (diffId === 'EASY' || diffId === 'NORMAL' || diffId === 'HARD')) {
        window.localStorage.setItem('other_heroes_rec_diff_v1', diffId);
      }
    } catch (_err) { /* ignore */ }
  }

  function promoteDifficultyOnVictory(playedDiff) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem('other_heroes_won_once_v1', '1');
        window.localStorage.setItem('other_heroes_played_once_v1', '1');
      }
    } catch (_err) { /* ignore */ }
    var curRec = getRecommendedDifficulty();
    if (playedDiff === 'EASY' && curRec === 'EASY') {
      setRecommendedDifficulty('NORMAL');
      showToast('🏆 쉬움 우승! 다음 판부터 [보통] 난이도가 자동 추천됩니다.', 'tone-gold');
    } else if (playedDiff === 'NORMAL' && curRec === 'NORMAL') {
      setRecommendedDifficulty('HARD');
      showToast('🏆 보통 우승! 다음 판부터 [어려움] 난이도가 자동 추천됩니다.', 'tone-gold');
    }
  }

  function renderDifficultySelector() {
    var row = byId('difficulty-select-row');
    if (!row) return;
    var rec = getRecommendedDifficulty();
    if (!uiState.selectedDifficulty || !isDifficultyUnlocked(uiState.selectedDifficulty)) {
      uiState.selectedDifficulty = rec;
    }
    var cur = uiState.selectedDifficulty;
    var btns = row.querySelectorAll('.diff-btn[data-difficulty]');
    for (var i = 0; i < btns.length; i++) {
      var b = btns[i];
      var d = b.getAttribute('data-difficulty');
      var meta = DIFFICULTY_META[d] || DIFFICULTY_META.EASY;
      var unlocked = isDifficultyUnlocked(d);
      var isSel = unlocked && d === cur;
      b.classList.toggle('active', isSel);
      b.classList.toggle('locked', !unlocked);
      b.setAttribute('aria-checked', isSel ? 'true' : 'false');
      b.setAttribute('aria-disabled', unlocked ? 'false' : 'true');
      b.innerHTML = (unlocked ? '' : '🔒 ') + escapeHtml(meta.label);
    }
  }

  function openHeroSelectModal() {
    stopAutoExplore();
    stopAutoTargetOrder();
    var modal = byId('hero-select-modal');
    if (!modal) return;
    uiState.selectedDifficulty = getRecommendedDifficulty();
    var s1Btn = byId('btn-open-stage1');
    var s3Btn = byId('btn-open-stage3');
    if (s1Btn) s1Btn.classList.toggle('active', uiState.selectedStage !== 3);
    if (s3Btn) s3Btn.classList.toggle('active', uiState.selectedStage === 3);
    renderHeroSelectGrid();
    renderDifficultySelector();
    var seedInput = byId('seed-input');
    if (seedInput) {
      seedInput.value = String(Math.floor(100000 + Math.random() * 899999));
    }
    modal.classList.remove('hidden');
  }

  function closeHeroSelectModal() {
    var modal = byId('hero-select-modal');
    if (modal) modal.classList.add('hidden');
  }

  function renderHeroSelectGrid() {
    var T = getTypes();
    var CT = (typeof window !== 'undefined' && window.OtherHeroesCastleTypes) ? window.OtherHeroesCastleTypes : null;
    var grid = byId('hero-select-grid');
    if (!T || !grid) return;

    var isStage3 = uiState.selectedStage === 3 && CT && Array.isArray(CT.CASTLE_HEROES);
    var startBtn = byId('btn-start-expedition');
    if (startBtn) startBtn.textContent = '출정';

    if (isStage3) {
      var list3 = CT.CASTLE_HEROES;
      var sel3 = CT.getHeroById(uiState.selectedHeroClassId);
      if (!sel3 || list3.indexOf(sel3) < 0) {
        sel3 = list3[0];
        uiState.selectedHeroClassId = sel3.id;
      }
      var html3 = '';
      for (var c3 = 0; c3 < list3.length; c3++) {
        var hc = list3[c3];
        var isSel3 = hc.id === uiState.selectedHeroClassId;
        var pStyle3 = getEntityPortraitStyle(hc, 64, hc.spriteFrame);
        var roleName3 = T.COMBAT_ROLE_LABELS[hc.combatRole] || hc.roleLabel;
        var arch3 = CT.getArchetype ? CT.getArchetype(hc.archetype) : { name: hc.archetypeLabel || '전투', actionName: '공용 액션', icon: '⚔️' };
        var kwNames3 = [];
        if (Array.isArray(hc.keywords)) {
          for (var kw3 = 0; kw3 < hc.keywords.length; kw3++) {
            kwNames3.push((T.KEYWORD_LABELS && T.KEYWORD_LABELS[hc.keywords[kw3]]) || hc.keywords[kw3]);
          }
        }
        html3 +=
          '<button type="button" class="hero-pick-card ' + (isSel3 ? 'selected' : '') + '" data-hero-id="' + escapeHtml(hc.id) + '">' +
            '<div class="hpc-top">' +
              '<div class="pixel-sprite hpc-portrait" style="' + pStyle3 + '"></div>' +
              '<div class="hpc-title-box">' +
                '<div class="hpc-title">' + escapeHtml(hc.title) + (hc.isNewCastleHero ? ' · NEW' : '') + '</div>' +
                '<div class="hpc-name">' + escapeHtml(hc.name) + '</div>' +
                '<span class="hpc-role-tag hpc-arch-tag">' + escapeHtml(arch3.icon + ' ' + arch3.name + '계 · ' + arch3.actionName) + '</span>' +
              '</div>' +
            '</div>' +
            '<div class="hpc-stats-bar">' +
              '<span>⚔️ 공 ' + hc.atk + '</span>' +
              '<span>🛡️ 방 ' + hc.maxArmor + '</span>' +
              '<span>❤️ 체 ' + hc.maxHp + '</span>' +
              (kwNames3.length > 0 ? ('<span>✨ ' + escapeHtml(kwNames3.join('·')) + '</span>') : '') +
            '</div>' +
            '<div class="hpc-power-box">' +
              '<div class="hpc-power-name">영능: ' + escapeHtml(hc.power.name) + ' <small>(쿨 ' + hc.power.cooldown + '턴)</small></div>' +
              '<div class="hpc-power-desc">' + escapeHtml(hc.power.desc) + (hc.passive && hc.passive.desc ? (' · ' + escapeHtml(hc.passive.desc)) : '') + '</div>' +
            '</div>' +
          '</button>';
      }
      grid.innerHTML = html3;
      var prev3 = byId('hero-mobile-preview');
      if (prev3 && sel3) {
        var archSel3 = CT.getArchetype ? CT.getArchetype(sel3.archetype) : { name: sel3.archetypeLabel || '전투', actionName: '공용 액션', icon: '⚔️' };
        prev3.innerHTML =
          '<div class="hmp-head">' +
            '<div class="pixel-sprite hmp-portrait" style="' + getEntityPortraitStyle(sel3, 52, sel3.spriteFrame) + '"></div>' +
            '<div class="hmp-title"><div><strong>' + escapeHtml(sel3.fullName) + '</strong></div><div class="hmp-tags"><span class="hpc-role-tag hpc-arch-tag">' + escapeHtml(archSel3.icon + ' ' + archSel3.name + '계 · ' + archSel3.actionName) + '</span></div></div>' +
          '</div>' +
          '<div class="hmp-stats"><span>⚔️공 <b>' + sel3.atk + '</b></span><span>🛡️방 <b>' + sel3.maxArmor + '</b></span><span>❤️체 <b>' + sel3.maxHp + '</b></span></div>' +
          '<div class="hmp-power"><strong>✨ ' + escapeHtml(sel3.power.name) + ' <small>(쿨 ' + sel3.power.cooldown + '턴)</small></strong><span>' + escapeHtml(sel3.power.desc) + '</span></div>';
      }
      return;
    }

    var selectedHero = T.HERO_BY_ID[uiState.selectedHeroClassId] || T.HERO_CLASSES[0];
    var html = '';
    for (var i = 0; i < T.HERO_CLASSES.length; i++) {
      var h = T.HERO_CLASSES[i];
      var selected = h.id === uiState.selectedHeroClassId;
      if (selected) selectedHero = h;
      var pStyle = getAtlasSpriteStyle('spritesheet_clean', h.spriteFrame, 64);
      var roleName = T.COMBAT_ROLE_LABELS[h.combatRole] || h.combatRole;
      var vicFocusText = (T.PREFERRED_VICTORY_LABELS && T.PREFERRED_VICTORY_LABELS[h.preferredVictory]) || '⚔️ 전투·패권 특화';
      var vicFocusCls = 'vic-focus-' + String(h.preferredVictory || 'DOMINATION').toLowerCase();

      html +=
        '<button type="button" class="hero-pick-card ' + (selected ? 'selected' : '') + '" data-hero-id="' + escapeHtml(h.id) + '">' +
          '<div class="hpc-top">' +
            '<div class="pixel-sprite hpc-portrait" style="' + pStyle + '"></div>' +
            '<div class="hpc-title-box">' +
              '<div class="hpc-title">' + escapeHtml(h.title) + '</div>' +
              '<div class="hpc-name">' + escapeHtml(h.name) + ' <small>(' + escapeHtml(h.className) + ')</small></div>' +
              '<span class="hpc-role-tag">계통: ' + escapeHtml(roleName) + '</span> ' +
              '<span class="hpc-vic-tag ' + vicFocusCls + '">' + escapeHtml(vicFocusText) + '</span>' +
            '</div>' +
          '</div>' +
          '<div class="hpc-stats-bar">' +
            '<span>⚔️ 공 ' + h.baseAtk + '</span>' +
            '<span>🛡️ 방 ' + h.baseMaxArmor + '</span>' +
            '<span>❤️ 체 ' + h.baseMaxHp + '</span>' +
            '<span>💰 ' + h.startGold + 'G</span>' +
            '<span>👁️ 시야 ' + h.visionRadius + '</span>' +
          '</div>' +
          '<div class="hpc-power-box">' +
            '<div class="hpc-power-name">영능: ' + escapeHtml(h.heroPower.name) + ' <small>(쿨 ' + h.heroPower.cooldown + '턴)</small></div>' +
            '<div class="hpc-power-desc">' + escapeHtml(h.heroPower.description) + '</div>' +
          '</div>' +
          '<div class="hpc-quote">“' + escapeHtml(h.quote) + '”</div>' +
        '</button>';
    }
    grid.innerHTML = html;

    var previewEl = byId('hero-mobile-preview');
    if (previewEl && selectedHero) {
      var selStyle = getAtlasSpriteStyle('spritesheet_clean', selectedHero.spriteFrame, 52);
      var selRole = T.COMBAT_ROLE_LABELS[selectedHero.combatRole] || selectedHero.combatRole;
      var selVicText = (T.PREFERRED_VICTORY_LABELS && T.PREFERRED_VICTORY_LABELS[selectedHero.preferredVictory]) || '⚔️ 전투·패권 특화';
      var selVicCls = 'vic-focus-' + String(selectedHero.preferredVictory || 'DOMINATION').toLowerCase();
      previewEl.innerHTML =
        '<div class="hmp-head">' +
          '<div class="pixel-sprite hmp-portrait" style="' + selStyle + '"></div>' +
          '<div class="hmp-title">' +
            '<div><strong>' + escapeHtml(selectedHero.fullName) + '</strong> <small>(' + escapeHtml(selectedHero.className) + ')</small></div>' +
            '<div class="hmp-tags">' +
              '<span class="hpc-role-tag">' + escapeHtml(selRole) + '</span> ' +
              '<span class="hpc-vic-tag ' + selVicCls + '">' + escapeHtml(selVicText) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="hmp-stats">' +
          '<span>⚔️공 <b>' + selectedHero.baseAtk + '</b></span>' +
          '<span>🛡️방 <b>' + selectedHero.baseMaxArmor + '</b></span>' +
          '<span>❤️체 <b>' + selectedHero.baseMaxHp + '</b></span>' +
          '<span>💰<b>' + selectedHero.startGold + 'G</b></span>' +
          '<span>👁️시야 <b>' + selectedHero.visionRadius + '</b></span>' +
        '</div>' +
        '<div class="hmp-power">' +
          '<strong>✨ ' + escapeHtml(selectedHero.heroPower.name) + ' <small>(쿨 ' + selectedHero.heroPower.cooldown + '턴)</small></strong>' +
          '<span>' + escapeHtml(selectedHero.heroPower.description) + '</span>' +
        '</div>';
    }
  }

  // ============================================================================
  // MODAL 2 — CIVILIZATION-STYLE CITY-STATE INTERACTION MODAL
  // ============================================================================

  function findCityById(state, cityId) {
    if (!state || !cityId || !Array.isArray(state.cityStates)) return null;
    for (var i = 0; i < state.cityStates.length; i++) {
      if (state.cityStates[i] && state.cityStates[i].id === cityId) return state.cityStates[i];
    }
    return null;
  }

  function openCityModal(cityId) {
    var s = uiState.gameState;
    var city = findCityById(s, cityId);
    if (!s || !city || city.isRuined) return;
    if (city.isClosed) {
      showToast('🔒 후반 결전으로 폐쇄된 도시국가입니다.', 'info');
      return;
    }

    hideHoverTooltip();
    stopAutoExplore();
    stopAutoTargetOrder();
    uiState.activeCityModalId = cityId;
    renderCityModalContent(s, city);
    var modal = byId('city-modal');
    if (modal) {
      var cTitle = modal.querySelector('.modal-header h2');
      if (cTitle) cTitle.textContent = s.mode === 'CASTLE_NOSFERATU' ? '혈족 가문' : '도시국가';
      modal.classList.remove('hidden');
    }
    var Audio = getAudio();
    if (Audio) Audio.playUiClick();
    maybeShowTutorial('city');
  }

  function closeCityModal() {
    uiState.activeCityModalId = null;
    var modal = byId('city-modal');
    if (modal) modal.classList.add('hidden');
  }

  function getDiscountedCost(state, player, baseCost) {
    var T = getTypes();
    var mult = 1.0;
    // Check Goldharbor suzerainty (25% discount)
    if (state && Array.isArray(state.cityStates)) {
      for (var i = 0; i < state.cityStates.length; i++) {
        var c = state.cityStates[i];
        if (c && c.id === 'goldharbor' && !c.isRuined && c.suzerainId === player.id) {
          mult *= 0.75;
        }
      }
    }
    // Check Diplomat Royal Decree active discount
    if (player && (T.safeInt(player.discountTurns, 0) > 0 || (player.tempBuff && T.safeInt(player.tempBuff.discountTurns, 0) > 0))) {
      mult *= 0.70;
    }
    return Math.max(1, Math.floor(baseCost * mult));
  }

  function renderCityModalContent(state, city) {
    var T = getTypes();
    var body = byId('city-modal-body');
    var player = getPlayerHero(state);
    if (!T || !body || !player) return;

    var tileStyle = state.mode === 'CASTLE_NOSFERATU'
      ? getCastleTileStyle(city.tileId || 8, 68)
      : getAtlasSpriteStyle('tileset_clean', city.tileId || 8, 68);
    var suzHero = city.suzerainId ? getHeroById(state, city.suzerainId) : null;
    var myFavor = city.favorByHero ? T.clamp(city.favorByHero[player.id], 0, 100) : 0;

    // Rival favors summary
    var favorChips = [];
    if (city.favorByHero && Array.isArray(state.heroes)) {
      for (var i = 0; i < state.heroes.length; i++) {
        var h = state.heroes[i];
        if (!h || !h.alive) continue;
        var fv = T.safeInt(city.favorByHero[h.id], 0);
        if (fv > 0 || h.id === player.id) {
          favorChips.push((h.id === player.id ? '⭐나' : h.name) + ' ' + fv);
        }
      }
    }

    var isCastleCity = state.mode === 'CASTLE_NOSFERATU';
    var donateCost = isCastleCity ? 0 : getDiscountedCost(state, player, T.CITY_STATE_CONFIG.donateGoldCost);
    var potionCost = isCastleCity ? 0 : getDiscountedCost(state, player, T.PROGRESSION.potions.shopPrice);
    var gearCost = isCastleCity ? 0 : getDiscountedCost(state, player, T.CITY_STATE_CONFIG.buyGearCost);
    var maxCityPotions = isCastleCity ? T.safeInt(player.maxPotions, 4) : 3;
    var houseHealCd = isCastleCity ? T.safeInt(city.healCooldownByHero && city.healCooldownByHero[player.id], 0) : 0;
    var housePotCd = isCastleCity ? T.safeInt(city.potionCooldownByHero && city.potionCooldownByHero[player.id], 0) : 0;

    var quest = city.quest || null;
    var hasActiveQuest = Boolean(quest && !quest.completed);
    var qCost = hasActiveQuest && quest.goldCost ? getDiscountedCost(state, player, quest.goldCost) : 0;
    var questHtml = '';
    if (isCastleCity) {
      var qProg = (quest && quest.progressByHero) ? T.safeInt(quest.progressByHero[player.id], 0) : 0;
      var qTarget = (quest && quest.targetCount) ? quest.targetCount : 2;
      questHtml =
        '<div class="city-quest-card">' +
          '<div class="cq-info">' +
            '<div class="cq-title">혈족 토벌 의뢰 (자동 누적): <strong>' + escapeHtml((quest && quest.name) || '야수·권속 토벌') + ' (' + qProg + '/' + qTarget + ')</strong></div>' +
            '<div class="cq-desc">달성 시 우호 +50(종주 패시브 해금) & 경험치 +25. 성관 회복/물약 보급은 쿨타임 무료입니다.</div>' +
          '</div>' +
          '<button type="button" class="retro-btn btn-emerald cq-inline-btn" data-city-action="REST" ' + (houseHealCd > 0 ? 'disabled' : '') + '>' +
            (houseHealCd > 0 ? ('회복 대기 ' + houseHealCd + '턴') : '무료 회복') +
          '</button>' +
        '</div>';
    } else if (hasActiveQuest) {
      questHtml =
        '<div class="city-quest-card">' +
          '<div class="cq-info">' +
            '<div class="cq-title">퀘스트: <strong>' + escapeHtml(quest.name || '의뢰') + '</strong></div>' +
            '<div class="cq-desc">' + escapeHtml(quest.description || ('우호 +' + T.safeInt(quest.favorGain, 25) + ' · 경험치 +' + T.safeInt(quest.xpGain, 25))) +
              (qCost > 0 ? ' (' + qCost + 'G)' : '') + '</div>' +
          '</div>' +
          '<button type="button" class="retro-btn btn-emerald cq-inline-btn" data-city-action="COMPLETE_QUEST">' +
            '수행' +
          '</button>' +
        '</div>';
    } else {
      questHtml = '<div class="city-quest-card cq-done">퀘스트 완료</div>';
    }

    // Preview 1:1 clash against City Guard Captain (`9 / 3🛡️ / 28❤️ + 보호막`)
    var guardTemplate = city.guard || T.MONSTER_TEMPLATES.guard_captain;
    var sceneApi = getSceneApi();
    var pCombat = {
      atk: player.atk,
      armor: player.armor,
      maxArmor: player.maxArmor,
      hp: player.hp,
      maxHp: player.maxHp,
      shield: Boolean(player.shield),
      keywords: Array.isArray(player.keywords) ? player.keywords : [],
      combatRole: player.combatRole
    };
    var gCombat = {
      atk: T.safeInt(guardTemplate.atk, 9),
      armor: T.safeInt(guardTemplate.armor !== undefined ? guardTemplate.armor : guardTemplate.maxArmor, 3),
      maxArmor: T.safeInt(guardTemplate.maxArmor, 3),
      hp: T.safeInt(guardTemplate.hp !== undefined ? guardTemplate.hp : guardTemplate.maxHp, 28),
      maxHp: T.safeInt(guardTemplate.maxHp, 28),
      shield: Boolean(guardTemplate.shield !== undefined ? guardTemplate.shield : true),
      keywords: Array.isArray(guardTemplate.keywords) ? guardTemplate.keywords : ['DIVINE_SHIELD'],
      combatRole: null
    };
    var guardClash = T.previewClash(pCombat, gCombat);
    var guardPortraitStyle = isCastleCity
      ? getEntityPortraitStyle(guardTemplate, 42, T.SPRITE_FRAMES.MONSTER_GUARD)
      : getAtlasSpriteStyle('spritesheet_clean', T.SPRITE_FRAMES.MONSTER_GUARD, 42);

    body.innerHTML =
      '<div class="city-info-pane">' +
        '<div class="city-header-row" style="border-left: 4px solid ' + escapeHtml(city.bannerColor || '#d4af37') + ';">' +
          '<div class="pixel-sprite city-tile-preview" style="' + tileStyle + '"></div>' +
          '<div class="city-header-info">' +
            '<h3>' + escapeHtml(city.name) + ' <small>(' + escapeHtml(city.type) + ')</small></h3>' +
            '<div class="city-bonus-line">종주: <strong>' + escapeHtml(city.suzerainBonus ? city.suzerainBonus.description : '') + '</strong></div>' +
            '<div class="city-suz-line">종주국: <strong>' + escapeHtml(suzHero ? suzHero.fullName : (isCastleCity ? '공석 (우호 50+)' : '공석 (우호 40+)')) + '</strong></div>' +
          '</div>' +
        '</div>' +

        '<div class="favor-gauge-box">' +
          '<div class="favor-label-row">' +
            '<span>우호도: <strong>' + myFavor + ' / 100</strong> ' + (isCastleCity ? '(혈맹 종주 50+)' : '(종주 40 · 파츠 50)') + '</span>' +
            (isCastleCity ? ('<span>물약: <strong>' + T.safeInt(player.potions, 0) + '/' + maxCityPotions + '</strong></span>') : ('<span>금화: <strong>' + T.safeInt(player.gold, 0) + 'G</strong></span>')) +
          '</div>' +
          '<div class="favor-bar-track">' +
            '<div class="favor-bar-fill" style="width:' + myFavor + '%;"></div>' +
            '<div class="favor-threshold-mark" style="left:' + (isCastleCity ? '50%' : '40%') + ';" title="종주국 최소 기준"></div>' +
          '</div>' +
          '<div class="favor-rivals-line">우호: ' + escapeHtml(favorChips.join(' · ')) + '</div>' +
          (function () {
            if (city.isImperialCabinet) {
              var claimed = Boolean(city.imperialRelicClaimedBy && city.imperialRelicClaimedBy[player.id]);
              var icFav = (T.LATE_GAME_CONFIG && T.LATE_GAME_CONFIG.imperialCabinetRelicFavor) || 50;
              return '<div class="city-part-strip">🏛 <strong>황실 하사 고대 영물</strong>: ' +
                (claimed ? '수령 완료' : ('우호 ' + icFav + ' 달성 시 미획득 고대 영물 1개 즉시 하사')) +
                '</div>';
            }
            var rp = city.relicPart;
            if (!rp) return '';
            var hasRp = Array.isArray(player.relicParts) && player.relicParts.some(function (p) {
              return (typeof p === 'string' ? p : (p && p.id)) === rp.id;
            });
            return '<div class="city-part-strip">' + rp.symbol + ' <strong>' + escapeHtml(rp.name) + '</strong>: ' +
              (hasRp ? '획득 완료' : ('우호 50 해금 (' + escapeHtml(rp.description) + ')')) +
              '</div>';
          })() +
        '</div>' +

        questHtml +

        '<div class="city-plunder-info-strip">' +
          '<div class="pixel-sprite" style="' + guardPortraitStyle + '"></div>' +
          '<div class="plunder-strip-text">' +
            '<div><strong>수비대장</strong> ⚔' + gCombat.atk + ' · 🛡' + gCombat.armor + ' · ♥' + gCombat.hp + '(보호막) → 1합 후 내 <strong>' + guardClash.attackerAfter.hp + '</strong> vs 적 <strong>' + guardClash.defenderAfter.hp + '</strong></div>' +
            '<small>' + (isCastleCity ? '처치: 즉시 3지선다 성장 보상 · +50 XP / 25턴 폐허' : '처치: +150G · 무구 / 현상금 +180G · 25턴 폐허') + '</small>' +
          '</div>' +
        '</div>' +
      '</div>' +

      '<footer class="city-fixed-actions">' +
        '<div class="city-actions-grid">' +
          (isCastleCity
            ? ('<button type="button" class="retro-btn btn-emerald city-quest-dock-btn" data-city-action="REST" ' + (houseHealCd > 0 ? 'disabled' : '') + '>' +
                '<strong>성관 무료 회복' + (houseHealCd > 0 ? (' (' + houseHealCd + '턴)') : '') + '</strong>' +
                '<small>HP · 방어 풀회복 (종주 쿨 6턴)</small>' +
              '</button>' +
              '<button type="button" class="retro-btn btn-blue" data-city-action="SUPPLY_POTION" ' + (housePotCd > 0 || player.potions >= maxCityPotions ? 'disabled' : '') + '>' +
                '<strong>성관 물약 보급' + (housePotCd > 0 ? (' (' + housePotCd + '턴)') : '') + '</strong>' +
                '<small>무료 +1 물약 (' + player.potions + '/' + maxCityPotions + ')</small>' +
              '</button>')
            : ('<button type="button" class="retro-btn btn-gold" data-city-action="DONATE_GOLD" ' + (player.gold < donateCost ? 'disabled' : '') + '>' +
                '<strong>후원 (' + donateCost + 'G)</strong>' +
                '<small>우호 +' + T.CITY_STATE_CONFIG.donateFavorGain + ' · 경험치 +' + T.CITY_STATE_CONFIG.donateXpGain + '</small>' +
              '</button>' +
              '<button type="button" class="retro-btn btn-blue" data-city-action="BUY_POTION" ' + (player.gold < potionCost || player.potions >= maxCityPotions ? 'disabled' : '') + '>' +
                '<strong>물약 (' + potionCost + 'G)</strong>' +
                '<small>+12♥ (' + player.potions + '/' + maxCityPotions + ')</small>' +
              '</button>' +
              (function () {
                var shopGear = city.shopGearId && T.GEAR_BY_ID[city.shopGearId];
                var statParts = [];
                if (shopGear) {
                  if (shopGear.atk) statParts.push('공+' + shopGear.atk);
                  if (shopGear.maxArmor) statParts.push('방+' + shopGear.maxArmor);
                  if (shopGear.maxHp) statParts.push('체+' + shopGear.maxHp);
                }
                var gearSub = shopGear ? (shopGear.name + ' · ' + statParts.join(' ')) : '누적 무구';
                return '<button type="button" class="retro-btn btn-blue" data-city-action="BUY_GEAR" ' + (player.gold < gearCost ? 'disabled' : '') + '>' +
                  '<strong>장비 (' + gearCost + 'G)</strong>' +
                  '<small>' + gearSub + '</small>' +
                '</button>';
              })() +
              '<button type="button" class="retro-btn btn-emerald city-quest-dock-btn" data-city-action="COMPLETE_QUEST" ' + (!hasActiveQuest ? 'disabled' : '') + '>' +
                '<strong>퀘스트</strong>' +
                '<small>' + (hasActiveQuest ? (qCost > 0 ? (qCost + 'G') : ('우호+' + T.safeInt(quest.favorGain, 25))) : '완료') + '</small>' +
              '</button>')) +
        '</div>' +
        '<div class="city-bottom-duo">' +
          '<button type="button" class="retro-btn btn-crimson city-plunder-dock-btn" data-city-action="PLUNDER_CITY">' +
            '<strong>' + (isCastleCity ? '성관 약탈' : '약탈') + '</strong>' +
            '<small>' + (isCastleCity ? '수비장 교전 → 즉시 3지선다 성장 보상' : '+150G · 무구 (현상금+180G)') + '</small>' +
          '</button>' +
          '<button type="button" class="secondary-button city-dismiss-btn" data-close-city-modal="1">닫기</button>' +
        '</div>' +
      '</footer>';

    void sceneApi;
  }

  function handleCitySubAction(subAction) {
    var T = getTypes();
    var s = uiState.gameState;
    var cityId = uiState.activeCityModalId;
    if (!T || !s || !cityId) return;

    if (subAction === T.CITY_SUB_ACTIONS.PLUNDER_CITY) {
      closeCityModal();
    }

    dispatchAction({
      type: T.ACTIONS.INTERACT_CITY,
      cityId: cityId,
      subAction: subAction
    });
  }

  // ============================================================================
  // MODAL 3 — AI RIVAL DIRECT ENCOUNTER MODAL (`state.activeEncounter`)
  // ============================================================================

  function resolveEncounterRival(state, enc) {
    if (!state || !enc) return null;
    if (enc.rival && enc.rival.id) {
      return getHeroById(state, enc.rival.id) || enc.rival;
    }
    var rId = enc.rivalId || enc.heroId || enc.targetId || enc.otherHeroId;
    return getHeroById(state, rId);
  }

  function openEncounterModal(state) {
    var T = getTypes();
    var modal = byId('encounter-modal');
    var body = byId('encounter-modal-body');
    if (!T || !modal || !body || !state || !state.activeEncounter) return;

    hideHoverTooltip();

    var enc = state.activeEncounter;
    var player = getPlayerHero(state);
    var rival = resolveEncounterRival(state, enc);
    if (!player || !rival) return;

    var myStyle = getEntityPortraitStyle(player, 68, player.spriteFrame);
    var rvStyle = getEntityPortraitStyle(rival, 68, rival.spriteFrame);

    var pCombat = {
      atk: player.atk,
      armor: player.armor,
      maxArmor: player.maxArmor,
      hp: player.hp,
      maxHp: player.maxHp,
      shield: Boolean(player.shield),
      keywords: Array.isArray(player.keywords) ? player.keywords : [],
      combatRole: player.combatRole
    };
    var rCombat = {
      atk: rival.atk,
      armor: rival.armor,
      maxArmor: rival.maxArmor,
      hp: rival.hp,
      maxHp: rival.maxHp,
      shield: Boolean(rival.shield),
      keywords: Array.isArray(rival.keywords) ? rival.keywords : [],
      combatRole: rival.combatRole
    };

    var clash = T.previewClash(pCombat, rCombat);
    var affinity = T.getAffinityAdvantage(player.combatRole, rival.combatRole);
    var myRole = T.COMBAT_ROLE_LABELS[player.combatRole] || '';
    var rvRole = T.COMBAT_ROLE_LABELS[rival.combatRole] || '';
    var persLabel = T.AI_PERSONALITY_LABELS[rival.aiPersonality] || rival.aiPersonality;
    var rvVicLabel = (T.PREFERRED_VICTORY_LABELS && T.PREFERRED_VICTORY_LABELS[rival.preferredVictory]) || '';
    var heroDef = T.HERO_BY_ID[rival.classId || rival.id];
    var quote = enc.quote || enc.greeting || enc.message || (heroDef && heroDef.quote) || '아르카디아의 길목에서 만났군.';

    var rGears = Array.isArray(rival.equipments) ? rival.equipments.length : 0;
    var rRelics = Array.isArray(rival.spiritRelics) ? rival.spiritRelics.length : 0;
    var truceLeft = player.truces ? T.safeInt(player.truces[rival.id], 0) : 0;

    var affBanner = '';

    var isCastleEnc = state.mode === 'CASTLE_NOSFERATU';
    var choiceMeta = [
      { id: 'SHARE_MAP', icon: '🗺', cls: 'btn-blue', title: '지도 교환', desc: '안개 지도 공유' },
      isCastleEnc
        ? { id: 'TRADE', icon: '🧪', cls: 'btn-gold', title: '보급 교환', desc: '물약 +1 또는 체력 +10 · 5턴 휴전' }
        : { id: 'TRADE', icon: '⚖', cls: 'btn-gold', title: '거래', desc: '물약 · 무구 거래' },
      { id: 'TRUCE_ALLY', icon: '⚑', cls: 'btn-emerald', title: isCastleEnc ? '임시 혈맹 (12턴)' : '임시 동맹 (25턴)', desc: '불가침 · 시야 공유' }
    ];
    if (player.alive && player.heroPower && T.safeInt(player.powerCooldown, 0) <= 0) {
      var pwrName = player.heroPower.name || '영능';
      choiceMeta.push({ id: 'POWER_DUEL', icon: '✨', cls: 'btn-crimson', title: pwrName + ' 쓰고 결투', desc: '영능 발동 후 즉시 교전' });
    }
    choiceMeta.push(
      { id: 'DUEL', icon: '⚔', cls: 'btn-crimson', title: '결투', desc: isCastleEnc ? ('1합: 나 ' + clash.attackerAfter.hp + ' vs 적 ' + clash.defenderAfter.hp + ' · 처치 시 3지선다 보상') : ('1합: 나 ' + clash.attackerAfter.hp + ' vs 적 ' + clash.defenderAfter.hp + ' · 무구 ' + rGears + ' · 영물 ' + rRelics + '(50%)') },
      { id: 'PASS_BY', icon: '→', cls: 'btn-slate', title: '지나가기', desc: '교전 회피' }
    );

    var btnsHtml = '';
    for (var i = 0; i < choiceMeta.length; i++) {
      var cm = choiceMeta[i];
      btnsHtml +=
        '<button type="button" class="enc-choice-btn ' + cm.cls + '" data-enc-choice="' + cm.id + '">' +
          '<span class="enc-choice-icon">' + cm.icon + '</span>' +
          '<div class="enc-choice-text">' +
            '<strong>' + escapeHtml(cm.title) + '</strong>' +
            '<small>' + escapeHtml(cm.desc) + '</small>' +
          '</div>' +
        '</button>';
    }

    var myDragonBadge = isCastleEnc
      ? (player.sovereignOfBlood ? '<div style="margin-top:4px;"><span class="kw-chip kw-dragon-soul">👑 진조의 혈관</span></div>' : '')
      : (T.safeInt(player.dragonSoulTurns, 0) > 0
        ? '<div style="margin-top:4px;"><span class="kw-chip kw-dragon-soul">🔥 용신의 화신 (' + player.dragonSoulTurns + '턴)</span></div>'
        : '');
    var rvDragonBadge = isCastleEnc
      ? (rival.sovereignOfBlood ? '<div style="margin-top:4px;"><span class="kw-chip kw-dragon-soul">👑 진조의 혈관</span></div>' : '')
      : (T.safeInt(rival.dragonSoulTurns, 0) > 0
        ? '<div style="margin-top:4px;"><span class="kw-chip kw-dragon-soul">🔥 용신의 화신 (' + rival.dragonSoulTurns + '턴)</span></div>'
        : '');
    var myLootLine = isCastleEnc
      ? ((player.buildName ? (escapeHtml(player.buildName) + ' Lv.' + (player.buildTier || 1) + ' · ') : '') + '🔮 유물 ' + (Array.isArray(player.cursedRelics) ? player.cursedRelics.length : 0) + '/3')
      : ('무구 ' + (Array.isArray(player.equipments) ? player.equipments.length : 0) + '종 · 영물 ' + (Array.isArray(player.spiritRelics) ? player.spiritRelics.length : 0) + '개');
    var rvLootLine = isCastleEnc
      ? ((rival.buildName ? (escapeHtml(rival.buildName) + ' Lv.' + (rival.buildTier || 1) + ' · ') : '') + '🔮 유물 ' + (Array.isArray(rival.cursedRelics) ? rival.cursedRelics.length : 0) + '/3' + (truceLeft > 0 ? ' · 🤝' + truceLeft + '턴' : ''))
      : ('무구 ' + rGears + '종 · 👑영물 ' + rRelics + '개' + (rival.notoriety > 0 ? ' · 💀' + rival.notoriety + 'G' : '') + (truceLeft > 0 ? ' · 🤝' + truceLeft + '턴' : ''));

    body.innerHTML =
      '<div class="enc-info-pane">' +
        '<div class="enc-vs-stage">' +
          '<div class="enc-fighter-card">' +
            '<div class="pixel-sprite enc-portrait" style="' + myStyle + '"></div>' +
            '<div class="enc-f-name">⭐ ' + escapeHtml(isMobileViewport() ? player.name : player.fullName) + '</div>' +
            myDragonBadge +
            '<div class="enc-f-meta">Lv.' + player.level + ' · ' + escapeHtml(myRole) + ' 계통</div>' +
            '<div class="enc-f-stats">⚔️' + player.atk + '  🛡️' + player.armor + '/' + player.maxArmor + '  ❤️' + player.hp + '/' + player.maxHp + '</div>' +
            '<div class="enc-f-loot">' + myLootLine + '</div>' +
          '</div>' +

          '<div class="enc-vs-badge">VS</div>' +

          '<div class="enc-fighter-card enc-rival-card">' +
            '<div class="pixel-sprite enc-portrait" style="' + rvStyle + '"></div>' +
            '<div class="enc-f-name">' + escapeHtml(isMobileViewport() ? rival.name : (rival.fullName || rival.name)) + '</div>' +
            rvDragonBadge +
            '<div class="enc-f-meta">Lv.' + rival.level + ' · ' + escapeHtml(rvRole) + '<br><span class="pers-pill">' + escapeHtml(persLabel) + '</span>' + (rvVicLabel ? ' <span class="pers-pill">' + escapeHtml(rvVicLabel) + '</span>' : '') + '</div>' +
            '<div class="enc-f-stats">⚔️' + rival.atk + '  🛡️' + rival.armor + '/' + rival.maxArmor + '  ❤️' + rival.hp + '/' + rival.maxHp + '</div>' +
            '<div class="enc-f-loot">' + rvLootLine + '</div>' +
          '</div>' +
        '</div>' +

        affBanner +

        '<div class="enc-quote-box">💬 <strong>' + escapeHtml(rival.name) + '</strong>: “' + escapeHtml(quote) + '”</div>' +
      '</div>' +

      '<footer class="enc-fixed-actions">' +
        '<div class="enc-choices-list">' + btnsHtml + '</div>' +
      '</footer>';

    modal.classList.remove('hidden');
    maybeShowTutorial('encounter');
  }

  function closeEncounterModal() {
    var modal = byId('encounter-modal');
    if (modal) modal.classList.add('hidden');
  }

  function openCoalitionModal(state) {
    var T = getTypes();
    var modal = byId('coalition-modal');
    var body = byId('coalition-modal-body');
    var offer = state && state.activeCoalitionOffer;
    if (!T || !modal || !body || !offer) return;

    hideHoverTooltip();
    stopAutoExplore();
    stopAutoTargetOrder();

    var pStyle = getAtlasSpriteStyle('spritesheet_clean', T.safeInt(offer.senderSprite, 0), 46);
    body.innerHTML =
      '<div class="coalition-offer-box">' +
        '<div class="coalition-sender-row">' +
          '<div class="pixel-sprite" style="' + pStyle + '"></div>' +
          '<div>' +
            '<strong>' + escapeHtml(offer.senderName || '라이벌 영웅') + '</strong> <small>(' + escapeHtml(offer.senderClass || '') + ')</small>' +
            '<div class="cq-desc">' + escapeHtml(offer.reasonText || '') + '</div>' +
          '</div>' +
        '</div>' +
        '<div class="city-part-strip">' +
          '표적: <strong>' + escapeHtml(offer.targetName || '') + '</strong><br>' +
          '효과: <strong>' + ((T.COALITION_CONFIG && T.COALITION_CONFIG.pactDurationTurns) || 25) + '턴 불가침</strong> · 3칸 내 교전 시 <strong>+75% 지원타 · 반격 -30%</strong>' +
        '</div>' +
        '<div class="coalition-actions-row">' +
          '<button type="button" class="retro-btn btn-emerald" data-coalition-accept="true">수락 (무소모)</button>' +
          '<button type="button" class="retro-btn btn-crimson" data-coalition-accept="false">거절</button>' +
        '</div>' +
      '</div>';

    if (modal.classList.contains('hidden')) {
      var Audio = getAudio();
      if (Audio && Audio.playCoalitionHorn) Audio.playCoalitionHorn();
      modal.classList.remove('hidden');
    }
  }

  function closeCoalitionModal() {
    var modal = byId('coalition-modal');
    if (modal) modal.classList.add('hidden');
  }

  // ============================================================================
  // MODAL 4 — SOVEREIGN VICTORY & SEPIA POST-MORTEM CHRONICLE OVERLAY
  // ============================================================================

  function clearChronicleTimers() {
    for (var i = 0; i < uiState.chronicleRevealTimers.length; i++) {
      clearTimeout(uiState.chronicleRevealTimers[i]);
    }
    uiState.chronicleRevealTimers = [];
  }

  function openEndingModal(state) {
    var T = getTypes();
    var modal = byId('ending-modal');
    var container = byId('ending-modal-card');
    var body = byId('ending-modal-body');
    if (!T || !modal || !container || !body || !state) return;

    clearChronicleTimers();

    // Dedicated Stage 2 Solo Hardcore Abyssal Dungeon Ending UI
    if (state.mode === 'ABYSS_DUNGEON') {
      var AT2 = (typeof window !== 'undefined' && window.OtherHeroesAbyssTypes) ? window.OtherHeroesAbyssTypes : null;
      var isWin2 = state.status === 'VICTORY';
      container.classList.toggle('chronicle-sepia-mode', !isWin2);
      container.classList.toggle('victory-royal-mode', isWin2);

      var soloHero = getPlayerHero(state) || (state.heroes && state.heroes[0]) || {};
      var fDef2 = (AT2 && typeof AT2.getFloorTheme === 'function') ? AT2.getFloorTheme(state.floor) : { code: 'B' + (state.floor || 1) + 'F', name: '심연의 미궁' };
      var st2 = state.stats || {};
      var colRel2 = Array.isArray(state.collectedRelics) ? state.collectedRelics : [];
      var relBadgesHtml = '';
      if (colRel2.length > 0) {
        for (var cr2 = 0; cr2 < colRel2.length; cr2++) {
          var rd = colRel2[cr2];
          if (rd && rd.name) {
            var rdLvTxt = (rd.maxLevel && rd.maxLevel > 1) ? (' Lv.' + (rd.level || 1) + '/' + rd.maxLevel) : ' ★';
            relBadgesHtml += '<span class="abyss-ending-relic-pill">' + escapeHtml((rd.icon || '⚡') + ' ' + rd.name + rdLvTxt) + '</span>';
          }
        }
      } else {
        relBadgesHtml = '<span class="abyss-ending-relic-pill muted">장착한 기믹 없음</span>';
      }

      body.innerHTML =
        '<div class="ending-banner ' + (isWin2 ? 'royal-banner' : 'sepia-banner') + '">' +
          '<div class="ending-eyebrow">STAGE 2 · 심연의 미궁 (단신 하드코어 결산)</div>' +
          '<h2>' + (isWin2 ? '🐉👑 단신 어비스 드래곤 토벌!' : '💀 심연 속 영구 탈락') + '</h2>' +
          '<p style="margin:6px 0 0;color:#e2e8f0;font-size:13px;">' +
            (isWin2
              ? escapeHtml(soloHero.fullName + '이(가) 동료도 구원도 없는 심연 최하층 B5F에서 어비스 드래곤을 홀로 쓰러뜨렸습니다!')
              : escapeHtml(fDef2.code + ' 『' + fDef2.name + '』에서 ' + soloHero.fullName + '이(가) 쓰러졌습니다.')) +
          '</p>' +
        '</div>' +
        '<div class="abyss-ending-stats">' +
          '<div><span>도달 심층</span><strong>' + escapeHtml(fDef2.code) + ' (' + T.safeInt(state.turn, 1) + '턴)</strong></div>' +
          '<div><span>처치 몬스터</span><strong>' + T.safeInt(st2.monstersSlain, 0) + '체</strong></div>' +
          '<div><span>장판 회피 / 함정 해체</span><strong>' + T.safeInt(st2.telegraphsDodged, 0) + '회 / ' + T.safeInt(st2.trapsDisarmed, 0) + '회</strong></div>' +
          '<div><span>최종 레벨 / 골드</span><strong>Lv.' + T.safeInt(soloHero.level, 1) + ' / ' + T.safeInt(soloHero.gold, 0) + 'G</strong></div>' +
        '</div>' +
        '<h4 class="abyss-ending-sub">단신 영웅 최종 빌드</h4>' +
        '<div class="abyss-ending-party">' +
          '<div class="abyss-ending-unit' + (soloHero.alive ? '' : ' dead') + '">' +
            '<div class="pixel-sprite abyss-hero-portrait" style="' + getEntityPortraitStyle(soloHero, 58, soloHero.spriteFrame) + 'flex:0 0 58px;"></div>' +
            '<div class="abyss-hero-info">' +
              '<strong>' + escapeHtml(soloHero.fullName || soloHero.name || '영웅') + '</strong>' +
              '<span>Lv.' + T.safeInt(soloHero.level, 1) + ' · ⚔' + T.safeInt(soloHero.atk, 0) + ' · ♥' + T.safeInt(soloHero.hp, 0) + '/' + T.safeInt(soloHero.maxHp, 0) + ' · 🛡' + T.safeInt(soloHero.armor, 0) + '/' + T.safeInt(soloHero.maxArmor, 0) + '</span>' +
              '<small>영능: ' + escapeHtml(soloHero.heroPower ? soloHero.heroPower.name : '') + ' (사용 ' + T.safeInt(st2.heroPowersUsed, 0) + '회)</small>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<h4 class="abyss-ending-sub">획득한 심연 유물 (' + colRel2.length + '개)</h4>' +
        '<div class="abyss-ending-relics">' + relBadgesHtml + '</div>' +
        '<div class="abyss-ending-actions">' +
          '<button type="button" class="primary-button" id="btn-abyss-end-retry">🕳️ 심연 단신 재도전</button>' +
          '<button type="button" class="secondary-button" id="btn-abyss-end-continent">🗺️ 대륙 모드로 복귀</button>' +
        '</div>';

      var contBtnHide = byId('btn-ending-continue-play');
      var newContHide = byId('btn-ending-new-continent');
      if (contBtnHide) contBtnHide.classList.add('hidden');
      if (newContHide) newContHide.classList.add('hidden');

      var retryAbyss = body.querySelector('#btn-abyss-end-retry');
      if (retryAbyss) {
        retryAbyss.addEventListener('click', function () {
          closeEndingModal();
          uiState.endingShownForTurnStatus = null;
          openAbyssModal('setup');
        });
      }
      var backCont = body.querySelector('#btn-abyss-end-continent');
      if (backCont) {
        backCont.addEventListener('click', function () {
          closeEndingModal();
          uiState.endingShownForTurnStatus = null;
          openHeroSelectModal();
        });
      }
      modal.classList.remove('hidden');
      return;
    }

    // Restore Stage 1 new-continent button visibility
    var stage1NewCont = byId('btn-ending-new-continent');
    if (stage1NewCont) stage1NewCont.classList.remove('hidden');

    var player = getPlayerHero(state);
    var pm = state.postMortemChronicle || null;
    var winner = (pm && pm.winner) || state.winner || null;

    var isPlayerDead = Boolean(
      state.status === 'PLAYER_DEAD' ||
      state.status === 'POST_MORTEM_COMPLETE' ||
      (player && !player.alive)
    );
    var isPlayerWin = Boolean(!isPlayerDead && winner && (winner.isPlayer || (player && (winner.heroId === player.id || winner.id === player.id))));

    container.classList.toggle('chronicle-sepia-mode', isPlayerDead);
    container.classList.toggle('victory-royal-mode', isPlayerWin);

    var vicConfig = winner && winner.victoryType ? T.VICTORY_CONFIG[winner.victoryType] : null;
    var vicLabel = vicConfig ? vicConfig.name : (winner && winner.victoryType ? winner.victoryType : '대륙 패권 달성');

    // Build 8-hero fates table
    var fates = (pm && Array.isArray(pm.heroFates) && pm.heroFates.length > 0)
      ? pm.heroFates
      : buildFallbackHeroFates(state, winner, T);

    var fatesRowsHtml = '';
    for (var i = 0; i < fates.length; i++) {
      var f = fates[i];
      var heroRef = getHeroById(state, f.heroId || f.id) || f;
      var fStyle = getEntityPortraitStyle(heroRef, 32, heroRef.spriteFrame !== undefined ? heroRef.spriteFrame : i);
      var fRelics = Array.isArray(f.spiritRelics) ? f.spiritRelics.length : T.safeInt(f.relicCount, Array.isArray(heroRef.spiritRelics) ? heroRef.spiritRelics.length : 0);
      var isWinRow = Boolean(winner && ((f.heroId && f.heroId === (winner.heroId || winner.id)) || f.rank === 1 || f.isWinner));
      var isMeRow = Boolean(f.isPlayer || (player && (f.heroId === player.id || f.id === player.id)));
      var fateDesc = f.fateText || f.statusText || f.summary ||
        (isWinRow ? ('👑 ' + vicLabel + ' 달성!') :
          (f.alive || heroRef.alive ? '생존 (대륙 여정 완주)' : ('💀 ' + T.safeInt(f.deathTurn || heroRef.deathTurn, state.turn) + '턴 ' + (f.killerName || heroRef.killerName ? (f.killerName || heroRef.killerName) + '에게 패배' : '전사'))));

      fatesRowsHtml +=
        '<tr class="' + (isWinRow ? 'fate-winner-row ' : '') + (isMeRow ? 'fate-me-row' : '') + '">' +
          '<td data-label="순위">#' + (f.rank || (i + 1)) + '</td>' +
          '<td data-label="영웅"><div class="fate-hero-cell"><span class="pixel-sprite" style="' + fStyle + '"></span><div><strong>' + escapeHtml(f.fullName || f.name || heroRef.fullName || heroRef.name) + '</strong>' + (isMeRow ? ' <span class="me-pill">나</span>' : '') + '<br><small>Lv.' + T.safeInt(f.level || heroRef.level, 1) + ' ' + escapeHtml(f.className || heroRef.className || '') + '</small></div></div></td>' +
          '<td data-label="영물">👑 ' + fRelics + '개</td>' +
          '<td data-label="최종 운명">' + escapeHtml(fateDesc) + '</td>' +
          '<td data-label="점수"><strong>' + T.safeInt(f.score !== undefined ? f.score : T.computeHeroScore(heroRef, state), 0) + '점</strong></td>' +
        '</tr>';
    }

    // Winner spotlight card
    var winnerHeroObj = winner ? (getHeroById(state, winner.heroId || winner.id) || winner) : player;
    var winPortraitStyle = getEntityPortraitStyle(winnerHeroObj, 74, winnerHeroObj ? winnerHeroObj.spriteFrame : 0);
    var winRelicNames = [];
    if (winner && Array.isArray(winner.spiritRelics)) {
      for (var wr = 0; wr < winner.spiritRelics.length; wr++) {
        var rItem = typeof winner.spiritRelics[wr] === 'string' ? T.SPIRIT_RELIC_BY_ID[winner.spiritRelics[wr]] : winner.spiritRelics[wr];
        winRelicNames.push(rItem && rItem.name ? rItem.name : String(winner.spiritRelics[wr]));
      }
    }

    var winnerSpotlightHtml = winner ? (
      '<div class="chronicle-winner-spotlight">' +
        '<div class="pixel-sprite winner-big-portrait" style="' + winPortraitStyle + '"></div>' +
        '<div class="winner-spot-info">' +
          '<div class="winner-crown-tag">최종 패왕 · ' + escapeHtml(vicLabel) + ' (' + T.safeInt(winner.turn, state.turn) + '턴)</div>' +
          '<h3>' + escapeHtml(winner.fullName || winner.name) + ' <small>(' + escapeHtml(winner.className || '') + ' · Lv.' + T.safeInt(winner.level, 1) + ')</small></h3>' +
          '<div class="winner-stats-line">⚔' + T.safeInt(winner.atk, winnerHeroObj.atk) + ' · 🛡' + T.safeInt(winner.maxArmor, winnerHeroObj.maxArmor) + ' · ♥' + T.safeInt(winner.maxHp, winnerHeroObj.maxHp) + ' · <strong>' + T.safeInt(winner.score, 0) + '점</strong></div>' +
          '<div class="winner-relics-line">영물: ' + (winRelicNames.length > 0 ? escapeHtml(winRelicNames.join(' · ')) : '없음') + '</div>' +
        '</div>' +
      '</div>'
    ) : '';

    uiState.endingSubTab = 'summary';
    container.setAttribute('data-ending-tab', 'summary');

    if (isPlayerDead) {
      var epitaph = (pm && pm.playerEpitaph) || {
        fullName: player ? player.fullName : '이름 없는 영웅',
        className: player ? player.className : '',
        deathTurn: player && (player.deathTurn || player.eliminatedTurn) ? (player.deathTurn || player.eliminatedTurn) : state.turn,
        killerName: (player && (player.eliminatedBy || player.killerName)) || '대륙의 시련',
        levelReached: player ? player.level : 1,
        heroKills: player ? T.safeInt(player.heroKills, 0) : 0,
        bossKills: player ? T.safeInt(player.bossKills, 0) : 0,
        finalRank: 8,
        summaryText: '원정 중 전사',
        deathBreakdown: Array.isArray(state.playerDeathBreakdown) ? state.playerDeathBreakdown : []
      };
      var deathLogArr = (Array.isArray(epitaph.deathBreakdown) && epitaph.deathBreakdown.length > 0)
        ? epitaph.deathBreakdown
        : (Array.isArray(state.playerDeathBreakdown) ? state.playerDeathBreakdown : []);
      var deathLogHtml = '';
      if (deathLogArr.length > 0) {
        var dlItems = [];
        for (var dl = 0; dl < deathLogArr.length; dl++) {
          var dRec = deathLogArr[dl];
          dlItems.push('<span>' + T.safeInt(dRec.turn, state.turn) + '턴 · ' + escapeHtml(dRec.attackerName) + ' ' + escapeHtml(dRec.sourceName) + ' <b>-' + T.safeInt(dRec.dmg, 0) + '</b> (♥' + T.safeInt(dRec.hpAfter, 0) + ')</span>');
        }
        deathLogHtml = '<div class="death-breakdown-box"><strong>최후 피격 기록</strong>' + dlItems.join('') + '</div>';
      }
      var epPortrait = getEntityPortraitStyle(player, 56, player ? player.spriteFrame : 0);
      var aftermath = (pm && Array.isArray(pm.aftermathEvents)) ? pm.aftermathEvents : [];

      var aftermathHtml = '';
      for (var a = 0; a < aftermath.length; a++) {
        var ev = aftermath[a];
        aftermathHtml +=
          '<div class="aftermath-event-row hidden-chronicle-step" data-step-idx="' + a + '">' +
            '<span class="am-turn">' + T.safeInt(ev.turn, state.turn) + '턴</span>' +
            '<span class="am-text">' + escapeHtml(ev.text || ev.message || '') + '</span>' +
          '</div>';
      }
      if (!aftermathHtml) {
        aftermathHtml = '<div class="aftermath-event-row"><span class="am-turn">완결</span><span class="am-text">남은 영웅들의 전투 끝에 승자가 결정되었습니다.</span></div>';
      }

      body.innerHTML =
        '<div class="ending-mobile-tabs" role="tablist">' +
          '<button type="button" class="ending-tab-btn active" data-ending-nav="summary">요약</button>' +
          '<button type="button" class="ending-tab-btn" data-ending-nav="timeline">사후 기록 (' + aftermath.length + ')</button>' +
          '<button type="button" class="ending-tab-btn" data-ending-nav="fates">8인 운명</button>' +
        '</div>' +

        '<div class="ending-pane ending-pane-summary">' +
          '<div class="ending-banner sepia-banner">' +
            '<div class="ending-eyebrow">영구 탈락 · 사후 연대기</div>' +
            '<h2>여정은 ' + T.safeInt(epitaph.deathTurn, state.turn) + '턴에 끝났지만, 대륙의 전쟁은 계속되었습니다.</h2>' +
          '</div>' +

          '<div class="epitaph-card">' +
            '<div class="pixel-sprite epitaph-portrait" style="' + epPortrait + '"></div>' +
            '<div class="epitaph-body">' +
              '<div class="epitaph-title">' + escapeHtml(epitaph.fullName) + ' (최종 #' + T.safeInt(epitaph.finalRank, 8) + '위)</div>' +
              '<div class="epitaph-meta">' + T.safeInt(epitaph.deathTurn, state.turn) + '턴 전사 · 사인: <strong>' + escapeHtml(epitaph.killerName || '전사') + '</strong> · Lv.' + T.safeInt(epitaph.levelReached, 1) + ' · 영웅 ' + T.safeInt(epitaph.heroKills, 0) + ' · 보스 ' + T.safeInt(epitaph.bossKills, 0) + '</div>' +
              '<div class="epitaph-summary">' + escapeHtml(epitaph.summaryText || '') + '</div>' +
              deathLogHtml +
            '</div>' +
          '</div>' +

          winnerSpotlightHtml +
        '</div>' +

        '<div class="ending-pane ending-pane-timeline">' +
          '<div class="aftermath-section">' +
            '<div class="aftermath-header">' +
              '<span>사후 기록 (' + aftermath.length + '건)</span>' +
              '<button type="button" id="btn-reveal-all-chronicle" class="tiny-link-btn">모두 펼치기</button>' +
            '</div>' +
            '<div class="aftermath-timeline" id="aftermath-timeline">' + aftermathHtml + '</div>' +
          '</div>' +
        '</div>' +

        '<div class="ending-pane ending-pane-fates">' +
          '<div class="fates-section">' +
            '<h4>8인 운명록</h4>' +
            '<table class="fates-table"><thead><tr><th>순위</th><th>영웅</th><th>영물</th><th>최종 운명</th><th>점수</th></tr></thead><tbody>' +
              fatesRowsHtml +
            '</tbody></table>' +
          '</div>' +
        '</div>';

      // Animate sequential reveal of Post-Mortem Chronicle timeline
      scheduleChronicleReveal();
    } else if (isPlayerWin) {
      var hiddenSlain = Boolean(state.hiddenChallenge && state.hiddenChallenge.status === 'SLAIN');
      var winSubBanner = hiddenSlain
        ? '<div class="aura-warning-strip" style="margin-top:8px;">노스페라투 토벌 완료</div>'
        : '<div class="empty-relic-hint" style="margin-top:8px;">[한 턴 더]로 바하무트·히든 보스에 도전할 수 있습니다.</div>';
      body.innerHTML =
        '<div class="ending-mobile-tabs" role="tablist">' +
          '<button type="button" class="ending-tab-btn active" data-ending-nav="summary">요약</button>' +
          '<button type="button" class="ending-tab-btn" data-ending-nav="fates">8인 운명</button>' +
        '</div>' +
        '<div class="ending-pane ending-pane-summary">' +
          '<div class="ending-banner royal-banner">' +
            '<div class="ending-eyebrow">승리</div>' +
            '<h2>대륙 제패를 달성했습니다.</h2>' +
            winSubBanner +
          '</div>' +
          winnerSpotlightHtml +
        '</div>' +
        '<div class="ending-pane ending-pane-fates">' +
          '<div class="fates-section">' +
            '<h4>8인 운명록 (시드 #' + state.seed + ')</h4>' +
            '<table class="fates-table"><thead><tr><th>순위</th><th>영웅</th><th>영물</th><th>최종 운명</th><th>점수</th></tr></thead><tbody>' +
              fatesRowsHtml +
            '</tbody></table>' +
          '</div>' +
        '</div>';
    } else {
      body.innerHTML =
        '<div class="ending-mobile-tabs" role="tablist">' +
          '<button type="button" class="ending-tab-btn active" data-ending-nav="summary">요약</button>' +
          '<button type="button" class="ending-tab-btn" data-ending-nav="fates">8인 운명</button>' +
        '</div>' +
        '<div class="ending-pane ending-pane-summary">' +
          '<div class="ending-banner rival-win-banner">' +
            '<div class="ending-eyebrow">패배</div>' +
            '<h2>경쟁 영웅이 먼저 승리 조건을 달성했습니다.</h2>' +
          '</div>' +
          winnerSpotlightHtml +
        '</div>' +
        '<div class="ending-pane ending-pane-fates">' +
          '<div class="fates-section">' +
            '<h4>8인 운명록</h4>' +
            '<table class="fates-table"><thead><tr><th>순위</th><th>영웅</th><th>영물</th><th>최종 운명</th><th>점수</th></tr></thead><tbody>' +
              fatesRowsHtml +
            '</tbody></table>' +
          '</div>' +
        '</div>';
    }

    var revealBtn = byId('btn-reveal-all-chronicle');
    if (revealBtn) {
      revealBtn.addEventListener('click', function () {
        revealAllChronicleStepsImmediately();
      });
    }

    var continueBtn = byId('btn-ending-continue-play');
    if (continueBtn) {
      if (isPlayerWin && player && player.alive) {
        continueBtn.classList.remove('hidden');
        continueBtn.textContent = (state.hiddenChallenge && state.hiddenChallenge.status === 'SLAIN')
          ? '한 턴 더 (계속 플레이)'
          : '한 턴 더 (바하무트 · 히든 보스)';
      } else {
        continueBtn.classList.add('hidden');
      }
    }

    modal.classList.remove('hidden');
    maybeShowTutorial('encounter');
  }

  function scheduleChronicleReveal() {
    var timeline = byId('aftermath-timeline');
    if (!timeline) return;
    var rows = timeline.querySelectorAll('.hidden-chronicle-step');
    var Audio = getAudio();

    for (var i = 0; i < rows.length; i++) {
      (function (rowEl, index) {
        var tid = setTimeout(function () {
          rowEl.classList.remove('hidden-chronicle-step');
          rowEl.classList.add('chronicle-step-visible');
          if (Audio && index < 8) Audio.playChronicleTurn();
        }, 160 + index * 190);
        uiState.chronicleRevealTimers.push(tid);
      })(rows[i], i);
    }
  }

  function revealAllChronicleStepsImmediately() {
    clearChronicleTimers();
    var timeline = byId('aftermath-timeline');
    if (!timeline) return;
    var rows = timeline.querySelectorAll('.hidden-chronicle-step');
    for (var i = 0; i < rows.length; i++) {
      rows[i].classList.remove('hidden-chronicle-step');
      rows[i].classList.add('chronicle-step-visible');
    }
  }

  function buildFallbackHeroFates(state, winner, T) {
    if (!state || !Array.isArray(state.heroes)) return [];
    var list = state.heroes.map(function (h) {
      var isWin = Boolean(winner && (h.id === (winner.heroId || winner.id)));
      return {
        heroId: h.id,
        fullName: h.fullName,
        name: h.name,
        className: h.className,
        isPlayer: h.isPlayer,
        alive: h.alive,
        level: h.level,
        spiritRelics: h.spiritRelics,
        deathTurn: h.deathTurn,
        killerName: h.killerName,
        isWinner: isWin,
        score: T.computeHeroScore(h, state) + (isWin ? 10000 : 0)
      };
    });
    list.sort(function (a, b) { return b.score - a.score; });
    for (var i = 0; i < list.length; i++) {
      list[i].rank = i + 1;
      if (list[i].isWinner) list[i].score -= 10000;
    }
    return list;
  }

  function closeEndingModal() {
    clearChronicleTimers();
    var modal = byId('ending-modal');
    if (modal) modal.classList.add('hidden');
  }

  // ============================================================================
  // DOM EVENT DELEGATION & BOOTSTRAP
  // ============================================================================

  function hasSeenTutorial(key) {
    try {
      return window.localStorage && window.localStorage.getItem('other_heroes_tut_v1_' + key) === '1';
    } catch (_err) {
      return false;
    }
  }

  function markTutorialSeen(key) {
    try {
      if (window.localStorage) {
        window.localStorage.setItem('other_heroes_tut_v1_' + key, '1');
      }
    } catch (_err) { /* ignore storage restrictions */ }
  }

  function closeTutorialOverlay() {
    var overlay = byId('tutorial-overlay');
    if (overlay) {
      overlay.classList.add('hidden');
      overlay.classList.remove('has-spotlight', 'tutorial-dock-top');
    }
    var Audio = getAudio();
    if (Audio) Audio.playUiClick();
  }

  function maybeShowTutorial(key) {
    // Show, Don't Tell: let players discover mechanics directly without unsolicited tutorial popups.
    if (key) markTutorialSeen(key);
    return;
    var overlay = byId('tutorial-overlay');
    var spot = byId('tutorial-spotlight');
    var badge = byId('tutorial-badge');
    var title = byId('tutorial-title');
    var body = byId('tutorial-body');
    if (!overlay || !badge || !title || !body) return;

    var isMob = isMobileViewport();
    var targetEl = null;
    var dockAboveBar = false;

    if (key === 'map') {
      badge.textContent = '1/3 · 첫 출정 가이드';
      title.textContent = '지도 조작 & 버튼 사용법';
      body.innerHTML =
        '<p class="tutorial-lead">' +
          (isMob
            ? '지도를 <strong>탭</strong>하면 이동·전투·도시 입장! 타일을 <strong>길게 누르면</strong> 승패 예측을 미리 볼 수 있어요.'
            : '지도를 <strong>클릭</strong>하면 이동·전투·도시 입장! 타일에 <strong>마우스를 올리면</strong> 승패 예측을 볼 수 있어요.') +
        '</p>' +
        '<ul class="tutorial-list">' +
          '<li><span class="tutorial-ico">✨</span><div><strong>영능</strong> — 영웅 고유 스킬을 발동합니다.</div></li>' +
          '<li><span class="tutorial-ico">⚡</span><div><strong>질주</strong> — 2칸 빠르게 이동하거나 3칸 내 적을 추격합니다.</div></li>' +
          '<li><span class="tutorial-ico">🧪</span><div><strong>물약</strong> — 턴 소모 없이 즉시 체력을 +12 회복합니다.</div></li>' +
          '<li><span class="tutorial-ico">🏕️</span><div><strong>휴식</strong> — 1턴 쉬고 지형에 따라 체력을 회복합니다.</div></li>' +
          '<li><span class="tutorial-ico">📜</span><div><strong>텔포</strong> — 2턴 뒤 안전한 곳으로 탈출합니다. (1회용)</div></li>' +
          '<li><span class="tutorial-ico">🧭</span><div><strong>자동</strong> — 미탐사 지역으로 자동 이동합니다. (다시 누르면 정지)</div></li>' +
        '</ul>';
      targetEl = byId('action-grid');
      dockAboveBar = isMob;
    } else if (key === 'city') {
      badge.textContent = '2/3 · 도시국가 가이드';
      title.textContent = '도시국가 이용 방법';
      body.innerHTML =
        '<p class="tutorial-lead">도시국가와 <strong>동맹(종주국)</strong>을 맺거나, 과감히 <strong>약탈</strong>해 성장할 수 있어요.</p>' +
        '<ul class="tutorial-list">' +
          '<li><span class="tutorial-ico">🤝</span><div><strong>외교 · 퀘스트</strong> — 우호도를 올려 <strong>종주국</strong>이 되면 대륙 전역에 영구 혜택을 받습니다. (5곳 달성 시 승리!)</div></li>' +
          '<li><span class="tutorial-ico">🛒</span><div><strong>상점 · 치유</strong> — 골드로 물약과 전투 무구를 구매하거나 체력을 회복합니다.</div></li>' +
          '<li><span class="tutorial-ico">🔥</span><div><strong>약탈</strong> — 막대한 골드와 전리품을 얻지만 <strong>현상금(악명)</strong>이 올라 다른 영웅들의 표적이 됩니다.</div></li>' +
        '</ul>';
      targetEl = null;
    } else if (key === 'encounter') {
      badge.textContent = '3/3 · 라이벌 조우 가이드';
      title.textContent = '다른 영웅과 마주쳤을 때';
      body.innerHTML =
        '<p class="tutorial-lead">대륙의 AI 영웅들도 각자 승리를 노립니다. 상황에 맞는 외교·전투를 선택하세요.</p>' +
        '<ul class="tutorial-list">' +
          '<li><span class="tutorial-ico">🗺️</span><div><strong>지도 교환</strong> — 서로 밝혀낸 대륙 시야를 공유합니다.</div></li>' +
          '<li><span class="tutorial-ico">🤝</span><div><strong>거래 · 임시 동맹</strong> — 물품을 거래하거나 잠시 적대하지 않고 협력합니다.</div></li>' +
          '<li><span class="tutorial-ico">⚔️</span><div><strong>결투 · 약탈</strong> — 1:1 승부로 상대를 제압하고 골드와 영물을 빼앗습니다.</div></li>' +
          '<li><span class="tutorial-ico">🚶</span><div><strong>지나가기</strong> — 충돌 없이 안전하게 헤어집니다.</div></li>' +
        '</ul>';
      targetEl = null;
    } else {
      return;
    }

    markTutorialSeen(key);
    overlay.classList.toggle('tutorial-dock-top', dockAboveBar);

    if (spot && targetEl) {
      var rect = targetEl.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        spot.style.top = Math.max(2, rect.top - 4) + 'px';
        spot.style.left = Math.max(2, rect.left - 4) + 'px';
        spot.style.width = (rect.width + 8) + 'px';
        spot.style.height = (rect.height + 8) + 'px';
        overlay.classList.add('has-spotlight');
      } else {
        overlay.classList.remove('has-spotlight');
      }
    } else {
      overlay.classList.remove('has-spotlight');
    }

    overlay.classList.remove('hidden');
  }

  function bindDomEvents() {
    if (typeof document === 'undefined') return;

    var terminalContinueBtn = byId('btn-terminal-continue');
    if (terminalContinueBtn) {
      terminalContinueBtn.addEventListener('click', function () {
        completeTerminalCinematic(false);
      });
    }

    var tickerBtn = byId('broadcast-ticker-btn');
    if (tickerBtn) {
      tickerBtn.addEventListener('click', function () {
        toggleChronicleDrawer();
      });
    }

    var closeDrawerBtn = byId('btn-close-drawer');
    if (closeDrawerBtn) {
      closeDrawerBtn.addEventListener('click', function () {
        toggleChronicleDrawer(false);
      });
    }
    var downloadLogBtn = byId('btn-download-playlog');
    if (downloadLogBtn) {
      downloadLogBtn.addEventListener('click', function () {
        if (typeof window !== 'undefined' && window.OtherHeroesPlayLog && window.OtherHeroesPlayLog.downloadLogFile()) {
          showToast('📥 플레이 로그 파일(.json)이 저장되었습니다.', 'tone-emerald');
        } else {
          showToast('로그 저장에 실패했습니다.', 'tone-crimson');
        }
      });
    }

    var filterBar = byId('chronicle-filter-bar');
    if (filterBar) {
      filterBar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-log-filter]');
        if (!btn) return;
        uiState.chronicleFilter = btn.getAttribute('data-log-filter') || 'ALL';
        var allBtns = filterBar.querySelectorAll('[data-log-filter]');
        for (var i = 0; i < allBtns.length; i++) {
          allBtns[i].classList.toggle('active', allBtns[i] === btn);
        }
        if (uiState.gameState) renderChronicleDrawerList(uiState.gameState);
      });
    }

    var logList = byId('chronicle-log-list');
    if (logList) {
      logList.addEventListener('click', function (e) {
        var row = e.target.closest('[data-pan-x]');
        if (!row) return;
        var px = parseInt(row.getAttribute('data-pan-x'), 10);
        var py = parseInt(row.getAttribute('data-pan-y'), 10);
        var sceneApi = getSceneApi();
        var ws = sceneApi ? sceneApi.getWorldScene() : null;
        if (ws && Number.isFinite(px) && Number.isFinite(py)) {
          if (isMobileViewport()) {
            setMobileTab('map');
          }
          ws.centerOnTile(px, py, true);
        }
      });
    }

    var centerBtn = byId('btn-center-cam');
    if (centerBtn) {
      centerBtn.addEventListener('click', function () {
        if (isMobileViewport()) setMobileTab('map');
        centerCameraOnPlayer();
      });
    }

    var mapRecenterBtn = byId('btn-map-recenter');
    if (mapRecenterBtn) {
      mapRecenterBtn.addEventListener('click', function () {
        centerCameraOnPlayer();
      });
    }

    var zoomInBtn = byId('btn-zoom-in');
    if (zoomInBtn) {
      zoomInBtn.addEventListener('click', function () {
        var sceneApi = getSceneApi();
        var ws = sceneApi ? sceneApi.getWorldScene() : null;
        if (ws && typeof ws.adjustZoom === 'function') ws.adjustZoom(0.18);
      });
    }

    var zoomOutBtn = byId('btn-zoom-out');
    if (zoomOutBtn) {
      zoomOutBtn.addEventListener('click', function () {
        var sceneApi = getSceneApi();
        var ws = sceneApi ? sceneApi.getWorldScene() : null;
        if (ws && typeof ws.adjustZoom === 'function') ws.adjustZoom(-0.18);
      });
    }

    var targetBannerBtn = byId('targeting-banner');
    if (targetBannerBtn) {
      targetBannerBtn.addEventListener('click', function () {
        if (uiState.targetingDash) {
          setTargetingDashMode(false);
          showToast('질주 조준 취소', 'tone-gold');
        } else if (uiState.targetingPower) {
          setTargetingPowerMode(false);
          showToast('영능 조준 취소', 'tone-gold');
        } else if (uiState.autoTargetOrder) {
          stopAutoTargetOrder('자동 이동 중지');
        } else if (uiState.isAutoExploring) {
          stopAutoExplore('자동탐험 중지');
        }
      });
    }

    var clashTipEl = byId('clash-tooltip');
    if (clashTipEl) {
      clashTipEl.addEventListener('click', function (e) {
        var closeHit = e.target.closest('[data-tip-close]');
        if (closeHit) {
          hideHoverTooltip();
          return;
        }
        var goHit = e.target.closest('[data-tip-go-x]');
        if (goHit) {
          var gx = parseInt(goHit.getAttribute('data-tip-go-x'), 10);
          var gy = parseInt(goHit.getAttribute('data-tip-go-y'), 10);
          hideHoverTooltip();
          if (Number.isFinite(gx) && Number.isFinite(gy)) {
            handleMapTileClick(gx, gy);
          }
        }
      });
    }

    // Light-dismiss any open clash tooltip when tapping/clicking anywhere outside `#clash-tooltip`
    document.addEventListener('pointerdown', function (e) {
      var tipEl = byId('clash-tooltip');
      if (!tipEl || tipEl.classList.contains('hidden')) return;
      if (e.target && tipEl.contains(e.target)) return;
      if (uiState.mobilePinnedTooltip && uiState.mobilePinnedTooltip.openedAt && (Date.now() - uiState.mobilePinnedTooltip.openedAt < 180)) {
        return;
      }
      hideHoverTooltip();
    }, true);

    var desktopCmdTabs = byId('desktop-cmd-tabs');
    if (desktopCmdTabs) {
      desktopCmdTabs.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-cmd-tab]');
        if (!btn) return;
        var tabKey = btn.getAttribute('data-cmd-tab') || 'command';
        uiState.desktopCmdTab = tabKey;
        var cmdPanel = byId('command-panel');
        if (cmdPanel) cmdPanel.setAttribute('data-cmd-tab', tabKey);
        var allTabBtns = desktopCmdTabs.querySelectorAll('[data-cmd-tab]');
        for (var i = 0; i < allTabBtns.length; i++) {
          allTabBtns[i].classList.toggle('active', allTabBtns[i] === btn);
        }
      });
    }

    var mobileTabBar = byId('mobile-tab-bar');
    if (mobileTabBar) {
      mobileTabBar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-mobile-nav]');
        if (!btn) return;
        var navKey = btn.getAttribute('data-mobile-nav') || 'map';
        if (navKey === 'chronicle') {
          toggleChronicleDrawer();
        } else if (uiState.mobileTab === navKey && !uiState.chronicleDrawerOpen && navKey !== 'map') {
          setMobileTab('map');
        } else {
          setMobileTab(navKey);
        }
        var Audio = getAudio();
        if (Audio) Audio.playUiClick();
      });
    }

    var mobileHeroCardBtn = byId('btn-mobile-hero-card');
    if (mobileHeroCardBtn) {
      mobileHeroCardBtn.addEventListener('click', function () {
        setMobileTab(uiState.mobileTab === 'hero' ? 'map' : 'hero');
        var Audio = getAudio();
        if (Audio) Audio.playUiClick();
      });
    }

    var mobileTopExpandBtn = byId('btn-mobile-top-expand');
    if (mobileTopExpandBtn) {
      mobileTopExpandBtn.addEventListener('click', function () {
        setMobileTopExpanded(!uiState.mobileTopExpanded);
        var Audio = getAudio();
        if (Audio) Audio.playUiClick();
      });
    }

    var closeMobileSheetBtn = byId('btn-close-mobile-sheet');
    if (closeMobileSheetBtn) {
      closeMobileSheetBtn.addEventListener('click', function () {
        setMobileTab('map');
      });
    }

    var intelSubBarEl = byId('intel-subtab-bar');
    if (intelSubBarEl) {
      intelSubBarEl.addEventListener('click', function (e) {
        var subBtn = e.target.closest('[data-intel-sub]');
        if (!subBtn) return;
        setIntelSubTab(subBtn.getAttribute('data-intel-sub'));
        var Audio = getAudio();
        if (Audio) Audio.playUiClick();
      });
    }

    var endingBodyEl = byId('ending-modal-body');
    if (endingBodyEl) {
      endingBodyEl.addEventListener('click', function (e) {
        var tabBtn = e.target.closest('[data-ending-nav]');
        if (!tabBtn) return;
        var navKey = tabBtn.getAttribute('data-ending-nav') || 'summary';
        uiState.endingSubTab = navKey;
        var cardEl = byId('ending-modal-card');
        if (cardEl) cardEl.setAttribute('data-ending-tab', navKey);
        var allTabs = endingBodyEl.querySelectorAll('[data-ending-nav]');
        for (var i = 0; i < allTabs.length; i++) {
          allTabs[i].classList.toggle('active', allTabs[i] === tabBtn);
        }
        if (navKey === 'timeline') {
          revealAllChronicleStepsImmediately();
        }
      });
    }

    var topMuteBtn = byId('btn-top-mute');
    if (topMuteBtn) {
      topMuteBtn.addEventListener('click', function () {
        var Audio = getAudio();
        if (!Audio) return;
        Audio.toggleMute();
        renderActionButtons();
      });
    }

    var bgmBtn = byId('btn-bgm-toggle');
    if (bgmBtn) {
      bgmBtn.addEventListener('click', function () {
        var Audio = getAudio();
        if (!Audio) return;
        Audio.toggleBgm();
        renderActionButtons();
      });
    }

    var muteBtn = byId('btn-mute-toggle');
    if (muteBtn) {
      muteBtn.addEventListener('click', function () {
        var Audio = getAudio();
        if (!Audio) return;
        Audio.toggleMute();
        renderActionButtons();
      });
    }

    var openStage1Btn = byId('btn-open-stage1');
    if (openStage1Btn) {
      openStage1Btn.addEventListener('click', function () {
        uiState.selectedStage = 1;
        if (!getTypes().HERO_BY_ID[uiState.selectedHeroClassId]) uiState.selectedHeroClassId = 'paladin';
        openStage1Btn.classList.add('active');
        var s3b = byId('btn-open-stage3');
        if (s3b) s3b.classList.remove('active');
        renderHeroSelectGrid();
      });
    }

    var openStage3Btn = byId('btn-open-stage3');
    if (openStage3Btn) {
      openStage3Btn.addEventListener('click', function () {
        uiState.selectedStage = 3;
        uiState.selectedHeroClassId = 'vampire_hunter';
        openStage3Btn.classList.add('active');
        if (openStage1Btn) openStage1Btn.classList.remove('active');
        renderHeroSelectGrid();
      });
    }

    var openStage2Btn = byId('btn-open-stage2');
    if (openStage2Btn) {
      openStage2Btn.addEventListener('click', function () {
        var Ach = (typeof window !== 'undefined' && window.OtherHeroesAchievements) ? window.OtherHeroesAchievements : null;
        var unlocked = Boolean(Ach && Ach.isUnlocked('win_easy'));
        if (!unlocked) {
          var Audio = getAudio();
          if (Audio) Audio.playError();
          showToast('🔒 Stage 1(대륙 연대기) 쉬움(EASY) 이상 우승 시 Stage 2가 해금됩니다!', 'tone-crimson');
          return;
        }
        closeHeroSelectModal();
        openAbyssModal('prologue');
      });
    }

    var closeAbyssBtn = byId('btn-close-abyss');
    if (closeAbyssBtn) {
      closeAbyssBtn.addEventListener('click', function () {
        if (abyssUiState.view === 'relic_pick' || abyssUiState.view === 'altar_event' || abyssUiState.view === 'stage3_pick') {
          return showToast('먼저 선택을 완료해 주세요.', 'tone-gold');
        }
        if (abyssUiState.view === 'merchant_shop') {
          byId('abyss-modal').classList.add('hidden');
          dispatchAction({ type: 'CLOSE_MERCHANT' });
          return;
        }
        byId('abyss-modal').classList.add('hidden');
        if (!uiState.gameState || uiState.gameState.mode !== 'ABYSS_DUNGEON' || uiState.gameState.status !== 'PLAYING') {
          openHeroSelectModal();
        }
      });
    }

    var achBtn = byId('btn-achievements');
    if (achBtn) {
      achBtn.addEventListener('click', function () {
        openAchievementsModal('list');
      });
    }

    var closeAchBtn = byId('btn-close-achievements');
    if (closeAchBtn) {
      closeAchBtn.addEventListener('click', closeAchievementsModal);
    }

    var achModal = byId('achievements-modal');
    if (achModal) {
      var achTabBtns = achModal.querySelectorAll('[data-ach-tab]');
      for (var at = 0; at < achTabBtns.length; at++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            openAchievementsModal(btn.getAttribute('data-ach-tab') || 'list');
          });
        })(achTabBtns[at]);
      }
    }

    var newGameBtn = byId('btn-new-game');
    if (newGameBtn) {
      newGameBtn.addEventListener('click', function () {
        openHeroSelectModal();
      });
    }

    // Command Panel Action Buttons
    var hpBtn = byId('btn-hero-power');
    if (hpBtn) hpBtn.addEventListener('click', triggerHeroPowerAction);

    var dashBtn = byId('btn-dash-pursuit');
    if (dashBtn) dashBtn.addEventListener('click', triggerDashPursuit);

    var potBtn = byId('btn-use-potion');
    if (potBtn) potBtn.addEventListener('click', triggerUsePotion);

    var tpBtn = byId('btn-teleport-scroll');
    if (tpBtn) tpBtn.addEventListener('click', triggerUseTeleportScroll);

    var autoBtn = byId('btn-auto-explore');
    if (autoBtn) autoBtn.addEventListener('click', toggleAutoExplore);

    var restBtn = byId('btn-rest');
    if (restBtn) {
      restBtn.addEventListener('click', function () {
        stopAutoExplore();
        stopAutoTargetOrder();
        dispatchAction({ type: 'REST' });
      });
    }

    var vtBar = byId('victory-tracker-bar');
    if (vtBar) {
      vtBar.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-vt-x]');
        if (!btn) return;
        var gx = parseInt(btn.getAttribute('data-vt-x'), 10);
        var gy = parseInt(btn.getAttribute('data-vt-y'), 10);
        var targetHeroId = btn.getAttribute('data-vt-hero');
        var sceneApi = getSceneApi();
        var ws = sceneApi ? sceneApi.getWorldScene() : null;
        if (ws && Number.isFinite(gx) && Number.isFinite(gy)) {
          ws.centerOnTile(gx, gy, true);
        }
        if (targetHeroId && uiState.gameState) {
          var rv = getHeroById(uiState.gameState, targetHeroId);
          var T = getTypes();
          if (rv && rv.alive && T && isRivalLocatableByPlayer(uiState.gameState, rv, T)) {
            startAutoTargetOrder({ kind: 'ENTITY', targetId: rv.id, isHero: true, label: rv.name });
          }
        }
      });
    }

    var victoryWarningModal = byId('victory-warning-modal');
    var closeVictoryWarningBtn = byId('btn-close-victory-warning');
    var locateVictoryWarningBtn = byId('btn-victory-warning-locate');
    if (closeVictoryWarningBtn) closeVictoryWarningBtn.addEventListener('click', closeVictoryWarningPopup);
    if (victoryWarningModal) {
      victoryWarningModal.addEventListener('click', function (e) {
        if (e.target === victoryWarningModal) closeVictoryWarningPopup();
      });
    }
    if (locateVictoryWarningBtn) {
      locateVictoryWarningBtn.addEventListener('click', function () {
        var x = parseInt(locateVictoryWarningBtn.getAttribute('data-warning-x'), 10);
        var y = parseInt(locateVictoryWarningBtn.getAttribute('data-warning-y'), 10);
        var sceneApi = getSceneApi();
        var ws = sceneApi ? sceneApi.getWorldScene() : null;
        if (ws && Number.isFinite(x) && Number.isFinite(y)) ws.centerOnTile(x, y, true);
        closeVictoryWarningPopup();
      });
    }

    var cityVisitBtn = byId('btn-city-visit');
    if (cityVisitBtn) {
      cityVisitBtn.addEventListener('click', function () {
        var adjCity = getAdjacentInteractableCity(uiState.gameState);
        if (adjCity) openCityModal(adjCity.id);
      });
    }

    // Minimap click -> pan camera!
    var mmGrid = byId('minimap-grid');
    if (mmGrid) {
      mmGrid.addEventListener('click', function (e) {
        var cell = e.target.closest('.mm-cell');
        if (!cell) return;
        var gx = parseInt(cell.dataset.x, 10);
        var gy = parseInt(cell.dataset.y, 10);
        var sceneApi = getSceneApi();
        var ws = sceneApi ? sceneApi.getWorldScene() : null;
        if (ws && Number.isFinite(gx) && Number.isFinite(gy)) {
          if (isMobileViewport()) setMobileTab('map');
          ws.centerOnTile(gx, gy, true);
        }
      });
    }

    // Leaderboard row click -> pan camera to visible/aura hero (track button or double click starts auto-pursue)!
    var lbEl = byId('rival-leaderboard');
    if (lbEl) {
      lbEl.addEventListener('click', function (e) {
        var coalBtn = e.target.closest('[data-coalition-hero]');
        if (coalBtn && uiState.gameState) {
          var chid = coalBtn.getAttribute('data-coalition-hero');
          var Tcoal = getTypes();
          var EngCoal = getEngine();
          if (Tcoal && EngCoal) {
            var threatInfo = typeof EngCoal.findCoalitionThreatTarget === 'function'
              ? EngCoal.findCoalitionThreatTarget(uiState.gameState, getPlayerHero(uiState.gameState))
              : null;
            dispatchAction({
              type: Tcoal.ACTIONS.SEND_COALITION_OFFER,
              payload: {
                partnerId: chid,
                targetType: threatInfo ? threatInfo.targetType : undefined,
                targetId: threatInfo ? threatInfo.targetId : undefined
              }
            });
            var crRes = uiState.gameState && uiState.gameState.lastCoalitionResult;
            var AudioC = getAudio();
            if (crRes) {
              if (crRes.accepted) {
                if (AudioC && AudioC.playCoalitionHorn) AudioC.playCoalitionHorn();
                showToast(crRes.partnerName + ': 『' + crRes.targetName + '』 연합 수락 (25턴)', 'emerald');
              } else {
                if (AudioC && AudioC.playError) AudioC.playError();
                showToast(crRes.partnerName + ': 연합 거절 (25턴 대기)', 'warn');
              }
            } else {
              var AudioErr = getAudio();
              if (AudioErr && AudioErr.playError) AudioErr.playError();
              showToast('시야 내 영웅에게만 밀서를 보낼 수 있습니다.', 'warn');
            }
          }
          return;
        }
        var trackBtn = e.target.closest('[data-track-hero]');
        if (trackBtn && uiState.gameState) {
          var thid = trackBtn.getAttribute('data-track-hero');
          var trv = getHeroById(uiState.gameState, thid);
          var Tt = getTypes();
          if (trv && trv.alive && Tt && isRivalLocatableByPlayer(uiState.gameState, trv, Tt)) {
            if (isMobileViewport()) setMobileTab('map');
            startAutoTargetOrder({ kind: 'ENTITY', targetId: trv.id, isHero: true, label: trv.name });
          }
          return;
        }
        var row = e.target.closest('[data-pan-x]');
        if (!row) return;
        var gx = parseInt(row.getAttribute('data-pan-x'), 10);
        var gy = parseInt(row.getAttribute('data-pan-y'), 10);
        var sceneApi = getSceneApi();
        var ws = sceneApi ? sceneApi.getWorldScene() : null;
        if (ws && Number.isFinite(gx) && Number.isFinite(gy)) {
          if (isMobileViewport()) setMobileTab('map');
          ws.centerOnTile(gx, gy, true);
        }
      });
      lbEl.addEventListener('dblclick', function (e) {
        var row = e.target.closest('[data-lock-hero]');
        if (!row || !uiState.gameState) return;
        var hid = row.getAttribute('data-lock-hero');
        var rv = getHeroById(uiState.gameState, hid);
        var T = getTypes();
        if (rv && rv.alive && T && isRivalLocatableByPlayer(uiState.gameState, rv, T)) {
          startAutoTargetOrder({ kind: 'ENTITY', targetId: rv.id, isHero: true, label: rv.name });
        }
      });
    }

    // Modal 1: Hero Selection Grid & Start Expedition
    var heroGrid = byId('hero-select-grid');
    if (heroGrid) {
      heroGrid.addEventListener('click', function (e) {
        var card = e.target.closest('[data-hero-id]');
        if (!card) return;
        uiState.selectedHeroClassId = card.getAttribute('data-hero-id') || 'paladin';
        var Audio = getAudio();
        if (Audio) Audio.playUiClick();
        renderHeroSelectGrid();
      });
    }

    var rndSeedBtn = byId('btn-random-seed');
    if (rndSeedBtn) {
      rndSeedBtn.addEventListener('click', function () {
        var seedInput = byId('seed-input');
        if (seedInput) {
          seedInput.value = String(Math.floor(100000 + Math.random() * 899999));
        }
        var Audio = getAudio();
        if (Audio) Audio.playUiClick();
      });
    }

    var startExpBtn = byId('btn-start-expedition');
    if (startExpBtn) {
      startExpBtn.addEventListener('click', function () {
        var seedInput = byId('seed-input');
        var seedVal = seedInput ? seedInput.value : '';
        markPlayedOnceForDifficulty();
        if (uiState.selectedStage === 3) {
          startNewCastle(uiState.selectedHeroClassId, seedVal);
        } else {
          startNewContinent(uiState.selectedHeroClassId, seedVal);
        }
        maybeShowTutorial('map');
      });
    }

    var diffRow = byId('difficulty-select-row');
    var secretDiffTapKey = '';
    var secretDiffTapCount = 0;
    if (diffRow) {
      diffRow.addEventListener('click', function (e) {
        var btn = e.target.closest('.diff-btn[data-difficulty]');
        if (!btn) return;
        var diffId = btn.getAttribute('data-difficulty') || 'EASY';
        var Audio = getAudio();
        if (!isDifficultyUnlocked(diffId)) {
          if (secretDiffTapKey === diffId) {
            secretDiffTapCount += 1;
          } else {
            secretDiffTapKey = diffId;
            secretDiffTapCount = 1;
          }
          if (secretDiffTapCount >= 5) {
            secretDiffTapKey = '';
            secretDiffTapCount = 0;
            unlockDifficultySecretly(diffId);
            uiState.selectedDifficulty = diffId;
            renderDifficultySelector();
            if (Audio) Audio.playUiClick();
          }
          return;
        }
        secretDiffTapKey = '';
        secretDiffTapCount = 0;
        uiState.selectedDifficulty = diffId;
        renderDifficultySelector();
        if (Audio) Audio.playUiClick();
      });
    }

    var tutOkBtn = byId('btn-tutorial-ok');
    var tutCloseBtn = byId('btn-tutorial-close');
    var tutOverlay = byId('tutorial-overlay');
    if (tutOkBtn) tutOkBtn.addEventListener('click', closeTutorialOverlay);
    if (tutCloseBtn) tutCloseBtn.addEventListener('click', closeTutorialOverlay);
    if (tutOverlay) {
      tutOverlay.addEventListener('click', function (e) {
        if (e.target === tutOverlay) closeTutorialOverlay();
      });
    }

    var cancelSelectBtn = byId('btn-cancel-hero-select');
    if (cancelSelectBtn) {
      cancelSelectBtn.addEventListener('click', function () {
        if (uiState.gameState) {
          closeHeroSelectModal();
        }
      });
    }

    // Modal 2: City-State Actions (plus backdrop click & footer close button)
    var cityModalEl = byId('city-modal');
    if (cityModalEl) {
      cityModalEl.addEventListener('click', function (e) {
        if (e.target === cityModalEl || e.target.closest('[data-close-city-modal]')) {
          closeCityModal();
        }
      });
    }

    var lowHpModalEl = byId('low-hp-modal');
    if (lowHpModalEl) {
      lowHpModalEl.addEventListener('click', function (e) {
        if (e.target === lowHpModalEl) closeLowHpModal();
      });
    }
    var btnCloseLowHp = byId('btn-close-low-hp');
    if (btnCloseLowHp) btnCloseLowHp.addEventListener('click', closeLowHpModal);
    var btnDismissLowHp = byId('btn-low-hp-dismiss');
    if (btnDismissLowHp) btnDismissLowHp.addEventListener('click', closeLowHpModal);
    var btnLowHpPotion = byId('btn-low-hp-potion');
    if (btnLowHpPotion) {
      btnLowHpPotion.addEventListener('click', function () {
        var T = getTypes();
        closeLowHpModal();
        if (T) dispatchAction({ type: T.ACTIONS.USE_POTION });
      });
    }
    var btnLowHpHealMove = byId('btn-low-hp-heal-move');
    if (btnLowHpHealMove) {
      btnLowHpHealMove.addEventListener('click', function () {
        var s = uiState.gameState;
        var p = getPlayerHero(s);
        closeLowHpModal();
        var target = p ? findNearestHealDestination(s, p) : null;
        if (target) {
          showToast('💚 가까운 ' + target.label + '으로 회복 이동합니다.', 'tone-emerald');
          startAutoTargetOrder(target);
        }
      });
    }
    var btnLowHpRest = byId('btn-low-hp-rest');
    if (btnLowHpRest) {
      btnLowHpRest.addEventListener('click', function () {
        var T = getTypes();
        closeLowHpModal();
        if (T) dispatchAction({ type: T.ACTIONS.REST });
      });
    }
    var cityBody = byId('city-modal-body');
    if (cityBody) {
      cityBody.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-city-action]');
        if (!btn || btn.disabled) return;
        handleCitySubAction(btn.getAttribute('data-city-action'));
      });
    }
    var closeCityBtn = byId('btn-close-city-modal');
    if (closeCityBtn) closeCityBtn.addEventListener('click', closeCityModal);

    // Modal 3: AI Rival Encounter 5 Choices
    var encBody = byId('encounter-modal-body');
    if (encBody) {
      encBody.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-enc-choice]');
        if (!btn) return;
        var choice = btn.getAttribute('data-enc-choice');
        var T = getTypes();
        var duelRivalId = ((choice === 'DUEL' || choice === 'POWER_DUEL') && uiState.gameState && uiState.gameState.activeEncounter)
          ? uiState.gameState.activeEncounter.rivalId
          : null;
        closeEncounterModal();
        var nextAfterEnc = dispatchAction({
          type: T ? T.ACTIONS.RESOLVE_ENCOUNTER : 'RESOLVE_ENCOUNTER',
          choice: choice
        });
        if (duelRivalId && nextAfterEnc && nextAfterEnc.status === 'PLAYING' && !nextAfterEnc.activeEncounter) {
          var pNow = getPlayerHero(nextAfterEnc);
          var rNow = getHeroById(nextAfterEnc, duelRivalId);
          if (pNow && pNow.alive && rNow && rNow.alive && isRivalLocatableByPlayer(nextAfterEnc, rNow, T)) {
            startAutoTargetOrder({ kind: 'ENTITY', targetId: rNow.id, isHero: true, label: rNow.name || rNow.fullName });
          }
        }
      });
    }

    var coalBody = byId('coalition-modal-body');
    if (coalBody) {
      coalBody.addEventListener('click', function (e) {
        var btn = e.target.closest('[data-coalition-accept]');
        if (!btn) return;
        var accept = btn.getAttribute('data-coalition-accept') === 'true';
        var T = getTypes();
        closeCoalitionModal();
        dispatchAction({
          type: T ? T.ACTIONS.RESPOND_COALITION_OFFER : 'RESPOND_COALITION_OFFER',
          payload: { accept: accept }
        });
        if (accept) {
          showToast('연합 체결 (15턴)', 'emerald');
        }
      });
    }

    // Modal 4: Continue After Victory ("One More Turn...") & Restart
    var continueBtn = byId('btn-ending-continue-play');
    if (continueBtn) {
      continueBtn.addEventListener('click', function () {
        var T = getTypes();
        closeEndingModal();
        if (T && T.ACTIONS && T.ACTIONS.CONTINUE_AFTER_VICTORY) {
          dispatchAction({ type: T.ACTIONS.CONTINUE_AFTER_VICTORY });
          showToast('연장전 시작 — 노스페라투 도전 가능', 'tone-gold');
        }
      });
    }

    var turnBadgeEl = byId('turn-badge');
    if (turnBadgeEl) {
      turnBadgeEl.addEventListener('click', function () {
        if (uiState.gameState && uiState.gameState.continuedAfterVictory) {
          openEndingModal(uiState.gameState);
        }
      });
    }

    var restartBtn = byId('btn-ending-new-continent');
    if (restartBtn) {
      restartBtn.addEventListener('click', function () {
        closeEndingModal();
        var seedInput = byId('seed-input');
        if (seedInput) {
          seedInput.value = String(Math.floor(100000 + Math.random() * 899999));
        }
        openHeroSelectModal();
      });
    }
  }

  var abyssUiState = {
    view: 'prologue', // 'prologue' | 'setup' | 'relic_pick' | 'altar_event' | 'merchant_shop' | 'stage3_pick'
    prologueIdx: 0,
    selectedHeroId: 'healer'
  };

  function openStage3RewardModal() {
    var modal = byId('abyss-modal');
    var body = byId('abyss-modal-body');
    var titleEl = byId('abyss-modal-title');
    var eyebrowEl = byId('abyss-modal-eyebrow');
    var closeBtn = byId('btn-close-abyss');
    var s = uiState.gameState;
    var CT = (typeof window !== 'undefined' && window.OtherHeroesCastleTypes) ? window.OtherHeroesCastleTypes : null;
    if (!modal || !body || !s || s.mode !== 'CASTLE_NOSFERATU' || !Array.isArray(s.pendingRelicChoices) || s.pendingRelicChoices.length === 0) return;

    abyssUiState.view = 'stage3_pick';
    if (closeBtn) closeBtn.classList.add('hidden');

    var player = getPlayerHero(s);
    var choices = s.pendingRelicChoices;
    var isInitialFork = Boolean(player && !player.buildId);
    var archObj = (CT && player) ? CT.getArchetype(player.archetype) : null;
    if (eyebrowEl) {
      eyebrowEl.textContent = isInitialFork
        ? (archObj ? (archObj.name + '계 · ' + archObj.actionName) : '빌드')
        : (s.pendingRewardSource || '보상');
    }
    if (titleEl) {
      titleEl.textContent = isInitialFork ? '빌드 선택' : '보상 선택';
    }

    var TIER_ACCENTS = { legendary: '#e0b44b', epic: '#b07ce8', rare: '#4ea8de', common: '#8c98a8' };
    var KW_LABELS = { LIFESTEAL: '흡혈', PIERCE: '관통', FIRST_STRIKE: '선제타격', DIVINE_SHIELD: '보호막' };

    var buildLvlBar = function (curLv, nextLv, maxLv) {
      if (maxLv <= 1) return '';
      var segs = '';
      for (var p = 1; p <= maxLv; p++) {
        var cls = p <= curLv ? 'filled' : (p === nextLv ? 'next' : 'empty');
        segs += '<span class="abyss-lvl-seg ' + cls + '"></span>';
      }
      var lvText = curLv > 0 ? ('Lv.' + curLv + ' → <b>' + nextLv + '</b>') : ('Lv.<b>1</b>/' + maxLv);
      return '<div class="abyss-lvl-bar">' + segs + '<span class="abyss-lvl-meta">' + lvText + '</span></div>';
    };

    var owned = (player && Array.isArray(player.cursedRelics)) ? player.cursedRelics : [];
    var slotsHtml = '';
    if (!isInitialFork) {
      slotsHtml = '<div class="abyss-slot-bar"><span class="abyss-slot-caption">' +
        (player && player.buildName ? (escapeHtml(player.buildName) + ' Lv.' + (player.buildTier || 1) + ' · ') : '') +
        '유물 ' + owned.length + '/3</span>';
      for (var sl = 0; sl < 3; sl++) {
        var item = owned[sl];
        if (item) {
          var meta = CT && CT.getCursedRelicById ? CT.getCursedRelicById(item.id) : null;
          var sAt = (meta && meta.artAtlas) || item.artAtlas || 'spritesheet_ext_clean';
          var sFr = (meta && typeof meta.artFrame === 'number') ? meta.artFrame : (item.artFrame || 4);
          var sTi = (meta && meta.tier) || item.tier || 'rare';
          slotsHtml += '<span class="abyss-slot-cell is-filled" style="--slot-accent:' + (TIER_ACCENTS[sTi] || '#7d6838') + ';" title="' + escapeHtml(item.name + ' Lv.' + (item.level || 1) + '/3') + '">' +
            '<span class="pixel-sprite" style="' + getAtlasSpriteStyle(sAt, sFr, 24) + '"></span>' +
            '<span class="abyss-slot-lv">' + (item.level || 1) + '</span>' +
          '</span>';
        } else {
          slotsHtml += '<span class="abyss-slot-cell is-empty"></span>';
        }
      }
      slotsHtml += '</div>';
    }

    var rerollTokens = player ? (Number(player.rerollTokens) || 0) : 0;
    var rerollBtnHtml = (!isInitialFork && rerollTokens > 0)
      ? ('<button type="button" id="btn-stage3-reroll" class="retro-btn btn-gold s3-reroll-btn">🎲 리롤 (' + rerollTokens + ')</button>')
      : '';

    var colsCls = choices.length === 1 ? 'sts-cols-1' : (choices.length === 2 ? 'sts-cols-2' : 'sts-cols-3');
    var cardsHtml = '<div class="sts-card-grid ' + colsCls + '">';
    for (var i = 0; i < choices.length; i++) {
      var ch = choices[i];
      var tierCls = ch.tier || 'epic';
      var isBuild = ch.kind === 'BUILD';
      var isUpg = Boolean(ch.isUpgrade);
      var curLv = Number(ch.currentLevel) || 0;
      var nextLv = Number(ch.nextLevel) || 1;
      var maxLv = Number(ch.maxLevel) || 1;

      var topLabel = isBuild ? (ch.styleLabel || '빌드') : (ch.badge || '유물');
      var stateTag = ch.isOverflowFallback
        ? '<span class="abyss-state-tag is-upgrade">초월</span>'
        : (isBuild && nextLv === 5
          ? '<span class="abyss-state-tag is-upgrade">★ 각성</span>'
          : (isUpg
            ? '<span class="abyss-state-tag is-upgrade">Lv.' + curLv + '→' + nextLv + '</span>'
            : (!isInitialFork ? '<span class="abyss-state-tag is-new">신규</span>' : '')));

      var cleanDesc = String(ch.desc || '')
        .replace(/^★\s*5단계\s*각성:\s*/, '')
        .replace(/^영구\s*『[^』]+』\s*·\s*/, '')
        .trim();

      var deltaChips = '';
      if (ch.atk && player) deltaChips += '<span class="sts-delta-chip delta-atk">공 +' + ch.atk + '</span>';
      if (ch.maxHp && player) deltaChips += '<span class="sts-delta-chip delta-hp">체 +' + ch.maxHp + '</span>';
      if (ch.maxArmor && player) deltaChips += '<span class="sts-delta-chip delta-arm">방 +' + ch.maxArmor + '</span>';
      if (ch.keyword) deltaChips += '<span class="sts-delta-chip delta-kw">' + escapeHtml(KW_LABELS[ch.keyword] || ch.keyword) + '</span>';

      var ctaTxt = ch.isOverflowFallback ? '선택' : (isUpg ? ('Lv.' + nextLv + ' 강화') : '선택');

      cardsHtml +=
        '<button type="button" class="sts-card tier-' + tierCls + (isUpg ? ' is-upgrade-card' : '') + (isBuild ? ' is-build-card' : '') + ' ab-relic-pick" style="--card-idx:' + i + ';" data-choice-id="' + escapeHtml(ch.id) + '">' +
          '<div class="abyss-card-top">' +
            '<span class="abyss-card-top-left">' +
              '<span class="abyss-keycap">' + (i + 1) + '</span>' +
              '<span class="abyss-tier-label">' + escapeHtml(topLabel) + '</span>' +
            '</span>' +
            stateTag +
          '</div>' +
          '<div class="abyss-card-hero">' +
            '<div class="abyss-art-frame">' +
              '<div class="pixel-sprite sts-card-art" style="' + getAtlasSpriteStyle(ch.artAtlas || 'spritesheet_ext_clean', typeof ch.artFrame === 'number' ? ch.artFrame : 4, 64) + '"></div>' +
            '</div>' +
            '<div class="sts-card-name">' + escapeHtml(ch.name) + '</div>' +
            buildLvlBar(curLv, nextLv, maxLv) +
          '</div>' +
          '<div class="abyss-card-body">' +
            '<div class="sts-card-desc">' + escapeHtml(cleanDesc) + '</div>' +
            (isUpg && ch.upgradeNote ? ('<div class="abyss-upgrade-diff">' + escapeHtml(ch.upgradeNote) + '</div>') : '') +
            (deltaChips ? ('<div class="sts-delta-row">' + deltaChips + '</div>') : '') +
          '</div>' +
          '<div class="sts-card-cta">' + escapeHtml(ctaTxt) + '</div>' +
        '</button>';
    }
    cardsHtml += '</div>';

    var topStripHtml = (!isInitialFork && (slotsHtml || rerollBtnHtml))
      ? ('<div class="abyss-context-strip ctx-relic s3-compact-strip">' +
          '<div class="abyss-context-right">' + slotsHtml + rerollBtnHtml + '</div>' +
        '</div>')
      : '';

    body.innerHTML = topStripHtml + cardsHtml;

    var locked = false;
    var pickBtns = body.querySelectorAll('.ab-relic-pick');
    for (var b = 0; b < pickBtns.length; b++) {
      (function (btn) {
        btn.addEventListener('click', function () {
          if (locked) return;
          locked = true;
          for (var d = 0; d < pickBtns.length; d++) pickBtns[d].disabled = true;
          var cid = btn.getAttribute('data-choice-id');
          modal.classList.add('hidden');
          dispatchAction({ type: 'CHOOSE_RELIC', payload: { choiceId: cid } });
        });
      })(pickBtns[b]);
    }

    var rBtn = byId('btn-stage3-reroll');
    if (rBtn) {
      rBtn.addEventListener('click', function () {
        if (locked) return;
        locked = true;
        dispatchAction({ type: 'REROLL_RELIC_CHOICES' });
      });
    }

    modal.classList.remove('hidden');
    var Audio = getAudio();
    if (Audio && typeof Audio.playRelicFound === 'function') Audio.playRelicFound();
  }

  function openAbyssModal(viewKey) {
    var modal = byId('abyss-modal');
    var body = byId('abyss-modal-body');
    var titleEl = byId('abyss-modal-title');
    var eyebrowEl = byId('abyss-modal-eyebrow');
    var closeBtn = byId('btn-close-abyss');
    var AT = (typeof window !== 'undefined' && window.OtherHeroesAbyssTypes) ? window.OtherHeroesAbyssTypes : null;
    var AE = (typeof window !== 'undefined' && window.OtherHeroesAbyssEngine) ? window.OtherHeroesAbyssEngine : null;
    if (!modal || !body || !AT || !AE) return;

    if (viewKey) abyssUiState.view = viewKey;

    var mustChoose = abyssUiState.view === 'relic_pick' || abyssUiState.view === 'altar_event';
    if (closeBtn) closeBtn.classList.toggle('hidden', mustChoose);

    var TIER_LABELS = { legendary: '전설', epic: '영웅', rare: '희귀', common: '일반' };
    var TIER_ACCENTS = { legendary: '#e0b44b', epic: '#b07ce8', rare: '#4ea8de', common: '#8c98a8' };
    var KW_LABELS = { LIFESTEAL: '흡혈', PIERCE: '관통', FIRST_STRIKE: '선제타격', DIVINE_SHIELD: '보호막' };

    var stripDuplicateStatTail = function (text) {
      return String(text || '')
        .replace(/\s*·\s*(?:공|최대\s*HP|최대\s*방어|방어)\+\d+(?:\s*·\s*(?:공|최대\s*HP|최대\s*방어|방어)\+\d+)*/g, '')
        .replace(/^영구\s*『[^』]+』\s*·\s*/, '')
        .trim();
    };

    var buildLevelGaugeHtml = function (curLv, nextLv, maxLv) {
      if (maxLv <= 1) return '<div class="abyss-lvl-single">단일 완성</div>';
      var segs = '';
      for (var p = 1; p <= maxLv; p++) {
        var cls = p <= curLv ? 'filled' : (p === nextLv ? 'next' : 'empty');
        segs += '<span class="abyss-lvl-seg ' + cls + '"></span>';
      }
      var lvText = curLv > 0 ? ('Lv.' + curLv + ' → <b>Lv.' + nextLv + '</b>') : ('Lv.<b>1</b>/' + maxLv);
      return '<div class="abyss-lvl-bar">' + segs + '<span class="abyss-lvl-meta">' + lvText + '</span></div>';
    };

    var buildOwnedSlotsHtml = function (stateObj) {
      var owned = (stateObj && Array.isArray(stateObj.collectedRelics)) ? stateObj.collectedRelics : [];
      var maxSl = (stateObj && stateObj.maxGimmickSlots) || (AT && AT.MAX_GIMMICK_SLOTS) || 4;
      var html = '<div class="abyss-slot-bar" aria-label="장착 기믹 슬롯 ' + owned.length + '/' + maxSl + '">' +
        '<span class="abyss-slot-caption">슬롯 ' + owned.length + '/' + maxSl + '</span>';
      for (var s = 0; s < maxSl; s++) {
        var item = owned[s];
        if (item) {
          var meta = AT && typeof AT.getRelicById === 'function' ? AT.getRelicById(item.id) : null;
          var sAtlas = (meta && meta.artAtlas) || item.artAtlas || 'spritesheet_ext_clean';
          var sFrame = (meta && typeof meta.artFrame === 'number') ? meta.artFrame : (typeof item.artFrame === 'number' ? item.artFrame : 4);
          var sTier = (meta && meta.tier) || item.tier || 'rare';
          var sLv = item.level || 1;
          var sMax = (meta && meta.maxLevel) || item.maxLevel || 1;
          var tip = (item.name || '') + ' (Lv.' + sLv + '/' + sMax + ')';
          html += '<span class="abyss-slot-cell is-filled" style="--slot-accent:' + (TIER_ACCENTS[sTier] || '#7d6838') + ';" title="' + escapeHtml(tip) + '">' +
            '<span class="pixel-sprite" style="' + getAtlasSpriteStyle(sAtlas, sFrame, 24) + '"></span>' +
            (sMax > 1 ? '<span class="abyss-slot-lv">' + sLv + '</span>' : '') +
          '</span>';
        } else {
          html += '<span class="abyss-slot-cell is-empty" title="빈 기믹 슬롯"></span>';
        }
      }
      html += '</div>';
      return html;
    };

    var buildStatChipsHtml = function (relObj, heroObj) {
      var chips = '';
      if (relObj.atk && heroObj) chips += '<span class="sts-delta-chip delta-atk">공 +' + relObj.atk + ' (<b>' + (heroObj.atk + relObj.atk) + '</b>)</span>';
      if (relObj.maxHp && heroObj) chips += '<span class="sts-delta-chip delta-hp">체 +' + relObj.maxHp + ' (<b>' + (heroObj.maxHp + relObj.maxHp) + '</b>)</span>';
      if (relObj.maxArmor && heroObj) chips += '<span class="sts-delta-chip delta-arm">방 +' + relObj.maxArmor + ' (<b>' + Math.min(18, heroObj.maxArmor + relObj.maxArmor) + '</b>)</span>';
      if (relObj.keyword) chips += '<span class="sts-delta-chip delta-kw">' + escapeHtml(KW_LABELS[relObj.keyword] || relObj.keyword) + '</span>';
      if (relObj.dashCdReduce) chips += '<span class="sts-delta-chip delta-kw">질주 -' + relObj.dashCdReduce + '턴</span>';
      if (relObj.trapImmune) chips += '<span class="sts-delta-chip delta-kw">함정·용암 면역</span>';
      return chips;
    };

    if (abyssUiState.view === 'prologue') {
      var slide = AT.PROLOGUE_SLIDES[abyssUiState.prologueIdx] || AT.PROLOGUE_SLIDES[0];
      if (eyebrowEl) eyebrowEl.textContent = 'Stage 2 · 프롤로그';
      if (titleEl) titleEl.textContent = '심연의 미궁';
      var isLast = abyssUiState.prologueIdx >= AT.PROLOGUE_SLIDES.length - 1;
      body.innerHTML =
        '<div class="abyss-prologue-box">' +
          '<small style="color:#c084fc;font-weight:700;">' + escapeHtml(slide.step) + '</small>' +
          '<h3>' + escapeHtml(slide.title) + '</h3>' +
          '<p>' + escapeHtml(slide.text) + '</p>' +
        '</div>' +
        '<div class="ach-backup-row">' +
          '<button type="button" class="secondary-button ab-btn-skip">프롤로그 건너뛰기</button>' +
          '<button type="button" class="primary-button ab-btn-next">' + (isLast ? '단신 영웅 선택으로 →' : '다음 →') + '</button>' +
        '</div>';

      var skipBtn = body.querySelector('.ab-btn-skip');
      if (skipBtn) skipBtn.addEventListener('click', function () { abyssUiState.prologueIdx = 0; openAbyssModal('setup'); });
      var nextBtn = body.querySelector('.ab-btn-next');
      if (nextBtn) {
        nextBtn.addEventListener('click', function () {
          if (isLast) { abyssUiState.prologueIdx = 0; openAbyssModal('setup'); }
          else { abyssUiState.prologueIdx += 1; openAbyssModal('prologue'); }
        });
      }
    } else if (abyssUiState.view === 'setup') {
      if (eyebrowEl) eyebrowEl.textContent = 'Stage 2 · 단신 하드코어 던전 크롤';
      if (titleEl) titleEl.textContent = '심연 출정 영웅 선택';
      // Show 3 new Abyss heroes first, followed by 8 classic heroes
      var ordered = AT.ABYSS_HEROES.slice().sort(function (a, b) {
        if (Boolean(a.isNewAbyssHero) !== Boolean(b.isNewAbyssHero)) return a.isNewAbyssHero ? -1 : 1;
        return 0;
      });
      var selHero = AT.getHeroById(abyssUiState.selectedHeroId);

      var poolHtml = '<div class="abyss-hero-grid">';
      for (var i = 0; i < ordered.length; i++) {
        var h = ordered[i];
        var picked = h.id === selHero.id;
        poolHtml += '<button type="button" class="abyss-hero-card ab-hero-btn' + (picked ? ' equipped' : '') + '" data-ab-hero="' + escapeHtml(h.id) + '">' +
          '<div class="pixel-sprite abyss-hero-portrait" style="' + getEntityPortraitStyle(h, 48, h.spriteFrame) + '"></div>' +
          '<div class="abyss-hero-info">' +
            '<strong>' + escapeHtml(h.name) + (h.isNewAbyssHero ? ' <em style="color:#fde047;font-style:normal;font-size:11px;">NEW</em>' : '') + (picked ? ' ✓' : '') + '</strong>' +
            '<span>' + escapeHtml(h.title + ' [' + h.roleLabel + ']') + ' · ⚔' + h.atk + ' ♥' + h.maxHp + ' 🛡' + h.maxArmor + '</span>' +
            '<small>✨ ' + escapeHtml(h.power.name + ': ' + h.power.desc) + '</small>' +
          '</div>' +
        '</button>';
      }
      poolHtml += '</div>';

      body.innerHTML =
        '<div class="cosmetic-section"><h4>단신 출정 영웅 선택 (11인 · 전원 고유 영웅 능력 + 질주[F] + 4각 상성)</h4>' + poolHtml + '</div>' +
        '<div class="cosmetic-section"><h4>선택 영웅: ' + escapeHtml(selHero.name + ' (' + selHero.title + ')') + ' — ✨ ' + escapeHtml(selHero.power.name) + ' (쿨 ' + selHero.power.cooldown + '턴)</h4>' +
          '<small style="color:#cbd5e1;">' + escapeHtml(selHero.power.desc) + (selHero.passiveDesc ? (' · ' + escapeHtml(selHero.passiveDesc)) : '') + '</small>' +
        '</div>' +
        '<div class="ach-backup-row">' +
          '<button type="button" class="secondary-button ab-btn-reprologue">프롤로그 다시 보기</button>' +
          '<button type="button" class="primary-button ab-btn-start">🕳️ B1F 심연의 미궁 단신 출정</button>' +
        '</div>';

      var hBtns = body.querySelectorAll('.ab-hero-btn');
      for (var hi = 0; hi < hBtns.length; hi++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            abyssUiState.selectedHeroId = btn.getAttribute('data-ab-hero') || 'paladin';
            openAbyssModal('setup');
          });
        })(hBtns[hi]);
      }

      var repBtn = body.querySelector('.ab-btn-reprologue');
      if (repBtn) repBtn.addEventListener('click', function () { abyssUiState.prologueIdx = 0; openAbyssModal('prologue'); });

      var stBtn = body.querySelector('.ab-btn-start');
      if (stBtn) {
        stBtn.addEventListener('click', function () {
          stopAutoExplore();
          stopAutoTargetOrder();
          setTargetingPowerMode(false);
          setTargetingDashMode(false);
          closeCityModal();
          closeEncounterModal();
          closeEndingModal();
          closeLowHpModal();
          closeVictoryWarningPopup();
          clearChronicleTimers();
          uiState.lowHpHealPrompted = false;
          uiState.terminalCinematicActive = false;
          var Audio = getAudio();
          if (Audio && typeof Audio.unlock === 'function') Audio.unlock();

          var newSeed = Math.floor(100000 + Math.random() * 899999);
          var abyssSt = AE.createAbyssState({ seed: newSeed, heroId: abyssUiState.selectedHeroId });
          uiState.gameState = abyssSt;
          uiState.endingShownForTurnStatus = null;
          if (typeof window !== 'undefined' && window.OtherHeroesPlayLog && typeof window.OtherHeroesPlayLog.startSession === 'function') {
            window.OtherHeroesPlayLog.startSession(abyssSt);
          }
          var m = byId('abyss-modal');
          if (m) m.classList.add('hidden');
          closeHeroSelectModal();
          setMobileTab('map');
          var sceneApi = getSceneApi();
          var ws = sceneApi ? sceneApi.getWorldScene() : null;
          if (ws) {
            ws.lastAnimatedCombatKey = null;
            ws.lastAnimatedAbyssFxKey = null;
            ws.syncState(abyssSt, { forceCenter: true, skipCombatAnim: true });
          }
          renderAll();
          showToast('🕳️ B1F 심연의 미궁 단신 출정! 수호자를 쓰러뜨려 계단 봉인을 해제하세요!', 'tone-gold');
        });
      }
    } else if (abyssUiState.view === 'relic_pick' && uiState.gameState && Array.isArray(uiState.gameState.pendingRelicChoices)) {
      var curFloorR = uiState.gameState.floor || 1;
      if (eyebrowEl) eyebrowEl.textContent = 'B' + curFloorR + 'F 수호자 격파 · 계단 봉인 해제';
      if (titleEl) titleEl.textContent = '수호자 토벌 보상';
      var rList = uiState.gameState.pendingRelicChoices;
      var curHRel = getPlayerHero(uiState.gameState);

      var rColsCls = rList.length === 1 ? 'sts-cols-1' : (rList.length === 2 ? 'sts-cols-2' : 'sts-cols-3');
      var rHtml = '<div class="sts-card-grid ' + rColsCls + '">';
      for (var ri = 0; ri < rList.length; ri++) {
        var rel = rList[ri];
        var tierCls = rel.tier || 'epic';
        var tierTxt = TIER_LABELS[tierCls] || '영웅';
        var artAtlas = rel.artAtlas || 'spritesheet_ext_clean';
        var artFrame = typeof rel.artFrame === 'number' ? rel.artFrame : 4;
        var curLvR = Number(rel.currentLevel) || 0;
        var nextLvR = Number(rel.nextLevel) || 1;
        var maxLvR = Number(rel.maxLevel) || 1;
        var isUpgR = Boolean(rel.isUpgrade);
        var stateTagR = rel.isOverflowFallback
          ? '<span class="abyss-state-tag is-upgrade">초월</span>'
          : (isUpgR
            ? '<span class="abyss-state-tag is-upgrade">진화 ' + curLvR + '→' + nextLvR + '</span>'
            : '<span class="abyss-state-tag is-new">신규</span>');

        var cleanDescR = stripDuplicateStatTail(rel.desc);
        var diffHtmlR = (isUpgR && rel.upgradeNote)
          ? '<div class="abyss-upgrade-diff">' + escapeHtml(rel.upgradeNote) + '</div>'
          : '';
        var deltaChips = buildStatChipsHtml(rel, curHRel);
        var ctaTxtR = isUpgR ? ('Lv.' + nextLvR + ' 진화') : (rel.isOverflowFallback ? '초월 선택' : '기믹 선택');

        rHtml +=
          '<button type="button" class="sts-card tier-' + tierCls + (isUpgR ? ' is-upgrade-card' : '') + ' ab-relic-pick" style="--card-idx:' + ri + ';" data-rel-id="' + escapeHtml(rel.id) + '">' +
            '<div class="abyss-card-top">' +
              '<span class="abyss-card-top-left">' +
                '<span class="abyss-keycap">' + (ri + 1) + '</span>' +
                '<span class="abyss-tier-label">' + escapeHtml(tierTxt) + '</span>' +
              '</span>' +
              stateTagR +
            '</div>' +
            '<div class="abyss-card-hero">' +
              '<div class="abyss-art-frame">' +
                '<div class="pixel-sprite sts-card-art" style="' + getAtlasSpriteStyle(artAtlas, artFrame, 64) + '"></div>' +
              '</div>' +
              '<div class="sts-card-name">' + escapeHtml(rel.name) + '</div>' +
              buildLevelGaugeHtml(curLvR, nextLvR, maxLvR) +
            '</div>' +
            '<div class="abyss-card-body">' +
              '<div class="sts-card-desc">' + escapeHtml(cleanDescR) + '</div>' +
              diffHtmlR +
              (deltaChips ? '<div class="sts-delta-row">' + deltaChips + '</div>' : '') +
            '</div>' +
            '<div class="sts-card-cta">' + escapeHtml(ctaTxtR) + '</div>' +
          '</button>';
      }
      rHtml += '</div>';
      body.innerHTML =
        '<div class="abyss-context-strip ctx-relic">' +
          '<p class="abyss-context-note"><strong>전설~영웅 기믹 1종</strong>을 선택하세요. 숫자키 1–3으로도 고를 수 있습니다.</p>' +
          '<div class="abyss-context-right">' + buildOwnedSlotsHtml(uiState.gameState) + '</div>' +
        '</div>' + rHtml;

      var rBtns = body.querySelectorAll('.ab-relic-pick');
      for (var rb = 0; rb < rBtns.length; rb++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var rid = btn.getAttribute('data-rel-id');
            modal.classList.add('hidden');
            dispatchAction({ type: 'CHOOSE_RELIC', payload: { relicId: rid } });
          });
        })(rBtns[rb]);
      }
    } else if (abyssUiState.view === 'altar_event' && uiState.gameState && uiState.gameState.pendingAltarEvent) {
      var aev = uiState.gameState.pendingAltarEvent;
      var curHAlt = getPlayerHero(uiState.gameState);
      if (eyebrowEl) eyebrowEl.textContent = 'B' + aev.floor + 'F 혈석 제단';
      if (titleEl) titleEl.textContent = '심연의 제단';
      var aChoices = Array.isArray(aev.choices) ? aev.choices : AT.ALTAR_CHOICES;
      var hpSac = curHAlt ? Math.max(4, Math.floor(curHAlt.hp * 0.25)) : 8;
      var has50G = curHAlt && curHAlt.gold >= 50;
      var ALTAR_ART = {
        blood_pact: {
          tier: 'legendary', tierTxt: '금기', tag: '고위험', artStyle: getAtlasSpriteStyle('spritesheet_ext_clean', 5, 64),
          desc: '체력을 바쳐 공격력과 흡혈을 영구히 각성합니다.',
          costTag: '대가: HP -' + hpSac + (curHAlt ? (' (' + curHAlt.hp + '→' + Math.max(1, curHAlt.hp - hpSac) + ')') : ''),
          rewardTags: ['공 +4' + (curHAlt ? (' (' + (curHAlt.atk + 4) + ')') : ''), '흡혈 각성'],
          cta: '서약 체결'
        },
        shadow_blessing: {
          tier: 'epic', tierTxt: '봉헌', tag: has50G ? '50G' : '골드 부족', artStyle: getAtlasSpriteStyle('spritesheet_ext_clean', 7, 64),
          desc: has50G ? '황금을 봉헌해 체력·방어를 모두 회복하고 최대 방어를 높입니다.' : '골드가 부족해 가벼운 회복만 받을 수 있습니다.',
          costTag: has50G ? ('대가: 50G (보유 ' + curHAlt.gold + 'G)') : ('보유 ' + (curHAlt ? curHAlt.gold : 0) + '/50G'),
          rewardTags: has50G
            ? ['HP·방어 풀회복', '최대 방어 +2']
            : ['HP +10'],
          cta: has50G ? '50G 봉헌' : '축복 받기'
        },
        humble_prayer: {
          tier: 'rare', tierTxt: '기도', tag: '안전', artStyle: getAbyssTileStyle(9, 60),
          desc: '대가 없이 상처를 추스르고 영웅 능력과 질주를 정비합니다.',
          costTag: '대가 없음',
          rewardTags: ['HP +' + (12 + (uiState.gameState.healBonus || 0)), '쿨타임 초기화'],
          cta: '기도하기'
        }
      };

      var aHtml = '<div class="sts-card-grid sts-cols-3">';
      for (var ai = 0; ai < aChoices.length; ai++) {
        var ch = aChoices[ai];
        var aMeta = ALTAR_ART[ch.id] || ALTAR_ART.humble_prayer;
        var rwHtml = '';
        for (var rw = 0; rw < aMeta.rewardTags.length; rw++) {
          rwHtml += '<span class="sts-delta-chip delta-kw">' + escapeHtml(aMeta.rewardTags[rw]) + '</span>';
        }
        aHtml +=
          '<button type="button" class="sts-card tier-' + aMeta.tier + ' ab-altar-btn" style="--card-idx:' + ai + ';" data-altar-id="' + escapeHtml(ch.id) + '">' +
            '<div class="abyss-card-top">' +
              '<span class="abyss-card-top-left">' +
                '<span class="abyss-keycap">' + (ai + 1) + '</span>' +
                '<span class="abyss-tier-label">' + escapeHtml(aMeta.tierTxt) + '</span>' +
              '</span>' +
              '<span class="abyss-state-tag">' + escapeHtml(aMeta.tag) + '</span>' +
            '</div>' +
            '<div class="abyss-card-hero">' +
              '<div class="abyss-art-frame">' +
                '<div class="pixel-sprite sts-card-art" style="' + aMeta.artStyle + '"></div>' +
              '</div>' +
              '<div class="sts-card-name">' + escapeHtml(ch.name) + '</div>' +
            '</div>' +
            '<div class="abyss-card-body">' +
              '<div class="sts-card-desc">' + escapeHtml(aMeta.desc) + '</div>' +
              '<div class="sts-cost-strip ' + (ch.id === 'humble_prayer' ? 'cost-safe' : 'cost-risk') + '">' + escapeHtml(aMeta.costTag) + '</div>' +
              '<div class="sts-delta-row">' + rwHtml + '</div>' +
            '</div>' +
            '<div class="sts-card-cta">' + escapeHtml(aMeta.cta) + '</div>' +
          '</button>';
      }
      aHtml += '</div>';
      body.innerHTML =
        '<div class="abyss-context-strip ctx-altar">' +
          '<p class="abyss-context-note"><strong>혈석 제단</strong>에 응답할 거래 1가지를 선택하세요.</p>' +
          '<div class="abyss-context-right">' +
            (curHAlt ? '<span class="abyss-gold-readout"><small>HP</small>' + curHAlt.hp + '/' + curHAlt.maxHp + '</span>' : '') +
            (curHAlt ? '<span class="abyss-gold-readout"><small>GOLD</small>' + curHAlt.gold + 'G</span>' : '') +
          '</div>' +
        '</div>' + aHtml;

      var aBtns = body.querySelectorAll('.ab-altar-btn');
      for (var ab = 0; ab < aBtns.length; ab++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var cid = btn.getAttribute('data-altar-id');
            modal.classList.add('hidden');
            dispatchAction({ type: 'ALTAR_CHOICE', payload: { choiceId: cid } });
          });
        })(aBtns[ab]);
      }
    } else if (abyssUiState.view === 'merchant_shop' && uiState.gameState && uiState.gameState.pendingMerchantEvent) {
      var mev = uiState.gameState.pendingMerchantEvent;
      var curHero = getPlayerHero(uiState.gameState);
      var disc = mev.discountRatio || 1.0;
      var usedSlM = Array.isArray(uiState.gameState.collectedRelics) ? uiState.gameState.collectedRelics.length : 0;
      var maxSlM = uiState.gameState.maxGimmickSlots || (AT && AT.MAX_GIMMICK_SLOTS) || 4;
      if (eyebrowEl) eyebrowEl.textContent = 'B' + mev.floor + 'F 지하 암시장' + (disc < 1 ? ' · 외교관 30% 할인' : '');
      if (titleEl) titleEl.textContent = '기믹 상인';
      var mOffers = Array.isArray(mev.offers) ? mev.offers : [];

      var mColsCls = mOffers.length === 1 ? 'sts-cols-1' : (mOffers.length === 2 ? 'sts-cols-2' : 'sts-cols-3');
      var mHtml = '<div class="sts-card-grid ' + mColsCls + '">';
      for (var mi = 0; mi < mOffers.length; mi++) {
        var of = mOffers[mi];
        var tierClsM = of.tier || 'rare';
        var tierTxtM = TIER_LABELS[tierClsM] || '희귀';
        var artAtlasM = of.artAtlas || 'spritesheet_ext_clean';
        var artFrameM = typeof of.artFrame === 'number' ? of.artFrame : 5;
        var baseCostM = of.shopCost || (tierClsM === 'epic' ? 80 : 50);
        var cost = Math.round(baseCostM * disc);
        var lackGold = Boolean(!curHero || curHero.gold < cost);
        var curLvM = Number(of.currentLevel) || 0;
        var nextLvM = Number(of.nextLevel) || 1;
        var maxLvM = Number(of.maxLevel) || 1;
        var isUpgM = Boolean(of.isUpgrade);
        var slotsBlocked = Boolean(!isUpgM && !of.isOverflowFallback && usedSlM >= maxSlM);
        var canAfford = !lackGold && !slotsBlocked;

        var stateTagM = of.isOverflowFallback
          ? '<span class="abyss-state-tag is-upgrade">초월</span>'
          : (isUpgM
            ? '<span class="abyss-state-tag is-upgrade">진화 ' + curLvM + '→' + nextLvM + '</span>'
            : (disc < 1 ? '<span class="abyss-state-tag is-sale">-30%</span>' : '<span class="abyss-state-tag is-new">신규</span>'));

        var cleanDescM = stripDuplicateStatTail(of.desc);
        var diffHtmlM = (isUpgM && of.upgradeNote)
          ? '<div class="abyss-upgrade-diff">' + escapeHtml(of.upgradeNote) + '</div>'
          : '';
        var sDelta = buildStatChipsHtml(of, curHero);

        var priceHtml = disc < 1
          ? ('<s class="sts-old-price">' + baseCostM + 'G</s> <b class="sts-sale-price">' + cost + 'G</b>')
          : ('<b>' + cost + 'G</b>');
        var ctaLabel = slotsBlocked
          ? ('슬롯 가득 참 (' + usedSlM + '/' + maxSlM + ')')
          : (lackGold ? ('골드 부족 (' + cost + 'G)') : (priceHtml + (isUpgM ? (' · Lv.' + nextLvM + ' 진화') : ' · 구매')));

        mHtml +=
          '<button type="button" class="sts-card sts-shop-card tier-' + tierClsM + (isUpgM ? ' is-upgrade-card' : '') + ' ab-shop-btn' + (canAfford ? '' : ' is-disabled') + '" style="--card-idx:' + mi + ';" data-shop-id="' + escapeHtml(of.id) + '"' + (canAfford ? '' : ' disabled') + '>' +
            '<div class="abyss-card-top">' +
              '<span class="abyss-card-top-left">' +
                '<span class="abyss-keycap">' + (mi + 1) + '</span>' +
                '<span class="abyss-tier-label">' + escapeHtml(tierTxtM) + '</span>' +
              '</span>' +
              stateTagM +
            '</div>' +
            '<div class="abyss-card-hero">' +
              '<div class="abyss-art-frame">' +
                '<div class="pixel-sprite sts-card-art" style="' + getAtlasSpriteStyle(artAtlasM, artFrameM, 64) + '"></div>' +
              '</div>' +
              '<div class="sts-card-name">' + escapeHtml(of.name) + '</div>' +
              buildLevelGaugeHtml(curLvM, nextLvM, maxLvM) +
            '</div>' +
            '<div class="abyss-card-body">' +
              '<div class="sts-card-desc">' + escapeHtml(cleanDescM) + '</div>' +
              diffHtmlM +
              (sDelta ? '<div class="sts-delta-row">' + sDelta + '</div>' : '') +
            '</div>' +
            '<div class="sts-card-cta sts-price-cta">' + ctaLabel + '</div>' +
          '</button>';
      }
      mHtml += '</div>';

      var rerollLeft = mev.rerollsLeft || 0;
      var rerollCost = mev.rerollCost || Math.round(((AT && AT.SHOP_REROLL_COST) || 20) * disc);
      var canReroll = rerollLeft > 0 && curHero && curHero.gold >= rerollCost;
      var potCost = mev.potionCost || Math.round(((AT && AT.SHOP_POTION_COST) || 30) * disc);
      var potFull = Boolean(curHero && curHero.potions >= curHero.maxPotions);
      var canBuyPot = Boolean(curHero && !potFull && curHero.gold >= potCost);

      body.innerHTML =
        '<div class="abyss-context-strip ctx-merchant">' +
          '<p class="abyss-context-note">층당 <strong>1종 구매</strong> · 동일 기믹 구매 시 즉시 진화 (희귀 5강 · 영웅 3강)</p>' +
          '<div class="abyss-context-right">' +
            buildOwnedSlotsHtml(uiState.gameState) +
            '<span class="abyss-gold-readout"><small>GOLD</small>' + (curHero ? curHero.gold : 0) + 'G</span>' +
          '</div>' +
        '</div>' +
        mHtml +
        '<div class="sts-shop-footer">' +
          '<div class="sts-shop-aux">' +
            '<button type="button" class="secondary-button ab-shop-reroll"' + (canReroll ? '' : ' disabled') + '>목록 새로고침 (' + (rerollLeft > 0 ? (rerollCost + 'G') : '완료') + ')</button>' +
            '<button type="button" class="secondary-button ab-shop-potion"' + (canBuyPot ? '' : ' disabled') + '>물약 보충 (' + (potFull ? '최대' : (potCost + 'G · ' + (curHero ? curHero.potions : 0) + '/' + (curHero ? curHero.maxPotions : 5))) + ')</button>' +
          '</div>' +
          '<button type="button" class="primary-button ab-shop-close">상점 닫기</button>' +
        '</div>';

      var mBtns = body.querySelectorAll('.ab-shop-btn');
      for (var mb = 0; mb < mBtns.length; mb++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var sid = btn.getAttribute('data-shop-id');
            modal.classList.add('hidden');
            var Audio = getAudio();
            if (Audio && typeof Audio.playRelicFound === 'function') Audio.playRelicFound();
            dispatchAction({ type: 'MERCHANT_BUY', payload: { relicId: sid } });
          });
        })(mBtns[mb]);
      }
      var mReroll = body.querySelector('.ab-shop-reroll');
      if (mReroll) {
        mReroll.addEventListener('click', function () {
          var Audio = getAudio();
          if (Audio && typeof Audio.playUiClick === 'function') Audio.playUiClick();
          dispatchAction({ type: 'MERCHANT_REROLL' });
          if (uiState.gameState && uiState.gameState.pendingMerchantEvent) {
            openAbyssModal('merchant_shop');
          }
        });
      }
      var mPot = body.querySelector('.ab-shop-potion');
      if (mPot) {
        mPot.addEventListener('click', function () {
          var Audio = getAudio();
          if (Audio && typeof Audio.playUiClick === 'function') Audio.playUiClick();
          dispatchAction({ type: 'MERCHANT_BUY_POTION' });
          if (uiState.gameState && uiState.gameState.pendingMerchantEvent) {
            openAbyssModal('merchant_shop');
          }
        });
      }
      var mClose = body.querySelector('.ab-shop-close');
      if (mClose) {
        mClose.addEventListener('click', function () {
          modal.classList.add('hidden');
          dispatchAction({ type: 'CLOSE_MERCHANT' });
        });
      }
    }

    modal.classList.remove('hidden');
  }

  function openAchievementsModal(tabKey) {
    var modal = byId('achievements-modal');
    var body = byId('achievements-modal-body');
    var Ach = (typeof window !== 'undefined' && window.OtherHeroesAchievements) ? window.OtherHeroesAchievements : null;
    if (!modal || !body || !Ach) return;

    var activeTab = tabKey === 'cosmetics' ? 'cosmetics' : 'list';
    var summary = Ach.getSummary();
    var pill = byId('ach-progress-pill');
    if (pill) pill.textContent = summary.unlockedCount + '/' + summary.total;

    var tabBtns = modal.querySelectorAll('[data-ach-tab]');
    for (var i = 0; i < tabBtns.length; i++) {
      tabBtns[i].classList.toggle('active', tabBtns[i].getAttribute('data-ach-tab') === activeTab);
    }

    var player = getPlayerHero(uiState.gameState);
    var curHeroId = (player && player.classId) || uiState.selectedHeroClassId || 'paladin';

    if (activeTab === 'list') {
      var html = '<div class="ach-grid">';
      for (var a = 0; a < Ach.ACHIEVEMENTS.length; a++) {
        var item = Ach.ACHIEVEMENTS[a];
        var ok = Ach.isUnlocked(item.id);
        html += '<div class="ach-card' + (ok ? ' unlocked' : '') + '">' +
          '<div class="ach-card-head"><span>' + escapeHtml(item.icon) + '</span><span>' + escapeHtml(item.name) + (ok ? ' ✓' : '') + '</span></div>' +
          '<div class="ach-card-desc">' + escapeHtml(item.desc) + '</div>' +
          '<div class="ach-card-reward">보상: ' + escapeHtml(item.rewardText) + '</div>' +
          '</div>';
      }
      html += '</div>';
      body.innerHTML = html;
    } else {
      var eq = Ach.getEquippedCosmetics(curHeroId);
      function renderPills(cat, list, equippedId) {
        var out = '<div class="cosmetic-pills">';
        for (var k = 0; k < list.length; k++) {
          var c = list[k];
          var unlocked = Ach.isCosmeticUnlocked(c);
          var isEq = c.id === equippedId;
          out += '<button type="button" class="cosmetic-pill' + (isEq ? ' equipped' : '') + '" data-cos-cat="' + escapeHtml(cat) + '" data-cos-id="' + escapeHtml(c.id) + '"' + (unlocked ? '' : ' disabled title="도전과제 달성 시 해금"') + '>' +
            escapeHtml(c.name) + (isEq ? ' ✓' : (unlocked ? '' : ' 🔒')) +
            '</button>';
        }
        out += '</div>';
        return out;
      }

      var skinList = Ach.HERO_SKINS[curHeroId] || [];
      var T = getTypes();
      var heroDef = (T && T.HERO_BY_ID && T.HERO_BY_ID[curHeroId]) ? T.HERO_BY_ID[curHeroId] : null;
      var heroFrame = heroDef ? heroDef.spriteFrame : 0;
      var heroDisplayName = heroDef ? (heroDef.fullName || heroDef.name) : curHeroId;
      function hexToCss(num, fallback) {
        if (typeof num !== 'number') return fallback;
        return '#' + num.toString(16).padStart(6, '0');
      }
      var ringCss = hexToCss((eq.footAura && eq.footAura.color) || (eq.skin && eq.skin.auraColor), '#52f2a8');
      var skinCss = hexToCss(eq.skin && eq.skin.tint, '');
      var vfxCss = hexToCss(eq.hitVfx && eq.hitVfx.tint, '#94a3b8');
      var spriteFilter = skinCss ? ('drop-shadow(0 0 8px ' + ringCss + ') sepia(0.35) saturate(1.45)') : ('drop-shadow(0 0 6px ' + ringCss + ')');
      var previewTitleStr = (eq.title && eq.title.label ? eq.title.label + ' ' : '') + heroDisplayName;

      body.innerHTML =
        '<div class="cosmetic-preview-stage">' +
          '<div class="cosmetic-preview-avatar">' +
            '<div class="cosmetic-preview-ring" style="border-color:' + ringCss + ';color:' + ringCss + ';"></div>' +
            '<div class="pixel-sprite cosmetic-preview-sprite" style="' + getAtlasSpriteStyle('spritesheet_clean', heroFrame, 76) + 'filter:' + spriteFilter + ';"></div>' +
          '</div>' +
          '<div class="cosmetic-preview-meta">' +
            '<div class="cosmetic-preview-name">' + escapeHtml(previewTitleStr) + '</div>' +
            '<div class="cosmetic-preview-tags">' +
              '<span class="cosmetic-preview-tag"><i class="cosmetic-swatch" style="background:' + (skinCss || '#64748b') + ';"></i>스킨: ' + escapeHtml(eq.skin.name) + '</span>' +
              '<span class="cosmetic-preview-tag"><i class="cosmetic-swatch" style="background:' + ringCss + ';"></i>오라: ' + escapeHtml(eq.footAura.name) + '</span>' +
              '<span class="cosmetic-preview-tag"><i class="cosmetic-swatch" style="background:' + vfxCss + ';"></i>타격: ' + escapeHtml(eq.hitVfx.name) + '</span>' +
            '</div>' +
          '</div>' +
        '</div>' +
        '<div class="cosmetic-section"><h4>현재 영웅 스킨 (' + escapeHtml(heroDisplayName) + ')</h4>' + renderPills('skin', skinList, eq.skin.id) + '</div>' +
        '<div class="cosmetic-section"><h4>발밑 오라 링</h4>' + renderPills('footAura', Ach.FOOT_AURAS, eq.footAura.id) + '</div>' +
        '<div class="cosmetic-section"><h4>전투 타격 이펙트</h4>' + renderPills('hitVfx', Ach.HIT_VFXS, eq.hitVfx.id) + '</div>' +
        '<div class="cosmetic-section"><h4>연대기 칭호</h4>' + renderPills('title', Ach.TITLES, eq.title.id) + '</div>' +
        '<div class="cosmetic-section"><h4>승리 팡파르</h4>' + renderPills('fanfare', Ach.FANFARES, eq.fanfare.id) + '</div>' +
        '<div class="ach-backup-row">' +
          '<button type="button" id="btn-ach-export" class="secondary-button">백업 JSON 복사</button>' +
          '<button type="button" id="btn-ach-import" class="secondary-button">백업 JSON 불러오기</button>' +
        '</div>';

      var pills = body.querySelectorAll('[data-cos-cat]');
      for (var p = 0; p < pills.length; p++) {
        (function (btn) {
          btn.addEventListener('click', function () {
            var cat = btn.getAttribute('data-cos-cat');
            var cid = btn.getAttribute('data-cos-id');
            if (Ach.equipCosmetic(cat, cid, curHeroId)) {
              var Audio = getAudio();
              if (Audio && typeof Audio.playUiClick === 'function') Audio.playUiClick();
              var sceneApi = getSceneApi();
              var ws = sceneApi ? sceneApi.getWorldScene() : null;
              if (ws && uiState.gameState) ws.syncState(uiState.gameState, { skipCombatAnim: true });
              renderAll();
              openAchievementsModal('cosmetics');
            }
          });
        })(pills[p]);
      }

      var expBtn = body.querySelector('#btn-ach-export');
      if (expBtn) {
        expBtn.addEventListener('click', function () {
          var json = Ach.exportMetaJson();
          if (navigator.clipboard && navigator.clipboard.writeText) {
            navigator.clipboard.writeText(json).then(function () {
              showToast('위업 백업 JSON을 클립보드에 복사했습니다.', 'tone-gold');
            });
          } else {
            window.prompt('아래 JSON을 복사해 보관하세요:', json);
          }
        });
      }
      var impBtn = body.querySelector('#btn-ach-import');
      if (impBtn) {
        impBtn.addEventListener('click', function () {
          var raw = window.prompt('백업 JSON을 붙여넣으세요:');
          if (!raw) return;
          if (Ach.importMetaJson(raw)) {
            showToast('위업 데이터를 복원했습니다!', 'tone-gold');
            renderAll();
            openAchievementsModal('cosmetics');
          } else {
            showToast('유효하지 않은 JSON 형식입니다.', 'tone-crimson');
          }
        });
      }
    }

    modal.classList.remove('hidden');
  }

  function closeAchievementsModal() {
    var modal = byId('achievements-modal');
    if (modal) modal.classList.add('hidden');
  }

  function init() {
    if (uiState.initialized || typeof document === 'undefined') return;
    uiState.initialized = true;

    bindDomEvents();
    bindKeyboardShortcuts();

    var sceneApi = getSceneApi();
    if (sceneApi && typeof sceneApi.createGame === 'function') {
      sceneApi.createGame('phaser-container', {
        onReady: function (worldScene) {
          if (uiState.gameState) {
            worldScene.syncState(uiState.gameState, { forceCenter: true, skipCombatAnim: true });
          }
        },
        onTileClick: handleMapTileClick,
        onTargetPowerClick: handleTargetPowerTileClick,
        onTileHover: updateHoverTooltip,
        onTileLongPress: handleTileLongPress,
        onTileOut: hideHoverTooltip
      });
    }

    // Pre-generate a background preview continent behind the Hero Select Modal so the world is immediately alive!
    var Engine = getEngine();
    if (Engine && typeof Engine.createInitialState === 'function') {
      var previewSeed = Math.floor(100000 + Math.random() * 899999);
      var seedInput = byId('seed-input');
      if (seedInput) seedInput.value = String(previewSeed);
      var T = getTypes();
      uiState.currentSeed = previewSeed;
      uiState.rng = T ? T.createSeededRng(previewSeed + ':dispatch') : Math.random;
      uiState.gameState = Engine.createInitialState({ seed: previewSeed, playerClassId: uiState.selectedHeroClassId });
      renderAll();
    }

    openHeroSelectModal();
  }

  if (typeof document !== 'undefined') {
    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', init);
    } else {
      setTimeout(init, 0);
    }
  }

  return Object.freeze({
    init: init,
    startNewContinent: startNewContinent,
    dispatchAction: dispatchAction,
    toggleAutoExplore: toggleAutoExplore,
    stopAutoExplore: stopAutoExplore,
    startAutoTargetOrder: startAutoTargetOrder,
    stopAutoTargetOrder: stopAutoTargetOrder,
    openHeroSelectModal: openHeroSelectModal,
    openCityModal: openCityModal,
    closeCityModal: closeCityModal,
    openEncounterModal: openEncounterModal,
    openEndingModal: openEndingModal,
    updateHoverTooltip: updateHoverTooltip,
    hideHoverTooltip: hideHoverTooltip,
    getState: function () { return uiState.gameState; }
  });
});
