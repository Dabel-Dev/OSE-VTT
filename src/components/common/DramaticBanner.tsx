import React from 'react';

export type DramaticBannerKind = 'death_pc' | 'death_enemy' | 'victory' | 'tpk';

export interface DramaticBannerData {
  id: string;
  kind: DramaticBannerKind;
  title: string;
  subtitle?: string;
  durationMs?: number;
}

const PC_DEATH_LINES = [
  'Su espada queda en silencio en la oscuridad.',
  'Su luz se apaga entre las piedras frías.',
  'Cae con honor bajo la sombra de la mazmorra.',
  'La muerte reclama su último aliento.',
  'Su leyenda termina en esta cámara.',
];

const ENEMY_DEATH_LINES = [
  'Cae abatido entre polvo y acero.',
  'Un último estertor y silencio.',
  'No volverá a alzarse en combate.',
  'Derribado por la furia del grupo.',
  'Su sangre tiñe el suelo de piedra.',
];

export function pickPcDeathLine(seed = ''): string {
  let hash = Date.now();
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return PC_DEATH_LINES[hash % PC_DEATH_LINES.length];
}

export function pickEnemyDeathLine(seed = ''): string {
  let hash = Date.now();
  for (let i = 0; i < seed.length; i += 1) hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  return ENEMY_DEATH_LINES[hash % ENEMY_DEATH_LINES.length];
}

interface DramaticBannerProps {
  banner: DramaticBannerData | null;
  onDismiss: () => void;
}

const BannerOrnament: React.FC<{ kind: DramaticBannerKind }> = ({ kind }) => {
  if (kind === 'victory') {
    return (
      <svg className="dramatic-banner-icon dramatic-banner-icon--victory" viewBox="0 0 24 24" aria-hidden="true">
        <path
          d="M12 1l2.4 6.6L21 10l-6.6 2.4L12 19l-2.4-6.6L3 10l6.6-2.4L12 1z"
          fill="currentColor"
        />
        <circle cx="12" cy="10" r="2.2" fill="#fffbe6" />
      </svg>
    );
  }
  if (kind === 'death_enemy') {
    return (
      <svg className="dramatic-banner-icon" viewBox="0 0 24 24" aria-hidden="true">
        <path d="M18.3 5.7l-1.4-1.4L12 9.2 7.1 4.3 5.7 5.7l4.9 4.9L4 17.2V20h2.8l6.6-6.6 4.9 4.9 1.4-1.4-4.9-4.9 4.9-4.9-1.4-1.4z" fill="currentColor" />
      </svg>
    );
  }
  // death_pc & tpk — classic stark skull silhouette
  return (
    <svg className="dramatic-banner-icon" viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 2C7.6 2 4 5.4 4 9.7c0 2.7 1.4 5.1 3.5 6.4V19a1 1 0 0 0 1 1h1.2v-2h1.5v2h1.6v-2h1.5v2h1.2a1 1 0 0 0 1-1v-2.9c2.1-1.3 3.5-3.7 3.5-6.4C20 5.4 16.4 2 12 2zm-3.2 9.8a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zm6.4 0a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zm-3.2 1.2l1.2 2h-2.4l1.2-2z"
        fill="currentColor"
      />
    </svg>
  );
};

export const DramaticBanner: React.FC<DramaticBannerProps> = ({ banner, onDismiss }) => {
  if (!banner) return null;
  const durationMs = banner.durationMs ?? (banner.kind === 'victory' || banner.kind === 'tpk' ? 3800 : 2500);
  const kicker =
    banner.kind === 'victory'
      ? 'TRIUNFO DEL GRUPO'
      : banner.kind === 'tpk'
        ? 'TOTAL PARTY KILL · DERROTA'
        : banner.kind === 'death_pc'
          ? 'HÉROE CAÍDO'
          : 'ENEMIGO ABATIDO';

  return (
    <div className="dramatic-banner-anchor" role="status" aria-live="assertive">
      <div
        key={banner.id}
        className={`dramatic-banner dramatic-banner--${banner.kind}`}
        style={{ animationDuration: `${durationMs}ms` }}
        onClick={onDismiss}
        title="Pulsa para cerrar"
      >
        <div className="dramatic-banner-rule" aria-hidden="true" />
        <div className="dramatic-banner-content">
          <div className="dramatic-banner-kicker">
            <BannerOrnament kind={banner.kind} />
            <span>{kicker}</span>
            <BannerOrnament kind={banner.kind} />
          </div>
          <div className="dramatic-banner-title">{banner.title}</div>
          {banner.subtitle && <div className="dramatic-banner-subtitle">{banner.subtitle}</div>}
        </div>
        <div className="dramatic-banner-rule" aria-hidden="true" />
      </div>
    </div>
  );
};
