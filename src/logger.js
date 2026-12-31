/**
 * Other Heroes (그 외의 영웅들) — Structured Gameplay Telemetry & Playlog Recorder (`src/logger.js`)
 * Captures game starts, every turn action, combat results, broadcasts, endings, and runtime errors.
 * Persists latest session in localStorage and supports 1-click JSON log file download.
 *
 * Zero-CORS UMD Module: Compatible with Node.js and Browser (`window.OtherHeroesPlayLog`).
 */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesPlayLog = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesPlayLog = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function () {
  'use strict';

  var STORAGE_KEY = 'other_heroes_playlog_v1';
  var MAX_ENTRIES = 1500;

  var session = {
    version: '1.0.0',
    startedAt: null,
    seed: null,
    difficulty: null,
    playerClassId: null,
    userAgent: (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : 'unknown',
    entries: []
  };

  function nowIso() {
    try {
      return new Date().toISOString();
    } catch (e) {
      return String(Date.now());
    }
  }

  function persist() {
    try {
      if (typeof window !== 'undefined' && window.localStorage) {
        window.localStorage.setItem(STORAGE_KEY, JSON.stringify(session));
      }
    } catch (e) {
      // Ignore storage quota errors
    }
  }

  function pushEntry(entry) {
    session.entries.push(entry);
    if (session.entries.length > MAX_ENTRIES) {
      session.entries.splice(0, session.entries.length - MAX_ENTRIES);
    }
    persist();
  }

  function snapshotPlayer(hero) {
    if (!hero) return null;
    return {
      id: hero.id,
      x: hero.x,
      y: hero.y,
      lv: hero.level,
      hp: hero.hp,
      maxHp: hero.maxHp,
      armor: hero.armor,
      atk: hero.atk,
      gold: hero.gold,
      potions: hero.potions,
      gears: Array.isArray(hero.equipments) ? hero.equipments.length : 0,
      relics: Array.isArray(hero.spiritRelics) ? hero.spiritRelics.length : 0,
      cursedRelics: Array.isArray(hero.cursedRelics) ? hero.cursedRelics.map(function (r) { return r.id + ':L' + (r.level || 1); }) : undefined,
      archetype: hero.archetype || undefined,
      build: hero.buildId ? (hero.buildId + ':L' + (hero.buildTier || 1)) : undefined,
      energy: hero.archetype === 'SURVIVAL' ? hero.survivalEnergy : undefined,
      kills: (hero.monsterKills !== undefined) ? { m: hero.monsterKills, h: hero.heroKills || 0 } : undefined,
      cd: hero.powerCooldown,
      alive: hero.alive
    };
  }

  function startSession(state) {
    var player = state && Array.isArray(state.heroes)
      ? state.heroes.find(function (h) { return h && h.isPlayer; })
      : null;
    session = {
      version: '1.0.0',
      mode: state ? (state.mode || 'CONTINENT') : 'CONTINENT',
      startedAt: nowIso(),
      seed: state ? state.seed : null,
      difficulty: state ? (state.difficulty || 'NORMAL') : 'NORMAL',
      playerClassId: player ? player.id : null,
      userAgent: (typeof navigator !== 'undefined' && navigator.userAgent) ? navigator.userAgent : 'unknown',
      entries: []
    };
    pushEntry({
      t: nowIso(),
      type: 'SESSION_START',
      mode: session.mode,
      turn: state ? state.turn : 1,
      seed: session.seed,
      difficulty: session.difficulty,
      player: snapshotPlayer(player)
    });
  }

  function recordAction(action, prevState, nextState) {
    if (!nextState) return;
    var nextPlayer = Array.isArray(nextState.heroes)
      ? nextState.heroes.find(function (h) { return h && h.isPlayer; })
      : null;

    var prevBLen = prevState && Array.isArray(prevState.broadcasts) ? prevState.broadcasts.length : 0;
    var nextBroadcasts = Array.isArray(nextState.broadcasts) ? nextState.broadcasts : [];
    var newBroadcasts = [];
    for (var i = prevBLen; i < nextBroadcasts.length; i++) {
      var b = nextBroadcasts[i];
      if (b) newBroadcasts.push((b.category || 'INFO') + ': ' + (b.text || b.message || ''));
    }

    var entry = {
      t: nowIso(),
      type: 'ACTION',
      mode: nextState.mode || 'CONTINENT',
      turn: nextState.turn,
      status: nextState.status,
      action: action ? {
        type: action.type,
        subAction: action.subAction || undefined,
        choice: action.choice || undefined,
        dx: action.dx,
        dy: action.dy
      } : null,
      stopReason: nextState.autoExploreStopReason || undefined,
      player: snapshotPlayer(nextPlayer)
    };

    if (nextState.mode === 'CASTLE_NOSFERATU') {
      entry.castle = {
        alive: nextState.aliveCount,
        mistPhase: nextState.bloodMist ? nextState.bloodMist.phase : 0,
        mistR: nextState.bloodMist ? nextState.bloodMist.safeRadius : 18,
        bloodMoon: Boolean(nextState.bloodMoon && nextState.bloodMoon.active),
        fxCount: Array.isArray(nextState.lastCastleFx) ? nextState.lastCastleFx.length : 0
      };
    }

    if (nextState.lastCombatResult && nextState.lastCombatResult !== (prevState && prevState.lastCombatResult)) {
      var cr = nextState.lastCombatResult;
      entry.combat = {
        attacker: cr.attackerName || cr.attackerId,
        defender: cr.defenderName || cr.defenderId,
        attackerHpLost: cr.attackerHpLost,
        defenderHpLost: cr.defenderHpLost,
        defenderDied: Boolean(cr.defenderDied),
        attackerDied: Boolean(cr.attackerDied)
      };
    }

    if (newBroadcasts.length > 0) {
      entry.broadcasts = newBroadcasts;
    }

    if (nextState.winner && (!prevState || !prevState.winner)) {
      entry.winner = {
        heroId: nextState.winner.heroId,
        name: nextState.winner.name,
        isPlayer: Boolean(nextState.winner.isPlayer),
        victoryType: nextState.winner.victoryType,
        turn: nextState.winner.turn
      };
    }

    pushEntry(entry);
  }

  function recordError(source, message, stack) {
    pushEntry({
      t: nowIso(),
      type: 'ERROR',
      source: source,
      message: String(message || ''),
      stack: stack ? String(stack).slice(0, 500) : undefined
    });
  }

  function exportJson() {
    return JSON.stringify(session, null, 2);
  }

  function downloadLogFile() {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return false;
    try {
      var d = new Date();
      var pad = function (n) { return n < 10 ? '0' + n : String(n); };
      var fname = 'other-heroes-playlog-' +
        d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' +
        pad(d.getHours()) + pad(d.getMinutes()) + pad(d.getSeconds()) + '.json';
      var blob = new Blob([exportJson()], { type: 'application/json;charset=utf-8' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = fname;
      document.body.appendChild(a);
      a.click();
      setTimeout(function () {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 250);
      return true;
    } catch (e) {
      return false;
    }
  }

  // Auto-capture uncaught browser errors
  if (typeof window !== 'undefined') {
    window.addEventListener('error', function (ev) {
      recordError('window.error', ev && ev.message, ev && ev.error && ev.error.stack);
    });
    window.addEventListener('unhandledrejection', function (ev) {
      var reason = ev && ev.reason;
      recordError('unhandledrejection', reason && reason.message ? reason.message : String(reason), reason && reason.stack);
    });
  }

  return Object.freeze({
    startSession: startSession,
    recordAction: recordAction,
    recordError: recordError,
    getSession: function () { return session; },
    exportJson: exportJson,
    downloadLogFile: downloadLogFile
  });
});
