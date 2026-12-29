import { PREGEN_CHARACTERS } from '../data/pregents';
import {
  calculateCharacterAC,
  calculateCharacterEncumbrance,
  detectCharacterWeapons,
  evaluateFleeAttempt,
  getCombatantExplorationSpeed,
  getEffectiveAbilities,
  getNarrativeWoundState,
  isSlowWeapon,
  OSE,
  parseBestiaryXp,
  rollDiceFormula,
} from '../data/oseRules';
import { resolveMonsterPortraitUrl } from '../utils/tokenPortraits';
import { isGridMoveReachable } from '../utils/gridFootprint';
import { pickEnemyDeathLine, pickPcDeathLine } from '../components/common/DramaticBanner';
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
  deathsDoor?: boolean;
  roundNumber: number;
  phase: CombatPhase;
  activeSide: 'pcs' | 'monsters' | null;
  roundIsSimultaneous: boolean;
  outcome: 'ongoing' | 'victory' | 'defeat' | 'fled';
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

const getTokenFp = (c: { x: number; y: number; gridSize?: number }) => {
  const s = Math.max(1, Math.round(c.gridSize || 1));
  const half = s * 0.5;
  const startCol = Math.round(c.x / SIM_GRID.cellWidthPx - half);
  const startRow = Math.round(c.y / SIM_GRID.cellHeightPx - half);
  return { startCol, endCol: startCol + s - 1, startRow, endRow: startRow + s - 1 };
};

const chebFeet = (
  a: { x: number; y: number; gridSize?: number },
  b: { x: number; y: number; gridSize?: number }
) => {
  const fa = getTokenFp(a);
  const fb = getTokenFp(b);
  const gapCols = Math.max(0, fb.startCol - fa.endCol, fa.startCol - fb.endCol);
  const gapRows = Math.max(0, fb.startRow - fa.endRow, fa.startRow - fb.endRow);
  return Math.max(gapCols, gapRows) * SIM_GRID.scaleFeet;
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
  const occupied = new Set<string>();
  combatants
    .filter((c) => c.id !== mover.id && !c.isDead && c.hp > 0)
    .forEach((c) => {
      const fp = getTokenFp(c);
      for (let r = fp.startRow; r <= fp.endRow; r++) {
        for (let col = fp.startCol; col <= fp.endCol; col++) {
          occupied.add(`${col},${r}`);
        }
      }
    });
  const enemyFootprints = enemies.map((e) => getTokenFp(e));
  const minDistToEnemy = (col: number, row: number) =>
    Math.min(
      ...enemyFootprints.map((ef) => {
        const gc = Math.max(0, ef.startCol - col, col - ef.endCol);
        const gr = Math.max(0, ef.startRow - row, row - ef.endRow);
        return Math.max(gc, gr);
      })
    );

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

function findRetreatStep(
  mover: Combatant,
  combatants: Combatant[],
  enemies: Combatant[],
  maxFeet: number
): { x: number; y: number; distFeet: number } | null {
  if (maxFeet <= 0) return null;
  const rawCells = Math.floor(maxFeet / SIM_GRID.scaleFeet);
  const maxCells = rawCells === 0 && mover.movementTotal >= SIM_GRID.scaleFeet ? 1 : rawCells;
  if (maxCells <= 0) return null;

  const startX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
  const startY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
  const start = toCell(startX, startY);
  const occupied = new Set<string>();
  combatants
    .filter((c) => c.id !== mover.id && !c.isDead && !c.hasFled && c.hp > 0)
    .forEach((c) => {
      const fp = getTokenFp(c);
      for (let r = fp.startRow; r <= fp.endRow; r++) {
        for (let col = fp.startCol; col <= fp.endCol; col++) {
          occupied.add(`${col},${r}`);
        }
      }
    });

  const enemyFootprints = enemies.map((e) => getTokenFp(e));
  const minDistToEnemy = (col: number, row: number) => {
    if (enemyFootprints.length === 0) return 99;
    return Math.min(
      ...enemyFootprints.map((ef) => {
        const gc = Math.max(0, ef.startCol - col, col - ef.endCol);
        const gr = Math.max(0, ef.startRow - row, row - ef.endRow);
        return Math.max(gc, gr);
      })
    );
  };
  const isEdge = (col: number, row: number) =>
    col === 0 || row === 0 || col >= SIM_GRID.gridColumns - 1 || row >= SIM_GRID.gridRows - 1;

  let best = {
    col: start.col,
    row: start.row,
    distCells: 0,
    enemyDist: minDistToEnemy(start.col, start.row),
    edge: isEdge(start.col, start.row),
  };

  const queue: { col: number; row: number; steps: number }[] = [{ col: start.col, row: start.row, steps: 0 }];
  const visited = new Set<string>([`${start.col},${start.row}`]);
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const eDist = minDistToEnemy(cur.col, cur.row);
    const edge = isEdge(cur.col, cur.row);
    const key = `${cur.col},${cur.row}`;
    if (!occupied.has(key) && (cur.col !== start.col || cur.row !== start.row)) {
      const betterDist = eDist > best.enemyDist;
      const sameDistPreferEdgeOrMaxMove =
        eDist === best.enemyDist && ((edge && !best.edge) || (edge === best.edge && cur.steps > best.distCells));
      if (betterDist || sameDistPreferEdgeOrMaxMove) {
        best = { col: cur.col, row: cur.row, distCells: cur.steps, enemyDist: eDist, edge };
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

  if (best.col === start.col && best.row === start.row) return null;
  const pos = cellCenter(best.col, best.row);
  return {
    x: pos.x,
    y: pos.y,
    distFeet: Math.max(Math.abs(best.col - start.col), Math.abs(best.row - start.row)) * SIM_GRID.scaleFeet,
  };
}

function evaluateEscapeSim(mover: Combatant, all: Combatant[]) {
  return evaluateFleeAttempt(mover, all);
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
      explorationSpeedFeet: speed * 3,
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
      portraitUrl: resolveMonsterPortraitUrl(name),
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
  const bestMelee =
    (char.selectedMeleeName && wInfo.melee.find((m) => m.name === char.selectedMeleeName)) ||
    wInfo.melee.find((m) => m.name !== 'Desarmado (1d2)' && !/\bantorcha\b/i.test(m.name)) ||
    wInfo.melee[0];
  const bestMissile =
    (char.selectedMissileName && wInfo.missile.find((r) => r.name === char.selectedMissileName)) ||
    wInfo.missile[0];
  const attacks: Combatant['attacks'] = [];
  if (bestMelee) {
    attacks.push({
      name: bestMelee.name,
      dmg: bestMelee.dmg,
      count: 1,
      isMelee: true,
      isMissile: false,
      bonus: bestMelee.bonus,
    });
  }
  if (bestMissile) {
    attacks.push({
      name: bestMissile.name,
      dmg: bestMissile.dmg,
      count: 1,
      isMelee: false,
      isMissile: true,
      bonus: bestMissile.bonus,
      reqAmmo: bestMissile.reqAmmo,
      thrownKey: bestMissile.thrownKey,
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
    explorationSpeedFeet: enc.explorationFt || speed * 3,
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
  const preferredOrder = [
    'qs_korag_fighter',
    'qs_varus_cleric',
    'qs_janari_magic_user',
    'qs_zorra_thief',
    'qs_besmar_dwarf',
    'qs_dragonfly_elf',
    'qs_erskine_halfling',
  ];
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
      explorationSpeedFeet: speed * 3,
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
  private deathsDoor = false;
  private roundNumber = 1;
  private phase: CombatPhase = 'declaration';
  private activeSide: 'pcs' | 'monsters' | null = null;
  private roundIsSimultaneous = false;
  private outcome: 'ongoing' | 'victory' | 'defeat' | 'fled' = 'ongoing';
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

  public setDeathsDoor(val: boolean) {
    this.deathsDoor = val;
    this.syncState();
    this.pushStatus();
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
    const safeChar = char.hp > 0 ? char : { ...char, hp: Math.max(1, char.maxHp || 1) };
    const pc = buildPlayerCombatant(this.playerPeerId, safeChar, this.edition);
    const allies = buildBotAllies(safeChar.name, this.edition);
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
    const allies = this.combatants.filter((c) => (c.isPc || c.isNpcAlly) && c.peerId !== this.playerPeerId);
    const enemies = this.combatants.filter((c) => !c.isPc && !c.isNpcAlly);
    this.onStatus({
      preset: this.preset,
      forceTie: this.forceTie,
      deathsDoor: this.deathsDoor,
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
        status: a.isDead ? '☠︎' : a.isStabilized ? 'Estab.' : a.isAtDeathsDoor ? 'Moribundo' : a.isAsleep ? 'Dormido' : a.isFleeing ? 'Huyendo' : 'Activo',
      })),
      enemySummary: enemies.map((e) => {
        const w = getNarrativeWoundState(e.hp, e.maxHp);
        return {
          name: e.name,
          woundLabel: w.label,
          status: e.isDead && e.isFleeing ? 'Expulsado' : e.hasFled ? 'Escapó' : e.isDead ? '☠︎' : e.isAsleep ? 'Dormido' : e.isFleeing ? 'Huyendo' : w.label,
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
        combatActive: this.outcome === 'ongoing',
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
    this.combatants = this.combatants.map((c) => {
      if (c.peerId !== this.playerPeerId) return c;
      const cap =
        c.plannedAction?.type === 'spell' || c.plannedAction?.type === 'turn_undead'
          ? 0
          : c.plannedAction?.type === 'flee' || c.isFleeing
            ? getCombatantExplorationSpeed(updated)
            : c.plannedAction?.type === 'retreat'
              ? Math.floor(updated.speedFeet / 2)
              : updated.speedFeet;
      return {
        ...c,
        name: updated.name,
        hp: Math.max(0, char.hp),
        maxHp: updated.maxHp,
        ac: updated.ac,
        thac0Bonus: updated.thac0Bonus,
        attacks: updated.attacks,
        spells: updated.spells,
        speedFeet: updated.speedFeet,
        explorationSpeedFeet: updated.explorationSpeedFeet,
        movementTotal: updated.speedFeet,
        movementRemaining: Math.max(0, cap - c.movementSpentThisRound),
        isDead: char.hp <= 0,
        shieldBonus: updated.shieldBonus,
      };
    });
    this.syncState();
  }

  public handlePlayerEnvelope(env: P2PEnvelope) {
    const p = env.payload || {};
    switch (env.type) {
      case 'COMBAT_DECLARATION': {
        if (this.phase !== 'declaration' || this.outcome !== 'ongoing') return;
        const decl = (p.declaration as CombatDeclaration) || { type: 'attack' };
        const me = this.combatants.find((c) => c.peerId === this.playerPeerId);
        if (!me || me.isDead || me.hasFled) return;
        this.playerDecl = decl;
        const isNoMoveAction = decl.type === 'turn_undead' || (decl.type === 'spell' && Boolean(decl.spellName));
        const isAutoLocked = decl.type === 'turn_undead';
        this.combatants = this.combatants.map((c) => {
          if (c.peerId !== this.playerPeerId) return c;
          const nextMov = isNoMoveAction
            ? 0
            : decl.type === 'retreat'
              ? Math.floor(c.movementTotal / 2)
              : decl.type === 'flee'
                ? getCombatantExplorationSpeed(c)
                : c.movementTotal;
          return {
            ...c,
            movementRemaining: nextMov,
            movementSpentThisRound: 0,
            isFleeing: decl.type === 'flee',
            autoRetreatBonus: decl.type === 'retreat' || decl.type === 'flee',
            hasActed: isAutoLocked,
            plannedAction:
              decl.type === 'turn_undead'
                ? {
                    type: 'turn_undead',
                    clericLevel: decl.clericLevel || 1,
                    turnTable: decl.turnTable,
                    weaponName: 'Expulsar no muertos',
                  }
                : decl.type === 'spell' && decl.spellName
                  ? {
                      type: 'spell',
                      spellName: decl.spellName || 'Conjuro',
                      targetId: decl.targetId || null,
                      targetName: decl.targetName,
                      targetLockedAt: decl.targetId ? Date.now() : undefined,
                    }
                  : decl.type === 'retreat'
                    ? { type: 'retreat' }
                    : decl.type === 'flee'
                      ? { type: 'flee' }
                      : null,
          };
        });
        this.declareBots();
        const declText =
          decl.type === 'turn_undead'
            ? 'Expulsar no muertos'
            : decl.type === 'spell'
              ? `Conjuro: ${decl.spellName || '?'}${decl.targetName ? ` → ${decl.targetName}` : ''}`
              : decl.type === 'retreat'
                ? `Retirada defensiva (máx ${Math.floor(me.movementTotal / 2)}’ de combate)`
                : decl.type === 'flee'
                  ? `Huida (máx ${getCombatantExplorationSpeed(me)}’ de exploración)`
                  : `Combate normal (máx ${me.movementTotal}’ de combate)`;
        this.addLog(`Asalto ${this.roundNumber}: Declaraste «${declText}».`);
        this.rollInitiative();
        break;
      }

      case 'TACTICAL_MOVE': {
        const nx = Number(p.x);
        const ny = Number(p.y);
        if (isNaN(nx) || isNaN(ny)) return;
        const outOfCombat = this.phase === 'idle';
        if (!outOfCombat && this.phase !== 'side1_input' && this.phase !== 'side2_input') return;
        if (outOfCombat && (this.outcome === 'fled' || this.outcome === 'defeat')) return;
        const mover = this.combatants.find((c) => c.peerId === this.playerPeerId);
        if (!mover || mover.isDead || mover.hasFled || mover.hp <= 0) return;
        if (outOfCombat) {
          const reachOut = isGridMoveReachable({
            fromX: mover.x,
            fromY: mover.y,
            toX: nx,
            toY: ny,
            gridSize: mover.gridSize,
            maxCells: 200,
            combatants: this.combatants,
            moverId: mover.id,
            cal: SIM_GRID,
            moverIsAlly: true,
          });
          if (!reachOut.ok) return;
          this.combatants = this.combatants.map((c) =>
            c.peerId === this.playerPeerId
              ? {
                  ...c,
                  x: nx,
                  y: ny,
                  roundStartX: nx,
                  roundStartY: ny,
                  movementSpentThisRound: 0,
                  movedThisTurn: false,
                  autoRetreatBonus: false,
                }
              : c
          );
          this.syncState();
          break;
        }
        if (
          mover.hasActed ||
          mover.plannedAction?.type === 'spell' ||
          mover.plannedAction?.type === 'turn_undead' ||
          this.playerDecl?.type === 'spell' ||
          this.playerDecl?.type === 'turn_undead'
        ) {
          this.addLog('Movimiento bloqueado: quien lanza un conjuro o expulsa no puede moverse en este asalto.');
          this.pushStatus();
          return;
        }
        const startX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
        const startY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
        const allowedMov = Math.max(0, mover.movementRemaining + mover.movementSpentThisRound);
        const maxCells = Math.floor(allowedMov / SIM_GRID.scaleFeet);
        const reach = isGridMoveReachable({
          fromX: startX,
          fromY: startY,
          toX: nx,
          toY: ny,
          gridSize: mover.gridSize,
          maxCells,
          combatants: this.combatants,
          moverId: mover.id,
          cal: SIM_GRID,
          moverIsAlly: true,
        });
        if (!reach.ok) {
          if (reach.blockedReason === 'bounds') {
            this.addLog('Movimiento bloqueado: fuera de los límites del tablero.');
          } else if (reach.blockedReason === 'occupied') {
            this.addLog('Movimiento bloqueado: casilla ocupada por otro token.');
          } else if (reach.blockedReason === 'wall') {
            this.addLog('Movimiento bloqueado: trayectoria obstaculizada.');
          } else {
            this.addLog(`Movimiento bloqueado: ${reach.distCells * SIM_GRID.scaleFeet}’ desde el inicio (máx ${allowedMov}’).`);
          }
          this.pushStatus();
          return;
        }
        const distFromStart = reach.distCells * SIM_GRID.scaleFeet;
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

      case 'TACTICAL_TARGET_PREVIEW': {
        if (this.phase !== 'side1_input' && this.phase !== 'side2_input') return;
        if (this.outcome !== 'ongoing') return;
        const rawAction = (p.action as PlannedAction | null) || null;
        const action = rawAction?.targetId && !rawAction.targetLockedAt
          ? { ...rawAction, targetLockedAt: Date.now() }
          : rawAction;
        this.combatants = this.combatants.map((c) =>
          c.peerId === this.playerPeerId && !c.hasActed ? { ...c, plannedAction: action } : c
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
        const livingEnemies = this.combatants.filter((e) => !e.isPc && !e.isNpcAlly && !e.isDead && !e.hasFled && e.hp > 0);
        this.combatants = this.combatants.map((c) => {
          if (c.peerId !== this.playerPeerId) return c;
          let nextX = c.x;
          let nextY = c.y;
          let nextSpent = c.movementSpentThisRound;
          let nextRem = c.movementRemaining;
          let moved = c.movedThisTurn;
          if (action?.type === 'flee' && c.movementSpentThisRound === 0 && c.movementRemaining > 0) {
            const step = findRetreatStep(c, this.combatants, livingEnemies, c.movementRemaining);
            if (step) {
              nextX = step.x;
              nextY = step.y;
              nextSpent = step.distFeet;
              nextRem = Math.max(0, c.movementRemaining - step.distFeet);
              moved = true;
              this.addLog(`${c.name} corre ${step.distFeet}’ intentando huir de la escena.`);
            }
          }
          return {
            ...c,
            x: nextX,
            y: nextY,
            movementSpentThisRound: nextSpent,
            movementRemaining: nextRem,
            movedThisTurn: moved,
            isFleeing: action?.type === 'flee' ? true : c.isFleeing,
            autoRetreatBonus: action?.type === 'flee' || action?.type === 'retreat' ? true : c.autoRetreatBonus,
            plannedAction: action,
            hasActed: true,
          };
        });
        this.runAutoPlayerTurn();
        break;
      }

      case 'PLAYER_CANCEL_TURN': {
        this.combatants = this.combatants.map((c) => {
          if (c.peerId !== this.playerPeerId) return c;
          const preservedSpell =
            this.playerDecl?.type === 'spell' && this.playerDecl.spellName
              ? ({
                  type: 'spell',
                  spellName: this.playerDecl.spellName,
                } as PlannedAction)
              : null;
          return {
            ...c,
            hasActed: false,
            plannedAction: preservedSpell,
            movementRemaining: preservedSpell ? 0 : c.movementRemaining,
          };
        });
        this.emit({ type: 'TURN_CANCEL_ACK' });
        this.syncState();
        break;
      }

      case 'PICKUP_GROUND_ITEM': {
        const item = this.groundItems.find((g) => g.id === p.itemId);
        if (!item) return;
        const me = this.combatants.find((c) => c.peerId === this.playerPeerId);
        if (me) {
          if (me.isDead || me.hasFled || me.hp <= 0) return;
          const feet = chebFeet(me, { x: item.x, y: item.y, gridSize: 1 });
          const lootRange = Math.max(5, SIM_GRID.scaleFeet);
          if (feet > lootRange) {
            this.addLog(`Estás a ${feet}’ de ${item.name}. Acércate a distancia cuerpo a cuerpo (${lootRange}’ o menos) para recogerlo.`);
            this.pushStatus();
            return;
          }
        }
        this.groundItems = this.groundItems.filter((g) => g.id !== item.id);
        this.emit({ type: 'GIVE_ITEM', payload: { name: item.name, weight: item.weight } });
        if (this.phase !== 'idle') {
          this.combatants = this.combatants.map((c) =>
            c.peerId === this.playerPeerId ? { ...c, hasActed: true, plannedAction: { type: 'loot', weaponName: 'Recoger objeto' } as any } : c
          );
        }
        this.addLog(`Recogiste del suelo: ${item.name}.${this.phase !== 'idle' ? ' (Consume tu turno de combate)' : ''}`);
        if (this.phase === 'side1_input' || this.phase === 'side2_input') {
          this.runAutoPlayerTurn();
        } else {
          this.syncState();
        }
        break;
      }

      case 'PLAYER_LOOT_CORPSE': {
        const corpseId = String(p.corpseId || '');
        const tag = String(p.itemName || '');
        if (!corpseId || tag === 'NONE') return;
        const corpse = this.combatants.find((c) => c.id === corpseId && !c.isPc && !c.isNpcAlly && c.isDead && !c.isFleeing && !c.hasFled);
        if (!corpse || corpse.lootItems.length === 0) return;
        const me = this.combatants.find((c) => c.peerId === this.playerPeerId);
        if (me) {
          if (me.isDead || me.hasFled || me.hp <= 0) return;
          const feet = chebFeet(me, corpse);
          const lootRange = Math.max(5, SIM_GRID.scaleFeet);
          if (feet > lootRange) {
            this.addLog(`Estás a ${feet}’ de ${corpse.name}. Acércate a distancia cuerpo a cuerpo (${lootRange}’ o menos) para saquearlo.`);
            this.pushStatus();
            return;
          }
        }
        let taken: { name: string; weight: number }[] = [];
        let remaining: { name: string; weight: number }[] = [];
        if (tag === 'ALL') {
          taken = [...corpse.lootItems];
          remaining = [];
        } else {
          const wantedList: string[] = Array.isArray(p.items)
            ? p.items.map(String)
            : tag.startsWith('SEL:')
              ? tag.slice(4).split('|').filter(Boolean)
              : tag
                ? [tag]
                : [];
          const wantedCounts: Record<string, number> = {};
          wantedList.forEach((w) => {
            wantedCounts[w] = (wantedCounts[w] || 0) + 1;
          });
          for (const it of corpse.lootItems) {
            if ((wantedCounts[it.name] || 0) > 0) {
              taken.push(it);
              wantedCounts[it.name]--;
            } else {
              remaining.push(it);
            }
          }
        }
        if (taken.length === 0) return;
        this.combatants = this.combatants.map((c) => (c.id === corpse.id ? { ...c, lootItems: remaining } : c));
        for (const it of taken) {
          this.emit({ type: 'GIVE_ITEM', payload: { name: it.name, weight: it.weight } });
        }
        if (this.phase !== 'idle') {
          this.combatants = this.combatants.map((c) =>
            c.peerId === this.playerPeerId ? { ...c, hasActed: true, plannedAction: { type: 'loot', weaponName: `Saquear a ${corpse.name}` } as any } : c
          );
        }
        this.addLog(`Saqueaste a ${corpse.name}: ${taken.map((i) => i.name).join(', ')}.${this.phase !== 'idle' ? ' (Consume tu turno de combate)' : ''}`);
        if (this.phase === 'side1_input' || this.phase === 'side2_input') {
          this.runAutoPlayerTurn();
        } else {
          this.syncState();
        }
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

      case 'PLAYER_BLIND_ROLL': {
        const ok = Boolean(p.success);
        const title = String(p.title || 'Tirada secreta');
        const breakdown = String(p.breakdown || `${p.roll} vs ${p.target}`);
        this.addLog(`[TIRADA OCULTA · Árbitro Bot] ${title}: ${breakdown} -> ${ok ? 'ÉXITO' : 'FALLO'}`);
        this.pushStatus();
        break;
      }
    }
  }

  private declareBots() {
    this.botDecls.clear();
    const livingUndead = this.combatants.some(
      (c) => !c.isPc && !c.isNpcAlly && !c.isDead && !c.isFleeing && /esqueleto|zombi|necr[oó]fago|momia/i.test(c.name)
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
    const livingEnemies = () => this.combatants.filter((c) => !c.isPc && !c.isNpcAlly && !c.isDead && !c.isFleeing && c.hp > 0);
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
    const livingPcs = () => this.combatants.filter((c) => (c.isPc || c.isNpcAlly) && !c.isDead && !c.hasFled && c.hp > 0);
    for (let i = 0; i < this.combatants.length; i++) {
      const m = this.combatants[i];
      if (m.isPc || m.isNpcAlly || m.isDead || m.isAsleep || m.hasFled || m.hp <= 0) continue;
      const pcs = livingPcs();
      if (pcs.length === 0) break;

      if (m.isFleeing) {
        const fleeSpeed = getCombatantExplorationSpeed(m);
        const step = findRetreatStep(m, this.combatants, pcs, fleeSpeed);
        const nextX = step ? step.x : m.x;
        const nextY = step ? step.y : m.y;
        const spent = step ? step.distFeet : m.movementSpentThisRound;
        if (step) {
          this.addLog(`${m.name} huye ${step.distFeet}’ (vel. exploración ${fleeSpeed}’) intentando escapar.`);
        }
        this.combatants[i] = {
          ...m,
          x: nextX,
          y: nextY,
          movementSpentThisRound: spent,
          movementRemaining: Math.max(0, fleeSpeed - spent),
          movedThisTurn: spent > 0,
          hasActed: true,
          plannedAction: { type: 'flee' },
        };
        continue;
      }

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
        if (c.isDead || c.isAsleep || c.hasFled || c.hp <= 0) return false;
        if (c.isFleeing && c.plannedAction?.type !== 'flee') return false;
        if (side === 'both') return true;
        return side === 'pcs' ? Boolean(c.isPc || c.isNpcAlly) : !c.isPc && !c.isNpcAlly;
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
        const halfSpeed = Math.floor(freshActor.movementTotal / 2);
        const fleeSpeed = getCombatantExplorationSpeed(freshActor);
        const msg =
          act.type === 'flee'
            ? `${freshActor.name} huye del combate${freshActor.movementSpentThisRound > 0 ? ` recorriendo ${freshActor.movementSpentThisRound}’` : ''} (máx ${fleeSpeed}’ de exploración; pierde su escudo y concede +2 a los ataques enemigos).`
            : `${freshActor.name} se retira defensivamente${freshActor.movementSpentThisRound > 0 ? ` ${freshActor.movementSpentThisRound}’` : ''} (mitad de velocidad de combate: máx ${halfSpeed}’, sin atacar).`;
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
          const sleptTargets: Combatant[] = [];
          const livingTargets = simList.filter((c) => !c.isPc && !c.isNpcAlly && !c.isDead && !c.isAsleep && !/esqueleto|zombi/i.test(c.name));
          for (const t of livingTargets) {
            if (used + 1 <= hdPool) {
              used += 1;
              sleptIds.push(t.id);
              sleptNames.push(t.name);
              sleptTargets.push(t);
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
              ...(sleptTargets.length > 0
                ? {
                    duelClash: {
                      outcome: 'sleep' as const,
                      statusBadge: 'sleep' as const,
                      weaponKind: 'magic' as const,
                      attacker: {
                        id: freshActor.id,
                        name: freshActor.name,
                        isPc: freshActor.isPc,
                        isNpcAlly: freshActor.isNpcAlly,
                        dead: freshActor.isDead,
                      },
                      target: {
                        id: sleptTargets[0].id,
                        name: sleptTargets[0].name,
                        isPc: sleptTargets[0].isPc,
                        isNpcAlly: sleptTargets[0].isNpcAlly,
                        dead: sleptTargets[0].isDead,
                      },
                      extraTargets: sleptTargets.slice(1).map((st) => ({
                        id: st.id,
                        name: st.name,
                        isPc: st.isPc,
                        isNpcAlly: st.isNpcAlly,
                        dead: st.isDead,
                      })),
                      weaponLabel: spName,
                    },
                  }
                : {}),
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
          const tgt = simList.find((c) => c.id === act.targetId && !c.isDead) || simList.find((c) => !c.isPc && !c.isNpcAlly && !c.isDead);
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
                duelClash: {
                  outcome: resisted ? 'miss' : 'hit',
                  weaponKind: 'magic' as const,
                  attacker: {
                    id: freshActor.id,
                    name: freshActor.name,
                    isPc: freshActor.isPc,
                    isNpcAlly: freshActor.isNpcAlly,
                    dead: freshActor.isDead,
                  },
                  target: {
                    id: tgt.id,
                    name: tgt.name,
                    isPc: tgt.isPc,
                    isNpcAlly: tgt.isNpcAlly,
                    dead: tgt.isDead,
                  },
                  weaponLabel: spName,
                },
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
        const undead = simList.filter(
          (c) =>
            !c.isPc &&
            !c.isNpcAlly &&
            !c.isDead &&
            !c.isFleeing &&
            /esqueleto|zombi|necr[oó]fago|espectro|aparici[oó]n|momia|albedo|vampiro|no[- ]?muerto/i.test(c.name)
        );
        const ok = undead.length > 0 && roll >= 7;
        const fled = ok ? undead.slice(0, Math.max(1, Math.min(undead.length, rollD(6) + rollD(6)))) : [];
        const fledIds = fled.map((u) => u.id);
        for (const u of fled) {
          simList = simList.map((c) =>
            c.id === u.id
              ? { ...c, hp: 0, isDead: true, isFleeing: true, hasFled: true, isRevealed: false, lootItems: [], hasActed: true, plannedAction: null }
              : c
          );
        }
        const msg =
          undead.length === 0
            ? `${freshActor.name} invoca su símbolo sagrado, pero no hay no muertos activos.`
            : ok
              ? `${freshActor.name} alza su símbolo sagrado (2d6 = ${d1}+${d2} = ${roll} vs 7): ¡expulsa a ${fled.map((u) => u.name).join(', ')} fuera de la escena!`
              : `${freshActor.name} alza su símbolo sagrado (2d6 = ${d1}+${d2} = ${roll} vs 7): los no muertos no retroceden.`;
        this.addLog(msg);
        const turnTargets = fled.length > 0 ? fled : undead;
        const turnDuelClash =
          turnTargets.length > 0
            ? {
                outcome: (fled.length > 0 ? 'turn' : 'miss') as 'turn' | 'miss',
                statusBadge: 'turn' as const,
                weaponKind: 'holy' as const,
                attacker: {
                  id: freshActor.id,
                  name: freshActor.name,
                  isPc: freshActor.isPc,
                  isNpcAlly: freshActor.isNpcAlly,
                  dead: freshActor.isDead,
                },
                target: {
                  id: turnTargets[0].id,
                  name: turnTargets[0].name,
                  isPc: turnTargets[0].isPc,
                  isNpcAlly: turnTargets[0].isNpcAlly,
                  dead: turnTargets[0].isDead,
                },
                extraTargets: turnTargets.slice(1).map((u) => ({
                  id: u.id,
                  name: u.name,
                  isPc: u.isPc,
                  isNpcAlly: u.isNpcAlly,
                  dead: u.isDead,
                })),
                weaponLabel: fled.length > 0 ? 'Símbolo Sagrado · Expulsar' : 'Símbolo Sagrado · Resistido',
              }
            : undefined;
        queuedItems.push({
          narrative: {
            id: uid('turn'),
            title: `${titlePrefix} · EXPULSAR NO MUERTOS`,
            breakdown: msg,
            finalResult: undead.length === 0 ? 'SIN OBJETIVOS' : ok ? '¡ÉXITO! EXPULSADOS' : 'FALLO',
            statusType: ok ? 'success' : 'failure',
            totalValue: roll,
            dice: [
              { faces: 6, result: d1 },
              { faces: 6, result: d2 },
            ],
            ...(turnDuelClash ? { duelClash: turnDuelClash } : {}),
          },
          onDone: () => {
            if (fledIds.length > 0) {
              this.combatants = this.combatants.map((c) =>
                fledIds.includes(c.id)
                  ? { ...c, hp: 0, isDead: true, isFleeing: true, hasFled: true, isRevealed: false, lootItems: [], hasActed: true, plannedAction: null }
                  : c
              );
              const livingPcs = this.combatants.filter((c) => c.isPc && !c.isDead && c.hp > 0);
              const xpGain = fled.reduce(
                (acc, u) => acc + (u.fullStats && 'px' in u.fullStats ? parseBestiaryXp(u.fullStats.px) : 10),
                0
              );
              const share = Math.max(1, Math.round(xpGain / Math.max(1, livingPcs.length)));
              if (xpGain > 0) {
                this.emit({ type: 'GIVE_XP', payload: { amount: share, silent: true } });
                this.addLog(`+${share} PX ganados por expulsar a ${fled.map((u) => u.name).join(', ')}.`);
              }
            }
            this.syncState();
          },
        });
        queuedAny = true;
        continue;
      }

      if (act.type === 'stabilize') {
        const tgt = simList.find((c) => c.id === act.targetId);
        if (!tgt || tgt.isDead || tgt.hp > 0 || !tgt.isAtDeathsDoor) {
          continue;
        }
        const tgtId = tgt.id;
        const msg = `${freshActor.name} gasta su turno junto a ${tgt.name} y le aplica primeros auxilios (automático, sin tirada). ${tgt.name} queda estabilizado en ${tgt.hp} PG.`;
        this.addLog(msg);
        simList = simList.map((c) => (c.id === tgtId ? { ...c, isStabilized: true } : c));
        queuedItems.push({
          narrative: {
            id: uid('stab'),
            title: `${titlePrefix} · ESTABILIZAR`,
            breakdown: msg,
            finalResult: '¡ESTABILIZADO!',
            statusType: 'success',
            dice: [],
          },
          onDone: () => {
            this.combatants = this.combatants.map((c) => (c.id === tgtId ? { ...c, isStabilized: true } : c));
            this.syncState();
          },
        });
        queuedAny = true;
        continue;
      }

      // Melee or Missile Attack — EACH gets its own modal!
      let tgt = simList.find((c) => c.id === act.targetId && !c.isDead && c.hp > 0);
      if (!tgt) {
        const actorSideAlly = Boolean(freshActor.isPc || freshActor.isNpcAlly);
        tgt = simList.find((c) => Boolean(c.isPc || c.isNpcAlly) !== actorSideAlly && !c.isDead && !c.isFleeing && c.hp > 0);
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
      const vulnerableTarget = Boolean(tgt.isFleeing || tgt.autoRetreatBonus);
      const shieldLost = vulnerableTarget ? (tgt.shieldBonus || 0) : 0;
      const vulnBonus = vulnerableTarget ? 2 : 0;
      const mod = (act.ba || 0) + (act.backstab ? 4 : 0) + (act.flankAttack ? 2 : 0) + (act.rangeMod || 0) + vulnBonus;
      const total = d20 + mod;
      const tgtAc = tgt.ac - shieldLost;
      const hit = d20 === 20 || (d20 !== 1 && total >= tgtAc);
      const wName = act.weaponName || 'ataque';
      const isPlayerActor = freshActor.peerId === this.playerPeerId;
      const isPlayerTarget = tgt.peerId === this.playerPeerId;
      const tgtId = tgt.id;
      const tgtName = tgt.name;
      const tgtMaxHp = tgt.maxHp;
      const attackVerb = act.type === 'missile' ? 'dispara contra' : 'ataca a';

      if (hit) {
        const dmgRes = rollDiceFormula(act.dmgFormula || '1d6');
        const dmg = Math.max(1, act.backstab ? dmgRes.total * 2 : dmgRes.total);
        const allowNeg = this.deathsDoor && tgt.isPc;
        const nextHp = allowNeg ? Math.max(-10, tgt.hp - dmg) : Math.max(0, tgt.hp - dmg);
        const atDeathsDoor = allowNeg && nextHp <= 0 && nextHp > -10;
        const killed = allowNeg ? nextHp <= -10 : nextHp <= 0;
        const wasAlive = !tgt.isDead && tgt.hp > 0;
        simList = simList.map((c) =>
          c.id === tgtId
            ? {
                ...c,
                hp: nextHp,
                isDead: killed,
                isFleeing: killed && !c.isPc && !c.isNpcAlly ? false : c.isFleeing,
                isAtDeathsDoor: atDeathsDoor,
                isStabilized: killed ? false : atDeathsDoor ? false : c.isStabilized,
                isAsleep: false,
                damageTakenThisRound: c.damageTakenThisRound + dmg,
              }
            : c
        );

        const wound = getNarrativeWoundState(nextHp, tgtMaxHp);
        const targetStatusLine = killed
          ? `☠︎ ¡${tgtName.toUpperCase()} CAE ABATIDO AL SUELO!`
          : atDeathsDoor
            ? `${tgtName} cae inconsciente al borde de la muerte (${nextHp} PG, -1 PG/asalto hasta -10 PG).`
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
        const isEnemyAttackingUs = !freshActor.isPc && !freshActor.isNpcAlly && Boolean(tgt.isPc || tgt.isNpcAlly);

        queuedItems.push({
          narrative: {
            id: uid('hit'),
            title: `${freshActor.name.toUpperCase()} → ${tgtName.toUpperCase()}`,
            breakdown: `${hitLine}\n${targetStatusLine}`,
            finalResult: killed
              ? `☠︎ ¡${tgtName.toUpperCase()} HA CAÍDO! (-${dmg} PG)`
              : `¡IMPACTO! -${dmg} PG`,
            statusType: isEnemyAttackingUs ? 'failure' : 'success',
            totalValue: total,
            dice: diceArr,
            duelClash: {
              outcome: d20 === 20 ? 'crit' : 'hit',
              attacker: {
                id: freshActor.id,
                name: freshActor.name,
                isPc: freshActor.isPc,
                isNpcAlly: freshActor.isNpcAlly,
                dead: freshActor.isDead,
              },
              target: {
                id: tgtId,
                name: tgtName,
                isPc: tgt.isPc,
                isNpcAlly: tgt.isNpcAlly,
                dead: killed,
              },
              weaponLabel: wName,
              damageAmount: dmg,
            },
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
                    isFleeing: killed && !c.isPc && !c.isNpcAlly ? false : c.isFleeing,
                    isAtDeathsDoor: atDeathsDoor,
                    isStabilized: killed ? false : atDeathsDoor ? false : c.isStabilized,
                    isAsleep: false,
                    damageTakenThisRound: c.damageTakenThisRound + dmg,
                  }
                : c
            );
            if (isPlayerTarget) {
              this.emit({ type: 'APPLY_HP_DELTA', payload: { delta: -dmg, newHp: nextHp } });
              if (killed) this.emit({ type: 'PC_DEATH' });
            }
            if (killed && !tgt.isPc && !tgt.isNpcAlly && wasAlive) {
              this.emit({
                type: 'DRAMATIC_BANNER',
                payload: {
                  kind: 'death_enemy',
                  title: `¡${tgtName.toUpperCase()} ABATIDO!`,
                  subtitle: pickEnemyDeathLine(tgtName),
                  durationMs: 2400,
                },
              });
              const xpVal = tgt.fullStats && 'px' in tgt.fullStats ? parseBestiaryXp(tgt.fullStats.px) : 10;
              const livingPcs = this.combatants.filter((c) => c.isPc && !c.isDead && c.hp > 0);
              const share = Math.max(1, Math.round(xpVal / Math.max(1, livingPcs.length)));
              this.emit({ type: 'GIVE_XP', payload: { amount: share, silent: true } });
              this.addLog(`+${share} PX ganados por derrotar a ${tgtName} (${xpVal} PX base).`);
            } else if (killed && tgt.isPc) {
              this.emit({
                type: 'DRAMATIC_BANNER',
                payload: {
                  kind: 'death_pc',
                  title: `¡${tgtName.toUpperCase()} HA CAÍDO!`,
                  subtitle: pickPcDeathLine(tgtName),
                  durationMs: 2800,
                },
              });
            } else if (atDeathsDoor && tgt.isPc && wasAlive) {
              this.emit({
                type: 'DRAMATIC_BANNER',
                payload: {
                  kind: 'death_pc',
                  title: `¡${tgtName.toUpperCase()} HA CAÍDO!`,
                  subtitle: 'Inconsciente y al borde de la muerte (-1 PG/asalto hasta -10).',
                  durationMs: 2800,
                },
              });
            }
            this.syncState();
          },
        });
      } else {
        const missLine = `${freshActor.name} ${attackVerb} ${tgtName} con ${wName}: 1d20 (${d20})${
          mod ? `${mod >= 0 ? '+' : ''}${mod}` : ''
        } = ${total} vs CA ${tgtAc} → FALLO.`;
        this.addLog(missLine);
        const isEnemyAttackingUs = !freshActor.isPc && !freshActor.isNpcAlly && Boolean(tgt.isPc || tgt.isNpcAlly);

        queuedItems.push({
          narrative: {
            id: uid('miss'),
            title: `${freshActor.name.toUpperCase()} → ${tgtName.toUpperCase()}`,
            breakdown: missLine,
            finalResult: isEnemyAttackingUs ? 'ESQUIVADO (FALLO)' : 'FALLO',
            statusType: isEnemyAttackingUs ? 'success' : 'failure',
            totalValue: total,
            dice: [{ faces: 20, result: d20 }],
            duelClash: {
              outcome: d20 === 1 ? 'fumble' : 'miss',
              attacker: {
                id: freshActor.id,
                name: freshActor.name,
                isPc: freshActor.isPc,
                isNpcAlly: freshActor.isNpcAlly,
                dead: freshActor.isDead,
              },
              target: {
                id: tgtId,
                name: tgtName,
                isPc: tgt.isPc,
                isNpcAlly: tgt.isNpcAlly,
                dead: tgt.isDead,
              },
              weaponLabel: wName,
            },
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
    const allEnemies = simList.filter((c) => !c.isPc && !c.isNpcAlly);
    const livingEnemies = allEnemies.filter((c) => !c.isDead && !c.isFleeing && !c.hasFled && !c.isAsleep && c.hp > 0);
    if (!this.moraleCheckedHalf && livingEnemies.length > 0 && livingEnemies.length <= Math.floor(allEnemies.length / 2)) {
      this.moraleCheckedHalf = true;
      const moraleVal = livingEnemies[0].morale;
      if (moraleVal < 12) {
        const d1 = rollD(6);
        const d2 = rollD(6);
        const mRoll = d1 + d2;
        const breaks = mRoll > moraleVal;
        if (breaks) {
          simList = simList.map((c) =>
            !c.isPc && !c.isNpcAlly && !c.isDead && !c.isAsleep && !c.hasFled
              ? { ...c, isFleeing: true, plannedAction: { type: 'flee' } }
              : c
          );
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
                !c.isPc && !c.isNpcAlly && !c.isDead && !c.isAsleep && !c.hasFled
                  ? { ...c, isFleeing: true, plannedAction: { type: 'flee' } }
                  : c
              );
            }
            this.syncState();
          },
        });
        queuedAny = true;
      }
    }

    const finalizePass = () => {
      const livingEnemies = this.combatants.filter((c) => !c.isPc && !c.isNpcAlly && !c.isDead && !c.isFleeing && !c.hasFled && c.hp > 0);
      const anyEnemyActive = livingEnemies.length > 0;
      const anyPcActive = this.combatants.some((c) => c.isPc && !c.isDead && !c.hasFled && c.hp > 0);
      if (!anyEnemyActive) {
        this.combatants = this.combatants.map((c) =>
          !c.isPc && !c.isNpcAlly && c.isFleeing ? { ...c, hasFled: true, isRevealed: false, lootItems: [], plannedAction: null } : c
        );
        const hasLootableCorpses = this.combatants.some(
          (c) => !c.isPc && !c.isNpcAlly && c.isDead && !c.isFleeing && !c.hasFled && c.lootItems.length > 0
        );
        this.outcome = 'victory';
        this.phase = 'idle';
        this.activeSide = null;
        this.addLog(
          `¡Victoria! Todos los enemigos han caído o huido.${hasLootableCorpses ? ' Puedes saquear los cadáveres en la escena.' : ''}`
        );
        this.syncState();
        this.emit({
          type: 'DRAMATIC_BANNER',
          payload: {
            kind: 'victory',
            title: '¡VICTORIA!',
            subtitle: 'Todos los enemigos han caído o huido. El grupo prevalece.',
            durationMs: 3800,
          },
        });
        return;
      }
      if (!anyPcActive) {
        const playerFled = this.combatants.some((c) => c.peerId === this.playerPeerId && c.hasFled);
        if (playerFled || this.combatants.some((c) => c.isPc && c.hasFled)) {
          this.outcome = 'fled';
          this.phase = 'idle';
          this.activeSide = null;
          this.addLog('Huida completada: sales de la escena de combate.');
          this.syncState();
          const me = this.combatants.find((c) => c.peerId === this.playerPeerId);
          this.emit({ type: 'PC_FLED', payload: { charName: me?.name || 'Héroe' } });
          return;
        }
        this.outcome = 'defeat';
        this.phase = 'idle';
        this.activeSide = null;
        this.addLog('Derrota: todo el grupo ha caído.');
        this.syncState();
        this.emit({
          type: 'DRAMATIC_BANNER',
          payload: {
            kind: 'tpk',
            title: '¡ANIQUILACIÓN TOTAL!',
            subtitle: 'Todo el grupo ha perecido. Solo queda el silencio en la oscuridad.',
            durationMs: 4200,
          },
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
    // 1. Resolve escape attempts for combatants who declared/entered Flee ('Huida') and survived the round
    let anyEscaped = false;
    let playerJustFledName: string | null = null;
    let failedPlayerFleeNotice: string | null = null;
    const escapeSnap = this.combatants.map((c) => ({ ...c }));
    this.combatants = this.combatants.map((c) => {
      if (c.isFleeing && !c.hasFled) {
        const evalRes = evaluateEscapeSim(c, escapeSnap);
        if (evalRes.canEscape) {
          anyEscaped = true;
          if (c.peerId === this.playerPeerId) {
            playerJustFledName = c.name;
          }
          if (c.isPc) {
            this.addLog(
              `${c.name} (${evalRes.moverSpeed}’) supera a ${evalRes.fastestPursuerName ? `${evalRes.fastestPursuerName} (${evalRes.fastestPursuerSpeed}’)` : 'sus perseguidores'} y escapa de la escena.`
            );
            return { ...c, hasFled: true, isRevealed: false, plannedAction: null };
          }
          this.addLog(
            `${c.name} (${evalRes.moverSpeed}’) supera en velocidad a sus perseguidores y huye de la escena sin dejar botín.`
          );
          return { ...c, hasFled: true, isRevealed: false, lootItems: [], plannedAction: null };
        }
        if (evalRes.reason === 'outpaced_by_pursuers') {
          const failMsg = `${c.name} (${evalRes.moverSpeed}’ expl.) no puede huir: ${evalRes.fastestPursuerName} (${evalRes.fastestPursuerSpeed}’ expl.) es igual o más rápido.`;
          this.addLog(failMsg);
          if (c.peerId === this.playerPeerId) {
            failedPlayerFleeNotice = failMsg;
          }
          if (c.isPc) {
            return { ...c, isFleeing: false, autoRetreatBonus: false, plannedAction: null };
          }
        }
      }
      return c;
    });

    if (playerJustFledName) {
      this.outcome = 'fled';
      this.phase = 'idle';
      this.activeSide = null;
      this.syncState();
      this.emit({ type: 'PC_FLED', payload: { charName: playerJustFledName } });
      return;
    }

    if (anyEscaped) {
      const livingEnemies = this.combatants.filter((c) => !c.isPc && !c.isNpcAlly && !c.isDead && !c.isFleeing && !c.hasFled && c.hp > 0);
      if (livingEnemies.length === 0) {
        this.combatants = this.combatants.map((c) =>
          !c.isPc && !c.isNpcAlly && c.isFleeing ? { ...c, hasFled: true, isRevealed: false, lootItems: [], plannedAction: null } : c
        );
        this.outcome = 'victory';
        this.phase = 'idle';
        this.activeSide = null;
        this.addLog('¡Victoria! Todos los enemigos han caído o escapado de la escena.');
        this.syncState();
        this.emit({
          type: 'DRAMATIC_BANNER',
          payload: {
            kind: 'victory',
            title: '¡VICTORIA!',
            subtitle: 'Todos los enemigos han caído o huido. El grupo prevalece.',
            durationMs: 3800,
          },
        });
        return;
      }
    }

    if (this.deathsDoor) {
      this.combatants = this.combatants.map((c) => {
        if (c.isPc && !c.isDead && !c.hasFled && !c.isStabilized && c.hp <= 0 && c.hp > -10) {
          const nextHp = c.hp - 1;
          const died = nextHp <= -10;
          if (c.peerId === this.playerPeerId) {
            this.emit({ type: 'APPLY_HP_DELTA', payload: { newHp: nextHp } });
            if (died) this.emit({ type: 'PC_DEATH' });
          }
          if (died) {
            this.emit({
              type: 'DRAMATIC_BANNER',
              payload: {
                kind: 'death_pc',
                title: `¡${c.name.toUpperCase()} HA CAÍDO!`,
                subtitle: pickPcDeathLine(c.name),
                durationMs: 2800,
              },
            });
            this.addLog(`${c.name} alcanza -10 PG por hemorragia y muere.`);
          } else {
            this.addLog(`${c.name} pierde 1 PG al borde de la muerte (${nextHp} PG).`);
          }
          return { ...c, hp: nextHp, isDead: died, isAtDeathsDoor: !died, isStabilized: false };
        }
        return c;
      });
      if (!this.combatants.some((c) => c.isPc && !c.isDead && !c.hasFled)) {
        this.outcome = 'defeat';
        this.phase = 'idle';
        this.activeSide = null;
        this.addLog('Derrota: el último superviviente se ha desangrado.');
        this.syncState();
        this.emit({
          type: 'DRAMATIC_BANNER',
          payload: {
            kind: 'tpk',
            title: '¡ANIQUILACIÓN TOTAL!',
            subtitle: 'Todo el grupo ha perecido. Solo queda el silencio en la oscuridad.',
            durationMs: 4200,
          },
        });
        return;
      }
    }
    this.roundNumber += 1;
    this.phase = 'declaration';
    this.activeSide = null;
    this.roundIsSimultaneous = false;
    this.playerDecl = null;
    this.combatants = this.combatants.map((c) => ({
      ...c,
      hasActed: false,
      movedThisTurn: false,
      plannedAction: !c.isPc && !c.isNpcAlly && c.isFleeing && !c.isDead && !c.hasFled ? ({ type: 'flee' } as PlannedAction) : null,
      isFleeing: c.isPc ? false : c.isFleeing,
      autoRetreatBonus: false,
      damageTakenThisRound: 0,
      saveFailedThisRound: false,
      roundStartX: c.x,
      roundStartY: c.y,
      movementRemaining: !c.isPc && !c.isNpcAlly && c.isFleeing && !c.isDead && !c.hasFled ? getCombatantExplorationSpeed(c) : c.movementTotal,
      movementSpentThisRound: 0,
    }));
    this.emit({ type: 'ROUND_END_ADVANCE', payload: { rounds: 1 } });
    this.addLog(`--- Comienza el Asalto ${this.roundNumber} (Declaración e Iniciativa) ---`);
    this.syncState();
    if (failedPlayerFleeNotice) {
      this.emit({
        type: 'DM_BROADCAST',
        payload: {
          title: 'HUIDA IMPEDIDA',
          message: `${failedPlayerFleeNotice}\n\nSegún el reglamento OSE, solo puedes escapar si tu velocidad supera a la de los enemigos activos. Tendrás que soltar carga, distraerlos o combatir.`,
        },
      });
    }
    if (this.narrativeVisible || this.narrativeQueue.length > 0) {
      this.pendingDeclarationRound = this.roundNumber;
    } else {
      this.emit({ type: 'OPEN_DECLARATION_MODAL', payload: { round: this.roundNumber } });
    }
  }
}
