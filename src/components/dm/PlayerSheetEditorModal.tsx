import React, { useEffect, useMemo, useState } from 'react';
import {
  OSE,
  calculateCharacterAC,
  calculateCharacterEncumbrance,
  createDefaultCharacter,
  getClassMeta,
  getClassTitle,
  rollDiceFormula,
  stripAccents,
} from '../../data/oseRules';
import { getSpellsDb } from '../../data/spells2026';
import type {
  AbilityScores,
  Alignment,
  CharacterClassId,
  CharacterState,
  ConnectedPlayer,
  RaceId,
  RuleEdition,
  SpellEntry,
} from '../../types/ose';

interface PlayerSheetEditorModalProps {
  open: boolean;
  player: ConnectedPlayer;
  allPlayers?: ConnectedPlayer[];
  edition: RuleEdition;
  onSelectPlayer?: (peerId: string) => void;
  onClose: () => void;
  onApply: (peerId: string, nextChar: CharacterState, summaryLog: string) => void;
}

type EditorTab = 'sheet' | 'spells' | 'gear';
type SpellSchoolKey = 'mago' | 'clerigo' | 'druida' | 'ilusionista';

const SCHOOL_KEY_TO_ENTRY: Record<SpellSchoolKey, SpellEntry['school']> = {
  mago: 'arcane',
  clerigo: 'divine',
  druida: 'druid',
  ilusionista: 'illusionist',
};

const BASIC_CLASSES: CharacterClassId[] = [
  'guerrero',
  'clerigo',
  'mago',
  'ladron',
  'enano',
  'elfo',
  'mediano',
];

const EXTRA_2026_CLASSES: CharacterClassId[] = [
  'acrobata',
  'asesino',
  'barbaro',
  'bardo',
  'druida',
  'ilusionista',
  'caballero',
  'paladin',
  'explorador',
];

const RACES_2026: RaceId[] = [
  'humano',
  'enano',
  'elfo',
  'mediano',
  'gnomo',
  'semielfo',
  'semiorco',
  'drow',
  'duergar',
  'svirfneblin',
];

function buildBaseChar(player: ConnectedPlayer, fallbackEdition: RuleEdition): CharacterState {
  const ed: RuleEdition = player.edition || fallbackEdition;
  if (player.savedSnapshot) {
    return {
      ...player.savedSnapshot,
      edition: player.savedSnapshot.edition || ed,
      abilities: { ...player.savedSnapshot.abilities },
      coins: { ...player.savedSnapshot.coins },
      equipment: (player.savedSnapshot.equipment || []).map((e) => ({ ...e })),
      spells: (player.savedSnapshot.spells || []).map((s) => ({ ...s })),
      activeEffects: (player.savedSnapshot.activeEffects || []).map((a) => ({ ...a })),
      hpHistory: { ...(player.savedSnapshot.hpHistory || {}) },
    };
  }
  const base = createDefaultCharacter(ed);
  return {
    ...base,
    id: player.peerId,
    name: player.name,
    charClass: player.charClass,
    race: player.race || 'humano',
    edition: ed,
    level: player.level || 1,
    hp: player.hp,
    maxHp: Math.max(1, player.maxHp || 1),
    torchActive: Boolean(player.torchActive),
    torchTurns: typeof player.torchTurns === 'number' ? player.torchTurns : 6,
    lanternActive: Boolean(player.lanternActive),
    lanternTurns: typeof player.lanternTurns === 'number' ? player.lanternTurns : 0,
    equipment: (player.inventory || []).map((it, idx) => ({
      id: `eq_dm_${idx}_${Date.now()}`,
      name: it.n,
      weight: it.w,
      equipped: Boolean(it.equipped),
    })),
    spells: (player.spells || []).map((s) => ({ ...s })),
    activeEffects: (player.effects || []).map((e) => ({ ...e })),
    wizardCompleted: true,
  };
}

const isMagicLightEffect = (name: string) =>
  /(?:^|\b)luz(?:\s+continua)?(?:\b|$)/i.test(name) && !/oscuridad/i.test(name);

export const PlayerSheetEditorModal: React.FC<PlayerSheetEditorModalProps> = ({
  open,
  player,
  allPlayers = [],
  edition,
  onSelectPlayer,
  onClose,
  onApply,
}) => {
  const [tab, setTab] = useState<EditorTab>('sheet');
  const [draft, setDraft] = useState<CharacterState>(() => buildBaseChar(player, edition));

  // Spells catalog filter
  const [spellSchool, setSpellSchool] = useState<SpellSchoolKey>('mago');
  const [spellLvlFilter, setSpellLvlFilter] = useState<number>(0); // 0 = todos
  const [spellSearch, setSpellSearch] = useState<string>('');
  const [customSpellName, setCustomSpellName] = useState<string>('');
  const [customSpellLevel, setCustomSpellLevel] = useState<number>(1);
  const [use2026Spells, setUse2026Spells] = useState<boolean>(
    (player.edition || edition) === '2026'
  );

  // Quick gear add
  const [newItemName, setNewItemName] = useState<string>('');
  const [newItemWeight, setNewItemWeight] = useState<number>(10);

  // Sync draft when modal opens or player switches
  useEffect(() => {
    if (!open) return;
    const base = buildBaseChar(player, edition);
    setDraft(base);
    setUse2026Spells((base.edition || edition) === '2026');
    if (base.charClass === 'clerigo' || base.charClass === 'paladin') setSpellSchool('clerigo');
    else if (base.charClass === 'druida') setSpellSchool('druida');
    else if (base.charClass === 'ilusionista') setSpellSchool('ilusionista');
    else setSpellSchool('mago');
    setSpellSearch('');
    setSpellLvlFilter(0);
    setNewItemName('');
  }, [open, player.peerId, edition]);

  const effectiveEd: RuleEdition = draft.edition || edition;
  const availableClasses = useMemo(
    () => (effectiveEd === '2026' ? [...BASIC_CLASSES, ...EXTRA_2026_CLASSES] : BASIC_CLASSES),
    [effectiveEd]
  );

  const spellDb = useMemo(
    () => getSpellsDb(use2026Spells ? '2026' : 'basic'),
    [use2026Spells]
  );

  const filteredSpells = useMemo(() => {
    const bySchool = spellDb[spellSchool] || {};
    const q = stripAccents(spellSearch.trim());
    const out: { level: number; name: string; range: string; duration: string }[] = [];
    Object.keys(bySchool)
      .map(Number)
      .sort((a, b) => a - b)
      .forEach((lvl) => {
        if (spellLvlFilter !== 0 && lvl !== spellLvlFilter) return;
        (bySchool[lvl] || []).forEach((sp) => {
          if (!q || stripAccents(sp.n).includes(q)) {
            out.push({ level: lvl, name: sp.n, range: sp.a, duration: sp.d });
          }
        });
      });
    return out;
  }, [spellDb, spellSchool, spellLvlFilter, spellSearch]);

  if (!open) return null;

  const classMeta = getClassMeta(draft.charClass, effectiveEd);
  const maxLvl = Math.max(1, classMeta?.maxLevel || 14);
  const combatStats = OSE.gCombat(draft.charClass, draft.level, effectiveEd);
  const savesArr = OSE.gSave(draft.charClass, draft.level, effectiveEd, draft.race || 'humano', draft.abilities.con);
  const acInfo = calculateCharacterAC(draft);
  const encInfo = calculateCharacterEncumbrance(
    draft.coins,
    draft.equipment,
    draft.encumbranceMode,
    draft.selectedArmorName
  );

  const updateAbility = (key: keyof AbilityScores, val: number) => {
    const clamped = Math.max(1, Math.min(25, val || 1));
    setDraft((prev) => ({
      ...prev,
      abilities: { ...prev.abilities, [key]: clamped },
    }));
  };

  const setLevelDirect = (nextLevelRaw: number, rollHpGain = false) => {
    const nextLevel = Math.max(1, Math.min(14, Math.round(nextLevelRaw || 1)));
    setDraft((prev) => {
      let nextMaxHp = prev.maxHp;
      let nextHp = prev.hp;
      const nextHist = { ...(prev.hpHistory || {}) };
      if (rollHpGain && nextLevel > prev.level) {
        const hd = OSE.gHD(prev.charClass, effectiveEd);
        const conMod = OSE.gM(prev.abilities.con);
        let gained = 0;
        for (let lv = prev.level + 1; lv <= nextLevel; lv++) {
          const r = lv <= 9 ? Math.max(1, rollDiceFormula(`1d${hd}`).total + conMod) : prev.charClass === 'mago' || prev.charClass === 'ladron' ? 1 : 2;
          nextHist[lv] = r;
          gained += r;
        }
        nextMaxHp = Math.max(1, prev.maxHp + gained);
        nextHp = Math.min(nextMaxHp, prev.hp + gained);
      }
      return {
        ...prev,
        level: nextLevel,
        title: getClassTitle(prev.charClass, nextLevel, effectiveEd),
        maxHp: nextMaxHp,
        hp: nextHp,
        hpHistory: nextHist,
      };
    });
  };

  const addCatalogSpell = (name: string, level: number, schoolKey: SpellSchoolKey) => {
    const entry: SpellEntry = {
      id: `sp_dm_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      dbName: name,
      displayName: name.split('↔')[0].trim(),
      level,
      school: SCHOOL_KEY_TO_ENTRY[schoolKey],
      spent: false,
      isReversible: name.includes('↔'),
      useReversed: false,
    };
    setDraft((prev) => ({
      ...prev,
      spells: [...prev.spells, entry],
    }));
  };

  const toggleMagicLight = (label: 'Luz' | 'Luz continua') => {
    setDraft((prev) => {
      const exists = prev.activeEffects.some((e) => e.name.toLowerCase() === label.toLowerCase());
      if (exists) {
        return {
          ...prev,
          activeEffects: prev.activeEffects.filter((e) => e.name.toLowerCase() !== label.toLowerCase()),
        };
      }
      return {
        ...prev,
        activeEffects: [
          ...prev.activeEffects,
          {
            id: `ef_light_${Date.now()}`,
            name: label,
            ac: 0,
            atk: 0,
            dmg: 0,
            save: 0,
            type: 'buff',
            duration: label === 'Luz' ? Math.max(6, prev.level + 6) : null,
            unit: 'turns',
          },
        ],
      };
    });
  };

  const hasAnyActiveLight =
    (draft.torchActive && draft.torchTurns > 0) ||
    (draft.lanternActive && draft.lanternTurns > 0) ||
    draft.activeEffects.some((e) => isMagicLightEffect(e.name));

  const handleSave = () => {
    const finalChar: CharacterState = {
      ...draft,
      title: draft.title?.trim() || getClassTitle(draft.charClass, draft.level, effectiveEd),
      torchActive: Boolean(draft.torchActive && draft.torchTurns > 0),
      lanternActive: Boolean(draft.lanternActive && draft.lanternTurns > 0),
    };
    const lightParts: string[] = [];
    if (finalChar.torchActive) lightParts.push(`Antorcha ${finalChar.torchTurns}T`);
    if (finalChar.lanternActive) lightParts.push(`Linterna ${finalChar.lanternTurns}T`);
    if (finalChar.activeEffects.some((e) => isMagicLightEffect(e.name))) lightParts.push('Luz mágica');
    const summary = `[ÁRBITRO EDITÓ FICHA] ${finalChar.name}: ${finalChar.charClass.toUpperCase()} Nv ${finalChar.level}, ${finalChar.hp}/${finalChar.maxHp} PG, ${finalChar.spells.length} conjuro(s), ${finalChar.equipment.length} objeto(s)${lightParts.length ? ` · Luz: ${lightParts.join(', ')}` : ' · Sin luz'}.`;
    onApply(player.peerId, finalChar, summary);
  };

  return (
    <div
      className="modal-overlay"
      style={{ zIndex: 100065 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-content"
        style={{
          maxWidth: '580px',
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div className="modal-header" style={{ gap: '8px', alignItems: 'center' }}>
          <h3 style={{ color: 'white', margin: 0, flex: 1, fontSize: '0.96rem' }}>
            FICHA COMPLETA · {player.name.toUpperCase()}
          </h3>
          <button type="button" className="btn-delete" onClick={onClose}>
            ✕
          </button>
        </div>

        {/* Selector rápido de PJ si hay varios */}
        {allPlayers.length > 1 && onSelectPlayer && (
          <div
            style={{
              display: 'flex',
              gap: '4px',
              padding: '6px 10px',
              background: '#f3f4f6',
              borderBottom: '1px solid #111',
              overflowX: 'auto',
              flexShrink: 0,
            }}
          >
            {allPlayers.map((pl) => {
              const active = pl.peerId === player.peerId;
              return (
                <button
                  key={pl.peerId}
                  type="button"
                  className="btn-action clickable btn-small"
                  onClick={() => onSelectPlayer(pl.peerId)}
                  style={{
                    fontSize: '0.72rem',
                    padding: '3px 8px',
                    whiteSpace: 'nowrap',
                    background: active ? '#111' : '#fff',
                    color: active ? '#fff' : '#111',
                  }}
                >
                  {pl.name} (Nv.{pl.level})
                </button>
              );
            })}
          </div>
        )}

        {/* Pestañas */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            borderBottom: '2px solid #111',
            flexShrink: 0,
          }}
        >
          {(
            [
              { id: 'sheet', label: 'Ficha y Nivel' },
              { id: 'spells', label: `Conjuros (${draft.spells.length})` },
              { id: 'gear', label: `Equipo y Monedas` },
            ] as { id: EditorTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              className="clickable"
              onClick={() => setTab(t.id)}
              style={{
                padding: '8px 6px',
                border: 'none',
                borderRight: t.id !== 'gear' ? '1px solid #111' : 'none',
                background: tab === t.id ? 'var(--ose-green, #d8e9d2)' : '#fff',
                color: '#000',
                fontFamily: 'var(--font-heading)',
                fontSize: '0.82rem',
                fontWeight: tab === t.id ? 800 : 600,
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>

        {/* Contenido */}
        <div
          className="modal-body"
          style={{ padding: '12px', gap: '10px', overflowY: 'auto', textAlign: 'left', flex: 1 }}
        >
          {tab === 'sheet' && (
            <>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <label className="flex-col gap-2">
                  <span className="bold" style={{ fontSize: '0.72rem' }}>NOMBRE:</span>
                  <input
                    type="text"
                    className="dm-input"
                    value={draft.name}
                    onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  />
                </label>
                <label className="flex-col gap-2">
                  <span className="bold" style={{ fontSize: '0.72rem' }}>ALINEAMIENTO:</span>
                  <select
                    className="dm-select"
                    value={draft.alignment}
                    onChange={(e) => setDraft((p) => ({ ...p, alignment: e.target.value as Alignment }))}
                  >
                    <option value="Legal">Legal</option>
                    <option value="Neutral">Neutral</option>
                    <option value="Caótico">Caótico</option>
                  </select>
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: effectiveEd === '2026' ? '1fr 1fr' : '1fr', gap: '8px' }}>
                <label className="flex-col gap-2">
                  <span className="bold" style={{ fontSize: '0.72rem' }}>CLASE:</span>
                  <select
                    className="dm-select"
                    value={draft.charClass}
                    onChange={(e) => {
                      const nextClass = e.target.value as CharacterClassId;
                      setDraft((p) => ({
                        ...p,
                        charClass: nextClass,
                        title: getClassTitle(nextClass, p.level, effectiveEd),
                      }));
                    }}
                  >
                    {availableClasses.map((cl) => (
                      <option key={cl} value={cl}>
                        {cl.charAt(0).toUpperCase() + cl.slice(1)}
                      </option>
                    ))}
                  </select>
                </label>
                {effectiveEd === '2026' && (
                  <label className="flex-col gap-2">
                    <span className="bold" style={{ fontSize: '0.72rem' }}>RAZA:</span>
                    <select
                      className="dm-select"
                      value={draft.race || 'humano'}
                      onChange={(e) => setDraft((p) => ({ ...p, race: e.target.value as RaceId }))}
                    >
                      {RACES_2026.map((rc) => (
                        <option key={rc} value={rc}>
                          {rc.charAt(0).toUpperCase() + rc.slice(1)}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              {/* NIVEL Y PX */}
              <div className="border padding-6 bg-light flex-col gap-6">
                <div className="flex justify-between align-center flex-wrap gap-6">
                  <div className="flex align-center gap-4">
                    <span className="bold" style={{ fontSize: '0.8rem', fontFamily: 'var(--font-heading)' }}>
                      NIVEL (máx {maxLvl}):
                    </span>
                    <button
                      type="button"
                      className="btn-action clickable btn-small"
                      style={{ padding: '3px 9px' }}
                      onClick={() => setLevelDirect(draft.level - 1, false)}
                    >
                      −1
                    </button>
                    <input
                      type="number"
                      className="dm-input"
                      min={1}
                      max={14}
                      style={{ width: '58px', textAlign: 'center', fontWeight: 800, fontSize: '0.95rem' }}
                      value={draft.level}
                      onChange={(e) => setLevelDirect(parseInt(e.target.value, 10) || 1, false)}
                    />
                    <button
                      type="button"
                      className="btn-action clickable btn-small"
                      style={{ padding: '3px 9px' }}
                      onClick={() => setLevelDirect(draft.level + 1, false)}
                    >
                      +1
                    </button>
                  </div>
                  <button
                    type="button"
                    className="btn-action clickable btn-small"
                    style={{ background: '#164e29', color: '#fff', fontSize: '0.75rem', padding: '4px 10px' }}
                    onClick={() => setLevelDirect(draft.level + 1, true)}
                    title="Subir 1 nivel tirando automáticamente el dado de PG + CON"
                  >
                    +1 Nivel (tirar PG)
                  </button>
                </div>

                <div className="flex align-center gap-4 flex-wrap">
                  <span className="bold" style={{ fontSize: '0.75rem' }}>PX:</span>
                  <input
                    type="number"
                    className="dm-input"
                    style={{ width: '110px' }}
                    min={0}
                    value={draft.xp}
                    onChange={(e) => setDraft((p) => ({ ...p, xp: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                  />
                  {[500, 1000, 5000].map((amt) => (
                    <button
                      key={amt}
                      type="button"
                      className="btn-action clickable btn-small"
                      style={{ fontSize: '0.7rem', padding: '2px 7px' }}
                      onClick={() => setDraft((p) => ({ ...p, xp: p.xp + amt }))}
                    >
                      +{amt}
                    </button>
                  ))}
                </div>
              </div>

              {/* PG */}
              <div className="border padding-6 bg-white flex-col gap-6">
                <div className="flex align-center gap-6 flex-wrap">
                  <label className="flex align-center gap-4">
                    <span className="bold" style={{ fontSize: '0.76rem' }}>PG ACTUAL:</span>
                    <input
                      type="number"
                      className="dm-input"
                      style={{ width: '64px', textAlign: 'center' }}
                      value={draft.hp}
                      onChange={(e) => setDraft((p) => ({ ...p, hp: parseInt(e.target.value, 10) || 0 }))}
                    />
                  </label>
                  <label className="flex align-center gap-4">
                    <span className="bold" style={{ fontSize: '0.76rem' }}>PG MÁX:</span>
                    <input
                      type="number"
                      className="dm-input"
                      min={1}
                      style={{ width: '64px', textAlign: 'center' }}
                      value={draft.maxHp}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, maxHp: Math.max(1, parseInt(e.target.value, 10) || 1) }))
                      }
                    />
                  </label>
                  <button
                    type="button"
                    className="btn-action clickable btn-small"
                    style={{ background: '#1b5e20', color: '#fff', fontSize: '0.72rem', padding: '3px 8px' }}
                    onClick={() => setDraft((p) => ({ ...p, hp: p.maxHp }))}
                  >
                    Curar al Máx
                  </button>
                  <button
                    type="button"
                    className="btn-action clickable btn-small"
                    style={{ background: '#7f1d1d', color: '#fff', fontSize: '0.72rem', padding: '3px 8px' }}
                    onClick={() => setDraft((p) => ({ ...p, hp: 0 }))}
                  >
                    0 PG
                  </button>
                </div>
                <div className="flex gap-4">
                  {[-5, -1, 1, 5].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      className="hp-btn flex-1"
                      onClick={() =>
                        setDraft((p) => ({
                          ...p,
                          hp: Math.max(-10, Math.min(p.maxHp, p.hp + delta)),
                        }))
                      }
                    >
                      {delta > 0 ? `+${delta}` : delta} PG
                    </button>
                  ))}
                </div>
              </div>

              {/* FUENTES DE LUZ Y EFECTOS */}
              <div
                className="border padding-6 flex-col gap-6"
                style={{
                  background: hasAnyActiveLight ? '#fffbeb' : '#f8fafc',
                  borderColor: hasAnyActiveLight ? '#b45309' : '#64748b',
                }}
              >
                <div className="flex justify-between align-center flex-wrap gap-4">
                  <span className="bold" style={{ fontSize: '0.78rem', fontFamily: 'var(--font-heading)' }}>
                    FUENTES DE LUZ
                  </span>
                  <span
                    className="trait-badge"
                    style={{
                      margin: 0,
                      fontSize: '0.68rem',
                      background: hasAnyActiveLight ? '#b45309' : '#334155',
                      color: '#fff',
                    }}
                  >
                    {hasAnyActiveLight ? 'ILUMINANDO' : 'A OSCURAS'}
                  </span>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                  {/* Antorcha */}
                  <div className="border padding-4 bg-white flex-col gap-4">
                    <div className="flex justify-between align-center gap-4">
                      <span className="bold" style={{ fontSize: '0.74rem' }}>Antorcha</span>
                      <button
                        type="button"
                        className="btn-action clickable btn-small"
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.7rem',
                          background: draft.torchActive && draft.torchTurns > 0 ? '#e65100' : '#64748b',
                          color: '#fff',
                        }}
                        onClick={() =>
                          setDraft((p) => {
                            if (p.torchActive) return { ...p, torchActive: false };
                            const nextTurns = p.torchTurns > 0 ? p.torchTurns : 6;
                            return { ...p, torchActive: true, torchTurns: nextTurns };
                          })
                        }
                      >
                        {draft.torchActive && draft.torchTurns > 0 ? 'Encendida' : 'Apagada'}
                      </button>
                    </div>
                    <div className="flex align-center gap-4">
                      <input
                        type="number"
                        className="dm-input"
                        min={0}
                        max={6}
                        style={{ width: '54px', textAlign: 'center', padding: '2px 4px' }}
                        value={draft.torchTurns}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(6, parseInt(e.target.value, 10) || 0));
                          setDraft((p) => ({ ...p, torchTurns: v, torchActive: v > 0 ? p.torchActive : false }));
                        }}
                      />
                      <span style={{ fontSize: '0.7rem', color: '#475569' }}>/ 6 T</span>
                      <button
                        type="button"
                        className="btn-action clickable btn-small"
                        style={{ marginLeft: 'auto', padding: '2px 6px', fontSize: '0.68rem' }}
                        onClick={() => setDraft((p) => ({ ...p, torchTurns: 6 }))}
                        title="Recargar antorcha a 6 turnos"
                      >
                        6T
                      </button>
                    </div>
                  </div>

                  {/* Linterna */}
                  <div className="border padding-4 bg-white flex-col gap-4">
                    <div className="flex justify-between align-center gap-4">
                      <span className="bold" style={{ fontSize: '0.74rem' }}>Linterna</span>
                      <button
                        type="button"
                        className="btn-action clickable btn-small"
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.7rem',
                          background: draft.lanternActive && draft.lanternTurns > 0 ? '#b45309' : '#64748b',
                          color: '#fff',
                        }}
                        onClick={() =>
                          setDraft((p) => {
                            if (p.lanternActive) return { ...p, lanternActive: false };
                            const nextTurns = p.lanternTurns > 0 ? p.lanternTurns : 24;
                            return { ...p, lanternActive: true, lanternTurns: nextTurns };
                          })
                        }
                      >
                        {draft.lanternActive && draft.lanternTurns > 0 ? 'Encendida' : 'Apagada'}
                      </button>
                    </div>
                    <div className="flex align-center gap-4">
                      <input
                        type="number"
                        className="dm-input"
                        min={0}
                        max={24}
                        style={{ width: '54px', textAlign: 'center', padding: '2px 4px' }}
                        value={draft.lanternTurns}
                        onChange={(e) => {
                          const v = Math.max(0, Math.min(24, parseInt(e.target.value, 10) || 0));
                          setDraft((p) => ({ ...p, lanternTurns: v, lanternActive: v > 0 ? p.lanternActive : false }));
                        }}
                      />
                      <span style={{ fontSize: '0.7rem', color: '#475569' }}>/ 24 T</span>
                      <button
                        type="button"
                        className="btn-action clickable btn-small"
                        style={{ marginLeft: 'auto', padding: '2px 6px', fontSize: '0.68rem' }}
                        onClick={() => setDraft((p) => ({ ...p, lanternTurns: 24 }))}
                        title="Recargar aceite de linterna a 24 turnos"
                      >
                        24T
                      </button>
                    </div>
                  </div>
                </div>

                <div className="flex gap-4 flex-wrap align-center">
                  <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#334155' }}>Luz mágica:</span>
                  {(['Luz', 'Luz continua'] as const).map((lbl) => {
                    const active = draft.activeEffects.some((e) => e.name.toLowerCase() === lbl.toLowerCase());
                    return (
                      <button
                        key={lbl}
                        type="button"
                        className="btn-action clickable btn-small"
                        style={{
                          padding: '2px 8px',
                          fontSize: '0.7rem',
                          background: active ? '#15803d' : '#fff',
                          color: active ? '#fff' : '#0f172a',
                          border: active ? '1.5px solid #14532d' : '1.5px solid #64748b',
                        }}
                        onClick={() => toggleMagicLight(lbl)}
                      >
                        {active ? `✓ ${lbl}` : `+ ${lbl}`}
                      </button>
                    );
                  })}
                </div>

                {draft.activeEffects.length > 0 && (
                  <div className="flex gap-4 flex-wrap pt-2 border-top">
                    {draft.activeEffects.map((ef) => (
                      <span
                        key={ef.id}
                        className="trait-badge"
                        style={{
                          margin: 0,
                          fontSize: '0.68rem',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          background: ef.type === 'debuff' ? '#880000' : '#1b5e20',
                        }}
                      >
                        {ef.name}
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              activeEffects: p.activeEffects.filter((x) => x.id !== ef.id),
                            }))
                          }
                          style={{
                            background: 'transparent',
                            border: 'none',
                            color: '#fff',
                            cursor: 'pointer',
                            padding: 0,
                            fontSize: '0.72rem',
                            lineHeight: 1,
                          }}
                          title="Quitar efecto"
                        >
                          ✕
                        </button>
                      </span>
                    ))}
                  </div>
                )}
              </div>

              {/* ATRIBUTOS */}
              <div className="border padding-6 bg-white flex-col gap-4">
                <div className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)' }}>
                  ATRIBUTOS:
                </div>
                <div className="dm-sheet-abilities-grid">
                  {(['fue', 'int', 'sab', 'des', 'con', 'car'] as (keyof AbilityScores)[]).map((k) => {
                    const val = draft.abilities[k];
                    const mod = OSE.gM(val);
                    return (
                      <div
                        key={k}
                        className={`dm-sheet-ability-cell dm-sheet-ability-${k}`}
                      >
                        <span className="bold" style={{ fontSize: '0.74rem' }}>{k.toUpperCase()}</span>
                        <input
                          type="number"
                          min={1}
                          max={25}
                          className="dm-sheet-ability-input"
                          value={val}
                          onChange={(e) => updateAbility(k, parseInt(e.target.value, 10))}
                        />
                        <span style={{ fontSize: '0.7rem', color: mod >= 0 ? '#166534' : '#991b1b', fontWeight: 700, minWidth: '20px', textAlign: 'right' }}>
                          {mod >= 0 ? `+${mod}` : mod}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Resumen recalculado */}
              <div
                style={{
                  fontSize: '0.78rem',
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-color)',
                  padding: '6px 9px',
                  lineHeight: 1.4,
                }}
              >
                <strong>Título:</strong> {draft.title || getClassTitle(draft.charClass, draft.level, effectiveEd)} ·{' '}
                <strong>GAC0:</strong> {combatStats.g} (BA {combatStats.b >= 0 ? `+${combatStats.b}` : combatStats.b}) ·{' '}
                <strong>CA:</strong> {acInfo.acAsc} [{acInfo.acDesc}] ·{' '}
                <strong>Mov:</strong> {encInfo.encounterFt}’
                <br />
                <strong>Salvaciones (M/V/P/A/H):</strong> {savesArr.join(' / ')}
              </div>
            </>
          )}

          {tab === 'spells' && (
            <>
              {/* Lista de conjuros actuales */}
              <div className="border padding-6 bg-white flex-col gap-4">
                <div className="flex justify-between align-center flex-wrap gap-4">
                  <span className="bold" style={{ fontSize: '0.78rem', fontFamily: 'var(--font-heading)' }}>
                    CONJUROS DEL PERSONAJE ({draft.spells.length})
                  </span>
                  {draft.spells.some((s) => s.spent) && (
                    <button
                      type="button"
                      className="btn-action clickable btn-small"
                      style={{ fontSize: '0.72rem', padding: '2px 8px', background: '#164e29', color: '#fff' }}
                      onClick={() =>
                        setDraft((p) => ({ ...p, spells: p.spells.map((s) => ({ ...s, spent: false })) }))
                      }
                    >
                      Recuperar todos
                    </button>
                  )}
                </div>
                {draft.spells.length === 0 ? (
                  <div className="italic text-muted" style={{ fontSize: '0.78rem' }}>
                    Sin conjuros asignados todavía. Usa el buscador inferior para añadir cualquiera.
                  </div>
                ) : (
                  <div className="flex-col gap-3" style={{ maxHeight: '150px', overflowY: 'auto' }}>
                    {draft.spells.map((sp) => (
                      <div
                        key={sp.id}
                        className="flex justify-between align-center gap-4 border-bottom pb-2"
                        style={{ fontSize: '0.8rem' }}
                      >
                        <div style={{ opacity: sp.spent ? 0.55 : 1 }}>
                          <strong>{sp.displayName}</strong>{' '}
                          <span style={{ fontSize: '0.7rem', color: '#555' }}>
                            (Nv.{sp.level} · {sp.school === 'arcane' ? 'Mago' : sp.school === 'divine' ? 'Clérigo' : sp.school === 'druid' ? 'Druida' : 'Ilus.'})
                          </span>
                        </div>
                        <div className="flex gap-3 align-center">
                          <button
                            type="button"
                            className="btn-action clickable btn-small"
                            style={{
                              fontSize: '0.68rem',
                              padding: '2px 6px',
                              background: sp.spent ? '#666' : '#164e29',
                              color: '#fff',
                            }}
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                spells: p.spells.map((x) => (x.id === sp.id ? { ...x, spent: !x.spent } : x)),
                              }))
                            }
                          >
                            {sp.spent ? 'Gastado' : 'Listo'}
                          </button>
                          <button
                            type="button"
                            className="btn-delete"
                            style={{ padding: '2px 6px', fontSize: '0.72rem' }}
                            onClick={() =>
                              setDraft((p) => ({ ...p, spells: p.spells.filter((x) => x.id !== sp.id) }))
                            }
                            title="Quitar conjuro"
                          >
                            ✕
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Catálogo para añadir */}
              <div className="border padding-6 bg-light flex-col gap-6">
                <div className="flex justify-between align-center flex-wrap gap-4">
                  <span className="bold" style={{ fontSize: '0.78rem', fontFamily: 'var(--font-heading)' }}>
                    AÑADIR CONJURO DEL GRIMORIO
                  </span>
                  <label className="flex align-center gap-4 clickable" style={{ fontSize: '0.72rem' }}>
                    <input
                      type="checkbox"
                      checked={use2026Spells}
                      onChange={(e) => setUse2026Spells(e.target.checked)}
                    />
                    <span>Incluir lista 2026 (Druida/Ilus.)</span>
                  </label>
                </div>

                <div className="flex gap-4 flex-wrap">
                  <select
                    className="dm-select"
                    style={{ width: '130px', minHeight: '30px', fontSize: '0.78rem' }}
                    value={spellSchool}
                    onChange={(e) => setSpellSchool(e.target.value as SpellSchoolKey)}
                  >
                    <option value="mago">Mago / Elfo</option>
                    <option value="clerigo">Clérigo</option>
                    {use2026Spells && <option value="druida">Druida</option>}
                    {use2026Spells && <option value="ilusionista">Ilusionista</option>}
                  </select>
                  <select
                    className="dm-select"
                    style={{ width: '92px', minHeight: '30px', fontSize: '0.78rem' }}
                    value={spellLvlFilter}
                    onChange={(e) => setSpellLvlFilter(parseInt(e.target.value, 10) || 0)}
                  >
                    <option value={0}>Todos nv.</option>
                    {[1, 2, 3, 4, 5, 6].map((lv) => (
                      <option key={lv} value={lv}>Nivel {lv}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    className="dm-input flex-1"
                    style={{ minWidth: '120px' }}
                    placeholder="Buscar conjuro..."
                    value={spellSearch}
                    onChange={(e) => setSpellSearch(e.target.value)}
                  />
                </div>

                <div
                  className="flex-col gap-2"
                  style={{ maxHeight: '190px', overflowY: 'auto', border: '1px solid #bbb', background: '#fff', padding: '4px' }}
                >
                  {filteredSpells.length === 0 ? (
                    <div className="italic text-muted text-center" style={{ padding: '12px', fontSize: '0.78rem' }}>
                      Sin resultados en esta escuela/nivel.
                    </div>
                  ) : (
                    filteredSpells.map((sp, idx) => (
                      <div
                        key={`${sp.level}_${sp.name}_${idx}`}
                        className="flex justify-between align-center gap-4 border-bottom pb-2 pt-1 px-1"
                        style={{ fontSize: '0.78rem' }}
                      >
                        <div>
                          <span className="bold" style={{ color: '#444', marginRight: '4px' }}>[N{sp.level}]</span>
                          <strong>{sp.name}</strong>
                        </div>
                        <button
                          type="button"
                          className="btn-action clickable btn-small"
                          style={{ fontSize: '0.7rem', padding: '2px 8px', whiteSpace: 'nowrap' }}
                          onClick={() => addCatalogSpell(sp.name, sp.level, spellSchool)}
                        >
                          + Añadir
                        </button>
                      </div>
                    ))
                  )}
                </div>

                {/* Conjuro personalizado */}
                <div className="flex gap-4 align-center pt-2 border-top flex-wrap">
                  <input
                    type="text"
                    className="dm-input flex-1"
                    placeholder="Conjuro personalizado..."
                    value={customSpellName}
                    onChange={(e) => setCustomSpellName(e.target.value)}
                  />
                  <select
                    className="dm-select"
                    style={{ width: '72px', minHeight: '28px', fontSize: '0.76rem' }}
                    value={customSpellLevel}
                    onChange={(e) => setCustomSpellLevel(parseInt(e.target.value, 10) || 1)}
                  >
                    {[1, 2, 3, 4, 5, 6].map((lv) => (
                      <option key={lv} value={lv}>Nv.{lv}</option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn-action clickable btn-small"
                    onClick={() => {
                      if (!customSpellName.trim()) return;
                      addCatalogSpell(customSpellName.trim(), customSpellLevel, spellSchool);
                      setCustomSpellName('');
                    }}
                  >
                    + Crear
                  </button>
                </div>
              </div>
            </>
          )}

          {tab === 'gear' && (
            <>
              <div className="border padding-6 bg-white flex-col gap-4">
                <div className="bold" style={{ fontSize: '0.76rem', fontFamily: 'var(--font-heading)' }}>
                  MONEDAS:
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: '6px' }}>
                  {(['mp', 'mo', 'me', 'ml', 'mc'] as (keyof CharacterState['coins'])[]).map((ck) => (
                    <label key={ck} className="flex-col gap-2" style={{ textAlign: 'center' }}>
                      <span className="bold" style={{ fontSize: '0.72rem' }}>{ck.toUpperCase()}</span>
                      <input
                        type="number"
                        className="dm-input"
                        min={0}
                        style={{ textAlign: 'center', padding: '3px' }}
                        value={draft.coins[ck] || 0}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            coins: { ...p.coins, [ck]: Math.max(0, parseInt(e.target.value, 10) || 0) },
                          }))
                        }
                      />
                    </label>
                  ))}
                </div>
              </div>

              <div className="border padding-6 bg-light flex-col gap-4">
                <div className="bold" style={{ fontSize: '0.76rem', fontFamily: 'var(--font-heading)' }}>
                  EQUIPO ({draft.equipment.length}) · Carga {encInfo.totalWeightMo} mo
                </div>
                <div className="flex gap-4">
                  <input
                    type="text"
                    className="dm-input flex-1"
                    placeholder="Nombre del objeto..."
                    value={newItemName}
                    onChange={(e) => setNewItemName(e.target.value)}
                  />
                  <input
                    type="number"
                    className="dm-input"
                    style={{ width: '64px' }}
                    value={newItemWeight}
                    onChange={(e) => setNewItemWeight(parseInt(e.target.value, 10) || 0)}
                    title="Peso en mo"
                  />
                  <button
                    type="button"
                    className="btn-action clickable btn-small"
                    onClick={() => {
                      if (!newItemName.trim()) return;
                      setDraft((p) => ({
                        ...p,
                        equipment: [
                          ...p.equipment,
                          {
                            id: `eq_dm_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                            name: newItemName.trim(),
                            weight: newItemWeight,
                            equipped: true,
                          },
                        ],
                      }));
                      setNewItemName('');
                    }}
                  >
                    + Añadir
                  </button>
                </div>
                <div className="flex-col gap-2" style={{ maxHeight: '160px', overflowY: 'auto' }}>
                  {draft.equipment.map((eq) => (
                    <div key={eq.id} className="flex justify-between align-center border-bottom pb-1" style={{ fontSize: '0.78rem' }}>
                      <span>
                        {eq.name} ({eq.weight} mo)
                      </span>
                      <button
                        type="button"
                        className="btn-delete"
                        style={{ padding: '2px 6px', fontSize: '0.72rem' }}
                        onClick={() =>
                          setDraft((p) => ({ ...p, equipment: p.equipment.filter((x) => x.id !== eq.id) }))
                        }
                      >
                        ✕
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <label className="flex-col gap-2">
                <span className="bold" style={{ fontSize: '0.74rem' }}>IDIOMAS:</span>
                <input
                  type="text"
                  className="dm-input"
                  value={draft.languages || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, languages: e.target.value }))}
                />
              </label>

              <label className="flex-col gap-2">
                <span className="bold" style={{ fontSize: '0.74rem' }}>NOTAS / RASGOS:</span>
                <textarea
                  className="dm-input"
                  rows={3}
                  style={{ resize: 'vertical' }}
                  value={draft.notes || ''}
                  onChange={(e) => setDraft((p) => ({ ...p, notes: e.target.value }))}
                />
              </label>
            </>
          )}
        </div>

        <div
          style={{
            display: 'flex',
            gap: '8px',
            justifyContent: 'flex-end',
            padding: '10px 12px',
            borderTop: '2px solid #111',
            background: '#fff',
            flexShrink: 0,
          }}
        >
          <button
            type="button"
            className="btn-action clickable"
            style={{ background: '#666', color: '#fff', padding: '7px 14px' }}
            onClick={onClose}
          >
            Cancelar
          </button>
          <button
            type="button"
            className="btn-action clickable"
            style={{ background: '#111', color: '#fff', padding: '7px 18px', fontWeight: 800 }}
            onClick={handleSave}
          >
            Guardar Cambios en Ficha
          </button>
        </div>
      </div>
    </div>
  );
};
