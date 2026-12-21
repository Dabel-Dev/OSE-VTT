import { useEffect, useState } from 'react';

export type SheetThemeColor = 'green' | 'red' | 'blue' | 'yellow';
export type D20IconColor = 'auto' | 'green' | 'red' | 'blue' | 'yellow';

export const SHEET_THEME_KEY = 'ose_sheet_theme';
export const D20_COLOR_KEY = 'ose_d20_color';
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

export function isSheetThemeColor(v: string | null | undefined): v is SheetThemeColor {
  return v === 'green' || v === 'red' || v === 'blue' || v === 'yellow';
}

export function isD20IconColor(v: string | null | undefined): v is D20IconColor {
  return v === 'auto' || v === 'green' || v === 'red' || v === 'blue' || v === 'yellow';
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

export function applyThemeToDom(sheetTheme: SheetThemeColor, d20Color: D20IconColor) {
  if (typeof document === 'undefined') return;
  document.body.setAttribute('data-sheet-theme', sheetTheme);
  document.body.setAttribute('data-d20-color', d20Color);
}

export function setStoredSheetTheme(theme: SheetThemeColor) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(SHEET_THEME_KEY, theme);
    applyThemeToDom(theme, getStoredD20Color());
    window.dispatchEvent(new CustomEvent(THEME_EVENT));
  }
}

export function setStoredD20Color(color: D20IconColor) {
  if (typeof window !== 'undefined') {
    window.localStorage.setItem(D20_COLOR_KEY, color);
    applyThemeToDom(getStoredSheetTheme(), color);
    window.dispatchEvent(new CustomEvent(THEME_EVENT));
  }
}

export function useThemePrefs() {
  const [sheetTheme, setSheetThemeState] = useState<SheetThemeColor>(getStoredSheetTheme);
  const [d20Color, setD20ColorState] = useState<D20IconColor>(getStoredD20Color);

  useEffect(() => {
    const sync = () => {
      const nextSheet = getStoredSheetTheme();
      const nextD20 = getStoredD20Color();
      setSheetThemeState(nextSheet);
      setD20ColorState(nextD20);
      applyThemeToDom(nextSheet, nextD20);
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
    setSheetTheme: setStoredSheetTheme,
    setD20Color: setStoredD20Color,
  };
}
