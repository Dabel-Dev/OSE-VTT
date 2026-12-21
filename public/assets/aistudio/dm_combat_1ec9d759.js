/* ============================================================
   GESTOR DE COMBATE, GRID TÁCTICO Y MOTOR DE ASALTOS OSE (DM)
   Fiel al SRD de Old-School Essentials
   ============================================================ */

const DMCombat = (function() {
  let activeCombatants = [];
  let monsterCasualtyTracker = {};
  let groundItems = [];
  let isCombatActive = false;

  let roundNumber = 1;
  let roundFirstSide = 'pcs';
  let roundSecondSide = 'monsters';
  let currentCombatTurn = 'pcs';
  let roundPhase = 'declaration';
  let playerDeclarations = {};
  let monsterDeclarations = {};
  let monsterDeclarationsConfirmed = false;
  let isResolvingQueue = false;
  let isFreeSurpriseRound = false;
  let surpriseResult = null;

  let pendingMoraleChecks = [];
  let _moraleScheduled = false;

  let currentGridSnippetUrl = null;
  let currentGridSnippetMeta = null;
  let spawnBand = null;

  let selectedMonsterId = null;
  let lockPcTokens = true;
  let unlockMoveActive = false;

  let lastKnownCombatantSnapshot = {};
  function snapshotCombatantPosition(c) {
    if (!c) return;
    lastKnownCombatantSnapshot[c.id] = {
      x: c.x,
      y: c.y,
      dist: c.dist,
      zone: c.zone !== undefined ? c.zone : 0,
      name: c.name
    };
  }

  let gridCellSizePx = 40;
  let gridScaleFeet = 10;
  let currentMapCalibration = null;
  let currentRenderedMapWidthPx = null;
  let currentRenderedMapHeightPx = null;
  let gridOriginOffsetX = 0;
  let gridOriginOffsetY = 0;

  let draggedTokenId = null;
  let dragStartBoardX = 0;
  let dragStartBoardY = 0;
  let dragStartClientX = 0;
  let dragStartClientY = 0;
  let dragHasMoved = false;

  let isPanningGrid = false;
  let gridPanStartX = 0;
  let gridPanStartY = 0;
  let gridScrollStartX = 0;
  let gridScrollStartY = 0;

  let gridZoomScale = 1;
  const GRID_ZOOM_MIN = 0.5;
  const GRID_ZOOM_MAX = 3;
  let isPinchingGrid = false;
  let gridPinchStartDist = 0;
  let gridPinchStartScale = 1;

  const DEFAULT_ENCOUNTER_SPEED_FT = 40;
  const SPAWN_BAND_HEIGHT_FT = 40;

  function getStorageRoomKey() {
    const rEl = document.getElementById('header-room-display') || document.getElementById('room-id');
    const r = (rEl && rEl.value.trim()) ? rEl.value.trim() : localStorage.getItem('ose_dm_room_id') || 'MESA-OSE-01';
    return 'ose_dm_combat_state_' + r;
  }

  function isUnlockMoveActive() {
    // El interruptor visible es ahora "Bloquear tokens": marcado = protección
    // activa; desmarcado = el Árbitro puede mover manualmente cualquier token.
    return !!unlockMoveActive;
  }

  // ¿Le toca al árbitro mover/planificar este token ahora? (monstruos en su turno; aliados en el de los PJ)
  function isDmActorTurn(c) {
    return !!c && ((!c.isPc && currentCombatTurn === 'monsters') || (c.isNpcAlly && currentCombatTurn === 'pcs'));
  }

  function isTokenMovementAllowed(c) {
    if (!c) return false;
    if (c.isDead) return true;
    if (isUnlockMoveActive()) return true;
    // Los tokens de PJ quedan protegidos para el Árbitro cuando el bloqueo está activo.
    // Su movimiento reglamentario llega desde la propia ficha del jugador mediante
    // handlePlayerMoveToken(); no depende de este permiso de arrastre local.
    if (c.isPc && !c.isNpcAlly) return false;
    if (!isCombatActive) return true;
    if (c.movedThisTurn) return false;
    return currentCombatTurn === (c.isNpcAlly ? 'pcs' : 'monsters');
  }

  function onUnlockMoveChange(checked) {
    // Marcado = BLOQUEADO. Solo al desmarcar se habilita el movimiento manual libre.
    unlockMoveActive = !checked;
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[GRID] Bloqueo de tokens: ${checked ? 'ACTIVADO' : 'desactivado'}.`, 'sys-msg');
    }
    renderGrid();
    _saveState();
  }

  function parseMonsterAttacks(attackString) {
    if (!attackString || typeof attackString !== 'string') {
      return [{ name: "Ataque cuerpo a cuerpo (1d6)", dmg: "1d6", isMelee: true, isMissile: false, bonus: 0 }];
    }

    const attacks = [];
    const parts = attackString.split(/,| o /i);

    parts.forEach(part => {
      const clean = part.trim();
      if (!clean) return;

      const dmgParenMatch = clean.match(/\(([^)]*\d+d\d+[^)]*)\)/i);
      const dmgBareMatch = clean.match(/\b(\d*d\d+(?:\s*[+\-]\s*\d+)?)\b/i);
      const dmg = dmgParenMatch ? dmgParenMatch[1].replace(/\s/g, '') : (dmgBareMatch ? dmgBareMatch[1].replace(/\s/g, '') : "1d6");

      const bonusMatch = clean.match(/\(\s*([+\-]\s*\d+)\s*\)/);
      const bonus = bonusMatch ? parseInt(bonusMatch[1].replace(/\s/g, '')) : 0;

      const isMissile = /arco|flecha|ballesta|honda|roca|proyectil|aliento|escupitajo|distancia|lanzada|arrojad|arrojo|jabalina/i.test(clean);
      const isMelee = !isMissile;

      let name = clean.replace(/\([^)]*\)/g, '').replace(/\b\d*d\d+(?:\s*[+\-]\s*\d+)?\b/gi, '').trim().replace(/^\d+\s*[x×]\s*/i, '').replace(/\s{2,}/g, ' ').trim();
      if (!name) name = "Ataque";

      attacks.push({
        name: `${name} (${dmg})`,
        dmg: dmg,
        isMelee: isMelee,
        isMissile: isMissile,
        bonus: bonus
      });
    });

    return attacks.length > 0 ? attacks : [{ name: "Golpe (1d6)", dmg: "1d6", isMelee: true, isMissile: false, bonus: 0 }];
  }

  function parseMonsterSpeed(speedString) {
    // Antes exigía typeof === 'string' y devolvía el valor por defecto (40) para
    // cualquier otra cosa. Pero tanto el creador de criaturas personalizadas como el
    // alta desde bestiario calculan el movimiento ya como NÚMERO (pies/asalto) antes
    // de llamar aquí, así que esta función siempre ignoraba lo calculado y devolvía
    // 40 sin más — el campo "movimiento" del formulario nunca hacía nada, para
    // ninguna criatura, no solo las personalizadas.
    if (typeof speedString === 'number') {
      return (speedString > 0) ? Math.round(speedString) : DEFAULT_ENCOUNTER_SPEED_FT;
    }
    if (!speedString || typeof speedString !== 'string') return DEFAULT_ENCOUNTER_SPEED_FT;
    const match = speedString.match(/\(([^)]+)\)/);
    if (match) {
      const num = parseInt(match[1]);
      if (!isNaN(num) && num > 0) return num;
    }
    const directNum = parseInt(speedString);
    return (!isNaN(directNum) && directNum > 0) ? Math.round(directNum / 3) : DEFAULT_ENCOUNTER_SPEED_FT;
  }

  function getCenteredCellCoords(col, row, diameter) {
    const pad = Math.max(0, (gridCellSizePx - diameter) / 2);
    return {
      x: Math.round(col * gridCellSizePx + gridOriginOffsetX + pad),
      y: Math.round(row * gridCellSizePx + gridOriginOffsetY + pad)
    };
  }

  function pxToCol(px) { return Math.floor((px - gridOriginOffsetX) / gridCellSizePx); }
  function pxToRow(py) { return Math.floor((py - gridOriginOffsetY) / gridCellSizePx); }

  function findFreeCellNear(baseCol, baseRow, diameter) {
    const occupied = new Set(activeCombatants.map(c => {
      const col = pxToCol(c.x + diameter / 2);
      const row = pxToRow(c.y + diameter / 2);
      return col + ',' + row;
    }));

    if (!occupied.has(baseCol + ',' + baseRow)) {
      return getCenteredCellCoords(baseCol, baseRow, diameter);
    }

    for (let radius = 1; radius <= 30; radius++) {
      for (let dc = -radius; dc <= radius; dc++) {
        for (let dr = -radius; dr <= radius; dr++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== radius) continue;
          const col = Math.max(0, baseCol + dc);
          const row = Math.max(0, baseRow + dr);
          const key = col + ',' + row;
          if (!occupied.has(key)) {
            return getCenteredCellCoords(col, row, diameter);
          }
        }
      }
    }
    return getCenteredCellCoords(baseCol, baseRow, diameter);
  }

  function sanitizeCombatant(c) {
    if (!c) return c;
    if (!Array.isArray(c.attacks) || c.attacks.length === 0) {
      c.attacks = parseMonsterAttacks(null);
    }
    if (!Array.isArray(c.spells)) c.spells = [];
    if (c.selectedAttackIdx === undefined || isNaN(c.selectedAttackIdx)) c.selectedAttackIdx = 0;
    if (c.activeSpellIdx === undefined) c.activeSpellIdx = -1;
    if (c.movementTotal === undefined || isNaN(c.movementTotal)) c.movementTotal = DEFAULT_ENCOUNTER_SPEED_FT;
    if (c.movementRemaining === undefined || isNaN(c.movementRemaining)) c.movementRemaining = c.movementTotal;
    if (c.hasActed === undefined) c.hasActed = false;
    if (c.damageTakenThisRound === undefined) c.damageTakenThisRound = 0;
    if (c.saveFailedThisRound === undefined) c.saveFailedThisRound = false;
    if (c.plannedAction === undefined) c.plannedAction = null;
    if (c.movementRevealed === undefined) c.movementRevealed = true;
    if (c.roundStartX === undefined || isNaN(c.roundStartX)) c.roundStartX = c.x;
    if (c.roundStartY === undefined || isNaN(c.roundStartY)) c.roundStartY = c.y;
    if (c.isLeader === undefined) c.isLeader = false;
    if (c.isFleeing === undefined) c.isFleeing = false;
    if (c.isAsleep === undefined) c.isAsleep = false;
    // Cobertura: 'none' | 'partial' (-2) | 'heavy' (-4) | 'total' (no se puede elegir
    // a distancia). La decide el árbitro a mano para cada token, PJ o monstruo.
    if (c.coverLevel === undefined) c.coverLevel = 'none';
    if (c.shieldBonus === undefined) c.shieldBonus = 0;
    if (c.movementSpentThisRound === undefined) c.movementSpentThisRound = 0;
    if (c.autoRetreatBonus === undefined) c.autoRetreatBonus = false;
    if (c.movedThisTurn === undefined) c.movedThisTurn = false;

    const diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));
    if (c.x === undefined || isNaN(c.x)) {
      const pos = getCenteredCellCoords(1, 1, diameter);
      c.x = pos.x;
      c.y = pos.y;
    }
    if (c.y === undefined || isNaN(c.y)) {
      const pos = getCenteredCellCoords(1, 1, diameter);
      c.y = pos.y;
    }
    return c;
  }

  // Alcances de armas a distancia del SRD (corto/medio/largo en pies), verificados
  // contra la tabla oficial. Corto = +1 a impactar, medio = sin modificador, largo =
  // -1. Más allá del alcance largo, el ataque es imposible (ya lo cubre el límite de
  // 120' de getRelativeDistance/recalculateAllDistancesFromGrid como aproximación
  // general para armas no catalogadas aquí).
  const WEAPON_RANGES_FT = {
    'arco corto': [50, 100, 150],
    'arco largo': [70, 140, 210],
    'ballesta': [80, 160, 240],
    'daga': [10, 20, 30],
    'daga de plata': [10, 20, 30],
    'hacha de mano': [10, 20, 30],
    'honda': [40, 80, 160],
    'jabalina': [30, 60, 90],
    'lanza': [20, 40, 60],
    'frasco de aceite ardiendo': [10, 30, 50],
    'vial de agua bendita': [10, 30, 50]
  };

  // Armas "Lentas" del SRD: actúan en último lugar de la ronda, como si hubieran
  // perdido la iniciativa.
  const SLOW_WEAPONS = ['arma de asta', 'ballesta', 'bastón', 'baston', 'espada a dos manos', 'hacha de guerra'];

  function matchWeaponKey(weaponName, table) {
    if (!weaponName) return null;
    const strip = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const key = strip(weaponName);
    if (/lanzas? de caballeria/.test(key) && table === WEAPON_RANGES_FT) return null;   // SRD: sin alcance
    // alias: el SRD llama "hacha de guerra" a lo que antes se llamaba "hacha de batalla"
    const k2 = key.replace(/hachas? de batalla/, 'hacha de guerra').replace(/alabardas?|picas?/, 'arma de asta');
    const keys = Object.keys(table).sort((a, b) => b.length - a.length);
    return keys.find(k => k2.includes(strip(k))) || null;
  }

  // Devuelve el modificador de alcance (+1/0/-1/null) para un arma y una distancia en
  // pies. null = más allá del alcance largo (ataque imposible) o arma no catalogada
  // (sin modificador, se deja el límite general de 120').
  function getWeaponRangeMod(weaponName, feet) {
    const key = matchWeaponKey(weaponName, WEAPON_RANGES_FT);
    if (!key || feet === undefined || feet === null) return { mod: 0, label: '' };
    const [short, medium, long] = WEAPON_RANGES_FT[key];
    if (feet <= short) return { mod: 1, label: 'corto alcance' };
    if (feet <= medium) return { mod: 0, label: 'alcance medio' };
    if (feet <= long) return { mod: -1, label: 'largo alcance' };
    return { mod: null, label: 'más allá del alcance largo' };
  }

  function isSlowWeapon(weaponName) {
    return !!matchWeaponKey(weaponName, SLOW_WEAPONS.reduce((o, w) => (o[w] = true, o), {}));
  }

  // Mover, atacar y (si queda movimiento) volver a mover está permitido por el SRD
  // ("el movimiento y el ataque pueden combinarse en la misma ronda"), pero si el total
  // gastado en la ronda supera la mitad del movimiento y el combatiente acaba fuera de
  // cuerpo a cuerpo, se trata como si hubiera hecho una Retirada de cara al bando
  // contrario (+2 a quien le ataque hasta su propio siguiente turno) — cuenta el total
  // de todos los tramos sumados, no solo el último. Esto no es una regla literal del
  // SRD para esta combinación exacta; es la lectura acordada con el usuario.
  function checkAutoRetreatStatus(c) {
    if (!c) return;
    if (c.plannedAction && (c.plannedAction.type === 'flee' || c.plannedAction.type === 'retreat')) return; // ya declarado explícitamente, no lo toques
    const usedMoreThanHalf = c.movementSpentThisRound > (c.movementTotal || DEFAULT_ENCOUNTER_SPEED_FT) / 2;
    if (!usedMoreThanHalf) {
      c.autoRetreatBonus = false;
      return;
    }
    const enemies = activeCombatants.filter(o => o.id !== c.id && o.isPc !== c.isPc && o.hp > 0 && !o.isDead);
    const stillAdjacent = enemies.some(o => getCellDistance(c, o) <= 1);
    c.autoRetreatBonus = !stillAdjacent;
  }

  // "Despertar: una bofetada o una herida despierta a la criatura afectada" (SRD, Dormir).
  // Se llama en cualquier punto donde un combatiente sufra daño.
  function wakeCombatantIfAsleep(c) {
    if (c && c.isAsleep) c.isAsleep = false;
  }

  // Selecciona/deselecciona un monstruo como "actor" de su turno. Si el monstruo tiene
  // declarado un conjuro, abre directamente el selector de objetivo (igual que en la
  // ficha del jugador al lanzar un conjuro de curación), en vez de obligar a tocar un
  // token en la cuadrícula. Sustituye la lógica que antes estaba duplicada en los 4
  // manejadores de toque/arrastre (ratón y táctil, con y sin movimiento bloqueado).
  function selectMonsterActor(id) {
    selectedMonsterId = (selectedMonsterId === id) ? null : id;
    renderCombatList();
    renderGrid();
    if (selectedMonsterId === id) {
      const decl = monsterDeclarations[id];
      if (decl && decl.type === 'spell') {
        openMonsterSpellTargetModal(id);
      }
    }
  }

  let customSpellsRegistry = {};

  function resolveOrCreateSpell(rawName) {
    if (!rawName) return null;
    const clean = rawName.trim().replace(/^\d+[\.\)]\s*/, '');
    const key = clean.toLowerCase();

    if (customSpellsRegistry[key]) return customSpellsRegistry[key];

    const srdMatch = findSpellDataDM(clean);
    if (srdMatch) return srdMatch;

    const newEntry = {
      n: clean,
      a: 'Según el módulo',
      d: 'Según el módulo',
      x: 'Conjuro propio de este módulo: no forma parte del SRD estándar de OSE.',
      f: null,
      isCustom: true
    };
    customSpellsRegistry[key] = newEntry;
    return newEntry;
  }

  // options: { initialZone, speedStr, spellsList, loot, fullStats }. Antes estos eran
  // parámetros posicionales sueltos y dos llamadas distintas (bestiario y criatura
  // personalizada) llevaban las TS/estadísticas completas y el botín inicial en la
  // posición equivocada sin que nada lo avisara: el botín inicial se perdía siempre y
  // fullStats (con las TS) acababa colándose en spellsList, que al no ser un array se
  // descartaba en silencio. Con un objeto de opciones esto ya no puede pasar callado.
  function addCombatant(name, hp, ac, isPc = false, rawAttacks = null, morale = 7, options = {}) {
    const {
      initialZone = 0,
      speedStr = null,
      spellsList = [],
      loot = [],
      fullStats = null
    } = options || {};

    try {
      const id = (isPc ? 'pc_' : 'npc_') + Date.now() + '_' + Math.floor(Math.random() * 1000);

      let parsedAC = 10;
      if (typeof ac === 'string') {
        const match = ac.match(/\[(\d+)\]/);
        if (match) parsedAC = parseInt(match[1]);
        else parsedAC = parseInt(ac) || 10;
      } else {
        parsedAC = parseInt(ac) || 10;
      }

      const attacks = parseMonsterAttacks(rawAttacks);
      const speed = parseMonsterSpeed(speedStr);
      const diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));

      const baseCol = isPc ? 1 : 4;
      const baseRow = 1;
      const cellPos = findFreeCellNear(baseCol, baseRow, diameter);

      const resolvedSpellNames = (Array.isArray(spellsList) ? spellsList : [])
        .map(sp => {
          const resolved = resolveOrCreateSpell(sp);
          return resolved ? resolved.n : sp;
        })
        .filter(Boolean);

      const initialLoot = (Array.isArray(loot) ? loot : [])
        .map(item => (typeof item === 'string' ? { name: item, weight: 10 } : item))
        .filter(item => item && item.name);

      const combatant = sanitizeCombatant({
        id: id,
        name: name,
        init: 0,
        hp: parseInt(hp) || 1,
        maxHp: parseInt(hp) || 1,
        ac: parsedAC,
        morale: parseInt(morale) || 7,
        attacks: attacks,
        spells: resolvedSpellNames,
        selectedAttackIdx: 0,
        activeSpellIdx: -1,
        dist: 'Alcance cuerpo a cuerpo',
        zone: parseInt(initialZone) || 0,
        isPc: isPc,
        isRevealed: isPc ? true : false,
        hasActed: false,
        damageTakenThisRound: 0,
        saveFailedThisRound: false,
        plannedAction: null,
        movementTotal: speed,
        movementRemaining: speed,
        roundStartX: cellPos.x,
        roundStartY: cellPos.y,
        x: cellPos.x,
        y: cellPos.y,
        isLeader: false,
        isFleeing: false,
        lootItems: initialLoot,
        fullStats: fullStats || null
      });

      if (!isPc) refreshNpcEquipment(combatant);
      activeCombatants.push(combatant);

      const baseType = name.replace(/\s*\d+$/, '').trim();
      if (!monsterCasualtyTracker[baseType]) {
        monsterCasualtyTracker[baseType] = {
          total: 0,
          dead: 0,
          moraleCheckedFirstDeath: false,
          moraleCheckedHalfDead: false,
          moraleCheckedLeaderDeath: false,
          moraleChecksPassed: 0
        };
      }
      monsterCasualtyTracker[baseType].total++;

      recalculateAllDistancesFromGrid();
      renderCombatList();
      renderGrid();
      _saveState();
    } catch (err) {
      console.error("Error en addCombatant:", err);
    }
  }

  function removeCombatant(id) {
    const c = activeCombatants.find(x => x.id === id || (x.isPc && (x.peerId === id.replace('pc_', '') || x.name === id)));
    if (c) {
      if (selectedMonsterId === c.id) selectedMonsterId = null;
      snapshotCombatantPosition(c);
      activeCombatants = activeCombatants.filter(x => x.id !== c.id);
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[COMBATE] Eliminado: ${c.name}`);
      recalculateAllDistancesFromGrid();
      renderCombatList();
      renderGrid();
      syncRevealedMonstersToPlayers();
      broadcastCombatState();
      _saveState();
    }
  }

  function clearCombatTracker() {
    if (confirm("¿Seguro que deseas vaciar todos los enemigos en combate?")) {
      clearCombatTrackerSilent();
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[COMBATE] Lista de enemigos vaciada.`);
    }
  }

  function clearCombatTrackerSilent() {
    activeCombatants = activeCombatants.filter(c => c.isPc);
    monsterCasualtyTracker = {};
    playerDeclarations = {};
    monsterDeclarations = {};
    isCombatActive = false;
    currentCombatTurn = 'pcs';
    roundPhase = 'declaration';
    selectedMonsterId = null;
    isResolvingQueue = false;
    isFreeSurpriseRound = false;
    surpriseResult = null;
    spawnBand = null;
    pendingMoraleChecks = [];
    recalculateAllDistancesFromGrid();
    renderCombatList();
    renderGrid();
    syncRevealedMonstersToPlayers();
    broadcastCombatState();
    _saveState();
  }

  function wipeAllCombatants() {
    activeCombatants = [];
    monsterCasualtyTracker = {};
    groundItems = [];
    playerDeclarations = {};
    monsterDeclarations = {};
    isCombatActive = false;
    currentCombatTurn = 'pcs';
    roundPhase = 'declaration';
    selectedMonsterId = null;
    isResolvingQueue = false;
    isFreeSurpriseRound = false;
    surpriseResult = null;
    spawnBand = null;
    pendingMoraleChecks = [];
    renderCombatList();
    renderGrid();
    renderGroundItemsPanel();
    syncRevealedMonstersToPlayers();
    broadcastCombatState();
    _saveState();
  }

  function syncConnectedPCsToGrid() {
    if (typeof DMNetwork === 'undefined') return;
    const players = DMNetwork.getPlayersData();
    let changed = false;
    const diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));

    let pcIndex = activeCombatants.filter(c => c.isPc).length;

    for (let peerId in players) {
      const p = players[peerId];
      if (p.isConnected !== false) {
        let existing = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId || c.name === p.name));
        const pcSpeed = p.speed && parseInt(p.speed) > 0 ? parseInt(p.speed) : DEFAULT_ENCOUNTER_SPEED_FT;

        if (!existing) {
          const initPos = findFreeCellNear(1, 1 + pcIndex, diameter);
          existing = sanitizeCombatant({
            id: 'pc_' + peerId,
            peerId: peerId,
            name: p.name || 'Aventurero',
            init: 0,
            hp: parseInt(p.hp) || 1,
            maxHp: parseInt(p.hpMax) || 1,
            ac: parseInt(p.ac) || 10,
            morale: 12,
            attacks: [],
            selectedAttackIdx: 0,
            activeSpellIdx: -1,
            dist: 'Alcance cuerpo a cuerpo',
            zone: p.zone !== undefined ? p.zone : 0,
            isPc: true,
            isRevealed: true,
            hasActed: false,
            damageTakenThisRound: 0,
            saveFailedThisRound: false,
            plannedAction: null,
            movementTotal: pcSpeed,
            movementRemaining: pcSpeed,
            roundStartX: initPos.x,
            roundStartY: initPos.y,
            x: initPos.x,
            y: initPos.y,
            isLeader: false,
            isFleeing: false,
            shieldBonus: parseInt(p.shieldBonus) || 0
          });
          activeCombatants.push(existing);
          changed = true;
          pcIndex++;
        } else {
          existing.id = 'pc_' + peerId;
          existing.peerId = peerId;
          existing.hp = parseInt(p.hp) || existing.hp;
          existing.maxHp = parseInt(p.hpMax) || existing.maxHp;
          existing.ac = parseInt(p.ac) || existing.ac;
          existing.movementTotal = pcSpeed;
          existing.shieldBonus = parseInt(p.shieldBonus) || 0;
          if (p.zone !== undefined) existing.zone = p.zone;
          changed = true;
        }
      }
    }

    if (changed) {
      renderGrid();
      _saveState();
    }
  }

  function syncRevealedMonstersToPlayers() {
    if (typeof DMNetwork === 'undefined' || !DMNetwork.sendToAll) return;
    const revealed = activeCombatants
      .filter(c => !c.isPc && c.isRevealed && c.hp > 0)
      .map(c => ({
        id: c.id,
        name: c.name,
        ac: c.ac,
        zone: c.zone !== undefined ? c.zone : 0,
        x: c.x,
        y: c.y,
        coverLevel: c.coverLevel || 'none',
        feet: c.distFeet !== undefined ? c.distFeet : null,
        // Antes este campo no se mandaba nunca: initAttackOnEnemyToken (lado del
        // jugador) leía targetObj.dist para decidir si su ataque es cuerpo a cuerpo o
        // a distancia, y al no existir el campo, el ternario que lo rodea solo cubre
        // "no se encontró el objetivo" (no "existe pero sin dist"), así que
        // distLabel quedaba `undefined` y CUALQUIER objetivo se trataba como si
        // estuviera a distancia, nunca cuerpo a cuerpo. dist ya se calcula bien en
        // recalculateAllDistancesFromGrid, solo faltaba incluirlo aquí.
        dist: c.dist || 'Alcance a distancia'
      }));
    DMNetwork.sendToAll({ type: 'SYNC_REVEALED_TARGETS', payload: revealed });
  }

  function isPositionHiddenPhase() {
    return isCombatActive && (roundPhase === 'declaration' || roundPhase === 'side1_input' || roundPhase === 'side2_input');
  }

  function buildTokensForViewer(viewerPeerId) {
    const hidden = isPositionHiddenPhase();
    return activeCombatants
      .filter(c => c.isPc || c.isRevealed)
      .map(c => {
        const isPreparingSpell = (c.isPc && playerDeclarations[c.peerId] && playerDeclarations[c.peerId].type === 'spell') ||
          (!c.isPc && monsterDeclarations[c.id] && monsterDeclarations[c.id].type === 'spell');

        const isOwnToken = !!viewerPeerId && c.peerId === viewerPeerId;
        const showTruePosition = !hidden || isOwnToken || c.movementRevealed;
        const px = showTruePosition ? c.x : (c.roundStartX !== undefined ? c.roundStartX : c.x);
        const py = showTruePosition ? c.y : (c.roundStartY !== undefined ? c.roundStartY : c.y);

        return {
          id: c.id,
          peerId: c.peerId || null,
          name: c.name,
          isPc: c.isPc,
          hp: c.hp,
          maxHp: c.maxHp,
          ac: c.ac,
          zone: c.zone !== undefined ? c.zone : 0,
          x: px,
          y: py,
          hasActed: c.hasActed,
          movementRemaining: c.movementRemaining,
          movementTotal: c.movementTotal,
          isPreparingSpell: !!isPreparingSpell,
          isCurrentTarget: activeCombatants.some(other =>
            other.plannedAction && other.plannedAction.targetId === (c.peerId || c.id)
          ),
          isDead: !!c.isDead,
          isFleeing: !!c.isFleeing,
          isParalyzed: !!c.isParalyzed,
          isPetrified: !!c.isPetrified,
          isAsleep: !!c.isAsleep,
          isRetainer: !!c.isRetainer,
          lootItems: c.isDead ? (c.lootItems || []) : undefined
        };
      });
  }

  function broadcastCombatState() {
    if (typeof DMNetwork === 'undefined') return;

    const modeSelect = document.getElementById('tactical-mode');
    const mode = (modeSelect && modeSelect.value === 'mind') ? 'mind' : 'grid';

    // REGLA DE SEGURIDAD: jamás se envía el mapa a los jugadores si no hay un recorte
    // (currentGridSnippetMeta) generado con el pincel. Sin recorte, los jugadores no reciben imagen.
    const hasValidCrop = !!(currentGridSnippetMeta && currentGridSnippetMeta.cropWidth);
    const basePayload = {
      active: isCombatActive,
      mode: mode,
      gridSnippetUrl: hasValidCrop ? currentGridSnippetUrl : null,
      gridSnippetMeta: hasValidCrop ? currentGridSnippetMeta : null,
      blankGrid: !hasValidCrop,
      gridCellSizePx: gridCellSizePx,
      gridScaleFeet: gridScaleFeet,
      gridOriginOffsetX: gridOriginOffsetX,
      gridOriginOffsetY: gridOriginOffsetY,
      currentTurn: isCombatActive ? currentCombatTurn : null,
      roundPhase: roundPhase,
      roundNumber: roundNumber,
      surpriseResult: surpriseResult
    };

    if (isPositionHiddenPhase() && DMNetwork.getPlayersData && DMNetwork.sendToPlayer) {
      const players = DMNetwork.getPlayersData();
      Object.keys(players).forEach(peerId => {
        if (players[peerId].isConnected === false) return;
        DMNetwork.sendToPlayer(peerId, {
          type: 'SYNC_COMBAT_STATE',
          payload: Object.assign({}, basePayload, { tokens: buildTokensForViewer(peerId) })
        });
      });
    } else if (DMNetwork.sendToAll) {
      DMNetwork.sendToAll({
        type: 'SYNC_COMBAT_STATE',
        payload: Object.assign({}, basePayload, { tokens: buildTokensForViewer(null) })
      });
    }
  }

  function togglePcTokenLock() {
    lockPcTokens = !lockPcTokens;
    const btn = document.getElementById('btn-toggle-pc-lock');
    if (btn) btn.innerText = lockPcTokens ? 'PJs: Bloqueados' : 'PJs: Libres';
    renderGrid();
    _saveState();
  }

  function updateGridPendingCropBadge() {
    const badge = document.getElementById('grid-pending-crop-badge');
    if (!badge) return;
    badge.style.display = (currentGridSnippetUrl && !currentGridSnippetMeta) ? 'inline-block' : 'none';
  }

  function checkAndRequireMapCrop() {
    if (currentGridSnippetUrl && !currentGridSnippetMeta) {
      // Antes esto era un alert() que solo abría el recortador: si el DM en
      // realidad quería combate abstracto (por ejemplo, cargó una imagen de
      // prueba hace rato y se le olvidó quitarla, sin ningún aviso visual hasta
      // este mismo momento), se quedaba bloqueado sin más salida que ir a la
      // barra del grid a buscar "Sin mapa". Ahora se resuelve aquí mismo.
      const wantsCrop = confirm("Hay un mapa cargado sin recortar todavía.\n\nAceptar = abrir el recorte con el Pincel.\nCancelar = descartar ese mapa y seguir en combate abstracto (sin mapa).");
      if (wantsCrop) {
        if (typeof DMCanvas !== 'undefined' && DMCanvas.openBrushCropper) {
          DMCanvas.openBrushCropper(currentGridSnippetUrl);
        }
        return false;
      } else {
        resetGridBackground();
        return true;
      }
    }
    return true;
  }

  function updateDeployButtonCounter() {
    const btn = document.getElementById('btn-deploy-enemies');
    if (!btn) return;
    const waiting = activeCombatants.filter(c => !c.isPc && !c.isRevealed).length;
    btn.innerText = waiting > 0 ? `LANZAR ENEMIGOS (${waiting} en espera)` : 'LANZAR ENEMIGOS';
  }

  function deployPreparedEnemies() {
    const unrevealed = activeCombatants.filter(c => !c.isPc && !c.isRevealed);
    if (unrevealed.length === 0) {
      alert("No hay nuevos enemigos en preparación para lanzar.");
      return;
    }

    if (!checkAndRequireMapCrop()) return;

    const summaryEl = document.getElementById('staging-enemies-summary');
    if (summaryEl) {
      let names = unrevealed.map(c => c.name.replace(/\s*\d+$/, '').trim());
      let uniqueNames = [...new Set(names)];
      summaryEl.innerText = uniqueNames.join(', ') + ` (Total: ${unrevealed.length})`;
    }

    const modal = document.getElementById('dm-encounter-staging-modal');
    if (modal) modal.style.display = 'flex';
  }

  function launchEncounter() {
    if (isCombatActive && roundPhase !== 'declaration') {
      const modal = document.getElementById('dm-encounter-staging-modal');
      if (modal) modal.style.display = 'none';
      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent('[AVISO] Ya hay un asalto en curso.', 'sys-msg');
      }
      return;
    }
    if (!checkAndRequireMapCrop()) return;

    const modal = document.getElementById('dm-encounter-staging-modal');
    if (modal) modal.style.display = 'none';

    const wantsSurprise = !!document.getElementById('staging-check-surprise')?.checked;
    const wantsReaction = !!document.getElementById('staging-check-reaction')?.checked;

    createSpawnBand();
    placeEnemiesInSpawnBand();

    activeCombatants.forEach(c => { if (!c.isPc) c.isRevealed = true; });
    isCombatActive = true;
    roundNumber = 1;
    renderCombatList();
    renderGrid();
    syncRevealedMonstersToPlayers();

    if (wantsReaction) rollMonsterReaction();

    setTimeout(() => {
      if (wantsSurprise) {
        resolveSurpriseCheckThenStart();
      } else {
        surpriseResult = { pcSurprised: false, monstersSurprised: false, pcRoll: null, monsterRoll: null, msg: 'Sin sorpresa (no marcado por el DM).' };
        startCombatWithInitiative();
        setTimeout(() => {
          const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
          if (activeMonsters.length > 0) openMonsterDeclarationModal();
        }, 50);
      }
    }, wantsReaction ? 3500 : 2500);
  }

  function createSpawnBand() {
    const bandHeightPx = Math.round((SPAWN_BAND_HEIGHT_FT / gridScaleFeet) * gridCellSizePx);
    spawnBand = {
      x: 0,
      y: 0,
      width: currentRenderedMapWidthPx || 1000,
      height: Math.max(bandHeightPx, gridCellSizePx * 2)
    };
  }

  function placeEnemiesInSpawnBand() {
    const unrevealed = activeCombatants.filter(c => !c.isPc && !c.isRevealed);
    const diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));

    if (!spawnBand) createSpawnBand();

    const bandCols = Math.max(1, Math.floor(spawnBand.width / gridCellSizePx));
    const bandRows = Math.max(1, Math.floor(spawnBand.height / gridCellSizePx));

    let idx = 0;
    unrevealed.forEach(c => {
      const col = idx % bandCols;
      const row = Math.floor(idx / bandCols) % bandRows;
      const pos = getCenteredCellCoords(col, row, diameter);
      c.x = pos.x;
      c.y = pos.y;
      c.roundStartX = pos.x;
      c.roundStartY = pos.y;
      idx++;
    });
  }

  function clearSpawnBand() {
    spawnBand = null;
    renderGrid();
  }

  function resolveSurpriseCheckThenStart() {
    const dmRoll = Math.floor(Math.random() * 6) + 1;
    const pcRoll = Math.floor(Math.random() * 6) + 1;
    const pcSurprised = (pcRoll <= 2);
    const monstersSurprised = (dmRoll <= 2);

    let resultMsg, freeSide = null;
    if (pcSurprised && monstersSurprised) {
      resultMsg = `Ambos bandos sorprendidos (PJ ${pcRoll} / Enemigos ${dmRoll}). Confusión momentánea: nadie gana asalto gratis.`;
    } else if (pcSurprised) {
      resultMsg = `Aventureros SORPRENDIDOS (PJ ${pcRoll} / Enemigos ${dmRoll}). Los enemigos actúan un asalto gratis.`;
      freeSide = 'monsters';
    } else if (monstersSurprised) {
      resultMsg = `Enemigos SORPRENDIDOS (PJ ${pcRoll} / Enemigos ${dmRoll}). Los aventureros actúan un asalto gratis.`;
      freeSide = 'pcs';
    } else {
      resultMsg = `Nadie sorprendido (PJ ${pcRoll} / Enemigos ${dmRoll}). Se entra en combate normal.`;
    }

    surpriseResult = { pcSurprised, monstersSurprised, pcRoll, monsterRoll: dmRoll, msg: resultMsg, freeSide };

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[SORPRESA OSE] ${resultMsg}`, 'roll-msg');
      DMApp.updateLiveHUD(`Sorpresa: ${resultMsg}`, 'neutral');
    }
    broadcastNarrative('CHEQUEO DE SORPRESA (1d6)', `Tirada PJ: ${pcRoll} (1-2 sorprende)<br>Tirada Enemigos: ${dmRoll} (1-2 sorprende)`, resultMsg, [
      { faces: 6, result: pcRoll },
      { faces: 6, result: dmRoll }
    ]);

    setTimeout(() => {
      if (freeSide) {
        startFreeSurpriseRound(freeSide);
      } else {
        startCombatWithInitiative();
      }
    }, 2600);
  }

  function startFreeSurpriseRound(freeSide) {
    isFreeSurpriseRound = true;
    roundPhase = 'declaration';
    currentCombatTurn = freeSide;
    roundFirstSide = freeSide;
    roundSecondSide = (freeSide === 'pcs') ? 'monsters' : 'pcs';
    selectedMonsterId = null;

    activeCombatants.forEach(c => sanitizeCombatant(c));

    const sideName = freeSide === 'pcs' ? 'Aventureros' : 'Enemigos';
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[ASALTO GRATIS] ${sideName} actúan mientras el otro bando está sorprendido.`, 'sys-msg');
      DMApp.updateLiveHUD(`Asalto gratis: ${sideName}`, freeSide === 'pcs' ? 'success' : 'failure');
    }

    broadcastDeclarationRequest(freeSide);
    _saveState();
  }

  function startCombatWithInitiative() {
    if (isCombatActive && roundPhase !== 'declaration') {
      const modal = document.getElementById('dm-encounter-staging-modal');
      if (modal) modal.style.display = 'none';
      return;
    }

    const modal = document.getElementById('dm-encounter-staging-modal');
    if (modal) modal.style.display = 'none';

    clearSpawnBand();

    activeCombatants.forEach(c => {
      if (!c.isPc) c.isRevealed = true;
    });

    isCombatActive = true;
    roundNumber = 1;
    broadcastDeclarationRequest('both');
    renderCombatList();
    renderGrid();
    syncRevealedMonstersToPlayers();
  }

  let _lastDeclBroadcast = { round: -1, sides: '', t: 0 };
  function broadcastDeclarationRequest(sides = 'both') {
    // Un doble clic (o dos rutas a la vez) no debe reabrir la declaración: los jugadores recibirían
    // dos peticiones y sus ventanas se pisarían.
    const _now = Date.now();
    if (_lastDeclBroadcast.round === roundNumber && _lastDeclBroadcast.sides === sides && _now - _lastDeclBroadcast.t < 2000 && roundPhase === 'declaration') return;
    _lastDeclBroadcast = { round: roundNumber, sides, t: _now };
    playerDeclarations = {};
    monsterDeclarations = {};
    monsterDeclarationsConfirmed = false;
    roundPhase = 'declaration';
    selectedMonsterId = null;
    clearMovementRange();
    movementRangeCache = {};

    activeCombatants.forEach(c => {
      sanitizeCombatant(c);
      if (!c.isFleeing) c.fleeAnnounced = false;
      c.hasActed = false;
      c.damageTakenThisRound = 0;
      c.saveFailedThisRound = false;
      c.plannedAction = null;
      c.roundStartX = c.x;
      c.roundStartY = c.y;
      c.movementRemaining = c.movementTotal;
      c.movementSpentThisRound = 0;
      c.autoRetreatBonus = false;
      c.movementRevealed = false;
    });

    if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
      DMNetwork.sendToAll({
        type: 'COMBAT_DECLARATION_PHASE',
        payload: {
          round: roundNumber,
          msg: `Asalto ${roundNumber}: Declarad hechizos y retiradas.`
        }
      });
    }

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[ASALTO ${roundNumber}] Fase de Declaración abierta.`);
    }

    updateDeclarationHUD();
    updateTurnButtonUI();
    renderGrid();
    broadcastCombatState();

    const activeMonstersForDecl = activeCombatants.filter(c => !c.isPc && c.hp > 0);
    if (activeMonstersForDecl.length > 0 && (sides === 'both' || sides === 'monsters')) {
      setTimeout(() => openMonsterDeclarationModal(), 0);
    } else {
      closeMonsterDeclarationModal();
    }
  }

  function updateDeclarationHUD() {
    const playersData = typeof DMNetwork !== 'undefined' ? DMNetwork.getPlayersData() : {};
    const connectedCount = Object.keys(playersData).filter(id => playersData[id].isConnected !== false).length;
    const currentCount = Object.keys(playerDeclarations).length;
    if (typeof DMApp !== 'undefined') {
      DMApp.updateLiveHUD(`Declaraciones Asalto ${roundNumber}: ${currentCount} / ${connectedCount}`, 'neutral');
    }
  }

  function handlePlayerDeclaration(peerId, payload) {
    // Una declaración fuera de su fase (o repetida por un toque doble) no puede pisar la ya hecha.
    if (roundPhase !== 'declaration') return;
    const deadPc = activeCombatants.find(c => c.isPc && c.peerId === peerId && c.isDead);
    if (deadPc) return;
    playerDeclarations[peerId] = payload;
    const players = typeof DMNetwork !== 'undefined' ? DMNetwork.getPlayersData() : {};
    const pName = (players[peerId] && players[peerId].name) ? players[peerId].name : 'Un jugador';

    let desc = "Ataque normal";
    if (payload.type === 'spell') desc = `Conjuro: ${payload.spellName || 'Magia'}`;
    else if (payload.type === 'turn_undead') desc = "Expulsar no muertos (habilidad de clase, usa su acción)";
    else if (payload.type === 'retreat') desc = "Retirada defensiva (1/2 mov)";
    else if (payload.type === 'flee') desc = "Huida";

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[DECLARACIÓN] ${pName}: ${desc}`);
    updateDeclarationHUD();

    const pcToken = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId));
    if (pcToken) {
      if (payload.type === 'spell') pcToken.movementRemaining = 0;
      else if (payload.type === 'retreat') pcToken.movementRemaining = Math.floor(pcToken.movementTotal / 2);
    }

    if (payload.type === 'spell' && typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
      DMNetwork.sendToAll({
        type: 'TABLE_NOTICE',
        payload: { msg: `${pName} está preparando un conjuro: ${payload.spellName || 'Magia'}.` }
      });
    }

    renderGrid();
    broadcastCombatState();
    checkAutoInitiative();
  }

  function setMonsterDeclaration(monsterId, type, spellName = null) {
    monsterDeclarations[monsterId] = { type, spellName };
    const m = activeCombatants.find(c => c.id === monsterId);
    if (m) {
      if (type === 'spell') {
        m.movementRemaining = 0;
        const spIdx = m.spells ? m.spells.indexOf(spellName) : -1;
        m.activeSpellIdx = spIdx >= 0 ? spIdx : 0;

        if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
          DMNetwork.sendToAll({
            type: 'TABLE_NOTICE',
            payload: { msg: `${m.name} está preparando un conjuro: ${spellName || 'Magia'}.` }
          });
        }
      } else {
        m.activeSpellIdx = -1;
      }
    }
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    checkAutoInitiative();
  }

  const MONSTER_TYPE_COLOR_PALETTE = [
    '#8B0000', '#00695C', '#4A148C', '#E65100', '#1565C0',
    '#5D4037', '#33691E', '#AD1457', '#37474F', '#F9A825'
  ];

  function getBaseMonsterType(name) {
    return (name || '').replace(/\s*\d+$/, '').trim() || name;
  }

  function getMonsterTypeColor(baseType) {
    let hash = 0;
    for (let i = 0; i < baseType.length; i++) {
      hash = (hash * 31 + baseType.charCodeAt(i)) >>> 0;
    }
    return MONSTER_TYPE_COLOR_PALETTE[hash % MONSTER_TYPE_COLOR_PALETTE.length];
  }

  function openMonsterDeclarationModal() {
    const modal = document.getElementById('dm-monster-declaration-modal');
    if (!modal) return;
    renderMonsterDeclarationModal();
    modal.style.display = 'flex';
  }

  function closeMonsterDeclarationModal() {
    const modal = document.getElementById('dm-monster-declaration-modal');
    if (modal) modal.style.display = 'none';
  }

  function renderMonsterDeclarationModal() {
    const listEl = document.getElementById('monster-declaration-list');
    const counterEl = document.getElementById('monster-declaration-counter');
    if (!listEl) return;

    const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);

    if (activeMonsters.length === 0) {
      listEl.innerHTML = '<div class="italic text-muted" style="padding:10px;">No hay enemigos activos que deban declarar.</div>';
      if (counterEl) counterEl.innerText = '0 / 0';
      return;
    }

    const labels = { attack: 'ATAQUE NORMAL', spell: 'LANZAR UN HECHIZO', retreat: 'LUCHAR EN RETIRADA', flee: 'RETIRADA' };

    listEl.innerHTML = activeMonsters.map(m => {
      const baseType = getBaseMonsterType(m.name);
      const color = getMonsterTypeColor(baseType);
      const decl = monsterDeclarations[m.id];

      let declaredBadge = '<span class="trait-badge" style="background:#999; font-size:0.65rem;">SIN DECLARAR</span>';
      if (decl) {
        const lbl = labels[decl.type] || decl.type.toUpperCase();
        const extra = (decl.type === 'spell' && decl.spellName) ? `: ${decl.spellName}` : '';
        declaredBadge = `<span class="trait-badge" style="background:${color}; font-size:0.65rem;">${lbl}${extra}</span>`;
      }

      const hasPreparedSpells = Array.isArray(m.spells) && m.spells.length > 0;
      const spellChoicesHtml = hasPreparedSpells ? `
        <div id="decl-spell-choices-${m.id}" style="display:none; margin-top:4px; padding:4px; border:1px dashed ${color}; flex-wrap:wrap;" class="flex gap-3">
          ${m.spells.map(sp => `<button type="button" class="btn-action clickable btn-small" style="font-size:0.68rem; padding:2px 5px;" onclick="DMCombat.declareMonsterSpell('${m.id}', '${sp.replace(/'/g, "\\'")}')">${sp}</button>`).join('')}
        </div>` : '';

      const btn = (type, text) => {
        const active = decl && decl.type === type;
        return `<button type="button" class="btn-action clickable btn-small" style="font-size:0.72rem; padding:3px 7px; background:${active ? color : '#eee'}; color:${active ? '#fff' : '#000'};" onclick="DMCombat.${type === 'spell' ? `toggleMonsterSpellChoice('${m.id}')` : `declareMonsterActionType('${m.id}', '${type}')`}">${text}</button>`;
      };

      return `
        <div class="border" style="border-left:6px solid ${color}; padding:6px 8px; margin-bottom:6px; background:#fff;">
          <div class="flex justify-between align-center flex-wrap gap-3">
            <span class="bold" style="font-size:0.9rem;"><span style="display:inline-block; width:9px; height:9px; border-radius:50%; background:${color}; margin-right:5px;"></span>${m.name}</span>
            ${declaredBadge}
          </div>
          <div class="flex gap-3 flex-wrap mt-2">
            ${btn('attack', 'Ataque normal')}
            ${btn('spell', 'Lanzar un hechizo')}
            ${btn('retreat', 'Luchar en retirada')}
            ${btn('flee', 'Retirada')}
          </div>
          ${spellChoicesHtml}
        </div>
      `;
    }).join('');

    if (counterEl) {
      const declaredCount = activeMonsters.filter(m => monsterDeclarations[m.id]).length;
      counterEl.innerText = `${declaredCount} / ${activeMonsters.length}`;
    }
  }

  function acceptMonsterDeclarations() {
    if (roundPhase !== 'declaration') return;
    const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
    activeMonsters.forEach(m => {
      if (!monsterDeclarations[m.id]) setMonsterDeclaration(m.id, 'attack', null);
    });
    monsterDeclarationsConfirmed = true;
    closeMonsterDeclarationModal();
    if (typeof DMApp !== 'undefined') DMApp.updateLiveHUD('Declaraciones de enemigos aceptadas.', 'success');
    checkAutoInitiative();
    updateTurnButtonUI();
    _saveState();
  }

  function toggleMonsterSpellChoice(monsterId) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m || !m.spells || m.spells.length === 0) {
      alert("Esta criatura no tiene conjuros asignados.");
      return;
    }
    
    const el = document.getElementById('decl-spell-choices-' + monsterId);
    if (!el) {
      declareMonsterActionType(monsterId, 'spell');
      return;
    }
    const wasOpen = el.style.display !== 'none';
    document.querySelectorAll('[id^="decl-spell-choices-"]').forEach(e => e.style.display = 'none');
    el.style.display = wasOpen ? 'none' : 'flex';
  }

  function declareMonsterSpell(monsterId, spellName) {
    setMonsterDeclaration(monsterId, 'spell', spellName);
    refreshMonsterDeclarationModalIfNeeded();
  }

  function declareMonsterActionType(monsterId, type) {
    if (type === 'spell') {
      const m = activeCombatants.find(c => c.id === monsterId);
      if (!m || !m.spells || m.spells.length === 0) {
         alert("Esta criatura no tiene conjuros asignados.");
         return;
      }
    }
    setMonsterDeclaration(monsterId, type, null);
    refreshMonsterDeclarationModalIfNeeded();
  }

  function declareAllRemainingMonstersAsAttack() {
    const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
    activeMonsters.forEach(m => {
      if (!monsterDeclarations[m.id]) {
        setMonsterDeclaration(m.id, 'attack', null);
      }
    });
    refreshMonsterDeclarationModalIfNeeded();
  }

  function refreshMonsterDeclarationModalIfNeeded() {
    const modal = document.getElementById('dm-monster-declaration-modal');
    if (!modal || modal.style.display === 'none') return;
    if (roundPhase !== 'declaration') {
      modal.style.display = 'none';
      return;
    }
    renderMonsterDeclarationModal();
  }

  function checkAutoInitiative() {
    if (roundPhase !== 'declaration') return;

    const playersData = typeof DMNetwork !== 'undefined' ? DMNetwork.getPlayersData() : {};
    const connectedPCIds = Object.keys(playersData).filter(id => playersData[id].isConnected !== false && !isPeerDeadPc(id));

    for (let pid of connectedPCIds) {
      if (!playerDeclarations[pid]) return;
    }

    const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
    if (activeMonsters.length > 0 && !monsterDeclarationsConfirmed) return;
    for (let m of activeMonsters) {
      if (!monsterDeclarations[m.id]) return;
    }

    rollInitiativeAll();
  }

  function attemptManualInitiative() {
    if (!isCombatActive || roundPhase !== 'declaration') return;
    checkAutoInitiative();
  }

  function getPcInitDexMod() {
    // Devuelve el modificador de DES a aplicar al bando PJ, si la opción está activa.
    if (typeof DMNetwork === 'undefined') return 0;
    const settings = DMNetwork.getTrackerSettings ? DMNetwork.getTrackerSettings() : {};
    if (!settings || settings.initDexMod !== true) return 0;

    const players = DMNetwork.getPlayersData ? DMNetwork.getPlayersData() : {};
    let best = 0;
    Object.keys(players).forEach(pid => {
      const p = players[pid];
      if (p.isConnected !== false && p.initDexMod) {
        const v = parseInt(p.initDexMod);
        if (!isNaN(v) && v > best) best = v;
      }
    });
    return best;
  }

  let _lastInitRoll = { round: -1, t: 0 };
  function rollInitiativeAll() {
    if (_lastInitRoll.round === roundNumber && Date.now() - _lastInitRoll.t < 5000) return;   // ya tirada
    _lastInitRoll = { round: roundNumber, t: Date.now() };
    isCombatActive = true;
    roundPhase = 'initiative';
    closeMonsterDeclarationModal();

    let pcRoll = Math.floor(Math.random() * 6) + 1;
    let dmRoll = Math.floor(Math.random() * 6) + 1;

    while ((pcRoll + getPcInitDexMod()) === dmRoll) {
      pcRoll = Math.floor(Math.random() * 6) + 1;
      dmRoll = Math.floor(Math.random() * 6) + 1;
    }

    const pcDexMod = getPcInitDexMod();
    const pcTotal = pcRoll + pcDexMod;
    const dmTotal = dmRoll;

    let resultMsg = "";
    if (pcTotal > dmTotal) {
      roundFirstSide = 'pcs';
      roundSecondSide = 'monsters';
      currentCombatTurn = 'pcs';
      resultMsg = `Ganan Aventureros (PJs: ${pcTotal} vs Enemigos: ${dmTotal})`;
    } else {
      roundFirstSide = 'monsters';
      roundSecondSide = 'pcs';
      currentCombatTurn = 'monsters';
      resultMsg = `Ganan Enemigos (PJs: ${pcTotal} vs Enemigos: ${dmTotal})`;
    }

    resetSideBudgets('both');

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[INICIATIVA] Asalto ${roundNumber} -> ${resultMsg}`, 'sys-msg');
      DMApp.updateLiveHUD(
        `Iniciativa: ${currentCombatTurn === 'pcs' ? 'Aventureros' : 'Enemigos'} primero`,
        currentCombatTurn === 'monsters' ? 'success' : 'failure'
      );
    }

    updateTurnButtonUI();
    renderCombatList();
    renderGrid();
    broadcastCombatState();

    const pcColor = (currentCombatTurn === 'pcs') ? 'var(--hp-green)' : '#b71c1c';
    const mColor = (currentCombatTurn === 'monsters') ? 'var(--hp-green)' : '#b71c1c';
    const breakdown = `<span style="color:${pcColor}; font-weight:bold;">Aventureros: ${pcRoll}${pcDexMod ? ' + ' + pcDexMod + ' DES' : ''} = ${pcTotal}</span> (1d6) vs <span style="color:${mColor}; font-weight:bold;">Enemigos: ${dmRoll}</span> (1d6)`;

    // El mensaje es asimétrico: jugadores y árbitro están enfrentados, así que cada
    // bando ve el resultado desde SU punto de vista, nunca el mismo texto para los dos.
    const playersWinnerTxt = (currentCombatTurn === 'pcs')
      ? '<span style="color:var(--hp-green); font-weight:bold;">HABÉIS GANADO LA INICIATIVA</span>'
      : '<span style="color:#b71c1c; font-weight:bold;">HABÉIS PERDIDO LA INICIATIVA</span>';
    const dmWinnerTxt = (currentCombatTurn === 'monsters')
      ? '<span style="color:var(--hp-green); font-weight:bold;">HAS GANADO LA INICIATIVA</span>'
      : '<span style="color:#b71c1c; font-weight:bold;">HAS PERDIDO LA INICIATIVA</span>';

    const narrativeTitle = `INICIATIVA ASALTO ${roundNumber}`;
    const diceArray = [{ faces: 6, result: pcRoll }, { faces: 6, result: dmRoll }];

    // Animación local del DM con SU propio texto (no el de los jugadores).
    executeDiceAnimation(narrativeTitle, breakdown, dmWinnerTxt, diceArray);
    if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
      DMNetwork.sendToAll({
        type: 'COMBAT_NARRATIVE',
        payload: { title: narrativeTitle, breakdown, finalResult: playersWinnerTxt, diceArray }
      });
    }

    setTimeout(() => processPendingMoraleChecks(() => {
      roundPhase = 'side1_input';
      currentCombatTurn = roundFirstSide;
      notifyTurnChange();
      updateTurnButtonUI();
      _saveState();
    }), 2600);
  }

  // SRD (OSE, Moral): los monstruos tiran moral (2d6) en dos casos: la primera baja de su bando y
  // cuando la mitad del bando está incapacitada (muertos, dormidos, paralizados...).
  function isIncapacitated(c) {
    return !!(c.isDead || c.hp <= 0 || c.isAsleep || c.isParalyzed || c.isHeld || c.isPetrified);
  }

  function checkMoraleTriggers(baseType) {
    const tracker = monsterCasualtyTracker[baseType];
    if (!tracker || tracker.total <= 1 || !isCombatActive) return;
    const members = activeCombatants.filter(c => !c.isPc && c.name.replace(/\s*\d+$/, '').trim() === baseType);
    const dead = members.filter(c => c.isDead || c.hp <= 0).length;
    const incap = members.filter(isIncapacitated).length;
    if (dead >= 1 && !tracker.moraleCheckedFirstDeath) {
      tracker.moraleCheckedFirstDeath = true;
      queueMoraleCheck(baseType, 'first_death');
    }
    if (incap >= Math.ceil(tracker.total / 2) && !tracker.moraleCheckedHalfDead) {
      tracker.moraleCheckedHalfDead = true;
      queueMoraleCheck(baseType, 'half_dead');
    }
  }

  function checkAllMoraleTriggers() {
    if (!isCombatActive) return;
    const types = new Set(activeCombatants.filter(c => !c.isPc).map(c => c.name.replace(/\s*\d+$/, '').trim()));
    types.forEach(checkMoraleTriggers);
  }

  // Las tiradas de moral se hacen en cuanto ocurre el suceso (no al asalto siguiente).
  function runPendingMoraleThen(cb) {
    if (pendingMoraleChecks.length === 0) { cb(); return; }
    processPendingMoraleChecks(() => whenDmNarrativeIdle(cb));
  }

  function queueMoraleCheck(baseType, reason) {
    const tracker = monsterCasualtyTracker[baseType];
    if (!tracker) return;
    if (tracker.moraleChecksPassed >= 2) return;
    if (pendingMoraleChecks.some(q => q.baseType === baseType && q.reason === reason)) return;
    pendingMoraleChecks.push({ baseType, reason });
  }

  function processPendingMoraleChecks(callback) {
    if (pendingMoraleChecks.length === 0) {
      callback();
      return;
    }

    let idx = 0;
    function doNext() {
      if (idx >= pendingMoraleChecks.length) {
        pendingMoraleChecks = [];
        callback();
        return;
      }
      const check = pendingMoraleChecks[idx++];
      executeMoraleCheck(check.baseType, check.reason, () => {
        setTimeout(doNext, 500);
      });
    }
    doNext();
  }

  function executeMoraleCheck(baseType, reason, done) {
    const tracker = monsterCasualtyTracker[baseType];
    if (!tracker) { done(); return; }

    const sample = activeCombatants.find(c => !c.isPc && c.hp > 0 && !c.isDead && !c.isFleeing && c.name.replace(/\s*\d+$/, '').trim() === baseType);
    if (!sample) { done(); return; }

    let baseMorale = sample.morale || 7;
    // SRD: moral 12 = lucha hasta la muerte y nunca tira; moral 2 = no lucha, no hay tirada.
    if (baseMorale >= 12 || baseMorale <= 2) { done(); return; }
    let mod = 0;
    let reasonText = '';

    if (reason === 'first_death') { reasonText = 'Primera baja'; mod = 0; }
    else if (reason === 'half_dead') { reasonText = '50% de bajas'; mod = 0; }
    else if (reason === 'leader_death') {
      reasonText = 'Muerte del líder';
      const hasLeader = activeCombatants.some(c => !c.isPc && c.hp > 0 && c.isLeader && c.name.replace(/\s*\d+$/, '').trim() === baseType);
      // No está en el SRD: el árbitro puede ajustar la moral entre -2 y +2 según la situación.
      // Se le pregunta cada vez en lugar de aplicarlo a ciegas.
      if (!hasLeader && confirm(`Ha caído el líder de ${baseType}.\n\n¿Aplicar -2 a su moral en este chequeo?\n(Aceptar = -2 · Cancelar = sin ajuste)`)) mod = -2;
    }

    if (baseMorale === 2 || baseMorale === 12) mod = 0;

    const effectiveMorale = Math.max(2, Math.min(12, baseMorale + mod));

    const r1 = Math.floor(Math.random() * 6) + 1;
    const r2 = Math.floor(Math.random() * 6) + 1;
    const total = r1 + r2;
    const passed = (total <= effectiveMorale);

    let msg = passed
      ? `Supera Moral (${total} <= ${effectiveMorale}). Continúa luchando.`
      : `FALLA MORAL (${total} > ${effectiveMorale}). Huye o se rinde.`;

    if (mod !== 0) {
      msg += ` [Moral base ${baseMorale}, ajuste ${mod > 0 ? '+' : ''}${mod}]`;
    }

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[MORAL ${reasonText}] ${baseType} -> ${r1}+${r2}=${total} vs ${effectiveMorale}: ${passed ? 'Resiste' : 'HUYE'}`, passed ? 'sys-msg' : 'alert-msg');
      DMApp.updateLiveHUD(`Moral ${baseType} (${reasonText}): ${passed ? 'Resiste' : 'HUYE'}`, passed ? 'success' : 'failure');
    }

    if (passed) {
      tracker.moraleChecksPassed++;   // SRD: con dos tiradas superadas pelean hasta morir, sin más chequeos
    } else {
      activeCombatants.forEach(c => {
        if (!c.isPc && c.hp > 0 && c.name.replace(/\s*\d+$/, '').trim() === baseType) {
          c.isFleeing = true;
          c.fleeAnnounced = false;
          c.hasActed = true;
          c.plannedAction = { type: 'flee' };
        }
      });
    }

    broadcastNarrative(
      `CHEQUEO DE MORAL: ${baseType} (${reasonText})`,
      `Moral: <b>${effectiveMorale}</b>${mod !== 0 ? ` (base ${baseMorale} ${mod > 0 ? '+' : ''}${mod})` : ''}<br>Tirada: ${r1} + ${r2} = <b>${total}</b>`,
      msg,
      [{ faces: 6, result: r1 }, { faces: 6, result: r2 }]
    );

    done();
  }

  function resetSideBudgets(side) {
    activeCombatants.forEach(c => sanitizeCombatant(c));

    if (side === 'pcs' || side === 'both') {
      const players = typeof DMNetwork !== 'undefined' ? DMNetwork.getPlayersData() : {};
      activeCombatants.forEach(c => {
        if (c.isPc) {
          c.hasActed = false;
          c.plannedAction = null;
          const pData = c.peerId ? players[c.peerId] : null;
          const speed = pData && parseInt(pData.speed) > 0 ? parseInt(pData.speed) : DEFAULT_ENCOUNTER_SPEED_FT;

          const decl = c.peerId ? playerDeclarations[c.peerId] : null;
          if (decl && decl.type === 'spell') {
            c.movementTotal = speed;
            c.movementRemaining = 0;
          } else if (decl && decl.type === 'retreat') {
            c.movementTotal = speed;
            c.movementRemaining = Math.floor(speed / 2);
          } else {
            c.movementTotal = speed;
            c.movementRemaining = speed;
          }
          c.roundStartX = c.x;
          c.roundStartY = c.y;
          c.movementRevealed = false;
          c.movedThisTurn = false;
        }
      });
    }

    if (side === 'monsters' || side === 'both') {
      activeCombatants.forEach(c => {
        if (!c.isPc) {
          c.hasActed = false;
          c.plannedAction = null;
          const decl = monsterDeclarations[c.id];
          if (decl && decl.type === 'spell') {
            c.movementRemaining = 0;
          } else if (decl && decl.type === 'retreat') {
            c.movementRemaining = Math.floor((c.movementTotal || DEFAULT_ENCOUNTER_SPEED_FT) / 2);
          } else {
            c.movementRemaining = c.movementTotal || DEFAULT_ENCOUNTER_SPEED_FT;
          }
          c.roundStartX = c.x;
          c.roundStartY = c.y;
          c.movementRevealed = false;
          c.movedThisTurn = false;
        }
      });
    }

    checkAutoEndTurn();
  }

  function checkAutoEndTurn() {
    if (!isCombatActive || isResolvingQueue) return;
    if (roundPhase !== 'side1_input' && roundPhase !== 'side2_input') return;
    if (currentCombatTurn !== 'pcs') {
      updateTurnButtonUI();
      return;
    }

    const players = typeof DMNetwork !== 'undefined' ? DMNetwork.getPlayersData() : {};
    // Solo bloquean el asalto los PJ que de verdad pueden actuar: jugador conectado, en pie y
    // despierto. Antes se esperaba también a fichas sin jugador (aliados del árbitro, restos de
    // desconexiones...), que nunca confirman nada, y el turno no se resolvía jamás.
    let members = activeCombatants.filter(c => c.hp > 0 && c.isPc && !c.isNpcAlly && !c.isAsleep && !c.isParalyzed && !c.isPetrified && c.peerId && players[c.peerId] && players[c.peerId].isConnected !== false);
    members = members.concat(activeCombatants.filter(c => c.isNpcAlly && c.hp > 0 && !c.isDead && !c.isFleeing && !c.isAsleep && !c.isParalyzed && !c.isPetrified));

    if (members.length === 0) {
      endCombatTurn();
      return;
    }
    const allActed = members.every(c => c.hasActed);
    if (allActed) {
      endCombatTurn();
    } else {
      updateTurnButtonUI();
    }
  }

  function confirmMonsterTurn() {
    if (!isCombatActive || isResolvingQueue) return;
    if (roundPhase !== 'side1_input' && roundPhase !== 'side2_input') return;
    if (currentCombatTurn === 'pcs') {
      // El árbitro puede forzar la resolución del turno de los aliados si alguien se ha quedado
      // sin confirmar (desconexión, error...). Quien no confirmó pierde su acción.
      activeCombatants.forEach(c => { if (c.isPc && c.hp > 0 && !c.hasActed) c.hasActed = true; });
      if (typeof DMApp !== 'undefined') DMApp.logEvent('[TURNO FORZADO] El árbitro resuelve el turno de los aliados sin esperar a los que faltaban.', 'sys-msg');
      endCombatTurn();
      return;
    }
    if (currentCombatTurn !== 'monsters') return;
    // Confirmar cierra también a los enemigos que el DM ha dejado sin una acción
    // concreta: quedan marcados como "ya actuaron" y no bloquean el asalto.
    activeCombatants.forEach(c => {
      if (!c.isPc && c.hp > 0 && !c.hasActed) c.hasActed = true;
    });
    endCombatTurn();
  }

  function cancelAllMonsterPlans() {
    if (!isCombatActive || isResolvingQueue) return;
    if (roundPhase !== 'side1_input' && roundPhase !== 'side2_input') return;
    if (currentCombatTurn !== 'monsters') return;

    activeCombatants.forEach(c => {
      if (!c.isPc) {
        c.hasActed = false;
        c.plannedAction = null;
        c.x = c.roundStartX;
        c.y = c.roundStartY;
        c.movementRemaining = c.movementTotal;
        c.movementSpentThisRound = 0;
        c.movedThisTurn = false;
        c.autoRetreatBonus = false;
      }
    });
    selectedMonsterId = null;

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent('[TURNO CANCELADO] Se han borrado todos los objetivos de los enemigos de este asalto.', 'sys-msg');
    }

    updateTurnButtonUI();
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function notifyTurnChange() {
    showTurnBanner(currentCombatTurn);
    if (typeof DMNetwork === 'undefined' || !DMNetwork.sendToAll) return;
    const isPcActive = (currentCombatTurn === 'pcs' || currentCombatTurn === 'both');

    DMNetwork.sendToAll({
      type: 'COMBAT_START_SIDE_TURN',
      payload: {
        side: currentCombatTurn,
        round: roundNumber,
        isPlayerTurn: isPcActive,
        msg: isPcActive
          ? `Turno de Aventureros (Asalto ${roundNumber}). Planificad movimiento y objetivo.`
          : `Turno de Enemigos (Asalto ${roundNumber}). El Árbitro está planificando.`
      }
    });
  }

  function showTurnBanner(side) {
    const banner = document.getElementById('dm-turn-banner');
    if (!banner) return;
    const isPc = (side === 'pcs' || side === 'both');
    // Asimétrico respecto al banner que reciben los jugadores (ver showTurnBanner en
    // multiplayer.js): el árbitro controla a los enemigos, así que su "turno propio"
    // es el de los enemigos, no el de los PJ. Antes decía "ES VUESTRO TURNO" también
    // aquí, como si el árbitro fuera uno de los jugadores.
    const text = isPc ? 'ES EL TURNO DE LOS ALIADOS' : 'ES TU TURNO';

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

  function updateTurnButtonUI() {
    const badge = document.getElementById('dm-turn-indicator-badge');
    const confirmBtn = document.getElementById('btn-dm-confirm-turn');
    const cancelBtn = document.getElementById('btn-dm-cancel-turn');
    const resumeBtn = document.getElementById('btn-dm-resume-combat');
    const openDeclBtn = document.getElementById('btn-dm-open-declarations');
    if (!badge || !confirmBtn || !cancelBtn) return;

    if (!isCombatActive) {
      const activePcs = activeCombatants.filter(c => c.isPc && c.hp > 0);
      const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
      const canResume = activePcs.length > 0 && activeMonsters.length > 0;

      badge.innerText = canResume ? "COMBATE PAUSADO" : "COMBATE INACTIVO";
      badge.style.background = canResume ? '#856404' : "#555";
      confirmBtn.style.display = 'none';
      cancelBtn.style.display = 'none';
      if (openDeclBtn) openDeclBtn.style.display = 'none';
      if (resumeBtn) resumeBtn.style.display = canResume ? 'inline-flex' : 'none';
      return;
    }

    if (resumeBtn) resumeBtn.style.display = 'none';

    if (roundPhase === 'declaration') {
      const playersData = typeof DMNetwork !== 'undefined' ? DMNetwork.getPlayersData() : {};
      const connectedCount = Object.keys(playersData).filter(id => playersData[id].isConnected !== false).length;
      const currentCount = Object.keys(playerDeclarations).length;
      badge.innerText = `DECLARACIONES (${currentCount}/${connectedCount})`;
      badge.style.background = '#856404';
      confirmBtn.style.display = 'none';
      cancelBtn.style.display = 'none';
      if (openDeclBtn) openDeclBtn.style.display = 'inline-flex';
    } else if (roundPhase === 'initiative') {
      badge.innerText = "INICIATIVA...";
      badge.style.background = '#0056b3';
      confirmBtn.style.display = 'none';
      cancelBtn.style.display = 'none';
      if (openDeclBtn) openDeclBtn.style.display = 'none';
    } else if (roundPhase === 'side1_input' || roundPhase === 'side2_input') {
      if (openDeclBtn) openDeclBtn.style.display = 'none';
      if (currentCombatTurn === 'pcs') {
        const activePcCount = activeCombatants.filter(c => c.isPc && c.hp > 0 && !c.isParalyzed && !c.isPetrified).length;
        const actedPcCount = activeCombatants.filter(c => c.isPc && c.hp > 0 && !c.isParalyzed && !c.isPetrified && c.hasActed).length;
        badge.innerText = `TURNO ALIADOS (${actedPcCount}/${activePcCount})`;
        badge.style.background = 'var(--hp-green)';
        confirmBtn.style.display = 'inline-flex';
        confirmBtn.title = 'Forzar la resolución del turno de los aliados';
        cancelBtn.style.display = 'none';
      } else {
        const activeMCount = activeCombatants.filter(c => !c.isPc && c.hp > 0).length;
        const actedMCount = activeCombatants.filter(c => !c.isPc && c.hp > 0 && c.hasActed).length;
        badge.innerText = `TURNO ENEMIGO (${actedMCount}/${activeMCount})`;
        badge.style.background = '#b71c1c';
        confirmBtn.title = 'Confirmar el turno de los enemigos';
        confirmBtn.style.display = 'inline-flex';
        cancelBtn.style.display = 'inline-flex';
      }
    } else {
      if (openDeclBtn) openDeclBtn.style.display = 'none';
      badge.innerText = "RESOLVIENDO ASALTO...";
      badge.style.background = "#333";
      confirmBtn.style.display = 'none';
      cancelBtn.style.display = 'none';
    }
  }

  function handlePlayerDisconnection(peerId) {
    const pc = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId));
    if (!pc || !isCombatActive) return;
    pc.hasActed = true;
    pc.plannedAction = null;
    pc.movementRevealed = true;
    if (roundPhase === 'declaration') {
      delete playerDeclarations[peerId];
      checkAutoInitiative();
    } else {
      checkAutoEndTurn();
    }
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function handlePlayerMoveToken(peerId, payload) {
    if (!payload) return;
    const pc = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId));
    if (!pc || pc.hp <= 0) return;

    // El movimiento del PJ llega desde su propia ficha. Solo se acepta durante
    // la fase de entrada del bando de aventureros y antes de que ese PJ haya
    // confirmado su acción. Así el token sí puede moverse en combate, pero no
    // puede alterar el orden autoritativo una vez cerrada su acción.
    if (isCombatActive) {
      if ((roundPhase !== 'side1_input' && roundPhase !== 'side2_input') || currentCombatTurn !== 'pcs' || pc.hasActed) return;
    }

    const oldX = pc.x;
    const oldY = pc.y;
    const newX = Number(payload.x);
    const newY = Number(payload.y);
    if (!Number.isFinite(newX) || !Number.isFinite(newY)) return;

    if (isCombatActive) {
      const diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));
      const col = Math.max(0, pxToCol(newX + diameter / 2));
      const row = Math.max(0, pxToRow(newY + diameter / 2));
      const startCol = Math.max(0, pxToCol(oldX + diameter / 2));
      const startRow = Math.max(0, pxToRow(oldY + diameter / 2));
      const cellSteps = Math.max(Math.abs(col - startCol), Math.abs(row - startRow));
      const feetMoved = Math.round(cellSteps * gridScaleFeet);
      const limit = (pc.movementRemaining !== undefined) ? pc.movementRemaining : pc.movementTotal;
      if (feetMoved > limit) return;
      pc.movementRemaining = Math.max(0, limit - feetMoved);
      pc.movementSpentThisRound = (pc.movementSpentThisRound || 0) + feetMoved;
    }

    pc.x = newX;
    pc.y = newY;
    checkAutoRetreatStatus(pc);

    recalculateAllDistancesFromGrid();
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function handlePlayerChangeZone(peerId, payload) {
    if (!payload) return;
    const pc = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId));
    if (!pc) return;

    pc.zone = payload.zone !== undefined ? payload.zone : pc.zone;
    recalculateAllDistancesFromGrid();
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function handlePlayerCancelTurn(peerId) {
    const ack = (ok, msg) => {
      if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) {
        DMNetwork.sendToPlayer(peerId, { type: 'TURN_CANCEL_ACK', payload: { ok, msg: msg || '' } });
      }
    };
    if (!isCombatActive || isResolvingQueue || (roundPhase !== 'side1_input' && roundPhase !== 'side2_input') || currentCombatTurn !== 'pcs') {
      ack(false, 'Ya se está resolviendo el turno: no se puede cancelar.');
      return;
    }

    const pc = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId));
    if (!pc) { ack(false, 'No se encuentra tu ficha en el combate.'); return; }

    pc.hasActed = false;
    pc.plannedAction = null;
    pc.x = pc.roundStartX;
    pc.y = pc.roundStartY;
    pc.movementRemaining = pc.movementTotal;
    pc.movementSpentThisRound = 0;
    pc.autoRetreatBonus = false;
    pc.movementRevealed = false;

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[TURNO CANCELADO] ${pc.name} deshace su acción y vuelve al punto de inicio de ronda.`, 'sys-msg');
    }
    ack(true);

    updateTurnButtonUI();
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function handlePlayerEndTurn(peerId, actionPayload = null) {
    const pc = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId));
    if (!pc) return;

    const ap = actionPayload || null;
    const hasTarget = !!(ap && ap.targetId);

    // Una acción con objetivo se valida (alcance, cobertura...). Si se rechaza, el jugador recibe
    // ATTACK_INVALID y su turno NO se cierra.
    if (hasTarget && (!pc.plannedAction || pc.plannedAction.targetId !== ap.targetId)) {
      handlePlayerChooseTarget(peerId, ap);
    }
    if (hasTarget && ['melee', 'missile', 'spell'].includes(ap.type) && !pc.plannedAction) return;

    if (ap && ap.type === 'turn_undead') {
      pc.plannedAction = {
        type: 'turn_undead',
        clericLevel: parseInt(ap.clericLevel) || 1,
        turnTable: Array.isArray(ap.turnTable) ? ap.turnTable : [],
        turnMod: parseInt(ap.turnMod) || 0
      };
    } else if (hasTarget && pc.plannedAction) {
      ['backstab', 'reqAmmo', 'thrownKey'].forEach(k => {
        if (ap[k] !== undefined && ap[k] !== null) pc.plannedAction[k] = ap[k];
      });
    } else {
      // Sin objetivo (solo moverse o decidir no atacar): el turno se cierra sin acción ofensiva.
      // Antes este caso se descartaba en silencio y el aliado se quedaba "esperando" para siempre.
      pc.plannedAction = null;
    }

    pc.hasActed = true;

    updateTurnButtonUI();
    renderGrid();
    broadcastCombatState();
    checkAutoEndTurn();
  }

  function endCombatTurn() {
    if (!isCombatActive || isResolvingQueue) return;

    clearMovementRange();

    if (roundPhase === 'declaration') {
      const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
      const missingMonsters = activeMonsters.filter(m => !monsterDeclarations[m.id]);

      const playersData = (typeof DMNetwork !== 'undefined') ? DMNetwork.getPlayersData() : {};
      const connectedPCIds = Object.keys(playersData).filter(id => playersData[id].isConnected !== false && !isPeerDeadPc(id));
      const missingPCs = connectedPCIds.filter(pid => !playerDeclarations[pid]);

      if (missingMonsters.length > 0) {
        openMonsterDeclarationModal();
        if (typeof DMApp !== 'undefined') {
          DMApp.updateLiveHUD(`Faltan ${missingMonsters.length} enemigo(s) por declarar.`, 'failure');
        }
        return;
      }
      if (missingPCs.length > 0) {
        if (typeof DMApp !== 'undefined') {
          DMApp.updateLiveHUD(`Faltan ${missingPCs.length} jugador(es) por declarar.`, 'neutral');
        }
        return;
      }
      checkAutoInitiative();
      return;
    }

    if (roundPhase === 'side1_input') {
      roundPhase = 'side1_resolving';
      updateTurnButtonUI();
      resolveSideActions(currentCombatTurn, () => {
        const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
        const activePcs = activeCombatants.filter(c => c.isPc && c.hp > 0);

        if (activeMonsters.length === 0 || activePcs.length === 0) {
          finishCombat();
          return;
        }

        if (isFreeSurpriseRound) {
          isFreeSurpriseRound = false;
          roundNumber = 1;
          broadcastDeclarationRequest('both');
          _saveState();
          return;
        }

        roundPhase = 'side2_input';
        currentCombatTurn = roundSecondSide;
        selectedMonsterId = null;
        resetSideBudgets(currentCombatTurn);

        const sideName = currentCombatTurn === 'pcs' ? 'Aventureros' : 'Enemigos';
        if (typeof DMApp !== 'undefined') {
          DMApp.logEvent(`[ASALTO ${roundNumber}] Turno del 2º Bando: ${sideName}.`, 'sys-msg');
          DMApp.updateLiveHUD(`Asalto ${roundNumber}: Turno de ${sideName}`, currentCombatTurn === 'pcs' ? 'success' : 'failure');
        }

        notifyTurnChange();
        updateTurnButtonUI();
        renderCombatList();
        renderGrid();
        broadcastCombatState();
        _saveState();
      });

    } else if (roundPhase === 'side2_input') {
      roundPhase = 'side2_resolving';
      updateTurnButtonUI();
      resolveSideActions(currentCombatTurn, () => {
        const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
        const activePcs = activeCombatants.filter(c => c.isPc && c.hp > 0);

        if (activeMonsters.length === 0 || activePcs.length === 0) {
          finishCombat();
          return;
        }

        roundNumber++;
        // Aviso real de "asalto resuelto" a los jugadores: antes este mensaje solo
        // existía en el lado del jugador (multiplayer.js lo sabía recibir) pero el DM
        // nunca lo enviaba, así que ningún conjuro con duración en asaltos/rondas
        // caducaba jamás durante el propio combate.
        if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
          DMNetwork.sendToAll({ type: 'COMBAT_ROUND_RESOLUTION', payload: { round: roundNumber } });
        }
        broadcastDeclarationRequest('both');
        _saveState();
      });
    }
  }

  function finishCombat() {
    const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
    const victor = activeMonsters.length === 0 ? "Aventureros" : "Enemigos";

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[COMBATE FINALIZADO] Victoria para: ${victor}.`, 'sys-msg');
      DMApp.updateLiveHUD(`Combate finalizado. Victoria: ${victor}`, 'success');
    }
    isCombatActive = false;
    selectedMonsterId = null;
    roundPhase = 'declaration';
    broadcastCombatState();
    updateTurnButtonUI();
    renderGrid();

    // Un combate completo (independientemente de lo que dure en asaltos) ocupa 1
    // turno de exploración (10 min) en OSE. Se avanza el reloj automáticamente al
    // acabar, sin mostrar el modal de avisos (showModal=false) para no interrumpir
    // el mensaje de victoria de arriba.
    if (typeof DMNetwork !== 'undefined' && DMNetwork.masterAdvanceTime) {
      DMNetwork.masterAdvanceTime(10, false);
    }

    _saveState();
  }

  function reviveCombatant(id, hp) {
    const c = activeCombatants.find(x => x.id === id);
    if (!c) return;
    c.hp = Math.max(1, parseInt(hp) || 1);
    c.isDead = false;
    c.lootItems = [];

    const narrative = `${c.name} vuelve a levantarse.`;
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[REVIVIDO] ${narrative}`, 'sys-msg');
    broadcastNarrative('DE VUELTA AL COMBATE', narrative, narrative, []);

    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function resumeCombat() {
    if (isCombatActive) return;
    const activePcs = activeCombatants.filter(c => c.isPc && c.hp > 0);
    const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);
    if (activePcs.length === 0 || activeMonsters.length === 0) {
      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent('[AVISO] No se puede reanudar: falta gente en pie en algún bando.', 'alert-msg');
      }
      return;
    }
    isCombatActive = true;
    broadcastDeclarationRequest('both');
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[COMBATE REANUDADO] Asalto ${roundNumber} continúa.`, 'sys-msg');
    }
    renderCombatList();
    renderGrid();
  }

  function resolveSideActions(side, callback) {
    isResolvingQueue = true;
    const sideActors = activeCombatants.filter(c => (side === 'pcs' ? c.isPc : !c.isPc) && c.hp > 0 && !c.isParalyzed && !c.isPetrified);

    const movers = sideActors.filter(c => {
      const decl = c.isPc ? playerDeclarations[c.peerId] : monsterDeclarations[c.id];
      return (decl && (decl.type === 'retreat' || decl.type === 'flee')) || c.isFleeing;
    });

    const missiles = sideActors.filter(c => c.plannedAction && c.plannedAction.type === 'missile');
    // Expulsar no muertos (SRD) no es un conjuro: es una habilidad de clase que gasta la acción
    // del clérigo. Se resuelve en la fase de magia, antes del cuerpo a cuerpo.
    const turners = sideActors.filter(c => c.plannedAction && c.plannedAction.type === 'turn_undead');
    const spells = sideActors.filter(c => c.plannedAction && c.plannedAction.type === 'spell');
    const meleesAll = sideActors.filter(c => c.plannedAction && c.plannedAction.type === 'melee');
    const utility = sideActors.filter(c => c.plannedAction && (c.plannedAction.type === 'pickup' || c.plannedAction.type === 'loot'));

    // Armas "Lentas" del SRD: actúan en último lugar de la ronda (aproximación dentro de su bando).
    const meleesFast = meleesAll.filter(c => !(c.plannedAction && c.plannedAction.isSlowWeapon));
    const meleesSlow = meleesAll.filter(c => c.plannedAction && c.plannedAction.isSlowWeapon);

    const executionSequence = [
      ...movers.map(actor => ({ actor, action: { type: 'move_only' } })),
      ...utility.map(actor => ({ actor, action: actor.plannedAction })),
      ...missiles.map(actor => ({ actor, action: actor.plannedAction })),
      ...turners.map(actor => ({ actor, action: actor.plannedAction })),
      ...spells.map(actor => ({ actor, action: actor.plannedAction })),
      ...meleesFast.map(actor => ({ actor, action: actor.plannedAction })),
      ...meleesSlow.map(actor => ({ actor, action: actor.plannedAction }))
    ];

    if (typeof DMApp !== 'undefined' && executionSequence.length > 0) {
      const phaseNames = [];
      if (movers.length) phaseNames.push('movimiento');
      if (missiles.length) phaseNames.push('ataques a distancia');
      if (turners.length) phaseNames.push('expulsar no muertos');
      if (spells.length) phaseNames.push('conjuros');
      if (meleesAll.length) phaseNames.push('cuerpo a cuerpo');
      DMApp.logEvent(`[RESOLUCIÓN OSE] ${side === 'pcs' ? 'Aventureros' : 'Enemigos'}: ${phaseNames.join(' → ')}.`, 'sys-msg');
    }

    function executeNext(index) {
      if (index >= executionSequence.length) {
        // No se pasa de turno (ni se muestra el cartel del siguiente bando) hasta que el árbitro
        // ha cerrado la última tirada que sigue en pantalla.
        whenDmNarrativeIdle(() => runPendingMoraleThen(() => {
          sideActors.forEach(c => { c.movementRevealed = true; });
          broadcastCombatState();
          isResolvingQueue = false;
          if (callback) callback();
        }));
        return;
      }

      const item = executionSequence[index];
      let advanced = false;
      const advance = () => {
        if (advanced) return;
        advanced = true;
        whenDmNarrativeIdle(() => runPendingMoraleThen(() => setTimeout(() => executeNext(index + 1), 300)));
      };
      try {
        executeActionStep(item.actor, item.action, advance);
      } catch (err) {
        // Un error en una acción no puede dejar el asalto bloqueado para siempre.
        console.error('[COMBATE] Error resolviendo una acción:', err);
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[ERROR] No se pudo resolver la acción de ${item.actor.name}: ${err && err.message}`, 'alert-msg');
        advance();
      }
    }

    executeNext(0);
  }

  function getCellDistance(c1, c2) {
    const dx = Math.abs(pxToCol(c1.x + gridCellSizePx / 2) - pxToCol(c2.x + gridCellSizePx / 2));
    const dy = Math.abs(pxToRow(c1.y + gridCellSizePx / 2) - pxToRow(c2.y + gridCellSizePx / 2));
    return Math.max(dx, dy);
  }

  function executeActionStep(actor, action, stepDone) {
    if (actor.hp <= 0 && action.type !== 'spell_interrupted') {
      stepDone();
      return;
    }

    if (action.type === 'move_only') {
      actor.movementRevealed = true;
      // Quien ya huyó (moral o expulsión) no vuelve a "huir" ante todos cada asalto: ya se contó.
      if (actor.isFleeing && actor.fleeAnnounced) {
        renderGrid();
        broadcastCombatState();
        setTimeout(stepDone, 50);
        return;
      }
      if (actor.isFleeing) actor.fleeAnnounced = true;
      const label = actor.isFleeing ? 'huye' : 'se retira';
      const narrative = `${actor.name} ${label}.`;
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MOVIMIENTO] ${narrative}`, 'sys-msg');
      broadcastNarrative(label === 'huye' ? 'HUIDA' : 'RETIRADA', narrative, narrative, []);
      renderCombatList();
      renderGrid();
      broadcastCombatState();
      setTimeout(stepDone, 400);
      return;
    }

    if (action.type === 'pickup') {
      if (action.itemId === 'ALL') {
        resolvePickupAllRequest(actor.peerId);
      } else {
        resolvePickupRequest(actor.peerId, { itemId: action.itemId });
      }
      setTimeout(stepDone, 600);
      return;
    }

    if (action.type === 'loot') {
      resolveLootRequest(actor.peerId, { deadId: action.deadId, itemName: action.itemName, items: action.items });
      setTimeout(stepDone, 600);
      return;
    }

    if (action.type === 'turn_undead') {
      resolveTurnUndead(actor, action);
      stepDone();
      return;
    }

    let target = activeCombatants.find(c => c.id === action.targetId || (c.isPc && (c.peerId === action.targetId || c.id === 'pc_' + action.targetId)));

    if (action.type === 'spell') {
      // El conjuro queda gastado en la ficha del lanzador (lo haya lanzado o lo haya perdido
      // por una interrupción). Antes la ficha nunca se enteraba y se podía repetir sin límite.
      if (actor.isPc && actor.peerId && typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) {
        DMNetwork.sendToPlayer(actor.peerId, { type: 'SPELL_CAST_CONFIRMED', payload: { spellName: action.spellName || '' } });
      }
      if (actor.damageTakenThisRound > 0 || actor.saveFailedThisRound) {
        const spName = action.spellName || "el conjuro";
        const cause = actor.damageTakenThisRound > 0 ? 'el daño recibido' : 'una salvación fallida';
        const narrative = `${actor.name} intentaba canalizar ${spName}, pero ${cause} interrumpe su concentración y el hechizo se disipa. El conjuro desaparece de su memoria.`;
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[CONJURO INTERRUMPIDO] ${narrative}`, 'alert-msg');
        broadcastNarrative('CONJURO INTERRUMPIDO', `${actor.name} fue distraído antes de actuar`, narrative, [{ faces: 20, result: 1 }]);

        if (actor.isPc && actor.peerId && typeof DMNetwork !== 'undefined') {
          DMNetwork.sendToPlayer(actor.peerId, {
            type: 'SPELL_INTERRUPTED',
            payload: { spellName: spName, msg: narrative }
          });
        }
        stepDone();
        return;
      }

      const spName = action.spellName || "Magia";
      const kind = action.effectKind || 'damage';
      let narrative = '';
      let breakdown = '';
      let diceArray = [{ faces: 6, result: 6 }];

      if (kind === 'sleep') {
        if (target && !target.isDead) {
          // Dormir (SRD, texto exacto): "Una única criatura: de 4+1 Dados de Golpe [o
          // menos]". Sin salvación, pero no hace nada por encima de ese límite. Los PJ
          // no tienen nivel guardado en los datos de combate, así que se pregunta al
          // DM en vez de adivinarlo.
          let hdOk;
          if (target.isPc) {
            hdOk = confirm(`Dormir solo afecta a una única criatura de hasta 4 Dados de Golpe (nivel de personaje equivalente).\n\n¿${target.name} tiene nivel 4 o menos?`);
          } else {
            const dgText = (target.fullStats && target.fullStats.dg) || '';
            const match = String(dgText).match(/^(\d+)/);
            const hd = match ? parseInt(match[1], 10) : 1;
            hdOk = hd <= 4;
          }

          if (!hdOk) {
            narrative = `${actor.name} lanza ${spName} sobre ${target.name}, pero tiene demasiados Dados de Golpe y no le afecta.`;
            breakdown = 'Dormir (SRD): una única criatura de hasta 4+1 Dados de Golpe. Sin salvación, pero sin efecto por encima de ese límite.';
            diceArray = [];
          } else {
            const durationTurns = parseAndRollDice('4d4');
            target.isAsleep = true;
            narrative = `${actor.name} lanza ${spName} sobre ${target.name}, que se desploma en un sueño mágico durante ${durationTurns} turnos y queda indefenso.`;
            breakdown = `Sin tirada de salvación. Duración: 4d4 turnos = <b>${durationTurns}</b> turnos (antes si recibe daño o alguien lo despierta a golpes).`;
            diceArray = [{ faces: 4, result: Math.min(4, durationTurns) }];
            if (target.isPc && target.peerId && typeof DMNetwork !== 'undefined') {
              DMNetwork.sendToPlayer(target.peerId, {
                type: 'SPELL_INTERRUPTED',
                payload: { spellName: spName, msg: `${actor.name} te ha lanzado ${spName}. Caes en un sueño mágico durante ${durationTurns} turnos y quedas indefenso hasta que alguien te despierte o recibas daño.` }
              });
            }
          }
        } else {
          narrative = `${actor.name} lanza ${spName}, pero no hay un objetivo válido sobre el que surta efecto.`;
        }
      } else if (kind === 'paralyze' || kind === 'petrify') {
        const res = kind === 'paralyze' ? applyParalysis(actor, target, spName, action.which) : applyPetrify(actor, target, spName);
        narrative = res.n;
        breakdown = res.b;
        diceArray = res.dice;
      } else if (kind === 'heal') {
        let healed = 0;
        if (action.dmgFormula) healed = parseAndRollDice(action.dmgFormula);
        if (target && !target.isDead) {
          const before = target.hp;
          target.hp = Math.min(target.maxHp, target.hp + healed);
          const actualHealed = target.hp - before;
          if (target.isPc) syncAuthoritativePlayerHp(target);
          narrative = `${actor.name} canaliza ${spName} sobre ${target.name}, curando ${actualHealed} PG.`;
          breakdown = `Fórmula: ${action.dmgFormula} = <b>${healed}</b> PG (${actualHealed} PG efectivos)`;
          diceArray = [{ faces: 6, result: healed || 6 }];
          if (target.isPc && target.peerId && typeof DMNetwork !== 'undefined') {
            DMNetwork.sendToPlayer(target.peerId, {
              type: 'DAMAGE_INFLICTED',
              payload: { attackerName: actor.name, damage: -actualHealed, msg: `${actor.name} te ha lanzado ${spName} curándote ${actualHealed} PG.` }
            });
          }
        } else {
          narrative = `${actor.name} lanza ${spName}, pero no hay un objetivo válido sobre el que surta efecto.`;
        }
      } else if (kind === 'utility' && buildSpellEffectPreset(spName)) {
        const eff = buildSpellEffectPreset(spName);
        const tgt = target || actor;
        const isDebuff = eff.type === 'debuff';
        const tg = `${eff.duration} turno${eff.duration === 1 ? '' : 's'}`;
        const mods = [eff.ac ? `CA ${eff.ac > 0 ? '+' : ''}${eff.ac}` : '', eff.atk ? `ataque ${eff.atk > 0 ? '+' : ''}${eff.atk}` : '', eff.dmg ? `daño ${eff.dmg > 0 ? '+' : ''}${eff.dmg}` : '', eff.save ? `TS ${eff.save > 0 ? '+' : ''}${eff.save}` : ''].filter(Boolean).join(', ');
        if (tgt.isPc && tgt.peerId && typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) {
          DMNetwork.sendToPlayer(tgt.peerId, { type: 'APPLY_EFFECT', payload: { casterName: actor.name, effect: eff } });
        } else {
          tgt.effects = (tgt.effects || []).concat([eff]);
        }
        narrative = isDebuff
          ? `${actor.name} lanza ${spName} sobre ${tgt.name}: un halo de mala fortuna lo envuelve (${mods || 'efecto'} durante ${tg}).`
          : `${actor.name} lanza ${spName}${tgt === actor ? '' : ' sobre ' + tgt.name}: ${tgt.name} queda protegido por la magia (${mods || 'efecto'} durante ${tg}).`;
        breakdown = `Efecto: <b>${eff.name}</b> · ${mods || 'sin modificadores numéricos'} · ${tg}`;
        diceArray = [];
      } else if (kind === 'utility') {
        narrative = target
          ? `${actor.name} lanza ${spName} sobre ${target.name}. Este conjuro no tiene un efecto numérico directo: revisa su descripción para aplicarlo manualmente.`
          : `${actor.name} lanza ${spName}. Este conjuro no tiene un efecto numérico directo: revisa su descripción para aplicarlo manualmente.`;
        breakdown = 'Sin tirada asociada.';
        diceArray = [];
      } else {
        // damage (por defecto)
        let dmg = 0;
        if (action.dmgFormula) {
          dmg = parseAndRollDice(action.dmgFormula);
        }

        if (target && dmg > 0 && !target.isDead) {
          target.hp = Math.max(0, target.hp - dmg);
          target.damageTakenThisRound += dmg;
          if (target.isPc) syncAuthoritativePlayerHp(target);
          wakeCombatantIfAsleep(target);
          if (target.isPc && target.peerId && typeof DMNetwork !== 'undefined') {
            DMNetwork.sendToPlayer(target.peerId, {
              type: 'DAMAGE_INFLICTED',
              payload: { attackerName: actor.name, damage: dmg, msg: `${actor.name} te ha lanzado ${spName} infligiéndote ${dmg} PG.` }
            });
          }
          if (target.hp <= 0 && !target.isPc) {
            announceDeathAndCreateLoot(target);
          }
        }

        narrative = target
          ? `${actor.name} desata ${spName} sobre ${target.name}${dmg > 0 ? ` causando ${dmg} de daño` : ''}.`
          : `${actor.name} lanza ${spName}.`;
        if (target && target.hp <= 0) narrative += ` ¡${target.name} cae derrotado!`;
        breakdown = action.dmgFormula ? `Fórmula: ${action.dmgFormula} = <b>${dmg}</b> de daño` : 'Sin fórmula de daño asociada.';
        diceArray = [{ faces: 6, result: dmg || 6 }];
      }

      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MAGIA] ${narrative}`, 'sys-msg');
      renderCombatList();
      renderGrid();
      broadcastCombatState();
      broadcastNarrative(`CONJURO: ${spName}`, breakdown || `${actor.name} lanza ${spName}`, narrative, diceArray);
      stepDone();
      return;
    }

    if (!target || target.hp <= 0) {
      // El objetivo ya había caído cuando le tocó actuar a este atacante: ataca al aire o al
      // cadáver, y se novela al llegar su turno. Sin tirada, sin redirigir el golpe a otro.
      const corpse = target ? target.name : 'su objetivo';
      const verb = action.type === 'missile' ? 'dispara' : 'golpea';
      const variants = target ? [
        `${actor.name} ${verb} sobre el cuerpo de ${corpse}, que ya ha caído: el golpe se pierde en vano.`,
        `${actor.name} descarga su ataque contra ${corpse}, pero ya no es más que un cadáver.`,
        `${actor.name} no llega a tiempo: ${corpse} ya yace en el suelo y su ataque solo hiere el aire.`
      ] : [
        `${actor.name} ataca al aire: su objetivo ya no está.`
      ];
      const lost = variants[Math.floor(Math.random() * variants.length)];
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[ATAQUE EN VANO] ${lost}`, 'sys-msg');
      // El proyectil ya salió: la munición se gasta igualmente.
      if (action.type === 'missile') {
        if (actor.isPc && actor.peerId && typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) {
          DMNetwork.sendToPlayer(actor.peerId, { type: 'MISSILE_FIRED', payload: { reqAmmo: action.reqAmmo || null, thrownKey: action.thrownKey || null } });
        } else if (!actor.isPc || actor.isNpcAlly) {
          try { refreshNpcEquipment(actor); consumeNpcMissile(actor, action); refreshNpcEquipment(actor); } catch (e) { console.error(e); }
        }
      }
      broadcastNarrative(`ATAQUE EN VANO: ${actor.name}`, `Objetivo: ${corpse} (ya caído)`, lost, []);
      stepDone();
      return;
    }

    let targetAC = target.ac || 10;
    let attackBonus = action.ba || 0;
    const attackParts = [];
    if (attackBonus) attackParts.push({ label: 'ataque', val: attackBonus });
    let backstab = false;
    let fleeNote = '';
    let coverNote = '';
    let rangeNote = '';

    // Alcance corto/medio/largo (+1/0/-1), ya calculado y fijado al planificar el
    // ataque (planMonsterAttackOnPc / initAttackOnEnemyToken), para no depender de
    // que el objetivo siga exactamente en el mismo sitio al resolverse.
    if (action.type === 'missile' && action.rangeMod) {
      attackBonus += action.rangeMod;
      attackParts.push({ label: `alcance (${action.rangeLabel})`, val: action.rangeMod });
      rangeNote = ` [${action.rangeLabel}: ${action.rangeMod > 0 ? '+' : ''}${action.rangeMod}]`;
    }

    if (actor.isPc && actor.peerId && action.type === 'missile' && typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) {
      DMNetwork.sendToPlayer(actor.peerId, { type: 'MISSILE_FIRED', payload: { reqAmmo: action.reqAmmo || null, thrownKey: action.thrownKey || null } });
    }

    if (actor.isPc && actor.peerId && action.type === 'missile' && action.thrownKey) {
      const W = { 'daga': 10, 'daga de plata': 10, 'hacha de mano': 30, 'jabalina': 20, 'lanza': 30 };
      const k = String(action.thrownKey).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      registerGroundItem(actor.peerId, { charName: actor.name, itemName: action.thrownKey, weight: W[k] || 10, targetId: target.id, originZone: actor.zone });
    }

    // Consumo de munición y armas arrojadizas (Monstruos): cuenta flechas/virotes/piedras
    // del inventario (también "Carcaj (20 flechas)") y no deja disparar sin munición.
    if ((!actor.isPc || actor.isNpcAlly) && action.type === 'missile') {
      refreshNpcEquipment(actor);
      const used = consumeNpcMissile(actor, action);
      if (!used.ok) {
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MUNICIÓN] ${actor.name} intentó disparar/arrojar pero no le queda munición (${used.ammo || 'el arma'}). El ataque se pierde.`, 'alert-msg');
        stepDone();
        return;
      }
      fleeNote += used.note || '';
      if (used.dropped && typeof DMCombat !== 'undefined' && DMCombat.registerGroundItem) {
        DMCombat.registerGroundItem('DM', {
          charName: actor.name,
          itemName: used.dropped,
          weight: 10,
          targetId: target.id,
          originZone: actor.zone
        });
      }
      refreshNpcEquipment(actor);
    }

    if (target.isFleeing || target.autoRetreatBonus || (target.plannedAction && target.plannedAction.type === 'flee')) {
      const distCells = getCellDistance(actor, target);
      if (distCells <= 1) {
        attackBonus += 2;
        attackParts.push({ label: 'objetivo en retirada', val: 2 });
        fleeNote = ' [Retirada: +2 al ataque';
        // "...e ignora cualquier bonificador de CA por escudo" (SRD). El escudo baja
        // la CA ascendente, así que ignorarlo la SUBE en la misma cantidad para este
        // ataque (más fácil de impactar), sin tocar la CA real del objetivo.
        if (target.shieldBonus) {
          targetAC -= target.shieldBonus;
          fleeNote += `, ignora +${target.shieldBonus} de escudo`;
        }
        fleeNote += ']';
      }
    }

    // Cobertura: penaliza a quien dispara, no cambia la CA del objetivo. Solo aplica
    // a ataques a distancia (el SRD deja el valor a criterio del Árbitro; el DM ya la
    // habrá fijado en el modal de Cobertura). La cobertura total ya debería impedir
    // seleccionar el objetivo desde el modal/aviso de confirmación; esto es un
    // segundo seguro por si acaba llegando aquí igualmente.
    if (action.type === 'missile' && target.coverLevel && target.coverLevel !== 'none') {
      if (target.coverLevel === 'total') {
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[ACCIÓN FALLIDA] ${target.name} tiene cobertura total: no se le puede alcanzar a distancia.`, 'alert-msg');
        stepDone();
        return;
      }
      const COVER_PENALTIES = { partial: -2, heavy: -4 };
      const pen = COVER_PENALTIES[target.coverLevel] || 0;
      attackBonus += pen;
      attackParts.push({ label: 'cobertura', val: pen });
      coverNote = ` [cobertura del objetivo: ${pen} al ataque]`;
    }

    // Ataque por la espalda (SRD, ladrón): +4 a impactar y daño doble contra un objetivo que no
    // es consciente de su presencia. El árbitro decide si la situación lo permite.
    if (action.backstab && action.type === 'melee') {
      const autoOk = target.isAsleep || target.unaware;
      const allowed = autoOk || confirm(`${actor.name} intenta APUÑALAR por la espalda a ${target.name}.\n\nSRD: solo si el objetivo no es consciente de su presencia y está de espaldas.\n\n¿Se permite el ataque por la espalda?`);
      if (allowed) {
        backstab = true;
        attackBonus += 4;
        attackParts.push({ label: 'ataque por la espalda', val: 4 });
      } else {
        const denied = `${target.name} está atento: ${actor.name} no logra colocarse a su espalda y ataca de frente, sin bonificación.`;
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[ESPALDA DENEGADA] ${denied}`, 'sys-msg');
      }
    }

    const d20 = Math.floor(Math.random() * 20) + 1;
    const totalAttack = d20 + attackBonus;

    const isFumble = (d20 === 1);
    const isCrit = (d20 === 20);
    const isHit = isCrit || (totalAttack >= targetAC && !isFumble);

    let damage = 0;
    let damageDice = [];
    if (isHit) {
      const damageRoll = parseAndRollDiceWithTrace(action.dmgFormula || "1d6");
      damage = Math.max(1, damageRoll.total);
      if (backstab) damage *= 2;
      damageDice = damageRoll.dice;
      target.hp = Math.max(0, target.hp - damage);
      if (target.isPc) syncAuthoritativePlayerHp(target);
      target.damageTakenThisRound += damage;
      wakeCombatantIfAsleep(target);

      if (target.isPc && target.peerId && typeof DMNetwork !== 'undefined') {
        DMNetwork.sendToPlayer(target.peerId, {
          type: 'DAMAGE_INFLICTED',
          payload: {
            attackerName: actor.name,
            damage: damage,
            msg: `${actor.name} te ha impactado con ${action.weaponName || 'su arma'} (${totalAttack} vs CA ${targetAC}) infligiéndote ${damage} PG.`
          }
        });
      }
    }

    let narrative = "";
    if (isFumble) narrative = `${actor.name} pifia su ataque con ${action.weaponName || 'arma'} contra ${target.name}.`;
    else if (isCrit) narrative = `¡Impacto crítico! ${actor.name} asesta un golpe devastador con ${action.weaponName || 'arma'} a ${target.name} causando ${damage} de daño.`;
    else if (isHit) narrative = `${actor.name} impacta con ${action.weaponName || 'arma'} contra ${target.name} (Tirada: ${totalAttack} vs CA ${targetAC}) causando ${damage} de daño.`;
    else narrative = `${actor.name} ataca con ${action.weaponName || 'arma'} contra ${target.name}, pero el ataque falla (Tirada: ${totalAttack} vs CA ${targetAC}).`;

    if (backstab) narrative = `¡${actor.name} apuñala por la espalda! ` + narrative + ' (+4 al ataque, daño doble)';
    if (fleeNote) narrative += fleeNote;
    if (coverNote) narrative += coverNote;
    if (rangeNote) narrative += rangeNote;

    if (isHit && target.hp <= 0) {
      narrative += ` ¡${target.name} cae derrotado!`;
      if (!target.isPc) {
        announceDeathAndCreateLoot(target);
      }
    }

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[ATAQUE] ${narrative}`, isHit ? 'sys-msg' : 'alert-msg');
    renderCombatList();
    renderGrid();
    broadcastCombatState();

    broadcastNarrative(
      `${action.type === 'missile' ? 'DISPARO' : 'ATAQUE'}: ${actor.name}`,
      `Objetivo: ${target.name} (CA ${targetAC})<br>${describeAttackRoll(d20, attackParts, totalAttack)}` +
        (isHit ? `<br>Daño: ${action.dmgFormula || '1d6'}${backstab ? ' ×2' : ''} = <b>${damage}</b>` : '<br>Sin tirada de daño: ataque fallido.'),
      narrative,
      [{ faces: 20, result: d20 }, ...damageDice]
    );
    stepDone();
  }

  // Desglose legible de una tirada de ataque: cada modificador con su nombre (cobertura, alcance...).
  function describeAttackRoll(d20, parts, total) {
    const bits = (parts || []).filter(p => p && p.val).map(p => `${p.val > 0 ? '+' : '−'} ${Math.abs(p.val)} ${p.label}`);
    return `Tirada: 1d20 (${d20})${bits.length ? ' ' + bits.join(' ') : ''} = <b>${total}</b>`;
  }

  // Otro rival vivo al alcance del atacante cuando su objetivo original ya ha caído.
  function findFallbackTarget(actor, action) {
    const foes = activeCombatants.filter(c => c.hp > 0 && !c.isDead && c.isPc !== actor.isPc && c !== actor);
    const reachable = foes.filter(c => {
      const d = getRelativeDistance(actor, c);
      if (action.type === 'melee') return d.isCaC;
      if (action.type === 'missile') return !d.isCaC && d.inMissileRange && (c.coverLevel !== 'total');
      return false;
    });
    if (reachable.length === 0) return null;
    reachable.sort((a, b) => getCellDistance(actor, a) - getCellDistance(actor, b));
    return reachable[0];
  }

  // Efectos de conjuro con modificadores, con los MISMOS valores que aplica la ficha
  // (finalizeSpellCast): se envían al jugador como APPLY_EFFECT para que le afecten de verdad.
  function buildSpellEffectPreset(spellName) {
    const n = String(spellName || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    const mk = (name, ac, atk, dmg, save, type, duration) => ({
      id: 'eff_' + Date.now() + '_' + Math.floor(Math.random() * 1000),
      name, ac, atk, dmg, save, type, duration, unit: 'turns'
    });
    if (n === 'escudo') return mk('Escudo', 0, 0, 0, 0, 'buff', 2);
    if (n.includes('proteccion contra el mal')) return mk('Protección contra el mal', 1, 0, 0, 1, 'buff', 6);
    if (n === 'bendicion') return mk('Bendición', 0, 1, 1, 0, 'buff', 6);
    if (n === 'infortunio' || n === 'flagelo') return mk('Infortunio', 0, -1, -1, 0, 'debuff', 6);
    if (n === 'celeridad' || n === 'velocidad') return mk('Celeridad', 0, 0, 0, 0, 'buff', 3);
    if (n.includes('resistir fuego')) return mk('Resistir fuego', 0, 0, 0, 2, 'buff', 2);
    if (n.includes('resistir frio')) return mk('Resistir frío', 0, 0, 0, 2, 'buff', 6);
    if (/\bluz\b/.test(n)) return mk(spellName, 0, 0, 0, 0, 'buff', 12);
    return null;
  }

  // ---------- Tiradas de salvación del objetivo (SRD: d20 >= valor de la salvación) ----------
  // Letras de la tabla de salvaciones: M muerte, V varitas, P parálisis/petrificación, A aliento, H hechizos.
  function getSaveValue(target, letter) {
    let txt = '';
    if (target.isPc && target.peerId && typeof DMNetwork !== 'undefined' && DMNetwork.getPlayersData) {
      const pd = DMNetwork.getPlayersData()[target.peerId];
      txt = (pd && pd.saves) || '';
    } else {
      txt = (target.fullStats && target.fullStats.ts) || '';
    }
    const m = String(txt).match(new RegExp('\\b' + letter + '\\s*[:\\-]?\\s*(\\d{1,2})', 'i'));
    return m ? parseInt(m[1], 10) : null;
  }

  function rollSaveVs(target, letter, penalty, label) {
    let need = getSaveValue(target, letter);
    const roll = Math.floor(Math.random() * 20) + 1;
    if (need === null) {
      // Sin datos de salvaciones: el árbitro decide, igual que con Dormir.
      const ok = confirm(`No se conoce la salvación (${letter}) de ${target.name}.\n\n${label}${penalty ? ` (penalización ${penalty})` : ''}\n\n¿Supera la tirada de salvación?`);
      return { success: ok, roll: null, need: null, penalty, manual: true };
    }
    const total = roll + (penalty || 0);
    return { success: total >= need, roll, total, need, penalty, manual: false };
  }

  function notifyPcStatus(target, status, msg) {
    if (target.isPc && target.peerId && typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) {
      DMNetwork.sendToPlayer(target.peerId, { type: 'PC_STATUS', payload: { status, msg: msg || '' } });
    }
  }

  function describeSave(sv) {
    if (sv.manual) return 'Salvación decidida por el árbitro';
    return `Salvación: d20 (${sv.roll})${sv.penalty ? ` ${sv.penalty > 0 ? '+' : '−'} ${Math.abs(sv.penalty)}` : ''} = <b>${sv.total}</b> contra ${sv.need}`;
  }

  // Retener persona / Retener monstruo (SRD): parálisis si falla la salvación contra hechizos.
  function applyParalysis(actor, target, spName, which) {
    if (!target || target.isDead) return { n: `${actor.name} lanza ${spName}, pero no hay un objetivo válido.`, b: 'Sin objetivo', dice: [] };
    if (target.isPc !== true && isUndeadCombatant(target)) {
      return { n: `${actor.name} lanza ${spName} sobre ${target.name}, pero los no muertos son inmunes a la parálisis.`, b: 'Los no muertos no se ven afectados (SRD).', dice: [] };
    }
    if (target.isParalyzed) return { n: `${target.name} ya está paralizado.`, b: 'Ya paralizado', dice: [] };
    if (which === 'person') {
      const dgM = String((target.fullStats && target.fullStats.dg) || '').match(/^(\d+)/);
      const hd = dgM ? parseInt(dgM[1], 10) : 1;
      const valid = target.isPc ? confirm(`Retener persona solo afecta a humanos, semihumanos y humanoides de hasta 4+1 DG.\n\n¿${target.name} es un objetivo válido?`)
                                : (hd <= 4 && confirm(`Retener persona solo afecta a humanos, semihumanos y monstruos humanoides.\n\n¿${target.name} es humanoide?`));
      if (!valid) return { n: `${actor.name} lanza ${spName} sobre ${target.name}, pero no es un objetivo válido para este hechizo y no le afecta.`, b: 'Retener persona: solo humanos, semihumanos y humanoides de hasta 4+1 DG.', dice: [] };
    }
    const sv = rollSaveVs(target, 'H', -2, 'Salvación contra hechizos');   // contra un individuo: -2
    const dice = sv.manual ? [] : [{ faces: 20, result: sv.roll }];
    if (sv.success) {
      return { n: `${actor.name} lanza ${spName} sobre ${target.name}, que resiste el hechizo y sigue moviéndose.`, b: describeSave(sv) + ' · RESISTE', dice };
    }
    target.isParalyzed = true;
    target.hasActed = true;
    target.plannedAction = null;
    notifyPcStatus(target, 'paralyzed', `${actor.name} te ha lanzado ${spName}. Tu cuerpo se queda rígido: estás paralizado y no puedes actuar.`);
    return { n: `${actor.name} lanza ${spName} sobre ${target.name}, que queda paralizado, rígido e indefenso.`, b: describeSave(sv) + ' · FALLA: paralizado', dice };
  }

  // Carne a piedra / Piedra a carne (SRD): salvación contra parálisis; la petrificación es permanente.
  function applyPetrify(actor, target, spName) {
    if (!target || target.isDead) return { n: `${actor.name} lanza ${spName}, pero no hay un objetivo válido.`, b: 'Sin objetivo', dice: [] };
    if (target.isPetrified) {
      target.isPetrified = false;
      target.hasActed = false;
      notifyPcStatus(target, null, '');
      return { n: `${actor.name} lanza ${spName} (piedra a carne): la estatua de ${target.name} recupera color y calor y vuelve a la vida con todo su equipo.`, b: 'Piedra a carne: restaura a los seres petrificados.', dice: [] };
    }
    const sv = rollSaveVs(target, 'P', 0, 'Salvación contra parálisis/petrificación');
    const dice = sv.manual ? [] : [{ faces: 20, result: sv.roll }];
    if (sv.success) {
      return { n: `${actor.name} lanza ${spName} sobre ${target.name}, que siente un frío mortal recorrerle la piel, pero resiste y no se petrifica.`, b: describeSave(sv) + ' · RESISTE', dice };
    }
    target.isPetrified = true;
    target.isParalyzed = false;
    target.hasActed = true;
    target.plannedAction = null;
    notifyPcStatus(target, 'petrified', `${actor.name} te ha lanzado ${spName}. Tu carne se vuelve piedra: eres una estatua. Solo "Piedra a carne" puede devolverte a la vida.`);
    return { n: `${actor.name} lanza ${spName} sobre ${target.name}, cuyo cuerpo y equipo se convierten en una estatua de piedra sólida.`, b: describeSave(sv) + ' · FALLA: petrificado', dice };
  }

  function clearIncapacity(id) {
    const c = activeCombatants.find(x => x.id === id);
    if (!c) return;
    c.isParalyzed = false;
    c.isPetrified = false;
    notifyPcStatus(c, null, '');
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[LIBERADO] ${c.name} vuelve a poder actuar.`, 'sys-msg');
    renderCombatList(); renderGrid(); broadcastCombatState(); updateTurnButtonUI(); _saveState();
    const p = document.getElementById('combat-info-panel-' + id);
    if (p && p.style.display !== 'none') { p.style.display = 'none'; openCombatMonsterInfo(id); }
  }

  // ---------- Expulsar no muertos (SRD, Clérigo) ----------
  const UNDEAD_NAME_RE = /esqueleto|zombi|zombie|necr[oó]fago|espectro|tumulario|momia|vampiro|fantasma|aparici[oó]n|sombra|albedo|liche|wight|ghoul|wraith|mummy|skeleton|spectre|shadow|ghost/i;

  function isUndeadCombatant(c) {
    if (c.isUndead) return true;
    const txt = `${c.name || ''} ${(c.fullStats && (c.fullStats.tipo || c.fullStats.type)) || ''}`;
    return UNDEAD_NAME_RE.test(txt) || /no\s*muert|undead/i.test(txt);
  }

  // DG del monstruo y columna de la tabla de Expulsar: 1, 2, 2*, 3, 4, 5, 6, 7-9 (índices 0..7).
  function turnUndeadProfile(c) {
    const dgText = String((c.fullStats && c.fullStats.dg) || c.hd || '');
    const m = dgText.match(/(\d+)\s*(\*)?/);
    let hd = m ? parseInt(m[1], 10) : null;
    let star = !!(m && m[2]) || /\*/.test(dgText);
    if (hd === null) {
      const n = String(c.name || '').toLowerCase();
      hd = /esqueleto|skeleton/.test(n) ? 1 : /zombi|zombie/.test(n) ? 2 : /necr[oó]fago|ghoul/.test(n) ? 2 :
           /tumulario|wight/.test(n) ? 3 : /aparici[oó]n|wraith/.test(n) ? 4 : /momia|mummy/.test(n) ? 5 :
           /espectro|spectre/.test(n) ? 6 : 7;
      if (/necr[oó]fago|ghoul/.test(n)) star = true;
    }
    let col;
    if (hd <= 1) col = 0;
    else if (hd === 2) col = star ? 2 : 1;
    else if (hd === 3) col = 3;
    else if (hd === 4) col = 4;
    else if (hd === 5) col = 5;
    else if (hd === 6) col = 6;
    else col = 7;
    return { hd: Math.max(1, hd), col };
  }

  function resolveTurnUndead(actor, action) {
    const table = Array.isArray(action.turnTable) ? action.turnTable : [];
    const mod = parseInt(action.turnMod) || 0;
    const undead = activeCombatants.filter(c => !c.isPc && c.hp > 0 && !c.isDead && isUndeadCombatant(c));
    const r1 = Math.floor(Math.random() * 6) + 1, r2 = Math.floor(Math.random() * 6) + 1;
    const total = r1 + r2 + mod;
    const dice = [{ faces: 6, result: r1 }, { faces: 6, result: r2 }];
    const head = `Tirada de expulsión: 2d6 (${r1} + ${r2})${mod ? ` ${mod > 0 ? '+' : '−'} ${Math.abs(mod)}` : ''} = <b>${total}</b>`;

    if (undead.length === 0) {
      const n = `${actor.name} alza su símbolo sagrado, pero no hay no muertos a la vista que expulsar.`;
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[EXPULSAR] ${n}`, 'sys-msg');
      broadcastNarrative(`EXPULSAR NO MUERTOS: ${actor.name}`, head, n, dice);
      return;
    }

    const outcomeFor = col => {
      const v = String(table[col] === undefined ? '' : table[col]).trim().toUpperCase();
      if (v === 'D') return 'D';
      if (v === 'E') return 'E';
      if (v === '' || v === '—' || v === '-' || v === '–') return 'N';
      const need = parseInt(v, 10);
      return (!isNaN(need) && total >= need) ? 'E' : 'N';
    };

    // Grupos mixtos: se afecta primero a los de menos DG.
    const entries = undead.map(c => Object.assign({ c }, turnUndeadProfile(c))).sort((a, b) => a.hd - b.hd);
    entries.forEach(e => { e.out = outcomeFor(e.col); });
    const anySuccess = entries.some(e => e.out !== 'N');

    if (!anySuccess) {
      const n = `${actor.name} alza su símbolo sagrado y pronuncia su plegaria, pero la fe no basta: los no muertos (${entries.map(e => e.c.name).join(', ')}) ignoran la expulsión.`;
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[EXPULSAR FALLIDO] ${n}`, 'alert-msg');
      broadcastNarrative(`EXPULSAR NO MUERTOS: ${actor.name}`, `${head}<br>Resultado: <b>FALLO</b> (ningún tipo de no muerto presente cede con esa tirada)`, n, dice);
      return;
    }

    const h1 = Math.floor(Math.random() * 6) + 1, h2 = Math.floor(Math.random() * 6) + 1;
    let budget = h1 + h2;
    dice.push({ faces: 6, result: h1 }, { faces: 6, result: h2 });
    const affected = [];
    entries.forEach(e => {
      if (e.out === 'N') return;
      // Exceso: los DG sobrantes que no alcanzan para una criatura se pierden; al menos una
      // criatura siempre resulta afectada si la expulsión tiene éxito.
      if (budget >= e.hd || affected.length === 0) {
        affected.push(e);
        budget -= e.hd;
      }
    });

    const destroyed = [], expelled = [];
    affected.forEach(e => {
      if (e.out === 'D') {
        e.c.hp = 0;
        destroyed.push(e.c.name);
        announceDeathAndCreateLoot(e.c);
      } else {
        e.c.isFleeing = true;
        e.c.fleeAnnounced = true;   // la narración de la expulsión ya contó que huyen
        e.c.isTurned = true;
        e.c.plannedAction = null;
        e.c.hasActed = true;
        expelled.push(e.c.name);
      }
    });
    const untouched = entries.filter(e => !affected.includes(e)).map(e => e.c.name);

    let n = `${actor.name} alza su símbolo sagrado y la fe de su deidad se derrama sobre los no muertos.`;
    if (destroyed.length) n += ` ¡${destroyed.join(', ')} se desintegra${destroyed.length > 1 ? 'n' : ''} en polvo!`;
    if (expelled.length) n += ` ${expelled.join(', ')} retrocede${expelled.length > 1 ? 'n' : ''} aterrorizado${expelled.length > 1 ? 's' : ''} y abandona${expelled.length > 1 ? 'n' : ''} el área.`;
    if (untouched.length) n += ` ${untouched.join(', ')} resiste${untouched.length > 1 ? 'n' : ''} la expulsión.`;

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[EXPULSAR] ${n}`, 'sys-msg');
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    broadcastNarrative(`EXPULSAR NO MUERTOS: ${actor.name}`, `${head}<br>Resultado: <b>ÉXITO</b> · Dados de Golpe afectados: 2d6 (${h1} + ${h2}) = <b>${h1 + h2}</b>`, n, dice);
  }

  // ================== SEGUIDORES Y MERCENARIOS (SRD: Retainers) ==================
  // Lealtad según el Carisma del empleador (misma tabla que usa la ficha del jugador).
  function loyaltyFromCha(cha) {
    const s = parseInt(cha) || 10;
    if (s <= 3) return 4;
    if (s <= 5) return 5;
    if (s <= 8) return 6;
    if (s <= 12) return 7;
    if (s <= 15) return 8;
    if (s <= 17) return 9;
    return 10;
  }

  function getEmployer(c) {
    if (!c || !c.retainerOf) return null;
    return activeCombatants.find(x => x.isPc && (x.id === c.retainerOf || x.peerId === c.retainerOf)) || null;
  }

  function getRetainerLoyalty(c) {
    const emp = getEmployer(c);
    let cha = c.retainerCha || null;
    if (emp && emp.peerId && typeof DMNetwork !== 'undefined' && DMNetwork.getPlayersData) {
      const pd = DMNetwork.getPlayersData()[emp.peerId];
      if (pd && pd.cha) cha = pd.cha;
    }
    return Math.max(2, Math.min(12, loyaltyFromCha(cha) + (parseInt(c.loyaltyAdj) || 0)));
  }

  // Chequeo de lealtad (SRD): 2d6 <= lealtad = continúa; si no, abandona a su empleador.
  // Se hace en "peligro inesperadamente grande" (decide el árbitro) y al terminar la aventura.
  function rollRetainerLoyalty(id) {
    const c = activeCombatants.find(x => x.id === id);
    if (!c || !c.isRetainer) return;
    const loyalty = getRetainerLoyalty(c);
    const adjStr = prompt(`Lealtad de ${c.name}: ${loyalty}.\n\nAjuste de situación del árbitro (-2 a +2, vacío = 0):`, '0');
    if (adjStr === null) return;
    const adj = Math.max(-2, Math.min(2, parseInt(adjStr) || 0));
    const eff = Math.max(2, Math.min(12, loyalty + adj));
    const r1 = Math.floor(Math.random() * 6) + 1, r2 = Math.floor(Math.random() * 6) + 1, total = r1 + r2;
    const ok = total <= eff;
    const emp = getEmployer(c);
    const who = emp ? emp.name : 'su empleador';
    let msg;
    if (ok) msg = `${c.name} traga saliva, pero mantiene su palabra: sigue junto a ${who}.`;
    else {
      msg = `${c.name} pierde el valor y abandona a ${who}: huye del peligro.`;
      c.isFleeing = true; c.fleeAnnounced = false; c.hasActed = true; c.plannedAction = { type: 'flee' };
    }
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[LEALTAD] ${c.name} ${r1}+${r2}=${total} vs ${eff}: ${ok ? 'Resiste' : 'ABANDONA'}`, ok ? 'sys-msg' : 'alert-msg');
    broadcastNarrative(`CHEQUEO DE LEALTAD: ${c.name}`, `Lealtad: <b>${eff}</b>${adj ? ` (base ${loyalty} ${adj > 0 ? '+' : ''}${adj})` : ''}<br>Tirada: ${r1} + ${r2} = <b>${total}</b>`, msg, [{ faces: 6, result: r1 }, { faces: 6, result: r2 }]);
    renderCombatList(); renderGrid(); broadcastCombatState(); _saveState();
  }

  // ============================================================
  // SEGUIDORES Y MERCENARIOS: aliados del árbitro que actúan en el turno de los PJ
  // ============================================================
  const ALLY_PRESETS = [
    { label: 'Hombre de armas (1 DG)', name: 'Hombre de armas', hp: 4, ac: 12, attacks: 'Espada (1d8)', loot: 'Armadura de cuero, Espada' },
    { label: 'Mercenario con cota de malla', name: 'Mercenario', hp: 5, ac: 14, attacks: 'Espada (1d8)', loot: 'Cota de malla, Escudo, Espada' },
    { label: 'Arquero', name: 'Arquero', hp: 4, ac: 12, attacks: 'Daga (1d4)', loot: 'Armadura de cuero, Arco corto, Carcaj (20 flechas), Daga' },
    { label: 'Ballestero', name: 'Ballestero', hp: 4, ac: 12, attacks: 'Daga (1d4)', loot: 'Armadura de cuero, Ballesta, Saetas (x30), Daga' },
    { label: 'Ayudante / porteador', name: 'Porteador', hp: 2, ac: 10, attacks: 'Daga (1d4)', loot: 'Daga' }
  ];
  let _allySeq = 0;

  function ensureAllyToolbar(container) {
    if (!container || !container.parentNode) return;
    if (document.getElementById('ally-toolbar')) return;
    const bar = document.createElement('div');
    bar.id = 'ally-toolbar';
    bar.style.cssText = 'display:flex; gap:6px; margin-bottom:6px;';
    bar.innerHTML = '<button type="button" class="btn-action clickable" style="flex:1; padding:6px 8px; font-size:0.78rem; background:#2e7d32; color:#fff; border:2px solid #000;" onclick="DMCombat.openAllyModal()">＋ SEGUIDOR / MERCENARIO</button>';
    container.parentNode.insertBefore(bar, container);
  }

  function openAllyModal() {
    const old = document.getElementById('ally-modal'); if (old) old.remove();
    const pcs = activeCombatants.filter(c => c.isPc && !c.isNpcAlly);
    const ov = document.createElement('div');
    ov.id = 'ally-modal';
    ov.style.cssText = 'position:fixed; inset:0; background:rgba(0,0,0,0.75); z-index:100050; display:flex; align-items:center; justify-content:center; padding:12px;';
    const inp = 'width:100%; box-sizing:border-box; padding:4px; border:2px solid #000;';
    ov.innerHTML = `<div style="background:#fff; color:#000; border:3px solid #000; max-width:420px; width:100%; max-height:90vh; overflow:auto; padding:14px; font-family:var(--font-body, sans-serif);">
      <h3 style="margin:0 0 8px 0;">NUEVO SEGUIDOR / MERCENARIO</h3>
      <label>Plantilla</label>
      <select id="ally-preset" style="${inp}"><option value="-1">— a medida —</option>${ALLY_PRESETS.map((p, i) => `<option value="${i}">${p.label}</option>`).join('')}</select>
      <label style="display:block; margin-top:6px;">Nombre</label><input id="ally-name" style="${inp}" value="Mercenario">
      <div style="display:flex; gap:8px; margin-top:6px;">
        <div style="flex:1;"><label>PG</label><input id="ally-hp" type="number" style="${inp}" value="4"></div>
        <div style="flex:1;"><label>CA (ascendente)</label><input id="ally-ac" type="number" style="${inp}" value="12"></div>
        <div style="flex:1;"><label>Moral</label><input id="ally-morale" type="number" style="${inp}" value="7"></div>
      </div>
      <label style="display:block; margin-top:6px;">Ataque natural / arma (texto)</label><input id="ally-attacks" style="${inp}" value="Espada (1d8)">
      <label style="display:block; margin-top:6px;">Equipo (separado por comas: se equipa y cuenta para CA, armas y munición)</label>
      <input id="ally-loot" style="${inp}" value="Armadura de cuero, Espada">
      <label style="display:block; margin-top:6px;">Sigue a (su Carisma fija la lealtad, SRD)</label>
      <select id="ally-employer" style="${inp}"><option value="">— nadie —</option>${pcs.map(p => `<option value="${p.id}">${p.name}</option>`).join('')}</select>
      <div style="display:flex; gap:8px; margin-top:12px;">
        <button type="button" id="ally-ok" class="btn-action clickable" style="flex:1; padding:8px; background:#2e7d32; color:#fff;">CREAR</button>
        <button type="button" id="ally-cancel" class="btn-action clickable" style="flex:1; padding:8px;">CANCELAR</button>
      </div></div>`;
    document.body.appendChild(ov);
    const $ = id => ov.querySelector('#' + id);
    $('ally-preset').onchange = () => {
      const p = ALLY_PRESETS[parseInt($('ally-preset').value)]; if (!p) return;
      $('ally-name').value = p.name; $('ally-hp').value = p.hp; $('ally-ac').value = p.ac; $('ally-attacks').value = p.attacks; $('ally-loot').value = p.loot;
    };
    $('ally-cancel').onclick = () => ov.remove();
    $('ally-ok').onclick = () => {
      createAlly({
        name: $('ally-name').value.trim() || 'Seguidor',
        hp: parseInt($('ally-hp').value) || 1,
        ac: parseInt($('ally-ac').value) || 10,
        morale: parseInt($('ally-morale').value) || 7,
        attacks: $('ally-attacks').value.trim(),
        loot: $('ally-loot').value.split(',').map(x => x.trim()).filter(Boolean),
        employerId: $('ally-employer').value || null
      });
      ov.remove();
    };
  }

  function createAlly(spec) {
    const asc = Math.max(1, Math.min(30, parseInt(spec.ac) || 10));
    const hp = Math.max(1, parseInt(spec.hp) || 1);
    const before = activeCombatants.length;
    addCombatant(spec.name, hp, `${19 - asc} [${asc}]`, false, spec.attacks || null, spec.morale || 7, { loot: (spec.loot || []).map(n => ({ name: n, weight: 0 })) });
    const c = activeCombatants[activeCombatants.length - 1];
    if (!c || activeCombatants.length === before) return null;
    // Pasa a ser del bando de los PJ, pero sin jugador: lo controla el árbitro en el turno de los PJ.
    c.isPc = true;
    c.isNpcAlly = true;
    c.isRetainer = !!spec.employerId;
    c.retainerOf = spec.employerId || null;
    c.peerId = null;
    c.id = 'pc_ally_' + Date.now() + '_' + (++_allySeq);
    c._aliveSeen = true;
    c.hasActed = false;
    const emp = getEmployer(c);
    c.morale = c.isRetainer ? getRetainerLoyalty(c) : (spec.morale || 7);
    if (emp && typeof emp.x === 'number') { c.x = emp.x + gridCellSizePx; c.y = emp.y; }
    refreshNpcEquipment(c);
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[SEGUIDOR] ${c.name} se une al grupo${emp ? ' como seguidor de ' + emp.name + ' (lealtad ' + c.morale + ')' : ''}.`, 'sys-msg');
    renderCombatList(); renderGrid(); broadcastCombatState(); _saveState();
    return c;
  }

  function allyPass(id) {
    const c = activeCombatants.find(x => x.id === id);
    if (!c || !c.isNpcAlly) return;
    c.hasActed = true;
    c.plannedAction = null;
    selectedMonsterId = null;
    renderCombatList(); renderGrid(); broadcastCombatState(); updateTurnButtonUI();
    if (currentCombatTurn === 'pcs') checkAutoEndTurn();
  }

  // ================== MUERTE DE UN PERSONAJE JUGADOR ==================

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

  function isPeerDeadPc(peerId) {
    return activeCombatants.some(c => c.isPc && c.peerId === peerId && c.isDead);
  }

  // Un PJ que llega a 0 PG muere: mensaje a pantalla completa para todos, su ficha queda bloqueada
  // y su token pasa a cadáver saqueable con lo que llevaba encima.
  function handlePcDeath(pc) {
    if (!pc || !pc.isPc || pc.isDead) return;
    // Un seguidor no tiene jugador: muere como cualquier otro combatiente y conserva su equipo como botín.
    if (pc.isNpcAlly) { announceDeathAndCreateLoot(pc); return; }
    pc.isDead = true;
    pc.hp = 0;
    pc.hasActed = true;
    pc.plannedAction = null;
    pc.isFleeing = false;
    if (pc.peerId) delete playerDeclarations[pc.peerId];

    const players = (typeof DMNetwork !== 'undefined' && DMNetwork.getPlayersData) ? DMNetwork.getPlayersData() : {};
    const pd = pc.peerId ? players[pc.peerId] : null;
    const inv = (pd && (pd.inventory || pd.items)) || [];
    pc.lootItems = (Array.isArray(inv) ? inv : [])
      .map(i => (typeof i === 'string' ? { name: i, weight: 0 } : { name: i.n || i.name || '', weight: i.w || i.weight || 0 }))
      .filter(i => i.name);
    snapshotCombatantPosition(pc);

    const line = DEATH_LINES[Math.floor(Math.random() * DEATH_LINES.length)];
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[☠ MUERTE DE PJ] ${pc.name} ha muerto. Su cuerpo puede ser saqueado.`, 'alert-msg');

    // Se avisa un instante después para que la narración del golpe que lo mató llegue antes.
    setTimeout(() => {
      if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
        DMNetwork.sendToAll({ type: 'PC_DEATH', payload: { peerId: pc.peerId || null, name: pc.name, line } });
      }
      whenDmNarrativeIdle(() => showDeathOverlay(pc.name, false, line));
    }, 350);

    renderCombatList();
    renderGrid();
    broadcastCombatState();
    updateTurnButtonUI();
    _saveState();
    if (roundPhase === 'declaration') checkAutoInitiative();
    else if (currentCombatTurn === 'pcs') checkAutoEndTurn();

    // SRD: el peligro inesperadamente grande obliga a un chequeo de lealtad de los seguidores.
    const followers = activeCombatants.filter(f => f.isRetainer && f.hp > 0 && !f.isDead && !f.isFleeing);
    if (followers.length > 0) {
      whenDmNarrativeIdle(() => setTimeout(() => {
        if (confirm(`${pc.name} ha caído: peligro inesperadamente grande.\n\n¿Tirar lealtad de los seguidores (${followers.map(f => f.name).join(', ')})?`)) {
          followers.forEach(f => rollRetainerLoyalty(f.id));
        }
      }, 1200));
    }
  }

  function revivePc(pc) {
    if (!pc || !pc.isPc || !pc.isDead) return;
    pc.isDead = false;
    pc.lootItems = [];
    pc._aliveSeen = true;
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[RESURRECCIÓN] ${pc.name} vuelve a la vida.`, 'sys-msg');
    if (typeof DMNetwork !== 'undefined') {
      if (pc.peerId && DMNetwork.sendToPlayer) DMNetwork.sendToPlayer(pc.peerId, { type: 'PC_REVIVED', payload: { peerId: pc.peerId } });
      if (DMNetwork.sendToAll) DMNetwork.sendToAll({ type: 'TABLE_NOTICE', payload: { msg: `${pc.name} ha vuelto a la vida.` } });
    }
  }

  function checkPcDeaths() {
    if (!isCombatActive) return;
    activeCombatants.forEach(c => {
      if (!c.isPc || c.isDead) return;
      if (c.hp > 0) { c._aliveSeen = true; return; }
      if (c.isNpcAlly) { announceDeathAndCreateLoot(c); return; }
      if (c._aliveSeen) handlePcDeath(c);
    });
  }

  function alterHp(id, delta) {
    const c = activeCombatants.find(x => x.id === id || (x.isPc && x.peerId === id.replace('pc_', '')));
    if (!c) return;

    c.hp = Math.max(0, Math.min(c.maxHp, c.hp + delta));
    if (c.isPc && c.isDead && c.hp > 0) revivePc(c);
    if (c.isPc) syncAuthoritativePlayerHp(c);
    if (delta < 0) {
      c.damageTakenThisRound += Math.abs(delta);
      wakeCombatantIfAsleep(c);
    }

    if (c.hp === 0) {
      if (!c.isPc) {
        announceDeathAndCreateLoot(c);
      } else {
        if (c.isNpcAlly) announceDeathAndCreateLoot(c);      // un seguidor muere siempre como cadáver saqueable
        else if (isCombatActive) handlePcDeath(c);
        else if (typeof DMApp !== 'undefined') DMApp.logEvent(`[PJ CAÍDO] ${c.name} ha llegado a 0 PG.`, 'alert-msg');
        snapshotCombatantPosition(c);
        syncRevealedMonstersToPlayers();
        broadcastCombatState();
      }
    }

    renderCombatList();
    renderGrid();
    _saveState();
  }

  function announceDeathAndCreateLoot(c) {
    if (!c || c.isDead) return;
    c.isDead = true;
    c.hp = 0;
    if (selectedMonsterId === c.id) selectedMonsterId = null;

    if (!c.isPc) {
      if (!Array.isArray(c.lootItems)) c.lootItems = [];
      const baseWeapons = (c._baseAttacks || c.attacks || [])
        .filter(a => a && !a.fromLoot && !isGenericWeaponAttack(a))
        .map(a => (a.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim())
        .filter(nm => nm && npcWeaponDamage(nm))      // solo armas de verdad, no "Garras" o "Mordisco"
        .map(name => ({ name, weight: 0 }));
      
      baseWeapons.forEach(bw => {
        if (!c.lootItems.some(i => i.name.toLowerCase() === bw.name.toLowerCase())) {
          c.lootItems.push(bw);
        }
      });
    } else if (!Array.isArray(c.lootItems)) {
      c.lootItems = [];
    }

    const narrative = `${c.name} ha muerto.`;
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MUERTE] ${narrative}`, 'alert-msg');
    // Se encola después de la tirada que lo ha matado (que se narra en la misma pasada de código):
    // si no, el cartel destripaba el resultado antes de ver el ataque.
    setTimeout(() => broadcastNarrative('HA CAÍDO EN COMBATE', narrative, narrative, []), 0);

    if (!c.isPc) {
      const baseType = c.name.replace(/\s*\d+$/, '').trim();
      const tracker = monsterCasualtyTracker[baseType];
      if (tracker) {
        tracker.dead++;
        if (c.isLeader && !tracker.moraleCheckedLeaderDeath) {
          tracker.moraleCheckedLeaderDeath = true;
          queueMoraleCheck(baseType, 'leader_death');
        }
        checkMoraleTriggers(baseType);
      }
    }

    snapshotCombatantPosition(c);
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function renderCombatList() {
    checkPcDeaths();
    checkAllMoraleTriggers();
    if (!isResolvingQueue && pendingMoraleChecks.length > 0 && !_moraleScheduled) {
      _moraleScheduled = true;
      setTimeout(() => { _moraleScheduled = false; if (!isResolvingQueue) whenDmNarrativeIdle(() => runPendingMoraleThen(() => {})); }, 600);
    }
    refreshAllNpcEquipment();
    updateDeployButtonCounter();

    const container = document.getElementById('combat-active-list');
    if (!container) return;

    container.innerHTML = '';
    ensureAllyToolbar(container);
    const allNonPc = activeCombatants.filter(c => !c.isPc || c.isNpcAlly);
    const alliesAlive = allNonPc.filter(c => c.isNpcAlly && !c.isDead);
    const monstersOnly = allNonPc.filter(c => !c.isNpcAlly && !c.isDead);
    const deadMonsters = allNonPc.filter(c => c.isDead);
    const renderRows = alliesAlive.concat(monstersOnly);

    if (renderRows.length === 0 && deadMonsters.length === 0) {
      container.innerHTML = '<div class="text-center italic text-muted" style="padding:12px; border:1px dashed #ccc;">No hay enemigos en combate.</div>';
      updateTurnButtonUI();
      return;
    }

    if (monstersOnly.length === 0) {
      container.innerHTML = '<div class="text-center italic text-muted" style="padding:8px; border:1px dashed #ccc; margin-bottom:6px;">No quedan enemigos en pie.</div>';
    }

    const hasAnyLeaderInBand = monstersOnly.some(m => m.isLeader);

    let _hdr = '';
    renderRows.forEach(c => {
      const wanted = c.isNpcAlly ? 'allies' : (alliesAlive.length ? 'enemies' : '');
      if (wanted && wanted !== _hdr) {
        _hdr = wanted;
        const h = document.createElement('div');
        h.style.cssText = 'font-weight:900; font-size:0.72rem; letter-spacing:.12em; padding:4px 6px; margin:6px 0 4px; color:#fff; background:' + (wanted === 'allies' ? '#2e7d32' : '#b71c1c') + ';';
        h.innerText = wanted === 'allies' ? 'SEGUIDORES Y MERCENARIOS (actúan en el turno de los PJ)' : 'ENEMIGOS';
        container.appendChild(h);
      }
      sanitizeCombatant(c);
      const card = document.createElement('div');
      card.className = 'combat-row';
      if (selectedMonsterId === c.id) {
        card.classList.add('combat-row-selected');
      }

      const hasSpells = (c.spells && c.spells.length > 0);
      const isDeclaredSpell = monsterDeclarations[c.id] && monsterDeclarations[c.id].type === 'spell';
      const isPlanned = !!c.plannedAction;
      const isLeader = !!c.isLeader;

      let plannedMarker = '';
      if (c.movedThisTurn) {
        plannedMarker += `<span class="trait-badge" style="background:#1565c0; color:#fff; font-size:0.6rem; margin-left:4px;">MOVIDO</span>`;
      }
      if (isPlanned) {
        plannedMarker += `<span class="trait-badge" style="background:#856404; color:#fff; font-size:0.6rem; margin-left:4px;">ATACARÁ</span>`;
      } else if (isDeclaredSpell) {
        plannedMarker += `<span class="trait-badge" style="background:#0056b3; color:#fff; font-size:0.6rem; margin-left:4px;">CONJURO</span>`;
      }
      if (c.isFleeing) {
        plannedMarker += `<span class="trait-badge" style="background:#880000; color:#fff; font-size:0.6rem; margin-left:4px;">HUYE</span>`;
      } else if (c.autoRetreatBonus) {
        plannedMarker += `<span class="trait-badge" style="background:#880000; color:#fff; font-size:0.6rem; margin-left:4px;" title="Ha gastado más de la mitad de su movimiento y queda fuera de cuerpo a cuerpo: cuenta como Retirada hasta su próximo turno.">RETIRADA</span>`;
      }
      if (c.isAsleep) {
        plannedMarker += `<span class="trait-badge" style="background:#4a148c; color:#fff; font-size:0.6rem; margin-left:4px;">DORMIDO</span>`;
      }
      if (c.isParalyzed) plannedMarker += `<span class="trait-badge" style="background:#006064; color:#fff; font-size:0.6rem; margin-left:4px;">PARALIZADO</span>`;
      if (c.isPetrified) plannedMarker += `<span class="trait-badge" style="background:#455a64; color:#fff; font-size:0.6rem; margin-left:4px;">PETRIFICADO</span>`;
      if (c.isRetainer) {
        const emp = getEmployer(c);
        plannedMarker += `<span class="trait-badge" style="background:#2e7d32; color:#fff; font-size:0.6rem; margin-left:4px;" title="Seguidor de ${emp ? emp.name : '?'} · lealtad ${getRetainerLoyalty(c)}">SEGUIDOR${emp ? ' de ' + emp.name : ''}</span>`;
      }
      if (c.coverLevel && c.coverLevel !== 'none') {
        const coverLabel = c.coverLevel === 'total' ? 'COBERTURA TOTAL' : (c.coverLevel === 'heavy' ? 'COBERTURA -4' : 'COBERTURA -2');
        plannedMarker += `<span class="trait-badge" style="background:#616161; color:#fff; font-size:0.6rem; margin-left:4px;">${coverLabel}</span>`;
      }

      let leaderCheckboxHtml = '';
      if (isLeader) {
        // Ya es el líder: en vez de checkbox (ocupa demasiado sitio), etiqueta fija en la esquina.
        // Pulsarla lo desmarca como líder.
        leaderCheckboxHtml = `<span class="combat-row-leader-tag" title="Es el líder del bando. Toca para quitarle el liderazgo." onclick="DMCombat.toggleMonsterLeader('${c.id}', false)">LÍDER</span>`;
      } else if (!hasAnyLeaderInBand) {
        leaderCheckboxHtml = `
          <label class="combat-row-leader-checkbox" title="Marcar como líder del bando">
            <span class="leader-label">LÍDER</span>
            <input type="checkbox" onchange="DMCombat.toggleMonsterLeader('${c.id}', this.checked)">
          </label>
        `;
      }

      const wrapper = document.createElement('div');
      wrapper.className = 'combat-item';

      card.innerHTML = `
        ${leaderCheckboxHtml}
        <div class="combat-row-header">
          <span class="combat-row-name">${c.name}${plannedMarker}</span>
          <div class="combat-row-header-right">
            <span class="combat-row-badge">CA ${c.ac}</span>
            <span class="combat-row-saves">${(c.fullStats && c.fullStats.ts) ? c.fullStats.ts : 'TS —'}</span>
            <button type="button" class="combat-row-btn" onclick="DMCombat.openCombatMonsterInfo('${c.id}')">INFO ▾</button>
          </div>
        </div>
        <div class="combat-row-main">
          <div class="combat-row-hp-controls">
            <button type="button" class="combat-row-btn-small" onclick="DMCombat.alterHp('${c.id}', -5)">-5</button>
            <button type="button" class="combat-row-btn-small" onclick="DMCombat.alterHp('${c.id}', -1)">-1</button>
            <button type="button" class="combat-row-btn-small" onclick="DMCombat.alterHp('${c.id}', 1)">+1</button>
            <button type="button" class="combat-row-btn-small" onclick="DMCombat.alterHp('${c.id}', 5)">+5</button>
          </div>
          <div class="combat-row-hp-display">${c.hp}/${c.maxHp} PG</div>
          <div class="combat-row-icons">
            <button type="button" class="combat-row-icon combat-row-icon-loot" title="Botín" onclick="DMCombat.openLootModal('${c.id}')">B</button>
            <button type="button" class="combat-row-icon combat-row-icon-spell" title="Conjuros" onclick="DMCombat.openMonsterSpellConfigModal('${c.id}')" ${hasSpells ? '' : 'style="opacity:0.55;"'}>C</button>
            <button type="button" class="combat-row-btn-close" onclick="DMCombat.removeCombatant('${c.id}')">✕</button>
          </div>
        </div>
      `;

      const infoPanel = document.createElement('div');
      infoPanel.className = 'combat-info-panel';
      infoPanel.id = 'combat-info-panel-' + c.id;
      infoPanel.style.display = 'none';

      wrapper.appendChild(card);
      wrapper.appendChild(infoPanel);
      container.appendChild(wrapper);
    });

    if (deadMonsters.length > 0) {
      const deadWrap = document.createElement('div');
      deadWrap.style.marginTop = '8px';
      deadWrap.innerHTML = `<div style="font-size:0.72rem; font-family:var(--font-heading); font-weight:bold; color:#666; margin-bottom:3px;">CUERPOS EN EL SUELO:</div>` +
        deadMonsters.map(c => {
          const lootList = (c.lootItems || []).map(i => i.name).join(', ') || 'nada de valor';
          return `<div style="font-size:0.72rem; padding:3px 6px; border:1px dashed #999; margin-bottom:3px; color:#666;">
            <b>${c.name}</b> — botín: ${lootList}
          </div>`;
        }).join('');
      container.appendChild(deadWrap);
    }

    updateTurnButtonUI();
  }

  // ============================================================
  // MOTOR DE EQUIPO DE PNJ — portado del parser de app.js (ficha del jugador)
  // Mismas regex y mismas reglas que getPassiveAccessoryBonuses(),
  // calculateArmorClass() y updateWeapons(), pero leyendo c.lootItems en vez del DOM.
  // Un objeto del inventario puede llevar item.equipped === false para no usarlo
  // (por defecto, todo lo que lleva puesto/empuñado cuenta, como la casilla de equipar
  // de la ficha).
  // ============================================================
  const NPC_QTY_RE = /\(x(\d+)\)$|x\s*(\d+)$/i;
  const NPC_STAT_KEYS = ['fue', 'int', 'sab', 'des', 'con', 'car'];

  function npcItemName(it) { return typeof it === 'string' ? it : ((it && it.name) || ''); }
  function npcStripQty(name) { return String(name).replace(/\(x\d+\)$|x\s*\d+$/i, '').trim(); }
  function npcIsEquipped(it) { return !(it && typeof it === 'object' && it.equipped === false); }

  function npcIsTorchOrLantern(text) { return /\b(antorchas?|linternas?)\b/i.test(String(text || '').trim()); }
  function npcIsScroll(text) { return /\bpergaminos?\b/i.test(String(text || '').toLowerCase().trim()); }
  function npcIsAmmoItem(text) { return /flecha|virote|saeta|carcaj|aljaba|munici[oó]n|piedras?\b|proyectil/i.test(String(text || '')); }

  function npcAbilityMod(score) {
    if (typeof OSE !== 'undefined' && OSE.gM) return OSE.gM(score);
    if (score <= 3) return -3;
    if (score <= 5) return -2;
    if (score <= 8) return -1;
    if (score <= 12) return 0;
    if (score <= 15) return 1;
    if (score <= 17) return 2;
    return 3;
  }

  function npcIsMagicAccessory(text) {
    if (!text) return false;
    const lower = String(text).toLowerCase();
    const isPureArmorOrShield = /^(armadura|cuero|malla|placas|coraza|escudo|rodela|broquel|paves|tarja)(\s+[\+\-]?\d+)?$/i.test(lower.trim());
    if (isPureArmorOrShield || npcIsTorchOrLantern(text) || npcIsScroll(text)) return false;

    return /anillo|colgante|collar|brazalete|brazales|pendiente|amuleto|talisman|capa|cintur[oó]n|cinto|guanteletes|guantes|diadema|yelmo|perla|broche|tiara|medall[oó]n|vara|varita|orbe|botas/i.test(lower) ||
           /maldit|m[aá]gic|bono/i.test(lower) ||
           /\b(?:fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma|atq|ataque|ba|da[nñ]o|dmg|ca|ts|pg|hp|px|xp|exp)\b\s*[:\+\-]/i.test(lower) ||
           /[:\+\-]\s*\b(?:fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma|atq|ataque|ba|da[nñ]o|dmg|ca|ts|pg|hp|px|xp|exp)\b/i.test(lower) ||
           /\bpg\b\s*[:\s]*[xX]\d+/i.test(lower);
  }

  // Equivalente a getPassiveAccessoryBonuses() de app.js, sobre el inventario del PNJ.
  function npcPassiveBonuses(c) {
    const bonuses = {
      ac: 0, save: 0, atk: 0, dmg: 0, xpPercent: 0, hpMult: 1, hpBonus: 0, fixedAC: null,
      stats: { fue: 0, int: 0, sab: 0, des: 0, con: 0, car: 0 }
    };
    (Array.isArray(c.lootItems) ? c.lootItems : []).forEach(it => {
      const raw = npcItemName(it).trim();
      if (!raw || !npcIsMagicAccessory(raw) || !npcIsEquipped(it)) return;
      const lower = raw.toLowerCase();

      const bMatch = raw.match(/(?:^|\s)([\+\-]\d+)(?:\s|$|\()/);
      const mod = bMatch ? parseInt(bMatch[1]) : 0;

      const hpMultMatch = raw.match(/(?:pg|hp|vida)\s*[:\s]*[xX]\s*(\d+)/i) || raw.match(/[xX]\s*(\d+)\s*(?:pg|hp|vida)/i);
      if (hpMultMatch) bonuses.hpMult *= (parseInt(hpMultMatch[1]) || 1);

      const hpBonusMatch = raw.match(/([\+\-]\d+)\s*(?:pg|hp|vida|puntos de golpe)/i) || raw.match(/(?:pg|hp|vida|puntos de golpe)\s*[:\s]*([\+\-]\d+)/i);
      if (hpBonusMatch) bonuses.hpBonus += parseInt(hpBonusMatch[1]);

      const xpMatch = raw.match(/(?:bono\s*)?(?:px|xp|exp|experiencia)\s*[:\s]*([\+\-]?\d+)\s*%/i) ||
                      raw.match(/([\+\-]?\d+)\s*%\s*(?:bono\s*)?(?:px|xp|exp|experiencia)?/i);
      if (xpMatch) bonuses.xpPercent += parseInt(xpMatch[1]);

      const statRegex = /([\+\-]?\d+)\s*(?:a\s+la\s+|de\s+)?\b(fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma)\b/i;
      const statRegexRev = /\b(fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma)\s*[:\s]*([\+\-]?\d+)/i;
      const statMatch = raw.match(statRegex) || raw.match(statRegexRev);
      if (statMatch) {
        const numFirst = /^[\+\-]?\d+$/.test(statMatch[1].trim());
        const sMod = numFirst ? parseInt(statMatch[1]) : parseInt(statMatch[2]);
        const sName = (numFirst ? statMatch[2] : statMatch[1]).toLowerCase();
        if (/fue|str|fuerza/i.test(sName)) bonuses.stats.fue += sMod;
        else if (/int|inteligencia/i.test(sName)) bonuses.stats.int += sMod;
        else if (/sab|wis|sabiduria|sabiduría/i.test(sName)) bonuses.stats.sab += sMod;
        else if (/des|dex|destreza/i.test(sName)) bonuses.stats.des += sMod;
        else if (/con|constitucion|constitución/i.test(sName)) bonuses.stats.con += sMod;
        else if (/car|cha|carisma/i.test(sName)) bonuses.stats.car += sMod;
      }

      const caMatch = raw.match(/\bCA\s*(\d+)/i);
      if (caMatch) bonuses.fixedAC = parseInt(caMatch[1]);

      const acModMatch = raw.match(/([\+\-]\d+)\s*(?:a\s+la\s+)?(ca|defensa|armadura)\b/i) || raw.match(/\b(ca|defensa|armadura)\s*[:\s]*([\+\-]\d+)/i);
      if (acModMatch) bonuses.ac += (parseInt(acModMatch[1]) || parseInt(acModMatch[2]));

      const saveModMatch = raw.match(/([\+\-]\d+)\s*(?:a\s+las?\s+)?(ts|salvaci[oó]n|salvaciones)\b/i) || raw.match(/\b(ts|salvaci[oó]n|salvaciones)\s*[:\s]*([\+\-]\d+)/i);
      if (saveModMatch) bonuses.save += (parseInt(saveModMatch[1]) || parseInt(saveModMatch[2]));

      const atkModMatch = raw.match(/([\+\-]\d+)\s*(?:al?\s+)?\b(atq|ataque|impactar|ba)\b/i) || raw.match(/\b(atq|ataque|impactar|ba)\b\s*[:\s]*([\+\-]\d+)/i);
      if (atkModMatch) bonuses.atk += (parseInt(atkModMatch[1]) || parseInt(atkModMatch[2]));

      const dmgModMatch = raw.match(/([\+\-]\d+)\s*(?:al?\s+)?\b(da[nñ]o|dmg)\b/i) || raw.match(/\b(da[nñ]o|dmg)\b\s*[:\s]*([\+\-]\d+)/i);
      if (dmgModMatch) bonuses.dmg += (parseInt(dmgModMatch[1]) || parseInt(dmgModMatch[2]));

      if (/protecci[oó]n|defensa|resistencia/i.test(lower) && !statMatch && !acModMatch && !saveModMatch) {
        bonuses.ac += (mod || 1); bonuses.save += (mod || 1);
      } else if (/ogro/i.test(lower) && !statMatch) {
        bonuses.stats.fue += (mod || 2);
      } else if (mod !== 0 && !statMatch && !acModMatch && !saveModMatch && !atkModMatch && !dmgModMatch && !xpMatch && !hpMultMatch && !hpBonusMatch) {
        bonuses.ac += mod; bonuses.save += mod;
      }
    });
    return bonuses;
  }

  // Armaduras y escudos del inventario (misma lógica que calculateArmorClass de app.js).
  function npcDetectArmor(c) {
    const armors = [];
    let shield = 0;
    (Array.isArray(c.lootItems) ? c.lootItems : []).forEach((it, idx) => {
      const itemStr = npcItemName(it).trim();
      if (!itemStr || !npcIsEquipped(it)) return;
      const lower = itemStr.toLowerCase();
      if (npcIsMagicAccessory(itemStr) || npcIsTorchOrLantern(itemStr) || npcIsScroll(itemStr)) return;

      const bMatch = itemStr.match(/(?:^|\s)([\+\-]\d+)(?:\s|$|\()/);
      const magicMod = bMatch ? parseInt(bMatch[1]) : 0;
      const caMatch = itemStr.match(/\bCA\s*(\d+)/i) || itemStr.match(/\((\d+)\)/);
      const explicitCA = caMatch ? parseInt(caMatch[1]) : null;

      const isShield = /escudo|rodela|broquel|paves|tarja/i.test(lower);
      if (isShield) shield = Math.max(shield, 1 + magicMod);

      const isArmor = /armadura|cota|cuero|malla|placas|coraza|loriga|escamas|anillas|hueso|drag[oó]n|piel|acolchada|completa|peto|camisote/i.test(lower) && !isShield;
      if (!isArmor) return;

      let baseAsc, baseDesc;
      if (explicitCA !== null) {
        baseDesc = explicitCA <= 9 ? explicitCA : 19 - explicitCA;
        baseAsc = explicitCA > 9 ? explicitCA : 19 - explicitCA;
      } else if (/placas|completa|coraza|drag[oó]n|pesada/i.test(lower)) {
        baseAsc = 16 + magicMod; baseDesc = 3 - magicMod;
      } else if (/malla|escamas|anillas|loriga|brigantina|intermedia/i.test(lower)) {
        baseAsc = 14 + magicMod; baseDesc = 5 - magicMod;
      } else if (/cuero|piel|hueso|acolchada|ligera/i.test(lower)) {
        baseAsc = 12 + magicMod; baseDesc = 7 - magicMod;
      } else {
        baseAsc = 14 + magicMod; baseDesc = 5 - magicMod;
      }
      armors.push({ idx, name: npcStripQty(itemStr), baseAsc, baseDesc });
    });
    armors.sort((a, b) => b.baseAsc - a.baseAsc);
    return { armors, best: armors[0] || null, shield };
  }

  // ---------- Munición (mismo criterio que getItemCountInInventory/deductProportionalItem) ----------
  function npcAmmoMatches(lower, kw) {
    if (kw === 'flecha de plata') return /flechas?\s+de\s+plata/.test(lower);
    if (kw === 'flecha') return /flecha/.test(lower) && !/plata/.test(lower);
    if (kw === 'virote') return /virote|saeta/.test(lower);
    if (kw === 'piedra') return /piedra/.test(lower) && !/preciosa|gema/.test(lower);
    return lower.includes(kw);
  }

  // Cantidad que representa una línea del inventario: "Flechas (x12)", "Carcaj (20 flechas)",
  // "Carcaj" a secas (vacío) o "Flecha" (1).
  function npcAmmoLineQty(name) {
    const lower = String(name).toLowerCase().trim();
    const embedded = lower.match(/(\d+)\s*(?:flechas?|virotes?|saetas?|piedras?|proyectiles?)/);
    if (embedded) return parseInt(embedded[1]) || 0;
    const x = lower.match(NPC_QTY_RE);
    if (/carcaj|aljaba/.test(lower) && !x) return 0;
    return x ? (parseInt(x[1] || x[2]) || 1) : 1;
  }

  function npcCountAmmo(c, kw) {
    let total = 0;
    (Array.isArray(c.lootItems) ? c.lootItems : []).forEach(it => {
      const name = npcItemName(it);
      if (npcAmmoMatches(name.toLowerCase(), kw)) total += npcAmmoLineQty(name);
    });
    return total;
  }

  function npcDeductAmmo(c, kw, qty = 1) {
    if (!Array.isArray(c.lootItems)) return false;
    let remaining = qty;
    for (let i = 0; i < c.lootItems.length && remaining > 0; i++) {
      const it = c.lootItems[i];
      const name = npcItemName(it);
      const lower = name.toLowerCase();
      if (!npcAmmoMatches(lower, kw)) continue;
      const have = npcAmmoLineQty(name);
      if (have <= 0) continue;
      const used = Math.min(have, remaining);
      const left = have - used;
      remaining -= used;
      const hasX = NPC_QTY_RE.test(name.trim());
      const embedded = /(\d+)(\s*(?:flechas?|virotes?|saetas?|piedras?|proyectiles?))/i;
      let newName;
      if (hasX) newName = left > 0 ? `${npcStripQty(name)} (x${left})` : null;
      else if (embedded.test(name)) newName = name.replace(embedded, `${left}$2`);
      else newName = left > 0 ? name : null;
      if (newName === null) { c.lootItems.splice(i, 1); i--; }
      else if (typeof it === 'string') c.lootItems[i] = newName;
      else it.name = newName;
    }
    return remaining === 0;
  }

  function npcDeductThrown(c, baseName) {
    if (!Array.isArray(c.lootItems)) return false;
    const target = String(baseName).toLowerCase().trim();
    for (let i = 0; i < c.lootItems.length; i++) {
      const it = c.lootItems[i];
      const name = npcItemName(it);
      if (npcStripQty(name).toLowerCase() !== target) continue;
      const q = NPC_QTY_RE.test(name.trim()) ? (parseInt(name.trim().match(NPC_QTY_RE)[1] || name.trim().match(NPC_QTY_RE)[2]) || 1) : 1;
      if (q > 1) { const nn = `${npcStripQty(name)} (x${q - 1})`; if (typeof it === 'string') c.lootItems[i] = nn; else it.name = nn; }
      else c.lootItems.splice(i, 1);
      return true;
    }
    return false;
  }

  // ---------- Armas (misma tabla de daños que updateWeapons de app.js) ----------
  function npcWeaponDamage(rawName) {
    const lower = rawName.toLowerCase();
    const fMatch = rawName.match(/\(([^)]+)\)/);
    if (fMatch) {
      const t = fMatch[1].replace(/\s/g, '').toLowerCase();
      if (/[\d]+d[\d]+/i.test(t) || /^[\+\-]?\d+$/.test(t)) return { dmg: t, explicit: true };
    }
    let d = null;
    const lowerN = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (/\b(arma(?:s)? de asta|alabardas?|picas?|espadas? (?:a|de) dos manos|mandobles?)\b/.test(lowerN) || /\ba dos manos\b/.test(lowerN)) d = '1d10';
    else if (/\b(lanzas? de caballeria|hachas? de mano|espadas? cortas?|mazas?|martillos?|arcos?|ballestas?|lanzas?)\b/.test(lowerN)) d = '1d6';
    else if (/\b(hachas? de guerra|hachas? de batalla|espadas?|frascos? de aceite|viales? de agua bendita)\b/.test(lowerN)) d = '1d8';
    else if (/\b(dagas?|jabalinas?|hondas?|dardos?|garrotes?|antorchas?|baston(?:es)?)\b/.test(lowerN)) d = '1d4';
    else if (/\bhachas?\b/.test(lowerN)) d = '1d6';
    return d ? { dmg: d, explicit: false } : null;
  }

  // Construye los ataques que aporta el inventario: daño correcto, bono mágico, munición.
  function npcBuildLootAttacks(c) {
    const out = [];
    (Array.isArray(c.lootItems) ? c.lootItems : []).forEach(it => {
      const rawInput = npcItemName(it).trim();
      if (!rawInput || npcIsMagicAccessory(rawInput) || npcIsTorchOrLantern(rawInput) || npcIsScroll(rawInput) || npcIsAmmoItem(rawInput)) return;
      if (!npcIsEquipped(it)) return;

      const rawName = npcStripQty(rawInput);
      const lower = rawName.toLowerCase();
      const dm = npcWeaponDamage(rawName);
      if (!dm) return;

      let bonus = 0, extraDmg = 0;
      const bMatch = rawName.match(/(?:^|\s)([\+\-]\d+)(?:\s|$|\()/);
      if (bMatch) bonus = parseInt(bMatch[1]);
      const atkMatch = rawName.match(/([\+\-]\d+)\s*(?:al?\s+)?\b(atq|ataque|impactar|ba)\b/i) || rawName.match(/\b(atq|ataque|impactar|ba)\b\s*[:\s]*([\+\-]\d+)/i);
      if (atkMatch) bonus = parseInt(atkMatch[1]) || parseInt(atkMatch[2]);
      const dmgMatch = rawName.match(/([\+\-]\d+)\s*(?:al?\s+)?\b(da[nñ]o|dmg)\b/i) || rawName.match(/\b(da[nñ]o|dmg)\b\s*[:\s]*([\+\-]\d+)/i);
      if (dmgMatch) extraDmg = parseInt(dmgMatch[1]) || parseInt(dmgMatch[2]);

      const isThrown = /\b(arrojadiz[ao]s?|dagas?|hachas? de mano|lanzas?|jabalinas?)\b/i.test(lower) && !/lanzas? de caballer[ií]a/i.test(lower);
      const isMissileOnly = (/\b(arcos?|ballestas?|hondas?|distancia)\b/i.test(lower) && !isThrown) || /\bjabalinas?\b/i.test(lower);

      let reqAmmo = null;
      if (/\barcos?\b/i.test(lower)) reqAmmo = 'flecha';
      else if (/\bballestas?\b/i.test(lower)) reqAmmo = 'virote';
      else if (/\bhondas?\b/i.test(lower)) reqAmmo = 'piedra';

      let thrownQty = 0;
      if (isThrown) {
        (c.lootItems || []).forEach(o => {
          const t = npcItemName(o).trim();
          if (npcStripQty(t) === rawName) thrownQty += NPC_QTY_RE.test(t) ? (parseInt(t.match(NPC_QTY_RE)[1] || t.match(NPC_QTY_RE)[2]) || 1) : 1;
        });
      }

      const label = dm.explicit ? rawName : `${rawName} (${dm.dmg})`;
      const base = { dmg: dm.dmg, bonus, extraDmg, fromLoot: true, sourceLootItemName: rawInput };
      const key = rawName.toLowerCase();

      if (!isMissileOnly) {
        if (!out.some(a => a.key === key + '|melee')) {
          out.push(Object.assign({}, base, { key: key + '|melee', name: label, isMelee: true, isMissile: false }));
        }
      }
      if (isMissileOnly || isThrown) {
        const k = key + '|missile';
        if (out.some(a => a.key === k)) return;
        if (reqAmmo) {
          const n = npcCountAmmo(c, reqAmmo);
          out.push(Object.assign({}, base, { key: k, name: `${label} (Mun: ${n})`, isMelee: false, isMissile: true, reqAmmo, ammoLeft: n }));
          if (reqAmmo === 'flecha') {
            const silver = npcCountAmmo(c, 'flecha de plata');
            if (silver > 0) {
              out.push(Object.assign({}, base, { key: key + '|missile|plata', name: `${label} [Plata] (Mun: ${silver})`, isMelee: false, isMissile: true, reqAmmo: 'flecha de plata', ammoLeft: silver }));
            }
          }
        } else {
          out.push(Object.assign({}, base, { key: k, name: `${label} (Arroj.${thrownQty > 1 ? ', Disp: ' + thrownQty : ''})`, isMelee: false, isMissile: true, thrownKey: rawName, ammoLeft: thrownQty }));
        }
      }
    });
    return out;
  }

  // "Arma (1d6)" del bestiario = "ataca con el arma que lleve". No es un arma concreta: en cuanto
  // el PNJ tiene un arma real equipada, esa sustituye al ataque genérico (antes aparecían las dos,
  // la real y un "Arma (1d6)" duplicado). Si se la quita, el genérico vuelve a estar disponible.
  function isGenericWeaponAttack(a) {
    if (!a) return false;
    const n = String(a.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()
      .normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return /^(armas?|arma (?:de )?(?:mano|cuerpo a cuerpo|a distancia)|ataque(?: cuerpo a cuerpo| a distancia)?|golpe|weapon|weapons?)$/.test(n);
  }

  // Recalcula TODO lo que el equipo le da al PNJ: armas, CA real, escudo, PG y bonos.
  function refreshNpcEquipment(c) {
    if (!c || (c.isPc && !c.isNpcAlly)) return c;
    if (!Array.isArray(c.attacks)) c.attacks = [];
    const loot = Array.isArray(c.lootItems) ? c.lootItems : [];

    // --- Armas ---
    const prevSel = c.attacks[c.selectedAttackIdx];
    const prevKey = prevSel ? (prevSel.key || prevSel.name) : null;
    const lootNorm = new Set(loot.map(it => npcStripQty(npcItemName(it)).replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase()));
    // Ataques propios del monstruo (bestiario), guardados aparte para poder recuperarlos al
    // desequipar: c.attacks se recalcula entero cada vez y, sin esta copia, el ataque genérico
    // eliminado al equipar un arma no volvería nunca.
    if (!Array.isArray(c._baseAttacks)) {
      c._baseAttacks = c.attacks.filter(a => a && !a.fromLoot && !a.sourceLootItemName).map(a => Object.assign({}, a));
    }
    const fromLoot = npcBuildLootAttacks(c);
    const lootMelee = fromLoot.some(a => a.isMelee);
    const lootMissile = fromLoot.some(a => a.isMissile);
    const natural = c._baseAttacks.filter(a => {
      if (!a) return false;
      const n = String(a.name || '').replace(/\s*\([^)]*\)\s*$/, '').trim().toLowerCase();
      if (lootNorm.has(n)) return false;   // limpia duplicados heredados del parser antiguo (todo 1d6)
      // el arma real equipada sustituye al ataque genérico "Arma (1d6)"
      if (isGenericWeaponAttack(a) && ((a.isMissile && lootMissile) || (!a.isMissile && lootMelee))) return false;
      return true;
    });
    c.attacks = natural.concat(fromLoot);
    if (c.attacks.length === 0) c.attacks = parseMonsterAttacks(null);
    let ni = prevKey ? c.attacks.findIndex(a => (a.key || a.name) === prevKey) : -1;
    if (ni < 0 && prevSel) ni = c.attacks.findIndex(a => a.fromLoot && prevSel.fromLoot && a.sourceLootItemName === prevSel.sourceLootItemName);
    c.selectedAttackIdx = ni >= 0 ? ni : Math.min(c.selectedAttackIdx || 0, c.attacks.length - 1);

    // --- Bonos pasivos (anillos, capas...) y armadura ---
    const acc = npcPassiveBonuses(c);
    const arm = npcDetectArmor(c);
    if (c.naturalAcAsc === undefined) c.naturalAcAsc = c.ac;

    let base = c.naturalAcAsc;
    if (arm.best) base = Math.max(base, arm.best.baseAsc);
    if (!arm.best && acc.fixedAC !== null) {
      const fixedAsc = acc.fixedAC <= 9 ? 19 - acc.fixedAC : acc.fixedAC;
      base = Math.max(base, fixedAsc);
    }
    c.shieldBonus = arm.shield;
    c.ac = base + arm.shield + acc.ac;

    // --- Estadísticas (FUE/DES de anillos...) y bonos de combate ---
    const fs = c.fullStats || {};
    const baseStr = parseInt(fs.fue) || 10, baseDex = parseInt(fs.des) || 10;
    c.equip = {
      atk: acc.atk, dmg: acc.dmg, save: acc.save,
      strBonus: acc.stats.fue, dexBonus: acc.stats.des,
      strScore: baseStr + acc.stats.fue, dexScore: baseDex + acc.stats.des,
      strMod: npcAbilityMod(Math.max(1, baseStr + acc.stats.fue)),
      dexMod: npcAbilityMod(Math.max(1, baseDex + acc.stats.des)),
      armorName: arm.best ? arm.best.name : null,
      armorAsc: arm.best ? arm.best.baseAsc : null,
      shield: arm.shield, acBonus: acc.ac,
      naturalAc: c.naturalAcAsc
    };

    // --- PG (collares/anillos con PG) ---
    if (c.baseMaxHp === undefined) c.baseMaxHp = c.maxHp;
    if (!c.isDead && (acc.hpMult !== 1 || acc.hpBonus !== 0 || c._hpEquipApplied)) {
      const newMax = Math.max(1, Math.floor(c.baseMaxHp * acc.hpMult) + acc.hpBonus);
      if (newMax !== c.maxHp) {
        const delta = newMax - c.maxHp;
        c.maxHp = newMax;
        if (c.hp > 0) c.hp = Math.max(1, Math.min(newMax, c.hp + delta));
      }
      c._hpEquipApplied = (acc.hpMult !== 1 || acc.hpBonus !== 0);
    }
    return c;
  }

  function refreshAllNpcEquipment() {
    activeCombatants.forEach(c => { if (!c.isPc || c.isNpcAlly) refreshNpcEquipment(c); });
  }

  // Elige el ataque adecuado según la distancia (igual que la ficha: cuerpo a cuerpo si
  // están adyacentes, arma a distancia si no) y comprueba la munición.
  function pickNpcAttack(m, isCaC) {
    refreshNpcEquipment(m);
    const list = m.attacks || [];
    const usable = a => a && (!a.isMissile || !a.fromLoot || (a.ammoLeft || 0) > 0);
    let sel = list[m.selectedAttackIdx] || list[0];

    if (isCaC) {
      if (sel && usable(sel)) return { atk: sel };
      const melee = list.find(a => a.isMelee);
      if (melee) { m.selectedAttackIdx = list.indexOf(melee); return { atk: melee, switched: true }; }
      const any = list.find(usable);
      return any ? { atk: any, switched: true } : { error: `${m.name} no tiene ningún ataque utilizable.` };
    }

    if (sel && sel.isMissile && usable(sel)) return { atk: sel };
    // Lanzadores con munición (arco, ballesta, honda) primero; lo arrojadizo, como último recurso.
    const missiles = list.filter(a => a.isMissile).sort((a, b) => (b.reqAmmo ? 1 : 0) - (a.reqAmmo ? 1 : 0));
    if (missiles.length === 0) {
      return { error: `${m.name} no tiene ningún arma a distancia equipada (arco, ballesta, honda o arma arrojadiza en su inventario).` };
    }
    const ready = missiles.find(usable);
    if (!ready) {
      const w = missiles[0];
      const what = w.reqAmmo ? `munición (${w.reqAmmo.replace('flecha', 'flechas').replace('virote', 'virotes').replace('piedra', 'piedras')})` : 'armas arrojadizas';
      return { error: `${m.name} tiene ${w.name.replace(/\s*\(Mun:.*$/, '')} pero se ha quedado sin ${what}.` };
    }
    m.selectedAttackIdx = list.indexOf(ready);
    return { atk: ready, switched: true };
  }

  function npcSigned(n) { return n === 0 ? '' : (n > 0 ? `+${n}` : `${n}`); }

  // Gasta munición / arroja el arma. Devuelve {ok, note, dropped}.
  function consumeNpcMissile(actor, action) {
    const wName = String(action.weaponName || '').toLowerCase();
    let reqAmmo = action.reqAmmo || null;
    let thrownKey = action.thrownKey || null;
    const fromLoot = !!action.fromLoot;

    if (!reqAmmo && !thrownKey) {
      // Ataque natural del bestiario: se detecta como antes, pero solo gasta si hay con qué.
      if (/\barcos?\b/i.test(wName)) reqAmmo = 'flecha';
      else if (/\bballestas?\b/i.test(wName)) reqAmmo = 'virote';
      else if (/\bhondas?\b/i.test(wName)) reqAmmo = 'piedra';
      else if (/\b(arrojadiz[ao]s?|dagas?|hachas? de mano|lanzas?|jabalinas?)\b/i.test(wName)) thrownKey = wName.replace(/\s*\([^)]*\)\s*$/, '').trim();
      if (!reqAmmo && !thrownKey) return { ok: true, note: '' };
    }

    if (reqAmmo) {
      if (npcCountAmmo(actor, reqAmmo) > 0) {
        npcDeductAmmo(actor, reqAmmo, 1);
        return { ok: true, note: ` [-1 ${reqAmmo}, quedan ${npcCountAmmo(actor, reqAmmo)}]` };
      }
      return fromLoot ? { ok: false, ammo: reqAmmo } : { ok: true, note: '' };
    }

    const lootName = (actor.lootItems || []).map(npcItemName).find(n => npcStripQty(n).toLowerCase() === String(thrownKey).toLowerCase());
    if (lootName) {
      const itemName = npcStripQty(lootName);
      npcDeductThrown(actor, itemName);
      return { ok: true, note: ` [Arroja ${itemName}]`, dropped: itemName };
    }
    return fromLoot ? { ok: false, ammo: thrownKey } : { ok: true, note: '' };
  }

  function toggleNpcItemEquipped(monsterId, idx, checked) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m || !Array.isArray(m.lootItems) || !m.lootItems[idx]) return;
    if (typeof m.lootItems[idx] === 'string') m.lootItems[idx] = { name: m.lootItems[idx], weight: 0 };
    m.lootItems[idx].equipped = !!checked;
    refreshNpcEquipment(m);
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
    setTimeout(() => { const p = document.getElementById('combat-info-panel-' + monsterId); if (p) { p.style.display = 'none'; openCombatMonsterInfo(monsterId); } }, 0);
  }

  function syncLootWeaponsToAttacks(c) {
    refreshNpcEquipment(c);
  }

  function buildAttackSelectOptions(c) {
    refreshNpcEquipment(c);
    const options = [];
    if (!Array.isArray(c.attacks)) return options;
    c.attacks.forEach((a, idx) => options.push({ label: a.name, idx: idx }));
    return options;
  }

  // CA efectiva del PNJ (ya aplicada a c.ac por refreshNpcEquipment). Devuelve los datos
  // para mostrarla en el sistema de CA elegido (desc/asc).
  function getNpcEffectiveAC(c) {
    refreshNpcEquipment(c);
    const isAsc = document.getElementById('ac-system') && document.getElementById('ac-system').value === 'asc';
    const toShow = v => isAsc ? v : (19 - v);
    const eq = c.equip || {};
    const natural = eq.naturalAc !== undefined ? eq.naturalAc : c.ac;
    const parts = [];
    if (eq.armorName && eq.armorAsc > natural) parts.push(`${eq.armorName} (base ${toShow(eq.armorAsc)})`);
    if (eq.shield) parts.push(`escudo ${isAsc ? '+' : '-'}${eq.shield}`);
    if (eq.acBonus) parts.push(`objetos ${isAsc ? npcSigned(eq.acBonus) : npcSigned(-eq.acBonus)}`);
    return {
      original: toShow(natural),
      effective: toShow(c.ac),
      bonus: c.ac - natural,
      detail: parts.join(', ')
    };
  }

  function useNpcItem(monsterId, itemIdx) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m || !m.lootItems || !m.lootItems[itemIdx]) return;
    const item = m.lootItems[itemIdx];
    
    if (!confirm(`¿${m.name} usa "${item.name}"?\nEl objeto se consumirá o perderá una carga.`)) return;
    
    const lower = item.name.toLowerCase();
    
    if (/curar|sanaci[oó]n/i.test(lower)) {
        let healed = 0;
        if (lower.includes('graves')) healed = parseAndRollDice('2d6+2');
        else healed = parseAndRollDice('1d6+1');
        m.hp = Math.min(m.maxHp, m.hp + healed);
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[OBJETO] ${m.name} usa ${item.name} y recupera ${healed} PG.`, 'sys-msg');
    } else {
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[OBJETO] ${m.name} usa ${item.name}.`, 'sys-msg');
    }
    
    const qtyMatch = item.name.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
    if (qtyMatch) {
        let qty = parseInt(qtyMatch[1] || qtyMatch[2]);
        if (qty > 1) {
            m.lootItems[itemIdx].name = item.name.replace(/\(x\d+\)$|x\s*\d+$/i, `(x${qty-1})`);
        } else {
            m.lootItems.splice(itemIdx, 1);
        }
    } else {
        m.lootItems.splice(itemIdx, 1);
    }
    
    _saveState();
    openCombatMonsterInfo(monsterId);
    renderCombatList();
  }

  function openCombatMonsterInfo(monsterId) {
    const c = activeCombatants.find(x => x.id === monsterId);
    if (!c) return;

    const panel = document.getElementById('combat-info-panel-' + monsterId);
    if (!panel) return;

    // Comportamiento de desplegable: si ya está abierto, lo cierra y ya está.
    const btn = document.querySelector(`.combat-row-btn[onclick*="openCombatMonsterInfo('${monsterId}')"]`);
    if (panel.style.display !== 'none') {
      panel.style.display = 'none';
      if (btn) btn.innerText = 'INFO ▾';
      return;
    }

    // Cierra cualquier otro panel de info abierto antes de abrir este.
    document.querySelectorAll('.combat-info-panel').forEach(p => { if (p !== panel) p.style.display = 'none'; });
    document.querySelectorAll('.combat-row-btn').forEach(b => { if (b !== btn && b.innerText.startsWith('INFO')) b.innerText = 'INFO ▾'; });

    const attackOptions = buildAttackSelectOptions(c);

    let equippedSelectHtml = '';
    if (attackOptions.length >= 1) {
      const currentIdx = (c.selectedAttackIdx !== undefined && c.selectedAttackIdx !== null) ? c.selectedAttackIdx : 0;
      equippedSelectHtml = `
        <div class="border padding-4 mb-4" style="background:#fafafa;">
          <div class="bold" style="font-size:0.75rem; margin-bottom:4px;">ARMA / ATAQUE EQUIPADO:</div>
          <select class="dm-select" style="min-height:30px; width:100%; font-size:0.9rem;" onchange="DMCombat.updateActionSelection('${c.id}', this.value)">
            ${attackOptions.map((opt) => `<option value="${opt.idx}" ${opt.idx === currentIdx ? 'selected' : ''}>${opt.label}</option>`).join('')}
          </select>
        </div>
      `;
    }

    let attacksHtml = '';
    if (Array.isArray(c.attacks) && c.attacks.length > 0) {
      attacksHtml = `<ul style="margin:4px 0; padding-left:18px;">` + c.attacks.map(a => `<li>${a.name}</li>`).join('') + `</ul>`;
    } else {
      attacksHtml = '<div class="italic text-muted">Sin ataques.</div>';
    }

    let spellsHtml = '';
    if (Array.isArray(c.spells) && c.spells.length > 0) {
      spellsHtml = `<div class="mt-4"><b>Conjuros:</b><ul style="margin:4px 0; padding-left:18px;">` + c.spells.map(s => `<li>${s}</li>`).join('') + `</ul></div>`;
    }

    refreshNpcEquipment(c);
    const ammoCounts = {
      flechas: npcCountAmmo(c, 'flecha'),
      virotes: npcCountAmmo(c, 'virote'),
      piedras: npcCountAmmo(c, 'piedra')
    };
    const silverArrows = npcCountAmmo(c, 'flecha de plata');
    let lootHtml = '';
    if (Array.isArray(c.lootItems) && c.lootItems.length > 0) {
      lootHtml = c.lootItems.map((item, idx) => {
        const nm = npcItemName(item);
        const lower = nm.toLowerCase();
        let useBtn = '';
        if (/poci[oó]n|pergamino/i.test(lower)) {
          useBtn = `<button type="button" class="btn-action clickable btn-small" style="font-size:0.6rem; padding:2px 4px; background:#b8860b; color:#fff;" onclick="DMCombat.useNpcItem('${c.id}', ${idx})">USAR</button>`;
        }
        // Casilla de equipar para lo que se lleva puesto (armaduras, escudos, anillos, capas...)
        const isWearable = npcIsMagicAccessory(nm) ||
          (/armadura|cota|cuero|malla|placas|coraza|loriga|escamas|anillas|hueso|drag[oó]n|piel|acolchada|completa|peto|camisote|escudo|rodela|broquel|paves|tarja/i.test(lower) && !npcIsAmmoItem(nm));
        const isWeaponItem = !isWearable && !!npcWeaponDamage(npcStripQty(nm)) && !npcIsAmmoItem(nm);
        let eqBox = '';
        if (isWearable || isWeaponItem) {
          eqBox = `<input type="checkbox" title="Equipado" ${npcIsEquipped(item) ? 'checked' : ''} onchange="DMCombat.toggleNpcItemEquipped('${c.id}', ${idx}, this.checked)" style="margin-right:4px;"> `;
        }
        return `<li style="list-style:none; margin-left:-14px;">${eqBox}${nm} ${useBtn}</li>`;
      }).join('');
      lootHtml = `<div class="mt-4"><b>Inventario/Botín:</b><ul style="margin:4px 0; padding-left:18px;">${lootHtml}</ul></div>`;
    }

    let ammoHtml = '';
    if (ammoCounts.flechas > 0 || ammoCounts.virotes > 0 || ammoCounts.piedras > 0 || silverArrows > 0) {
      ammoHtml = `<div style="font-size:0.8rem; color:#666; margin-top:2px;">Munición: Flechas (${ammoCounts.flechas}${silverArrows ? `, de plata ${silverArrows}` : ''}), Virotes (${ammoCounts.virotes}), Piedras (${ammoCounts.piedras})</div>`;
    }

    const baseType = getBaseMonsterType(c.name);
    const tracker = monsterCasualtyTracker[baseType] || {};
    const passedChecks = tracker.moraleChecksPassed || 0;

    // Ficha idéntica a la del bestiario (CA, DG, GAC0, MV, TS, ML/AL, PX/NA, TT, notas),
    // usando los datos originales del bestiario (c.fullStats) cuando existen, y los
    // valores en vivo del combate (PG actuales, moral, movimiento restante) por encima.
    const fs = c.fullStats || {};
    let notesHtml = '';
    if (Array.isArray(fs.notas) && fs.notas.length > 0) {
      notesHtml = `<ul style="margin:5px 0; padding-left:18px;">` + fs.notas.map(n => `<li style="margin-bottom:3px;">${n}</li>`).join('') + `</ul>`;
    }

    const caObj = getNpcEffectiveAC(c);
    let caHtml = `<div><strong>Clase de Armadura:</strong> CA ${caObj.effective} ${caObj.bonus !== 0 ? `<span style="color:#0056b3; font-size:0.75rem;">(Base ${caObj.original}${caObj.detail ? ' · ' + caObj.detail : ''})</span>` : `(Base ${caObj.original})`}</div>`;
    const eqs = c.equip || {};
    const bonusBits = [];
    if (eqs.strBonus) bonusBits.push(`FUE ${eqs.strScore - eqs.strBonus}→${eqs.strScore} (mod ${npcSigned(eqs.strMod) || '0'})`);
    if (eqs.dexBonus) bonusBits.push(`DES ${eqs.dexScore - eqs.dexBonus}→${eqs.dexScore} (mod ${npcSigned(eqs.dexMod) || '0'})`);
    if (eqs.atk) bonusBits.push(`ataque ${npcSigned(eqs.atk)}`);
    if (eqs.dmg) bonusBits.push(`daño ${npcSigned(eqs.dmg)}`);
    if (eqs.save) bonusBits.push(`TS ${npcSigned(eqs.save)}`);
    if (bonusBits.length) caHtml += `<div style="font-size:0.78rem; color:#0056b3;"><strong>Bonos de equipo:</strong> ${bonusBits.join(', ')}</div>`;

    panel.innerHTML = `
      <div style="border-bottom:1px solid #ccc; padding-bottom:6px; margin-bottom:8px;">
        ${caHtml}
        <div><strong>Dados de Golpe:</strong> ${fs.dg || (c.maxHp + ' PG')} (${c.hp} PG actuales)</div>
        ${fs.gac0 ? `<div><strong>GAC0:</strong> ${fs.gac0}</div>` : ''}
        <div><strong>Movimiento:</strong> ${fs.mv || (c.movementTotal + "' por asalto")}${fs.mv ? ` <span style="font-size:0.75rem; color:#666;">(quedan ${c.movementRemaining}' este asalto)</span>` : ''}</div>
        ${fs.ts ? `<div><strong>Salvaciones:</strong> ${fs.ts}</div>` : ''}
        <div><strong>Moral:</strong> ${c.morale}${fs.al ? ` | <strong>Alineamiento:</strong> ${fs.al}` : ''} <span style="font-size:0.75rem; color:#666;">(chequeos superados: ${passedChecks}/2)</span></div>
        ${(fs.px || fs.na) ? `<div>${fs.px ? `<strong>PX:</strong> ${fs.px}` : ''}${fs.px && fs.na ? ' | ' : ''}${fs.na ? `<strong>Número que aparece:</strong> ${fs.na}` : ''}</div>` : ''}
        ${fs.tt ? `<div><strong>Tipo de Tesoro:</strong> ${fs.tt}</div>` : ''}
      </div>
      ${c.isNpcAlly ? `<div class="mt-4" style="border:1px dashed #2e7d32; padding:6px; margin-bottom:6px;">
          <b>SEGUIDOR${getEmployer(c) ? ' de ' + getEmployer(c).name : ''}</b> · Lealtad: <b>${getRetainerLoyalty(c)}</b>${getEmployer(c) ? ' (por CAR del empleador, SRD)' : ''}
          <div style="margin-top:4px; display:flex; gap:6px; flex-wrap:wrap;">
            <button type="button" class="combat-row-btn-small" onclick="DMCombat.rollRetainerLoyalty('${c.id}')">CHEQUEO DE LEALTAD</button>
            <button type="button" class="combat-row-btn-small" onclick="DMCombat.allyPass('${c.id}')">NO ACTÚA ESTE ASALTO</button>
          </div>
        </div>` : ''}
      ${(c.isParalyzed || c.isPetrified) ? `<div class="mt-4"><button type="button" class="btn-action clickable" style="padding:4px 8px; background:#006064; color:#fff;" onclick="DMCombat.clearIncapacity('${c.id}')">${c.isPetrified ? 'RESTAURAR (piedra a carne)' : 'LIBERAR (fin de parálisis)'}</button></div>` : ''}
      ${equippedSelectHtml}
      <div><strong>Ataques disponibles:</strong>${attacksHtml}</div>
      ${ammoHtml}
      ${spellsHtml}
      ${lootHtml}
      ${notesHtml ? `<div class="mt-4"><strong>Rasgos y Habilidades:</strong>${notesHtml}</div>` : ''}
      <div class="mt-4 flex justify-between gap-5">
        <button type="button" class="btn-action clickable flex-1 justify-center" style="background:#b8860b; color:#fff; padding:6px;" onclick="DMCombat.openLootModal('${c.id}')">Botín</button>
        <button type="button" class="btn-action clickable flex-1 justify-center btn-danger" style="padding:6px;" onclick="DMCombat.removeCombatant('${c.id}')">Eliminar</button>
      </div>
    `;

    panel.style.display = 'block';
    if (btn) btn.innerText = 'INFO ▴';
  }

  function toggleMonsterLeader(monsterId, isLeader) {
    const c = activeCombatants.find(x => x.id === monsterId);
    if (!c) return;

    if (isLeader) {
      activeCombatants.forEach(other => {
        if (!other.isPc && other.id !== c.id && other.isLeader) {
          other.isLeader = false;
        }
      });
    }
    c.isLeader = !!isLeader;

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[LÍDER] ${c.name} ${isLeader ? 'marcado como' : 'ya no es'} líder del bando.`, 'sys-msg');
    }
    renderCombatList();
    _saveState();
  }

  function toggleSaveFailed(monsterId, isFailed) {
    const c = activeCombatants.find(x => x.id === monsterId);
    if (!c) return;
    c.saveFailedThisRound = !!isFailed;
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[SALVACIÓN] ${c.name} ${isFailed ? 'ha fallado' : 'no ha fallado'} una salvación este asalto.`, 'sys-msg');
    }
    _saveState();
  }

  function updateActionSelection(id, value) {
    const c = activeCombatants.find(x => x.id === id);
    if (!c) return;
    c.activeSpellIdx = -1;
    c.selectedAttackIdx = parseInt(value) || 0;
    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
    setTimeout(() => openCombatMonsterInfo(id), 0);
  }

  function setGridScale(scaleFeet) {
    gridScaleFeet = parseInt(scaleFeet) || 10;
    recalculateAllDistancesFromGrid();
    renderGrid();
    broadcastCombatState();
  }

  function setGridCellSizePx(sizePx) {
    if (!sizePx || sizePx < 10) return;
    gridCellSizePx = parseInt(sizePx) || 40;
    if (currentMapCalibration && currentGridSnippetUrl) {
      applyGridBackgroundUrl(currentGridSnippetUrl);
    }
    recalculateAllDistancesFromGrid();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function applyMapCalibration(url, gridColumns, gridRows, originOffsetX, originOffsetY) {
    currentMapCalibration = { url, gridColumns, gridRows, originOffsetX: originOffsetX || 0, originOffsetY: originOffsetY || 0 };
    gridOriginOffsetX = originOffsetX || 0;
    gridOriginOffsetY = originOffsetY || 0;
    applyGridBackgroundUrl(url);
    recalculateAllDistancesFromGrid();
    _saveState();
  }

  function getTokensForCanvasOverlay() {
    const mapWidthPx = currentRenderedMapWidthPx;
    const mapHeightPx = currentRenderedMapHeightPx;
    const tokenDiameter = Math.max(22, Math.round(gridCellSizePx * 0.85));

    return {
      mapWidthPx,
      mapHeightPx,
      tokens: activeCombatants.map(c => ({
        id: c.id,
        name: c.name,
        isPc: c.isPc,
        hp: c.hp,
        maxHp: c.maxHp,
        x: c.x + tokenDiameter / 2,
        y: c.y + tokenDiameter / 2
      }))
    };
  }

  function recalculateAllDistancesFromGrid() {
    const pcTokens = activeCombatants.filter(c => c.isPc && c.hp > 0);
    const references = pcTokens.length > 0 ? pcTokens : [{ x: 50, y: 50 }];

    activeCombatants.forEach(c => {
      if (!c.isPc) {
        let minFeet = Infinity;
        let minCells = Infinity;
        references.forEach(pc => {
          const dx = Math.abs(c.x - pc.x) / gridCellSizePx;
          const dy = Math.abs(c.y - pc.y) / gridCellSizePx;
          // Chebyshev, igual que getRelativeDistance/getCellDistance (ver ahí el porqué).
          const cells = Math.max(dx, dy);
          const feet = cells * gridScaleFeet;
          if (feet < minFeet) { minFeet = feet; minCells = cells; }
        });
        const distanceFeet = Math.round(minFeet);
        c.distFeet = distanceFeet;

        if (minCells <= 1) {
          c.dist = "Alcance cuerpo a cuerpo";
          c.zone = 0;
        } else if (distanceFeet <= 120) {
          c.dist = "Alcance a distancia";
          c.zone = 1;
        } else {
          c.dist = "Fuera de alcance";
          c.zone = 2;
        }
      }
    });

    recalcGroundItemReach();
  }

  const GROUND_ITEM_REACH_FEET = 10;

  function recalcGroundItemReach() {
    const modeSelect = document.getElementById('tactical-mode');
    const isMindMode = modeSelect && modeSelect.value === 'mind';
    const players = (typeof DMNetwork !== 'undefined') ? DMNetwork.getPlayersData() : {};

    groundItems.forEach(item => {
      if (isMindMode) {
        const itemZone = item.zone !== undefined ? item.zone : 0;
        item.reachablePeerIds = Object.keys(players).filter(pid => {
          const p = players[pid];
          const pZone = p && p.zone !== undefined ? p.zone : 0;
          return pZone === itemZone;
        });
      } else {
        const pcTokens = activeCombatants.filter(c => c.isPc && c.peerId);
        item.reachablePeerIds = pcTokens.filter(pc => {
          const dx = (pc.x - item.x) / gridCellSizePx;
          const dy = (pc.y - item.y) / gridCellSizePx;
          const distanceFeet = Math.round(Math.hypot(dx, dy) * gridScaleFeet);
          return distanceFeet <= GROUND_ITEM_REACH_FEET;
        }).map(pc => pc.peerId);
      }
    });
  }

  function broadcastGroundItems() {
    if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
      DMNetwork.sendToAll({
        type: 'SYNC_GROUND_ITEMS',
        payload: groundItems.map(i => ({
          id: i.id,
          name: i.name,
          charName: i.charName,
          zone: i.zone !== undefined ? i.zone : 0,
          x: i.x,
          y: i.y,
          reachablePeerIds: i.reachablePeerIds || []
        }))
      });
    }
    renderGroundItemsPanel();
  }

  function registerGroundItem(peerId, payload) {
    const { charName, itemName, weight, targetId, originZone } = payload;
    let x, y;
    let dist = 'Alcance cuerpo a cuerpo';
    let zone = originZone !== undefined ? originZone : 0;
    let targetName = null;

    if (targetId) {
      let target = activeCombatants.find(c => c.id === targetId || c.peerId === targetId);
      if (!target && lastKnownCombatantSnapshot[targetId]) {
        target = lastKnownCombatantSnapshot[targetId];
      }

      if (target) {
        x = target.x;
        y = target.y;
        dist = target.dist || dist;
        zone = target.zone !== undefined ? target.zone : zone;
        targetName = target.name;
      }
    }

    if (x === undefined) {
      const thrower = activeCombatants.find(c => c.isPc && c.peerId === peerId);
      x = thrower ? thrower.x : 50;
      y = thrower ? thrower.y : 50;
      zone = thrower && thrower.zone !== undefined ? thrower.zone : zone;
    }

    const diameter = Math.max(16, Math.round(gridCellSizePx * 0.6));
    const pad = (gridCellSizePx - diameter) / 2;
    const col = pxToCol(x);
    const row = pxToRow(y);
    x = Math.round(col * gridCellSizePx + pad);
    y = Math.round(row * gridCellSizePx + pad);

    const id = 'ground_' + Date.now() + '_' + Math.floor(Math.random() * 1000);
    groundItems.push({
      id,
      name: itemName,
      weight: weight || 0,
      x,
      y,
      dist,
      zone: parseInt(zone) || 0,
      originPeerId: peerId,
      originMonsterId: targetId || null,
      charName: charName || 'Alguien'
    });

    recalcGroundItemReach();

    const thrower = activeCombatants.find(c => c.isPc && c.peerId === peerId);
    const throwerName = charName || (thrower ? thrower.name : 'Alguien');
    const narrative = targetName
      ? `${throwerName} arroja su ${itemName}, que cae a los pies de ${targetName}.`
      : `${throwerName} deja caer su ${itemName} al suelo.`;

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[SUELO] ${narrative}`, 'sys-msg');
    }
    broadcastNarrative('OBJETO EN EL SUELO', narrative, narrative, []);
    broadcastGroundItems();
    broadcastCombatState();
    renderGrid();
    _saveState();
  }

  function resolvePickupRequest(peerId, payload) {
    const item = groundItems.find(i => i.id === payload.itemId);
    if (!item) return;

    recalcGroundItemReach();

    const modeSelect = document.getElementById('tactical-mode');
    const isMindMode = modeSelect && modeSelect.value === 'mind';
    const players = typeof DMNetwork !== 'undefined' ? DMNetwork.getPlayersData() : {};
    const pickerData = players[peerId];
    const pickerName = pickerData ? pickerData.name : 'Un compañero';

    // Fuera de combate no hay grid ni alcance que valga: quien lo pide, lo recoge.
    if (isCombatActive) {
      if (isMindMode) {
        const pZone = pickerData && pickerData.zone !== undefined ? pickerData.zone : 0;
        const itemZone = item.zone !== undefined ? item.zone : 0;
        if (pZone !== itemZone) return;
      } else {
        if (!item.reachablePeerIds || !item.reachablePeerIds.includes(peerId)) return;
      }
    }

    if (typeof DMNetwork !== 'undefined') {
      DMNetwork.injectItemToPlayer(peerId, pickerName, item.name, item.weight);
      DMNetwork.sendToPlayer(peerId, { type: 'PICKUP_CONFIRMED_SUCCESS', payload: { itemName: item.name } });
      if (!isCombatActive && typeof broadcastNarrative === 'function') {
        const nr = `${pickerName} recoge ${item.name} del suelo.`;
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[SUELO] ${nr}`, 'sys-msg');
        broadcastNarrative('OBJETO RECOGIDO', nr, nr, []);
      }

      if (item.originPeerId && item.originPeerId !== peerId) {
        DMNetwork.sendToPlayer(item.originPeerId, {
          type: 'PICKUP_CONFIRMED_LOSS',
          payload: { itemName: item.name, pickerName: pickerName }
        });
      }
    }

    groundItems = groundItems.filter(i => i.id !== item.id);
    broadcastGroundItems();
    broadcastCombatState();
    renderGrid();
    _saveState();
  }

  function resolvePickupAllRequest(peerId) {
    recalcGroundItemReach();

    const modeSelect = document.getElementById('tactical-mode');
    const isMindMode = modeSelect && modeSelect.value === 'mind';
    const players = typeof DMNetwork !== 'undefined' ? DMNetwork.getPlayersData() : {};
    const pickerData = players[peerId];
    const pickerName = pickerData ? pickerData.name : 'Un compañero';
    const pZone = pickerData && pickerData.zone !== undefined ? pickerData.zone : 0;

    if (groundItems.length === 0) return;

    const isInReach = (item) => {
      if (isMindMode) {
        const itemZone = item.zone !== undefined ? item.zone : 0;
        return itemZone === pZone;
      }
      return item.reachablePeerIds && item.reachablePeerIds.includes(peerId);
    };

    const allInReach = groundItems.every(isInReach);
    if (!allInReach) {
      if (typeof DMNetwork !== 'undefined') {
        DMNetwork.sendToPlayer(peerId, { type: 'DM_ALERT', payload: { title: 'FUERA DE ALCANCE', text: 'No todos los objetos del suelo están a tu alcance: recógelos de uno en uno.' } });
      }
      return;
    }

    const inReach = groundItems.slice();

    inReach.forEach(item => {
      if (typeof DMNetwork !== 'undefined') {
        DMNetwork.injectItemToPlayer(peerId, pickerName, item.name, item.weight);
        if (item.originPeerId && item.originPeerId !== peerId) {
          DMNetwork.sendToPlayer(item.originPeerId, {
            type: 'PICKUP_CONFIRMED_LOSS',
            payload: { itemName: item.name, pickerName: pickerName }
          });
        }
      }
    });

    if (typeof DMNetwork !== 'undefined') {
      DMNetwork.sendToPlayer(peerId, { type: 'PICKUP_CONFIRMED_SUCCESS', payload: { itemName: `${inReach.length} objeto(s)` } });
    }

    const pickedIds = new Set(inReach.map(i => i.id));
    groundItems = groundItems.filter(i => !pickedIds.has(i.id));
    broadcastGroundItems();
    broadcastCombatState();
    renderGrid();
    _saveState();
  }

  function npcPickupItem(itemId, monsterId) {
    const item = groundItems.find(i => i.id === itemId);
    const m = activeCombatants.find(c => c.id === monsterId && !c.isPc && c.hp > 0);
    if (!item || !m) return;

    const distPx = Math.hypot(m.x - item.x, m.y - item.y);
    const feet = Math.round((distPx / gridCellSizePx) * gridScaleFeet);
    if (feet > GROUND_ITEM_REACH_FEET) {
      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[SUELO] ${m.name} está demasiado lejos de "${item.name}" para recogerla (${feet}' de distancia).`, 'alert-msg');
      }
      return;
    }

    if (!Array.isArray(m.lootItems)) m.lootItems = [];
    m.lootItems.push({ name: item.name, weight: item.weight });
    refreshNpcEquipment(m);   // el arma/armadura recogida pasa por el parser de equipo

    if (item.originPeerId && typeof DMNetwork !== 'undefined') {
      DMNetwork.sendToPlayer(item.originPeerId, {
        type: 'PICKUP_CONFIRMED_LOSS',
        payload: { itemName: item.name, pickerName: m.name }
      });
    }

    const narrative = `${m.name} recoge ${item.name} del suelo — listo para usarlo.`;
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[SUELO] ${narrative}`, 'sys-msg');
    if (typeof broadcastNarrative === 'function') {
      broadcastNarrative('OBJETO RECOGIDO', narrative, narrative, []);
    }

    groundItems = groundItems.filter(i => i.id !== itemId);
    broadcastGroundItems();
    broadcastCombatState();
    renderCombatList();
    renderGrid();
    _saveState();
  }

  function renderGroundItemsPanel() {
    const panel = document.getElementById('ground-items-panel');
    if (!panel) return;

    if (groundItems.length === 0) {
      panel.innerHTML = '<div class="italic text-muted" style="font-size:0.8rem;">No hay objetos en el suelo.</div>';
      return;
    }

    const modeSelect = document.getElementById('tactical-mode');
    const isMindMode = modeSelect && modeSelect.value === 'mind';

    panel.innerHTML = groundItems.map(item => {
      let zoneSelector = '';
      if (isMindMode) {
        zoneSelector = `
          <select class="dm-select" style="font-size:0.75rem; padding:1px; margin-right:6px;" onchange="DMCombat.updateGroundItemZone('${item.id}', this.value)">
            <option value="0" ${item.zone === 0 ? 'selected' : ''}>Cerca</option>
            <option value="1" ${item.zone === 1 ? 'selected' : ''}>Medio</option>
            <option value="2" ${item.zone === 2 ? 'selected' : ''}>Lejos</option>
          </select>
        `;
      }

      let pickupBtnHtml;
      const selected = selectedMonsterId ? activeCombatants.find(c => c.id === selectedMonsterId && c.hp > 0) : null;
      if (!selected) {
        pickupBtnHtml = `<span class="italic text-muted" style="font-size:0.7rem;">Selecciona un enemigo primero</span>`;
      } else {
        const inReach = isMindMode
          ? (selected.zone !== undefined ? selected.zone : 0) === (item.zone !== undefined ? item.zone : 0)
          : (() => {
              const distPx = Math.hypot(selected.x - item.x, selected.y - item.y);
              const feet = Math.round((distPx / gridCellSizePx) * gridScaleFeet);
              return feet <= GROUND_ITEM_REACH_FEET;
            })();
        pickupBtnHtml = inReach
          ? `<button type="button" class="btn-action clickable" style="font-size:0.75rem; padding:2px 8px; background:#000; color:#fff;" onclick="DMCombat.npcPickupItem('${item.id}', '${selected.id}')">RECOGER (${selected.name})</button>`
          : `<span class="italic text-muted" style="font-size:0.7rem;">${selected.name} está fuera de alcance</span>`;
      }

      return `
      <div class="flex justify-between align-center" style="padding:4px 6px; border:1px solid #ccc; margin-bottom:4px; border-radius:2px; background:#fff;">
        <span style="font-size:0.8rem;"><b>${item.name}</b> <span class="text-muted">(de ${item.charName})</span></span>
        <div class="flex align-center gap-4">
          ${zoneSelector}
          ${pickupBtnHtml}
          <button type="button" class="btn-action clickable btn-danger" style="font-size:0.75rem; padding:2px 8px;" onclick="DMCombat.discardGroundItem('${item.id}')">RETIRAR</button>
        </div>
      </div>
      `;
    }).join('');
  }

  function discardGroundItem(itemId) {
    groundItems = groundItems.filter(i => i.id !== itemId);
    broadcastGroundItems();
    broadcastCombatState();
    renderGrid();
    _saveState();
  }

  function toggleTacticalMode() {
    const modeSelect = document.getElementById('tactical-mode');
    const gridContainer = document.getElementById('grid-container');
    if (!modeSelect || !gridContainer) return;

    if (modeSelect.value === 'grid') {
      gridContainer.style.display = 'block';
      syncConnectedPCsToGrid();
      setupGridPanListeners();
      recalculateAllDistancesFromGrid();
      renderGrid();
    } else {
      gridContainer.style.display = 'none';
    }

    renderCombatList();
    recalcGroundItemReach();
    broadcastGroundItems();
    broadcastCombatState();
  }

  function changeGridBackground() {
    const url = prompt("Introduce la URL de la imagen del mapa:");
    applyGridBackgroundUrl(url, true);
  }

  function setGridBackgroundFromModule(url) {
    if (!url) return;
    applyGridBackgroundUrl(url, true);
  }

  function setGridSnippetUrl(base64Url, meta = null) {
    currentGridSnippetUrl = base64Url;
    currentGridSnippetMeta = meta;
    updateGridPendingCropBadge();
    broadcastCombatState();
  }

  // fromRawLoad = true cuando se carga un mapa nuevo sin recortar todavía (requiere pincel antes de poder enviarse a jugadores)
  // Rejilla del tablero cuando no hay mapa: fondo claro con líneas finas y suaves.
  // (Antes eran líneas negras de 2px y, al restaurar el estado guardado como atajo
  // "background", el tablero podía quedar completamente oscuro.)
  function drawBlankGrid() {
    const gridContainer = document.getElementById('grid-container');
    const gridBoard = document.getElementById('grid-board');
    if (!gridContainer || !gridBoard) return;
    const cell = (gridCellSizePx && gridCellSizePx >= 10) ? gridCellSizePx : 40;
    const line = 'rgba(0,0,0,0.28)';
    gridContainer.style.background = '#e0e0e0';
    gridBoard.style.backgroundColor = '#ffffff';
    gridBoard.style.backgroundImage = `linear-gradient(${line} 1px, transparent 1px), linear-gradient(90deg, ${line} 1px, transparent 1px)`;
    gridBoard.style.backgroundSize = `${cell}px ${cell}px`;
    gridBoard.style.backgroundPosition = '0px 0px';
    gridBoard.style.backgroundRepeat = 'repeat';
    gridBoard.style.width = '1000px';
    gridBoard.style.height = '700px';
    gridBoard.style.minWidth = '1000px';
    gridBoard.style.minHeight = '700px';
  }

  function applyGridBackgroundUrl(url, fromRawLoad = false) {
    const gridContainer = document.getElementById('grid-container');
    const gridBoard = document.getElementById('grid-board');
    if (!gridContainer || !gridBoard) return;

    if (url && url.trim() !== '') {
      const cleanUrl = url.trim();
      currentGridSnippetUrl = cleanUrl;
      if (fromRawLoad && !(currentMapCalibration && currentMapCalibration.url === cleanUrl)) {
        // Mapa nuevo sin recortar: se limpia cualquier recorte anterior (era de otra imagen)
        // y NUNCA se emite a los jugadores hasta que el DM haga un recorte con el pincel.
        currentGridSnippetMeta = null;
      }
      gridContainer.style.background = '#e0e0e0';

      if (currentGridSnippetMeta && currentGridSnippetMeta.cropWidth) {
        const meta = currentGridSnippetMeta;
        const totalW = Math.max(100, Math.round(meta.cropWidth));
        const totalH = Math.max(100, Math.round(meta.cropHeight));

        gridBoard.style.backgroundColor = 'transparent';
        gridBoard.style.backgroundImage = `url('${cleanUrl}')`;
        gridBoard.style.backgroundSize = `${totalW}px ${totalH}px`;
        gridBoard.style.backgroundPosition = `0px 0px`;
        gridBoard.style.backgroundRepeat = `no-repeat`;
        gridBoard.style.width = `${totalW}px`;
        gridBoard.style.height = `${totalH}px`;
        currentRenderedMapWidthPx = totalW;
        currentRenderedMapHeightPx = totalH;

        if (currentMapCalibration && currentMapCalibration.gridColumns) {
          gridCellSizePx = Math.round(totalW / currentMapCalibration.gridColumns);
        }
      } else if (currentMapCalibration && currentMapCalibration.url === cleanUrl) {
        const totalW = Math.max(1000, Math.round(currentMapCalibration.gridColumns * gridCellSizePx));
        const totalH = Math.max(700, Math.round(currentMapCalibration.gridRows * gridCellSizePx));

        gridBoard.style.backgroundColor = 'transparent';
        gridBoard.style.backgroundImage = `url('${cleanUrl}')`;
        gridBoard.style.backgroundSize = `${totalW}px ${totalH}px`;
        gridBoard.style.backgroundPosition = `0px 0px`;
        gridBoard.style.backgroundRepeat = `no-repeat`;
        gridBoard.style.width = `${totalW}px`;
        gridBoard.style.height = `${totalH}px`;
        currentRenderedMapWidthPx = totalW;
        currentRenderedMapHeightPx = totalH;
      } else {
        gridBoard.style.backgroundColor = 'transparent';
        gridBoard.style.backgroundImage = `url('${cleanUrl}')`;
        gridBoard.style.backgroundSize = `cover`;
        gridBoard.style.backgroundPosition = `center center`;
        gridBoard.style.backgroundRepeat = `no-repeat`;
        gridBoard.style.width = `100%`;
        gridBoard.style.height = `100%`;
        currentRenderedMapWidthPx = null;
        currentRenderedMapHeightPx = null;
      }
    } else {
      currentMapCalibration = null;
      currentGridSnippetUrl = null;
      currentGridSnippetMeta = null;
      currentRenderedMapWidthPx = null;
      currentRenderedMapHeightPx = null;
      drawBlankGrid();
    }

    resetGridZoom();
    renderGrid();
    broadcastCombatState();
    _saveState();
    updateGridPendingCropBadge();

    if (fromRawLoad && currentGridSnippetUrl && !currentGridSnippetMeta) {
      checkAndRequireMapCrop();
    }
  }

  function resetGridBackground() {
    currentMapCalibration = null;
    currentGridSnippetUrl = null;
    currentGridSnippetMeta = null;
    applyGridBackgroundUrl('');
  }

  let gridListenersAttached = false;
  function setupGridPanListeners() {
    if (gridListenersAttached) return;
    const gridContainer = document.getElementById('grid-container');
    if (!gridContainer) return;

    gridContainer.addEventListener('mousedown', onGridMouseDown);
    window.addEventListener('mousemove', onGridMouseMove);
    window.addEventListener('mouseup', onGridMouseUp);
    gridContainer.addEventListener('wheel', onGridWheel, { passive: false });

    gridContainer.addEventListener('touchstart', onGridTouchStart, { passive: false });
    window.addEventListener('touchmove', onGridTouchMove, { passive: false });
    window.addEventListener('touchend', onGridTouchEnd);
    window.addEventListener('touchcancel', onGridTouchEnd);

    gridListenersAttached = true;
  }

  function onGridMouseDown(e) {
    if (e.target.closest('.token') || e.target.closest('.grid-toolbar')) return;
    const gridContainer = document.getElementById('grid-container');
    if (!gridContainer) return;

    isPanningGrid = true;
    gridPanStartX = e.clientX;
    gridPanStartY = e.clientY;
    gridScrollStartX = gridContainer.scrollLeft;
    gridScrollStartY = gridContainer.scrollTop;
  }

  function onGridMouseMove(e) {
    if (!isPanningGrid) return;
    const gridContainer = document.getElementById('grid-container');
    if (!gridContainer) return;

    const dx = e.clientX - gridPanStartX;
    const dy = e.clientY - gridPanStartY;
    gridContainer.scrollLeft = gridScrollStartX - dx;
    gridContainer.scrollTop = gridScrollStartY - dy;
  }

  function onGridMouseUp() {
    isPanningGrid = false;
  }

  function onGridTouchStart(e) {
    if (e.target.closest('.token') || e.target.closest('.grid-toolbar')) return;
    const gridContainer = document.getElementById('grid-container');
    if (!gridContainer) return;

    if (e.touches.length === 2) {
      isPanningGrid = false;
      isPinchingGrid = true;
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      gridPinchStartDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);
      gridPinchStartScale = gridZoomScale;
      return;
    }

    if (e.touches.length === 1 && !isPinchingGrid) {
      isPanningGrid = true;
      const t = e.touches[0];
      gridPanStartX = t.clientX;
      gridPanStartY = t.clientY;
      gridScrollStartX = gridContainer.scrollLeft;
      gridScrollStartY = gridContainer.scrollTop;
    }
  }

  function onGridTouchMove(e) {
    const gridContainer = document.getElementById('grid-container');
    if (!gridContainer) return;

    if (e.touches.length === 2 && isPinchingGrid) {
      e.preventDefault();
      const t1 = e.touches[0];
      const t2 = e.touches[1];
      const currentDist = Math.hypot(t2.clientX - t1.clientX, t2.clientY - t1.clientY);

      if (gridPinchStartDist > 0) {
        const factor = currentDist / gridPinchStartDist;
        const newScale = Math.max(GRID_ZOOM_MIN, Math.min(GRID_ZOOM_MAX, gridPinchStartScale * factor));
        const midX = (t1.clientX + t2.clientX) / 2;
        const midY = (t1.clientY + t2.clientY) / 2;
        applyGridZoom(newScale, midX, midY);
      }
      return;
    }

    if (!isPanningGrid || e.touches.length !== 1) return;
    const t = e.touches[0];
    const dx = t.clientX - gridPanStartX;
    const dy = t.clientY - gridPanStartY;
    gridContainer.scrollLeft = gridScrollStartX - dx;
    gridContainer.scrollTop = gridScrollStartY - dy;
  }

  function onGridTouchEnd(e) {
    if (e.touches.length === 0) {
      isPanningGrid = false;
      isPinchingGrid = false;
      gridPinchStartDist = 0;
    } else if (e.touches.length === 1) {
      isPinchingGrid = false;
      gridPinchStartDist = 0;
    }
  }

  function onGridWheel(e) {
    if (!e.ctrlKey) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.15 : 0.85;
    const newScale = Math.max(GRID_ZOOM_MIN, Math.min(GRID_ZOOM_MAX, gridZoomScale * factor));
    applyGridZoom(newScale, e.clientX, e.clientY);
  }

  function applyGridZoom(newScale, clientX, clientY) {
    const gridContainer = document.getElementById('grid-container');
    const gridBoard = document.getElementById('grid-board');
    if (!gridContainer || !gridBoard) return;

    const rect = gridContainer.getBoundingClientRect();
    const relX = clientX - rect.left;
    const relY = clientY - rect.top;

    const oldScale = gridZoomScale;
    const localX = (gridContainer.scrollLeft + relX) / oldScale;
    const localY = (gridContainer.scrollTop + relY) / oldScale;

    gridZoomScale = newScale;
    gridBoard.style.transform = `scale(${gridZoomScale})`;

    gridContainer.scrollLeft = localX * gridZoomScale - relX;
    gridContainer.scrollTop = localY * gridZoomScale - relY;
  }

  function resetGridZoom() {
    const gridBoard = document.getElementById('grid-board');
    if (!gridBoard) return;
    gridZoomScale = 1;
    gridBoard.style.transform = 'scale(1)';
  }

  function getItemEmoji(name) {
    const n = (name || '').toLowerCase();
    if (n.includes('daga') || n.includes('espada') || n.includes('estoque') || n.includes('corta')) return '🗡️';
    if (n.includes('hacha') || n.includes('alabarda')) return '🪓';
    if (n.includes('arco') || n.includes('flecha') || n.includes('virote')) return '🏹';
    if (n.includes('lanza') || n.includes('jabalina') || n.includes('pica')) return '🔱';
    if (n.includes('martillo') || n.includes('maza') || n.includes('garrote')) return '🔨';
    return '🎒';
  }

  function renderGrid() {
    const board = document.getElementById('grid-board');
    if (!board) return;

    board.innerHTML = '';
    renderSpawnBandOverlay(board);
    renderMovementRangeOverlay(board);
    const tokenDiameter = Math.max(22, Math.round(gridCellSizePx * 0.85));
    const tokenFontSize = Math.max(0.65, Math.min(1.15, tokenDiameter * 0.025)) + 'rem';

    activeCombatants.forEach(c => {
      sanitizeCombatant(c);
      const token = document.createElement('div');
      const initials = c.name.substring(0, 3).toUpperCase();

      token.className = `token ${c.isPc ? 'token-pc' : 'token-npc'}`;
      token.id = 'token_' + c.id;
      token.innerText = initials;

      const isPreparing = (c.isPc && playerDeclarations[c.peerId] && playerDeclarations[c.peerId].type === 'spell') || (!c.isPc && monsterDeclarations[c.id] && monsterDeclarations[c.id].type === 'spell');
      token.title = `${c.name} (${c.isPc ? 'PJ' : 'Enemigo'} | PG: ${c.hp}/${c.maxHp} | CA: ${c.ac})${isPreparing ? ' [CONJURO]' : ''}${c.isLeader ? ' [LÍDER]' : ''}${c.isFleeing ? ' [HUYE]' : ''}${c.isAsleep ? ' [DORMIDO]' : ''}`;

      token.style.width = tokenDiameter + 'px';
      token.style.height = tokenDiameter + 'px';
      token.style.fontSize = tokenFontSize;
      token.style.left = c.x + 'px';
      token.style.top = c.y + 'px';
      token.style.zIndex = '100';

      if (c.hp <= 0) {
        token.style.opacity = '0.35';
        token.style.textDecoration = 'line-through';
      }
      if (c.isDead) {
        token.title = `${c.name} — caído. Clic para ver/repartir su botín.`;
        token.style.cursor = 'pointer';
        token.style.borderColor = '#666';
      }
      if (c.isLeader && c.hp > 0) {
        token.style.borderColor = '#FFC107';
        token.style.borderWidth = '3px';
      }
      if (c.isFleeing) {
        token.style.opacity = '0.7';
      }
      if (!c.isPc && c.movedThisTurn) {
        token.style.outline = '3px solid #1565c0';
        token.style.outlineOffset = '2px';
        token.title += ' [MOVIDO ESTE TURNO]';
      }

      if (selectedMonsterId === c.id) {
        token.style.boxShadow = '0 0 0 3px #ffffff, 0 4px 10px rgba(0,0,0,0.5)';
        token.style.borderColor = '#ffffff';
        token.style.zIndex = '105';
      }

      if (isPreparing) {
        token.style.outline = '2px dashed #0056b3';
        token.style.outlineOffset = '2px';
      }

      const isCurrentTarget = activeCombatants.some(other =>
        other.plannedAction && other.plannedAction.targetId === (c.peerId || c.id)
      );
      if (isCurrentTarget) {
        token.style.outline = '3px dashed #b71c1c';
        token.style.outlineOffset = '2px';
      }

      token.onmousedown = (e) => startDrag(e, c.id, token);
      token.ontouchstart = (e) => startTouchDrag(e, c.id, token);

      board.appendChild(token);
    });

    const itemDiameter = Math.max(16, Math.round(gridCellSizePx * 0.6));
    const itemFontSize = Math.max(0.6, itemDiameter * 0.5) + 'px';

    groundItems.forEach(item => {
      const token = document.createElement('div');
      token.className = `token`;
      token.id = 'token_' + item.id;

      token.innerText = getItemEmoji(item.name);
      token.title = `${item.name} (de ${item.charName})`;

      token.style.width = itemDiameter + 'px';
      token.style.height = itemDiameter + 'px';
      token.style.fontSize = itemFontSize;
      token.style.left = item.x + 'px';
      token.style.top = item.y + 'px';
      token.style.background = 'rgba(255, 255, 255, 0.85)';
      token.style.color = '#000';
      token.style.border = '2px dashed #856404';
      token.style.borderRadius = '6px';
      token.style.zIndex = '50';

      token.onmousedown = (e) => startDrag(e, item.id, token);
      token.ontouchstart = (e) => startTouchDrag(e, item.id, token);

      board.appendChild(token);
    });
  }

  function renderSpawnBandOverlay(board) {
    if (!spawnBand) return;
    const div = document.createElement('div');
    div.className = 'spawn-band-overlay';
    div.style.left = spawnBand.x + 'px';
    div.style.top = spawnBand.y + 'px';
    div.style.width = spawnBand.width + 'px';
    div.style.height = spawnBand.height + 'px';
    div.innerHTML = `<div class="spawn-band-label">UMBRAL DE ENCUENTRO (${SPAWN_BAND_HEIGHT_FT}')</div>`;
    board.appendChild(div);
  }

  let highlightedMoverId = null;
  let movementRangeCache = {};

  function computeReachableCells(mover, others, cellPx, scaleFeet) {
    const cols = (currentMapCalibration && currentMapCalibration.gridColumns) || 200;
    const rows = (currentMapCalibration && currentMapCalibration.gridRows) || 200;
    const diameter = Math.max(22, Math.round(cellPx * 0.85));

    const moverCol = Math.floor((mover.x + diameter / 2 - gridOriginOffsetX) / cellPx);
    const moverRow = Math.floor((mover.y + diameter / 2 - gridOriginOffsetY) / cellPx);
    const maxSteps = Math.floor((mover.movementRemaining || 0) / (scaleFeet || 10));
    if (maxSteps <= 0) return [];

    const enemyCells = new Set();
    const allyCells = new Set();
    others.forEach(t => {
      if (t.hp !== undefined && t.hp <= 0) return;
      const c = Math.floor((t.x + diameter / 2 - gridOriginOffsetX) / cellPx);
      const r = Math.floor((t.y + diameter / 2 - gridOriginOffsetY) / cellPx);
      const key = c + ',' + r;
      if (!!t.isPc === !!mover.isPc) allyCells.add(key);
      else enemyCells.add(key);
    });

    const dist = new Map();
    const startKey = moverCol + ',' + moverRow;
    dist.set(startKey, 0);
    const queue = [[moverCol, moverRow, 0]];
    const reachable = [];
    const dirs = [[-1, -1], [-1, 0], [-1, 1], [0, -1], [0, 1], [1, -1], [1, 0], [1, 1]];

    while (queue.length) {
      const [col, row, d] = queue.shift();
      if (d >= maxSteps) continue;
      for (const [dc, dr] of dirs) {
        const nc = col + dc, nr = row + dr;
        if (nc < 0 || nr < 0 || nc >= cols || nr >= rows) continue;
        const key = nc + ',' + nr;
        if (dist.has(key)) continue;
        if (enemyCells.has(key)) continue;
        dist.set(key, d + 1);
        queue.push([nc, nr, d + 1]);
        if (!allyCells.has(key)) reachable.push({ col: nc, row: nr });
      }
    }
    return reachable;
  }

  function showMovementRange(id) {
    highlightedMoverId = id;
    if (!movementRangeCache[id]) {
      const mover = activeCombatants.find(c => c.id === id);
      if (mover && mover.hp > 0) {
        const others = activeCombatants.filter(c => c.id !== id);
        const moverSnapshot = {
          x: mover.x,
          y: mover.y,
          movementRemaining: mover.movementRemaining,
          isPc: mover.isPc
        };
        movementRangeCache[id] = computeReachableCells(moverSnapshot, others, gridCellSizePx, gridScaleFeet);
      } else {
        movementRangeCache[id] = [];
      }
    }
    renderGrid();
  }

  function clearMovementRange() {
    if (!highlightedMoverId) return;
    highlightedMoverId = null;
    renderGrid();
  }

  function renderMovementRangeOverlay(board) {
    if (!highlightedMoverId) return;
    const mover = activeCombatants.find(c => c.id === highlightedMoverId);
    if (!mover) return;
    const cells = movementRangeCache[highlightedMoverId] || [];

    cells.forEach(cell => {
      const div = document.createElement('div');
      div.className = 'movement-range-cell';
      div.style.position = 'absolute';
      div.style.left = (cell.col * gridCellSizePx + gridOriginOffsetX) + 'px';
      div.style.top = (cell.row * gridCellSizePx + gridOriginOffsetY) + 'px';
      div.style.width = gridCellSizePx + 'px';
      div.style.height = gridCellSizePx + 'px';
      div.style.background = mover.isPc ? 'rgba(0, 150, 255, 0.28)' : 'rgba(220, 30, 30, 0.28)';
      div.style.border = mover.isPc ? '1px solid rgba(0,120,255,0.6)' : '1px solid rgba(200,0,0,0.6)';
      div.style.pointerEvents = 'none';
      div.style.zIndex = '40';
      board.appendChild(div);
    });
  }

  function startDrag(e, id, tokenEl) {
    const c = activeCombatants.find(x => x.id === id);

    if (c && c.isDead) {
      e.stopPropagation();
      e.preventDefault();
      openLootModal(c.id);
      return;
    }

    if (c && !isTokenMovementAllowed(c)) {
      if (isDmActorTurn(c) && isCombatActive && !c.hasActed && !isUnlockMoveActive()) {
        e.stopPropagation();
        e.preventDefault();
        selectMonsterActor(c.id);
        return;
      }
      // Aliado seleccionado + toque sobre un enemigo: planifica su ataque.
      if (selectedMonsterId && isCombatActive && currentCombatTurn === 'pcs' && !c.isPc && !c.isDead && c.hp > 0) {
        e.stopPropagation();
        e.preventDefault();
        planMonsterAttackOnPc(selectedMonsterId, c.id);
        return;
      }
      // PJ bloqueado como objetivo: si hay un monstruo seleccionado, el toque
      // sobre el PJ debe ejecutar el ataque planificado, no perderse.
      if (c.isPc && selectedMonsterId && isCombatActive && currentCombatTurn === 'monsters') {
        e.stopPropagation();
        e.preventDefault();
        planMonsterAttackOnPc(selectedMonsterId, c.peerId || c.id.replace('pc_', ''));
        return;
      }
      return;
    }

    e.stopPropagation();
    e.preventDefault();

    dragHasMoved = false;
    draggedTokenId = id;
    if (c) {
      dragStartBoardX = c.x;
      dragStartBoardY = c.y;
      if (isCombatActive && c.hp > 0 && isDmActorTurn(c)) {
        showMovementRange(c.id);
      }
    }
    dragStartClientX = e.clientX;
    dragStartClientY = e.clientY;

    document.onmousemove = onDrag;
    document.onmouseup = stopDrag;
    window.addEventListener('mouseup', stopDrag, { once: true });
  }

  function onDrag(e) {
    if (!draggedTokenId) return;
    const gridBoard = document.getElementById('grid-board');
    if (!gridBoard) return;

    const rawDx = e.clientX - dragStartClientX;
    const rawDy = e.clientY - dragStartClientY;
    if (Math.hypot(rawDx, rawDy) > 4) {
      dragHasMoved = true;
    }

    const dx = rawDx / gridZoomScale;
    const dy = rawDy / gridZoomScale;

    let newX = dragStartBoardX + dx;
    let newY = dragStartBoardY + dy;

    let diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));
    if (draggedTokenId.startsWith('ground_')) diameter = Math.max(16, Math.round(gridCellSizePx * 0.6));

    const boardW = Math.max(1000, gridBoard.clientWidth || 1000);
    const boardH = Math.max(700, gridBoard.clientHeight || 700);

    newX = Math.max(0, Math.min(newX, boardW - diameter));
    newY = Math.max(0, Math.min(newY, boardH - diameter));

    if (draggedTokenId.startsWith('ground_')) {
      const item = groundItems.find(x => x.id === draggedTokenId);
      if (item) { item.x = newX; item.y = newY; }
    } else {
      const c = activeCombatants.find(x => x.id === draggedTokenId);
      if (c) {
        c.x = newX;
        c.y = newY;
      }
    }

    const tokenEl = document.getElementById('token_' + draggedTokenId);
    if (tokenEl) {
      tokenEl.style.left = newX + 'px';
      tokenEl.style.top = newY + 'px';
    }
  }

  function stopDrag() {
    try {
      if (draggedTokenId) {
        const c = activeCombatants.find(x => x.id === draggedTokenId);

        if (!dragHasMoved && c) {
          if (!c.isPc) {
            if (isCombatActive && currentCombatTurn === 'monsters' && !c.hasActed) {
              selectMonsterActor(c.id);
            } else if (isCombatActive && currentCombatTurn === 'pcs' && selectedMonsterId && !c.isDead && c.hp > 0) {
              planMonsterAttackOnPc(selectedMonsterId, c.id);
            }
          } else if (c.isPc) {
            if (c.isNpcAlly && isCombatActive && currentCombatTurn === 'pcs' && !c.hasActed) {
              selectMonsterActor(c.id);
            } else if (selectedMonsterId && currentCombatTurn !== 'pcs') {
              planMonsterAttackOnPc(selectedMonsterId, c.peerId || c.id.replace('pc_', ''));
            }
          }
          return;
        }

        const diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));

        if (c) {
          const centerPosX = c.x + diameter / 2;
          const centerPosY = c.y + diameter / 2;
          const col = Math.max(0, pxToCol(centerPosX));
          const row = Math.max(0, pxToRow(centerPosY));
          const cellPos = getCenteredCellCoords(col, row, diameter);

          if (isCombatActive && !c.isPc && !isUnlockMoveActive()) {
            const startCol = pxToCol(dragStartBoardX + diameter / 2);
            const startRow = pxToRow(dragStartBoardY + diameter / 2);
            const cellSteps = Math.max(Math.abs(col - startCol), Math.abs(row - startRow));
            const feetMoved = Math.round(cellSteps * gridScaleFeet);
            const limit = (c.movementRemaining !== undefined) ? c.movementRemaining : DEFAULT_ENCOUNTER_SPEED_FT;

            const reachable = movementRangeCache[c.id] || computeReachableCells({ x: dragStartBoardX, y: dragStartBoardY, movementRemaining: limit, isPc: c.isPc }, activeCombatants.filter(x => x.id !== c.id), gridCellSizePx, gridScaleFeet);
            const destValid = reachable.some(cell => cell.col === col && cell.row === row);

            if (feetMoved > limit || !destValid) {
              c.x = dragStartBoardX;
              c.y = dragStartBoardY;
            } else {
              c.x = cellPos.x;
              c.y = cellPos.y;
              c.movementRemaining = Math.max(0, limit - feetMoved);
              c.movementSpentThisRound = (c.movementSpentThisRound || 0) + feetMoved;
              c.movedThisTurn = feetMoved > 0 || c.movedThisTurn;
              checkAutoRetreatStatus(c);
            }
          } else {
            c.x = cellPos.x;
            c.y = cellPos.y;
          }
        }

        recalculateAllDistancesFromGrid();
        renderGrid();
        renderCombatList();
        _saveState();
      }
    } catch (err) {
      console.error("Error en stopDrag:", err);
    } finally {
      draggedTokenId = null;
      dragHasMoved = false;
      document.onmousemove = null;
      document.onmouseup = null;
      window.removeEventListener('mouseup', stopDrag);
    }
  }

  function startTouchDrag(e, id, tokenEl) {
    const c = activeCombatants.find(x => x.id === id);

    if (c && c.isDead) {
      e.stopPropagation();
      e.preventDefault();
      openLootModal(c.id);
      return;
    }

    if (c && !isTokenMovementAllowed(c)) {
      if (isDmActorTurn(c) && isCombatActive && !c.hasActed && !isUnlockMoveActive()) {
        e.stopPropagation();
        e.preventDefault();
        selectMonsterActor(c.id);
        return;
      }
      // Aliado seleccionado + toque sobre un enemigo: planifica su ataque.
      if (selectedMonsterId && isCombatActive && currentCombatTurn === 'pcs' && !c.isPc && !c.isDead && c.hp > 0) {
        e.stopPropagation();
        e.preventDefault();
        planMonsterAttackOnPc(selectedMonsterId, c.id);
        return;
      }
      // PJ bloqueado como objetivo: si hay un monstruo seleccionado, el toque
      // sobre el PJ debe ejecutar el ataque planificado, no perderse.
      if (c.isPc && selectedMonsterId && isCombatActive && currentCombatTurn === 'monsters') {
        e.stopPropagation();
        e.preventDefault();
        planMonsterAttackOnPc(selectedMonsterId, c.peerId || c.id.replace('pc_', ''));
        return;
      }
      return;
    }

    e.stopPropagation();

    dragHasMoved = false;
    draggedTokenId = id;
    if (c) {
      dragStartBoardX = c.x;
      dragStartBoardY = c.y;
      if (isCombatActive && c.hp > 0 && isDmActorTurn(c)) {
        showMovementRange(c.id);
      }
    }
    const t = e.touches[0];
    dragStartClientX = t.clientX;
    dragStartClientY = t.clientY;

    window.addEventListener('touchmove', onTouchDrag, { passive: false });
    window.addEventListener('touchend', stopTouchDrag);
    window.addEventListener('touchcancel', stopTouchDrag);
  }

  function onTouchDrag(e) {
    if (!draggedTokenId) return;
    e.preventDefault();

    const t = e.touches[0];
    const gridBoard = document.getElementById('grid-board');
    if (!gridBoard) return;

    const rawDx = t.clientX - dragStartClientX;
    const rawDy = t.clientY - dragStartClientY;
    if (Math.hypot(rawDx, rawDy) > 4) {
      dragHasMoved = true;
    }

    const dx = rawDx / gridZoomScale;
    const dy = rawDy / gridZoomScale;

    let newX = dragStartBoardX + dx;
    let newY = dragStartBoardY + dy;

    let diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));
    if (draggedTokenId.startsWith('ground_')) diameter = Math.max(16, Math.round(gridCellSizePx * 0.6));

    const boardW = Math.max(1000, gridBoard.clientWidth || 1000);
    const boardH = Math.max(700, gridBoard.clientHeight || 700);

    newX = Math.max(0, Math.min(newX, boardW - diameter));
    newY = Math.max(0, Math.min(newY, boardH - diameter));

    if (draggedTokenId.startsWith('ground_')) {
      const item = groundItems.find(x => x.id === draggedTokenId);
      if (item) { item.x = newX; item.y = newY; }
    } else {
      const c = activeCombatants.find(x => x.id === draggedTokenId);
      if (c) {
        c.x = newX;
        c.y = newY;
      }
    }

    const tokenEl = document.getElementById('token_' + draggedTokenId);
    if (tokenEl) {
      tokenEl.style.left = newX + 'px';
      tokenEl.style.top = newY + 'px';
    }
  }

  function stopTouchDrag() {
    try {
      if (draggedTokenId) {
        const c = activeCombatants.find(x => x.id === draggedTokenId);

        if (!dragHasMoved && c) {
          if (!c.isPc) {
            if (isCombatActive && currentCombatTurn === 'monsters' && !c.hasActed) {
              selectMonsterActor(c.id);
            } else if (isCombatActive && currentCombatTurn === 'pcs' && selectedMonsterId && !c.isDead && c.hp > 0) {
              planMonsterAttackOnPc(selectedMonsterId, c.id);
            }
          } else if (c.isPc) {
            if (c.isNpcAlly && isCombatActive && currentCombatTurn === 'pcs' && !c.hasActed) {
              selectMonsterActor(c.id);
            } else if (selectedMonsterId && currentCombatTurn !== 'pcs') {
              planMonsterAttackOnPc(selectedMonsterId, c.peerId || c.id.replace('pc_', ''));
            }
          }
          return;
        }

        const diameter = Math.max(22, Math.round(gridCellSizePx * 0.85));

        if (c) {
          const centerPosX = c.x + diameter / 2;
          const centerPosY = c.y + diameter / 2;
          const col = Math.max(0, pxToCol(centerPosX));
          const row = Math.max(0, pxToRow(centerPosY));
          const cellPos = getCenteredCellCoords(col, row, diameter);

          if (isCombatActive && !c.isPc && !isUnlockMoveActive()) {
            const startCol = pxToCol(dragStartBoardX + diameter / 2);
            const startRow = pxToRow(dragStartBoardY + diameter / 2);
            const cellSteps = Math.max(Math.abs(col - startCol), Math.abs(row - startRow));
            const feetMoved = Math.round(cellSteps * gridScaleFeet);
            const limit = (c.movementRemaining !== undefined) ? c.movementRemaining : DEFAULT_ENCOUNTER_SPEED_FT;

            const reachable = movementRangeCache[c.id] || computeReachableCells({ x: dragStartBoardX, y: dragStartBoardY, movementRemaining: limit, isPc: c.isPc }, activeCombatants.filter(x => x.id !== c.id), gridCellSizePx, gridScaleFeet);
            const destValid = reachable.some(cell => cell.col === col && cell.row === row);

            if (feetMoved > limit || !destValid) {
              c.x = dragStartBoardX;
              c.y = dragStartBoardY;
            } else {
              c.x = cellPos.x;
              c.y = cellPos.y;
              c.movementRemaining = Math.max(0, limit - feetMoved);
              c.movementSpentThisRound = (c.movementSpentThisRound || 0) + feetMoved;
              checkAutoRetreatStatus(c);
            }
          } else {
            c.x = cellPos.x;
            c.y = cellPos.y;
          }
        }

        recalculateAllDistancesFromGrid();
        renderGrid();
        renderCombatList();
        _saveState();
      }
    } catch (err) {
      console.error("Error en stopTouchDrag:", err);
    } finally {
      draggedTokenId = null;
      dragHasMoved = false;
      window.removeEventListener('touchmove', onTouchDrag);
      window.removeEventListener('touchend', stopTouchDrag);
      window.removeEventListener('touchcancel', stopTouchDrag);
    }
  }

  function rollSurprise() {
    const dmRoll = Math.floor(Math.random() * 6) + 1;
    const pcRoll = Math.floor(Math.random() * 6) + 1;

    const pcSurprised = (pcRoll <= 2);
    const monstersSurprised = (dmRoll <= 2);

    let resultMsg = "";
    if (pcSurprised && monstersSurprised) resultMsg = `Ambos bandos están sorprendidos (1-2 en 1d6).`;
    else if (pcSurprised) resultMsg = `Aventureros SORPRENDIDOS (Pierden 1 asalto).`;
    else if (monstersSurprised) resultMsg = `Enemigos SORPRENDIDOS (Atacáis libre).`;
    else resultMsg = `Ningún bando está sorprendido. Todos en alerta.`;

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[SORPRESA OSE] PJ: ${pcRoll} | Enemigos: ${dmRoll} -> ${resultMsg}`, 'roll-msg');
      DMApp.updateLiveHUD(`Sorpresa: ${resultMsg}`, 'neutral');
    }

    if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
      DMNetwork.sendToAll({
        type: 'DM_ALERT',
        payload: { title: 'CHEQUEO DE SORPRESA (1d6)', text: resultMsg }
      });
    }

    executeDiceAnimation('CHEQUEO DE SORPRESA (1d6)', `Tirada PJ: ${pcRoll} (1-2 sorprende)<br>Tirada Enemigos: ${dmRoll}`, resultMsg, [
      { faces: 6, result: pcRoll },
      { faces: 6, result: dmRoll }
    ]);
  }

  function rollMonsterReaction() {
    const r1 = Math.floor(Math.random() * 6) + 1;
    const r2 = Math.floor(Math.random() * 6) + 1;
    const total = r1 + r2;

    let res = "";
    if (total <= 2) res = "Hostil, ataca de inmediato";
    else if (total <= 5) res = "Poco amistoso, actitud amenazante";
    else if (total <= 8) res = "Neutral, incierto / a la expectativa";
    else if (total <= 11) res = "Indiferente, desinteresado / poco hostil";
    else res = "Amistoso y servicial";

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[REACCIÓN MONSTRUO 2d6] ${r1} + ${r2} = ${total}: ${res}`, 'roll-msg');
      DMApp.updateLiveHUD(`Reacción (${total}): ${res}`, 'neutral');
    }

    executeDiceAnimation('REACCIÓN DEL MONSTRUO (2d6)', `Tirada de Reacción: ${r1} + ${r2} = <b>${total}</b>`, res, [
      { faces: 6, result: r1 },
      { faces: 6, result: r2 }
    ]);
  }

  function rollRetainerReaction() {
    const r1 = Math.floor(Math.random() * 6) + 1;
    const r2 = Math.floor(Math.random() * 6) + 1;
    const total = r1 + r2;

    let res = "";
    if (total <= 2) res = "Desprecio (-1 a reclutar)";
    else if (total <= 5) res = "Oferta rechazada";
    else if (total <= 8) res = "Indeciso (renegociar o tirar de nuevo)";
    else if (total <= 11) res = "Oferta aceptada";
    else res = "Oferta aceptada con entusiasmo (+1 a Lealtad)";

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[CONTRATACIÓN 2d6] ${r1} + ${r2} = ${total}: ${res}`, 'roll-msg');
      DMApp.updateLiveHUD(`Sirviente (${total}): ${res}`, 'neutral');
    }

    executeDiceAnimation('REACCIÓN SIRVIENTE (2d6)', `Tirada de Contratación: ${r1} + ${r2} = <b>${total}</b>`, res, [
      { faces: 6, result: r1 },
      { faces: 6, result: r2 }
    ]);
  }

  function openMoraleModal() {
    const container = document.getElementById('dm-morale-targets-list');
    if (!container) return;

    container.innerHTML = '';
    const activeMonsters = activeCombatants.filter(c => !c.isPc && c.hp > 0);

    if (activeMonsters.length === 0) {
      container.innerHTML = '<div class="italic text-muted text-center" style="font-size:0.85rem; padding:8px;">No hay enemigos activos.</div>';
    } else {
      const grouped = {};
      activeMonsters.forEach(m => {
        const base = m.name.replace(/\s*\d+$/, '').trim();
        if (!grouped[base]) grouped[base] = { name: base, morale: m.morale, count: 0 };
        grouped[base].count++;
      });

      for (let k in grouped) {
        const item = grouped[k];
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'btn-action clickable';
        btn.style.cssText = 'width:100%; justify-content:space-between; padding:8px; background:#880000; color:#fff;';
        btn.innerHTML = `<span>${item.name} (${item.count} activos)</span><span class="bold">Moral: ${item.morale}</span>`;
        btn.onclick = () => {
          const modal = document.getElementById('dm-morale-modal');
          if (modal) modal.style.display = 'none';
          rollMoraleCheck(item.morale, item.name);
        };
        container.appendChild(btn);
      }
    }

    const modal = document.getElementById('dm-morale-modal');
    if (modal) modal.style.display = 'flex';
  }

  function rollMoraleCheck(customMorale = null, monsterTypeName = "Enemigo") {
    let targetMorale = customMorale;
    if (!targetMorale) {
      const input = document.getElementById('dm-morale-input');
      targetMorale = parseInt(input ? input.value : 7) || 7;
    }

    const r1 = Math.floor(Math.random() * 6) + 1;
    const r2 = Math.floor(Math.random() * 6) + 1;
    const total = r1 + r2;

    const passed = (total <= targetMorale);
    const msg = passed
      ? `Supera Moral (${total} <= ${targetMorale}). Continúa luchando.`
      : `FALLA MORAL (${total} > ${targetMorale}). Huye o se rinde.`;

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[MORAL] ${monsterTypeName} -> ${r1} + ${r2} = ${total} vs Moral ${targetMorale}: ${msg}`, passed ? 'sys-msg' : 'alert-msg');
      DMApp.updateLiveHUD(`Moral ${monsterTypeName} [${targetMorale}]: ${passed ? 'Resiste' : 'HUYE'}`, passed ? 'success' : 'failure');
    }

    broadcastNarrative(
      `CHEQUEO DE MORAL: ${monsterTypeName}`,
      `Moral Objetivo: <b>${targetMorale}</b><br>Tirada: ${r1} + ${r2} = <b>${total}</b>`,
      msg,
      [{ faces: 6, result: r1 }, { faces: 6, result: r2 }]
    );
  }

  function rollDmDie(faces) {
    const roll = Math.floor(Math.random() * faces) + 1;
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[DADO DM] 1d${faces}: Resultado = ${roll}`, 'roll-msg');
      DMApp.updateLiveHUD(`Tirada DM 1d${faces}: ${roll}`, 'neutral');
    }
    executeDiceAnimation(`TIRADA 1d${faces}`, `Dado libre de ${faces} caras`, `Resultado: <b>${roll}</b>`, [{ faces: faces, result: roll }]);
  }

  function rollEncounterCheck() {
    const settings = (typeof DMNetwork !== 'undefined' && DMNetwork.getTrackerSettings) ? DMNetwork.getTrackerSettings() : {};
    const threshold = settings.encounterChance !== undefined ? parseInt(settings.encounterChance) : 2;
    const mode = settings.encounterMode || 'auto';
    const activeZone = settings.activeZoneId || '';

    const roll = Math.floor(Math.random() * 6) + 1;
    const isEncounter = (roll <= threshold);
    const msg = isEncounter
      ? `ENCUENTRO ALEATORIO (${roll} en 1d6 <= ${threshold})`
      : `Sin encuentro (${roll} en 1d6 > ${threshold})`;

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[CHEQUEO ENCUENTRO] ${msg}`, isEncounter ? 'alert-msg' : 'sys-msg');
      DMApp.updateLiveHUD(msg, isEncounter ? 'failure' : 'success');
    }

    executeDiceAnimation('ENCUENTRO (1d6)', `Chequeo errantes (1-${threshold} en 1d6)`, msg, [{ faces: 6, result: roll }]);

    if (isEncounter) {
      setTimeout(() => {
        if (typeof DMModules !== 'undefined') {
          if (mode === 'auto' && activeZone) DMModules.rollRandomEvent(activeZone);
          else if (mode !== 'manual' && DMModules.promptEncounterTable) DMModules.promptEncounterTable();
        }
      }, 1800);
    }
  }

  function rollFormula() {
    const input = document.getElementById('dm-dice-formula');
    if (!input || !input.value.trim()) return;

    const formula = input.value.trim();
    const result = parseAndRollDice(formula);

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[FÓRMULA DADOS] ${formula} -> Total: ${result}`, 'roll-msg');
      DMApp.updateLiveHUD(`Fórmula (${formula}): ${result}`, 'neutral');
    }
    executeDiceAnimation(`FÓRMULA (${formula})`, `Tirada personalizada`, `Total: <b>${result}</b>`, [{ faces: 6, result: result }]);
  }

  function rollFormulaModal() {
    const input = document.getElementById('dm-modal-formula');
    if (!input || !input.value.trim()) return;

    const formula = input.value.trim();
    const result = parseAndRollDice(formula);

    const modal = document.getElementById('free-dice-modal');
    if (modal) modal.style.display = 'none';

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[FÓRMULA DADOS] ${formula} -> Total: ${result}`, 'roll-msg');
      DMApp.updateLiveHUD(`Fórmula (${formula}): ${result}`, 'neutral');
    }
    executeDiceAnimation(`FÓRMULA (${formula})`, `Tirada personalizada`, `Total: <b>${result}</b>`, [{ faces: 6, result: result }]);
  }

  function parseAndRollDiceWithTrace(formula) {
    let total = 0;
    const dice = [];
    const tokens = String(formula || '1d6').match(/([+\-]?\s*\d+d\d+)|([+\-]?\s*\d+)/gi);
    if (!tokens) {
      const result = Math.floor(Math.random() * 6) + 1;
      return { total: result, dice: [{ faces: 6, result }] };
    }
    tokens.forEach(tok => {
      const clean = tok.replace(/\s/g, '');
      if (clean.toLowerCase().includes('d')) {
        const m = clean.match(/([+\-]?)(\d+)d(\d+)/i);
        if (!m) return;
        const sign = m[1] === '-' ? -1 : 1;
        const count = parseInt(m[2], 10);
        const faces = parseInt(m[3], 10);
        for (let i = 0; i < count; i++) {
          const result = Math.floor(Math.random() * faces) + 1;
          total += sign * result;
          dice.push({ faces, result });
        }
      } else {
        total += parseInt(clean, 10) || 0;
      }
    });
    return { total, dice };
  }

  function parseAndRollDice(formula) {
    let total = 0;
    const tokens = formula.match(/([\+\-]?\s*\d+d\d+)|([\+\-]?\s*\d+)/gi);
    if (!tokens) return Math.floor(Math.random() * 6) + 1;

    tokens.forEach(tok => {
      const cleanTok = tok.replace(/\s/g, '');
      if (cleanTok.includes('d')) {
        const parts = cleanTok.match(/([\+\-]?)(\d+)d(\d+)/i);
        if (parts) {
          const sign = parts[1] === '-' ? -1 : 1;
          const count = parseInt(parts[2]);
          const faces = parseInt(parts[3]);
          for (let i = 0; i < count; i++) {
            total += sign * (Math.floor(Math.random() * faces) + 1);
          }
        }
      } else {
        total += parseInt(cleanTok);
      }
    });

    return Math.max(0, total);
  }

  function generateVectorDie(faces, result, totalCount = 1) {
    let f = "white", fz = "24", p = "", tY = "62";
    let sizeClass = (totalCount > 6) ? "dice-tiny" : (totalCount > 3) ? "dice-small" : "";

    if (faces === 20) {
      p = `<polygon points="50,5 93,28 93,72 50,95 7,72 7,28" fill="#222" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><polygon points="30,45 70,45 50,75" fill="none" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="30" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="70" y2="45" stroke="#fff" stroke-width="2"/><line x1="93" y1="28" x2="70" y2="45" stroke="#fff" stroke-width="2"/><line x1="93" y1="72" x2="70" y2="45" stroke="#fff" stroke-width="2"/><line x1="93" y1="72" x2="50" y2="75" stroke="#fff" stroke-width="2"/><line x1="50" y1="95" x2="50" y2="75" stroke="#fff" stroke-width="2"/><line x1="7" y1="72" x2="50" y2="75" stroke="#fff" stroke-width="2"/><line x1="7" y1="72" x2="30" y2="45" stroke="#fff" stroke-width="2"/><line x1="7" y1="28" x2="30" y2="45" stroke="#fff" stroke-width="2"/>`;
    } else if (faces === 10 || faces === 100) {
      fz = "28"; tY = "75";
      p = `<polygon points="50,5 95,35 50,95 5,35" fill="#222" stroke="#fff" stroke-width="3"/><polyline points="5,35 25,45 50,35 75,45 95,35" fill="none" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="25" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="50" y2="35" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="75" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="95" x2="25" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="95" x2="75" y2="45" stroke="#fff" stroke-width="2"/>`;
    } else if (faces === 8) {
      fz = "26"; tY = "75";
      p = `<polygon points="50,5 95,50 50,95 5,50" fill="#222" stroke="#fff" stroke-width="3"/><polygon points="30,45 70,45 50,95" fill="none" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="30" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="70" y2="45" stroke="#fff" stroke-width="2"/><line x1="5" y1="50" x2="30" y2="45" stroke="#fff" stroke-width="2"/><line x1="95" y1="50" x2="70" y2="45" stroke="#fff" stroke-width="2"/>`;
    } else if (faces === 4) {
      fz = "30"; tY = "70";
      p = `<polygon points="50,15 95,85 5,85" fill="#222" stroke="#fff" stroke-width="4"/>`;
    } else if (faces === 12) {
      fz = "26"; tY = "68";
      p = `<polygon points="50,5 88,18 98,58 68,92 32,92 2,58 12,18" fill="#222" stroke="#fff" stroke-width="3"/>`;
    } else {
      fz = "42"; tY = "65";
      p = `<rect x="10" y="10" width="80" height="80" rx="10" fill="#222" stroke="#fff" stroke-width="4"/>`;
    }
    return `<svg class="dice-vector ${sizeClass}" viewBox="0 0 100 100">${p}<text class="dice-result-text" x="50" y="${tY}" fill="${f}" font-size="${fz}" text-anchor="middle" font-family="var(--font-heading)" font-weight="bold">${result}</text></svg>`;
  }

  function broadcastNarrative(title, breakdown, finalResult, diceArray) {
    executeDiceAnimation(title, breakdown, finalResult, diceArray);
    if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToAll) {
      DMNetwork.sendToAll({
        type: 'COMBAT_NARRATIVE',
        payload: { title, breakdown, finalResult, diceArray }
      });
    }
  }

  // Variante para tiradas ya renderizadas por otro cliente (jugador): en vez de regenerar
  // los dados a partir de faces/result, se inyecta directamente el HTML de los dados que
  // ya se dibujaron en origen, así todos ven exactamente la misma tirada en movimiento.
  // ---- Cola de narraciones del árbitro: cada tirada se queda en pantalla hasta que se cierra ----
  const dmNarrativeQueue = [];
  let dmNarrativeShowing = false;
  const dmNarrativeIdleWaiters = [];

  function dmOverlayEls() {
    return {
      overlay: document.getElementById('dice-result-overlay'),
      container: document.getElementById('dice-animation-container'),
      panel: document.getElementById('dice-result-panel')
    };
  }

  function whenDmNarrativeIdle(cb) {
    if (!dmNarrativeShowing && dmNarrativeQueue.length === 0) cb();
    else dmNarrativeIdleWaiters.push(cb);
  }

  function dmEnqueueNarrative(item) {
    dmNarrativeQueue.push(item);
    if (!dmNarrativeShowing) dmShowNextNarrative();
  }

  function dmCloseNarrative() {
    const { overlay, panel } = dmOverlayEls();
    // Mientras los dados aún ruedan no se puede cerrar (evita saltarse la tirada sin querer).
    if (dmNarrativeShowing && panel && panel.style.display === 'none') return;
    if (overlay) overlay.style.display = 'none';
    dmNarrativeShowing = false;
    dmShowNextNarrative();
  }

  function dmShowNextNarrative() {
    const item = dmNarrativeQueue.shift();
    if (!item) {
      dmNarrativeShowing = false;
      dmNarrativeIdleWaiters.splice(0).forEach(f => { try { f(); } catch (e) { console.error(e); } });
      return;
    }
    const { overlay, container, panel } = dmOverlayEls();
    if (!overlay || !container || !panel) { dmShowNextNarrative(); return; }

    dmNarrativeShowing = true;
    container.innerHTML = item.diceHtml || '';
    overlay.style.zIndex = '100020';
    overlay.style.display = 'flex';
    panel.style.display = 'none';
    container.querySelectorAll('.dice-vector').forEach(v => {
      v.classList.remove('dice-tumbling');
      void v.offsetWidth;
      v.classList.add('dice-tumbling');
    });

    setTimeout(() => {
      const resTitle = document.getElementById('result-title');
      const resBreak = document.getElementById('result-breakdown');
      const resFinal = document.getElementById('result-final');
      if (resTitle) resTitle.innerText = item.title;
      if (resBreak) resBreak.innerHTML = item.breakdown;
      if (resFinal) resFinal.innerHTML = item.finalResult;
      panel.style.display = 'flex';
      overlay.onclick = () => dmCloseNarrative();
      panel.querySelectorAll('button').forEach(btn => {
        btn.onclick = ev => { ev.stopPropagation(); dmCloseNarrative(); };
      });
    }, item.delay);
  }

  // Intro (o Escape) acepta la tirada que está en pantalla, igual que en la ficha del jugador.
  document.addEventListener('keydown', ev => {
    if (!dmNarrativeShowing) return;
    if (ev.key !== 'Enter' && ev.key !== 'Escape') return;
    const { overlay, panel } = dmOverlayEls();
    if (!overlay || overlay.style.display === 'none' || !panel || panel.style.display === 'none') return;
    ev.preventDefault();
    ev.stopPropagation();
    dmCloseNarrative();
  }, true);

  // Red de seguridad: si otro código cierra el overlay por su cuenta, la cola no se queda colgada.
  setInterval(() => {
    const { overlay } = dmOverlayEls();
    if (dmNarrativeShowing && overlay && overlay.style.display === 'none') {
      dmNarrativeShowing = false;
      dmShowNextNarrative();
    } else if (!dmNarrativeShowing && (dmNarrativeQueue.length > 0 || dmNarrativeIdleWaiters.length > 0)) {
      dmShowNextNarrative();
    }
  }, 500);

  function executeDiceAnimationRawHtml(title, breakdown, finalResult, diceHtml) {
    dmEnqueueNarrative({ title, breakdown, finalResult, diceHtml: diceHtml || '', delay: 900 });
  }

  function executeDiceAnimation(title, breakdown, finalResult, diceArray) {
    let html = '';
    (diceArray || []).forEach(d => { html += generateVectorDie(d.faces, d.result, diceArray.length); });
    dmEnqueueNarrative({ title, breakdown, finalResult, diceHtml: html, delay: (diceArray && diceArray.length) ? 1100 : 150 });
  }

  function purgeGhostPlayerTokens() {
    const players = (typeof DMNetwork !== 'undefined' && DMNetwork.getPlayersData) ? DMNetwork.getPlayersData() : {};
    const validPeerIds = Object.keys(players);
    const before = activeCombatants.length;

    activeCombatants = activeCombatants.filter(c => {
      if (!c.isPc) return true;
      if (!c.peerId) return true;
      return validPeerIds.includes(c.peerId) && players[c.peerId].isConnected !== false;
    });

    const removed = before - activeCombatants.length;
    if (removed > 0) {
      recalculateAllDistancesFromGrid();
      renderCombatList();
      renderGrid();
      broadcastCombatState();
      _saveState();
    }
    return removed;
  }

  function openLootModal(deadId) {
    const dead = activeCombatants.find(c => c.id === deadId);
    if (!dead) return;

    const modal = document.getElementById('dm-loot-modal');
    const title = document.getElementById('dm-loot-title');
    const body = document.getElementById('dm-loot-body');
    if (!modal || !body) return;

    if (title) title.innerText = `BOTÍN DE ${dead.name.toUpperCase()}`;

    // En un PNJ vivo, el botín que contiene un arma utilizable también forma parte
    // de su arsenal. Así, añadir «Arco corto» desde Botín lo hace aparecer en
    // «ARMA / ATAQUE EQUIPADO» sin obligar al DM a sacarlo y volverlo a recoger.
    syncLootWeaponsToAttacks(dead);

    const items = dead.lootItems || [];
    const selected = selectedMonsterId ? activeCombatants.find(c => c.id === selectedMonsterId && c.hp > 0 && !c.isDead) : null;

    let itemsHtml = '';
    if (items.length === 0) {
      itemsHtml = '<div class="italic text-muted" style="font-size:0.8rem; padding:6px; border:1px dashed #ccc;">No lleva nada de valor.</div>';
    } else {
      itemsHtml = items.map((item, idx) => {
        let takeBtn;
        if (!selected) {
          takeBtn = `<span class="italic text-muted" style="font-size:0.7rem;">Selecciona un PNJ en el grid para recoger</span>`;
        } else {
          takeBtn = `<button type="button" class="btn-action clickable" style="font-size:0.72rem; padding:2px 8px; background:#000; color:#fff;" onclick="DMCombat.npcLootItem('${deadId}', ${idx}, '${selected.id}')">COGER (${selected.name})</button>`;
        }
        return `
          <div class="flex justify-between align-center" style="padding:4px 6px; border:1px solid #ccc; margin-bottom:3px; border-radius:2px; background:#fff;">
            <span style="font-size:0.85rem;">${item.name}</span>
            <div class="flex gap-3">
              ${takeBtn}
              <button type="button" class="btn-delete" style="font-size:0.75rem;" onclick="DMCombat.removeLootItem('${deadId}', ${idx})">✕</button>
            </div>
          </div>
        `;
      }).join('');
    }

    body.innerHTML = `
      ${dead.isPc ? `
        <button type="button" class="btn-action clickable" style="width:100%; justify-content:center; margin-bottom:10px; background:var(--hp-green); color:#fff; padding:6px;" onclick="const h=prompt('¿Con cuántos PG se levanta ${dead.name.replace(/'/g, "\\'")}?', '1'); if(h) DMCombat.reviveCombatant('${deadId}', h); document.getElementById('dm-loot-modal').style.display='none';">REVIVIR</button>
      ` : ''}

      <div class="italic text-muted" style="font-size:0.75rem; margin-bottom:8px;">Botín de <b>${dead.name}</b>. Añade objetos manualmente o desde el compendio.</div>

      <div style="background:#fafafa; border:1px solid #ccc; padding:6px; margin-bottom:8px;">
        <div class="flex gap-3 align-center">
          <input type="text" id="loot-manual-input-${deadId}" class="dm-input flex-1" placeholder="Escribir objeto..." style="font-size:0.85rem;">
          <button type="button" class="btn-action clickable" style="padding:6px 10px; background:#1b5e20; color:#fff; font-size:0.78rem;" onclick="DMCombat.addManualLoot('${deadId}')">+ Añadir</button>
        </div>
        <div class="mt-3">
          <button type="button" class="btn-action clickable" style="width:100%; justify-content:center; padding:5px; background:#b8860b; color:#fff; font-size:0.78rem;" onclick="DMCombat.openTreasurePickerForLoot('${deadId}')">+ Añadir del compendio</button>
        </div>
      </div>

      <div style="max-height:200px; overflow-y:auto;">
        ${itemsHtml}
      </div>
    `;

    modal.style.display = 'flex';
  }

  function addManualLoot(deadId) {
    const dead = activeCombatants.find(c => c.id === deadId);
    if (!dead) return;

    const input = document.getElementById('loot-manual-input-' + deadId);
    if (!input || !input.value.trim()) return;

    if (!Array.isArray(dead.lootItems)) dead.lootItems = [];
    dead.lootItems.push({ name: input.value.trim(), weight: 0 });
    input.value = '';

    openLootModal(deadId);
    renderCombatList();
    _saveState();
  }

  function removeLootItem(deadId, idx) {
    const dead = activeCombatants.find(c => c.id === deadId);
    if (!dead || !dead.lootItems) return;
    dead.lootItems.splice(idx, 1);
    openLootModal(deadId);
    renderCombatList();
    _saveState();
  }

  function openTreasurePickerForLoot(deadId) {
    window.__lootPickerTargetDeadId = deadId;
    const modal = document.getElementById('dm-loot-modal');
    if (modal) modal.style.display = 'none';
    if (typeof DMModules !== 'undefined' && DMModules.openTreasureCompendiumModal) {
      DMModules.openTreasureCompendiumModal();
    }
  }

  function npcLootItem(deadId, itemIdx, monsterId) {
    const dead = activeCombatants.find(c => c.id === deadId);
    const m = activeCombatants.find(c => c.id === monsterId && !c.isPc && c.hp > 0);
    if (!dead || !m || !dead.lootItems || !dead.lootItems[itemIdx]) return;

    const item = dead.lootItems[itemIdx];
    if (!Array.isArray(m.attacks)) m.attacks = [];
    m.attacks = m.attacks.concat(parseMonsterAttacks(item.name));
    dead.lootItems.splice(itemIdx, 1);

    const narrative = `${m.name} saquea ${item.name} del cuerpo de ${dead.name}.`;
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[SAQUEO] ${narrative}`, 'sys-msg');
    broadcastNarrative('SAQUEO', narrative, narrative, []);

    openLootModal(deadId);
    renderCombatList();
    broadcastCombatState();
    _saveState();
  }

  function resolveLootRequest(peerId, payload) {
    const dead = activeCombatants.find(c => c.id === payload.deadId && c.isDead);
    if (!dead) return;

    const looter = activeCombatants.find(c => c.isPc && c.peerId === peerId);
    if (!looter) return;

    const distPx = Math.hypot(looter.x - dead.x, looter.y - dead.y);
    const feet = Math.round((distPx / gridCellSizePx) * gridScaleFeet);
    // Con el combate terminado se puede saquear sin tener en cuenta la posición en el grid.
    if (isCombatActive && feet > GROUND_ITEM_REACH_FEET) {
      if (typeof DMNetwork !== 'undefined') {
        DMNetwork.sendToPlayer(peerId, { type: 'DM_ALERT', payload: { title: 'FUERA DE ALCANCE', text: `No estás lo bastante cerca de ${dead.name} para saquearlo.` } });
      }
      return;
    }

    if (typeof payload.itemName === 'string' && payload.itemName.startsWith('SEL:')) {
      payload = Object.assign({}, payload, { items: payload.itemName.slice(4).split('|').filter(Boolean) });
    }
    const loot = Array.isArray(dead.lootItems) ? dead.lootItems : [];
    const nameOf = i => (typeof i === 'string' ? i : (i && i.name) || '');

    // El jugador puede dejarlo todo ('NONE'), cogerlo todo ('ALL'), un objeto concreto o una
    // selección (payload.items).
    if (payload.itemName === 'NONE' || (Array.isArray(payload.items) && payload.items.length === 0)) {
      const nTxt = `${looter.name} registra el cuerpo de ${dead.name} y decide no llevarse nada${loot.length ? ` (deja ${loot.map(nameOf).join(', ')})` : ''}.`;
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[SAQUEO] ${nTxt}`, 'sys-msg');
      broadcastNarrative('SAQUEO', nTxt, nTxt, []);
      return;
    }

    if (loot.length === 0) {
      const nTxt = `${looter.name} registra el cuerpo de ${dead.name}, pero no encuentra nada de valor.`;
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[SAQUEO] ${nTxt}`, 'sys-msg');
      broadcastNarrative('SAQUEO', nTxt, nTxt, []);
      return;
    }

    let toTake = [];
    if (Array.isArray(payload.items)) {
      const pool = loot.slice();
      payload.items.forEach(nm => {
        const i = pool.findIndex(x => nameOf(x) === nm);
        if (i !== -1) toTake.push(pool.splice(i, 1)[0]);
      });
    } else if (payload.itemName === 'ALL') {
      toTake = loot.slice();
    } else {
      const one = loot.find(i => nameOf(i) === payload.itemName);
      if (one) toTake = [one];
    }
    if (toTake.length === 0) return;

    toTake.forEach(item => {
      if (typeof DMNetwork !== 'undefined') {
        DMNetwork.injectItemToPlayer(peerId, looter.name, nameOf(item), (item && item.weight) || 0);
      }
    });
    toTake.forEach(t => {
      const idx = dead.lootItems.indexOf(t);
      if (idx !== -1) dead.lootItems.splice(idx, 1);
    });

    const left = (dead.lootItems || []).map(nameOf);
    const nTxt = `${looter.name} saquea el cuerpo de ${dead.name} y se lleva: ${toTake.map(nameOf).join(', ')}.` +
      (left.length ? ` Deja atrás: ${left.join(', ')}.` : ' No queda nada más.');
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[SAQUEO] ${nTxt}`, 'sys-msg');
    broadcastNarrative('SAQUEO', nTxt, nTxt, []);

    renderCombatList();
    broadcastCombatState();
    _saveState();
  }

  // ================== RESOLUCIÓN MECÁNICA DE CONJUROS EN COMBATE ==================
  // Antes, cualquier conjuro de monstruo se resolvía con un "1d6" fijo sin mirar el
  // conjuro real. Esto clasifica el conjuro (daño / curación / dormir / sin efecto
  // numérico) a partir de sus datos del SRD para poder tirar los dados de verdad y
  // aplicar el efecto sobre el objetivo al resolver el turno.

  // Extrae la fórmula de dados inicial de un texto de fórmula del SRD (p.ej.
  // "1d6+1 daño" -> "1d6+1"). Las fórmulas que escalan con el nivel del lanzador
  // ("Xd6 daño") sustituyen la X por una estimación a partir de los DG del monstruo.
  function extractDiceFormulaDM(text, casterLevelGuess) {
    if (!text) return null;
    let t = String(text).trim();
    if (/^X\s*d\s*\d+/i.test(t)) {
      t = t.replace(/^X/i, String(casterLevelGuess || 5));
    }
    const m = t.match(/\d+d\d+(?:\s*[\+\-]\s*\d+)?/i);
    return m ? m[0].replace(/\s+/g, '') : null;
  }

  // Estimación básica del "nivel de lanzador" de un monstruo a partir de sus Dados
  // de Golpe (fullStats.dg), para fórmulas de conjuro que escalan con el nivel
  // (Bola de fuego, Relámpago...). Es solo una aproximación: el DM puede corregir
  // el resultado a mano con los botones +/-PG si el módulo dice otra cosa.
  function guessCasterLevelDM(m) {
    const dg = (m && m.fullStats && m.fullStats.dg) || '';
    const match = String(dg).match(/\d+/);
    if (match) {
      const n = parseInt(match[0], 10);
      if (!isNaN(n) && n > 0) return Math.min(n, 20);
    }
    return 5;
  }

  function classifySpellEffectDM(spellName, sD, casterLevelGuess) {
    const lower = (spellName || '').toLowerCase();

    if (lower.includes('dormir')) {
      return { kind: 'sleep' };
    }
    if (/retener (persona|monstruo)/.test(lower)) {
      return { kind: 'paralyze', which: lower.includes('monstruo') ? 'monster' : 'person' };
    }
    if (/carne a piedra|piedra a carne|petrific/.test(lower)) {
      return { kind: 'petrify' };
    }

    if (sD && sD.f) {
      const formula = extractDiceFormulaDM(sD.f, casterLevelGuess);
      if (formula) {
        const fl = sD.f.toLowerCase();
        const isHeal = fl.includes('pg') && !lower.includes('causar');
        const isDamage = /da[nñ]o/.test(fl) || (lower.includes('causar') && fl.includes('pg'));
        // "3d6 criaturas" (Confusión) o "1d4 objetivos" no son daño: son cuántos afecta.
        if (isHeal) return { kind: 'heal', formula };
        if (isDamage) return { kind: 'damage', formula };
      }
    }

    return { kind: 'utility' };
  }

  function planMonsterAttackOnPc(monsterId, targetPcPeerId) {
    const m = activeCombatants.find(c => c.id === monsterId);
    const pc = activeCombatants.find(c => (c.isPc && (c.peerId === targetPcPeerId || c.id === 'pc_' + targetPcPeerId)) || c.id === targetPcPeerId);
    if (!m || !pc) return;

    const decl = monsterDeclarations[m.id];
    if (decl && decl.type === 'spell') {
      // Los conjuros se resuelven siempre con planMonsterSpellOnTarget (compartida con
      // el selector de objetivo en modal), para poder apuntar tanto a un PJ como a un
      // aliado (curar a un enemigo). Tocar el token de un PJ sigue funcionando como
      // atajo directo.
      planMonsterSpellOnTarget(monsterId, pc.id);
      return;
    }

    const dist = getRelativeDistance(m, pc);
    // Igual que la ficha del jugador: el arma depende de la distancia (cuerpo a cuerpo si
    // está adyacente, arma a distancia equipada si no) y se exige munición.
    const pick = pickNpcAttack(m, !!dist.isCaC);
    if (pick.error) { alert(pick.error); return; }
    const atk = pick.atk;
    const isMissile = !!(atk && atk.isMissile);
    if (pick.switched && typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[ARMA] ${m.name} usa ${atk.name} (${dist.isCaC ? 'cuerpo a cuerpo' : 'a distancia'}).`, 'sys-msg');
    }

    // Un arma cuerpo a cuerpo no se convierte mágicamente en ataque a distancia por
    // estar lejos. Si no es adyacente, hay que elegir un ataque a distancia válido.
    if (!isMissile && !dist.isCaC) {
      alert(`${atk ? atk.name : 'Este ataque'} es cuerpo a cuerpo: ${pc.name} está fuera de alcance.`);
      return;
    }
    refreshNpcEquipment(m);
    const eq = m.equip || { atk: 0, dmg: 0, strMod: 0, dexMod: 0 };
    const abilityAtk = isMissile ? eq.dexMod : eq.strMod;
    const dmgExtra = (atk.extraDmg || 0) + eq.dmg + (isMissile ? 0 : eq.strMod);

    // Cobertura: aviso de confirmación cada vez que se elige como objetivo a distancia
    // un token con cobertura, sea quien sea quien elija (aquí, el DM eligiendo objetivo
    // para un monstruo). La cobertura total ni siquiera deja completar la selección.
    if (isMissile && pc.coverLevel && pc.coverLevel !== 'none') {
      if (pc.coverLevel === 'total') {
        alert(`${pc.name} tiene cobertura total: no se le puede atacar a distancia.`);
        return;
      }
      const penalty = pc.coverLevel === 'heavy' ? -4 : -2;
      const label = pc.coverLevel === 'heavy' ? 'cobertura pesada' : 'cobertura parcial';
      if (!confirm(`${pc.name} tiene ${label} (${penalty} a la tirada de ataque).\n\n¿Deseas continuar el ataque?`)) return;
    }

    // Alcance corto/medio/largo (+1/0/-1): solo se puede calcular con precisión en
    // modo mapa (dist.feet); en modo abstracto (zonas) no hay pies reales, así que se
    // deja sin modificador de alcance.
    const rangeInfo = (isMissile && dist.feet !== undefined) ? getWeaponRangeMod(atk.name, dist.feet) : { mod: 0, label: '' };
    if (isMissile && rangeInfo.mod === null) {
      alert(`${atk.name} no llega tan lejos: ${pc.name} está más allá de su alcance largo.`);
      return;
    }

    m.plannedAction = {
      type: isMissile ? 'missile' : 'melee',
      weaponName: atk.name,
      targetId: pc.peerId || pc.id,
      dmgFormula: (atk.dmg || '1d6') + npcSigned(dmgExtra),
      ba: (atk.bonus || 0) + eq.atk + abilityAtk,
      reqAmmo: atk.reqAmmo || null,
      thrownKey: atk.thrownKey || null,
      fromLoot: !!atk.fromLoot,
      rangeMod: isMissile ? rangeInfo.mod : 0,
      rangeLabel: isMissile ? rangeInfo.label : '',
      isSlowWeapon: !isMissile && isSlowWeapon(atk.name)
    };

    m.hasActed = true;
    selectedMonsterId = null;

    renderCombatList();
    renderGrid();
    broadcastCombatState();
    if (m.isNpcAlly && currentCombatTurn === 'pcs') checkAutoEndTurn();

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[ATAQUE PLANIFICADO] ${m.name} -> ${pc.name} (${atk.name}).`, 'sys-msg');
      DMApp.updateLiveHUD(`${m.name} atacará a ${pc.name}`, 'failure');
    }

    updateTurnButtonUI();
  }

  // Abre un selector de objetivo en modal para el conjuro que el monstruo tiene
  // declarado, igual que hace la ficha del jugador al lanzar un conjuro de curación
  // (lista de objetivos + opción "sobre sí mismo"). Los conjuros de curación solo
  // listan aliados (otros monstruos); el resto lista a todo el mundo, igual que en
  // la ficha del jugador.
  function openMonsterSpellTargetModal(monsterId) {
    const m = activeCombatants.find(c => c.id === monsterId);
    const decl = monsterDeclarations[monsterId];
    if (!m || !decl || decl.type !== 'spell') return;

    const spellName = decl.spellName || (m.spells ? m.spells[0] : 'Magia');
    const sD = resolveOrCreateSpell(spellName);
    const casterLevelGuess = guessCasterLevelDM(m);
    const effect = classifySpellEffectDM(spellName, sD, casterLevelGuess);
    const isHeal = effect.kind === 'heal';
    // Bola de fuego/Relámpago y similares escalan con el nivel del lanzador ("Xd6
    // daño"). El bestiario no indica ese nivel para monstruos, así que aquí se ofrece
    // un campo editable con una estimación de partida (por DG) en vez de imponerla.
    const isLevelScaled = !!(sD && sD.f && /^X/i.test(String(sD.f).trim()));

    const others = activeCombatants.filter(c => c.id !== m.id && c.hp > 0 && !c.isDead);
    const targets = isHeal ? others.filter(c => !c.isPc) : others;

    const levelInputHtml = isLevelScaled
      ? `<div style="margin-bottom:8px; display:flex; align-items:center; gap:6px;">
           <label style="font-size:0.75rem; font-weight:bold;">Nivel de lanzador (${sD.f}):</label>
           <input type="number" id="dm-spell-caster-level" value="${casterLevelGuess}" min="1" max="20" class="dm-input" style="width:60px;">
         </div>`
      : '';

    const getLevelJs = isLevelScaled
      ? `(document.getElementById('dm-spell-caster-level') ? (parseInt(document.getElementById('dm-spell-caster-level').value)||${casterLevelGuess}) : ${casterLevelGuess})`
      : `${casterLevelGuess}`;

    const selfOptionHtml = isHeal
      ? `<button type="button" class="btn-action clickable" style="width:100%; justify-content:center; padding:8px; margin-bottom:6px; background:#2e7d32; color:#fff;" onclick="DMCombat.resolveMonsterSpellTarget('${m.id}', '${m.id}', ${getLevelJs})">SOBRE SÍ MISMO</button>`
      : '';

    const rowsHtml = targets.map(t => {
      const safeName = t.name.replace(/'/g, "\\'");
      const bg = t.isPc ? '#0056b3' : '#880000';
      return `
        <button type="button" class="btn-action clickable" style="width:100%; justify-content:space-between; padding:8px; margin-bottom:6px; background:${bg}; color:#fff;" onclick="DMCombat.resolveMonsterSpellTarget('${m.id}', '${t.id}', ${getLevelJs})">
          <span>${t.name}</span><span style="font-size:0.7rem;">${t.hp}/${t.maxHp} PG</span>
        </button>
      `;
    }).join('');

    const modalHtml = `
      <div id="dm-spell-target-modal" class="modal-overlay" style="display:flex; z-index:100022;" onclick="if(event.target===this) this.remove()">
        <div class="modal-content" style="max-width:400px;">
          <div class="modal-header">
            <h3 style="color:#fff; margin:0;">OBJETIVO: ${spellName}</h3>
            <button type="button" class="btn-delete" onclick="document.getElementById('dm-spell-target-modal').remove()">✕</button>
          </div>
          <div class="modal-body" style="padding:10px;">
            <p class="italic text-muted" style="margin:0 0 8px 0; font-size:0.78rem;">${m.name} lanza <b>${spellName}</b>. Elige el objetivo (también puedes tocar su token en la cuadrícula si es un PJ):</p>
            ${levelInputHtml}
            ${selfOptionHtml}
            ${rowsHtml || '<p class="italic text-muted" style="font-size:0.8rem;">No hay objetivos válidos en combate.</p>'}
          </div>
        </div>
      </div>
    `;

    const existing = document.getElementById('dm-spell-target-modal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  // Cobertura: el SRD deja la penalización a criterio del Árbitro ("El árbitro puede
  // asignar una penalización de -1 a -4 a las tiradas de ataque a distancia contra un
  // objetivo con cobertura parcial, o negarlas del todo si la cobertura es total").
  // Aquí se fija por token (PJ o monstruo), penaliza siempre a quien DISPARA (no
  // cambia la CA del objetivo), y solo afecta a ataques a distancia.
  const COVER_RULE_TEXT = 'El SRD deja la penalización de cobertura a criterio del Árbitro: se resta a la tirada de ATAQUE de quien dispara (la CA del objetivo no cambia), y solo afecta a ataques a distancia, nunca a cuerpo a cuerpo. "Parcial" cubre a medias (p.ej. tras una mesa o un aliado agachado): -2. "Pesada" cubre casi del todo (una tronera, una almena): -4. "Total" significa que no se puede seleccionar ese objetivo a distancia en absoluto (hay que verlo para dispararle). Cada vez que alguien elija un objetivo con cobertura, el juego pedirá confirmar el ataque mostrando la penalización.';

  function openCoverInfoModal() {
    const modalHtml = `
      <div id="dm-cover-info-modal" class="modal-overlay" style="display:flex; z-index:100023;" onclick="if(event.target===this) this.remove()">
        <div class="modal-content" style="max-width:420px;">
          <div class="modal-header">
            <h3 style="color:#fff; margin:0;">REGLA DE COBERTURA</h3>
            <button type="button" class="btn-delete" onclick="document.getElementById('dm-cover-info-modal').remove()">✕</button>
          </div>
          <div class="modal-body" style="padding:10px; font-size:0.85rem; line-height:1.4;">${COVER_RULE_TEXT}</div>
        </div>
      </div>
    `;
    const existing = document.getElementById('dm-cover-info-modal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  function openCoverModal() {
    const combatants = activeCombatants.filter(c => c.hp > 0 && !c.isDead);
    const levels = [
      { key: 'none', label: 'Ninguna', bg: '#eee', fg: '#000' },
      { key: 'partial', label: 'Parcial (-2)', bg: '#b8860b', fg: '#fff' },
      { key: 'heavy', label: 'Pesada (-4)', bg: '#b71c1c', fg: '#fff' },
      { key: 'total', label: 'Total', bg: '#4a148c', fg: '#fff' }
    ];

    const rowsHtml = combatants.map(c => {
      const current = c.coverLevel || 'none';
      const btnsHtml = levels.map(lv => `
        <button type="button" class="btn-action clickable btn-small" style="font-size:0.68rem; padding:4px 6px; background:${lv.key === current ? lv.bg : '#f5f5f5'}; color:${lv.key === current ? lv.fg : '#000'}; border:1px solid #999;" onclick="DMCombat.setCombatantCover('${c.id}', '${lv.key}')">${lv.label}</button>
      `).join('');
      return `
        <div style="display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:4px; padding:6px 0; border-bottom:1px solid #ddd;">
          <span style="font-weight:bold; font-size:0.82rem;">${c.name}${c.isPc ? ' <span style="font-size:0.65rem; color:#0056b3;">(PJ)</span>' : ''}</span>
          <div style="display:flex; gap:3px; flex-wrap:wrap;">${btnsHtml}</div>
        </div>
      `;
    }).join('');

    const modalHtml = `
      <div id="dm-cover-modal" class="modal-overlay" style="display:flex; z-index:100022;" onclick="if(event.target===this) this.remove()">
        <div class="modal-content" style="max-width:460px;">
          <div class="modal-header">
            <h3 style="color:#fff; margin:0;">COBERTURA</h3>
            <div style="display:flex; gap:6px; align-items:center;">
              <button type="button" class="btn-action clickable btn-small" style="font-size:0.7rem; padding:3px 8px;" onclick="DMCombat.openCoverInfoModal()">ℹ INFO</button>
              <button type="button" class="btn-delete" onclick="document.getElementById('dm-cover-modal').remove()">✕</button>
            </div>
          </div>
          <div class="modal-body" style="padding:10px;">
            <p class="italic text-muted" style="margin:0 0 8px 0; font-size:0.75rem;">Cobertura de cada combatiente frente a ataques A DISTANCIA. La decides tú según la escena; no se calcula sola.</p>
            ${rowsHtml || '<p class="italic text-muted">No hay combatientes activos.</p>'}
          </div>
        </div>
      </div>
    `;
    const existing = document.getElementById('dm-cover-modal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  function setCombatantCover(combatantId, level) {
    const c = activeCombatants.find(x => x.id === combatantId);
    if (!c) return;
    c.coverLevel = level;
    renderCombatList();
    renderGrid();
    syncRevealedMonstersToPlayers();
    broadcastCombatState();
    _saveState();
    openCoverModal(); // re-render con el estado actualizado
  }

  function resolveMonsterSpellTarget(monsterId, targetId, casterLevelOverride) {
    const modal = document.getElementById('dm-spell-target-modal');
    if (modal) modal.remove();
    planMonsterSpellOnTarget(monsterId, targetId, casterLevelOverride);
  }

  // Versión genérica de la planificación de un conjuro de monstruo: el objetivo puede
  // ser un PJ o cualquier otro combatiente (aliado), a diferencia de planMonsterAttackOnPc
  // que solo admite PJs.
  function planMonsterSpellOnTarget(monsterId, targetId, casterLevelOverride) {
    const m = activeCombatants.find(c => c.id === monsterId);
    const target = activeCombatants.find(c => c.id === targetId);
    if (!m || !target) return;

    const decl = monsterDeclarations[m.id];
    if (!decl || decl.type !== 'spell') return;

    const spellName = decl.spellName || (m.spells ? m.spells[0] : 'Magia');
    const sD = resolveOrCreateSpell(spellName);
    // Si el modal de objetivo ofreció un campo de nivel (conjuros que escalan, tipo
    // Bola de fuego), se usa lo que haya puesto el DM ahí; si no, la estimación por
    // DG de siempre.
    const casterLevelGuess = (casterLevelOverride && casterLevelOverride > 0) ? casterLevelOverride : guessCasterLevelDM(m);
    const effect = classifySpellEffectDM(spellName, sD, casterLevelGuess);

    m.plannedAction = {
      type: 'spell',
      spellName: spellName,
      targetId: target.id,
      effectKind: effect.kind,
      which: effect.which || null,
      dmgFormula: effect.formula || null,
      casterLevelGuess: casterLevelGuess
    };

    m.hasActed = true;
    selectedMonsterId = null;

    renderCombatList();
    renderGrid();
    broadcastCombatState();

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[CONJURO PLANIFICADO] ${m.name} -> ${target.name} (${spellName}).`, 'sys-msg');
      DMApp.updateLiveHUD(`${m.name} lanzará ${spellName} sobre ${target.name}`, 'failure');
    }

    updateTurnButtonUI();
  }

  function getRelativeDistance(entityA, entityB) {
    const modeSelect = document.getElementById('tactical-mode');
    const isMindMode = modeSelect && modeSelect.value === 'mind';

    if (isMindMode) {
      const zoneA = entityA.zone !== undefined ? entityA.zone : 0;
      const zoneB = entityB.zone !== undefined ? entityB.zone : 0;
      const diff = Math.abs(zoneA - zoneB);

      if (diff === 0) return { label: "Alcance cuerpo a cuerpo", diff, isCaC: true, inMissileRange: true };
      if (diff === 1) return { label: "Alcance a distancia", diff, isCaC: false, inMissileRange: true };
      return { label: "Fuera de alcance", diff, isCaC: false, inMissileRange: false };
    } else {
      const dx = Math.abs(entityA.x - entityB.x) / gridCellSizePx;
      const dy = Math.abs(entityA.y - entityB.y) / gridCellSizePx;
      // Distancia "de tablero" (Chebyshev): en una rejilla de mazmorra, una casilla en
      // diagonal cuesta igual que una en ortogonal (convención habitual old-school).
      // Antes se usaba la distancia euclídea real (Math.hypot), que penaliza la
      // diagonal (~1,41x) y podía dejar una ficha en diagonal justo adyacente FUERA
      // de cuerpo a cuerpo mientras una en ortogonal a la misma "distancia visual" sí
      // contaba.
      const cells = Math.max(dx, dy);
      const feet = Math.round(cells * gridScaleFeet);

      // Cuerpo a cuerpo = adyacente (1 casilla). El SRD dice "5' o menos", pero la
      // escala de pies por casilla la calibra el DM por mapa (por defecto 10'): con
      // 10'/casilla, ni dos fichas ortogonalmente adyacentes llegarían a 5', así que
      // el umbral con sentido en una rejilla es "una casilla de distancia", no un
      // número de pies fijo.
      if (cells <= 1) return { label: "Alcance cuerpo a cuerpo", feet, isCaC: true, inMissileRange: true };
      if (feet <= 120) return { label: "Alcance a distancia", feet, isCaC: false, inMissileRange: true };
      return { label: "Fuera de alcance", feet, isCaC: false, inMissileRange: false };
    }
  }

  function findSpellDataDM(name) {
    if (!name || typeof window.SPELLS_DB === 'undefined') return null;
    const cleanN = name.toLowerCase().trim();
    for (const c in window.SPELLS_DB) {
      for (const l in window.SPELLS_DB[c]) {
        for (const s of window.SPELLS_DB[c][l]) {
          const dbFull = s.n.toLowerCase();
          if (dbFull === cleanN) return s;
          if (dbFull.includes('↔')) {
            const parts = dbFull.split('↔').map(p => p.trim());
            if (parts[0] === cleanN || parts[1] === cleanN) return s;
          } else if (dbFull.includes(cleanN) || cleanN.includes(dbFull)) {
            return s;
          }
        }
      }
    }
    return null;
  }

  function getSpellFacesDM(dbSpell) {
    if (!dbSpell.n.includes('↔')) {
      return [{ name: dbSpell.n, formula: dbSpell.f, isRev: false }];
    }
    const parts = dbSpell.n.split('↔').map(s => s.trim());
    const lowerName = dbSpell.n.toLowerCase();
    let normalFormula = dbSpell.f, revFormula = dbSpell.f;
    if (lowerName.includes('curar heridas leves') || lowerName.includes('curar heridas ligeras')) {
      normalFormula = '1d6+1 PG'; revFormula = '1d6+1 dano';
    } else if (lowerName.includes('curar heridas graves')) {
      normalFormula = '2d6+2 PG'; revFormula = '2d6+2 dano';
    } else if (lowerName.includes('curar parálisis')) {
      normalFormula = null; revFormula = '2d6 turnos';
    }
    return [
      { name: parts[0], formula: normalFormula, isRev: false },
      { name: parts[1], formula: revFormula, isRev: true }
    ];
  }

  function dmCastMonsterSpellNow(monsterId, level, idx) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m || !m.spellsByLevel || !m.spellsByLevel[level] || !m.spellsByLevel[level][idx]) return;

    const entry = m.spellsByLevel[level][idx];
    const spellName = (typeof entry === 'string') ? entry : entry.name;
    const alreadySpent = (typeof entry === 'object' && entry.spent);

    // Misma regla que en la ficha del jugador: un conjuro ya gastado no se puede repetir.
    if (alreadySpent) {
      alert('Este espacio de conjuro ya ha sido utilizado.');
      return;
    }

    const sD = resolveOrCreateSpell(spellName);
    if (!sD) return;

    let dmg = null;
    if (sD.f) dmg = parseAndRollDice(sD.f);
    const customTag = sD.isCustom ? ' (conjuro propio del módulo)' : '';
    const narrative = `${m.name} lanza ${spellName}${customTag}${dmg !== null ? ` (${sD.f}: ${dmg})` : ''}.`;

    if (typeof entry === 'string') {
      m.spellsByLevel[level][idx] = { name: entry, spent: true };
    } else {
      entry.spent = true;
    }
    _saveState();
    openMonsterSpellConfigModal(monsterId);

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[CONJURO LIBRE] ${narrative}`, 'sys-msg');
    broadcastNarrative(`CONJURO: ${spellName}`, `${m.name} lanza ${spellName}`, narrative, [{ faces: 6, result: dmg || 6 }]);
  }

  function openSpellInfoDM(name) {
    const s = resolveOrCreateSpell(name);
    if (!s) return;
    const customBadge = s.isCustom
      ? '<span class="trait-badge" style="background:#e0a800; color:#000; font-size:0.65rem; margin-left:6px;">PROPIO DEL MÓDULO</span>'
      : '';
    const modalHtml = `
      <div id="dm-spell-info-modal" class="modal-overlay" style="display:flex; z-index:100040;" onclick="if(event.target===this) this.remove()">
        <div class="modal-content" style="max-width:420px;">
          <div class="modal-header">
            <h3 style="color:#fff; margin:0;">${s.n}${customBadge}</h3>
            <button type="button" class="btn-delete" onclick="document.getElementById('dm-spell-info-modal').remove()">✕</button>
          </div>
          <div class="modal-body" style="padding:12px; text-align:left;">
            <div style="font-size:0.85rem; color:#444; margin-bottom:10px; border-bottom:1px solid #ccc; padding-bottom:6px;">
              <strong>Alcance:</strong> ${s.a || '-'}<br><strong>Duración:</strong> ${s.d || '-'}
            </div>
            <div style="line-height:1.5; font-size:0.9rem; white-space:pre-wrap;">${s.x || ''}</div>
          </div>
        </div>
      </div>
    `;
    const existing = document.getElementById('dm-spell-info-modal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  function openMonsterSpellConfigModal(monsterId) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m) return;

    if (!m.spellSlotsMax) m.spellSlotsMax = {};
    if (!m.spellsByLevel) m.spellsByLevel = {};

    const levels = [1, 2, 3, 4, 5, 6];

    // Rejilla compacta de espacios, IDÉNTICA a .spell-slots-grid/.slot-card de la ficha
    // del jugador (app.js/index.html/styles.css), separada de los bloques de conjuros.
    const slotsGridHtml = `
      <div class="spell-slots-grid">
        ${levels.map(lvl => `
          <div class="slot-card">
            <div class="slot-header">NV ${lvl}</div>
            <input type="number" min="0" value="${m.spellSlotsMax[lvl] || 0}" placeholder="0" onchange="DMCombat.setMonsterSpellSlotMax('${m.id}', ${lvl}, this.value)">
          </div>
        `).join('')}
      </div>
    `;

    const levelBlocks = levels.map(lvl => {
      const prepared = m.spellsByLevel[lvl] || [];
      // Igual que en la ficha del jugador (app.js): el checkbox refleja si el conjuro
      // ya se ha gastado este día, es clicable a mano, y TIRAR lo marca solo.
      const preparedHtml = prepared.map((entry, idx) => {
        const spName = (typeof entry === 'string') ? entry : entry.name;
        const isSpent = (typeof entry === 'object' && entry.spent) || false;
        const safeName = spName.replace(/'/g, "\\'");
        const safeDisplayName = spName.replace(/</g, '&lt;').replace(/>/g, '&gt;');

        // Igual que en la ficha del jugador: si el conjuro forma parte de un par
        // reversible del SRD (p.ej. Luz ↔ Oscuridad), se puede alternar sin tener
        // que borrar y volver a añadir desde la biblioteca.
        const dbSpell = findSpellDataDM(spName);
        const isReversiblePair = !!(dbSpell && dbSpell.n.includes('↔'));
        let revToggleHtml = '';
        if (isReversiblePair) {
          const faces = getSpellFacesDM(dbSpell);
          const currentFace = faces.find(f => f.name === spName);
          const currentIsRev = currentFace ? currentFace.isRev : false;
          revToggleHtml = `<button type="button" class="btn-action clickable" style="padding:2px 5px; font-size:0.8rem; background:${currentIsRev ? '#880000' : '#444'}; font-weight:bold; flex-shrink:0;" onclick="DMCombat.toggleMonsterSpellReversible('${m.id}', ${lvl}, ${idx})" title="Alternar cara reversible del conjuro">↔</button>`;
        }

        return `
          <div class="spell-row">
            <div class="spell-row-top">
              <input type="checkbox" ${isSpent ? 'checked' : ''} onchange="DMCombat.toggleMonsterSpellSpent('${m.id}', ${lvl}, ${idx}, this.checked)">
              ${revToggleHtml}
              <span class="spell-name-input" title="${safeDisplayName}">${safeDisplayName || '<span class="italic text-muted">(sin nombre)</span>'}</span>
            </div>
            <div class="spell-row-actions">
              <button type="button" class="btn-action clickable" style="font-size:0.75rem;" onclick="DMCombat.dmCastMonsterSpellNow('${m.id}', ${lvl}, ${idx})">TIRAR</button>
              <button type="button" class="spell-link-btn" onclick="DMCombat.openSpellInfoDM('${safeName}')">INFO</button>
              <button type="button" class="btn-delete" onclick="DMCombat.removeMonsterSpell('${m.id}', ${lvl}, ${idx})">✕</button>
            </div>
          </div>
        `;
      }).join('');

      return `
        <div class="spell-level-block">
          <div class="spell-level-header">
            <h3>Nivel ${lvl}</h3>
            <button type="button" class="btn-action clickable" onclick="DMCombat.openMonsterSpellPicker('${m.id}', ${lvl})">+ Anadir</button>
          </div>
          <div class="flex-col gap-4">
            ${preparedHtml || '<span class="italic text-muted" style="font-size:0.75rem;">Sin conjuros preparados</span>'}
          </div>
        </div>
      `;
    }).join('');

    const modalHtml = `
      <div id="dm-spell-assign-modal" class="modal-overlay" style="display:flex; z-index:100020;">
        <div class="modal-content" style="max-width:440px; max-height:85vh;">
          <div class="modal-header">
            <h3 style="color:#fff; margin:0;">CONJUROS: ${m.name}</h3>
            <button type="button" class="btn-delete" onclick="document.getElementById('dm-spell-assign-modal').remove()">✕</button>
          </div>
          <div class="modal-body" style="padding:10px; overflow-y:auto; flex:1;">
            <div class="italic text-muted" style="font-size:0.72rem; margin-bottom:6px;">Configura libremente espacios y conjuros segun el modulo.</div>
            ${slotsGridHtml}
            ${levelBlocks}
          </div>
        </div>
      </div>
    `;

    const existing = document.getElementById('dm-spell-assign-modal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', modalHtml);
  }

  function setMonsterSpellSlotMax(monsterId, level, value) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m) return;
    if (!m.spellSlotsMax) m.spellSlotsMax = {};
    m.spellSlotsMax[level] = Math.max(0, parseInt(value) || 0);
    _saveState();
  }

  function openMonsterSpellPicker(monsterId, level) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m) return;

    const allSpells = [];
    if (typeof window.SPELLS_DB !== 'undefined') {
      ['clerigo', 'mago'].forEach(cls => {
        if (window.SPELLS_DB[cls] && window.SPELLS_DB[cls][level]) {
          window.SPELLS_DB[cls][level].forEach(sp => {
            getSpellFacesDM(sp).forEach(face => {
              allSpells.push({ name: face.name, cls, isRev: face.isRev, fullDbName: sp.n });
            });
          });
        }
      });
    }

    const pickerHtml = `
      <div id="dm-spell-picker-modal" class="modal-overlay" style="display:flex; z-index:100030;">
        <div class="modal-content" style="max-width:420px; max-height:80vh;">
          <div class="modal-header">
            <h3 style="color:#fff; margin:0;">CONJUROS NV ${level}</h3>
            <button type="button" class="btn-delete" onclick="document.getElementById('dm-spell-picker-modal').remove()">✕</button>
          </div>
          <div class="modal-body" style="padding:10px; max-height:340px; overflow-y:auto;">
            ${allSpells.length ? allSpells.map(s => `
              <div class="modal-spell-item" onclick="DMCombat.addMonsterSpell('${m.id}', ${level}, '${s.name.replace(/'/g, "\\'")}')">
                <span style="flex:1;">${s.name}${s.isRev ? ' <span style="color:#880000; font-weight:bold;">↔</span>' : ''} <span style="font-size:0.72rem; color:#666;">(${s.cls.toUpperCase()})</span></span>
                <button type="button" class="spell-link-btn" style="margin-right:15px; font-size:0.75rem;" onclick="event.stopPropagation(); DMCombat.openSpellInfoDM('${s.fullDbName.replace(/'/g, "\\'")}')">INFO</button>
                <strong>+</strong>
              </div>
            `).join('') : `<div class="italic text-muted" style="font-size:0.8rem;">No hay conjuros de nivel ${level} en la biblioteca.</div>`}
          </div>
        </div>
      </div>
    `;
    const existing = document.getElementById('dm-spell-picker-modal');
    if (existing) existing.remove();
    document.body.insertAdjacentHTML('beforeend', pickerHtml);
  }

  function addMonsterSpell(monsterId, level, spellName) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m) return;
    if (!m.spellsByLevel) m.spellsByLevel = {};
    if (!m.spellsByLevel[level]) m.spellsByLevel[level] = [];
    m.spellsByLevel[level].push({ name: spellName, spent: false });

    if (!m.spells) m.spells = [];
    if (!m.spells.includes(spellName)) m.spells.push(spellName);

    const picker = document.getElementById('dm-spell-picker-modal');
    if (picker) picker.remove();
    openMonsterSpellConfigModal(monsterId);
    renderCombatList();
    _saveState();
  }

  function removeMonsterSpell(monsterId, level, idx) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m || !m.spellsByLevel || !m.spellsByLevel[level]) return;
    const removedEntry = m.spellsByLevel[level].splice(idx, 1)[0];
    const removedName = removedEntry ? ((typeof removedEntry === 'string') ? removedEntry : removedEntry.name) : null;
    if (removedName && m.spells) {
      const stillUsedElsewhere = Object.keys(m.spellsByLevel).some(lv => (m.spellsByLevel[lv] || []).some(e => ((typeof e === 'string') ? e : e.name) === removedName));
      if (!stillUsedElsewhere) {
        m.spells = m.spells.filter(s => s !== removedName);
      }
    }
    openMonsterSpellConfigModal(monsterId);
    renderCombatList();
    _saveState();
  }

  // Igual que en la ficha del jugador: la casilla se puede marcar/desmarcar a mano
  // (para representar el descanso/recuperación de conjuros) sin pasar por TIRAR.
  function toggleMonsterSpellSpent(monsterId, level, idx, isSpent) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m || !m.spellsByLevel || !m.spellsByLevel[level] || !m.spellsByLevel[level][idx]) return;
    const entry = m.spellsByLevel[level][idx];
    if (typeof entry === 'string') {
      m.spellsByLevel[level][idx] = { name: entry, spent: !!isSpent };
    } else {
      entry.spent = !!isSpent;
    }
    _saveState();
  }

  // Alterna un conjuro preparado entre sus dos caras cuando forma parte de un
  // par reversible del SRD (Luz ↔ Oscuridad, Curar ↔ Causar heridas, etc.),
  // igual que el botón ↔ de la ficha del jugador.
  function toggleMonsterSpellReversible(monsterId, level, idx) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m || !m.spellsByLevel || !m.spellsByLevel[level] || !m.spellsByLevel[level][idx]) return;
    const entry = m.spellsByLevel[level][idx];
    const currentName = (typeof entry === 'string') ? entry : entry.name;

    const dbSpell = findSpellDataDM(currentName);
    if (!dbSpell || !dbSpell.n.includes('↔')) return;

    const faces = getSpellFacesDM(dbSpell);
    const other = faces.find(f => f.name !== currentName) || faces[0];
    if (!other) return;

    if (Array.isArray(m.spells)) {
      const spIdx = m.spells.indexOf(currentName);
      if (spIdx !== -1) m.spells[spIdx] = other.name;
    }

    if (typeof entry === 'string') {
      m.spellsByLevel[level][idx] = other.name;
    } else {
      entry.name = other.name;
    }

    openMonsterSpellConfigModal(monsterId);
    renderCombatList();
    _saveState();
  }

  function cancelMonsterPlan(monsterId) {
    const m = activeCombatants.find(c => c.id === monsterId);
    if (!m) return;

    const decl = monsterDeclarations[m.id];
    const isSpell = (decl && decl.type === 'spell');

    m.plannedAction = null;
    m.hasActed = false;
    m.x = m.roundStartX;
    m.y = m.roundStartY;
    m.movementRemaining = isSpell ? 0 : m.movementTotal;

    selectedMonsterId = null;
    renderCombatList();
    renderGrid();
    broadcastCombatState();
  }

  function selectMonsterToAct(monsterId) {
    if (isCombatActive && currentCombatTurn !== 'monsters' && currentCombatTurn !== 'both') {
      alert("No es el turno de los enemigos.");
      return;
    }
    selectedMonsterId = (selectedMonsterId === monsterId) ? null : monsterId;
    renderCombatList();
    renderGrid();
  }

  function triggerLoadGridImageFile() {
    const input = document.getElementById('grid-bg-file-input');
    if (input) input.click();
  }

  function loadGridBackgroundFromFile(input) {
    const file = input.files && input.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (e) => {
      applyGridBackgroundUrl(e.target.result, true);
      input.value = '';
    };
    reader.readAsDataURL(file);
  }

  function updateGroundItemZone(itemId, zone) {
    const item = groundItems.find(i => i.id === itemId);
    if (!item) return;
    item.zone = parseInt(zone) || 0;
    recalcGroundItemReach();
    broadcastGroundItems();
    broadcastCombatState();
    _saveState();
  }

  function getCombatantById(id) {
    return activeCombatants.find(c => c.id === id || c.peerId === id || (c.isPc && c.id === 'pc_' + id)) || null;
  }

  function syncAuthoritativePlayerHp(c) {
    if (!c || !c.isPc || !c.peerId || typeof DMNetwork === 'undefined' || !DMNetwork.applyAuthoritativePlayerPatch) return;
    DMNetwork.applyAuthoritativePlayerPatch(c.peerId, { hp: c.hp, hpMax: c.maxHp }, { push: true });
  }

  function resolvePlayerAttackOnMonster(peerId, payload) {
    const pc = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId));
    if (!pc) return;

    const target = activeCombatants.find(c => c.id === payload.targetId || (c.isPc && c.peerId === payload.targetId));
    if (!target) return;

    const d20 = Math.floor(Math.random() * 20) + 1;
    const totalAttack = d20 + (payload.ba || 0);
    const isFumble = (d20 === 1);
    const isCrit = (d20 === 20);
    const targetAC = target.ac || 10;
    const isHit = isCrit || (totalAttack >= targetAC && !isFumble);

    let damage = 0;
    let damageDice = [];
    if (isHit) {
      const damageRoll = parseAndRollDiceWithTrace(payload.damage || "1d6");
      damage = Math.max(1, damageRoll.total);
      damageDice = damageRoll.dice;
      target.hp = Math.max(0, target.hp - damage);
      target.damageTakenThisRound += damage;

      if (target.isPc && target.peerId && typeof DMNetwork !== 'undefined') {
        DMNetwork.sendToPlayer(target.peerId, {
          type: 'DAMAGE_INFLICTED',
          payload: {
            attackerName: pc.name,
            damage: damage,
            msg: `${pc.name} te ha impactado con ${payload.weaponName || 'su arma'} (${totalAttack} vs CA ${targetAC}) infligiéndote ${damage} PG.`
          }
        });
      }

      if (target.hp <= 0 && !target.isPc) {
        announceDeathAndCreateLoot(target);
      }
    }

    let narrative = isHit
      ? `${pc.name} impacta con ${payload.weaponName || 'su arma'} a ${target.name} (${totalAttack} vs CA ${targetAC}) causando ${damage} PG.`
      : `${pc.name} falla su ataque contra ${target.name} (${totalAttack} vs CA ${targetAC}).`;

    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[ATAQUE PJ] ${narrative}`, isHit ? 'sys-msg' : 'alert-msg');

    const damageRollText = isHit ? `Daño: ${payload.damage || '1d6'} = <b>${damage}</b> PG` : 'Sin tirada de daño: ataque fallido.';
    if (typeof broadcastNarrative === 'function') {
      broadcastNarrative(`ATAQUE: ${pc.name}`, `Objetivo: ${target.name} (CA ${targetAC})<br>${describeAttackRoll(d20, (payload.ba ? [{ label: 'ataque', val: payload.ba }] : []), totalAttack)}<br>${damageRollText}`, narrative, isHit ? [{ faces: 20, result: d20 }, ...damageDice] : [{ faces: 20, result: d20 }]);
    }

    if (typeof DMNetwork !== 'undefined') {
      DMNetwork.sendToPlayer(peerId, {
        type: 'ATTACK_RESULT',
        payload: { success: isHit, msg: narrative }
      });
    }

    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function reclaimGroundItem(peerId, payload) {
    const item = groundItems.find(i => i.name === payload.itemName && i.originPeerId === peerId);
    if (!item) return;

    if (typeof DMNetwork !== 'undefined') {
      DMNetwork.injectItemToPlayer(peerId, 'Jugador', item.name, item.weight);
    }
    groundItems = groundItems.filter(i => i.id !== item.id);
    broadcastGroundItems();
    broadcastCombatState();
    renderGrid();
    _saveState();
  }

  function applySpellToTargetMonster(targetId, payload) {
    const target = activeCombatants.find(c => c.id === targetId || c.peerId === targetId);
    if (!target) return;

    if (payload.hpHeal && payload.hpHeal > 0) {
      target.hp = Math.min(target.maxHp, target.hp + payload.hpHeal);
      if (target.isPc) syncAuthoritativePlayerHp(target);
    }

    if (payload.effectData) {
      if (!Array.isArray(target.effects)) target.effects = [];
      target.effects.push(payload.effectData);
    }

    if (target.damageTakenThisRound > 0 && (monsterDeclarations[target.id] || {}).type === 'spell') {
      target.saveFailedThisRound = true;
    }

    const narrative = `${payload.casterName || 'Un lanzador'} aplica ${payload.spellName || 'un conjuro'} sobre ${target.name}.`;
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MAGIA] ${narrative}`, 'sys-msg');
    broadcastNarrative(`CONJURO: ${payload.spellName}`, narrative, narrative, []);

    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function handlePlayerChooseTarget(peerId, payload) {
    if (!isCombatActive) return;
    const pc = activeCombatants.find(c => c.isPc && (c.peerId === peerId || c.id === 'pc_' + peerId));
    if (!pc) return;

    const target = activeCombatants.find(c => c.id === payload.targetId || (c.isPc && c.peerId === payload.targetId));
    if (!target) return;

    const decl = playerDeclarations[peerId] || {};
    const isSpell = (decl.type === 'spell');

    if (isSpell) {
      const spName = decl.spellName || 'Magia';
      let effect = { kind: 'damage', formula: '1d6' };
      try {
        const pdata = (pc.peerId && typeof DMNetwork !== 'undefined' && DMNetwork.getPlayersData) ? DMNetwork.getPlayersData()[pc.peerId] : null;
        const lvl = (pdata && parseInt(pdata.level)) || 5;
        let sD = null;
        try { sD = resolveOrCreateSpell(spName); } catch (e2) { sD = null; }   // la clasificación por nombre no necesita los datos
        effect = classifySpellEffectDM(spName, sD, lvl);
      } catch (e) { console.error(e); }
      pc.plannedAction = {
        type: 'spell',
        spellName: spName,
        targetId: target.peerId || target.id,
        effectKind: effect.kind,
        which: effect.which || null,
        dmgFormula: effect.formula || (effect.kind === 'damage' ? '1d6' : null)
      };
    } else {
      const dist = getRelativeDistance(pc, target);
      const isMissile = payload.attackType === 'missile';

      if (isMissile && dist.isCaC) {
        if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) DMNetwork.sendToPlayer(peerId, { type: 'ATTACK_INVALID', payload: { msg: 'Un ataque a distancia no puede realizarse contra un objetivo en cuerpo a cuerpo.' } });
        return;
      }
      if (!isMissile && !dist.isCaC) {
        if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) DMNetwork.sendToPlayer(peerId, { type: 'ATTACK_INVALID', payload: { msg: 'Ese ataque es cuerpo a cuerpo y el objetivo está fuera de alcance.' } });
        return;
      }
      const rangeInfo = isMissile ? getWeaponRangeMod(payload.weaponName || '', dist.feet) : { mod: 0, label: '' };
      if (isMissile && rangeInfo.mod === null) {
        if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) DMNetwork.sendToPlayer(peerId, { type: 'ATTACK_INVALID', payload: { msg: `${payload.weaponName || 'El arma'} está más allá de su alcance largo.` } });
        return;
      }
      if (isMissile && target.coverLevel === 'total') {
        if (typeof DMNetwork !== 'undefined' && DMNetwork.sendToPlayer) DMNetwork.sendToPlayer(peerId, { type: 'ATTACK_INVALID', payload: { msg: `${target.name} tiene cobertura total y no puede ser alcanzado a distancia.` } });
        return;
      }

      pc.plannedAction = {
        type: isMissile ? 'missile' : 'melee',
        weaponName: payload.weaponName || 'Ataque',
        targetId: target.peerId || target.id,
        dmgFormula: payload.dmgFormula || '1d6',
        ba: (parseInt(payload.ba) || 0),
        rangeMod: isMissile ? (rangeInfo.mod || 0) : 0,
        rangeLabel: isMissile ? rangeInfo.label : '',
        isSlowWeapon: !isMissile && isSlowWeapon(payload.weaponName || '')
      };
    }

    // Elegir objetivo no consume el turno: el jugador debe pulsar ACEPTAR/FINALIZAR.
    // Así la resolución no puede adelantarse mientras todavía está planificando.
    pc.hasActed = false;

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[OBJETIVO] ${pc.name} -> ${target.name}`, 'sys-msg');
    }

    renderCombatList();
    renderGrid();
    broadcastCombatState();
    _saveState();
  }

  function _getState() {
    const gridContainer = document.getElementById('grid-container');
    const gridBoard = document.getElementById('grid-board');
    return {
      activeCombatants: activeCombatants,
      monsterCasualtyTracker: monsterCasualtyTracker,
      groundItems: groundItems,
      gridCellSizePx: gridCellSizePx,
      gridScaleFeet: gridScaleFeet,
      currentMapCalibration: currentMapCalibration,
      currentGridSnippetUrl: currentGridSnippetUrl,
      currentGridSnippetMeta: currentGridSnippetMeta,
      roundNumber: roundNumber,
      roundFirstSide: roundFirstSide,
      roundSecondSide: roundSecondSide,
      roundPhase: roundPhase,
      currentCombatTurn: currentCombatTurn,
      playerDeclarations: playerDeclarations,
      monsterDeclarations: monsterDeclarations,
      monsterDeclarationsConfirmed: monsterDeclarationsConfirmed,
      isCombatActive: isCombatActive,
      surpriseResult: surpriseResult,
      spawnBand: spawnBand,
      pendingMoraleChecks: pendingMoraleChecks,
      unlockMoveActive: unlockMoveActive,
      gridBackground: gridBoard ? gridBoard.style.background : '',
      gridContainerBackgroundImage: gridContainer ? gridContainer.style.backgroundImage : ''
    };
  }

  function _setState(state) {
    if (!state) return;
    if (state.activeCombatants) {
      activeCombatants = state.activeCombatants.map(c => sanitizeCombatant(c));
    }
    if (state.monsterCasualtyTracker) monsterCasualtyTracker = state.monsterCasualtyTracker;
    if (state.groundItems) groundItems = state.groundItems;
    if (state.gridCellSizePx) gridCellSizePx = state.gridCellSizePx;
    if (state.gridScaleFeet) gridScaleFeet = state.gridScaleFeet;
    if (state.currentMapCalibration) {
      currentMapCalibration = state.currentMapCalibration;
      gridOriginOffsetX = state.currentMapCalibration.originOffsetX || 0;
      gridOriginOffsetY = state.currentMapCalibration.originOffsetY || 0;
    }
    if (state.currentGridSnippetUrl !== undefined) currentGridSnippetUrl = state.currentGridSnippetUrl;
    if (state.currentGridSnippetMeta !== undefined) currentGridSnippetMeta = state.currentGridSnippetMeta;
    if (state.roundNumber !== undefined) roundNumber = state.roundNumber;
    if (state.roundFirstSide !== undefined) roundFirstSide = state.roundFirstSide;
    if (state.roundSecondSide !== undefined) roundSecondSide = state.roundSecondSide;
    if (state.roundPhase !== undefined) roundPhase = state.roundPhase;
    if (state.currentCombatTurn !== undefined) currentCombatTurn = state.currentCombatTurn;
    if (state.playerDeclarations !== undefined) playerDeclarations = state.playerDeclarations;
    if (state.monsterDeclarations !== undefined) monsterDeclarations = state.monsterDeclarations;
    if (state.monsterDeclarationsConfirmed !== undefined) monsterDeclarationsConfirmed = !!state.monsterDeclarationsConfirmed;
    if (state.isCombatActive !== undefined) isCombatActive = state.isCombatActive;
    if (state.surpriseResult !== undefined) surpriseResult = state.surpriseResult;
    if (state.spawnBand !== undefined) spawnBand = state.spawnBand;
    if (state.pendingMoraleChecks !== undefined) pendingMoraleChecks = state.pendingMoraleChecks;
    if (state.unlockMoveActive !== undefined) {
      unlockMoveActive = !!state.unlockMoveActive;
      const chk = document.getElementById('chk-dm-unlock-move');
      if (chk) chk.checked = !unlockMoveActive;
    }

    if (state.currentMapCalibration && state.currentMapCalibration.url) {
      applyGridBackgroundUrl(state.currentMapCalibration.url);
    } else {
      drawBlankGrid();
    }

    recalculateAllDistancesFromGrid();
    renderCombatList();
    renderGrid();
    renderGroundItemsPanel();
    broadcastCombatState();
    _saveState();
  }

  function _saveState() {
    const state = {
      activeCombatants,
      monsterCasualtyTracker,
      groundItems,
      gridCellSizePx,
      gridScaleFeet,
      currentMapCalibration,
      currentGridSnippetUrl,
      currentGridSnippetMeta,
      roundNumber,
      roundFirstSide,
      roundSecondSide,
      roundPhase,
      currentCombatTurn,
      playerDeclarations,
      monsterDeclarations,
      isCombatActive,
      surpriseResult,
      spawnBand,
      pendingMoraleChecks,
      unlockMoveActive
    };
    try {
      localStorage.setItem(getStorageRoomKey(), JSON.stringify(state));
    } catch(e) {}
  }

  function _loadState() {
    try {
      const stateStr = localStorage.getItem(getStorageRoomKey());
      if (stateStr) {
        const state = JSON.parse(stateStr);
        _setState(state);
      }
    } catch(e) {}
  }

  window.addEventListener('DOMContentLoaded', () => {
    setupGridPanListeners();
    _loadState();

    // Antes, si al recargar la página del DM ningún jugador estaba conectado EN ESE
    // INSTANTE (algo normalísimo tras un corte de conexión, mientras todo el mundo
    // se reconecta), se borraban directamente todos los PJs del combate activo; y si
    // había al menos uno conectado, se borraba cualquier PJ cuyo socket no estuviera
    // conectado en ese momento exacto. Con eso, cualquier corte de conexión durante
    // una partida hacía perder el combate sin remedio y había que montarlo desde
    // cero. El estado guardado ya es la fuente de verdad: se restaura tal cual y
    // los PJs desconectados se quedan en la lista (se reconectan solos cuando
    // vuelven). La limpieza deliberada de una partida vieja ya tiene su propio botón
    // ("Nueva Partida"), que sí borra todo a propósito.

    if (currentGridSnippetUrl) {
      // Se restaura tal cual quedó guardado (calibración, recorte y demás ya los
      // ha puesto _setState arriba). Antes esto miraba currentMapCalibration en
      // vez de currentGridSnippetUrl, así que un mapa cargado pero aún sin
      // calibrar/recortar se borraba solo (y se re-guardaba borrado) en cada
      // recarga o reconexión, perdiendo el estado del mapa sin que el DM tocara
      // nada.
      applyGridBackgroundUrl(currentGridSnippetUrl);
    } else {
      applyGridBackgroundUrl('');
    }
    updateGridPendingCropBadge();
    recalculateAllDistancesFromGrid();
    renderCombatList();
    renderGrid();
    renderGroundItemsPanel();
    updateTurnButtonUI();
  });

  setTimeout(() => { if (!currentGridSnippetUrl) drawBlankGrid(); }, 0);

  return {
    executeDiceAnimationRawHtml,
    _saveState,
    _getState,
    _setState,
    addCombatant,
    removeCombatant,
    clearCombatTracker,
    clearCombatTrackerSilent,
    wipeAllCombatants,
    alterHp,
    reviveCombatant,
    resumeCombat,
    announceDeathAndCreateLoot,
    getCombatantById,
    resolvePlayerAttackOnMonster,
    reclaimGroundItem,
    applySpellToTargetMonster,
    handlePlayerChooseTarget,
    openLootModal,
    npcLootItem,
    toggleNpcItemEquipped,
    createAlly,
    openAllyModal,
    allyPass,
    rollRetainerLoyalty,
    clearIncapacity,
    handlePcDeath,
    revivePc,
    refreshNpcEquipment,
    resolveLootRequest,
    addManualLoot,
    removeLootItem,
    openTreasurePickerForLoot,
    showMovementRange,
    clearMovementRange,
    deployPreparedEnemies,
    startCombatWithInitiative,
    launchEncounter,
    broadcastDeclarationRequest,
    handlePlayerDeclaration,
    setMonsterDeclaration,
    openMonsterDeclarationModal,
    closeMonsterDeclarationModal,
    declareMonsterActionType,
    declareMonsterSpell,
    toggleMonsterSpellChoice,
    declareAllRemainingMonstersAsAttack,
    acceptMonsterDeclarations,
    endCombatTurn,
    confirmMonsterTurn,
    cancelAllMonsterPlans,
    handlePlayerEndTurn,
    handlePlayerCancelTurn,
    handlePlayerMoveToken,
    handlePlayerChangeZone,
    updateActionSelection,
    selectMonsterToAct,
    planMonsterAttackOnPc,
    planMonsterSpellOnTarget,
    openMonsterSpellTargetModal,
    resolveMonsterSpellTarget,
    openCoverModal,
    openCoverInfoModal,
    setCombatantCover,
    cancelMonsterPlan,
    openMonsterSpellConfigModal,
    openSpellInfoDM,
    openCombatMonsterInfo,
    toggleMonsterLeader,
    toggleSaveFailed,
    resolveOrCreateSpell,
    dmCastMonsterSpellNow,
    toggleMonsterSpellSpent,
    toggleMonsterSpellReversible,
    setMonsterSpellSlotMax,
    openMonsterSpellPicker,
    addMonsterSpell,
    removeMonsterSpell,
    syncRevealedMonstersToPlayers,
    syncConnectedPCsToGrid,
    broadcastCombatState,
    setGridScale,
    setGridCellSizePx,
    applyMapCalibration,
    getTokensForCanvasOverlay,
    toggleTacticalMode,
    togglePcTokenLock,
    changeGridBackground,
    setGridBackgroundFromModule,
    setGridSnippetUrl,
    resetGridBackground,
    resetGridZoom,
    rollInitiativeAll,
    attemptManualInitiative,
    rollSurprise,
    rollMonsterReaction,
    rollRetainerReaction,
    rollMoraleCheck,
    openMoraleModal,
    rollDmDie,
    parseAndRollDice,
    rollEncounterCheck,
    rollFormula,
    rollFormulaModal,
    registerGroundItem,
    resolvePickupRequest,
    resolvePickupAllRequest,
    discardGroundItem,
    renderGroundItemsPanel,
    npcPickupItem,
    purgeGhostPlayerTokens,
    recalculateAllDistancesFromGrid,
    renderGrid,
    renderCombatList,
    triggerLoadGridImageFile,
    loadGridBackgroundFromFile,
    updateGroundItemZone,
    isUnlockMoveActive,
    isTokenMovementAllowed,
    onUnlockMoveChange,
    showTurnBanner,
    useNpcItem
  };
})();