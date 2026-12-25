import type {
  AbilityScores,
  ACSystem,
  ActiveEffect,
  Alignment,
  BestiaryMonster,
  CharacterClassId,
  CharacterState,
  CoinPurse,
  Combatant,
  EncumbranceMode,
  EquipmentItem,
  MonsterAttackOption,
  RaceId,
  RuleEdition,
  SpellDefinition,
  SpellEntry,
} from '../types/ose';
import {
  OSE_2026_CLASSES,
  OSE_2026_LANGUAGES,
  OSE_2026_RACES,
  OSE_SHOP_2026_DB,
  getSavingThrows2026,
} from './ose2026';
import { getSpellsDb } from './spells2026';

export const OSE_LANGUAGES = [
  'Osgo',
  'Doppelgänger',
  'Dracónido',
  'Enano',
  'Élfico',
  'Gárgola',
  'Gnoll',
  'Gnomo',
  'Goblin',
  'Mediano',
  'Harpía',
  'Hobgoblin',
  'Kóbold',
  'Hombre lagarto',
  'Medusa',
  'Minotauro',
  'Ogro',
  'Orco',
  'Pixie',
  'Dialecto humano',
];

export interface ShopItem {
  n: string;
  p: number; // Price in mo (gp)
  w: number; // Weight in coins (mo/cn)
  d?: string;
}

export const OSE_SHOP_DB: { cat: string; i: ShopItem[] }[] = [
  {
    cat: 'Armaduras y Escudos',
    i: [
      { n: 'Armadura de Cuero', p: 20, w: 200, d: 'CA 12 [7] · Ligera' },
      { n: 'Cota de Malla', p: 40, w: 400, d: 'CA 14 [5] · Pesada' },
      { n: 'Cota de Placas', p: 60, w: 500, d: 'CA 16 [3] · Pesada' },
      { n: 'Escudo', p: 10, w: 100, d: '+1 CA [-1]' },
    ],
  },
  {
    cat: 'Armas cuerpo a cuerpo',
    i: [
      { n: 'Antorcha (1d4)', p: 0, w: 10, d: 'Daño 1d4 · 6 turnos de luz' },
      { n: 'Arma de asta (1d10)', p: 7, w: 150, d: 'Daño 1d10 · 2 manos, Lenta, Contracarga' },
      { n: 'Bastón (1d4)', p: 2, w: 40, d: 'Daño 1d4 · 2 manos, Lenta, Contundente' },
      { n: 'Daga (1d4)', p: 3, w: 10, d: 'Daño 1d4 · Arrojadiza (10/20/30)' },
      { n: 'Daga de plata (1d4)', p: 30, w: 10, d: 'Daño 1d4 · Plata, Arrojadiza (10/20/30)' },
      { n: 'Espada (1d8)', p: 10, w: 60, d: 'Daño 1d8' },
      { n: 'Espada a dos manos (1d10)', p: 15, w: 150, d: 'Daño 1d10 · 2 manos, Lenta' },
      { n: 'Espada corta (1d6)', p: 7, w: 30, d: 'Daño 1d6' },
      { n: 'Garrote (1d4)', p: 3, w: 50, d: 'Daño 1d4 · Contundente' },
      { n: 'Hacha de guerra (1d8)', p: 7, w: 50, d: 'Daño 1d8 · 2 manos, Lenta' },
      { n: 'Hacha de mano (1d6)', p: 4, w: 30, d: 'Daño 1d6 · Arrojadiza (10/20/30)' },
      { n: 'Lanza (1d6)', p: 4, w: 30, d: 'Daño 1d6 · Arrojadiza (20/40/60), Contracarga' },
      { n: 'Lanza de caballería (1d6)', p: 5, w: 120, d: 'Daño 1d6 · Doble daño cargando a caballo' },
      { n: 'Martillo de guerra (1d6)', p: 5, w: 30, d: 'Daño 1d6 · Contundente' },
      { n: 'Maza (1d6)', p: 5, w: 30, d: 'Daño 1d6 · Contundente' },
    ],
  },
  {
    cat: 'Armas a distancia',
    i: [
      { n: 'Arco corto (1d6)', p: 25, w: 30, d: 'Daño 1d6 · 2 manos (50/100/150). Peso incluye carcaj' },
      { n: 'Arco largo (1d6)', p: 40, w: 30, d: 'Daño 1d6 · 2 manos (70/140/210). Peso incluye carcaj' },
      { n: 'Ballesta (1d6)', p: 30, w: 50, d: 'Daño 1d6 · 2 manos, Lenta, Recarga (80/160/240)' },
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
    cat: 'Equipo de aventura (SRD: 80 mo paquete estándar o peso granular)',
    i: [
      { n: 'Aceite (1 frasco)', p: 2, w: 10, d: '1d8 fuego (2 rondas) o 24T en linterna' },
      { n: 'Acónito (1 manojo)', p: 10, w: 5 },
      { n: 'Agua bendita (1 vial)', p: 25, w: 5, d: '1d8 a no muertos (arrojadiza 10/30/50)' },
      { n: 'Ajo', p: 5, w: 5 },
      { n: 'Antorchas (x6)', p: 1, w: 60, d: 'Cada antorcha dura 6 turnos (30’ luz)' },
      { n: 'Clavos de hierro (x12)', p: 1, w: 10 },
      { n: 'Cuerda (50’)', p: 1, w: 50 },
      { n: 'Espejo de acero', p: 5, w: 5 },
      { n: 'Estaca de madera y mazo', p: 3, w: 10 },
      { n: 'Garfio de anclaje', p: 25, w: 40 },
      { n: 'Herramientas de ladrón', p: 25, w: 10 },
      { n: 'Linterna', p: 10, w: 30, d: '30’ luz · Consume 1 frasco aceite / 24 turnos' },
      { n: 'Mochila', p: 5, w: 20, d: 'Capacidad hasta 400 mo' },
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
    cat: 'Pergaminos mágicos',
    i: [
      { n: 'Pergamino: Curar heridas leves', p: 100, w: 1, d: 'Magia Divina Nv 1' },
      { n: 'Pergamino: Proyectil mágico', p: 100, w: 1, d: 'Magia Arcana Nv 1' },
      { n: 'Pergamino: Dormir', p: 100, w: 1, d: 'Magia Arcana Nv 1' },
      { n: 'Pergamino: Escudo', p: 100, w: 1, d: 'Magia Arcana Nv 1' },
      { n: 'Pergamino: Bendición', p: 200, w: 1, d: 'Magia Divina Nv 2' },
      { n: 'Pergamino: Invisibilidad', p: 200, w: 1, d: 'Magia Arcana Nv 2' },
      { n: 'Pergamino: Bola de fuego', p: 300, w: 1, d: 'Magia Arcana Nv 3' },
    ],
  },
];

export const CLASS_INFO: Partial<
  Record<
    CharacterClassId,
    {
      label: string;
      hd: number;
      maxLevel: number;
      primeReqs: (keyof AbilityScores)[];
      reqText: string;
      canCast: 'none' | 'arcane' | 'divine';
      armorDesc: string;
    }
  >
> &
  Record<
    'guerrero' | 'clerigo' | 'mago' | 'ladron' | 'enano' | 'elfo' | 'mediano',
    {
      label: string;
      hd: number;
      maxLevel: number;
      primeReqs: (keyof AbilityScores)[];
      reqText: string;
      canCast: 'none' | 'arcane' | 'divine';
      armorDesc: string;
    }
  > = {
  guerrero: {
    label: 'Guerrero',
    hd: 8,
    maxLevel: 14,
    primeReqs: ['fue'],
    reqText: 'Ninguno',
    canCast: 'none',
    armorDesc: 'Todas las armaduras y escudos',
  },
  clerigo: {
    label: 'Clérigo',
    hd: 6,
    maxLevel: 14,
    primeReqs: ['sab'],
    reqText: 'Ninguno',
    canCast: 'divine',
    armorDesc: 'Todas las armaduras y escudos (solo armas contundentes)',
  },
  mago: {
    label: 'Mago',
    hd: 4,
    maxLevel: 14,
    primeReqs: ['int'],
    reqText: 'Ninguno',
    canCast: 'arcane',
    armorDesc: 'Sin armadura ni escudo (solo daga / bastón)',
  },
  ladron: {
    label: 'Ladrón',
    hd: 4,
    maxLevel: 14,
    primeReqs: ['des'],
    reqText: 'Ninguno',
    canCast: 'none',
    armorDesc: 'Solo armadura de cuero, sin escudo',
  },
  enano: {
    label: 'Enano',
    hd: 8,
    maxLevel: 12,
    primeReqs: ['fue'],
    reqText: 'CON ≥ 9',
    canCast: 'none',
    armorDesc: 'Todas las armaduras y escudos (sin armas largas)',
  },
  elfo: {
    label: 'Elfo',
    hd: 6,
    maxLevel: 10,
    primeReqs: ['fue', 'int'],
    reqText: 'INT ≥ 9',
    canCast: 'arcane',
    armorDesc: 'Todas las armaduras y escudos',
  },
  mediano: {
    label: 'Mediano',
    hd: 6,
    maxLevel: 8,
    primeReqs: ['fue', 'des'],
    reqText: 'CON ≥ 9, DES ≥ 9',
    canCast: 'none',
    armorDesc: 'Armaduras adaptadas a su tamaño y escudos',
  },
};

export function getShopDb(edition: RuleEdition = 'basic') {
  return edition === '2026' ? OSE_SHOP_2026_DB : OSE_SHOP_DB;
}

export function getLanguagesDb(edition: RuleEdition = 'basic') {
  return edition === '2026' ? OSE_2026_LANGUAGES : OSE_LANGUAGES;
}

export function getNativeLanguages(
  charClass: CharacterClassId,
  race: RaceId,
  alignment: Alignment,
  edition: RuleEdition = 'basic',
  noAlignmentLanguages = false
): string[] {
  const result: string[] = [];
  const pushUnique = (lang: string) => {
    const trimmed = (lang || '').trim();
    if (!trimmed) return;
    const norm = stripAccents(trimmed);
    if (!result.some((existing) => stripAccents(existing) === norm)) {
      result.push(trimmed);
    }
  };

  pushUnique('Común');
  if (!(edition === '2026' && noAlignmentLanguages) && alignment) {
    pushUnique(alignment);
  }

  if (edition === '2026') {
    const raceLangs = OSE_2026_RACES[race]?.languages || ['Común'];
    raceLangs.forEach(pushUnique);
    if (charClass === 'druida') pushUnique('Druídico');
  }

  if (charClass === 'enano') {
    ['Enano', 'Gnomo', 'Goblin', 'Kóbold'].forEach(pushUnique);
  } else if (charClass === 'elfo') {
    ['Élfico', 'Gnoll', 'Hobgoblin', 'Orco'].forEach(pushUnique);
  } else if (charClass === 'mediano') {
    pushUnique('Mediano');
  }

  return result;
}

export function syncLanguagesOnRuleChange(
  currentLanguagesStr: string,
  prevNative: string[],
  nextNative: string[],
  maxExtra?: number
): string {
  const prevNativeNorm = new Set(prevNative.map(stripAccents));
  const nextNativeNorm = new Set(nextNative.map(stripAccents));
  const tokens = (currentLanguagesStr || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  const extras: string[] = [];
  for (const tok of tokens) {
    const norm = stripAccents(tok);
    if (prevNativeNorm.has(norm) || nextNativeNorm.has(norm)) continue;
    if (!extras.some((e) => stripAccents(e) === norm)) {
      extras.push(tok);
    }
  }

  const cappedExtras = typeof maxExtra === 'number' ? extras.slice(0, Math.max(0, maxExtra)) : extras;
  return [...nextNative, ...cappedExtras].join(', ');
}

export function getClassMeta(c: CharacterClassId, edition: RuleEdition = 'basic') {
  if (edition === '2026') {
    return OSE_2026_CLASSES[c] || OSE_2026_CLASSES.guerrero;
  }
  const basic = CLASS_INFO[c] || CLASS_INFO.guerrero;
  return {
    id: c,
    label: basic.label,
    hd: basic.hd,
    maxLevel: basic.maxLevel,
    primeReqs: basic.primeReqs,
    reqText: basic.reqText,
    canCast: basic.canCast,
    armorDesc: basic.armorDesc,
    xpTable: OSE.xp[c] || OSE.xp.guerrero,
    titles: [] as string[],
    combatTier: (['guerrero', 'enano', 'elfo', 'mediano'].includes(c)
      ? 'martial'
      : ['clerigo', 'ladron'].includes(c)
        ? 'semi'
        : 'caster') as 'martial' | 'semi' | 'caster',
    traits: [] as string[],
  };
}

export const WEAPON_RANGES_FT: Record<string, [number, number, number]> = {
  'arco corto': [50, 100, 150],
  'arco compuesto': [60, 120, 180],
  'arco largo': [70, 140, 210],
  'ballesta pesada': [90, 180, 270],
  ballesta: [80, 160, 240],
  cerbatana: [10, 20, 30],
  daga: [10, 20, 30],
  'daga de plata': [10, 20, 30],
  dardo: [15, 30, 45],
  'hacha de mano': [10, 20, 30],
  honda: [40, 80, 160],
  jabalina: [30, 60, 90],
  lanza: [20, 40, 60],
  'frasco de aceite': [10, 30, 50],
  aceite: [10, 30, 50],
  'agua bendita': [10, 30, 50],
};

export const SLOW_WEAPONS = [
  'arma de asta',
  'alabarda',
  'pica',
  'ballesta',
  'ballesta pesada',
  'baston',
  'espada a dos manos',
  'espada de dos manos',
  'mandoble',
  'hacha de guerra',
  'hacha de batalla',
  'maza pesada',
];

export function stripAccents(str: string): string {
  return String(str || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

export const OSE = {
  // Standard OSE Ability Modifier (-3 to +3)
  gM(s: number): number {
    if (!s || s === 0) return 0;
    if (s <= 3) return -3;
    if (s <= 5) return -2;
    if (s <= 8) return -1;
    if (s <= 12) return 0;
    if (s <= 15) return 1;
    if (s <= 17) return 2;
    return 3;
  },
  fS(v: number): string {
    return v >= 0 ? `+${v}` : `${v}`;
  },
  gHD(c: CharacterClassId, edition: RuleEdition = 'basic'): number {
    if (edition === '2026') return OSE_2026_CLASSES[c]?.hd || 6;
    return CLASS_INFO[c]?.hd || OSE_2026_CLASSES[c]?.hd || 6;
  },
  gMaxRetainers(cha: number): number {
    const s = cha || 10;
    if (s <= 3) return 1;
    if (s <= 5) return 2;
    if (s <= 8) return 3;
    if (s <= 12) return 4;
    if (s <= 15) return 5;
    if (s <= 17) return 6;
    return 7;
  },
  gRetainerLoyalty(cha: number): number {
    const s = cha || 10;
    if (s <= 3) return 4;
    if (s <= 5) return 5;
    if (s <= 8) return 6;
    if (s <= 12) return 7;
    if (s <= 15) return 8;
    if (s <= 17) return 9;
    return 10;
  },
  // Prime Requisite XP Modifier per official OSE Classic & 2026 Fantasy SRD
  gPrimeXpMod(c: CharacterClassId, abilities: AbilityScores, edition: RuleEdition = 'basic'): number {
    if (c === 'elfo' || (edition === '2026' && c === 'paladin') || (edition === '2026' && c === 'barbaro')) {
      const reqs: (keyof AbilityScores)[] = edition === '2026' ? OSE_2026_CLASSES[c].primeReqs : ['fue', 'int'];
      const v1 = abilities[reqs[0]] || 10;
      const v2 = abilities[reqs[1] || reqs[0]] || 10;
      if (v1 >= 16 && v2 >= 13) return 10;
      if (v1 >= 13 && v2 >= 13) return 5;
      if (v1 <= 8 || v2 <= 8) {
        return Math.min(v1, v2) <= 5 ? -20 : -10;
      }
      return 0;
    }
    if (c === 'mediano') {
      if (abilities.des >= 13 && abilities.fue >= 13) return 10;
      if (abilities.des >= 13 || abilities.fue >= 13) return 5;
      if (abilities.des <= 5 || abilities.fue <= 5) return -20;
      if (abilities.des <= 8 || abilities.fue <= 8) return -10;
      return 0;
    }
    const req =
      edition === '2026'
        ? OSE_2026_CLASSES[c]?.primeReqs[0] || 'fue'
        : CLASS_INFO[c]?.primeReqs[0] || OSE_2026_CLASSES[c]?.primeReqs[0] || 'fue';
    const val = abilities[req];
    if (val <= 5) return -20;
    if (val <= 8) return -10;
    if (val <= 12) return 0;
    if (val <= 15) return 5;
    return 10;
  },
  // Attack Matrix / THAC0 [Attack Bonus]
  gCombat(c: CharacterClassId, l: number, edition: RuleEdition = 'basic'): { g: number; b: number } {
    let g = 19;
    let b = 0;
    const tier =
      edition === '2026'
        ? OSE_2026_CLASSES[c]?.combatTier || 'semi'
        : ['guerrero', 'enano', 'elfo', 'mediano'].includes(c)
          ? 'martial'
          : ['clerigo', 'ladron'].includes(c)
            ? 'semi'
            : 'caster';

    if (tier === 'martial') {
      if (l <= 3) { g = 19; b = 0; }
      else if (l <= 6) { g = 17; b = 2; }
      else if (l <= 9) { g = 14; b = 5; }
      else if (l <= 12) { g = 12; b = 7; }
      else { g = 10; b = 9; }
    } else if (tier === 'semi') {
      if (l <= 4) { g = 19; b = 0; }
      else if (l <= 8) { g = 17; b = 2; }
      else if (l <= 12) { g = 14; b = 5; }
      else { g = 12; b = 7; }
    } else {
      if (l <= 5) { g = 19; b = 0; }
      else if (l <= 10) { g = 17; b = 2; }
      else { g = 14; b = 5; }
    }
    return { g, b };
  },
  // Verified against https://oldschoolessentials.necroticgnome.com/srd/index.php & OSE 2026
  // [Muerte/Veneno, Varitas, Parálisis/Petrificación, Aliento, Hechizos/Varas/Bastones]
  gSave(
    c: CharacterClassId,
    l: number,
    edition: RuleEdition = 'basic',
    race: RaceId = 'humano',
    conScore = 10
  ): [number, number, number, number, number] {
    if (edition === '2026') {
      return getSavingThrows2026(c, l, race, conScore);
    }
    if (c === 'clerigo') {
      if (l <= 4) return [11, 12, 14, 16, 15];
      if (l <= 8) return [9, 10, 12, 14, 12];
      if (l <= 12) return [6, 7, 9, 11, 9];
      return [3, 5, 7, 8, 7];
    }
    if (c === 'enano' || c === 'mediano') {
      if (l <= 3) return [8, 9, 10, 13, 12];
      if (l <= 6) return [6, 7, 8, 10, 10];
      if (l <= 9) return [4, 5, 6, 7, 8];
      return [2, 3, 4, 4, 6];
    }
    if (c === 'elfo') {
      if (l <= 3) return [12, 13, 13, 15, 15];
      if (l <= 6) return [10, 11, 11, 13, 12];
      if (l <= 9) return [8, 9, 9, 10, 10];
      return [6, 7, 8, 8, 8];
    }
    if (c === 'guerrero') {
      if (l <= 3) return [12, 13, 14, 15, 16];
      if (l <= 6) return [10, 11, 12, 13, 14];
      if (l <= 9) return [8, 9, 10, 10, 12];
      if (l <= 12) return [6, 7, 8, 8, 10];
      return [4, 5, 6, 5, 8];
    }
    if (c === 'ladron') {
      if (l <= 4) return [13, 14, 13, 16, 15];
      if (l <= 8) return [12, 13, 11, 14, 13];
      if (l <= 12) return [10, 11, 9, 12, 10];
      return [8, 9, 7, 10, 8];
    }
    // mago
    if (l <= 5) return [13, 14, 13, 16, 15];
    if (l <= 10) return [11, 12, 11, 14, 12];
    return [8, 9, 8, 11, 8];
  },
  thief: [
    null,
    { ac: 15, et: 10, rb: 20, ms: 20, es: 10, em: 87, er: 33, bs: 'x2' },
    { ac: 20, et: 15, rb: 25, ms: 25, es: 15, em: 88, er: 33, bs: 'x2' },
    { ac: 25, et: 20, rb: 30, ms: 30, es: 20, em: 89, er: 50, bs: 'x2' },
    { ac: 30, et: 25, rb: 35, ms: 35, es: 25, em: 90, er: 50, bs: 'x2' },
    { ac: 35, et: 30, rb: 40, ms: 40, es: 30, em: 91, er: 50, bs: 'x3' },
    { ac: 45, et: 40, rb: 45, ms: 45, es: 36, em: 92, er: 66, bs: 'x3' },
    { ac: 55, et: 50, rb: 55, ms: 55, es: 45, em: 93, er: 66, bs: 'x3' },
    { ac: 65, et: 60, rb: 65, ms: 65, es: 55, em: 94, er: 66, bs: 'x3' },
    { ac: 75, et: 70, rb: 75, ms: 75, es: 65, em: 95, er: 66, bs: 'x4' },
    { ac: 85, et: 80, rb: 85, ms: 85, es: 75, em: 96, er: 83, bs: 'x4' },
    { ac: 95, et: 90, rb: 95, ms: 95, es: 85, em: 97, er: 83, bs: 'x4' },
    { ac: 97, et: 95, rb: 105, ms: 97, es: 90, em: 98, er: 83, bs: 'x4' },
    { ac: 99, et: 97, rb: 115, ms: 99, es: 95, em: 99, er: 83, bs: 'x5' },
    { ac: 99, et: 99, rb: 125, ms: 99, es: 99, em: 99, er: 83, bs: 'x5' },
  ],
  tUndead: [
    null,
    ['7', '9', '11', '—', '—', '—', '—', '—'],
    ['E', '7', '9', '11', '—', '—', '—', '—'],
    ['E', 'E', '7', '9', '11', '—', '—', '—'],
    ['D', 'E', 'E', '7', '9', '11', '—', '—'],
    ['D', 'D', 'E', 'E', '7', '9', '11', '—'],
    ['D', 'D', 'D', 'E', 'E', '7', '9', '11'],
    ['D', 'D', 'D', 'D', 'E', 'E', '7', '9'],
    ['D', 'D', 'D', 'D', 'D', 'E', 'E', '7'],
    ['D', 'D', 'D', 'D', 'D', 'D', 'E', 'E'],
    ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'E'],
    ['D', 'D', 'D', 'D', 'D', 'D', 'D', 'D'],
  ],
  sCleric: [
    null,
    [0, 0, 0, 0, 0],
    [1, 0, 0, 0, 0],
    [2, 0, 0, 0, 0],
    [2, 1, 0, 0, 0],
    [2, 2, 0, 0, 0],
    [2, 2, 1, 1, 0],
    [2, 2, 2, 1, 1],
    [3, 3, 2, 2, 1],
    [3, 3, 3, 2, 2],
    [4, 4, 3, 3, 2],
    [4, 4, 4, 3, 3],
    [5, 5, 4, 4, 3],
    [5, 5, 5, 4, 4],
    [6, 5, 5, 5, 4],
  ],
  sMage: [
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
  ],
  sElf: [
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
  ],
  xp: {
    guerrero: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000, 240000, 360000, 480000, 600000, 720000, 840000],
    clerigo: [0, 1500, 3000, 6000, 12000, 25000, 50000, 100000, 200000, 300000, 400000, 500000, 600000, 700000],
    enano: [0, 2200, 4400, 8800, 17000, 35000, 70000, 140000, 270000, 400000, 530000, 660000],
    elfo: [0, 4000, 8000, 16000, 32000, 64000, 120000, 250000, 400000, 600000],
    mediano: [0, 2000, 4000, 8000, 16000, 32000, 64000, 120000],
    ladron: [0, 1200, 2400, 4800, 9600, 20000, 40000, 80000, 160000, 280000, 400000, 520000, 640000, 760000],
    mago: [0, 2500, 5000, 10000, 20000, 40000, 80000, 150000, 300000, 450000, 600000, 750000, 900000, 1050000],
    acrobata: OSE_2026_CLASSES.acrobata.xpTable,
    asesino: OSE_2026_CLASSES.asesino.xpTable,
    barbaro: OSE_2026_CLASSES.barbaro.xpTable,
    bardo: OSE_2026_CLASSES.bardo.xpTable,
    druida: OSE_2026_CLASSES.druida.xpTable,
    ilusionista: OSE_2026_CLASSES.ilusionista.xpTable,
    caballero: OSE_2026_CLASSES.caballero.xpTable,
    paladin: OSE_2026_CLASSES.paladin.xpTable,
    explorador: OSE_2026_CLASSES.explorador.xpTable,
  } as Record<CharacterClassId, number[]>,
};

export function getClassTitle(c: CharacterClassId, level: number, edition: RuleEdition = 'basic'): string {
  if (edition === '2026' && OSE_2026_CLASSES[c]) {
    const arr = OSE_2026_CLASSES[c].titles;
    return arr[Math.min(arr.length - 1, Math.max(0, level - 1))] || 'Aventurero';
  }
  const titles: Partial<Record<CharacterClassId, string[]>> = {
    guerrero: ['Veterano', 'Guerrero', 'Espadachín', 'Héroe', 'Espadachín Maestro', 'Mirmidón', 'Campeón', 'Superhéroe', 'Señor', 'Paladín'],
    clerigo: ['Acólito', 'Adepto', 'Sacerdote', 'Vicario', 'Curado', 'Anciano', 'Obispo', 'Lama', 'Patriarca', 'Patriarca'],
    mago: ['Médium', 'Vidente', 'Conjurador', 'Hechicero', 'Encantador', 'Brujo', 'Mago', 'Nigromante', 'Mago Supremo', 'Gran Mago'],
    ladron: ['Aprendiz', 'Ratero', 'Salteador', 'Ladrón', 'Cortabolsas', 'Asaltante', 'Bandido', 'Experto', 'Maestro Ladrón', 'Gran Maestro'],
    enano: ['Veterano Enano', 'Guerrero Enano', 'Espadachín Enano', 'Héroe Enano', 'Mirmidón Enano', 'Campeón Enano', 'Señor Enano', 'Rey Enano'],
    elfo: ['Veterano/Médium', 'Guerrero/Vidente', 'Espadachín/Conjurador', 'Héroe/Hechicero', 'Campeón/Brujo', 'Señor/Mago', 'Príncipe Élfico'],
    mediano: ['Veterano Mediano', 'Guerrero Mediano', 'Espadachín Mediano', 'Héroe Mediano', 'Sheriff Mediano', 'Alcalde Mediano'],
  };
  const arr = titles[c] || OSE_2026_CLASSES[c]?.titles || ['Aventurero'];
  return arr[Math.min(arr.length - 1, Math.max(0, level - 1))];
}

// =========================================================================
// CRITICAL OSE FIX #1: COIN WEIGHT = 1 COIN = 1 MO (CN)
// Per official OSE SRD Detailed Encumbrance:
// Weight is measured in coins (cn / mo): 1 coin weighs 1 mo (10 coins = 1 lb).
// =========================================================================
export function calculateCharacterEncumbrance(
  coins: CoinPurse,
  equipment: EquipmentItem[],
  mode: EncumbranceMode,
  selectedArmorName: string
): {
  totalCoinsCount: number;
  coinWeightMo: number;
  gearWeightMo: number;
  totalWeightMo: number;
  explorationFt: number;
  encounterFt: number;
  overlandMi: number;
  overburdened: boolean;
  bracketIndex: number; // 0=120', 1=90', 2=60', 3=30', 4=0'
} {
  const totalCoinsCount =
    (Number(coins.mp) || 0) +
    (Number(coins.mo) || 0) +
    (Number(coins.me) || 0) +
    (Number(coins.ml) || 0) +
    (Number(coins.mc) || 0);

  // OFFICIAL OSE SRD: 1 coin = 1 mo weight! (Previous app wrongly divided by 10!)
  const coinWeightMo = Math.max(0, totalCoinsCount);

  let gearWeightMo = 0;
  for (const item of equipment) {
    const nm = stripAccents(item.name);
    // OSE SRD Detailed Encumbrance: Missile weapon weight includes its quiver/case/ammo
    const isLooseAmmo =
      /\b(flechas?|saetas?|virotes?|piedras? de honda|piedras? para honda)\b/.test(nm) &&
      !/carcaj|estuche|caja/.test(nm);
    if (!isLooseAmmo) {
      gearWeightMo += Number(item.weight) || 0;
    }
  }

  const totalWeightMo = coinWeightMo + gearWeightMo;

  if (mode === 'basic') {
    const armorNorm = stripAccents(selectedArmorName);
    const hasHeavyArmor = /placas|completa|coraza|malla|escamas|anillas|loriga|pesada/.test(armorNorm);
    const hasLightArmor = !hasHeavyArmor && /cuero|piel|acolchada|ligera/.test(armorNorm);
    const hasSignificantTreasure = totalCoinsCount >= 100 || equipment.some((e) => /tesoro|gema|joya/i.test(e.name));

    let explorationFt = hasHeavyArmor ? 60 : hasLightArmor ? 90 : 120;
    if (hasSignificantTreasure) explorationFt = Math.max(30, explorationFt - 30);
    const overburdened = totalWeightMo > 1600;
    if (overburdened) explorationFt = 0;
    const encounterFt = Math.round(explorationFt / 3);
    const overlandMi = Math.round(explorationFt / 5);
    const bracketIndex =
      explorationFt >= 120 ? 0 : explorationFt >= 90 ? 1 : explorationFt >= 60 ? 2 : explorationFt >= 30 ? 3 : 4;

    return {
      totalCoinsCount,
      coinWeightMo,
      gearWeightMo,
      totalWeightMo,
      explorationFt,
      encounterFt,
      overlandMi,
      overburdened,
      bracketIndex,
    };
  }

  // Detailed Encumbrance (OSE SRD thresholds: 400, 600, 800, 1600 mo)
  let explorationFt = 0;
  let encounterFt = 0;
  let overlandMi = 0;
  let bracketIndex = 4;

  if (totalWeightMo <= 400) {
    explorationFt = 120;
    encounterFt = 40;
    overlandMi = 24;
    bracketIndex = 0;
  } else if (totalWeightMo <= 600) {
    explorationFt = 90;
    encounterFt = 30;
    overlandMi = 18;
    bracketIndex = 1;
  } else if (totalWeightMo <= 800) {
    explorationFt = 60;
    encounterFt = 20;
    overlandMi = 12;
    bracketIndex = 2;
  } else if (totalWeightMo <= 1600) {
    explorationFt = 30;
    encounterFt = 10;
    overlandMi = 6;
    bracketIndex = 3;
  }

  return {
    totalCoinsCount,
    coinWeightMo,
    gearWeightMo,
    totalWeightMo,
    explorationFt,
    encounterFt,
    overlandMi,
    overburdened: totalWeightMo > 1600,
    bracketIndex,
  };
}

export function isTorchItem(name: string): boolean {
  return /\bantorchas?\b/i.test((name || '').trim());
}

export function isLanternItem(name: string): boolean {
  return /\blinternas?\b/i.test((name || '').trim());
}

export function isOilFlaskItem(name: string): boolean {
  const clean = (name || '').trim();
  if (!clean || isLanternItem(clean) || /\bl[aá]mparas?\b/i.test(clean)) return false;
  return /\baceite\b/i.test(clean);
}

export function isLightSourceItem(name: string): boolean {
  return isTorchItem(name) || isLanternItem(name);
}

function getStackItemQty(item: EquipmentItem): number {
  const val = (item.name || '').trim();
  const suffixMatch = val.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
  if (suffixMatch) {
    return Math.max(1, parseInt(suffixMatch[1] || suffixMatch[2], 10) || 1);
  }
  const leadMatch = val.match(/^(\d+)\s+/);
  if (leadMatch) {
    const n = parseInt(leadMatch[1], 10);
    if (n > 0) return n;
  }
  return Math.max(1, Number(item.qty) || 1);
}

function deductFirstMatchingStack(
  equipment: EquipmentItem[],
  predicate: (name: string) => boolean,
  qty = 1
): { next: EquipmentItem[]; deducted: number } {
  let remaining = Math.max(0, qty);
  let deducted = 0;
  const next: EquipmentItem[] = [];

  for (const item of equipment) {
    if (remaining <= 0 || !predicate(item.name)) {
      next.push(item);
      continue;
    }
    const val = (item.name || '').trim();
    const curQty = getStackItemQty(item);
    const used = Math.min(curQty, remaining);
    remaining -= used;
    deducted += used;

    if (curQty > used) {
      const newQty = curQty - used;
      const unitWeight = curQty > 0 ? (Number(item.weight) || 0) / curQty : 0;
      const hasSuffix = /\(x(\d+)\)$|x\s*(\d+)$/i.test(val);
      const hasLead = !hasSuffix && /^(\d+)\s+/.test(val);
      let nextName = val;
      if (hasSuffix) {
        const baseName = val.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
        nextName = `${baseName} (x${newQty})`;
      } else if (hasLead) {
        nextName = val.replace(/^(\d+)\s+/, `${newQty} `);
      } else {
        nextName = `${val} (x${newQty})`;
      }
      next.push({
        ...item,
        name: nextName,
        weight: Math.round(unitWeight * newQty),
        qty: newQty,
      });
    }
  }

  return { next, deducted };
}

export interface LightInventoryCounts {
  torchCount: number;
  lanternCount: number;
  oilCount: number;
  hasTorch: boolean;
  hasLantern: boolean;
  hasOil: boolean;
}

export function getLightInventoryCounts(equipment: EquipmentItem[] = []): LightInventoryCounts {
  let torchCount = 0;
  let lanternCount = 0;
  let oilCount = 0;
  for (const item of equipment) {
    if (!item?.name) continue;
    if (isTorchItem(item.name)) torchCount += getStackItemQty(item);
    if (isLanternItem(item.name)) lanternCount += getStackItemQty(item);
    if (isOilFlaskItem(item.name)) oilCount += getStackItemQty(item);
  }
  return {
    torchCount,
    lanternCount,
    oilCount,
    hasTorch: torchCount > 0,
    hasLantern: lanternCount > 0,
    hasOil: oilCount > 0,
  };
}

export function consumeTorchItem(equipment: EquipmentItem[], qty = 1): { next: EquipmentItem[]; deducted: number } {
  return deductFirstMatchingStack(equipment, isTorchItem, qty);
}

export function consumeOilFlaskItem(equipment: EquipmentItem[], qty = 1): { next: EquipmentItem[]; deducted: number } {
  return deductFirstMatchingStack(equipment, isOilFlaskItem, qty);
}

export function isMagicLightEffectName(effectName: string | undefined | null): boolean {
  return Boolean(
    effectName &&
      /(?:^|\b)(?:luz(?:\s+continua)?|continua\s+luz|antorcha|linterna|luz\s+solar|fuego\s+fe[eé]rico|producir\s+llama)(?:\b|$)/i.test(effectName) &&
      !/oscuridad/i.test(effectName)
  );
}

export function sanitizeLightState(input: {
  equipment: EquipmentItem[];
  torchActive?: boolean;
  torchTurns?: number;
  lanternActive?: boolean;
  lanternTurns?: number;
}): {
  torchActive: boolean;
  torchTurns: number;
  lanternActive: boolean;
  lanternTurns: number;
  counts: LightInventoryCounts;
  changed: boolean;
} {
  const counts = getLightInventoryCounts(input.equipment);
  const rawTorchActive = Boolean(input.torchActive);
  const rawTorchTurns = Math.max(0, Math.min(6, Number(input.torchTurns) || 0));
  const rawLanternActive = Boolean(input.lanternActive);
  const rawLanternTurns = Math.max(0, Math.min(24, Number(input.lanternTurns) || 0));

  const torchTurns = counts.hasTorch ? rawTorchTurns : 0;
  const torchActive = counts.hasTorch && torchTurns > 0 ? rawTorchActive : false;
  const lanternTurns = counts.hasLantern ? rawLanternTurns : 0;
  const lanternActive = counts.hasLantern && lanternTurns > 0 ? rawLanternActive : false;

  const changed =
    torchActive !== rawTorchActive ||
    torchTurns !== rawTorchTurns ||
    lanternActive !== rawLanternActive ||
    lanternTurns !== rawLanternTurns;

  return { torchActive, torchTurns, lanternActive, lanternTurns, counts, changed };
}

export function advanceLightResources(input: {
  equipment: EquipmentItem[];
  torchActive?: boolean;
  torchTurns?: number;
  lanternActive?: boolean;
  lanternTurns?: number;
  turns: number;
  earlyWarning?: boolean;
  ownerPrefix?: string;
}): {
  equipment: EquipmentItem[];
  torchActive: boolean;
  torchTurns: number;
  lanternActive: boolean;
  lanternTurns: number;
  alerts: { cls: string; text: string }[];
  changed: boolean;
} {
  const alerts: { cls: string; text: string }[] = [];
  const label = input.ownerPrefix ? ` de ${input.ownerPrefix}` : '';
  const sanitized = sanitizeLightState(input);
  let equipment = input.equipment;
  let torchActive = sanitized.torchActive;
  let torchTurns = sanitized.torchTurns;
  let lanternActive = sanitized.lanternActive;
  let lanternTurns = sanitized.lanternTurns;
  let changed = sanitized.changed;

  if (torchActive && torchTurns > 0) {
    torchTurns = Math.max(0, torchTurns - input.turns);
    changed = true;
    if (torchTurns <= 0) {
      torchActive = false;
      torchTurns = 0;
      const consumed = consumeTorchItem(equipment, 1);
      equipment = consumed.next;
      const after = getLightInventoryCounts(equipment);
      alerts.push({
        cls: 'alert-msg-red',
        text: after.hasTorch
          ? `¡La antorcha${label} se ha consumido! (Quedan ${after.torchCount} en equipo).`
          : `¡La última antorcha${label} se ha consumido!`,
      });
    } else if (input.earlyWarning && torchTurns === 1) {
      alerts.push({
        cls: 'alert-msg-yellow',
        text: `La antorcha${label} parpadea (1 turno restante).`,
      });
    }
  }

  if (lanternActive && lanternTurns > 0) {
    lanternTurns = Math.max(0, lanternTurns - input.turns);
    changed = true;
    if (lanternTurns <= 0) {
      lanternActive = false;
      lanternTurns = 0;
      const after = getLightInventoryCounts(equipment);
      alerts.push({
        cls: 'alert-msg-red',
        text: after.hasOil
          ? `¡La linterna${label} se ha quedado sin aceite! (${after.oilCount} frasco(s) disponible(s) para rellenar).`
          : `¡La linterna${label} se ha quedado sin aceite y no quedan frascos!`,
      });
    } else if (input.earlyWarning && lanternTurns <= 2) {
      alerts.push({
        cls: 'alert-msg-yellow',
        text: `Linterna${label} con poco aceite (${lanternTurns}T).`,
      });
    }
  }

  return { equipment, torchActive, torchTurns, lanternActive, lanternTurns, alerts, changed };
}

export function playerHasActiveLight(p: {
  hp?: number;
  inventory?: { n: string; w: number; equipped?: boolean }[];
  savedSnapshot?: { equipment?: EquipmentItem[]; activeEffects?: { name: string }[] };
  effects?: { name: string }[];
  torchActive?: boolean;
  torchTurns?: number;
  lanternActive?: boolean;
  lanternTurns?: number;
}): boolean {
  if (typeof p.hp === 'number' && p.hp <= 0) return false;
  const eq: EquipmentItem[] = p.savedSnapshot?.equipment
    ? p.savedSnapshot.equipment
    : (p.inventory || []).map((it, i) => ({
        id: `eq_chk_${i}`,
        name: it.n,
        weight: it.w,
        equipped: Boolean(it.equipped),
      }));
  const san = sanitizeLightState({
    equipment: eq,
    torchActive: p.torchActive,
    torchTurns: p.torchTurns,
    lanternActive: p.lanternActive,
    lanternTurns: p.lanternTurns,
  });
  if (san.torchActive || san.lanternActive) return true;
  const effs = p.effects || p.savedSnapshot?.activeEffects || [];
  return effs.some((ef) => isMagicLightEffectName(ef.name));
}

export function isScrollItem(name: string): boolean {
  return /\bpergaminos?\b/i.test((name || '').toLowerCase().trim());
}

export function isMagicAccessory(text: string): boolean {
  if (!text) return false;
  const lower = text.toLowerCase();
  const isPureArmorOrShield = /^(armadura|cota|cuero|malla|placas|coraza|escudo|rodela|broquel|paves|tarja)(\s+[+-]?\d+)?$/i.test(
    lower.trim()
  );
  if (isPureArmorOrShield || isLightSourceItem(text) || isScrollItem(text)) return false;
  return (
    /anillo|colgante|collar|brazalete|brazales|pendiente|amuleto|talisman|talismán|capa|cintur[oó]n|cinto|guanteletes|guantes|diadema|yelmo|perla|broche|tiara|medall[oó]n|vara|varita|orbe|botas/i.test(
      lower
    ) ||
    /maldit|m[aá]gic|bono/i.test(lower) ||
    /\b(?:fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma|atq|ataque|ba|da[nñ]o|dmg|ca|ts|pg|hp|px|xp|exp)\b\s*[:+-]/i.test(
      lower
    ) ||
    /[:+-]\s*\b(?:fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma|atq|ataque|ba|da[nñ]o|dmg|ca|ts|pg|hp|px|xp|exp)\b/i.test(
      lower
    ) ||
    /\bpg\b\s*[:\s]*[xX]\d+/i.test(lower)
  );
}

export function getPassiveAccessoryBonuses(equipment: EquipmentItem[]) {
  const bonuses = {
    ac: 0,
    save: 0,
    atk: 0,
    dmg: 0,
    xpPercent: 0,
    hpMult: 1,
    hpBonus: 0,
    fixedAC: null as number | null,
    stats: { fue: 0, int: 0, sab: 0, des: 0, con: 0, car: 0 } as AbilityScores,
  };

  for (const item of equipment) {
    if (!item.equipped || !isMagicAccessory(item.name)) continue;
    const raw = item.name.trim();
    const lower = raw.toLowerCase();
    const bMatch = raw.match(/(?:^|\s)([+-]\d+)(?:\s|$|\()/);
    const mod = bMatch ? parseInt(bMatch[1], 10) : 0;

    const hpMultMatch = raw.match(/(?:pg|hp|vida)\s*[:\s]*[xX]\s*(\d+)/i) || raw.match(/[xX]\s*(\d+)\s*(?:pg|hp|vida)/i);
    if (hpMultMatch) bonuses.hpMult *= parseInt(hpMultMatch[1], 10) || 1;

    const hpBonusMatch =
      raw.match(/([+-]\d+)\s*(?:pg|hp|vida|puntos de golpe)/i) ||
      raw.match(/(?:pg|hp|vida|puntos de golpe)\s*[:\s]*([+-]\d+)/i);
    if (hpBonusMatch) bonuses.hpBonus += parseInt(hpBonusMatch[1], 10) || 0;

    const xpMatch =
      raw.match(/(?:bono\s*)?(?:px|xp|exp|experiencia)\s*[:\s]*([+-]?\d+)\s*%/i) ||
      raw.match(/([+-]?\d+)\s*%\s*(?:bono\s*)?(?:px|xp|exp|experiencia)?/i);
    if (xpMatch) bonuses.xpPercent += parseInt(xpMatch[1], 10) || 0;

    const statRegex =
      /([+-]?\d+)\s*(?:a\s+la\s+|de\s+)?\b(fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma)\b/i;
    const statRegexRev =
      /\b(fue|str|int|sab|wis|des|dex|con|car|cha|fuerza|destreza|constitucion|constitución|sabiduria|sabiduría|inteligencia|carisma)\s*[:\s]*([+-]?\d+)/i;
    const statMatch = raw.match(statRegex) || raw.match(statRegexRev);

    if (statMatch) {
      const firstIsNum = /^[+-]?\d+$/.test(statMatch[1].trim());
      const sMod = parseInt(firstIsNum ? statMatch[1] : statMatch[2], 10) || 0;
      const sName = (firstIsNum ? statMatch[2] : statMatch[1]).toLowerCase();
      if (/fue|str|fuerza/i.test(sName)) bonuses.stats.fue += sMod;
      else if (/int|inteligencia/i.test(sName)) bonuses.stats.int += sMod;
      else if (/sab|wis|sabiduria|sabiduría/i.test(sName)) bonuses.stats.sab += sMod;
      else if (/des|dex|destreza/i.test(sName)) bonuses.stats.des += sMod;
      else if (/con|constitucion|constitución/i.test(sName)) bonuses.stats.con += sMod;
      else if (/car|cha|carisma/i.test(sName)) bonuses.stats.car += sMod;
    }

    const caMatch = raw.match(/\bCA\s*(\d+)/i);
    if (caMatch) bonuses.fixedAC = parseInt(caMatch[1], 10);

    const acModMatch =
      raw.match(/([+-]\d+)\s*(?:a\s+la\s+)?(ca|defensa|armadura)\b/i) ||
      raw.match(/\b(ca|defensa|armadura)\s*[:\s]*([+-]\d+)/i);
    if (acModMatch) bonuses.ac += parseInt(acModMatch[1], 10) || parseInt(acModMatch[2], 10) || 0;

    const saveModMatch =
      raw.match(/([+-]\d+)\s*(?:a\s+las?\s+)?(ts|salvaci[oó]n|salvaciones)\b/i) ||
      raw.match(/\b(ts|salvaci[oó]n|salvaciones)\s*[:\s]*([+-]\d+)/i);
    if (saveModMatch) bonuses.save += parseInt(saveModMatch[1], 10) || parseInt(saveModMatch[2], 10) || 0;

    const atkModMatch =
      raw.match(/([+-]\d+)\s*(?:al?\s+)?\b(atq|ataque|impactar|ba)\b/i) ||
      raw.match(/\b(atq|ataque|impactar|ba)\s*[:\s]*([+-]\d+)/i);
    if (atkModMatch) bonuses.atk += parseInt(atkModMatch[1], 10) || parseInt(atkModMatch[2], 10) || 0;

    const dmgModMatch =
      raw.match(/([+-]\d+)\s*(?:al?\s+)?\b(da[nñ]o|dmg)\b/i) ||
      raw.match(/\b(da[nñ]o|dmg)\s*[:\s]*([+-]\d+)/i);
    if (dmgModMatch) bonuses.dmg += parseInt(dmgModMatch[1], 10) || parseInt(dmgModMatch[2], 10) || 0;

    if (/protecci[oó]n|defensa|resistencia/i.test(lower) && !statMatch && !acModMatch && !saveModMatch) {
      bonuses.ac += mod || 1;
      bonuses.save += mod || 1;
    } else if (/ogro/i.test(lower) && !statMatch) {
      bonuses.stats.fue += mod || 3;
    } else if (
      mod !== 0 &&
      !statMatch &&
      !acModMatch &&
      !saveModMatch &&
      !atkModMatch &&
      !dmgModMatch &&
      !xpMatch &&
      !hpMultMatch &&
      !hpBonusMatch
    ) {
      bonuses.ac += mod;
      bonuses.save += mod;
    }
  }

  return bonuses;
}

export function getEffectiveAbilities(char: CharacterState): AbilityScores {
  const b = getPassiveAccessoryBonuses(char.equipment).stats;
  const raceMods =
    char.edition === '2026' && char.race && OSE_2026_RACES[char.race]
      ? OSE_2026_RACES[char.race].abilityMods
      : {};
  const clampBase = (val: number, rMod: number | undefined) => {
    const withRace = (val || 10) + (rMod || 0);
    return rMod ? Math.max(3, Math.min(18, withRace)) : withRace;
  };
  return {
    fue: Math.max(1, clampBase(char.abilities.fue, raceMods.fue) + b.fue),
    int: Math.max(1, clampBase(char.abilities.int, raceMods.int) + b.int),
    sab: Math.max(1, clampBase(char.abilities.sab, raceMods.sab) + b.sab),
    des: Math.max(1, clampBase(char.abilities.des, raceMods.des) + b.des),
    con: Math.max(1, clampBase(char.abilities.con, raceMods.con) + b.con),
    car: Math.max(1, clampBase(char.abilities.car, raceMods.car) + b.car),
  };
}

// =========================================================================
// CRITICAL OSE FIX #2: CANONICAL ASCENDING & DESCENDING AC SYNC
// DM combat ALWAYS uses `acAsc`, even if player prefers viewing `desc` (CAD).
// Supports both Classic OSE armors & OSE 2026 armors (Padded, Studded, Banded, Splint, Full Plate).
// =========================================================================
export interface DetectedArmorOption {
  name: string;
  baseAsc: number;
  baseDesc: number;
  isLeather: boolean;
}

export function calculateCharacterAC(char: CharacterState): {
  detectedArmors: DetectedArmorOption[];
  highestShieldBonus: number;
  shieldApplied: number;
  acAsc: number;
  acDesc: number;
  unarmoredAcAsc: number;
  unarmoredAcDesc: number;
  acDisplay: number;
} {
  const effStats = getEffectiveAbilities(char);
  const modDes = OSE.gM(effStats.des);
  const accBonuses = getPassiveAccessoryBonuses(char.equipment);
  const buffAC = char.activeEffects.reduce((s, e) => s + (e.ac || 0), 0);
  const hasShieldSpell = char.activeEffects.some((e) => e.name.toLowerCase() === 'escudo');

  const detectedArmors: DetectedArmorOption[] = [];
  let highestShieldBonus = 0;

  for (const item of char.equipment) {
    const itemStr = item.name.trim();
    if (!itemStr || isMagicAccessory(itemStr) || isLightSourceItem(itemStr) || isScrollItem(itemStr)) continue;
    const lower = itemStr.toLowerCase();
    const bMatch = itemStr.match(/(?:^|\s)([+-]\d+)(?:\s|$|\()/);
    const magicMod = bMatch ? parseInt(bMatch[1], 10) : 0;

    if (/escudo|rodela|broquel|paves|tarja/i.test(lower)) {
      if (char.charClass === 'druida' && !/madera/i.test(lower) && /metal|acero|hierro/i.test(lower)) {
        continue;
      }
      const sVal = 1 + magicMod;
      if (sVal > highestShieldBonus) highestShieldBonus = sVal;
      continue;
    }

    const isArmor =
      /armadura|cota|cuero|malla|placas|coraza|loriga|escamas|anillas|bandas|tablillas|tachonado|hueso|drag[oó]n|piel|acolchada|completa|peto|camisote/i.test(
        lower
      );
    if (isArmor) {
      let baseAsc = 14 + magicMod;
      if (/completa/i.test(lower)) baseAsc = 17 + magicMod;
      else if (/placas|coraza|drag[oó]n|pesada/i.test(lower)) baseAsc = 16 + magicMod;
      else if (/bandas|tablillas/i.test(lower)) baseAsc = 15 + magicMod;
      else if (/malla|escamas|anillas|loriga|brigantina|intermedia/i.test(lower)) baseAsc = 14 + magicMod;
      else if (/tachonado/i.test(lower)) baseAsc = 13 + magicMod;
      else if (/acolchada/i.test(lower)) baseAsc = 11 + magicMod;
      else if (/cuero|piel|hueso|ligera/i.test(lower)) baseAsc = 12 + magicMod;

      const cleanName = itemStr.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
      detectedArmors.push({
        name: cleanName,
        baseAsc,
        baseDesc: 19 - baseAsc,
        isLeather: /cuero|piel|acolchada|ligera/i.test(lower),
      });
    }
  }

  let effectiveArmorName = char.selectedArmorName;
  if (char.charClass === 'mago' || char.charClass === 'ilusionista') {
    effectiveArmorName = 'none';
  } else if (char.charClass === 'ladron' || char.charClass === 'acrobata' || char.charClass === 'asesino' || char.charClass === 'druida') {
    const leather = detectedArmors.find((a) => a.isLeather && a.name === effectiveArmorName) || detectedArmors.find((a) => a.isLeather);
    effectiveArmorName = leather ? leather.name : 'none';
  } else if (char.charClass === 'barbaro' || char.charClass === 'explorador') {
    const chosen = detectedArmors.find((a) => a.name === effectiveArmorName);
    if (chosen && chosen.baseAsc >= 16) {
      const allowed = detectedArmors.find((a) => a.baseAsc < 16);
      effectiveArmorName = allowed ? allowed.name : 'none';
    }
  }

  const chosenArmor = detectedArmors.find((a) => a.name === effectiveArmorName);
  let baseAsc = chosenArmor ? chosenArmor.baseAsc : 10;
  if (!chosenArmor && accBonuses.fixedAC !== null) {
    baseAsc = accBonuses.fixedAC <= 9 ? 19 - accBonuses.fixedAC : accBonuses.fixedAC;
  }

  // OSE 2026 class/race natural AC perks
  let classRaceAcBonus = 0;
  if (char.edition === '2026') {
    if (char.charClass === 'barbaro' && (!chosenArmor || chosenArmor.baseAsc <= 14)) {
      classRaceAcBonus += Math.floor((char.level || 1) / 3);
    }
    if (char.race === 'svirfneblin') {
      classRaceAcBonus += 2;
    }
  }

  const noShieldClasses: CharacterClassId[] = ['mago', 'ilusionista', 'ladron', 'acrobata', 'bardo'];
  const canUseShield = !noShieldClasses.includes(char.charClass) && highestShieldBonus > 0;
  const shieldApplied = canUseShield && char.useShield ? highestShieldBonus : 0;
  const totalBonusAC = buffAC + accBonuses.ac + classRaceAcBonus;

  let acAsc = baseAsc + shieldApplied + modDes + totalBonusAC;
  if (hasShieldSpell) acAsc = Math.max(acAsc, 15);
  for (const eff of char.activeEffects) {
    if (typeof eff.minAcAsc === 'number' && eff.minAcAsc > acAsc) {
      acAsc = eff.minAcAsc;
    }
  }
  const acDesc = 19 - acAsc;

  const unarmoredAcAsc = 10 + modDes + totalBonusAC;
  const unarmoredAcDesc = 19 - unarmoredAcAsc;

  return {
    detectedArmors,
    highestShieldBonus,
    shieldApplied,
    acAsc,
    acDesc,
    unarmoredAcAsc,
    unarmoredAcDesc,
    acDisplay: char.acSystem === 'asc' ? acAsc : acDesc,
  };
}

export interface DetectedWeaponOption {
  name: string;
  label?: string;
  dmg: string;
  bonus: number;
  extraDmg: number;
  isThrown: boolean;
  isMissileOnly: boolean;
  isSlow: boolean;
  reqAmmo: string | null;
  ammoCount?: number;
  thrownKey?: string | null;
  availableCount: number;
}

export function detectCharacterWeapons(char: CharacterState): {
  melee: DetectedWeaponOption[];
  missile: DetectedWeaponOption[];
} {
  const melee: DetectedWeaponOption[] = [
    {
      name: 'Desarmado (1d2)',
      label: 'Desarmado (1d2)',
      dmg: '1d2',
      bonus: 0,
      extraDmg: 0,
      isThrown: false,
      isMissileOnly: false,
      isSlow: false,
      reqAmmo: null,
      thrownKey: null,
      availableCount: 1,
    },
  ];
  const missile: DetectedWeaponOption[] = [];

  // Sum duplicate rows of the same base weapon name so thrownWeapon counts subtract cleanly
  const thrownTotalByBase = new Map<string, number>();
  for (const item of char.equipment) {
    const rawInput = item.name.trim();
    if (!rawInput || isMagicAccessory(rawInput) || isScrollItem(rawInput)) continue;
    const baseName = rawInput.replace(/\(x\d+\)$|x\s*(\d+)$/i, '').trim();
    const qtyMatch = rawInput.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
    const q = qtyMatch ? parseInt(qtyMatch[1] || qtyMatch[2], 10) || 1 : item.qty || 1;
    thrownTotalByBase.set(baseName, (thrownTotalByBase.get(baseName) || 0) + q);
  }
  const seenThrownBases = new Set<string>();

  for (const item of char.equipment) {
    const rawInput = item.name.trim();
    if (!rawInput || isMagicAccessory(rawInput) || isScrollItem(rawInput)) continue;
    const rawName = rawInput.replace(/\(x\d+\)$|x\s*(\d+)$/i, '').trim();
    const lower = rawName.toLowerCase();
    const lowerN = stripAccents(rawName);

    // Light sources: allow Antorcha (1d4) as a melee weapon, skip linterna/aceite-lamp containers
    if (isLightSourceItem(rawInput) && !/\bantorchas?\b/.test(lowerN)) continue;

    if (/\b(flechas?|saetas?|virotes?|piedras?|carcaj|estuche|proyectiles?|clavos?)\b/.test(lowerN)) continue;
    if (/armadura|cota|cuero|malla|placas|escudo/.test(lowerN)) continue;

    let dmgFormula: string | null = null;
    const fMatch = rawName.match(/\(([^)]+)\)/);
    if (fMatch) {
      const temp = fMatch[1].replace(/\s/g, '').toLowerCase();
      if (/\d+d\d+/i.test(temp) || /^[+-]?\d+$/.test(temp)) dmgFormula = temp;
    }
    if (!dmgFormula) {
      if (/\b(arma(?:s)? de asta|alabardas?|picas?|espadas? (?:a|de) dos manos|mandobles?)\b/.test(lowerN) || /\ba dos manos\b/.test(lowerN))
        dmgFormula = '1d10';
      else if (/\b(espadas? bastardas?)\b/.test(lowerN))
        dmgFormula = '1d6+1';
      else if (/\b(lanzas? de caballeria|hachas? de mano|espadas? cortas?|cimitarra|mangual|mazas?|martillos?|arcos?|ballestas?|lanzas?)\b/.test(lowerN))
        dmgFormula = /\bmaza pesada|ballesta pesada\b/.test(lowerN) ? '1d8' : '1d6';
      else if (/\b(hachas? de guerra|hachas? de batalla|espadas?|frascos? de aceite|aceite|agua bendita)\b/.test(lowerN))
        dmgFormula = '1d8';
      else if (/\b(cerbatana)\b/.test(lowerN))
        dmgFormula = '1d2';
      else if (/\b(dagas?|jabalinas?|hondas?|dardos?|garrotes?|antorchas?|baston(?:es)?|hoz)\b/.test(lowerN))
        dmgFormula = '1d4';
      else if (/\bhachas?\b/.test(lowerN))
        dmgFormula = '1d6';
    }
    if (!dmgFormula) continue;

    let bonus = 0;
    let extraDmg = 0;
    const bMatch = rawName.match(/(?:^|\s)([+-]\d+)(?:\s|$|\()/);
    if (bMatch) bonus = parseInt(bMatch[1], 10);

    const atkMatch =
      rawName.match(/([+-]\d+)\s*(?:al?\s+)?\b(atq|ataque|impactar|ba)\b/i) ||
      rawName.match(/\b(atq|ataque|impactar|ba)\b\s*[:\s]*([+-]\d+)/i);
    if (atkMatch) bonus = parseInt(atkMatch[1], 10) || parseInt(atkMatch[2], 10) || bonus;

    const dmgMatch =
      rawName.match(/([+-]\d+)\s*(?:al?\s+)?\b(da[nñ]o|dmg)\b/i) ||
      rawName.match(/\b(da[nñ]o|dmg)\b\s*[:\s]*([+-]\d+)/i);
    if (dmgMatch) extraDmg = parseInt(dmgMatch[1], 10) || parseInt(dmgMatch[2], 10) || extraDmg;

    const isTorch = /\bantorchas?\b/.test(lowerN);
    const isThrown =
      !isTorch &&
      /\b(arrojadiz[ao]s?|dagas?|hachas? de mano|lanzas?|jabalinas?|dardos?|aceite|agua bendita)\b/i.test(lower) &&
      !/lanzas? de caballer[ií]a/i.test(lower);
    const isMissileOnly =
      !isTorch &&
      ((/\b(arcos?|ballestas?|hondas?|cerbatanas?|distancia)\b/i.test(lower) && !isThrown) ||
        /\b(jabalinas?|aceite|agua bendita)\b/i.test(lower));

    let reqAmmo: string | null = null;
    if (/\barcos?\b/i.test(lower)) reqAmmo = 'flecha';
    else if (/\bballestas?\b/i.test(lower)) reqAmmo = 'virote';
    else if (/\bhondas?\b/i.test(lower)) reqAmmo = 'piedra';
    else if (/\bcerbatana\b/i.test(lower)) reqAmmo = 'dardo';

    let avail = 1;
    let thrownKey: string | null = null;
    if (isThrown) {
      if (seenThrownBases.has(rawName)) continue;
      seenThrownBases.add(rawName);
      thrownKey = rawName;
      const totalQty = thrownTotalByBase.get(rawName) || 1;
      const used = char.thrownUsed[thrownKey] || 0;
      avail = Math.max(0, totalQty - used);
    } else {
      const qtyMatch = rawInput.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
      avail = qtyMatch ? parseInt(qtyMatch[1] || qtyMatch[2], 10) || 1 : item.qty || 1;
    }

    if (avail <= 0) continue;

    const optText = `${rawName}${!fMatch ? ` (${dmgFormula})` : ''}`;
    const dispText = avail > 1 && isThrown ? ` (Disp: ${avail})` : '';
    const ammoCount = reqAmmo ? getItemCountInInventory(char.equipment, reqAmmo) : undefined;
    const ammoCountText = reqAmmo ? ` (Mun: ${ammoCount})` : '';

    if (!isMissileOnly) {
      melee.push({
        name: optText,
        label: `${optText}${dispText}`,
        dmg: dmgFormula,
        bonus,
        extraDmg,
        isThrown,
        isMissileOnly: false,
        isSlow: isSlowWeapon(rawName),
        reqAmmo,
        ammoCount,
        thrownKey,
        availableCount: avail,
      });
    }
    if (isMissileOnly || isThrown) {
      missile.push({
        name: `${optText}${isThrown ? ' (Arroj.)' : ''}`,
        label: `${optText}${isThrown ? ' (Arroj.)' : ''}${dispText}${ammoCountText}`,
        dmg: dmgFormula,
        bonus,
        extraDmg,
        isThrown,
        isMissileOnly,
        isSlow: isSlowWeapon(rawName),
        reqAmmo,
        ammoCount,
        thrownKey,
        availableCount: avail,
      });

      if (reqAmmo === 'flecha') {
        const silverCount = getItemCountInInventory(char.equipment, 'flecha de plata');
        if (silverCount > 0) {
          missile.push({
            name: `${optText} [Plata]`,
            label: `${optText} [Plata]${dispText} (Mun: ${silverCount})`,
            dmg: dmgFormula,
            bonus,
            extraDmg,
            isThrown,
            isMissileOnly,
            isSlow: isSlowWeapon(rawName),
            reqAmmo: 'flecha de plata',
            ammoCount: silverCount,
            thrownKey,
            availableCount: avail,
          });
        }
      }
    }
  }

  return { melee, missile };
}

function getWeaponExpectedDamage(dmg: string, bonus = 0, extraDmg = 0): number {
  const clean = String(dmg || '').replace(/\s+/g, '').toLowerCase();
  const m = clean.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!m) return 1 + bonus + extraDmg;
  const count = Math.max(1, parseInt(m[1] || '1', 10));
  const faces = Math.max(2, parseInt(m[2], 10));
  const mod = m[3] ? parseInt(m[3], 10) : 0;
  return count * ((faces + 1) / 2) + mod + bonus + extraDmg;
}

export function pickOptimalMeleeWeapon(melee: DetectedWeaponOption[]): DetectedWeaponOption | undefined {
  const armed = melee.filter((w) => w.name !== 'Desarmado (1d2)' && w.availableCount > 0);
  if (armed.length === 0) return melee[0];
  return [...armed].sort((a, b) => {
    const scoreA =
      getWeaponExpectedDamage(a.dmg, a.bonus, a.extraDmg) -
      (/\bantorcha\b/i.test(a.name) ? 3 : 0) -
      (a.isThrown ? 0.2 : 0);
    const scoreB =
      getWeaponExpectedDamage(b.dmg, b.bonus, b.extraDmg) -
      (/\bantorcha\b/i.test(b.name) ? 3 : 0) -
      (b.isThrown ? 0.2 : 0);
    return scoreB - scoreA;
  })[0];
}

export function pickOptimalMissileWeapon(
  missile: DetectedWeaponOption[],
  equipment: EquipmentItem[]
): DetectedWeaponOption | undefined {
  if (missile.length === 0) return undefined;
  const usable = missile.filter((w) => {
    if (w.availableCount <= 0) return false;
    if (w.reqAmmo) return getItemCountInInventory(equipment, w.reqAmmo) > 0;
    return true;
  });
  const pool = usable.length > 0 ? usable : missile;
  const nonConsumable = pool.filter((w) => !/\b(aceite|agua bendita)\b/i.test(w.name));
  const rankedPool = nonConsumable.length > 0 ? nonConsumable : pool;
  return [...rankedPool].sort((a, b) => {
    const scoreA = getWeaponExpectedDamage(a.dmg, a.bonus, a.extraDmg) + (a.isMissileOnly ? 0.3 : 0);
    const scoreB = getWeaponExpectedDamage(b.dmg, b.bonus, b.extraDmg) + (b.isMissileOnly ? 0.3 : 0);
    return scoreB - scoreA;
  })[0];
}

export function isSlowWeapon(weaponName: string): boolean {
  const key = stripAccents(weaponName);
  return SLOW_WEAPONS.some((w) => key.includes(w));
}

export function getWeaponRangeMod(weaponName: string, feet: number | null | undefined): { mod: number | null; label: string } {
  if (!weaponName || feet === undefined || feet === null) return { mod: 0, label: '' };
  const key = stripAccents(weaponName);
  if (/lanzas? de caballeria/.test(key)) return { mod: 0, label: '' };
  const found = Object.keys(WEAPON_RANGES_FT)
    .sort((a, b) => b.length - a.length)
    .find((k) => key.includes(k));
  if (!found) return { mod: 0, label: '' };
  const [shortR, medR, longR] = WEAPON_RANGES_FT[found];
  if (feet <= shortR) return { mod: 1, label: 'Corto alcance (+1)' };
  if (feet <= medR) return { mod: 0, label: 'Alcance medio (0)' };
  if (feet <= longR) return { mod: -1, label: 'Largo alcance (-1)' };
  return { mod: null, label: `Fuera de alcance largo (máx ${longR}’)` };
}

// =========================================================================
// MONSTER PARSERS (CRITICAL FIXES: THAC0/GAC0 + MULTI-ATTACK ROUTINES)
// =========================================================================
export function parseMonsterGac0Bonus(gac0Raw: string | undefined | null): number {
  if (!gac0Raw) return 0;
  // Format examples: "12 [+7]", "19 [0]", "5 [+14]", "17 [+2]"
  const bracketMatch = String(gac0Raw).match(/\[\s*([+-]?\d+)\s*\]/);
  if (bracketMatch) return parseInt(bracketMatch[1], 10) || 0;
  const numMatch = String(gac0Raw).match(/^(\d+)/);
  if (numMatch) {
    const thac0 = parseInt(numMatch[1], 10);
    if (!isNaN(thac0)) return 19 - thac0;
  }
  return 0;
}

export function parseMonsterAcAsc(caRaw: string | number | undefined | null): number {
  if (typeof caRaw === 'number') return caRaw;
  if (!caRaw) return 10;
  const match = String(caRaw).match(/\[\s*(-?\d+)\s*\]/);
  if (match) return parseInt(match[1], 10);
  const plain = parseInt(String(caRaw), 10);
  if (!isNaN(plain)) return plain <= 9 ? 19 - plain : plain;
  return 10;
}

export function parseMonsterAttacks(attackString: string | null | undefined): MonsterAttackOption[] {
  if (!attackString || typeof attackString !== 'string' || !attackString.trim()) {
    return [{ name: 'Golpe (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: false, bonus: 0 }];
  }

  const attacks: MonsterAttackOption[] = [];
  const parts = attackString.split(/,| o /i);

  for (const part of parts) {
    const clean = part.trim();
    if (!clean) continue;

    const countMatch = clean.match(/^(\d+)\s*[x×]\s*/i);
    const count = countMatch ? Math.max(1, parseInt(countMatch[1], 10)) : 1;

    const isBreathLike = /\b(aliento|mirada|aura\s+de|escupitajo|canto)\b/i.test(clean);
    const dmgParenMatch = clean.match(/\(([^)]*\d+d\d+[^)]*)\)/i);
    const dmgBareMatch = clean.match(/\b(\d*d\d+(?:\s*[+-]\s*\d+)?)\b/i);
    const hasExplicitDice = Boolean(dmgParenMatch || dmgBareMatch);
    const dmg = dmgParenMatch
      ? dmgParenMatch[1].replace(/\s/g, '').match(/\d*d\d+(?:[+-]\d+)?/i)?.[0] || '1d6'
      : dmgBareMatch
        ? dmgBareMatch[1].replace(/\s/g, '')
        : isBreathLike
          ? 'Especial'
          : '1d6';

    const bonusMatch = clean.match(/\(\s*([+-]\s*\d+)\s*\)/);
    const bonus = bonusMatch ? parseInt(bonusMatch[1].replace(/\s/g, ''), 10) : 0;

    const isMissile = /arco|flecha|ballesta|honda|roca|proyectil|aliento|escupitajo|distancia|lanzada|arrojad|arrojo|jabalina|mirada/i.test(
      clean
    );
    const isMelee = !isMissile && !isBreathLike;

    let name = clean
      .replace(/\([^)]*\)/g, '')
      .replace(/\b\d*d\d+(?:\s*[+-]\s*\d+)?\b/gi, '')
      .replace(/^\d+\s*[x×]\s*/i, '')
      .replace(/\s{2,}/g, ' ')
      .trim();
    if (!name) name = 'Ataque';

    const displayDmg = hasExplicitDice ? dmg : isBreathLike ? 'Especial' : dmg;

    attacks.push({
      name: `${count > 1 ? `${count}× ` : ''}${name} (${displayDmg})`,
      dmg: displayDmg,
      count,
      isMelee,
      isMissile,
      isSpecialArea: isBreathLike,
      bonus,
    });
  }

  return attacks.length > 0
    ? attacks
    : [{ name: 'Golpe (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: false, bonus: 0 }];
}

export type MonsterAmmoKind = 'flecha' | 'virote' | 'piedra' | 'dardo';

export interface ParsedMonsterItemEffect {
  kind: 'weapon' | 'armor' | 'shield' | 'ammo' | 'other';
  badge: string;
  attacks: MonsterAttackOption[];
  armorAcAsc?: number;
  shieldBonus?: number;
  ammoType?: MonsterAmmoKind;
  ammoQty?: number;
  isSlow?: boolean;
}

export function detectAmmoKind(rawName: string): MonsterAmmoKind | null {
  const n = stripAccents(rawName);
  if (/\bflechas?\b/.test(n)) return 'flecha';
  if (/\b(saetas?|virotes?)\b/.test(n)) return 'virote';
  if (/\bpiedras?\b/.test(n)) return 'piedra';
  if (/\bdardos?\b/.test(n)) return 'dardo';
  return null;
}

export function parseItemStackQty(rawName: string): number {
  const m = rawName.match(/\(x(\d+)\)|\bx\s*(\d+)\b/i);
  if (!m) return 1;
  return Math.max(0, parseInt(m[1] || m[2], 10) || 1);
}

export function getDefaultAmmoForWeapon(rawName: string): { name: string; weight: number } | null {
  const n = stripAccents(rawName);
  if (/\barcos?\b/.test(n)) return { name: 'Flechas (x20)', weight: 0 };
  if (/\bballestas?\b/.test(n)) return { name: 'Saetas (x30)', weight: 0 };
  if (/\bhondas?\b/.test(n)) return { name: 'Piedras de honda (x20)', weight: 0 };
  if (/\bcerbatanas?\b/.test(n)) return { name: 'Dardos (x20)', weight: 0 };
  return null;
}

export function parseMonsterItemEffect(rawInput: string): ParsedMonsterItemEffect {
  const trimmed = String(rawInput || '').trim();
  if (!trimmed) return { kind: 'other', badge: '', attacks: [] };

  const lower = trimmed.toLowerCase();
  const lowerN = stripAccents(trimmed);

  // Skip pure magic accessories / scrolls for physical weapon/armor parsing
  if (isMagicAccessory(trimmed) || isScrollItem(trimmed)) {
    return { kind: 'other', badge: isScrollItem(trimmed) ? 'PERGAMINO' : 'MÁGICO', attacks: [] };
  }

  // Extract generic +X / -X enchantment bonus
  const bonusMatch = trimmed.match(/(?:^|\s)([+-]\d+)(?:\s|$|\()/);
  const magicBonus = bonusMatch ? parseInt(bonusMatch[1], 10) : 0;

  // 1. Ammunition stacks (must run before weapon check so "Flecha" never triggers as a bow)
  if (/\b(flechas?|saetas?|virotes?|piedras?|dardos?)\b/.test(lowerN) && !/\b(arco|ballesta|honda|cerbatana)\b/.test(lowerN)) {
    const ammoType = detectAmmoKind(trimmed);
    const ammoQty = parseItemStackQty(trimmed);
    if (ammoType) {
      return {
        kind: 'ammo',
        badge: `MUN ×${ammoQty}`,
        attacks: [],
        ammoType,
        ammoQty,
      };
    }
  }
  if (/\b(carcaj|estuche)\b/.test(lowerN)) {
    return { kind: 'other', badge: 'CARCAJ', attacks: [] };
  }

  // 2. Shields
  if (/\bescudos?\b/.test(lowerN)) {
    const sb = Math.max(1, 1 + magicBonus);
    return {
      kind: 'shield',
      badge: `+${sb} CA`,
      attacks: [],
      shieldBonus: sb,
    };
  }

  // 3. Armors
  if (/\b(armadura|cota|cuero|malla|placas|pieles|laminas|brigantina)\b/.test(lowerN)) {
    let baseAc = 12;
    if (/\bplacas?\b/.test(lowerN)) baseAc = 16;
    else if (/\b(malla|brigantina|laminas)\b/.test(lowerN)) baseAc = 14;
    else if (/\b(cuero|pieles)\b/.test(lowerN)) baseAc = 12;
    const armorAcAsc = baseAc + magicBonus;
    return {
      kind: 'armor',
      badge: `CA ${armorAcAsc}`,
      attacks: [],
      armorAcAsc,
    };
  }

  // 4. Light containers (torch can still be swung as 1d4)
  if (isLightSourceItem(trimmed) && !/\bantorchas?\b/.test(lowerN)) {
    return { kind: 'other', badge: 'LUZ', attacks: [] };
  }

  // 5. Weapons (reuses official OSE weapon damage & range rules)
  const baseName = trimmed.replace(/\s*\(x\d+\)$|\s+x\s*\d+$/i, '').trim();
  const baseLowerN = stripAccents(baseName);

  let dmgFormula: string | null = null;
  const fMatch = baseName.match(/\(([^)]+)\)/);
  if (fMatch) {
    const temp = fMatch[1].replace(/\s/g, '').toLowerCase();
    if (/\d+d\d+/i.test(temp) || /^[+-]?\d+$/.test(temp)) dmgFormula = temp;
  }
  if (!dmgFormula) {
    if (/\b(arma(?:s)? de asta|alabardas?|picas?|espadas? (?:a|de) dos manos|mandobles?)\b/.test(baseLowerN) || /\ba dos manos\b/.test(baseLowerN))
      dmgFormula = '1d10';
    else if (/\b(espadas? bastardas?)\b/.test(baseLowerN))
      dmgFormula = '1d6+1';
    else if (/\b(lanzas? de caballeria|hachas? de mano|espadas? cortas?|cimitarra|mangual|mazas?|martillos?|arcos?|ballestas?|lanzas?)\b/.test(baseLowerN))
      dmgFormula = /\bmaza pesada|ballesta pesada\b/.test(baseLowerN) ? '1d8' : '1d6';
    else if (/\b(hachas? de guerra|hachas? de batalla|espadas?|frascos? de aceite|aceite|agua bendita)\b/.test(baseLowerN))
      dmgFormula = '1d8';
    else if (/\b(cerbatana)\b/.test(baseLowerN))
      dmgFormula = '1d2';
    else if (/\b(dagas?|jabalinas?|hondas?|garrotes?|antorchas?|baston(?:es)?|hoz)\b/.test(baseLowerN))
      dmgFormula = '1d4';
    else if (/\bhachas?\b/.test(baseLowerN))
      dmgFormula = '1d6';
  }
  if (!dmgFormula) {
    return { kind: 'other', badge: '', attacks: [] };
  }

  let bonus = magicBonus;
  let extraDmg = 0;
  const atkMatch =
    baseName.match(/([+-]\d+)\s*(?:al?\s+)?\b(atq|ataque|impactar|ba)\b/i) ||
    baseName.match(/\b(atq|ataque|impactar|ba)\b\s*[:\s]*([+-]\d+)/i);
  if (atkMatch) bonus = parseInt(atkMatch[1], 10) || parseInt(atkMatch[2], 10) || bonus;

  const dmgMatch =
    baseName.match(/([+-]\d+)\s*(?:al?\s+)?\b(da[nñ]o|dmg)\b/i) ||
    baseName.match(/\b(da[nñ]o|dmg)\b\s*[:\s]*([+-]\d+)/i);
  if (dmgMatch) extraDmg = parseInt(dmgMatch[1], 10) || parseInt(dmgMatch[2], 10) || extraDmg;
  else if (magicBonus !== 0 && !/([+-]\d+)\s*$/.test(dmgFormula)) {
    extraDmg = magicBonus;
  }

  const finalDmgFormula =
    extraDmg !== 0 && !/[+-]\d+$/.test(dmgFormula)
      ? `${dmgFormula}${extraDmg > 0 ? `+${extraDmg}` : extraDmg}`
      : dmgFormula;

  const isTorch = /\bantorchas?\b/.test(baseLowerN);
  const isThrown =
    !isTorch &&
    /\b(arrojadiz[ao]s?|dagas?|hachas? de mano|lanzas?|jabalinas?|aceite|agua bendita)\b/i.test(lower) &&
    !/lanzas? de caballer[ií]a/i.test(lower);
  const isMissileOnly =
    !isTorch &&
    ((/\b(arcos?|ballestas?|hondas?|cerbatanas?|distancia)\b/i.test(lower) && !isThrown) ||
      /\b(jabalinas?|aceite|agua bendita)\b/i.test(lower));

  let reqAmmo: MonsterAmmoKind | null = null;
  if (/\barcos?\b/i.test(lower)) reqAmmo = 'flecha';
  else if (/\bballestas?\b/i.test(lower)) reqAmmo = 'virote';
  else if (/\bhondas?\b/i.test(lower)) reqAmmo = 'piedra';
  else if (/\bcerbatanas?\b/i.test(lower)) reqAmmo = 'dardo';

  const cleanLabel = baseName.replace(/\([^)]*\)/g, '').replace(/\s{2,}/g, ' ').trim();
  const isSlow = isSlowWeapon(baseName);
  const attacks: MonsterAttackOption[] = [];

  if (!isMissileOnly) {
    attacks.push({
      name: `${cleanLabel} (${finalDmgFormula})`,
      dmg: finalDmgFormula,
      count: 1,
      isMelee: true,
      isMissile: false,
      bonus,
      extraDmg,
      fromLoot: true,
    });
  }
  if (isMissileOnly || isThrown) {
    attacks.push({
      name: `${cleanLabel}${isThrown && !isMissileOnly ? ' (Arroj.)' : ''} (${finalDmgFormula})`,
      dmg: finalDmgFormula,
      count: 1,
      isMelee: false,
      isMissile: true,
      bonus,
      extraDmg,
      reqAmmo,
      thrownKey: isThrown ? baseName : null,
      fromLoot: true,
    });
  }

  const badgeParts = [isMissileOnly ? 'DIST' : isThrown ? 'CAC/DIST' : 'CAC', finalDmgFormula];
  if (bonus !== 0) badgeParts.push(bonus > 0 ? `+${bonus}` : `${bonus}`);
  if (isSlow) badgeParts.push('LENTA');

  return {
    kind: 'weapon',
    badge: badgeParts.join(' · '),
    attacks,
    ammoType: reqAmmo || undefined,
    isSlow,
  };
}

export function countMonsterAmmo(lootItems: { name: string; weight: number }[], reqAmmo: string): number {
  let total = 0;
  for (const it of lootItems) {
    if (detectAmmoKind(it.name) === reqAmmo) {
      total += parseItemStackQty(it.name);
    }
  }
  return total;
}

export function consumeMonsterAmmo(
  lootItems: { name: string; weight: number }[],
  reqAmmo: string
): { nextLoot: { name: string; weight: number }[]; remaining: number } | null {
  let consumed = false;
  const nextLoot: { name: string; weight: number }[] = [];
  for (const it of lootItems) {
    if (!consumed && detectAmmoKind(it.name) === reqAmmo) {
      const qty = parseItemStackQty(it.name);
      if (qty > 0) {
        consumed = true;
        if (qty > 1) {
          const updatedName = /\(x\d+\)/i.test(it.name)
            ? it.name.replace(/\(x\d+\)/i, `(x${qty - 1})`)
            : /\bx\s*\d+\b/i.test(it.name)
              ? it.name.replace(/\bx\s*\d+\b/i, `x${qty - 1}`)
              : `${it.name} (x${qty - 1})`;
          nextLoot.push({ ...it, name: updatedName });
        }
        continue;
      }
    }
    nextLoot.push(it);
  }
  if (!consumed) return null;
  return { nextLoot, remaining: countMonsterAmmo(nextLoot, reqAmmo) };
}

export function consumeMonsterThrownItem(
  lootItems: { name: string; weight: number }[],
  thrownKey: string
): { name: string; weight: number }[] {
  const keyN = stripAccents(thrownKey);
  let consumed = false;
  const nextLoot: { name: string; weight: number }[] = [];
  for (const it of lootItems) {
    const baseN = stripAccents(it.name.replace(/\s*\(x\d+\)$|\s+x\s*\d+$/i, '').trim());
    if (!consumed && baseN === keyN) {
      const qty = parseItemStackQty(it.name);
      consumed = true;
      if (qty > 1) {
        const updatedName = /\(x\d+\)/i.test(it.name)
          ? it.name.replace(/\(x\d+\)/i, `(x${qty - 1})`)
          : /\bx\s*\d+\b/i.test(it.name)
            ? it.name.replace(/\bx\s*\d+\b/i, `x${qty - 1}`)
            : `${it.name} (x${qty - 1})`;
        nextLoot.push({ ...it, name: updatedName });
      }
      continue;
    }
    nextLoot.push(it);
  }
  return nextLoot;
}

export function syncMonsterGear(
  monster: Combatant,
  nextLootItems: { name: string; weight: number }[],
  selectAddedItemName?: string
): Combatant {
  const baseAc = typeof monster.baseAc === 'number' ? monster.baseAc : monster.ac;
  const baseShieldBonus = typeof monster.baseShieldBonus === 'number' ? monster.baseShieldBonus : monster.shieldBonus;
  const innateAttacks = monster.attacks.filter((a) => !a.fromLoot);

  const lootAttacks: MonsterAttackOption[] = [];
  const seenAtkNames = new Set<string>();
  let bestArmorAc: number | null = null;
  let bestLootShield = 0;
  let selectIdxAfterAdd = -1;

  const addedKey = selectAddedItemName
    ? stripAccents(selectAddedItemName.replace(/\([^)]*\)/g, '').replace(/\s{2,}/g, ' ').trim())
    : '';

  for (const it of nextLootItems) {
    const parsed = parseMonsterItemEffect(it.name);
    if (parsed.kind === 'armor' && typeof parsed.armorAcAsc === 'number') {
      bestArmorAc = bestArmorAc === null ? parsed.armorAcAsc : Math.max(bestArmorAc, parsed.armorAcAsc);
    } else if (parsed.kind === 'shield' && typeof parsed.shieldBonus === 'number') {
      bestLootShield = Math.max(bestLootShield, parsed.shieldBonus);
    } else if (parsed.kind === 'weapon') {
      for (const atk of parsed.attacks) {
        if (seenAtkNames.has(atk.name)) continue;
        seenAtkNames.add(atk.name);
        const newIdx = innateAttacks.length + lootAttacks.length;
        lootAttacks.push(atk);
        if (addedKey && selectIdxAfterAdd === -1) {
          const atkBase = stripAccents(atk.name.replace(/\([^)]*\)/g, '').trim());
          if (atkBase === addedKey || atkBase.startsWith(addedKey)) {
            selectIdxAfterAdd = newIdx;
          }
        }
      }
    }
  }

  const nextAttacks =
    innateAttacks.length + lootAttacks.length > 0
      ? [...innateAttacks, ...lootAttacks]
      : [{ name: 'Golpe (1d6)', dmg: '1d6', count: 1, isMelee: true, isMissile: false, bonus: 0 }];

  const nextAc = bestArmorAc !== null ? Math.max(baseAc, bestArmorAc) + bestLootShield : baseAc + bestLootShield;
  const nextShieldBonus = bestLootShield > 0 ? Math.max(baseShieldBonus, bestLootShield) : baseShieldBonus;

  const nextSelectedIdx =
    selectIdxAfterAdd >= 0
      ? selectIdxAfterAdd
      : Math.min(monster.selectedAttackIdx, Math.max(0, nextAttacks.length - 1));

  // Keep plannedAction synchronized if the monster had a melee/missile action targeting someone
  let nextPlannedAction = monster.plannedAction;
  if (
    nextPlannedAction &&
    nextPlannedAction.targetId &&
    (nextPlannedAction.type === 'melee' || nextPlannedAction.type === 'missile')
  ) {
    const selAtk = nextAttacks[nextSelectedIdx] || nextAttacks[0];
    if (selAtk) {
      nextPlannedAction = {
        ...nextPlannedAction,
        type: selAtk.isMissile ? 'missile' : 'melee',
        weaponName: selAtk.name,
        dmgFormula: selAtk.dmg,
        count: selAtk.count || 1,
        ba: monster.thac0Bonus + (selAtk.bonus || 0),
        isSlowWeapon: isSlowWeapon(selAtk.name),
        reqAmmo: selAtk.reqAmmo || null,
        thrownKey: selAtk.thrownKey || null,
        fromLoot: Boolean(selAtk.fromLoot),
      };
    }
  }

  return {
    ...monster,
    baseAc,
    baseShieldBonus,
    ac: nextAc,
    shieldBonus: nextShieldBonus,
    lootItems: nextLootItems,
    attacks: nextAttacks,
    selectedAttackIdx: nextSelectedIdx,
    plannedAction: nextPlannedAction,
  };
}

export function parseMonsterSpeed(speedString: string | number | null | undefined): number {
  if (typeof speedString === 'number') return speedString > 0 ? Math.round(speedString) : 40;
  if (!speedString || typeof speedString !== 'string') return 40;
  const match = speedString.match(/\((\d+)/);
  if (match) {
    const num = parseInt(match[1], 10);
    if (!isNaN(num) && num > 0) return num;
  }
  const directNum = parseInt(speedString, 10);
  return !isNaN(directNum) && directNum > 0 ? Math.round(directNum / 3) : 40;
}

export function parseMonsterExplorationSpeed(speedString: string | number | null | undefined): number {
  if (typeof speedString === 'number') return speedString > 0 ? Math.round(speedString * 3) : 120;
  if (!speedString || typeof speedString !== 'string') return 120;
  const directNum = parseInt(speedString.trim(), 10);
  if (!isNaN(directNum) && directNum >= 0) return directNum;
  return parseMonsterSpeed(speedString) * 3;
}

export function getCombatantExplorationSpeed(c: {
  explorationSpeedFeet?: number;
  movementTotal?: number;
  speedFeet?: number;
}): number {
  if (typeof c.explorationSpeedFeet === 'number' && c.explorationSpeedFeet >= 0) {
    return c.explorationSpeedFeet;
  }
  const combat = typeof c.movementTotal === 'number' ? c.movementTotal : c.speedFeet || 0;
  return Math.max(0, combat * 3);
}

export interface FleeEvaluation {
  canEscape: boolean;
  reason: 'dead_or_incapacitated' | 'no_pursuers' | 'faster_than_pursuers' | 'outpaced_by_pursuers';
  moverSpeed: number;
  fastestPursuerName?: string;
  fastestPursuerSpeed?: number;
}

/**
 * Official OSE Fleeing / Evasion speed-comparison rule:
 * Compare the fleeing combatant's movement speed against all active conscious non-fleeing opposing pursuers.
 * Escape succeeds automatically ONLY if no active pursuers remain or if the fleeing combatant is strictly faster
 * than the fastest active pursuer; otherwise pursuit succeeds and they cannot automatically flee.
 */
export function evaluateFleeAttempt(
  mover: {
    id: string;
    isPc: boolean;
    isNpcAlly?: boolean;
    isDead: boolean;
    isAtDeathsDoor?: boolean;
    hp: number;
    isAsleep: boolean;
    isParalyzed: boolean;
    isPetrified: boolean;
    explorationSpeedFeet?: number;
    movementTotal: number;
    speedFeet: number;
  },
  list: Array<{
    id: string;
    name: string;
    isPc: boolean;
    isNpcAlly?: boolean;
    isRevealed: boolean;
    isDead: boolean;
    isAtDeathsDoor?: boolean;
    hp: number;
    isAsleep: boolean;
    isParalyzed: boolean;
    isPetrified: boolean;
    isFleeing: boolean;
    hasFled?: boolean;
    explorationSpeedFeet?: number;
    movementTotal: number;
    speedFeet: number;
  }>
): FleeEvaluation {
  const moverSpeed = getCombatantExplorationSpeed(mover);
  if (
    mover.isDead ||
    mover.isAtDeathsDoor ||
    mover.hp <= 0 ||
    mover.isAsleep ||
    mover.isParalyzed ||
    mover.isPetrified ||
    moverSpeed <= 0
  ) {
    return { canEscape: false, reason: 'dead_or_incapacitated', moverSpeed };
  }

  const moverSide = mover.isPc || Boolean(mover.isNpcAlly);
  const pursuers = list.filter(
    (o) =>
      o.id !== mover.id &&
      (o.isPc || Boolean(o.isNpcAlly)) !== moverSide &&
      (o.isPc || Boolean(o.isRevealed)) &&
      !o.isDead &&
      !o.isAtDeathsDoor &&
      o.hp > 0 &&
      !o.isAsleep &&
      !o.isParalyzed &&
      !o.isPetrified &&
      !o.isFleeing &&
      !o.hasFled
  );

  if (pursuers.length === 0) {
    return { canEscape: true, reason: 'no_pursuers', moverSpeed };
  }

  let fastest = pursuers[0];
  let fastestSpeed = getCombatantExplorationSpeed(fastest);
  for (let i = 1; i < pursuers.length; i++) {
    const sp = getCombatantExplorationSpeed(pursuers[i]);
    if (sp > fastestSpeed) {
      fastestSpeed = sp;
      fastest = pursuers[i];
    }
  }

  if (moverSpeed > fastestSpeed) {
    return {
      canEscape: true,
      reason: 'faster_than_pursuers',
      moverSpeed,
      fastestPursuerName: fastest.name,
      fastestPursuerSpeed: fastestSpeed,
    };
  }

  return {
    canEscape: false,
    reason: 'outpaced_by_pursuers',
    moverSpeed,
    fastestPursuerName: fastest.name,
    fastestPursuerSpeed: fastestSpeed,
  };
}

export function buildHdFormulaFromDg(dgRaw: string): string | null {
  if (!dgRaw) return null;
  let clean = String(dgRaw).replace(/\(.*?\)/g, '').replace(/\*/g, '').trim();
  clean = clean.split(/\s+o\s+/i)[0].trim();

  if (clean === '½' || clean === '1/2' || clean === '¼' || clean === '1/4') return '1d4';
  const match = clean.match(/^(\d+)\s*([+-]\s*\d+)?/);
  if (!match || !match[1]) return null;
  const hd = parseInt(match[1], 10);
  if (!hd) return null;
  const bonus = match[2] ? match[2].replace(/\s+/g, '') : '';
  return `${hd}d8${bonus}`;
}

export function rollDiceFormula(formula: string): { total: number; rolls: number[]; faces: number; modifier: number } {
  const clean = String(formula || '1d6').replace(/\s+/g, '').toLowerCase();
  const match = clean.match(/^(\d*)d(\d+)([+-]\d+)?$/);
  if (!match) {
    const flat = parseInt(clean, 10);
    return { total: isNaN(flat) ? 1 : flat, rolls: [], faces: 6, modifier: 0 };
  }
  const count = Math.max(1, parseInt(match[1] || '1', 10));
  const faces = Math.max(2, parseInt(match[2], 10));
  const modifier = match[3] ? parseInt(match[3], 10) : 0;
  const rolls: number[] = [];
  let sum = 0;
  for (let i = 0; i < count; i++) {
    const r = Math.floor(Math.random() * faces) + 1;
    rolls.push(r);
    sum += r;
  }
  return { total: Math.max(1, sum + modifier), rolls, faces, modifier };
}

export function findSpellData(nameQuery: string, edition: RuleEdition = '2026') {
  if (!nameQuery) return null;
  const cleanN = nameQuery.toLowerCase().trim();
  const db = getSpellsDb(edition);
  const schools = edition === '2026' ? (['clerigo', 'mago', 'druida', 'ilusionista'] as const) : (['clerigo', 'mago'] as const);
  for (const school of schools) {
    const levels = db[school];
    if (!levels) continue;
    for (const lvlKey of Object.keys(levels)) {
      const list = levels[Number(lvlKey)] || [];
      for (const s of list) {
        const dbFull = s.n.toLowerCase();
        if (dbFull === cleanN) return s;
        if (dbFull.includes('↔')) {
          const parts = dbFull.split('↔').map((p) => p.trim());
          if (parts.some((p) => p === cleanN || p.includes(cleanN) || cleanN.includes(p))) return s;
        } else if (dbFull.includes(cleanN) || cleanN.includes(dbFull)) {
          return s;
        }
      }
    }
  }
  return null;
}

export function getScrollSpellInfo(
  text: string,
  edition: RuleEdition = '2026'
): { sD: SpellDefinition; isRev: boolean; displayName: string } | null {
  if (!text) return null;
  const clean = text.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
  const match = clean.match(/pergaminos?\s*(?:de\s+|:\s*|\(\s*)?([^)\n]+)/i);
  if (!match) return null;
  const spellQuery = match[1].replace(/[()]/g, '').trim().toLowerCase();
  const sD = findSpellData(spellQuery, edition);
  if (!sD) return null;

  let isRev = false;
  let displayName = sD.n;
  if (sD.n.includes('↔')) {
    const parts = sD.n.split('↔').map((p) => p.trim());
    const normalName = parts[0];
    const revName = parts[1] || parts[0];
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

export function parseSpellDuration(durationStr: string, casterLevel = 1): { value: number; unit: 'turns' | 'rounds' } {
  if (!durationStr) return { value: 0, unit: 'turns' };
  const d = durationStr.toLowerCase();
  if (d.includes('instant') || d.includes('permanente') || d.includes('concentra') || d.includes('especial')) {
    return { value: 0, unit: 'turns' };
  }
  const matchLvl = d.match(/(\d+)\s*turnos?\s*\+\s*1(?:\s*por\s*|\/)nivel/i);
  if (matchLvl) return { value: parseInt(matchLvl[1], 10) + casterLevel, unit: 'turns' };

  const matchTurns = d.match(/(\d+)\s*turnos?/i);
  if (matchTurns) return { value: parseInt(matchTurns[1], 10), unit: 'turns' };

  const matchDays = d.match(/(\d+)\s*d[ií]as?/i);
  if (matchDays) return { value: parseInt(matchDays[1], 10) * 144, unit: 'turns' };

  const matchHours = d.match(/(\d+)\s*horas?/i);
  if (matchHours) return { value: parseInt(matchHours[1], 10) * 6, unit: 'turns' };

  const matchRounds = d.match(/(\d+)\s*(?:asaltos?|rondas?)/i);
  if (matchRounds) return { value: parseInt(matchRounds[1], 10), unit: 'rounds' };

  return { value: 0, unit: 'turns' };
}

const AMMO_EMBEDDED_RE = /(\d+)(\s*(?:flechas?|virotes?|saetas?|piedras?|proyectiles?))/i;

export function itemMatchesKeyword(valLower: string, keyword: string): boolean {
  const k = String(keyword || '').toLowerCase();
  const v = String(valLower || '').toLowerCase();
  if (k === 'flecha de plata') return /flechas?\s+(?:con\s+punta\s+)?de\s+plata/.test(v);
  if (k === 'flecha') return /flecha/.test(v) && !/plata/.test(v);
  if (k === 'virote') return /virote|saeta/.test(v);
  if (k === 'piedra') return /piedra/.test(v) && !/preciosa|gema/.test(v);
  if (k === 'dardo') return /dardo/.test(v);
  return v.includes(k);
}

export function getItemCountInInventory(equipment: EquipmentItem[], keyword: string): number {
  let count = 0;
  const kw = String(keyword || '').toLowerCase();
  const isAmmoKw = ['flecha', 'flecha de plata', 'virote', 'piedra', 'dardo'].includes(kw);
  for (const item of equipment) {
    const val = item.name.trim();
    if (!val || !itemMatchesKeyword(val.toLowerCase(), kw)) continue;
    if (isAmmoKw) {
      const emb = val.match(AMMO_EMBEDDED_RE);
      if (emb) {
        count += parseInt(emb[1], 10) || 0;
        continue;
      }
    }
    const qtyMatch = val.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
    count += qtyMatch ? parseInt(qtyMatch[1] || qtyMatch[2], 10) || 1 : item.qty || 1;
  }
  return count;
}

export function hasItemInInventory(equipment: EquipmentItem[], keyword: string): boolean {
  const kw = String(keyword || '').toLowerCase();
  return equipment.some(
    (item) =>
      item.name.trim().toLowerCase().includes(kw) ||
      (item.notes || '').trim().toLowerCase().includes(kw)
  );
}

export function deductItemFromEquipment(equipment: EquipmentItem[], keyword: string, qty = 1): EquipmentItem[] {
  let remaining = qty;
  const next: EquipmentItem[] = [];
  const isAmmoKw = ['flecha', 'flecha de plata', 'virote', 'piedra', 'dardo'].includes(String(keyword).toLowerCase());

  for (const item of equipment) {
    if (remaining <= 0) {
      next.push(item);
      continue;
    }
    const val = item.name.trim();
    if (!itemMatchesKeyword(val.toLowerCase(), keyword)) {
      next.push(item);
      continue;
    }

    const emb = val.match(AMMO_EMBEDDED_RE);
    if (emb) {
      const have = parseInt(emb[1], 10) || 0;
      if (have > 0) {
        const used = Math.min(have, remaining);
        remaining -= used;
        next.push({ ...item, name: val.replace(AMMO_EMBEDDED_RE, `${have - used}$2`) });
        continue;
      }
      next.push(item);
      continue;
    }

    const qtyMatch = val.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
    const baseName = val.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
    const curQty = qtyMatch ? parseInt(qtyMatch[1] || qtyMatch[2], 10) || 1 : item.qty || 1;
    const unitWeight = curQty > 0 ? item.weight / curQty : 0;

    if (curQty > remaining) {
      const newQty = curQty - remaining;
      remaining = 0;
      next.push({
        ...item,
        name: `${baseName} (x${newQty})`,
        weight: isAmmoKw ? item.weight : Math.round(unitWeight * newQty),
      });
    } else {
      remaining -= curQty;
    }
  }
  return next;
}

export function parseMonsterSave(fullStats: BestiaryMonster | { ts?: string } | null | undefined, saveIndex: number): number {
  const ts = fullStats?.ts || '';
  const letters = ['M', 'V', 'P', 'A', 'H'];
  const letter = letters[saveIndex] || 'H';
  const m = ts.match(new RegExp(`${letter}\\s*(\\d+)`, 'i'));
  if (m) return parseInt(m[1], 10);
  return 12;
}

export function parseBestiaryXp(pxStr: string | undefined | null): number {
  if (!pxStr) return 10;
  const cleaned = String(pxStr).replace(/\./g, '');
  const m = cleaned.match(/^(\d+)/);
  return m ? parseInt(m[1], 10) : 10;
}

export function parseGridSizeFromFilename(filename: string): { cols: number; rows: number } | null {
  // Standard filename grid convention: e.g. "crypt_24x18.jpg", "map 30x20.png"
  const m = filename.match(/(?:^|[\s_\-[(])(\d{1,3})\s*[x×]\s*(\d{1,3})(?:$|[\s_\-.\])])/i);
  if (!m) return null;
  const cols = parseInt(m[1], 10);
  const rows = parseInt(m[2], 10);
  if (cols >= 2 && cols <= 200 && rows >= 2 && rows <= 200) {
    return { cols, rows };
  }
  return null;
}

export function createDefaultCharacter(edition: RuleEdition = 'basic'): CharacterState {
  return {
    id: 'pc_' + Date.now(),
    name: '',
    playerName: '',
    charClass: 'guerrero',
    race: 'humano',
    edition,
    alignment: 'Neutral',
    level: 1,
    xp: 0,
    title: 'Veterano',
    abilities: { fue: 10, int: 10, sab: 10, des: 10, con: 10, car: 10 },
    hp: 6,
    maxHp: 6,
    hpHistory: { 1: 6 },
    acSystem: 'asc',
    encumbranceMode: 'detailed',
    selectedArmorName: 'none',
    useShield: false,
    coins: { mp: 0, mo: 0, me: 0, ml: 0, mc: 0 },
    equipment: [],
    spells: [],
    activeEffects: [],
    languages: 'Común',
    notes: '',
    retainerNotes: '',
    wizardCompleted: false,
    torchActive: false,
    torchTurns: 0,
    lanternActive: false,
    lanternTurns: 0,
    fatigue: 0,
    thrownUsed: {},
    initialHpRolled: false,
    initialGoldRolled: false,
    languagesFixed: false,
    statsLocked: false,
  };
}

export function buildCharacterFromConnectedPlayer(
  player: {
    peerId: string;
    name: string;
    charClass: CharacterClassId;
    race?: RaceId;
    edition?: RuleEdition;
    level: number;
    hp: number;
    maxHp: number;
    acSystem?: 'asc' | 'desc';
    torchActive?: boolean;
    torchTurns?: number;
    lanternActive?: boolean;
    lanternTurns?: number;
    inventory?: { n: string; w: number; equipped?: boolean }[];
    spells?: SpellEntry[];
    effects?: ActiveEffect[];
    portraitUrl?: string;
    savedSnapshot?: CharacterState;
  },
  fallbackEdition: RuleEdition
): CharacterState {
  const ed: RuleEdition = player.savedSnapshot?.edition || player.edition || fallbackEdition;
  if (player.savedSnapshot) {
    const eq = (player.savedSnapshot.equipment || []).map((e) => ({ ...e }));
    const san = sanitizeLightState({
      equipment: eq,
      torchActive: player.savedSnapshot.torchActive,
      torchTurns: player.savedSnapshot.torchTurns,
      lanternActive: player.savedSnapshot.lanternActive,
      lanternTurns: player.savedSnapshot.lanternTurns,
    });
    return {
      ...player.savedSnapshot,
      edition: ed,
      abilities: { ...player.savedSnapshot.abilities },
      coins: { ...player.savedSnapshot.coins },
      equipment: eq,
      spells: (player.savedSnapshot.spells || []).map((s) => ({ ...s })),
      activeEffects: (player.savedSnapshot.activeEffects || []).map((a) => ({ ...a })),
      hpHistory: { ...(player.savedSnapshot.hpHistory || {}) },
      torchActive: san.torchActive,
      torchTurns: san.torchTurns,
      lanternActive: san.lanternActive,
      lanternTurns: san.lanternTurns,
    };
  }
  const base = createDefaultCharacter(ed);
  const eq: EquipmentItem[] = (player.inventory || []).map((it, idx) => ({
    id: `eq_dm_${idx}_${player.peerId}`,
    name: it.n,
    weight: it.w,
    equipped: Boolean(it.equipped),
  }));
  const san = sanitizeLightState({
    equipment: eq,
    torchActive: player.torchActive,
    torchTurns: player.torchTurns,
    lanternActive: player.lanternActive,
    lanternTurns: player.lanternTurns,
  });
  return {
    ...base,
    id: player.peerId,
    name: player.name,
    charClass: player.charClass,
    race: player.race || 'humano',
    edition: ed,
    level: player.level || 1,
    title: getClassTitle(player.charClass, player.level || 1, ed),
    hp: player.hp,
    maxHp: Math.max(1, player.maxHp || 1),
    acSystem: player.acSystem || base.acSystem,
    torchActive: san.torchActive,
    torchTurns: san.torchTurns,
    lanternActive: san.lanternActive,
    lanternTurns: san.lanternTurns,
    equipment: eq,
    spells: (player.spells || []).map((s) => ({ ...s })),
    activeEffects: (player.effects || []).map((e) => ({ ...e })),
    portraitUrl: player.portraitUrl,
    wizardCompleted: true,
    statsLocked: true,
  };
}

export interface NarrativeWoundState {
  label: 'abatido' | 'ileso' | 'herido leve' | 'moderadamente herido' | 'gravemente herido';
  phrase: string;
  severity: 'dead' | 'none' | 'light' | 'moderate' | 'severe';
}

export function getNarrativeWoundState(hp: number, maxHp: number): NarrativeWoundState {
  if (hp <= 0) {
    return { label: 'abatido', phrase: 'cae abatido al suelo', severity: 'dead' };
  }
  const safeMax = Math.max(1, maxHp);
  const ratio = hp / safeMax;
  if (ratio >= 0.99) {
    return { label: 'ileso', phrase: 'parece ileso', severity: 'none' };
  }
  if (ratio > 0.65) {
    return { label: 'herido leve', phrase: 'parece herido leve', severity: 'light' };
  }
  if (ratio > 0.30) {
    return { label: 'moderadamente herido', phrase: 'está moderadamente herido', severity: 'moderate' };
  }
  return { label: 'gravemente herido', phrase: 'está gravemente herido', severity: 'severe' };
}

export function parseCoinBundle(rawName: string): Partial<CoinPurse> | null {
  const clean = (rawName || '').trim();
  if (!clean || /c\/u|cada\s+una?|por\s+unidad/i.test(clean)) return null;

  // Strip common coin-container prefixes like "Bolsa de piel con ...", "Cofre con ...", "Monedas: ..."
  const withoutContainer = clean
    .replace(
      /^(?:bolsa|bolsita|saco|saquito|cofre|arqueta|puñado|alijo|tesoro|monedas)(?:\s+(?:de|en|con)\s+[a-záéíóúñ]+)*\s*(?:con|:|-)?\s*/i,
      ''
    )
    .trim();

  const coinRegex = /(\d+(?:\.\d{3})+|\d+)\s*(mo|mp|me|ml|mc|gp|sp|cp|ep|pp)\b/gi;
  const parsed: Partial<CoinPurse> = {};
  let hasCoins = false;
  let remainder = withoutContainer;

  let m: RegExpExecArray | null;
  while ((m = coinRegex.exec(withoutContainer)) !== null) {
    const qty = parseInt(m[1].replace(/\./g, ''), 10);
    const unit = m[2].toLowerCase();
    if (!qty || qty <= 0) continue;
    hasCoins = true;
    const mappedKey: keyof CoinPurse =
      unit === 'mo' || unit === 'gp'
        ? 'mo'
        : unit === 'mp' || unit === 'pp'
        ? 'mp'
        : unit === 'me' || unit === 'ep'
        ? 'me'
        : unit === 'ml' || unit === 'sp'
        ? 'ml'
        : 'mc';
    parsed[mappedKey] = (parsed[mappedKey] || 0) + qty;
    remainder = remainder.replace(m[0], ' ');
  }

  if (!hasCoins) return null;
  // Strip separators/punctuation and harmless connectors ("y", "con", "de", "en")
  const leftover = remainder
    .replace(/[(),.;:+\-]/g, ' ')
    .replace(/\b(?:y|con|de|en|monedas?)\b/gi, ' ')
    .trim();
  if (leftover.length > 0) return null;
  return parsed;
}

export function formatCoinBundleLabel(coins: Partial<CoinPurse>): string {
  const order: (keyof CoinPurse)[] = ['mp', 'mo', 'me', 'ml', 'mc'];
  return order
    .filter((k) => (coins[k] || 0) > 0)
    .map((k) => `${coins[k]} ${k}`)
    .join(', ');
}

