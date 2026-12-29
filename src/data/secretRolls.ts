import { stripAccents } from './oseRules';

/**
 * OSE Referee's Tome / Player's Tome secret roll classification.
 *
 * Strictly secret when connected to a Referee (player sees only masked '?' confirmation,
 * Referee receives the actual roll and outcome):
 *  - Searching for secret doors (1d6)
 *  - Searching for room traps (1d6)
 *  - Listening at doors / Hear noise (1d6 general, d100 thief/specialist)
 *  - Detect construction tricks / shifting walls / slopes (1d6 dwarf/gnome)
 *  - Move silently (d100)
 *  - Hide in shadows / Hide in undergrowth (d100)
 *  - Find treasure traps (d100 thief 'ET')
 *  - Disguise (d100 assassin, OSE 2026)
 *
 * Explicitly NOT secret in OSE (player sees result immediately):
 *  - Open locks (AC), Pick pockets (RB), Climb sheer surfaces (EM),
 *    Open stuck doors (AA), Forage (RC), Hunt (CZ), Balance, Safe fall, Charm music, Lore, Tracking.
 */

export const SECRET_ADVENTURE_SKILL_IDS = new Set([
  'skill-et-val', // Encontrar trampa de habitación
  'skill-ep-val', // Escuchar puerta
  'skill-es-val', // Buscar puerta secreta
  'skill-dc-val', // Detectar trucos de construcción (enano/gnomo)
]);

export const SECRET_THIEF_SKILL_IDS = new Set([
  'thief-et', // Encontrar trampas de tesoro
  'thief-ms', // Moverse en silencio
  'thief-es', // Esconderse en sombras
  'thief-er', // Escuchar ruidos
]);

export function isAdventureSkillSecret(sourceId: string): boolean {
  return SECRET_ADVENTURE_SKILL_IDS.has(sourceId);
}

export function isThiefSkillSecret(sourceId: string): boolean {
  return SECRET_THIEF_SKILL_IDS.has(sourceId);
}

export function isSpecialistSkillSecret(skillName: string): boolean {
  const norm = stripAccents(skillName || '');
  return (
    norm.includes('moverse en silencio') ||
    norm.includes('esconderse') ||
    norm.includes('escuchar ruidos') ||
    norm.includes('disfraz')
  );
}
