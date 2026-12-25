import type { BestiaryMonster, Combatant, GridCalibration } from '../types/ose';
import {
  parseMonsterAcAsc,
  parseMonsterAttacks,
  parseMonsterExplorationSpeed,
  parseMonsterGac0Bonus,
  parseMonsterSpeed,
} from './oseRules';
import { QUICKSTART_DUNGEON_COLLISION_SHAPES } from './quickstartDungeonCollision';

export interface ParsedMonsterSpawn {
  name: string;
  hp: number;
  ac: string;
  fixedHp?: number;
  bestiary?: BestiaryMonster;
  loot?: { name: string; weight: number }[];
  isLeader?: boolean;
}

export interface ParsedRoom {
  id: string;
  name: string;
  readAloud: string;
  bodyText: string;
  monsters: ParsedMonsterSpawn[];
  handouts: { title: string; url: string }[];
  loot: { name: string; weight: number }[];
}

export interface ParsedEventEntry {
  roll: string;
  text: string;
}

export interface ParsedChapter {
  id: string;
  title: string;
  introText: string;
  randomEvents: ParsedEventEntry[];
  rooms: ParsedRoom[];
}

export interface ParsedMapEntry {
  title: string;
  url: string;
  calibration?: Partial<GridCalibration>;
}

export interface ParsedModule {
  title: string;
  subtitle: string;
  coverUrl?: string;
  chapters: ParsedChapter[];
  maps: ParsedMapEntry[];
}

// =========================================================================
// BESTIARIO ESPECÍFICO DE "LOS SANTUARIOS DE LODO DE LORGG" (OSE 2026)
// =========================================================================
const MON_ESQUELETO_SIMIO: BestiaryMonster = {
  nombre: 'Esqueleto de simio',
  ca: '7 [12]',
  dg: '1',
  ataque: '1 x garra (1d6)',
  gac0: '19 [0]',
  mv: "60' (20')",
  ts: 'M12 V13 P14 A15 H16',
  ml: '12',
  al: 'Caótico',
  px: '10',
  na: '1d4',
  tt: 'Ninguno',
  gridSize: 1,
  portraitUrl: '/assets/adventure/tokens/ape_skeleton.png',
  notas: [
    'No muerto: silencioso. Inmune a efectos biológicos (veneno) y hechizos mentales (hechizar, inmovilizar, dormir).',
  ],
};

const MON_GULLYGUG_PATRON: BestiaryMonster = {
  nombre: 'Gullygug (Patrón)',
  ca: '7 [12]',
  dg: '1',
  ataque: '1 x mordisco (1d4+1)',
  gac0: '19 [0]',
  mv: "30' (10')",
  ts: 'M12 V13 P14 A15 H16',
  ml: '6',
  al: 'Caótico',
  px: '13',
  na: '1d6',
  tt: 'Ninguno',
  gridSize: 1,
  portraitUrl: '/assets/adventure/tokens/gullygug.png',
  notas: [
    'Nado 120\' (40\'). Piel camaleónica: sorprende con 1-3 en 1d6.',
    'Cobarde: ordena luchar a sus subordinados y solo ataca si es acorralado.',
  ],
};

const MON_GULLYGUG_GUERRERO: BestiaryMonster = {
  nombre: 'Gullygug (Guerrero)',
  ca: '5 [14]',
  dg: '1',
  ataque: '1 x garrote (1d4)',
  gac0: '19 [0]',
  mv: "30' (10')",
  ts: 'M12 V13 P14 A15 H16',
  ml: '7',
  al: 'Caótico',
  px: '13',
  na: '1d6+1',
  tt: 'Ninguno',
  gridSize: 1,
  portraitUrl: '/assets/adventure/tokens/gullygug_warrior.png',
  notas: [
    'Nado 150\' (50\'). Desarmado: 2 x garra (1d2) + mordisco (1d4+1).',
    'Piel camaleónica: sorprende con 1-3 en 1d6.',
    'Ataque en salto: salta hasta 30\' hacia delante con +1 al ataque; doble daño con arma empaladora (ej. lanza).',
  ],
};

const MON_BULBA: BestiaryMonster = {
  ...MON_GULLYGUG_GUERRERO,
  nombre: 'Bulba (Vigía Gullygug)',
  ataque: '1 x látigo (1d2)',
  portraitUrl: '/assets/adventure/tokens/gullygug_bulba.png',
  notas: [
    ...(MON_GULLYGUG_GUERRERO.notas || []),
    'Lleva un silbato para azuzar a las ranas gigantes. Si se ve superada, huye al Área 12.',
  ],
};

const MON_KORRO: BestiaryMonster = {
  ...MON_GULLYGUG_GUERRERO,
  nombre: 'Korro el Resplandeciente (Jefe)',
  ataque: '1 x lanza Matabichos (1d6+2)',
  gac0: '18 [+1]',
  portraitUrl: '/assets/adventure/tokens/gullygug_korro.png',
  notas: [
    ...(MON_GULLYGUG_GUERRERO.notas || []),
    'Empuña la lanza mágica Matabichos (+1 ataque y daño, +1d6 fuego vs insectos). +1 adicional al daño.',
  ],
};

const MON_RANA_VENENOSA: BestiaryMonster = {
  nombre: 'Rana gigante venenosa',
  ca: '7 [12]',
  dg: '1',
  ataque: '1 x mordisco (1d4)',
  gac0: '19 [0]',
  mv: "90' (30')",
  ts: 'M12 V13 P14 A15 H16',
  ml: '9',
  al: 'Neutral',
  px: '16',
  na: '2',
  tt: 'Ninguno',
  gridSize: 1,
  portraitUrl: '/assets/adventure/tokens/giant_frog.png',
  notas: [
    'Lengua pegajosa: ataca hasta a 15\'. Si impacta, arrastra a presas hasta tamaño enano a su boca y las muerde.',
    'Veneno: TS contra Muerte/Veneno con bonificador +4 o morir en 1d6 turnos.',
  ],
};

const MON_BUBBO: BestiaryMonster = {
  nombre: 'Bubbo el Gnomo',
  ca: '9 [10]',
  dg: '1',
  ataque: '1 x puñetazo (1d2)',
  gac0: '19 [0]',
  mv: "60' (20')",
  ts: 'M8 V9 P10 A14 H11',
  ml: '8',
  al: 'Caótico',
  px: '10',
  na: '1',
  tt: 'Ninguno',
  gridSize: 1,
  portraitUrl: '/assets/adventure/tokens/bubbo.png',
  notas: [
    'Acólito de la sacerdotisa gnoma Gribbl. Oculta a su rana mascota Sombramar bajo su sombrero.',
    'Se une encantado si lo rescatan y pide escolta... pero pretende llevarlos a una trampa (ver Epílogo).',
  ],
};

const MON_LORGGUIDO: BestiaryMonster = {
  nombre: 'Lorggoide',
  ca: '5 [14]',
  dg: '5',
  ataque: '1 x pico (1d8) y 4 x tentáculo (1d4) o 1 x escupitajo ácido (3d6)',
  gac0: '15 [+4]',
  mv: "120' (40')",
  ts: 'M12 V13 P14 A15 H16',
  ml: '9',
  al: 'Caótico',
  px: '300',
  na: '1',
  tt: 'Ninguno',
  gridSize: 2,
  portraitUrl: '/assets/adventure/tokens/lorggoid.png',
  notas: [
    'Rutinas de ataque: cada asalto ataca con pico (1d8) + 4 tentáculos (1d4) O escupe ácido (3d6).',
    'Escupitajo ácido: 3 veces/día, alcance 30\'. TS vs Aliento para mitad de daño (3d6).',
    'Inmunidades: inmune a veneno, fuego y calor (incluyendo fuego mágico y lodo hirviente).',
    'Atacar tentáculos: CA 16 [3], 6 PG c/u. A 0 PG deja de atacar; si mueren los 4 tentáculos, muere el lorggoide.',
  ],
};

const MON_CIEMPIES_OLVIDADIZO: BestiaryMonster = {
  nombre: 'Ciempiés olvidadizo',
  ca: '9 [10]',
  dg: '1-2',
  ataque: '1 x mordisco (1d2)',
  gac0: '19 [0]',
  mv: "60' (20')",
  ts: 'M12 V13 P14 A15 H16',
  ml: '7',
  al: 'Neutral',
  px: '6',
  na: '1',
  tt: 'Ninguno',
  gridSize: 1,
  portraitUrl: '/assets/adventure/tokens/nescient_centipede.png',
  notas: [
    'Veneno amnésico: TS vs Veneno o sufrir amnesia total durante 1d3 turnos.',
    'Afectados no pueden lanzar conjuros y tienen 3-en-6 de vagar sin hacer nada cada turno/asalto.',
  ],
};

export const QUICKSTART_ADVENTURE_MONSTERS: BestiaryMonster[] = [
  MON_ESQUELETO_SIMIO,
  MON_GULLYGUG_GUERRERO,
  MON_GULLYGUG_PATRON,
  MON_BULBA,
  MON_KORRO,
  MON_RANA_VENENOSA,
  MON_BUBBO,
  MON_LORGGUIDO,
  MON_CIEMPIES_OLVIDADIZO,
];

function buildStagedMonster(
  id: string,
  name: string,
  monster: BestiaryMonster,
  hp: number,
  col: number,
  row: number,
  opts?: { isLeader?: boolean; extraLoot?: { name: string; weight: number }[]; centerX?: number; centerY?: number }
): Combatant {
  const cellPx = 40;
  const size = Math.max(1, monster.gridSize || 1);
  const x = opts?.centerX ?? Math.round((col + size * 0.5) * cellPx);
  const y = opts?.centerY ?? Math.round((row + size * 0.5) * cellPx);
  const ac = parseMonsterAcAsc(monster.ca);
  const speed = parseMonsterSpeed(monster.mv);
  return {
    id,
    peerId: null,
    name,
    isPc: false,
    isRevealed: false,
    hp,
    maxHp: hp,
    ac,
    thac0Bonus: parseMonsterGac0Bonus(monster.gac0),
    morale: parseInt(monster.ml, 10) || 7,
    attacks: parseMonsterAttacks(monster.ataque),
    selectedAttackIdx: 0,
    spells: [],
    speedFeet: speed,
    explorationSpeedFeet: parseMonsterExplorationSpeed(monster.mv),
    movementTotal: speed,
    movementRemaining: speed,
    movementSpentThisRound: 0,
    x,
    y,
    gridSize: size,
    roundStartX: x,
    roundStartY: y,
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
    baseAc: ac,
    baseShieldBonus: 0,
    autoRetreatBonus: false,
    lootItems: opts?.extraLoot ? [...opts.extraLoot] : [],
    portraitUrl: monster.portraitUrl,
    fullStats: monster,
  };
}

/**
 * Pre-placed hidden enemies & NPCs on /assets/adventure/dungeon_map.png
 * (all coordinates verified walkable inside QUICKSTART_DUNGEON_COLLISION_SHAPES).
 */
export const QUICKSTART_DUNGEON_STAGED_TOKENS: Combatant[] = [
  // Área 5: Esqueletos Enlodados (1 en pasarela + 4 sumergidos en la poza de lodo)
  buildStagedMonster('qs_a5_ape_1', 'Esqueleto de simio (pasarela)', MON_ESQUELETO_SIMIO, 5, 23, 24),
  buildStagedMonster('qs_a5_ape_2', 'Esqueleto de simio (poza A)', MON_ESQUELETO_SIMIO, 5, 24, 25),
  buildStagedMonster('qs_a5_ape_3', 'Esqueleto de simio (poza B)', MON_ESQUELETO_SIMIO, 3, 25, 25),
  buildStagedMonster('qs_a5_ape_4', 'Esqueleto de simio (poza C)', MON_ESQUELETO_SIMIO, 3, 24, 27),
  buildStagedMonster('qs_a5_ape_5', 'Esqueleto de simio (poza D)', MON_ESQUELETO_SIMIO, 2, 25, 27),
  // Área 8: Puesto de Guardia (Bulba + 2 ranas gigantes)
  buildStagedMonster('qs_a8_bulba', 'Bulba (Vigía Gullygug)', MON_BULBA, 3, 15, 19),
  buildStagedMonster('qs_a8_frog_1', 'Rana gigante venenosa (A)', MON_RANA_VENENOSA, 5, 14, 19),
  buildStagedMonster('qs_a8_frog_2', 'Rana gigante venenosa (B)', MON_RANA_VENENOSA, 4, 16, 19),
  // Área 9: Baños Termales (2 asistentes + 5 patrones gullygug)
  buildStagedMonster('qs_a9_ast_1', 'Asistente gullygug (A)', MON_GULLYGUG_GUERRERO, 7, 6, 19),
  buildStagedMonster('qs_a9_ast_2', 'Asistente gullygug (B)', MON_GULLYGUG_GUERRERO, 3, 8, 19),
  buildStagedMonster('qs_a9_pat_1', 'Patrón gullygug (A)', MON_GULLYGUG_PATRON, 5, 5, 17),
  buildStagedMonster('qs_a9_pat_2', 'Patrón gullygug (B)', MON_GULLYGUG_PATRON, 3, 6, 17),
  buildStagedMonster('qs_a9_pat_3', 'Patrón gullygug (C)', MON_GULLYGUG_PATRON, 3, 7, 17),
  buildStagedMonster('qs_a9_pat_4', 'Patrón gullygug (D)', MON_GULLYGUG_PATRON, 2, 8, 17),
  buildStagedMonster('qs_a9_pat_5', 'Patrón gullygug (E)', MON_GULLYGUG_PATRON, 1, 9, 17),
  // Área 10: Gnomo Cautivo
  buildStagedMonster('qs_a10_bubbo', 'Bubbo el Gnomo', MON_BUBBO, 6, 10, 25),
  // Área 12: Jefe Gullygug (Korro + 3 guardias + 5 durmientes)
  buildStagedMonster('qs_a12_korro', 'Korro el Resplandeciente', MON_KORRO, 8, 8, 7, {
    isLeader: true,
    extraLoot: [{ name: 'Lanza Matabichos (+1, +1d6 fuego vs insectos)', weight: 30 }],
  }),
  buildStagedMonster('qs_a12_grd_1', 'Guardia gullygug (A)', MON_GULLYGUG_GUERRERO, 8, 7, 7),
  buildStagedMonster('qs_a12_grd_2', 'Guardia gullygug (B)', MON_GULLYGUG_GUERRERO, 7, 9, 7),
  buildStagedMonster('qs_a12_grd_3', 'Guardia gullygug (C)', MON_GULLYGUG_GUERRERO, 5, 8, 8),
  buildStagedMonster('qs_a12_slp_1', 'Gullygug durmiente (A)', MON_GULLYGUG_GUERRERO, 4, 7, 6),
  buildStagedMonster('qs_a12_slp_2', 'Gullygug durmiente (B)', MON_GULLYGUG_GUERRERO, 4, 8, 6),
  buildStagedMonster('qs_a12_slp_3', 'Gullygug durmiente (C)', MON_GULLYGUG_GUERRERO, 3, 9, 6),
  buildStagedMonster('qs_a12_slp_4', 'Gullygug durmiente (D)', MON_GULLYGUG_GUERRERO, 2, 10, 6),
  buildStagedMonster('qs_a12_slp_5', 'Gullygug durmiente (E)', MON_GULLYGUG_GUERRERO, 1, 10, 7),
  // Área 15: Guarida del Lorggoide (2x2)
  buildStagedMonster('qs_a15_lorggoid', 'Lorggoide', MON_LORGGUIDO, 22, 33, 10, {
    extraLoot: [{ name: '257 mo', weight: 257 }],
  }),
  // Área 17: Cripta de los Sacerdotes Simio (8)
  buildStagedMonster('qs_a17_ape_1', 'Esqueleto de simio (cripta 1)', MON_ESQUELETO_SIMIO, 8, 27, 16),
  buildStagedMonster('qs_a17_ape_2', 'Esqueleto de simio (cripta 2)', MON_ESQUELETO_SIMIO, 8, 28, 16),
  buildStagedMonster('qs_a17_ape_3', 'Esqueleto de simio (cripta 3)', MON_ESQUELETO_SIMIO, 7, 29, 16),
  buildStagedMonster('qs_a17_ape_4', 'Esqueleto de simio (cripta 4)', MON_ESQUELETO_SIMIO, 6, 30, 16),
  buildStagedMonster('qs_a17_ape_5', 'Esqueleto de simio (cripta 5)', MON_ESQUELETO_SIMIO, 4, 27, 17),
  buildStagedMonster('qs_a17_ape_6', 'Esqueleto de simio (cripta 6)', MON_ESQUELETO_SIMIO, 3, 28, 17),
  buildStagedMonster('qs_a17_ape_7', 'Esqueleto de simio (cripta 7)', MON_ESQUELETO_SIMIO, 2, 29, 17),
  buildStagedMonster('qs_a17_ape_8', 'Esqueleto de simio (cripta 8)', MON_ESQUELETO_SIMIO, 1, 30, 17),
  // Área 20: Cámara Secreta (Ciempiés olvidadizo en Tinaja 2)
  buildStagedMonster('qs_a20_centipede', 'Ciempiés olvidadizo (Tinaja 2)', MON_CIEMPIES_OLVIDADIZO, 2, 32, 30),
];

export const QUICKSTART_ADVENTURE_MODULE: ParsedModule = {
  title: 'Los Santuarios de Lodo de Lorgg',
  subtitle: 'Aventura de Inicio Rápido · Old-School Essentials',
  coverUrl: '/assets/adventure/lorggoid_cover_color.jpg',
  maps: [
    {
      title: 'Mapa de Superficie (Áreas 1–2)',
      url: '/assets/adventure/surface_map.png',
      calibration: {
        playerUrl: '/assets/adventure/surface_map_player.png',
        naturalWidth: 1440,
        naturalHeight: 1880,
        gridColumns: 36,
        gridRows: 47,
        cellWidthPx: 40,
        cellHeightPx: 40,
        originOffsetX: 0,
        originOffsetY: 0,
        scaleFeet: 10,
        snapToGrid: true,
        showGrid: true,
        gridColor: '#000000',
        lighting: 'lit',
        partySpawn: { x: 780, y: 1340 },
      },
    },
    {
      title: 'Mapa de la Mazmorra (Áreas 3–20)',
      url: '/assets/adventure/dungeon_map.png',
      calibration: {
        playerUrl: '/assets/adventure/dungeon_map_player.png',
        naturalWidth: 1640,
        naturalHeight: 1720,
        gridColumns: 41,
        gridRows: 43,
        cellWidthPx: 40,
        cellHeightPx: 40,
        originOffsetX: 0,
        originOffsetY: 0,
        scaleFeet: 10,
        snapToGrid: true,
        showGrid: true,
        gridColor: '#000000',
        collisionDefaultBlocked: true,
        collisionShapes: QUICKSTART_DUNGEON_COLLISION_SHAPES,
        lighting: 'dark',
        partySpawn: { x: 820, y: 1300 },
        stagedTokens: QUICKSTART_DUNGEON_STAGED_TOKENS,
      },
    },
  ],
  chapters: [
    {
      id: 'qs_general',
      title: '1. Trasfondo, Facciones y Reglas de la Mazmorra',
      introText: [
        'TRASFONDO: En lo profundo del Bosque de Fnorm yace un sistema de cuevas con manantiales de lodo mágico. Hace siglos, un culto de simios conscientes erigió un templo subterráneo dedicado al dios bestia Lorgg junto con un dispositivo mágico capaz de calentar el lodo. Complacido, Lorgg les entregó 8 huevos mágicos que, incubados en lodo hirviendo, darían vida a lorggoides. Antes de lograrlo, la Liga Viridiana destruyó el culto.',
        'Recientemente, un grupo de gullygugs (humanoides rana) descubrió las cuevas y reactivó el calor para disfrutar de baños termales de lodo, incubando sin saberlo dos huevos: uno huyó y fue abatido tras atacar una aldea cercana; el otro acecha aún en el santuario. Es mediodía cuando los aventureros llegan siguiendo su rastro hasta el Área 1.',
        '',
        'FACCIONES:',
        '• Gullygugs: Humanoides rana caóticos dueños de los baños termales. Evitan a los esqueletos de simio y temen al lorggoide.',
        '• Esqueletos de simio: Guardianes no muertos descerebrados. Atacan instintivamente a todo intruso.',
        '• El Lorggoide: Monstruo anfibio devorador de carne consciente. Desea devorar gullygugs; ignora a los esqueletos de simio.',
        '',
        'RASGOS GENERALES:',
        '• Construcción: Cavernas (Áreas 4–14) de colada gris-marrón rezumante de lodo. Templo (Áreas 3, 15–20) de ladrillos toscos y mortero de arcilla. Techos a 10\' salvo indicación contraria.',
        '• Iluminación: Todas las áreas subterráneas están a oscuras (los habitantes tienen infravisión).',
        '• Puertas de Lodo (Áreas 11↔13 y 19↔20): Arcos de piedra grabados con glifos mágicos que rodean un muro liso e impoluto. Solo criaturas u objetos cubiertos de lodo pueden atravesar el umbral; cualquier otra cosa es repelida.',
        '• Lodo Mágico (Control en Área 6): Empieza en CALIENTE. Tarda 1 turno en cambiar. En Caliente: Áreas 4, 7 y 18 hierven (1d6 daño/asalto al contacto); las demás son agradablemente cálidas. En Frío: todo el lodo se solidifica en roca dura.',
      ].join('\n'),
      randomEvents: [
        { roll: '1', text: '1d6+1 guerreros gullygug con garrotes (1d4 daño) buscando amenazas para sus baños (Área 9).' },
        { roll: '2', text: '1d4 esqueletos de simio patrullando sin rumbo.' },
        { roll: '3', text: 'Repugnantes sonidos de chapoteo y sorbos: ¡aparece el lorggoide del Área 15!' },
        { roll: '4', text: 'Chillidos fantasmales de simio resuenan desde un origen desconocido.' },
        { roll: '5', text: 'Penachos erráticos de vapor surgen por las grietas de los muros.' },
        { roll: '6', text: 'Un viento malsano apaga las antorchas y cierra las puertas de golpe.' },
      ],
      rooms: [],
    },
    {
      id: 'qs_areas',
      title: '2. Descripción de Áreas (1–20)',
      introText: 'Pulsa en cualquier sala para leer la descripción en voz alta, enviar texto o ilustraciones al grupo, colocar tesoros o invocar monstruos con sus estadísticas oficiales.',
      randomEvents: [],
      rooms: [
        {
          id: 'area_1',
          name: '1. Cabeza de Simio Gigante (Inicio)',
          readAloud:
            'Una enorme cabeza de simio de piedra de 12 pies de alto, salpicada de lodo y tocada con una mitra en espiral, está tallada en un afloramiento rocoso del suelo arcilloso del bosque. Un rastro de lodo penetra por su boca abierta y colmilluda y desciende por unas escaleras de piedra hacia las profundidades.',
          bodyText:
            '• Hacia el noroeste, el terreno desciende hasta una ciénaga fangosa llena de moscas (Área 2).\n• Las escaleras de la boca conducen directamente al Área 3.',
          monsters: [],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_2',
          name: '2. Sumidero Turbio',
          readAloud:
            'Una charca estancada de agua turbia cubierta de légamo, oculta entre juncos y hierbas altas, rodeada de barro y un enjambre zumbante de moscas. La poza conecta con un túnel oscuro parcialmente sumergido.',
          bodyText:
            '• Barro: Salpicado de huellas palmeadas de tamaño humano que se dirigen hacia el agua.\n• Túnel: Inundado con 2\' de agua sucia, ascendiendo gradualmente hacia el Área 9.',
          monsters: [],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_3',
          name: '3. Mural',
          readAloud:
            'Un aire cálido, húmedo y con olor a tierra estancada impregna la estancia; la condensación gotea por los muros salpicados de barro. Un rastro de lodo va desde la puerta oeste hacia las escaleras de la superficie. En la pared norte hay un bajorrelieve de 6 pies enmarcado por piedras grises ovoides, totalmente cubierto de manchas de barro.',
          bodyText:
            '• Mural: Limpiar el barro lleva 1 turno y revela una procesión de simios descendiendo a un estanque de lodo y cruzando un portal místico rodeado de tentáculos.\n• Piedras (10 ovoides de 6"): Se pueden extraer fácilmente con un cuchillo. Al partirlas, cada una oculta un ágata sin tallar (10 mo c/u).',
          monsters: [],
          handouts: [{ title: 'Relieve del Templo de Lorgg', url: '/assets/adventure/vault_relief.png' }],
          loot: [{ name: '10 x Ágata sin tallar (10 mo c/u)', weight: 10 }],
        },
        {
          id: 'area_4',
          name: '4. Huevos Eclosionados',
          readAloud:
            'Una poza rectangular y poco profunda llena de lodo domina la cámara, rodeada por una pasarela de 10 pies de ancho. Enormes cáscaras agrietadas de color verde amarillento yacen esparcidas por el suelo, y el lodo incrusta paredes y techo como tras una violenta erupción.',
          bodyText:
            '• Puerta secreta: El lodo de la pared oeste oculta una puerta corredera secreta hacia el Área 10.\n• Poza (3\' profundidad) según Área 6:\n  - Caliente: Lodo hirviendo (1d6 daño por asalto al contacto).\n  - Frío: Sólido e inerte.\n• Cáscaras: Dos huevos de 4 pies de largo; de aquí nacieron los lorggoides.',
          monsters: [],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_5',
          name: '5. Esqueletos Enlodados',
          readAloud:
            'Un esqueleto de simio animado y cubierto de lodo deambula por una pasarela de 10 pies alrededor de una poza rectangular de lodo burbujeante. En el centro del estanque se alza una estatua de simio de tamaño real sosteniendo una vara contra el pecho; algo dorado destella bajo las manchas de barro en su cabeza.',
          bodyText:
            '• 1-en-6 por asalto: Si el lodo está Caliente, uno de los 4 esqueletos sumergidos emerge y ataca a los intrusos en la pasarela.\n• Poza (3\' profundidad):\n  - Caliente: Lodo tibio; los 4 esqueletos atacan a cualquiera que entre en la poza.\n  - Frío: Lodo petrificado; los esqueletos quedan congelados.\n• Estatua: Lleva una mitra de oro en espiral (50 mo) y empuña una Varita de Ilusiones (7 cargas: proyecta ilusión visual estática en cubo 20\', alcance 240\', requiere concentración moviéndose a 1/2 MV).',
          monsters: [
            { name: 'Esqueleto de simio (pasarela)', hp: 5, ac: '12', fixedHp: 5, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (poza A)', hp: 5, ac: '12', fixedHp: 5, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (poza B)', hp: 3, ac: '12', fixedHp: 3, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (poza C)', hp: 3, ac: '12', fixedHp: 3, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (poza D)', hp: 2, ac: '12', fixedHp: 2, bestiary: MON_ESQUELETO_SIMIO },
          ],
          handouts: [{ title: 'Esqueletos de Simio en el Lodo', url: '/assets/adventure/ape_skeleton.png' }],
          loot: [
            { name: 'Mitra de oro en espiral (50 mo)', weight: 30 },
            { name: 'Varita de Ilusiones (7 cargas)', weight: 10 },
          ],
        },
        {
          id: 'area_6',
          name: '6. Control de Temperatura',
          readAloud:
            'Un plinto de 10 pies de diámetro en el centro de la sala sostiene la estatua de un simio regio en armadura de placas cuya cabeza falta, dejando expuesta una barra de hierro cuadrada que sobresale del cuello. Flanqueando la puerta norte hay dos cabezas de simio de piedra de 3 pies con la boca abierta y relucientes lenguas de plata. La puerta oeste abomba ligeramente hacia dentro.',
          bodyText:
            '• Control de Temperatura (barra del cuello): Girarla requiere recolocar la cabeza (Área 8), superar tirada ≤ FUE en 1d20 (1 intento por PJ) o usar palanca. Tarda 1 turno en surtir efecto:\n  - Sentido horario (Caliente - inicial): Lodo líquido/hirviendo.\n  - Sentido antihorario (Frío): Lodo solidificado. Si se enfría, los patrones del Área 9 se quejan y 1d6 gullygugs del Área 12 llegan en 1d6 turnos a subir el calor.\n• Cabezas de simio: Lenguas de plata extraíbles (50 mo c/u). Si está Caliente, exhalan vapor abrasador e infligen 1d6 daño al arrancarlas. En Frío, son seguras.\n• Puerta oeste: Bloqueada por escombros en el Área 8 (requiere tirada de forzar puerta atascada). Al fallar, Bulba croa desde el otro lado que la entrada a los baños cuesta 5 mo.',
          monsters: [],
          handouts: [{ title: 'Cabeza de Simio Trampa', url: '/assets/adventure/ape_head_trap.png' }],
          loot: [
            { name: 'Lengua de plata (50 mo)', weight: 15 },
            { name: 'Lengua de plata (50 mo)', weight: 15 },
          ],
        },
        {
          id: 'area_7',
          name: '7. Foso de Lodo',
          readAloud:
            'Un foso de lodo de 15 pies de ancho divide la cámara de lado a lado. Al este, unas puertas dobles decoradas con relieves de tentáculos en espiral conducen al interior del santuario.',
          bodyText:
            '• Foso según Área 6:\n  - Caliente: Lodo hirviente de 10\' de profundidad (1d6 daño/asalto al nadar). Quienes lleven armadura metálica o >200 monedas/objeto grande deben tirar ≤ FUE en 1d20 para no hundirse.\n  - Frío: Solidificado, se cruza andando.\n• Saltar: Sin habilidad especial de salto (como los gullygugs), no es posible salvar los 15 pies de foso.',
          monsters: [],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_8',
          name: '8. Puesto de Guardia',
          readAloud:
            'Un espeso manto de lodo recubre esta cueva húmeda. Cuatro pilares tallados como simios acorazados envueltos en tentáculos se alzan espaciados. Dos ranas rojo brillante del tamaño de sabuesos saltan excitadas mientras un humanoide rana les arroja trozos de carne y chasquea un látigo. Cestas anchas con tapa descansan contra el muro y cascotes de estatua bloquean la puerta este.',
          bodyText:
            '• Bulba (Vigía gullygug): Aparta los escombros para clientes cooperativos. Sopla su silbato para lanzar las ranas contra intrusos; si se ve superada, corre al Área 12.\n• Cestas: Comida para ranas gigantes (moscas gigantes, carne podrida) y 1 vial de antídoto contra veneno de rana gigante (1 dosis).\n• Cascotes: Entre ellos está la cabeza de simio de piedra con mueca serena y encaje cuadrado; encaja en la estatua del Área 6.',
          monsters: [
            { name: 'Bulba (Vigía Gullygug)', hp: 3, ac: '14', fixedHp: 3, bestiary: MON_BULBA },
            { name: 'Rana gigante venenosa (A)', hp: 5, ac: '12', fixedHp: 5, bestiary: MON_RANA_VENENOSA },
            { name: 'Rana gigante venenosa (B)', hp: 4, ac: '12', fixedHp: 4, bestiary: MON_RANA_VENENOSA },
          ],
          handouts: [],
          loot: [
            { name: 'Antídoto veneno rana gigante (1 dosis)', weight: 5 },
            { name: 'Cabeza de estatua de simio (encaja en Área 6)', weight: 80 },
          ],
        },
        {
          id: 'area_9',
          name: '9. Baños Termales',
          readAloud:
            'El vapor se eleva desde un gran estanque rectangular de lodo adornado con ristras de hierbas aromáticas colgadas del techo. Dos sirvientes hombre-rana atienden a cinco corpulentos dignatarios hombre-rana. Bolsas de piel y sandalias de madera yacen en un banco. Una pértiga de bambú atranca la puerta sur.',
          bodyText:
            '• Estanque:\n  - Caliente: Los patrones se relajan comiendo carne avinagrada de bandejas de plata mientras los asistentes vierten aceites perfumados.\n  - Frío: Los patrones protestan furiosos junto al lodo endurecido. Tirada de Reacción para ver si intentan reclutar a los PJs para arreglarlo o llaman a los guardias del Área 12.\n• Asistentes (2) y Patrones (5): Los patrones huyen hacia el Área 2 si estalla el combate.\n• Banco: Contiene 3 bolsas de piel de los bañistas (19 mo, 42 mo, y 21 mo + un lagarto seco).',
          monsters: [
            { name: 'Asistente gullygug (A)', hp: 7, ac: '14', fixedHp: 7, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Asistente gullygug (B)', hp: 3, ac: '14', fixedHp: 3, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Patrón gullygug (A)', hp: 5, ac: '12', fixedHp: 5, bestiary: MON_GULLYGUG_PATRON },
            { name: 'Patrón gullygug (B)', hp: 3, ac: '12', fixedHp: 3, bestiary: MON_GULLYGUG_PATRON },
            { name: 'Patrón gullygug (C)', hp: 3, ac: '12', fixedHp: 3, bestiary: MON_GULLYGUG_PATRON },
            { name: 'Patrón gullygug (D)', hp: 2, ac: '12', fixedHp: 2, bestiary: MON_GULLYGUG_PATRON },
            { name: 'Patrón gullygug (E)', hp: 1, ac: '12', fixedHp: 1, bestiary: MON_GULLYGUG_PATRON },
          ],
          handouts: [],
          loot: [
            { name: 'Bolsa de piel con 19 mo', weight: 19 },
            { name: 'Bolsa de piel con 42 mo', weight: 42 },
            { name: 'Bolsa de piel con 21 mo', weight: 21 },
            { name: 'Lagarto seco (tentempié)', weight: 5 },
          ],
        },
        {
          id: 'area_10',
          name: '10. Gnomo Cautivo',
          readAloud:
            'Las moscas zumban en esta cámara cerrada y calurosa. Los bajorrelieves de las paredes muestran tentáculos estrangulando a reyes humanos. Un gnomo de nariz bulbosa, vestido solo con calzones y un gorro rojo puntiagudo, está sentado abatido junto a un orinal oloroso.',
          bodyText:
            '• Puerta secreta: Bubbo ignora la puerta corredera oculta al Área 4.\n• Bubbo el Gnomo: Acólito de Gribbl, capturado junto a 2 peregrinos (devorados). Pide un arma para vengarlos y guarda a su rana mascota Sombramar bajo el gorro. Es traicionero (ver Epílogo).\n• Puerta norte (Área 9): Atrancada por fuera con una vara de bambú (requiere FUE combinada ≥ 20 para derribarla).',
          monsters: [{ name: 'Bubbo el Gnomo', hp: 6, ac: '10', fixedHp: 6, bestiary: MON_BUBBO }],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_11',
          name: '11. Almacén',
          readAloud:
            'Provisiones apiladas sobre esteras de piel de reptil: ropas pequeñas, hierbas aromáticas, un cubo de madera de teca y calderos de moscas gigantes en vinagre. El muro norte luce un mural en bajorrelieve enmarcado por piedras ovoides; un pasaje al noreste desciende hasta un arco de piedras enlodadas con extraños glifos alrededor de un muro blanco impoluto.',
          bodyText:
            '• Ropas: Túnicas y gorros rojos puntiagudos de gnomo (de Bubbo y sus difuntos compañeros).\n• Cubo de teca (Bote Plegable): Lleva grabado el acertijo «Flota río abajo tras mil ovejas / A veces de día, a veces si sueñas» (palabra de mando: «Sueño»). Se despliega en bote fluvial de 10\' (hasta 4 humanos y 5.000 monedas; MV 150\' remo / 240\' vela).\n• Mural: Simios bañándose en lodo antes de ascender a un mundo espiritual.\n• Piedras (10 ovoides): Dos agrietadas dejan ver brillo; todas contienen un ágata sin tallar (10 mo c/u).\n• Arco noreste: Puerta de lodo hacia el Área 13 (solo pasa quien esté cubierto de barro).',
          monsters: [],
          handouts: [],
          loot: [
            { name: 'Bote plegable (cubo de teca)', weight: 40 },
            { name: '10 x Ágata sin tallar (10 mo c/u)', weight: 10 },
          ],
        },
        {
          id: 'area_12',
          name: '12. Jefe Gullygug',
          readAloud:
            'Una caverna cálida cargada de nubes de vapor acre. Cuatro humanoides rana armados se agachan alrededor de un brasero inhalando sus emanaciones. Otros cinco dormitan apiñados en pequeñas pozas de lodo. Un cofre de mimbre y una cesta con doce garrotes ocupan una esquina.',
          bodyText:
            '• Korro el Resplandeciente (Jefe) y 3 guardias: Empuña la lanza mágica Matabichos (+1 ataque/daño, +1d6 fuego contra insectos) con moscas gigantes asadas ensartadas. Ve a los intrusos como carne exótica para su clientela.\n• 5 gullygugs durmientes: Roncan en lodo Caliente; inquietos en Frío.\n• Cofre de mimbre: Contiene 515 mo.',
          monsters: [
            {
              name: 'Korro el Resplandeciente',
              hp: 8,
              ac: '14',
              fixedHp: 8,
              bestiary: MON_KORRO,
              isLeader: true,
              loot: [{ name: 'Lanza Matabichos (+1, +1d6 fuego vs insectos)', weight: 30 }],
            },
            { name: 'Guardia gullygug (A)', hp: 8, ac: '14', fixedHp: 8, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Guardia gullygug (B)', hp: 7, ac: '14', fixedHp: 7, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Guardia gullygug (C)', hp: 5, ac: '14', fixedHp: 5, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Gullygug durmiente (A)', hp: 4, ac: '14', fixedHp: 4, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Gullygug durmiente (B)', hp: 4, ac: '14', fixedHp: 4, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Gullygug durmiente (C)', hp: 3, ac: '14', fixedHp: 3, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Gullygug durmiente (D)', hp: 2, ac: '14', fixedHp: 2, bestiary: MON_GULLYGUG_GUERRERO },
            { name: 'Gullygug durmiente (E)', hp: 1, ac: '14', fixedHp: 1, bestiary: MON_GULLYGUG_GUERRERO },
          ],
          handouts: [],
          loot: [
            { name: '515 mo', weight: 515 },
            { name: 'Lanza Matabichos (+1, +1d6 fuego vs insectos)', weight: 30 },
          ],
        },
        {
          id: 'area_13',
          name: '13. Cueva de Estalactitas',
          readAloud:
            'Cortinas goteantes de colada calcárea cuelgan del techo sobre una poza de agua oscura que cubre todo el suelo. En la pared oeste, abriendo directamente sobre la superficie del agua, se alza un arco de piedra grabado con glifos alrededor de un muro blanco impoluto.',
          bodyText:
            '• Poza (10\' profundidad): Lava cualquier resto de lodo, impidiendo al lorggoide (y a quien caiga en el agua) cruzar la Puerta de Lodo hacia el Área 11 hasta volver a mancharse de barro.',
          monsters: [],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_14',
          name: '14. Cámara de Incubación',
          readAloud:
            'Una caverna natural anegada de barro. Seis huevos gigantes de 4 pies de alto, moteados en amarillo verdoso, reposan semihundidos en el lodo. Varias piedras dispuestas en espiral forman un sendero sobre la superficie.',
          bodyText:
            '• Lodo según Área 6:\n  - Caliente: 6\' de lodo hirviendo (1d6 daño/asalto al sumergirse).\n  - Frío: Suelo rocoso solidificado; huevos incrustados.\n• Huevos: Si permanecen en lodo hirviendo acabarán eclosionando en 6 nuevos lorggoides (ver Epílogo). Pueden destruirse fácilmente con armas, derramando cieno verde.\n• Sendero: Se puede saltar fácilmente de piedra en piedra.',
          monsters: [],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_15',
          name: '15. Guarida del Lorggoide',
          readAloud:
            'Una cámara excavada con muros devorados por coladas anaranjadas, estalactitas afiladas y gruesas estalagmitas. El lado norte lo ocupa una gran poza gorgoteante sembrada de huesos. En su centro yace una masa palpitante de barro coagulado, ramas y restos que emite un rítmico sonido de succión; destellos metálicos relucen incrustados en su cuerpo.',
          bodyText:
            '• Poza:\n  - Caliente: El lorggoide se revuelca inmune al calor; el lodo inflige 1d6 daño/asalto.\n  - Frío: El lorggoide queda inmovilizado en lodo sólido; si se acercan, escupe ácido (3d6, 30\', TS Aliento 1/2) y se libera en 1d4 asaltos.\n• Lorggoide (22 PG, XP 300): Inmune a veneno, fuego y calor. Pico (1d8) + 4 tentáculos (1d4, CA 16, 6 PG c/u) o escupitajo ácido (3/día). Lleva 257 mo pegadas al cuerpo.',
          monsters: [
            {
              name: 'Lorggoide',
              hp: 22,
              ac: '14',
              fixedHp: 22,
              bestiary: MON_LORGGUIDO,
              loot: [{ name: '257 mo', weight: 257 }],
            },
          ],
          handouts: [{ title: 'El Lorggoide', url: '/assets/adventure/lorggoid.png' }],
          loot: [{ name: '257 mo', weight: 257 }],
        },
        {
          id: 'area_16',
          name: '16. Baños Sagrados',
          readAloud:
            'Una sala abovedada con intenso aroma a tierra húmeda. Ocho bañeras rectangulares de lodo están excavadas en el suelo; junto a cada una se alza la estatua de un simio en cuclillas adoptando una postura distinta.',
          bodyText: [
            '• Condición: En Caliente son baños tibios (bañarse ≥ 1 turno activa la magia). En Frío están solidificados salvo la Poza F (agua limpia).',
            '• TABLA DE EFECTOS DE LOS BAÑOS DE LODO (1 turno):',
            '  A · Manos juntas rezando: Cura 1d6+1 PG (1 vez/día por PJ).',
            '  B · Brazos cruzados frotándose: Crece denso pelaje simiesco por todo el cuerpo.',
            '  C · Ojos cerrados, manos tras la nuca: Sueño mágico durante 1d6 turnos.',
            '  D · Flexionando bíceps: +1 al ataque y daño cuerpo a cuerpo durante 1 hora.',
            '  E · Manos cubriendo los ojos: Invisibilidad 1 turno (termina al atacar o lanzar conjuro).',
            '  F · Rascándose la coronilla: Agua normal, sin efecto.',
            '  G · Barbilla sobre el puño: TS vs Hechizos o envejecer 10 años.',
            '  H · Tapándose la nariz: 1 punto de daño por asalto y disuelve el metal.',
          ].join('\n'),
          monsters: [],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_17',
          name: '17. Cripta de los Sacerdotes Simio',
          readAloud:
            'Fragmentos de cerámica y huesos polvorientos cubren el suelo. Las paredes lucen espirales continuas pintadas en ocre rojo. Tres sarcófagos de barro cocido esculpidos como simios de rostro estoico con mitras en espiral se alzan en nichos del muro norte.',
          bodyText:
            '• Al abrir cualquier sarcófago: Los huesos del suelo entrechocan y se ensamblan mágicamente en 8 esqueletos de simio (PG 8, 8, 7, 6, 4, 3, 2, 1).\n• Contenido (cada uno guarda un simio momificado):\n  - Oeste: Tablilla de arcilla (plegaria curativa en Común primitivo: un lanzador divino puede leerla para curar 1d6+1 PG al tacto; se deshace tras usarla).\n  - Central: 4 geodas púrpura brillantes (20 mo c/u).\n  - Este: Diadema de latón (25 mo) y tarro de fluido negro viscoso (TS vs Muerte o morir si se ingiere).',
          monsters: [
            { name: 'Esqueleto de simio (cripta 1)', hp: 8, ac: '12', fixedHp: 8, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (cripta 2)', hp: 8, ac: '12', fixedHp: 8, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (cripta 3)', hp: 7, ac: '12', fixedHp: 7, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (cripta 4)', hp: 6, ac: '12', fixedHp: 6, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (cripta 5)', hp: 4, ac: '12', fixedHp: 4, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (cripta 6)', hp: 3, ac: '12', fixedHp: 3, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (cripta 7)', hp: 2, ac: '12', fixedHp: 2, bestiary: MON_ESQUELETO_SIMIO },
            { name: 'Esqueleto de simio (cripta 8)', hp: 1, ac: '12', fixedHp: 1, bestiary: MON_ESQUELETO_SIMIO },
          ],
          handouts: [],
          loot: [
            { name: 'Tablilla de arcilla curativa (1d6+1 PG)', weight: 15 },
            { name: '4 x Geoda púrpura (20 mo c/u)', weight: 20 },
            { name: 'Diadema de latón (25 mo)', weight: 10 },
            { name: 'Tarro de fluido negro venenoso', weight: 10 },
          ],
        },
        {
          id: 'area_18',
          name: '18. Ídolo de Lorgg',
          readAloud:
            'Una cámara abovedada de 15 pies de altura con grabados en las paredes. Una estatua de piedra de 10 pies reposa sobre una plataforma inscrita al este: un simio gruñón de ojos verde gema con ocho tentáculos retorcidos brotando de sus hombros en lugar de brazos.',
          bodyText:
            '• Grabados: Simios adorando a la criatura, que les entrega 8 huevos gigantes; otra escena muestra monstruos tentaculares persiguiendo a humanos.\n• Inscripción: «LORGG, SEÑOR DE LOS MANANTIALES DE LODO».\n• Estatua: Sus ojos son dos crisolitos impecables (500 mo c/u). Hay que trepar para arrancarlos:\n  - Caliente: La cuenca vacía dispara un chorro de lodo hirviendo (1d6 daño a todos los presentes frente a la estatua; TS Aliento para mitad).\n  - Frío: Solo revela lodo solidificado tras el ojo.',
          monsters: [],
          handouts: [{ title: 'Ídolo de Lorgg', url: '/assets/adventure/idol_of_lorgg.png' }],
          loot: [
            { name: 'Crisolito verde (500 mo)', weight: 5 },
            { name: 'Crisolito verde (500 mo)', weight: 5 },
          ],
        },
        {
          id: 'area_19',
          name: '19. Antigua Sacristía',
          readAloud:
            'Bancos de piedra desmoronados yacen dispersos por la estancia. Túnicas mohosas cuelgan de ganchos en el muro este. En el muro sur se abre un arco de piedras grabado con extraños glifos alrededor de una sección de piedra limpia e impoluta.',
          bodyText:
            '• Túnicas: Vestiduras sacerdotales color tierra con espirales; se deshacen al tacto.\n• Arco sur: Puerta de lodo hacia el Área 20 (solo pasa quien esté cubierto de lodo).',
          monsters: [],
          handouts: [],
          loot: [],
        },
        {
          id: 'area_20',
          name: '20. Cámara Secreta',
          readAloud:
            'Cuatro pilares tallados con tentáculos enroscados rodean un estrado elevado en el centro, sobre el que descansan un amplio cofre de piedra y cuatro tinajas ovoides de barro selladas. Un gigantesco relieve de un rostro de simio en la pared trasera observa severo el estrado.',
          bodyText: [
            '• Cofre de piedra: Contiene 835 mo, 1.550 ml, 107 mc, un collar de oro y jade (400 mo) y la Espada de Lodo de Lorgg (+1 ataque/daño; las víctimas abatidas se transforman en estatuas de barro cocido).',
            '• 4 Tinajas selladas (romperlas provoca tirada de monstruo errante; sumergirlas en lodo caliente disuelve el sello sin ruido):',
            '  1. 5 trozos de ámbar (100 mo c/u).',
            '  2. Un ciempiés olvidadizo (2 PG, veneno amnesia 1d3 turnos).',
            '  3. 100 mo.',
            '  4. Una estatuilla de mono de plata (50 mo).',
            '• EPÍLOGO: Si los 6 huevos del Área 14 siguen en lodo hirviendo, acabarán eclosionando y asolando los asentamientos cercanos. Si rescataron a Bubbo (Área 10), pedirá escolta de regreso por el Bosque de Fnorm hacia un culto malvado.',
          ].join('\n'),
          monsters: [
            { name: 'Ciempiés olvidadizo (Tinaja 2)', hp: 2, ac: '10', fixedHp: 2, bestiary: MON_CIEMPIES_OLVIDADIZO },
          ],
          handouts: [{ title: 'Relieve de la Cámara Secreta', url: '/assets/adventure/vault_relief.png' }],
          loot: [
            { name: '835 mo', weight: 835 },
            { name: '1550 ml', weight: 1550 },
            { name: '107 mc', weight: 107 },
            { name: 'Collar de oro y jade (400 mo)', weight: 10 },
            { name: 'Espada de Lodo de Lorgg (+1)', weight: 60 },
            { name: '5 x Ámbar (100 mo c/u)', weight: 25 },
            { name: '100 mo', weight: 100 },
            { name: 'Estatuilla de mono de plata (50 mo)', weight: 20 },
          ],
        },
      ],
    },
  ],
};
