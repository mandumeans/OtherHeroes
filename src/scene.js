/**
 * Other Heroes (그 외의 영웅들) — Phaser 3 Square Continent Scene (`src/scene.js`)
 * Implements `BootScene` (Zero-CORS Base64 PNG SpriteSheet registration) and
 * `WorldScene` (36x36 Square Continent, 3-Stage Fog of War, Global Spirit Relic &
 * Resonance Aura Beacons, Hearthstone-style On-Map Badges, 1:1 Bump Lunge Choreography,
 * and 1-Second `previewClash` Tactical Hover Data).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesScene = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesScene = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var TILE_SIZE = 64;
  var activeGame = null;
  var activeWorldScene = null;
  var sceneCallbacks = {
    onReady: null,
    onTileClick: null,
    onCityClick: null,
    onTargetPowerClick: null,
    onTileHover: null,
    onTileLongPress: null,
    onTileOut: null
  };

  function getTypes() {
    if (root && root.OtherHeroesTypes) return root.OtherHeroesTypes;
    if (typeof require === 'function') {
      try {
        return require('./types.js');
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  function getAudio() {
    if (root && root.OtherHeroesAudio) return root.OtherHeroesAudio;
    return null;
  }

  function getAssetBundle() {
    if (root && root.SnowmanAssetBundle) return root.SnowmanAssetBundle;
    if (typeof window !== 'undefined' && window.SnowmanAssetBundle) return window.SnowmanAssetBundle;
    if (typeof require === 'function') {
      try {
        return require('./assets-bundle.js');
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  // ============================================================================
  // PURE STATE QUERIES & 1-SECOND CLASH PREVIEW BUILDER
  // ============================================================================

  function getPlayerHero(state) {
    if (!state || !Array.isArray(state.heroes)) return null;
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (h && (h.isPlayer || h.id === state.playerId)) return h;
    }
    return state.heroes[0] || null;
  }

  function getHeroById(state, heroId) {
    if (!state || !heroId || !Array.isArray(state.heroes)) return null;
    for (var i = 0; i < state.heroes.length; i++) {
      if (state.heroes[i] && state.heroes[i].id === heroId) return state.heroes[i];
    }
    return null;
  }

  function getTileCell(state, x, y) {
    if (!state || !Array.isArray(state.grid)) return null;
    if (y < 0 || y >= state.grid.length) return null;
    var row = state.grid[y];
    if (!Array.isArray(row) || x < 0 || x >= row.length) return null;
    return row[x] || null;
  }

  function getTileFog(state, x, y, cell) {
    var c = cell || getTileCell(state, x, y);
    if (c && typeof c.fog === 'number') return c.fog;
    if (state && state.fogGrid && state.fogGrid[y] && typeof state.fogGrid[y][x] === 'number') {
      return state.fogGrid[y][x];
    }
    return 0;
  }

  function getTileId(cell) {
    if (!cell) return 0;
    if (typeof cell.tileId === 'number') return cell.tileId;
    if (typeof cell.type === 'number') return cell.type;
    return 0;
  }

  function getCityAt(state, x, y) {
    if (!state || !Array.isArray(state.cityStates)) return null;
    for (var i = 0; i < state.cityStates.length; i++) {
      var c = state.cityStates[i];
      if (c && c.x === x && c.y === y) return c;
    }
    return null;
  }

  function getAliveMonsterAt(state, x, y) {
    var T = getTypes();
    if (!state || !Array.isArray(state.monsters)) return null;
    for (var i = 0; i < state.monsters.length; i++) {
      var m = state.monsters[i];
      if (!m || m.alive === false || (typeof m.hp === 'number' && m.hp <= 0)) continue;
      if (T && typeof T.monsterOccupiesTile === 'function') {
        if (T.monsterOccupiesTile(m, x, y)) return m;
      } else if (m.x === x && m.y === y) {
        return m;
      }
    }
    return null;
  }

  function getAliveRivalAt(state, x, y) {
    if (!state || !Array.isArray(state.heroes)) return null;
    var player = getPlayerHero(state);
    for (var i = 0; i < state.heroes.length; i++) {
      var h = state.heroes[i];
      if (!h || !h.alive) continue;
      if (player && h.id === player.id) continue;
      if (h.x === x && h.y === y) return h;
    }
    return null;
  }

  function getUnclaimedWorldRelicAt(state, x, y) {
    if (!state || !Array.isArray(state.worldRelics)) return null;
    for (var i = 0; i < state.worldRelics.length; i++) {
      var wr = state.worldRelics[i];
      if (wr && !wr.claimed && !wr.collected && wr.x === x && wr.y === y) {
        return wr;
      }
    }
    return null;
  }

  function normalizeMonsterCombatant(m, T) {
    var safeInt = T ? T.safeInt : function (v, f) { return Number.isFinite(v) ? Math.trunc(v) : (f || 0); };
    var kw = Array.isArray(m.keywords) ? m.keywords.slice() : [];
    var hasShield = Boolean(m.shield || kw.indexOf('DIVINE_SHIELD') !== -1);
    var maxArm = Math.max(0, safeInt(m.maxArmor !== undefined ? m.maxArmor : m.armor, 0));
    var arm = Math.max(0, safeInt(m.armor !== undefined ? m.armor : maxArm, maxArm));
    var maxHp = Math.max(1, safeInt(m.maxHp !== undefined ? m.maxHp : m.hp, 10));
    var hp = Math.max(1, safeInt(m.hp, maxHp));
    return {
      atk: Math.max(1, safeInt(m.atk, 3)),
      armor: arm,
      maxArmor: maxArm,
      hp: hp,
      maxHp: maxHp,
      shield: hasShield,
      keywords: kw,
      combatRole: null,
      isHero: false
    };
  }

  function normalizeHeroCombatant(h, T) {
    var safeInt = T ? T.safeInt : function (v, f) { return Number.isFinite(v) ? Math.trunc(v) : (f || 0); };
    var kw = Array.isArray(h.keywords) ? h.keywords.slice() : [];
    if (h.tempBuff && Array.isArray(h.tempBuff.keywords)) {
      for (var i = 0; i < h.tempBuff.keywords.length; i++) {
        if (kw.indexOf(h.tempBuff.keywords[i]) === -1) kw.push(h.tempBuff.keywords[i]);
      }
    }
    var hasShield = Boolean(h.shield);
    var maxArm = Math.max(0, safeInt(h.maxArmor, 0));
    var arm = Math.max(0, safeInt(h.armor !== undefined ? h.armor : maxArm, maxArm));
    var maxHp = Math.max(1, safeInt(h.maxHp, 20));
    var hp = Math.max(0, safeInt(h.hp, maxHp));
    return {
      atk: Math.max(1, safeInt(h.atk, 4)),
      armor: arm,
      maxArmor: maxArm,
      hp: hp,
      maxHp: maxHp,
      shield: hasShield,
      keywords: kw,
      combatRole: h.combatRole || null,
      isHero: true
    };
  }

  /**
   * Builds tactical hover & 1-second clash preview data for tile `(tx, ty)`.
   */
  function buildClashTooltipData(state, tx, ty) {
    var T = getTypes();
    if (!T || !state || !T.inBounds(tx, ty, state.width, state.height)) return null;

    var cell = getTileCell(state, tx, ty);
    var fog = getTileFog(state, tx, ty, cell);
    var tileId = getTileId(cell);
    var tileMeta = T.TILE_METADATA[tileId] || T.TILE_METADATA[0];
    var player = getPlayerHero(state);
    var worldRelic = getUnclaimedWorldRelicAt(state, tx, ty);
    var rival = getAliveRivalAt(state, tx, ty);
    var monster = getAliveMonsterAt(state, tx, ty);
    var city = getCityAt(state, tx, ty);

    var result = {
      x: tx,
      y: ty,
      fog: fog,
      tileId: tileId,
      terrainName: fog === T.FOG_STATES.UNEXPLORED ? '미탐사 암흑 지대' : tileMeta.name,
      restHeal: fog === T.FOG_STATES.UNEXPLORED ? 0 : tileMeta.restHeal,
      passable: fog === T.FOG_STATES.UNEXPLORED ? true : tileMeta.passable,
      trace: fog !== T.FOG_STATES.UNEXPLORED && cell && cell.trace ? cell.trace : null,
      hasTombstone: Boolean(fog !== T.FOG_STATES.UNEXPLORED && cell && cell.hasTombstone),
      springCooldown: fog !== T.FOG_STATES.UNEXPLORED && cell && cell.springCooldown ? T.safeInt(cell.springCooldown, 0) : 0,
      worldRelic: null,
      auraRivalInFog: null,
      cityInfo: null,
      combatPreview: null
    };

    if (worldRelic) {
      var relicDef = T.SPIRIT_RELIC_BY_ID[worldRelic.relicId || worldRelic.id] || worldRelic;
      result.worldRelic = {
        name: relicDef.name || '고대 영물',
        description: relicDef.description || '',
        atk: T.safeInt(relicDef.atk, 0),
        maxArmor: T.safeInt(relicDef.maxArmor, 0),
        maxHp: T.safeInt(relicDef.maxHp, 0),
        spriteFrame: T.safeInt(relicDef.spriteFrame, T.SPRITE_FRAMES.RELIC_CROWN)
      };
    }

    if (rival && fog !== T.FOG_STATES.VISIBLE && (rival.hasRelicAura || (Array.isArray(rival.spiritRelics) && rival.spiritRelics.length >= 2))) {
      result.auraRivalInFog = {
        name: rival.fullName || rival.name,
        className: rival.className,
        relicCount: Array.isArray(rival.spiritRelics) ? rival.spiritRelics.length : 2
      };
    }

    if (city && (fog !== T.FOG_STATES.UNEXPLORED || city.suzerainId)) {
      var suzHero = city.suzerainId ? getHeroById(state, city.suzerainId) : null;
      var myFavor = player && city.favorByHero ? T.safeInt(city.favorByHero[player.id], 0) : 0;
      result.cityInfo = {
        id: city.id,
        name: city.name,
        type: city.type,
        bannerColor: city.bannerColor || '#d4af37',
        isRuined: Boolean(city.isRuined),
        ruinedTurnsLeft: T.safeInt(city.ruinedTurnsLeft, 0),
        suzerainName: suzHero ? suzHero.name : null,
        myFavor: myFavor,
        bonusDesc: city.suzerainBonus ? city.suzerainBonus.description : ''
      };
    }

    // 1-Second Combat Preview for visible AI Rival or Monster/Dragon (Hidden Boss always previewable!)
    var canPreviewHiddenBoss = Boolean(!rival && monster && monster.category === 'HIDDEN_BOSS');
    if (player && player.alive && (fog === T.FOG_STATES.VISIBLE || canPreviewHiddenBoss) && (rival || monster)) {
      var pCombatant = normalizeHeroCombatant(player, T);
      var targetCombatant = rival ? normalizeHeroCombatant(rival, T) : normalizeMonsterCombatant(monster, T);
      var assistHero = null;
      if (player.coalitionPact && player.coalitionPact.turnsLeft > 0) {
        var pact = player.coalitionPact;
        var matchesPact = (pact.targetType === 'HERO' && rival && rival.id === pact.targetId) ||
          (pact.targetType === 'RAID' && monster && monster.category === 'CENTRAL_RAID');
        if (matchesPact) {
          var pPartner = getHeroById(state, pact.partnerId);
          var tEntity = rival || monster;
          var aRange = (T.COALITION_CONFIG && T.COALITION_CONFIG.assistRangeTiles) || 3;
          if (pPartner && pPartner.alive && T.chebyshevDistToEntity(pPartner.x, pPartner.y, tEntity) <= aRange) {
            assistHero = normalizeHeroCombatant(pPartner, T);
          }
        }
      }
      var clash = T.previewClash(pCombatant, targetCombatant, { assistHero: assistHero });
      var affinity = rival ? T.getAffinityAdvantage(player.combatRole, rival.combatRole) : { hasAdvantage: false, isDisadvantaged: false, bonusAtk: 0, ignoreArmor: 0 };

      // Estimate rounds to kill
      var dmgPerTurn = Math.max(1, targetCombatant.hp - clash.defenderAfter.hp);
      var estTurns = clash.defenderAfter.died ? 1 : Math.min(9, 1 + Math.ceil(clash.defenderAfter.hp / dmgPerTurn));

      var lootHint = '';
      if (rival) {
        var gCount = Array.isArray(rival.equipments) ? rival.equipments.length : 0;
        var rCount = Array.isArray(rival.spiritRelics) ? rival.spiritRelics.length : 0;
        var stealGold = Math.floor(T.safeInt(rival.gold, 0) * 0.5);
        var bounty = T.safeInt(rival.notoriety, 0);
        lootHint = '장비 ' + gCount + '종 100% 흡수 · 영물 ' + rCount + '개(50% 강탈/50% 증발) · +' + stealGold + 'G' + (bounty > 0 ? ' + 현상금 ' + bounty + 'G' : '');
      } else if (monster) {
        var isRaid = monster.category === 'CENTRAL_RAID';
        var isHiddenVamp = monster.category === 'HIDDEN_BOSS';
        var isBoss = monster.category === 'WORLD_BOSS' || monster.spriteFrame === T.SPRITE_FRAMES.MONSTER_DRAGON;
        lootHint = '+' + T.safeInt(monster.goldReward, 20) + 'G · +' + T.safeInt(monster.xpReward, 20) + 'XP' +
          (isHiddenVamp
            ? ' · 🩸 영구 ⚔️+10 ❤️+25 · +1,000점! ⚠️ 초고난도 히든 챌린지: 펜타곤·다수 영물·용신 버프 없이는 즉사 위험!'
            : (isRaid ? ' · 🔥 막타 시 22턴 용신의 화신 각성!' : (isBoss ? ' · 고급장비 확정 + 👑 보스 수호 영물 획득!' : ' · 장비 드랍 ' + Math.round((monster.gearDropChance || 0) * 100) + '%')));
      }
      if (clash.assistStrike) {
        lootHint = '🤝 연합 협공(+지원타 ' + (clash.assistStrike.hpDamage + clash.assistStrike.armorDamage) + ') · ' + lootHint;
      }

      result.combatPreview = {
        isRival: Boolean(rival),
        targetId: rival ? rival.id : monster.id,
        targetName: rival ? (rival.fullName || rival.name) : monster.name,
        targetClass: rival ? rival.className : (monster.category === 'HIDDEN_BOSS' ? '혈월의 진조 (히든 보스)' : (monster.category === 'CENTRAL_RAID' ? '중앙 재앙 레이드' : (monster.category === 'WORLD_BOSS' ? '고대 월드보스' : '야생 몬스터'))),
        targetLevel: rival ? T.safeInt(rival.level, 1) : T.safeInt(monster.tier, 1),
        spriteFrame: T.safeInt(rival ? rival.spriteFrame : monster.spriteFrame, 8),
        playerRoleLabel: T.COMBAT_ROLE_LABELS[player.combatRole] || '',
        targetRoleLabel: rival ? (T.COMBAT_ROLE_LABELS[rival.combatRole] || '') : '몬스터',
        hasAdvantage: affinity.hasAdvantage,
        isDisadvantaged: affinity.isDisadvantaged,
        playerStats: pCombatant,
        targetStats: targetCombatant,
        clash: clash,
        assistStrike: clash.assistStrike || null,
        estTurns: estTurns,
        truceTurns: rival && player.truces ? T.safeInt(player.truces[rival.id], 0) : 0,
        lootHint: lootHint
      };
    }

    return result;
  }

  /**
   * 4-directional BFS to find the immediate cardinal step `(dx, dy)` toward `(targetX, targetY)`.
   */
  function findNextStepBfs(state, startX, startY, targetX, targetY) {
    var T = getTypes();
    if (!T || !state) return null;
    if (startX === targetX && startY === targetY) return null;

    var w = T.safeInt(state.width, 36);
    var h = T.safeInt(state.height, 36);
    if (!T.inBounds(targetX, targetY, w, h)) return null;

    // Direct cardinal neighbor shortcut
    if (T.manhattanDist(startX, startY, targetX, targetY) === 1) {
      var ddx = targetX - startX;
      var ddy = targetY - startY;
      var destCell = getTileCell(state, targetX, targetY);
      var destFog = getTileFog(state, targetX, targetY, destCell);
      var destTileId = getTileId(destCell);
      if (destFog === T.FOG_STATES.UNEXPLORED || T.isTilePassable(destTileId) || getAliveMonsterAt(state, targetX, targetY) || getAliveRivalAt(state, targetX, targetY)) {
        return { dx: ddx, dy: ddy, nextX: targetX, nextY: targetY };
      }
      return null;
    }

    var visited = new Uint8Array(w * h);
    var firstStepIdx = new Int16Array(w * h);
    for (var i = 0; i < firstStepIdx.length; i++) firstStepIdx[i] = -1;

    var queueX = [];
    var queueY = [];
    var startIdx = startY * w + startX;
    visited[startIdx] = 1;

    var dirs = T.CARDINAL_DIRS;
    for (var d = 0; d < dirs.length; d++) {
      var nx = startX + dirs[d].dx;
      var ny = startY + dirs[d].dy;
      if (!T.inBounds(nx, ny, w, h)) continue;
      var cell = getTileCell(state, nx, ny);
      var fog = getTileFog(state, nx, ny, cell);
      var tileId = getTileId(cell);

      var isDest = nx === targetX && ny === targetY;
      var passable = fog === T.FOG_STATES.UNEXPLORED || T.isTilePassable(tileId);
      if (!passable && !isDest) continue;

      // Avoid stepping accidentally into an adjacent visible monster/rival when pathing to a distant tile
      if (!isDest && fog === T.FOG_STATES.VISIBLE) {
        if (getAliveMonsterAt(state, nx, ny) || getAliveRivalAt(state, nx, ny)) continue;
      }

      var nIdx = ny * w + nx;
      visited[nIdx] = 1;
      firstStepIdx[nIdx] = d;
      if (isDest) {
        return { dx: dirs[d].dx, dy: dirs[d].dy, nextX: nx, nextY: ny };
      }
      queueX.push(nx);
      queueY.push(ny);
    }

    var head = 0;
    while (head < queueX.length) {
      var cx = queueX[head];
      var cy = queueY[head];
      head++;
      var cIdx = cy * w + cx;
      var rootDirIdx = firstStepIdx[cIdx];

      for (var k = 0; k < dirs.length; k++) {
        var tx = cx + dirs[k].dx;
        var ty = cy + dirs[k].dy;
        if (!T.inBounds(tx, ty, w, h)) continue;
        var tIdx = ty * w + tx;
        if (visited[tIdx]) continue;

        var tCell = getTileCell(state, tx, ty);
        var tFog = getTileFog(state, tx, ty, tCell);
        var tId = getTileId(tCell);
        var reached = tx === targetX && ty === targetY;
        var canWalk = tFog === T.FOG_STATES.UNEXPLORED || T.isTilePassable(tId);
        if (!canWalk && !reached) continue;

        if (!reached && tFog === T.FOG_STATES.VISIBLE) {
          if (getAliveMonsterAt(state, tx, ty) || getAliveRivalAt(state, tx, ty)) continue;
        }

        visited[tIdx] = 1;
        firstStepIdx[tIdx] = rootDirIdx;
        if (reached) {
          var chosen = dirs[rootDirIdx];
          return { dx: chosen.dx, dy: chosen.dy, nextX: startX + chosen.dx, nextY: startY + chosen.dy };
        }
        queueX.push(tx);
        queueY.push(ty);
      }
    }

    return null;
  }

  // ============================================================================
  // PHASER 3 `BootScene` & `WorldScene` DEFINITIONS
  // ============================================================================

  var BootScene = null;
  var WorldScene = null;

  if (typeof Phaser !== 'undefined' && Phaser.Scene) {
    BootScene = class BootScene extends Phaser.Scene {
      constructor() {
        super({ key: 'BootScene' });
      }

      create() {
        var scene = this;
        var bundle = getAssetBundle();
        if (!bundle || !bundle.PNG_TEXTURES || !bundle.PNG_TEXTURES.tileset_clean || !bundle.PNG_TEXTURES.spritesheet_clean) {
          console.error('[BootScene] Missing SnowmanAssetBundle PNG_TEXTURES.');
          return;
        }

        if (scene.textures.exists('tileset_clean') && scene.textures.exists('spritesheet_clean')) {
          scene.scene.start('WorldScene');
          return;
        }

        var tileImg = new Image();
        tileImg.onload = function () {
          if (!scene.textures.exists('tileset_clean')) {
            scene.textures.addSpriteSheet('tileset_clean', tileImg, {
              frameWidth: bundle.TILESET_CONFIG ? bundle.TILESET_CONFIG.frameWidth : 64,
              frameHeight: bundle.TILESET_CONFIG ? bundle.TILESET_CONFIG.frameHeight : 64
            });
          }
          var spriteImg = new Image();
          spriteImg.onload = function () {
            if (!scene.textures.exists('spritesheet_clean')) {
              scene.textures.addSpriteSheet('spritesheet_clean', spriteImg, {
                frameWidth: bundle.SPRITE_CONFIG ? bundle.SPRITE_CONFIG.frameWidth : 96,
                frameHeight: bundle.SPRITE_CONFIG ? bundle.SPRITE_CONFIG.frameHeight : 96
              });
            }
            scene.scene.start('WorldScene');
          };
          spriteImg.src = bundle.PNG_TEXTURES.spritesheet_clean.dataUri;
        };
        tileImg.src = bundle.PNG_TEXTURES.tileset_clean.dataUri;
      }
    };

    WorldScene = class WorldScene extends Phaser.Scene {
      constructor() {
        super({ key: 'WorldScene' });
        this.mapWidth = 36;
        this.mapHeight = 36;
        this.tileImages = [];
        this.fogOverlays = [];
        this.tombstonePool = [];
        this.tracePipPool = [];
        this.cityBannerMap = {};
        this.unitViewMap = {};
        this.relicBeaconMap = {};
        this.auraBeaconMap = {};
        this.dragonSoulFxMap = {};
        this.hiddenBossFx = null;
        this.powerRangeMarkers = [];
        this.currentState = null;
        this.prevEntityPositions = {};
        this.lastAnimatedCombatKey = null;
        this.lastAnimatedBahamutSlainTurn = -1;
        this.lastAnimatedHiddenBossSpawnTurn = -1;
        this.lastAnimatedHiddenBossSlainTurn = -1;
        this.activeTerminalSequence = null;
        this.targetingHeroPower = false;
        this.hoveredTile = { x: -1, y: -1 };
        this.dragState = { down: false, moved: false, startX: 0, startY: 0, camX: 0, camY: 0, longPressFired: false };
        this.pinchState = { active: false, startDist: 0, startZoom: 1 };
        this.longPressTimer = null;
        this.pulsePhase = 0;
        this.initialCameraCentered = false;
      }

      create() {
        activeWorldScene = this;
        var worldPxW = this.mapWidth * TILE_SIZE;
        var worldPxH = this.mapHeight * TILE_SIZE;
        var vpW = typeof document !== 'undefined' && document.documentElement && document.documentElement.clientWidth
          ? document.documentElement.clientWidth
          : (typeof window !== 'undefined' ? window.innerWidth : 1280);
        var isCompactScreen = vpW <= 640;

        this.input.addPointer(2);
        this.cameras.main.setBackgroundColor('#0c0a14');
        this.cameras.main.setBounds(-TILE_SIZE * 2, -TILE_SIZE * 2, worldPxW + TILE_SIZE * 4, worldPxH + TILE_SIZE * 4);
        this.cameras.main.setZoom(isCompactScreen ? 0.78 : 0.95);
        this.cameras.main.roundPixels = true;

        this.buildTerrainGrid();

        // Hover cursor highlight frame
        this.hoverCursor = this.add.rectangle(0, 0, TILE_SIZE - 2, TILE_SIZE - 2);
        this.hoverCursor.setStrokeStyle(2.5, 0xf3d26b, 0.95);
        this.hoverCursor.isFilled = false;
        this.hoverCursor.setDepth(32);
        this.hoverCursor.setVisible(false);

        // Player subtle beacon ring
        this.playerFootRing = this.add.circle(0, 0, 26);
        this.playerFootRing.setStrokeStyle(3, 0x52f2a8, 0.92);
        this.playerFootRing.isFilled = false;
        this.playerFootRing.setDepth(19);
        this.playerFootRing.setVisible(false);

        // Auto-move / Auto-combat Lock-on Marker (Zero fillRect!)
        this.autoTargetRing = this.add.circle(0, 0, 29);
        this.autoTargetRing.setStrokeStyle(2.8, 0xfacc15, 0.95);
        this.autoTargetRing.isFilled = false;
        var atTagBg = this.add.rectangle(0, -36, 86, 15, 0x161224, 0.92);
        atTagBg.setStrokeStyle(1.2, 0xfacc15, 0.95);
        var atTagTxt = this.add.text(0, -36, '🎯 자동이동', {
          fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
          fontSize: '9px',
          fontStyle: 'bold',
          color: '#fef08a'
        }).setOrigin(0.5, 0.5);
        this.autoTargetMarker = this.add.container(0, 0, [this.autoTargetRing, atTagBg, atTagTxt]);
        this.autoTargetMarker.setDepth(31);
        this.autoTargetMarker.setVisible(false);
        this.autoTargetTagBg = atTagBg;
        this.autoTargetTagTxt = atTagTxt;

        this.raidTelegraphPool = [];
        this.lastAnimatedRaidEventTurn = -1;
        this.lastAnimatedBahamutSlainTurn = -1;
        this.lastAnimatedHiddenBossSpawnTurn = -1;
        this.lastAnimatedHiddenBossSlainTurn = -1;
        this.dragonSoulFxMap = {};
        this.hiddenBossFx = null;
        // Centered on the 2x2 Central Raid Throne `(17..18, 17..18)` -> pixel `(18 * TILE_SIZE, 18 * TILE_SIZE)`
        this.raidWarningRing = this.add.circle(18 * TILE_SIZE, 18 * TILE_SIZE, 112);
        this.raidWarningRing.setStrokeStyle(3.6, 0xef4444, 0.8);
        this.raidWarningRing.isFilled = false;
        this.raidWarningRing.setDepth(17);
        this.raidWarningRing.setVisible(false);

        this.raidThroneFrame = this.add.rectangle(18 * TILE_SIZE, 18 * TILE_SIZE, TILE_SIZE * 2 - 4, TILE_SIZE * 2 - 4, 0x450a0a, 0.24);
        this.raidThroneFrame.setStrokeStyle(3, 0xdc2626, 0.88);
        this.raidThroneFrame.setDepth(17);
        this.raidThroneFrame.setVisible(false);

        this.bindPointerControls();

        // Gentle pulse timer for Spirit Relics, Shield rings & Aura beacons
        var self = this;
        this.time.addEvent({
          delay: 50,
          loop: true,
          callback: function () {
            self.pulsePhase += 0.12;
            self.updatePulseAnimations();
          }
        });

        if (typeof sceneCallbacks.onReady === 'function') {
          sceneCallbacks.onReady(this);
        }
      }

      buildTerrainGrid() {
        this.tileImages = [];
        this.fogOverlays = [];

        for (var y = 0; y < this.mapHeight; y++) {
          var imgRow = [];
          var fogRow = [];
          for (var x = 0; x < this.mapWidth; x++) {
            var cx = x * TILE_SIZE + TILE_SIZE * 0.5;
            var cy = y * TILE_SIZE + TILE_SIZE * 0.5;

            var tileImg = this.add.image(cx, cy, 'tileset_clean', 0);
            tileImg.setDisplaySize(TILE_SIZE, TILE_SIZE);
            tileImg.setDepth(1);
            imgRow.push(tileImg);

            var shroud = this.add.rectangle(cx, cy, TILE_SIZE, TILE_SIZE, 0x0b0914, 0.92);
            shroud.setDepth(16);
            fogRow.push(shroud);
          }
          this.tileImages.push(imgRow);
          this.fogOverlays.push(fogRow);
        }
      }

      clearLongPressTimer() {
        if (this.longPressTimer) {
          clearTimeout(this.longPressTimer);
          this.longPressTimer = null;
        }
      }

      adjustZoom(delta) {
        var cam = this.cameras.main;
        if (!cam) return 1;
        var nextZoom = Math.max(0.48, Math.min(1.85, cam.zoom + delta));
        cam.setZoom(nextZoom);
        return nextZoom;
      }

      isTouchLikePointer(pointer) {
        return Boolean(
          (pointer && pointer.wasTouch) ||
          (pointer && pointer.event && pointer.event.pointerType === 'touch') ||
          (typeof window !== 'undefined' && window.matchMedia && (
            window.matchMedia('(pointer: coarse)').matches ||
            window.matchMedia('(hover: none)').matches
          ))
        );
      }

      bindPointerControls() {
        var self = this;
        var cam = this.cameras.main;

        this.input.on('pointerdown', function (pointer) {
          var p1 = self.input.pointer1;
          var p2 = self.input.pointer2;

          if (p1 && p2 && p1.isDown && p2.isDown) {
            self.clearLongPressTimer();
            self.pinchState.active = true;
            self.pinchState.startDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            self.pinchState.startZoom = cam.zoom;
            self.dragState.moved = true;
            return;
          }

          self.pinchState.active = false;
          self.dragState.down = true;
          self.dragState.moved = false;
          self.dragState.longPressFired = false;
          self.dragState.startX = pointer.x;
          self.dragState.startY = pointer.y;
          self.dragState.camX = cam.scrollX;
          self.dragState.camY = cam.scrollY;

          self.clearLongPressTimer();
          var isTouchLike = self.isTouchLikePointer(pointer);
          if (isTouchLike) {
            // Touch tap / drag should immediately clear any open tooltip or hover card!
            if (typeof sceneCallbacks.onTileOut === 'function') {
              sceneCallbacks.onTileOut();
            }
            self.longPressTimer = setTimeout(function () {
              self.longPressTimer = null;
              if (!self.dragState.down || self.dragState.moved || self.pinchState.active) return;
              var wp = cam.getWorldPoint(pointer.x, pointer.y);
              var lgx = Math.floor(wp.x / TILE_SIZE);
              var lgy = Math.floor(wp.y / TILE_SIZE);
              if (lgx < 0 || lgx >= self.mapWidth || lgy < 0 || lgy >= self.mapHeight) return;
              self.dragState.longPressFired = true;
              self.hoverCursor.setPosition(lgx * TILE_SIZE + TILE_SIZE * 0.5, lgy * TILE_SIZE + TILE_SIZE * 0.5);
              self.hoverCursor.setVisible(true);
              if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
                try { navigator.vibrate(14); } catch (e) { /* ignore */ }
              }
              if (self.currentState && typeof sceneCallbacks.onTileLongPress === 'function') {
                var tipData = buildClashTooltipData(self.currentState, lgx, lgy);
                var domEvt = pointer.event || {};
                var clientX = typeof domEvt.clientX === 'number' ? domEvt.clientX : pointer.x;
                var clientY = typeof domEvt.clientY === 'number' ? domEvt.clientY : pointer.y;
                sceneCallbacks.onTileLongPress(tipData, clientX, clientY);
              }
            }, 380);
          }
        });

        this.input.on('pointermove', function (pointer) {
          var p1 = self.input.pointer1;
          var p2 = self.input.pointer2;

          if (p1 && p2 && p1.isDown && p2.isDown) {
            self.clearLongPressTimer();
            var curDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            if (!self.pinchState.active || self.pinchState.startDist < 12) {
              self.pinchState.active = true;
              self.pinchState.startDist = Math.max(12, curDist);
              self.pinchState.startZoom = cam.zoom;
            } else {
              var midX = (p1.x + p2.x) * 0.5;
              var midY = (p1.y + p2.y) * 0.5;
              var beforeWorld = cam.getWorldPoint(midX, midY);
              var ratio = curDist / self.pinchState.startDist;
              var targetZoom = Math.max(0.48, Math.min(1.85, self.pinchState.startZoom * ratio));
              cam.setZoom(targetZoom);
              var afterWorld = cam.getWorldPoint(midX, midY);
              cam.scrollX += beforeWorld.x - afterWorld.x;
              cam.scrollY += beforeWorld.y - afterWorld.y;
            }
            self.dragState.moved = true;
            return;
          }

          if (self.pinchState.active) {
            return;
          }

          var isTouchPointer = self.isTouchLikePointer(pointer);

          if (self.dragState.down && pointer.isDown) {
            var dx = pointer.x - self.dragState.startX;
            var dy = pointer.y - self.dragState.startY;
            var dragThreshold = isTouchPointer ? 11 : 7;
            if (Math.abs(dx) > dragThreshold || Math.abs(dy) > dragThreshold) {
              self.dragState.moved = true;
              self.clearLongPressTimer();
            }
            if (self.dragState.moved) {
              cam.scrollX = self.dragState.camX - dx / cam.zoom;
              cam.scrollY = self.dragState.camY - dy / cam.zoom;
              return;
            }
          }

          if (isTouchPointer) {
            return;
          }

          var worldPt = cam.getWorldPoint(pointer.x, pointer.y);
          var gx = Math.floor(worldPt.x / TILE_SIZE);
          var gy = Math.floor(worldPt.y / TILE_SIZE);

          if (gx >= 0 && gx < self.mapWidth && gy >= 0 && gy < self.mapHeight) {
            self.hoveredTile.x = gx;
            self.hoveredTile.y = gy;
            self.hoverCursor.setPosition(gx * TILE_SIZE + TILE_SIZE * 0.5, gy * TILE_SIZE + TILE_SIZE * 0.5);
            self.hoverCursor.setVisible(true);

            if (self.currentState && typeof sceneCallbacks.onTileHover === 'function') {
              var tipData = buildClashTooltipData(self.currentState, gx, gy);
              var domEvt = pointer.event || {};
              var clientX = typeof domEvt.clientX === 'number' ? domEvt.clientX : pointer.x;
              var clientY = typeof domEvt.clientY === 'number' ? domEvt.clientY : pointer.y;
              sceneCallbacks.onTileHover(tipData, clientX, clientY);
            }
          } else {
            self.hoverCursor.setVisible(false);
            if (typeof sceneCallbacks.onTileOut === 'function') {
              sceneCallbacks.onTileOut();
            }
          }
        });

        this.input.on('pointerup', function (pointer) {
          self.clearLongPressTimer();
          var p1 = self.input.pointer1;
          var p2 = self.input.pointer2;

          if (self.pinchState.active) {
            if ((!p1 || !p1.isDown) && (!p2 || !p2.isDown)) {
              self.pinchState.active = false;
              self.dragState.down = false;
              self.dragState.moved = false;
            }
            return;
          }

          var wasDragged = self.dragState.moved;
          var wasLongPress = self.dragState.longPressFired;
          self.dragState.down = false;
          self.dragState.moved = false;
          self.dragState.longPressFired = false;
          if (wasDragged || wasLongPress) return;
          if (pointer.button && pointer.button !== 0) return;

          var worldPt = cam.getWorldPoint(pointer.x, pointer.y);
          var gx = Math.floor(worldPt.x / TILE_SIZE);
          var gy = Math.floor(worldPt.y / TILE_SIZE);
          if (gx < 0 || gx >= self.mapWidth || gy < 0 || gy >= self.mapHeight) return;

          if (self.targetingHeroPower) {
            if (typeof sceneCallbacks.onTargetPowerClick === 'function') {
              sceneCallbacks.onTargetPowerClick(gx, gy);
            }
            return;
          }

          if (typeof sceneCallbacks.onTileClick === 'function') {
            sceneCallbacks.onTileClick(gx, gy);
          }
        });

        this.input.on('pointerupoutside', function () {
          self.clearLongPressTimer();
          self.pinchState.active = false;
          self.dragState.down = false;
          self.dragState.moved = false;
          self.dragState.longPressFired = false;
        });

        this.input.on('wheel', function (pointer, gameObjects, deltaX, deltaY) {
          var nextZoom = cam.zoom - deltaY * 0.0009;
          nextZoom = Math.max(0.48, Math.min(1.85, nextZoom));
          cam.setZoom(nextZoom);
        });

        this.input.on('gameout', function () {
          self.clearLongPressTimer();
          self.hoverCursor.setVisible(false);
          if (typeof sceneCallbacks.onTileOut === 'function') {
            sceneCallbacks.onTileOut();
          }
        });
      }

      setTargetingMode(enabled) {
        this.targetingHeroPower = Boolean(enabled);
        this.renderPowerRangeOverlay();
      }

      setAutoTargetMarker(gx, gy, isCombat, labelText) {
        if (!this.autoTargetMarker) return;
        if (typeof gx !== 'number' || typeof gy !== 'number' || gx < 0 || gy < 0) {
          this.autoTargetMarker.setVisible(false);
          return;
        }
        var strokeCol = isCombat ? 0xf87171 : 0xfacc15;
        this.autoTargetRing.setStrokeStyle(2.8, strokeCol, 0.96);
        this.autoTargetTagBg.setStrokeStyle(1.2, strokeCol, 0.96);
        var txt = (isCombat ? '⚔️ 교전추적: ' : '🎯 자동이동: ') + (labelText || '').slice(0, 8);
        this.autoTargetTagTxt.setText(txt);
        this.autoTargetTagTxt.setColor(isCombat ? '#fecaca' : '#fef08a');
        this.autoTargetTagBg.setSize(Math.max(76, this.autoTargetTagTxt.width + 12), 15);
        this.autoTargetMarker.setPosition(gx * TILE_SIZE + TILE_SIZE * 0.5, gy * TILE_SIZE + TILE_SIZE * 0.5);
        this.autoTargetMarker.setVisible(true);
      }

      renderPowerRangeOverlay() {
        for (var i = 0; i < this.powerRangeMarkers.length; i++) {
          this.powerRangeMarkers[i].destroy();
        }
        this.powerRangeMarkers = [];

        if (!this.targetingHeroPower || !this.currentState) return;
        var T = getTypes();
        var player = getPlayerHero(this.currentState);
        if (!T || !player || !player.alive) return;

        var range = (player.heroPower && player.heroPower.range) || 4;
        for (var dy = -range; dy <= range; dy++) {
          for (var dx = -range; dx <= range; dx++) {
            var gx = player.x + dx;
            var gy = player.y + dy;
            if (!T.inBounds(gx, gy, this.mapWidth, this.mapHeight)) continue;
            if (T.manhattanDist(player.x, player.y, gx, gy) > range && T.chebyshevDist(player.x, player.y, gx, gy) > range) continue;
            var cell = getTileCell(this.currentState, gx, gy);
            if (getTileFog(this.currentState, gx, gy, cell) !== T.FOG_STATES.VISIBLE) continue;

            var cx = gx * TILE_SIZE + TILE_SIZE * 0.5;
            var cy = gy * TILE_SIZE + TILE_SIZE * 0.5;
            var hasTarget = Boolean(getAliveMonsterAt(this.currentState, gx, gy) || getAliveRivalAt(this.currentState, gx, gy));
            var marker = this.add.rectangle(
              cx,
              cy,
              TILE_SIZE - 4,
              TILE_SIZE - 4,
              hasTarget ? 0x5aa9e6 : 0x3b82f6,
              hasTarget ? 0.28 : 0.08
            );
            marker.setStrokeStyle(hasTarget ? 2.5 : 1, hasTarget ? 0x7dd3fc : 0x5aa9e6, hasTarget ? 0.95 : 0.45);
            marker.setDepth(21);
            this.powerRangeMarkers.push(marker);
          }
        }
      }

      centerOnTile(gx, gy, smooth) {
        var wx = gx * TILE_SIZE + TILE_SIZE * 0.5;
        var wy = gy * TILE_SIZE + TILE_SIZE * 0.5;
        if (smooth) {
          this.cameras.main.pan(wx, wy, 220, 'Sine.easeOut', true);
        } else {
          this.cameras.main.centerOn(wx, wy);
        }
      }

      centerOnPlayer(smooth) {
        if (!this.currentState) return;
        var player = getPlayerHero(this.currentState);
        if (player) {
          this.centerOnTile(player.x, player.y, smooth);
        }
      }

      /**
       * Synchronizes the entire 36x36 Continent Scene with immutable `state`.
       */
      syncState(state, options) {
        var T = getTypes();
        if (!T || !state) return;
        var opts = options || {};
        var prevPositions = this.prevEntityPositions || {};
        this.currentState = state;

        var player = getPlayerHero(state);

        // 1. Terrain & 3-Stage Fog of War
        var tombIdx = 0;
        var traceIdx = 0;

        for (var y = 0; y < this.mapHeight; y++) {
          for (var x = 0; x < this.mapWidth; x++) {
            var cell = getTileCell(state, x, y);
            var tileId = getTileId(cell);
            var fog = getTileFog(state, x, y, cell);
            var img = this.tileImages[y][x];
            var shroud = this.fogOverlays[y][x];

            var safeFrame = T.clamp(tileId, 0, 15);
            img.setFrame(safeFrame);

            var worldRelicHere = getUnclaimedWorldRelicAt(state, x, y);

            if (fog === T.FOG_STATES.VISIBLE) {
              img.clearTint();
              shroud.setAlpha(0);
            } else if (fog === T.FOG_STATES.EXPLORED) {
              img.setTint(0x6e6a82);
              shroud.setAlpha(0.32);
            } else {
              img.setTint(0x171426);
              shroud.setAlpha(worldRelicHere ? 0.52 : 0.92);
            }

            // Tombstone (`BOUNTY_SKULL` frame 14)
            if (cell && cell.hasTombstone && fog !== T.FOG_STATES.UNEXPLORED) {
              var tombSprite = this.getOrCreateTombstone(tombIdx++);
              tombSprite.setPosition(x * TILE_SIZE + TILE_SIZE * 0.5, y * TILE_SIZE + TILE_SIZE * 0.5 + 2);
              tombSprite.setAlpha(fog === T.FOG_STATES.VISIBLE ? 0.95 : 0.62);
              tombSprite.setVisible(true);
            }

            // Field Trace indicator pip
            if (cell && cell.trace && fog !== T.FOG_STATES.UNEXPLORED) {
              var tracePip = this.getOrCreateTracePip(traceIdx++);
              tracePip.setPosition(x * TILE_SIZE + 12, y * TILE_SIZE + 12);
              tracePip.setAlpha(fog === T.FOG_STATES.VISIBLE ? 0.95 : 0.58);
              tracePip.setVisible(true);
            }
          }
        }

        for (var ti = tombIdx; ti < this.tombstonePool.length; ti++) {
          this.tombstonePool[ti].setVisible(false);
        }
        for (var pi = traceIdx; pi < this.tracePipPool.length; pi++) {
          this.tracePipPool[pi].setVisible(false);
        }

        // 2. City-States Banners
        this.syncCityBanners(state, player, T);

        // 3. Global Spirit Relic Hotspots (`state.worldRelics`) — always visible even in fog!
        this.syncWorldRelicBeacons(state, T);

        // 4. Relic Resonance Aura Rivals (`hasRelicAura === true`) in Fog
        this.syncRelicAuraBeacons(state, T);

        // 4b. Central Raid Warning & Telegraph Overlays
        this.syncCentralRaidOverlays(state, T);

        // 5. Units (Player, Visible AI Rivals, Visible Monsters & Dragons) + Hearthstone Badges
        this.syncUnits(state, player, T);

        // 5b. Continuous Dragon Soul Avatar Aura FX for visible heroes / player
        this.syncDragonSoulAuras(state, player, T);

        // 5c. Hidden Boss Blood-Moon Aura & Slain Sequence
        this.syncHiddenBossVisuals(state, T);

        // 6. Camera follow & Combat Bump Choreography
        if (player) {
          if (!this.initialCameraCentered || opts.forceCenter) {
            this.initialCameraCentered = true;
            this.centerOnTile(player.x, player.y, false);
          } else if (opts.panToPlayer && player.alive) {
            var cam = this.cameras.main;
            var px = player.x * TILE_SIZE + TILE_SIZE * 0.5;
            var py = player.y * TILE_SIZE + TILE_SIZE * 0.5;
            var view = cam.worldView;
            var margin = TILE_SIZE * 2.5;
            if (px < view.x + margin || px > view.right - margin || py < view.y + margin || py > view.bottom - margin) {
              this.centerOnTile(player.x, player.y, true);
            }
          }
        }

        if (state.lastCombatResult) {
          var cr = state.lastCombatResult;
          var combatSig = [
            state.turn,
            cr.attackerId || cr.attackerName || '',
            cr.defenderId || cr.defenderName || '',
            cr.attackerAfter ? cr.attackerAfter.hp : '',
            cr.defenderAfter ? cr.defenderAfter.hp : ''
          ].join(':');
          if (combatSig !== this.lastAnimatedCombatKey && !opts.skipCombatAnim) {
            this.lastAnimatedCombatKey = combatSig;
            if (opts.terminalCombat) {
              this.playTerminalCombatSequence(opts.terminalCombat, opts.onTerminalComplete, T, prevPositions);
            } else {
              this.playCombatSequence(cr, prevPositions, state, T);
            }
          }
        }

        // Snapshot positions for next turn's bump animation
        this.snapshotEntityPositions(state);
        this.renderPowerRangeOverlay();
      }

      getOrCreateTombstone(index) {
        while (this.tombstonePool.length <= index) {
          var sp = this.add.image(0, 0, 'spritesheet_clean', 14);
          sp.setDisplaySize(44, 44);
          sp.setDepth(14);
          this.tombstonePool.push(sp);
        }
        return this.tombstonePool[index];
      }

      getOrCreateTracePip(index) {
        while (this.tracePipPool.length <= index) {
          var pip = this.add.text(0, 0, '📜', {
            fontSize: '13px',
            fontFamily: 'sans-serif'
          });
          pip.setOrigin(0.5, 0.5);
          pip.setDepth(15);
          this.tracePipPool.push(pip);
        }
        return this.tracePipPool[index];
      }

      syncCityBanners(state, player, T) {
        var seen = {};
        var cities = Array.isArray(state.cityStates) ? state.cityStates : [];

        for (var i = 0; i < cities.length; i++) {
          var city = cities[i];
          if (!city) continue;
          seen[city.id] = true;

          var cell = getTileCell(state, city.x, city.y);
          var fog = getTileFog(state, city.x, city.y, cell);
          var suzHeroForThreat = city.suzerainId ? getHeroById(state, city.suzerainId) : null;
          var isDiploThreatCity = Boolean(
            suzHeroForThreat &&
            suzHeroForThreat.alive &&
            !suzHeroForThreat.isPlayer &&
            (T.safeInt(suzHeroForThreat.suzerainCount, 0) >= 2 || T.safeInt(suzHeroForThreat.coronationTurns, 0) > 0)
          );
          var entry = this.cityBannerMap[city.id];

          if (!entry) {
            var container = this.add.container(0, 0);
            container.setDepth(24);

            var bg = this.add.rectangle(0, 0, 112, 28, 0x120f1d, 0.90);
            var titleTxt = this.add.text(0, -6, '', {
              fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
              fontSize: '10px',
              fontStyle: 'bold',
              color: '#f8fafc'
            }).setOrigin(0.5, 0.5);
            var subTxt = this.add.text(0, 6, '', {
              fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
              fontSize: '9px',
              color: '#cbd5e1'
            }).setOrigin(0.5, 0.5);

            container.add([bg, titleTxt, subTxt]);
            entry = { container: container, bg: bg, titleTxt: titleTxt, subTxt: subTxt };
            this.cityBannerMap[city.id] = entry;
          }

          if (fog === T.FOG_STATES.UNEXPLORED && !isDiploThreatCity) {
            entry.container.setVisible(false);
            continue;
          }

          var wx = city.x * TILE_SIZE + TILE_SIZE * 0.5;
          var wy = city.y * TILE_SIZE - 10;
          entry.container.setPosition(wx, wy);
          entry.container.setVisible(true);
          entry.container.setAlpha(fog === T.FOG_STATES.VISIBLE ? 1 : (isDiploThreatCity ? 0.94 : 0.78));

          var hexStr = (city.bannerColor || '#d4af37').replace('#', '0x');
          var borderColor = Number(hexStr) || 0xd4af37;

          var shortCityName = (city.name || '').split(' ').pop() || city.name;
          if (city.isRuined) {
            entry.bg.setStrokeStyle(1.5, 0xe05252, 0.95);
            entry.titleTxt.setText('🔥 ' + shortCityName + ' [폐허]');
            entry.titleTxt.setColor('#fca5a5');
            entry.subTxt.setVisible(true);
            entry.subTxt.setText('재건 ' + T.safeInt(city.ruinedTurnsLeft, 0) + 'T');
            entry.subTxt.setColor('#f87171');
            entry.titleTxt.setPosition(0, -5);
            entry.subTxt.setPosition(0, 5);
          } else {
            var suzHero = city.suzerainId ? getHeroById(state, city.suzerainId) : null;
            var isMySuz = Boolean(player && city.suzerainId === player.id);

            var isCoronationActive = Boolean(suzHero && !isMySuz && T.safeInt(suzHero.coronationTurns, 0) > 0);
            entry.bg.setStrokeStyle(isCoronationActive ? 2.2 : 1.6, isMySuz ? 0x48c78e : (isCoronationActive ? 0xef4444 : borderColor), 0.94);
            entry.titleTxt.setText((isCoronationActive ? '🚨 ' : '') + shortCityName);
            entry.titleTxt.setColor(isCoronationActive ? '#fecaca' : '#fef08a');

            if (suzHero) {
              entry.subTxt.setVisible(true);
              entry.subTxt.setText('👑 ' + suzHero.name);
              entry.subTxt.setColor(isMySuz ? '#6ee7b7' : '#fcd34d');
              entry.titleTxt.setPosition(0, -5);
              entry.subTxt.setPosition(0, 5);
            } else {
              entry.subTxt.setVisible(false);
              entry.titleTxt.setPosition(0, 0);
            }
          }

          var reqWidth = Math.max(70, Math.max(entry.titleTxt.width, entry.subTxt.visible ? entry.subTxt.width : 0) + 14);
          entry.bg.setSize(reqWidth, (city.isRuined || suzHero) ? 24 : 18);
        }

        var keys = Object.keys(this.cityBannerMap);
        for (var k = 0; k < keys.length; k++) {
          if (!seen[keys[k]]) {
            this.cityBannerMap[keys[k]].container.setVisible(false);
          }
        }
      }

      syncWorldRelicBeacons(state, T) {
        var seen = {};
        var relics = Array.isArray(state.worldRelics) ? state.worldRelics : [];

        for (var i = 0; i < relics.length; i++) {
          var wr = relics[i];
          if (!wr || wr.claimed || wr.collected) continue;
          var key = String(wr.id || wr.relicId || (wr.x + ',' + wr.y));
          seen[key] = true;

          var relicDef = T.SPIRIT_RELIC_BY_ID[wr.relicId || wr.id] || wr;
          var frame = T.clamp(relicDef.spriteFrame !== undefined ? relicDef.spriteFrame : T.SPRITE_FRAMES.RELIC_CROWN, 0, 15);
          var entry = this.relicBeaconMap[key];

          if (!entry) {
            var container = this.add.container(0, 0);
            container.setDepth(27);

            var outerRing = this.add.circle(0, 0, 28);
            outerRing.setStrokeStyle(2.5, 0xffd54f, 0.92);
            outerRing.isFilled = false;

            var innerGlow = this.add.circle(0, 0, 20, 0xf59e0b, 0.22);

            var icon = this.add.image(0, -2, 'spritesheet_clean', frame);
            icon.setDisplaySize(48, 48);

            var tagBg = this.add.rectangle(0, 26, 98, 16, 0x1c1408, 0.92);
            tagBg.setStrokeStyle(1.2, 0xffd54f, 0.95);

            var tagTxt = this.add.text(0, 26, '', {
              fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
              fontSize: '9px',
              fontStyle: 'bold',
              color: '#fde047'
            }).setOrigin(0.5, 0.5);

            container.add([outerRing, innerGlow, icon, tagBg, tagTxt]);
            entry = { container: container, outerRing: outerRing, icon: icon, tagBg: tagBg, tagTxt: tagTxt };
            this.relicBeaconMap[key] = entry;
          }

          entry.icon.setFrame(frame);
          var shortRelicName = (relicDef.name || '고대 영물').split(' ').pop();
          entry.tagTxt.setText('✨영물: ' + shortRelicName);
          entry.tagBg.setSize(Math.max(82, entry.tagTxt.width + 12), 16);

          var wx = wr.x * TILE_SIZE + TILE_SIZE * 0.5;
          var wy = wr.y * TILE_SIZE + TILE_SIZE * 0.5;
          entry.container.setPosition(wx, wy);
          entry.container.setVisible(true);
        }

        var keys = Object.keys(this.relicBeaconMap);
        for (var k = 0; k < keys.length; k++) {
          if (!seen[keys[k]]) {
            this.relicBeaconMap[keys[k]].container.setVisible(false);
          }
        }
      }

      syncRelicAuraBeacons(state, T) {
        var seen = {};
        var heroes = Array.isArray(state.heroes) ? state.heroes : [];

        for (var i = 0; i < heroes.length; i++) {
          var h = heroes[i];
          if (!h || !h.alive || h.isPlayer) continue;
          var relicCount = Array.isArray(h.spiritRelics) ? h.spiritRelics.length : 0;
          var suzCnt = T.safeInt(h.suzerainCount, 0);
          var corTurns = T.safeInt(h.coronationTurns, 0);
          var ascTurns = T.safeInt(h.ascensionTurns, 0);
          var dsTurns = T.safeInt(h.dragonSoulTurns, 0);
          var hasAura = Boolean(
            h.hasRelicAura ||
            relicCount >= T.RELIC_AURA_THRESHOLD ||
            corTurns > 0 ||
            ascTurns > 0 ||
            dsTurns > 0 ||
            suzCnt >= 2
          );
          if (!hasAura) continue;

          var cell = getTileCell(state, h.x, h.y);
          var fog = getTileFog(state, h.x, h.y, cell);
          // Visible rivals already render full unit sprite + aura ring; show fog beacon when hidden in fog!
          if (fog === T.FOG_STATES.VISIBLE) continue;

          var key = h.id;
          seen[key] = true;
          var entry = this.auraBeaconMap[key];

          if (!entry) {
            var container = this.add.container(0, 0);
            container.setDepth(28);

            var waveRing = this.add.circle(0, 0, 27);
            waveRing.setStrokeStyle(2.5, 0xd946ef, 0.90);
            waveRing.isFilled = false;

            var coreCircle = this.add.circle(0, 0, 17, 0x581c87, 0.72);
            coreCircle.setStrokeStyle(1.5, 0xf472b6, 0.95);

            var icon = this.add.image(0, -1, 'spritesheet_clean', T.SPRITE_FRAMES.RELIC_CROWN);
            icon.setDisplaySize(32, 32);
            icon.setTint(0xf5d0fe);

            var lblBg = this.add.rectangle(0, 24, 100, 16, 0x240a35, 0.92);
            lblBg.setStrokeStyle(1.2, 0xe879f9, 0.95);

            var lblTxt = this.add.text(0, 24, '', {
              fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
              fontSize: '9px',
              fontStyle: 'bold',
              color: '#f5d0fe'
            }).setOrigin(0.5, 0.5);

            container.add([waveRing, coreCircle, icon, lblBg, lblTxt]);
            entry = { container: container, waveRing: waveRing, lblBg: lblBg, lblTxt: lblTxt };
            this.auraBeaconMap[key] = entry;
          }

          var corReqB = (T.VICTORY_CONFIG && T.VICTORY_CONFIG.DIPLOMATIC && T.VICTORY_CONFIG.DIPLOMATIC.coronationTurnsRequired) || 8;
          var ascReqB = (T.VICTORY_CONFIG && T.VICTORY_CONFIG.FEAT && T.VICTORY_CONFIG.FEAT.ascensionTurnsRequired) || 6;
          if (dsTurns > 0) {
            entry.waveRing.setStrokeStyle(2.8, 0xf97316, 0.95);
            entry.lblTxt.setText('🐉용신각성: ' + h.name + '(' + dsTurns + 'T)');
            entry.lblTxt.setColor('#fde68a');
          } else if (corTurns > 0) {
            entry.waveRing.setStrokeStyle(2.6, 0xef4444, 0.95);
            entry.lblTxt.setText('🚨대관식: ' + h.name + '(' + corTurns + '/' + corReqB + ')');
            entry.lblTxt.setColor('#fecaca');
          } else if (ascTurns > 0) {
            entry.waveRing.setStrokeStyle(2.6, 0xef4444, 0.95);
            entry.lblTxt.setText('🚨대각성: ' + h.name + '(' + ascTurns + '/' + ascReqB + ')');
            entry.lblTxt.setColor('#fecaca');
          } else if (suzCnt >= 2 && relicCount < 2) {
            entry.waveRing.setStrokeStyle(2.5, 0xf59e0b, 0.92);
            entry.lblTxt.setText('🏛️종주임박: ' + h.name + '(종주' + suzCnt + ')');
            entry.lblTxt.setColor('#fde68a');
          } else {
            entry.waveRing.setStrokeStyle(2.5, 0xd946ef, 0.90);
            entry.lblTxt.setText('🔮공명: ' + h.name + '(영물' + Math.max(2, relicCount) + ')');
            entry.lblTxt.setColor('#f5d0fe');
          }
          entry.lblBg.setSize(Math.max(92, entry.lblTxt.width + 12), 16);
          entry.container.setPosition(h.x * TILE_SIZE + TILE_SIZE * 0.5, h.y * TILE_SIZE + TILE_SIZE * 0.5);
          entry.container.setVisible(true);
        }

        var keys = Object.keys(this.auraBeaconMap);
        for (var k = 0; k < keys.length; k++) {
          if (!seen[keys[k]]) {
            this.auraBeaconMap[keys[k]].container.setVisible(false);
          }
        }
      }

      getOrCreateUnitView(unitKey) {
        var view = this.unitViewMap[unitKey];
        if (view) return view;

        var container = this.add.container(0, 0);
        container.setDepth(22);

        var auraRing = this.add.circle(0, 0, 29);
        auraRing.setStrokeStyle(2.4, 0xd946ef, 0.88);
        auraRing.isFilled = false;
        auraRing.setVisible(false);

        // Hearthstone board minion/hero portrait bezel
        var tokenFrame = this.add.circle(0, 0, 24, 0x161324, 0.72);
        tokenFrame.setStrokeStyle(2.4, 0xd4af37, 0.95);

        var sprite = this.add.image(0, -2, 'spritesheet_clean', 0);
        sprite.setDisplaySize(54, 54);

        // Hearthstone Divine Shield golden bubble dome
        var shieldRing = this.add.circle(0, -1, 26, 0xffe066, 0.22);
        shieldRing.setStrokeStyle(3, 0xfff3b0, 0.96);
        shieldRing.setVisible(false);

        // Slim overhead nameplate (heroes & bosses only)
        var nameBg = this.add.rectangle(0, -32, 68, 13, 0x0f0d1a, 0.88);
        nameBg.setStrokeStyle(1, 0x64748b, 0.85);
        var nameTxt = this.add.text(0, -32, '', {
          fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
          fontSize: '8.5px',
          fontStyle: 'bold',
          color: '#f8fafc'
        }).setOrigin(0.5, 0.5);

        // [Top-Left] Keep the existing number-only level crystal.
        var lvlOrb = this.add.circle(-20, -18, 9.5, 0x1d4ed8, 0.96);
        lvlOrb.setStrokeStyle(1.8, 0x93c5fd, 0.98);
        var lvlTxt = this.add.text(-20, -18, '1', {
          fontFamily: 'Consolas, "Malgun Gothic", sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#091538',
          strokeThickness: 3
        }).setOrigin(0.5, 0.5);

        // [Bottom-Left] Icon and value only; no surrounding stat shape.
        var atkTxt = this.add.text(-20, 20, '⚔ 4', {
          fontFamily: 'Consolas, "Malgun Gothic", sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#241502',
          strokeThickness: 3.4
        }).setOrigin(0.5, 0.5);

        // [Bottom-Right] Heart and current health only; no surrounding stat shape.
        var hpTxt = this.add.text(20, 20, '♥ 20', {
          fontFamily: 'Consolas, "Malgun Gothic", sans-serif',
          fontSize: '11px',
          fontStyle: 'bold',
          color: '#ffffff',
          stroke: '#2b0509',
          strokeThickness: 3.4
        }).setOrigin(0.5, 0.5);

        // [Upper-Right] Shield and armor value only; no surrounding stat shape.
        var armorTxt = this.add.text(21, -18, '🛡 2', {
          fontFamily: 'Consolas, "Malgun Gothic", sans-serif',
          fontSize: '10px',
          fontStyle: 'bold',
          color: '#f1f5f9',
          stroke: '#0f172a',
          strokeThickness: 3
        }).setOrigin(0.5, 0.5);

        container.add([
          auraRing,
          tokenFrame,
          sprite,
          shieldRing,
          nameBg,
          nameTxt,
          lvlOrb,
          lvlTxt,
          armorTxt,
          atkTxt,
          hpTxt
        ]);

        view = {
          container: container,
          auraRing: auraRing,
          tokenFrame: tokenFrame,
          sprite: sprite,
          shieldRing: shieldRing,
          nameBg: nameBg,
          nameTxt: nameTxt,
          lvlOrb: lvlOrb,
          lvlTxt: lvlTxt,
          armorTxt: armorTxt,
          atkTxt: atkTxt,
          hpTxt: hpTxt
        };
        this.unitViewMap[unitKey] = view;
        return view;
      }

      syncUnits(state, player, T) {
        var activeKeys = {};

        if (player && player.alive) {
          this.playerFootRing.setPosition(player.x * TILE_SIZE + TILE_SIZE * 0.5, player.y * TILE_SIZE + TILE_SIZE * 0.5 + 2);
          this.playerFootRing.setVisible(true);
        } else {
          this.playerFootRing.setVisible(false);
        }

        // Render Monsters & World Bosses in VISIBLE tiles (Central Raid boss always visible when ACTIVE)
        var monsters = Array.isArray(state.monsters) ? state.monsters : [];
        for (var m = 0; m < monsters.length; m++) {
          var mon = monsters[m];
          if (!mon || mon.alive === false || (typeof mon.hp === 'number' && mon.hp <= 0)) continue;

          var isRaidBoss = mon.category === 'CENTRAL_RAID';
          var isHiddenBoss = mon.category === 'HIDDEN_BOSS';
          var mCell = getTileCell(state, mon.x, mon.y);
          var mFog = getTileFog(state, mon.x, mon.y, mCell);
          if (!isRaidBoss && !isHiddenBoss && mFog !== T.FOG_STATES.VISIBLE) continue;

          var mKey = 'mon_' + (mon.id || (mon.x + '_' + mon.y));
          activeKeys[mKey] = true;
          var mView = this.getOrCreateUnitView(mKey);
          var isBoss = isRaidBoss || isHiddenBoss || mon.category === 'WORLD_BOSS' || mon.spriteFrame === T.SPRITE_FRAMES.MONSTER_DRAGON;
          var isVault = mon.category === 'VAULT_GUARD';

          var fwM = isRaidBoss ? Math.max(2, T.safeInt(mon.footprintWidth, 2)) : 1;
          var fhM = isRaidBoss ? Math.max(2, T.safeInt(mon.footprintHeight, 2)) : 1;
          var unitWorldX = (mon.x + fwM * 0.5) * TILE_SIZE;
          var unitWorldY = (mon.y + fhM * 0.5) * TILE_SIZE;

          mView.container.setPosition(unitWorldX, unitWorldY);
          mView.container.setDepth(isRaidBoss ? 24 : (isHiddenBoss ? 25 : (isBoss || isVault ? 23 : 20)));
          mView.container.setVisible(true);

          mView.tokenFrame.setRadius(isRaidBoss ? 58 : (isHiddenBoss ? 32 : (isBoss ? 26 : (isVault ? 24 : 22))));
          mView.tokenFrame.setStrokeStyle(
            isRaidBoss ? 4.2 : (isHiddenBoss ? 3.5 : (isBoss ? 2.8 : (isVault ? 2.4 : 1.8))),
            isHiddenBoss ? 0xe11d48 : (isRaidBoss ? 0xdc2626 : (isBoss ? 0xef4444 : (isVault ? 0xfbbf24 : 0x64748b))),
            0.96
          );

          mView.sprite.setFrame(T.clamp(mon.spriteFrame, 0, 15));
          mView.sprite.setDisplaySize(
            isRaidBoss ? 124 : (isHiddenBoss ? 72 : (isBoss ? 60 : (isVault ? 54 : 50))),
            isRaidBoss ? 124 : (isHiddenBoss ? 72 : (isBoss ? 60 : (isVault ? 54 : 50)))
          );
          if (isHiddenBoss) {
            mView.sprite.setTint(0xfda4af);
          } else {
            mView.sprite.clearTint();
          }

          var mCombat = normalizeMonsterCombatant(mon, T);
          mView.shieldRing.setRadius(isRaidBoss ? 60 : (isHiddenBoss ? 34 : 26));
          mView.shieldRing.setVisible(mCombat.shield);
          mView.auraRing.setRadius(isRaidBoss ? 66 : (isHiddenBoss ? 38 : 29));
          mView.auraRing.setVisible(isBoss || isVault);
          if (isBoss || isVault) {
            mView.auraRing.setStrokeStyle(
              isRaidBoss ? 3.8 : (isHiddenBoss ? 3.2 : 2.4),
              isHiddenBoss ? 0xbe123c : (isRaidBoss ? 0xef4444 : (isBoss ? 0xfbbf24 : 0xe879f9)),
              0.92
            );
          }

          var nameOffsetY = isRaidBoss ? -64 : (isHiddenBoss ? -40 : -32);
          mView.nameBg.setPosition(0, nameOffsetY);
          mView.nameTxt.setPosition(0, nameOffsetY);
          if (isBoss || isVault) {
            mView.nameBg.setVisible(true);
            mView.nameTxt.setVisible(true);
            mView.nameTxt.setText(
              isHiddenBoss ? '🦇 진조 노스페라투 [히든]' :
              (isRaidBoss ? '🔥 심연의 재앙룡 바하무트 (2×2)' :
              (isBoss ? '🐉 적룡 보스' : '👑 비고 수호자'))
            );
            mView.nameTxt.setColor(isHiddenBoss ? '#fda4af' : (isBoss ? '#fca5a5' : '#fde68a'));
            mView.nameBg.setStrokeStyle(1.4, isHiddenBoss ? 0xe11d48 : (isBoss ? 0xef4444 : 0xd4af37), 0.94);
            mView.nameBg.setSize(Math.max(isRaidBoss ? 118 : (isHiddenBoss ? 124 : 56), mView.nameTxt.width + 12), isRaidBoss ? 16 : 13);
          } else {
            mView.nameBg.setVisible(false);
            mView.nameTxt.setVisible(false);
          }

          // Top-Left Tier / Boss Gem
          var orbX = isRaidBoss ? -46 : -20;
          var orbTopY = isRaidBoss ? -42 : -18;
          var orbBotY = isRaidBoss ? 46 : 20;
          mView.lvlOrb.setPosition(orbX, orbTopY);
          mView.lvlTxt.setPosition(orbX, orbTopY);
          mView.atkTxt.setPosition(orbX, orbBotY);
          mView.hpTxt.setPosition(-orbX, orbBotY);
          mView.armorTxt.setPosition(-orbX + 1, orbTopY);
          var mTier = T.safeInt(mon.tier, 1);
          mView.lvlOrb.setFillStyle(isBoss ? 0x7f1d1d : 0x1e3a8a, 0.95);
          mView.lvlOrb.setStrokeStyle(1.6, isBoss ? 0xfbbf24 : 0x7dd3fc, 0.95);
          mView.lvlTxt.setText(isBoss ? '★' : String(mTier));
          mView.lvlTxt.setColor(isBoss ? '#fde047' : '#e0f2fe');

          // Bottom-Left Yellow Attack Orb
          mView.atkTxt.setText('⚔ ' + mCombat.atk);
          mView.atkTxt.setColor('#ffffff');

          // Bottom-Right Red Health Orb (damaged tint when hp < maxHp)
          var mDamaged = mCombat.hp < mCombat.maxHp;
          mView.hpTxt.setText('♥ ' + mCombat.hp);
          mView.hpTxt.setColor(mDamaged ? '#fecdd3' : '#ffffff');
          mView.hpTxt.setColor(mDamaged ? '#fecdd3' : '#ffffff');

          // Above-Health Silver Armor Orb (only when armor > 0!)
          var showMArmor = mCombat.armor > 0;
          mView.armorTxt.setVisible(showMArmor);
          if (showMArmor) {
            mView.armorTxt.setText('🛡 ' + mCombat.armor);
          }
        }

        // Render Player & Visible AI Rivals
        var heroes = Array.isArray(state.heroes) ? state.heroes : [];
        for (var i = 0; i < heroes.length; i++) {
          var hero = heroes[i];
          if (!hero || !hero.alive) continue;

          var isMe = Boolean(player && hero.id === player.id);
          var hCell = getTileCell(state, hero.x, hero.y);
          var hFog = getTileFog(state, hero.x, hero.y, hCell);
          if (!isMe && hFog !== T.FOG_STATES.VISIBLE) continue;

          var hKey = 'hero_' + hero.id;
          activeKeys[hKey] = true;
          var hView = this.getOrCreateUnitView(hKey);

          hView.container.setPosition(hero.x * TILE_SIZE + TILE_SIZE * 0.5, hero.y * TILE_SIZE + TILE_SIZE * 0.5);
          hView.container.setDepth(isMe ? 25 : 23);
          hView.container.setVisible(true);

          var truceLeft = !isMe && player && player.truces ? T.safeInt(player.truces[hero.id], 0) : 0;
          var bounty = T.safeInt(hero.notoriety, 0);
          hView.tokenFrame.setRadius(isMe ? 25 : 24);
          hView.tokenFrame.setStrokeStyle(
            isMe ? 2.8 : 2.3,
            isMe ? 0x48c78e : (truceLeft > 0 ? 0x5aa9e6 : (bounty >= 100 ? 0xe05252 : 0xd4af37)),
            0.98
          );

          hView.sprite.setFrame(T.clamp(hero.spriteFrame, 0, 15));
          hView.sprite.setDisplaySize(isMe ? 56 : 54, isMe ? 56 : 54);
          hView.sprite.clearTint();

          var hCombat = normalizeHeroCombatant(hero, T);
          hView.shieldRing.setRadius(26);
          hView.shieldRing.setVisible(hCombat.shield);

          var relicCnt = Array.isArray(hero.spiritRelics) ? hero.spiritRelics.length : 0;
          var hasDragonSoul = T.safeInt(hero.dragonSoulTurns, 0) > 0;
          var hasRelicAura = Boolean(hero.hasRelicAura || relicCnt >= T.RELIC_AURA_THRESHOLD || T.safeInt(hero.ascensionTurns, 0) > 0 || hasDragonSoul);
          hView.auraRing.setRadius(29);
          hView.auraRing.setVisible(hasRelicAura);
          if (hasRelicAura) {
            hView.auraRing.setStrokeStyle(hasDragonSoul ? 3.2 : 2.5, hasDragonSoul ? 0xf97316 : (T.safeInt(hero.ascensionTurns, 0) > 0 ? 0xef4444 : 0xd946ef), 0.95);
          }

          var prefix = hasDragonSoul ? '🔥 ' : (truceLeft > 0 ? '🤝 ' : (bounty >= 100 ? '💀 ' : ''));
          hView.nameBg.setPosition(0, -32);
          hView.nameTxt.setPosition(0, -32);
          hView.lvlOrb.setPosition(-20, -18);
          hView.lvlTxt.setPosition(-20, -18);
          hView.atkTxt.setPosition(-20, 20);
          hView.hpTxt.setPosition(20, 20);
          hView.armorTxt.setPosition(21, -18);
          hView.nameBg.setVisible(true);
          hView.nameTxt.setVisible(true);
          hView.nameTxt.setText(prefix + hero.name);
          hView.nameTxt.setColor(isMe ? '#6ee7b7' : (truceLeft > 0 ? '#93c5fd' : (bounty >= 100 ? '#fca5a5' : '#fde68a')));
          hView.nameBg.setStrokeStyle(1.2, isMe ? 0x48c78e : (truceLeft > 0 ? 0x5aa9e6 : 0xd4af37), 0.95);
          hView.nameBg.setSize(Math.max(54, hView.nameTxt.width + 10), 13);

          // [Top-Left] Blue Mana-Crystal Level Gem (gold trim at Lv.7+)
          var hLvl = T.clamp(hero.level, 1, 10);
          var isHighLvl = hLvl >= 7;
          hView.lvlOrb.setFillStyle(isHighLvl ? 0x4338ca : 0x1d4ed8, 0.98);
          hView.lvlOrb.setStrokeStyle(1.9, isHighLvl ? 0xfde047 : 0x93c5fd, 0.98);
          hView.lvlTxt.setText(String(hLvl));
          hView.lvlTxt.setColor(isHighLvl ? '#fef08a' : '#ffffff');

          // [Bottom-Left] Yellow Attack Orb (green buffed text when tempBuff active!)
          var isBuffedAtk = Boolean(hero.tempBuff && T.safeInt(hero.tempBuff.atk, 0) > 0);
          hView.atkTxt.setText('⚔ ' + hCombat.atk);
          hView.atkTxt.setColor(isBuffedAtk ? '#86efac' : '#ffffff');

          // [Bottom-Right] Red Health Orb (Hearthstone damaged highlight when hp < maxHp)
          var hDamaged = hCombat.hp < hCombat.maxHp;
          hView.hpTxt.setText('♥ ' + hCombat.hp);
          hView.hpTxt.setColor(hDamaged ? '#fca5a5' : '#ffffff');
          hView.hpTxt.setColor(hDamaged ? '#fca5a5' : '#ffffff');

          // [Above Health] Silver Armor Shield Orb (shown when armor > 0)
          var showHArmor = hCombat.armor > 0;
          hView.armorTxt.setVisible(showHArmor);
          if (showHArmor) {
            hView.armorTxt.setText('🛡 ' + hCombat.armor);
          }
        }

        var unitKeys = Object.keys(this.unitViewMap);
        for (var u = 0; u < unitKeys.length; u++) {
          if (!activeKeys[unitKeys[u]]) {
            this.unitViewMap[unitKeys[u]].container.setVisible(false);
          }
        }
      }

      snapshotEntityPositions(state) {
        var map = {};
        if (state && Array.isArray(state.heroes)) {
          for (var i = 0; i < state.heroes.length; i++) {
            var h = state.heroes[i];
            if (h) map[h.id] = { x: h.x, y: h.y, key: 'hero_' + h.id };
          }
        }
        if (state && Array.isArray(state.monsters)) {
          for (var m = 0; m < state.monsters.length; m++) {
            var mon = state.monsters[m];
            if (mon && mon.id) map[mon.id] = { x: mon.x, y: mon.y, key: 'mon_' + mon.id };
          }
        }
        this.prevEntityPositions = map;
      }

      playTerminalCombatSequence(info, onComplete, T, prevPositions) {
        var self = this;
        var result = info && info.combatResult;
        var fallen = info && info.defeatedActor;
        if (!result || !fallen) {
          if (onComplete) onComplete();
          return;
        }

        this.finishTerminalCombatSequence();
        var sequence = { objects: [], events: [], finished: false, onComplete: onComplete };
        this.activeTerminalSequence = sequence;
        sequence.finish = function () {
          if (sequence.finished) return;
          sequence.finished = true;
          for (var i = 0; i < sequence.events.length; i++) {
            if (sequence.events[i] && sequence.events[i].remove) sequence.events[i].remove(false);
          }
          for (var j = 0; j < sequence.objects.length; j++) {
            var obj = sequence.objects[j];
            if (obj && obj.scene) {
              self.tweens.killTweensOf(obj);
              obj.destroy();
            }
          }
          if (self.activeTerminalSequence === sequence) self.activeTerminalSequence = null;
          if (sequence.onComplete) sequence.onComplete();
        };

        var prefersReducedMotion = Boolean(
          typeof window !== 'undefined' && window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches
        );
        var duration = prefersReducedMotion ? 1250 : 3150;
        var wx = fallen.x * TILE_SIZE + TILE_SIZE * 0.5;
        var wy = fallen.y * TILE_SIZE + TILE_SIZE * 0.5;
        var audio = getAudio();

        if (audio) audio.playBumpHit();
        this.centerOnTile(fallen.x, fallen.y, true);
        if (!prefersReducedMotion) this.cameras.main.shake(230, 0.0065);

        var shadow = this.add.ellipse(wx, wy + 11, 34, 12, 0x05040a, 0.45);
        shadow.setDepth(30);
        var fallenSprite = this.add.image(wx, wy, 'spritesheet_clean', T.clamp(fallen.spriteFrame, 0, 15));
        fallenSprite.setDisplaySize(56, 56);
        fallenSprite.setOrigin(0.5, 0.66);
        fallenSprite.setDepth(32);
        fallenSprite.setTintFill(0xfff4d6);
        sequence.objects.push(shadow, fallenSprite);

        var attackerId = result.attackerId;
        var attackerView = this.unitViewMap['hero_' + attackerId] || this.unitViewMap['mon_' + attackerId];
        var attackStart = prevPositions && prevPositions[attackerId];
        var isDistinctAttacker = attackerId && attackerId !== fallen.id;
        if (isDistinctAttacker && attackerView && attackerView.container.visible && attackStart) {
          var startX = attackStart.x * TILE_SIZE + TILE_SIZE * 0.5;
          var startY = attackStart.y * TILE_SIZE + TILE_SIZE * 0.5;
          var finalAttacker = null;
          var currentHeroes = this.currentState && this.currentState.heroes ? this.currentState.heroes : [];
          var currentMonsters = this.currentState && this.currentState.monsters ? this.currentState.monsters : [];
          for (var ah = 0; ah < currentHeroes.length && !finalAttacker; ah++) {
            if (currentHeroes[ah] && currentHeroes[ah].id === attackerId) finalAttacker = currentHeroes[ah];
          }
          for (var am = 0; am < currentMonsters.length && !finalAttacker; am++) {
            if (currentMonsters[am] && currentMonsters[am].id === attackerId) finalAttacker = currentMonsters[am];
          }
          var endX = finalAttacker ? finalAttacker.x * TILE_SIZE + TILE_SIZE * 0.5 : startX;
          var endY = finalAttacker ? finalAttacker.y * TILE_SIZE + TILE_SIZE * 0.5 : startY;
          var lungeX = startX + (wx - startX) * 0.38;
          var lungeY = startY + (wy - startY) * 0.38;
          attackerView.container.setPosition(startX, startY);
          this.tweens.add({
            targets: attackerView.container,
            x: lungeX,
            y: lungeY,
            duration: prefersReducedMotion ? 95 : 190,
            yoyo: true,
            ease: 'Quad.easeInOut',
            onComplete: function () {
              if (attackerView.container.scene) attackerView.container.setPosition(endX, endY);
            }
          });
        }

        var self = this;
        sequence.events.push(this.time.delayedCall(prefersReducedMotion ? 70 : 390, function () {
          if (fallenSprite.scene) fallenSprite.clearTint();
          self.tweens.add({
            targets: fallenSprite,
            y: wy + 13,
            angle: info.outcome === 'DEFEAT' ? -72 : 72,
            scaleX: 0.88,
            alpha: 0.3,
            duration: prefersReducedMotion ? 360 : 980,
            ease: 'Cubic.easeIn'
          });
          self.tweens.add({
            targets: shadow,
            scaleX: 1.35,
            alpha: 0.2,
            duration: prefersReducedMotion ? 360 : 980,
            ease: 'Cubic.easeOut'
          });
        }));

        var audioDelay = prefersReducedMotion ? 250 : 720;
        if (audio) sequence.events.push(this.time.delayedCall(audioDelay, function () {
          if (info.outcome === 'DEFEAT') audio.playHeroDeath();
          else audio.playVictoryFanfare();
        }));
        sequence.events.push(this.time.delayedCall(duration, function () { sequence.finish(); }));
      }

      finishTerminalCombatSequence() {
        if (this.activeTerminalSequence && this.activeTerminalSequence.finish) {
          this.activeTerminalSequence.finish();
        }
      }

      syncCentralRaidOverlays(state, T) {
        var raid = state && state.centralRaid;
        if (!raid) {
          if (this.raidWarningRing) this.raidWarningRing.setVisible(false);
          for (var rp0 = 0; rp0 < this.raidTelegraphPool.length; rp0++) {
            this.raidTelegraphPool[rp0].setVisible(false);
          }
          return;
        }

        if (this.raidWarningRing) {
          var showWarn = raid.status === 'WARNING';
          this.raidWarningRing.setVisible(showWarn);
          if (showWarn) {
            this.raidWarningRing.setScale(1 + Math.sin(this.pulsePhase) * 0.08);
          }
        }
        if (this.raidThroneFrame) {
          this.raidThroneFrame.setVisible(raid.status === 'WARNING' || raid.status === 'ACTIVE');
        }

        var tel = raid.telegraph;
        var tiles = (tel && Array.isArray(tel.tiles)) ? tel.tiles : [];
        var isBreath = tel && tel.type === 'BREATH';
        var fillCol = isBreath ? 0xf97316 : 0xd946ef;
        var strokeCol = isBreath ? 0xef4444 : 0xf472b6;

        for (var i = 0; i < tiles.length; i++) {
          while (this.raidTelegraphPool.length <= i) {
            var rect = this.add.rectangle(0, 0, TILE_SIZE - 4, TILE_SIZE - 4, 0xf97316, 0.28);
            rect.setDepth(17);
            this.raidTelegraphPool.push(rect);
          }
          var box = this.raidTelegraphPool[i];
          box.setPosition(tiles[i].x * TILE_SIZE + TILE_SIZE * 0.5, tiles[i].y * TILE_SIZE + TILE_SIZE * 0.5);
          box.setFillStyle(fillCol, 0.28);
          box.setStrokeStyle(2, strokeCol, 0.9);
          box.setVisible(true);
        }
        for (var j = tiles.length; j < this.raidTelegraphPool.length; j++) {
          this.raidTelegraphPool[j].setVisible(false);
        }

        if (raid.lastEvent && raid.lastEvent.type === 'SLAIN' && raid.lastEvent.turn && raid.lastEvent.turn !== this.lastAnimatedBahamutSlainTurn) {
          this.lastAnimatedBahamutSlainTurn = raid.lastEvent.turn;
          this.lastAnimatedRaidEventTurn = raid.lastEvent.turn;
          this.playBahamutDeathSequence(raid.lastEvent, state, T);
        } else if (raid.lastEvent && raid.lastEvent.turn && raid.lastEvent.turn !== this.lastAnimatedRaidEventTurn) {
          this.lastAnimatedRaidEventTurn = raid.lastEvent.turn;
          var audio = getAudio();
          if (raid.lastEvent.type === 'BREATH') {
            if (audio && audio.playDragonBreath) audio.playDragonBreath();
            this.cameras.main.shake(180, 0.005);
            var bTiles = raid.lastEvent.tiles || [];
            for (var bi = 0; bi < bTiles.length; bi += 3) {
              var bx = bTiles[bi].x * TILE_SIZE + TILE_SIZE * 0.5;
              var by = bTiles[bi].y * TILE_SIZE + TILE_SIZE * 0.5;
              var flame = this.add.circle(bx, by, 14, 0xf97316, 0.65);
              flame.setDepth(35);
              this.tweens.add({
                targets: flame,
                scale: 2.1,
                alpha: 0,
                duration: 360,
                onComplete: function () { flame.destroy(); }
              });
            }
          } else if (raid.lastEvent.type === 'CHARGE') {
            if (audio && audio.playDragonCharge) audio.playDragonCharge();
            this.cameras.main.shake(240, 0.0075);
            // Anchored Slam Lunge on the 2x2 Bahamut container (lunges forward 42px then returns to central throne!)
            var raidView = this.unitViewMap['mon_raid_bahamut_boss'];
            if (raidView && raidView.container && raidView.container.visible) {
              var baseX = raidView.container.x;
              var baseY = raidView.container.y;
              var ldx = T.safeInt(raid.lastEvent.dx, 0);
              var ldy = T.safeInt(raid.lastEvent.dy, 1);
              this.tweens.add({
                targets: raidView.container,
                x: baseX + ldx * 44,
                y: baseY + ldy * 44,
                duration: 130,
                yoyo: true,
                ease: 'Cubic.easeOut'
              });
            }
            var cTilesAnim = raid.lastEvent.tiles || [];
            for (var ci = 0; ci < cTilesAnim.length; ci += 2) {
              var sx = cTilesAnim[ci].x * TILE_SIZE + TILE_SIZE * 0.5;
              var sy = cTilesAnim[ci].y * TILE_SIZE + TILE_SIZE * 0.5;
              var shock = this.add.circle(sx, sy, 14, 0xd946ef, 0.55);
              shock.setDepth(35);
              this.tweens.add({
                targets: shock,
                scale: 1.9,
                alpha: 0,
                duration: 320,
                onComplete: function () { shock.destroy(); }
              });
            }
            var kbs = raid.lastEvent.knockbacks || [];
            for (var ki = 0; ki < kbs.length; ki++) {
              var kx = kbs[ki].toX * TILE_SIZE + TILE_SIZE * 0.5;
              var ky = kbs[ki].toY * TILE_SIZE + TILE_SIZE * 0.5;
              this.spawnFloatingText(kx, ky - 16, '💥 돌진 넉백!', '#f472b6', 0);
            }
          }
        }
      }

      playBahamutDeathSequence(ev, state, T) {
        var self = this;
        var audio = getAudio();
        if (audio && audio.playBahamutCollapse) audio.playBahamutCollapse();
        this.cameras.main.shake(520, 0.009);

        var fw = Math.max(1, T.safeInt(ev.footprintWidth, 2));
        var fh = Math.max(1, T.safeInt(ev.footprintHeight, 2));
        var wx = (ev.x + fw * 0.5) * TILE_SIZE;
        var wy = (ev.y + fh * 0.5) * TILE_SIZE;

        var deathShadow = this.add.ellipse(wx, wy + 26, 108, 36, 0x000000, 0.58);
        deathShadow.setDepth(32);

        var bossFrame = ev.spriteFrame !== undefined ? ev.spriteFrame : T.SPRITE_FRAMES.MONSTER_DRAGON;
        var deathSprite = this.add.sprite(wx, wy, 'spritesheet_clean', bossFrame);
        deathSprite.setDisplaySize(124, 124);
        deathSprite.setDepth(33);

        this.spawnFloatingText(wx, wy - 44, '💥 크아아아악!!', '#fca5a5', 0);

        // Phase 1 (0~700ms): Crimson/white hit flashes + lateral shudder + 4 shockwave rings
        for (var fl = 0; fl < 6; fl++) {
          (function (idx) {
            self.time.delayedCall(idx * 110, function () {
              if (!deathSprite || !deathSprite.scene) return;
              deathSprite.setTint(idx % 2 === 0 ? 0xffffff : 0xef4444);
            });
          })(fl);
        }

        this.tweens.add({
          targets: deathSprite,
          x: wx + 7,
          duration: 75,
          yoyo: true,
          repeat: 4,
          onComplete: function () {
            if (deathSprite && deathSprite.scene) deathSprite.x = wx;
          }
        });

        var waveDelays = [0, 240, 480, 720];
        for (var w = 0; w < waveDelays.length; w++) {
          (function (delayMs) {
            self.time.delayedCall(delayMs, function () {
              var ring = self.add.circle(wx, wy, 24);
              ring.setStrokeStyle(3.5, delayMs % 480 === 0 ? 0xef4444 : 0xfbbf24, 0.92);
              ring.isFilled = false;
              ring.setDepth(34);
              self.tweens.add({
                targets: ring,
                scale: 3.4,
                alpha: 0,
                duration: 520,
                ease: 'Cubic.easeOut',
                onComplete: function () { ring.destroy(); }
              });
            });
          })(waveDelays[w]);
        }

        // Phase 2 (700~2200ms): Slow 1.5s collapse & fade into the earth
        this.time.delayedCall(700, function () {
          if (!deathSprite || !deathSprite.scene) return;
          deathSprite.setTint(0x7f1d1d);
          self.tweens.add({
            targets: deathSprite,
            angle: 78,
            y: wy + 22,
            scaleX: 0.92,
            scaleY: 0.72,
            alpha: 0,
            duration: 1500,
            ease: 'Cubic.easeIn',
            onComplete: function () {
              if (deathSprite) deathSprite.destroy();
            }
          });
          self.tweens.add({
            targets: deathShadow,
            alpha: 0,
            scaleX: 1.25,
            duration: 1400,
            onComplete: function () {
              if (deathShadow) deathShadow.destroy();
            }
          });
        });

        // Phase 3: Slayer Dragon Soul orb absorption + dual golden shockwaves + banner
        var slayer = null;
        if (state && Array.isArray(state.heroes) && ev.slayerId) {
          for (var si = 0; si < state.heroes.length; si++) {
            if (state.heroes[si].id === ev.slayerId) {
              slayer = state.heroes[si];
              break;
            }
          }
        }
        var sx = (slayer ? slayer.x : T.safeInt(ev.slayerX, ev.x)) * TILE_SIZE + TILE_SIZE * 0.5;
        var sy = (slayer ? slayer.y : T.safeInt(ev.slayerY, ev.y)) * TILE_SIZE + TILE_SIZE * 0.5;

        for (var orbIdx = 0; orbIdx < 3; orbIdx++) {
          (function (idx) {
            self.time.delayedCall(320 + idx * 140, function () {
              var orb = self.add.circle(wx, wy, 10 - idx * 1.5, idx % 2 === 0 ? 0xfbbf24 : 0xf97316, 0.95);
              orb.setStrokeStyle(2, 0xffffff, 0.9);
              orb.setDepth(38);
              self.tweens.add({
                targets: orb,
                x: sx,
                y: sy,
                scale: 1.35,
                duration: 560 + idx * 110,
                ease: 'Cubic.easeInOut',
                onComplete: function () {
                  orb.destroy();
                  if (idx === 0 || idx === 2) {
                    var hitRing = self.add.circle(sx, sy, 18);
                    hitRing.setStrokeStyle(3.2, 0xfbbf24, 0.95);
                    hitRing.isFilled = false;
                    hitRing.setDepth(37);
                    self.tweens.add({
                      targets: hitRing,
                      scale: 2.8,
                      alpha: 0,
                      duration: 540,
                      ease: 'Cubic.easeOut',
                      onComplete: function () { hitRing.destroy(); }
                    });
                  }
                }
              });
            });
          })(orbIdx);
        }

        var bannerMsg = '🐉🔥 ' + (ev.slayerName || '영웅') + ' — 바하무트 토벌 & 용신 각성!';
        var bannerPositions = [{ x: wx, y: wy - 52 }];
        if (Math.abs(sx - wx) > TILE_SIZE || Math.abs(sy - wy) > TILE_SIZE) {
          bannerPositions.push({ x: sx, y: sy - 46 });
        }
        for (var bp = 0; bp < bannerPositions.length; bp++) {
          var bTxt = this.add.text(bannerPositions[bp].x, bannerPositions[bp].y, bannerMsg, {
            fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: '#fef08a',
            stroke: '#7f1d1d',
            strokeThickness: 4,
            backgroundColor: '#1a0b0e'
          }).setOrigin(0.5, 0.5).setPadding(8, 4, 8, 4);
          bTxt.setDepth(42);
          this.tweens.add({
            targets: bTxt,
            y: bannerPositions[bp].y - 36,
            alpha: 0,
            duration: 2400,
            ease: 'Cubic.easeOut',
            onComplete: function () { bTxt.destroy(); }
          });
        }
      }

      syncDragonSoulAuras(state, player, T) {
        var seen = {};
        var heroes = (state && Array.isArray(state.heroes)) ? state.heroes : [];
        for (var i = 0; i < heroes.length; i++) {
          var h = heroes[i];
          if (!h || !h.alive || T.safeInt(h.dragonSoulTurns, 0) <= 0) continue;
          var isMe = Boolean(player && h.id === player.id);
          var cell = getTileCell(state, h.x, h.y);
          var fog = getTileFog(state, h.x, h.y, cell);
          if (!isMe && fog !== T.FOG_STATES.VISIBLE) continue;

          seen[h.id] = true;
          var fx = this.dragonSoulFxMap[h.id];
          if (!fx) {
            var container = this.add.container(0, 0);
            container.setDepth(24);

            var outerRing = this.add.circle(0, 0, 34);
            outerRing.setStrokeStyle(2.8, 0xfbbf24, 0.92);
            outerRing.isFilled = false;

            var innerRing = this.add.circle(0, 0, 29);
            innerRing.setStrokeStyle(2.2, 0xef4444, 0.86);
            innerRing.isFilled = false;

            var orbs = [];
            var orbColors = [0xfbbf24, 0xf97316, 0xfef08a, 0xef4444];
            for (var o = 0; o < 4; o++) {
              var orb = this.add.circle(0, 0, 4.2, orbColors[o], 0.95);
              orb.setStrokeStyle(1.2, 0xffffff, 0.85);
              orbs.push(orb);
            }

            var crownBg = this.add.rectangle(0, -46, 118, 16, 0x2a0f0a, 0.92);
            crownBg.setStrokeStyle(1.4, 0xfbbf24, 0.95);

            var crownTxt = this.add.text(0, -46, '', {
              fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
              fontSize: '9px',
              fontStyle: 'bold',
              color: '#fef08a'
            }).setOrigin(0.5, 0.5);

            container.add([outerRing, innerRing, orbs[0], orbs[1], orbs[2], orbs[3], crownBg, crownTxt]);
            fx = {
              container: container,
              outerRing: outerRing,
              innerRing: innerRing,
              orbs: orbs,
              crownBg: crownBg,
              crownTxt: crownTxt
            };
            this.dragonSoulFxMap[h.id] = fx;
          }

          fx.crownTxt.setText('🐉 용신의 화신 (' + h.dragonSoulTurns + 'T)');
          fx.crownBg.setSize(Math.max(106, fx.crownTxt.width + 12), 16);
          fx.container.setPosition(h.x * TILE_SIZE + TILE_SIZE * 0.5, h.y * TILE_SIZE + TILE_SIZE * 0.5);
          fx.container.setVisible(true);
        }

        var keys = Object.keys(this.dragonSoulFxMap);
        for (var k = 0; k < keys.length; k++) {
          if (!seen[keys[k]]) {
            this.dragonSoulFxMap[keys[k]].container.setVisible(false);
          }
        }
      }

      syncHiddenBossVisuals(state, T) {
        var hc = state && state.hiddenChallenge;
        var vamp = null;
        if (state && Array.isArray(state.monsters)) {
          for (var i = 0; i < state.monsters.length; i++) {
            if (state.monsters[i].category === 'HIDDEN_BOSS' && state.monsters[i].hp > 0) {
              vamp = state.monsters[i];
              break;
            }
          }
        }

        if (hc && hc.status === 'ACTIVE' && vamp) {
          if (!this.hiddenBossFx) {
            var container = this.add.container(0, 0);
            container.setDepth(22);

            var moonRing = this.add.circle(0, 0, 48);
            moonRing.setStrokeStyle(3.2, 0xe11d48, 0.92);
            moonRing.isFilled = false;

            var innerGlow = this.add.circle(0, 0, 40, 0x881337, 0.25);
            innerGlow.setStrokeStyle(1.8, 0xf43f5e, 0.78);

            var bloodOrbs = [];
            var orbCols = [0xbe123c, 0xf43f5e, 0xfda4af];
            for (var o = 0; o < 3; o++) {
              var bOrb = this.add.circle(0, 0, 5, orbCols[o], 0.95);
              bOrb.setStrokeStyle(1.2, 0xffffff, 0.75);
              bloodOrbs.push(bOrb);
            }

            container.add([innerGlow, moonRing, bloodOrbs[0], bloodOrbs[1], bloodOrbs[2]]);
            this.hiddenBossFx = { container: container, moonRing: moonRing, innerGlow: innerGlow, orbs: bloodOrbs };
          }
          this.hiddenBossFx.container.setPosition(vamp.x * TILE_SIZE + TILE_SIZE * 0.5, vamp.y * TILE_SIZE + TILE_SIZE * 0.5);
          this.hiddenBossFx.container.setVisible(true);

          if (hc.turnSpawned && hc.turnSpawned !== this.lastAnimatedHiddenBossSpawnTurn) {
            this.lastAnimatedHiddenBossSpawnTurn = hc.turnSpawned;
            var audioS = getAudio();
            if (audioS && audioS.playVampireAwaken) audioS.playVampireAwaken();
            this.cameras.main.shake(260, 0.006);
          }
        } else if (this.hiddenBossFx) {
          this.hiddenBossFx.container.setVisible(false);
        }

        if (hc && hc.lastEvent && hc.lastEvent.type === 'SLAIN' && hc.lastEvent.turn !== this.lastAnimatedHiddenBossSlainTurn) {
          this.lastAnimatedHiddenBossSlainTurn = hc.lastEvent.turn;
          var audioD = getAudio();
          if (audioD && audioD.playVampireAwaken) audioD.playVampireAwaken();
          this.cameras.main.shake(460, 0.0085);

          var vx = hc.lastEvent.x * TILE_SIZE + TILE_SIZE * 0.5;
          var vy = hc.lastEvent.y * TILE_SIZE + TILE_SIZE * 0.5;
          var self = this;
          for (var w = 0; w < 3; w++) {
            (function (delayMs) {
              self.time.delayedCall(delayMs, function () {
                var ring = self.add.circle(vx, vy, 22);
                ring.setStrokeStyle(3.5, delayMs === 0 ? 0xe11d48 : 0xfbbf24, 0.94);
                ring.isFilled = false;
                ring.setDepth(36);
                self.tweens.add({
                  targets: ring,
                  scale: 3.2,
                  alpha: 0,
                  duration: 540,
                  ease: 'Cubic.easeOut',
                  onComplete: function () { ring.destroy(); }
                });
              });
            })(w * 200);
          }

          var slayTxt = this.add.text(vx, vy - 44, '🩸👑 진조 노스페라투 토벌!', {
            fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
            fontSize: '14px',
            fontStyle: 'bold',
            color: '#fef08a',
            stroke: '#881337',
            strokeThickness: 4,
            backgroundColor: '#1f0710'
          }).setOrigin(0.5, 0.5).setPadding(8, 4, 8, 4);
          slayTxt.setDepth(42);
          this.tweens.add({
            targets: slayTxt,
            y: vy - 82,
            alpha: 0,
            duration: 2400,
            ease: 'Cubic.easeOut',
            onComplete: function () { slayTxt.destroy(); }
          });
        }
      }

      playCombatSequence(cr, prevPositions, state, T) {
        var audio = getAudio();
        var player = getPlayerHero(state);

        var atkPos = (cr.attackerX !== undefined && cr.attackerY !== undefined)
          ? { x: cr.attackerX, y: cr.attackerY }
          : (prevPositions[cr.attackerId] || (player ? { x: player.x, y: player.y } : null));

        var defPos = (cr.defenderX !== undefined && cr.defenderY !== undefined)
          ? { x: cr.defenderX, y: cr.defenderY }
          : ((cr.targetX !== undefined && cr.targetY !== undefined)
            ? { x: cr.targetX, y: cr.targetY }
            : (prevPositions[cr.defenderId] || atkPos));

        if (!atkPos || !defPos) return;

        // Only play visual/audio clash if at least one participant is player or inside current vision
        var atkFog = getTileFog(state, atkPos.x, atkPos.y);
        var defFog = getTileFog(state, defPos.x, defPos.y);
        var involvesPlayer = Boolean(player && (cr.attackerId === player.id || cr.defenderId === player.id));
        if (!involvesPlayer && atkFog !== T.FOG_STATES.VISIBLE && defFog !== T.FOG_STATES.VISIBLE) {
          return;
        }

        var strikeA = cr.attackerStrike || {};
        var strikeB = cr.defenderStrike || null;

        if (audio) {
          if (strikeA.blockedByShield || (strikeB && strikeB.blockedByShield)) {
            audio.playShieldBlock();
          } else if (strikeA.affinityAdvantage) {
            audio.playCriticalHit();
          } else {
            audio.playBumpHit();
          }
        }

        // Camera micro-shake
        this.cameras.main.shake(125, involvesPlayer ? 0.0048 : 0.0025);

        // 35% Bump Lunge Tween on attacker container
        var atkView = this.unitViewMap['hero_' + cr.attackerId] || this.unitViewMap['mon_' + cr.attackerId];
        var defView = this.unitViewMap['hero_' + cr.defenderId] || this.unitViewMap['mon_' + cr.defenderId];

        var ax = atkPos.x * TILE_SIZE + TILE_SIZE * 0.5;
        var ay = atkPos.y * TILE_SIZE + TILE_SIZE * 0.5;
        var dx = defPos.x * TILE_SIZE + TILE_SIZE * 0.5;
        var dy = defPos.y * TILE_SIZE + TILE_SIZE * 0.5;

        if (atkView && atkView.container.visible) {
          var lungeX = ax + (dx - ax) * 0.35;
          var lungeY = ay + (dy - ay) * 0.35;
          this.tweens.add({
            targets: atkView.container,
            x: lungeX,
            y: lungeY,
            duration: 95,
            yoyo: true,
            ease: 'Quad.easeOut'
          });
        }

        // Defender white hit flash
        if (defView && defView.container.visible) {
          defView.sprite.setTintFill(0xffffff);
          this.time.delayedCall(115, function () {
            if (defView && defView.sprite && defView.sprite.scene) {
              defView.sprite.clearTint();
            }
          });
        }

        // Impact slash ring on defender tile
        var impactRing = this.add.circle(dx, dy, 10);
        impactRing.setStrokeStyle(3, strikeA.blockedByShield ? 0xffe066 : 0xff5c6c, 0.95);
        impactRing.isFilled = false;
        impactRing.setDepth(34);
        this.tweens.add({
          targets: impactRing,
          scale: 2.6,
          alpha: 0,
          duration: 260,
          onComplete: function () { impactRing.destroy(); }
        });

        // Floating Combat Texts on Defender
        var defLines = [];
        if (strikeA.affinityAdvantage) {
          defLines.push({ text: '⚡ 상성 우위!', color: '#6ee7ff' });
        }
        if (strikeA.blockedByShield) {
          defLines.push({ text: '🛡️ SHIELD BLOCK!', color: '#ffe066' });
        } else {
          var parts = [];
          if (T.safeInt(strikeA.armorDamage, 0) > 0) parts.push('-' + strikeA.armorDamage + '🛡️');
          if (T.safeInt(strikeA.hpDamage, 0) > 0) parts.push('-' + strikeA.hpDamage + '❤️');
          if (parts.length === 0) parts.push('0 피해');
          defLines.push({ text: parts.join(' '), color: '#ff6b7a' });
        }
        if (cr.assistStrike) {
          var assistTotal = T.safeInt(cr.assistStrike.hpDamage, 0) + T.safeInt(cr.assistStrike.armorDamage, 0);
          defLines.push({
            text: cr.assistStrike.blockedByShield ? '🤝 협공(방어됨)' : ('🤝 협공 -' + assistTotal + '!'),
            color: '#67e8f9'
          });
        }
        if (cr.defenderAfter && cr.defenderAfter.died) {
          defLines.push({ text: '💀 처치!', color: '#fde047' });
        }
        for (var i = 0; i < defLines.length; i++) {
          this.spawnFloatingText(dx, dy - 14 - i * 16, defLines[i].text, defLines[i].color, i * 65);
        }

        // Floating Combat Texts on Attacker (Counter-strike & Lifesteal)
        var atkLines = [];
        if (strikeB) {
          if (strikeB.blockedByShield) {
            atkLines.push({ text: '🛡️ SHIELD BLOCK!', color: '#ffe066' });
          } else if (T.safeInt(strikeB.armorDamage, 0) > 0 || T.safeInt(strikeB.hpDamage, 0) > 0) {
            var bParts = [];
            if (T.safeInt(strikeB.armorDamage, 0) > 0) bParts.push('-' + strikeB.armorDamage + '🛡️');
            if (T.safeInt(strikeB.hpDamage, 0) > 0) bParts.push('-' + strikeB.hpDamage + '❤️');
            atkLines.push({ text: bParts.join(' '), color: '#fb923c' });
          }
        } else if (cr.defenderAfter && cr.defenderAfter.died) {
          atkLines.push({ text: '⚡ 선타 무피해!', color: '#fde047' });
        }
        if (T.safeInt(strikeA.lifestealHeal, 0) > 0) {
          atkLines.push({ text: '+' + strikeA.lifestealHeal + '🩸', color: '#4ade80' });
        }
        for (var j = 0; j < atkLines.length; j++) {
          this.spawnFloatingText(ax, ay - 14 - j * 16, atkLines[j].text, atkLines[j].color, 80 + j * 65);
        }
      }

      playHeroPowerVfx(gx, gy, labelText, targetGx, targetGy) {
        var wx = gx * TILE_SIZE + TILE_SIZE * 0.5;
        var wy = gy * TILE_SIZE + TILE_SIZE * 0.5;

        var ring = this.add.circle(wx, wy, 14);
        ring.setStrokeStyle(3.5, 0x60a5fa, 0.95);
        ring.isFilled = false;
        ring.setDepth(35);

        this.tweens.add({
          targets: ring,
          scale: 3.1,
          alpha: 0,
          duration: 380,
          ease: 'Cubic.easeOut',
          onComplete: function () { ring.destroy(); }
        });

        if (labelText) {
          this.spawnFloatingText(wx, wy - 20, '✨ ' + labelText, '#93c5fd', 0);
        }

        if (typeof targetGx === 'number' && typeof targetGy === 'number' && (targetGx !== gx || targetGy !== gy)) {
          var tx = targetGx * TILE_SIZE + TILE_SIZE * 0.5;
          var ty = targetGy * TILE_SIZE + TILE_SIZE * 0.5;
          var bolt = this.add.circle(wx, wy, 8, 0x38bdf8, 0.95);
          bolt.setStrokeStyle(2, 0xe0f2fe, 1);
          bolt.setDepth(36);
          var self = this;
          this.tweens.add({
            targets: bolt,
            x: tx,
            y: ty,
            duration: 180,
            ease: 'Quad.easeIn',
            onComplete: function () {
              bolt.destroy();
              self.spawnFloatingText(tx, ty - 16, '☄️ 비전 직격!', '#7dd3fc', 0);
            }
          });
        }
      }

      spawnFloatingText(worldX, worldY, text, color, delayMs) {
        var self = this;
        this.time.delayedCall(delayMs || 0, function () {
          if (!self.scene || !self.add) return;
          var txt = self.add.text(worldX, worldY, text, {
            fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
            fontSize: '13px',
            fontStyle: 'bold',
            color: color || '#ffffff',
            stroke: '#09070f',
            strokeThickness: 4
          }).setOrigin(0.5, 0.5);
          txt.setDepth(40);

          self.tweens.add({
            targets: txt,
            y: worldY - 30,
            alpha: 0,
            duration: 820,
            ease: 'Cubic.easeOut',
            onComplete: function () { txt.destroy(); }
          });
        });
      }

      updatePulseAnimations() {
        var s = 1 + Math.sin(this.pulsePhase) * 0.10;
        var bob = Math.sin(this.pulsePhase * 0.85) * 3.5;

        var rKeys = Object.keys(this.relicBeaconMap);
        for (var i = 0; i < rKeys.length; i++) {
          var rb = this.relicBeaconMap[rKeys[i]];
          if (rb && rb.container.visible) {
            rb.outerRing.setScale(s);
            rb.icon.y = -2 + bob;
          }
        }

        var aKeys = Object.keys(this.auraBeaconMap);
        for (var j = 0; j < aKeys.length; j++) {
          var ab = this.auraBeaconMap[aKeys[j]];
          if (ab && ab.container.visible) {
            ab.waveRing.setScale(1 + Math.sin(this.pulsePhase * 1.2) * 0.16);
          }
        }

        if (this.playerFootRing && this.playerFootRing.visible) {
          this.playerFootRing.setScale(1 + Math.sin(this.pulsePhase * 0.9) * 0.06);
        }

        if (this.autoTargetMarker && this.autoTargetMarker.visible && this.autoTargetRing) {
          this.autoTargetRing.setScale(1 + Math.sin(this.pulsePhase * 1.5) * 0.14);
        }

        var dsKeys = Object.keys(this.dragonSoulFxMap);
        for (var d = 0; d < dsKeys.length; d++) {
          var ds = this.dragonSoulFxMap[dsKeys[d]];
          if (!ds || !ds.container.visible) continue;
          ds.outerRing.setScale(1 + Math.sin(this.pulsePhase * 1.1) * 0.08);
          ds.innerRing.setScale(1 + Math.cos(this.pulsePhase * 1.3) * 0.07);
          for (var o = 0; o < ds.orbs.length; o++) {
            var angle = this.pulsePhase * 0.9 + o * (Math.PI * 0.5);
            ds.orbs[o].setPosition(Math.cos(angle) * 31, Math.sin(angle) * 31);
          }
          ds.crownBg.setScale(1 + Math.sin(this.pulsePhase * 0.85) * 0.04);
        }

        if (this.hiddenBossFx && this.hiddenBossFx.container.visible) {
          this.hiddenBossFx.moonRing.setScale(1 + Math.sin(this.pulsePhase * 0.9) * 0.10);
          for (var ho = 0; ho < this.hiddenBossFx.orbs.length; ho++) {
            var hAngle = -this.pulsePhase * 1.1 + ho * ((Math.PI * 2) / 3);
            this.hiddenBossFx.orbs[ho].setPosition(Math.cos(hAngle) * 44, Math.sin(hAngle) * 44);
          }
        }
      }
    };
  }

  // ============================================================================
  // PUBLIC SCENE CONTROLLER API
  // ============================================================================

  function createGame(containerId, callbacks) {
    if (callbacks) {
      sceneCallbacks.onReady = callbacks.onReady || null;
      sceneCallbacks.onTileClick = callbacks.onTileClick || null;
      sceneCallbacks.onCityClick = callbacks.onCityClick || null;
      sceneCallbacks.onTargetPowerClick = callbacks.onTargetPowerClick || null;
      sceneCallbacks.onTileHover = callbacks.onTileHover || null;
      sceneCallbacks.onTileLongPress = callbacks.onTileLongPress || null;
      sceneCallbacks.onTileOut = callbacks.onTileOut || null;
    }

    if (typeof Phaser === 'undefined' || !BootScene || !WorldScene) {
      return null;
    }

    if (activeGame) {
      return activeGame;
    }

    var parentEl = typeof document !== 'undefined' ? document.getElementById(containerId) : null;
    var initW = (parentEl && parentEl.clientWidth) ? parentEl.clientWidth : 960;
    var initH = (parentEl && parentEl.clientHeight) ? parentEl.clientHeight : 700;

    var config = {
      type: Phaser.AUTO,
      parent: containerId,
      width: Math.max(320, initW),
      height: Math.max(320, initH),
      backgroundColor: '#0c0a14',
      pixelArt: true,
      roundPixels: true,
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.NO_CENTER
      },
      scene: [BootScene, WorldScene]
    };

    activeGame = new Phaser.Game(config);
    return activeGame;
  }

  function getWorldScene() {
    return activeWorldScene;
  }

  return Object.freeze({
    TILE_SIZE: TILE_SIZE,
    BootScene: BootScene,
    WorldScene: WorldScene,
    createGame: createGame,
    getWorldScene: getWorldScene,
    buildClashTooltipData: buildClashTooltipData,
    findNextStepBfs: findNextStepBfs
  });
});
