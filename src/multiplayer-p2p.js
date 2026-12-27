/**
 * Other Heroes (그 외의 영웅들) — Phase 2 (v2.0) Serverless WebRTC P2P Multiplayer Module (`src/multiplayer-p2p.js`)
 * Strictly isolated from Single-Player (`src/engine.js`).
 * Implements:
 *  - Serverless WebRTC DataChannel signaling via Base64 Offer/Answer room codes
 *  - Multiplayer-only rules (`MP_RULES`): Simultaneous Turn Lockstep + Turn Timer (auto-REST on timeout)
 *  - Real-time P2P quick diplomacy pings & turn action bundle broadcast
 * Zero-CORS UMD: Safe in Browser (`file://`, GitHub Pages) and Node.js (`require`).
 */
(function (root, factory) {
  var api = factory(root);
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.OtherHeroesP2P = api;
  }
  if (typeof window !== 'undefined') {
    window.OtherHeroesP2P = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : (typeof self !== 'undefined' ? self : this), function (root) {
  'use strict';

  var MP_RULES = Object.freeze({
    mode: 'SIMULTANEOUS_LOCKSTEP',
    defaultTurnTimerSec: 20,
    minTurnTimerSec: 10,
    maxTurnTimerSec: 60,
    maxPeers: 8,
    allowAutoExploreInMp: false,
    autoRestOnTimeout: true
  });

  var DIPLO_PINGS = Object.freeze([
    Object.freeze({ id: 'PING_ALLY', label: '🤝 임시 동맹 제안', text: '임시 동맹을 제안합니다!' }),
    Object.freeze({ id: 'PING_RAID', label: '🐉 바하무트 합공', text: '중앙 레이드 바하무트 합공합시다!' }),
    Object.freeze({ id: 'PING_TRADE', label: '💰 거래 요청', text: '필드에서 만나 거래합시다!' }),
    Object.freeze({ id: 'PING_DUEL', label: '⚔️ 정면 결투 선포', text: '정면 승부를 신청합니다!' })
  ]);

  var ICE_CONFIG = {
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' }
    ]
  };

  var session = {
    active: false,
    role: null, // 'HOST' | 'GUEST'
    status: 'IDLE', // 'IDLE' | 'WAITING_ANSWER' | 'WAITING_HOST' | 'CONNECTED' | 'CLOSED'
    roomSeed: 20260707,
    turnTimerSec: MP_RULES.defaultTurnTimerSec,
    localHeroClassId: 'paladin',
    remoteHeroClassId: 'berserker',
    lastOfferCode: '',
    lastAnswerCode: '',
    pc: null,
    dc: null,
    pendingActions: {},
    currentTurn: 0,
    turnCountdownHandle: null,
    turnSecondsLeft: 0,
    listeners: {
      onStatusChange: null,
      onMessage: null,
      onTurnResolved: null,
      onStartMatch: null
    }
  };

  function encodePayload(prefix, obj) {
    var json = JSON.stringify(obj);
    if (typeof btoa === 'function') {
      return prefix + btoa(unescape(encodeURIComponent(json)));
    }
    return prefix + Buffer.from(json, 'utf8').toString('base64');
  }

  function decodePayload(prefix, code) {
    var trimmed = String(code || '').replace(/\s+/g, '');
    if (!trimmed.startsWith(prefix)) {
      throw new Error('코드 형식이 올바르지 않습니다 (' + prefix + ' 로 시작해야 합니다).');
    }
    var b64 = trimmed.slice(prefix.length);
    var json;
    if (typeof atob === 'function') {
      json = decodeURIComponent(escape(atob(b64)));
    } else {
      json = Buffer.from(b64, 'base64').toString('utf8');
    }
    return JSON.parse(json);
  }

  function emitStatus(nextStatus, detail) {
    session.status = nextStatus;
    if (typeof session.listeners.onStatusChange === 'function') {
      session.listeners.onStatusChange({
        status: nextStatus,
        role: session.role,
        active: session.active,
        roomSeed: session.roomSeed,
        turnTimerSec: session.turnTimerSec,
        detail: detail || ''
      });
    }
  }

  function waitForIceGathering(pc) {
    return new Promise(function (resolve) {
      if (pc.iceGatheringState === 'complete') {
        resolve();
        return;
      }
      var done = false;
      var finish = function () {
        if (done) return;
        done = true;
        resolve();
      };
      pc.addEventListener('icegatheringstatechange', function () {
        if (pc.iceGatheringState === 'complete') finish();
      });
      setTimeout(finish, 2500);
    });
  }

  function wireDataChannel(dc) {
    session.dc = dc;
    dc.onopen = function () {
      session.active = true;
      emitStatus('CONNECTED', 'P2P 데이터 채널 연결 완료!');
    };
    dc.onclose = function () {
      stopTurnTimer();
      session.active = false;
      emitStatus('CLOSED', 'P2P 연결이 종료되었습니다.');
    };
    dc.onerror = function () {
      emitStatus('CLOSED', 'P2P 통신 오류가 발생했습니다.');
    };
    dc.onmessage = function (ev) {
      try {
        var msg = JSON.parse(ev.data);
        handleIncomingMessage(msg);
      } catch (e) {
        // Ignore malformed packets
      }
    };
  }

  function sendPacket(packet) {
    if (!session.dc || session.dc.readyState !== 'open') return false;
    try {
      session.dc.send(JSON.stringify(packet));
      return true;
    } catch (e) {
      return false;
    }
  }

  function handleIncomingMessage(msg) {
    if (!msg || typeof msg !== 'object') return;
    if (msg.type === 'START_MATCH') {
      session.roomSeed = Number(msg.seed) || session.roomSeed;
      session.turnTimerSec = Number(msg.turnTimerSec) || MP_RULES.defaultTurnTimerSec;
      session.currentTurn = 0;
      session.pendingActions = {};
      if (typeof session.listeners.onStartMatch === 'function') {
        session.listeners.onStartMatch(msg);
      }
      startTurnTimer();
      return;
    }
    if (msg.type === 'SUBMIT_ACTION' && session.role === 'HOST') {
      session.pendingActions.remote = msg.action;
      tryResolveSimultaneousTurn();
      return;
    }
    if (msg.type === 'TURN_BUNDLE') {
      stopTurnTimer();
      session.currentTurn = Number(msg.turn) || (session.currentTurn + 1);
      session.pendingActions = {};
      if (typeof session.listeners.onTurnResolved === 'function') {
        session.listeners.onTurnResolved(msg);
      }
      startTurnTimer();
      return;
    }
    if (msg.type === 'HERO_SELECT') {
      session.remoteHeroClassId = msg.heroClassId || session.remoteHeroClassId;
      emitStatus(session.status, '상대가 영웅을 변경했습니다.');
      return;
    }
    if (msg.type === 'DIPLO_PING' || msg.type === 'CHAT') {
      if (typeof session.listeners.onMessage === 'function') {
        session.listeners.onMessage(msg);
      }
    }
  }

  function stopTurnTimer() {
    if (session.turnCountdownHandle) {
      clearInterval(session.turnCountdownHandle);
      session.turnCountdownHandle = null;
    }
  }

  function startTurnTimer() {
    stopTurnTimer();
    if (!session.active) return;
    session.turnSecondsLeft = session.turnTimerSec;
    session.turnCountdownHandle = setInterval(function () {
      session.turnSecondsLeft = Math.max(0, session.turnSecondsLeft - 1);
      if (session.turnSecondsLeft <= 0) {
        stopTurnTimer();
        if (MP_RULES.autoRestOnTimeout && !session.pendingActions.local) {
          submitLocalAction({ type: 'REST' });
        }
        if (session.role === 'HOST') {
          if (!session.pendingActions.remote) session.pendingActions.remote = { type: 'REST' };
          tryResolveSimultaneousTurn();
        }
      }
    }, 1000);
  }

  function tryResolveSimultaneousTurn() {
    if (session.role !== 'HOST') return false;
    if (!session.pendingActions.local || !session.pendingActions.remote) return false;
    var bundle = {
      type: 'TURN_BUNDLE',
      turn: session.currentTurn + 1,
      hostAction: session.pendingActions.local,
      guestAction: session.pendingActions.remote
    };
    sendPacket(bundle);
    handleIncomingMessage(bundle);
    return true;
  }

  function createHostOffer(opts) {
    if (typeof RTCPeerConnection === 'undefined') {
      return Promise.reject(new Error('이 브라우저는 WebRTC P2P를 지원하지 않습니다.'));
    }
    disconnect();
    var options = opts || {};
    session.role = 'HOST';
    session.roomSeed = Number(options.seed) || Math.floor(100000 + Math.random() * 899999);
    session.turnTimerSec = Math.max(MP_RULES.minTurnTimerSec, Math.min(MP_RULES.maxTurnTimerSec, Number(options.turnTimerSec) || MP_RULES.defaultTurnTimerSec));
    session.localHeroClassId = options.heroClassId || 'paladin';

    var pc = new RTCPeerConnection(ICE_CONFIG);
    session.pc = pc;
    var dc = pc.createDataChannel('other-heroes-p2p', { ordered: true });
    wireDataChannel(dc);

    return pc.createOffer()
      .then(function (offer) { return pc.setLocalDescription(offer); })
      .then(function () { return waitForIceGathering(pc); })
      .then(function () {
        var ld = pc.localDescription;
        var code = encodePayload('OH-OFFER-', {
          sdp: { type: ld.type, sdp: ld.sdp },
          seed: session.roomSeed,
          turnTimerSec: session.turnTimerSec,
          hostHero: session.localHeroClassId
        });
        session.lastOfferCode = code;
        emitStatus('WAITING_ANSWER', '초대 코드 생성 완료 — 친구에게 전달 후 응답 코드를 입력하세요.');
        return code;
      });
  }

  function acceptHostOfferAndCreateAnswer(offerCode, opts) {
    if (typeof RTCPeerConnection === 'undefined') {
      return Promise.reject(new Error('이 브라우저는 WebRTC P2P를 지원하지 않습니다.'));
    }
    return Promise.resolve().then(function () {
      disconnect();
      var data = decodePayload('OH-OFFER-', offerCode);
      var options = opts || {};
      session.role = 'GUEST';
      session.roomSeed = Number(data.seed) || 20260707;
      session.turnTimerSec = Number(data.turnTimerSec) || MP_RULES.defaultTurnTimerSec;
      session.remoteHeroClassId = data.hostHero || 'paladin';
      var chosenGuest = options.heroClassId || 'berserker';
      if (chosenGuest === session.remoteHeroClassId) {
        chosenGuest = session.remoteHeroClassId === 'paladin' ? 'berserker' : 'paladin';
      }
      session.localHeroClassId = chosenGuest;

      var pc = new RTCPeerConnection(ICE_CONFIG);
      session.pc = pc;
      pc.ondatachannel = function (ev) {
        wireDataChannel(ev.channel);
      };

      return pc.setRemoteDescription(data.sdp)
        .then(function () { return pc.createAnswer(); })
        .then(function (answer) { return pc.setLocalDescription(answer); })
        .then(function () { return waitForIceGathering(pc); })
        .then(function () {
          var ld = pc.localDescription;
          var ansCode = encodePayload('OH-ANS-', {
            sdp: { type: ld.type, sdp: ld.sdp },
            guestHero: session.localHeroClassId
          });
          session.lastAnswerCode = ansCode;
          emitStatus('WAITING_HOST', '응답 코드 생성 완료 — 방장에게 전달하세요.');
          return ansCode;
        });
    });
  }

  function applyGuestAnswer(answerCode) {
    if (!session.pc || session.role !== 'HOST') {
      return Promise.reject(new Error('먼저 방을 생성해야 합니다.'));
    }
    return Promise.resolve().then(function () {
      var data = decodePayload('OH-ANS-', answerCode);
      session.remoteHeroClassId = data.guestHero || 'berserker';
      return session.pc.setRemoteDescription(data.sdp);
    });
  }

  function selectLocalHero(heroClassId) {
    if (!heroClassId || heroClassId === session.remoteHeroClassId) return false;
    session.localHeroClassId = heroClassId;
    sendPacket({ type: 'HERO_SELECT', role: session.role, heroClassId: heroClassId });
    return true;
  }

  function startMultiplayerMatch() {
    if (!session.active || session.role !== 'HOST') return false;
    var packet = {
      type: 'START_MATCH',
      seed: session.roomSeed,
      turnTimerSec: session.turnTimerSec,
      hostHero: session.localHeroClassId,
      guestHero: session.remoteHeroClassId
    };
    sendPacket(packet);
    handleIncomingMessage(packet);
    return true;
  }

  function submitLocalAction(action) {
    if (!session.active) return false;
    session.pendingActions.local = action;
    if (session.role === 'GUEST') {
      sendPacket({ type: 'SUBMIT_ACTION', action: action });
      return true;
    }
    tryResolveSimultaneousTurn();
    return true;
  }

  function sendDiploPing(pingId) {
    var found = null;
    for (var i = 0; i < DIPLO_PINGS.length; i++) {
      if (DIPLO_PINGS[i].id === pingId) { found = DIPLO_PINGS[i]; break; }
    }
    if (!found) return false;
    return sendPacket({
      type: 'DIPLO_PING',
      pingId: found.id,
      label: found.label,
      text: found.text,
      fromRole: session.role
    });
  }

  function disconnect() {
    stopTurnTimer();
    try { if (session.dc) session.dc.close(); } catch (e) {}
    try { if (session.pc) session.pc.close(); } catch (e) {}
    session.pc = null;
    session.dc = null;
    session.active = false;
    session.role = null;
    session.lastOfferCode = '';
    session.lastAnswerCode = '';
    session.pendingActions = {};
    emitStatus('IDLE', '싱글 플레이 모드');
  }

  function setListeners(cbs) {
    if (!cbs) return;
    if (cbs.onStatusChange) session.listeners.onStatusChange = cbs.onStatusChange;
    if (cbs.onMessage) session.listeners.onMessage = cbs.onMessage;
    if (cbs.onTurnResolved) session.listeners.onTurnResolved = cbs.onTurnResolved;
    if (cbs.onStartMatch) session.listeners.onStartMatch = cbs.onStartMatch;
  }

  function getSessionInfo() {
    return {
      active: session.active,
      role: session.role,
      status: session.status,
      roomSeed: session.roomSeed,
      turnTimerSec: session.turnTimerSec,
      turnSecondsLeft: session.turnSecondsLeft,
      currentTurn: session.currentTurn,
      localHeroClassId: session.localHeroClassId,
      remoteHeroClassId: session.remoteHeroClassId,
      lastOfferCode: session.lastOfferCode || '',
      lastAnswerCode: session.lastAnswerCode || ''
    };
  }

  return Object.freeze({
    MP_RULES: MP_RULES,
    DIPLO_PINGS: DIPLO_PINGS,
    encodePayload: encodePayload,
    decodePayload: decodePayload,
    createHostOffer: createHostOffer,
    acceptHostOfferAndCreateAnswer: acceptHostOfferAndCreateAnswer,
    applyGuestAnswer: applyGuestAnswer,
    selectLocalHero: selectLocalHero,
    startMultiplayerMatch: startMultiplayerMatch,
    submitLocalAction: submitLocalAction,
    sendDiploPing: sendDiploPing,
    disconnect: disconnect,
    setListeners: setListeners,
    getSessionInfo: getSessionInfo
  });
});
