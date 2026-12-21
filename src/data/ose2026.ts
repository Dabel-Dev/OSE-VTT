import type {
  AbilityScores,
  Alignment,
  CharacterClassId,
  OSE2026HouseRules,
  RaceId,
  TreasureItem,
} from '../types/ose';
import type { ShopItem } from './oseRules';

export const OSE_2026_HOUSE_RULES_DEFAULT: OSE2026HouseRules = {
  deathsDoor: true,
  fighterCombatDominance: true,
  flankBonus2: true,
  maxHpLevel1: false,
  xpForMagicItems: false,
  noAlignmentLanguages: false,
};

export interface RaceDefinition {
  id: RaceId;
  label: string;
  reqText: string;
  checkReqs: (stats: AbilityScores) => boolean;
  abilityMods: Partial<AbilityScores>;
  infravision: string;
  languages: string[];
  traits: string[];
  maxLevelByClass?: Partial<Record<CharacterClassId, number>>;
  saveBonusVsMagic?: boolean; // Dwarf/Gnome/Halfling CON-based bonus vs magic/poison
}

export const OSE_2026_RACES: Record<RaceId, RaceDefinition> = {
  humano: {
    id: 'humano',
    label: 'Humano',
    reqText: 'Ninguno',
    checkReqs: () => true,
    abilityMods: {},
    infravision: 'Ninguna',
    languages: ['Común'],
    traits: ['Sin límite de nivel en ninguna clase', 'Versátil (+10% lealtad de séquito opcional)'],
  },
  enano: {
    id: 'enano',
    label: 'Enano',
    reqText: 'CON ≥ 9',
    checkReqs: (s) => s.con >= 9,
    abilityMods: { con: 1, car: -1 },
    infravision: '60’',
    languages: ['Común', 'Enano', 'Gnomo', 'Goblin', 'Kóbold'],
    traits: [
      'Infravisión 60’',
      'Detectar arquitectura subterránea (2 en 1d6)',
      'Detectar trampas de piedra/pozos (2 en 1d6)',
      'Bonificador de CON a TS vs Magia y Veneno',
      'Escuchar tras puertas (2 en 1d6)',
    ],
    saveBonusVsMagic: true,
  },
  elfo: {
    id: 'elfo',
    label: 'Elfo',
    reqText: 'INT ≥ 9',
    checkReqs: (s) => s.int >= 9,
    abilityMods: { des: 1, con: -1 },
    infravision: '60’',
    languages: ['Común', 'Élfico', 'Gnoll', 'Hobgoblin', 'Orco'],
    traits: [
      'Infravisión 60’',
      'Detectar puertas secretas (2 en 1d6)',
      'Inmunidad a la parálisis de gules',
      'Escuchar tras puertas (2 en 1d6)',
    ],
  },
  mediano: {
    id: 'mediano',
    label: 'Mediano',
    reqText: 'CON ≥ 9, DES ≥ 9',
    checkReqs: (s) => s.con >= 9 && s.des >= 9,
    abilityMods: { des: 1, fue: -1 },
    infravision: 'Ninguna',
    languages: ['Común', 'Mediano'],
    traits: [
      '+2 CA contra criaturas más grandes que humanos',
      '+1 al ataque con armas de proyectiles',
      '+1 iniciativa individual',
      'Esconderse (90% bosques / 2 en 1d6 subterráneo)',
      'Armas pequeñas/medianas',
    ],
    saveBonusVsMagic: true,
  },
  gnomo: {
    id: 'gnomo',
    label: 'Gnomo',
    reqText: 'CON ≥ 9, INT ≥ 9',
    checkReqs: (s) => s.con >= 9 && s.int >= 9,
    abilityMods: {},
    infravision: '90’',
    languages: ['Común', 'Gnomo', 'Enano', 'Kóbold'],
    traits: [
      'Infravisión 90’',
      '+2 CA contra criaturas más grandes que humanos',
      'Detectar arquitectura subterránea (2 en 1d6)',
      'Escuchar tras puertas (2 en 1d6)',
      'Bonificador de CON a TS vs Magia',
    ],
    saveBonusVsMagic: true,
  },
  semielfo: {
    id: 'semielfo',
    label: 'Semielfo',
    reqText: 'CAR ≥ 9, CON ≥ 9',
    checkReqs: (s) => s.car >= 9 && s.con >= 9,
    abilityMods: {},
    infravision: '60’',
    languages: ['Común', 'Élfico'],
    traits: ['Infravisión 60’', 'Detectar puertas secretas (2 en 1d6)', 'Flexibilidad multiclase/profesión'],
  },
  semiorco: {
    id: 'semiorco',
    label: 'Semiorco',
    reqText: 'Ninguno',
    checkReqs: () => true,
    abilityMods: { fue: 1, con: 1, car: -2 },
    infravision: '60’',
    languages: ['Común', 'Orco'],
    traits: ['Infravisión 60’', 'FUE +1, CON +1, CAR -2', 'Resistencia brutal en combate cuerpo a cuerpo'],
  },
  drow: {
    id: 'drow',
    label: 'Drow (Elfo Oscuro)',
    reqText: 'INT ≥ 9',
    checkReqs: (s) => s.int >= 9,
    abilityMods: { des: 1, con: -1 },
    infravision: '90’',
    languages: ['Común', 'Élfico', 'Subterráneo', 'Araña'],
    traits: [
      'Infravisión 90’',
      'Sensibilidad a la luz brillante (-2 ataque, -1 CA bajo sol)',
      'Magia innata (Oscuridad 1/día)',
      'Detectar puertas secretas (2 en 1d6)',
      '+2 TS contra magia',
    ],
  },
  duergar: {
    id: 'duergar',
    label: 'Duergar (Enano Gris)',
    reqText: 'CON ≥ 9, INT ≥ 9',
    checkReqs: (s) => s.con >= 9 && s.int >= 9,
    abilityMods: { con: 1, car: -1 },
    infravision: '90’',
    languages: ['Común', 'Enano', 'Subterráneo'],
    traits: [
      'Infravisión 90’',
      'Sensibilidad a la luz (-2 ataque bajo sol)',
      'Sigilo subterráneo mejorado (3 en 1d6)',
      'Inmunidad a parálisis, ilusiones y venenos (-2/+4 según regla)',
    ],
    saveBonusVsMagic: true,
  },
  svirfneblin: {
    id: 'svirfneblin',
    label: 'Svirfneblin (Gnomo Profundo)',
    reqText: 'CON ≥ 9',
    checkReqs: (s) => s.con >= 9,
    abilityMods: {},
    infravision: '90’',
    languages: ['Común', 'Gnomo', 'Subterráneo'],
    traits: [
      'Infravisión 90’',
      'Piel pétrea (+2 CA natural base, mejora con nivel)',
      'Camuflaje en roca (4 en 1d6)',
      '+2 a todas las tiradas de salvación',
    ],
    saveBonusVsMagic: true,
  },
};

export interface Class2026Meta {
  id: CharacterClassId;
  label: string;
  hd: number;
  maxLevel: number;
  primeReqs: (keyof AbilityScores)[];
  reqText: string;
  checkReqs?: (s: AbilityScores) => boolean;
  allowedAlignments?: Alignment[];
  canCast: 'none' | 'arcane' | 'divine' | 'druid' | 'illusionist' | 'ranger';
  armorDesc: string;
  weaponDesc: string;
  xpTable: number[];
  titles: string[];
  combatTier: 'martial' | 'semi' | 'caster';
  saveGroup: CharacterClassId;
  traits: string[];
  hasSkills?: 'thief' | 'acrobat' | 'assassin' | 'barbarian' | 'bard';
  hasTurnUndead?: boolean;
  turnOffset?: number;
}

export const OSE_2026_CLASSES: Record<CharacterClassId, Class2026Meta> = {
  guerrero: {
    id: 'guerrero',
    label: 'Guerrero',
    hd: 8,
    maxLevel: 14,
    primeReqs: ['fue'],
    reqText: 'Ninguno',
    canCast: 'none',
    armorDesc: 'Todas las armaduras y escudos',
    weaponDesc: 'Todas las armas',
    xpTable: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000, 240000, 360000, 480000, 600000, 720000, 840000],
    titles: ['Veterano', 'Guerrero', 'Espadachín', 'Héroe', 'Espadachín Maestro', 'Mirmidón', 'Campeón', 'Superhéroe', 'Señor'],
    combatTier: 'martial',
    saveGroup: 'guerrero',
    traits: ['Dominio Marcial (2026): ataques múltiples vs criaturas de ≤1 DG', 'Construir fortaleza al nivel 9'],
  },
  clerigo: {
    id: 'clerigo',
    label: 'Clérigo',
    hd: 6,
    maxLevel: 14,
    primeReqs: ['sab'],
    reqText: 'Ninguno',
    canCast: 'divine',
    armorDesc: 'Todas las armaduras y escudos',
    weaponDesc: 'Solo armas contundentes (maza, martillo, bastón, honda, garrote)',
    xpTable: [0, 1500, 3000, 6000, 12000, 25000, 50000, 100000, 200000, 300000, 400000, 500000, 600000, 700000],
    titles: ['Acólito', 'Adepto', 'Sacerdote', 'Vicario', 'Curado', 'Anciano', 'Obispo', 'Lama', 'Patriarca'],
    combatTier: 'semi',
    saveGroup: 'clerigo',
    traits: ['Expulsar no muertos (2d6)', 'Magia Divina desde nivel 2'],
    hasTurnUndead: true,
    turnOffset: 0,
  },
  mago: {
    id: 'mago',
    label: 'Mago',
    hd: 4,
    maxLevel: 14,
    primeReqs: ['int'],
    reqText: 'Ninguno',
    canCast: 'arcane',
    armorDesc: 'Sin armadura ni escudo',
    weaponDesc: 'Daga y bastón',
    xpTable: [0, 2500, 5000, 10000, 20000, 40000, 80000, 150000, 300000, 450000, 600000, 750000, 900000, 1050000],
    titles: ['Médium', 'Vidente', 'Conjurador', 'Hechicero', 'Encantador', 'Brujo', 'Mago', 'Nigromante', 'Mago Supremo'],
    combatTier: 'caster',
    saveGroup: 'mago',
    traits: ['Magia Arcana desde nivel 1', 'Grimorio personal y pergaminos'],
  },
  ladron: {
    id: 'ladron',
    label: 'Ladrón',
    hd: 4,
    maxLevel: 14,
    primeReqs: ['des'],
    reqText: 'Ninguno',
    canCast: 'none',
    armorDesc: 'Solo armadura de cuero (sin escudo)',
    weaponDesc: 'Todas las armas',
    xpTable: [0, 1200, 2400, 4800, 9600, 20000, 40000, 80000, 160000, 280000, 400000, 520000, 640000, 760000],
    titles: ['Aprendiz', 'Ratero', 'Salteador', 'Ladrón', 'Cortabolsas', 'Asaltante', 'Bandido', 'Experto', 'Maestro Ladrón'],
    combatTier: 'semi',
    saveGroup: 'ladron',
    traits: ['Apuñalar por la espalda (+4 ataque, daño multiplicado)', 'Habilidades de Ladrón', 'Leer pergaminos desde Nv 10'],
    hasSkills: 'thief',
  },
  acrobata: {
    id: 'acrobata',
    label: 'Acróbata',
    hd: 4,
    maxLevel: 14,
    primeReqs: ['des'],
    reqText: 'DES ≥ 9',
    checkReqs: (s) => s.des >= 9,
    canCast: 'none',
    armorDesc: 'Solo armadura de cuero (sin escudo)',
    weaponDesc: 'Armas de proyectil, dagas, lanzas, bastón, espada corta',
    xpTable: [0, 1200, 2400, 4800, 9600, 20000, 40000, 80000, 160000, 280000, 400000, 520000, 640000, 760000],
    titles: ['Aprendiz', 'Saltimbanqui', 'Equilibrista', 'Volatinero', 'Acróbata', 'Maestro Acróbata'],
    combatTier: 'semi',
    saveGroup: 'ladron',
    traits: [
      'Evasión en combate (-4 contra ataques cuando no ataca)',
      'Saltar y rodar sobre enemigos',
      'Caída segura (reduce daño de caída)',
      'Escalar, Equilibrio, Moverse en silencio, Ocultarse',
    ],
    hasSkills: 'acrobat',
  },
  asesino: {
    id: 'asesino',
    label: 'Asesino',
    hd: 4,
    maxLevel: 14,
    primeReqs: ['des'],
    reqText: 'FUE ≥ 9, DES ≥ 9',
    checkReqs: (s) => s.fue >= 9 && s.des >= 9,
    allowedAlignments: ['Neutral', 'Caótico'],
    canCast: 'none',
    armorDesc: 'Armadura de cuero y escudo (2026)',
    weaponDesc: 'Todas las armas',
    xpTable: [0, 1500, 3000, 6000, 12000, 25000, 50000, 100000, 200000, 320000, 440000, 560000, 680000, 800000],
    titles: ['Sicario', 'Matón', 'Asaltante', 'Espía', 'Verdugo', 'Asesino', 'Sombra', 'Maestro Asesino'],
    combatTier: 'semi',
    saveGroup: 'ladron',
    traits: [
      'Asesinato (sorpresa letal + tabla de muerte instantánea)',
      'Apuñalar por la espalda (+4 ataque, daño creciente 2026)',
      'Disfraces y venenos (fabricación desde Nv 9)',
    ],
    hasSkills: 'assassin',
  },
  barbaro: {
    id: 'barbaro',
    label: 'Bárbaro',
    hd: 8,
    maxLevel: 14,
    primeReqs: ['fue', 'con'],
    reqText: 'DES ≥ 9',
    checkReqs: (s) => s.des >= 9,
    canCast: 'none',
    armorDesc: 'Cuero, cuero tachonado, cota de malla (sin placas) y escudos',
    weaponDesc: 'Todas las armas',
    xpTable: [0, 2500, 5000, 10000, 18500, 37000, 75000, 150000, 300000, 450000, 600000, 750000, 900000, 1050000],
    titles: ['Salvaje', 'Merodeador', 'Bárbaro', 'Berserker', 'Señor de Guerra', 'Cacique', 'Rey Bárbaro'],
    combatTier: 'martial',
    saveGroup: 'barbaro',
    traits: [
      'Agilidad salvaje (+1 CA por cada 3 niveles sin armadura pesada)',
      'Miedo a la magia suavizado (OSE 2026: desconfianza gradual que mengua con el nivel)',
      'Ataque a criaturas que solo sufren magia (Nv 4+)',
      'Habilidades de selva: Escalar, Esconderse en maleza, Rastrear',
    ],
    hasSkills: 'barbarian',
  },
  bardo: {
    id: 'bardo',
    label: 'Bardo',
    hd: 6,
    maxLevel: 14,
    primeReqs: ['car'],
    reqText: 'DES ≥ 9, INT ≥ 9',
    checkReqs: (s) => s.des >= 9 && s.int >= 9,
    canCast: 'druid',
    armorDesc: 'Cuero y cota de malla (sin escudo)',
    weaponDesc: 'Todas las armas de 1 mano y arcos',
    xpTable: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000, 240000, 360000, 480000, 600000, 720000, 840000],
    titles: ['Rapsoda', 'Juglar', 'Trovador', 'Bardo', 'Escalbo', 'Maestro Bardo', 'Gran Bardo'],
    combatTier: 'semi',
    saveGroup: 'bardo',
    traits: [
      'Encantar mediante música (canción fascinadora)',
      'Tradición y leyendas (identificar objetos y rumores)',
      'Magia Druídica (Niveles 1–4 desde Nv 2)',
      'Contrahechizo musical (anula magia sonora/encanto)',
    ],
    hasSkills: 'bard',
  },
  druida: {
    id: 'druida',
    label: 'Druida',
    hd: 6,
    maxLevel: 14,
    primeReqs: ['sab'],
    reqText: 'Ninguno',
    allowedAlignments: ['Neutral'],
    canCast: 'druid',
    armorDesc: 'Armadura de cuero y escudo de madera (sin metal)',
    weaponDesc: 'Bastón, daga, garrote, hoz, honda, lanza',
    xpTable: [0, 2000, 4000, 7500, 12500, 20000, 35000, 60000, 90000, 125000, 200000, 300000, 750000, 1500000],
    titles: ['Aspirante', 'Iniciado', 'Ovate', 'Vigilante', 'Druida', 'Archidruida', 'Gran Druida'],
    combatTier: 'semi',
    saveGroup: 'druida',
    traits: [
      'Magia de Druida desde nivel 1',
      'Idioma secreto de los druidas',
      'Inmunidad a encantos de criaturas silvestres (Nv 3+)',
      'Cambio de forma animal (3/día desde Nv 7)',
    ],
  },
  ilusionista: {
    id: 'ilusionista',
    label: 'Ilusionista',
    hd: 4,
    maxLevel: 14,
    primeReqs: ['int'],
    reqText: 'DES ≥ 9',
    checkReqs: (s) => s.des >= 9,
    canCast: 'illusionist',
    armorDesc: 'Sin armadura ni escudo',
    weaponDesc: 'Daga y bastón',
    xpTable: [0, 2500, 5000, 10000, 20000, 40000, 80000, 150000, 300000, 450000, 600000, 750000, 900000, 1050000],
    titles: ['Prestidigitador', 'Ilusionista', 'Fantasmagorista', 'Miragista', 'Hechicero de Sombras', 'Archilusionista'],
    combatTier: 'caster',
    saveGroup: 'mago',
    traits: ['Magia de Ilusionista desde nivel 1', 'Leer magia y conjurar espectros'],
  },
  caballero: {
    id: 'caballero',
    label: 'Caballero',
    hd: 8,
    maxLevel: 14,
    primeReqs: ['fue'],
    reqText: 'CON ≥ 9, DES ≥ 9',
    checkReqs: (s) => s.con >= 9 && s.des >= 9,
    canCast: 'none',
    armorDesc: 'Cota de malla, cota de placas o armadura completa y escudo',
    weaponDesc: 'Todas las armas cuerpo a cuerpo (prohibidas armas a distancia por código de honor)',
    xpTable: [0, 2500, 5000, 10000, 20000, 40000, 80000, 160000, 280000, 400000, 520000, 640000, 760000, 880000],
    titles: ['Escudero', 'Caballero Andante', 'Caballero', 'Paladín Honorario', 'Barón', 'Señor Caballero'],
    combatTier: 'martial',
    saveGroup: 'guerrero',
    traits: [
      'Código de caballería OSE 2026 (honor refinado sin penalizaciones suicidas)',
      'Maestría montada (+1 ataque montado, carga devastadora)',
      'Inmunidad a efectos de miedo y hospitalidad noble',
    ],
  },
  paladin: {
    id: 'paladin',
    label: 'Paladín',
    hd: 8,
    maxLevel: 14,
    primeReqs: ['fue', 'sab'],
    reqText: 'CAR ≥ 9',
    checkReqs: (s) => s.car >= 9,
    allowedAlignments: ['Legal'],
    canCast: 'divine',
    armorDesc: 'Todas las armaduras y escudos',
    weaponDesc: 'Todas las armas',
    xpTable: [0, 2750, 5500, 11000, 22000, 45000, 90000, 180000, 350000, 525000, 700000, 875000, 1050000, 1225000],
    titles: ['Galante', 'Escudero Sagrado', 'Paladín', 'Caballero Santo', 'Campeón de la Ley', 'Cruzado'],
    combatTier: 'martial',
    saveGroup: 'paladin',
    traits: [
      '+2 a todas las tiradas de salvación',
      'Imposición de manos (2 PG/nivel 1/día) y curar enfermedades',
      'Expulsar no muertos (desde Nv 3, como Clérigo Nv-2)',
      'Aura de protección (10’ radio) y Espada Sagrada (Nv 4+)',
      'Conjuros de Clérigo desde nivel 9',
    ],
    hasTurnUndead: true,
    turnOffset: -2,
  },
  explorador: {
    id: 'explorador',
    label: 'Explorador',
    hd: 8,
    maxLevel: 14,
    primeReqs: ['fue'],
    reqText: 'CON ≥ 9, SAB ≥ 9',
    checkReqs: (s) => s.con >= 9 && s.sab >= 9,
    allowedAlignments: ['Legal', 'Neutral'],
    canCast: 'ranger',
    armorDesc: 'Cuero, cuero tachonado, cota de malla y escudos (sin placas)',
    weaponDesc: 'Todas las armas',
    xpTable: [0, 2250, 4500, 9000, 18000, 36000, 75000, 150000, 300000, 450000, 600000, 750000, 900000, 1050000],
    titles: ['Corredor', 'Batidor', 'Explorador', 'Montaraz', 'Guardián', 'Señor de las Fronteras'],
    combatTier: 'martial',
    saveGroup: 'guerrero',
    traits: [
      'Matagigantes (OSE 2026: +1/nivel al daño vs gigantes, ogros, trolls, trasgoides)',
      'Rastrear en exteriores e interiores (100% / 65%+)',
      'Sorpresa ventajosa en naturaleza (3 en 1d6)',
      'Conjuros de Druida (Nv 8+) y Mago (Nv 9+)',
    ],
  },
  // Opcional Clásico si se elige Raza-como-Clase dentro de 2026
  enano: {
    id: 'enano',
    label: 'Enano (Clásico)',
    hd: 8,
    maxLevel: 12,
    primeReqs: ['fue'],
    reqText: 'CON ≥ 9',
    checkReqs: (s) => s.con >= 9,
    canCast: 'none',
    armorDesc: 'Todas las armaduras y escudos',
    weaponDesc: 'Sin armas largas ni a dos manos',
    xpTable: [0, 2200, 4400, 8800, 17000, 35000, 70000, 140000, 270000, 400000, 530000, 660000],
    titles: ['Veterano Enano', 'Guerrero Enano', 'Espadachín Enano', 'Héroe Enano', 'Mirmidón Enano', 'Campeón Enano', 'Señor Enano'],
    combatTier: 'martial',
    saveGroup: 'enano',
    traits: ['Infravisión 60’', 'Detectar trampas/construcción (2 en 1d6)'],
  },
  elfo: {
    id: 'elfo',
    label: 'Elfo (Clásico)',
    hd: 6,
    maxLevel: 10,
    primeReqs: ['fue', 'int'],
    reqText: 'INT ≥ 9',
    checkReqs: (s) => s.int >= 9,
    canCast: 'arcane',
    armorDesc: 'Todas las armaduras y escudos',
    weaponDesc: 'Todas las armas',
    xpTable: [0, 4000, 8000, 16000, 32000, 64000, 120000, 250000, 400000, 600000],
    titles: ['Veterano/Médium', 'Guerrero/Vidente', 'Espadachín/Conjurador', 'Héroe/Hechicero', 'Campeón/Brujo', 'Señor/Mago'],
    combatTier: 'martial',
    saveGroup: 'elfo',
    traits: ['Infravisión 60’', 'Magia Arcana + Combate marcial', 'Inmune a parálisis de gules'],
  },
  mediano: {
    id: 'mediano',
    label: 'Mediano (Clásico)',
    hd: 6,
    maxLevel: 8,
    primeReqs: ['fue', 'des'],
    reqText: 'CON ≥ 9, DES ≥ 9',
    checkReqs: (s) => s.con >= 9 && s.des >= 9,
    canCast: 'none',
    armorDesc: 'Armaduras adaptadas a su tamaño y escudos',
    weaponDesc: 'Armas pequeñas/medianas',
    xpTable: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000],
    titles: ['Veterano Mediano', 'Guerrero Mediano', 'Espadachín Mediano', 'Héroe Mediano', 'Sheriff Mediano'],
    combatTier: 'martial',
    saveGroup: 'mediano',
    traits: ['+2 CA vs criaturas grandes', '+1 ataque proyectiles', 'Esconderse en maleza (90%)'],
  },
};

export const OSE_2026_CLASS_ORDER: CharacterClassId[] = [
  'guerrero',
  'clerigo',
  'mago',
  'ladron',
  'acrobata',
  'asesino',
  'barbaro',
  'bardo',
  'druida',
  'ilusionista',
  'caballero',
  'paladin',
  'explorador',
];

export const OSE_2026_LANGUAGES = [
  'Común',
  'Subterráneo',
  'Druídico',
  'Enano',
  'Élfico',
  'Gnomo',
  'Mediano',
  'Dracónido',
  'Gnoll',
  'Goblin',
  'Hobgoblin',
  'Kóbold',
  'Orco',
  'Osgo',
  'Ogro',
  'Gárgola',
  'Harpía',
  'Hombre lagarto',
  'Medusa',
  'Minotauro',
  'Pixie',
  'Doppelgänger',
  'Araña',
  'Dialecto humano',
];

// Tablas de conjuros OSE 2026 para clases avanzadas
export const SPELL_SLOTS_2026 = {
  druida: [
    null,
    [1, 0, 0, 0, 0],
    [2, 0, 0, 0, 0],
    [2, 1, 0, 0, 0],
    [2, 2, 0, 0, 0],
    [2, 2, 1, 0, 0],
    [2, 2, 2, 0, 0],
    [3, 2, 2, 1, 0],
    [3, 3, 2, 2, 0],
    [3, 3, 3, 2, 1],
    [3, 3, 3, 3, 2],
    [4, 4, 3, 3, 2],
    [4, 4, 4, 3, 3],
    [4, 4, 4, 4, 3],
    [5, 5, 4, 4, 4],
  ] as (number[] | null)[],
  ilusionista: [
    null,
    [1, 0, 0, 0, 0, 0],
    [2, 0, 0, 0, 0, 0],
    [2, 1, 0, 0, 0, 0],
    [2, 2, 0, 0, 0, 0],
    [2, 2, 1, 0, 0, 0],
    [2, 2, 2, 0, 0, 0],
    [3, 2, 2, 1, 0, 0],
    [3, 3, 2, 2, 0, 0],
    [3, 3, 3, 2, 1, 0],
    [3, 3, 3, 3, 2, 0],
    [4, 3, 3, 3, 2, 1],
    [4, 4, 3, 3, 3, 2],
    [4, 4, 4, 3, 3, 3],
    [4, 4, 4, 4, 3, 3],
  ] as (number[] | null)[],
  bardo: [
    null,
    [0, 0, 0, 0],
    [1, 0, 0, 0],
    [2, 0, 0, 0],
    [2, 1, 0, 0],
    [2, 2, 0, 0],
    [2, 2, 1, 0],
    [2, 2, 2, 0],
    [3, 2, 2, 1],
    [3, 3, 2, 2],
    [3, 3, 3, 2],
    [3, 3, 3, 3],
    [4, 3, 3, 3],
    [4, 4, 3, 3],
    [4, 4, 4, 3],
  ] as (number[] | null)[],
  paladin: [
    null,
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [1, 0, 0],
    [2, 0, 0],
    [2, 1, 0],
    [2, 2, 0],
    [2, 2, 1],
    [3, 2, 1],
  ] as (number[] | null)[],
  exploradorDruida: [
    null,
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [1, 0, 0],
    [1, 0, 0],
    [2, 0, 0],
    [2, 1, 0],
    [2, 1, 0],
    [2, 2, 0],
    [2, 2, 1],
  ] as (number[] | null)[],
  exploradorMago: [
    null,
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [0, 0, 0],
    [1, 0, 0],
    [1, 0, 0],
    [2, 0, 0],
    [2, 1, 0],
    [2, 1, 0],
    [2, 2, 0],
  ] as (number[] | null)[],
};

export function getSavingThrows2026(
  charClass: CharacterClassId,
  level: number,
  race: RaceId = 'humano',
  conScore = 10
): [number, number, number, number, number] {
  const l = Math.max(1, Math.min(14, level || 1));
  const grp = OSE_2026_CLASSES[charClass]?.saveGroup || charClass;
  let base: [number, number, number, number, number] = [13, 14, 13, 16, 15];

  if (grp === 'clerigo') {
    if (l <= 4) base = [11, 12, 14, 16, 15];
    else if (l <= 8) base = [9, 10, 12, 14, 12];
    else if (l <= 12) base = [6, 7, 9, 11, 9];
    else base = [3, 5, 7, 8, 7];
  } else if (grp === 'druida') {
    if (l <= 4) base = [11, 12, 14, 16, 15];
    else if (l <= 8) base = [9, 10, 12, 14, 12];
    else if (l <= 12) base = [6, 7, 9, 11, 9];
    else base = [3, 5, 7, 8, 7];
  } else if (grp === 'paladin') {
    // Paladín en OSE 2026: +2 a todas las TS respecto a Guerrero
    if (l <= 3) base = [10, 11, 12, 13, 14];
    else if (l <= 6) base = [8, 9, 10, 11, 12];
    else if (l <= 9) base = [6, 7, 8, 8, 10];
    else if (l <= 12) base = [4, 5, 6, 6, 8];
    else base = [2, 3, 4, 3, 6];
  } else if (grp === 'barbaro') {
    if (l <= 3) base = [10, 13, 12, 15, 16];
    else if (l <= 6) base = [8, 11, 10, 13, 13];
    else if (l <= 9) base = [6, 9, 8, 10, 10];
    else if (l <= 12) base = [4, 7, 6, 8, 8];
    else base = [3, 5, 4, 5, 6];
  } else if (grp === 'bardo') {
    if (l <= 4) base = [13, 14, 13, 16, 15];
    else if (l <= 8) base = [11, 12, 11, 14, 13];
    else if (l <= 12) base = [9, 10, 9, 12, 11];
    else base = [7, 8, 7, 10, 9];
  } else if (grp === 'enano' || grp === 'mediano') {
    if (l <= 3) base = [8, 9, 10, 13, 12];
    else if (l <= 6) base = [6, 7, 8, 10, 10];
    else if (l <= 9) base = [4, 5, 6, 7, 8];
    else base = [2, 3, 4, 4, 6];
  } else if (grp === 'elfo') {
    if (l <= 3) base = [12, 13, 13, 15, 15];
    else if (l <= 6) base = [10, 11, 11, 13, 12];
    else if (l <= 9) base = [8, 9, 9, 10, 10];
    else base = [6, 7, 8, 8, 8];
  } else if (grp === 'guerrero') {
    if (l <= 3) base = [12, 13, 14, 15, 16];
    else if (l <= 6) base = [10, 11, 12, 13, 14];
    else if (l <= 9) base = [8, 9, 10, 10, 12];
    else if (l <= 12) base = [6, 7, 8, 8, 10];
    else base = [4, 5, 6, 5, 8];
  } else if (grp === 'ladron') {
    if (l <= 4) base = [13, 14, 13, 16, 15];
    else if (l <= 8) base = [12, 13, 11, 14, 13];
    else if (l <= 12) base = [10, 11, 9, 12, 10];
    else base = [8, 9, 7, 10, 8];
  } else {
    // mago / ilusionista
    if (l <= 5) base = [13, 14, 13, 16, 15];
    else if (l <= 10) base = [11, 12, 11, 14, 12];
    else base = [8, 9, 8, 11, 8];
  }

  // Racial save bonuses in OSE 2026 (CON bonus vs poison/wands/spells for Enano/Gnomo/Mediano/Duergar/Svirfneblin)
  const raceMeta = OSE_2026_RACES[race];
  if (raceMeta?.saveBonusVsMagic && grp !== 'enano' && grp !== 'mediano') {
    const conBonus = conScore >= 18 ? 4 : conScore >= 15 ? 3 : conScore >= 11 ? 2 : conScore >= 7 ? 1 : 0;
    if (conBonus > 0) {
      base = [
        Math.max(2, base[0] - conBonus),
        Math.max(2, base[1] - conBonus),
        base[2],
        base[3],
        Math.max(2, base[4] - conBonus),
      ];
    }
  } else if (race === 'svirfneblin' || race === 'drow') {
    base = [
      Math.max(2, base[0] - 2),
      Math.max(2, base[1] - 2),
      Math.max(2, base[2] - 2),
      Math.max(2, base[3] - 2),
      Math.max(2, base[4] - 2),
    ];
  }

  return base;
}

export interface SpecialistSkillRow {
  label: string;
  values: [string, string][]; // [Name, Value%]
}

export function getSpecialClassSkills2026(charClass: CharacterClassId, level: number): SpecialistSkillRow | null {
  const lv = Math.max(1, Math.min(14, level || 1));
  if (charClass === 'acrobata') {
    const ac = Math.min(99, 75 + lv * 2);
    const eq = Math.min(99, 55 + lv * 3);
    const cs = Math.min(99, 10 + lv * 4);
    const ms = Math.min(99, 15 + lv * 5);
    const es = Math.min(99, 10 + lv * 5);
    return {
      label: 'Habilidades de Acróbata (OSE 2026)',
      values: [
        ['Escalar (AC)', `${ac}%`],
        ['Equilibrio (EQ)', `${eq}%`],
        ['Caída Segura (CS)', `${cs}%`],
        ['Moverse en Silencio (MS)', `${ms}%`],
        ['Esconderse (ES)', `${es}%`],
        ['Saltar / Rodar', '20’ / +4 CA'],
      ],
    };
  }
  if (charClass === 'asesino') {
    const as = Math.min(99, 25 + lv * 5);
    const dis = Math.min(99, 40 + lv * 4);
    const ms = Math.min(99, 15 + lv * 5);
    const es = Math.min(99, 10 + lv * 5);
    const er = lv >= 10 ? 83 : lv >= 6 ? 66 : lv >= 3 ? 50 : 33;
    const bs = lv >= 13 ? 'x5' : lv >= 9 ? 'x4' : lv >= 5 ? 'x3' : 'x2';
    return {
      label: 'Habilidades de Asesino (OSE 2026)',
      values: [
        ['Asesinato (sorpresa)', `${as}%`],
        ['Disfraz / Veneno', `${dis}%`],
        ['Moverse en Silencio', `${ms}%`],
        ['Esconderse en Sombras', `${es}%`],
        ['Escuchar Ruidos', `${er}%`],
        ['Apuñalar Espalda', `+4 / ${bs}`],
      ],
    };
  }
  if (charClass === 'barbaro') {
    const ac = Math.min(99, 65 + lv * 3);
    const ma = Math.min(95, 10 + lv * 5);
    const ra = Math.min(99, 40 + lv * 4);
    const er = lv >= 9 ? 66 : lv >= 5 ? 50 : 33;
    const magicFearNote = lv >= 8 ? 'Superado (Nv 8+)' : `TS +${Math.min(4, Math.floor((lv + 1) / 2))}`;
    return {
      label: 'Habilidades de Bárbaro (OSE 2026)',
      values: [
        ['Escalar (AC)', `${ac}%`],
        ['Esconderse en Maleza', `${ma}%`],
        ['Rastrear (RA)', `${ra}%`],
        ['Escuchar Ruidos', `${er}%`],
        ['Agilidad Salvaje', `+${Math.floor(lv / 3)} CA`],
        ['Desconfianza Mágica', magicFearNote],
      ],
    };
  }
  if (charClass === 'bardo') {
    const enc = Math.min(95, 25 + lv * 5);
    const ley = Math.min(99, 20 + lv * 5);
    const er = lv >= 10 ? 83 : lv >= 6 ? 66 : lv >= 3 ? 50 : 33;
    return {
      label: 'Habilidades de Bardo (OSE 2026)',
      values: [
        ['Encantar Música', `${enc}%`],
        ['Tradición y Leyendas', `${ley}%`],
        ['Escuchar Ruidos', `${er}%`],
        ['Contrahechizo Musical', 'Radio 30’'],
      ],
    };
  }
  return null;
}

export const OSE_SHOP_2026_DB: { cat: string; i: ShopItem[] }[] = [
  {
    cat: 'Armaduras y Escudos (OSE 2026)',
    i: [
      { n: 'Armadura Acolchada', p: 15, w: 150, d: 'CA 11 [8] · Muy ligera' },
      { n: 'Armadura de Cuero', p: 20, w: 200, d: 'CA 12 [7] · Ligera' },
      { n: 'Cuero Tachonado', p: 30, w: 250, d: 'CA 13 [6] · Ligera reforzada' },
      { n: 'Cota de Escamas / Anillas', p: 50, w: 400, d: 'CA 14 [5] · Media' },
      { n: 'Cota de Malla', p: 40, w: 400, d: 'CA 14 [5] · Pesada' },
      { n: 'Cota de Bandas', p: 65, w: 450, d: 'CA 15 [4] · Pesada' },
      { n: 'Cota de Tablillas', p: 80, w: 400, d: 'CA 15 [4] · Pesada' },
      { n: 'Cota de Placas', p: 60, w: 500, d: 'CA 16 [3] · Pesada' },
      { n: 'Armadura Completa', p: 120, w: 600, d: 'CA 17 [2] · Muy pesada (OSE 2026)' },
      { n: 'Escudo', p: 10, w: 100, d: '+1 CA [-1]' },
      { n: 'Escudo de madera (Druida)', p: 10, w: 80, d: '+1 CA [-1] · Sin metal' },
    ],
  },
  {
    cat: 'Armas cuerpo a cuerpo (OSE 2026)',
    i: [
      { n: 'Antorcha (1d4)', p: 0, w: 10, d: 'Daño 1d4 · 6 turnos de luz' },
      { n: 'Alabarda (1d10)', p: 10, w: 150, d: 'Daño 1d10 · 2 manos, Lenta, Contracarga' },
      { n: 'Arma de asta (1d10)', p: 7, w: 150, d: 'Daño 1d10 · 2 manos, Lenta, Contracarga' },
      { n: 'Bastón (1d4)', p: 2, w: 40, d: 'Daño 1d4 · 2 manos, Contundente' },
      { n: 'Cimitarra (1d6)', p: 8, w: 40, d: 'Daño 1d6 · Hoja curva' },
      { n: 'Daga (1d4)', p: 3, w: 10, d: 'Daño 1d4 · Arrojadiza (10/20/30)' },
      { n: 'Daga de plata (1d4)', p: 30, w: 10, d: 'Daño 1d4 · Plata, Arrojadiza (10/20/30)' },
      { n: 'Espada (1d8)', p: 10, w: 60, d: 'Daño 1d8' },
      { n: 'Espada bastarda (1d6+1)', p: 15, w: 80, d: 'Daño 1d6+1 (1M) o 1d8+1 (2M)' },
      { n: 'Espada a dos manos (1d10)', p: 15, w: 150, d: 'Daño 1d10 · 2 manos, Lenta' },
      { n: 'Espada corta (1d6)', p: 7, w: 30, d: 'Daño 1d6' },
      { n: 'Garrote (1d4)', p: 3, w: 50, d: 'Daño 1d4 · Contundente' },
      { n: 'Hacha de guerra (1d8)', p: 7, w: 50, d: 'Daño 1d8 · 2 manos, Lenta' },
      { n: 'Hacha de mano (1d6)', p: 4, w: 30, d: 'Daño 1d6 · Arrojadiza (10/20/30)' },
      { n: 'Hoz druídica (1d4)', p: 3, w: 15, d: 'Daño 1d4 · Permitida a Druidas' },
      { n: 'Lanza (1d6)', p: 4, w: 30, d: 'Daño 1d6 · Arrojadiza (20/40/60), Contracarga' },
      { n: 'Lanza de caballería (1d6)', p: 5, w: 120, d: 'Daño 1d6 · Doble daño cargando a caballo' },
      { n: 'Mangual (1d6)', p: 8, w: 40, d: 'Daño 1d6 · Contundente con cadena' },
      { n: 'Martillo de guerra (1d6)', p: 5, w: 30, d: 'Daño 1d6 · Contundente' },
      { n: 'Maza (1d6)', p: 5, w: 30, d: 'Daño 1d6 · Contundente' },
      { n: 'Maza pesada (1d8)', p: 10, w: 60, d: 'Daño 1d8 · Contundente, 2 manos' },
    ],
  },
  {
    cat: 'Armas a distancia (OSE 2026)',
    i: [
      { n: 'Arco corto (1d6)', p: 25, w: 30, d: 'Daño 1d6 · 2 manos (50/100/150)' },
      { n: 'Arco compuesto (1d6)', p: 50, w: 40, d: 'Daño 1d6 · 2 manos (60/120/180), bono FUE' },
      { n: 'Arco largo (1d6)', p: 40, w: 30, d: 'Daño 1d6 · 2 manos (70/140/210)' },
      { n: 'Ballesta (1d6)', p: 30, w: 50, d: 'Daño 1d6 · 2 manos, Lenta, Recarga (80/160/240)' },
      { n: 'Ballesta pesada (1d8)', p: 50, w: 80, d: 'Daño 1d8 · 2 manos, Lenta, Recarga (90/180/270)' },
      { n: 'Cerbatana (1d2)', p: 5, w: 10, d: 'Daño 1d2 + veneno · Dardos (10/20/30)' },
      { n: 'Dardo (1d4)', p: 2, w: 5, d: 'Daño 1d4 · Arrojadizo (15/30/45)' },
      { n: 'Honda (1d4)', p: 2, w: 20, d: 'Daño 1d4 · Contundente (40/80/160)' },
      { n: 'Jabalina (1d4)', p: 1, w: 20, d: 'Daño 1d4 · Arrojadiza (30/60/90)' },
    ],
  },
  {
    cat: 'Munición',
    i: [
      { n: 'Carcaj', p: 1, w: 0, d: 'Incluido en el peso del arco' },
      { n: 'Flechas (x20)', p: 5, w: 0, d: 'Carcaj de 20 (peso incluido en el arco)' },
      { n: 'Flecha con punta de plata (x1)', p: 5, w: 0, d: 'Daña monstruos inmunes a armas normales' },
      { n: 'Piedras de honda (x20)', p: 0, w: 0, d: 'Gratis (peso incluido en la honda)' },
      { n: 'Saetas (x30)', p: 10, w: 0, d: 'Estuche de 30 (peso incluido en la ballesta)' },
    ],
  },
  {
    cat: 'Equipo de aventura (1 moneda = 1 mo)',
    i: [
      { n: 'Aceite (1 frasco)', p: 2, w: 10, d: '1d8 fuego (2 rondas) o 24T en linterna' },
      { n: 'Acónito (1 manojo)', p: 10, w: 5 },
      { n: 'Agua bendita (1 vial)', p: 25, w: 5, d: '1d8 a no muertos (arrojadiza 10/30/50)' },
      { n: 'Ajo', p: 5, w: 5 },
      { n: 'Antorchas (x6)', p: 1, w: 60, d: 'Cada antorcha dura 6 turnos (30’ luz)' },
      { n: 'Clavos de hierro (x12)', p: 1, w: 10 },
      { n: 'Cuerda (50’)', p: 1, w: 50 },
      { n: 'Equipo de acampada / Manta', p: 4, w: 30 },
      { n: 'Equipo de escalada (arnés y pitones)', p: 15, w: 40 },
      { n: 'Espejo de acero', p: 5, w: 5 },
      { n: 'Estaca de madera y mazo', p: 3, w: 10 },
      { n: 'Garfio de anclaje', p: 25, w: 40 },
      { n: 'Herramientas de ladrón', p: 25, w: 10 },
      { n: 'Instrumento musical (Bardo)', p: 20, w: 20 },
      { n: 'Linterna', p: 10, w: 30, d: '30’ luz · Consume 1 frasco aceite / 24 turnos' },
      { n: 'Mochila', p: 5, w: 20, d: 'Capacidad hasta 400 mo' },
      { n: 'Muérdago sagrado (Druida)', p: 5, w: 1, d: 'Foco sagrado druídico' },
      { n: 'Odre de agua', p: 1, w: 10 },
      { n: 'Pértiga de madera (10’)', p: 1, w: 50 },
      { n: 'Raciones de hierro (7 días)', p: 15, w: 70 },
      { n: 'Raciones normales (7 días)', p: 5, w: 200 },
      { n: 'Saco (grande)', p: 2, w: 5, d: 'Capacidad hasta 600 mo' },
      { n: 'Saco (pequeño)', p: 1, w: 1, d: 'Capacidad hasta 200 mo' },
      { n: 'Símbolo sagrado (madera)', p: 2, w: 5 },
      { n: 'Símbolo sagrado (plata)', p: 25, w: 5 },
      { n: 'Yesca y pedernal', p: 3, w: 5 },
    ],
  },
  {
    cat: 'Pergaminos mágicos (OSE 2026)',
    i: [
      { n: 'Pergamino: Curar heridas leves', p: 100, w: 1, d: 'Magia Divina Nv 1' },
      { n: 'Pergamino: Proyectil mágico', p: 100, w: 1, d: 'Magia Arcana Nv 1' },
      { n: 'Pergamino: Dormir', p: 100, w: 1, d: 'Magia Arcana Nv 1' },
      { n: 'Pergamino: Escudo', p: 100, w: 1, d: 'Magia Arcana Nv 1' },
      { n: 'Pergamino: Enredar', p: 100, w: 1, d: 'Magia Druídica Nv 1' },
      { n: 'Pergamino: Abanico cromático', p: 100, w: 1, d: 'Magia de Ilusión Nv 1' },
      { n: 'Pergamino: Piel de corteza', p: 200, w: 1, d: 'Magia Druídica Nv 2' },
      { n: 'Pergamino: Desenfoque', p: 200, w: 1, d: 'Magia de Ilusión Nv 2' },
      { n: 'Pergamino: Bendición', p: 200, w: 1, d: 'Magia Divina Nv 2' },
      { n: 'Pergamino: Invisibilidad', p: 200, w: 1, d: 'Magia Arcana/Ilusión Nv 2' },
      { n: 'Pergamino: Llamar al relámpago', p: 300, w: 1, d: 'Magia Druídica Nv 3' },
      { n: 'Pergamino: Bola de fuego', p: 300, w: 1, d: 'Magia Arcana Nv 3' },
    ],
  },
];

export const TESOROS_2026_EXTRA: TreasureItem[] = [
  {
    nombre: 'Armadura de malla élfica +1',
    categoria: 'armadura',
    tirada: 'OSE 2026',
    descripcion: [
      'Cota de malla mágica ultrafina tejida por maestros herreros élficos (peso equivalente a cuero: 150 mo).',
      'Otorga CA 15 [4] (+1 mágico) y puede llevarse discretamente bajo ropas comunes.',
      'Regla 2026 (Talla de armadura mágica): Se ajusta mágicamente a la complexión de cualquier humanoide pequeño o mediano.',
    ],
  },
  {
    nombre: 'Armadura Completa +1',
    categoria: 'armadura',
    tirada: 'OSE 2026',
    descripcion: [
      'Armadura completa forjada mágicamente (OSE 2026): CA base 17 [2] + 1 = CA 18 [1].',
      'Peso estándar 600 mo; se ajusta mágicamente al portador según la regla de talla 2026.',
    ],
  },
  {
    nombre: 'Espada Bastarda +1 (Iluminadora)',
    categoria: 'espada',
    tirada: 'OSE 2026',
    descripcion: [
      'Espada bastarda mágica (+1 ataque/daño, 1d6+2 a 1M / 1d8+2 a 2M).',
      'Regla 2026 (Espadas y Dagas Mágicas Luminosas): Al desenvainarse emite luz de 30’ de radio a voluntad (35% en tablas clásicas, estándar 2026).',
    ],
  },
  {
    nombre: 'Espada Vorpal +3',
    categoria: 'espada',
    tirada: 'OSE 2026',
    descripcion: [
      'Arma legendaria (+3 al ataque y daño) temida en las tierras salvajes.',
      'Con un resultado natural de 20 en la tirada de ataque (o 19–20 según tabla de CA), decapita instantáneamente a cualquier criatura con cabeza.',
    ],
  },
  {
    nombre: 'Daga de Asesino +2 (Venenosa)',
    categoria: 'arma',
    tirada: 'OSE 2026',
    descripcion: [
      'Daga mágica de acero ennegrecido (+2 al ataque y daño).',
      '1/día tras un impacto por la espalda, la víctima debe superar salvación contra veneno o sufrir 2d6 de daño adicional.',
    ],
  },
  {
    nombre: 'Bastón de los Bosques',
    categoria: 'baston',
    tirada: 'OSE 2026',
    descripcion: [
      'Bastón sagrado reservado a Druidas y Exploradores (1d6+1 en combate).',
      'Permite lanzar: Enredar (1 carga), Piel de corteza (1 carga), Llamar al relámpago (2 cargas) y Pasar a través de las plantas (2 cargas).',
    ],
  },
  {
    nombre: 'Varita de Ilusiones',
    categoria: 'varita',
    tirada: 'OSE 2026',
    descripcion: [
      'Utilizable por Ilusionistas y Magos.',
      'Cada carga genera una Fuerza fantasmagórica completa (con sonido y movimiento) mientras el portador mantenga la varita alzada.',
    ],
  },
  {
    nombre: 'Laúd de Encantamiento',
    categoria: 'objeto_miscelaneo',
    tirada: 'OSE 2026',
    descripcion: [
      'Instrumento mágico de Bardo. Aumenta en +20% la probabilidad de Encantar con música y otorga +2 a salvaciones contra hechizos mentales mientras se toca.',
    ],
  },
  {
    nombre: 'Capa de Estrellas (+1 a +3)',
    categoria: 'objeto_miscelaneo',
    tirada: 'OSE 2026',
    descripcion: [
      'Manto oscuro bordado con constelaciones plateadas. Otorga +1 a CA y TS (o +2/+3 en oscuridad nocturna). Permite lanzar 3 dardos estelares por noche (1d4+2 cada uno).',
    ],
  },
  {
    nombre: 'Anillo de Almacenamiento Druídico',
    categoria: 'anillo',
    tirada: 'OSE 2026',
    descripcion: [
      'Anillo tallado en roble petrificado que almacena hasta 1d4 conjuros de Druida de niveles 1 a 3 listos para liberarse instantáneamente.',
    ],
  },
  {
    nombre: 'Pergamino de Druida / Ilusionista',
    categoria: 'pergamino',
    tirada: 'OSE 2026',
    descripcion: [
      'Pergamino inscrito con 1d3 conjuros de Druida o Ilusionista (determinados al azar). Los Bardos y Exploradores de alto nivel pueden descifrar pergaminos de Druida.',
    ],
  },
];
