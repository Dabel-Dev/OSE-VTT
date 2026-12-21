/* ============================================================
   LÓGICA PRINCIPAL, UI, AJUSTES Y REPARTO DE PX (DM) - OSE
   ============================================================ */

var DMApp = (function() {

  function updateLiveHUD(message, statusType) {
    if (statusType === undefined) statusType = 'neutral';
    const textEl = document.getElementById('live-action-text');
    if (!textEl) return;

    let badgeClass = 'live-badge-neutral';
    if (statusType === 'success') badgeClass = 'live-badge-success';
    if (statusType === 'failure') badgeClass = 'live-badge-failure';

    textEl.className = badgeClass;
    textEl.innerText = message;
  }

  function displayIncomingRollBanner(charName, rollTitle, breakdown, resultText, statusType) {
    const banner = document.getElementById('dm-roll-notification-banner');
    if (!banner) return;

    const nameEl = document.getElementById('banner-char-name');
    const typeEl = document.getElementById('banner-roll-type');
    const breakdownEl = document.getElementById('banner-breakdown');
    const outcomeEl = document.getElementById('banner-outcome');

    if (nameEl) nameEl.innerText = charName.toUpperCase();
    if (typeEl) typeEl.innerText = rollTitle.toUpperCase();
    if (breakdownEl) breakdownEl.innerHTML = breakdown;
    if (outcomeEl) {
      outcomeEl.innerHTML = resultText;
      if (statusType === 'success') outcomeEl.style.color = 'var(--hp-green)';
      else if (statusType === 'failure') outcomeEl.style.color = 'var(--hp-red)';
      else outcomeEl.style.color = '#000';
    }

    banner.style.display = 'block';

    setTimeout(() => {
      if (banner.style.display === 'block') {
        banner.style.display = 'none';
      }
    }, 6000);
  }

  function logEvent(msg, cssClass) {
    if (cssClass === undefined) cssClass = '';
    const logBox = document.getElementById('event-log');
    if (!logBox) return;

    const time = new Date().toLocaleTimeString('es-ES', { hour12: false });
    const div = document.createElement('div');
    div.className = 'log-entry ' + cssClass;
    div.innerHTML = `[${time}] ${msg}`;

    logBox.appendChild(div);
    logBox.scrollTop = logBox.scrollHeight;
  }

  function clearLog() {
    const logBox = document.getElementById('event-log');
    if (logBox) logBox.innerHTML = '';
    logEvent('[SISTEMA] Registro limpiado por el Árbitro.', 'sys-msg');
  }

  function renderPartyList() {
    const container = document.getElementById('party-chips-container');
    if (!container) return;

    const players = DMNetwork.getPlayersData();
    const playerIds = Object.keys(players);

    container.innerHTML = '';

    if (playerIds.length === 0) {
      container.innerHTML = '<div class="text-center italic text-muted" style="padding:15px; border:1px dashed #ccc;">Esperando a que los jugadores pulsen el botón de conectar en su ficha...</div>';
      return;
    }

    playerIds.forEach(peerId => {
      const p = players[peerId];
      const name = p.name || "Desconocido";
      const level = p.level || 1;
      const hpCurrent = p.hp !== undefined ? parseInt(p.hp) : 0;
      const hpMax = p.hpMax !== undefined ? parseInt(p.hpMax) : 1;
      const isConnected = p.isConnected !== false;

      const hpPercent = hpMax > 0 ? (hpCurrent / hpMax) : 0;
      let hpColorClass = "hp-green";

      if (hpCurrent <= 2 || hpPercent <= 0.25) {
        hpColorClass = "hp-red";
      } else if (hpPercent <= 0.75) {
        hpColorClass = "hp-yellow";
      }

      const hpBadgeColor = hpColorClass === 'hp-red' ? 'var(--hp-red)' : (hpColorClass === 'hp-yellow' ? 'var(--hp-yellow)' : 'var(--hp-green)');

      let effectsBadges = '';
      if (p.torchActive && p.torchTurns > 0) {
        effectsBadges += `<span class="trait-badge" style="background:#b8860b; font-size:0.6rem; padding:1px 4px;">Antorcha: ${p.torchTurns}T</span>`;
      }
      if (p.lanternActive && p.lanternTurns > 0) {
        effectsBadges += `<span class="trait-badge" style="background:#b8860b; font-size:0.6rem; padding:1px 4px;">Linterna: ${p.lanternTurns}T</span>`;
      }
      if (p.effects && p.effects.length > 0) {
        p.effects.forEach(e => {
          if (!e.duration || e.duration > 0) {
            let bg = (e.type === 'debuff' || (e.ac < 0 || e.atk < 0 || e.dmg < 0 || e.save < 0)) ? '#880000' : '#0056b3';
            if (e.name && e.name.toLowerCase().includes('luz')) bg = '#b8860b';
            effectsBadges += `<span class="trait-badge" style="background:${bg}; font-size:0.6rem; padding:1px 4px;">${e.name} (${e.duration}T)</span>`;
          }
        });
      }

      const row = document.createElement('div');
      row.className = `monster-entry-row ${!isConnected ? 'pc-chip-disconnected' : ''}`;

      row.innerHTML = `
        <span style="font-weight:bold; font-size:0.9rem; flex:1;">${name}${!isConnected ? ' <span style="font-size:0.65rem; color:#b71c1c;">[DESCONECTADO]</span>' : ''}</span>
        <span class="trait-badge" style="font-size:0.7rem; background:${hpBadgeColor}; color:#fff;">${hpCurrent}/${hpMax} PG</span>
        <span class="trait-badge" style="font-size:0.7rem; background:#444;">Nv ${level}</span>
        ${effectsBadges ? `<div class="flex gap-2 flex-wrap" style="max-width:130px;">${effectsBadges}</div>` : ''}
        <button type="button" class="spell-link-btn" onclick="DMApp.openPlayerDetails('${peerId}')">INFO</button>
      `;

      container.appendChild(row);
    });

    updateManualXPPlayerDropdown();
  }

  let selectedPlayerPeerId = null;

  function openPlayerDetails(peerId) {
    const players = DMNetwork.getPlayersData();
    const p = players[peerId];
    if (!p) return;

    selectedPlayerPeerId = peerId;

    const name = p.name || "Desconocido";
    const charClass = p.class || "Aventurero";
    const level = p.level || 1;
    const hpCurrent = p.hp !== undefined ? p.hp : "?";
    const hpMax = p.hpMax !== undefined ? p.hpMax : "?";
    const ac = p.ac || "10";
    const saves = p.saves || "M? V? P? A? H?";
    const fatigue = p.fatigue || 0;
    const weight = p.weight || "0 mo";
    const isConnected = p.isConnected !== false;

    document.getElementById('pmodal-title').innerText = `${name.toUpperCase()} (${charClass.toUpperCase()} NV ${level})`;

    let invRowsHtml = '<div style="font-size:0.8rem; color:#666; font-style:italic;">Mochila vacía.</div>';
    if (p.inventory && Array.isArray(p.inventory) && p.inventory.length > 0) {
      invRowsHtml = p.inventory.map(item => `
        <div style="display:flex; justify-content:space-between; align-items:center; padding:3px 6px; background:#f9f9f9; border:1px solid #ddd; margin-bottom:2px; font-size:0.85rem;">
          <span>${item.n} (${item.w || 0} mo)</span>
          <button type="button" class="btn-action btn-danger clickable" style="padding:1px 6px; font-size:0.7rem; min-height:22px;" onclick="DMApp.promptRemoveItem('${peerId}', '${name}', '${item.n.replace(/'/g, "\\'")}')" title="Confiscar / Eliminar">✕</button>
        </div>
      `).join('');
    }

    let spellsSectionHtml = '';
    if (p.spells && typeof p.spells === 'object') {
      let spellRows = '';
      for (let levelKey in p.spells) {
        const list = p.spells[levelKey];
        if (Array.isArray(list) && list.length > 0) {
          const cleanHeader = levelKey.replace('arcane-', 'Arcano Nivel ').replace('divine-', 'Divino Nivel ');
          spellRows += `<div style="font-weight:bold; font-size:0.75rem; margin-top:4px; text-transform:uppercase;">${cleanHeader}:</div>`;
          list.forEach(sp => {
            spellRows += `
              <div class="flex align-center gap-5" style="font-size:0.82rem; margin-left:6px; margin-bottom:2px;">
                <input type="checkbox" ${sp.p ? 'checked' : ''} disabled style="width:15px; height:15px;">
                <span style="${sp.p ? 'text-decoration:line-through; opacity:0.6;' : 'font-weight:bold;'}">${sp.n} ${sp.rev ? '(Rev)' : ''}</span>
              </div>
            `;
          });
        }
      }
      if (spellRows) {
        spellsSectionHtml = `
          <div class="border padding-4 bg-light mb-5">
            <div class="bold border-bottom pb-2 mb-2" style="font-size:0.75rem;">CONJUROS PREPARADOS / GRIMORIO:</div>
            <div style="max-height:120px; overflow-y:auto;">
              ${spellRows}
            </div>
          </div>
        `;
      }
    }

    const body = document.getElementById('pmodal-body');
    body.innerHTML = `
      <div class="flex justify-between align-center border-bottom pb-4 mb-5">
        <span class="bold" style="font-size:0.85rem;">ESTADO:</span>
        <span class="trait-badge" style="background:${isConnected ? 'var(--hp-green)' : 'var(--hp-red)'}; font-size:0.75rem;">${isConnected ? 'EN LÍNEA' : 'DESCONECTADO (GUARDADO)'}</span>
      </div>

      <div class="border padding-6 bg-light mb-5">
        <div class="flex justify-between align-center mb-3">
          <span class="bold" style="font-size:0.75rem;">PUNTOS DE GOLPE:</span>
          <span id="pmodal-hp-display" class="bold" style="font-size:1.15rem; font-family:var(--font-heading);">${hpCurrent} / ${hpMax}</span>
        </div>
        <div class="flex gap-2 justify-center">
          <button type="button" class="hp-btn" onclick="DMApp.alterPlayerHpFromDM('${peerId}', -5)">-5</button>
          <button type="button" class="hp-btn" onclick="DMApp.alterPlayerHpFromDM('${peerId}', -1)">-1</button>
          <button type="button" class="hp-btn" onclick="DMApp.alterPlayerHpFromDM('${peerId}', 1)">+1</button>
          <button type="button" class="hp-btn" onclick="DMApp.alterPlayerHpFromDM('${peerId}', 5)">+5</button>
          <button type="button" class="hp-btn clickable" onclick="DMApp.healFullPlayerFromDM('${peerId}')">MAX</button>
        </div>
      </div>

      <div class="grid" style="grid-template-columns:repeat(3, 1fr); gap:4px; text-align:center; margin-bottom:6px; display:grid;">
        <div class="border padding-4 bg-light">
          <span class="bold" style="font-size:1.1rem; font-family:var(--font-heading);">${ac}</span>
          <div class="italic text-muted" style="font-size:0.65rem;">Clase Armadura</div>
        </div>
        <div class="border padding-4 bg-light">
          <span class="bold" style="font-size:1.1rem; font-family:var(--font-heading);">${fatigue}T</span>
          <div class="italic text-muted" style="font-size:0.65rem;">Fatiga</div>
        </div>
        <div class="border padding-4 bg-light">
          <span class="bold" style="font-size:1.1rem; font-family:var(--font-heading);">${p.isAsleep ? 'Dormido' : 'Activo'}</span>
          <div class="italic text-muted" style="font-size:0.65rem;">Reposo</div>
        </div>
      </div>

      <div class="border padding-4 bg-light mb-5">
        <span class="bold" style="font-size:0.75rem;">SALVACIONES:</span>
        <div style="font-family:var(--font-heading); font-size:0.88rem; font-weight:bold; margin-top:2px;">${saves}</div>
      </div>

      ${spellsSectionHtml}

      <div class="border padding-6 bg-light flex-col gap-4 mb-5">
        <div class="flex justify-between align-center border-bottom pb-3">
          <span class="bold" style="font-size:0.75rem;">INVENTARIO (${weight}):</span>
          <button type="button" class="btn-action clickable" style="font-size:0.7rem; padding:2px 6px;" onclick="DMApp.promptInject('${peerId}', '${name}')">+ Añadir</button>
        </div>
        <div class="flex-col" style="max-height:100px; overflow-y:auto;">
          ${invRowsHtml}
        </div>
      </div>

      <div class="flex gap-4 flex-wrap">
        <button type="button" class="btn-action clickable flex-1 justify-center" style="font-size:0.8rem;" onclick="DMApp.promptPrivateMsg('${peerId}', '${name}')">Nota Privada</button>
        <button type="button" class="btn-action clickable flex-1 justify-center" style="background:#000; color:#fff; font-size:0.8rem;" onclick="DMApp.openFullSheetView('${peerId}')">Ver Ficha Completa</button>
        <button type="button" class="btn-action btn-danger clickable flex-1 justify-center" style="font-size:0.8rem;" onclick="DMApp.promptKickPlayer('${peerId}', '${name}')">Expulsar Jugador</button>
      </div>
    `;

    document.getElementById('player-details-modal').style.display = 'flex';
  }

  function closePlayerDetails() {
    document.getElementById('player-details-modal').style.display = 'none';
  }

  function promptKickPlayer(peerId, playerName) {
    if (confirm('¿Expulsar a ' + playerName + ' de la partida?\nSe cerrará su conexión y se eliminará de la mesa.')) {
      DMNetwork.kickPlayer(peerId);
      closePlayerDetails();
    }
  }

  function alterPlayerHpFromDM(peerId, delta) {
    const players = DMNetwork.getPlayersData();
    const p = players[peerId];
    if (!p) return;

    const current = p.hp !== undefined ? parseInt(p.hp) : 0;
    const max = p.hpMax !== undefined ? parseInt(p.hpMax) : 1;
    const newHp = Math.max(0, Math.min(max, current + delta));

    p.hp = newHp;

    DMNetwork.sendToPlayer(peerId, {
      type: 'SET_HP',
      payload: { hp: newHp }
    });

    DMApp.logEvent(`[AJUSTE PG] Árbitro modificó los PG de ${p.name}: ${current} -> ${newHp}.`, 'sys-msg');
    DMApp.updateLiveHUD(`PG ${p.name}: ${newHp}/${max}`, 'neutral');

    renderPartyList();
    openPlayerDetails(peerId);
    autoSaveDM();
  }

  function healFullPlayerFromDM(peerId) {
    const players = DMNetwork.getPlayersData();
    const p = players[peerId];
    if (!p) return;

    const max = p.hpMax !== undefined ? parseInt(p.hpMax) : 1;
    p.hp = max;

    DMNetwork.sendToPlayer(peerId, {
      type: 'SET_HP',
      payload: { hp: max }
    });

    DMApp.logEvent(`[CURACIÓN TOTAL] Árbitro restableció al máximo los PG de ${p.name} (${max} PG).`, 'sys-msg');
    DMApp.updateLiveHUD(`${p.name} curado al máximo (${max} PG)`, 'success');

    renderPartyList();
    openPlayerDetails(peerId);
    autoSaveDM();
  }

  function openFullSheetView(peerId) {
    const players = DMNetwork.getPlayersData();
    const p = players[peerId];
    if (!p) return;

    document.getElementById('pfullsheet-title').innerText = `FICHA DE ${p.name ? p.name.toUpperCase() : 'PERSONAJE'}`;

    let invListHtml = '';
    if (p.inventory && Array.isArray(p.inventory)) {
      invListHtml = p.inventory.map(i => `<li>${i.n} (${i.w || 0} mo)</li>`).join('');
    }

    let spellsListHtml = '';
    if (p.spells && typeof p.spells === 'object') {
      for (let levelKey in p.spells) {
        const list = p.spells[levelKey];
        if (Array.isArray(list) && list.length > 0) {
          const cleanHeader = levelKey.replace('arcane-', 'Arcano Nivel ').replace('divine-', 'Divino Nivel ');
          spellsListHtml += `<div><strong>${cleanHeader}:</strong></div><ul style="margin:2px 0 6px 0; padding-left:18px;">`;
          list.forEach(sp => {
            spellsListHtml += `<li><input type="checkbox" ${sp.p ? 'checked' : ''} disabled> ${sp.n} ${sp.rev ? '(Reversible)' : ''} ${sp.p ? '<em>(Gastado)</em>' : '<strong>(Disponible)</strong>'}</li>`;
          });
          spellsListHtml += `</ul>`;
        }
      }
    }

    const body = document.getElementById('pfullsheet-body');
    body.innerHTML = `
      <div class="header-fields mb-5">
        <div class="field-box"><div class="field-label">NOMBRE</div><div class="field-input"><b>${p.name || 'Desconocido'}</b></div></div>
        <div class="field-box"><div class="field-label">CLASE</div><div class="field-input"><b>${p.class || 'Guerrero'} (Nv ${p.level || 1})</b></div></div>
      </div>

      <div class="border padding-6 bg-light mb-5">
        <div class="bold mb-3" style="font-size:0.85rem;">ESTADÍSTICAS DE COMBATE:</div>
        <div><strong>Puntos de Golpe:</strong> ${p.hp} / ${p.hpMax}</div>
        <div><strong>Clase de Armadura:</strong> CA ${p.ac}</div>
        <div><strong>Tiradas de Salvación:</strong> ${p.saves}</div>
        <div><strong>Fatiga horaria:</strong> ${p.fatigue} turnos de actividad</div>
        <div><strong>Sobrecarga / Peso:</strong> ${p.weight}</div>
      </div>

      ${spellsListHtml ? `
        <div class="border padding-6 bg-light mb-5">
          <div class="bold mb-3" style="font-size:0.85rem;">GRIMORIO Y CONJUROS PREPARADOS:</div>
          <div style="font-size:0.85rem;">${spellsListHtml}</div>
        </div>
      ` : ''}

      <div class="border padding-6 bg-light mb-5">
        <div class="bold mb-3" style="font-size:0.85rem;">CONTENIDO DE LA MOCHILA:</div>
        <ul style="margin:0; padding-left:18px; font-size:0.85rem;">
          ${invListHtml || '<li>Mochila vacía</li>'}
        </ul>
      </div>
    `;

    document.getElementById('player-details-modal').style.display = 'none';
    document.getElementById('player-fullsheet-modal').style.display = 'flex';
  }

  function saveCampaign() {
    const state = DMNetwork.getCampaignState();
    const json = JSON.stringify(state, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const room = state.room || 'MESA-OSE';
    const dateStr = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `Campana_OSE_${room}_${dateStr}.json`;
    a.click();
    URL.revokeObjectURL(url);
    logEvent(`[CAMPAÑA] Archivo de campaña exportado: Campana_OSE_${room}_${dateStr}.json`, 'sys-msg');
    updateLiveHUD('Campaña guardada y descargada.', 'success');
  }

  function loadCampaign(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const state = JSON.parse(e.target.result);
        DMNetwork.restoreCampaignState(state);
        if (typeof DMCombat !== 'undefined') {
          DMCombat.renderCombatList();
          DMCombat.renderGrid();
        }
        if (typeof DMModules !== 'undefined') {
          DMModules.renderParsedModule();
          DMModules.updateModuleMapsDropdown();
          DMModules.updateActiveZonesDropdown();
        }
        renderPartyList();
        logEvent(`[CAMPAÑA] Campaña cargada con éxito desde archivo JSON.`, 'sys-msg');
        updateLiveHUD('Campaña cargada con éxito.', 'success');
        alert('Campaña cargada correctamente.');
      } catch (err) {
        alert('Error al leer el archivo de campaña JSON: ' + err.message);
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  // ============================================================
  // NUEVA PARTIDA: limpieza TOTAL (incluye PJs fantasma y mapa)
  // ============================================================
  function resetCampaign() {
    if (!confirm('¿Estás seguro de que deseas iniciar una NUEVA PARTIDA?\n\nSe borrará el estado actual, enemigos en combate, PJs en grid, módulo activo, mapa cargado, registro de eventos y se reiniciará el reloj.')) {
      return;
    }

    // 1. Borrar TODO el estado de combate (incluidos PJs) sin filtros
    if (typeof DMCombat !== 'undefined' && DMCombat.wipeAllCombatants) {
      DMCombat.wipeAllCombatants();
    }

    // 2. Limpiar el grid background y el recorte
    if (typeof DMCombat !== 'undefined' && DMCombat.resetGridBackground) {
      DMCombat.resetGridBackground();
    }

    // 3. Cerrar el módulo cargado (si hay)
    if (typeof DMModules !== 'undefined' && DMModules.closeLoadedModuleSilent) {
      DMModules.closeLoadedModuleSilent();
    }

    // 4. Reset del estado de red (tiempo, settings, jugadores)
    if (typeof DMNetwork !== 'undefined' && DMNetwork.resetAllCampaignState) {
      DMNetwork.resetAllCampaignState();
    }

    // 5. Limpiar el log de eventos
    clearLog();

    // 6. Limpiar cualquier modal abierto
    document.querySelectorAll('.modal-overlay').forEach(m => m.style.display = 'none');

    // 7. Re-renderizar toda la UI del DM
    if (typeof DMCombat !== 'undefined') {
      if (DMCombat.renderCombatList) DMCombat.renderCombatList();
      if (DMCombat.renderGrid) DMCombat.renderGrid();
      if (DMCombat.renderGroundItemsPanel) DMCombat.renderGroundItemsPanel();
      if (DMCombat.updateTurnButtonUI) DMCombat.updateTurnButtonUI();
    }

    if (typeof DMModules !== 'undefined' && DMModules.updateModuleMapsDropdown) {
      DMModules.updateModuleMapsDropdown();
    }

    renderPartyList();

    // 8. Forzar limpieza del localStorage de combate también
    try {
      const roomDisplay = document.getElementById('header-room-display');
      const roomId = roomDisplay ? roomDisplay.value : 'MESA-OSE-01';
      localStorage.removeItem('ose_dm_combat_state_' + roomId);
      localStorage.removeItem('ose_dm_combat_state');
    } catch (e) {}

    // 9. Log final
    logEvent('[SISTEMA] Nueva partida iniciada. Estado limpio por completo.', 'sys-msg');
    updateLiveHUD('Nueva partida iniciada. Estado limpio.', 'neutral');

    alert('Nueva partida iniciada. Todos los combatientes, el mapa y el estado han sido borrados.');
  }

  function abortCombatEncounter() {
    if (!confirm("¿Deseas abortar y cancelar el combate inmediatamente?\nSe limpiará el motor táctico y todos los jugadores volverán al modo exploración.")) return;

    if (typeof DMCombat !== 'undefined' && DMCombat.clearCombatTrackerSilent) {
      DMCombat.clearCombatTrackerSilent();
    }
    if (typeof DMNetwork !== 'undefined' && DMNetwork.broadcastCombatEnd) {
      DMNetwork.broadcastCombatEnd(false);
    }

    logEvent("[COMBATE] Combate cancelado y abortado por el Árbitro.", "alert-msg");
    updateLiveHUD("Combate cancelado por el Árbitro.", "neutral");
  }

  function openSettingsModal() {
    const settings = DMNetwork.getTrackerSettings();
    const modeEl = document.getElementById('cfg-dm-tracker-mode');
    if (modeEl) modeEl.value = settings.mode || 'both';
    const encModeEl = document.getElementById('cfg-dm-encounter-mode');
    if (encModeEl) encModeEl.value = settings.encounterMode || 'auto';
    const freqEl = document.getElementById('cfg-dm-encounter-freq');
    if (freqEl) freqEl.value = settings.encounterFreq !== undefined ? settings.encounterFreq : 2;
    const chanceEl = document.getElementById('cfg-dm-encounter-chance');
    if (chanceEl) chanceEl.value = settings.encounterChance !== undefined ? settings.encounterChance : 2;
    const warnEl = document.getElementById('cfg-dm-early-warning');
    if (warnEl) warnEl.checked = (settings.earlyWarning !== false);
    const diceEl = document.getElementById('cfg-dm-free-dice');
    if (diceEl) diceEl.checked = (settings.freeDiceEnabled !== false);
    const modal = document.getElementById('dm-settings-modal');
    if (modal) modal.style.display = 'flex';
  }

  function closeSettingsModal() {
    const modal = document.getElementById('dm-settings-modal');
    if (modal) modal.style.display = 'none';
  }

  function saveSettingsModal() {
    const chanceEl = document.getElementById('cfg-dm-encounter-chance');
    const encModeEl = document.getElementById('cfg-dm-encounter-mode');
    const newSettings = {
      mode: document.getElementById('cfg-dm-tracker-mode').value,
      encounterMode: encModeEl ? encModeEl.value : 'auto',
      encounterFreq: parseInt(document.getElementById('cfg-dm-encounter-freq').value) || 0,
      encounterChance: chanceEl ? (parseInt(chanceEl.value) || 2) : 2,
      earlyWarning: document.getElementById('cfg-dm-early-warning').checked,
      freeDiceEnabled: document.getElementById('cfg-dm-free-dice').checked
    };

    DMNetwork.setTrackerSettings(newSettings);
    closeSettingsModal();
    DMApp.logEvent(`[AJUSTES] Ajustes guardados. Modo de encuentro: ${newSettings.encounterMode}.`);
  }

  function renderTurnAlertModal(alerts) {
    const modal = document.getElementById('dm-turn-alert-modal');
    if (!modal) return;

    const timeData = DMNetwork.getMasterTime();
    const hh = String(timeData.hour).padStart(2, '0');
    const mm = String(timeData.minute).padStart(2, '0');

    document.getElementById('dm-alert-time-display').innerText = `Día ${timeData.day} — ${hh}:${mm}`;

    const fatigueBadge = document.getElementById('dm-alert-fatigue-badge');
    if (fatigueBadge) {
      fatigueBadge.innerText = `FATIGA: ${timeData.fatigue}/6`;
      fatigueBadge.style.background = timeData.fatigue >= 6 ? 'var(--hp-red)' : (timeData.fatigue === 5 ? 'var(--hp-yellow)' : '#000');
    }

    let activeVisualCount = 0;
    if (timeData.fatigue > 0) {
      activeVisualCount = (timeData.fatigue % 6 === 0) ? 6 : (timeData.fatigue % 6);
    }

    for (let i = 1; i <= 6; i++) {
      let abox = document.getElementById('dm-atbox-' + i);
      if (abox) {
        abox.classList.remove('active', 'exhausted');
        abox.innerText = (i === 6) ? '! 6' : i;
        if (activeVisualCount >= i) {
          abox.classList.add('active');
          abox.innerText = (i === 6) ? '! OK' : `OK ${i}`;
        }
        if (timeData.fatigue >= 6) {
          abox.classList.add('exhausted');
        }
      }
    }

    const players = DMNetwork.getPlayersData();
    let activeLights = [];
    for (let id in players) {
      const p = players[id];
      if (p.isConnected !== false) {
        if (p.torchActive && p.torchTurns > 0) {
          activeLights.push(`${p.name || 'PJ'}: Antorcha (${p.torchTurns}T)`);
        }
        if (p.lanternActive && p.lanternTurns > 0) {
          activeLights.push(`${p.name || 'PJ'}: Linterna (${p.lanternTurns}T)`);
        }
      }
    }

    const lightsBox = document.getElementById('dm-alert-lights-status');
    if (lightsBox) {
      lightsBox.style.display = 'block';
      lightsBox.innerHTML = activeLights.length > 0
        ? `<b>LUCES DE LOS PJ ENCENDIDAS:</b> ${activeLights.join(' | ')}`
        : `<b>LUCES DE LOS PJ:</b> Todas apagadas (a oscuras)`;
    }

    const msgList = document.getElementById('dm-alert-messages-list');
    msgList.innerHTML = '';

    let encounterBtnHtml = '';

    alerts.forEach(a => {
      const div = document.createElement('div');
      const colorType = a.type || 'grey';
      div.className = `alert-msg alert-msg-${colorType}`;
      div.innerHTML = a.text || a;
      msgList.appendChild(div);

      if (colorType === 'grey' && (a.text||a).includes('Encuentros Aleatorios')) {
        encounterBtnHtml = `<button type="button" class="btn-action clickable btn-danger" style="width:100%; margin-top:8px; justify-content:center; padding:8px; font-size:0.9rem;" onclick="DMCombat.rollEncounterCheck(); document.getElementById('dm-turn-alert-modal').style.display='none';">TIRAR ENCUENTRO OSE (1d6)</button>`;
      }
    });

    if (encounterBtnHtml) {
      msgList.innerHTML += encounterBtnHtml;
    }

    modal.style.display = 'flex';
  }

  function calculateAndDistributeGroupXP() {
    const monstersXp = parseInt(document.getElementById('xp-monsters-input').value) || 0;
    const treasureGp = parseInt(document.getElementById('xp-treasure-input').value) || 0;
    const includeRetainersHalf = document.getElementById('xp-retainers-check').checked;

    const totalXP = monstersXp + treasureGp;

    if (totalXP <= 0) {
      alert("Introduce un valor de PX de monstruos o tesoro recuperado (mo).");
      return;
    }

    const players = DMNetwork.getPlayersData();
    const activePlayerIds = Object.keys(players).filter(id => players[id].isConnected !== false);

    if (activePlayerIds.length === 0) {
      alert("No hay jugadores conectados a la mesa para recibir experiencia.");
      return;
    }

    let pcCount = 0;
    let retainerCount = 0;

    activePlayerIds.forEach(id => {
      const charClass = (players[id].class || "").toLowerCase();
      if (charClass.includes("sirviente") || charClass.includes("ayudante") || charClass.includes("mercenario")) {
        retainerCount++;
      } else {
        pcCount++;
      }
    });

    const totalShares = pcCount + (includeRetainersHalf ? (retainerCount * 0.5) : retainerCount);
    if (totalShares <= 0) return;

    const xpPerFullShare = Math.floor(totalXP / totalShares);
    const xpPerHalfShare = Math.floor(xpPerFullShare * 0.5);

    if (!confirm(`Reparto de Experiencia OSE:\n\n` +
                 `- PX Monstruos: ${monstersXp}\n` +
                 `- PX Tesoro (1 mo = 1 PX): ${treasureGp}\n` +
                 `- TOTAL PX: ${totalXP}\n\n` +
                 `- Personajes Jugadores (${pcCount}): ${xpPerFullShare} PX c/u.\n` +
                 (retainerCount > 0 ? `- Sirvientes/Ayudantes (${retainerCount}): ${includeRetainersHalf ? xpPerHalfShare : xpPerFullShare} PX c/u.\n\n` : '\n') +
                 `¿Confirmar y enviar a las fichas?`)) {
      return;
    }

    activePlayerIds.forEach(id => {
      const p = players[id];
      const charClass = (p.class || "").toLowerCase();
      const isRetainer = charClass.includes("sirviente") || charClass.includes("ayudante") || charClass.includes("mercenario");
      const assignedXP = (isRetainer && includeRetainersHalf) ? xpPerHalfShare : xpPerFullShare;

      DMNetwork.sendXPToPlayer(id, assignedXP, `Reparto OSE: ${totalXP} PX totales (Tesoro + Monstruos)`);
    });

    DMApp.logEvent(`[EXPERIENCIA OSE] Repartidos ${totalXP} PX totales entre ${activePlayerIds.length} personajes.`, 'sys-msg');
    DMApp.updateLiveHUD(`Reparto de PX: ${totalXP} PX enviados`, 'success');

    document.getElementById('xp-monsters-input').value = '0';
    document.getElementById('xp-treasure-input').value = '0';
  }

  function updateManualXPPlayerDropdown() {
    const select = document.getElementById('xp-manual-player-select');
    if (!select) return;

    const players = DMNetwork.getPlayersData();
    const playerIds = Object.keys(players).filter(id => players[id].isConnected !== false);

    select.innerHTML = '';

    if (playerIds.length === 0) {
      select.innerHTML = '<option value="">No hay jugadores conectados</option>';
      return;
    }

    playerIds.forEach(id => {
      const p = players[id];
      const opt = document.createElement('option');
      opt.value = id;
      opt.innerText = `${p.name || 'Desconocido'} (${p.class || 'Aventurero'} Nv ${p.level || 1})`;
      select.appendChild(opt);
    });
  }

  function giveManualXP() {
    const select = document.getElementById('xp-manual-player-select');
    const amountInput = document.getElementById('xp-manual-amount');

    if (!select || !select.value) {
      alert("Selecciona un jugador.");
      return;
    }

    const amount = parseInt(amountInput.value);
    if (isNaN(amount) || amount <= 0) {
      alert("Introduce una cantidad válida de PX.");
      return;
    }

    const peerId = select.value;
    const players = DMNetwork.getPlayersData();
    const pName = players[peerId] ? players[peerId].name : "Jugador";

    DMNetwork.sendXPToPlayer(peerId, amount, `Asignación manual del Árbitro`);
    DMApp.logEvent(`[EXPERIENCIA MANUAL] Entregados ${amount} PX a ${pName}.`, 'sys-msg');
    DMApp.updateLiveHUD(`PX manual: +${amount} a ${pName}`, 'success');

    amountInput.value = '';
  }

  function promptInject(peerId, playerName) {
    const itemName = prompt(`Nombre del objeto a inyectar en la mochila de ${playerName}:`);
    if (!itemName || itemName.trim() === '') return;
    let weight = prompt(`Peso del objeto en monedas (mo):`, "10");
    weight = parseInt(weight) || 0;

    DMNetwork.injectItemToPlayer(peerId, playerName, itemName.trim(), weight);
  }

  function promptRemoveItem(peerId, playerName, itemName) {
    DMNetwork.removeItemFromPlayer(peerId, playerName, itemName);
  }

  function promptPrivateMsg(peerId, playerName) {
    DMNetwork.sendPrivateMessage(peerId, playerName);
  }

  function promptGlobalBroadcast() {
    const msg = prompt("Escribe el mensaje o narración para TODA la mesa:");
    if (msg && msg.trim() !== '') {
      DMNetwork.sendNarrativeToPlayers(msg.trim());
    }
  }

  function openFreeDiceModal() {
    const modal = document.getElementById('free-dice-modal');
    if (modal) modal.style.display = 'flex';
  }

  function setupKeyboardShortcuts() {
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        const loginScreen = document.getElementById('login-screen');
        if (loginScreen && loginScreen.style.display !== 'none') {
          DMNetwork.startSession();
          e.preventDefault();
          return;
        }

        if (document.activeElement && document.activeElement.id === 'dm-modal-formula') {
          if (typeof DMCombat !== 'undefined' && DMCombat.rollFormulaModal) {
            DMCombat.rollFormulaModal();
            e.preventDefault();
            return;
          }
        }

        if (document.activeElement && document.activeElement.id === 'dm-morale-input') {
          if (typeof DMCombat !== 'undefined' && DMCombat.rollMoraleCheck) {
            DMCombat.rollMoraleCheck();
            e.preventDefault();
            return;
          }
        }
      }

      if (e.key === 'Escape') {
        const banner = document.getElementById('dm-roll-notification-banner');
        if (banner && banner.style.display === 'block') {
          banner.style.display = 'none';
          e.preventDefault();
          return;
        }

        const pmodal = document.getElementById('player-details-modal');
        if (pmodal && pmodal.style.display === 'flex') {
          pmodal.style.display = 'none';
          e.preventDefault();
          return;
        }

        const pfull = document.getElementById('player-fullsheet-modal');
        if (pfull && pfull.style.display === 'flex') {
          pfull.style.display = 'none';
          e.preventDefault();
          return;
        }

        const tcomp = document.getElementById('treasure-compendium-modal');
        if (tcomp && tcomp.style.display === 'flex') {
          tcomp.style.display = 'none';
          e.preventDefault();
          return;
        }

        const minfo = document.getElementById('monster-info-modal');
        if (minfo && minfo.style.display === 'flex') {
          minfo.style.display = 'none';
          e.preventDefault();
          return;
        }

        const fdice = document.getElementById('free-dice-modal');
        if (fdice && fdice.style.display === 'flex') {
          fdice.style.display = 'none';
          e.preventDefault();
          return;
        }

        const setModal = document.getElementById('dm-settings-modal');
        if (setModal && setModal.style.display === 'flex') {
          setModal.style.display = 'none';
          e.preventDefault();
          return;
        }

        const turnAlert = document.getElementById('dm-turn-alert-modal');
        if (turnAlert && turnAlert.style.display === 'flex') {
          turnAlert.style.display = 'none';
          e.preventDefault();
          return;
        }

        const dmMoraleModal = document.getElementById('dm-morale-modal');
        if (dmMoraleModal && dmMoraleModal.style.display === 'flex') {
          dmMoraleModal.style.display = 'none';
          e.preventDefault();
          return;
        }

        const encounterTableModal = document.getElementById('dm-encounter-table-modal');
        if (encounterTableModal && encounterTableModal.style.display === 'flex') {
          encounterTableModal.style.display = 'none';
          e.preventDefault();
          return;
        }

        const diceOverlay = document.getElementById('dice-result-overlay');
        if (diceOverlay && diceOverlay.style.display === 'flex') {
          diceOverlay.style.display = 'none';
          e.preventDefault();
          return;
        }
      }
    });
  }

  function autoSaveDM() {
    if (typeof DMNetwork !== 'undefined' && DMNetwork._saveState) DMNetwork._saveState();
    if (typeof DMCombat !== 'undefined' && DMCombat._saveState) DMCombat._saveState();
  }

  const DATA_FILE_GLOBALS = {
    'spells_data.js': 'SPELLS_DB',
    'bestiario_data.js': 'BESTIARIO_DB',
    'tesoros_data.js': 'TESOROS_DB'
  };

  function retryLoadDataFile(fileName, onSuccess) {
    const candidatePaths = [
      fileName,
      './' + fileName,
      '../' + fileName,
      '../jugador/' + fileName,
      '../arbitro/' + fileName,
      '/' + fileName
    ];
    const globalName = DATA_FILE_GLOBALS[fileName];

    let idx = 0;
    function tryNext() {
      if (globalName && typeof window[globalName] !== 'undefined') {
        if (onSuccess) onSuccess();
        return;
      }
      if (idx >= candidatePaths.length) {
        updateLiveHUD(`No se pudo localizar ${fileName} en ninguna ruta conocida.`, 'error');
        return;
      }
      const path = candidatePaths[idx++];
      const script = document.createElement('script');
      script.src = path;
      script.onload = () => {
        if (!globalName || typeof window[globalName] !== 'undefined') {
          updateLiveHUD(`${fileName} cargado correctamente desde "${path}".`, 'success');
          if (onSuccess) onSuccess();
        } else {
          tryNext();
        }
      };
      script.onerror = tryNext;
      document.body.appendChild(script);
    }
    tryNext();
  }

  function ensureDataFilesLoaded() {
    Object.keys(DATA_FILE_GLOBALS).forEach(fileName => {
      const globalName = DATA_FILE_GLOBALS[fileName];
      if (typeof window[globalName] === 'undefined') {
        retryLoadDataFile(fileName);
      }
    });
  }

  window.addEventListener('DOMContentLoaded', () => {
    setupKeyboardShortcuts();
    renderPartyList();
    ensureDataFilesLoaded();
  });

  return {
    autoSaveDM,
    retryLoadDataFile,
    ensureDataFilesLoaded,
    updateLiveHUD,
    displayIncomingRollBanner,
    logEvent,
    clearLog,
    renderPartyList,
    openPlayerDetails,
    closePlayerDetails,
    openFullSheetView,
    promptKickPlayer,
    saveCampaign,
    loadCampaign,
    resetCampaign,
    abortCombatEncounter,
    alterPlayerHpFromDM,
    healFullPlayerFromDM,
    openSettingsModal,
    closeSettingsModal,
    saveSettingsModal,
    renderTurnAlertModal,
    calculateAndDistributeGroupXP,
    giveManualXP,
    promptInject,
    promptRemoveItem,
    promptPrivateMsg,
    promptGlobalBroadcast,
    openFreeDiceModal
  };

})();

window.DMApp = DMApp;