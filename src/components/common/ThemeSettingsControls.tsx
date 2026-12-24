import React from 'react';
import {
  D20_COLOR_OPTIONS,
  ENCOUNTER_BAND_COLOR_OPTIONS,
  SHEET_THEME_OPTIONS,
  TARGET_INDICATOR_OPTIONS,
  useThemePrefs,
} from '../../utils/themePrefs';

interface ThemeSettingsControlsProps {
  showDmOptions?: boolean;
}

export const ThemeSettingsControls: React.FC<ThemeSettingsControlsProps> = ({
  showDmOptions = false,
}) => {
  const {
    sheetTheme,
    d20Color,
    targetIndicator,
    encounterBandColor,
    setSheetTheme,
    setD20Color,
    setTargetIndicator,
    setEncounterBandColor,
  } = useThemePrefs();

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

      <div>
        <div
          className="bold"
          style={{
            fontSize: '0.78rem',
            fontFamily: 'var(--font-heading)',
            marginBottom: '6px',
          }}
        >
          INDICADOR DE OBJETIVO EN MAPA:
        </div>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
            gap: '6px',
          }}
        >
          {TARGET_INDICATOR_OPTIONS.map((opt) => {
            const active = targetIndicator === opt.id;
            return (
              <button
                key={opt.id}
                type="button"
                className="clickable"
                aria-pressed={active}
                onClick={() => setTargetIndicator(opt.id)}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '6px 8px',
                  background: '#ffffff',
                  color: '#111111',
                  border: active ? '2.5px solid #000' : '1.5px solid #999',
                  boxShadow: active ? '0 0 0 1px #000' : 'none',
                  cursor: 'pointer',
                  fontFamily: 'var(--font-heading)',
                  fontSize: '0.76rem',
                  fontWeight: active ? 800 : 600,
                }}
              >
                {opt.id === 'arrows' ? (
                  <svg width="28" height="16" viewBox="0 0 28 16" aria-hidden="true">
                    <circle cx="5" cy="8" r="3.5" fill="none" stroke="#2563eb" strokeWidth="2" />
                    <line x1="9" y1="8" x2="21" y2="8" stroke="#2563eb" strokeWidth="2.5" strokeLinecap="round" />
                    <polygon points="20,4 27,8 20,12" fill="#2563eb" />
                  </svg>
                ) : (
                  <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true">
                    <circle cx="11" cy="11" r="9" fill="none" stroke="#ea580c" strokeWidth="2" />
                    <circle cx="11" cy="11" r="5.5" fill="none" stroke="#2563eb" strokeWidth="2" />
                    <circle cx="11" cy="11" r="2.2" fill="#111" />
                  </svg>
                )}
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {showDmOptions && (
        <div>
          <div
            className="bold"
            style={{
              fontSize: '0.78rem',
              fontFamily: 'var(--font-heading)',
              marginBottom: '6px',
            }}
          >
            COLOR DE LA FRANJA DE ENCUENTRO OSE:
          </div>
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(5, minmax(0, 1fr))',
              gap: '5px',
            }}
          >
            {ENCOUNTER_BAND_COLOR_OPTIONS.map((opt) => {
              const active = encounterBandColor === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  className="clickable"
                  aria-pressed={active}
                  onClick={() => setEncounterBandColor(opt.id)}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '6px 2px',
                    background: '#ffffff',
                    color: '#111111',
                    border: active ? `2.5px solid ${opt.swatch}` : '1.5px solid #999',
                    boxShadow: active ? `0 0 0 1px ${opt.swatch}` : 'none',
                    cursor: 'pointer',
                    fontFamily: 'var(--font-heading)',
                    fontSize: '0.7rem',
                    fontWeight: active ? 800 : 600,
                  }}
                >
                  <span
                    aria-hidden="true"
                    style={{
                      width: '26px',
                      height: '16px',
                      borderRadius: '999px',
                      background: opt.bandFill,
                      border: `2px dashed ${opt.swatch}`,
                      display: 'block',
                    }}
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};
