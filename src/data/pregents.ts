import type { CharacterClassId, CharacterState, EquipmentItem, RaceId, RuleEdition, SpellEntry } from '../types/ose';
import { sanitizeLightState } from './oseRules';

export interface PregenStatsPreview {
  hp: number;
  acAsc: number;
  acDesc: number;
  mvCombat: number;
  mvDungeon: number;
  xpNext: number;
  primaryWeapons: string;
  spells?: string;
  abilities: { fue: number; int: number; sab: number; des: number; con: number; car: number };
  saves: { d: number; w: number; p: number; b: number; s: number };
  skills: string;
  languages: string;
  gearSummary: string;
}

export interface PregenCharacterEntry {
  id: string;
  source: string;
  name: string;
  classLabel: string;
  charClass: CharacterClassId;
  race: RaceId;
  level: number;
  portraitUrl: string;
  fullPortraitUrl?: string;
  tagline: string;
  background: string;
  stats: PregenStatsPreview;
  buildCharacter: (edition: RuleEdition) => CharacterState;
}

const makeEq = (prefix: string, items: { name: string; weight: number; equipped?: boolean; qty?: number; notes?: string }[]): EquipmentItem[] =>
  items.map((item, idx) => ({
    id: `${prefix}_eq_${idx}_${item.name.slice(0, 6).replace(/\W/g, '')}`,
    name: item.name,
    weight: item.weight,
    equipped: item.equipped !== false,
    ...(item.qty ? { qty: item.qty } : {}),
    ...(item.notes ? { notes: item.notes } : {}),
  }));

const makeSpell = (id: string, dbName: string, level: number, school: SpellEntry['school']): SpellEntry => ({
  id,
  dbName,
  displayName: dbName,
  level,
  school,
  spent: false,
  isReversible: false,
  useReversed: false,
});

/**
 * Catálogo extensible de personajes pregenerados.
 * Fuente inicial: Old-School Essentials Player's Quick-Start (pp. 10–23).
 */
export const PREGEN_CHARACTERS: PregenCharacterEntry[] = [
  {
    id: 'qs_varus_cleric',
    source: "Quick-Start Guide (OSE)",
    name: 'Varus',
    classLabel: 'Clérigo',
    charClass: 'clerigo',
    race: 'humano',
    level: 1,
    portraitUrl: '/assets/pregens/varus.png',
    fullPortraitUrl: '/assets/pregens/full/varus_full.png',
    tagline: 'Sacerdote guerrero humano con poder sagrado contra no muertos',
    background:
      'Tras el saqueo de la granja de tu familia por incursores hombres lagarto, fuiste adoptado por el culto del Regidor Negro. Criado en el osario de Micmar, viajas buscando cráneos y dientes de bestias legendarias como ofrendas.',
    stats: {
      hp: 5,
      acAsc: 17,
      acDesc: 2,
      mvCombat: 20,
      mvDungeon: 60,
      xpNext: 1500,
      primaryWeapons: 'Maza (1d6)',
      spells: 'Expulsar no muertos (Esq. 7, Zombi 9, Necr. 11)',
      abilities: { fue: 9, int: 11, sab: 13, des: 12, con: 8, car: 13 },
      saves: { d: 11, w: 12, p: 14, b: 16, s: 15 },
      skills: 'Forzar 2-en-6 · Trampas 1-en-6 · Secretas 1-en-6 · Escuchar 1-en-6',
      languages: 'Común',
      gearSummary: 'Cota de placas, Escudo, Maza, Símbolo sagrado (plata), 6 antorchas, Yesca y pedernal, 18 mo.',
    },
    buildCharacter: (edition) => ({
      id: 'pc_pregen_varus',
      pregenId: 'qs_varus_cleric',
      name: 'Varus',
      playerName: '',
      charClass: 'clerigo',
      race: 'humano',
      edition,
      alignment: 'Neutral',
      level: 1,
      xp: 0,
      title: 'Acólito',
      abilities: { fue: 9, int: 11, sab: 13, des: 12, con: 8, car: 13 },
      hp: 5,
      maxHp: 5,
      hpHistory: { 1: 5 },
      acSystem: 'asc',
      encumbranceMode: 'basic',
      selectedArmorName: 'Cota de Placas',
      useShield: true,
      selectedMeleeName: 'Maza (1d6)',
      selectedMissileName: '',
      coins: { mp: 0, mo: 18, me: 0, ml: 0, mc: 0 },
      equipment: makeEq('varus', [
        { name: 'Cota de Placas', weight: 500, notes: 'CA 16 · Tachonada con dientes' },
        { name: 'Escudo', weight: 100, notes: '+1 CA · Pintado con una calavera' },
        { name: 'Maza (1d6)', weight: 30, notes: 'Con forma de cráneo' },
        { name: 'Mochila', weight: 20, notes: 'Cuero negro' },
        { name: 'Símbolo sagrado (plata)', weight: 5, notes: 'Calavera de plata' },
        { name: 'Antorchas (x6)', weight: 60, notes: '1 hora cada una' },
        { name: 'Yesca y pedernal', weight: 5 },
      ]),
      spells: [],
      activeEffects: [],
      languages: 'Común',
      notes:
        'RASGOS (Quick-Start p. 10):\n• Armaduras: Todas más escudos.\n• Armas: Garrote, maza, honda, bastón, martillo de guerra (sin armas cortantes o punzantes).\n• Expulsar no muertos: 2d6 (esqueleto 7, zombi 9, necrófago 11).\n• Objetos mágicos divinos: puede usar pergaminos sagrados.\n• Precepto religioso: recoger un diente de cada enemigo derrotado (cráneo entero si es digno).',
      retainerNotes: '',
      wizardCompleted: true,
      torchActive: false,
      torchTurns: 6,
      lanternActive: false,
      lanternTurns: 0,
      fatigue: 0,
      thrownUsed: {},
      initialHpRolled: true,
      initialGoldRolled: true,
      languagesFixed: true,
      statsLocked: true,
      portraitUrl: '/assets/pregens/varus.png',
      background:
        'Tras el saqueo de la granja de tu familia por incursores hombres lagarto, fuiste adoptado por el culto del Regidor Negro. Criado en el osario de Micmar, recibiste instrucción en ritos funerarios y clasificación de huesos notables. Hoy viajas por el mundo buscando cráneos de bestias legendarias y personajes históricos como ofrendas para tu templo.',
    }),
  },
  {
    id: 'qs_besmar_dwarf',
    source: "Quick-Start Guide (OSE)",
    name: 'Besmar',
    classLabel: 'Enano',
    charClass: 'enano',
    race: 'enano',
    level: 1,
    portraitUrl: '/assets/pregens/besmar.png',
    fullPortraitUrl: '/assets/pregens/full/besmar_full.png',
    tagline: 'Resistente guerrero enano curtido en la vida subterránea',
    background:
      'Perteneces al clan Rompepiedras de la ciudad-fortaleza de Minitol. Cuando una plaga de gusanos gigantes condenó tus minas, saliste al mundo exterior en busca de fortuna, gloria y costumbres exóticas.',
    stats: {
      hp: 9,
      acAsc: 15,
      acDesc: 4,
      mvCombat: 20,
      mvDungeon: 60,
      xpNext: 2200,
      primaryWeapons: 'Lanza (1d6), 2 hachas de mano (1d6)',
      abilities: { fue: 11, int: 9, sab: 10, des: 9, con: 17, car: 11 },
      saves: { d: 8, w: 9, p: 10, b: 13, s: 12 },
      skills: 'Forzar 2-en-6 · Trampas 2-en-6 · Secretas 1-en-6 · Escuchar 2-en-6 · Infravisión 60’',
      languages: 'Común, Enano, Gnomo, Goblin, Kobold',
      gearSummary: 'Cota de malla, Escudo, Lanza, 2 hachas de mano, Martillo y 12 clavos, Raciones (7 días), 4 antorchas, 10 mo.',
    },
    buildCharacter: (edition) => ({
      id: 'pc_pregen_besmar',
      pregenId: 'qs_besmar_dwarf',
      name: 'Besmar',
      playerName: '',
      charClass: 'enano',
      race: 'enano',
      edition,
      alignment: 'Neutral',
      level: 1,
      xp: 0,
      title: 'Veterano enano',
      abilities: { fue: 11, int: 9, sab: 10, des: 9, con: 17, car: 11 },
      hp: 9,
      maxHp: 9,
      hpHistory: { 1: 9 },
      acSystem: 'asc',
      encumbranceMode: 'basic',
      selectedArmorName: 'Cota de Malla',
      useShield: true,
      selectedMeleeName: 'Lanza (1d6)',
      selectedMissileName: 'Hacha de mano (1d6) (Arroj.)',
      coins: { mp: 0, mo: 10, me: 0, ml: 0, mc: 0 },
      equipment: makeEq('besmar', [
        { name: 'Cota de Malla', weight: 400, notes: 'CA 14 · Bronce' },
        { name: 'Escudo', weight: 100, notes: '+1 CA · Redondo de madera' },
        { name: 'Lanza (1d6)', weight: 30, notes: 'Punta alada · Arrojadiza 60’' },
        { name: 'Hacha de mano (1d6) (x2)', weight: 60, qty: 2, notes: 'Grabadas: «Cortadora» y «Desgarradora» · Arrojadiza 30’' },
        { name: 'Mochila', weight: 20, notes: 'Voluminosa' },
        { name: 'Martillo y clavos de hierro (x12)', weight: 15 },
        { name: 'Odre de agua', weight: 10, notes: 'Licor enano' },
        { name: 'Raciones (7 días)', weight: 200, notes: 'Setas y queso de cabra' },
        { name: 'Antorchas (x4)', weight: 40, notes: '1 hora cada una' },
        { name: 'Yesca y pedernal', weight: 5 },
      ]),
      spells: [],
      activeEffects: [],
      languages: 'Común, Enano, Gnomo, Goblin, Kobold',
      notes:
        'RASGOS (Quick-Start p. 12):\n• Armaduras: Todas más escudos.\n• Armas: Todas excepto arco largo y espada a dos manos.\n• Detectar trucos de construcción: 2-en-6.\n• Detectar trampas de habitación: 2-en-6.\n• Escuchar ruidos: 2-en-6.\n• Infravisión: 60’.',
      retainerNotes: '',
      wizardCompleted: true,
      torchActive: false,
      torchTurns: 6,
      lanternActive: false,
      lanternTurns: 0,
      fatigue: 0,
      thrownUsed: {},
      initialHpRolled: true,
      initialGoldRolled: true,
      languagesFixed: true,
      statsLocked: true,
      portraitUrl: '/assets/pregens/besmar.png',
      background:
        'Perteneces al clan Rompepiedras, una familia minera de la ciudad-fortaleza de Minitol. Cuando las minas de tu clan fueron condenadas tras una plaga de gusanos gigantes, decidiste partir hacia el mundo más allá de la montaña en busca de fortuna y gloria. Fascinado por otras culturas, llevas un diario de costumbres exóticas.',
    }),
  },
  {
    id: 'qs_dragonfly_elf',
    source: "Quick-Start Guide (OSE)",
    name: 'Dragonfly',
    classLabel: 'Elfo',
    charClass: 'elfo',
    race: 'elfo',
    level: 1,
    portraitUrl: '/assets/pregens/dragonfly.png',
    fullPortraitUrl: '/assets/pregens/full/dragonfly_full.png',
    tagline: 'Maga/guerrera elfa armada con espada, arco y conjuro',
    background:
      'Procedes del Bosque de Gong, donde ibas a entrar en la orden de las espadas-conjuro hasta que fuiste desterrada por estudiar magia prohibida. Exploras ruinas antiguas para hallar saber arcano perdido.',
    stats: {
      hp: 4,
      acAsc: 14,
      acDesc: 5,
      mvCombat: 20,
      mvDungeon: 60,
      xpNext: 4000,
      primaryWeapons: 'Espada (1d8), Arco largo (1d6, 20 flechas)',
      spells: 'Encantar persona (1/día)',
      abilities: { fue: 13, int: 12, sab: 10, des: 8, con: 8, car: 14 },
      saves: { d: 12, w: 13, p: 13, b: 15, s: 15 },
      skills: 'Forzar 3-en-6 · Trampas 1-en-6 · Secretas 2-en-6 · Escuchar 2-en-6 · Infravisión 60’',
      languages: 'Común, Élfico, Gnoll, Hobgoblin, Orco',
      gearSummary: 'Cota de malla, Escudo, Espada, Arco largo, 20 flechas, Libro de conjuros, 3 antorchas, 8 mo.',
    },
    buildCharacter: (edition) => ({
      id: 'pc_pregen_dragonfly',
      pregenId: 'qs_dragonfly_elf',
      name: 'Dragonfly',
      playerName: '',
      charClass: 'elfo',
      race: 'elfo',
      edition,
      alignment: 'Neutral',
      level: 1,
      xp: 0,
      title: 'Médium / Veterana',
      abilities: { fue: 13, int: 12, sab: 10, des: 8, con: 8, car: 14 },
      hp: 4,
      maxHp: 4,
      hpHistory: { 1: 4 },
      acSystem: 'asc',
      encumbranceMode: 'basic',
      selectedArmorName: 'Cota de Malla',
      useShield: true,
      selectedMeleeName: 'Espada (1d8)',
      selectedMissileName: 'Arco largo (1d6)',
      coins: { mp: 0, mo: 8, me: 0, ml: 0, mc: 0 },
      equipment: makeEq('dragonfly', [
        { name: 'Cota de Malla', weight: 400, notes: 'CA 14 · Blanco plateado' },
        { name: 'Escudo', weight: 100, notes: '+1 CA · Forma de hoja' },
        { name: 'Espada (1d8)', weight: 60, notes: 'Reluciente' },
        { name: 'Arco largo (1d6)', weight: 30, notes: 'Alcance 210’ · 2 manos' },
        { name: 'Carcaj (con 20 flechas)', weight: 0, notes: 'Incluido con el arco' },
        { name: 'Mochila', weight: 20, notes: 'Hojas tejidas' },
        { name: 'Libro de conjuros', weight: 10, notes: 'Tapa con cristales incrustados' },
        { name: 'Antorchas (x3)', weight: 30, notes: '1 hora cada una' },
        { name: 'Yesca y pedernal', weight: 5 },
      ]),
      spells: [makeSpell('sp_qs_charm_dragonfly', 'Encantar persona', 1, 'arcane')],
      activeEffects: [],
      languages: 'Común, Élfico, Gnoll, Hobgoblin, Orco',
      notes:
        'RASGOS (Quick-Start p. 14):\n• Armaduras: Todas más escudos. Armas: Todas.\n• Conjuro memorizado: Encantar persona (1/día).\n• Infravisión: 60’.\n• Inmunidad a la parálisis de necrófagos.\n• Objetos mágicos arcanos: puede usar varitas.\n• Forzar puertas: 3-en-6 · Puertas secretas: 2-en-6 · Escuchar: 2-en-6.',
      retainerNotes: '',
      wizardCompleted: true,
      torchActive: false,
      torchTurns: 6,
      lanternActive: false,
      lanternTurns: 0,
      fatigue: 0,
      thrownUsed: {},
      initialHpRolled: true,
      initialGoldRolled: true,
      languagesFixed: true,
      statsLocked: true,
      portraitUrl: '/assets/pregens/dragonfly.png',
      background:
        'Procedes del Bosque de Gong, donde ibas a ingresar en la orden de las espadas-conjuro hasta que fuiste desterrada por estudiar magia prohibida. Ahora vives como vagabunda explorando ruinas antiguas para recuperar saber arcano perdido. Adoras las aves, decoras tu capa con plumas y sueñas con domar un pájaro mágico.',
    }),
  },
  {
    id: 'qs_korag_fighter',
    source: "Quick-Start Guide (OSE)",
    name: 'Korag',
    classLabel: 'Guerrero',
    charClass: 'guerrero',
    race: 'humano',
    level: 1,
    portraitUrl: '/assets/pregens/korag.png',
    fullPortraitUrl: '/assets/pregens/full/korag_full.png',
    tagline: 'Guerrero humano con poderosa espada a dos manos',
    background:
      'Guerrero de una aldea aislada al norte de Grame arrasada por una horda de orcos mientras cazabas. Sigues buscando rumores sobre los orcos domadores de lobos y sueñas con capitanear tu propia compañía.',
    stats: {
      hp: 6,
      acAsc: 16,
      acDesc: 3,
      mvCombat: 20,
      mvDungeon: 60,
      xpNext: 2000,
      primaryWeapons: 'Espada a dos manos (1d10), Arco corto (1d6, 20 flechas)',
      abilities: { fue: 14, int: 11, sab: 12, des: 11, con: 9, car: 9 },
      saves: { d: 12, w: 13, p: 14, b: 15, s: 16 },
      skills: 'Forzar 3-en-6 · Trampas 1-en-6 · Secretas 1-en-6 · Escuchar 1-en-6',
      languages: 'Común',
      gearSummary: 'Cota de placas, Espada a dos manos, Arco corto, 20 flechas, Raciones (7 días), 8 antorchas, 10 mo.',
    },
    buildCharacter: (edition) => ({
      id: 'pc_pregen_korag',
      pregenId: 'qs_korag_fighter',
      name: 'Korag',
      playerName: '',
      charClass: 'guerrero',
      race: 'humano',
      edition,
      alignment: 'Neutral',
      level: 1,
      xp: 0,
      title: 'Veterano',
      abilities: { fue: 14, int: 11, sab: 12, des: 11, con: 9, car: 9 },
      hp: 6,
      maxHp: 6,
      hpHistory: { 1: 6 },
      acSystem: 'asc',
      encumbranceMode: 'basic',
      selectedArmorName: 'Cota de Placas',
      useShield: false,
      selectedMeleeName: 'Espada a dos manos (1d10)',
      selectedMissileName: 'Arco corto (1d6)',
      coins: { mp: 0, mo: 10, me: 0, ml: 0, mc: 0 },
      equipment: makeEq('korag', [
        { name: 'Cota de Placas', weight: 500, notes: 'CA 16 · Abollada' },
        { name: 'Espada a dos manos (1d10)', weight: 150, notes: 'Con muescas por cada baja · Lenta' },
        { name: 'Arco corto (1d6)', weight: 30, notes: 'Alcance 150’ · 2 manos' },
        { name: 'Carcaj (con 20 flechas)', weight: 0, notes: 'Incluido con el arco' },
        { name: 'Mochila', weight: 20, notes: 'Hule impermeable' },
        { name: 'Raciones (7 días)', weight: 200, notes: 'Cecina, frutos secos y tuétano' },
        { name: 'Odre de agua', weight: 10, notes: 'Agua de lluvia' },
        { name: 'Antorchas (x8)', weight: 80, notes: '1 hora cada una' },
        { name: 'Yesca y pedernal', weight: 5 },
      ]),
      spells: [],
      activeEffects: [],
      languages: 'Común',
      notes:
        'RASGOS (Quick-Start p. 16):\n• Armaduras: Todas más escudos.\n• Armas: Todas.\n• Forzar puertas atascadas: 3-en-6.\n• Nota: La espada a dos manos es lenta y requiere 2 manos (sin escudo).',
      retainerNotes: '',
      wizardCompleted: true,
      torchActive: false,
      torchTurns: 6,
      lanternActive: false,
      lanternTurns: 0,
      fatigue: 0,
      thrownUsed: {},
      initialHpRolled: true,
      initialGoldRolled: true,
      languagesFixed: true,
      statsLocked: true,
      portraitUrl: '/assets/pregens/korag.png',
      background:
        'Eres un guerrero de una aldea aislada al norte de Grame. Tu asentamiento fue arrasado por una horda de orcos mientras estabas de caza, y desde entonces sigues su rastro. Aunque se perdió en las Llanuras de Gnaron, buscas rumores sobre los orcos domadores de lobos y sueñas con capitanear tu propia compañía mercenaria.',
    }),
  },
  {
    id: 'qs_erskine_halfling',
    source: "Quick-Start Guide (OSE)",
    name: 'Erskine',
    classLabel: 'Mediano',
    charClass: 'mediano',
    race: 'mediano',
    level: 1,
    portraitUrl: '/assets/pregens/erskine.png',
    fullPortraitUrl: '/assets/pregens/full/erskine_full.png',
    tagline: 'Aventurero mediano hábil escondiéndose y lanzando dagas',
    background:
      'Un mediano de las Llanuras de Gnaron con ansias de viajar. Tras años actuando y haciendo malabares en las calles de Sracka, buscas aventuras lucrativas que te acerquen a la alta sociedad.',
    stats: {
      hp: 5,
      acAsc: 15,
      acDesc: 4,
      mvCombat: 20,
      mvDungeon: 60,
      xpNext: 2000,
      primaryWeapons: 'Espada corta (1d6), 3 dagas (1d4)',
      abilities: { fue: 10, int: 11, sab: 8, des: 10, con: 15, car: 13 },
      saves: { d: 8, w: 9, p: 10, b: 13, s: 12 },
      skills: 'Forzar 2-en-6 · Trampas 1-en-6 · Secretas 1-en-6 · Escuchar 2-en-6 · Esconderse 90%/33%',
      languages: 'Común, Mediano',
      gearSummary: 'Cota de malla, Escudo, Espada corta, 3 dagas, 3 antorchas, Raciones (7 días), 12 mo.',
    },
    buildCharacter: (edition) => ({
      id: 'pc_pregen_erskine',
      pregenId: 'qs_erskine_halfling',
      name: 'Erskine',
      playerName: '',
      charClass: 'mediano',
      race: 'mediano',
      edition,
      alignment: 'Neutral',
      level: 1,
      xp: 0,
      title: 'Veterano mediano',
      abilities: { fue: 10, int: 11, sab: 8, des: 10, con: 15, car: 13 },
      hp: 5,
      maxHp: 5,
      hpHistory: { 1: 5 },
      acSystem: 'asc',
      encumbranceMode: 'basic',
      selectedArmorName: 'Cota de Malla',
      useShield: true,
      selectedMeleeName: 'Espada corta (1d6)',
      selectedMissileName: 'Daga (1d4) (Arroj.)',
      coins: { mp: 0, mo: 12, me: 0, ml: 0, mc: 0 },
      equipment: makeEq('erskine', [
        { name: 'Cota de Malla', weight: 400, notes: 'CA 14 · Oculta bajo ropa remendada' },
        { name: 'Escudo', weight: 100, notes: '+1 CA · Pintado como diana' },
        { name: 'Espada corta (1d6)', weight: 30, notes: 'Fina, de tragasables' },
        { name: 'Daga (1d4) (x3)', weight: 30, qty: 3, notes: 'Para malabares · Arrojadiza 30’' },
        { name: 'Mochila', weight: 20, notes: 'Remendada' },
        { name: 'Antorchas (x3)', weight: 30, notes: 'También para malabares' },
        { name: 'Yesca y pedernal', weight: 5 },
        { name: 'Raciones (7 días)', weight: 200, notes: 'Pasteles de miel, queso y bayas secas' },
      ]),
      spells: [],
      activeEffects: [],
      languages: 'Común, Mediano',
      notes:
        'RASGOS (Quick-Start p. 18):\n• Armaduras: Todas más escudos.\n• Armas: Garrote, daga, hacha de mano, maza, arco corto, espada corta, honda, lanza, bastón, martillo de guerra.\n• Bonificación defensiva: +2 CA contra enemigos mayores que un humano.\n• Ataques a distancia: +1 al ataque.\n• Esconderse: 90% en bosque/maleza, 33% inmóvil en sombras de mazmorra.',
      retainerNotes: '',
      wizardCompleted: true,
      torchActive: false,
      torchTurns: 6,
      lanternActive: false,
      lanternTurns: 0,
      fatigue: 0,
      thrownUsed: {},
      initialHpRolled: true,
      initialGoldRolled: true,
      languagesFixed: true,
      statsLocked: true,
      portraitUrl: '/assets/pregens/erskine.png',
      background:
        'Eres un mediano de las Llanuras de Gnaron con un raro afán por viajar. Dejaste tu hogar muy joven para unirte a una compañía ambulante de artistas. Tras años de malabares y actuaciones por las calles de Sracka, buscas aventuras lucrativas que te permitan entrar en la alta sociedad.',
    }),
  },
  {
    id: 'qs_janari_magic_user',
    source: "Quick-Start Guide (OSE)",
    name: 'Janari',
    classLabel: 'Mago',
    charClass: 'mago',
    race: 'humano',
    level: 1,
    portraitUrl: '/assets/pregens/janari.png',
    fullPortraitUrl: '/assets/pregens/full/janari_full.png',
    tagline: 'Hechicera humana con el conjuro Dormir y siete dagas ocultas',
    background:
      'Huérfana del barrio mercantil de Sracka instruida por boticarios y adivinos callejeros. Viajas buscando tomos de poder antiguo y sombreros mágicos prodigiosos.',
    stats: {
      hp: 3,
      acAsc: 10,
      acDesc: 9,
      mvCombat: 40,
      mvDungeon: 120,
      xpNext: 2500,
      primaryWeapons: '7 dagas (1d4, arrojadizas)',
      spells: 'Dormir (1/día)',
      abilities: { fue: 7, int: 13, sab: 11, des: 12, con: 12, car: 12 },
      saves: { d: 13, w: 14, p: 13, b: 16, s: 15 },
      skills: 'Forzar 1-en-6 · Trampas 1-en-6 · Secretas 1-en-6 · Escuchar 1-en-6',
      languages: 'Común, Orco',
      gearSummary: '7 dagas, Libro de conjuros, Linterna, 2 frascos de aceite, Cuerda 50’, Pértiga 10’, 6 mo.',
    },
    buildCharacter: (edition) => ({
      id: 'pc_pregen_janari',
      pregenId: 'qs_janari_magic_user',
      name: 'Janari',
      playerName: '',
      charClass: 'mago',
      race: 'humano',
      edition,
      alignment: 'Neutral',
      level: 1,
      xp: 0,
      title: 'Médium',
      abilities: { fue: 7, int: 13, sab: 11, des: 12, con: 12, car: 12 },
      hp: 3,
      maxHp: 3,
      hpHistory: { 1: 3 },
      acSystem: 'asc',
      encumbranceMode: 'basic',
      selectedArmorName: 'none',
      useShield: false,
      selectedMeleeName: 'Daga (1d4)',
      selectedMissileName: 'Daga (1d4) (Arroj.)',
      coins: { mp: 0, mo: 6, me: 0, ml: 0, mc: 0 },
      equipment: makeEq('janari', [
        { name: 'Daga (1d4) (x7)', weight: 70, qty: 7, notes: 'Ocultas en los pliegues de la capa · Arrojadiza 30’' },
        { name: 'Mochila', weight: 20, notes: 'Bajo la túnica' },
        { name: 'Libro de conjuros', weight: 10, notes: 'Encuadernado en cuero con un ojo bordado' },
        { name: 'Linterna', weight: 30, notes: 'Cristal púrpura misterioso' },
        { name: 'Aceite (1 frasco) (x2)', weight: 20, qty: 2, notes: '4 horas por frasco' },
        { name: 'Yesca y pedernal', weight: 5 },
        { name: 'Cuerda (50’)', weight: 50, notes: 'Pelo de unicornio trenzado (falso)' },
        { name: 'Odre de agua', weight: 10, notes: 'Sidra dulce de Sracka' },
        { name: 'Pértiga de madera (10’)', weight: 50 },
      ]),
      spells: [makeSpell('sp_qs_sleep_janari', 'Dormir', 1, 'arcane')],
      activeEffects: [],
      languages: 'Común, Orco',
      notes:
        'RASGOS (Quick-Start p. 20):\n• Armaduras: Ninguna. Armas: Daga.\n• Conjuro memorizado: Dormir (1/día · 2d8 DG hasta 240’).\n• Objetos mágicos arcanos: puede usar varitas.',
      retainerNotes: '',
      wizardCompleted: true,
      torchActive: false,
      torchTurns: 0,
      lanternActive: false,
      lanternTurns: 0,
      fatigue: 0,
      thrownUsed: {},
      initialHpRolled: true,
      initialGoldRolled: true,
      languagesFixed: true,
      statsLocked: true,
      portraitUrl: '/assets/pregens/janari.png',
      background:
        'Huérfana del barrio mercantil de Sracka, fuiste instruida en las artes místicas por vendedores callejeros de pociones, amuletos y augurios. Tras aprender todo lo que ofrecían las calles, partiste por el mundo en busca de tomos de poder antiguo y sombreros mágicos prodigiosos.',
    }),
  },
  {
    id: 'qs_zorra_thief',
    source: "Quick-Start Guide (OSE)",
    name: 'Zorra',
    classLabel: 'Ladrón',
    charClass: 'ladron',
    race: 'humano',
    level: 1,
    portraitUrl: '/assets/pregens/zorra.png',
    fullPortraitUrl: '/assets/pregens/full/zorra_full.png',
    tagline: 'Ladrona acróbata de Micmar especialista en sigilo y puñalada',
    background:
      'Huyendo de Micmar tras intentar robar una reliquia invaluable a una familia mercantil, te uniste a un grupo de aventureros para mantenerte oculta y amasar fortuna para tu futura mansión.',
    stats: {
      hp: 4,
      acAsc: 13,
      acDesc: 6,
      mvCombat: 30,
      mvDungeon: 90,
      xpNext: 1200,
      primaryWeapons: 'Espada corta (1d6), Arco corto (1d6), 3 dagas',
      abilities: { fue: 12, int: 10, sab: 9, des: 13, con: 12, car: 9 },
      saves: { d: 13, w: 14, p: 13, b: 16, s: 15 },
      skills: 'Escalar 87% · Trampas 10% · Esconderse 10% · Sigilo 20% · Cerraduras 15% · Hurtar 20%',
      languages: 'Común',
      gearSummary: 'Armadura de cuero, Espada corta, Arco corto, 20 flechas, 3 dagas, Herramientas de ladrón, Cuerda 50’ y garfio, 12 mo.',
    },
    buildCharacter: (edition) => ({
      id: 'pc_pregen_zorra',
      pregenId: 'qs_zorra_thief',
      name: 'Zorra',
      playerName: '',
      charClass: 'ladron',
      race: 'humano',
      edition,
      alignment: 'Neutral',
      level: 1,
      xp: 0,
      title: 'Aprendiz',
      abilities: { fue: 12, int: 10, sab: 9, des: 13, con: 12, car: 9 },
      hp: 4,
      maxHp: 4,
      hpHistory: { 1: 4 },
      acSystem: 'asc',
      encumbranceMode: 'basic',
      selectedArmorName: 'Armadura de Cuero',
      useShield: false,
      selectedMeleeName: 'Espada corta (1d6)',
      selectedMissileName: 'Arco corto (1d6)',
      coins: { mp: 0, mo: 12, me: 0, ml: 0, mc: 0 },
      equipment: makeEq('zorra', [
        { name: 'Armadura de Cuero', weight: 200, notes: 'CA 12 · Gastada' },
        { name: 'Espada corta (1d6)', weight: 30, notes: 'Curva' },
        { name: 'Daga (1d4) (x3)', weight: 30, qty: 3, notes: 'Una en la bota · Arrojadiza 30’' },
        { name: 'Arco corto (1d6)', weight: 30, notes: 'Alcance 150’ · 2 manos' },
        { name: 'Carcaj (con 20 flechas)', weight: 0, notes: 'Incluido con el arco' },
        { name: 'Mochila', weight: 20, notes: 'Cuero negro' },
        { name: 'Cuerda (50’)', weight: 50, notes: 'Con garfio' },
        { name: 'Palanca', weight: 20, notes: 'Grabada con calavera y tibias' },
        { name: 'Linterna', weight: 30, notes: 'Negro azabache' },
        { name: 'Aceite (1 frasco) (x2)', weight: 20, qty: 2, notes: '4 horas por frasco' },
        { name: 'Yesca y pedernal', weight: 5 },
        { name: 'Herramientas de ladrón', weight: 10, notes: 'Envueltas en piel de serpiente' },
      ]),
      spells: [],
      activeEffects: [],
      languages: 'Común',
      notes:
        'RASGOS (Quick-Start p. 22):\n• Armaduras: Solo cuero, sin escudo. Armas: Todas.\n• Puñalada por la espalda: +4 al ataque y daño doble.\n• Habilidades: Escalar 87%, Trampas 10%, Esconderse 10%, Sigilo 20%, Abrir cerraduras 15%, Hurtar 20%.\n• Escuchar ruidos: 2-en-6.',
      retainerNotes: '',
      wizardCompleted: true,
      torchActive: false,
      torchTurns: 0,
      lanternActive: false,
      lanternTurns: 0,
      fatigue: 0,
      thrownUsed: {},
      initialHpRolled: true,
      initialGoldRolled: true,
      languagesFixed: true,
      statsLocked: true,
      portraitUrl: '/assets/pregens/zorra.png',
      background:
        'Nacida en la ciudad mercantil de Micmar, tuviste que huir tras ser descubierta intentando robar una reliquia invaluable a una poderosa familia de comerciantes. Te uniste a un grupo de aventureros para pasar inadvertida y reunir la fortuna suficiente para retirarte en una cómoda mansión.',
    }),
  },
];

export function getPregenGroups(edition: RuleEdition = '2026'): { source: string; items: PregenCharacterEntry[] }[] {
  if (edition !== '2026') return [];
  const map = new Map<string, PregenCharacterEntry[]>();
  for (const p of PREGEN_CHARACTERS) {
    if (!map.has(p.source)) map.set(p.source, []);
    map.get(p.source)!.push(p);
  }
  return Array.from(map.entries()).map(([source, items]) => ({ source, items }));
}

const PREGEN_CHAR_ID_MAP: Record<string, string> = {
  pc_pregen_varus: 'qs_varus_cleric',
  pc_pregen_besmar: 'qs_besmar_dwarf',
  pc_pregen_dragonfly: 'qs_dragonfly_elf',
  pc_pregen_korag: 'qs_korag_fighter',
  pc_pregen_erskine: 'qs_erskine_halfling',
  pc_pregen_janari: 'qs_janari_magic_user',
  pc_pregen_zorra: 'qs_zorra_thief',
};

export function getPregenIdFromCharacter(char?: { id?: string; pregenId?: string } | null): string | null {
  if (!char) return null;
  if (char.pregenId && PREGEN_CHARACTERS.some((p) => p.id === char.pregenId)) {
    return char.pregenId;
  }
  if (char.id && PREGEN_CHAR_ID_MAP[char.id]) {
    return PREGEN_CHAR_ID_MAP[char.id];
  }
  return null;
}

export function hydratePregenCharacter(char: CharacterState): CharacterState {
  const pid = getPregenIdFromCharacter(char);
  if (!pid) return char;
  const entry = PREGEN_CHARACTERS.find((p) => p.id === pid);
  if (!entry) return char;

  const isLegacySave = !char.pregenId;
  const canonical = entry.buildCharacter(char.edition || '2026');

  let equipment = (char.equipment || []).map((item) => ({
    ...item,
    equipped: item.equipped !== false,
  }));

  // Upgrade legacy "Flechas (x20)" row into "Carcaj (con 20 flechas)" if no quiver exists
  if (isLegacySave && !equipment.some((e) => /carcaj/i.test(e.name))) {
    equipment = equipment.map((e) => {
      const m = e.name.match(/^flechas?\s*\(x(\d+)\)$/i);
      if (m) {
        return {
          ...e,
          name: `Carcaj (con ${m[1]} flechas)`,
          notes: e.notes || 'Incluido con el arco',
        };
      }
      return e;
    });
  }

  let selectedArmorName = char.selectedArmorName;
  if (isLegacySave && (!selectedArmorName || selectedArmorName === 'none') && canonical.selectedArmorName !== 'none') {
    const hasArmor = equipment.some((e) => e.name.toLowerCase().includes(canonical.selectedArmorName.toLowerCase()));
    if (hasArmor) selectedArmorName = canonical.selectedArmorName;
  }

  let useShield = char.useShield;
  if (isLegacySave && !useShield && canonical.useShield) {
    const hasShield = equipment.some((e) => /escudo|rodela|broquel/i.test(e.name));
    if (hasShield) useShield = true;
  }

  const selectedMeleeName =
    isLegacySave && (!char.selectedMeleeName || char.selectedMeleeName === 'Desarmado (1d2)')
      ? canonical.selectedMeleeName
      : char.selectedMeleeName || canonical.selectedMeleeName;

  const selectedMissileName =
    isLegacySave && !char.selectedMissileName
      ? canonical.selectedMissileName
      : char.selectedMissileName !== undefined
        ? char.selectedMissileName
        : canonical.selectedMissileName;

  const spells =
    isLegacySave && (!char.spells || char.spells.length === 0) && canonical.spells.length > 0
      ? canonical.spells
      : char.spells;

  const sanLights = sanitizeLightState({
    equipment,
    torchActive: char.torchActive,
    torchTurns: char.torchTurns,
    lanternActive: char.lanternActive,
    lanternTurns: char.lanternTurns,
  });

  return {
    ...char,
    pregenId: pid,
    equipment,
    selectedArmorName: selectedArmorName || canonical.selectedArmorName,
    useShield,
    selectedMeleeName,
    selectedMissileName,
    spells,
    torchActive: sanLights.torchActive,
    torchTurns: sanLights.torchTurns,
    lanternActive: sanLights.lanternActive,
    lanternTurns: sanLights.lanternTurns,
  };
}

