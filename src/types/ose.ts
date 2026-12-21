export type RuleEdition = 'basic' | '2026';

export type RaceId =
  | 'humano'
  | 'enano'
  | 'elfo'
  | 'mediano'
  | 'gnomo'
  | 'semielfo'
  | 'semiorco'
  | 'drow'
  | 'duergar'
  | 'svirfneblin';

export type CharacterClassId =
  | 'guerrero'
  | 'clerigo'
  | 'mago'
  | 'ladron'
  | 'enano'
  | 'elfo'
  | 'mediano'
  | 'acrobata'
  | 'asesino'
  | 'barbaro'
  | 'bardo'
  | 'druida'
  | 'ilusionista'
  | 'caballero'
  | 'paladin'
  | 'explorador';

export type Alignment = 'Legal' | 'Neutral' | 'Caótico';
export type ACSystem = 'asc' | 'desc';
export type EncumbranceMode = 'detailed' | 'basic';

export interface OSE2026HouseRules {
  deathsDoor: boolean; // Al borde de la muerte (0 a -9 PG inconsciente, muerte a -10 PG)
  fighterCombatDominance: boolean; // Dominio marcial del Guerrero/Paladín/Explorador/Bárbaro/Caballero vs <=1 DG
  flankBonus2: boolean; // Ataque por la espalda / flanco (+2 al ataque)
  maxHpLevel1: boolean; // PG máximos al nivel 1
  xpForMagicItems: boolean; // PX por objetos mágicos recuperados
  noAlignmentLanguages: boolean; // Sin idiomas de alineamiento
}

export interface AbilityScores {
  fue: number;
  int: number;
  sab: number;
  des: number;
  con: number;
  car: number;
}

export interface EquipmentItem {
  id: string;
  name: string;
  weight: number; // Weight in coins (mo/cn). Remember: 1 coin = 1 mo.
  equipped: boolean;
  qty?: number;
  notes?: string;
}

export interface CoinPurse {
  mp: number; // Piezas de platino (1 mo = 5 mp? Wait: in OSE 1 pp = 5 gp, weight of EVERY coin = 1 cn!)
  mo: number; // Monedas de oro
  me: number; // Electro
  ml: number; // Plata
  mc: number; // Cobre
}

export interface SpellEntry {
  id: string;
  dbName: string;
  displayName: string;
  level: number;
  school: 'arcane' | 'divine' | 'druid' | 'illusionist';
  spent: boolean;
  isReversible: boolean;
  useReversed: boolean;
}

export interface ActiveEffect {
  id: string;
  name: string;
  ac: number;
  atk: number;
  dmg: number;
  save: number;
  dmgDice?: string;
  weapon?: string;
  type: 'buff' | 'debuff';
  duration: number | null; // null = permanent/manual
  unit: 'turns' | 'rounds';
}

export interface CharacterState {
  id: string;
  name: string;
  playerName: string;
  charClass: CharacterClassId;
  race?: RaceId;
  edition?: RuleEdition;
  alignment: Alignment;
  level: number;
  xp: number;
  title: string;
  abilities: AbilityScores;
  hp: number;
  maxHp: number;
  hpHistory: Record<number, number>;
  acSystem: ACSystem;
  encumbranceMode: EncumbranceMode;
  selectedArmorName: string;
  useShield: boolean;
  coins: CoinPurse;
  equipment: EquipmentItem[];
  spells: SpellEntry[];
  activeEffects: ActiveEffect[];
  languages: string;
  notes: string;
  retainerNotes: string;
  isRetainer?: boolean;
  wizardCompleted: boolean;
  torchActive: boolean;
  torchTurns: number;
  lanternActive: boolean;
  lanternTurns: number;
  fatigue: number;
  thrownUsed: Record<string, number>;
  initialHpRolled?: boolean;
  initialGoldRolled?: boolean;
  languagesFixed?: boolean;
  statsLocked?: boolean;
  portraitUrl?: string;
  background?: string;
}

export interface SpellDefinition {
  n: string;
  a: string;
  d: string;
  f: string | null;
  x: string;
  autoEffect?: {
    name: string;
    ac: number;
    atk: number;
    dmg: number;
    save: number;
    type: 'buff' | 'debuff';
  };
  isWeaponBuff?: boolean;
  buffDamage?: string;
  buffDurationTurns?: number;
  isCustom?: boolean;
}

export interface BestiaryMonster {
  nombre: string;
  ca: string;
  dg: string;
  ataque: string;
  gac0: string;
  mv: string;
  ts: string;
  ml: string;
  al: string;
  px: string;
  na: string;
  tt: string;
  notas?: string[];
}

export interface TreasureItem {
  nombre: string;
  categoria: string;
  tirada: string;
  descripcion: string[];
}

export interface MonsterAttackOption {
  name: string;
  dmg: string;
  count: number; // e.g. 2 for "2 x garra (1d6)"
  isMelee: boolean;
  isMissile: boolean;
  bonus: number;
  extraDmg?: number;
  reqAmmo?: string | null;
  thrownKey?: string | null;
  fromLoot?: boolean;
}

export type CoverLevel = 'none' | 'partial' | 'heavy' | 'total';

export type DeclarationType = 'attack' | 'spell' | 'retreat' | 'flee' | 'turn_undead';

export interface CombatDeclaration {
  type: DeclarationType;
  spellName?: string | null;
  charName?: string;
  targetId?: string | null;
  targetName?: string;
  clericLevel?: number;
  turnTable?: string[];
}

export interface PlannedAction {
  type: 'melee' | 'missile' | 'spell' | 'turn_undead' | 'flee' | 'retreat' | 'pickup' | 'loot';
  weaponName?: string;
  targetId?: string | null;
  targetName?: string;
  dmgFormula?: string | null;
  ba?: number;
  count?: number; // Number of attacks in routine
  rangeMod?: number;
  rangeLabel?: string;
  isSlowWeapon?: boolean;
  spellName?: string;
  effectKind?: 'damage' | 'heal' | 'sleep' | 'paralyze' | 'petrify' | 'utility';
  which?: string | null;
  casterLevelGuess?: number;
  backstab?: boolean;
  flankAttack?: boolean;
  reqAmmo?: string | null;
  thrownKey?: string | null;
  fromLoot?: boolean;
  clericLevel?: number;
  turnTable?: string[];
  turnMod?: number;
  targetLockedAt?: number;
}

export interface Combatant {
  id: string;
  peerId?: string | null;
  name: string;
  isPc: boolean;
  isNpcAlly?: boolean;
  isRetainer?: boolean;
  isRevealed: boolean;
  hp: number;
  maxHp: number;
  ac: number; // Always canonical Ascending AC (e.g. 10 unarmored, 16 plate)
  thac0Bonus: number; // Parsed from GAC0 [+X] or PC BA
  morale: number;
  attacks: MonsterAttackOption[];
  selectedAttackIdx: number;
  spells: string[];
  speedFeet: number; // Encounter movement speed (e.g. 40')
  movementTotal: number;
  movementRemaining: number;
  movementSpentThisRound: number;
  x: number;
  y: number;
  roundStartX: number;
  roundStartY: number;
  zone: number; // 0 = melee, 1 = missile, 2 = far
  dist: string;
  distFeet?: number;
  hasActed: boolean;
  movedThisTurn: boolean;
  movementRevealed: boolean;
  damageTakenThisRound: number;
  saveFailedThisRound: boolean;
  plannedAction: PlannedAction | null;
  isLeader: boolean;
  isFleeing: boolean;
  fleeAnnounced?: boolean;
  isDead: boolean;
  isAtDeathsDoor?: boolean;
  isAsleep: boolean;
  isParalyzed: boolean;
  isHeld?: boolean;
  isPetrified: boolean;
  coverLevel: CoverLevel;
  shieldBonus: number;
  baseAc?: number;
  baseShieldBonus?: number;
  autoRetreatBonus: boolean;
  lootItems: { name: string; weight: number }[];
  effects?: ActiveEffect[];
  fullStats?: BestiaryMonster | { ts?: string; gac0?: string; px?: string } | null;
  portraitUrl?: string;
}

export type CombatPhase =
  | 'idle'
  | 'declaration'
  | 'initiative'
  | 'side1_input'
  | 'side2_input'
  | 'slow_resolution';

export type InitiativeTieRule = 'simultaneous' | 'reroll';

export interface FogShape {
  id: string;
  kind: 'rect' | 'brush';
  mode: 'reveal' | 'cover';
  x: number;
  y: number;
  w?: number;
  h?: number;
  points?: { x: number; y: number; r: number }[];
}

export interface MapWallSegment {
  id: string;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export interface MapCollisionShape {
  id: string;
  type: 'rect' | 'circle' | 'brush';
  blocked: boolean;
  x1: number;
  y1: number;
  x2?: number;
  y2?: number;
  radius?: number;
  points?: { x: number; y: number; r: number }[];
}

export interface GridCalibration {
  url: string;
  playerUrl?: string;
  naturalWidth: number;
  naturalHeight: number;
  gridColumns: number;
  gridRows: number;
  cellWidthPx: number;
  cellHeightPx: number;
  originOffsetX: number;
  originOffsetY: number;
  lockAspect: boolean;
  gridColor: string;
  gridOpacity: number;
  showGrid: boolean;
  snapToGrid: boolean;
  scaleFeet: number; // e.g., 5, 10, 30
  fogEnabled: boolean;
  fogShapes: FogShape[];
  walls?: MapWallSegment[];
  collisionShapes?: MapCollisionShape[];
}

export interface GroundItem {
  id: string;
  name: string;
  weight: number;
  charName: string;
  x: number;
  y: number;
  zone: number;
  originPeerId?: string | null;
  reachablePeerIds: string[];
}

export interface ConnectedPlayer {
  peerId: string;
  name: string;
  charClass: CharacterClassId;
  race?: RaceId;
  edition?: RuleEdition;
  level: number;
  hp: number;
  maxHp: number;
  acAsc: number;
  acDesc: number;
  acDisplay: number;
  acSystem: ACSystem;
  ba: number;
  saves: string;
  speedFeet: number;
  shieldBonus: number;
  fatigue: number;
  weightMo: number;
  isConnected: boolean;
  isAsleep?: boolean;
  sleepTurnsLeft?: number;
  torchActive?: boolean;
  torchTurns?: number;
  lanternActive?: boolean;
  lanternTurns?: number;
  inventory?: { n: string; w: number; equipped?: boolean }[];
  spells?: SpellEntry[];
  effects?: ActiveEffect[];
  initDexMod?: number;
  isRetainer?: boolean;
  savedSnapshot?: CharacterState;
  portraitUrl?: string;
}

export interface MasterClock {
  day: number;
  hour: number;
  minute: number;
  fatigue: number;
  encounterCounter: number;
}

export interface DieRender {
  faces: number;
  result: number;
  label?: string;
  tone?: 'ally' | 'enemy' | 'neutral';
}

export interface DiceNarrative {
  id: string;
  title: string;
  breakdown: string;
  finalResult: string;
  statusType?: 'success' | 'failure' | 'neutral';
  dice: DieRender[];
  totalValue?: string | number;
  versusRolls?: {
    leftLabel: string;
    leftValue: string | number;
    leftTone?: 'ally' | 'enemy' | 'neutral';
    rightLabel: string;
    rightValue: string | number;
    rightTone?: 'ally' | 'enemy' | 'neutral';
  };
}

export interface MoraleTrackerEntry {
  total: number;
  moraleCheckedFirstDeath: boolean;
  moraleCheckedHalfDead: boolean;
  moraleCheckedLeaderDeath: boolean;
  moraleChecksPassed: number;
}

export interface P2PEnvelope {
  type: string;
  payload?: any;
}
