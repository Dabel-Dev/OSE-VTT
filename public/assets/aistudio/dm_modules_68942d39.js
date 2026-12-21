/* ============================================================
   MÓDULOS JERÁRQUICOS, BESTIARIO Y COMPENDIO DE TESOROS (DM) - OSE
   ============================================================ */

var DMModules = (function() {

  const CATEGORIES = [
    { id: "cat_humanoides", label: "Humanoides y PNJ", key: "humanoides" },
    { id: "cat_animales", label: "Animales y Bestias", key: "animales" },
    { id: "cat_nomuertos", label: "No Muertos", key: "nomuertos" },
    { id: "cat_monstruos", label: "Monstruos y Dragones", key: "monstruos" },
    { id: "cat_acuaticos", label: "Acuáticos y Marinos", key: "acuaticos" },
    { id: "cat_magicos", label: "Mágicos y Elementales", key: "magicos" }
  ];

  const TREASURE_CATEGORIES = [
    { label: "Todos", key: "all" },
    { label: "Armaduras y Escudos", key: "armadura" },
    { label: "Armas", key: "arma" },
    { label: "Espadas Mágicas", key: "espada" },
    { label: "Pociones", key: "pocion" },
    { label: "Anillos", key: "anillo" },
    { label: "Varas y Bastones", key: "baston" },
    { label: "Varitas", key: "varita" },
    { label: "Pergaminos y Mapas", key: "pergamino" },
    { label: "Misceláneos", key: "objeto_miscelaneo" }
  ];

  let favoriteLists = {
    "all": { name: "Bestiario Completo (Todas las categorías)", monsters: [] }
  };
  let currentActiveList = "all";
  let currentParsedModule = null;

  function normalizeText(str) {
    return (str || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  }

  function matchCategory(monsterName, categoryKey) {
    const n = normalizeText(monsterName);

    switch (categoryKey) {
      case "humanoides":
        return n.includes("acolito") || n.includes("bandido") || n.includes("bandolero") || 
               n.includes("berserker") || n.includes("bucanero") || n.includes("clarividente") || 
               n.includes("comerciante") || n.includes("enano") || n.includes("elfo") || 
               n.includes("fanatico") || n.includes("gnomo") || n.includes("goblin") || 
               n.includes("gnoll") || n.includes("hobgoblin") || n.includes("hombre lagarto") || 
               n.includes("humano") || n.includes("kobold") || n.includes("mediano") || 
               n.includes("mercader") || n.includes("minotauro") || n.includes("neandertal") || 
               n.includes("noble") || n.includes("nomada") || n.includes("ogro") || 
               n.includes("orco") || n.includes("osgo") || n.includes("pirata") || 
               n.includes("troglodita") || n.includes("veterano");

      case "animales":
        return n.includes("abeja") || n.includes("manada") || n.includes("arana") || 
               n.includes("tarantela") || n.includes("viuda") || n.includes("caballo") || 
               n.includes("camello") || n.includes("ciempi") || n.includes("comadreja") || 
               n.includes("elefante") || n.includes("enjambre") || n.includes("escarabajo") || 
               n.includes("escorpion") || n.includes("estegosaurio") || n.includes("estirge") || 
               n.includes("babuino") || n.includes("leon") || n.includes("pantera") || 
               n.includes("puma") || n.includes("tigre") || n.includes("halcon") || 
               n.includes("hormiga") || n.includes("huron") || n.includes("jabali") || 
               n.includes("camaleon") || n.includes("draco") || n.includes("geco") || 
               n.includes("tuatara") || n.includes("langosta") || n.includes("lobo") || 
               n.includes("huargo") || n.includes("mastodonte") || n.includes("mosca") || 
               n.includes("mula") || n.includes("murcielago") || n.includes("musarana") || 
               n.includes("oso") || n.includes("pteranodon") || n.includes("pterodactilo") || 
               n.includes("rata") || n.includes("rinoceronte") || n.includes("sapo") || 
               n.includes("cascabel") || n.includes("cobra") || n.includes("piton") || 
               n.includes("vibora") || n.includes("titanoterio") || n.includes("triceratops") || 
               n.includes("tyrannosaurus") || n.includes("simio");

      case "nomuertos":
        return n.includes("esqueleto") || n.includes("zombi") || n.includes("necrofago") || 
               n.includes("espectro") || n.includes("fantasma") || n.includes("momia") || 
               n.includes("sombra") || n.includes("throghrin") || n.includes("tumulario") || 
               n.includes("vampiro");

      case "monstruos":
        return n.includes("basilisco") || n.includes("distorsionadora") || n.includes("ciclope") || 
               n.includes("cocatriz") || (n.includes("dragon") && !n.includes("marino")) || 
               n.includes("gargola") || n.includes("gigante") || n.includes("gorgona") || 
               n.includes("grifo") || n.includes("guiverno") || n.includes("carronero") || 
               n.includes("purpura") || n.includes("harpia") || n.includes("hidra") || 
               n.includes("hipogrifo") || n.includes("hombre-") || n.includes("manticora") || 
               n.includes("corrosivo") || n.includes("quimera") || n.includes("rhagodessa") || 
               n.includes("roc") || n.includes("treant") || n.includes("troll") || 
               n.includes("unicornio");

      case "acuaticos":
        return n.includes("cachalote") || n.includes("narval") || n.includes("orca") || 
               n.includes("calamar") || n.includes("cangrejo") || n.includes("cocodrilo") || 
               n.includes("dragon marino") || n.includes("esturion") || n.includes("lubina") || 
               n.includes("pez") || n.includes("pirana") || n.includes("siluro") || 
               n.includes("pulpo") || n.includes("sanguijuela") || n.includes("serpiente marina") || 
               n.includes("sierpe marina") || n.includes("termita") || n.includes("tiburon") || 
               n.includes("tortuga") || n.includes("triton") || n.includes("nixie");

      case "magicos":
        return n.includes("acechador") || n.includes("chillon") || n.includes("cieno") || 
               n.includes("cubo") || n.includes("jalea") || n.includes("lodo") || 
               n.includes("moho") || n.includes("djinni") || n.includes("efreeti") || 
               n.includes("elemental") || n.includes("doppelganger") || n.includes("driade") || 
               n.includes("estatua") || n.includes("golem") || n.includes("hada") || 
               n.includes("infierno") || n.includes("intermitente") || n.includes("pixie") || 
               n.includes("salamandra");

      default:
        return false;
    }
  }

  function renderBestiaryAccordion(filterQuery = "") {
    const container = document.getElementById('bestiary-categories-accordion');
    if (!container) return;

    container.innerHTML = '';

    if (typeof window.BESTIARIO_DB === 'undefined' || !window.BESTIARIO_DB.todos) {
      container.innerHTML = '<div style="padding:10px; color:red;">Error: bestiario_data.js no cargado.</div>';
      return;
    }

    const allMonsters = window.BESTIARIO_DB.todos;
    const lowerQuery = filterQuery ? normalizeText(filterQuery.trim()) : '';

    let activePool = allMonsters;
    if (currentActiveList !== "all" && favoriteLists[currentActiveList]) {
      const favNames = favoriteLists[currentActiveList].monsters;
      activePool = allMonsters.filter(m => favNames.includes(m.nombre));
    }

    CATEGORIES.forEach(cat => {
      const categoryMonsters = activePool.filter(m => {
        const matchesCat = matchCategory(m.nombre, cat.key);
        const matchesSearch = !lowerQuery || normalizeText(m.nombre).includes(lowerQuery);
        return matchesCat && matchesSearch;
      });

      if (categoryMonsters.length === 0 && lowerQuery) return;

      const block = document.createElement('div');
      block.className = 'bestiary-category-block';

      let monsterRowsHtml = '';
      categoryMonsters.forEach(m => {
        const safeName = m.nombre.replace(/'/g, "\\'").replace(/"/g, "&quot;");
        monsterRowsHtml += `
          <div class="monster-entry-row">
            <span style="font-weight:bold; font-size:0.9rem; flex:1;">${m.nombre}</span>
            <span class="trait-badge" style="font-size:0.7rem;">CA ${m.ca}</span>
            <span class="trait-badge" style="font-size:0.7rem; background:#444;">${m.dg}</span>
            <button type="button" class="spell-link-btn" onclick="DMModules.openMonsterInfo('${safeName}')">INFO</button>
            <button type="button" class="btn-action clickable btn-small" onclick="DMModules.addMonsterToCombat('${safeName}', null, null, this)">+ Añadir</button>
          </div>
        `;
      });

      block.innerHTML = `
        <div class="bestiary-category-header" onclick="DMModules.toggleCategoryBlock('${cat.id}')">
          <h3 style="font-size:0.95rem; margin:0;">${cat.label} (${categoryMonsters.length})</h3>
          <span style="font-size:0.75rem; font-family:var(--font-heading);">Desplegar</span>
        </div>
        <div id="${cat.id}_list" class="flex-col gap-2 mt-4" style="display:${lowerQuery ? 'flex' : 'none'};">
          ${monsterRowsHtml || '<div class="italic text-muted" style="font-size:0.8rem; padding:4px;">Sin criaturas en esta categoría.</div>'}
        </div>
      `;

      container.appendChild(block);
    });
  }

  function toggleCategoryBlock(catId) {
    const el = document.getElementById(catId + '_list');
    if (el) {
      el.style.display = el.style.display === 'none' ? 'flex' : 'none';
    }
  }

  function filterBestiary(query) {
    renderBestiaryAccordion(query);
  }

  function openMonsterInfo(monsterName) {
    if (typeof window.BESTIARIO_DB === 'undefined') return;

    const m = window.BESTIARIO_DB.todos.find(x => x.nombre.toLowerCase() === monsterName.toLowerCase());
    if (!m) return;

    document.getElementById('minfo-title').innerText = m.nombre.toUpperCase();
    
    let notesHtml = '';
    if (m.notas && m.notas.length > 0) {
      notesHtml = `<ul style="margin:5px 0; padding-left:18px;">` + m.notas.map(n => `<li style="margin-bottom:3px;">${n}</li>`).join('') + `</ul>`;
    }

    const body = document.getElementById('minfo-body');
    body.innerHTML = `
      <div style="border-bottom:1px solid #ccc; padding-bottom:6px; margin-bottom:8px;">
        <div><strong>Clase de Armadura:</strong> ${m.ca}</div>
        <div><strong>Dados de Golpe:</strong> ${m.dg}</div>
        <div><strong>Ataques:</strong> ${m.ataque || 'Ninguno'}</div>
        <div><strong>GAC0:</strong> ${m.gac0}</div>
        <div><strong>Movimiento:</strong> ${m.mv}</div>
        <div><strong>Salvaciones:</strong> ${m.ts}</div>
        <div><strong>Moral:</strong> ${m.ml} | <strong>Alineamiento:</strong> ${m.al}</div>
        <div><strong>PX:</strong> ${m.px} | <strong>Número que aparece:</strong> ${m.na}</div>
        <div><strong>Tipo de Tesoro:</strong> ${m.tt || 'Ninguno'}</div>
      </div>
      <div><strong>Rasgos y Habilidades:</strong></div>
      ${notesHtml || '<div class="italic text-muted">Sin notas especiales.</div>'}
      <div class="mt-10 flex justify-between gap-5">
        <button type="button" class="btn-action clickable flex-1 justify-center" onclick="DMModules.addMonsterToCombat('${m.nombre.replace(/'/g, "\\'")}', null, null, this); document.getElementById('monster-info-modal').style.display='none';">+ Volcar a Combate</button>
        <button type="button" class="btn-action clickable flex-1 justify-center" style="background:#444; color:#fff;" onclick="DMModules.toggleFavorite('${m.nombre.replace(/'/g, "\\'")}');">Guardar en Favoritos</button>
      </div>
    `;

    document.getElementById('monster-info-modal').style.display = 'flex';
  }

  // Convierte el campo "dg" del bestiario (p.ej. "4+1* (18 PG)", "½* (2 PG)", "1 o 2 (4/9 PG)")
  // en una fórmula de dados tirable ("4d8+1", "1d4"...). En OSE cada Dado de Golpe completo
  // es 1d8; los bonos "+N" se suman aparte (no son dados extra); las criaturas de menos de
  // 1 DG (½, ¼) tiran 1d4 en vez de 1d8 (verificado contra las reglas base: "Dados de Golpe
  // fraccionarios: ... ½ (tira 1d4)"). Las formas duales ("1 o 2") se resuelven con la
  // primera opción listada.
  function buildHdFormulaFromDg(dgRaw) {
    if (!dgRaw) return null;
    let clean = String(dgRaw).replace(/\(.*?\)/g, '').replace(/\*/g, '').trim();
    clean = clean.split(/\s+o\s+/i)[0].trim();

    if (clean === '½' || clean === '1/2') return '1d4';
    if (clean === '¼' || clean === '1/4') return '1d4';

    const match = clean.match(/^(\d+)\s*([\+\-]\s*\d+)?/);
    if (!match || !match[1]) return null;
    const hd = parseInt(match[1], 10);
    if (!hd) return null;
    const bonus = match[2] ? match[2].replace(/\s+/g, '') : '';
    return `${hd}d8${bonus}`;
  }

  function addMonsterToCombat(monsterName, customHp = null, customAc = null, btnElement = null, customAttacks = null, customMorale = null) {
    let hp = customHp;
    let ac = customAc;
    let attacks = customAttacks;
    let morale = customMorale !== null ? customMorale : 7;
    let moveFeet = null;
    let matchedMonster = null;
    let hpRollFormula = null;

    if (typeof window.BESTIARIO_DB !== 'undefined' && window.BESTIARIO_DB.todos) {
      const cleanSearch = normalizeText(monsterName.replace(/^\d+x?\s*/, '').replace(/\(.*\)/, '').replace(/\s*\d+$/, '').trim());
      const m = window.BESTIARIO_DB.todos.find(x => normalizeText(x.nombre) === cleanSearch || normalizeText(x.nombre).includes(cleanSearch));
      matchedMonster = m || null;
      
      if (m) {
        if (!hp) {
          // Antes se usaba el promedio ("(18 PG)" del bestiario, o HD*4.5 si faltaba) y
          // todos los PNJ del mismo tipo salían con los PG idénticos. Ahora se tiran los
          // dados de golpe de verdad en cuanto el PNJ entra en la sala de espera, para
          // que cada instancia tenga sus PG concretos desde el principio (esto es lo que
          // realmente se usa en combate; el DG ya no hace falta para nada más).
          hpRollFormula = buildHdFormulaFromDg(m.dg);
          if (hpRollFormula && typeof DMCombat !== 'undefined' && DMCombat.parseAndRollDice) {
            hp = Math.max(1, DMCombat.parseAndRollDice(hpRollFormula));
          } else {
            const hpMatch = m.dg.match(/\((\d+)\s*PG\)/i);
            hp = hpMatch && hpMatch[1] ? parseInt(hpMatch[1]) : 4;
          }
        }
        if (!ac) ac = m.ca;
        if (!attacks) attacks = m.ataque;
        if (customMorale === null) morale = parseInt(m.ml) || 7;

        if (m.mv) {
          const mvMatch = m.mv.match(/\((\d+)/);
          if (mvMatch && mvMatch[1]) {
            moveFeet = parseInt(mvMatch[1]);
          } else {
            const mvOutdoor = m.mv.match(/^(\d+)/);
            if (mvOutdoor) moveFeet = Math.round(parseInt(mvOutdoor[1]) / 3);
          }
        }
      }
    }

    hp = hp || 4;
    ac = ac || "10";

    if (typeof DMCombat !== 'undefined') {
      DMCombat.addCombatant(monsterName, hp, ac, false, attacks, morale, { speedStr: moveFeet, fullStats: matchedMonster });
    }

    if (hpRollFormula && typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[PG] ${monsterName}: ${hpRollFormula} = ${hp} PG.`, 'roll-msg');
    }

    if (btnElement) {
      const origText = btnElement.innerText;
      const origBg = btnElement.style.background;
      const origColor = btnElement.style.color;

      btnElement.innerText = `AÑADIDO (${hp} PG)`;
      btnElement.style.background = "#1b5e20";
      btnElement.style.color = "#ffffff";

      setTimeout(() => {
        btnElement.innerText = origText;
        btnElement.style.background = origBg;
        btnElement.style.color = origColor;
      }, 1200);
    }

    if (typeof DMApp !== 'undefined') DMApp.updateLiveHUD(`Añadido a combate: ${monsterName} (${hp} PG)`, 'success');
  }

  // Tablas oficiales de progresión por nivel del SRD de OSE (M/V/P/A/H = Muerte-veneno,
  // Varitas, Parálisis-petrificación, Aliento, Hechizos-varas-bastones). Sirven de atajo
  // para no tener que teclear las 5 tiradas a mano: "G1" = como un guerrero de nivel 1.
  const SAVES_BY_CLASS_LEVEL = {
    G: { // Guerrero
      1: [12,13,14,15,16], 2: [12,13,14,15,16], 3: [12,13,14,15,16],
      4: [10,11,12,13,14], 5: [10,11,12,13,14], 6: [10,11,12,13,14],
      7: [8,9,10,10,12], 8: [8,9,10,10,12], 9: [8,9,10,10,12],
      10: [6,7,8,8,10], 11: [6,7,8,8,10], 12: [6,7,8,8,10],
      13: [4,5,6,5,8], 14: [4,5,6,5,8]
    },
    C: { // Clérigo
      1: [11,12,14,16,15], 2: [11,12,14,16,15], 3: [11,12,14,16,15], 4: [11,12,14,16,15],
      5: [9,10,12,14,12], 6: [9,10,12,14,12], 7: [9,10,12,14,12], 8: [9,10,12,14,12],
      9: [6,7,9,11,9], 10: [6,7,9,11,9], 11: [6,7,9,11,9], 12: [6,7,9,11,9],
      13: [3,5,7,8,7], 14: [3,5,7,8,7]
    },
    L: { // Ladrón
      1: [13,14,13,16,15], 2: [13,14,13,16,15], 3: [13,14,13,16,15], 4: [13,14,13,16,15],
      5: [12,13,11,14,13], 6: [12,13,11,14,13], 7: [12,13,11,14,13], 8: [12,13,11,14,13],
      9: [10,11,9,12,10], 10: [10,11,9,12,10], 11: [10,11,9,12,10], 12: [10,11,9,12,10],
      13: [8,9,7,10,8], 14: [8,9,7,10,8]
    },
    M: { // Mago
      1: [13,14,13,16,15], 2: [13,14,13,16,15], 3: [13,14,13,16,15], 4: [13,14,13,16,15], 5: [13,14,13,16,15],
      6: [11,12,11,14,12], 7: [11,12,11,14,12], 8: [11,12,11,14,12], 9: [11,12,11,14,12], 10: [11,12,11,14,12],
      11: [8,9,8,11,8], 12: [8,9,8,11,8], 13: [8,9,8,11,8], 14: [8,9,8,11,8]
    }
  };

  function applySaveShortcut() {
    const raw = document.getElementById('custom-monster-save-shortcut').value.trim().toUpperCase();
    const match = raw.match(/^([GCLM])\s*(\d{1,2})$/);
    if (!match) {
      alert('Formato del atajo: una letra de clase (G=Guerrero, C=Clérigo, M=Mago, L=Ladrón) seguida del nivel. Ej: G1, C5, L2, M3.');
      return;
    }
    const cls = match[1];
    const lvl = Math.max(1, Math.min(14, parseInt(match[2], 10)));
    const row = SAVES_BY_CLASS_LEVEL[cls][lvl];
    if (!row) return;
    document.getElementById('custom-monster-save-m').value = row[0];
    document.getElementById('custom-monster-save-v').value = row[1];
    document.getElementById('custom-monster-save-p').value = row[2];
    document.getElementById('custom-monster-save-a').value = row[3];
    document.getElementById('custom-monster-save-h').value = row[4];
  }

  function openCustomMonsterModal() {
    const modal = document.getElementById('dm-custom-monster-modal');
    if (!modal) return;
    document.getElementById('custom-monster-name').value = '';
    document.getElementById('custom-monster-hp').value = '';
    document.getElementById('custom-monster-ac').value = '';
    document.getElementById('custom-monster-attack').value = '';
    document.getElementById('custom-monster-morale').value = '7';
    document.getElementById('custom-monster-move').value = '40';
    document.getElementById('custom-monster-save-shortcut').value = '';
    document.getElementById('custom-monster-save-m').value = '';
    document.getElementById('custom-monster-save-v').value = '';
    document.getElementById('custom-monster-save-p').value = '';
    document.getElementById('custom-monster-save-a').value = '';
    document.getElementById('custom-monster-save-h').value = '';
    document.getElementById('custom-monster-loot').value = '';
    modal.style.display = 'flex';
  }

  function submitCustomMonster() {
    const name = document.getElementById('custom-monster-name').value.trim();
    const hpRaw = document.getElementById('custom-monster-hp').value.trim();
    const ac = document.getElementById('custom-monster-ac').value.trim() || '10';
    const attack = document.getElementById('custom-monster-attack').value.trim() || '1 × golpe (1d6)';
    const morale = parseInt(document.getElementById('custom-monster-morale').value) || 7;
    // El campo de movimiento se usaba antes de forma correcta ya en la llamada a
    // addCombatant, pero addCombatant en sí lo recibía por una posición que ya no
    // coincidía con lo que la función esperaba (ver el objeto de opciones más abajo);
    // ahora sí se le hace caso de verdad.
    const moveFeet = parseInt(document.getElementById('custom-monster-move').value) || 40;
    const lootRaw = document.getElementById('custom-monster-loot').value.trim();

    if (!name) {
      alert('Debes darle un nombre a la criatura.');
      return;
    }

    let hp;
    if (/d\d+/i.test(hpRaw)) {
      hp = (typeof DMCombat !== 'undefined' && DMCombat.parseAndRollDice) ? DMCombat.parseAndRollDice(hpRaw) : parseInt(hpRaw) || 4;
      hp = Math.max(1, hp);
    } else {
      hp = parseInt(hpRaw) || 4;
    }

    const loot = lootRaw
      ? lootRaw.split(',').map(s => s.trim()).filter(Boolean).map(n => ({ name: n, weight: 10 }))
      : [];

    // Las TS se arman a partir de las 5 casillas M/V/P/A/H (rellenadas a mano o via el
    // atajo de clase+nivel de arriba). Si están todas vacías, no se guarda nada (antes
    // esto tampoco llegaba a ningún sitio por un bug de addCombatant, ver más abajo).
    const saveVals = {
      M: document.getElementById('custom-monster-save-m').value.trim(),
      V: document.getElementById('custom-monster-save-v').value.trim(),
      P: document.getElementById('custom-monster-save-p').value.trim(),
      A: document.getElementById('custom-monster-save-a').value.trim(),
      H: document.getElementById('custom-monster-save-h').value.trim()
    };
    const savesParts = Object.keys(saveVals).filter(k => saveVals[k] !== '').map(k => `${k}${saveVals[k]}`);
    const saves = savesParts.join(' ');
    const fullStats = saves ? { ts: saves } : null;

    if (typeof DMCombat !== 'undefined') {
      DMCombat.addCombatant(name, hp, ac, false, attack, morale, { loot: loot, speedStr: moveFeet, fullStats: fullStats });
    }
    document.getElementById('dm-custom-monster-modal').style.display = 'none';
    if (typeof DMApp !== 'undefined') DMApp.updateLiveHUD(`Criatura personalizada añadida: ${name} (${hp} PG)`, 'success');
  }

  function promptCreateFavoriteList() {
    const listName = prompt("Nombre de la nueva lista de favoritos / encuentros:\n(ej. La Gruta - Nivel 1, Criptas)");
    if (!listName || listName.trim() === '') return;

    const listId = 'fav_' + Date.now();
    favoriteLists[listId] = {
      name: listName.trim(),
      monsters: []
    };

    updateFavoriteListsDropdown();
    selectFavoriteList(listId);
    if (typeof DMApp !== 'undefined') DMApp.logEvent(`[FAVORITOS] Lista "${listName.trim()}" creada.`);
  }

  function updateFavoriteListsDropdown() {
    const select = document.getElementById('favorite-lists-select');
    if (!select) return;

    select.innerHTML = '';
    for (let id in favoriteLists) {
      const opt = document.createElement('option');
      opt.value = id;
      opt.innerText = favoriteLists[id].name;
      if (id === currentActiveList) opt.selected = true;
      select.appendChild(opt);
    }
  }

  function onFavoriteListChange() {
    const select = document.getElementById('favorite-lists-select');
    if (select) {
      currentActiveList = select.value;
      renderBestiaryAccordion();
    }
  }

  function selectFavoriteList(listId) {
    currentActiveList = listId;
    const select = document.getElementById('favorite-lists-select');
    if (select) select.value = listId;
    renderBestiaryAccordion();
  }

  function toggleFavorite(monsterName) {
    if (currentActiveList === "all") {
      const listIds = Object.keys(favoriteLists).filter(k => k !== "all");
      if (listIds.length === 0) {
        alert("Primero crea una lista de favoritos personalizada con '+ Nueva Lista Favoritos'.");
        return;
      }
      currentActiveList = listIds[0];
      updateFavoriteListsDropdown();
    }

    const list = favoriteLists[currentActiveList];
    if (!list) return;

    const idx = list.monsters.indexOf(monsterName);
    if (idx === -1) {
      list.monsters.push(monsterName);
      alert(`"${monsterName}" añadido a la lista "${list.name}".`);
    } else {
      list.monsters.splice(idx, 1);
      alert(`"${monsterName}" eliminado de la lista "${list.name}".`);
    }
    renderBestiaryAccordion();
  }

  function openTreasureCompendiumModal() {
    renderTreasureAccordion('');
    document.getElementById('treasure-compendium-modal').style.display = 'flex';
  }

  function filterTreasureCompendium(query) {
    renderTreasureAccordion(query);
  }

  function renderTreasureAccordion(query = '') {
    const container = document.getElementById('treasure-categories-accordion');
    if (!container) return;
    container.innerHTML = '';

    if (typeof window.TESOROS_DB === 'undefined' || !window.TESOROS_DB.todos) return;

    const lowerQuery = query.toLowerCase().trim();

    TREASURE_CATEGORIES.forEach(cat => {
      if (cat.key === 'all') return;

      const items = window.TESOROS_DB.todos.filter(item => 
        item.categoria === cat.key && (!lowerQuery || item.nombre.toLowerCase().includes(lowerQuery))
      );

      if (items.length === 0) return;

      const details = document.createElement('details');
      details.style.marginBottom = '6px';
      if (lowerQuery) details.open = true;

      details.innerHTML = `
        <summary style="background:#000; color:#fff; padding:6px 10px; font-family:var(--font-heading); font-size:1rem; cursor:pointer;">
          ${cat.label} (${items.length})
        </summary>
        <div class="flex-col gap-2" style="padding-top:4px;">
          ${items.map(item => `
            <div class="flex justify-between align-center" style="background:#f4f4f4; border:1px solid #ccc; padding:6px; font-size:0.9rem;">
              <span class="bold">${item.nombre}</span>
              <button type="button" class="btn-action clickable" style="background:#b8860b; color:#fff; font-size:0.75rem;" onclick="DMModules.distributeTreasurePrompt('${item.nombre.replace(/'/g, "\\'")}', '${item.categoria}')">Añadir</button>
            </div>
          `).join('')}
        </div>
      `;
      container.appendChild(details);
    });
  }

  function distributeTreasurePrompt(itemName, category) {
    // Modo botín: si hay un PNJ objetivo, el objeto va directamente a su mochila.
    const lootTargetId = window.__lootPickerTargetDeadId;
    if (lootTargetId && typeof DMCombat !== 'undefined') {
      const dead = (DMCombat._getState && DMCombat._getState().activeCombatants || [])
        .find(c => c.id === lootTargetId);
      if (dead) {
        if (!Array.isArray(dead.lootItems)) dead.lootItems = [];
        let weight = 10;
        if (category === 'armadura') weight = 200;
        else if (category === 'arma' || category === 'espada') weight = 50;
        else if (category === 'pocion' || category === 'pergamino' || category === 'anillo') weight = 1;
        else if (category === 'baston' || category === 'varita' || category === 'vara') weight = 20;
        dead.lootItems.push({ name: itemName, weight: weight });
        if (typeof DMApp !== 'undefined') {
          DMApp.logEvent(`[BOTÍN] Añadido "${itemName}" a la mochila de ${dead.name}.`, 'sys-msg');
          DMApp.updateLiveHUD(`Botín añadido a ${dead.name}: ${itemName}`, 'success');
        }
        // Refrescar el modal de botín abierto, si lo hay
        if (typeof DMCombat.openLootModal === 'function') {
          DMCombat.openLootModal(lootTargetId);
        }
        // Mantener abierto el compendio para poder añadir más objetos seguidos
        return;
      }
    }

    // Modo normal: preguntar a qué jugador entregar
    const players = DMNetwork.getPlayersData();
    const activePlayerIds = Object.keys(players).filter(id => players[id].isConnected !== false);

    if (activePlayerIds.length === 0) {
      alert("No hay jugadores conectados en la mesa.");
      return;
    }

    let promptText = `Selecciona a qué jugador añades "${itemName}":\n\n`;
    activePlayerIds.forEach((id, index) => {
      promptText += `[${index + 1}] ${players[id].name || 'Desconocido'}\n`;
    });

    const choice = prompt(promptText);
    if (!choice) return;

    const idx = parseInt(choice) - 1;
    if (isNaN(idx) || idx < 0 || idx >= activePlayerIds.length) {
      alert("Selección no válida.");
      return;
    }

    const peerId = activePlayerIds[idx];
    const pName = players[peerId].name || "Desconocido";

    let assignedWeight = 10;
    if (category === 'armadura') assignedWeight = 200;
    else if (category === 'arma' || category === 'espada') assignedWeight = 50;
    else if (category === 'pocion' || category === 'pergamino' || category === 'anillo') assignedWeight = 1;
    else if (category === 'baston' || category === 'varita' || category === 'vara') assignedWeight = 20;

    DMNetwork.injectItemToPlayer(peerId, pName, itemName, assignedWeight);
    // No cerramos el modal: el DM puede seguir añadiendo objetos
  }

  function extractRandomEventsFromElement(el) {
    let events = [];
    if (!el) return events;

    if (el.tagName === 'OL' || el.tagName === 'UL') {
      const lis = el.querySelectorAll('li');
      lis.forEach((li, idx) => {
        const t = li.innerText.trim().replace(/\s+/g, ' ');
        if (t) events.push({ num: idx + 1, text: t });
      });
      return events;
    }

    if (el.tagName === 'TABLE' || el.querySelector('table')) {
      const table = el.tagName === 'TABLE' ? el : el.querySelector('table');
      const rows = table.querySelectorAll('tr');
      rows.forEach((tr, idx) => {
        const text = tr.innerText.trim().replace(/\s+/g, ' ');
        if (text.length > 5 && !text.toLowerCase().startsWith('d20') && !text.toLowerCase().startsWith('d12') && !text.toLowerCase().startsWith('d6')) {
          events.push({ num: idx + 1, text: text });
        }
      });
      return events;
    }

    let rawText = el.innerHTML.replace(/<br\s*[\/]?>/gi, '\n');
    let tempDiv = document.createElement('div');
    tempDiv.innerHTML = rawText;
    let lines = tempDiv.innerText.split('\n');

    let currentItem = null;
    lines.forEach(line => {
      let trimmed = line.trim();
      if (!trimmed) return;

      let match = trimmed.match(/^(\d{1,3})[\.\)\-\:\t]\s*(.*)$/);
      if (match) {
        if (currentItem) events.push(currentItem);
        currentItem = { num: parseInt(match[1]), text: match[2].trim() };
      } else if (currentItem) {
        currentItem.text += ' | ' + trimmed;
      }
    });
    if (currentItem) events.push(currentItem);

    return events;
  }

  function promptEncounterTable() {
    if (!currentParsedModule || !currentParsedModule.chapters) {
      if (typeof DMApp !== 'undefined') DMApp.logEvent("[ENCUENTRO] No hay módulo cargado con tablas de eventos.");
      return;
    }
    
    const tables = currentParsedModule.chapters.filter(c => c.randomEvents && c.randomEvents.length > 0);
    if (tables.length === 0) {
      if (typeof DMApp !== 'undefined') DMApp.logEvent("[ENCUENTRO] El módulo actual no contiene tablas de eventos aleatorios.");
      return;
    }

    const listContainer = document.getElementById('dm-encounter-table-list');
    if (!listContainer) return;

    listContainer.innerHTML = tables.map(t => `
      <button type="button" class="btn-action clickable" style="width:100%; justify-content:center; padding:10px; background:#0056b3; color:#fff;" onclick="DMModules.rollRandomEvent('${t.id}'); document.getElementById('dm-encounter-table-modal').style.display='none';">
        USAR TABLA: ${t.title}
      </button>
    `).join('');

    document.getElementById('dm-encounter-table-modal').style.display = 'flex';
  }

  function loadCustomModuleFile(event) {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(e) {
      const content = e.target.result;
      if (file.name.endsWith('.json')) {
        parseJsonModule(content);
      } else {
        parseHtmlModule(content, file.name);
      }
    };
    reader.readAsText(file);
  }

  function parseHtmlModule(htmlString, fileName) {
    try {
      const parser = new DOMParser();
      const doc = parser.parseFromString(htmlString, 'text/html');

      const title = doc.querySelector('h1') ? doc.querySelector('h1').innerText.trim() : fileName.replace('.html', '');
      const subtitle = doc.querySelector('.subtitle') ? doc.querySelector('.subtitle').innerText.trim() : 'Módulo de Aventura';

      const chapters = [];
      const moduleMaps = [];

      const allImgs = doc.querySelectorAll('img');
      allImgs.forEach((img, idx) => {
        const src = img.getAttribute('src');
        const alt = img.getAttribute('alt') || '';
        const prev = img.previousElementSibling ? img.previousElementSibling.innerText : '';
        const combinedDesc = (alt + ' ' + prev + ' ' + src).toLowerCase();

        if (/(mapa|map|plano|grid|nivel|ala|laberinto|wasteland|ciudadela|bosque)/i.test(combinedDesc)) {
          let mapTitle = alt.trim() || prev.trim() || `Mapa ${idx + 1}`;
          if (mapTitle.length > 30) mapTitle = mapTitle.substring(0, 30) + '...';
          moduleMaps.push({ title: mapTitle, url: src });
        }
      });

      const h2Elements = Array.from(doc.querySelectorAll('h2'));

      if (h2Elements.length === 0) {
        h2Elements.push(doc.body);
      }

      h2Elements.forEach((h2, chapIdx) => {
        const chapterTitle = h2.tagName === 'H2' ? h2.innerText.trim() : 'Contenido Principal';
        const chapterId = h2.id || `chap_${chapIdx + 1}`;
        const lowerChapTitle = chapterTitle.toLowerCase();

        if (lowerChapTitle.includes('mapa general') || lowerChapTitle.includes('mapa del')) {
          return;
        }

        const isChapterEncounterTable = /(?:sucesos?|eventos?|encuentros?|monstruos?\s+errantes?)/i.test(lowerChapTitle) &&
                                       !lowerChapTitle.includes('facciones') && !lowerChapTitle.includes('guía') && !lowerChapTitle.includes('contenido');

        const isProtectedLoreSection = /(?:facciones|introducci[oó]n|historia|personajes|cr[eé]ditos|bienvenidos|artistas|finales)/i.test(lowerChapTitle);

        let introHtml = '';
        let chapterEvents = [];
        let chapterRooms = [];

        let currentEl = h2.tagName === 'H2' ? h2.nextElementSibling : h2.firstElementChild;

        while (currentEl && currentEl.tagName !== 'H2') {
          
          const isRoomHeader = (currentEl.tagName === 'H3' || currentEl.tagName === 'H4') &&
                               !/(encuentros?|eventos?|sucesos?|aleatorios?)/i.test(currentEl.innerText);

          if (isRoomHeader) {
            const h3 = currentEl;
            const roomName = h3.innerText.trim();
            const roomId = h3.id || `room_${chapIdx}_${chapterRooms.length + 1}`;

            let readAloudText = '';
            let fullRoomHtml = '';
            let monsters = [];
            let handouts = [];
            let lootItems = [];

            let roomSubEl = h3.nextElementSibling;

            while (roomSubEl && !/^H[2-4]$/.test(roomSubEl.tagName)) {
              if (roomSubEl.classList.contains('read-aloud')) {
                readAloudText += (readAloudText ? '\n\n' : '') + roomSubEl.innerText.trim();
                fullRoomHtml += `<div class="read-aloud-box mb-5">${roomSubEl.innerHTML}</div>`;
              } else {
                fullRoomHtml += roomSubEl.outerHTML;

                const statBlocks = roomSubEl.classList.contains('stat-block') ? [roomSubEl] : roomSubEl.querySelectorAll('.stat-block');
                statBlocks.forEach(sb => {
                  const statText = sb.innerText;
                  const prevH = sb.previousElementSibling;
                  const mName = (prevH && prevH.tagName.startsWith('H')) ? prevH.innerText.trim() : `Criatura ${roomName}`;

                  const hpMatch = statText.match(/(\d+)\s*PG/i);
                  const acMatch = statText.match(/CA\s*(\d+)\s*\[(\d+)\]/i) || statText.match(/CA\s*(\d+)/i);
                  const parsedHp = hpMatch ? parseInt(hpMatch[1]) : 6;
                  const parsedAc = acMatch ? (acMatch[2] || acMatch[1]) : "12";

                  monsters.push({ name: mName, hp: parsedHp, ac: parsedAc });
                });

                const imgs = roomSubEl.tagName === 'IMG' ? [roomSubEl] : roomSubEl.querySelectorAll('img');
                imgs.forEach(img => {
                  const src = img.getAttribute('src');
                  if (src) {
                    handouts.push({
                      title: img.getAttribute('alt') || `Ilustración: ${roomName}`,
                      url: src
                    });
                  }
                });

                const textContent = roomSubEl.innerText;
                const lootMatches = textContent.match(/([A-ZÁÉÍÓÚa-záéíóú\s\+\d]+)\s*\(([\d\.\,]+)\s*(?:po|mo|pp|pc|monedas)\)/gi);
                if (lootMatches) {
                  lootMatches.forEach(lm => {
                    lootItems.push({ name: lm.trim(), weight: 10 });
                  });
                }
              }
              roomSubEl = roomSubEl.nextElementSibling;
            }

            chapterRooms.push({
              id: roomId,
              name: roomName,
              readAloud: readAloudText,
              fullHtml: fullRoomHtml,
              monsters: monsters,
              handouts: handouts,
              loot: lootItems
            });

            currentEl = roomSubEl;
            continue;
          }

          const isEncounterHeaderChild = /(?:1?d\d+|2d6)?.*(?:encuentros?|eventos?|rumores?|monstruos?\s+errantes?|sucesos?)/i.test(currentEl.innerText) &&
                                         !currentEl.innerText.toLowerCase().includes('guía');

          if (!isProtectedLoreSection && (isChapterEncounterTable || isEncounterHeaderChild)) {
            let evs = extractRandomEventsFromElement(currentEl);
            let nextSibling = currentEl.nextElementSibling;
            
            while (nextSibling && !/^H[2-4]$/.test(nextSibling.tagName)) {
              const subEvs = extractRandomEventsFromElement(nextSibling);
              if (subEvs.length > 0) {
                evs = evs.concat(subEvs);
              }
              introHtml += nextSibling.outerHTML;
              nextSibling = nextSibling.nextElementSibling;
            }

            if (evs.length > 0) {
              chapterEvents = chapterEvents.concat(evs);
            }
            introHtml += currentEl.outerHTML;
            currentEl = nextSibling;
            continue;
          }

          introHtml += currentEl.outerHTML;
          currentEl = currentEl.nextElementSibling;
        }

        if (introHtml.trim() !== '' || chapterRooms.length > 0 || chapterEvents.length > 0) {
          chapters.push({
            id: chapterId,
            title: chapterTitle,
            introHtml: introHtml,
            randomEvents: chapterEvents,
            rooms: chapterRooms
          });
        }
      });

      currentParsedModule = {
        title: title,
        subtitle: subtitle,
        chapters: chapters,
        maps: moduleMaps
      };

      updateModuleMapsDropdown();
      updateActiveZonesDropdown();

      const closeBtn = document.getElementById('btn-close-module');
      if (closeBtn) closeBtn.style.display = 'inline-flex';
      const masterCtrl = document.getElementById('module-master-controls');
      if (masterCtrl) masterCtrl.style.display = 'flex';

      renderParsedModule();
      if (typeof DMApp !== 'undefined') {
        DMApp.logEvent(`[MÓDULO] "${title}" cargado con éxito en orden secuencial (${chapters.length} capítulos).`, 'sys-msg');
        DMApp.updateLiveHUD(`Módulo cargado: ${title}`, 'success');
      }

    } catch (err) {
      alert("Error al parsear el archivo HTML. Asegúrate de que esté bien estructurado.");
      console.error(err);
    }
  }

  function parseJsonModule(jsonString) {
    try {
      const data = JSON.parse(jsonString);
      if (data.chapters && Array.isArray(data.chapters)) {
        currentParsedModule = data;
        const closeBtn = document.getElementById('btn-close-module');
        if (closeBtn) closeBtn.style.display = 'inline-flex';
        const masterCtrl = document.getElementById('module-master-controls');
        if (masterCtrl) masterCtrl.style.display = 'flex';
        
        renderParsedModule();
        updateModuleMapsDropdown();
        updateActiveZonesDropdown();
        if (typeof DMApp !== 'undefined') DMApp.logEvent(`[MÓDULO] Módulo JSON "${data.title || 'Aventura'}" cargado con éxito.`, 'sys-msg');
      }
    } catch (err) {
      alert("Error al leer el archivo JSON.");
    }
  }

  function closeLoadedModule() {
    if (!confirm("¿Cerrar y descargar el módulo de aventura actual?")) return;
    closeLoadedModuleSilent();
    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[MÓDULO] Módulo cerrado.`);
      DMApp.updateLiveHUD(`Módulo cerrado.`, 'neutral');
    }
  }

  function closeLoadedModuleSilent() {
    currentParsedModule = null;
    const closeBtn = document.getElementById('btn-close-module');
    if (closeBtn) closeBtn.style.display = 'none';
    const masterCtrl = document.getElementById('module-master-controls');
    if (masterCtrl) masterCtrl.style.display = 'none';
    const fileInput = document.getElementById('custom-module-file');
    if (fileInput) fileInput.value = '';

    if (typeof DMCombat !== 'undefined' && DMCombat.resetGridBackground) {
      DMCombat.resetGridBackground();
    }

    renderParsedModule();
    updateModuleMapsDropdown();
    updateActiveZonesDropdown();
  }

  function toggleAllRooms(expand) {
    const accordion = document.getElementById('module-rooms-accordion');
    if (!accordion) return;

    accordion.querySelectorAll('.chapter-body').forEach(b => {
      b.style.display = expand ? 'flex' : 'none';
    });
    accordion.querySelectorAll('.room-body').forEach(b => {
      b.style.display = expand ? 'flex' : 'none';
    });
  }

  function renderParsedModule() {
    const container = document.getElementById('module-rooms-accordion');
    if (!container) return;

    container.innerHTML = '';

    if (!currentParsedModule) {
      container.innerHTML = `
        <div style="padding:20px; text-align:center; border:2px dashed #000; background:#f9f9f9;" class="flex-col align-center gap-5">
          <span class="bold" style="font-family:var(--font-heading); font-size:1.05rem;">NINGÚN MÓDULO CARGADO</span>
          <p class="italic text-muted" style="margin:0; font-size:0.8rem;">Pulsa "+ Cargar Módulo HTML" arriba para importar cualquier aventura.</p>
        </div>
      `;
      return;
    }

    const headerBox = document.createElement('div');
    headerBox.className = 'border padding-6 bg-dark mb-5';
    headerBox.innerHTML = `
      <h3 style="color:#fff; font-size:1.15rem; margin-bottom:2px;">${currentParsedModule.title}</h3>
      <div style="color:#aaa; font-style:italic; font-size:0.75rem;">${currentParsedModule.subtitle}</div>
    `;
    container.appendChild(headerBox);

    if (currentParsedModule.chapters && currentParsedModule.chapters.length > 0) {
      const chaptersWrapper = document.createElement('div');
      chaptersWrapper.className = 'flex-col gap-5';

      currentParsedModule.chapters.forEach(chap => {
        const chapCard = document.createElement('div');
        chapCard.className = 'room-card';

        let randomRollBtn = '';
        if (chap.randomEvents && chap.randomEvents.length > 0) {
          randomRollBtn = `
            <div style="margin:10px 0;">
              <button type="button" class="btn-action clickable btn-small" style="width:100%; justify-content:center; padding:8px; font-size:0.85rem; background:#0056b3; color:#fff;" onclick="DMModules.rollRandomEvent('${chap.id}')">
                Tirar Evento Aleatorio: ${chap.title} (1d${chap.randomEvents.length})
              </button>
            </div>
          `;
        }

        let nestedRoomsHtml = '';
        if (chap.rooms && chap.rooms.length > 0) {
          nestedRoomsHtml = `
            <div class="flex-col gap-4 mt-5 pt-4 border-top">
              <span class="bold" style="font-size:0.85rem; font-family:var(--font-heading);">SALAS Y LOCALIZACIONES DE ESTA ZONA (${chap.rooms.length}):</span>
          `;

          chap.rooms.forEach(r => {
            const safeReadAloud = (r.readAloud || "").replace(/'/g, "\\'").replace(/"/g, "&quot;");

            let monsterButtons = '';
            if (r.monsters && r.monsters.length > 0) {
              r.monsters.forEach(m => {
                const safeMName = m.name.replace(/'/g, "\\'").replace(/"/g, "&quot;");
                monsterButtons += `<button type="button" class="btn-action btn-danger clickable btn-small" onclick="DMModules.addMonsterToCombat('${safeMName}', ${m.hp}, '${m.ac}', this)">+ Combate: ${m.name} (${m.hp} PG)</button>`;
              });
            }

            let handoutButtons = '';
            if (r.handouts && r.handouts.length > 0) {
              r.handouts.forEach(h => {
                const safeHTitle = h.title.replace(/'/g, "\\'").replace(/"/g, "&quot;");
                const isMap = /(mapa|map|plano|grid|nivel|ala|laberinto|wasteland|ciudadela|bosque)/i.test(h.title + ' ' + h.url);
                
                handoutButtons += `<button type="button" class="btn-action clickable btn-small" style="background:#0056b3; color:#fff;" onclick="DMNetwork.sendPresetHandout('${safeHTitle}', '${h.url}')">Proyectar: ${h.title}</button>`;
                if (isMap && typeof DMCanvas !== 'undefined') {
                  handoutButtons += `<button type="button" class="btn-action clickable btn-small" style="background:#222; color:#fff;" onclick="DMCanvas.openBrushCropper('${h.url}')">Pincel Recorte</button>`;
                }
              });
            }

            let lootButtons = '';
            if (r.loot && r.loot.length > 0) {
              r.loot.forEach(item => {
                const safeItem = item.name.replace(/'/g, "\\'").replace(/"/g, "&quot;");
                lootButtons += `<button type="button" class="btn-action clickable btn-small" style="background:#b8860b; color:#fff;" onclick="DMModules.distributeLootPrompt('${safeItem}', ${item.weight || 10})">Añadir: ${item.name}</button>`;
              });
            }

            let readAloudControl = '';
            if (r.readAloud) {
              readAloudControl = `
                <button type="button" class="btn-action clickable btn-small flex-1" style="background:#000; color:#fff;" onclick="DMNetwork.sendNarrativeToPlayers('${safeReadAloud}')">
                  Enviar Ambientación a Jugadores
                </button>
              `;
            }

            nestedRoomsHtml += `
              <div class="room-card" style="border:1px solid #999; margin-bottom:4px;">
                <div class="room-header" style="background:#444;" onclick="DMModules.toggleRoomBody('${r.id}')">
                  <span>${r.name}</span>
                  <span style="font-size:0.75rem; font-family:var(--font-body); opacity:0.8;">Detalles</span>
                </div>
                <div id="body_${r.id}" class="room-body" style="display:none; line-height:1.4; font-size:0.88rem;">
                  ${readAloudControl ? `<div class="flex gap-4 flex-wrap mb-5">${readAloudControl}</div>` : ''}
                  <div class="room-full-content">${r.fullHtml}</div>
                  ${handoutButtons ? `<div class="flex-col gap-2 mt-5 pt-5 border-top"><span class="bold" style="font-size:0.75rem;">ILUSTRACIONES / HANDOUTS:</span><div class="flex gap-4 flex-wrap">${handoutButtons}</div></div>` : ''}
                  ${monsterButtons ? `<div class="flex-col gap-2 mt-5 pt-5 border-top"><span class="bold" style="font-size:0.75rem;">CRIATURAS Y MONSTRUOS:</span><div class="flex gap-4 flex-wrap">${monsterButtons}</div></div>` : ''}
                  ${lootButtons ? `<div class="flex-col gap-2 mt-5 pt-5 border-top"><span class="bold" style="font-size:0.75rem;">BOTÍN DETECTADO:</span><div class="flex gap-4 flex-wrap">${lootButtons}</div></div>` : ''}
                </div>
              </div>
            `;
          });

          nestedRoomsHtml += `</div>`;
        }

        chapCard.innerHTML = `
          <div class="room-header" style="background:#111; padding:8px 10px;" onclick="DMModules.toggleChapterBody('${chap.id}')">
            <span style="font-size:1.05rem; font-weight:bold;">${chap.title}</span>
            <span style="font-size:0.75rem; font-family:var(--font-heading); opacity:0.9;">Desplegar Capítulo</span>
          </div>
          <div id="body_${chap.id}" class="chapter-body room-body" style="display:none; line-height:1.45; font-size:0.9rem; padding:10px;">
            <div class="chapter-intro-content">${chap.introHtml}</div>
            ${randomRollBtn}
            ${nestedRoomsHtml}
          </div>
        `;

        chaptersWrapper.appendChild(chapCard);
      });

      container.appendChild(chaptersWrapper);
    }
  }

  function toggleChapterBody(id) {
    const el = document.getElementById('body_' + id);
    if (el) {
      const isOpening = el.style.display === 'none';
      el.style.display = isOpening ? 'flex' : 'none';

      if (isOpening && currentParsedModule && currentParsedModule.chapters) {
        const chap = currentParsedModule.chapters.find(c => c.id === id);
        if (chap && chap.randomEvents && chap.randomEvents.length > 0) {
          const sel = document.getElementById('dm-active-zone-select');
          if (sel) {
            sel.value = chap.id;
            onActiveZoneChange(chap.id);
          }
        }
      }
    }
  }

  function toggleRoomBody(id) {
    const el = document.getElementById('body_' + id);
    if (el) {
      el.style.display = el.style.display === 'none' ? 'flex' : 'none';
    }
  }

  function updateModuleMapsDropdown() {
    const sel = document.getElementById('grid-module-maps-select');
    if (!sel) return;

    sel.innerHTML = '<option value="">Mapas del Módulo...</option>';
    if (currentParsedModule && currentParsedModule.maps && currentParsedModule.maps.length > 0) {
      currentParsedModule.maps.forEach(m => {
        const opt = document.createElement('option');
        opt.value = m.url;
        opt.innerText = m.title;
        sel.appendChild(opt);
      });
      sel.style.display = 'inline-block';
    } else {
      sel.style.display = 'none';
    }
  }

  function updateActiveZonesDropdown() {
    const row = document.getElementById('dm-active-zone-row');
    const sel = document.getElementById('dm-active-zone-select');
    if (!sel || !row) return;

    sel.innerHTML = '<option value="">Sin zona fijada (Preguntar siempre)</option>';
    const encounterChapters = (currentParsedModule && currentParsedModule.chapters)
      ? currentParsedModule.chapters.filter(c => c.randomEvents && c.randomEvents.length > 0)
      : [];

    if (encounterChapters.length > 0) {
      encounterChapters.forEach((c, idx) => {
        const opt = document.createElement('option');
        opt.value = c.id;
        opt.innerText = `${idx + 1}. ${c.title} (1d${c.randomEvents.length})`;
        sel.appendChild(opt);
      });
      row.style.display = 'flex';

      const settings = (typeof DMNetwork !== 'undefined' && DMNetwork.getTrackerSettings) ? DMNetwork.getTrackerSettings() : {};
      if (settings.activeZoneId && encounterChapters.some(c => c.id === settings.activeZoneId)) {
        sel.value = settings.activeZoneId;
      }
    } else {
      row.style.display = 'none';
    }
  }

  function onActiveZoneChange(zoneId) {
    if (typeof DMNetwork !== 'undefined') {
      DMNetwork.setTrackerSettings({ activeZoneId: zoneId });
      const sel = document.getElementById('dm-active-zone-select');
      const text = sel && sel.selectedOptions[0] ? sel.selectedOptions[0].text : 'Ninguna';
      if (typeof DMApp !== 'undefined') DMApp.logEvent(`[ZONA ACTIVA] Zona fijada para encuentros: ${text}.`);
    }
  }

  function spawnEncounterToCombat(eventText, btnElement = null) {
    if (!eventText) return;

    let cleanText = eventText.replace(/^\s*\d+[\.\)\-\:\t]\s*/, '').trim();

    let count = 1;
    let qtyFormula = "1";
    let rollBreakdown = "";

    const diceMatch = cleanText.match(/\b(\d+d\d+(?:\+\d+)?|\d+)\s+([A-ZÁÉÍÓÚa-záéíóú]+(?:\s+[A-ZÁÉÍÓÚa-záéíóú]+){0,2})/i);
    if (diceMatch) {
      qtyFormula = diceMatch[1];
      if (qtyFormula.includes('d')) {
        let [dicePart, bonusPart] = qtyFormula.split('+');
        let [numDice, sides] = dicePart.split('d').map(Number);
        let bonus = bonusPart ? parseInt(bonusPart) : 0;
        let rolls = [];
        for (let i = 0; i < (numDice || 1); i++) {
          rolls.push(Math.floor(Math.random() * (sides || 6)) + 1);
        }
        let rollSum = rolls.reduce((a, b) => a + b, 0) + bonus;
        count = Math.max(1, rollSum);
        rollBreakdown = ` (${qtyFormula} -> ${rolls.join('+')}${bonus ? '+' + bonus : ''} = ${count})`;
      } else {
        count = parseInt(qtyFormula) || 1;
      }
    }

    let rawCandidate = diceMatch ? diceMatch[2].trim() : cleanText.split(/[.\(|]/)[0].replace(/^(?:Un|Una|Dos|Tres|Los|Las|El|La)\s+/i, '').trim();
    let words = rawCandidate.split(/\s+/);
    let stopWords = ['comienzan', 'arrastran', 'en', 'de', 'te', 'huyendo', 'a', 'y', 'con', 'que', 'estan', 'están', 'montan', 'pasa', 'llegan', 'por', 'sobre'];
    let cleanWords = [];
    for (let w of words) {
      if (stopWords.includes(w.toLowerCase())) break;
      cleanWords.push(w);
    }
    let monsterName = cleanWords.join(' ') || rawCandidate.split(' ')[0];
    monsterName = monsterName.replace(/[.,:;()]/g, '').trim();
    if (!monsterName) monsterName = "Criatura";

    const acMatch = cleanText.match(/CA:\s*(\d+)\s*\[(\d+)\]|CA:\s*(\d+)|CA\s*(\d+)\s*\[(\d+)\]/i);
    let parsedAc = acMatch ? (acMatch[2] || acMatch[1] || acMatch[3] || acMatch[5] || acMatch[4]) : null;

    const hpMatch = cleanText.match(/(\d+)\s*PG/i);
    let parsedHp = hpMatch ? parseInt(hpMatch[1]) : null;
    
    const dgMatch = cleanText.match(/DG:\s*([^\s,;\|]+)/i);
    if (!parsedHp && dgMatch) {
      let dgStr = dgMatch[1];
      if (dgStr.includes('+')) {
        let [baseDg, add] = dgStr.split('+').map(Number);
        parsedHp = Math.floor((baseDg || 1) * 4.5) + (add || 0);
      } else if (dgStr.includes('-')) {
        let [baseDg, sub] = dgStr.split('-').map(Number);
        parsedHp = Math.max(1, Math.floor((baseDg || 1) * 4.5) - (sub || 0));
      } else if (dgStr === '½' || dgStr === '1/2') {
        parsedHp = 2;
      } else {
        parsedHp = Math.floor((parseFloat(dgStr) || 1) * 4.5);
      }
    }

    const atkMatch = cleanText.match(/(?:Ataques?|Atq):\s*([^,;\|\n\r\(\)]+(?:\([^)]+\))?)/i);
    let parsedAttacks = atkMatch ? atkMatch[1].trim() : null;

    const moraleMatch = cleanText.match(/(?:Moral|ML):\s*(\d+)/i);
    let parsedMorale = moraleMatch ? parseInt(moraleMatch[1]) : null;

    if (typeof window.BESTIARIO_DB !== 'undefined' && window.BESTIARIO_DB.todos) {
      const cleanSearch = monsterName.toLowerCase().replace(/s$/, '').replace(/es$/, '');
      const m = window.BESTIARIO_DB.todos.find(x => {
        const bName = x.nombre.toLowerCase();
        return bName === monsterName.toLowerCase() || bName.includes(cleanSearch) || cleanSearch.includes(bName);
      });

      if (m) {
        if (!parsedAc) {
          const mAcMatch = m.ca.match(/\[(\d+)\]/);
          parsedAc = mAcMatch ? mAcMatch[1] : m.ca;
        }
        if (!parsedHp) {
          const mHpMatch = m.dg.match(/\((\d+)\s*PG\)/i);
          parsedHp = mHpMatch ? parseInt(mHpMatch[1]) : 4;
        }
        if (!parsedAttacks) parsedAttacks = m.ataque;
        if (!parsedMorale) parsedMorale = parseInt(m.ml) || 7;
      }
    }

    parsedHp = parsedHp || 4;
    parsedAc = parsedAc || "12";
    parsedMorale = parsedMorale || 7;

    for (let i = 1; i <= count; i++) {
      const entryName = count > 1 ? `${monsterName} ${i}` : monsterName;
      if (typeof DMCombat !== 'undefined') {
        DMCombat.addCombatant(entryName, parsedHp, parsedAc, false, parsedAttacks, parsedMorale);
      }
    }

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[COMBATE RÁPIDO] Añadido(s) ${count} × ${monsterName}${rollBreakdown} (PG: ${parsedHp}, CA: ${parsedAc}, Moral: ${parsedMorale}).`, 'sys-msg');
      DMApp.updateLiveHUD(`Combate iniciado: ${count} × ${monsterName}${rollBreakdown}`, 'success');
    }

    if (btnElement) {
      btnElement.disabled = true;
      btnElement.style.background = "#1b5e20";
      btnElement.style.borderColor = "#1b5e20";
      btnElement.style.color = "#ffffff";
      btnElement.innerText = `AÑADIDO(S) ${count} × ${monsterName.toUpperCase()}${rollBreakdown}`;
    }
  }

  function rollRandomEvent(chapterId) {
    if (!currentParsedModule || !currentParsedModule.chapters) return;
    const chap = currentParsedModule.chapters.find(c => c.id === chapterId);
    if (!chap || !chap.randomEvents || chap.randomEvents.length === 0) return;

    const count = chap.randomEvents.length;
    const roll = Math.floor(Math.random() * count) + 1;
    const ev = chap.randomEvents.find(e => e.num === roll) || chap.randomEvents[roll - 1];

    if (typeof DMApp !== 'undefined') {
      DMApp.logEvent(`[EVENTO ALEATORIO] ${chap.title} -> [${roll}]: ${ev.text}`, 'roll-msg');
      DMApp.updateLiveHUD(`Evento [${roll}]: ${ev.text.substring(0, 45)}...`, 'neutral');
    }

    const safeEvText = ev.text.replace(/'/g, "\\'").replace(/"/g, '&quot;');
    const spawnButtonHtml = `
      <div style="margin-top:10px;">
        <button type="button" class="btn-action clickable btn-danger" style="width:100%; justify-content:center; padding:8px; font-size:0.9rem;" onclick="DMModules.spawnEncounterToCombat('${safeEvText}', this)">
          + VOLCAR ESTE ENCUENTRO A COMBATE
        </button>
      </div>
    `;

    if (typeof DMApp !== 'undefined') {
      DMApp.renderTurnAlertModal([
        { text: `<b>${chap.title} (Resultado ${roll}/${count}):</b><br><br>${ev.text}${spawnButtonHtml}`, type: 'grey' }
      ]);
    }

    if (typeof DMCombat !== 'undefined' && DMCombat.rollDmDie) {
      DMCombat.rollDmDie(count);
    }
  }

  function distributeLootPrompt(itemName, weight = 10) {
    const players = DMNetwork.getPlayersData();
    const activePlayerIds = Object.keys(players).filter(id => players[id].isConnected !== false);

    if (activePlayerIds.length === 0) {
      alert("No hay jugadores conectados en la mesa.");
      return;
    }

    let promptText = `Selecciona a qué jugador añades:\n"${itemName}" (${weight} mo)\n\n`;
    activePlayerIds.forEach((id, index) => {
      promptText += `[${index + 1}] ${players[id].name || 'Desconocido'}\n`;
    });

    const choice = prompt(promptText);
    if (!choice) return;

    const idx = parseInt(choice) - 1;
    if (isNaN(idx) || idx < 0 || idx >= activePlayerIds.length) {
      alert("Selección no válida.");
      return;
    }

    const peerId = activePlayerIds[idx];
    const pName = players[peerId].name || "Desconocido";

    DMNetwork.injectItemToPlayer(peerId, pName, itemName, weight);
  }

  function _getModuleState() {
    return currentParsedModule;
  }

  function _setModuleState(state) {
    currentParsedModule = state;
    updateModuleMapsDropdown();
    updateActiveZonesDropdown();
    renderParsedModule();
    const closeBtn = document.getElementById('btn-close-module');
    if (closeBtn) closeBtn.style.display = currentParsedModule ? 'inline-flex' : 'none';
    const masterCtrl = document.getElementById('module-master-controls');
    if (masterCtrl) masterCtrl.style.display = currentParsedModule ? 'flex' : 'none';
  }

  function _getFavoriteLists() {
    return { favoriteLists, currentActiveList };
  }

  function _setFavoriteLists(data) {
    if (!data) return;
    if (data.favoriteLists) favoriteLists = data.favoriteLists;
    if (data.currentActiveList) currentActiveList = data.currentActiveList;
    updateFavoriteListsDropdown();
    renderBestiaryAccordion();
  }

  window.addEventListener('DOMContentLoaded', () => {
    renderBestiaryAccordion();
    updateFavoriteListsDropdown();
    renderParsedModule();
  });

  return {
    _getModuleState,
    _setModuleState,
    _getFavoriteLists,
    _setFavoriteLists,
    updateModuleMapsDropdown,
    updateActiveZonesDropdown,
    onActiveZoneChange,
    spawnEncounterToCombat,
    filterBestiary,
    addMonsterToCombat,
    openCustomMonsterModal,
    submitCustomMonster,
    applySaveShortcut,
    openMonsterInfo,
    toggleCategoryBlock,
    promptCreateFavoriteList,
    onFavoriteListChange,
    toggleFavorite,
    openTreasureCompendiumModal,
    filterTreasureCompendium,
    renderTreasureAccordion,
    distributeTreasurePrompt,
    renderParsedModule,
    toggleChapterBody,
    toggleRoomBody,
    toggleAllRooms,
    closeLoadedModule,
    closeLoadedModuleSilent,
    rollRandomEvent,
    distributeLootPrompt,
    loadCustomModuleFile,
    promptEncounterTable
  };

})();

window.DMModules = DMModules;