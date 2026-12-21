import React, { useEffect, useState } from 'react';
import type { ParsedMapEntry } from '../../data/quickstartAdventure';

export interface DualMapDraft {
  id: string;
  title: string;
  dmUrl: string;
  playerUrl: string;
  calibration?: ParsedMapEntry['calibration'];
}

interface ModuleMapPairModalProps {
  open: boolean;
  moduleTitle: string;
  initialMaps: ParsedMapEntry[];
  availableImages?: { title: string; url: string }[];
  onClose: () => void;
  onConfirm: (maps: ParsedMapEntry[]) => void;
}

const readImageFileAsDataUrl = (file: File): Promise<string> =>
  new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('No se pudo leer la imagen.'));
    reader.readAsDataURL(file);
  });

export const ModuleMapPairModal: React.FC<ModuleMapPairModalProps> = ({
  open,
  moduleTitle,
  initialMaps,
  availableImages = [],
  onClose,
  onConfirm,
}) => {
  const [drafts, setDrafts] = useState<DualMapDraft[]>([]);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setErrorMsg(null);
    if (initialMaps.length > 0) {
      setDrafts(
        initialMaps.map((m, idx) => ({
          id: `map_${idx}_${Date.now()}`,
          title: m.title || `Mapa ${idx + 1}`,
          dmUrl: m.url || '',
          playerUrl: m.calibration?.playerUrl || '',
          calibration: m.calibration,
        }))
      );
    } else {
      setDrafts([
        {
          id: `map_0_${Date.now()}`,
          title: 'Mapa 1',
          dmUrl: '',
          playerUrl: '',
        },
      ]);
    }
  }, [open, initialMaps]);

  if (!open) return null;

  const updateDraft = (id: string, patch: Partial<DualMapDraft>) => {
    setDrafts((prev) => prev.map((d) => (d.id === id ? { ...d, ...patch } : d)));
  };

  const handleFilePick = async (id: string, slot: 'dmUrl' | 'playerUrl', file?: File) => {
    if (!file) return;
    try {
      const dataUrl = await readImageFileAsDataUrl(file);
      updateDraft(id, { [slot]: dataUrl });
      setErrorMsg(null);
    } catch {
      setErrorMsg('No se pudo cargar una de las imágenes seleccionadas.');
    }
  };

  const handleAddRow = () => {
    setDrafts((prev) => [
      ...prev,
      {
        id: `map_${prev.length}_${Date.now()}`,
        title: `Mapa ${prev.length + 1}`,
        dmUrl: '',
        playerUrl: '',
      },
    ]);
  };

  const handleRemoveRow = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
  };

  const handleSwap = (id: string) => {
    setDrafts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, dmUrl: d.playerUrl, playerUrl: d.dmUrl } : d))
    );
  };

  const handleConfirm = () => {
    const valid = drafts.filter((d) => d.dmUrl || d.playerUrl);
    if (valid.length === 0) {
      setErrorMsg('Añade al menos un mapa o cierra el asistente para continuar sin mapas.');
      return;
    }
    const incomplete = valid.find((d) => !d.dmUrl || !d.playerUrl);
    if (incomplete) {
      setErrorMsg(
        `En «${incomplete.title}» debes indicar ambas versiones: la del Árbitro (con marcas) y la de Jugadores (sin marcas).`
      );
      return;
    }
    const finalized: ParsedMapEntry[] = valid.map((d, idx) => ({
      title: d.title.trim() || `Mapa ${idx + 1}`,
      url: d.dmUrl,
      calibration: {
        ...(d.calibration || {}),
        playerUrl: d.playerUrl,
      },
    }));
    onConfirm(finalized);
  };

  return (
    <div
      className="modal-overlay"
      style={{ zIndex: 100060 }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="modal-content" style={{ maxWidth: '680px', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}>
        <div className="modal-header">
          <h3 style={{ color: 'white', margin: 0, fontSize: '0.98rem' }}>
            MAPAS DEL MÓDULO · ÁRBITRO Y JUGADORES
          </h3>
          <button type="button" className="btn-delete" onClick={onClose}>
            ✕
          </button>
        </div>

        <div className="modal-body" style={{ padding: '14px', gap: '12px', overflowY: 'auto', textAlign: 'left' }}>
          <div style={{ fontSize: '0.84rem', lineHeight: 1.35, background: 'var(--surface-panel)', border: '1px solid var(--border-color)', padding: '8px 10px' }}>
            <strong>{moduleTitle}</strong>: asigna las dos versiones de cada mapa. Tú podrás alternar entre ambas en el tablero con un interruptor, mientras que los jugadores verán <strong>únicamente</strong> la versión sin marcas.
          </div>

          {errorMsg && (
            <div style={{ background: '#fee2e2', color: '#7f1d1d', border: '1px solid #991b1b', padding: '7px 10px', fontSize: '0.8rem', fontWeight: 700 }}>
              {errorMsg}
            </div>
          )}

          {drafts.map((d, idx) => (
            <div
              key={d.id}
              className="border padding-6 bg-white flex-col gap-6"
              style={{ borderWidth: '1.5px', borderColor: '#111' }}
            >
              <div className="flex justify-between align-center gap-4 flex-wrap">
                <div className="flex align-center gap-4 flex-1" style={{ minWidth: '180px' }}>
                  <span className="bold" style={{ fontSize: '0.78rem', fontFamily: 'var(--font-heading)', whiteSpace: 'nowrap' }}>
                    MAPA {idx + 1}:
                  </span>
                  <input
                    type="text"
                    value={d.title}
                    onChange={(e) => updateDraft(d.id, { title: e.target.value })}
                    placeholder="Nombre del mapa"
                    style={{
                      flex: 1,
                      padding: '4px 6px',
                      border: '1px solid #111',
                      fontSize: '0.82rem',
                    }}
                  />
                </div>
                <div className="flex gap-4">
                  <button
                    type="button"
                    className="btn-action clickable btn-small"
                    style={{ fontSize: '0.72rem', padding: '4px 8px' }}
                    onClick={() => handleSwap(d.id)}
                    title="Intercambiar mapa con marcas y mapa sin marcas"
                  >
                    ⇄ Intercambiar
                  </button>
                  {drafts.length > 1 && (
                    <button
                      type="button"
                      className="btn-delete"
                      style={{ padding: '3px 7px', fontSize: '0.75rem' }}
                      onClick={() => handleRemoveRow(d.id)}
                      title="Quitar este mapa"
                    >
                      ✕
                    </button>
                  )}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                {/* DM MARKED VERSION */}
                <div style={{ border: '1.5px solid #991b1b', padding: '8px', background: '#fef2f2', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div className="bold" style={{ fontSize: '0.74rem', fontFamily: 'var(--font-heading)', color: '#7f1d1d' }}>
                    CON MARCAS (SOLO ÁRBITRO)
                  </div>
                  <div
                    style={{
                      height: '110px',
                      background: '#fff',
                      border: '1px dashed #991b1b',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {d.dmUrl ? (
                      <img src={d.dmUrl} alt={`${d.title} árbitro`} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    ) : (
                      <span style={{ fontSize: '0.72rem', color: '#7f1d1d', textAlign: 'center', padding: '6px' }}>Sin imagen seleccionada</span>
                    )}
                  </div>
                  <label className="btn-action clickable btn-small" style={{ justifyContent: 'center', fontSize: '0.74rem', cursor: 'pointer' }}>
                    {d.dmUrl ? 'Cambiar imagen con marcas' : 'Elegir imagen con marcas'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        void handleFilePick(d.id, 'dmUrl', e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {availableImages.length > 0 && (
                    <select
                      className="dm-select"
                      style={{ fontSize: '0.72rem', padding: '3px 4px', minHeight: '26px' }}
                      value={availableImages.some((im) => im.url === d.dmUrl) ? d.dmUrl : ''}
                      onChange={(e) => {
                        if (e.target.value) updateDraft(d.id, { dmUrl: e.target.value });
                      }}
                    >
                      <option value="">O elegir imagen del HTML...</option>
                      {availableImages.map((im, i) => (
                        <option key={i} value={im.url}>
                          {im.title || `Imagen ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                {/* PLAYER CLEAN VERSION */}
                <div style={{ border: '1.5px solid #164e29', padding: '8px', background: '#f0fdf4', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                  <div className="bold" style={{ fontSize: '0.74rem', fontFamily: 'var(--font-heading)', color: '#14532d' }}>
                    SIN MARCAS (JUGADORES)
                  </div>
                  <div
                    style={{
                      height: '110px',
                      background: '#fff',
                      border: '1px dashed #164e29',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      overflow: 'hidden',
                    }}
                  >
                    {d.playerUrl ? (
                      <img src={d.playerUrl} alt={`${d.title} jugadores`} style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                    ) : (
                      <span style={{ fontSize: '0.72rem', color: '#14532d', textAlign: 'center', padding: '6px' }}>Sin imagen seleccionada</span>
                    )}
                  </div>
                  <label className="btn-action clickable btn-small" style={{ justifyContent: 'center', fontSize: '0.74rem', cursor: 'pointer' }}>
                    {d.playerUrl ? 'Cambiar imagen sin marcas' : 'Elegir imagen sin marcas'}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={(e) => {
                        void handleFilePick(d.id, 'playerUrl', e.target.files?.[0]);
                        e.target.value = '';
                      }}
                    />
                  </label>
                  {availableImages.length > 0 && (
                    <select
                      className="dm-select"
                      style={{ fontSize: '0.72rem', padding: '3px 4px', minHeight: '26px' }}
                      value={availableImages.some((im) => im.url === d.playerUrl) ? d.playerUrl : ''}
                      onChange={(e) => {
                        if (e.target.value) updateDraft(d.id, { playerUrl: e.target.value });
                      }}
                    >
                      <option value="">O elegir imagen del HTML...</option>
                      {availableImages.map((im, i) => (
                        <option key={i} value={im.url}>
                          {im.title || `Imagen ${i + 1}`}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
              </div>
            </div>
          ))}

          <div className="flex gap-4 flex-wrap justify-between align-center pt-2">
            <button
              type="button"
              className="btn-action clickable"
              style={{ fontSize: '0.78rem', padding: '6px 10px' }}
              onClick={handleAddRow}
            >
              + Añadir otro mapa
            </button>
            <div className="flex gap-4">
              <button
                type="button"
                className="btn-action clickable"
                style={{ fontSize: '0.78rem', padding: '6px 12px', background: '#666', color: '#fff' }}
                onClick={onClose}
              >
                Omitir por ahora
              </button>
              <button
                type="button"
                className="btn-action clickable"
                style={{ fontSize: '0.8rem', padding: '6px 14px', background: '#111', color: '#fff' }}
                onClick={handleConfirm}
              >
                Guardar Mapas
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
