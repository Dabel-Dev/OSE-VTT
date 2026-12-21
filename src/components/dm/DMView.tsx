import React, { useEffect, useMemo, useRef, useState } from 'react';
import { BESTIARIO } from '../../data/bestiary';
import { getSpellsDb } from '../../data/spells2026';
import { TESOROS } from '../../data/treasures';
import { OSE_2026_HOUSE_RULES_DEFAULT, TESOROS_2026_EXTRA } from '../../data/ose2026';
import { PREGEN_CHARACTERS } from '../../data/pregents';
import {
  OSE,
  OSE_SHOP_DB,
  buildHdFormulaFromDg,
  calculateCharacterAC,
  calculateCharacterEncumbrance,
  consumeMonsterAmmo,
  consumeMonsterThrownItem,
  countMonsterAmmo,
  detectCharacterWeapons,
  findSpellData,
  getDefaultAmmoForWeapon,
  getEffectiveAbilities,
  getNarrativeWoundState,
  getWeaponRangeMod,
  isSlowWeapon,
  parseBestiaryXp,
  parseCoinBundle,
  formatCoinBundleLabel,
  parseGridSizeFromFilename,
  parseMonsterAcAsc,
  parseMonsterAttacks,
  parseMonsterGac0Bonus,
  parseMonsterItemEffect,
  parseMonsterSave,
  parseMonsterSpeed,
  rollDiceFormula,
  stripAccents,
  syncMonsterGear,
} from '../../data/oseRules';
import {
  QUICKSTART_ADVENTURE_MODULE,
  type ParsedChapter,
  type ParsedEventEntry,
  type ParsedMapEntry,
  type ParsedModule,
  type ParsedRoom,
} from '../../data/quickstartAdventure';
import { OSEP2PHost } from '../../services/p2p';
import type {
  BestiaryMonster,
  CombatDeclaration,
  CombatPhase,
  Combatant,
  ConnectedPlayer,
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
  SpellDefinition,
  TreasureItem,
} from '../../types/ose';
import { BattlemapCanvas, type CroppedSnippetView } from '../battlemap/BattlemapCanvas';
import { GridAlignModal } from '../battlemap/GridAlignModal';
import { HexD20Button } from '../common/HexD20Button';
import { ThemeSettingsControls } from '../common/ThemeSettingsControls';
import { ModuleMapPairModal } from './ModuleMapPairModal';
import { CustomDialogModal, type CustomDialogConfig } from '../CustomDialogModal';
import { DiceOverlay } from '../dice/DiceOverlay';
import { isMoveBlockedByMap } from '../../utils/mapCollision';

interface DMViewProps {
  initialRoom?: string;
  edition: RuleEdition;
  devMode?: boolean;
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
}

interface LogEntry {
  id: string;
  time: string;
  text: string;
  cls: 'sys-msg' | 'alert-msg' | 'roll-msg' | '';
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
      return /acolito|bandido|bandolero|berserker|bucanero|clarividente|comerciante|enano|elfo|fanatico|gnomo|goblin|gnoll|hobgoblin|hombre lagarto|humano|kobold|mediano|mercader|minotauro|neandertal|noble|nomada|ogro|orco|osgo|pirata|troglodita|veterano/.test(
        n
      );
    case 'animales':
      return /abeja|manada|arana|tarantela|viuda|caballo|camello|ciempi|comadreja|elefante|enjambre|escarabajo|escorpion|estegosaurio|estirge|babuino|leon|pantera|puma|tigre|halcon|hormiga|huron|jabali|camaleon|draco|geco|tuatara|langosta|lobo|huargo|mastodonte|mosca|mula|murcielago|musarana|oso|pteranodon|pterodactilo|rata|rinoceronte|sapo|cascabel|cobra|piton|vibora|titanoterio|triceratops|tyrannosaurus|simio/.test(
        n
      );
    case 'nomuertos':
      return /esqueleto|zombi|necrofago|espectro|fantasma|momia|sombra|throghrin|tumulario|vampiro/.test(n);
    case 'monstruos':
      return (
        /basilisco|distorsionadora|ciclope|cocatriz|gargola|gigante|gorgona|grifo|guiverno|carronero|purpura|harpia|hidra|hipogrifo|hombre-|manticora|corrosivo|quimera|rhagodessa|roc|treant|troll|unicornio/.test(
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
  cal: GridCalibration
): { x: number; y: number } {
  const cw = Math.max(12, cal.cellWidthPx || 40);
  const ch = Math.max(12, cal.lockAspect ? cw : cal.cellHeightPx || cw);
  const ox = cal.originOffsetX || 0;
  const oy = cal.originOffsetY || 0;
  const occupied = new Set(
    existing.map((c) => `${Math.floor((c.x - ox) / cw)},${Math.floor((c.y - oy) / ch)}`)
  );
  if (!occupied.has(`${baseCol},${baseRow}`)) {
    return { x: Math.round(ox + (baseCol + 0.5) * cw), y: Math.round(oy + (baseRow + 0.5) * ch) };
  }
  for (let r = 1; r <= 24; r++) {
    for (let dc = -r; dc <= r; dc++) {
      for (let dr = -r; dr <= r; dr++) {
        if (Math.max(Math.abs(dc), Math.abs(dr)) !== r) continue;
        const col = Math.max(0, baseCol + dc);
        const row = Math.max(0, baseRow + dr);
        if (!occupied.has(`${col},${row}`)) {
          return { x: Math.round(ox + (col + 0.5) * cw), y: Math.round(oy + (row + 0.5) * ch) };
        }
      }
    }
  }
  return { x: Math.round(ox + (baseCol + 0.5) * cw), y: Math.round(oy + (baseRow + 0.5) * ch) };
}

function getChebyshevFeet(a: { x: number; y: number }, b: { x: number; y: number }, cal: GridCalibration): number {
  const cw = Math.max(12, cal.cellWidthPx || 40);
  const ch = Math.max(12, cal.lockAspect ? cw : cal.cellHeightPx || cw);
  const cells = Math.max(Math.abs(a.x - b.x) / cw, Math.abs(a.y - b.y) / ch);
  return Math.round(cells * (cal.scaleFeet || 10));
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

function isCellOccupiedByLiving(list: Combatant[], moverId: string, x: number, y: number, cal: GridCalibration): Combatant | null {
  const targetKey = getCellCoords(x, y, cal).key;
  return (
    list.find(
      (o) =>
        o.id !== moverId &&
        !o.isDead &&
        o.hp > 0 &&
        getCellCoords(o.x, o.y, cal).key === targetKey
    ) || null
  );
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

export const DMView: React.FC<DMViewProps> = ({ initialRoom, edition, devMode = false, onToggleDevMode, onChangeEdition, onExitToHub }) => {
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
  const [dmName, setDmName] = useState('Árbitro');
  const [p2pStatusText, setP2pStatusText] = useState('0 Jugadores en línea');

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
  const [gridCal, setGridCal] = useState<GridCalibration>(DEFAULT_GRID);
  const [snippet, setSnippet] = useState<CroppedSnippetView | null>(null);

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
      return saved ? JSON.parse(saved) : { all: { name: 'Bestiario Completo (Todas las categorías)', monsters: [] } };
    } catch {
      return { all: { name: 'Bestiario Completo (Todas las categorías)', monsters: [] } };
    }
  });
  const [activeFavList, setActiveFavList] = useState('all');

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

  // Modals & Notifications
  const [dialog, setDialog] = useState<CustomDialogConfig | null>(null);
  const [diceNarrative, setDiceNarrative] = useState<DiceNarrative | null>(null);
  const diceNarrativeRef = useRef<DiceNarrative | null>(null);
  diceNarrativeRef.current = diceNarrative;
  const pendingAfterDiceCloseRef = useRef<(() => void) | null>(null);
  const [rollBanner, setRollBanner] = useState<DiceNarrative & { charName: string } | null>(null);
  const [turnBanner, setTurnBanner] = useState<{ side: 'pcs' | 'monsters'; text: string } | null>(null);
  const [canvasModalMode, setCanvasModalMode] = useState<'calibrate' | 'brush' | 'walls' | null>(null);
  const [dmMapView, setDmMapView] = useState<'marked' | 'clean'>('marked');
  const [mapPairModalState, setMapPairModalState] = useState<{
    moduleTitle: string;
    availableImages: { title: string; url: string }[];
  } | null>(null);

  const [selectedPlayerPeerId, setSelectedPlayerPeerId] = useState<string | null>(null);
  const [fullSheetPeerId, setFullSheetPeerId] = useState<string | null>(null);
  const [pGiveItemName, setPGiveItemName] = useState('');
  const [pGiveItemWeight, setPGiveItemWeight] = useState(10);
  const [pGiveCoinsMo, setPGiveCoinsMo] = useState(0);
  const [pGiveCoinType, setPGiveCoinType] = useState<'mo' | 'mp' | 'me' | 'ml' | 'mc'>('mo');

  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showFreeDiceModal, setShowFreeDiceModal] = useState(false);
  const [freeFormula, setFreeFormula] = useState('2d6+3');
  const [showTurnAlertModal, setShowTurnAlertModal] = useState(false);
  const [turnAlertMessages, setTurnAlertMessages] = useState<{ cls: string; text: string }[]>([]);

  const [showStagingModal, setShowStagingModal] = useState(false);
  const [stagingReaction, setStagingReaction] = useState(false);
  const [stagingSurprise, setStagingSurprise] = useState(false);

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
  const [monsterTargetPickId, setMonsterTargetPickId] = useState<string | null>(null);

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
  });

  const [showTreasureModal, setShowTreasureModal] = useState(false);
  const [treasureSearch, setTreasureSearch] = useState('');
  const [treasureCatFilter, setTreasureCatFilter] = useState('all');
  const [treasureGiveTarget, setTreasureGiveTarget] = useState('');

  const [showEncounterTableModal, setShowEncounterTableModal] = useState(false);

  const gridFileRef = useRef<HTMLInputElement | null>(null);
  const campaignImportRef = useRef<HTMLInputElement | null>(null);
  const moduleImportRef = useRef<HTMLInputElement | null>(null);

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

  const addLog = (text: string, cls: LogEntry['cls'] = '') => {
    const now = new Date();
    const hh = String(now.getHours()).padStart(2, '0');
    const mm = String(now.getMinutes()).padStart(2, '0');
    setLogs((prev) => [{ id: `${Date.now()}_${Math.random()}`, time: `${hh}:${mm}`, text, cls }, ...prev].slice(0, 180));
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
    window.setTimeout(() => setTurnBanner(null), 2100);
    hostRef.current?.broadcast({ type: 'TURN_BANNER', payload: { side, text } });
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
  }) => {
    const host = hostRef.current;
    if (!host) return;
    const curPlayers = playersRef.current;
    const partyList = Object.values(curPlayers)
      .filter((p) => p.isConnected)
      .map((p) => ({ peerId: p.peerId, name: p.name }));

    host.broadcast({
      type: 'SYNC_STATE',
      payload: {
        edition,
        houseRules2026,
        combatActive: overrides?.combatActive ?? combatActive,
        phase: overrides?.phase ?? combatPhase,
        roundNumber: overrides?.roundNumber ?? roundNumber,
        isFreeSurpriseRound: overrides?.isFreeSurpriseRound ?? isFreeSurpriseRound,
        roundIsSimultaneous: overrides?.roundIsSimultaneous ?? roundIsSimultaneous,
        combatants: overrides?.combatants ?? combatantsRef.current,
        activeSide: overrides?.activeSide !== undefined ? overrides.activeSide : activeSide,
        activeActorId: overrides?.activeActorId !== undefined ? overrides.activeActorId : activeActorId,
        gridCalibration: overrides?.gridCalibration ?? gridCal,
        snippet: overrides?.snippet !== undefined ? overrides.snippet : snippet,
        groundItems: overrides?.groundItems ?? groundItems,
        partyList,
        masterClock: overrides?.masterClock ?? masterClock,
        spawnBandActive: overrides?.spawnBandActive ?? spawnBandActive,
      },
    });
  };

  // Keep players synced automatically when core battle state changes
  useEffect(() => {
    if (!loggedIn) return;
    syncStateToPlayers();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [loggedIn, edition, houseRules2026, combatActive, combatPhase, roundNumber, isFreeSurpriseRound, roundIsSimultaneous, activeSide, activeActorId, combatants, groundItems, gridCal, snippet, masterClock, spawnBandActive, players]);

  // =========================================================================
  // P2P SESSION HOST INITIALIZATION
  // =========================================================================
  const startSession = () => {
    const cleanRoom = roomInput.trim() || 'MESA-OSE-01';
    if (hostRef.current) {
      hostRef.current.destroy();
      hostRef.current = null;
    }

    const host = new OSEP2PHost(cleanRoom, {
      onReady: () => {
        setLoggedIn(true);
        addLog(`[P2P] Sala "${cleanRoom}" iniciada por ${dmName || 'Árbitro'}.`, 'sys-msg');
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
          if (!prev[peerId]) return prev;
          return { ...prev, [peerId]: { ...prev[peerId], isConnected: false } };
        });
        if (disc) {
          addLog(`[DESCONEXIÓN] ${disc.name} se ha desconectado.`, 'alert-msg');
          if (combatActive) {
            const reason = `${disc.name} se ha desconectado durante la partida.`;
            setPausedText(reason);
            hostRef.current?.broadcast({ type: 'SESSION_PAUSE', payload: { reason } });
          }
        }
      },
      onMessage: (peerId, env) => {
        const p = env.payload || {};
        switch (env.type) {
          case 'PLAYER_REGISTER':
          case 'PLAYER_UPDATE': {
            const snap = p.charSnapshot;
            const comp = p.computed;
            if (!snap || !comp) return;
            const nextPlayer: ConnectedPlayer = {
              peerId,
              name: snap.name || 'Aventurero',
              charClass: snap.charClass,
              level: snap.level || 1,
              hp: snap.hp ?? 1,
              maxHp: snap.maxHp ?? 1,
              acAsc: comp.acAsc ?? 10,
              acDesc: comp.acDesc ?? 9,
              acDisplay: comp.acDisplay ?? comp.acAsc ?? 10,
              acSystem: snap.acSystem || 'asc',
              ba: comp.ba ?? 0,
              saves: comp.saves || 'M12 V13 P14 A15 H16',
              speedFeet: comp.speedFeet || 40,
              shieldBonus: comp.shieldBonus || 0,
              fatigue: snap.fatigue || 0,
              weightMo: comp.weightMo || 0,
              isConnected: true,
              torchActive: snap.torchActive,
              torchTurns: snap.torchTurns,
              lanternActive: snap.lanternActive,
              lanternTurns: snap.lanternTurns,
              inventory: (snap.equipment || []).map((eq: any) => ({ n: eq.name, w: eq.weight, equipped: eq.equipped })),
              spells: snap.spells || [],
              effects: snap.activeEffects || [],
              initDexMod: comp.initDexMod || 0,
              isRetainer: Boolean(snap.isRetainer),
              savedSnapshot: snap,
              portraitUrl: snap.portraitUrl || undefined,
            };
            setPlayers((prev) => ({ ...prev, [peerId]: nextPlayer }));

            // Sync or spawn player combatant token using canonical acAsc!
            const useDeathsDoor = edition === '2026' && houseRules2026.deathsDoor;
            setCombatants((prev) => {
              const idx = prev.findIndex((c) => c.isPc && (c.peerId === peerId || c.id === `pc_${peerId}`));
              if (idx >= 0) {
                const copy = [...prev];
                const old = copy[idx];
                copy[idx] = {
                  ...old,
                  name: nextPlayer.name,
                  hp: nextPlayer.hp,
                  maxHp: nextPlayer.maxHp,
                  ac: nextPlayer.acAsc, // ALWAYS canonical ascending AC
                  thac0Bonus: nextPlayer.ba,
                  speedFeet: nextPlayer.speedFeet,
                  movementTotal: nextPlayer.speedFeet,
                  shieldBonus: nextPlayer.shieldBonus,
                  spells: (nextPlayer.spells || []).map((s) => s.displayName),
                  effects: nextPlayer.effects,
                  isDead: useDeathsDoor ? nextPlayer.hp <= -10 : nextPlayer.hp <= 0,
                  isAtDeathsDoor: useDeathsDoor ? nextPlayer.hp <= 0 && nextPlayer.hp > -10 : false,
                  fullStats: { ts: nextPlayer.saves },
                  portraitUrl: nextPlayer.portraitUrl,
                };
                return copy;
              }
              const pcCount = prev.filter((c) => c.isPc).length;
              const pos = getFreeCellPos(prev, 1, 1 + pcCount, gridCal);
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
              addLog(`[PJ CONECTADO] ${nextPlayer.name} (${OSE.gCombat(nextPlayer.charClass, nextPlayer.level).b >= 0 ? '+' : ''}${nextPlayer.ba}, CA ${nextPlayer.acAsc}).`, 'sys-msg');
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
            const nar: DiceNarrative & { charName: string } = {
              id: p.id || `pb_${Date.now()}`,
              title: `SECRETA · ${p.title || 'TIRADA'}`,
              breakdown: p.breakdown || `${p.roll} vs ${p.target}`,
              finalResult: ok ? '¡ÉXITO! (SOLO ÁRBITRO)' : 'FALLO (SOLO ÁRBITRO)',
              statusType: ok ? 'success' : 'failure',
              dice: p.dice || [],
              charName: pName,
            };
            setRollBanner(nar);
            addLog(`[TIRADA SECRETA · ${pName}] ${p.title}: ${p.breakdown} -> ${ok ? 'ÉXITO' : 'FALLO'}`, 'roll-msg');
            break;
          }

          case 'COMBAT_DECLARATION': {
            if (combatPhaseRef.current !== 'declaration') return;
            const decl = p.declaration as CombatDeclaration;
            if (!decl) return;
            const pcDead = combatantsRef.current.find((c) => c.isPc && c.peerId === peerId && c.isDead);
            if (pcDead) return;
            setPlayerDecls((prev) => ({ ...prev, [peerId]: decl }));
            setCombatants((prev) =>
              prev.map((c) => {
                if (c.peerId !== peerId) return c;
                const isAutoLocked = decl.type === 'spell' || decl.type === 'turn_undead';
                const nextMov = isAutoLocked
                  ? 0
                  : decl.type === 'retreat'
                    ? Math.floor(c.movementTotal / 2)
                    : c.movementTotal;
                return {
                  ...c,
                  movementRemaining: nextMov,
                  movementSpentThisRound: 0,
                  isFleeing: decl.type === 'flee' ? true : false,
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
            const label =
              decl.type === 'spell'
                ? `Conjuro (${decl.spellName || '?'}${decl.targetName ? ` → ${decl.targetName}` : ''}) [Auto, sin movimiento]`
                : decl.type === 'retreat'
                  ? 'Retirada defensiva (1/2 mov, sin ataque)'
                  : decl.type === 'flee'
                    ? 'Huida (mov completo, enemigos +2 sin escudo)'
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
            if (combatPhaseRef.current !== 'side1_input' && combatPhaseRef.current !== 'side2_input') return;
            setCombatants((prev) => {
              const mover = prev.find((c) => c.peerId === peerId);
              if (!mover || mover.isDead || mover.hp <= 0) return prev;
              const fromKey = getCellCoords(mover.x, mover.y, gridCal).key;
              const toKey = getCellCoords(nx, ny, gridCal).key;
              if (fromKey === toKey) return prev;
              const startX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
              const startY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
              const allowedMov = Math.max(0, mover.movementRemaining + mover.movementSpentThisRound);
              const distFromStart = getChebyshevFeet({ x: startX, y: startY }, { x: nx, y: ny }, gridCal);
              if (distFromStart > allowedMov + 1) {
                addLog(`[MOVIMIENTO BLOQUEADO] ${mover.name} intentó colocarse a ${distFromStart}’ de su posición inicial (máx ${allowedMov}’).`, 'alert-msg');
                return prev;
              }
              const blocker = isCellOccupiedByLiving(prev, mover.id, nx, ny, gridCal);
              if (blocker) {
                addLog(`[CASILLA OCUPADA] ${mover.name} no puede ocupar la misma casilla que ${blocker.name}.`, 'alert-msg');
                return prev;
              }
              if (isMoveBlockedByMap(mover.x, mover.y, nx, ny, gridCal)) {
                addLog(`[OBSTÁCULO] ${mover.name} no puede atravesar una pared o zona intransitable.`, 'alert-msg');
                return prev;
              }
              return prev.map((c) => {
                if (c.peerId !== peerId) return c;
                const nextRem = Math.max(0, allowedMov - distFromStart);
                const nextSpent = distFromStart;
                const enemies = prev.filter((o) => o.id !== c.id && o.isPc !== c.isPc && !o.isDead && o.hp > 0);
                const nearEnemy = enemies.some((o) => getChebyshevFeet({ x: nx, y: ny }, o, gridCal) <= gridCal.scaleFeet * 1.5);
                const declType = playerDeclsRef.current[peerId]?.type;
                const autoRet = declType !== 'retreat' && declType !== 'flee' && nextSpent > c.movementTotal / 2 && !nearEnemy;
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

          case 'TACTICAL_END_TURN': {
            if (combatPhaseRef.current !== 'side1_input' && combatPhaseRef.current !== 'side2_input') return;
            const rawAction = (p.action as PlannedAction | null) || null;
            const action = rawAction?.targetId && !rawAction.targetLockedAt
              ? { ...rawAction, targetLockedAt: Date.now() }
              : rawAction;
            const pName = playersRef.current[peerId]?.name || 'PJ';
            setCombatants((prev) =>
              prev.map((c) => (c.peerId === peerId ? { ...c, plannedAction: action, hasActed: true } : c))
            );
            addLog(`[TURNO PJ] ${pName} confirmó su acción${action?.targetName ? ` contra ${action.targetName}` : ''}.`, 'sys-msg');
            break;
          }

          case 'PICKUP_GROUND_ITEM': {
            const itemId = p.itemId;
            setGroundItems((prev) => {
              const found = prev.find((it) => it.id === itemId);
              if (!found) return prev;
              hostRef.current?.sendTo(peerId, {
                type: 'GIVE_ITEM',
                payload: { name: found.name, weight: found.weight },
              });
              const pName = playersRef.current[peerId]?.name || 'PJ';
              addLog(`[BOTÍN] ${pName} recogió del suelo: ${found.name}.${combatActiveRef.current ? ' (Consume su turno)' : ''}`, 'sys-msg');
              return prev.filter((it) => it.id !== itemId);
            });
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
              hostRef.current?.sendTo(targetId, {
                type: 'GIVE_ITEM',
                payload: { asCoinsMo: Number(p.amountCoins), coinType },
              });
              addLog(`[INTERCAMBIO] ${senderName} entregó ${p.amountCoins} ${coinType} a ${receiverName}.`, 'sys-msg');
            } else if (p.itemName) {
              hostRef.current?.sendTo(targetId, { type: 'GIVE_ITEM', payload: { name: p.itemName, weight: p.weight || 0 } });
              addLog(`[INTERCAMBIO] ${senderName} entregó "${p.itemName}" a ${receiverName}.`, 'sys-msg');
            }
            break;
          }

          case 'PLAYER_LOOT_CORPSE': {
            const corpseId = String(p.corpseId || '');
            const tag = String(p.itemName || '');
            if (!corpseId || tag === 'NONE') break;
            const corpse = combatantsRef.current.find((c) => c.id === corpseId);
            if (!corpse || corpse.lootItems.length === 0) break;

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
                hostRef.current?.sendTo(peerId, { type: 'GIVE_ITEM', payload: { name: it.name, weight: it.weight } });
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
            setCombatants((prev) =>
              prev.map((c) => (c.peerId === peerId ? { ...c, hasActed: false, plannedAction: null } : c))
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
            addLog(`[DESCANSO] ${pName} duerme (${turns} turnos).`, 'sys-msg');
            break;
          }

          case 'CAST_TARGETED_SPELL': {
            const targetId = String(p.targetPeerId || '');
            const spName = String(p.spellName || 'Conjuro');
            const hpHeal = Number(p.hpHeal) || 0;
            const eff = p.effectData || null;
            const casterName = playersRef.current[peerId]?.name || 'PJ';

            // Target could be another PC (peerId) or a combatant id
            const targetPlayer = playersRef.current[targetId];
            if (targetPlayer) {
              if (hpHeal > 0) {
                const nextHp = Math.min(targetPlayer.maxHp, targetPlayer.hp + hpHeal);
                hostRef.current?.sendTo(targetId, { type: 'APPLY_HP_DELTA', payload: { newHp: nextHp } });
                setPlayers((prev) =>
                  prev[targetId] ? { ...prev, [targetId]: { ...prev[targetId], hp: nextHp } } : prev
                );
                setCombatants((prev) =>
                  prev.map((c) => (c.peerId === targetId ? { ...c, hp: nextHp, isDead: false } : c))
                );
                addLog(`[CONJURO] ${casterName} lanzó ${spName} sobre ${targetPlayer.name}: +${hpHeal} PG.`, 'sys-msg');
              } else if (eff) {
                hostRef.current?.sendTo(targetId, {
                  type: 'DM_BROADCAST',
                  payload: { title: `CONJURO: ${spName.toUpperCase()}`, message: `${casterName} ha lanzado ${spName} sobre ti.` },
                });
                addLog(`[CONJURO] ${casterName} lanzó ${spName} sobre ${targetPlayer.name}.`, 'sys-msg');
              }
            } else {
              const targetMob = combatantsRef.current.find((c) => c.id === targetId);
              if (targetMob && hpHeal > 0) {
                setCombatants((prev) =>
                  prev.map((c) => (c.id === targetId ? { ...c, hp: Math.min(c.maxHp, c.hp + hpHeal), isDead: false } : c))
                );
                addLog(`[CONJURO] ${casterName} lanzó ${spName} sobre ${targetMob.name}: +${hpHeal} PG.`, 'sys-msg');
              } else if (targetMob) {
                addLog(`[CONJURO] ${casterName} lanzó ${spName} sobre ${targetMob.name}.`, 'sys-msg');
              }
            }
            break;
          }
        }
      },
    });
    hostRef.current = host;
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
    const livingPcs = combatants.filter((c) => c.isPc && !c.isDead && c.hp > 0 && !c.isAsleep && !c.isParalyzed && !c.isPetrified);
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

  // =========================================================================
  // TIME TRACKER & RANDOM ENCOUNTERS
  // =========================================================================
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
      `[RELOJ] ${isRest ? 'Descanso (10 min)' : `+${minutesToAdd} min`} → Día ${d}, ${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')} (Fatiga ${nextFatigue}/6).`,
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
      message: '¿Avanzar el reloj grupal 8 horas (48 turnos)? Se reseteará la fatiga a 0/6 y se sincronizará con los jugadores.',
      mode: 'confirm',
      onConfirm: () => {
        const nextClock = { ...masterClock };
        let h = nextClock.hour + 8;
        let d = nextClock.day + Math.floor(h / 24);
        h = h % 24;
        const updated: MasterClock = { day: d, hour: h, minute: nextClock.minute, fatigue: 0, encounterCounter: 0 };
        setMasterClock(updated);
        hostRef.current?.broadcast({
          type: 'TIME_SYNC',
          payload: { masterClock: updated, advanceByTurns: 48 },
        });
        addLog(`[RELOJ] Descanso largo (8 horas) → Día ${d}, ${String(h).padStart(2, '0')}:${String(nextClock.minute).padStart(2, '0')}.`, 'sys-msg');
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
      (c) => !c.isPc && stripAccents(c.name.replace(/\s*\d+$/, '')) === stripAccents(m.nombre)
    ).length;
    const displayName = `${m.nombre} ${existingSame + 1}`;
    const pos = getFreeCellPos(combatantsRef.current, 4 + (existingSame % 4), 1 + Math.floor(existingSame / 4), gridCal);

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
      movementTotal: speedFeet,
      movementRemaining: speedFeet,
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
      fullStats: m,
    };

    const baseType = m.nombre.trim();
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

    addLog(
      `[BESTIARIO] Añadido "${displayName}" (${rolledHp} PG${opts?.fixedHp ? ' fijos' : ` por ${formula}`}, CA ${acAsc}, GAC0 ${thac0Bonus >= 0 ? `+${thac0Bonus}` : thac0Bonus}).`,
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
      (c) => !c.isPc && stripAccents(c.name.replace(/\s*\d+$/, '')) === stripAccents(name)
    ).length;
    const displayName = `${name} ${existingSame + 1}`;
    const pos = getFreeCellPos(combatantsRef.current, 4 + (existingSame % 4), 1, gridCal);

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
      spells: [],
      speedFeet,
      movementTotal: speedFeet,
      movementRemaining: speedFeet,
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
      shieldBonus: 0,
      baseAc: acAsc,
      baseShieldBonus: 0,
      autoRetreatBonus: false,
      lootItems,
      fullStats: { ts: tsStr, gac0: `${19 - thac0Bonus} [${thac0Bonus >= 0 ? `+${thac0Bonus}` : thac0Bonus}]` },
    };

    const syncedMob = lootItems.length > 0 ? syncMonsterGear(mob, lootItems) : mob;
    setCombatants((prev) => [...prev, syncedMob]);
    setShowCustomMonsterModal(false);
    addLog(`[CRIATURA] Añadida "${displayName}" (${rolledHp} PG, CA ${syncedMob.ac}, Salvaciones ${tsStr}).`, 'sys-msg');
  };

  const launchEncounter = () => {
    setShowStagingModal(false);
    const unrevealed = combatantsRef.current.filter((c) => !c.isPc && !c.isRevealed);
    if (unrevealed.length === 0) return;

    // Preserve existing token positions placed by the DM before combat; only auto-place if missing or overlapping
    const placed: Combatant[] = combatantsRef.current.filter((c) => c.isPc || c.isRevealed);
    let spawnIdx = 0;
    const nextCombatants = combatantsRef.current.map((c) => {
      if (!c.isPc && !c.isRevealed) {
        const hasValidPos = typeof c.x === 'number' && !isNaN(c.x) && typeof c.y === 'number' && !isNaN(c.y);
        const occupied = hasValidPos ? isCellOccupiedByLiving(placed, c.id, c.x, c.y, gridCal) : null;
        let finalPos = { x: c.x, y: c.y };
        if (!hasValidPos || occupied) {
          const baseCol = 4 + (spawnIdx % 4);
          const baseRow = Math.floor(spawnIdx / 4);
          finalPos = getFreeCellPos(placed, baseCol, baseRow, gridCal);
          spawnIdx++;
        }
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
          movementRemaining: c.movementTotal,
          movementSpentThisRound: 0,
        };
        placed.push(placedMob);
        return placedMob;
      }
      return {
        ...c,
        hasActed: false,
        movedThisTurn: false,
        plannedAction: null,
        damageTakenThisRound: 0,
        saveFailedThisRound: false,
        autoRetreatBonus: false,
        movementRemaining: c.movementTotal,
        movementSpentThisRound: 0,
        roundStartX: c.x,
        roundStartY: c.y,
      };
    });

    felledInSide1Ref.current.clear();
    botAutoTurnKeyRef.current = '';
    setSpawnBandActive(true);
    setCombatants(nextCombatants);
    setCombatActive(true);
    setRoundNumber(1);
    setRoundIsSimultaneous(false);

    if (stagingReaction) {
      rollMonsterReaction();
    }

    if (stagingSurprise) {
      const dmRoll = Math.floor(Math.random() * 6) + 1;
      const pcRoll = Math.floor(Math.random() * 6) + 1;
      const pcSurp = pcRoll <= 2;
      const monSurp = dmRoll <= 2;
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
      if (!c.isPc && !c.isDead && c.hp > 0 && c.isFleeing) {
        defaultMonsterDecls[c.id] = { type: 'flee', charName: c.name };
      }
      return {
        ...c,
        hasActed: false,
        movedThisTurn: false,
        plannedAction: !c.isPc && c.isFleeing && !c.isDead ? ({ type: 'flee' } as PlannedAction) : null,
        damageTakenThisRound: 0,
        saveFailedThisRound: false,
        autoRetreatBonus: false,
        movementRemaining: c.movementTotal,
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
    setCombatants(resetList);
    hostRef.current?.broadcast({ type: 'OPEN_DECLARATION_MODAL', payload: { round: nextRound } });
    botAutoTurnKeyRef.current = '';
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
      const pregenOrder = ['qs_korag_fighter', 'qs_varus_cleric', 'qs_janari_magic_user', 'qs_zorra_thief'];
      const picked = pregenOrder
        .map((id) => PREGEN_CHARACTERS.find((p) => p.id === id))
        .filter((p): p is NonNullable<typeof p> => Boolean(p));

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
          shieldBonus: ac.shieldApplied,
          fatigue: 0,
          weightMo: enc.totalWeightMo,
          isConnected: true,
          inventory: ch.equipment.map((eq) => ({ n: eq.name, w: eq.weight, equipped: eq.equipped })),
          spells: ch.spells,
          savedSnapshot: ch,
          portraitUrl: entry.portraitUrl,
        };
        const pos = getFreeCellPos(nextCombatants, 1, 1 + idx, gridCal);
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
      nextPlayers[d.peerId] = {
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
        shieldBonus: d.shieldBonus,
        fatigue: 0,
        weightMo: d.inventory.reduce((sum, it) => sum + it.w, 0),
        isConnected: true,
        inventory: d.inventory,
        spells: d.spells,
      };
      const pos = getFreeCellPos(nextCombatants, 1, 1 + idx, gridCal);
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
    const livingEnemies = allList.filter((c) => !c.isPc && !c.isNpcAlly && !c.isDead && c.hp > 0);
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
      (c) => c.peerId?.startsWith('bot_') && !c.isDead && c.hp > 0 && !c.isAsleep && !c.isParalyzed && !c.isPetrified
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
          d?.type === 'spell' ? 0 : d?.type === 'retreat' ? Math.floor(c.movementTotal / 2) : c.movementTotal;
        return { ...c, plannedAction: plannedById[c.id], movementRemaining: Math.min(c.movementRemaining, movLimit) };
      })
    );
    if (withLog && notes.length > 0) {
      addLog(`[BOTS · DECLARACIÓN] ${notes.join(' | ')}`, 'sys-msg');
    }
  };

  const executeDevBotTurns = (withLog = true, overrideList?: Combatant[]): Combatant[] => {
    const cw = Math.max(12, gridCal.cellWidthPx || 40);
    const ch = Math.max(12, gridCal.lockAspect ? cw : gridCal.cellHeightPx || cw);
    const ox = gridCal.originOffsetX || 0;
    const oy = gridCal.originOffsetY || 0;
    const scaleFt = gridCal.scaleFeet || 10;

    const currentList = overrideList ?? combatantsRef.current;
    const livingBots = currentList.filter(
      (c) => c.peerId?.startsWith('bot_') && !c.isDead && c.hp > 0 && !c.isAsleep && !c.isParalyzed && !c.isPetrified
    );
    if (livingBots.length === 0) return currentList;

    const next = currentList.map((c) => ({ ...c }));
    const occupied = new Set(
      next.filter((o) => !o.isDead && o.hp > 0).map((o) => getCellCoords(o.x, o.y, gridCal).key)
    );
    const newDecls: Record<string, CombatDeclaration> = {};
    const notes: string[] = [];

    // BFS shortest unobstructed path up to maxCells to reach a cell adjacent to ANY living enemy (or closest reachable!)
    const findMeleeDestination = (
      startCol: number,
      startRow: number,
      maxCells: number,
      enemies: Combatant[],
      occ: Set<string>
    ): { col: number; row: number; dist: number; reachedAdj: boolean } => {
      const enemyCells = enemies.map((e) => getCellCoords(e.x, e.y, gridCal));
      const minDistToEnemies = (c: number, r: number) =>
        Math.min(...enemyCells.map((ec) => Math.max(Math.abs(ec.col - c), Math.abs(ec.row - r))));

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
          if (nc < 0 || nr < 0) continue;
          const key = `${nc},${nr}`;
          if (visited.has(key) || occ.has(key)) continue;
          visited.add(key);
          queue.push({ col: nc, row: nr, dist: cur.dist + 1 });
        }
      }
      return { col: best.col, row: best.row, dist: best.dist, reachedAdj: best.enemyDist <= 1 };
    };

    for (let i = 0; i < next.length; i++) {
      const bot = next[i];
      if (!bot.peerId?.startsWith('bot_') || bot.isDead || bot.hp <= 0 || bot.isAsleep || bot.isParalyzed || bot.isPetrified) {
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
            : fullAllowedMov;

      const maxCells = Math.floor(maxAllowedMov / scaleFt);
      const livingEnemies = next.filter((c) => !c.isPc && !c.isNpcAlly && !c.isDead && c.hp > 0);
      const anchorX = typeof bot.roundStartX === 'number' ? bot.roundStartX : bot.x;
      const anchorY = typeof bot.roundStartY === 'number' ? bot.roundStartY : bot.y;
      const curCell = getCellCoords(bot.x, bot.y, gridCal);
      const startCell = getCellCoords(anchorX, anchorY, gridCal);
      let col = curCell.col;
      let row = curCell.row;

      if (maxCells > 0 && livingEnemies.length > 0 && initialDecision.moveGoal !== 'stay') {
        occupied.delete(curCell.key);
        const targetId = initialDecision.action?.targetId;
        const targetObj =
          (targetId ? livingEnemies.find((e) => e.id === targetId) : null) ||
          [...livingEnemies].sort((a, b) => getChebyshevFeet(bot, a, gridCal) - getChebyshevFeet(bot, b, gridCal))[0];
        const enemyCell = targetObj ? getCellCoords(targetObj.x, targetObj.y, gridCal) : startCell;

        if (initialDecision.moveGoal === 'melee') {
          const dest = findMeleeDestination(startCell.col, startCell.row, maxCells, livingEnemies, occupied);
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
              if (cand.nc < 0 || cand.nr < 0 || occupied.has(`${cand.nc},${cand.nr}`)) return false;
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
                  !occupied.has(`${cand.nc},${cand.nr}`) &&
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
              ].find((cand) => cand.nc >= 0 && cand.nr >= 0 && !occupied.has(`${cand.nc},${cand.nr}`));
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

  const acceptMonsterDeclarationsAndRollInitiative = () => {
    const decls = monsterDeclsRef.current;
    // Sync each living monster's declaration to its movement limit and planned action
    setCombatants((prev) =>
      prev.map((c) => {
        if (c.isPc || c.isDead || c.hp <= 0) return c;
        const d = decls[c.id];
        if (!d) {
          return {
            ...c,
            movementRemaining: c.isFleeing ? c.movementTotal : c.movementTotal,
            plannedAction: c.isFleeing ? { type: 'flee' } : null,
          };
        }
        if (d.type === 'spell') {
          const spName = d.spellName || c.spells[0] || 'Conjuro';
          return {
            ...c,
            movementRemaining: 0,
            plannedAction: { type: 'spell', spellName: spName, effectKind: inferSpellEffectKind(spName) },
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
            movementRemaining: c.movementTotal,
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
    const useDeathsDoor = editionRef.current === '2026' && houseRules2026Ref.current.deathsDoor;

    const nextList = list.map((c) => {
      if (c.id !== targetId) return c;
      const wasAlive = !c.isDead && c.hp > 0;
      const allowNegative = useDeathsDoor && c.isPc;
      const nextHp = allowNegative ? Math.max(-10, c.hp - dmgAmount) : Math.max(0, c.hp - dmgAmount);
      const cappedHp = Math.min(c.maxHp, nextHp);
      const nowAtDeathsDoor = allowNegative && cappedHp <= 0 && cappedHp > -10;
      const nowDead = allowNegative ? cappedHp <= -10 : cappedHp <= 0;

      if (wasAlive && nowDead && !c.isPc) {
        diedName = c.name;
        killedBaseType = c.name.replace(/\s*\d+$/, '').trim();
        killedWasLeader = c.isLeader;
        const xpVal = c.fullStats && 'px' in c.fullStats ? parseBestiaryXp(c.fullStats.px) : 15;
        xpGained += xpVal;
        sideEffects.push(() => {
          setDefeatedXpPool((p) => p + xpVal);
          const livingConnected = Object.values(playersRef.current).filter((p) => {
            if (!p.isConnected) return false;
            const tok = combatantsRef.current.find((cb) => cb.isPc && cb.peerId === p.peerId);
            return tok ? (!tok.isDead && tok.hp > 0) : p.hp > 0;
          });
          if (livingConnected.length > 0 && xpVal > 0) {
            const units = livingConnected.reduce((acc, p) => acc + (xpRetainersHalf && p.isRetainer ? 0.5 : 1), 0);
            const fullShare = Math.max(1, Math.floor(xpVal / Math.max(1, units)));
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
            addLog(`[PX AUTOMÁTICO] +${fullShare} PX por PJ (${xpVal} PX base por derrotar a ${c.name}).`, 'sys-msg');
          } else {
            setXpMonsters((p) => p + xpVal);
          }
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
          sideEffects.push(() => {
            hostRef.current?.sendTo(pid, { type: 'PC_DEATH', payload: {} });
          });
        } else if (wasAlive && nowAtDeathsDoor) {
          sideEffects.push(() => {
            addLog(`[AL BORDE DE LA MUERTE] ${c.name} cae inconsciente (${cappedHp} PG, -1 PG/asalto hasta -10).`, 'alert-msg');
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
        isAtDeathsDoor: nowAtDeathsDoor,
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
        (c) => !c.isPc && !c.isDead && c.hp > 0 && c.name.replace(/\s*\d+$/, '').trim() === baseType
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

  // Resolve all actions for one side (`'pcs'`, `'monsters'`, `'slow'`, or `'both'` for simultaneous) sequentially in official OSE order
  const resolveSideTurn = (sideToResolve: 'pcs' | 'monsters' | 'slow' | 'both') => {
    if (seqQueueRef.current) return;

    const currentPhaseSnapshot = combatPhaseRef.current;
    const currentRoundSnapshot = roundNumberRef.current;
    const isSimultaneousRound = roundIsSimultaneousRef.current;
    const isSimultaneousAll = sideToResolve === 'both';
    const isSimultaneousSide2 = isSimultaneousRound && currentPhaseSnapshot === 'side2_input';
    const isSurpriseSingleTurn = isFreeSurpriseRoundRef.current;

    let workingList = combatantsRef.current.map((c) => ({ ...c }));
    // If Dev Mode auto bots haven't moved/decided yet (e.g. DM hit resolve quickly), run them synchronously right now!
    if (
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
    const simultaneousStartAlive = new Set(workingList.filter((c) => !c.isDead && c.hp > 0).map((c) => c.id));
    let anySlowDeferred = false;
    const steps: {
      narration: Omit<DiceNarrative, 'id'>;
      logText: string;
      logCls: LogEntry['cls'];
      nextList?: Combatant[];
      onPlay?: () => void;
    }[] = [];
    const deferredMoraleTriggers: { baseType: string; wasLeader: boolean }[] = [];

    // Filter eligible actors (simultaneous round allows fighters struck down during the same pass to finish their concurrent strike!)
    const rawActors = workingList.filter((c) => {
      const aliveOrSimultaneous =
        (!c.isDead && c.hp > 0) ||
        (isSimultaneousAll && simultaneousStartAlive.has(c.id)) ||
        (isSimultaneousSide2 && felledInSide1Ref.current.has(c.id));
      if (!aliveOrSimultaneous) return false;
      if (c.isAsleep || c.isParalyzed || c.isPetrified) return false;
      if (sideToResolve === 'slow') return Boolean(c.plannedAction?.isSlowWeapon);
      if (sideToResolve === 'both') return true;
      if (sideToResolve === 'pcs') return c.isPc || Boolean(c.isNpcAlly);
      return !c.isPc && !c.isNpcAlly;
    });

    // Official OSE intra-side sequence: movement (flee/retreat) -> missile -> spell/turn -> melee.
    // During simultaneous resolution ('both'), resolve physical attacks before spells/turn_undead so anyone felled cannot cast or turn.
    const actionOrderRank = (c: Combatant): number => {
      const a = c.plannedAction;
      const d = c.isPc && c.peerId ? playerDeclsRef.current[c.peerId] : monsterDeclsRef.current[c.id];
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
    const actors = [...rawActors].sort((a, b) => actionOrderRank(a) - actionOrderRank(b));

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

    for (const actorRef of actors) {
      const actor = workingList.find((c) => c.id === actorRef.id) || actorRef;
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
        } else if (!actor.isPc && (sideToResolve === 'monsters' || sideToResolve === 'both')) {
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

      // 1. Defer slow weapons during normal phase to `slow_resolution`
      if (sideToResolve !== 'slow' && action?.isSlowWeapon) {
        anySlowDeferred = true;
        const msg = `${actor.name} prepara su ${action.weaponName || 'arma pesada'}, pero su peso la retrasa hasta el final del asalto.`;
        steps.push({
          narration: {
            title: `${actor.name} · Arma lenta`,
            breakdown: msg,
            finalResult: 'Actuará al final del asalto',
            statusType: 'neutral',
            dice: [],
          },
          logText: `[ASALTO ${currentRoundSnapshot}] ${msg}`,
          logCls: 'sys-msg',
        });
        continue;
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
        const kind = action?.effectKind || inferSpellEffectKind(spName);
        const spDef = findSpellData(spName, editionRef.current);
        const target = action?.targetId ? workingList.find((t) => t.id === action.targetId) : null;

        if (kind === 'heal' && target) {
          const hFormula = spDef?.f?.match(/\d+d\d+(?:[+-]\d+)?/i)?.[0] || '1d6+1';
          const healRoll = rollDiceFormula(hFormula);
          let healedTotal = target.hp;
          workingList = workingList.map((c) => {
            if (c.id !== target.id) return c;
            healedTotal = Math.min(c.maxHp, c.hp + healRoll.total);
            return { ...c, hp: healedTotal, isDead: false, isAtDeathsDoor: false };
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
        } else if (kind === 'sleep' && target) {
          const res = applyDamageAndMorale(workingList, target.id, 0, { isSleep: true, isSaveFail: true });
          workingList = res.nextList;
          const snapshot = workingList.map((c) => ({ ...c }));
          const msg = `${dyingPrefix}${actor.name} teje las palabras de «${spName}». Un sopor sobrenatural envuelve a ${target.name}, que se desploma profundamente dormido.`;
          steps.push({
            narration: {
              title: `${actor.name} · ${spName}`,
              breakdown: msg,
              finalResult: `${target.name} cae dormido`,
              statusType: 'success',
              dice: [],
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
        } else if (kind === 'sleep' && !target) {
          const sleepRoll = rollDiceFormula('2d8');
          const msg = `${dyingPrefix}${actor.name} libera «${spName}» sobre el campo de batalla. El sopor mágico afecta hasta ${sleepRoll.total} Dados de Golpe (2d8) de criaturas en el área.`;
          steps.push({
            narration: {
              title: `${actor.name} · ${spName}`,
              breakdown: `${msg}\nÁrea (OSE): 2d8 = ${sleepRoll.total} DG afectados (el Árbitro aplica estado).`,
              finalResult: `${sleepRoll.total} DG dormidos`,
              statusType: 'success',
              dice: sleepRoll.rolls.map((r) => ({ faces: sleepRoll.faces, result: r })),
            },
            logText: `[CONJURO] ${msg}`,
            logCls: 'roll-msg',
            onPlay: () => {
              if (casterPeer) hostRef.current?.sendTo(casterPeer, { type: 'SPELL_CAST_CONFIRMED', payload: { spellName: spName } });
              markBotSpellSpent(casterPeer, spName);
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
          const msg = `${dyingPrefix}${actor.name} culmina su encantamiento y lanza «${spName}»${target ? ` sobre ${target.name}` : ''}.`;
          steps.push({
            narration: {
              title: `${actor.name} · ${spName}`,
              breakdown: msg,
              finalResult: 'Conjuro lanzado',
              statusType: 'success',
              dice: [],
            },
            logText: `[CONJURO] ${msg}`,
            logCls: 'roll-msg',
            onPlay: () => {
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
        const msg = `${actor.name} alza su símbolo sagrado e intenta expulsar a los muertos vivientes con firmeza.`;
        steps.push({
          narration: {
            title: `${actor.name} · Expulsar Muertos`,
            breakdown: `${msg}\nTirada: 2d6 (${d1} + ${d2}) = ${total}`,
            finalResult: `Resultado: ${total}`,
            statusType: 'neutral',
            dice: [{ faces: 6, result: d1 }, { faces: 6, result: d2 }],
          },
          logText: `[EXPULSAR MUERTOS] ${msg} (2d6 = ${total})`,
          logCls: 'roll-msg',
        });
        continue;
      }

      // 4. Flee / Retreat
      if (action?.type === 'flee' || decl?.type === 'flee') {
        workingList = workingList.map((c) => (c.id === actor.id ? { ...c, isFleeing: true } : c));
        const snapshot = workingList.map((c) => ({ ...c }));
        const msg = `${actor.name} da la espalda al combate y huye a toda prisa, perdiendo la cobertura de su escudo (+2 a los ataques enemigos).`;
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
        const msg = `${actor.name} retrocede con cautela manteniendo la guardia en alto (hasta medio movimiento, sin atacar).`;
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

      // 5. Melee / Missile Attack
      if (action && (action.type === 'melee' || action.type === 'missile')) {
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

        const coverBonus = target.coverLevel === 'partial' ? 2 : target.coverLevel === 'heavy' ? 4 : 0;
        const vulnerableTarget = target.isFleeing || target.autoRetreatBonus;
        const shieldLost = vulnerableTarget ? target.shieldBonus : 0;
        const targetAcAsc = target.ac + coverBonus - shieldLost;
        const vulnBonus = vulnerableTarget ? 2 : 0;
        const totalMod = atkBonus + rangeMod + vulnBonus;

        // Check & consume real monster ammunition / thrown weapon from lootItems
        let ammoNote = '';
        let ammoSnapshotNeeded = false;
        if (action.type === 'missile' && !actor.isPc) {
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

        for (let strike = 0; strike < atkCount; strike++) {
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
            const dmgClean = dmgFormula.replace(/\s*\(x(\d+)\)/i, '');
            const multMatch = dmgFormula.match(/\(x(\d+)\)/i);
            const mult = multMatch ? parseInt(multMatch[1], 10) : 1;
            const dmgRes = rollDiceFormula(dmgClean);
            const finalDmg = Math.max(1, dmgRes.total * mult);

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
            const fallLine = res.diedName ? `\n† ¡${res.diedName.toUpperCase()} CAE ABATIDO AL SUELO!` : '';
            const msg = `${opener}, causando ${finalDmg} PG de daño${woundLine}.${res.diedName ? ` ¡${res.diedName} cae abatido al suelo!` : ''}`;
            steps.push({
              narration: {
                title: `${actor.name}${strikeSuffix} → ${target.name}`,
                breakdown: `¡IMPACTO! ${opener}, causando ${finalDmg} PG de daño${woundLine}.${fallLine}\nAtaque: ${modDetail}\nDaño: ${dmgFormula} = ${finalDmg}`,
                finalResult: res.diedName
                  ? `† ¡${res.diedName.toUpperCase()} CAE ABATIDO! (${finalDmg} PG de daño)`
                  : `¡IMPACTO! ${finalDmg} PG de daño${wound && wound.severity !== 'none' ? ` · ${wound.label}` : ''}`,
                statusType: 'failure',
                dice: [{ faces: 20, result: d20 }, ...dmgRes.rolls.map((r) => ({ faces: dmgRes.faces, result: r }))],
              },
              logText: `[IMPACTO] ${msg} (${modDetail})`,
              logCls: 'roll-msg',
              nextList: snapshot,
              onPlay: () => {
                res.sideEffects.forEach((fn) => fn());
              },
            });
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

      const anyRemainingSlow = finalWorking.some((c) => !c.isDead && c.hp > 0 && c.plannedAction?.isSlowWeapon);

      const finishRoundAndBleed = (currList: Combatant[]) => {
        let nextList = currList;
        if (editionRef.current === '2026' && houseRules2026Ref.current.deathsDoor) {
          nextList = currList.map((c) => {
            if (c.isPc && !c.isDead && c.hp <= 0 && c.hp > -10) {
              const nextHp = c.hp - 1;
              const died = nextHp <= -10;
              if (c.peerId) {
                hostRef.current?.sendTo(c.peerId, { type: 'APPLY_HP_DELTA', payload: { newHp: nextHp } });
                if (died) hostRef.current?.sendTo(c.peerId, { type: 'PC_DEATH', payload: {} });
              }
              addLog(
                died
                  ? `[MUERTE] ${c.name} alcanza -10 PG por hemorragia y muere.`
                  : `[DESANGRAMIENTO] ${c.name} pierde 1 PG al borde de la muerte (${nextHp} PG).`,
                'alert-msg'
              );
              return { ...c, hp: nextHp, isDead: died, isAtDeathsDoor: !died };
            }
            return c;
          });
        }
        hostRef.current?.broadcast({ type: 'ROUND_END_ADVANCE', payload: { rounds: 1 } });
        const nextRoundNum = currentRoundSnapshot + 1;
        addLog(`[FIN DE ASALTO ${currentRoundSnapshot}] Comienza el Asalto ${nextRoundNum}: se reinician movimientos y acciones; se volverá a tirar Iniciativa.`, 'sys-msg');
        openDeclarationsPhase(nextRoundNum, nextList);
      };

      if (sideToResolve === 'both') {
        if (anyRemainingSlow || anySlowDeferred) {
          setActiveSide(null);
          setCombatPhase('slow_resolution');
          addLog(`[ASALTO ${currentRoundSnapshot} · SIMULTÁNEO] Fase final: Armas Lentas pendientes de resolver.`, 'sys-msg');
        } else {
          finishRoundAndBleed(finalWorking);
        }
        return;
      }

      if (currentPhaseSnapshot === 'side1_input') {
        if (isSurpriseSingleTurn) {
          // Only the surprising side acted in the free surprise round
          if (anyRemainingSlow || anySlowDeferred) {
            setActiveSide(null);
            setCombatPhase('slow_resolution');
            addLog(`[ASALTO ${currentRoundSnapshot} · SORPRESA] Fase final: Armas Lentas pendientes.`, 'sys-msg');
          } else {
            finishRoundAndBleed(finalWorking);
          }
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
        if (anyRemainingSlow || anySlowDeferred) {
          setActiveSide(null);
          setCombatPhase('slow_resolution');
          addLog(`[ASALTO ${currentRoundSnapshot}] Fase final: Armas Lentas pendientes de resolver.`, 'sys-msg');
        } else {
          finishRoundAndBleed(finalWorking);
        }
      } else if (currentPhaseSnapshot === 'slow_resolution') {
        finishRoundAndBleed(finalWorking);
      }
    };

    if (steps.length === 0) {
      addLog(`[ASALTO ${currentRoundSnapshot}] Ninguna acción declarada para este bando.`, 'sys-msg');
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
    const rep = combatantsRef.current.find((c) => !c.isPc && !c.isDead && c.name.replace(/\s*\d+$/, '').trim() === baseType);
    const targetMorale = rep?.morale || 7;
    const d1 = Math.floor(Math.random() * 6) + 1;
    const d2 = Math.floor(Math.random() * 6) + 1;
    const total = d1 + d2;
    const stays = total <= targetMorale;
    if (!stays) {
      setCombatants((prev) =>
        prev.map((c) => (!c.isPc && !c.isDead && c.name.replace(/\s*\d+$/, '').trim() === baseType ? { ...c, isFleeing: true } : c))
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
        const nextCal: GridCalibration = {
          ...gridCal,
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
        };
        setGridCal(nextCal);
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
    setGridCal({ ...DEFAULT_GRID, scaleFeet: gridCal.scaleFeet });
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
    broadcastNarrative({
      title: `ENCUENTRO: ${tbl.title}`,
      breakdown: picked.roll ? `Entrada ${picked.roll}` : 'Tabla de zona',
      finalResult: picked.text,
      statusType: 'neutral',
      dice: [],
    });
  };

  const loadModuleMapEntry = (mapEntry: ParsedMapEntry) => {
    const img = new Image();
    img.onload = () => {
      const nw = img.naturalWidth || mapEntry.calibration?.naturalWidth || 800;
      const nh = img.naturalHeight || mapEntry.calibration?.naturalHeight || 520;
      const cw = mapEntry.calibration?.cellWidthPx || 40;
      const ch = mapEntry.calibration?.cellHeightPx || 40;
      setGridCal((p) => ({
        ...p,
        url: mapEntry.url,
        playerUrl: mapEntry.calibration?.playerUrl,
        naturalWidth: nw,
        naturalHeight: nh,
        gridColumns: mapEntry.calibration?.gridColumns || Math.max(8, Math.round(nw / cw)),
        gridRows: mapEntry.calibration?.gridRows || Math.max(6, Math.round(nh / ch)),
        cellWidthPx: cw,
        cellHeightPx: ch,
        originOffsetX: mapEntry.calibration?.originOffsetX ?? 0,
        originOffsetY: mapEntry.calibration?.originOffsetY ?? 0,
        scaleFeet: mapEntry.calibration?.scaleFeet ?? 10,
        snapToGrid: mapEntry.calibration?.snapToGrid ?? true,
        showGrid: mapEntry.calibration?.showGrid ?? true,
        walls: mapEntry.calibration?.walls ? [...mapEntry.calibration.walls] : [],
        collisionShapes: mapEntry.calibration?.collisionShapes ? [...mapEntry.calibration.collisionShapes] : [],
      }));
      setSnippet(null);
      setDmMapView('marked');
      addLog(`[MAPA DE MÓDULO] "${mapEntry.title}" cargado en tablero táctico.`, 'sys-msg');
    };
    img.src = mapEntry.url;
  };

  const loadQuickstartAdventure = () => {
    setParsedModule(QUICKSTART_ADVENTURE_MODULE);
    setOpenRooms({ area_1: true });
    setCollapsedChapters({});
    setActiveZoneId('qs_general');
    if (QUICKSTART_ADVENTURE_MODULE.maps.length > 0 && !gridCal.url) {
      loadModuleMapEntry(QUICKSTART_ADVENTURE_MODULE.maps[0]);
    }
    addLog(`[MÓDULO PRECARGADO] "${QUICKSTART_ADVENTURE_MODULE.title}" listo para jugar (2 mapas, 20 áreas, tabla de encuentros y monstruos).`, 'sys-msg');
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
    if (connected.length === 0) {
      setDialog({ title: 'SIN JUGADORES', message: 'No hay jugadores conectados para repartir PX.', mode: 'alert' });
      return;
    }
    const totalXp = Math.max(0, Number(xpMonsters) || 0) + Math.max(0, Number(xpTreasure) || 0);
    if (totalXp <= 0) {
      setDialog({ title: 'PX VACÍO', message: 'Introduce PX por monstruos o monedas de tesoro recuperado.', mode: 'alert' });
      return;
    }

    const units = connected.reduce((acc, p) => acc + (xpRetainersHalf && p.isRetainer ? 0.5 : 1), 0);
    const fullShare = Math.floor(totalXp / Math.max(1, units));

    connected.forEach((p) => {
      const share = xpRetainersHalf && p.isRetainer ? Math.floor(fullShare / 2) : fullShare;
      hostRef.current?.sendTo(p.peerId, { type: 'GIVE_XP', payload: { amount: share } });
    });

    addLog(`[PX GRUPAL] Repartidos ${totalXp} PX totales (${fullShare} PX por PJ completo).`, 'sys-msg');
    setXpMonsters(0);
    setXpTreasure(0);
    setDefeatedXpPool(0);
  };

  const saveCampaignJson = () => {
    const payload = {
      version: 'ose-vtt-2026',
      room: roomInput,
      masterClock,
      combatants,
      groundItems,
      gridCal,
      favoriteLists,
      logs: logs.slice(0, 60),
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
        if (Array.isArray(d.combatants)) setCombatants(d.combatants);
        if (Array.isArray(d.groundItems)) setGroundItems(d.groundItems);
        if (d.gridCal) setGridCal(d.gridCal);
        if (d.favoriteLists) setFavoriteLists(d.favoriteLists);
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
  const unrevealedCount = combatants.filter((c) => !c.isPc && !c.isRevealed).length;
  const activeFavPool = useMemo(() => {
    if (activeFavList !== 'all' && favoriteLists[activeFavList]) {
      const setNames = new Set(favoriteLists[activeFavList].monsters);
      return BESTIARIO.filter((m) => setNames.has(m.nombre));
    }
    return BESTIARIO;
  }, [activeFavList, favoriteLists]);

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
  const fullSheetPlayerObj = fullSheetPeerId ? players[fullSheetPeerId] || null : null;
  const lootMonsterObj = lootModalMonsterId ? combatants.find((c) => c.id === lootModalMonsterId) || null : null;
  const spellMonsterObj = monsterSpellsModalId ? combatants.find((c) => c.id === monsterSpellsModalId) || null : null;
  const targetPickMonsterObj = monsterTargetPickId ? combatants.find((c) => c.id === monsterTargetPickId) || null : null;

  const livingPcsForDecl = combatants.filter((c) => c.isPc && !c.isDead && c.hp > 0);
  const pendingDeclPcs = livingPcsForDecl.filter((c) => !(c.peerId && playerDecls[c.peerId]));
  const activeTurnPcs = combatants.filter(
    (c) => c.isPc && !c.isDead && c.hp > 0 && !c.isAsleep && !c.isParalyzed && !c.isPetrified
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

          <p className="italic text-center mt-5 mb-10">Inicia una sala P2P para que los jugadores se conecten.</p>

          <div className="flex-col gap-8" style={{ width: '100%' }}>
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
              INICIAR SESIÓN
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
      </div>
    );
  }

  return (
    <>
      {/* BANNER DESTACADO PARA TIRADAS DE LOS PJ */}
      {rollBanner && (
        <div id="dm-roll-notification-banner" onClick={() => setRollBanner(null)}>
          <div className="roll-banner-content">
            <div className="flex justify-between align-center border-bottom pb-3 mb-4">
              <span className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '1.15rem' }}>
                {rollBanner.charName.toUpperCase()}
              </span>
              <span className="trait-badge" style={{ background: 'var(--surface-dark)' }}>
                {rollBanner.title}
              </span>
            </div>
            <div style={{ fontSize: '0.95rem', marginBottom: '4px' }}>{rollBanner.breakdown}</div>
            <div className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '1.5rem' }}>
              {rollBanner.finalResult}
            </div>
            <div className="italic text-muted mt-2" style={{ fontSize: '0.7rem' }}>
              Pulsa para cerrar
            </div>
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
            <div className="field-label">SALA</div>
            <div className="field-input">
              <input type="text" value={roomInput} readOnly style={{ fontWeight: 'bold' }} />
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
                  setCombatants((prev) => prev.filter((c) => c.isPc));
                  setCombatActive(false);
                  setCombatPhase('idle');
                  setGroundItems([]);
                  setMasterClock({ day: 1, hour: 8, minute: 0, fatigue: 0, encounterCounter: 0 });
                  setLogs([{ id: 'reset', time: '--:--', text: '[SISTEMA] Nueva partida iniciada.', cls: 'sys-msg' }]);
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
                },
              })
            }
          >
            ENVIAR MENSAJE CONJUNTO AL GRUPO
          </button>
          <button type="button" className="btn-rest" style={{ background: 'var(--surface-dark)', padding: '10px 12px', fontSize: '0.82rem' }} onClick={() => setShowSettingsModal(true)} title="Ajustes del Árbitro">
            Ajustes
          </button>
        </div>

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
                      <span style={{ fontSize: '0.68rem', color: '#ccc' }}>
                        CA {acVal} · {p.speedFeet}’ · {p.weightMo}mo
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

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
                    setCombatants((prev) => prev.filter((c) => c.isPc).map((c) => ({
                      ...c,
                      hasActed: false,
                      movedThisTurn: false,
                      plannedAction: null,
                      damageTakenThisRound: 0,
                      saveFailedThisRound: false,
                      autoRetreatBonus: false,
                      isFleeing: false,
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
                    setActiveSide(null);
                    setActiveActorId(null);
                    setSelectedTargetId(null);
                    setMoveModeActive(false);
                    setSpawnBandActive(false);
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
          <div className="grid-toolbar flex justify-between align-center flex-wrap gap-4">
            <div className="flex align-center gap-4">
              <span className="bold" style={{ fontSize: '0.75rem' }}>
                ESCALA:
              </span>
              <select
                className="dm-select"
                style={{ minHeight: '32px', fontSize: '0.8rem', padding: '2px 6px' }}
                value={gridCal.scaleFeet}
                onChange={(e) => setGridCal((p) => ({ ...p, scaleFeet: parseInt(e.target.value, 10) || 10 }))}
              >
                <option value={10}>10 pies / celda (Mazmorra OSE)</option>
                <option value={5}>5 pies / celda (Táctico)</option>
                <option value={30}>10 yardas / celda (Exterior)</option>
              </select>
            </div>
            <div className="grid-toolbar-actions flex gap-4 align-center flex-wrap">
              <label className="dm-unlock-checkbox" title="Protege los tokens de los PJ contra arrastres accidentales.">
                <input type="checkbox" checked={lockPcTokens} onChange={(e) => setLockPcTokens(e.target.checked)} />
                <span>Bloquear tokens PJ</span>
              </label>
              {parsedModule && parsedModule.maps.length > 0 && (
                <select
                  className="dm-select"
                  style={{ minHeight: '32px', fontSize: '0.8rem', padding: '2px 6px' }}
                  onChange={(e) => {
                    const url = e.target.value;
                    if (!url) return;
                    const entry = parsedModule.maps.find((m) => m.url === url);
                    if (entry) loadModuleMapEntry(entry);
                  }}
                >
                  <option value="">Mapas del Módulo...</option>
                  {parsedModule.maps.map((m, i) => (
                    <option key={i} value={m.url}>
                      {m.title}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                className="btn-action clickable btn-small"
                style={{ fontSize: '0.78rem', padding: '6px 8px' }}
                onClick={() => {
                  if (!gridCal.url) {
                    setDialog({ title: 'SIN MAPA CARGADO', message: 'Carga primero una imagen JPG/PNG para calibrar la cuadrícula.', mode: 'alert' });
                    return;
                  }
                  setCanvasModalMode('calibrate');
                }}
              >
                Calibrar Grid
              </button>
              <button
                type="button"
                className="btn-action clickable btn-small"
                style={{ fontSize: '0.78rem', padding: '6px 8px', background: '#0056b3', color: '#fff' }}
                onClick={() => {
                  if (!gridCal.url) {
                    setDialog({ title: 'SIN MAPA CARGADO', message: 'Carga primero una imagen JPG/PNG para usar el pincel/recorte.', mode: 'alert' });
                    return;
                  }
                  setCanvasModalMode('brush');
                }}
              >
                Pincel / Niebla
              </button>
              <button
                type="button"
                className="btn-action clickable btn-small"
                style={{ fontSize: '0.78rem', padding: '6px 8px', background: '#c2410c', color: '#fff' }}
                onClick={() => {
                  if (!gridCal.url) {
                    setDialog({ title: 'SIN MAPA CARGADO', message: 'Carga primero una imagen JPG/PNG para editar paredes y zonas intransitables.', mode: 'alert' });
                    return;
                  }
                  setCanvasModalMode('walls');
                }}
                title="Dibujar paredes y zonas transitables o intransitables"
              >
                Editar Mapa
              </button>
              <button type="button" className="btn-action clickable btn-small" style={{ fontSize: '0.78rem', padding: '6px 8px' }} onClick={() => gridFileRef.current?.click()}>
                Cargar JPG
              </button>
              <input ref={gridFileRef} type="file" accept="image/*" style={{ display: 'none' }} onChange={handleLoadGridFile} />
              <button
                type="button"
                className="btn-action clickable btn-small"
                style={{ fontSize: '0.78rem', padding: '6px 8px', background: '#555', color: '#fff' }}
                onClick={resetGridBackground}
              >
                Sin mapa
              </button>
              <button
                type="button"
                className="btn-action clickable btn-small"
                style={{ fontSize: '0.78rem', padding: '6px 8px', background: '#4a148c', color: '#fff' }}
                onClick={() => setShowCoverModal(true)}
              >
                Cobertura
              </button>
              {gridCal.playerUrl && (
                <button
                  type="button"
                  role="switch"
                  aria-checked={dmMapView === 'marked'}
                  className="clickable"
                  onClick={() => setDmMapView((v) => (v === 'marked' ? 'clean' : 'marked'))}
                  title="Alternar vista del Árbitro entre mapa con marcas y versión limpia (los jugadores siempre ven la versión sin marcas)"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '4px 9px',
                    borderRadius: '999px',
                    border: `1.5px solid ${dmMapView === 'marked' ? '#991b1b' : '#164e29'}`,
                    background: dmMapView === 'marked' ? '#fef2f2' : '#f0fdf4',
                    color: dmMapView === 'marked' ? '#7f1d1d' : '#14532d',
                    fontFamily: 'var(--font-heading)',
                    fontSize: '0.76rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                    letterSpacing: '0.02em',
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      position: 'relative',
                      width: '30px',
                      height: '16px',
                      borderRadius: '999px',
                      background: dmMapView === 'marked' ? '#991b1b' : '#164e29',
                      display: 'inline-block',
                      flexShrink: 0,
                      transition: 'background 0.15s ease',
                    }}
                  >
                    <span
                      style={{
                        position: 'absolute',
                        top: '2px',
                        left: dmMapView === 'marked' ? '16px' : '2px',
                        width: '12px',
                        height: '12px',
                        borderRadius: '50%',
                        background: '#ffffff',
                        transition: 'left 0.15s ease',
                      }}
                    />
                  </span>
                  <span>{dmMapView === 'marked' ? 'Marcas DM' : 'Sin marcas'}</span>
                </button>
              )}
            </div>
          </div>

          <BattlemapCanvas
            role="dm"
            calibration={gridCal}
            combatants={combatants}
            groundItems={groundItems}
            activeCombatantId={activeActorId}
            selectedTargetId={selectedTargetId}
            lockPlayerTokens={lockPcTokens}
            canMove={moveModeActive}
            moveModeActive={moveModeActive}
            spawnBandActive={spawnBandActive}
            snippet={snippet}
            dmMapView={dmMapView}
            onSelectToken={(id) => {
              const clicked = combatants.find((c) => c.id === id);
              if (!clicked) return;
              // If active monster is waiting for target and user clicked a PC token
              if (activeActorId) {
                const actor = combatants.find((c) => c.id === activeActorId);
                if (actor && !actor.isPc && clicked.isPc && !clicked.isDead) {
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
              setActiveActorId((prev) => (prev === id ? null : id));
              setMoveModeActive(false);
            }}
            onMoveToken={(id, nx, ny) => {
              const inActiveTurn = combatActive && (combatPhaseRef.current === 'side1_input' || combatPhaseRef.current === 'side2_input');
              setCombatants((prev) => {
                const mover = prev.find((c) => c.id === id);
                if (!mover) return prev;
                const fromKey = getCellCoords(mover.x, mover.y, gridCal).key;
                const toKey = getCellCoords(nx, ny, gridCal).key;
                if (fromKey === toKey) return prev;
                const blocker = !mover.isDead && mover.hp > 0 ? isCellOccupiedByLiving(prev, mover.id, nx, ny, gridCal) : null;
                if (blocker) {
                  addLog(`[CASILLA OCUPADA] ${mover.name} no puede ocupar la misma casilla que ${blocker.name}.`, 'alert-msg');
                  return prev;
                }
                if (!mover.isDead && isMoveBlockedByMap(mover.x, mover.y, nx, ny, gridCal)) {
                  addLog(`[OBSTÁCULO] ${mover.name} no puede atravesar una pared o zona intransitable.`, 'alert-msg');
                  return prev;
                }
                if (inActiveTurn && !mover.isDead) {
                  const startX = typeof mover.roundStartX === 'number' ? mover.roundStartX : mover.x;
                  const startY = typeof mover.roundStartY === 'number' ? mover.roundStartY : mover.y;
                  const allowedMov = Math.max(0, mover.movementRemaining + mover.movementSpentThisRound);
                  const distFromStart = getChebyshevFeet({ x: startX, y: startY }, { x: nx, y: ny }, gridCal);
                  if (distFromStart > allowedMov + 1) {
                    addLog(
                      `[MOVIMIENTO EXCEDIDO] ${mover.name} intentó colocarse a ${distFromStart}’ de su posición inicial (máx ${allowedMov}’).`,
                      'alert-msg'
                    );
                    return prev;
                  }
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
              const moveMap = new Map(moves.map((m) => [m.id, m]));
              setCombatants((prev) =>
                prev.map((c) => {
                  const nextPos = moveMap.get(c.id);
                  if (!nextPos) return c;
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
                })
              );
              addLog(`[GRUPO MOVIDO] ${moves.length} tokens reubicados en formación por el Árbitro.`, 'sys-msg');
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
            const visibleList = combatants.filter(
              (c) => !c.isPc || !(c.peerId && players[c.peerId]) || c.isDead || c.hp <= 0 || Boolean(c.isAtDeathsDoor)
            );
            if (visibleList.length === 0) {
              return (
                <div className="text-center italic text-muted" style={{ padding: '12px', border: '1px dashed #ccc' }}>
                  No hay enemigos, PNJ ni personajes abatidos en la lista. Las fichas activas de los PJ están arriba.
                </div>
              );
            }
            return visibleList.map((c) => {
              const isSelected = activeActorId === c.id;
              const acDisp = settings.acSystem === 'asc' ? c.ac : 19 - c.ac;
              const coverTag = c.coverLevel !== 'none' ? ` · Cob:${c.coverLevel}` : '';
              return (
                <div key={c.id} className="combat-item" style={c.isDead || c.hp <= 0 ? { borderColor: '#b71c1c', background: '#fff5f5' } : undefined}>
                  <div className={`combat-row ${isSelected ? 'combat-row-selected' : ''}`}>
                    <div className="combat-row-header">
                      <div className="flex align-center gap-4">
                        {!c.isPc && (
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
                        <span
                          className="combat-row-name"
                          style={{ cursor: 'pointer', color: c.isDead || c.hp <= 0 ? '#b71c1c' : c.isPc ? '#0056b3' : '#b71c1c', textDecoration: c.isDead ? 'line-through' : 'none' }}
                          onClick={() => {
                            setActiveActorId(isSelected ? null : c.id);
                            setMoveModeActive(false);
                          }}
                        >
                          {c.isDead || c.hp <= 0 ? '† ' : ''}{c.name}{c.isAtDeathsDoor ? ' [MORIBUNDO]' : c.isDead ? ' [ABATIDO]' : ''}{c.isFleeing ? ' [HUYE]' : ''}{c.isAsleep ? ' [DORM.]' : ''}{c.isParalyzed ? ' [PARAL.]' : ''}
                        </span>
                      </div>

                      <div className="combat-row-header-right">
                        <span className="combat-row-badge">CA {acDisp}{coverTag}</span>
                        <span className="combat-row-badge" style={{ background: '#444' }}>
                          MV {c.movementRemaining}/{c.movementTotal}’
                        </span>
                        {!c.isPc && (
                          <span className="combat-row-badge" style={{ background: '#333' }}>
                            BA {OSE.fS(c.thac0Bonus)} · ML {c.morale}
                          </span>
                        )}
                        {c.fullStats?.ts && <span className="combat-row-saves">{c.fullStats.ts}</span>}
                      </div>
                    </div>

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
                        <button
                          type="button"
                          className="combat-row-btn"
                          style={{ background: isSelected && moveModeActive ? '#0056b3' : '#fff', color: isSelected && moveModeActive ? '#fff' : '#000' }}
                          onClick={() => {
                            setActiveActorId(c.id);
                            setMoveModeActive((m) => (activeActorId === c.id ? !m : true));
                          }}
                        >
                          Mover
                        </button>
                        {!c.isPc && !c.isDead && (
                          <button
                            type="button"
                            className="combat-row-btn"
                            onClick={() => setMonsterTargetPickId(c.id)}
                          >
                            {c.plannedAction?.targetName ? c.plannedAction.targetName.slice(0, 8) : 'Atacar'}
                          </button>
                        )}
                        {!c.isPc && (
                          <>
                            <button type="button" className="combat-row-icon combat-row-icon-spell" title="Conjuros" onClick={() => setMonsterSpellsModalId(c.id)}>
                              M
                            </button>
                            <button type="button" className="combat-row-icon combat-row-icon-loot" title="Equipo y botín" onClick={() => setLootModalMonsterId(c.id)} style={{ fontWeight: 'bold' }}>
                              $
                            </button>
                            <button type="button" className="combat-row-btn" onClick={() => setMonsterInfoModal(c)}>
                              Info
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          className="combat-row-btn-close"
                          onClick={() => setCombatants((prev) => prev.filter((x) => x.id !== c.id))}
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {!c.isPc && c.attacks.length > 0 && !c.isDead && (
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
                      </div>
                    )}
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

        <div className="flex align-center gap-5 mb-5 border padding-4 bg-light">
          <span className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)', flexShrink: 0 }}>
            LISTA ACTIVA:
          </span>
          <select
            className="dm-select flex-1"
            style={{ minHeight: '28px', fontSize: '0.85rem', padding: '1px 4px' }}
            value={activeFavList}
            onChange={(e) => setActiveFavList(e.target.value)}
          >
            {Object.entries(favoriteLists).map(([k, v]) => (
              <option key={k} value={k}>
                {v.name}
              </option>
            ))}
          </select>
        </div>

        <input
          type="text"
          value={bestiarySearch}
          onChange={(e) => setBestiarySearch(e.target.value)}
          placeholder="Buscar criatura por nombre..."
          className="notes-area border mb-5"
          style={{ padding: '6px', fontFamily: 'var(--font-heading)', fontSize: '0.95rem' }}
        />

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
                      catMons.map((m) => (
                        <div key={m.nombre} className="monster-entry-row">
                          <span style={{ fontWeight: 'bold', fontSize: '0.9rem', flex: 1 }}>{m.nombre}</span>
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
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>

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
              <div className="border padding-6 bg-white flex-col gap-3">
                <div>
                  <h3 style={{ margin: 0 }}>{parsedModule.title}</h3>
                  <div className="italic text-muted" style={{ fontSize: '0.8rem' }}>
                    {parsedModule.subtitle}
                  </div>
                </div>
                <div className="flex gap-3 flex-wrap pt-2 border-top align-center">
                  <span className="bold" style={{ fontSize: '0.78rem' }}>Mapas listos:</span>
                  {parsedModule.maps.map((mp, idx) => (
                    <button
                      key={idx}
                      type="button"
                      className="spell-link-btn"
                      style={gridCal.url === mp.url ? { background: '#111', color: '#fff' } : undefined}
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
                                {rm.monsters.map((mm, idx) => (
                                  <button
                                    key={idx}
                                    type="button"
                                    className="btn-action clickable btn-small"
                                    onClick={() => {
                                      const match = mm.bestiary || BESTIARIO.find((b) => stripAccents(b.nombre) === stripAccents(mm.name));
                                      if (match) {
                                        addBestiaryMonsterToCombat(match, {
                                          fixedHp: mm.fixedHp,
                                          extraLoot: mm.loot,
                                          isLeader: mm.isLeader,
                                        });
                                      } else {
                                        setCustomMon((p) => ({ ...p, name: mm.name, hp: String(mm.hp), ac: mm.ac }));
                                        setShowCustomMonsterModal(true);
                                      }
                                    }}
                                  >
                                    + {mm.name} ({mm.hp} PG)
                                  </button>
                                ))}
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
                                        const img = new Image();
                                        img.onload = () => {
                                          const nw = img.naturalWidth || 800;
                                          const nh = img.naturalHeight || 520;
                                          setGridCal((p) => ({
                                            ...p,
                                            url: h.url,
                                            naturalWidth: nw,
                                            naturalHeight: nh,
                                            gridColumns: Math.max(8, Math.round(nw / 40)),
                                            gridRows: Math.max(6, Math.round(nh / 40)),
                                            cellWidthPx: 40,
                                            cellHeightPx: 40,
                                            originOffsetX: 0,
                                            originOffsetY: 0,
                                          }));
                                          setSnippet(null);
                                          addLog(`[MAPA DE MÓDULO] "${h.title}" cargado en tablero táctico.`, 'sys-msg');
                                        };
                                        img.src = h.url;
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

      {/* BOTÓN FLOTANTE IZQUIERDO: LANZAR ENEMIGOS / FINALIZAR TURNO */}
      {(combatActive || unrevealedCount > 0) && (
        <div className="fab-left-container" id="dm-fab-left-container">
          {unrevealedCount > 0 && (
            <HexD20Button
              id="fab-dm-launch-enemies"
              tone="launch"
              compact={combatActive}
              label={combatActive ? 'REFUERZOS' : 'LANZAR'}
              sublabel={combatActive ? `+${unrevealedCount}` : `${unrevealedCount} enem.`}
              title="Abrir preparación y lanzar enemigos al mapa"
              onClick={() => setShowStagingModal(true)}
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

              {(selectedPlayerObj.torchActive || selectedPlayerObj.lanternActive || (selectedPlayerObj.effects && selectedPlayerObj.effects.length > 0) || selectedPlayerObj.isAsleep) && (
                <div className="flex gap-4 flex-wrap" style={{ fontSize: '0.72rem' }}>
                  {selectedPlayerObj.torchActive && (
                    <span className="trait-badge" style={{ margin: 0, background: '#e65100' }}>
                      Antorcha: {selectedPlayerObj.torchTurns || 0}/6T
                    </span>
                  )}
                  {selectedPlayerObj.lanternActive && (
                    <span className="trait-badge" style={{ margin: 0, background: '#b8860b' }}>
                      Linterna: {selectedPlayerObj.lanternTurns || 0}/24T
                    </span>
                  )}
                  {selectedPlayerObj.isAsleep && (
                    <span className="trait-badge" style={{ margin: 0, background: '#4a148c' }}>
                      Durmiendo ({selectedPlayerObj.sleepTurnsLeft || 1}T)
                    </span>
                  )}
                  {(selectedPlayerObj.effects || []).map((ef) => (
                    <span key={ef.id} className="trait-badge" style={{ margin: 0, background: ef.type === 'debuff' ? '#880000' : '#1b5e20' }}>
                      {ef.name}
                    </span>
                  ))}
                </div>
              )}

              <div className="flex gap-4">
                {[-5, -1, 1, 5].map((delta) => (
                  <button
                    key={delta}
                    type="button"
                    className="hp-btn flex-1"
                    onClick={() => {
                      const prevHp = selectedPlayerObj.hp;
                      const nextHp = Math.max(-10, Math.min(selectedPlayerObj.maxHp, prevHp + delta));
                      hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'APPLY_HP_DELTA', payload: { newHp: nextHp } });
                      syncBotPlayerHp(selectedPlayerObj.peerId, nextHp);
                      const nowDead = nextHp <= 0;
                      if (prevHp > 0 && nowDead) {
                        hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'PC_DEATH', payload: {} });
                      } else if (prevHp <= 0 && nextHp > 0) {
                        hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'PC_REVIVED', payload: { newHp: nextHp } });
                      }
                      setPlayers((prev) => ({
                        ...prev,
                        [selectedPlayerObj.peerId]: { ...selectedPlayerObj, hp: nextHp },
                      }));
                      setCombatants((prev) =>
                        prev.map((c) =>
                          c.peerId === selectedPlayerObj.peerId
                            ? { ...c, hp: nextHp, isDead: nowDead, isAtDeathsDoor: nextHp <= 0 && nextHp > -10 }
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
                      hostRef.current?.sendTo(selectedPlayerObj.peerId, {
                        type: 'GIVE_ITEM',
                        payload: { name: pGiveItemName.trim(), weight: pGiveItemWeight },
                      });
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
                      hostRef.current?.sendTo(selectedPlayerObj.peerId, {
                        type: 'GIVE_ITEM',
                        payload: { asCoinsMo: pGiveCoinsMo, coinType: pGiveCoinType },
                      });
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
                    setPlayers((prev) => ({
                      ...prev,
                      [selectedPlayerObj.peerId]: { ...selectedPlayerObj, isAsleep: true, sleepTurnsLeft: 1 },
                    }));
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
                      setPlayers((prev) => ({
                        ...prev,
                        [selectedPlayerObj.peerId]: { ...selectedPlayerObj, hp: 1 },
                      }));
                      setCombatants((prev) =>
                        prev.map((c) => (c.peerId === selectedPlayerObj.peerId ? { ...c, hp: 1, isDead: false } : c))
                      );
                      addLog(`[DM → ${selectedPlayerObj.name}] Revivido a 1 PG.`, 'sys-msg');
                    }}
                  >
                    Revivir (1 PG)
                  </button>
                )}
              </div>

              <div className="flex gap-4 mt-2">
                <button
                  type="button"
                  className="btn-action flex-1"
                  style={{ justifyContent: 'center' }}
                  onClick={() => {
                    setFullSheetPeerId(selectedPlayerObj.peerId);
                    setSelectedPlayerPeerId(null);
                  }}
                >
                  Ver Ficha Completa
                </button>
                <button
                  type="button"
                  className="btn-action btn-danger"
                  onClick={() => {
                    hostRef.current?.sendTo(selectedPlayerObj.peerId, { type: 'KICK', payload: { reason: 'Expulsado por el Árbitro.' } });
                    setPlayers((prev) => {
                      const next = { ...prev };
                      delete next[selectedPlayerObj.peerId];
                      return next;
                    });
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

      {/* MODAL: FICHA COMPLETA DE PJ */}
      {fullSheetPlayerObj && (
        <div className="modal-overlay" onClick={(e) => e.target === e.currentTarget && setFullSheetPeerId(null)}>
          <div className="modal-content" style={{ maxWidth: '440px', maxHeight: '88vh' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>FICHA: {fullSheetPlayerObj.name.toUpperCase()}</h3>
              <button type="button" className="btn-delete" onClick={() => setFullSheetPeerId(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', fontSize: '0.85rem' }}>
              <div>
                <strong>Clase y Nivel:</strong> {fullSheetPlayerObj.charClass.toUpperCase()} Nv {fullSheetPlayerObj.level}
              </div>
              <div>
                <strong>PG:</strong> {fullSheetPlayerObj.hp}/{fullSheetPlayerObj.maxHp} | <strong>CA:</strong> {fullSheetPlayerObj.acAsc} [{fullSheetPlayerObj.acDesc}]
              </div>
              <div>
                <strong>Salvaciones:</strong> {fullSheetPlayerObj.saves} | <strong>BA:</strong> {OSE.fS(fullSheetPlayerObj.ba)}
              </div>
              <div>
                <strong>Movimiento:</strong> {fullSheetPlayerObj.speedFeet}’ | <strong>Carga Total:</strong> {fullSheetPlayerObj.weightMo} mo
              </div>
              {fullSheetPlayerObj.savedSnapshot && (
                <div className="border padding-4 bg-light mt-4">
                  <strong>Atributos:</strong> FUE {fullSheetPlayerObj.savedSnapshot.abilities.fue}, INT {fullSheetPlayerObj.savedSnapshot.abilities.int}, SAB{' '}
                  {fullSheetPlayerObj.savedSnapshot.abilities.sab}, DES {fullSheetPlayerObj.savedSnapshot.abilities.des}, CON{' '}
                  {fullSheetPlayerObj.savedSnapshot.abilities.con}, CAR {fullSheetPlayerObj.savedSnapshot.abilities.car}
                </div>
              )}
              <div className="border-top pt-4 mt-4">
                <strong>Equipo ({fullSheetPlayerObj.inventory?.length || 0}):</strong>
                <div className="flex-col gap-2 mt-2">
                  {(fullSheetPlayerObj.inventory || []).map((eq, idx) => (
                    <div key={idx} className="flex justify-between align-center border-bottom pb-2">
                      <span>
                        {eq.n} ({eq.w} mo)
                      </span>
                      <button
                        type="button"
                        className="btn-delete"
                        onClick={() => hostRef.current?.sendTo(fullSheetPlayerObj.peerId, { type: 'TAKE_ITEM', payload: { index: idx } })}
                        title="Retirar objeto"
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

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
                  <label className="bold" style={{ fontSize: '0.75rem' }}>MOVIMIENTO (pies/asalto):</label>
                  <input type="number" className="dm-input" value={customMon.move} min={0} onChange={(e) => setCustomMon((p) => ({ ...p, move: parseInt(e.target.value, 10) || 40 }))} />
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

              <button type="button" className="btn-action clickable" style={{ width: '100%', justifyContent: 'center', padding: '8px', marginTop: '6px', background: '#1b5e20', color: '#fff' }} onClick={submitCustomMonster}>
                AÑADIR AL COMBATE
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SELECTOR DE OBJETIVO DEL MONSTRUO */}
      {targetPickMonsterObj && (
        <div className="modal-overlay" style={{ zIndex: 100018 }} onClick={(e) => e.target === e.currentTarget && setMonsterTargetPickId(null)}>
          <div className="modal-content" style={{ maxWidth: '380px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>OBJETIVO: {targetPickMonsterObj.name}</h3>
              <button type="button" className="btn-delete" onClick={() => setMonsterTargetPickId(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', gap: '6px' }}>
              {combatants.filter((t) => (t.isPc || t.isNpcAlly) && !t.isDead && t.hp > 0).length === 0 ? (
                <div className="italic text-muted">No hay PJs vivos en el tablero.</div>
              ) : (
                combatants
                  .filter((t) => (t.isPc || t.isNpcAlly) && !t.isDead && t.hp > 0)
                  .map((pc) => {
                    const distFt = getChebyshevFeet(targetPickMonsterObj, pc, gridCal);
                    const atk = targetPickMonsterObj.attacks[targetPickMonsterObj.selectedAttackIdx] || targetPickMonsterObj.attacks[0];
                    return (
                      <button
                        key={pc.id}
                        type="button"
                        className="modal-spell-item"
                        onClick={() => {
                          setCombatants((prev) =>
                            prev.map((x) =>
                              x.id === targetPickMonsterObj.id
                                ? {
                                    ...x,
                                    plannedAction: {
                                      type: atk?.isMissile ? 'missile' : 'melee',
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
                                  }
                                : x
                            )
                          );
                          setMonsterTargetPickId(null);
                          addLog(`[OBJETIVO] ${targetPickMonsterObj.name} atacará a ${pc.name} (${distFt}’)${isSlowWeapon(atk?.name || '') ? ' [arma lenta]' : ''}.`, 'sys-msg');
                        }}
                      >
                        <span className="bold">{pc.name}</span>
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
      )}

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
          <div className="modal-content" style={{ maxWidth: '420px', maxHeight: '85vh' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>CONJUROS: {spellMonsterObj.name}</h3>
              <button type="button" className="btn-delete" onClick={() => setMonsterSpellsModalId(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', gap: '8px' }}>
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
              <div className="flex-col gap-4" style={{ maxHeight: '300px', overflowY: 'auto' }}>
                {((getSpellsDb(edition)[monsterSpellSchool]?.[monsterSpellLevel] as SpellDefinition[] | undefined) || [])
                  .filter((sp) => !monsterSpellSearch.trim() || stripAccents(sp.n).includes(stripAccents(monsterSpellSearch)))
                  .map((sp) => (
                    <div key={sp.n} className="modal-spell-item">
                      <span onClick={() => setSpellInfoModal(sp)}>{sp.n}</span>
                      <button
                        type="button"
                        className="spell-link-btn"
                        onClick={() => {
                          setMonsterDecls((p) => ({ ...p, [spellMonsterObj.id]: { type: 'spell', spellName: sp.n } }));
                          setCombatants((prev) =>
                            prev.map((c) =>
                              c.id === spellMonsterObj.id
                                ? {
                                    ...c,
                                    spells: c.spells.includes(sp.n) ? c.spells : [...c.spells, sp.n],
                                    plannedAction: { type: 'spell', spellName: sp.n, effectKind: inferSpellEffectKind(sp.n) },
                                  }
                                : c
                            )
                          );
                          setMonsterSpellsModalId(null);
                          addLog(`[CONJURO ENEMIGO] ${spellMonsterObj.name} prepara: ${sp.n}.`, 'sys-msg');
                        }}
                      >
                        Preparar
                      </button>
                    </div>
                  ))}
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
            </div>
          </div>
        </div>
      )}

      {/* MODAL: INFO DE MONSTRUO */}
      {monsterInfoModal && (
        <div className="modal-overlay" style={{ zIndex: 100022 }} onClick={(e) => e.target === e.currentTarget && setMonsterInfoModal(null)}>
          <div className="modal-content" style={{ maxWidth: '420px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>
                {'nombre' in monsterInfoModal ? monsterInfoModal.nombre.toUpperCase() : monsterInfoModal.name.toUpperCase()}
              </h3>
              <button type="button" className="btn-delete" onClick={() => setMonsterInfoModal(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', fontSize: '0.88rem', lineHeight: 1.45 }}>
              {'nombre' in monsterInfoModal ? (
                <>
                  <div><strong>CA:</strong> {monsterInfoModal.ca} | <strong>DG:</strong> {monsterInfoModal.dg}</div>
                  <div><strong>Ataques:</strong> {monsterInfoModal.ataque}</div>
                  <div><strong>GAC0:</strong> {monsterInfoModal.gac0} | <strong>MV:</strong> {monsterInfoModal.mv}</div>
                  <div><strong>Salvaciones:</strong> {monsterInfoModal.ts}</div>
                  <div><strong>Moral:</strong> {monsterInfoModal.ml} | <strong>PX:</strong> {monsterInfoModal.px}</div>
                  <div><strong>Tesoro:</strong> {monsterInfoModal.tt || 'Ninguno'}</div>
                  {monsterInfoModal.notas && monsterInfoModal.notas.length > 0 && (
                    <ul style={{ margin: '6px 0', paddingLeft: '18px' }}>
                      {monsterInfoModal.notas.map((n, i) => (
                        <li key={i}>{n}</li>
                      ))}
                    </ul>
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
              ) : (
                <>
                  <div><strong>PG:</strong> {monsterInfoModal.hp}/{monsterInfoModal.maxHp} | <strong>CA:</strong> {monsterInfoModal.ac}</div>
                  <div><strong>BA:</strong> {OSE.fS(monsterInfoModal.thac0Bonus)} | <strong>Moral:</strong> {monsterInfoModal.morale}</div>
                  <div><strong>Salvaciones:</strong> {monsterInfoModal.fullStats?.ts || 'N/A'}</div>
                </>
              )}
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
                    .filter((c) => !c.isPc)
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
                            hostRef.current?.sendTo(treasureGiveTarget, { type: 'GIVE_ITEM', payload: { name: t.nombre, weight: 10 } });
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
                  ENEMIGOS EN ESPERA:
                </span>
                <div className="italic" style={{ fontSize: '0.85rem', marginTop: '3px' }}>
                  {combatants
                    .filter((c) => !c.isPc && !c.isRevealed)
                    .map((c) => c.name)
                    .join(', ')}
                </div>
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
                LANZAR Y ARRANCAR COMBATE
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
                .filter((c) => !c.isPc && !c.isDead && c.hp > 0)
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
                          <option value="retreat">Retirada Defensiva (1/2 mov)</option>
                          <option value="flee">Huir (+2 enemigos, sin escudo)</option>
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
                <span className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)' }}>SISTEMA DE CA EN CONSOLA:</span>
                <select className="dm-select" value={settings.acSystem} onChange={(e) => setSettings((p) => ({ ...p, acSystem: e.target.value as 'asc' | 'desc' }))}>
                  <option value="desc">CA Descendente (OSE clásico)</option>
                  <option value="asc">CA Ascendente (CAA)</option>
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

              {edition === '2026' && (
                <div className="border padding-6 mt-4 flex-col gap-6" style={{ background: 'var(--surface-panel)' }}>
                  <div className="bold" style={{ fontSize: '0.82rem', fontFamily: 'var(--font-heading)', borderBottom: '1px solid var(--border-color)', paddingBottom: '3px' }}>
                    REGLAS OPCIONALES OSE 2026
                  </div>
                  <label className="flex align-center gap-8 clickable">
                    <input
                      type="checkbox"
                      checked={houseRules2026.deathsDoor}
                      onChange={(e) => setHouseRules2026((p) => ({ ...p, deathsDoor: e.target.checked }))}
                    />
                    <span style={{ fontSize: '0.8rem' }}>Al Borde de la Muerte (0 a -9 PG, muere a -10)</span>
                  </label>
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

              <ThemeSettingsControls />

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
                {onlinePlayers.some((p) => (p.torchActive && (p.torchTurns || 0) > 0) || (p.lanternActive && (p.lanternTurns || 0) > 0)) ? (
                  <>
                    <b>LUCES DE LOS PJ ENCENDIDAS:</b>{' '}
                    {onlinePlayers
                      .flatMap((p) => {
                        const arr: string[] = [];
                        if (p.torchActive && (p.torchTurns || 0) > 0) arr.push(`${p.name}: Antorcha (${p.torchTurns}T)`);
                        if (p.lanternActive && (p.lanternTurns || 0) > 0) arr.push(`${p.name}: Linterna (${p.lanternTurns}T)`);
                        return arr;
                      })
                      .join(' | ')}
                  </>
                ) : (
                  <>
                    <b>LUCES DE LOS PJ:</b> Todas apagadas (a oscuras)
                  </>
                )}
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
          onClose={() => setCanvasModalMode(null)}
          onSaveCalibration={(nextCal) => {
            setGridCal(nextCal);
            setCanvasModalMode(null);
            addLog(`[GRID] Calibración guardada (${nextCal.gridColumns}×${nextCal.gridRows}, celda ${nextCal.cellWidthPx}×${nextCal.cellHeightPx}px).`, 'sys-msg');
          }}
          onSendSnippetToPlayers={(nextCal, cropped) => {
            setGridCal(nextCal);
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

      {/* OVERLAY DE DADOS & DIÁLOGOS */}
      <DiceOverlay
        narrative={diceNarrative}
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
    </>
  );
};
