import { stripAccents } from '../data/oseRules';
import type {
  AoeSpec,
  Combatant,
  ConnectedPlayer,
  GridCalibration,
  RuleEdition,
  SaveCode,
  SaveSpec,
} from '../types/ose';
import { getGridMetrics, getTokenVisualSizePx } from './gridFootprint';
import { isWallCrossed } from './mapCollision';

export function getSaveCodeIndex(code: SaveCode): number {
  switch (code) {
    case 'M':
      return 0;
    case 'V':
      return 1;
    case 'P':
      return 2;
    case 'A':
      return 3;
    case 'H':
    default:
      return 4;
  }
}

export function getSaveCodeLabel(code: SaveCode): string {
  switch (code) {
    case 'M':
      return 'Muerte / Veneno (M)';
    case 'V':
      return 'Varitas (V)';
    case 'P':
      return 'Parálisis / Petrificación (P)';
    case 'A':
      return 'Aliento de Dragón (A)';
    case 'H':
    default:
      return 'Hechizos / Conjuros (H)';
  }
}

export function parseSaveThresholds(tsRaw: string | undefined | null): [number, number, number, number, number] {
  const fallback: [number, number, number, number, number] = [14, 15, 16, 17, 18];
  if (!tsRaw) return fallback;
  const raw = String(tsRaw);
  const mMatch = raw.match(/M\s*(\d+)/i);
  const vMatch = raw.match(/V\s*(\d+)/i);
  const pMatch = raw.match(/P\s*(\d+)/i);
  const aMatch = raw.match(/A\s*(\d+)/i);
  const hMatch = raw.match(/H\s*(\d+)/i);
  if (mMatch && vMatch && pMatch && aMatch && hMatch) {
    return [
      parseInt(mMatch[1], 10),
      parseInt(vMatch[1], 10),
      parseInt(pMatch[1], 10),
      parseInt(aMatch[1], 10),
      parseInt(hMatch[1], 10),
    ];
  }
  const nums = raw.match(/\d+/g)?.map((n) => parseInt(n, 10)) || [];
  if (nums.length >= 5) {
    return [nums[0], nums[1], nums[2], nums[3], nums[4]];
  }
  return fallback;
}

export function getWisdomSaveMod(sabScore: number | undefined): number {
  if (typeof sabScore !== 'number') return 0;
  if (sabScore <= 3) return -3;
  if (sabScore <= 5) return -2;
  if (sabScore <= 8) return -1;
  if (sabScore <= 12) return 0;
  if (sabScore <= 15) return 1;
  if (sabScore <= 17) return 2;
  return 3;
}

export function getCombatantSaveTarget(
  c: Combatant,
  code: SaveCode,
  player?: ConnectedPlayer | null
): { target: number; mod: number } {
  const tsStr = player?.saves || (c.fullStats && 'ts' in c.fullStats ? c.fullStats.ts : undefined);
  const thresholds = parseSaveThresholds(tsStr);
  const target = thresholds[getSaveCodeIndex(code)] ?? 15;

  const effects = player?.effects || c.effects || [];
  const buffSave = effects.reduce((sum, e) => sum + (Number(e.save) || 0), 0);
  const wisScore = player?.savedSnapshot?.abilities?.sab;
  const wisMod = code === 'V' || code === 'H' ? getWisdomSaveMod(wisScore) : 0;

  return { target, mod: buffSave + wisMod };
}

export function isCombatantElf(c: Combatant, player?: ConnectedPlayer | null): boolean {
  const cls = stripAccents(player?.charClass || '');
  const race = stripAccents(player?.race || '');
  const nm = stripAccents(c.name || '');
  return cls === 'elfo' || race === 'elfo' || race === 'drow' || race === 'semielfo' || /\belfo\b/.test(nm);
}

export function classifyMonsterAttackSpec(
  actorName: string,
  atkName: string,
  notes: string[],
  hdCount = 1
): SaveSpec | null {
  const monKey = stripAccents(actorName || '');
  const atkKey = stripAccents(atkName || '');
  const notesText = stripAccents((notes || []).join(' '));

  // 1. Breath weapons, gazes, spits, auras, songs
  if (atkKey.includes('aliento')) {
    if (monKey.includes('dragon azul')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: 'CURRENT_HP',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'line', rangeFt: 100, widthFt: 5 },
        summary: 'Línea de rayos de 100’ × 5’ · Daño = PG actuales del dragón (mitad con salvación A).',
      };
    }
    if (monKey.includes('dragon negro')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: 'CURRENT_HP',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'line', rangeFt: 60, widthFt: 5 },
        summary: 'Línea de ácido de 60’ × 5’ · Daño = PG actuales del dragón (mitad con salvación A).',
      };
    }
    if (monKey.includes('dragon blanco')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: 'CURRENT_HP',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'cone', rangeFt: 80, widthFt: 30 },
        summary: 'Cono de frío de 80’ (30’ ancho) · Daño = PG actuales del dragón (mitad con salvación A).',
      };
    }
    if (monKey.includes('dragon rojo')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: 'CURRENT_HP',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'cone', rangeFt: 90, widthFt: 30 },
        summary: 'Cono de fuego de 90’ (30’ ancho) · Daño = PG actuales del dragón (mitad con salvación A).',
      };
    }
    if (monKey.includes('dragon dorado')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: 'CURRENT_HP',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'cone', rangeFt: 90, widthFt: 30 },
        summary: 'Cono de fuego / nube de 90’ · Daño = PG actuales del dragón (mitad con salvación A).',
      };
    }
    if (monKey.includes('dragon verde')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: 'CURRENT_HP',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'sphere', rangeFt: 50, radiusFt: 20 },
        summary: 'Nube de gas de cloro de 50’×40’ · Daño = PG actuales del dragón (mitad con salvación A).',
      };
    }
    if (monKey.includes('tortuga dragon')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: 'CURRENT_HP',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'cone', rangeFt: 90, widthFt: 30 },
        summary: 'Nube de vapor de 90’×30’ · Daño = PG actuales (mitad con salvación A).',
      };
    }
    if (monKey.includes('dragon marino')) {
      return {
        saveType: 'M',
        effectOnFail: 'death',
        autoHit: true,
        aoe: { shape: 'sphere', rangeFt: 100, radiusFt: 10 },
        summary: 'Escupitajo venenoso (20’ diám., alcance 100’) · Salvación contra Muerte/Veneno (M) o muere.',
      };
    }
    if (monKey.includes('quimera')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: '3d6',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'cone', rangeFt: 50, widthFt: 10 },
        summary: 'Cono de fuego de 50’×10’ · 3d6 de daño (mitad con salvación A).',
      };
    }
    if (monKey.includes('gorgona')) {
      return {
        saveType: 'P',
        effectOnFail: 'petrify',
        autoHit: true,
        aoe: { shape: 'cone', rangeFt: 60, widthFt: 10 },
        summary: 'Aliento petrificante de 60’×10’ · Salvación contra Petrificación (P) o convertido en piedra.',
      };
    }
    if (monKey.includes('perro del infierno')) {
      const diceN = Math.max(1, Math.min(12, Math.round(hdCount || 3)));
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: `${diceN}d6`,
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'single', rangeFt: 10 },
        summary: `Aliento de fuego (${diceN}d6, 1 objetivo) · Mitad con salvación contra Aliento (A).`,
      };
    }
    // Generic fallback breath weapon
    const dmgMatch = atkKey.match(/\b(\d+d\d+(?:[+-]\d+)?)\b/);
    return {
      saveType: 'A',
      effectOnFail: 'half_damage',
      damageFormula: dmgMatch ? dmgMatch[1] : '3d6',
      halfOnSave: true,
      autoHit: true,
      aoe: { shape: 'cone', rangeFt: 60, widthFt: 20 },
      summary: `Arma de aliento (${dmgMatch ? dmgMatch[1] : '3d6'}) · Mitad con salvación contra Aliento (A).`,
    };
  }

  if (atkKey.includes('escupitajo')) {
    if (monKey.includes('lorggoide')) {
      return {
        saveType: 'A',
        effectOnFail: 'half_damage',
        damageFormula: '3d6',
        halfOnSave: true,
        autoHit: true,
        aoe: { shape: 'single', rangeFt: 30 },
        summary: 'Escupitajo ácido (30’, 3d6) · Mitad con salvación contra Aliento (A).',
      };
    }
    if (monKey.includes('cobra')) {
      return {
        saveType: 'M',
        effectOnFail: 'blind',
        onMeleeHitOnly: true,
        debuffEffect: { name: 'Ceguera (veneno cobra)', ac: -2, atk: -4, duration: null, unit: 'turns' },
        summary: 'Escupitajo cegador · Salvación contra Veneno (M) o ceguera permanente (-4 ataque / -2 CA).',
      };
    }
    if (monKey.includes('langosta cavernaria')) {
      return {
        saveType: 'M',
        effectOnFail: 'nausea',
        autoHit: true,
        aoe: { shape: 'single', rangeFt: 10 },
        debuffEffect: { name: 'Hedor nauseabundo', atk: -2, duration: 10, unit: 'rounds' },
        summary: 'Escupitajo fétido · Salvación contra Veneno (M) o náuseas incapacitantes.',
      };
    }
  }

  if (atkKey.includes('aura de')) {
    return {
      saveType: 'A',
      effectOnFail: 'negate_damage',
      damageFormula: '1d8',
      halfOnSave: false,
      autoHit: true,
      aoe: { shape: 'aura', rangeFt: 20, radiusFt: 20, centeredOnCaster: true },
      summary: 'Aura elemental de 20’ de radio · 1d8 de daño si no se supera salvación A.',
    };
  }

  if (atkKey.includes('mirada')) {
    if (monKey.includes('vampiro')) {
      return {
        saveType: 'H',
        saveMod: -2,
        effectOnFail: 'charm',
        autoHit: true,
        aoe: { shape: 'single', rangeFt: 30 },
        debuffEffect: { name: 'Embrujado (Vampiro)', atk: 0, duration: null, unit: 'turns' },
        summary: 'Mirada subyugante (-2 a salvación H) o queda embrujado.',
      };
    }
    return {
      saveType: 'P',
      effectOnFail: 'petrify',
      autoHit: true,
      aoe: { shape: 'cone', rangeFt: 60, widthFt: 25 },
      summary: 'Mirada petrificante · Salvación contra Petrificación (P) o convertido en piedra.',
    };
  }

  if (atkKey.includes('canto')) {
    return {
      saveType: 'H',
      effectOnFail: 'charm',
      autoHit: true,
      aoe: { shape: 'aura', rangeFt: 60, radiusFt: 60, centeredOnCaster: true },
      debuffEffect: { name: 'Canto de Harpía', atk: -2, duration: 10, unit: 'rounds' },
      summary: 'Canto cautivador (radio 60’) · Salvación contra Hechizos (H) o queda fascinado.',
    };
  }

  // 2. Melee/Missile Attack Riders (triggered when hit succeeds)
  if (atkKey.includes('petrificacion')) {
    return {
      saveType: 'P',
      effectOnFail: 'petrify',
      onMeleeHitOnly: true,
      summary: 'Al impactar: Salvación contra Petrificación (P) o convertido en piedra.',
    };
  }

  if (atkKey.includes('paralisis')) {
    const elfImmune = /necrofago|throghrin/.test(monKey) || notesText.includes('los elfos');
    return {
      saveType: 'P',
      effectOnFail: 'paralyze',
      onMeleeHitOnly: true,
      elfImmune,
      summary: `Al impactar: Salvación contra Parálisis (P) o queda paralizado${elfImmune ? ' (Elfos inmunes)' : ''}.`,
    };
  }

  if (atkKey.includes('veneno') || notesText.includes('veneno amnesico')) {
    const modMatch = notesText.match(/salvacion contra veneno con\s*([+-]\d+)/);
    const saveMod = modMatch ? parseInt(modMatch[1], 10) : 0;

    if (monKey.includes('ciempies olvidadizo') || notesText.includes('amnesia')) {
      return {
        saveType: 'M',
        saveMod,
        effectOnFail: 'amnesia',
        onMeleeHitOnly: true,
        debuffEffect: { name: 'Amnesia (1d3 turnos)', atk: -1, duration: 20, unit: 'rounds' },
        summary: 'Veneno amnésico · Salvación contra Veneno (M) o amnesia durante 1d3 turnos.',
      };
    }
    if (monKey.includes('tarantela')) {
      return {
        saveType: 'M',
        saveMod,
        effectOnFail: 'confusion',
        onMeleeHitOnly: true,
        debuffEffect: { name: 'Danza macabra', atk: -4, ac: -4, duration: 20, unit: 'rounds' },
        summary: 'Veneno de tarantela · Salvación contra Veneno (M) o danza espasmódica incapacitante.',
      };
    }
    if (monKey.includes('ciempies gigante')) {
      return {
        saveType: 'M',
        saveMod,
        effectOnFail: 'nausea',
        onMeleeHitOnly: true,
        debuffEffect: { name: 'Enfermo (Ciempiés)', atk: -4, duration: null, unit: 'turns' },
        summary: 'Veneno debilitante · Salvación contra Veneno (M) o incapacidad física durante 10 días.',
      };
    }
    return {
      saveType: 'M',
      saveMod,
      effectOnFail: 'death',
      onMeleeHitOnly: true,
      summary: `Veneno letal · Salvación contra Muerte/Veneno (M${saveMod ? ` ${saveMod > 0 ? `+${saveMod}` : saveMod}` : ''}) o muere.`,
    };
  }

  return null;
}

export function classifySpellSaveAndAoe(
  spellName: string,
  casterLevel = 5,
  _edition: RuleEdition = 'basic'
): SaveSpec | null {
  const key = stripAccents(spellName || '');
  const lvl = Math.max(1, Math.min(20, casterLevel || 5));

  if (key.includes('bola de fuego')) {
    return {
      saveType: 'H',
      effectOnFail: 'half_damage',
      damageFormula: `${lvl}d6`,
      damagePerLevel: true,
      halfOnSave: true,
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 240, radiusFt: 20 },
      summary: `Esfera de 20’ de radio · ${lvl}d6 de daño por fuego (mitad con salvación H).`,
    };
  }

  if (key.includes('llamar al relampago')) {
    return {
      saveType: 'H',
      effectOnFail: 'half_damage',
      damageFormula: `${lvl + 2}d8`,
      damagePerLevel: true,
      halfOnSave: true,
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 360, radiusFt: 10 },
      summary: `Impacto eléctrico (10’ radio) · ${lvl + 2}d8 de daño (mitad con salvación H).`,
    };
  }

  if (key.includes('relampago')) {
    return {
      saveType: 'H',
      effectOnFail: 'half_damage',
      damageFormula: `${lvl}d6`,
      damagePerLevel: true,
      halfOnSave: true,
      autoHit: true,
      aoe: { shape: 'line', rangeFt: 60, widthFt: 5 },
      summary: `Línea eléctrica de 60’ × 5’ · ${lvl}d6 de daño (mitad con salvación H).`,
    };
  }

  if (key.includes('nube letal')) {
    return {
      saveType: 'M',
      effectOnFail: 'death',
      autoHit: true,
      maxTargetHd: 4,
      aoe: { shape: 'sphere', rangeFt: 30, radiusFt: 15 },
      summary: 'Nube venenosa (30’ diám.) · Criaturas <5 DG salvan contra Muerte (M) o mueren.',
    };
  }

  if (key.includes('conjuro de muerte')) {
    return {
      saveType: 'M',
      effectOnFail: 'death',
      autoHit: true,
      maxTargetHd: 7,
      aoe: { shape: 'sphere', rangeFt: 240, radiusFt: 30 },
      summary: 'Área de muerte (60’ cúbicos) · Criaturas <8 DG salvan contra Muerte (M) o mueren.',
    };
  }

  if (key.includes('rayo de la muerte') || key.includes('desintegrar') || key.includes('asesino fantasmal')) {
    return {
      saveType: 'M',
      effectOnFail: 'death',
      autoHit: true,
      aoe: { shape: 'single', rangeFt: key.includes('desintegrar') || key.includes('asesino') ? 60 : 120 },
      summary: 'Salvación contra Muerte (M) o muerte instantánea.',
    };
  }

  if (key.includes('alucinacion mortal')) {
    return {
      saveType: 'M',
      effectOnFail: 'death',
      damageFormula: '4d6',
      halfOnSave: true,
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 120, radiusFt: 15 },
      summary: 'Horror mortal (15’ radio) · Salvación M o muere (quienes salvan sufren 4d6).',
    };
  }

  if (key.includes('dormir')) {
    return {
      saveType: 'H',
      effectOnFail: 'sleep',
      autoHit: true,
      maxTargetHd: 4,
      aoe: { shape: 'sphere', rangeFt: 240, radiusFt: 20 },
      summary: 'Área de sueño mágico (20’ radio) · Afecta hasta 2d8 DG (≤4+1 DG sin salvación).',
    };
  }

  if (key.includes('retener persona') || key.includes('inmovilizar persona') || key.includes('retener monstruo') || key.includes('inmovilizar animal') || key.includes('inmovilizar planta')) {
    return {
      saveType: 'H',
      effectOnFail: 'paralyze',
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 120, radiusFt: 15 },
      summary: 'Área de parálisis (15’ radio, hasta 1d4 objetivos) · Salvación contra Hechizos (H).',
    };
  }

  if (key.includes('carne a piedra')) {
    return {
      saveType: 'P',
      effectOnFail: 'petrify',
      autoHit: true,
      aoe: { shape: 'single', rangeFt: 120 },
      summary: 'Petrificación · Salvación contra Petrificación (P) o convertido en estatua.',
    };
  }

  if (key.includes('encantar') || key.includes('amistad animal') || key.includes('sugestion')) {
    return {
      saveType: 'H',
      effectOnFail: 'charm',
      autoHit: true,
      aoe: { shape: 'single', rangeFt: 120 },
      debuffEffect: { name: 'Encantado', atk: 0, duration: null, unit: 'turns' },
      summary: 'Encantamiento mental · Salvación contra Hechizos (H) o queda encantado.',
    };
  }

  if (key.includes('ceguera')) {
    return {
      saveType: 'H',
      effectOnFail: 'blind',
      autoHit: true,
      aoe: { shape: 'single', rangeFt: 30 },
      debuffEffect: { name: 'Ceguera mágica', ac: -4, atk: -4, duration: null, unit: 'turns' },
      summary: 'Ceguera permanente (-4 ataque, -4 CA) · Salvación contra Hechizos (H).',
    };
  }

  if (key === 'miedo' || key.includes('cono') && key.includes('miedo')) {
    return {
      saveType: 'H',
      effectOnFail: 'fright',
      autoHit: true,
      aoe: { shape: 'cone', rangeFt: 60, widthFt: 20, centeredOnCaster: true },
      summary: 'Cono de pánico de 60’ · Salvación contra Hechizos (H) o huye presa del terror.',
    };
  }

  if (key.includes('causar miedo')) {
    return {
      saveType: 'H',
      effectOnFail: 'fright',
      autoHit: true,
      aoe: { shape: 'single', rangeFt: 120 },
      summary: 'Pánico · Salvación contra Hechizos (H) o huye durante 2 turnos.',
    };
  }

  if (key.includes('abanico cromatico')) {
    return {
      saveType: 'H',
      effectOnFail: 'stun',
      autoHit: true,
      aoe: { shape: 'cone', rangeFt: 20, widthFt: 15, centeredOnCaster: true },
      debuffEffect: { name: 'Aturdido (Abanico)', ac: -2, atk: -4, duration: 2, unit: 'rounds' },
      summary: 'Cono cromático de 20’ · Salvación H o aturdido/ciego/inconsciente.',
    };
  }

  if (key.includes('rostro terrorifico')) {
    return {
      saveType: 'H',
      effectOnFail: 'fright',
      autoHit: true,
      aoe: { shape: 'aura', rangeFt: 30, radiusFt: 30, centeredOnCaster: true },
      debuffEffect: { name: 'Rostro terrorífico', atk: -1, duration: 10, unit: 'turns' },
      summary: 'Aura de terror (30’ radio) · Salvación H o -1 al ataque y moral.',
    };
  }

  if (key.includes('confusion') || key === 'caos') {
    return {
      saveType: 'H',
      saveMod: key === 'caos' ? -2 : 0,
      effectOnFail: 'confusion',
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 120, radiusFt: 30 },
      debuffEffect: { name: 'Confusión', atk: -2, duration: 12, unit: 'rounds' },
      summary: 'Área de confusión (30’ radio) · Salvación H o actúa erráticamente.',
    };
  }

  if (key.includes('enredar')) {
    return {
      saveType: 'H',
      effectOnFail: 'entangle',
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 80, radiusFt: 20 },
      debuffEffect: { name: 'Enredado', atk: -2, ac: -2, duration: 10, unit: 'turns' },
      summary: 'Vegetación enredadora (20’ radio) · Salvación H o queda atrapado.',
    };
  }

  if (key.includes('infortunio')) {
    return {
      saveType: 'H',
      effectOnFail: 'fright',
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 60, radiusFt: 10 },
      debuffEffect: { name: 'Infortunio', atk: -1, dmg: -1, duration: 60, unit: 'turns' },
      summary: 'Área de infortunio (20’ diám.) · Salvación H o -1 ataque, daño y moral.',
    };
  }

  if (key.includes('maldicion') && !key.includes('extirpar')) {
    return {
      saveType: 'H',
      effectOnFail: 'fright',
      autoHit: true,
      aoe: { shape: 'single', rangeFt: 30 },
      debuffEffect: { name: 'Maldición', atk: -4, save: -2, duration: null, unit: 'turns' },
      summary: 'Maldición (-4 ataque, -2 salvación) · Salvación contra Hechizos (H).',
    };
  }

  if (key.includes('imbecilidad')) {
    return {
      saveType: 'H',
      saveMod: -4,
      effectOnFail: 'stun',
      autoHit: true,
      aoe: { shape: 'single', rangeFt: 240 },
      debuffEffect: { name: 'Imbecilidad', atk: -4, save: -2, duration: null, unit: 'turns' },
      summary: 'Pérdida mental (-4 salvación H) · Incapaz de lanzar conjuros.',
    };
  }

  if (key.includes('calentar metal') || key.includes('enfriar metal')) {
    return {
      saveType: 'A',
      effectOnFail: 'negate_damage',
      damageFormula: '2d4',
      autoHit: true,
      aoe: { shape: 'single', rangeFt: 40 },
      summary: 'Metal abrasador/gélido (2d4) · Salvación A o sufre daño.',
    };
  }

  if (key.includes('crepitar de insectos')) {
    return {
      saveType: 'H',
      effectOnFail: 'negate_damage',
      damageFormula: '1d4',
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 120, radiusFt: 20 },
      summary: 'Plaga de insectos (20’ radio) · 1d4/ronda e impide conjurar.',
    };
  }

  if (key.includes('fuerza fantasmal') || key.includes('fuerza fantasmagorica')) {
    return {
      saveType: 'H',
      effectOnFail: 'half_damage',
      damageFormula: '2d6',
      halfOnSave: true,
      autoHit: true,
      aoe: { shape: 'sphere', rangeFt: 240, radiusFt: 10 },
      summary: 'Ilusión ofensiva (10’ radio) · Salvación H o sufre daño ilusorio.',
    };
  }

  return null;
}

function pointToSegmentDistance(
  px: number,
  py: number,
  x1: number,
  y1: number,
  x2: number,
  y2: number
): { dist: number; t: number; projX: number; projY: number } {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const lenSq = dx * dx + dy * dy;
  if (lenSq < 1e-6) {
    return { dist: Math.hypot(px - x1, py - y1), t: 0, projX: x1, projY: y1 };
  }
  const rawT = ((px - x1) * dx + (py - y1) * dy) / lenSq;
  const t = Math.max(0, Math.min(1, rawT));
  const projX = x1 + t * dx;
  const projY = y1 + t * dy;
  return { dist: Math.hypot(px - projX, py - projY), t, projX, projY };
}

export function findCombatantsInAoe(
  caster: Combatant,
  aimPoint: { x: number; y: number },
  aoe: AoeSpec,
  allCombatants: Combatant[],
  cal: GridCalibration,
  options?: { includeAllies?: boolean; directTargetId?: string | null }
): Combatant[] {
  const { cw, ch, scaleFeet } = getGridMetrics(cal);
  const pxPerFt = (cw + ch) * 0.5 / scaleFeet;
  const includeAllies = options?.includeAllies ?? aoe.shape === 'sphere';

  const isSameSide = (a: Combatant, b: Combatant) => {
    const aAlly = a.isPc || Boolean(a.isNpcAlly);
    const bAlly = b.isPc || Boolean(b.isNpcAlly);
    return aAlly === bAlly;
  };

  if (aoe.shape === 'single') {
    if (options?.directTargetId) {
      const direct = allCombatants.find((c) => c.id === options.directTargetId && !c.isDead && c.hp > 0);
      if (direct) return [direct];
    }
    // Nearest opposing living combatant to aimPoint
    let best: Combatant | null = null;
    let bestDist = Infinity;
    for (const c of allCombatants) {
      if (c.id === caster.id || c.isDead || c.hp <= 0) continue;
      if (!includeAllies && isSameSide(caster, c)) continue;
      const d = Math.hypot(c.x - aimPoint.x, c.y - aimPoint.y);
      if (d < bestDist) {
        bestDist = d;
        best = c;
      }
    }
    return best ? [best] : [];
  }

  const hits: Combatant[] = [];
  const casterOffsetRadius = getTokenVisualSizePx(caster.gridSize, cw, ch) * 0.35;

  const dx = aimPoint.x - caster.x;
  const dy = aimPoint.y - caster.y;
  const aimDist = Math.hypot(dx, dy);
  const dirX = aimDist > 1e-4 ? dx / aimDist : 1;
  const dirY = aimDist > 1e-4 ? dy / aimDist : 0;

  for (const c of allCombatants) {
    if (c.id === caster.id || c.isDead || c.hp <= 0) continue;
    if (!includeAllies && isSameSide(caster, c)) continue;

    const targetRadius = getTokenVisualSizePx(c.gridSize, cw, ch) * 0.45;

    if (aoe.shape === 'aura') {
      const radiusPx = Math.max(cw * 0.5, (aoe.radiusFt || aoe.rangeFt || 20) * pxPerFt) + casterOffsetRadius;
      const d = Math.hypot(c.x - caster.x, c.y - caster.y);
      if (d <= radiusPx + targetRadius && !isWallCrossed(caster.x, caster.y, c.x, c.y, cal)) {
        hits.push(c);
      }
      continue;
    }

    if (aoe.shape === 'sphere') {
      const radiusPx = Math.max(cw * 0.5, (aoe.radiusFt || 20) * pxPerFt);
      const d = Math.hypot(c.x - aimPoint.x, c.y - aimPoint.y);
      if (d <= radiusPx + targetRadius && !isWallCrossed(aimPoint.x, aimPoint.y, c.x, c.y, cal)) {
        hits.push(c);
      }
      continue;
    }

    if (aoe.shape === 'line') {
      const lenPx = (aoe.rangeFt || 60) * pxPerFt + casterOffsetRadius;
      const halfWidthPx = Math.max(cw * 0.35, ((aoe.widthFt || 5) * 0.5) * pxPerFt);
      const endX = caster.x + dirX * lenPx;
      const endY = caster.y + dirY * lenPx;
      const seg = pointToSegmentDistance(c.x, c.y, caster.x, caster.y, endX, endY);
      if (seg.dist <= halfWidthPx + targetRadius && !isWallCrossed(caster.x, caster.y, c.x, c.y, cal)) {
        hits.push(c);
      }
      continue;
    }

    if (aoe.shape === 'cone') {
      const lenPx = (aoe.rangeFt || 60) * pxPerFt + casterOffsetRadius;
      const endHalfW = Math.max(cw * 0.5, ((aoe.widthFt || 20) * 0.5) * pxPerFt);
      const endX = caster.x + dirX * lenPx;
      const endY = caster.y + dirY * lenPx;
      const seg = pointToSegmentDistance(c.x, c.y, caster.x, caster.y, endX, endY);
      const coneHalfWidthAtT = endHalfW * seg.t;
      const forwardDot = (c.x - caster.x) * dirX + (c.y - caster.y) * dirY;
      if (
        forwardDot >= -targetRadius * 0.4 &&
        forwardDot <= lenPx + targetRadius &&
        seg.dist <= coneHalfWidthAtT + targetRadius &&
        !isWallCrossed(caster.x, caster.y, c.x, c.y, cal)
      ) {
        hits.push(c);
      }
    }
  }

  return hits;
}
