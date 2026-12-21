import React, { useEffect, useState } from 'react';
import type { DiceNarrative, DieRender } from '../../types/ose';

interface DiceOverlayProps {
  narrative: DiceNarrative | null;
  onClose: () => void;
}

function PolyhedralDie({ die, totalCount }: { die: DieRender; totalCount: number }) {
  const faces = die.faces;
  const result = die.result;
  const sizeClass = totalCount > 6 ? 'dice-tiny' : totalCount > 3 ? 'dice-small' : '';
  const dieFill = die.tone === 'ally' ? '#14532d' : die.tone === 'enemy' ? '#7f1d1d' : '#222';
  const dieStroke = die.tone === 'ally' ? '#86efac' : die.tone === 'enemy' ? '#fca5a5' : '#fff';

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
    <svg className={`dice-vector ${sizeClass} dice-tumbling`} viewBox="0 0 100 100">
      {shape}
      <text
        className="dice-result-text"
        x="50"
        y={tY}
        fill="white"
        fontSize={fz}
        textAnchor="middle"
        fontFamily="var(--font-heading)"
        fontWeight="bold"
      >
        {result}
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

function renderBreakdownLines(breakdown: string): React.ReactNode {
  const lines = breakdown
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', textAlign: 'left', margin: '8px 0' }}>
      {lines.map((line, idx) => {
        const isFall = /†|cae abatido|abatido al suelo|derrotad[oa]/i.test(line);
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

export const DiceOverlay: React.FC<DiceOverlayProps> = ({ narrative, onClose }) => {
  const [showPanel, setShowPanel] = useState(false);

  useEffect(() => {
    if (!narrative) {
      setShowPanel(false);
      return;
    }
    setShowPanel(false);
    const t = window.setTimeout(() => setShowPanel(true), narrative.dice.length > 0 ? 750 : 120);
    return () => clearTimeout(t);
  }, [narrative?.id]);

  if (!narrative) return null;

  const hasFallInFinal = /†|cae abatido|abatido|derrota/i.test(narrative.finalResult || '');
  const hasHitInFinal = /impacto|da[nñ]o/i.test(narrative.finalResult || '');
  const isSuccess = narrative.statusType === 'success';
  const isFailure = narrative.statusType === 'failure' || hasFallInFinal || (hasHitInFinal && !isSuccess);

  const bigTotal = extractBigTotal(narrative);

  const accentColor = isFailure ? '#b91c1c' : isSuccess ? '#15803d' : '#111111';
  const accentBg = isFailure ? '#fef2f2' : isSuccess ? '#f0fdf4' : '#f3f4f6';
  const finalColor = hasFallInFinal ? '#ffffff' : accentColor;

  return (
    <div id="dice-result-overlay">
      <div id="dice-animation-container">
        {narrative.dice.map((d, idx) => (
          <PolyhedralDie key={`${narrative.id}-${idx}`} die={d} totalCount={narrative.dice.length} />
        ))}
      </div>

      {showPanel && (
        <div
          className="dice-result-panel"
          id="dice-result-panel"
          style={{ width: 'min(94vw, 520px)', maxWidth: '520px', padding: '14px 16px' }}
        >
          <h3
            style={{
              borderBottom: '2px solid black',
              marginBottom: '8px',
              paddingBottom: '4px',
              fontSize: '1.35rem',
            }}
            id="result-title"
          >
            {narrative.title}
          </h3>

          {narrative.versusRolls ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'minmax(0, 1fr) auto minmax(0, 1fr)',
                alignItems: 'stretch',
                gap: '10px',
                width: 'min(100%, 310px)',
                margin: '6px auto 8px',
              }}
            >
              {(
                [
                  {
                    label: narrative.versusRolls.leftLabel,
                    val: narrative.versusRolls.leftValue,
                    tone: narrative.versusRolls.leftTone || 'ally',
                  },
                  null,
                  {
                    label: narrative.versusRolls.rightLabel,
                    val: narrative.versusRolls.rightValue,
                    tone: narrative.versusRolls.rightTone || 'enemy',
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
                      color: '#555',
                    }}
                  >
                    VS
                  </div>
                ) : (
                  <div
                    key={idx}
                    style={{
                      minWidth: 0,
                      width: '100%',
                      padding: '8px 6px',
                      background: side.tone === 'ally' ? '#f0fdf4' : side.tone === 'enemy' ? '#fef2f2' : '#f3f4f6',
                      border: `2.5px solid ${side.tone === 'ally' ? '#15803d' : side.tone === 'enemy' ? '#b91c1c' : '#222'}`,
                      color: side.tone === 'ally' ? '#15803d' : side.tone === 'enemy' ? '#b91c1c' : '#111',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxSizing: 'border-box',
                    }}
                  >
                    <span
                      style={{
                        fontFamily: 'var(--font-heading)',
                        fontSize: '0.72rem',
                        fontWeight: 'bold',
                        letterSpacing: '0.05em',
                        textTransform: 'uppercase',
                        textAlign: 'center',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {side.label}
                    </span>
                    <span
                      style={{
                        fontFamily: 'var(--font-display)',
                        fontSize: '2.5rem',
                        lineHeight: 1,
                        marginTop: '3px',
                      }}
                    >
                      {side.val}
                    </span>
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

          <div id="result-breakdown" style={{ maxHeight: '44vh', overflowY: 'auto' }}>
            {renderBreakdownLines(narrative.breakdown)}
          </div>
          <div
            id="result-final"
            className="result-highlight"
            style={{
              color: finalColor,
              fontSize: hasFallInFinal || hasHitInFinal ? '1.42rem' : '1.32rem',
              fontWeight: 'bold',
              fontFamily: 'var(--font-heading)',
              letterSpacing: '0.04em',
              textTransform: 'uppercase',
              marginTop: '8px',
              padding: hasFallInFinal ? '9px 10px' : '7px 8px',
              background: hasFallInFinal ? '#7f1d1d' : accentBg,
              border: hasFallInFinal ? '2px solid #450a0a' : `2px solid ${accentColor}`,
            }}
          >
            {narrative.finalResult}
          </div>
          <button
            type="button"
            className="btn-action"
            style={{ justifyContent: 'center', marginTop: '12px', fontSize: '1.1rem', padding: '8px', width: '100%' }}
            onClick={onClose}
          >
            ACEPTAR
          </button>
        </div>
      )}
    </div>
  );
};
