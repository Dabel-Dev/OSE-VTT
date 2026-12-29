import type {
  AllyRoleKind,
  BestiaryMonster,
  CharacterClassId,
  CharacterState,
  Combatant,
  ConnectedPlayer,
  MonsterAttackOption,
  RuleEdition,
} from '../types/ose';
import { OSE_2026_CLASSES } from './ose2026';
import {
  CLASS_INFO,
  OSE,
  calculateCharacterAC,
  calculateCharacterEncumbrance,
  detectCharacterWeapons,
  getEffectiveAbilities,
  parseMonsterAcAsc,
  parseMonsterAttacks,
  parseMonsterGac0Bonus,
  parseMonsterSave,
  parseMonsterSpeed,
  stripAccents,
} from './oseRules';
import { PREGEN_CHARACTERS, getPregenIdFromCharacter, type PregenCharacterEntry } from './pregents';
import type { ParsedModule } from './quickstartAdventure';
import { resolveMonsterPortraitUrl } from '../utils/tokenPortraits';

export interface MercenaryPreset {
  id: string;
  label: string;
  acAsc: number;
  hpFormula: string;
  defaultHp: number;
  ba: number;
  attackText: string;
  speedFeet: number;
  morale: number;
  wageDesc: string;
  saves: { m: number; v: number; p: number; a: number; h: number };
  summary: string;
}

export const MERCENARY_PRESETS: MercenaryPreset[] = [
  {
    id: 'infanteria_ligera',
    label: 'Infantería ligera',
    acAsc: 13, // Cuero (12) + escudo (+1)
    hpFormula: '1d8',
    defaultHp: 5,
    ba: 0,
    attackText: 'Espada corta o lanza (1d6)',
    speedFeet: 40,
    morale: 8,
    wageDesc: '2 mo/mes',
    saves: { m: 12, v: 13, p: 14, a: 15, h: 16 },
    summary: 'Armadura de cuero y escudo, espada o lanza.',
  },
  {
    id: 'infanteria_pesada',
    label: 'Infantería pesada',
    acAsc: 15, // Cota de malla (14) + escudo (+1)
    hpFormula: '1d8',
    defaultHp: 5,
    ba: 0,
    attackText: 'Espada (1d8)',
    speedFeet: 30,
    morale: 8,
    wageDesc: '3 mo/mes',
    saves: { m: 12, v: 13, p: 14, a: 15, h: 16 },
    summary: 'Cota de malla y escudo, espada larga.',
  },
  {
    id: 'arquero',
    label: 'Arquero',
    acAsc: 12, // Cuero
    hpFormula: '1d8',
    defaultHp: 4,
    ba: 0,
    attackText: 'Arco corto (1d6), Espada corta (1d6)',
    speedFeet: 40,
    morale: 8,
    wageDesc: '5 mo/mes',
    saves: { m: 12, v: 13, p: 14, a: 15, h: 16 },
    summary: 'Armadura de cuero, arco corto (50/100/150’).',
  },
  {
    id: 'ballestero',
    label: 'Ballestero',
    acAsc: 14, // Cota de malla
    hpFormula: '1d8',
    defaultHp: 4,
    ba: 0,
    attackText: 'Ballesta (1d6), Espada corta (1d6)',
    speedFeet: 30,
    morale: 8,
    wageDesc: '4 mo/mes',
    saves: { m: 12, v: 13, p: 14, a: 15, h: 16 },
    summary: 'Cota de malla, ballesta pesada/estándar (80/160/240’).',
  },
  {
    id: 'arquero_largo',
    label: 'Arquero largo',
    acAsc: 14, // Cota de malla
    hpFormula: '1d8',
    defaultHp: 5,
    ba: 0,
    attackText: 'Arco largo (1d6), Espada (1d8)',
    speedFeet: 30,
    morale: 8,
    wageDesc: '10 mo/mes',
    saves: { m: 12, v: 13, p: 14, a: 15, h: 16 },
    summary: 'Tropa de élite con cota de malla y arco largo (70/140/210’).',
  },
  {
    id: 'jinete_ligero',
    label: 'Jinete ligero',
    acAsc: 12, // Cuero
    hpFormula: '1d8',
    defaultHp: 5,
    ba: 0,
    attackText: 'Lanza (1d6), Arco corto (1d6)',
    speedFeet: 80,
    morale: 8,
    wageDesc: '10 mo/mes',
    saves: { m: 12, v: 13, p: 14, a: 15, h: 16 },
    summary: 'Caballería ligera con cuero, lanza y arco corto.',
  },
  {
    id: 'jinete_medio',
    label: 'Jinete medio',
    acAsc: 14, // Cota de malla
    hpFormula: '1d8',
    defaultHp: 5,
    ba: 0,
    attackText: 'Lanza de caballería (1d6)',
    speedFeet: 60,
    morale: 8,
    wageDesc: '15 mo/mes',
    saves: { m: 12, v: 13, p: 14, a: 15, h: 16 },
    summary: 'Caballería media en cota de malla con lanza de caballería.',
  },
  {
    id: 'jinete_pesado',
    label: 'Jinete pesado',
    acAsc: 16, // Placas
    hpFormula: '1d8',
    defaultHp: 6,
    ba: 0,
    attackText: 'Lanza de caballería (1d6), Espada (1d8)',
    speedFeet: 60,
    morale: 8,
    wageDesc: '20 mo/mes',
    saves: { m: 12, v: 13, p: 14, a: 15, h: 16 },
    summary: 'Caballería pesada en placas, lanza de caballería y espada.',
  },
  {
    id: 'peon_portador',
    label: 'Portador / Peón',
    acAsc: 10,
    hpFormula: '1d4',
    defaultHp: 2,
    ba: 0,
    attackText: 'Garrote (1d4)',
    speedFeet: 40,
    morale: 6,
    wageDesc: '1 mo/mes',
    saves: { m: 14, v: 15, p: 16, a: 17, h: 18 },
    summary: 'Auxiliar no combatiente (portador de antorchas, equipo o bestias).',
  },
];

export interface RetainerPresetOption {
  id: CharacterClassId | 'humano_normal';
  label: string;
  hd: number;
  defaultAcAsc: number;
  defaultAttack: string;
  defaultSpeedFt: number;
  canCast: 'none' | 'arcane' | 'divine' | 'druid' | 'illusionist' | 'ranger';
}

export function getRetainerClassOptions(edition: RuleEdition = 'basic'): RetainerPresetOption[] {
  const base: RetainerPresetOption[] = [
    {
      id: 'humano_normal',
      label: 'Humano normal (Nv. 0)',
      hd: 4,
      defaultAcAsc: 10,
      defaultAttack: 'Daga o garrote (1d4)',
      defaultSpeedFt: 40,
      canCast: 'none',
    },
  ];

  const basicIds: CharacterClassId[] = ['guerrero', 'clerigo', 'mago', 'ladron', 'enano', 'elfo', 'mediano'];
  const ids: CharacterClassId[] =
    edition === '2026' ? (Object.keys(OSE_2026_CLASSES) as CharacterClassId[]) : basicIds;

  for (const cid of ids) {
    const meta = edition === '2026' ? OSE_2026_CLASSES[cid] : CLASS_INFO[cid];
    if (!meta) continue;
    let defaultAcAsc = 13;
    let defaultAttack = 'Espada corta (1d6)';
    let defaultSpeedFt = 40;
    if (cid === 'mago' || cid === 'ilusionista') {
      defaultAcAsc = 10;
      defaultAttack = 'Daga (1d4)';
    } else if (cid === 'ladron' || cid === 'acrobata' || cid === 'asesino') {
      defaultAcAsc = 12;
      defaultAttack = 'Espada corta (1d6), Daga (1d4)';
    } else if (cid === 'clerigo' || cid === 'druida') {
      defaultAcAsc = 15;
      defaultAttack = 'Maza (1d6)';
      defaultSpeedFt = 30;
    } else if (cid === 'guerrero' || cid === 'enano' || cid === 'caballero' || cid === 'paladin') {
      defaultAcAsc = 15;
      defaultAttack = 'Espada (1d8)';
      defaultSpeedFt = 30;
    } else if (cid === 'elfo') {
      defaultAcAsc = 14;
      defaultAttack = 'Espada (1d8), Arco corto (1d6)';
      defaultSpeedFt = 30;
    } else if (cid === 'mediano') {
      defaultAcAsc = 13;
      defaultAttack = 'Espada corta (1d6), Honda (1d4)';
    }
    base.push({
      id: cid,
      label: meta.label,
      hd: meta.hd,
      defaultAcAsc,
      defaultAttack,
      defaultSpeedFt,
      canCast: meta.canCast,
    });
  }
  return base;
}

export function getRetainerStatsForClassLevel(
  charClass: CharacterClassId | 'humano_normal',
  level: number,
  edition: RuleEdition = 'basic'
): {
  label: string;
  hd: number;
  hpFormula: string;
  avgHp: number;
  ba: number;
  saves: { m: number; v: number; p: number; a: number; h: number };
} {
  if (charClass === 'humano_normal' || level <= 0) {
    return {
      label: 'Humano normal',
      hd: 4,
      hpFormula: '1d4',
      avgHp: 2,
      ba: 0,
      saves: { m: 14, v: 15, p: 16, a: 17, h: 18 },
    };
  }
  const safeLvl = Math.max(1, Math.min(14, Math.floor(level || 1)));
  const hd = OSE.gHD(charClass, edition);
  const { b } = OSE.gCombat(charClass, safeLvl, edition);
  const [m, v, p, a, h] = OSE.gSave(charClass, safeLvl, edition);
  const label =
    (edition === '2026' ? OSE_2026_CLASSES[charClass]?.label : CLASS_INFO[charClass]?.label) || 'Guerrero';
  const hdCount = Math.min(9, safeLvl);
  const post9 = Math.max(0, safeLvl - 9);
  const postBonus = post9 * (hd <= 4 ? 1 : 2);
  const hpFormula = postBonus > 0 ? `${hdCount}d${hd}+${postBonus}` : `${hdCount}d${hd}`;
  const avgHp = Math.max(1, Math.round(hdCount * ((hd + 1) / 2)) + postBonus);
  return {
    label,
    hd,
    hpFormula,
    avgHp,
    ba: b,
    saves: { m, v, p, a, h },
  };
}

export function getPatronCharismaAndLevel(player: ConnectedPlayer | undefined | null): {
  car: number;
  maxRetainers: number;
  baseLoyalty: number;
  patronLevel: number;
} {
  const car = Math.max(3, Math.min(18, Number(player?.savedSnapshot?.abilities?.car) || 10));
  return {
    car,
    maxRetainers: OSE.gMaxRetainers(car),
    baseLoyalty: OSE.gRetainerLoyalty(car),
    patronLevel: Math.max(1, Number(player?.level) || 1),
  };
}

export function countPatronAllies(
  patronPeerId: string | null | undefined,
  patronName: string | undefined,
  combatants: Combatant[],
  excludeCombatantId?: string | null
): { retainersCount: number; mercenariesCount: number } {
  let retainersCount = 0;
  let mercenariesCount = 0;
  const normPatronName = stripAccents(patronName || '');

  for (const c of combatants) {
    if (!c.isNpcAlly) continue;
    if (c.isDead || c.hasFled) continue;
    if (excludeCombatantId && c.id === excludeCombatantId) continue;

    const meta = c.allyMeta;
    const matchesPeer = Boolean(patronPeerId && meta?.patronPeerId && meta.patronPeerId === patronPeerId);
    const matchesName = Boolean(normPatronName && meta?.patronName && stripAccents(meta.patronName) === normPatronName);
    if (!matchesPeer && !matchesName) continue;

    const kind: AllyRoleKind = meta?.kind || (c.isRetainer ? 'retainer' : 'mercenary');
    if (kind === 'retainer') retainersCount += 1;
    else mercenariesCount += 1;
  }

  return { retainersCount, mercenariesCount };
}

export function parseAllyAttackText(rawText: string, ba: number): MonsterAttackOption[] {
  const parts = String(rawText || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);

  if (parts.length === 0) {
    return [
      {
        name: 'Espada corta',
        dmg: '1d6',
        count: 1,
        isMelee: true,
        isMissile: false,
        bonus: ba,
      },
    ];
  }

  return parts.map((chunk) => {
    const diceMatch = chunk.match(/\(([^)]+)\)/);
    const dmg = diceMatch ? diceMatch[1].trim() : '1d6';
    const name = chunk.replace(/\([^)]*\)/g, '').trim() || 'Ataque';
    const norm = stripAccents(name);
    const isMissile =
      /\b(arco|ballesta|honda|jabalina|dardo|cerbatana|arrojadiza)\b/.test(norm);
    return {
      name,
      dmg,
      count: 1,
      isMelee: !isMissile,
      isMissile,
      bonus: ba,
    };
  });
}

export function rollDiceString(formula: string): { total: number; detail: string } {
  const clean = String(formula || '1d6').trim().toLowerCase().replace(/\s+/g, '');
  const m = clean.match(/^(\d+)d(\d+)([+-]\d+)?$/);
  if (!m) {
    const flat = parseInt(clean, 10);
    return Number.isFinite(flat) ? { total: Math.max(1, flat), detail: String(flat) } : { total: 4, detail: '4' };
  }
  const count = Math.max(1, Math.min(20, parseInt(m[1], 10)));
  const faces = Math.max(2, Math.min(100, parseInt(m[2], 10)));
  const mod = m[3] ? parseInt(m[3], 10) : 0;
  const rolls: number[] = [];
  for (let i = 0; i < count; i++) {
    rolls.push(Math.floor(Math.random() * faces) + 1);
  }
  const sum = rolls.reduce((a, b) => a + b, 0) + mod;
  const detail = mod !== 0 ? `[${rolls.join('+')}]${mod >= 0 ? `+${mod}` : mod}` : `[${rolls.join('+')}]`;
  return { total: Math.max(1, sum), detail };
}

const RANDOM_NPC_NAMES_RETAINER = [
  'Bramwell',
  'Cedric',
  'Elara',
  'Garrick',
  'Hilde',
  'Jorik',
  'Kaelen',
  'Lyra',
  'Merek',
  'Nadia',
  'Orin',
  'Rowan',
  'Soren',
  'Talia',
  'Ulric',
  'Vesper',
];

const RANDOM_NPC_NAMES_MERCENARY = [
  'Aldo el Recio',
  'Balthasar',
  'Caspar',
  'Dario',
  'Fulk',
  'Gunnar',
  'Hugo',
  'Ivo',
  'Lothar',
  'Matteo',
  'Odo',
  'Roderick',
  'Siegfried',
  'Torvald',
  'Viggo',
  'Wulfric',
];

export function pickRandomNpcName(kind: AllyRoleKind, existingNames: string[] = []): string {
  const pool = kind === 'retainer' ? RANDOM_NPC_NAMES_RETAINER : RANDOM_NPC_NAMES_MERCENARY;
  const used = new Set(existingNames.map((n) => stripAccents(n)));
  const candidates = pool.filter((n) => !used.has(stripAccents(n)));
  const list = candidates.length > 0 ? candidates : pool;
  return list[Math.floor(Math.random() * list.length)];
}

// =========================================================================
// IMPORTADORES: PREGENERADOS DISPONIBLES, JSON, MÓDULO HTML Y BESTIARIO
// =========================================================================

export interface ImportedAllyCandidate {
  id: string;
  sourceLabel: string;
  kind: AllyRoleKind;
  name: string;
  archetypeId: string;
  charClass: CharacterClassId | 'humano_normal';
  level: number;
  hp: number;
  maxHp: number;
  acAsc: number;
  ba: number;
  attackText: string;
  speedFeet: number;
  morale: number;
  wageDesc: string;
  saves: { m: number; v: number; p: number; a: number; h: number };
  spells: string[];
  notes: string;
  portraitUrl?: string;
  sourcePregenId?: string;
}

function normalizePartyNameForPregenMatch(rawName: string | undefined | null): string {
  return stripAccents(String(rawName || '').replace(/\s*\(bot\)\s*/gi, ' ').trim());
}

export function getUsedPregenIds(players: ConnectedPlayer[], combatants: Combatant[]): Set<string> {
  const used = new Set<string>();
  const byNormName = new Map<string, string>();
  const byPortrait = new Map<string, string>();

  for (const entry of PREGEN_CHARACTERS) {
    byNormName.set(stripAccents(entry.name), entry.id);
    if (entry.portraitUrl) byPortrait.set(entry.portraitUrl, entry.id);
  }

  for (const p of players) {
    if (p.pregenId) used.add(p.pregenId);
    if (p.savedSnapshot) {
      const snapId = getPregenIdFromCharacter(p.savedSnapshot);
      if (snapId) used.add(snapId);
    }
    if (p.peerId?.startsWith('bot_')) {
      const maybeId = p.peerId.slice(4);
      if (PREGEN_CHARACTERS.some((e) => e.id === maybeId)) used.add(maybeId);
    }
    const norm = normalizePartyNameForPregenMatch(p.name);
    if (norm && byNormName.has(norm)) used.add(byNormName.get(norm)!);
    if (p.portraitUrl && byPortrait.has(p.portraitUrl)) used.add(byPortrait.get(p.portraitUrl)!);
  }

  for (const c of combatants) {
    if (c.isDead || c.hasFled) continue;
    if (!c.isPc && !c.isNpcAlly) continue;
    if (c.allyMeta?.sourcePregenId) used.add(c.allyMeta.sourcePregenId);
    if (c.peerId?.startsWith('bot_')) {
      const maybeId = c.peerId.slice(4);
      if (PREGEN_CHARACTERS.some((e) => e.id === maybeId)) used.add(maybeId);
    }
    const norm = normalizePartyNameForPregenMatch(c.name);
    if (norm && byNormName.has(norm)) used.add(byNormName.get(norm)!);
    if (c.portraitUrl && byPortrait.has(c.portraitUrl)) used.add(byPortrait.get(c.portraitUrl)!);
  }

  return used;
}

export function getAvailablePregensForAllies(
  players: ConnectedPlayer[],
  combatants: Combatant[]
): PregenCharacterEntry[] {
  const used = getUsedPregenIds(players, combatants);
  const unassigned = PREGEN_CHARACTERS.filter((entry) => !used.has(entry.id));
  const order = ['qs_erskine_halfling', 'qs_besmar_dwarf', 'qs_dragonfly_elf', 'qs_korag_fighter', 'qs_varus_cleric', 'qs_janari_magic_user', 'qs_zorra_thief'];
  return unassigned.sort((a, b) => {
    const ia = order.indexOf(a.id);
    const ib = order.indexOf(b.id);
    return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
  });
}

function characterStateToAllyCandidate(
  ch: CharacterState,
  kind: AllyRoleKind,
  edition: RuleEdition,
  sourceLabel: string,
  sourcePregenId?: string
): ImportedAllyCandidate {
  const effEdition: RuleEdition = ch.edition || edition || '2026';
  const ac = calculateCharacterAC(ch);
  const enc = calculateCharacterEncumbrance(
    ch.coins || { mp: 0, mo: 0, me: 0, ml: 0, mc: 0 },
    ch.equipment || [],
    ch.encumbranceMode || 'detailed',
    ch.selectedArmorName || 'none'
  );
  const eff = getEffectiveAbilities(ch);
  const cls: CharacterClassId = ch.charClass || 'guerrero';
  const lvl = Math.max(1, Number(ch.level) || 1);
  const cbt = OSE.gCombat(cls, lvl, effEdition);
  const sv = OSE.gSave(cls, lvl, effEdition, ch.race || 'humano', eff.con);
  const wInfo = detectCharacterWeapons(ch);

  const atkParts: string[] = [];
  const realMelee = wInfo.melee.filter((m) => !m.name.startsWith('Desarmado'));
  const meleeList = realMelee.length > 0 ? realMelee : wInfo.melee;
  for (const m of meleeList) {
    const clean = m.name.replace(/\([^)]*\)/g, '').trim();
    atkParts.push(`${clean} (${m.dmg})`);
  }
  for (const r of wInfo.missile) {
    const clean = r.name.replace(/\([^)]*\)/g, '').trim();
    const label = `${clean} (${r.dmg})`;
    if (!atkParts.includes(label)) atkParts.push(label);
  }

  const spells = (ch.spells || []).map((s) => s.displayName || s.dbName).filter(Boolean);
  const speedFeet = Math.max(10, enc.encounterFt || 30);
  const equipNames = (ch.equipment || [])
    .slice(0, 8)
    .map((e) => e.name)
    .join(', ');
  const notesParts: string[] = [];
  if (ch.race && ch.race !== 'humano') notesParts.push(`Raza: ${ch.race}`);
  if (ch.alignment) notesParts.push(`Al: ${ch.alignment}`);
  if (equipNames) notesParts.push(`Equipo: ${equipNames}`);

  return {
    id: `imp_pc_${ch.id || ch.name}_${Math.random().toString(36).slice(2, 6)}`,
    sourceLabel,
    kind,
    name: ch.name || 'Personaje',
    archetypeId: cls,
    charClass: cls,
    level: lvl,
    hp: Math.max(1, Number(ch.hp) || Number(ch.maxHp) || 5),
    maxHp: Math.max(1, Number(ch.maxHp) || Number(ch.hp) || 5),
    acAsc: ac.acAsc,
    ba: cbt.b,
    attackText: atkParts.join(', ') || 'Espada corta (1d6)',
    speedFeet,
    morale: kind === 'retainer' ? 7 : 8,
    wageDesc: kind === 'retainer' ? '1/2 parte PX + parte de tesoro' : '2 mo/mes',
    saves: { m: sv[0], v: sv[1], p: sv[2], a: sv[3], h: sv[4] },
    spells,
    notes: notesParts.join(' · '),
    portraitUrl: ch.portraitUrl,
    sourcePregenId: sourcePregenId || getPregenIdFromCharacter(ch) || undefined,
  };
}

export function pregenEntryToAllyCandidate(
  entry: PregenCharacterEntry,
  kind: AllyRoleKind,
  edition: RuleEdition
): ImportedAllyCandidate {
  const ch = entry.buildCharacter(edition);
  const candidate = characterStateToAllyCandidate(
    ch,
    kind,
    edition,
    `Pregenerado · ${entry.classLabel}`,
    entry.id
  );
  return {
    ...candidate,
    speedFeet: entry.stats.mvCombat || candidate.speedFeet,
    portraitUrl: entry.portraitUrl,
    notes: `${entry.classLabel} Nv.${entry.level} · ${entry.stats.gearSummary}`,
  };
}

function inferClassFromText(rawText: string, edition: RuleEdition): CharacterClassId | 'humano_normal' {
  const norm = stripAccents(rawText);
  if (/\bhumano normal\b|nv\.?\s*0\b/.test(norm)) return 'humano_normal';
  if (/\belfo\b|\belfa\b/.test(norm)) return 'elfo';
  if (/\benano\b|\benana\b/.test(norm)) return 'enano';
  if (/\bmediano\b|\bmediana\b|\bhalfling\b/.test(norm)) return 'mediano';
  if (/\bclerigo\b|\bclero\b|\bsacerdote\b|\bacolito\b/.test(norm)) return 'clerigo';
  if (/\bmago\b|\bhechicero\b|\barcanista\b|\bwizard\b/.test(norm)) return 'mago';
  if (/\bladron\b|\bpícaro\b|\bpicaro\b|\bthief\b/.test(norm)) return 'ladron';
  if (edition === '2026') {
    if (/\bdruida\b/.test(norm)) return 'druida';
    if (/\bilusionista\b/.test(norm)) return 'ilusionista';
    if (/\bpaladin\b/.test(norm)) return 'paladin';
    if (/\bexplorador\b|\branger\b/.test(norm)) return 'explorador';
    if (/\bbarbaro\b/.test(norm)) return 'barbaro';
    if (/\bbardo\b/.test(norm)) return 'bardo';
    if (/\bcaballero\b/.test(norm)) return 'caballero';
    if (/\basesino\b/.test(norm)) return 'asesino';
    if (/\bacrobata\b/.test(norm)) return 'acrobata';
  }
  return 'guerrero';
}

function inferMercenaryPresetId(rawText: string): string | null {
  const norm = stripAccents(rawText);
  if (/\barquero largo\b/.test(norm)) return 'arquero_largo';
  if (/\barquero\b/.test(norm)) return 'arquero';
  if (/\bballestero\b/.test(norm)) return 'ballestero';
  if (/\bjinete pesado\b/.test(norm)) return 'jinete_pesado';
  if (/\bjinete medio\b/.test(norm)) return 'jinete_medio';
  if (/\bjinete ligero\b|\bjinete\b/.test(norm)) return 'jinete_ligero';
  if (/\binfanteria pesada\b/.test(norm)) return 'infanteria_pesada';
  if (/\binfanteria ligera\b|\binfanteria\b|\bguardia\b|\bmilicia\b|\bpiquero\b/.test(norm)) return 'infanteria_ligera';
  if (/\bportador\b|\bpeon\b|\bmozo\b|\bantorcher/.test(norm)) return 'peon_portador';
  return null;
}

function extractSpellsFromText(text: string): string[] {
  const m = text.match(/(?:conjuros?|hechizos?|spells?)\s*:\s*([^\n.;]+)/i);
  if (!m) return [];
  return m[1]
    .split(',')
    .map((s) => s.trim())
    .filter((s) => s.length >= 2 && s.length <= 48);
}

export function bestiaryMonsterToAllyCandidate(
  monster: BestiaryMonster,
  fixedHp?: number,
  defaultKind: AllyRoleKind = 'retainer',
  sourceLabel = 'Módulo / Bestiario',
  edition: RuleEdition = 'basic'
): ImportedAllyCandidate {
  const combined = `${monster.nombre} ${(monster.notas || []).join(' ')}`;
  const norm = stripAccents(combined);
  const mercPreset = inferMercenaryPresetId(combined);
  const isMerc =
    defaultKind === 'mercenary' ||
    Boolean(mercPreset) ||
    /\b(mercenario|soldado|ballestero|arquero|infanteria|jinete|guardia|paga)\b/.test(norm);
  const kind: AllyRoleKind = isMerc && !/\b(seguidor|retainer)\b/.test(norm) ? 'mercenary' : defaultKind;
  const cls = inferClassFromText(combined, edition);
  const dgMatch = String(monster.dg || '1').match(/(\d+)/);
  const lvl = Math.max(1, Math.min(14, parseInt(dgMatch?.[1] || '1', 10) || 1));

  let hpVal = fixedHp && fixedHp > 0 ? fixedHp : 0;
  if (!hpVal) {
    const dgTrim = String(monster.dg || '1').trim();
    if (/^\d+$/.test(dgTrim)) {
      hpVal = Math.max(1, Math.round(parseInt(dgTrim, 10) * 4.5));
    } else if (/^\d+d\d+/.test(dgTrim)) {
      hpVal = rollDiceString(dgTrim).total;
    } else {
      hpVal = 5;
    }
  }

  const parsedAttacks = parseMonsterAttacks(monster.ataque);
  const attackText =
    parsedAttacks.length > 0
      ? parsedAttacks.map((a) => `${a.count > 1 ? `${a.count} x ` : ''}${a.name} (${a.dmg})`).join(', ')
      : monster.ataque || 'Espada corta (1d6)';

  const ba = parseMonsterGac0Bonus(monster.gac0);
  const acAsc = parseMonsterAcAsc(monster.ca);
  const speedFeet = parseMonsterSpeed(monster.mv) || 30;
  const morale = Math.max(2, Math.min(12, parseInt(String(monster.ml || '7'), 10) || 7));
  const spells = extractSpellsFromText((monster.notas || []).join('\n'));
  const wageMatch = combined.match(/(\d+\s*mo\s*\/\s*mes)/i);

  return {
    id: `imp_mon_${monster.nombre}_${Math.random().toString(36).slice(2, 6)}`,
    sourceLabel,
    kind,
    name: monster.nombre,
    archetypeId: kind === 'mercenary' ? mercPreset || 'infanteria_ligera' : cls,
    charClass: cls,
    level: cls === 'humano_normal' ? 0 : lvl,
    hp: hpVal,
    maxHp: hpVal,
    acAsc,
    ba,
    attackText,
    speedFeet,
    morale,
    wageDesc: wageMatch
      ? wageMatch[1]
      : kind === 'mercenary'
        ? MERCENARY_PRESETS.find((p) => p.id === mercPreset)?.wageDesc || '2 mo/mes'
        : '1/2 parte PX + parte de tesoro',
    saves: {
      m: parseMonsterSave(monster, 0),
      v: parseMonsterSave(monster, 1),
      p: parseMonsterSave(monster, 2),
      a: parseMonsterSave(monster, 3),
      h: parseMonsterSave(monster, 4),
    },
    spells,
    notes: (monster.notas || []).slice(0, 2).join(' · '),
    portraitUrl: resolveMonsterPortraitUrl(monster.nombre, monster.portraitUrl),
  };
}

function combatantToAllyCandidate(
  c: Combatant,
  defaultKind: AllyRoleKind,
  edition: RuleEdition,
  sourceLabel: string
): ImportedAllyCandidate {
  const meta = c.allyMeta;
  const kind: AllyRoleKind = meta?.kind || (c.isRetainer ? 'retainer' : defaultKind);
  const cls: CharacterClassId | 'humano_normal' =
    meta?.charClass || inferClassFromText(`${c.name} ${meta?.archetype || ''}`, edition);
  const atkStr =
    c.attacks && c.attacks.length > 0
      ? c.attacks.map((a) => `${a.count > 1 ? `${a.count} x ` : ''}${a.name} (${a.dmg})`).join(', ')
      : 'Espada corta (1d6)';
  const saves = meta?.saves || {
    m: parseMonsterSave(c.fullStats, 0),
    v: parseMonsterSave(c.fullStats, 1),
    p: parseMonsterSave(c.fullStats, 2),
    a: parseMonsterSave(c.fullStats, 3),
    h: parseMonsterSave(c.fullStats, 4),
  };

  return {
    id: `imp_cbt_${c.id || c.name}_${Math.random().toString(36).slice(2, 6)}`,
    sourceLabel,
    kind,
    name: c.name || 'Aliado',
    archetypeId: meta?.archetype || (kind === 'retainer' ? cls : 'infanteria_ligera'),
    charClass: cls,
    level: typeof meta?.level === 'number' ? meta.level : 1,
    hp: Math.max(0, Number(c.hp) || Number(c.maxHp) || 5),
    maxHp: Math.max(1, Number(c.maxHp) || Number(c.hp) || 5),
    acAsc: Number(c.ac) || 12,
    ba: Number(c.thac0Bonus) || 0,
    attackText: atkStr,
    speedFeet: Number(c.speedFeet) || 30,
    morale: Number(meta?.loyalty ?? c.morale) || (kind === 'retainer' ? 7 : 8),
    wageDesc: meta?.wageDesc || (kind === 'retainer' ? '1/2 parte PX + parte de tesoro' : '2 mo/mes'),
    saves,
    spells: Array.isArray(c.spells) ? [...c.spells] : [],
    notes: meta?.notes || '',
    portraitUrl: c.portraitUrl || resolveMonsterPortraitUrl(c.name),
    sourcePregenId: meta?.sourcePregenId,
  };
}

function genericObjectToAllyCandidate(
  obj: Record<string, any>,
  defaultKind: AllyRoleKind,
  edition: RuleEdition,
  sourceLabel: string
): ImportedAllyCandidate | null {
  if (!obj || typeof obj !== 'object') return null;

  // 1. Exported PC sheet (CharacterState from PlayerView)
  if (obj.charClass && obj.abilities && typeof obj.abilities === 'object') {
    return characterStateToAllyCandidate(obj as CharacterState, defaultKind, edition, `${sourceLabel} · Ficha PJ`);
  }

  // 2. Saved Combatant / exported Ally
  if (obj.allyMeta || (typeof obj.ac === 'number' && Array.isArray(obj.attacks) && typeof obj.maxHp === 'number')) {
    return combatantToAllyCandidate(obj as Combatant, defaultKind, edition, sourceLabel);
  }

  // 3. BestiaryMonster shape
  if (typeof obj.nombre === 'string' && (obj.ca !== undefined || obj.dg !== undefined || obj.ataque !== undefined)) {
    return bestiaryMonsterToAllyCandidate(obj as BestiaryMonster, undefined, defaultKind, sourceLabel, edition);
  }

  // 4. Custom/generic NPC JSON
  const rawName = obj.name ?? obj.nombre ?? obj.title;
  if (typeof rawName !== 'string' || !rawName.trim()) return null;

  const rawKind = stripAccents(String(obj.kind ?? obj.tipo ?? obj.role ?? ''));
  const kind: AllyRoleKind =
    rawKind.includes('merc') || rawKind.includes('soldado')
      ? 'mercenary'
      : rawKind.includes('seg') || rawKind.includes('retainer')
        ? 'retainer'
        : defaultKind;

  const clsHint = String(obj.charClass ?? obj.class ?? obj.clase ?? obj.archetype ?? rawName);
  const charClass = inferClassFromText(clsHint, edition);
  const level = Math.max(0, Math.min(14, parseInt(String(obj.level ?? obj.nivel ?? 1), 10) || 1));
  const clsDefaults = getRetainerStatsForClassLevel(charClass, level, edition);

  const rawMaxHp = obj.maxHp ?? obj.hpMax ?? obj.pgMax ?? obj.hp ?? obj.pg ?? clsDefaults.avgHp;
  const maxHp = Math.max(1, parseInt(String(rawMaxHp), 10) || clsDefaults.avgHp);
  const hp = Math.max(0, Math.min(maxHp, parseInt(String(obj.hp ?? obj.pg ?? maxHp), 10) || maxHp));

  const rawAc = obj.acAsc ?? obj.ac ?? obj.ca;
  const acAsc = rawAc !== undefined ? parseMonsterAcAsc(String(rawAc)) : 12;

  const rawBa = obj.ba ?? obj.thac0Bonus ?? obj.atkBonus;
  const ba =
    rawBa !== undefined
      ? parseInt(String(rawBa), 10) || 0
      : obj.gac0 !== undefined
        ? parseMonsterGac0Bonus(String(obj.gac0))
        : clsDefaults.ba;

  const rawAttacks = obj.attackText ?? obj.ataques ?? obj.ataque ?? obj.attacks;
  let attackText = 'Espada corta (1d6)';
  if (typeof rawAttacks === 'string' && rawAttacks.trim()) {
    attackText = rawAttacks.trim();
  } else if (Array.isArray(rawAttacks) && rawAttacks.length > 0) {
    attackText = rawAttacks
      .map((a: any) => (typeof a === 'string' ? a : `${a.name || a.nombre || 'Ataque'} (${a.dmg || a.dano || '1d6'})`))
      .join(', ');
  }

  const speedFeet = parseMonsterSpeed(String(obj.speedFeet ?? obj.speed ?? obj.mv ?? 30)) || 30;
  const morale = Math.max(2, Math.min(12, parseInt(String(obj.loyalty ?? obj.lealtad ?? obj.morale ?? obj.moral ?? (kind === 'retainer' ? 7 : 8)), 10) || 7));
  const wageDesc = String(obj.wageDesc ?? obj.wage ?? obj.paga ?? (kind === 'retainer' ? '1/2 parte PX + parte de tesoro' : '2 mo/mes'));

  const savesObj = obj.saves || obj.salvaciones || {};
  const tsRaw = typeof obj.ts === 'string' ? obj.ts : '';
  const saves = {
    m: Number(savesObj.m ?? savesObj.M) || (tsRaw ? parseMonsterSave({ ts: tsRaw }, 0) : clsDefaults.saves.m),
    v: Number(savesObj.v ?? savesObj.V) || (tsRaw ? parseMonsterSave({ ts: tsRaw }, 1) : clsDefaults.saves.v),
    p: Number(savesObj.p ?? savesObj.P) || (tsRaw ? parseMonsterSave({ ts: tsRaw }, 2) : clsDefaults.saves.p),
    a: Number(savesObj.a ?? savesObj.A) || (tsRaw ? parseMonsterSave({ ts: tsRaw }, 3) : clsDefaults.saves.a),
    h: Number(savesObj.h ?? savesObj.H) || (tsRaw ? parseMonsterSave({ ts: tsRaw }, 4) : clsDefaults.saves.h),
  };

  const rawSpells = obj.spells ?? obj.conjuros;
  const spells: string[] = Array.isArray(rawSpells)
    ? rawSpells.map((s: any) => (typeof s === 'string' ? s.trim() : String(s?.displayName || s?.name || s?.n || '').trim())).filter(Boolean)
    : typeof rawSpells === 'string'
      ? rawSpells.split(',').map((s) => s.trim()).filter(Boolean)
      : [];

  return {
    id: `imp_gen_${rawName}_${Math.random().toString(36).slice(2, 6)}`,
    sourceLabel,
    kind,
    name: rawName.trim(),
    archetypeId: kind === 'mercenary' ? inferMercenaryPresetId(clsHint) || 'infanteria_ligera' : charClass,
    charClass,
    level: charClass === 'humano_normal' ? 0 : level,
    hp,
    maxHp,
    acAsc,
    ba,
    attackText,
    speedFeet,
    morale,
    wageDesc,
    saves,
    spells,
    notes: String(obj.notes ?? obj.notas ?? ''),
    portraitUrl: typeof obj.portraitUrl === 'string' ? obj.portraitUrl : resolveMonsterPortraitUrl(rawName),
    sourcePregenId: typeof obj.pregenId === 'string' ? obj.pregenId : undefined,
  };
}

export function parseAlliesFromJsonText(
  rawText: string,
  defaultKind: AllyRoleKind,
  edition: RuleEdition,
  sourceLabel = 'Archivo JSON'
): { candidates: ImportedAllyCandidate[]; error?: string } {
  try {
    const parsed = JSON.parse(rawText);
    const items: any[] = [];

    if (Array.isArray(parsed)) {
      items.push(...parsed);
    } else if (parsed && typeof parsed === 'object') {
      if (Array.isArray(parsed.combatants)) {
        const allies = parsed.combatants.filter((c: any) => c?.isNpcAlly);
        if (allies.length > 0) {
          items.push(...allies);
        } else {
          const nonPcs = parsed.combatants.filter((c: any) => !c?.isPc);
          items.push(...(nonPcs.length > 0 ? nonPcs : parsed.combatants));
        }
      } else if (Array.isArray(parsed.allies)) {
        items.push(...parsed.allies);
      } else if (Array.isArray(parsed.retainers) || Array.isArray(parsed.mercenaries)) {
        if (Array.isArray(parsed.retainers)) items.push(...parsed.retainers.map((r: any) => ({ ...r, kind: 'retainer' })));
        if (Array.isArray(parsed.mercenaries)) items.push(...parsed.mercenaries.map((m: any) => ({ ...m, kind: 'mercenary' })));
      } else if (Array.isArray(parsed.npcs)) {
        items.push(...parsed.npcs);
      } else if (Array.isArray(parsed.characters)) {
        items.push(...parsed.characters);
      } else if (parsed.character && typeof parsed.character === 'object') {
        items.push(parsed.character);
      } else if (parsed.ally && typeof parsed.ally === 'object') {
        items.push(parsed.ally);
      } else {
        items.push(parsed);
      }
    }

    const candidates = items
      .map((item) => genericObjectToAllyCandidate(item, defaultKind, edition, sourceLabel))
      .filter((c): c is ImportedAllyCandidate => Boolean(c));

    if (candidates.length === 0) {
      return {
        candidates: [],
        error: 'El archivo JSON no contiene ninguna ficha de seguidor, mercenario, personaje o criatura reconocible.',
      };
    }

    return { candidates };
  } catch {
    return { candidates: [], error: 'El archivo JSON no tiene un formato válido.' };
  }
}

export function serializeAllyToJson(c: Combatant): string {
  const meta = c.allyMeta;
  const payload = {
    type: 'ose_ally',
    kind: meta?.kind || (c.isRetainer ? 'retainer' : 'mercenary'),
    name: c.name,
    archetype: meta?.archetype,
    charClass: meta?.charClass || 'guerrero',
    level: meta?.level ?? 1,
    hp: c.hp,
    maxHp: c.maxHp,
    acAsc: c.ac,
    ba: c.thac0Bonus,
    morale: meta?.loyalty ?? c.morale ?? 7,
    speedFeet: c.speedFeet,
    wageDesc: meta?.wageDesc || (c.isRetainer ? '1/2 parte PX + parte de tesoro' : '2 mo/mes'),
    saves: meta?.saves || {
      m: parseMonsterSave(c.fullStats, 0),
      v: parseMonsterSave(c.fullStats, 1),
      p: parseMonsterSave(c.fullStats, 2),
      a: parseMonsterSave(c.fullStats, 3),
      h: parseMonsterSave(c.fullStats, 4),
    },
    attacks: c.attacks,
    spells: c.spells || [],
    notes: meta?.notes || '',
    portraitUrl: c.portraitUrl,
    sourcePregenId: meta?.sourcePregenId,
  };
  return JSON.stringify(payload, null, 2);
}

function parseStatTextToAllyCandidate(
  nameHint: string,
  statText: string,
  defaultKind: AllyRoleKind,
  edition: RuleEdition,
  sourceLabel: string,
  explicitPortrait?: string
): ImportedAllyCandidate | null {
  const compact = String(statText || '').replace(/\s+/g, ' ').trim();
  if (compact.length < 6) return null;

  const hasCa = /\bCA\s*:?\s*-?\d+/i.test(compact);
  const hasHpOrDg = /\b(?:\d+\s*PG|PG\s*:?\s*\d+|DG\s*:?\s*\d+)/i.test(compact);
  const hasAtk = /\b(?:Atq|Ataque|Ataques?)\s*:?\s*[^;.\n]+/i.test(compact) || /\(\d+d\d+/i.test(compact);
  if (!hasCa && !hasHpOrDg && !hasAtk) return null;

  let cleanName = String(nameHint || '').replace(/\s+/g, ' ').trim();
  if (!cleanName || /^(stat-block|npc|bloque)$/i.test(cleanName)) {
    const preMatch = compact.match(/^([^:(;\n]{2,42}?)(?:\s*\(|\s*:|\s+CA\b|\s+PG\b|\s+DG\b)/i);
    cleanName = preMatch ? preMatch[1].trim() : 'PNJ del módulo';
  }
  cleanName = cleanName.replace(/^[-•*\d.)\s]+/, '').replace(/[:\s]+$/, '').trim() || 'PNJ del módulo';

  const combined = `${cleanName} ${compact}`;
  const norm = stripAccents(combined);
  const mercPreset = inferMercenaryPresetId(combined);
  const looksMerc =
    Boolean(mercPreset) ||
    /\b(mercenario|paga\s*:|\d+\s*mo\/mes|infanteria|ballestero|arquero|jinete|piquero|soldado)\b/.test(norm);
  const looksRetainer =
    /\b(seguidor|retainer|clerigo|mago|ladron|elfo|enano|mediano|hechicero|ac[oó]lito)\b/.test(norm) ||
    /\b(?:nv\.?|nivel)\s*\d+/i.test(norm);

  const kind: AllyRoleKind = looksMerc && !looksRetainer ? 'mercenary' : looksRetainer ? 'retainer' : defaultKind;
  const charClass = inferClassFromText(combined, edition);
  const lvlMatch = compact.match(/\b(?:Nv\.?|Nivel)\s*(\d+)/i);
  const dgMatch = compact.match(/\bDG\s*:?\s*(\d+d\d+(?:[+-]\d+)?|\d+)/i);
  const level = lvlMatch
    ? Math.max(0, Math.min(14, parseInt(lvlMatch[1], 10) || 1))
    : dgMatch
      ? Math.max(1, Math.min(14, parseInt(dgMatch[1], 10) || 1))
      : 1;
  const clsDefaults = getRetainerStatsForClassLevel(charClass, level, edition);

  const pgMatch = compact.match(/\b(\d+)\s*PG\b/i) || compact.match(/\bPG\s*:?\s*(\d+)/i);
  let hp = pgMatch ? parseInt(pgMatch[1], 10) : 0;
  if (!hp && dgMatch) {
    hp = /^\d+$/.test(dgMatch[1]) ? Math.max(1, Math.round(parseInt(dgMatch[1], 10) * 4.5)) : rollDiceString(dgMatch[1]).total;
  }
  if (!hp) hp = clsDefaults.avgHp;

  const acBracket = compact.match(/\bCA\s*:?\s*-?\d+\s*\[\s*(-?\d+)\s*\]/i);
  const acPlain = compact.match(/\bCA\s*:?\s*(-?\d+)/i);
  const acAsc = acBracket ? parseInt(acBracket[1], 10) : acPlain ? parseMonsterAcAsc(acPlain[1]) : 12;

  const gac0Match = compact.match(/\bGAC0\s*:?\s*\d+\s*\[\s*([+-]?\d+)\s*\]/i) || compact.match(/\bGAC0\s*:?\s*(\d+)/i);
  const baMatch = compact.match(/\bBA\s*:?\s*([+-]?\d+)/i);
  const ba = baMatch
    ? parseInt(baMatch[1], 10) || 0
    : gac0Match
      ? parseMonsterGac0Bonus(gac0Match[0])
      : clsDefaults.ba;

  const mvMatch = compact.match(/\bMV\s*:?\s*([^;\n|]+)/i);
  const speedFeet = mvMatch ? parseMonsterSpeed(mvMatch[1]) || 30 : 30;

  const mlMatch = compact.match(/\b(?:ML|Moral|Lealtad)\s*:?\s*(\d+)/i);
  const morale = mlMatch ? Math.max(2, Math.min(12, parseInt(mlMatch[1], 10) || 7)) : kind === 'retainer' ? 7 : 8;

  const tsMatch = compact.match(/M\s*\d+\s+V\s*\d+\s+P\s*\d+\s+A\s*\d+\s+H\s*\d+/i);
  const saves = tsMatch
    ? {
        m: parseMonsterSave({ ts: tsMatch[0] }, 0),
        v: parseMonsterSave({ ts: tsMatch[0] }, 1),
        p: parseMonsterSave({ ts: tsMatch[0] }, 2),
        a: parseMonsterSave({ ts: tsMatch[0] }, 3),
        h: parseMonsterSave({ ts: tsMatch[0] }, 4),
      }
    : clsDefaults.saves;

  const atkLabelMatch = compact.match(/\b(?:Atq|Ataques?)\s*:?\s*([^.;\n]+)/i);
  let attackText = '';
  if (atkLabelMatch) {
    attackText = atkLabelMatch[1].replace(/\s*(?:GAC0|BA|MV|TS|ML|Moral|Lealtad)\b.*$/i, '').trim();
  } else {
    const inlineWeapon = compact.match(/([A-Za-zÁÉÍÓÚÑáéíóúñ\s]{3,28}\(\d+d\d+(?:[+-]\d+)?\))/);
    attackText = inlineWeapon ? inlineWeapon[1].trim() : '';
  }
  if (!attackText) attackText = 'Espada corta (1d6)';

  const wageMatch = compact.match(/\bPaga\s*:?\s*([^.;\n]+)/i) || compact.match(/(\d+\s*mo\s*\/\s*mes)/i);
  const wageDesc = wageMatch
    ? wageMatch[1].trim()
    : kind === 'mercenary'
      ? MERCENARY_PRESETS.find((p) => p.id === mercPreset)?.wageDesc || '2 mo/mes'
      : '1/2 parte PX + parte de tesoro';

  const spells = extractSpellsFromText(compact);

  return {
    id: `imp_html_${cleanName}_${Math.random().toString(36).slice(2, 6)}`,
    sourceLabel,
    kind,
    name: cleanName,
    archetypeId: kind === 'mercenary' ? mercPreset || 'infanteria_ligera' : charClass,
    charClass,
    level: charClass === 'humano_normal' ? 0 : level,
    hp,
    maxHp: hp,
    acAsc,
    ba,
    attackText,
    speedFeet,
    morale,
    wageDesc,
    saves,
    spells,
    notes: compact.slice(0, 180),
    portraitUrl: explicitPortrait || resolveMonsterPortraitUrl(cleanName),
  };
}

export function parseAlliesFromHtmlText(
  htmlText: string,
  defaultKind: AllyRoleKind,
  edition: RuleEdition,
  sourceLabel = 'Módulo HTML'
): { candidates: ImportedAllyCandidate[]; error?: string } {
  try {
    const doc = new DOMParser().parseFromString(htmlText, 'text/html');
    const results: ImportedAllyCandidate[] = [];
    const seenKeys = new Set<string>();

    const pushUnique = (cand: ImportedAllyCandidate | null) => {
      if (!cand) return;
      const key = `${stripAccents(cand.name)}|${cand.acAsc}|${cand.maxHp}`;
      if (seenKeys.has(key)) return;
      seenKeys.add(key);
      results.push(cand);
    };

    // 1. Embedded JSON blocks inside HTML modules
    doc.querySelectorAll('script[type="application/json"]').forEach((scriptEl) => {
      const txt = scriptEl.textContent?.trim();
      if (!txt) return;
      const parsed = parseAlliesFromJsonText(txt, defaultKind, edition, sourceLabel);
      parsed.candidates.forEach(pushUnique);
    });

    // 2. Explicit stat blocks / NPC cards / ally cards
    const cardSelectors = '.stat-block, .npc-card, .ally-card, .retainer-card, .mercenary-card, [data-ally], [data-npc]';
    doc.querySelectorAll(cardSelectors).forEach((el) => {
      const stTxt = el.textContent || '';
      const heading = el.querySelector('h1, h2, h3, h4, h5, .name, .npc-name, strong, b');
      let nameHint = el.getAttribute('data-name') || heading?.textContent?.trim() || '';
      if (!nameHint && el.previousElementSibling && /^H[1-6]$/.test(el.previousElementSibling.tagName)) {
        nameHint = el.previousElementSibling.textContent?.trim() || '';
      }
      const img = el.querySelector('img')?.getAttribute('src') || undefined;
      pushUnique(parseStatTextToAllyCandidate(nameHint, stTxt, defaultKind, edition, sourceLabel, img));
    });

    // 3. List items, table rows, or paragraphs with inline OSE stats
    doc.querySelectorAll('li, tr, p').forEach((el) => {
      if (el.closest(cardSelectors)) return;
      const txt = (el.textContent || '').trim();
      if (txt.length < 10 || txt.length > 750) return;
      if (!/\bCA\s*:?\s*-?\d+/i.test(txt)) return;
      const strong = el.querySelector('strong, b, td:first-child, th:first-child');
      const nameHint = strong?.textContent?.trim() || '';
      const img = el.querySelector('img')?.getAttribute('src') || undefined;
      pushUnique(parseStatTextToAllyCandidate(nameHint, txt, defaultKind, edition, sourceLabel, img));
    });

    if (results.length === 0) {
      return {
        candidates: [],
        error:
          'No se encontraron bloques de estadísticas OSE (CA, PG/DG, Ataque) ni PNJ/seguidores/mercenarios reconocibles en el archivo HTML.',
      };
    }

    return { candidates: results };
  } catch {
    return { candidates: [], error: 'No se pudo analizar el archivo HTML seleccionado.' };
  }
}

export function extractAlliesFromParsedModule(
  mod: ParsedModule | null | undefined,
  defaultKind: AllyRoleKind,
  edition: RuleEdition,
  usedPregenIds?: Set<string>
): ImportedAllyCandidate[] {
  const results: ImportedAllyCandidate[] = [];
  const seenKeys = new Set<string>();

  const pushUnique = (cand: ImportedAllyCandidate | null) => {
    if (!cand) return;
    const key = `${stripAccents(cand.name)}|${cand.acAsc}|${cand.maxHp}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    results.push(cand);
  };

  // Include unassigned pregenerated character entries as candidates for both retainers and mercenaries
  if (defaultKind === 'retainer' || defaultKind === 'mercenary') {
    const order = ['qs_erskine_halfling', 'qs_besmar_dwarf', 'qs_dragonfly_elf', 'qs_korag_fighter', 'qs_varus_cleric', 'qs_janari_magic_user', 'qs_zorra_thief'];
    const pool = PREGEN_CHARACTERS
      .filter((entry) => !usedPregenIds || !usedPregenIds.has(entry.id))
      .sort((a, b) => {
        const ia = order.indexOf(a.id);
        const ib = order.indexOf(b.id);
        return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
      });
    for (const entry of pool) {
      pushUnique(pregenEntryToAllyCandidate(entry, defaultKind, edition));
    }
  }

  if (!mod) return results;

  for (const chap of mod.chapters) {
    if (chap.introText) {
      for (const line of chap.introText.split('\n')) {
        pushUnique(parseStatTextToAllyCandidate('', line, defaultKind, edition, `${mod.title} · ${chap.title}`));
      }
    }
    for (const rm of chap.rooms) {
      for (const mm of rm.monsters) {
        if (mm.bestiary) {
          pushUnique(
            bestiaryMonsterToAllyCandidate(mm.bestiary, mm.fixedHp || mm.hp, defaultKind, `${mod.title} · ${rm.name}`, edition)
          );
        } else {
          const fakeMonster: BestiaryMonster = {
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
          pushUnique(bestiaryMonsterToAllyCandidate(fakeMonster, mm.fixedHp || mm.hp, defaultKind, `${mod.title} · ${rm.name}`, edition));
        }
      }
      if (rm.bodyText) {
        for (const line of rm.bodyText.split('\n')) {
          pushUnique(parseStatTextToAllyCandidate('', line, defaultKind, edition, `${mod.title} · ${rm.name}`));
        }
      }
    }
  }

  return results;
}

