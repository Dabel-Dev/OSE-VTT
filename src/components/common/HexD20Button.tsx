import React, { useId } from 'react';
import { useThemePrefs, type D20IconColor } from '../../utils/themePrefs';

export type HexD20Tone =
  | 'launch'
  | 'endturn'
  | 'pcs'
  | 'simultaneous'
  | 'declaration'
  | 'waiting';

interface HexD20ButtonProps {
  id?: string;
  tone: HexD20Tone;
  label: string;
  sublabel?: string;
  disabled?: boolean;
  compact?: boolean;
  title?: string;
  colorOverride?: D20IconColor;
  onClick?: () => void;
}

const TONE_PALETTE: Record<
  HexD20Tone,
  { top: string; mid: string; bottom: string; rim: string; facet: string }
> = {
  launch: {
    top: '#1f6bd6',
    mid: '#124a9b',
    bottom: '#092a5c',
    rim: '#a6ccff',
    facet: 'rgba(180, 215, 255, 0.24)',
  },
  endturn: {
    top: '#d63030',
    mid: '#a61717',
    bottom: '#650909',
    rim: '#ffb5b5',
    facet: 'rgba(255, 200, 200, 0.24)',
  },
  pcs: {
    top: '#2d8a35',
    mid: '#1a6120',
    bottom: '#0c3610',
    rim: '#b0f0b4',
    facet: 'rgba(195, 250, 198, 0.24)',
  },
  simultaneous: {
    top: '#8e36c4',
    mid: '#641b91',
    bottom: '#3a0c57',
    rim: '#e2b8ff',
    facet: 'rgba(230, 195, 255, 0.24)',
  },
  declaration: {
    top: '#c4930c',
    mid: '#8c6600',
    bottom: '#543c00',
    rim: '#ffe79e',
    facet: 'rgba(255, 232, 165, 0.26)',
  },
  waiting: {
    top: '#5f7682',
    mid: '#3e5059',
    bottom: '#222d33',
    rim: '#b9cad3',
    facet: 'rgba(210, 224, 232, 0.2)',
  },
};

const CUSTOM_COLOR_TO_TONE: Record<Exclude<D20IconColor, 'auto'>, HexD20Tone> = {
  green: 'pcs',
  red: 'endturn',
  blue: 'launch',
  yellow: 'declaration',
};

export const HexD20Button: React.FC<HexD20ButtonProps> = ({
  id,
  tone,
  label,
  sublabel,
  disabled = false,
  compact = false,
  title,
  colorOverride,
  onClick,
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `d20grad_${uid}`;
  const glossId = `d20gloss_${uid}`;
  const { d20Color } = useThemePrefs();
  const effectiveColor = colorOverride ?? d20Color;
  const resolvedTone =
    effectiveColor && effectiveColor !== 'auto'
      ? CUSTOM_COLOR_TO_TONE[effectiveColor]
      : tone;
  const palette = TONE_PALETTE[resolvedTone];

  return (
    <button
      id={id}
      type="button"
      disabled={disabled}
      title={title || (sublabel ? `${label} · ${sublabel}` : label)}
      onClick={onClick}
      className={`hex-d20-btn ${compact ? 'is-compact' : ''}`}
      style={{
        ['--d20-rim' as string]: palette.rim,
      }}
    >
      <svg
        viewBox="0 0 100 114"
        className="hex-d20-svg"
        aria-hidden="true"
        focusable="false"
      >
        <defs>
          <linearGradient id={gradId} x1="15%" y1="0%" x2="85%" y2="100%">
            <stop offset="0%" stopColor={palette.top} />
            <stop offset="52%" stopColor={palette.mid} />
            <stop offset="100%" stopColor={palette.bottom} />
          </linearGradient>
          <linearGradient id={glossId} x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,255,255,0.28)" />
            <stop offset="48%" stopColor="rgba(255,255,255,0.04)" />
            <stop offset="100%" stopColor="rgba(0,0,0,0.24)" />
          </linearGradient>
        </defs>

        {/* Outer bold black D20 hexagon frame */}
        <polygon
          points="50,3 96,29 96,85 50,111 4,85 4,29"
          fill={`url(#${gradId})`}
          stroke="#000000"
          strokeWidth="3.5"
          strokeLinejoin="round"
        />

        {/* Subtle bevel sheen overlay */}
        <polygon
          points="50,5.5 93.5,30.5 93.5,83.5 50,108.5 6.5,83.5 6.5,30.5"
          fill={`url(#${glossId})`}
          stroke={palette.rim}
          strokeWidth="1.2"
          strokeOpacity="0.65"
          strokeLinejoin="round"
        />

        {/* Classic icosahedron (D20) internal facet lines */}
        <g stroke={palette.facet} strokeWidth="1.2" fill="none" strokeLinejoin="round">
          {/* Central large inverted/upright face triangle */}
          <polygon points="50,18 82,73 18,73" />
          {/* Vertex spokes connecting outer hexagon to inner triangle */}
          <line x1="50" y1="5" x2="50" y2="18" />
          <line x1="93" y1="30" x2="50" y2="18" />
          <line x1="7" y1="30" x2="50" y2="18" />
          <line x1="93" y1="30" x2="82" y2="73" />
          <line x1="7" y1="30" x2="18" y2="73" />
          <line x1="93" y1="84" x2="82" y2="73" />
          <line x1="7" y1="84" x2="18" y2="73" />
          <line x1="50" y1="109" x2="82" y2="73" />
          <line x1="50" y1="109" x2="18" y2="73" />
        </g>

        {/* Bottom shadow facet to enhance 3D die volume */}
        <polygon
          points="18,73 82,73 50,109"
          fill="rgba(0,0,0,0.18)"
        />
        {/* Upper highlight facets */}
        <polygon
          points="50,5 93,30 50,18"
          fill="rgba(255,255,255,0.10)"
        />
        <polygon
          points="50,5 7,30 50,18"
          fill="rgba(255,255,255,0.16)"
        />
      </svg>

      <span className="hex-d20-content">
        <span className="hex-d20-label">{label}</span>
        {sublabel && <span className="hex-d20-sublabel">{sublabel}</span>}
      </span>
    </button>
  );
};
