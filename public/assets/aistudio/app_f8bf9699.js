/* ============================================================
   LOGICA PRINCIPAL, UI, COMBATE Y ESTADISTICAS (JUGADOR) - OSE
   ============================================================ */

let blockAutoSave = false;
let hpHistory = {};
let languagesFixed = false;
let baseRolledHP = 0;
let trackerSettings = { mode: 'floating', encounterFreq: 2, earlyWarning: true, freeDiceEnabled: true };
let trackerData = { fatigue: 0, encounter: 0, torchActive: false, torchTurns: 6, lanternActive: false, lanternTurns: 0 };

let combatState = {
  active: false,
  mode: 'grid',
  isPlayerTurn: true,
  sideWithInitiative: 'pcs',
  movementTotal: 30,
  movementRemaining: 30,
  actionSpent: false,
  actionType: null,
  zone: 0,
  plannedAction: null,
  declaredType: 'standard',
  declaredSpell: null,
  roundStartX: 0,
  roundStartY: 0
};

const OSE_LANGUAGES = [
  "Osgo", "Doppelgänger", "Dracónido", "Enano", "Élfico", "Gárgola", 
  "Gnoll", "Gnomo", "Goblin", "Mediano", "Harpía", "Hobgoblin", 
  "Kóbold", "Hombre lagarto", "Medusa", "Minotauro", "Ogro", "Orco", 
  "Pixie", "Dialecto humano"
];

function isTableConnected() {
  return (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.isConnected && PlayerNetwork.isConnected());
}

async function promptAsyncSleep() {
  if (!isTableConnected()) {
    await showDialog('SIN CONEXION', 'Debes estar conectado a una mesa para usar el descanso asincrono.');
    return;
  }
  const h = prompt('Cuantas horas quieres dormir? (ej. 1 u 8)', '8');
  const hoursNum = parseFloat(h);
  if (!hoursNum || hoursNum <= 0) return;
  const ok = await showDialog('DESCANSO ASINCRONO', `Tu personaje dormira ${hoursNum}h mientras el grupo sigue jugando. Confirmar?`, true);
  if (!ok) return;
  PlayerNetwork.declareSleep(hoursNum);
}

function setVal(id, v) { const el = document.getElementById(id); if (el) el.value = v; }
function getVal(id) { const el = document.getElementById(id); return el ? el.value : null; }
function getNum(id) { const val = parseInt(getVal(id)); return isNaN(val) ? 0 : val; }
function setText(id, text) { const el = document.getElementById(id); if (el) el.innerText = text; }
function setDisplay(id, display) { const el = document.getElementById(id); if (el) el.style.display = display; }

// MODAL DE DIÁLOGO PERSONALIZADO
let dialogResolve = null;
function showDialog(title, message, isConfirm = false) {
  return new Promise(resolve => {
    const tEl = document.getElementById('dialog-title');
    const mEl = document.getElementById('dialog-message');
    const bEl = document.getElementById('dialog-buttons');
    if (tEl) tEl.innerText = title;
    if (mEl) mEl.innerHTML = (message || '').replace(/\n/g, '<br>');
    if (bEl) {
      bEl.innerHTML = isConfirm
        ? `<button type="button" class="btn-action clickable" style="background:#fff; color:#000; border:2px solid #000; padding:6px 14px; font-size:0.9rem;" onclick="closeDialog(false)">CANCELAR</button>
           <button type="button" class="btn-action clickable" style="padding:6px 14px; font-size:0.9rem; background:#000; color:#fff;" onclick="closeDialog(true)">CONFIRMAR</button>`
        : `<button type="button" class="btn-action clickable" style="padding:6px 14px; font-size:0.9rem; background:#000; color:#fff;" onclick="closeDialog(true)">ACEPTAR</button>`;
    }
    const modal = document.getElementById('custom-dialog-modal');
    if (modal) modal.style.display = 'flex';
    dialogResolve = resolve;
  });
}

function closeDialog(r) {
  document.getElementById('custom-dialog-modal').style.display = 'none';
  if (dialogResolve) {
    dialogResolve(r);
    dialogResolve = null;
  }
}

// ====== DETECCIÓN DE FUENTES DE LUZ, ACCESORIOS Y PERGAMINOS ======
function isTorchItem(name) {
  if (!name) return false;
  return /\bantorchas?\b/i.test(name.trim());
}

function isLanternItem(name) {
  if (!name) return false;
  return /\blinternas?\b/i.test(name.trim());
}

function isLightSourceItem(name) {
  return isTorchItem(name) || isLanternItem(name);
}

function isScrollItem(text) {
  if (!text) return false;
  let lower = text.toLowerCase().trim();
  return /\bpergaminos?\b/i.test(lower);
}

function getScrollSpellInfo(text) {
  if (!text) return null;
  let clean = text.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
  let match = clean.match(/pergaminos?\s*(?:de\s+|:\s*|\(\s*)?([^)\n]+)/i);
  if (!match) return null;
  let spellQuery = match[1].replace(/[()]/g, '').trim().toLowerCase();
  
  let sD = findSpellData(spellQuery);
  if (!sD) return null;

  let isRev = false;
  let displayName = sD.n;

  if (sD.n.includes('↔')) {
    let parts = sD.n.split('↔').map(p => p.trim());
    let normalName = parts[0];
    let revName = parts[1];

    if (revName.toLowerCase().includes(spellQuery) || spellQuery.includes(revName.toLowerCase())) {
      isRev = true;
      displayName = revName;
    } else {
      isRev = false;
      displayName = normalName;
    }
  }

  return { sD, isRev, displayName };
}

function extractSpellFromScroll(text) {
  let info = getScrollSpellInfo(text);
  return info ? info.sD : null;
}

function isMagicAccessory(text) {
  if (!text) return false;
  let lower = text.toLowerCase();
  
  let isPureArmorOrShield = /^(armadura|cota|cuero|malla|placas|coraza|escudo|rodela|broquel|paves|tarja)(\s+[\+\-]?\d+)?$/i.test(lower.trim());
  if (isPureArmorOrShield || isLightSourceItem(text) || isScrollItem(text)) return false;

  return /anillo|colgante|collar|brazalete|brazales|pendiente|amuleto|talisman|talismán|capa|cintur[oó]n|cinto|guanteletes|guantes|diadema|yelmo|perla|broche|tiara|medall[oó]n|vara|varita|orbe|botas/i.test(lower) ||
         /maldit|m[aá]gic|bono/i.test(lower) ||
         /\b(?:fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma|atq|ataque|ba|da[nñ]o|dmg|ca|ts|pg|hp|px|xp|exp)\b\s*[:\+\-]/i.test(lower) ||
         /[:\+\-]\s*\b(?:fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma|atq|ataque|ba|da[nñ]o|dmg|ca|ts|pg|hp|px|xp|exp)\b/i.test(lower) ||
         /\bpg\b\s*[:\s]*[xX]\d+/i.test(lower);
}

function getPassiveAccessoryBonuses() {
  let bonuses = {
    ac: 0, save: 0, atk: 0, dmg: 0, xpPercent: 0, hpMult: 1, hpBonus: 0, fixedAC: null,
    stats: { fue: 0, int: 0, sab: 0, des: 0, con: 0, car: 0 }
  };

  document.querySelectorAll('#equipment-items-list .item-row').forEach(row => {
    let textInput = row.querySelector('input[type="text"]');
    let equipCheckbox = row.querySelector('.item-equip-cb');
    if (!textInput || !isMagicAccessory(textInput.value.trim())) return;
    if (equipCheckbox && !equipCheckbox.checked) return;

    let raw = textInput.value.trim();
    let lower = raw.toLowerCase();
    let bMatch = raw.match(/(?:^|\s)([\+\-]\d+)(?:\s|$|\()/);
    let mod = bMatch ? parseInt(bMatch[1]) : 0;

    let hpMultMatch = raw.match(/(?:pg|hp|vida)\s*[:\s]*[xX]\s*(\d+)/i) || raw.match(/[xX]\s*(\d+)\s*(?:pg|hp|vida)/i);
    if (hpMultMatch) bonuses.hpMult *= (parseInt(hpMultMatch[1]) || 1);

    let hpBonusMatch = raw.match(/([\+\-]\d+)\s*(?:pg|hp|vida|puntos de golpe)/i) || raw.match(/(?:pg|hp|vida|puntos de golpe)\s*[:\s]*([\+\-]\d+)/i);
    if (hpBonusMatch) bonuses.hpBonus += parseInt(hpBonusMatch[1]);

    let xpMatch = raw.match(/(?:bono\s*)?(?:px|xp|exp|experiencia)\s*[:\s]*([\+\-]?\d+)\s*%/i) ||
                  raw.match(/([\+\-]?\d+)\s*%\s*(?:bono\s*)?(?:px|xp|exp|experiencia)?/i);
    if (xpMatch) bonuses.xpPercent += parseInt(xpMatch[1]);

    let statRegex = /([\+\-]?\d+)\s*(?:a\s+la\s+|de\s+)?\b(fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma)\b/i;
    let statRegexRev = /\b(fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma)\s*[:\s]*([\+\-]?\d+)/i;
    let statMatch = raw.match(statRegex) || raw.match(statRegexRev);

    if (statMatch) {
      let sMod = /^[\+\-]?\d+$/.test(statMatch[1].trim()) ? parseInt(statMatch[1]) : parseInt(statMatch[2]);
      let sName = /^[\+\-]?\d+$/.test(statMatch[1].trim()) ? statMatch[2].toLowerCase() : statMatch[1].toLowerCase();
      if (/fue|str|fuerza/i.test(sName)) bonuses.stats.fue += sMod;
      else if (/int|inteligencia/i.test(sName)) bonuses.stats.int += sMod;
      else if (/sab|wis|sabiduria|sabiduría/i.test(sName)) bonuses.stats.sab += sMod;
      else if (/des|dex|destreza/i.test(sName)) bonuses.stats.des += sMod;
      else if (/con|constitucion|constitución/i.test(sName)) bonuses.stats.con += sMod;
      else if (/car|cha|carisma/i.test(sName)) bonuses.stats.car += sMod;
    }

    let caMatch = raw.match(/\bCA\s*(\d+)/i);
    if (caMatch) bonuses.fixedAC = parseInt(caMatch[1]);

    let acModMatch = raw.match(/([\+\-]\d+)\s*(?:a\s+la\s+)?(ca|defensa|armadura)\b/i) || raw.match(/\b(ca|defensa|armadura)\s*[:\s]*([\+\-]\d+)/i);
    if (acModMatch) bonuses.ac += (parseInt(acModMatch[1]) || parseInt(acModMatch[2]));

    let saveModMatch = raw.match(/([\+\-]\d+)\s*(?:a\s+las?\s+)?(ts|salvaci[oó]n|salvaciones)\b/i) || raw.match(/\b(ts|salvaci[oó]n|salvaciones)\s*[:\s]*([\+\-]\d+)/i);
    if (saveModMatch) bonuses.save += (parseInt(saveModMatch[1]) || parseInt(saveModMatch[2]));

    let atkModMatch = raw.match(/([\+\-]\d+)\s*(?:al?\s+)?\b(atq|ataque|impactar|ba)\b/i) || raw.match(/\b(atq|ataque|impactar|ba)\b\s*[:\s]*([\+\-]\d+)/i);
    if (atkModMatch) bonuses.atk += (parseInt(atkModMatch[1]) || parseInt(atkModMatch[2]));

    let dmgModMatch = raw.match(/([\+\-]\d+)\s*(?:al?\s+)?\b(da[nñ]o|dmg)\b/i) || raw.match(/\b(da[nñ]o|dmg)\b\s*[:\s]*([\+\-]\d+)/i);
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

function getEffectiveStat(statKey) {
  let base = getNum('stat-' + statKey);
  let bonus = getPassiveAccessoryBonuses().stats[statKey] || 0;
  return Math.max(1, base + bonus);
}

/* ============================================================
   CHIPS DE BONO JUNTO A LAS STATS
   ============================================================ */

function paintStatBonusChip(slotId, value) {
  const slot = document.getElementById(slotId);
  if (!slot) return;

  if (value === null || value === undefined || isNaN(value)) {
    slot.innerHTML = '';
    return;
  }

  const mod = OSE.gM(value);

  if (mod === 0) {
    slot.innerHTML = '';
    return;
  }

  const sign = mod > 0 ? '+' : '';
  const cssClass = mod > 0 ? 'pos' : 'neg';

  slot.innerHTML = `<span class="stat-bonus-chip ${cssClass}">${sign}${mod}</span>`;
}

function updateStatBonusChipsWizard() {
  if (getVal('stats-fixed') === 'true') {
    clearWizardStatBonusChips();
    return;
  }
  ['fue', 'int', 'sab', 'des', 'con', 'car'].forEach(s => {
    const inp = document.getElementById('wiz-stat-' + s);
    if (!inp) return;
    const v = parseInt(inp.value);
    paintStatBonusChip('wiz-bonus-' + s, isNaN(v) ? null : v);
  });
}

function updateStatBonusChipsDirectSheet() {
  const isFixed = (getVal('stats-fixed') === 'true');
  if (isFixed) {
    clearDirectStatBonusChips();
    return;
  }
  ['fue', 'int', 'sab', 'des', 'con', 'car'].forEach(s => {
    const inp = document.getElementById('stat-' + s);
    if (!inp) return;
    const v = parseInt(inp.value);
    paintStatBonusChip('bonus-' + s, isNaN(v) ? null : v);
  });
}

function clearWizardStatBonusChips() {
  ['fue', 'int', 'sab', 'des', 'con', 'car'].forEach(s => {
    const slot = document.getElementById('wiz-bonus-' + s);
    if (slot) slot.innerHTML = '';
  });
}

function clearDirectStatBonusChips() {
  ['fue', 'int', 'sab', 'des', 'con', 'car'].forEach(s => {
    const slot = document.getElementById('bonus-' + s);
    if (slot) slot.innerHTML = '';
  });
}

function goWizStep(step) {
  for (let i = 0; i <= 5; i++) {
    let el = document.getElementById('wiz-step-' + i);
    if (el) el.style.display = (i === step) ? 'flex' : 'none';
  }
  let langStep = document.getElementById('wiz-step-lang');
  if (langStep) langStep.style.display = 'none';

  if (step === 1) {
    setVal('stats-fixed', 'false');
    updateStatColorsWizard();
    updateStatBonusChipsWizard();
  }
}

function startDirect() {
  blockAutoSave = false;
  document.getElementById('wizard-overlay').style.display = 'none';
  document.getElementById('main-sheet').style.display = 'block';
  updateStatColorsDirectSheet();
  updateStatBonusChipsDirectSheet();
  autoSave();
}

function startGuided() {
  ['fue', 'int', 'sab', 'des', 'con', 'car'].forEach(s => setVal('wiz-stat-' + s, getVal('stat-' + s) || 10));
  updateStatColorsWizard();
  updateStatBonusChipsWizard();
  goWizStep(1);
}

function randomizeWizStats() {
  let r = () => (Math.floor(Math.random() * 6) + 1) + (Math.floor(Math.random() * 6) + 1) + (Math.floor(Math.random() * 6) + 1);
  ['fue', 'int', 'sab', 'des', 'con', 'car'].forEach(s => setVal('wiz-stat-' + s, r()));
  updateStatColorsWizard();
  updateStatBonusChipsWizard();
}

function updateStatColorsWizard() {
  ['fue', 'int', 'sab', 'des', 'con', 'car'].forEach(s => {
    let inp = document.getElementById('wiz-stat-' + s);
    if (!inp) return;
    let row = inp.closest('.stat-row');
    let v = parseInt(inp.value) || 10;
    let mod = OSE.gM(v);
    let modBadge = document.getElementById('wiz-mod-' + s);

    if (modBadge) {
      modBadge.innerText = OSE.fS(mod);
      if (mod > 0) {
        modBadge.style.background = 'var(--hp-green)';
        modBadge.style.color = '#ffffff';
      } else if (mod < 0) {
        modBadge.style.background = 'var(--hp-red)';
        modBadge.style.color = '#ffffff';
      } else {
        modBadge.style.background = '#555555';
        modBadge.style.color = '#ffffff';
      }
    }

    if (row) {
      row.classList.remove('stat-highlight-bonus', 'stat-highlight-penalty');
      if (mod > 0) row.classList.add('stat-highlight-bonus');
      else if (mod < 0) row.classList.add('stat-highlight-penalty');
    }
  });

  updateStatBonusChipsWizard();
}

function updateStatColorsDirectSheet() {
  const isFixed = (getVal('stats-fixed') === 'true');
  ['fue', 'int', 'sab', 'des', 'con', 'car'].forEach(s => {
    let inp = document.getElementById('stat-' + s);
    if (!inp) return;
    let row = inp.closest('.stat-row');
    if (!row) return;

    row.classList.remove('stat-highlight-bonus', 'stat-highlight-penalty');
    if (!isFixed) {
      let v = parseInt(inp.value) || 10;
      let mod = OSE.gM(v);
      if (mod > 0) row.classList.add('stat-highlight-bonus');
      else if (mod < 0) row.classList.add('stat-highlight-penalty');
    }
  });

  updateStatBonusChipsDirectSheet();
}

async function acceptWizStats() {
  for (let s of ['fue', 'int', 'sab', 'des', 'con', 'car']) {
    let v = getNum('wiz-stat-' + s);
    if (v < 3 || v > 18) {
      await showDialog('AVISO', 'Todas las características deben tener un valor entre 3 y 18.');
      return;
    }
    setVal('stat-' + s, v);
  }
  setVal('stats-fixed', 'true');
  applyStatsFixedState();
  clearWizardStatBonusChips();
  clearDirectStatBonusChips();
  runAutoCalculations(false);

  let classSel = document.getElementById('wiz-class');
  classSel.innerHTML = document.getElementById('char-class').innerHTML;
  if (classSel.options[classSel.selectedIndex].disabled) classSel.value = 'guerrero';
  goWizStep(2);
}

function acceptWizClass() {
  let wizC = document.getElementById('wiz-class');
  let opt = wizC.options[wizC.selectedIndex];
  if (opt.disabled) return;
  setVal('char-class', opt.value);
  setVal('char-align', getVal('wiz-align'));
  runAutoCalculations(true);
  renderWizLanguages();
}

let wizSelectedExtraLangs = [];
function renderWizLanguages() {
  for (let i = 0; i <= 5; i++) {
    let el = document.getElementById('wiz-step-' + i);
    if (el) el.style.display = 'none';
  }
  let stepLang = document.getElementById('wiz-step-lang');
  if (stepLang) stepLang.style.display = 'flex';

  const intVal = getNum('wiz-stat-int') || getEffectiveStat('int');
  const cls = getVal('char-class');
  const align = getVal('char-align') || "Neutral";
  let maxExtra = intVal >= 18 ? 3 : intVal >= 16 ? 2 : intVal >= 13 ? 1 : 0;

  let statusText = intVal <= 3 ? "ANALFABETO (PALABRAS SUELTAS)" :
                   intVal <= 5 ? "ANALFABETO" :
                   intVal <= 8 ? "EDUCACIÓN BÁSICA" :
                   maxExtra > 0 ? `INSTRUÍDO (+${maxExtra} IDIOMA${maxExtra > 1 ? 'S' : ''} EXTRA)` : "INSTRUÍDO";

  setText('wiz-lang-status', statusText);
  setText('wiz-lang-desc', maxExtra > 0 ? `Tu Inteligencia (${intVal}) te permite elegir hasta ${maxExtra} idioma(s) adicional(es):` : `Idiomas nativos de tu personaje:`);

  let baseLangs = ["Común"];
  if (align !== "Neutral") baseLangs.push(`Alineamiento (${align})`);
  if (cls === 'enano') baseLangs.push("Enano", "Gnomo", "Goblin", "Kóbold");
  if (cls === 'elfo') baseLangs.push("Élfico", "Gnoll", "Hobgoblin", "Orco");
  if (cls === 'mediano') baseLangs.push("Mediano");

  wizSelectedExtraLangs = [];
  const container = document.getElementById('wiz-lang-list');
  container.innerHTML = `<div style="font-size:0.8rem; font-weight:bold; margin-bottom:4px;">NATIVOS: ${baseLangs.join(', ')}</div>`;

  if (maxExtra > 0) {
    OSE_LANGUAGES.forEach(lang => {
      if (baseLangs.some(b => b.toLowerCase() === lang.toLowerCase())) return;
      let isSelected = wizSelectedExtraLangs.some(l => l.toLowerCase() === lang.toLowerCase());
      let btn = document.createElement('div');
      btn.className = 'lang-item-select';
      btn.innerHTML = `<span>${lang}</span><span>+</span>`;
      btn.onclick = () => {
        let idx = wizSelectedExtraLangs.findIndex(l => l.toLowerCase() === lang.toLowerCase());
        if (idx !== -1) {
          wizSelectedExtraLangs.splice(idx, 1);
          btn.classList.remove('selected');
          btn.querySelector('span:last-child').innerText = '+';
        } else {
          if (wizSelectedExtraLangs.length >= maxExtra) {
            showDialog('LÍMITE DE IDIOMAS', `Tu Inteligencia (${intVal}) solo te permite aprender hasta ${maxExtra} idioma(s) extra.`);
            return;
          }
          wizSelectedExtraLangs.push(lang);
          btn.classList.add('selected');
          btn.querySelector('span:last-child').innerText = '✓';
        }
      };
      container.appendChild(btn);
    });
  }
}

function acceptWizLanguages() {
  const cls = getVal('char-class');
  const align = getVal('char-align') || "Neutral";
  
  let baseLangs = ["Común"];
  if (align !== "Neutral") baseLangs.push(`Alineamiento (${align})`);
  if (cls === 'enano') baseLangs.push("Enano", "Gnomo", "Goblin", "Kóbold");
  if (cls === 'elfo') baseLangs.push("Élfico", "Gnoll", "Hobgoblin", "Orco");
  if (cls === 'mediano') baseLangs.push("Mediano");

  let allLangs = baseLangs.concat(wizSelectedExtraLangs);
  setVal('char-languages', allLangs.join(', '));
  languagesFixed = true;
  applyStatsFixedState();
  autoSave();

  let hd = OSE.gHD(cls);
  let modCon = OSE.gM(getEffectiveStat('con'));
  document.getElementById('wiz-hp-info').innerText = `Tu clase (${cls.toUpperCase()}) usa dados de ${hd} caras (1d${hd}). Mod. CON: ${OSE.fS(modCon)}.`;

  const dieInput = document.getElementById('wiz-hp-die');
  dieInput.max = hd;
  dieInput.value = '';
  setText('wiz-hp-die-label', `TIRAR 1d${hd}`);

  const conChip = document.getElementById('wiz-chip-con');
  if (conChip) {
    conChip.innerText = `CON: ${OSE.fS(modCon)}`;
    conChip.style.background = modCon > 0 ? '#2e7d32' : modCon < 0 ? '#c62828' : '#555';
    conChip.style.borderColor = modCon > 0 ? '#1b5e20' : modCon < 0 ? '#b71c1c' : '#555';
  }

  setVal('wiz-hp-val', '');
  goWizStep(3);
}

function calcWizHPTotal() {
  let cls = getVal('char-class');
  let hd = OSE.gHD(cls);
  let dieInp = document.getElementById('wiz-hp-die');
  let rawVal = dieInp.value;

  if (rawVal === '') {
    setText('wiz-hp-die-label', `TIRAR 1d${hd}`);
    setVal('wiz-hp-val', '');
    return;
  }

  let dieVal = parseInt(rawVal);
  if (isNaN(dieVal)) {
    setText('wiz-hp-die-label', `TIRAR 1d${hd}`);
    setVal('wiz-hp-val', '');
    return;
  }
  if (dieVal > hd) { dieVal = hd; dieInp.value = hd; }
  if (dieVal < 1) { dieVal = 1; dieInp.value = 1; }

  setText('wiz-hp-die-label', `1d${hd}: ${dieVal}`);
  let modCon = OSE.gM(getEffectiveStat('con'));
  let total = Math.max(1, dieVal + modCon);

  const conChip = document.getElementById('wiz-chip-con');
  if (conChip) {
    conChip.innerText = `CON: ${OSE.fS(modCon)}`;
    conChip.style.background = modCon > 0 ? '#2e7d32' : modCon < 0 ? '#c62828' : '#555';
    conChip.style.borderColor = modCon > 0 ? '#1b5e20' : modCon < 0 ? '#b71c1c' : '#555';
  }
  setVal('wiz-hp-val', total);
}

function rollWizHP() {
  let cls = getVal('char-class');
  let hd = OSE.gHD(cls);
  setVal('wiz-hp-die', Math.floor(Math.random() * hd) + 1);
  calcWizHPTotal();
}

async function acceptWizHP() {
  let hp = getNum('wiz-hp-val');
  if (hp <= 0 || getVal('wiz-hp-die') === '') {
    await showDialog('AVISO', 'Debes tirar o introducir un resultado para tu Dado de Golpe.');
    return;
  }
  baseRolledHP = hp;
  hpHistory = { 1: hp };
  let flag = document.getElementById('initial-hp-rolled');
  if (flag) flag.value = 'true';
  if (document.getElementById('btn-roll-hp')) document.getElementById('btn-roll-hp').style.display = 'none';

  calculateArmorClass();
  runAutoCalculations(false);
  setVal('hp-current', getNum('hp-max'));
  setVal('wiz-gold-val', '');
  goWizStep(4);
}

function rollWizGold() {
  let g = ((Math.floor(Math.random() * 6) + 1) + (Math.floor(Math.random() * 6) + 1) + (Math.floor(Math.random() * 6) + 1)) * 10;
  setVal('wiz-gold-val', g);
}

async function acceptWizGold() {
  let g = getNum('wiz-gold-val');
  if (g < 0) g = 0;
  setVal('coin-mo', g);
  let flag = document.getElementById('initial-gold-rolled');
  if (flag) flag.value = 'true';
  if (document.getElementById('btn-initial-gold')) document.getElementById('btn-initial-gold').style.display = 'none';

  renderWizShop();
  goWizStep(5);
}

function renderWizShop() {
  document.getElementById('wiz-gold-display').innerText = getNum('coin-mo') + ' mo';
  const container = document.getElementById('wiz-shop-container');
  container.innerHTML = '';
  OSE_SHOP_DB.forEach(cat => {
    let details = document.createElement('details');
    details.style.marginBottom = "4px";
    details.innerHTML = `<summary style="cursor:pointer; padding:6px 10px; background:#222; color:#fff; font-family:var(--font-heading); font-size:1.05rem; border-radius:2px;">${cat.cat}</summary><div class="cat-items" style="padding-top:4px;"></div>`;
    let catContainer = details.querySelector('.cat-items');
    cat.i.forEach(item => {
      let div = document.createElement('div');
      div.className = 'modal-spell-item';
      div.style.marginBottom = "2px";
      div.style.background = "#fff";
      div.innerHTML = `
        <div style="flex:1;">
          <span style="font-weight:bold; font-family:var(--font-heading); font-size:1rem;">${item.n}</span><br>
          <span style="font-size:0.75rem; font-style:italic; color:#444;">Peso: ${item.w} mo${item.d ? ` | <b>${item.d}</b>` : ''}</span>
        </div>
        <div style="font-weight:bold; font-size:1.1rem; text-align:right; font-family:var(--font-heading);">${item.p} mo</div>
      `;
      div.onclick = () => buyWizItem(item.n, item.p, item.w);
      catContainer.appendChild(div);
    });
    container.appendChild(details);
  });
}

async function buyWizItem(name, price, weight) {
  let currentMo = getNum('coin-mo');
  if (currentMo >= price) {
    setVal('coin-mo', currentMo - price);
    addEquipmentRow(name, weight, false, true);
    document.getElementById('wiz-gold-display').innerText = getNum('coin-mo') + ' mo';
    await showDialog('COMPRA REALIZADA', `Has comprado ${name} por ${price} mo.`);
  } else {
    await showDialog('FONDOS INSUFICIENTES', `No tienes oro suficiente para comprar ${name}. Cuesta ${price} mo.`);
  }
}

function finishWizard() {
  blockAutoSave = false;
  document.getElementById('wizard-overlay').style.display = 'none';
  document.getElementById('main-sheet').style.display = 'block';
  updateInventoryDerived();
  updateStatColorsDirectSheet();
  updateStatBonusChipsDirectSheet();
  autoSave();
}

// ====== BASE DE DATOS DE REGLAS OSE ======
const OSE_SHOP_DB = [
  { 
    cat: "Armaduras", 
    i: [
      { n: "Armadura de Cuero", p: 20, w: 200, d: "CA 12 [7]" }, 
      { n: "Cota de Malla", p: 40, w: 400, d: "CA 14 [5]" }, 
      { n: "Cota de Placas", p: 60, w: 500, d: "CA 16 [3]" }, 
      { n: "Escudo", p: 10, w: 100, d: "+1 CA [-1]" }
    ] 
  },
  { 
    cat: "Armas cuerpo a cuerpo", 
    i: [
      { n: "Antorcha (1d4)", p: 0, w: 10, d: "Daño 1d4" }, 
      { n: "Arma de asta (1d10)", p: 7, w: 150, d: "Daño 1d10 (2 manos, lenta, contracarga)" }, 
      { n: "Bastón (1d4)", p: 2, w: 40, d: "Daño 1d4 (2 manos, lenta, contundente)" }, 
      { n: "Daga (1d4)", p: 3, w: 10, d: "Daño 1d4 (cuerpo a cuerpo/arrojadiza)" }, 
      { n: "Daga de plata (1d4)", p: 30, w: 10, d: "Daño 1d4 (cuerpo a cuerpo/arrojadiza)" }, 
      { n: "Espada (1d8)", p: 10, w: 60, d: "Daño 1d8" }, 
      { n: "Espada a dos manos (1d10)", p: 15, w: 150, d: "Daño 1d10 (2 manos, lenta)" }, 
      { n: "Espada corta (1d6)", p: 7, w: 30, d: "Daño 1d6" }, 
      { n: "Garrote (1d4)", p: 3, w: 50, d: "Daño 1d4 (contundente)" }, 
      { n: "Hacha de guerra (1d8)", p: 7, w: 50, d: "Daño 1d8 (2 manos, lenta)" }, 
      { n: "Hacha de mano (1d6)", p: 4, w: 30, d: "Daño 1d6 (cuerpo a cuerpo/arrojadiza)" }, 
      { n: "Lanza (1d6)", p: 4, w: 30, d: "Daño 1d6 (arrojadiza, contracarga)" }, 
      { n: "Lanza de caballería (1d6)", p: 5, w: 120, d: "Daño 1d6 (carga: doble daño a caballo)" }, 
      { n: "Martillo de guerra (1d6)", p: 5, w: 30, d: "Daño 1d6 (contundente)" }, 
      { n: "Maza (1d6)", p: 5, w: 30, d: "Daño 1d6 (contundente)" }
    ] 
  },
  { 
    cat: "Armas a distancia", 
    i: [
      { n: "Arco corto (1d6)", p: 25, w: 30, d: "Daño 1d6 (2 manos). Peso incluye munición" }, 
      { n: "Arco largo (1d6)", p: 40, w: 30, d: "Daño 1d6 (2 manos). Peso incluye munición" }, 
      { n: "Ballesta (1d6)", p: 30, w: 50, d: "Daño 1d6 (2 manos, lenta, recarga). Peso incluye munición" }, 
      { n: "Honda (1d4)", p: 2, w: 20, d: "Daño 1d4 (contundente). Peso incluye munición" }, 
      { n: "Jabalina (1d4)", p: 1, w: 20, d: "Daño 1d4 (arrojadiza)" }
    ] 
  },
  { 
    cat: "Munición", 
    i: [
      { n: "Carcaj", p: 1, w: 0 }, 
      { n: "Flechas (x20)", p: 5, w: 0, d: "Carcaj de 20. El peso va incluido en el arco" }, 
      { n: "Flecha con punta de plata (x1)", p: 5, w: 0 }, 
      { n: "Piedras de honda", p: 0, w: 0, d: "Gratis" }, 
      { n: "Saetas (x30)", p: 10, w: 0, d: "Estuche de 30. El peso va incluido en la ballesta" }, 
      { n: "Caja de virotes", p: 1, w: 0 }
    ] 
  },
  { 
    cat: "Pergaminos y Magia", 
    i: [
      { n: "Pergamino: Curar heridas leves", p: 100, w: 1, d: "Magia Divina Nv 1" }, 
      { n: "Pergamino: Proyectil mágico", p: 100, w: 1, d: "Magia Arcana Nv 1" },
      { n: "Pergamino: Dormir", p: 100, w: 1, d: "Magia Arcana Nv 1" }, 
      { n: "Pergamino: Escudo", p: 100, w: 1, d: "Magia Arcana Nv 1" }, 
      { n: "Pergamino: Bendición", p: 200, w: 1, d: "Magia Divina Nv 2" },
      { n: "Pergamino: Invisibilidad", p: 200, w: 1, d: "Magia Arcana Nv 2" }, 
      { n: "Pergamino: Bola de fuego", p: 300, w: 1, d: "Magia Arcana Nv 3" }, 
      { n: "Pergamino de protección contra el mal", p: 150, w: 1, d: "Lectura universal (INT ≥ 6)" }
    ] 
  },
  { 
    cat: "Equipo de aventura", 
    i: [
      { n: "Aceite (1 frasco)", p: 2, w: 10 }, 
      { n: "Acónito (1 manojo)", p: 10, w: 0 }, 
      { n: "Agua bendita (1 vial)", p: 25, w: 0 }, 
      { n: "Ajo", p: 5, w: 0 }, 
      { n: "Antorchas (x6)", p: 1, w: 120 }, 
      { n: "Clavos de hierro (x12)", p: 1, w: 10 }, 
      { n: "Cuerda (50')", p: 1, w: 50 }, 
      { n: "Espejo de acero", p: 5, w: 0 }, 
      { n: "Estaca de madera y mazo", p: 3, w: 10 }, 
      { n: "Garfio de anclaje", p: 25, w: 40 }, 
      { n: "Herramientas de ladrón", p: 25, w: 10 }, 
      { n: "Linterna", p: 10, w: 30 }, 
      { n: "Manta de invierno", p: 1, w: 10 }, 
      { n: "Martillo (pequeño)", p: 2, w: 10 }, 
      { n: "Mochila", p: 5, w: 20 }, 
      { n: "Odre de agua", p: 1, w: 5 }, 
      { n: "Pala", p: 2, w: 50 }, 
      { n: "Pértiga de madera (10')", p: 1, w: 100 }, 
      { n: "Pico", p: 2, w: 50 }, 
      { n: "Raciones de hierro (7 días)", p: 15, w: 70 }, 
      { n: "Raciones normales (7 días)", p: 5, w: 200 }, 
      { n: "Saco (grande)", p: 2, w: 5 }, 
      { n: "Saco (pequeño)", p: 1, w: 1 }, 
      { n: "Símbolo sagrado (madera)", p: 2, w: 0 }, 
      { n: "Símbolo sagrado (plata)", p: 25, w: 0 }, 
      { n: "Tiza (x10)", p: 1, w: 0 }, 
      { n: "Velas (x10)", p: 1, w: 0 }, 
      { n: "Yesca y pedernal", p: 3, w: 0 }
    ] 
  }
];

const OSE = {
  gM: s => (!s || s === 0) ? 0 : s <= 3 ? -3 : s <= 5 ? -2 : s <= 8 ? -1 : s <= 12 ? 0 : s <= 15 ? 1 : s <= 17 ? 2 : 3,
  fS: v => v >= 0 ? `+${v}` : `${v}`,
  gHD: c => ['guerrero', 'enano'].includes(c) ? 8 : ['clerigo', 'elfo', 'mediano'].includes(c) ? 6 : 4,
  gRetainerLoyalty: cha => {
    let s = cha || 10;
    if (s <= 3) return 4;
    if (s <= 5) return 5;
    if (s <= 8) return 6;
    if (s <= 12) return 7;
    if (s <= 15) return 8;
    if (s <= 17) return 9;
    return 10;
  },
  gCombat: (c, l) => {
    let g = 19, b = 0;
    if (['guerrero', 'enano', 'elfo', 'mediano'].includes(c)) {
      if (l <= 3) { g = 19; b = 0; } else if (l <= 6) { g = 17; b = 2; } else if (l <= 9) { g = 14; b = 5; } else if (l <= 12) { g = 12; b = 7; } else { g = 10; b = 9; }
    } else if (['clerigo', 'ladron'].includes(c)) {
      if (l <= 4) { g = 19; b = 0; } else if (l <= 8) { g = 17; b = 2; } else if (l <= 12) { g = 14; b = 5; } else { g = 12; b = 7; }
    } else {
      if (l <= 5) { g = 19; b = 0; } else if (l <= 10) { g = 17; b = 2; } else { g = 14; b = 5; }
    }
    return { g, b };
  },
  gSave: (c, l) => {
    if (c === 'clerigo') return l <= 4 ? [11, 12, 14, 16, 15] : l <= 8 ? [9, 10, 12, 14, 12] : l <= 12 ? [6, 7, 9, 11, 9] : [3, 5, 7, 8, 7];
    if (c === 'enano' || c === 'mediano') return l <= 3 ? [8, 9, 10, 13, 12] : l <= 6 ? [6, 7, 8, 10, 10] : l <= 9 ? [4, 5, 6, 7, 8] : [2, 3, 4, 4, 6];
    if (c === 'elfo') return l <= 3 ? [12, 13, 13, 15, 15] : l <= 6 ? [10, 11, 11, 13, 12] : l <= 9 ? [8, 9, 9, 10, 10] : [6, 7, 8, 8, 8];
    if (c === 'guerrero') return l <= 3 ? [12, 13, 14, 15, 16] : l <= 6 ? [10, 11, 12, 13, 13] : l <= 9 ? [8, 9, 10, 10, 11] : l <= 12 ? [6, 7, 8, 8, 9] : [4, 5, 6, 5, 7];
    if (c === 'ladron') return l <= 4 ? [13, 14, 13, 16, 15] : l <= 8 ? [12, 13, 11, 14, 13] : l <= 12 ? [10, 11, 9, 12, 10] : [8, 9, 7, 10, 8];
    return l <= 5 ? [13, 14, 13, 16, 15] : l <= 10 ? [11, 12, 11, 14, 12] : [8, 9, 8, 11, 8];
  },
  thief: [null, { ac: 15, et: 10, rb: 20, ms: 20, es: 10, em: 87, er: 33, bs: "x2" }, { ac: 20, et: 15, rb: 25, ms: 25, es: 15, em: 88, er: 33, bs: "x2" }, { ac: 25, et: 20, rb: 30, ms: 30, es: 20, em: 89, er: 50, bs: "x2" }, { ac: 30, et: 25, rb: 35, ms: 35, es: 25, em: 90, er: 50, bs: "x2" }, { ac: 35, et: 30, rb: 40, ms: 40, es: 30, em: 91, er: 50, bs: "x3" }, { ac: 45, et: 40, rb: 45, ms: 45, es: 36, em: 92, er: 66, bs: "x3" }, { ac: 55, et: 50, rb: 55, ms: 55, es: 45, em: 93, er: 66, bs: "x3" }, { ac: 65, et: 60, rb: 65, ms: 65, es: 55, em: 94, er: 66, bs: "x3" }, { ac: 75, et: 70, rb: 75, ms: 75, es: 65, em: 95, er: 66, bs: "x4" }, { ac: 85, et: 80, rb: 85, ms: 85, es: 75, em: 96, er: 83, bs: "x4" }, { ac: 95, et: 90, rb: 95, ms: 95, es: 85, em: 97, er: 83, bs: "x4" }, { ac: 97, et: 95, rb: 105, ms: 97, es: 90, em: 98, er: 83, bs: "x4" }, { ac: 99, et: 97, rb: 115, ms: 99, es: 95, em: 99, er: 83, bs: "x5" }, { ac: 99, et: 99, rb: 125, ms: 99, es: 99, em: 99, er: 83, bs: "x5" }],
  tUndead: [null, ["7", "9", "11", "—", "—", "—", "—", "—"], ["E", "7", "9", "11", "—", "—", "—", "—"], ["E", "E", "7", "9", "11", "—", "—", "—"], ["D", "E", "E", "7", "9", "11", "—", "—"], ["D", "D", "E", "E", "7", "9", "11", "—"], ["D", "D", "D", "E", "E", "7", "9", "11"], ["D", "D", "D", "D", "E", "E", "7", "9"], ["D", "D", "D", "D", "D", "E", "E", "7"], ["D", "D", "D", "D", "D", "D", "E", "E"], ["D", "D", "D", "D", "D", "D", "D", "E"], ["D", "D", "D", "D", "D", "D", "D", "D"]],
  sCleric: [null, [0, 0, 0, 0, 0], [1, 0, 0, 0, 0], [2, 0, 0, 0, 0], [2, 1, 0, 0, 0], [2, 2, 0, 0, 0], [2, 2, 1, 1, 0], [2, 2, 2, 1, 1], [3, 3, 2, 2, 1], [3, 3, 3, 2, 2], [4, 4, 3, 3, 2], [4, 4, 4, 3, 3], [5, 5, 4, 4, 3], [5, 5, 5, 4, 4], [6, 5, 5, 5, 4]],
  sMage: [null, [1, 0, 0, 0, 0, 0], [2, 0, 0, 0, 0, 0], [2, 1, 0, 0, 0, 0], [2, 2, 0, 0, 0, 0], [2, 2, 1, 0, 0, 0], [2, 2, 2, 0, 0, 0], [3, 2, 2, 1, 0, 0], [3, 3, 2, 2, 0, 0], [3, 3, 3, 2, 1, 0], [3, 3, 3, 3, 2, 0], [4, 3, 3, 3, 2, 1], [4, 4, 3, 3, 3, 2], [4, 4, 4, 3, 3, 3], [4, 4, 4, 4, 3, 3]],
  sElf: [null, [1, 0, 0, 0, 0], [2, 0, 0, 0, 0], [2, 1, 0, 0, 0], [2, 2, 0, 0, 0], [2, 2, 1, 0, 0], [2, 2, 2, 0, 0], [3, 2, 2, 1, 0], [3, 3, 2, 2, 0], [3, 3, 3, 2, 1], [3, 3, 3, 3, 2]],
  xp: { guerrero: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000, 240000, 360000, 480000, 600000, 720000, 840000], clerigo: [0, 1500, 3000, 6000, 12000, 25000, 50000, 100000, 200000, 300000, 400000, 500000, 600000, 700000], enano: [0, 2200, 4400, 8800, 17000, 35000, 70000, 140000, 270000, 400000, 530000, 660000], elfo: [0, 4000, 8000, 16000, 32000, 64000, 120000, 250000, 400000, 600000], mediano: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000], ladron: [0, 1200, 2400, 4800, 9600, 20000, 40000, 80000, 160000, 280000, 400000, 520000, 640000, 760000], mago: [0, 2500, 5000, 10000, 20000, 40000, 80000, 150000, 300000, 450000, 600000, 750000, 900000, 1050000] }
};

const MAX_LEVELS = { guerrero: 14, clerigo: 14, enano: 12, elfo: 10, mediano: 8, ladron: 14, mago: 14 };

// ====== SISTEMA DE EFECTOS TEMPORALES ======
let activeEffects = [];

function updateActiveEffectsUI() {
  const list = document.getElementById('active-effects-list');
  const noEffMsg = document.getElementById('no-effects-msg');
  if (!list) return;

  list.innerHTML = '';
  activeEffects = activeEffects.filter(e => e.duration === null || e.duration === undefined || e.duration > 0);

  if (activeEffects.length === 0) {
    if (noEffMsg) list.appendChild(noEffMsg);
    else list.innerHTML = '<span id="no-effects-msg" style="font-size:0.75rem; font-style:italic; color:#666;">Ningún efecto activo</span>';
    return;
  }

  activeEffects.forEach(eff => {
    let badge = document.createElement('span');
    badge.className = 'trait-badge';
    let isDebuff = (eff.type === 'debuff' || (eff.ac < 0 || eff.atk < 0 || eff.dmg < 0 || eff.save < 0));
    badge.style.background = isDebuff ? '#880000' : '#0056b3';
    badge.style.fontSize = '0.8rem';
    badge.style.display = 'inline-flex';
    badge.style.alignItems = 'center';
    badge.style.gap = '6px';
    badge.style.padding = '3px 8px';

    let descParts = [];
    if (eff.name === 'Escudo') descParts.push('CA 17 [2] dist.');
    else if (eff.dmgDice) descParts.push(`+${eff.dmgDice} daño`);
    else if (eff.ac && eff.ac !== 0) descParts.push(`${OSE.fS(eff.ac)} CA`);
    if (eff.atk && eff.atk !== 0) descParts.push(`${OSE.fS(eff.atk)} Atq`);
    if (eff.dmg && eff.dmg !== 0) descParts.push(`${OSE.fS(eff.dmg)} Daño`);
    if (eff.save && eff.save !== 0) descParts.push(`${OSE.fS(eff.save)} TS`);
    if (eff.duration && eff.duration > 0) descParts.push(`${eff.duration}${eff.unit === 'rounds' ? 'A' : 'T'}`);

    let descStr = descParts.length > 0 ? (eff.name === 'Escudo' ? ` ${descParts.join(', ')}` : ` (${descParts.join(', ')})`) : '';

    badge.innerHTML = `<span>${eff.name}${descStr}</span><button type="button" onclick="removeActiveEffect('${eff.id}')" style="background:none; border:none; color:#fff; font-weight:bold; cursor:pointer; font-size:0.9rem; padding:0 2px;" title="Desactivar">✕</button>`;
    list.appendChild(badge);
  });
}

function openAddEffectModal() {
  setVal('custom-eff-name', '');
  setVal('custom-eff-ac', '0');
  setVal('custom-eff-atk', '0');
  setVal('custom-eff-dmg', '0');
  setVal('custom-eff-save', '0');
  setVal('custom-eff-duration', '6');
  setDisplay('add-effect-modal', 'flex');
}

function addEffectFromPreset(name, acMod, atkMod, dmgMod, saveMod, type, duration = 6, unit = 'turns') {
  if (duration === 0) duration = null;
  let id = 'eff_' + Date.now() + '_' + Math.floor(Math.random() * 100);
  activeEffects.push({ id, name, ac: acMod, atk: atkMod, dmg: dmgMod, save: saveMod, type, duration: duration, unit: unit || 'turns' });
  updateActiveEffectsUI();
  calculateArmorClass();
  autoSave();
  setDisplay('add-effect-modal', 'none');
}

function addCustomEffect() {
  let name = getVal('custom-eff-name').trim() || 'Efecto Temporal';
  let acMod = getNum('custom-eff-ac');
  let atkMod = getNum('custom-eff-atk');
  let dmgMod = getNum('custom-eff-dmg');
  let saveMod = getNum('custom-eff-save');
  let duration = getNum('custom-eff-duration');
  if (duration === 0) duration = null;
  let type = (acMod < 0 || atkMod < 0 || dmgMod < 0 || saveMod < 0) ? 'debuff' : 'buff';
  let id = 'eff_' + Date.now() + '_' + Math.floor(Math.random() * 100);

  activeEffects.push({ id, name, ac: acMod, atk: atkMod, dmg: dmgMod, save: saveMod, type, duration: duration, unit: 'turns' });
  updateActiveEffectsUI();
  calculateArmorClass();
  autoSave();
  setDisplay('add-effect-modal', 'none');
}

function removeActiveEffect(effId) {
  activeEffects = activeEffects.filter(e => e.id !== effId && e.name !== effId);
  updateActiveEffectsUI();
  calculateArmorClass();
  autoSave();
  if (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.sendUpdate) {
    PlayerNetwork.sendUpdate();
  }
}

function getActiveEffectAtkBonus() {
  let b = 0;
  activeEffects.forEach(e => { if (e.atk) b += e.atk; });
  if (typeof trackerData !== 'undefined' && trackerData.fatigue >= 6) b -= 1;
  return b;
}

function getActiveEffectDmgBonus() {
  let b = 0;
  activeEffects.forEach(e => { if (e.dmg) b += e.dmg; });
  if (typeof trackerData !== 'undefined' && trackerData.fatigue >= 6) b -= 1;
  return b;
}

function getActiveEffectAcBonus() {
  let b = 0;
  activeEffects.forEach(e => { if (e.ac && typeof e.ac === 'number') b += e.ac; });
  return b;
}

function getActiveEffectSaveBonus() {
  let b = 0;
  activeEffects.forEach(e => { if (e.save) b += e.save; });
  return b;
}

function getEncounterSpeed() {
  let movEnc = getVal('mov-encounter') || "40'";
  let match = movEnc.match(/(\d+)/);
  return match ? parseInt(match[1]) : 30;
}

function resetCombatRoundBudget() {
  combatState.movementTotal = getEncounterSpeed();
  combatState.movementRemaining = (combatState.declaredType === 'spell') ? 0 : combatState.movementTotal;
  combatState.actionSpent = false;
  combatState.actionType = null;
  combatState.plannedAction = null;
  updateCombatBudgetUI();
}

function updateCombatBudgetUI() {
  const nameEl = document.getElementById('combat-my-char-name');
  if (nameEl) {
    const nameInput = document.getElementById('char-name');
    nameEl.innerText = (nameInput && nameInput.value.trim()) ? nameInput.value.trim() : '(sin nombre)';
  }

  const bar = document.getElementById('combat-round-budget-bar');
  if (!bar) return;

  if (!combatState.active) {
    bar.style.display = 'none';
    return;
  }

  bar.style.display = 'flex';
  const movChip = document.getElementById('budget-chip-movement');
  const actChip = document.getElementById('budget-chip-action');
  const turnBadge = document.getElementById('combat-side-turn-badge');

  if (movChip) {
    movChip.innerText = `Movimiento: ${combatState.movementRemaining}' / ${combatState.movementTotal}'`;
    movChip.className = `budget-chip ${combatState.movementRemaining > 0 ? 'active' : 'spent'}`;
  }

  if (actChip) {
    if (combatState.actionSpent) {
      actChip.innerText = `Confirmado: ${combatState.actionType || 'Listo'}`;
      actChip.className = 'budget-chip spent';
    } else if (combatState.plannedAction) {
      actChip.innerText = `Plan: ${combatState.plannedAction.name || 'Accion planificada'}`;
      actChip.className = 'budget-chip active';
    } else {
      actChip.innerText = `Accion: Pendiente`;
      actChip.className = 'budget-chip active';
    }
  }

  if (turnBadge) {
    turnBadge.innerText = combatState.isPlayerTurn ? "TU TURNO (AVENTUREROS)" : "TURNO ENEMIGO";
    turnBadge.style.background = combatState.isPlayerTurn ? "var(--hp-green)" : "#880000";
  }
}

function consumeCombatAction(actionType) {
  combatState.actionSpent = true;
  combatState.actionType = actionType;
  updateCombatBudgetUI();
}

function consumeCombatMovement(feet) {
  combatState.movementRemaining = Math.max(0, combatState.movementRemaining - feet);
  updateCombatBudgetUI();
}

function setCombatZone(newZone) {
  combatState.zone = Math.max(0, Math.min(2, newZone));
  updateCombatBudgetUI();
  if (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.updateRevealedTargetsBar) {
    PlayerNetwork.updateRevealedTargetsBar();
  }
  if (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.updateGroundItemsBar) {
    PlayerNetwork.updateGroundItemsBar();
  }
}

function toggleCombatMode(isActive, mode = 'grid') {
  combatState.active = isActive;
  combatState.mode = mode;

  if (isActive) {
    closeExplorationMapViewport();
    document.body.classList.add('combat-mode-active');
    resetCombatRoundBudget();
    const cViewport = document.getElementById('combat-tactical-viewport');
    if (cViewport) cViewport.style.display = 'flex';
  } else {
    document.body.classList.remove('combat-mode-active');
    const cViewport = document.getElementById('combat-tactical-viewport');
    if (cViewport) cViewport.style.display = 'none';
  }

  updateCombatBudgetUI();
}

function showExplorationMapViewport(title, imageUrl) {
  if (combatState.active) return;
  let viewport = document.getElementById('floating-map-viewport');
  if (!viewport) return;

  const titleEl = document.getElementById('floating-map-title');
  const imgEl = document.getElementById('floating-map-img');
  if (titleEl) titleEl.innerText = title || 'PLANO DE LA ZONA';
  if (imgEl) imgEl.src = imageUrl;

  viewport.style.display = 'flex';
}

function closeExplorationMapViewport() {
  let viewport = document.getElementById('floating-map-viewport');
  if (viewport) viewport.style.display = 'none';
}

function cancelPlayerPlan() {
  if (combatState.declaredType === 'spell') {
    combatState.plannedAction = {
      type: 'spell',
      spellName: combatState.declaredSpell || 'Magia',
      name: `Conjuro: ${combatState.declaredSpell || 'Magia'}`,
      targetId: null,
      dmgFormula: getSpellDamageFormula(combatState.declaredSpell)
    };
    showDialog('PLAN REAJUSTADO', 'Has declarado conjuro en la Fase 1: permaneces inmovil (0 pies). Toca un nuevo objetivo si deseas cambiar la diana.');
    updateCombatBudgetUI();
    return;
  }

  combatState.plannedAction = null;
  combatState.movementRemaining = combatState.movementTotal;
  showDialog('PLAN CANCELADO', 'Has cancelado tu orden. Tu movimiento se ha restablecido y puedes moverte o elegir otro objetivo.');
  updateCombatBudgetUI();
  if (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.renderCombatViewport) {
    PlayerNetwork.renderCombatViewport();
  }
}

async function initAttackOnEnemyToken(targetId, targetName) {
  if (!combatState.active) return;
  if (!combatState.isPlayerTurn) {
    await showDialog('NO ES TU TURNO', 'Debes esperar al turno de los Aventureros.');
    return;
  }
  if (combatState.actionSpent) {
    await showDialog('ACCION FINALIZADA', 'Ya has confirmado tu turno en este asalto.');
    return;
  }

  if (combatState.declaredType === 'spell') {
    const sName = combatState.declaredSpell || 'Magia';
    combatState.plannedAction = {
      type: 'spell',
      spellName: sName,
      name: `Conjuro: ${sName} contra ${targetName}`,
      targetId: targetId,
      targetName: targetName,
      dmgFormula: getSpellDamageFormula(sName)
    };
    updateCombatBudgetUI();
    await showDialog('OBJETIVO DE CONJURO', `Has fijado como diana de <b>${sName}</b> a <b>${targetName}</b>.<br><br>Pulsa <b>ACEPTAR</b> para confirmar tu orden.`);
    return;
  }

  const targets = (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.getRevealedTargets) ? PlayerNetwork.getRevealedTargets() : [];
  const targetObj = targets.find(t => t.id === targetId);
  const distLabel = targetObj ? targetObj.dist : 'Alcance cuerpo a cuerpo';
  const isMelee = (distLabel === 'Alcance cuerpo a cuerpo');

  const cls = getVal('char-class');
  const lvl = getNum('char-level') || 1;
  const cbt = OSE.gCombat(cls, lvl);
  const baseBA = cbt.b;
  const statKey = isMelee ? 'fue' : 'des';
  const effectiveStatMod = OSE.gM(getEffectiveStat(statKey));
  const racialMod = (!isMelee && cls === 'mediano') ? 1 : 0;
  const effAtkMod = getActiveEffectAtkBonus();
  const accBonuses = getPassiveAccessoryBonuses();

  const activeSel = document.getElementById(isMelee ? 'melee-weapon-select' : 'missile-weapon-select');
  const activeOpt = activeSel ? activeSel.options[activeSel.selectedIndex] : null;
  const wName = activeOpt ? activeOpt.text.split(' (')[0] : (isMelee ? 'Desarmado' : 'Sin arma');
  const wDmg = activeOpt ? (activeOpt.getAttribute('data-dmg') || '1d6') : '1d6';
  const wBonus = activeOpt ? (parseInt(activeOpt.getAttribute('data-bonus')) || 0) : 0;
  const wThrown = activeOpt ? activeOpt.getAttribute('data-thrown') : null;

  if (!isMelee && !(await checkMissileReadiness(activeOpt))) return;

  const totalAtkMod = baseBA + effectiveStatMod + racialMod + effAtkMod + wBonus + accBonuses.atk;

  if (!isMelee && distLabel === 'Fuera de alcance') {
    await showDialog('FUERA DE ALCANCE', `<b>${targetName}</b> esta fuera de alcance.`);
    return;
  }

  // Cobertura: el árbitro decide quién tiene cobertura y cuánta; aquí solo se avisa
  // y se pide confirmar, igual que del otro lado de la mesa cuando el DM elige un
  // objetivo con cobertura para un monstruo.
  if (!isMelee && targetObj && targetObj.coverLevel && targetObj.coverLevel !== 'none') {
    if (targetObj.coverLevel === 'total') {
      await showDialog('COBERTURA TOTAL', `<b>${targetName}</b> tiene cobertura total: no se le puede atacar a distancia.`);
      return;
    }
    const penalty = targetObj.coverLevel === 'heavy' ? -4 : -2;
    const label = targetObj.coverLevel === 'heavy' ? 'cobertura pesada' : 'cobertura parcial';
    const proceed = await showDialog('OBJETIVO CON COBERTURA', `<b>${targetName}</b> tiene ${label} (${penalty} a tu tirada de ataque).<br><br>¿Deseas continuar el ataque?`, true);
    if (!proceed) return;
  }

  // Alcance corto/medio/largo (+1/0/-1): solo si hay distancia real en pies del DM.
  const rangeInfo = (!isMelee && targetObj && targetObj.feet !== undefined && targetObj.feet !== null)
    ? getWeaponRangeModPlayer(wName, targetObj.feet)
    : { mod: 0, label: '' };
  if (!isMelee && rangeInfo.mod === null) {
    await showDialog('FUERA DE ALCANCE', `Tu ${wName} no llega tan lejos: ${targetName} está más allá de su alcance largo.`);
    return;
  }

  combatState.plannedAction = {
    type: isMelee ? 'melee' : 'missile',
    weaponName: wName,
    name: `${isMelee ? 'Ataque C.a C.' : 'Disparo'}: ${wName} vs ${targetName}`,
    targetId: targetId,
    targetName: targetName,
    dmgFormula: wDmg,
    ba: totalAtkMod,
    rangeMod: !isMelee ? rangeInfo.mod : 0,
    rangeLabel: !isMelee ? rangeInfo.label : '',
    isSlowWeapon: isMelee && isSlowWeaponPlayer(wName)
  };

  if (wThrown) {
    // El arma sale del inventario y queda en el suelo (no se cuenta además como 'arrojada',
    // o se descontaría dos veces de la cantidad disponible).
    deductItemFromInventory(wThrown, 1);
    updateWeapons();
    if (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.sendItemDropped) {
      PlayerNetwork.sendItemDropped(wThrown, 1, targetId);
    }
    autoSave();
  }

  updateCombatBudgetUI();
  const throwNote = wThrown ? `<br><br><i>${wName} ha caído al suelo cerca de ${targetName} — ya no está en tu inventario.</i>` : '';
  await showDialog('ACCION PLANIFICADA', `Has planificado atacar con <b>${wName}</b> contra <b>${targetName}</b>.${throwNote}<br><br>Pulsa <b>ACEPTAR</b> para confirmar tu orden.`);
}

function parseSpellDuration(durationStr, casterLevel = 1) {
  if (!durationStr) return { value: 0, unit: 'turns' };
  let d = durationStr.toLowerCase();
  if (d.includes('instant') || d.includes('permanente') || d.includes('concentra') || d.includes('especial')) return { value: 0, unit: 'turns' };

  let matchLvl = d.match(/(\d+)\s*turnos?\s*\+\s*1(?:\s*por\s*|\/)nivel/i);
  if (matchLvl) return { value: parseInt(matchLvl[1]) + casterLevel, unit: 'turns' };

  let matchTurns = d.match(/(\d+)\s*turnos?/i);
  if (matchTurns) return { value: parseInt(matchTurns[1]), unit: 'turns' };

  let matchDays = d.match(/(\d+)\s*d[ií]as?/i);
  if (matchDays) return { value: parseInt(matchDays[1]) * 144, unit: 'turns' };

  let matchHours = d.match(/(\d+)\s*horas?/i);
  if (matchHours) return { value: parseInt(matchHours[1]) * 6, unit: 'turns' };

  // Asaltos/rondas: es una unidad de combate real (1 asalto = 1 ronda de combate), no
  // se convierte a turnos. Antes se redondeaba hacia arriba a un minimo de 1 turno
  // completo (10 min) y, como el contador de turnos solo avanza fuera de combate, un
  // efecto de "2 asaltos" no caducaba nunca durante el propio combate en el que se
  // lanzo. Ahora se cuenta en asaltos reales via el aviso de asalto resuelto del DM.
  let matchRounds = d.match(/(\d+)\s*(?:asaltos?|rondas?)/i);
  if (matchRounds) return { value: parseInt(matchRounds[1]), unit: 'rounds' };

  return { value: 0, unit: 'turns' };
}

// ====== GESTIÓN DE IDIOMAS Y ALFABETIZACIÓN OFICIAL OSE ======
let modalSelectedLangs = [];

function onAlignmentChange() {
  const align = getVal('char-align') || "Neutral";
  let langTextarea = document.getElementById('char-languages');
  if (!langTextarea) return;

  let currentText = langTextarea.value.replace(/,?\s*Alineamiento\s*\([^\)]*\)/ig, '').trim().replace(/^,+|,+$/g, '').trim();
  langTextarea.value = (align !== "Neutral") ? (currentText ? `${currentText}, Alineamiento (${align})` : `Alineamiento (${align})`) : currentText;
  autoSave();
}

function updateLiteracyAndLanguages() {
  const intVal = getEffectiveStat('int');
  const cls = getVal('char-class');
  const align = getVal('char-align') || "Neutral";
  
  let isBasic = intVal >= 6 && intVal <= 8;
  let maxExtra = intVal >= 18 ? 3 : intVal >= 16 ? 2 : intVal >= 13 ? 1 : 0;

  let badgeText = intVal <= 3 ? "ANALFABETO (PALABRAS SUELTAS)" :
                  intVal <= 5 ? "ANALFABETO" :
                  isBasic ? "EDUCACIÓN BÁSICA" :
                  maxExtra > 0 ? `INSTRUÍDO (+${maxExtra} EXTRA)` : "INSTRUÍDO";

  setText('lang-literacy-badge', badgeText);

  const isStatsFixed = (getVal('stats-fixed') === 'true');
  const btnChooseLang = document.getElementById('btn-choose-languages');
  if (btnChooseLang) {
    btnChooseLang.style.display = (!languagesFixed && maxExtra > 0 && isStatsFixed) ? 'inline-flex' : 'none';
  }

  let langTextarea = document.getElementById('char-languages');
  if (langTextarea) {
    let baseLangs = ["Común"];
    if (align !== "Neutral") baseLangs.push(`Alineamiento (${align})`);
    if (cls === 'enano') baseLangs.push("Enano", "Gnomo", "Goblin", "Kóbold");
    if (cls === 'elfo') baseLangs.push("Élfico", "Gnoll", "Hobgoblin", "Orco");
    if (cls === 'mediano') baseLangs.push("Mediano");

    if (!langTextarea.value.trim()) {
      langTextarea.value = baseLangs.join(', ');
    } else if (maxExtra === 0 && languagesFixed) {
      langTextarea.value = baseLangs.join(', ');
      languagesFixed = false;
    }
  }
}

function openLanguageModal() {
  if (getVal('stats-fixed') !== 'true') {
    showDialog('AVISO', 'Debes fijar primero tus características (botón ACEPTAR) antes de poder elegir y fijar tus idiomas.');
    return;
  }
  if (languagesFixed) {
    showDialog('AVISO', 'Los idiomas de este personaje ya han sido fijados definitivamente.');
    return;
  }

  const intVal = getEffectiveStat('int');
  const cls = getVal('char-class');
  const align = getVal('char-align') || "Neutral";
  let maxExtra = intVal >= 18 ? 3 : intVal >= 16 ? 2 : intVal >= 13 ? 1 : 0;

  if (maxExtra <= 0) {
    showDialog('IDIOMAS ADICIONALES', `Tu Inteligencia (${intVal}) no te permite elegir idiomas adicionales.`);
    return;
  }

  let currentText = getVal('char-languages') || "";
  let currentList = currentText.split(',').map(s => s.trim()).filter(s => s.length > 0);

  let baseLangs = ["Común"];
  if (align !== "Neutral") baseLangs.push(`Alineamiento (${align})`);
  if (cls === 'enano') baseLangs.push("Enano", "Gnomo", "Goblin", "Kóbold");
  if (cls === 'elfo') baseLangs.push("Élfico", "Gnoll", "Hobgoblin", "Orco");
  if (cls === 'mediano') baseLangs.push("Mediano");

  modalSelectedLangs = [...currentList];
  setText('lang-modal-info', `INT ${intVal}: Puedes elegir hasta ${maxExtra} idioma(s) extra.`);
  
  const listContainer = document.getElementById('lang-modal-list');
  listContainer.innerHTML = '';

  OSE_LANGUAGES.forEach(lang => {
    if (baseLangs.some(b => b.toLowerCase() === lang.toLowerCase())) return;
    let isSelected = modalSelectedLangs.some(m => m.toLowerCase() === lang.toLowerCase());
    
    let div = document.createElement('div');
    div.className = 'lang-item-select' + (isSelected ? ' selected' : '');
    div.innerHTML = `<span>${lang}</span><span>${isSelected ? '✓' : '+'}</span>`;
    div.onclick = () => {
      let idx = modalSelectedLangs.findIndex(l => l.toLowerCase() === lang.toLowerCase());
      if (idx !== -1) {
        modalSelectedLangs.splice(idx, 1);
        div.classList.remove('selected');
        div.querySelector('span:last-child').innerText = '+';
      } else {
        let currentExtraCount = modalSelectedLangs.filter(l => !baseLangs.some(b => b.toLowerCase() === l.toLowerCase())).length;
        if (currentExtraCount >= maxExtra) {
          showDialog('LÍMITE DE IDIOMAS', `Tu Inteligencia (${intVal}) solo te permite aprender hasta ${maxExtra} idioma(s) extra.`);
          return;
        }
        modalSelectedLangs.push(lang);
        div.classList.add('selected');
        div.querySelector('span:last-child').innerText = '✓';
      }
    };
    listContainer.appendChild(div);
  });

  setVal('custom-lang-input', '');
  setDisplay('language-modal', 'flex');
}

function closeLanguageModal() { setDisplay('language-modal', 'none'); }

function addCustomLanguage() {
  let val = getVal('custom-lang-input').trim();
  if (!val) return;
  const intVal = getEffectiveStat('int');
  const cls = getVal('char-class');
  const align = getVal('char-align') || "Neutral";
  let maxExtra = intVal >= 18 ? 3 : intVal >= 16 ? 2 : intVal >= 13 ? 1 : 0;

  let baseLangs = ["Común"];
  if (align !== "Neutral") baseLangs.push(`Alineamiento (${align})`);
  if (cls === 'enano') baseLangs.push("Enano", "Gnomo", "Goblin", "Kóbold");
  if (cls === 'elfo') baseLangs.push("Élfico", "Gnoll", "Hobgoblin", "Orco");
  if (cls === 'mediano') baseLangs.push("Mediano");

  let currentExtraCount = modalSelectedLangs.filter(l => !baseLangs.some(b => b.toLowerCase() === l.toLowerCase())).length;
  if (currentExtraCount >= maxExtra) {
    showDialog('LÍMITE DE IDIOMAS', `Tu Inteligencia (${intVal}) solo te permite aprender hasta ${maxExtra} idioma(s) extra.`);
    return;
  }

  if (!modalSelectedLangs.some(m => m.toLowerCase() === val.toLowerCase())) modalSelectedLangs.push(val);
  setVal('custom-lang-input', '');
  
  const listContainer = document.getElementById('lang-modal-list');
  let div = document.createElement('div');
  div.className = 'lang-item-select selected';
  div.innerHTML = `<span>${val}</span><span>✓</span>`;
  div.onclick = () => {
    let idx = modalSelectedLangs.findIndex(l => l.toLowerCase() === val.toLowerCase());
    if (idx !== -1) {
      modalSelectedLangs.splice(idx, 1);
      div.remove();
    }
  };
  listContainer.appendChild(div);
}

async function saveLanguagesFromModal() {
  const confirm = await showDialog('FIJAR IDIOMAS', '¿Deseas fijar los idiomas seleccionados definitivamente?\nUna vez aceptados quedarán bloqueados.', true);
  if (!confirm) return;

  setVal('char-languages', modalSelectedLangs.join(', '));
  languagesFixed = true;
  applyStatsFixedState();
  closeLanguageModal();
  autoSave();
  await showDialog('IDIOMAS FIJADOS', 'Los idiomas de tu personaje han quedado fijados correctamente.');
}

// ====== GESTIÓN DE INVENTARIO Y REGLA DE TRES ======
// ====== MUNICIÓN (SRD: flecha, saeta/virote, piedra de honda, flecha con punta de plata) ======
function itemMatchesKeyword(valLower, keyword) {
  const k = String(keyword || '').toLowerCase();
  const v = String(valLower || '').toLowerCase();
  if (k === 'flecha de plata') return /flechas?\s+(?:con\s+punta\s+)?de\s+plata/.test(v);
  if (k === 'flecha') return /flecha/.test(v) && !/plata/.test(v);
  if (k === 'virote') return /virote|saeta/.test(v);
  if (k === 'piedra') return /piedra/.test(v) && !/preciosa|gema/.test(v);
  return v.includes(k);
}

const AMMO_EMBEDDED_RE = /(\d+)(\s*(?:flechas?|virotes?|saetas?|piedras?|proyectiles?))/i;

function getRowItemQty(val) {
  const emb = String(val).match(AMMO_EMBEDDED_RE);
  if (emb) return parseInt(emb[1]) || 0;
  const q = String(val).match(/\(x(\d+)\)$|x\s*(\d+)$/i);
  return q ? (parseInt(q[1] || q[2]) || 1) : 1;
}

function hasItemInInventory(keyword) {
  let rows = Array.from(document.querySelectorAll('#equipment-items-list .item-row'));
  return rows.some(r => {
    let input = r.querySelector('input[type="text"]');
    if (!input) return false;
    let val = input.value.trim().toLowerCase();
    if (!itemMatchesKeyword(val, keyword)) return false;
    const isAmmoKw = ['flecha', 'flecha de plata', 'virote', 'piedra'].includes(String(keyword).toLowerCase());
    return isAmmoKw ? getRowItemQty(val) > 0 : true;
  });
}

function getItemCountInInventory(keyword) {
  let count = 0;
  let rows = Array.from(document.querySelectorAll('#equipment-items-list .item-row'));
  rows.forEach(r => {
    let input = r.querySelector('input[type="text"]');
    if (!input) return;
    let val = input.value.trim().toLowerCase();
    if (itemMatchesKeyword(val, keyword)) count += getRowItemQty(val);
  });
  return count;
}

function deductProportionalItem(keyword, qty = 1) {
  let remaining = qty;
  let rows = Array.from(document.querySelectorAll('#equipment-items-list .item-row'));
  for (let r of rows) {
    if (remaining <= 0) break;
    let nameInput = r.querySelector('input[type="text"]');
    let weightInput = r.querySelector('input[type="number"]');
    if (!nameInput || !weightInput) continue;
    let val = nameInput.value.trim();
    let valLower = val.toLowerCase();
    if (!itemMatchesKeyword(valLower, keyword)) continue;

    // "Carcaj (20 flechas)": se descuenta dentro del texto y el carcaj se conserva vacío.
    const emb = val.match(AMMO_EMBEDDED_RE);
    if (emb) {
      let have = parseInt(emb[1]) || 0;
      if (have <= 0) continue;
      let used = Math.min(have, remaining);
      nameInput.value = val.replace(AMMO_EMBEDDED_RE, `${have - used}$2`);
      remaining -= used;
      continue;
    }

    let qtyMatch = val.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
    let baseName = val.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
    let curQty = qtyMatch ? (parseInt(qtyMatch[1] || qtyMatch[2]) || 1) : 1;
    let curWeight = parseInt(weightInput.value) || 0;
    let unitWeight = curQty > 0 ? (curWeight / curQty) : 0;
    // SRD (carga detallada): el peso de un arma a distancia incluye su munición, así que
    // gastar flechas/saetas/piedras NO modifica el peso. Los demás objetos sí lo reparten.
    const isAmmoKw = ['flecha', 'flecha de plata', 'virote', 'piedra'].includes(String(keyword).toLowerCase());

    if (curQty > remaining) {
      let newQty = curQty - remaining;
      nameInput.value = `${baseName} (x${newQty})`;
      if (!isAmmoKw) weightInput.value = Math.round(unitWeight * newQty);
      remaining = 0;
    } else {
      remaining -= curQty;
      r.remove();
    }
  }
  updateInventoryDerived();
}

// Comprueba que el arma a distancia seleccionada se puede disparar (munición, carcaj, caja).
// Devuelve true si se puede; si no, muestra el motivo y devuelve false.
function isUsableMissileOption(opt) {
  return !!opt && opt.getAttribute('data-dmg') !== '0' && !/sin armas a distancia/i.test(opt.text || '');
}

async function checkMissileReadiness(opt) {
  if (!isUsableMissileOption(opt)) {
    await showDialog('SIN ARMAS A DISTANCIA', 'No tienes ningún arma de proyectiles o arrojadiza equipada en el inventario para atacar a distancia.');
    return false;
  }
  const reqAmmo = opt.getAttribute('data-reqammo');
  if (reqAmmo && reqAmmo !== 'null') {
    const left = getItemCountInInventory(reqAmmo);
    if (left <= 0) {
      const nice = { 'flecha': 'flechas', 'flecha de plata': 'flechas con punta de plata', 'virote': 'saetas', 'piedra': 'piedras de honda' }[reqAmmo] || reqAmmo;
      await showDialog('SIN MUNICIÓN', `No te quedan <b>${nice}</b> en el inventario para disparar esta arma.`);
      return false;
    }
    if ((reqAmmo === 'flecha' || reqAmmo === 'flecha de plata') && !hasItemInInventory('carcaj')) {
      let confirm = await showDialog('FALTA CARCAJ', 'No tienes un <b>Carcaj</b> para recargar ágilmente en medio de un combate.\n\n¿Estás disparando con preparación previa (ej. francotirador desde un tejado, emboscada)?', true);
      if (!confirm) return false;
    }
    if (reqAmmo === 'virote' && !hasItemInInventory('caja') && !hasItemInInventory('estuche')) {
      let confirm = await showDialog('FALTA CAJA DE SAETAS', 'No tienes una <b>Caja de virotes</b> (estuche de saetas) para recargar en medio de un combate.\n\n¿Estás disparando con preparación previa (ej. ballesta apoyada y cargada)?', true);
      if (!confirm) return false;
    }
  }
  return true;
}

// ====== RENDERIZADO DINÁMICO DE FILAS DEL INVENTARIO ======
function renderItemRowControls(row, name, isEquipped = true) {
  let controlContainer = row.querySelector('.item-control-slot');
  if (!controlContainer) {
    controlContainer = document.createElement('div');
    controlContainer.className = 'item-control-slot flex align-center gap-2';
    controlContainer.style.flexShrink = '0';
    row.insertBefore(controlContainer, row.firstChild);
  }

  let isTorch = isTorchItem(name);
  let isLantern = isLanternItem(name);
  let isLight = (isTorch || isLantern) && (trackerSettings.mode !== 'disabled');
  let isScroll = isScrollItem(name);
  let isMag = isMagicAccessory(name);

  if (isLight) {
    let lightType = isTorch ? 'torch' : 'lantern';
    let isTActive = isTorch ? trackerData.torchActive : trackerData.lanternActive;
    let turnsText = isTorch ? `${trackerData.torchTurns}/6T` : `${trackerData.lanternTurns}/24T`;
    
    controlContainer.innerHTML = `
      <label class="magic-switch" title="Encender / Apagar">
        <input type="checkbox" class="item-light-cb" data-light="${lightType}" ${isTActive ? 'checked' : ''} onchange="toggleLight('${lightType}', this)">
        <span class="magic-slider"></span>
      </label>
      <span class="trait-badge light-turns-badge" data-light="${lightType}" style="margin:0; font-size:0.75rem; background:${isTActive ? '#000' : '#666'}; padding:2px 5px; cursor:pointer;" onclick="refillLight('${lightType}')" title="Pulsa para recargar">${turnsText} ↺</span>
    `;
    controlContainer.style.display = 'flex';
  } else if (isScroll) {
    let scrollInfo = getScrollSpellInfo(name);
    let infoBtn = scrollInfo
      ? `<button type="button" class="spell-link-btn" style="padding:1px 4px; font-size:0.7rem;" onclick="openSpellInfo('${scrollInfo.sD.n}')">INFO</button>`
      : '';
    
    controlContainer.innerHTML = `
      <button type="button" class="btn-action clickable" style="padding:2px 5px; font-size:0.75rem; background:#000; color:#fff;" onclick="castScrollFromRow(this)" title="Lanzar pergamino">LANZAR</button>
      ${infoBtn}
    `;
    controlContainer.style.display = 'flex';
  } else if (isMag) {
    controlContainer.innerHTML = `
      <label class="magic-switch" title="Equipado (activado) / En mochila (desactivado)" data-initialized="true">
        <input type="checkbox" class="item-equip-cb" ${isEquipped ? 'checked' : ''} onchange="updateInventoryDerived()">
        <span class="magic-slider"></span>
      </label>
    `;
    controlContainer.style.display = 'flex';
  } else {
    controlContainer.innerHTML = '';
    controlContainer.style.display = 'none';
  }
}

async function castScrollFromRow(btn) {
  let row = btn.closest('.item-row');
  if (!row) return;
  let nameInput = row.querySelector('input[type="text"]');
  if (!nameInput) return;

  let rawName = nameInput.value.trim();
  let scrollInfo = getScrollSpellInfo(rawName);
  let sD = scrollInfo ? scrollInfo.sD : null;
  let isRev = scrollInfo ? scrollInfo.isRev : false;
  let cls = getVal('char-class');
  let lvl = getNum('char-level');
  let intVal = getEffectiveStat('int');

  if (combatState.active && combatState.movementRemaining < combatState.movementTotal) {
    await showDialog('ACCION BLOQUEADA', 'En combate OSE no puedes moverte y lanzar un pergamino en el mismo asalto.');
    return;
  }

  let isDivine = false;
  let isArcane = false;

  if (sD) {
    for (let l in window.SPELLS_DB.clerigo) {
      if (window.SPELLS_DB.clerigo[l].some(x => x.n === sD.n)) isDivine = true;
    }
    for (let l in window.SPELLS_DB.mago) {
      if (window.SPELLS_DB.mago[l].some(x => x.n === sD.n)) isArcane = true;
    }
  }

  let isProtectionScroll = /protecci[oó]n/i.test(rawName) && !isDivine && !isArcane;

  // 1. Validaciones estrictas de clase e inteligencia (SRD OSE)
  if (isProtectionScroll) {
    if (intVal < 6) {
      await showDialog('ANALFABETO', 'Tu Inteligencia es menor a 6. Tu personaje es analfabeto y no puede leer pergaminos.');
      return;
    }
  } else if (isDivine) {
    if (cls !== 'clerigo') {
      await showDialog('RESTRICCIÓN DE CLASE', 'Este es un pergamino de <b>Magia Divina</b>. Tu clase no puede leer ni lanzar este tipo de magia.');
      return;
    }
  } else if (isArcane) {
    if (cls === 'ladron') {
      if (lvl < 10) {
        await showDialog('NIVEL INSUFICIENTE', 'Los ladrones solo pueden comprender y lanzar pergaminos arcanos a partir de <b>Nivel 10</b>.');
        return;
      }
    } else if (cls !== 'mago' && cls !== 'elfo') {
      await showDialog('RESTRICCIÓN DE CLASE', 'Este es un pergamino de <b>Magia Arcana</b>. Tu clase no puede leer ni lanzar este tipo de magia.');
      return;
    }
  }

  // 2. Confirmación previa de lectura y consumo
  let spellDisplayName = scrollInfo ? scrollInfo.displayName : rawName;
  let confirmCast = await showDialog('LANZAR PERGAMINO', `¿Deseas leer y lanzar <b>${spellDisplayName}</b>?<br><br>El texto se desvanecerá y se consumirá 1 unidad del inventario.`, true);
  if (!confirmCast) return;

  // 3. Consumo irrevocable del pergamino
  deductProportionalItem(rawName.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim(), 1);

  if (combatState.active) {
    consumeCombatAction('Pergamino');
    combatState.movementRemaining = 0;
    updateCombatBudgetUI();
  }

  // 4. Si es un Ladrón (Nv 10+) leyendo magia arcana: tirada visible de 1d100 (10% de fallo)
  if (isArcane && cls === 'ladron' && lvl >= 10) {
    let tens = Math.floor(Math.random() * 10), units = Math.floor(Math.random() * 10);
    let roll100 = (tens === 0 && units === 0) ? 100 : (tens * 10 + units);
    let failed = (roll100 <= 10);

    currentRollTask = {
      type: 'thief_scroll_check',
      titleName: 'CHEQUEO DE PERGAMINO (LADRÓN NV 10+)',
      sourceId: null
    };

    const ctr = document.getElementById('dice-animation-container');
    ctr.innerHTML = generateVectorDie(10, tens, 2) + generateVectorDie(10, units, 2);
    setDisplay('dice-result-overlay', 'flex');
    setDisplay('dice-result-panel', 'none');
    ctr.querySelectorAll('.dice-vector').forEach(v => {
      v.classList.remove('dice-tumbling');
      void v.offsetWidth;
      v.classList.add('dice-tumbling');
    });

    await new Promise(res => {
      setTimeout(() => {
        setText('result-title', 'CHEQUEO DE PERGAMINO (LADRÓN)');
        document.getElementById('result-breakdown').innerHTML = `Tirada de porcentaje: <b>${roll100}%</b> (Falla con 1–10%)`;
        document.getElementById('result-final').innerHTML = failed
          ? `<div style="color:#c62828;">¡EL HECHIZO SALE MAL! (${roll100}%)</div>`
          : `<div style="color:#2e7d32;">¡LECTURA EXITOSA! (${roll100}%)</div>`;
        setDisplay('dice-result-panel', 'flex');
        res();
      }, 1100);
    });

    if (failed) {
      await showDialog('¡FALLO DE PERGAMINO!', `Has sacado un <b>${roll100}%</b> (&le; 10%).<br><br>El pergamino se ha consumido y el hechizo sale mal (el Árbitro determina el efecto perjudicial o rebote).`);
      return;
    }
  }

  // 5. Ejecución del conjuro tras superar el chequeo
  if (sD) {
    let dummyRow = document.createElement('div');
    dummyRow.setAttribute('data-dbname', sD.n);
    dummyRow.setAttribute('data-rev', isRev ? 'true' : 'false');
    initSpellCast({ closest: () => dummyRow }, true);
  } else {
    await showDialog('PERGAMINO LANZADO', `Has lanzado el pergamino: <b>${rawName}</b>.`);
  }
}

function onEquipmentNameChange(input) {
  let row = input.closest('.item-row');
  if (row) {
    let prevCb = row.querySelector('.item-equip-cb');
    let isEq = prevCb ? prevCb.checked : true;
    renderItemRowControls(row, input.value, isEq);
  }
  updateInventoryDerived();
}

function addEquipmentRow(n = '', w = 0, dS = true, isEquipped = true) {
  const l = document.getElementById('equipment-items-list');
  if (!l) return;
  let r = document.createElement('div');
  r.className = 'item-row';
  r.style.display = 'flex';
  r.style.alignItems = 'center';
  r.style.gap = '5px';
  
  r.innerHTML = `
    <div class="item-control-slot flex align-center gap-2" style="flex-shrink:0;"></div>
    <input type="text" value="${n}" oninput="onEquipmentNameChange(this)" style="flex:1;">
    <input type="number" value="${w}" min="0" oninput="updateInventoryDerived()" style="width:55px; text-align:center;">
    <button type="button" class="btn-action clickable btn-small" style="padding:2px 6px; font-size:0.68rem; background:#856404; color:#fff;" title="Dejar caer al suelo, a tus pies (lo verán y podrán recogerlo los demás)" onclick="dropEquipmentRow(this)">Soltar</button>
    <button type="button" class="btn-delete" onclick="this.parentElement.remove(); updateInventoryDerived();">✕</button>
  `;
  
  renderItemRowControls(r, n, isEquipped);
  l.appendChild(r);
  updateInventoryDerived();
  if (dS) autoSave();
}

function updateLightSourceVisibility() {
  if (trackerSettings.mode === 'disabled') {
    trackerData.torchActive = false;
    trackerData.lanternActive = false;
  }
  document.querySelectorAll('#equipment-items-list .item-row').forEach(row => {
    let textInput = row.querySelector('input[type="text"]');
    let equipCb = row.querySelector('.item-equip-cb');
    if (textInput) {
      renderItemRowControls(row, textInput.value, equipCb ? equipCb.checked : true);
    }
  });
}

let thrownWeapons = {};

// ====== GESTIÓN DE ARMAS ARROJADAS ======
function updateThrownRecoveryUI() {
  const banner = document.getElementById('thrown-recovery-banner');
  const list = document.getElementById('thrown-items-list');
  if (!banner || !list) return;

  list.innerHTML = '';
  let totalThrown = 0;

  for (let k in thrownWeapons) {
    let count = thrownWeapons[k];
    if (count > 0) {
      totalThrown += count;
      let name = k.charAt(0).toUpperCase() + k.slice(1);

      let row = document.createElement('div');
      row.className = 'flex justify-between align-center';
      row.style.background = '#fff';
      row.style.padding = '4px 6px';
      row.style.border = '1px solid #e0d090';
      row.style.borderRadius = '2px';

      row.innerHTML = `
        <span style="font-weight:bold; font-size:0.85rem;">${name} (x${count})</span>
        <div class="flex gap-5">
          <button type="button" class="btn-action clickable" style="font-size:0.75rem; padding:2px 6px; background:#856404; color:#fff;" onclick="recoverSingleThrownWeapon('${k}')">Recoger</button>
          <button type="button" class="btn-action clickable btn-danger" style="font-size:0.75rem; padding:2px 6px;" onclick="discardSingleThrownWeapon('${k}')">Descartar</button>
        </div>
      `;
      list.appendChild(row);
    }
  }

  banner.style.display = totalThrown > 0 ? 'flex' : 'none';
}

function deductItemFromInventory(keyword, qty = 1) {
  deductProportionalItem(keyword, qty);
}

async function recoverSingleThrownWeapon(wKey) {
  if (thrownWeapons[wKey] && thrownWeapons[wKey] > 0) {
    thrownWeapons[wKey]--;
    if (thrownWeapons[wKey] === 0) delete thrownWeapons[wKey];
    updateThrownRecoveryUI();
    updateWeapons();
    autoSave();
    let name = wKey.charAt(0).toUpperCase() + wKey.slice(1);
    await showDialog('ARMA RECUPERADA', `Has recogido 1 ${name}.`);
  }
}

async function discardSingleThrownWeapon(wKey) {
  let name = wKey.charAt(0).toUpperCase() + wKey.slice(1);
  const confirm = await showDialog('DESCARTAR ARMA', `¿Descartar y perder 1 ${name} definitivamente del inventario?`, true);
  if (!confirm) return;

  if (thrownWeapons[wKey] && thrownWeapons[wKey] > 0) {
    thrownWeapons[wKey]--;
    if (thrownWeapons[wKey] === 0) delete thrownWeapons[wKey];
    deductItemFromInventory(wKey, 1);
    updateThrownRecoveryUI();
    autoSave();
    await showDialog('ARMA DESCARTADA', `Has descartado 1 ${name}. Se ha eliminado de tu inventario.`);
  }
}

async function recoverAllThrownWeapons() {
  let count = 0;
  for (let k in thrownWeapons) count += thrownWeapons[k];
  if (count === 0) return;

  thrownWeapons = {};
  updateThrownRecoveryUI();
  updateWeapons();
  autoSave();
  await showDialog('ARMAS RECUPERADAS', 'Has recogido del suelo todas las armas arrojadas.');
}

async function discardAllThrownWeapons() {
  let count = 0;
  for (let k in thrownWeapons) count += thrownWeapons[k];
  if (count === 0) return;

  const confirm = await showDialog('DESCARTAR TODO', '¿Descartar y perder todas las armas arrojadas definitivamente del inventario?', true);
  if (!confirm) return;

  for (let k in thrownWeapons) {
    deductItemFromInventory(k, thrownWeapons[k]);
  }
  thrownWeapons = {};
  updateThrownRecoveryUI();
  autoSave();
  await showDialog('ARMAS DESCARTADAS', 'Todas las armas arrojadas han sido descartadas y eliminadas del inventario.');
}


async function dropEquipmentRow(btn) {
  const row = btn.closest('.item-row');
  if (!row) return;
  const nameInput = row.querySelector('input[type="text"]');
  const weightInput = row.querySelector('input[type="number"]');
  const name = nameInput ? nameInput.value.trim() : '';
  const weight = weightInput ? parseInt(weightInput.value) || 0 : 0;
  if (!name) { row.remove(); updateInventoryDerived(); return; }

  const confirm = await showDialog('SOLTAR OBJETO', `¿Dejar caer <b>${name}</b> al suelo? Cualquiera que esté cerca podrá verlo y recogerlo.`, true);
  if (!confirm) return;

  row.remove();
  updateInventoryDerived();
  autoSave();

  if (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.dropItemToGround) {
    PlayerNetwork.dropItemToGround(name, weight);
  }
}

function deductItemFromInventory(keyword, qty = 1) {
  deductProportionalItem(keyword, qty);
}

function getItemUnitWeight(keyword) {
  let rows = Array.from(document.querySelectorAll('#equipment-items-list .item-row'));
  for (let r of rows) {
    let nameInput = r.querySelector('input[type="text"]');
    let weightInput = r.querySelector('input[type="number"]');
    if (!nameInput || !weightInput) continue;
    let val = nameInput.value.trim();
    let valLower = val.toLowerCase();
    if (keyword === 'flecha' && valLower.includes('plata')) continue;
    if (valLower.includes(keyword.toLowerCase())) {
      let qtyMatch = val.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
      let curQty = qtyMatch ? (parseInt(qtyMatch[1] || qtyMatch[2]) || 1) : 1;
      let curWeight = parseInt(weightInput.value) || 0;
      return curQty > 0 ? Math.round(curWeight / curQty) : curWeight;
    }
  }
  return 0;
}

// ====== ESTADOS FIJOS Y CARACTERÍSTICAS ======
async function checkLevelAccess() {
  const isFixed = (getVal('stats-fixed') === 'true');
  if (!isFixed) {
    await showDialog('AVISO', 'Debes fijar primero tus características (botón ACEPTAR) antes de poder modificar tu nivel.');
  }
}

function applyStatsFixedState() {
  const isFixed = (getVal('stats-fixed') === 'true');
  const actionContainer = document.getElementById('stats-action-container');
  if (actionContainer) {
    actionContainer.style.display = isFixed ? 'none' : 'flex';
  }
  const statIds = ['stat-fue', 'stat-int', 'stat-sab', 'stat-des', 'stat-con', 'stat-car'];
  statIds.forEach(id => {
    const el = document.getElementById(id);
    if (el) el.readOnly = isFixed;
  });
  const classSelect = document.getElementById('char-class');
  if (classSelect) {
    classSelect.disabled = isFixed;
  }
  const alignSelect = document.getElementById('char-align');
  if (alignSelect) {
    alignSelect.disabled = false;
  }
  const levelSelect = document.getElementById('char-level');
  if (levelSelect) {
    levelSelect.disabled = !isFixed;
  }
  const levelLockOverlay = document.getElementById('level-lock-overlay');
  if (levelLockOverlay) {
    levelLockOverlay.style.display = isFixed ? 'none' : 'block';
  }

  const intVal = getEffectiveStat('int');
  let maxExtra = intVal >= 18 ? 3 : intVal >= 16 ? 2 : intVal >= 13 ? 1 : 0;
  const btnChooseLang = document.getElementById('btn-choose-languages');
  if (btnChooseLang) {
    btnChooseLang.style.display = (!languagesFixed && maxExtra > 0 && isFixed) ? 'inline-flex' : 'none';
  }
  
  const charLangText = document.getElementById('char-languages');
  if (charLangText) charLangText.readOnly = languagesFixed;

  updateStatColorsDirectSheet();

  if (isFixed) {
    clearWizardStatBonusChips();
    clearDirectStatBonusChips();
  } else {
    updateStatBonusChipsWizard();
    updateStatBonusChipsDirectSheet();
  }
}

async function acceptStats() {
  const f = getNum('stat-fue'), i = getNum('stat-int'), s = getNum('stat-sab'),
        d = getNum('stat-des'), c = getNum('stat-con'), ch = getNum('stat-car');

  if ([f, i, s, d, c, ch].some(v => v < 3 || v > 18)) {
    await showDialog('AVISO', 'Todas las características deben tener un valor entre 3 y 18 antes de ser aceptadas.');
    return;
  }

  const cls = getVal('char-class');
  if (cls === 'enano' && c < 9) {
    await showDialog('REQUISITO NO CUMPLIDO', 'La clase Enano requiere un mínimo de 9 en Constitución (Req. CON ≥ 9).');
    return;
  }
  if (cls === 'elfo' && i < 9) {
    await showDialog('REQUISITO NO CUMPLIDO', 'La clase Elfo requiere un mínimo de 9 en Inteligencia (Req. INT ≥ 9).');
    return;
  }
  if (cls === 'mediano' && (c < 9 || d < 9)) {
    await showDialog('REQUISITO NO CUMPLIDO', 'La clase Mediano requiere un mínimo de 9 en Constitución y 9 en Destreza (Req. CON ≥ 9 y DES ≥ 9).');
    return;
  }

  const confirm = await showDialog('FIJAR CARACTERÍSTICAS', '¿Deseas fijar las características y la clase definitivamente?\nUna vez aceptadas quedarán bloqueadas.', true);
  if (!confirm) return;

  setVal('stats-fixed', 'true');
  applyStatsFixedState();
  updateLiteracyAndLanguages();
  autoSave();
  await showDialog('CARACTERÍSTICAS FIJADAS', 'Las características y la clase han quedado fijadas correctamente en la ficha.');
}

function randomizeStats() {
  if (getVal('stats-fixed') === 'true') return;
  let r = () => (Math.floor(Math.random() * 6) + 1) + (Math.floor(Math.random() * 6) + 1) + (Math.floor(Math.random() * 6) + 1);
  setVal('stat-fue', r()); setVal('stat-int', r()); setVal('stat-sab', r()); setVal('stat-des', r()); setVal('stat-con', r()); setVal('stat-car', r());
  runAutoCalculations(false);
  updateStatColorsDirectSheet();
  updateStatBonusChipsDirectSheet();
  autoSave();
}

// ====== TIENDA Y ORO ======
async function rollInitialGold() {
  const flag = document.getElementById('initial-gold-rolled');
  if (flag && flag.value === 'true') {
    await showDialog('AVISO', 'Ya has tirado el oro inicial para este personaje.\n¡No puedes hacerlo dos veces!');
    return;
  }

  const confirm = await showDialog('ORO INICIAL', '¿Tirar 3d6 x 10 para tu oro inicial?\nEsto reemplazará tu valor actual de Oro (mo).', true);
  if (!confirm) return;

  let d1 = Math.floor(Math.random() * 6) + 1, d2 = Math.floor(Math.random() * 6) + 1, d3 = Math.floor(Math.random() * 6) + 1;
  let total = (d1 + d2 + d3) * 10;

  setVal('coin-mo', total);
  if (flag) flag.value = 'true';

  const btn = document.getElementById('btn-initial-gold');
  if (btn) btn.style.display = 'none';

  calculateEncumbrance();
  autoSave();
  await showDialog('ORO INICIAL', `Tirada (3d6): ${d1} + ${d2} + ${d3} = ${d1 + d2 + d3}\n\nOro inicial: ${total} mo.`);
}

function openShop() {
  const container = document.getElementById('shop-list');
  container.innerHTML = '';
  OSE_SHOP_DB.forEach(cat => {
    let details = document.createElement('details');
    details.style.marginBottom = "6px";
    details.innerHTML = `<summary style="cursor:pointer; padding:6px 10px; background:#000; color:#fff; font-family:var(--font-heading); font-size:1.1rem; border-radius:2px; letter-spacing:0.5px; outline:none;">${cat.cat}</summary><div class="cat-items" style="padding-top:4px;"></div>`;

    let catContainer = details.querySelector('.cat-items');
    cat.i.forEach(item => {
      let div = document.createElement('div');
      div.className = 'modal-spell-item';
      div.style.marginBottom = "4px";
      div.innerHTML = `
        <div style="flex:1;">
          <span style="font-weight:bold; font-family:var(--font-heading); font-size:1.05rem;">${item.n}</span><br>
          <span style="font-size:0.8rem; font-style:italic; color:#444;" class="shop-weight-lbl">Peso: ${item.w} mo${item.d ? ` | <b>${item.d}</b>` : ''}</span>
        </div>
        <div style="font-weight:bold; font-size:1.1rem; text-align:right; font-family:var(--font-heading);">${item.p} mo</div>
      `;
      div.onclick = () => buyItem(item.n, item.p, item.w);
      catContainer.appendChild(div);
    });
    container.appendChild(details);
  });
  document.getElementById('shop-modal').style.display = 'flex';
}

function closeShop() { document.getElementById('shop-modal').style.display = 'none'; }

async function buyItem(name, price, weight) {
  let currentMo = getNum('coin-mo');
  if (currentMo >= price) {
    setVal('coin-mo', currentMo - price);
    addEquipmentRow(name, weight, true, true);
    closeShop();
    await showDialog('COMPRA REALIZADA', `Compraste ${name} por ${price} mo.`);
  } else {
    if (await showDialog('FONDOS INSUFICIENTES', `Cuesta ${price} mo, pero solo tienes ${currentMo} mo.\n\n¿Comprar y quedar en negativo?`, true)) {
      setVal('coin-mo', currentMo - price);
      addEquipmentRow(name, weight, true, true);
      closeShop();
    }
  }
}

// ====== EXPERIENCIA Y PUNTOS DE GOLPE ======
function getXPBonus() {
  const cls = getVal('char-class'),
        str = getEffectiveStat('fue'),
        int = getEffectiveStat('int'),
        wis = getEffectiveStat('sab'),
        dex = getEffectiveStat('des');

  let prime = 0;
  if (cls === 'guerrero' || cls === 'enano') prime = str;
  else if (cls === 'mago') prime = int;
  else if (cls === 'clerigo') prime = wis;
  else if (cls === 'ladron') prime = dex;

  let bonus = 0;
  if (['guerrero', 'enano', 'mago', 'clerigo', 'ladron'].includes(cls)) {
    if (prime >= 16) bonus = 10; else if (prime >= 13) bonus = 5; else if (prime >= 9) bonus = 0; else if (prime >= 6) bonus = -10; else if (prime > 0) bonus = -20;
  } else if (cls === 'elfo') {
    if (str >= 13 && int >= 16) bonus = 10; else if (str >= 13 && int >= 13) bonus = 5;
  } else if (cls === 'mediano') {
    if (str >= 13 && dex >= 16) bonus = 10; else if (str >= 13 && dex >= 13) bonus = 5;
  }

  return bonus + (getPassiveAccessoryBonuses().xpPercent || 0);
}

function applySessionXP() {
  let baseXP = getNum('xp-session');
  if (baseXP <= 0) return false;
  let finalXP = Math.floor(baseXP * (1 + getXPBonus() / 100));
  setVal('char-xp', getNum('char-xp') + finalXP);
  setVal('xp-session', "");
  return finalXP;
}

async function manualApplySessionXP() {
  let applied = applySessionXP();
  if (applied !== false) {
    await showDialog('EXPERIENCIA', `Cobrados ${applied} PX (inc. bonus).`);
    await checkAutoLevel();
    autoSave();
  } else {
    await showDialog('AVISO', "No hay PX para cobrar.");
  }
}

async function validateXP() {
  let val = getNum('char-xp');
  if (val < 0) setVal('char-xp', 0);
  await checkAutoLevel();
}

function validateHP() {
  let maxHp = getNum('hp-max'), currentHp = getNum('hp-current');
  if (currentHp > maxHp) currentHp = maxHp;
  if (currentHp < 0) currentHp = 0;
  setVal('hp-current', currentHp);
}

async function checkDeath() {
  let currentHp = getNum('hp-current'), maxHp = getNum('hp-max');
  if (currentHp === 0 && maxHp > 0) {
    await showDialog('PERSONAJE DERROTADO', 'Tus Puntos de Golpe han llegado a 0.<br>¡Tu personaje ha muerto!');
  }
}

async function alterHP(delta) {
  let prev = getNum('hp-current');
  let m = getNum('hp-max');
  let cur = prev + delta;
  let finalHp = cur > m ? m : (cur < 0 ? 0 : cur);
  setVal('hp-current', finalHp);
  autoSave();
  if (finalHp === 0 && prev > 0 && m > 0) await checkDeath();
}

function healFull() {
  setVal('hp-current', getNum('hp-max'));
  autoSave();
}

async function restHeal() {
  if (isTableConnected()) {
    const ok = await showDialog('DESCANSO LARGO', `Tu personaje dormira (8h)?`, true);
    if (ok) PlayerNetwork.declareSleep(8);
    return;
  }

  let heal = Math.floor(Math.random() * 3) + 1;
  alterHP(heal);

  let clock = document.getElementById('time-clock');
  let day = document.getElementById('time-day');
  let timeStr = "";
  if (clock && day) {
    let [hh, mm] = clock.value.split(':').map(Number);
    let totalMins = hh * 60 + mm + 480;
    let newDays = Math.floor(totalMins / (24 * 60));
    totalMins = totalMins % (24 * 60);
    if (newDays > 0) day.value = parseInt(day.value) + newDays;
    clock.value = String(Math.floor(totalMins / 60)).padStart(2, '0') + ':' + String(totalMins % 60).padStart(2, '0');
    
    trackerData.fatigue = 0;
    trackerData.encounter = 0;
    if (trackerData.torchActive) {
      trackerData.torchTurns = 0;
      trackerData.torchActive = false;
    }
    if (trackerData.lanternActive) {
      trackerData.lanternTurns = Math.max(0, trackerData.lanternTurns - 48);
      if (trackerData.lanternTurns === 0) trackerData.lanternActive = false;
    }
    updateTimeUI();
    runAutoCalculations(false);
    timeStr = "\n\nHan pasado 8 horas (Descanso Largo).";
  }

  const cls = getVal('char-class');
  const hasSpells = ['clerigo', 'elfo', 'mago'].includes(cls);

  if (hasSpells) document.querySelectorAll('.spell-row input[type="checkbox"]').forEach(cb => cb.checked = false);
  activeEffects = [];
  updateActiveEffectsUI();
  calculateArmorClass();
  autoSave();

  let spellMsg = hasSpells ? " y conjuros restaurados" : "";
  let sessionXP = getNum('xp-session');
  if (sessionXP > 0) {
    if (await showDialog('DESCANSO LARGO', `Curaste ${heal} PG${spellMsg}.${timeStr}\n\nTienes ${sessionXP} PX pendientes.\n¿Cobrar?`, true)) {
      let applied = applySessionXP();
      if (applied !== false) { await showDialog('EXP', `Cobrados ${applied} PX.`); await checkAutoLevel(); autoSave(); }
    }
  } else {
  await showDialog('DESCANSO LARGO', `Curaste ${heal} PG${spellMsg}.${timeStr}`);
}
}

async function rollHP() {
  const flag = document.getElementById('initial-hp-rolled');
  if (flag && flag.value === 'true') {
    await showDialog('AVISO', 'Ya has tirado los Dados de Golpe para este personaje.\n¡No puedes hacerlo dos veces!');
    return;
  }

  const confirm = await showDialog('PUNTOS DE GOLPE', '¿Tirar Dados de Golpe (DG) iniciales?\nEsto calculará tus PG según tu clase, nivel y bono de CON.', true);
  if (!confirm) return;

  const cls = getVal('char-class'), lvl = getNum('char-level'), hd = OSE.gHD(cls), modCon = OSE.gM(getEffectiveStat('con'));
  let chips = [];
  hpHistory = {};

  let r1 = Math.max(1, (Math.floor(Math.random() * hd) + 1) + modCon);
  hpHistory[1] = r1;
  let total = r1;
  chips.push(`<span class="trait-badge" style="background:#000; font-size:0.85rem;">Nv 1 (1d${hd}${OSE.fS(modCon)}): <b>${r1} PG</b></span>`);

  for (let i = 2; i <= Math.min(lvl, 9); i++) {
    let r = Math.max(1, (Math.floor(Math.random() * hd) + 1) + modCon);
    hpHistory[i] = r;
    total += r;
    chips.push(`<span class="trait-badge" style="background:#444; font-size:0.85rem;">Nv ${i}: <b>${r} PG</b></span>`);
  }
  if (lvl > 9) {
    let flat = (['guerrero', 'enano'].includes(cls) ? 2 : 1);
    for (let i = 10; i <= lvl; i++) {
      hpHistory[i] = flat;
      total += flat;
    }
    let extra = (lvl - 9) * flat;
    chips.push(`<span class="trait-badge" style="background:#555; font-size:0.85rem;">Niveles 10-${lvl}: <b>+${extra} PG</b></span>`);
  }

  baseRolledHP = total;
  if (flag) flag.value = 'true';

  const btn = document.getElementById('btn-roll-hp');
  if (btn) btn.style.display = 'none';

  runAutoCalculations(false);
  setVal('hp-current', getNum('hp-max'));
  autoSave();
  let content = `
    <div style="max-height:100px; overflow-y:auto; display:flex; flex-wrap:wrap; justify-content:center; gap:5px; margin-bottom:10px; padding:4px; border:1px solid #ccc; background:#fafafa;">
      ${chips.join('')}
    </div>
    <div style="font-family:var(--font-heading); font-size:1.3rem; font-weight:bold;">PG MÁXIMOS: ${getNum('hp-max')}</div>
  `;
  await showDialog('PUNTOS DE GOLPE', content);
}

// ====== GESTIÓN DINÁMICA DE SUBIDA/BAJADA DE NIVEL ======
async function onLevelDropdownChange() {
  const sel = document.getElementById('char-level');
  if (!sel) return;

  const currentLevel = parseInt(sel.value) || 1;
  const prevLevel = parseInt(sel.getAttribute('data-prev-level')) || currentLevel;

  if (currentLevel === prevLevel) {
    runAutoCalculations(false);
    return;
  }

  const cls = getVal('char-class');
  const hd = OSE.gHD(cls);
  const modCon = OSE.gM(getEffectiveStat('con'));

  if (currentLevel > prevLevel) {
    let totalGained = 0;
    let breakdownChips = [];

    for (let l = prevLevel + 1; l <= currentLevel; l++) {
      let gain = 0;
      if (l <= 9) {
        gain = Math.max(1, (Math.floor(Math.random() * hd) + 1) + modCon);
        breakdownChips.push(`<span class="trait-badge" style="background:#000; font-size:0.85rem;">Nv ${l} (1d${hd}${OSE.fS(modCon)}): <b>+${gain} PG</b></span>`);
      } else {
        let flat = ['guerrero', 'enano'].includes(cls) ? 2 : 1;
        gain = flat;
        breakdownChips.push(`<span class="trait-badge" style="background:#444; font-size:0.85rem;">Nv ${l}: <b>+${flat} PG</b></span>`);
      }
      hpHistory[l] = gain;
      totalGained += gain;
    }

    baseRolledHP += totalGained;
    sel.setAttribute('data-prev-level', currentLevel);
    runAutoCalculations(false);
    setVal('hp-current', getNum('hp-max'));
    autoSave();

    await showDialog('SUBIDA DE NIVEL', `
      <div style="margin-bottom:8px;">Has subido del <b>Nivel ${prevLevel}</b> al <b>Nivel ${currentLevel}</b>.</div>
      <div style="max-height:100px; overflow-y:auto; display:flex; flex-wrap:wrap; justify-content:center; gap:5px; margin-bottom:10px; padding:4px; border:1px solid #ccc; background:#fafafa;">
        ${breakdownChips.join('')}
      </div>
      <div style="font-family:var(--font-heading); font-size:1.2rem; font-weight:bold;">PG Ganados: +${totalGained} (Total Máx: ${getNum('hp-max')})</div>
    `);
  } else if (currentLevel < prevLevel) {
    let totalLost = 0;
    let breakdownChips = [];

    for (let l = prevLevel; l > currentLevel; l--) {
      let lost = 0;
      if (hpHistory[l] !== undefined && hpHistory[l] > 0) {
        lost = hpHistory[l];
      } else {
        lost = l <= 9 ? Math.max(1, Math.round(hd / 2) + modCon) : (['guerrero', 'enano'].includes(cls) ? 2 : 1);
      }
      breakdownChips.push(`<span class="trait-badge" style="background:#880000; font-size:0.85rem;">Nv ${l}: <b>-${lost} PG</b></span>`);
      totalLost += lost;
      delete hpHistory[l];
    }

    baseRolledHP = Math.max(1, baseRolledHP - totalLost);
    sel.setAttribute('data-prev-level', currentLevel);
    runAutoCalculations(false);
    setVal('hp-current', getNum('hp-max'));
    autoSave();

    await showDialog('BAJADA DE NIVEL', `
      <div style="margin-bottom:8px;">Has bajado del <b>Nivel ${prevLevel}</b> al <b>Nivel ${currentLevel}</b>.</div>
      <div style="max-height:100px; overflow-y:auto; display:flex; flex-wrap:wrap; justify-content:center; gap:5px; margin-bottom:10px; padding:4px; border:1px solid #ccc; background:#fafafa;">
        ${breakdownChips.join('')}
      </div>
      <div style="font-family:var(--font-heading); font-size:1.2rem; font-weight:bold;">PG Reducidos: -${totalLost} (Total Máx: ${getNum('hp-max')})</div>
    `);
  }
}

async function checkAutoLevel() {
  const cls = getVal('char-class'), maxLvl = MAX_LEVELS[cls] || 14;
  while (getNum('char-level') < maxLvl && getNum('char-xp') >= OSE.xp[cls][getNum('char-level')]) {
    await levelUp();
  }
}

async function levelUp() {
  const cls = getVal('char-class'), maxLvl = MAX_LEVELS[cls] || 14;
  let cL = getNum('char-level');
  if (cL >= maxLvl) {
    await showDialog('AVISO', "Nivel máximo alcanzado.");
    return;
  }
  setVal('char-level', cL + 1);
  await onLevelDropdownChange();
}

// Último bono de escudo detectado en el inventario (independiente de si el jugador
// lo lleva empuñado ahora mismo, eso lo dice check-shield). Se usa para poder
// decírselo al DM (ver PLAYER_UPDATE en multiplayer.js) y que la Retirada pueda
// ignorarlo, tal como pide el SRD ("el oponente... ignora cualquier bonificador de
// CA por escudo" al atacar a alguien que se retira).
let lastDetectedShieldBonus = 0;

function calculateArmorClass() {
  const cls = getVal('char-class');
  const modDes = OSE.gM(getEffectiveStat('des'));
  const isAsc = (getVal('ac-system') === 'asc');
  const armorSelect = document.getElementById('select-armor');
  const shieldCheck = document.getElementById('check-shield');
  const currentArmorVal = armorSelect ? armorSelect.value : "none";

  let hasShieldSpell = activeEffects.some(e => e.name === 'Escudo');
  let buffAC = getActiveEffectAcBonus();
  let accBonuses = getPassiveAccessoryBonuses();

  let invItems = [];
  document.querySelectorAll('#equipment-items-list .item-row input[type="text"]').forEach(input => {
    let val = input.value.trim();
    if (val) invItems.push(val);
  });

  let detectedArmors = [];
  let highestShieldBonus = 0;

  invItems.forEach(itemStr => {
    let lower = itemStr.toLowerCase();
    if (isMagicAccessory(itemStr) || isLightSourceItem(itemStr) || isScrollItem(itemStr)) return;

    let bMatch = itemStr.match(/(?:^|\s)([\+\-]\d+)(?:\s|$|\()/);
    let magicMod = bMatch ? parseInt(bMatch[1]) : 0;

    let caMatch = itemStr.match(/\bCA\s*(\d+)/i) || itemStr.match(/\((\d+)\)/);
    let explicitCA = caMatch ? parseInt(caMatch[1]) : null;

    if (/escudo|rodela|broquel|paves|tarja/i.test(lower)) {
      let sVal = 1 + magicMod;
      if (sVal > highestShieldBonus) highestShieldBonus = sVal;
    }

    let isArmor = /armadura|cota|cuero|malla|placas|coraza|loriga|escamas|anillas|hueso|drag[oó]n|piel|acolchada|completa|peto|camisote/i.test(lower) && !/escudo|rodela|broquel|paves|tarja/i.test(lower);

    if (isArmor) {
      let baseAsc = 12, baseDesc = 7;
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

      let cleanName = itemStr.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
      detectedArmors.push({
        id: `arm_${detectedArmors.length}_${cleanName.replace(/\s+/g, '_')}`,
        name: cleanName,
        baseAsc: baseAsc,
        baseDesc: baseDesc,
        isLeather: /cuero|piel|acolchada/i.test(lower)
      });
    }
  });

  let opts = `<option value="none" data-asc="${isAsc ? 10 : 9}" data-desc="${isAsc ? 10 : 9}">Ninguna (CA ${isAsc ? 10 : 9})</option>`;
  detectedArmors.forEach(arm => {
    let caDisplay = isAsc ? arm.baseAsc : arm.baseDesc;
    opts += `<option value="${arm.id}" data-asc="${arm.baseAsc}" data-desc="${arm.baseDesc}">${arm.name} (CA ${caDisplay})</option>`;
  });

  armorSelect.innerHTML = opts;
  let hasShield = (highestShieldBonus > 0);
  lastDetectedShieldBonus = highestShieldBonus;
  setText('label-shield-bonus', isAsc ? `ESCUDO (+${highestShieldBonus || 1}):` : `ESCUDO (-${highestShieldBonus || 1}):`);

  if (Array.from(armorSelect.options).some(o => o.value === currentArmorVal)) {
    armorSelect.value = currentArmorVal;
  } else {
    armorSelect.value = (detectedArmors.length > 0) ? detectedArmors[0].id : "none";
  }

  if (!hasShield) {
    shieldCheck.checked = false;
    shieldCheck.disabled = true;
  } else {
    shieldCheck.disabled = false;
  }

  if (cls === 'mago') {
    armorSelect.value = "none";
    armorSelect.disabled = true;
    shieldCheck.checked = false;
    shieldCheck.disabled = true;
  } else if (cls === 'ladron') {
    let leatherOpt = detectedArmors.find(a => a.isLeather);
    armorSelect.value = leatherOpt ? leatherOpt.id : "none";
    armorSelect.disabled = !leatherOpt;
    shieldCheck.checked = false;
    shieldCheck.disabled = true;
  } else {
    armorSelect.disabled = false;
  }

  let selectedOpt = armorSelect.options[armorSelect.selectedIndex] || armorSelect.options[0];
  let baseCA = isAsc ? (parseInt(selectedOpt.getAttribute('data-asc')) || 10) : (parseInt(selectedOpt.getAttribute('data-desc')) || 9);

  if (selectedOpt.value === "none" && accBonuses.fixedAC !== null) {
    baseCA = isAsc ? (accBonuses.fixedAC <= 9 ? 19 - accBonuses.fixedAC : accBonuses.fixedAC) : (accBonuses.fixedAC > 9 ? 19 - accBonuses.fixedAC : accBonuses.fixedAC);
  }

  let shieldApplied = shieldCheck.checked ? highestShieldBonus : 0;
  let totalBonusAC = buffAC + accBonuses.ac;
  let finalAC = isAsc ? (baseCA + shieldApplied + modDes + totalBonusAC) : (baseCA - shieldApplied - modDes - totalBonusAC);

  if (hasShieldSpell) finalAC = isAsc ? Math.max(finalAC, 15) : Math.min(finalAC, 4);

  setVal('combat-ac', finalAC);
  setVal('combat-ac-unarmored', isAsc ? (10 + modDes + totalBonusAC) : (9 - modDes - totalBonusAC));
}

function updateWeapons() {
  let inv = [];
  document.querySelectorAll('#equipment-items-list .item-row input[type="text"]').forEach(i => {
    let v = i.value.trim();
    if (v && !isMagicAccessory(v) && !isLightSourceItem(v) && !isScrollItem(v)) inv.push(v);
  });

  let meleeOpts = [{ t: 'Desarmado (1d2)', dmg: '1d2', bonus: 0, extraDmg: 0 }];
  let missOpts = [];

  inv.forEach(rawInput => {
    let qtyMatch = rawInput.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
    let rawName = rawInput.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
    let lower = rawName.toLowerCase();

    let dmgFormula = null;
    let bonus = 0;
    let extraDmg = 0;

    let bMatch = rawName.match(/(?:^|\s)([\+\-]\d+)(?:\s|$|\()/);
    if (bMatch) bonus = parseInt(bMatch[1]);

    let atkMatch = rawName.match(/([\+\-]\d+)\s*(?:al?\s+)?\b(atq|ataque|impactar|ba)\b/i) || rawName.match(/\b(atq|ataque|impactar|ba)\b\s*[:\s]*([\+\-]\d+)/i);
    if (atkMatch) bonus = parseInt(atkMatch[1]) || parseInt(atkMatch[2]);

    let dmgMatch = rawName.match(/([\+\-]\d+)\s*(?:al?\s+)?\b(da[nñ]o|dmg)\b/i) || rawName.match(/\b(da[nñ]o|dmg)\b\s*[:\s]*([\+\-]\d+)/i);
    if (dmgMatch) extraDmg = parseInt(dmgMatch[1]) || parseInt(dmgMatch[2]);

    let fMatch = rawName.match(/\(([^)]+)\)/);
    if (fMatch) {
      let tempDmg = fMatch[1].replace(/\s/g, '').toLowerCase();
      if (/[\d]+d[\d]+/i.test(tempDmg) || /^[\+\-]?\d+$/.test(tempDmg)) {
        dmgFormula = tempDmg;
      }
    }

    // La munición no es un arma ("Piedras de honda", "Flechas"...): se cuenta aparte.
    if (/\b(flechas?|saetas?|virotes?|piedras?|carcaj|estuche|proyectiles?)\b/.test(lower.normalize('NFD').replace(/[\u0300-\u036f]/g, ''))) return;

    if (!dmgFormula) {
      // Tabla de daño del SRD (Armas y armaduras > Estadísticas de armas de combate).
      // Se compara sin tildes para que "Bastón"/"Baston" o "caballería"/"caballeria" den igual.
      const lowerN = lower.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
      if (/\b(arma(?:s)? de asta|alabardas?|picas?|espadas? (?:a|de) dos manos|mandobles?)\b/.test(lowerN) || /\ba dos manos\b/.test(lowerN)) dmgFormula = '1d10';
      else if (/\b(lanzas? de caballeria|hachas? de mano|espadas? cortas?|mazas?|martillos?|arcos?|ballestas?|lanzas?)\b/.test(lowerN)) dmgFormula = '1d6';
      else if (/\b(hachas? de guerra|hachas? de batalla|espadas?|frascos? de aceite|viales? de agua bendita)\b/.test(lowerN)) dmgFormula = '1d8';
      else if (/\b(dagas?|jabalinas?|hondas?|dardos?|garrotes?|antorchas?|baston(?:es)?)\b/.test(lowerN)) dmgFormula = '1d4';
      else if (/\bhachas?\b/.test(lowerN)) dmgFormula = '1d6';
    }

    if (!dmgFormula) return; 

    let isThrown = /\b(arrojadiz[ao]s?|dagas?|hachas? de mano|lanzas?|jabalinas?)\b/i.test(lower) && !/lanzas? de caballer[ií]a/i.test(lower);
    let isMissileOnly = (/\b(arcos?|ballestas?|hondas?|distancia)\b/i.test(lower) && !isThrown) || /\bjabalinas?\b/i.test(lower);

    let avail = 1;
    let thrownKey = null;

    if (isThrown) {
      thrownKey = rawName;
      let used = thrownWeapons[thrownKey] || 0;
      let countInInv = 0;
      document.querySelectorAll('#equipment-items-list .item-row input[type="text"]').forEach(input => {
        let text = input.value.trim();
        let bVal = text.replace(/\(x\d+\)$|x\s*(\d+)$/i, '').trim();
        if (bVal === rawName) {
          let cQtyMatch = text.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
          countInInv += cQtyMatch ? (parseInt(cQtyMatch[1] || cQtyMatch[2]) || 1) : 1;
        }
      });
      avail = Math.max(0, countInInv - used);
    } else {
      let qtyMatch = rawInput.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
      if(qtyMatch) avail = parseInt(qtyMatch[1] || qtyMatch[2]) || 1;
    }

    let optText = `${rawName}${!fMatch ? ` (${dmgFormula})` : ''}`;

    let reqAmmo = null;
    if (/\barcos?\b/i.test(lower)) reqAmmo = 'flecha';
    else if (/\bballestas?\b/i.test(lower)) reqAmmo = 'virote';
    else if (/\bhondas?\b/i.test(lower)) reqAmmo = 'piedra';

    let ammoCountText = "";
    if (reqAmmo) {
      let ammoCount = getItemCountInInventory(reqAmmo);
      ammoCountText = ` (Mun: ${ammoCount})`;
    }

    if (avail > 0) {
      if (!isMissileOnly) {
        meleeOpts.push({ t: optText + (avail > 1 && isThrown ? ` (Disp: ${avail})` : ''), dmg: dmgFormula, bonus: bonus, extraDmg: extraDmg });
      }
      if (isMissileOnly || isThrown) {
        let dispText = (avail > 1 && isThrown) ? ` (Disp: ${avail})` : '';
        
        missOpts.push({ 
          t: optText + (isThrown ? ' (Arroj.)' : '') + dispText + ammoCountText, 
          dmg: dmgFormula, bonus: bonus, extraDmg: extraDmg, thrown: thrownKey, reqAmmo: reqAmmo 
        });

        if (reqAmmo === 'flecha') {
          let silverCount = getItemCountInInventory('flecha de plata');
          if (silverCount > 0) {
            missOpts.push({ 
              t: optText + ' [Plata]' + dispText + ` (Mun: ${silverCount})`, 
              dmg: dmgFormula, bonus: bonus, extraDmg: extraDmg, thrown: thrownKey, reqAmmo: 'flecha de plata' 
            });
          }
        }
      }
    }
  });

  const updateSel = (id, opts) => {
    let sel = document.getElementById(id);
    if (!sel) return;
    let curText = sel.options[sel.selectedIndex]?.text?.split(' (Disp')[0].split(' (Mun')[0];
    sel.innerHTML = opts.map((o, idx) => `<option value="${idx}" data-dmg="${o.dmg}" data-bonus="${o.bonus}" data-extradmg="${o.extraDmg || 0}" ${o.thrown ? `data-thrown="${o.thrown}"` : ''} ${o.reqAmmo ? `data-reqammo="${o.reqAmmo}"` : ''}>${o.t}</option>`).join('');
    
    let match = Array.from(sel.options).find(o => o.text.startsWith(curText));
    if (match) match.selected = true;
    else if (sel.options.length > 0) sel.selectedIndex = 0;
  };

  updateSel('melee-weapon-select', meleeOpts);
  updateSel('missile-weapon-select', missOpts.length > 0 ? missOpts : [{ t: 'Sin armas a distancia (0)', dmg: '0', bonus: 0, extraDmg: 0 }]);
  updateThrownRecoveryUI();
}

function updateInventoryDerived() {
  calculateEncumbrance();
  calculateArmorClass();
  updateWeapons();
  updateLightSourceVisibility();
  runAutoCalculations(false);
  autoSave();
}

function calculateEncumbrance() {
  let coins = getNum('coin-mp') + getNum('coin-mo') + getNum('coin-me') + getNum('coin-ml') + getNum('coin-mc');
  let w = Math.floor(coins / 10);
  document.querySelectorAll('#equipment-items-list .item-row').forEach(row => {
    const nEl = row.querySelector('input[type="text"]'), wEl = row.querySelector('input[type="number"]');
    if (!wEl) return;
    const nm = nEl ? nEl.value.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '') : '';
    // SRD (carga detallada): "El peso de un arma a distancia incluye el peso de su munición".
    // Flechas, saetas y piedras de honda sueltas no pesan aparte (el carcaj/estuche sí cuenta).
    const looseAmmo = /\b(flechas?|saetas?|virotes?|piedras? de honda|piedras? para honda)\b/.test(nm) && !/carcaj|estuche|caja/.test(nm);
    if (!looseAmmo) w += parseInt(wEl.value) || 0;
  });
  
  let twd = document.getElementById('total-weight-display');
  if (twd) { 
    twd.innerText = `${w} mo`; 
    twd.style.color = w > 1600 ? '#c62828' : 'inherit'; 
  }

  ['bracket-120', 'bracket-90', 'bracket-60', 'bracket-30'].forEach(i => document.getElementById(i).classList.remove('active'));

  if (w <= 400) {
    document.getElementById('bracket-120').classList.add('active'); setVal('mov-overland', "24 mi"); setVal('mov-exploration', "120'"); setVal('mov-encounter', "40'");
  } else if (w <= 600) {
    document.getElementById('bracket-90').classList.add('active'); setVal('mov-overland', "18 mi"); setVal('mov-exploration', "90'"); setVal('mov-encounter', "30'");
  } else if (w <= 800) {
    document.getElementById('bracket-60').classList.add('active'); setVal('mov-overland', "12 mi"); setVal('mov-exploration', "60'"); setVal('mov-encounter', "20'");
  } else if (w <= 1600) {
    document.getElementById('bracket-30').classList.add('active'); setVal('mov-overland', "6 mi"); setVal('mov-exploration', "30'"); setVal('mov-encounter', "10'");
  } else {
    setVal('mov-overland', "0"); setVal('mov-exploration', "0"); setVal('mov-encounter', "0");
  }

  ['mov-overland', 'mov-exploration', 'mov-encounter'].forEach(id => {
    let el = document.getElementById(id);
    if (el) el.style.color = w > 1600 ? '#c62828' : 'inherit';
  });

  combatState.movementTotal = getEncounterSpeed();
  updateCombatBudgetUI();
  autoSave();
}

// Alcances de armas a distancia del SRD (corto/medio/largo en pies), igual que en
// dm_combat.js (WEAPON_RANGES_FT) — mantener sincronizadas si se cambia una de las
// dos copias.
const WEAPON_RANGES_FT_PLAYER = {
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

function normalizeWeaponName(name) {
  return String(name || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
}

// Daga/daga de plata/hacha de mano/lanza/jabalina tienen alcance; la lanza de caballería NO.
function getWeaponRangeModPlayer(weaponName, feet) {
  if (!weaponName || feet === undefined || feet === null) return { mod: 0, label: '' };
  const key = normalizeWeaponName(weaponName);
  if (/lanzas? de caballeria/.test(key)) return { mod: 0, label: '' };
  const found = Object.keys(WEAPON_RANGES_FT_PLAYER).sort((a, b) => b.length - a.length).find(k => key.includes(k));
  if (!found) return { mod: 0, label: '' };
  const [short, medium, long] = WEAPON_RANGES_FT_PLAYER[found];
  if (feet <= short) return { mod: 1, label: 'corto alcance' };
  if (feet <= medium) return { mod: 0, label: 'alcance medio' };
  if (feet <= long) return { mod: -1, label: 'largo alcance' };
  return { mod: null, label: 'más allá del alcance largo' };
}

// Lentas (SRD): arma de asta, ballesta, bastón, espada a dos manos, hacha de guerra.
function isSlowWeaponPlayer(weaponName) {
  if (!weaponName) return false;
  const key = normalizeWeaponName(weaponName);
  return /\b(arma(?:s)? de asta|alabardas?|picas?|ballestas?|baston(?:es)?|espadas? (?:a|de) dos manos|hachas? de guerra|hachas? de batalla)\b/.test(key);
}

// Fórmula de daño real de un conjuro (para atacar a un monstruo). Antes esto se
// mandaba siempre como "1d6" fijo, sin mirar el conjuro real ni su fórmula del SRD
// (mismo tipo de bug que había en el lado del DM con los conjuros de monstruo).
function getSpellDamageFormula(spellName) {
  const sD = findSpellData(spellName);
  if (!sD || !sD.f) return '1d6';
  const match = String(sD.f).match(/\d+d\d+(?:\s*[\+\-]\s*\d+)?/i);
  return match ? match[0].replace(/\s+/g, '') : '1d6';
}

function findSpellData(n) {
  if (!n || !window.SPELLS_DB) return null;
  let cleanN = n.toLowerCase().trim();

  for (const c in window.SPELLS_DB) {
    for (const l in window.SPELLS_DB[c]) {
      let spells = window.SPELLS_DB[c][l];
      for (let s of spells) {
        let dbFull = s.n.toLowerCase();
        if (dbFull === cleanN) return s;
        if (dbFull.includes('↔')) {
          let parts = dbFull.split('↔').map(p => p.trim());
          if (parts[0] === cleanN || parts[1] === cleanN) return s;
          if (parts[0].includes(cleanN) || parts[1].includes(cleanN) || cleanN.includes(parts[0]) || cleanN.includes(parts[1])) return s;
        } else {
          if (dbFull.includes(cleanN) || cleanN.includes(dbFull)) return s;
        }
      }
    }
  }
  return null;
}

function getSpellDisplayData(dbSpell, isReversible = false) {
  if (!dbSpell.n.includes('↔')) {
    return { displayName: dbSpell.n, formula: dbSpell.f, isRev: false };
  }
  const parts = dbSpell.n.split('↔').map(s => s.trim());
  const normalName = parts[0];
  const revName = parts[1];

  let formula = dbSpell.f;
  let lowerName = dbSpell.n.toLowerCase();
  if (lowerName.includes('curar heridas leves') || lowerName.includes('curar heridas ligeras')) {
    formula = isReversible ? '1d6+1 daño' : '1d6+1 PG';
  } else if (lowerName.includes('curar heridas graves')) {
    formula = isReversible ? '2d6+2 daño' : '2d6+2 PG';
  } else if (lowerName.includes('curar parálisis')) {
    formula = isReversible ? '2d6 turnos' : null;
  }

  return { displayName: isReversible ? revName : normalName, formula: formula, isRev: isReversible, normalName: normalName, revName: revName };
}

function createSpellRow(spellDbName, isSpent = false, isRev = false) {
  const sD = findSpellData(spellDbName);
  if (!sD) return null;

  const isReversibleSpell = sD.n.includes('↔');
  const info = getSpellDisplayData(sD, isRev);

  const div = document.createElement('div');
  div.className = 'spell-row';
  div.setAttribute('data-dbname', sD.n);
  div.setAttribute('data-rev', isRev ? 'true' : 'false');

  let revToggleHtml = '';
  if (isReversibleSpell) {
    revToggleHtml = `<button type="button" class="btn-action clickable" style="padding:2px 5px; font-size:0.85rem; background:${isRev ? '#880000' : '#444'}; margin-right:2px; font-weight:bold;" onclick="toggleSpellReversible(this)" title="Cambiar versión Normal/Reversible">↔</button>`;
  }

  div.innerHTML = `
    <input type="checkbox" ${isSpent ? 'checked' : ''} onchange="autoSave()">
    ${revToggleHtml}
    <input type="text" class="spell-name-input" value="${info.displayName}" readonly style="flex:1;">
    <button type="button" class="btn-action clickable" style="margin-right:4px;" onclick="initSpellCast(this)">TIRAR</button>
    <button type="button" class="spell-link-btn" onclick="openSpellInfo('${sD.n}')" style="margin-right:4px;">INFO</button>
    <button type="button" class="btn-delete" onclick="this.parentElement.remove(); autoSave();">✕</button>
  `;
  return div;
}

function toggleSpellReversible(btn) {
  const row = btn.closest('.spell-row');
  if (!row) return;
  const dbName = row.getAttribute('data-dbname');
  const sD = findSpellData(dbName);
  if (!sD) return;

  const currentRev = (row.getAttribute('data-rev') === 'true');
  const newRev = !currentRev;
  row.setAttribute('data-rev', newRev ? 'true' : 'false');

  const info = getSpellDisplayData(sD, newRev);
  btn.style.background = newRev ? '#880000' : '#444';

  const nameInput = row.querySelector('.spell-name-input');
  if (nameInput) nameInput.value = info.displayName;

  autoSave();
}

function openSpellInfo(n) {
  const s = findSpellData(n);
  if (!s) return;
  setText('spell-info-title', s.n);
  setText('spell-info-range', s.a);
  setText('spell-info-duration', s.d);
  setText('spell-info-desc', s.x);
  setDisplay('spell-info-modal', 'flex');
}

let pendingStrikeRow = null;
function openStrikeWeaponModal(row) {
  pendingStrikeRow = row;
  const list = document.getElementById('strike-weapons-list');
  list.innerHTML = '';

  const meleeSel = document.getElementById('melee-weapon-select');
  const options = Array.from(meleeSel.options);

  options.forEach(opt => {
    if (opt.text.toLowerCase().includes('desarmado')) return;
    let btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'btn-action clickable';
    btn.style.padding = '8px 12px';
    btn.style.fontSize = '1rem';
    btn.style.justifyContent = 'space-between';
    btn.innerHTML = `<span>${opt.text.split(' (')[0]}</span><span style="font-weight:bold;">+1d6 Daño</span>`;
    btn.onclick = () => applyStrikeWeapon(opt.text.split(' (')[0]);
    list.appendChild(btn);
  });

  setDisplay('spell-strike-modal', 'flex');
}

function applyStrikeWeapon(weaponName) {
  setDisplay('spell-strike-modal', 'none');
  if (pendingStrikeRow) {
    let cb = pendingStrikeRow.querySelector('input[type="checkbox"]');
    if (cb) cb.checked = true;
  }

  let id = 'eff_' + Date.now() + '_' + Math.floor(Math.random() * 100);
  activeEffects.push({
    id,
    name: `Golpear: ${weaponName}`,
    weapon: weaponName.toLowerCase(),
    ac: 0,
    atk: 0,
    dmg: 0,
    dmgDice: '1d6',
    save: 0,
    // Antes esto decía 'rounds' (1 asalto) por una suposición mía sin comprobar.
    // spells_data.js tiene el dato real: d:"1 turno" y buffDurationTurns:1. Son
    // 10 minutos, no 1 asalto de combate.
    duration: 1,
    unit: 'turns',
    type: 'buff'
  });

  updateActiveEffectsUI();
  autoSave();
  showDialog('CONJURO: GOLPEAR', `Has encantado tu ${weaponName}.<br><br>Causa +1d6 de daño adicional y se considera un arma mágica durante 1 turno.`);
}

async function initSpellCast(btn, isFromScroll = false) {
  const row = btn ? (btn.closest ? btn.closest('.spell-row') : null) : null;
  const cb = row ? row.querySelector('input[type="checkbox"]') : null;

  if (!isFromScroll && cb && cb.checked) {
    await showDialog('CONJURO GASTADO', 'Este espacio de conjuro ya ha sido utilizado hoy.');
    return;
  }

  if (combatState.active) {
    if (combatState.movementRemaining < combatState.movementTotal) {
      await showDialog('ACCION BLOQUEADA', 'En combate OSE no puedes moverte y lanzar un conjuro en el mismo asalto.');
      return;
    }
  }

  const dbName = row ? row.getAttribute('data-dbname') : null;
  const sD = findSpellData(dbName);
  if (!sD) return;

  const isRev = row ? (row.getAttribute('data-rev') === 'true') : false;
  const info = getSpellDisplayData(sD, isRev);
  const lvl = getNum('char-level') || 1;

  if (info.displayName === 'Golpear') {
    openStrikeWeaponModal(row);
    if (combatState.active) {
      consumeCombatAction('Conjuro: Golpear');
      combatState.movementRemaining = 0;
      updateCombatBudgetUI();
    }
    return;
  }

  if (isTableConnected()) {
    let isBuffOrHeal = /curar|bendicion|proteccion|celeridad|resistir/i.test(info.displayName);
    let allTargets = PlayerNetwork.getRevealedTargets();

    if (allTargets && allTargets.length > 0) {
      let filteredTargets = allTargets.filter(t => isBuffOrHeal ? t.isPlayer : (!t.isPlayer || t.isPlayer));
      
      const body = document.getElementById('target-selection-body');
      let html = `<p class="italic text-muted" style="margin:0 0 10px 0;">Selecciona el objetivo para <b>${info.displayName}</b>:</p>`;
      
      html += `<button type="button" class="btn-action clickable" style="width:100%; justify-content:center; padding:8px; margin-bottom:5px; background:#2e7d32; color:#fff;" onclick="executeSpellOnChosenTarget('self', '${info.displayName}')">SOBRE MI MISMO</button>`;

      filteredTargets.forEach(t => {
        const bg = t.isPlayer ? '#0056b3' : '#880000';
        html += `<button type="button" class="btn-action clickable" style="width:100%; justify-content:space-between; padding:8px; margin-bottom:5px; background:${bg}; color:#fff;" onclick="executeSpellOnChosenTarget('${t.id}', '${info.displayName}', '${t.name.replace(/'/g, "\\'")}')">
                   <span>${t.name}</span> <span style="font-size:0.7rem;">(${t.dist})</span>
                 </button>`;
      });

      body.innerHTML = html;
      setDisplay('target-selection-modal', 'flex');

      window.pendingSpellCastData = { btn, isFromScroll, row, cb, sD, isRev, info, lvl };
      return;
    }
  }

  finalizeSpellCast(null, { btn, isFromScroll, row, cb, sD, isRev, info, lvl });
}

async function executeSpellOnChosenTarget(targetId, spellName, targetName = '') {
  setDisplay('target-selection-modal', 'none');
  const data = window.pendingSpellCastData;
  if (!data) return;

  finalizeSpellCast(targetId === 'self' ? null : { id: targetId, name: targetName }, data);
  window.pendingSpellCastData = null;
}

async function finalizeSpellCast(targetChosen, data) {
  const { isFromScroll, row, cb, sD, info, lvl } = data;

  if (combatState.active) {
    consumeCombatAction(`Conjuro: ${info.displayName}`);
    combatState.movementRemaining = 0;
    updateCombatBudgetUI();
  }

  if (info.formula) {
    let formula = info.formula.replace(/X/g, lvl);
    currentRollTask = { 
      type: 'spell', 
      sourceId: null, 
      titleName: info.displayName, 
      targetRow: row, 
      isScroll: isFromScroll,
      targetedEntity: targetChosen
    };
    setText('pre-roll-title', info.displayName);
    setDisplay('roll-mod-container', 'none');
    setDisplay('roll-spell-container', 'block');
    setVal('roll-spell-formula', formula);
    setDisplay('pre-roll-modal', 'flex');
  } else {
    if (!isFromScroll && cb) cb.checked = true;

    let effectMsg = "";
    let calculatedDuration = parseSpellDuration(sD.d, lvl);
    let durVal = calculatedDuration.value;
    let durUnit = calculatedDuration.unit; // 'turns' | 'rounds'
    let unitLabel = durUnit === 'rounds' ? 'asaltos' : 'turnos';
    let lastEff = null;

    if (info.displayName === 'Escudo') {
      addEffectFromPreset('Escudo', 0, 0, 0, 0, 'buff', 2, 'turns');
      lastEff = activeEffects[activeEffects.length - 1];
      effectMsg = "\n\nCampo de fuerza: CA 15 [4] (CA 17 [2] dist.) durante 2 turnos.";
    } else if (info.displayName === 'Protección contra el mal' || sD.n.includes('Protección contra el mal')) {
      const v = durVal || 6;
      addEffectFromPreset('Protección contra el mal', 1, 0, 0, 1, 'buff', v, durUnit);
      lastEff = activeEffects[activeEffects.length - 1];
      effectMsg = `\n\n+1 CA y +1 TS contra criaturas de otro alineamiento (${v} ${unitLabel}).`;
    } else if (info.displayName === 'Bendición') {
      const v = durVal || 6;
      addEffectFromPreset('Bendición', 0, 1, 1, 0, 'buff', v, durUnit);
      lastEff = activeEffects[activeEffects.length - 1];
      effectMsg = `\n\n+1 ataque/daño y +1 a la moral (${v} ${unitLabel}).`;
    } else if (info.displayName === 'Infortunio' || info.displayName === 'Flagelo') {
      const v = durVal || 6;
      addEffectFromPreset('Infortunio', 0, -1, -1, 0, 'debuff', v, durUnit);
      lastEff = activeEffects[activeEffects.length - 1];
      effectMsg = `\n\nEnemigos sufren -1 a ataque, daño y moral (${v} ${unitLabel}).`;
    } else if (info.displayName === 'Celeridad' || info.displayName === 'Velocidad') {
      const v = durVal || 3;
      addEffectFromPreset('Celeridad', 0, 0, 0, 0, 'buff', v, durUnit);
      lastEff = activeEffects[activeEffects.length - 1];
      effectMsg = `\n\nDuplica movimiento y ataques por asalto (${v} ${unitLabel}).`;
    } else if (info.displayName.toLowerCase().includes('luz')) {
      let lightTurns = durVal > 0 ? durVal : 12;
      addEffectFromPreset(info.displayName, 0, 0, 0, 0, 'buff', lightTurns, durUnit);
      lastEff = activeEffects[activeEffects.length - 1];
      effectMsg = `\n\nLuz clara e intensa durante ${lightTurns} ${unitLabel}.`;
    } else if (info.displayName === 'Resistir fuego') {
      const v = durVal || 2;
      addEffectFromPreset('Resistir fuego', 0, 0, 0, 2, 'buff', v, durUnit);
      lastEff = activeEffects[activeEffects.length - 1];
      effectMsg = `\n\n+2 TS vs fuego (${v} ${unitLabel}).`;
    } else if (info.displayName === 'Resistir frío') {
      const v = durVal || 6;
      addEffectFromPreset('Resistir frío', 0, 0, 0, 2, 'buff', v, durUnit);
      lastEff = activeEffects[activeEffects.length - 1];
      effectMsg = `\n\n+2 TS vs frio (${v} ${unitLabel}).`;
    } else {
      if (durVal > 0) {
        addEffectFromPreset(info.displayName, 0, 0, 0, 0, 'buff', durVal, durUnit);
        lastEff = activeEffects[activeEffects.length - 1];
        effectMsg = `\n\nEfecto activo registrado durante ${durVal} ${unitLabel}.`;
      }
    }

    updateActiveEffectsUI();
    calculateArmorClass();
    autoSave();

    if (targetChosen && isTableConnected()) {
      PlayerNetwork.castTargetedSpell(info.displayName, 0, lastEff, targetChosen.id);
    }

    await showDialog('CONJURO LANZADO', `Has lanzado ${info.displayName}.${effectMsg}`);
  }
}

function runAutoCalculations(isChange = false) {
  updateLevelDropdown();
  const cls = getVal('char-class'), max = MAX_LEVELS[cls] || 14;
  let lvl = getNum('char-level');
  if (lvl < 1) lvl = 1;
  if (lvl > max) lvl = max;
  setVal('char-level', lvl);

  const valF = getEffectiveStat('fue'),
        valD = getEffectiveStat('des'),
        valC = getEffectiveStat('con'),
        valS = getEffectiveStat('sab'),
        valI = getEffectiveStat('int'),
        valCh = getEffectiveStat('car');

  const mf = OSE.gM(valF), md = OSE.gM(valD), mc = OSE.gM(valC), ms = OSE.gM(valS);

  let accBonuses = getPassiveAccessoryBonuses();
  if (baseRolledHP > 0) {
    let effectiveMaxHP = Math.max(1, (baseRolledHP * accBonuses.hpMult) + accBonuses.hpBonus);
    setVal('hp-max', effectiveMaxHP);
    validateHP(false);
  }

  setVal('mod-con-hp', OSE.fS(mc));
  setVal('mod-dex-ac', OSE.fS(md));
  setVal('mod-wis-save', OSE.fS(ms));
  calculateArmorClass();
  updateWeapons();

  const cbt = OSE.gCombat(cls, lvl);
  let effAtk = getActiveEffectAtkBonus();
  
  setVal('combat-gac0', cbt.g);
  setVal('attack-ba', OSE.fS(cbt.b));
  setVal('attack-melee', OSE.fS(cbt.b + mf + accBonuses.atk + effAtk));
  setVal('attack-missile', OSE.fS(cbt.b + md + (cls === 'mediano' ? 1 : 0) + accBonuses.atk + effAtk));
  for (let a = 0; a <= 9; a++) setVal(`matrix-${a}`, cbt.g - a);

  const s = OSE.gSave(cls, lvl);
  setVal('save-m', s[0]); setVal('save-v', s[1]); setVal('save-p', s[2]); setVal('save-a', s[3]); setVal('save-h', s[4]);

  const minXpForLevel = (OSE.xp[cls] && OSE.xp[cls][lvl - 1] !== undefined) ? OSE.xp[cls][lvl - 1] : 0;
  if (isChange || getNum('char-xp') < minXpForLevel) {
    setVal('char-xp', minXpForLevel);
  }

  setVal('xp-next-level', lvl < max ? OSE.xp[cls][lvl] : 'MÁX');
  setText('xp-mod-badge', `BONO PX: ${OSE.fS(getXPBonus())}%`);

  let openDoors = Math.max(1, Math.min(5, 2 + mf));
  setVal('skill-aa-val', openDoors);

  updateLiteracyAndLanguages();
  updateLightSourceVisibility();

  ['sec-thief', 'sec-turn-undead', 'sec-arcane-spells', 'sec-divine-spells'].forEach(i => setDisplay(i, 'none'));
  setDisplay('sec-general-skills', 'block');
  document.querySelectorAll('.trait-section').forEach(t => t.style.display = 'none');

  if (cls === 'guerrero') { setVal('char-race', 'Humano'); setDisplay('trait-guerrero', 'block'); }
  if (cls === 'clerigo') {
    setVal('char-race', 'Humano'); setDisplay('sec-turn-undead', 'block'); setDisplay('sec-divine-spells', 'block'); setDisplay('trait-clerigo', 'block');
    const tu = OSE.tUndead[Math.min(lvl, 11)];
    for (let i = 1; i <= 8; i++) {
      let el = document.getElementById(`turn-${i}`);
      if (el) { el.value = tu[i - 1]; el.disabled = (tu[i - 1] === '—'); el.style.color = (tu[i - 1] === '—') ? '#999' : '#000'; }
    }
    const sp = OSE.sCleric[Math.min(lvl, 14)];
    for (let i = 1; i <= 5; i++) setVal(`divine-slot-${i}`, sp[i - 1]);
  }
  if (cls === 'enano') { setVal('char-race', 'Enano'); setDisplay('trait-enano', 'block'); }
  if (cls === 'elfo') {
    setVal('char-race', 'Elfo'); setDisplay('sec-arcane-spells', 'block'); setDisplay('trait-elfo', 'block'); setDisplay('block-arcane-6', 'none');
    const sp = OSE.sElf[Math.min(lvl, 10)];
    for (let i = 1; i <= 5; i++) setVal(`arcane-slot-${i}`, sp[i - 1]);
  }
  if (cls === 'mediano') { setVal('char-race', 'Mediano'); setDisplay('trait-mediano', 'block'); }
  if (cls === 'ladron') {
    setVal('char-race', 'Humano'); setDisplay('sec-thief', 'block'); setDisplay('sec-general-skills', 'none'); setDisplay('trait-ladron', 'block');
    const th = OSE.thief[Math.min(lvl, 14)];
    setVal('thief-ac', th.ac); setVal('thief-et', th.et); setVal('thief-rb', th.rb); setVal('thief-ms', th.ms); setVal('thief-es', th.es); setVal('thief-em', th.em); setVal('thief-er', th.er); setVal('thief-backstab', th.bs);
  }
  if (cls === 'mago') {
    setVal('char-race', 'Humano'); setDisplay('sec-arcane-spells', 'block'); setDisplay('trait-mago', 'block'); setDisplay('block-arcane-6', 'block');
    const sp = OSE.sMage[Math.min(lvl, 14)];
    for (let i = 1; i <= 6; i++) setVal(`arcane-slot-${i}`, sp[i - 1]);
  }

  const titleMap = { guerrero: 'GUERRERO', clerigo: 'CLÉRIGO', enano: 'ENANO', elfo: 'ELFO', mediano: 'MEDIANO', ladron: 'LADRÓN', mago: 'MAGO' };
  let baseSubtitle = `HOJA DE PERSONAJE — ${titleMap[cls] || 'GUERRERO'}`;

  let reqError = "";
  if (cls === 'enano' && valC < 9) reqError = "Req. CON ≥ 9";
  if (cls === 'elfo' && valI < 9) reqError = "Req. INT ≥ 9";
  if (cls === 'mediano' && (valC < 9 || valD < 9)) reqError = "Req. CON ≥ 9 y DES ≥ 9";

  if (reqError) {
    setText('sheet-subtitle', baseSubtitle + ` [AVISO: ${reqError}]`);
    document.getElementById('sheet-subtitle').style.background = '#880000';
  } else {
    setText('sheet-subtitle', baseSubtitle);
    document.getElementById('sheet-subtitle').style.background = 'var(--border-color)';
  }

  const classSelect = document.getElementById('char-class');
  Array.from(classSelect.options).forEach(opt => {
    let disabled = false;
    let reqMsg = "";
    if (opt.value === 'enano' && valC < 9) { disabled = true; reqMsg = "(Req. CON ≥ 9)"; }
    if (opt.value === 'elfo' && valI < 9) { disabled = true; reqMsg = "(Req. INT ≥ 9)"; }
    if (opt.value === 'mediano' && (valC < 9 || valD < 9)) { disabled = true; reqMsg = "(Req. CON ≥ 9 y DES ≥ 9)"; }

    opt.disabled = disabled;
    let baseText = opt.text.split(' (')[0];
    opt.text = disabled ? baseText + " " + reqMsg : baseText;
  });

  document.querySelectorAll('.spell-level-block').forEach(b => {
    let mt = b.querySelector('h3') ? b.querySelector('h3').innerText.match(/Nivel\s+(\d+)/i) : null;
    if (mt) {
      let l = parseInt(mt[1]), t = b.closest('#sec-arcane-spells') ? 'mago' : 'clerigo';
      let lim = parseInt(((t === 'mago' ? OSE.sMage : t === 'elfo' ? OSE.sElf : OSE.sCleric)[Math.min(lvl, 14)] || [])[l - 1]) || 0;
      b.style.opacity = lim > 0 ? '1' : '0.6';
      let ab = b.querySelector('button');
      if (ab) ab.disabled = (lim <= 0);
    }
  });

  calculateEncumbrance();

  const goldFlag = document.getElementById('initial-gold-rolled');
  const goldBtn = document.getElementById('btn-initial-gold');
  if (goldFlag && goldFlag.value === 'true' && goldBtn) goldBtn.style.display = 'none';

  const hpFlag = document.getElementById('initial-hp-rolled');
  const hpBtn = document.getElementById('btn-roll-hp');
  if (hpFlag && hpFlag.value === 'true' && hpBtn) hpBtn.style.display = 'none';

  applyStatsFixedState();
  updateActiveEffectsUI();
}

function updateLevelDropdown() {
  const cls = getVal('char-class');
  const sel = document.getElementById('char-level');
  if (!sel) return;
  const cur = getNum('char-level') || 1;
  sel.innerHTML = '';
  for (let i = 1; i <= (MAX_LEVELS[cls] || 14); i++) {
    let o = document.createElement('option');
    o.value = i;
    o.textContent = i;
    if (i === cur) o.selected = true;
    sel.appendChild(o);
  }
  sel.setAttribute('data-prev-level', cur);
}

async function openSpellModal(sT, l) {
  let tDB = (sT === 'mago' && getVal('char-class') === 'elfo') ? OSE.sElf : (sT === 'mago' ? OSE.sMage : OSE.sCleric);
  let lim = parseInt((tDB[Math.min(getNum('char-level'), 14)] || [])[l - 1]) || 0;
  if (lim <= 0) {
    await showDialog('AVISO', `Nivel ${l} no disponible aún.`);
    return;
  }

  let cId = sT === 'clerigo' ? `divine-list-${l}` : `arcane-list-${l}`;
  let used = document.getElementById(cId) ? document.getElementById(cId).querySelectorAll('.spell-row').length : 0;
  if (used >= lim) {
    await showDialog('LÍMITE', `Alcanzaste el límite de ${lim} conjuros memorizables de Nivel ${l}.`);
    return;
  }

  setText('modal-title', `CONJUROS NV ${l}`);
  const lst = document.getElementById('modal-spell-list');
  lst.innerHTML = '';

  const spellsSource = (window.SPELLS_DB && window.SPELLS_DB[sT]) ? window.SPELLS_DB[sT][l] : [];
  spellsSource.forEach(s => {
    let dv = document.createElement('div');
    dv.className = 'modal-spell-item';
    dv.innerHTML = `
      <span style="flex:1;">${s.n}</span>
      <button type="button" class="spell-link-btn" onclick="openSpellInfo(this.dataset.spell); event.stopPropagation();" data-spell="${s.n}" style="margin-right:15px; font-size:0.75rem;">INFO</button>
      <strong>+</strong>
    `;
    dv.onclick = () => {
      let u2 = document.getElementById(cId).querySelectorAll('.spell-row').length;
      if (u2 >= lim) return;
      let tr = createSpellRow(s.n, false, false);
      if (tr) document.getElementById(cId).appendChild(tr);
      autoSave();
      closeSpellModal();
    };
    lst.appendChild(dv);
  });
  setDisplay('spell-modal', 'flex');
}
function closeSpellModal() { setDisplay('spell-modal', 'none'); }

// ====== DADOS Y TIRADAS ======
let currentRollTask = {};

function generateVectorDie(t, r, totalDiceCount = 1) {
  let f = "white", fz = "24", p = "", tY = "62";
  let sizeClass = (totalDiceCount > 6) ? "dice-tiny" : (totalDiceCount > 3) ? "dice-small" : "";

  if (t === 20) {
    p = `<polygon points="50,5 93,28 93,72 50,95 7,72 7,28" fill="#222" stroke="#fff" stroke-width="3" stroke-linejoin="round"/><polygon points="30,45 70,45 50,75" fill="none" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="30" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="70" y2="45" stroke="#fff" stroke-width="2"/><line x1="93" y1="28" x2="70" y2="45" stroke="#fff" stroke-width="2"/><line x1="93" y1="72" x2="70" y2="45" stroke="#fff" stroke-width="2"/><line x1="93" y1="72" x2="50" y2="75" stroke="#fff" stroke-width="2"/><line x1="50" y1="95" x2="50" y2="75" stroke="#fff" stroke-width="2"/><line x1="7" y1="72" x2="50" y2="75" stroke="#fff" stroke-width="2"/><line x1="7" y1="72" x2="30" y2="45" stroke="#fff" stroke-width="2"/><line x1="7" y1="28" x2="30" y2="45" stroke="#fff" stroke-width="2"/>`;
  } else if (t === 10 || t === 100) {
    fz = "28"; tY = "75";
    p = `<polygon points="50,5 95,35 50,95 5,35" fill="#222" stroke="#fff" stroke-width="3"/><polyline points="5,35 25,45 50,35 75,45 95,35" fill="none" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="25" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="50" y2="35" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="75" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="95" x2="25" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="95" x2="75" y2="45" stroke="#fff" stroke-width="2"/>`;
  } else if (t === 8) {
    fz = "26"; tY = "75";
    p = `<polygon points="50,5 95,50 50,95 5,50" fill="#222" stroke="#fff" stroke-width="3"/><polygon points="30,45 70,45 50,95" fill="none" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="30" y2="45" stroke="#fff" stroke-width="2"/><line x1="50" y1="5" x2="70" y2="45" stroke="#fff" stroke-width="2"/><line x1="5" y1="50" x2="30" y2="45" stroke="#fff" stroke-width="2"/><line x1="95" y1="50" x2="70" y2="45" stroke="#fff" stroke-width="2"/>`;
  } else if (t === 4) {
    fz = "30"; tY = "70";
    p = `<polygon points="50,15 95,85 5,85" fill="#222" stroke="#fff" stroke-width="4"/>`;
  } else {
    fz = "42"; tY = "65";
    p = `<rect x="10" y="10" width="80" height="80" rx="10" fill="#222" stroke="#fff" stroke-width="4"/>`;
  }
  return `<svg class="dice-vector ${sizeClass}" viewBox="0 0 100 100">${p}<text class="dice-result-text" x="50" y="${tY}" fill="${f}" font-size="${fz}" text-anchor="middle" font-family="var(--font-heading)" font-weight="bold">${r}</text></svg>`;
}

async function initRoll(type, sourceId, titleName, useWisdom = false) {
  // Con la ficha conectada a la mesa y combate en curso, los ataques se declaran sobre el tablero
  // (tocando un objetivo): el ataque libre de la ficha aislada queda anulado.
  if (['attack', 'backstab', 'turn_undead'].includes(type) && typeof PlayerNetwork !== 'undefined' &&
      PlayerNetwork.isConnected && PlayerNetwork.isConnected() && PlayerNetwork.isCombatActive && PlayerNetwork.isCombatActive()) {
    await showDialog('COMBATE EN MESA', 'Durante el combate de la mesa las acciones se declaran sobre el tablero: toca un objetivo para atacar' +
      (type === 'turn_undead' ? ', o declara <b>Expulsar no muertos</b> al inicio del asalto.' : (type === 'backstab' ? ' y marca <b>APUÑALAR</b> si eres ladrón.' : '.')));
    return;
  }
  if (combatState.active && (type === 'attack' || type === 'backstab')) {
    if (!combatState.isPlayerTurn) {
      await showDialog('NO ES TU TURNO', 'Debes esperar al turno de los Aventureros.');
      return;
    }
    if (combatState.actionSpent) {
      await showDialog('ACCION FINALIZADA', 'Ya has confirmado tu turno.');
      return;
    }
  }

  if (type === 'attack' && sourceId === 'missile') {
    const missSel = document.getElementById('missile-weapon-select');
    const opt = missSel ? missSel.options[missSel.selectedIndex] : null;
    if (!(await checkMissileReadiness(opt))) return;
  }

  currentRollTask = { type, sourceId, titleName, useWisdom };
  setText('pre-roll-title', titleName);
  setVal('roll-mod-val', '0');
  setDisplay('roll-mod-container', type === 'spell' ? 'none' : 'block');
  setDisplay('roll-spell-container', type === 'spell' ? 'block' : 'none');
  if (type === 'spell') setVal('roll-spell-formula', '1d6');
  setDisplay('pre-roll-modal', 'flex');
}

function executeRoll() {
  setDisplay('pre-roll-modal', 'none');
  finalizeExecuteRoll(null);
}

function finalizeExecuteRoll(targetMonster) {
  setDisplay('target-selection-modal', 'none');
  
  const mod = parseInt(getVal('roll-mod-val')) || 0;
  const ctr = document.getElementById('dice-animation-container');
  let extraActions = document.getElementById('result-extra-actions');
  if (extraActions) extraActions.innerHTML = '';

  let bR = 0, tR = 0, s1 = "", s2 = "", s = false, ds = [];
  ctr.innerHTML = "";

  if (currentRollTask.type === 'stat') {
    let statKey = currentRollTask.sourceId.replace('stat-', '');
    let effectiveStat = getEffectiveStat(statKey);
    let baseVal = getNum('stat-' + statKey);
    let itemMod = effectiveStat - baseVal;
    let targetWithMod = effectiveStat + mod;

    bR = Math.floor(Math.random() * 20) + 1;
    s = (bR <= targetWithMod);

    let chips = [];
    chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">1d20: <b>${bR}</b></span>`);
    chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Base: <b>${baseVal}</b></span>`);
    if (itemMod !== 0) {
      chips.push(`<span style="white-space:nowrap; background:${itemMod > 0 ? '#eef6ff' : '#ffebee'}; border:1px solid ${itemMod > 0 ? '#0056b3' : '#880000'}; padding:2px 8px; border-radius:3px;">Objetos: <b>${OSE.fS(itemMod)}</b></span>`);
    }
    if (mod !== 0) {
      chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod. Dificultad: <b>${OSE.fS(mod)}</b></span>`);
    }

    s1 = `
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
        ${chips.join('')}
      </div>
      <div style="font-size:1.15rem; font-family:var(--font-heading);">Resultado: <b>${bR}</b> &le; ${targetWithMod} (${currentRollTask.titleName} Efectiva)</div>
    `;
    s2 = s ? "¡ÉXITO!" : "FALLO";
    ds.push(generateVectorDie(20, bR, 1));

  } else if (currentRollTask.type === 'save') {
    let wM = currentRollTask.useWisdom ? OSE.gM(getEffectiveStat('sab')) : 0;
    let effSave = getActiveEffectSaveBonus();
    let accSave = getPassiveAccessoryBonuses().save;
    bR = Math.floor(Math.random() * 20) + 1;
    tR = bR + mod + wM + effSave + accSave;
    s = (tR >= getNum(currentRollTask.sourceId));

    let chips = [];
    chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">1d20: <b>${bR}</b></span>`);
    if (currentRollTask.useWisdom && wM !== 0) {
      chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod. SAB: <b>${OSE.fS(wM)}</b></span>`);
    }
    if (accSave !== 0) {
      chips.push(`<span style="white-space:nowrap; background:#eef6ff; border:1px solid #0056b3; padding:2px 8px; border-radius:3px;">Accesorios: <b>${OSE.fS(accSave)}</b></span>`);
    }
    if (effSave !== 0) {
      chips.push(`<span style="white-space:nowrap; background:${effSave > 0 ? '#eef6ff' : '#ffebee'}; border:1px solid ${effSave > 0 ? '#0056b3' : '#880000'}; padding:2px 8px; border-radius:3px;">Efectos: <b>${OSE.fS(effSave)}</b></span>`);
    }
    if (mod !== 0) {
      chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod. Extra: <b>${OSE.fS(mod)}</b></span>`);
    }

    s1 = `
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
        ${chips.join('')}
      </div>
      <div style="font-size:1.15rem; font-family:var(--font-heading);">Total: <b>${tR}</b> &ge; ${getNum(currentRollTask.sourceId)}</div>
    `;
    s2 = s ? "¡ÉXITO!" : "FALLO";
    ds.push(generateVectorDie(20, bR, 1));

  } else if (currentRollTask.type === 'initiative') {
    bR = Math.floor(Math.random() * 6) + 1;
    let dM = document.getElementById('init-dex-mod').checked ? OSE.gM(getEffectiveStat('des')) : 0;
    tR = bR + mod + dM;
    s1 = `
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
        <span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">1d6: <b>${bR}</b></span>
        ${dM != 0 ? `<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod. DES: <b>${OSE.fS(dM)}</b></span>` : ''}
        ${mod != 0 ? `<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod. Extra: <b>${OSE.fS(mod)}</b></span>` : ''}
      </div>
    `;
    s2 = `Iniciativa: ${tR}`;
    ds.push(generateVectorDie(6, bR, 1));

  } else if (currentRollTask.type === 'surprise') {
    bR = Math.floor(Math.random() * 6) + 1;
    tR = bR + mod;
    let isSurprised = (tR <= 2);

    s1 = `
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
        <span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">1d6: <b>${bR}</b></span>
        ${mod !== 0 ? `<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod: <b>${OSE.fS(mod)}</b></span>` : ''}
      </div>
      <div style="font-size:1.15rem; font-family:var(--font-heading);">Resultado: <b>${tR}</b> en 1d6 (1–2 = Sorpresa)</div>
    `;
    s2 = isSurprised
      ? `<div style="font-size:1.3rem; font-weight:bold; font-family:var(--font-heading); color:#c62828;">¡BANDO SORPRENDIDO! (Pierde 1 asalto)</div>`
      : `<div style="font-size:1.3rem; font-weight:bold; font-family:var(--font-heading); color:#2e7d32;">ALERTA (No sorprendido)</div>`;
    ds.push(generateVectorDie(6, bR, 1));

  } else if (currentRollTask.type === 'skill') {
    bR = Math.floor(Math.random() * 6) + 1;
    let targetThreshold = getNum(currentRollTask.sourceId) + mod;
    s = (bR <= targetThreshold);
    
    if (isTableConnected() && (currentRollTask.sourceId === 'skill-et-val' || currentRollTask.sourceId === 'skill-es-val')) {
      PlayerNetwork.sendBlindRoll(currentRollTask.titleName, bR, targetThreshold, s);
      s1 = `<div style="font-size:0.85rem; font-style:italic;">Tirada enviada en secreto al Arbitro.</div>`;
      s2 = "RESULTADO OCULTO";
    } else {
      s1 = `<div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
          <span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">1d6: <b>${bR}</b></span>
        ${mod != 0 ? `<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod: <b>${OSE.fS(mod)}</b></span>` : ''}
        </div>
        <div style="font-size:1.15rem; font-family:var(--font-heading);">Resultado: <b>${bR}</b> (&le; ${targetThreshold}-en-6)</div>`;
      s2 = s ? "EXITO" : "FALLO";
    }
    ds.push(generateVectorDie(6, bR, 1));

  } else if (currentRollTask.type === 'thief') {
    let t = Math.floor(Math.random() * 10), u = Math.floor(Math.random() * 10);
    bR = (t === 0 && u === 0) ? 100 : t * 10 + u;
    tR = bR + mod;
    let targetThreshold = getNum(currentRollTask.sourceId);
    s = (tR <= targetThreshold);
    
    if (isTableConnected()) {
      PlayerNetwork.sendBlindRoll(currentRollTask.titleName, bR, targetThreshold, s);
      s1 = `<div style="font-size:0.85rem; font-style:italic;">Tirada enviada en secreto al Arbitro.</div>`;
      s2 = "RESULTADO OCULTO";
    } else {
      s1 = `<div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
          <span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">1d100: <b>${bR}%</b></span>
        ${mod != 0 ? `<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod: <b>${OSE.fS(mod)}</b></span>` : ''}
        </div>
        <div style="font-size:1.15rem; font-family:var(--font-heading);">Total: <b>${tR}%</b> &le; ${targetThreshold}%</div>`;
      s2 = s ? "EXITO" : "FALLO";
    }
    ds.push(generateVectorDie(10, Math.floor(bR / 10) % 10, 2));
    ds.push(generateVectorDie(10, bR % 10, 2));

  } else if (currentRollTask.type === 'turn_undead') {
    if (combatState.active) {
      consumeCombatAction('Expulsar Muertos');
    }

    let r1 = Math.floor(Math.random() * 6) + 1, r2 = Math.floor(Math.random() * 6) + 1;
    bR = r1 + r2;
    tR = bR + mod;
    let ns = ['Esqueletos', 'Zombis', 'Necrófagos', 'Espectros', 'Apariciones', 'Momias', 'Albedos', 'Vampiros'], des = [], exp = [], fail = [];
    for (let i = 1; i <= 8; i++) {
      let v = getVal('turn-' + i), n = ns[i - 1];
      if (v === 'D') des.push(n);
      else if (v === 'E') exp.push(n);
      else if (v !== '—') {
        if (tR >= parseInt(v)) exp.push(n); else fail.push(n);
      }
    }
    s1 = `
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
        <span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">2d6: <b>${r1} + ${r2} = ${bR}</b></span>
        ${mod != 0 ? `<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod: <b>${OSE.fS(mod)}</b></span>` : ''}
      </div>
      <div style="font-size:1.15rem; font-family:var(--font-heading);">Total: <b>${tR}</b></div>
    `;
    let ht = `<div class="flex-col gap-5 mt-5">`;
    if (des.length > 0) ht += `<div><span style="color:#d32f2f; font-weight:bold;">DESTRUIDOS</span><br>${des.join(', ')}</div>`;
    if (exp.length > 0) ht += `<div><span style="color:#b8860b; font-weight:bold;">EXPULSADOS</span><br>${exp.join(', ')}</div>`;
    if (fail.length > 0) ht += `<div><span style="color:#555;">NO AFECTADOS</span><br>${fail.join(', ')}</div>`;
    if (des.length === 0 && exp.length === 0) ht = `<div style="color:red; font-weight:bold;">NINGÚN EFECTO</div>`;
    else ht += `<div style="border-top:1px solid #ccc; padding-top:6px;">Poder: ${Math.floor(Math.random() * 6) + 1 + Math.floor(Math.random() * 6) + 1} DG</div>`;
    s2 = ht + `</div>`;
    ds.push(generateVectorDie(6, r1, 2));
    ds.push(generateVectorDie(6, r2, 2));

  } else if (currentRollTask.type === 'monster_reaction') {
    let r1 = Math.floor(Math.random() * 6) + 1, r2 = Math.floor(Math.random() * 6) + 1;
    bR = r1 + r2;
    tR = bR + currentRollTask.modCar;
    
    let res = tR <= 2 ? "Hostil, ataca de inmediato" :
              tR <= 5 ? "Poco amistoso, actitud amenazante (puede atacar)" :
              tR <= 8 ? "Neutral, incierto / a la expectativa" :
              tR <= 11 ? "Indiferente, desinteresado / poco hostil" :
              "Amistoso y servicial";

    let color = tR <= 2 ? "#c62828" : tR <= 5 ? "#d32f2f" : tR <= 8 ? "#555" : "#2e7d32";

    s1 = `
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
        <span style="background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">2d6: <b>${r1} + ${r2} = ${bR}</b></span>
        ${currentRollTask.modCar !== 0 ? `<span style="background:#eef6ff; border:1px solid #0056b3; padding:2px 8px; border-radius:3px; color:#0056b3;">Mod. CAR: <b>${OSE.fS(currentRollTask.modCar)}</b></span>` : ''}
      </div>
      <div style="font-size:1.15rem; font-family:var(--font-heading);">Total de Reacción: <b>${tR}</b></div>
    `;
    s2 = `<div style="font-size:1.25rem; font-weight:bold; font-family:var(--font-heading); color:${color};">${res}</div>`;
    ds.push(generateVectorDie(6, r1, 2));
    ds.push(generateVectorDie(6, r2, 2));

  } else if (currentRollTask.type === 'retainer_reaction') {
    let r1 = Math.floor(Math.random() * 6) + 1, r2 = Math.floor(Math.random() * 6) + 1;
    bR = r1 + r2;
    tR = bR + currentRollTask.modCar;

    let res = tR <= 2 ? "Desprecio (-1 a reclutar en esta zona)" :
              tR <= 5 ? "Oferta rechazada" :
              tR <= 8 ? "Indeciso (Tira de nuevo / Negocia mejor)" :
              tR <= 11 ? "Oferta aceptada" :
              "Oferta aceptada con entusiasmo (+1 a su Lealtad)";

    let color = tR <= 2 ? "#c62828" : tR <= 5 ? "#d32f2f" : tR <= 8 ? "#856404" : "#2e7d32";

    s1 = `
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
        <span style="background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">2d6: <b>${r1} + ${r2} = ${bR}</b></span>
        ${currentRollTask.modCar !== 0 ? `<span style="background:#eef6ff; border:1px solid #0056b3; padding:2px 8px; border-radius:3px; color:#0056b3;">Mod. CAR: <b>${OSE.fS(currentRollTask.modCar)}</b></span>` : ''}
      </div>
      <div style="font-size:1.15rem; font-family:var(--font-heading);">Total de Contratación: <b>${tR}</b></div>
    `;
    s2 = `<div style="font-size:1.2rem; font-weight:bold; font-family:var(--font-heading); color:${color};">${res}</div>`;
    ds.push(generateVectorDie(6, r1, 2));
    ds.push(generateVectorDie(6, r2, 2));

  } else if (currentRollTask.type === 'morale_check') {
    let r1 = Math.floor(Math.random() * 6) + 1, r2 = Math.floor(Math.random() * 6) + 1;
    bR = r1 + r2;
    let target = currentRollTask.targetMorale;

    if (target !== null && target !== undefined) {
      let passed = (bR <= target);
      let color = passed ? "#2e7d32" : "#c62828";
      let statusText = passed
        ? `<div style="font-size:1.35rem; font-weight:bold; font-family:var(--font-heading); color:#2e7d32;">¡PASA EL CHEQUEO!</div><div style="font-size:0.9rem; margin-top:2px;">(Continúa luchando)</div>`
        : `<div style="font-size:1.35rem; font-weight:bold; font-family:var(--font-heading); color:#c62828;">¡FALLA LA MORAL!</div><div style="font-size:0.9rem; margin-top:2px;">(Huye o se rinde)</div>`;

      s1 = `
        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
          <span style="background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">2d6: <b>${r1} + ${r2} = ${bR}</b></span>
          <span style="background:#000; color:#fff; border:1px solid #000; padding:2px 8px; border-radius:3px;">Moral Obj: <b>${target}</b></span>
        </div>
        <div style="font-size:1.15rem; font-family:var(--font-heading);">Resultado: <b>${bR}</b> vs Moral <b>${target}</b></div>
      `;
      s2 = statusText;
    } else {
      s1 = `
        <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
          <span style="background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">2d6: <b>${r1} + ${r2}</b></span>
        </div>
        <div style="font-size:1.45rem; font-family:var(--font-heading); font-weight:bold;">Resultado: ${bR}</div>
      `;
      s2 = `
        <div style="font-size:0.95rem; font-family:var(--font-body); line-height:1.35; text-align:left; background:#f9f9f9; border:1px solid #ccc; padding:6px; border-radius:2px; margin-top:4px;">
          • Si <b>${bR} &le; Moral</b> del enemigo: <b>Continúa luchando</b>.<br>
          • Si <b>${bR} &gt; Moral</b> del enemigo: <b>Huye o se rinde</b>.<br>
          <span style="font-size:0.75rem; font-style:italic; color:#666; display:block; margin-top:3px; border-top:1px dashed #ddd; padding-top:2px;">Chequear ante: 1ª baja del grupo, 50% de bajas del bando, o 50% PG en monstruo solitario.</span>
        </div>
      `;
    }
    ds.push(generateVectorDie(6, r1, 2));
    ds.push(generateVectorDie(6, r2, 2));

  } else if (currentRollTask.type === 'attack' || currentRollTask.type === 'backstab') {
    const cls = getVal('char-class');
    const lvl = getNum('char-level');
    const cbt = OSE.gCombat(cls, lvl);
    const baseBA = cbt.b;
    const isM = (currentRollTask.sourceId === 'melee' || currentRollTask.type === 'backstab');
    
    const statKey = isM ? 'fue' : 'des';
    const baseStatVal = getNum('stat-' + statKey);
    const effectiveStatVal = getEffectiveStat(statKey);
    const itemStatBonus = effectiveStatVal - baseStatVal;

    const baseStatMod = OSE.gM(baseStatVal);
    const effectiveStatMod = OSE.gM(effectiveStatVal);
    const statModDiff = effectiveStatMod - baseStatMod;

    const racialMod = (!isM && cls === 'mediano') ? 1 : 0;
    const backstabMod = (currentRollTask.type === 'backstab') ? 4 : 0;
    const effAtkMod = getActiveEffectAtkBonus();
    const accBonuses = getPassiveAccessoryBonuses();

    const activeSel = document.getElementById(isM ? 'melee-weapon-select' : 'missile-weapon-select');
    const activeOpt = activeSel ? activeSel.options[activeSel.selectedIndex] : null;
    
    const wDmg = activeOpt ? activeOpt.getAttribute('data-dmg') : '0';
    const wBonus = activeOpt ? (parseInt(activeOpt.getAttribute('data-bonus')) || 0) : 0;
    const wExtraDmg = activeOpt ? (parseInt(activeOpt.getAttribute('data-extradmg')) || 0) : 0;
    const thrownType = (!isM && activeOpt) ? activeOpt.getAttribute('data-thrown') : null;
    const reqAmmo = (!isM && activeOpt) ? activeOpt.getAttribute('data-reqammo') : null;
    const currentWeaponName = activeOpt ? activeOpt.text.toLowerCase() : '';

    const totalAtkMod = baseBA + effectiveStatMod + racialMod + mod + backstabMod + effAtkMod + wBonus + accBonuses.atk;

    bR = Math.floor(Math.random() * 20) + 1;
    tR = bR + totalAtkMod;

    let as = (getVal('ac-system') === 'asc');
    let hitString = as ? `Impacta a CAA: ${tR}` : `Impacta a CAD: ${cbt.g - tR}`;
    if (bR === 20) hitString = "¡IMPACTO CRÍTICO!";
    if (bR === 1) hitString = "¡PIFIA!";

    let hS = `<div style="font-size:1.45rem; font-weight:bold; font-family:var(--font-heading); color:${bR === 20 ? 'green' : bR === 1 ? 'red' : 'inherit'};">${hitString}</div>`;

    let strikeBonus = 0;
    let strikeDiceRoll = 0;
    let activeStrike = isM ? activeEffects.find(e => e.dmgDice && currentWeaponName.includes(e.weapon)) : null;
    if (activeStrike) {
      strikeDiceRoll = Math.floor(Math.random() * 6) + 1;
      strikeBonus = strikeDiceRoll;
    }

    let dR = 0;
    let baseDmgMod = 0;
    let rolledDice = [];

    if (wDmg !== '0') {
      let tokens = wDmg.match(/([\+\-]?\s*\d+d\d+)|([\+\-]?\s*\d+)/gi);
      if (tokens) {
        tokens.forEach(tok => {
          let t = tok.replace(/\s/g, '');
          if (t.includes('d')) {
            let parts = t.match(/([\+\-]?)(\d+)d(\d+)/i);
            if (parts) {
              let sign = parts[1] === '-' ? -1 : 1;
              let dC = parseInt(parts[2]);
              let dF = parseInt(parts[3]);
              for (let i = 0; i < dC; i++) {
                let r = Math.floor(Math.random() * dF) + 1;
                dR += sign * r;
                rolledDice.push({ faces: dF, val: r });
              }
            }
          } else {
            baseDmgMod += parseInt(t);
          }
        });
      } else {
        dR = 1; rolledDice.push({ faces: 2, val: 1 });
      }
    }

    let dmgModTotal = isM ? effectiveStatMod : 0;
    let effDmg = getActiveEffectDmgBonus();
    let totalDmgBonus = dmgModTotal + effDmg + strikeBonus + wBonus + wExtraDmg + baseDmgMod + accBonuses.dmg;
    let baseDmg = wDmg !== '0' ? Math.max(1, dR + totalDmgBonus) : 0;
    let bsMult = currentRollTask.type === 'backstab' ? (parseInt(getVal('thief-backstab').replace(/\D/g, '')) || 2) : 1;
    let totalDmg = baseDmg * bsMult;

    let chips = [];
    chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">1d20: <b>${bR}</b></span>`);
    chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">BA: <b>${OSE.fS(baseBA)}</b></span>`);
    
    if (itemStatBonus !== 0) {
      chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">${isM ? 'FUE Base' : 'DES Base'} (${baseStatVal}): <b>${OSE.fS(baseStatMod)}</b></span>`);
      chips.push(`<span style="white-space:nowrap; background:#eef6ff; border:1px solid #0056b3; padding:2px 8px; border-radius:3px; color:#0056b3;">Objeto ${isM ? 'FUE' : 'DES'} (${OSE.fS(itemStatBonus)}): <b>${OSE.fS(statModDiff)} Mod</b></span>`);
    } else {
      chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod. ${isM ? 'FUE' : 'DES'} (${baseStatVal}): <b>${OSE.fS(effectiveStatMod)}</b></span>`);
    }

    if (!isM && racialMod > 0) {
      chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Raza (Mediano): <b>+1</b></span>`);
    }
    if (wBonus !== 0) chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Arma: <b>${OSE.fS(wBonus)}</b></span>`);
    if (accBonuses.atk !== 0) chips.push(`<span style="white-space:nowrap; background:#eef6ff; border:1px solid #0056b3; padding:2px 8px; border-radius:3px; color:#0056b3;">Accesorios Atq: <b>${OSE.fS(accBonuses.atk)}</b></span>`);
    if (effAtkMod !== 0) chips.push(`<span style="white-space:nowrap; background:${effAtkMod > 0 ? '#eef6ff' : '#ffebee'}; border:1px solid ${effAtkMod > 0 ? '#0056b3' : '#880000'}; padding:2px 8px; border-radius:3px;">Efectos/Fatiga: <b>${OSE.fS(effAtkMod)}</b></span>`);
    if (backstabMod > 0) chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Apuñalar: <b>+4</b></span>`);
    if (mod !== 0) chips.push(`<span style="white-space:nowrap; background:#f4f4f4; border:1px solid #ccc; padding:2px 8px; border-radius:3px;">Mod. Extra: <b>${OSE.fS(mod)}</b></span>`);

    let thrownMsg = "";
    if (thrownType && thrownType !== 'null') {
      thrownWeapons[thrownType] = (thrownWeapons[thrownType] || 0) + 1;
      updateWeapons();
      thrownMsg = `<div style="font-size:0.85rem; color:#856404; background:#fff3cd; padding:4px 6px; border-radius:3px; margin-top:5px; border:1px solid #ffeeba;">Arma arrojada: Queda en el suelo hasta que decidas recogerla o descartarla.</div>`;
    } else if (reqAmmo && reqAmmo !== 'null') {
      deductProportionalItem(reqAmmo, 1);
      thrownMsg = `<div style="font-size:0.85rem; color:#0056b3; background:#eef6ff; padding:4px 6px; border-radius:3px; margin-top:5px; border:1px solid #b8daff;">Se ha gastado <b>1 ${reqAmmo}</b> del inventario.</div>`;
    }

    s1 = `
      <div style="display:flex; flex-wrap:wrap; justify-content:center; gap:6px; margin-bottom:6px;">
        ${chips.join('')}
      </div>
      ${thrownMsg}
    `;

    let totalDiceToDisplay = 1 + rolledDice.length + (activeStrike ? 1 : 0);

    if (bR === 1) {
      s2 = `${hS}<div style="font-size:1.1rem; font-weight:normal; font-family:var(--font-body); margin:4px 0;">Ataque fallido</div>`;
      ds.push(generateVectorDie(20, bR, 1));
    } else {
      if (wDmg !== '0') {
        let staticMod = dmgModTotal + wBonus + wExtraDmg + baseDmgMod + accBonuses.dmg;
        let dieModStr = staticMod !== 0 ? ` (${OSE.fS(staticMod)})` : '';
        let strikeStr = activeStrike ? ` + Golpear: 1d6 (${strikeDiceRoll})` : '';
        let dieStr = `${wDmg}: ${dR}${dieModStr}${strikeStr}${bsMult > 1 ? ` (x${bsMult})` : ''}`;
        s2 = `${hS}<div style="font-size:1.1rem; font-weight:normal; font-family:var(--font-body); margin:4px 0;">${dieStr}</div><div style="font-size:1.45rem; font-weight:bold; font-family:var(--font-heading);">Daño: ${totalDmg}</div>`;
      } else {
        s2 = `${hS}<div style="font-size:1.1rem; font-weight:normal; font-family:var(--font-body); margin:4px 0;">Sin arma (0)</div><div style="font-size:1.45rem; font-weight:bold; font-family:var(--font-heading);">Daño: 0</div>`;
      }

      ds.push(generateVectorDie(20, bR, totalDiceToDisplay));
      rolledDice.forEach(d => {
        ds.push(generateVectorDie(d.faces, d.val, totalDiceToDisplay));
      });
      if (activeStrike) ds.push(generateVectorDie(6, strikeDiceRoll, totalDiceToDisplay));
    }

    if (activeStrike) {
      activeEffects = activeEffects.filter(e => e.id !== activeStrike.id);
      updateActiveEffectsUI();
      autoSave();
      s2 += `<div style="font-size:0.85rem; color:#880000; margin-top:5px; font-weight:normal; font-family:var(--font-body);">Efecto <i>Golpear</i> consumido.</div>`;
    }

  } else if (currentRollTask.type === 'spell') {
    let rawFormula = getVal('roll-spell-formula') || "1d6";
    let parts = rawFormula.split(/[,;\/]+/).map(p => p.trim()).filter(p => p.length > 0);
    if (parts.length === 0) parts = ["1d6"];

    let breakdownParts = [];
    let summaryParts = [];
    let totalDiceToRoll = 0;
    let grandTotalHealOrDmg = 0;
    let isHealSpell = /curar/i.test(currentRollTask.titleName || '') && !/causar/i.test(currentRollTask.titleName || '');

    parts.forEach(part => {
      let mt = part.match(/^(\d+)d(\d+)/i);
      if (mt) totalDiceToRoll += parseInt(mt[1]) || 1;
    });

    parts.forEach(part => {
      let mt = part.match(/^(\d+)d(\d+)([+\-]\d+)?\s*(.*)$/i);
      if (mt) {
        let cnt = parseInt(mt[1]), fac = parseInt(mt[2]), md = mt[3] ? parseInt(mt[3]) : 0;
        let label = mt[4] ? mt[4].trim() : "";
        let ro = [];
        for (let i = 0; i < cnt; i++) ro.push(Math.floor(Math.random() * fac) + 1);
        let partTotal = Math.max(0, ro.reduce((a, b) => a + b, 0) + md);
        grandTotalHealOrDmg += partTotal;

        let rollStr = ro.join(' + ') + (md !== 0 ? ` (${OSE.fS(md)})` : '');
        breakdownParts.push(`<b>${cnt}d${fac}${md !== 0 ? OSE.fS(md) : ''} ${label ? `(${label})` : ''}</b>: ${rollStr} = <b>${partTotal}${label ? ` ${label}` : ''}</b>`);
        summaryParts.push(`${partTotal}${label ? ` ${label}` : ''}`);

        ro.forEach(r => ds.push(generateVectorDie(fac, r, totalDiceToRoll)));
      } else {
        breakdownParts.push(`<b>${part}</b>`);
        summaryParts.push(part);
      }
    });

    s1 = `Fórmula: <b>${rawFormula}</b><br>` + breakdownParts.join('<br>');
    s2 = summaryParts.join(' | ');

    if (currentRollTask.targetRow && !currentRollTask.isScroll) {
      let cb = currentRollTask.targetRow.querySelector('input[type="checkbox"]');
      if (cb) { cb.checked = true; autoSave(); }
    }

    if (isHealSpell && grandTotalHealOrDmg > 0) {
      setTimeout(() => {
        let act = document.getElementById('result-extra-actions');
        if (act) {
          act.innerHTML = `
            <div class="flex-col align-center gap-4 mt-2" style="width:100%;">
              <span style="font-size:0.8rem; font-style:italic;">¿A quién se aplica la curación (+${grandTotalHealOrDmg} PG)?</span>
              <div class="flex gap-5 justify-center flex-wrap">
                <button type="button" class="btn-action clickable" style="background:#2e7d32; font-size:0.85rem; padding:6px 10px;" onclick="applyHealTargetChoice('self', ${grandTotalHealOrDmg})">A MI PERSONAJE (+${grandTotalHealOrDmg} PG)</button>
                <button type="button" class="btn-action clickable" style="background:#444; font-size:0.85rem; padding:6px 10px;" onclick="applyHealTargetChoice('other', ${grandTotalHealOrDmg})">A UN COMPAÑERO / OTRO</button>
              </div>
            </div>
          `;
        }
      }, 100);
    }
  }

  ds.forEach(d => ctr.innerHTML += d);
  setDisplay('dice-result-overlay', 'flex');
  setDisplay('dice-result-panel', 'none');
  ctr.querySelectorAll('.dice-vector').forEach(v => {
    v.classList.remove('dice-tumbling');
    void v.offsetWidth;
    v.classList.add('dice-tumbling');
  });

  setTimeout(() => {
    setText('result-title', currentRollTask.titleName);
    document.getElementById('result-breakdown').innerHTML = s1;
    document.getElementById('result-final').innerHTML = s2;
    document.getElementById('result-final').style.color = (!s2.includes("<div") && (s2.includes("ÉXITO") || s2.includes("CRÍTICO") || s2.includes("IMPACTO CRÍTICO"))) ? 'green' : (s2.includes("FALLO") || s2.includes("PIFIA")) ? 'red' : '';
    setDisplay('dice-result-panel', 'flex');
  }, 1100);
}


async function applyHealTargetChoice(target, amount) {
  closeDiceOverlay();
  if (target === 'self') {
    alterHP(amount);
    await showDialog('CURACIÓN APLICADA', `Has recuperado <b>+${amount} PG</b> en tu ficha.<br><br>Puntos de golpe actuales: <b>${getNum('hp-current')} / ${getNum('hp-max')}</b>.`);
  } else {
    await showDialog('CURACIÓN A TERCEROS', `Se han curado <b>+${amount} PG</b> a tu compañero o aliado seleccionado.<br><br>Tus propios puntos de golpe no han sido modificados.`);
  }
}

// Muestra en este dispositivo una tirada que ha llegado de otro participante de la mesa
// (del árbitro o de otro jugador), reproduciendo los dados ya renderizados en movimiento.
// Se usa tanto para narraciones del DM (COMBAT_NARRATIVE) como para tiradas públicas
// de otros jugadores (PEER_ROLL_BROADCAST). Las tiradas ocultas nunca llegan por aquí.
function renderIncomingDiceRoll(title, breakdown, finalResult, diceHtml) {
  const overlay = document.getElementById('dice-result-overlay');
  const ctr = document.getElementById('dice-animation-container');
  if (!overlay || !ctr) {
    if (typeof showDialog === 'function') showDialog(title || 'TIRADA', finalResult || '');
    return;
  }

  ctr.innerHTML = diceHtml || '';
  setDisplay('dice-result-overlay', 'flex');
  setDisplay('dice-result-panel', 'none');
  ctr.querySelectorAll('.dice-vector').forEach(v => {
    v.classList.remove('dice-tumbling');
    void v.offsetWidth;
    v.classList.add('dice-tumbling');
  });

  setTimeout(() => {
    setText('result-title', title || 'TIRADA');
    const bEl = document.getElementById('result-breakdown');
    const fEl = document.getElementById('result-final');
    if (bEl) bEl.innerHTML = breakdown || '';
    if (fEl) fEl.innerHTML = finalResult || '';
    // Marca este panel como "tirada recibida" (del árbitro o de otro jugador), no una
    // tirada propia. El observador genérico que reenvía al DM lo que aparece en este
    // panel (para el registro de mesa) mira este flag para no reenviar de vuelta al DM
    // su propia narración con el nombre de este jugador pegado encima — que es
    // exactamente lo que pasaba antes con el resultado de la iniciativa.
    const panelEl = document.getElementById('dice-result-panel');
    if (panelEl) panelEl.dataset.incomingRoll = '1';
    setDisplay('dice-result-panel', 'flex');
  }, 900);
}

function closeDiceOverlay() {
  if (typeof PlayerNetwork !== 'undefined' && PlayerNetwork.advanceNarrativeQueue) {
    PlayerNetwork.advanceNarrativeQueue();
  } else {
    setDisplay('dice-result-overlay', 'none');
  }
}


// ====== MODAL Y LÓGICA DE CHEQUEO DE MORAL ======
function openMoraleModal() {
  closeFreeDiceModal();
  let retainerLoyalty = OSE.gRetainerLoyalty(getEffectiveStat('car'));
  setText('morale-retainer-lbl', `Lealtad del Ayudante (CAR ${getEffectiveStat('car')}): ${retainerLoyalty}`);
  setVal('morale-target-mode', 'custom');
  onMoraleTargetModeChange();
  setDisplay('morale-modal', 'flex');
}

function closeMoraleModal() {
  setDisplay('morale-modal', 'none');
}

function onMoraleTargetModeChange() {
  let mode = getVal('morale-target-mode');
  setDisplay('morale-score-container', mode === 'custom' ? 'flex' : 'none');
  setDisplay('morale-retainer-info', mode === 'retainer' ? 'flex' : 'none');
}

function executeMoraleRoll() {
  let mode = getVal('morale-target-mode');
  let targetMorale = null;

  if (mode === 'custom') {
    targetMorale = getNum('morale-score-val');
    if (targetMorale < 2) targetMorale = 2;
    if (targetMorale > 12) targetMorale = 12;
  } else if (mode === 'retainer') {
    targetMorale = OSE.gRetainerLoyalty(getEffectiveStat('car'));
  }

  closeMoraleModal();
  currentRollTask = {
    type: 'morale_check',
    titleName: mode === 'retainer' ? 'CHEQUEO DE MORAL / LEALTAD SIRVIENTE' : 'CHEQUEO DE MORAL (2d6)',
    targetMorale: targetMorale
  };
  executeRoll();
}

// ====== MODAL DE EXPORTACIÓN ======
function openExportModal() { setDisplay('export-modal', 'flex'); }
function closeExportModal() { setDisplay('export-modal', 'none'); }
function triggerPrint() { closeExportModal(); window.print(); }
function triggerPDF() { closeExportModal(); window.print(); }
function triggerJSON() { closeExportModal(); exportData(); }

// ====== GUARDADO, EXPORTACIÓN E IMPORTACIÓN ======
function getSaveData() {
  const d = {};
  document.querySelectorAll('input[id], select[id], textarea[id]').forEach(e => {
    d[e.id] = e.type === 'checkbox' ? e.checked : e.value;
  });
  d.inv = [];
  document.querySelectorAll('#equipment-items-list .item-row').forEach(r => {
    let textInput = r.querySelector('input[type="text"]');
    let numInput = r.querySelector('input[type="number"]');
    let equipCb = r.querySelector('.item-equip-cb');
    if (textInput && numInput) {
      d.inv.push({
        n: textInput.value,
        w: numInput.value,
        eq: equipCb ? equipCb.checked : true
      });
    }
  });
  d.sp = {};
  for (let l = 1; l <= 6; l++) {
    ['arcane', 'divine'].forEach(t => {
      let lst = document.getElementById(`${t}-list-${l}`);
      if (lst) {
        d.sp[`${t}-${l}`] = [];
        lst.querySelectorAll('.spell-row').forEach(r => {
          let cb = r.querySelector('input[type="checkbox"]');
          d.sp[`${t}-${l}`].push({ n: r.getAttribute('data-dbname'), p: cb ? cb.checked : false, rev: (r.getAttribute('data-rev') === 'true') });
        });
      }
    });
  }
  d.thrown = thrownWeapons;
  d.effects = activeEffects;
  d.hpHistory = hpHistory;
  d.baseRolledHP = baseRolledHP;
  d.languagesFixed = languagesFixed;
  d.trackerSettings = trackerSettings;
  d.trackerData = trackerData;
  d.combatZone = combatState.zone;
  return d;
}

function applySaveData(d) {
  if (!d) return;
  if (d['coin-gp'] !== undefined) { d['coin-mo'] = d['coin-gp']; delete d['coin-gp']; }
  if (d['coin-sp'] !== undefined) { d['coin-ml'] = d['coin-sp']; delete d['coin-sp']; }
  if (d['coin-cp'] !== undefined) { d['coin-mc'] = d['coin-cp']; delete d['coin-cp']; }

  if (d['char-class']) {
    setVal('char-class', d['char-class']);
    updateLevelDropdown();
  }

  Object.keys(d).forEach(k => {
    if (!['inv', 'sp', 'thrown', 'effects', 'hpHistory', 'languagesFixed', 'baseRolledHP', 'trackerSettings', 'trackerData'].includes(k)) {
      let e = document.getElementById(k);
      if (e) { e.type === 'checkbox' ? e.checked = d[k] : e.value = d[k]; }
    }
  });

  let l = document.getElementById('equipment-items-list');
  if (l && d.inv) {
    l.innerHTML = '';
    d.inv.forEach(i => {
      addEquipmentRow(i.n, i.w, false, i.eq !== undefined ? i.eq : true);
    });
  }

  if (d.sp) {
    for (let lv = 1; lv <= 6; lv++) {
      ['arcane', 'divine'].forEach(t => {
        let lst = document.getElementById(`${t}-list-${lv}`);
        if (lst && d.sp[`${t}-${lv}`]) {
          lst.innerHTML = '';
          d.sp[`${t}-${lv}`].forEach(s => {
            let row = createSpellRow(s.n, s.p, s.rev || false);
            if (row) lst.appendChild(row);
          });
        }
      });
    }
  }

  thrownWeapons = d.thrown || {};
  activeEffects = d.effects || [];
  hpHistory = d.hpHistory || {};
  baseRolledHP = d.baseRolledHP || getNum('hp-max') || 0;
  languagesFixed = d.languagesFixed || false;
  trackerSettings = d.trackerSettings || { mode: 'floating', encounterFreq: 2, earlyWarning: true, freeDiceEnabled: true };
  trackerData = d.trackerData || { fatigue: 0, encounter: 0, torchActive: false, torchTurns: 6, lanternActive: false, lanternTurns: 0 };
  if (d.combatZone !== undefined) combatState.zone = d.combatZone;

  runAutoCalculations(false);
  applyStatsFixedState();
  updateThrownRecoveryUI();
  updateActiveEffectsUI();
  applyTrackerSettings();
  updateTimeUI();
}

function autoSave() {
  if (blockAutoSave) return;
  try {
    localStorage.setItem('ose_char', JSON.stringify(getSaveData()));
  } catch (e) {
    // Espacio lleno: no interrumpe la acción en curso.
  }
}

function exportData() {
  let d = getSaveData(), b = new Blob([JSON.stringify(d)], { type: 'application/json' }), a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = `Personaje_${d['char-name'] ? d['char-name'] : 'OSE'}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

function importData(e) {
  let f = e.target.files[0];
  if (!f) return;
  let r = new FileReader();
  r.onload = async (ev) => {
    try {
      applySaveData(JSON.parse(ev.target.result));
      autoSave();
      await showDialog('AVISO', 'Personaje cargado correctamente.');
    } catch (er) {
      await showDialog('ERROR', 'Archivo JSON inválido.');
    }
  };
  r.readAsText(f);
}

async function resetSheet() {
  if (await showDialog('ATENCIÓN', '¿Borrar ficha actual?\nSe perderán todos los datos no exportados.', true)) {
    localStorage.removeItem('ose_char');
    location.reload();
  }
}

function dSetup() {
  updateLevelDropdown();
  runAutoCalculations(true);
  updateInventoryDerived();
  applyStatsFixedState();
  updateThrownRecoveryUI();
  updateActiveEffectsUI();
  applyTrackerSettings();
  updateTimeUI();
  updateStatColorsDirectSheet();
  updateStatBonusChipsDirectSheet();
  autoSave();
}

// ====== ICONOS VECTORIALES B&W (FASES DEL DÍA) ======
function getTimePhaseSVG(hour) {
  if (hour >= 6 && hour < 12) {
    return {
      label: 'MAÑANA',
      svg: `<svg class="time-phase-icon" viewBox="0 0 24 24"><path d="M12 2v4M4.93 10.93l2.83-2.83M19.07 10.93l-2.83-2.83M2 18h20M7 18a5 5 0 0 1 10 0"/></svg>`
    };
  } else if (hour >= 12 && hour < 16) {
    return {
      label: 'MEDIODÍA',
      svg: `<svg class="time-phase-icon" viewBox="0 0 24 24"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>`
    };
  } else if (hour >= 16 && hour < 20) {
    return {
      label: 'TARDE',
      svg: `<svg class="time-phase-icon" viewBox="0 0 24 24"><path d="M12 10v4M4.93 7.07l2.83 2.83M19.07 7.07l-2.83 2.83M2 18h20M7 18a5 5 0 0 1 10 0"/></svg>`
    };
  } else {
    return {
      label: 'NOCHE',
      svg: `<svg class="time-phase-icon" viewBox="0 0 24 24"><path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/></svg>`
    };
  }
}

// ====== ACTUALIZACIÓN DE UI Y CASILLAS (CICLO HORARIO) ======
function updateTimeUI() {
  let clock = document.getElementById('time-clock');
  if (!clock) return;

  let [hh] = clock.value.split(':').map(Number);
  let phase = getTimePhaseSVG(hh);

  setText('time-phase-label', phase.label);
  let iconCont = document.getElementById('time-phase-container');
  if (iconCont) iconCont.innerHTML = phase.svg;

  let activeVisualCount = 0;
  if (trackerData.fatigue > 0) {
    activeVisualCount = (trackerData.fatigue % 6 === 0) ? 6 : (trackerData.fatigue % 6);
  }

  for (let i = 1; i <= 6; i++) {
    let box = document.getElementById('tbox-' + i);
    if (!box) continue;
    box.classList.remove('active', 'exhausted');
    box.innerText = (i === 6) ? '! 6' : i;

    if (activeVisualCount >= i) {
      box.classList.add('active');
      box.innerText = (i === 6) ? '! ✓' : `✓ ${i}`;
    }
    if (trackerData.fatigue >= 6) {
      box.classList.add('exhausted');
    }
  }

  document.querySelectorAll('#equipment-items-list .item-row').forEach(row => {
    let textInput = row.querySelector('input[type="text"]');
    if (!textInput) return;
    let name = textInput.value;
    let isTorch = isTorchItem(name);
    let isLantern = isLanternItem(name);

    if (isTorch || isLantern) {
      let lightType = isTorch ? 'torch' : 'lantern';
      let cb = row.querySelector('.item-light-cb');
      let badge = row.querySelector('.light-turns-badge');
      let isActive = isTorch ? trackerData.torchActive : trackerData.lanternActive;
      let turns = isTorch ? `${trackerData.torchTurns}/6T` : `${trackerData.lanternTurns}/24T`;

      if (cb) cb.checked = isActive;
      if (badge) {
        badge.innerText = `${turns} ↺`;
        badge.style.background = isActive ? '#000' : '#666';
      }
    }
  });
}

function onManualTimeChange() {
  updateTimeUI();
  autoSave();
}

// ====== GESTIÓN DE TIEMPO Y ACCIONES ======
function applyShortRestFromAlert() {
  advanceTurnAction('rest', false);
  renderTurnAlertModal([
    { text: 'Has realizado un <b>Descanso Corto</b> (+10 min). La fatiga se ha restablecido a 0.', type: 'yellow' }
  ]);
}

async function advanceTurnAction(action, showModal = false) {
  if (isTableConnected()) {
    if (action === 'hour') {
      const ok = await showDialog('DESCANSO ASINCRONO', 'Deseas descansar 1 hora?', true);
      if (ok) PlayerNetwork.declareSleep(1);
      return;
    }

    if (typeof PlayerNetwork.flashHourglassButton === 'function') {
      PlayerNetwork.flashHourglassButton(true);
    }
    PlayerNetwork.requestTimeAdvance(action);
    await showDialog('VOTO ENVIADO', 'Esperando al resto del grupo...');
    return;
  }
  
  let clock = document.getElementById('time-clock');
  let day = document.getElementById('time-day');
  if (!clock || !day) return;

  let [hh, mm] = clock.value.split(':').map(Number);
  let totalMins = hh * 60 + mm;

  let turnsPassed = 0;
  let checkEncounter = 0;

  if (action === 'explore') {
    totalMins += 10;
    turnsPassed = 1;
    trackerData.fatigue += 1;
    trackerData.encounter += 1;

    let freq = parseInt(trackerSettings.encounterFreq) || 0;
    if (freq > 0 && trackerData.encounter >= freq) {
      checkEncounter = 1;
      trackerData.encounter = 0;
    }
  } else if (action === 'rest') {
    totalMins += 10;
    turnsPassed = 1;
    trackerData.fatigue = 0;
    trackerData.encounter += 1;

    let freq = parseInt(trackerSettings.encounterFreq) || 0;
    if (freq > 0 && trackerData.encounter >= freq) {
      checkEncounter = 1;
      trackerData.encounter = 0;
    }
  } else if (action === 'hour') {
    totalMins += 60;
    turnsPassed = 6;
    trackerData.fatigue = 0;
    let freq = parseInt(trackerSettings.encounterFreq) || 0;
    if (freq > 0) checkEncounter = Math.floor(6 / freq);
    trackerData.encounter = 0;
  }

  let newDays = Math.floor(totalMins / (24 * 60));
  totalMins = totalMins % (24 * 60);
  if (newDays > 0) day.value = parseInt(day.value) + newDays;
  clock.value = String(Math.floor(totalMins / 60)).padStart(2, '0') + ':' + String(totalMins % 60).padStart(2, '0');

  let alerts = [];

  // Descuento de Luces
  if (trackerData.torchActive && trackerData.torchTurns > 0) {
    trackerData.torchTurns = Math.max(0, trackerData.torchTurns - turnsPassed);
    if (trackerData.torchTurns === 0) {
      trackerData.torchActive = false;
      alerts.push({ text: '¡La <b>Antorcha</b> se ha consumido por completo y se ha apagado!', type: 'red' });
    } else if (trackerData.torchTurns === 1 && trackerSettings.earlyWarning) {
      alerts.push({ text: 'Aviso de Luz: A la <b>Antorcha</b> le queda solo 1 turno de vida.', type: 'yellow' });
    }
  }

  if (trackerData.lanternActive && trackerData.lanternTurns > 0) {
    trackerData.lanternTurns = Math.max(0, trackerData.lanternTurns - turnsPassed);
    if (trackerData.lanternTurns === 0) {
      trackerData.lanternActive = false;
      alerts.push({ text: '¡La <b>Linterna</b> se ha quedado sin aceite y se ha apagado!', type: 'red' });
    } else if (trackerData.lanternTurns === 1 && trackerSettings.earlyWarning) {
      alerts.push({ text: 'Aviso de Luz: A la <b>Linterna</b> le queda solo 1 turno de aceite.', type: 'yellow' });
    }
  }

  // Descuento de Conjuros y Efectos Temporales
  let remainingEffects = [];
  activeEffects.forEach(eff => {
    // Los efectos con duración en asaltos/rondas no caducan aquí: los turnos de
    // exploración no son la misma unidad que los asaltos de combate. Esos se
    // descuentan aparte al recibir un aviso de asalto resuelto (ver multiplayer.js).
    if (eff.unit === 'rounds') {
      remainingEffects.push(eff);
    } else if (eff.duration !== null && eff.duration !== undefined) {
      eff.duration -= turnsPassed;
      if (eff.duration <= 0) {
        alerts.push({ text: `El efecto/conjuro <b>${eff.name}</b> se ha agotado y se ha disipado.`, type: 'red' });
      } else {
        if (eff.duration === 1 && trackerSettings.earlyWarning) {
          alerts.push({ text: `Aviso de Magia: Al efecto <b>${eff.name}</b> le queda solo 1 turno.`, type: 'yellow' });
        }
        remainingEffects.push(eff);
      }
    } else {
      remainingEffects.push(eff);
    }
  });
  activeEffects = remainingEffects.filter(e => e.duration === null || e.duration === undefined || e.duration > 0);
  updateActiveEffectsUI();

  // Alertas de Encuentros (GRIS)
  if (checkEncounter > 0) {
    alerts.push({ text: `Comprobar <b>Encuentros Aleatorios</b>: Tira <b>${checkEncounter}d6</b> (Un 1 suele indicar encuentro).`, type: 'grey' });
  }

  // Alertas de Fatiga (ROJO para agotamiento activo, AMARILLO para aviso de turno 5)
  if (trackerData.fatigue >= 6) {
    alerts.push({ text: '¡AGOTAMIENTO! Has superado 5 turnos seguidos de actividad. Sufres <b>-1 al ataque y al daño</b> hasta realizar un Descanso Corto.', type: 'red' });
  } else if (trackerData.fatigue === 5 && trackerSettings.earlyWarning && action === 'explore') {
    alerts.push({ text: 'Aviso de fatiga: Llevas 5 turnos de actividad. Se recomienda usar el próximo turno para un Descanso Corto.', type: 'yellow' });
  }

  updateTimeUI();
  runAutoCalculations(false);
  autoSave();

  if (showModal) {
    renderTurnAlertModal(alerts);
  }
}

// ====== INTERRUPTORES DE LUZ ======
async function toggleLight(type, inputElement) {
  let isChecked = inputElement ? inputElement.checked : !trackerData[`${type}Active`];

  if (type === 'torch') {
    if (isChecked) {
      if (!hasItemInInventory('antorcha')) {
        await showDialog('SIN ANTORCHAS', 'No tienes ninguna antorcha en el inventario.');
        if (inputElement) inputElement.checked = false;
        return;
      }
      if (trackerData.torchTurns <= 0) {
        await showDialog('ANTORCHA AGOTADA', 'Esta antorcha ya se ha consumido. Pulsa el botón de recarga (↺) para encender una nueva.');
        if (inputElement) inputElement.checked = false;
        return;
      }
    }
    trackerData.torchActive = isChecked;
  } else if (type === 'lantern') {
    if (isChecked) {
      if (!hasItemInInventory('linterna')) {
        await showDialog('SIN LINTERNA', 'No tienes una linterna en el inventario.');
        if (inputElement) inputElement.checked = false;
        return;
      }
      if (trackerData.lanternTurns <= 0) {
        if (!hasItemInInventory('aceite')) {
          await showDialog('SIN ACEITE', 'No tienes frascos de aceite en el inventario para recargar la linterna.');
          if (inputElement) inputElement.checked = false;
          return;
        }
        await showDialog('LINTERNA VACÍA', 'La linterna no tiene aceite. Pulsa el botón de recarga (↺) para rellenarla.');
        if (inputElement) inputElement.checked = false;
        return;
      }
    }
    trackerData.lanternActive = isChecked;
  }
  updateTimeUI();
  autoSave();
}

async function refillLight(type) {
  if (type === 'torch') {
    if (!hasItemInInventory('antorcha')) {
      await showDialog('SIN ANTORCHAS', 'No tienes antorchas en el inventario para encender.');
      return;
    }
    if (await showDialog('NUEVA ANTORCHA', '¿Encender una nueva Antorcha (6 turnos de luz)?\nSe descontará 1 antorcha y su peso proporcional de tu inventario.', true)) {
      deductProportionalItem('antorcha', 1);
      trackerData.torchTurns = 6;
      trackerData.torchActive = true;
      updateInventoryDerived();
      updateTimeUI();
      autoSave();
    }
  } else if (type === 'lantern') {
    if (!hasItemInInventory('linterna')) {
      await showDialog('SIN LINTERNA', 'No tienes una linterna en el inventario.');
      return;
    }
    if (!hasItemInInventory('aceite')) {
      await showDialog('SIN ACEITE', 'No tienes frascos de aceite en el inventario para rellenar la linterna.');
      return;
    }
    if (await showDialog('ACEITE DE LINTERNA', '¿Rellenar la linterna con 1 frasco de aceite (24 turnos)?\nSe descontará 1 frasco de aceite (10 mo) de tu inventario.', true)) {
      deductProportionalItem('aceite', 1);
      trackerData.lanternTurns = 24;
      trackerData.lanternActive = true;
      updateInventoryDerived();
      updateTimeUI();
      autoSave();
    }
  }
}

// ====== BOTÓN FLOTANTE RELOJ DE ARENA Y AVISO ======
function onHourglassFABClick() {
  advanceTurnAction('explore', true);
}

function renderTurnAlertModal(alerts) {
  let clock = document.getElementById('time-clock');
  let day = document.getElementById('time-day');
  let [hh] = clock.value.split(':').map(Number);
  let phase = getTimePhaseSVG(hh);

  setText('alert-time-display', `Día ${day.value} — ${clock.value}`);
  document.getElementById('alert-phase-container').innerHTML = `${phase.svg}<span style="font-family:var(--font-heading); font-size:0.8rem; font-weight:bold;">${phase.label}</span>`;

  let activeVisualCount = 0;
  if (trackerData.fatigue > 0) {
    activeVisualCount = (trackerData.fatigue % 6 === 0) ? 6 : (trackerData.fatigue % 6);
  }

  for (let i = 1; i <= 6; i++) {
    let abox = document.getElementById('atbox-' + i);
    if (!abox) continue;
    abox.classList.remove('active', 'exhausted');
    abox.innerText = (i === 6) ? '! 6' : i;

    if (activeVisualCount >= i) {
      abox.classList.add('active');
      abox.innerText = (i === 6) ? '! ✓' : `✓ ${i}`;
    }
    if (trackerData.fatigue >= 6) {
      abox.classList.add('exhausted');
    }
  }

  let lightsTxt = [];
  if (trackerData.torchActive) lightsTxt.push(`Antorcha: ${trackerData.torchTurns}/6 T`);
  if (trackerData.lanternActive) lightsTxt.push(`Linterna: ${trackerData.lanternTurns}/24 T`);
  
  let hasMagicLight = activeEffects.some(e => e.name.toLowerCase().includes('luz') && e.duration > 0);
  let lightsBox = document.getElementById('alert-lights-status');
  
  if (lightsTxt.length > 0) {
    lightsBox.style.display = 'block';
    lightsBox.innerHTML = `<b>LUCES ENCENDIDAS:</b> ${lightsTxt.join(' | ')}`;
  } else if (hasMagicLight) {
    lightsBox.style.display = 'none';
  } else {
    lightsBox.style.display = 'block';
    lightsBox.innerHTML = `<b>LUCES:</b> Todas apagadas`;
  }

  let spellsTxt = [];
  activeEffects.forEach(e => {
    if (e.duration && e.duration > 0) spellsTxt.push(`${e.name} (${e.duration} T)`);
  });
  let spellBox = document.getElementById('alert-spells-status');
  if (spellBox) {
    if (spellsTxt.length > 0) {
      spellBox.style.display = 'block';
      spellBox.innerHTML = `<b>MAGIA / EFECTOS:</b> ${spellsTxt.join(' | ')}`;
    } else {
      spellBox.style.display = 'none';
    }
  }

  let msgList = document.getElementById('alert-messages-list');
  if (msgList) {
    msgList.innerHTML = '';
  
  let currentWeight = parseInt(document.getElementById('total-weight-display').innerText) || 0;
  if (currentWeight > 1600) {
    alerts.unshift({ text: '¡SOBRECARGA EXTREMA! Tu peso supera las 1600 mo. <b>Tu movimiento es 0 y no puedes avanzar</b>.', type: 'red' });
  }

    alerts.forEach(a => {
      let div = document.createElement('div');
      let colorType = (typeof a === 'object' && a.type) ? a.type : 'grey';
      div.className = `alert-msg alert-msg-${colorType}`;
      div.innerHTML = (typeof a === 'object' && a.text) ? a.text : a;
      msgList.appendChild(div);
    });
  }

  setDisplay('turn-alert-modal', 'flex');
}

function closeTurnAlert() {
  setDisplay('turn-alert-modal', 'none');
}

// ====== MODAL DE AJUSTES ======
function openSettingsModal() {
  setVal('cfg-tracker-mode', trackerSettings.mode || 'floating');
  setVal('cfg-encounter-freq', trackerSettings.encounterFreq !== undefined ? trackerSettings.encounterFreq : 2);
  let wCb = document.getElementById('cfg-early-warning');
  if (wCb) wCb.checked = (trackerSettings.earlyWarning !== false);
  let dCb = document.getElementById('cfg-free-dice');
  if (dCb) dCb.checked = (trackerSettings.freeDiceEnabled !== false);
  setDisplay('settings-modal', 'flex');
}

function closeSettingsModal() {
  setDisplay('settings-modal', 'none');
}

function saveSettingsModal() {
  trackerSettings.mode = getVal('cfg-tracker-mode');
  trackerSettings.encounterFreq = parseInt(getVal('cfg-encounter-freq')) || 0;
  trackerSettings.earlyWarning = document.getElementById('cfg-early-warning').checked;
  trackerSettings.freeDiceEnabled = document.getElementById('cfg-free-dice').checked;

  applyTrackerSettings();
  closeSettingsModal();
  autoSave();
}

function applyTrackerSettings() {
  let mode = trackerSettings.mode || 'floating';
  let fabHourglass = document.getElementById('fab-hourglass');
  let secTracker = document.getElementById('sec-time-tracker');
  let fabDice = document.getElementById('fab-dice');

  if (mode === 'floating') {
    if (fabHourglass) fabHourglass.style.display = 'flex';
    if (secTracker) secTracker.style.display = 'none';
  } else if (mode === 'fixed') {
    if (fabHourglass) fabHourglass.style.display = 'none';
    if (secTracker) secTracker.style.display = 'block';
  } else if (mode === 'both') {
    if (fabHourglass) fabHourglass.style.display = 'flex';
    if (secTracker) secTracker.style.display = 'block';
  } else {
    if (fabHourglass) fabHourglass.style.display = 'none';
    if (secTracker) secTracker.style.display = 'none';
  }

  if (fabDice) {
    fabDice.style.display = (trackerSettings.freeDiceEnabled !== false) ? 'flex' : 'none';
  }

  updateLightSourceVisibility();
}

// ====== LANZADOR LIBRE DE DADOS (MODAL PERSISTENTE) ======
function openFreeDiceModal() { setDisplay('free-dice-modal', 'flex'); }
function closeFreeDiceModal() { setDisplay('free-dice-modal', 'none'); }

function rollInstantFreeDie(faces) {
  currentRollTask = {
    type: 'spell',
    sourceId: null,
    titleName: `TIRADA: 1d${faces}`,
    targetRow: null
  };
  setVal('roll-spell-formula', `1d${faces}`);
  executeRoll();
}

function clearFreeDiceFormula() {
  setVal('free-dice-formula', '');
}

function rollFreeDiceFormula() {
  let formula = getVal('free-dice-formula').trim();
  if (!formula) formula = '1d20';

  currentRollTask = {
    type: 'spell',
    sourceId: null,
    titleName: `FÓRMULA (${formula})`,
    targetRow: null
  };
  setVal('roll-spell-formula', formula);
  executeRoll();
}

// ====== TIRADAS ESPECIALES OSE (REACCIONES Y MORAL) ======
function rollMonsterReaction() {
  const modCar = OSE.gM(getEffectiveStat('car'));
  currentRollTask = { type: 'monster_reaction', titleName: 'REACCIÓN DEL MONSTRUO / ENCUENTRO', modCar };
  executeRoll();
}

function rollRetainerReaction() {
  const modCar = OSE.gM(getEffectiveStat('car'));
  currentRollTask = { type: 'retainer_reaction', titleName: 'REACCIÓN DEL SOLICITANTE / SIRVIENTE', modCar };
  executeRoll();
}

// ====== ATAJOS DE TECLADO (TECLA ENTER PARA PC) ======
document.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    let diceOverlay = document.getElementById('dice-result-overlay');
    if (diceOverlay && diceOverlay.style.display === 'flex') {
      closeDiceOverlay();
      e.preventDefault();
      return;
    }

    let turnAlertModal = document.getElementById('turn-alert-modal');
    if (turnAlertModal && turnAlertModal.style.display === 'flex') {
      closeTurnAlert();
      e.preventDefault();
      return;
    }

    let customDialog = document.getElementById('custom-dialog-modal');
    if (customDialog && customDialog.style.display === 'flex') {
      closeDialog(true);
      e.preventDefault();
      return;
    }

    let preRollModal = document.getElementById('pre-roll-modal');
    if (preRollModal && preRollModal.style.display === 'flex') {
      executeRoll();
      e.preventDefault();
      return;
    }

    let moraleModal = document.getElementById('morale-modal');
    if (moraleModal && moraleModal.style.display === 'flex') {
      executeMoraleRoll();
      e.preventDefault();
      return;
    }

    let freeDiceModal = document.getElementById('free-dice-modal');
    if (freeDiceModal && freeDiceModal.style.display === 'flex') {
      if (document.activeElement && document.activeElement.id === 'free-dice-formula') {
        rollFreeDiceFormula();
        e.preventDefault();
        return;
      }
    }

    let settingsModal = document.getElementById('settings-modal');
    if (settingsModal && settingsModal.style.display === 'flex') {
      saveSettingsModal();
      e.preventDefault();
      return;
    }
  }
});

// ====== INICIALIZACIÓN ======
document.addEventListener('DOMContentLoaded', () => {
  document.addEventListener('input', autoSave);
  document.addEventListener('change', autoSave);
  let s = localStorage.getItem('ose_char');
  if (s) {
    document.getElementById('wizard-overlay').style.display = 'none';
    document.getElementById('main-sheet').style.display = 'block';
    try {
      applySaveData(JSON.parse(s));
      updateStatBonusChipsDirectSheet();
      updateStatColorsDirectSheet();
    } catch (e) {
      dSetup();
    }
  } else {
    blockAutoSave = true;
    document.getElementById('wizard-overlay').style.display = 'flex';
    dSetup();
  }
});
