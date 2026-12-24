import React from 'react';

// =========================================================================
// 1. CANDADO FACETADO ESTILO D20 ("BLOQUEAR TOKENS DE JUGADORES")
// =========================================================================
interface PadlockButtonProps {
  locked: boolean;
  onToggle: () => void;
  title?: string;
}

export const PadlockButton: React.FC<PadlockButtonProps> = ({
  locked,
  onToggle,
  title,
}) => {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={locked}
      className={`zen-map-btn zen-padlock-btn ${locked ? 'is-locked' : 'is-unlocked'}`}
      onClick={onToggle}
      title={
        title ||
        (locked
          ? 'Tokens de jugadores bloqueados contra arrastres accidentales. Pulsa para liberar.'
          : 'Tokens de jugadores libres para moverse. Pulsa para bloquear.')
      }
    >
      <span className="zen-facet-overlay" aria-hidden="true" />
      <span className="zen-btn-inner zen-padlock-inner">
        <span className="zen-btn-icon-wrap" aria-hidden="true">
          {locked ? (
            <svg
              viewBox="0 0 20 20"
              width="16"
              height="16"
              fill="none"
              className="zen-icon zen-lock-svg is-locked"
              aria-hidden="true"
            >
              {/* Arco cerrado */}
              <path
                d="M6.25 8.5V5.75C6.25 3.68 7.93 2 10 2C12.07 2 13.75 3.68 13.75 5.75V8.5"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              {/* Cuerpo del candado */}
              <rect
                x="3.75"
                y="8.5"
                width="12.5"
                height="9.25"
                rx="2.2"
                fill="currentColor"
                fillOpacity="0.22"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              {/* Cerradura */}
              <circle cx="10" cy="12.5" r="1.15" fill="currentColor" />
              <path d="M10 13.4V15.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 20 20"
              width="16"
              height="16"
              fill="none"
              className="zen-icon zen-lock-svg is-open"
              aria-hidden="true"
            >
              {/* Arco abierto */}
              <path
                d="M6.25 8.5V5.15C6.25 3.13 7.93 1.5 10 1.5C11.72 1.5 13.17 2.62 13.61 4.15"
                stroke="currentColor"
                strokeWidth="1.9"
                strokeLinecap="round"
              />
              {/* Cuerpo del candado */}
              <rect
                x="3.75"
                y="8.5"
                width="12.5"
                height="9.25"
                rx="2.2"
                fill="currentColor"
                fillOpacity="0.12"
                stroke="currentColor"
                strokeWidth="1.6"
              />
              {/* Cerradura */}
              <circle cx="10" cy="12.5" r="1.15" fill="currentColor" />
              <path d="M10 13.4V15.4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          )}
        </span>

        <span className="zen-btn-text-wrap">
          <span className="zen-label-full">Bloquear jugadores</span>
          <span className="zen-label-mid">Bloquear PJ</span>
          <span className="zen-label-short">Bloq. PJ</span>
        </span>

        <span className={`zen-status-pill ${locked ? 'is-locked' : 'is-unlocked'}`}>
          <span className="zen-pill-full">{locked ? 'BLOQ.' : 'LIBRE'}</span>
          <span className="zen-pill-short">{locked ? 'ON' : 'OFF'}</span>
        </span>
      </span>
    </button>
  );
};

// =========================================================================
// 2. ESCUDO FACETADO ESTILO D20 ("COBERTURA")
// =========================================================================
interface ShieldButtonProps {
  onClick: () => void;
  title?: string;
}

export const ShieldButton: React.FC<ShieldButtonProps> = ({
  onClick,
  title,
}) => {
  return (
    <button
      type="button"
      className="zen-map-btn zen-shield-btn"
      onClick={onClick}
      title={title || 'Asignar niveles de cobertura a los combatientes'}
    >
      <span className="zen-facet-overlay" aria-hidden="true" />
      <span className="zen-btn-inner zen-shield-inner">
        <span className="zen-btn-icon-wrap" aria-hidden="true">
          <svg
            viewBox="0 0 20 20"
            width="16"
            height="16"
            fill="none"
            className="zen-icon zen-shield-svg"
            aria-hidden="true"
          >
            <path
              d="M10 2.1L16.75 4.25V9.3C16.75 13.45 13.95 16.45 10 17.95C6.05 16.45 3.25 13.45 3.25 9.3V4.25L10 2.1Z"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="1.6"
              strokeLinejoin="round"
            />
            <path
              d="M10 3.7V16.2"
              stroke="currentColor"
              strokeWidth="1.1"
              strokeLinecap="round"
              opacity="0.55"
            />
            <path
              d="M5.1 7.6H14.9"
              stroke="currentColor"
              strokeWidth="1.1"
              strokeLinecap="round"
              opacity="0.4"
            />
          </svg>
        </span>
        <span className="zen-btn-text-wrap">
          <span className="zen-btn-label">Cobertura</span>
        </span>
      </span>
    </button>
  );
};

// =========================================================================
// 3. MAPA FACETADO ESTILO D20 ("EDITAR MAPA")
// =========================================================================
interface ParchmentMapButtonProps {
  isOpen: boolean;
  onClick: () => void;
  title?: string;
}

export const ParchmentMapButton: React.FC<ParchmentMapButtonProps> = ({
  isOpen,
  onClick,
  title,
}) => {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      className={`zen-map-btn zen-parchment-btn ${isOpen ? 'is-open' : ''}`}
      onClick={onClick}
      title={title || 'Calibrar cuadrícula, dibujar niebla de guerra o editar paredes del mapa'}
    >
      <span className="zen-facet-overlay" aria-hidden="true" />
      <span className="zen-btn-inner zen-parchment-inner">
        <span className="zen-btn-icon-wrap" aria-hidden="true">
          <svg
            viewBox="0 0 20 20"
            width="16"
            height="16"
            fill="none"
            className="zen-icon zen-map-svg"
            aria-hidden="true"
          >
            <path
              d="M2.5 4.8L7.3 2.9L12.7 4.8L17.5 2.9V15.2L12.7 17.1L7.3 15.2L2.5 17.1V4.8Z"
              fill="currentColor"
              fillOpacity="0.18"
              stroke="currentColor"
              strokeWidth="1.55"
              strokeLinejoin="round"
            />
            <path d="M7.3 2.9V15.2" stroke="currentColor" strokeWidth="1.05" opacity="0.55" />
            <path d="M12.7 4.8V17.1" stroke="currentColor" strokeWidth="1.05" opacity="0.55" />
            <circle cx="10" cy="10" r="1.2" fill="currentColor" opacity="0.85" />
          </svg>
        </span>
        <span className="zen-btn-text-wrap">
          <span className="zen-btn-label zen-label-full">Editar mapa</span>
          <span className="zen-btn-label zen-label-short">Mapa</span>
        </span>
        <svg
          viewBox="0 0 12 12"
          width="11"
          height="11"
          fill="none"
          className={`zen-chevron-svg ${isOpen ? 'is-open' : ''}`}
          aria-hidden="true"
        >
          <path
            d="M2.5 4.5L6 8L9.5 4.5"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      </span>
    </button>
  );
};
