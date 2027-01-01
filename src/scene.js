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
      combatRole: m.combatRole || null,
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
    if (h.activeBuff) {
      if (h.activeBuff.pierce && kw.indexOf('PIERCE') === -1) kw.push('PIERCE');
      if (h.activeBuff.firstStrike && kw.indexOf('FIRST_STRIKE') === -1) kw.push('FIRST_STRIKE');
      if (h.activeBuff.lifesteal && kw.indexOf('LIFESTEAL') === -1) kw.push('LIFESTEAL');
    }
    var hasShield = Boolean(h.shield || h.hasDivineShield);
    var maxArm = Math.max(0, safeInt(h.maxArmor, 0));
    var arm = Math.max(0, safeInt(h.armor !== undefined ? h.armor : maxArm, maxArm));
    var maxHp = Math.max(1, safeInt(h.maxHp, 20));
    var hp = Math.max(0, safeInt(h.hp, maxHp));
    var buffAtk = (h.tempBuff ? safeInt(h.tempBuff.atk, 0) : 0) + (h.activeBuff ? safeInt(h.activeBuff.bonusAtk, 0) : 0);
    return {
      atk: Math.max(1, safeInt(h.atk, 4) + buffAtk),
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
    var AT = (typeof window !== 'undefined' && window.OtherHeroesAbyssTypes) ? window.OtherHeroesAbyssTypes : null;
    var CT = (typeof window !== 'undefined' && window.OtherHeroesCastleTypes) ? window.OtherHeroesCastleTypes : null;
    var tileMeta = (state.mode === 'ABYSS_DUNGEON' && AT && AT.TILE_META && AT.TILE_META[tileId])
      ? { name: AT.TILE_META[tileId].name, restHeal: 6, passable: AT.TILE_META[tileId].passable }
      : ((state.mode === 'CASTLE_NOSFERATU' && CT && CT.TILE_META && CT.TILE_META[tileId])
        ? { name: CT.TILE_META[tileId].name, restHeal: CT.TILE_META[tileId].restHeal, passable: CT.TILE_META[tileId].passable }
        : (T.TILE_METADATA[tileId] || T.TILE_METADATA[0]));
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
        isClosed: Boolean(city.isClosed),
        isImperialCabinet: Boolean(city.isImperialCabinet),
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
      var affinity = (rival || (monster && monster.combatRole))
        ? T.getAffinityAdvantage(player.combatRole, rival ? rival.combatRole : monster.combatRole)
        : { hasAdvantage: false, isDisadvantaged: false, bonusAtk: 0, ignoreArmor: 0 };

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
        var isAbyssMon = state.mode === 'ABYSS_DUNGEON';
        var isRaid = !isAbyssMon && monster.category === 'CENTRAL_RAID';
        var isHiddenVamp = !isAbyssMon && monster.category === 'HIDDEN_BOSS';
        var isBoss = monster.category === 'WORLD_BOSS' || monster.spriteFrame === T.SPRITE_FRAMES.MONSTER_DRAGON;
        if (isAbyssMon) {
          var vulnNote = monster.vulnerableTurns > 0 ? '⚡ [빈틈 노출! 받는 피해 +35%] · ' : '';
          var weakNote = monster.weakenTurns > 0 ? ('👻 [약화 -' + (monster.weakenAmt || 4) + '공] · ') : '';
          lootHint = vulnNote + weakNote + (monster.id === 'abyss_dragon_boss'
            ? '🐉 최하층 보스 (Phase ' + T.safeInt(state.bossPhase, 1) + ')! 붉은 장판을 질주([F])로 피해 빈틈을 노리세요!'
            : (monster.isGatekeeper
              ? '🔓 층 수호자! 격파 시 계단 봉인 해제 + 👑 심연 유물 3지선다! (+' + T.safeInt(monster.goldReward, 70) + 'G)'
              : ('+' + T.safeInt(monster.goldReward, 20) + 'G · +' + T.safeInt(monster.xpReward, 20) + 'XP')));
        } else {
          lootHint = '+' + T.safeInt(monster.goldReward, 20) + 'G · +' + T.safeInt(monster.xpReward, 20) + 'XP' +
            (isHiddenVamp
              ? ' · 🩸 영구 ⚔️+10 ❤️+25 · +1,000점! ⚠️ 초고난도 히든 챌린지: 펜타곤·다수 영물·용신 버프 없이는 즉사 위험!'
              : (isRaid ? ' · 🔥 막타 시 22턴 용신의 화신 각성!' : (isBoss ? ' · 고급장비 확정 + 👑 보스 수호 영물 획득!' : ' · 장비 드랍 ' + Math.round((monster.gearDropChance || 0) * 100) + '%')));
        }
      }
      if (clash.assistStrike) {
        lootHint = '🤝 연합 협공(+지원타 ' + (clash.assistStrike.hpDamage + clash.assistStrike.armorDamage) + ') · ' + lootHint;
      }

      var targetRefObj = rival || monster;
      result.combatPreview = {
        isRival: Boolean(rival),
        targetId: rival ? rival.id : monster.id,
        targetName: rival ? (rival.fullName || rival.name) : monster.name,
        targetClass: rival ? rival.className : (state.mode === 'ABYSS_DUNGEON'
          ? (monster.id === 'abyss_dragon_boss' ? '심연 최종 보스' : (monster.isGatekeeper ? '층 수호자' : '심연 몬스터'))
          : (monster.category === 'HIDDEN_BOSS' ? '혈월의 진조 (히든 보스)' : (monster.category === 'CENTRAL_RAID' ? '중앙 재앙 레이드' : (monster.category === 'WORLD_BOSS' ? '고대 월드보스' : '야생 몬스터')))),
        targetLevel: rival ? T.safeInt(rival.level, 1) : T.safeInt(monster.tier, 1),
        spriteFrame: T.safeInt(targetRefObj.spriteFrame, 8),
        abyssFrame: typeof targetRefObj.abyssFrame === 'number' ? targetRefObj.abyssFrame : undefined,
        extFrame: typeof targetRefObj.extFrame === 'number' ? targetRefObj.extFrame : undefined,
        playerRoleLabel: T.COMBAT_ROLE_LABELS[player.combatRole] || '',
        targetRoleLabel: (rival || (monster && monster.combatRole))
          ? (T.COMBAT_ROLE_LABELS[rival ? rival.combatRole : monster.combatRole] || '몬스터')
          : '몬스터',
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

  function isStateTilePassable(state, tileId, T) {
    if (state && state.mode === 'ABYSS_DUNGEON') {
      return tileId !== 0 && tileId !== 1 && tileId !== 5;
    }
    if (state && state.mode === 'CASTLE_NOSFERATU') {
      return tileId !== 2 && tileId !== 4;
    }
    return T.isTilePassable(tileId);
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
      if (destFog === T.FOG_STATES.UNEXPLORED || isStateTilePassable(state, destTileId, T) || getAliveMonsterAt(state, targetX, targetY) || getAliveRivalAt(state, targetX, targetY)) {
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
      var passable = fog === T.FOG_STATES.UNEXPLORED || isStateTilePassable(state, tileId, T);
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
        var canWalk = tFog === T.FOG_STATES.UNEXPLORED || isStateTilePassable(state, tId, T);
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

        function loadCastleTilesetAndStart() {
          var cb = (typeof window !== 'undefined' && window.CastleSpriteBundle) ? window.CastleSpriteBundle : null;
          if (!cb || !cb.tilesetDataUri || scene.textures.exists('castle_tileset')) {
            scene.scene.start('WorldScene');
            return;
          }
          var ctImg = new Image();
          ctImg.onload = function () {
            if (!scene.textures.exists('castle_tileset')) {
              scene.textures.addSpriteSheet('castle_tileset', ctImg, {
                frameWidth: cb.tilesetFrameWidth || 64,
                frameHeight: cb.tilesetFrameHeight || 64
              });
            }
            scene.scene.start('WorldScene');
          };
          ctImg.onerror = function () { scene.scene.start('WorldScene'); };
          ctImg.src = cb.tilesetDataUri;
        }

        function loadCastleSpritesAndStart() {
          var cb = (typeof window !== 'undefined' && window.CastleSpriteBundle) ? window.CastleSpriteBundle : null;
          if (!cb || !cb.dataUri || scene.textures.exists('castle_sprites')) {
            loadCastleTilesetAndStart();
            return;
          }
          var csImg = new Image();
          csImg.onload = function () {
            if (!scene.textures.exists('castle_sprites')) {
              scene.textures.addSpriteSheet('castle_sprites', csImg, {
                frameWidth: cb.frameWidth || 96,
                frameHeight: cb.frameHeight || 96
              });
            }
            loadCastleTilesetAndStart();
          };
          csImg.onerror = function () { loadCastleTilesetAndStart(); };
          csImg.src = cb.dataUri;
        }

        function loadAbyssTilesetAndStart() {
          var ab = (typeof window !== 'undefined' && window.AbyssSpriteBundle) ? window.AbyssSpriteBundle : null;
          if (!ab || !ab.tilesetDataUri || scene.textures.exists('abyss_tileset')) {
            loadCastleSpritesAndStart();
            return;
          }
          var tsImg = new Image();
          tsImg.onload = function () {
            if (!scene.textures.exists('abyss_tileset')) {
              scene.textures.addSpriteSheet('abyss_tileset', tsImg, {
                frameWidth: ab.tileFrameWidth || 64,
                frameHeight: ab.tileFrameHeight || 64
              });
            }
            loadCastleSpritesAndStart();
          };
          tsImg.onerror = function () { loadCastleSpritesAndStart(); };
          tsImg.src = ab.tilesetDataUri;
        }

        function loadAbyssAndStart() {
          var ab = (typeof window !== 'undefined' && window.AbyssSpriteBundle) ? window.AbyssSpriteBundle : null;
          if (!ab || !ab.dataUri || scene.textures.exists('abyss_sprites')) {
            loadAbyssTilesetAndStart();
            return;
          }
          var abImg = new Image();
          abImg.onload = function () {
            if (!scene.textures.exists('abyss_sprites')) {
              scene.textures.addSpriteSheet('abyss_sprites', abImg, {
                frameWidth: ab.frameWidth || 96,
                frameHeight: ab.frameHeight || 96
              });
            }
            loadAbyssTilesetAndStart();
          };
          abImg.onerror = function () { loadAbyssTilesetAndStart(); };
          abImg.src = ab.dataUri;
        }

        function loadSanctuaryAndStart() {
          var sancEntry = bundle.PNG_TEXTURES.central_sanctuary_clean;
          if (!sancEntry || !sancEntry.dataUri || scene.textures.exists('central_sanctuary')) {
            loadAbyssAndStart();
            return;
          }
          var sancImg = new Image();
          sancImg.onload = function () {
            if (!scene.textures.exists('central_sanctuary')) {
              scene.textures.addImage('central_sanctuary', sancImg);
            }
            loadAbyssAndStart();
          };
          sancImg.onerror = function () {
            loadAbyssAndStart();
          };
          sancImg.src = sancEntry.dataUri;
        }

        function loadExtAndStart() {
          var extEntry = bundle.PNG_TEXTURES.spritesheet_ext_clean;
          if (!extEntry || !extEntry.dataUri || scene.textures.exists('spritesheet_ext')) {
            loadSanctuaryAndStart();
            return;
          }
          var extImg = new Image();
          extImg.onload = function () {
            if (!scene.textures.exists('spritesheet_ext')) {
              scene.textures.addSpriteSheet('spritesheet_ext', extImg, {
                frameWidth: bundle.SPRITE_EXT_CONFIG ? bundle.SPRITE_EXT_CONFIG.frameWidth : 96,
                frameHeight: bundle.SPRITE_EXT_CONFIG ? bundle.SPRITE_EXT_CONFIG.frameHeight : 96
              });
            }
            loadSanctuaryAndStart();
          };
          extImg.onerror = function () {
            loadSanctuaryAndStart();
          };
          extImg.src = extEntry.dataUri;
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
            loadExtAndStart();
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
        this.abyssStairsMarker = null;
        this.abyssTrapPool = [];
        this.lastAnimatedAbyssFxKey = null;
        this.powerRangeMarkers = [];
        this.currentState = null;
        this.prevEntityPositions = {};
        this.prevEntitySnapshots = {};
        this.lastSyncedTurn = -1;
        this.skillFxTimers = [];
        this.pendingGhostTargets = {};
        this.activeChoreoNodes = [];
        this.skipHopHeroIds = {};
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
        this.emberTick = 0;
        this.sparkleTick = 0;
        this.fogTargetAlphas = [];
        this.initialFogSynced = false;
        this.initialCameraCentered = false;
        this.cameraLockedToPlayer = true;
        this.forceCenterTimers = [];
      }

      resolveEntityTexture(entity, T, fallbackFrame) {
        if (entity && typeof entity.castleFrame === 'number' && this.textures && this.textures.exists('castle_sprites')) {
          return { texture: 'castle_sprites', frame: T.clamp(entity.castleFrame, 0, 3), isExt: true };
        }
        if (entity && typeof entity.abyssFrame === 'number' && this.textures && this.textures.exists('abyss_sprites')) {
          return { texture: 'abyss_sprites', frame: T.clamp(entity.abyssFrame, 0, 3), isExt: true };
        }
        var hasExt = Boolean(this.textures && this.textures.exists('spritesheet_ext'));
        var extF = T && T.SPRITE_EXT_FRAMES ? T.SPRITE_EXT_FRAMES : null;
        if (hasExt && entity) {
          if (typeof entity.extFrame === 'number' && Number.isFinite(entity.extFrame)) {
            return { texture: 'spritesheet_ext', frame: T.clamp(entity.extFrame, 0, 15), isExt: true };
          }
          if (extF) {
            if (entity.category === 'CENTRAL_RAID') {
              return { texture: 'spritesheet_ext', frame: extF.BOSS_BAHAMUT, isExt: true };
            }
            if (entity.category === 'HIDDEN_BOSS') {
              return { texture: 'spritesheet_ext', frame: extF.BOSS_NOSFERATU, isExt: true };
            }
            if (entity.category === 'VAULT_GUARD') {
              return { texture: 'spritesheet_ext', frame: extF.BOSS_VAULT_TITAN, isExt: true };
            }
          }
        }
        var baseFrame = entity && entity.spriteFrame !== undefined ? entity.spriteFrame : fallbackFrame;
        return { texture: 'spritesheet_clean', frame: T.clamp(baseFrame, 0, 15), isExt: false };
      }

      spawnVolcanicEmber() {
        if (!this.scene || !this.add || !this.tweens) return;
        var centerX = 18 * TILE_SIZE;
        var centerY = 18 * TILE_SIZE;
        var spread = TILE_SIZE * 5.2;
        var sx = centerX + (Math.random() * 2 - 1) * spread;
        var sy = centerY + (Math.random() * 2 - 1) * spread * 0.85;
        var isAsh = Math.random() < 0.35;
        var radius = isAsh ? (2 + Math.random() * 2.2) : (2.2 + Math.random() * 2.8);
        var color = isAsh ? 0x9ca3af : (Math.random() < 0.5 ? 0xf97316 : 0xfbbf24);
        var ember = this.add.circle(sx, sy, radius, color, isAsh ? 0.5 : 0.82);
        ember.setDepth(30);
        this.tweens.add({
          targets: ember,
          x: sx + (Math.random() * 2 - 1) * 44,
          y: sy - (48 + Math.random() * 64),
          alpha: 0,
          scale: isAsh ? 0.7 : 0.35,
          duration: 1100 + Math.floor(Math.random() * 750),
          ease: 'Sine.easeOut',
          onComplete: function () { ember.destroy(); }
        });
      }

      spawnCombatPixelVfx(wx, wy, vfxFrame, sizePx, tintHex) {
        if (!this.textures || !this.textures.exists('spritesheet_ext')) return;
        var fx = this.add.image(wx, wy, 'spritesheet_ext', vfxFrame);
        fx.setDisplaySize(sizePx || 72, sizePx || 72);
        fx.setDepth(37);
        fx.setScale(0.55);
        if (tintHex) fx.setTint(tintHex);
        this.tweens.add({
          targets: fx,
          scale: 1.25,
          alpha: 0,
          duration: 340,
          ease: 'Cubic.easeOut',
          onComplete: function () { fx.destroy(); }
        });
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
        this.cameras.main.setZoom(isCompactScreen ? 0.75 : 1.0);
        this.cameras.main.roundPixels = true;

        var resizeSelf = this;
        if (this.scale && typeof this.scale.on === 'function') {
          this.scale.on('resize', function () {
            if (!resizeSelf || !resizeSelf.scene || !resizeSelf.scene.isActive()) return;
            if (resizeSelf.cameraLockedToPlayer && resizeSelf.currentState) {
              resizeSelf.centerOnPlayer(false);
            }
          });
        }

        this.buildTerrainGrid();

        // Hover cursor highlight frame
        this.hoverCursor = this.add.rectangle(0, 0, TILE_SIZE - 2, TILE_SIZE - 2);
        this.hoverCursor.setStrokeStyle(2.5, 0xf3d26b, 0.95);
        this.hoverCursor.isFilled = false;
        this.hoverCursor.setDepth(32);
        this.hoverCursor.setVisible(false);

        // Player beacon rings, additive glow halo, rotating magic crest & 3 orbiting rune motes
        this.playerAuraGlow = this.add.circle(0, 0, 34, 0xfef3c7, 0.26);
        this.playerAuraGlow.setBlendMode(Phaser.BlendModes.ADD);
        this.playerAuraGlow.setDepth(18);
        this.playerAuraGlow.setVisible(false);

        this.playerMagicCrest = this.add.graphics();
        this.playerMagicCrest.setBlendMode(Phaser.BlendModes.ADD);
        this.playerMagicCrest.setDepth(18);
        this.playerMagicCrest.setVisible(false);
        this.lastCrestColorKey = '';

        this.playerFootRingOuter = this.add.circle(0, 0, 34);
        this.playerFootRingOuter.setStrokeStyle(2.4, 0xffb703, 0.85);
        this.playerFootRingOuter.isFilled = false;
        this.playerFootRingOuter.setBlendMode(Phaser.BlendModes.ADD);
        this.playerFootRingOuter.setDepth(18);
        this.playerFootRingOuter.setVisible(false);

        this.playerOrbitOrbs = [];
        for (var oi = 0; oi < 3; oi++) {
          var orb = this.add.circle(0, 0, 3.8, 0xfffbeb, 0.95);
          orb.setBlendMode(Phaser.BlendModes.ADD);
          orb.setDepth(26);
          orb.setVisible(false);
          this.playerOrbitOrbs.push(orb);
        }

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
        this.abyssStairsMarker = null;
        this.abyssTrapPool = [];
        this.lastAnimatedAbyssFxKey = null;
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

        // Grand 16-bit Pixel Art Central Sanctuary Citadel (dedicated AI PNG sprite)
        var sCx = 18 * TILE_SIZE;
        var sCy = 18 * TILE_SIZE;
        var shrineContainer = this.add.container(sCx, sCy);
        shrineContainer.setDepth(9);
        var shrineCenterSprite = null;
        if (this.textures && this.textures.exists('central_sanctuary')) {
          shrineCenterSprite = this.add.image(0, -16, 'central_sanctuary');
          shrineCenterSprite.setDisplaySize(600, 600);
          shrineContainer.add(shrineCenterSprite);
        }
        this.centralSanctuaryDecor = {
          container: shrineContainer,
          centerSprite: shrineCenterSprite
        };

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
        this.fogTargetAlphas = [];
        this.ensureTerrainGridSize(this.mapWidth, this.mapHeight);
      }

      ensureTerrainGridSize(reqW, reqH) {
        var curH = this.tileImages.length;
        var curW = curH > 0 ? this.tileImages[0].length : 0;
        var targetW = Math.max(curW, reqW);
        var targetH = Math.max(curH, reqH);
        if (targetW === curW && targetH === curH) return;

        for (var y = 0; y < targetH; y++) {
          if (!this.tileImages[y]) {
            this.tileImages[y] = [];
            this.fogOverlays[y] = [];
            this.fogTargetAlphas[y] = [];
          }
          for (var x = this.tileImages[y].length; x < targetW; x++) {
            var cx = x * TILE_SIZE + TILE_SIZE * 0.5;
            var cy = y * TILE_SIZE + TILE_SIZE * 0.5;

            var tileImg = this.add.image(cx, cy, 'tileset_clean', 0);
            tileImg.setDisplaySize(TILE_SIZE, TILE_SIZE);
            tileImg.setDepth(1);
            this.tileImages[y].push(tileImg);

            var shroud = this.add.rectangle(cx, cy, TILE_SIZE, TILE_SIZE, 0x0b0914, 0.92);
            shroud.setDepth(16);
            this.fogOverlays[y].push(shroud);
            this.fogTargetAlphas[y].push(0.92);
          }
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
        var step = delta >= 0 ? 0.25 : -0.25;
        var snapped = Math.round((cam.zoom + step) / 0.25) * 0.25;
        var nextZoom = Math.max(0.5, Math.min(1.75, snapped));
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

        function resetAllTouchStates() {
          self.clearLongPressTimer();
          self.pinchState.active = false;
          self.dragState.down = false;
          self.dragState.pointerId = undefined;
          self.dragState.moved = false;
          self.dragState.longPressFired = false;
          if (self.input && self.input.pointer1) self.input.pointer1.isDown = false;
          if (self.input && self.input.pointer2) self.input.pointer2.isDown = false;
        }

        if (typeof window !== 'undefined' && !self._touchSafetyBound) {
          self._touchSafetyBound = true;
          window.addEventListener('touchcancel', resetAllTouchStates, { passive: true });
          window.addEventListener('blur', resetAllTouchStates, { passive: true });
        }

        this.input.on('pointerdown', function (pointer) {
          if (cam.panEffect && cam.panEffect.isRunning) {
            cam.panEffect.reset();
          }
          var p1 = self.input.pointer1;
          var p2 = self.input.pointer2;
          var nativeTouches = (pointer && pointer.event && pointer.event.touches)
            ? pointer.event.touches.length
            : -1;

          // Guard against Phaser ghost-stuck pointer.isDown on mobile browsers
          if (nativeTouches === 1) {
            self.pinchState.active = false;
            if (p1 && p1 !== pointer) p1.isDown = false;
            if (p2 && p2 !== pointer) p2.isDown = false;
          }

          if (p1 && p2 && p1.isDown && p2.isDown && (nativeTouches < 0 || nativeTouches >= 2)) {
            self.clearLongPressTimer();
            self.pinchState.active = true;
            self.pinchState.startDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
            self.pinchState.startZoom = cam.zoom;
            self.dragState.moved = true;
            return;
          }

          self.pinchState.active = false;
          self.dragState.down = true;
          self.dragState.pointerId = pointer.id;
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
          var nativeTouches = (pointer && pointer.event && pointer.event.touches)
            ? pointer.event.touches.length
            : -1;

          if (nativeTouches === 1 && self.pinchState.active) {
            self.pinchState.active = false;
            if (p1 && p1 !== pointer) p1.isDown = false;
            if (p2 && p2 !== pointer) p2.isDown = false;
            self.dragState.down = true;
            self.dragState.pointerId = pointer.id;
            self.dragState.moved = true;
            self.dragState.startX = pointer.x;
            self.dragState.startY = pointer.y;
            self.dragState.camX = cam.scrollX;
            self.dragState.camY = cam.scrollY;
          }

          if (p1 && p2 && p1.isDown && p2.isDown && (nativeTouches < 0 || nativeTouches >= 2)) {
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

          if (self.dragState.down && pointer.isDown && (self.dragState.pointerId === undefined || self.dragState.pointerId === pointer.id)) {
            var dx = pointer.x - self.dragState.startX;
            var dy = pointer.y - self.dragState.startY;
            var dragThreshold = isTouchPointer ? 10 : 8;
            if (!self.dragState.moved && (Math.abs(dx) > dragThreshold || Math.abs(dy) > dragThreshold)) {
              self.dragState.moved = true;
              self.dragState.startX = pointer.x;
              self.dragState.startY = pointer.y;
              self.dragState.camX = cam.scrollX;
              self.dragState.camY = cam.scrollY;
              self.clearLongPressTimer();
              return;
            }
            if (self.dragState.moved) {
              self.cameraLockedToPlayer = false;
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
            var rem = (p1 && p1.isDown && p1.id !== pointer.id) ? p1 : ((p2 && p2.isDown && p2.id !== pointer.id) ? p2 : null);
            self.pinchState.active = false;
            if (rem) {
              self.dragState.down = true;
              self.dragState.pointerId = rem.id;
              self.dragState.moved = true;
              self.dragState.startX = rem.x;
              self.dragState.startY = rem.y;
              self.dragState.camX = cam.scrollX;
              self.dragState.camY = cam.scrollY;
            } else {
              self.dragState.down = false;
              self.dragState.pointerId = undefined;
              self.dragState.moved = false;
            }
            return;
          }

          if (self.dragState.pointerId !== undefined && self.dragState.pointerId !== pointer.id) {
            return;
          }

          var wasDown = self.dragState.down;
          var wasDragged = self.dragState.moved;
          var wasLongPress = self.dragState.longPressFired;
          self.dragState.down = false;
          self.dragState.pointerId = undefined;
          self.dragState.moved = false;
          self.dragState.longPressFired = false;
          if (!wasDown || wasDragged || wasLongPress) return;
          if (!pointer.wasTouch && pointer.button && pointer.button !== 0) return;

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
          self.dragState.pointerId = undefined;
          self.dragState.moved = false;
          self.dragState.longPressFired = false;
        });

        this.input.on('gameout', function () {
          self.clearLongPressTimer();
          self.pinchState.active = false;
          self.dragState.down = false;
          self.dragState.pointerId = undefined;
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
        var isAbyssRange = this.currentState.mode === 'ABYSS_DUNGEON';
        for (var dy = -range; dy <= range; dy++) {
          for (var dx = -range; dx <= range; dx++) {
            var gx = player.x + dx;
            var gy = player.y + dy;
            if (!T.inBounds(gx, gy, this.mapWidth, this.mapHeight)) continue;
            if (isAbyssRange) {
              if (T.manhattanDist(player.x, player.y, gx, gy) > range) continue;
            } else if (T.manhattanDist(player.x, player.y, gx, gy) > range && T.chebyshevDist(player.x, player.y, gx, gy) > range) {
              continue;
            }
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
        if (!this.cameras || !this.cameras.main) return;
        var cam = this.cameras.main;
        var wx = gx * TILE_SIZE + TILE_SIZE * 0.5;
        var wy = gy * TILE_SIZE + TILE_SIZE * 0.5;
        if (smooth) {
          cam.pan(wx, wy, 160, 'Sine.easeOut', true);
        } else {
          if (cam.panEffect && cam.panEffect.isRunning && typeof cam.panEffect.reset === 'function') {
            cam.panEffect.reset();
          }
          cam.centerOn(wx, wy);
          cam.dirty = true;
        }
      }

      centerOnPlayer(smooth) {
        if (!this.currentState) return;
        var player = getPlayerHero(this.currentState);
        if (player) {
          this.cameraLockedToPlayer = true;
          this.centerOnTile(player.x, player.y, smooth);
        }
      }

      schedulePostLayoutRecenter() {
        var self = this;
        if (Array.isArray(this.forceCenterTimers)) {
          for (var i = 0; i < this.forceCenterTimers.length; i++) {
            clearTimeout(this.forceCenterTimers[i]);
          }
          this.forceCenterTimers = [];
        }
        var recenter = function () {
          if (!self || !self.scene || !self.scene.isActive()) return;
          if (!self.cameraLockedToPlayer || !self.currentState) return;
          self.centerOnPlayer(false);
        };
        if (typeof requestAnimationFrame === 'function') {
          requestAnimationFrame(recenter);
        }
        this.forceCenterTimers.push(setTimeout(recenter, 60));
        this.forceCenterTimers.push(setTimeout(recenter, 180));
      }

      /**
       * Synchronizes the entire 36x36 Continent Scene with immutable `state`.
       */
      syncState(state, options) {
        var T = getTypes();
        if (!T || !state) return;
        var opts = options || {};
        if (opts.forceCenter) {
          this.initialFogSynced = false;
          this.prevEntityPositions = {};
          this.prevEntitySnapshots = {};
          this.lastAnimatedAbyssFxKey = null;
          this.lastAnimatedCastleFxKey = null;
          this.lastSyncedTurn = -1;
          this.flushSkillChoreography();
        } else if (this.lastSyncedTurn !== -1 && state.turn !== this.lastSyncedTurn) {
          this.flushSkillChoreography();
        }
        var prevPositions = this.prevEntityPositions || {};
        var prevSnapshots = this.prevEntitySnapshots || {};
        this.currentState = state;

        // Detect dash-driven heroes on this turn so syncUnits doesn't hop/teleport them before the dash slide plays
        this.skipHopHeroIds = {};
        var pDashCheck = getPlayerHero(state);
        if (!opts.skipCombatAnim && pDashCheck && pDashCheck.alive) {
          if (opts.isDashAction) {
            this.skipHopHeroIds[pDashCheck.id] = true;
          } else if (state.mode === 'CASTLE_NOSFERATU' && Array.isArray(state.lastCastleFx)) {
            for (var dfi = 0; dfi < state.lastCastleFx.length; dfi++) {
              var dfx = state.lastCastleFx[dfi];
              if (dfx && (dfx.kind === 'STRIKE_CLEAVE' || dfx.kind === 'STRIKE_PURSUIT') && dfx.toX === pDashCheck.x && dfx.toY === pDashCheck.y) {
                this.skipHopHeroIds[pDashCheck.id] = true;
                break;
              }
            }
          } else if (state.mode === 'ABYSS_DUNGEON' && Array.isArray(state.lastAbyssFx)) {
            for (var afi = 0; afi < state.lastAbyssFx.length; afi++) {
              var afx = state.lastAbyssFx[afi];
              if (afx && afx.type === 'HERO_DASH') {
                this.skipHopHeroIds[pDashCheck.id] = true;
                break;
              }
            }
          }
        }

        // Keep active map dimensions & camera bounds synchronized across 24x24 Abyss, 36x36 Continent, and 64x64 Castle!
        var nextW = T.safeInt(state.width, 36);
        var nextH = T.safeInt(state.height, 36);
        this.ensureTerrainGridSize(nextW, nextH);
        if (this.mapWidth !== nextW || this.mapHeight !== nextH) {
          this.mapWidth = nextW;
          this.mapHeight = nextH;
          if (this.cameras && this.cameras.main) {
            this.cameras.main.setBounds(-TILE_SIZE * 2, -TILE_SIZE * 2, nextW * TILE_SIZE + TILE_SIZE * 4, nextH * TILE_SIZE + TILE_SIZE * 4);
          }
        }

        var player = getPlayerHero(state);

        // 1. Terrain & 3-Stage Fog of War
        var tombIdx = 0;
        var traceIdx = 0;

        var stateW = T.safeInt(state.width, this.mapWidth);
        var stateH = T.safeInt(state.height, this.mapHeight);
        var poolH = this.tileImages.length;
        var poolW = poolH > 0 ? this.tileImages[0].length : 0;

        for (var y = 0; y < poolH; y++) {
          for (var x = 0; x < poolW; x++) {
            var img = this.tileImages[y][x];
            var shroud = this.fogOverlays[y][x];
            if (x >= stateW || y >= stateH) {
              img.setVisible(false);
              shroud.setVisible(false);
              continue;
            }
            img.setVisible(true);
            shroud.setVisible(true);
            var cell = getTileCell(state, x, y);
            var tileId = getTileId(cell);
            var fog = getTileFog(state, x, y, cell);

            var safeFrame = T.clamp(tileId, 0, 15);
            var desiredTex = (state.mode === 'ABYSS_DUNGEON' && this.textures && this.textures.exists('abyss_tileset'))
              ? 'abyss_tileset'
              : ((state.mode === 'CASTLE_NOSFERATU' && this.textures && this.textures.exists('castle_tileset'))
                ? 'castle_tileset'
                : 'tileset_clean');
            if (img.texture && img.texture.key !== desiredTex) {
              img.setTexture(desiredTex, safeFrame);
            } else {
              img.setFrame(safeFrame);
            }

            var worldRelicHere = getUnclaimedWorldRelicAt(state, x, y);
            var targetAlpha = 0;
            var inPoisonCloud = false;
            if (state.mode === 'CASTLE_NOSFERATU' && state.bloodMist && state.bloodMist.damagePerTurn > 0) {
              var bmCx = state.bloodMist.centerX !== undefined ? state.bloodMist.centerX : Math.floor(stateW / 2);
              var bmCy = state.bloodMist.centerY !== undefined ? state.bloodMist.centerY : Math.floor(stateH / 2);
              var bmD = Math.max(Math.abs(x - bmCx), Math.abs(y - bmCy));
              inPoisonCloud = bmD > state.bloodMist.safeRadius;
            }
            var bmFrenzy = Boolean(state.mode === 'CASTLE_NOSFERATU' && state.bloodMoon && state.bloodMoon.active);

            if (fog === T.FOG_STATES.VISIBLE) {
              if (inPoisonCloud) img.setTint(0x65a34e);
              else if (bmFrenzy) img.setTint(0xe8a0a8);
              else img.clearTint();
              targetAlpha = inPoisonCloud ? 0.28 : 0;
            } else if (fog === T.FOG_STATES.EXPLORED) {
              img.setTint(inPoisonCloud ? 0x3b5c2c : 0x6e6a82);
              targetAlpha = inPoisonCloud ? 0.52 : 0.34;
            } else {
              img.setTint(inPoisonCloud ? 0x1d3118 : 0x171426);
              targetAlpha = worldRelicHere ? 0.52 : 0.94;
            }

            var prevAlpha = (this.fogTargetAlphas[y] && this.fogTargetAlphas[y][x] !== undefined)
              ? this.fogTargetAlphas[y][x]
              : shroud.alpha;
            if (this.fogTargetAlphas[y]) {
              this.fogTargetAlphas[y][x] = targetAlpha;
            }
            if (this.initialFogSynced && targetAlpha < prevAlpha - 0.01 && this.tweens) {
              this.tweens.killTweensOf(shroud);
              this.tweens.add({
                targets: shroud,
                alpha: targetAlpha,
                duration: 180,
                ease: 'Sine.easeOut'
              });
            } else {
              if (this.tweens) this.tweens.killTweensOf(shroud);
              shroud.setAlpha(targetAlpha);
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

        this.initialFogSynced = true;

        // 5. Units (Player, Visible AI Rivals, Visible Monsters & Dragons) + Hearthstone Badges
        var sealed = Boolean(state.centralSanctuarySealed);
        if (this.centralSanctuaryDecor) {
          var sd = this.centralSanctuaryDecor;
          if (state.mode === 'ABYSS_DUNGEON' || state.mode === 'CASTLE_NOSFERATU') {
            sd.container.setVisible(false);
          } else {
            var centerVisible = state.grid && state.grid[17] && state.grid[17][17] && state.grid[17][17].fog >= T.FOG_STATES.EXPLORED;
            sd.container.setVisible(Boolean(centerVisible || !sealed));
            if (sd.centerSprite) {
              if (sealed) {
                sd.centerSprite.setTint(0x7c6fa0);
                sd.centerSprite.setAlpha(0.66);
              } else {
                sd.centerSprite.setTint(0x94a3b8);
                sd.centerSprite.setAlpha(0.72);
              }
            }
          }
        }

        this.syncUnits(state, player, T, prevPositions);

        // 5b. Continuous Dragon Soul Avatar Aura FX for visible heroes / player
        this.syncDragonSoulAuras(state, player, T);

        // 5c. Hidden Boss Blood-Moon Aura & Slain Sequence
        this.syncHiddenBossVisuals(state, T);

        // 5d. Stage 2 Abyssal Dungeon Stairs Marker, Telegraph Danger Zones & Active Relic Visual Auras
        this.syncAbyssOverlays(state, T);
        this.syncAbyssHeroAuras(state, player, T);
        this.syncCastleOverlays(state, T);

        // 6. Camera follow & Combat Bump Choreography
        if (player) {
          if (!this.initialCameraCentered || opts.forceCenter) {
            this.initialCameraCentered = true;
            this.cameraLockedToPlayer = true;
            this.centerOnTile(player.x, player.y, false);
            this.schedulePostLayoutRecenter();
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
        } else if (opts.terminalCombat && !opts.skipCombatAnim) {
          // Non-melee fatal death (trap, lava, telegraph AoE, or enemy-turn lethal hit)
          var nonMeleeSig = 'term:' + state.turn + ':' + (opts.terminalCombat.defeatedId || '') + ':' + (opts.terminalCombat.outcome || '');
          if (nonMeleeSig !== this.lastAnimatedCombatKey) {
            this.lastAnimatedCombatKey = nonMeleeSig;
            this.playTerminalCombatSequence(opts.terminalCombat, opts.onTerminalComplete, T, prevPositions);
          }
        }

        // Stage 1 Dash Pursuit high-speed slide + afterimages
        if (opts.isDashAction && !opts.skipCombatAnim && player && player.alive && prevPositions[player.id]) {
          var prevPD = prevPositions[player.id];
          if (prevPD.x !== player.x || prevPD.y !== player.y) {
            var pDashView = this.unitViewMap['hero_' + player.id];
            if (pDashView) {
              this.playDashSlideWithAfterimages(pDashView, prevPD.x, prevPD.y, player.x, player.y, 0xf97316);
            }
          }
        }

        // Stage 1 / Stage 3 Self-Buff Hero Power VFX (unified after syncUnits so ghost targets & caster motions align)
        if (opts.heroPowerFx && !opts.skipCombatAnim) {
          var hpf = opts.heroPowerFx;
          if (typeof hpf.targetX === 'number' && typeof hpf.targetY === 'number' && (hpf.targetX !== hpf.gx || hpf.targetY !== hpf.gy)) {
            this.prepareGhostTargetsForFx(state, prevSnapshots, [{ toX: hpf.targetX, toY: hpf.targetY }]);
          }
          this.playHeroPowerVfx(hpf.gx, hpf.gy, hpf.label, hpf.targetX, hpf.targetY, {
            heroClassId: hpf.heroClassId,
            color: hpf.color
          });
        }

        // Stage 2 Companion Bolts, Heal Waves, Synergy Bursts, Stairs Unseal & Trap VFX
        if (state.mode === 'ABYSS_DUNGEON' && Array.isArray(state.lastAbyssFx) && state.lastAbyssFx.length > 0 && !opts.skipCombatAnim) {
          var fxSig = state.turn + ':' + state.floor + ':' + state.lastAbyssFx.length + ':' + state.lastAbyssFx.map(function (f) { return f.type + (f.x || f.fromX || 0); }).join(',');
          if (fxSig !== this.lastAnimatedAbyssFxKey) {
            this.lastAnimatedAbyssFxKey = fxSig;
            this.prepareGhostTargetsForFx(state, prevSnapshots, state.lastAbyssFx);
            this.playAbyssFx(state.lastAbyssFx, state, T);
          }
        }
        // Stage 3 Archetype & Cursed Relic Active Gimmick VFX (Beat Sequencer + Ghost Impact!)
        if (state.mode === 'CASTLE_NOSFERATU' && Array.isArray(state.lastCastleFx) && state.lastCastleFx.length > 0 && !opts.skipCombatAnim) {
          var cFxSig = state.turn + ':' + state.lastCastleFx.length + ':' + state.lastCastleFx.map(function (f) { return f.kind + (f.x || f.fromX || 0); }).join(',');
          if (cFxSig !== this.lastAnimatedCastleFxKey) {
            this.lastAnimatedCastleFxKey = cFxSig;
            this.prepareGhostTargetsForFx(state, prevSnapshots, state.lastCastleFx);
            this.playCastleFx(state.lastCastleFx, state, T);
          }
        }

        // Snapshot positions & visual frames for next turn's bump & Ghost Impact choreography
        this.lastSyncedTurn = state.turn;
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
        var cities = (state.mode === 'ABYSS_DUNGEON') ? [] : (Array.isArray(state.cityStates) ? state.cityStates : []);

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
          var suzHero = null;
          if (city.isClosed) {
            entry.bg.setStrokeStyle(1.4, 0x64748b, 0.85);
            entry.titleTxt.setText('🔒 ' + shortCityName + ' [폐쇄됨]');
            entry.titleTxt.setColor('#94a3b8');
            entry.subTxt.setVisible(true);
            entry.subTxt.setText('후반 폐쇄');
            entry.subTxt.setColor('#64748b');
            entry.titleTxt.setPosition(0, -5);
            entry.subTxt.setPosition(0, 5);
          } else if (city.isRuined) {
            entry.bg.setStrokeStyle(1.5, 0xe05252, 0.95);
            entry.titleTxt.setText('🔥 ' + shortCityName + ' [폐허]');
            entry.titleTxt.setColor('#fca5a5');
            entry.subTxt.setVisible(true);
            entry.subTxt.setText('재건 ' + T.safeInt(city.ruinedTurnsLeft, 0) + 'T');
            entry.subTxt.setColor('#f87171');
            entry.titleTxt.setPosition(0, -5);
            entry.subTxt.setPosition(0, 5);
          } else {
            suzHero = city.suzerainId ? getHeroById(state, city.suzerainId) : null;
            var isMySuz = Boolean(player && city.suzerainId === player.id);

            var isCoronationActive = Boolean(suzHero && !isMySuz && T.safeInt(suzHero.coronationTurns, 0) > 0);
            entry.bg.setStrokeStyle(isCoronationActive ? 2.2 : (city.isImperialCabinet ? 2.0 : 1.6), isMySuz ? 0x48c78e : (isCoronationActive ? 0xef4444 : borderColor), 0.94);
            entry.titleTxt.setText((isCoronationActive ? '🚨 ' : (city.isImperialCabinet ? '🏛 ' : '')) + shortCityName);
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
          entry.bg.setSize(reqWidth, (city.isClosed || city.isRuined || suzHero) ? 24 : 18);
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
        var relics = (state.mode === 'ABYSS_DUNGEON') ? [] : (Array.isArray(state.worldRelics) ? state.worldRelics : []);

        for (var i = 0; i < relics.length; i++) {
          var wr = relics[i];
          if (!wr || wr.claimed || wr.collected) continue;
          var key = String(wr.id || wr.relicId || (wr.x + ',' + wr.y));
          seen[key] = true;

          var relicDef = T.SPIRIT_RELIC_BY_ID[wr.relicId || wr.id] || wr;
          var relicTex = this.resolveEntityTexture(relicDef, T, T.SPRITE_FRAMES.RELIC_CROWN);
          var entry = this.relicBeaconMap[key];

          if (!entry) {
            var container = this.add.container(0, 0);
            container.setDepth(27);

            var outerRing = this.add.circle(0, 0, 28);
            outerRing.setStrokeStyle(2.5, 0xffd54f, 0.92);
            outerRing.isFilled = false;

            var innerGlow = this.add.circle(0, 0, 20, 0xf59e0b, 0.22);

            var icon = this.add.image(0, -2, relicTex.texture, relicTex.frame);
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

          entry.icon.setTexture(relicTex.texture, relicTex.frame);
          entry.icon.setDisplaySize(48, 48);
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
        var heroes = (state.mode === 'ABYSS_DUNGEON') ? [] : (Array.isArray(state.heroes) ? state.heroes : []);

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

        // Ground contact drop shadow for depth clarity on square tiles
        var groundShadow = this.add.ellipse(0, 22, 34, 11, 0x05040a, 0.42);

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
          groundShadow,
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
          groundShadow: groundShadow,
          tokenFrame: tokenFrame,
          sprite: sprite,
          shieldRing: shieldRing,
          nameBg: nameBg,
          nameTxt: nameTxt,
          lvlOrb: lvlOrb,
          lvlTxt: lvlTxt,
          armorTxt: armorTxt,
          atkTxt: atkTxt,
          hpTxt: hpTxt,
          isBreathingUnit: false,
          breathPhase: Math.random() * Math.PI * 2,
          baseScaleX: 1,
          baseScaleY: 1,
          isHopping: false
        };
        this.unitViewMap[unitKey] = view;
        return view;
      }

      spawnMoveDust(wx, wy) {
        if (!this.scene || !this.add || !this.tweens) return;
        for (var i = 0; i < 2; i++) {
          var ox = (i === 0 ? -7 : 7) + (Math.random() * 4 - 2);
          var oy = 16 + Math.random() * 4;
          var sz = 4 + Math.floor(Math.random() * 2);
          var dust = this.add.rectangle(wx + ox, wy + oy, sz, sz, 0xd6c7a1, 0.72);
          dust.setDepth(18);
          this.tweens.add({
            targets: dust,
            x: wx + ox + (i === 0 ? -8 : 8),
            y: wy + oy - 8 - Math.random() * 5,
            alpha: 0,
            scale: 0.4,
            duration: 240,
            ease: 'Quad.easeOut',
            onComplete: function () { dust.destroy(); }
          });
        }
      }

      spawnTeleportFx(wx, wy, isDeparture) {
        var ringCol = isDeparture ? 0xa855f7 : 0x38bdf8;
        var coreCol = isDeparture ? 0xe9d5ff : 0xe0f2fe;

        var beam = this.add.rectangle(wx, wy - 14, 24, 96, ringCol, 0.42);
        beam.setDepth(32);
        this.tweens.add({
          targets: beam,
          scaleX: 0.15,
          scaleY: 1.35,
          alpha: 0,
          duration: 380,
          ease: 'Cubic.easeOut',
          onComplete: function () { beam.destroy(); }
        });

        var ring = this.add.circle(wx, wy + 6, 14, ringCol, 0.28);
        ring.setStrokeStyle(3, coreCol, 1);
        ring.setDepth(33);
        this.tweens.add({
          targets: ring,
          scaleX: 3.0,
          scaleY: 1.7,
          alpha: 0,
          duration: 620,
          ease: 'Cubic.easeOut',
          onComplete: function () { ring.destroy(); }
        });

        var labelText = this.add.text(wx, wy - 30, isDeparture ? '🌀 텔레포트!' : '✨ 공간이동!', {
          fontFamily: '"Noto Sans KR", sans-serif',
          fontSize: '13px',
          fontStyle: 'bold',
          color: isDeparture ? '#e9d5ff' : '#bae6fd',
          stroke: '#0c0a14',
          strokeThickness: 4
        }).setOrigin(0.5, 0.5).setDepth(36);
        this.tweens.add({
          targets: labelText,
          y: wy - 56,
          alpha: 0,
          duration: 850,
          ease: 'Cubic.easeOut',
          onComplete: function () { labelText.destroy(); }
        });

        for (var i = 0; i < 6; i++) {
          var ang = (Math.PI * 2 * i) / 6;
          var px = wx + Math.cos(ang) * 10;
          var py = wy + Math.sin(ang) * 8;
          var spark = this.add.rectangle(px, py, 4, 4, i % 2 === 0 ? coreCol : ringCol, 0.95);
          spark.setDepth(34);
          this.tweens.add({
            targets: spark,
            x: wx + Math.cos(ang) * 34,
            y: py - 24 - (i % 3) * 8,
            alpha: 0,
            scale: 0.3,
            duration: 360 + i * 25,
            ease: 'Quad.easeOut',
            onComplete: function () { spark.destroy(); }
          });
        }
      }

      moveUnitWithHop(view, prevEntry, newTileX, newTileY, targetWx, targetWy) {
        if (!view || !view.container) return;
        var shouldHop = false;
        var isTeleport = false;
        var dx = 0;
        var prevWx = targetWx;
        var prevWy = targetWy;
        if (prevEntry && (prevEntry.x !== newTileX || prevEntry.y !== newTileY)) {
          dx = newTileX - prevEntry.x;
          var dy = newTileY - prevEntry.y;
          var tileDist = Math.abs(dx) + Math.abs(dy);
          if (dx < 0) view.sprite.setFlipX(true);
          else if (dx > 0) view.sprite.setFlipX(false);

          if (tileDist > 0 && tileDist < 4 && view.container.visible) {
            shouldHop = true;
            prevWx = view.container.x;
            prevWy = view.container.y;
          } else if (tileDist >= 4) {
            var T = getTypes();
            var prevCellVisible = Boolean(
              this.currentState &&
              this.currentState.grid &&
              this.currentState.grid[prevEntry.y] &&
              this.currentState.grid[prevEntry.y][prevEntry.x] &&
              this.currentState.grid[prevEntry.y][prevEntry.x].fog === T.FOG_STATES.VISIBLE
            );
            if (view.container.visible || prevCellVisible) {
              isTeleport = true;
              prevWx = prevEntry.x * TILE_SIZE + TILE_SIZE * 0.5;
              prevWy = prevEntry.y * TILE_SIZE + TILE_SIZE * 0.5;
            }
          }
        }
        if (isTeleport) {
          this.spawnTeleportFx(prevWx, prevWy, true);
          if (view.container.visible) {
            this.spawnTeleportFx(targetWx, targetWy, false);
          }
          view.container.setPosition(targetWx, targetWy);
          view.container.setAlpha(1);
          return;
        }
        view.container.setAlpha(1);

        if (shouldHop && this.tweens) {
          this.tweens.killTweensOf(view.container);
          this.tweens.killTweensOf(view.sprite);
          view.isHopping = true;
          view.sprite.y = -2;
          this.spawnMoveDust(prevWx, prevWy);
          this.tweens.add({
            targets: view.container,
            x: targetWx,
            y: targetWy,
            duration: 130,
            ease: 'Sine.easeOut'
          });
          this.tweens.add({
            targets: view.sprite,
            y: -13,
            duration: 65,
            yoyo: true,
            ease: 'Quad.easeOut',
            onComplete: function () {
              if (view && view.sprite && view.sprite.scene) {
                view.sprite.y = -2;
              }
              if (view) view.isHopping = false;
            }
          });
        } else {
          if (this.tweens) {
            this.tweens.killTweensOf(view.container);
          }
          view.isHopping = false;
          view.sprite.y = -2;
          view.container.setPosition(targetWx, targetWy);
        }
      }

      syncUnits(state, player, T, prevPositions) {
        var activeKeys = {};
        var prevPos = prevPositions || {};

        if (player && player.alive) {
          var pfx = player.x * TILE_SIZE + TILE_SIZE * 0.5;
          var pfy = player.y * TILE_SIZE + TILE_SIZE * 0.5 + 2;
          this.playerFootRing.setPosition(pfx, pfy);
          var eqMeta = (typeof window !== 'undefined' && window.OtherHeroesAchievements)
            ? window.OtherHeroesAchievements.getEquippedCosmetics(player.classId || '')
            : null;
          var auraCfg = eqMeta && eqMeta.footAura ? eqMeta.footAura : null;
          var skinCfg = eqMeta && eqMeta.skin ? eqMeta.skin : null;
          var ringColor = (auraCfg && auraCfg.color) || (skinCfg && skinCfg.auraColor) || 0x52f2a8;
          var ringW = (auraCfg && auraCfg.width) || 3;
          this.playerFootRing.setStrokeStyle(ringW, ringColor, 0.96);
          this.playerFootRing.setVisible(true);

          var hasFlashyCosmetic = Boolean((auraCfg && auraCfg.id !== 'default') || (skinCfg && skinCfg.id !== 'default'));
          this.hasActiveCosmeticSparkle = hasFlashyCosmetic;
          if (this.playerFootRingOuter) this.playerFootRingOuter.setVisible(false);
          if (this.playerAuraGlow) this.playerAuraGlow.setVisible(false);
          if (this.playerMagicCrest) this.playerMagicCrest.setVisible(false);
          if (Array.isArray(this.playerOrbitOrbs)) {
            for (var oi2 = 0; oi2 < this.playerOrbitOrbs.length; oi2++) {
              this.playerOrbitOrbs[oi2].setVisible(false);
            }
          }
        } else {
          this.hasActiveCosmeticSparkle = false;
          this.playerFootRing.setVisible(false);
          if (this.playerFootRingOuter) this.playerFootRingOuter.setVisible(false);
          if (this.playerAuraGlow) this.playerAuraGlow.setVisible(false);
          if (this.playerMagicCrest) this.playerMagicCrest.setVisible(false);
          if (Array.isArray(this.playerOrbitOrbs)) {
            for (var oi3 = 0; oi3 < this.playerOrbitOrbs.length; oi3++) {
              this.playerOrbitOrbs[oi3].setVisible(false);
            }
          }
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
          var isAbyssMode = state.mode === 'ABYSS_DUNGEON';
          var isAbyssDragon = isAbyssMode && mon.id === 'abyss_dragon_boss';
          var isAbyssGatekeeper = isAbyssMode && Boolean(mon.isGatekeeper);
          var isBoss = isRaidBoss || isHiddenBoss || isAbyssDragon || isAbyssGatekeeper || mon.category === 'WORLD_BOSS' || mon.category === 'NOSFERATU_BOSS' || mon.spriteFrame === T.SPRITE_FRAMES.MONSTER_DRAGON;
          var isVault = mon.category === 'VAULT_GUARD';

          var fwM = isRaidBoss ? Math.max(2, T.safeInt(mon.footprintWidth, 2)) : 1;
          var fhM = isRaidBoss ? Math.max(2, T.safeInt(mon.footprintHeight, 2)) : 1;
          var unitWorldX = (mon.x + fwM * 0.5) * TILE_SIZE;
          var unitWorldY = (mon.y + fhM * 0.5) * TILE_SIZE;

          var monPrev = mon.id ? prevPos[mon.id] : null;
          if (!isRaidBoss) {
            this.moveUnitWithHop(mView, monPrev, mon.x, mon.y, unitWorldX, unitWorldY);
          } else {
            mView.container.setPosition(unitWorldX, unitWorldY);
          }
          mView.container.setDepth(isRaidBoss ? 24 : (isAbyssDragon ? 26 : (isHiddenBoss ? 25 : (isBoss || isVault ? 23 : 20))));
          mView.container.setVisible(true);
          mView.isBreathingUnit = isBoss || isVault;

          if (mView.groundShadow) {
            mView.groundShadow.setPosition(0, isRaidBoss ? 48 : (isAbyssDragon ? 36 : (isHiddenBoss ? 29 : 22)));
            mView.groundShadow.setSize(isRaidBoss ? 86 : (isAbyssDragon ? 68 : (isHiddenBoss ? 46 : 34)), isRaidBoss ? 24 : (isAbyssDragon ? 18 : (isHiddenBoss ? 14 : 11)));
          }

          mView.tokenFrame.setRadius(isRaidBoss ? 58 : (isAbyssDragon ? 42 : (isHiddenBoss ? 32 : (isBoss ? 26 : (isVault ? 24 : 22)))));
          mView.tokenFrame.setStrokeStyle(
            isRaidBoss ? 4.2 : (isAbyssDragon ? 3.8 : (isHiddenBoss ? 3.5 : (isBoss ? 2.8 : (isVault ? 2.4 : 1.8)))),
            isAbyssDragon ? 0xa855f7 : (isHiddenBoss ? 0xe11d48 : (isRaidBoss ? 0xdc2626 : (isBoss ? 0xef4444 : (isVault ? 0xfbbf24 : 0x64748b)))),
            0.96
          );

          var monTex = this.resolveEntityTexture(mon, T, T.SPRITE_FRAMES.MONSTER_GOBLIN);
          mView.sprite.setTexture(monTex.texture, monTex.frame);
          mView.sprite.setDisplaySize(
            isRaidBoss ? 124 : (isAbyssDragon ? 96 : (isHiddenBoss ? 72 : (isBoss ? 60 : (isVault ? 54 : 50)))),
            isRaidBoss ? 124 : (isAbyssDragon ? 96 : (isHiddenBoss ? 72 : (isBoss ? 60 : (isVault ? 54 : 50))))
          );
          mView.baseScaleX = mView.sprite.scaleX;
          mView.baseScaleY = mView.sprite.scaleY;
          if (isHiddenBoss && !monTex.isExt) {
            mView.sprite.setTint(0xfda4af);
          } else {
            mView.sprite.clearTint();
          }

          var mCombat = normalizeMonsterCombatant(mon, T);
          mView.shieldRing.setRadius(isRaidBoss ? 60 : (isAbyssDragon ? 44 : (isHiddenBoss ? 34 : 26)));
          mView.shieldRing.setVisible(mCombat.shield);
          mView.auraRing.setRadius(isRaidBoss ? 66 : (isAbyssDragon ? 50 : (isHiddenBoss ? 38 : 29)));
          mView.auraRing.setVisible(isBoss || isVault);
          if (isBoss || isVault) {
            mView.auraRing.setStrokeStyle(
              isRaidBoss ? 3.8 : (isAbyssDragon ? 3.6 : (isHiddenBoss ? 3.2 : 2.4)),
              isAbyssDragon ? 0xc084fc : (isHiddenBoss ? 0xbe123c : (isRaidBoss ? 0xef4444 : (isBoss ? 0xfbbf24 : 0xe879f9))),
              0.92
            );
          }

          var nameOffsetY = isRaidBoss ? -64 : (isAbyssDragon ? -52 : (isHiddenBoss ? -40 : -32));
          mView.nameBg.setPosition(0, nameOffsetY);
          mView.nameTxt.setPosition(0, nameOffsetY);
          if (isBoss || isVault) {
            mView.nameBg.setVisible(true);
            mView.nameTxt.setVisible(true);
            var bossLabel = isAbyssMode
              ? ((mon.vulnerableTurns > 0 ? '⚡취약 ' : '') + (mon.name || (isAbyssDragon ? '🐉 어비스 드래곤' : '수호자')))
              : (isHiddenBoss ? '🦇 진조 노스페라투 [히든]' :
                (isRaidBoss ? '🔥 심연의 재앙룡 바하무트 (2×2)' :
                (isBoss ? '🐉 적룡 보스' : '👑 비고 수호자')));
            mView.nameTxt.setText(bossLabel);
            mView.nameTxt.setColor(isAbyssDragon ? '#e9d5ff' : (isHiddenBoss ? '#fda4af' : (isBoss ? '#fca5a5' : '#fde68a')));
            mView.nameBg.setStrokeStyle(1.4, isAbyssDragon ? 0xa855f7 : (isHiddenBoss ? 0xe11d48 : (isBoss ? 0xef4444 : 0xd4af37)), 0.94);
            mView.nameBg.setSize(Math.max(isRaidBoss ? 118 : (isAbyssDragon ? 114 : (isHiddenBoss ? 124 : 56)), mView.nameTxt.width + 12), isRaidBoss ? 16 : 13);
          } else {
            mView.nameBg.setVisible(false);
            mView.nameTxt.setVisible(false);
          }

          // Top-Left Tier / Boss Gem
          var orbX = isRaidBoss ? -46 : (isAbyssDragon ? -32 : -20);
          var orbTopY = isRaidBoss ? -42 : (isAbyssDragon ? -30 : -18);
          var orbBotY = isRaidBoss ? 46 : (isAbyssDragon ? 34 : 20);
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

          var hWorldX = hero.x * TILE_SIZE + TILE_SIZE * 0.5;
          var hWorldY = hero.y * TILE_SIZE + TILE_SIZE * 0.5;
          if (this.skipHopHeroIds && this.skipHopHeroIds[hero.id]) {
            if (this.tweens) this.tweens.killTweensOf(hView.container);
            hView.isHopping = false;
            hView.sprite.y = -2;
            hView.container.setPosition(hWorldX, hWorldY);
            hView.container.setAlpha(1);
          } else {
            this.moveUnitWithHop(hView, prevPos[hero.id], hero.x, hero.y, hWorldX, hWorldY);
          }
          hView.container.setDepth(isMe ? 25 : 23);
          hView.container.setVisible(true);
          hView.isBreathingUnit = true;
          if (hView.groundShadow) {
            hView.groundShadow.setPosition(0, 22);
            hView.groundShadow.setSize(34, 11);
          }

          var isAbyssAlly = Boolean(hero.isAbyssAlly);
          var truceLeft = !isMe && player && player.truces ? T.safeInt(player.truces[hero.id], 0) : 0;
          var bounty = T.safeInt(hero.notoriety, 0);
          hView.tokenFrame.setRadius(isMe ? 25 : 24);
          hView.tokenFrame.setStrokeStyle(
            isMe ? 2.8 : 2.3,
            isMe ? 0x48c78e : (isAbyssAlly ? 0x34d399 : (truceLeft > 0 ? 0x5aa9e6 : (bounty >= 100 ? 0xe05252 : 0xd4af37))),
            0.98
          );

          if (typeof hero.castleFrame === 'number' && this.textures && this.textures.exists('castle_sprites')) {
            hView.sprite.setTexture('castle_sprites', T.clamp(hero.castleFrame, 0, 3));
          } else if (typeof hero.abyssFrame === 'number' && this.textures && this.textures.exists('abyss_sprites')) {
            hView.sprite.setTexture('abyss_sprites', T.clamp(hero.abyssFrame, 0, 3));
          } else {
            hView.sprite.setTexture('spritesheet_clean', T.clamp(hero.spriteFrame, 0, 15));
          }
          hView.sprite.setDisplaySize(isMe ? 56 : 54, isMe ? 56 : 54);
          hView.baseScaleX = hView.sprite.scaleX;
          hView.baseScaleY = hView.sprite.scaleY;
          var mySkinTint = null;
          if (isMe && typeof window !== 'undefined' && window.OtherHeroesAchievements) {
            var myCos = window.OtherHeroesAchievements.getEquippedCosmetics(hero.classId || '');
            if (myCos && myCos.skin && myCos.skin.tint) mySkinTint = myCos.skin.tint;
          }
          if (mySkinTint) {
            hView.sprite.setTint(mySkinTint);
          } else {
            hView.sprite.clearTint();
          }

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
          var hLvl = T.clamp(hero.level, 1, state.mode === 'ABYSS_DUNGEON' ? 12 : 10);
          var isHighLvl = hLvl >= 7;
          hView.lvlOrb.setFillStyle(isHighLvl ? 0x4338ca : 0x1d4ed8, 0.98);
          hView.lvlOrb.setStrokeStyle(1.9, isHighLvl ? 0xfde047 : 0x93c5fd, 0.98);
          hView.lvlTxt.setText(String(hLvl));
          hView.lvlTxt.setColor(isHighLvl ? '#fef08a' : '#ffffff');

          // [Bottom-Left] Yellow Attack Orb (green buffed text when tempBuff/activeBuff active!)
          var isBuffedAtk = Boolean(
            (hero.tempBuff && T.safeInt(hero.tempBuff.atk, 0) > 0) ||
            (hero.activeBuff && T.safeInt(hero.activeBuff.bonusAtk, 0) > 0)
          );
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
        var T = getTypes();
        var map = {};
        var snaps = {};
        if (state && Array.isArray(state.heroes)) {
          for (var i = 0; i < state.heroes.length; i++) {
            var h = state.heroes[i];
            if (!h) continue;
            map[h.id] = { x: h.x, y: h.y, key: 'hero_' + h.id };
            if (h.alive) {
              var hv = this.unitViewMap['hero_' + h.id];
              var hTex = (hv && hv.sprite && hv.sprite.texture) ? hv.sprite.texture.key : (typeof h.castleFrame === 'number' ? 'castle_sprites' : (typeof h.abyssFrame === 'number' ? 'abyss_sprites' : 'spritesheet_clean'));
              var hFrm = (hv && hv.sprite && hv.sprite.frame) ? Number(hv.sprite.frame.name) : (typeof h.castleFrame === 'number' ? h.castleFrame : (typeof h.abyssFrame === 'number' ? h.abyssFrame : (h.spriteFrame || 0)));
              snaps[h.id] = {
                id: h.id,
                key: 'hero_' + h.id,
                x: h.x,
                y: h.y,
                isHero: true,
                isBoss: false,
                visible: Boolean(hv && hv.container && hv.container.visible),
                texture: hTex,
                frame: Number.isFinite(hFrm) ? hFrm : 0,
                sizePx: h.isPlayer ? 56 : 54,
                flipX: Boolean(hv && hv.sprite && hv.sprite.flipX)
              };
            }
          }
        }
        if (state && Array.isArray(state.monsters)) {
          for (var m = 0; m < state.monsters.length; m++) {
            var mon = state.monsters[m];
            if (!mon || !mon.id) continue;
            map[mon.id] = { x: mon.x, y: mon.y, key: 'mon_' + mon.id };
            if (mon.alive !== false && (typeof mon.hp !== 'number' || mon.hp > 0)) {
              var mv = this.unitViewMap['mon_' + mon.id];
              var resolvedM = T ? this.resolveEntityTexture(mon, T, T.SPRITE_FRAMES.MONSTER_GOBLIN) : { texture: 'spritesheet_clean', frame: mon.spriteFrame || 8 };
              var isBossM = Boolean(mon.isBoss || mon.isGatekeeper || mon.category === 'WORLD_BOSS' || mon.category === 'NOSFERATU_BOSS' || mon.category === 'HIDDEN_BOSS' || mon.category === 'CENTRAL_RAID');
              snaps[mon.id] = {
                id: mon.id,
                key: 'mon_' + mon.id,
                x: mon.x,
                y: mon.y,
                isHero: false,
                isBoss: isBossM,
                visible: Boolean(mv && mv.container && mv.container.visible),
                texture: (mv && mv.sprite && mv.sprite.texture) ? mv.sprite.texture.key : resolvedM.texture,
                frame: (mv && mv.sprite && mv.sprite.frame && Number.isFinite(Number(mv.sprite.frame.name))) ? Number(mv.sprite.frame.name) : resolvedM.frame,
                sizePx: isBossM ? 64 : 50,
                flipX: Boolean(mv && mv.sprite && mv.sprite.flipX)
              };
            }
          }
        }
        this.prevEntityPositions = map;
        this.prevEntitySnapshots = snaps;
      }

      // ============================================================================
      // PLAN A: SKILL CHOREOGRAPHY (GHOST IMPACT, CASTER MOTION, HITSTOP, BEAT QUEUE)
      // ============================================================================

      flushSkillChoreography() {
        if (Array.isArray(this.skillFxTimers)) {
          for (var ti = 0; ti < this.skillFxTimers.length; ti++) {
            var ev = this.skillFxTimers[ti];
            if (ev && typeof ev.remove === 'function') ev.remove(false);
          }
          this.skillFxTimers = [];
        }
        if (this.pendingGhostTargets) {
          var gKeys = Object.keys(this.pendingGhostTargets);
          for (var gk = 0; gk < gKeys.length; gk++) {
            var arr = this.pendingGhostTargets[gKeys[gk]];
            if (!Array.isArray(arr)) continue;
            for (var gi = 0; gi < arr.length; gi++) {
              var gItem = arr[gi];
              if (gItem && gItem.container && gItem.container.scene) gItem.container.destroy();
            }
          }
          this.pendingGhostTargets = {};
        }
        if (Array.isArray(this.activeChoreoNodes)) {
          for (var ni = 0; ni < this.activeChoreoNodes.length; ni++) {
            var nd = this.activeChoreoNodes[ni];
            if (nd && nd.scene && typeof nd.destroy === 'function') nd.destroy();
          }
          this.activeChoreoNodes = [];
        }
      }

      scheduleSkillFx(delayMs, fn) {
        if (typeof fn !== 'function') return;
        if (!delayMs || delayMs <= 0 || !this.time) {
          fn();
          return;
        }
        var self = this;
        var timer = this.time.delayedCall(delayMs, function () {
          if (!self || !self.scene || !self.scene.isActive()) return;
          fn();
        });
        this.skillFxTimers.push(timer);
      }

      prepareGhostTargetsForFx(state, prevSnapshots, fxList) {
        if (!state || !prevSnapshots || !Array.isArray(fxList) || !this.add || !this.textures) return;
        var aliveIds = {};
        if (Array.isArray(state.heroes)) {
          for (var hi = 0; hi < state.heroes.length; hi++) {
            if (state.heroes[hi] && state.heroes[hi].alive) aliveIds[state.heroes[hi].id] = true;
          }
        }
        if (Array.isArray(state.monsters)) {
          for (var mi = 0; mi < state.monsters.length; mi++) {
            var m = state.monsters[mi];
            if (m && m.alive !== false && (typeof m.hp !== 'number' || m.hp > 0)) aliveIds[m.id] = true;
          }
        }

        // Gather all tile coordinates involved in this turn's FX
        var touchedCoords = {};
        var markCoord = function (x, y) {
          if (typeof x === 'number' && typeof y === 'number') touchedCoords[x + ',' + y] = true;
        };
        for (var i = 0; i < fxList.length; i++) {
          var fx = fxList[i];
          if (!fx) continue;
          markCoord(fx.x, fx.y);
          markCoord(fx.toX, fx.toY);
          if (Array.isArray(fx.targets)) {
            for (var t = 0; t < fx.targets.length; t++) {
              if (fx.targets[t]) markCoord(fx.targets[t].x, fx.targets[t].y);
            }
          }
          if (Array.isArray(fx.path)) {
            for (var p = 0; p < fx.path.length; p++) {
              if (fx.path[p]) markCoord(fx.path[p].x, fx.path[p].y);
            }
          }
          if (Array.isArray(fx.rayEnds)) {
            for (var r = 0; r < fx.rayEnds.length; r++) {
              if (fx.rayEnds[r]) markCoord(fx.rayEnds[r].x, fx.rayEnds[r].y);
            }
          }
        }

        var self = this;
        var sIds = Object.keys(prevSnapshots);
        for (var k = 0; k < sIds.length; k++) {
          var snap = prevSnapshots[sIds[k]];
          if (!snap || !snap.visible || aliveIds[snap.id]) continue;
          if (snap.id === state.playerId) continue;
          var coordKey = snap.x + ',' + snap.y;
          if (!touchedCoords[coordKey]) continue;
          if (!this.textures.exists(snap.texture)) continue;

          var wx = snap.x * TILE_SIZE + TILE_SIZE * 0.5;
          var wy = snap.y * TILE_SIZE + TILE_SIZE * 0.5;
          var container = this.add.container(wx, wy).setDepth(24);
          var shadow = this.add.ellipse(0, 22, 32, 10, 0x05030a, 0.45);
          var spr = this.add.sprite(0, -2, snap.texture, snap.frame);
          spr.setDisplaySize(snap.sizePx || 50, snap.sizePx || 50);
          if (snap.flipX) spr.setFlipX(true);
          container.add([shadow, spr]);

          var ghostObj = {
            id: snap.id,
            x: snap.x,
            y: snap.y,
            container: container,
            sprite: spr,
            baseScaleX: spr.scaleX,
            baseScaleY: spr.scaleY,
            isHero: snap.isHero,
            isBoss: snap.isBoss,
            claimed: false
          };
          if (!this.pendingGhostTargets[coordKey]) this.pendingGhostTargets[coordKey] = [];
          this.pendingGhostTargets[coordKey].push(ghostObj);
          this.activeChoreoNodes.push(container);

          // Failsafe dissolve so no ghost can ever linger if unhit
          (function (gRef) {
            self.scheduleSkillFx(460, function () {
              if (gRef && !gRef.claimed) {
                self.shatterGhostNode(gRef, 0, -1, 0xfde047);
              }
            });
          })(ghostObj);
        }
      }

      shatterGhostNode(ghostObj, dirX, dirY, tintHex) {
        if (!ghostObj || ghostObj.claimed) return;
        ghostObj.claimed = true;
        var container = ghostObj.container;
        var spr = ghostObj.sprite;
        if (!container || !container.scene || !spr || !spr.scene) return;
        var self = this;
        var wx = container.x;
        var wy = container.y;
        var col = typeof tintHex === 'number' ? tintHex : 0xfde047;

        // 55ms Hitstop freeze: bright white impact flash + squash
        spr.setTintFill(0xffffff);
        spr.setScale(ghostObj.baseScaleX * 1.24, ghostObj.baseScaleY * 0.78);

        this.scheduleSkillFx(55, function () {
          if (!container || !container.scene || !spr || !spr.scene) return;
          spr.setTint(col);
          // Pixel shard shatter burst
          var shardCount = ghostObj.isHero || ghostObj.isBoss ? 12 : 8;
          for (var si = 0; si < shardCount; si++) {
            var ang = (Math.PI * 2 * si) / shardCount + ((si % 3) - 1) * 0.16;
            var speed = (ghostObj.isHero || ghostObj.isBoss ? 44 : 32) + ((si * 17) % 18);
            var sz = (si % 2 === 0) ? 5 : 4;
            var shard = self.add.rectangle(wx, wy, sz, sz, si % 3 === 0 ? 0xffffff : col, 0.98).setDepth(42);
            self.tweens.add({
              targets: shard,
              x: wx + Math.cos(ang) * speed + dirX * 14,
              y: wy + Math.sin(ang) * speed + dirY * 14 - 8,
              alpha: 0,
              scale: 0.25,
              duration: 240 + (si % 3) * 40,
              ease: 'Cubic.easeOut',
              onComplete: function () { shard.destroy(); }
            });
          }
          self.tweens.add({
            targets: container,
            x: wx + dirX * 14,
            y: wy + dirY * 14 - 6,
            alpha: 0,
            scaleX: 0.75,
            scaleY: 1.22,
            duration: 165,
            ease: 'Cubic.easeOut',
            onComplete: function () {
              if (container && container.scene) container.destroy();
            }
          });
        });
      }

      playDirectionalCameraKick(fromWx, fromWy, toWx, toWy, strengthPx) {
        if (!this.cameras || !this.cameras.main || !this.tweens) return;
        var cam = this.cameras.main;
        var dx = toWx - fromWx;
        var dy = toWy - fromWy;
        var len = Math.hypot(dx, dy);
        var nx = len > 0.001 ? dx / len : 0;
        var ny = len > 0.001 ? dy / len : 1;
        var px = Math.min(8, Math.max(2, Number(strengthPx) || 4));
        var kickX = nx * px;
        var kickY = ny * px;
        // Quick directional nudge + Back.Out spring back (keeps follow/pan intact)
        var baseX = cam.scrollX;
        var baseY = cam.scrollY;
        if (this.camKickTween && typeof this.camKickTween.stop === 'function') {
          this.camKickTween.stop();
        }
        cam.scrollX = baseX + kickX;
        cam.scrollY = baseY + kickY;
        this.camKickTween = this.tweens.add({
          targets: cam,
          scrollX: baseX,
          scrollY: baseY,
          duration: 115,
          ease: 'Back.Out'
        });
      }

      playDashSlideWithAfterimages(view, fromGx, fromGy, toGx, toGy, tintHex) {
        if (!view || !view.container || !view.sprite || !this.tweens) return;
        var sx = fromGx * TILE_SIZE + TILE_SIZE * 0.5;
        var sy = fromGy * TILE_SIZE + TILE_SIZE * 0.5;
        var ex = toGx * TILE_SIZE + TILE_SIZE * 0.5;
        var ey = toGy * TILE_SIZE + TILE_SIZE * 0.5;
        if (ex < sx) view.sprite.setFlipX(true);
        else if (ex > sx) view.sprite.setFlipX(false);

        var col = typeof tintHex === 'number' ? tintHex : 0xf97316;
        var self = this;
        var baseSX = view.baseScaleX || view.sprite.scaleX;
        var baseSY = view.baseScaleY || view.sprite.scaleY;

        this.tweens.killTweensOf(view.container);
        this.tweens.killTweensOf(view.sprite);
        view.isHopping = true;
        view.container.setPosition(sx, sy);
        view.sprite.setPosition(0, -2);
        view.sprite.setScale(baseSX * 1.18, baseSY * 0.86);

        // Spawn 4 crisp sprite afterimages along the dash trajectory
        var texKey = view.sprite.texture ? view.sprite.texture.key : null;
        var frmName = view.sprite.frame ? view.sprite.frame.name : 0;
        var ghosts = 4;
        if (texKey && this.textures && this.textures.exists(texKey)) {
          for (var gi = 0; gi < ghosts; gi++) {
            (function (idx) {
              var frac = idx / ghosts;
              var gx = sx + (ex - sx) * frac;
              var gy = sy + (ey - sy) * frac - 2;
              self.scheduleSkillFx(idx * 20, function () {
                if (!self.add || !self.tweens) return;
                var img = self.add.sprite(gx, gy, texKey, frmName);
                img.setDisplaySize(view.sprite.displayWidth, view.sprite.displayHeight);
                img.setFlipX(view.sprite.flipX);
                img.setTint(col);
                img.setAlpha(0.58 - idx * 0.08);
                img.setDepth(23);
                self.activeChoreoNodes.push(img);
                self.tweens.add({
                  targets: img,
                  alpha: 0,
                  scaleX: img.scaleX * 0.92,
                  scaleY: img.scaleY * 0.92,
                  duration: 210,
                  ease: 'Cubic.easeOut',
                  onComplete: function () { if (img && img.scene) img.destroy(); }
                });
              });
            })(gi);
          }
        }

        // Fast linear-out slide + landing squash settle
        this.tweens.add({
          targets: view.container,
          x: ex,
          y: ey,
          duration: 95,
          ease: 'Cubic.easeOut',
          onComplete: function () {
            if (!view || !view.sprite || !view.sprite.scene) return;
            view.sprite.setScale(baseSX * 1.14, baseSY * 0.88);
            self.tweens.add({
              targets: view.sprite,
              scaleX: baseSX,
              scaleY: baseSY,
              duration: 95,
              ease: 'Back.Out',
              onComplete: function () {
                if (view) view.isHopping = false;
              }
            });
          }
        });
      }

      findLiveUnitViewAt(gx, gy, excludeHeroId) {
        if (!this.currentState) return null;
        if (Array.isArray(this.currentState.monsters)) {
          for (var m = 0; m < this.currentState.monsters.length; m++) {
            var mon = this.currentState.monsters[m];
            if (!mon || mon.alive === false || (typeof mon.hp === 'number' && mon.hp <= 0)) continue;
            if (mon.x === gx && mon.y === gy) {
              var mv = this.unitViewMap['mon_' + (mon.id || (mon.x + '_' + mon.y))];
              if (mv && mv.container && mv.container.visible) return mv;
            }
          }
        }
        if (Array.isArray(this.currentState.heroes)) {
          for (var h = 0; h < this.currentState.heroes.length; h++) {
            var hr = this.currentState.heroes[h];
            if (!hr || !hr.alive || (excludeHeroId && hr.id === excludeHeroId)) continue;
            if (hr.x === gx && hr.y === gy) {
              var hv = this.unitViewMap['hero_' + hr.id];
              if (hv && hv.container && hv.container.visible) return hv;
            }
          }
        }
        return null;
      }

      playCasterActionMotion(casterGx, casterGy, style, targetGx, targetGy, tintHex) {
        if (!this.currentState || !this.tweens) return;
        var casterView = null;
        var player = getPlayerHero(this.currentState);
        if (player && player.alive && player.x === casterGx && player.y === casterGy) {
          casterView = this.unitViewMap['hero_' + player.id];
        } else if (Array.isArray(this.currentState.heroes)) {
          for (var i = 0; i < this.currentState.heroes.length; i++) {
            var hr = this.currentState.heroes[i];
            if (hr && hr.alive && hr.x === casterGx && hr.y === casterGy) {
              casterView = this.unitViewMap['hero_' + hr.id];
              break;
            }
          }
        }
        if (!casterView || !casterView.container || !casterView.container.visible || !casterView.sprite) return;
        if (casterView.isHopping) return;

        var spr = casterView.sprite;
        var baseSX = casterView.baseScaleX || spr.scaleX;
        var baseSY = casterView.baseScaleY || spr.scaleY;
        var self = this;

        if (typeof targetGx === 'number' && targetGx !== casterGx) {
          spr.setFlipX(targetGx < casterGx);
        }

        if (style === 'RECOIL') {
          var dx = (typeof targetGx === 'number' ? targetGx : casterGx) - casterGx;
          var dy = (typeof targetGy === 'number' ? targetGy : casterGy) - casterGy;
          var len = Math.hypot(dx, dy) || 1;
          var nx = dx / len;
          var ny = dy / len;
          var originX = casterView.container.x;
          var originY = casterView.container.y;

          // Muzzle flash pixel cross in front of caster
          var mx = originX + nx * 18;
          var my = originY + ny * 18 - 4;
          var flashCol = typeof tintHex === 'number' ? tintHex : 0x7dd3fc;
          var mH = this.add.rectangle(mx, my, 18, 4, 0xffffff, 0.96).setStrokeStyle(1, flashCol, 0.95).setDepth(42);
          var mV = this.add.rectangle(mx, my, 4, 18, 0xffffff, 0.96).setStrokeStyle(1, flashCol, 0.95).setDepth(42);
          this.tweens.add({
            targets: [mH, mV],
            scale: 1.55,
            alpha: 0,
            duration: 120,
            ease: 'Cubic.easeOut',
            onComplete: function () { mH.destroy(); mV.destroy(); }
          });

          // Snap forward -> kick back recoil -> spring settle
          this.tweens.killTweensOf(casterView.container);
          this.tweens.add({
            targets: casterView.container,
            x: originX - nx * 7,
            y: originY - ny * 7,
            duration: 55,
            ease: 'Quad.easeOut',
            onComplete: function () {
              if (!casterView || !casterView.container || !casterView.container.scene) return;
              self.tweens.add({
                targets: casterView.container,
                x: originX,
                y: originY,
                duration: 115,
                ease: 'Back.Out'
              });
            }
          });
          spr.setScale(baseSX * 1.12, baseSY * 0.90);
          this.tweens.add({
            targets: spr,
            scaleX: baseSX,
            scaleY: baseSY,
            duration: 130,
            ease: 'Back.Out'
          });
        } else {
          // CAST_PULSE: crouch squash -> stretch burst + tint flash -> settle
          var col = typeof tintHex === 'number' ? tintHex : 0xfef08a;
          spr.setTintFill(col);
          this.scheduleSkillFx(65, function () {
            if (spr && spr.scene) spr.clearTint();
          });
          this.tweens.killTweensOf(spr);
          spr.setScale(baseSX * 1.18, baseSY * 0.80);
          spr.y = 2;
          this.tweens.add({
            targets: spr,
            scaleX: baseSX * 0.90,
            scaleY: baseSY * 1.16,
            y: -9,
            duration: 75,
            ease: 'Quad.easeOut',
            onComplete: function () {
              if (!spr || !spr.scene) return;
              self.tweens.add({
                targets: spr,
                scaleX: baseSX,
                scaleY: baseSY,
                y: -2,
                duration: 115,
                ease: 'Back.Out'
              });
            }
          });
        }
      }

      triggerTargetImpact(gx, gy, fromGx, fromGy, opts) {
        if (typeof gx !== 'number' || typeof gy !== 'number') return;
        var o = opts || {};
        var col = typeof o.color === 'number' ? o.color : 0xfde047;
        var fx = (typeof fromGx === 'number' ? fromGx : gx);
        var fy = (typeof fromGy === 'number' ? fromGy : gy);
        var dx = gx - fx;
        var dy = gy - fy;
        var len = Math.hypot(dx, dy);
        var nx = len > 0.001 ? dx / len : 0;
        var ny = len > 0.001 ? dy / len : -1;
        var wx = gx * TILE_SIZE + TILE_SIZE * 0.5;
        var wy = gy * TILE_SIZE + TILE_SIZE * 0.5;
        var fwx = fx * TILE_SIZE + TILE_SIZE * 0.5;
        var fwy = fy * TILE_SIZE + TILE_SIZE * 0.5;
        var self = this;

        // 1. Check Ghost Target (unit slain by this skill!)
        var coordKey = gx + ',' + gy;
        var ghostArr = this.pendingGhostTargets && this.pendingGhostTargets[coordKey];
        if (Array.isArray(ghostArr) && ghostArr.length > 0) {
          var hitGhost = false;
          for (var gi = 0; gi < ghostArr.length; gi++) {
            if (ghostArr[gi] && !ghostArr[gi].claimed) {
              this.shatterGhostNode(ghostArr[gi], nx, ny, col);
              hitGhost = true;
            }
          }
          if (hitGhost) {
            if (o.cameraKick !== false) {
              this.playDirectionalCameraKick(fwx, fwy, wx, wy, o.heavy ? 6.5 : 4.5);
            }
            return;
          }
        }

        // 2. Living Unit Hit Flash + 40ms Impact Squash + Directional Knockback Recoil
        var liveView = this.findLiveUnitViewAt(gx, gy, o.excludeHeroId);
        if (!liveView || !liveView.container || !liveView.sprite) return;
        var spr = liveView.sprite;
        var baseSX = liveView.baseScaleX || spr.scaleX;
        var baseSY = liveView.baseScaleY || spr.scaleY;
        var origX = liveView.container.x;
        var origY = liveView.container.y;

        spr.setTintFill(0xffffff);
        spr.setScale(baseSX * 1.16, baseSY * 0.85);

        this.scheduleSkillFx(42, function () {
          if (!liveView || !liveView.container || !liveView.container.scene || !spr || !spr.scene) return;
          spr.setTint(0xff6b6b);
          self.tweens.killTweensOf(liveView.container);
          self.tweens.add({
            targets: liveView.container,
            x: origX + nx * (o.heavy ? 9 : 6.5),
            y: origY + ny * (o.heavy ? 9 : 6.5),
            duration: 48,
            ease: 'Quad.easeOut',
            onComplete: function () {
              if (!liveView || !liveView.container || !liveView.container.scene) return;
              self.tweens.add({
                targets: liveView.container,
                x: origX,
                y: origY,
                duration: 140,
                ease: 'Back.Out'
              });
            }
          });
          self.tweens.add({
            targets: spr,
            scaleX: baseSX,
            scaleY: baseSY,
            duration: 135,
            ease: 'Back.Out'
          });
        });

        this.scheduleSkillFx(115, function () {
          if (spr && spr.scene) spr.clearTint();
        });

        if (o.heavy && o.cameraKick !== false) {
          this.playDirectionalCameraKick(fwx, fwy, wx, wy, 3.8);
        }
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
        var clearFlash = function () {
          if (typeof document !== 'undefined' && document.body) {
            document.body.classList.remove('death-hit-flash');
          }
        };
        sequence.finish = function () {
          if (sequence.finished) return;
          sequence.finished = true;
          clearFlash();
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
        var isDefeat = info.outcome === 'DEFEAT';
        var totalDuration = prefersReducedMotion ? 2600 : 5000;
        var hitTime = prefersReducedMotion ? 60 : 220;
        var fallTime = prefersReducedMotion ? 160 : 420;
        var wx = fallen.x * TILE_SIZE + TILE_SIZE * 0.5;
        var wy = fallen.y * TILE_SIZE + TILE_SIZE * 0.5;
        var audio = getAudio();

        // Phase 1 (0~220ms): Focus camera on fallen unit & lunge attacker
        this.centerOnTile(fallen.x, fallen.y, true);

        var shadow = this.add.ellipse(wx, wy + 12, 36, 12, 0x05040a, 0.52);
        shadow.setDepth(30);
        var fallenUseCastle = typeof fallen.castleFrame === 'number' && this.textures && this.textures.exists('castle_sprites');
        var fallenUseAbyss = !fallenUseCastle && typeof fallen.abyssFrame === 'number' && this.textures && this.textures.exists('abyss_sprites');
        var fallenSprite = this.add.image(
          wx,
          wy,
          fallenUseCastle ? 'castle_sprites' : (fallenUseAbyss ? 'abyss_sprites' : 'spritesheet_clean'),
          fallenUseCastle ? T.clamp(fallen.castleFrame, 0, 3) : (fallenUseAbyss ? T.clamp(fallen.abyssFrame, 0, 3) : T.clamp(fallen.spriteFrame, 0, 15))
        );
        fallenSprite.setDisplaySize(56, 56);
        fallenSprite.setOrigin(0.5, 0.66);
        fallenSprite.setDepth(32);
        sequence.objects.push(shadow, fallenSprite);

        var attackerId = (info.killerId && info.killerId !== fallen.id)
          ? info.killerId
          : (result.attackerId && result.attackerId !== fallen.id ? result.attackerId : null);
        var attackerName = info.killerName || result.attackerName || '';
        var attackerView = attackerId ? (this.unitViewMap['hero_' + attackerId] || this.unitViewMap['mon_' + attackerId]) : null;
        var attackStart = (attackerId && prevPositions) ? prevPositions[attackerId] : null;
        var knockDirX = 1;
        var knockDirY = 0.25;

        if (attackerId) {
          var finalAttacker = null;
          var currentHeroes = this.currentState && this.currentState.heroes ? this.currentState.heroes : [];
          var currentMonsters = this.currentState && this.currentState.monsters ? this.currentState.monsters : [];
          for (var ah = 0; ah < currentHeroes.length && !finalAttacker; ah++) {
            if (currentHeroes[ah] && currentHeroes[ah].id === attackerId) finalAttacker = currentHeroes[ah];
          }
          for (var am = 0; am < currentMonsters.length && !finalAttacker; am++) {
            if (currentMonsters[am] && currentMonsters[am].id === attackerId) finalAttacker = currentMonsters[am];
          }
          var startTileX = attackStart ? attackStart.x : (finalAttacker ? finalAttacker.x : null);
          var startTileY = attackStart ? attackStart.y : (finalAttacker ? finalAttacker.y : null);
          if (startTileX !== null && startTileY !== null) {
            var startX = startTileX * TILE_SIZE + TILE_SIZE * 0.5;
            var startY = startTileY * TILE_SIZE + TILE_SIZE * 0.5;
            var endX = finalAttacker ? finalAttacker.x * TILE_SIZE + TILE_SIZE * 0.5 : startX;
            var endY = finalAttacker ? finalAttacker.y * TILE_SIZE + TILE_SIZE * 0.5 : startY;
            var dkx = wx - startX;
            var dky = wy - startY;
            var dlen = Math.sqrt(dkx * dkx + dky * dky);
            if (dlen > 1) {
              knockDirX = dkx / dlen;
              knockDirY = dky / dlen;
            }

            if (attackerView && attackerView.container && attackerView.container.visible) {
              var lungeRatio = dlen > TILE_SIZE * 2.5 ? 0.28 : 0.62;
              var lungeX = startX + (wx - startX) * lungeRatio;
              var lungeY = startY + (wy - startY) * lungeRatio;
              attackerView.container.setPosition(startX, startY);
              this.tweens.add({
                targets: attackerView.container,
                x: lungeX,
                y: lungeY,
                duration: prefersReducedMotion ? 55 : 185,
                yoyo: true,
                ease: 'Cubic.easeInOut',
                onComplete: function () {
                  if (attackerView.container && attackerView.container.scene) {
                    attackerView.container.setPosition(endX, endY);
                  }
                }
              });
            }
          }
        }

        // Phase 2 (220~420ms): Lethal impact VFX, shockwave, red screen flash, damage text & SFX
        sequence.events.push(this.time.delayedCall(hitTime, function () {
          if (sequence.finished) return;
          if (audio) audio.playBumpHit();
          if (!prefersReducedMotion && self.cameras && self.cameras.main) {
            self.cameras.main.shake(220, 0.0085);
          }

          if (isDefeat && typeof document !== 'undefined' && document.body) {
            document.body.classList.remove('death-hit-flash');
            void document.body.offsetWidth;
            document.body.classList.add('death-hit-flash');
            sequence.events.push(self.time.delayedCall(420, clearFlash));
          }

          if (fallenSprite.scene) {
            fallenSprite.setTintFill(0xff5252);
          }

          // Expanding shockwave ring
          var ringColor = isDefeat ? 0xef4444 : 0xfde047;
          var shockRing = self.add.circle(wx, wy, 14, ringColor, 0.28);
          shockRing.setStrokeStyle(4, isDefeat ? 0xffa8a8 : 0xfff5c0, 0.95);
          shockRing.setDepth(35);
          sequence.objects.push(shockRing);
          self.tweens.add({
            targets: shockRing,
            scale: 3.4,
            alpha: 0,
            duration: prefersReducedMotion ? 160 : 320,
            ease: 'Cubic.easeOut'
          });

          // Large 16-bit Pixel VFX popup
          if (T.SPRITE_EXT_FRAMES) {
            var idStr = String(attackerId || '');
            var nameStr = String(attackerName || '');
            var isVamp = idStr.indexOf('vampire') !== -1 || nameStr.indexOf('노스페라투') !== -1;
            var isDragon = Boolean(info.isBreath) ||
              idStr.indexOf('bahamut') !== -1 || idStr.indexOf('dragon') !== -1 ||
              nameStr.indexOf('바하무트') !== -1 || nameStr.indexOf('적룡') !== -1;
            var vfxFrame = isVamp
              ? T.SPRITE_EXT_FRAMES.VFX_BLOOD_BATS
              : (isDragon ? T.SPRITE_EXT_FRAMES.VFX_DRAGON_FIRE : T.SPRITE_EXT_FRAMES.VFX_PIXEL_SLASH);
            self.spawnCombatPixelVfx(wx, wy, vfxFrame, isDragon ? 116 : 96, null);
          }

          // Large bold red damage text
          var dmgVal = Number(info.damageDealt) || 0;
          var dmgLabel = isDefeat ? (dmgVal > 0 ? '-' + dmgVal : '치명타!') : '격파!';
          var dmgText = self.add.text(wx, wy - 20, dmgLabel, {
            fontFamily: 'Pretendard, Malgun Gothic, sans-serif',
            fontSize: '28px',
            fontStyle: 'bold',
            color: isDefeat ? '#ff4d5e' : '#fde047',
            stroke: '#12080d',
            strokeThickness: 6
          });
          dmgText.setOrigin(0.5, 0.5);
          dmgText.setDepth(40);
          dmgText.setScale(0.6);
          sequence.objects.push(dmgText);
          self.tweens.add({
            targets: dmgText,
            y: wy - 64,
            scale: 1.15,
            alpha: 0,
            duration: prefersReducedMotion ? 420 : 880,
            ease: 'Cubic.easeOut'
          });

          if (audio) {
            if (isDefeat) audio.playHeroDeath();
            else audio.playVictoryFanfare();
          }
        }));

        // Phase 3 (420~1450ms): Knockback & sideways collapse + light pillar / tombstone gleam
        sequence.events.push(this.time.delayedCall(fallTime, function () {
          if (sequence.finished) return;
          var kbDist = prefersReducedMotion ? 6 : 14;
          var targetX = wx + knockDirX * kbDist;
          var targetY = wy + knockDirY * kbDist + 10;
          var tiltAngle = knockDirX >= 0 ? 78 : -78;

          if (fallenSprite.scene) {
            fallenSprite.clearTint();
            fallenSprite.setTint(0xe05252);
            sequence.events.push(self.time.delayedCall(prefersReducedMotion ? 80 : 190, function () {
              if (fallenSprite.scene && !sequence.finished) {
                fallenSprite.setTint(0x6b6a7a);
              }
            }));
          }

          self.tweens.add({
            targets: fallenSprite,
            x: targetX,
            y: targetY,
            angle: tiltAngle,
            scaleX: 0.9,
            alpha: 0.35,
            duration: prefersReducedMotion ? 320 : 780,
            ease: 'Cubic.easeOut'
          });

          self.tweens.add({
            targets: shadow,
            x: targetX,
            y: targetY + 6,
            scaleX: 1.4,
            alpha: 0.22,
            duration: prefersReducedMotion ? 320 : 780,
            ease: 'Cubic.easeOut'
          });

          // Subtle vertical light pillar & fallen emblem
          var beamColor = isDefeat ? 0xc8c0dc : 0xfde047;
          var lightBeam = self.add.rectangle(targetX, targetY - 26, 26, 110, beamColor, 0.2);
          lightBeam.setDepth(31);
          sequence.objects.push(lightBeam);
          self.tweens.add({
            targets: lightBeam,
            scaleX: 0.5,
            alpha: 0,
            duration: prefersReducedMotion ? 360 : 920,
            ease: 'Quad.easeOut'
          });

          if (isDefeat && T.SPRITE_FRAMES && typeof T.SPRITE_FRAMES.BOUNTY_SKULL === 'number') {
            var tombMark = self.add.image(targetX, targetY - 2, 'spritesheet_clean', T.SPRITE_FRAMES.BOUNTY_SKULL);
            tombMark.setDisplaySize(28, 28);
            tombMark.setDepth(34);
            tombMark.setAlpha(0);
            sequence.objects.push(tombMark);
            self.tweens.add({
              targets: tombMark,
              y: targetY - 18,
              alpha: 0.85,
              duration: prefersReducedMotion ? 260 : 620,
              ease: 'Cubic.easeOut'
            });
          }
        }));

        sequence.events.push(this.time.delayedCall(totalDuration, function () { sequence.finish(); }));
      }

      finishTerminalCombatSequence() {
        if (this.activeTerminalSequence && this.activeTerminalSequence.finish) {
          this.activeTerminalSequence.finish();
        }
      }

      syncCentralRaidOverlays(state, T) {
        if (state && state.mode === 'ABYSS_DUNGEON') {
          if (this.raidWarningRing) this.raidWarningRing.setVisible(false);
          if (this.raidThroneFrame) this.raidThroneFrame.setVisible(false);
          for (var rpa = 0; rpa < this.raidTelegraphPool.length; rpa++) {
            this.raidTelegraphPool[rpa].setVisible(false);
          }
          return;
        }
        var raid = state && state.centralRaid;
        if (!raid) {
          if (this.raidWarningRing) this.raidWarningRing.setVisible(false);
          if (this.raidThroneFrame) this.raidThroneFrame.setVisible(false);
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

        var hasExtBoss = Boolean(this.textures && this.textures.exists('spritesheet_ext') && T.SPRITE_EXT_FRAMES);
        var bossTexture = hasExtBoss ? 'spritesheet_ext' : 'spritesheet_clean';
        var bossFrame = hasExtBoss
          ? T.SPRITE_EXT_FRAMES.BOSS_BAHAMUT
          : (ev.spriteFrame !== undefined ? ev.spriteFrame : T.SPRITE_FRAMES.MONSTER_DRAGON);
        var deathSprite = this.add.sprite(wx, wy, bossTexture, bossFrame);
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
        var heroes = (state && state.mode === 'ABYSS_DUNGEON') ? [] : ((state && Array.isArray(state.heroes)) ? state.heroes : []);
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
        if (state && state.mode === 'ABYSS_DUNGEON') {
          if (typeof document !== 'undefined' && document.body && document.body.classList) {
            document.body.classList.remove('blood-moon-active');
          }
          if (this.hiddenBossFx) this.hiddenBossFx.container.setVisible(false);
          return;
        }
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

        if (typeof document !== 'undefined' && document.body && document.body.classList) {
          document.body.classList.toggle('blood-moon-active', Boolean(hc && hc.status === 'ACTIVE' && vamp));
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

      syncAbyssOverlays(state, T) {
        if (!state || state.mode !== 'ABYSS_DUNGEON') {
          if (this.abyssStairsMarker && this.abyssStairsMarker.container) {
            this.abyssStairsMarker.container.setVisible(false);
          }
          if (Array.isArray(this.abyssTrapPool)) {
            for (var tp0 = 0; tp0 < this.abyssTrapPool.length; tp0++) {
              this.abyssTrapPool[tp0].setVisible(false);
            }
          }
          if (Array.isArray(this.abyssTelegraphPool)) {
            for (var tg0 = 0; tg0 < this.abyssTelegraphPool.length; tg0++) {
              this.abyssTelegraphPool[tg0].setVisible(false);
            }
          }
          return;
        }

        var stateW = T.safeInt(state.width, 24);
        var stateH = T.safeInt(state.height, 24);
        var stairsFound = null;
        var trapIdx = 0;

        for (var y = 0; y < stateH; y++) {
          for (var x = 0; x < stateW; x++) {
            var cell = getTileCell(state, x, y);
            if (!cell) continue;
            var fog = getTileFog(state, x, y, cell);
            if ((cell.tileId === 12 || cell.tileId === 13) && fog !== T.FOG_STATES.UNEXPLORED) {
              stairsFound = { x: x, y: y, fog: fog };
            }
            if (cell.trap && (fog === T.FOG_STATES.VISIBLE || cell.trap.triggered || cell.trap.disarmed)) {
              if (!this.abyssTrapPool) this.abyssTrapPool = [];
              while (this.abyssTrapPool.length <= trapIdx) {
                var tc = this.add.container(0, 0);
                tc.setDepth(16);
                var trRing = this.add.circle(0, 0, 13, 0x7f1d1d, 0.24);
                trRing.setStrokeStyle(1.6, 0xf87171, 0.85);
                var trTxt = this.add.text(0, 0, '⚠', {
                  fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
                  fontSize: '11px',
                  fontStyle: 'bold',
                  color: '#fca5a5',
                  stroke: '#0c0a14',
                  strokeThickness: 3
                }).setOrigin(0.5, 0.5);
                tc.add([trRing, trTxt]);
                tc.ringRef = trRing;
                tc.txtRef = trTxt;
                this.abyssTrapPool.push(tc);
              }
              var tView = this.abyssTrapPool[trapIdx++];
              tView.setPosition(x * TILE_SIZE + TILE_SIZE * 0.5, y * TILE_SIZE + TILE_SIZE * 0.5);
              if (cell.trap.disarmed) {
                tView.ringRef.setFillStyle(0x064e3b, 0.22);
                tView.ringRef.setStrokeStyle(1.4, 0x34d399, 0.72);
                tView.txtRef.setText('✓');
                tView.txtRef.setColor('#6ee7b7');
              } else if (cell.trap.triggered) {
                tView.ringRef.setFillStyle(0x450a0a, 0.22);
                tView.ringRef.setStrokeStyle(1.2, 0xef4444, 0.5);
                tView.txtRef.setText('×');
                tView.txtRef.setColor('#fca5a5');
              } else if (cell.trap.type === 'CURSE') {
                tView.ringRef.setFillStyle(0x3b0764, 0.22);
                tView.ringRef.setStrokeStyle(1.8, 0xc084fc, 0.9);
                tView.txtRef.setText('✦');
                tView.txtRef.setColor('#e9d5ff');
              } else {
                tView.ringRef.setFillStyle(0x7f1d1d, 0.24);
                tView.ringRef.setStrokeStyle(1.8, 0xf87171, 0.9);
                tView.txtRef.setText('⚠');
                tView.txtRef.setColor('#fde047');
              }
              tView.setAlpha(fog === T.FOG_STATES.VISIBLE ? 0.9 : 0.48);
              tView.setVisible(true);
            }
          }
        }
        if (Array.isArray(this.abyssTrapPool)) {
          for (var tk = trapIdx; tk < this.abyssTrapPool.length; tk++) {
            this.abyssTrapPool[tk].setVisible(false);
          }
        }

        // Boss & Gatekeeper Telegraphed Danger Zones (`state.telegraphs`)
        if (!this.abyssTelegraphPool) this.abyssTelegraphPool = [];
        var tgIdx = 0;
        var telegraphs = Array.isArray(state.telegraphs) ? state.telegraphs : [];
        for (var ti = 0; ti < telegraphs.length; ti++) {
          var tg = telegraphs[ti];
          if (!tg || !Array.isArray(tg.tiles)) continue;
          var isMeteor = tg.kind === 'ABYSS_METEOR';
          var fillCol = isMeteor ? 0x9333ea : 0xef4444;
          var strokeCol = isMeteor ? 0xe879f9 : 0xfde047;
          for (var tt = 0; tt < tg.tiles.length; tt++) {
            var tile = tg.tiles[tt];
            while (this.abyssTelegraphPool.length <= tgIdx) {
              var tgc = this.add.container(0, 0);
              tgc.setDepth(18);
              var rect = this.add.rectangle(0, 0, TILE_SIZE - 4, TILE_SIZE - 4, 0xef4444, 0.36);
              rect.setStrokeStyle(2.5, 0xfde047, 0.95);
              var warnTxt = this.add.text(0, 0, '⚠️', {
                fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
                fontSize: '15px',
                fontStyle: 'bold',
                color: '#fef08a',
                stroke: '#450a0a',
                strokeThickness: 3
              }).setOrigin(0.5, 0.5);
              tgc.add([rect, warnTxt]);
              tgc.rectRef = rect;
              tgc.txtRef = warnTxt;
              this.abyssTelegraphPool.push(tgc);
            }
            var tgView = this.abyssTelegraphPool[tgIdx++];
            tgView.setPosition(tile.x * TILE_SIZE + TILE_SIZE * 0.5, tile.y * TILE_SIZE + TILE_SIZE * 0.5);
            tgView.rectRef.setFillStyle(fillCol, 0.38);
            tgView.rectRef.setStrokeStyle(2.5, strokeCol, 0.96);
            tgView.txtRef.setText(tt === 0 ? ('⚠️ ' + tg.damage) : '⚠️');
            tgView.setVisible(true);
          }
        }
        for (var tgk = tgIdx; tgk < this.abyssTelegraphPool.length; tgk++) {
          this.abyssTelegraphPool[tgk].setVisible(false);
        }

        // Stairs Sealed / Unlocked Marker
        if (stairsFound && state.floor < 5) {
          if (!this.abyssStairsMarker) {
            var sc = this.add.container(0, 0);
            sc.setDepth(29);
            var sRing = this.add.circle(0, 0, 26);
            sRing.setStrokeStyle(2.6, 0xef4444, 0.92);
            sRing.isFilled = false;
            var sBg = this.add.rectangle(0, -28, 72, 16, 0x160f24, 0.94);
            sBg.setStrokeStyle(1.4, 0xef4444, 0.95);
            var sTxt = this.add.text(0, -28, '', {
              fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
              fontSize: '9.5px',
              fontStyle: 'bold',
              color: '#fecaca'
            }).setOrigin(0.5, 0.5);
            sc.add([sRing, sBg, sTxt]);
            this.abyssStairsMarker = { container: sc, ring: sRing, bg: sBg, txt: sTxt };
          }
          var sm = this.abyssStairsMarker;
          sm.container.setPosition(stairsFound.x * TILE_SIZE + TILE_SIZE * 0.5, stairsFound.y * TILE_SIZE + TILE_SIZE * 0.5);
          if (state.stairsSealed) {
            sm.ring.setStrokeStyle(2.4, 0xef4444, 0.9);
            sm.bg.setStrokeStyle(1.4, 0xef4444, 0.92);
            sm.txt.setText('🔒 봉인');
            sm.txt.setColor('#fca5a5');
          } else {
            sm.ring.setStrokeStyle(2.8, 0xfde047, 0.96);
            sm.bg.setStrokeStyle(1.5, 0x34d399, 0.96);
            sm.txt.setText('🔓 계단');
            sm.txt.setColor('#6ee7b7');
          }
          sm.bg.setSize(Math.max(58, sm.txt.width + 14), 16);
          sm.container.setAlpha(stairsFound.fog === T.FOG_STATES.VISIBLE ? 1 : 0.82);
          sm.container.setVisible(true);
        } else if (this.abyssStairsMarker && this.abyssStairsMarker.container) {
          this.abyssStairsMarker.container.setVisible(false);
        }
      }

      syncAbyssHeroAuras(state, player, T) {
        var isAbyss = Boolean(state && state.mode === 'ABYSS_DUNGEON');
        var isCastle = Boolean(state && state.mode === 'CASTLE_NOSFERATU');
        if ((!isAbyss && !isCastle) || !player || !player.alive) {
          if (this.abyssHeroAura && this.abyssHeroAura.container) {
            this.abyssHeroAura.container.setVisible(false);
          }
          return;
        }
        var gimmicks = [];
        var gLvMap = {};
        if (isAbyss) {
          gimmicks = Array.isArray(state.activeGimmicks) ? state.activeGimmicks : [];
          gLvMap = state.gimmickLevels || {};
        } else if (isCastle) {
          var cRels = Array.isArray(player.cursedRelics) ? player.cursedRelics : [];
          for (var cr = 0; cr < cRels.length; cr++) {
            if (cRels[cr] && cRels[cr].gimmick) {
              gimmicks.push(cRels[cr].gimmick);
              gLvMap[cRels[cr].gimmick] = cRels[cr].level || 1;
            }
          }
        }
        var buildTier5 = isCastle && Number(player.buildTier) >= 5;
        if (gimmicks.length === 0 && !buildTier5) {
          if (this.abyssHeroAura && this.abyssHeroAura.container) {
            this.abyssHeroAura.container.setVisible(false);
          }
          return;
        }
        var sigParts = buildTier5 ? ['T5:' + (player.buildId || 'build')] : [];
        for (var sp = 0; sp < gimmicks.length; sp++) {
          sigParts.push(gimmicks[sp] + ':' + (gLvMap[gimmicks[sp]] || 1));
        }
        var sig = sigParts.join(',');
        if (!this.abyssHeroAura || this.abyssHeroAura.sig !== sig) {
          if (this.abyssHeroAura && this.abyssHeroAura.container) {
            this.abyssHeroAura.container.destroy();
          }
          var c = this.add.container(0, 0);
          c.setDepth(27);
          var rings = [];
          var orbiters = [];

          if (buildTier5) {
            var t5Col = player.archetype === 'STRIKE' ? 0xf97316 : (player.archetype === 'RANGED' ? 0x38bdf8 : (player.archetype === 'SURVIVAL' ? 0x34d399 : 0xc084fc));
            var t5Ring = this.add.circle(0, 0, 42);
            t5Ring.setStrokeStyle(3, t5Col, 0.9);
            t5Ring.isFilled = false;
            c.add(t5Ring);
            rings.push(t5Ring);
            for (var t5i = 0; t5i < 4; t5i++) {
              var t5Orb = this.add.circle(0, 0, 4.5, 0xfef08a, 0.95).setStrokeStyle(1.4, t5Col, 1);
              c.add(t5Orb);
              orbiters.push({ node: t5Orb, radius: 42, speed: 1.9, phaseOffset: (Math.PI * 2 * t5i) / 4, rotateWithOrbit: false });
            }
          }

          var GIMMICK_VISUAL = {
            ORBIT_BLADES:   { color: 0xfde047, orbColor: 0xfef08a, radius: 34, count: 4, size: 7.5, shape: 'blade' },
            LIGHTNING:      { color: 0x38bdf8, orbColor: 0xfacc15, radius: 38, count: 3, size: 6, shape: 'spark' },
            INFERNO:        { color: 0xf97316, orbColor: 0xfb923c, radius: 31, count: 3, size: 5.5, shape: 'dot' },
            VAMP_BATS:      { color: 0xe11d48, orbColor: 0xf43f5e, radius: 36, count: 1, size: 5, shape: 'dot' },
            VOID_CHAIN:     { color: 0xc084fc, orbColor: 0xe879f9, radius: 32, count: 1, size: 5, shape: 'spark' },
            FROST_NOVA:     { color: 0x38bdf8, orbColor: 0xbae6fd, radius: 29, count: 1, size: 5, shape: 'dot' },
            SHADOW_BLADES:  { color: 0xa855f7, orbColor: 0xd8b4fe, radius: 33, count: 1, size: 6, shape: 'blade' },
            HOLY_GRAIL:     { color: 0x34d399, orbColor: 0xa7f3d0, radius: 27, count: 1, size: 4.5, shape: 'dot' },
            ABYSS_BOMBARD:  { color: 0xf97316, orbColor: 0xfbbf24, radius: 30, count: 1, size: 5, shape: 'dot' },
            GALE_CYCLONE:   { color: 0x2dd4bf, orbColor: 0x99f6e4, radius: 35, count: 1, size: 6.5, shape: 'blade' },
            STARFALL_PRISM: { color: 0x60a5fa, orbColor: 0xfef08a, radius: 37, count: 1, size: 5.5, shape: 'spark' }
          };

          for (var gi = 0; gi < gimmicks.length; gi++) {
            var gKey = gimmicks[gi];
            var gv = GIMMICK_VISUAL[gKey];
            if (!gv) continue;
            var gLv = Math.max(1, Number(gLvMap[gKey]) || 1);
            var scaledRadius = gv.radius + Math.min(8, (gLv - 1) * 2);
            var scaledCount = Math.min(6, gv.count + (gLv - 1));
            var scaledSize = gv.size + Math.min(3.5, (gLv - 1) * 0.7);
            var ring = this.add.circle(0, 0, scaledRadius);
            ring.setStrokeStyle(1.8 + Math.min(2.2, gLv * 0.45), gv.color, Math.min(0.95, 0.58 + gLv * 0.08));
            ring.isFilled = false;
            c.add(ring);
            rings.push(ring);

            for (var oi = 0; oi < scaledCount; oi++) {
              var orb = gv.shape === 'blade'
                ? this.add.rectangle(0, 0, 12 + gLv * 2, 4.5 + gLv * 0.4, gv.orbColor, 0.96).setStrokeStyle(1.4, gv.color, 1)
                : this.add.circle(0, 0, scaledSize, gv.orbColor, 0.95).setStrokeStyle(1.5, 0xffffff, 0.9);
              c.add(orb);
              orbiters.push({
                node: orb,
                radius: scaledRadius,
                speed: (gi % 2 === 0 ? 1 : -1) * (1.2 + gi * 0.2 + gLv * 0.14),
                phaseOffset: (Math.PI * 2 * oi) / scaledCount + gi * 0.9,
                rotateWithOrbit: gv.shape === 'blade'
              });
            }
          }
          this.abyssHeroAura = { sig: sig, container: c, rings: rings, orbiters: orbiters };
        }
        var wx = player.x * TILE_SIZE + TILE_SIZE * 0.5;
        var wy = player.y * TILE_SIZE + TILE_SIZE * 0.5;
        this.abyssHeroAura.container.setPosition(wx, wy);
        this.abyssHeroAura.container.setVisible(true);
      }

      syncCastleOverlays(state, T) {
        if (!state || state.mode !== 'CASTLE_NOSFERATU') {
          if (this.castleSafeZoneGfx) this.castleSafeZoneGfx.setVisible(false);
          if (Array.isArray(this.castleTelegraphPool)) {
            for (var ct0 = 0; ct0 < this.castleTelegraphPool.length; ct0++) this.castleTelegraphPool[ct0].setVisible(false);
          }
          return;
        }
        if (!this.castleSafeZoneGfx) {
          this.castleSafeZoneGfx = this.add.graphics();
          this.castleSafeZoneGfx.setDepth(17);
        }
        var gfx = this.castleSafeZoneGfx;
        gfx.clear();
        gfx.setVisible(true);
        var bm = state.bloodMist;
        var mapHalfW = Math.floor((state.width || 64) / 2);
        var mapHalfH = Math.floor((state.height || 64) / 2);
        if (bm && bm.safeRadius < mapHalfW) {
          var cx = bm.centerX !== undefined ? bm.centerX : mapHalfW;
          var cy = bm.centerY !== undefined ? bm.centerY : mapHalfH;
          var r = bm.safeRadius;
          var x0 = Math.max(0, cx - r) * TILE_SIZE;
          var y0 = Math.max(0, cy - r) * TILE_SIZE;
          var x1 = Math.min(state.width || 64, cx + r + 1) * TILE_SIZE;
          var y1 = Math.min(state.height || 64, cy + r + 1) * TILE_SIZE;
          gfx.lineStyle(4, 0x84cc16, 0.92);
          gfx.strokeRect(x0, y0, x1 - x0, y1 - y0);
        }
        if (bm && bm.warningActive && bm.nextSafeRadius < bm.safeRadius) {
          var ncx = bm.centerX !== undefined ? bm.centerX : mapHalfW;
          var ncy = bm.centerY !== undefined ? bm.centerY : mapHalfH;
          var nr = bm.nextSafeRadius;
          var nx0 = Math.max(0, ncx - nr) * TILE_SIZE;
          var ny0 = Math.max(0, ncy - nr) * TILE_SIZE;
          var nx1 = Math.min(state.width || 64, ncx + nr + 1) * TILE_SIZE;
          var ny1 = Math.min(state.height || 64, ncy + nr + 1) * TILE_SIZE;
          gfx.lineStyle(2.5, 0xfde047, 0.8);
          gfx.strokeRect(nx0, ny0, nx1 - nx0, ny1 - ny0);
        }

        // Nosferatu Telegraphs
        if (!this.castleTelegraphPool) this.castleTelegraphPool = [];
        var cIdx = 0;
        var tgs = Array.isArray(state.telegraphs) ? state.telegraphs : [];
        for (var i = 0; i < tgs.length; i++) {
          var tg = tgs[i];
          var tiles = tg && Array.isArray(tg.tiles) ? tg.tiles : [];
          for (var j = 0; j < tiles.length; j++) {
            var tp = tiles[j];
            while (this.castleTelegraphPool.length <= cIdx) {
              var rc = this.add.rectangle(0, 0, TILE_SIZE - 4, TILE_SIZE - 4, 0xe11d48, 0.34);
              rc.setStrokeStyle(2, 0xfde047, 0.92);
              rc.setDepth(18);
              this.castleTelegraphPool.push(rc);
            }
            var node = this.castleTelegraphPool[cIdx++];
            node.setPosition(tp.x * TILE_SIZE + TILE_SIZE * 0.5, tp.y * TILE_SIZE + TILE_SIZE * 0.5);
            node.setVisible(true);
          }
        }
        for (var k = cIdx; k < this.castleTelegraphPool.length; k++) {
          this.castleTelegraphPool[k].setVisible(false);
        }

        // Player-applied Track Marks indicator (clean, never covers telegraph or unit center)
        if (!this.castleMarkPool) this.castleMarkPool = [];
        var mIdx = 0;
        var pId = state.playerId;
        var markTargets = [];
        if (pId && Array.isArray(state.monsters)) {
          for (var mm = 0; mm < state.monsters.length; mm++) {
            var monM = state.monsters[mm];
            if (monM && monM.alive !== false && monM.hp > 0 && monM.marksByOwner && monM.marksByOwner[pId] && monM.marksByOwner[pId].turnsLeft > 0) {
              markTargets.push({ x: monM.x, y: monM.y, mk: monM.marksByOwner[pId] });
            }
          }
        }
        if (pId && Array.isArray(state.heroes)) {
          for (var mh = 0; mh < state.heroes.length; mh++) {
            var herM = state.heroes[mh];
            if (herM && herM.alive && herM.id !== pId && herM.marksByOwner && herM.marksByOwner[pId] && herM.marksByOwner[pId].turnsLeft > 0) {
              markTargets.push({ x: herM.x, y: herM.y, mk: herM.marksByOwner[pId] });
            }
          }
        }
        for (var mt = 0; mt < markTargets.length; mt++) {
          var item = markTargets[mt];
          while (this.castleMarkPool.length <= mIdx) {
            var txt = this.add.text(0, 0, '', {
              fontFamily: 'monospace',
              fontSize: '13px',
              fontStyle: 'bold',
              color: '#f5d0fe',
              stroke: '#1e1030',
              strokeThickness: 3
            }).setOrigin(0.5, 0.5).setDepth(29);
            this.castleMarkPool.push(txt);
          }
          var mNode = this.castleMarkPool[mIdx++];
          var icon = item.mk.isBounty ? '📜' : (item.mk.kind === 'CURSE' ? '☠' : (item.mk.kind === 'DREAD' ? '👻' : '🎯'));
          var stk = item.mk.stacks > 1 ? ('×' + item.mk.stacks) : '';
          mNode.setText(icon + stk);
          mNode.setPosition(item.x * TILE_SIZE + TILE_SIZE * 0.5, item.y * TILE_SIZE + 8);
          mNode.setVisible(true);
        }
        for (var mkOff = mIdx; mkOff < this.castleMarkPool.length; mkOff++) {
          this.castleMarkPool[mkOff].setVisible(false);
        }
      }

      playCastleFx(fxList, state, TArg) {
        if (!Array.isArray(fxList) || !this.add || !this.tweens) return;
        var self = this;
        var T = TArg || getTypes();
        var Audio = getAudio();
        var player = state ? getPlayerHero(state) : null;
        var ADD_BLEND = (typeof Phaser !== 'undefined' && Phaser.BlendModes) ? Phaser.BlendModes.ADD : 0;
        var fxDensity = fxList.length > 10 ? 0.45 : (fxList.length > 5 ? 0.72 : 1.0);

        var setAdd = function (obj) {
          if (obj && typeof obj.setBlendMode === 'function' && ADD_BLEND) {
            obj.setBlendMode(ADD_BLEND);
          }
          return obj;
        };

        var spawnTileFootprint = function (cx, cy, radiusTiles, color, strokeColor, alpha, dur, delayMs) {
          var r = Math.min(3, Math.max(0, Math.round(radiusTiles || 1)));
          var maxTiles = r >= 3 ? 29 : 25;
          var count = 0;
          for (var dy = -r; dy <= r; dy++) {
            for (var dx = -r; dx <= r; dx++) {
              if (Math.abs(dx) + Math.abs(dy) > r + (r >= 2 ? 1 : 0)) continue;
              if (count >= maxTiles) break;
              count++;
              var tx = (cx + dx) * TILE_SIZE + TILE_SIZE * 0.5;
              var ty = (cy + dy) * TILE_SIZE + TILE_SIZE * 0.5;
              var dist = Math.abs(dx) + Math.abs(dy);
              var cell = setAdd(self.add.rectangle(tx, ty, TILE_SIZE - 6, TILE_SIZE - 6, color, alpha || 0.24));
              cell.setStrokeStyle(1.6, strokeColor || 0xffffff, 0.72);
              cell.setDepth(35);
              cell.setScale(0.72);
              self.tweens.add({
                targets: cell,
                scale: 1.04,
                alpha: 0,
                delay: (delayMs || 0) + dist * 26,
                duration: dur || 320,
                ease: 'Cubic.easeOut',
                onComplete: function () { cell.destroy(); }
              });
            }
          }
        };

        var spawnSparks = function (wx, wy, color, coreColor, count, distPx, dur, shape, delayMs) {
          var n = Math.max(3, Math.round((count || 8) * fxDensity));
          for (var sp = 0; sp < n; sp++) {
            var ang = (Math.PI * 2 * sp) / n + ((sp % 3) - 1) * 0.14;
            var d = (distPx || 44) * (0.72 + ((sp * 37) % 10) * 0.048);
            var ex = wx + Math.cos(ang) * d;
            var ey = wy + Math.sin(ang) * d;
            var node;
            if (shape === 'shard') {
              node = setAdd(self.add.rectangle(wx, wy, 12, 3.5, coreColor || 0xffffff, 0.96));
              node.setStrokeStyle(1.2, color, 0.95);
              node.setRotation(ang);
            } else if (shape === 'ember') {
              node = setAdd(self.add.rectangle(wx, wy, 6, 6, color, 0.95));
              node.setStrokeStyle(1, coreColor || 0xfef08a, 0.95);
              node.setAngle(45);
              ey -= 18;
            } else if (shape === 'mote') {
              node = setAdd(self.add.circle(wx + Math.cos(ang) * 14, wy + Math.sin(ang) * 8, 3.5, coreColor || 0xfef08a, 0.95));
              ex = wx + Math.cos(ang) * (d * 0.55);
              ey = wy - 26 - ((sp % 4) * 10);
            } else {
              node = setAdd(self.add.rectangle(wx, wy, 5.5, 5.5, coreColor || 0xffffff, 0.95));
              node.setStrokeStyle(1.2, color, 0.95);
              node.setAngle(45);
            }
            node.setDepth(41);
            (function (pNode, tx, ty) {
              self.tweens.add({
                targets: pNode,
                x: tx,
                y: ty,
                scale: 0.15,
                alpha: 0,
                delay: delayMs || 0,
                duration: (dur || 320) + ((sp % 3) * 35),
                ease: 'Cubic.easeOut',
                onComplete: function () { pNode.destroy(); }
              });
            })(node, ex, ey);
          }
        };

        var spawnRunePoly = function (wx, wy, radiusPx, sides, color, coreColor, dur, spinDeg, starMode, delayMs) {
          var g = setAdd(self.add.graphics().setDepth(38));
          g.setPosition(wx, wy);
          var r = radiusPx || 36;
          var pts = [];
          var totalVerts = starMode ? sides * 2 : sides;
          for (var vi = 0; vi < totalVerts; vi++) {
            var a = (Math.PI * 2 * vi) / totalVerts - Math.PI * 0.5;
            var vr = (starMode && vi % 2 === 1) ? r * 0.48 : r;
            pts.push({ x: Math.cos(a) * vr, y: Math.sin(a) * vr });
          }
          g.lineStyle(5, color, 0.45);
          g.strokeCircle(0, 0, r);
          g.lineStyle(2.4, color, 0.96);
          g.beginPath();
          g.moveTo(pts[0].x, pts[0].y);
          for (var pi = 1; pi < pts.length; pi++) g.lineTo(pts[pi].x, pts[pi].y);
          g.closePath();
          g.strokePath();
          g.lineStyle(1.4, coreColor || 0xffffff, 0.95);
          g.strokePath();
          if (sides >= 6 && !starMode) {
            for (var si = 0; si < sides; si += 2) {
              var opp = (si + Math.floor(sides / 2)) % sides;
              g.lineStyle(1.2, coreColor || 0xffffff, 0.65);
              g.beginPath();
              g.moveTo(pts[si].x, pts[si].y);
              g.lineTo(pts[opp].x, pts[opp].y);
              g.strokePath();
            }
          }
          g.setScale(0.35);
          self.tweens.add({
            targets: g,
            scale: 1.35,
            angle: spinDeg || 75,
            alpha: 0,
            delay: delayMs || 0,
            duration: dur || 400,
            ease: 'Cubic.easeOut',
            onComplete: function () { g.destroy(); }
          });
        };

        var spawnCrescentSlash = function (wx, wy, radiusPx, startRad, spanRad, color, coreColor, dur, spinDeg, delayMs) {
          var g = setAdd(self.add.graphics().setDepth(40));
          g.setPosition(wx, wy);
          var r = radiusPx || 44;
          var endRad = startRad + (spanRad || Math.PI * 0.85);
          g.lineStyle(11, color, 0.34);
          g.beginPath();
          g.arc(0, 0, r, startRad, endRad, false);
          g.strokePath();
          g.lineStyle(5.5, color, 0.92);
          g.beginPath();
          g.arc(0, 0, r, startRad + 0.08, endRad - 0.08, false);
          g.strokePath();
          g.lineStyle(2.4, coreColor || 0xffffff, 0.98);
          g.beginPath();
          g.arc(0, 0, r + 1.5, startRad + 0.16, endRad - 0.16, false);
          g.strokePath();
          g.setScale(0.72);
          self.tweens.add({
            targets: g,
            scale: 1.24,
            angle: spinDeg || 110,
            alpha: 0,
            delay: delayMs || 0,
            duration: dur || 310,
            ease: 'Cubic.easeOut',
            onComplete: function () { g.destroy(); }
          });
        };

        var spawnShockRing = function (wx, wy, startR, endScale, color, strokeColor, fillAlpha, dur, delayMs) {
          var ring = setAdd(self.add.circle(wx, wy, startR || 18, color, fillAlpha || 0.2));
          ring.setStrokeStyle(3.2, strokeColor || 0xffffff, 0.96);
          ring.setDepth(37);
          self.tweens.add({
            targets: ring,
            scale: endScale || 2.5,
            alpha: 0,
            delay: delayMs || 0,
            duration: dur || 340,
            ease: 'Cubic.easeOut',
            onComplete: function () { ring.destroy(); }
          });
        };

        var spawnJaggedBeam = function (x1, y1, x2, y2, color, coreColor, width, dur, jitterPx, delayMs) {
          var g = setAdd(self.add.graphics().setDepth(40));
          var dx = x2 - x1;
          var dy = y2 - y1;
          var len = Math.sqrt(dx * dx + dy * dy) || 1;
          var segs = Math.max(2, Math.min(8, Math.round(len / 34)));
          var nx = -dy / len;
          var ny = dx / len;
          var jAmt = jitterPx || 0;
          var pts = [{ x: x1, y: y1 }];
          for (var s = 1; s < segs; s++) {
            var frac = s / segs;
            var sign = (s % 2 === 0 ? 1 : -1);
            var off = jAmt > 0 ? sign * jAmt * (0.55 + ((s * 29) % 10) * 0.06) : 0;
            pts.push({ x: x1 + dx * frac + nx * off, y: y1 + dy * frac + ny * off });
          }
          pts.push({ x: x2, y: y2 });

          var w = width || 4.5;
          var strokePoly = function (lw, cHex, aVal) {
            g.lineStyle(lw, cHex, aVal);
            g.beginPath();
            g.moveTo(pts[0].x, pts[0].y);
            for (var k = 1; k < pts.length; k++) g.lineTo(pts[k].x, pts[k].y);
            g.strokePath();
          };
          strokePoly(w * 2.5, color, 0.28);
          strokePoly(w, color, 0.94);
          strokePoly(Math.max(1.6, w * 0.42), coreColor || 0xffffff, 0.98);
          if (jAmt >= 8 && pts.length >= 4) {
            var bPt = pts[Math.floor(pts.length * 0.5)];
            g.lineStyle(Math.max(1.5, w * 0.5), color, 0.78);
            g.beginPath();
            g.moveTo(bPt.x, bPt.y);
            g.lineTo(bPt.x + nx * jAmt * 1.4 + dx * 0.14, bPt.y + ny * jAmt * 1.4 + dy * 0.14);
            g.strokePath();
          }
          self.tweens.add({
            targets: g,
            alpha: 0,
            delay: delayMs || 0,
            duration: dur || 320,
            ease: 'Cubic.easeOut',
            onComplete: function () { g.destroy(); }
          });
        };

        var spawnPillarBeam = function (wx, wy, wPx, hPx, color, coreColor, dur) {
          var outer = setAdd(self.add.rectangle(wx, wy - hPx * 0.36, wPx, hPx, color, 0.34));
          outer.setDepth(39);
          var inner = setAdd(self.add.rectangle(wx, wy - hPx * 0.36, Math.max(6, wPx * 0.36), hPx, coreColor || 0xffffff, 0.72));
          inner.setDepth(40);
          self.tweens.add({
            targets: [outer, inner],
            scaleX: 1.9,
            alpha: 0,
            duration: dur || 520,
            ease: 'Cubic.easeOut',
            onComplete: function () { outer.destroy(); inner.destroy(); }
          });
        };

        var PRIMARY_KINDS = {
          STRIKE_CLEAVE: true,
          STRIKE_PURSUIT: true,
          RANGED_SPREAD: true,
          RANGED_SNIPE: true,
          SURVIVAL_SHOCKWAVE: true,
          SURVIVAL_COUNTER: true,
          MARK_CAST: true,
          TIER5_AWAKEN: true
        };

        var primaryList = [];
        var secondaryList = [];
        for (var fi = 0; fi < fxList.length; fi++) {
          var itemFx = fxList[fi];
          if (!itemFx) continue;
          if (PRIMARY_KINDS[itemFx.kind]) primaryList.push(itemFx);
          else secondaryList.push(itemFx);
        }

        var playBeatAudio = function (kind, tierVal, isPrimary) {
          if (!Audio) return;
          if (kind === 'TIER5_AWAKEN') {
            if (Audio.playPentagonForge) Audio.playPentagonForge();
          } else if (kind === 'STRIKE_CLEAVE' || kind === 'STRIKE_PURSUIT') {
            if (tierVal >= 4 && Audio.playDragonCharge) Audio.playDragonCharge();
            else if (Audio.playCriticalHit) Audio.playCriticalHit();
          } else if (kind === 'RANGED_SPREAD' || kind === 'RANGED_SNIPE') {
            if (Audio.playHeroPower) Audio.playHeroPower(kind === 'RANGED_SNIPE' ? 'ranger' : 'archmage');
          } else if (kind === 'SURVIVAL_SHOCKWAVE' || kind === 'SURVIVAL_COUNTER') {
            if (Audio.playDragonCharge) Audio.playDragonCharge();
            else if (Audio.playCriticalHit) Audio.playCriticalHit();
          } else if (kind === 'MARK_CAST') {
            if (Audio.playHeroPower) Audio.playHeroPower('rogue');
          } else if (kind === 'MARK_CHAIN' || kind === 'MARK_DETONATE') {
            if (Audio.playCriticalHit) Audio.playCriticalHit();
          } else if (kind === 'INFERNO' || kind === 'ABYSS_BOMBARD') {
            if (Audio.playDragonBreath) Audio.playDragonBreath();
            else if (Audio.playBumpHit) Audio.playBumpHit();
          } else if (kind === 'HOLY_GRAIL') {
            if (Audio.playHeal) Audio.playHeal();
          } else if (kind === 'BLOOD_MIST') {
            if (Audio.playError) Audio.playError();
          } else if (isPrimary || secondaryList.length <= 4) {
            if (Audio.playBumpHit) Audio.playBumpHit();
          }
        };

        var runSingleCastleFx = function (fx, isPrimaryBeat) {
          if (!fx || !self.scene || !self.scene.isActive()) return;
          var col = typeof fx.color === 'number' ? fx.color : 0xe11d48;
          var targets = Array.isArray(fx.targets) ? fx.targets : [];
          var tier = fx.tier || fx.level || 1;
          var originGx = typeof fx.fromX === 'number' ? fx.fromX : (typeof fx.x === 'number' ? fx.x : (player ? player.x : 0));
          var originGy = typeof fx.fromY === 'number' ? fx.fromY : (typeof fx.y === 'number' ? fx.y : (player ? player.y : 0));
          var impactDelayMs = 30;
          var heavyHit = tier >= 3 || fx.kind === 'TIER5_AWAKEN' || fx.kind === 'SURVIVAL_SHOCKWAVE' || fx.kind === 'SURVIVAL_COUNTER' || fx.kind === 'INFERNO' || fx.kind === 'MARK_DETONATE';

          playBeatAudio(fx.kind, tier, isPrimaryBeat);

          if (fx.kind === 'TIER5_AWAKEN') {
            var ax = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
            var ay = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
            self.playCasterActionMotion(fx.x, fx.y, 'CAST_PULSE', fx.x, fx.y, col);
            self.playDirectionalCameraKick(ax, ay - 30, ax, ay + 30, 6.5);
            spawnPillarBeam(ax, ay, 48, 200, col, 0xfef08a, 680);
            spawnRunePoly(ax, ay, 54, 8, col, 0xfef08a, 620, 120, true, 0);
            spawnRunePoly(ax, ay, 38, 6, 0xfef08a, 0xffffff, 520, -90, false, 60);
            spawnShockRing(ax, ay, 24, 4.2, col, 0xfef08a, 0.25, 560, 0);
            spawnSparks(ax, ay, col, 0xfef08a, 14, 78, 520, 'spark', 0);
            if (T && T.SPRITE_EXT_FRAMES && typeof self.spawnCombatPixelVfx === 'function') {
              self.spawnCombatPixelVfx(ax, ay, T.SPRITE_EXT_FRAMES.VFX_DRAGON_CREST, 112, null);
            }
            var banner = self.add.text(ax, ay - 38, '★ ' + (fx.name || '5단계 각성!'), {
              fontFamily: 'system-ui, sans-serif', fontSize: '15px', fontStyle: 'bold',
              color: '#fef08a', stroke: '#09070f', strokeThickness: 5, backgroundColor: '#1e1026'
            }).setOrigin(0.5, 0.5).setPadding(8, 3, 8, 3).setDepth(44);
            self.tweens.add({ targets: banner, y: ay - 92, alpha: 0, duration: 1350, ease: 'Cubic.easeOut', onComplete: function () { banner.destroy(); } });
            return;
          }

          if (fx.kind === 'STRIKE_CLEAVE') {
            impactDelayMs = 75;
            var sx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
            var sy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
            var ex = fx.toX * TILE_SIZE + TILE_SIZE * 0.5;
            var ey = fx.toY * TILE_SIZE + TILE_SIZE * 0.5;
            var sAng = Math.atan2(ey - sy, ex - sx);
            if (player && player.x === fx.toX && player.y === fx.toY) {
              var cleaveView = self.unitViewMap['hero_' + player.id];
              if (cleaveView) self.playDashSlideWithAfterimages(cleaveView, fx.fromX, fx.fromY, fx.toX, fx.toY, col);
            }
            spawnJaggedBeam(sx, sy, ex, ey, col, 0xfef08a, 6.5 + tier * 1.3, 320, 0, 0);
            self.scheduleSkillFx(70, function () {
              spawnCrescentSlash(ex, ey, 34 + tier * 6, sAng - 1.35, 2.7, col, 0xfef08a, 320, 70, 0);
              spawnCrescentSlash(ex, ey, 24 + tier * 4, sAng + 0.5, 2.1, 0xfb923c, 0xffffff, 280, -85, 45);
              spawnSparks(ex, ey, col, 0xfef08a, 9 + tier, 52 + tier * 6, 320, 'shard', 0);
              self.playDirectionalCameraKick(sx, sy, ex, ey, tier >= 4 ? 6.0 : 4.0);
              if (T && T.SPRITE_EXT_FRAMES && typeof self.spawnCombatPixelVfx === 'function') {
                self.spawnCombatPixelVfx(ex, ey, T.SPRITE_EXT_FRAMES.VFX_PIXEL_SLASH, 84 + tier * 8, col);
              }
            });
            if (Array.isArray(fx.path)) {
              for (var p = 0; p < fx.path.length; p++) {
                (function (pt, idx) {
                  var px = pt.x * TILE_SIZE + TILE_SIZE * 0.5;
                  var py = pt.y * TILE_SIZE + TILE_SIZE * 0.5;
                  var pCell = setAdd(self.add.rectangle(px, py, TILE_SIZE - 8, TILE_SIZE - 8, col, 0.24));
                  pCell.setStrokeStyle(1.6, 0xfef08a, 0.72);
                  pCell.setDepth(35);
                  self.tweens.add({ targets: pCell, scale: 1.08, alpha: 0, delay: idx * 28, duration: 280, ease: 'Cubic.easeOut', onComplete: function () { pCell.destroy(); } });
                  if (fx.aftershock) {
                    spawnShockRing(px, py, 12, 2.15 + tier * 0.14, 0xf97316, 0xfef08a, 0.28, 320, idx * 40 + 95);
                    spawnSparks(px, py, 0xf97316, 0xfef08a, 5, 36, 280, 'ember', idx * 40 + 95);
                  }
                })(fx.path[p], p);
              }
            }
          } else if (fx.kind === 'STRIKE_PURSUIT') {
            impactDelayMs = 85;
            var psx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
            var psy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
            var pex = fx.toX * TILE_SIZE + TILE_SIZE * 0.5;
            var pey = fx.toY * TILE_SIZE + TILE_SIZE * 0.5;
            var pAng = Math.atan2(pey - psy, pex - psx);
            if (player && player.x === fx.toX && player.y === fx.toY) {
              var pursueView = self.unitViewMap['hero_' + player.id];
              if (pursueView) self.playDashSlideWithAfterimages(pursueView, fx.fromX, fx.fromY, fx.toX, fx.toY, col);
            }
            spawnJaggedBeam(psx, psy, pex, pey, col, 0xffffff, 5 + tier, 280, 0, 0);
            self.scheduleSkillFx(80, function () {
              spawnCrescentSlash(pex, pey, 32 + tier * 4, pAng - 1.1, 2.2, col, 0xffffff, 270, 95, 0);
              spawnCrescentSlash(pex, pey, 28 + tier * 3, pAng + 1.9, 2.2, 0xfda4af, 0xffffff, 270, -95, 25);
              spawnSparks(pex, pey, col, 0xfef08a, 8, 46, 280, 'shard', 0);
              self.playDirectionalCameraKick(psx, psy, pex, pey, tier >= 5 ? 6.5 : 4.5);
              if (T && T.SPRITE_EXT_FRAMES && typeof self.spawnCombatPixelVfx === 'function') {
                self.spawnCombatPixelVfx(pex, pey, T.SPRITE_EXT_FRAMES.VFX_PIXEL_SLASH, 84, col);
              }
            });
          } else if (fx.kind === 'RANGED_SPREAD') {
            impactDelayMs = 145;
            var rsx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
            var rsy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
            var ends = Array.isArray(fx.rayEnds) ? fx.rayEnds : [];
            var aimEnd = ends[0] || targets[0] || { x: fx.fromX + 1, y: fx.fromY };
            self.playCasterActionMotion(fx.fromX, fx.fromY, 'RECOIL', aimEnd.x, aimEnd.y, col);
            spawnShockRing(rsx, rsy, 10, 1.8, col, 0xffffff, 0.32, 200, 0);
            for (var re = 0; re < ends.length; re++) {
              (function (endPt, rIdx) {
                var rex = endPt.x * TILE_SIZE + TILE_SIZE * 0.5;
                var rey = endPt.y * TILE_SIZE + TILE_SIZE * 0.5;
                var rAng = Math.atan2(rey - rsy, rex - rsx);
                spawnJaggedBeam(rsx, rsy, rex, rey, col, 0xe0f2fe, 3.2 + tier * 0.65, 280, 0, rIdx * 24);
                var bolt = setAdd(self.add.rectangle(rsx, rsy, 22, 4.8, 0xffffff, 0.98));
                bolt.setStrokeStyle(1.8, col, 0.98);
                bolt.setRotation(rAng);
                bolt.setDepth(41);
                self.tweens.add({
                  targets: bolt,
                  x: rex,
                  y: rey,
                  delay: rIdx * 24,
                  duration: 140,
                  ease: 'Cubic.easeOut',
                  onComplete: function () {
                    bolt.destroy();
                    if (fx.splash) {
                      spawnTileFootprint(endPt.x, endPt.y, 1, col, 0xfef08a, 0.22, 280, 0);
                      spawnShockRing(rex, rey, 14, 2.6, col, 0xfef08a, 0.28, 300, 0);
                      spawnSparks(rex, rey, col, 0xfef08a, 7, 44, 280, 'shard', 0);
                    } else {
                      spawnSparks(rex, rey, col, 0xffffff, 4, 28, 220, 'shard', 0);
                    }
                  }
                });
              })(ends[re], re);
            }
          } else if (fx.kind === 'RANGED_SNIPE') {
            impactDelayMs = 115;
            var nsx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
            var nsy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
            var nex = fx.toX * TILE_SIZE + TILE_SIZE * 0.5;
            var ney = fx.toY * TILE_SIZE + TILE_SIZE * 0.5;
            var snAng = Math.atan2(ney - nsy, nex - nsx);
            self.playCasterActionMotion(fx.fromX, fx.fromY, 'RECOIL', fx.toX, fx.toY, col);
            var snBolt = setAdd(self.add.rectangle(nsx, nsy, 28, 5, 0xffffff, 0.98));
            snBolt.setStrokeStyle(2, col, 0.98);
            snBolt.setRotation(snAng);
            snBolt.setDepth(42);
            spawnJaggedBeam(nsx, nsy, nex, ney, col, 0xffffff, 4.5 + tier * 1.0, 320, 0, 0);
            self.tweens.add({
              targets: snBolt,
              x: nex,
              y: ney,
              duration: 110,
              ease: 'Cubic.easeIn',
              onComplete: function () {
                snBolt.destroy();
                spawnRunePoly(nex, ney, 34, 4, col, 0xfef08a, 340, 45, false, 0);
                spawnShockRing(nex, ney, 14, 2.6, col, 0xffffff, 0.26, 310, 0);
                spawnSparks(nex, ney, col, 0xfef08a, 10, 56, 300, 'shard', 0);
                self.playDirectionalCameraKick(nsx, nsy, nex, ney, tier >= 5 ? 6.5 : 4.2);
              }
            });
          } else if (fx.kind === 'SURVIVAL_SHOCKWAVE') {
            impactDelayMs = 45;
            var swx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
            var swy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
            var swRad = fx.radius || 1;
            var wCount = fx.waves || 1;
            self.playCasterActionMotion(fx.x, fx.y, 'CAST_PULSE', fx.x, fx.y, col);
            self.playDirectionalCameraKick(swx, swy - 24, swx, swy + 24, tier >= 4 ? 6.0 : 4.2);
            spawnTileFootprint(fx.x, fx.y, swRad, col, 0xa7f3d0, 0.24, 380, 0);
            for (var ww = 0; ww < wCount; ww++) {
              var wDelay = ww * 115;
              spawnShockRing(swx, swy, 20, 1.9 + swRad * 1.5, col, 0xa7f3d0, 0.24, 380, wDelay);
              spawnShockRing(swx, swy, 12, 1.5 + swRad * 1.25, 0xffffff, 0xfef08a, 0.14, 300, wDelay + 35);
              spawnRunePoly(swx, swy, (swRad + 0.5) * TILE_SIZE * 0.78, 8, col, 0xa7f3d0, 390, ww % 2 === 0 ? 55 : -55, false, wDelay);
              spawnSparks(swx, swy, col, 0xa7f3d0, 10 + swRad * 2, (swRad + 0.4) * TILE_SIZE * 0.9, 340, 'shard', wDelay);
            }
          } else if (fx.kind === 'SURVIVAL_COUNTER') {
            impactDelayMs = 95;
            var csx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
            var csy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
            var cex = fx.toX * TILE_SIZE + TILE_SIZE * 0.5;
            var cey = fx.toY * TILE_SIZE + TILE_SIZE * 0.5;
            self.playCasterActionMotion(fx.fromX, fx.fromY, 'CAST_PULSE', fx.toX, fx.toY, col);
            spawnRunePoly(csx, csy, 32, 6, col, 0xfef08a, 280, -60, false, 0);
            self.scheduleSkillFx(75, function () {
              spawnJaggedBeam(csx, csy, cex, cey, col, 0xfef08a, 6 + tier, 340, 4, 0);
              spawnShockRing(cex, cey, 16, 2.7, col, 0xfef08a, 0.3, 320, 0);
              spawnSparks(cex, cey, col, 0xfef08a, 10, 52, 300, 'spark', 0);
              self.playDirectionalCameraKick(csx, csy, cex, cey, 5.5);
            });
          } else if (fx.kind === 'MARK_CAST') {
            impactDelayMs = 65;
            var mfx = (fx.fromX !== undefined ? fx.fromX : fx.x) * TILE_SIZE + TILE_SIZE * 0.5;
            var mfy = (fx.fromY !== undefined ? fx.fromY : fx.y) * TILE_SIZE + TILE_SIZE * 0.5;
            var firstMarkT = targets[0] || { x: originGx, y: originGy };
            self.playCasterActionMotion(originGx, originGy, 'RECOIL', firstMarkT.x, firstMarkT.y, col);
            if (!isNaN(mfx) && !isNaN(mfy)) {
              spawnRunePoly(mfx, mfy, 28, 4, col, 0xf5d0fe, 280, 90, false, 0);
            }
            for (var mc = 0; mc < targets.length; mc++) {
              var mcx = targets[mc].x * TILE_SIZE + TILE_SIZE * 0.5;
              var mcy = targets[mc].y * TILE_SIZE + TILE_SIZE * 0.5;
              if (!isNaN(mfx) && !isNaN(mfy)) {
                spawnJaggedBeam(mfx, mfy, mcx, mcy, col, 0xf5d0fe, 2.6, 260, 5, mc * 25);
              }
              spawnRunePoly(mcx, mcy, 26, 4, col, 0xfef08a, 380, 90, true, mc * 25);
            }
          } else if (fx.kind === 'MARK_CHAIN' || fx.kind === 'MARK_DETONATE') {
            impactDelayMs = 45;
            if (fx.x !== undefined && fx.y !== undefined) {
              var mx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
              var my = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
              var mRad = fx.radius || 1;
              self.playDirectionalCameraKick(mx, my - 20, mx, my + 20, 4.5);
              spawnTileFootprint(fx.x, fx.y, mRad, col, 0xf5d0fe, 0.24, 340, 0);
              spawnRunePoly(mx, my, (mRad + 0.5) * TILE_SIZE * 0.72, 6, col, 0xf5d0fe, 400, 95, true, 0);
              spawnShockRing(mx, my, 18, 1.9 + mRad * 1.35, col, 0xf5d0fe, 0.28, 360, 0);
              spawnSparks(mx, my, col, 0xf5d0fe, 10, (mRad + 0.4) * TILE_SIZE * 0.85, 320, 'spark', 0);
              for (var mct = 0; mct < targets.length; mct++) {
                var mctx = targets[mct].x * TILE_SIZE + TILE_SIZE * 0.5;
                var mcty = targets[mct].y * TILE_SIZE + TILE_SIZE * 0.5;
                if (mctx !== mx || mcty !== my) {
                  spawnJaggedBeam(mx, my, mctx, mcty, col, 0xfef08a, 3.2, 300, 7, 30);
                }
              }
            }
          } else if (fx.kind === 'LIGHTNING') {
            impactDelayMs = 45;
            for (var lt = 0; lt < targets.length; lt++) {
              var ltx = targets[lt].x * TILE_SIZE + TILE_SIZE * 0.5;
              var lty = targets[lt].y * TILE_SIZE + TILE_SIZE * 0.5;
              spawnJaggedBeam(ltx - 8, lty - 155, ltx, lty, 0x38bdf8, 0xfef9c3, 4.8 + tier * 0.5, 330, 12, lt * 35);
              spawnShockRing(ltx, lty, 12, 2.5, 0x38bdf8, 0xfef9c3, 0.24, 300, lt * 35);
              spawnSparks(ltx, lty, 0x38bdf8, 0xfef9c3, 8, 42, 280, 'shard', lt * 35);
            }
          } else if (fx.kind === 'GALE_CYCLONE') {
            impactDelayMs = 50;
            var gcx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
            var gcy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
            var gcDirs = (fx.dirs || 4) >= 8
              ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
              : [[1, 0], [-1, 0], [0, 1], [0, -1]];
            var gcPx = (fx.range || 3) * TILE_SIZE;
            spawnShockRing(gcx, gcy, 18, 2.8, 0x2dd4bf, 0x99f6e4, 0.18, 360, 0);
            spawnCrescentSlash(gcx, gcy, 38, 0, Math.PI * 1.15, 0x2dd4bf, 0xccfbf1, 360, 180, 0);
            spawnCrescentSlash(gcx, gcy, 58, Math.PI, Math.PI * 1.05, 0x14b8a6, 0xffffff, 380, 160, 40);
            for (var gd = 0; gd < gcDirs.length; gd++) {
              var gdx = gcDirs[gd][0];
              var gdy = gcDirs[gd][1];
              var glen = Math.sqrt(gdx * gdx + gdy * gdy) || 1;
              var gx2 = gcx + (gdx / glen) * gcPx;
              var gy2 = gcy + (gdy / glen) * gcPx;
              spawnJaggedBeam(gcx, gcy, gx2, gy2, 0x2dd4bf, 0xccfbf1, 3.4 + tier * 0.7, 340, 6, gd * 16);
            }
            spawnSparks(gcx, gcy, 0x2dd4bf, 0xccfbf1, 10, gcPx * 0.65, 340, 'shard', 0);
          } else if (fx.kind === 'ABYSS_BOMBARD') {
            impactDelayMs = 185;
            var bfx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
            var bfy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
            for (var ab = 0; ab < targets.length; ab++) {
              (function (tg, abIdx) {
                var btx = tg.x * TILE_SIZE + TILE_SIZE * 0.5;
                var bty = tg.y * TILE_SIZE + TILE_SIZE * 0.5;
                var sh = setAdd(self.add.circle(bfx, bfy, 7.5, 0xf97316, 0.96));
                sh.setStrokeStyle(2, 0xfef08a, 1);
                sh.setDepth(41);
                var durB = 175 + (tg.volley || abIdx) * 40;
                var midX = (bfx + btx) * 0.5;
                var midY = Math.min(bfy, bty) - 48;
                self.tweens.add({
                  targets: sh,
                  x: midX,
                  y: midY,
                  scale: 1.25,
                  duration: Math.round(durB * 0.48),
                  ease: 'Sine.easeOut',
                  onComplete: function () {
                    self.tweens.add({
                      targets: sh,
                      x: btx,
                      y: bty,
                      scale: 0.9,
                      duration: Math.round(durB * 0.52),
                      ease: 'Sine.easeIn',
                      onComplete: function () {
                        sh.destroy();
                        spawnTileFootprint(tg.x, tg.y, 1, 0xf97316, 0xfef08a, 0.28, 320, 0);
                        spawnShockRing(btx, bty, 16, 2.7, 0xf97316, 0xfef08a, 0.34, 320, 0);
                        spawnSparks(btx, bty, 0xf97316, 0xfef08a, 9, 48, 300, 'ember', 0);
                        self.triggerTargetImpact(tg.x, tg.y, fx.fromX, fx.fromY, { color: 0xf97316, heavy: true });
                        if (T && T.SPRITE_EXT_FRAMES && typeof self.spawnCombatPixelVfx === 'function') {
                          self.spawnCombatPixelVfx(btx, bty, T.SPRITE_EXT_FRAMES.VFX_DRAGON_FIRE, 84, null);
                        }
                      }
                    });
                  }
                });
              })(targets[ab], ab);
            }
          } else if (fx.kind === 'STARFALL_PRISM') {
            impactDelayMs = 165;
            for (var sf = 0; sf < targets.length; sf++) {
              (function (tg, sfIdx) {
                var stx = tg.x * TILE_SIZE + TILE_SIZE * 0.5;
                var sty = tg.y * TILE_SIZE + TILE_SIZE * 0.5;
                var delayS = (tg.index !== undefined ? tg.index : sfIdx) * 50;
                spawnJaggedBeam(stx + 48, sty - 128, stx, sty, 0x60a5fa, 0xfef08a, 3.5, 240, 0, delayS);
                var met = setAdd(self.add.rectangle(stx + 48, sty - 128, 12, 12, 0xfef08a, 0.98));
                met.setStrokeStyle(2, 0x60a5fa, 1);
                met.setAngle(45);
                met.setDepth(41);
                self.tweens.add({
                  targets: met,
                  x: stx,
                  y: sty,
                  angle: 225,
                  delay: delayS,
                  duration: 160,
                  ease: 'Cubic.easeIn',
                  onComplete: function () {
                    met.destroy();
                    spawnRunePoly(stx, sty, 34, 4, 0x60a5fa, 0xfef08a, 340, 90, true, 0);
                    spawnShockRing(stx, sty, 14, 2.5, 0x60a5fa, 0xfef08a, 0.3, 300, 0);
                    spawnSparks(stx, sty, 0x60a5fa, 0xfef08a, 8, 44, 290, 'spark', 0);
                    self.triggerTargetImpact(tg.x, tg.y, tg.x + 1, tg.y - 2, { color: 0x60a5fa, heavy: true });
                  }
                });
              })(targets[sf], sf);
            }
          } else if (fx.kind === 'VOID_CHAIN' && fx.fromX !== undefined) {
            impactDelayMs = 45;
            if (isPrimaryBeat && targets.length > 0) {
              self.playCasterActionMotion(fx.fromX, fx.fromY, 'RECOIL', targets[0].x, targets[0].y, col);
            }
            var prevX = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
            var prevY = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
            for (var vc = 0; vc < targets.length; vc++) {
              var vfx2 = targets[vc].x * TILE_SIZE + TILE_SIZE * 0.5;
              var vfy2 = targets[vc].y * TILE_SIZE + TILE_SIZE * 0.5;
              spawnJaggedBeam(prevX, prevY, vfx2, vfy2, col, 0xf5d0fe, 3.8 + tier * 0.7, 330, 9, vc * 38);
              spawnRunePoly(vfx2, vfy2, 24, 4, col, 0xf5d0fe, 300, 75, false, vc * 38);
              prevX = vfx2;
              prevY = vfy2;
            }
          } else if (fx.kind === 'VAMP_BATS' && fx.fromX !== undefined) {
            impactDelayMs = 55;
            var vcx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
            var vcy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
            for (var vb = 0; vb < targets.length; vb++) {
              (function (tg) {
                var vtx = tg.x * TILE_SIZE + TILE_SIZE * 0.5;
                var vty = tg.y * TILE_SIZE + TILE_SIZE * 0.5;
                var orb = setAdd(self.add.circle(vtx, vty, 6, 0xe11d48, 0.92));
                orb.setStrokeStyle(1.8, 0xfda4af, 0.98);
                orb.setDepth(41);
                self.tweens.add({
                  targets: orb,
                  x: vcx,
                  y: vcy,
                  scale: 0.4,
                  alpha: 0.15,
                  delay: 80,
                  duration: 280,
                  ease: 'Cubic.easeIn',
                  onComplete: function () { orb.destroy(); }
                });
              })(targets[vb]);
            }
          } else if (fx.kind === 'INFERNO' && fx.x !== undefined && fx.y !== undefined) {
            impactDelayMs = 35;
            var ifx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
            var ify = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
            var ifRad = fx.radius || 1;
            spawnTileFootprint(fx.x, fx.y, ifRad, 0xf97316, 0xfef08a, 0.28, 380, 0);
            spawnShockRing(ifx, ify, 18, 2.0 + ifRad * 1.45, 0xf97316, 0xfef08a, 0.3, 360, 0);
            spawnShockRing(ifx, ify, 12, 1.5 + ifRad * 1.1, 0xef4444, 0xffffff, 0.22, 280, 45);
            spawnSparks(ifx, ify, 0xf97316, 0xfef08a, 12, (ifRad + 0.5) * TILE_SIZE * 0.85, 360, 'ember', 0);
            if (T && T.SPRITE_EXT_FRAMES && typeof self.spawnCombatPixelVfx === 'function') {
              self.spawnCombatPixelVfx(ifx, ify, T.SPRITE_EXT_FRAMES.VFX_DRAGON_FIRE, 94 + ifRad * 26, null);
            }
          } else if (fx.kind === 'FROST_NOVA' && fx.x !== undefined && fx.y !== undefined) {
            impactDelayMs = 40;
            var fnx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
            var fny = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
            var fnRad = fx.radius || 1;
            spawnTileFootprint(fx.x, fx.y, fnRad, 0x38bdf8, 0xe0f2fe, 0.26, 380, 0);
            spawnRunePoly(fnx, fny, (fnRad + 0.5) * TILE_SIZE * 0.82, 6, 0x38bdf8, 0xe0f2fe, 420, 60, false, 0);
            spawnRunePoly(fnx, fny, (fnRad + 0.35) * TILE_SIZE * 0.62, 6, 0xbae6fd, 0xffffff, 380, -60, true, 30);
            spawnShockRing(fnx, fny, 18, 1.9 + fnRad * 1.4, 0x38bdf8, 0xe0f2fe, 0.22, 360, 0);
            spawnSparks(fnx, fny, 0x38bdf8, 0xe0f2fe, 10, (fnRad + 0.4) * TILE_SIZE * 0.9, 340, 'shard', 0);
          } else if ((fx.kind === 'ORBIT_BLADES' || fx.kind === 'SHADOW_BLADES') && fx.x !== undefined && fx.y !== undefined) {
            impactDelayMs = 40;
            var obx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
            var oby = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
            var obRad = fx.radius || 1;
            var obPx = (obRad + 0.35) * TILE_SIZE * 0.85;
            var obCore = fx.kind === 'SHADOW_BLADES' ? 0xe9d5ff : 0xfef9c3;
            spawnTileFootprint(fx.x, fx.y, obRad, col, obCore, 0.18, 280, 0);
            spawnCrescentSlash(obx, oby, obPx, 0, Math.PI * 1.1, col, obCore, 310, 165, 0);
            spawnCrescentSlash(obx, oby, obPx * 0.82, Math.PI, Math.PI * 1.05, col, 0xffffff, 310, 165, 35);
            spawnSparks(obx, oby, col, obCore, 8, obPx * 1.05, 290, 'shard', 0);
          } else if (fx.kind === 'HOLY_GRAIL' && fx.x !== undefined && fx.y !== undefined) {
            impactDelayMs = 40;
            var hgx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
            var hgy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
            var hgRad = fx.radius || 1;
            spawnPillarBeam(hgx, hgy, 34, 150, 0x34d399, 0xfef08a, 460);
            spawnTileFootprint(fx.x, fx.y, hgRad, 0x34d399, 0xfef08a, 0.22, 380, 0);
            spawnRunePoly(hgx, hgy, (hgRad + 0.5) * TILE_SIZE * 0.78, 8, 0x34d399, 0xfef08a, 440, 70, true, 0);
            spawnSparks(hgx, hgy, 0x34d399, 0xfef08a, 10, 48, 420, 'mote', 0);
          } else if (fx.kind === 'BLOOD_MIST' && fx.x !== undefined && fx.y !== undefined) {
            impactDelayMs = 20;
            var bmx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
            var bmy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
            spawnShockRing(bmx, bmy, 16, 2.2, 0x84cc16, 0xd9f99d, 0.24, 340, 0);
            spawnSparks(bmx, bmy, 0x84cc16, 0xd9f99d, 6, 34, 340, 'mote', 0);
          }

          var impactAlreadyHandled = fx.kind === 'ABYSS_BOMBARD' || fx.kind === 'STARFALL_PRISM';
          for (var t = 0; t < targets.length; t++) {
            (function (tg, tIdx, color, fxKind) {
              var extraStagger = (fxKind === 'VOID_CHAIN' || fxKind === 'LIGHTNING' || fxKind === 'MARK_CAST') ? (tIdx * 35) : 0;
              var tDelay = impactDelayMs + extraStagger;
              self.scheduleSkillFx(tDelay, function () {
                if (!self.scene || !self.scene.isActive()) return;
                var tx = tg.x * TILE_SIZE + TILE_SIZE * 0.5;
                var ty = tg.y * TILE_SIZE + TILE_SIZE * 0.5;
                if (!impactAlreadyHandled) {
                  self.triggerTargetImpact(tg.x, tg.y, originGx, originGy, {
                    color: color,
                    heavy: heavyHit,
                    cameraKick: tIdx === 0
                  });
                }
                if (fxKind === 'VAMP_BATS' && T && T.SPRITE_EXT_FRAMES && typeof self.spawnCombatPixelVfx === 'function') {
                  self.spawnCombatPixelVfx(tx, ty, T.SPRITE_EXT_FRAMES.VFX_BLOOD_BATS, 82, null);
                }
                var burst = setAdd(self.add.circle(tx, ty, 10, color, 0.44));
                burst.setStrokeStyle(2, 0xffffff, 0.9);
                burst.setDepth(39);
                self.tweens.add({ targets: burst, scale: 2.05, alpha: 0, duration: 240, ease: 'Cubic.easeOut', onComplete: function () { burst.destroy(); } });
                if (targets.length <= 6) {
                  spawnSparks(tx, ty, color, 0xffffff, 4, 24, 210, 'spark', 0);
                }
                if (tg.label || tg.dmg) {
                  self.spawnFloatingText(tx, ty - 16, tg.label || ('-' + tg.dmg), tg.label ? '#fde68a' : '#fde047', 0);
                }
              });
            })(targets[t], t, col, fx.kind);
          }
        };

        // Beat 0: Primary Player Skill(s)
        for (var pIdx = 0; pIdx < primaryList.length; pIdx++) {
          (function (fxObj, idx) {
            self.scheduleSkillFx(idx * 95, function () { runSingleCastleFx(fxObj, true); });
          })(primaryList[pIdx], pIdx);
        }

        // Beat 1+: Secondary Relic Procs & Chain Explosions staggered cleanly so each hit reads!
        var secBaseDelay = primaryList.length > 0 ? Math.min(180, 115 + (primaryList.length - 1) * 55) : 0;
        for (var sIdx = 0; sIdx < secondaryList.length; sIdx++) {
          (function (fxObj, idx) {
            var beatDelay = Math.min(340, secBaseDelay + idx * 72);
            self.scheduleSkillFx(beatDelay, function () { runSingleCastleFx(fxObj, false); });
          })(secondaryList[sIdx], sIdx);
        }
      }

      playAbyssFx(fxList, state, T) {
        if (!Array.isArray(fxList) || !this.add || !this.tweens) return;
        var self = this;
        var pHeroAb = getPlayerHero(state);
        var AB_PRIMARY = { HERO_BOLT: true, HERO_DASH: true, POWER_BURST: true, HEAL_WAVE: true, RELIC_AWAKEN: true, STAIRS_UNSEAL: true, TELEGRAPH_BLAST: true, TRAP_TRIGGER: true, TRAP_DISARM: true };
        var abPrimaryCount = 0;
        var abSecondaryIdx = 0;
        for (var pc = 0; pc < fxList.length; pc++) {
          if (fxList[pc] && AB_PRIMARY[fxList[pc].type]) abPrimaryCount++;
        }

        for (var i = 0; i < fxList.length; i++) {
          var rawFx = fxList[i];
          if (!rawFx) continue;
          var beatDelay = AB_PRIMARY[rawFx.type] ? 0 : Math.min(320, (abPrimaryCount > 0 ? 110 : 0) + (abSecondaryIdx++) * 68);
          (function (fx) {
            self.scheduleSkillFx(beatDelay, function () {
              if (!self.scene || !self.scene.isActive()) return;
              if (fx.type === 'HERO_BOLT') {
                (function (ev) {
                  var sx = ev.fromX * TILE_SIZE + TILE_SIZE * 0.5;
                  var sy = ev.fromY * TILE_SIZE + TILE_SIZE * 0.5;
                  var ex = ev.toX * TILE_SIZE + TILE_SIZE * 0.5;
                  var ey = ev.toY * TILE_SIZE + TILE_SIZE * 0.5;
                  var col = typeof ev.color === 'number' ? ev.color : 0x60a5fa;
                  var ang = Math.atan2(ey - sy, ex - sx);
                  self.playCasterActionMotion(ev.fromX, ev.fromY, 'RECOIL', ev.toX, ev.toY, col);
                  var orb = self.add.rectangle(sx, sy, 22, 6, 0xffffff, 0.98);
                  orb.setStrokeStyle(2, col, 0.98);
                  orb.setRotation(ang);
                  orb.setDepth(38);
                  self.tweens.add({
                    targets: orb,
                    x: ex,
                    y: ey,
                    duration: 155,
                    ease: 'Cubic.easeIn',
                    onComplete: function () {
                      orb.destroy();
                      self.triggerTargetImpact(ev.toX, ev.toY, ev.fromX, ev.fromY, { color: col, heavy: true });
                      var burst = self.add.circle(ex, ey, 16, col, 0.45);
                      burst.setStrokeStyle(2.5, 0xffffff, 0.95);
                      burst.setDepth(38);
                      self.tweens.add({
                        targets: burst,
                        scale: 2.3,
                        alpha: 0,
                        duration: 240,
                        ease: 'Quad.easeOut',
                        onComplete: function () { burst.destroy(); }
                      });
                      if (ev.damage) {
                        self.spawnFloatingText(ex, ey - 18, '-' + ev.damage + ' ✨', '#93c5fd', 0);
                      }
                    }
                  });
                })(fx);
              } else if (fx.type === 'HERO_DASH') {
                var dsx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
                var dsy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
                var dex = fx.toX * TILE_SIZE + TILE_SIZE * 0.5;
                var dey = fx.toY * TILE_SIZE + TILE_SIZE * 0.5;
                if (pHeroAb) {
                  var abDashView = self.unitViewMap['hero_' + pHeroAb.id];
                  if (abDashView) self.playDashSlideWithAfterimages(abDashView, fx.fromX, fx.fromY, fx.toX, fx.toY, 0x38bdf8);
                }
                self.playDirectionalCameraKick(dsx, dsy, dex, dey, 3.5);
                self.spawnFloatingText(dex, dey - 24, '💨 질주!', '#7dd3fc', 0);
              } else if (fx.type === 'TELEGRAPH_BLAST' && Array.isArray(fx.tiles)) {
                if (self.cameras && self.cameras.main) self.cameras.main.shake(fx.hitPlayer ? 240 : 120, fx.hitPlayer ? 0.008 : 0.004);
                for (var tb = 0; tb < fx.tiles.length; tb++) {
                  var bTile = fx.tiles[tb];
                  var bx = bTile.x * TILE_SIZE + TILE_SIZE * 0.5;
                  var by = bTile.y * TILE_SIZE + TILE_SIZE * 0.5;
                  var blast = self.add.rectangle(bx, by, TILE_SIZE - 4, TILE_SIZE - 4, fx.hitPlayer ? 0xdc2626 : 0xf97316, 0.72);
                  blast.setStrokeStyle(2, 0xfef08a, 0.95);
                  blast.setDepth(36);
                  self.tweens.add({
                    targets: blast,
                    scale: 1.15,
                    alpha: 0,
                    duration: 420,
                    ease: 'Cubic.easeOut',
                    onComplete: function () { blast.destroy(); }
                  });
                }
                if (pHeroAb) {
                  var pwx = pHeroAb.x * TILE_SIZE + TILE_SIZE * 0.5;
                  var pwy = pHeroAb.y * TILE_SIZE + TILE_SIZE * 0.5;
                  if (fx.hitPlayer) {
                    if (!fx.blocked) self.triggerTargetImpact(pHeroAb.x, pHeroAb.y, pHeroAb.x, pHeroAb.y - 1, { color: 0xef4444, heavy: true });
                    self.spawnFloatingText(pwx, pwy - 28, fx.blocked ? '🛡️ 장판 방어!' : ('🔥 -' + (fx.damage || 15)), fx.blocked ? '#fde047' : '#ff6b7a', 0);
                  } else {
                    self.spawnFloatingText(pwx, pwy - 28, '⚡ 회피 성공! 보스 빈틈!', '#6ee7b7', 0);
                  }
                }
              } else if (fx.type === 'POWER_BURST') {
                var sx0 = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var sy0 = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var pCol = typeof fx.color === 'number' ? fx.color : 0xfde047;
                self.playCasterActionMotion(fx.x, fx.y, 'CAST_PULSE', fx.x, fx.y, pCol);
                var rOuter = self.add.circle(sx0, sy0, 18);
                rOuter.setStrokeStyle(3.5, pCol, 0.95);
                rOuter.isFilled = false;
                rOuter.setDepth(38);
                self.tweens.add({
                  targets: rOuter,
                  scale: 3.4,
                  alpha: 0,
                  duration: 460,
                  ease: 'Cubic.easeOut',
                  onComplete: function () { rOuter.destroy(); }
                });
                if (fx.name) {
                  self.spawnFloatingText(sx0, sy0 - 30, '✨ ' + fx.name, '#fef08a', 0);
                }
              } else if (fx.type === 'HEAL_WAVE') {
                var hx2 = fx.toX * TILE_SIZE + TILE_SIZE * 0.5;
                var hy2 = fx.toY * TILE_SIZE + TILE_SIZE * 0.5;
                self.playCasterActionMotion(fx.toX, fx.toY, 'CAST_PULSE', fx.toX, fx.toY, 0x34d399);
                var hRing = self.add.circle(hx2, hy2, 16, 0x34d399, 0.25);
                hRing.setStrokeStyle(2.6, 0xfde047, 0.95);
                hRing.setDepth(35);
                self.tweens.add({
                  targets: hRing,
                  scale: 2.3,
                  alpha: 0,
                  duration: 480,
                  ease: 'Cubic.easeOut',
                  onComplete: function () { hRing.destroy(); }
                });
                self.spawnFloatingText(hx2, hy2 - 26, '+' + (fx.amount >= 99 ? '전회복' : fx.amount + '♥') + (fx.armorGain && fx.armorGain < 99 ? ' +' + fx.armorGain + '🛡' : ''), '#6ee7b7', 0);
              } else if (fx.type === 'STAIRS_UNSEAL') {
                var ux = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var uy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var pillar = self.add.rectangle(ux, uy - 48, 28, 128, 0xfde047, 0.52);
                pillar.setDepth(36);
                self.tweens.add({
                  targets: pillar,
                  scaleX: 2.2,
                  alpha: 0,
                  duration: 950,
                  ease: 'Cubic.easeOut',
                  onComplete: function () { pillar.destroy(); }
                });
                self.spawnFloatingText(ux, uy - 40, '🔓 계단 봉인 해제!', '#6ee7b7', 0);
              } else if (fx.type === 'TRAP_TRIGGER') {
                var tx0 = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var ty0 = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                self.triggerTargetImpact(fx.x, fx.y, fx.x, fx.y - 1, { color: 0xef4444, heavy: true });
                var tRing = self.add.circle(tx0, ty0, 16, 0xef4444, 0.42);
                tRing.setStrokeStyle(2.6, 0xfca5a5, 0.96);
                tRing.setDepth(37);
                self.tweens.add({
                  targets: tRing,
                  scale: 2.5,
                  alpha: 0,
                  duration: 420,
                  ease: 'Cubic.easeOut',
                  onComplete: function () { tRing.destroy(); }
                });
                self.spawnFloatingText(tx0, ty0 - 28, (fx.trapType === 'LAVA' ? '🔥 용암! -' : '⚠ 함정! -') + (fx.damage || 6), '#fecaca', 0);
              } else if (fx.type === 'TRAP_DISARM') {
                var dx0 = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var dy0 = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var dRing = self.add.circle(dx0, dy0, 14);
                dRing.setStrokeStyle(2.4, 0x34d399, 0.95);
                dRing.isFilled = false;
                dRing.setDepth(36);
                self.tweens.add({
                  targets: dRing,
                  scale: 2.2,
                  alpha: 0,
                  duration: 420,
                  ease: 'Quad.easeOut',
                  onComplete: function () { dRing.destroy(); }
                });
                self.spawnFloatingText(dx0, dy0 - 26, '🔧 함정 해체! +' + (fx.gold || 15) + 'G', '#6ee7b7', 0);
              } else if (fx.type === 'RELIC_AWAKEN') {
                var awx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var awy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var awCol = typeof fx.color === 'number' ? fx.color : 0xfacc15;
                var isLeg = fx.tier === 'legendary';
                self.playCasterActionMotion(fx.x, fx.y, 'CAST_PULSE', fx.x, fx.y, awCol);
                self.playDirectionalCameraKick(awx, awy - 24, awx, awy + 24, isLeg ? 6.0 : 3.8);
                var awBeam = self.add.rectangle(awx, awy - 60, isLeg ? 46 : 32, 180, awCol, 0.56);
                awBeam.setDepth(39);
                self.tweens.add({
                  targets: awBeam,
                  scaleX: 2.5,
                  alpha: 0,
                  duration: 950,
                  ease: 'Cubic.easeOut',
                  onComplete: function () { awBeam.destroy(); }
                });
                for (var awr = 0; awr < 2; awr++) {
                  var awRing = self.add.circle(awx, awy, 18 + awr * 10);
                  awRing.setStrokeStyle(isLeg ? 4 : 3, awCol, 0.98);
                  awRing.isFilled = false;
                  awRing.setDepth(40);
                  self.tweens.add({
                    targets: awRing,
                    scale: 3.8 + awr * 0.9,
                    alpha: 0,
                    duration: 620 + awr * 160,
                    ease: 'Cubic.easeOut',
                    onComplete: function () { awRing.destroy(); }
                  });
                }
                var awBanner = self.add.text(awx, awy - 46, (isLeg ? '★ ' : '✨ ') + (fx.name || '유물 각성!'), {
                  fontFamily: '"Malgun Gothic", "Pretendard", sans-serif',
                  fontSize: isLeg ? '16px' : '14px',
                  fontStyle: 'bold',
                  color: isLeg ? '#fef08a' : '#f3e8ff',
                  stroke: '#09070f',
                  strokeThickness: 5,
                  backgroundColor: '#1a1226'
                }).setOrigin(0.5, 0.5).setPadding(10, 4, 10, 4).setDepth(44);
                self.tweens.add({
                  targets: awBanner,
                  y: awy - 92,
                  alpha: 0,
                  duration: 1550,
                  ease: 'Cubic.easeOut',
                  onComplete: function () { awBanner.destroy(); }
                });
              } else if (fx.type === 'LIGHTNING_STRIKE') {
                var lx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var ly = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                self.triggerTargetImpact(fx.x, fx.y, fx.x, fx.y - 2, { color: 0xfacc15, heavy: true });
                var gBolt = self.add.graphics().setDepth(41);
                gBolt.lineStyle(5, 0x38bdf8, 0.95);
                gBolt.beginPath();
                gBolt.moveTo(lx - 8, ly - 170);
                gBolt.lineTo(lx + 14, ly - 115);
                gBolt.lineTo(lx - 12, ly - 65);
                gBolt.lineTo(lx + 8, ly - 24);
                gBolt.lineTo(lx, ly);
                gBolt.strokePath();
                gBolt.lineStyle(2.5, 0xfef9c3, 1);
                gBolt.strokePath();
                self.tweens.add({ targets: gBolt, alpha: 0, duration: 360, ease: 'Cubic.easeOut', onComplete: function () { gBolt.destroy(); } });
                var lFlash = self.add.circle(lx, ly, 24, 0xfacc15, 0.6);
                lFlash.setDepth(40);
                self.tweens.add({ targets: lFlash, scale: 2.2, alpha: 0, duration: 320, onComplete: function () { lFlash.destroy(); } });
                self.spawnFloatingText(lx, ly - 26, '⚡ -' + (fx.damage || 10), '#fef08a', 0);
              } else if (fx.type === 'FLAME_NOVA') {
                var fnx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var fny = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                self.triggerTargetImpact(fx.x, fx.y, pHeroAb ? pHeroAb.x : fx.x, pHeroAb ? pHeroAb.y : fx.y, { color: 0xf97316, heavy: true });
                var fRing = self.add.circle(fnx, fny, 24, 0xf97316, 0.36);
                fRing.setStrokeStyle(3.5, 0xfef08a, 0.95);
                fRing.setDepth(38);
                self.tweens.add({ targets: fRing, scale: 3.1, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: function () { fRing.destroy(); } });
                if (T && T.SPRITE_EXT_FRAMES && typeof self.spawnCombatPixelVfx === 'function') {
                  self.spawnCombatPixelVfx(fnx, fny, T.SPRITE_EXT_FRAMES.VFX_DRAGON_FIRE, 108, null);
                }
                self.spawnFloatingText(fnx, fny - 26, '🔥 용염 -' + (fx.damage || 7), '#fb923c', 40);
              } else if (fx.type === 'ORBIT_SLASH') {
                var osx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var osy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var osRad = fx.radius || 2;
                var osRing = self.add.circle(osx, osy, 26);
                osRing.setStrokeStyle(5, 0xfde047, 0.98);
                osRing.isFilled = false;
                osRing.setDepth(39);
                self.tweens.add({ targets: osRing, scale: 1.9 + osRad * 1.1, alpha: 0, duration: 400, ease: 'Cubic.easeOut', onComplete: function () { osRing.destroy(); } });
                self.spawnFloatingText(osx, osy - 28, '⚔️ 성검진 -' + (fx.damage || 9), '#fef08a', 0);
              } else if (fx.type === 'BAT_SWARM') {
                var bsx = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
                var bsy = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
                var bex = fx.toX * TILE_SIZE + TILE_SIZE * 0.5;
                var bey = fx.toY * TILE_SIZE + TILE_SIZE * 0.5;
                var batLvFx = fx.level || 1;
                self.triggerTargetImpact(fx.toX, fx.toY, fx.fromX, fx.fromY, { color: 0xe11d48, heavy: false });
                if (T && T.SPRITE_EXT_FRAMES && typeof self.spawnCombatPixelVfx === 'function') {
                  self.spawnCombatPixelVfx(bex, bey, T.SPRITE_EXT_FRAMES.VFX_BLOOD_BATS, 78 + batLvFx * 16, null);
                }
                var drainOrb = self.add.circle(bex, bey, 5 + batLvFx * 1.5, 0xe11d48, 0.95);
                drainOrb.setStrokeStyle(1.8, 0xfecdd3, 1);
                drainOrb.setDepth(39);
                self.tweens.add({ targets: drainOrb, x: bsx, y: bsy, duration: 280, ease: 'Quad.easeIn', onComplete: function () { drainOrb.destroy(); } });
                if (fx.heal) self.spawnFloatingText(bsx, bsy - 26, '🩸 +' + fx.heal + '♥', '#fb7185', 60);
              } else if (fx.type === 'VOID_CHAIN') {
                var vfx1 = fx.fromX * TILE_SIZE + TILE_SIZE * 0.5;
                var vfy1 = fx.fromY * TILE_SIZE + TILE_SIZE * 0.5;
                var vfx2 = fx.toX * TILE_SIZE + TILE_SIZE * 0.5;
                var vfy2 = fx.toY * TILE_SIZE + TILE_SIZE * 0.5;
                var vcLvFx = fx.level || 1;
                self.triggerTargetImpact(fx.toX, fx.toY, fx.fromX, fx.fromY, { color: 0xc084fc, heavy: vcLvFx >= 2 });
                var gChain = self.add.graphics().setDepth(41);
                gChain.lineStyle(3.5 + vcLvFx * 1.5, 0xc084fc, 0.96);
                gChain.beginPath();
                gChain.moveTo(vfx1, vfy1);
                gChain.lineTo((vfx1 + vfx2) * 0.5 + 10, (vfy1 + vfy2) * 0.5 - 12);
                gChain.lineTo(vfx2, vfy2);
                gChain.strokePath();
                gChain.lineStyle(2, 0xf5d0fe, 1);
                gChain.strokePath();
                self.tweens.add({ targets: gChain, alpha: 0, duration: 400, onComplete: function () { gChain.destroy(); } });
                self.spawnFloatingText(vfx2, vfy2 - 22, '🔱 연쇄 -' + (fx.damage || 10), '#e879f9', 0);
              } else if (fx.type === 'FROST_NOVA') {
                var frx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var fry = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var frRadFx = fx.radius || 2;
                var frLvFx = fx.level || 1;
                if (frLvFx >= 3) self.playDirectionalCameraKick(frx, fry - 20, frx, fry + 20, 4.2);
                var frRing = self.add.circle(frx, fry, 22, 0x38bdf8, 0.28 + frLvFx * 0.06);
                frRing.setStrokeStyle(3 + frLvFx, 0xbae6fd, 0.98);
                frRing.setDepth(39);
                self.tweens.add({ targets: frRing, scale: 1.8 + frRadFx * 1.45, alpha: 0, duration: 480, ease: 'Cubic.easeOut', onComplete: function () { frRing.destroy(); } });
                self.spawnFloatingText(frx, fry - 28, '❄️ 서리 폭발 -' + (fx.damage || 6), '#7dd3fc', 0);
              } else if (fx.type === 'SHADOW_BURST') {
                var shx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var shy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var shRadFx = fx.radius || 1;
                var shLvFx = fx.level || 1;
                var shRing = self.add.circle(shx, shy, 20, 0x7e22ce, 0.34 + shLvFx * 0.06);
                shRing.setStrokeStyle(3 + shLvFx, 0xe879f9, 0.96);
                shRing.setDepth(39);
                self.tweens.add({ targets: shRing, scale: 1.7 + shRadFx * 1.35, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: function () { shRing.destroy(); } });
                self.spawnFloatingText(shx, shy - 28, '💨 분신 참격 -' + (fx.damage || 6), '#e9d5ff', 0);
              } else if (fx.type === 'HOLY_NOVA') {
                var hnx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var hny = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var hnRad = fx.radius || 2;
                var hnLv = fx.level || 1;
                if (hnLv >= 4) self.playDirectionalCameraKick(hnx, hny - 20, hnx, hny + 20, 4.2);
                var hnRing = self.add.circle(hnx, hny, 22, 0x34d399, 0.25 + hnLv * 0.04);
                hnRing.setStrokeStyle(3 + hnLv * 0.7, 0xfde047, 0.98);
                hnRing.setDepth(39);
                self.tweens.add({ targets: hnRing, scale: 1.6 + hnRad * 1.4, alpha: 0, duration: 520, ease: 'Cubic.easeOut', onComplete: function () { hnRing.destroy(); } });
                var hnLabel = (fx.hits > 0 ? ('🏆 성광 -' + fx.damage + ' · ') : '🏆 ') + '+' + (fx.heal || 4) + '♥';
                self.spawnFloatingText(hnx, hny - 28, hnLabel, '#a7f3d0', 0);
              } else if (fx.type === 'BOMBARD') {
                (function (ev) {
                  var bfx = ev.fromX * TILE_SIZE + TILE_SIZE * 0.5;
                  var bfy = ev.fromY * TILE_SIZE + TILE_SIZE * 0.5;
                  var btx = ev.x * TILE_SIZE + TILE_SIZE * 0.5;
                  var bty = ev.y * TILE_SIZE + TILE_SIZE * 0.5;
                  var bLv = ev.level || 1;
                  var shell = self.add.circle(bfx, bfy, 6 + bLv * 0.8, 0xf97316, 0.96);
                  shell.setStrokeStyle(2, 0xfef08a, 1);
                  shell.setDepth(41);
                  self.tweens.add({
                    targets: shell,
                    x: btx,
                    y: bty,
                    scale: 1.4,
                    duration: 175 + (ev.volley || 0) * 55,
                    ease: 'Cubic.easeIn',
                    onComplete: function () {
                      shell.destroy();
                      self.triggerTargetImpact(ev.x, ev.y, ev.fromX, ev.fromY, { color: 0xf97316, heavy: bLv >= 3 });
                      var exp = self.add.circle(btx, bty, ev.splashRadius > 0 ? 28 : 16, 0xf97316, 0.5);
                      exp.setStrokeStyle(3 + bLv * 0.6, 0xfef08a, 0.98);
                      exp.setDepth(40);
                      self.tweens.add({
                        targets: exp,
                        scale: ev.splashRadius > 0 ? (2.6 + bLv * 0.25) : 1.9,
                        alpha: 0,
                        duration: 380,
                        ease: 'Cubic.easeOut',
                        onComplete: function () { exp.destroy(); }
                      });
                      self.spawnFloatingText(btx, bty - 24, '💣 -' + (ev.damage || 6), '#fdba74', (ev.volley || 0) * 50);
                    }
                  });
                })(fx);
              } else if (fx.type === 'GALE_CYCLONE') {
                var gcx = fx.x * TILE_SIZE + TILE_SIZE * 0.5;
                var gcy = fx.y * TILE_SIZE + TILE_SIZE * 0.5;
                var gcDirs = (fx.dirs || 4) >= 8
                  ? [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]]
                  : [[1, 0], [-1, 0], [0, 1], [0, -1]];
                var gcRngPx = (fx.range || 2) * TILE_SIZE;
                var gcLvFx = fx.level || 1;
                var gGale = self.add.graphics().setDepth(41);
                gGale.lineStyle(3 + gcLvFx * 0.9, 0x2dd4bf, 0.95);
                for (var gd = 0; gd < gcDirs.length; gd++) {
                  gGale.beginPath();
                  gGale.moveTo(gcx, gcy);
                  gGale.lineTo(gcx + gcDirs[gd][0] * gcRngPx, gcy + gcDirs[gd][1] * gcRngPx);
                  gGale.strokePath();
                }
                gGale.lineStyle(1.8, 0xccfbf1, 1);
                for (var gd2 = 0; gd2 < gcDirs.length; gd2++) {
                  gGale.beginPath();
                  gGale.moveTo(gcx, gcy);
                  gGale.lineTo(gcx + gcDirs[gd2][0] * gcRngPx, gcy + gcDirs[gd2][1] * gcRngPx);
                  gGale.strokePath();
                }
                self.tweens.add({ targets: gGale, alpha: 0, duration: 420, ease: 'Cubic.easeOut', onComplete: function () { gGale.destroy(); } });
                self.spawnFloatingText(gcx, gcy - 30, '🌪️ 질풍 검기 -' + (fx.damage || 6), '#5eead4', 0);
              } else if (fx.type === 'STARFALL') {
                (function (ev) {
                  var stx = ev.x * TILE_SIZE + TILE_SIZE * 0.5;
                  var sty = ev.y * TILE_SIZE + TILE_SIZE * 0.5;
                  var sLv = ev.level || 1;
                  var delay = (ev.index || 0) * 60;
                  var meteor = self.add.circle(stx + 48, sty - 130, 7 + sLv * 0.9, 0x60a5fa, 0.96);
                  meteor.setStrokeStyle(2.2, 0xfef08a, 1);
                  meteor.setDepth(42);
                  self.tweens.add({
                    targets: meteor,
                    x: stx,
                    y: sty,
                    delay: delay,
                    duration: 185,
                    ease: 'Cubic.easeIn',
                    onComplete: function () {
                      meteor.destroy();
                      self.triggerTargetImpact(ev.x, ev.y, ev.x + 1, ev.y - 2, { color: 0x60a5fa, heavy: sLv >= 3 });
                      var starRing = self.add.circle(stx, sty, ev.splash > 0 ? 22 : 14, 0x60a5fa, 0.44);
                      starRing.setStrokeStyle(2.8 + sLv * 0.5, 0xfef08a, 0.98);
                      starRing.setDepth(41);
                      self.tweens.add({
                        targets: starRing,
                        scale: ev.splash > 0 ? (2.5 + sLv * 0.25) : 1.9,
                        alpha: 0,
                        duration: 380,
                        ease: 'Cubic.easeOut',
                        onComplete: function () { starRing.destroy(); }
                      });
                      self.spawnFloatingText(stx, sty - 22 - (ev.index || 0) * 14, '☄️ -' + (ev.damage || 4), '#93c5fd', 0);
                    }
                  });
                })(fx);
              }
            });
          })(rawFx);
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
          if (dx < ax) atkView.sprite.setFlipX(true);
          else if (dx > ax) atkView.sprite.setFlipX(false);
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

        // Defender knockback recoil (Back.Out) + white/red hit flash
        if (defView && defView.container.visible) {
          var kbDx = dx - ax;
          var kbDy = dy - ay;
          var kbLen = Math.hypot(kbDx, kbDy);
          var kbNx = kbLen > 0.001 ? kbDx / kbLen : 1;
          var kbNy = kbLen > 0.001 ? kbDy / kbLen : 0;
          var defOriginX = defView.container.x;
          var defOriginY = defView.container.y;
          var kbDist = 7;

          this.tweens.killTweensOf(defView.container);
          this.tweens.add({
            targets: defView.container,
            x: defOriginX + kbNx * kbDist,
            y: defOriginY + kbNy * kbDist,
            duration: 55,
            ease: 'Quad.easeOut',
            onComplete: function () {
              if (!defView || !defView.container || !defView.container.scene) return;
              this.tweens.add({
                targets: defView.container,
                x: defOriginX,
                y: defOriginY,
                duration: 165,
                ease: 'Back.Out'
              });
            }.bind(this)
          });

          defView.sprite.setTintFill(0xffffff);
          this.time.delayedCall(60, function () {
            if (defView && defView.sprite && defView.sprite.scene) {
              defView.sprite.setTint(0xff6b6b);
            }
          });
          this.time.delayedCall(125, function () {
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

        // Dedicated 16-bit Pixel Combat VFX popup (`spritesheet_ext` frames 12..14)
        if (T.SPRITE_EXT_FRAMES) {
          var isVampClash = Boolean(
            (cr.attackerId && String(cr.attackerId).indexOf('vampire') !== -1) ||
            (cr.defenderId && String(cr.defenderId).indexOf('vampire') !== -1) ||
            (cr.attackerName && String(cr.attackerName).indexOf('노스페라투') !== -1) ||
            (cr.defenderName && String(cr.defenderName).indexOf('노스페라투') !== -1)
          );
          var isDragonClash = Boolean(
            (cr.attackerId && (String(cr.attackerId).indexOf('bahamut') !== -1 || String(cr.attackerId).indexOf('dragon') !== -1)) ||
            (cr.defenderId && (String(cr.defenderId).indexOf('bahamut') !== -1 || String(cr.defenderId).indexOf('dragon') !== -1)) ||
            (cr.attackerName && (String(cr.attackerName).indexOf('바하무트') !== -1 || String(cr.attackerName).indexOf('적룡') !== -1)) ||
            (cr.defenderName && (String(cr.defenderName).indexOf('바하무트') !== -1 || String(cr.defenderName).indexOf('적룡') !== -1))
          );
          var vfxFrame = isVampClash
            ? T.SPRITE_EXT_FRAMES.VFX_BLOOD_BATS
            : (isDragonClash ? T.SPRITE_EXT_FRAMES.VFX_DRAGON_FIRE : T.SPRITE_EXT_FRAMES.VFX_PIXEL_SLASH);
          var hitTint = strikeA.blockedByShield ? 0xffe066 : null;
          var hitSparkColor = null;
          if (!hitTint && cr.attackerId && player && cr.attackerId === player.id && typeof window !== 'undefined' && window.OtherHeroesAchievements) {
            var vfxCos = window.OtherHeroesAchievements.getEquippedCosmetics(player.classId || '');
            if (vfxCos && vfxCos.hitVfx && vfxCos.hitVfx.tint) {
              hitTint = vfxCos.hitVfx.tint;
              hitSparkColor = vfxCos.hitVfx.sparkColor || hitTint;
            }
          }
          this.spawnCombatPixelVfx(dx, dy, vfxFrame, isDragonClash ? 92 : 76, hitTint);
          if (hitSparkColor && this.add && this.tweens) {
            for (var sp = 0; sp < 8; sp++) {
              var ang = (Math.PI * 2 * sp) / 8 + Math.random() * 0.25;
              var dist = 22 + Math.random() * 20;
              var sz = sp % 2 === 0 ? 5 : 4;
              var spark = this.add.rectangle(dx, dy, sz, sz, sp % 2 === 0 ? hitTint : hitSparkColor, 0.95);
              spark.setDepth(39);
              this.tweens.add({
                targets: spark,
                x: dx + Math.cos(ang) * dist,
                y: dy + Math.sin(ang) * dist,
                alpha: 0,
                duration: 280,
                ease: 'Cubic.easeOut',
                onComplete: function () { spark.destroy(); }
              });
            }
          }
        }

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

      playHeroPowerVfx(gx, gy, labelText, targetGx, targetGy, opts) {
        var o = opts || {};
        var CLASS_COLORS = {
          paladin: 0xfde047,
          berserker: 0xef4444,
          rogue: 0xa855f7,
          archmage: 0x38bdf8,
          ranger: 0x34d399,
          diplomat: 0xf59e0b,
          dark_knight: 0xc026d3,
          darkknight: 0xc026d3,
          alchemist: 0x10b981,
          vampire_hunter: 0xe2e8f0,
          healer: 0xfef08a,
          phantom_knight: 0x818cf8,
          abyss_witch: 0xd946ef
        };
        var col = typeof o.color === 'number' ? o.color : (CLASS_COLORS[o.heroClassId] || 0x60a5fa);
        var wx = gx * TILE_SIZE + TILE_SIZE * 0.5;
        var wy = gy * TILE_SIZE + TILE_SIZE * 0.5;
        var isRanged = typeof targetGx === 'number' && typeof targetGy === 'number' && (targetGx !== gx || targetGy !== gy);
        var self = this;

        this.playCasterActionMotion(gx, gy, isRanged ? 'RECOIL' : 'CAST_PULSE', isRanged ? targetGx : gx, isRanged ? targetGy : gy, col);

        var ring = this.add.circle(wx, wy, 14);
        ring.setStrokeStyle(3.2, col, 0.95);
        ring.isFilled = false;
        ring.setDepth(35);

        this.tweens.add({
          targets: ring,
          scale: isRanged ? 2.1 : 3.0,
          alpha: 0,
          duration: 340,
          ease: 'Cubic.easeOut',
          onComplete: function () { ring.destroy(); }
        });

        // Crisp rising pixel motes for self-buff/cast aura
        for (var sp = 0; sp < 6; sp++) {
          var ox = wx + ((sp % 3) - 1) * 16 + (sp >= 3 ? 6 : -6);
          var oy = wy + 10 - (sp % 2) * 8;
          var mote = this.add.rectangle(ox, oy, 4, 4, sp % 2 === 0 ? 0xffffff : col, 0.95).setDepth(38);
          this.tweens.add({
            targets: mote,
            y: oy - (26 + (sp % 3) * 10),
            alpha: 0,
            duration: 340 + sp * 28,
            ease: 'Cubic.easeOut',
            onComplete: function () { mote.destroy(); }
          });
        }

        if (labelText) {
          this.spawnFloatingText(wx, wy - 24, labelText, '#fef08a', 0);
        }

        if (isRanged) {
          var tx = targetGx * TILE_SIZE + TILE_SIZE * 0.5;
          var ty = targetGy * TILE_SIZE + TILE_SIZE * 0.5;
          var ang = Math.atan2(ty - wy, tx - wx);
          var bolt = this.add.rectangle(wx, wy, 24, 5.5, 0xffffff, 0.98);
          bolt.setStrokeStyle(2, col, 0.98);
          bolt.setRotation(ang);
          bolt.setDepth(39);
          this.tweens.add({
            targets: bolt,
            x: tx,
            y: ty,
            duration: 145,
            ease: 'Cubic.easeIn',
            onComplete: function () {
              bolt.destroy();
              self.triggerTargetImpact(targetGx, targetGy, gx, gy, { color: col, heavy: true });
              var impact = self.add.circle(tx, ty, 14, col, 0.45);
              impact.setStrokeStyle(2.5, 0xffffff, 0.95);
              impact.setDepth(39);
              self.tweens.add({
                targets: impact,
                scale: 2.3,
                alpha: 0,
                duration: 240,
                ease: 'Cubic.easeOut',
                onComplete: function () { impact.destroy(); }
              });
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

      spawnAmbientSparkle() {
        if (!this.currentState || !this.cameras || !this.cameras.main || !this.add || !this.tweens) return;
        var T = getTypes();
        if (!T) return;
        var view = this.cameras.main.worldView;
        var minX = Math.max(0, Math.floor(view.x / TILE_SIZE));
        var maxX = Math.min(this.mapWidth - 1, Math.ceil(view.right / TILE_SIZE));
        var minY = Math.max(0, Math.floor(view.y / TILE_SIZE));
        var maxY = Math.min(this.mapHeight - 1, Math.ceil(view.bottom / TILE_SIZE));
        if (maxX < minX || maxY < minY) return;

        for (var tries = 0; tries < 6; tries++) {
          var tx = minX + Math.floor(Math.random() * (maxX - minX + 1));
          var ty = minY + Math.floor(Math.random() * (maxY - minY + 1));
          var cell = getTileCell(this.currentState, tx, ty);
          if (!cell || getTileFog(this.currentState, tx, ty, cell) !== T.FOG_STATES.VISIBLE) continue;
          var tid = getTileId(cell);
          var isWater = tid === 4;
          var isRuin = tid === 5;
          var isCity = tid >= 8 && tid <= 12;
          if (!isWater && !isRuin && !isCity) continue;

          var wx = tx * TILE_SIZE + 10 + Math.random() * (TILE_SIZE - 20);
          var wy = ty * TILE_SIZE + 10 + Math.random() * (TILE_SIZE - 20);
          var size = Math.random() < 0.5 ? 2 : 3;
          var color = isWater ? 0xbae6fd : (isCity ? 0xfef08a : 0xe9d5ff);
          var sp = this.add.rectangle(wx, wy, size, size, color, 0);
          sp.setDepth(17);
          this.tweens.add({
            targets: sp,
            alpha: 0.92,
            y: wy - 5,
            duration: 240,
            yoyo: true,
            hold: 100,
            ease: 'Sine.easeInOut',
            onComplete: function () { sp.destroy(); }
          });
          return;
        }
      }

      update(time) {
        // Subtle idle breathing for living heroes & bosses (per-unit phase offset)
        var tSec = (time || 0) * 0.0042;
        var uKeys = Object.keys(this.unitViewMap);
        for (var i = 0; i < uKeys.length; i++) {
          var v = this.unitViewMap[uKeys[i]];
          if (!v || !v.isBreathingUnit || !v.container || !v.container.visible || !v.sprite) continue;
          if (v.isHopping) continue;
          var breath = 1 + Math.sin(tSec + v.breathPhase) * 0.025;
          v.sprite.scaleY = v.baseScaleY * breath;
        }

        // Lightweight ambient sparkle (max 1 spawned per ~18 frames)
        this.sparkleTick++;
        if (this.sparkleTick % 18 === 0) {
          this.spawnAmbientSparkle();
        }
        if (this.hasActiveCosmeticSparkle && this.playerFootRing && this.playerFootRing.visible) {
          if (this.sparkleTick % 7 === 0 && this.currentState && this.add && this.tweens) {
            var pHero = getPlayerHero(this.currentState);
            if (pHero && pHero.alive && typeof window !== 'undefined' && window.OtherHeroesAchievements) {
              var pCos = window.OtherHeroesAchievements.getEquippedCosmetics(pHero.classId || '');
              var spCol = (pCos && pCos.footAura && pCos.footAura.sparkColor) || (pCos && pCos.skin && pCos.skin.sparkColor) || 0xffd700;
              var sx = this.playerFootRing.x + (Math.random() * 2 - 1) * 22;
              var sy = this.playerFootRing.y + (Math.random() * 2 - 1) * 14;
              var dot = this.add.rectangle(sx, sy, 4, 4, spCol, 0.92);
              dot.setDepth(26);
              this.tweens.add({
                targets: dot,
                y: sy - (18 + Math.random() * 14),
                alpha: 0,
                duration: 520,
                ease: 'Sine.easeOut',
                onComplete: function () { dot.destroy(); }
              });
            }
          }
        }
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

        if (this.abyssStairsMarker && this.abyssStairsMarker.container && this.abyssStairsMarker.container.visible) {
          if (this.abyssStairsMarker.ring) {
            this.abyssStairsMarker.ring.setScale(1 + Math.sin(this.pulsePhase * 1.4) * 0.12);
          }
        }

        if (Array.isArray(this.abyssTelegraphPool)) {
          var tgAlpha = 0.28 + (Math.sin(this.pulsePhase * 2.2) + 1) * 0.14;
          for (var tgp = 0; tgp < this.abyssTelegraphPool.length; tgp++) {
            var tgItem = this.abyssTelegraphPool[tgp];
            if (tgItem && tgItem.visible && tgItem.rectRef) {
              tgItem.rectRef.setAlpha(tgAlpha);
            }
          }
        }

        if (this.abyssHeroAura && this.abyssHeroAura.container && this.abyssHeroAura.container.visible) {
          var orbs = this.abyssHeroAura.orbiters || [];
          for (var ao = 0; ao < orbs.length; ao++) {
            var oItem = orbs[ao];
            var ang = this.pulsePhase * oItem.speed + oItem.phaseOffset;
            oItem.node.setPosition(Math.cos(ang) * oItem.radius, Math.sin(ang) * oItem.radius);
            if (oItem.rotateWithOrbit) {
              oItem.node.setRotation(ang + Math.PI * 0.5);
            }
          }
          var aRings = this.abyssHeroAura.rings || [];
          for (var ar = 0; ar < aRings.length; ar++) {
            aRings[ar].setScale(1 + Math.sin(this.pulsePhase * 1.15 + ar) * 0.06);
          }
        }

        // Subtle volcanic ash/ember atmosphere around the central throne when Bahamut is ACTIVE (Stage 1 only)
        this.emberTick++;
        if (this.currentState && this.currentState.mode !== 'ABYSS_DUNGEON' && this.currentState.centralRaid && this.currentState.centralRaid.status === 'ACTIVE') {
          if (this.emberTick % 3 === 0) {
            this.spawnVolcanicEmber();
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
      pixelArt: false,
      antialias: true,
      roundPixels: false,
      render: {
        antialias: true,
        pixelArt: false,
        roundPixels: false,
        preserveDrawingBuffer: true,
        powerPreference: 'default'
      },
      scale: {
        mode: Phaser.Scale.RESIZE,
        autoCenter: Phaser.Scale.NO_CENTER
      },
      scene: [BootScene, WorldScene]
    };

    activeGame = new Phaser.Game(config);

    // Lightweight recovery on tab/window return & WebGL context restoration
    if (typeof window !== 'undefined' && typeof document !== 'undefined') {
      var recoverCanvasRender = function () {
        if (!activeGame || activeGame.isDestroyed) return;
        try {
          if (activeGame.loop && typeof activeGame.loop.wake === 'function') {
            activeGame.loop.wake();
          }
          var host = document.getElementById(containerId);
          if (host && activeGame.scale) {
            var width = Math.max(320, host.clientWidth || window.innerWidth || 960);
            var height = Math.max(240, host.clientHeight || window.innerHeight || 700);
            activeGame.scale.resize(width, height);
          }
          if (activeGame.scale && typeof activeGame.scale.refresh === 'function') {
            activeGame.scale.refresh();
          }
          if (activeWorldScene && activeWorldScene.scene && activeWorldScene.scene.isActive()) {
            if (activeWorldScene.cameras && activeWorldScene.cameras.main) {
              activeWorldScene.cameras.main.dirty = true;
            }
            if (activeWorldScene.currentState && typeof activeWorldScene.syncState === 'function') {
              activeWorldScene.syncState(activeWorldScene.currentState, { skipCombatAnim: true });
            }
          }
        } catch (err) {
          // Ignore transient recovery errors
        }
      };

      var scheduleRecover = function () {
        if (document.visibilityState === 'hidden') return;
        setTimeout(recoverCanvasRender, 80);
        setTimeout(recoverCanvasRender, 240);
      };

      if (!window.__otherHeroesVisibilityBound) {
        window.__otherHeroesVisibilityBound = true;
        document.addEventListener('visibilitychange', scheduleRecover);
        window.addEventListener('focus', scheduleRecover);
        window.addEventListener('pageshow', scheduleRecover);
        window.addEventListener('resize', scheduleRecover);
      }

      // The first layout can still be settling when Phaser creates its canvas,
      // especially on desktop browsers restoring a previously minimized window.
      scheduleRecover();

      if (activeGame.events) {
        activeGame.events.on('contextrestored', function () {
          recoverCanvasRender();
          if (activeWorldScene && activeWorldScene.currentState && typeof activeWorldScene.syncState === 'function') {
            activeWorldScene.syncState(activeWorldScene.currentState);
          }
        });
      }
      if (activeGame.canvas) {
        activeGame.canvas.addEventListener('webglcontextlost', function (e) {
          if (e && typeof e.preventDefault === 'function') e.preventDefault();
        }, false);
        activeGame.canvas.addEventListener('webglcontextrestored', scheduleRecover, false);
      }
    }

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
