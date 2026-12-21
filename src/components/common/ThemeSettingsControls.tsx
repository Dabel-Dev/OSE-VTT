import React from 'react';
import {
  D20_COLOR_OPTIONS,
  SHEET_THEME_OPTIONS,
  useThemePrefs,
} from '../../utils/themePrefs';

export const ThemeSettingsControls: React.FC = () => {
  const { sheetTheme, d20Color, setSheetTheme, setD20Color } = useThemePrefs();

  return (
    <div
      className="border padding-6 flex-col gap-6"
      style={{ background: 'var(--surface-panel)', borderColor: 'var(--border-color)' }}
    >
      <div
        className="bold"
        style={{
          fontSize: '0.82rem',
          fontFamily: 'var(--font-heading)',
          borderBottom: '1px solid var(--border-color)',
          paddingBottom: '3px',
          letterSpacing: '0.03em',
        }}
      >
        APARIENCIA Y COLORES
      </div>

      <div>
        <div
          className="bold"
          style={{
            fontSize: '0.78rem',
            fontFamily: 'var(--font-heading)',
            marginBottom: '6px',
          }}
        >
          COLOR DE LA FICHA:
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
            gap: '6px',
          }}
        >
          {SHEET_THEME_OPTIONS.map((opt) => {
            const active = sheetTheme === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className="clickable"
                aria-pressed={active}
                onClick={() => setSheetTheme(opt.id)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '6px 4px',
                  background: '#ffffff',
                  color: '#111111',
                  border: active ? `2.5px solid ${opt.accent}` : '1.5px solid #999',
                  boxShadow: active ? `0 0 0 1px ${opt.accent}` : 'none',
                  cursor: 'pointer',
                  fontFamily: 'var(--font-heading)',
                  fontSize: '0.74rem',
                  fontWeight: active ? 800 : 600,
                }}
              >
                <span
                  aria-hidden="true"
                  style={{
                    width: '28px',
                    height: '18px',
                    background: `linear-gradient(135deg, ${opt.base} 0%, ${opt.base} 65%, ${opt.accent} 65%, ${opt.accent} 100%)`,
                    border: '1px solid #000',
                    display: 'block',
                  }}
                />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div>
        <div
          className="bold"
          style={{
            fontSize: '0.78rem',
            fontFamily: 'var(--font-heading)',
            marginBottom: '6px',
          }}
        >
          COLOR DEL ICONO D20 FLOTANTE:
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
            gap: '5px',
          }}
        >
          {D20_COLOR_OPTIONS.map((opt) => {
            const active = d20Color === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className="clickable"
                aria-pressed={active}
                onClick={() => setD20Color(opt.id)}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: '3px',
                  padding: '5px 2px',
                  background: '#ffffff',
                  color: '#111111',
                  border: active ? '2.5px solid #000' : '1.5px solid #999',
                  boxShadow: active ? '0 0 0 1px #000' : 'none',
                  cursor: 'pointer',
                  fontFamily: 'var(--font-heading)',
                  fontSize: '0.7rem',
                  fontWeight: active ? 800 : 600,
                }}
              >
                <svg
                  width="22"
                  height="25"
                  viewBox="0 0 100 114"
                  aria-hidden="true"
                  style={{ display: 'block' }}
                >
                  <defs>
                    <linearGradient id={`sw_${opt.id}`} x1="0%" y1="0%" x2="100%" y2="100%">
                      <stop offset="0%" stopColor={opt.swatchTop} />
                      <stop offset="100%" stopColor={opt.swatchBottom} />
                    </linearGradient>
                  </defs>
                  <polygon
                    points="50,4 94,29 94,85 50,110 6,85 6,29"
                    fill={`url(#sw_${opt.id})`}
                    stroke="#000"
                    strokeWidth="6"
                    strokeLinejoin="round"
                  />
                  <polygon
                    points="50,20 80,72 20,72"
                    fill="none"
                    stroke="rgba(255,255,255,0.45)"
                    strokeWidth="3"
                  />
                </svg>
                <span style={{ lineHeight: 1.05, textAlign: 'center' }}>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
