/* ============================================================
   MOTOR DE RED P2P, PERSISTENCIA Y AUTORIDAD DEL DM - OSE
   ============================================================ */

var DMNetwork = (function() {
  let peer = null;
  let connections = {};
  let connectedPlayersData = {};

  let isSessionPaused = false;
  let pausedReason = "";
  let timeVotes = {};
  let pendingChangeRequests = {};
  let authoritativeEchoes = {};

  let dmTrackerSettings = {
    mode: 'both',
    encounterMode: 'auto',
    activeZoneId: '',
    encounterFreq: 2,
    encounterChance: 2,
    earlyWarning: true,
    freeDiceEnabled: true
  };

  let masterTime = {
    day: 1,
    hour: 8,
    minute: 0,
    fatigue: 0,
    torchActive: false,
    torchTurns: 6,
    lanternActive: false,
    lanternTurns: 0,
    encounterCounter: 0
  };

  function startSession() {
    const roomIdInput = document.getElementById('room-id');
    if (!roomIdInput || !roomIdInput.value.trim()) {
      alert("Introduce un ID de sala válido.");
      return;
    }

    const roomId = roomIdInput.value.trim();
    localStorage.setItem('ose_dm_room_id', roomId);
    localStorage.setItem('ose_dm_name', document.getElementById('dm-name').value.trim());

    try {
      peer = new Peer(roomId);
    } catch (e) {
      alert("Error al crear la sala: " + e.message);
      return;
    }

    peer.on('open', function(id) {
      document.getElementById('login-screen').style.display = 'none';
      document.getElementById('main-dm-sheet').style.display = 'block';
      document.getElementById('header-room-display').value = id;

      applyTrackerSettings();
      updateMasterTimeUI();
      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[SISTEMA] Servidor P2P abierto en la sala: ${id}`, 'sys-msg');
        DMApp.updateLiveHUD("Mesa iniciada. Esperando jugadores...", "neutral");
      }
    });

    peer.on('connection', function(conn) {
      setupConnectionListeners(conn);
    });

    peer.on('error', function(err) {
      alert("Error de red: " + err.type + "\n" + err.message);
      if (err.type === 'unavailable-id' && typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[ERROR] El ID de sala ya está ocupado. Elige otro nombre.`, 'alert-msg');
      }
    });
  }

  function setupConnectionListeners(conn) {
    conn.on('open', function() {
      connections[conn.peer] = conn;

      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[CONEXIÓN] Canal establecido con: ${conn.peer}`, 'sys-msg');
        DMApp.updateLiveHUD(`Conectando jugador (${conn.peer.substring(0, 5)}...)`, "neutral");
      }

      if (isSessionPaused) {
        sendToPlayer(conn.peer, {
          type: 'SESSION_PAUSED',
          payload: { reason: pausedReason }
        });
      }
    });

    conn.on('data', function(data) {
      handleIncomingData(conn.peer, data);
    });

    conn.on('close', function() {
      handlePlayerDisconnection(conn.peer);
    });

    conn.on('error', function(err) {
      console.error("Error en conexión con " + conn.peer, err);
      handlePlayerDisconnection(conn.peer);
    });
  }

  function kickPlayer(peerId, reason) {
    if (reason === undefined) reason = 'Has sido expulsado por el Árbitro.';
    if (connections[peerId]) {
      connections[peerId].send({
        type: 'KICKED',
        payload: { reason: reason }
      });
      setTimeout(() => {
        if (connections[peerId]) connections[peerId].close();
        delete connections[peerId];
        delete timeVotes[peerId];
        if (connectedPlayersData[peerId]) {
          const pName = connectedPlayersData[peerId].name || 'Un jugador';
          delete connectedPlayersData[peerId];
          if (typeof DMApp !== 'undefined') DMApp.logEvent(`[SISTEMA] Jugador ${pName} expulsado.`, 'alert-msg');
        }
        updateConnectedCount();
        broadcastConnectedPlayerList();
        if (typeof DMApp !== 'undefined') DMApp.renderPartyList();
        _saveState();
      }, 100);
    }
  }

  function handlePlayerDisconnection(peerId) {
    delete connections[peerId];
    delete timeVotes[peerId];
    updateConnectedCount();

    if (connectedPlayersData[peerId]) {
      const p = connectedPlayersData[peerId];
      p.isConnected = false;
      p.savedSnapshot = JSON.parse(JSON.stringify(p));
      const pName = p.name || "Un jugador";

      isSessionPaused = true;
      pausedReason = `El jugador ${pName} se ha desconectado. La mesa puede reanudarse y el jugador podrá reconectar después.`;

      const pauseBanner = document.getElementById('dm-pause-banner');
      const pauseText = document.getElementById('dm-pause-banner-text');
      if (pauseBanner && pauseText) {
        pauseText.innerText = `${pName} se ha desconectado.`;
        pauseBanner.style.display = 'flex';
      }

      sendToAll({
        type: 'SESSION_PAUSED',
        payload: { reason: pausedReason, disconnectedPlayer: pName }
      });

      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[ALERTA] ${pName} se desconectó. MESA EN PAUSA.`, 'alert-msg');
        DMApp.updateLiveHUD(`ALERTA: ${pName} desconectado. MESA EN PAUSA.`, "failure");
      }
    }

    if (typeof DMCombat !== 'undefined' && DMCombat.handlePlayerDisconnection) {
      DMCombat.handlePlayerDisconnection(peerId);
    }
    if (typeof DMApp !== 'undefined') DMApp.renderPartyList();
    broadcastConnectedPlayerList();
    _saveState();
  }

  function resumeSessionWithoutPlayer() {
    isSessionPaused = false;
    pausedReason = "";

    const pauseBanner = document.getElementById('dm-pause-banner');
    if (pauseBanner) pauseBanner.style.display = 'none';

    sendToAll({ type: 'SESSION_RESUMED' });

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[PAUSA ANULADA] Partida reanudada por el Árbitro; el jugador desconectado puede reconectar después.`, 'sys-msg');
      DMApp.updateLiveHUD("Mesa reanudada por el Árbitro.", "success");
      DMApp.renderPartyList();
    }
    _saveState();
  }

  function checkAutoResumeSession() {
    const disconnected = Object.values(connectedPlayersData).filter(p => !p.isConnected);
    if (disconnected.length === 0 && isSessionPaused) {
      isSessionPaused = false;
      pausedReason = "";

      const pauseBanner = document.getElementById('dm-pause-banner');
      if (pauseBanner) pauseBanner.style.display = 'none';

      sendToAll({ type: 'SESSION_RESUMED' });
      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[PAUSA FINALIZADA] Todos conectados. Partida reanudada.`, 'sys-msg');
        DMApp.updateLiveHUD("Todos conectados. Partida reanudada.", "success");
      }
    }
  }

  function handleIncomingData(peerId, data) {
    if (!data || !data.type) return;

    switch (data.type) {
      case 'PLAYER_HELLO':
        handlePlayerHello(peerId, data.payload);
        break;

      case 'PLAYER_UPDATE':
        handlePlayerUpdate(peerId, data.payload);
        break;

      case 'PLAYER_SLEEP_START':
        handlePlayerSleepStart(peerId, data.payload);
        break;

      case 'VOTE_TIME':
        handleTimeVote(peerId, data.payload.action);
        break;

      case 'LIVE_ROLL_REPORT':
        const r = data.payload;
        const statusType = r.success ? "success" : (r.failure ? "failure" : "neutral");
        const statusText = r.success ? "ÉXITO" : (r.failure ? "FALLO" : "TIRADA");

        if (typeof DMApp !== 'undefined') {
          DMApp.displayIncomingRollBanner(r.charName, r.rollTitle, r.breakdown, r.resultText, statusType);
          DMApp.updateLiveHUD(`${r.charName} -> ${r.rollTitle}: ${r.resultText} (${statusText})`, statusType);
          DMApp.logEvent(`[TIRADA] ${r.charName} -> ${r.rollTitle}: ${r.breakdown} = ${r.resultText}`, 'roll-msg');
        }

        // Tiradas públicas: los dados se ven en movimiento en TODA la mesa (DM incluido),
        // no solo un aviso de texto. Las tiradas ocultas (BLIND_ROLL) no pasan por aquí.
        if (r.diceHtml) {
          const rollTitleFull = `${r.charName.toUpperCase()} — ${r.rollTitle}`;
          if (typeof DMCombat !== 'undefined' && DMCombat.executeDiceAnimationRawHtml) {
            DMCombat.executeDiceAnimationRawHtml(rollTitleFull, r.breakdown, r.resultText, r.diceHtml);
          }
          sendToAllExcept(peerId, {
            type: 'PEER_ROLL_BROADCAST',
            payload: { title: rollTitleFull, breakdown: r.breakdown, resultText: r.resultText, diceHtml: r.diceHtml }
          });
        }
        break;

      case 'BLIND_ROLL':
        const br = data.payload;
        if (typeof DMApp !== 'undefined') {
          DMApp.updateLiveHUD(`[TIRADA OCULTA] ${br.charName} en ${br.rollName}`, 'neutral');
          DMApp.logEvent(`[TIRADA OCULTA OSE] ${br.charName} en ${br.rollName}: 1d20/1d6 = ${br.result} (Obj: ${br.target}) -> ${br.outcome}`, 'alert-msg');
        }
        break;

      case 'TRANSFER_ITEM':
        handleItemTransfer(peerId, data.payload);
        break;

      case 'TRANSFER_COINS':
        handleCoinTransfer(peerId, data.payload);
        break;

      case 'CAST_TARGETED_SPELL':
        handleTargetedMagic(peerId, data.payload);
        break;

      case 'PLAYER_ATTACK_TARGET':
        if (typeof DMCombat !== 'undefined' && DMCombat.resolvePlayerAttackOnMonster) {
          DMCombat.resolvePlayerAttackOnMonster(peerId, data.payload);
        }
        break;

      case 'PLAYER_DROP_ITEM':
        if (typeof DMCombat !== 'undefined' && DMCombat.registerGroundItem) {
          DMCombat.registerGroundItem(peerId, data.payload);
        }
        break;

      case 'PLAYER_RECLAIM_ITEM':
        if (typeof DMCombat !== 'undefined' && DMCombat.reclaimGroundItem) {
          DMCombat.reclaimGroundItem(peerId, data.payload);
        }
        break;

      case 'PLAYER_REQUEST_PICKUP':
        if (typeof DMCombat !== 'undefined' && DMCombat.resolvePickupRequest) {
          DMCombat.resolvePickupRequest(peerId, data.payload);
        }
        break;

      case 'PLAYER_DECLARE_INTENT':
        if (typeof DMCombat !== 'undefined' && DMCombat.handlePlayerDeclaration) {
          DMCombat.handlePlayerDeclaration(peerId, data.payload);
        }
        break;

      case 'PLAYER_CHOOSE_TARGET':
        if (typeof DMCombat !== 'undefined' && DMCombat.handlePlayerChooseTarget) {
          DMCombat.handlePlayerChooseTarget(peerId, data.payload);
        }
        break;

      case 'PLAYER_FINALIZED_TURN':
        if (typeof DMCombat !== 'undefined' && DMCombat.handlePlayerEndTurn) {
          DMCombat.handlePlayerEndTurn(peerId, data.payload);
        }
        break;

      case 'PLAYER_MOVE_TOKEN':
        if (typeof DMCombat !== 'undefined' && DMCombat.handlePlayerMoveToken) {
          DMCombat.handlePlayerMoveToken(peerId, data.payload);
        }
        break;

      case 'PLAYER_CANCEL_TURN':
        if (typeof DMCombat !== 'undefined' && DMCombat.handlePlayerCancelTurn) {
          DMCombat.handlePlayerCancelTurn(peerId);
        }
        break;

      case 'PLAYER_CHANGE_ZONE':
        if (typeof DMCombat !== 'undefined' && DMCombat.handlePlayerChangeZone) {
          DMCombat.handlePlayerChangeZone(peerId, data.payload);
        }
        break;

      case 'PLAYER_LOOT_CORPSE':
        if (typeof DMCombat !== 'undefined' && DMCombat.resolveLootRequest) {
          // Se respeta lo que el jugador eligió (todo / un objeto / una selección / nada).
          // Antes se forzaba 'ALL' y la elección del jugador se perdía por el camino.
          const lp = data.payload || {};
          DMCombat.resolveLootRequest(peerId, { deadId: lp.corpseId || lp.deadId, itemName: lp.itemName || 'ALL', items: Array.isArray(lp.items) ? lp.items : undefined });
        }
        break;

      case 'PLAYER_CAST_ON_MONSTER':
        if (typeof DMCombat !== 'undefined' && DMCombat.applySpellToTargetMonster) {
          DMCombat.applySpellToTargetMonster(data.payload.targetId, data.payload);
        }
        break;

      default:
        console.log("Comando desconocido:", data);
    }
  }

  function handleTimeVote(peerId, action) {
    timeVotes[peerId] = action;
    const voterName = connectedPlayersData[peerId] ? connectedPlayersData[peerId].name : "Un compañero";

    for (let id in connections) {
      if (id !== peerId && connections[id] && connections[id].open) {
        connections[id].send({
          type: 'PEER_TIME_VOTE_ALERT',
          payload: { voter: voterName, action: action }
        });
      }
    }
    checkTimeVotes();
  }

  function checkTimeVotes() {
    const activeIds = Object.keys(connectedPlayersData).filter(id => connectedPlayersData[id].isConnected !== false && !connectedPlayersData[id].isAsleep);
    if (activeIds.length === 0) return;

    let allVoted = true;
    for (let id of activeIds) {
      if (!timeVotes[id]) { allVoted = false; break; }
    }

    if (allVoted) {
      let action = timeVotes[activeIds[0]] || 'explore';
      timeVotes = {};

      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[CONSENSO] El grupo confirmó avanzar el turno (${action}).`, 'sys-msg');
      if (action === 'rest') masterShortRest();
      else if (action === 'hour') masterAdvanceTime(60, true);
      else masterAdvanceTime(10, true);
    } else if (typeof DMApp !== 'undefined') {
      DMApp.updateLiveHUD(`Votos de tiempo: ${Object.keys(timeVotes).length}/${activeIds.length}`, 'neutral');
    }
  }

  function handlePlayerSleepStart(peerId, payload) {
    if (!connectedPlayersData[peerId]) return;
    connectedPlayersData[peerId].isAsleep = true;
    connectedPlayersData[peerId].sleepTurnsLeft = payload.turns;
    delete timeVotes[peerId];
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[DESCANSO] ${connectedPlayersData[peerId].name} en reposo (${payload.turns} turnos).`, 'sys-msg');
      DMApp.renderPartyList();
    }
    checkTimeVotes();
    _saveState();
  }

  function handlePlayerHello(peerId, payload) {
    const charName = (payload.name || "").trim().toLowerCase();
    let existingEntryKey = null;

    for (let key in connectedPlayersData) {
      const p = connectedPlayersData[key];
      if ((p.name || "").trim().toLowerCase() === charName || key === peerId) {
        existingEntryKey = key;
        break;
      }
    }

    if (existingEntryKey && connectedPlayersData[existingEntryKey].savedSnapshot) {
      const snapshot = connectedPlayersData[existingEntryKey].savedSnapshot;

      if (existingEntryKey !== peerId) {
        connectedPlayersData[peerId] = snapshot;
        delete connectedPlayersData[existingEntryKey];
      } else {
        connectedPlayersData[peerId] = snapshot;
      }

      connectedPlayersData[peerId].isConnected = true;

      sendToPlayer(peerId, {
        type: 'RESTORE_SAVED_STATE',
        payload: snapshot
      });

      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[RESTAURACIÓN] ${snapshot.name} reconectado. Ficha restaurada con éxito.`, 'sys-msg');
        DMApp.updateLiveHUD(`${snapshot.name} reconectado.`, "success");
      }
      checkAutoResumeSession();

    } else {
      connectedPlayersData[peerId] = Object.assign({}, payload, {
        peerId: peerId,
        isConnected: true
      });
      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[CONEXIÓN] ${payload.name || 'Nuevo PJ'} registrado en la mesa.`, 'sys-msg');
        DMApp.updateLiveHUD(`${payload.name || 'Jugador'} conectado.`, "neutral");
      }
    }

    updateConnectedCount();
    syncMasterTimeToPlayer(peerId);
    broadcastConnectedPlayerList();
    if (typeof DMCombat !== 'undefined') {
      DMCombat.syncConnectedPCsToGrid();
      DMCombat.syncRevealedMonstersToPlayers();
    }
    if (typeof DMApp !== 'undefined') DMApp.renderPartyList();
    _saveState();
  }

  function _clonePlayerSnapshot(peerId) {
    const p = connectedPlayersData[peerId];
    if (!p) return null;
    const snapshot = JSON.parse(JSON.stringify(p));
    delete snapshot.savedSnapshot;
    return snapshot;
  }

  function applyAuthoritativePlayerPatch(peerId, patch, options) {
    if (!connectedPlayersData[peerId]) return;
    options = options || {};
    const p = connectedPlayersData[peerId];
    Object.keys(patch || {}).forEach(key => {
      if (key === 'peerId' || key === 'isConnected' || key === 'savedSnapshot') return;
      p[key] = patch[key];
    });
    p.peerId = peerId;
    p.isConnected = true;
    p.savedSnapshot = _clonePlayerSnapshot(peerId);
    authoritativeEchoes[peerId] = JSON.parse(JSON.stringify(p.savedSnapshot));
    if (options.push !== false) {
      sendToPlayer(peerId, {
        type: 'RESTORE_SAVED_STATE',
        payload: p.savedSnapshot
      });
    }
    if (typeof DMApp !== 'undefined') DMApp.renderPartyList();
    broadcastConnectedPlayerList();
    _saveState();
  }

  function _escapeRequestHtml(value) {
    return String(value === undefined ? '—' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/\"/g, '&quot;');
  }

  function _formatRequestValue(value) {
    if (value === undefined) return '—';
    if (value === null) return 'null';
    if (typeof value === 'object') {
      try { return JSON.stringify(value); } catch (e) { return '[dato]'; }
    }
    return String(value);
  }

  function renderPendingChangeRequests() {
    const box = document.getElementById('dm-pending-change-requests');
    if (!box) return;
    const requests = Object.values(pendingChangeRequests);
    if (!requests.length) {
      box.style.display = 'none';
      box.innerHTML = '';
      return;
    }

    box.style.display = 'block';
    box.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px;">
        <div style="font-family:var(--font-heading);font-weight:bold;font-size:1rem;">SOLICITUDES DE CAMBIO</div>
        <span class="trait-badge" style="margin:0;background:#b71c1c;color:#fff;">${requests.length} PENDIENTE${requests.length === 1 ? '' : 'S'}</span>
      </div>
      ${requests.map(req => `
        <div data-request-id="${_escapeRequestHtml(req.id)}" style="border:2px solid #222;background:#fff;padding:9px;margin-top:8px;box-shadow:2px 2px 0 #000;">
          <div style="display:flex;justify-content:space-between;gap:8px;align-items:flex-start;">
            <div>
              <div style="font-family:var(--font-heading);font-weight:bold;font-size:.95rem;">${_escapeRequestHtml(req.playerName)}</div>
              <div style="font-size:.68rem;color:#666;font-style:italic;">Solicitud de modificación desde ficha conectada</div>
            </div>
            <button type="button" onclick="DMNetwork.denyChangeRequest('${_escapeRequestHtml(req.id)}')" style="border:0;background:none;font-weight:bold;font-size:1rem;cursor:pointer;">✕</button>
          </div>
          <div style="margin:7px 0 9px;display:grid;gap:4px;">
            ${req.changes.slice(0, 8).map(change => `
              <div style="display:grid;grid-template-columns:minmax(70px,.6fr) minmax(0,1fr);gap:5px;font-size:.72rem;border-top:1px solid #ddd;padding-top:4px;">
                <strong>${_escapeRequestHtml(change.key)}</strong>
                <span><s>${_escapeRequestHtml(_formatRequestValue(change.before))}</s> → <b>${_escapeRequestHtml(_formatRequestValue(change.after))}</b></span>
              </div>`).join('')}
            ${req.changes.length > 8 ? `<div style="font-size:.68rem;color:#666;">+ ${req.changes.length - 8} cambios más</div>` : ''}
          </div>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:6px;">
            <button type="button" class="btn-action clickable" style="justify-content:center;background:#111;color:#fff;padding:8px;font-size:.78rem;" onclick="DMNetwork.approveChangeRequest('${_escapeRequestHtml(req.id)}')">AUTORIZAR</button>
            <button type="button" class="btn-action clickable" style="justify-content:center;background:#fff;color:#111;border:2px solid #111;padding:8px;font-size:.78rem;" onclick="DMNetwork.denyChangeRequest('${_escapeRequestHtml(req.id)}')">DENEGAR</button>
          </div>
        </div>`).join('')}
    `;
  }

  function _createChangeRequest(peerId, payload, current, changes) {
    const id = `${peerId}:${Date.now()}`;
    pendingChangeRequests[peerId] = {
      id,
      peerId,
      payload: JSON.parse(JSON.stringify(payload || {})),
      playerName: current.name || payload.name || 'Un jugador',
      changes: changes.map(key => ({ key, before: current[key], after: payload[key] }))
    };
    renderPendingChangeRequests();
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[SOLICITUD] ${current.name || 'Un jugador'} solicita cambiar: ${changes.join(', ')}`, 'alert-msg');
      DMApp.updateLiveHUD(`${current.name || 'Un jugador'} solicita un cambio.`, 'neutral');
    }
  }

  function approveChangeRequest(requestId) {
    const req = Object.values(pendingChangeRequests).find(item => item.id === requestId);
    if (!req || !connectedPlayersData[req.peerId]) return;
    delete pendingChangeRequests[req.peerId];
    applyAuthoritativePlayerPatch(req.peerId, req.payload);
    renderPendingChangeRequests();
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[CAMBIO AUTORIZADO] ${req.playerName}: ${req.changes.map(c => c.key).join(', ')}`, 'sys-msg');
      DMApp.updateLiveHUD(`${req.playerName}: cambio autorizado por el Árbitro.`, 'success');
    }
  }

  function denyChangeRequest(requestId) {
    const entry = Object.entries(pendingChangeRequests).find(([peerId, item]) => item.id === requestId);
    if (!entry) return;
    const peerId = entry[0];
    const req = entry[1];
    const current = connectedPlayersData[peerId] && (connectedPlayersData[peerId].savedSnapshot || _clonePlayerSnapshot(peerId));
    delete pendingChangeRequests[peerId];
    if (current) sendToPlayer(peerId, { type: 'RESTORE_SAVED_STATE', payload: current });
    renderPendingChangeRequests();
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[CAMBIO DENEGADO] ${req.playerName}: ${req.changes.map(c => c.key).join(', ')}`, 'alert-msg');
      DMApp.updateLiveHUD(`${req.playerName}: cambio rechazado; ficha restaurada.`, 'failure');
    }
  }

  function handlePlayerUpdate(peerId, payload) {
    if (!connectedPlayersData[peerId]) return;

    const current = connectedPlayersData[peerId].savedSnapshot || _clonePlayerSnapshot(peerId);
    if (!current) return;

    const mutableKeys = Object.keys(payload || {}).filter(key =>
      !['peerId', 'isConnected', 'savedSnapshot', 'changeOrigin'].includes(key)
    );
    const changes = mutableKeys.filter(key => JSON.stringify(payload[key]) !== JSON.stringify(current[key]));
    if (changes.length === 0) return;

    // La ficha marca explícitamente los cambios producidos por una edición manual
    // del jugador. Solo esos cambios pueden abrir una SOLICITUD al Árbitro.
    // Los PLAYER_UPDATE generados por el propio sistema (daño, curación, XP,
    // objetos, sincronización, etc.) nunca deben convertirse en solicitudes.
    const changeOrigin = payload.changeOrigin || 'system';

    if (changeOrigin !== 'manual') {
      const echo = authoritativeEchoes[peerId];
      if (echo) {
        const echoMatches = changes.every(key => JSON.stringify(payload[key]) === JSON.stringify(echo[key]));
        if (echoMatches) delete authoritativeEchoes[peerId];
      }

      connectedPlayersData[peerId] = Object.assign({}, connectedPlayersData[peerId], payload, { peerId, isConnected: true });
      delete connectedPlayersData[peerId].changeOrigin;
      connectedPlayersData[peerId].savedSnapshot = JSON.parse(JSON.stringify(connectedPlayersData[peerId]));
      if (typeof DMApp !== 'undefined') DMApp.renderPartyList();
      broadcastConnectedPlayerList();
      if (typeof DMCombat !== 'undefined' && DMCombat.syncConnectedPCsToGrid) DMCombat.syncConnectedPCsToGrid();
      _saveState();
      return;
    }

    // Si el cambio fue producido por una edición real del usuario, se mantiene
    // el estado autoritativo y se solicita al Árbitro que lo autorice o deniegue.
    _createChangeRequest(peerId, payload, current, changes);
  }

  function updateConnectedCount() {
    const activeCount = Object.values(connectedPlayersData).filter(p => p.isConnected).length;
    const headerDisplay = document.getElementById('header-status-display');
    const badge = document.getElementById('party-count-badge');

    const text = `${activeCount} Jugador${activeCount === 1 ? '' : 'es'} en línea`;
    if (headerDisplay) headerDisplay.value = text;
    if (badge) badge.innerText = `${activeCount} CONECTADOS`;
  }

  function broadcastConnectedPlayerList() {
    const list = Object.keys(connectedPlayersData)
      .filter(id => connectedPlayersData[id].isConnected)
      .map(id => ({
        peerId: id,
        name: connectedPlayersData[id].name || "Compañero",
        charClass: connectedPlayersData[id].class || "Aventurero",
        ac: connectedPlayersData[id].ac || "10"
      }));

    sendToAll({
      type: 'SYNC_PEERS_LIST',
      payload: list
    });
  }

  function handleItemTransfer(senderPeerId, payload) {
    const targetPeerId = payload.targetPeerId;
    const itemName = payload.itemName;
    const weight = payload.weight;
    const senderName = connectedPlayersData[senderPeerId] ? connectedPlayersData[senderPeerId].name : "Compañero";
    const targetName = connectedPlayersData[targetPeerId] ? connectedPlayersData[targetPeerId].name : "Compañero";

    const target = connectedPlayersData[targetPeerId];
    if (target) {
      const inventory = Array.isArray(target.inventory) ? target.inventory.slice() : [];
      inventory.push({ n: itemName, w: parseInt(weight) || 0, eq: true });
      applyAuthoritativePlayerPatch(targetPeerId, { inventory: inventory }, { push: false });
    }
    sendToPlayer(targetPeerId, {
      type: 'INJECT_ITEM',
      payload: { name: itemName, weight: weight }
    });

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[INTERCAMBIO] ${senderName} entregó "${itemName}" a ${targetName}.`, 'sys-msg');
  }

  function handleCoinTransfer(senderPeerId, payload) {
    const targetPeerId = payload.targetPeerId;
    const coinType = payload.coinType;
    const amount = payload.amount;
    const senderName = connectedPlayersData[senderPeerId] ? connectedPlayersData[senderPeerId].name : "Compañero";
    const targetName = connectedPlayersData[targetPeerId] ? connectedPlayersData[targetPeerId].name : "Compañero";

    const target = connectedPlayersData[targetPeerId];
    if (target) {
      const coins = Object.assign({ mo: 0, mp: 0, me: 0, ml: 0, mc: 0 }, target.coins || {});
      coins[coinType] = (parseInt(coins[coinType]) || 0) + (parseInt(amount) || 0);
      applyAuthoritativePlayerPatch(targetPeerId, { coins: coins }, { push: false });
    }
    sendToPlayer(targetPeerId, {
      type: 'INJECT_COINS',
      payload: { coinType: coinType, amount: amount, senderName: senderName }
    });

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[INTERCAMBIO] ${senderName} entregó ${amount} ${coinType} a ${targetName}.`, 'sys-msg');
  }

  function handleTargetedMagic(casterPeerId, payload) {
    const targetPeerId = payload.targetPeerId;
    const targetIsPlayer = payload.targetIsPlayer;
    const spellName = payload.spellName;
    const hpHeal = payload.hpHeal;
    const effectData = payload.effectData;
    const casterName = connectedPlayersData[casterPeerId] ? connectedPlayersData[casterPeerId].name : "Lanzador";

    if (!targetIsPlayer) {
      if (typeof DMCombat !== 'undefined' && DMCombat.applySpellToTargetMonster) {
        DMCombat.applySpellToTargetMonster(targetPeerId, { spellName, casterName, hpHeal, effectData });
      }
      return;
    }

    const targetName = connectedPlayersData[targetPeerId] ? connectedPlayersData[targetPeerId].name : "Objetivo";

    if (hpHeal && hpHeal > 0) {
      const currentHp = parseInt(connectedPlayersData[targetPeerId].hp) || 0;
      const maxHp = parseInt(connectedPlayersData[targetPeerId].hpMax) || currentHp;
      applyAuthoritativePlayerPatch(targetPeerId, { hp: Math.min(maxHp, currentHp + hpHeal) }, { push: false });
      sendToPlayer(targetPeerId, {
        type: 'APPLY_HEAL',
        payload: { amount: hpHeal, casterName: casterName, spellName: spellName }
      });
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MAGIA] ${casterName} cura +${hpHeal} PG a ${targetName} con ${spellName}.`, 'sys-msg');
    }

    if (effectData) {
      const effects = Array.isArray(connectedPlayersData[targetPeerId].effects) ? connectedPlayersData[targetPeerId].effects.slice() : [];
      effects.push(effectData);
      applyAuthoritativePlayerPatch(targetPeerId, { effects: effects }, { push: false });
      sendToPlayer(targetPeerId, {
        type: 'APPLY_EFFECT',
        payload: { effect: effectData, casterName: casterName }
      });
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MAGIA] ${casterName} aplica "${effectData.name}" (${effectData.duration}T) a ${targetName}.`, 'sys-msg');
    }
  }

  function sendToAll(packet) {
    for (let id in connections) {
      if (connections[id] && connections[id].open) {
        connections[id].send(packet);
      }
    }
  }

  function sendToPlayer(peerId, packet) {
    if (connections[peerId] && connections[peerId].open) {
      connections[peerId].send(packet);
    }
  }

  function sendToAllExcept(excludePeerId, packet) {
    for (let id in connections) {
      if (id === excludePeerId) continue;
      if (connections[id] && connections[id].open) {
        connections[id].send(packet);
      }
    }
  }

  function masterAdvanceTime(minutes, showModal) {
    if (showModal === undefined) showModal = true;
    let totalMins = masterTime.hour * 60 + masterTime.minute + minutes;
    let turns = Math.floor(minutes / 10);

    masterTime.hour = Math.floor((totalMins % (24 * 60)) / 60);
    masterTime.minute = totalMins % 60;
    masterTime.day += Math.floor(totalMins / (24 * 60));

    masterTime.fatigue += turns;
    masterTime.encounterCounter += turns;

    for (let pid in connectedPlayersData) {
      const p = connectedPlayersData[pid];
      if (p.isAsleep && p.sleepTurnsLeft > 0) {
        p.sleepTurnsLeft -= turns;
        if (p.sleepTurnsLeft <= 0) {
          p.isAsleep = false; p.sleepTurnsLeft = 0;
          sendToPlayer(pid, { type: 'WAKE_UP' });
        } else {
          sendToPlayer(pid, { type: 'SYNC_SLEEP_TURNS', payload: { turnsLeft: p.sleepTurnsLeft } });
        }
      }
    }

    let alerts = [];
    let freq = parseInt(dmTrackerSettings.encounterFreq) || 0;
    let chance = parseInt(dmTrackerSettings.encounterChance) || 2;
    if (freq > 0 && masterTime.encounterCounter >= freq) {
      let checksCount = Math.floor(masterTime.encounterCounter / freq);
      masterTime.encounterCounter = masterTime.encounterCounter % freq;
      alerts.push({ text: `Comprobar <b>Encuentros Aleatorios OSE</b>: Tira <b>${checksCount}d6</b> (1-${chance} indica encuentro).`, type: 'grey' });
    }

    if (masterTime.torchActive) {
      masterTime.torchTurns = Math.max(0, masterTime.torchTurns - turns);
      if (masterTime.torchTurns === 0) {
        masterTime.torchActive = false;
        alerts.push({ text: `La <b>Antorcha grupal</b> se ha consumido por completo.`, type: 'red' });
      } else if (masterTime.torchTurns === 1 && dmTrackerSettings.earlyWarning) {
        alerts.push({ text: `Aviso: A la <b>Antorcha grupal</b> le queda 1 turno de luz.`, type: 'yellow' });
      }
    }
    if (masterTime.lanternActive) {
      masterTime.lanternTurns = Math.max(0, masterTime.lanternTurns - turns);
      if (masterTime.lanternTurns === 0) {
        masterTime.lanternActive = false;
        alerts.push({ text: `La <b>Linterna grupal</b> se ha quedado sin aceite.`, type: 'red' });
      } else if (masterTime.lanternTurns === 1 && dmTrackerSettings.earlyWarning) {
        alerts.push({ text: `Aviso: A la <b>Linterna grupal</b> le queda 1 turno de aceite.`, type: 'yellow' });
      }
    }

    if (masterTime.fatigue >= 6) {
      alerts.push({ text: `¡AGOTAMIENTO OSE! Se han superado 5 turnos seguidos de marcha. Penalización de <b>-1 al ataque y daño</b> hasta realizar un Descanso Corto (10 min).`, type: 'red' });
    } else if (masterTime.fatigue === 5 && dmTrackerSettings.earlyWarning) {
      alerts.push({ text: `Aviso de fatiga: Lleváis 5 turnos de actividad. Se recomienda un Descanso Corto en el próximo turno.`, type: 'yellow' });
    }

    updateMasterTimeUI();
    broadcastMasterTime(alerts, turns);

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[TIEMPO] Avanzados ${minutes} minutos (+${turns} turnos). Fatiga: ${masterTime.fatigue}/6.`, 'sys-msg');
      DMApp.updateLiveHUD(`Tiempo: +${minutes} min (${formatClock()})`, 'neutral');

      if (showModal) {
        DMApp.renderTurnAlertModal(alerts);
      }
    }
    _saveState();
  }

  function masterShortRest() {
    let totalMins = masterTime.hour * 60 + masterTime.minute + 10;
    masterTime.hour = Math.floor((totalMins % (24 * 60)) / 60);
    masterTime.minute = totalMins % 60;
    masterTime.day += Math.floor(totalMins / (24 * 60));
    masterTime.fatigue = 0;

    if (masterTime.torchActive) {
      masterTime.torchTurns = Math.max(0, masterTime.torchTurns - 1);
      if (masterTime.torchTurns === 0) masterTime.torchActive = false;
    }
    if (masterTime.lanternActive) {
      masterTime.lanternTurns = Math.max(0, masterTime.lanternTurns - 1);
      if (masterTime.lanternTurns === 0) masterTime.lanternActive = false;
    }

    let alerts = [{ text: 'Se ha realizado un <b>Descanso Corto</b> (+10 min). La fatiga se ha restablecido a 0.', type: 'yellow' }];

    updateMasterTimeUI();
    broadcastMasterTime(alerts, 1);
    if (typeof DMApp !== 'undefined') {
      DMApp.renderTurnAlertModal(alerts);
      DMApp.logEvent(`[DESCANSO] Descanso Corto (10 min). Fatiga a 0.`, 'sys-msg');
    }
    _saveState();
  }

  function masterLongRest() {
    if (!confirm("¿Declarar Descanso Largo (8 horas)? Restablecerá PG y conjuros del grupo.")) return;

    let totalMins = masterTime.hour * 60 + masterTime.minute + 480;
    masterTime.hour = Math.floor((totalMins % (24 * 60)) / 60);
    masterTime.minute = totalMins % 60;
    masterTime.day += Math.floor(totalMins / (24 * 60));
    masterTime.fatigue = 0;
    masterTime.torchActive = false;
    masterTime.torchTurns = 0;
    masterTime.lanternActive = false;
    masterTime.lanternTurns = 0;

    for (let pid in connectedPlayersData) {
      if (connectedPlayersData[pid].isAsleep) {
        connectedPlayersData[pid].isAsleep = false;
        connectedPlayersData[pid].sleepTurnsLeft = 0;
        sendToPlayer(pid, { type: 'WAKE_UP' });
      }
    }

    updateMasterTimeUI();
    sendToAll({ type: 'MASTER_LONG_REST', payload: masterTime });

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[DESCANSO] Descanso Largo de 8 horas completado.`, 'sys-msg');
    _saveState();
  }

  function formatClock() {
    return `D${masterTime.day} - ${String(masterTime.hour).padStart(2, '0')}:${String(masterTime.minute).padStart(2, '0')}`;
  }

  function updateMasterTimeUI() {
    const dayInput = document.getElementById('time-day');
    const clockInput = document.getElementById('time-clock');
    if (dayInput) dayInput.value = masterTime.day;
    if (clockInput) clockInput.value = `${String(masterTime.hour).padStart(2, '0')}:${String(masterTime.minute).padStart(2, '0')}`;

    const fatigueBadge = document.getElementById('master-fatigue-badge');
    if (fatigueBadge) {
      fatigueBadge.innerText = `FATIGA: ${masterTime.fatigue} / 6`;
      fatigueBadge.style.background = masterTime.fatigue >= 6 ? 'var(--hp-red)' : (masterTime.fatigue === 5 ? 'var(--hp-yellow)' : '#000');
    }

    let activeVisualCount = 0;
    if (masterTime.fatigue > 0) {
      activeVisualCount = (masterTime.fatigue % 6 === 0) ? 6 : (masterTime.fatigue % 6);
    }

    for (let i = 1; i <= 6; i++) {
      let box = document.getElementById('dm-tbox-' + i);
      if (box) {
        box.classList.remove('active', 'exhausted');
        box.innerText = (i === 6) ? '! 6' : i;
        if (activeVisualCount >= i) {
          box.classList.add('active');
          box.innerText = (i === 6) ? '! OK' : `OK ${i}`;
        }
        if (masterTime.fatigue >= 6) {
          box.classList.add('exhausted');
        }
      }
    }
  }

  function broadcastMasterTime(alerts, turns) {
    if (alerts === undefined) alerts = [];
    if (turns === undefined) turns = 1;
    sendToAll({
      type: 'SYNC_TIME',
      payload: Object.assign({}, masterTime, { turnsPassed: turns, alerts: alerts })
    });
  }

  function syncMasterTimeToPlayer(peerId) {
    sendToPlayer(peerId, { type: 'SYNC_TIME', payload: masterTime });
  }

  function applyTrackerSettings() {
    const mode = dmTrackerSettings.mode || 'both';
    const secTracker = document.getElementById('sec-master-time');
    const fabContainer = document.getElementById('dm-fab-container');
    const fabDice = document.getElementById('fab-dm-dice');
    const fabHourglass = document.getElementById('fab-dm-hourglass');

    if (mode === 'floating') {
      if (secTracker) secTracker.style.display = 'none';
      if (fabHourglass) fabHourglass.style.display = 'flex';
      if (fabContainer) fabContainer.style.display = 'flex';
    } else if (mode === 'fixed') {
      if (secTracker) secTracker.style.display = 'block';
      if (fabHourglass) fabHourglass.style.display = 'none';
      if (fabContainer) fabContainer.style.display = 'none';
    } else if (mode === 'both') {
      if (secTracker) secTracker.style.display = 'block';
      if (fabHourglass) fabHourglass.style.display = 'flex';
      if (fabContainer) fabContainer.style.display = 'flex';
    } else {
      if (secTracker) secTracker.style.display = 'none';
      if (fabHourglass) fabHourglass.style.display = 'none';
      if (fabContainer) fabContainer.style.display = 'none';
    }

    if (fabDice) {
      fabDice.style.display = (dmTrackerSettings.freeDiceEnabled !== false) ? 'flex' : 'none';
    }
  }

  function broadcastMonstersDeployed(targetsList) {
    sendToAll({
      type: 'MONSTERS_DEPLOYED_ALERT',
      payload: { targets: targetsList }
    });
  }

  function broadcastCombatEnd(pcsWon) {
    if (pcsWon === undefined) pcsWon = true;
    sendToAll({
      type: 'COMBAT_END',
      payload: { pcsWon: pcsWon }
    });
  }

  function sendXPToPlayer(peerId, amount, reason) {
    const current = connectedPlayersData[peerId];
    if (current) applyAuthoritativePlayerPatch(peerId, { xp: (parseInt(current.xp) || 0) + (parseInt(amount) || 0) }, { push: false });
    sendToPlayer(peerId, {
      type: 'APPLY_XP',
      payload: { amount: amount, reason: reason }
    });
  }

  function injectItemToPlayer(peerId, playerName, itemName, weight) {
    sendToPlayer(peerId, {
      type: 'INJECT_ITEM',
      payload: { name: itemName, weight: weight }
    });
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[INVENTARIO] Añadido "${itemName}" a la mochila de ${playerName}.`);
      DMApp.updateLiveHUD(`Objeto entregado a ${playerName}: ${itemName}`, 'success');
    }
  }

  function removeItemFromPlayer(peerId, playerName, itemName) {
    if (!confirm(`¿Eliminar "${itemName}" del inventario de ${playerName}?`)) return;

    sendToPlayer(peerId, {
      type: 'REMOVE_ITEM',
      payload: { name: itemName }
    });
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[INVENTARIO] Eliminado "${itemName}" de la ficha de ${playerName}.`, 'alert-msg');
  }

  function sendNarrativeToPlayers(customText) {
    if (!customText || customText.trim() === '') return;

    sendToAll({
      type: 'DM_ALERT',
      payload: { title: 'EL ÁRBITRO DECLARA:', text: customText.trim() }
    });

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MENSAJE] Enviado a todos: "${customText.substring(0, 40)}..."`);
  }

  function sendPrivateMessage(peerId, playerName) {
    const msg = prompt(`Mensaje secreto para ${playerName}:`);
    if (!msg || msg.trim() === '') return;

    sendToPlayer(peerId, {
      type: 'DM_ALERT',
      payload: { title: 'MENSAJE SECRETO DEL ÁRBITRO', text: msg.trim() }
    });
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MENSAJE PRIVADO a ${playerName}]: ${msg.trim()}`);
  }

  function sendPresetHandout(title, imgUrl) {
    sendToAll({
      type: 'SHOW_HANDOUT',
      payload: { title: title, url: imgUrl }
    });
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[PLANO] Proyectado a los jugadores: "${title}"`);
  }

  function clearHandoutFromPlayers() {
    sendToAll({ type: 'HIDE_HANDOUT' });
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[PLANO] Ocultado.`);
  }

  function getPlayersData() {
    return connectedPlayersData;
  }

  function getTrackerSettings() {
    return dmTrackerSettings;
  }

  function setTrackerSettings(newSettings) {
    dmTrackerSettings = Object.assign({}, dmTrackerSettings, newSettings);
    applyTrackerSettings();
    _saveState();
  }

  function getCampaignState() {
    return {
      version: 1,
      timestamp: new Date().toISOString(),
      room: document.getElementById('header-room-display') ? document.getElementById('header-room-display').value : 'MESA-OSE-01',
      dmName: document.getElementById('dm-name') ? document.getElementById('dm-name').value : 'Árbitro',
      masterTime: masterTime,
      dmTrackerSettings: dmTrackerSettings,
      connectedPlayersData: connectedPlayersData,
      combatState: (typeof DMCombat !== 'undefined' && DMCombat._getState) ? DMCombat._getState() : null,
      loadedModule: (typeof DMModules !== 'undefined' && DMModules._getModuleState) ? DMModules._getModuleState() : null,
      favoriteLists: (typeof DMModules !== 'undefined' && DMModules._getFavoriteLists) ? DMModules._getFavoriteLists() : null,
      eventLogHtml: document.getElementById('event-log') ? document.getElementById('event-log').innerHTML : ''
    };
  }

  function restoreCampaignState(state) {
    if (!state) return;
    if (state.masterTime) masterTime = state.masterTime;
    if (state.dmTrackerSettings) dmTrackerSettings = state.dmTrackerSettings;
    if (state.connectedPlayersData) {
      connectedPlayersData = state.connectedPlayersData;
      for (let k in connectedPlayersData) {
        connectedPlayersData[k].isConnected = false;
      }
    }
    if (state.combatState && typeof DMCombat !== 'undefined' && DMCombat._setState) {
      DMCombat._setState(state.combatState);
    }
    if (state.loadedModule && typeof DMModules !== 'undefined' && DMModules._setModuleState) {
      DMModules._setModuleState(state.loadedModule);
    }
    if (state.favoriteLists && typeof DMModules !== 'undefined' && DMModules._setFavoriteLists) {
      DMModules._setFavoriteLists(state.favoriteLists);
    }
    if (state.eventLogHtml && document.getElementById('event-log')) {
      document.getElementById('event-log').innerHTML = state.eventLogHtml;
    }

    updateMasterTimeUI();
    applyTrackerSettings();
    if (typeof DMApp !== 'undefined') DMApp.renderPartyList();
    broadcastMasterTime();
    _saveState();
  }

  function resetAllCampaignState() {
    masterTime = {
      day: 1, hour: 8, minute: 0, fatigue: 0,
      torchActive: false, torchTurns: 6,
      lanternActive: false, lanternTurns: 0,
      encounterCounter: 0
    };
    dmTrackerSettings = {
      mode: 'both', encounterMode: 'auto', activeZoneId: '',
      encounterFreq: 2, encounterChance: 2, earlyWarning: true, freeDiceEnabled: true
    };
    connectedPlayersData = {};
    timeVotes = {};
    isSessionPaused = false;
    pausedReason = "";

    localStorage.removeItem('ose_dm_network_state');
    localStorage.removeItem('ose_dm_combat_state');

    updateMasterTimeUI();
    applyTrackerSettings();
    _saveState();
  }

  function _saveState() {
    const state = { masterTime: masterTime, dmTrackerSettings: dmTrackerSettings, connectedPlayersData: connectedPlayersData, isSessionPaused: isSessionPaused, pausedReason: pausedReason };
    try {
      localStorage.setItem('ose_dm_network_state', JSON.stringify(state));
    } catch (err) {
      console.warn('[OSE] No se pudo guardar el estado de red (almacenamiento lleno):', err);
    }
  }

  function _loadState() {
    const stateStr = localStorage.getItem('ose_dm_network_state');
    if (stateStr) {
      try {
        const state = JSON.parse(stateStr);
        if (state.masterTime) masterTime = state.masterTime;
        if (state.dmTrackerSettings) dmTrackerSettings = state.dmTrackerSettings;
        if (state.connectedPlayersData) {
          connectedPlayersData = state.connectedPlayersData;
          for (let k in connectedPlayersData) connectedPlayersData[k].isConnected = false;
        }
        if (state.isSessionPaused !== undefined) isSessionPaused = state.isSessionPaused;
        if (state.pausedReason !== undefined) pausedReason = state.pausedReason;
      } catch(e) {}
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    const savedRoom = localStorage.getItem('ose_dm_room_id');
    const savedName = localStorage.getItem('ose_dm_name');
    if (savedRoom && document.getElementById('room-id')) document.getElementById('room-id').value = savedRoom;
    if (savedName && document.getElementById('dm-name')) document.getElementById('dm-name').value = savedName;
    renderPendingChangeRequests();
  });

  _loadState();

  function getMasterTime() { return masterTime; }
  function isPaused() { return isSessionPaused; }

  return {
    startSession,
    masterAdvanceTime,
    masterShortRest,
    masterLongRest,
    applyTrackerSettings,
    getTrackerSettings,
    setTrackerSettings,
    getMasterTime,
    isPaused,
    resumeSessionWithoutPlayer,
    sendXPToPlayer,
    injectItemToPlayer,
    removeItemFromPlayer,
    sendNarrativeToPlayers,
    sendPrivateMessage,
    sendPresetHandout,
    clearHandoutFromPlayers,
    getPlayersData,
    applyAuthoritativePlayerPatch,
    sendToPlayer,
    sendToAll,
    sendToAllExcept,
    kickPlayer,
    getCampaignState,
    restoreCampaignState,
    resetAllCampaignState,
    approveChangeRequest,
    denyChangeRequest,
    renderPendingChangeRequests,
    broadcastMonstersDeployed,
    broadcastCombatEnd,
    _saveState
  };
})();

window.DMNetwork = DMNetwork;