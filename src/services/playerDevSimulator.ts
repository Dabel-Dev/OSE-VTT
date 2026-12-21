import { PREGEN_CHARACTERS } from '../data/pregents';
import {
  calculateCharacterAC,
  calculateCharacterEncumbrance,
  detectCharacterWeapons,
  getEffectiveAbilities,
  getNarrativeWoundState,
  isSlowWeapon,
  OSE,
  parseBestiaryXp,
  rollDiceFormula,
} from '../data/oseRules';
import type {
  CharacterState,
  CombatDeclaration,
  CombatPhase,
  Combatant,
  DiceNarrative,
  GridCalibration,
  GroundItem,
  P2PEnvelope,
  PlannedAction,
  RuleEdition,
} from '../types/ose';

export type SimPresetId = 'mixed' | 'orcs' | 'undead';

export interface SimStatusSnapshot {
  preset: SimPresetId;
  forceTie: boolean;
  roundNumber: number;
  phase: CombatPhase;
  activeSide: 'pcs' | 'monsters' | null;
  roundIsSimultaneous: boolean;
  outcome: 'ongoing' | 'victory' | 'defeat';
  logs: string[];
  allySummary: { name: string; hp: number; maxHp: number; status: string }[];
  enemySummary: { name: string; woundLabel: string; status: string }[];
}

const SIM_GRID: GridCalibration = {
  url: '',
  naturalWidth: 640,
  naturalHeight: 400,
  gridColumns: 16,
  gridRows: 10,
  cellWidthPx: 40,
  cellHeightPx: 40,
  originOffsetX: 0,
  originOffsetY: 0,
  lockAspect: true,
  gridColor: '#2d5a27',
  gridOpacity: 0.32,
  showGrid: true,
  snapToGrid: true,
  scaleFeet: 10,
  fogEnabled: false,
  fogShapes: [],
};

const cellCenter = (col: number, row: number) => ({
  x: (col + 0.5) * SIM_GRID.cellWidthPx,
  y: (row + 0.5) * SIM_GRID.cellHeightPx,
});

const toCell = (x: number, y: number) => ({
  col: Math.floor(x / SIM_GRID.cellWidthPx),
  row: Math.floor(y / SIM_GRID.cellHeightPx),
});

const chebFeet = (a: { x: number; y: number }, b: { x: number; y: number }) => {
  const ac = toCell(a.x, a.y);
  const bc = toCell(b.x, b.y);
  return Math.max(Math.abs(ac.col - bc.col), Math.abs(ac.row - bc.row)) * SIM_GRID.scaleFeet;
};

const rollD = (sides: number) => Math.floor(Math.random() * sides) + 1;

function findMeleeStep(
  mover: Combatant,
  combatants: Combatant[],
  enemies: Combatant[],
  maxFeet: number
): { x: number; y: number; distFeet: number } | null {
  if (enemies.length === 0 || maxFeet <= 0) return null;
  const maxCells = Math.floor(maxFeet / SIM_GRID.scaleFeet);
  if (maxCells <= 0) return null;
  const startX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
  const startY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
  const start = toCell(startX, startY);
  const occupied = new Set(
    combatants
      .filter((c) => c.id !== mover.id && !c.isDead && c.hp > 0)
      .map((c) => {
        const cc = toCell(c.x, c.y);
        return `${cc.col},${cc.row}`;
      })
  );
  const enemyCells = enemies.map((e) => toCell(e.x, e.y));
  const minDistToEnemy = (col: number, row: number) =>
    Math.min(...enemyCells.map((ec) => Math.max(Math.abs(col - ec.col), Math.abs(row - ec.row))));

  let best: { col: number; row: number; distCells: number; enemyDist: number } | null = null;
  const queue: { col: number; row: number; steps: number }[] = [{ col: start.col, row: start.row, steps: 0 }];
  const visited = new Set<string>([`${start.col},${start.row}`]);
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [1, 1],
    [1, -1],
    [-1, 1],
    [-1, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const eDist = minDistToEnemy(cur.col, cur.row);
    const key = `${cur.col},${cur.row}`;
    if (!occupied.has(key) || (cur.col === start.col && cur.row === start.row)) {
      if (
        !best ||
        (eDist <= 1 && best.enemyDist > 1) ||
        (eDist <= 1 && best.enemyDist <= 1 && cur.steps < best.distCells) ||
        (best.enemyDist > 1 && (eDist < best.enemyDist || (eDist === best.enemyDist && cur.steps < best.distCells)))
      ) {
        best = { col: cur.col, row: cur.row, distCells: cur.steps, enemyDist: eDist };
      }
    }
    if (cur.steps >= maxCells) continue;
    for (const [dc, dr] of dirs) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      if (nc < 0 || nr < 0 || nc >= SIM_GRID.gridColumns || nr >= SIM_GRID.gridRows) continue;
      const nKey = `${nc},${nr}`;
      if (visited.has(nKey) || occupied.has(nKey)) continue;
      visited.add(nKey);
      queue.push({ col: nc, row: nr, steps: cur.steps + 1 });
    }
  }

  if (!best || (best.col === start.col && best.row === start.row)) return null;
  const pos = cellCenter(best.col, best.row);
  return { x: pos.x, y: pos.y, distFeet: Math.max(Math.abs(best.col - start.col), Math.abs(best.row - start.row)) * SIM_GRID.scaleFeet };
}

function buildEnemyGroup(preset: SimPresetId): Combatant[] {
  const mk = (
    id: string,
    name: string,
    col: number,
    row: number,
    hp: number,
    ac: number,
    ba: number,
    morale: number,
    speed: number,
    xp: number,
    attacks: Combatant['attacks'],
    lootItems: Combatant['lootItems']
  ): Combatant => {
    const pos = cellCenter(col, row);
    return {
      id,
      peerId: null,
      name,
      isPc: false,
      isRevealed: true,
      hp,
      maxHp: hp,
      ac,
      thac0Bonus: ba,
      morale,
      attacks,
      selectedAttackIdx: 0,
      spells: [],
      speedFeet: speed,
      movementTotal: speed,
      movementRemaining: speed,
      movementSpentThisRound: 0,
      x: pos.x,
      y: pos.y,
      roundStartX: pos.x,
      roundStartY: pos.y,
      zone: 1,
      dist: '30’',
      hasActed: false,
      movedThisTurn: false,
      movementRevealed: true,
      damageTakenThisRound: 0,
      saveFailedThisRound: false,
      plannedAction: null,
      isLeader: false,
      isFleeing: false,
      isDead: false,
      isAsleep: false,
      isParalyzed: false,
      isPetrified: false,
      coverLevel: 'none',
      shieldBonus: 0,
      autoRetreatBonus: false,
      lootItems,
      fullStats: { px: String(xp) },
    };
  };

  if (preset === 'orcs') {
    return [
      mk(
        'sim_orc_1',
        'Orco 1',
        5,
        3,
        5,
        13,
        0,
        6,
        40,
        10,
        [{ name: 'Hacha de mano (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: true, bonus: 0, fromLoot: true }],
        [
          { name: 'Hacha de mano (1d6)', weight: 30 },
          { name: 'Armadura de Cuero', weight: 200 },
          { name: 'Bolsa con 8 mo', weight: 8 },
        ]
      ),
      mk(
        'sim_orc_2',
        'Orco 2',
        5,
        5,
        4,
        13,
        0,
        6,
        40,
        10,
        [{ name: 'Espada corta (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: false, bonus: 0, fromLoot: true }],
        [
          { name: 'Espada corta (1d6)', weight: 30 },
          { name: 'Armadura de Cuero', weight: 200 },
        ]
      ),
      mk(
        'sim_orc_3',
        'Orco 3 (Arquero)',
        7,
        4,
        4,
        13,
        0,
        6,
        40,
        10,
        [
          { name: 'Arco corto (1d6)', dmg: '1d6', count: 1, isMelee: false, isMissile: true, bonus: 0, reqAmmo: 'Flechas', fromLoot: true },
          { name: 'Daga (1d4)', dmg: '1d4', count: 1, isMelee: true, isMissile: true, bonus: 0, fromLoot: true },
        ],
        [
          { name: 'Arco corto (1d6)', weight: 30 },
          { name: 'Flechas (x12)', weight: 0 },
          { name: 'Daga (1d4)', weight: 10 },
        ]
      ),
    ];
  }

  if (preset === 'undead') {
    return [
      mk(
        'sim_skel_1',
        'Esqueleto 1',
        5,
        3,
        4,
        12,
        0,
        12,
        20,
        10,
        [{ name: 'Espada corta (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: false, bonus: 0, fromLoot: true }],
        [{ name: 'Espada corta (1d6)', weight: 30 }]
      ),
      mk(
        'sim_skel_2',
        'Esqueleto 2',
        5,
        6,
        5,
        12,
        0,
        12,
        20,
        10,
        [{ name: 'Lanza (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: true, bonus: 0, fromLoot: true }],
        [{ name: 'Lanza (1d6)', weight: 30 }]
      ),
      mk(
        'sim_zomb_1',
        'Zombi 1',
        6,
        4,
        9,
        11,
        1,
        12,
        20,
        20,
        [{ name: 'Golpe putrefacto (1d8)', dmg: '1d8', count: 1, isMelee: true, isMissile: false, bonus: 0 }],
        [{ name: 'Amuleto de plata (15 mo)', weight: 2 }]
      ),
      mk(
        'sim_zomb_2',
        'Zombi 2',
        6,
        5,
        8,
        11,
        1,
        12,
        20,
        20,
        [{ name: 'Golpe putrefacto (1d8)', dmg: '1d8', count: 1, isMelee: true, isMissile: false, bonus: 0 }],
        []
      ),
    ];
  }

  // Default 'mixed': Goblins + Esqueletos
  return [
    mk(
      'sim_gob_1',
      'Goblin 1',
      4,
      3,
      3,
      13,
      0,
      7,
      20,
      5,
      [{ name: 'Lanza (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: true, bonus: 0, fromLoot: true }],
      [
        { name: 'Lanza (1d6)', weight: 30 },
        { name: 'Bolsa con 5 mo', weight: 5 },
      ]
    ),
    mk(
      'sim_gob_2',
      'Goblin 2 (Arquero)',
      7,
      4,
      3,
      13,
      0,
      7,
      20,
      5,
      [
        { name: 'Arco corto (1d6)', dmg: '1d6', count: 1, isMelee: false, isMissile: true, bonus: 0, reqAmmo: 'Flechas', fromLoot: true },
        { name: 'Daga (1d4)', dmg: '1d4', count: 1, isMelee: true, isMissile: true, bonus: 0, fromLoot: true },
      ],
      [
        { name: 'Arco corto (1d6)', weight: 30 },
        { name: 'Flechas (x10)', weight: 0 },
        { name: 'Daga (1d4)', weight: 10 },
      ]
    ),
    mk(
      'sim_skel_1',
      'Esqueleto 1',
      5,
      5,
      4,
      12,
      0,
      12,
      20,
      10,
      [{ name: 'Espada corta (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: false, bonus: 0, fromLoot: true }],
      [
        { name: 'Espada corta (1d6)', weight: 30 },
        { name: 'Escudo', weight: 100 },
      ]
    ),
    mk(
      'sim_skel_2',
      'Esqueleto 2',
      6,
      6,
      4,
      12,
      0,
      12,
      20,
      10,
      [{ name: 'Lanza (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: true, bonus: 0, fromLoot: true }],
      [{ name: 'Lanza (1d6)', weight: 30 }]
    ),
  ];
}

function buildPlayerCombatant(playerPeerId: string, char: CharacterState, edition: RuleEdition): Combatant {
  const ac = calculateCharacterAC({ ...char, edition });
  const enc = calculateCharacterEncumbrance(char.coins, char.equipment, char.encumbranceMode, char.selectedArmorName);
  const cbt = OSE.gCombat(char.charClass, char.level, edition);
  const wInfo = detectCharacterWeapons({ ...char, edition });
  const pos = cellCenter(3, 4);
  const attacks: Combatant['attacks'] = [];
  if (wInfo.melee[0]) {
    attacks.push({
      name: wInfo.melee[0].name,
      dmg: wInfo.melee[0].dmg,
      count: 1,
      isMelee: true,
      isMissile: false,
      bonus: wInfo.melee[0].bonus,
    });
  }
  if (wInfo.missile[0]) {
    attacks.push({
      name: wInfo.missile[0].name,
      dmg: wInfo.missile[0].dmg,
      count: 1,
      isMelee: false,
      isMissile: true,
      bonus: wInfo.missile[0].bonus,
      reqAmmo: wInfo.missile[0].reqAmmo,
      thrownKey: wInfo.missile[0].thrownKey,
    });
  }
  const speed = Math.max(10, enc.encounterFt || 20);
  return {
    id: `sim_pc_${playerPeerId}`,
    peerId: playerPeerId,
    name: char.name || 'Héroe',
    isPc: true,
    isRevealed: true,
    hp: char.hp,
    maxHp: char.maxHp,
    ac: ac.acAsc,
    thac0Bonus: cbt.b,
    morale: 12,
    attacks,
    selectedAttackIdx: 0,
    spells: char.spells.filter((s) => !s.spent).map((s) => s.displayName),
    speedFeet: speed,
    movementTotal: speed,
    movementRemaining: speed,
    movementSpentThisRound: 0,
    x: pos.x,
    y: pos.y,
    roundStartX: pos.x,
    roundStartY: pos.y,
    zone: 1,
    dist: '20’',
    hasActed: false,
    movedThisTurn: false,
    movementRevealed: true,
    damageTakenThisRound: 0,
    saveFailedThisRound: false,
    plannedAction: null,
    isLeader: true,
    isFleeing: false,
    isDead: char.hp <= 0,
    isAsleep: false,
    isParalyzed: false,
    isPetrified: false,
    coverLevel: 'none',
    shieldBonus: ac.shieldApplied,
    autoRetreatBonus: false,
    lootItems: [],
    portraitUrl: char.portraitUrl,
  };
}

function buildBotAllies(playerName: string, edition: RuleEdition): Combatant[] {
  const cleanName = (playerName || '').trim().toLowerCase();
  const preferredOrder = ['qs_besmar_dwarf', 'qs_janari_magic_user', 'qs_varus_cleric', 'qs_korag_fighter', 'qs_zorra_thief'];
  const picked = preferredOrder
    .map((id) => PREGEN_CHARACTERS.find((p) => p.id === id)!)
    .filter((p) => p && p.name.toLowerCase() !== cleanName)
    .slice(0, 3);

  const slots = [
    { col: 3, row: 3 },
    { col: 2, row: 4 },
    { col: 3, row: 5 },
  ];

  return picked.map((entry, idx) => {
    const ch = entry.buildCharacter(edition);
    const ac = calculateCharacterAC(ch);
    const eff = getEffectiveAbilities(ch);
    const cbt = OSE.gCombat(ch.charClass, ch.level, edition);
    const wInfo = detectCharacterWeapons(ch);
    const pos = cellCenter(slots[idx].col, slots[idx].row);
    const attacks: Combatant['attacks'] = [];
    for (const m of wInfo.melee) {
      if (m.name.startsWith('Desarmado') && wInfo.melee.length > 1) continue;
      attacks.push({
        name: m.name,
        dmg: m.dmg,
        count: 1,
        isMelee: true,
        isMissile: false,
        bonus: m.bonus + OSE.gM(eff.fue),
        extraDmg: OSE.gM(eff.fue),
      });
    }
    for (const r of wInfo.missile) {
      attacks.push({
        name: r.name,
        dmg: r.dmg,
        count: 1,
        isMelee: false,
        isMissile: true,
        bonus: r.bonus + OSE.gM(eff.des) + (ch.charClass === 'mediano' ? 1 : 0),
        reqAmmo: r.reqAmmo,
        thrownKey: r.thrownKey,
      });
    }
    const speed = entry.stats.mvCombat;
    return {
      id: `sim_bot_${entry.id}`,
      peerId: `bot_${entry.id}`,
      name: `${entry.name} (Bot)`,
      isPc: true,
      isRevealed: true,
      hp: ch.hp,
      maxHp: ch.maxHp,
      ac: ac.acAsc,
      thac0Bonus: cbt.b,
      morale: 12,
      attacks,
      selectedAttackIdx: 0,
      spells: ch.spells.map((s) => s.displayName),
      speedFeet: speed,
      movementTotal: speed,
      movementRemaining: speed,
      movementSpentThisRound: 0,
      x: pos.x,
      y: pos.y,
      roundStartX: pos.x,
      roundStartY: pos.y,
      zone: 1,
      dist: '20’',
      hasActed: false,
      movedThisTurn: false,
      movementRevealed: true,
      damageTakenThisRound: 0,
      saveFailedThisRound: false,
      plannedAction: null,
      isLeader: false,
      isFleeing: false,
      isDead: false,
      isAsleep: false,
      isParalyzed: false,
      isPetrified: false,
      coverLevel: 'none',
      shieldBonus: ac.shieldApplied,
      autoRetreatBonus: false,
      lootItems: [],
      portraitUrl: entry.portraitUrl,
    };
  });
}

export class PlayerDevSimulator {
  private playerPeerId: string;
  private edition: RuleEdition;
  private emit: (env: P2PEnvelope) => void;
  private onStatus: (snap: SimStatusSnapshot) => void;

  private preset: SimPresetId = 'mixed';
  private forceTie = false;
  private roundNumber = 1;
  private phase: CombatPhase = 'declaration';
  private activeSide: 'pcs' | 'monsters' | null = null;
  private roundIsSimultaneous = false;
  private outcome: 'ongoing' | 'victory' | 'defeat' = 'ongoing';
  private combatants: Combatant[] = [];
  private groundItems: GroundItem[] = [];
  private logs: string[] = [];
  private playerDecl: CombatDeclaration | null = null;
  private botDecls = new Map<string, CombatDeclaration>();
  private narrativeQueue: { narrative: DiceNarrative; onDone?: () => void }[] = [];
  private activeNarrativeDone: (() => void) | null = null;
  private narrativeVisible = false;
  private pendingDeclarationRound: number | null = null;
  private moraleCheckedHalf = false;
  private autoTurnTimer: number | null = null;

  constructor(
    playerPeerId: string,
    edition: RuleEdition,
    emit: (env: P2PEnvelope) => void,
    onStatus: (snap: SimStatusSnapshot) => void
  ) {
    this.playerPeerId = playerPeerId;
    this.edition = edition;
    this.emit = emit;
    this.onStatus = onStatus;
  }

  public setEdition(ed: RuleEdition) {
    this.edition = ed;
  }

  public setForceTie(val: boolean) {
    this.forceTie = val;
    this.pushStatus();
  }

  public start(char: CharacterState, preset?: SimPresetId) {
    if (preset) this.preset = preset;
    this.roundNumber = 1;
    this.phase = 'declaration';
    this.activeSide = null;
    this.roundIsSimultaneous = false;
    this.outcome = 'ongoing';
    this.playerDecl = null;
    this.botDecls.clear();
    this.narrativeQueue = [];
    this.activeNarrativeDone = null;
    this.narrativeVisible = false;
    this.pendingDeclarationRound = null;
    if (this.autoTurnTimer !== null) {
      window.clearTimeout(this.autoTurnTimer);
      this.autoTurnTimer = null;
    }
    this.groundItems = [];
    this.moraleCheckedHalf = false;
    this.logs = [
      `Árbitro Bot: Combate simulado iniciado (${this.preset === 'mixed' ? 'Goblins y Esqueletos' : this.preset === 'orcs' ? 'Orcos' : 'No-muertos'}).`,
    ];
    const pc = buildPlayerCombatant(this.playerPeerId, char, this.edition);
    const allies = buildBotAllies(char.name, this.edition);
    const enemies = buildEnemyGroup(this.preset);
    this.combatants = [pc, ...allies, ...enemies];
    this.syncState();
    this.emit({ type: 'OPEN_DECLARATION_MODAL', payload: { round: 1 } });
  }

  public notifyNarrativeDismissed() {
    this.narrativeVisible = false;
    const done = this.activeNarrativeDone;
    this.activeNarrativeDone = null;
    if (done) done();

    if (this.narrativeQueue.length > 0) {
      const next = this.narrativeQueue.shift()!;
      this.narrativeVisible = true;
      this.activeNarrativeDone = next.onDone || null;
      this.emit({ type: 'NARRATIVE_ROLL', payload: next.narrative });
      return;
    }
    if (this.pendingDeclarationRound !== null && this.outcome === 'ongoing' && this.phase === 'declaration') {
      const r = this.pendingDeclarationRound;
      this.pendingDeclarationRound = null;
      this.emit({ type: 'OPEN_DECLARATION_MODAL', payload: { round: r } });
    }
  }

  private queueNarrative(n: DiceNarrative, onDone?: () => void) {
    if (!this.narrativeVisible) {
      this.narrativeVisible = true;
      this.activeNarrativeDone = onDone || null;
      this.emit({ type: 'NARRATIVE_ROLL', payload: n });
    } else {
      this.narrativeQueue.push({ narrative: n, onDone });
    }
  }

  private addLog(msg: string) {
    this.logs = [...this.logs.slice(-39), msg];
  }

  private pushStatus() {
    const allies = this.combatants.filter((c) => c.isPc && c.peerId !== this.playerPeerId);
    const enemies = this.combatants.filter((c) => !c.isPc);
    this.onStatus({
      preset: this.preset,
      forceTie: this.forceTie,
      roundNumber: this.roundNumber,
      phase: this.phase,
      activeSide: this.activeSide,
      roundIsSimultaneous: this.roundIsSimultaneous,
      outcome: this.outcome,
      logs: this.logs,
      allySummary: allies.map((a) => ({
        name: a.name.replace(' (Bot)', ''),
        hp: a.hp,
        maxHp: a.maxHp,
        status: a.isDead ? '†' : a.isAsleep ? 'Dormido' : a.isFleeing ? 'Huyendo' : 'Activo',
      })),
      enemySummary: enemies.map((e) => {
        const w = getNarrativeWoundState(e.hp, e.maxHp);
        return {
          name: e.name,
          woundLabel: w.label,
          status: e.isDead ? '†' : e.isAsleep ? 'Dormido' : e.isFleeing ? 'Huyendo' : w.label,
        };
      }),
    });
  }

  private syncState() {
    const partyList = this.combatants
      .filter((c) => c.isPc && c.peerId)
      .map((c) => ({ peerId: c.peerId!, name: c.name }));
    this.emit({
      type: 'SYNC_STATE',
      payload: {
        combatActive: true,
        phase: this.phase,
        roundNumber: this.roundNumber,
        isFreeSurpriseRound: false,
        roundIsSimultaneous: this.roundIsSimultaneous,
        activeSide: this.activeSide,
        activeActorId: this.combatants.find((c) => c.peerId === this.playerPeerId)?.id || null,
        combatants: this.combatants.map((c) => ({ ...c })),
        groundItems: [...this.groundItems],
        partyList,
        edition: this.edition,
        gridCalibration: SIM_GRID,
      },
    });
    this.pushStatus();
  }

  public syncPlayerChar(char: CharacterState) {
    const me = this.combatants.find((c) => c.peerId === this.playerPeerId);
    if (!me) return;
    const updated = buildPlayerCombatant(this.playerPeerId, char, this.edition);
    this.combatants = this.combatants.map((c) =>
      c.peerId === this.playerPeerId
        ? {
            ...c,
            name: updated.name,
            hp: Math.max(0, char.hp),
            maxHp: updated.maxHp,
            ac: updated.ac,
            thac0Bonus: updated.thac0Bonus,
            attacks: updated.attacks,
            spells: updated.spells,
            speedFeet: updated.speedFeet,
            movementTotal: updated.speedFeet,
            movementRemaining: Math.max(0, updated.speedFeet - c.movementSpentThisRound),
            isDead: char.hp <= 0,
            shieldBonus: updated.shieldBonus,
          }
        : c
    );
    this.syncState();
  }

  public handlePlayerEnvelope(env: P2PEnvelope) {
    const p = env.payload || {};
    switch (env.type) {
      case 'COMBAT_DECLARATION': {
        if (this.phase !== 'declaration' || this.outcome !== 'ongoing') return;
        const decl = (p.declaration as CombatDeclaration) || { type: 'attack' };
        this.playerDecl = decl;
        if (decl.type === 'turn_undead' || (decl.type === 'spell' && decl.spellName)) {
          this.combatants = this.combatants.map((c) => {
            if (c.peerId !== this.playerPeerId) return c;
            return {
              ...c,
              movementRemaining: 0,
              hasActed: true,
              plannedAction:
                decl.type === 'turn_undead'
                  ? {
                      type: 'turn_undead',
                      clericLevel: decl.clericLevel || 1,
                      turnTable: decl.turnTable,
                      weaponName: 'Expulsar no muertos',
                    }
                  : {
                      type: 'spell',
                      spellName: decl.spellName || 'Conjuro',
                      targetId: decl.targetId || null,
                      targetName: decl.targetName,
                      targetLockedAt: decl.targetId ? Date.now() : undefined,
                    },
            };
          });
        }
        this.declareBots();
        this.addLog(
          `Asalto ${this.roundNumber}: Declaraste «${
            decl.type === 'turn_undead'
              ? 'Expulsar no muertos'
              : decl.type === 'spell'
                ? `Conjuro: ${decl.spellName || '?'}${decl.targetName ? ` → ${decl.targetName}` : ''}`
                : decl.type
          }».`
        );
        this.rollInitiative();
        break;
      }

      case 'TACTICAL_MOVE': {
        const nx = Number(p.x);
        const ny = Number(p.y);
        if (isNaN(nx) || isNaN(ny)) return;
        if (this.phase !== 'side1_input' && this.phase !== 'side2_input') return;
        const mover = this.combatants.find((c) => c.peerId === this.playerPeerId);
        if (!mover || mover.isDead || mover.hp <= 0) return;
        const startX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
        const startY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
        const allowedMov = Math.max(0, mover.movementRemaining + mover.movementSpentThisRound);
        const distFromStart = chebFeet({ x: startX, y: startY }, { x: nx, y: ny });
        if (distFromStart > allowedMov + 1) {
          this.addLog(`Movimiento bloqueado: ${distFromStart}’ desde el inicio (máx ${allowedMov}’).`);
          this.pushStatus();
          return;
        }
        const targetCell = toCell(nx, ny);
        const blocked = this.combatants.some((c) => {
          if (c.id === mover.id || c.isDead || c.hp <= 0) return false;
          const cc = toCell(c.x, c.y);
          return cc.col === targetCell.col && cc.row === targetCell.row;
        });
        if (blocked) return;
        this.combatants = this.combatants.map((c) =>
          c.peerId === this.playerPeerId
            ? {
                ...c,
                x: nx,
                y: ny,
                movementRemaining: Math.max(0, allowedMov - distFromStart),
                movementSpentThisRound: distFromStart,
                movedThisTurn: distFromStart > 0,
              }
            : c
        );
        this.syncState();
        break;
      }

      case 'TACTICAL_END_TURN': {
        if (this.phase !== 'side1_input' && this.phase !== 'side2_input') return;
        if (this.outcome !== 'ongoing') return;
        const rawAction = (p.action as PlannedAction | null) || null;
        const action = rawAction?.targetId && !rawAction.targetLockedAt
          ? { ...rawAction, targetLockedAt: Date.now() }
          : rawAction;
        this.combatants = this.combatants.map((c) =>
          c.peerId === this.playerPeerId ? { ...c, plannedAction: action, hasActed: true } : c
        );
        this.runAutoPlayerTurn();
        break;
      }

      case 'PLAYER_CANCEL_TURN': {
        this.combatants = this.combatants.map((c) =>
          c.peerId === this.playerPeerId ? { ...c, hasActed: false, plannedAction: null } : c
        );
        this.emit({ type: 'TURN_CANCEL_ACK' });
        this.syncState();
        break;
      }

      case 'PICKUP_GROUND_ITEM': {
        const item = this.groundItems.find((g) => g.id === p.itemId);
        if (!item) return;
        this.groundItems = this.groundItems.filter((g) => g.id !== item.id);
        this.emit({ type: 'GIVE_ITEM', payload: { name: item.name, weight: item.weight } });
        if (this.phase !== 'idle') {
          this.combatants = this.combatants.map((c) =>
            c.peerId === this.playerPeerId ? { ...c, hasActed: true, plannedAction: { type: 'loot', weaponName: 'Recoger objeto' } as any } : c
          );
        }
        this.addLog(`Recogiste del suelo: ${item.name}.${this.phase !== 'idle' ? ' (Consume tu turno de combate)' : ''}`);
        this.syncState();
        break;
      }

      case 'PLAYER_LOOT_CORPSE': {
        const corpse = this.combatants.find((c) => c.id === p.corpseId && c.isDead);
        if (!corpse || corpse.lootItems.length === 0) return;
        const looted = [...corpse.lootItems];
        this.combatants = this.combatants.map((c) => (c.id === corpse.id ? { ...c, lootItems: [] } : c));
        for (const it of looted) {
          this.emit({ type: 'GIVE_ITEM', payload: { name: it.name, weight: it.weight } });
        }
        if (this.phase !== 'idle') {
          this.combatants = this.combatants.map((c) =>
            c.peerId === this.playerPeerId ? { ...c, hasActed: true, plannedAction: { type: 'loot', weaponName: `Saquear a ${corpse.name}` } as any } : c
          );
        }
        this.addLog(`Saqueaste a ${corpse.name}: ${looted.map((i) => i.name).join(', ')}.${this.phase !== 'idle' ? ' (Consume tu turno de combate)' : ''}`);
        this.syncState();
        break;
      }

      case 'PLAYER_DROP_ITEM': {
        const me = this.combatants.find((c) => c.peerId === this.playerPeerId);
        if (!me || !p.name) return;
        this.groundItems.push({
          id: `gi_sim_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
          name: String(p.name),
          weight: Number(p.weight) || 0,
          charName: me.name,
          x: me.x,
          y: me.y,
          zone: me.zone,
          originPeerId: this.playerPeerId,
          reachablePeerIds: [this.playerPeerId],
        });
        this.syncState();
        break;
      }
    }
  }

  private declareBots() {
    this.botDecls.clear();
    const livingUndead = this.combatants.some(
      (c) => !c.isPc && !c.isDead && !c.isFleeing && /esqueleto|zombi|necr[oó]fago|momia/i.test(c.name)
    );
    for (const bot of this.combatants) {
      if (!bot.isPc || bot.peerId === this.playerPeerId || bot.isDead || bot.isAsleep) continue;
      if (bot.spells.length > 0) {
        this.botDecls.set(bot.id, { type: 'spell', spellName: bot.spells[0] });
      } else if (/varus/i.test(bot.name) && livingUndead) {
        this.botDecls.set(bot.id, { type: 'turn_undead' });
      } else {
        this.botDecls.set(bot.id, { type: 'attack' });
      }
    }
  }

  private isPlayerActionAutoLocked(): boolean {
    return this.playerDecl?.type === 'turn_undead' || (this.playerDecl?.type === 'spell' && Boolean(this.playerDecl.spellName));
  }

  private runAutoPlayerTurn() {
    if (this.outcome !== 'ongoing') return;
    if (this.phase !== 'side1_input' && this.phase !== 'side2_input') return;
    this.executeBotAllies();
    if (this.roundIsSimultaneous) {
      this.planBotEnemies();
      this.syncState();
      this.resolveCombat('both', () => {
        if (this.outcome === 'ongoing') {
          this.startNextRound();
        }
      });
    } else {
      this.syncState();
      const wasSide1 = this.phase === 'side1_input';
      this.resolveCombat('pcs', () => {
        if (this.outcome !== 'ongoing') return;
        if (wasSide1) {
          this.phase = 'side2_input';
          this.activeSide = 'monsters';
          this.planBotEnemies();
          this.syncState();
          this.resolveCombat('monsters', () => {
            if (this.outcome === 'ongoing') {
              this.startNextRound();
            }
          });
        } else {
          this.startNextRound();
        }
      });
    }
  }

  private rollInitiative() {
    if (this.autoTurnTimer !== null) {
      window.clearTimeout(this.autoTurnTimer);
      this.autoTurnTimer = null;
    }
    const roundSnap = this.roundNumber;
    let pcRoll = rollD(6);
    let monRoll = rollD(6);
    if (this.forceTie) {
      monRoll = pcRoll;
    }
    const autoLocked = this.isPlayerActionAutoLocked();
    const isTie = pcRoll === monRoll;
    const pcWin = pcRoll > monRoll;

    this.roundIsSimultaneous = isTie;
    this.phase = 'side1_input';
    this.activeSide = isTie || pcWin ? 'pcs' : 'monsters';

    const titleText = isTie
      ? '¡INICIATIVA SIMULTÁNEA!'
      : pcWin
        ? '¡AVENTUREROS GANAN INICIATIVA!'
        : '¡ENEMIGOS GANAN INICIATIVA!';
    const descText = isTie
      ? autoLocked
        ? 'Empate en 1d6: ambos bandos actúan a la vez. Tu acción declarada se resolverá automáticamente.'
        : 'Empate en 1d6: elige tu movimiento y acción. Todo se resolverá junto.'
      : pcWin
        ? autoLocked
          ? 'Actuáis primero. Resolviendo tu acción declarada automáticamente...'
          : 'Actuáis primero. Mueve tu token y elige tu acción.'
        : 'Los monstruos y adversarios actúan primero en este asalto.';

    this.addLog(
      isTie
        ? `Iniciativa empate (${pcRoll} vs ${monRoll}): asalto SIMULTÁNEO.`
        : pcWin
          ? `Iniciativa: PJs ganan (${pcRoll} vs ${monRoll}).`
          : `Iniciativa: Enemigos ganan (${monRoll} vs ${pcRoll}). Actúan primero.`
    );
    this.syncState();

    const continueAfterAccept = () => {
      if (this.outcome !== 'ongoing' || this.roundNumber !== roundSnap) return;
      if (isTie || pcWin) {
        if (autoLocked) {
          this.runAutoPlayerTurn();
        } else {
          this.emit({
            type: 'TURN_BANNER',
            payload: { side: 'pcs', text: isTie ? 'SIMULTÁNEO · VUESTRO TURNO' : 'VUESTRO TURNO' },
          });
        }
        return;
      }

      // Monsters won initiative: resolve enemy turn now that user accepted the initiative roll
      this.planBotEnemies();
      this.syncState();
      this.resolveCombat('monsters', () => {
        if (this.outcome !== 'ongoing' || this.roundNumber !== roundSnap) return;
        const meAlive = this.combatants.some((c) => c.peerId === this.playerPeerId && !c.isDead && c.hp > 0);
        this.phase = 'side2_input';
        this.activeSide = 'pcs';
        if (!meAlive) {
          this.emit({
            type: 'TURN_BANNER',
            payload: { side: 'pcs', text: 'CAÍSTE EN COMBATE · TURNO DE ALIADOS' },
          });
          this.syncState();
          this.autoTurnTimer = window.setTimeout(() => {
            this.autoTurnTimer = null;
            if (this.outcome === 'ongoing' && this.roundNumber === roundSnap && this.phase === 'side2_input') {
              this.runAutoPlayerTurn();
            }
          }, 900);
          return;
        }
        this.emit({
          type: 'TURN_BANNER',
          payload: { side: 'pcs', text: autoLocked ? 'RESOLVIENDO ACCIÓN DECLARADA' : 'VUESTRO TURNO' },
        });
        this.syncState();
        if (autoLocked) {
          this.autoTurnTimer = window.setTimeout(() => {
            this.autoTurnTimer = null;
            if (this.outcome === 'ongoing' && this.roundNumber === roundSnap && this.phase === 'side2_input') {
              this.runAutoPlayerTurn();
            }
          }, 900);
        }
      });
    };

    this.queueNarrative(
      {
        id: `sim_init_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        title: `INICIATIVA · ASALTO ${roundSnap}`,
        breakdown: `Aventureros: 1d6 (${pcRoll})  vs  Enemigos: 1d6 (${monRoll})\nCada bando tira su propio dado (no se suman).\n${descText}`,
        finalResult: titleText,
        statusType: isTie ? 'neutral' : pcWin ? 'success' : 'failure',
        dice: [
          { faces: 6, result: pcRoll, label: 'AVENTUREROS', tone: 'ally' },
          { faces: 6, result: monRoll, label: 'ENEMIGOS', tone: 'enemy' },
        ],
        versusRolls: {
          leftLabel: 'AVENTUREROS',
          leftValue: pcRoll,
          leftTone: 'ally',
          rightLabel: 'ENEMIGOS',
          rightValue: monRoll,
          rightTone: 'enemy',
        },
      },
      continueAfterAccept
    );
  }

  private executeBotAllies() {
    const ts = Date.now();
    const livingEnemies = () => this.combatants.filter((c) => !c.isPc && !c.isDead && !c.isFleeing && c.hp > 0);
    for (let i = 0; i < this.combatants.length; i++) {
      const bot = this.combatants[i];
      if (!bot.isPc || bot.peerId === this.playerPeerId || bot.isDead || bot.isAsleep || bot.hasActed) continue;
      const enemies = livingEnemies();
      if (enemies.length === 0) break;
      const decl = this.botDecls.get(bot.id) || { type: 'attack' };

      if (decl.type === 'spell' && bot.spells.length > 0 && bot.damageTakenThisRound === 0) {
        const sp = bot.spells[0];
        this.combatants[i] = {
          ...bot,
          hasActed: true,
          plannedAction: { type: 'spell', spellName: sp, targetId: enemies[0].id, targetName: enemies[0].name, targetLockedAt: ts },
        };
        continue;
      }

      if (decl.type === 'turn_undead') {
        this.combatants[i] = {
          ...bot,
          hasActed: true,
          plannedAction: { type: 'turn_undead', clericLevel: 1, weaponName: 'Expulsar no muertos' },
        };
        continue;
      }

      // Check ranged vs melee
      const rangedAtk = bot.attacks.find((a) => a.isMissile && !a.isMelee);
      const meleeAtk = bot.attacks.find((a) => a.isMelee) || bot.attacks[0];
      const nearest = [...enemies].sort((a, b) => chebFeet(bot, a) - chebFeet(bot, b))[0];
      const dist = chebFeet(bot, nearest);

      if (rangedAtk && dist > 10 && /janari|zorra/i.test(bot.name)) {
        this.combatants[i] = {
          ...bot,
          hasActed: true,
          plannedAction: {
            type: 'missile',
            weaponName: rangedAtk.name,
            dmgFormula: rangedAtk.dmg,
            ba: bot.thac0Bonus + rangedAtk.bonus,
            targetId: nearest.id,
            targetName: nearest.name,
            targetLockedAt: ts,
          },
        };
        continue;
      }

      // Melee: move into range with BFS if not adjacent!
      let nextX = bot.x;
      let nextY = bot.y;
      let spent = bot.movementSpentThisRound;
      if (dist > 10) {
        const step = findMeleeStep(bot, this.combatants, enemies, bot.movementRemaining + bot.movementSpentThisRound);
        if (step) {
          nextX = step.x;
          nextY = step.y;
          spent = step.distFeet;
          this.addLog(`${bot.name} avanza ${step.distFeet}’ para entrar en cuerpo a cuerpo.`);
        }
      }
      const afterPos = { x: nextX, y: nextY };
      const bestTarget = [...enemies].sort((a, b) => chebFeet(afterPos, a) - chebFeet(afterPos, b))[0];
      const postDist = chebFeet(afterPos, bestTarget);
      const chosenAtk = postDist > 10 && bot.attacks.find((a) => a.isMissile) ? bot.attacks.find((a) => a.isMissile)! : meleeAtk;

      this.combatants[i] = {
        ...bot,
        x: nextX,
        y: nextY,
        movementSpentThisRound: spent,
        movementRemaining: Math.max(0, bot.movementTotal - spent),
        movedThisTurn: spent > 0,
        hasActed: true,
        plannedAction: {
          type: chosenAtk?.isMissile && postDist > 10 ? 'missile' : 'melee',
          weaponName: chosenAtk?.name || 'Ataque',
          dmgFormula: chosenAtk?.dmg || '1d6',
          ba: bot.thac0Bonus + (chosenAtk?.bonus || 0),
          isSlowWeapon: isSlowWeapon(chosenAtk?.name || ''),
          targetId: bestTarget.id,
          targetName: bestTarget.name,
          targetLockedAt: ts,
        },
      };
    }
  }

  private planBotEnemies() {
    const ts = Date.now();
    const livingPcs = () => this.combatants.filter((c) => c.isPc && !c.isDead && c.hp > 0);
    for (let i = 0; i < this.combatants.length; i++) {
      const m = this.combatants[i];
      if (m.isPc || m.isDead || m.isAsleep || m.isFleeing || m.hp <= 0) continue;
      const pcs = livingPcs();
      if (pcs.length === 0) break;
      const rangedAtk = m.attacks.find((a) => a.isMissile && !a.isMelee);
      const meleeAtk = m.attacks.find((a) => a.isMelee) || m.attacks[0];
      const nearest = [...pcs].sort((a, b) => chebFeet(m, a) - chebFeet(m, b))[0];
      const dist = chebFeet(m, nearest);

      if (rangedAtk && dist > 10) {
        this.combatants[i] = {
          ...m,
          hasActed: true,
          plannedAction: {
            type: 'missile',
            weaponName: rangedAtk.name,
            dmgFormula: rangedAtk.dmg,
            ba: m.thac0Bonus + rangedAtk.bonus,
            targetId: nearest.id,
            targetName: nearest.name,
            targetLockedAt: ts,
          },
        };
        continue;
      }

      let nextX = m.x;
      let nextY = m.y;
      let spent = m.movementSpentThisRound;
      if (dist > 10) {
        const step = findMeleeStep(m, this.combatants, pcs, m.movementTotal);
        if (step) {
          nextX = step.x;
          nextY = step.y;
          spent = step.distFeet;
          this.addLog(`${m.name} se mueve ${step.distFeet}’ hacia ${nearest.name}.`);
        }
      }
      const afterPos = { x: nextX, y: nextY };
      const tgt = [...pcs].sort((a, b) => chebFeet(afterPos, a) - chebFeet(afterPos, b))[0];
      this.combatants[i] = {
        ...m,
        x: nextX,
        y: nextY,
        movementSpentThisRound: spent,
        movementRemaining: Math.max(0, m.movementTotal - spent),
        movedThisTurn: spent > 0,
        hasActed: true,
        plannedAction: {
          type: meleeAtk ? 'melee' : 'missile',
          weaponName: meleeAtk?.name || 'Ataque',
          dmgFormula: meleeAtk?.dmg || '1d6',
          ba: m.thac0Bonus + (meleeAtk?.bonus || 0),
          targetId: tgt.id,
          targetName: tgt.name,
          targetLockedAt: ts,
        },
      };
    }
  }

  private resolveCombat(side: 'pcs' | 'monsters' | 'both', onComplete?: () => void) {
    const titlePrefix =
      side === 'both'
        ? `ASALTO ${this.roundNumber} · SIMULTÁNEO`
        : side === 'pcs'
          ? `ASALTO ${this.roundNumber} · PJs`
          : `ASALTO ${this.roundNumber} · ENEMIGOS`;

    let simList: Combatant[] = this.combatants.map((c) => ({ ...c }));
    // In simultaneous clashes, resolve physical attacks before spells/turn_undead so anyone felled cannot cast or turn
    const orderRank = (c: Combatant) => {
      const t = c.plannedAction?.type || 'melee';
      if (t === 'flee' || t === 'retreat') return 1;
      if (t === 'missile') return 2;
      if (side === 'both') {
        if (t === 'spell' || t === 'turn_undead') return 4;
        return 3;
      }
      if (t === 'spell' || t === 'turn_undead') return 3;
      return 4;
    };
    const actors = simList
      .filter((c) => {
        if (c.isDead || c.isAsleep || c.isFleeing || c.hp <= 0) return false;
        if (side === 'both') return true;
        return side === 'pcs' ? c.isPc : !c.isPc;
      })
      .sort((a, b) => orderRank(a) - orderRank(b));

    let queuedAny = false;
    const queuedItems: { narrative: DiceNarrative; onDone?: () => void }[] = [];
    const uid = (tag: string) => `sim_${tag}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

    for (const actor of actors) {
      const freshActor = simList.find((c) => c.id === actor.id);
      if (!freshActor || freshActor.isAsleep) continue;
      const act = freshActor.plannedAction;
      if (!act) continue;
      if (freshActor.isDead || freshActor.hp <= 0) {
        if (act.type === 'spell' || act.type === 'turn_undead') {
          const isPlayer = freshActor.peerId === this.playerPeerId;
          const failTitle = act.type === 'spell' ? `«${act.spellName || 'Conjuro'}»` : 'Expulsar no muertos';
          const msg = `${freshActor.name} cayó abatido antes de poder completar ${failTitle}.`;
          this.addLog(msg);
          queuedItems.push({
            narrative: {
              id: uid('fallcast'),
              title: `${titlePrefix} · ABATIDO ANTES DE ACTUAR`,
              breakdown: msg,
              finalResult: 'ACCIÓN CANCELADA',
              statusType: 'failure',
              dice: [],
            },
            onDone: () => {
              if (isPlayer && act.type === 'spell') {
                this.emit({ type: 'SPELL_INTERRUPTED', payload: { spellName: act.spellName || 'Conjuro' } });
              }
              this.syncState();
            },
          });
          queuedAny = true;
        }
        continue;
      }

      if (act.type === 'retreat' || act.type === 'flee') {
        const msg = `${freshActor.name} ${act.type === 'flee' ? 'huye del combate' : 'se retira ordenadamente'}.`;
        this.addLog(msg);
        queuedItems.push({
          narrative: {
            id: uid('ret'),
            title: `${titlePrefix} · ${freshActor.name.toUpperCase()}`,
            breakdown: msg,
            finalResult: act.type === 'flee' ? 'HUIDA' : 'RETIRADA',
            statusType: 'neutral',
            dice: [],
          },
        });
        queuedAny = true;
        continue;
      }

      if (act.type === 'spell') {
        const spName = act.spellName || 'Conjuro';
        if (freshActor.damageTakenThisRound > 0) {
          const msg = `${freshActor.name} pierde la concentración al recibir daño: ¡«${spName}» queda INTERRUMPIDO!`;
          this.addLog(msg);
          const isPlayer = freshActor.peerId === this.playerPeerId;
          queuedItems.push({
            narrative: {
              id: uid('spint'),
              title: `${titlePrefix} · CONJURO INTERRUMPIDO`,
              breakdown: msg,
              finalResult: 'CONJURO PERDIDO',
              statusType: 'failure',
              dice: [],
            },
            onDone: () => {
              if (isPlayer) this.emit({ type: 'SPELL_INTERRUPTED', payload: { spellName: spName } });
              this.syncState();
            },
          });
          queuedAny = true;
          continue;
        }

        if (/dormir/i.test(spName)) {
          const d1 = rollD(8);
          const d2 = rollD(8);
          const hdPool = d1 + d2;
          let used = 0;
          const sleptIds: string[] = [];
          const sleptNames: string[] = [];
          const livingTargets = simList.filter((c) => !c.isPc && !c.isDead && !c.isAsleep && !/esqueleto|zombi/i.test(c.name));
          for (const t of livingTargets) {
            if (used + 1 <= hdPool) {
              used += 1;
              sleptIds.push(t.id);
              sleptNames.push(t.name);
              simList = simList.map((c) => (c.id === t.id ? { ...c, isAsleep: true } : c));
            }
          }
          const casterId = freshActor.id;
          const isPlayer = freshActor.peerId === this.playerPeerId;
          const msg = `${freshActor.name} lanza Dormir (2d8 = ${d1}+${d2} = ${hdPool} DG): ${
            sleptNames.length ? `duerme a ${sleptNames.join(', ')}.` : 'sin objetivos válidos.'
          }`;
          this.addLog(msg);
          queuedItems.push({
            narrative: {
              id: uid('sleep'),
              title: `${titlePrefix} · ${freshActor.name.toUpperCase()} LANZA DORMIR`,
              breakdown: msg,
              finalResult: sleptNames.length ? `DUERME A ${sleptNames.length} ENEMIGO(S)` : 'SIN EFECTO',
              statusType: sleptNames.length ? 'success' : 'neutral',
              totalValue: hdPool,
              dice: [
                { faces: 8, result: d1 },
                { faces: 8, result: d2 },
              ],
            },
            onDone: () => {
              this.combatants = this.combatants.map((c) => {
                if (sleptIds.includes(c.id)) return { ...c, isAsleep: true };
                if (c.id === casterId && !isPlayer) return { ...c, spells: c.spells.slice(1) };
                return c;
              });
              if (isPlayer) this.emit({ type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
              this.syncState();
            },
          });
          queuedAny = true;
        } else if (/encantar/i.test(spName)) {
          const tgt = simList.find((c) => c.id === act.targetId && !c.isDead) || simList.find((c) => !c.isPc && !c.isDead);
          const casterId = freshActor.id;
          const isPlayer = freshActor.peerId === this.playerPeerId;
          if (tgt && !/esqueleto|zombi/i.test(tgt.name)) {
            const save = rollD(20);
            const resisted = save >= 16;
            if (!resisted) {
              simList = simList.map((c) => (c.id === tgt.id ? { ...c, isFleeing: true } : c));
            }
            const tgtId = tgt.id;
            const msg = `${freshActor.name} lanza Encantar persona sobre ${tgt.name}: tirada de salvación ${save} (necesita 16+). ${
              resisted ? '¡Resiste el conjuro!' : '¡Queda encantado y deja de luchar!'
            }`;
            this.addLog(msg);
            queuedItems.push({
              narrative: {
                id: uid('charm'),
                title: `${titlePrefix} · ENCANTAR PERSONA`,
                breakdown: msg,
                finalResult: resisted ? 'SALVADO (SIN EFECTO)' : '¡OBJETIVO ENCANTADO!',
                statusType: resisted ? 'failure' : 'success',
                totalValue: save,
                dice: [{ faces: 20, result: save }],
              },
              onDone: () => {
                this.combatants = this.combatants.map((c) => {
                  if (c.id === tgtId && !resisted) return { ...c, isFleeing: true };
                  if (c.id === casterId && !isPlayer) return { ...c, spells: c.spells.slice(1) };
                  return c;
                });
                if (isPlayer) this.emit({ type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
                this.syncState();
              },
            });
          } else {
            const msg = `${freshActor.name} lanza ${spName}: sin efecto en no muertos.`;
            this.addLog(msg);
            queuedItems.push({
              narrative: {
                id: uid('spnone'),
                title: `${titlePrefix} · ${spName.toUpperCase()}`,
                breakdown: msg,
                finalResult: 'SIN EFECTO',
                statusType: 'neutral',
                dice: [],
              },
              onDone: () => {
                if (isPlayer) this.emit({ type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
                else {
                  this.combatants = this.combatants.map((c) =>
                    c.id === casterId ? { ...c, spells: c.spells.slice(1) } : c
                  );
                }
                this.syncState();
              },
            });
          }
          queuedAny = true;
        } else {
          const casterId = freshActor.id;
          const isPlayer = freshActor.peerId === this.playerPeerId;
          const msg = `${freshActor.name} lanza ${spName}.`;
          this.addLog(msg);
          queuedItems.push({
            narrative: {
              id: uid('sp'),
              title: `${titlePrefix} · ${spName.toUpperCase()}`,
              breakdown: msg,
              finalResult: 'CONJURO LANZADO',
              statusType: 'success',
              dice: [],
            },
            onDone: () => {
              if (isPlayer) this.emit({ type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
              else {
                this.combatants = this.combatants.map((c) =>
                  c.id === casterId ? { ...c, spells: c.spells.slice(1) } : c
                );
              }
              this.syncState();
            },
          });
          queuedAny = true;
        }
        continue;
      }

      if (act.type === 'turn_undead') {
        const d1 = rollD(6);
        const d2 = rollD(6);
        const roll = d1 + d2;
        const undead = simList.filter((c) => !c.isPc && !c.isDead && !c.isFleeing && /esqueleto|zombi|necr[oó]fago|momia/i.test(c.name));
        const ok = undead.length > 0 && roll >= 7;
        const fled = ok ? undead.slice(0, 2) : [];
        const fledIds = fled.map((u) => u.id);
        for (const u of fled) {
          simList = simList.map((c) => (c.id === u.id ? { ...c, isFleeing: true } : c));
        }
        const msg =
          undead.length === 0
            ? `${freshActor.name} invoca su símbolo sagrado, pero no hay no muertos activos.`
            : ok
              ? `${freshActor.name} alza su símbolo sagrado (2d6 = ${d1}+${d2} = ${roll} vs 7): ¡expulsa a ${fled.map((u) => u.name).join(', ')}!`
              : `${freshActor.name} alza su símbolo sagrado (2d6 = ${d1}+${d2} = ${roll} vs 7): los no muertos no retroceden.`;
        this.addLog(msg);
        queuedItems.push({
          narrative: {
            id: uid('turn'),
            title: `${titlePrefix} · EXPULSAR NO MUERTOS`,
            breakdown: msg,
            finalResult: undead.length === 0 ? 'SIN OBJETIVOS' : ok ? '¡ÉXITO! HUYEN' : 'FALLO',
            statusType: ok ? 'success' : 'failure',
            totalValue: roll,
            dice: [
              { faces: 6, result: d1 },
              { faces: 6, result: d2 },
            ],
          },
          onDone: () => {
            if (fledIds.length > 0) {
              this.combatants = this.combatants.map((c) => (fledIds.includes(c.id) ? { ...c, isFleeing: true } : c));
            }
            this.syncState();
          },
        });
        queuedAny = true;
        continue;
      }

      // Melee or Missile Attack — EACH gets its own modal!
      let tgt = simList.find((c) => c.id === act.targetId && !c.isDead && c.hp > 0);
      if (!tgt) {
        tgt = simList.find((c) => c.isPc !== freshActor.isPc && !c.isDead && !c.isFleeing && c.hp > 0);
      }
      if (!tgt) continue;
      const distFt = chebFeet(freshActor, tgt);
      if (act.type === 'melee' && distFt > 10) {
        const msg = `${freshActor.name} intenta golpear a ${tgt.name}, pero está fuera de alcance (${distFt}’).`;
        this.addLog(msg);
        queuedItems.push({
          narrative: {
            id: uid('oor'),
            title: `${titlePrefix} · ${freshActor.name.toUpperCase()}`,
            breakdown: msg,
            finalResult: 'FUERA DE ALCANCE',
            statusType: 'neutral',
            dice: [],
          },
        });
        queuedAny = true;
        continue;
      }

      const d20 = rollD(20);
      const mod = (act.ba || 0) + (act.backstab ? 4 : 0) + (act.flankAttack ? 2 : 0) + (act.rangeMod || 0);
      const total = d20 + mod;
      const hit = d20 === 20 || (d20 !== 1 && total >= tgt.ac);
      const wName = act.weaponName || 'ataque';
      const isPlayerActor = freshActor.peerId === this.playerPeerId;
      const isPlayerTarget = tgt.peerId === this.playerPeerId;
      const tgtId = tgt.id;
      const tgtName = tgt.name;
      const tgtAc = tgt.ac;
      const tgtMaxHp = tgt.maxHp;
      const attackVerb = act.type === 'missile' ? 'dispara contra' : 'ataca a';

      if (hit) {
        const dmgRes = rollDiceFormula(act.dmgFormula || '1d6');
        const dmg = Math.max(1, act.backstab ? dmgRes.total * 2 : dmgRes.total);
        const nextHp = Math.max(0, tgt.hp - dmg);
        const killed = nextHp <= 0;
        simList = simList.map((c) =>
          c.id === tgtId
            ? { ...c, hp: nextHp, isDead: killed, isAsleep: false, damageTakenThisRound: c.damageTakenThisRound + dmg }
            : c
        );

        const wound = getNarrativeWoundState(nextHp, tgtMaxHp);
        const targetStatusLine = killed
          ? `† ¡${tgtName.toUpperCase()} CAE ABATIDO AL SUELO!`
          : tgt.isPc
            ? `${tgtName} queda con ${nextHp}/${tgtMaxHp} PG (${wound.label}).`
            : `${tgtName} ${wound.phrase}.`;

        const hitLine = `${freshActor.name} ${attackVerb} ${tgtName} con ${wName}: 1d20 (${d20})${
          mod ? `${mod >= 0 ? '+' : ''}${mod}` : ''
        } = ${total} vs CA ${tgtAc} → ¡IMPACTO! Causa ${dmg} PG de daño${act.backstab ? ' (puñalada ×2)' : ''}.`;

        this.addLog(`¡IMPACTO! ${hitLine}`);
        if (killed) this.addLog(targetStatusLine);

        const diceArr: DiceNarrative['dice'] = [{ faces: 20, result: d20 }];
        const dmgDieMatch = (act.dmgFormula || '1d6').match(/(\d*)d(\d+)/i);
        if (dmgDieMatch) {
          const faces = Number(dmgDieMatch[2]) || 6;
          if (Array.isArray(dmgRes.rolls) && dmgRes.rolls.length > 0) {
            dmgRes.rolls.forEach((rv: number) => diceArr.push({ faces, result: rv }));
          } else {
            diceArr.push({ faces, result: Math.min(faces, Math.max(1, dmg)) });
          }
        }

        // For the player viewing combat: enemy hitting PC/ally is BAD (failure/red), PC/ally hitting enemy is GOOD (success/green)!
        const isEnemyAttackingUs = !freshActor.isPc && tgt.isPc;

        queuedItems.push({
          narrative: {
            id: uid('hit'),
            title: `${freshActor.name.toUpperCase()} → ${tgtName.toUpperCase()}`,
            breakdown: `${hitLine}\n${targetStatusLine}`,
            finalResult: killed
              ? `† ¡${tgtName.toUpperCase()} HA CAÍDO! (-${dmg} PG)`
              : `¡IMPACTO! -${dmg} PG`,
            statusType: isEnemyAttackingUs ? 'failure' : 'success',
            totalValue: total,
            dice: diceArr,
          },
          onDone: () => {
            if (act.type === 'missile' && isPlayerActor) {
              this.emit({
                type: 'MISSILE_FIRED',
                payload: { reqAmmo: act.reqAmmo || null, thrownKey: act.thrownKey || null },
              });
            }
            this.combatants = this.combatants.map((c) =>
              c.id === tgtId
                ? {
                    ...c,
                    hp: nextHp,
                    isDead: killed,
                    isAsleep: false,
                    damageTakenThisRound: c.damageTakenThisRound + dmg,
                  }
                : c
            );
            if (isPlayerTarget) {
              this.emit({ type: 'APPLY_HP_DELTA', payload: { delta: -dmg, newHp: nextHp } });
              if (killed) this.emit({ type: 'PC_DEATH' });
            }
            if (killed && !tgt.isPc) {
              const xpVal = tgt.fullStats && 'px' in tgt.fullStats ? parseBestiaryXp(tgt.fullStats.px) : 10;
              const livingPcs = this.combatants.filter((c) => c.isPc && !c.isDead && c.hp > 0);
              const share = Math.max(1, Math.round(xpVal / Math.max(1, livingPcs.length)));
              this.emit({ type: 'GIVE_XP', payload: { amount: share, silent: true } });
              this.addLog(`+${share} PX ganados por derrotar a ${tgtName} (${xpVal} PX base).`);
            }
            this.syncState();
          },
        });
      } else {
        const missLine = `${freshActor.name} ${attackVerb} ${tgtName} con ${wName}: 1d20 (${d20})${
          mod ? `${mod >= 0 ? '+' : ''}${mod}` : ''
        } = ${total} vs CA ${tgtAc} → FALLO.`;
        this.addLog(missLine);
        const isEnemyAttackingUs = !freshActor.isPc && tgt.isPc;

        queuedItems.push({
          narrative: {
            id: uid('miss'),
            title: `${freshActor.name.toUpperCase()} → ${tgtName.toUpperCase()}`,
            breakdown: missLine,
            finalResult: isEnemyAttackingUs ? 'ESQUIVADO (FALLO)' : 'FALLO',
            statusType: isEnemyAttackingUs ? 'success' : 'failure',
            totalValue: total,
            dice: [{ faces: 20, result: d20 }],
          },
          onDone: () => {
            if (act.type === 'missile' && isPlayerActor) {
              this.emit({
                type: 'MISSILE_FIRED',
                payload: { reqAmmo: act.reqAmmo || null, thrownKey: act.thrownKey || null },
              });
            }
            this.syncState();
          },
        });
      }
      queuedAny = true;
    }

    // Check enemy morale at half dead
    const allEnemies = simList.filter((c) => !c.isPc);
    const livingEnemies = allEnemies.filter((c) => !c.isDead && !c.isFleeing && !c.isAsleep && c.hp > 0);
    if (!this.moraleCheckedHalf && livingEnemies.length > 0 && livingEnemies.length <= Math.floor(allEnemies.length / 2)) {
      this.moraleCheckedHalf = true;
      const moraleVal = livingEnemies[0].morale;
      if (moraleVal < 12) {
        const d1 = rollD(6);
        const d2 = rollD(6);
        const mRoll = d1 + d2;
        const breaks = mRoll > moraleVal;
        if (breaks) {
          simList = simList.map((c) => (!c.isPc && !c.isDead && !c.isAsleep ? { ...c, isFleeing: true } : c));
        }
        const mMsg = `Moral enemiga (2d6 = ${d1}+${d2} = ${mRoll} vs ML ${moraleVal}): ${
          breaks ? '¡la moral se rompe y los supervivientes huyen!' : 'mantienen la línea.'
        }`;
        this.addLog(mMsg);
        queuedItems.push({
          narrative: {
            id: uid('mor'),
            title: 'CHEQUEO DE MORAL ENEMIGA (2D6)',
            breakdown: mMsg,
            finalResult: breaks ? '¡MORAL ROTA — HUYEN!' : 'RESISTEN',
            statusType: breaks ? 'success' : 'failure',
            totalValue: mRoll,
            dice: [
              { faces: 6, result: d1 },
              { faces: 6, result: d2 },
            ],
          },
          onDone: () => {
            if (breaks) {
              this.combatants = this.combatants.map((c) =>
                !c.isPc && !c.isDead && !c.isAsleep ? { ...c, isFleeing: true } : c
              );
            }
            this.syncState();
          },
        });
        queuedAny = true;
      }
    }

    const finalizePass = () => {
      const livingEnemies = this.combatants.filter((c) => !c.isPc && !c.isDead && !c.isFleeing && c.hp > 0);
      const anyEnemyActive = livingEnemies.length > 0;
      const anyPcActive = this.combatants.some((c) => c.isPc && !c.isDead && c.hp > 0);
      if (!anyEnemyActive) {
        this.outcome = 'victory';
        this.phase = 'idle';
        this.activeSide = null;
        this.addLog('¡Victoria! Todos los enemigos han caído o huido. Puedes saquear sus cadáveres.');
        this.syncState();
        this.queueNarrative({
          id: uid('win'),
          title: 'FIN DEL COMBATE',
          breakdown: 'Todos los enemigos han caído o huido. Puedes saquear sus cadáveres.',
          finalResult: '¡VICTORIA!',
          statusType: 'success',
          dice: [],
        });
        return;
      }
      if (!anyPcActive) {
        this.outcome = 'defeat';
        this.phase = 'idle';
        this.activeSide = null;
        this.addLog('Derrota: todo el grupo ha caído.');
        this.syncState();
        this.queueNarrative({
          id: uid('lose'),
          title: 'FIN DEL COMBATE',
          breakdown: 'Todos los miembros del grupo han caído en combate.',
          finalResult: '† DERROTA DEL GRUPO',
          statusType: 'failure',
          dice: [],
        });
        return;
      }
      this.syncState();
      if (onComplete) onComplete();
    };

    if (!queuedAny) {
      finalizePass();
      return;
    }

    queuedItems.forEach((item, idx) => {
      const isLast = idx === queuedItems.length - 1;
      const prevDone = item.onDone;
      this.queueNarrative(item.narrative, () => {
        if (prevDone) prevDone();
        if (isLast) finalizePass();
      });
    });
  }

  private startNextRound() {
    this.roundNumber += 1;
    this.phase = 'declaration';
    this.activeSide = null;
    this.roundIsSimultaneous = false;
    this.playerDecl = null;
    this.combatants = this.combatants.map((c) => ({
      ...c,
      hasActed: false,
      movedThisTurn: false,
      plannedAction: null,
      damageTakenThisRound: 0,
      saveFailedThisRound: false,
      roundStartX: c.x,
      roundStartY: c.y,
      movementRemaining: c.movementTotal,
      movementSpentThisRound: 0,
    }));
    this.emit({ type: 'ROUND_END_ADVANCE', payload: { rounds: 1 } });
    this.addLog(`--- Comienza el Asalto ${this.roundNumber} (Declaración e Iniciativa) ---`);
    this.syncState();
    if (this.narrativeVisible || this.narrativeQueue.length > 0) {
      this.pendingDeclarationRound = this.roundNumber;
    } else {
      this.emit({ type: 'OPEN_DECLARATION_MODAL', payload: { round: this.roundNumber } });
    }
  }
}
