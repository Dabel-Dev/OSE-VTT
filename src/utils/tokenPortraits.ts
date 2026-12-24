export interface BuiltInTokenGalleryEntry {
  id: string;
  label: string;
  category: 'adventure' | 'pregen';
  url: string;
  keywords: string[];
}

export const BUILT_IN_TOKEN_GALLERY: BuiltInTokenGalleryEntry[] = [
  {
    id: 'lorggoid_bw',
    label: 'Lorggoide (B/N)',
    category: 'adventure',
    url: '/assets/adventure/tokens/lorggoid.png',
    keywords: ['lorggoide', 'lorggoid', 'cefalopodo', 'tentaculo', 'pulpo'],
  },
  {
    id: 'gullygug_korro',
    label: 'Korro el Resplandeciente (Jefe)',
    category: 'adventure',
    url: '/assets/adventure/tokens/gullygug_korro.png',
    keywords: ['korro', 'gullygug', 'jefe', 'lanza', 'hombre rana'],
  },
  {
    id: 'gullygug_bulba',
    label: 'Bulba (Vigía Gullygug)',
    category: 'adventure',
    url: '/assets/adventure/tokens/gullygug_bulba.png',
    keywords: ['bulba', 'gullygug', 'vigia', 'hombre rana'],
  },
  {
    id: 'gullygug_warrior',
    label: 'Gullygug Guerrero',
    category: 'adventure',
    url: '/assets/adventure/tokens/gullygug_warrior.png',
    keywords: ['gullygug', 'guerrero', 'lanza', 'hombre rana'],
  },
  {
    id: 'gullygug',
    label: 'Gullygug Patrón',
    category: 'adventure',
    url: '/assets/adventure/tokens/gullygug.png',
    keywords: ['gullygug', 'patron', 'hombre rana'],
  },
  {
    id: 'giant_frog',
    label: 'Rana Gigante Venenosa',
    category: 'adventure',
    url: '/assets/adventure/tokens/giant_frog.png',
    keywords: ['rana', 'frog', 'sapo', 'anfibio'],
  },
  {
    id: 'ape_skeleton',
    label: 'Esqueleto de Simio',
    category: 'adventure',
    url: '/assets/adventure/tokens/ape_skeleton.png',
    keywords: ['esqueleto', 'simio', 'mono', 'skeleton', 'ape'],
  },
  {
    id: 'nescient_centipede',
    label: 'Ciempiés Olvidadizo',
    category: 'adventure',
    url: '/assets/adventure/tokens/nescient_centipede.png',
    keywords: ['ciempies', 'centipede', 'insecto', 'escarabajo', 'gusano'],
  },
  {
    id: 'bubbo',
    label: 'Bubbo el Gnomo',
    category: 'adventure',
    url: '/assets/adventure/tokens/bubbo.png',
    keywords: ['bubbo', 'gnomo', 'gnome', 'enano', 'posadero', 'humanoide'],
  },
  {
    id: 'pregen_korag',
    label: 'Guerrero (Korag)',
    category: 'pregen',
    url: '/assets/pregens/korag.png',
    keywords: ['guerrero', 'bandido', 'mercenario', 'veterano', 'guardia', 'berserker'],
  },
  {
    id: 'pregen_varus',
    label: 'Clérigo (Varus)',
    category: 'pregen',
    url: '/assets/pregens/varus.png',
    keywords: ['clerigo', 'cultista', 'sacerdote', 'acolito'],
  },
  {
    id: 'pregen_janari',
    label: 'Mago (Janari)',
    category: 'pregen',
    url: '/assets/pregens/janari.png',
    keywords: ['mago', 'hechicero', 'nigromante', 'brujo'],
  },
  {
    id: 'pregen_zorra',
    label: 'Ladrón (Zorra)',
    category: 'pregen',
    url: '/assets/pregens/zorra.png',
    keywords: ['ladron', 'asesino', 'bandido', 'pirata', 'espadachin'],
  },
  {
    id: 'pregen_besmar',
    label: 'Enano (Besmar)',
    category: 'pregen',
    url: '/assets/pregens/besmar.png',
    keywords: ['enano', 'duergar', 'herrero'],
  },
  {
    id: 'pregen_dragonfly',
    label: 'Elfo (Dragonfly)',
    category: 'pregen',
    url: '/assets/pregens/dragonfly.png',
    keywords: ['elfo', 'drow', 'explorador', 'arquero'],
  },
  {
    id: 'pregen_erskine',
    label: 'Mediano (Erskine)',
    category: 'pregen',
    url: '/assets/pregens/erskine.png',
    keywords: ['mediano', 'halfling', 'explorador'],
  },
];

const CUSTOM_MONSTER_TOKENS_KEY = 'ose_custom_monster_tokens_v1';

export function normalizeMonsterTokenKey(rawName: string): string {
  return String(rawName || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/\s+\d+$/, '')
    .trim()
    .toLowerCase();
}

export function getMonsterBaseName(rawName: string): string {
  return String(rawName || '')
    .replace(/\s+\d+$/, '')
    .trim();
}

function stripVariantSuffix(key: string): string {
  return key
    .replace(/\s*\([^)]*\)\s*$/g, '')
    .replace(/\s*#\d+$/g, '')
    .replace(/\s+-\s*[a-z0-9]+$/g, '')
    .replace(/\s+\d+$/g, '')
    .trim();
}

export function loadCustomMonsterTokens(): Record<string, string> {
  try {
    const raw = localStorage.getItem(CUSTOM_MONSTER_TOKENS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function saveCustomMonsterToken(monsterBaseName: string, portraitUrl: string | null): Record<string, string> {
  const key = normalizeMonsterTokenKey(monsterBaseName);
  const current = loadCustomMonsterTokens();
  if (!key) return current;
  if (!portraitUrl) {
    delete current[key];
  } else {
    current[key] = portraitUrl;
  }
  try {
    localStorage.setItem(CUSTOM_MONSTER_TOKENS_KEY, JSON.stringify(current));
  } catch {
    // ignore storage quota errors
  }
  return current;
}

const STARTER_NAME_PORTRAIT_MAP: Record<string, string> = {
  'esqueleto de simio': '/assets/adventure/tokens/ape_skeleton.png',
  gullygug: '/assets/adventure/tokens/gullygug_warrior.png',
  'gullygug (patron)': '/assets/adventure/tokens/gullygug.png',
  'patron gullygug': '/assets/adventure/tokens/gullygug.png',
  'gullygug patron': '/assets/adventure/tokens/gullygug.png',
  'gullygug (guerrero)': '/assets/adventure/tokens/gullygug_warrior.png',
  'gullygug guerrero': '/assets/adventure/tokens/gullygug_warrior.png',
  'guerrero gullygug': '/assets/adventure/tokens/gullygug_warrior.png',
  'asistente gullygug': '/assets/adventure/tokens/gullygug_warrior.png',
  'guardia gullygug': '/assets/adventure/tokens/gullygug_warrior.png',
  'gullygug durmiente': '/assets/adventure/tokens/gullygug_warrior.png',
  bulba: '/assets/adventure/tokens/gullygug_bulba.png',
  'bulba (vigia gullygug)': '/assets/adventure/tokens/gullygug_bulba.png',
  korro: '/assets/adventure/tokens/gullygug_korro.png',
  'korro el resplandeciente': '/assets/adventure/tokens/gullygug_korro.png',
  'korro el resplandeciente (jefe)': '/assets/adventure/tokens/gullygug_korro.png',
  'rana gigante venenosa': '/assets/adventure/tokens/giant_frog.png',
  'bubbo el gnomo': '/assets/adventure/tokens/bubbo.png',
  lorggoide: '/assets/adventure/tokens/lorggoid.png',
  'ciempies olvidadizo': '/assets/adventure/tokens/nescient_centipede.png',
};

const SORTED_BESTIARY_KEYS: string[] = [];

export function resolveMonsterPortraitUrl(
  monsterName: string,
  explicitPortraitUrl?: string | null,
  customMap?: Record<string, string>
): string | undefined {
  const key = normalizeMonsterTokenKey(monsterName);
  const store = customMap || loadCustomMonsterTokens();
  if (key && store[key]) return store[key];
  if (explicitPortraitUrl) return explicitPortraitUrl;
  if (!key) return undefined;

  if (STARTER_NAME_PORTRAIT_MAP[key]) return STARTER_NAME_PORTRAIT_MAP[key];
  if (BESTIARY_TOKEN_MAP[key]) return BESTIARY_TOKEN_MAP[key];

  const stripped = stripVariantSuffix(key);
  if (stripped) {
    if (STARTER_NAME_PORTRAIT_MAP[stripped]) return STARTER_NAME_PORTRAIT_MAP[stripped];
    if (BESTIARY_TOKEN_MAP[stripped]) return BESTIARY_TOKEN_MAP[stripped];
  }

  // Ensure any gullygug / bulba / korro name always resolves to an authentic gullygug token
  const check = stripped || key;
  if (/\bkorro\b/.test(check)) return '/assets/adventure/tokens/gullygug_korro.png';
  if (/\bbulba\b/.test(check)) return '/assets/adventure/tokens/gullygug_bulba.png';
  if (/gullygug/.test(check)) {
    if (/patron/.test(check)) return '/assets/adventure/tokens/gullygug.png';
    return '/assets/adventure/tokens/gullygug_warrior.png';
  }

  // Fallback by longest matching bestiary name inside key (e.g. "Goblin arquero", "Orco jefe")
  if (SORTED_BESTIARY_KEYS.length === 0) {
    SORTED_BESTIARY_KEYS.push(...Object.keys(BESTIARY_TOKEN_MAP).sort((a, b) => b.length - a.length));
  }
  const target = stripped || key;
  for (const bk of SORTED_BESTIARY_KEYS) {
    if (bk.length >= 4 && (target.startsWith(bk + ' ') || target.includes(' ' + bk))) {
      return BESTIARY_TOKEN_MAP[bk];
    }
  }

  // Direct lookup in full local library (covers English custom names too)
  if (LOCAL_MONSTER_TOKEN_LIBRARY[target]) return LOCAL_MONSTER_TOKEN_LIBRARY[target];
  if (LOCAL_MONSTER_TOKEN_LIBRARY[key]) return LOCAL_MONSTER_TOKEN_LIBRARY[key];

  // Accent-normalized Spanish keyword fallback
  for (const [sp, en] of Object.entries(SPANISH_TO_ENGLISH_MONSTER)) {
    if ((target === sp || target.includes(sp)) && LOCAL_MONSTER_TOKEN_LIBRARY[en]) {
      return LOCAL_MONSTER_TOKEN_LIBRARY[en];
    }
  }

  // Substring match against downloaded library
  for (const [libKey, libUrl] of Object.entries(LOCAL_MONSTER_TOKEN_LIBRARY)) {
    if (target.length >= 5 && (libKey === target || libKey.startsWith(target + ' '))) {
      return libUrl;
    }
  }

  return undefined;
}

export async function processTokenImageFile(file: File): Promise<string> {
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });
  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Archivo de imagen no válido.'));
    image.src = dataUrl;
  });

  const targetSize = 256;
  const side = Math.max(1, Math.min(img.width, img.height));
  const sx = Math.max(0, Math.floor((img.width - side) / 2));
  const sy = Math.max(0, Math.floor((img.height - side) / 2));
  const canvas = document.createElement('canvas');
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext('2d');
  if (!ctx) return dataUrl;

  const isTransparentFriendly = file.type === 'image/png' || file.type === 'image/webp';
  if (!isTransparentFriendly) {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, targetSize, targetSize);
  }
  ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

  if (isTransparentFriendly) {
    const pngOut = canvas.toDataURL('image/png');
    if (pngOut.length <= 130000) return pngOut;
  }
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, targetSize, targetSize);
  return canvas.toDataURL('image/jpeg', 0.85);
}

/**
 * Complete 215/215 mapping from normalized Spanish bestiary names (src/data/bestiary.ts)
 * to locally downloaded classic OSE/BECMI/AD&D/AD&D 2E token artwork.
 */
export const BESTIARY_TOKEN_MAP: Record<string, string> = {
  "abeja asesina": "/assets/monster_tokens/Killer_Bee.png",
  "acechador invisible": "/assets/monster_tokens/Invisible_Stalker.png",
  "acolito": "/assets/monster_tokens/Men_1.png",
  "animal de manada grande": "/assets/monster_tokens/Elk_Giant.png",
  "animal de manada mediano": "/assets/monster_tokens/Elk_Giant.png",
  "animal de manada pequeno": "/assets/monster_tokens/Goat.png",
  "arana cangrejo": "/assets/monster_tokens/Spider_Giant.png",
  "bandido": "/assets/monster_tokens/Men_Mercenaries_1.png",
  "bandolero": "/assets/monster_tokens/Men_Mercenaries_2.png",
  "basilisco": "/assets/monster_tokens/Basilisk.png",
  "berserker": "/assets/monster_tokens/Men_Berserker.png",
  "bestia distorsionadora": "/assets/monster_tokens/Displacer_Beast.png",
  "bucanero": "/assets/monster_tokens/Men_Pirate.png",
  "caballo de guerra": "/assets/monster_tokens/Horse_War.png",
  "caballo de monta": "/assets/monster_tokens/Horse.png",
  "caballo de tiro": "/assets/monster_tokens/Horse.png",
  "caballo salvaje": "/assets/monster_tokens/Horse.png",
  "cachalote": "/assets/monster_tokens/Whale_Narwhal.png",
  "caecilia": "/assets/monster_tokens/Purple_Worm.png",
  "calamar gigante": "/assets/monster_tokens/Squid_Giant.png",
  "camaleon cornudo": "/assets/monster_tokens/Chameleon_Man.png",
  "camello": "/assets/monster_tokens/Camel_of_the_Pearl.png",
  "cangrejo gigante": "/assets/monster_tokens/Crabman.png",
  "cascabel gigante": "/assets/monster_tokens/Snake_Rock_Rattler.png",
  "centauro": "/assets/monster_tokens/Centaur.png",
  "chillon": "/assets/monster_tokens/Shrieker.png",
  "ciclope": "/assets/monster_tokens/Cyclopskin.png",
  "ciempies gigante": "/assets/monster_tokens/Centipede_Giant.png",
  "cieno gris": "/assets/monster_tokens/Gray_Ooze.png",
  "cieno negro": "/assets/monster_tokens/Black_Pudding.png",
  "clarividente": "/assets/monster_tokens/Men_1.png",
  "cobra venenosa": "/assets/monster_tokens/Snake_Cobra.png",
  "cocatriz": "/assets/monster_tokens/Cockatrice.png",
  "cocodrilo comun": "/assets/monster_tokens/Crocodile.png",
  "cocodrilo gigante": "/assets/monster_tokens/Crocodile.png",
  "comadreja gigante": "/assets/monster_tokens/Weasel.png",
  "comerciante": "/assets/monster_tokens/Men_Merchant_1.png",
  "cubo gelatinoso": "/assets/monster_tokens/Ooze-Slime-Jelly_Gelatinous_Cube.png",
  "djinni (menor)": "/assets/monster_tokens/Djinni.png",
  "doppelganger": "/assets/monster_tokens/Doppelganger_Greater.png",
  "draco": "/assets/monster_tokens/Draco.png",
  "dragon azul": "/assets/monster_tokens/Dragon_Blue.png",
  "dragon blanco": "/assets/monster_tokens/Dragon_White.png",
  "dragon dorado": "/assets/monster_tokens/Dragon_Gold.png",
  "dragon marino": "/assets/monster_tokens/Dragon_Sea.png",
  "dragon negro": "/assets/monster_tokens/Dragon_Black.png",
  "dragon rojo": "/assets/monster_tokens/Dragon_Red.png",
  "dragon verde": "/assets/monster_tokens/Dragon_Green.png",
  "driade": "/assets/monster_tokens/Dryad.png",
  "efreeti (menor)": "/assets/monster_tokens/Efreeti.png",
  "elefante": "/assets/monster_tokens/Elephant.png",
  "elemental de agua (intermedio)": "/assets/monster_tokens/Elemental_Water.png",
  "elemental de agua (mayor)": "/assets/monster_tokens/Elemental_Water.png",
  "elemental de agua (menor)": "/assets/monster_tokens/Elemental_Water.png",
  "elemental de aire (intermedio)": "/assets/monster_tokens/Elemental_Air.png",
  "elemental de aire (mayor)": "/assets/monster_tokens/Elemental_Air.png",
  "elemental de aire (menor)": "/assets/monster_tokens/Elemental_Air.png",
  "elemental de fuego (intermedio)": "/assets/monster_tokens/Elemental_Fire.png",
  "elemental de fuego (mayor)": "/assets/monster_tokens/Elemental_Fire.png",
  "elemental de fuego (menor)": "/assets/monster_tokens/Elemental_Fire.png",
  "elemental de tierra (intermedio)": "/assets/monster_tokens/Elemental_Earth.png",
  "elemental de tierra (mayor)": "/assets/monster_tokens/Elemental_Earth.png",
  "elemental de tierra (menor)": "/assets/monster_tokens/Elemental_Earth.png",
  "elfo": "/assets/monster_tokens/Elf_1.png",
  "enano": "/assets/monster_tokens/Dwarf.png",
  "enjambre de insectos": "/assets/monster_tokens/Insect_Swarm.png",
  "escarabajo de fuego": "/assets/monster_tokens/Beetle_Giant.png",
  "escarabajo negro": "/assets/monster_tokens/Beetle_Giant.png",
  "escarabajo tigre": "/assets/monster_tokens/Beetle_Slicer.png",
  "escorpion gigante": "/assets/monster_tokens/Scorpion_Giant.png",
  "espectro": "/assets/monster_tokens/Spectre.png",
  "esqueleto": "/assets/monster_tokens/Skeleton_1.png",
  "estatua viviente de cristal": "/assets/monster_tokens/Living_Statue_Crystal.png",
  "estatua viviente de hierro": "/assets/monster_tokens/Living_Statue_1.png",
  "estatua viviente de piedra": "/assets/monster_tokens/Living_Statue_2.png",
  "estegosaurio": "/assets/monster_tokens/Dinosaur_Stegosaurus.png",
  "estirge": "/assets/monster_tokens/Stirge_1.png",
  "esturion gigante": "/assets/monster_tokens/Fish_Giant_Carp.png",
  "fanatico": "/assets/monster_tokens/Men_Dervish.png",
  "fantasma": "/assets/monster_tokens/Ghost.png",
  "gargola": "/assets/monster_tokens/Gargoyle.png",
  "geco": "/assets/monster_tokens/Gecko.png",
  "gigante de fuego": "/assets/monster_tokens/Giant_Fire.png",
  "gigante de hielo": "/assets/monster_tokens/Giant_Frost.png",
  "gigante de las colinas": "/assets/monster_tokens/Giant_Hill.png",
  "gigante de las nubes": "/assets/monster_tokens/Giant_Cloud.png",
  "gigante de las tormentas": "/assets/monster_tokens/Giant_Storm.png",
  "gigante de piedra": "/assets/monster_tokens/Giant_Stone.png",
  "gnoll": "/assets/monster_tokens/Gnoll.png",
  "gnomo": "/assets/monster_tokens/Gnome.png",
  "goblin": "/assets/monster_tokens/Goblin.png",
  "golem de ambar": "/assets/monster_tokens/Golem_Clay.png",
  "golem de bronce": "/assets/monster_tokens/Golem_Iron.png",
  "golem de hueso": "/assets/monster_tokens/Golem_Bone.png",
  "golem de madera": "/assets/monster_tokens/Golem_Wood.png",
  "gorgona": "/assets/monster_tokens/Gorgon.png",
  "gran babuino": "/assets/monster_tokens/Baboon.png",
  "gran cocodrilo": "/assets/monster_tokens/Crocodile.png",
  "gran tiburon blanco": "/assets/monster_tokens/Fish_Athasian_Shark.png",
  "grifo": "/assets/monster_tokens/Griffon.png",
  "guiverno": "/assets/monster_tokens/Wyvern.png",
  "gusano carronero": "/assets/monster_tokens/Carrion_Crawler.png",
  "gusano purpura": "/assets/monster_tokens/Purple_Worm.png",
  "hada": "/assets/monster_tokens/Sprite.png",
  "halcon comun": "/assets/monster_tokens/Hawk_Giant.png",
  "halcon gigante": "/assets/monster_tokens/Blood_Hawk.png",
  "harpia": "/assets/monster_tokens/Harpy.png",
  "hidra": "/assets/monster_tokens/Hydra.png",
  "hipogrifo": "/assets/monster_tokens/Hippogriff.png",
  "hobgoblin": "/assets/monster_tokens/Hobgoblin.png",
  "hombre lagarto": "/assets/monster_tokens/Lizard_Man.png",
  "hombre-jabali": "/assets/monster_tokens/Lycanthrope_Wereboar.png",
  "hombre-lobo": "/assets/monster_tokens/Lycanthrope_Werewolf.png",
  "hombre-oso": "/assets/monster_tokens/Lycanthrope_Werebear.png",
  "hombre-puerco": "/assets/monster_tokens/Lycanthrope_Wereboar.png",
  "hombre-rata": "/assets/monster_tokens/Lycanthrope_Wererat.png",
  "hombre-tigre": "/assets/monster_tokens/Lycanthrope_Weretiger.png",
  "hormiga legionaria": "/assets/monster_tokens/Ant_Giant.png",
  "huargo": "/assets/monster_tokens/Wolf_Dread.png",
  "humano comun": "/assets/monster_tokens/Men_1.png",
  "huron gigante": "/assets/monster_tokens/Weasel.png",
  "jabali": "/assets/monster_tokens/Boar.png",
  "jalea ocre": "/assets/monster_tokens/Ochre_Jelly.png",
  "kobold": "/assets/monster_tokens/Kobold.png",
  "langosta cavernaria": "/assets/monster_tokens/Cave_Cricket.png",
  "leon": "/assets/monster_tokens/Cat_Great_Lynx.png",
  "lobo comun": "/assets/monster_tokens/Wolf.png",
  "lodo verde": "/assets/monster_tokens/Green_Slime.png",
  "lubina gigante": "/assets/monster_tokens/Fish_Giant_Carp.png",
  "manticora": "/assets/monster_tokens/Manticore.png",
  "mastodonte": "/assets/monster_tokens/Mastodon.png",
  "mediano": "/assets/monster_tokens/Halfling_1.png",
  "medusa": "/assets/monster_tokens/Medusa.png",
  "mercader": "/assets/monster_tokens/Men_Merchant_2.png",
  "minotauro": "/assets/monster_tokens/Minotaur.png",
  "moho amarillo": "/assets/monster_tokens/Mold.png",
  "momia": "/assets/monster_tokens/Mummy.png",
  "monstruo corrosivo": "/assets/monster_tokens/Rust_Monster.png",
  "mosca ladrona": "/assets/monster_tokens/Dragonfly.png",
  "mula": "/assets/monster_tokens/Horse.png",
  "murcielago comun": "/assets/monster_tokens/Bat_Ordinary.png",
  "murcielago gigante": "/assets/monster_tokens/Bat_Giant.png",
  "murcielago vampiro gigante": "/assets/monster_tokens/Doombat.png",
  "musarana gigante": "/assets/monster_tokens/Rat_Giant.png",
  "narval": "/assets/monster_tokens/Whale_Narwhal.png",
  "neandertal (cavernicola)": "/assets/monster_tokens/Men_Caveman.png",
  "necrofago": "/assets/monster_tokens/Ghoul_1.png",
  "nixie": "/assets/monster_tokens/Nixie.png",
  "noble": "/assets/monster_tokens/Men_2.png",
  "nomada": "/assets/monster_tokens/Human_Tribal_Culture.png",
  "ogro": "/assets/monster_tokens/Ogre.png",
  "orca": "/assets/monster_tokens/Whale_Narwhal.png",
  "orco": "/assets/monster_tokens/Orc_1.png",
  "osgo": "/assets/monster_tokens/Bugbear.png",
  "oso cavernario": "/assets/monster_tokens/Bear.png",
  "oso lechuza": "/assets/monster_tokens/Owlbear.png",
  "oso negro": "/assets/monster_tokens/Bear.png",
  "oso pardo": "/assets/monster_tokens/Bear.png",
  "oso polar": "/assets/monster_tokens/Bear_Northern_Polar_Bear.png",
  "pantera": "/assets/monster_tokens/Cat_Great_Lynx.png",
  "pegaso": "/assets/monster_tokens/Pegasus.png",
  "perro del infierno": "/assets/monster_tokens/Hell_Hound.png",
  "perro intermitente": "/assets/monster_tokens/Blink_Dog.png",
  "pez de roca gigante": "/assets/monster_tokens/Fish_Giant_Catfish.png",
  "pirana gigante": "/assets/monster_tokens/Fish_Giant_Piranha.png",
  "pirata": "/assets/monster_tokens/Men_Pirate.png",
  "piton de roca": "/assets/monster_tokens/Snake_Constrictor.png",
  "pixie": "/assets/monster_tokens/Pixie.png",
  "pteranodon": "/assets/monster_tokens/Petrodactyl.png",
  "pterodactilo": "/assets/monster_tokens/Petrodactyl.png",
  "pulpo gigante": "/assets/monster_tokens/Octopus_Giant.png",
  "puma": "/assets/monster_tokens/Cat_Great_Lynx.png",
  "quimera": "/assets/monster_tokens/Chimera.png",
  "rata comun": "/assets/monster_tokens/Rat.png",
  "rata gigante": "/assets/monster_tokens/Rat_Giant.png",
  "rhagodessa": "/assets/monster_tokens/Spider_Giant.png",
  "rinoceronte comun": "/assets/monster_tokens/Rhinoceros.png",
  "rinoceronte lanudo": "/assets/monster_tokens/Rhinoceros.png",
  "roc enorme": "/assets/monster_tokens/Roc.png",
  "roc gigante": "/assets/monster_tokens/Roc.png",
  "roc pequeno": "/assets/monster_tokens/Roc.png",
  "salamandra de fuego": "/assets/monster_tokens/Salamander_Fire.png",
  "salamandra de hielo": "/assets/monster_tokens/Salamander_Frost.png",
  "sanguijuela gigante": "/assets/monster_tokens/Leech_Giant.png",
  "sapo gigante": "/assets/monster_tokens/Toad_Giant.png",
  "serpiente marina": "/assets/monster_tokens/Snake_Giant_Sea.png",
  "sierpe marina (menor)": "/assets/monster_tokens/Sea_Serpent_Lesser.png",
  "siluro gigante": "/assets/monster_tokens/Fish_Giant_Catfish.png",
  "simio blanco": "/assets/monster_tokens/Ape_White.png",
  "sombra": "/assets/monster_tokens/Shadow.png",
  "tarantela": "/assets/monster_tokens/Tarantella.png",
  "termita de agua dulce": "/assets/monster_tokens/Termite_Water.png",
  "termita de agua salada": "/assets/monster_tokens/Termite_Water.png",
  "termita de pantano": "/assets/monster_tokens/Termite_Water.png",
  "throghrin": "/assets/monster_tokens/Thoul.png",
  "tiburon mako": "/assets/monster_tokens/Fish_Athasian_Shark.png",
  "tiburon toro": "/assets/monster_tokens/Fish_Athasian_Shark.png",
  "tigre": "/assets/monster_tokens/Cat_Great_Tiger.png",
  "tigre dientes de sable": "/assets/monster_tokens/Cat_Great_Sabre-tooth_Tiger.png",
  "titanoterio": "/assets/monster_tokens/Baluchitherium.png",
  "tortuga dragon": "/assets/monster_tokens/Dragon_Turtle.png",
  "treant": "/assets/monster_tokens/Treant.png",
  "triceratops": "/assets/monster_tokens/Triceratops.png",
  "triton": "/assets/monster_tokens/Merman.png",
  "troglodita": "/assets/monster_tokens/Troglodyte.png",
  "troll": "/assets/monster_tokens/Troll_1.png",
  "tuatara": "/assets/monster_tokens/Lizard_Giant_Foot-Pad.png",
  "tumulario": "/assets/monster_tokens/Wight.png",
  "tyrannosaurus rex": "/assets/monster_tokens/Tyrannosaurus_Rex.png",
  "unicornio": "/assets/monster_tokens/Unicorn.png",
  "vampiro": "/assets/monster_tokens/Vampire.png",
  "veterano": "/assets/monster_tokens/Men_Mercenaries_1.png",
  "vibora": "/assets/monster_tokens/Snake_Poisonous.png",
  "viuda negra": "/assets/monster_tokens/Spider_Giant.png",
  "zombi": "/assets/monster_tokens/Zombie_1.png",
};

/**
 * Full catalog of locally downloaded classic monster token files in public/assets/monster_tokens/.
 */
export const LOCAL_MONSTER_TOKEN_LIBRARY: Record<string, string> = {
  "aarakocra bird-man": "/assets/monster_tokens/Aarakocra_Bird-Man.png",
  "aarakocra bird-man alt": "/assets/monster_tokens/Aarakocra_Bird-Man_alt.png",
  "aboleth": "/assets/monster_tokens/Aboleth.png",
  "achaierai": "/assets/monster_tokens/Achaierai.png",
  "achaierai alt": "/assets/monster_tokens/Achaierai_Alt.png",
  "actaeon": "/assets/monster_tokens/Actaeon.png",
  "adherer": "/assets/monster_tokens/Adherer.png",
  "afanc": "/assets/monster_tokens/Afanc.png",
  "al-mi raj": "/assets/monster_tokens/Al-Mi_Raj.png",
  "aleax": "/assets/monster_tokens/Aleax.png",
  "algoid": "/assets/monster_tokens/Algoid.png",
  "allosaurus": "/assets/monster_tokens/Allosaurus.png",
  "amber lotus flower": "/assets/monster_tokens/Amber_Lotus_Flower.png",
  "amoeba giant": "/assets/monster_tokens/Amoeba_Giant.png",
  "anhkheg": "/assets/monster_tokens/Anhkheg.png",
  "annelid great": "/assets/monster_tokens/Annelid_Great.png",
  "annis": "/assets/monster_tokens/Annis.png",
  "ant giant": "/assets/monster_tokens/Ant_Giant.png",
  "ant lion": "/assets/monster_tokens/Ant_Lion.png",
  "ape carnivorous": "/assets/monster_tokens/Ape_Carnivorous.png",
  "ape white": "/assets/monster_tokens/Ape_White.png",
  "apparation": "/assets/monster_tokens/Apparation.png",
  "aranea": "/assets/monster_tokens/Aranea.png",
  "archelon": "/assets/monster_tokens/Archelon.png",
  "archer bush": "/assets/monster_tokens/Archer_Bush.png",
  "ascomoid": "/assets/monster_tokens/Ascomoid.png",
  "ash crawler": "/assets/monster_tokens/Ash_Crawler.png",
  "aspis": "/assets/monster_tokens/Aspis.png",
  "assassin bug": "/assets/monster_tokens/Assassin_Bug.png",
  "atomie": "/assets/monster_tokens/Atomie.png",
  "aurumvorax": "/assets/monster_tokens/Aurumvorax.png",
  "axe beak": "/assets/monster_tokens/Axe_Beak.png",
  "azer": "/assets/monster_tokens/Azer.png",
  "babbler": "/assets/monster_tokens/Babbler.png",
  "babbler alt": "/assets/monster_tokens/Babbler_alt.png",
  "baboon": "/assets/monster_tokens/Baboon.png",
  "baku": "/assets/monster_tokens/Baku.png",
  "baldandar": "/assets/monster_tokens/Baldandar.png",
  "baluchitherium": "/assets/monster_tokens/Baluchitherium.png",
  "banderlog": "/assets/monster_tokens/Banderlog.png",
  "banderlog alt": "/assets/monster_tokens/Banderlog_alt.png",
  "banshee lesser": "/assets/monster_tokens/Banshee_Lesser.png",
  "bargda": "/assets/monster_tokens/Bargda.png",
  "basidirond": "/assets/monster_tokens/Basidirond.png",
  "basilisk": "/assets/monster_tokens/Basilisk.png",
  "basilisk greater": "/assets/monster_tokens/Basilisk_Greater.png",
  "bat fire": "/assets/monster_tokens/Bat_Fire.png",
  "bat giant": "/assets/monster_tokens/Bat_Giant.png",
  "bat ordinary": "/assets/monster_tokens/Bat_Ordinary.png",
  "bear": "/assets/monster_tokens/Bear.png",
  "bear northern polar bear": "/assets/monster_tokens/Bear_Northern_Polar_Bear.png",
  "bee giant": "/assets/monster_tokens/Bee_Giant.png",
  "bee giant alt": "/assets/monster_tokens/Bee_Giant_alt.png",
  "beetle death watch": "/assets/monster_tokens/Beetle_Death_Watch.png",
  "beetle earthquake": "/assets/monster_tokens/Beetle_Earthquake.png",
  "beetle giant": "/assets/monster_tokens/Beetle_Giant.png",
  "beetle slicer": "/assets/monster_tokens/Beetle_Slicer.png",
  "behemoth": "/assets/monster_tokens/Behemoth.png",
  "behir": "/assets/monster_tokens/Behir.png",
  "beholder": "/assets/monster_tokens/Beholder.png",
  "beholder aquatic": "/assets/monster_tokens/Beholder_Aquatic.png",
  "berbalang": "/assets/monster_tokens/Berbalang.png",
  "berbalang alt": "/assets/monster_tokens/Berbalang_alt.png",
  "berserker": "/assets/monster_tokens/Berserker.png",
  "bhut": "/assets/monster_tokens/Bhut.png",
  "black pudding": "/assets/monster_tokens/Black_Pudding.png",
  "blindheim": "/assets/monster_tokens/Blindheim.png",
  "blink dog": "/assets/monster_tokens/Blink_Dog.png",
  "blood hawk": "/assets/monster_tokens/Blood_Hawk.png",
  "bloodworm giant": "/assets/monster_tokens/Bloodworm_Giant.png",
  "boalisk": "/assets/monster_tokens/Boalisk.png",
  "boar": "/assets/monster_tokens/Boar.png",
  "bodak": "/assets/monster_tokens/Bodak.png",
  "boggart": "/assets/monster_tokens/Boggart.png",
  "boggle": "/assets/monster_tokens/Boggle.png",
  "boggle alt": "/assets/monster_tokens/Boggle_alt.png",
  "bonesnapper": "/assets/monster_tokens/Bonesnapper.png",
  "boobrie": "/assets/monster_tokens/Boobrie.png",
  "booka": "/assets/monster_tokens/Booka.png",
  "booka alt": "/assets/monster_tokens/Booka_alt.png",
  "bowler": "/assets/monster_tokens/Bowler.png",
  "brain collector": "/assets/monster_tokens/Brain_Collector.png",
  "brain mole": "/assets/monster_tokens/Brain_Mole.png",
  "brownie": "/assets/monster_tokens/Brownie.png",
  "buckawn": "/assets/monster_tokens/Buckawn.png",
  "bugbear": "/assets/monster_tokens/Bugbear.png",
  "bugbear alt": "/assets/monster_tokens/Bugbear_alt.png",
  "bulette": "/assets/monster_tokens/Bulette.png",
  "bullywug": "/assets/monster_tokens/Bullywug.png",
  "bunyip": "/assets/monster_tokens/Bunyip.png",
  "camel of the pearl": "/assets/monster_tokens/Camel_of_the_Pearl.png",
  "carbuncle": "/assets/monster_tokens/Carbuncle.png",
  "carrion crawler": "/assets/monster_tokens/Carrion_Crawler.png",
  "caryatid column": "/assets/monster_tokens/Caryatid_Column.png",
  "cat": "/assets/monster_tokens/Cat.png",
  "cat great lynx": "/assets/monster_tokens/Cat_Great_Lynx.png",
  "cat great sabre-tooth tiger": "/assets/monster_tokens/Cat_Great_Sabre-tooth_Tiger.png",
  "cat great tiger": "/assets/monster_tokens/Cat_Great_Tiger.png",
  "cat lord": "/assets/monster_tokens/Cat_Lord.png",
  "cat lord alt": "/assets/monster_tokens/Cat_Lord_alt.png",
  "caterwaul": "/assets/monster_tokens/Caterwaul.png",
  "catfish giant": "/assets/monster_tokens/Catfish_Giant.png",
  "catfish giant alt": "/assets/monster_tokens/Catfish_Giant_alt.png",
  "catoblepas": "/assets/monster_tokens/Catoblepas.png",
  "cave cricket": "/assets/monster_tokens/Cave_Cricket.png",
  "cave fisher": "/assets/monster_tokens/Cave_Fisher.png",
  "cay-man": "/assets/monster_tokens/Cay-Man.png",
  "centaur": "/assets/monster_tokens/Centaur.png",
  "centipede": "/assets/monster_tokens/Centipede.png",
  "centipede giant": "/assets/monster_tokens/Centipede_Giant.png",
  "chameleon man": "/assets/monster_tokens/Chameleon_Man.png",
  "cheetah": "/assets/monster_tokens/Cheetah.png",
  "chevall": "/assets/monster_tokens/Chevall.png",
  "chimera": "/assets/monster_tokens/Chimera.png",
  "choker": "/assets/monster_tokens/Choker.png",
  "chrone of chaos": "/assets/monster_tokens/Chrone_of_Chaos.png",
  "cifal": "/assets/monster_tokens/Cifal.png",
  "cloaker": "/assets/monster_tokens/Cloaker.png",
  "clubnek": "/assets/monster_tokens/Clubnek.png",
  "cockatrice": "/assets/monster_tokens/Cockatrice.png",
  "coffer corpse": "/assets/monster_tokens/Coffer_Corpse.png",
  "coltpixy": "/assets/monster_tokens/Coltpixy.png",
  "cooshee elven dog": "/assets/monster_tokens/Cooshee_Elven_Dog.png",
  "couatl": "/assets/monster_tokens/Couatl.png",
  "couatl alt": "/assets/monster_tokens/Couatl_alt.png",
  "crabman": "/assets/monster_tokens/Crabman.png",
  "crabman alt": "/assets/monster_tokens/Crabman_alt.png",
  "crane giant": "/assets/monster_tokens/Crane_Giant.png",
  "crocodile": "/assets/monster_tokens/Crocodile.png",
  "cryion": "/assets/monster_tokens/Cryion.png",
  "crypt thing": "/assets/monster_tokens/Crypt_Thing.png",
  "crypt thing alt": "/assets/monster_tokens/Crypt_Thing_alt.png",
  "crysmal": "/assets/monster_tokens/Crysmal.png",
  "cyclopskin": "/assets/monster_tokens/Cyclopskin.png",
  "daemon arcana-": "/assets/monster_tokens/Daemon_Arcana-.png",
  "daemon charon the boatman of the lower planes": "/assets/monster_tokens/Daemon_Charon_The_Boatman_of_the_Lower_Planes.png",
  "daemon charon-": "/assets/monster_tokens/Daemon_Charon-.png",
  "daemon dergho-": "/assets/monster_tokens/Daemon_Dergho-.png",
  "daemon hydro-": "/assets/monster_tokens/Daemon_Hydro-.png",
  "dakon": "/assets/monster_tokens/Dakon.png",
  "dark creeper": "/assets/monster_tokens/Dark_Creeper.png",
  "dark creeper alt": "/assets/monster_tokens/Dark_Creeper_alt.png",
  "dark stalker": "/assets/monster_tokens/Dark_Stalker.png",
  "dark wing": "/assets/monster_tokens/Dark_Wing.png",
  "darkhood rorphyr": "/assets/monster_tokens/Darkhood_Rorphyr.png",
  "death dog": "/assets/monster_tokens/Death_Dog.png",
  "death dog alt": "/assets/monster_tokens/Death_Dog_alt.png",
  "death fiend ostego": "/assets/monster_tokens/Death_Fiend_Ostego.png",
  "death knight": "/assets/monster_tokens/Death_Knight.png",
  "decapus": "/assets/monster_tokens/Decapus.png",
  "deep glaurant": "/assets/monster_tokens/Deep_Glaurant.png",
  "demon balor": "/assets/monster_tokens/Demon_Balor.png",
  "demon demogorgon": "/assets/monster_tokens/Demon_Demogorgon.png",
  "demon galbrezu": "/assets/monster_tokens/Demon_Galbrezu.png",
  "demon hezrou": "/assets/monster_tokens/Demon_Hezrou.png",
  "demon juiblex the faceless lord": "/assets/monster_tokens/Demon_Juiblex_The_Faceless_Lord.png",
  "demon lolth": "/assets/monster_tokens/Demon_Lolth.png",
  "demon manes": "/assets/monster_tokens/Demon_Manes.png",
  "demon marilith": "/assets/monster_tokens/Demon_Marilith.png",
  "demon nalfeshnee": "/assets/monster_tokens/Demon_Nalfeshnee.png",
  "demon orcus": "/assets/monster_tokens/Demon_Orcus.png",
  "demon succubus": "/assets/monster_tokens/Demon_Succubus.png",
  "demon vrock": "/assets/monster_tokens/Demon_Vrock.png",
  "demon yeenoghu": "/assets/monster_tokens/Demon_Yeenoghu.png",
  "denzelian": "/assets/monster_tokens/Denzelian.png",
  "desert ghost": "/assets/monster_tokens/Desert_Ghost.png",
  "devil asmodeus": "/assets/monster_tokens/Devil_Asmodeus.png",
  "devil baalzebul": "/assets/monster_tokens/Devil_Baalzebul.png",
  "devil barbed": "/assets/monster_tokens/Devil_Barbed.png",
  "devil bone": "/assets/monster_tokens/Devil_Bone.png",
  "devil dispater": "/assets/monster_tokens/Devil_Dispater.png",
  "devil dog": "/assets/monster_tokens/Devil_Dog.png",
  "devil erinyes": "/assets/monster_tokens/Devil_Erinyes.png",
  "devil geryon": "/assets/monster_tokens/Devil_Geryon.png",
  "devil horned malebranche": "/assets/monster_tokens/Devil_Horned_Malebranche.png",
  "devil ice": "/assets/monster_tokens/Devil_Ice.png",
  "devil lemure": "/assets/monster_tokens/Devil_Lemure.png",
  "devil pit fiend": "/assets/monster_tokens/Devil_Pit_Fiend.png",
  "devil styx": "/assets/monster_tokens/Devil_Styx.png",
  "dinosaur apatosaurus brontosaurus": "/assets/monster_tokens/Dinosaur_Apatosaurus_Brontosaurus.png",
  "dinosaur brachiosaurus": "/assets/monster_tokens/Dinosaur_Brachiosaurus.png",
  "dinosaur ceratosaurus": "/assets/monster_tokens/Dinosaur_Ceratosaurus.png",
  "dinosaur stegosaurus": "/assets/monster_tokens/Dinosaur_Stegosaurus.png",
  "dire corby": "/assets/monster_tokens/Dire_Corby.png",
  "disenchanter": "/assets/monster_tokens/Disenchanter.png",
  "displacer beast": "/assets/monster_tokens/Displacer_Beast.png",
  "djinni": "/assets/monster_tokens/Djinni.png",
  "dog elven coin-sith fey hound": "/assets/monster_tokens/Dog_Elven_Coin-sith_Fey_Hound.png",
  "dog war": "/assets/monster_tokens/Dog_War.png",
  "dolphin": "/assets/monster_tokens/Dolphin.png",
  "doombat": "/assets/monster_tokens/Doombat.png",
  "doppelganger greater": "/assets/monster_tokens/Doppelganger_Greater.png",
  "draco": "/assets/monster_tokens/Draco.png",
  "dragon": "/assets/monster_tokens/Dragon.png",
  "dragon black": "/assets/monster_tokens/Dragon_Black.png",
  "dragon blue": "/assets/monster_tokens/Dragon_Blue.png",
  "dragon carp yu lung": "/assets/monster_tokens/Dragon_Carp_Yu_Lung.png",
  "dragon celestial t ien lung": "/assets/monster_tokens/Dragon_Celestial_T_ien_Lung.png",
  "dragon coiled pan lung": "/assets/monster_tokens/Dragon_Coiled_Pan_Lung.png",
  "dragon gold": "/assets/monster_tokens/Dragon_Gold.png",
  "dragon green": "/assets/monster_tokens/Dragon_Green.png",
  "dragon pocket": "/assets/monster_tokens/Dragon_Pocket.png",
  "dragon red": "/assets/monster_tokens/Dragon_Red.png",
  "dragon sea": "/assets/monster_tokens/Dragon_Sea.png",
  "dragon turtle": "/assets/monster_tokens/Dragon_Turtle.png",
  "dragon undead": "/assets/monster_tokens/Dragon_Undead.png",
  "dragon undead alt": "/assets/monster_tokens/Dragon_Undead_Alt.png",
  "dragon white": "/assets/monster_tokens/Dragon_White.png",
  "dragonfly": "/assets/monster_tokens/Dragonfly.png",
  "dragonne": "/assets/monster_tokens/Dragonne.png",
  "dryad": "/assets/monster_tokens/Dryad.png",
  "dusanu": "/assets/monster_tokens/Dusanu.png",
  "dwarf": "/assets/monster_tokens/Dwarf.png",
  "eagle giant": "/assets/monster_tokens/Eagle_Giant.png",
  "eel electric": "/assets/monster_tokens/Eel_Electric.png",
  "efreeti": "/assets/monster_tokens/Efreeti.png",
  "elemental air": "/assets/monster_tokens/Elemental_Air.png",
  "elemental earth": "/assets/monster_tokens/Elemental_Earth.png",
  "elemental fire": "/assets/monster_tokens/Elemental_Fire.png",
  "elemental water": "/assets/monster_tokens/Elemental_Water.png",
  "elephant": "/assets/monster_tokens/Elephant.png",
  "elf 1": "/assets/monster_tokens/Elf_1.png",
  "elf aquatic": "/assets/monster_tokens/Elf_Aquatic.png",
  "elf shadow": "/assets/monster_tokens/Elf_Shadow.png",
  "elk giant": "/assets/monster_tokens/Elk_Giant.png",
  "faedorne": "/assets/monster_tokens/Faedorne.png",
  "feywing": "/assets/monster_tokens/Feywing.png",
  "fish athasian shark": "/assets/monster_tokens/Fish_Athasian_Shark.png",
  "fish giant carp": "/assets/monster_tokens/Fish_Giant_Carp.png",
  "fish giant catfish": "/assets/monster_tokens/Fish_Giant_Catfish.png",
  "fish giant piranha": "/assets/monster_tokens/Fish_Giant_Piranha.png",
  "flitterlings": "/assets/monster_tokens/Flitterlings.png",
  "gargoyle": "/assets/monster_tokens/Gargoyle.png",
  "gecko": "/assets/monster_tokens/Gecko.png",
  "ghost": "/assets/monster_tokens/Ghost.png",
  "ghoul 1": "/assets/monster_tokens/Ghoul_1.png",
  "ghoul 2": "/assets/monster_tokens/Ghoul_2.png",
  "ghoul 3": "/assets/monster_tokens/Ghoul_3.png",
  "ghoul 4": "/assets/monster_tokens/Ghoul_4.png",
  "ghoul 5": "/assets/monster_tokens/Ghoul_5.png",
  "ghoul 6": "/assets/monster_tokens/Ghoul_6.png",
  "ghoul 7": "/assets/monster_tokens/Ghoul_7.png",
  "giant cloud": "/assets/monster_tokens/Giant_Cloud.png",
  "giant fire": "/assets/monster_tokens/Giant_Fire.png",
  "giant frost": "/assets/monster_tokens/Giant_Frost.png",
  "giant hill": "/assets/monster_tokens/Giant_Hill.png",
  "giant stone": "/assets/monster_tokens/Giant_Stone.png",
  "giant storm": "/assets/monster_tokens/Giant_Storm.png",
  "gnoll": "/assets/monster_tokens/Gnoll.png",
  "gnome": "/assets/monster_tokens/Gnome.png",
  "goat": "/assets/monster_tokens/Goat.png",
  "goblin": "/assets/monster_tokens/Goblin.png",
  "golem bone": "/assets/monster_tokens/Golem_Bone.png",
  "golem clay": "/assets/monster_tokens/Golem_Clay.png",
  "golem iron": "/assets/monster_tokens/Golem_Iron.png",
  "golem wood": "/assets/monster_tokens/Golem_Wood.png",
  "gorgon": "/assets/monster_tokens/Gorgon.png",
  "gray ooze": "/assets/monster_tokens/Gray_Ooze.png",
  "green slime": "/assets/monster_tokens/Green_Slime.png",
  "griffon": "/assets/monster_tokens/Griffon.png",
  "halfling 1": "/assets/monster_tokens/Halfling_1.png",
  "harpy": "/assets/monster_tokens/Harpy.png",
  "haunt banshee ghost poltergeist": "/assets/monster_tokens/Haunt_Banshee_Ghost_Poltergeist.png",
  "hawk giant": "/assets/monster_tokens/Hawk_Giant.png",
  "hell hound": "/assets/monster_tokens/Hell_Hound.png",
  "hippogriff": "/assets/monster_tokens/Hippogriff.png",
  "hobgoblin": "/assets/monster_tokens/Hobgoblin.png",
  "horse": "/assets/monster_tokens/Horse.png",
  "horse war": "/assets/monster_tokens/Horse_War.png",
  "human tribal culture": "/assets/monster_tokens/Human_Tribal_Culture.png",
  "hydra": "/assets/monster_tokens/Hydra.png",
  "insect swarm": "/assets/monster_tokens/Insect_Swarm.png",
  "invisible stalker": "/assets/monster_tokens/Invisible_Stalker.png",
  "killer bee": "/assets/monster_tokens/Killer_Bee.png",
  "kobold": "/assets/monster_tokens/Kobold.png",
  "leech giant": "/assets/monster_tokens/Leech_Giant.png",
  "living statue 1": "/assets/monster_tokens/Living_Statue_1.png",
  "living statue 2": "/assets/monster_tokens/Living_Statue_2.png",
  "living statue crystal": "/assets/monster_tokens/Living_Statue_Crystal.png",
  "lizard giant foot-pad": "/assets/monster_tokens/Lizard_Giant_Foot-Pad.png",
  "lizard man": "/assets/monster_tokens/Lizard_Man.png",
  "lycanthrope werebear": "/assets/monster_tokens/Lycanthrope_Werebear.png",
  "lycanthrope wereboar": "/assets/monster_tokens/Lycanthrope_Wereboar.png",
  "lycanthrope wererat": "/assets/monster_tokens/Lycanthrope_Wererat.png",
  "lycanthrope weretiger": "/assets/monster_tokens/Lycanthrope_Weretiger.png",
  "lycanthrope werewolf": "/assets/monster_tokens/Lycanthrope_Werewolf.png",
  "manticore": "/assets/monster_tokens/Manticore.png",
  "mastodon": "/assets/monster_tokens/Mastodon.png",
  "medusa": "/assets/monster_tokens/Medusa.png",
  "men 1": "/assets/monster_tokens/Men_1.png",
  "men 2": "/assets/monster_tokens/Men_2.png",
  "men berserker": "/assets/monster_tokens/Men_Berserker.png",
  "men caveman": "/assets/monster_tokens/Men_Caveman.png",
  "men dervish": "/assets/monster_tokens/Men_Dervish.png",
  "men mercenaries 1": "/assets/monster_tokens/Men_Mercenaries_1.png",
  "men mercenaries 2": "/assets/monster_tokens/Men_Mercenaries_2.png",
  "men merchant 1": "/assets/monster_tokens/Men_Merchant_1.png",
  "men merchant 2": "/assets/monster_tokens/Men_Merchant_2.png",
  "men pirate": "/assets/monster_tokens/Men_Pirate.png",
  "merman": "/assets/monster_tokens/Merman.png",
  "minotaur": "/assets/monster_tokens/Minotaur.png",
  "mold": "/assets/monster_tokens/Mold.png",
  "mummy": "/assets/monster_tokens/Mummy.png",
  "nixie": "/assets/monster_tokens/Nixie.png",
  "ochre jelly": "/assets/monster_tokens/Ochre_Jelly.png",
  "octopus giant": "/assets/monster_tokens/Octopus_Giant.png",
  "ogre": "/assets/monster_tokens/Ogre.png",
  "ooze-slime-jelly gelatinous cube": "/assets/monster_tokens/Ooze-Slime-Jelly_Gelatinous_Cube.png",
  "orc 1": "/assets/monster_tokens/Orc_1.png",
  "owlbear": "/assets/monster_tokens/Owlbear.png",
  "pegasus": "/assets/monster_tokens/Pegasus.png",
  "petrodactyl": "/assets/monster_tokens/Petrodactyl.png",
  "pixie": "/assets/monster_tokens/Pixie.png",
  "purple worm": "/assets/monster_tokens/Purple_Worm.png",
  "rat": "/assets/monster_tokens/Rat.png",
  "rat giant": "/assets/monster_tokens/Rat_Giant.png",
  "rhinoceros": "/assets/monster_tokens/Rhinoceros.png",
  "roc": "/assets/monster_tokens/Roc.png",
  "rust monster": "/assets/monster_tokens/Rust_Monster.png",
  "salamander fire": "/assets/monster_tokens/Salamander_Fire.png",
  "salamander frost": "/assets/monster_tokens/Salamander_Frost.png",
  "scorpion giant": "/assets/monster_tokens/Scorpion_Giant.png",
  "sea serpent lesser": "/assets/monster_tokens/Sea_Serpent_Lesser.png",
  "sekelton 2": "/assets/monster_tokens/Sekelton_2.png",
  "shadow": "/assets/monster_tokens/Shadow.png",
  "shrieker": "/assets/monster_tokens/Shrieker.png",
  "skeleton 1": "/assets/monster_tokens/Skeleton_1.png",
  "skeleton 2": "/assets/monster_tokens/Skeleton_2.png",
  "skeleton 3": "/assets/monster_tokens/Skeleton_3.png",
  "skeleton 4": "/assets/monster_tokens/Skeleton_4.png",
  "snake cobra": "/assets/monster_tokens/Snake_Cobra.png",
  "snake constrictor": "/assets/monster_tokens/Snake_Constrictor.png",
  "snake giant sea": "/assets/monster_tokens/Snake_Giant_Sea.png",
  "snake poisonous": "/assets/monster_tokens/Snake_Poisonous.png",
  "snake rock rattler": "/assets/monster_tokens/Snake_Rock_Rattler.png",
  "spectre": "/assets/monster_tokens/Spectre.png",
  "sphinx": "/assets/monster_tokens/Sphinx.png",
  "spider giant": "/assets/monster_tokens/Spider_Giant.png",
  "sprite": "/assets/monster_tokens/Sprite.png",
  "squid giant": "/assets/monster_tokens/Squid_Giant.png",
  "stirge 1": "/assets/monster_tokens/Stirge_1.png",
  "tarantella": "/assets/monster_tokens/Tarantella.png",
  "termite water": "/assets/monster_tokens/Termite_Water.png",
  "thoul": "/assets/monster_tokens/Thoul.png",
  "toad giant": "/assets/monster_tokens/Toad_Giant.png",
  "treant": "/assets/monster_tokens/Treant.png",
  "triceratops": "/assets/monster_tokens/Triceratops.png",
  "troglodyte": "/assets/monster_tokens/Troglodyte.png",
  "troll 1": "/assets/monster_tokens/Troll_1.png",
  "tyrannosaurus rex": "/assets/monster_tokens/Tyrannosaurus_Rex.png",
  "unicorn": "/assets/monster_tokens/Unicorn.png",
  "vampire": "/assets/monster_tokens/Vampire.png",
  "weasel": "/assets/monster_tokens/Weasel.png",
  "whale narwhal": "/assets/monster_tokens/Whale_Narwhal.png",
  "wight": "/assets/monster_tokens/Wight.png",
  "wolf": "/assets/monster_tokens/Wolf.png",
  "wolf dread": "/assets/monster_tokens/Wolf_Dread.png",
  "wyvern": "/assets/monster_tokens/Wyvern.png",
  "zombie 1": "/assets/monster_tokens/Zombie_1.png",
  "zombie 2": "/assets/monster_tokens/Zombie_2.png",
  "zombie 3": "/assets/monster_tokens/Zombie_3.png",
  "zombie 4": "/assets/monster_tokens/Zombie_4.png",
};

/**
 * Accent-normalized Spanish alias fallback for custom creatures not directly in bestiary.ts.
 */
export const SPANISH_TO_ENGLISH_MONSTER: Record<string, string> = {
  'goblin': 'goblin',
  'hobgoblin': 'hobgoblin',
  'orco': 'orc 1',
  'ogro': 'ogre',
  'troll': 'troll 1',
  'gnoll': 'gnoll',
  'osgo': 'bugbear',
  'bugbear': 'bugbear',
  'kobold': 'kobold',
  'esqueleto': 'skeleton 1',
  'zombi': 'zombie 1',
  'necrofago': 'ghoul 1',
  'ghoul': 'ghoul 1',
  'vampiro': 'vampire',
  'espectro': 'spectre',
  'momia': 'mummy',
  'tumulario': 'wight',
  'fantasma': 'haunt banshee ghost poltergeist',
  'dragon rojo': 'dragon red',
  'dragon azul': 'dragon blue',
  'dragon negro': 'dragon black',
  'dragon verde': 'dragon green',
  'dragon blanco': 'dragon white',
  'dragon dorado': 'dragon gold',
  'dragon': 'dragon',
  'arana': 'spider giant',
  'lobo': 'wolf',
  'huargo': 'wolf dread',
  'oso lechuza': 'owlbear',
  'oso': 'bear',
  'rata': 'rat giant',
  'murcielago': 'bat giant',
  'escarabajo': 'beetle giant',
  'salamandra': 'salamander fire',
  'cieno': 'gray ooze',
  'jalea ocre': 'ochre jelly',
  'limo': 'green slime',
  'moho': 'mold',
  'cubo gelatinoso': 'ooze-slime-jelly gelatinous cube',
  'pudin negro': 'black pudding',
  'pudding negro': 'black pudding',
  'minotauro': 'minotaur',
  'medusa': 'medusa',
  'harpia': 'harpy',
  'arpia': 'harpy',
  'hidra': 'hydra',
  'basilisco': 'basilisk',
  'cacatriz': 'cockatrice',
  'quimera': 'chimera',
  'gargola': 'gargoyle',
  'gigante de fuego': 'giant fire',
  'gigante de hielo': 'giant frost',
  'gigante de piedra': 'giant stone',
  'gigante de las tormentas': 'giant storm',
  'gigante de las nubes': 'giant cloud',
  'gigante de las colinas': 'giant hill',
  'gigante': 'giant hill',
  'centauro': 'centaur',
  'hombre lagarto': 'lizard man',
  'hombre lobo': 'lycanthrope werewolf',
  'hombre oso': 'lycanthrope werebear',
  'hombre rata': 'lycanthrope wererat',
  'pirata': 'men pirate',
  'bandido': 'men mercenaries 1',
  'mercenario': 'men mercenaries 1',
  'berserker': 'berserker',
  'acolito': 'men 1',
  'veterano': 'men mercenaries 1',
};
