import type { ActiveEffect } from '../types/ose';
import { parseSpellDuration } from './oseRules';

export interface ResolvedSpellEffect {
  effect: ActiveEffect | null;
  summary: string;
  conditions?: {
    sleep?: boolean;
    paralyze?: boolean;
    petrify?: boolean;
    flee?: boolean;
  };
}

export interface SpellEffectPreset {
  name: string;
  ac: number;
  atk: number;
  dmg: number;
  save: number;
  type: 'buff' | 'debuff';
  duration: number | null;
  unit: 'turns' | 'rounds';
  minAcAsc?: number;
  note?: string;
  label: string;
}

const stripAccents = (s: string) =>
  String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();

const fmtSigned = (n: number) => (n >= 0 ? `+${n}` : `${n}`);

export function formatActiveEffectBadge(eff: ActiveEffect): string {
  const mods: string[] = [];
  if (eff.ac) mods.push(`${fmtSigned(eff.ac)} CA`);
  if (eff.atk) mods.push(`${fmtSigned(eff.atk)} Atq`);
  if (eff.dmg) mods.push(`${fmtSigned(eff.dmg)} Daño`);
  if (eff.save) mods.push(`${fmtSigned(eff.save)} TS`);
  if (eff.minAcAsc) mods.push(`CA mín ${eff.minAcAsc}`);
  if (eff.dmgDice) mods.push(`+${eff.dmgDice} daño`);
  const durUnit = eff.unit === 'rounds' ? 'A' : 'T';
  const durText = eff.duration !== null && eff.duration !== undefined ? `${eff.duration}${durUnit}` : 'Perm';
  return `${eff.name}${mods.length ? ` [${mods.join(', ')}]` : ''} (${durText})`;
}

export function calculateEffectModifiers(
  effects: ActiveEffect[] | undefined,
  baseAcAsc?: number
): {
  ac: number;
  atk: number;
  dmg: number;
  save: number;
  effectiveAcAsc: number | undefined;
  hasShieldSpell: boolean;
  hasLight: boolean;
  hasHaste: boolean;
  hasSlow: boolean;
  hasBlind: boolean;
  hasInvisibility: boolean;
} {
  const list = Array.isArray(effects) ? effects : [];
  let ac = 0;
  let atk = 0;
  let dmg = 0;
  let save = 0;
  let minAcAsc = 0;
  let hasShieldSpell = false;
  let hasLight = false;
  let hasHaste = false;
  let hasSlow = false;
  let hasBlind = false;
  let hasInvisibility = false;

  for (const eff of list) {
    ac += Number(eff.ac) || 0;
    atk += Number(eff.atk) || 0;
    dmg += Number(eff.dmg) || 0;
    save += Number(eff.save) || 0;
    if (typeof eff.minAcAsc === 'number' && eff.minAcAsc > minAcAsc) {
      minAcAsc = eff.minAcAsc;
    }
    const n = stripAccents(eff.name);
    if (n === 'escudo') {
      hasShieldSpell = true;
      minAcAsc = Math.max(minAcAsc, 15);
    }
    if (/^(luz|luz continua|continua luz|fuego feerico|producir llama)/.test(n) && !n.includes('oscuridad')) {
      hasLight = true;
    }
    if (n.includes('celeridad') || n.includes('velocidad')) hasHaste = true;
    if (n.includes('lentitud') || n.includes('ralentiz')) hasSlow = true;
    if (n.includes('ceguera')) hasBlind = true;
    if (n.includes('invisibil')) hasInvisibility = true;
  }

  let effectiveAcAsc: number | undefined = undefined;
  if (typeof baseAcAsc === 'number') {
    effectiveAcAsc = baseAcAsc + ac;
    if (minAcAsc > effectiveAcAsc) effectiveAcAsc = minAcAsc;
  }

  return {
    ac,
    atk,
    dmg,
    save,
    effectiveAcAsc,
    hasShieldSpell,
    hasLight,
    hasHaste,
    hasSlow,
    hasBlind,
    hasInvisibility,
  };
}

export const SPELL_EFFECT_PRESETS: SpellEffectPreset[] = [
  { name: 'Bendición', ac: 0, atk: 1, dmg: 1, save: 0, type: 'buff', duration: 6, unit: 'turns', note: '+1 moral, Atq y Daño', label: '+1 Atq / +1 Daño (6T)' },
  { name: 'Infortunio', ac: 0, atk: -1, dmg: -1, save: 0, type: 'debuff', duration: 6, unit: 'turns', note: '-1 moral, Atq y Daño', label: '-1 Atq / -1 Daño (6T)' },
  { name: 'Prot. contra el mal', ac: 1, atk: 0, dmg: 0, save: 1, type: 'buff', duration: 6, unit: 'turns', note: '+1 CA y TS vs mal', label: '+1 CA / +1 TS (6T)' },
  { name: 'Escudo', ac: 0, atk: 0, dmg: 0, save: 0, type: 'buff', duration: 2, unit: 'turns', minAcAsc: 15, note: 'CA mín. 15 [4] (17 vs proy.)', label: 'CA mín 15 [4] (2T)' },
  { name: 'Piel de corteza', ac: 1, atk: 0, dmg: 0, save: 1, type: 'buff', duration: 4, unit: 'turns', note: '+1 CA y +1 TS (no mág.)', label: '+1 CA / +1 TS (4T)' },
  { name: 'Desenfoque', ac: 2, atk: 0, dmg: 0, save: 0, type: 'buff', duration: 3, unit: 'rounds', note: 'Silueta borrosa (+2 CA)', label: '+2 CA (3A)' },
  { name: 'Invisibilidad', ac: 4, atk: 0, dmg: 0, save: 0, type: 'buff', duration: null, unit: 'turns', note: 'Invisible hasta atacar/lanzar', label: '+4 CA indef. (Perm)' },
  { name: 'Luz', ac: 0, atk: 0, dmg: 0, save: 0, type: 'buff', duration: 12, unit: 'turns', note: 'Ilumina 15’ radio', label: 'Luz mágica (12T)' },
  { name: 'Fuego feérico', ac: -2, atk: 0, dmg: 0, save: 0, type: 'debuff', duration: 12, unit: 'turns', note: 'Brilla en la oscuridad (-2 CA)', label: '-2 CA y visible (12T)' },
  { name: 'Ceguera mágica', ac: -4, atk: -4, dmg: 0, save: 0, type: 'debuff', duration: null, unit: 'turns', note: 'Ciego (-4 Atq, -4 CA)', label: '-4 Atq / -4 CA (Perm)' },
  { name: 'Celeridad', ac: 0, atk: 0, dmg: 0, save: 0, type: 'buff', duration: 3, unit: 'turns', note: 'Doble movimiento y ataques', label: 'Doble mov./atq (3T)' },
  { name: 'Resistir fuego', ac: 0, atk: 0, dmg: 0, save: 2, type: 'buff', duration: 2, unit: 'turns', note: '+2 TS fuego, -1/dado daño', label: '+2 TS fuego (2T)' },
  { name: 'Resistir frío', ac: 0, atk: 0, dmg: 0, save: 2, type: 'buff', duration: 6, unit: 'turns', note: '+2 TS frío, -1/dado daño', label: '+2 TS frío (6T)' },
  { name: 'Maldición', ac: 0, atk: -4, dmg: 0, save: -2, type: 'debuff', duration: null, unit: 'turns', note: '-4 Atq, -2 TS', label: '-4 Atq / -2 TS (Perm)' },
];

/**
 * Canonical resolver mapping any OSE Basic / OSE 2026 spell name to its mechanical ActiveEffect,
 * narrative summary, and combat condition flags.
 */
export function resolveSpellActiveEffect(
  displayName: string,
  durationStr: string,
  casterLevel = 1
): ResolvedSpellEffect {
  const dur = parseSpellDuration(durationStr || '', casterLevel);
  const v = dur.value;
  const unit = dur.unit;
  const unitLabel = unit === 'rounds' ? 'asaltos' : 'turnos';
  const k = stripAccents(displayName);
  const makeId = () => `eff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
  const mk = (
    overrides: Omit<ActiveEffect, 'id' | 'name' | 'ac' | 'atk' | 'dmg' | 'save' | 'type' | 'duration' | 'unit'> &
      Partial<Pick<ActiveEffect, 'name' | 'ac' | 'atk' | 'dmg' | 'save' | 'type' | 'duration' | 'unit'>>,
    summary: string,
    conditions?: ResolvedSpellEffect['conditions']
  ): ResolvedSpellEffect => {
    const duration = overrides.duration !== undefined ? overrides.duration : v > 0 ? v : null;
    const effUnit = overrides.unit || unit;
    return {
      effect: {
        id: makeId(),
        name: overrides.name || displayName,
        ac: overrides.ac || 0,
        atk: overrides.atk || 0,
        dmg: overrides.dmg || 0,
        save: overrides.save || 0,
        type: overrides.type || 'buff',
        duration,
        unit: effUnit,
        ...(overrides.minAcAsc ? { minAcAsc: overrides.minAcAsc } : {}),
        ...(overrides.dmgDice ? { dmgDice: overrides.dmgDice } : {}),
        ...(overrides.note ? { note: overrides.note } : {}),
      },
      summary,
      ...(conditions ? { conditions } : {}),
    };
  };

  // --- Defensive / Protection / AC ---
  if (k === 'escudo') {
    return mk(
      { name: 'Escudo', duration: 2, unit: 'turns', minAcAsc: 15, note: 'CA mín. 15 [4] (17 [2] vs proyectiles)' },
      'CA mínima 15 [4] (17 [2] vs proyectiles) durante 2 turnos.'
    );
  }
  if (k.includes('proteccion contra el mal')) {
    const d = v || (k.includes('10') ? 12 : 6);
    return mk(
      { name: k.includes('10') ? 'Prot. contra el mal (10’)' : 'Prot. contra el mal', ac: 1, atk: 0, save: 1, duration: d, note: '+1 CA y TS vs mal; bloquea criaturas convocadas' },
      `+1 CA y +1 TS frente a ataques malignos (${d} ${unitLabel}).`
    );
  }
  if (k.includes('piel de corteza')) {
    const d = v || 4 + casterLevel;
    return mk(
      { name: 'Piel de corteza', ac: 1, save: 1, duration: d, note: '+1 CA y +1 TS frente a ataques no mágicos' },
      `+1 CA y +1 TS frente a ataques no mágicos (${d} ${unitLabel}).`
    );
  }
  if (k.includes('desenfoque')) {
    const d = v || 3 + casterLevel;
    return mk(
      { name: 'Desenfoque', ac: 2, unit: 'rounds', duration: d, note: 'Silueta borrosa: +2 CA (enemigos -2 Atq)' },
      `+2 CA por silueta borrosa (${d} asaltos).`
    );
  }
  if (k.includes('invisibilidad')) {
    const isMass = k.includes('10') || k.includes('masa');
    return mk(
      { name: isMass ? displayName : 'Invisibilidad', ac: 4, duration: v > 0 ? v : null, note: 'No puede ser visto; rompe si ataca o conjura (salvo Mejorada)' },
      `Invisible: ataques enemigos con -4 (+4 CA efectiva)${v > 0 ? ` (${v} ${unitLabel})` : ' hasta atacar o lanzar conjuro'}.`
    );
  }
  if (k.includes('manto de invisibilidad') || k.includes('desvanecer')) {
    return mk(
      { name: displayName, ac: 4, duration: v > 0 ? v : 1, note: 'Oculto mágicamente (-4 al atacar contra él)' },
      `Oculto mágicamente (+4 CA efectiva)${v > 0 ? ` (${v} ${unitLabel})` : ''}.`
    );
  }
  if (k.includes('imagen multiple') || k.includes('reflejo')) {
    const d = v || 6;
    return mk(
      { name: displayName, ac: 2, duration: d, note: '1d4 copias ilusorias desvían golpes' },
      `Copias ilusorias activas (+2 CA efectiva, absorben golpes) (${d} ${unitLabel}).`
    );
  }
  if (k.includes('proteccion contra proyectiles')) {
    const d = v || 12;
    return mk(
      { name: 'Prot. proyectiles normales', duration: d, note: 'Inmune a proyectiles no mágicos' },
      `Inmune a proyectiles normales (${d} ${unitLabel}).`
    );
  }
  if (k.includes('concha antimagica')) {
    const d = v || 12;
    return mk(
      { name: 'Concha antimágica', duration: d, note: 'Bloquea toda magia dentro de la barrera' },
      `Barrera antimágica activa (${d} ${unitLabel}).`
    );
  }

  // --- Attack / Damage / Morale buffs & debuffs ---
  if (k === 'bendicion') {
    const d = v || 6;
    return mk(
      { name: 'Bendición', atk: 1, dmg: 1, duration: d, note: '+1 Atq, +1 Daño, +1 Moral' },
      `+1 ataque, +1 daño y +1 moral (${d} ${unitLabel}).`
    );
  }
  if (k === 'infortunio' || k === 'flagelo') {
    const d = v || 6;
    return mk(
      { name: 'Infortunio', type: 'debuff', atk: -1, dmg: -1, duration: d, note: '-1 Atq, -1 Daño, -1 Moral' },
      `-1 ataque, -1 daño y -1 moral (${d} ${unitLabel}).`
    );
  }
  if (k === 'maldicion') {
    return mk(
      { name: 'Maldición', type: 'debuff', atk: -4, save: -2, duration: null, note: '-4 Atq, -2 TS hasta Extirpar maldición' },
      '-4 ataque y -2 a las tiradas de salvación (permanente hasta disiparse).'
    );
  }
  if (k.includes('fuego feerico')) {
    const d = v || 12;
    return mk(
      { name: 'Fuego feérico', type: 'debuff', ac: -2, duration: d, note: 'Aura luminosa: visible e imposibilita invisibilidad (-2 CA)' },
      `Aura luminosa visible: -2 CA (${d} ${unitLabel}).`
    );
  }
  if (k.includes('rostro terrorifico')) {
    const d = v || 10;
    return mk(
      { name: 'Rostro terrorífico', type: 'debuff', atk: -1, duration: d, note: '-1 Atq y moral por terror' },
      `-1 al ataque y moral (${d} ${unitLabel}).`
    );
  }
  if (k.includes('ceguera')) {
    return mk(
      { name: 'Ceguera mágica', type: 'debuff', ac: -4, atk: -4, duration: null, note: 'Ciego: -4 Atq, -4 CA' },
      'Cegado mágicamente (-4 ataque, -4 CA).'
    );
  }
  if (k.includes('sordera')) {
    return mk(
      { name: 'Sordera mágica', type: 'debuff', duration: null, note: 'Sordo: no oye alertas ni sorpresa sonora' },
      'Ensordecido mágicamente.'
    );
  }
  if (k.includes('enredar')) {
    const d = v || 10;
    return mk(
      { name: 'Enredado', type: 'debuff', ac: -2, atk: -2, duration: d, note: 'Inmovilizado por vegetación (-2 Atq, -2 CA)' },
      `Atrapado en vegetación: -2 ataque y -2 CA (${d} ${unitLabel}).`
    );
  }
  if (k.includes('telarana')) {
    const d = v || 48;
    return mk(
      { name: 'Atrapado (Telaraña)', type: 'debuff', ac: -2, atk: -2, duration: d, note: 'Red pegajosa; inflamable' },
      `Atrapado en telaraña mágica (${d} ${unitLabel}).`
    );
  }
  if (k.includes('confusion') || k === 'caos') {
    const d = v || 12;
    return mk(
      { name: displayName, type: 'debuff', atk: -2, duration: d, note: 'Actúa erráticamente cada asalto' },
      `Confundido (${d} ${unitLabel}).`
    );
  }
  if (k.includes('imbecilidad')) {
    return mk(
      { name: 'Imbecilidad', type: 'debuff', atk: -4, save: -2, duration: null, note: 'Inteligencia reducida a 2; incapaz de conjurar' },
      'Incapacidad mental (-4 Atq, -2 TS, sin conjuros).'
    );
  }
  if (k.includes('abanico cromatico')) {
    return mk(
      { name: 'Aturdido (Abanico)', type: 'debuff', ac: -2, atk: -4, duration: 2, unit: 'rounds', note: 'Aturdido/ciego (2A)' },
      'Aturdido y cegado (-4 Atq, -2 CA, 2 asaltos).'
    );
  }

  // --- Elemental resistances / Saves ---
  if (k.includes('resistir fuego') || k.includes('proteccion contra el fuego')) {
    const d = v || 2;
    return mk(
      { name: displayName, save: 2, duration: d, note: '+2 TS vs fuego; -1/dado daño de fuego' },
      `+2 TS contra fuego y -1 por dado de daño ígneo (${d} ${unitLabel}).`
    );
  }
  if (k.includes('resistir frio')) {
    const d = v || 6;
    return mk(
      { name: 'Resistir frío', save: 2, duration: d, note: '+2 TS vs frío; -1/dado daño de frío' },
      `+2 TS contra frío y -1 por dado de daño gélido (${d} ${unitLabel}).`
    );
  }
  if (k.includes('proteccion contra el rayo')) {
    const d = v || 6;
    return mk(
      { name: 'Prot. contra el rayo', save: 2, duration: d, note: '+2 TS vs electricidad/rayos' },
      `+2 TS contra electricidad y rayos (${d} ${unitLabel}).`
    );
  }
  if (k.includes('proteccion contra los elementos')) {
    const d = v || 6;
    return mk(
      { name: 'Prot. contra elementos', save: 2, duration: d, note: '+2 TS elemental y resistencia' },
      `+2 TS contra ataques elementales (${d} ${unitLabel}).`
    );
  }

  // --- Conditions (Sleep / Paralyze / Petrify / Fear / Charm) ---
  if (k === 'dormir') {
    const d = v || 16;
    return mk(
      { name: 'Dormido', type: 'debuff', ac: -4, duration: d, note: 'Inconsciente; despierta al recibir daño' },
      `Duerme profundamente (${d} ${unitLabel}).`,
      { sleep: true }
    );
  }
  if (k.includes('retener persona') || k.includes('inmovilizar persona') || k.includes('retener monstruo') || k.includes('inmovilizar animal') || k.includes('inmovilizar planta')) {
    const d = v || 9;
    return mk(
      { name: 'Paralizado', type: 'debuff', ac: -4, duration: d, note: 'Inmovilizado por magia' },
      `Paralizado (${d} ${unitLabel}).`,
      { paralyze: true }
    );
  }
  if (k.includes('carne a piedra')) {
    return mk(
      { name: 'Petrificado', type: 'debuff', duration: null, note: 'Convertido en piedra hasta Piedra a carne' },
      'Convertido en estatua de piedra.',
      { petrify: true }
    );
  }
  if (k.includes('causar miedo') || k === 'miedo') {
    const d = v || 2;
    return mk(
      { name: 'Aterrorizado', type: 'debuff', duration: d, note: 'Huye despavorido' },
      `Huye presa del pánico (${d} ${unitLabel}).`,
      { flee: true }
    );
  }
  if (k.includes('quitar el miedo')) {
    return mk(
      { name: 'Valor (Sin miedo)', save: 2, duration: v || 2, note: 'Inmune a miedo; repite TS con bonif.' },
      `Valor renovado (+2 TS vs miedo, ${v || 2} ${unitLabel}).`
    );
  }
  if (k.includes('encantar') || k.includes('amistad animal') || k.includes('sugestion')) {
    return mk(
      { name: 'Encantado', type: 'debuff', duration: v > 0 ? v : null, note: 'Considera al lanzador un aliado de confianza' },
      `Encantado mágicamente${v > 0 ? ` (${v} ${unitLabel})` : ''}.`
    );
  }

  // --- Light / Darkness ---
  if (k.includes('luz continua') || k.includes('continua luz')) {
    return mk(
      { name: 'Luz continua', duration: null, note: 'Ilumina 30’ radio de forma permanente' },
      'Iluminación mágica permanente (30’ de radio).'
    );
  }
  if (k.includes('oscuridad')) {
    return mk(
      { name: displayName, type: 'debuff', duration: v > 0 ? v : null, note: 'Oscuridad mágica (bloquea visión y luz normal)' },
      `Oscuridad mágica activa${v > 0 ? ` (${v} ${unitLabel})` : ' (permanente)'}.`
    );
  }
  if (k === 'luz' || k.includes('producir llama')) {
    const d = v || 6 + casterLevel;
    return mk(
      { name: displayName, duration: d, note: 'Iluminación mágica (15’ radio)' },
      `Iluminación mágica activa (${d} ${unitLabel}).`
    );
  }

  // --- Movement / Mobility / Exploration / Sensory ---
  if (k.includes('celeridad') || k.includes('velocidad')) {
    const d = v || 3;
    return mk(
      { name: 'Celeridad', duration: d, note: 'Duplica movimiento y número de ataques' },
      `Duplica movimiento y ataques (${d} ${unitLabel}).`
    );
  }
  if (k.includes('volar')) {
    const d = v || 1 + casterLevel;
    return mk(
      { name: 'Volar', duration: d, note: 'Movimiento aéreo 360’ (120’)' },
      `Vuelo mágico (${d} ${unitLabel}).`
    );
  }
  if (k.includes('levitar')) {
    const d = v || 6 + casterLevel;
    return mk(
      { name: 'Levitar', duration: d, note: 'Desplazamiento vertical 20’/asalto' },
      `Levita mágicamente (${d} ${unitLabel}).`
    );
  }
  if (k.includes('infravision')) {
    const d = v || 144;
    return mk(
      { name: 'Infravisión', duration: d, note: 'Ve en la oscuridad hasta 60’' },
      `Infravisión 60’ (${d} ${unitLabel}).`
    );
  }
  if (k.includes('detectar lo invisible') || k.includes('detectar invisibilidad')) {
    const d = v || casterLevel * 6;
    return mk(
      { name: 'Detectar invisibilidad', duration: d, note: 'Revela criaturas y objetos invisibles' },
      `Revela lo invisible (${d} ${unitLabel}).`
    );
  }
  if (k.includes('detectar magia')) {
    return mk({ name: 'Detectar magia', duration: v || 2, note: 'Percibe auras mágicas a 60’' }, `Detecta auras mágicas (${v || 2} ${unitLabel}).`);
  }
  if (k.includes('detectar el mal') || k.includes('detectar peligro')) {
    return mk({ name: displayName, duration: v || 6, note: 'Percibe presencia maligna/peligrosa' }, `${displayName} activo (${v || 6} ${unitLabel}).`);
  }
  if (k.includes('encontrar trampas')) {
    return mk({ name: 'Encontrar trampas', duration: v || 2, note: 'Revela trampas mágicas y mecánicas a 30’' }, `Detecta trampas a 30’ (${v || 2} ${unitLabel}).`);
  }
  if (k.includes('respirar bajo el agua')) {
    return mk({ name: 'Respirar bajo el agua', duration: v || 144, note: 'Respira bajo el agua sin penalización' }, `Respira bajo el agua (${v || 144} ${unitLabel}).`);
  }
  if (k.includes('pasar sin dejar rastro')) {
    return mk({ name: 'Sin rastro', duration: v || 6, note: 'No deja huellas ni olor detectable' }, `Imposible rastrear (${v || 6} ${unitLabel}).`);
  }
  if (k.includes('silencio')) {
    return mk({ name: 'Silencio (15’)', type: 'debuff', duration: v || 12, note: 'Impide sonido y lanzamiento de conjuros en el área' }, `Área de silencio (15’ radio, ${v || 12} ${unitLabel}).`);
  }
  if (k.includes('invisibilidad ante animales')) {
    return mk({ name: 'Invis. ante animales', duration: v || 6, note: 'Animales normales no perciben al objetivo' }, `Oculto a animales normales (${v || 6} ${unitLabel}).`);
  }
  if (k.includes('leer idiomas') || k.includes('leer magia')) {
    return mk({ name: displayName, duration: v || 2, note: 'Permite descifrar textos/runas mágicas' }, `${displayName} activo (${v || 2} ${unitLabel}).`);
  }
  if (k.includes('leer pensamientos') || k.includes('conocer alineamiento')) {
    return mk({ name: displayName, duration: v || 1, note: 'Percepción mental/alineamiento' }, `${displayName} activo (${v || 1} ${unitLabel}).`);
  }
  if (k.includes('hablar con animales') || k.includes('hablar con las plantas')) {
    return mk({ name: displayName, duration: v || 6, note: 'Comunicación mágica' }, `${displayName} activo (${v || 6} ${unitLabel}).`);
  }
  if (k.includes('polimorfizar')) {
    return mk({ name: displayName, duration: v > 0 ? v : null, note: 'Forma física alterada' }, `Forma transformada${v > 0 ? ` (${v} ${unitLabel})` : ''}.`);
  }
  if (k.includes('crecimiento animal')) {
    return mk({ name: 'Crecimiento animal', atk: 2, dmg: 2, duration: v || 12, note: 'Duplica tamaño, PG y daño' }, `Tamaño y fuerza duplicados (${v || 12} ${unitLabel}).`);
  }
  if (k.includes('muerte aparente')) {
    return mk({ name: 'Muerte aparente', duration: v || 6, note: 'Parece muerto; reduce daño recibido' }, `Estado de muerte aparente (${v || 6} ${unitLabel}).`);
  }
  if (k.includes('forma de arbol')) {
    return mk({ name: 'Forma de árbol', duration: v || 6, note: 'Camuflado como un árbol normal' }, `Transformado en árbol (${v || 6} ${unitLabel}).`);
  }
  if (k.includes('controlar temperatura') || k.includes('obscurecimiento')) {
    return mk({ name: displayName, duration: v || 6, note: 'Área alterada alrededor del lanzador' }, `${displayName} activo (${v || 6} ${unitLabel}).`);
  }

  // --- Instant removal spells (don't leave stale buff badge) ---
  if (k.includes('extirpar maldicion') || k.includes('disipar magia') || k.includes('disipar ilusion') || k.includes('disipar el mal')) {
    return {
      effect: null,
      summary: `${displayName}: efecto instantáneo de disipación/eliminación.`,
    };
  }

  if (v > 0) {
    return mk(
      { name: displayName, duration: v, unit, note: 'Efecto mágico activo' },
      `Efecto activo durante ${v} ${unitLabel}.`
    );
  }

  return {
    effect: null,
    summary: `${displayName} lanzado (efecto narrativo/instantáneo).`,
  };
}
