import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Send, ShieldCheck } from 'lucide-react';
import { DramaticBanner, pickEnemyDeathLine, pickPcDeathLine, type DramaticBannerData } from '../common/DramaticBanner';
import { TelegramSetupModal } from '../common/TelegramSetupModal';
import { BESTIARIO } from '../../data/bestiary';
import { getSpellsDb } from '../../data/spells2026';
import { TESOROS } from '../../data/treasures';
import { OSE_2026_CLASSES, OSE_2026_HOUSE_RULES_DEFAULT, OSE_2026_RACES, TESOROS_2026_EXTRA } from '../../data/ose2026';
import {
  SPELL_EFFECT_PRESETS,
  calculateEffectModifiers,
  formatActiveEffectBadge,
  resolveSpellActiveEffect,
} from '../../data/spellEffects';
import { PREGEN_CHARACTERS, getPregenIdFromCharacter } from '../../data/pregents';
import {
  OSE,
  OSE_SHOP_DB,
  advanceLightResources,
  buildCharacterFromConnectedPlayer,
  buildHdFormulaFromDg,
  calculateCharacterAC,
  calculateCharacterEncumbrance,
  consumeMonsterAmmo,
  consumeMonsterThrownItem,
  consumeOilFlaskItem,
  countMonsterAmmo,
  detectCharacterWeapons,
  evaluateFleeAttempt,
  findSpellData,
  getClassMeta,
  getCombatantExplorationSpeed,
  getDefaultAmmoForWeapon,
  getEffectiveAbilities,
  getClassTitle,
  getLightInventoryCounts,
  getNarrativeWoundState,
  getWeaponRangeMod,
  isMagicLightEffectName,
  isSlowWeapon,
  parseBestiaryXp,
  parseCoinBundle,
  formatCoinBundleLabel,
  parseGridSizeFromFilename,
  parseMonsterAcAsc,
  parseMonsterAttacks,
  parseMonsterExplorationSpeed,
  parseMonsterGac0Bonus,
  parseMonsterItemEffect,
  parseMonsterSave,
  parseMonsterSpeed,
  playerHasActiveLight,
  rollDiceFormula,
  sanitizeLightState,
  stripAccents,
  syncMonsterGear,
} from '../../data/oseRules';
import {
  QUICKSTART_ADVENTURE_MODULE,
  QUICKSTART_ADVENTURE_MONSTERS,
  type ParsedChapter,
  type ParsedEventEntry,
  type ParsedMapEntry,
  type ParsedModule,
  type ParsedRoom,
} from '../../data/quickstartAdventure';
import { OSEP2PHost } from '../../services/p2p';
import {
  ackAsyncInbox,
  buildTelegramRoomCode,
  fetchAsyncInbox,
  normalizeTelegramChatId,
  normalizeTelegramUsername,
  publishAsyncTableSnapshot,
  registerTelegramSession,
  sanitizeTelegramUsernameInput,
  sendTelegramGroupNotification,
  verifyTelegramInitDataRemote,
  type AsyncFeedEntry,
  type TelegramConfig,
  type TelegramIdentity,
} from '../../services/telegram';
import {
  MERCENARY_PRESETS,
  bestiaryMonsterToAllyCandidate,
  countPatronAllies,
  extractAlliesFromParsedModule,
  getAvailablePregensForAllies,
  getPatronCharismaAndLevel,
  getRetainerClassOptions,
  getRetainerStatsForClassLevel,
  getUsedPregenIds,
  parseAllyAttackText,
  parseAlliesFromHtmlText,
  parseAlliesFromJsonText,
  pickRandomNpcName,
  pregenEntryToAllyCandidate,
  rollDiceString,
  serializeAllyToJson,
  type ImportedAllyCandidate,
} from '../../data/retainersMercenaries';
import type {
  ActiveEffect,
  AllyRoleKind,
  AllySheetMeta,
  BestiaryMonster,
  CharacterClassId,
  CharacterState,
  CombatDeclaration,
  CombatPhase,
  Combatant,
  ConnectedPlayer,
  ConnectionMode,
  CoverLevel,
  DiceNarrative,
  GridCalibration,
  GroundItem,
  InitiativeTieRule,
  MasterClock,
  MoraleTrackerEntry,
  OSE2026HouseRules,
  PlannedAction,
  RuleEdition,
  SavePromptTargetEntry,
  SavedSecretRoll,
  SaveSpec,
  SpellDefinition,
  TreasureItem,
} from '../../types/ose';
import { BattlemapCanvas, type AoePreviewOverlay, type CroppedSnippetView } from '../battlemap/BattlemapCanvas';
import { GridAlignModal } from '../battlemap/GridAlignModal';
import { HexD20Button } from '../common/HexD20Button';
import { ThemeSettingsControls } from '../common/ThemeSettingsControls';
import { PadlockButton, ShieldButton, ParchmentMapButton } from '../battlemap/BattlemapThemedButtons';
import { ModuleMapPairModal } from './ModuleMapPairModal';
import { PlayerView } from '../player/PlayerView';
import { CustomDialogModal, type CustomDialogConfig } from '../CustomDialogModal';
import { DiceOverlay } from '../dice/DiceOverlay';
import {
  findOccupiedBlocker,
  getFootprintChebyshevFeet,
  getMoveChebyshevFeet,
  getTokenFootprint,
  getTokenFootprintKey,
  getTokenGridSize,
  isFootprintMoveBlockedByMap,
  isGridMoveReachable,
} from '../../utils/gridFootprint';
import {
  findEncounterSpawnPositions,
  rollEncounterDistance,
  type EncounterEnvironment,
} from '../../utils/encounterPlacement';
import {
  classifyMonsterAttackSpec,
  classifySpellSaveAndAoe,
  findCombatantsInAoe,
  formatAoeMeasure,
  getCombatantSaveTarget,
  getSaveCodeLabel,
  getSpellTargetRequirement,
  isCombatantElf,
} from '../../utils/aoeResolver';
import { getEncounterBandPalette, useThemePrefs } from '../../utils/themePrefs';
import {
  BUILT_IN_TOKEN_GALLERY,
  getMonsterBaseName,
  loadCustomMonsterTokens,
  normalizeMonsterTokenKey,
  processTokenImageFile,
  resolveMonsterPortraitUrl,
  saveCustomMonsterToken,
} from '../../utils/tokenPortraits';
import { isPointBlocked } from '../../utils/mapCollision';

interface DMViewProps {
  initialRoom?: string;
  edition: RuleEdition;
  devMode?: boolean;
  connectionMode?: ConnectionMode;
  onChangeConnectionMode?: (mode: ConnectionMode) => void;
  telegramIdentity?: TelegramIdentity;
  telegramConfig?: TelegramConfig;
  onUpdateManualTelegramUsername?: (username: string) => void;
  onToggleDevMode?: () => void;
  onChangeEdition?: (ed: RuleEdition) => void;
  onExitToHub: () => void;
}

interface DMSettings {
  trackerMode: 'both' | 'floating' | 'fixed' | 'disabled';
  encounterMode: 'auto' | 'prompt' | 'manual';
  encounterFreq: number;
  encounterChance: number;
  initDexMod: boolean;
  initTieRule: InitiativeTieRule;
  acSystem: 'desc' | 'asc';
  earlyWarning: boolean;
  freeDice: boolean;
  playerHpVisibility: 'self' | 'party';
}

interface LogEntry {
  id: string;
  time: string;
  text: string;
  cls: 'sys-msg' | 'alert-msg' | 'roll-msg' | '';
}

interface SaveResolutionContinuation {
  sideToResolve: 'pcs' | 'monsters' | 'slow' | 'both';
  remainingActorIds: string[];
  partialActorNextStrike?: { actorId: string; nextStrikeIdx: number } | null;
  workingList: Combatant[];
  anySlowDeferred: boolean;
  deferredMoraleTriggers: { baseType: string; wasLeader: boolean }[];
  isSimultaneousRound: boolean;
  currentPhaseSnapshot: CombatPhase;
  currentRoundSnapshot: number;
  isSurpriseSingleTurn: boolean;
}

interface PendingSavePromptState {
  promptId: string;
  actorId: string;
  actorName: string;
  title: string;
  sourceName: string;
  spec: SaveSpec;
  isSpell: boolean;
  spellName?: string;
  casterPeer?: string | null;
  baseDamageRolled: number;
  damageRolls: number[];
  damageFaces: number;
  targets: SavePromptTargetEntry[];
  continuation: SaveResolutionContinuation;
}

const DEFAULT_SETTINGS: DMSettings = {
  trackerMode: 'both',
  encounterMode: 'auto',
  encounterFreq: 2,
  encounterChance: 2,
  initDexMod: false,
  initTieRule: 'simultaneous',
  acSystem: 'desc',
  earlyWarning: true,
  freeDice: true,
  playerHpVisibility: 'party',
};

const DEFAULT_GRID: GridCalibration = {
  url: '',
  naturalWidth: 800,
  naturalHeight: 520,
  gridColumns: 20,
  gridRows: 13,
  cellWidthPx: 40,
  cellHeightPx: 40,
  originOffsetX: 0,
  originOffsetY: 0,
  lockAspect: true,
  gridColor: '#00ff88',
  gridOpacity: 0.35,
  showGrid: true,
  snapToGrid: true,
  scaleFeet: 10,
  fogEnabled: false,
  fogShapes: [],
  lighting: 'lit',
};

const CATEGORIES = [
  { id: 'cat_humanoides', label: 'Humanoides y PNJ', key: 'humanoides' },
  { id: 'cat_animales', label: 'Animales y Bestias', key: 'animales' },
  { id: 'cat_nomuertos', label: 'No Muertos', key: 'nomuertos' },
  { id: 'cat_monstruos', label: 'Monstruos y Dragones', key: 'monstruos' },
  { id: 'cat_acuaticos', label: 'Acuáticos y Marinos', key: 'acuaticos' },
  { id: 'cat_magicos', label: 'Mágicos y Elementales', key: 'magicos' },
] as const;

const TREASURE_CATEGORIES = [
  { label: 'Todos', key: 'all' },
  { label: 'Armaduras y Escudos', key: 'armadura' },
  { label: 'Armas', key: 'arma' },
  { label: 'Espadas Mágicas', key: 'espada' },
  { label: 'Pociones', key: 'pocion' },
  { label: 'Anillos', key: 'anillo' },
  { label: 'Varas y Bastones', key: 'baston' },
  { label: 'Varitas', key: 'varita' },
  { label: 'Pergaminos y Mapas', key: 'pergamino' },
  { label: 'Misceláneos', key: 'objeto_miscelaneo' },
];

function matchBestiaryCategory(monsterName: string, categoryKey: string): boolean {
  const n = stripAccents(monsterName);
  switch (categoryKey) {
    case 'humanoides':
      return /acolito|bandido|bandolero|berserker|bucanero|bulba|clarividente|comerciante|enano|elfo|fanatico|gnomo|goblin|gnoll|gullygug|hobgoblin|hombre lagarto|humano|kobold|korro|mediano|mercader|minotauro|neandertal|noble|nomada|ogro|orco|osgo|pirata|troglodita|veterano/.test(
        n
      );
    case 'animales':
      return /abeja|manada|arana|tarantela|viuda|caballo|camello|ciempi|comadreja|elefante|enjambre|escarabajo|escorpion|estegosaurio|estirge|babuino|leon|pantera|puma|tigre|halcon|hormiga|huron|jabali|camaleon|draco|geco|tuatara|langosta|lobo|huargo|mastodonte|mosca|mula|murcielago|musarana|oso|pteranodon|pterodactilo|rana|rata|rinoceronte|sapo|cascabel|cobra|piton|vibora|titanoterio|triceratops|tyrannosaurus|simio/.test(
        n
      );
    case 'nomuertos':
      return /esqueleto|zombi|necrofago|espectro|fantasma|momia|sombra|throghrin|tumulario|vampiro/.test(n);
    case 'monstruos':
      return (
        /basilisco|distorsionadora|ciclope|cocatriz|gargola|gigante|gorgona|grifo|guiverno|carronero|purpura|harpia|hidra|hipogrifo|hombre-|lorggoide|manticora|corrosivo|quimera|rhagodessa|roc|treant|troll|unicornio/.test(
          n
        ) ||
        (n.includes('dragon') && !n.includes('marino'))
      );
    case 'acuaticos':
      return /cachalote|narval|orca|calamar|cangrejo|cocodrilo|dragon marino|esturion|lubina|pez|pirana|siluro|pulpo|sanguijuela|serpiente marina|sierpe marina|termita|tiburon|tortuga|triton|nixie/.test(
        n
      );
    case 'magicos':
      return /acechador|chillon|cieno|cubo|jalea|lodo|moho|djinni|efreeti|elemental|doppelganger|driade|estatua|golem|hada|infierno|intermitente|pixie|salamandra/.test(
        n
      );
    default:
      return false;
  }
}

function getFreeCellPos(
  existing: Combatant[],
  baseCol: number,
  baseRow: number,
  cal: GridCalibration,
  gridSize?: number
): { x: number; y: number } {
  const cw = Math.max(12, cal.cellWidthPx || 40);
  const ch = Math.max(12, cal.lockAspect ? cw : cal.cellHeightPx || cw);
  const ox = cal.originOffsetX || 0;
  const oy = cal.originOffsetY || 0;
  const size = getTokenGridSize(gridSize);
  const occupied = new Set<string>();
  existing.forEach((c) => {
    const fp = getTokenFootprint(c.x, c.y, c.gridSize, cal);
    for (let r = fp.startRow; r <= fp.endRow; r++) {
      for (let col = fp.startCol; col <= fp.endCol; col++) {
        occupied.add(`${col},${r}`);
      }
    }
  });
  const isAreaFree = (startCol: number, startRow: number) => {
    for (let dr = 0; dr < size; dr++) {
      for (let dc = 0; dc < size; dc++) {
        if (occupied.has(`${startCol + dc},${startRow + dr}`)) return false;
      }
    }
    return true;
  };
  if (isAreaFree(baseCol, baseRow)) {
    return { x: Math.round(ox + (baseCol + size * 0.5) * cw), y: Math.round(oy + (baseRow + size * 0.5) * ch) };
  }
  for (let r = 1; r <= 24; r++) {
    for (let dc = -r; dc <= r; dc++) {
      for (let dr = -r; dr <= r; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue;
        const col = Math.max(0, baseCol + dc);
        const row = Math.max(0, baseRow + dr);
        if (isAreaFree(col, row)) {
          return { x: Math.round(ox + (col + size * 0.5) * cw), y: Math.round(oy + (row + size * 0.5) * ch) };
        }
      }
    }
  }
  return { x: Math.round(ox + (baseCol + size * 0.5) * cw), y: Math.round(oy + (baseRow + size * 0.5) * ch) };
}

function getChebyshevFeet(
  a: { x: number; y: number; gridSize?: number },
  b: { x: number; y: number; gridSize?: number },
  cal: GridCalibration
): number {
  return getFootprintChebyshevFeet(a, b, cal);
}

function getCellCoords(x: number, y: number, cal: GridCalibration): { col: number; row: number; key: string } {
  const cw = Math.max(12, cal.cellWidthPx || 40);
  const ch = Math.max(12, cal.lockAspect ? cw : cal.cellHeightPx || cw);
  const ox = cal.originOffsetX || 0;
  const oy = cal.originOffsetY || 0;
  const col = Math.floor((x - ox) / cw);
  const row = Math.floor((y - oy) / ch);
  return { col, row, key: `${col},${row}` };
}

function isCellOccupiedByLiving(
  list: Combatant[],
  moverId: string,
  x: number,
  y: number,
  cal: GridCalibration,
  gridSize?: number
): Combatant | null {
  const mover = list.find((c) => c.id === moverId);
  return findOccupiedBlocker(list, moverId, x, y, gridSize ?? mover?.gridSize, cal);
}

function findEscapeStepOnMap(
  mover: Combatant,
  list: Combatant[],
  enemies: Combatant[],
  maxFeet: number,
  cal: GridCalibration
): { x: number; y: number; distFeet: number } | null {
  if (maxFeet <= 0) return null;
  const cw = Math.max(12, cal.cellWidthPx || 40);
  const ch = Math.max(12, cal.lockAspect ? cw : cal.cellHeightPx || cw);
  const ox = cal.originOffsetX || 0;
  const oy = cal.originOffsetY || 0;
  const scaleFt = Math.max(1, cal.scaleFeet || 10);
  const maxCols = Math.max(2, cal.gridColumns || 40);
  const maxRows = Math.max(2, cal.gridRows || 40);
  const rawCells = Math.floor(maxFeet / scaleFt);
  const maxCells = rawCells === 0 && mover.movementTotal >= scaleFt ? 1 : rawCells;
  if (maxCells <= 0) return null;

  const anchorX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
  const anchorY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
  const startCell = getCellCoords(anchorX, anchorY, cal);

  const canStep = (fromCol: number, fromRow: number, toCol: number, toRow: number): boolean => {
    if (toCol < 0 || toRow < 0 || toCol >= maxCols || toRow >= maxRows) return false;
    const fx = ox + (fromCol + 0.5) * cw;
    const fy = oy + (fromRow + 0.5) * ch;
    const tx = ox + (toCol + 0.5) * cw;
    const ty = oy + (toRow + 0.5) * ch;
    if (isFootprintMoveBlockedByMap(fx, fy, tx, ty, mover.gridSize, cal)) return false;
    const dc = toCol - fromCol;
    const dr = toRow - fromRow;
    if (dc !== 0 && dr !== 0) {
      const b1 = isFootprintMoveBlockedByMap(fx, fy, ox + (fromCol + dc + 0.5) * cw, oy + (fromRow + 0.5) * ch, mover.gridSize, cal);
      const b2 = isFootprintMoveBlockedByMap(fx, fy, ox + (fromCol + 0.5) * cw, oy + (fromRow + dr + 0.5) * ch, mover.gridSize, cal);
      if (b1 && b2) return false;
    }
    return true;
  };

  const enemyFootprints = enemies.map((e) => getTokenFootprint(e.x, e.y, e.gridSize, cal));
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
    col <= 0 || row <= 0 || col >= maxCols - 1 || row >= maxRows - 1;

  let best = {
    col: startCell.col,
    row: startCell.row,
    steps: 0,
    enemyDist: minDistToEnemy(startCell.col, startCell.row),
    edge: isEdge(startCell.col, startCell.row),
  };

  const visited = new Set<string>([`${startCell.col},${startCell.row}`]);
  const queue: { col: number; row: number; steps: number }[] = [{ col: startCell.col, row: startCell.row, steps: 0 }];
  const dirs = [
    [1, 0], [-1, 0], [0, 1], [0, -1],
    [1, 1], [1, -1], [-1, 1], [-1, -1],
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    const cx = ox + (cur.col + 0.5) * cw;
    const cy = oy + (cur.row + 0.5) * ch;
    const blocker = cur.steps > 0 ? isCellOccupiedByLiving(list, mover.id, cx, cy, cal, mover.gridSize) : null;
    if (cur.steps > 0 && !blocker) {
      const eDist = minDistToEnemy(cur.col, cur.row);
      const edge = isEdge(cur.col, cur.row);
      const betterDist = eDist > best.enemyDist;
      const sameDistPreferEdgeOrFurther =
        eDist === best.enemyDist && ((edge && !best.edge) || (edge === best.edge && cur.steps > best.steps));
      if (betterDist || sameDistPreferEdgeOrFurther) {
        best = { col: cur.col, row: cur.row, steps: cur.steps, enemyDist: eDist, edge };
      }
    }
    if (cur.steps >= maxCells) continue;
    for (const [dc, dr] of dirs) {
      const nc = cur.col + dc;
      const nr = cur.row + dr;
      const nKey = `${nc},${nr}`;
      if (visited.has(nKey)) continue;
      if (!canStep(cur.col, cur.row, nc, nr)) continue;
      const ntx = ox + (nc + 0.5) * cw;
      const nty = oy + (nr + 0.5) * ch;
      if (isCellOccupiedByLiving(list, mover.id, ntx, nty, cal, mover.gridSize)) continue;
      visited.add(nKey);
      queue.push({ col: nc, row: nr, steps: cur.steps + 1 });
    }
  }

  if (best.col === startCell.col && best.row === startCell.row) return null;
  const x = Math.round(ox + (best.col + 0.5) * cw);
  const y = Math.round(oy + (best.row + 0.5) * ch);
  return {
    x,
    y,
    distFeet: Math.max(Math.abs(best.col - startCell.col), Math.abs(best.row - startCell.row)) * scaleFt,
  };
}

function evaluateCombatantEscapeOnMap(mover: Combatant, list: Combatant[]) {
  return evaluateFleeAttempt(mover, list);
}

function inferSpellEffectKind(spellName: string): PlannedAction['effectKind'] {
  const n = stripAccents(spellName);
  if (/curar|sanar|restaurar|neutralizar/.test(n)) return 'heal';
  if (/dormir|sueno/.test(n)) return 'sleep';
  if (/paralizar|inmovilizar/.test(n)) return 'paralyze';
  if (/petrificar/.test(n)) return 'petrify';
  if (/proyectil|bola de fuego|relampago|manos ardientes|causar heridas|dedo de la muerte/.test(n)) return 'damage';
  return 'utility';
}

const MAP_CALS_STORAGE_KEY = 'ose_dm_map_calibrations_v1';

type SavedMapCalibrationFields = Pick<
  GridCalibration,
  | 'naturalWidth'
  | 'naturalHeight'
  | 'gridColumns'
  | 'gridRows'
  | 'cellWidthPx'
  | 'cellHeightPx'
  | 'originOffsetX'
  | 'originOffsetY'
  | 'lockAspect'
  | 'gridColor'
  | 'gridOpacity'
  | 'showGrid'
  | 'snapToGrid'
  | 'scaleFeet'
  | 'fogEnabled'
  | 'fogShapes'
  | 'walls'
  | 'collisionShapes'
  | 'collisionDefaultBlocked'
  | 'partySpawn'
  | 'stagedTokens'
  | 'lighting'
>;

interface MapRuntimeSceneState {
  partyPositions: Record<string, { x: number; y: number; roundStartX?: number; roundStartY?: number }>;
  npcs: Combatant[];
}

const MAP_SCENES_STORAGE_KEY = 'ose_dm_map_scenes_v1';

function extractPersistableCalibration(cal: GridCalibration): SavedMapCalibrationFields {
  return {
    naturalWidth: cal.naturalWidth,
    naturalHeight: cal.naturalHeight,
    gridColumns: cal.gridColumns,
    gridRows: cal.gridRows,
    cellWidthPx: cal.cellWidthPx,
    cellHeightPx: cal.cellHeightPx,
    originOffsetX: cal.originOffsetX,
    originOffsetY: cal.originOffsetY,
    lockAspect: cal.lockAspect,
    gridColor: cal.gridColor,
    gridOpacity: cal.gridOpacity,
    showGrid: cal.showGrid,
    snapToGrid: cal.snapToGrid,
    scaleFeet: cal.scaleFeet,
    fogEnabled: cal.fogEnabled,
    fogShapes: Array.isArray(cal.fogShapes) ? [...cal.fogShapes] : [],
    walls: Array.isArray(cal.walls) ? [...cal.walls] : [],
    collisionShapes: Array.isArray(cal.collisionShapes) ? [...cal.collisionShapes] : [],
    collisionDefaultBlocked: Boolean(cal.collisionDefaultBlocked),
    lighting: cal.lighting === 'dark' ? 'dark' : 'lit',
    ...(cal.partySpawn ? { partySpawn: { x: cal.partySpawn.x, y: cal.partySpawn.y } } : {}),
    ...(Array.isArray(cal.stagedTokens) ? { stagedTokens: cal.stagedTokens.map((t) => ({ ...t })) } : {}),
  };
}

function loadSavedMapCalibrations(): Record<string, Partial<SavedMapCalibrationFields>> {
  try {
    const raw = localStorage.getItem(MAP_CALS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function saveMapCalibrationToStorage(cal: GridCalibration): void {
  if (!cal.url || cal.url.startsWith('data:')) return;
  try {
    const all = loadSavedMapCalibrations();
    all[cal.url] = extractPersistableCalibration(cal);
    localStorage.setItem(MAP_CALS_STORAGE_KEY, JSON.stringify(all));
  } catch {
    // Ignore storage quota errors
  }
}

function loadSavedMapScenes(): Record<string, MapRuntimeSceneState> {
  try {
    const raw = localStorage.getItem(MAP_SCENES_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, MapRuntimeSceneState>) : {};
  } catch {
    return {};
  }
}

function saveMapScenesToStorage(scenes: Record<string, MapRuntimeSceneState>): void {
  try {
    const clean: Record<string, MapRuntimeSceneState> = {};
    for (const [k, v] of Object.entries(scenes)) {
      if (!k || k.startsWith('data:')) continue;
      clean[k] = v;
    }
    localStorage.setItem(MAP_SCENES_STORAGE_KEY, JSON.stringify(clean));
  } catch {
    // Ignore storage quota errors
  }
}

function findSpawnCellNear(
  existing: Combatant[],
  spawn: { x: number; y: number } | null | undefined,
  cal: GridCalibration,
  gridSize?: number
): { x: number; y: number } {
  const cw = Math.max(12, cal.cellWidthPx || 40);
  const ch = Math.max(12, cal.lockAspect ? cw : cal.cellHeightPx || cw);
  const ox = cal.originOffsetX || 0;
  const oy = cal.originOffsetY || 0;
  const nw = cal.naturalWidth || 800;
  const nh = cal.naturalHeight || 600;
  const size = getTokenGridSize(gridSize);
  const targetX = spawn ? spawn.x : Math.min(nw - cw, Math.max(cw, ox + cw * 1.5));
  const targetY = spawn ? spawn.y : Math.min(nh - ch, Math.max(ch, oy + ch * 1.5));
  const baseCol = Math.max(0, Math.floor((targetX - ox) / cw));
  const baseRow = Math.max(0, Math.floor((targetY - oy) / ch));
  const maxCol = Math.max(0, Math.floor((nw - ox) / cw) - size);
  const maxRow = Math.max(0, Math.floor((nh - oy) / ch) - size);

  const occupied = new Set<string>();
  existing.forEach((c) => {
    const fp = getTokenFootprint(c.x, c.y, c.gridSize, cal);
    for (let r = fp.startRow; r <= fp.endRow; r++) {
      for (let col = fp.startCol; col <= fp.endCol; col++) {
        occupied.add(`${col},${r}`);
      }
    }
  });

  const isCellValid = (startCol: number, startRow: number, requireWalkable: boolean) => {
    if (startCol < 0 || startRow < 0 || startCol > maxCol || startRow > maxRow) return false;
    for (let dr = 0; dr < size; dr++) {
      for (let dc = 0; dc < size; dc++) {
        if (occupied.has(`${startCol + dc},${startRow + dr}`)) return false;
      }
    }
    if (requireWalkable) {
      const cx = ox + (startCol + size * 0.5) * cw;
      const cy = oy + (startRow + size * 0.5) * ch;
      if (isPointBlocked(cx, cy, cal)) return false;
    }
    return true;
  };

  for (const requireWalkable of [true, false]) {
    if (isCellValid(baseCol, baseRow, requireWalkable)) {
      return {
        x: Math.round(ox + (baseCol + size * 0.5) * cw),
        y: Math.round(oy + (baseRow + size * 0.5) * ch),
      };
    }
    for (let r = 1; r <= 18; r++) {
      for (let dc = -r; dc <= r; dc++) {
        for (let dr = -r; dr <= r; dr++) {
          if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue;
          const col = baseCol + dc;
          const row = baseRow + dr;
          if (isCellValid(col, row, requireWalkable)) {
            return {
              x: Math.round(ox + (col + size * 0.5) * cw),
              y: Math.round(oy + (row + size * 0.5) * ch),
            };
          }
        }
      }
    }
  }
  return getFreeCellPos(existing, baseCol, baseRow, cal, size);
}

export const DMView: React.FC<DMViewProps> = ({
  initialRoom,
  edition,
  devMode = false,
  connectionMode = 'room',
  onChangeConnectionMode,
  telegramIdentity,
  telegramConfig,
  onUpdateManualTelegramUsername,
  onToggleDevMode,
  onChangeEdition,
  onExitToHub,
}) => {
  const devTapTimesRef = useRef<number[]>([]);
  const seqQueueRef = useRef<{
    steps: {
      narration: Omit<DiceNarrative, 'id'>;
      logText: string;
      logCls: LogEntry['cls'];
      nextList?: Combatant[];
      onPlay?: () => void;
    }[];
    index: number;
    onDone: () => void;
  } | null>(null);
  const seqTimerRef = useRef<number | null>(null);
  const felledInSide1Ref = useRef<Set<string>>(new Set());
  const pendingMoralePromptsRef = useRef<{ baseType: string; reasons: string[] }[]>([]);
  const [isResolvingSequence, setIsResolvingSequence] = useState(false);
  const [isFreeSurpriseRound, setIsFreeSurpriseRound] = useState(false);
  const isFreeSurpriseRoundRef = useRef(false);
  isFreeSurpriseRoundRef.current = isFreeSurpriseRound;
  const [roundIsSimultaneous, setRoundIsSimultaneous] = useState(false);
  const roundIsSimultaneousRef = useRef(false);
  roundIsSimultaneousRef.current = roundIsSimultaneous;
  const handleDevSecretTap = () => {
    if (!onToggleDevMode) return;
    const now = Date.now();
    devTapTimesRef.current = [...devTapTimesRef.current.filter((t) => now - t < 3000), now];
    if (devTapTimesRef.current.length >= 7) {
      devTapTimesRef.current = [];
      onToggleDevMode();
    }
  };
  // Login & session
  const [loggedIn, setLoggedIn] = useState(false);
  const [roomInput, setRoomInput] = useState(initialRoom || 'MESA-OSE-01');
  const roomInputRef = useRef(roomInput);
  roomInputRef.current = roomInput;
  const [dmName, setDmName] = useState('Árbitro');
  const [p2pStatusText, setP2pStatusText] = useState('0 Jugadores en línea');

  // Telegram Mini App & @username invites state
  const [dmTgUsername, setDmTgUsername] = useState<string>(() => normalizeTelegramUsername(telegramIdentity?.username));
  const dmTgUsernameRef = useRef(dmTgUsername);
  dmTgUsernameRef.current = dmTgUsername;
  const [tgInvitedUsernames, setTgInvitedUsernames] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('ose_dm_tg_invites_v1');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) ? parsed.map((u) => normalizeTelegramUsername(String(u))).filter(Boolean) : [];
    } catch {
      return [];
    }
  });
  const tgInvitedRef = useRef<string[]>(tgInvitedUsernames);
  tgInvitedRef.current = tgInvitedUsernames;
  const [tgInviteOnly, setTgInviteOnly] = useState<boolean>(() => {
    try {
      return localStorage.getItem('ose_dm_tg_invite_only_v1') === '1';
    } catch {
      return false;
    }
  });
  const tgInviteOnlyRef = useRef(tgInviteOnly);
  tgInviteOnlyRef.current = tgInviteOnly;
  const [tgLoginInviteInput, setTgLoginInviteInput] = useState('');
  const [tgLoginError, setTgLoginError] = useState<string | null>(null);
  const [tgPasscode, setTgPasscode] = useState('');
  const [tgChatId, setTgChatId] = useState<string>(() => {
    try {
      return localStorage.getItem('ose_dm_tg_chat_id_v1') || '';
    } catch {
      return '';
    }
  });
  const tgChatIdRef = useRef(tgChatId);
  tgChatIdRef.current = tgChatId;
  const [asyncFeed, setAsyncFeed] = useState<AsyncFeedEntry[]>([]);
  const [asyncSyncStatus, setAsyncSyncStatus] = useState<string>('');
  const [asyncSyncBusy, setAsyncSyncBusy] = useState(false);
  const [showTgInvitesModal, setShowTgInvitesModal] = useState(false);
  const [activeSessionIsTg, setActiveSessionIsTg] = useState(false);
  const activeSessionIsTgRef = useRef(activeSessionIsTg);
  activeSessionIsTgRef.current = activeSessionIsTg;
  const tgSessionTokenRef = useRef<string | null>(null);
  const dmMessageHandlerRef = useRef<((peerId: string, env: any) => void) | null>(null);
  const asyncPublishTimerRef = useRef<number | null>(null);

  useEffect(() => {
    if (telegramIdentity?.username && (!dmTgUsername || telegramIdentity.verified)) {
      setDmTgUsername(normalizeTelegramUsername(telegramIdentity.username));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telegramIdentity?.username, telegramIdentity?.verified]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_tg_invites_v1', JSON.stringify(tgInvitedUsernames));
    } catch {
      // ignore storage errors
    }
  }, [tgInvitedUsernames]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_tg_invite_only_v1', tgInviteOnly ? '1' : '0');
    } catch {
      // ignore storage errors
    }
  }, [tgInviteOnly]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_tg_chat_id_v1', tgChatId);
    } catch {
      // ignore storage errors
    }
  }, [tgChatId]);

  const syncTelegramDirectory = async (
    nextInvites: string[] = tgInvitedRef.current,
    nextInviteOnly: boolean = tgInviteOnlyRef.current,
    targetDm: string = dmTgUsernameRef.current
  ) => {
    const cleanDm = normalizeTelegramUsername(targetDm);
    if (!cleanDm) return { ok: false, error: 'Usuario de Telegram inválido.' };
    const res = await registerTelegramSession({
      dmUsername: cleanDm,
      dmName: dmName || `@${cleanDm}`,
      edition,
      invitedUsernames: nextInvites,
      inviteOnly: nextInviteOnly,
      asyncEnabled: true,
      chatId: normalizeTelegramChatId(tgChatIdRef.current) || undefined,
      passcode: tgPasscode.trim() || undefined,
      initData: telegramIdentity?.initData,
      sessionToken: tgSessionTokenRef.current,
    });
    if (res.ok && res.sessionToken) {
      tgSessionTokenRef.current = res.sessionToken;
    }
    return res;
  };

  useEffect(() => {
    if (!loggedIn || !activeSessionIsTgRef.current) return;
    void syncTelegramDirectory(tgInvitedUsernames, tgInviteOnly, dmTgUsernameRef.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [edition, tgInvitedUsernames, tgInviteOnly, tgChatId]);

  // Keep async Telegram sessions alive on the server even when the DM closes Telegram!
  useEffect(() => {
    return () => {
      if (asyncPublishTimerRef.current !== null) {
        window.clearTimeout(asyncPublishTimerRef.current);
        asyncPublishTimerRef.current = null;
      }
    };
  }, []);

  // Host & Players
  const hostRef = useRef<OSEP2PHost | null>(null);
  const [players, setPlayers] = useState<Record<string, ConnectedPlayer>>({});
  const playersRef = useRef<Record<string, ConnectedPlayer>>({});
  playersRef.current = players;
  const [pausedText, setPausedText] = useState<string | null>(null);

  // Settings & Master Clock
  const [settings, setSettings] = useState<DMSettings>(() => {
    try {
      const saved = localStorage.getItem('ose_dm_settings_v2');
      return saved ? { ...DEFAULT_SETTINGS, ...JSON.parse(saved) } : DEFAULT_SETTINGS;
    } catch {
      return DEFAULT_SETTINGS;
    }
  });
  const settingsRef = useRef<DMSettings>(settings);
  settingsRef.current = settings;
  const [houseRules2026, setHouseRules2026] = useState<OSE2026HouseRules>(() => {
    try {
      const saved = localStorage.getItem('ose_dm_rules_2026_v1');
      return saved ? { ...OSE_2026_HOUSE_RULES_DEFAULT, ...JSON.parse(saved) } : OSE_2026_HOUSE_RULES_DEFAULT;
    } catch {
      return OSE_2026_HOUSE_RULES_DEFAULT;
    }
  });
  const [masterClock, setMasterClock] = useState<MasterClock>({
    day: 1,
    hour: 8,
    minute: 0,
    fatigue: 0,
    encounterCounter: 0,
  });

  // Combat & Grid
  const [combatActive, setCombatActive] = useState(false);
  const combatActiveRef = useRef(false);
  combatActiveRef.current = combatActive;
  const [combatPhase, setCombatPhase] = useState<CombatPhase>('idle');
  const combatPhaseRef = useRef<CombatPhase>('idle');
  combatPhaseRef.current = combatPhase;
  const [roundNumber, setRoundNumber] = useState(1);
  const roundNumberRef = useRef(1);
  roundNumberRef.current = roundNumber;
  const [activeSide, setActiveSide] = useState<'pcs' | 'monsters' | null>(null);
  const activeSideRef = useRef<'pcs' | 'monsters' | null>(null);
  activeSideRef.current = activeSide;
  const [roundFirstSide, setRoundFirstSide] = useState<'pcs' | 'monsters'>('pcs');
  const roundFirstSideRef = useRef<'pcs' | 'monsters'>('pcs');
  roundFirstSideRef.current = roundFirstSide;
  const [roundSecondSide, setRoundSecondSide] = useState<'pcs' | 'monsters'>('monsters');
  const roundSecondSideRef = useRef<'pcs' | 'monsters'>('monsters');
  roundSecondSideRef.current = roundSecondSide;
  const editionRef = useRef(edition);
  editionRef.current = edition;
  const houseRules2026Ref = useRef(houseRules2026);
  houseRules2026Ref.current = houseRules2026;
  const devModeRef = useRef(devMode);
  devModeRef.current = devMode;
  const [devBotsAuto, setDevBotsAuto] = useState(true);
  const devBotsAutoRef = useRef(true);
  devBotsAutoRef.current = devBotsAuto;
  const botAutoTurnKeyRef = useRef<string>('');
  const promptedSpellCastersRef = useRef<Set<string>>(new Set());
  const lastInitAtRef = useRef<number>(0);
  const [activeActorId, setActiveActorId] = useState<string | null>(null);
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [moveModeActive, setMoveModeActive] = useState(false);
  const [lockPcTokens, setLockPcTokens] = useState(true);
  const [spawnBandActive, setSpawnBandActive] = useState(false);

  const [combatants, setCombatants] = useState<Combatant[]>([]);
  const combatantsRef = useRef<Combatant[]>([]);
  combatantsRef.current = combatants;

  const [groundItems, setGroundItems] = useState<GroundItem[]>([]);
  const groundItemsRef = useRef<GroundItem[]>([]);
  groundItemsRef.current = groundItems;
  const [gridCal, setGridCal] = useState<GridCalibration>(DEFAULT_GRID);
  const gridCalRef = useRef<GridCalibration>(DEFAULT_GRID);
  gridCalRef.current = gridCal;
  const mapRuntimeScenesRef = useRef<Record<string, MapRuntimeSceneState>>(loadSavedMapScenes());
  const [snippet, setSnippet] = useState<CroppedSnippetView | null>(null);
  const snippetRef = useRef<CroppedSnippetView | null>(null);
  snippetRef.current = snippet;
  const lastBroadcastSnippetKeyRef = useRef<string>('');

  const [playerDecls, setPlayerDecls] = useState<Record<string, CombatDeclaration>>({});
  const playerDeclsRef = useRef<Record<string, CombatDeclaration>>({});
  playerDeclsRef.current = playerDecls;
  const [monsterDecls, setMonsterDecls] = useState<Record<string, CombatDeclaration>>({});
  const monsterDeclsRef = useRef<Record<string, CombatDeclaration>>({});
  monsterDeclsRef.current = monsterDecls;
  const [moraleTracker, setMoraleTracker] = useState<Record<string, MoraleTrackerEntry>>({});
  const moraleTrackerRef = useRef<Record<string, MoraleTrackerEntry>>({});
  moraleTrackerRef.current = moraleTracker;
  const [defeatedXpPool, setDefeatedXpPool] = useState(0);

  // Bestiary, Custom Monsters, Favorites & Treasures
  const [bestiarySearch, setBestiarySearch] = useState('');
  const [openCategories, setOpenCategories] = useState<Record<string, boolean>>({});
  const [favoriteLists, setFavoriteLists] = useState<Record<string, { name: string; monsters: string[] }>>(() => {
    try {
      const saved = localStorage.getItem('ose_dm_fav_lists_v2');
      const parsed = saved ? (JSON.parse(saved) as Record<string, { name: string; monsters: string[] }>) : {};
      delete parsed.quickstart_lorgg;
      return {
        all: { name: 'Bestiario Completo (Todas las categorías)', monsters: [] },
        ...parsed,
      };
    } catch {
      return {
        all: { name: 'Bestiario Completo (Todas las categorías)', monsters: [] },
      };
    }
  });
  const [activeFavList, setActiveFavList] = useState<string>(() => {
    try {
      const savedList = localStorage.getItem('ose_dm_active_fav_list');
      return savedList && savedList !== 'quickstart_lorgg' ? savedList : 'all';
    } catch {
      return 'all';
    }
  });
  const [useActiveListOnly, setUseActiveListOnly] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('ose_dm_fav_list_only');
      return saved === 'true';
    } catch {
      return false;
    }
  });

  // Module Reader
  const [parsedModule, setParsedModule] = useState<ParsedModule | null>(null);
  const [activeZoneId, setActiveZoneId] = useState('');
  const [openRooms, setOpenRooms] = useState<Record<string, boolean>>({});
  const [collapsedChapters, setCollapsedChapters] = useState<Record<string, boolean>>({});

  // XP Tools
  const [xpMonsters, setXpMonsters] = useState(0);
  const [xpTreasure, setXpTreasure] = useState(0);
  const [xpRetainersHalf, setXpRetainersHalf] = useState(true);
  const [manualXpPeer, setManualXpPeer] = useState('');
  const [manualXpAmt, setManualXpAmt] = useState(0);

  // Session Log
  const [logs, setLogs] = useState<LogEntry[]>([
    { id: 'init', time: '--:--', text: '[SISTEMA] Consola del Árbitro iniciada y lista para la sesión.', cls: 'sys-msg' },
  ]);
  const [savedSecretRolls, setSavedSecretRolls] = useState<SavedSecretRoll[]>(() => {
    try {
      const raw = localStorage.getItem('ose_dm_secret_rolls_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) return parsed.slice(0, 50);
      }
    } catch {
      // ignore
    }
    return [];
  });
  const savedSecretRollsRef = useRef<SavedSecretRoll[]>(savedSecretRolls);
  savedSecretRollsRef.current = savedSecretRolls;

  // Modals & Notifications
  const [dialog, setDialog] = useState<CustomDialogConfig | null>(null);
  const [diceNarrative, setDiceNarrative] = useState<DiceNarrative | null>(null);
  const diceNarrativeRef = useRef<DiceNarrative | null>(null);
  diceNarrativeRef.current = diceNarrative;
  const pendingAfterDiceCloseRef = useRef<(() => void) | null>(null);
  const [rollBanner, setRollBanner] = useState<
    (DiceNarrative & { charName: string; secretRollId?: string; secretRollPeerId?: string; secretRollRevealed?: boolean }) | null
  >(null);
  const [turnBanner, setTurnBanner] = useState<{ side: 'pcs' | 'monsters'; text: string } | null>(null);
  const [dramaticBanner, setDramaticBanner] = useState<DramaticBannerData | null>(null);
  const dramaticQueueRef = useRef<DramaticBannerData[]>([]);
  const dramaticTimerRef = useRef<number | null>(null);
  const [canvasModalMode, setCanvasModalMode] = useState<'calibrate' | 'brush' | 'walls' | null>(null);
  const [dmMapView, setDmMapView] = useState<'marked' | 'clean'>('marked');
  const [mapPairModalState, setMapPairModalState] = useState<{
    moduleTitle: string;
    availableImages: { title: string; url: string }[];
  } | null>(null);

  const [selectedPlayerPeerId, setSelectedPlayerPeerId] = useState<string | null>(null);
  const [editingSheetPeerId, setEditingSheetPeerId] = useState<string | null>(null);
  const [pGiveItemName, setPGiveItemName] = useState('');
  const [pGiveItemWeight, setPGiveItemWeight] = useState(10);
  const [pGiveCoinsMo, setPGiveCoinsMo] = useState(0);
  const [pGiveCoinType, setPGiveCoinType] = useState<'mo' | 'mp' | 'me' | 'ml' | 'mc'>('mo');
  const [dmEffectPresetSelect, setDmEffectPresetSelect] = useState('');

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showFreeDiceModal, setShowFreeDiceModal] = useState(false);
  const [freeFormula, setFreeFormula] = useState('2d6+3');
  const [showTurnAlertModal, setShowTurnAlertModal] = useState(false);
  const [turnAlertMessages, setTurnAlertMessages] = useState<{ cls: string; text: string }[]>([]);

  const [showStagingModal, setShowStagingModal] = useState(false);
  const [stagingReaction, setStagingReaction] = useState(false);
  const [stagingSurprise, setStagingSurprise] = useState(false);
  const [stagingEnvironment, setStagingEnvironment] = useState<EncounterEnvironment>('dungeon');
  const [stagingAutoPlace, setStagingAutoPlace] = useState(true);
  const { encounterBandColor } = useThemePrefs();
  const encounterBandPalette = getEncounterBandPalette(encounterBandColor);
  const [showEncounterBand, setShowEncounterBand] = useState(false);
  const [selectedMapTokenIds, setSelectedMapTokenIds] = useState<string[]>([]);
  const [clearMapSelectionSignal, setClearMapSelectionSignal] = useState(0);
  const [encounterBandTargetFt, setEncounterBandTargetFt] = useState<number | null>(null);
  const [encounterBandSurprise, setEncounterBandSurprise] = useState(false);
  const autoPlacedMobIdsRef = useRef<Set<string>>(new Set());

  const [showMonsterDeclModal, setShowMonsterDeclModal] = useState(false);
  const [showMoraleModal, setShowMoraleModal] = useState(false);
  const [freeMoraleScore, setFreeMoraleScore] = useState(7);
  const [showCoverModal, setShowCoverModal] = useState(false);
  const [lootModalMonsterId, setLootModalMonsterId] = useState<string | null>(null);
  const [newLootName, setNewLootName] = useState('');
  const [newLootWeight, setNewLootWeight] = useState(10);
  const [gearPickCat, setGearPickCat] = useState<string>(OSE_SHOP_DB[2]?.cat || OSE_SHOP_DB[0].cat);
  const [gearPickName, setGearPickName] = useState<string>(OSE_SHOP_DB[2]?.i[0]?.n || OSE_SHOP_DB[0].i[0].n);
  const [gearAutoAmmo, setGearAutoAmmo] = useState<boolean>(true);
  const [monsterInfoModal, setMonsterInfoModal] = useState<BestiaryMonster | Combatant | null>(null);
  const [monsterSpellsModalId, setMonsterSpellsModalId] = useState<string | null>(null);
  const [monsterSpellSchool, setMonsterSpellSchool] = useState<'mago' | 'clerigo' | 'druida' | 'ilusionista'>('mago');
  const [monsterSpellLevel, setMonsterSpellLevel] = useState<number>(1);
  const [monsterSpellSearch, setMonsterSpellSearch] = useState<string>('');
  const [spellInfoModal, setSpellInfoModal] = useState<SpellDefinition | null>(null);
  const [dmPreviewAoeSpell, setDmPreviewAoeSpell] = useState<string | null>(null);
  const [monsterTargetPickId, setMonsterTargetPickId] = useState<string | null>(null);
  const [showMapToolsMenu, setShowMapToolsMenu] = useState(false);
  const mapToolsMenuRef = useRef<HTMLDivElement | null>(null);
  const [customMonsterTokens, setCustomMonsterTokens] = useState<Record<string, string>>(() => loadCustomMonsterTokens());
  const [tokenImagePickerId, setTokenImagePickerId] = useState<string | null>(null);
  const [tokenPickerApplyAll, setTokenPickerApplyAll] = useState<boolean>(true);
  const [tokenPickerBusy, setTokenPickerBusy] = useState<boolean>(false);
  const tokenImageFileRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!showMapToolsMenu) return;
    const handleOutside = (e: PointerEvent) => {
      if (mapToolsMenuRef.current && !mapToolsMenuRef.current.contains(e.target as Node)) {
        setShowMapToolsMenu(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowMapToolsMenu(false);
    };
    window.addEventListener('pointerdown', handleOutside);
    window.addEventListener('keydown', handleKey);
    return () => {
      window.removeEventListener('pointerdown', handleOutside);
      window.removeEventListener('keydown', handleKey);
    };
  }, [showMapToolsMenu]);

  const applyEnemyTokenPortrait = (combatantId: string, nextUrl: string | null) => {
    const targetTok = combatantsRef.current.find((c) => c.id === combatantId && !c.isPc);
    if (!targetTok) return;
    const baseName = getMonsterBaseName(targetTok.name);
    const baseKey = normalizeMonsterTokenKey(baseName);

    if (tokenPickerApplyAll && baseName && !targetTok.isNpcAlly) {
      const nextStore = saveCustomMonsterToken(baseName, nextUrl);
      setCustomMonsterTokens(nextStore);
      setCombatants((prev) =>
        prev.map((c) =>
          !c.isPc && !c.isNpcAlly && normalizeMonsterTokenKey(c.name) === baseKey
            ? { ...c, portraitUrl: nextUrl ? nextUrl : '' }
            : c
        )
      );
      addLog(
        nextUrl
          ? `[TOKEN] Imagen asignada a todos los «${baseName}».`
          : `[TOKEN] Imagen eliminada para todos los «${baseName}».`,
        'sys-msg'
      );
    } else {
      setCombatants((prev) =>
        prev.map((c) => (c.id === combatantId ? { ...c, portraitUrl: nextUrl ? nextUrl : '' } : c))
      );
      addLog(
        nextUrl
          ? `[TOKEN] Imagen asignada a ${targetTok.name}.`
          : `[TOKEN] Imagen eliminada de ${targetTok.name}.`,
        'sys-msg'
      );
    }
    setTokenImagePickerId(null);
  };

  const handleEnemyTokenFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !tokenImagePickerId) return;
    setTokenPickerBusy(true);
    try {
      const processedUrl = await processTokenImageFile(file);
      applyEnemyTokenPortrait(tokenImagePickerId, processedUrl);
    } catch (err) {
      setDialog({
        title: 'ERROR DE IMAGEN',
        message: err instanceof Error ? err.message : 'No se pudo procesar la imagen seleccionada.',
        mode: 'alert',
      });
    } finally {
      setTokenPickerBusy(false);
    }
  };

  const [showCustomMonsterModal, setShowCustomMonsterModal] = useState(false);
  const [customMon, setCustomMon] = useState({
    name: '',
    hp: '9',
    ac: '6 [13]',
    attack: '1 × espada (1d8)',
    morale: 7,
    move: 40,
    shortcut: '',
    saveM: 12,
    saveV: 13,
    saveP: 14,
    saveA: 15,
    saveH: 16,
    loot: '',
    gridSize: 1,
    spells: [] as string[],
  });

  // Mercenarios y Seguidores (Control del Árbitro)
  const [showAllyModal, setShowAllyModal] = useState(false);
  const [editingAllyId, setEditingAllyId] = useState<string | null>(null);
  const [allyFormError, setAllyFormError] = useState<string | null>(null);
  const [allyImportNotice, setAllyImportNotice] = useState<string | null>(null);
  const [allyImportCandidates, setAllyImportCandidates] = useState<ImportedAllyCandidate[]>([]);
  const [allyDraft, setAllyDraft] = useState({
    kind: 'retainer' as AllyRoleKind,
    patronPeerId: '',
    archetypeId: 'guerrero',
    charClass: 'guerrero' as CharacterClassId | 'humano_normal',
    level: 1,
    name: '',
    hp: 6,
    maxHp: 6,
    acAsc: 15,
    ba: 0,
    attackText: 'Espada (1d8)',
    speedFeet: 30,
    morale: 7,
    wageDesc: '1/2 parte PX + parte de tesoro',
    saveM: 12,
    saveV: 13,
    saveP: 14,
    saveA: 15,
    saveH: 16,
    spells: [] as string[],
    notes: '',
    portraitUrl: '',
    sourcePregenId: '',
  });

  const [showTreasureModal, setShowTreasureModal] = useState(false);
  const [treasureSearch, setTreasureSearch] = useState('');
  const [treasureCatFilter, setTreasureCatFilter] = useState('all');
  const [treasureGiveTarget, setTreasureGiveTarget] = useState('');

  const [showEncounterTableModal, setShowEncounterTableModal] = useState(false);
  const [pendingSavePrompt, setPendingSavePrompt] = useState<PendingSavePromptState | null>(null);
  const pendingSavePromptRef = useRef<PendingSavePromptState | null>(null);
  pendingSavePromptRef.current = pendingSavePrompt;

  const gridFileRef = useRef<HTMLInputElement | null>(null);
  const campaignImportRef = useRef<HTMLInputElement | null>(null);
  const moduleImportRef = useRef<HTMLInputElement | null>(null);
  const allyJsonInputRef = useRef<HTMLInputElement | null>(null);

  // Sync dm-mode class on body for .dm-mode CSS rules
  useEffect(() => {
    document.body.classList.add('dm-mode');
    if (combatActive) document.body.classList.add('combat-mode-active');
    else document.body.classList.remove('combat-mode-active');
    return () => {
      document.body.classList.remove('dm-mode');
      document.body.classList.remove('combat-mode-active');
    };
  }, [combatActive]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_settings_v2', JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_rules_2026_v1', JSON.stringify(houseRules2026));
    } catch {
      // ignore
    }
  }, [houseRules2026]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_fav_lists_v2', JSON.stringify(favoriteLists));
    } catch {
      // ignore
    }
  }, [favoriteLists]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_active_fav_list', activeFavList);
    } catch {
      // ignore
    }
  }, [activeFavList]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_fav_list_only', String(useActiveListOnly));
    } catch {
      // ignore
    }
  }, [useActiveListOnly]);

  useEffect(() => {
    try {
      localStorage.setItem('ose_dm_secret_rolls_v1', JSON.stringify(savedSecretRolls.slice(0, 50)));
    } catch {
      // ignore
    }
  }, [savedSecretRolls]);

  const addLog = (text: string, cls: LogEntry['cls'] = '') => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setLogs((prev) => [{ id: `${Date.now()}_${Math.random()}`, time: `${hh}:${mm}`, text, cls }, ...prev].slice(0, 180));
  };

  const revealSecretRoll = (entry: SavedSecretRoll, scope: 'player' | 'party') => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    const revealedAt = `${hh}:${mm}`;
    const payload = {
      id: entry.id,
      charName: entry.charName,
      title: entry.title,
      roll: entry.roll,
      target: entry.target,
      success: entry.success,
      breakdown: entry.breakdown,
      dice: entry.dice,
      time: entry.time,
      revealedAt,
      scope,
    };

    if (scope === 'party') {
      hostRef.current?.broadcast({ type: 'SECRET_ROLL_REVEAL', payload });
    } else {
      let targetPeerId = entry.peerId && playersRef.current[entry.peerId] ? entry.peerId : '';
      if (!targetPeerId) {
        const byName = Object.values(playersRef.current).find(
          (pl) => pl.name.trim().toLowerCase() === entry.charName.trim().toLowerCase()
        );
        if (byName) targetPeerId = byName.peerId;
      }
      if (!targetPeerId) {
        setDialog({
          title: 'JUGADOR NO CONECTADO',
          message: `${entry.charName} no está conectado en este momento. Puedes volver a intentarlo cuando se conecte o pulsar «Al grupo» para mostrarla a la mesa.`,
          mode: 'alert',
        });
        return;
      }
      hostRef.current?.sendTo(targetPeerId, { type: 'SECRET_ROLL_REVEAL', payload });
    }

    setSavedSecretRolls((prev) =>
      prev.map((r) => (r.id === entry.id ? { ...r, revealed: true, revealedAt } : r))
    );
    setRollBanner((prev) => (prev && prev.secretRollId === entry.id ? { ...prev, secretRollRevealed: true } : prev));
    addLog(
      `[TIRADA REVELADA · ${entry.charName}${scope === 'party' ? ' → GRUPO' : ''}] ${entry.title}: ${entry.breakdown} -> ${entry.success ? 'ÉXITO' : 'FALLO'} (tirada de las ${entry.time})`,
      'roll-msg'
    );
  };

  const broadcastNarrative = (nar: Omit<DiceNarrative, 'id'>, alsoShowLocal = true) => {
    const payload: DiceNarrative = { id: `nar_${Date.now()}_${Math.random()}`, ...nar };
    if (alsoShowLocal) {
      diceNarrativeRef.current = payload;
      setDiceNarrative(payload);
    }
    hostRef.current?.broadcast({ type: 'NARRATIVE_ROLL', payload });
  };

  const showTempTurnBanner = (side: 'pcs' | 'monsters', text: string) => {
    setTurnBanner({ side, text });
    window.setTimeout(() => setTurnBanner(null), 2200);
    hostRef.current?.broadcast({ type: 'TURN_BANNER', payload: { side, text } });
  };

  const showNextDramaticBanner = () => {
    if (dramaticTimerRef.current !== null) {
      window.clearTimeout(dramaticTimerRef.current);
      dramaticTimerRef.current = null;
    }
    const next = dramaticQueueRef.current.shift() || null;
    setDramaticBanner(next);
    if (next) {
      const ms = next.durationMs ?? (next.kind === 'victory' || next.kind === 'tpk' ? 3800 : 2500);
      dramaticTimerRef.current = window.setTimeout(() => {
        dramaticTimerRef.current = null;
        showNextDramaticBanner();
      }, ms + 60);
    }
  };

  const enqueueDramaticBanner = (banner: Omit<DramaticBannerData, 'id'>, broadcast = true) => {
    const full: DramaticBannerData = {
      id: `db_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ...banner,
    };
    dramaticQueueRef.current.push(full);
    if (dramaticTimerRef.current === null) {
      showNextDramaticBanner();
    }
    if (broadcast) {
      hostRef.current?.broadcast({ type: 'DRAMATIC_BANNER', payload: full });
    }
  };

  const clearSequencePlayback = () => {
    if (seqTimerRef.current) {
      window.clearTimeout(seqTimerRef.current);
      seqTimerRef.current = null;
    }
    seqQueueRef.current = null;
    setIsResolvingSequence(false);
  };

  const playNextSequenceStep = () => {
    if (seqTimerRef.current) {
      window.clearTimeout(seqTimerRef.current);
      seqTimerRef.current = null;
    }
    const q = seqQueueRef.current;
    if (!q) {
      setIsResolvingSequence(false);
      return;
    }
    if (q.index >= q.steps.length) {
      seqQueueRef.current = null;
      setIsResolvingSequence(false);
      diceNarrativeRef.current = null;
      setDiceNarrative(null);
      q.onDone();
      return;
    }
    const step = q.steps[q.index];
    q.index += 1;
    if (step.nextList) {
      setCombatants(step.nextList);
    }
    step.onPlay?.();
    addLog(step.logText, step.logCls);
    broadcastNarrative(step.narration, true);
  };

  // Helper to sync state to all connected players
  const syncStateToPlayers = (overrides?: {
    combatActive?: boolean;
    phase?: CombatPhase;
    roundNumber?: number;
    isFreeSurpriseRound?: boolean;
    roundIsSimultaneous?: boolean;
    combatants?: Combatant[];
    activeSide?: 'pcs' | 'monsters' | null;
    activeActorId?: string | null;
    gridCalibration?: GridCalibration;
    snippet?: CroppedSnippetView | null;
    groundItems?: GroundItem[];
    masterClock?: MasterClock;
    spawnBandActive?: boolean;
    playerHpVisibility?: 'self' | 'party';
  }) => {
    const host = hostRef.current;
    if (!host) return;
    const curPlayers = playersRef.current;
    const partyList = Object.values(curPlayers)
      .filter((p) => p.isConnected)
      .map((p) => ({ peerId: p.peerId, name: p.name }));
    const takenPregens = Object.values(curPlayers)
      .filter((p) => p.isConnected && !p.peerId.startsWith('bot_'))
      .map((p) => ({
        pregenId: p.pregenId || getPregenIdFromCharacter(p.savedSnapshot) || '',
        peerId: p.peerId,
        name: p.name,
      }))
      .filter((t) => Boolean(t.pregenId));

    // Never send full marked DM map image URLs over mobile WebRTC; players render from snippet only!
    const rawCal = overrides?.gridCalibration ?? gridCalRef.current;
    const lightGridCal: GridCalibration = {
      ...rawCal,
      url: '',
      playerUrl: undefined,
    };

    // Only push snippet image when explicitly overridden or changed (avoids saturating mobile WebRTC TURN on every move!)
    const nextSnippet = overrides?.snippet !== undefined ? overrides.snippet : snippetRef.current;
    const nextSnippetKey = nextSnippet?.dataUrl
      ? `${nextSnippet.cropOffsetX}:${nextSnippet.cropOffsetY}:${nextSnippet.cropWidth}x${nextSnippet.cropHeight}:${nextSnippet.dataUrl.length}:${nextSnippet.dataUrl.slice(-32)}`
      : '';
    if (overrides?.snippet !== undefined || nextSnippetKey !== lastBroadcastSnippetKeyRef.current) {
      lastBroadcastSnippetKeyRef.current = nextSnippetKey;
      host.broadcast({ type: 'SYNC_SNIPPET', payload: { snippet: nextSnippet } });
    }

    host.broadcast({
      type: 'SYNC_STATE',
      payload: {
        edition: editionRef.current,
        houseRules2026: houseRules2026Ref.current,
        combatActive: overrides?.combatActive ?? combatActive,
        phase: overrides?.phase ?? combatPhase,
        roundNumber: overrides?.roundNumber ?? roundNumber,
        isFreeSurpriseRound: overrides?.isFreeSurpriseRound ?? isFreeSurpriseRound,
        roundIsSimultaneous: overrides?.roundIsSimultaneous ?? roundIsSimultaneous,
        combatants: overrides?.combatants ?? combatantsRef.current,
        activeSide: overrides?.activeSide !== undefined ? overrides.activeSide : activeSide,
        activeActorId: overrides?.activeActorId !== undefined ? overrides.activeActorId : activeActorId,
        gridCalibration: lightGridCal,
        groundItems: overrides?.groundItems ?? groundItems,
        partyList,
        takenPregens,
        masterClock: overrides?.masterClock ?? masterClock,
        spawnBandActive: overrides?.spawnBandActive ?? spawnBandActive,
        playerHpVisibility: overrides?.playerHpVisibility ?? settingsRef.current.playerHpVisibility,
      },
    });
  };

  const buildSyncStateSnapshot = (overrides?: {
    combatActive?: boolean;
    phase?: CombatPhase;
    roundNumber?: number;
    isFreeSurpriseRound?: boolean;
    roundIsSimultaneous?: boolean;
    combatants?: Combatant[];
    activeSide?: 'pcs' | 'monsters' | null;
    activeActorId?: string | null;
    gridCalibration?: GridCalibration;
    groundItems?: GroundItem[];
    masterClock?: MasterClock;
    spawnBandActive?: boolean;
    playerHpVisibility?: 'self' | 'party';
  }) => {
    const curPlayers = playersRef.current;
    const partyList = Object.values(curPlayers)
      .filter((p) => p.isConnected)
      .map((p) => ({ peerId: p.peerId, name: p.name }));
    const takenPregens = Object.values(curPlayers)
      .filter((p) => p.isConnected && !p.peerId.startsWith('bot_'))
      .map((p) => ({
        pregenId: p.pregenId || getPregenIdFromCharacter(p.savedSnapshot) || '',
        peerId: p.peerId,
        name: p.name,
      }))
      .filter((t) => Boolean(t.pregenId));
    const rawCal = overrides?.gridCalibration ?? gridCalRef.current;
    const lightGridCal: GridCalibration = {
      ...rawCal,
      url: '',
      playerUrl: undefined,
    };
    return {
      edition: editionRef.current,
      houseRules2026: houseRules2026Ref.current,
      combatActive: overrides?.combatActive ?? combatActive,
      phase: overrides?.phase ?? combatPhase,
      roundNumber: overrides?.roundNumber ?? roundNumber,
      isFreeSurpriseRound: overrides?.isFreeSurpriseRound ?? isFreeSurpriseRound,
      roundIsSimultaneous: overrides?.roundIsSimultaneous ?? roundIsSimultaneous,
      combatants: overrides?.combatants ?? combatantsRef.current,
      activeSide: overrides?.activeSide !== undefined ? overrides.activeSide : activeSide,
      activeActorId: overrides?.activeActorId !== undefined ? overrides.activeActorId : activeActorId,
      gridCalibration: lightGridCal,
      groundItems: overrides?.groundItems ?? groundItems,
      partyList,
      takenPregens,
      masterClock: overrides?.masterClock ?? masterClock,
      spawnBandActive: overrides?.spawnBandActive ?? spawnBandActive,
      playerHpVisibility: overrides?.playerHpVisibility ?? settingsRef.current.playerHpVisibility,
    };
  };

  const publishAsyncNow = async (feedEntry?: { author: string; kind: 'system' | 'dm' | 'player' | 'roll'; text: string }) => {
    const cleanDm = normalizeTelegramUsername(dmTgUsernameRef.current);
    if (!activeSessionIsTgRef.current || !cleanDm || !tgSessionTokenRef.current) return;
    setAsyncSyncBusy(true);
    try {
      const ok = await publishAsyncTableSnapshot({
        dmUsername: cleanDm,
        sessionToken: tgSessionTokenRef.current,
        initData: telegramIdentity?.initData,
        chatId: normalizeTelegramChatId(tgChatIdRef.current) || undefined,
        syncState: buildSyncStateSnapshot(),
        snippet: (snippetRef.current as unknown as Record<string, unknown>) || null,
        feedEntry,
      });
      if (ok) {
        setAsyncSyncStatus(`Publicado ${new Date().toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })}`);
      }
    } finally {
      setAsyncSyncBusy(false);
    }
  };

  const pullAsyncInboxNow = async (silent = false) => {
    const cleanDm = normalizeTelegramUsername(dmTgUsernameRef.current);
    if (!activeSessionIsTgRef.current || !cleanDm || !tgSessionTokenRef.current) return;
    if (!silent) setAsyncSyncBusy(true);
    try {
      const inbox = await fetchAsyncInbox({
        dmUsername: cleanDm,
        sessionToken: tgSessionTokenRef.current,
        initData: telegramIdentity?.initData,
      });
      if (inbox.feed.length > 0) {
        setAsyncFeed(inbox.feed);
      }
      if (inbox.actions.length > 0 && dmMessageHandlerRef.current) {
        const processedIds: string[] = [];
        for (const action of inbox.actions) {
          dmMessageHandlerRef.current(action.peerId, action.envelope);
          processedIds.push(action.id);
        }
        await ackAsyncInbox({
          dmUsername: cleanDm,
          sessionToken: tgSessionTokenRef.current,
          initData: telegramIdentity?.initData,
          ids: processedIds,
        });
        addLog(`[ASÍNCRONO] ${processedIds.length} acción(es) recibida(s) desde el buzón de Telegram.`, 'sys-msg');
        setAsyncSyncStatus(`${processedIds.length} acción(es) sincronizada(s)`);
      } else if (!silent) {
        setAsyncSyncStatus('Buzón al día');
      }
    } finally {
      if (!silent) setAsyncSyncBusy(false);
    }
  };

  // Keep players synced automatically when core battle state changes
  useEffect(() => {
    if (!loggedIn) return;
    syncStateToPlayers();
    if (activeSessionIsTgRef.current && tgSessionTokenRef.current) {
      if (asyncPublishTimerRef.current !== null) {
        window.clearTimeout(asyncPublishTimerRef.current);
      }
      asyncPublishTimerRef.current = window.setTimeout(() => {
        asyncPublishTimerRef.current = null;
        void publishAsyncNow();
      }, 1200);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, edition, houseRules2026, combatActive, combatPhase, roundNumber, isFreeSurpriseRound, roundIsSimultaneous, activeSide, activeActorId, combatants, groundItems, gridCal, snippet, masterClock, spawnBandActive, players, settings.playerHpVisibility]);

  // Periodically check the async Telegram inbox while the DM console is open
  useEffect(() => {
    if (!loggedIn || !activeSessionIsTg) return;
    void pullAsyncInboxNow(true);
    const interval = window.setInterval(() => {
      void pullAsyncInboxNow(true);
    }, 15000);
    return () => window.clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, activeSessionIsTg]);

  // =========================================================================
  // P2P SESSION HOST INITIALIZATION
  // =========================================================================
  const startSession = async () => {
    setTgLoginError(null);
    let cleanRoom = roomInput.trim() || 'MESA-OSE-01';
    const isTgMode = connectionMode === 'telegram';
    if (isTgMode) {
      const cleanDm = normalizeTelegramUsername(dmTgUsername);
      if (!cleanDm) {
        setTgLoginError('Introduce tu @usuario de Telegram (solo letras, números y _, mínimo 3 caracteres).');
        return;
      }
      const reg = await syncTelegramDirectory(tgInvitedRef.current, tgInviteOnlyRef.current, cleanDm);
      if (!reg.ok && reg.error && reg.error.includes('clave de Árbitro')) {
        setTgLoginError(reg.error);
        return;
      }
      cleanRoom = buildTelegramRoomCode(cleanDm);
      setRoomInput(cleanRoom);
      setDmTgUsername(cleanDm);
      setActiveSessionIsTg(true);
      activeSessionIsTgRef.current = true;
      onUpdateManualTelegramUsername?.(cleanDm);
      setAsyncSyncStatus('Mesa asíncrona activa');
    } else {
      setActiveSessionIsTg(false);
      activeSessionIsTgRef.current = false;
    }

    if (hostRef.current) {
      hostRef.current.destroy();
      hostRef.current = null;
    }

    const host = new OSEP2PHost(cleanRoom, {
      onReady: () => {
        setLoggedIn(true);
        const label = isTgMode ? `Telegram @${normalizeTelegramUsername(dmTgUsername)} (asíncrono)` : `Sala "${cleanRoom}"`;
        addLog(`[P2P] ${label} iniciada por ${dmName || 'Árbitro'}.`, 'sys-msg');
      },
      onStatusChange: (_status, detail) => {
        const count = Object.values(playersRef.current).filter((p) => p.isConnected).length;
        setP2pStatusText(`${count} Jugadores en línea${detail ? ` · ${detail}` : ''}`);
      },
      onPlayerConnect: (peerId) => {
        addLog(`[CONEXIÓN] Jugador conectado (${peerId.slice(0, 10)}...).`, 'sys-msg');
      },
      onPlayerDisconnect: (peerId) => {
        const disc = playersRef.current[peerId];
        setPlayers((prev) => {
          if (!(peerId in prev)) return prev;
          const next = { ...prev };
          delete next[peerId];
          return next;
        });
        setPlayerDecls((prev) => {
          if (!(peerId in prev)) return prev;
          const next = { ...prev };
          delete next[peerId];
          return next;
        });
        setCombatants((prev) => prev.filter((c) => !c.isPc || c.peerId !== peerId));
        if (disc) {
          addLog(`[DESCONEXIÓN] ${disc.name} se ha desconectado.`, 'alert-msg');
          if (combatActiveRef.current) {
            const reason = `${disc.name} se ha desconectado durante la partida.`;
            setPausedText(reason);
            hostRef.current?.broadcast({ type: 'SESSION_PAUSE', payload: { reason } });
          }
        }
      },
      onMessage: (peerId, env) => {
        dmMessageHandlerRef.current?.(peerId, env);
      },
    });
    hostRef.current = host;

    dmMessageHandlerRef.current = (peerId: string, env: any) => {
        const p = env.payload || {};
        switch (env.type) {
          case 'PLAYER_REGISTER':
          case 'PLAYER_UPDATE': {
            const snap = p.charSnapshot;
            const comp = p.computed;
            if (!snap || !comp) return;
            const incomingPregenId = getPregenIdFromCharacter(snap);
            const clientPersistentId = (p.clientPersistentId as string) || '';
            const incomingTgUsername = normalizeTelegramUsername(p.telegramUsername);
            const incomingTgUserId =
              typeof p.telegramUserId === 'number' && Number.isSafeInteger(p.telegramUserId) && p.telegramUserId > 0
                ? p.telegramUserId
                : undefined;
            const incomingTgFirstName =
              typeof p.telegramFirstName === 'string' ? p.telegramFirstName.trim().slice(0, 60) : undefined;
            const incomingTgPhotoUrl =
              typeof p.telegramPhotoUrl === 'string' && p.telegramPhotoUrl.startsWith('https://')
                ? p.telegramPhotoUrl
                : undefined;
            const incomingTgInitData = typeof p.telegramInitData === 'string' ? p.telegramInitData : '';
            const incomingName = typeof snap.name === 'string' ? snap.name.trim() : '';
            const isGenericName = !incomingName || incomingName.toLowerCase() === 'aventurero';

            // Enforce Telegram invite-only allowlist if enabled by the DM
            if (activeSessionIsTgRef.current && tgInviteOnlyRef.current && env.type === 'PLAYER_REGISTER') {
              const allowed = incomingTgUsername && tgInvitedRef.current.includes(incomingTgUsername);
              if (!allowed) {
                hostRef.current?.sendTo(peerId, {
                  type: 'TG_INVITE_REJECT',
                  payload: {
                    dmUsername: dmTgUsernameRef.current,
                    playerUsername: incomingTgUsername,
                    message: incomingTgUsername
                      ? `Tu usuario @${incomingTgUsername} no está en la lista de invitados de @${dmTgUsernameRef.current}. Pide al Árbitro que te añada.`
                      : `Esta mesa de @${dmTgUsernameRef.current} requiere un @usuario de Telegram invitado.`,
                  },
                });
                addLog(
                  `[TELEGRAM] Acceso denegado a ${incomingTgUsername ? `@${incomingTgUsername}` : 'usuario sin @alias'} (no está invitado).`,
                  'alert-msg'
                );
                return;
              }
            }

            // Check if this is an existing player reconnecting on a fresh socket
            const existingEntry = Object.values(playersRef.current).find((pl) => {
              if (pl.peerId === peerId) return true;
              if (clientPersistentId && pl.clientPersistentId && pl.clientPersistentId === clientPersistentId) return true;
              if (incomingTgUsername && pl.telegramUsername && pl.telegramUsername === incomingTgUsername) return true;
              // Allow name-based reattach only when the old record is offline or lacks a conflicting device id
              if (
                !isGenericName &&
                pl.name === incomingName &&
                (!pl.isConnected || !pl.clientPersistentId || !clientPersistentId)
              ) {
                return true;
              }
              return false;
            });

            if (existingEntry && existingEntry.peerId !== peerId) {
              const oldPeer = existingEntry.peerId;
              setPlayers((prev) => {
                const next = { ...prev };
                delete next[oldPeer];
                return next;
              });
              if (playerDeclsRef.current[oldPeer]) {
                const oldDecl = playerDeclsRef.current[oldPeer];
                setPlayerDecls((prev) => {
                  const copy = { ...prev };
                  copy[peerId] = oldDecl;
                  delete copy[oldPeer];
                  return copy;
                });
              }
            } else if (!existingEntry && incomingPregenId) {
              // Real duplicate conflict check against any other connected player
              const conflict = Object.values(playersRef.current).find(
                (pl) =>
                  pl.isConnected &&
                  !pl.peerId.startsWith('bot_') &&
                  pl.peerId !== peerId &&
                  (pl.pregenId || getPregenIdFromCharacter(pl.savedSnapshot)) === incomingPregenId
              );
              if (conflict) {
                const takenIds = Array.from(
                  new Set(
                    Object.values(playersRef.current)
                      .filter((pl) => pl.isConnected && !pl.peerId.startsWith('bot_'))
                      .map((pl) => pl.pregenId || getPregenIdFromCharacter(pl.savedSnapshot) || '')
                      .filter(Boolean)
                      .concat(incomingPregenId)
                  )
                );
                hostRef.current?.sendTo(peerId, {
                  type: 'PREGEN_TAKEN_REJECT',
                  payload: {
                    pregenId: incomingPregenId,
                    charName: snap.name || conflict.name || 'este personaje',
                    takenPregenIds: takenIds,
                    roomCode: roomInputRef.current,
                  },
                });
                addLog(
                  `[DUPLICADO] Otro jugador intentó sincronizar con "${snap.name || incomingPregenId}", pero ya está ocupado por un compañero.`,
                  'alert-msg'
                );
                return;
              }
            }
            const snapEq = Array.isArray(snap.equipment) ? snap.equipment : [];
            const sanLights = sanitizeLightState({
              equipment: snapEq,
              torchActive: snap.torchActive,
              torchTurns: snap.torchTurns,
              lanternActive: snap.lanternActive,
              lanternTurns: snap.lanternTurns,
            });
            const normalizedSnap: CharacterState = {
              ...snap,
              equipment: snapEq,
              torchActive: sanLights.torchActive,
              torchTurns: sanLights.torchTurns,
              lanternActive: sanLights.lanternActive,
              lanternTurns: sanLights.lanternTurns,
            };
            const nextPlayer: ConnectedPlayer = {
              peerId,
              clientPersistentId: clientPersistentId || undefined,
              name: normalizedSnap.name || 'Aventurero',
              charClass: normalizedSnap.charClass,
              race: normalizedSnap.race,
              edition: normalizedSnap.edition,
              level: normalizedSnap.level || 1,
              hp: normalizedSnap.hp ?? 1,
              maxHp: normalizedSnap.maxHp ?? 1,
              acAsc: comp.acAsc ?? 10,
              acDesc: comp.acDesc ?? 9,
              acDisplay: settings.acSystem === 'asc' ? (comp.acAsc ?? 10) : (comp.acDesc ?? 9),
              acSystem: normalizedSnap.acSystem || 'asc',
              ba: comp.ba ?? 0,
              saves: comp.saves || 'M12 V13 P14 A15 H16',
              speedFeet: comp.speedFeet || 40,
              explorationSpeedFeet: comp.explorationSpeedFeet ?? (comp.speedFeet || 40) * 3,
              shieldBonus: comp.shieldBonus || 0,
              fatigue: normalizedSnap.fatigue || 0,
              weightMo: comp.weightMo || 0,
              isConnected: true,
              torchActive: sanLights.torchActive,
              torchTurns: sanLights.torchTurns,
              lanternActive: sanLights.lanternActive,
              lanternTurns: sanLights.lanternTurns,
              inventory: snapEq.map((eq: any) => ({ n: eq.name, w: eq.weight, equipped: eq.equipped })),
              spells: normalizedSnap.spells || [],
              effects: normalizedSnap.activeEffects || [],
              initDexMod: comp.initDexMod || 0,
              isRetainer: Boolean(normalizedSnap.isRetainer),
              savedSnapshot: normalizedSnap,
              portraitUrl: normalizedSnap.portraitUrl || undefined,
              pregenId: incomingPregenId || undefined,
              telegramUsername: incomingTgUsername || existingEntry?.telegramUsername || undefined,
              telegramUserId: incomingTgUserId ?? existingEntry?.telegramUserId,
              telegramVerified: existingEntry?.telegramVerified || false,
              telegramFirstName: incomingTgFirstName || existingEntry?.telegramFirstName,
              telegramPhotoUrl: incomingTgPhotoUrl || existingEntry?.telegramPhotoUrl,
            };
            setPlayers((prev) => ({ ...prev, [peerId]: nextPlayer }));

            // Silently verify player's Telegram initData against backend if bot token is configured
            if (incomingTgInitData && telegramConfig?.botConfigured) {
              void verifyTelegramInitDataRemote(incomingTgInitData).then((ver) => {
                if (!ver.verified || !ver.user) return;
                setPlayers((prev) => {
                  const cur = prev[peerId];
                  if (!cur) return prev;
                  return {
                    ...prev,
                    [peerId]: {
                      ...cur,
                      telegramUsername: ver.user!.username || cur.telegramUsername,
                      telegramUserId: ver.user!.id,
                      telegramVerified: true,
                      telegramFirstName: ver.user!.firstName,
                      telegramPhotoUrl: ver.user!.photoUrl || cur.telegramPhotoUrl,
                    },
                  };
                });
              });
            }

            // Sync or spawn player combatant token using canonical acAsc!
            const useDeathsDoor = Boolean(houseRules2026Ref.current.deathsDoor);
            setCombatants((prev) => {
              const idx = prev.findIndex(
                (c) =>
                  c.isPc &&
                  (c.peerId === peerId ||
                    c.id === `pc_${peerId}` ||
                    (existingEntry && c.peerId === existingEntry.peerId) ||
                    (!isGenericName && existingEntry && c.name === incomingName))
              );
              if (idx >= 0) {
                const copy = [...prev];
                const old = copy[idx];
                copy[idx] = {
                  ...old,
                  id: `pc_${peerId}`,
                  peerId,
                  name: nextPlayer.name,
                  hp: nextPlayer.hp,
                  maxHp: nextPlayer.maxHp,
                  ac: nextPlayer.acAsc, // ALWAYS canonical ascending AC
                  thac0Bonus: nextPlayer.ba,
                  speedFeet: nextPlayer.speedFeet,
                  explorationSpeedFeet: nextPlayer.explorationSpeedFeet,
                  movementTotal: nextPlayer.speedFeet,
                  shieldBonus: nextPlayer.shieldBonus,
                  spells: (nextPlayer.spells || []).map((s) => s.displayName),
                  effects: nextPlayer.effects,
                  isDead: useDeathsDoor ? nextPlayer.hp <= -10 : nextPlayer.hp <= 0,
                  isAtDeathsDoor: useDeathsDoor ? nextPlayer.hp <= 0 && nextPlayer.hp > -10 : false,
                  isStabilized: nextPlayer.hp > 0 ? false : old.isStabilized,
                  fullStats: { ts: nextPlayer.saves },
                  portraitUrl: nextPlayer.portraitUrl,
                };
                return copy;
              }
              const pos = gridCalRef.current.partySpawn
                ? findSpawnCellNear(prev, gridCalRef.current.partySpawn, gridCalRef.current)
                : getFreeCellPos(prev, 1, 1 + prev.filter((c) => c.isPc).length, gridCalRef.current);
              const pcToken: Combatant = {
                id: `pc_${peerId}`,
                peerId,
                name: nextPlayer.name,
                isPc: true,
                isRetainer: nextPlayer.isRetainer,
                isRevealed: true,
                hp: nextPlayer.hp,
                maxHp: nextPlayer.maxHp,
                ac: nextPlayer.acAsc,
                thac0Bonus: nextPlayer.ba,
                morale: 12,
                attacks: [],
                selectedAttackIdx: 0,
                spells: (nextPlayer.spells || []).map((s) => s.displayName),
                speedFeet: nextPlayer.speedFeet,
                explorationSpeedFeet: nextPlayer.explorationSpeedFeet,
                movementTotal: nextPlayer.speedFeet,
                movementRemaining: nextPlayer.speedFeet,
                movementSpentThisRound: 0,
                x: pos.x,
                y: pos.y,
                roundStartX: pos.x,
                roundStartY: pos.y,
                zone: 0,
                dist: 'Cuerpo a cuerpo',
                hasActed: false,
                movedThisTurn: false,
                movementRevealed: true,
                damageTakenThisRound: 0,
                saveFailedThisRound: false,
                plannedAction: null,
                isLeader: false,
                isFleeing: false,
                isDead: useDeathsDoor ? nextPlayer.hp <= -10 : nextPlayer.hp <= 0,
                isAtDeathsDoor: useDeathsDoor ? nextPlayer.hp <= 0 && nextPlayer.hp > -10 : false,
                isAsleep: false,
                isParalyzed: false,
                isPetrified: false,
                coverLevel: 'none',
                shieldBonus: nextPlayer.shieldBonus,
                autoRetreatBonus: false,
                lootItems: [],
                effects: nextPlayer.effects,
                fullStats: { ts: nextPlayer.saves },
                portraitUrl: nextPlayer.portraitUrl,
              };
              return [...prev, pcToken];
            });

            if (env.type === 'PLAYER_REGISTER') {
              hostRef.current?.sendTo(peerId, {
                type: 'SYNC_SNIPPET',
                payload: { snippet: snippetRef.current?.dataUrl ? snippetRef.current : null },
              });
              if (
                combatActiveRef.current &&
                combatPhaseRef.current === 'declaration' &&
                !playerDeclsRef.current[peerId] &&
                nextPlayer.hp > 0
              ) {
                hostRef.current?.sendTo(peerId, {
                  type: 'OPEN_DECLARATION_MODAL',
                  payload: { round: roundNumberRef.current },
                });
              }
              addLog(`[PJ CONECTADO] ${nextPlayer.name} (${OSE.gCombat(nextPlayer.charClass, nextPlayer.level, editionRef.current).b >= 0 ? '+' : ''}${nextPlayer.ba}, CA ${nextPlayer.acAsc}).`, 'sys-msg');
            }
            break;
          }

          case 'PLAYER_ROLL': {
            const nar: DiceNarrative & { charName: string } = {
              id: p.id || `pr_${Date.now()}`,
              title: p.title || 'TIRADA DE PJ',
              breakdown: p.breakdown || '',
              finalResult: p.finalResult || '',
              statusType: p.statusType || 'neutral',
              dice: p.dice || [],
              charName: p.charName || playersRef.current[peerId]?.name || 'PJ',
            };
            setRollBanner(nar);
            addLog(`[TIRADA PJ · ${nar.charName}] ${nar.title}: ${nar.finalResult} (${nar.breakdown})`, 'roll-msg');
            break;
          }

          case 'PLAYER_BLIND_ROLL': {
            const pName = p.charName || playersRef.current[peerId]?.name || 'PJ';
            const ok = Boolean(p.success);
            const now = new Date();
            const hh = String(now.getHours()).padStart(2, '0');
            const mm = String(now.getMinutes()).padStart(2, '0');
            const rollId = p.id || `pb_${Date.now()}`;
            const breakdown = p.breakdown || `${p.roll} vs ${p.target}`;
            const savedEntry: SavedSecretRoll = {
              id: rollId,
              peerId,
              charName: pName,
              title: p.title || 'TIRADA SECRETA',
              roll: Number(p.roll) || 0,
              target: Number(p.target) || 0,
              success: ok,
              breakdown,
              dice: Array.isArray(p.dice) ? p.dice : [],
              time: `${hh}:${mm}`,
              timestamp: Date.now(),
              revealed: false,
            };
            setSavedSecretRolls((prev) => [savedEntry, ...prev.filter((r) => r.id !== savedEntry.id)].slice(0, 50));
            const nar: DiceNarrative & { charName: string; secretRollId: string; secretRollPeerId: string; secretRollRevealed: boolean } = {
              id: rollId,
              title: `SECRETA · ${savedEntry.title}`,
              breakdown,
              finalResult: ok ? '¡ÉXITO! (SOLO ÁRBITRO)' : 'FALLO (SOLO ÁRBITRO)',
              statusType: ok ? 'success' : 'failure',
              dice: savedEntry.dice,
              isSecret: true,
              charName: pName,
              secretRollId: savedEntry.id,
              secretRollPeerId: peerId,
              secretRollRevealed: false,
            };
            setRollBanner(nar);
            addLog(`[TIRADA SECRETA · ${pName}] ${savedEntry.title}: ${breakdown} -> ${ok ? 'ÉXITO' : 'FALLO'}`, 'roll-msg');
            break;
          }

          case 'COMBAT_DECLARATION': {
            if (combatPhaseRef.current !== 'declaration') return;
            const decl = p.declaration as CombatDeclaration;
            if (!decl) return;
            const pcDead = combatantsRef.current.find((c) => c.isPc && (c.peerId === peerId || (decl.charName && c.name === decl.charName)) && c.isDead);
            if (pcDead) return;
            setPlayerDecls((prev) => ({ ...prev, [peerId]: decl }));
            setCombatants((prev) =>
              prev.map((c) => {
                if (c.peerId !== peerId && (!decl.charName || !c.isPc || c.name !== decl.charName)) return c;
                const isNoMoveAction = decl.type === 'spell' || decl.type === 'turn_undead';
                const isAutoLocked = decl.type === 'turn_undead';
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
                  isFleeing: decl.type === 'flee' ? true : false,
                  autoRetreatBonus: decl.type === 'retreat' || decl.type === 'flee',
                  hasActed: isAutoLocked,
                  plannedAction:
                    decl.type === 'retreat'
                      ? { type: 'retreat' }
                      : decl.type === 'flee'
                        ? { type: 'flee' }
                        : decl.type === 'spell' && decl.spellName
                          ? {
                              type: 'spell',
                              spellName: decl.spellName,
                              effectKind: inferSpellEffectKind(decl.spellName),
                              targetId: decl.targetId || null,
                              targetName: decl.targetName,
                              targetLockedAt: decl.targetId ? Date.now() : undefined,
                            }
                          : decl.type === 'turn_undead'
                            ? {
                                type: 'turn_undead',
                                clericLevel: decl.clericLevel || 1,
                                turnTable: decl.turnTable,
                              }
                            : null,
                };
              })
            );
            const pName = playersRef.current[peerId]?.name || decl.charName || 'PJ';
            const declActor = combatantsRef.current.find(
              (c) => c.peerId === peerId || (decl.charName && c.isPc && c.name === decl.charName)
            );
            const fleeExpFt = declActor
              ? getCombatantExplorationSpeed(declActor)
              : (playersRef.current[peerId]?.explorationSpeedFeet ?? (playersRef.current[peerId]?.speedFeet || 40) * 3);
            const label =
              decl.type === 'spell'
                ? `Conjuro (${decl.spellName || '?'}${decl.targetName ? ` → ${decl.targetName}` : ''}) [Sin movimiento]`
                : decl.type === 'retreat'
                  ? 'Retirada defensiva (1/2 mov combate, sin ataque)'
                  : decl.type === 'flee'
                    ? `Huida (vel. exploración ${fleeExpFt}’, enemigos +2 sin escudo)`
                    : decl.type === 'turn_undead'
                      ? 'Expulsar Muertos [Auto, sin movimiento]'
                      : 'Combate normal';
            addLog(`[DECLARACIÓN] ${pName}: ${label}.`, 'sys-msg');
            if (decl.type === 'spell') {
              hostRef.current?.broadcast({
                type: 'DM_BROADCAST',
                payload: { title: 'PREPARANDO CONJURO', message: `${pName} se concentra para lanzar «${decl.spellName || 'Magia'}».` },
              });
            }
            break;
          }

          case 'TACTICAL_MOVE': {
            const nx = Number(p.x);
            const ny = Number(p.y);
            if (isNaN(nx) || isNaN(ny)) return;
            const outOfCombat = !combatActiveRef.current || combatPhaseRef.current === 'idle';
            if (!outOfCombat && combatPhaseRef.current !== 'side1_input' && combatPhaseRef.current !== 'side2_input') return;
            setCombatants((prev) => {
              const mover = prev.find((c) => c.peerId === peerId || (p.charName && c.isPc && c.name === p.charName));
              if (!mover || mover.isDead || mover.hasFled || mover.hp <= 0) return prev;
              const fromKey = getTokenFootprintKey(mover.x, mover.y, mover.gridSize, gridCalRef.current);
              const toKey = getTokenFootprintKey(nx, ny, mover.gridSize, gridCalRef.current);
              if (fromKey === toKey && gridCalRef.current.snapToGrid) return prev;

              if (outOfCombat) {
                const reachOut = isGridMoveReachable({
                  fromX: mover.x,
                  fromY: mover.y,
                  toX: nx,
                  toY: ny,
                  gridSize: mover.gridSize,
                  maxCells: 200,
                  combatants: prev,
                  moverId: mover.id,
                  cal: gridCalRef.current,
                  moverIsAlly: Boolean(mover.isPc || mover.isNpcAlly),
                });
                if (!reachOut.ok) {
                  const reasonMsg =
                    reachOut.blockedReason === 'occupied'
                      ? `[CASILLA OCUPADA] ${mover.name} no puede solaparse con otro token.`
                      : reachOut.blockedReason === 'bounds'
                        ? `[LÍMITE DEL MAPA] ${mover.name} no puede salirse del tablero.`
                        : `[OBSTÁCULO] ${mover.name} no puede atravesar una pared o zona intransitable.`;
                  addLog(reasonMsg, 'alert-msg');
                  return prev;
                }
                return prev.map((c) => {
                  if (c.id !== mover.id && c.peerId !== peerId && (!p.charName || !c.isPc || c.name !== p.charName)) return c;
                  return {
                    ...c,
                    x: nx,
                    y: ny,
                    roundStartX: nx,
                    roundStartY: ny,
                    movementSpentThisRound: 0,
                    movedThisTurn: false,
                    autoRetreatBonus: false,
                  };
                });
              }

              const declType = playerDeclsRef.current[peerId]?.type;
              if (
                mover.hasActed ||
                mover.plannedAction?.type === 'spell' ||
                mover.plannedAction?.type === 'turn_undead' ||
                declType === 'spell' ||
                declType === 'turn_undead'
              ) {
                addLog(`[SIN MOVIMIENTO] ${mover.name} eligió conjuro/expulsar y no puede moverse en este asalto.`, 'alert-msg');
                return prev;
              }

              const cal = gridCalRef.current;
              const scaleFt = Math.max(1, cal.scaleFeet || 10);
              const startX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
              const startY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
              const allowedMov = Math.max(0, mover.movementRemaining + mover.movementSpentThisRound);
              let maxCells = Math.floor(allowedMov / scaleFt);
              if (mover.plannedAction?.type === 'retreat' && allowedMov > 0 && maxCells === 0 && mover.movementTotal >= scaleFt) {
                maxCells = 1;
              }

              const reachIn = isGridMoveReachable({
                fromX: startX,
                fromY: startY,
                toX: nx,
                toY: ny,
                gridSize: mover.gridSize,
                maxCells,
                combatants: prev,
                moverId: mover.id,
                cal,
                moverIsAlly: Boolean(mover.isPc || mover.isNpcAlly),
              });
              if (!reachIn.ok) {
                const msg =
                  reachIn.blockedReason === 'occupied'
                    ? `[CASILLA OCUPADA] ${mover.name} no puede solaparse con otro token.`
                    : reachIn.blockedReason === 'bounds'
                      ? `[LÍMITE DEL MAPA] ${mover.name} no puede salirse del mapa.`
                      : reachIn.blockedReason === 'wall'
                        ? `[OBSTÁCULO] ${mover.name} no puede atravesar una pared o zona intransitable.`
                        : `[MOVIMIENTO BLOQUEADO] ${mover.name} excedió su rango máximo (${allowedMov}’).`;
                addLog(msg, 'alert-msg');
                return prev;
              }

              const distFromStart = Math.min(allowedMov, reachIn.distCells * scaleFt);
              return prev.map((c) => {
                if (c.id !== mover.id && c.peerId !== peerId && (!p.charName || !c.isPc || c.name !== p.charName)) return c;
                const nextRem = Math.max(0, allowedMov - distFromStart);
                const nextSpent = distFromStart;
                const enemies = prev.filter((o) => o.id !== c.id && o.isPc !== c.isPc && (o.isPc || Boolean(o.isRevealed)) && !o.isDead && o.hp > 0);
                const nearEnemy = enemies.some((o) => getChebyshevFeet({ x: nx, y: ny, gridSize: c.gridSize }, o, cal) <= scaleFt * 1.5);
                const autoRet =
                  declType === 'flee' ||
                  c.isFleeing ||
                  (declType !== 'retreat' && nextSpent > c.movementTotal / 2 && !nearEnemy);
                return {
                  ...c,
                  x: nx,
                  y: ny,
                  movementRemaining: nextRem,
                  movementSpentThisRound: nextSpent,
                  movedThisTurn: distFromStart > 0,
                  autoRetreatBonus: autoRet,
                };
              });
            });
            break;
          }

          case 'TACTICAL_TARGET_PREVIEW': {
            if (combatPhaseRef.current !== 'side1_input' && combatPhaseRef.current !== 'side2_input') return;
            const rawAction = (p.action as PlannedAction | null) || null;
            const previewAction = rawAction?.targetId && !rawAction.targetLockedAt
              ? { ...rawAction, targetLockedAt: Date.now() }
              : rawAction;
            setCombatants((prev) =>
              prev.map((c) => {
                if (c.hasActed || c.isDead || c.hp <= 0) return c;
                if (c.peerId !== peerId && (!p.charName || !c.isPc || c.name !== p.charName)) return c;
                return { ...c, plannedAction: previewAction };
              })
            );
            break;
          }

          case 'TACTICAL_END_TURN': {
            if (combatPhaseRef.current !== 'side1_input' && combatPhaseRef.current !== 'side2_input') return;
            const rawAction = (p.action as PlannedAction | null) || null;
            const action = rawAction?.targetId && !rawAction.targetLockedAt
              ? { ...rawAction, targetLockedAt: Date.now() }
              : rawAction;
            const pName = playersRef.current[peerId]?.name || p.charName || 'PJ';
            setCombatants((prev) => {
              const enemies = prev.filter((o) => !o.isPc && !o.isNpcAlly && Boolean(o.isRevealed) && !o.isDead && !o.hasFled && o.hp > 0);
              return prev.map((c) => {
                if (c.peerId !== peerId && (!p.charName || !c.isPc || c.name !== p.charName)) return c;
                let nextX = c.x;
                let nextY = c.y;
                let nextSpent = c.movementSpentThisRound;
                let nextRem = c.movementRemaining;
                let moved = c.movedThisTurn;
                if (action?.type === 'flee' && c.movementSpentThisRound === 0 && c.movementRemaining > 0) {
                  const step = findEscapeStepOnMap(c, prev, enemies, c.movementRemaining, gridCalRef.current);
                  if (step) {
                    nextX = step.x;
                    nextY = step.y;
                    nextSpent = step.distFeet;
                    nextRem = Math.max(0, c.movementRemaining - step.distFeet);
                    moved = true;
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
            });
            addLog(`[TURNO PJ] ${pName} confirmó su acción${action?.targetName ? ` contra ${action.targetName}` : ''}.`, 'sys-msg');
            break;
          }

          case 'SAVE_RESULT': {
            const cur = pendingSavePromptRef.current;
            if (!cur || String(p.promptId || '') !== cur.promptId) break;
            const cid = String(p.combatantId || '');
            const passed = Boolean(p.passed);
            const roll = Number(p.roll) || 0;
            const total = Number(p.total) || roll;
            const nextTargets: SavePromptTargetEntry[] = cur.targets.map((t) =>
              t.combatantId === cid || (t.peerId && t.peerId === peerId)
                ? { ...t, status: passed ? 'passed' : 'failed', roll, total }
                : t
            );
            const updated: PendingSavePromptState = { ...cur, targets: nextTargets };
            pendingSavePromptRef.current = updated;
            setPendingSavePrompt(updated);
            const entry = nextTargets.find((t) => t.combatantId === cid || (t.peerId && t.peerId === peerId));
            addLog(
              `[SALVACIÓN · ${entry?.name || 'PJ'}] 1d20 (${roll}) → ${total} vs ${entry?.saveTarget || '?'}+: ${passed ? 'SALVADO' : 'FALLO'}.`,
              'roll-msg'
            );
            if (nextTargets.every((t) => t.status !== 'pending')) {
              window.setTimeout(() => finalizePendingSavePrompt(updated), 80);
            }
            break;
          }

          case 'PICKUP_GROUND_ITEM': {
            const itemId = p.itemId;
            const found = groundItemsRef.current.find((it) => it.id === itemId);
            if (!found) break;
            const pcTok = combatantsRef.current.find((c) => c.isPc && c.peerId === peerId);
            if (pcTok) {
              if (pcTok.isDead || pcTok.hasFled || pcTok.hp <= 0) break;
              const feet = getChebyshevFeet(pcTok, { x: found.x, y: found.y, gridSize: 1 }, gridCalRef.current);
              const lootRange = Math.max(5, gridCalRef.current.scaleFeet || 10);
              if (feet > lootRange) {
                addLog(`[DEMASIADO LEJOS] ${pcTok.name} está a ${feet}’ de ${found.name} (máx ${lootRange}’ cuerpo a cuerpo).`, 'alert-msg');
                break;
              }
            }
            giveItemToPlayer(peerId, found.name, found.weight);
            const pName = playersRef.current[peerId]?.name || 'PJ';
            addLog(`[BOTÍN] ${pName} recogió del suelo: ${found.name}.${combatActiveRef.current ? ' (Consume su turno)' : ''}`, 'sys-msg');
            setGroundItems((prev) => prev.filter((it) => it.id !== itemId));
            if (combatActiveRef.current) {
              setCombatants((prev) =>
                prev.map((c) =>
                  c.peerId === peerId
                    ? {
                        ...c,
                        hasActed: true,
                        plannedAction: {
                          type: 'melee',
                          weaponName: 'Recoger objeto',
                          count: 1,
                          dmgFormula: '0',
                          ba: 0,
                        } as any,
                      }
                    : c
                )
              );
            }
            break;
          }

          case 'TRANSFER_ITEM': {
            const targetId = p.targetPeerId;
            if (!targetId || !playersRef.current[targetId]) return;
            const senderName = playersRef.current[peerId]?.name || 'PJ';
            const receiverName = playersRef.current[targetId].name;
            const coinType = (p.coinType as string) || 'mo';
            if (p.amountCoins) {
              giveCoinsToPlayer(targetId, Number(p.amountCoins), coinType as 'mo' | 'mp' | 'me' | 'ml' | 'mc');
              addLog(`[INTERCAMBIO] ${senderName} entregó ${p.amountCoins} ${coinType} a ${receiverName}.`, 'sys-msg');
            } else if (p.itemName) {
              giveItemToPlayer(targetId, String(p.itemName), Number(p.weight) || 0);
              addLog(`[INTERCAMBIO] ${senderName} entregó "${p.itemName}" a ${receiverName}.`, 'sys-msg');
            }
            break;
          }

          case 'PLAYER_LOOT_CORPSE': {
            const corpseId = String(p.corpseId || '');
            const tag = String(p.itemName || '');
            if (!corpseId || tag === 'NONE') break;
            const corpse = combatantsRef.current.find((c) => c.id === corpseId);
            if (!corpse || corpse.isPc || corpse.isFleeing || corpse.hasFled || !corpse.isDead || corpse.lootItems.length === 0) break;
            const pcTok = combatantsRef.current.find((c) => c.isPc && c.peerId === peerId);
            if (pcTok) {
              if (pcTok.isDead || pcTok.hasFled || pcTok.hp <= 0) break;
              const feet = getChebyshevFeet(pcTok, corpse, gridCalRef.current);
              const lootRange = Math.max(5, gridCalRef.current.scaleFeet || 10);
              if (feet > lootRange) {
                addLog(`[DEMASIADO LEJOS] ${pcTok.name} está a ${feet}’ de ${corpse.name} (máx ${lootRange}’ cuerpo a cuerpo para saquear).`, 'alert-msg');
                break;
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
                  : [tag];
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

            if (taken.length > 0) {
              taken.forEach((it) => {
                giveItemToPlayer(peerId, it.name, it.weight);
              });
              const pName = playersRef.current[peerId]?.name || 'PJ';
              setCombatants((prev) =>
                prev.map((c) => {
                  if (c.id === corpseId) {
                    return { ...c, lootItems: remaining };
                  }
                  if (combatActiveRef.current && c.peerId === peerId) {
                    return {
                      ...c,
                      hasActed: true,
                      plannedAction: {
                        type: 'melee',
                        weaponName: `Saquear a ${corpse.name}`,
                        count: 1,
                        dmgFormula: '0',
                        ba: 0,
                      } as any,
                    };
                  }
                  return c;
                })
              );
              addLog(`[SAQUEO] ${pName} saqueó a ${corpse.name}: ${taken.map((t) => t.name).join(', ')}.${combatActiveRef.current ? ' (Consume su turno de combate)' : ''}`, 'sys-msg');
            }
            break;
          }

          case 'PLAYER_DROP_ITEM': {
            const pName = playersRef.current[peerId]?.name || 'PJ';
            const pcTok = combatantsRef.current.find((c) => c.isPc && c.peerId === peerId);
            const dropName = String(p.name || 'Objeto');
            const dropWeight = Number(p.weight) || 0;
            setGroundItems((prev) => [
              ...prev,
              {
                id: `drop_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: dropName,
                weight: dropWeight,
                charName: pName,
                x: pcTok?.x ?? 120,
                y: pcTok?.y ?? 120,
                zone: 0,
                originPeerId: peerId,
                reachablePeerIds: [],
              },
            ]);
            addLog(`[SUELO] ${pName} soltó "${dropName}" (${dropWeight} mo).`, 'sys-msg');
            break;
          }

          case 'PLAYER_CANCEL_TURN': {
            const pName = playersRef.current[peerId]?.name || 'PJ';
            const decl = playerDeclsRef.current[peerId];
            setCombatants((prev) =>
              prev.map((c) => {
                if (c.peerId !== peerId) return c;
                if (decl?.type === 'spell' && decl.spellName) {
                  return {
                    ...c,
                    hasActed: false,
                    movementRemaining: 0,
                    plannedAction: {
                      type: 'spell',
                      spellName: decl.spellName,
                      effectKind: inferSpellEffectKind(decl.spellName),
                    },
                  };
                }
                return { ...c, hasActed: false, plannedAction: null };
              })
            );
            hostRef.current?.sendTo(peerId, { type: 'TURN_CANCEL_ACK', payload: {} });
            addLog(`[TURNO PJ] ${pName} anuló su confirmación de acción.`, 'sys-msg');
            break;
          }

          case 'PLAYER_SLEEP_START': {
            const turns = Number(p.turns) || 1;
            const pName = playersRef.current[peerId]?.name || 'PJ';
            setPlayers((prev) =>
              prev[peerId] ? { ...prev, [peerId]: { ...prev[peerId], isAsleep: true, sleepTurnsLeft: turns } } : prev
            );
            setCombatants((prev) =>
              prev.map((c) => (c.peerId === peerId ? { ...c, isAsleep: true } : c))
            );
            addLog(`[DESCANSO] ${pName} duerme (${turns} turnos).`, 'sys-msg');
            break;
          }

          case 'CAST_TARGETED_SPELL': {
            const targetId = String(p.targetPeerId || '');
            const spName = String(p.spellName || 'Conjuro');
            const hpHeal = Number(p.hpHeal) || 0;
            const eff = p.effectData as ActiveEffect | null;
            const cond = (p.conditions || null) as { sleep?: boolean; paralyze?: boolean; petrify?: boolean; flee?: boolean } | null;
            const casterName = playersRef.current[peerId]?.name || 'PJ';

            // Target could be another PC (peerId) or a combatant id
            const targetPlayer = playersRef.current[targetId];
            if (targetPlayer) {
              if (hpHeal > 0) {
                const prevHp = targetPlayer.hp;
                const nextHp = Math.min(targetPlayer.maxHp, prevHp + hpHeal);
                const msgType = prevHp <= 0 && nextHp > 0 ? 'PC_REVIVED' : 'APPLY_HP_DELTA';
                hostRef.current?.sendTo(targetId, { type: msgType, payload: { newHp: nextHp } });
                setPlayers((prev) => {
                  const cur = prev[targetId];
                  if (!cur) return prev;
                  return {
                    ...prev,
                    [targetId]: {
                      ...cur,
                      hp: nextHp,
                      isAsleep: nextHp > 0 && prevHp <= 0 ? false : cur.isAsleep,
                      sleepTurnsLeft: nextHp > 0 && prevHp <= 0 ? 0 : cur.sleepTurnsLeft,
                      savedSnapshot: cur.savedSnapshot ? { ...cur.savedSnapshot, hp: nextHp } : cur.savedSnapshot,
                    },
                  };
                });
                setCombatants((prev) =>
                  prev.map((c) =>
                    c.peerId === targetId
                      ? { ...c, hp: nextHp, isDead: false, isAtDeathsDoor: false, isStabilized: false, ...(prevHp <= 0 && nextHp > 0 ? { isAsleep: false } : {}) }
                      : c
                  )
                );
                addLog(`[CONJURO] ${casterName} lanzó ${spName} sobre ${targetPlayer.name}: +${hpHeal} PG (${nextHp}/${targetPlayer.maxHp}).`, 'sys-msg');
              } else if (eff && eff.name) {
                applyEffectToPlayer(
                  targetId,
                  eff,
                  cond || undefined,
                  `[CONJURO] ${casterName} lanzó ${spName} sobre ${targetPlayer.name} (${formatActiveEffectBadge(eff)}).`
                );
                hostRef.current?.sendTo(targetId, {
                  type: 'DM_BROADCAST',
                  payload: { title: `CONJURO: ${spName.toUpperCase()}`, message: `${casterName} ha lanzado ${spName} sobre ti.${eff.note ? `\n${eff.note}` : ''}` },
                });
              }
            } else {
              const targetMob = combatantsRef.current.find((c) => c.id === targetId);
              if (targetMob && hpHeal > 0) {
                setCombatants((prev) =>
                  prev.map((c) => (c.id === targetId ? { ...c, hp: Math.min(c.maxHp, c.hp + hpHeal), isDead: false } : c))
                );
                addLog(`[CONJURO] ${casterName} lanzó ${spName} sobre ${targetMob.name}: +${hpHeal} PG.`, 'sys-msg');
              } else if (targetMob && eff && eff.name) {
                applyEffectToMonsterCombatant(targetId, eff, cond || undefined);
                addLog(`[CONJURO] ${casterName} lanzó ${spName} sobre ${targetMob.name} (${formatActiveEffectBadge(eff)}).`, 'sys-msg');
              } else if (targetMob) {
                addLog(`[CONJURO] ${casterName} lanzó ${spName} sobre ${targetMob.name}.`, 'sys-msg');
              }
            }
            break;
          }
        }
    };
  };

  useEffect(() => {
    return () => {
      clearSequencePlayback();
      hostRef.current?.destroy();
    };
  }, []);

  useEffect(() => {
    const count = Object.values(players).filter((p) => p.isConnected).length;
    setP2pStatusText(`${count} Jugadores en línea`);
  }, [players]);

  // Auto-resolve PC side when ALL living conscious PCs confirm their turn (non-simultaneous only)!
  useEffect(() => {
    if (!combatActive || activeSide !== 'pcs' || roundIsSimultaneous) return;
    if (combatPhase !== 'side1_input' && combatPhase !== 'side2_input') return;
    if (seqQueueRef.current || isResolvingSequence || diceNarrative) return;
    const livingPcs = combatants.filter((c) => c.isPc && !c.isDead && !c.hasFled && c.hp > 0 && !c.isAsleep && !c.isParalyzed && !c.isPetrified);
    if (livingPcs.length === 0) return;
    const allConfirmed = livingPcs.every((pc) => pc.hasActed);
    if (allConfirmed) {
      const elapsed = Date.now() - lastInitAtRef.current;
      const delay = elapsed < 1800 ? 1800 - elapsed : 120;
      const t = window.setTimeout(() => {
        if (!combatActiveRef.current || activeSideRef.current !== 'pcs' || seqQueueRef.current || diceNarrativeRef.current) return;
        if (combatPhaseRef.current !== 'side1_input' && combatPhaseRef.current !== 'side2_input') return;
        resolveSideTurn('pcs');
      }, delay);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combatants, combatActive, activeSide, combatPhase, isResolvingSequence, roundIsSimultaneous, diceNarrative]);

  // Autonomous Dev Mode bots: automatically declare and play their turn (move, attack, cast, heal, retreat)
  // Kept independent of `combatants` changes so DM interactions never cancel the pending bot turn timer!
  useEffect(() => {
    if (!combatActive || !devMode || !devBotsAuto || seqQueueRef.current || isResolvingSequence || diceNarrative) return;
    if (combatPhase === 'declaration') {
      const t = window.setTimeout(() => {
        if (!combatActiveRef.current || combatPhaseRef.current !== 'declaration' || !devBotsAutoRef.current || diceNarrativeRef.current) return;
        const missing = combatantsRef.current.some(
          (c) =>
            c.peerId?.startsWith('bot_') &&
            !c.isDead &&
            !c.hasFled &&
            c.hp > 0 &&
            !c.isAsleep &&
            !c.isParalyzed &&
            !c.isPetrified &&
            !playerDeclsRef.current[c.peerId]
        );
        if (missing) declareDevBotActions(true);
      }, 160);
      return () => window.clearTimeout(t);
    }

    if ((combatPhase === 'side1_input' || combatPhase === 'side2_input') && activeSide === 'pcs') {
      const turnKey = `${roundNumber}-${combatPhase}-${activeSide}`;
      if (botAutoTurnKeyRef.current === turnKey) return;
      const hasPendingBot = combatantsRef.current.some(
        (c) =>
          c.peerId?.startsWith('bot_') &&
          !c.isDead &&
          !c.hasFled &&
          c.hp > 0 &&
          !c.isAsleep &&
          !c.isParalyzed &&
          !c.isPetrified &&
          !c.hasActed
      );
      if (!hasPendingBot) return;
      const t = window.setTimeout(() => {
        if (
          !combatActiveRef.current ||
          seqQueueRef.current ||
          diceNarrativeRef.current ||
          !devBotsAutoRef.current ||
          activeSideRef.current !== 'pcs' ||
          (combatPhaseRef.current !== 'side1_input' && combatPhaseRef.current !== 'side2_input')
        ) {
          return;
        }
        botAutoTurnKeyRef.current = turnKey;
        executeDevBotTurns(true);
      }, 360);
      return () => window.clearTimeout(t);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combatActive, devMode, devBotsAuto, combatPhase, activeSide, roundNumber, isResolvingSequence, diceNarrative]);

  // Enemy Turn Spellcaster Spotlight: when enemy turn starts, highlight any enemy casting a spell,
  // guarantee movementRemaining === 0, and automatically prompt for target if the spell requires one.
  useEffect(() => {
    if (!combatActive || seqQueueRef.current || isResolvingSequence || diceNarrative) return;
    if (combatPhase !== 'side1_input' && combatPhase !== 'side2_input') return;
    if (activeSide !== 'monsters' && !(roundIsSimultaneous && combatPhase === 'side1_input')) return;

    const spellCasters = combatants.filter(
      (c) =>
        !c.isPc &&
        !c.isNpcAlly &&
        Boolean(c.isRevealed) &&
        !c.isDead &&
        !c.hasFled &&
        c.hp > 0 &&
        !c.isAsleep &&
        !c.isParalyzed &&
        !c.isPetrified &&
        (monsterDecls[c.id]?.type === 'spell' || c.plannedAction?.type === 'spell')
    );
    if (spellCasters.length === 0) return;

    // Ensure 0 movement on spellcasters
    const needsLockSync = spellCasters.some((c) => c.movementRemaining !== 0 || c.plannedAction?.type !== 'spell');
    if (needsLockSync) {
      setCombatants((prev) =>
        prev.map((c) => {
          if (c.isPc || c.isNpcAlly || !c.isRevealed || c.isDead || c.hp <= 0) return c;
          const isCaster = monsterDecls[c.id]?.type === 'spell' || c.plannedAction?.type === 'spell';
          if (!isCaster) return c;
          const spName = c.plannedAction?.spellName || monsterDecls[c.id]?.spellName || c.spells[0] || 'Conjuro';
          return {
            ...c,
            movementRemaining: 0,
            plannedAction:
              c.plannedAction?.type === 'spell'
                ? c.plannedAction
                : { type: 'spell', spellName: spName, effectKind: inferSpellEffectKind(spName) },
          };
        })
      );
    }

    const phaseTag = `${roundNumber}-${combatPhase}-${activeSide}`;
    const nextUnprompted = spellCasters.find((c) => !promptedSpellCastersRef.current.has(`${phaseTag}-${c.id}`));
    if (!nextUnprompted) return;

    promptedSpellCastersRef.current.add(`${phaseTag}-${nextUnprompted.id}`);
    setActiveActorId(nextUnprompted.id);
    setMoveModeActive(false);

    const spName =
      nextUnprompted.plannedAction?.spellName ||
      monsterDecls[nextUnprompted.id]?.spellName ||
      nextUnprompted.spells[0] ||
      'Conjuro';
    const req = getSpellTargetRequirement(spName);
    if (req !== 'none' && !nextUnprompted.plannedAction?.targetId) {
      const hasValidTargets = combatants.some((t) => {
        if (t.isDead || t.hasFled || t.hp <= 0) return false;
        if (!t.isPc && !t.isRevealed) return false;
        if (req === 'enemy') return t.isPc || Boolean(t.isNpcAlly);
        if (req === 'ally') return !t.isPc && !t.isNpcAlly;
        return true;
      });
      if (hasValidTargets) {
        setMonsterTargetPickId(nextUnprompted.id);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [combatActive, combatPhase, activeSide, roundIsSimultaneous, roundNumber, isResolvingSequence, diceNarrative, combatants, monsterDecls]);

  // =========================================================================
  // TIME TRACKER & RANDOM ENCOUNTERS
  // =========================================================================
  const advancePartyTimeResources = (
    turnsToAdd: number,
    alerts: { cls: string; text: string }[]
  ) => {
    const currentPlayers = playersRef.current;
    const peerIds = Object.keys(currentPlayers);
    if (peerIds.length === 0) return;

    const nextPlayers: Record<string, ConnectedPlayer> = { ...currentPlayers };
    const effectsByPeer = new Map<string, ActiveEffect[]>();
    const asleepByPeer = new Map<string, boolean>();
    let anyChanged = false;

    for (const peerId of peerIds) {
      const p = currentPlayers[peerId];
      if (!p) continue;
      let changed = false;

      const sourceEq = p.savedSnapshot?.equipment
        ? p.savedSnapshot.equipment
        : (p.inventory || []).map((it, idx) => ({
            id: `eq_dm_${idx}_${peerId}`,
            name: it.n,
            weight: it.w,
            equipped: Boolean(it.equipped),
          }));

      const lightAdv = advanceLightResources({
        equipment: sourceEq,
        torchActive: p.torchActive,
        torchTurns: p.torchTurns,
        lanternActive: p.lanternActive,
        lanternTurns: p.lanternTurns,
        turns: turnsToAdd,
        earlyWarning: settings.earlyWarning,
        ownerPrefix: p.name,
      });
      if (lightAdv.changed) changed = true;
      lightAdv.alerts.forEach((a) => {
        alerts.push(a);
        if (a.cls === 'alert-msg-red') {
          addLog(`[LUZ] ${a.text}`, 'sys-msg');
        }
      });
      const torchActive = lightAdv.torchActive;
      const torchTurns = lightAdv.torchTurns;
      const lanternActive = lightAdv.lanternActive;
      const lanternTurns = lightAdv.lanternTurns;
      const nextEq = lightAdv.equipment;

      const sourceEffects: ActiveEffect[] = Array.isArray(p.effects)
        ? p.effects
        : Array.isArray(p.savedSnapshot?.activeEffects)
          ? p.savedSnapshot.activeEffects
          : [];
      const nextEffects: ActiveEffect[] = [];
      for (const eff of sourceEffects) {
        if (eff.duration === null || eff.duration === undefined) {
          nextEffects.push(eff);
        } else if (eff.unit === 'rounds') {
          changed = true;
          alerts.push({ cls: 'alert-msg-red', text: `El efecto «${eff.name}» de ${p.name} ha expirado.` });
          addLog(`[EFECTO] «${eff.name}» de ${p.name} ha expirado.`, 'sys-msg');
        } else {
          const rem = eff.duration - turnsToAdd;
          changed = true;
          if (rem > 0) {
            if (settings.earlyWarning && rem === 1) {
              alerts.push({ cls: 'alert-msg-yellow', text: `El efecto «${eff.name}» de ${p.name} se agotará el próximo turno.` });
            }
            nextEffects.push({ ...eff, duration: rem });
          } else {
            alerts.push({ cls: 'alert-msg-red', text: `El efecto «${eff.name}» de ${p.name} ha expirado.` });
            addLog(`[EFECTO] «${eff.name}» de ${p.name} ha expirado.`, 'sys-msg');
          }
        }
      }

      let isAsleep = Boolean(p.isAsleep);
      let sleepTurnsLeft = typeof p.sleepTurnsLeft === 'number' ? p.sleepTurnsLeft : 0;
      if (isAsleep) {
        sleepTurnsLeft = Math.max(0, sleepTurnsLeft - turnsToAdd);
        changed = true;
        if (sleepTurnsLeft <= 0) {
          isAsleep = false;
          sleepTurnsLeft = 0;
          alerts.push({ cls: 'alert-msg-yellow', text: `${p.name} se ha despertado.` });
        }
      }

      if (changed) {
        anyChanged = true;
        effectsByPeer.set(peerId, nextEffects);
        asleepByPeer.set(peerId, isAsleep);
        const enc = p.savedSnapshot
          ? calculateCharacterEncumbrance(
              p.savedSnapshot.coins,
              nextEq,
              p.savedSnapshot.encumbranceMode,
              p.savedSnapshot.selectedArmorName
            )
          : null;
        nextPlayers[peerId] = {
          ...p,
          torchActive,
          torchTurns,
          lanternActive,
          lanternTurns,
          inventory: nextEq.map((it) => ({ n: it.name, w: it.weight, equipped: it.equipped })),
          weightMo: enc ? enc.totalWeightMo : p.weightMo,
          speedFeet: enc ? enc.encounterFt : p.speedFeet,
          explorationSpeedFeet: enc ? enc.explorationFt : p.explorationSpeedFeet,
          effects: nextEffects,
          isAsleep,
          sleepTurnsLeft,
          savedSnapshot: p.savedSnapshot
            ? {
                ...p.savedSnapshot,
                equipment: nextEq,
                torchActive,
                torchTurns,
                lanternActive,
                lanternTurns,
                activeEffects: nextEffects,
              }
            : p.savedSnapshot,
        };
      }
    }

    if (anyChanged) {
      playersRef.current = nextPlayers;
      setPlayers(nextPlayers);
      const nextCombatants = combatantsRef.current.map((c) => {
        if (!c.isPc || !c.peerId) return c;
        if (!effectsByPeer.has(c.peerId)) return c;
        const np = nextPlayers[c.peerId];
        return {
          ...c,
          speedFeet: np ? np.speedFeet : c.speedFeet,
          explorationSpeedFeet: np ? np.explorationSpeedFeet : c.explorationSpeedFeet,
          movementTotal: np ? np.speedFeet : c.movementTotal,
          effects: effectsByPeer.get(c.peerId) || [],
          isAsleep: asleepByPeer.get(c.peerId) ?? c.isAsleep,
        };
      });
      combatantsRef.current = nextCombatants;
      setCombatants(nextCombatants);
    }
  };

  const extinguishAllTorches = (sourceLabel: string): string[] => {
    const currentPlayers = playersRef.current;
    const extinguishedNames: string[] = [];
    const nextPlayers: Record<string, ConnectedPlayer> = { ...currentPlayers };

    for (const [peerId, p] of Object.entries(currentPlayers)) {
      if (!p) continue;
      const eq = p.savedSnapshot?.equipment
        ? p.savedSnapshot.equipment
        : (p.inventory || []).map((it, idx) => ({ id: `eq_${idx}`, name: it.n, weight: it.w, equipped: Boolean(it.equipped) }));
      const san = sanitizeLightState({
        equipment: eq,
        torchActive: p.torchActive,
        torchTurns: p.torchTurns,
        lanternActive: p.lanternActive,
        lanternTurns: p.lanternTurns,
      });
      if (!san.torchActive) continue;
      extinguishedNames.push(p.name);
      nextPlayers[peerId] = {
        ...p,
        torchActive: false,
        savedSnapshot: p.savedSnapshot ? { ...p.savedSnapshot, torchActive: false } : p.savedSnapshot,
      };
      if (!peerId.startsWith('bot_')) {
        hostRef.current?.sendTo(peerId, {
          type: 'DM_APPLY_SHEET_EDIT',
          payload: {
            patch: { torchActive: false },
            message: `${sourceLabel}: ¡Tu antorcha se ha apagado! Puedes volver a encenderla si aún le quedan turnos (${san.torchTurns}T).`,
          },
        });
      }
    }

    if (extinguishedNames.length > 0) {
      playersRef.current = nextPlayers;
      setPlayers(nextPlayers);
      addLog(`[ANTORCHAS APAGADAS · ${sourceLabel}] Se apagan las antorchas de: ${extinguishedNames.join(', ')}.`, 'alert-msg');
    } else {
      addLog(`[${sourceLabel}] Ningún PJ llevaba una antorcha encendida.`, 'sys-msg');
    }

    return extinguishedNames;
  };

  const masterAdvanceTime = (minutesToAdd: number, isRest = false, showModal = false) => {
    const turnsToAdd = Math.max(1, Math.round(minutesToAdd / 10));
    const alerts: { cls: string; text: string }[] = [];

    let nextFatigue = isRest ? 0 : masterClock.fatigue + turnsToAdd;
    let nextEncCounter = masterClock.encounterCounter + turnsToAdd;

    let m = masterClock.minute + minutesToAdd;
    let h = masterClock.hour + Math.floor(m / 60);
    m = m % 60;
    let d = masterClock.day + Math.floor(h / 24);
    h = h % 24;

    if (!isRest) {
      if (nextFatigue === 5 && settings.earlyWarning) {
        alerts.push({ cls: 'alert-msg-yellow', text: 'Turno 5/6 alcanzado: se recomienda descansar el próximo turno para evitar fatiga (-1 Atq/Daño).' });
      }
      if (nextFatigue >= 6) {
        alerts.push({ cls: 'alert-msg-red', text: '¡FATIGA DE EXPLORACIÓN (6/6)! Los aventureros sufren -1 a Ataque y Daño hasta descansar 10 minutos.' });
      }
    } else {
      alerts.push({ cls: 'alert-msg-yellow', text: 'Se ha realizado un Descanso Corto (+10 min). La fatiga se ha restablecido a 0.' });
    }

    // Consume torches, lantern oil, sleep and turn-based spells/effects immediately on DM state
    advancePartyTimeResources(turnsToAdd, alerts);

    let triggerEncounterCheck = false;
    if (!isRest && settings.encounterFreq > 0 && nextEncCounter >= settings.encounterFreq) {
      nextEncCounter = 0;
      triggerEncounterCheck = true;
      if (showModal) {
        alerts.push({
          cls: 'alert-msg-grey',
          text: `Chequeo de Encuentros Aleatorios (cada ${settings.encounterFreq} turnos).`,
        });
      }
    }

    const updatedClock: MasterClock = {
      day: d,
      hour: h,
      minute: m,
      fatigue: nextFatigue,
      encounterCounter: nextEncCounter,
    };
    setMasterClock(updatedClock);
    hostRef.current?.broadcast({
      type: 'TIME_SYNC',
      payload: { masterClock: updatedClock, advanceByTurns: turnsToAdd },
    });

    addLog(
      `[RELOJ] ${isRest ? 'Descanso (10 min)' : `+${minutesToAdd} min (${turnsToAdd} T)`} → Día ${d}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} (Fatiga ${nextFatigue}/6).`,
      'sys-msg'
    );

    if (showModal) {
      setTurnAlertMessages(alerts);
      setShowTurnAlertModal(true);
    } else if (triggerEncounterCheck) {
      rollEncounterCheck(alerts);
    } else if (alerts.length > 0) {
      setTurnAlertMessages(alerts);
      setShowTurnAlertModal(true);
    }
  };

  const masterLongRest = () => {
    setDialog({
      title: 'DESCANSO LARGO (8 HORAS)',
      message: '¿Avanzar el reloj grupal 8 horas (48 turnos)? Se reseteará la fatiga a 0/6, se consumirán las luces/conjuros activos y se sincronizará con los jugadores.',
      mode: 'confirm',
      onConfirm: () => {
        const nextClock = { ...masterClock };
        let h = nextClock.hour + 8;
        let d = nextClock.day + Math.floor(h / 24);
        h = h % 24;
        const updated: MasterClock = { day: d, hour: h, minute: nextClock.minute, fatigue: 0, encounterCounter: 0 };
        const alerts: { cls: string; text: string }[] = [];
        advancePartyTimeResources(48, alerts);
        setMasterClock(updated);
        hostRef.current?.broadcast({
          type: 'TIME_SYNC',
          payload: { masterClock: updated, advanceByTurns: 48 },
        });
        addLog(`[RELOJ] Descanso largo (8 horas / 48 T) → Día ${d}, ${String(h).padStart(2, '0')}:${String(nextClock.minute).padStart(2, '0')}.`, 'sys-msg');
        if (alerts.length > 0) {
          setTurnAlertMessages(alerts);
          setShowTurnAlertModal(true);
        }
      },
    });
  };

  const rollEncounterCheck = (extraAlerts: { cls: string; text: string }[] = []) => {
    const r = Math.floor(Math.random() * 6) + 1;
    const hit = r <= settings.encounterChance;
    const msg = hit
      ? `¡ENCUENTRO ALEATORIO! (1d6 = ${r} ≤ ${settings.encounterChance})`
      : `Sin encuentro (1d6 = ${r} > ${settings.encounterChance})`;

    addLog(`[ENCUENTRO] ${msg}`, hit ? 'alert-msg' : 'sys-msg');

    if (hit) {
      if (settings.encounterMode === 'auto' && activeZoneId) {
        rollModuleRandomEvent(activeZoneId);
      } else if (allChapterTables.length > 0 && settings.encounterMode !== 'manual') {
        setShowEncounterTableModal(true);
      } else {
        setTurnAlertMessages([...extraAlerts, { cls: 'alert-msg-red', text: msg }]);
        setShowTurnAlertModal(true);
      }
    } else if (extraAlerts.length > 0) {
      setTurnAlertMessages([...extraAlerts, { cls: 'alert-msg-grey', text: msg }]);
      setShowTurnAlertModal(true);
    } else {
      broadcastNarrative(
        {
          title: 'CHEQUEO DE ENCUENTRO (1d6)',
          breakdown: `Tirada: ${r} (necesario 1-${settings.encounterChance} para encuentro)`,
          finalResult: 'SIN ENCUENTRO',
          statusType: 'success',
          dice: [{ faces: 6, result: r }],
        },
        true
      );
    }
  };

  // =========================================================================
  // COMBAT ENGINE (OFFICIAL OSE SRD)
  // =========================================================================
  const addBestiaryMonsterToCombat = (
    m: BestiaryMonster,
    opts?: { fixedHp?: number; extraLoot?: { name: string; weight: number }[]; isLeader?: boolean }
  ) => {
    const formula = buildHdFormulaFromDg(m.dg) || '1d8';
    const rolledHp = typeof opts?.fixedHp === 'number' && opts.fixedHp > 0 ? opts.fixedHp : rollDiceFormula(formula).total;
    const acAsc = parseMonsterAcAsc(m.ca);
    const thac0Bonus = parseMonsterGac0Bonus(m.gac0);
    const attacks = parseMonsterAttacks(m.ataque);
    const morale = parseInt(m.ml, 10) || 7;
    const speedFeet = parseMonsterSpeed(m.mv);

    const existingSame = combatantsRef.current.filter(
      (c) => !c.isPc && !c.isNpcAlly && stripAccents(c.name.replace(/\s*\d+$/, '')) === stripAccents(m.nombre)
    ).length;
    const displayName = `${m.nombre} ${existingSame + 1}`;
    const existingUnrevealed = combatantsRef.current.filter((c) => !c.isPc && !c.isNpcAlly && !c.isRevealed && !c.isDead);
    const addDistRoll = existingUnrevealed.length === 0 ? rollEncounterDistance(stagingEnvironment, false) : null;
    const mobSize = getTokenGridSize(m.gridSize);
    const spawnRes = findEncounterSpawnPositions({
      count: 1,
      existing: combatantsRef.current,
      cal: gridCal,
      targetDistFt: addDistRoll ? addDistRoll.distanceFt : 60,
      sizes: [mobSize],
      clusterNear: existingUnrevealed.length > 0 ? { x: existingUnrevealed[0].x, y: existingUnrevealed[0].y } : null,
    });
    const pos = spawnRes.positions[0] || getFreeCellPos(combatantsRef.current, 4 + (existingSame % 4), 1 + Math.floor(existingSame / 4), gridCal, mobSize);

    const baseLoot = m.tt && !/^ninguno$/i.test(m.tt) ? [{ name: `Tesoro Tipo ${m.tt}`, weight: 10 }] : [];
    const combinedLoot = [...baseLoot, ...(opts?.extraLoot || [])];

    const newMob: Combatant = {
      id: `mob_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      peerId: null,
      name: displayName,
      isPc: false,
      isRevealed: false,
      hp: rolledHp,
      maxHp: rolledHp,
      ac: acAsc,
      thac0Bonus,
      morale,
      attacks,
      selectedAttackIdx: 0,
      spells: [],
      speedFeet,
      explorationSpeedFeet: parseMonsterExplorationSpeed(m.mv),
      movementTotal: speedFeet,
      movementRemaining: speedFeet,
      movementSpentThisRound: 0,
      x: pos.x,
      y: pos.y,
      gridSize: mobSize,
      roundStartX: pos.x,
      roundStartY: pos.y,
      zone: 0,
      dist: 'Cuerpo a cuerpo',
      hasActed: false,
      movedThisTurn: false,
      movementRevealed: true,
      damageTakenThisRound: 0,
      saveFailedThisRound: false,
      plannedAction: null,
      isLeader: Boolean(opts?.isLeader),
      isFleeing: false,
      isDead: false,
      isAsleep: false,
      isParalyzed: false,
      isPetrified: false,
      coverLevel: 'none',
      shieldBonus: 0,
      baseAc: acAsc,
      baseShieldBonus: 0,
      autoRetreatBonus: false,
      lootItems: combinedLoot,
      portraitUrl: resolveMonsterPortraitUrl(m.nombre, m.portraitUrl, customMonsterTokens),
      fullStats: m,
    };

    const baseType = m.nombre.trim();
    autoPlacedMobIdsRef.current.add(newMob.id);
    if (addDistRoll) {
      setEncounterBandTargetFt(addDistRoll.distanceFt);
      setEncounterBandSurprise(false);
    }
    setShowEncounterBand(true);
    combatantsRef.current = [...combatantsRef.current, newMob];
    setCombatants((prev) => [...prev, newMob]);
    setMoraleTracker((prev) => {
      const cur = prev[baseType] || {
        total: 0,
        moraleCheckedFirstDeath: false,
        moraleCheckedHalfDead: false,
        moraleCheckedLeaderDeath: false,
        moraleChecksPassed: 0,
      };
      return { ...prev, [baseType]: { ...cur, total: cur.total + 1 } };
    });

    const distNote = addDistRoll
      ? ` · a ~${spawnRes.averageDistFt}’ de los PJ (${addDistRoll.formulaLabel}${spawnRes.clampedToMap ? ', ajustado al mapa' : ''})`
      : existingUnrevealed.length > 0
        ? ` · agrupado con el encuentro`
        : '';
    addLog(
      `[BESTIARIO] Añadido "${displayName}" (${rolledHp} PG${opts?.fixedHp ? ' fijos' : ` por ${formula}`}, CA ${acAsc}, GAC0 ${thac0Bonus >= 0 ? `+${thac0Bonus}` : thac0Bonus}${distNote}).`,
      'sys-msg'
    );
  };

  const applySaveShortcut = () => {
    const raw = customMon.shortcut.trim().toUpperCase();
    const match = raw.match(/^([GCML])\s*(\d+)$/);
    if (!match) {
      setDialog({ title: 'ATAJO INVÁLIDO', message: 'Usa letra (G=Guerrero, C=Clérigo, M=Mago, L=Ladrón) + nivel. Ejemplo: G1, C3, L2, M5.', mode: 'alert' });
      return;
    }
    const letterMap: Record<string, 'guerrero' | 'clerigo' | 'mago' | 'ladron'> = {
      G: 'guerrero',
      C: 'clerigo',
      M: 'mago',
      L: 'ladron',
    };
    const cls = letterMap[match[1]];
    const lvl = Math.max(1, Math.min(14, parseInt(match[2], 10) || 1));
    const sv = OSE.gSave(cls, lvl);
    setCustomMon((p) => ({ ...p, saveM: sv[0], saveV: sv[1], saveP: sv[2], saveA: sv[3], saveH: sv[4] }));
  };

  const submitCustomMonster = () => {
    const name = customMon.name.trim() || 'Criatura';
    const hpRaw = customMon.hp.trim() || '6';
    const rolledHp = /\d+d\d+/i.test(hpRaw) ? rollDiceFormula(hpRaw).total : Math.max(1, parseInt(hpRaw, 10) || 6);
    const acAsc = parseMonsterAcAsc(customMon.ac);
    const attacks = parseMonsterAttacks(customMon.attack);
    const speedFeet = Math.max(0, Number(customMon.move) || 40);
    const tsStr = `M${customMon.saveM} V${customMon.saveV} P${customMon.saveP} A${customMon.saveA} H${customMon.saveH}`;
    const lootItems = customMon.loot
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .map((n) => ({ name: n, weight: 10 }));

    // Infer GAC0 from HD or HP rough equivalent if custom
    const approxHd = Math.max(1, Math.round(rolledHp / 4.5));
    const thac0Bonus = Math.min(14, Math.max(0, approxHd - 1));

    const existingSame = combatantsRef.current.filter(
      (c) => !c.isPc && !c.isNpcAlly && stripAccents(c.name.replace(/\s*\d+$/, '')) === stripAccents(name)
    ).length;
    const displayName = `${name} ${existingSame + 1}`;
    const existingUnrevealed = combatantsRef.current.filter((c) => !c.isPc && !c.isNpcAlly && !c.isRevealed && !c.isDead);
    const addDistRoll = existingUnrevealed.length === 0 ? rollEncounterDistance(stagingEnvironment, false) : null;
    const mobSize = getTokenGridSize(customMon.gridSize);
    const spawnRes = findEncounterSpawnPositions({
      count: 1,
      existing: combatantsRef.current,
      cal: gridCal,
      targetDistFt: addDistRoll ? addDistRoll.distanceFt : 60,
      sizes: [mobSize],
      clusterNear: existingUnrevealed.length > 0 ? { x: existingUnrevealed[0].x, y: existingUnrevealed[0].y } : null,
    });
    const pos = spawnRes.positions[0] || getFreeCellPos(combatantsRef.current, 4 + (existingSame % 4), 1, gridCal, mobSize);

    const mob: Combatant = {
      id: `mob_${Date.now()}_${Math.floor(Math.random() * 10000)}`,
      peerId: null,
      name: displayName,
      isPc: false,
      isRevealed: false,
      hp: rolledHp,
      maxHp: rolledHp,
      ac: acAsc,
      thac0Bonus,
      morale: Math.max(2, Math.min(12, Number(customMon.morale) || 7)),
      attacks,
      selectedAttackIdx: 0,
      spells: Array.from(new Set(customMon.spells)),
      speedFeet,
      explorationSpeedFeet: speedFeet * 3,
      movementTotal: speedFeet,
      movementRemaining: speedFeet,
      movementSpentThisRound: 0,
      x: pos.x,
      y: pos.y,
      gridSize: mobSize,
      roundStartX: pos.x,
      roundStartY: pos.y,
      zone: 0,
      dist: 'Cuerpo a cuerpo',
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
      baseAc: acAsc,
      baseShieldBonus: 0,
      autoRetreatBonus: false,
      lootItems,
      portraitUrl: resolveMonsterPortraitUrl(name, undefined, customMonsterTokens),
      fullStats: { ts: tsStr, gac0: `${19 - thac0Bonus} [${thac0Bonus >= 0 ? `+${thac0Bonus}` : thac0Bonus}]` },
    };

    const syncedMob = lootItems.length > 0 ? syncMonsterGear(mob, lootItems) : mob;
    autoPlacedMobIdsRef.current.add(syncedMob.id);
    if (addDistRoll) {
      setEncounterBandTargetFt(addDistRoll.distanceFt);
      setEncounterBandSurprise(false);
    }
    setShowEncounterBand(true);
    combatantsRef.current = [...combatantsRef.current, syncedMob];
    setCombatants((prev) => [...prev, syncedMob]);
    setCustomMon((p) => ({ ...p, spells: [] }));
    setShowCustomMonsterModal(false);
    const distNote = addDistRoll
      ? ` · a ~${spawnRes.averageDistFt}’ de los PJ (${addDistRoll.formulaLabel})`
      : '';
    const spellsNote = syncedMob.spells.length > 0 ? ` · ${syncedMob.spells.length} conjuro(s)` : '';
    addLog(`[CRIATURA] Añadida "${displayName}" (${rolledHp} PG, CA ${syncedMob.ac}, Salvaciones ${tsStr}${spellsNote}${distNote}).`, 'sys-msg');
  };

  const launchEncounter = () => {
    setShowStagingModal(false);
    const selSet = new Set(selectedMapTokenIds);
    const unrevealed = combatantsRef.current.filter(
      (c) => !c.isPc && !c.isNpcAlly && !c.isRevealed && !c.isDead && selSet.has(c.id)
    );
    if (unrevealed.length === 0) return;

    if (Boolean(gridCal.url) && (!snippet || !snippet.dataUrl)) {
      setDialog({
        title: 'AVISO: FALTA RECORTE DE NIEBLA DE GUERRA',
        message: 'Estás lanzando un combate en un mapa cargado sin haber enviado un recorte de niebla de guerra a los jugadores (lo que puede exponer todo el mapa por error). ¿Deseas abrir la herramienta de recorte de niebla primero?',
        mode: 'confirm',
        confirmLabel: 'Enviar recorte de niebla',
        cancelLabel: 'Lanzar de todas formas',
        onConfirm: () => {
          setDialog(null);
          setCanvasModalMode('brush');
        },
        onCancel: () => {
          setDialog(null);
          executeLaunchEncounter(unrevealed, selSet);
        },
      } as any);
      return;
    }

    executeLaunchEncounter(unrevealed, selSet);
  };

  const executeLaunchEncounter = (unrevealed: Combatant[], selSet: Set<string>) => {
    const toLaunchIds = new Set(unrevealed.map((c) => c.id));
    const wasCombatActive = combatActiveRef.current;

    // Roll surprise before placement only when starting a fresh combat
    let dmRoll = 0;
    let pcRoll = 0;
    let pcSurp = false;
    let monSurp = false;
    let hasSurprise = false;
    if (!wasCombatActive && stagingSurprise) {
      dmRoll = Math.floor(Math.random() * 6) + 1;
      pcRoll = Math.floor(Math.random() * 6) + 1;
      pcSurp = pcRoll <= 2;
      monSurp = dmRoll <= 2;
      hasSurprise = pcSurp || monSurp;
    }

    // Preserve tokens manually moved or pre-positioned on map; only auto-place newly staged (e.g. random encounter) ones
    const placed: Combatant[] = combatantsRef.current.filter((c) => c.isPc || c.isRevealed);
    const toAutoPlaceIds = new Set<string>();
    unrevealed.forEach((c) => {
      const hasValidPos = typeof c.x === 'number' && !isNaN(c.x) && typeof c.y === 'number' && !isNaN(c.y);
      const occupied = hasValidPos ? isCellOccupiedByLiving(placed, c.id, c.x, c.y, gridCal, c.gridSize) : null;
      const isNewlyStaged = autoPlacedMobIdsRef.current.has(c.id);
      if (isNewlyStaged && (!hasValidPos || occupied || stagingAutoPlace)) {
        toAutoPlaceIds.add(c.id);
      } else {
        placed.push(c);
      }
    });

    const autoPosById = new Map<string, { x: number; y: number }>();
    let distSummaryLog: string | null = null;
    if (toAutoPlaceIds.size > 0) {
      const distRoll = rollEncounterDistance(stagingEnvironment, hasSurprise);
      const toAutoList = unrevealed
        .filter((c) => toAutoPlaceIds.has(c.id))
        .sort((a, b) => getTokenGridSize(b.gridSize) - getTokenGridSize(a.gridSize));
      const spawnRes = findEncounterSpawnPositions({
        count: toAutoList.length,
        existing: placed,
        cal: gridCal,
        targetDistFt: distRoll.distanceFt,
        sizes: toAutoList.map((c) => getTokenGridSize(c.gridSize)),
      });
      toAutoList.forEach((c, idx) => {
        const p = spawnRes.positions[idx];
        if (p) {
          autoPosById.set(c.id, { x: p.x, y: p.y });
        }
      });
      distSummaryLog = `[DISTANCIA OSE] ${distRoll.formulaLabel}: [${distRoll.dice.join(' + ')}] × 10’ = ${distRoll.distanceFt}’${
        spawnRes.clampedToMap
          ? ` (ajustado a ~${spawnRes.averageDistFt}’ según límites/muros del mapa)`
          : ` (colocados a ~${spawnRes.averageDistFt}’ de los PJ)`
      }.`;
    }

    const nextCombatants = combatantsRef.current.map((c) => {
      if (toLaunchIds.has(c.id)) {
        autoPlacedMobIdsRef.current.delete(c.id);
        const mappedPos = autoPosById.get(c.id);
        const finalPos = mappedPos || { x: c.x, y: c.y };
        const placedMob: Combatant = {
          ...c,
          isRevealed: true,
          x: finalPos.x,
          y: finalPos.y,
          roundStartX: finalPos.x,
          roundStartY: finalPos.y,
          hasActed: false,
          movedThisTurn: false,
          plannedAction: null,
          damageTakenThisRound: 0,
          saveFailedThisRound: false,
          autoRetreatBonus: false,
          hasFled: false,
          movementRemaining: c.movementTotal,
          movementSpentThisRound: 0,
        };
        placed.push(placedMob);
        return placedMob;
      }
      if (wasCombatActive) {
        return c;
      }
      return {
        ...c,
        hasActed: false,
        movedThisTurn: false,
        plannedAction: null,
        damageTakenThisRound: 0,
        saveFailedThisRound: false,
        autoRetreatBonus: false,
        hasFled: false,
        isFleeing: false,
        movementRemaining: c.movementTotal,
        movementSpentThisRound: 0,
        roundStartX: c.x,
        roundStartY: c.y,
      };
    });

    setSelectedMapTokenIds([]);
    setClearMapSelectionSignal((n) => n + 1);
    setSpawnBandActive(false);
    setShowEncounterBand(false);
    setEncounterBandTargetFt(null);
    setEncounterBandSurprise(false);
    combatantsRef.current = nextCombatants;
    setCombatants(nextCombatants);

    if (distSummaryLog) {
      addLog(distSummaryLog, 'sys-msg');
    }

    if (wasCombatActive) {
      addLog(`[REFUERZOS] Entran en combate: ${unrevealed.map((c) => c.name).join(', ')}.`, 'sys-msg');
      return;
    }

    felledInSide1Ref.current.clear();
    botAutoTurnKeyRef.current = '';
    setCombatActive(true);
    setRoundNumber(1);
    setRoundIsSimultaneous(false);

    if (stagingReaction) {
      rollMonsterReaction();
    }

    if (stagingSurprise) {
      let msg = `Nadie sorprendido (PJ ${pcRoll} / Enemigos ${dmRoll}). Se inicia el Asalto 1 con normalidad.`;
      let freeSide: 'pcs' | 'monsters' | null = null;
      if (pcSurp && !monSurp) {
        msg = `¡Aventureros SORPRENDIDOS! (${pcRoll} vs ${dmRoll}). Los enemigos actúan un asalto gratis.`;
        freeSide = 'monsters';
      } else if (monSurp && !pcSurp) {
        msg = `¡Enemigos SORPRENDIDOS! (${pcRoll} vs ${dmRoll}). Los aventureros actúan un asalto gratis.`;
        freeSide = 'pcs';
      } else if (pcSurp && monSurp) {
        msg = `Ambos bandos sorprendidos (${pcRoll} / ${dmRoll}). Nadie gana asalto gratis.`;
      }

      addLog(`[SORPRESA OSE] ${msg}`, 'roll-msg');
      broadcastNarrative(
        {
          title: 'CHEQUEO DE SORPRESA (1d6)',
          breakdown: `Tirada PJ: ${pcRoll} (1-2 sorprende) · Enemigos: ${dmRoll} (1-2 sorprende)\n${msg}`,
          finalResult: freeSide
            ? freeSide === 'pcs'
              ? 'ASALTO GRATIS: AVENTUREROS'
              : 'ASALTO GRATIS: ENEMIGOS'
            : 'SIN SORPRESA',
          statusType: pcSurp && !monSurp ? 'failure' : monSurp && !pcSurp ? 'success' : 'neutral',
          dice: [
            { faces: 6, result: pcRoll, label: 'AVENTUREROS', tone: 'ally' },
            { faces: 6, result: dmRoll, label: 'ENEMIGOS', tone: 'enemy' },
          ],
          versusRolls: {
            leftLabel: 'AVENTUREROS',
            leftValue: pcRoll,
            leftTone: 'ally',
            rightLabel: 'ENEMIGOS',
            rightValue: dmRoll,
            rightTone: 'enemy',
          },
        },
        true
      );

      if (freeSide) {
        const chosenFree = freeSide;
        setIsFreeSurpriseRound(true);
        setRoundFirstSide(chosenFree);
        setRoundSecondSide(chosenFree === 'pcs' ? 'monsters' : 'pcs');
        setActiveSide(chosenFree);
        setCombatPhase('side1_input');
        setPlayerDecls({});
        setMonsterDecls({});
        addLog(`[ASALTO 1 · SORPRESA] ${chosenFree === 'pcs' ? 'Los aventureros' : 'Los enemigos'} actúan primero mientras el rival está sorprendido.`, 'sys-msg');
        pendingAfterDiceCloseRef.current = () => {
          showTempTurnBanner(
            chosenFree,
            chosenFree === 'pcs' ? 'SORPRESA: TURNO DE LOS AVENTUREROS' : 'SORPRESA: TURNO ENEMIGO'
          );
          if (devModeRef.current && chosenFree === 'pcs') {
            window.setTimeout(() => declareDevBotActions(false), 80);
          }
        };
        return;
      }
    }

    openDeclarationsPhase(1, nextCombatants);
  };

  const openDeclarationsPhase = (targetRound?: number, baseList?: Combatant[]) => {
    clearSequencePlayback();
    felledInSide1Ref.current.clear();
    const nextRound = targetRound ?? roundNumberRef.current;
    const sourceList = baseList ?? combatantsRef.current;

    // Default any enemy already fleeing (broken morale) to 'flee' declaration
    const defaultMonsterDecls: Record<string, CombatDeclaration> = {};
    const resetList = sourceList.map((c) => {
      if (c.hasFled) {
        return {
          ...c,
          hasActed: true,
          movedThisTurn: false,
          plannedAction: null,
          damageTakenThisRound: 0,
          saveFailedThisRound: false,
          autoRetreatBonus: false,
          movementRemaining: 0,
          movementSpentThisRound: 0,
        };
      }
      const mobStillFleeing = !c.isPc && !c.isNpcAlly && c.isRevealed && c.isFleeing && !c.isDead;
      if (mobStillFleeing && c.hp > 0) {
        defaultMonsterDecls[c.id] = { type: 'flee', charName: c.name };
      }
      return {
        ...c,
        hasActed: false,
        movedThisTurn: false,
        isFleeing: c.isPc || c.isNpcAlly ? false : c.isFleeing,
        plannedAction: mobStillFleeing ? ({ type: 'flee' } as PlannedAction) : null,
        damageTakenThisRound: 0,
        saveFailedThisRound: false,
        autoRetreatBonus: false,
        movementRemaining: mobStillFleeing ? getCombatantExplorationSpeed(c) : c.movementTotal,
        movementSpentThisRound: 0,
        roundStartX: c.x,
        roundStartY: c.y,
      };
    });

    setRoundNumber(nextRound);
    setCombatActive(true);
    setCombatPhase('declaration');
    setActiveSide(null);
    setActiveActorId(null);
    setSelectedTargetId(null);
    setMoveModeActive(false);
    setIsFreeSurpriseRound(false);
    setRoundIsSimultaneous(false);
    setPlayerDecls({});
    setMonsterDecls(defaultMonsterDecls);
    setPendingSavePrompt(null);
    pendingSavePromptRef.current = null;
    hostRef.current?.broadcast({ type: 'SAVE_PROMPT_CANCEL', payload: {} });
    combatantsRef.current = resetList;
    setCombatants(resetList);
    resetList.forEach((c) => {
      if (c.isPc && c.peerId && !c.peerId.startsWith('bot_') && !c.hasFled && !c.isDead && c.hp > 0) {
        hostRef.current?.sendTo(c.peerId, { type: 'OPEN_DECLARATION_MODAL', payload: { round: nextRound } });
      }
    });
    botAutoTurnKeyRef.current = '';
    promptedSpellCastersRef.current.clear();
    setShowMonsterDeclModal(true);
    addLog(`[ASALTO ${nextRound}] Fase 1: Declaración de hechizos y retiradas (luego nueva iniciativa 1d6).`, 'sys-msg');
    if (devModeRef.current && devBotsAutoRef.current) {
      window.setTimeout(() => declareDevBotActions(true), 120);
    }
  };

  // =========================================================================
  // SECRET DEVELOPER MODE: PREFABRICATED 4-BOT PARTY
  // =========================================================================
  const hasDevBots = Object.keys(players).some((k) => k.startsWith('bot_'));

  const spawnDevBotParty = () => {
    const defs: {
      peerId: string;
      name: string;
      charClass: ConnectedPlayer['charClass'];
      hp: number;
      acAsc: number;
      acDesc: number;
      ba: number;
      speedFeet: number;
      saves: string;
      shieldBonus: number;
      attacks: Combatant['attacks'];
      spells: ConnectedPlayer['spells'];
      inventory: { n: string; w: number; equipped?: boolean }[];
    }[] = [
      {
        peerId: 'bot_guerrero',
        name: 'Alaric (Bot)',
        charClass: 'guerrero',
        hp: 9,
        acAsc: 16,
        acDesc: 3,
        ba: 1,
        speedFeet: 20,
        saves: 'M12 V13 P14 A15 H16',
        shieldBonus: 1,
        attacks: [{ name: 'Espada larga (1d8)', dmg: '1d8', count: 1, isMelee: true, isMissile: false, bonus: 1 }],
        spells: [],
        inventory: [
          { n: 'Espada larga', w: 60, equipped: true },
          { n: 'Cota de mallas', w: 400, equipped: true },
          { n: 'Escudo', w: 100, equipped: true },
        ],
      },
      {
        peerId: 'bot_clerigo',
        name: 'Sor Elena (Bot)',
        charClass: 'clerigo',
        hp: 7,
        acAsc: 15,
        acDesc: 4,
        ba: 0,
        speedFeet: 20,
        saves: 'M11 V12 P14 A16 H15',
        shieldBonus: 1,
        attacks: [{ name: 'Maza (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: false, bonus: 0 }],
        spells: [
          { id: 'bot_sp_chl', dbName: 'Curar heridas ligeras', displayName: 'Curar heridas ligeras', level: 1, school: 'divine', spent: false, isReversible: true, useReversed: false },
        ],
        inventory: [
          { n: 'Maza', w: 30, equipped: true },
          { n: 'Cota de escamas', w: 400, equipped: true },
          { n: 'Escudo', w: 100, equipped: true },
        ],
      },
      {
        peerId: 'bot_mago',
        name: 'Aldo (Bot)',
        charClass: 'mago',
        hp: 4,
        acAsc: 10,
        acDesc: 9,
        ba: 0,
        speedFeet: 40,
        saves: 'M13 V14 P13 A16 H15',
        shieldBonus: 0,
        attacks: [{ name: 'Daga (1d4)', dmg: '1d4', count: 1, isMelee: true, isMissile: false, bonus: 0 }],
        spells: [
          { id: 'bot_sp_pm', dbName: 'Proyectil mágico', displayName: 'Proyectil mágico', level: 1, school: 'arcane', spent: false, isReversible: false, useReversed: false },
        ],
        inventory: [{ n: 'Daga', w: 10, equipped: true }],
      },
      {
        peerId: 'bot_ladron',
        name: 'Kira (Bot)',
        charClass: 'ladron',
        hp: 5,
        acAsc: 12,
        acDesc: 7,
        ba: 0,
        speedFeet: 40,
        saves: 'M13 V14 P13 A16 H15',
        shieldBonus: 0,
        attacks: [
          { name: 'Arco corto (1d6)', dmg: '1d6', count: 1, isMelee: false, isMissile: true, bonus: 1 },
          { name: 'Espada corta (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: false, bonus: 0 },
        ],
        spells: [],
        inventory: [
          { n: 'Arco corto', w: 30, equipped: true },
          { n: 'Espada corta', w: 30, equipped: true },
          { n: 'Armadura de cuero', w: 200, equipped: true },
        ],
      },
    ];

    const nextPlayers: Record<string, ConnectedPlayer> = { ...playersRef.current };
    const nextCombatants: Combatant[] = combatantsRef.current.filter((c) => !(c.peerId && c.peerId.startsWith('bot_')));

    if (edition === '2026') {
      const humanPlayers = Object.values(nextPlayers).filter((p) => p.isConnected && !p.peerId.startsWith('bot_'));
      const usedPregenIds = getUsedPregenIds(humanPlayers, nextCombatants);
      const preferredOrder = [
        'qs_korag_fighter',
        'qs_varus_cleric',
        'qs_janari_magic_user',
        'qs_zorra_thief',
        'qs_besmar_dwarf',
        'qs_dragonfly_elf',
        'qs_erskine_halfling',
      ];
      const maxBotsNeeded = Math.max(0, 4 - humanPlayers.length);
      const picked = preferredOrder
        .filter((id) => !usedPregenIds.has(id))
        .map((id) => PREGEN_CHARACTERS.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p))
        .slice(0, maxBotsNeeded);

      if (picked.length === 0) {
        addLog('[DEV · 2026] El grupo ya está completo con jugadores humanos o no quedan pregenerados libres.', 'sys-msg');
        return;
      }

      picked.forEach((entry, idx) => {
        const ch = entry.buildCharacter('2026');
        const ac = calculateCharacterAC(ch);
        const enc = calculateCharacterEncumbrance(ch.coins, ch.equipment, ch.encumbranceMode, ch.selectedArmorName);
        const eff = getEffectiveAbilities(ch);
        const cbt = OSE.gCombat(ch.charClass, ch.level, '2026');
        const sv = OSE.gSave(ch.charClass, ch.level, '2026', ch.race || 'humano', eff.con);
        const wInfo = detectCharacterWeapons(ch);
        const peerId = `bot_${entry.id}`;
        const speed = entry.stats.mvCombat || enc.encounterFt || 20;
        const savesStr = `M${sv[0]} V${sv[1]} P${sv[2]} A${sv[3]} H${sv[4]}`;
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

        const sanBotLights = sanitizeLightState(ch);
        ch.torchActive = sanBotLights.torchActive;
        ch.torchTurns = sanBotLights.torchTurns;
        ch.lanternActive = sanBotLights.lanternActive;
        ch.lanternTurns = sanBotLights.lanternTurns;
        nextPlayers[peerId] = {
          peerId,
          name: `${entry.name} (Bot)`,
          charClass: ch.charClass,
          race: ch.race || 'humano',
          edition: '2026',
          level: ch.level,
          hp: ch.hp,
          maxHp: ch.maxHp,
          acAsc: ac.acAsc,
          acDesc: ac.acDesc,
          acDisplay: settings.acSystem === 'asc' ? ac.acAsc : ac.acDesc,
          acSystem: settings.acSystem,
          ba: cbt.b,
          saves: savesStr,
          speedFeet: speed,
          explorationSpeedFeet: enc.explorationFt || speed * 3,
          shieldBonus: ac.shieldApplied,
          fatigue: 0,
          weightMo: enc.totalWeightMo,
          isConnected: true,
          torchActive: sanBotLights.torchActive,
          torchTurns: sanBotLights.torchTurns,
          lanternActive: sanBotLights.lanternActive,
          lanternTurns: sanBotLights.lanternTurns,
          inventory: ch.equipment.map((eq) => ({ n: eq.name, w: eq.weight, equipped: eq.equipped })),
          spells: ch.spells,
          effects: ch.activeEffects || [],
          savedSnapshot: ch,
          portraitUrl: entry.portraitUrl,
        };
        const pos = gridCalRef.current.partySpawn
          ? findSpawnCellNear(nextCombatants, gridCalRef.current.partySpawn, gridCalRef.current)
          : getFreeCellPos(nextCombatants, 1, 1 + idx, gridCalRef.current);
        nextCombatants.push({
          id: `pc_${peerId}`,
          peerId,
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
          explorationSpeedFeet: enc.explorationFt || speed * 3,
          movementTotal: speed,
          movementRemaining: speed,
          movementSpentThisRound: 0,
          x: pos.x,
          y: pos.y,
          roundStartX: pos.x,
          roundStartY: pos.y,
          zone: 0,
          dist: 'Cuerpo a cuerpo',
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
          fullStats: { ts: savesStr },
          portraitUrl: entry.portraitUrl,
        });
      });

      setPlayers(nextPlayers);
      setCombatants(nextCombatants);
      addLog(`[DEV · 2026] Pregenerados del Quick-Start cargados con sus retratos: ${picked.map((p) => p.name).join(', ')}.`, 'sys-msg');
      return;
    }

    defs.forEach((d, idx) => {
      const botPlayerBase: ConnectedPlayer = {
        peerId: d.peerId,
        name: d.name,
        charClass: d.charClass,
        race: 'humano',
        edition,
        level: 1,
        hp: d.hp,
        maxHp: d.hp,
        acAsc: d.acAsc,
        acDesc: d.acDesc,
        acDisplay: settings.acSystem === 'asc' ? d.acAsc : d.acDesc,
        acSystem: settings.acSystem,
        ba: d.ba,
        saves: d.saves,
        speedFeet: d.speedFeet,
        explorationSpeedFeet: d.speedFeet * 3,
        shieldBonus: d.shieldBonus,
        fatigue: 0,
        weightMo: d.inventory.reduce((sum, it) => sum + it.w, 0),
        isConnected: true,
        torchActive: false,
        torchTurns: 0,
        lanternActive: false,
        lanternTurns: 0,
        inventory: d.inventory,
        spells: d.spells,
        effects: [],
      };
      const botSnap = buildCharacterFromConnectedPlayer(botPlayerBase, edition);
      nextPlayers[d.peerId] = {
        ...botPlayerBase,
        savedSnapshot: botSnap,
      };
      const pos = gridCalRef.current.partySpawn
        ? findSpawnCellNear(nextCombatants, gridCalRef.current.partySpawn, gridCalRef.current)
        : getFreeCellPos(nextCombatants, 1, 1 + idx, gridCalRef.current);
      nextCombatants.push({
        id: `pc_${d.peerId}`,
        peerId: d.peerId,
        name: d.name,
        isPc: true,
        isRevealed: true,
        hp: d.hp,
        maxHp: d.hp,
        ac: d.acAsc,
        thac0Bonus: d.ba,
        morale: 12,
        attacks: d.attacks,
        selectedAttackIdx: 0,
        spells: (d.spells || []).map((s) => s.displayName),
        speedFeet: d.speedFeet,
        explorationSpeedFeet: d.speedFeet * 3,
        movementTotal: d.speedFeet,
        movementRemaining: d.speedFeet,
        movementSpentThisRound: 0,
        x: pos.x,
        y: pos.y,
        roundStartX: pos.x,
        roundStartY: pos.y,
        zone: 0,
        dist: 'Cuerpo a cuerpo',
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
        shieldBonus: d.shieldBonus,
        autoRetreatBonus: false,
        lootItems: [],
        fullStats: { ts: d.saves },
      });
    });

    setPlayers(nextPlayers);
    setCombatants(nextCombatants);
    addLog('[DEV] Grupo de 4 bots conectado y posicionado en el tablero.', 'sys-msg');
  };

  const removeDevBots = () => {
    setPlayers((prev) => {
      const copy = { ...prev };
      for (const k of Object.keys(copy)) {
        if (k.startsWith('bot_')) delete copy[k];
      }
      return copy;
    });
    setPlayerDecls((prev) => {
      const copy = { ...prev };
      for (const k of Object.keys(copy)) {
        if (k.startsWith('bot_')) delete copy[k];
      }
      return copy;
    });
    setCombatants((prev) => prev.filter((c) => !(c.peerId && c.peerId.startsWith('bot_'))));
    addLog('[DEV] Grupo de bots desconectado y retirado.', 'sys-msg');
  };

  const syncBotPlayerHp = (peerId: string | null | undefined, newHp: number) => {
    if (!peerId || !peerId.startsWith('bot_')) return;
    setPlayers((prev) => {
      const target = prev[peerId];
      if (!target || target.hp === newHp) return prev;
      return { ...prev, [peerId]: { ...target, hp: newHp } };
    });
  };

  const giveItemToPlayer = (peerId: string, itemName: string, weight: number) => {
    const cleanName = itemName.trim();
    if (!cleanName) return;
    const coinBundle = parseCoinBundle(cleanName);
    if (coinBundle) {
      (['mp', 'mo', 'me', 'ml', 'mc'] as const).forEach((ck) => {
        const amt = coinBundle[ck] || 0;
        if (amt > 0) giveCoinsToPlayer(peerId, amt, ck);
      });
      return;
    }
    const existing = playersRef.current[peerId];
    if (existing) {
      const baseChar = buildCharacterFromConnectedPlayer(existing, edition);
      const nextEq = [
        ...baseChar.equipment,
        { id: `eq_dm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: cleanName, weight: Number(weight) || 0, equipped: true },
      ];
      const nextTorchTurns = /\bantorchas?\b/i.test(cleanName) && baseChar.torchTurns <= 0 ? 6 : baseChar.torchTurns;
      const nextChar: CharacterState = { ...baseChar, equipment: nextEq, torchTurns: nextTorchTurns };
      const enc = calculateCharacterEncumbrance(nextChar.coins, nextEq, nextChar.encumbranceMode, nextChar.selectedArmorName);
      setPlayers((prev) => {
        const cur = prev[peerId];
        if (!cur) return prev;
        return {
          ...prev,
          [peerId]: {
            ...cur,
            torchTurns: nextTorchTurns,
            weightMo: enc.totalWeightMo,
            speedFeet: enc.encounterFt,
            explorationSpeedFeet: enc.explorationFt,
            inventory: nextEq.map((it) => ({ n: it.name, w: it.weight, equipped: it.equipped })),
            savedSnapshot: nextChar,
          },
        };
      });
      setCombatants((prev) =>
        prev.map((c) =>
          c.peerId === peerId
            ? { ...c, speedFeet: enc.encounterFt, explorationSpeedFeet: enc.explorationFt, movementTotal: enc.encounterFt }
            : c
        )
      );
    }
    if (!peerId.startsWith('bot_')) {
      hostRef.current?.sendTo(peerId, { type: 'GIVE_ITEM', payload: { name: cleanName, weight: Number(weight) || 0 } });
    }
  };

  const giveCoinsToPlayer = (peerId: string, amount: number, coinType: 'mo' | 'mp' | 'me' | 'ml' | 'mc') => {
    const amt = Math.max(0, Math.round(amount || 0));
    if (amt <= 0) return;
    const existing = playersRef.current[peerId];
    if (existing) {
      const baseChar = buildCharacterFromConnectedPlayer(existing, edition);
      const nextCoins = { ...baseChar.coins, [coinType]: (baseChar.coins[coinType] || 0) + amt };
      const nextChar: CharacterState = { ...baseChar, coins: nextCoins };
      const enc = calculateCharacterEncumbrance(nextCoins, nextChar.equipment, nextChar.encumbranceMode, nextChar.selectedArmorName);
      setPlayers((prev) => {
        const cur = prev[peerId];
        if (!cur) return prev;
        return {
          ...prev,
          [peerId]: {
            ...cur,
            weightMo: enc.totalWeightMo,
            speedFeet: enc.encounterFt,
            explorationSpeedFeet: enc.explorationFt,
            savedSnapshot: nextChar,
          },
        };
      });
      setCombatants((prev) =>
        prev.map((c) =>
          c.peerId === peerId
            ? { ...c, speedFeet: enc.encounterFt, explorationSpeedFeet: enc.explorationFt, movementTotal: enc.encounterFt }
            : c
        )
      );
    }
    if (!peerId.startsWith('bot_')) {
      hostRef.current?.sendTo(peerId, { type: 'GIVE_ITEM', payload: { asCoinsMo: amt, coinType } });
    }
  };

  const applyDmSheetEdit = (peerId: string, nextChar: CharacterState, logMsg?: string) => {
    const ed: RuleEdition = nextChar.edition || edition;
    const prevPlayer = playersRef.current[peerId];
    const prevHp = prevPlayer ? prevPlayer.hp : nextChar.hp;
    const useDd = Boolean(houseRules2026Ref.current.deathsDoor);
    const minHp = useDd ? -10 : 0;

    const sanLights = sanitizeLightState(nextChar);
    const sanitizedChar: CharacterState = {
      ...nextChar,
      edition: ed,
      torchActive: sanLights.torchActive,
      torchTurns: sanLights.torchTurns,
      lanternActive: sanLights.lanternActive,
      lanternTurns: sanLights.lanternTurns,
    };

    const eff = getEffectiveAbilities(sanitizedChar);
    const combatStats = OSE.gCombat(sanitizedChar.charClass, sanitizedChar.level, ed);
    const savesArr = OSE.gSave(sanitizedChar.charClass, sanitizedChar.level, ed, sanitizedChar.race || 'humano', eff.con);
    const savesStr = `M${savesArr[0]} V${savesArr[1]} P${savesArr[2]} A${savesArr[3]} H${savesArr[4]}`;
    const acInfo = calculateCharacterAC(sanitizedChar);
    const encInfo = calculateCharacterEncumbrance(
      sanitizedChar.coins,
      sanitizedChar.equipment,
      sanitizedChar.encumbranceMode,
      sanitizedChar.selectedArmorName
    );
    const nextHp = Math.max(minHp, Math.round(sanitizedChar.hp));
    const nextMaxHp = Math.max(1, Math.round(sanitizedChar.maxHp));
    const nowDead = useDd ? nextHp <= -10 : nextHp <= 0;
    const nowAtDeathsDoor = useDd && nextHp <= 0 && nextHp > -10;
    const nextSpeed = encInfo.encounterFt;

    const normalizedChar: CharacterState = {
      ...sanitizedChar,
      hp: nextHp,
      maxHp: nextMaxHp,
      title: sanitizedChar.title || getClassTitle(sanitizedChar.charClass, sanitizedChar.level, ed),
    };

    setPlayers((prev) => {
      const existing = prev[peerId];
      if (!existing) return prev;
      return {
        ...prev,
        [peerId]: {
          ...existing,
          name: normalizedChar.name,
          charClass: normalizedChar.charClass,
          race: normalizedChar.race,
          edition: ed,
          level: normalizedChar.level,
          hp: nextHp,
          maxHp: nextMaxHp,
          acAsc: acInfo.acAsc,
          acDesc: acInfo.acDesc,
          acDisplay: settings.acSystem === 'asc' ? acInfo.acAsc : acInfo.acDesc,
          ba: combatStats.b,
          saves: savesStr,
          speedFeet: nextSpeed,
          explorationSpeedFeet: encInfo.explorationFt,
          shieldBonus: acInfo.shieldApplied,
          weightMo: encInfo.totalWeightMo,
          inventory: normalizedChar.equipment.map((it) => ({
            n: it.name,
            w: it.weight,
            equipped: it.equipped,
          })),
          spells: normalizedChar.spells,
          effects: normalizedChar.activeEffects || [],
          torchActive: sanLights.torchActive,
          torchTurns: sanLights.torchTurns,
          lanternActive: sanLights.lanternActive,
          lanternTurns: sanLights.lanternTurns,
          savedSnapshot: normalizedChar,
        },
      };
    });

    setCombatants((prev) =>
      prev.map((c) => {
        if (c.peerId !== peerId) return c;
        const cap =
          c.plannedAction?.type === 'spell' || c.plannedAction?.type === 'turn_undead'
            ? 0
            : c.plannedAction?.type === 'flee' || c.isFleeing
              ? encInfo.explorationFt
              : c.plannedAction?.type === 'retreat'
                ? Math.floor(nextSpeed / 2)
                : nextSpeed;
        return {
          ...c,
          name: normalizedChar.name,
          hp: nextHp,
          maxHp: nextMaxHp,
          ac: acInfo.acAsc,
          thac0Bonus: combatStats.b,
          shieldBonus: acInfo.shieldApplied,
          isDead: nowDead,
          isAtDeathsDoor: nowAtDeathsDoor,
          isStabilized: nextHp > 0 || nowDead ? false : c.isStabilized,
          speedFeet: nextSpeed,
          explorationSpeedFeet: encInfo.explorationFt,
          movementTotal: nextSpeed,
          movementRemaining: Math.max(0, cap - c.movementSpentThisRound),
          effects: normalizedChar.activeEffects || [],
          spells: normalizedChar.spells.map((s) => s.displayName),
          fullStats: { ...c.fullStats, ts: savesStr },
        };
      })
    );

    if (!peerId.startsWith('bot_')) {
      hostRef.current?.sendTo(peerId, {
        type: 'DM_APPLY_SHEET_EDIT',
        payload: {
          patch: normalizedChar,
          message: `Nivel ${normalizedChar.level} · ${nextHp}/${nextMaxHp} PG · ${normalizedChar.spells.length} conjuro(s).`,
        },
      });
      if ((!useDd && prevHp > 0 && nowDead) || (useDd && prevHp > -10 && nowDead)) {
        hostRef.current?.sendTo(peerId, { type: 'PC_DEATH', payload: {} });
      } else if (prevHp <= 0 && nextHp > 0) {
        hostRef.current?.sendTo(peerId, { type: 'PC_REVIVED', payload: { newHp: nextHp } });
      }
    }

    if (logMsg) {
      addLog(logMsg, 'sys-msg');
    }
  };

  const applyEffectToPlayer = (
    peerId: string,
    effect: ActiveEffect,
    conditions?: { sleep?: boolean; paralyze?: boolean; petrify?: boolean; flee?: boolean },
    logMsg?: string
  ) => {
    const existing = playersRef.current[peerId];
    if (!existing) return;
    const baseChar = buildCharacterFromConnectedPlayer(existing, editionRef.current);
    const oldEffects = existing.effects || baseChar.activeEffects || [];
    const oldMods = calculateEffectModifiers(oldEffects);
    const normalizedEff: ActiveEffect = {
      ...effect,
      id: effect.id || `eff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    const nextEffects = [
      ...oldEffects.filter((e) => e.name.toLowerCase() !== normalizedEff.name.toLowerCase()),
      normalizedEff,
    ];
    const newMods = calculateEffectModifiers(nextEffects);
    const nextChar: CharacterState = { ...baseChar, activeEffects: nextEffects };
    const acInfo = calculateCharacterAC(nextChar);
    const isBot = peerId.startsWith('bot_');
    const nextBa = isBot ? existing.ba + (newMods.atk - oldMods.atk) : existing.ba;

    setPlayers((prev) => {
      const cur = prev[peerId];
      if (!cur) return prev;
      return {
        ...prev,
        [peerId]: {
          ...cur,
          effects: nextEffects,
          acAsc: acInfo.acAsc,
          acDesc: acInfo.acDesc,
          acDisplay: settings.acSystem === 'asc' ? acInfo.acAsc : acInfo.acDesc,
          shieldBonus: acInfo.shieldApplied,
          ba: nextBa,
          ...(conditions?.sleep ? { isAsleep: true, sleepTurnsLeft: normalizedEff.duration || 16 } : {}),
          savedSnapshot: nextChar,
        },
      };
    });
    setCombatants((prev) =>
      prev.map((c) =>
        c.peerId === peerId
          ? {
              ...c,
              effects: nextEffects,
              ac: acInfo.acAsc,
              shieldBonus: acInfo.shieldApplied,
              thac0Bonus: nextBa,
              ...(conditions?.sleep ? { isAsleep: true } : {}),
              ...(conditions?.paralyze ? { isParalyzed: true } : {}),
              ...(conditions?.petrify ? { isPetrified: true } : {}),
              ...(conditions?.flee ? { isFleeing: true } : {}),
            }
          : c
      )
    );
    if (!isBot) {
      hostRef.current?.sendTo(peerId, { type: 'APPLY_EFFECT', payload: normalizedEff });
      if (conditions?.sleep) {
        hostRef.current?.sendTo(peerId, { type: 'FORCE_SLEEP', payload: { turns: normalizedEff.duration || 16 } });
      }
    }
    if (logMsg) {
      addLog(logMsg, 'sys-msg');
    }
  };

  const removeEffectFromPlayer = (peerId: string, effectId: string, effectName?: string) => {
    const existing = playersRef.current[peerId];
    if (!existing) return;
    const baseChar = buildCharacterFromConnectedPlayer(existing, editionRef.current);
    const oldEffects = existing.effects || baseChar.activeEffects || [];
    const oldMods = calculateEffectModifiers(oldEffects);
    const targetNameLower = (effectName || '').toLowerCase();
    const nextEffects = oldEffects.filter((e) => {
      if (effectId && e.id === effectId) return false;
      if (!effectId && targetNameLower && e.name.toLowerCase() === targetNameLower) return false;
      return true;
    });
    const newMods = calculateEffectModifiers(nextEffects);
    const nextChar: CharacterState = { ...baseChar, activeEffects: nextEffects };
    const acInfo = calculateCharacterAC(nextChar);
    const isBot = peerId.startsWith('bot_');
    const nextBa = isBot ? existing.ba + (newMods.atk - oldMods.atk) : existing.ba;
    const removedSleep = /dormid/i.test(targetNameLower);
    const removedParalyze = /paraliz/i.test(targetNameLower);
    const removedPetrify = /petrif/i.test(targetNameLower);

    setPlayers((prev) => {
      const cur = prev[peerId];
      if (!cur) return prev;
      return {
        ...prev,
        [peerId]: {
          ...cur,
          effects: nextEffects,
          acAsc: acInfo.acAsc,
          acDesc: acInfo.acDesc,
          acDisplay: settings.acSystem === 'asc' ? acInfo.acAsc : acInfo.acDesc,
          shieldBonus: acInfo.shieldApplied,
          ba: nextBa,
          ...(removedSleep ? { isAsleep: false, sleepTurnsLeft: 0 } : {}),
          savedSnapshot: nextChar,
        },
      };
    });
    setCombatants((prev) =>
      prev.map((c) =>
        c.peerId === peerId
          ? {
              ...c,
              effects: nextEffects,
              ac: acInfo.acAsc,
              shieldBonus: acInfo.shieldApplied,
              thac0Bonus: nextBa,
              ...(removedSleep ? { isAsleep: false } : {}),
              ...(removedParalyze ? { isParalyzed: false } : {}),
              ...(removedPetrify ? { isPetrified: false } : {}),
            }
          : c
      )
    );
    if (!isBot) {
      hostRef.current?.sendTo(peerId, { type: 'REMOVE_EFFECT', payload: { id: effectId, name: effectName } });
    }
    addLog(`[EFECTO · ${existing.name}] Eliminado «${effectName || effectId}».`, 'sys-msg');
  };

  const applyEffectToMonsterCombatant = (
    combatantId: string,
    effect: ActiveEffect,
    conditions?: { sleep?: boolean; paralyze?: boolean; petrify?: boolean; flee?: boolean }
  ) => {
    const normalizedEff: ActiveEffect = {
      ...effect,
      id: effect.id || `eff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    };
    setCombatants((prev) =>
      prev.map((c) => {
        if (c.id !== combatantId) return c;
        const nextEffects = [
          ...(c.effects || []).filter((e) => e.name.toLowerCase() !== normalizedEff.name.toLowerCase()),
          normalizedEff,
        ];
        return {
          ...c,
          effects: nextEffects,
          ...(conditions?.sleep ? { isAsleep: true } : {}),
          ...(conditions?.paralyze ? { isParalyzed: true } : {}),
          ...(conditions?.petrify ? { isPetrified: true } : {}),
          ...(conditions?.flee ? { isFleeing: true } : {}),
        };
      })
    );
  };

  const removeEffectFromMonsterCombatant = (combatantId: string, effectId: string, effectName?: string) => {
    const targetNameLower = (effectName || '').toLowerCase();
    setCombatants((prev) =>
      prev.map((c) => {
        if (c.id !== combatantId) return c;
        const nextEffects = (c.effects || []).filter((e) => e.id !== effectId);
        return {
          ...c,
          effects: nextEffects,
          ...(/dormid/i.test(targetNameLower) ? { isAsleep: false } : {}),
          ...(/paraliz/i.test(targetNameLower) ? { isParalyzed: false } : {}),
          ...(/petrif/i.test(targetNameLower) ? { isPetrified: false } : {}),
        };
      })
    );
    if (effectName) {
      const nm = combatantsRef.current.find((c) => c.id === combatantId)?.name || 'Enemigo';
      addLog(`[EFECTO · ${nm}] Eliminado «${effectName}».`, 'sys-msg');
    }
  };

  const togglePlayerLight = (pl: ConnectedPlayer, kind: 'torch' | 'lantern') => {
    const baseChar = buildCharacterFromConnectedPlayer(pl, edition);
    const counts = getLightInventoryCounts(baseChar.equipment);
    const isTorch = kind === 'torch';

    if (isTorch) {
      if (!counts.hasTorch) {
        setDialog({
          title: 'SIN ANTORCHAS',
          message: `${pl.name} no lleva ninguna antorcha en su equipo.`,
          mode: 'alert',
        });
        return;
      }
      if (!baseChar.torchActive && baseChar.torchTurns <= 0) {
        // Prepare a fresh torch from the stack (it will be consumed when reaching 0T)
        const nextChar: CharacterState = { ...baseChar, torchActive: true, torchTurns: 6 };
        applyDmSheetEdit(pl.peerId, nextChar, `[LUZ · ${pl.name}] Antorcha nueva encendida (6T).`);
        return;
      }
      const nextActive = !baseChar.torchActive;
      const patch: Partial<CharacterState> = { torchActive: nextActive };
      setPlayers((prev) => {
        const cur = prev[pl.peerId];
        if (!cur) return prev;
        return {
          ...prev,
          [pl.peerId]: {
            ...cur,
            torchActive: nextActive,
            savedSnapshot: cur.savedSnapshot ? { ...cur.savedSnapshot, ...patch } : cur.savedSnapshot,
          },
        };
      });
      if (!pl.peerId.startsWith('bot_')) {
        hostRef.current?.sendTo(pl.peerId, { type: 'DM_APPLY_SHEET_EDIT', payload: { patch, silent: true } });
      }
      addLog(`[LUZ · ${pl.name}] Antorcha ${nextActive ? `encendida (${baseChar.torchTurns}T)` : 'apagada'} por el Árbitro.`, 'sys-msg');
      return;
    }

    if (!counts.hasLantern) {
      setDialog({
        title: 'SIN LINTERNA',
        message: `${pl.name} no lleva ninguna linterna en su equipo.`,
        mode: 'alert',
      });
      return;
    }
    if (!baseChar.lanternActive && baseChar.lanternTurns <= 0) {
      if (!counts.hasOil) {
        setDialog({
          title: 'LINTERNA SIN ACEITE',
          message: `${pl.name} tiene la linterna vacía y no lleva frascos de aceite en su equipo.`,
          mode: 'alert',
        });
        return;
      }
      const consumed = consumeOilFlaskItem(baseChar.equipment, 1);
      if (consumed.deducted <= 0) return;
      const nextChar: CharacterState = {
        ...baseChar,
        equipment: consumed.next,
        lanternActive: true,
        lanternTurns: 24,
      };
      applyDmSheetEdit(
        pl.peerId,
        nextChar,
        `[LUZ · ${pl.name}] 1 frasco de aceite consumido para rellenar y encender la linterna (24T).`
      );
      return;
    }
    const nextActive = !baseChar.lanternActive;
    const patch: Partial<CharacterState> = { lanternActive: nextActive };
    setPlayers((prev) => {
      const cur = prev[pl.peerId];
      if (!cur) return prev;
      return {
        ...prev,
        [pl.peerId]: {
          ...cur,
          lanternActive: nextActive,
          savedSnapshot: cur.savedSnapshot ? { ...cur.savedSnapshot, ...patch } : cur.savedSnapshot,
        },
      };
    });
    if (!pl.peerId.startsWith('bot_')) {
      hostRef.current?.sendTo(pl.peerId, { type: 'DM_APPLY_SHEET_EDIT', payload: { patch, silent: true } });
    }
    addLog(`[LUZ · ${pl.name}] Linterna ${nextActive ? `encendida (${baseChar.lanternTurns}T)` : 'apagada'} por el Árbitro.`, 'sys-msg');
  };

  const quickLevelUpPlayer = (pl: ConnectedPlayer) => {
    const ed: RuleEdition = pl.savedSnapshot?.edition || pl.edition || edition;
    const baseChar = buildCharacterFromConnectedPlayer(pl, ed);
    const meta = getClassMeta(baseChar.charClass, ed);
    const maxLvl = Math.max(1, meta?.maxLevel || 14);
    if (baseChar.level >= maxLvl) {
      setDialog({
        title: 'NIVEL MÁXIMO',
        message: `${pl.name} ya ha alcanzado el nivel máximo permitido para ${meta?.label || baseChar.charClass} (Nv ${maxLvl}) en esta edición.`,
        mode: 'alert',
      });
      return;
    }

    const nextLevel = Math.min(maxLvl, (baseChar.level || 1) + 1);
    const eff = getEffectiveAbilities(baseChar);
    const hd = OSE.gHD(baseChar.charClass, ed);
    const conMod = OSE.gM(eff.con);
    const gained =
      nextLevel <= 9
        ? Math.max(1, rollDiceFormula(`1d${hd}`).total + conMod)
        : baseChar.charClass === 'mago' || baseChar.charClass === 'ladron'
          ? 1
          : 2;
    const nextMaxHp = Math.max(1, baseChar.maxHp + gained);
    const nextHp = baseChar.hp > 0 ? Math.min(nextMaxHp, baseChar.hp + gained) : baseChar.hp;

    applyDmSheetEdit(
      pl.peerId,
      {
        ...baseChar,
        level: nextLevel,
        title: getClassTitle(baseChar.charClass, nextLevel, ed),
        maxHp: nextMaxHp,
        hp: nextHp,
        hpHistory: { ...(baseChar.hpHistory || {}), [nextLevel]: gained },
      },
      `[SUBIDA DE NIVEL] ${pl.name} sube a Nv ${nextLevel} (+${gained} PG máx → ${nextHp}/${nextMaxHp} PG).`
    );
  };

  const markBotSpellSpent = (peerId: string | null | undefined, spellName: string) => {
    if (!peerId || !peerId.startsWith('bot_')) return;
    const spKey = stripAccents(spellName);
    setPlayers((prev) => {
      const botP = prev[peerId];
      if (!botP || !botP.spells) return prev;
      let marked = false;
      const nextSpells = botP.spells.map((sp) => {
        if (!marked && !sp.spent && stripAccents(sp.displayName || sp.dbName).includes(spKey)) {
          marked = true;
          return { ...sp, spent: true };
        }
        return sp;
      });
      if (!marked) return prev;
      return { ...prev, [peerId]: { ...botP, spells: nextSpells } };
    });
  };

  const botHasUnspentSpell = (peerId: string | null | undefined, matchRegex: RegExp): string | null => {
    if (!peerId) return null;
    const botP = playersRef.current[peerId];
    if (!botP || !botP.spells) return null;
    const found = botP.spells.find((sp) => !sp.spent && matchRegex.test(stripAccents(sp.displayName || sp.dbName)));
    return found ? found.displayName || found.dbName : null;
  };

  const chooseBotAction = (
    bot: Combatant,
    allList: Combatant[],
    respectDecl?: CombatDeclaration | null
  ): { decl: CombatDeclaration; action: PlannedAction | null; label: string; moveGoal: 'melee' | 'missile' | 'stay' | 'retreat' } => {
    const pid = bot.peerId || '';
    const livingEnemies = allList.filter((c) => !c.isPc && !c.isNpcAlly && Boolean(c.isRevealed) && !c.isDead && c.hp > 0);
    const livingAllies = allList.filter((c) => c.isPc && !c.isDead && c.hp > 0);
    const sortedEnemies = [...livingEnemies].sort(
      (a, b) => getChebyshevFeet(bot, a, gridCal) - getChebyshevFeet(bot, b, gridCal)
    );
    const closestEnemy = sortedEnemies[0] || null;
    const distFt = closestEnemy ? getChebyshevFeet(bot, closestEnemy, gridCal) : 999;
    const woundedAllies = livingAllies
      .filter((a) => a.hp < a.maxHp * 0.7)
      .sort((a, b) => a.hp / Math.max(1, a.maxHp) - b.hp / Math.max(1, b.maxHp));
    const healthyOtherAllyExists = livingAllies.some((a) => a.id !== bot.id && a.hp > a.maxHp * 0.35);

    // Pick weakened enemy within missile/spell range to finish targets efficiently
    const pickPriorityTarget = (candidates: Combatant[]) => {
      if (candidates.length === 0) return null;
      return [...candidates].sort((a, b) => {
        const aLow = a.hp <= 3 ? 0 : 1;
        const bLow = b.hp <= 3 ? 0 : 1;
        if (aLow !== bLow) return aLow - bLow;
        return getChebyshevFeet(bot, a, gridCal) - getChebyshevFeet(bot, b, gridCal);
      })[0];
    };

    // Stamp targetLockedAt whenever bots lock a target
    const ts = Date.now();
    // Respect explicit already-declared spell during turn execution
    if (respectDecl?.type === 'spell' && respectDecl.spellName) {
      const spName = respectDecl.spellName;
      const isHeal = /curar/i.test(stripAccents(spName));
      const isSleep = /dormir/i.test(stripAccents(spName));
      if (isHeal) {
        const target = woundedAllies[0] || livingAllies[0] || bot;
        return {
          decl: respectDecl,
          action: { type: 'spell', spellName: spName, effectKind: 'heal', targetId: target.id, targetName: target.name, targetLockedAt: ts },
          label: `lanza ${spName} sobre ${target.name}`,
          moveGoal: 'stay',
        };
      }
      if (isSleep) {
        return {
          decl: respectDecl,
          action: { type: 'spell', spellName: spName, effectKind: 'sleep' },
          label: `lanza ${spName} en área`,
          moveGoal: 'stay',
        };
      }
      const target = pickPriorityTarget(livingEnemies);
      return {
        decl: respectDecl,
        action: target
          ? { type: 'spell', spellName: spName, effectKind: 'damage', targetId: target.id, targetName: target.name, targetLockedAt: ts }
          : { type: 'spell', spellName: spName, effectKind: 'utility' },
        label: target ? `lanza ${spName} → ${target.name}` : `lanza ${spName}`,
        moveGoal: 'stay',
      };
    }
    if (respectDecl?.type === 'retreat' || respectDecl?.type === 'flee') {
      return {
        decl: respectDecl,
        action: { type: respectDecl.type },
        label: respectDecl.type === 'flee' ? 'huye del combate' : 'se retira defensivamente',
        moveGoal: 'retreat',
      };
    }

    // 1. Cleric: prioritize healing most-wounded ally if spell slot available
    if (pid === 'bot_clerigo') {
      const healSpell = botHasUnspentSpell(pid, /curar/);
      if (healSpell && woundedAllies.length > 0) {
        const wounded = woundedAllies[0];
        return {
          decl: { type: 'spell', spellName: healSpell, charName: bot.name },
          action: { type: 'spell', spellName: healSpell, effectKind: 'heal', targetId: wounded.id, targetName: wounded.name, targetLockedAt: ts },
          label: `lanza ${healSpell} sobre ${wounded.name}`,
          moveGoal: 'stay',
        };
      }
      if (bot.hp <= 2 && healthyOtherAllyExists) {
        return {
          decl: { type: 'retreat', charName: bot.name },
          action: { type: 'retreat' },
          label: 'se retira defensivamente',
          moveGoal: 'retreat',
        };
      }
    }

    // 2. Magic-User: retreat if threatened at low HP, else cast unspent offensive spell, else dagger
    if (pid === 'bot_mago') {
      if (distFt <= gridCal.scaleFeet * 1.5 && bot.hp <= 2 && livingEnemies.length > 0) {
        return {
          decl: { type: 'retreat', charName: bot.name },
          action: { type: 'retreat' },
          label: 'retrocede fuera de melé',
          moveGoal: 'retreat',
        };
      }
      const sleepSpell = botHasUnspentSpell(pid, /dormir/);
      if (sleepSpell && livingEnemies.length >= 2) {
        return {
          decl: { type: 'spell', spellName: sleepSpell, charName: bot.name },
          action: { type: 'spell', spellName: sleepSpell, effectKind: 'sleep' },
          label: `lanza ${sleepSpell} en área`,
          moveGoal: 'stay',
        };
      }
      const boltSpell = botHasUnspentSpell(pid, /proyectil/);
      if (boltSpell && livingEnemies.length > 0) {
        const target = pickPriorityTarget(livingEnemies)!;
        return {
          decl: { type: 'spell', spellName: boltSpell, charName: bot.name },
          action: { type: 'spell', spellName: boltSpell, effectKind: 'damage', targetId: target.id, targetName: target.name, targetLockedAt: ts },
          label: `lanza ${boltSpell} → ${target.name}`,
          moveGoal: 'stay',
        };
      }
      if (closestEnemy) {
        const dagger = bot.attacks[0];
        return {
          decl: { type: 'attack', charName: bot.name },
          action: {
            type: 'melee',
            weaponName: dagger.name,
            targetId: closestEnemy.id,
            targetName: closestEnemy.name,
            dmgFormula: dagger.dmg,
            count: 1,
            ba: bot.thac0Bonus + (dagger.bonus || 0),
            targetLockedAt: ts,
          },
          label: `ataca con ${dagger.name} → ${closestEnemy.name}`,
          moveGoal: 'melee',
        };
      }
    }

    // 3. Thief: kite with short bow if safe distance, sword in melee, retreat if 1 HP
    if (pid === 'bot_ladron') {
      if (bot.hp <= 1 && healthyOtherAllyExists && livingEnemies.length > 0) {
        return {
          decl: { type: 'retreat', charName: bot.name },
          action: { type: 'retreat' },
          label: 'se retira defensivamente',
          moveGoal: 'retreat',
        };
      }
      if (closestEnemy) {
        if (distFt > gridCal.scaleFeet * 1.5) {
          const bow = bot.attacks[0];
          const target = pickPriorityTarget(sortedEnemies) || closestEnemy;
          return {
            decl: { type: 'attack', charName: bot.name },
            action: {
              type: 'missile',
              weaponName: bow.name,
              targetId: target.id,
              targetName: target.name,
              dmgFormula: bow.dmg,
              count: 1,
              ba: bot.thac0Bonus + (bow.bonus || 0),
              targetLockedAt: ts,
            },
            label: `dispara ${bow.name} → ${target.name}`,
            moveGoal: 'missile',
          };
        }
        const sword = bot.attacks[1] || bot.attacks[0];
        return {
          decl: { type: 'attack', charName: bot.name },
          action: {
            type: 'melee',
            weaponName: sword.name,
            targetId: closestEnemy.id,
            targetName: closestEnemy.name,
            dmgFormula: sword.dmg,
            count: 1,
            ba: bot.thac0Bonus + (sword.bonus || 0),
            targetLockedAt: ts,
          },
          label: `ataca con ${sword.name} → ${closestEnemy.name}`,
          moveGoal: 'melee',
        };
      }
    }

    // 4. Fighter (and Cleric fallback): retreat only when critically low, else melee closest enemy
    if (pid === 'bot_guerrero' && bot.hp <= Math.max(1, Math.floor(bot.maxHp * 0.25)) && healthyOtherAllyExists && livingEnemies.length > 0) {
      return {
        decl: { type: 'retreat', charName: bot.name },
        action: { type: 'retreat' },
        label: 'se retira defensivamente',
        moveGoal: 'retreat',
      };
    }

    if (!closestEnemy) {
      return { decl: { type: 'attack', charName: bot.name }, action: null, label: 'en guardia', moveGoal: 'stay' };
    }
    const atk = bot.attacks[0];
    return {
      decl: { type: 'attack', charName: bot.name },
      action: {
        type: 'melee',
        weaponName: atk.name,
        targetId: closestEnemy.id,
        targetName: closestEnemy.name,
        dmgFormula: atk.dmg,
        count: atk.count || 1,
        ba: bot.thac0Bonus + (atk.bonus || 0),
        targetLockedAt: ts,
      },
      label: `ataca con ${atk.name} → ${closestEnemy.name}`,
      moveGoal: 'melee',
    };
  };

  const declareDevBotActions = (withLog = true) => {
    const list = combatantsRef.current;
    const livingBots = list.filter(
      (c) => c.peerId?.startsWith('bot_') && !c.isDead && !c.hasFled && c.hp > 0 && !c.isAsleep && !c.isParalyzed && !c.isPetrified
    );
    if (livingBots.length === 0) return;

    const newDecls: Record<string, CombatDeclaration> = {};
    const plannedById: Record<string, PlannedAction | null> = {};
    const notes: string[] = [];

    for (const bot of livingBots) {
      const pid = bot.peerId!;
      const decision = chooseBotAction(bot, list, null);
      newDecls[pid] = decision.decl;
      plannedById[bot.id] = decision.action;
      notes.push(`${bot.name}: ${decision.label}`);
    }

    setPlayerDecls((prev) => ({ ...prev, ...newDecls }));
    setCombatants((prev) =>
      prev.map((c) => {
        if (!(c.id in plannedById) || !c.peerId) return c;
        const d = newDecls[c.peerId];
        const movLimit =
          d?.type === 'spell'
            ? 0
            : d?.type === 'retreat'
              ? Math.floor(c.movementTotal / 2)
              : d?.type === 'flee'
                ? getCombatantExplorationSpeed(c)
                : c.movementTotal;
        return {
          ...c,
          plannedAction: plannedById[c.id],
          movementRemaining: d?.type === 'flee' ? movLimit : Math.min(c.movementRemaining, movLimit),
        };
      })
    );
    if (withLog && notes.length > 0) {
      addLog(`[BOTS · DECLARACIÓN] ${notes.join(' | ')}`, 'sys-msg');
    }
  };

  const executeDevBotTurns = (withLog = true, overrideList?: Combatant[]): Combatant[] => {
    const activeCal = gridCalRef.current;
    const cw = Math.max(12, activeCal.cellWidthPx || 40);
    const ch = Math.max(12, activeCal.lockAspect ? cw : activeCal.cellHeightPx || cw);
    const ox = activeCal.originOffsetX || 0;
    const oy = activeCal.originOffsetY || 0;
    const scaleFt = activeCal.scaleFeet || 10;
    const maxCols = Math.max(2, activeCal.gridColumns || 40);
    const maxRows = Math.max(2, activeCal.gridRows || 40);

    const canBotStep = (fromCol: number, fromRow: number, toCol: number, toRow: number, gridSize?: number): boolean => {
      if (toCol < 0 || toRow < 0 || toCol >= maxCols || toRow >= maxRows) return false;
      const fx = ox + (fromCol + 0.5) * cw;
      const fy = oy + (fromRow + 0.5) * ch;
      const tx = ox + (toCol + 0.5) * cw;
      const ty = oy + (toRow + 0.5) * ch;
      if (isFootprintMoveBlockedByMap(fx, fy, tx, ty, gridSize, activeCal)) return false;
      const dc = toCol - fromCol;
      const dr = toRow - fromRow;
      if (dc !== 0 && dr !== 0) {
        const b1 = isFootprintMoveBlockedByMap(
          fx,
          fy,
          ox + (fromCol + dc + 0.5) * cw,
          oy + (fromRow + 0.5) * ch,
          gridSize,
          activeCal
        );
        const b2 = isFootprintMoveBlockedByMap(
          fx,
          fy,
          ox + (fromCol + 0.5) * cw,
          oy + (fromRow + dr + 0.5) * ch,
          gridSize,
          activeCal
        );
        if (b1 && b2) return false;
      }
      return true;
    };

    const currentList = overrideList ?? combatantsRef.current;
    const livingBots = currentList.filter(
      (c) => c.peerId?.startsWith('bot_') && !c.isDead && !c.hasFled && c.hp > 0 && !c.isAsleep && !c.isParalyzed && !c.isPetrified
    );
    if (livingBots.length === 0) return currentList;

    const next = currentList.map((c) => ({ ...c }));
    const occupied = new Set<string>();
    next
      .filter((o) => (o.isPc || Boolean(o.isRevealed)) && !o.isDead && o.hp > 0)
      .forEach((o) => {
        const fp = getTokenFootprint(o.x, o.y, o.gridSize, activeCal);
        for (let r = fp.startRow; r <= fp.endRow; r++) {
          for (let col = fp.startCol; col <= fp.endCol; col++) {
            occupied.add(`${col},${r}`);
          }
        }
      });
    const newDecls: Record<string, CombatDeclaration> = {};
    const notes: string[] = [];

    // BFS shortest unobstructed path up to maxCells to reach a cell adjacent to ANY living enemy (or closest reachable!)
    const findMeleeDestination = (
      startCol: number,
      startRow: number,
      maxCells: number,
      enemies: Combatant[],
      occ: Set<string>,
      gridSize?: number
    ): { col: number; row: number; dist: number; reachedAdj: boolean } => {
      const enemyFootprints = enemies.map((e) => getTokenFootprint(e.x, e.y, e.gridSize, activeCal));
      const minDistToEnemies = (c: number, r: number) =>
        Math.min(
          ...enemyFootprints.map((ef) => {
            const gc = Math.max(0, ef.startCol - c, c - ef.endCol);
            const gr = Math.max(0, ef.startRow - r, r - ef.endRow);
            return Math.max(gc, gr);
          })
        );

      let best = { col: startCol, row: startRow, dist: 0, enemyDist: minDistToEnemies(startCol, startRow) };
      if (best.enemyDist <= 1) return { col: startCol, row: startRow, dist: 0, reachedAdj: true };

      const visited = new Set<string>([`${startCol},${startRow}`]);
      const queue: { col: number; row: number; dist: number }[] = [{ col: startCol, row: startRow, dist: 0 }];
      const dirs = [
        [1, 0], [-1, 0], [0, 1], [0, -1],
        [1, 1], [1, -1], [-1, 1], [-1, -1],
      ];

      while (queue.length > 0) {
        const cur = queue.shift()!;
        const ed = minDistToEnemies(cur.col, cur.row);
        if (ed <= 1) {
          return { col: cur.col, row: cur.row, dist: cur.dist, reachedAdj: true };
        }
        if (ed < best.enemyDist || (ed === best.enemyDist && cur.dist > best.dist)) {
          best = { col: cur.col, row: cur.row, dist: cur.dist, enemyDist: ed };
        }
        if (cur.dist >= maxCells) continue;

        for (const [dc, dr] of dirs) {
          const nc = cur.col + dc;
          const nr = cur.row + dr;
          if (nc < 0 || nr < 0 || nc >= maxCols || nr >= maxRows) continue;
          const key = `${nc},${nr}`;
          if (visited.has(key) || occ.has(key)) continue;
          if (!canBotStep(cur.col, cur.row, nc, nr, gridSize)) continue;
          visited.add(key);
          queue.push({ col: nc, row: nr, dist: cur.dist + 1 });
        }
      }
      return { col: best.col, row: best.row, dist: best.dist, reachedAdj: best.enemyDist <= 1 };
    };

    for (let i = 0; i < next.length; i++) {
      const bot = next[i];
      if (!bot.peerId?.startsWith('bot_') || bot.isDead || bot.hasFled || bot.hp <= 0 || bot.isAsleep || bot.isParalyzed || bot.isPetrified) {
        continue;
      }
      if (bot.hasActed) continue;

      const pid = bot.peerId;
      const existingDecl = playerDeclsRef.current[pid] || null;
      const initialDecision = chooseBotAction(bot, next, existingDecl);
      newDecls[pid] = initialDecision.decl;

      // Measure total allowed movement from roundStartX/Y
      const fullAllowedMov = Math.max(0, bot.movementRemaining + bot.movementSpentThisRound);
      const maxAllowedMov =
        initialDecision.decl.type === 'spell'
          ? 0
          : initialDecision.decl.type === 'retreat'
            ? Math.min(fullAllowedMov, Math.floor(bot.movementTotal / 2))
            : initialDecision.decl.type === 'flee'
              ? getCombatantExplorationSpeed(bot)
              : fullAllowedMov;

      const maxCells = Math.floor(maxAllowedMov / scaleFt);
      const livingEnemies = next.filter((c) => !c.isPc && !c.isNpcAlly && Boolean(c.isRevealed) && !c.isDead && !c.hasFled && c.hp > 0);
      const anchorX = typeof bot.roundStartX === 'number' ? bot.roundStartX : bot.x;
      const anchorY = typeof bot.roundStartY === 'number' ? bot.roundStartY : bot.y;
      const curCell = getCellCoords(bot.x, bot.y, activeCal);
      const startCell = getCellCoords(anchorX, anchorY, activeCal);
      let col = curCell.col;
      let row = curCell.row;

      if (maxCells > 0 && livingEnemies.length > 0 && initialDecision.moveGoal !== 'stay') {
        occupied.delete(curCell.key);
        const targetId = initialDecision.action?.targetId;
        const targetObj =
          (targetId ? livingEnemies.find((e) => e.id === targetId) : null) ||
          [...livingEnemies].sort((a, b) => getChebyshevFeet(bot, a, activeCal) - getChebyshevFeet(bot, b, activeCal))[0];
        const enemyCell = targetObj ? getCellCoords(targetObj.x, targetObj.y, activeCal) : startCell;

        if (initialDecision.moveGoal === 'melee') {
          const dest = findMeleeDestination(startCell.col, startCell.row, maxCells, livingEnemies, occupied, bot.gridSize);
          col = dest.col;
          row = dest.row;
        } else if (initialDecision.moveGoal === 'retreat') {
          let stepsTaken = 0;
          col = startCell.col;
          row = startCell.row;
          while (stepsTaken < maxCells) {
            const curDist = Math.max(Math.abs(enemyCell.col - col), Math.abs(enemyCell.row - row));
            const dc = Math.sign(col - enemyCell.col);
            const dr = Math.sign(row - enemyCell.row);
            const candidates = [
              { nc: col + dc, nr: row + dr },
              { nc: col + dc, nr: row },
              { nc: col, nr: row + dr },
              { nc: col - (dr || 1), nr: row + (dc || 0) },
              { nc: col + (dr || 1), nr: row - (dc || 0) },
            ].filter((cand) => {
              if (cand.nc < 0 || cand.nr < 0 || cand.nc >= maxCols || cand.nr >= maxRows) return false;
              if (occupied.has(`${cand.nc},${cand.nr}`)) return false;
              if (!canBotStep(col, row, cand.nc, cand.nr, bot.gridSize)) return false;
              const nd = Math.max(Math.abs(enemyCell.col - cand.nc), Math.abs(enemyCell.row - cand.nr));
              return nd > curDist;
            });
            if (candidates.length === 0) break;
            col = candidates[0].nc;
            row = candidates[0].nr;
            stepsTaken += 1;
          }
        } else if (initialDecision.moveGoal === 'missile') {
          col = startCell.col;
          row = startCell.row;
          const distNow = Math.max(Math.abs(enemyCell.col - col), Math.abs(enemyCell.row - row));
          let stepsTaken = 0;
          if (distNow <= 1) {
            const desiredSteps = Math.min(maxCells, 2);
            while (stepsTaken < desiredSteps) {
              const curD = Math.max(Math.abs(enemyCell.col - col), Math.abs(enemyCell.row - row));
              const dc = Math.sign(col - enemyCell.col);
              const dr = Math.sign(row - enemyCell.row);
              const chosen = [
                { nc: col + dc, nr: row + dr },
                { nc: col + dc, nr: row },
                { nc: col, nr: row + dr },
              ].find(
                (cand) =>
                  cand.nc >= 0 &&
                  cand.nr >= 0 &&
                  cand.nc < maxCols &&
                  cand.nr < maxRows &&
                  !occupied.has(`${cand.nc},${cand.nr}`) &&
                  canBotStep(col, row, cand.nc, cand.nr, bot.gridSize) &&
                  Math.max(Math.abs(enemyCell.col - cand.nc), Math.abs(enemyCell.row - cand.nr)) > curD
              );
              if (!chosen) break;
              col = chosen.nc;
              row = chosen.nr;
              stepsTaken += 1;
            }
          } else if (distNow > 5) {
            while (stepsTaken < maxCells) {
              const curD = Math.max(Math.abs(enemyCell.col - col), Math.abs(enemyCell.row - row));
              if (curD <= 5) break;
              const dc = Math.sign(enemyCell.col - col);
              const dr = Math.sign(enemyCell.row - row);
              const chosen = [
                { nc: col + dc, nr: row + dr },
                { nc: col + dc, nr: row },
                { nc: col, nr: row + dr },
              ].find(
                (cand) =>
                  cand.nc >= 0 &&
                  cand.nr >= 0 &&
                  cand.nc < maxCols &&
                  cand.nr < maxRows &&
                  !occupied.has(`${cand.nc},${cand.nr}`) &&
                  canBotStep(col, row, cand.nc, cand.nr, bot.gridSize)
              );
              if (!chosen) break;
              col = chosen.nc;
              row = chosen.nr;
              stepsTaken += 1;
            }
          }
        }
        occupied.add(`${col},${row}`);
      }

      const spentFt = Math.max(Math.abs(col - startCell.col), Math.abs(row - startCell.row)) * scaleFt;
      const movedBot: Combatant = {
        ...bot,
        x: Math.round(ox + (col + 0.5) * cw),
        y: Math.round(oy + (row + 0.5) * ch),
        movementRemaining: Math.max(0, maxAllowedMov - spentFt),
        movementSpentThisRound: spentFt,
        movedThisTurn: spentFt > 0,
      };

      // Re-evaluate final target/weapon from the new position (preferring adjacent enemy for melee!)
      const finalDecision = chooseBotAction(movedBot, next, initialDecision.decl);
      next[i] = {
        ...movedBot,
        plannedAction: finalDecision.action,
        hasActed: true,
        autoRetreatBonus: initialDecision.decl.type === 'retreat' || initialDecision.decl.type === 'flee',
      };
      newDecls[pid] = finalDecision.decl;
      const moveNote = spentFt > 0 ? `movió ${spentFt}’ y ` : '';
      notes.push(`${bot.name}: ${moveNote}${finalDecision.label}`);
    }

    if (Object.keys(newDecls).length > 0) {
      setPlayerDecls((prev) => ({ ...prev, ...newDecls }));
    }
    if (!overrideList) {
      setCombatants(next);
    }
    if (withLog && notes.length > 0) {
      addLog(`[BOTS · TURNO] ${notes.join(' | ')}`, 'sys-msg');
    }
    return next;
  };

  const syncMonsterDeclarationsToCombatants = () => {
    const decls = monsterDeclsRef.current;
    setCombatants((prev) =>
      prev.map((c) => {
        if (c.isPc || !c.isRevealed || c.isDead || c.hp <= 0) return c;
        const d = decls[c.id];
        if (!d) {
          if (c.plannedAction?.type === 'spell') {
            return { ...c, movementRemaining: 0 };
          }
          return {
            ...c,
            movementRemaining: c.isFleeing ? getCombatantExplorationSpeed(c) : c.movementTotal,
            plannedAction: c.isFleeing ? { type: 'flee' } : null,
          };
        }
        if (d.type === 'spell') {
          const spName = d.spellName || (c.plannedAction?.type === 'spell' ? c.plannedAction.spellName : undefined) || c.spells[0] || 'Conjuro';
          return {
            ...c,
            movementRemaining: 0,
            plannedAction: {
              type: 'spell',
              spellName: spName,
              effectKind: inferSpellEffectKind(spName),
              targetId: c.plannedAction?.type === 'spell' ? c.plannedAction.targetId : undefined,
              targetName: c.plannedAction?.type === 'spell' ? c.plannedAction.targetName : undefined,
              targetLockedAt: c.plannedAction?.type === 'spell' ? c.plannedAction.targetLockedAt : undefined,
            },
          };
        }
        if (d.type === 'retreat') {
          return {
            ...c,
            movementRemaining: Math.floor(c.movementTotal / 2),
            isFleeing: false,
            plannedAction: { type: 'retreat' },
          };
        }
        if (d.type === 'flee') {
          return {
            ...c,
            movementRemaining: getCombatantExplorationSpeed(c),
            isFleeing: true,
            plannedAction: { type: 'flee' },
          };
        }
        return {
          ...c,
          movementRemaining: c.movementTotal,
          isFleeing: false,
          plannedAction: c.plannedAction?.type === 'melee' || c.plannedAction?.type === 'missile' ? c.plannedAction : null,
        };
      })
    );
  };

  const acceptMonsterDeclarationsAndRollInitiative = () => {
    syncMonsterDeclarationsToCombatants();
    setShowMonsterDeclModal(false);
    setSpawnBandActive(false);
    rollGroupInitiative();
  };

  const rollFreeInitiative = () => {
    const dPc = Math.floor(Math.random() * 6) + 1;
    const dMob = Math.floor(Math.random() * 6) + 1;
    const connectedList = Object.values(playersRef.current).filter((p) => p.isConnected);
    const dexBonus =
      settings.initDexMod && connectedList.length > 0
        ? Math.max(...connectedList.map((p) => p.initDexMod || 0))
        : 0;
    const pcTotal = dPc + dexBonus;
    const resultText =
      pcTotal === dMob
        ? 'EMPATE (INICIATIVA SIMULTÁNEA)'
        : pcTotal > dMob
          ? 'AVENTUREROS GANAN'
          : 'ENEMIGOS GANAN';
    const rollsStr = `Aventureros: 1d6 (${dPc})${dexBonus ? ` ${OSE.fS(dexBonus)} DES = ${pcTotal}` : ''}  vs  Enemigos: 1d6 (${dMob})`;
    addLog(`[INICIATIVA LIBRE] ${rollsStr} — ${resultText}`, 'roll-msg');
    broadcastNarrative(
      {
        title: 'INICIATIVA LIBRE (1d6)',
        breakdown: `${rollsStr}\nCada bando tira su propio dado (no se suman).`,
        finalResult: resultText,
        statusType: pcTotal === dMob ? 'neutral' : pcTotal > dMob ? 'success' : 'failure',
        dice: [
          { faces: 6, result: dPc, label: 'AVENTUREROS', tone: 'ally' },
          { faces: 6, result: dMob, label: 'ENEMIGOS', tone: 'enemy' },
        ],
        versusRolls: {
          leftLabel: dexBonus ? `AVENTUREROS (1d6 ${OSE.fS(dexBonus)})` : 'AVENTUREROS',
          leftValue: pcTotal,
          leftTone: 'ally',
          rightLabel: 'ENEMIGOS',
          rightValue: dMob,
          rightTone: 'enemy',
        },
      },
      true
    );
  };

  const rollGroupInitiative = () => {
    if (seqQueueRef.current) return;
    if (combatActive && combatPhaseRef.current !== 'declaration') {
      rollFreeInitiative();
      return;
    }
    syncMonsterDeclarationsToCombatants();
    promptedSpellCastersRef.current.clear();

    let dPc = Math.floor(Math.random() * 6) + 1;
    let dMob = Math.floor(Math.random() * 6) + 1;

    if (settings.initTieRule === 'reroll') {
      while (dPc === dMob) {
        dPc = Math.floor(Math.random() * 6) + 1;
        dMob = Math.floor(Math.random() * 6) + 1;
      }
    }

    const connectedList = Object.values(playersRef.current).filter((p) => p.isConnected);
    const dexBonus =
      settings.initDexMod && connectedList.length > 0
        ? Math.max(...connectedList.map((p) => p.initDexMod || 0))
        : 0;

    const pcTotal = dPc + dexBonus;
    const mobTotal = dMob;
    const isTie = pcTotal === mobTotal;

    let first: 'pcs' | 'monsters' = 'pcs';
    let second: 'pcs' | 'monsters' = 'monsters';
    let bannerWin = true;
    let bannerTitle = '¡AVENTUREROS GANAN INICIATIVA!';
    let bannerDesc = 'El grupo de PJ actúa primero en este asalto.';

    if (isTie) {
      bannerTitle = '¡INICIATIVA SIMULTÁNEA!';
      bannerDesc = 'Empate en 1d6: ambos bandos actúan a la vez y se resuelven juntos en una sola secuencia (los caídos aún alcanzan a ejecutar su acción simultánea).';
      first = 'pcs';
      second = 'monsters';
    } else if (mobTotal > pcTotal) {
      first = 'monsters';
      second = 'pcs';
      bannerWin = false;
      bannerTitle = '¡ENEMIGOS GANAN INICIATIVA!';
      bannerDesc = 'Los monstruos y adversarios actúan primero en este asalto.';
    }

    felledInSide1Ref.current.clear();
    botAutoTurnKeyRef.current = '';
    lastInitAtRef.current = Date.now();
    setRoundIsSimultaneous(isTie);
    setRoundFirstSide(first);
    setRoundSecondSide(second);
    setActiveSide(first);
    setCombatPhase('side1_input');
    setCombatActive(true);

    const rNum = roundNumberRef.current;
    const rollsStr = `Aventureros: 1d6 (${dPc})${dexBonus ? ` ${OSE.fS(dexBonus)} DES = ${pcTotal}` : ''}  vs  Enemigos: 1d6 (${dMob})`;
    addLog(`[INICIATIVA · ASALTO ${rNum}] ${rollsStr} — ${bannerTitle}`, 'roll-msg');

    pendingAfterDiceCloseRef.current = () => {
      showTempTurnBanner(
        first,
        isTie
          ? 'SIMULTÁNEO · TURNO 1: AVENTUREROS'
          : first === 'pcs'
            ? 'TURNO DE LOS AVENTUREROS'
            : 'TURNO DE LOS ENEMIGOS'
      );
    };

    broadcastNarrative(
      {
        title: `INICIATIVA · ASALTO ${rNum}`,
        breakdown: `${rollsStr}\nCada bando tira su propio dado (no se suman).\n${bannerDesc}`,
        finalResult: bannerTitle,
        statusType: isTie ? 'neutral' : bannerWin ? 'success' : 'failure',
        dice: [
          { faces: 6, result: dPc, label: 'AVENTUREROS', tone: 'ally' },
          { faces: 6, result: dMob, label: 'ENEMIGOS', tone: 'enemy' },
        ],
        versusRolls: {
          leftLabel: dexBonus ? `AVENTUREROS (1d6 ${OSE.fS(dexBonus)})` : 'AVENTUREROS',
          leftValue: pcTotal,
          leftTone: 'ally',
          rightLabel: 'ENEMIGOS',
          rightValue: mobTotal,
          rightTone: 'enemy',
        },
      },
      true
    );
  };

  // Pure helper: returns nextList + deferred sideEffects so HP/death/XP sync happens at the exact moment dice play!
  const applyDamageAndMorale = (
    list: Combatant[],
    targetId: string,
    dmgAmount: number,
    options?: { isSleep?: boolean; isParalyze?: boolean; isPetrify?: boolean; isSaveFail?: boolean }
  ): {
    nextList: Combatant[];
    diedName: string | null;
    killedBaseType: string | null;
    killedWasLeader: boolean;
    xpGained: number;
    sideEffects: (() => void)[];
  } => {
    let diedName: string | null = null;
    let killedBaseType: string | null = null;
    let killedWasLeader = false;
    let xpGained = 0;
    const sideEffects: (() => void)[] = [];
    const useDeathsDoor = Boolean(houseRules2026Ref.current.deathsDoor);

    const nextList = list.map((c) => {
      if (c.id !== targetId) return c;
      const wasAlive = !c.isDead && c.hp > 0;
      const allowNegative = useDeathsDoor && c.isPc;
      const nextHp = allowNegative ? Math.max(-10, c.hp - dmgAmount) : Math.max(0, c.hp - dmgAmount);
      const cappedHp = Math.min(c.maxHp, nextHp);
      const nowAtDeathsDoor = allowNegative && cappedHp <= 0 && cappedHp > -10;
      const nowDead = allowNegative ? cappedHp <= -10 : cappedHp <= 0;

      if (wasAlive && nowDead && !c.isPc && !c.isNpcAlly) {
        diedName = c.name;
        killedBaseType = c.name.replace(/\s*\d+$/, '').trim();
        killedWasLeader = c.isLeader;
        const xpVal = c.fullStats && 'px' in c.fullStats ? parseBestiaryXp(c.fullStats.px) : 15;
        xpGained += xpVal;
        const deadEnemyName = c.name;
        sideEffects.push(() => {
          enqueueDramaticBanner({
            kind: 'death_enemy',
            title: `¡${deadEnemyName.toUpperCase()} ABATIDO!`,
            subtitle: pickEnemyDeathLine(deadEnemyName),
            durationMs: 2500,
          }, true);
          setDefeatedXpPool((p) => p + xpVal);
          const livingConnected = Object.values(playersRef.current).filter((p) => {
            if (!p.isConnected) return false;
            const tok = combatantsRef.current.find((cb) => cb.isPc && cb.peerId === p.peerId);
            return tok ? (!tok.isDead && tok.hp > 0) : p.hp > 0;
          });
          const livingRetainers = combatantsRef.current.filter(
            (cb) => cb.isNpcAlly && cb.isRetainer && !cb.isDead && !cb.hasFled && cb.hp > 0
          );
          if (livingConnected.length > 0 && xpVal > 0) {
            const pcUnits = livingConnected.reduce((acc, p) => acc + (xpRetainersHalf && p.isRetainer ? 0.5 : 1), 0);
            const retainerUnits = livingRetainers.length * (xpRetainersHalf ? 0.5 : 1);
            const units = pcUnits + retainerUnits;
            const fullShare = Math.max(1, Math.floor(xpVal / Math.max(1, units)));
            const retShare = xpRetainersHalf ? Math.max(1, Math.floor(fullShare / 2)) : fullShare;
            livingConnected.forEach((p) => {
              const share = xpRetainersHalf && p.isRetainer ? Math.max(1, Math.floor(fullShare / 2)) : fullShare;
              hostRef.current?.sendTo(p.peerId, { type: 'GIVE_XP', payload: { amount: share, silent: true } });
              setPlayers((prev) => {
                const cur = prev[p.peerId];
                if (!cur?.savedSnapshot) return prev;
                return {
                  ...prev,
                  [p.peerId]: {
                    ...cur,
                    savedSnapshot: { ...cur.savedSnapshot, xp: (cur.savedSnapshot.xp || 0) + share },
                  },
                };
              });
            });
            if (livingRetainers.length > 0) {
              const liveIds = new Set(livingRetainers.map((r) => r.id));
              setCombatants((prev) =>
                prev.map((cb) =>
                  liveIds.has(cb.id) && cb.allyMeta
                    ? { ...cb, allyMeta: { ...cb.allyMeta, xpEarned: (cb.allyMeta.xpEarned || 0) + retShare } }
                    : cb
                )
              );
            }
            addLog(
              `[PX AUTOMÁTICO] +${fullShare} PX por PJ${livingRetainers.length > 0 ? ` y +${retShare} PX por seguidor` : ''} (${xpVal} PX base por derrotar a ${c.name}).`,
              'sys-msg'
            );
          } else {
            setXpMonsters((p) => p + xpVal);
          }
        });
      }

      if (wasAlive && nowDead && c.isNpcAlly) {
        diedName = c.name;
        const deadAllyName = c.name;
        const roleLabel = c.isRetainer ? 'seguidor' : 'mercenario';
        sideEffects.push(() => {
          addLog(`[BAJA ALIADA] El ${roleLabel} ${deadAllyName} ha caído en combate.`, 'alert-msg');
        });
      }

      if (wasAlive && nowDead) {
        diedName = c.name;
      }

      if (c.isPc && c.peerId && dmgAmount !== 0) {
        const pid = c.peerId;
        sideEffects.push(() => {
          hostRef.current?.sendTo(pid, { type: 'APPLY_HP_DELTA', payload: { newHp: cappedHp } });
          syncBotPlayerHp(pid, cappedHp);
        });
      }
      if (c.isPc && c.peerId) {
        const pid = c.peerId;
        if (!c.isDead && nowDead) {
          const deadPcName = c.name;
          sideEffects.push(() => {
            hostRef.current?.sendTo(pid, { type: 'PC_DEATH', payload: {} });
            enqueueDramaticBanner({
              kind: 'death_pc',
              title: `¡${deadPcName.toUpperCase()} HA CAÍDO!`,
              subtitle: pickPcDeathLine(deadPcName),
              durationMs: 2800,
            }, true);
          });
        } else if (wasAlive && nowAtDeathsDoor) {
          const dyingPcName = c.name;
          sideEffects.push(() => {
            enqueueDramaticBanner({
              kind: 'death_pc',
              title: `¡${dyingPcName.toUpperCase()} HA CAÍDO!`,
              subtitle: 'Inconsciente y al borde de la muerte (-1 PG/asalto hasta -10).',
              durationMs: 2800,
            }, true);
            addLog(`[AL BORDE DE LA MUERTE] ${dyingPcName} cae inconsciente (${cappedHp} PG, -1 PG/asalto hasta -10).`, 'alert-msg');
          });
        }
        if (options?.isPetrify) {
          sideEffects.push(() => {
            hostRef.current?.sendTo(pid, { type: 'PC_STATUS', payload: { status: 'petrified' } });
          });
        } else if (options?.isParalyze) {
          sideEffects.push(() => {
            hostRef.current?.sendTo(pid, { type: 'PC_STATUS', payload: { status: 'paralyzed' } });
          });
        }
      }

      return {
        ...c,
        hp: cappedHp,
        isDead: nowDead,
        isFleeing: nowDead && !c.isPc ? false : c.isFleeing,
        isAtDeathsDoor: nowAtDeathsDoor,
        isStabilized: cappedHp > 0 || nowDead ? false : nowAtDeathsDoor && dmgAmount > 0 ? false : c.isStabilized,
        isAsleep: dmgAmount > 0 ? false : Boolean(options?.isSleep || c.isAsleep),
        isParalyzed: Boolean(options?.isParalyze || c.isParalyzed),
        isPetrified: Boolean(options?.isPetrify || c.isPetrified),
        damageTakenThisRound: c.damageTakenThisRound + Math.max(0, dmgAmount),
        saveFailedThisRound: c.saveFailedThisRound || Boolean(options?.isSaveFail),
      };
    });

    return { nextList, diedName, killedBaseType, killedWasLeader, xpGained, sideEffects };
  };

  const showNextPendingMoralePrompt = () => {
    const nextPrompt = pendingMoralePromptsRef.current.shift();
    if (!nextPrompt) return;
    addLog(`[MORAL PENDIENTE · ${nextPrompt.baseType}] Se requiere chequeo de Moral por: ${nextPrompt.reasons.join(', ')}.`, 'alert-msg');
    setDialog({
      title: `CHEQUEO DE MORAL: ${nextPrompt.baseType.toUpperCase()}`,
      message: `Motivo OSE: ${nextPrompt.reasons.join(', ')}. ¿Realizar tirada de Moral (2d6) ahora?`,
      mode: 'confirm',
      onConfirm: () => {
        rollMoraleForGroup(nextPrompt.baseType);
        if (pendingMoralePromptsRef.current.length > 0) {
          window.setTimeout(showNextPendingMoralePrompt, 200);
        }
      },
    });
  };

  const checkMoraleTriggersAfterDeath = (
    triggers: { baseType: string; wasLeader: boolean }[],
    currentList: Combatant[]
  ) => {
    if (triggers.length === 0) return;
    const nextTracker: Record<string, MoraleTrackerEntry> = { ...moraleTrackerRef.current };
    const newlyTriggered: { baseType: string; reasons: string[] }[] = [];

    for (const trig of triggers) {
      const { baseType, wasLeader } = trig;
      const aliveInGroup = currentList.filter(
        (c) => !c.isPc && !c.isNpcAlly && Boolean(c.isRevealed) && !c.isDead && c.hp > 0 && c.name.replace(/\s*\d+$/, '').trim() === baseType
      ).length;
      const entry = nextTracker[baseType] || {
        total: Math.max(1, aliveInGroup + 1),
        moraleCheckedFirstDeath: false,
        moraleCheckedHalfDead: false,
        moraleCheckedLeaderDeath: false,
        moraleChecksPassed: 0,
      };
      const deadCount = Math.max(1, entry.total - aliveInGroup);
      const reasons: string[] = [];
      let mFirst = entry.moraleCheckedFirstDeath;
      let mHalf = entry.moraleCheckedHalfDead;
      let mLeader = entry.moraleCheckedLeaderDeath;

      if (!mFirst && aliveInGroup > 0) {
        mFirst = true;
        reasons.push('Primera baja');
      }
      if (!mHalf && aliveInGroup > 0 && deadCount >= Math.ceil(entry.total / 2)) {
        mHalf = true;
        reasons.push('50% de bajas');
      }
      if (wasLeader && !mLeader && aliveInGroup > 0) {
        mLeader = true;
        reasons.push('Muerte del líder');
      }

      nextTracker[baseType] = {
        ...entry,
        moraleCheckedFirstDeath: mFirst,
        moraleCheckedHalfDead: mHalf,
        moraleCheckedLeaderDeath: mLeader,
      };

      if (reasons.length > 0) {
        const existing = newlyTriggered.find((x) => x.baseType === baseType);
        if (existing) {
          reasons.forEach((r) => {
            if (!existing.reasons.includes(r)) existing.reasons.push(r);
          });
        } else {
          newlyTriggered.push({ baseType, reasons });
        }
      }
    }

    moraleTrackerRef.current = nextTracker;
    setMoraleTracker(nextTracker);
    if (newlyTriggered.length > 0) {
      pendingMoralePromptsRef.current.push(...newlyTriggered);
      showNextPendingMoralePrompt();
    }
  };

  const buildSaveOutcomeStep = (opts: {
    actorName: string;
    title: string;
    sourceName: string;
    spec: SaveSpec;
    isSpell: boolean;
    spellName?: string;
    casterPeer?: string | null;
    baseDamageRolled: number;
    damageRolls: number[];
    damageFaces: number;
    targets: SavePromptTargetEntry[];
    workingList: Combatant[];
    deferredMoraleTriggers: { baseType: string; wasLeader: boolean }[];
    isSimultaneousRound: boolean;
    currentPhaseSnapshot: CombatPhase;
  }): {
    nextList: Combatant[];
    step: {
      narration: Omit<DiceNarrative, 'id'>;
      logText: string;
      logCls: LogEntry['cls'];
      nextList?: Combatant[];
      onPlay?: () => void;
    };
  } => {
    let list = opts.workingList.map((c) => ({ ...c }));
    const allSideEffects: (() => void)[] = [];
    const targetLines: string[] = [];
    let anyFailed = false;

    for (const entry of opts.targets) {
      const targetObj = list.find((c) => c.id === entry.combatantId);
      if (!targetObj || targetObj.isDead) continue;

      const passed = entry.status === 'passed';
      if (!passed) anyFailed = true;
      const rollSummary =
        typeof entry.roll === 'number'
          ? `${entry.roll}${entry.saveMod ? ` ${OSE.fS(entry.saveMod)}` : ''} = ${entry.total ?? entry.roll} vs ${entry.saveTarget}+`
          : `${passed ? 'Superada' : 'Fallida'}`;

      let dmgToDeal = 0;
      let isParalyze = false;
      let isPetrify = false;
      let isSleep = false;
      let effectDesc = '';

      if (opts.spec.effectOnFail === 'half_damage') {
        dmgToDeal = passed ? Math.floor(opts.baseDamageRolled / 2) : opts.baseDamageRolled;
        effectDesc = `${passed ? 'SALVA (½ daño)' : 'FALLA'} → ${dmgToDeal} PG`;
      } else if (opts.spec.effectOnFail === 'negate_damage') {
        dmgToDeal = passed ? 0 : opts.baseDamageRolled;
        effectDesc = passed ? 'SALVA (sin daño)' : `FALLA → ${dmgToDeal} PG`;
      } else if (opts.spec.effectOnFail === 'death') {
        if (!passed) {
          const useDd = Boolean(houseRules2026Ref.current.deathsDoor) && targetObj.isPc;
          dmgToDeal = Math.max(1, targetObj.hp + (useDd ? 10 : 0) + 10);
          effectDesc = 'FALLA → ¡MUERTE INSTANTÁNEA!';
        } else if (opts.spec.damageFormula && opts.baseDamageRolled > 0) {
          dmgToDeal = opts.baseDamageRolled;
          effectDesc = `SALVA → ${dmgToDeal} PG de daño`;
        } else {
          effectDesc = 'SALVA (evita la muerte)';
        }
      } else if (opts.spec.effectOnFail === 'paralyze') {
        isParalyze = !passed;
        effectDesc = passed ? 'SALVA (sin parálisis)' : 'FALLA → ¡PARALIZADO!';
      } else if (opts.spec.effectOnFail === 'petrify') {
        isPetrify = !passed;
        effectDesc = passed ? 'SALVA (evita petrificación)' : 'FALLA → ¡PETRIFICADO!';
      } else if (opts.spec.effectOnFail === 'sleep') {
        isSleep = !passed;
        effectDesc = passed ? 'SALVA (despierto)' : 'FALLA → ¡DORMIDO!';
      } else if (opts.spec.effectOnFail === 'fright') {
        if (!passed) {
          list = list.map((c) => (c.id === targetObj.id ? { ...c, isFleeing: true } : c));
        }
        effectDesc = passed ? 'SALVA (mantiene la calma)' : 'FALLA → ¡HUYE PRESA DEL PÁNICO!';
      } else {
        effectDesc = passed ? 'SALVA (resiste el efecto)' : `FALLA → ${opts.spec.debuffEffect?.name || 'Afectado'}`;
      }

      if (dmgToDeal > 0 || isParalyze || isPetrify || isSleep || !passed) {
        const wasAliveBefore = !targetObj.isDead && targetObj.hp > 0;
        const res = applyDamageAndMorale(list, targetObj.id, dmgToDeal, {
          isParalyze,
          isPetrify,
          isSleep,
          isSaveFail: !passed,
        });
        list = res.nextList;
        allSideEffects.push(...res.sideEffects);
        if (res.diedName && wasAliveBefore && opts.isSimultaneousRound && opts.currentPhaseSnapshot === 'side1_input') {
          felledInSide1Ref.current.add(targetObj.id);
        }
        if (res.killedBaseType) {
          opts.deferredMoraleTriggers.push({ baseType: res.killedBaseType, wasLeader: res.killedWasLeader });
        }
        if (isSleep && targetObj.isPc && targetObj.peerId) {
          const pid = targetObj.peerId;
          allSideEffects.push(() => {
            hostRef.current?.sendTo(pid, { type: 'FORCE_SLEEP', payload: { turns: 16 } });
          });
        }
        if (res.diedName) {
          effectDesc += ` (☠︎ ${res.diedName} cae)`;
        }
      }

      if (!passed && opts.spec.debuffEffect) {
        const deb = opts.spec.debuffEffect;
        const newEff: ActiveEffect = {
          id: `eff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: deb.name,
          ac: deb.ac || 0,
          atk: deb.atk || 0,
          dmg: deb.dmg || 0,
          save: deb.save || 0,
          type: 'debuff',
          duration: deb.duration,
          unit: deb.unit,
        };
        list = list.map((c) =>
          c.id === targetObj.id
            ? { ...c, effects: [...(c.effects || []).filter((e) => e.name.toLowerCase() !== newEff.name.toLowerCase()), newEff] }
            : c
        );
        if (targetObj.isPc && targetObj.peerId) {
          const pid = targetObj.peerId;
          allSideEffects.push(() => {
            applyEffectToPlayer(pid, newEff, undefined, `[EFECTO · ${targetObj.name}] Aplicado «${newEff.name}».`);
          });
        }
      }

      targetLines.push(`• ${targetObj.name} [${rollSummary}]: ${effectDesc}`);
    }

    if (opts.isSpell && opts.casterPeer && opts.spellName) {
      const cp = opts.casterPeer;
      const sn = opts.spellName;
      allSideEffects.push(() => {
        hostRef.current?.sendTo(cp, { type: 'SPELL_CAST_CONFIRMED', payload: { spellName: sn } });
        markBotSpellSpent(cp, sn);
      });
    }

    const dmgBanner =
      opts.baseDamageRolled > 0
        ? `Daño base: ${opts.baseDamageRolled} PG${opts.spec.halfOnSave ? ' (mitad si salva)' : ''}`
        : opts.spec.summary;

    const breakdown = `${opts.actorName} desata «${opts.sourceName}».\n${dmgBanner}\n${targetLines.join('\n')}`;
    const finalResult =
      opts.targets.length === 0
        ? 'Ningún objetivo dentro del área'
        : anyFailed
          ? `${opts.targets.filter((t) => t.status === 'failed').length}/${opts.targets.length} fallan salvación`
          : 'Todos superan la salvación';

    const sleepTargets =
      opts.isSpell && opts.spec.effectOnFail === 'sleep'
        ? opts.targets
            .filter((t) => t.status === 'failed')
            .map((t) => list.find((c) => c.id === t.combatantId))
            .filter((c): c is Combatant => Boolean(c))
        : [];
    const casterObj = sleepTargets.length > 0 ? list.find((c) => c.name === opts.actorName) : undefined;
    const sleepClash =
      sleepTargets.length > 0 && casterObj
        ? {
            outcome: 'sleep' as const,
            statusBadge: 'sleep' as const,
            weaponKind: 'magic' as const,
            attacker: {
              id: casterObj.id,
              name: casterObj.name,
              isPc: casterObj.isPc,
              isNpcAlly: casterObj.isNpcAlly,
              dead: casterObj.isDead,
            },
            target: {
              id: sleepTargets[0].id,
              name: sleepTargets[0].name,
              isPc: sleepTargets[0].isPc,
              isNpcAlly: sleepTargets[0].isNpcAlly,
              dead: sleepTargets[0].isDead,
            },
            extraTargets: sleepTargets.slice(1).map((st) => ({
              id: st.id,
              name: st.name,
              isPc: st.isPc,
              isNpcAlly: st.isNpcAlly,
              dead: st.isDead,
            })),
            weaponLabel: opts.sourceName,
          }
        : undefined;

    return {
      nextList: list,
      step: {
        narration: {
          title: `${opts.actorName} · ${opts.title}`,
          breakdown,
          finalResult,
          statusType: anyFailed ? 'failure' : 'success',
          dice: opts.damageRolls.map((r) => ({ faces: opts.damageFaces, result: r })),
          ...(sleepClash ? { duelClash: sleepClash } : {}),
        },
        logText: `[SALVACIONES · ${opts.title}] ${opts.actorName}: ${targetLines.join(' | ')}`,
        logCls: 'roll-msg',
        nextList: list.map((c) => ({ ...c })),
        onPlay: () => {
          allSideEffects.forEach((fn) => fn());
        },
      },
    };
  };

  const finalizePendingSavePrompt = (promptState?: PendingSavePromptState) => {
    const cur = promptState || pendingSavePromptRef.current;
    if (!cur) return;
    // Resolve any remaining pending targets automatically if DM clicked force-resolve
    const finalizedTargets: SavePromptTargetEntry[] = cur.targets.map((t) => {
      if (t.status !== 'pending') return t;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + t.saveMod;
      const passed = total >= t.saveTarget;
      return { ...t, status: passed ? 'passed' : 'failed', roll: d20, total };
    });

    for (const t of finalizedTargets) {
      if (t.isHumanRemote && t.peerId) {
        hostRef.current?.sendTo(t.peerId, { type: 'SAVE_PROMPT_CANCEL', payload: { promptId: cur.promptId } });
      }
    }

    pendingSavePromptRef.current = null;
    setPendingSavePrompt(null);

    const cont = cur.continuation;
    const outcome = buildSaveOutcomeStep({
      actorName: cur.actorName,
      title: cur.title,
      sourceName: cur.sourceName,
      spec: cur.spec,
      isSpell: cur.isSpell,
      spellName: cur.spellName,
      casterPeer: cur.casterPeer,
      baseDamageRolled: cur.baseDamageRolled,
      damageRolls: cur.damageRolls,
      damageFaces: cur.damageFaces,
      targets: finalizedTargets,
      workingList: cont.workingList,
      deferredMoraleTriggers: cont.deferredMoraleTriggers,
      isSimultaneousRound: cont.isSimultaneousRound,
      currentPhaseSnapshot: cont.currentPhaseSnapshot,
    });

    const nextContinuation: SaveResolutionContinuation = {
      ...cont,
      workingList: outcome.nextList,
    };

    setIsResolvingSequence(true);
    seqQueueRef.current = {
      steps: [outcome.step],
      index: 0,
      onDone: () => {
        resolveSideTurn(cont.sideToResolve, nextContinuation);
      },
    };
    playNextSequenceStep();
  };

  // Resolve all actions for one side (`'pcs'`, `'monsters'`, `'slow'`, or `'both'` for simultaneous) sequentially in official OSE order
  const resolveSideTurn = (
    sideToResolve: 'pcs' | 'monsters' | 'slow' | 'both',
    resumeState?: SaveResolutionContinuation
  ) => {
    if (seqQueueRef.current) return;

    const currentPhaseSnapshot = resumeState ? resumeState.currentPhaseSnapshot : combatPhaseRef.current;
    const currentRoundSnapshot = resumeState ? resumeState.currentRoundSnapshot : roundNumberRef.current;
    const isSimultaneousRound = resumeState ? resumeState.isSimultaneousRound : roundIsSimultaneousRef.current;
    const isSimultaneousAll = sideToResolve === 'both';
    const isSimultaneousSide2 = isSimultaneousRound && currentPhaseSnapshot === 'side2_input';
    const isSurpriseSingleTurn = resumeState ? resumeState.isSurpriseSingleTurn : isFreeSurpriseRoundRef.current;

    let workingList = resumeState
      ? resumeState.workingList.map((c) => ({ ...c }))
      : combatantsRef.current.map((c) => ({ ...c }));

    // If Dev Mode auto bots haven't moved/decided yet (e.g. DM hit resolve quickly), run them synchronously right now!
    if (
      !resumeState &&
      (sideToResolve === 'pcs' || sideToResolve === 'both') &&
      devModeRef.current &&
      devBotsAutoRef.current &&
      workingList.some(
        (c) =>
          c.peerId?.startsWith('bot_') &&
          !c.isDead &&
          c.hp > 0 &&
          !c.isAsleep &&
          !c.isParalyzed &&
          !c.isPetrified &&
          !c.hasActed
      )
    ) {
      workingList = executeDevBotTurns(true, workingList);
      setCombatants(workingList);
    }
    const simultaneousStartAlive = new Set(workingList.filter((c) => (c.isPc || Boolean(c.isRevealed)) && !c.isDead && c.hp > 0).map((c) => c.id));
    let anySlowDeferred = resumeState ? resumeState.anySlowDeferred : false;
    const steps: {
      narration: Omit<DiceNarrative, 'id'>;
      logText: string;
      logCls: LogEntry['cls'];
      nextList?: Combatant[];
      onPlay?: () => void;
    }[] = [];
    const deferredMoraleTriggers: { baseType: string; wasLeader: boolean }[] = resumeState
      ? [...resumeState.deferredMoraleTriggers]
      : [];

    const actionOrderRank = (c: Combatant): number => {
      const a = c.plannedAction;
      const d = c.isPc && c.peerId ? playerDeclsRef.current[c.peerId] : monsterDeclsRef.current[c.id];
      const isSlow = Boolean(a?.isSlowWeapon || (d as any)?.isSlow || (d as any)?.isSlowWeapon);
      if (isSlow) return 5;
      const t = a?.type || d?.type || 'attack';
      if (t === 'flee' || t === 'retreat') return 1;
      if (t === 'missile') return 2;
      if (sideToResolve === 'both') {
        if (t === 'spell' || t === 'turn_undead') return 4;
        return 3;
      }
      if (t === 'spell' || t === 'turn_undead') return 3;
      return 4;
    };

    let actors: Combatant[] = [];
    if (resumeState) {
      const resumeIds: string[] = [];
      if (resumeState.partialActorNextStrike?.actorId) {
        resumeIds.push(resumeState.partialActorNextStrike.actorId);
      }
      resumeIds.push(...resumeState.remainingActorIds);
      actors = resumeIds
        .map((id) => workingList.find((c) => c.id === id))
        .filter((c): c is Combatant => Boolean(c));
    } else {
      const rawActors = workingList.filter((c) => {
        const aliveOrSimultaneous =
          (!c.isDead && c.hp > 0) ||
          (isSimultaneousAll && simultaneousStartAlive.has(c.id)) ||
          (isSimultaneousSide2 && felledInSide1Ref.current.has(c.id));
        if (!aliveOrSimultaneous) return false;
        if (!c.isPc && !c.isRevealed) return false;
        if (c.isAsleep || c.isParalyzed || c.isPetrified || c.hasFled) return false;
        if (sideToResolve === 'both') return true;
        if (sideToResolve === 'pcs') return c.isPc || Boolean(c.isNpcAlly);
        return !c.isPc && !c.isNpcAlly;
      });
      actors = [...rawActors].sort((a, b) => actionOrderRank(a) - actionOrderRank(b));
    }

    const hitVerbs = [
      'atraviesa la guardia de',
      'impacta de lleno en',
      'descarga un golpe certero sobre',
      'encuentra un hueco en la defensa de',
    ];
    const missVerbs = [
      'desvía el golpe contra la protección de',
      'golpea el aire mientras',
      'falla por poco ante la esquiva de',
      'choca sin fuerza contra la guardia de',
    ];

    const pauseOrResolveSaveSpec = (params: {
      actor: Combatant;
      title: string;
      sourceName: string;
      spec: SaveSpec;
      affected: Combatant[];
      isSpell: boolean;
      spellName?: string;
      casterPeer?: string | null;
      remainingActorIds: string[];
      partialActorNextStrike?: { actorId: string; nextStrikeIdx: number } | null;
    }): 'paused' | 'resolved' => {
      const { actor, spec, affected } = params;
      let baseDmg = 0;
      let dmgRolls: number[] = [];
      let dmgFaces = 6;

      if (spec.damageFormula === 'CURRENT_HP') {
        baseDmg = Math.max(1, actor.hp);
      } else if (spec.damageFormula) {
        const rolled = rollDiceFormula(spec.damageFormula);
        baseDmg = Math.max(1, rolled.total);
        dmgRolls = rolled.rolls;
        dmgFaces = rolled.faces;
      }

      const targetEntries: SavePromptTargetEntry[] = [];
      for (const tgt of affected) {
        const pInfo = tgt.isPc && tgt.peerId ? playersRef.current[tgt.peerId] || null : null;
        if (spec.elfImmune && isCombatantElf(tgt, pInfo)) {
          continue;
        }
        if (typeof spec.maxTargetHd === 'number') {
          const hdApprox = tgt.isPc ? pInfo?.level || 1 : parseFloat((tgt.fullStats as BestiaryMonster | undefined)?.dg || '1') || 1;
          if (hdApprox > spec.maxTargetHd) continue;
        }
        const sv = getCombatantSaveTarget(tgt, spec.saveType, pInfo);
        const totalMod = sv.mod + (spec.saveMod || 0);
        const isHumanRemote = Boolean(
          tgt.isPc &&
            tgt.peerId &&
            !tgt.peerId.startsWith('bot_') &&
            playersRef.current[tgt.peerId]?.isConnected
        );

        if (isHumanRemote) {
          targetEntries.push({
            combatantId: tgt.id,
            peerId: tgt.peerId,
            name: tgt.name,
            isPc: tgt.isPc,
            isHumanRemote: true,
            saveType: spec.saveType,
            saveTarget: sv.target,
            saveMod: totalMod,
            status: 'pending',
          });
        } else {
          const d20 = Math.floor(Math.random() * 20) + 1;
          const total = d20 + totalMod;
          const passed = total >= sv.target;
          targetEntries.push({
            combatantId: tgt.id,
            peerId: tgt.peerId,
            name: tgt.name,
            isPc: tgt.isPc,
            isHumanRemote: false,
            saveType: spec.saveType,
            saveTarget: sv.target,
            saveMod: totalMod,
            status: passed ? 'passed' : 'failed',
            roll: d20,
            total,
          });
        }
      }

      const hasPendingHuman = targetEntries.some((t) => t.status === 'pending');
      if (hasPendingHuman) {
        const promptId = `sprompt_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const nextCont: SaveResolutionContinuation = {
          sideToResolve,
          remainingActorIds: params.remainingActorIds,
          partialActorNextStrike: params.partialActorNextStrike || null,
          workingList: workingList.map((c) => ({ ...c })),
          anySlowDeferred,
          deferredMoraleTriggers: [...deferredMoraleTriggers],
          isSimultaneousRound,
          currentPhaseSnapshot,
          currentRoundSnapshot,
          isSurpriseSingleTurn,
        };
        const promptState: PendingSavePromptState = {
          promptId,
          actorId: actor.id,
          actorName: actor.name,
          title: params.title,
          sourceName: params.sourceName,
          spec,
          isSpell: params.isSpell,
          spellName: params.spellName,
          casterPeer: params.casterPeer,
          baseDamageRolled: baseDmg,
          damageRolls: dmgRolls,
          damageFaces: dmgFaces,
          targets: targetEntries,
          continuation: nextCont,
        };

        const openPromptNow = () => {
          pendingSavePromptRef.current = promptState;
          setPendingSavePrompt(promptState);
          targetEntries
            .filter((t) => t.status === 'pending' && t.peerId)
            .forEach((t) => {
              hostRef.current?.sendTo(t.peerId!, {
                type: 'SAVE_PROMPT',
                payload: {
                  promptId,
                  combatantId: t.combatantId,
                  title: params.title,
                  sourceName: `${actor.name} · ${params.sourceName}`,
                  summary: spec.summary,
                  saveType: spec.saveType,
                  saveMod: spec.saveMod || 0,
                },
              });
            });
        };

        if (steps.length > 0) {
          setIsResolvingSequence(true);
          seqQueueRef.current = {
            steps: [...steps],
            index: 0,
            onDone: openPromptNow,
          };
          playNextSequenceStep();
        } else {
          openPromptNow();
        }
        return 'paused';
      }

      const outcome = buildSaveOutcomeStep({
        actorName: actor.name,
        title: params.title,
        sourceName: params.sourceName,
        spec,
        isSpell: params.isSpell,
        spellName: params.spellName,
        casterPeer: params.casterPeer,
        baseDamageRolled: baseDmg,
        damageRolls: dmgRolls,
        damageFaces: dmgFaces,
        targets: targetEntries,
        workingList,
        deferredMoraleTriggers,
        isSimultaneousRound,
        currentPhaseSnapshot,
      });
      workingList = outcome.nextList;
      steps.push(outcome.step);
      return 'resolved';
    };

    for (let actorIdx = 0; actorIdx < actors.length; actorIdx++) {
      const actorRef = actors[actorIdx];
      const actor = workingList.find((c) => c.id === actorRef.id) || actorRef;
      const isPartialResume = Boolean(
        actorIdx === 0 && resumeState?.partialActorNextStrike?.actorId === actor.id
      );
      const startStrikeIdx = isPartialResume ? resumeState!.partialActorNextStrike!.nextStrikeIdx : 0;
      const remainingActorIds = actors
        .slice(actorIdx + 1)
        .filter((a) => !resumeState?.partialActorNextStrike || a.id !== actor.id)
        .map((a) => a.id);

      const action = actor.plannedAction;
      const decl = actor.isPc && actor.peerId ? playerDeclsRef.current[actor.peerId] : monsterDeclsRef.current[actor.id];
      const simultaneouslyDying =
        (isSimultaneousAll && (actor.isDead || actor.hp <= 0) && simultaneousStartAlive.has(actor.id)) ||
        (isSimultaneousSide2 && felledInSide1Ref.current.has(actor.id));
      const dyingPrefix = simultaneouslyDying ? 'En el último instante antes de caer, ' : '';

      if (!action) {
        if (decl?.type === 'flee' || decl?.type === 'retreat') {
          // Handle below even if plannedAction wasn't materialized
        } else if (decl?.type === 'spell' || decl?.type === 'turn_undead') {
          // Handled below
        } else if (!actor.isPc && !actor.isNpcAlly && (sideToResolve === 'monsters' || sideToResolve === 'both')) {
          const msg = `${actor.name} vacila sin objetivo asignado y pierde la oportunidad de atacar en este asalto.`;
          steps.push({
            narration: {
              title: `${actor.name} · Sin objetivo`,
              breakdown: msg,
              finalResult: 'Sin acción',
              statusType: 'neutral',
              dice: [],
            },
            logText: `[ASALTO ${currentRoundSnapshot}] ${msg}`,
            logCls: 'sys-msg',
          });
          continue;
        } else {
          continue;
        }
      }

      // 2. OSE Spell Interruption & Resolution (cannot cast if fallen or interrupted)
      if (action?.type === 'spell' || decl?.type === 'spell') {
        const spName = action?.spellName || decl?.spellName || 'Conjuro';
        const isFallenCaster = actor.isDead || actor.hp <= 0 || Boolean(actor.isAtDeathsDoor) || felledInSide1Ref.current.has(actor.id);
        if (isFallenCaster || actor.damageTakenThisRound > 0 || actor.saveFailedThisRound) {
          const peerIdToNotify = actor.isPc ? actor.peerId : null;
          const msg = isFallenCaster
            ? `${actor.name} cae abatido antes de poder completar «${spName}». ¡El conjuro se pierde!`
            : `El dolor y el caos rompen la concentración de ${actor.name}. ¡Su conjuro «${spName}» se desvanece en el aire y se pierde!`;
          steps.push({
            narration: {
              title: `${actor.name} · ${isFallenCaster ? 'Abatido antes de lanzar' : 'Conjuro interrumpido'}`,
              breakdown: msg,
              finalResult: `${spName} perdido`,
              statusType: 'failure',
              dice: [],
            },
            logText: `[CONJURO INTERRUMPIDO] ${msg}`,
            logCls: 'alert-msg',
            onPlay: () => {
              if (peerIdToNotify) hostRef.current?.sendTo(peerIdToNotify, { type: 'SPELL_INTERRUPTED', payload: { spellName: spName } });
              markBotSpellSpent(peerIdToNotify, spName);
            },
          });
          continue;
        }

        const casterPeer = actor.isPc ? actor.peerId : null;
        const casterLevel =
          (actor.isPc && casterPeer ? playersRef.current[casterPeer]?.level : undefined) ||
          (actor.isNpcAlly ? Math.max(1, actor.allyMeta?.level || 1) : undefined) ||
          Math.max(1, parseInt((actor.fullStats as BestiaryMonster | undefined)?.dg || '5', 10) || 5);
        const kind = action?.effectKind || inferSpellEffectKind(spName);
        const spDef = findSpellData(spName, editionRef.current);
        const target = action?.targetId ? workingList.find((t) => t.id === action.targetId) : null;
        const spellSpec = classifySpellSaveAndAoe(spName, casterLevel, editionRef.current);

        // Determine aim point for AoE spells
        const fallbackEnemy = workingList.find(
          (t) =>
            !t.isDead &&
            t.hp > 0 &&
            (actor.isPc || actor.isNpcAlly ? !t.isPc && !t.isNpcAlly && Boolean(t.isRevealed) : t.isPc || Boolean(t.isNpcAlly))
        );
        const aimRef = target || fallbackEnemy || actor;
        const aimPoint = { x: aimRef.x, y: aimRef.y };

        // Sleep in OSE affects up to 2d8 HD without saving throw
        if (kind === 'sleep' && spellSpec?.aoe) {
          const sleepRoll = rollDiceFormula('2d8');
          let budget = sleepRoll.total;
          const inSphere = findCombatantsInAoe(actor, aimPoint, spellSpec.aoe, workingList.filter((c) => c.isPc || Boolean(c.isRevealed)), gridCal, {
            includeAllies: false,
            directTargetId: target?.id || null,
          });
          const getHdNum = (c: Combatant) => {
            if (c.isPc && c.peerId) return playersRef.current[c.peerId]?.level || 1;
            const raw = parseFloat((c.fullStats as BestiaryMonster | undefined)?.dg || '1');
            return isNaN(raw) ? 1 : raw;
          };
          const eligible = inSphere
            .filter((c) => getHdNum(c) <= 4.5)
            .sort((a, b) => getHdNum(a) - getHdNum(b));
          const sleptNames: string[] = [];
          const sleptTargets: Combatant[] = [];
          const sleepSideEffects: (() => void)[] = [];
          for (const tgt of eligible) {
            const cost = Math.max(1, Math.floor(getHdNum(tgt)));
            if (cost <= budget) {
              budget -= cost;
              const res = applyDamageAndMorale(workingList, tgt.id, 0, { isSleep: true, isSaveFail: true });
              workingList = res.nextList;
              sleepSideEffects.push(...res.sideEffects);
              if (tgt.isPc && tgt.peerId) {
                const pid = tgt.peerId;
                sleepSideEffects.push(() => {
                  hostRef.current?.sendTo(pid, { type: 'FORCE_SLEEP', payload: { turns: 16 } });
                });
              }
              sleptNames.push(tgt.name);
              sleptTargets.push(tgt);
            }
          }
          const snapshot = workingList.map((c) => ({ ...c }));
          const msg =
            sleptNames.length > 0
              ? `${dyingPrefix}${actor.name} lanza «${spName}» (${sleepRoll.total} DG). Caen profundamente dormidos: ${sleptNames.join(', ')}.`
              : `${dyingPrefix}${actor.name} lanza «${spName}» (${sleepRoll.total} DG), pero ninguna criatura elegible cae dormida en el área.`;
          steps.push({
            narration: {
              title: `${actor.name} · ${spName}`,
              breakdown: msg,
              finalResult: sleptNames.length > 0 ? `${sleptNames.length} dormido(s)` : 'Sin objetivos afectados',
              statusType: sleptNames.length > 0 ? 'success' : 'neutral',
              dice: sleepRoll.rolls.map((r) => ({ faces: sleepRoll.faces, result: r })),
              ...(sleptTargets.length > 0
                ? {
                    duelClash: {
                      outcome: 'sleep' as const,
                      statusBadge: 'sleep' as const,
                      weaponKind: 'magic' as const,
                      attacker: {
                        id: actor.id,
                        name: actor.name,
                        isPc: actor.isPc,
                        isNpcAlly: actor.isNpcAlly,
                        dead: actor.isDead,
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
            logText: `[CONJURO] ${msg}`,
            logCls: 'roll-msg',
            nextList: snapshot,
            onPlay: () => {
              sleepSideEffects.forEach((fn) => fn());
              if (casterPeer) hostRef.current?.sendTo(casterPeer, { type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
              markBotSpellSpent(casterPeer, spName);
            },
          });
          continue;
        }

        // AoE / Save Spell (Fireball, Lightning Bolt, Hold Person, Cloudkill, Fear, Confusion, etc.)
        if (spellSpec && kind !== 'heal') {
          const affected = spellSpec.aoe
            ? findCombatantsInAoe(actor, aimPoint, spellSpec.aoe, workingList.filter((c) => c.isPc || Boolean(c.isRevealed)), gridCal, {
                includeAllies: spellSpec.aoe.shape === 'sphere',
                directTargetId: target?.id || null,
              })
            : target
              ? [target]
              : [];

          if (affected.length > 0) {
            const status = pauseOrResolveSaveSpec({
              actor,
              title: spName,
              sourceName: spName,
              spec: spellSpec,
              affected,
              isSpell: true,
              spellName: spName,
              casterPeer,
              remainingActorIds,
            });
            if (status === 'paused') return;
            continue;
          }
        }

        if (kind === 'heal' && target) {
          const hFormula = spDef?.f?.match(/\d+d\d+(?:[+-]\d+)?/i)?.[0] || '1d6+1';
          const healRoll = rollDiceFormula(hFormula);
          let healedTotal = target.hp;
          workingList = workingList.map((c) => {
            if (c.id !== target.id) return c;
            healedTotal = Math.min(c.maxHp, c.hp + healRoll.total);
            return { ...c, hp: healedTotal, isDead: false, isAtDeathsDoor: false, isStabilized: false };
          });
          const snapshot = workingList.map((c) => ({ ...c }));
          const msg = `${dyingPrefix}${actor.name} alza la voz e invoca «${spName}» sobre ${target.name}. Una luz cálida cierra sus heridas y le devuelve +${healRoll.total} PG (${healedTotal}/${target.maxHp} PG).`;
          steps.push({
            narration: {
              title: `${actor.name} · ${spName}`,
              breakdown: `${msg}\nTirada: ${hFormula} = +${healRoll.total} PG`,
              finalResult: `+${healRoll.total} PG para ${target.name}`,
              statusType: 'success',
              dice: healRoll.rolls.map((r) => ({ faces: healRoll.faces, result: r })),
            },
            logText: `[CONJURO] ${msg}`,
            logCls: 'roll-msg',
            nextList: snapshot,
            onPlay: () => {
              if (casterPeer) hostRef.current?.sendTo(casterPeer, { type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
              markBotSpellSpent(casterPeer, spName);
              if (target.isPc && target.peerId) {
                hostRef.current?.sendTo(target.peerId, { type: 'APPLY_HP_DELTA', payload: { newHp: healedTotal } });
                syncBotPlayerHp(target.peerId, healedTotal);
              }
            },
          });
        } else if (kind === 'damage' && target) {
          const dFormula = spDef?.f?.match(/\d+d\d+(?:[+-]\d+)?/i)?.[0] || '1d6+1';
          const dmgRoll = rollDiceFormula(dFormula);
          const wasAliveBefore = !target.isDead && target.hp > 0;
          const res = applyDamageAndMorale(workingList, target.id, dmgRoll.total);
          workingList = res.nextList;
          const snapshot = workingList.map((c) => ({ ...c }));
          if (res.diedName && wasAliveBefore && isSimultaneousRound && currentPhaseSnapshot === 'side1_input') {
            felledInSide1Ref.current.add(target.id);
          }
          if (res.killedBaseType) deferredMoraleTriggers.push({ baseType: res.killedBaseType, wasLeader: res.killedWasLeader });
          const fallText = res.diedName ? ` ¡${res.diedName} no resiste el impacto y se desploma!` : '';
          const msg = `${dyingPrefix}${actor.name} descarga el poder arcano de «${spName}» contra ${target.name}, infligiendo ${dmgRoll.total} puntos de daño.${fallText}`;
          steps.push({
            narration: {
              title: `${actor.name} · ${spName}`,
              breakdown: `${msg}\nDaño: ${dFormula} = ${dmgRoll.total}`,
              finalResult: res.diedName ? `${dmgRoll.total} daño · ${res.diedName} cae` : `${dmgRoll.total} de daño`,
              statusType: 'success',
              dice: dmgRoll.rolls.map((r) => ({ faces: dmgRoll.faces, result: r })),
              duelClash: {
                outcome: 'hit',
                weaponKind: /bendici|infortunio|disipar el mal|protecci[oó]n contra el mal|curar|causar heridas|alzar|miedo|maldici[oó]n|comulgar|misi[oó]n/i.test(spName) ? 'holy' : 'magic',
                attacker: {
                  id: actor.id,
                  name: actor.name,
                  isPc: actor.isPc,
                  isNpcAlly: actor.isNpcAlly,
                  dead: actor.isDead,
                },
                target: {
                  id: target.id,
                  name: target.name,
                  isPc: target.isPc,
                  isNpcAlly: target.isNpcAlly,
                  dead: Boolean(res.diedName),
                },
                weaponLabel: spName,
                damageAmount: dmgRoll.total,
              },
            },
            logText: `[CONJURO] ${msg}`,
            logCls: 'roll-msg',
            nextList: snapshot,
            onPlay: () => {
              res.sideEffects.forEach((fn) => fn());
              if (casterPeer) hostRef.current?.sendTo(casterPeer, { type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
              markBotSpellSpent(casterPeer, spName);
            },
          });
        } else {
          const resolvedEff = resolveSpellActiveEffect(spName, spDef?.d || '', casterLevel);
          const recipient = target || actor;
          const msg = `${dyingPrefix}${actor.name} culmina su encantamiento y lanza «${spName}»${target ? ` sobre ${target.name}` : ''}.\n${resolvedEff.summary}`;
          steps.push({
            narration: {
              title: `${actor.name} · ${spName}`,
              breakdown: msg,
              finalResult: resolvedEff.effect ? formatActiveEffectBadge(resolvedEff.effect) : 'Conjuro lanzado',
              statusType: 'success',
              dice: [],
            },
            logText: `[CONJURO] ${msg.replace(/\n/g, ' ')}`,
            logCls: 'roll-msg',
            onPlay: () => {
              if (resolvedEff.effect) {
                if (recipient.isPc && recipient.peerId) {
                  applyEffectToPlayer(recipient.peerId, resolvedEff.effect, resolvedEff.conditions);
                } else {
                  applyEffectToMonsterCombatant(recipient.id, resolvedEff.effect, resolvedEff.conditions);
                }
              }
              if (casterPeer) hostRef.current?.sendTo(casterPeer, { type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
              markBotSpellSpent(casterPeer, spName);
            },
          });
        }
        continue;
      }

      // 3. Turn Undead (cannot turn undead if fallen!)
      if (action?.type === 'turn_undead' || decl?.type === 'turn_undead') {
        const isFallenCleric = actor.isDead || actor.hp <= 0 || Boolean(actor.isAtDeathsDoor) || felledInSide1Ref.current.has(actor.id);
        if (isFallenCleric) {
          const msg = `${actor.name} ha caído antes de poder alzar su símbolo sagrado. ¡No puede expulsar no muertos!`;
          steps.push({
            narration: {
              title: `${actor.name} · Expulsar Muertos fallido`,
              breakdown: msg,
              finalResult: 'Abatido antes de actuar',
              statusType: 'failure',
              dice: [],
            },
            logText: `[EXPULSAR MUERTOS] ${msg}`,
            logCls: 'alert-msg',
          });
          continue;
        }
        const d1 = Math.floor(Math.random() * 6) + 1;
        const d2 = Math.floor(Math.random() * 6) + 1;
        const total = d1 + d2;
        const getUndeadTier = (name: string): number => {
          const n = stripAccents(name);
          if (/esqueleto|skeleton/.test(n)) return 0;
          if (/zombi|zombie/.test(n)) return 1;
          if (/necrofago|ghoul/.test(n)) return 2;
          if (/espectro|tumulario|wight/.test(n)) return 3;
          if (/aparicion|wraith|fantasma|sombra/.test(n)) return 4;
          if (/momia|mummy/.test(n)) return 5;
          if (/albedo|spectre/.test(n)) return 6;
          if (/vampiro|vampire|lich/.test(n)) return 7;
          if (/no[- ]?muerto|undead/.test(n)) return 0;
          return -1;
        };
        const parseHdValue = (dgRaw?: string): number => {
          if (!dgRaw) return 1;
          const m = String(dgRaw).match(/(\d+(?:[.,]\d+)?)/);
          return m ? Math.max(0.5, parseFloat(m[1].replace(',', '.'))) : 1;
        };
        const clericLv = Math.min(11, Math.max(1, action?.clericLevel || decl?.clericLevel || 1));
        const turnTable = action?.turnTable || decl?.turnTable || OSE.tUndead[clericLv] || [];
        const candidates = workingList
          .filter((c) => !c.isPc && !c.isNpcAlly && Boolean(c.isRevealed) && !c.isDead && c.hp > 0)
          .map((c) => ({ c, tier: getUndeadTier(c.name) }))
          .filter((entry) => entry.tier >= 0)
          .sort((a, b) => a.tier - b.tier);

        const expelledIds = new Set<string>();
        const affectedTargets: Combatant[] = [];
        const destroyedNames: string[] = [];
        const turnedNames: string[] = [];
        let hdBudget = 0;

        if (candidates.length > 0) {
          const hd1 = Math.floor(Math.random() * 6) + 1;
          const hd2 = Math.floor(Math.random() * 6) + 1;
          hdBudget = hd1 + hd2;
          let remainingHd = hdBudget;
          for (const entry of candidates) {
            const cell = turnTable[entry.tier] ?? '—';
            const isDestroyed = cell === 'D';
            const isAutoTurn = cell === 'E';
            const needed = !isDestroyed && !isAutoTurn && cell !== '—' ? parseInt(cell, 10) : NaN;
            const success = isDestroyed || isAutoTurn || (!isNaN(needed) && total >= needed);
            if (!success) continue;
            const hd = entry.c.fullStats && 'dg' in entry.c.fullStats ? parseHdValue(entry.c.fullStats.dg) : 1;
            if (expelledIds.size > 0 && remainingHd < hd) continue;
            expelledIds.add(entry.c.id);
            affectedTargets.push(entry.c);
            remainingHd -= hd;
            if (isDestroyed) destroyedNames.push(entry.c.name);
            else turnedNames.push(entry.c.name);
            if (remainingHd <= 0) break;
          }
        }

        const affectedNames = [...destroyedNames, ...turnedNames];
        let turnSnapshot: Combatant[] | undefined;
        if (expelledIds.size > 0) {
          workingList = workingList.map((c) =>
            expelledIds.has(c.id)
              ? { ...c, hp: 0, isDead: true, isFleeing: true, hasFled: true, isRevealed: false, lootItems: [], hasActed: true, plannedAction: null }
              : c
          );
          turnSnapshot = workingList.map((c) => ({ ...c }));
        }

        const outcomeMsg =
          candidates.length === 0
            ? `${actor.name} alza su símbolo sagrado, pero no hay muertos vivientes activos en el combate.`
            : affectedNames.length > 0
              ? `${actor.name} alza su símbolo sagrado (2d6 = ${d1}+${d2} = ${total}; alcance ${hdBudget} DG) y ${destroyedNames.length > 0 ? `destruye a ${destroyedNames.join(', ')}` : ''}${destroyedNames.length > 0 && turnedNames.length > 0 ? ' y ' : ''}${turnedNames.length > 0 ? `expulsa a ${turnedNames.join(', ')}` : ''} fuera de la escena activa.`
              : `${actor.name} alza su símbolo sagrado (2d6 = ${d1}+${d2} = ${total}), pero los no muertos resisten la expulsión.`;

        const duelTargets = affectedTargets.length > 0 ? affectedTargets : candidates.map((e) => e.c);
        const allDestroyed = affectedTargets.length > 0 && destroyedNames.length === affectedTargets.length;
        const turnDuelClash =
          duelTargets.length > 0
            ? {
                outcome: (affectedTargets.length > 0 ? 'turn' : 'miss') as 'turn' | 'miss',
                statusBadge: 'turn' as const,
                weaponKind: 'holy' as const,
                attacker: {
                  id: actor.id,
                  name: actor.name,
                  isPc: actor.isPc,
                  isNpcAlly: actor.isNpcAlly,
                  dead: actor.isDead,
                },
                target: {
                  id: duelTargets[0].id,
                  name: duelTargets[0].name,
                  isPc: duelTargets[0].isPc,
                  isNpcAlly: duelTargets[0].isNpcAlly,
                  dead: duelTargets[0].isDead,
                },
                extraTargets: duelTargets.slice(1).map((u) => ({
                  id: u.id,
                  name: u.name,
                  isPc: u.isPc,
                  isNpcAlly: u.isNpcAlly,
                  dead: u.isDead,
                })),
                weaponLabel:
                  affectedTargets.length === 0
                    ? 'Símbolo Sagrado · Resistido'
                    : allDestroyed
                      ? 'Símbolo Sagrado · Destruidos'
                      : 'Símbolo Sagrado · Expulsar',
              }
            : undefined;

        steps.push({
          narration: {
            title: `${actor.name} · Expulsar Muertos`,
            breakdown: outcomeMsg,
            finalResult:
              candidates.length === 0
                ? 'Sin objetivos'
                : affectedNames.length > 0
                  ? `${destroyedNames.length > 0 ? '¡DESTRUIDOS!' : '¡EXPULSADOS!'} (${affectedNames.length})`
                  : `Fallo (${total})`,
            statusType: affectedNames.length > 0 ? 'success' : candidates.length === 0 ? 'neutral' : 'failure',
            dice: [{ faces: 6, result: d1 }, { faces: 6, result: d2 }],
            ...(turnDuelClash ? { duelClash: turnDuelClash } : {}),
          },
          logText: `[EXPULSAR MUERTOS] ${outcomeMsg}`,
          logCls: affectedNames.length > 0 ? 'sys-msg' : 'roll-msg',
          nextList: turnSnapshot,
        });
        continue;
      }

      // 4. Flee / Retreat
      if (action?.type === 'flee' || decl?.type === 'flee') {
        let movedDist = actor.movementSpentThisRound;
        if (!actor.isPc && actor.movementSpentThisRound === 0 && actor.movementRemaining > 0) {
          const opposing = workingList.filter(
            (o) =>
              Boolean(o.isPc || o.isNpcAlly) !== Boolean(actor.isPc || actor.isNpcAlly) &&
              (o.isPc || Boolean(o.isRevealed)) &&
              !o.isDead &&
              !o.hasFled &&
              o.hp > 0
          );
          const step = findEscapeStepOnMap(actor, workingList, opposing, actor.movementRemaining, gridCalRef.current);
          if (step) {
            movedDist = step.distFeet;
            workingList = workingList.map((c) =>
              c.id === actor.id
                ? {
                    ...c,
                    x: step.x,
                    y: step.y,
                    movementSpentThisRound: step.distFeet,
                    movementRemaining: Math.max(0, c.movementRemaining - step.distFeet),
                    movedThisTurn: true,
                    isFleeing: true,
                    autoRetreatBonus: true,
                  }
                : c
            );
          } else {
            workingList = workingList.map((c) => (c.id === actor.id ? { ...c, isFleeing: true, autoRetreatBonus: true } : c));
          }
        } else {
          workingList = workingList.map((c) => (c.id === actor.id ? { ...c, isFleeing: true, autoRetreatBonus: true } : c));
        }
        const snapshot = workingList.map((c) => ({ ...c }));
        const fleeSpeed = getCombatantExplorationSpeed(actor);
        const msg = `${actor.name} da la espalda al combate y huye${movedDist > 0 ? ` recorriendo ${movedDist}’` : ''} (máx ${fleeSpeed}’ de exploración; pierde su escudo y concede +2 a los ataques enemigos).`;
        steps.push({
          narration: {
            title: `${actor.name} · Huida`,
            breakdown: msg,
            finalResult: 'Huye del combate',
            statusType: 'failure',
            dice: [],
          },
          logText: `[HUIDA] ${msg}`,
          logCls: 'alert-msg',
          nextList: snapshot,
        });
        continue;
      }
      if (action?.type === 'retreat' || decl?.type === 'retreat') {
        const halfMov = Math.floor(actor.movementTotal / 2);
        const msg = `${actor.name} retrocede defensivamente${actor.movementSpentThisRound > 0 ? ` ${actor.movementSpentThisRound}’` : ''} manteniendo la guardia en alto (mitad de velocidad de combate: máx ${halfMov}’, sin atacar).`;
        steps.push({
          narration: {
            title: `${actor.name} · Retirada defensiva`,
            breakdown: msg,
            finalResult: 'Retroceso controlado',
            statusType: 'neutral',
            dice: [],
          },
          logText: `[RETIRADA] ${msg}`,
          logCls: 'sys-msg',
        });
        continue;
      }

      // 4B. Stabilize dying ally (automatic when spending full turn beside fallen ally, no roll)
      if (action?.type === 'stabilize') {
        const isFallenHealer = actor.isDead || actor.hp <= 0 || Boolean(actor.isAtDeathsDoor) || felledInSide1Ref.current.has(actor.id);
        const tgt = action.targetId ? workingList.find((c) => c.id === action.targetId) : null;
        if (isFallenHealer || !tgt || tgt.isDead || tgt.hp > 0 || !tgt.isAtDeathsDoor) {
          const msg = isFallenHealer
            ? `${actor.name} cae antes de poder estabilizar a su compañero.`
            : `${actor.name} intenta estabilizar, pero el objetivo ya no lo necesita o ha muerto.`;
          steps.push({
            narration: {
              title: `${actor.name} · Estabilizar`,
              breakdown: msg,
              finalResult: 'Sin efecto',
              statusType: 'neutral',
              dice: [],
            },
            logText: `[ESTABILIZAR] ${msg}`,
            logCls: 'sys-msg',
          });
          continue;
        }
        workingList = workingList.map((c) =>
          c.id === tgt.id ? { ...c, isStabilized: true } : c
        );
        const snapshot = workingList.map((c) => ({ ...c }));
        const msg = `${actor.name} gasta su turno junto a ${tgt.name} y le aplica primeros auxilios (regla opcional Al Borde de la Muerte: automático, sin tirada). ${tgt.name} queda estabilizado en ${tgt.hp} PG y deja de desangrarse, aunque sigue inconsciente hasta recibir curación.`;
        steps.push({
          narration: {
            title: `${actor.name} → ${tgt.name} · Estabilizar`,
            breakdown: msg,
            finalResult: '¡ESTABILIZADO!',
            statusType: 'success',
            dice: [],
          },
          logText: `[ESTABILIZADO] ${msg}`,
          logCls: 'sys-msg',
          nextList: snapshot,
        });
        continue;
      }

      // 5. Monster Breath / Gaze / Aura / Spit OR Standard Melee/Missile Attack
      if (action && (action.type === 'melee' || action.type === 'missile')) {
        const monsterNotes =
          actor.fullStats && 'notas' in actor.fullStats && Array.isArray(actor.fullStats.notas)
            ? actor.fullStats.notas
            : [];
        const monsterHd = Math.max(
          1,
          parseInt((actor.fullStats as BestiaryMonster | undefined)?.dg || '3', 10) || 3
        );
        const monsterAtkSpec = !actor.isPc && !actor.isNpcAlly
          ? classifyMonsterAttackSpec(actor.name, action.weaponName || '', monsterNotes, monsterHd)
          : null;

        // 5A. Automatic-hit AoE Breath Weapon, Aura, Gaze, or Spit (Saving Throw required!)
        if (monsterAtkSpec && monsterAtkSpec.autoHit) {
          const aimTarget =
            (action.targetId ? workingList.find((t) => t.id === action.targetId && !t.isDead && t.hp > 0) : null) ||
            workingList.find((t) => (t.isPc || t.isNpcAlly) && !t.isDead && t.hp > 0);
          const aimPoint = aimTarget ? { x: aimTarget.x, y: aimTarget.y } : { x: actor.x + 60, y: actor.y };
          const aoeSpec = monsterAtkSpec.aoe || { shape: 'single', rangeFt: 30 };
          const affected = findCombatantsInAoe(actor, aimPoint, aoeSpec, workingList.filter((c) => c.isPc || Boolean(c.isRevealed)), gridCal, {
            includeAllies: false,
            directTargetId: action.targetId || null,
          });
          if (affected.length === 0) {
            const msg = `${actor.name} desata ${action.weaponName || 'su ataque especial'}, pero ningún enemigo queda dentro del área.`;
            steps.push({
              narration: {
                title: `${actor.name} · ${action.weaponName || 'Área'}`,
                breakdown: msg,
                finalResult: 'Sin objetivos alcanzados',
                statusType: 'neutral',
                dice: [],
              },
              logText: `[ÁREA] ${msg}`,
              logCls: 'sys-msg',
            });
            continue;
          }
          const status = pauseOrResolveSaveSpec({
            actor,
            title: action.weaponName || 'Ataque especial',
            sourceName: action.weaponName || 'Ataque especial',
            spec: monsterAtkSpec,
            affected,
            isSpell: false,
            remainingActorIds,
          });
          if (status === 'paused') return;
          continue;
        }

        // 5B. Standard Melee / Missile Attacks (possibly with Save rider on hit!)
        const target = workingList.find((t) => t.id === action.targetId);
        if (!target || target.isDead || target.hp <= 0) {
          const msg = `${actor.name} busca a su objetivo, pero ya ha caído antes de recibir el golpe.`;
          steps.push({
            narration: {
              title: `${actor.name} · Objetivo caído`,
              breakdown: msg,
              finalResult: 'Sin efecto',
              statusType: 'neutral',
              dice: [],
            },
            logText: `[COMBATE] ${msg}`,
            logCls: 'sys-msg',
          });
          continue;
        }

        if (target.coverLevel === 'total' && action.type === 'missile') {
          const msg = `${actor.name} apunta a ${target.name}, pero este se encuentra tras cobertura total y el disparo resulta imposible.`;
          steps.push({
            narration: {
              title: `${actor.name} · Cobertura total`,
              breakdown: msg,
              finalResult: 'Disparo bloqueado',
              statusType: 'failure',
              dice: [],
            },
            logText: `[COMBATE] ${msg}`,
            logCls: 'sys-msg',
          });
          continue;
        }

        const distFt = getChebyshevFeet(actor, target, gridCal);
        if (action.type === 'melee' && distFt > gridCal.scaleFeet * 1.65) {
          const msg = `${actor.name} intenta alcanzar a ${target.name} en cuerpo a cuerpo, pero se encuentra demasiado lejos (${distFt}’).`;
          steps.push({
            narration: {
              title: `${actor.name} · Fuera de alcance`,
              breakdown: msg,
              finalResult: `Distancia: ${distFt}’`,
              statusType: 'failure',
              dice: [],
            },
            logText: `[COMBATE] ${msg}`,
            logCls: 'sys-msg',
          });
          continue;
        }

        const wLabel = action.weaponName || 'Ataque';
        const dmgFormula = action.dmgFormula || '1d6';
        const atkCount = Math.max(1, action.count || 1);
        const atkBonus = typeof action.ba === 'number' ? action.ba : actor.thac0Bonus;

        let rangeMod = 0;
        if (action.type === 'missile') {
          const rm = getWeaponRangeMod(wLabel, distFt);
          if (rm.mod === null) {
            const msg = `${actor.name} intenta disparar (${wLabel}) contra ${target.name}, pero la distancia (${distFt}’) supera el alcance (${rm.label}).`;
            steps.push({
              narration: {
                title: `${actor.name} · Fuera de alcance`,
                breakdown: msg,
                finalResult: rm.label,
                statusType: 'failure',
                dice: [],
              },
              logText: `[COMBATE] ${msg}`,
              logCls: 'sys-msg',
            });
            continue;
          }
          rangeMod = rm.mod;
        }

        const actorEffMods = actor.isPc ? { atk: 0, dmg: 0 } : calculateEffectModifiers(actor.effects);
        const targetEffMods = target.isPc ? { effectiveAcAsc: target.ac } : calculateEffectModifiers(target.effects, target.ac);
        const coverBonus = target.coverLevel === 'partial' ? 2 : target.coverLevel === 'heavy' ? 4 : 0;
        const vulnerableTarget = target.isFleeing || target.autoRetreatBonus;
        const shieldLost = vulnerableTarget ? target.shieldBonus : 0;
        const baseTargetAcAsc = targetEffMods.effectiveAcAsc ?? target.ac;
        const targetAcAsc = baseTargetAcAsc + coverBonus - shieldLost;
        const vulnBonus = vulnerableTarget ? 2 : 0;
        const totalMod = atkBonus + actorEffMods.atk + rangeMod + vulnBonus;

        let ammoNote = '';
        let ammoSnapshotNeeded = false;
        if (!isPartialResume && action.type === 'missile' && !actor.isPc) {
          if (action.reqAmmo) {
            const availAmmo = countMonsterAmmo(actor.lootItems, action.reqAmmo);
            if (action.fromLoot && availAmmo <= 0) {
              const msg = `${actor.name} intenta disparar (${wLabel}), pero no le queda munición (${action.reqAmmo}).`;
              steps.push({
                narration: {
                  title: `${actor.name} · Sin munición`,
                  breakdown: msg,
                  finalResult: 'Disparo imposible',
                  statusType: 'failure',
                  dice: [],
                },
                logText: `[COMBATE] ${msg}`,
                logCls: 'sys-msg',
              });
              continue;
            }
            if (availAmmo > 0) {
              const consumed = consumeMonsterAmmo(actor.lootItems, action.reqAmmo);
              if (consumed) {
                workingList = workingList.map((c) => (c.id === actor.id ? { ...c, lootItems: consumed.nextLoot } : c));
                ammoNote = ` (Munición restante: ${consumed.remaining})`;
                ammoSnapshotNeeded = true;
              }
            }
          } else if (action.fromLoot && action.thrownKey) {
            const nextLoot = consumeMonsterThrownItem(actor.lootItems, action.thrownKey);
            workingList = workingList.map((c) => (c.id === actor.id ? syncMonsterGear(c, nextLoot) : c));
            ammoNote = ' (Arma arrojada)';
            ammoSnapshotNeeded = true;
          }
        }

        for (let strike = startStrikeIdx; strike < atkCount; strike++) {
          const latestTarget = workingList.find((t) => t.id === target.id);
          if (!latestTarget || latestTarget.isDead || latestTarget.hp <= 0) break;

          const d20 = Math.floor(Math.random() * 20) + 1;
          const totalAtk = d20 + totalMod;
          const isCrit = d20 === 20;
          const isFumble = d20 === 1;
          const hit = isCrit || (!isFumble && totalAtk >= targetAcAsc);
          const strikeSuffix = atkCount > 1 ? ` (${strike + 1}/${atkCount})` : '';
          const modDetail = `d20 (${d20})${totalMod !== 0 ? ` ${OSE.fS(totalMod)}` : ''} = ${totalAtk} vs CA ${targetAcAsc}`;

          if (hit) {
            const hasSpecialDmg = /especial|parálisis|petrificación|veneno|hedor|ceguera|amnesia/i.test(dmgFormula) && !/\d+d\d+/i.test(dmgFormula);
            const dmgClean = dmgFormula.replace(/\s*\(x(\d+)\)/i, '');
            const multMatch = dmgFormula.match(/\(x(\d+)\)/i);
            const mult = multMatch ? parseInt(multMatch[1], 10) : 1;
            const dmgRes = hasSpecialDmg ? { total: 0, rolls: [], faces: 6, modifier: 0 } : rollDiceFormula(dmgClean);
            const finalDmg = hasSpecialDmg ? 0 : Math.max(1, dmgRes.total * mult + actorEffMods.dmg);

            const wasAliveBefore = !latestTarget.isDead && latestTarget.hp > 0;
            const res = applyDamageAndMorale(workingList, target.id, finalDmg);
            workingList = res.nextList;
            const snapshot = workingList.map((c) => ({ ...c }));
            if (res.diedName && wasAliveBefore && isSimultaneousRound && currentPhaseSnapshot === 'side1_input') {
              felledInSide1Ref.current.add(target.id);
            }
            if (res.killedBaseType) {
              deferredMoraleTriggers.push({ baseType: res.killedBaseType, wasLeader: res.killedWasLeader });
            }

            const updatedTarget = res.nextList.find((c) => c.id === target.id);
            const wound = updatedTarget ? getNarrativeWoundState(updatedTarget.hp, updatedTarget.maxHp) : null;
            const verb = hitVerbs[(strike + d20) % hitVerbs.length];
            const opener = isCrit
              ? `¡Golpe crítico natural! ${dyingPrefix}${actor.name} desata toda su fuerza con ${wLabel} y ${verb} ${target.name}`
              : `${dyingPrefix}${actor.name} ataca con ${wLabel} y ${verb} ${target.name}`;
            const woundLine =
              !res.diedName && wound && wound.severity !== 'none'
                ? ` — ${target.name} ${wound.phrase}`
                : '';
            const fallLine = res.diedName ? `\n☠︎ ¡${res.diedName.toUpperCase()} CAE ABATIDO AL SUELO!` : '';
            const dmgPhrase = finalDmg > 0 ? `, causando ${finalDmg} PG de daño` : '';
            const msg = `${opener}${dmgPhrase}${woundLine}.${res.diedName ? ` ¡${res.diedName} cae abatido al suelo!` : ''}`;
            steps.push({
              narration: {
                title: `${actor.name}${strikeSuffix} → ${target.name}`,
                breakdown: `¡IMPACTO! ${opener}${dmgPhrase}${woundLine}.${fallLine}\nAtaque: ${modDetail}${finalDmg > 0 ? `\nDaño: ${dmgFormula} = ${finalDmg}` : ''}`,
                finalResult: res.diedName
                  ? `☠︎ ¡${res.diedName.toUpperCase()} CAE ABATIDO! (${finalDmg} PG)`
                  : finalDmg > 0
                    ? `¡IMPACTO! ${finalDmg} PG de daño${wound && wound.severity !== 'none' ? ` · ${wound.label}` : ''}`
                    : `¡IMPACTO! (${wLabel})`,
                statusType: 'failure',
                dice: [{ faces: 20, result: d20 }, ...dmgRes.rolls.map((r) => ({ faces: dmgRes.faces, result: r }))],
                duelClash: {
                  outcome: isCrit ? 'crit' : 'hit',
                  attacker: {
                    id: actor.id,
                    name: actor.name,
                    isPc: actor.isPc,
                    isNpcAlly: actor.isNpcAlly,
                    dead: actor.isDead,
                  },
                  target: {
                    id: target.id,
                    name: target.name,
                    isPc: target.isPc,
                    isNpcAlly: target.isNpcAlly,
                    dead: Boolean(res.diedName),
                  },
                  weaponLabel: wLabel,
                  damageAmount: finalDmg > 0 ? finalDmg : undefined,
                },
              },
              logText: `[IMPACTO] ${msg} (${modDetail})`,
              logCls: 'roll-msg',
              nextList: snapshot,
              onPlay: () => {
                res.sideEffects.forEach((fn) => fn());
              },
            });

            // Trigger Saving Throw rider if target is still alive and attack carries Poison / Paralysis / Petrification / etc.
            if (
              monsterAtkSpec &&
              monsterAtkSpec.onMeleeHitOnly &&
              updatedTarget &&
              !updatedTarget.isDead &&
              updatedTarget.hp > 0
            ) {
              const pInfo = updatedTarget.isPc && updatedTarget.peerId ? playersRef.current[updatedTarget.peerId] || null : null;
              if (monsterAtkSpec.elfImmune && isCombatantElf(updatedTarget, pInfo)) {
                steps.push({
                  narration: {
                    title: `${updatedTarget.name} · Inmunidad élfica`,
                    breakdown: `${updatedTarget.name} es un elfo e ignora por completo el efecto paralizante de ${actor.name}.`,
                    finalResult: 'Inmune a la parálisis',
                    statusType: 'success',
                    dice: [],
                  },
                  logText: `[INMUNIDAD] ${updatedTarget.name} es inmune a la parálisis de ${actor.name}.`,
                  logCls: 'sys-msg',
                });
              } else {
                const status = pauseOrResolveSaveSpec({
                  actor,
                  title: `${wLabel} (Efecto secundario)`,
                  sourceName: wLabel,
                  spec: monsterAtkSpec,
                  affected: [updatedTarget],
                  isSpell: false,
                  remainingActorIds,
                  partialActorNextStrike:
                    strike + 1 < atkCount ? { actorId: actor.id, nextStrikeIdx: strike + 1 } : null,
                });
                if (status === 'paused') return;
              }
            }
          } else {
            const verb = missVerbs[(strike + d20) % missVerbs.length];
            const msg = isFumble
              ? `¡Pifia natural! ${dyingPrefix}${actor.name} pierde el equilibrio al atacar con ${wLabel} y el golpe se pierde lejos de ${target.name}.${ammoNote}`
              : `${dyingPrefix}${actor.name} arremete con ${wLabel}, pero ${verb} ${target.name} sin causar daño.${ammoNote}`;
            const missSnapshot = ammoSnapshotNeeded ? workingList.map((c) => ({ ...c })) : undefined;
            steps.push({
              narration: {
                title: `${actor.name}${strikeSuffix} → ${target.name}`,
                breakdown: `${msg}\nAtaque: ${modDetail}`,
                finalResult: isFumble ? 'PIFIA NATURAL · Fallo' : 'FALLO',
                statusType: 'failure',
                dice: [{ faces: 20, result: d20 }],
                duelClash: {
                  outcome: isFumble ? 'fumble' : 'miss',
                  attacker: {
                    id: actor.id,
                    name: actor.name,
                    isPc: actor.isPc,
                    isNpcAlly: actor.isNpcAlly,
                    dead: actor.isDead,
                  },
                  target: {
                    id: target.id,
                    name: target.name,
                    isPc: target.isPc,
                    isNpcAlly: target.isNpcAlly,
                    dead: target.isDead,
                  },
                  weaponLabel: wLabel,
                },
              },
              logText: `[FALLO] ${msg} (${modDetail})`,
              logCls: 'roll-msg',
              nextList: missSnapshot,
            });
          }
        }

        if (action.type === 'missile' && actor.isPc && actor.peerId && (action.reqAmmo || action.thrownKey)) {
          const shooterPeer = actor.peerId;
          const ammo = action.reqAmmo || null;
          const thrown = action.thrownKey || null;
          const lastIdx = steps.length - 1;
          if (lastIdx >= 0) {
            const prevOnPlay = steps[lastIdx].onPlay;
            steps[lastIdx].onPlay = () => {
              prevOnPlay?.();
              hostRef.current?.sendTo(shooterPeer, {
                type: 'MISSILE_FIRED',
                payload: { reqAmmo: ammo, thrownKey: thrown },
              });
            };
          }
        }
      }
    }

    const finalWorking =
      sideToResolve === 'slow'
        ? workingList.map((c) => (c.plannedAction?.isSlowWeapon ? { ...c, plannedAction: null } : c))
        : workingList;

    const advanceAfterSequence = () => {
      setCombatants(finalWorking);
      if (deferredMoraleTriggers.length > 0) {
        checkMoraleTriggersAfterDeath(deferredMoraleTriggers, finalWorking);
      }

      // Check TPK (Aniquilación Total) or all-PC escape first
      const anyPcInCombat = finalWorking.some((c) => c.isPc);
      const survivingPcs = finalWorking.filter((c) => c.isPc && !c.isDead && !c.hasFled).length;
      if (anyPcInCombat && survivingPcs === 0 && combatActiveRef.current) {
        const anyFledPc = finalWorking.some((c) => c.isPc && c.hasFled);
        setCombatActive(false);
        setCombatPhase('idle');
        setRoundNumber(1);
        setIsFreeSurpriseRound(false);
        setRoundIsSimultaneous(false);
        setPlayerDecls({});
        setMonsterDecls({});
        setActiveSide(null);
        setActiveActorId(null);
        setSelectedTargetId(null);
        syncStateToPlayers({
          combatActive: false,
          phase: 'idle',
          roundNumber: 1,
          isFreeSurpriseRound: false,
          roundIsSimultaneous: false,
          combatants: finalWorking,
          activeSide: null,
          activeActorId: null,
        });
        if (anyFledPc) {
          addLog('[HUIDA DEL GRUPO] Todos los aventureros supervivientes han escapado de la escena.', 'sys-msg');
          enqueueDramaticBanner({
            kind: 'victory',
            title: '¡HUIDA DEL GRUPO!',
            subtitle: 'Los supervivientes logran escapar de la escena.',
            durationMs: 3600,
          }, true);
        } else {
          addLog('[ANIQUILACIÓN TOTAL] Todos los aventureros han perecido. Fin del combate.', 'alert-msg');
          enqueueDramaticBanner({
            kind: 'tpk',
            title: '¡ANIQUILACIÓN TOTAL!',
            subtitle: 'Todo el grupo ha perecido. Solo queda el silencio en la oscuridad.',
            durationMs: 4200,
          }, true);
        }
        return;
      }

      // Check Victory Condition: all enemies defeated, fleeing, or expelled
      const livingEnemies = finalWorking.filter((c) => !c.isPc && !c.isNpcAlly && !c.isDead && !c.isFleeing && !c.hasFled && c.hp > 0).length;
      if (livingEnemies === 0 && combatActiveRef.current) {
        const victoryList = finalWorking.map((c) =>
          !c.isPc && !c.isNpcAlly && c.isFleeing ? { ...c, hasFled: true, isRevealed: false, lootItems: [], plannedAction: null } : c
        );
        setCombatants(victoryList);
        setCombatActive(false);
        setCombatPhase('idle');
        setRoundNumber(1);
        setIsFreeSurpriseRound(false);
        setRoundIsSimultaneous(false);
        setPlayerDecls({});
        setMonsterDecls({});
        setActiveSide(null);
        setActiveActorId(null);
        setSelectedTargetId(null);
        syncStateToPlayers({
          combatActive: false,
          phase: 'idle',
          roundNumber: 1,
          isFreeSurpriseRound: false,
          roundIsSimultaneous: false,
          combatants: victoryList,
          activeSide: null,
          activeActorId: null,
        });
        addLog('[VICTORIA] ¡Todos los enemigos han sido derrotados o expulsados! El combate ha finalizado con éxito.', 'sys-msg');
        enqueueDramaticBanner({
          kind: 'victory',
          title: '¡VICTORIA!',
          subtitle: 'Todos los enemigos han caído o huido. El grupo prevalece.',
          durationMs: 3800,
        }, true);
        return;
      }

      const finishRoundAndBleed = (currList: Combatant[]) => {
        // Resolve escape attempts for combatants who entered Flee ('Huida') and survived the round using OSE speed comparison
        const escapedSnap = currList.map((c) => ({ ...c }));
        const newlyEscapedPcPeers: { peerId: string; name: string }[] = [];
        const failedFleePcNotices: { peerId: string; message: string }[] = [];
        let nextList = currList.map((c) => {
          if (c.isFleeing && !c.hasFled) {
            const evalRes = evaluateCombatantEscapeOnMap(c, escapedSnap);
            if (evalRes.canEscape) {
              if (c.isPc) {
                if (c.peerId) newlyEscapedPcPeers.push({ peerId: c.peerId, name: c.name });
                addLog(
                  `[HUIDA EXITOSA] ${c.name} (${evalRes.moverSpeed}’) supera a ${evalRes.fastestPursuerName ? `${evalRes.fastestPursuerName} (${evalRes.fastestPursuerSpeed}’)` : 'sus perseguidores'} y escapa de la escena.`,
                  'sys-msg'
                );
                return { ...c, hasFled: true, isRevealed: false, plannedAction: null };
              }
              addLog(
                `[HUIDA EXITOSA] ${c.name} (${evalRes.moverSpeed}’) supera en velocidad a sus perseguidores y escapa sin dejar botín.`,
                'sys-msg'
              );
              return { ...c, hasFled: true, isRevealed: false, lootItems: [], plannedAction: null };
            }
            if (evalRes.reason === 'outpaced_by_pursuers') {
              const failMsg = `${c.name} (${evalRes.moverSpeed}’ expl.) no logra huir: ${evalRes.fastestPursuerName} (${evalRes.fastestPursuerSpeed}’ expl.) es igual o más rápido.`;
              addLog(`[HUIDA FALLIDA] ${failMsg}`, 'alert-msg');
              if (c.isPc) {
                if (c.peerId && !c.peerId.startsWith('bot_')) {
                  failedFleePcNotices.push({ peerId: c.peerId, message: failMsg });
                }
                return { ...c, isFleeing: false, autoRetreatBonus: false, plannedAction: null };
              }
            }
          }
          return c;
        });

        newlyEscapedPcPeers.forEach((ep) => {
          hostRef.current?.sendTo(ep.peerId, { type: 'PC_FLED', payload: { charName: ep.name } });
        });
        failedFleePcNotices.forEach((fn) => {
          hostRef.current?.sendTo(fn.peerId, {
            type: 'DM_BROADCAST',
            payload: {
              title: 'HUIDA IMPEDIDA',
              message: `${fn.message}\n\nSegún el reglamento OSE, solo puedes escapar si tu velocidad supera a la de los enemigos activos. Tendrás que soltar carga, distraerlos o combatir.`,
            },
          });
        });

        // Re-check if all remaining PCs fled or perished
        const hasPcs = nextList.some((c) => c.isPc);
        if (hasPcs && nextList.filter((c) => c.isPc && !c.isDead && !c.hasFled).length === 0 && combatActiveRef.current) {
          const anyFledPc = nextList.some((c) => c.isPc && c.hasFled);
          setCombatants(nextList);
          setCombatActive(false);
          setCombatPhase('idle');
          setActiveSide(null);
          setActiveActorId(null);
          syncStateToPlayers({
            combatActive: false,
            phase: 'idle',
            combatants: nextList,
            activeSide: null,
            activeActorId: null,
          });
          if (anyFledPc) {
            addLog('[HUIDA DEL GRUPO] Todos los aventureros supervivientes han escapado de la escena.', 'sys-msg');
            enqueueDramaticBanner({
              kind: 'victory',
              title: '¡HUIDA DEL GRUPO!',
              subtitle: 'Los supervivientes logran escapar de la escena.',
              durationMs: 3600,
            }, true);
          } else {
            addLog('[ANIQUILACIÓN TOTAL] Todos los aventureros han perecido. Fin del combate.', 'alert-msg');
            enqueueDramaticBanner({
              kind: 'tpk',
              title: '¡ANIQUILACIÓN TOTAL!',
              subtitle: 'Todo el grupo ha perecido. Solo queda el silencio en la oscuridad.',
              durationMs: 4200,
            }, true);
          }
          return;
        }

        // Re-check victory if escaping monsters left 0 active enemies
        if (nextList.filter((c) => !c.isPc && !c.isNpcAlly && !c.isDead && !c.isFleeing && !c.hasFled && c.hp > 0).length === 0 && combatActiveRef.current) {
          const victoryList = nextList.map((c) =>
            !c.isPc && !c.isNpcAlly && c.isFleeing ? { ...c, hasFled: true, isRevealed: false, lootItems: [], plannedAction: null } : c
          );
          setCombatants(victoryList);
          setCombatActive(false);
          setCombatPhase('idle');
          setActiveSide(null);
          setActiveActorId(null);
          syncStateToPlayers({
            combatActive: false,
            phase: 'idle',
            combatants: victoryList,
            activeSide: null,
            activeActorId: null,
          });
          addLog('[VICTORIA] ¡Todos los enemigos han caído o huido de la escena!', 'sys-msg');
          enqueueDramaticBanner({
            kind: 'victory',
            title: '¡VICTORIA!',
            subtitle: 'Todos los enemigos han caído o huido. El grupo prevalece.',
            durationMs: 3800,
          }, true);
          return;
        }

        if (houseRules2026Ref.current.deathsDoor) {
          nextList = nextList.map((c) => {
            if (c.isPc && !c.isDead && !c.hasFled && !c.isStabilized && c.hp <= 0 && c.hp > -10) {
              const nextHp = c.hp - 1;
              const died = nextHp <= -10;
              if (c.peerId) {
                hostRef.current?.sendTo(c.peerId, { type: 'APPLY_HP_DELTA', payload: { newHp: nextHp } });
                if (died) hostRef.current?.sendTo(c.peerId, { type: 'PC_DEATH', payload: {} });
              }
              if (died) {
                enqueueDramaticBanner({
                  kind: 'death_pc',
                  title: `¡${c.name.toUpperCase()} HA CAÍDO!`,
                  subtitle: pickPcDeathLine(c.name),
                  durationMs: 2800,
                }, true);
              }
              addLog(
                died
                  ? `[MUERTE] ${c.name} alcanza -10 PG por hemorragia y muere.`
                  : `[DESANGRAMIENTO] ${c.name} pierde 1 PG al borde de la muerte (${nextHp} PG).`,
                'alert-msg'
              );
              return { ...c, hp: nextHp, isDead: died, isAtDeathsDoor: !died, isStabilized: false };
            }
            return c;
          });
          if (hasPcs && nextList.filter((c) => c.isPc && !c.isDead && !c.hasFled).length === 0 && combatActiveRef.current) {
            setCombatants(nextList);
            setCombatActive(false);
            setCombatPhase('idle');
            addLog('[ANIQUILACIÓN TOTAL] El último superviviente se ha desangrado. Fin del combate.', 'alert-msg');
            enqueueDramaticBanner({
              kind: 'tpk',
              title: '¡ANIQUILACIÓN TOTAL!',
              subtitle: 'Todo el grupo ha perecido. Solo queda el silencio en la oscuridad.',
              durationMs: 4200,
            }, true);
            return;
          }
        }
        // Advance round-based effects on DM side (combatants + players) in lockstep with clients
        const expiredByPeer = new Map<string, ActiveEffect[]>();
        nextList = nextList.map((c) => {
          if (!c.effects || c.effects.length === 0) return c;
          let changed = false;
          const kept: ActiveEffect[] = [];
          for (const ef of c.effects) {
            if (ef.unit === 'rounds' && ef.duration !== null && ef.duration !== undefined) {
              changed = true;
              const rem = ef.duration - 1;
              if (rem > 0) {
                kept.push({ ...ef, duration: rem });
              } else {
                addLog(`[EFECTO] «${ef.name}» de ${c.name} ha expirado.`, 'sys-msg');
              }
            } else {
              kept.push(ef);
            }
          }
          if (!changed) return c;
          if (c.isPc && c.peerId) {
            expiredByPeer.set(c.peerId, kept);
          }
          return { ...c, effects: kept };
        });
        if (expiredByPeer.size > 0) {
          const nextP = { ...playersRef.current };
          for (const [pid, kept] of expiredByPeer.entries()) {
            const cur = nextP[pid];
            if (!cur) continue;
            const oldEffects = cur.effects || cur.savedSnapshot?.activeEffects || [];
            const oldMods = calculateEffectModifiers(oldEffects);
            const newMods = calculateEffectModifiers(kept);
            const baseCh = buildCharacterFromConnectedPlayer(cur, editionRef.current);
            const nextCh: CharacterState = { ...baseCh, activeEffects: kept };
            const acInfo = calculateCharacterAC(nextCh);
            const isBot = pid.startsWith('bot_');
            const nextBa = isBot ? cur.ba + (newMods.atk - oldMods.atk) : cur.ba;
            const expiredSleep = oldEffects.some((e) => /dormid/i.test(e.name)) && !kept.some((e) => /dormid/i.test(e.name));
            const expiredParalyze = oldEffects.some((e) => /paraliz/i.test(e.name)) && !kept.some((e) => /paraliz/i.test(e.name));
            nextP[pid] = {
              ...cur,
              effects: kept,
              acAsc: acInfo.acAsc,
              acDesc: acInfo.acDesc,
              acDisplay: settings.acSystem === 'asc' ? acInfo.acAsc : acInfo.acDesc,
              shieldBonus: acInfo.shieldApplied,
              ba: nextBa,
              ...(expiredSleep ? { isAsleep: false, sleepTurnsLeft: 0 } : {}),
              savedSnapshot: nextCh,
            };
            nextList = nextList.map((c) =>
              c.peerId === pid
                ? {
                    ...c,
                    effects: kept,
                    ac: acInfo.acAsc,
                    shieldBonus: acInfo.shieldApplied,
                    thac0Bonus: nextBa,
                    ...(expiredSleep ? { isAsleep: false } : {}),
                    ...(expiredParalyze ? { isParalyzed: false } : {}),
                  }
                : c
            );
          }
          playersRef.current = nextP;
          setPlayers(nextP);
        }
        hostRef.current?.broadcast({ type: 'ROUND_END_ADVANCE', payload: { rounds: 1 } });
        const nextRoundNum = currentRoundSnapshot + 1;
        addLog(`[FIN DE ASALTO ${currentRoundSnapshot}] Comienza el Asalto ${nextRoundNum}: se reinician movimientos y acciones; se volverá a tirar Iniciativa.`, 'sys-msg');
        openDeclarationsPhase(nextRoundNum, nextList);
      };

      if (sideToResolve === 'both') {
        finishRoundAndBleed(finalWorking);
        return;
      }

      if (currentPhaseSnapshot === 'side1_input') {
        if (isSurpriseSingleTurn) {
          finishRoundAndBleed(finalWorking);
          return;
        }
        const nextSide = roundSecondSideRef.current;
        setActiveSide(nextSide);
        setCombatPhase('side2_input');
        showTempTurnBanner(
          nextSide,
          isSimultaneousRound
            ? 'SIMULTÁNEO · TURNO 2: ENEMIGOS'
            : nextSide === 'pcs'
              ? 'TURNO DE LOS AVENTUREROS'
              : 'TURNO DE LOS ENEMIGOS'
        );
      } else if (currentPhaseSnapshot === 'side2_input') {
        finishRoundAndBleed(finalWorking);
      }
    };

    if (steps.length === 0) {
      if (!resumeState) {
        addLog(`[ASALTO ${currentRoundSnapshot}] Ninguna acción declarada para este bando.`, 'sys-msg');
      }
      advanceAfterSequence();
      return;
    }

    setIsResolvingSequence(true);
    seqQueueRef.current = {
      steps,
      index: 0,
      onDone: advanceAfterSequence,
    };
    playNextSequenceStep();
  };

  // =========================================================================
  // ENCOUNTER & DICE ACTIONS
  // =========================================================================
  const rollSurprise = () => {
    const dmRoll = Math.floor(Math.random() * 6) + 1;
    const pcRoll = Math.floor(Math.random() * 6) + 1;
    let res = `Nadie sorprendido (PJ ${pcRoll} / Enemigos ${dmRoll})`;
    if (pcRoll <= 2 && dmRoll <= 2) res = `Ambos sorprendidos (${pcRoll} / ${dmRoll})`;
    else if (pcRoll <= 2) res = `Aventureros SORPRENDIDOS (${pcRoll} vs ${dmRoll})`;
    else if (dmRoll <= 2) res = `Enemigos SORPRENDIDOS (${pcRoll} vs ${dmRoll})`;
    addLog(`[SORPRESA] ${res}`, 'roll-msg');
    broadcastNarrative({
      title: 'CHEQUEO DE SORPRESA (1d6)',
      breakdown: `Tirada PJ: ${pcRoll} (1-2 sorprende) | Enemigos: ${dmRoll}`,
      finalResult: res,
      statusType: pcRoll <= 2 ? 'failure' : dmRoll <= 2 ? 'success' : 'neutral',
      dice: [{ faces: 6, result: pcRoll }, { faces: 6, result: dmRoll }],
    });
  };

  const rollMonsterReaction = () => {
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const sum = d1 + d2;
    let desc = 'Incierta / Cautelosa (repite en 1 asalto)';
    let st: 'success' | 'failure' | 'neutral' = 'neutral';
    if (sum <= 2) { desc = '¡Hostil! Ataque inmediato'; st = 'failure'; }
    else if (sum <= 5) { desc = 'Hostil (posible ataque)'; st = 'failure'; }
    else if (sum <= 8) { desc = 'Incierta (negociación / cautela)'; st = 'neutral'; }
    else if (sum <= 11) { desc = 'Favorable (sin ataques)'; st = 'success'; }
    else { desc = '¡Entusiasta / Amistosa!'; st = 'success'; }

    addLog(`[REACCIÓN 2d6] ${d1}+${d2} = ${sum} → ${desc}`, 'roll-msg');
    broadcastNarrative({
      title: 'REACCIÓN DE MONSTRUOS (2d6)',
      breakdown: `Dados: [${d1}, ${d2}] = ${sum}`,
      finalResult: `${sum}: ${desc}`,
      statusType: st,
      dice: [{ faces: 6, result: d1 }, { faces: 6, result: d2 }],
    });
  };

  const rollMoraleForGroup = (baseType: string) => {
    const rep = combatantsRef.current.find((c) => !c.isPc && !c.isNpcAlly && Boolean(c.isRevealed) && !c.isDead && c.name.replace(/\s*\d+$/, '').trim() === baseType);
    const targetMorale = rep?.morale || 7;
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    const stays = total <= targetMorale;
    if (!stays) {
      setCombatants((prev) =>
        prev.map((c) => (!c.isPc && !c.isNpcAlly && Boolean(c.isRevealed) && !c.isDead && c.name.replace(/\s*\d+$/, '').trim() === baseType ? { ...c, isFleeing: true } : c))
      );
    }
    setShowMoraleModal(false);
    addLog(`[MORAL · ${baseType}] 2d6 (${d1}+${d2}) = ${total} vs ML ${targetMorale} → ${stays ? 'RESISTEN' : '¡HUYEN!'}`, stays ? 'sys-msg' : 'alert-msg');
    broadcastNarrative({
      title: `CHEQUEO DE MORAL: ${baseType}`,
      breakdown: `2d6 (${d1}+${d2}) = ${total} vs Moral ${targetMorale}`,
      finalResult: stays ? 'RESISTEN EN COMBATE' : '¡MORAL ROTA! LOS ENEMIGOS HUYEN',
      statusType: stays ? 'success' : 'failure',
      dice: [{ faces: 6, result: d1 }, { faces: 6, result: d2 }],
    });
  };

  const rollFreeMorale = () => {
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    const stays = total <= freeMoraleScore;
    setShowMoraleModal(false);
    addLog(`[MORAL LIBRE] 2d6 (${d1}+${d2}) = ${total} vs ML ${freeMoraleScore} → ${stays ? 'ÉXITO (Resiste)' : 'FALLO (Huye)'}`, 'roll-msg');
    broadcastNarrative({
      title: 'CHEQUEO DE MORAL (2d6)',
      breakdown: `Dados: [${d1}, ${d2}] = ${total} vs Moral ${freeMoraleScore}`,
      finalResult: stays ? 'ÉXITO (RESISTE)' : 'FALLO (HUYE / SE RINDE)',
      statusType: stays ? 'success' : 'failure',
      dice: [{ faces: 6, result: d1 }, { faces: 6, result: d2 }],
    });
  };

  const rollDmDie = (faces: number) => {
    const res = Math.floor(Math.random() * faces) + 1;
    setShowFreeDiceModal(false);
    addLog(`[DADO LIBRE DM] d${faces} = ${res}`, 'roll-msg');
    setDiceNarrative({
      id: `dm_${Date.now()}`,
      title: `TIRADA SECRETA d${faces}`,
      breakdown: `Dado de ${faces} caras`,
      finalResult: `${res}`,
      statusType: 'neutral',
      dice: [{ faces, result: res }],
    });
  };

  const rollDmFormula = () => {
    const r = rollDiceFormula(freeFormula);
    setShowFreeDiceModal(false);
    addLog(`[FÓRMULA DM] ${freeFormula} = ${r.total} ([${r.rolls.join(', ')}])`, 'roll-msg');
    setDiceNarrative({
      id: `dmf_${Date.now()}`,
      title: `TIRADA SECRETA (${freeFormula})`,
      breakdown: `Dados: [${r.rolls.join(', ')}]${r.modifier ? ` ${OSE.fS(r.modifier)}` : ''}`,
      finalResult: `${r.total}`,
      statusType: 'neutral',
      dice: r.rolls.map((v) => ({ faces: r.faces, result: v })),
    });
  };

  // =========================================================================
  // MAP UPLOAD & FILENAME GRID AUTO-DETECT
  // =========================================================================
  const handleLoadGridFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const dataUrl = String(ev.target?.result || '');
      if (!dataUrl) return;
      const img = new Image();
      img.onload = () => {
        const nw = img.naturalWidth || 800;
        const nh = img.naturalHeight || 520;
        const detected = parseGridSizeFromFilename(file.name);
        const cols = detected ? detected.cols : Math.max(8, Math.round(nw / 40));
        const rows = detected ? detected.rows : Math.max(6, Math.round(nh / 40));
        const cellW = Number((nw / cols).toFixed(2));
        const cellH = detected ? Number((nh / rows).toFixed(2)) : cellW;
        const prevCal = gridCalRef.current;
        const nextCal: GridCalibration = {
          ...prevCal,
          url: dataUrl,
          naturalWidth: nw,
          naturalHeight: nh,
          gridColumns: cols,
          gridRows: rows,
          cellWidthPx: cellW,
          cellHeightPx: cellH,
          originOffsetX: 0,
          originOffsetY: 0,
          lockAspect: !detected || Math.abs(cellW - cellH) < 0.5,
          fogEnabled: false,
          fogShapes: [],
          walls: [],
          collisionShapes: [],
          collisionDefaultBlocked: false,
          partySpawn: null,
          stagedTokens: undefined,
          lighting: 'lit',
        };
        applyMapSceneTransition(prevCal, nextCal);
        setSnippet(null);
        addLog(
          `[MAPA] Cargado "${file.name}" (${nw}×${nh} px${detected ? `, cuadrícula autodetectada ${cols}×${rows}` : ''}).`,
          'sys-msg'
        );
      };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const resetGridBackground = () => {
    const prevCal = gridCalRef.current;
    const nextCal: GridCalibration = { ...DEFAULT_GRID, scaleFeet: prevCal.scaleFeet };
    applyMapSceneTransition(prevCal, nextCal);
    setSnippet(null);
    addLog('[MAPA] Mapa retirado — modo abstracto activo.', 'sys-msg');
  };

  // =========================================================================
  // MODULE HTML / JSON PARSER
  // =========================================================================
  const allChapterTables = useMemo(() => {
    if (!parsedModule) return [];
    return parsedModule.chapters
      .filter((c) => c.randomEvents.length > 0)
      .map((c) => ({ id: c.id, title: c.title, events: c.randomEvents }));
  }, [parsedModule]);

  const rollModuleRandomEvent = (chapterId: string) => {
    const tbl = allChapterTables.find((t) => t.id === chapterId);
    if (!tbl || tbl.events.length === 0) return;
    const picked = tbl.events[Math.floor(Math.random() * tbl.events.length)];
    addLog(`[TABLA · ${tbl.title}] ${picked.roll ? `(${picked.roll}) ` : ''}${picked.text}`, 'roll-msg');

    const blowsOutTorches = /apaga(?:n)?\s+(?:todas\s+)?(?:las\s+)?antorchas/i.test(picked.text);
    let extraNote = '';
    if (blowsOutTorches) {
      const affected = extinguishAllTorches('Viento malsano');
      extraNote =
        affected.length > 0
          ? `\nEfecto aplicado: antorchas apagadas (${affected.join(', ')}).`
          : '\nEfecto aplicado: ningún PJ llevaba antorchas encendidas.';
    }

    broadcastNarrative({
      title: `ENCUENTRO: ${tbl.title}`,
      breakdown: `${picked.roll ? `Entrada ${picked.roll}` : 'Tabla de zona'}${extraNote}`,
      finalResult: picked.text,
      statusType: blowsOutTorches ? 'failure' : 'neutral',
      dice: [],
    });
  };

  const persistCalibrationForMap = (nextCal: GridCalibration) => {
    setGridCal(nextCal);
    saveMapCalibrationToStorage(nextCal);
    if (nextCal.url) {
      const savedFields = extractPersistableCalibration(nextCal);
      setParsedModule((prev) => {
        if (!prev) return prev;
        let changed = false;
        const nextMaps = prev.maps.map((m) => {
          if (m.url !== nextCal.url) return m;
          changed = true;
          return {
            ...m,
            calibration: {
              ...m.calibration,
              ...savedFields,
              playerUrl: m.calibration?.playerUrl ?? nextCal.playerUrl,
            },
          };
        });
        return changed ? { ...prev, maps: nextMaps } : prev;
      });
    }
  };

  const snapshotCurrentMapScene = (cal: GridCalibration, list: Combatant[]) => {
    if (!cal.url) return;
    const partyPositions: Record<string, { x: number; y: number; roundStartX?: number; roundStartY?: number }> = {};
    const npcs: Combatant[] = [];
    for (const c of list) {
      if (c.isPc || c.isNpcAlly) {
        partyPositions[c.id] = { x: c.x, y: c.y, roundStartX: c.roundStartX, roundStartY: c.roundStartY };
      } else {
        npcs.push({ ...c });
      }
    }
    mapRuntimeScenesRef.current = {
      ...mapRuntimeScenesRef.current,
      [cal.url]: { partyPositions, npcs },
    };
    saveMapScenesToStorage(mapRuntimeScenesRef.current);
  };

  const applyMapSceneTransition = (prevCal: GridCalibration, nextCal: GridCalibration) => {
    const currentList = combatantsRef.current;
    if (prevCal.url && prevCal.url !== nextCal.url) {
      snapshotCurrentMapScene(prevCal, currentList);
    }
    setGridCal(nextCal);
    gridCalRef.current = nextCal;

    // Only swap tokens when switching between different map URLs
    if (prevCal.url === nextCal.url) return;

    const savedScene = nextCal.url ? mapRuntimeScenesRef.current[nextCal.url] : undefined;
    const nextNpcs: Combatant[] = savedScene
      ? savedScene.npcs.filter((n) => !n.isNpcAlly).map((n) => ({ ...n }))
      : Array.isArray(nextCal.stagedTokens)
        ? nextCal.stagedTokens.filter((n) => !n.isNpcAlly).map((n) => ({ ...n }))
        : [];

    const pcs = currentList.filter((c) => c.isPc || Boolean(c.isNpcAlly));
    const placed: Combatant[] = [...nextNpcs];
    const nw = nextCal.naturalWidth || 800;
    const nh = nextCal.naturalHeight || 600;

    const nextPcs: Combatant[] = pcs.map((pc) => {
      const savedPos = savedScene?.partyPositions?.[pc.id];
      const hasValidSaved =
        savedPos &&
        savedPos.x >= 0 &&
        savedPos.x <= nw &&
        savedPos.y >= 0 &&
        savedPos.y <= nh;
      const targetPos = hasValidSaved
        ? { x: savedPos.x, y: savedPos.y }
        : findSpawnCellNear(placed, nextCal.partySpawn, nextCal, pc.gridSize);
      const updatedPc: Combatant = {
        ...pc,
        x: targetPos.x,
        y: targetPos.y,
        roundStartX: hasValidSaved && typeof savedPos.roundStartX === 'number' ? savedPos.roundStartX : targetPos.x,
        roundStartY: hasValidSaved && typeof savedPos.roundStartY === 'number' ? savedPos.roundStartY : targetPos.y,
      };
      placed.push(updatedPc);
      return updatedPc;
    });

    const nextCombatants = [...nextPcs, ...nextNpcs];
    const validIds = new Set(nextCombatants.map((c) => c.id));
    if (activeActorId && !validIds.has(activeActorId)) setActiveActorId(null);
    if (selectedTargetId && !validIds.has(selectedTargetId)) setSelectedTargetId(null);
    setShowEncounterBand(false);
    setSelectedMapTokenIds([]);
    setClearMapSelectionSignal((n) => n + 1);
    combatantsRef.current = nextCombatants;
    setCombatants(nextCombatants);
  };

  const setPartySpawnFromCurrent = () => {
    const cal = gridCalRef.current;
    if (!cal.url) {
      setDialog({ title: 'SIN MAPA CARGADO', message: 'Carga primero un mapa para fijar el punto de aparición del grupo.', mode: 'alert' });
      return;
    }
    const pcs = combatantsRef.current.filter((c) => c.isPc && !c.isDead);
    const pool = pcs.length > 0 ? pcs : combatantsRef.current.filter((c) => c.isPc);
    if (pool.length === 0) {
      setDialog({ title: 'SIN TOKENS DE GRUPO', message: 'Coloca al menos un token de PJ en el tablero para fijar la entrada.', mode: 'alert' });
      return;
    }
    const avgX = Math.round(pool.reduce((acc, c) => acc + c.x, 0) / pool.length);
    const avgY = Math.round(pool.reduce((acc, c) => acc + c.y, 0) / pool.length);
    const nextCal: GridCalibration = { ...cal, partySpawn: { x: avgX, y: avgY } };
    persistCalibrationForMap(nextCal);
    snapshotCurrentMapScene(nextCal, combatantsRef.current);
    addLog(`[MAPA] Punto de inicio del grupo fijado en (${avgX}, ${avgY}).`, 'sys-msg');
  };

  const movePartyToMapSpawn = () => {
    const cal = gridCalRef.current;
    if (!cal.url) {
      setDialog({ title: 'SIN MAPA CARGADO', message: 'Carga primero un mapa.', mode: 'alert' });
      return;
    }
    const list = combatantsRef.current;
    const pcs = list.filter((c) => c.isPc || Boolean(c.isNpcAlly));
    if (pcs.length === 0) {
      setDialog({ title: 'SIN TOKENS DE GRUPO', message: 'No hay fichas de PJ ni aliados en el tablero.', mode: 'alert' });
      return;
    }
    const npcs = list.filter((c) => !c.isPc && !c.isNpcAlly);
    const placed: Combatant[] = [...npcs];
    const movedPcs = pcs.map((pc) => {
      const pos = findSpawnCellNear(placed, cal.partySpawn, cal, pc.gridSize);
      const updated = { ...pc, x: pos.x, y: pos.y, roundStartX: pos.x, roundStartY: pos.y };
      placed.push(updated);
      return updated;
    });
    const nextList = [...movedPcs, ...npcs];
    combatantsRef.current = nextList;
    setCombatants(nextList);
    snapshotCurrentMapScene(cal, nextList);
    addLog(
      cal.partySpawn
        ? '[MAPA] Grupo reunido en el punto de inicio guardado.'
        : '[MAPA] Grupo reunido en la entrada por defecto (no había inicio fijado).',
      'sys-msg'
    );
  };

  const saveSceneStagedTokens = () => {
    const cal = gridCalRef.current;
    if (!cal.url) {
      setDialog({ title: 'SIN MAPA CARGADO', message: 'Carga primero un mapa para guardar su escena.', mode: 'alert' });
      return;
    }
    const npcs = combatantsRef.current.filter((c) => !c.isPc && !c.isNpcAlly).map((n) => ({ ...n }));
    const nextCal: GridCalibration = { ...cal, stagedTokens: npcs };
    persistCalibrationForMap(nextCal);
    snapshotCurrentMapScene(nextCal, combatantsRef.current);
    addLog(`[MAPA] Escena guardada: ${npcs.length} enemigos/PNJ preparados para este mapa.`, 'sys-msg');
  };

  const loadModuleMapEntry = (mapEntry: ParsedMapEntry) => {
    const img = new Image();
    img.onload = () => {
      const prevCal = gridCalRef.current;
      const saved = loadSavedMapCalibrations()[mapEntry.url];
      const merged: Partial<GridCalibration> = {
        ...mapEntry.calibration,
        ...(saved || {}),
      };
      const nw = img.naturalWidth || merged.naturalWidth || 800;
      const nh = img.naturalHeight || merged.naturalHeight || 520;
      const cw = merged.cellWidthPx || 40;
      const ch = merged.cellHeightPx || 40;
      const nextCal: GridCalibration = {
        ...prevCal,
        url: mapEntry.url,
        playerUrl: mapEntry.calibration?.playerUrl,
        naturalWidth: nw,
        naturalHeight: nh,
        gridColumns: merged.gridColumns || Math.max(8, Math.round(nw / cw)),
        gridRows: merged.gridRows || Math.max(6, Math.round(nh / ch)),
        cellWidthPx: cw,
        cellHeightPx: ch,
        originOffsetX: merged.originOffsetX ?? 0,
        originOffsetY: merged.originOffsetY ?? 0,
        lockAspect: merged.lockAspect ?? true,
        scaleFeet: merged.scaleFeet ?? 10,
        snapToGrid: merged.snapToGrid ?? true,
        showGrid: merged.showGrid ?? true,
        gridColor: merged.gridColor ?? prevCal.gridColor,
        gridOpacity: merged.gridOpacity ?? prevCal.gridOpacity,
        fogEnabled: merged.fogEnabled ?? false,
        fogShapes: Array.isArray(merged.fogShapes) ? [...merged.fogShapes] : [],
        walls: Array.isArray(merged.walls) ? [...merged.walls] : [],
        collisionShapes: Array.isArray(merged.collisionShapes) ? [...merged.collisionShapes] : [],
        collisionDefaultBlocked: Boolean(merged.collisionDefaultBlocked),
        lighting: merged.lighting === 'dark' ? 'dark' : 'lit',
        partySpawn: saved?.partySpawn ?? mapEntry.calibration?.partySpawn ?? null,
        stagedTokens: Array.isArray(saved?.stagedTokens)
          ? saved.stagedTokens.map((t) => ({ ...t }))
          : Array.isArray(mapEntry.calibration?.stagedTokens)
            ? mapEntry.calibration.stagedTokens.map((t) => ({ ...t }))
            : undefined,
      };
      applyMapSceneTransition(prevCal, nextCal);
      setSnippet(null);
      setDmMapView('marked');
      const mapHint = stripAccents(`${mapEntry.title || ''} ${mapEntry.url || ''}`);
      if (/superficie|exterior|surface|wilderness|bosque|forest|overland/.test(mapHint)) {
        setStagingEnvironment('wilderness');
      } else {
        setStagingEnvironment('dungeon');
      }
      addLog(`[MAPA DE MÓDULO] "${mapEntry.title}" cargado en tablero táctico.`, 'sys-msg');
    };
    img.src = mapEntry.url;
  };

  const loadQuickstartAdventure = () => {
    setParsedModule(QUICKSTART_ADVENTURE_MODULE);
    setOpenRooms({ area_1: true });
    setCollapsedChapters({});
    setActiveZoneId('qs_general');
    setFavoriteLists((prev) => ({
      ...prev,
      quickstart_lorgg: {
        name: 'Los Santuarios de Lodo de Lorgg (Inicio)',
        monsters: QUICKSTART_ADVENTURE_MONSTERS.map((m) => m.nombre),
      },
    }));
    setActiveFavList('quickstart_lorgg');
    setUseActiveListOnly(true);
    if (QUICKSTART_ADVENTURE_MODULE.maps.length > 0 && !gridCal.url) {
      loadModuleMapEntry(QUICKSTART_ADVENTURE_MODULE.maps[0]);
    }
    addLog(`[MÓDULO PRECARGADO] "${QUICKSTART_ADVENTURE_MODULE.title}" listo para jugar (2 mapas, 20 áreas, lista de enemigos y encuentros).`, 'sys-msg');
  };

  const handleLoadModuleFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const content = String(ev.target?.result || '');
      try {
        if (file.name.endsWith('.json')) {
          const data = JSON.parse(content) as ParsedModule;
          if (data?.chapters) {
            setParsedModule(data);
            const hasAllPairs =
              Array.isArray(data.maps) &&
              data.maps.length > 0 &&
              data.maps.every((m) => Boolean(m.url && m.calibration?.playerUrl));
            if (hasAllPairs) {
              loadModuleMapEntry(data.maps[0]);
            } else {
              setMapPairModalState({
                moduleTitle: data.title || file.name,
                availableImages: (data.maps || []).map((m, i) => ({ title: m.title || `Mapa ${i + 1}`, url: m.url })),
              });
            }
            addLog(`[MÓDULO JSON] "${data.title || file.name}" cargado.`, 'sys-msg');
          }
          return;
        }
        const parser = new DOMParser();
        const doc = parser.parseFromString(content, 'text/html');
        const title = doc.querySelector('h1')?.textContent?.trim() || file.name.replace(/\.html?$/i, '');
        const subtitle = doc.querySelector('.subtitle')?.textContent?.trim() || 'Módulo de Aventura';
        const moduleMaps: ParsedMapEntry[] = [];
        const allModuleImages: { title: string; url: string }[] = [];

        doc.querySelectorAll('img').forEach((img, idx) => {
          const src = img.getAttribute('src') || '';
          const alt = img.getAttribute('alt') || '';
          if (src) {
            allModuleImages.push({ title: alt || `Imagen ${idx + 1}`, url: src });
          }
          if (src && /(mapa|map|plano|grid|nivel|ala|laberinto)/i.test(`${alt} ${src}`)) {
            moduleMaps.push({ title: alt || `Mapa ${idx + 1}`, url: src });
          }
        });

        const h2List = Array.from(doc.querySelectorAll('h2'));
        const roots = h2List.length > 0 ? h2List : [doc.body];
        const chapters: ParsedChapter[] = [];

        roots.forEach((h2, chapIdx) => {
          const chapTitle = h2.tagName === 'H2' ? h2.textContent?.trim() || `Capítulo ${chapIdx + 1}` : 'Contenido Principal';
          if (/mapa general|mapa del/i.test(chapTitle)) return;

          const rooms: ParsedRoom[] = [];
          const randomEvents: ParsedEventEntry[] = [];
          let introText = '';
          let cur: Element | null = h2.tagName === 'H2' ? h2.nextElementSibling : h2.firstElementChild;

          while (cur && cur.tagName !== 'H2') {
            const isRoomHeader = (cur.tagName === 'H3' || cur.tagName === 'H4') && !/encuentro|evento|suceso/i.test(cur.textContent || '');
            if (isRoomHeader) {
              const roomName = cur.textContent?.trim() || 'Sala';
              const roomId = cur.id || `room_${chapIdx}_${rooms.length + 1}`;
              let readAloud = '';
              let bodyText = '';
              const monsters: ParsedRoom['monsters'] = [];
              const handouts: ParsedRoom['handouts'] = [];
              const loot: ParsedRoom['loot'] = [];

              let sub = cur.nextElementSibling;
              while (sub && !/^H[2-4]$/.test(sub.tagName)) {
                if (sub.classList.contains('read-aloud')) {
                  readAloud += (readAloud ? '\n\n' : '') + (sub.textContent?.trim() || '');
                } else {
                  const txt = sub.textContent?.trim() || '';
                  if (txt) bodyText += (bodyText ? '\n' : '') + txt;

                  const sbs = sub.classList.contains('stat-block') ? [sub] : Array.from(sub.querySelectorAll('.stat-block'));
                  sbs.forEach((sb) => {
                    const stTxt = sb.textContent || '';
                    const mName = sb.previousElementSibling?.tagName.startsWith('H')
                      ? sb.previousElementSibling.textContent?.trim() || roomName
                      : roomName;
                    const hpM = stTxt.match(/(\d+)\s*PG/i);
                    const acM = stTxt.match(/CA\s*(\d+)\s*\[(\d+)\]/i) || stTxt.match(/CA\s*(\d+)/i);
                    monsters.push({ name: mName, hp: hpM ? parseInt(hpM[1], 10) : 6, ac: acM ? acM[2] || acM[1] : '12' });
                  });

                  const imgs = sub.tagName === 'IMG' ? [sub] : Array.from(sub.querySelectorAll('img'));
                  imgs.forEach((im) => {
                    const s = im.getAttribute('src');
                    if (s) handouts.push({ title: im.getAttribute('alt') || roomName, url: s });
                  });

                  const lootM = txt.match(/([A-ZÁÉÍÓÚa-záéíóú\s+\d]+)\s*\(([\d.,]+)\s*(?:po|mo|pp|pc|monedas)\)/gi);
                  if (lootM) lootM.forEach((lm) => loot.push({ name: lm.trim(), weight: 10 }));
                }
                sub = sub.nextElementSibling;
              }
              rooms.push({ id: roomId, name: roomName, readAloud, bodyText, monsters, handouts, loot });
              cur = sub;
              continue;
            }

            // Table / list rows for encounters
            if (/encuentro|evento|suceso|errante/i.test(chapTitle)) {
              cur.querySelectorAll('tr, li').forEach((row) => {
                const t = row.textContent?.trim() || '';
                if (t.length > 4) randomEvents.push({ roll: '', text: t });
              });
            } else {
              const t = cur.textContent?.trim() || '';
              if (t) introText += (introText ? '\n' : '') + t;
            }
            cur = cur.nextElementSibling;
          }

          if (introText || rooms.length > 0 || randomEvents.length > 0) {
            chapters.push({ id: `chap_${chapIdx + 1}`, title: chapTitle, introText, randomEvents, rooms });
          }
        });

        setParsedModule({ title, subtitle, chapters, maps: moduleMaps });
        setMapPairModalState({
          moduleTitle: title,
          availableImages: allModuleImages,
        });
        addLog(`[MÓDULO HTML] "${title}" cargado (${chapters.length} capítulos). Asigna la versión marcada y sin marcas de cada mapa.`, 'sys-msg');
      } catch {
        setDialog({ title: 'ERROR DE MÓDULO', message: 'No se pudo analizar el archivo HTML/JSON seleccionado.', mode: 'alert' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // =========================================================================
  // XP & TREASURES & CAMPAIGN SAVE/LOAD
  // =========================================================================
  const distributeGroupXp = () => {
    const connected = Object.values(players).filter((p) => p.isConnected);
    const livingRetainers = combatants.filter(
      (c) => c.isNpcAlly && c.isRetainer && !c.isDead && !c.hasFled && c.hp > 0
    );
    if (connected.length === 0 && livingRetainers.length === 0) {
      setDialog({ title: 'SIN JUGADORES', message: 'No hay jugadores conectados para repartir PX.', mode: 'alert' });
      return;
    }
    const totalXp = Math.max(0, Number(xpMonsters) || 0) + Math.max(0, Number(xpTreasure) || 0);
    if (totalXp <= 0) {
      setDialog({ title: 'PX VACÍO', message: 'Introduce PX por monstruos o monedas de tesoro recuperado.', mode: 'alert' });
      return;
    }

    const pcUnits = connected.reduce((acc, p) => acc + (xpRetainersHalf && p.isRetainer ? 0.5 : 1), 0);
    const retainerUnits = livingRetainers.length * (xpRetainersHalf ? 0.5 : 1);
    const units = pcUnits + retainerUnits;
    const fullShare = Math.floor(totalXp / Math.max(1, units));
    const retShare = xpRetainersHalf ? Math.floor(fullShare / 2) : fullShare;

    connected.forEach((p) => {
      const share = xpRetainersHalf && p.isRetainer ? Math.floor(fullShare / 2) : fullShare;
      hostRef.current?.sendTo(p.peerId, { type: 'GIVE_XP', payload: { amount: share } });
    });

    if (livingRetainers.length > 0 && retShare > 0) {
      const liveIds = new Set(livingRetainers.map((r) => r.id));
      setCombatants((prev) =>
        prev.map((c) =>
          liveIds.has(c.id) && c.allyMeta
            ? { ...c, allyMeta: { ...c.allyMeta, xpEarned: (c.allyMeta.xpEarned || 0) + retShare } }
            : c
        )
      );
    }

    addLog(
      `[PX GRUPAL] Repartidos ${totalXp} PX totales (${fullShare} PX por PJ completo${livingRetainers.length > 0 ? ` · ${retShare} PX por seguidor (${livingRetainers.length})` : ''}). Los mercenarios no ganan PX.`,
      'sys-msg'
    );
    setXpMonsters(0);
    setXpTreasure(0);
    setDefeatedXpPool(0);
  };

  const saveCampaignJson = () => {
    if (gridCalRef.current.url) {
      snapshotCurrentMapScene(gridCalRef.current, combatantsRef.current);
    }
    const payload = {
      version: 'ose-vtt-2026',
      room: roomInput,
      masterClock,
      combatants,
      groundItems,
      gridCal,
      mapScenes: mapRuntimeScenesRef.current,
      favoriteLists,
      logs: logs.slice(0, 60),
      savedSecretRolls: savedSecretRolls.slice(0, 50),
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `campana_${roomInput || 'ose'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addLog('[CAMPAÑA] Partida guardada en archivo JSON.', 'sys-msg');
  };

  const loadCampaignJson = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const d = JSON.parse(String(ev.target?.result || '{}'));
        if (d.masterClock) setMasterClock(d.masterClock);
        if (d.mapScenes && typeof d.mapScenes === 'object') {
          mapRuntimeScenesRef.current = { ...mapRuntimeScenesRef.current, ...d.mapScenes };
          saveMapScenesToStorage(mapRuntimeScenesRef.current);
        }
        if (Array.isArray(d.combatants)) {
          setCombatants(
            d.combatants.map((c: Combatant) =>
              !c.isPc && c.portraitUrl === undefined
                ? { ...c, portraitUrl: resolveMonsterPortraitUrl(c.name, undefined, customMonsterTokens) }
                : c
            )
          );
        }
        if (Array.isArray(d.groundItems)) setGroundItems(d.groundItems);
        if (d.gridCal) persistCalibrationForMap(d.gridCal);
        if (d.favoriteLists) setFavoriteLists(d.favoriteLists);
        if (Array.isArray(d.savedSecretRolls)) setSavedSecretRolls(d.savedSecretRolls.slice(0, 50));
        addLog('[CAMPAÑA] Archivo de campaña restaurado.', 'sys-msg');
      } catch {
        setDialog({ title: 'ARCHIVO INVÁLIDO', message: 'El archivo JSON no corresponde a una campaña OSE.', mode: 'alert' });
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  // =========================================================================
  // RENDER HELPERS
  // =========================================================================
  const connectedList = Object.values(players);
  const onlinePlayers = connectedList.filter((p) => p.isConnected);

  const applyAllyCandidateToDraft = (cand: ImportedAllyCandidate, overrideKind?: AllyRoleKind) => {
    const keepParty = allyDraft.patronPeerId === '__party__';
    const firstPatron = keepParty
      ? null
      : connectedList.find((p) => p.peerId === allyDraft.patronPeerId) || connectedList[0] || null;
    const patronPeerId = keepParty ? '__party__' : firstPatron?.peerId || '__party__';
    const patronStats = getPatronCharismaAndLevel(firstPatron);
    const effKind = overrideKind || cand.kind;
    const maxAllowedLvl =
      effKind === 'retainer' && firstPatron && cand.charClass !== 'humano_normal'
        ? Math.max(1, Math.min(cand.level || 1, patronStats.patronLevel))
        : cand.level;
    const adjusted =
      effKind === 'retainer' && maxAllowedLvl !== cand.level && cand.charClass !== 'humano_normal'
        ? getRetainerStatsForClassLevel(cand.charClass, maxAllowedLvl, edition)
        : null;
    setAllyDraft({
      kind: effKind,
      patronPeerId,
      archetypeId: effKind === 'mercenary' ? cand.archetypeId || 'infanteria_ligera' : cand.charClass,
      charClass: cand.charClass,
      level: maxAllowedLvl,
      name: cand.name,
      hp: cand.hp,
      maxHp: cand.maxHp,
      acAsc: cand.acAsc,
      ba: adjusted ? adjusted.ba : cand.ba,
      attackText: cand.attackText,
      speedFeet: cand.speedFeet,
      morale: effKind === 'retainer' && firstPatron && cand.morale === 7 ? patronStats.baseLoyalty : cand.morale,
      wageDesc:
        cand.wageDesc || (effKind === 'retainer' ? '1/2 parte PX + parte de tesoro' : '2 mo/mes'),
      saveM: adjusted ? adjusted.saves.m : cand.saves.m,
      saveV: adjusted ? adjusted.saves.v : cand.saves.v,
      saveP: adjusted ? adjusted.saves.p : cand.saves.p,
      saveA: adjusted ? adjusted.saves.a : cand.saves.a,
      saveH: adjusted ? adjusted.saves.h : cand.saves.h,
      spells: [...cand.spells],
      notes: cand.notes,
      portraitUrl: cand.portraitUrl || '',
      sourcePregenId: cand.sourcePregenId || '',
    });
    setAllyFormError(null);
  };

  const openCreateAllyModal = (kind: AllyRoleKind) => {
    const firstPatron = connectedList[0] || null;
    const patronPeerId = firstPatron?.peerId || '__party__';
    const patronStats = getPatronCharismaAndLevel(firstPatron);
    const clsOpts = getRetainerClassOptions(edition);
    if (kind === 'retainer') {
      const defCls: CharacterClassId | 'humano_normal' = 'guerrero';
      const defLvl = Math.min(1, patronStats.patronLevel);
      const stats = getRetainerStatsForClassLevel(defCls, defLvl, edition);
      const clsOpt = clsOpts.find((o) => o.id === defCls);
      setAllyDraft({
        kind: 'retainer',
        patronPeerId,
        archetypeId: defCls,
        charClass: defCls,
        level: defLvl,
        name: pickRandomNpcName('retainer', combatants.map((c) => c.name)),
        hp: stats.avgHp,
        maxHp: stats.avgHp,
        acAsc: clsOpt?.defaultAcAsc || 15,
        ba: stats.ba,
        attackText: clsOpt?.defaultAttack || 'Espada (1d8)',
        speedFeet: clsOpt?.defaultSpeedFt || 30,
        morale: patronStats.baseLoyalty,
        wageDesc: '1/2 parte PX + parte de tesoro',
        saveM: stats.saves.m,
        saveV: stats.saves.v,
        saveP: stats.saves.p,
        saveA: stats.saves.a,
        saveH: stats.saves.h,
        spells: [],
        notes: '',
        portraitUrl: '',
        sourcePregenId: '',
      });
    } else {
      const preset = MERCENARY_PRESETS[0];
      setAllyDraft({
        kind: 'mercenary',
        patronPeerId,
        archetypeId: preset.id,
        charClass: 'guerrero',
        level: 1,
        name: pickRandomNpcName('mercenary', combatants.map((c) => c.name)),
        hp: preset.defaultHp,
        maxHp: preset.defaultHp,
        acAsc: preset.acAsc,
        ba: preset.ba,
        attackText: preset.attackText,
        speedFeet: preset.speedFeet,
        morale: preset.morale,
        wageDesc: preset.wageDesc,
        saveM: preset.saves.m,
        saveV: preset.saves.v,
        saveP: preset.saves.p,
        saveA: preset.saves.a,
        saveH: preset.saves.h,
        spells: [],
        notes: '',
        portraitUrl: '',
        sourcePregenId: '',
      });
    }
    setEditingAllyId(null);
    setAllyFormError(null);
    setAllyImportNotice(null);
    setAllyImportCandidates([]);
    setShowAllyModal(true);
  };

  const openEditAllyModal = (c: Combatant) => {
    const meta = c.allyMeta;
    const kind: AllyRoleKind = meta?.kind || (c.isRetainer ? 'retainer' : 'mercenary');
    const atkStr =
      c.attacks.length > 0
        ? c.attacks.map((a) => `${a.name} (${a.dmg})`).join(', ')
        : 'Espada corta (1d6)';
    setAllyDraft({
      kind,
      patronPeerId: meta?.patronPeerId || '__party__',
      archetypeId: meta?.archetype || (kind === 'retainer' ? 'guerrero' : MERCENARY_PRESETS[0].id),
      charClass: meta?.charClass || 'guerrero',
      level: typeof meta?.level === 'number' ? meta.level : 1,
      name: c.name,
      hp: c.hp,
      maxHp: c.maxHp,
      acAsc: c.ac,
      ba: c.thac0Bonus,
      attackText: atkStr,
      speedFeet: c.speedFeet,
      morale: meta?.loyalty ?? c.morale ?? (kind === 'retainer' ? 7 : 8),
      wageDesc: meta?.wageDesc || (kind === 'retainer' ? '1/2 parte PX + tesoro' : '2 mo/mes'),
      saveM: meta?.saves?.m ?? 12,
      saveV: meta?.saves?.v ?? 13,
      saveP: meta?.saves?.p ?? 14,
      saveA: meta?.saves?.a ?? 15,
      saveH: meta?.saves?.h ?? 16,
      spells: [...(c.spells || [])],
      notes: meta?.notes || '',
      portraitUrl: c.portraitUrl || '',
      sourcePregenId: meta?.sourcePregenId || '',
    });
    setEditingAllyId(c.id);
    setAllyFormError(null);
    setAllyImportNotice(null);
    setAllyImportCandidates([]);
    setShowAllyModal(true);
  };

  const exportAllyToJsonFile = (c: Combatant) => {
    const jsonText = serializeAllyToJson(c);
    const blob = new Blob([jsonText], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const slug = stripAccents(c.name || 'aliado').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    a.href = url;
    a.download = `${c.isRetainer ? 'seguidor' : 'mercenario'}_${slug || 'ficha'}.json`;
    a.click();
    URL.revokeObjectURL(url);
    addLog(`[ALIADO] Ficha de ${c.name} exportada a JSON.`, 'sys-msg');
  };

  const handleAllyJsonImport = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = (ev) => {
      const text = String(ev.target?.result || '');
      const res = parseAlliesFromJsonText(text, allyDraft.kind, edition, file.name);
      if (res.error || res.candidates.length === 0) {
        setAllyImportCandidates([]);
        setAllyImportNotice(res.error || 'No se encontraron fichas en el JSON.');
      } else if (res.candidates.length === 1) {
        applyAllyCandidateToDraft(res.candidates[0]);
        setAllyImportCandidates([]);
        setAllyImportNotice(`Ficha importada desde "${file.name}": ${res.candidates[0].name}.`);
      } else {
        setAllyImportCandidates(res.candidates);
        setAllyImportNotice(`${res.candidates.length} fichas detectadas en "${file.name}". Elige cuál cargar:`);
      }
      if (!showAllyModal) {
        setEditingAllyId(null);
        setAllyFormError(null);
        setShowAllyModal(true);
      }
    };
    reader.readAsText(file);
    e.target.value = '';
  };


  const hasLightEffectName = isMagicLightEffectName;
  const partyHasLightSource =
    onlinePlayers.some((p) => playerHasActiveLight(p)) ||
    combatants.some(
      (c) => c.isPc && !c.isDead && c.hp > 0 && (c.effects || []).some((ef) => hasLightEffectName(ef.name))
    );
  const unrevealedCount = combatants.filter((c) => !c.isPc && !c.isNpcAlly && !c.isRevealed && !c.isDead).length;
  const selectedUnrevealedEnemies = useMemo(() => {
    if (selectedMapTokenIds.length === 0) return [];
    const selSet = new Set(selectedMapTokenIds);
    return combatants.filter((c) => !c.isPc && !c.isNpcAlly && !c.isRevealed && !c.isDead && selSet.has(c.id));
  }, [combatants, selectedMapTokenIds]);
  const selectedUnrevealedCount = selectedUnrevealedEnemies.length;
  const allBestiaryPool = useMemo(() => {
    const byName = new Map<string, BestiaryMonster>();
    BESTIARIO.forEach((m) => byName.set(stripAccents(m.nombre), m));
    parsedModule?.chapters.forEach((ch) => {
      ch.rooms.forEach((r) => {
        r.monsters.forEach((mm) => {
          if (mm.bestiary) {
            const k = stripAccents(mm.bestiary.nombre);
            if (!byName.has(k)) byName.set(k, mm.bestiary);
          }
        });
      });
    });
    return Array.from(byName.values());
  }, [parsedModule]);

  const showActiveListOnlyEffective =
    useActiveListOnly && activeFavList !== 'all' && Boolean(favoriteLists[activeFavList]);

  const activeFavPool = useMemo(() => {
    if (showActiveListOnlyEffective && favoriteLists[activeFavList]) {
      const setNames = new Set(favoriteLists[activeFavList].monsters.map((n) => stripAccents(n)));
      return allBestiaryPool.filter((m) => setNames.has(stripAccents(m.nombre)));
    }
    return allBestiaryPool;
  }, [showActiveListOnlyEffective, activeFavList, favoriteLists, allBestiaryPool]);

  const filteredTreasures = useMemo(() => {
    const q = stripAccents(treasureSearch);
    const pool = edition === '2026' ? [...TESOROS, ...TESOROS_2026_EXTRA] : TESOROS;
    return pool.filter((t) => {
      const matchesCat = treasureCatFilter === 'all' || t.categoria === treasureCatFilter;
      const matchesQ = !q || stripAccents(t.nombre).includes(q) || t.descripcion.some((d) => stripAccents(d).includes(q));
      return matchesCat && matchesQ;
    });
  }, [treasureSearch, treasureCatFilter, edition]);

  const timeClockStr = `${String(masterClock.hour).padStart(2, '0')}:${String(masterClock.minute).padStart(2, '0')}`;
  const selectedPlayerObj = selectedPlayerPeerId ? players[selectedPlayerPeerId] || null : null;
  const lootMonsterObj = lootModalMonsterId ? combatants.find((c) => c.id === lootModalMonsterId) || null : null;
  const spellMonsterObj = monsterSpellsModalId ? combatants.find((c) => c.id === monsterSpellsModalId) || null : null;
  const targetPickMonsterObj = monsterTargetPickId ? combatants.find((c) => c.id === monsterTargetPickId) || null : null;

  const activeAoePreview = useMemo<AoePreviewOverlay | null>(() => {
    // 1. Manual spell area preview (works in ANY mode: exploration or combat!)
    if (dmPreviewAoeSpell) {
      const originActor =
        (activeActorId ? combatants.find((c) => c.id === activeActorId && !c.isDead && c.hp > 0) : null) ||
        combatants.find((c) => c.isPc && !c.isDead && c.hp > 0) ||
        combatants.find((c) => !c.isDead && c.hp > 0) ||
        null;
      if (originActor) {
        const hd = originActor.isPc && originActor.peerId
          ? players[originActor.peerId]?.level || 5
          : originActor.isNpcAlly
            ? Math.max(1, originActor.allyMeta?.level || 1)
            : Math.max(1, parseInt((originActor.fullStats as BestiaryMonster | undefined)?.dg || '5', 10) || 5);
        const spec = classifySpellSaveAndAoe(dmPreviewAoeSpell, hd, edition);
        if (spec?.aoe) {
          const originAlly = Boolean(originActor.isPc || originActor.isNpcAlly);
          const aimTarget =
            (selectedTargetId ? combatants.find((c) => c.id === selectedTargetId && c.id !== originActor.id && !c.isDead && c.hp > 0) : null) ||
            combatants.find((c) => c.id !== originActor.id && !c.isDead && c.hp > 0 && (originAlly ? !c.isPc && !c.isNpcAlly && c.isRevealed : c.isPc || c.isNpcAlly));
          return {
            shape: spec.aoe.shape,
            originX: originActor.x,
            originY: originActor.y,
            aimX: aimTarget ? aimTarget.x : originActor.x + 120,
            aimY: aimTarget ? aimTarget.y : originActor.y,
            rangeFt: spec.aoe.rangeFt,
            widthFt: spec.aoe.widthFt,
            radiusFt: spec.aoe.radiusFt,
            originGridSize: originActor.gridSize,
            label: `${dmPreviewAoeSpell} · ${formatAoeMeasure(spec.aoe)}`,
            tone: originAlly ? 'ally' : 'enemy',
          };
        }
      }
    }

    // 2. Active actor spell / breath / gaze AoE (PCs, allies AND monsters, even outside combat when prepared!)
    if (!activeActorId) return null;
    const actor = combatants.find((c) => c.id === activeActorId && !c.isDead && c.hp > 0);
    if (!actor) return null;
    const actorIsAlly = Boolean(actor.isPc || actor.isNpcAlly);
    let spec: SaveSpec | null = null;
    let label = '';
    if (actor.isPc) {
      const pDecl = actor.peerId ? playerDecls[actor.peerId] : undefined;
      const spName =
        (actor.plannedAction?.type === 'spell' ? actor.plannedAction.spellName : undefined) ||
        (pDecl?.type === 'spell' ? pDecl.spellName : undefined) ||
        '';
      if (!spName) return null;
      const lvl = (actor.peerId ? players[actor.peerId]?.level : undefined) || 1;
      spec = classifySpellSaveAndAoe(spName, lvl, edition);
      label = spName;
    } else {
      const mDecl = monsterDecls[actor.id];
      const isSpellMode = mDecl?.type === 'spell' || actor.plannedAction?.type === 'spell';
      if (isSpellMode) {
        const spName = actor.plannedAction?.spellName || mDecl?.spellName || '';
        if (!spName) return null;
        const hd = actor.isNpcAlly
          ? Math.max(1, actor.allyMeta?.level || 1)
          : Math.max(1, parseInt((actor.fullStats as BestiaryMonster | undefined)?.dg || '5', 10) || 5);
        spec = classifySpellSaveAndAoe(spName, hd, edition);
        label = spName;
      } else if (combatActive && !actor.isNpcAlly) {
        const atk = actor.attacks[actor.selectedAttackIdx] || actor.attacks[0];
        if (!atk) return null;
        const notes =
          actor.fullStats && 'notas' in actor.fullStats && Array.isArray(actor.fullStats.notas)
            ? actor.fullStats.notas
            : [];
        const hd = Math.max(1, parseInt((actor.fullStats as BestiaryMonster | undefined)?.dg || '3', 10) || 3);
        spec = classifyMonsterAttackSpec(actor.name, atk.name, notes, hd);
        label = atk.name;
      }
    }
    if (!spec?.aoe || spec.onMeleeHitOnly) return null;
    const targetId = actor.plannedAction?.targetId || selectedTargetId;
    const aimTarget =
      (targetId ? combatants.find((c) => c.id === targetId && c.id !== actor.id && !c.isDead && c.hp > 0) : null) ||
      combatants.find((c) => (actorIsAlly ? !c.isPc && !c.isNpcAlly && c.isRevealed : c.isPc || c.isNpcAlly) && !c.isDead && c.hp > 0);
    return {
      shape: spec.aoe.shape,
      originX: actor.x,
      originY: actor.y,
      aimX: aimTarget ? aimTarget.x : actor.x + 120,
      aimY: aimTarget ? aimTarget.y : actor.y,
      rangeFt: spec.aoe.rangeFt,
      widthFt: spec.aoe.widthFt,
      radiusFt: spec.aoe.radiusFt,
      originGridSize: actor.gridSize,
      label: `${label} · ${formatAoeMeasure(spec.aoe)} (${spec.saveType})`,
      tone: actorIsAlly ? 'ally' : 'enemy',
    };
  }, [dmPreviewAoeSpell, combatActive, activeActorId, combatants, monsterDecls, playerDecls, players, selectedTargetId, edition]);

  const livingPcsForDecl = combatants.filter((c) => c.isPc && !c.isDead && !c.hasFled && c.hp > 0);
  const pendingDeclPcs = livingPcsForDecl.filter((c) => !(c.peerId && playerDecls[c.peerId]));
  const activeTurnPcs = combatants.filter(
    (c) => c.isPc && !c.isDead && !c.hasFled && c.hp > 0 && !c.isAsleep && !c.isParalyzed && !c.isPetrified
  );
  const pendingTurnPcs = activeTurnPcs.filter((c) => !c.hasActed);
  const readyTurnCount = activeTurnPcs.length - pendingTurnPcs.length;

  const phaseBadgeText = !combatActive
    ? 'COMBATE INACTIVO'
    : combatPhase === 'declaration'
      ? `ASALTO ${roundNumber}: DECLARACIÓN`
      : isFreeSurpriseRound && combatPhase === 'side1_input'
        ? `ASALTO ${roundNumber}: SORPRESA (${roundFirstSide === 'pcs' ? 'PJ' : 'ENEMIGOS'})`
        : roundIsSimultaneous && combatPhase === 'side1_input'
          ? `ASALTO ${roundNumber}: SIMULTÁNEO (PJ + ENEMIGOS)`
          : combatPhase === 'side1_input'
            ? `ASALTO ${roundNumber}: TURNO 1 (${roundFirstSide === 'pcs' ? 'PJ' : 'ENEMIGOS'})`
            : combatPhase === 'side2_input'
              ? `ASALTO ${roundNumber}: TURNO 2 (${roundSecondSide === 'pcs' ? 'PJ' : 'ENEMIGOS'})`
              : combatPhase === 'slow_resolution'
                ? `ASALTO ${roundNumber}: ARMAS LENTAS`
                : `ASALTO ${roundNumber}`;

  // =========================================================================
  // LOGIN SCREEN
  // =========================================================================
  if (!loggedIn) {
    return (
      <div id="login-screen">
        <div className={`login-box flex-col align-center ${edition === '2026' ? 'ose-book-page' : ''}`}>
          {edition === '2026' && <div className="ose-edge-tab" aria-hidden="true" />}
          <div className="title-logo">OLD-SCHOOL ESSENTIALS</div>
          <div className="subtitle-logo">
            CONSOLA DEL ÁRBITRO · {edition === '2026' ? 'OSE 2026' : 'OSE BASIC'}
          </div>

          <p className="italic text-center mt-5 mb-10">
            {connectionMode === 'telegram'
              ? 'Abre tu mesa usando tu @usuario de Telegram y conecta directamente a tus jugadores.'
              : 'Inicia una sala P2P para que los jugadores se conecten.'}
          </p>

          {onChangeConnectionMode && (
            <div className="edition-switch-track mb-10" style={{ width: '100%' }} role="radiogroup" aria-label="Modo de conexión">
              <button
                type="button"
                role="radio"
                aria-checked={connectionMode === 'room'}
                className={`edition-switch-btn ${connectionMode === 'room' ? 'active' : ''}`}
                style={{ padding: '6px' }}
                onClick={() => {
                  setTgLoginError(null);
                  onChangeConnectionMode('room');
                }}
              >
                <span className="edition-btn-title" style={{ fontSize: '0.8rem' }}>CÓDIGO DE SALA</span>
              </button>
              <button
                type="button"
                role="radio"
                aria-checked={connectionMode === 'telegram'}
                className={`edition-switch-btn ${connectionMode === 'telegram' ? 'active' : ''}`}
                style={{ padding: '6px' }}
                onClick={() => {
                  setTgLoginError(null);
                  onChangeConnectionMode('telegram');
                }}
              >
                <span className="edition-btn-title" style={{ fontSize: '0.8rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Send size={12} /> TELEGRAM (@)
                </span>
              </button>
            </div>
          )}

          <div className="flex-col gap-8" style={{ width: '100%' }}>
            {connectionMode === 'telegram' ? (
              <>
                <div className="field-box">
                  <div className="field-label">TU @TG</div>
                  <div className="field-input">
                    <input
                      type="text"
                      id="dm-tg-username"
                      placeholder="@tu_usuario_telegram"
                      value={dmTgUsername ? `@${dmTgUsername}` : ''}
                      readOnly={Boolean(telegramIdentity?.inTelegram && telegramIdentity?.verified && telegramIdentity?.username)}
                      onChange={(e) => {
                        setDmTgUsername(sanitizeTelegramUsernameInput(e.target.value));
                        if (tgLoginError) setTgLoginError(null);
                      }}
                      style={{ fontWeight: 'bold', textAlign: 'center' }}
                    />
                  </div>
                </div>
                <div className="field-box">
                  <div className="field-label">INVITAR @</div>
                  <div className="field-input flex gap-4" style={{ alignItems: 'center' }}>
                    <input
                      type="text"
                      placeholder="@jugador"
                      value={tgLoginInviteInput}
                      onChange={(e) => setTgLoginInviteInput(sanitizeTelegramUsernameInput(e.target.value))}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const clean = normalizeTelegramUsername(tgLoginInviteInput);
                          if (clean && !tgInvitedUsernames.includes(clean)) {
                            setTgInvitedUsernames((prev) => [...prev, clean]);
                            setTgLoginInviteInput('');
                          }
                        }
                      }}
                      style={{ fontWeight: 'bold', textAlign: 'center', flex: 1 }}
                    />
                    <button
                      type="button"
                      className="btn-action clickable"
                      style={{ padding: '4px 8px', fontSize: '0.75rem' }}
                      onClick={() => {
                        const clean = normalizeTelegramUsername(tgLoginInviteInput);
                        if (clean && !tgInvitedUsernames.includes(clean)) {
                          setTgInvitedUsernames((prev) => [...prev, clean]);
                          setTgLoginInviteInput('');
                        }
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>
                {tgInvitedUsernames.length > 0 && (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', justifyContent: 'center' }}>
                    {tgInvitedUsernames.map((u) => (
                      <span
                        key={u}
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          border: '1px solid #000',
                          background: '#f4f4f5',
                          padding: '2px 6px',
                          fontSize: '0.72rem',
                          fontFamily: 'var(--font-heading)',
                        }}
                      >
                        @{u}
                        <button
                          type="button"
                          onClick={() => setTgInvitedUsernames((prev) => prev.filter((item) => item !== u))}
                          style={{ border: 'none', background: 'transparent', cursor: 'pointer', fontWeight: 700, padding: 0, lineHeight: 1 }}
                          aria-label={`Quitar @${u}`}
                        >
                          ×
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <label style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '0.75rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={tgInviteOnly} onChange={(e) => setTgInviteOnly(e.target.checked)} />
                  Solo permitir entrada a los @usuarios invitados
                </label>
                {dmTgUsername && normalizeTelegramUsername(dmTgUsername) && (
                  <div style={{ fontSize: '0.72rem', color: '#555', textAlign: 'center', fontStyle: 'italic' }}>
                    Identificador P2P automático: <strong>{buildTelegramRoomCode(dmTgUsername)}</strong>
                  </div>
                )}
                <div className="field-box">
                  <div className="field-label">CLAVE DM</div>
                  <div className="field-input">
                    <input
                      type="password"
                      placeholder="Opcional (retomar mesa en otro móvil)"
                      value={tgPasscode}
                      onChange={(e) => {
                        setTgPasscode(e.target.value);
                        if (tgLoginError) setTgLoginError(null);
                      }}
                      style={{ textAlign: 'center' }}
                    />
                  </div>
                </div>
                {tgLoginError && (
                  <div style={{ color: '#b71c1c', fontSize: '0.76rem', textAlign: 'center', fontWeight: 'bold' }}>
                    {tgLoginError}
                  </div>
                )}
                <button
                  type="button"
                  className="btn-action clickable"
                  style={{ justifyContent: 'center', padding: '5px 8px', fontSize: '0.74rem' }}
                  onClick={() => setShowTgInvitesModal(true)}
                >
                  Configurar como App de Telegram (@BotFather)
                </button>
              </>
            ) : (
              <div className="field-box">
                <div className="field-label">SALA</div>
                <div className="field-input">
                  <input
                    type="text"
                    id="room-id"
                    value={roomInput}
                    onChange={(e) => setRoomInput(e.target.value)}
                    style={{ fontWeight: 'bold', textAlign: 'center' }}
                  />
                </div>
              </div>
            )}
            <div className="field-box">
              <div className="field-label">NOMBRE</div>
              <div className="field-input">
                <input
                  type="text"
                  id="dm-name"
                  value={dmName}
                  onChange={(e) => setDmName(e.target.value)}
                  style={{ fontWeight: 'bold', textAlign: 'center' }}
                />
              </div>
            </div>
            <button
              type="button"
              className="btn-rest mt-5"
              style={{ width: '100%', justifyContent: 'center', padding: '10px', fontSize: '1.1rem' }}
              onClick={startSession}
            >
              {connectionMode === 'telegram' ? 'ABRIR MESA DE TELEGRAM' : 'INICIAR SESIÓN'}
            </button>
            <button
              type="button"
              className="btn-action clickable"
              style={{ width: '100%', justifyContent: 'center', background: '#444', padding: '6px' }}
              onClick={onExitToHub}
            >
              ← Volver al Hub
            </button>
          </div>
        </div>
        <TelegramSetupModal
          open={showTgInvitesModal}
          onClose={() => setShowTgInvitesModal(false)}
          config={telegramConfig || { botConfigured: false, botUsername: null, appShortName: null, appUrl: null }}
          identity={telegramIdentity || { inTelegram: false, verified: false, username: dmTgUsername, firstName: dmName, initData: '', isManualAlias: true }}
          edition={edition}
          mode="guide"
          dmUsername={dmTgUsername}
        />
      </div>
    );
  }

  return (
    <>
      {/* BANNER DESTACADO PARA TIRADAS DE LOS PJ */}
      {rollBanner && (
        <div id="dm-roll-notification-banner" onClick={() => setRollBanner(null)}>
          <div
            className="roll-banner-content"
            style={rollBanner.isSecret ? { border: '3px solid #312e81', background: '#eef2ff' } : undefined}
          >
            <div className="flex justify-between align-center border-bottom pb-3 mb-4">
              <span className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '1.15rem' }}>
                {rollBanner.charName.toUpperCase()}
              </span>
              <span
                className="trait-badge"
                style={{ background: rollBanner.isSecret ? '#312e81' : 'var(--surface-dark)' }}
              >
                {rollBanner.title}
              </span>
            </div>
            <div style={{ fontSize: '0.95rem', marginBottom: '4px' }}>{rollBanner.breakdown}</div>
            <div
              className="bold"
              style={{
                fontFamily: 'var(--font-heading)',
                fontSize: '1.5rem',
                color:
                  rollBanner.statusType === 'success'
                    ? '#15803d'
                    : rollBanner.statusType === 'failure'
                      ? '#b91c1c'
                      : undefined,
              }}
            >
              {rollBanner.finalResult}
            </div>
            <div className="italic text-muted mt-2" style={{ fontSize: '0.7rem' }}>
              {rollBanner.isSecret ? 'Solo visible para el Árbitro · Guardada en Registro · Pulsa para cerrar' : 'Pulsa para cerrar'}
            </div>
            {rollBanner.isSecret && rollBanner.secretRollId && (() => {
              const saved = savedSecretRolls.find((r) => r.id === rollBanner.secretRollId);
              if (!saved) return null;
              return (
                <div
                  className="flex gap-4 justify-center mt-3 flex-wrap"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    className="btn-action"
                    style={{ background: '#312e81', color: '#fff', fontSize: '0.72rem', padding: '5px 10px' }}
                    onClick={() => revealSecretRoll(saved, 'player')}
                  >
                    {saved.revealed ? 'Reenviar al jugador' : 'Revelar al jugador'}
                  </button>
                  <button
                    type="button"
                    className="btn-action"
                    style={{ background: '#1e293b', color: '#fff', fontSize: '0.72rem', padding: '5px 10px' }}
                    onClick={() => revealSecretRoll(saved, 'party')}
                  >
                    Mostrar al grupo
                  </button>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TURN BANNER */}
      {turnBanner && (
        <div
          className={`turn-banner ${turnBanner.side === 'pcs' ? 'turn-banner-pcs' : 'turn-banner-monsters'}`}
          onClick={() => setTurnBanner(null)}
        >
          {turnBanner.text}
        </div>
      )}

      {/* DRAMATIC BANNER (DEATH / VICTORY / TPK) */}
      <DramaticBanner banner={dramaticBanner} onDismiss={showNextDramaticBanner} />

      {/* HOJA PRINCIPAL DEL ÁRBITRO */}
      <div className={`sheet ${edition === '2026' ? 'ose-book-page' : ''}`} id="main-dm-sheet">
        {edition === '2026' && (
          <>
            <div className="ose-edge-tab" aria-hidden="true" />
            <div className="ose-edge-tab left-side" aria-hidden="true" />
          </>
        )}
        <div className="flex justify-between align-center mb-2 flex-wrap gap-4">
          <button type="button" className="spell-link-btn" onClick={onExitToHub}>
            ← Hub
          </button>
          <div className="flex align-center gap-4">
            {onChangeEdition && (
              <button
                type="button"
                className="spell-link-btn"
                style={{
                  background: edition === '2026' ? 'var(--surface-dark)' : 'var(--bg-color)',
                  color: edition === '2026' ? '#fff' : 'var(--text-color)',
                  border: '1px solid var(--border-color)',
                }}
                onClick={() => onChangeEdition(edition === '2026' ? 'basic' : '2026')}
              >
                {edition === '2026' ? 'OSE 2026' : 'OSE BASIC'} ⇄
              </button>
            )}
            <span className="italic text-muted" style={{ fontSize: '0.75rem' }}>
              {dmName}
            </span>
          </div>
        </div>

        <div className="title-logo">OLD-SCHOOL ESSENTIALS</div>
        <div className="subtitle-logo">
          CONSOLA DEL ÁRBITRO — SESIÓN ACTIVA ({edition === '2026' ? 'OSE 2026' : 'OSE BASIC'})
        </div>

        <div className="header-fields">
          <div className="field-box">
            <div className="field-label">{activeSessionIsTg ? 'TELEGRAM' : 'SALA'}</div>
            <div className="field-input">
              <input
                type="text"
                value={activeSessionIsTg && dmTgUsername ? `@${dmTgUsername}` : roomInput}
                readOnly
                style={{ fontWeight: 'bold' }}
              />
            </div>
          </div>
          <div className="field-box">
            <div className="field-label">ESTADO</div>
            <div className="field-input">
              <input type="text" value={p2pStatusText} readOnly style={{ fontWeight: 'bold' }} />
            </div>
          </div>
        </div>

        {pausedText && (
          <div
            style={{
              background: '#b71c1c',
              color: '#fff',
              padding: '8px 12px',
              marginBottom: '10px',
              border: '2px solid #000',
              borderRadius: '2px',
            }}
            className="flex justify-between align-center flex-wrap gap-5"
          >
            <div>
              <span className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '0.95rem' }}>
                AVISO MESA EN PAUSA:
              </span>{' '}
              <span style={{ fontSize: '0.85rem', fontStyle: 'italic' }}>{pausedText}</span>
            </div>
            <button
              type="button"
              className="btn-action clickable"
              style={{ background: '#fff', color: '#000', fontWeight: 'bold', fontSize: '0.85rem', padding: '4px 12px', border: '2px solid #000' }}
              onClick={() => {
                setPausedText(null);
                hostRef.current?.broadcast({ type: 'SESSION_RESUME', payload: {} });
              }}
            >
              REANUDAR MESA
            </button>
          </div>
        )}

        <div className="flex gap-4 mb-5 flex-wrap">
          <button
            type="button"
            className="btn-action clickable flex-1"
            style={{ justifyContent: 'center', background: 'var(--surface-dark)', color: '#fff', padding: '8px', fontSize: '0.85rem' }}
            onClick={saveCampaignJson}
          >
            GUARDAR CAMPAÑA
          </button>
          <button
            type="button"
            className="btn-action clickable flex-1"
            style={{ justifyContent: 'center', background: '#444', color: '#fff', padding: '8px', fontSize: '0.85rem' }}
            onClick={() => campaignImportRef.current?.click()}
          >
            CARGAR CAMPAÑA
          </button>
          <button
            type="button"
            className="btn-action clickable btn-danger"
            style={{ justifyContent: 'center', padding: '8px', fontSize: '0.85rem' }}
            onClick={() =>
              setDialog({
                title: 'NUEVA PARTIDA',
                message: '¿Reiniciar combate, botín, registro y reloj maestro a Día 1 (08:00)?',
                mode: 'confirm',
                onConfirm: () => {
                  setCombatants((prev) => prev.filter((c) => c.isPc).map((c) => ({ ...c, hasFled: false, isFleeing: false, isRevealed: true })));
                  setCombatActive(false);
                  setCombatPhase('idle');
                  setGroundItems([]);
                  setMasterClock({ day: 1, hour: 8, minute: 0, fatigue: 0, encounterCounter: 0 });
                  setLogs([{ id: 'reset', time: '--:--', text: '[SISTEMA] Nueva partida iniciada.', cls: 'sys-msg' }]);
                  setSavedSecretRolls([]);
                },
              })
            }
          >
            NUEVA PARTIDA
          </button>
          <input ref={campaignImportRef} type="file" style={{ display: 'none' }} accept=".json" onChange={loadCampaignJson} />
        </div>

        <div className="flex gap-5 mb-10">
          <button
            type="button"
            className="btn-rest flex-1"
            style={{ justifyContent: 'center', padding: '10px', fontSize: '1.05rem' }}
            onClick={() =>
              setDialog({
                title: 'MENSAJE CONJUNTO AL GRUPO',
                message: 'Escribe el aviso o descripción que recibirán todos los jugadores:',
                mode: 'prompt',
                placeholder: 'Ej. Un rugido resuena desde el corredor oeste...',
                onConfirm: (val) => {
                  const msg = (val || '').trim();
                  if (!msg) return;
                  hostRef.current?.broadcast({ type: 'DM_BROADCAST', payload: { title: 'MENSAJE DEL ÁRBITRO', message: msg } });
                  addLog(`[ANUNCIO AL GRUPO] ${msg}`, 'sys-msg');
                  if (activeSessionIsTgRef.current) {
                    void publishAsyncNow({ author: dmName || 'Árbitro', kind: 'dm', text: msg });
                    const cleanChat = normalizeTelegramChatId(tgChatIdRef.current);
                    if (cleanChat && tgSessionTokenRef.current && dmTgUsernameRef.current) {
                      void sendTelegramGroupNotification({
                        dmUsername: dmTgUsernameRef.current,
                        sessionToken: tgSessionTokenRef.current,
                        initData: telegramIdentity?.initData,
                        chatId: cleanChat,
                        text: `[${dmName || 'Árbitro'}] ${msg}`,
                      });
                    }
                  }
                },
              })
            }
          >
            ENVIAR MENSAJE CONJUNTO AL GRUPO
          </button>
          <button
            type="button"
            className="btn-rest"
            style={{ background: activeSessionIsTg ? '#0369a1' : '#334155', padding: '10px 10px', fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
            onClick={() => setShowTgInvitesModal(true)}
            title="Invitar jugadores por usuario de Telegram"
          >
            <Send size={13} /> @TG
          </button>
          <button type="button" className="btn-rest" style={{ background: 'var(--surface-dark)', padding: '10px 12px', fontSize: '0.82rem' }} onClick={() => setShowSettingsModal(true)} title="Ajustes del Árbitro">
            Ajustes
          </button>
        </div>

        {activeSessionIsTg && (
          <div
            style={{
              border: '1.5px solid #0369a1',
              background: '#f0f9ff',
              padding: '7px 10px',
              marginBottom: '10px',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '8px',
              flexWrap: 'wrap',
              fontSize: '0.74rem',
            }}
          >
            <div>
              <strong style={{ fontFamily: 'var(--font-heading)', color: '#0c4a6e' }}>
                MESA ASÍNCRONA @{dmTgUsername}
              </strong>
              {asyncSyncStatus && <span style={{ color: '#334155', marginLeft: '6px' }}>· {asyncSyncStatus}</span>}
              {asyncFeed.length > 0 && (
                <div style={{ color: '#475569', fontSize: '0.69rem', marginTop: '2px' }}>
                  Último: {asyncFeed[asyncFeed.length - 1].text}
                </div>
              )}
            </div>
            <div style={{ display: 'flex', gap: '5px' }}>
              <button
                type="button"
                className="btn-action clickable"
                style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                disabled={asyncSyncBusy}
                onClick={() => void pullAsyncInboxNow(false)}
              >
                Revisar buzón
              </button>
              <button
                type="button"
                className="btn-rest clickable"
                style={{ padding: '4px 8px', fontSize: '0.7rem' }}
                disabled={asyncSyncBusy}
                onClick={() => void publishAsyncNow()}
              >
                Publicar
              </button>
            </div>
          </div>
        )}

        {/* ========================================== */}
        {/* PAGINA 1: EL GRUPO Y RELOJ DE EXPLORACION */}
        {/* ========================================== */}
        <div className="flex justify-between align-center mb-5 border-bottom-heavy pb-5">
          <h2>1. El Grupo (Personajes Jugadores)</h2>
          <span className="trait-badge">{onlinePlayers.length} CONECTADOS</span>
        </div>
        <div className="italic text-muted mb-5" style={{ fontSize: '0.8rem' }}>
          Pulsa el chip de un personaje para ver su vida, modificar PG, gestionar inventario, expulsar y ver ficha completa.
        </div>

        {devMode && (
          <div
            className="flex align-center justify-between flex-wrap gap-4 mb-5"
            style={{ background: '#121212', color: '#fff', border: '1px solid #00ff88', padding: '6px 8px', borderRadius: '3px', fontSize: '0.75rem' }}
          >
            <span className="bold" style={{ fontFamily: 'var(--font-heading)', color: '#00ff88', letterSpacing: '0.5px' }}>
              MODO DEV
            </span>
            <div className="flex align-center flex-wrap gap-4">
              {!hasDevBots ? (
                <button type="button" className="canvas-btn canvas-btn-send" style={{ padding: '4px 10px', fontSize: '0.72rem' }} onClick={spawnDevBotParty}>
                  + Grupo Bot (4)
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="canvas-btn"
                    style={{
                      padding: '4px 8px',
                      fontSize: '0.72rem',
                      background: devBotsAuto ? '#1b5e20' : '#333',
                      color: '#fff',
                      borderColor: devBotsAuto ? '#00ff88' : '#777',
                    }}
                    onClick={() => setDevBotsAuto((v) => !v)}
                  >
                    Auto: {devBotsAuto ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    className="canvas-btn"
                    style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                    onClick={() => {
                      if (combatPhase === 'declaration') declareDevBotActions(true);
                      else executeDevBotTurns(true);
                    }}
                  >
                    Actuar ahora
                  </button>
                  <button type="button" className="canvas-btn" style={{ padding: '4px 8px', fontSize: '0.72rem', borderColor: '#b71c1c', color: '#ff8a80' }} onClick={removeDevBots}>
                    Quitar Bots
                  </button>
                </>
              )}
              {Object.keys(players).length > 0 && (
                <button
                  type="button"
                  className="canvas-btn"
                  style={{ padding: '4px 8px', fontSize: '0.72rem', background: '#164e29', color: '#fff', borderColor: '#00ff88' }}
                  onClick={() => {
                    const first = Object.keys(players)[0];
                    if (first) setEditingSheetPeerId(first);
                  }}
                >
                  Fichas de PJ
                </button>
              )}
            </div>
          </div>
        )}

        <div id="party-chips-container" className="flex-col gap-2 mb-10">
          {connectedList.length === 0 ? (
            <div className="text-center italic text-muted" style={{ padding: '15px', border: '1px dashed #ccc' }}>
              Esperando a que los jugadores pulsen el botón de conectar en su ficha...
            </div>
          ) : (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(145px, 1fr))', gap: '6px' }}>
              {connectedList.map((p) => {
                const tok = combatants.find((c) => c.isPc && c.peerId === p.peerId);
                const isDead = tok ? (tok.isDead || tok.hp <= 0 || Boolean(tok.isAtDeathsDoor)) : p.hp <= 0;
                const hpPct = p.maxHp > 0 ? Math.max(0, p.hp) / p.maxHp : 0;
                const hpCls = hpPct >= 0.67 ? 'hp-green' : hpPct >= 0.34 ? 'hp-yellow' : 'hp-red';
                const acVal = settings.acSystem === 'asc' ? p.acAsc : p.acDesc;
                return (
                  <div
                    key={p.peerId}
                    className={`pc-chip-card ${!p.isConnected ? 'pc-chip-disconnected' : ''}`}
                    onClick={() => setSelectedPlayerPeerId(p.peerId)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      borderColor: isDead ? '#b71c1c' : undefined,
                      background: isDead ? '#2a0b0b' : undefined,
                      opacity: isDead ? 0.92 : undefined,
                    }}
                  >
                    {p.portraitUrl && (
                      <div
                        style={{
                          width: '36px',
                          height: '36px',
                          borderRadius: '50%',
                          border: isDead ? '2px dashed #777' : '2px solid #000',
                          background: '#fff',
                          overflow: 'hidden',
                          flexShrink: 0,
                          position: 'relative',
                          opacity: isDead ? 0.4 : 1,
                          filter: isDead ? 'grayscale(100%)' : 'none',
                        }}
                      >
                        <img
                          src={p.portraitUrl}
                          alt={p.name}
                          style={{
                            width: '100%',
                            height: '100%',
                            objectFit: 'cover',
                            objectPosition: 'center center',
                            display: 'block',
                          }}
                        />
                      </div>
                    )}
                    <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0, flex: 1 }}>
                      <span className={`pc-chip-hp ${hpCls}`}>
                        {isDead ? 'MUERTO' : `${p.hp}/${p.maxHp} PG`}
                      </span>
                      <span className="pc-chip-name" style={{ textDecoration: isDead ? 'line-through' : undefined }}>
                        {p.name}
                      </span>
                      {p.telegramUsername && (
                        <span style={{ fontSize: '0.66rem', color: '#7dd3fc', display: 'inline-flex', alignItems: 'center', gap: '3px', fontWeight: 700 }}>
                          @{p.telegramUsername}
                          {p.telegramVerified && <ShieldCheck size={10} />}
                        </span>
                      )}
                      <span style={{ fontSize: '0.68rem', color: '#ccc' }}>
                        CA {acVal} · {p.speedFeet}’ · {p.weightMo}mo
                        {playerHasActiveLight(p) && (
                          <span
                            style={{
                              marginLeft: '4px',
                              padding: '0 4px',
                              background: '#d97706',
                              color: '#fff',
                              fontWeight: 800,
                              fontSize: '0.62rem',
                              borderRadius: '2px',
                            }}
                          >
                            LUZ
                          </span>
                        )}
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* MERCENARIOS Y SEGUIDORES (CONTROL DEL ÁRBITRO) */}
        {(() => {
          const allyList = combatants.filter((c) => c.isNpcAlly);

          const rollAllyLoyaltyCheck = (c: Combatant) => {
            const isRet = c.allyMeta?.kind === 'retainer' || Boolean(c.isRetainer);
            const targetVal = c.allyMeta?.loyalty ?? c.morale ?? (isRet ? 7 : 8);
            const d1 = Math.floor(Math.random() * 6) + 1;
            const d2 = Math.floor(Math.random() * 6) + 1;
            const total = d1 + d2;
            const passed = total <= targetVal;
            const label = isRet ? 'LEALTAD DE SEGUIDOR' : 'MORAL DE MERCENARIO';
            addLog(
              `[${label} · ${c.name}] 2d6 (${d1}+${d2}) = ${total} vs ${targetVal} → ${passed ? 'LEAL / RESISTE' : 'VACILA / DESERTA'}`,
              passed ? 'sys-msg' : 'alert-msg'
            );
            broadcastNarrative({
              title: `${label}: ${c.name}`,
              breakdown: `2d6 (${d1}+${d2}) = ${total} vs ${isRet ? 'Lealtad' : 'Moral'} ${targetVal}`,
              finalResult: passed ? 'OBEDECE Y SE MANTIENE FIRME' : '¡VACILA O ABANDONA EL SERVICIO!',
              statusType: passed ? 'success' : 'failure',
              dice: [
                { faces: 6, result: d1, tone: 'ally' },
                { faces: 6, result: d2, tone: 'ally' },
              ],
            });
          };

          return (
            <div className="border padding-6 bg-light mb-10" id="sec-allies-roster">
              <input
                ref={allyJsonInputRef}
                type="file"
                style={{ display: 'none' }}
                accept=".json,application/json"
                onChange={handleAllyJsonImport}
              />
              <div className="flex justify-between align-center border-bottom pb-4 mb-4 flex-wrap gap-4">
                <div>
                  <h3 style={{ margin: 0, fontSize: '0.92rem' }}>Mercenarios y Seguidores (Control del Árbitro)</h3>
                  <div style={{ fontSize: '0.72rem', color: '#475569' }}>
                    A las órdenes de los PJ · Manejados en exclusiva por el Árbitro (límite de seguidores según Carisma; mercenarios sin límite de CAR ni PX).
                  </div>
                </div>
                <div className="flex gap-4 flex-wrap shrink-0">
                  <button
                    type="button"
                    className="btn-action clickable whitespace-nowrap shrink-0"
                    style={{ fontSize: '0.74rem', padding: '4px 9px', background: '#1d4ed8', color: '#fff' }}
                    onClick={() => openCreateAllyModal('retainer')}
                  >
                    + Seguidor
                  </button>
                  <button
                    type="button"
                    className="btn-action clickable whitespace-nowrap shrink-0"
                    style={{ fontSize: '0.74rem', padding: '4px 9px', background: '#0f766e', color: '#fff' }}
                    onClick={() => openCreateAllyModal('mercenary')}
                  >
                    + Mercenario
                  </button>
                  <button
                    type="button"
                    className="combat-row-btn whitespace-nowrap shrink-0"
                    title="Importar seguidor/mercenario desde archivo JSON"
                    onClick={() => allyJsonInputRef.current?.click()}
                  >
                    Importar JSON
                  </button>
                  {parsedModule && (
                    <button
                      type="button"
                      className="combat-row-btn whitespace-nowrap shrink-0"
                      style={{ background: '#e0e7ff', borderColor: '#6366f1', color: '#1e1b4b' }}
                      title={`Importar PNJ/criaturas del módulo abierto (${parsedModule.title})`}
                      onClick={() => {
                        openCreateAllyModal('retainer');
                        const usedIds = getUsedPregenIds(connectedList, combatants);
                        const list = extractAlliesFromParsedModule(parsedModule, 'retainer', edition, usedIds);
                        if (list.length > 0) {
                          setAllyImportCandidates(list);
                          setAllyImportNotice(`${list.length} PNJ/criaturas del módulo "${parsedModule.title}":`);
                        }
                      }}
                    >
                      Importar del Módulo
                    </button>
                  )}
                </div>
              </div>

              {allyList.length > 0 && connectedList.length > 0 && (
                <div className="flex flex-wrap gap-4 mb-4" style={{ fontSize: '0.72rem' }}>
                  {connectedList.map((p) => {
                    const { car, maxRetainers, baseLoyalty } = getPatronCharismaAndLevel(p);
                    const { retainersCount, mercenariesCount } = countPatronAllies(p.peerId, p.name, combatants);
                    const atCap = retainersCount >= maxRetainers;
                    return (
                      <div
                        key={p.peerId}
                        style={{
                          padding: '3px 7px',
                          background: '#fff',
                          border: `1px solid ${atCap ? '#b91c1c' : '#cbd5e1'}`,
                          color: '#0f172a',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        <b>{p.name}</b> (CAR {car}): Seguidores{' '}
                        <b style={{ color: atCap ? '#b91c1c' : '#1d4ed8' }}>
                          {retainersCount}/{maxRetainers}
                        </b>{' '}
                        · Lealtad {baseLoyalty} · Merc. {mercenariesCount}
                      </div>
                    );
                  })}
                </div>
              )}

              {allyList.length === 0 ? (
                <div className="italic text-muted" style={{ fontSize: '0.76rem', padding: '6px 0' }}>
                  No hay seguidores ni mercenarios contratados en el grupo.
                </div>
              ) : (
                <div className="flex-col gap-4">
                  {allyList.map((a) => {
                    const meta = a.allyMeta;
                    const isRet = meta?.kind === 'retainer' || Boolean(a.isRetainer);
                    const acVal = settings.acSystem === 'asc' ? a.ac : 19 - a.ac;
                    const isDown = a.isDead || a.hp <= 0;
                    return (
                      <div
                        key={a.id}
                        className="flex justify-between align-center flex-wrap gap-4"
                        style={{
                          padding: '5px 8px',
                          background: isDown ? '#fef2f2' : '#fff',
                          border: `1.5px solid ${isDown ? '#b91c1c' : isRet ? '#1d4ed8' : '#0f766e'}`,
                          fontSize: '0.76rem',
                          fontVariantNumeric: 'tabular-nums',
                        }}
                      >
                        <div className="flex align-center gap-4" style={{ minWidth: 0, flex: '1 1 210px' }}>
                          {a.portraitUrl && (
                            <img
                              src={a.portraitUrl}
                              alt={a.name}
                              style={{
                                width: '30px',
                                height: '30px',
                                borderRadius: '50%',
                                objectFit: 'cover',
                                border: `1.5px solid ${isRet ? '#1d4ed8' : '#0f766e'}`,
                                flexShrink: 0,
                              }}
                            />
                          )}
                          <div className="flex-col" style={{ minWidth: 0, flex: 1, gap: '2px' }}>
                            <div className="flex align-center gap-4 flex-wrap">
                              <span
                                style={{
                                  fontSize: '0.64rem',
                                  fontWeight: 800,
                                  padding: '1px 5px',
                                  background: isRet ? '#1d4ed8' : '#0f766e',
                                  color: '#fff',
                                  letterSpacing: '0.03em',
                                }}
                              >
                                {isRet ? 'SEGUIDOR' : 'MERCENARIO'}
                              </span>
                              <b style={{ fontSize: '0.84rem', textDecoration: isDown ? 'line-through' : undefined }}>
                                {a.name}
                              </b>
                              <span style={{ color: '#475569' }}>
                                {meta?.archetype || (isRet ? 'Seguidor' : 'Soldado')}
                                {isRet && typeof meta?.level === 'number' ? ` Nv.${meta.level}` : ''}
                              </span>
                            </div>
                            <div style={{ color: '#334155', fontSize: '0.72rem' }}>
                              Órdenes: <b>{meta?.patronName || 'Grupo'}</b> · PG{' '}
                              <b style={{ color: isDown ? '#b91c1c' : '#15803d' }}>
                                {a.hp}/{a.maxHp}
                              </b>{' '}
                              · CA {acVal} · BA {OSE.fS(a.thac0Bonus)} · MV {a.speedFeet}’ ·{' '}
                              {isRet ? `Lealtad ${meta?.loyalty ?? a.morale}` : `Moral ${a.morale}`} · Paga:{' '}
                              {meta?.wageDesc || (isRet ? '1/2 PX' : '—')}
                              {isRet && (meta?.xpEarned || 0) > 0 ? ` · PX acum: ${meta?.xpEarned}` : ''}
                            </div>
                          </div>
                        </div>
                        <div className="flex gap-4 shrink-0">
                          <button
                            type="button"
                            className="combat-row-btn whitespace-nowrap shrink-0"
                            onClick={() => openEditAllyModal(a)}
                          >
                            Ficha
                          </button>
                          <button
                            type="button"
                            className="combat-row-btn whitespace-nowrap shrink-0"
                            title="Tirar chequeo de Lealtad/Moral (2d6)"
                            onClick={() => rollAllyLoyaltyCheck(a)}
                          >
                            {isRet ? 'Lealtad' : 'Moral'}
                          </button>
                          <button
                            type="button"
                            className="combat-row-btn whitespace-nowrap shrink-0"
                            title="Exportar ficha a JSON"
                            onClick={() => exportAllyToJsonFile(a)}
                          >
                            JSON
                          </button>
                          <button
                            type="button"
                            className="combat-row-btn-close shrink-0"
                            title="Despedir / Retirar aliado"
                            onClick={() =>
                              setDialog({
                                title: `DESPEDIR A ${a.name.toUpperCase()}`,
                                message: `¿Retirar a ${a.name} del servicio del grupo y eliminar su ficha del tablero?`,
                                mode: 'confirm',
                                onConfirm: () => {
                                  setCombatants((prev) => prev.filter((x) => x.id !== a.id));
                                  addLog(`[ALIADO] ${a.name} abandona el servicio del grupo.`, 'sys-msg');
                                },
                              })
                            }
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}

        {settings.trackerMode !== 'disabled' && settings.trackerMode !== 'floating' && (
          <div className="border padding-6 bg-light mb-10" id="sec-master-time">
            <div className="flex justify-between align-center mb-5 border-bottom pb-5">
              <h3 style={{ margin: 0 }}>Reloj de Exploración Maestro</h3>
              <span className="trait-badge" style={{ margin: 0, background: masterClock.fatigue >= 6 ? '#880000' : '#000' }}>
                FATIGA: {masterClock.fatigue} / 6
              </span>
            </div>

            <div className="flex align-center gap-8 mb-5">
              <div className="flex-col">
                <span className="italic" style={{ fontSize: '0.7rem' }}>Día</span>
                <input
                  type="number"
                  value={masterClock.day}
                  readOnly
                  style={{ width: '45px', fontWeight: 'bold', border: '2px solid black', background: '#fff', textAlign: 'center', height: '28px' }}
                />
              </div>
              <div className="flex-col">
                <span className="italic" style={{ fontSize: '0.7rem' }}>Hora</span>
                <input
                  type="text"
                  value={timeClockStr}
                  readOnly
                  style={{
                    width: '75px',
                    fontFamily: 'var(--font-heading)',
                    fontWeight: 'bold',
                    border: '2px solid black',
                    background: '#fff',
                    textAlign: 'center',
                    height: '28px',
                  }}
                />
              </div>
              <div className="flex-col flex-1">
                <span className="italic" style={{ fontSize: '0.7rem' }}>Avanzar Tiempo Grupal</span>
                <div className="flex gap-4">
                  <button type="button" className="hp-btn flex-1" style={{ padding: 0, fontSize: '0.75rem', height: '28px' }} onClick={() => masterAdvanceTime(10, false, true)}>
                    +1 TURNO
                  </button>
                  <button type="button" className="hp-btn flex-1" style={{ padding: 0, fontSize: '0.75rem', height: '28px' }} onClick={() => masterAdvanceTime(10, true, true)}>
                    DESCANSO
                  </button>
                  <button type="button" className="hp-btn flex-1" style={{ padding: 0, fontSize: '0.75rem', height: '28px' }} onClick={() => masterAdvanceTime(60, false, true)}>
                    +1 HORA
                  </button>
                </div>
              </div>
            </div>

            <span className="italic" style={{ fontSize: '0.7rem' }}>Ciclo de actividad horaria (5 Turnos activos + 1 Turno descanso):</span>
            <div className="turn-boxes-grid">
              {[1, 2, 3, 4, 5, 6].map((idx) => {
                const isActiveBox = masterClock.fatigue >= idx;
                const isExhausted = idx === 6 && masterClock.fatigue >= 6;
                return (
                  <div
                    key={idx}
                    className={`turn-box-item ${idx === 6 ? 'rest-box' : ''} ${isActiveBox ? 'active' : ''} ${isExhausted ? 'exhausted' : ''}`}
                  >
                    {idx === 6 ? '! 6' : idx}
                  </div>
                );
              })}
            </div>

            {allChapterTables.length > 0 && (
              <div className="flex align-center gap-4 border padding-4 bg-white mb-5">
                <span className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)', flexShrink: 0 }}>
                  ZONA ACTUAL:
                </span>
                <select
                  className="dm-select flex-1"
                  style={{ minHeight: '28px', fontSize: '0.8rem', padding: '1px 4px' }}
                  value={activeZoneId}
                  onChange={(e) => setActiveZoneId(e.target.value)}
                >
                  <option value="">Sin zona fijada (Preguntar en cada encuentro)</option>
                  {allChapterTables.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.title}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex justify-end align-center mt-5">
              <button type="button" className="hp-btn btn-danger" style={{ fontSize: '0.75rem', padding: '4px 10px' }} onClick={masterLongRest}>
                Descanso Largo (8 horas)
              </button>
            </div>
          </div>
        )}

        {/* ========================================== */}
        {/* PAGINA 2: COMBATE ACTIVO Y ENCUENTROS     */}
        {/* ========================================== */}
        <div className="page-break">GESTIÓN DE COMBATE Y ENCUENTROS</div>

        <div className="flex justify-between align-center mb-5 flex-wrap gap-4">
          <h2 style={{ margin: 0 }}>Combate Activo</h2>
          <div className="flex gap-4 flex-wrap">
            <button
              type="button"
              className="btn-action clickable btn-danger"
              style={{ fontSize: '0.8rem' }}
              onClick={() =>
                setDialog({
                  title: 'LIMPIAR COMBATE',
                  message: '¿Vaciar todos los enemigos y detener el combate activo?',
                  mode: 'confirm',
                  onConfirm: () => {
                    clearSequencePlayback();
                    felledInSide1Ref.current.clear();
                    pendingMoralePromptsRef.current = [];
                    setCombatants((prev) => prev.filter((c) => c.isPc || Boolean(c.isNpcAlly)).map((c) => ({
                      ...c,
                      hasActed: false,
                      movedThisTurn: false,
                      plannedAction: null,
                      damageTakenThisRound: 0,
                      saveFailedThisRound: false,
                      autoRetreatBonus: false,
                      isFleeing: false,
                      hasFled: false,
                      isRevealed: true,
                      movementRemaining: c.movementTotal,
                      movementSpentThisRound: 0,
                    })));
                    setCombatActive(false);
                    setCombatPhase('idle');
                    setRoundNumber(1);
                    setIsFreeSurpriseRound(false);
                    setRoundIsSimultaneous(false);
                    setPlayerDecls({});
                    setMonsterDecls({});
                    setPendingSavePrompt(null);
                    pendingSavePromptRef.current = null;
                    hostRef.current?.broadcast({ type: 'SAVE_PROMPT_CANCEL', payload: {} });
                    setActiveSide(null);
                    setActiveActorId(null);
                    setSelectedTargetId(null);
                    setMoveModeActive(false);
                    setSpawnBandActive(false);
                    setShowEncounterBand(false);
                    setEncounterBandTargetFt(null);
                    setEncounterBandSurprise(false);
                    autoPlacedMobIdsRef.current.clear();
                    setMoraleTracker({});
                    addLog('[COMBATE] Lista de enemigos vaciada y combate reiniciado.', 'sys-msg');
                  },
                })
              }
            >
              Limpiar Combate
            </button>
          </div>
        </div>

        <div className="border padding-6 bg-light mb-5 flex-col gap-4">
          <div className="flex justify-between align-center border-bottom pb-3 flex-wrap gap-4">
            <div className="flex align-center gap-4">
              <span className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)' }}>
                ESTADO DEL ASALTO:
              </span>
              <span
                className="trait-badge"
                style={{
                  background: !combatActive
                    ? '#555'
                    : activeSide === 'pcs'
                      ? '#1b5e20'
                      : activeSide === 'monsters'
                        ? '#b71c1c'
                        : '#b8860b',
                }}
              >
                {phaseBadgeText}
              </span>
            </div>

            <div className="flex gap-4 flex-wrap">
              {combatActive && combatPhase === 'declaration' && (
                <>
                  <button
                    type="button"
                    className="btn-action clickable"
                    style={{ background: '#856404', color: '#fff', fontSize: '0.8rem', padding: '4px 10px', fontWeight: 'bold' }}
                    onClick={() => setShowMonsterDeclModal(true)}
                  >
                    DECLARACIONES ENEMIGOS
                  </button>
                  <button
                    type="button"
                    className="btn-action clickable"
                    style={{ background: '#1b5e20', color: '#fff', fontSize: '0.8rem', padding: '4px 10px', fontWeight: 'bold' }}
                    onClick={rollGroupInitiative}
                  >
                    TIRAR INICIATIVA (1d6)
                  </button>
                </>
              )}
            </div>
          </div>

          {combatActive && combatPhase === 'declaration' && livingPcsForDecl.length > 0 && (
            <div
              style={{
                padding: '7px 10px',
                borderRadius: '3px',
                fontSize: '0.86rem',
                lineHeight: 1.35,
                background: pendingDeclPcs.length > 0 ? '#fff3cd' : '#e8f5e9',
                border: `1px solid ${pendingDeclPcs.length > 0 ? '#d39e00' : '#2e7d32'}`,
                color: pendingDeclPcs.length > 0 ? '#5c4300' : '#1b5e20',
              }}
            >
              {pendingDeclPcs.length > 0 ? (
                <>
                  <b>Faltan por declarar ({pendingDeclPcs.length}/{livingPcsForDecl.length}):</b>{' '}
                  {pendingDeclPcs.map((p) => p.name).join(', ')}
                </>
              ) : (
                <b>Todos los PJ han declarado ({livingPcsForDecl.length}/{livingPcsForDecl.length}).</b>
              )}
            </div>
          )}

          {combatActive && !roundIsSimultaneous && (combatPhase === 'side1_input' || combatPhase === 'side2_input') && activeSide === 'pcs' && (
            <div
              className="flex justify-between align-center flex-wrap gap-4"
              style={{
                padding: '8px 10px',
                borderRadius: '3px',
                fontSize: '0.88rem',
                lineHeight: 1.35,
                background: pendingTurnPcs.length > 0 ? '#e3f2fd' : '#e8f5e9',
                border: `1px solid ${pendingTurnPcs.length > 0 ? '#1565c0' : '#2e7d32'}`,
                color: pendingTurnPcs.length > 0 ? '#0d47a1' : '#1b5e20',
              }}
            >
              <span>
                {isResolvingSequence ? (
                  <b>Resolviendo turno de los aventureros...</b>
                ) : activeTurnPcs.length === 0 ? (
                  <b>No hay aventureros conscientes activos en este turno.</b>
                ) : pendingTurnPcs.length > 0 ? (
                  <>
                    <b>Esperando a los jugadores ({readyTurnCount}/{activeTurnPcs.length} listos)</b> — Faltan:{' '}
                    <b>{pendingTurnPcs.map((p) => p.name).join(', ')}</b>
                  </>
                ) : (
                  <b>Todos los PJ listos — avanzando automáticamente...</b>
                )}
              </span>
            </div>
          )}

          {combatActive && roundIsSimultaneous && combatPhase === 'side1_input' && (
            <div
              style={{
                padding: '8px 10px',
                borderRadius: '3px',
                fontSize: '0.88rem',
                lineHeight: 1.35,
                background: pendingTurnPcs.length > 0 ? '#f3e5f5' : '#e8f5e9',
                border: `1px solid ${pendingTurnPcs.length > 0 ? '#8e24aa' : '#2e7d32'}`,
                color: pendingTurnPcs.length > 0 ? '#4a148c' : '#1b5e20',
              }}
            >
              {pendingTurnPcs.length > 0 ? (
                <>
                  <b>Asalto simultáneo — Faltan por elegir PJ ({readyTurnCount}/{activeTurnPcs.length} listos):</b>{' '}
                  {pendingTurnPcs.map((p) => p.name).join(', ')}. Elige también las acciones enemigas y pulsa <b>Resolver asalto simultáneo</b>.
                </>
              ) : (
                <b>
                  Asalto simultáneo — Todos los PJ listos ({activeTurnPcs.length}/{activeTurnPcs.length}). Elige las acciones enemigas y resuelve todo de una vez.
                </b>
              )}
            </div>
          )}

          <details className="ose-sequence-details" style={{ fontSize: '0.82rem', padding: '6px 8px', background: '#fff8e1', border: '1px solid #ffc107', borderRadius: '2px', lineHeight: 1.35 }}>
            <summary>
              <b>Secuencia OSE oficial automática</b>
            </summary>
            <div style={{ marginTop: '6px' }}>
              OSE: <b>declarar hechizos y retiradas → iniciativa (1d6, nueva en cada asalto) → actúa el bando vencedor (movimiento/huida → proyectiles → conjuros → cuerpo a cuerpo) → segundo bando → armas lentas → nuevo asalto</b>. El turno PJ avanza solo cuando todos confirman. En empate de iniciativa, ambos bandos se resuelven juntos en una sola pasada y los caídos aún ejecutan su acción simultánea.
            </div>
          </details>
        </div>

        {/* GRID TÁCTICO BATTLEMAP */}
        <div id="grid-container" style={{ display: 'block', marginBottom: '10px', height: 'auto' }}>
          <div className="grid-toolbar">
            <div className="grid-toolbar-row">
              <div className="grid-tb-scale-wrap">
                <span className="grid-tb-label">ESCALA</span>
                <select
                  className="grid-tb-select"
                  value={gridCal.scaleFeet}
                  onChange={(e) => setGridCal((p) => ({ ...p, scaleFeet: parseInt(e.target.value, 10) || 10 }))}
                >
                  <option value={10}>10’ / celda (Mazmorra)</option>
                  <option value={5}>5’ / celda (Táctico)</option>
                  <option value={30}>10 yd / celda (Exterior)</option>
                </select>
              </div>
              {parsedModule && parsedModule.maps.length > 0 && (
                <select
                  className="grid-tb-select"
                  style={{ maxWidth: '210px' }}
                  onChange={(e) => {
                    const url = e.target.value;
                    if (!url) return;
                    const entry = parsedModule.maps.find((m) => m.url === url);
                    if (entry) loadModuleMapEntry(entry);
                  }}
                >
                  <option value="">Mapas del módulo...</option>
                  {parsedModule.maps.map((m, i) => (
                    <option key={i} value={m.url}>
                      {m.title}
                    </option>
                  ))}
                </select>
              )}
              <div className="grid-tb-map-actions">
                <button
                  type="button"
                  className="grid-tb-btn"
                  onClick={() => gridFileRef.current?.click()}
                  title="Cargar imagen de mapa JPG o PNG desde tu dispositivo"
                >
                  Cargar mapa
                </button>
                <input ref={gridFileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLoadGridFile} />
                {gridCal.url && (
                  <button
                    type="button"
                    className="grid-tb-btn grid-tb-btn-muted"
                    onClick={resetGridBackground}
                    title="Quitar la imagen de mapa y usar cuadrícula vacía"
                  >
                    Sin mapa
                  </button>
                )}
                {gridCal.url && (gridCal.lighting || 'lit') === 'dark' && (
                  <button
                    type="button"
                    className="grid-tb-dark-pill"
                    onClick={() => setShowMapToolsMenu(true)}
                    title="Mapa configurado a oscuras (puedes cambiarlo en opciones de mapa)"
                  >
                    A oscuras
                  </button>
                )}
                {gridCal.playerUrl && (
                  <button
                    type="button"
                    role="switch"
                    aria-checked={dmMapView === 'marked'}
                    className="dm-map-view-switch"
                    onClick={() => setDmMapView((v) => (v === 'marked' ? 'clean' : 'marked'))}
                    title="Alternar vista del Árbitro entre mapa con marcas secretas del DM y versión limpia del jugador"
                  >
                    <span
                      aria-hidden="true"
                      className={`dm-switch-track ${dmMapView === 'marked' ? 'is-marked' : 'is-clean'}`}
                    >
                      <span className="dm-switch-thumb" />
                    </span>
                    <span className="dm-switch-label">
                      {dmMapView === 'marked' ? 'Marcas DM: SÍ' : 'Marcas DM: NO'}
                    </span>
                  </button>
                )}
              </div>
            </div>

            <div className="grid-toolbar-tools-row">
              <PadlockButton
                locked={lockPcTokens}
                onToggle={() => {
                  const nextLocked = !lockPcTokens;
                  setLockPcTokens(nextLocked);
                  if (nextLocked && activeActorId) {
                    const activeTok = combatants.find((c) => c.id === activeActorId);
                    if (activeTok?.isPc) setMoveModeActive(false);
                  }
                }}
              />

              <ShieldButton
                onClick={() => setShowCoverModal(true)}
              />

              <div className="grid-tb-dropdown-wrap" ref={mapToolsMenuRef}>
                <ParchmentMapButton
                  isOpen={showMapToolsMenu}
                  onClick={() => setShowMapToolsMenu((v) => !v)}
                />
                {showMapToolsMenu && (
                  <div className="grid-tb-dropdown-menu" role="menu">
                    <div className={`grid-tb-lighting-block${!gridCal.url ? ' is-disabled' : ''}`}>
                      <div className="grid-tb-lighting-header">
                        <span>ILUMINACIÓN DEL MAPA</span>
                        {!gridCal.url && <span className="grid-tb-menu-badge">Sin mapa</span>}
                      </div>
                      <div className="grid-tb-lighting-pills">
                        <button
                          type="button"
                          disabled={!gridCal.url}
                          className={`grid-tb-lighting-btn${gridCal.url && (gridCal.lighting || 'lit') === 'lit' ? ' is-active-lit' : ''}`}
                          onClick={() => {
                            if (!gridCal.url) return;
                            const nextCal: GridCalibration = { ...gridCalRef.current, lighting: 'lit' };
                            gridCalRef.current = nextCal;
                            persistCalibrationForMap(nextCal);
                            addLog('[MAPA] Iluminación configurada: Iluminación propia.', 'sys-msg');
                          }}
                        >
                          Luz propia
                        </button>
                        <button
                          type="button"
                          disabled={!gridCal.url}
                          className={`grid-tb-lighting-btn${gridCal.url && gridCal.lighting === 'dark' ? ' is-active-dark' : ''}`}
                          onClick={() => {
                            if (!gridCal.url) return;
                            const nextCal: GridCalibration = { ...gridCalRef.current, lighting: 'dark' };
                            gridCalRef.current = nextCal;
                            persistCalibrationForMap(nextCal);
                            addLog('[MAPA] Iluminación configurada: A oscuras (requiere fuente de luz en PJ para enviar recortes).', 'sys-msg');
                          }}
                        >
                          A oscuras
                        </button>
                      </div>
                    </div>
                    <button
                      type="button"
                      role="menuitem"
                      className={`grid-tb-menu-item${!gridCal.url ? ' is-disabled' : ''}`}
                      onClick={() => {
                        setShowMapToolsMenu(false);
                        if (!gridCal.url) {
                          setDialog({
                            title: 'SIN MAPA CARGADO',
                            message: 'Carga primero una imagen JPG/PNG para calibrar la cuadrícula.',
                            mode: 'alert',
                          });
                          return;
                        }
                        setCanvasModalMode('calibrate');
                      }}
                    >
                      <span className="grid-tb-menu-item-main">
                        <svg className="grid-tb-menu-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
                          <rect x="2.5" y="2.5" width="15" height="15" rx="1.8" stroke="currentColor" strokeWidth="1.7" />
                          <line x1="7.5" y1="2.5" x2="7.5" y2="17.5" stroke="currentColor" strokeWidth="1.4" />
                          <line x1="12.5" y1="2.5" x2="12.5" y2="17.5" stroke="currentColor" strokeWidth="1.4" />
                          <line x1="2.5" y1="7.5" x2="17.5" y2="7.5" stroke="currentColor" strokeWidth="1.4" />
                          <line x1="2.5" y1="12.5" x2="17.5" y2="12.5" stroke="currentColor" strokeWidth="1.4" />
                        </svg>
                        <span className="grid-tb-menu-label">Calibrar Grid</span>
                      </span>
                      {!gridCal.url && <span className="grid-tb-menu-badge">Sin mapa</span>}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={`grid-tb-menu-item${!gridCal.url ? ' is-disabled' : ''}`}
                      onClick={() => {
                        setShowMapToolsMenu(false);
                        if (!gridCal.url) {
                          setDialog({
                            title: 'SIN MAPA CARGADO',
                            message: 'Carga primero una imagen JPG/PNG para usar el pincel y la niebla.',
                            mode: 'alert',
                          });
                          return;
                        }
                        setCanvasModalMode('brush');
                      }}
                    >
                      <span className="grid-tb-menu-item-main">
                        <svg className="grid-tb-menu-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
                          <path
                            d="M15.8 3.2C16.6 4 16.6 5.2 15.8 6L9.7 12.1L7.9 10.3L14 4.2C14.8 3.4 15.2 2.6 15.8 3.2Z"
                            fill="currentColor"
                            fillOpacity="0.16"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                          <path
                            d="M7.9 10.3C6.2 10.2 4.8 11.4 4.5 13C4.3 14 3.5 15.2 2.6 15.8C4 16.5 6 16.5 7.5 15.6C9 14.7 9.8 13.4 9.7 12.1"
                            fill="currentColor"
                            fillOpacity="0.24"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinecap="round"
                            strokeLinejoin="round"
                          />
                        </svg>
                        <span className="grid-tb-menu-label">Pincel / Niebla</span>
                      </span>
                      {!gridCal.url ? (
                        <span className="grid-tb-menu-badge">Sin mapa</span>
                      ) : snippet?.dataUrl ? (
                        <span className="grid-tb-menu-badge">Recorte activo</span>
                      ) : null}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={`grid-tb-menu-item${!gridCal.url ? ' is-disabled' : ''}`}
                      onClick={() => {
                        setShowMapToolsMenu(false);
                        if (!gridCal.url) {
                          setDialog({
                            title: 'SIN MAPA CARGADO',
                            message: 'Carga primero una imagen JPG/PNG para editar paredes y zonas intransitables.',
                            mode: 'alert',
                          });
                          return;
                        }
                        setCanvasModalMode('walls');
                      }}
                    >
                      <span className="grid-tb-menu-item-main">
                        <svg className="grid-tb-menu-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
                          <path
                            d="M2.6 13.2L13.2 2.6L17.4 6.8L6.8 17.4L2.6 13.2Z"
                            fill="currentColor"
                            fillOpacity="0.16"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                          <line x1="10.8" y1="5" x2="12.6" y2="6.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          <line x1="8.4" y1="7.4" x2="10.8" y2="9.8" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                          <line x1="6" y1="9.8" x2="7.8" y2="11.6" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
                        </svg>
                        <span className="grid-tb-menu-label">Paredes y zonas</span>
                      </span>
                      {!gridCal.url && <span className="grid-tb-menu-badge">Sin mapa</span>}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={`grid-tb-menu-item${!gridCal.url ? ' is-disabled' : ''}`}
                      onClick={() => {
                        setShowMapToolsMenu(false);
                        setPartySpawnFromCurrent();
                      }}
                    >
                      <span className="grid-tb-menu-item-main">
                        <svg className="grid-tb-menu-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
                          <path
                            d="M10 2.5C6.9 2.5 4.4 5 4.4 8.1C4.4 12.1 10 17.5 10 17.5C10 17.5 15.6 12.1 15.6 8.1C15.6 5 13.1 2.5 10 2.5Z"
                            fill="currentColor"
                            fillOpacity="0.16"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                          <circle cx="10" cy="8.1" r="2.2" fill="currentColor" />
                        </svg>
                        <span className="grid-tb-menu-label">Fijar inicio del grupo</span>
                      </span>
                      {gridCal.partySpawn && <span className="grid-tb-menu-badge">OK</span>}
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={`grid-tb-menu-item${!gridCal.url ? ' is-disabled' : ''}`}
                      onClick={() => {
                        setShowMapToolsMenu(false);
                        movePartyToMapSpawn();
                      }}
                    >
                      <span className="grid-tb-menu-item-main">
                        <svg className="grid-tb-menu-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
                          <circle cx="7" cy="7" r="2.6" stroke="currentColor" strokeWidth="1.6" />
                          <path d="M2.8 16.5C3.4 13.4 5 12 7 12C9 12 10.6 13.4 11.2 16.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
                          <path d="M12.5 7.5H17.2M17.2 7.5L14.8 5.1M17.2 7.5L14.8 9.9" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
                        </svg>
                        <span className="grid-tb-menu-label">Traer grupo al inicio</span>
                      </span>
                    </button>
                    <button
                      type="button"
                      role="menuitem"
                      className={`grid-tb-menu-item${!gridCal.url ? ' is-disabled' : ''}`}
                      onClick={() => {
                        setShowMapToolsMenu(false);
                        saveSceneStagedTokens();
                      }}
                    >
                      <span className="grid-tb-menu-item-main">
                        <svg className="grid-tb-menu-icon" viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
                          <path
                            d="M4.2 3.2H12.8L16 6.4V16.8H4.2V3.2Z"
                            fill="currentColor"
                            fillOpacity="0.16"
                            stroke="currentColor"
                            strokeWidth="1.6"
                            strokeLinejoin="round"
                          />
                          <rect x="6.8" y="3.2" width="5.2" height="4" stroke="currentColor" strokeWidth="1.4" />
                          <rect x="6.8" y="10.8" width="6.4" height="6" stroke="currentColor" strokeWidth="1.4" />
                        </svg>
                        <span className="grid-tb-menu-label">Guardar escena (PNJ/enem.)</span>
                      </span>
                      {Array.isArray(gridCal.stagedTokens) && gridCal.stagedTokens.length > 0 && (
                        <span className="grid-tb-menu-badge">{gridCal.stagedTokens.length}</span>
                      )}
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>

          {dmPreviewAoeSpell && (
            <div className="flex justify-between align-center" style={{ background: '#0369a1', color: '#fff', padding: '4px 10px', fontSize: '0.75rem', fontWeight: 'bold' }}>
              <span>Vista previa de área: {dmPreviewAoeSpell}</span>
              <button
                type="button"
                className="btn-action"
                style={{ background: '#fff', color: '#0369a1', fontSize: '0.7rem', padding: '2px 8px' }}
                onClick={() => setDmPreviewAoeSpell(null)}
              >
                Ocultar área ✕
              </button>
            </div>
          )}

          <BattlemapCanvas
            role="dm"
            combatActive={combatActive}
            calibration={gridCal}
            combatants={combatants}
            groundItems={groundItems}
            activeCombatantId={activeActorId}
            selectedTargetId={selectedTargetId}
            lockPlayerTokens={lockPcTokens}
            canMove={moveModeActive}
            moveModeActive={moveModeActive}
            spawnBandActive={spawnBandActive}
            clearSelectionSignal={clearMapSelectionSignal}
            onSelectionChange={setSelectedMapTokenIds}
            encounterBand={{
              enabled: !combatActive && showEncounterBand && combatants.some((c) => !c.isPc && !c.isNpcAlly && !c.isRevealed && !c.isDead),
              environment: stagingEnvironment,
              targetDistFt: encounterBandTargetFt,
              hasSurprise: encounterBandSurprise,
            }}
            snippet={null}
            dmMapView={dmMapView}
            hidePlayerTargets={Boolean(
              combatActive &&
                (showMonsterDeclModal ||
                  combatPhase === 'declaration' ||
                  (!roundIsSimultaneous &&
                    (combatPhase === 'side1_input' || combatPhase === 'side2_input') &&
                    activeSide === 'monsters'))
            )}
            aoePreview={activeAoePreview}
            onSelectToken={(id) => {
              const clicked = combatants.find((c) => c.id === id);
              if (!clicked) return;
              // If active monster or DM ally is waiting for target and user clicked a valid token
              if (activeActorId) {
                const actor = combatants.find((c) => c.id === activeActorId);
                if (actor && !actor.isPc && !clicked.isDead && clicked.hp > 0) {
                  const actorIsAlly = Boolean(actor.isNpcAlly);
                  const mDecl = monsterDecls[actor.id];
                  const isSpellMode = mDecl?.type === 'spell' || actor.plannedAction?.type === 'spell';
                  if (isSpellMode) {
                    const spName = actor.plannedAction?.spellName || mDecl?.spellName || 'Conjuro';
                    const req = getSpellTargetRequirement(spName);
                    const validSpellTarget = actorIsAlly
                      ? req === 'ally'
                        ? Boolean(clicked.isPc || clicked.isNpcAlly)
                        : req === 'any'
                          ? clicked.isPc || clicked.isNpcAlly || Boolean(clicked.isRevealed)
                          : !clicked.isPc && !clicked.isNpcAlly && Boolean(clicked.isRevealed)
                      : req === 'ally'
                        ? !clicked.isPc && !clicked.isNpcAlly
                        : req === 'any'
                          ? true
                          : Boolean(clicked.isPc || clicked.isNpcAlly);
                    if (validSpellTarget && req !== 'none') {
                      setCombatants((prev) =>
                        prev.map((c) =>
                          c.id === actor.id
                            ? {
                                ...c,
                                movementRemaining: combatActive ? 0 : c.movementRemaining,
                                plannedAction: {
                                  type: 'spell',
                                  spellName: spName,
                                  effectKind: actor.plannedAction?.effectKind || inferSpellEffectKind(spName),
                                  targetId: clicked.id,
                                  targetName: clicked.name,
                                  targetLockedAt: Date.now(),
                                },
                              }
                            : c
                        )
                      );
                      setSelectedTargetId(clicked.id);
                      addLog(`[OBJETIVO CONJURO] ${actor.name} apunta «${spName}» hacia ${clicked.name}.`, 'sys-msg');
                      return;
                    }
                  } else if (actorIsAlly ? !clicked.isPc && !clicked.isNpcAlly && Boolean(clicked.isRevealed) : Boolean(clicked.isPc || clicked.isNpcAlly)) {
                    const atk = actor.attacks[actor.selectedAttackIdx] || actor.attacks[0];
                    setCombatants((prev) =>
                      prev.map((c) =>
                        c.id === actor.id
                          ? {
                              ...c,
                              plannedAction: {
                                type: atk?.isMissile ? 'missile' : 'melee',
                                weaponName: atk?.name || 'Ataque',
                                targetId: clicked.id,
                                targetName: clicked.name,
                                targetLockedAt: Date.now(),
                                dmgFormula: atk?.dmg || '1d6',
                                count: atk?.count || 1,
                                ba: actor.thac0Bonus + (atk?.bonus || 0),
                                isSlowWeapon: isSlowWeapon(atk?.name || ''),
                                reqAmmo: atk?.reqAmmo || null,
                                thrownKey: atk?.thrownKey || null,
                                fromLoot: Boolean(atk?.fromLoot),
                              },
                            }
                          : c
                      )
                    );
                    setSelectedTargetId(clicked.id);
                    addLog(`[OBJETIVO] ${actor.name} apunta a ${clicked.name}${isSlowWeapon(atk?.name || '') ? ' (arma lenta)' : ''}.`, 'sys-msg');
                    return;
                  }
                }
              }
              setActiveActorId((prev) => (prev === id ? null : id));
              setMoveModeActive(false);
            }}
            onMoveToken={(id, nx, ny) => {
              const inActiveTurn = combatActive && (combatPhaseRef.current === 'side1_input' || combatPhaseRef.current === 'side2_input');
              const scaleFt = Math.max(1, gridCal.scaleFeet || 10);
              setCombatants((prev) => {
                const mover = prev.find((c) => c.id === id);
                if (!mover) return prev;
                if (lockPcTokens && mover.isPc) return prev;
                const isSpellLocked = Boolean(
                  combatActive &&
                    (mover.plannedAction?.type === 'spell' ||
                      mover.plannedAction?.type === 'turn_undead' ||
                      (!mover.isPc && monsterDeclsRef.current[mover.id]?.type === 'spell'))
                );
                if (isSpellLocked) {
                  addLog(`[SIN MOVIMIENTO] ${mover.name} declaró conjuro y no puede moverse en este asalto.`, 'alert-msg');
                  return prev;
                }
                const fromKey = getTokenFootprintKey(mover.x, mover.y, mover.gridSize, gridCal);
                const toKey = getTokenFootprintKey(nx, ny, mover.gridSize, gridCal);
                if (fromKey === toKey && gridCal.snapToGrid) return prev;
                autoPlacedMobIdsRef.current.delete(id);

                if (inActiveTurn && lockPcTokens && !mover.isDead) {
                  const startX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
                  const startY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
                  const allowedMov = Math.max(0, mover.movementRemaining + mover.movementSpentThisRound);
                  let maxCells = Math.floor(allowedMov / scaleFt);
                  if (mover.plannedAction?.type === 'retreat' && allowedMov > 0 && maxCells === 0 && mover.movementTotal >= scaleFt) {
                    maxCells = 1;
                  }
                  const reach = isGridMoveReachable({
                    fromX: startX,
                    fromY: startY,
                    toX: nx,
                    toY: ny,
                    gridSize: mover.gridSize,
                    maxCells,
                    combatants: prev,
                    moverId: mover.id,
                    cal: gridCal,
                    moverIsAlly: Boolean(mover.isPc || mover.isNpcAlly),
                  });
                  if (!reach.ok) {
                    const msg =
                      reach.blockedReason === 'occupied'
                        ? `[CASILLA OCUPADA] ${mover.name} no puede solaparse con otro token.`
                        : reach.blockedReason === 'bounds'
                          ? `[LÍMITE DEL MAPA] ${mover.name} no puede salirse del tablero.`
                          : reach.blockedReason === 'wall'
                            ? `[OBSTÁCULO] ${mover.name} no puede atravesar una pared o zona intransitable.`
                            : `[MOVIMIENTO EXCEDIDO] ${mover.name} superó su rango máximo (${allowedMov}’).`;
                    addLog(msg, 'alert-msg');
                    return prev;
                  }
                  const distFromStart = Math.min(allowedMov, reach.distCells * scaleFt);
                  return prev.map((c) =>
                    c.id !== id
                      ? c
                      : {
                          ...c,
                          x: nx,
                          y: ny,
                          movementRemaining: Math.max(0, allowedMov - distFromStart),
                          movementSpentThisRound: distFromStart,
                          movedThisTurn: distFromStart > 0,
                        }
                  );
                }

                // En combate aunque los tokens estén desbloqueados, respetar paredes, límites y casillas ocupadas para tokens vivos
                if ((combatActive || lockPcTokens) && !mover.isDead && mover.hp > 0) {
                  const reachFree = isGridMoveReachable({
                    fromX: mover.x,
                    fromY: mover.y,
                    toX: nx,
                    toY: ny,
                    gridSize: mover.gridSize,
                    maxCells: 200,
                    combatants: prev,
                    moverId: mover.id,
                    cal: gridCal,
                    moverIsAlly: Boolean(mover.isPc || mover.isNpcAlly),
                  });
                  if (!reachFree.ok) {
                    const msg =
                      reachFree.blockedReason === 'occupied'
                        ? `[CASILLA OCUPADA] ${mover.name} no puede solaparse con otro token.`
                        : reachFree.blockedReason === 'bounds'
                          ? `[LÍMITE DEL MAPA] ${mover.name} no puede salirse del mapa.`
                          : `[OBSTÁCULO] ${mover.name} no puede atravesar una pared o zona intransitable.`;
                    addLog(msg, 'alert-msg');
                    return prev;
                  }
                } else {
                  const blocker = !mover.isDead && mover.hp > 0 ? isCellOccupiedByLiving(prev, mover.id, nx, ny, gridCal, mover.gridSize) : null;
                  if (blocker) {
                    addLog(`[CASILLA OCUPADA] ${mover.name} no puede solaparse con ${blocker.name}.`, 'alert-msg');
                    return prev;
                  }
                }

                return prev.map((c) =>
                  c.id !== id
                    ? c
                    : {
                        ...c,
                        x: nx,
                        y: ny,
                        roundStartX: nx,
                        roundStartY: ny,
                        movementRemaining: c.movementTotal,
                        movementSpentThisRound: 0,
                        movedThisTurn: false,
                      }
                );
              });
            }}
            onMoveTokensBatch={(moves) => {
              if (!moves.length) return;
              const inActiveTurn = combatActive && (combatPhaseRef.current === 'side1_input' || combatPhaseRef.current === 'side2_input');
              const scaleFt = Math.max(1, gridCal.scaleFeet || 10);
              setCombatants((prev) => {
                let movedCount = 0;
                const moveMap = new Map(moves.map((m) => [m.id, m]));
                const nextList = prev.map((c) => {
                  if (lockPcTokens && c.isPc) return c;
                  const nextPos = moveMap.get(c.id);
                  if (!nextPos) return c;
                  const isSpellLocked = Boolean(
                    combatActive &&
                      (c.plannedAction?.type === 'spell' ||
                        c.plannedAction?.type === 'turn_undead' ||
                        (!c.isPc && monsterDeclsRef.current[c.id]?.type === 'spell'))
                  );
                  if (isSpellLocked) return c;

                  if (inActiveTurn && lockPcTokens && !c.isDead) {
                    const startX = typeof c.roundStartX === 'number' ? c.roundStartX : c.x;
                    const startY = typeof c.roundStartY === 'number' ? c.roundStartY : c.y;
                    const allowedMov = Math.max(0, c.movementRemaining + c.movementSpentThisRound);
                    const maxCells = Math.floor(allowedMov / scaleFt);
                    const reach = isGridMoveReachable({
                      fromX: startX,
                      fromY: startY,
                      toX: nextPos.x,
                      toY: nextPos.y,
                      gridSize: c.gridSize,
                      maxCells,
                      combatants: prev,
                      moverId: c.id,
                      cal: gridCal,
                      moverIsAlly: Boolean(c.isPc || c.isNpcAlly),
                    });
                    if (!reach.ok) return c;
                    movedCount++;
                    autoPlacedMobIdsRef.current.delete(c.id);
                    const spent = Math.min(allowedMov, reach.distCells * scaleFt);
                    return {
                      ...c,
                      x: nextPos.x,
                      y: nextPos.y,
                      movementRemaining: Math.max(0, allowedMov - spent),
                      movementSpentThisRound: spent,
                      movedThisTurn: spent > 0,
                    };
                  }

                  if ((combatActive || lockPcTokens) && !c.isDead && c.hp > 0) {
                    const reachFree = isGridMoveReachable({
                      fromX: c.x,
                      fromY: c.y,
                      toX: nextPos.x,
                      toY: nextPos.y,
                      gridSize: c.gridSize,
                      maxCells: 200,
                      combatants: prev,
                      moverId: c.id,
                      cal: gridCal,
                      moverIsAlly: Boolean(c.isPc || c.isNpcAlly),
                    });
                    if (!reachFree.ok) return c;
                  }

                  movedCount++;
                  autoPlacedMobIdsRef.current.delete(c.id);
                  return {
                    ...c,
                    x: nextPos.x,
                    y: nextPos.y,
                    roundStartX: nextPos.x,
                    roundStartY: nextPos.y,
                    movementRemaining: c.movementTotal,
                    movementSpentThisRound: 0,
                    movedThisTurn: false,
                  };
                });
                if (movedCount > 0) {
                  addLog(`[GRUPO MOVIDO] ${movedCount} tokens reubicados en formación por el Árbitro.`, 'sys-msg');
                }
                return nextList;
              });
            }}
            onTokenContextMenu={(id) => {
              const tok = combatantsRef.current.find((c) => c.id === id);
              if (tok && !tok.isPc) {
                setTokenImagePickerId(id);
              }
            }}
          />
        </div>

        {/* TIRADAS DE ENCUENTRO */}
        <div className="border padding-6 bg-light mb-5 flex-col gap-4">
          <div className="flex justify-between align-center border-bottom pb-3">
            <span className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '0.85rem' }}>
              TIRADAS DE ENCUENTRO (SE TRANSMITEN AL GRUPO):
            </span>
          </div>
          <div className="flex gap-4 flex-wrap">
            <button type="button" className="btn-action clickable flex-1" style={{ fontSize: '0.8rem', justifyContent: 'center' }} onClick={rollSurprise}>
              Sorpresa (1d6)
            </button>
            <button type="button" className="btn-action clickable flex-1" style={{ fontSize: '0.8rem', justifyContent: 'center' }} onClick={rollMonsterReaction}>
              Reacción (2d6)
            </button>
            <button type="button" className="btn-action clickable flex-1" style={{ fontSize: '0.8rem', justifyContent: 'center' }} onClick={rollFreeInitiative}>
              Iniciativa Libre (1d6)
            </button>
            <button type="button" className="btn-action clickable btn-danger flex-1" style={{ fontSize: '0.8rem', justifyContent: 'center' }} onClick={() => setShowMoraleModal(true)}>
              Moral (2d6)
            </button>
          </div>
        </div>

        {/* OBJETOS EN EL SUELO */}
        <div className="border padding-6 bg-light mb-5 flex-col gap-4">
          <div className="flex justify-between align-center border-bottom pb-3">
            <span className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '0.85rem' }}>
              OBJETOS EN EL SUELO (VISIBLES PARA TODOS):
            </span>
          </div>
          <div className="flex-col gap-4">
            {groundItems.length === 0 ? (
              <div className="italic text-muted" style={{ fontSize: '0.8rem' }}>
                No hay objetos en el suelo.
              </div>
            ) : (
              groundItems.map((gi) => (
                <div key={gi.id} className="flex justify-between align-center border padding-4 bg-white">
                  <span style={{ fontSize: '0.82rem' }}>
                    <b>{gi.name}</b> ({gi.weight} mo) — {gi.charName}
                  </span>
                  <button type="button" className="btn-delete" onClick={() => setGroundItems((prev) => prev.filter((x) => x.id !== gi.id))}>
                    ✕
                  </button>
                </div>
              ))
            )}
          </div>
        </div>

        {/* LISTA DE COMBATIENTES (los PJ vivos aparecen en sus fichas arriba; los abatidos también se listan aquí) */}
        <div id="combat-active-list" className="flex-col gap-4 mb-10">
          {(() => {
            const selectedSet = new Set(selectedMapTokenIds);
            const filtered = combatants.filter((c) => {
              if (!c.isPc) {
                if ((c.isDead && c.isFleeing) || c.hasFled) return false;
                return combatActive ? Boolean(c.isRevealed) || selectedSet.has(c.id) : true;
              }
              return !(c.peerId && players[c.peerId]) || c.isDead || c.hp <= 0 || Boolean(c.isAtDeathsDoor);
            });
            const getSortRank = (c: Combatant): number => {
              if (selectedSet.has(c.id)) return 0;
              if (activeActorId === c.id) return 1;
              if (!c.isDead && c.hp > 0 && (c.isPc || Boolean(c.isRevealed))) return 2;
              if (!c.isDead && c.hp > 0) return 3;
              return 4;
            };
            const visibleList = filtered
              .map((c, idx) => ({ c, idx, rank: getSortRank(c) }))
              .sort((a, b) => a.rank - b.rank || a.idx - b.idx)
              .map((item) => item.c);
            if (visibleList.length === 0) {
              return (
                <div className="text-center italic text-muted" style={{ padding: '12px', border: '1px dashed #ccc' }}>
                  No hay enemigos, PNJ ni personajes abatidos en la lista. Las fichas activas de los PJ están arriba.
                </div>
              );
            }
            return visibleList.map((c) => {
              const isSelected = activeActorId === c.id;
              const isMapSelected = selectedSet.has(c.id);
              const isAllyNpc = Boolean(c.isNpcAlly);
              const isActiveEnemy = !c.isPc && !isAllyNpc && Boolean(c.isRevealed) && !c.isDead && c.hp > 0;
              const isSpellCasterNpc = !c.isPc && !c.isDead && c.hp > 0 && (monsterDecls[c.id]?.type === 'spell' || c.plannedAction?.type === 'spell');
              const isEnemySpellCaster = isActiveEnemy && isSpellCasterNpc;
              const isEnemyTurnNow = Boolean(
                combatActive && (activeSide === 'monsters' || roundIsSimultaneous) && (combatPhase === 'side1_input' || combatPhase === 'side2_input')
              );
              const cEffMods = c.isPc ? null : calculateEffectModifiers(c.effects, c.ac);
              const effectiveAcAsc = cEffMods?.effectiveAcAsc ?? c.ac;
              const acDisp = settings.acSystem === 'asc' ? effectiveAcAsc : 19 - effectiveAcAsc;
              const coverTag = c.coverLevel !== 'none' ? ` · Cob:${c.coverLevel}` : '';
              const itemStyle: React.CSSProperties | undefined = isMapSelected
                ? {
                    border: '2px solid #0284c7',
                    background: 'linear-gradient(180deg, #e0f2fe 0%, #f0f9ff 100%)',
                    boxShadow: '0 0 0 2px rgba(56, 189, 248, 0.35), 0 4px 12px rgba(2, 132, 199, 0.18)',
                  }
                : c.isDead || c.hp <= 0
                  ? { borderColor: '#b71c1c', background: '#fff5f5' }
                  : isSpellCasterNpc && (combatActive || isSelected)
                    ? {
                        border: isEnemyTurnNow ? '2.5px solid #9333ea' : '2px solid #7e22ce',
                        background: 'linear-gradient(180deg, #faf5ff 0%, #f3e8ff 100%)',
                        boxShadow: isEnemyTurnNow
                          ? '0 0 0 2px rgba(168, 85, 247, 0.45), 0 4px 14px rgba(147, 51, 234, 0.25)'
                          : '0 2px 8px rgba(126, 34, 206, 0.16)',
                      }
                    : isAllyNpc
                      ? {
                          border: '2px solid #1d4ed8',
                          background: '#eff6ff',
                          boxShadow: '0 2px 6px rgba(29, 78, 216, 0.12)',
                        }
                      : isActiveEnemy
                        ? {
                            border: '2px solid #15803d',
                            background: '#f0fdf4',
                            boxShadow: '0 2px 6px rgba(21, 128, 61, 0.12)',
                          }
                        : undefined;
              return (
                <div key={c.id} className="combat-item" style={itemStyle}>
                  <div className={`combat-row ${isSelected ? 'combat-row-selected' : ''}`}>
                    <div className="combat-row-header">
                      <div className="flex align-center gap-4" style={{ flexWrap: 'wrap', minWidth: 0, flex: '1 1 200px', maxWidth: '100%' }}>
                        {!c.isPc && !isAllyNpc && (
                          <div className="combat-row-leader-checkbox" title="Marcar como Líder de grupo (moral al morir)">
                            <span className="leader-label">LÍDER</span>
                            <input
                              type="checkbox"
                              checked={c.isLeader}
                              onChange={(e) =>
                                setCombatants((prev) => prev.map((x) => (x.id === c.id ? { ...x, isLeader: e.target.checked } : x)))
                              }
                            />
                          </div>
                        )}
                        {!c.isPc && (
                          <button
                            type="button"
                            onClick={() => setTokenImagePickerId(c.id)}
                            title="Elegir o cambiar imagen del token (también clic derecho o mantener pulsado sobre el token en el mapa)"
                            style={{
                              width: '30px',
                              height: '30px',
                              borderRadius: '50%',
                              border: isMapSelected ? '2px solid #0284c7' : isAllyNpc ? '2px solid #1d4ed8' : '1.5px solid #141414',
                              background: c.portraitUrl ? '#ffffff' : isAllyNpc ? '#1d4ed8' : '#b71c1c',
                              color: '#ffffff',
                              padding: 0,
                              overflow: 'hidden',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '0.62rem',
                              fontWeight: 800,
                              fontFamily: 'var(--font-heading)',
                              flexShrink: 0,
                              cursor: 'pointer',
                            }}
                          >
                            {c.portraitUrl ? (
                              <img
                                src={c.portraitUrl}
                                alt={c.name}
                                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: 'grayscale(100%) contrast(1.06)' }}
                              />
                            ) : (
                              c.name.slice(0, 3).toUpperCase()
                            )}
                          </button>
                        )}
                        <span
                          className="combat-row-name"
                          style={{
                            cursor: 'pointer',
                            color: c.isDead || c.hp <= 0 ? '#b71c1c' : c.isPc || isAllyNpc ? '#1d4ed8' : '#b71c1c',
                            textDecoration: c.isDead ? 'line-through' : 'none',
                            whiteSpace: 'normal',
                            overflowWrap: 'anywhere',
                            lineHeight: 1.2,
                            flex: '1 1 130px',
                            minWidth: 0,
                          }}
                          onClick={() => {
                            setActiveActorId(isSelected ? null : c.id);
                            setMoveModeActive(false);
                          }}
                        >
                          {(c.isDead || c.hp <= 0) && (
                            <svg
                              viewBox="0 0 24 24"
                              width="14"
                              height="14"
                              className="skull-icon-inline"
                              style={{ marginRight: '4px' }}
                              aria-label="Abatido"
                            >
                              <path
                                fill="#09090b"
                                d="M12 2C7.58 2 4 5.42 4 9.65c0 2.72 1.46 5.1 3.68 6.46V19a1 1 0 0 0 1 1h1.1v-2.1h1.22V20h2v-2.1h1.22V20h1.1a1 1 0 0 0 1-1v-2.89C18.54 14.75 20 12.37 20 9.65 20 5.42 16.42 2 12 2Zm-3.15 9.6a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5Zm3.15 3.1-.95-1.9h1.9l-.95 1.9Zm3.15-3.1a1.75 1.75 0 1 1 0-3.5 1.75 1.75 0 0 1 0 3.5Z"
                              />
                            </svg>
                          )}
                          {c.name}{!c.isPc && !c.isRevealed ? ' [OCULTO]' : ''}{c.isStabilized ? ' [ESTAB.]' : c.isAtDeathsDoor ? ' [MORIBUNDO]' : c.isDead ? ' [ABATIDO]' : ''}{c.isFleeing ? ' [HUYE]' : ''}{c.isAsleep ? ' [DORM.]' : ''}{c.isParalyzed ? ' [PARAL.]' : ''}
                        </span>
                        {isAllyNpc && (
                          <span
                            className="combat-row-badge"
                            style={{ background: c.isRetainer ? '#1d4ed8' : '#0f766e', color: '#fff', fontSize: '0.68rem', padding: '2px 6px' }}
                          >
                            {c.isRetainer ? 'SEGUIDOR' : 'MERC.'} · {c.allyMeta?.patronName || 'Grupo'}
                          </span>
                        )}
                        {isSpellCasterNpc && (
                          <span
                            className="combat-row-badge"
                            style={{ background: '#7e22ce', color: '#fff', fontSize: '0.7rem', padding: '2px 6px' }}
                          >
                            CONJURO · 0’ MOV
                          </span>
                        )}
                        {isMapSelected && (
                          <span
                            className="combat-row-badge"
                            style={{ background: '#0284c7', color: '#fff', fontSize: '0.7rem', padding: '2px 6px' }}
                          >
                            SELECCIONADO
                          </span>
                        )}
                        {!isMapSelected && isActiveEnemy && !isEnemySpellCaster && (
                          <span
                            className="combat-row-badge"
                            style={{ background: '#15803d', color: '#fff', fontSize: '0.7rem', padding: '2px 6px' }}
                          >
                            ACTIVO
                          </span>
                        )}
                      </div>

                      <div className="combat-row-header-right">
                        <span className="combat-row-badge">CA {acDisp}{coverTag}</span>
                        <span className="combat-row-badge" style={{ background: '#444' }}>
                          MV {c.movementRemaining}/
                          {c.plannedAction?.type === 'flee' || c.isFleeing
                            ? getCombatantExplorationSpeed(c)
                            : c.plannedAction?.type === 'retreat'
                              ? Math.floor(c.movementTotal / 2)
                              : c.movementTotal}
                          ’
                        </span>
                        {!c.isPc && (
                          <span className="combat-row-badge" style={{ background: '#333' }}>
                            BA {OSE.fS(c.thac0Bonus)} · {isAllyNpc && c.isRetainer ? 'LT' : 'ML'} {c.morale}
                          </span>
                        )}
                        {c.fullStats?.ts && <span className="combat-row-saves">{c.fullStats.ts}</span>}
                      </div>
                    </div>

                    {c.effects && c.effects.length > 0 && (
                      <div className="flex gap-4 flex-wrap" style={{ padding: '2px 0 4px 0', fontSize: '0.68rem' }}>
                        {c.effects.map((ef) => (
                          <span
                            key={ef.id}
                            className="trait-badge clickable"
                            style={{
                              margin: 0,
                              padding: '1px 5px',
                              fontSize: '0.66rem',
                              background: ef.type === 'debuff' ? '#880000' : '#0056b3',
                            }}
                            title={ef.note ? `${ef.note} · Pulsa para quitar` : 'Pulsa para quitar efecto'}
                            onClick={() => {
                              if (c.isPc && c.peerId) {
                                removeEffectFromPlayer(c.peerId, ef.id, ef.name);
                              } else {
                                removeEffectFromMonsterCombatant(c.id, ef.id, ef.name);
                              }
                            }}
                          >
                            {formatActiveEffectBadge(ef)} ✕
                          </span>
                        ))}
                      </div>
                    )}

                    <div className="combat-row-main">
                      <div className="combat-row-hp-display" style={{ color: c.isDead ? '#888' : c.hp <= c.maxHp / 4 ? '#b71c1c' : '#000' }}>
                        {c.hp}/{c.maxHp} PG
                      </div>

                      <div className="combat-row-hp-controls">
                        {[-5, -1, 1, 5].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            className="combat-row-btn-small"
                            onClick={() => {
                              const res = applyDamageAndMorale(combatants, c.id, -delta);
                              setCombatants(res.nextList);
                              res.sideEffects.forEach((fn) => fn());
                              if (res.killedBaseType) {
                                checkMoraleTriggersAfterDeath([{ baseType: res.killedBaseType, wasLeader: res.killedWasLeader }], res.nextList);
                              }
                            }}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </button>
                        ))}
                      </div>

                      <div className="combat-row-icons">
                        {(() => {
                          const movBlockedByLock = c.isPc && lockPcTokens;
                          const movBlockedBySpell = Boolean(combatActive && isSpellCasterNpc);
                          const movDisabled = movBlockedByLock || movBlockedBySpell;
                          return (
                            <button
                              type="button"
                              className="combat-row-btn"
                              disabled={movDisabled}
                              title={
                                movBlockedBySpell
                                  ? 'Este personaje eligió lanzar un conjuro en este asalto y no puede moverse.'
                                  : movBlockedByLock
                                    ? 'Tokens de jugadores bloqueados: desmarca el candado de "Bloquear tokens de jugadores" para mover este personaje.'
                                    : 'Mover ficha en el mapa'
                              }
                              style={{
                                background: isSelected && moveModeActive && !movDisabled ? '#0056b3' : '#fff',
                                color: isSelected && moveModeActive && !movDisabled ? '#fff' : '#000',
                                opacity: movDisabled ? 0.45 : 1,
                                cursor: movDisabled ? 'not-allowed' : 'pointer',
                              }}
                              onClick={() => {
                                if (movDisabled) return;
                                setActiveActorId(c.id);
                                setMoveModeActive((m) => (activeActorId === c.id ? !m : true));
                              }}
                            >
                              Mover
                            </button>
                          );
                        })()}
                        {!c.isPc && !c.isDead && (
                          <button
                            type="button"
                            className="combat-row-btn"
                            style={
                              isSpellCasterNpc && !c.plannedAction?.targetName && getSpellTargetRequirement(c.plannedAction?.spellName || monsterDecls[c.id]?.spellName || '') !== 'none'
                                ? { background: '#7e22ce', color: '#fff', borderColor: '#581c87', fontWeight: 'bold' }
                                : undefined
                            }
                            onClick={() => setMonsterTargetPickId(c.id)}
                          >
                            {c.plannedAction?.targetName ? c.plannedAction.targetName.slice(0, 8) : isSpellCasterNpc ? 'Objetivo' : 'Atacar'}
                          </button>
                        )}
                        {!c.isPc && (() => {
                          const hasSelectedSpell = monsterDecls[c.id]?.type === 'spell' || c.plannedAction?.type === 'spell';
                          return (
                          <>
                            <button
                              type="button"
                              className="combat-row-icon combat-row-icon-spell"
                              title={hasSelectedSpell ? `Conjuro elegido: ${c.plannedAction?.spellName || monsterDecls[c.id]?.spellName}` : `Conjuros (${c.spells.length})`}
                              style={hasSelectedSpell ? { background: '#6b21a8', color: '#fff', borderColor: '#3b0764', minWidth: '34px', width: 'auto', padding: '0 4px', fontSize: '0.68rem' } : c.spells.length > 0 ? { minWidth: '34px', width: 'auto', padding: '0 4px', fontSize: '0.68rem' } : undefined}
                              onClick={() => setMonsterSpellsModalId(c.id)}
                            >
                              {c.spells.length > 0 ? `M(${c.spells.length})` : 'M'}
                            </button>
                            <button type="button" className="combat-row-icon combat-row-icon-loot" title="Equipo y botín" onClick={() => setLootModalMonsterId(c.id)} style={{ fontWeight: 'bold' }}>
                              $
                            </button>
                            <button type="button" className="combat-row-btn" onClick={() => setMonsterInfoModal(c)}>
                              Info
                            </button>
                          </>
                          );
                        })()}
                        <button
                          type="button"
                          className="combat-row-btn-close"
                          onClick={() => setCombatants((prev) => prev.filter((x) => x.id !== c.id))}
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {!c.isPc && c.attacks.length > 0 && !c.isDead && (() => {
                      const curAtk = c.attacks[c.selectedAttackIdx] || c.attacks[0];
                      const mNotes = c.fullStats && 'notas' in c.fullStats && Array.isArray(c.fullStats.notas) ? c.fullStats.notas : [];
                      const mHd = Math.max(1, parseInt((c.fullStats as BestiaryMonster | undefined)?.dg || '3', 10) || 3);
                      const curAtkSpec = curAtk ? classifyMonsterAttackSpec(c.name, curAtk.name, mNotes, mHd) : null;
                      return (
                        <div className="flex align-center justify-between gap-4 border-top pt-2" style={{ fontSize: '0.75rem' }}>
                          <select
                            className="dm-select flex-1"
                            style={{ minHeight: '24px', fontSize: '0.75rem', padding: '1px 4px' }}
                            value={c.selectedAttackIdx}
                            onChange={(e) => {
                              const idx = parseInt(e.target.value, 10) || 0;
                              setCombatants((prev) =>
                                prev.map((x) => {
                                  if (x.id !== c.id) return x;
                                  const nextAtk = x.attacks[idx] || x.attacks[0];
                                  const syncedAction =
                                    x.plannedAction && x.plannedAction.targetId && (x.plannedAction.type === 'melee' || x.plannedAction.type === 'missile') && nextAtk
                                      ? {
                                          ...x.plannedAction,
                                          type: (nextAtk.isMissile ? 'missile' : 'melee') as PlannedAction['type'],
                                          weaponName: nextAtk.name,
                                          dmgFormula: nextAtk.dmg,
                                          count: nextAtk.count || 1,
                                          ba: x.thac0Bonus + (nextAtk.bonus || 0),
                                          isSlowWeapon: isSlowWeapon(nextAtk.name),
                                          reqAmmo: nextAtk.reqAmmo || null,
                                          thrownKey: nextAtk.thrownKey || null,
                                          fromLoot: Boolean(nextAtk.fromLoot),
                                        }
                                      : x.plannedAction;
                                  return { ...x, selectedAttackIdx: idx, plannedAction: syncedAction };
                                })
                              );
                            }}
                          >
                            {c.attacks.map((atk, idx) => {
                              const ammoCnt = atk.reqAmmo ? countMonsterAmmo(c.lootItems, atk.reqAmmo) : null;
                              const ammoTag =
                                ammoCnt !== null && (atk.fromLoot || ammoCnt > 0) ? ` [${ammoCnt} mun.]` : '';
                              return (
                                <option key={idx} value={idx}>
                                  {atk.name}{ammoTag}
                                </option>
                              );
                            })}
                          </select>
                          {curAtkSpec?.aoe && (
                            <button
                              type="button"
                              className="combat-row-btn"
                              style={{
                                background: c.plannedAction ? '#991b1b' : '#fef2f2',
                                color: c.plannedAction ? '#fff' : '#991b1b',
                                borderColor: '#991b1b',
                                whiteSpace: 'nowrap',
                              }}
                              title={curAtkSpec.summary}
                              onClick={() => {
                                setActiveActorId(c.id);
                                const nearestPc = combatants
                                  .filter((t) => (t.isPc || t.isNpcAlly) && !t.isDead && t.hp > 0)
                                  .sort((a, b) => getChebyshevFeet(c, a, gridCal) - getChebyshevFeet(c, b, gridCal))[0];
                                if (curAtkSpec.aoe?.centeredOnCaster || !c.plannedAction) {
                                  setCombatants((prev) =>
                                    prev.map((x) =>
                                      x.id === c.id
                                        ? {
                                            ...x,
                                            plannedAction: {
                                              type: curAtk.isMissile ? 'missile' : 'melee',
                                              weaponName: curAtk.name,
                                              targetId: nearestPc?.id || null,
                                              targetName: nearestPc?.name || 'Área',
                                              targetLockedAt: Date.now(),
                                              dmgFormula: curAtk.dmg,
                                              count: curAtk.count || 1,
                                              ba: x.thac0Bonus + (curAtk.bonus || 0),
                                            },
                                          }
                                        : x
                                    )
                                  );
                                }
                              }}
                            >
                              Área · {curAtkSpec.saveType}
                            </button>
                          )}
                        </div>
                      );
                    })()}

                    {!c.isPc && (c.spells.length > 0 || monsterDecls[c.id]?.type === 'spell' || c.plannedAction?.type === 'spell') && (() => {
                      const activeSpellName =
                        (c.plannedAction?.type === 'spell' ? c.plannedAction.spellName : undefined) ||
                        (monsterDecls[c.id]?.type === 'spell' ? monsterDecls[c.id]?.spellName : undefined) ||
                        null;
                      const mHd = Math.max(1, parseInt((c.fullStats as BestiaryMonster | undefined)?.dg || '5', 10) || 5);
                      const activeSpec = activeSpellName ? classifySpellSaveAndAoe(activeSpellName, mHd, edition) : null;
                      return (
                        <div className="flex flex-col gap-4 border-top pt-2" style={{ fontSize: '0.72rem' }}>
                          {activeSpellName && (
                            <div className="flex align-center justify-between gap-4" style={{ background: '#f3e8ff', border: '1px solid #9333ea', padding: '2px 6px' }}>
                              <span style={{ color: '#581c87', fontWeight: 'bold' }}>
                                EN USO: «{activeSpellName}»{activeSpec?.aoe ? ` [${formatAoeMeasure(activeSpec.aoe)}]` : ''}
                              </span>
                              <div className="flex gap-4 align-center">
                                {activeSpec?.aoe && (
                                  <button
                                    type="button"
                                    className="combat-row-btn"
                                    style={{ background: activeActorId === c.id ? '#6b21a8' : '#fff', color: activeActorId === c.id ? '#fff' : '#6b21a8', borderColor: '#6b21a8', fontSize: '0.66rem', padding: '1px 5px' }}
                                    onClick={() => {
                                      setDmPreviewAoeSpell(null);
                                      setActiveActorId(c.id);
                                    }}
                                  >
                                    Ver área
                                  </button>
                                )}
                                <button
                                  type="button"
                                  className="combat-row-btn-close"
                                  style={{ width: '18px', height: '18px', fontSize: '0.68rem' }}
                                  title="Quitar selección de conjuro"
                                  onClick={() => {
                                    setMonsterDecls((prev) => {
                                      if (prev[c.id]?.type !== 'spell') return prev;
                                      const next = { ...prev };
                                      delete next[c.id];
                                      return next;
                                    });
                                    setCombatants((prev) =>
                                      prev.map((x) =>
                                        x.id === c.id && x.plannedAction?.type === 'spell'
                                          ? {
                                              ...x,
                                              movementRemaining: !x.movedThisTurn ? x.movementTotal : x.movementRemaining,
                                              plannedAction: null,
                                            }
                                          : x
                                      )
                                    );
                                  }}
                                >
                                  ✕
                                </button>
                              </div>
                            </div>
                          )}
                          {c.spells.length > 0 && (
                            <div className="flex gap-4 flex-wrap align-center">
                              <span style={{ color: '#475569', fontWeight: 'bold' }}>Conjuros:</span>
                              {c.spells.map((spName) => {
                                const isActive = activeSpellName === spName;
                                return (
                                  <span
                                    key={spName}
                                    className="trait-badge clickable"
                                    style={{
                                      margin: 0,
                                      padding: '1px 6px',
                                      fontSize: '0.66rem',
                                      background: isActive ? '#6b21a8' : '#334155',
                                      color: '#fff',
                                    }}
                                    title={isActive ? 'Conjuro seleccionado para usar en este asalto' : 'Pulsa para usar este conjuro en combate'}
                                    onClick={() => {
                                      setMonsterDecls((p) => ({ ...p, [c.id]: { type: 'spell', spellName: spName } }));
                                      setCombatants((prev) =>
                                        prev.map((x) =>
                                          x.id === c.id
                                            ? {
                                                ...x,
                                                movementRemaining: combatActive ? 0 : x.movementRemaining,
                                                plannedAction: { type: 'spell', spellName: spName, effectKind: inferSpellEffectKind(spName) },
                                              }
                                            : x
                                        )
                                      );
                                      setDmPreviewAoeSpell(null);
                                      setActiveActorId(c.id);
                                      setMoveModeActive(false);
                                      addLog(`[CONJURO ${c.isNpcAlly ? 'ALIADO' : 'ENEMIGO'}] ${c.name} usa: ${spName} (0’ mov).`, 'sys-msg');
                                      if (
                                        combatActive &&
                                        ((c.isNpcAlly ? activeSide === 'pcs' : activeSide === 'monsters') || roundIsSimultaneous) &&
                                        (combatPhase === 'side1_input' || combatPhase === 'side2_input') &&
                                        getSpellTargetRequirement(spName) !== 'none'
                                      ) {
                                        setMonsterTargetPickId(c.id);
                                      }
                                    }}
                                  >
                                    {isActive ? '★ ' : ''}{spName}
                                  </span>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </div>
                </div>
              );
            });
          })()}
        </div>

        {/* ========================================== */}
        {/* PAGINA 3: BESTIARIO                        */}
        {/* ========================================== */}
        <div className="page-break">BESTIARIO Y LISTAS DE ENCUENTROS</div>

        <div className="flex justify-between align-center flex-wrap gap-4 mb-5">
          <h2 style={{ margin: 0 }}>Bestiario Oficial OSE</h2>
          <div className="flex gap-4 flex-wrap">
            <button
              type="button"
              className="btn-action clickable"
              style={{ fontSize: '0.8rem', background: '#0056b3', color: '#fff' }}
              onClick={() => setShowCustomMonsterModal(true)}
            >
              + Criatura Personalizada
            </button>
            <button
              type="button"
              className="btn-action clickable"
              style={{ fontSize: '0.8rem' }}
              onClick={() =>
                setDialog({
                  title: 'NUEVA LISTA DE FAVORITOS',
                  message: 'Nombre de la lista de encuentros / favoritos:',
                  mode: 'prompt',
                  placeholder: 'Ej. Mazmorra Nivel 1',
                  onConfirm: (val) => {
                    const name = (val || '').trim();
                    if (!name) return;
                    const key = `fav_${Date.now()}`;
                    setFavoriteLists((prev) => ({ ...prev, [key]: { name, monsters: [] } }));
                    setActiveFavList(key);
                  },
                })
              }
            >
              + Nueva Lista Favoritos
            </button>
          </div>
        </div>

        <div className="flex align-center gap-5 mb-5 border padding-4 bg-light flex-wrap">
          <span className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)', flexShrink: 0 }}>
            LISTA ACTIVA:
          </span>
          <select
            className="dm-select flex-1"
            style={{ minHeight: '28px', minWidth: '160px', fontSize: '0.85rem', padding: '1px 4px' }}
            value={activeFavList}
            onChange={(e) => {
              const nextVal = e.target.value;
              setActiveFavList(nextVal);
              if (nextVal === 'all') {
                setUseActiveListOnly(false);
              } else {
                setUseActiveListOnly(true);
              }
            }}
          >
            {Object.entries(favoriteLists).map(([k, v]) => (
              <option key={k} value={k}>
                {v.name}
              </option>
            ))}
          </select>
          <button
            type="button"
            role="switch"
            aria-checked={showActiveListOnlyEffective}
            className="clickable"
            onClick={() => {
              if (!showActiveListOnlyEffective) {
                if (activeFavList === 'all' || !favoriteLists[activeFavList]) {
                  const fallbackKey = Object.keys(favoriteLists).find((k) => k !== 'all');
                  if (fallbackKey) {
                    setActiveFavList(fallbackKey);
                    setUseActiveListOnly(true);
                  }
                } else {
                  setUseActiveListOnly(true);
                }
              } else {
                setUseActiveListOnly(false);
              }
            }}
            title="ON: muestra solo los enemigos de la lista activa ocultando las categorías. OFF: muestra todas las categorías del bestiario."
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '4px 9px',
              borderRadius: '999px',
              border: `1.5px solid ${showActiveListOnlyEffective ? '#164e29' : '#666'}`,
              background: showActiveListOnlyEffective ? '#f0fdf4' : '#f4f4f5',
              color: showActiveListOnlyEffective ? '#14532d' : '#333',
              fontFamily: 'var(--font-heading)',
              fontSize: '0.76rem',
              fontWeight: 800,
              cursor: 'pointer',
              flexShrink: 0,
            }}
          >
            <span>Lista: {showActiveListOnlyEffective ? 'ON' : 'OFF'}</span>
            <span
              aria-hidden="true"
              style={{
                position: 'relative',
                width: '30px',
                height: '16px',
                borderRadius: '999px',
                background: showActiveListOnlyEffective ? '#164e29' : '#888',
                display: 'inline-block',
                flexShrink: 0,
                transition: 'background 0.15s ease',
              }}
            >
              <span
                style={{
                  position: 'absolute',
                  top: '2px',
                  left: showActiveListOnlyEffective ? '16px' : '2px',
                  width: '12px',
                  height: '12px',
                  borderRadius: '50%',
                  background: '#fff',
                  transition: 'left 0.15s ease',
                }}
              />
            </span>
          </button>
        </div>

        <input
          type="text"
          value={bestiarySearch}
          onChange={(e) => setBestiarySearch(e.target.value)}
          placeholder={showActiveListOnlyEffective ? 'Buscar en la lista activa...' : 'Buscar criatura por nombre...'}
          className="notes-area border mb-5"
          style={{ padding: '6px', fontFamily: 'var(--font-heading)', fontSize: '0.95rem' }}
        />

        {showActiveListOnlyEffective ? (
          <div id="bestiary-active-list-panel" className="bestiary-category-block mb-10">
            {(() => {
              const q = stripAccents(bestiarySearch);
              const listMons = activeFavPool.filter((m) => !q || stripAccents(m.nombre).includes(q));
              const currentListName = favoriteLists[activeFavList]?.name || 'Lista activa';
              return (
                <>
                  <div className="bestiary-category-header" style={{ cursor: 'default' }}>
                    <h3 style={{ fontSize: '0.95rem', margin: 0 }}>
                      {currentListName} ({listMons.length})
                    </h3>
                    <span style={{ fontSize: '0.72rem', fontFamily: 'var(--font-heading)', opacity: 0.85 }}>
                      Solo lista activa
                    </span>
                  </div>
                  <div className="flex-col gap-2 mt-4">
                    {listMons.length === 0 ? (
                      <div className="italic text-muted" style={{ fontSize: '0.82rem', padding: '6px' }}>
                        {q
                          ? 'No hay coincidencias en la lista activa.'
                          : 'Esta lista está vacía. Desactiva el interruptor «Lista: OFF» para añadir criaturas desde el bestiario.'}
                      </div>
                    ) : (
                      listMons.map((m) => {
                        const tokUrl = resolveMonsterPortraitUrl(m.nombre, m.portraitUrl, customMonsterTokens);
                        return (
                        <div key={m.nombre} className="monster-entry-row">
                          {tokUrl && (
                            <img
                              src={tokUrl}
                              alt={m.nombre}
                              loading="lazy"
                              style={{
                                width: '26px',
                                height: '26px',
                                borderRadius: '50%',
                                objectFit: 'cover',
                                border: '1px solid #475569',
                                background: '#ffffff',
                                flexShrink: 0,
                                filter: 'grayscale(100%) contrast(1.06)',
                              }}
                            />
                          )}
                          <span style={{ fontWeight: 'bold', fontSize: '0.9rem', flex: 1 }}>{m.nombre}</span>
                          {(m.gridSize || 1) > 1 && (
                            <span className="trait-badge" style={{ fontSize: '0.68rem', background: '#1e3a8a', color: '#fff' }}>
                              {m.gridSize}×{m.gridSize}
                            </span>
                          )}
                          <span className="trait-badge" style={{ fontSize: '0.7rem' }}>
                            CA {m.ca}
                          </span>
                          <span className="trait-badge" style={{ fontSize: '0.7rem', background: '#444' }}>
                            {m.dg}
                          </span>
                          <button type="button" className="spell-link-btn" onClick={() => setMonsterInfoModal(m)}>
                            INFO
                          </button>
                          <button type="button" className="btn-action clickable btn-small" onClick={() => addBestiaryMonsterToCombat(m)}>
                            + Añadir
                          </button>
                          <button
                            type="button"
                            className="btn-action clickable btn-small"
                            title="Quitar de esta lista"
                            style={{ background: '#7f1d1d', color: '#fff', padding: '2px 6px' }}
                            onClick={() => {
                              setFavoriteLists((prev) => {
                                const list = prev[activeFavList];
                                if (!list) return prev;
                                return {
                                  ...prev,
                                  [activeFavList]: {
                                    ...list,
                                    monsters: list.monsters.filter((n) => n !== m.nombre),
                                  },
                                };
                              });
                            }}
                          >
                            ✕
                          </button>
                        </div>
                        );
                      })
                    )}
                  </div>
                </>
              );
            })()}
          </div>
        ) : (
          <div id="bestiary-categories-accordion" className="flex-col gap-5 mb-10">
            {CATEGORIES.map((cat) => {
              const q = stripAccents(bestiarySearch);
              const catMons = activeFavPool.filter(
                (m) => matchBestiaryCategory(m.nombre, cat.key) && (!q || stripAccents(m.nombre).includes(q))
              );
              if (catMons.length === 0 && q) return null;
              const isOpen = Boolean(q || openCategories[cat.id]);
              return (
                <div key={cat.id} className="bestiary-category-block">
                  <div
                    className="bestiary-category-header"
                    onClick={() => setOpenCategories((p) => ({ ...p, [cat.id]: !p[cat.id] }))}
                  >
                    <h3 style={{ fontSize: '0.95rem', margin: 0 }}>
                      {cat.label} ({catMons.length})
                    </h3>
                    <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)' }}>{isOpen ? 'Plegar' : 'Desplegar'}</span>
                  </div>
                  {isOpen && (
                    <div className="flex-col gap-2 mt-4">
                      {catMons.length === 0 ? (
                        <div className="italic text-muted" style={{ fontSize: '0.8rem', padding: '4px' }}>
                          Sin criaturas en esta categoría.
                        </div>
                      ) : (
                        catMons.map((m) => {
                          const tokUrl = resolveMonsterPortraitUrl(m.nombre, m.portraitUrl, customMonsterTokens);
                          return (
                          <div key={m.nombre} className="monster-entry-row">
                            {tokUrl && (
                              <img
                                src={tokUrl}
                                alt={m.nombre}
                                loading="lazy"
                                style={{
                                  width: '26px',
                                  height: '26px',
                                  borderRadius: '50%',
                                  objectFit: 'cover',
                                  border: '1px solid #475569',
                                  background: '#ffffff',
                                  flexShrink: 0,
                                  filter: 'grayscale(100%) contrast(1.06)',
                                }}
                              />
                            )}
                            <span style={{ fontWeight: 'bold', fontSize: '0.9rem', flex: 1 }}>{m.nombre}</span>
                            {(m.gridSize || 1) > 1 && (
                              <span className="trait-badge" style={{ fontSize: '0.68rem', background: '#1e3a8a', color: '#fff' }}>
                                {m.gridSize}×{m.gridSize}
                              </span>
                            )}
                            <span className="trait-badge" style={{ fontSize: '0.7rem' }}>
                              CA {m.ca}
                            </span>
                            <span className="trait-badge" style={{ fontSize: '0.7rem', background: '#444' }}>
                              {m.dg}
                            </span>
                            <button type="button" className="spell-link-btn" onClick={() => setMonsterInfoModal(m)}>
                              INFO
                            </button>
                            <button type="button" className="btn-action clickable btn-small" onClick={() => addBestiaryMonsterToCombat(m)}>
                              + Añadir
                            </button>
                          </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* ========================================== */}
        {/* PAGINA 4: TESOROS Y EXPERIENCIA            */}
        {/* ========================================== */}
        <div className="page-break">TESOROS Y REPARTO DE PX (SRD OSE)</div>

        <h2>Reparto de Experiencia</h2>
        <div className="border padding-6 bg-light mb-5 flex-col gap-5">
          <div className="italic text-muted" style={{ fontSize: '0.75rem' }}>
            Reglas OSE: 1 mo de tesoro no mágico = 1 PX. PJs reciben porción entera; ayudantes reciben 50% (media porción).{defeatedXpPool > 0 ? ` (Acumulado de bajas: ${defeatedXpPool} PX)` : ''}
          </div>
          <div className="flex gap-5">
            <div className="flex-col flex-1 justify-between">
              <span className="bold" style={{ fontSize: '0.7rem' }}>
                PX POR MONSTRUOS:
              </span>
              <input
                type="number"
                className="dm-input"
                value={xpMonsters}
                min={0}
                onChange={(e) => setXpMonsters(parseInt(e.target.value, 10) || 0)}
                style={{ textAlign: 'center', fontWeight: 'bold', marginTop: '4px' }}
              />
            </div>
            <div className="flex-col flex-1 justify-between">
              <span className="bold" style={{ fontSize: '0.7rem' }}>
                TESORO RECUPERADO (mo):
              </span>
              <input
                type="number"
                className="dm-input"
                value={xpTreasure}
                min={0}
                onChange={(e) => setXpTreasure(parseInt(e.target.value, 10) || 0)}
                style={{ textAlign: 'center', fontWeight: 'bold', marginTop: '4px' }}
              />
            </div>
          </div>
          <label className="flex align-center gap-5 clickable">
            <input type="checkbox" checked={xpRetainersHalf} onChange={(e) => setXpRetainersHalf(e.target.checked)} style={{ width: '16px', height: '16px' }} />
            <span style={{ fontSize: '0.8rem' }}>Aplicar 1/2 porción (50%) a Sirvientes / Ayudantes contratados</span>
          </label>
          <button type="button" className="btn-rest" style={{ justifyContent: 'center', padding: '8px', fontSize: '0.95rem' }} onClick={distributeGroupXp}>
            CALCULAR Y REPARTIR PX A TODOS LOS CONECTADOS
          </button>
        </div>

        <h3>Asignación Individual de PX</h3>
        <div className="flex gap-4 align-center mb-5 border padding-4 bg-white">
          <select
            className="dm-select flex-1"
            style={{ minHeight: '32px', fontSize: '0.85rem' }}
            value={manualXpPeer}
            onChange={(e) => setManualXpPeer(e.target.value)}
          >
            <option value="">Selecciona PJ...</option>
            {onlinePlayers.map((p) => (
              <option key={p.peerId} value={p.peerId}>
                {p.name}
              </option>
            ))}
          </select>
          <input
            type="number"
            className="dm-input"
            style={{ width: '80px', minHeight: '32px', textAlign: 'center', fontWeight: 'bold' }}
            placeholder="PX"
            value={manualXpAmt || ''}
            onChange={(e) => setManualXpAmt(parseInt(e.target.value, 10) || 0)}
          />
          <button
            type="button"
            className="hp-btn"
            style={{ height: '32px' }}
            onClick={() => {
              const target = manualXpPeer || onlinePlayers[0]?.peerId;
              if (!target || manualXpAmt <= 0) return;
              hostRef.current?.sendTo(target, { type: 'GIVE_XP', payload: { amount: manualXpAmt } });
              addLog(`[PX INDIVIDUAL] ${manualXpAmt} PX asignados a ${players[target]?.name || 'PJ'}.`, 'sys-msg');
              setManualXpAmt(0);
            }}
          >
            ASIGNAR
          </button>
        </div>

        <h2>Compendio de Tesoros Mágicos (SRD)</h2>
        <div className="border padding-6 bg-light mb-10 flex-col gap-4">
          <p className="italic text-muted" style={{ margin: 0, fontSize: '0.8rem' }}>
            Explora y entrega armas, armaduras, pociones, anillos y objetos mágicos oficiales.
          </p>
          <button
            type="button"
            className="btn-action clickable"
            style={{ justifyContent: 'center', background: '#b8860b', color: '#fff', padding: '8px', fontSize: '0.95rem' }}
            onClick={() => setShowTreasureModal(true)}
          >
            ABRIR COMPENDIO DE TESOROS (BUSCAR / AÑADIR)
          </button>
        </div>

        {/* ========================================== */}
        {/* PAGINA 5: MÓDULOS                          */}
        {/* ========================================== */}
        <div className="page-break">MÓDULOS Y AVENTURAS HTML</div>

        <div className="flex justify-between align-center mb-5 flex-wrap gap-4">
          <h2 style={{ margin: 0 }}>Lector de Módulos</h2>
          <div className="flex gap-4 flex-wrap">
            <input ref={moduleImportRef} type="file" style={{ display: 'none' }} accept=".html,.htm,.json" onChange={handleLoadModuleFile} />
            <button type="button" className="btn-action clickable" style={{ fontSize: '0.8rem' }} onClick={() => moduleImportRef.current?.click()}>
              + Cargar Módulo HTML
            </button>
            <button type="button" className="btn-action clickable" style={{ fontSize: '0.8rem', background: '#111', color: '#fff' }} onClick={loadQuickstartAdventure}>
              Cargar Aventura de Inicio Rápido
            </button>
            {parsedModule && (
              <button
                type="button"
                className="btn-action clickable btn-danger"
                style={{ fontSize: '0.8rem' }}
                onClick={() => {
                  setParsedModule(null);
                  setActiveZoneId('');
                }}
              >
                Cerrar Módulo
              </button>
            )}
          </div>
        </div>

        {parsedModule && (
          <div className="flex gap-4 mb-5">
            <button
              type="button"
              className="btn-action clickable flex-1"
              style={{ fontSize: '0.75rem', justifyContent: 'center' }}
              onClick={() => {
                const next: Record<string, boolean> = {};
                parsedModule.chapters.forEach((c) => c.rooms.forEach((r) => (next[r.id] = true)));
                setOpenRooms(next);
              }}
            >
              Expandir Todas las Salas
            </button>
            <button
              type="button"
              className="btn-action clickable flex-1"
              style={{ fontSize: '0.75rem', justifyContent: 'center' }}
              onClick={() => setOpenRooms({})}
            >
              Plegar Todo el Módulo
            </button>
          </div>
        )}

        <div id="module-rooms-accordion" className="flex-col gap-5 mb-10">
          {!parsedModule ? (
            <div className="text-center italic text-muted" style={{ padding: '20px', border: '2px dashed #000', background: '#f9f9f9' }}>
              Pulsa "+ Cargar Módulo HTML" o "Cargar Aventura de Inicio Rápido" para iniciar una aventura preparada.
            </div>
          ) : (
            <div className="flex-col gap-5">
              {(() => {
                const moduleCoverUrl =
                  parsedModule.coverUrl && parsedModule.coverUrl !== '/assets/adventure/lorggoid.png'
                    ? parsedModule.coverUrl
                    : /santuarios de lodo de lorgg/i.test(parsedModule.title)
                    ? '/assets/adventure/lorggoid_cover_color.jpg'
                    : parsedModule.coverUrl;
                return (
              <div
                className="border padding-6 bg-white flex-col gap-3"
                style={
                  moduleCoverUrl
                    ? {
                        position: 'relative',
                        overflow: 'hidden',
                        backgroundImage: `linear-gradient(90deg, rgba(255,255,255,0.80) 0%, rgba(255,255,255,0.60) 46%, rgba(255,255,255,0.34) 100%), url("${moduleCoverUrl}")`,
                        backgroundSize: 'cover',
                        backgroundPosition: 'center 34%',
                        backgroundRepeat: 'no-repeat',
                      }
                    : undefined
                }
              >
                <div style={{ position: 'relative', zIndex: 1 }}>
                  <h3 style={{ margin: 0, textShadow: moduleCoverUrl ? '0 1px 2px rgba(255,255,255,0.95), 0 0 8px rgba(255,255,255,0.75)' : undefined }}>
                    {parsedModule.title}
                  </h3>
                  <div
                    className="italic text-muted"
                    style={{
                      fontSize: '0.8rem',
                      color: moduleCoverUrl ? '#0f172a' : undefined,
                      fontWeight: moduleCoverUrl ? 600 : undefined,
                      textShadow: moduleCoverUrl ? '0 1px 2px rgba(255,255,255,0.95), 0 0 6px rgba(255,255,255,0.7)' : undefined,
                    }}
                  >
                    {parsedModule.subtitle}
                  </div>
                </div>
                <div
                  className="flex gap-3 flex-wrap pt-2 border-top align-center"
                  style={{ position: 'relative', zIndex: 1, borderTopColor: moduleCoverUrl ? 'rgba(15,23,42,0.28)' : undefined }}
                >
                  <span
                    className="bold"
                    style={{
                      fontSize: '0.78rem',
                      textShadow: moduleCoverUrl ? '0 1px 2px rgba(255,255,255,0.95), 0 0 6px rgba(255,255,255,0.8)' : undefined,
                    }}
                  >
                    Mapas listos:
                  </span>
                  {parsedModule.maps.map((mp, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="spell-link-btn"
                      style={
                        gridCal.url === mp.url
                          ? { background: '#111', color: '#fff' }
                          : moduleCoverUrl
                          ? { background: 'rgba(255,255,255,0.92)' }
                          : undefined
                      }
                      onClick={() => loadModuleMapEntry(mp)}
                    >
                      {gridCal.url === mp.url ? '✓ ' : ''}{mp.title}
                      {mp.calibration?.playerUrl ? ' (Dual)' : ''}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="btn-action clickable btn-small"
                    style={{ fontSize: '0.72rem', padding: '3px 8px', marginLeft: 'auto' }}
                    onClick={() =>
                      setMapPairModalState({
                        moduleTitle: parsedModule.title,
                        availableImages: parsedModule.maps.flatMap((m) =>
                          [
                            m.url ? { title: `${m.title} (Árbitro)`, url: m.url } : null,
                            m.calibration?.playerUrl ? { title: `${m.title} (Jugadores)`, url: m.calibration.playerUrl } : null,
                          ].filter(Boolean) as { title: string; url: string }[]
                        ),
                      })
                    }
                  >
                    Gestionar Mapas
                  </button>
                </div>
              </div>
                );
              })()}

              {parsedModule.chapters.map((chap) => {
                const isCollapsed = Boolean(collapsedChapters[chap.id]);
                return (
                <div key={chap.id} className="border padding-6 bg-light flex-col gap-4">
                  <div
                    className="flex justify-between align-center border-bottom pb-2 clickable"
                    onClick={() => setCollapsedChapters((p) => ({ ...p, [chap.id]: !p[chap.id] }))}
                  >
                    <h4 style={{ margin: 0 }}>
                      {isCollapsed ? '▸' : '▾'} {chap.title}{chap.rooms.length > 0 ? ` (${chap.rooms.length})` : ''}
                    </h4>
                    {chap.randomEvents.length > 0 && (
                      <button
                        type="button"
                        className="spell-link-btn"
                        onClick={(e) => {
                          e.stopPropagation();
                          rollModuleRandomEvent(chap.id);
                        }}
                      >
                        Tirar Tabla ({chap.randomEvents.length})
                      </button>
                    )}
                  </div>
                  {!isCollapsed && chap.introText && (
                    <div style={{ fontSize: '0.82rem', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>
                      {chap.introText}
                    </div>
                  )}
                  {!isCollapsed && chap.randomEvents.length > 0 && (
                    <div className="border padding-4 bg-white" style={{ fontSize: '0.78rem' }}>
                      <div className="bold mb-2">Tabla de Encuentros Errantes (1d6 al sacar 1 en 1d6 cada turno):</div>
                      <div className="flex-col gap-1">
                        {chap.randomEvents.map((ev, eIdx) => (
                          <div key={eIdx}>
                            <span className="bold">{ev.roll || `${eIdx + 1}`}.</span> {ev.text}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                  {!isCollapsed && chap.rooms.map((rm) => {
                    const isOpen = Boolean(openRooms[rm.id]);
                    return (
                      <div key={rm.id} className="room-card">
                        <div className="room-header" onClick={() => setOpenRooms((p) => ({ ...p, [rm.id]: !p[rm.id] }))}>
                          <span>{rm.name}</span>
                          <span>{isOpen ? '▾' : '▸'}</span>
                        </div>
                        {isOpen && (
                          <div className="room-body">
                            {rm.readAloud && (
                              <div className="read-aloud-box">
                                <div>{rm.readAloud}</div>
                                <button
                                  type="button"
                                  className="spell-link-btn mt-4"
                                  onClick={() => {
                                    hostRef.current?.broadcast({ type: 'DM_BROADCAST', payload: { title: rm.name, message: rm.readAloud } });
                                    addLog(`[MÓDULO · LEÍDO AL GRUPO] ${rm.name}`, 'sys-msg');
                                  }}
                                >
                                  Enviar texto al grupo
                                </button>
                              </div>
                            )}
                            {rm.bodyText && <div style={{ fontSize: '0.82rem', whiteSpace: 'pre-wrap', lineHeight: 1.45 }}>{rm.bodyText}</div>}
                            {rm.monsters.length > 0 && (
                              <div className="flex gap-4 flex-wrap mt-2">
                                {rm.monsters.map((mm, idx) => {
                                  const match = mm.bestiary || BESTIARIO.find((b) => stripAccents(b.nombre) === stripAccents(mm.name));
                                  return (
                                    <div key={idx} className="flex align-center gap-2">
                                      <button
                                        type="button"
                                        className="btn-action clickable btn-small"
                                        onClick={() => {
                                          if (match) {
                                            addBestiaryMonsterToCombat(match, {
                                              fixedHp: mm.fixedHp,
                                              extraLoot: mm.loot,
                                              isLeader: mm.isLeader,
                                            });
                                          } else {
                                            setCustomMon((p) => ({ ...p, name: mm.name, hp: String(mm.hp), ac: mm.ac, spells: [] }));
                                            setShowCustomMonsterModal(true);
                                          }
                                        }}
                                      >
                                        + {mm.name} ({mm.hp} PG)
                                      </button>
                                      {match && (
                                        <button
                                          type="button"
                                          className="spell-link-btn"
                                          title={`Ver ficha SRD completa de ${match.nombre}`}
                                          onClick={() => setMonsterInfoModal(match)}
                                        >
                                          Info
                                        </button>
                                      )}
                                      <button
                                        type="button"
                                        className="spell-link-btn"
                                        style={{ background: '#1d4ed8', color: '#fff' }}
                                        title={`Importar ${mm.name} como Seguidor o Mercenario`}
                                        onClick={() => {
                                          const fallbackMon: BestiaryMonster = match || {
                                            nombre: mm.name,
                                            ca: mm.ac || '12',
                                            dg: '1',
                                            ataque: 'Espada corta (1d6)',
                                            gac0: '19 [0]',
                                            mv: "90' (30')",
                                            ts: 'M12 V13 P14 A15 H16',
                                            ml: '7',
                                            al: 'Neutral',
                                            px: '10',
                                            na: '1',
                                            tt: 'Ninguno',
                                          };
                                          const cand = bestiaryMonsterToAllyCandidate(
                                            fallbackMon,
                                            mm.fixedHp || mm.hp,
                                            'retainer',
                                            `${parsedModule?.title || 'Módulo'} · ${rm.name}`,
                                            edition
                                          );
                                          applyAllyCandidateToDraft(cand);
                                          setEditingAllyId(null);
                                          setAllyImportCandidates([]);
                                          setAllyImportNotice(`Cargado desde el módulo (${rm.name}): ${cand.name}.`);
                                          setShowAllyModal(true);
                                        }}
                                      >
                                        + Seg.
                                      </button>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                            {rm.loot.length > 0 && (
                              <div className="flex gap-4 flex-wrap mt-2">
                                {rm.loot.map((lt, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    className="spell-link-btn"
                                    onClick={() => {
                                      setGroundItems((prev) => [
                                        ...prev,
                                        {
                                          id: `modloot_${Date.now()}_${idx}`,
                                          name: lt.name,
                                          weight: lt.weight,
                                          charName: rm.name,
                                          x: 120,
                                          y: 120,
                                          zone: 0,
                                          reachablePeerIds: [],
                                        },
                                      ]);
                                      addLog(`[MÓDULO · BOTÍN EN SUELO] ${lt.name} (${rm.name}).`, 'sys-msg');
                                    }}
                                  >
                                    + Suelo: {lt.name}
                                  </button>
                                ))}
                              </div>
                            )}
                            {rm.handouts.length > 0 && (
                              <div className="flex gap-4 flex-wrap mt-2">
                                {rm.handouts.map((h, i) => (
                                  <div key={i} className="flex gap-2 align-center">
                                    <button
                                      type="button"
                                      className="spell-link-btn"
                                      onClick={() => {
                                        hostRef.current?.broadcast({ type: 'MAP_EXPLORATION_VIEW', payload: { title: h.title, dataUrl: h.url } });
                                        addLog(`[ILUSTRACIÓN ENVIADA] ${h.title}`, 'sys-msg');
                                      }}
                                    >
                                      Mostrar "{h.title}" a PJs
                                    </button>
                                    <button
                                      type="button"
                                      className="spell-link-btn"
                                      onClick={() => {
                                        loadModuleMapEntry({ title: h.title, url: h.url });
                                      }}
                                    >
                                      Cargar al Mapa
                                    </button>
                                  </div>
                                ))}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ========================================== */}
        {/* PAGINA 6: REGISTRO                         */}
        {/* ========================================== */}
        <div className="page-break">REGISTRO DE LA SESIÓN</div>

        <div className="flex justify-between align-center mb-5">
          <h2 style={{ margin: 0 }}>Registro de Eventos y Tiradas Ocultas</h2>
          <button type="button" className="btn-action clickable btn-danger" style={{ fontSize: '0.75rem' }} onClick={() => setLogs([])}>
            Limpiar Log
          </button>
        </div>

        {savedSecretRolls.length > 0 && (
          <div
            className="mb-6"
            style={{
              border: '2px solid #312e81',
              background: '#eef2ff',
              padding: '8px 10px',
            }}
          >
            <div className="flex justify-between align-center mb-3 flex-wrap gap-4">
              <div style={{ fontFamily: 'var(--font-heading)', fontWeight: 'bold', fontSize: '0.86rem', color: '#312e81', letterSpacing: '0.03em' }}>
                TIRADAS OCULTAS GUARDADAS ({savedSecretRolls.length})
              </div>
              <button
                type="button"
                className="btn-action clickable"
                style={{ fontSize: '0.68rem', padding: '3px 7px', background: '#fff', color: '#312e81', border: '1px solid #312e81' }}
                onClick={() => setSavedSecretRolls([])}
              >
                Limpiar ocultas
              </button>
            </div>
            <div className="flex-col gap-3" style={{ maxHeight: '220px', overflowY: 'auto' }}>
              {savedSecretRolls.map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    background: '#fff',
                    border: `1.5px solid ${entry.revealed ? '#64748b' : '#312e81'}`,
                    padding: '6px 8px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '6px',
                    fontSize: '0.76rem',
                  }}
                >
                  <div style={{ flex: '1 1 200px', minWidth: 0 }}>
                    <div className="flex align-center gap-4 flex-wrap">
                      <span className="bold" style={{ color: '#312e81' }}>[{entry.time}] {entry.charName}</span>
                      <span className="bold">{entry.title}</span>
                      <span
                        className="trait-badge"
                        style={{
                          margin: 0,
                          fontSize: '0.62rem',
                          padding: '1px 5px',
                          background: entry.success ? '#15803d' : '#b91c1c',
                        }}
                      >
                        {entry.success ? 'ÉXITO' : 'FALLO'}
                      </span>
                      <span
                        className="trait-badge"
                        style={{
                          margin: 0,
                          fontSize: '0.6rem',
                          padding: '1px 5px',
                          background: entry.revealed ? '#475569' : '#312e81',
                        }}
                      >
                        {entry.revealed ? `REVELADA ${entry.revealedAt || ''}`.trim() : 'OCULTA'}
                      </span>
                    </div>
                    <div style={{ color: '#334155', marginTop: '2px' }}>{entry.breakdown}</div>
                  </div>
                  <div className="flex gap-3 flex-wrap">
                    <button
                      type="button"
                      className="btn-action clickable"
                      style={{ fontSize: '0.68rem', padding: '4px 8px', background: '#312e81', color: '#fff' }}
                      onClick={() => revealSecretRoll(entry, 'player')}
                    >
                      {entry.revealed ? 'Reenviar a PJ' : 'Revelar al jugador'}
                    </button>
                    <button
                      type="button"
                      className="btn-action clickable"
                      style={{ fontSize: '0.68rem', padding: '4px 8px', background: '#1e293b', color: '#fff' }}
                      onClick={() => revealSecretRoll(entry, 'party')}
                    >
                      Al grupo
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        <div id="event-log" className="log-box flex-col mb-10">
          {logs.map((entry) => (
            <div key={entry.id} className={`log-entry ${entry.cls}`} style={{ whiteSpace: 'pre-wrap' }}>
              [{entry.time}] {entry.text}
            </div>
          ))}
        </div>

        {edition === '2026' ? (
          <div className="ose-page-footer" style={{ marginTop: '14px' }}>
            <span>OLD-SCHOOL ESSENTIALS · CONSOLA DEL ÁRBITRO 2026</span>
            <span className="ose-page-num-badge">DM</span>
          </div>
        ) : (
          <div style={{ textAlign: 'center', fontSize: '0.7rem', color: '#555', marginTop: '15px' }}>
            Old-School Essentials — Consola de Árbitro Automatizada
          </div>
        )}
      </div>

      {/* BOTÓN FLOTANTE IZQUIERDO: LANZAR ENEMIGOS SELECCIONADOS / FINALIZAR TURNO */}
      {(combatActive || selectedUnrevealedCount > 0) && (
        <div className="fab-left-container" id="dm-fab-left-container">
          {selectedUnrevealedCount > 0 && (
            <HexD20Button
              id="fab-dm-launch-enemies"
              tone="launch"
              compact={combatActive}
              label={combatActive ? 'REFUERZOS' : 'LANZAR'}
              sublabel={combatActive ? `+${selectedUnrevealedCount}` : `${selectedUnrevealedCount} enem.`}
              title="Abrir preparación y lanzar únicamente los enemigos seleccionados"
              onClick={() => {
                const selSet = new Set(selectedMapTokenIds);
                const unrevealed = combatantsRef.current.filter(
                  (c) => !c.isPc && !c.isNpcAlly && !c.isRevealed && !c.isDead && selSet.has(c.id)
                );
                const hasNewStaged = unrevealed.some((c) => autoPlacedMobIdsRef.current.has(c.id));
                if (hasNewStaged) {
                  setShowStagingModal(true);
                } else {
                  launchEncounter();
                }
              }}
            />
          )}
          {combatActive && (() => {
            const isDecl = combatPhase === 'declaration';
            const isSim = roundIsSimultaneous && combatPhase === 'side1_input';
            const isSlow = combatPhase === 'slow_resolution';
            const isPcs = !isDecl && !isSim && !isSlow && activeSide === 'pcs';
            const tone = isDecl
              ? 'declaration'
              : isSim || isSlow
                ? 'simultaneous'
                : isPcs
                  ? 'pcs'
                  : 'endturn';
            const mainLabel = isResolvingSequence
              ? 'RESOLV.'
              : isDecl
                ? 'INICIATIVA'
                : 'FIN TURNO';
            const subLabel = isResolvingSequence
              ? '...'
              : isDecl
                ? 'Tirar 1d6'
                : isSim
                  ? 'Simultáneo'
                  : isSlow
                    ? 'Armas lentas'
                    : isPcs
                      ? 'Turno PJ'
                      : 'Enemigos';
            const handleEndTurnClick = () => {
              if (isResolvingSequence) return;
              if (isDecl) {
                rollGroupInitiative();
              } else if (isSim) {
                resolveSideTurn('both');
              } else if (isSlow) {
                resolveSideTurn('slow');
              } else if (isPcs) {
                resolveSideTurn('pcs');
              } else {
                resolveSideTurn('monsters');
              }
            };
            return (
              <HexD20Button
                id="fab-dm-end-turn"
                tone={tone}
                disabled={isResolvingSequence}
                label={mainLabel}
                sublabel={subLabel}
                title={`${mainLabel} · ${subLabel}`}
                onClick={handleEndTurnClick}
              />
            );
          })()}
        </div>
      )}

      {/* BOTONES FLOTANTES FAB */}
      <div className="fab-container" id="dm-fab-container">
        {settings.freeDice && (
          <button type="button" className="fab-btn" id="fab-dm-dice" onClick={() => setShowFreeDiceModal(true)} title="Lanzador Libre de Dados">
            <svg viewBox="0 0 24 24">
              <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
              <polygon points="12 6.5 18.5 15 5.5 15" />
            </svg>
          </button>
        )}
        {(settings.trackerMode === 'both' || settings.trackerMode === 'floating') && (
          <button type="button" className="fab-btn" id="fab-dm-hourglass" onClick={() => masterAdvanceTime(10, false, true)} title="Avanzar 1 Turno (+10 min)">
            <svg viewBox="0 0 24 24">
              <path d="M5 2h14v3l-5 5 5 5v3H5v-3l5-5-5-5V2z" />
              <line x1="7" y1="2" x2="17" y2="2" />
              <line x1="7" y1="22" x2="17" y2="22" />
            </svg>
          </button>
        )}
      </div>

      {/* MODAL: DETALLES Y GESTIÓN DEL JUGADOR */}
      {selectedPlayerObj && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setSelectedPlayerPeerId(null)}>
          <div className="modal-content" style={{ maxWidth: '380px' }}>
            <div className="modal-header" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {selectedPlayerObj.portraitUrl && (
                <div
                  style={{
                    width: '34px',
                    height: '34px',
                    borderRadius: '50%',
                    border: '1.5px solid #fff',
                    background: '#fff',
                    overflow: 'hidden',
                    flexShrink: 0,
                  }}
                >
                  <img
                    src={selectedPlayerObj.portraitUrl}
                    alt={selectedPlayerObj.name}
                    style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: 'center center', display: 'block' }}
                  />
                </div>
              )}
              <h3 style={{ color: 'white', margin: 0, flex: 1 }}>{selectedPlayerObj.name.toUpperCase()}</h3>
              <button type="button" className="btn-delete" onClick={() => setSelectedPlayerPeerId(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '10px', gap: '8px' }}>
              <div className="flex justify-between align-center border padding-4 bg-light">
                <span className="bold">
                  PG: {selectedPlayerObj.hp}/{selectedPlayerObj.maxHp}
                </span>
                <span>CA {settings.acSystem === 'asc' ? selectedPlayerObj.acAsc : selectedPlayerObj.acDesc}</span>
                <span>{selectedPlayerObj.speedFeet}’</span>
                <span>{selectedPlayerObj.weightMo} mo</span>
              </div>
              {selectedPlayerObj.telegramUsername && (
                <div style={{ fontSize: '0.74rem', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', background: '#e0f2fe', border: '1px solid #0369a1', color: '#0c4a6e', padding: '3px 8px', fontWeight: 700 }}>
                  <Send size={12} /> Telegram: @{selectedPlayerObj.telegramUsername}
                  {selectedPlayerObj.telegramVerified && (
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: '2px', color: '#166534' }}>
                      <ShieldCheck size={12} /> Verificado
                    </span>
                  )}
                </div>
              )}

              {(() => {
                const plChar = buildCharacterFromConnectedPlayer(selectedPlayerObj, edition);
                const lCounts = getLightInventoryCounts(plChar.equipment);
                const magicLights = (selectedPlayerObj.effects || []).filter((ef) => hasLightEffectName(ef.name));
                if (!lCounts.hasTorch && !lCounts.hasLantern && magicLights.length === 0) {
                  return (
                    <div
                      style={{
                        fontSize: '0.72rem',
                        color: '#64748b',
                        background: '#f8fafc',
                        border: '1px dashed #cbd5e1',
                        padding: '4px 8px',
                        textAlign: 'center',
                      }}
                    >
                      Sin fuentes de luz en el equipo{lCounts.hasOil ? ` (${lCounts.oilCount} frasco(s) de aceite)` : ''}
                    </div>
                  );
                }
                return (
                  <div className="flex gap-4 flex-wrap" style={{ fontSize: '0.72rem', alignItems: 'center' }}>
                    {lCounts.hasTorch && (
                      <button
                        type="button"
                        className="btn-action clickable btn-small"
                        style={{
                          flex: 1,
                          justifyContent: 'center',
                          padding: '4px 6px',
                          fontSize: '0.72rem',
                          background: plChar.torchActive && plChar.torchTurns > 0 ? '#e65100' : '#f1f5f9',
                          color: plChar.torchActive && plChar.torchTurns > 0 ? '#fff' : '#0f172a',
                          border: '1.5px solid #0f172a',
                        }}
                        onClick={() => togglePlayerLight(selectedPlayerObj, 'torch')}
                      >
                        {plChar.torchActive && plChar.torchTurns > 0
                          ? `Antorcha ON (${plChar.torchTurns}/6T)`
                          : plChar.torchTurns > 0
                            ? `Antorcha OFF (${plChar.torchTurns}/6T · x${lCounts.torchCount})`
                            : `Encender antorcha (x${lCounts.torchCount})`}
                      </button>
                    )}
                    {lCounts.hasLantern && (
                      <button
                        type="button"
                        disabled={!plChar.lanternActive && plChar.lanternTurns <= 0 && !lCounts.hasOil}
                        className="btn-action clickable btn-small"
                        style={{
                          flex: 1,
                          justifyContent: 'center',
                          padding: '4px 6px',
                          fontSize: '0.72rem',
                          background: plChar.lanternActive && plChar.lanternTurns > 0 ? '#b45309' : '#f1f5f9',
                          color: plChar.lanternActive && plChar.lanternTurns > 0 ? '#fff' : '#0f172a',
                          border: '1.5px solid #0f172a',
                          opacity: !plChar.lanternActive && plChar.lanternTurns <= 0 && !lCounts.hasOil ? 0.55 : 1,
                        }}
                        onClick={() => togglePlayerLight(selectedPlayerObj, 'lantern')}
                      >
                        {plChar.lanternActive && plChar.lanternTurns > 0
                          ? `Linterna ON (${plChar.lanternTurns}/24T)`
                          : plChar.lanternTurns > 0
                            ? `Linterna OFF (${plChar.lanternTurns}/24T)`
                            : lCounts.hasOil
                              ? `Rellenar linterna (${lCounts.oilCount} aceite)`
                              : 'Linterna vacía (0 aceite)'}
                      </button>
                    )}
                  </div>
                );
              })()}

              <div style={{ border: '1px solid #cbd5e1', background: '#f8fafc', padding: '5px 7px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <div className="flex justify-between align-center" style={{ fontSize: '0.7rem', fontWeight: 'bold', color: '#334155' }}>
                  <span>EFECTOS ACTIVOS</span>
                  <select
                    className="dm-input"
                    style={{ width: 'auto', maxWidth: '175px', fontSize: '0.68rem', padding: '2px 4px', height: '22px' }}
                    value={dmEffectPresetSelect}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDmEffectPresetSelect('');
                      if (!val) return;
                      const preset = SPELL_EFFECT_PRESETS.find((pr) => pr.name === val);
                      if (!preset) return;
                      const { label: _lbl, ...effBase } = preset;
                      void _lbl;
                      const newEff: ActiveEffect = {
                        id: `eff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        ...effBase,
                      };
                      applyEffectToPlayer(
                        selectedPlayerObj.peerId,
                        newEff,
                        undefined,
                        `[DM → ${selectedPlayerObj.name}] Aplicado efecto «${formatActiveEffectBadge(newEff)}».`
                      );
                    }}
                  >
                    <option value="">+ Aplicar efecto...</option>
                    {SPELL_EFFECT_PRESETS.map((pr) => (
                      <option key={pr.name} value={pr.name}>
                        {pr.name} ({pr.label})
                      </option>
                    ))}
                  </select>
                </div>
                {((selectedPlayerObj.effects && selectedPlayerObj.effects.length > 0) || selectedPlayerObj.isAsleep) ? (
                  <div className="flex gap-4 flex-wrap" style={{ fontSize: '0.72rem' }}>
                    {selectedPlayerObj.isAsleep && (
                      <span
                        className="trait-badge clickable"
                        style={{ margin: 0, background: '#4a148c' }}
                        title="Pulsa para despertar"
                        onClick={() => {
                          setPlayers((prev) => {
                            const cur = prev[selectedPlayerObj.peerId];
                            if (!cur) return prev;
                            return { ...prev, [selectedPlayerObj.peerId]: { ...cur, isAsleep: false, sleepTurnsLeft: 0 } };
                          });
                          setCombatants((prev) =>
                            prev.map((c) => (c.peerId === selectedPlayerObj.peerId ? { ...c, isAsleep: false } : c))
                          );
                          addLog(`[DM → ${selectedPlayerObj.name}] Despertado.`, 'sys-msg');
                        }}
                      >
                        Durmiendo ({selectedPlayerObj.sleepTurnsLeft || 1}T) ✕
                      </span>
                    )}
                    {(selectedPlayerObj.effects || []).map((ef) => (
                      <span
                        key={ef.id}
                        className="trait-badge clickable"
                        style={{ margin: 0, background: ef.type === 'debuff' ? '#880000' : '#1b5e20' }}
                        title={ef.note ? `${ef.note} · Pulsa para quitar` : 'Pulsa para quitar'}
                        onClick={() => removeEffectFromPlayer(selectedPlayerObj.peerId, ef.id, ef.name)}
                      >
                        {formatActiveEffectBadge(ef)} ✕
                      </span>
                    ))}
                  </div>
                ) : (
                  <div style={{ fontSize: '0.68rem', color: '#64748b', fontStyle: 'italic' }}>Ningún efecto activo</div>
                )}
              </div>

              {(() => {
                const ed = selectedPlayerObj.edition || edition;
                const clsTraits =
                  ed === '2026'
                    ? OSE_2026_CLASSES[selectedPlayerObj.charClass]?.traits || []
                    : selectedPlayerObj.charClass === 'enano'
                      ? ['Infravisión 60’', 'Detectar construcción 2-en-6']
                      : selectedPlayerObj.charClass === 'elfo'
                        ? ['Infravisión 60’', 'Inmune a parálisis de necrófagos']
                        : selectedPlayerObj.charClass === 'mediano'
                          ? ['+1 a distancia', '+2 CA vs gigantes']
                          : [];
                const raceTraits =
                  ed === '2026' && selectedPlayerObj.race && OSE_2026_RACES[selectedPlayerObj.race]
                    ? OSE_2026_RACES[selectedPlayerObj.race].traits || []
                    : [];
                const spellsList = selectedPlayerObj.spells || [];
                if (clsTraits.length === 0 && raceTraits.length === 0 && spellsList.length === 0) return null;
                return (
                  <div style={{ border: '1px solid #cbd5e1', background: '#fff', padding: '5px 7px', fontSize: '0.68rem', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    {spellsList.length > 0 && (
                      <div>
                        <b>Conjuros:</b>{' '}
                        {spellsList.map((sp, i) => (
                          <span
                            key={sp.id || `${sp.displayName}_${i}`}
                            style={{
                              textDecoration: sp.spent ? 'line-through' : 'none',
                              color: sp.spent ? '#94a3b8' : '#0f172a',
                              marginRight: '6px',
                            }}
                          >
                            {sp.displayName} (N{sp.level})
                          </span>
                        ))}
                      </div>
                    )}
                    {(clsTraits.length > 0 || raceTraits.length > 0) && (
                      <div style={{ color: '#334155' }}>
                        <b>Habilidades/Rasgos:</b> {[...clsTraits, ...raceTraits].join(' · ')}
                      </div>
                    )}
                  </div>
                );
              })()}

              <div className="flex gap-4">
                {[-5, -1, 1, 5].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    className="hp-btn flex-1"
                    onClick={() => {
                      const prevHp = selectedPlayerObj.hp;
                      const useDd = Boolean(houseRules2026Ref.current.deathsDoor);
                      const minHp = useDd ? -10 : 0;
                      const nextHp = Math.max(minHp, Math.min(selectedPlayerObj.maxHp, prevHp + delta));
                      hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'APPLY_HP_DELTA', payload: { newHp: nextHp } });
                      syncBotPlayerHp(selectedPlayerObj.peerId, nextHp);
                      const nowDead = useDd ? nextHp <= -10 : nextHp <= 0;
                      const nowAtDeathsDoor = useDd && nextHp <= 0 && nextHp > -10;
                      if ((!useDd && prevHp > 0 && nowDead) || (useDd && prevHp > -10 && nowDead)) {
                        hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'PC_DEATH', payload: {} });
                        enqueueDramaticBanner({
                          kind: 'death_pc',
                          title: `¡${selectedPlayerObj.name.toUpperCase()} HA CAÍDO!`,
                          subtitle: pickPcDeathLine(selectedPlayerObj.name),
                          durationMs: 2800,
                        }, true);
                      } else if (prevHp <= 0 && nextHp > 0) {
                        hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'PC_REVIVED', payload: { newHp: nextHp } });
                      }
                      setPlayers((prev) => {
                        const cur = prev[selectedPlayerObj.peerId];
                        if (!cur) return prev;
                        return {
                          ...prev,
                          [selectedPlayerObj.peerId]: {
                            ...cur,
                            hp: nextHp,
                            savedSnapshot: cur.savedSnapshot ? { ...cur.savedSnapshot, hp: nextHp } : cur.savedSnapshot,
                          },
                        };
                      });
                      setCombatants((prev) =>
                        prev.map((c) =>
                          c.peerId === selectedPlayerObj.peerId
                            ? {
                                ...c,
                                hp: nextHp,
                                isDead: nowDead,
                                isAtDeathsDoor: nowAtDeathsDoor,
                                isStabilized: nextHp > 0 || nowDead ? false : c.isStabilized,
                              }
                            : c
                        )
                      );
                      addLog(`[ÁRBITRO] Ajuste de PG para ${selectedPlayerObj.name}: ${prevHp} → ${nextHp} PG.`, 'sys-msg');
                    }}
                  >
                    {delta > 0 ? `+${delta}` : delta} PG
                  </button>
                ))}
              </div>

              <div className="border-top pt-4 flex-col gap-4">
                <span className="bold" style={{ fontSize: '0.75rem' }}>
                  ENTREGAR OBJETO O MONEDAS:
                </span>
                <div className="flex gap-4">
                  <input
                    type="text"
                    className="dm-input flex-1"
                    placeholder="Nombre objeto..."
                    value={pGiveItemName}
                    onChange={(e) => setPGiveItemName(e.target.value)}
                  />
                  <input
                    type="number"
                    className="dm-input"
                    style={{ width: '64px' }}
                    value={pGiveItemWeight}
                    onChange={(e) => setPGiveItemWeight(parseInt(e.target.value, 10) || 0)}
                    title="Peso en monedas (mo)"
                  />
                  <button
                    type="button"
                    className="btn-action"
                    onClick={() => {
                      if (!pGiveItemName.trim()) return;
                      giveItemToPlayer(selectedPlayerObj.peerId, pGiveItemName.trim(), pGiveItemWeight);
                      addLog(`[DM → ${selectedPlayerObj.name}] Entregado: ${pGiveItemName.trim()} (${pGiveItemWeight} mo).`, 'sys-msg');
                      setPGiveItemName('');
                    }}
                  >
                    Dar
                  </button>
                </div>
                <div className="flex gap-4 align-center">
                  <select
                    className="dm-select"
                    style={{ width: '74px', minHeight: '28px', fontSize: '0.78rem' }}
                    value={pGiveCoinType}
                    onChange={(e) => setPGiveCoinType(e.target.value as 'mo' | 'mp' | 'me' | 'ml' | 'mc')}
                  >
                    <option value="mo">mo</option>
                    <option value="mp">mp</option>
                    <option value="me">me</option>
                    <option value="ml">ml</option>
                    <option value="mc">mc</option>
                  </select>
                  <input
                    type="number"
                    className="dm-input flex-1"
                    placeholder={`Monedas (${pGiveCoinType})`}
                    value={pGiveCoinsMo || ''}
                    onChange={(e) => setPGiveCoinsMo(parseInt(e.target.value, 10) || 0)}
                  />
                  <button
                    type="button"
                    className="btn-action"
                    onClick={() => {
                      if (pGiveCoinsMo <= 0) return;
                      giveCoinsToPlayer(selectedPlayerObj.peerId, pGiveCoinsMo, pGiveCoinType);
                      addLog(`[DM → ${selectedPlayerObj.name}] Entregadas ${pGiveCoinsMo} ${pGiveCoinType}.`, 'sys-msg');
                      setPGiveCoinsMo(0);
                    }}
                  >
                    Dar
                  </button>
                </div>
              </div>

              <div className="flex gap-4 mt-2 flex-wrap">
                <button
                  type="button"
                  className="btn-action flex-1"
                  style={{ justifyContent: 'center', background: '#0056b3' }}
                  onClick={() => {
                    const targetPeer = selectedPlayerObj.peerId;
                    const targetName = selectedPlayerObj.name;
                    setDialog({
                      title: `NOTA PRIVADA PARA ${targetName.toUpperCase()}`,
                      message: 'Escribe un susurro o información secreta que solo verá este jugador:',
                      mode: 'prompt',
                      placeholder: 'Ej. Notas un escalofrío tras la estatua...',
                      onConfirm: (val) => {
                        const msg = (val || '').trim();
                        if (!msg) return;
                        hostRef.current?.sendTo(targetPeer, {
                          type: 'DM_BROADCAST',
                          payload: { title: 'SUSURRO DEL ÁRBITRO', message: msg },
                        });
                        addLog(`[SUSURRO → ${targetName}] ${msg}`, 'sys-msg');
                      },
                    });
                  }}
                >
                  Nota Privada
                </button>
                <button
                  type="button"
                  className="btn-action flex-1"
                  style={{ justifyContent: 'center', background: '#4a148c' }}
                  onClick={() => {
                    hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'FORCE_SLEEP', payload: { turns: 1 } });
                    setPlayers((prev) => {
                      const cur = prev[selectedPlayerObj.peerId];
                      if (!cur) return prev;
                      return {
                        ...prev,
                        [selectedPlayerObj.peerId]: { ...cur, isAsleep: true, sleepTurnsLeft: 1 },
                      };
                    });
                    setCombatants((prev) =>
                      prev.map((c) => (c.peerId === selectedPlayerObj.peerId ? { ...c, isAsleep: true } : c))
                    );
                    addLog(`[DM → ${selectedPlayerObj.name}] Sueño inducido (1 turno).`, 'sys-msg');
                  }}
                >
                  Dormir (1T)
                </button>
                {selectedPlayerObj.hp <= 0 && (
                  <button
                    type="button"
                    className="btn-action flex-1"
                    style={{ justifyContent: 'center', background: '#1b5e20' }}
                    onClick={() => {
                      hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'PC_REVIVED', payload: { newHp: 1 } });
                      syncBotPlayerHp(selectedPlayerObj.peerId, 1);
                      setPlayers((prev) => {
                        const cur = prev[selectedPlayerObj.peerId];
                        if (!cur) return prev;
                        return {
                          ...prev,
                          [selectedPlayerObj.peerId]: {
                            ...cur,
                            hp: 1,
                            isAsleep: false,
                            sleepTurnsLeft: 0,
                            savedSnapshot: cur.savedSnapshot ? { ...cur.savedSnapshot, hp: 1 } : cur.savedSnapshot,
                          },
                        };
                      });
                      setCombatants((prev) =>
                        prev.map((c) =>
                          c.peerId === selectedPlayerObj.peerId
                            ? { ...c, hp: 1, isDead: false, isAtDeathsDoor: false, isStabilized: false, isAsleep: false }
                            : c
                        )
                      );
                      addLog(`[DM → ${selectedPlayerObj.name}] Revivido a 1 PG.`, 'sys-msg');
                    }}
                  >
                    Revivir (1 PG)
                  </button>
                )}
              </div>

              <div className="flex gap-4 mt-2 flex-wrap">
                <button
                  type="button"
                  className="btn-action flex-1"
                  style={{ justifyContent: 'center', background: '#164e29', color: '#fff' }}
                  onClick={() => quickLevelUpPlayer(selectedPlayerObj)}
                  title="Subir 1 nivel tirando dado de PG automáticamente"
                >
                  +1 Nivel
                </button>
                <button
                  type="button"
                  className="btn-action flex-1"
                  style={{ justifyContent: 'center', background: '#111', color: '#fff' }}
                  onClick={() => {
                    setEditingSheetPeerId(selectedPlayerObj.peerId);
                    setSelectedPlayerPeerId(null);
                  }}
                  title="Abrir la ficha real completa del personaje"
                >
                  Abrir Ficha Completa
                </button>
              </div>

              <div className="flex gap-4 mt-2">
                <button
                  type="button"
                  className="btn-action btn-danger flex-1"
                  style={{ justifyContent: 'center' }}
                  onClick={() => {
                    const kickedPeerId = selectedPlayerObj.peerId;
                    const kickedName = selectedPlayerObj.name;
                    hostRef.current?.sendTo(kickedPeerId, { type: 'KICK', payload: { reason: 'Expulsado por el Árbitro.' } });
                    setPlayers((prev) => {
                      const next = { ...prev };
                      delete next[kickedPeerId];
                      return next;
                    });
                    setPlayerDecls((prev) => {
                      if (!(kickedPeerId in prev)) return prev;
                      const next = { ...prev };
                      delete next[kickedPeerId];
                      return next;
                    });
                    setCombatants((prev) =>
                      prev.filter(
                        (c) =>
                          !c.isPc ||
                          (c.peerId !== kickedPeerId &&
                            c.id !== `pc_${kickedPeerId}` &&
                            (!kickedName || c.name !== kickedName))
                      )
                    );
                    setSelectedPlayerPeerId(null);
                  }}
                >
                  Expulsar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* La ficha completa desde el árbitro se abre con editingSheetPeerId usando PlayerView en modo árbitro */}

      {/* MODAL: FICHA DE SEGUIDOR / MERCENARIO (CONTROL DEL ÁRBITRO) */}
      {showAllyModal && (() => {
        const isRet = allyDraft.kind === 'retainer';
        const patronObj = connectedList.find((p) => p.peerId === allyDraft.patronPeerId) || null;
        const patronName = patronObj ? patronObj.name : 'Grupo';
        const patronStats = getPatronCharismaAndLevel(patronObj);
        const quota = patronObj
          ? countPatronAllies(patronObj.peerId, patronObj.name, combatants, editingAllyId)
          : { retainersCount: 0, mercenariesCount: 0 };
        const overRetainerCap = Boolean(isRet && patronObj && quota.retainersCount >= patronStats.maxRetainers);
        const clsOpts = getRetainerClassOptions(edition);
        const selectedClsOpt = clsOpts.find((o) => o.id === allyDraft.charClass) || clsOpts[0];
        const canCastClass = isRet && selectedClsOpt && selectedClsOpt.canCast !== 'none';
        const acDisplayVal = settings.acSystem === 'asc' ? allyDraft.acAsc : 19 - allyDraft.acAsc;
        const availablePregens = getAvailablePregensForAllies(connectedList, combatants);

        const handleKindSwitch = (nextKind: AllyRoleKind) => {
          setAllyFormError(null);
          if (nextKind === 'retainer') {
            const defCls: CharacterClassId | 'humano_normal' = 'guerrero';
            const defLvl = Math.min(1, patronStats.patronLevel);
            const st = getRetainerStatsForClassLevel(defCls, defLvl, edition);
            const opt = clsOpts.find((o) => o.id === defCls);
            setAllyDraft((prev) => {
              const keepLoaded = Boolean(editingAllyId || prev.sourcePregenId);
              return {
                ...prev,
                kind: 'retainer',
                archetypeId: keepLoaded ? prev.charClass || defCls : defCls,
                charClass: keepLoaded ? prev.charClass : defCls,
                level: keepLoaded ? prev.level : defLvl,
                name: keepLoaded ? prev.name : pickRandomNpcName('retainer', combatants.map((c) => c.name)),
                hp: keepLoaded ? prev.hp : st.avgHp,
                maxHp: keepLoaded ? prev.maxHp : st.avgHp,
                acAsc: keepLoaded ? prev.acAsc : opt?.defaultAcAsc || 15,
                ba: keepLoaded ? prev.ba : st.ba,
                attackText: keepLoaded ? prev.attackText : opt?.defaultAttack || 'Espada (1d8)',
                speedFeet: keepLoaded ? prev.speedFeet : opt?.defaultSpeedFt || 30,
                morale: patronObj ? patronStats.baseLoyalty : keepLoaded ? prev.morale : 7,
                wageDesc: '1/2 parte PX + parte de tesoro',
                saveM: keepLoaded ? prev.saveM : st.saves.m,
                saveV: keepLoaded ? prev.saveV : st.saves.v,
                saveP: keepLoaded ? prev.saveP : st.saves.p,
                saveA: keepLoaded ? prev.saveA : st.saves.a,
                saveH: keepLoaded ? prev.saveH : st.saves.h,
              };
            });
          } else {
            const preset = MERCENARY_PRESETS[0];
            setAllyDraft((prev) => {
              const keepLoaded = Boolean(editingAllyId || prev.sourcePregenId);
              return {
                ...prev,
                kind: 'mercenary',
                archetypeId: keepLoaded ? prev.archetypeId || prev.charClass || preset.id : preset.id,
                level: keepLoaded ? prev.level : 1,
                name: keepLoaded ? prev.name : pickRandomNpcName('mercenary', combatants.map((c) => c.name)),
                hp: keepLoaded ? prev.hp : preset.defaultHp,
                maxHp: keepLoaded ? prev.maxHp : preset.defaultHp,
                acAsc: keepLoaded ? prev.acAsc : preset.acAsc,
                ba: keepLoaded ? prev.ba : preset.ba,
                attackText: keepLoaded ? prev.attackText : preset.attackText,
                speedFeet: keepLoaded ? prev.speedFeet : preset.speedFeet,
                morale: keepLoaded ? prev.morale : preset.morale,
                wageDesc: keepLoaded && prev.wageDesc && !prev.wageDesc.includes('PX') ? prev.wageDesc : preset.wageDesc,
                saveM: keepLoaded ? prev.saveM : preset.saves.m,
                saveV: keepLoaded ? prev.saveV : preset.saves.v,
                saveP: keepLoaded ? prev.saveP : preset.saves.p,
                saveA: keepLoaded ? prev.saveA : preset.saves.a,
                saveH: keepLoaded ? prev.saveH : preset.saves.h,
                spells: keepLoaded ? prev.spells : [],
              };
            });
          }
        };

        const submitAllySheet = () => {
          setAllyFormError(null);
          if (isRet && patronObj && quota.retainersCount >= patronStats.maxRetainers) {
            setAllyFormError(
              `${patronObj.name} (CAR ${patronStats.car}) ya alcanzó su límite OSE de ${patronStats.maxRetainers} seguidor(es). Contrata un mercenario o sube su Carisma.`
            );
            return;
          }
          if (isRet && patronObj && allyDraft.charClass !== 'humano_normal' && allyDraft.level > patronStats.patronLevel) {
            setAllyFormError(
              `Según OSE, un seguidor no puede superar el nivel de su patrón (${patronObj.name} es Nv.${patronStats.patronLevel}).`
            );
            return;
          }

          const finalName = allyDraft.name.trim() || (isRet ? 'Seguidor' : 'Mercenario');
          const safeMaxHp = Math.max(1, Math.floor(Number(allyDraft.maxHp) || 1));
          const safeHp = Math.max(0, Math.min(safeMaxHp, Math.floor(Number(allyDraft.hp) || 0)));
          const safeBa = Math.floor(Number(allyDraft.ba) || 0);
          const safeSpeed = Math.max(10, Math.floor(Number(allyDraft.speedFeet) || 30));
          const safeMorale = Math.max(2, Math.min(12, Math.floor(Number(allyDraft.morale) || 7)));
          const attacks = parseAllyAttackText(allyDraft.attackText, safeBa);
          const tsStr = `M${allyDraft.saveM} V${allyDraft.saveV} P${allyDraft.saveP} A${allyDraft.saveA} H${allyDraft.saveH}`;
          const archetypeLabel = isRet
            ? selectedClsOpt?.label || 'Seguidor'
            : MERCENARY_PRESETS.find((p) => p.id === allyDraft.archetypeId)?.label || allyDraft.archetypeId || 'Mercenario';
          const levelVal = isRet ? (allyDraft.charClass === 'humano_normal' ? 0 : Math.max(1, allyDraft.level || 1)) : 1;

          const existingObj = editingAllyId ? combatantsRef.current.find((c) => c.id === editingAllyId) : null;
          const resolvedPortrait =
            allyDraft.portraitUrl ||
            existingObj?.portraitUrl ||
            resolveMonsterPortraitUrl(archetypeLabel, undefined, customMonsterTokens);
          const allyMeta: AllySheetMeta = {
            kind: allyDraft.kind,
            patronPeerId: patronObj ? patronObj.peerId : null,
            patronName,
            archetype: archetypeLabel,
            charClass: isRet ? allyDraft.charClass : undefined,
            level: levelVal,
            loyalty: safeMorale,
            wageDesc: allyDraft.wageDesc.trim() || (isRet ? '1/2 parte PX' : '2 mo/mes'),
            xpShare: isRet ? 'half' : 'none',
            xpEarned: existingObj?.allyMeta?.xpEarned || 0,
            sourcePregenId: allyDraft.sourcePregenId || existingObj?.allyMeta?.sourcePregenId || undefined,
            saves: {
              m: allyDraft.saveM,
              v: allyDraft.saveV,
              p: allyDraft.saveP,
              a: allyDraft.saveA,
              h: allyDraft.saveH,
            },
            notes: allyDraft.notes.trim() || undefined,
          };

          if (editingAllyId && existingObj) {
            setCombatants((prev) =>
              prev.map((c) =>
                c.id !== editingAllyId
                  ? c
                  : {
                      ...c,
                      name: finalName,
                      isNpcAlly: true,
                      isRetainer: isRet,
                      hp: safeHp,
                      maxHp: safeMaxHp,
                      isDead: safeHp <= 0,
                      ac: allyDraft.acAsc,
                      baseAc: allyDraft.acAsc,
                      thac0Bonus: safeBa,
                      morale: safeMorale,
                      attacks,
                      selectedAttackIdx: 0,
                      spells: [...allyDraft.spells],
                      speedFeet: safeSpeed,
                      explorationSpeedFeet: safeSpeed * 3,
                      movementTotal: safeSpeed,
                      movementRemaining: Math.min(c.movementRemaining, safeSpeed),
                      portraitUrl: resolvedPortrait,
                      fullStats: {
                        ts: tsStr,
                        gac0: `${19 - safeBa} [${OSE.fS(safeBa)}]`,
                      },
                      allyMeta,
                    }
              )
            );
            addLog(`[FICHA ACTUALIZADA] ${finalName} (${archetypeLabel} · Patrón: ${patronName}).`, 'sys-msg');
            setShowAllyModal(false);
            setEditingAllyId(null);
            return;
          }

          const patronTok = patronObj
            ? combatantsRef.current.find((c) => c.isPc && c.peerId === patronObj.peerId)
            : combatantsRef.current.find((c) => c.isPc);
          const spawnRef = patronTok ? { x: patronTok.x, y: patronTok.y } : gridCal.partySpawn;
          const pos = findSpawnCellNear(combatantsRef.current, spawnRef, gridCal, 1);

          const newAlly: Combatant = {
            id: `ally_${allyDraft.kind}_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
            peerId: null,
            name: finalName,
            isPc: false,
            isNpcAlly: true,
            isRetainer: isRet,
            isRevealed: true,
            hp: safeHp,
            maxHp: safeMaxHp,
            ac: allyDraft.acAsc,
            thac0Bonus: safeBa,
            morale: safeMorale,
            attacks,
            selectedAttackIdx: 0,
            spells: [...allyDraft.spells],
            speedFeet: safeSpeed,
            explorationSpeedFeet: safeSpeed * 3,
            movementTotal: safeSpeed,
            movementRemaining: safeSpeed,
            movementSpentThisRound: 0,
            x: pos.x,
            y: pos.y,
            gridSize: 1,
            roundStartX: pos.x,
            roundStartY: pos.y,
            zone: 0,
            dist: 'Grupo',
            hasActed: false,
            movedThisTurn: false,
            movementRevealed: true,
            damageTakenThisRound: 0,
            saveFailedThisRound: false,
            plannedAction: null,
            isLeader: false,
            isFleeing: false,
            isDead: safeHp <= 0,
            isAsleep: false,
            isParalyzed: false,
            isPetrified: false,
            coverLevel: 'none',
            shieldBonus: 0,
            baseAc: allyDraft.acAsc,
            baseShieldBonus: 0,
            autoRetreatBonus: false,
            lootItems: [],
            portraitUrl: resolvedPortrait,
            fullStats: {
              ts: tsStr,
              gac0: `${19 - safeBa} [${OSE.fS(safeBa)}]`,
            },
            allyMeta,
          };

          combatantsRef.current = [...combatantsRef.current, newAlly];
          setCombatants((prev) => [...prev, newAlly]);
          addLog(
            `[${isRet ? 'SEGUIDOR CONTRATADO' : 'MERCENARIO CONTRATADO'}] ${finalName} (${archetypeLabel}${isRet ? ` Nv.${levelVal}` : ''}) a las órdenes de ${patronName} · PG ${safeHp}/${safeMaxHp}, CA ${settings.acSystem === 'asc' ? allyDraft.acAsc : 19 - allyDraft.acAsc}, ${isRet ? 'Lealtad' : 'Moral'} ${safeMorale}.`,
            'sys-msg'
          );
          setShowAllyModal(false);
          setEditingAllyId(null);
        };

        const currentRetStats = getRetainerStatsForClassLevel(allyDraft.charClass, allyDraft.level, edition);
        const currentMercPreset = MERCENARY_PRESETS.find((p) => p.id === allyDraft.archetypeId);

        return (
          <div className="modal-overlay" style={{ zIndex: 100022 }} onClick={(e) => e.target === e.currentTarget && setShowAllyModal(false)}>
            <div className="modal-content" style={{ maxWidth: '480px' }}>
              <div className="modal-header" style={{ background: isRet ? '#1d4ed8' : '#0f766e' }}>
                <h3 style={{ color: 'white', margin: 0 }}>
                  {editingAllyId ? 'EDITAR FICHA' : 'NUEVA FICHA'}: {isRet ? 'SEGUIDOR' : 'MERCENARIO'}
                </h3>
                <button type="button" className="btn-delete" onClick={() => setShowAllyModal(false)}>
                  ✕
                </button>
              </div>
              <div className="modal-body" style={{ padding: '14px', gap: '8px', maxHeight: '82vh', overflowY: 'auto' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <button
                    type="button"
                    className="clickable"
                    onClick={() => handleKindSwitch('retainer')}
                    style={{
                      padding: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      border: isRet ? '2px solid #1d4ed8' : '1px solid #cbd5e1',
                      background: isRet ? '#eff6ff' : '#fff',
                      color: isRet ? '#1e3a8a' : '#475569',
                    }}
                  >
                    Seguidor (límite CAR · 1/2 PX)
                  </button>
                  <button
                    type="button"
                    className="clickable"
                    onClick={() => handleKindSwitch('mercenary')}
                    style={{
                      padding: '6px',
                      fontSize: '0.78rem',
                      fontWeight: 800,
                      border: !isRet ? '2px solid #0f766e' : '1px solid #cbd5e1',
                      background: !isRet ? '#f0fdfa' : '#fff',
                      color: !isRet ? '#115e59' : '#475569',
                    }}
                  >
                    Mercenario (sin límite CAR · 0 PX)
                  </button>
                </div>

                {/* IMPORTAR O CARGAR DESDE PREGENERADO LIBRE / JSON / MÓDULO ACTIVO */}
                <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div className="flex justify-between align-center gap-4 flex-wrap">
                    <span className="bold" style={{ fontSize: '0.72rem', color: '#0f172a' }}>
                      IMPORTAR O USAR PREGENERADO LIBRE:
                    </span>
                    {allyDraft.portraitUrl && (
                      <div className="flex align-center gap-4">
                        <img
                          src={allyDraft.portraitUrl}
                          alt={allyDraft.name || 'Retrato'}
                          style={{ width: '24px', height: '24px', borderRadius: '50%', objectFit: 'cover', border: '1px solid #94a3b8' }}
                        />
                        <button
                          type="button"
                          className="spell-link-btn"
                          style={{ fontSize: '0.64rem', padding: '1px 5px' }}
                          onClick={() => setAllyDraft((p) => ({ ...p, portraitUrl: '', sourcePregenId: '' }))}
                        >
                          Quitar retrato
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex gap-4 align-center">
                    <select
                      className="dm-select flex-1"
                      style={{ fontSize: '0.74rem' }}
                      value={allyDraft.sourcePregenId || ''}
                      onChange={(e) => {
                        const pid = e.target.value;
                        if (!pid) return;
                        const entry = availablePregens.find((p) => p.id === pid);
                        if (!entry) return;
                        const cand = pregenEntryToAllyCandidate(entry, allyDraft.kind, edition);
                        applyAllyCandidateToDraft(cand, allyDraft.kind);
                        setAllyImportCandidates([]);
                        setAllyImportNotice(`Pregenerado libre cargado como ${isRet ? 'seguidor' : 'mercenario'}: ${entry.name} (${entry.classLabel}).`);
                      }}
                    >
                      <option value="">
                        {availablePregens.length > 0
                          ? `— Pregenerados no usados por el grupo (${availablePregens.length}) —`
                          : '— Todos los pregenerados ya están en uso por el grupo —'}
                      </option>
                      {availablePregens.map((pg) => (
                        <option key={pg.id} value={pg.id}>
                          {pg.name} · {pg.classLabel} Nv.{pg.level} (PG {pg.stats.hp}, CA {settings.acSystem === 'asc' ? pg.stats.acAsc : pg.stats.acDesc})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="flex gap-4 flex-wrap">
                    <button
                      type="button"
                      className="combat-row-btn"
                      onClick={() => allyJsonInputRef.current?.click()}
                    >
                      Archivo JSON
                    </button>
                    {parsedModule && (
                      <button
                        type="button"
                        className="combat-row-btn"
                        style={{ background: '#e0e7ff', borderColor: '#6366f1', color: '#1e1b4b' }}
                        onClick={() => {
                          const usedIds = getUsedPregenIds(connectedList, combatants);
                          const list = extractAlliesFromParsedModule(parsedModule, allyDraft.kind, edition, usedIds);
                          if (list.length === 0) {
                            setAllyImportCandidates([]);
                            setAllyImportNotice(`No se detectaron PNJ o fichas en "${parsedModule.title}".`);
                          } else {
                            setAllyImportCandidates(list);
                            setAllyImportNotice(`${list.length} PNJ/criaturas del módulo "${parsedModule.title}":`);
                          }
                        }}
                      >
                        Del módulo activo ({parsedModule.title.slice(0, 18)})
                      </button>
                    )}
                  </div>

                  {allyImportNotice && (
                    <div style={{ fontSize: '0.7rem', color: '#1e3a8a', fontWeight: 600 }}>
                      {allyImportNotice}
                    </div>
                  )}

                  {allyImportCandidates.length > 0 && (
                    <div
                      className="flex-col gap-2"
                      style={{ maxHeight: '130px', overflowY: 'auto', border: '1px solid #cbd5e1', background: '#fff', padding: '4px' }}
                    >
                      <div className="flex justify-between align-center" style={{ fontSize: '0.68rem', color: '#475569', padding: '0 2px' }}>
                        <span>Selecciona ficha para rellenar el formulario:</span>
                        <button
                          type="button"
                          className="spell-link-btn"
                          style={{ fontSize: '0.62rem', padding: '1px 5px' }}
                          onClick={() => setAllyImportCandidates([])}
                        >
                          Cerrar lista
                        </button>
                      </div>
                      {allyImportCandidates.map((cand) => (
                        <div
                          key={cand.id}
                          className="flex justify-between align-center gap-4"
                          style={{ padding: '4px 6px', borderBottom: '1px solid #e2e8f0', fontSize: '0.72rem' }}
                        >
                          <div className="flex align-center gap-4" style={{ minWidth: 0, flex: 1 }}>
                            {cand.portraitUrl && (
                              <img
                                src={cand.portraitUrl}
                                alt={cand.name}
                                style={{ width: '22px', height: '22px', borderRadius: '50%', objectFit: 'cover', flexShrink: 0 }}
                              />
                            )}
                            <div style={{ minWidth: 0 }}>
                              <div className="bold" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {cand.name}{' '}
                                <span style={{ fontWeight: 400, color: '#475569' }}>
                                  ({cand.kind === 'retainer' ? 'Seguidor' : 'Mercenario'} · PG {cand.hp}/{cand.maxHp} · CA {settings.acSystem === 'asc' ? cand.acAsc : 19 - cand.acAsc})
                                </span>
                              </div>
                              <div style={{ fontSize: '0.65rem', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                                {cand.sourceLabel} · {cand.attackText}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="spell-link-btn shrink-0"
                            style={{ background: '#1d4ed8', color: '#fff' }}
                            onClick={() => {
                              applyAllyCandidateToDraft(cand);
                              setAllyImportNotice(`Cargado: ${cand.name} (${cand.sourceLabel}).`);
                              setAllyImportCandidates([]);
                            }}
                          >
                            Cargar
                          </button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div>
                  <label className="bold" style={{ fontSize: '0.74rem' }}>A LAS ÓRDENES DE (PATRÓN):</label>
                  <select
                    className="dm-select"
                    value={allyDraft.patronPeerId}
                    onChange={(e) => {
                      const nextPid = e.target.value;
                      const nextP = connectedList.find((p) => p.peerId === nextPid) || null;
                      const st = getPatronCharismaAndLevel(nextP);
                      setAllyDraft((prev) => ({
                        ...prev,
                        patronPeerId: nextPid,
                        morale: prev.kind === 'retainer' && nextP ? st.baseLoyalty : prev.morale,
                        level:
                          prev.kind === 'retainer' && nextP && prev.charClass !== 'humano_normal'
                            ? Math.min(prev.level, st.patronLevel)
                            : prev.level,
                      }));
                      setAllyFormError(null);
                    }}
                  >
                    {connectedList.map((p) => {
                      const pst = getPatronCharismaAndLevel(p);
                      const q = countPatronAllies(p.peerId, p.name, combatants, editingAllyId);
                      return (
                        <option key={p.peerId} value={p.peerId}>
                          {p.name} (Nv.{p.level} · CAR {pst.car} · Seg. {q.retainersCount}/{pst.maxRetainers})
                        </option>
                      );
                    })}
                    <option value="__party__">Grupo / Sin patrón específico</option>
                  </select>
                  <div
                    style={{
                      fontSize: '0.7rem',
                      marginTop: '3px',
                      color: overRetainerCap ? '#b91c1c' : '#475569',
                      fontWeight: overRetainerCap ? 700 : 400,
                    }}
                  >
                    {isRet
                      ? patronObj
                        ? `Regla OSE (CAR ${patronStats.car}): Máx. ${patronStats.maxRetainers} seguidores (usados ${quota.retainersCount}/${patronStats.maxRetainers}) · Lealtad base ${patronStats.baseLoyalty} · Nivel máx. ${patronStats.patronLevel}.`
                        : 'Sin patrón conectado: se aplican valores estándar (Lealtad 7).'
                      : 'Regla OSE: Los mercenarios no consumen el cupo de Carisma ni reciben experiencia; cobran paga mensual.'}
                  </div>
                </div>

                {isRet ? (
                  <div className="flex gap-6">
                    <div className="flex-col" style={{ flex: 2 }}>
                      <label className="bold" style={{ fontSize: '0.74rem' }}>CLASE DE SEGUIDOR:</label>
                      <select
                        className="dm-select"
                        value={allyDraft.charClass}
                        onChange={(e) => {
                          const nextCls = e.target.value as CharacterClassId | 'humano_normal';
                          const nextLvl = nextCls === 'humano_normal' ? 0 : Math.max(1, Math.min(allyDraft.level || 1, patronStats.patronLevel));
                          const st = getRetainerStatsForClassLevel(nextCls, nextLvl, edition);
                          const opt = clsOpts.find((o) => o.id === nextCls);
                          setAllyDraft((prev) => ({
                            ...prev,
                            archetypeId: nextCls,
                            charClass: nextCls,
                            level: nextLvl,
                            ba: st.ba,
                            saveM: st.saves.m,
                            saveV: st.saves.v,
                            saveP: st.saves.p,
                            saveA: st.saves.a,
                            saveH: st.saves.h,
                            acAsc: opt?.defaultAcAsc ?? prev.acAsc,
                            attackText: opt?.defaultAttack ?? prev.attackText,
                            speedFeet: opt?.defaultSpeedFt ?? prev.speedFeet,
                            hp: editingAllyId ? prev.hp : st.avgHp,
                            maxHp: editingAllyId ? prev.maxHp : st.avgHp,
                            spells: opt?.canCast === 'none' ? [] : prev.spells,
                          }));
                        }}
                      >
                        {clsOpts.map((opt) => (
                          <option key={opt.id} value={opt.id}>
                            {opt.label} (d{opt.hd})
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex-col" style={{ width: '90px' }}>
                      <label className="bold" style={{ fontSize: '0.74rem' }}>NIVEL:</label>
                      <input
                        type="number"
                        className="dm-input text-center"
                        disabled={allyDraft.charClass === 'humano_normal'}
                        min={allyDraft.charClass === 'humano_normal' ? 0 : 1}
                        max={patronObj ? patronStats.patronLevel : 14}
                        value={allyDraft.charClass === 'humano_normal' ? 0 : allyDraft.level}
                        onChange={(e) => {
                          const lvl = Math.max(1, Math.min(patronObj ? patronStats.patronLevel : 14, parseInt(e.target.value, 10) || 1));
                          const st = getRetainerStatsForClassLevel(allyDraft.charClass, lvl, edition);
                          setAllyDraft((prev) => ({
                            ...prev,
                            level: lvl,
                            ba: st.ba,
                            saveM: st.saves.m,
                            saveV: st.saves.v,
                            saveP: st.saves.p,
                            saveA: st.saves.a,
                            saveH: st.saves.h,
                            hp: editingAllyId ? prev.hp : st.avgHp,
                            maxHp: editingAllyId ? prev.maxHp : st.avgHp,
                          }));
                        }}
                      />
                    </div>
                  </div>
                ) : (
                  <div>
                    <label className="bold" style={{ fontSize: '0.74rem' }}>TIPO DE TROPA MERCENARIA (OSE):</label>
                    <select
                      className="dm-select"
                      value={allyDraft.archetypeId}
                      onChange={(e) => {
                        const preset = MERCENARY_PRESETS.find((p) => p.id === e.target.value);
                        if (!preset) return;
                        setAllyDraft((prev) => ({
                          ...prev,
                          archetypeId: preset.id,
                          acAsc: preset.acAsc,
                          ba: preset.ba,
                          attackText: preset.attackText,
                          speedFeet: preset.speedFeet,
                          morale: preset.morale,
                          wageDesc: preset.wageDesc,
                          saveM: preset.saves.m,
                          saveV: preset.saves.v,
                          saveP: preset.saves.p,
                          saveA: preset.saves.a,
                          saveH: preset.saves.h,
                          hp: editingAllyId ? prev.hp : preset.defaultHp,
                          maxHp: editingAllyId ? prev.maxHp : preset.defaultHp,
                        }));
                      }}
                    >
                      {MERCENARY_PRESETS.map((pr) => (
                        <option key={pr.id} value={pr.id}>
                          {pr.label} · {pr.wageDesc} · CA {settings.acSystem === 'asc' ? pr.acAsc : 19 - pr.acAsc}
                        </option>
                      ))}
                    </select>
                    {currentMercPreset && (
                      <div style={{ fontSize: '0.68rem', color: '#475569', marginTop: '2px' }}>{currentMercPreset.summary}</div>
                    )}
                  </div>
                )}

                <div className="flex gap-4 align-end">
                  <div className="flex-col flex-1">
                    <label className="bold" style={{ fontSize: '0.74rem' }}>NOMBRE:</label>
                    <input
                      type="text"
                      className="dm-input"
                      value={allyDraft.name}
                      onChange={(e) => setAllyDraft((p) => ({ ...p, name: e.target.value }))}
                      placeholder={isRet ? 'Ej. Garrick' : 'Ej. Piquero de guardia'}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-action clickable btn-small whitespace-nowrap shrink-0"
                    style={{ height: '32px', background: '#475569', color: '#fff' }}
                    onClick={() =>
                      setAllyDraft((p) => ({
                        ...p,
                        name: pickRandomNpcName(p.kind, combatants.map((c) => c.name)),
                      }))
                    }
                  >
                    Aleatorio
                  </button>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr auto 1fr', gap: '6px', alignItems: 'end' }}>
                  <div className="flex-col">
                    <label className="bold" style={{ fontSize: '0.72rem' }}>PG ACTUAL:</label>
                    <input
                      type="number"
                      className="dm-input text-center"
                      min={0}
                      max={999}
                      value={allyDraft.hp}
                      onChange={(e) => setAllyDraft((p) => ({ ...p, hp: parseInt(e.target.value, 10) || 0 }))}
                    />
                  </div>
                  <div className="flex-col">
                    <label className="bold" style={{ fontSize: '0.72rem' }}>PG MÁX:</label>
                    <input
                      type="number"
                      className="dm-input text-center"
                      min={1}
                      max={999}
                      value={allyDraft.maxHp}
                      onChange={(e) => {
                        const nextMax = Math.max(1, parseInt(e.target.value, 10) || 1);
                        setAllyDraft((p) => ({ ...p, maxHp: nextMax, hp: editingAllyId ? Math.min(p.hp, nextMax) : nextMax }));
                      }}
                    />
                  </div>
                  <button
                    type="button"
                    className="btn-action clickable btn-small whitespace-nowrap shrink-0"
                    style={{ height: '32px', background: '#1e293b', color: '#fff' }}
                    title={`Tirar ${isRet ? currentRetStats.hpFormula : currentMercPreset?.hpFormula || '1d8'}`}
                    onClick={() => {
                      const f = isRet ? currentRetStats.hpFormula : currentMercPreset?.hpFormula || '1d8';
                      const r = rollDiceString(f);
                      setAllyDraft((p) => ({ ...p, hp: r.total, maxHp: r.total }));
                    }}
                  >
                    Tirar {isRet ? currentRetStats.hpFormula : currentMercPreset?.hpFormula || '1d8'}
                  </button>
                  <div className="flex-col">
                    <label className="bold" style={{ fontSize: '0.72rem' }}>
                      {settings.acSystem === 'asc' ? `CA ASC (Desc ${19 - allyDraft.acAsc}):` : `CA DESC (Asc ${allyDraft.acAsc}):`}
                    </label>
                    <input
                      type="number"
                      className="dm-input text-center"
                      value={acDisplayVal}
                      onChange={(e) => {
                        const raw = parseInt(e.target.value, 10);
                        if (isNaN(raw)) return;
                        setAllyDraft((p) => ({ ...p, acAsc: settings.acSystem === 'asc' ? raw : 19 - raw }));
                      }}
                    />
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '6px' }}>
                  <div className="flex-col">
                    <label className="bold" style={{ fontSize: '0.7rem' }}>BA (GAC0 {19 - allyDraft.ba}):</label>
                    <input
                      type="number"
                      className="dm-input text-center"
                      value={allyDraft.ba}
                      onChange={(e) => setAllyDraft((p) => ({ ...p, ba: parseInt(e.target.value, 10) || 0 }))}
                    />
                  </div>
                  <div className="flex-col">
                    <label className="bold" style={{ fontSize: '0.7rem' }}>MV (pies):</label>
                    <input
                      type="number"
                      className="dm-input text-center"
                      min={10}
                      step={10}
                      value={allyDraft.speedFeet}
                      onChange={(e) => setAllyDraft((p) => ({ ...p, speedFeet: parseInt(e.target.value, 10) || 30 }))}
                    />
                  </div>
                  <div className="flex-col">
                    <label className="bold" style={{ fontSize: '0.7rem' }}>{isRet ? 'LEALTAD:' : 'MORAL:'}</label>
                    <input
                      type="number"
                      className="dm-input text-center"
                      min={2}
                      max={12}
                      value={allyDraft.morale}
                      onChange={(e) => setAllyDraft((p) => ({ ...p, morale: parseInt(e.target.value, 10) || 7 }))}
                    />
                  </div>
                  <div className="flex-col">
                    <label className="bold" style={{ fontSize: '0.7rem' }}>PAGA / PARTE:</label>
                    <input
                      type="text"
                      className="dm-input"
                      value={allyDraft.wageDesc}
                      onChange={(e) => setAllyDraft((p) => ({ ...p, wageDesc: e.target.value }))}
                    />
                  </div>
                </div>

                <div>
                  <label className="bold" style={{ fontSize: '0.74rem' }}>ATAQUE(S) (ej. "Espada (1d8), Arco corto (1d6)"):</label>
                  <input
                    type="text"
                    className="dm-input"
                    value={allyDraft.attackText}
                    onChange={(e) => setAllyDraft((p) => ({ ...p, attackText: e.target.value }))}
                  />
                </div>

                <div>
                  <label className="bold" style={{ fontSize: '0.72rem' }}>TIRADAS DE SALVACIÓN (M / V / P / A / H):</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px', marginTop: '3px' }}>
                    {(
                      [
                        ['saveM', 'M'],
                        ['saveV', 'V'],
                        ['saveP', 'P'],
                        ['saveA', 'A'],
                        ['saveH', 'H'],
                      ] as const
                    ).map(([k, lbl]) => (
                      <div key={k} className="flex-col">
                        <label style={{ fontSize: '0.65rem' }}>{lbl}</label>
                        <input
                          type="number"
                          className="dm-input text-center"
                          value={allyDraft[k]}
                          onChange={(e) => setAllyDraft((p) => ({ ...p, [k]: parseInt(e.target.value, 10) || 12 }))}
                        />
                      </div>
                    ))}
                  </div>
                </div>

                {(canCastClass || allyDraft.spells.length > 0) && (
                  <div className="flex-col gap-4" style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: '8px' }}>
                    <label className="bold" style={{ fontSize: '0.74rem' }}>
                      CONJUROS DEL SEGUIDOR ({allyDraft.spells.length}):
                    </label>
                    {allyDraft.spells.length > 0 && (
                      <div className="flex gap-4 flex-wrap">
                        {allyDraft.spells.map((spName) => (
                          <span
                            key={spName}
                            className="trait-badge flex align-center gap-4"
                            style={{ margin: 0, padding: '2px 6px', fontSize: '0.68rem', background: '#1d4ed8', color: '#fff' }}
                          >
                            {spName}
                            <button
                              type="button"
                              className="clickable"
                              style={{ background: 'transparent', border: 0, color: '#fff', fontWeight: 'bold', padding: 0, lineHeight: 1 }}
                              onClick={() => setAllyDraft((p) => ({ ...p, spells: p.spells.filter((x) => x !== spName) }))}
                            >
                              ✕
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                    <div className="flex gap-4">
                      <select
                        className="dm-select flex-1"
                        value={monsterSpellSchool}
                        onChange={(e) => setMonsterSpellSchool(e.target.value as 'mago' | 'clerigo' | 'druida' | 'ilusionista')}
                      >
                        <option value="mago">Mago / Elfo</option>
                        <option value="clerigo">Clérigo</option>
                        {edition === '2026' && <option value="druida">Druida</option>}
                        {edition === '2026' && <option value="ilusionista">Ilusionista</option>}
                      </select>
                      <select
                        className="dm-select"
                        style={{ width: '90px' }}
                        value={monsterSpellLevel}
                        onChange={(e) => setMonsterSpellLevel(parseInt(e.target.value, 10) || 1)}
                      >
                        {[1, 2, 3, 4, 5].map((lvl) => (
                          <option key={lvl} value={lvl}>
                            Nv.{lvl}
                          </option>
                        ))}
                      </select>
                    </div>
                    <div className="flex-col gap-2" style={{ maxHeight: '110px', overflowY: 'auto' }}>
                      {((getSpellsDb(edition)[monsterSpellSchool]?.[monsterSpellLevel] as SpellDefinition[] | undefined) || []).map((sp) => {
                        const already = allyDraft.spells.includes(sp.n);
                        return (
                          <div key={sp.n} className="modal-spell-item" style={{ padding: '3px 6px', fontSize: '0.74rem', gap: '6px' }}>
                            <span className="flex-1 clickable" onClick={() => setSpellInfoModal(sp)}>
                              {sp.n}
                            </span>
                            <button
                              type="button"
                              className="spell-link-btn"
                              disabled={already}
                              style={already ? { opacity: 0.55, cursor: 'default', background: '#475569' } : { background: '#1d4ed8' }}
                              onClick={() => {
                                if (already) return;
                                setAllyDraft((p) => ({ ...p, spells: [...p.spells, sp.n] }));
                              }}
                            >
                              {already ? 'Añadido' : '+ Añadir'}
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div>
                  <label className="bold" style={{ fontSize: '0.72rem' }}>NOTAS / EQUIPO BREVE (opcional):</label>
                  <input
                    type="text"
                    className="dm-input"
                    value={allyDraft.notes}
                    onChange={(e) => setAllyDraft((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Ej. Antorcha, escudo, contrato por 1 mes..."
                  />
                </div>

                {allyFormError && (
                  <div style={{ padding: '6px 8px', background: '#fef2f2', border: '1px solid #b91c1c', color: '#991b1b', fontSize: '0.76rem', fontWeight: 700 }}>
                    {allyFormError}
                  </div>
                )}

                <button
                  type="button"
                  className="btn-action clickable"
                  style={{
                    width: '100%',
                    justifyContent: 'center',
                    padding: '9px',
                    marginTop: '4px',
                    background: isRet ? '#1d4ed8' : '#0f766e',
                    color: '#fff',
                  }}
                  onClick={submitAllySheet}
                >
                  {editingAllyId ? 'GUARDAR CAMBIOS EN FICHA' : `CONTRATAR Y COLOCAR EN EL MAPA`}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: CREADOR DE CRIATURA PERSONALIZADA */}
      {showCustomMonsterModal && (
        <div className="modal-overlay" style={{ zIndex: 100020 }} onClick={(e) => e.target === e.currentTarget && setShowCustomMonsterModal(false)}>
          <div className="modal-content" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>CRIATURA PERSONALIZADA</h3>
              <button type="button" className="btn-delete" onClick={() => setShowCustomMonsterModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px' }}>
              <label className="bold" style={{ fontSize: '0.75rem' }}>NOMBRE:</label>
              <input type="text" className="dm-input" value={customMon.name} onChange={(e) => setCustomMon((p) => ({ ...p, name: e.target.value }))} placeholder="Ej. Bandido, Cultista..." />

              <div className="flex gap-6">
                <div className="flex-col flex-1">
                  <label className="bold" style={{ fontSize: '0.75rem' }}>PG (o fórmula):</label>
                  <input type="text" className="dm-input" value={customMon.hp} onChange={(e) => setCustomMon((p) => ({ ...p, hp: e.target.value }))} />
                </div>
                <div className="flex-col flex-1">
                  <label className="bold" style={{ fontSize: '0.75rem' }}>CA (desc [asc]):</label>
                  <input type="text" className="dm-input" value={customMon.ac} onChange={(e) => setCustomMon((p) => ({ ...p, ac: e.target.value }))} />
                </div>
              </div>

              <label className="bold" style={{ fontSize: '0.75rem' }}>ATAQUE(S) (ej. "2 × garra (1d4), 1 × mordisco (1d6)"):</label>
              <input type="text" className="dm-input" value={customMon.attack} onChange={(e) => setCustomMon((p) => ({ ...p, attack: e.target.value }))} />

              <div className="flex gap-6">
                <div className="flex-col flex-1">
                  <label className="bold" style={{ fontSize: '0.75rem' }}>MORAL:</label>
                  <input type="number" className="dm-input" value={customMon.morale} min={2} max={12} onChange={(e) => setCustomMon((p) => ({ ...p, morale: parseInt(e.target.value, 10) || 7 }))} />
                </div>
                <div className="flex-col flex-1">
                  <label className="bold" style={{ fontSize: '0.75rem' }}>MOVIMIENTO (pies):</label>
                  <input type="number" className="dm-input" value={customMon.move} min={0} onChange={(e) => setCustomMon((p) => ({ ...p, move: parseInt(e.target.value, 10) || 40 }))} />
                </div>
                <div className="flex-col flex-1">
                  <label className="bold" style={{ fontSize: '0.75rem' }}>TAMAÑO (casillas):</label>
                  <select className="dm-input" value={customMon.gridSize} onChange={(e) => setCustomMon((p) => ({ ...p, gridSize: parseInt(e.target.value, 10) || 1 }))}>
                    <option value={1}>1×1 (Estándar)</option>
                    <option value={2}>2×2 (Grande)</option>
                    <option value={3}>3×3 (Enorme)</option>
                    <option value={4}>4×4 (Colosal)</option>
                  </select>
                </div>
              </div>

              <label className="bold" style={{ fontSize: '0.75rem' }}>TIRADAS DE SALVACIÓN:</label>
              <div className="flex gap-6 align-end">
                <input
                  type="text"
                  className="dm-input flex-1"
                  value={customMon.shortcut}
                  onChange={(e) => setCustomMon((p) => ({ ...p, shortcut: e.target.value }))}
                  placeholder="Ej. G1, L2, C5, M3..."
                />
                <button type="button" className="btn-action clickable btn-small" style={{ fontSize: '0.72rem', padding: '8px 10px' }} onClick={applySaveShortcut}>
                  Rellenar ▸
                </button>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px' }}>
                {(
                  [
                    ['saveM', 'M'],
                    ['saveV', 'V'],
                    ['saveP', 'P'],
                    ['saveA', 'A'],
                    ['saveH', 'H'],
                  ] as const
                ).map(([k, lbl]) => (
                  <div key={k} className="flex-col">
                    <label style={{ fontSize: '0.65rem' }}>{lbl}</label>
                    <input
                      type="number"
                      className="dm-input text-center"
                      value={customMon[k]}
                      onChange={(e) => setCustomMon((p) => ({ ...p, [k]: parseInt(e.target.value, 10) || 12 }))}
                    />
                  </div>
                ))}
              </div>

              <label className="bold" style={{ fontSize: '0.75rem' }}>BOTÍN INICIAL (opcional, separado por comas):</label>
              <input type="text" className="dm-input" value={customMon.loot} onChange={(e) => setCustomMon((p) => ({ ...p, loot: e.target.value }))} placeholder="Ej. 15 mo, Daga +1" />

              <div className="flex-col gap-4" style={{ background: '#f8fafc', border: '1px solid #cbd5e1', padding: '8px', marginTop: '4px' }}>
                <label className="bold" style={{ fontSize: '0.75rem' }}>
                  CONJUROS DEL ENEMIGO ({customMon.spells.length}) — opcional:
                </label>
                {customMon.spells.length > 0 && (
                  <div className="flex gap-4 flex-wrap">
                    {customMon.spells.map((spName) => (
                      <span
                        key={spName}
                        className="trait-badge flex align-center gap-4"
                        style={{ margin: 0, padding: '2px 6px', fontSize: '0.68rem', background: '#0369a1', color: '#fff' }}
                      >
                        {spName}
                        <button
                          type="button"
                          className="clickable"
                          style={{ background: 'transparent', border: 0, color: '#fff', fontWeight: 'bold', padding: 0, lineHeight: 1 }}
                          title="Quitar conjuro"
                          onClick={() => setCustomMon((p) => ({ ...p, spells: p.spells.filter((x) => x !== spName) }))}
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
                <div className="flex gap-4">
                  <select
                    className="dm-select flex-1"
                    value={monsterSpellSchool}
                    onChange={(e) => {
                      const nextSch = e.target.value as 'mago' | 'clerigo' | 'druida' | 'ilusionista';
                      setMonsterSpellSchool(nextSch);
                      if ((nextSch === 'clerigo' || nextSch === 'druida') && monsterSpellLevel > 5) setMonsterSpellLevel(5);
                    }}
                  >
                    <option value="mago">Mago / Elfo</option>
                    <option value="clerigo">Clérigo</option>
                    {edition === '2026' && <option value="druida">Druida</option>}
                    {edition === '2026' && <option value="ilusionista">Ilusionista</option>}
                  </select>
                  <select
                    className="dm-select"
                    style={{ width: '90px' }}
                    value={monsterSpellLevel}
                    onChange={(e) => setMonsterSpellLevel(parseInt(e.target.value, 10) || 1)}
                  >
                    {(monsterSpellSchool === 'mago' || monsterSpellSchool === 'ilusionista' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]).map((lvl) => (
                      <option key={lvl} value={lvl}>
                        Nv.{lvl}
                      </option>
                    ))}
                  </select>
                </div>
                <input
                  type="text"
                  className="dm-input"
                  placeholder="Buscar conjuro para añadir..."
                  value={monsterSpellSearch}
                  onChange={(e) => setMonsterSpellSearch(e.target.value)}
                />
                <div className="flex-col gap-2" style={{ maxHeight: '130px', overflowY: 'auto' }}>
                  {((getSpellsDb(edition)[monsterSpellSchool]?.[monsterSpellLevel] as SpellDefinition[] | undefined) || [])
                    .filter((sp) => !monsterSpellSearch.trim() || stripAccents(sp.n).includes(stripAccents(monsterSpellSearch)))
                    .map((sp) => {
                      const alreadyAdded = customMon.spells.includes(sp.n);
                      return (
                        <div key={sp.n} className="modal-spell-item" style={{ padding: '3px 6px', fontSize: '0.74rem', gap: '6px' }}>
                          <span className="flex-1 clickable" onClick={() => setSpellInfoModal(sp)}>
                            {sp.n}
                          </span>
                          <button
                            type="button"
                            className="spell-link-btn"
                            disabled={alreadyAdded}
                            style={alreadyAdded ? { opacity: 0.55, cursor: 'default', background: '#475569' } : { background: '#0369a1' }}
                            onClick={() => {
                              if (alreadyAdded) return;
                              setCustomMon((p) => ({
                                ...p,
                                spells: p.spells.includes(sp.n) ? p.spells : [...p.spells, sp.n],
                              }));
                            }}
                          >
                            {alreadyAdded ? 'Añadido' : '+ Añadir'}
                          </button>
                        </div>
                      );
                    })}
                </div>
              </div>

              <button type="button" className="btn-action clickable" style={{ width: '100%', justifyContent: 'center', padding: '8px', marginTop: '6px', background: '#1b5e20', color: '#fff' }} onClick={submitCustomMonster}>
                AÑADIR AL COMBATE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SELECTOR DE OBJETIVO DEL MONSTRUO */}
      {targetPickMonsterObj && (() => {
        const actorIsAlly = Boolean(targetPickMonsterObj.isNpcAlly);
        const mDecl = monsterDecls[targetPickMonsterObj.id];
        const isSpellMode = mDecl?.type === 'spell' || targetPickMonsterObj.plannedAction?.type === 'spell';
        const spName = targetPickMonsterObj.plannedAction?.spellName || mDecl?.spellName || 'Conjuro';
        const spellReq = isSpellMode ? getSpellTargetRequirement(spName) : 'enemy';
        const candidateTargets = combatants.filter((t) => {
          if (t.isDead || t.hasFled || t.hp <= 0) return false;
          if (!t.isPc && !t.isRevealed) return false;
          if (actorIsAlly) {
            if (isSpellMode) {
              if (spellReq === 'ally') return Boolean(t.isPc || t.isNpcAlly);
              if (spellReq === 'any') return true;
            }
            return !t.isPc && !t.isNpcAlly;
          }
          if (isSpellMode) {
            if (spellReq === 'ally') return !t.isPc && !t.isNpcAlly;
            if (spellReq === 'any') return true;
          }
          return Boolean(t.isPc || t.isNpcAlly);
        });
        const atk = targetPickMonsterObj.attacks[targetPickMonsterObj.selectedAttackIdx] || targetPickMonsterObj.attacks[0];
        return (
          <div className="modal-overlay" style={{ zIndex: 100018 }} onClick={(e) => e.target === e.currentTarget && setMonsterTargetPickId(null)}>
            <div className="modal-content" style={{ maxWidth: '380px' }}>
              <div className="modal-header" style={isSpellMode ? { background: '#581c87' } : actorIsAlly ? { background: '#1d4ed8' } : undefined}>
                <h3 style={{ color: 'white', margin: 0 }}>
                  {isSpellMode ? `CONJURO (${spName}): ${targetPickMonsterObj.name}` : `OBJETIVO: ${targetPickMonsterObj.name}`}
                </h3>
                <button type="button" className="btn-delete" onClick={() => setMonsterTargetPickId(null)}>
                  ✕
                </button>
              </div>
              <div className="modal-body" style={{ padding: '12px', gap: '6px' }}>
                {isSpellMode && (
                  <div style={{ fontSize: '0.78rem', color: '#581c87', background: '#faf5ff', border: '1px solid #d8b4fe', padding: '5px 8px', fontWeight: 'bold' }}>
                    {targetPickMonsterObj.name} prepara «{spName}» (sin movimiento). Elige objetivo:
                  </div>
                )}
                {candidateTargets.length === 0 ? (
                  <div className="italic text-muted">No hay objetivos válidos en el tablero.</div>
                ) : (
                  candidateTargets.map((pc) => {
                    const distFt = getChebyshevFeet(targetPickMonsterObj, pc, gridCal);
                    return (
                      <button
                        key={pc.id}
                        type="button"
                        className="modal-spell-item"
                        onClick={() => {
                          const updatedList = combatants.map((x) => {
                            if (x.id !== targetPickMonsterObj.id) return x;
                            if (isSpellMode) {
                              return {
                                ...x,
                                movementRemaining: combatActive ? 0 : x.movementRemaining,
                                plannedAction: {
                                  type: 'spell' as const,
                                  spellName: spName,
                                  effectKind: x.plannedAction?.effectKind || inferSpellEffectKind(spName),
                                  targetId: pc.id,
                                  targetName: pc.name,
                                  targetLockedAt: Date.now(),
                                },
                              };
                            }
                            return {
                              ...x,
                              plannedAction: {
                                type: (atk?.isMissile ? 'missile' : 'melee') as PlannedAction['type'],
                                weaponName: atk?.name || 'Ataque',
                                targetId: pc.id,
                                targetName: pc.name,
                                targetLockedAt: Date.now(),
                                dmgFormula: atk?.dmg || '1d6',
                                count: atk?.count || 1,
                                ba: x.thac0Bonus + (atk?.bonus || 0),
                                isSlowWeapon: isSlowWeapon(atk?.name || ''),
                                reqAmmo: atk?.reqAmmo || null,
                                thrownKey: atk?.thrownKey || null,
                                fromLoot: Boolean(atk?.fromLoot),
                              },
                            };
                          });
                          setCombatants(updatedList);
                          setSelectedTargetId(pc.id);
                          if (isSpellMode) {
                            addLog(`[OBJETIVO CONJURO] ${targetPickMonsterObj.name} apunta «${spName}» hacia ${pc.name} (${distFt}’).`, 'sys-msg');
                          } else {
                            addLog(`[OBJETIVO] ${targetPickMonsterObj.name} atacará a ${pc.name} (${distFt}’)${isSlowWeapon(atk?.name || '') ? ' [arma lenta]' : ''}.`, 'sys-msg');
                          }

                          // Chain to next living revealed enemy spellcaster still lacking a required target
                          const phaseTag = `${roundNumber}-${combatPhase}-${activeSide}`;
                          const nextCaster = isSpellMode && !actorIsAlly
                            ? updatedList.find((m) => {
                                if (
                                  m.id === targetPickMonsterObj.id ||
                                  m.isPc ||
                                  m.isNpcAlly ||
                                  !m.isRevealed ||
                                  m.isDead ||
                                  m.hasFled ||
                                  m.hp <= 0 ||
                                  m.isAsleep ||
                                  m.isParalyzed ||
                                  m.isPetrified
                                ) {
                                  return false;
                                }
                                const mSp = m.plannedAction?.type === 'spell' ? m.plannedAction.spellName : monsterDecls[m.id]?.type === 'spell' ? monsterDecls[m.id]?.spellName : null;
                                if (!mSp) return false;
                                if (m.plannedAction?.targetId) return false;
                                return getSpellTargetRequirement(mSp) !== 'none';
                              })
                            : null;
                          if (nextCaster) {
                            promptedSpellCastersRef.current.add(`${phaseTag}-${nextCaster.id}`);
                            setActiveActorId(nextCaster.id);
                            setMonsterTargetPickId(nextCaster.id);
                          } else {
                            setMonsterTargetPickId(null);
                          }
                        }}
                      >
                        <span className="bold">
                          {pc.name}{pc.id === targetPickMonsterObj.id ? ' (Sí mismo)' : ''}
                        </span>
                        <span>
                          {pc.hp}/{pc.maxHp} PG · {distFt}’
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: EQUIPO Y BOTÍN DE CRIATURA */}
      {lootMonsterObj && (() => {
        const selectedCatGroup = OSE_SHOP_DB.find((g) => g.cat === gearPickCat) || OSE_SHOP_DB[0];
        const selectedShopItem = selectedCatGroup.i.find((it) => it.n === gearPickName) || selectedCatGroup.i[0];
        const suggestedAmmo = selectedShopItem ? getDefaultAmmoForWeapon(selectedShopItem.n) : null;
        const acDispMob = settings.acSystem === 'asc' ? lootMonsterObj.ac : 19 - lootMonsterObj.ac;

        const addGearItemsToMonster = (entries: { name: string; weight: number }[], selectName?: string) => {
          setCombatants((prev) =>
            prev.map((c) => {
              if (c.id !== lootMonsterObj.id) return c;
              const nextLoot = [...c.lootItems, ...entries];
              return syncMonsterGear(c, nextLoot, selectName);
            })
          );
        };

        return (
          <div className="modal-overlay" style={{ zIndex: 100016 }} onClick={(e) => e.target === e.currentTarget && setLootModalMonsterId(null)}>
            <div className="modal-content" style={{ maxWidth: '460px', maxHeight: '88vh' }}>
              <div className="modal-header">
                <h3 style={{ color: 'white', margin: 0 }}>EQUIPO Y BOTÍN: {lootMonsterObj.name}</h3>
                <button type="button" className="btn-delete" onClick={() => setLootModalMonsterId(null)}>
                  ✕
                </button>
              </div>
              <div className="modal-body" style={{ padding: '12px', gap: '8px' }}>
                <div className="flex justify-between align-center flex-wrap gap-4" style={{ fontSize: '0.82rem', background: '#f5f5f5', border: '1px solid #ccc', padding: '5px 8px' }}>
                  <span>
                    <b>CA actual:</b> {acDispMob}
                    {lootMonsterObj.shieldBonus > 0 ? ` (escudo +${lootMonsterObj.shieldBonus})` : ''}
                  </span>
                  <span>
                    <b>Ataques:</b> {lootMonsterObj.attacks.length}
                  </span>
                </div>

                {lootMonsterObj.lootItems.length === 0 ? (
                  <div className="italic text-muted">Sin equipo ni botín añadido.</div>
                ) : (
                  <div className="flex-col gap-4">
                    {lootMonsterObj.lootItems.map((it, idx) => {
                      const eff = parseMonsterItemEffect(it.name);
                      const badgeBg =
                        eff.kind === 'weapon'
                          ? '#b71c1c'
                          : eff.kind === 'armor' || eff.kind === 'shield'
                            ? '#0056b3'
                            : eff.kind === 'ammo'
                              ? '#2e7d32'
                              : '#555';
                      return (
                        <div key={idx} className="flex justify-between align-center gap-4 border padding-4 bg-light">
                          <div className="flex-col" style={{ gap: '2px', minWidth: 0 }}>
                            <span style={{ fontSize: '0.88rem', fontWeight: eff.kind !== 'other' ? 'bold' : 'normal' }}>
                              {it.name} <span className="text-muted" style={{ fontSize: '0.76rem' }}>({it.weight} mo)</span>
                            </span>
                            {eff.badge && (
                              <span
                                style={{
                                  alignSelf: 'flex-start',
                                  fontSize: '0.68rem',
                                  fontWeight: 'bold',
                                  color: '#fff',
                                  background: badgeBg,
                                  padding: '1px 5px',
                                  borderRadius: '2px',
                                  letterSpacing: '0.3px',
                                }}
                              >
                                {eff.badge}
                              </span>
                            )}
                          </div>
                          <div className="flex gap-4" style={{ flexShrink: 0 }}>
                            <button
                              type="button"
                              className="spell-link-btn"
                              onClick={() => {
                                setGroundItems((prev) => [
                                  ...prev,
                                  {
                                    id: `gi_${Date.now()}_${idx}`,
                                    name: it.name,
                                    weight: it.weight,
                                    charName: lootMonsterObj.name,
                                    x: lootMonsterObj.x,
                                    y: lootMonsterObj.y,
                                    zone: 0,
                                    reachablePeerIds: [],
                                  },
                                ]);
                                setCombatants((prev) =>
                                  prev.map((c) => {
                                    if (c.id !== lootMonsterObj.id) return c;
                                    return syncMonsterGear(c, c.lootItems.filter((_, i) => i !== idx));
                                  })
                                );
                              }}
                            >
                              Soltar
                            </button>
                            <button
                              type="button"
                              className="btn-delete"
                              onClick={() =>
                                setCombatants((prev) =>
                                  prev.map((c) => {
                                    if (c.id !== lootMonsterObj.id) return c;
                                    return syncMonsterGear(c, c.lootItems.filter((_, i) => i !== idx));
                                  })
                                )
                              }
                            >
                              ✕
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Equipar desde catálogo oficial OSE */}
                <div className="flex-col gap-4 border-top pt-4">
                  <div className="bold" style={{ fontSize: '0.8rem', fontFamily: 'var(--font-heading)' }}>
                    EQUIPAR ARMA, ARMADURA O EQUIPO OSE
                  </div>
                  <select
                    className="dm-select"
                    style={{ fontSize: '0.84rem', minHeight: '32px' }}
                    value={selectedCatGroup.cat}
                    onChange={(e) => {
                      const nextCat = e.target.value;
                      setGearPickCat(nextCat);
                      const grp = OSE_SHOP_DB.find((g) => g.cat === nextCat);
                      if (grp && grp.i[0]) setGearPickName(grp.i[0].n);
                    }}
                  >
                    {OSE_SHOP_DB.map((g) => (
                      <option key={g.cat} value={g.cat}>
                        {g.cat}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-4">
                    <select
                      className="dm-select flex-1"
                      style={{ fontSize: '0.84rem', minHeight: '32px' }}
                      value={selectedShopItem?.n || ''}
                      onChange={(e) => setGearPickName(e.target.value)}
                    >
                      {selectedCatGroup.i.map((it) => (
                        <option key={it.n} value={it.n}>
                          {it.n}{it.d ? ` — ${it.d}` : ''}
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      className="btn-action clickable"
                      style={{ background: '#1b5e20', color: '#fff', fontSize: '0.82rem', padding: '4px 10px', flexShrink: 0 }}
                      onClick={() => {
                        if (!selectedShopItem) return;
                        const toAdd = [{ name: selectedShopItem.n, weight: selectedShopItem.w }];
                        const ammoDef = gearAutoAmmo ? getDefaultAmmoForWeapon(selectedShopItem.n) : null;
                        if (ammoDef) {
                          const existingAmmo = countMonsterAmmo(
                            lootMonsterObj.lootItems,
                            parseMonsterItemEffect(ammoDef.name).ammoType || ''
                          );
                          if (existingAmmo === 0) toAdd.push(ammoDef);
                        }
                        addGearItemsToMonster(toAdd, selectedShopItem.n);
                        addLog(
                          `[EQUIPO] ${lootMonsterObj.name} equipa: ${toAdd.map((x) => x.name).join(' + ')}.`,
                          'sys-msg'
                        );
                      }}
                    >
                      + Equipar
                    </button>
                  </div>
                  {suggestedAmmo && (
                    <label className="flex align-center gap-4" style={{ fontSize: '0.8rem', cursor: 'pointer' }}>
                      <input
                        type="checkbox"
                        checked={gearAutoAmmo}
                        onChange={(e) => setGearAutoAmmo(e.target.checked)}
                      />
                      <span>Incluir {suggestedAmmo.name} si no tiene munición</span>
                    </label>
                  )}
                </div>

                {/* Añadir objeto libre (también pasa por el parser mecánico!) */}
                <div className="flex-col gap-2 border-top pt-4">
                  <div className="bold" style={{ fontSize: '0.8rem', fontFamily: 'var(--font-heading)' }}>
                    O AÑADIR POR TEXTO (DETECTA ARMAS, CA Y MUNICIÓN)
                  </div>
                  <div className="flex gap-4">
                    <input
                      type="text"
                      className="dm-input flex-1"
                      placeholder="Ej. Arco corto, Daga +1, Cota de malla, Flechas (x12)"
                      value={newLootName}
                      onChange={(e) => setNewLootName(e.target.value)}
                    />
                    <input
                      type="number"
                      className="dm-input"
                      style={{ width: '58px' }}
                      title="Peso en monedas (mo)"
                      value={newLootWeight}
                      onChange={(e) => setNewLootWeight(parseInt(e.target.value, 10) || 0)}
                    />
                    <button
                      type="button"
                      className="btn-action"
                      onClick={() => {
                        const txt = newLootName.trim();
                        if (!txt) return;
                        addGearItemsToMonster([{ name: txt, weight: newLootWeight }], txt);
                        const eff = parseMonsterItemEffect(txt);
                        addLog(
                          `[EQUIPO] ${lootMonsterObj.name} recibe: ${txt}${eff.badge ? ` [${eff.badge}]` : ''}.`,
                          'sys-msg'
                        );
                        setNewLootName('');
                      }}
                    >
                      +
                    </button>
                  </div>
                </div>

                <button
                  type="button"
                  className="btn-action clickable"
                  style={{ width: '100%', justifyContent: 'center', background: '#0056b3', color: '#fff', padding: '6px' }}
                  onClick={() => {
                    setTreasureGiveTarget(`CORPSE:${lootMonsterObj.id}`);
                    setLootModalMonsterId(null);
                    setShowTreasureModal(true);
                  }}
                >
                  + Añadir Tesoro desde Compendio
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: CONJUROS DE CRIATURA */}
      {spellMonsterObj && (
        <div className="modal-overlay" style={{ zIndex: 100019 }} onClick={(e) => e.target === e.currentTarget && setMonsterSpellsModalId(null)}>
          <div className="modal-content" style={{ maxWidth: '460px', maxHeight: '88vh' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>CONJUROS: {spellMonsterObj.name}</h3>
              <button type="button" className="btn-delete" onClick={() => setMonsterSpellsModalId(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', gap: '8px' }}>
              {(() => {
                const mHd = Math.max(1, parseInt((spellMonsterObj.fullStats as BestiaryMonster | undefined)?.dg || '5', 10) || 5);
                return (
                  <div style={{ background: '#f8fafc', border: '1.5px solid #cbd5e1', padding: '7px 8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                    <div className="flex justify-between align-center" style={{ fontSize: '0.72rem', fontWeight: 'bold', color: '#334155' }}>
                      <span>CONJUROS ASIGNADOS ({spellMonsterObj.spells.length})</span>
                    </div>
                    {spellMonsterObj.spells.length === 0 ? (
                      <div style={{ fontSize: '0.72rem', color: '#64748b', fontStyle: 'italic' }}>
                        Aún no tiene conjuros asignados. Pulsa «+ Añadir» abajo; todos los conjuros añadidos estarán activos y disponibles en combate.
                      </div>
                    ) : (
                      <div className="flex-col gap-4" style={{ maxHeight: '150px', overflowY: 'auto' }}>
                        {spellMonsterObj.spells.map((spName) => {
                          const spSpec = classifySpellSaveAndAoe(spName, mHd, edition);
                          return (
                            <div
                              key={spName}
                              className="flex align-center justify-between gap-4"
                              style={{
                                background: '#fff',
                                border: '1px solid #cbd5e1',
                                padding: '3px 6px',
                                fontSize: '0.76rem',
                              }}
                            >
                              <span
                                className="clickable flex-1"
                                style={{ color: '#0f172a' }}
                                onClick={() => {
                                  const found = findSpellData(spName, edition);
                                  if (found) setSpellInfoModal(found);
                                }}
                              >
                                {spName}
                                {spSpec?.aoe ? ` [${formatAoeMeasure(spSpec.aoe)}]` : ''}
                              </span>
                              <button
                                type="button"
                                className="combat-row-btn-close"
                                style={{ width: '20px', height: '20px', fontSize: '0.7rem' }}
                                title="Quitar conjuro del enemigo"
                                onClick={() => {
                                  setCombatants((prev) =>
                                    prev.map((c) =>
                                      c.id === spellMonsterObj.id
                                        ? {
                                            ...c,
                                            spells: c.spells.filter((x) => x !== spName),
                                            plannedAction: c.plannedAction?.type === 'spell' && c.plannedAction.spellName === spName ? null : c.plannedAction,
                                          }
                                        : c
                                    )
                                  );
                                  setMonsterDecls((prev) => {
                                    if (prev[spellMonsterObj.id]?.spellName !== spName) return prev;
                                    const next = { ...prev };
                                    delete next[spellMonsterObj.id];
                                    return next;
                                  });
                                }}
                              >
                                ✕
                              </button>
                            </div>
                          );
                        })}
                      </div>
                    )}
                    <div style={{ fontSize: '0.67rem', color: '#475569' }}>
                      Todos los conjuros añadidos están activos en combate para seleccionarlos directamente desde la fila del enemigo.
                    </div>
                  </div>
                );
              })()}

              <div className="flex gap-4">
                <select
                  className="dm-select flex-1"
                  value={monsterSpellSchool}
                  onChange={(e) => {
                    const nextSch = e.target.value as 'mago' | 'clerigo' | 'druida' | 'ilusionista';
                    setMonsterSpellSchool(nextSch);
                    if ((nextSch === 'clerigo' || nextSch === 'druida') && monsterSpellLevel > 5) setMonsterSpellLevel(5);
                  }}
                >
                  <option value="mago">Mago / Elfo (Arcano)</option>
                  <option value="clerigo">Clérigo (Divino)</option>
                  {edition === '2026' && <option value="druida">Druida (Naturaleza 2026)</option>}
                  {edition === '2026' && <option value="ilusionista">Ilusionista (2026)</option>}
                </select>
                <select
                  className="dm-select"
                  style={{ width: '95px' }}
                  value={monsterSpellLevel}
                  onChange={(e) => setMonsterSpellLevel(parseInt(e.target.value, 10) || 1)}
                >
                  {(monsterSpellSchool === 'mago' || monsterSpellSchool === 'ilusionista' ? [1, 2, 3, 4, 5, 6] : [1, 2, 3, 4, 5]).map((lvl) => (
                    <option key={lvl} value={lvl}>
                      Nivel {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <input
                type="text"
                className="dm-input"
                placeholder="Buscar conjuro..."
                value={monsterSpellSearch}
                onChange={(e) => setMonsterSpellSearch(e.target.value)}
              />
              <div className="flex-col gap-4" style={{ maxHeight: '280px', overflowY: 'auto' }}>
                {((getSpellsDb(edition)[monsterSpellSchool]?.[monsterSpellLevel] as SpellDefinition[] | undefined) || [])
                  .filter((sp) => !monsterSpellSearch.trim() || stripAccents(sp.n).includes(stripAccents(monsterSpellSearch)))
                  .map((sp) => {
                    const alreadyAdded = spellMonsterObj.spells.includes(sp.n);
                    const spSpec = classifySpellSaveAndAoe(sp.n, 5, edition);
                    return (
                      <div key={sp.n} className="modal-spell-item" style={{ gap: '6px' }}>
                        <span className="flex-1 clickable" onClick={() => setSpellInfoModal(sp)}>
                          {sp.n}
                          {spSpec?.aoe ? <small style={{ color: '#64748b', marginLeft: '4px' }}>({formatAoeMeasure(spSpec.aoe)})</small> : null}
                        </span>
                        <button
                          type="button"
                          className="spell-link-btn"
                          disabled={alreadyAdded}
                          style={alreadyAdded ? { opacity: 0.55, cursor: 'default', background: '#475569' } : { background: '#0369a1' }}
                          onClick={() => {
                            if (alreadyAdded) return;
                            setCombatants((prev) =>
                              prev.map((c) =>
                                c.id === spellMonsterObj.id
                                  ? { ...c, spells: c.spells.includes(sp.n) ? c.spells : [...c.spells, sp.n] }
                                  : c
                              )
                            );
                            addLog(`[CONJURO ENEMIGO] Añadido «${sp.n}» a ${spellMonsterObj.name}.`, 'sys-msg');
                          }}
                        >
                          {alreadyAdded ? 'Añadido' : '+ Añadir'}
                        </button>
                      </div>
                    );
                  })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INFO DE CONJURO */}
      {spellInfoModal && (
        <div className="modal-overlay" style={{ zIndex: 100025 }} onClick={(e) => e.target === e.currentTarget && setSpellInfoModal(null)}>
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>{spellInfoModal.n.toUpperCase()}</h3>
              <button type="button" className="btn-delete" onClick={() => setSpellInfoModal(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', textAlign: 'left' }}>
              <div style={{ fontSize: '0.85rem', color: '#444', marginBottom: '10px', borderBottom: '1px solid #ccc', paddingBottom: '6px' }}>
                <strong>Alcance:</strong> {spellInfoModal.a}
                <br />
                <strong>Duración:</strong> {spellInfoModal.d}
              </div>
              <div style={{ lineHeight: 1.5, fontSize: '0.92rem', whiteSpace: 'pre-wrap' }}>{spellInfoModal.x}</div>
              {(() => {
                const spSpec = classifySpellSaveAndAoe(spellInfoModal.n, 5, edition);
                if (!spSpec?.aoe) return null;
                const isShowing = dmPreviewAoeSpell === spellInfoModal.n;
                return (
                  <div className="flex justify-between align-center gap-4" style={{ marginTop: '12px', paddingTop: '8px', borderTop: '1px solid #cbd5e1' }}>
                    <span style={{ fontSize: '0.78rem', color: '#0369a1', fontWeight: 'bold' }}>
                      Área: {formatAoeMeasure(spSpec.aoe)}
                    </span>
                    <button
                      type="button"
                      className="btn-action"
                      style={{ background: isShowing ? '#b91c1c' : '#0284c7', color: '#fff', fontSize: '0.75rem', padding: '5px 10px' }}
                      onClick={() => {
                        setDmPreviewAoeSpell(isShowing ? null : spellInfoModal.n);
                        setSpellInfoModal(null);
                        setMonsterSpellsModalId(null);
                      }}
                    >
                      {isShowing ? 'Ocultar área' : 'Ver área en mapa'}
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INFO DE MONSTRUO (TEXTO COMPLETO SRD / AVENTURA) */}
      {monsterInfoModal && (
        <div className="modal-overlay" style={{ zIndex: 100022 }} onClick={(e) => e.target === e.currentTarget && setMonsterInfoModal(null)}>
          <div className="modal-content" style={{ maxWidth: '480px', maxHeight: '88vh' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>
                {'nombre' in monsterInfoModal ? monsterInfoModal.nombre.toUpperCase() : monsterInfoModal.name.toUpperCase()}
              </h3>
              <button type="button" className="btn-delete" onClick={() => setMonsterInfoModal(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', fontSize: '0.86rem', lineHeight: 1.48, overflowY: 'auto', gap: '4px' }}>
              {'nombre' in monsterInfoModal ? (
                <>
                  <div><strong>CA:</strong> {monsterInfoModal.ca} | <strong>DG:</strong> {monsterInfoModal.dg} | <strong>Tamaño:</strong> {getTokenGridSize(monsterInfoModal.gridSize)}×{getTokenGridSize(monsterInfoModal.gridSize)} ({getTokenGridSize(monsterInfoModal.gridSize) * (gridCal.scaleFeet || 10)}’)</div>
                  <div><strong>Ataques:</strong> {monsterInfoModal.ataque}</div>
                  <div><strong>GAC0:</strong> {monsterInfoModal.gac0} | <strong>MV:</strong> {monsterInfoModal.mv}</div>
                  <div><strong>Salvaciones:</strong> {monsterInfoModal.ts}</div>
                  <div><strong>Moral:</strong> {monsterInfoModal.ml} | <strong>Alineamiento:</strong> {monsterInfoModal.al || 'N/A'} | <strong>PX:</strong> {monsterInfoModal.px}</div>
                  <div><strong>Nº Aparecen:</strong> {monsterInfoModal.na || 'N/A'} | <strong>Tesoro:</strong> {monsterInfoModal.tt || 'Ninguno'}</div>
                  {monsterInfoModal.notas && monsterInfoModal.notas.length > 0 && (
                    <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px solid #cbd5e1' }}>
                      <strong style={{ fontSize: '0.76rem', letterSpacing: '0.03em' }}>DESCRIPCIÓN Y REGLAS (SRD):</strong>
                      <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                        {monsterInfoModal.notas.map((n, i) => (
                          <li key={i} style={{ marginBottom: '3px' }}>{n}</li>
                        ))}
                      </ul>
                    </div>
                  )}
                  <div className="flex gap-4 mt-4">
                    <button
                      type="button"
                      className="btn-action flex-1"
                      style={{ justifyContent: 'center' }}
                      onClick={() => {
                        addBestiaryMonsterToCombat(monsterInfoModal);
                        setMonsterInfoModal(null);
                      }}
                    >
                      + Volcar a Combate
                    </button>
                    {activeFavList !== 'all' && (
                      <button
                        type="button"
                        className="btn-action flex-1"
                        style={{ justifyContent: 'center', background: '#444' }}
                        onClick={() => {
                          setFavoriteLists((prev) => {
                            const list = prev[activeFavList];
                            if (!list) return prev;
                            const exists = list.monsters.includes(monsterInfoModal.nombre);
                            const nextMonsters = exists
                              ? list.monsters.filter((n) => n !== monsterInfoModal.nombre)
                              : [...list.monsters, monsterInfoModal.nombre];
                            return { ...prev, [activeFavList]: { ...list, monsters: nextMonsters } };
                          });
                        }}
                      >
                        Alternar en Lista
                      </button>
                    )}
                  </div>
                </>
              ) : (() => {
                const c = monsterInfoModal;
                const baseKey = stripAccents(getMonsterBaseName(c.name));
                const qsMatch = QUICKSTART_ADVENTURE_MONSTERS.find((m) => stripAccents(m.nombre) === baseKey);
                const bestMatch = BESTIARIO.find((m) => stripAccents(m.nombre) === baseKey);
                const rawFull = c.fullStats as Partial<BestiaryMonster> | undefined;
                const full: Partial<BestiaryMonster> = {
                  ...(bestMatch || {}),
                  ...(qsMatch || {}),
                  ...(rawFull || {}),
                  notas:
                    (rawFull?.notas && rawFull.notas.length > 0 ? rawFull.notas : undefined) ||
                    qsMatch?.notas ||
                    bestMatch?.notas ||
                    [],
                };
                const sizeCells = getTokenGridSize(c.gridSize || full.gridSize);
                const atkText = full.ataque || c.attacks.map((a) => `${a.count} × ${a.name} (${a.dmg})`).join(', ') || 'N/A';
                const mvText = full.mv || `${c.speedFeet}’ (${c.explorationSpeedFeet}’ explor.)`;
                return (
                  <>
                    {c.isNpcAlly && c.allyMeta && (
                      <div style={{ background: '#eff6ff', border: '1px solid #93c5fd', padding: '5px 8px', marginBottom: '4px', fontSize: '0.78rem', color: '#1e3a8a' }}>
                        <div>
                          <strong>{c.allyMeta.kind === 'retainer' ? 'SEGUIDOR OSE' : 'MERCENARIO OSE'}</strong> · {c.allyMeta.archetype}
                          {c.allyMeta.kind === 'retainer' ? ` (Nv.${c.allyMeta.level})` : ''} · <strong>Patrón:</strong> {c.allyMeta.patronName}
                        </div>
                        <div>
                          <strong>Paga / Trato:</strong> {c.allyMeta.wageDesc}
                          {c.allyMeta.kind === 'retainer' && ` · PX acumulados (½ parte): ${c.allyMeta.xpEarned || 0}`}
                        </div>
                        {c.allyMeta.notes && <div style={{ marginTop: '2px' }}><strong>Notas:</strong> {c.allyMeta.notes}</div>}
                      </div>
                    )}
                    <div><strong>PG:</strong> {c.hp}/{c.maxHp} | <strong>CA:</strong> {full.ca || (settings.acSystem === 'asc' ? `${c.ac} (Desc ${19 - c.ac})` : `${19 - c.ac} (Asc ${c.ac})`)} | <strong>Tamaño:</strong> {sizeCells}×{sizeCells} ({sizeCells * (gridCal.scaleFeet || 10)}’)</div>
                    {full.dg && <div><strong>DG:</strong> {full.dg} | <strong>GAC0:</strong> {full.gac0 || `${19 - c.thac0Bonus} [${OSE.fS(c.thac0Bonus)}]`} | <strong>BA:</strong> {OSE.fS(c.thac0Bonus)}</div>}
                    {!full.dg && <div><strong>BA:</strong> {OSE.fS(c.thac0Bonus)} | <strong>GAC0:</strong> {full.gac0 || `${19 - c.thac0Bonus} [${OSE.fS(c.thac0Bonus)}]`}</div>}
                    <div><strong>Ataques:</strong> {atkText}</div>
                    <div><strong>MV:</strong> {mvText}</div>
                    <div><strong>Salvaciones:</strong> {full.ts || 'N/A'}</div>
                    <div>
                      <strong>{c.isNpcAlly && c.isRetainer ? 'Lealtad:' : 'Moral:'}</strong> {full.ml || c.morale}
                      {full.al ? <> | <strong>Alineamiento:</strong> {full.al}</> : null}
                      {full.px ? <> | <strong>PX:</strong> {full.px}</> : null}
                    </div>
                    {(full.na || full.tt) && (
                      <div>
                        {full.na ? <><strong>Nº Aparecen:</strong> {full.na}</> : null}
                        {full.na && full.tt ? ' | ' : null}
                        {full.tt ? <><strong>Tesoro:</strong> {full.tt}</> : null}
                      </div>
                    )}
                    {full.notas && full.notas.length > 0 && (
                      <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px solid #cbd5e1' }}>
                        <strong style={{ fontSize: '0.76rem', letterSpacing: '0.03em' }}>DESCRIPCIÓN Y REGLAS (SRD):</strong>
                        <ul style={{ margin: '4px 0 0', paddingLeft: '18px' }}>
                          {full.notas.map((n, i) => (
                            <li key={i} style={{ marginBottom: '3px' }}>{n}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {c.spells.length > 0 && (
                      <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px solid #cbd5e1' }}>
                        <strong style={{ fontSize: '0.76rem' }}>CONJUROS ASIGNADOS ({c.spells.length}):</strong>
                        <div className="flex gap-4 flex-wrap mt-2">
                          {c.spells.map((spName) => (
                            <span
                              key={spName}
                              className="trait-badge clickable"
                              style={{ margin: 0, padding: '1px 6px', fontSize: '0.7rem', background: '#6b21a8', color: '#fff' }}
                              onClick={() => {
                                const found = findSpellData(spName, edition);
                                if (found) setSpellInfoModal(found);
                              }}
                            >
                              {spName}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {c.effects && c.effects.length > 0 && (
                      <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px solid #cbd5e1' }}>
                        <strong style={{ fontSize: '0.76rem' }}>EFECTOS ACTIVOS:</strong>
                        <div className="flex gap-4 flex-wrap mt-2">
                          {c.effects.map((eff) => (
                            <span key={eff.id} className="trait-badge" style={{ margin: 0, fontSize: '0.7rem', background: '#334155', color: '#fff' }}>
                              {formatActiveEffectBadge(eff)}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}
                    {c.lootItems && c.lootItems.length > 0 && (
                      <div style={{ marginTop: '6px', paddingTop: '6px', borderTop: '1px solid #cbd5e1' }}>
                        <strong style={{ fontSize: '0.76rem' }}>EQUIPO / BOTÍN:</strong>{' '}
                        {c.lootItems.map((it) => it.name).join(', ')}
                      </div>
                    )}
                  </>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: COMPENDIO DE TESOROS */}
      {showTreasureModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowTreasureModal(false)}>
          <div className="modal-content" style={{ maxWidth: '460px', maxHeight: '85vh' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>COMPENDIO DE TESOROS (SRD)</h3>
              <button type="button" className="btn-delete" onClick={() => setShowTreasureModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '10px', gap: '8px' }}>
              <div className="flex gap-4">
                <select className="dm-select flex-1" value={treasureCatFilter} onChange={(e) => setTreasureCatFilter(e.target.value)}>
                  {TREASURE_CATEGORIES.map((tc) => (
                    <option key={tc.key} value={tc.key}>
                      {tc.label}
                    </option>
                  ))}
                </select>
                <select className="dm-select flex-1" value={treasureGiveTarget} onChange={(e) => setTreasureGiveTarget(e.target.value)}>
                  <option value="">Soltar al suelo</option>
                  {onlinePlayers.map((p) => (
                    <option key={p.peerId} value={p.peerId}>
                      Dar a PJ: {p.name}
                    </option>
                  ))}
                  {combatants
                    .filter((c) => !c.isPc && !c.isNpcAlly && !c.isFleeing && !c.hasFled)
                    .map((m) => (
                      <option key={m.id} value={`CORPSE:${m.id}`}>
                        En botín de: {m.name}
                      </option>
                    ))}
                </select>
              </div>
              <input
                type="text"
                className="notes-area border"
                placeholder="Buscar tesoro o magia..."
                style={{ padding: '6px', fontFamily: 'var(--font-heading)' }}
                value={treasureSearch}
                onChange={(e) => setTreasureSearch(e.target.value)}
              />
              <div className="flex-col gap-4" style={{ maxHeight: '340px', overflowY: 'auto' }}>
                {filteredTreasures.slice(0, 80).map((t: TreasureItem, i) => (
                  <div key={i} className="border padding-6 bg-light flex-col gap-2">
                    <div className="flex justify-between align-center">
                      <span className="bold">{t.nombre}</span>
                      <button
                        type="button"
                        className="spell-link-btn"
                        onClick={() => {
                          if (treasureGiveTarget.startsWith('CORPSE:')) {
                            const corpseId = treasureGiveTarget.slice(7);
                            const mob = combatants.find((c) => c.id === corpseId);
                            setCombatants((prev) =>
                              prev.map((c) =>
                                c.id === corpseId ? syncMonsterGear(c, [...c.lootItems, { name: t.nombre, weight: 10 }], t.nombre) : c
                              )
                            );
                            addLog(`[TESORO → ${mob?.name || 'Criatura'}] ${t.nombre}`, 'sys-msg');
                          } else if (treasureGiveTarget) {
                            giveItemToPlayer(treasureGiveTarget, t.nombre, 10);
                            addLog(`[TESORO → ${players[treasureGiveTarget]?.name}] ${t.nombre}`, 'sys-msg');
                          } else {
                            setGroundItems((prev) => [
                              ...prev,
                              {
                                id: `tr_${Date.now()}_${i}`,
                                name: t.nombre,
                                weight: 10,
                                charName: 'Tesoro descubierto',
                                x: 120,
                                y: 120,
                                zone: 0,
                                reachablePeerIds: [],
                              },
                            ]);
                            addLog(`[TESORO EN SUELO] ${t.nombre}`, 'sys-msg');
                          }
                        }}
                      >
                        {treasureGiveTarget.startsWith('CORPSE:') ? 'Al botín' : treasureGiveTarget ? 'Entregar' : 'Al suelo'}
                      </button>
                    </div>
                    <div className="italic text-muted" style={{ fontSize: '0.78rem' }}>
                      {t.descripcion[0]}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: STAGING DE ENCUENTRO */}
      {showStagingModal && (
        <div className="modal-overlay" style={{ zIndex: 100017 }} onClick={(e) => e.target === e.currentTarget && setShowStagingModal(false)}>
          <div className="modal-content" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>PREPARAR ENCUENTRO</h3>
              <button type="button" className="btn-delete" onClick={() => setShowStagingModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', gap: '8px' }}>
              <div className="border padding-6 bg-light">
                <span className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)' }}>
                  ENEMIGOS SELECCIONADOS ({selectedUnrevealedCount}):
                </span>
                <div className="italic" style={{ fontSize: '0.85rem', marginTop: '3px' }}>
                  {selectedUnrevealedEnemies.map((c) => c.name).join(', ')}
                </div>
              </div>
              <div className="border padding-6 flex-col gap-4" style={{ background: '#fafafa' }}>
                <span className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)' }}>
                  ENTORNO (DISTANCIA DE ENCUENTRO OSE):
                </span>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  <button
                    type="button"
                    className="clickable"
                    aria-pressed={stagingEnvironment === 'dungeon'}
                    onClick={() => setStagingEnvironment('dungeon')}
                    style={{
                      padding: '6px 4px',
                      fontSize: '0.78rem',
                      fontFamily: 'var(--font-heading)',
                      fontWeight: stagingEnvironment === 'dungeon' ? 800 : 600,
                      border: stagingEnvironment === 'dungeon' ? '2px solid #000' : '1px solid #999',
                      background: stagingEnvironment === 'dungeon' ? 'var(--ose-green)' : '#fff',
                      color: '#111',
                      cursor: 'pointer',
                    }}
                  >
                    Mazmorra (2d6×10’)
                  </button>
                  <button
                    type="button"
                    className="clickable"
                    aria-pressed={stagingEnvironment === 'wilderness'}
                    onClick={() => setStagingEnvironment('wilderness')}
                    style={{
                      padding: '6px 4px',
                      fontSize: '0.78rem',
                      fontFamily: 'var(--font-heading)',
                      fontWeight: stagingEnvironment === 'wilderness' ? 800 : 600,
                      border: stagingEnvironment === 'wilderness' ? '2px solid #000' : '1px solid #999',
                      background: stagingEnvironment === 'wilderness' ? 'var(--ose-green)' : '#fff',
                      color: '#111',
                      cursor: 'pointer',
                    }}
                  >
                    Exteriores (4d6×10’)
                  </button>
                </div>
                <label className="flex align-center gap-6 clickable" style={{ marginTop: '2px' }}>
                  <input
                    type="checkbox"
                    checked={stagingAutoPlace}
                    onChange={(e) => setStagingAutoPlace(e.target.checked)}
                  />
                  <span style={{ fontSize: '0.8rem' }}>
                    Colocar a distancia OSE respecto a los PJ (1d4×10’ si hay sorpresa). Los tokens movidos a mano mantienen su sitio.
                  </span>
                </label>
              </div>
              <label className="flex align-center gap-8 clickable border padding-6">
                <input type="checkbox" checked={stagingReaction} onChange={(e) => setStagingReaction(e.target.checked)} />
                <span style={{ fontSize: '0.85rem' }}>Tirar Reacción (2d6)</span>
              </label>
              <label className="flex align-center gap-8 clickable border padding-6">
                <input type="checkbox" checked={stagingSurprise} onChange={(e) => setStagingSurprise(e.target.checked)} />
                <span style={{ fontSize: '0.85rem' }}>Tirar Sorpresa (1-2 en 1d6)</span>
              </label>
              <button type="button" className="btn-rest" style={{ justifyContent: 'center', padding: '10px', fontSize: '1rem' }} onClick={launchEncounter}>
                {combatActive
                  ? `LANZAR REFUERZOS (${selectedUnrevealedCount})`
                  : `LANZAR Y ARRANCAR COMBATE (${selectedUnrevealedCount})`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: DECLARACIÓN DE ENEMIGOS */}
      {showMonsterDeclModal && (
        <div className="modal-overlay" style={{ zIndex: 100015 }} onClick={(e) => e.target === e.currentTarget && setShowMonsterDeclModal(false)}>
          <div className="modal-content" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>DECLARACIÓN DE ENEMIGOS (ASALTO {roundNumber})</h3>
              <button type="button" className="btn-delete" onClick={() => setShowMonsterDeclModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '10px', gap: '6px' }}>
              <p className="italic text-muted" style={{ fontSize: '0.84rem', margin: 0 }}>
                Declara si algún enemigo va a lanzar un conjuro o retirarse/huir este asalto antes de tirar Iniciativa.
              </p>
              {livingPcsForDecl.length > 0 && (
                <div
                  style={{
                    padding: '6px 8px',
                    borderRadius: '3px',
                    fontSize: '0.82rem',
                    background: pendingDeclPcs.length > 0 ? '#fff3cd' : '#e8f5e9',
                    border: `1px solid ${pendingDeclPcs.length > 0 ? '#d39e00' : '#2e7d32'}`,
                    color: pendingDeclPcs.length > 0 ? '#5c4300' : '#1b5e20',
                  }}
                >
                  {pendingDeclPcs.length > 0
                    ? `Faltan por declarar: ${pendingDeclPcs.map((p) => p.name).join(', ')}`
                    : `Todos los PJ han declarado (${livingPcsForDecl.length}/${livingPcsForDecl.length}).`}
                </div>
              )}
              {combatants
                .filter((c) => !c.isPc && !c.isNpcAlly && Boolean(c.isRevealed) && !c.isDead && c.hp > 0)
                .map((m) => {
                  const curType = monsterDecls[m.id]?.type || (m.isFleeing ? 'flee' : 'attack');
                  return (
                    <div key={m.id} className="flex-col gap-4 border padding-4 bg-light">
                      <div className="flex justify-between align-center gap-4">
                        <span className="bold" style={{ fontSize: '0.9rem' }}>
                          {m.name}{m.isFleeing ? ' [HUYE]' : ''}
                        </span>
                        <select
                          className="dm-select"
                          style={{ minHeight: '30px', fontSize: '0.85rem' }}
                          value={curType}
                          onChange={(e) => {
                            const nextType = e.target.value as CombatDeclaration['type'];
                            setMonsterDecls((prev) => ({
                              ...prev,
                              [m.id]: {
                                type: nextType,
                                charName: m.name,
                                spellName: nextType === 'spell' ? prev[m.id]?.spellName || m.spells[0] || '' : undefined,
                              },
                            }));
                          }}
                        >
                          <option value="attack">Ataque / Acción normal</option>
                          <option value="spell">Lanzar Conjuro (0’ mov)</option>
                          <option value="retreat">Retirada Defensiva (1/2 mov combate)</option>
                          <option value="flee">Huir (mov. exploración, +2 enemigos, sin escudo)</option>
                        </select>
                      </div>
                      {curType === 'spell' && (
                        <div className="flex gap-4 align-center" style={{ fontSize: '0.8rem' }}>
                          {m.spells.length > 0 ? (
                            <select
                              className="dm-select flex-1"
                              style={{ minHeight: '28px', fontSize: '0.82rem' }}
                              value={monsterDecls[m.id]?.spellName || m.spells[0] || ''}
                              onChange={(e) =>
                                setMonsterDecls((prev) => ({
                                  ...prev,
                                  [m.id]: { type: 'spell', charName: m.name, spellName: e.target.value },
                                }))
                              }
                            >
                              {m.spells.map((sp) => (
                                <option key={sp} value={sp}>
                                  {sp}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="italic text-muted flex-1">Sin conjuro asignado</span>
                          )}
                          <button
                            type="button"
                            className="spell-link-btn"
                            onClick={() => {
                              setShowMonsterDeclModal(false);
                              setMonsterSpellsModalId(m.id);
                            }}
                          >
                            Elegir
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              <button
                type="button"
                className="btn-rest mt-4"
                style={{ justifyContent: 'center', padding: '8px' }}
                onClick={acceptMonsterDeclarationsAndRollInitiative}
              >
                CONFIRMAR Y TIRAR INICIATIVA (1d6)
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: MORAL */}
      {showMoraleModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowMoraleModal(false)}>
          <div className="modal-content" style={{ maxWidth: '380px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>CHEQUEO DE MORAL</h3>
              <button type="button" className="btn-delete" onClick={() => setShowMoraleModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px' }}>
              <p className="italic text-muted" style={{ margin: 0, fontSize: '0.85rem' }}>
                Selecciona el grupo enemigo a evaluar (2d6 ≤ Moral):
              </p>
              {Object.keys(moraleTracker).map((baseType) => (
                <button key={baseType} type="button" className="btn-action" style={{ justifyContent: 'center' }} onClick={() => rollMoraleForGroup(baseType)}>
                  Chequear Moral: {baseType}
                </button>
              ))}
              <div className="border-top mt-4 pt-4 flex gap-4 align-center">
                <span style={{ fontSize: '0.8rem' }}>Moral Obj:</span>
                <input
                  type="number"
                  className="dm-input text-center"
                  value={freeMoraleScore}
                  min={2}
                  max={12}
                  onChange={(e) => setFreeMoraleScore(parseInt(e.target.value, 10) || 7)}
                  style={{ width: '60px' }}
                />
                <button type="button" className="btn-action flex-1" style={{ justifyContent: 'center' }} onClick={rollFreeMorale}>
                  Lanzar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: COBERTURA */}
      {showCoverModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowCoverModal(false)}>
          <div className="modal-content" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>COBERTURA DE COMBATIENTES</h3>
              <button type="button" className="btn-delete" onClick={() => setShowCoverModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', gap: '6px' }}>
              {combatants.map((c) => (
                <div key={c.id} className="flex justify-between align-center border padding-4 bg-light">
                  <span className="bold">{c.name}</span>
                  <select
                    className="dm-select"
                    style={{ minHeight: '28px', fontSize: '0.8rem' }}
                    value={c.coverLevel}
                    onChange={(e) =>
                      setCombatants((prev) =>
                        prev.map((x) => (x.id === c.id ? { ...x, coverLevel: e.target.value as CoverLevel } : x))
                      )
                    }
                  >
                    <option value="none">Sin cobertura (0)</option>
                    <option value="partial">Parcial (+2 CA / -2 Atq)</option>
                    <option value="heavy">Pesada (+4 CA / -4 Atq)</option>
                    <option value="total">Cobertura Total</option>
                  </select>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: TABLAS DE ENCUENTRO DEL MÓDULO */}
      {showEncounterTableModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowEncounterTableModal(false)}>
          <div className="modal-content" style={{ maxWidth: '360px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>¡ENCUENTRO ALEATORIO!</h3>
              <button type="button" className="btn-delete" onClick={() => setShowEncounterTableModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px' }}>
              {allChapterTables.map((t) => (
                <button
                  key={t.id}
                  type="button"
                  className="btn-action"
                  style={{ width: '100%', justifyContent: 'center', padding: '10px', background: '#0056b3' }}
                  onClick={() => {
                    rollModuleRandomEvent(t.id);
                    setShowEncounterTableModal(false);
                  }}
                >
                  USAR TABLA: {t.title}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: LANZADOR LIBRE DE DADOS */}
      {showFreeDiceModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowFreeDiceModal(false)}>
          <div className="modal-content" style={{ maxWidth: '340px', textAlign: 'center' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>LANZADOR LIBRE DE DADOS</h3>
              <button type="button" className="btn-delete" onClick={() => setShowFreeDiceModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px' }}>
                {[4, 6, 8, 10, 12, 20, 100].map((f) => (
                  <button key={f} type="button" className="hp-btn" style={{ padding: '8px 0', fontSize: '1rem' }} onClick={() => rollDmDie(f)}>
                    d{f}
                  </button>
                ))}
                <button
                  type="button"
                  className="hp-btn btn-danger"
                  style={{ padding: '8px 0', fontSize: '0.75rem' }}
                  onClick={() => {
                    setShowFreeDiceModal(false);
                    rollEncounterCheck();
                  }}
                >
                  Encuentro
                </button>
              </div>
              <div className="flex-col gap-4 mt-5">
                <input type="text" className="dm-input text-center" value={freeFormula} onChange={(e) => setFreeFormula(e.target.value)} />
                <button type="button" className="btn-rest" style={{ justifyContent: 'center', padding: '8px' }} onClick={rollDmFormula}>
                  LANZAR FÓRMULA
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AJUSTES DEL ÁRBITRO */}
      {showSettingsModal && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setShowSettingsModal(false)}>
          <div className="modal-content" style={{ maxWidth: '360px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0, userSelect: 'none' }} onClick={handleDevSecretTap}>
                AJUSTES DEL ÁRBITRO{devMode ? ' [DEV]' : ''}
              </h3>
              <button type="button" className="btn-delete" onClick={() => setShowSettingsModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '10px', textAlign: 'left' }}>
              <div>
                <span className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)' }}>MODO DEL RELOJ:</span>
                <select className="dm-select" value={settings.trackerMode} onChange={(e) => setSettings((p) => ({ ...p, trackerMode: e.target.value as DMSettings['trackerMode'] }))}>
                  <option value="both">Panel fijo y Botón flotante</option>
                  <option value="floating">Solo Botón flotante</option>
                  <option value="fixed">Solo Panel fijo</option>
                  <option value="disabled">Desactivado</option>
                </select>
              </div>
              <div>
                <span className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)' }}>MODO DE ENCUENTROS:</span>
                <select className="dm-select" value={settings.encounterMode} onChange={(e) => setSettings((p) => ({ ...p, encounterMode: e.target.value as DMSettings['encounterMode'] }))}>
                  <option value="auto">Automático (usar tabla de zona)</option>
                  <option value="prompt">Preguntar tabla al saltar encuentro</option>
                  <option value="manual">Solo aviso (tirada manual)</option>
                </select>
              </div>
              <div>
                <span className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)' }}>FRECUENCIA ENCUENTROS:</span>
                <select className="dm-select" value={settings.encounterFreq} onChange={(e) => setSettings((p) => ({ ...p, encounterFreq: parseInt(e.target.value, 10) }))}>
                  <option value={1}>Cada 1 turno</option>
                  <option value={2}>Cada 2 turnos (Estándar OSE)</option>
                  <option value={3}>Cada 3 turnos</option>
                  <option value={4}>Cada 4 turnos</option>
                  <option value={0}>Desactivado</option>
                </select>
              </div>
              <div>
                <span className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)' }}>PROBABILIDAD (1d6):</span>
                <select className="dm-select" value={settings.encounterChance} onChange={(e) => setSettings((p) => ({ ...p, encounterChance: parseInt(e.target.value, 10) }))}>
                  <option value={1}>1 en 1d6</option>
                  <option value={2}>1-2 en 1d6 (Estándar OSE)</option>
                  <option value={3}>1-3 en 1d6</option>
                  <option value={4}>1-4 en 1d6</option>
                  <option value={5}>1-5 en 1d6</option>
                </select>
              </div>
              <div>
                <span className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)' }}>EMPATES DE INICIATIVA:</span>
                <select className="dm-select" value={settings.initTieRule} onChange={(e) => setSettings((p) => ({ ...p, initTieRule: e.target.value as InitiativeTieRule }))}>
                  <option value="simultaneous">Simultáneo (OSE estándar)</option>
                  <option value="reroll">Repetir tirada en empate</option>
                </select>
              </div>
              <div>
                <span className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)' }}>CA EN CONSOLA:</span>
                <select className="dm-select" value={settings.acSystem} onChange={(e) => setSettings((p) => ({ ...p, acSystem: e.target.value as 'asc' | 'desc' }))}>
                  <option value="desc">CA Descendente (OSE clásico)</option>
                  <option value="asc">CA Ascendente (CAA)</option>
                </select>
              </div>
              <div>
                <span className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)' }}>PG VISIBLES A JUGADORES:</span>
                <select
                  className="dm-select"
                  value={settings.playerHpVisibility}
                  onChange={(e) => setSettings((p) => ({ ...p, playerHpVisibility: e.target.value as 'self' | 'party' }))}
                >
                  <option value="party">Todo el grupo (nunca enemigos)</option>
                  <option value="self">Solo los del propio jugador (nunca enemigos)</option>
                </select>
              </div>
              <label className="flex align-center gap-8 clickable">
                <input type="checkbox" checked={settings.earlyWarning} onChange={(e) => setSettings((p) => ({ ...p, earlyWarning: e.target.checked }))} />
                <span style={{ fontSize: '0.85rem' }}>Avisar en turno 5/6 antes de sufrir fatiga</span>
              </label>
              <label className="flex align-center gap-8 clickable">
                <input type="checkbox" checked={settings.initDexMod} onChange={(e) => setSettings((p) => ({ ...p, initDexMod: e.target.checked }))} />
                <span style={{ fontSize: '0.85rem' }}>Sumar Mod. DES a la Iniciativa de PJ</span>
              </label>
              <label className="flex align-center gap-8 clickable">
                <input type="checkbox" checked={settings.freeDice} onChange={(e) => setSettings((p) => ({ ...p, freeDice: e.target.checked }))} />
                <span style={{ fontSize: '0.85rem' }}>Mostrar botón flotante de dados</span>
              </label>
              <label className="flex align-center gap-8 clickable">
                <input
                  type="checkbox"
                  checked={houseRules2026.deathsDoor}
                  onChange={(e) => setHouseRules2026((p) => ({ ...p, deathsDoor: e.target.checked }))}
                />
                <span style={{ fontSize: '0.85rem' }}>Regla opcional: Al Borde de la Muerte / Estabilizar (0 a -9 PG, muere a -10)</span>
              </label>

              {edition === '2026' && (
                <div className="border padding-6 mt-4 flex-col gap-6" style={{ background: 'var(--surface-panel)' }}>
                  <div className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)', borderBottom: '1px solid var(--border-color)', paddingBottom: '3px' }}>
                    REGLAS OPCIONALES OSE 2026
                  </div>
                  <label className="flex align-center gap-8 clickable">
                    <input
                      type="checkbox"
                      checked={houseRules2026.fighterCombatDominance}
                      onChange={(e) => setHouseRules2026((p) => ({ ...p, fighterCombatDominance: e.target.checked }))}
                    />
                    <span style={{ fontSize: '0.8rem' }}>Dominio Marcial del Guerrero (Nv. ataques vs ≤1 DG)</span>
                  </label>
                  <label className="flex align-center gap-8 clickable">
                    <input
                      type="checkbox"
                      checked={houseRules2026.flankBonus2}
                      onChange={(e) => setHouseRules2026((p) => ({ ...p, flankBonus2: e.target.checked }))}
                    />
                    <span style={{ fontSize: '0.8rem' }}>Ataque por la Espalda / Flanqueo (+2 ataque)</span>
                  </label>
                  <label className="flex align-center gap-8 clickable">
                    <input
                      type="checkbox"
                      checked={houseRules2026.maxHpLevel1}
                      onChange={(e) => setHouseRules2026((p) => ({ ...p, maxHpLevel1: e.target.checked }))}
                    />
                    <span style={{ fontSize: '0.8rem' }}>PG Máximos automáticos en Nivel 1</span>
                  </label>
                  <label className="flex align-center gap-8 clickable">
                    <input
                      type="checkbox"
                      checked={houseRules2026.xpForMagicItems}
                      onChange={(e) => setHouseRules2026((p) => ({ ...p, xpForMagicItems: e.target.checked }))}
                    />
                    <span style={{ fontSize: '0.8rem' }}>PX por Objetos Mágicos recuperados</span>
                  </label>
                  <label className="flex align-center gap-8 clickable">
                    <input
                      type="checkbox"
                      checked={houseRules2026.noAlignmentLanguages}
                      onChange={(e) => setHouseRules2026((p) => ({ ...p, noAlignmentLanguages: e.target.checked }))}
                    />
                    <span style={{ fontSize: '0.8rem' }}>Suprimir idiomas de alineamiento</span>
                  </label>
                </div>
              )}

              <ThemeSettingsControls showDmOptions />

              <button type="button" className="btn-action" style={{ justifyContent: 'center', padding: '8px' }} onClick={() => setShowSettingsModal(false)}>
                GUARDAR AJUSTES
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: AVISO DE TURNO */}
      {showTurnAlertModal && (
        <div id="dm-turn-alert-modal" className="modal-overlay" style={{ zIndex: 100003 }} onClick={(e) => e.target === e.currentTarget && setShowTurnAlertModal(false)}>
          <div className="modal-content" style={{ maxWidth: '360px', textAlign: 'center' }}>
            <div className="modal-header" style={{ justifyContent: 'center' }}>
              <h3 style={{ color: 'white', margin: 0, letterSpacing: '1px' }}>TURNO REGISTRADO (+10 MIN)</h3>
            </div>
            <div className="modal-body" style={{ padding: '12px', gap: '8px' }}>
              <div className="flex justify-between align-center border padding-4 bg-light">
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1.05rem', fontWeight: 'bold' }}>
                  Día {masterClock.day} — {timeClockStr}
                </span>
                <span
                  className="trait-badge"
                  style={{ background: masterClock.fatigue >= 6 ? 'var(--hp-red)' : masterClock.fatigue === 5 ? 'var(--hp-yellow)' : '#000' }}
                >
                  FATIGA: {masterClock.fatigue}/6
                </span>
              </div>

              <div className="turn-boxes-grid">
                {[1, 2, 3, 4, 5, 6].map((idx) => {
                  const visualCount = masterClock.fatigue > 0 ? (masterClock.fatigue % 6 === 0 ? 6 : masterClock.fatigue % 6) : 0;
                  const active = visualCount >= idx;
                  return (
                    <div key={idx} className={`turn-box-item ${idx === 6 ? 'rest-box' : ''} ${active ? 'active' : ''} ${masterClock.fatigue >= 6 ? 'exhausted' : ''}`}>
                      {idx === 6 ? (active ? '! OK' : '! 6') : active ? `OK ${idx}` : idx}
                    </div>
                  );
                })}
              </div>

              <div style={{ fontSize: '0.8rem', fontFamily: 'var(--font-heading)', textAlign: 'left', padding: '4px 6px', border: '1px solid #ccc', background: '#fff' }}>
                {(() => {
                  const entries = onlinePlayers.flatMap((p) => {
                    const arr: string[] = [];
                    const plChar = buildCharacterFromConnectedPlayer(p, edition);
                    if (plChar.torchActive && plChar.torchTurns > 0) arr.push(`${p.name}: Antorcha (${plChar.torchTurns}T)`);
                    if (plChar.lanternActive && plChar.lanternTurns > 0) arr.push(`${p.name}: Linterna (${plChar.lanternTurns}T)`);
                    (p.effects || []).forEach((ef) => {
                      if (hasLightEffectName(ef.name)) {
                        arr.push(`${p.name}: ${ef.name}${ef.duration !== null && ef.duration !== undefined ? ` (${ef.duration}T)` : ' (perm.)'}`);
                      }
                    });
                    return arr;
                  });
                  return entries.length > 0 ? (
                    <>
                      <b>LUCES DE LOS PJ ENCENDIDAS:</b> {entries.join(' | ')}
                    </>
                  ) : (
                    <>
                      <b>LUCES DE LOS PJ:</b> Todas apagadas (a oscuras)
                    </>
                  );
                })()}
              </div>

              {turnAlertMessages.length > 0 && (
                <div className="flex-col gap-4 mt-2">
                  {turnAlertMessages.map((m, idx) => (
                    <div key={idx} className={`alert-msg ${m.cls}`}>
                      {m.text}
                    </div>
                  ))}
                </div>
              )}

              {turnAlertMessages.some((m) => m.text.includes('Encuentros Aleatorios')) && (
                <button
                  type="button"
                  className="btn-action clickable btn-danger"
                  style={{ width: '100%', marginTop: '4px', justifyContent: 'center', padding: '8px', fontSize: '0.9rem' }}
                  onClick={() => {
                    setShowTurnAlertModal(false);
                    rollEncounterCheck();
                  }}
                >
                  TIRAR ENCUENTRO OSE (1d6)
                </button>
              )}

              <div className="flex gap-4 mt-5 flex-wrap">
                <button
                  type="button"
                  className="btn-action clickable flex-1"
                  style={{ background: '#fff', color: '#000', border: '2px solid #000', padding: '6px', fontSize: '0.8rem', justifyContent: 'center' }}
                  onClick={() => {
                    setShowTurnAlertModal(false);
                    masterAdvanceTime(10, true, true);
                  }}
                >
                  DESCANSO (10 MIN)
                </button>
                <button
                  type="button"
                  className="btn-action clickable flex-1"
                  style={{ background: 'var(--surface-dark)', color: '#fff', padding: '6px', fontSize: '0.9rem', justifyContent: 'center' }}
                  onClick={() => setShowTurnAlertModal(false)}
                >
                  ACEPTAR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* GRID CALIBRATOR & FOG BRUSH MODAL */}
      {canvasModalMode && (
        <GridAlignModal
          open={Boolean(canvasModalMode)}
          initialMode={canvasModalMode}
          calibration={gridCal}
          combatants={combatants}
          activeMapView={dmMapView}
          onChangeMapView={setDmMapView}
          partyHasLightSource={partyHasLightSource}
          onClose={() => setCanvasModalMode(null)}
          onSaveCalibration={(nextCal) => {
            persistCalibrationForMap(nextCal);
            setCanvasModalMode(null);
            addLog(`[GRID] Calibración guardada (${nextCal.gridColumns}×${nextCal.gridRows}, celda ${nextCal.cellWidthPx}×${nextCal.cellHeightPx}px).`, 'sys-msg');
          }}
          onSendSnippetToPlayers={(nextCal, cropped) => {
            persistCalibrationForMap(nextCal);
            if ((nextCal.lighting || 'lit') === 'dark' && !partyHasLightSource) {
              setCanvasModalMode(null);
              setDialog({
                title: 'MAPA A OSCURAS SIN FUENTE DE LUZ',
                message:
                  'Este mapa está configurado «A oscuras» y ningún personaje jugador lleva una fuente de luz propia encendida (antorcha, linterna o conjuro de luz). No puedes enviar el recorte hasta que algún PJ encienda una fuente de luz.',
                mode: 'alert',
              });
              addLog('[MAPA A OSCURAS] Envío de recorte bloqueado: ningún PJ lleva una fuente de luz encendida.', 'sys-msg');
              return;
            }
            lastBroadcastSnippetKeyRef.current = '';
            setSnippet(cropped);
            setCanvasModalMode(null);
            addLog('[MAPA TÁCTICO] Recorte con niebla enviado a los jugadores.', 'sys-msg');
          }}
        />
      )}

      {/* MODAL: EMPAREJAR MAPAS DEL MÓDULO (MARCADO ÁRBITRO / LIMPIO JUGADOR) */}
      {mapPairModalState && parsedModule && (
        <ModuleMapPairModal
          open={Boolean(mapPairModalState)}
          moduleTitle={mapPairModalState.moduleTitle}
          initialMaps={parsedModule.maps}
          availableImages={mapPairModalState.availableImages}
          onClose={() => setMapPairModalState(null)}
          onConfirm={(pairedMaps) => {
            setParsedModule((prev) => (prev ? { ...prev, maps: pairedMaps } : prev));
            setMapPairModalState(null);
            if (pairedMaps.length > 0) {
              loadModuleMapEntry(pairedMaps[0]);
            }
            addLog(`[MAPAS EMPAREJADOS] ${pairedMaps.length} mapa(s) guardados con versión marcada (Árbitro) y limpia (Jugadores).`, 'sys-msg');
          }}
        />
      )}

      {/* OVERLAY: FICHA REAL DEL JUGADOR (IDÉNTICA A LA QUE VE EL JUGADOR) */}
      {editingSheetPeerId && players[editingSheetPeerId] && (() => {
        const inspectedPlayer = players[editingSheetPeerId];
        const inspectedChar = buildCharacterFromConnectedPlayer(inspectedPlayer, edition);
        return (
          <div
            style={{
              position: 'fixed',
              inset: 0,
              zIndex: 100065,
              background: inspectedChar.edition === '2026' ? '#ecefe9' : '#e5e5e5',
              overflowY: 'auto',
              WebkitOverflowScrolling: 'touch',
            }}
          >
            <PlayerView
              key={inspectedPlayer.peerId}
              initialRoom={roomInput}
              edition={inspectedChar.edition || edition}
              onExitToHub={() => setEditingSheetPeerId(null)}
              dmInspectMode={{
                peerId: inspectedPlayer.peerId,
                playerName: inspectedPlayer.name,
                initialChar: inspectedChar,
                allPlayers: Object.values(players).map((pl) => ({
                  peerId: pl.peerId,
                  name: pl.name,
                  level: pl.level,
                  charClass: pl.charClass,
                })),
                clock: masterClock,
                houseRules2026,
                onSelectPlayer: (pid) => setEditingSheetPeerId(pid),
                onSave: (pid, nextChar, summaryLog) => {
                  applyDmSheetEdit(pid, nextChar, summaryLog);
                  setEditingSheetPeerId(null);
                },
                onClose: () => setEditingSheetPeerId(null),
              }}
            />
          </div>
        );
      })()}

      {/* MODAL: ELEGIR IMAGEN DE TOKEN ENEMIGO */}
      {tokenImagePickerId && (() => {
        const pickerTok = combatants.find((c) => c.id === tokenImagePickerId && !c.isPc);
        if (!pickerTok) return null;
        const baseName = getMonsterBaseName(pickerTok.name);
        const adventureTokens = BUILT_IN_TOKEN_GALLERY.filter((g) => g.category === 'adventure');
        const pregenTokens = BUILT_IN_TOKEN_GALLERY.filter((g) => g.category === 'pregen');
        return (
          <div
            className="modal-overlay"
            style={{ zIndex: 100075 }}
            onClick={(e) => e.target === e.currentTarget && setTokenImagePickerId(null)}
          >
            <div className="modal-content" style={{ maxWidth: '480px' }}>
              <div className="modal-header">
                <h3 style={{ color: 'white', margin: 0 }}>IMAGEN DEL TOKEN</h3>
                <button type="button" className="btn-delete" onClick={() => setTokenImagePickerId(null)}>
                  ✕
                </button>
              </div>
              <div className="modal-body flex-col gap-5" style={{ padding: '14px', maxHeight: '78vh', overflowY: 'auto' }}>
                <div className="flex align-center gap-5" style={{ paddingBottom: '8px', borderBottom: '1px solid #e2e8f0' }}>
                  <div
                    style={{
                      width: '62px',
                      height: '62px',
                      borderRadius: '50%',
                      border: '2.5px solid #b71c1c',
                      background: pickerTok.portraitUrl ? '#ffffff' : '#b71c1c',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 800,
                      fontFamily: 'var(--font-heading)',
                      fontSize: '0.95rem',
                      overflow: 'hidden',
                      flexShrink: 0,
                    }}
                  >
                    {pickerTok.portraitUrl ? (
                      <img
                        src={pickerTok.portraitUrl}
                        alt={pickerTok.name}
                        style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block', filter: 'grayscale(100%) contrast(1.06)' }}
                      />
                    ) : (
                      pickerTok.name.slice(0, 3).toUpperCase()
                    )}
                  </div>
                  <div className="flex-col" style={{ gap: '2px', minWidth: 0 }}>
                    <div style={{ fontWeight: 800, fontSize: '0.96rem', fontFamily: 'var(--font-heading)' }}>{pickerTok.name}</div>
                    <div style={{ fontSize: '0.76rem', color: '#475569' }}>
                      Tipo base: <b>{baseName || pickerTok.name}</b>
                      {!pickerTok.isRevealed ? ' · Sin lanzar aún' : ' · En combate'}
                    </div>
                  </div>
                </div>

                {baseName && (
                  <label
                    className="flex align-center gap-4"
                    style={{ fontSize: '0.78rem', fontWeight: 600, cursor: 'pointer', userSelect: 'none' }}
                  >
                    <input
                      type="checkbox"
                      checked={tokenPickerApplyAll}
                      onChange={(e) => setTokenPickerApplyAll(e.target.checked)}
                      style={{ width: '16px', height: '16px', accentColor: '#141414', cursor: 'pointer' }}
                    />
                    <span>Aplicar también a todos los «{baseName}» y recordar para futuros</span>
                  </label>
                )}

                <div className="flex gap-4 flex-wrap">
                  <button
                    type="button"
                    className="btn-action clickable flex-1"
                    disabled={tokenPickerBusy}
                    style={{ justifyContent: 'center', padding: '8px 10px', fontSize: '0.78rem' }}
                    onClick={() => tokenImageFileRef.current?.click()}
                  >
                    {tokenPickerBusy ? 'Procesando imagen...' : 'Subir imagen desde dispositivo'}
                  </button>
                  <input
                    ref={tokenImageFileRef}
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={handleEnemyTokenFileUpload}
                  />
                  {pickerTok.portraitUrl && (
                    <button
                      type="button"
                      className="btn-action clickable"
                      style={{ background: '#475569', color: '#fff', padding: '8px 12px', fontSize: '0.78rem' }}
                      onClick={() => applyEnemyTokenPortrait(pickerTok.id, null)}
                    >
                      Quitar imagen
                    </button>
                  )}
                </div>

                <div>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.74rem', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
                    AVENTURA DE INICIO (PDF)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', gap: '8px' }}>
                    {adventureTokens.map((entry) => {
                      const isSel = pickerTok.portraitUrl === entry.url;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => applyEnemyTokenPortrait(pickerTok.id, entry.url)}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '6px 4px',
                            background: isSel ? '#fef2f2' : '#f8fafc',
                            border: isSel ? '2px solid #b71c1c' : '1px solid #cbd5e1',
                            borderRadius: '4px',
                            cursor: 'pointer',
                          }}
                        >
                          <img
                            src={entry.url}
                            alt={entry.label}
                            style={{
                              width: '50px',
                              height: '50px',
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: '1.5px solid #141414',
                              background: '#fff',
                              filter: 'grayscale(100%) contrast(1.06)',
                            }}
                          />
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0f172a', textAlign: 'center', lineHeight: 1.2 }}>
                            {entry.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div style={{ fontFamily: 'var(--font-heading)', fontSize: '0.74rem', fontWeight: 800, color: '#334155', marginBottom: '6px' }}>
                    PERSONAJES Y ARQUETIPOS
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))', gap: '8px' }}>
                    {pregenTokens.map((entry) => {
                      const isSel = pickerTok.portraitUrl === entry.url;
                      return (
                        <button
                          key={entry.id}
                          type="button"
                          onClick={() => applyEnemyTokenPortrait(pickerTok.id, entry.url)}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '6px 4px',
                            background: isSel ? '#fef2f2' : '#f8fafc',
                            border: isSel ? '2px solid #b71c1c' : '1px solid #cbd5e1',
                            borderRadius: '4px',
                            cursor: 'pointer',
                          }}
                        >
                          <img
                            src={entry.url}
                            alt={entry.label}
                            style={{
                              width: '50px',
                              height: '50px',
                              borderRadius: '50%',
                              objectFit: 'cover',
                              border: '1.5px solid #141414',
                              background: '#fff',
                              filter: 'grayscale(100%) contrast(1.06)',
                            }}
                          />
                          <span style={{ fontSize: '0.68rem', fontWeight: 700, color: '#0f172a', textAlign: 'center', lineHeight: 1.2 }}>
                            {entry.label}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: SALVACIONES PENDIENTES DE JUGADORES */}
      {pendingSavePrompt && (
        <div className="modal-overlay" style={{ zIndex: 100080, background: 'rgba(0,0,0,0.75)' }}>
          <div className="modal-content" style={{ maxWidth: '460px', border: '3px solid #991b1b' }}>
            <div className="modal-header" style={{ background: '#991b1b' }}>
              <h3 style={{ color: 'white', margin: 0 }}>SALVACIONES PENDIENTES</h3>
            </div>
            <div className="modal-body flex-col gap-6" style={{ padding: '14px' }}>
              <div style={{ fontWeight: 'bold', fontSize: '0.96rem' }}>
                {pendingSavePrompt.actorName} · {pendingSavePrompt.title}
              </div>
              <div style={{ fontSize: '0.8rem', color: '#333' }}>
                {pendingSavePrompt.spec.summary}
              </div>
              <div style={{ fontSize: '0.8rem', fontWeight: 'bold' }}>
                Categoría: {getSaveCodeLabel(pendingSavePrompt.spec.saveType)}
                {pendingSavePrompt.baseDamageRolled > 0 && (
                  <span> · Daño base: {pendingSavePrompt.baseDamageRolled} PG</span>
                )}
              </div>
              <div className="flex-col gap-4" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                {pendingSavePrompt.targets.map((t) => (
                  <div
                    key={t.combatantId}
                    className="flex justify-between align-center border padding-4"
                    style={{
                      background:
                        t.status === 'passed' ? '#dcfce7' : t.status === 'failed' ? '#fee2e2' : '#fef9c3',
                      fontSize: '0.82rem',
                    }}
                  >
                    <span>
                      <strong>{t.name}</strong> (Obj. {t.saveTarget}+
                      {t.saveMod ? `, mod ${t.saveMod >= 0 ? `+${t.saveMod}` : t.saveMod}` : ''})
                    </span>
                    <span style={{ fontWeight: 'bold' }}>
                      {t.status === 'pending'
                        ? 'Esperando tirada...'
                        : t.status === 'passed'
                          ? `SALVADO (${t.total})`
                          : `FALLO (${t.total})`}
                    </span>
                  </div>
                ))}
              </div>
              <button
                type="button"
                className="btn-action clickable"
                style={{ background: '#991b1b', color: '#fff', justifyContent: 'center', padding: '9px' }}
                onClick={() => finalizePendingSavePrompt(pendingSavePrompt)}
              >
                Auto-tirar pendientes y aplicar efecto
              </button>
            </div>
          </div>
        </div>
      )}

      {/* OVERLAY DE DADOS & DIÁLOGOS */}
      <DiceOverlay
        narrative={diceNarrative}
        combatants={combatants}
        onClose={() => {
          if (seqQueueRef.current) {
            playNextSequenceStep();
          } else {
            diceNarrativeRef.current = null;
            setDiceNarrative(null);
            const cb = pendingAfterDiceCloseRef.current;
            pendingAfterDiceCloseRef.current = null;
            cb?.();
          }
        }}
      />
      <CustomDialogModal dialog={dialog} onClose={() => setDialog(null)} />
      <TelegramSetupModal
        open={showTgInvitesModal}
        onClose={() => setShowTgInvitesModal(false)}
        config={telegramConfig || { botConfigured: false, botUsername: null, appShortName: null, appUrl: null }}
        identity={telegramIdentity || { inTelegram: false, verified: false, username: dmTgUsername, firstName: dmName, initData: '', isManualAlias: true }}
        edition={edition}
        mode="dm_invites"
        dmUsername={dmTgUsername}
        invitedUsernames={tgInvitedUsernames}
        inviteOnly={tgInviteOnly}
        connectedUsernames={onlinePlayers.map((p) => p.telegramUsername || '').filter(Boolean)}
        chatId={tgChatId}
        onChangeChatId={(next) => setTgChatId(next)}
        onSendTestNotify={async () => {
          const cleanChat = normalizeTelegramChatId(tgChatIdRef.current);
          if (!cleanChat || !dmTgUsernameRef.current || !tgSessionTokenRef.current) {
            return { ok: false, error: 'Guarda primero un ID de grupo válido con la mesa abierta.' };
          }
          return sendTelegramGroupNotification({
            dmUsername: dmTgUsernameRef.current,
            sessionToken: tgSessionTokenRef.current,
            initData: telegramIdentity?.initData,
            chatId: cleanChat,
            text: `Mesa de @${dmTgUsernameRef.current} vinculada correctamente con Old-School Essentials.`,
          });
        }}
        onAddInvite={(u) => setTgInvitedUsernames((prev) => (prev.includes(u) ? prev : [...prev, u]))}
        onRemoveInvite={(u) => setTgInvitedUsernames((prev) => prev.filter((item) => item !== u))}
        onToggleInviteOnly={(next) => setTgInviteOnly(next)}
      />
    </>
  );
};
