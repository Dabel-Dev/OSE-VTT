/* ============================================================
   CLIENTE MULTIJUGADOR (FICHA DEL JUGADOR) - OSE
   ============================================================ */

var PlayerNetwork = (function() {
  let peer = null;
  let connToDM = null;
  let myPeerId = null;
  let peersList = [];
  let revealedTargets = [];
  let groundItems = [];
  let isAsleep = false;
  let sleepTurnsLeft = 0;
  let isPausedByDM = false;

  // Estado de combate
  let combatActive = false;
  let combatRound = 1;
  let combatTokens = [];
  let mySideHasInitiative = false;
  let myDeclaredType = null;         // 'attack' | 'spell' | 'retreat' | 'flee'
  let myDeclaredSpell = null;
  let mySelectedTargetId = null;
  let myDeclaredRound = 0;               // asalto en el que ya declaré (para no declarar dos veces)
  let declarationPending = false;
  let declModalOpenedAt = 0;
  let lastInitNarrKey = '';
  let lastInitNarrAt = 0;
  let iAmDead = false;
  let iAmIncapacitated = false;
  let mySelectedAttackType = null;      // 'melee' | 'missile', decidido al tocar el token
  let mySelectedRangeInfo = { mod: 0, label: '' };
  let myPendingMoveX = null;
  let myPendingMoveY = null;
  let gridCellSizePx = 40;
  let gridScaleFeet = 10;
  let gridSnippetUrl = '';
  let gridSnippetMeta = null;
  let iHaveFinalizedTurn = false;
  let suppressManualSyncUntil = 0;
  let draggingOwnToken = false;
  let ownTokenDragStartX = 0;
  let ownTokenDragStartY = 0;
  let ownTokenOriginX = 0;
  let ownTokenOriginY = 0;

  // ============================================================
  // CONEXIÓN
  // ============================================================
  function promptConnection() {
    const roomId = prompt("Introduce el ID de la sala del Árbitro:", "MESA-OSE-01");
    if (roomId && roomId.trim() !== "") {
      connectToDM(roomId.trim());
    }
  }

  function connectToDM(roomId) {
    if (!roomId) return;

    try {
      peer = new Peer();
    } catch (e) {
      alert("Error al inicializar PeerJS: " + e.message);
      return;
    }

    peer.on('open', function(id) {
      myPeerId = id;
      connToDM = peer.connect(roomId);

      connToDM.on('open', function() {
        updateConnectButtonState(true);
        applyConnectedStateLocks(true);

        const charName = document.getElementById('char-name') ? document.getElementById('char-name').value.trim() : 'Desconocido';
        connToDM.send({
          type: 'PLAYER_HELLO',
          payload: { name: charName, peerId: id }
        });

        if (typeof showDialog === 'function') {
          showDialog('CONEXIÓN EXITOSA', 'Te has conectado a la mesa del Árbitro: ' + roomId);
        }

        sendUpdate();
      });

      connToDM.on('data', function(data) { handleIncomingData(data); });

      connToDM.on('close', function() {
        updateConnectButtonState(false);
        applyConnectedStateLocks(false);
        removeSessionPauseOverlay();
        flashHourglassButton(false);
        closeCombatViewport();
        combatActive = false;

        if (typeof showDialog === 'function') {
          showDialog('DESCONECTADO', 'Se ha cerrado la conexión con la mesa del Árbitro.');
        }
        connToDM = null;
      });
    });

    peer.on('error', function(err) {
      updateConnectButtonState(false);
      applyConnectedStateLocks(false);
      removeSessionPauseOverlay();
      flashHourglassButton(false);

      if (typeof showDialog === 'function') {
        showDialog('ERROR DE CONEXIÓN', 'No se pudo conectar a la sala: ' + roomId + '\n\n' + err.message);
      }
    });
  }

  function isConnected() {
    return !!(connToDM && connToDM.open);
  }

  function updateConnectButtonState(isConnected) {
    const btn = document.getElementById('btn-connect-table');
    if (btn) {
      if (isConnected) btn.classList.add('connected');
      else btn.classList.remove('connected');
    }

    const transferBtnInline = document.getElementById('btn-transfer-inline');
    if (transferBtnInline) {
      transferBtnInline.style.display = isConnected ? 'inline-flex' : 'none';
    }
  }

  function applyConnectedStateLocks(isConnected) {
    const timeTrackerSec = document.getElementById('sec-time-tracker');
    if (timeTrackerSec) {
      timeTrackerSec.style.opacity = isConnected ? '0.7' : '1';
      timeTrackerSec.querySelectorAll('button').forEach(b => b.disabled = isConnected);
    }
    ['btn-monster-reaction', 'btn-retainer-reaction', 'btn-morale-check'].forEach(id => {
      const b = document.getElementById(id);
      if (b) {
        b.disabled = isConnected;
        b.style.opacity = isConnected ? '0.4' : '1';
      }
    });
  }

  // ============================================================
  // RECEPCIÓN DE MENSAJES
  // ============================================================
  function handleIncomingData(data) {
    if (!data || !data.type) return;

    switch (data.type) {
      case 'KICKED':
        if (connToDM) connToDM.close();
        updateConnectButtonState(false);
        applyConnectedStateLocks(false);
        removeSessionPauseOverlay();
        closeCombatViewport();
        combatActive = false;
        if (typeof showDialog === 'function') showDialog('EXPULSADO', data.payload.reason || 'Has sido expulsado de la partida por el Árbitro.');
        break;

      case 'RESTORE_SAVED_STATE':
        applyAuthoritativeRestore(data.payload);
        break;

      case 'SESSION_PAUSED':
        showSessionPauseOverlay(data.payload.reason);
        break;

      case 'SESSION_RESUMED':
        removeSessionPauseOverlay();
        break;

      case 'PEER_TIME_VOTE_ALERT':
        flashHourglassButton(true);
        break;

      case 'SYNC_TIME':
        flashHourglassButton(false);
        applyMasterTimeSync(data.payload);
        break;

      case 'MASTER_LONG_REST':
        flashHourglassButton(false);
        applyMasterLongRest(data.payload);
        break;

      case 'APPLY_XP':
        if (typeof setVal === 'function' && typeof getNum === 'function') {
          const currentXP = getNum('char-xp');
          const newXP = currentXP + data.payload.amount;
          setVal('char-xp', newXP);
          if (typeof validateXP === 'function') validateXP();
          if (typeof autoSave === 'function') autoSave();
          sendUpdate();
          if (typeof showDialog === 'function') showDialog('EXPERIENCIA RECIBIDA', `Has recibido <b>+${data.payload.amount} PX</b>.<br><br>Motivo: ${data.payload.reason}`);
        }
        break;

      case 'SET_HP':
        if (typeof setVal === 'function') {
          setVal('hp-current', data.payload.hp);
          if (typeof validateHP === 'function') validateHP();
          if (typeof autoSave === 'function') autoSave();
          sendUpdate();
          if (typeof showDialog === 'function') showDialog('PUNTOS DE GOLPE', `El Árbitro ha ajustado tus PG actuales a: <b>${data.payload.hp}</b>`);
        }
        break;

      case 'INJECT_ITEM':
        if (typeof addEquipmentRow === 'function') {
          addEquipmentRow(data.payload.name, data.payload.weight, true, true);
          sendUpdate();
          if (typeof showDialog === 'function') showDialog('NUEVO OBJETO', `Has recibido en tu mochila:<br><br><b>${data.payload.name}</b> (${data.payload.weight} mo)`);
        }
        break;

      case 'INJECT_COINS':
        if (typeof setVal === 'function' && typeof getNum === 'function') {
          const coinId = 'coin-' + data.payload.coinType;
          const currentCoins = getNum(coinId);
          setVal(coinId, currentCoins + data.payload.amount);
          if (typeof calculateEncumbrance === 'function') calculateEncumbrance();
          if (typeof autoSave === 'function') autoSave();
          sendUpdate();
          if (typeof showDialog === 'function') showDialog('MONEDAS RECIBIDAS', `${data.payload.senderName} te ha entregado <b>+${data.payload.amount} ${data.payload.coinType}</b>.`);
        }
        break;

      case 'REMOVE_ITEM':
        removeEquipmentItemByName(data.payload.name);
        break;

      case 'SHOW_HANDOUT':
        displayHandoutOverlay(data.payload.title, data.payload.url);
        break;

      case 'HIDE_HANDOUT':
        hideHandoutOverlay();
        break;

      case 'SYNC_REVEALED_TARGETS':
        revealedTargets = data.payload || [];
        renderTacticalView();
        break;

      case 'MONSTERS_DEPLOYED_ALERT':
        revealedTargets = data.payload.targets || [];
        renderTacticalView();
        if (typeof showDialog === 'function') {
          const list = revealedTargets.map(t => `• <b>${t.name}</b>`).join('<br>');
          showDialog('¡HAN APARECIDO ENEMIGOS!', `El Árbitro ha desplegado las siguientes criaturas:<br><br>${list}`);
        }
        break;

      case 'SYNC_PEERS_LIST':
        peersList = data.payload || [];
        renderTacticalView();
        break;

      case 'SYNC_COMBAT_STATE':
        handleSyncCombatState(data.payload);
        break;

      case 'COMBAT_DECLARATION_PHASE':
        combatActive = true;
        combatRound = data.payload.round || 1;
        myDeclaredType = null;
        myDeclaredRound = 0;
        myDeclaredSpell = null;
        mySelectedTargetId = null;
        iHaveFinalizedTurn = false;
        requestDeclaration();
        updateCombatHUD();
        updateTacticalBottomBar();
        break;

      case 'COMBAT_INITIATIVE_RESULT':
        whenNarrativeIdle(() => showInitiativeBanner(data.payload));
        break;

      case 'COMBAT_START_SIDE_TURN':
        // El cartel de turno no sale hasta haber leído (y aceptado) todas las narraciones pendientes.
        whenNarrativeIdle(() => handleCombatSideTurn(data.payload));
        break;

      case 'COMBAT_TURN_BANNER':
        whenNarrativeIdle(() => showTurnBanner(data.payload.side));
        break;

      case 'COMBAT_ROUND_RESOLUTION':
        handleCombatRoundResolution(data.payload);
        break;

      case 'COMBAT_END':
        combatActive = false;
        applyCombatLock();
        closeCombatViewport();
        queueDialog(
          data.payload.pcsWon ? '¡VICTORIA!' : 'COMBATE FINALIZADO',
          data.payload.pcsWon ? '¡El grupo ha superado el encuentro!' : 'El encuentro ha finalizado.'
        );
        break;

      case 'SPELL_INTERRUPTED':
        handleSpellInterrupted(data.payload);
        break;

      case 'ATTACK_RESULT':
        handleAttackResult(data.payload);
        break;

      case 'ATTACK_INVALID':
        iHaveFinalizedTurn = false;
        if (data.payload && data.payload.msg && typeof showDialog === 'function') showDialog('ATAQUE NO VÁLIDO', data.payload.msg);
        updateCombatHUD();
        updateTacticalBottomBar();
        renderTacticalView();
        break;

      case 'DAMAGE_INFLICTED':
        suppressManualSyncUntil = Date.now() + 600;
        if (typeof alterHP === 'function') {
          alterHP(-data.payload.damage);
          sendUpdate();
        }
        queueDialog('¡HERIDO EN COMBATE!', data.payload.msg);
        break;

      case 'APPLY_HEAL':
        suppressManualSyncUntil = Date.now() + 600;
        if (typeof alterHP === 'function') {
          alterHP(data.payload.amount);
          sendUpdate();
        }
        if (typeof showDialog === 'function') showDialog('CURACIÓN RECIBIDA', `${data.payload.casterName} te ha curado <b>+${data.payload.amount} PG</b> con ${data.payload.spellName}.`);
        break;

      case 'APPLY_EFFECT':
        if (typeof activeEffects !== 'undefined') {
          activeEffects.push(data.payload.effect);
          if (typeof updateActiveEffectsUI === 'function') updateActiveEffectsUI();
          if (typeof calculateArmorClass === 'function') calculateArmorClass();
          if (typeof autoSave === 'function') autoSave();
          sendUpdate();
        }
        if (typeof showDialog === 'function') showDialog('EFECTO MÁGICO', `${data.payload.casterName} ha aplicado sobre ti: <b>${data.payload.effect.name}</b> (${data.payload.effect.duration} turnos).`);
        break;

      case 'SYNC_SLEEP_TURNS':
        sleepTurnsLeft = data.payload.turnsLeft;
        isAsleep = true;
        updateSleepOverlay();
        break;

      case 'WAKE_UP':
        isAsleep = false;
        sleepTurnsLeft = 0;
        updateSleepOverlay();
        sendUpdate();
        if (typeof showDialog === 'function') showDialog('DESPIERTO', 'Has completado tu descanso y te encuentras totalmente recuperado.');
        break;

      case 'DM_ALERT':
        if (typeof showDialog === 'function') showDialog(data.payload.title || 'MENSAJE DEL ÁRBITRO', data.payload.text);
        break;

      case 'TABLE_NOTICE':
        if (typeof DMApp === 'undefined' && typeof showDialog === 'function') {
          // No mostrar modal para avisos de mesa, solo log si existe
        }
        break;

      case 'COMBAT_NARRATIVE': {
        // Toda resolución pública (ataques, fallos, movimientos, saqueos...) llega como narración.
        // Se encola: cada una se queda en pantalla hasta que se acepta, y no se pisan entre sí.
        const np = data.payload || {};
        if (/^INICIATIVA/i.test(np.title || '')) {
          const key = (np.title || '') + '|' + (np.breakdown || '');
          if (key === lastInitNarrKey && Date.now() - lastInitNarrAt < 20000) break;   // duplicado
          lastInitNarrKey = key; lastInitNarrAt = Date.now();
        }
        let diceHtmlFromArray = '';
        if (Array.isArray(np.diceArray) && typeof generateVectorDie === 'function') {
          diceHtmlFromArray = np.diceArray.map(d => generateVectorDie(d.faces, d.result, np.diceArray.length)).join('');
        }
        enqueueNarrative({ title: np.title || 'NARRACIÓN', breakdown: np.breakdown || '', finalResult: np.finalResult || '', diceHtml: diceHtmlFromArray });
        break;
      }

      case 'PEER_ROLL_BROADCAST': {
        // Tirada pública de OTRO jugador (acertada o fallida), reenviada por el árbitro.
        const pp = data.payload || {};
        enqueueNarrative({ title: pp.title || 'TIRADA', breakdown: pp.breakdown || '', finalResult: pp.resultText || '', diceHtml: pp.diceHtml || '' });
        break;
      }

      case 'PC_DEATH': {
        const dp = data.payload || {};
        const mine = !!dp.peerId && dp.peerId === myPeerId;
        if (mine) { iAmDead = true; iHaveFinalizedTurn = true; closeDeclarationModal(); updateTacticalBottomBar(); }
        // Se muestra cuando se ha leído la tirada que lo mató, no antes.
        whenNarrativeIdle(() => { if (mine) applyOwnDeath(dp.name); else showDeathOverlay(dp.name, false, dp.line); });
        break;
      }

      case 'PC_STATUS': {
        const st = data.payload || {};
        showStatusLock(st.status, st.msg);
        break;
      }

      case 'PC_REVIVED': {
        const rp = data.payload || {};
        if (rp.peerId && rp.peerId === myPeerId) {
          const ov = document.getElementById('death-overlay'); if (ov) ov.remove();
          onDeathUnlock();
        }
        break;
      }

      case 'SPELL_CAST_CONFIRMED': {
        // El árbitro ha resuelto tu conjuro: queda gastado en la ficha, como al lanzarlo desde ella.
        markSpellSpentByName((data.payload || {}).spellName);
        break;
      }

      case 'MISSILE_FIRED': {
        // El árbitro ha resuelto tu disparo: ahora sí se gasta la munición / sale el arma arrojada.
        const mf = data.payload || {};
        if (mf.reqAmmo && typeof deductProportionalItem === 'function') deductProportionalItem(mf.reqAmmo, 1);
        else if (mf.thrownKey && typeof deductItemFromInventory === 'function') deductItemFromInventory(mf.thrownKey, 1);
        if (typeof autoSave === 'function') autoSave();
        sendUpdate();
        break;
      }

      case 'TURN_CANCEL_ACK': {
        const ak = data.payload || {};
        if (ak.ok) {
          iHaveFinalizedTurn = false;
          mySelectedTargetId = null;
          mySelectedAttackType = null;
          myPendingMoveX = null;
          myPendingMoveY = null;
          updateCombatHUD();
          updateTacticalBottomBar();
          renderTacticalView();
        } else if (typeof showDialog === 'function') {
          showDialog('NO SE PUEDE CANCELAR', ak.msg || 'El turno ya se está resolviendo.');
        }
        break;
      }

      case 'SYNC_GROUND_ITEMS':
        groundItems = data.payload || [];
        setTimeout(refreshGroundButton, 0);
        renderTacticalView();
        break;

      case 'PICKUP_CONFIRMED_SUCCESS':
        if (typeof showDialog === 'function') showDialog('OBJETO RECOGIDO', `Has recogido: <b>${data.payload.itemName}</b>.`);
        break;

      case 'PICKUP_CONFIRMED_LOSS':
        if (typeof deductItemFromInventory === 'function') deductItemFromInventory(data.payload.itemName, 1);
        if (typeof updateWeapons === 'function') updateWeapons();
        if (typeof autoSave === 'function') autoSave();
        if (typeof showDialog === 'function') showDialog('OBJETO PERDIDO', `${data.payload.pickerName} ha recogido tu <b>${data.payload.itemName}</b>.`);
        break;

      default:
        console.log("Comando recibido:", data);
    }
  }

  // ============================================================
  // COMBATE: DECLARACIÓN DE INTENCIÓN
  // ============================================================
  // Única puerta de entrada de la ventana de declaración. Antes la abrían a la vez el mensaje de
  // "fase de declaración" y cada sincronización de estado (mientras no hubieras declarado), así
  // que podía aparecer encima de la resolución del árbitro y, al cerrar esta, volver a salir justo
  // bajo el dedo: el mismo toque elegía la segunda opción sin querer.
  function requestDeclaration() {
    if (iAmDead || !combatActive) return;
    if (myDeclaredType && myDeclaredRound === combatRound) return;
    if (declarationPending) return;
    const modal = document.getElementById('player-intent-modal');
    if (modal && modal.style.display === 'flex') return;
    declarationPending = true;
    const attempt = () => {
      if (narrativeBusy || narrativeQueue.length > 0 || narrativeOverlayOpen()) { whenNarrativeIdle(() => setTimeout(attempt, 600)); return; }
      declarationPending = false;
      if (iAmDead || !combatActive || (myDeclaredType && myDeclaredRound === combatRound)) return;
      openDeclarationModal();
    };
    whenNarrativeIdle(() => setTimeout(attempt, 900));
  }

  function openDeclarationModal() {
    const modal = document.getElementById('player-intent-modal');
    if (!modal || iAmDead) return;
    if (modal.style.display === 'flex') return;
    modal.style.display = 'flex';
    declModalOpenedAt = Date.now();
    // Inerte unos instantes: un toque rezagado (el que acaba de cerrar una tirada) no debe elegir nada.
    modal.style.pointerEvents = 'none';
    setTimeout(() => { modal.style.pointerEvents = ''; }, 800);
  }

  function closeDeclarationModal() {
    const modal = document.getElementById('player-intent-modal');
    if (modal) modal.style.display = 'none';
  }

  function selectIntent(intentType) {
    if (Date.now() - declModalOpenedAt < 500) return;
    if (myDeclaredType && myDeclaredRound === combatRound) { closeDeclarationModal(); return; }
    closeDeclarationModal();

    if (intentType === 'cast_spell') {
      openPrepSpellModal();
      return;
    }

    myDeclaredType = intentType;
    myDeclaredRound = combatRound;
    myDeclaredSpell = null;
    sendDeclaration();
    updateCombatHUD();
  }

  function openPrepSpellModal() {
    const modal = document.getElementById('player-prep-spell-modal');
    const list = document.getElementById('player-prep-spell-list');
    if (!modal || !list) return;

    list.innerHTML = '';
    const availableSpells = getAvailableSpellsForPrep();

    if (availableSpells.length === 0) {
      list.innerHTML = '<div class="italic text-muted" style="padding:10px;">No tienes conjuros disponibles para preparar hoy.</div>';
    } else {
      availableSpells.forEach(s => {
        const item = document.createElement('div');
        item.className = 'modal-spell-item';
        item.innerHTML = `<span>${s.name} <span style="font-size:0.75rem; color:#888;">(Nv ${s.level})</span></span><strong>ELEGIR</strong>`;
        item.onclick = () => {
          modal.style.display = 'none';
          myDeclaredType = 'spell';
          myDeclaredRound = combatRound;
          myDeclaredSpell = s.name;
          sendDeclaration();
          updateCombatHUD();
        };
        list.appendChild(item);
      });
    }

    modal.style.display = 'flex';
  }

  function closePrepSpellModal() {
    const modal = document.getElementById('player-prep-spell-modal');
    if (modal) modal.style.display = 'none';
    openDeclarationModal();
  }

  function getAvailableSpellsForPrep() {
    const available = [];
    const cls = document.getElementById('char-class') ? document.getElementById('char-class').value : 'guerrero';
    if (!['clerigo', 'elfo', 'mago'].includes(cls)) return available;

    ['arcane', 'divine'].forEach(t => {
      for (let l = 1; l <= 6; l++) {
        const listEl = document.getElementById(`${t}-list-${l}`);
        if (!listEl) continue;
        listEl.querySelectorAll('.spell-row').forEach(row => {
          const cb = row.querySelector('input[type="checkbox"]');
          const nameInput = row.querySelector('.spell-name-input');
          if (cb && !cb.checked && nameInput) {
            available.push({ name: nameInput.value, level: l, type: t });
          }
        });
      }
    });
    return available;
  }

  function sendDeclaration() {
    if (!connToDM || !connToDM.open) return;
    const charName = document.getElementById('char-name') ? document.getElementById('char-name').value.trim() : 'Aventurero';
    connToDM.send({
      type: 'PLAYER_DECLARE_INTENT',
      payload: {
        charName,
        type: myDeclaredType,
        spellName: myDeclaredSpell
      }
    });
  }

  // ============================================================
  // COMBATE: BANNER DE INICIATIVA
  // ============================================================
  function showInitiativeBanner(payload) {
    const modal = document.getElementById('initiative-banner-modal');
    const title = document.getElementById('initiative-banner-title');
    const rolls = document.getElementById('initiative-banner-rolls');
    const desc = document.getElementById('initiative-banner-desc');

    if (!modal) return;

    mySideHasInitiative = (payload.side === 'pcs');

    if (mySideHasInitiative) {
      title.className = 'initiative-title-win';
      title.innerText = '¡HABÉIS GANADO LA INICIATIVA!';
      desc.innerText = 'Vuestro bando ejecuta sus acciones primero.';
    } else {
      title.className = 'initiative-title-lose';
      title.innerText = '¡HABÉIS PERDIDO LA INICIATIVA!';
      desc.innerText = 'El enemigo actúa en primer lugar este asalto.';
    }

    // El DM envía el desglose ya enriquecido (incluye mod. DES si está activado).
    rolls.innerHTML = payload.breakdown || payload.msg || '';
    modal.style.display = 'flex';

    setTimeout(() => { modal.style.display = 'none'; }, 2800);
  }

  // ============================================================
  // COMBATE: BANNER GRANDE DE TURNO (temporal, no modal)
  // ============================================================
  function showTurnBanner(side) {
    let banner = document.getElementById('player-turn-banner');
    if (!banner) {
      banner = document.createElement('div');
      banner.id = 'player-turn-banner';
      banner.className = 'turn-banner';
      document.body.appendChild(banner);
    }

    const isPc = (side === 'pcs' || side === 'both');
    // Asimétrico respecto al banner del árbitro (ver showTurnBanner en dm_combat.js):
    // aquí "vuestro turno" es el de los PJ, y el turno contrario es el de los enemigos,
    // no "tu turno" (que no tiene sentido para un jugador que no controla enemigos).
    const text = isPc ? 'ES VUESTRO TURNO' : 'ES EL TURNO DEL ENEMIGO';

    banner.classList.remove('turn-banner-pcs', 'turn-banner-monsters', 'turn-banner-visible', 'turn-banner-exit');
    banner.classList.add(isPc ? 'turn-banner-pcs' : 'turn-banner-monsters');
    banner.innerText = text;
    banner.style.display = 'flex';
    void banner.offsetWidth; // fuerza el reflow para que la entrada se anime desde la izquierda
    banner.classList.add('turn-banner-visible');

    const startExit = () => {
      banner.classList.remove('turn-banner-visible');
      banner.classList.add('turn-banner-exit');
      setTimeout(() => {
        banner.style.display = 'none';
        banner.classList.remove('turn-banner-exit');
      }, 450);
    };

    clearTimeout(banner._hideTimer);
    banner.onclick = () => { clearTimeout(banner._hideTimer); startExit(); };
    banner._hideTimer = setTimeout(startExit, 2000);
  }

  // ============================================================
  // COMBATE: TURNO DEL BANDO
  // ============================================================

  // ---- Pantalla de muerte (a pantalla completa) ----
  const DEATH_LINES = [
    'La luz abandona sus ojos y el campo de batalla enmudece.',
    'Su última plegaria se pierde entre el acero y el polvo.',
    'Los dioses callan. La muerte ha reclamado lo que es suyo.',
    'Cae sin un grito. Su historia termina aquí.',
    'El silencio cae como una losa sobre sus compañeros.'
  ];

  function showDeathOverlay(name, persistent, subtitle) {
    const old = document.getElementById('death-overlay');
    if (old) old.remove();
    if (!document.getElementById('death-overlay-style')) {
      const st = document.createElement('style');
      st.id = 'death-overlay-style';
      st.textContent = '@keyframes deathFade{from{opacity:0}to{opacity:1}}@keyframes deathPulse{0%,100%{text-shadow:0 0 20px #b71c1c,0 0 60px #7f0000;transform:scale(1)}50%{text-shadow:0 0 40px #ff1744,0 0 100px #b71c1c;transform:scale(1.04)}}@keyframes deathSkull{0%{transform:translateY(20px) scale(.6);opacity:0}100%{transform:none;opacity:1}}';
      document.head.appendChild(st);
    }
    const nm = String(name || 'Un aventurero').toUpperCase();
    const sub = subtitle || DEATH_LINES[Math.floor(Math.random() * DEATH_LINES.length)];
    const ov = document.createElement('div');
    ov.id = 'death-overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100090;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;color:#fff;background:radial-gradient(ellipse at center,#2a0000 0%,#000 75%);animation:deathFade 1.2s ease-out;font-family:var(--font-heading,serif);';
    ov.innerHTML = `
      <div style="font-size:clamp(4rem,22vw,10rem);line-height:1;animation:deathSkull 1.4s ease-out;">☠</div>
      <div style="font-size:clamp(1.8rem,9vw,4.5rem);font-weight:900;letter-spacing:.08em;color:#d50000;margin:18px 0 8px;animation:deathPulse 2.6s ease-in-out infinite;">${nm}</div>
      <div style="font-size:clamp(1.4rem,7vw,3.2rem);font-weight:900;letter-spacing:.3em;color:#fff;">HA MUERTO</div>
      <div style="max-width:30em;margin-top:26px;font-size:clamp(.95rem,3.6vw,1.4rem);font-style:italic;color:#e0b0b0;">${sub}</div>
      <div id="death-overlay-hint" style="margin-top:34px;font-size:.85rem;letter-spacing:.2em;color:#888;opacity:0;transition:opacity .6s;"></div>`;
    document.body.appendChild(ov);
    const hint = ov.querySelector('#death-overlay-hint');
    if (persistent) {
      hint.innerHTML = 'TU AVENTURA HA TERMINADO · EL ÁRBITRO DECIDE TU DESTINO<br><br><a href="#" id="death-unlock" style="color:#555;font-size:.7rem;letter-spacing:.1em;">(el árbitro me ha resucitado)</a>';
      setTimeout(() => { hint.style.opacity = '1'; }, 2500);
      const u = ov.querySelector('#death-unlock');
      if (u) u.onclick = e => { e.preventDefault(); if (confirm('¿El árbitro te ha devuelto a la vida? Solo desbloquea la ficha si es cierto.')) { ov.remove(); if (typeof onDeathUnlock === 'function') onDeathUnlock(); } };
    } else {
      hint.innerText = 'TOCA PARA CONTINUAR';
      let ready = false;
      setTimeout(() => { ready = true; hint.style.opacity = '1'; }, 1800);   // evita cerrarla sin querer con un toque anterior
      ov.onclick = () => { if (ready) ov.remove(); };
    }
  }

  // Paralizado / petrificado: la ficha queda bloqueada hasta que el árbitro lo levante.
  function showStatusLock(status, msg) {
    const old = document.getElementById('status-lock-overlay');
    if (old) old.remove();
    iAmIncapacitated = !!status;
    if (!status) { updateCombatHUD(); updateTacticalBottomBar(); return; }
    iHaveFinalizedTurn = true;
    const isStone = status === 'petrified';
    const ov = document.createElement('div');
    ov.id = 'status-lock-overlay';
    ov.style.cssText = 'position:fixed;inset:0;z-index:100080;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:24px;color:#fff;background:' + (isStone ? 'radial-gradient(ellipse at center,#37474f 0%,#101518 80%)' : 'radial-gradient(ellipse at center,#004d52 0%,#001a1c 80%)') + ';font-family:var(--font-heading,serif);';
    ov.innerHTML = `<div style="font-size:clamp(3.5rem,18vw,8rem);line-height:1;">${isStone ? '🗿' : '⛓'}</div>
      <div style="font-size:clamp(1.6rem,8vw,3.6rem);font-weight:900;letter-spacing:.12em;margin:14px 0;">${isStone ? 'PETRIFICADO' : 'PARALIZADO'}</div>
      <div style="max-width:30em;font-size:clamp(.95rem,3.6vw,1.3rem);font-style:italic;color:#cfd8dc;">${msg || ''}</div>
      <div style="margin-top:26px;font-size:.8rem;letter-spacing:.2em;color:#90a4ae;">NO PUEDES ACTUAR HASTA QUE EL ÁRBITRO LO LEVANTE</div>`;
    document.body.appendChild(ov);
    updateTacticalBottomBar();
  }

  function onDeathUnlock() {
    iAmDead = false;
    try { localStorage.removeItem('ose_p2p_dead'); } catch (e) {}
    updateCombatHUD();
    updateTacticalBottomBar();
    renderTacticalView();
  }

  function applyOwnDeath(name) {
    iAmDead = true;
    iHaveFinalizedTurn = true;
    try { localStorage.setItem('ose_p2p_dead', '1'); } catch (e) {}
    closeDeclarationModal();
    const pm = document.getElementById('player-prep-spell-modal'); if (pm) pm.style.display = 'none';
    showDeathOverlay(name, true);
    updateTacticalBottomBar();
  }

  // ============================================================
  // CONJUROS GASTADOS Y EXPULSAR: una vez por encuentro
  // ============================================================
  function normSpell(t) {
    return String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[↔\s]+/g, ' ').trim();
  }

  // Marca como gastado el primer conjuro sin gastar que coincide con el nombre (ficha de la mesa).
  function markSpellSpentByName(spellName) {
    const target = normSpell(spellName);
    if (!target) return false;
    const rows = Array.from(document.querySelectorAll('.spell-row'));
    const matches = row => {
      const db = normSpell(row.getAttribute('data-dbname'));
      const nm = normSpell((row.querySelector('.spell-name-input') || {}).value);
      return db === target || nm === target || db.includes(target) || target.includes(nm) && nm.length > 3 || nm.includes(target);
    };
    const row = rows.find(r => {
      const cb = r.querySelector('input[type="checkbox"]');
      return cb && !cb.checked && matches(r);
    });
    if (!row) return false;
    row.querySelector('input[type="checkbox"]').checked = true;
    if (typeof autoSave === 'function') autoSave();
    sendUpdate();
    return true;
  }

  // ============================================================
  // SUELO Y CADÁVERES FUERA DEL COMBATE
  // ============================================================
  function lootableCorpses() {
    return (combatTokens || []).filter(t => t.isDead && Array.isArray(t.lootItems) && t.lootItems.length > 0 && t.peerId !== myPeerId);
  }

  function refreshGroundButton() {
    let btn = document.getElementById('ground-fab');
    const n = (groundItems || []).length + lootableCorpses().length;
    const show = !combatActive && n > 0 && !iAmDead;
    if (!btn) {
      if (!show) return;
      btn = document.createElement('button');
      btn.id = 'ground-fab';
      btn.type = 'button';
      btn.className = 'btn-action clickable';
      btn.style.cssText = 'position:fixed; right:12px; bottom:84px; z-index:100010; padding:10px 14px; font-weight:900; background:#e65100; color:#fff; border:3px solid #000; box-shadow:3px 3px 0 #000;';
      btn.onclick = openGroundPanel;
      document.body.appendChild(btn);
    }
    btn.style.display = show ? 'block' : 'none';
    btn.innerText = `🎒 SUELO Y CADÁVERES (${n})`;
    const ov = document.getElementById('ground-panel');
    if (ov) { if (!show) ov.remove(); else renderGroundPanel(); }
  }

  function renderGroundPanel() {
    const ov = document.getElementById('ground-panel');
    if (!ov) return;
    const items = groundItems || [];
    const corpses = lootableCorpses();
    const esc = t => String(t).replace(/</g, '&lt;');
    const itemRows = items.map(i => `<div style="display:flex; align-items:center; gap:8px; padding:6px 0; border-bottom:1px solid #ddd;">
        <span style="flex:1;">${esc(i.name)}${i.charName ? ` <span style="color:#777; font-size:.75rem;">(de ${esc(i.charName)})</span>` : ''}</span>
        <button type="button" class="btn-action clickable" style="padding:4px 10px;" data-pick="${esc(i.id)}">RECOGER</button></div>`).join('');
    const corpseRows = corpses.map(c => `<div style="display:flex; align-items:center; gap:8px; padding:6px 0; border-bottom:1px solid #ddd;">
        <span style="flex:1;">☠ ${esc(c.name || 'Cadáver')} <span style="color:#777; font-size:.75rem;">(${c.lootItems.length} objeto${c.lootItems.length === 1 ? '' : 's'})</span></span>
        <button type="button" class="btn-action clickable" style="padding:4px 10px;" data-loot="${esc(c.id)}" data-name="${esc(c.name || 'Cadáver')}">SAQUEAR</button></div>`).join('');
    ov.querySelector('#ground-panel-body').innerHTML =
      (items.length ? `<div style="font-weight:900; margin-top:4px;">EN EL SUELO</div>${itemRows}` : '') +
      (corpses.length ? `<div style="font-weight:900; margin-top:10px;">CADÁVERES</div>${corpseRows}` : '') +
      ((items.length + corpses.length) === 0 ? '<div class="italic text-muted">No queda nada por recoger.</div>' : '');
    ov.querySelectorAll('[data-pick]').forEach(b => b.onclick = () => {
      if (connToDM && connToDM.open) connToDM.send({ type: 'PLAYER_REQUEST_PICKUP', payload: { itemId: b.getAttribute('data-pick') } });
      b.disabled = true; b.innerText = '…';
    });
    ov.querySelectorAll('[data-loot]').forEach(b => b.onclick = () => promptLootCorpse(b.getAttribute('data-loot'), b.getAttribute('data-name')));
  }

  function openGroundPanel() {
    let ov = document.getElementById('ground-panel');
    if (ov) { ov.remove(); return; }
    ov = document.createElement('div');
    ov.id = 'ground-panel';
    ov.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.8); z-index:100020; display:flex; align-items:center; justify-content:center; padding:12px;';
    ov.innerHTML = `<div style="background:#fff; color:#000; border:3px solid #000; max-width:420px; width:100%; max-height:85vh; overflow:auto; padding:14px; font-family:var(--font-body, sans-serif);">
      <div style="display:flex; justify-content:space-between; align-items:center;"><h3 style="margin:0;">SUELO Y CADÁVERES</h3><button type="button" class="btn-delete" id="ground-panel-close">✕</button></div>
      <div style="font-size:.78rem; color:#555; margin:4px 0 8px;">El combate ha terminado: puedes recoger lo que quedó sin necesidad del tablero.</div>
      <div id="ground-panel-body"></div></div>`;
    document.body.appendChild(ov);
    ov.querySelector('#ground-panel-close').onclick = () => ov.remove();
    renderGroundPanel();
  }

  // ============================================================
  // COLA DE NARRACIONES PÚBLICAS (cada tirada se queda hasta que se acepta)
  // ============================================================
  const narrativeQueue = [];
  let narrativeBusy = false;
  const narrativeIdleWaiters = [];
  let dialogChain = Promise.resolve();

  function narrativeOverlayOpen() {
    const o = document.getElementById('dice-result-overlay');
    return !!o && o.style.display !== 'none' && getComputedStyle(o).display !== 'none';
  }

  function enqueueNarrative(item) {
    narrativeQueue.push(item);
    pumpNarrativeQueue();
  }

  function pumpNarrativeQueue() {
    if (narrativeBusy || narrativeOverlayOpen()) return;   // si hay una tirada propia abierta, se espera a que se cierre
    const item = narrativeQueue.shift();
    if (!item) {
      narrativeIdleWaiters.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } });
      return;
    }
    narrativeBusy = true;
    if (typeof renderIncomingDiceRoll === 'function') {
      renderIncomingDiceRoll(item.title, item.breakdown, item.finalResult, item.diceHtml);
    } else if (typeof showDialog === 'function') {
      showDialog(item.title, item.finalResult).then(() => advanceNarrativeQueue());
    }
  }

  // Lo llama closeDiceOverlay() (app.js) al aceptar/cerrar una tirada.
  function advanceNarrativeQueue() {
    const o = document.getElementById('dice-result-overlay');
    if (o) o.style.display = 'none';
    narrativeBusy = false;
    setTimeout(pumpNarrativeQueue, 120);
  }

  function whenNarrativeIdle(cb) {
    if (!narrativeBusy && narrativeQueue.length === 0 && !narrativeOverlayOpen()) cb();
    else narrativeIdleWaiters.push(cb);
  }

  // Diálogos modales en cadena y solo cuando no hay tiradas por leer (no se pisan ni se pierden).
  function queueDialog(title, msg) {
    if (typeof showDialog !== 'function') return;
    dialogChain = dialogChain.then(() => new Promise(resolve => {
      whenNarrativeIdle(() => { Promise.resolve(showDialog(title, msg)).then(resolve, resolve); });
    }));
  }

  // Red de seguridad: si algo cierra el overlay por otro camino, la cola no se queda colgada.
  setInterval(() => {
    if (narrativeBusy && !narrativeOverlayOpen()) narrativeBusy = false;
    if (!narrativeBusy && (narrativeQueue.length > 0 || narrativeIdleWaiters.length > 0)) pumpNarrativeQueue();
  }, 600);

  // ============================================================
  // CANCELAR EL TURNO YA CONFIRMADO + BLOQUEO DEL ATAQUE LIBRE
  // ============================================================
  function requestCancelConfirmedTurn() {
    if (connToDM && connToDM.open) connToDM.send({ type: 'PLAYER_CANCEL_TURN' });
  }

  function syncCancelButton() {
    const indicator = document.getElementById('combat-turn-indicator');
    if (!indicator) return;
    let btn = document.getElementById('btn-cancel-confirmed-turn');
    const show = combatActive && mySideHasInitiative && iHaveFinalizedTurn;
    if (!btn) {
      if (!show) return;
      btn = document.createElement('button');
      btn.id = 'btn-cancel-confirmed-turn';
      btn.type = 'button';
      btn.className = 'btn-action clickable';
      btn.style.cssText = 'margin-left:8px; padding:4px 10px; font-size:0.75rem; background:#b71c1c; color:#fff; border:2px solid #000;';
      btn.innerText = 'CANCELAR MI TURNO';
      btn.onclick = requestCancelConfirmedTurn;
      indicator.appendChild(btn);
    }
    btn.style.display = show ? 'inline-flex' : 'none';
  }

  // En combate P2P las acciones se declaran sobre el tablero: los comandos de ataque libre de la
  // ficha (pensados para la ficha aislada) quedan anulados mientras haya combate.
  function applyCombatLock() {
    if (!document.getElementById('p2p-combat-lock-style')) {
      const st = document.createElement('style');
      st.id = 'p2p-combat-lock-style';
      st.textContent = "body.p2p-combat-lock [onclick*=\"initRoll('attack'\"], body.p2p-combat-lock [onclick*=\"initRoll('backstab'\"], body.p2p-combat-lock [onclick*=\"initRoll('turn_undead'\"] { pointer-events:none !important; opacity:0.35; filter:grayscale(1); }";
      document.head.appendChild(st);
    }
    document.body.classList.toggle('p2p-combat-lock', !!combatActive && !!(connToDM && connToDM.open));
  }

  // Ataque por la espalda (ladrón) y Expulsar no muertos (clérigo): opciones propias del combate P2P.
  function ensureBackstabToggle(bar) {
    const cls = (document.getElementById('char-class') || {}).value || '';
    let wrap = document.getElementById('backstab-toggle-wrap');
    if (!/ladr/i.test(cls)) { if (wrap) wrap.style.display = 'none'; return; }
    if (!wrap) {
      wrap = document.createElement('label');
      wrap.id = 'backstab-toggle-wrap';
      wrap.style.cssText = 'display:flex; align-items:center; gap:6px; font-weight:bold; font-size:0.78rem; padding:4px 8px;';
      wrap.title = 'SRD (ladrón): contra un objetivo que no es consciente de tu presencia y atacándole por la espalda, +4 a impactar y daño doble. El árbitro decide si la situación lo permite.';
      wrap.innerHTML = '<input type="checkbox" id="backstab-toggle"> APUÑALAR por la espalda (+4, daño x2)';
      bar.insertBefore(wrap, bar.firstChild);
      wrap.querySelector('input').addEventListener('change', e => { if (e.target.checked) { const tu = document.getElementById('turn-undead-toggle'); if (tu) tu.checked = false; } });
    }
    wrap.style.display = 'flex';
  }

  // Expulsar no muertos (SRD, clérigo): habilidad de clase que usa la acción del asalto. Va en el
  // panel flotante junto a "apuñalar": al marcarla, FINALIZAR lanza la expulsión sin necesidad de objetivo.
  function ensureTurnUndeadToggle(bar) {
    const cls = (document.getElementById('char-class') || {}).value || '';
    let wrap = document.getElementById('turn-undead-toggle-wrap');
    if (!/cl[eé]rigo/i.test(cls)) { if (wrap) wrap.style.display = 'none'; return; }
    if (!wrap) {
      wrap = document.createElement('label');
      wrap.id = 'turn-undead-toggle-wrap';
      wrap.style.cssText = 'display:flex; align-items:center; gap:6px; font-weight:bold; font-size:0.78rem; padding:4px 8px;';
      wrap.title = 'SRD (clérigo): habilidad de clase, no un conjuro. Usa tu acción del asalto; el árbitro resuelve la tirada con tu tabla de Expulsar no muertos.';
      wrap.innerHTML = '<input type="checkbox" id="turn-undead-toggle"> EXPULSAR NO MUERTOS (acción)';
      bar.insertBefore(wrap, bar.firstChild);
      wrap.querySelector('input').addEventListener('change', e => {
        if (e.target.checked) {
          const bs = document.getElementById('backstab-toggle'); if (bs) bs.checked = false;
          mySelectedTargetId = null;
          renderTacticalView();
        }
      });
    }
    wrap.style.display = 'flex';
  }

  function ensureTurnUndeadOption(modal) {
    const cls = (document.getElementById('char-class') || {}).value || '';
    if (!/cl[eé]rigo/i.test(cls) && !/elfo|clerigo/i.test(cls)) return;
    if (!/cl[eé]rigo/i.test(cls)) return;
    if (modal.querySelector('#intent-turn-undead')) return;
    const ref = modal.querySelector('[onclick*="selectIntent("]');
    if (!ref || !ref.parentNode) return;
    const btn = ref.cloneNode(true);
    btn.id = 'intent-turn-undead';
    btn.removeAttribute('onclick');
    btn.onclick = () => selectIntent('turn_undead');
    btn.innerText = 'EXPULSAR NO MUERTOS';
    btn.title = 'Habilidad de clase del clérigo (no es un conjuro): usa tu acción del asalto.';
    ref.parentNode.appendChild(btn);
  }

  function handleCombatSideTurn(payload) {
    const isMySide = (payload.side === 'pcs');
    mySideHasInitiative = isMySide;

    if (isMySide) {
      iHaveFinalizedTurn = false;
    }
    // Antes esta función nunca disparaba el banner: el jugador jamás veía ningún aviso
    // de cambio de turno, solo se actualizaba el HUD por dentro sin que se notara.
    showTurnBanner(payload.side);
    openCombatViewport();
    updateCombatHUD();
    updateTacticalBottomBar();
  }

  function openCombatViewport() {
    const viewport = document.getElementById('combat-tactical-viewport');
    if (!viewport) return;
    viewport.style.display = 'flex';
    renderTacticalView();
    updateTacticalBottomBar();
  }

  function closeCombatViewport() {
    const viewport = document.getElementById('combat-tactical-viewport');
    if (viewport) viewport.style.display = 'none';
    updateTacticalBottomBar();
  }

  // ============================================================
  // COMBATE: SINCRONIZACIÓN DE ESTADO
  // ============================================================
  function handleSyncCombatState(payload) {
    combatActive = payload.active;
    if (payload.currentTurn !== undefined) mySideHasInitiative = (payload.currentTurn === 'pcs');
    if (payload.roundPhase === 'declaration' && combatActive) requestDeclaration();
    else if (payload.roundPhase && payload.roundPhase !== 'declaration') closeDeclarationModal();
    if (payload.gridCellSizePx) gridCellSizePx = payload.gridCellSizePx;
    if (payload.gridScaleFeet) gridScaleFeet = payload.gridScaleFeet;
    if (payload.gridSnippetUrl !== undefined) gridSnippetUrl = payload.gridSnippetUrl || '';
    if (payload.gridSnippetMeta !== undefined) gridSnippetMeta = payload.gridSnippetMeta;
    if (payload.tokens) combatTokens = payload.tokens;
    const meTok = combatTokens.find(t => t.peerId && t.peerId === myPeerId);
    if (meTok) {
      if (meTok.isDead && !iAmDead) applyOwnDeath(meTok.name);
      else if (!meTok.isDead && iAmDead && meTok.hp > 0) { const ov = document.getElementById('death-overlay'); if (ov) ov.remove(); onDeathUnlock(); }
    }

    if (combatActive) {
      openCombatViewport();
      renderTacticalView();
      updateCombatHUD();
    } else {
      closeCombatViewport();
    }
    refreshGroundButton();
    updateTacticalBottomBar();
  }

  function handleSpellInterrupted(payload) {
    const spellName = payload.spellName;
    document.querySelectorAll('.spell-row').forEach(row => {
      const nameInput = row.querySelector('.spell-name-input');
      if (nameInput && nameInput.value === spellName) {
        const cb = row.querySelector('input[type="checkbox"]');
        if (cb) cb.checked = true;
      }
    });
    if (typeof autoSave === 'function') autoSave();
    sendUpdate();
    if (typeof showDialog === 'function') showDialog('CONJURO INTERRUMPIDO', payload.msg || `Tu conjuro <b>${spellName}</b> ha sido interrumpido y desaparece de tu memoria.`);
  }

  function handleAttackResult(result) {
    const statusColor = result.success ? 'color:#1b5e20;' : 'color:#b71c1c;';
    const dialogHtml = `
      <div style="${statusColor} font-family:var(--font-heading); font-size:1.15rem; font-weight:bold; margin-bottom:8px;">
        ${result.success ? 'IMPACTO CONFIRMADO' : 'ATAQUE FALLIDO'}
      </div>
      <div>${result.msg}</div>
    `;
    setTimeout(() => {
      if (typeof showDialog === 'function') showDialog('RESOLUCIÓN DE ATAQUE', dialogHtml);
    }, 1400);
  }

  function handleCombatRoundResolution(payload) {
    if (payload.tokens) combatTokens = payload.tokens;
    renderTacticalView();

    // Reloj de asaltos: independiente del reloj de turnos de exploración (SYNC_TIME).
    // Se dispara una vez por cada asalto de combate resuelto por el DM.
    if (typeof activeEffects !== 'undefined' && Array.isArray(activeEffects)) {
      let expired = [];
      activeEffects.forEach(eff => {
        if (eff.unit === 'rounds' && eff.duration !== null && eff.duration !== undefined) {
          eff.duration -= 1;
          if (eff.duration <= 0) expired.push(eff.name);
        }
      });
      activeEffects = activeEffects.filter(eff => !(eff.unit === 'rounds' && eff.duration !== null && eff.duration !== undefined && eff.duration <= 0));

      if (expired.length > 0 && typeof showDialog === 'function') {
        showDialog('MAGIA EXTINTA', `Los siguientes efectos se han agotado:<br><br><b>${expired.join(', ')}</b>`);
      }
      if (typeof updateActiveEffectsUI === 'function') updateActiveEffectsUI();
      if (typeof calculateArmorClass === 'function') calculateArmorClass();
      if (typeof autoSave === 'function') autoSave();
    }

    if (payload.log && payload.log.length > 0) {
      const summaryHtml = payload.log.map(l => `• ${l}`).join('<br>');
      if (typeof showDialog === 'function') showDialog(`RESOLUCIÓN ASALTO ${payload.round || ''}`, summaryHtml);
    }
  }

  // ============================================================
  // RENDER DE LA VISTA TÁCTICA
  // ============================================================
  function renderTacticalView() {
    const board = document.getElementById('tactical-grid-board');
    const statusInfo = document.getElementById('tactical-status-info');
    if (!board) return;

    if (gridSnippetUrl) {
      board.style.backgroundImage = `url('${gridSnippetUrl}')`;
      board.style.backgroundSize = `100% 100%`;
      board.style.backgroundRepeat = `no-repeat`;
      board.style.backgroundColor = '';
    } else {
      // Nunca debe verse el mapa completo: si el DM aún no ha enviado un recorte,
      // se muestra un fondo neutro de espera en vez de cualquier imagen.
      // Sin mapa: rejilla clara con líneas finas (el DM dibuja la misma en su tablero).
      const bw = board.clientWidth || 1;
      const cropW = (gridSnippetMeta && gridSnippetMeta.cropWidth) ? gridSnippetMeta.cropWidth : 0;
      const cellPx = Math.max(12, (gridCellSizePx || 40) * (cropW ? (bw / cropW) : 1));
      const gl = 'rgba(0,0,0,0.28)';
      board.style.backgroundColor = '#ffffff';
      board.style.backgroundImage = `linear-gradient(${gl} 1px, transparent 1px), linear-gradient(90deg, ${gl} 1px, transparent 1px)`;
      board.style.backgroundSize = `${cellPx}px ${cellPx}px`;
      board.style.backgroundRepeat = 'repeat';
    }

    board.querySelectorAll('.tactical-token, .tactical-cell-reachable').forEach(el => el.remove());

    // Los tokens llegan en coordenadas de píxel del tablero del DM (tamaño real del
    // recorte, gridSnippetMeta.cropWidth/cropHeight). El tablero del jugador es una caja
    // de tamaño fijo, así que hay que escalar proporcionalmente o los tokens caen fuera
    // del área visible (y no se ven, "overflow:hidden" los recorta).
    const boardW = board.clientWidth || 1;
    const boardH = board.clientHeight || 1;
    let mapScaleX = 1, mapScaleY = 1;
    if (gridSnippetMeta && gridSnippetMeta.cropWidth && gridSnippetMeta.cropHeight) {
      mapScaleX = boardW / gridSnippetMeta.cropWidth;
      mapScaleY = boardH / gridSnippetMeta.cropHeight;
    }

    const myToken = combatTokens.find(t => t.peerId === myPeerId);

    if (myToken && mySideHasInitiative && !iHaveFinalizedTurn) {
      highlightReachableCells(myToken, mapScaleX, mapScaleY);
    }

    combatTokens.forEach(t => {
      const isMe = t.peerId === myPeerId;
      const isAlly = t.isPc && !isMe;

      const token = document.createElement('div');
      token.className = `tactical-token ${isMe ? 'token-self' : (isAlly ? 'token-ally' : 'token-enemy')}${t.isDead ? ' token-dead' : ''}${mySelectedTargetId === (t.peerId || t.id) ? ' token-target' : ''}`;
      token.style.width = (gridCellSizePx * 0.85 * mapScaleX) + 'px';
      token.style.height = (gridCellSizePx * 0.85 * mapScaleY) + 'px';
      token.style.left = (t.x * mapScaleX) + 'px';
      token.style.top = (t.y * mapScaleY) + 'px';
      token.innerText = t.isDead ? '💀' : (t.name || '').substring(0, 3).toUpperCase();
      token.title = `${t.name} (${t.hp}/${t.maxHp} PG)`;

      if (isMe) {
        token.onclick = (e) => { e.stopPropagation(); };
        token.onmousedown = (e) => startOwnTokenDrag(e);
        token.ontouchstart = (e) => startOwnTokenTouchDrag(e);
      } else if (!t.isPc && !t.isDead) {
        token.onclick = (e) => {
          e.stopPropagation();
          selectTarget(t.peerId || t.id);
        };
      } else if (t.isDead) {
        token.onclick = (e) => {
          e.stopPropagation();
          if (typeof PlayerNetwork.promptLootCorpse === 'function') PlayerNetwork.promptLootCorpse(t.id, t.name);
        };
      }

      board.appendChild(token);
    });

    if (statusInfo) {
      if (!gridSnippetUrl) {
        statusInfo.innerText = 'COMBATE ABSTRACTO — SIN MAPA';
        statusInfo.style.background = '#444';
      } else if (!mySideHasInitiative) {
        statusInfo.innerText = 'TURNO ENEMIGO — ESPERANDO...';
        statusInfo.style.background = '#b71c1c';
      } else if (iHaveFinalizedTurn) {
        statusInfo.innerText = 'TURNO ENVIADO — ESPERANDO A COMPAÑEROS...';
        statusInfo.style.background = '#555';
      } else if (mySelectedTargetId) {
        const target = combatTokens.find(t => (t.peerId || t.id) === mySelectedTargetId);
        statusInfo.innerText = `OBJETIVO: ${target ? target.name.toUpperCase() : '?'}`;
        statusInfo.style.background = '#0056b3';
      } else {
        statusInfo.innerText = 'TU TURNO — ELIGE OBJETIVO';
        statusInfo.style.background = '#1b5e20';
      }
    }
  }

  function highlightReachableCells(myToken, mapScaleX = 1, mapScaleY = 1) {
    const board = document.getElementById('tactical-grid-board');
    if (!board) return;

    const maxFeet = myToken.movementRemaining || 0;
    const maxCells = Math.max(0, Math.floor(maxFeet / gridScaleFeet));
    if (maxCells <= 0) return;

    const myCol = Math.floor(myToken.x / gridCellSizePx);
    const myRow = Math.floor(myToken.y / gridCellSizePx);

    for (let dc = -maxCells; dc <= maxCells; dc++) {
      for (let dr = -maxCells; dr <= maxCells; dr++) {
        if (dc === 0 && dr === 0) continue;
        if (Math.max(Math.abs(dc), Math.abs(dr)) > maxCells) continue;

        const col = myCol + dc;
        const row = myRow + dr;
        if (col < 0 || row < 0) continue;

        const cellX = col * gridCellSizePx;
        const cellY = row * gridCellSizePx;

        // Tampoco se puede ir a la casilla de un cadáver: tocarlo sirve para saquearlo.
        const occupied = combatTokens.some(t => t.x === cellX && t.y === cellY && (t.isDead || !t.isPc));
        if (occupied) continue;

        const cell = document.createElement('div');
        cell.className = 'tactical-cell-reachable';
        cell.style.width = (gridCellSizePx * mapScaleX) + 'px';
        cell.style.height = (gridCellSizePx * mapScaleY) + 'px';
        cell.style.left = (cellX * mapScaleX) + 'px';
        cell.style.top = (cellY * mapScaleY) + 'px';
        cell.onclick = (e) => {
          e.stopPropagation();
          onReachableCellClicked(cellX, cellY);
        };
        board.appendChild(cell);
      }
    }
  }

  function getOwnTokenBoardScale() {
    const board = document.getElementById('tactical-grid-board');
    if (!board || !gridSnippetMeta || !gridSnippetMeta.cropWidth || !gridSnippetMeta.cropHeight) return { board, sx: 1, sy: 1 };
    return {
      board,
      sx: (board.clientWidth || 1) / gridSnippetMeta.cropWidth,
      sy: (board.clientHeight || 1) / gridSnippetMeta.cropHeight
    };
  }

  function startOwnTokenDrag(e) {
    if (!mySideHasInitiative || iHaveFinalizedTurn || !combatActive) return;
    const me = combatTokens.find(t => t.peerId === myPeerId);
    if (!me || me.isDead) return;
    e.preventDefault();
    e.stopPropagation();
    draggingOwnToken = true;
    myPendingMoveX = null;
    myPendingMoveY = null;
    ownTokenDragStartX = e.clientX;
    ownTokenDragStartY = e.clientY;
    ownTokenOriginX = me.x;
    ownTokenOriginY = me.y;
    document.addEventListener('mousemove', onOwnTokenDrag);
    document.addEventListener('mouseup', stopOwnTokenDrag, { once: true });
  }

  function onOwnTokenDrag(e) {
    if (!draggingOwnToken) return;
    const me = combatTokens.find(t => t.peerId === myPeerId);
    const scale = getOwnTokenBoardScale();
    if (!me || !scale.board) return;
    const dx = (e.clientX - ownTokenDragStartX) / scale.sx;
    const dy = (e.clientY - ownTokenDragStartY) / scale.sy;
    const rawX = ownTokenOriginX + dx;
    const rawY = ownTokenOriginY + dy;
    const col = Math.max(0, Math.round(rawX / gridCellSizePx));
    const row = Math.max(0, Math.round(rawY / gridCellSizePx));
    const x = col * gridCellSizePx;
    const y = row * gridCellSizePx;
    const startCol = Math.round(ownTokenOriginX / gridCellSizePx);
    const startRow = Math.round(ownTokenOriginY / gridCellSizePx);
    const steps = Math.max(Math.abs(col - startCol), Math.abs(row - startRow));
    const maxCells = Math.max(0, Math.floor((me.movementRemaining || 0) / gridScaleFeet));
    if (steps > maxCells) return;
    myPendingMoveX = x;
    myPendingMoveY = y;
    const token = scale.board.querySelector('.token-self');
    if (token) {
      token.style.left = (x * scale.sx) + 'px';
      token.style.top = (y * scale.sy) + 'px';
    }
  }

  function stopOwnTokenDrag() {
    if (!draggingOwnToken) return;
    draggingOwnToken = false;
    document.removeEventListener('mousemove', onOwnTokenDrag);
    if (myPendingMoveX === null || myPendingMoveY === null) return;
    if (connToDM && connToDM.open) connToDM.send({ type: 'PLAYER_MOVE_TOKEN', payload: { x: myPendingMoveX, y: myPendingMoveY } });
    renderTacticalView();
  }

  function startOwnTokenTouchDrag(e) {
    if (!mySideHasInitiative || iHaveFinalizedTurn || !combatActive) return;
    const me = combatTokens.find(t => t.peerId === myPeerId);
    if (!me || me.isDead) return;
    e.preventDefault();
    e.stopPropagation();
    draggingOwnToken = true;
    myPendingMoveX = null;
    myPendingMoveY = null;
    const t = e.touches[0];
    ownTokenDragStartX = t.clientX;
    ownTokenDragStartY = t.clientY;
    ownTokenOriginX = me.x;
    ownTokenOriginY = me.y;
    document.addEventListener('touchmove', onOwnTokenTouchDrag, { passive: false });
    document.addEventListener('touchend', stopOwnTokenTouchDrag, { once: true });
  }

  function onOwnTokenTouchDrag(e) {
    if (!draggingOwnToken) return;
    e.preventDefault();
    const t = e.touches[0];
    onOwnTokenDrag({ clientX: t.clientX, clientY: t.clientY });
  }

  function stopOwnTokenTouchDrag() {
    draggingOwnToken = false;
    document.removeEventListener('touchmove', onOwnTokenTouchDrag);
    if (myPendingMoveX !== null && myPendingMoveY !== null && connToDM && connToDM.open) {
      connToDM.send({ type: 'PLAYER_MOVE_TOKEN', payload: { x: myPendingMoveX, y: myPendingMoveY } });
    }
    renderTacticalView();
  }

  function onReachableCellClicked(x, y) {
    myPendingMoveX = x;
    myPendingMoveY = y;

    const board = document.getElementById('tactical-grid-board');
    if (board) {
      const myTokenEl = board.querySelector('.token-self');
      if (myTokenEl) {
        myTokenEl.style.left = x + 'px';
        myTokenEl.style.top = y + 'px';
      }
    }

    if (connToDM && connToDM.open) {
      connToDM.send({
        type: 'PLAYER_MOVE_TOKEN',
        payload: { x, y }
      });
    }

    renderTacticalView();
  }

  async function selectTarget(targetId) {
    if (!mySideHasInitiative || iHaveFinalizedTurn) return;
    const tuSel = document.getElementById('turn-undead-toggle');
    if (tuSel && tuSel.checked) tuSel.checked = false;   // elegir un objetivo cancela la expulsión marcada
    if (myDeclaredType === 'turn_undead') {
      if (typeof showDialog === 'function') await showDialog('EXPULSAR NO MUERTOS', 'Has declarado <b>Expulsar no muertos</b>: no necesita objetivo. Pulsa ACEPTAR/FINALIZAR para usar tu acción.');
      return;
    }

    const target = combatTokens.find(t => (t.peerId || t.id) === targetId);
    const me = combatTokens.find(t => t.peerId === myPeerId);
    const cellFeet = gridScaleFeet || 10;
    const dx = me && target ? Math.abs((target.x || 0) - (me.x || 0)) / gridCellSizePx : 0;
    const dy = me && target ? Math.abs((target.y || 0) - (me.y || 0)) / gridCellSizePx : 0;
    const distanceFeet = Math.max(dx, dy) * cellFeet;
    // Cuerpo a cuerpo = casilla adyacente, el mismo criterio que usa el árbitro. Antes se exigía
    // <= 5 pies, y con casillas de 10' ni un enemigo pegado a ti contaba como cuerpo a cuerpo: la
    // ficha lo trataba como "a distancia" y decía que no tenías arma a distancia (aunque estuvieras
    // desarmado, que debería dar un ataque de 1d2) o solo ofrecía el hacha de mano como arrojadiza.
    const cellsApart = Math.max(dx, dy);
    const isClose = !me || !target || cellsApart <= 1.01;

    const missileSel = document.getElementById('missile-weapon-select');
    let missileOption = missileSel && missileSel.options[missileSel.selectedIndex];
    // OJO: el value de cada <option> es su índice, así que el primer arma a distancia tiene
    // value "0". Antes se usaba value !== '0' y un arco equipado en primer lugar se
    // tomaba por "sin arma". Se comprueba el dato real (daño) en su lugar.
    let missileActive = isUsableMissileOption(missileOption);
    mySelectedRangeInfo = { mod: 0, label: '' };

    // Si el objetivo está fuera de cuerpo a cuerpo, tocar el token basta: la ficha
    // intenta automáticamente el arma a distancia equipada (con munición y alcance del SRD).
    if (!isClose) {
      if (!(await checkMissileReadiness(missileOption))) return;
      const wn = (missileOption.text || '').split(' (')[0];
      const rangeInfo = getWeaponRangeModPlayer(wn, distanceFeet);
      if (rangeInfo.mod === null) {
        if (typeof showDialog === 'function') await showDialog('FUERA DE ALCANCE', `Tu ${wn} no llega tan lejos (${distanceFeet}'): el objetivo está más allá de su alcance largo.`);
        return;
      }
      mySelectedRangeInfo = rangeInfo;
      missileActive = true;
    } else {
      // A distancia solo es una opción válida a más de 5'. En cuerpo a cuerpo
      // se usa automáticamente el ataque CaC, aunque quedara seleccionado un arma a distancia.
      missileActive = false;
    }

    const weaponName = missileActive
      ? (missileOption.text || '').split(' (')[0]
      : getActiveWeaponName();
    const dmgFormula = missileActive
      ? (missileOption.getAttribute('data-dmg') || '1d6')
      : getActiveWeaponDmg();
    const ba = missileActive
      ? (parseInt(missileOption.getAttribute('data-bonus')) || 0)
      : getActiveAttackBonus();

    mySelectedTargetId = targetId;
    mySelectedAttackType = missileActive ? 'missile' : 'melee';

    if (connToDM && connToDM.open) {
      connToDM.send({
        type: 'PLAYER_CHOOSE_TARGET',
        payload: {
          targetId: targetId,
          attackType: missileActive ? 'missile' : 'melee',
          weaponName,
          dmgFormula,
          ba,
          rangeMod: missileActive ? mySelectedRangeInfo.mod : 0,
          rangeLabel: missileActive ? mySelectedRangeInfo.label : ''
        }
      });
    }

    renderTacticalView();
  }

  function getActiveWeaponName() {
    const meleeSel = document.getElementById('melee-weapon-select');
    const missileSel = document.getElementById('missile-weapon-select');
    const meleeOpt = meleeSel && meleeSel.options[meleeSel.selectedIndex];
    const missileOpt = missileSel && missileSel.options[missileSel.selectedIndex];
    if (meleeOpt && meleeOpt.text) return meleeOpt.text.split(' (')[0];
    if (missileOpt && missileOpt.text) return missileOpt.text.split(' (')[0];
    return 'Ataque';
  }

  function getActiveWeaponDmg() {
    const meleeSel = document.getElementById('melee-weapon-select');
    if (meleeSel && meleeSel.options[meleeSel.selectedIndex]) {
      return meleeSel.options[meleeSel.selectedIndex].getAttribute('data-dmg') || '1d6';
    }
    return '1d6';
  }

  function getActiveAttackBonus() {
    const meleeSel = document.getElementById('melee-weapon-select');
    if (meleeSel && meleeSel.options[meleeSel.selectedIndex]) {
      return parseInt(meleeSel.options[meleeSel.selectedIndex].getAttribute('data-bonus')) || 0;
    }
    return 0;
  }

  async function confirmFinalizeTacticalTurn() {
    if (!mySideHasInitiative) {
      if (typeof showDialog === 'function') showDialog('NO ES TU TURNO', 'Espera al turno de tu bando.');
      return;
    }

    iHaveFinalizedTurn = true;

    if (connToDM && connToDM.open) {
      // El DM necesita recibir la orden completa que ha seleccionado el jugador.
      // No existe un combatState local autoritativo en esta ficha: la planificación
      // se conserva con las variables de esta pantalla y se reenvía aquí.
      const charNameC = document.getElementById('char-name') ? document.getElementById('char-name').value.trim() : 'Aventurero';

      // Expulsar no muertos (SRD): habilidad de clase, no un conjuro. Usa la acción del clérigo y la
      // resuelve el árbitro en su sitio de la secuencia, con la tabla de la ficha.
      const tuBox = document.getElementById('turn-undead-toggle');
      if (myDeclaredType === 'turn_undead' || (tuBox && tuBox.checked)) {
        if (tuBox) tuBox.checked = false;
        const table = [];
        for (let i = 1; i <= 8; i++) table.push(typeof getVal === 'function' ? String(getVal('turn-' + i) || '') : '');
        connToDM.send({
          type: 'PLAYER_FINALIZED_TURN',
          payload: {
            charName: charNameC, x: myPendingMoveX, y: myPendingMoveY, targetId: null,
            type: 'turn_undead',
            clericLevel: (typeof getVal === 'function' ? parseInt(getVal('char-level')) : 1) || 1,
            turnTable: table, turnMod: 0
          }
        });
        updateCombatHUD();
        updateTacticalBottomBar();
        renderTacticalView();
        return;
      }

      const missileSel = document.getElementById('missile-weapon-select');
      const missileOption = missileSel && missileSel.options[missileSel.selectedIndex];
      // El tipo de ataque lo decidió al tocar el objetivo (cuerpo a cuerpo si estaba adyacente).
      const missileActive = mySelectedAttackType === 'missile' && isUsableMissileOption(missileOption);
      if (missileActive && !(await checkMissileReadiness(missileOption))) { iHaveFinalizedTurn = false; return; }
      const weaponName = missileActive
        ? (missileOption.text || '').split(' (')[0]
        : getActiveWeaponName();
      const dmgFormula = missileActive
        ? (missileOption.getAttribute('data-dmg') || '1d6')
        : getActiveWeaponDmg();
      const ba = missileActive
        ? (parseInt(missileOption.getAttribute('data-bonus')) || 0)
        : getActiveAttackBonus();
      const raw = missileActive ? missileOption.getAttribute('data-reqammo') : null;
      const rawT = missileActive ? missileOption.getAttribute('data-thrown') : null;
      const bsBox = document.getElementById('backstab-toggle');
      const payload = {
        charName: charNameC,
        x: myPendingMoveX,
        y: myPendingMoveY,
        targetId: mySelectedTargetId,
        type: myDeclaredType === 'spell' ? 'spell' : (missileActive ? 'missile' : 'melee'),
        weaponName,
        dmgFormula,
        ba,
        rangeMod: missileActive ? mySelectedRangeInfo.mod : 0,
        rangeLabel: missileActive ? mySelectedRangeInfo.label : '',
        // La munición / el arma arrojada se gasta cuando el árbitro resuelve el disparo
        // (mensaje MISSILE_FIRED), no al confirmar: así el turno aún se puede cancelar.
        reqAmmo: (raw && raw !== 'null') ? raw : null,
        thrownKey: (rawT && rawT !== 'null') ? rawT : null,
        backstab: !!(bsBox && bsBox.checked && !missileActive && myDeclaredType !== 'spell'),
        isSlowWeapon: !missileActive && isSlowWeaponPlayer(weaponName)
      };
      if (bsBox) bsBox.checked = false;
      connToDM.send({ type: 'PLAYER_FINALIZED_TURN', payload });
    }

    updateCombatHUD();
    updateTacticalBottomBar();
    renderTacticalView();
  }

  function cancelCurrentTacticalTurn() {
    if (!mySideHasInitiative || iHaveFinalizedTurn) return;

    if (myDeclaredType === 'spell') {
      mySelectedTargetId = null;
    } else {
      mySelectedTargetId = null;
      myPendingMoveX = null;
      myPendingMoveY = null;
    }

    if (connToDM && connToDM.open) {
      connToDM.send({ type: 'PLAYER_CANCEL_TURN' });
    }

    renderTacticalView();
    updateCombatHUD();
    updateTacticalBottomBar();
  }

  function updateCombatHUD() {
    const indicator = document.getElementById('combat-turn-indicator');
    if (!indicator) return;

    applyCombatLock();
    if (!combatActive) {
      indicator.style.display = 'none';
      syncCancelButton();
      return;
    }

    indicator.style.display = 'flex';

    const stateEl = document.getElementById('combat-turn-state');
    const detailEl = document.getElementById('combat-turn-detail');

    if (mySideHasInitiative) {
      if (iHaveFinalizedTurn) {
        stateEl.innerText = 'TURNO CONFIRMADO';
        stateEl.style.background = '#555';
        detailEl.innerText = 'Esperando a los demás aliados...';
      } else {
        stateEl.innerText = 'TU TURNO';
        stateEl.style.background = '#1b5e20';
        if (mySelectedTargetId) {
          const target = combatTokens.find(t => (t.peerId || t.id) === mySelectedTargetId);
          detailEl.innerText = `Objetivo: ${target ? target.name : '?'}`;
        } else {
          detailEl.innerText = 'Elige un objetivo en el tablero';
        }
      }
    } else {
      stateEl.innerText = 'TURNO ENEMIGO';
      stateEl.style.background = '#b71c1c';
      detailEl.innerText = 'El Árbitro está resolviendo...';
    }
    syncCancelButton();
  }

  // Oculta/muestra la barra inferior completa según el estado del turno.
  function updateTacticalBottomBar() {
    const bar = document.querySelector('#combat-tactical-viewport .tactical-bottom-bar');
    if (!bar) return;
    const shouldShow = combatActive && mySideHasInitiative && !iHaveFinalizedTurn;
    bar.style.display = shouldShow ? 'flex' : 'none';
    ensureBackstabToggle(bar);
    ensureTurnUndeadToggle(bar);
  }

  // ============================================================
  // PROMPT DE SAQUEO
  // ============================================================
  const LOOT_REACH_FEET = 10;   // el mismo alcance que comprueba el árbitro

  function promptLootCorpse(corpseId, corpseName) {
    if (!connToDM || !connToDM.open) return;
    const tok = combatTokens.find(t => t.id === corpseId);

    // El alcance se comprueba ANTES de abrir el saqueo (con tu posición ya planeada, si te mueves).
    const meTok = combatTokens.find(t => t.peerId && t.peerId === myPeerId);
    if (combatActive && meTok && tok) {
      const mx = (myPendingMoveX !== null && myPendingMoveX !== undefined) ? myPendingMoveX : meTok.x;
      const my = (myPendingMoveY !== null && myPendingMoveY !== undefined) ? myPendingMoveY : meTok.y;
      const feet = Math.round((Math.hypot(mx - tok.x, my - tok.y) / (gridCellSizePx || 40)) * (gridScaleFeet || 10));
      if (feet > LOOT_REACH_FEET) {
        if (typeof showDialog === 'function') showDialog('DEMASIADO LEJOS', `Estás a ${feet}' de <b>${corpseName}</b>. Para saquearlo tienes que estar a ${LOOT_REACH_FEET}' o menos: acércate primero.`);
        return;
      }
    }
    const items = (tok && Array.isArray(tok.lootItems))
      ? tok.lootItems.map(i => (typeof i === 'string' ? i : (i && i.name) || '')).filter(Boolean)
      : [];

    const send = (itemName, list) => {
      connToDM.send({ type: 'PLAYER_LOOT_CORPSE', payload: { corpseId: corpseId, deadId: corpseId, itemName, items: list } });
    };

    // Sin lista de objetos conocida: se pregunta como antes y el árbitro resuelve.
    if (items.length === 0) {
      if (typeof showDialog === 'function') {
        showDialog('SAQUEAR CADÁVER', `¿Quieres registrar el cuerpo de <b>${corpseName}</b>?`, true).then(ok => { if (ok) send('ALL', null); });
      }
      return;
    }

    const old = document.getElementById('loot-choice-overlay');
    if (old) old.remove();
    const ov = document.createElement('div');
    ov.id = 'loot-choice-overlay';
    ov.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.85); z-index:100030; display:flex; align-items:center; justify-content:center; padding:12px;';
    const rows = items.map((n, i) => `<label style="display:flex; align-items:center; gap:8px; padding:6px 4px; border-bottom:1px solid #ddd; cursor:pointer;"><input type="checkbox" class="loot-pick" data-name="${n.replace(/"/g, '&quot;')}" checked> <span>${n}</span></label>`).join('');
    ov.innerHTML = `
      <div style="background:#fff; color:#000; border:3px solid #000; max-width:380px; width:100%; max-height:85vh; overflow:auto; padding:16px; font-family:var(--font-body, sans-serif);">
        <h3 style="margin:0 0 4px 0;">SAQUEAR A ${corpseName.toUpperCase()}</h3>
        <div style="font-size:0.8rem; color:#555; margin-bottom:8px;">Marca lo que te llevas. Lo demás se queda en el cuerpo.</div>
        <div>${rows}</div>
        <div style="display:flex; flex-direction:column; gap:6px; margin-top:12px;">
          <button type="button" id="loot-take-sel" class="btn-action clickable" style="padding:8px; background:#1b5e20; color:#fff;">COGER LO SELECCIONADO</button>
          <button type="button" id="loot-take-all" class="btn-action clickable" style="padding:8px; background:#000; color:#fff;">COGER TODO</button>
          <button type="button" id="loot-leave-all" class="btn-action clickable" style="padding:8px; background:#b71c1c; color:#fff;">DEJAR TODO</button>
          <button type="button" id="loot-cancel" class="btn-action clickable" style="padding:6px;">CANCELAR</button>
        </div>
      </div>`;
    document.body.appendChild(ov);
    const close = () => ov.remove();
    ov.querySelector('#loot-cancel').onclick = close;
    ov.querySelector('#loot-take-all').onclick = () => { close(); send('ALL', items); };
    ov.querySelector('#loot-leave-all').onclick = () => { close(); send('NONE', []); };
    ov.querySelector('#loot-take-sel').onclick = () => {
      const picked = Array.from(ov.querySelectorAll('.loot-pick')).filter(c => c.checked).map(c => c.getAttribute('data-name'));
      close();
      if (picked.length === 0) send('NONE', []);
      else send('SEL:' + picked.join('|'), picked);
    };
  }

  // ============================================================
  // SUEÑO Y DESCANSO
  // ============================================================
  function declareSleep(hours) {
    const turns = Math.round((hours * 60) / 10);
    if (turns <= 0) return;
    isAsleep = true;
    sleepTurnsLeft = turns;
    updateSleepOverlay();
    if (connToDM && connToDM.open) {
      connToDM.send({ type: 'PLAYER_SLEEP_START', payload: { turns: turns } });
    }
    sendUpdate();
  }

  function updateSleepOverlay() {
    let overlay = document.getElementById('sleep-lock-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'sleep-lock-overlay';
      overlay.style.cssText = 'position:fixed; top:0; left:0; right:0; bottom:0; background:rgba(0,0,0,0.85); z-index:100004; display:none; flex-direction:column; align-items:center; justify-content:center; color:#fff; text-align:center; padding:20px;';
      overlay.innerHTML = `
        <div style="background:#111; border:3px solid #fff; padding:25px; max-width:340px;">
          <h2 style="color:#fff; font-size:1.4rem; margin-bottom:8px;">PERSONAJE EN REPOSO</h2>
          <p style="font-style:italic; font-size:0.9rem; margin-bottom:15px;">Tu personaje está descansando mientras los demás exploran.</p>
          <div style="font-family:var(--font-heading); font-size:1.8rem; font-weight:bold; margin-bottom:15px;" id="sleep-turns-counter">Turnos restantes: 0</div>
          <button type="button" class="btn-action clickable" style="background:#fff; color:#000;" onclick="PlayerNetwork.forceWakeUp()">Despertar Forzosamente</button>
        </div>
      `;
      document.body.appendChild(overlay);
    }

    if (isAsleep && sleepTurnsLeft > 0) {
      document.getElementById('sleep-turns-counter').innerText = `Turnos restantes: ${sleepTurnsLeft}`;
      overlay.style.display = 'flex';
    } else {
      overlay.style.display = 'none';
    }
  }

  function forceWakeUp() {
    isAsleep = false;
    sleepTurnsLeft = 0;
    updateSleepOverlay();
    sendUpdate();
    if (typeof showDialog === 'function') showDialog('DESPERTAR FORZOSO', 'Has interrumpido tu descanso antes de tiempo.');
  }

  function flashHourglassButton(isFlashing) {
    const btn = document.getElementById('fab-hourglass');
    if (!btn) return;
    if (isFlashing) btn.classList.add('fab-flashing');
    else btn.classList.remove('fab-flashing');
  }

  function requestTimeAdvance(action) {
    if (connToDM && connToDM.open) {
      flashHourglassButton(true);
      connToDM.send({ type: 'VOTE_TIME', payload: { action: action } });
    }
  }

  // ============================================================
  // SESSION PAUSE / RESUME
  // ============================================================
  function showSessionPauseOverlay(reasonText) {
    isPausedByDM = true;
    let overlay = document.getElementById('session-pause-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'session-pause-overlay';
      overlay.style.cssText = 'position:fixed; top:0; left:0; right:0; bottom:0; background:rgba(0,0,0,0.88); z-index:100010; display:flex; flex-direction:column; align-items:center; justify-content:center; color:#fff; text-align:center; padding:20px;';
      overlay.innerHTML = `
        <div style="background:#111; border:3px solid #b71c1c; padding:25px; max-width:360px;">
          <h2 style="color:#fff; font-size:1.4rem; margin-bottom:8px;">MESA EN PAUSA</h2>
          <p id="session-pause-reason" style="font-style:italic; font-size:0.9rem; margin-bottom:15px; color:#ffcdd2;">Esperando...</p>
          <div style="font-size:0.75rem;">Las acciones continuarán cuando el Árbitro reanude la sesión.</div>
        </div>
      `;
      document.body.appendChild(overlay);
    }
    document.getElementById('session-pause-reason').innerText = reasonText || "Sesión en pausa por el Árbitro.";
    overlay.style.display = 'flex';
  }

  function removeSessionPauseOverlay() {
    isPausedByDM = false;
    const overlay = document.getElementById('session-pause-overlay');
    if (overlay) overlay.style.display = 'none';
  }

  // ============================================================
  // TIEMPO MAESTRO
  // ============================================================
  function applyMasterTimeSync(timeData) {
    flashHourglassButton(false);
    const dayInput = document.getElementById('time-day');
    const clockInput = document.getElementById('time-clock');
    if (dayInput) dayInput.value = timeData.day;
    if (clockInput) {
      const hh = String(timeData.hour).padStart(2, '0');
      const mm = String(timeData.minute).padStart(2, '0');
      clockInput.value = `${hh}:${mm}`;
    }

    const turnsPassed = timeData.turnsPassed || 1;

    if (typeof trackerData !== 'undefined') {
      trackerData.fatigue = timeData.fatigue;
      trackerData.torchActive = timeData.torchActive;
      trackerData.torchTurns = timeData.torchTurns;
      trackerData.lanternActive = timeData.lanternActive;
      trackerData.lanternTurns = timeData.lanternTurns;
    }

    if (typeof activeEffects !== 'undefined' && Array.isArray(activeEffects)) {
      let expired = [];
      activeEffects.forEach(eff => {
        // Los efectos en asaltos/rondas no usan este reloj (ver handleCombatRoundResolution).
        if (eff.unit !== 'rounds' && eff.duration !== null && eff.duration !== undefined) {
          eff.duration -= turnsPassed;
          if (eff.duration <= 0) expired.push(eff.name);
        }
      });
      activeEffects = activeEffects.filter(eff => eff.unit === 'rounds' || eff.duration === null || eff.duration === undefined || eff.duration > 0);

      if (expired.length > 0 && typeof showDialog === 'function') {
        showDialog('MAGIA EXTINTA', `Los siguientes efectos se han agotado:<br><br><b>${expired.join(', ')}</b>`);
      }

      if (typeof updateActiveEffectsUI === 'function') updateActiveEffectsUI();
      if (typeof calculateArmorClass === 'function') calculateArmorClass();
    }

    if (typeof updateTimeUI === 'function') updateTimeUI();
    if (typeof autoSave === 'function') autoSave();

    if (typeof renderTurnAlertModal === 'function' && timeData.alerts && timeData.alerts.length > 0) {
      renderTurnAlertModal(timeData.alerts);
    }
    sendUpdate();
  }

  function applyMasterLongRest(timeData) {
    applyMasterTimeSync(timeData);
    if (typeof alterHP === 'function') {
      alterHP(Math.floor(Math.random() * 3) + 1);
    }
    document.querySelectorAll('.spell-row input[type="checkbox"]').forEach(cb => cb.checked = false);
    if (typeof showDialog === 'function') showDialog('DESCANSO LARGO (8 HORAS)', 'El grupo ha completado un Descanso Largo.');
    if (typeof autoSave === 'function') autoSave();
    sendUpdate();
  }

  // ============================================================
  // RESTAURACIÓN AUTORITATIVA
  // ============================================================
  function applyAuthoritativeRestore(snapshot) {
    if (!snapshot) return;
    suppressManualSyncUntil = Date.now() + 600;
    if (snapshot.hp !== undefined && typeof setVal === 'function') setVal('hp-current', snapshot.hp);
    if (snapshot.level !== undefined && typeof setVal === 'function') setVal('char-level', snapshot.level);

    if (snapshot.coins && typeof snapshot.coins === 'object') {
      for (let c in snapshot.coins) setVal('coin-' + c, snapshot.coins[c]);
    }

    if (snapshot.inventory && Array.isArray(snapshot.inventory)) {
      const list = document.getElementById('equipment-items-list');
      if (list) {
        list.innerHTML = '';
        snapshot.inventory.forEach(item => {
          if (typeof addEquipmentRow === 'function') addEquipmentRow(item.n, item.w || 0, false, item.eq !== undefined ? item.eq : true);
        });
      }
    }

    if (snapshot.effects && Array.isArray(snapshot.effects)) {
      window.activeEffects = snapshot.effects;
      if (typeof updateActiveEffectsUI === 'function') updateActiveEffectsUI();
    }

    if (typeof runAutoCalculations === 'function') runAutoCalculations(false);
    if (typeof calculateEncumbrance === 'function') calculateEncumbrance();
    if (typeof autoSave === 'function') autoSave();
    if (typeof showDialog === 'function') showDialog('FICHA RESTAURADA', 'Tu ficha ha sido sincronizada con la mesa.');
  }

  // ============================================================
  // HANDOUT / PLANO
  // ============================================================
  function displayHandoutOverlay(title, imageUrl) {
    let overlay = document.getElementById('handout-display-overlay');
    if (!overlay) {
      overlay = document.createElement('div');
      overlay.id = 'handout-display-overlay';
      overlay.style.cssText = 'position:fixed; top:0; left:0; right:0; bottom:0; background:rgba(0,0,0,0.92); z-index:100005; display:flex; flex-direction:column; align-items:center; justify-content:center; padding:15px;';
      overlay.innerHTML = `
        <div style="background:#fff; border:3px solid #000; padding:12px; max-width:92vw; max-height:90vh; display:flex; flex-direction:column; align-items:center;">
          <div class="flex justify-between align-center" style="width:100%; border-bottom:2px solid #000; padding-bottom:5px; margin-bottom:8px;">
            <span id="handout-modal-title" style="font-family:var(--font-heading); font-size:1.15rem; font-weight:bold;">ILUSTRACIÓN</span>
            <button type="button" class="btn-action clickable" style="background:#880000; color:#fff; padding:2px 8px;" onclick="PlayerNetwork.hideHandoutOverlay()">✕</button>
          </div>
          <img id="handout-modal-img" src="" alt="Handout" style="max-width:100%; max-height:75vh; object-fit:contain; border:1px solid #ccc;">
        </div>
      `;
      document.body.appendChild(overlay);
    }
    document.getElementById('handout-modal-title').innerText = title || "ILUSTRACIÓN";
    document.getElementById('handout-modal-img').src = imageUrl;
    overlay.style.display = 'flex';
  }

  function hideHandoutOverlay() {
    const overlay = document.getElementById('handout-display-overlay');
    if (overlay) overlay.style.display = 'none';
  }

  // ============================================================
  // TRANSFERENCIAS
  // ============================================================
  function openTransferModal() {
    if (!connToDM || !connToDM.open) {
      alert("Debes estar conectado a la mesa para transferir.");
      return;
    }
    const availablePeers = peersList.filter(p => p.peerId !== myPeerId);
    if (availablePeers.length === 0) {
      alert("No hay otros compañeros conectados.");
      return;
    }
    renderTransferTypeSelection(availablePeers);
    document.getElementById('transfer-modal').style.display = 'flex';
  }

  function renderTransferTypeSelection(availablePeers) {
    const body = document.getElementById('transfer-modal-body');
    body.innerHTML = `
      <p class="italic text-muted" style="margin:0 0 8px 0; font-size:0.85rem;">¿Qué deseas transferir?</p>
      <div class="flex gap-5">
        <button type="button" class="btn-action clickable flex-1" style="background:#000; color:#fff; padding:10px;" onclick="PlayerNetwork.showInventoryTransferView()">OBJETO</button>
        <button type="button" class="btn-action clickable flex-1" style="background:#b8860b; color:#fff; padding:10px;" onclick="PlayerNetwork.showCoinsTransferView()">MONEDAS</button>
      </div>
    `;
  }

  function showInventoryTransferView() {
    const body = document.getElementById('transfer-modal-body');
    const availablePeers = peersList.filter(p => p.peerId !== myPeerId);
    const items = [];
    document.querySelectorAll('#equipment-items-list .item-row').forEach(row => {
      const textInput = row.querySelector('input[type="text"]');
      const numInput = row.querySelector('input[type="number"]');
      if (textInput && textInput.value.trim() !== '') {
        items.push({ name: textInput.value.trim(), weight: parseInt(numInput ? numInput.value : 0) || 0 });
      }
    });

    if (items.length === 0) {
      body.innerHTML = `<p class="italic text-muted">No tienes objetos.</p><button type="button" class="btn-action clickable" onclick="PlayerNetwork.openTransferModal()">Volver</button>`;
      return;
    }

    const itemsOptions = items.map((it, idx) => `<option value="${idx}">${it.name} (${it.weight} mo)</option>`).join('');
    const peersOptions = availablePeers.map(p => `<option value="${p.peerId}">${p.name} (${p.charClass})</option>`).join('');

    body.innerHTML = `
      <div class="flex-col gap-4">
        <span class="bold" style="font-size:0.8rem;">OBJETO:</span>
        <select id="transfer-item-select" class="dm-select" style="min-height:34px;">${itemsOptions}</select>
      </div>
      <div class="flex-col gap-4 mt-5">
        <span class="bold" style="font-size:0.8rem;">DESTINATARIO:</span>
        <select id="transfer-peer-select" class="dm-select" style="min-height:34px;">${peersOptions}</select>
      </div>
      <div class="flex gap-5 mt-10">
        <button type="button" class="btn-action clickable flex-1" onclick="PlayerNetwork.openTransferModal()">Volver</button>
        <button type="button" class="btn-action clickable flex-1" style="background:#000; color:#fff;" onclick="PlayerNetwork.executeItemTransfer()">TRANSFERIR</button>
      </div>
    `;
  }

  function executeItemTransfer() {
    const itemSel = document.getElementById('transfer-item-select');
    const peerSel = document.getElementById('transfer-peer-select');
    if (!itemSel || !peerSel) return;

    const items = [];
    document.querySelectorAll('#equipment-items-list .item-row').forEach(row => {
      const textInput = row.querySelector('input[type="text"]');
      const numInput = row.querySelector('input[type="number"]');
      if (textInput && textInput.value.trim() !== '') {
        items.push({ name: textInput.value.trim(), weight: parseInt(numInput ? numInput.value : 0) || 0 });
      }
    });

    const chosenItem = items[parseInt(itemSel.value)];
    const targetPeerId = peerSel.value;
    const targetPeer = peersList.find(p => p.peerId === targetPeerId);
    if (!chosenItem || !targetPeer) return;

    removeEquipmentItemByName(chosenItem.name);

    connToDM.send({
      type: 'TRANSFER_ITEM',
      payload: { targetPeerId: targetPeer.peerId, itemName: chosenItem.name, weight: chosenItem.weight }
    });

    sendUpdate();
    document.getElementById('transfer-modal').style.display = 'none';
    if (typeof showDialog === 'function') showDialog('OBJETO ENTREGADO', `Has transferido <b>${chosenItem.name}</b> a <b>${targetPeer.name}</b>.`);
  }

  function showCoinsTransferView() {
    const body = document.getElementById('transfer-modal-body');
    const availablePeers = peersList.filter(p => p.peerId !== myPeerId);
    const peersOptions = availablePeers.map(p => `<option value="${p.peerId}">${p.name} (${p.charClass})</option>`).join('');

    body.innerHTML = `
      <div class="flex-col gap-4">
        <span class="bold" style="font-size:0.8rem;">TIPO:</span>
        <select id="transfer-coin-type" class="dm-select" style="min-height:34px;">
          <option value="mo">Oro (mo) - Tienes: ${getNum('coin-mo')}</option>
          <option value="mp">Platino (mp) - Tienes: ${getNum('coin-mp')}</option>
          <option value="me">Electro (me) - Tienes: ${getNum('coin-me')}</option>
          <option value="ml">Plata (ml) - Tienes: ${getNum('coin-ml')}</option>
          <option value="mc">Cobre (mc) - Tienes: ${getNum('coin-mc')}</option>
        </select>
      </div>
      <div class="flex-col gap-4 mt-5">
        <span class="bold" style="font-size:0.8rem;">CANTIDAD:</span>
        <input type="number" id="transfer-coin-amount" class="dm-input" value="10" min="1" style="text-align:center;">
      </div>
      <div class="flex-col gap-4 mt-5">
        <span class="bold" style="font-size:0.8rem;">DESTINATARIO:</span>
        <select id="transfer-coin-peer" class="dm-select" style="min-height:34px;">${peersOptions}</select>
      </div>
      <div class="flex gap-5 mt-10">
        <button type="button" class="btn-action clickable flex-1" onclick="PlayerNetwork.openTransferModal()">Volver</button>
        <button type="button" class="btn-action clickable flex-1" style="background:#b8860b; color:#fff;" onclick="PlayerNetwork.executeCoinTransfer()">TRANSFERIR</button>
      </div>
    `;
  }

  function executeCoinTransfer() {
    const typeSel = document.getElementById('transfer-coin-type');
    const amtInp = document.getElementById('transfer-coin-amount');
    const peerSel = document.getElementById('transfer-coin-peer');
    if (!typeSel || !amtInp || !peerSel) return;

    const coinType = typeSel.value;
    const amount = parseInt(amtInp.value);
    const targetPeerId = peerSel.value;
    const targetPeer = peersList.find(p => p.peerId === targetPeerId);
    const currentCoins = getNum('coin-' + coinType);

    if (isNaN(amount) || amount <= 0 || amount > currentCoins) {
      alert("Cantidad no válida.");
      return;
    }

    setVal('coin-' + coinType, currentCoins - amount);
    if (typeof calculateEncumbrance === 'function') calculateEncumbrance();
    if (typeof autoSave === 'function') autoSave();

    connToDM.send({
      type: 'TRANSFER_COINS',
      payload: { targetPeerId: targetPeer.peerId, coinType: coinType, amount: amount }
    });

    sendUpdate();
    document.getElementById('transfer-modal').style.display = 'none';
    if (typeof showDialog === 'function') showDialog('MONEDAS ENTREGADAS', `Has transferido <b>${amount} ${coinType}</b> a <b>${targetPeer.name}</b>.`);
  }

  // ============================================================
  // CONJUROS DIRIGIDOS
  // ============================================================
  function castTargetedSpell(spellName, hpHeal, effectData, targetPeerId) {
    if (!connToDM || !connToDM.open) return;

    if (targetPeerId) {
      const targetPeer = peersList.find(p => p.peerId === targetPeerId);
      const targetIsPlayer = !!targetPeer;
      connToDM.send({
        type: 'CAST_TARGETED_SPELL',
        payload: { targetPeerId, targetIsPlayer, spellName, hpHeal, effectData }
      });
      sendUpdate();
      return;
    }
  }

  function applySpellToSelf(spellName, hpHeal, effectData) {
    if (hpHeal > 0 && typeof alterHP === 'function') alterHP(hpHeal);
    if (effectData && typeof activeEffects !== 'undefined') {
      activeEffects.push(effectData);
      if (typeof updateActiveEffectsUI === 'function') updateActiveEffectsUI();
      if (typeof calculateArmorClass === 'function') calculateArmorClass();
    }
    if (typeof autoSave === 'function') autoSave();
    sendUpdate();
    if (typeof showDialog === 'function') showDialog('CONJURO APLICADO', `Has aplicado <b>${spellName}</b> sobre ti mismo.`);
  }

  function sendBlindRoll(rollName, result, targetVal, isSuccess) {
    if (!connToDM || !connToDM.open) return;
    connToDM.send({
      type: 'BLIND_ROLL',
      payload: {
        charName: document.getElementById('char-name') ? document.getElementById('char-name').value : 'Jugador',
        rollName, result, target: targetVal,
        outcome: isSuccess ? 'ÉXITO' : 'FALLO'
      }
    });
  }

  function removeEquipmentItemByName(itemName) {
    let found = false;
    document.querySelectorAll('#equipment-items-list .item-row').forEach(row => {
      if (found) return;
      const textInput = row.querySelector('input[type="text"]');
      if (textInput && textInput.value.trim().toLowerCase().includes(itemName.toLowerCase())) {
        row.remove();
        found = true;
      }
    });
    if (found) {
      if (typeof updateInventoryDerived === 'function') updateInventoryDerived();
      if (typeof autoSave === 'function') autoSave();
      sendUpdate();
    }
  }

  // ============================================================
  // ENVÍO DE ESTADO AL DM
  // ============================================================
  function sendUpdate(origin) {
    if (!connToDM || !connToDM.open) return;
    origin = origin || 'system';
    if (origin === 'manual' && Date.now() < suppressManualSyncUntil) return;

    const name = document.getElementById('char-name') ? document.getElementById('char-name').value : 'Desconocido';
    const classEl = document.getElementById('char-class');
    const charClass = classEl ? classEl.options[classEl.selectedIndex].text.split(' (')[0] : 'Clase';
    const levelEl = document.getElementById('char-level');
    const level = levelEl ? parseInt(levelEl.value) || 1 : 1;
    const hp = document.getElementById('hp-current') ? document.getElementById('hp-current').value : 0;
    const hpMax = document.getElementById('hp-max') ? document.getElementById('hp-max').value : 0;
    const ac = document.getElementById('combat-ac') ? document.getElementById('combat-ac').value : 10;

    const m = document.getElementById('save-m') ? document.getElementById('save-m').value : '?';
    const v = document.getElementById('save-v') ? document.getElementById('save-v').value : '?';
    const p = document.getElementById('save-p') ? document.getElementById('save-p').value : '?';
    const a = document.getElementById('save-a') ? document.getElementById('save-a').value : '?';
    const h = document.getElementById('save-h') ? document.getElementById('save-h').value : '?';

    const fatigue = (typeof trackerData !== 'undefined') ? trackerData.fatigue : 0;
    const torchActive = (typeof trackerData !== 'undefined') ? trackerData.torchActive : false;
    const torchTurns = (typeof trackerData !== 'undefined') ? trackerData.torchTurns : 0;
    const lanternActive = (typeof trackerData !== 'undefined') ? trackerData.lanternActive : false;
    const lanternTurns = (typeof trackerData !== 'undefined') ? trackerData.lanternTurns : 0;

    const weightText = document.getElementById('total-weight-display') ? document.getElementById('total-weight-display').innerText : '0 mo';

    const inventory = [];
    document.querySelectorAll('#equipment-items-list .item-row').forEach(row => {
      const textInput = row.querySelector('input[type="text"]');
      const numInput = row.querySelector('input[type="number"]');
      const equipCb = row.querySelector('.item-equip-cb');
      if (textInput && textInput.value.trim() !== '') {
        inventory.push({
          n: textInput.value.trim(),
          w: numInput ? parseInt(numInput.value) || 0 : 0,
          eq: equipCb ? equipCb.checked : true
        });
      }
    });

    const coins = {
      mo: typeof getNum === 'function' ? getNum('coin-mo') : 0,
      mp: typeof getNum === 'function' ? getNum('coin-mp') : 0,
      me: typeof getNum === 'function' ? getNum('coin-me') : 0,
      ml: typeof getNum === 'function' ? getNum('coin-ml') : 0,
      mc: typeof getNum === 'function' ? getNum('coin-mc') : 0
    };

    const spellsData = {};
    for (let l = 1; l <= 6; l++) {
      ['arcane', 'divine'].forEach(t => {
        const list = document.getElementById(`${t}-list-${l}`);
        if (list) {
          spellsData[`${t}-${l}`] = [];
          list.querySelectorAll('.spell-row').forEach(r => {
            const cb = r.querySelector('input[type="checkbox"]');
            const nameInput = r.querySelector('.spell-name-input');
            spellsData[`${t}-${l}`].push({
              n: nameInput ? nameInput.value : (r.getAttribute('data-dbname') || 'Conjuro'),
              p: cb ? cb.checked : false,
              rev: (r.getAttribute('data-rev') === 'true')
            });
          });
        }
      });
    }

    const effectsData = (typeof activeEffects !== 'undefined') ? activeEffects : [];

    // Mod. DES para iniciativa (lo consume el DM si activa la opción).
    let initDexMod = 0;
    const desVal = (typeof getEffectiveStat === 'function') ? getEffectiveStat('des') : 10;
    if (typeof OSE !== 'undefined' && OSE.gM) initDexMod = OSE.gM(desVal);

    connToDM.send({
      type: 'PLAYER_UPDATE',
      payload: {
        name, class: charClass, level, hp, hpMax, ac,
        saves: `M${m} V${v} P${p} A${a} H${h}`,
        cha: (typeof getEffectiveStat === 'function') ? getEffectiveStat('car') : 10,
        fatigue, torchActive, torchTurns, lanternActive, lanternTurns,
        weight: weightText, inventory, coins, spells: spellsData,
        effects: effectsData,
        isAsleep, sleepTurnsLeft,
        changeOrigin: origin,
        initDexMod: initDexMod,
        // Bono de escudo actualmente empuñado (0 si no lleva escudo o no lo tiene
        // marcado). Antes esto no viajaba al DM, así que la Retirada no podía
        // ignorarlo como pide el SRD.
        shieldBonus: (document.getElementById('check-shield') && document.getElementById('check-shield').checked && typeof lastDetectedShieldBonus !== 'undefined') ? lastDetectedShieldBonus : 0
      }
    });
  }

  // ============================================================
  // OBSERVADORES DE SINCRONIZACIÓN
  // ============================================================
  function setupAutoSyncObservers() {
    // Solo una interacción real del usuario se considera una edición manual.
    // Los cambios programáticos de combate/sincronización siguen usando sendUpdate()
    // sin origen y, por tanto, jamás generan una solicitud al Árbitro.
    document.addEventListener('input', () => { setTimeout(() => sendUpdate('manual'), 50); });
    document.addEventListener('change', () => { setTimeout(() => sendUpdate('manual'), 50); });

    const resultPanel = document.getElementById('dice-result-panel');
    if (resultPanel) {
      const observer = new MutationObserver(() => {
        // Si este panel se ha llenado con una tirada RECIBIDA (narración del árbitro o
        // tirada de otro jugador, ver renderIncomingDiceRoll en app.js), no es una
        // tirada propia: no se reenvía. Antes esto no se distinguía y cualquier cosa
        // mostrada en el panel (propia o ajena) se reenviaba al DM como si la hubiera
        // tirado este jugador, con su nombre pegado encima — así es como el árbitro
        // acababa viendo en su propia pantalla su propio aviso de iniciativa, con el
        // texto pensado solo para los jugadores y el nombre de quien lo recibió.
        if (resultPanel.dataset.incomingRoll === '1') {
          delete resultPanel.dataset.incomingRoll;
          return;
        }
        if (resultPanel.style.display === 'flex' && connToDM && connToDM.open) {
          const title = document.getElementById('result-title') ? document.getElementById('result-title').innerText : 'Tirada';
          const breakdown = document.getElementById('result-breakdown') ? document.getElementById('result-breakdown').innerText.replace(/\n/g, ' ') : '';
          const finalEl = document.getElementById('result-final');
          const finalResult = finalEl ? finalEl.innerText : '';
          const isSuccess = finalResult.includes('ÉXITO') || finalResult.includes('IMPACTO');
          const isFailure = finalResult.includes('FALLO');
          const charName = document.getElementById('char-name') ? document.getElementById('char-name').value : 'Jugador';

          // Se manda también el HTML ya renderizado de los dados (tal cual se ven en
          // el propio dispositivo) para que el árbitro y el resto de la mesa vean la
          // misma tirada en movimiento, no solo un texto con el resultado.
          const diceContainer = document.getElementById('dice-animation-container');
          const diceHtml = diceContainer ? diceContainer.innerHTML : '';

          connToDM.send({
            type: 'LIVE_ROLL_REPORT',
            payload: { charName, rollTitle: title, breakdown, resultText: finalResult, success: isSuccess, failure: isFailure, diceHtml }
          });
        }
      });
      observer.observe(resultPanel, { attributes: true, attributeFilter: ['style'] });
    }

    ['arcane', 'divine'].forEach(t => {
      for (let l = 1; l <= 6; l++) {
        const list = document.getElementById(`${t}-list-${l}`);
        if (list) {
          const spellListObserver = new MutationObserver(() => { sendUpdate(); });
          spellListObserver.observe(list, { childList: true, subtree: true });
        }
      }
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    setupAutoSyncObservers();
    try { if (localStorage.getItem('ose_p2p_dead') === '1') { iAmDead = true; showDeathOverlay((document.getElementById('char-name') || {}).value || 'Tu personaje', true); } } catch (e) {}
  });

  return {
    promptConnection,
    sendUpdate,
    openTransferModal,
    showInventoryTransferView,
    executeItemTransfer,
    showCoinsTransferView,
    executeCoinTransfer,
    castTargetedSpell,
    applySpellToSelf,
    sendBlindRoll,
    displayHandoutOverlay,
    hideHandoutOverlay,
    getRevealedTargets: () => revealedTargets,
    forceWakeUp,
    isConnected,
    isCombatActive: () => combatActive,
    openGroundPanel,
    advanceNarrativeQueue, whenNarrativeIdle, requestCancelConfirmedTurn,
    declareSleep,
    requestTimeAdvance,
    flashHourglassButton,
    selectIntent,
    closeDeclarationModal,
    closePrepSpellModal,
    selectTarget,
    confirmFinalizeTacticalTurn,
    cancelCurrentTacticalTurn,
    promptLootCorpse,
    renderTacticalView,
    showTurnBanner
  };
})();

window.PlayerNetwork = PlayerNetwork;