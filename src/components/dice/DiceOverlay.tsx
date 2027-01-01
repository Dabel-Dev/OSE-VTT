import React, { useEffect, useState } from 'react';
import type { Combatant, DiceDuelClash, DiceDuelParticipant, DiceDuelWeaponKind, DiceNarrative, DieRender } from '../../types/ose';
import { resolveMonsterPortraitUrl } from '../../utils/tokenPortraits';
import { DiceCanvas3D } from './DiceCanvas3D';

interface DiceOverlayProps {
  narrative: DiceNarrative | null;
  combatants?: Combatant[];
  onClose: () => void;
  devRevealAction?: {
    label?: string;
    onReveal: () => void;
  };
}

const DUEL_PALETTE = [
  '#2563eb',
  '#ea580c',
  '#9333ea',
  '#0891b2',
  '#db2777',
  '#65a30d',
  '#d97706',
  '#4f46e5',
  '#dc2626',
  '#0d9488',
  '#c026d3',
  '#0284c7',
  '#b45309',
  '#7c3aed',
  '#be123c',
  '#15803d',
];

function findDuelCombatant(p: DiceDuelParticipant, combatants?: Combatant[]): { combatant?: Combatant; index: number } {
  if (!combatants || combatants.length === 0) return { index: -1 };
  if (p.id) {
    const byId = combatants.findIndex((c) => c.id === p.id);
    if (byId >= 0) return { combatant: combatants[byId], index: byId };
  }
  const needle = p.name.trim().toLowerCase();
  if (needle) {
    const byName = combatants.findIndex((c) => c.name.trim().toLowerCase() === needle);
    if (byName >= 0) return { combatant: combatants[byName], index: byName };
  }
  return { index: -1 };
}

function DuelFighterToken({
  participant,
  portraitUrl,
  asleep = false,
  turned = false,
}: {
  participant: DiceDuelParticipant;
  portraitUrl?: string;
  asleep?: boolean;
  turned?: boolean;
}) {
  const [imgFailed, setImgFailed] = useState(false);
  useEffect(() => {
    setImgFailed(false);
  }, [portraitUrl]);

  const isAlly = participant.isPc || Boolean(participant.isNpcAlly);
  const initial = (participant.name || '?').trim().charAt(0).toUpperCase() || '?';
  const showImg = Boolean(portraitUrl) && !imgFailed;

  return (
    <div
      className={`duel-token ${isAlly ? 'duel-token--pc' : 'duel-token--enemy'}${participant.dead ? ' duel-token--dead' : ''}${asleep ? ' duel-token--asleep' : ''}${turned ? ' duel-token--turned' : ''}`}
    >
      {showImg ? (
        <img
          src={portraitUrl}
          alt={participant.name}
          onError={() => setImgFailed(true)}
        />
      ) : (
        <span>{initial}</span>
      )}
    </div>
  );
}

type DuelWeaponKind = DiceDuelWeaponKind;

function normalizeWeaponKey(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
}

function resolveDuelWeaponKind(
  weaponLabel?: string,
  breakdown?: string,
  isPc = true,
  explicitKind?: DuelWeaponKind
): DuelWeaponKind {
  if (explicitKind) return explicitKind;

  const w = normalizeWeaponKey(weaponLabel || '');
  const bd = normalizeWeaponKey(breakdown || '');

  // Divine / holy spells, turn undead, and holy water
  if (
    /simbolo sagrado|expulsar (?:no )?muertos|agua bendita|bendicion|infortunio|disipar el mal|proteccion contra el mal|curar heridas|causar heridas|alzar a los muertos|quitar el miedo|causar miedo|extirpar maldicion|maldicion|comulgar|mision/.test(
      w
    ) ||
    /simbolo sagrado|expulsa(?:r)? (?:no )?muertos/.test(bd)
  ) {
    return 'holy';
  }

  // Arcane / druid spells, enchantments, breath weapons, gazes, and alchemical fire
  if (
    /poder arcano|lanza «|descarga el poder|culmina su encantamiento|\blanza (?:un |el )?(?:conjuro|hechizo|encantamiento)|\blanza (?:dormir|encantar|retener|bola de fuego|relampago|proyectil|rayo|luz|oscuridad|confusion|silencio|telarana|inmovilizar|enredar|fuego|llama|calentar|enfriar|polimorf|desintegr|geas|nube|muro|parali|petrifi|cegar|miedo|curar|causar|bendici|disipar|escudo|proteccion|abrir|golpear|neutralizar|extirpar|alzar|plaga|imbecilidad|amistad|producir|invocar|llamar|desvanecer|masamorfismo|puerta|telequinesis|teletransporte|transmutar|acechador|controlar|mover|piedra a carne|carne a piedra|proyectar|reencarnacion|fuerza fantasmal|invisibilidad|leer|levitar|reflejo|celeridad|clarividencia|infravision|respirar|volar|crecimiento|hablar|localizar|detectar|conocer|encontrar|purificar|resistir|conjurar|palos|disco|mantener|ventriloquia|bloqueo|ojo de mago|terreno|atravesar|contactar|receptaculo|concha|calmar|forma de arbol|obscurecimiento|piel de corteza|pasar sin dejar|desintegrar)\b/.test(
      bd
    ) ||
    /encantar|amistad animal|retener|inmovilizar|paralizar|paralisis|petrifi|confusion|imbecilidad|polimorf|masamorfismo|geas|silencio|telarana|enredar|calentar metal|enfriar metal|fuego feerico|producir llama|llamar al relampago|proyectil|dardo magico|bola de fuego|rayo|relampago|llama|fuego|hielo|acido|magia|conjuro|hechizo|encantamiento|luz|oscuridad|obscurecimiento|estrella|nube|onda|tormenta|aliento|mirada|desintegr|muerte|esfera|explos|dormir|sueno|cegar|aturdir|nausea|terror|amnesia|fantasmal|ilusi|telequinesis|teletransporte|vampirico|drenaje|necrot|veneno|enfermedad|plaga|aceite|golpear|escudo|invisibilidad|disipar|detectar|celeridad|levitar|volar|reflejo|piel de corteza|muro de|puerta dimensional|transmutar|concha antimagic|proyectar imagen|reencarnacion|palos a serpientes|crecimiento|hablar con|encontrar|localizar|purificar|resistir|neutralizar|conjurar|abrir las aguas|calmar las aguas|controlar el clima|mover la tierra|piedra a carne|carne a piedra|acechador invisible|atravesar pared|contactar plano|receptaculo magico|disco flotante|mantener portal|ventriloquia|bloqueo magico|clarividencia|infravision|respirar bajo|ojo de mago|terreno alucinatorio|desvanecer|forma de arbol|invocar clima|pasar sin dejar/.test(
      w
    )
  ) {
    return 'magic';
  }

  // Bows, crossbows, slings & thrown projectiles (checked before axe/dagger for "hacha arrojadiza", etc.)
  if (/arco|ballesta|flecha|virote|saeta|honda|bala|piedra|roca|cerbatana|shuriken|arrojadiz|\bdardo\b/.test(w)) {
    return 'bow';
  }

  // Spears & polearms
  if (/lanza|arma de asta|pica|tridente|jabalina|arpon|esponton|lanzon|chuzo/.test(w)) {
    return 'spear';
  }

  // Axes
  if (/hacha|alabarda|guja|partesana|hoz|guadana|segur/.test(w)) {
    return 'axe';
  }

  // Hammers, maces, clubs, staves, torches
  if (/martillo|maza|mayal|mangual|garrote|porra|baston|lucero|clava|cayado|cetro|vara|cachiporra|antorcha|estaca/.test(w)) {
    return 'hammer';
  }

  // Daggers & knives (distinct compact silhouette vs sword)
  if (/daga|punal|cuchill|navaja|estilete|kriss|faca/.test(w)) {
    return 'dagger';
  }

  // Swords & long blades
  if (/espada|cimitarra|sable|estoque|mandoble|hoja|machete|katana|alfanje|florete|gladio|espadon|claymore/.test(w)) {
    return 'sword';
  }

  // Natural beast/monster & unarmed attacks (claws, bites, tentacles, stingers, charges, slams...)
  if (
    /garra|zarpa|mordisco|mordedura|fauces|colmillo|pico|tentaculo|aguijon|pinza|tenaza|cuerno|cornada|pezuna|aleta|golpe|puno|patada|placaje|embestida|arrollar|toque|abrazo|estrangul|aplast|coletazo|chupasangre|esporas|desarmado/.test(
      w
    )
  ) {
    return 'claw';
  }

  return isPc ? 'sword' : 'claw';
}

const DuelWindTrail: React.FC<{ isHit: boolean; variant?: 'arc' | 'linear' }> = ({ isHit, variant = 'arc' }) => {
  if (isHit) return null;
  if (variant === 'linear') {
    return (
      <g aria-hidden="true">
        <path className="duel-wind-arc duel-wind-arc--1" d="M 10 21 Q 56 17 108 19" fill="none" stroke="#ffffff" strokeWidth="2.4" strokeLinecap="round" />
        <path className="duel-wind-arc duel-wind-arc--2" d="M 18 39 Q 62 35 104 37" fill="none" stroke="#cbd5e1" strokeWidth="1.6" strokeLinecap="round" />
      </g>
    );
  }
  return (
    <g aria-hidden="true">
      <path className="duel-wind-arc duel-wind-arc--1" d="M 28 8 Q 76 14 102 48" fill="none" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
      <path className="duel-wind-arc duel-wind-arc--2" d="M 18 16 Q 64 20 92 54" fill="none" stroke="#d4d4d8" strokeWidth="1.8" strokeLinecap="round" />
      <path className="duel-wind-arc duel-wind-arc--3" d="M 42 5 Q 84 12 108 38" fill="none" stroke="#94a3b8" strokeWidth="1.2" strokeLinecap="round" />
    </g>
  );
};

const DuelWeaponGraphic: React.FC<{
  kind: DuelWeaponKind;
  outcome: DiceDuelClash['outcome'];
}> = ({ kind, outcome }) => {
  const isHit = outcome === 'hit' || outcome === 'crit' || outcome === 'sleep' || outcome === 'turn';
  const stateCls = isHit ? 'is-hit' : outcome === 'fumble' ? 'is-fumble' : 'is-miss';
  const isCrit = outcome === 'crit';
  const bladeStroke = '#09090b';
  const bladeFill = '#ffffff';
  const shadeFill = '#d4d4d8';
  const handleFill = '#18181b';

  if (kind === 'dagger') {
    return (
      <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
        <DuelWindTrail isHit={isHit} />
        <g className={`duel-weapon--dagger ${stateCls}`}>
          {/* Short compact pommel & grip */}
          <circle cx="29" cy="31" r="3" fill={bladeFill} stroke={bladeStroke} strokeWidth="2" />
          <rect x="32" y="28.5" width="12" height="5" rx="1.5" fill={handleFill} stroke={bladeStroke} strokeWidth="1.8" />
          {/* Compact straight guard */}
          <rect x="43" y="22.5" width="4.5" height="17" rx="1.5" fill={bladeFill} stroke={bladeStroke} strokeWidth="2" />
          {/* Short, wide-based tapered dagger blade */}
          <polygon
            points="47.5,24 81,31 47.5,38"
            fill={bladeFill}
            stroke={bladeStroke}
            strokeWidth={isCrit ? '2.8' : '2.2'}
            strokeLinejoin="round"
          />
          <polygon points="48.5,31 79,31 48.5,36.8" fill={shadeFill} />
          <line x1="48.5" y1="31" x2="77" y2="31" stroke={bladeStroke} strokeWidth="1.2" />
        </g>
      </svg>
    );
  }

  if (kind === 'sword') {
    return (
      <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
        <DuelWindTrail isHit={isHit} />
        <g className={`duel-weapon--sword ${stateCls}`}>
          {/* Pommel */}
          <circle cx="11" cy="31" r="3.8" fill={bladeFill} stroke={bladeStroke} strokeWidth="2.1" />
          {/* Grip */}
          <rect x="14.5" y="28.5" width="14" height="5" rx="1.5" fill={handleFill} stroke={bladeStroke} strokeWidth="1.8" />
          {/* Minimal crossguard */}
          <rect x="28" y="19" width="5" height="24" rx="1.8" fill={bladeFill} stroke={bladeStroke} strokeWidth="2.1" />
          {/* Long slender broadsword blade */}
          <polygon
            points="33,26.5 96,26.5 110,31 96,35.5 33,35.5"
            fill={bladeFill}
            stroke={bladeStroke}
            strokeWidth={isCrit ? '2.8' : '2.2'}
            strokeLinejoin="round"
          />
          <polygon points="34,31 108,31 95.5,34.6 34,34.6" fill={shadeFill} />
          <line x1="34" y1="31" x2="94" y2="31" stroke={bladeStroke} strokeWidth="1.1" />
        </g>
      </svg>
    );
  }

  if (kind === 'axe') {
    return (
      <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
        <DuelWindTrail isHit={isHit} />
        <g className={`duel-weapon--axe ${stateCls}`}>
          {/* Clean B&W haft */}
          <path d="M 16 51 L 82 19" stroke={bladeStroke} strokeWidth="7.5" strokeLinecap="round" />
          <path d="M 16 51 L 82 19" stroke={bladeFill} strokeWidth="3.5" strokeLinecap="round" />
          {/* Minimal crescent axe head */}
          <path
            d="M 62 22 Q 74 10 88 12 Q 103 20 100 39 Q 86 43 74 33 Z"
            fill={bladeFill}
            stroke={bladeStroke}
            strokeWidth={isCrit ? '2.8' : '2.2'}
            strokeLinejoin="round"
          />
          <path d="M 85 13 Q 100 20 98 37 Q 90 36 82 28 Z" fill={shadeFill} />
          <path d="M 87 12.5 Q 101 20 99 38" fill="none" stroke={bladeStroke} strokeWidth="1.6" strokeLinecap="round" />
        </g>
      </svg>
    );
  }

  if (kind === 'hammer') {
    return (
      <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
        <DuelWindTrail isHit={isHit} />
        <g className={`duel-weapon--hammer ${stateCls}`}>
          {/* Clean B&W handle */}
          <path d="M 16 51 L 80 21" stroke={bladeStroke} strokeWidth="7.5" strokeLinecap="round" />
          <path d="M 16 51 L 80 21" stroke={bladeFill} strokeWidth="3.5" strokeLinecap="round" />
          {/* Minimal geometric hammer head */}
          <g transform="rotate(-25 77 23)">
            <rect x="68" y="9" width="18" height="29" rx="2" fill={bladeFill} stroke={bladeStroke} strokeWidth={isCrit ? '2.8' : '2.2'} />
            <rect x="69.5" y="24" width="15" height="12.5" rx="1" fill={shadeFill} />
            <line x1="65" y1="9" x2="89" y2="9" stroke={bladeStroke} strokeWidth="3.4" strokeLinecap="round" />
            <line x1="65" y1="38" x2="89" y2="38" stroke={bladeStroke} strokeWidth="3.4" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    );
  }

  if (kind === 'spear') {
    return (
      <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
        <DuelWindTrail isHit={isHit} variant="linear" />
        <g className={`duel-weapon--spear ${stateCls}`}>
          {/* Long minimal shaft */}
          <line x1="6" y1="31" x2="82" y2="31" stroke={bladeStroke} strokeWidth="6.4" strokeLinecap="round" />
          <line x1="6" y1="31" x2="82" y2="31" stroke={bladeFill} strokeWidth="2.8" strokeLinecap="round" />
          {/* Sharp leaf spear tip */}
          <polygon
            points="82,24 111,31 82,38 86,31"
            fill={bladeFill}
            stroke={bladeStroke}
            strokeWidth={isCrit ? '2.8' : '2.2'}
            strokeLinejoin="round"
          />
          <polygon points="86,31 109,31 83.5,36.8" fill={shadeFill} />
        </g>
      </svg>
    );
  }

  if (kind === 'bow') {
    return (
      <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
        <DuelWindTrail isHit={isHit} variant="linear" />
        {/* Minimal curved B&W bow */}
        <g className={`duel-bow-frame ${stateCls}`}>
          <line x1="20" y1="8" x2="17" y2="31" stroke="#ffffff" strokeWidth="1.4" />
          <line x1="17" y1="31" x2="20" y2="54" stroke="#ffffff" strokeWidth="1.4" />
          <path d="M 19 8 Q 34 31 19 54" fill="none" stroke={bladeStroke} strokeWidth="6.4" strokeLinecap="round" />
          <path d="M 19 8 Q 34 31 19 54" fill="none" stroke={bladeFill} strokeWidth="2.8" strokeLinecap="round" />
        </g>

        {/* Minimal B&W feathered arrow */}
        <g className={`duel-bow-arrow ${stateCls}`}>
          <line x1="24" y1="31" x2="94" y2="31" stroke={bladeStroke} strokeWidth="5.4" strokeLinecap="round" />
          <line x1="24" y1="31" x2="94" y2="31" stroke={bladeFill} strokeWidth="2.4" strokeLinecap="round" />
          <polygon points="26,31 20,25 32,26 35,31" fill={bladeFill} stroke={bladeStroke} strokeWidth="1.5" strokeLinejoin="round" />
          <polygon points="26,31 20,37 32,36 35,31" fill={shadeFill} stroke={bladeStroke} strokeWidth="1.5" strokeLinejoin="round" />
          <polygon
            points="110,31 90,23.5 93.5,31 90,38.5"
            fill={bladeFill}
            stroke={bladeStroke}
            strokeWidth={isCrit ? '2.4' : '2'}
            strokeLinejoin="round"
          />
        </g>
      </svg>
    );
  }

  if (kind === 'magic') {
    return (
      <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
        <DuelWindTrail isHit={isHit} variant="linear" />
        <g className={`duel-magic-beam ${stateCls}`}>
          {/* Minimal monochrome arcane beam */}
          <path d="M 10 31 L 106 31" stroke="#ffffff" strokeWidth={isCrit ? '18' : '14'} strokeLinecap="round" opacity="0.22" />
          <path d="M 10 31 L 106 31" stroke={bladeStroke} strokeWidth={isCrit ? '11' : '9'} strokeLinecap="round" />
          <path d="M 10 31 L 106 31" stroke="#ffffff" strokeWidth={isCrit ? '5' : '3.8'} strokeLinecap="round" />
          <path
            d="M 14 31 Q 28 16 42 31 T 70 31 T 98 31"
            fill="none"
            stroke="#e4e4e7"
            strokeWidth="1.6"
            strokeLinecap="round"
            opacity="0.88"
          />
        </g>
        {/* Minimalist star/orb origin */}
        <circle className={`duel-magic-orb ${stateCls}`} cx="11" cy="31" r="6.5" fill="#ffffff" stroke={bladeStroke} strokeWidth="2.2" />
        <circle cx="11" cy="31" r="2.2" fill={bladeStroke} />
      </svg>
    );
  }

  if (kind === 'holy') {
    return (
      <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
        {/* Sacred B&W shockwave arcs */}
        <g className={`duel-holy-waves ${stateCls}`} aria-hidden="true">
          <path className="duel-holy-arc duel-holy-arc--1" d="M 38 14 Q 54 31 38 48" fill="none" stroke="#ffffff" strokeWidth="3" strokeLinecap="round" />
          <path className="duel-holy-arc duel-holy-arc--2" d="M 54 8 Q 74 31 54 54" fill="none" stroke="#e4e4e7" strokeWidth="2.4" strokeLinecap="round" />
          <path className="duel-holy-arc duel-holy-arc--3" d="M 72 4 Q 96 31 72 58" fill="none" stroke="#ffffff" strokeWidth="1.8" strokeLinecap="round" />
          <line className="duel-holy-ray" x1="28" y1="31" x2="104" y2="31" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" strokeDasharray="8 6" />
        </g>
        {/* Minimalist B&W holy symbol (cross + halo ring) */}
        <g className={`duel-holy-symbol ${stateCls}`} aria-hidden="true">
          <circle cx="20" cy="31" r="15" fill="none" stroke="#ffffff" strokeWidth="1.8" opacity="0.65" />
          <circle cx="20" cy="31" r="12" fill="#09090b" stroke="#ffffff" strokeWidth="1.6" />
          <rect x="17.5" y="19" width="5" height="24" rx="1" fill="#ffffff" stroke="#09090b" strokeWidth="1.2" />
          <rect x="11" y="26" width="18" height="5" rx="1" fill="#ffffff" stroke="#09090b" strokeWidth="1.2" />
        </g>
      </svg>
    );
  }

  // Natural attack: minimalist B&W triple claw tear marks
  const clawClass = isHit ? 'duel-claw--hit' : 'duel-claw--miss';
  return (
    <svg className="duel-weapon-svg" viewBox="0 0 116 62" preserveAspectRatio="xMidYMid meet">
      <g className={clawClass}>
        <path className="duel-claw-mark duel-claw-mark-1" d="M 18 14 Q 54 16 96 34" fill="none" stroke={bladeStroke} strokeWidth="7.5" strokeLinecap="round" />
        <path className="duel-claw-mark duel-claw-mark-2" d="M 14 28 Q 52 30 100 46" fill="none" stroke={bladeStroke} strokeWidth="8.5" strokeLinecap="round" />
        <path className="duel-claw-mark duel-claw-mark-3" d="M 22 42 Q 56 43 92 56" fill="none" stroke={bladeStroke} strokeWidth="7" strokeLinecap="round" />
        <path className="duel-claw-mark duel-claw-mark-1" d="M 21 15 Q 54 17 94 33" fill="none" stroke="#ffffff" strokeWidth={isCrit ? '3.4' : '2.6'} strokeLinecap="round" />
        <path className="duel-claw-mark duel-claw-mark-2" d="M 17 29 Q 52 31 98 45" fill="none" stroke="#ffffff" strokeWidth={isCrit ? '3.8' : '3'} strokeLinecap="round" />
        <path className="duel-claw-mark duel-claw-mark-3" d="M 25 43 Q 56 44 90 55" fill="none" stroke="#ffffff" strokeWidth={isCrit ? '3.2' : '2.4'} strokeLinecap="round" />
      </g>
    </svg>
  );
};

const DuelClashStage: React.FC<{ clash: DiceDuelClash; combatants?: Combatant[]; breakdown?: string }> = ({
  clash,
  combatants,
  breakdown,
}) => {
  const { outcome, attacker, target, extraTargets, statusBadge, weaponKind: explicitKind, weaponLabel, damageAmount } = clash;
  const isSleep = outcome === 'sleep' || statusBadge === 'sleep';
  const isTurn = outcome === 'turn' || statusBadge === 'turn';
  const isHit = outcome === 'hit' || outcome === 'crit';
  const isAllyAttacker = attacker.isPc || Boolean(attacker.isNpcAlly);

  const atkMatch = findDuelCombatant(attacker, combatants);
  const atkPortrait =
    atkMatch.combatant?.portraitUrl ||
    (!attacker.isPc ? resolveMonsterPortraitUrl(attacker.name, atkMatch.combatant?.portraitUrl) : undefined);

  const allTargets = [target, ...(extraTargets || [])];
  const isMultiTarget = allTargets.length > 1;
  const targetSizeCls = allTargets.length >= 4 ? ' duel-token-wrap--xs' : isMultiTarget ? ' duel-token-wrap--sm' : '';

  const weaponKind: DuelWeaponKind = explicitKind
    ? explicitKind
    : isTurn
      ? 'holy'
      : isSleep
        ? 'magic'
        : resolveDuelWeaponKind(weaponLabel, breakdown, attacker.isPc);

  const isDestroyedTurn = isTurn && /destruid/i.test(weaponLabel || '');
  const verdictLabel = isTurn
    ? outcome === 'miss'
      ? '¡RESISTEN!'
      : isDestroyedTurn
        ? allTargets.length > 1
          ? '¡DESTRUIDOS!'
          : '¡DESTRUIDO!'
        : allTargets.length > 1
          ? '¡EXPULSADOS!'
          : '¡EXPULSADO!'
    : isSleep
      ? outcome === 'miss'
        ? 'SIN EFECTO'
        : allTargets.length > 1
          ? '¡DORMIDOS!'
          : '¡DORMIDO!'
      : outcome === 'crit'
        ? '¡CRÍTICO!'
        : outcome === 'hit'
          ? '¡IMPACTO!'
          : outcome === 'fumble'
            ? '¡PIFIA!'
            : '¡FALLO!';

  const stageKind = isTurn ? (outcome === 'miss' ? 'turn-miss' : 'turn') : isSleep ? 'sleep' : outcome;
  const stampKind = isTurn ? (outcome === 'miss' ? 'miss' : 'turn') : isSleep && outcome !== 'miss' ? 'sleep' : outcome;

  return (
    <div className={`duel-stage duel-stage--${stageKind}`}>
      {isHit && <div className="duel-flash" aria-hidden="true" />}
      {isTurn && outcome !== 'miss' && <div className="duel-holy-flash" aria-hidden="true" />}

      <div className={`duel-fighters-row${isMultiTarget ? ' duel-fighters-row--multi' : ''}`}>
        {/* Attacker / Caster (Left) */}
        <div className="duel-fighter duel-fighter--attacker">
          <div className="duel-token-wrap">
            <DuelFighterToken participant={attacker} portraitUrl={atkPortrait} />
          </div>
          <div className={`duel-name-plate ${isAllyAttacker ? 'duel-name-plate--pc' : 'duel-name-plate--enemy'}`} title={attacker.name}>
            {attacker.name}
          </div>
        </div>

        {/* Center weapon/spell/claw/holy attack graphic (aligned with tokens above names) */}
        <div className="duel-arrow-bridge" aria-hidden="true">
          <DuelWeaponGraphic kind={weaponKind} outcome={outcome} />

          {isHit && (
            <svg
              className={`duel-burst${outcome === 'crit' ? ' duel-burst--crit' : ''}`}
              viewBox="0 0 60 60"
              aria-hidden="true"
            >
              <polygon
                points="30,2 37,20 57,15 43,30 57,45 37,40 30,58 23,40 3,45 17,30 3,15 23,20"
                fill={outcome === 'crit' ? '#fde047' : '#fef08a'}
                stroke={outcome === 'crit' ? '#dc2626' : '#ef4444'}
                strokeWidth="3"
                strokeLinejoin="round"
              />
              <polygon
                points="30,13 34,25 46,23 37,30 46,37 34,35 30,47 26,35 14,37 23,30 14,23 26,25"
                fill="#ffffff"
              />
            </svg>
          )}
        </div>

        {/* Target / Affected Enemies (Right) */}
        <div className="duel-fighter duel-fighter--target">
          <div className="duel-targets-cluster">
            {allTargets.map((t, idx) => {
              const tMatch = findDuelCombatant(t, combatants);
              const tPortrait =
                tMatch.combatant?.portraitUrl ||
                (!t.isPc ? resolveMonsterPortraitUrl(t.name, tMatch.combatant?.portraitUrl) : undefined);
              const isAllyTgt = t.isPc || Boolean(t.isNpcAlly);
              const showZzz = isSleep && outcome !== 'miss';
              const showTurned = isTurn && outcome !== 'miss';
              return (
                <div key={t.id || `${t.name}-${idx}`} className="duel-target-entry">
                  <div className={`duel-token-wrap${targetSizeCls}`}>
                    <DuelFighterToken participant={t} portraitUrl={tPortrait} asleep={showZzz} turned={showTurned} />
                    {isHit && idx === 0 && <div className="duel-slash" aria-hidden="true" />}
                    {showZzz && (
                      <div className="duel-zzz-wrap" aria-hidden="true">
                        <span className="duel-zzz duel-zzz--1">z</span>
                        <span className="duel-zzz duel-zzz--2">z</span>
                        <span className="duel-zzz duel-zzz--3">Z</span>
                      </div>
                    )}
                    {showTurned && (
                      <div className="duel-turn-badge" aria-hidden="true">
                        {isDestroyedTurn ? (
                          <svg viewBox="0 0 24 24" width="16" height="16">
                            <path d="M5 5l14 14M19 5L5 19" stroke="#ffffff" strokeWidth="3.2" strokeLinecap="round" />
                          </svg>
                        ) : (
                          <span>»</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div
                    className={`duel-name-plate ${isAllyTgt ? 'duel-name-plate--pc' : 'duel-name-plate--enemy'}`}
                    style={isMultiTarget ? { fontSize: allTargets.length >= 4 ? '0.62rem' : '0.68rem', padding: '2px 4px' } : undefined}
                    title={t.name}
                  >
                    {t.name}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      <div className="duel-verdict-row">
        <span className={`duel-verdict-stamp duel-verdict-stamp--${stampKind}`}>
          {verdictLabel}
        </span>
        {isHit && typeof damageAmount === 'number' && damageAmount > 0 && (
          <span
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: '1.22rem',
              letterSpacing: '0.04em',
              color: outcome === 'crit' ? '#fef08a' : '#fecaca',
              background: 'rgba(0,0,0,0.65)',
              border: `1.5px solid ${outcome === 'crit' ? '#f59e0b' : '#f87171'}`,
              padding: '2px 8px',
              lineHeight: 1.05,
            }}
          >
            -{damageAmount} PG
          </span>
        )}
      </div>

      {weaponLabel && (
        <div className="duel-weapon-tag" style={{ textAlign: 'center' }} title={weaponLabel}>
          {weaponLabel}
        </div>
      )}
    </div>
  );
};

export type DiceAnimStyle = '3d' | 'classic';
export const DICE_ANIM_STORAGE_KEY = 'ose_dice_anim_style';
const DICE_ANIM_EVENT = 'ose-dice-anim-style-change';

function readSavedDiceAnimStyle(): DiceAnimStyle {
  try {
    return localStorage.getItem(DICE_ANIM_STORAGE_KEY) === 'classic' ? 'classic' : '3d';
  } catch {
    return '3d';
  }
}

function PolyhedralDie({
  die,
  totalCount,
  settled = false,
  animStyle = '3d',
  rollId,
}: {
  die: DieRender;
  totalCount: number;
  settled?: boolean;
  animStyle?: DiceAnimStyle;
  rollId?: string;
}) {
  const faces = die.faces;
  const result = die.result;
  const sizeClass = totalCount > 6 ? 'dice-tiny' : totalCount > 3 ? 'dice-small' : '';
  const dieFill = die.tone === 'ally' ? '#14532d' : die.tone === 'enemy' ? '#7f1d1d' : '#222';
  const dieStroke = die.tone === 'ally' ? '#86efac' : die.tone === 'enemy' ? '#fca5a5' : '#fff';

  if (animStyle === '3d') {
    const boxSize = settled ? 108 : totalCount > 6 ? 72 : totalCount > 3 ? 98 : 132;
    const canvasNode = (
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          marginTop: settled ? '-12px' : totalCount > 6 ? '-4px' : '-10px',
          filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.38))',
        }}
      >
        <DiceCanvas3D die={die} size={boxSize} settled={settled} rollId={rollId} />
      </div>
    );

    if (!die.label) return canvasNode;

    const badgeBg = die.tone === 'ally' ? '#15803d' : die.tone === 'enemy' ? '#b91c1c' : '#222';
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
        {canvasNode}
        <span
          style={{
            fontFamily: 'var(--font-heading)',
            fontSize: '0.78rem',
            fontWeight: 'bold',
            letterSpacing: '0.06em',
            textTransform: 'uppercase',
            color: '#fff',
            background: badgeBg,
            border: `1.5px solid ${dieStroke}`,
            padding: '1px 7px',
          }}
        >
          {die.label}
        </span>
      </div>
    );
  }

  let fz = '42';
  let tY = '65';
  let shape: React.ReactNode;

  if (faces === 20) {
    fz = '24';
    tY = '62';
    shape = (
      <>
        <polygon points="50,5 93,28 93,72 50,95 7,72 7,28" fill={dieFill} stroke={dieStroke} strokeWidth="3" strokeLinejoin="round" />
        <polygon points="30,45 70,45 50,75" fill="none" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="5" x2="30" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="5" x2="70" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="93" y1="28" x2="70" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="93" y1="72" x2="70" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="93" y1="72" x2="50" y2="75" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="95" x2="50" y2="75" stroke={dieStroke} strokeWidth="2" />
        <line x1="7" y1="72" x2="50" y2="75" stroke={dieStroke} strokeWidth="2" />
        <line x1="7" y1="72" x2="30" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="7" y1="28" x2="30" y2="45" stroke={dieStroke} strokeWidth="2" />
      </>
    );
  } else if (faces === 12) {
    fz = '26';
    tY = '62';
    shape = (
      <polygon points="50,5 88,18 98,58 68,92 32,92 2,58 12,18" fill={dieFill} stroke={dieStroke} strokeWidth="3" />
    );
  } else if (faces === 10 || faces === 100) {
    fz = '28';
    tY = '75';
    shape = (
      <>
        <polygon points="50,5 95,35 50,95 5,35" fill={dieFill} stroke={dieStroke} strokeWidth="3" />
        <polyline points="5,35 25,45 50,35 75,45 95,35" fill="none" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="5" x2="25" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="5" x2="50" y2="35" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="5" x2="75" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="95" x2="25" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="95" x2="75" y2="45" stroke={dieStroke} strokeWidth="2" />
      </>
    );
  } else if (faces === 8) {
    fz = '26';
    tY = '75';
    shape = (
      <>
        <polygon points="50,5 95,50 50,95 5,50" fill={dieFill} stroke={dieStroke} strokeWidth="3" />
        <polygon points="30,45 70,45 50,95" fill="none" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="5" x2="30" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="50" y1="5" x2="70" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="5" y1="50" x2="30" y2="45" stroke={dieStroke} strokeWidth="2" />
        <line x1="95" y1="50" x2="70" y2="45" stroke={dieStroke} strokeWidth="2" />
      </>
    );
  } else if (faces === 4) {
    fz = '30';
    tY = '70';
    shape = <polygon points="50,15 95,85 5,85" fill={dieFill} stroke={dieStroke} strokeWidth="4" />;
  } else {
    fz = '42';
    tY = '65';
    shape = <rect x="10" y="10" width="80" height="80" rx="10" fill={dieFill} stroke={dieStroke} strokeWidth="4" />;
  }

  const svgNode = (
    <svg
      className={`dice-vector ${sizeClass}${settled ? '' : ' dice-tumbling'}`}
      viewBox="0 0 100 100"
      style={settled ? { width: '68px', height: '68px' } : undefined}
    >
      {shape}
      <text
        className={settled ? undefined : 'dice-result-text'}
        x="50"
        y={tY}
        fill="white"
        fontSize={fz}
        textAnchor="middle"
        fontFamily="var(--font-heading)"
        fontWeight="bold"
        style={settled ? { opacity: 1 } : undefined}
      >
        {die.displayText !== undefined ? die.displayText : result}
      </text>
    </svg>
  );

  if (!die.label) return svgNode;

  const badgeBg = die.tone === 'ally' ? '#15803d' : die.tone === 'enemy' ? '#b91c1c' : '#222';
  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '4px' }}>
      {svgNode}
      <span
        style={{
          fontFamily: 'var(--font-heading)',
          fontSize: '0.78rem',
          fontWeight: 'bold',
          letterSpacing: '0.06em',
          textTransform: 'uppercase',
          color: '#fff',
          background: badgeBg,
          border: `1.5px solid ${dieStroke}`,
          padding: '1px 7px',
        }}
      >
        {die.label}
      </span>
    </div>
  );
}

function renderHighlightedLine(text: string): React.ReactNode {
  const parts = text.split(/(gravemente herido|moderadamente herido|herido leve|¡?IMPACTO!?|\d+\s*PG\s*de\s*da[nñ]o|\d+\s*punto\(s\)\s*de\s*da[nñ]o|\d+\s*de\s*da[nñ]o)/gi);
  return parts.map((part, i) => {
    const low = part.toLowerCase();
    if (/gravemente herido/.test(low)) {
      return (
        <span
          key={i}
          style={{
            background: '#b71c1c',
            color: '#fff',
            padding: '1px 5px',
            borderRadius: '2px',
            fontWeight: 'bold',
          }}
        >
          {part}
        </span>
      );
    }
    if (/moderadamente herido/.test(low)) {
      return (
        <span
          key={i}
          style={{
            background: '#c2410c',
            color: '#fff',
            padding: '1px 5px',
            borderRadius: '2px',
            fontWeight: 'bold',
          }}
        >
          {part}
        </span>
      );
    }
    if (/herido leve/.test(low)) {
      return (
        <span
          key={i}
          style={{
            background: '#a16207',
            color: '#fff',
            padding: '1px 5px',
            borderRadius: '2px',
            fontWeight: 'bold',
          }}
        >
          {part}
        </span>
      );
    }
    if (/impacto|pg\s*de\s*da[nñ]o|punto\(s\)\s*de\s*da[nñ]o|de\s*da[nñ]o/.test(low)) {
      return (
        <strong key={i} style={{ color: '#b71c1c', fontSize: '1.08em' }}>
          {part}
        </strong>
      );
    }
    return <React.Fragment key={i}>{part}</React.Fragment>;
  });
}

function renderBreakdownLines(breakdown: string, hideRedundantFall = false): React.ReactNode {
  const lines = breakdown
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean)
    .filter((line) => !(hideRedundantFall && /†|☠|cae abatido|abatido al suelo|ha ca[ií]do/i.test(line)));

  if (lines.length === 0) return null;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', textAlign: 'left', margin: '4px 0' }}>
      {lines.map((line, idx) => {
        const isFall = /†|☠|cae abatido|abatido al suelo|derrotad[oa]/i.test(line);
        const isHit = /¡?impacto!?|causa\s+\d+\s*pg|causando\s+\d+/i.test(line);
        const isMiss = /→\s*fallo|pifia natural|sin causar da[nñ]o|fuera de alcance/i.test(line);
        const isSpellOrSpecial = /lanza\s+|expulsar no muertos|moral enemiga/i.test(line);

        if (isFall) {
          return (
            <div
              key={idx}
              style={{
                background: '#7f1d1d',
                color: '#fff',
                border: '2px solid #450a0a',
                padding: '9px 11px',
                fontSize: '1.08rem',
                fontWeight: 'bold',
                lineHeight: 1.35,
                letterSpacing: '0.02em',
                textAlign: 'center',
              }}
            >
              {line}
            </div>
          );
        }

        if (isHit) {
          return (
            <div
              key={idx}
              style={{
                background: '#ffebee',
                color: '#7f1d1d',
                borderLeft: '5px solid #b71c1c',
                padding: '8px 10px',
                fontSize: '1.02rem',
                fontWeight: 'bold',
                lineHeight: 1.4,
              }}
            >
              {renderHighlightedLine(line)}
            </div>
          );
        }

        if (isSpellOrSpecial) {
          return (
            <div
              key={idx}
              style={{
                background: '#f3f4f6',
                color: '#111',
                borderLeft: '4px solid #1f2937',
                padding: '7px 10px',
                fontSize: '0.96rem',
                lineHeight: 1.38,
              }}
            >
              {renderHighlightedLine(line)}
            </div>
          );
        }

        if (isMiss) {
          return (
            <div
              key={idx}
              style={{
                color: '#555',
                borderLeft: '3px solid #ccc',
                padding: '4px 9px',
                fontSize: '0.9rem',
                lineHeight: 1.35,
              }}
            >
              {line}
            </div>
          );
        }

        return (
          <div
            key={idx}
            style={{
              color: '#111',
              fontSize: '0.95rem',
              lineHeight: 1.38,
              padding: '2px 4px',
            }}
          >
            {renderHighlightedLine(line)}
          </div>
        );
      })}
    </div>
  );
}

function extractBigTotal(narrative: DiceNarrative): string | null {
  if (narrative.isSecret) return null;
  if (narrative.versusRolls) return null;
  if (narrative.totalValue !== undefined && narrative.totalValue !== null && String(narrative.totalValue).trim() !== '') {
    return String(narrative.totalValue);
  }
  const bd = (narrative.breakdown || '').trim();
  const lines = bd.split('\n').map((l) => l.trim()).filter(Boolean);
  if (/\bvs\b/i.test(bd) && narrative.dice && narrative.dice.some((d) => d.label || d.tone)) {
    return null;
  }
  if (lines.length === 1) {
    // Prefer trailing "= X" (e.g. "2d6 (2+5) +0 CAR = 7" or "1d20 (14) +2 = 16")
    const eqEnd = bd.match(/=\s*(-?\d+)(?:\s*(?:vs|\/|→|\(|$))/i);
    if (eqEnd) return eqEnd[1];
  } else {
    // Check if the first line is a clean single roll equation (e.g. "1d20 (14) +2 = 16 vs CA 12")
    const eqFirst = lines[0]?.match(/=\s*(-?\d+)\s*(?:vs\b|→|$)/i);
    const hasMultipleRolls = lines.filter((l) => /→|vs\s*CA/i.test(l)).length > 1;
    if (eqFirst && !hasMultipleRolls) return eqFirst[1];
  }
  // Check finalResult for explicit leading total (e.g. "7: Incierta" or "TOTAL: 14")
  const frTotal = (narrative.finalResult || '').match(/(?:^|\bTOTAL[:\s]+)(-?\d+)(?=\s*[:·—]|$)/i);
  if (frTotal) return frTotal[1];

  // Fallback for single-line dice rolls without modifiers (never sum opposed labeled dice)
  if (narrative.dice && narrative.dice.length > 0 && lines.length <= 2 && !narrative.dice.some((d) => d.label)) {
    const sum = narrative.dice.reduce((acc, d) => acc + d.result, 0);
    return String(sum);
  }
  return null;
}

export const DiceOverlay: React.FC<DiceOverlayProps> = ({ narrative, combatants, onClose, devRevealAction }) => {
  const [showPanel, setShowPanel] = useState(false);
  const [animStyle, setAnimStyle] = useState<DiceAnimStyle>(() => readSavedDiceAnimStyle());

  useEffect(() => {
    const sync = () => setAnimStyle(readSavedDiceAnimStyle());
    window.addEventListener(DICE_ANIM_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(DICE_ANIM_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  const toggleAnimStyle = () => {
    const next: DiceAnimStyle = animStyle === '3d' ? 'classic' : '3d';
    setAnimStyle(next);
    try {
      localStorage.setItem(DICE_ANIM_STORAGE_KEY, next);
    } catch {
      // ignore
    }
    window.dispatchEvent(new Event(DICE_ANIM_EVENT));
  };

  useEffect(() => {
    if (!narrative) {
      setShowPanel(false);
      return;
    }
    setShowPanel(false);
    const delayMs = narrative.dice.length > 0 ? (animStyle === '3d' ? 1340 : 760) : 120;
    const t = window.setTimeout(() => setShowPanel(true), delayMs);
    return () => clearTimeout(t);
  }, [narrative?.id]);

  if (!narrative) return null;

  const duelClash = narrative.duelClash;
  const duelOutcome = duelClash?.outcome;
  const hasFallInFinal = /†|☠|cae abatido|abatido|ha ca[ií]do|derrota/i.test(narrative.finalResult || '');
  const hasHitInFinal = /impacto|da[nñ]o/i.test(narrative.finalResult || '');
  const isSuccess = narrative.statusType === 'success';
  const isFailure = narrative.statusType === 'failure' || hasFallInFinal || (hasHitInFinal && !isSuccess);

  const normFinal = (narrative.finalResult || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim();
  const isRedundantDuelFinal =
    Boolean(duelClash) &&
    !hasFallInFinal &&
    /^(?:[¡!¿?\s]*)(?:exito[!:\s·-]*)*(?:expulsad|destruid|resisten|fallo|pifia|impacto|critico|sin efecto|sin objetivos|duerme|dormid|\d+\s*dormid)/.test(
      normFinal
    );

  const bigTotal = duelClash ? null : extractBigTotal(narrative);

  const accentColor = isFailure ? '#b91c1c' : isSuccess ? '#15803d' : '#111111';
  const accentBg = isFailure ? '#fef2f2' : isSuccess ? '#f0fdf4' : '#f3f4f6';
  const finalColor = hasFallInFinal ? '#ffffff' : accentColor;

  const isVersus = Boolean(narrative.versusRolls);
  const revealStyle: React.CSSProperties = {
    opacity: showPanel ? 1 : 0,
    visibility: showPanel ? 'visible' : 'hidden',
    pointerEvents: showPanel ? 'auto' : 'none',
    transform: showPanel ? 'translateY(0)' : 'translateY(6px)',
    transition: 'opacity 200ms ease-out, transform 200ms ease-out',
  };

  return (
    <div id="dice-result-overlay" className={isVersus ? 'dice-overlay--transparent' : undefined}>
      {!isVersus && (
        <div id="dice-animation-container">
          {narrative.dice.map((d, idx) => (
            <PolyhedralDie
              key={`${narrative.id}-${idx}-${animStyle}`}
              die={d}
              totalCount={narrative.dice.length}
              animStyle={animStyle}
              rollId={narrative.id}
            />
          ))}
        </div>
      )}

      <div
        className={`dice-result-panel${isVersus ? ' dice-result-panel--transparent' : ''}${showPanel && duelOutcome ? ` dice-panel--${duelOutcome}` : ''}`}
        id="dice-result-panel"
        style={{
          width: isVersus ? 'min(86vw, 350px)' : 'min(92vw, 440px)',
          maxWidth: isVersus ? '350px' : '440px',
          padding: isVersus ? '8px' : '12px',
          ...(isVersus ? {} : revealStyle),
        }}
      >
        <h3
          style={{
            borderBottom: isVersus ? '2px solid rgba(255, 255, 255, 0.45)' : '2px solid black',
            color: isVersus ? '#ffffff' : undefined,
            textShadow: isVersus ? '0 2px 8px rgba(0, 0, 0, 0.92)' : undefined,
            marginBottom: '4px',
            paddingBottom: '4px',
            fontSize: '1.16rem',
            ...(isVersus ? revealStyle : {}),
          }}
          id="result-title"
        >
          {narrative.title}
        </h3>

        {duelClash && (
          showPanel ? (
            <DuelClashStage
              key={narrative.id}
              clash={duelClash}
              combatants={combatants}
              breakdown={narrative.breakdown}
            />
          ) : (
            <div style={{ height: '148px' }} aria-hidden="true" />
          )
        )}

        {narrative.versusRolls ? (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '12px',
              margin: '10px auto 12px',
              padding: '6px 4px',
            }}
          >
            {(
              [
                {
                  faces: narrative.dice[0]?.faces || 6,
                  result: narrative.versusRolls.leftValue,
                  label: narrative.versusRolls.leftLabel,
                  tone: narrative.versusRolls.leftTone || narrative.dice[0]?.tone || 'ally',
                },
                null,
                {
                  faces: narrative.dice[1]?.faces || 6,
                  result: narrative.versusRolls.rightValue,
                  label: narrative.versusRolls.rightLabel,
                  tone: narrative.versusRolls.rightTone || narrative.dice[1]?.tone || 'enemy',
                },
              ] as const
            ).map((side, idx) =>
              !side ? (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    fontFamily: 'var(--font-heading)',
                    fontWeight: 'bold',
                    fontSize: '1.05rem',
                    color: '#f3f4f6',
                    textShadow: '0 2px 6px rgba(0, 0, 0, 0.92)',
                    letterSpacing: '0.05em',
                    paddingBottom: '18px',
                    ...revealStyle,
                  }}
                >
                  VS
                </div>
              ) : (
                <div key={idx} style={{ display: 'flex', justifyContent: 'center', filter: 'drop-shadow(0 4px 10px rgba(0, 0, 0, 0.65))' }}>
                  <PolyhedralDie
                    key={`${narrative.id}-vs-${idx}-${animStyle}`}
                    die={{
                      faces: side.faces,
                      result: typeof side.result === 'number' ? side.result : parseInt(String(side.result), 10) || 0,
                      label: side.label,
                      tone: side.tone,
                    }}
                    totalCount={2}
                    animStyle={animStyle}
                    rollId={narrative.id}
                  />
                </div>
              )
            )}
          </div>
        ) : (
          bigTotal !== null && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  margin: '6px auto 8px',
                  padding: '6px 20px',
                  minWidth: '88px',
                  width: 'fit-content',
                  background: accentBg,
                  border: `3px solid ${accentColor}`,
                  color: accentColor,
                  fontFamily: 'var(--font-display)',
                  fontSize: '3.2rem',
                  lineHeight: 1,
                  letterSpacing: '0.02em',
                }}
              >
                {bigTotal}
              </div>
            )
          )}

          {!isVersus && (
            <div id="result-breakdown">
              {renderBreakdownLines(narrative.breakdown, Boolean(duelClash && hasFallInFinal))}
            </div>
          )}
          {!isRedundantDuelFinal && narrative.finalResult && (
            <div
              id="result-final"
              className="result-highlight"
              style={{
                color: finalColor,
                fontSize: hasFallInFinal || hasHitInFinal ? '1.3rem' : '1.22rem',
                fontWeight: 'bold',
                fontFamily: 'var(--font-heading)',
                letterSpacing: '0.04em',
                textTransform: 'uppercase',
                marginTop: '4px',
                padding: hasFallInFinal ? '8px 10px' : '6px 8px',
                background: hasFallInFinal ? '#7f1d1d' : accentBg,
                border: hasFallInFinal ? '2px solid #450a0a' : `2px solid ${accentColor}`,
                ...(isVersus ? revealStyle : {}),
              }}
            >
              {narrative.finalResult}
            </div>
          )}
          {devRevealAction && (
            <button
              type="button"
              className="btn-action"
              style={{
                justifyContent: 'center',
                marginTop: '6px',
                fontSize: '0.82rem',
                padding: '6px 8px',
                width: '100%',
                background: '#111827',
                color: '#00ff88',
                border: '1.5px solid #00ff88',
                ...(isVersus ? revealStyle : {}),
              }}
              onClick={devRevealAction.onReveal}
            >
              {devRevealAction.label || '[DEV] VER RESULTADO REAL'}
            </button>
          )}
          <button
            type="button"
            className="btn-action"
            style={{
              justifyContent: 'center',
              marginTop: '6px',
              fontSize: '1.05rem',
              padding: '8px',
              width: '100%',
              ...(isVersus ? { border: '1.5px solid rgba(255, 255, 255, 0.45)', ...revealStyle } : {}),
            }}
            onClick={onClose}
          >
            ACEPTAR
          </button>
          {narrative.dice.length > 0 && (
            <button
              type="button"
              onClick={toggleAnimStyle}
              style={{
                marginTop: '4px',
                background: isVersus ? 'rgba(0, 0, 0, 0.45)' : 'transparent',
                color: isVersus ? '#e2e8f0' : '#475569',
                border: isVersus ? '1px solid rgba(255, 255, 255, 0.35)' : '1px solid #cbd5e1',
                fontSize: '0.68rem',
                fontFamily: 'var(--font-heading)',
                letterSpacing: '0.04em',
                padding: '3px 8px',
                cursor: 'pointer',
                width: '100%',
                textTransform: 'uppercase',
                ...(isVersus ? revealStyle : {}),
              }}
            >
              {animStyle === '3d' ? 'Dados: Estilo 3D · Volver a clásicos' : 'Dados: Clásicos · Probar estilo 3D'}
            </button>
          )}
        </div>
    </div>
  );
};
