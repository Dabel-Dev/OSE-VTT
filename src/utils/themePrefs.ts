import { useEffect, useState } from 'react';

export type SheetThemeColor = 'green' | 'red' | 'blue' | 'yellow';
export type D20IconColor = 'auto' | 'green' | 'red' | 'blue' | 'yellow';
export type TargetIndicatorStyle = 'arrows' | 'rings';
export type EncounterBandColor = 'red' | 'amber' | 'blue' | 'green' | 'purple';

export const SHEET_THEME_KEY = 'ose_sheet_theme';
export const D20_COLOR_KEY = 'ose_d20_color';
export const TARGET_INDICATOR_KEY = 'ose_target_indicator';
export const ENCOUNTER_BAND_COLOR_KEY = 'ose_encounter_band_color';
const THEME_EVENT = 'ose-theme-prefs-change';

export interface SheetThemeOption {
  id: SheetThemeColor;
  label: string;
  base: string;      // matches #d8e9d2 (L=87%, S=31%)
  deep: string;      // matches #b9d4b0 (L=76%, S=30%)
  tint: string;      // matches #edf5ea (L=94%, S=36%)
  canvas: string;    // matches #f2f4f1 (L=95%, S=11%)
  accent: string;    // matches #164e29 (L=20%, S=56%)
}

export const SHEET_THEME_OPTIONS: SheetThemeOption[] = [
  {
    id: 'green',
    label: 'Verde',
    base: '#d8e9d2',
    deep: '#b9d4b0',
    tint: '#edf5ea',
    canvas: '#f2f4f1',
    accent: '#164e29',
  },
  {
    id: 'red',
    label: 'Rojo',
    base: '#e9d2d2',
    deep: '#d4b0b0',
    tint: '#f5eaea',
    canvas: '#f4f1f1',
    accent: '#4e1616',
  },
  {
    id: 'blue',
    label: 'Azul',
    base: '#d2dce9',
    deep: '#b0c2d4',
    tint: '#eaf0f5',
    canvas: '#f1f2f4',
    accent: '#162e4e',
  },
  {
    id: 'yellow',
    label: 'Amarillo',
    base: '#e9e4d2',
    deep: '#d4cbb0',
    tint: '#f5f2ea',
    canvas: '#f4f3f1',
    accent: '#4e4216',
  },
];

export interface D20ColorOption {
  id: D20IconColor;
  label: string;
  swatchTop: string;
  swatchBottom: string;
}

export const D20_COLOR_OPTIONS: D20ColorOption[] = [
  { id: 'auto', label: 'Por fase', swatchTop: '#2d8a35', swatchBottom: '#a61717' },
  { id: 'green', label: 'Verde', swatchTop: '#2d8a35', swatchBottom: '#0c3610' },
  { id: 'red', label: 'Rojo', swatchTop: '#d63030', swatchBottom: '#650909' },
  { id: 'blue', label: 'Azul', swatchTop: '#1f6bd6', swatchBottom: '#092a5c' },
  { id: 'yellow', label: 'Amarillo', swatchTop: '#c4930c', swatchBottom: '#543c00' },
];

export const TARGET_INDICATOR_OPTIONS: { id: TargetIndicatorStyle; label: string }[] = [
  { id: 'arrows', label: 'Flechas' },
  { id: 'rings', label: 'Círculos' },
];

export interface EncounterBandColorOption {
  id: EncounterBandColor;
  label: string;
  swatch: string;
  bandFill: string;
  outerStroke: string;
  innerStroke: string;
  targetFill: string;
  targetStroke: string;
  badgeBorder: string;
  badgeText: string;
  btnBg: string;
}

export const ENCOUNTER_BAND_COLOR_OPTIONS: EncounterBandColorOption[] = [
  {
    id: 'red',
    label: 'Rojo',
    swatch: '#dc2626',
    bandFill: 'rgba(220, 38, 38, 0.22)',
    outerStroke: 'rgba(185, 28, 28, 0.92)',
    innerStroke: 'rgba(220, 38, 38, 0.78)',
    targetFill: 'rgba(239, 68, 68, 0.34)',
    targetStroke: '#dc2626',
    badgeBorder: '#ef4444',
    badgeText: '#fee2e2',
    btnBg: '#b91c1c',
  },
  {
    id: 'amber',
    label: 'Ámbar',
    swatch: '#d97706',
    bandFill: 'rgba(245, 158, 11, 0.22)',
    outerStroke: 'rgba(180, 83, 9, 0.92)',
    innerStroke: 'rgba(217, 119, 6, 0.78)',
    targetFill: 'rgba(245, 158, 11, 0.34)',
    targetStroke: '#d97706',
    badgeBorder: '#f59e0b',
    badgeText: '#fef3c7',
    btnBg: '#b45309',
  },
  {
    id: 'blue',
    label: 'Azul',
    swatch: '#2563eb',
    bandFill: 'rgba(37, 99, 235, 0.20)',
    outerStroke: 'rgba(29, 78, 216, 0.92)',
    innerStroke: 'rgba(59, 130, 246, 0.78)',
    targetFill: 'rgba(59, 130, 246, 0.32)',
    targetStroke: '#2563eb',
    badgeBorder: '#60a5fa',
    badgeText: '#dbeafe',
    btnBg: '#1d4ed8',
  },
  {
    id: 'green',
    label: 'Verde',
    swatch: '#16a34a',
    bandFill: 'rgba(22, 163, 74, 0.20)',
    outerStroke: 'rgba(21, 128, 61, 0.92)',
    innerStroke: 'rgba(34, 197, 94, 0.78)',
    targetFill: 'rgba(34, 197, 94, 0.32)',
    targetStroke: '#16a34a',
    badgeBorder: '#4ade80',
    badgeText: '#dcfce7',
    btnBg: '#15803d',
  },
  {
    id: 'purple',
    label: 'Morado',
    swatch: '#9333ea',
    bandFill: 'rgba(147, 51, 234, 0.22)',
    outerStroke: 'rgba(126, 34, 206, 0.92)',
    innerStroke: 'rgba(168, 85, 247, 0.78)',
    targetFill: 'rgba(168, 85, 247, 0.34)',
    targetStroke: '#9333ea',
    badgeBorder: '#c084fc',
    badgeText: '#f3e8ff',
    btnBg: '#7e22ce',
  },
];

export function getEncounterBandPalette(color: EncounterBandColor): EncounterBandColorOption {
  return ENCOUNTER_BAND_COLOR_OPTIONS.find((o) => o.id === color) || ENCOUNTER_BAND_COLOR_OPTIONS[0];
}

export function isSheetThemeColor(v: string | null | undefined): v is SheetThemeColor {
  return v === 'green' || v === 'red' || v === 'blue' || v === 'yellow';
}

export function isD20IconColor(v: string | null | undefined): v is D20IconColor {
  return v === 'auto' || v === 'green' || v === 'red' || v === 'blue' || v === 'yellow';
}

export function isTargetIndicatorStyle(v: string | null | undefined): v is TargetIndicatorStyle {
  return v === 'arrows' || v === 'rings';
}

export function isEncounterBandColor(v: string | null | undefined): v is EncounterBandColor {
  return v === 'red' || v === 'amber' || v === 'blue' || v === 'green' || v === 'purple';
}

export function getStoredSheetTheme(): SheetThemeColor {
  if (typeof window === 'undefined') return 'green';
  const raw = window.localStorage.getItem(SHEET_THEME_KEY);
  return isSheetThemeColor(raw) ? raw : 'green';
}

export function getStoredD20Color(): D20IconColor {
  if (typeof window === 'undefined') return 'auto';
  const raw = window.localStorage.getItem(D20_COLOR_KEY);
  return isD20IconColor(raw) ? raw : 'auto';
}

export function getStoredTargetIndicator(): TargetIndicatorStyle {
  if (typeof window === 'undefined') return 'arrows';
  const raw = window.localStorage.getItem(TARGET_INDICATOR_KEY);
  return isTargetIndicatorStyle(raw) ? raw : 'arrows';
}

export function getStoredEncounterBandColor(): EncounterBandColor {
  if (typeof window === 'undefined') return 'red';
  const raw = window.localStorage.getItem(ENCOUNTER_BAND_COLOR_KEY);
  return isEncounterBandColor(raw) ? raw : 'red';
}

export function applyThemeToDom(
  sheetTheme: SheetThemeColor,
  d20Color: D20IconColor,
  targetIndicator: TargetIndicatorStyle = getStoredTargetIndicator(),
  encounterBandColor: EncounterBandColor = getStoredEncounterBandColor()
) {
  if (typeof document === 'undefined') return;
  document.body.setAttribute('data-sheet-theme', sheetTheme);
  document.body.setAttribute('data-d20-color', d20Color);
  document.body.setAttribute('data-target-indicator', targetIndicator);
  document.body.setAttribute('data-encounter-band-color', encounterBandColor);
}

export function setStoredSheetTheme(theme: SheetThemeColor) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SHEET_THEME_KEY, theme);
    applyThemeToDom(theme, getStoredD20Color(), getStoredTargetIndicator(), getStoredEncounterBandColor());
    window.dispatchEvent(new CustomEvent(THEME_EVENT));
  }
}

export function setStoredD20Color(color: D20IconColor) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(D20_COLOR_KEY, color);
    applyThemeToDom(getStoredSheetTheme(), color, getStoredTargetIndicator(), getStoredEncounterBandColor());
    window.dispatchEvent(new CustomEvent(THEME_EVENT));
  }
}

export function setStoredTargetIndicator(style: TargetIndicatorStyle) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(TARGET_INDICATOR_KEY, style);
    applyThemeToDom(getStoredSheetTheme(), getStoredD20Color(), style, getStoredEncounterBandColor());
    window.dispatchEvent(new CustomEvent(THEME_EVENT));
  }
}

export function setStoredEncounterBandColor(color: EncounterBandColor) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(ENCOUNTER_BAND_COLOR_KEY, color);
    applyThemeToDom(getStoredSheetTheme(), getStoredD20Color(), getStoredTargetIndicator(), color);
    window.dispatchEvent(new CustomEvent(THEME_EVENT));
  }
}

export function useThemePrefs() {
  const [sheetTheme, setSheetThemeState] = useState<SheetThemeColor>(getStoredSheetTheme);
  const [d20Color, setD20ColorState] = useState<D20IconColor>(getStoredD20Color);
  const [targetIndicator, setTargetIndicatorState] = useState<TargetIndicatorStyle>(getStoredTargetIndicator);
  const [encounterBandColor, setEncounterBandColorState] = useState<EncounterBandColor>(getStoredEncounterBandColor);

  useEffect(() => {
    const sync = () => {
      const nextSheet = getStoredSheetTheme();
      const nextD20 = getStoredD20Color();
      const nextIndicator = getStoredTargetIndicator();
      const nextBand = getStoredEncounterBandColor();
      setSheetThemeState(nextSheet);
      setD20ColorState(nextD20);
      setTargetIndicatorState(nextIndicator);
      setEncounterBandColorState(nextBand);
      applyThemeToDom(nextSheet, nextD20, nextIndicator, nextBand);
    };
    sync();
    window.addEventListener(THEME_EVENT, sync);
    window.addEventListener('storage', sync);
    return () => {
      window.removeEventListener(THEME_EVENT, sync);
      window.removeEventListener('storage', sync);
    };
  }, []);

  return {
    sheetTheme,
    d20Color,
    targetIndicator,
    encounterBandColor,
    setSheetTheme: setStoredSheetTheme,
    setD20Color: setStoredD20Color,
    setTargetIndicator: setStoredTargetIndicator,
    setEncounterBandColor: setStoredEncounterBandColor,
  };
}
