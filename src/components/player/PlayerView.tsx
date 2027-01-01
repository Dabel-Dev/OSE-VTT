import React, { useEffect, useMemo, useRef, useState } from 'react';
import { RefreshCw, Send, ShieldCheck } from 'lucide-react';
import { DramaticBanner, type DramaticBannerData } from '../common/DramaticBanner';
import {
  CLASS_INFO,
  OSE,
  advanceLightResources,
  calculateCharacterAC,
  calculateCharacterEncumbrance,
  consumeOilFlaskItem,
  consumeTorchItem,
  createDefaultCharacter,
  deductItemFromEquipment,
  detectCharacterWeapons,
  findSpellData,
  getClassMeta,
  getClassTitle,
  getCombatantExplorationSpeed,
  getEffectiveAbilities,
  getItemCountInInventory,
  getLanguagesDb,
  getLightInventoryCounts,
  getNativeLanguages,
  getPassiveAccessoryBonuses,
  getScrollSpellInfo,
  getShopDb,
  getWeaponRangeMod,
  hasItemInInventory,
  isLanternItem,
  isMagicAccessory,
  isMagicLightEffectName,
  isScrollItem,
  isTorchItem,
  parseCoinBundle,
  pickOptimalMeleeWeapon,
  pickOptimalMissileWeapon,
  rollDiceFormula,
  sanitizeLightState,
  stripAccents,
  syncLanguagesOnRuleChange,
} from '../../data/oseRules';
import {
  SPELL_EFFECT_PRESETS,
  formatActiveEffectBadge,
  resolveSpellActiveEffect,
} from '../../data/spellEffects';
import { hydratePregenCharacter } from '../../data/pregents';
import {
  OSE_2026_CLASSES,
  OSE_2026_CLASS_ORDER,
  OSE_2026_HOUSE_RULES_DEFAULT,
  OSE_2026_RACES,
  SPELL_SLOTS_2026,
  getSpecialClassSkills2026,
} from '../../data/ose2026';
import { getSpellsDb } from '../../data/spells2026';
import { OSEP2PClient } from '../../services/p2p';
import {
  buildTelegramRoomCode,
  extractDmFromRoomCode,
  fetchAsyncTableState,
  fetchTelegramInvites,
  isTelegramRoomCode,
  normalizeTelegramUsername,
  resolveTelegramTable,
  sanitizeTelegramUsernameInput,
  submitAsyncPlayerAction,
  type AsyncFeedEntry,
  type TelegramConfig,
  type TelegramIdentity,
  type TelegramSessionCard,
} from '../../services/telegram';
import { PlayerDevSimulator, type SimPresetId, type SimStatusSnapshot } from '../../services/playerDevSimulator';
import type {
  AbilityScores,
  ActiveEffect,
  Alignment,
  CharacterClassId,
  CharacterState,
  CombatDeclaration,
  CombatPhase,
  Combatant,
  ConnectionMode,
  DiceNarrative,
  GridCalibration,
  GroundItem,
  MasterClock,
  OSE2026HouseRules,
  P2PEnvelope,
  PlannedAction,
  RaceId,
  RuleEdition,
  SaveCode,
  SpellDefinition,
} from '../../types/ose';
import {
  isAdventureSkillSecret,
  isSpecialistSkillSecret,
  isThiefSkillSecret,
} from '../../data/secretRolls';
import { BattlemapCanvas, type AoePreviewOverlay, type CroppedSnippetView } from '../battlemap/BattlemapCanvas';
import { HexD20Button } from '../common/HexD20Button';
import { ThemeSettingsControls } from '../common/ThemeSettingsControls';
import { CustomDialogModal, type CustomDialogConfig } from '../CustomDialogModal';
import { DiceOverlay } from '../dice/DiceOverlay';
import { getFootprintChebyshevFeet } from '../../utils/gridFootprint';
import {
  classifySpellSaveAndAoe,
  formatAoeMeasure,
  getSaveCodeIndex,
  getSaveCodeLabel,
  getSpellTargetRequirement,
  getWisdomSaveMod,
} from '../../utils/aoeResolver';

const PLAYER_STORAGE_KEY = 'ose_player_char_v2';
const PLAYER_STORAGE_KEY_2026 = 'ose_player_char_2026_v1';
const PLAYER_PEER_ID_KEY = 'ose_player_peer_id_v2';
const PLAYER_SETTINGS_KEY = 'ose_player_settings_v2';

export interface DmSheetInspectConfig {
  peerId: string;
  playerName: string;
  initialChar: CharacterState;
  allPlayers: { peerId: string; name: string; level: number; charClass: string }[];
  clock: MasterClock;
  houseRules2026: OSE2026HouseRules;
  onSelectPlayer: (peerId: string) => void;
  onSave: (peerId: string, nextChar: CharacterState, summaryLog: string) => void;
  onClose: () => void;
}

interface PlayerViewProps {
  initialRoom: string;
  edition: RuleEdition;
  devMode?: boolean;
  connectionMode?: ConnectionMode;
  onChangeConnectionMode?: (mode: ConnectionMode) => void;
  telegramIdentity?: TelegramIdentity;
  telegramConfig?: TelegramConfig;
  initialTelegramDm?: string;
  onUpdateManualTelegramUsername?: (username: string) => void;
  autoConnectRoom?: string | null;
  onAutoConnectConsumed?: () => void;
  onToggleDevMode?: () => void;
  onChangeEdition?: (ed: RuleEdition) => void;
  onOpenPregenSelector?: (takenPregenIds?: string[], activeRoomCode?: string | null) => void;
  onPregenTakenConflict?: (info: { pregenId: string; charName: string; takenPregenIds: string[]; roomCode: string }) => void;
  onExitToHub: () => void;
  dmInspectMode?: DmSheetInspectConfig;
}

interface PlayerSettings {
  trackerMode: 'floating' | 'fixed' | 'both' | 'disabled';
  encounterFreq: number;
  earlyWarning: boolean;
  showFreeDiceFab: boolean;
}

const DEFAULT_CAL: GridCalibration = {
  url: '',
  naturalWidth: 800,
  naturalHeight: 520,
  gridColumns: 20,
  gridRows: 13,
  cellWidthPx: 40,
  cellHeightPx: 40,
  originOffsetX: 0,
  originOffsetY: 0,
  lockAspect: true,
  gridColor: '#00ff88',
  gridOpacity: 0.35,
  showGrid: true,
  snapToGrid: true,
  scaleFeet: 10,
  fogEnabled: false,
  fogShapes: [],
};

function getChipClass(val: number): string {
  if (val > 0) return 'pos';
  if (val < 0) return 'neg';
  return 'zero';
}

const LAST_DM_SNIPPET_KEY = 'ose_last_dm_snippet_v1';
const LAST_EXPLORATION_MAP_KEY = 'ose_last_exploration_map_v1';

function getSnippetKey(sn: CroppedSnippetView | null | undefined): string {
  if (!sn?.dataUrl) return '';
  return `${sn.cropOffsetX}:${sn.cropOffsetY}:${sn.cropWidth}x${sn.cropHeight}:${sn.dataUrl.length}:${sn.dataUrl.slice(-32)}`;
}

export const PlayerView: React.FC<PlayerViewProps> = ({
  initialRoom,
  edition,
  devMode = false,
  connectionMode = 'room',
  onChangeConnectionMode,
  telegramIdentity,
  telegramConfig,
  initialTelegramDm = '',
  onUpdateManualTelegramUsername,
  autoConnectRoom = null,
  onAutoConnectConsumed,
  onToggleDevMode,
  onChangeEdition,
  onOpenPregenSelector,
  onPregenTakenConflict,
  onExitToHub,
  dmInspectMode,
}) => {
  const isDmInspect = Boolean(dmInspectMode);
  const storageKey = edition === '2026' ? PLAYER_STORAGE_KEY_2026 : PLAYER_STORAGE_KEY;
  const [char, setChar] = useState<CharacterState>(() => {
    if (dmInspectMode) {
      const san = sanitizeLightState(dmInspectMode.initialChar);
      return {
        ...dmInspectMode.initialChar,
        edition: dmInspectMode.initialChar.edition || edition,
        torchActive: san.torchActive,
        torchTurns: san.torchTurns,
        lanternActive: san.lanternActive,
        lanternTurns: san.lanternTurns,
      };
    }
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const hydrated = hydratePregenCharacter({ ...createDefaultCharacter(edition), ...JSON.parse(raw), edition });
        const san = sanitizeLightState(hydrated);
        return {
          ...hydrated,
          torchActive: san.torchActive,
          torchTurns: san.torchTurns,
          lanternActive: san.lanternActive,
          lanternTurns: san.lanternTurns,
        };
      }
    } catch {
      // ignore
    }
    return createDefaultCharacter(edition);
  });

  const [houseRules2026, setHouseRules2026] = useState<OSE2026HouseRules>(
    dmInspectMode ? dmInspectMode.houseRules2026 : OSE_2026_HOUSE_RULES_DEFAULT
  );

  const [settings, setSettings] = useState<PlayerSettings>(() => {
    if (dmInspectMode) {
      return { trackerMode: 'both', encounterFreq: 2, earlyWarning: true, showFreeDiceFab: false };
    }
    try {
      const raw = localStorage.getItem(PLAYER_SETTINGS_KEY);
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return { trackerMode: 'both', encounterFreq: 2, earlyWarning: true, showFreeDiceFab: true };
  });

  const [statsLocked, setStatsLocked] = useState<boolean>(
    dmInspectMode ? true : Boolean(char.statsLocked ?? char.wizardCompleted)
  );
  const [levelLocked, setLevelLocked] = useState<boolean>(() =>
    dmInspectMode ? false : !Boolean(char.statsLocked ?? char.wizardCompleted)
  );
  const [wizStep, setWizStep] = useState<number>(
    dmInspectMode ? -1 : char.wizardCompleted ? -1 : 0
  );
  const [wizGold, setWizGold] = useState<number>(0);

  // DM inspect baseline to track unsaved edits cleanly
  const dmBaselineRef = useRef<string>(dmInspectMode ? JSON.stringify(char) : '');
  const dmDirty = isDmInspect && JSON.stringify(char) !== dmBaselineRef.current;

  // Clock & exploration
  const [clock, setClock] = useState<MasterClock>(
    dmInspectMode ? dmInspectMode.clock : { day: 1, hour: 8, minute: 0, fatigue: 0, encounterCounter: 0 }
  );
  const [initDexMod, setInitDexMod] = useState<boolean>(false);
  const [useRetreatBonus, setUseRetreatBonus] = useState<boolean>(false);

  // Selected weapons for sheet rolls & tactical combat
  const [selectedMeleeName, setSelectedMeleeName] = useState<string>(char.selectedMeleeName || '');
  const [selectedMissileName, setSelectedMissileName] = useState<string>(char.selectedMissileName || '');
  const [selectedArmorFilter, setSelectedArmorFilter] = useState<string>(char.selectedArmorName || 'none');

  // P2P Multiplayer State
  const clientRef = useRef<OSEP2PClient | null>(null);
  const persistentClientIdRef = useRef<string>('');
  const [myPeerId, setMyPeerId] = useState<string>(() => {
    if (dmInspectMode) {
      persistentClientIdRef.current = dmInspectMode.peerId;
      return dmInspectMode.peerId;
    }
    let pid = '';
    try {
      pid = localStorage.getItem(PLAYER_PEER_ID_KEY) || sessionStorage.getItem(PLAYER_PEER_ID_KEY) || '';
    } catch {
      try {
        pid = sessionStorage.getItem(PLAYER_PEER_ID_KEY) || '';
      } catch {
        pid = '';
      }
    }
    if (!pid) {
      pid = `pj_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
    }
    try {
      localStorage.setItem(PLAYER_PEER_ID_KEY, pid);
    } catch {
      // ignore
    }
    try {
      sessionStorage.setItem(PLAYER_PEER_ID_KEY, pid);
    } catch {
      // ignore
    }
    persistentClientIdRef.current = pid;
    return pid;
  });
  if (!persistentClientIdRef.current) {
    persistentClientIdRef.current = myPeerId;
  }
  const [roomCode, setRoomCode] = useState<string>(autoConnectRoom || initialRoom);
  const [connStatus, setConnStatus] = useState<'disconnected' | 'connecting' | 'connected' | 'local_connected' | 'error'>('disconnected');
  const [connStatusDetail, setConnStatusDetail] = useState<string>('');
  const [takenPregensFromDm, setTakenPregensFromDm] = useState<{ pregenId: string; peerId: string }[]>([]);

  // Telegram Mini App connection state
  const [tgPlayerUsername, setTgPlayerUsername] = useState<string>(() => normalizeTelegramUsername(telegramIdentity?.username));
  const tgPlayerUsernameRef = useRef(tgPlayerUsername);
  tgPlayerUsernameRef.current = tgPlayerUsername;
  const [tgDmTarget, setTgDmTarget] = useState<string>(() =>
    normalizeTelegramUsername(initialTelegramDm || extractDmFromRoomCode(autoConnectRoom || initialRoom))
  );
  const [tgInvites, setTgInvites] = useState<TelegramSessionCard[]>([]);
  const [tgInvitesLoading, setTgInvitesLoading] = useState<boolean>(false);
  const [tgConnectError, setTgConnectError] = useState<string | null>(null);
  const [tgResolveHint, setTgResolveHint] = useState<string | null>(null);
  const [asyncModeActive, setAsyncModeActive] = useState<boolean>(false);
  const asyncModeActiveRef = useRef<boolean>(false);
  asyncModeActiveRef.current = asyncModeActive;
  const [asyncFeed, setAsyncFeed] = useState<AsyncFeedEntry[]>([]);
  const [asyncToast, setAsyncToast] = useState<string | null>(null);
  const connStatusRef = useRef(connStatus);
  connStatusRef.current = connStatus;
  const roomCodeRef = useRef(roomCode);
  roomCodeRef.current = roomCode;
  const telegramIdentityRef = useRef(telegramIdentity);
  telegramIdentityRef.current = telegramIdentity;

  useEffect(() => {
    if (telegramIdentity?.username && (!tgPlayerUsername || telegramIdentity.verified)) {
      setTgPlayerUsername(normalizeTelegramUsername(telegramIdentity.username));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [telegramIdentity?.username, telegramIdentity?.verified]);

  useEffect(() => {
    if (initialTelegramDm) {
      setTgDmTarget(normalizeTelegramUsername(initialTelegramDm));
    }
  }, [initialTelegramDm]);

  const refreshTgInvites = async (overrideUsername?: string) => {
    const uname = normalizeTelegramUsername(overrideUsername ?? tgPlayerUsernameRef.current);
    if (!uname && !telegramIdentityRef.current?.initData) {
      setTgInvites([]);
      return;
    }
    setTgInvitesLoading(true);
    try {
      const list = await fetchTelegramInvites({
        playerUsername: uname,
        initData: telegramIdentityRef.current?.initData,
      });
      setTgInvites(list);
    } finally {
      setTgInvitesLoading(false);
    }
  };
  const simRef = useRef<PlayerDevSimulator | null>(null);
  const simStartedRef = useRef<boolean>(false);
  const preSimHpRef = useRef<number | null>(null);
  const latestMyCombatantRef = useRef<Combatant | null>(null);
  const lastOpenedDeclRoundRef = useRef<number>(0);
  const [simActive, setSimActive] = useState<boolean>(false);
  const [simStatus, setSimStatus] = useState<SimStatusSnapshot | null>(null);
  const [simLogOpen, setSimLogOpen] = useState<boolean>(false);
  const [combatActive, setCombatActive] = useState<boolean>(false);
  const combatActiveRef = useRef<boolean>(false);
  combatActiveRef.current = combatActive;
  const [combatPhase, setCombatPhase] = useState<CombatPhase>('idle');
  const [roundNumber, setRoundNumber] = useState<number>(1);
  const lastSyncedRoundRef = useRef<number>(1);
  const [isFreeSurpriseRound, setIsFreeSurpriseRound] = useState<boolean>(false);
  const [roundIsSimultaneous, setRoundIsSimultaneous] = useState<boolean>(false);
  const [activeSide, setActiveSide] = useState<'pcs' | 'monsters' | null>(null);
  const [activeActorId, setActiveActorId] = useState<string | null>(null);
  const [combatants, setCombatants] = useState<Combatant[]>([]);
  const [groundItems, setGroundItems] = useState<GroundItem[]>([]);
  const [partyPeers, setPartyPeers] = useState<{ peerId: string; name: string }[]>([]);
  const [gridCalibration, setGridCalibration] = useState<GridCalibration>(DEFAULT_CAL);
  const [snippet, setSnippet] = useState<CroppedSnippetView | null>(null);
  const [lastDmSnippet, setLastDmSnippet] = useState<CroppedSnippetView | null>(() => {
    if (dmInspectMode) return null;
    try {
      const raw = localStorage.getItem(LAST_DM_SNIPPET_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as CroppedSnippetView;
        if (parsed && typeof parsed.dataUrl === 'string' && parsed.dataUrl.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [lastExplorationMap, setLastExplorationMap] = useState<{ title: string; url: string } | null>(() => {
    if (dmInspectMode) return null;
    try {
      const raw = localStorage.getItem(LAST_EXPLORATION_MAP_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as { title?: string; url?: string };
        if (parsed && typeof parsed.url === 'string' && parsed.url.length > 0) {
          return { title: parsed.title || 'PLANO DE LA ZONA', url: parsed.url };
        }
      }
    } catch {
      // ignore
    }
    return null;
  });
  const [cropViewerOpen, setCropViewerOpen] = useState<boolean>(false);
  const [activeCropKind, setActiveCropKind] = useState<'snippet' | 'exploration' | null>(null);
  const [combatMapDismissed, setCombatMapDismissed] = useState<boolean>(false);
  const [playerHpVisibility, setPlayerHpVisibility] = useState<'self' | 'party'>('party');
  const lastSnippetKeyRef = useRef<string>(getSnippetKey(lastDmSnippet));
  const prevCombatActiveRef = useRef<boolean>(false);

  // Combat interaction state
  const [selectedTargetId, setSelectedTargetId] = useState<string | null>(null);
  const [declaredIntent, setDeclaredIntent] = useState<CombatDeclaration | null>(null);
  const declaredIntentRef = useRef<CombatDeclaration | null>(null);
  declaredIntentRef.current = declaredIntent;
  const [tacticalWeaponMode, setTacticalWeaponMode] = useState<'melee' | 'missile'>('melee');
  const [plannedTacticalAction, setPlannedTacticalAction] = useState<PlannedAction | null>(null);
  const [hasConfirmedTurn, setHasConfirmedTurn] = useState<boolean>(false);
  const [useBackstab, setUseBackstab] = useState<boolean>(false);
  const [useFlank, setUseFlank] = useState<boolean>(false);

  // Overlays & Modals
  const [diceNarrative, setDiceNarrative] = useState<DiceNarrative | null>(null);
  const [devSecretRoll, setDevSecretRoll] = useState<{
    id: string;
    title: string;
    breakdown: string;
    success: boolean;
    dice: DiceNarrative['dice'];
    time: string;
  } | null>(null);
  const [dialog, setDialog] = useState<CustomDialogConfig | null>(null);
  const [showIntentModal, setShowIntentModal] = useState(false);
  const [showPrepSpellModal, setShowPrepSpellModal] = useState(false);
  const [pendingDeclSpell, setPendingDeclSpell] = useState<{ spellName: string; targetMode: 'ally' | 'enemy' | 'any' } | null>(null);
  const lastPromptedSpellTurnRef = useRef<string>('');
  const [initBanner, setInitBanner] = useState<{ win: boolean; title: string; rolls: string; desc: string } | null>(null);
  const [turnBanner, setTurnBanner] = useState<{ side: 'pcs' | 'monsters'; text: string } | null>(null);
  const [dramaticBanner, setDramaticBanner] = useState<DramaticBannerData | null>(null);
  const dramaticQueueRef = useRef<DramaticBannerData[]>([]);
  const dramaticTimerRef = useRef<number | null>(null);
  const [showShopModal, setShowShopModal] = useState(false);
  const [spellModalTarget, setSpellModalTarget] = useState<{ school: 'clerigo' | 'mago' | 'druida' | 'ilusionista'; level: number } | null>(null);
  const [spellInfoModal, setSpellInfoModal] = useState<SpellDefinition | null>(null);
  const [manualAoeSpell, setManualAoeSpell] = useState<string | null>(null);
  const [showLanguageModal, setShowLanguageModal] = useState(false);
  const [customLangInput, setCustomLangInput] = useState('');
  const [showAddEffectModal, setShowAddEffectModal] = useState(false);
  const [customEff, setCustomEff] = useState({ name: '', ac: 0, atk: 0, dmg: 0, save: 0, duration: 6 });
  const [preRollTask, setPreRollTask] = useState<{ type: string; sourceId: string; title: string; useWisdom?: boolean; pct?: number; targetMorale?: number } | null>(null);
  const [preRollMod, setPreRollMod] = useState<number>(0);
  const [preRollFormula, setPreRollFormula] = useState<string>('1d6');
  const [showFreeDiceModal, setShowFreeDiceModal] = useState(false);
  const [freeFormula, setFreeFormula] = useState('2d6+3');
  const [showMoraleModal, setShowMoraleModal] = useState(false);
  const [moraleTargetMode, setMoraleTargetMode] = useState<'custom' | 'retainer'>('custom');
  const [moraleScoreVal, setMoraleScoreVal] = useState<number>(7);
  const [showSettingsModal, setShowSettingsModal] = useState(false);
  const [showExportModal, setShowExportModal] = useState(false);
  const [showTurnAlertModal, setShowTurnAlertModal] = useState(false);
  const [turnAlertMessages, setTurnAlertMessages] = useState<{ cls: string; text: string }[]>([]);
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferTarget, setTransferTarget] = useState('');
  const [transferItemIdx, setTransferItemIdx] = useState<number>(0);
  const [transferCoins, setTransferCoins] = useState<number>(0);
  const [showConnectModal, setShowConnectModal] = useState(false);
  const [xpSessionInput, setXpSessionInput] = useState<string>('');
  const [sleepLockTurns, setSleepLockTurns] = useState<number>(0);
  const [pausedByDm, setPausedByDm] = useState<string | null>(null);
  const [forcedStatus, setForcedStatus] = useState<{ kind: 'paralyzed' | 'petrified'; text: string } | null>(null);
  const [deadDismissed, setDeadDismissed] = useState<boolean>(false);
  const [transferCoinType, setTransferCoinType] = useState<keyof CharacterState['coins']>('mo');
  const [lootCorpseModal, setLootCorpseModal] = useState<{
    corpseId: string;
    corpseName: string;
    items: { name: string; weight: number; checked: boolean }[];
  } | null>(null);
  const [spellTargetPrompt, setSpellTargetPrompt] = useState<{
    spellDef: SpellDefinition;
    displayName: string;
    spellId: string | null;
    isFromScroll: boolean;
    scrollItemId?: string;
  } | null>(null);
  const [strikeWeaponPrompt, setStrikeWeaponPrompt] = useState<{
    spellId: string | null;
    isFromScroll: boolean;
    scrollItemId?: string;
  } | null>(null);
  const [wizHpDieInput, setWizHpDieInput] = useState<number>(Math.max(1, Math.min(8, char.maxHp)));
  const [showBackgroundModal, setShowBackgroundModal] = useState(false);
  const [pendingSavePrompt, setPendingSavePrompt] = useState<{
    promptId: string;
    combatantId: string;
    title: string;
    sourceName: string;
    summary: string;
    saveType: SaveCode;
    saveMod: number;
  } | null>(null);

  const importInputRef = useRef<HTMLInputElement | null>(null);
  const portraitInputRef = useRef<HTMLInputElement | null>(null);

  const handlePortraitFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const validMime = ['image/jpeg', 'image/png', 'image/webp'];
    const lowerName = file.name.toLowerCase();
    const validExt = /\.(jpe?g|png|webp)$/.test(lowerName);
    if (!validMime.includes(file.type) && !validExt) {
      setDialog({
        title: 'FORMATO NO VÁLIDO',
        message: 'El retrato debe ser una imagen JPG (también se admiten PNG o WebP).',
        mode: 'alert',
      });
      return;
    }

    const maxBytes = 3 * 1024 * 1024;
    if (file.size > maxBytes) {
      setDialog({
        title: 'ARCHIVO DEMASIADO GRANDE',
        message: 'El retrato no puede superar los 3 MB. Reduce su tamaño e inténtalo de nuevo.',
        mode: 'alert',
      });
      return;
    }

    const objUrl = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      try {
        const w = img.naturalWidth;
        const h = img.naturalHeight;
        if (w < 120 || h < 120) {
          setDialog({
            title: 'RESOLUCIÓN INSUFICIENTE',
            message: `La imagen (${w}×${h} px) es demasiado pequeña. Debe medir al menos 120×120 px para verse bien como ficha y token circular.`,
            mode: 'alert',
          });
          return;
        }
        const ratio = w / h;
        if (ratio < 0.5 || ratio > 2.0) {
          setDialog({
            title: 'PROPORCIÓN NO ADECUADA',
            message: `La forma de la imagen (${w}×${h} px) es demasiado alargada. Usa un retrato cuadrado o cercano al formato 1:1 (entre 1:2 y 2:1) para recortarlo en círculo.`,
            mode: 'alert',
          });
          return;
        }
        const side = Math.min(w, h);
        const sx = (w - side) / 2;
        const sy = (h - side) / 2;
        const target = 256;
        const canvas = document.createElement('canvas');
        canvas.width = target;
        canvas.height = target;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, target, target);
        ctx.drawImage(img, sx, sy, side, side, 0, 0, target, target);
        const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
        setChar((prev) => ({ ...prev, portraitUrl: dataUrl }));
      } finally {
        URL.revokeObjectURL(objUrl);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      setDialog({
        title: 'ERROR DE IMAGEN',
        message: 'No se pudo leer el archivo seleccionado. Asegúrate de que sea un JPG válido.',
        mode: 'alert',
      });
    };
    img.src = objUrl;
  };

  // Sync character when edition changes from Hub or switch (disabled during DM sheet inspection)
  useEffect(() => {
    if (isDmInspect) return;
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) {
        const hydrated = hydratePregenCharacter({ ...createDefaultCharacter(edition), ...JSON.parse(raw), edition });
        const san = sanitizeLightState(hydrated);
        const parsed: CharacterState = {
          ...hydrated,
          torchActive: san.torchActive,
          torchTurns: san.torchTurns,
          lanternActive: san.lanternActive,
          lanternTurns: san.lanternTurns,
        };
        const locked = Boolean(parsed.statsLocked ?? parsed.wizardCompleted);
        setChar(parsed);
        setStatsLocked(locked);
        setLevelLocked(!locked);
        setWizStep(parsed.wizardCompleted ? -1 : 0);
        setSelectedArmorFilter(parsed.selectedArmorName || 'none');
        setSelectedMeleeName(parsed.selectedMeleeName || '');
        setSelectedMissileName(parsed.selectedMissileName || '');
      } else {
        const def = createDefaultCharacter(edition);
        setChar(def);
        setStatsLocked(false);
        setLevelLocked(true);
        setWizStep(0);
        setSelectedArmorFilter('none');
        setSelectedMeleeName('');
        setSelectedMissileName('');
      }
    } catch {
      const def = createDefaultCharacter(edition);
      setChar(def);
      setStatsLocked(false);
      setLevelLocked(true);
    }
  }, [edition, storageKey, isDmInspect]);

  // Reload character snapshot when DM switches which player sheet is inspected
  useEffect(() => {
    if (!dmInspectMode) return;
    const san = sanitizeLightState(dmInspectMode.initialChar);
    const nextChar: CharacterState = {
      ...dmInspectMode.initialChar,
      edition: dmInspectMode.initialChar.edition || edition,
      torchActive: san.torchActive,
      torchTurns: san.torchTurns,
      lanternActive: san.lanternActive,
      lanternTurns: san.lanternTurns,
    };
    setChar(nextChar);
    setClock(dmInspectMode.clock);
    setHouseRules2026(dmInspectMode.houseRules2026);
    setStatsLocked(true);
    setLevelLocked(false);
    setWizStep(-1);
    setSelectedArmorFilter(nextChar.selectedArmorName || 'none');
    setSelectedMeleeName(nextChar.selectedMeleeName || '');
    setSelectedMissileName(nextChar.selectedMissileName || '');
    setMyPeerId(dmInspectMode.peerId);
    persistentClientIdRef.current = dmInspectMode.peerId;
    dmBaselineRef.current = JSON.stringify(nextChar);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dmInspectMode?.peerId]);

  // Derived OSE Stats
  const activeRace: RaceId = (char.race as RaceId) || 'humano';
  const effAbilities = useMemo(() => getEffectiveAbilities({ ...char, edition }), [char, edition]);
  const accBonuses = useMemo(() => getPassiveAccessoryBonuses(char.equipment), [char.equipment]);
  const acInfo = useMemo(() => calculateCharacterAC({ ...char, edition, selectedArmorName: selectedArmorFilter }), [char, edition, selectedArmorFilter]);
  const encInfo = useMemo(
    () => calculateCharacterEncumbrance(char.coins, char.equipment, char.encumbranceMode, selectedArmorFilter),
    [char.coins, char.equipment, char.encumbranceMode, selectedArmorFilter]
  );
  const weaponsInfo = useMemo(() => detectCharacterWeapons(char), [char]);
  const combatInfo = useMemo(() => OSE.gCombat(char.charClass, char.level, edition), [char.charClass, char.level, edition]);
  const baseSaves = useMemo(
    () => OSE.gSave(char.charClass, char.level, edition, activeRace, effAbilities.con),
    [char.charClass, char.level, edition, activeRace, effAbilities.con]
  );
  const fatiguePenalty = clock.fatigue >= 6 ? -1 : 0;
  const buffSave = useMemo(() => char.activeEffects.reduce((s, e) => s + (e.save || 0), 0) + accBonuses.save, [char.activeEffects, accBonuses.save]);
  const buffAtk = useMemo(() => char.activeEffects.reduce((s, e) => s + (e.atk || 0), 0) + accBonuses.atk, [char.activeEffects, accBonuses.atk]);
  const buffDmg = useMemo(() => char.activeEffects.reduce((s, e) => s + (e.dmg || 0), 0) + accBonuses.dmg, [char.activeEffects, accBonuses.dmg]);
  const xpMod = useMemo(
    () => OSE.gPrimeXpMod(char.charClass, effAbilities, edition) + (accBonuses.xpPercent || 0),
    [char.charClass, effAbilities, edition, accBonuses.xpPercent]
  );
  const effectiveMaxHp = useMemo(
    () => Math.max(1, char.maxHp * (accBonuses.hpMult || 1) + (accBonuses.hpBonus || 0)),
    [char.maxHp, accBonuses.hpMult, accBonuses.hpBonus]
  );

  const activeMeleeWeapon = useMemo(() => {
    if (selectedMeleeName) {
      if (selectedMeleeName === 'Desarmado (1d2)' && char.selectedMeleeName !== 'Desarmado (1d2)') {
        return pickOptimalMeleeWeapon(weaponsInfo.melee) || weaponsInfo.melee[0];
      }
      const found = weaponsInfo.melee.find((w) => w.name === selectedMeleeName);
      if (found) return found;
    }
    return pickOptimalMeleeWeapon(weaponsInfo.melee) || weaponsInfo.melee[0];
  }, [weaponsInfo.melee, selectedMeleeName, char.selectedMeleeName]);

  const activeMissileWeapon = useMemo(() => {
    if (selectedMissileName) {
      const found = weaponsInfo.missile.find((w) => w.name === selectedMissileName);
      if (found) return found;
    }
    return pickOptimalMissileWeapon(weaponsInfo.missile, char.equipment) || weaponsInfo.missile[0] || null;
  }, [weaponsInfo.missile, selectedMissileName, char.equipment]);

  // Keep selected weapon names synchronized when items are added/exhausted/thrown
  useEffect(() => {
    if (activeMeleeWeapon && activeMeleeWeapon.name !== selectedMeleeName) {
      setSelectedMeleeName(activeMeleeWeapon.name);
    }
  }, [activeMeleeWeapon, selectedMeleeName]);

  useEffect(() => {
    const nextName = activeMissileWeapon?.name || '';
    if (nextName !== selectedMissileName) {
      setSelectedMissileName(nextName);
    }
  }, [activeMissileWeapon, selectedMissileName]);

  // Enforce armor restriction per class (Mago/Ilusionista unarmored; Ladrón/Acróbata/Asesino/Druida leather only)
  const isNoArmorClass = char.charClass === 'mago' || char.charClass === 'ilusionista';
  const isLeatherOnlyClass = ['ladron', 'acrobata', 'asesino', 'druida'].includes(char.charClass);
  const hasLeatherArmorOption = useMemo(
    () => acInfo.detectedArmors.some((a) => a.isLeather),
    [acInfo.detectedArmors]
  );
  const prevArmorClassRef = useRef<CharacterClassId>(char.charClass);
  useEffect(() => {
    const classChanged = prevArmorClassRef.current !== char.charClass;
    prevArmorClassRef.current = char.charClass;
    if (isDmInspect && !classChanged) return;
    if (isNoArmorClass && selectedArmorFilter !== 'none') {
      setSelectedArmorFilter('none');
      setChar((p) => (p.selectedArmorName === 'none' ? p : { ...p, selectedArmorName: 'none' }));
    } else if (isLeatherOnlyClass) {
      const curObj = acInfo.detectedArmors.find((a) => a.name === selectedArmorFilter);
      if (selectedArmorFilter !== 'none' && (!curObj || !curObj.isLeather)) {
        const leather = acInfo.detectedArmors.find((a) => a.isLeather);
        const nextArmor = leather ? leather.name : 'none';
        setSelectedArmorFilter(nextArmor);
        setChar((p) => (p.selectedArmorName === nextArmor ? p : { ...p, selectedArmorName: nextArmor }));
      }
    }
  }, [isNoArmorClass, isLeatherOnlyClass, acInfo.detectedArmors, selectedArmorFilter, char.charClass, isDmInspect]);

  const meleeBonus = useMemo(
    () => combatInfo.b + OSE.gM(effAbilities.fue) + (activeMeleeWeapon?.bonus || 0) + buffAtk + fatiguePenalty,
    [combatInfo.b, effAbilities.fue, activeMeleeWeapon, buffAtk, fatiguePenalty]
  );
  const isHalflingRanged = char.charClass === 'mediano' || (edition === '2026' && activeRace === 'mediano');
  const missileBonus = useMemo(
    () =>
      combatInfo.b +
      OSE.gM(effAbilities.des) +
      (isHalflingRanged ? 1 : 0) +
      (activeMissileWeapon?.bonus || 0) +
      buffAtk +
      fatiguePenalty,
    [combatInfo.b, effAbilities.des, isHalflingRanged, activeMissileWeapon, buffAtk, fatiguePenalty]
  );

  const myCombatant = useMemo(
    () =>
      combatants.find(
        (c) => (myPeerId && c.peerId === myPeerId) || (c.isPc && c.name === char.name)
      ) || null,
    [combatants, myPeerId, char.name]
  );

  const playerAoePreview = useMemo<AoePreviewOverlay | null>(() => {
    if (!myCombatant || myCombatant.isDead) return null;
    const activeSpellName =
      manualAoeSpell ||
      (plannedTacticalAction?.type === 'spell' ? plannedTacticalAction.spellName : undefined) ||
      (declaredIntent?.type === 'spell' ? declaredIntent.spellName : undefined) ||
      '';
    if (!activeSpellName) return null;
    const spec = classifySpellSaveAndAoe(activeSpellName, char.level || 1, edition);
    if (!spec?.aoe) return null;
    const targetId = plannedTacticalAction?.targetId || selectedTargetId;
    const aimTarget =
      (targetId ? combatants.find((c) => c.id === targetId && c.id !== myCombatant.id && !c.isDead && c.hp > 0) : null) ||
      combatants.find((c) => !c.isPc && !c.isNpcAlly && !c.isDead && c.hp > 0 && c.isRevealed) ||
      null;
    return {
      shape: spec.aoe.shape,
      originX: myCombatant.x,
      originY: myCombatant.y,
      aimX: aimTarget ? aimTarget.x : myCombatant.x + 120,
      aimY: aimTarget ? aimTarget.y : myCombatant.y,
      rangeFt: spec.aoe.rangeFt,
      widthFt: spec.aoe.widthFt,
      radiusFt: spec.aoe.radiusFt,
      originGridSize: myCombatant.gridSize,
      label: `${activeSpellName} · ${formatAoeMeasure(spec.aoe)}`,
      tone: 'ally',
    };
  }, [myCombatant, manualAoeSpell, plannedTacticalAction, declaredIntent, selectedTargetId, combatants, char.level, edition]);

  const isConnected = connStatus === 'connected' || connStatus === 'local_connected';

  // Persist local character & settings (isolated in DM inspect mode)
  useEffect(() => {
    if (isDmInspect) return;
    try {
      localStorage.setItem(storageKey, JSON.stringify({ ...char, edition }));
    } catch {
      // ignore
    }
  }, [char, edition, storageKey, isDmInspect]);

  useEffect(() => {
    if (isDmInspect) return;
    try {
      localStorage.setItem(PLAYER_SETTINGS_KEY, JSON.stringify(settings));
    } catch {
      // ignore
    }
  }, [settings, isDmInspect]);

  useEffect(() => {
    if (isDmInspect) return;
    try {
      if (lastDmSnippet?.dataUrl) {
        localStorage.setItem(LAST_DM_SNIPPET_KEY, JSON.stringify(lastDmSnippet));
      }
    } catch {
      // ignore quota errors on very large map images
    }
  }, [lastDmSnippet, isDmInspect]);

  useEffect(() => {
    if (isDmInspect) return;
    try {
      if (lastExplorationMap?.url) {
        localStorage.setItem(LAST_EXPLORATION_MAP_KEY, JSON.stringify(lastExplorationMap));
      }
    } catch {
      // ignore quota errors on very large map images
    }
  }, [lastExplorationMap, isDmInspect]);

  const hasEscapedScene = Boolean(myCombatant?.hasFled);
  const effectiveCombatActive = !isDmInspect && combatActive && !hasEscapedScene;

  // Body combat class toggle
  useEffect(() => {
    if (isDmInspect) return;
    if (effectiveCombatActive) document.body.classList.add('combat-mode-active');
    else document.body.classList.remove('combat-mode-active');
    return () => document.body.classList.remove('combat-mode-active');
  }, [effectiveCombatActive, isDmInspect]);

  // Sync character updates to connected DM
  const charRef = useRef(char);
  charRef.current = char;

  const buildNetworkPayload = () => {
    const c = { ...charRef.current, edition };
    const r = (c.race as RaceId) || 'humano';
    const ac = calculateCharacterAC({ ...c, selectedArmorName: selectedArmorFilter });
    const enc = calculateCharacterEncumbrance(c.coins, c.equipment, c.encumbranceMode, selectedArmorFilter);
    const eff = getEffectiveAbilities(c);
    const cbt = OSE.gCombat(c.charClass, c.level, edition);
    const sv = OSE.gSave(c.charClass, c.level, edition, r, eff.con);
    const tgId = telegramIdentityRef.current;
    const effectiveTgUser = normalizeTelegramUsername(tgPlayerUsernameRef.current || tgId?.username);
    return {
      clientPersistentId: persistentClientIdRef.current || myPeerId,
      telegramUsername: effectiveTgUser || undefined,
      telegramUserId: tgId?.id,
      telegramFirstName: tgId?.firstName || undefined,
      telegramPhotoUrl: tgId?.photoUrl || undefined,
      telegramInitData: tgId?.initData || undefined,
      charSnapshot: { ...c, selectedArmorName: selectedArmorFilter },
      computed: {
        acAsc: ac.acAsc,
        acDesc: ac.acDesc,
        acDisplay: ac.acDisplay,
        ba: cbt.b,
        saves: `M${sv[0]} V${sv[1]} P${sv[2]} A${sv[3]} H${sv[4]}`,
        speedFeet: enc.encounterFt,
        explorationSpeedFeet: enc.explorationFt,
        shieldBonus: ac.shieldApplied,
        weightMo: enc.totalWeightMo,
        initDexMod: initDexMod ? OSE.gM(eff.des) : 0,
      },
    };
  };

  const queueAsyncActionIfNeeded = (env: P2PEnvelope) => {
    const dmUser = extractDmFromRoomCode(roomCodeRef.current);
    if (!dmUser) return;
    const isDirect = connStatusRef.current === 'connected' || connStatusRef.current === 'local_connected';
    // Always queue in async mode when DM is not directly reachable via P2P
    if (isDirect && !asyncModeActiveRef.current) return;
    const supported = new Set([
      'PLAYER_REGISTER',
      'PLAYER_UPDATE',
      'PLAYER_DECLARATION',
      'PLAYER_TURN_ACTION',
      'PLAYER_ACTION',
      'SUBMIT_ACTION',
      'DECLARE_ACTION',
      'SAVE_ROLL_RESULT',
      'PLAYER_ROLL',
      'FREE_DICE_ROLL',
      'ROLL_RESULT',
      'GROUND_PICKUP',
      'LIGHT_TOGGLE',
      'SPELL_CAST',
    ]);
    if (!supported.has(env.type)) return;
    const tgId = telegramIdentityRef.current;
    const meUser = normalizeTelegramUsername(tgPlayerUsernameRef.current || tgId?.username);
    void submitAsyncPlayerAction({
      dmUsername: dmUser,
      peerId: persistentClientIdRef.current || myPeerId,
      telegramUsername: meUser || undefined,
      initData: tgId?.initData,
      playerName: charRef.current.name || (meUser ? `@${meUser}` : 'Aventurero'),
      envelope: env,
    }).then((res) => {
      if (res.ok && !isDirect) {
        setAsyncToast(`Guardado en buzón de @${dmUser}`);
        window.setTimeout(() => setAsyncToast(null), 2600);
      }
    });
  };

  const sendToHost = (env: P2PEnvelope) => {
    if (simActive && simRef.current) {
      simRef.current.handlePlayerEnvelope(env);
      return;
    }
    const isDirect = connStatusRef.current === 'connected' || connStatusRef.current === 'local_connected';
    if (isDirect) {
      clientRef.current?.send(env);
    }
    if (isTelegramRoomCode(roomCodeRef.current)) {
      queueAsyncActionIfNeeded(env);
    }
  };

  const showNextDramaticBanner = () => {
    if (dramaticTimerRef.current !== null) {
      window.clearTimeout(dramaticTimerRef.current);
      dramaticTimerRef.current = null;
    }
    const next = dramaticQueueRef.current.shift() || null;
    setDramaticBanner(next);
    if (next) {
      const ms = next.durationMs ?? (next.kind === 'victory' || next.kind === 'tpk' ? 3800 : 2500);
      dramaticTimerRef.current = window.setTimeout(() => {
        dramaticTimerRef.current = null;
        showNextDramaticBanner();
      }, ms + 60);
    }
  };

  const enqueueDramaticBanner = (banner: Omit<DramaticBannerData, 'id'>) => {
    const full: DramaticBannerData = {
      id: `db_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
      ...banner,
    };
    dramaticQueueRef.current.push(full);
    if (dramaticTimerRef.current === null) {
      showNextDramaticBanner();
    }
  };

  useEffect(() => {
    if (isDmInspect) return;
    if (simActive && simRef.current) {
      simRef.current.setEdition(edition);
      simRef.current.syncPlayerChar({ ...charRef.current, edition, selectedArmorName: selectedArmorFilter });
      return;
    }
    if (isConnected && clientRef.current) {
      clientRef.current.send({ type: 'PLAYER_UPDATE', payload: buildNetworkPayload() });
    }
  }, [char, selectedArmorFilter, initDexMod, isConnected, edition, simActive, isDmInspect]);

  const handleHostMessage = (env: P2PEnvelope) => {
    const p = env.payload || {};
    switch (env.type) {
      case 'SYNC_STATE': {
            const nextRound = typeof p.roundNumber === 'number' ? p.roundNumber : 1;
            const roundChanged = nextRound !== lastSyncedRoundRef.current;
            lastSyncedRoundRef.current = nextRound;
            setCombatActive(Boolean(p.combatActive));
            setCombatPhase(p.phase || 'idle');
            setRoundNumber(nextRound);
            setIsFreeSurpriseRound(Boolean(p.isFreeSurpriseRound));
            setRoundIsSimultaneous(Boolean(p.roundIsSimultaneous));
            setActiveSide(p.activeSide || null);
            setActiveActorId(p.activeActorId || null);
            const syncedList: Combatant[] = Array.isArray(p.combatants) ? p.combatants : [];
            latestMyCombatantRef.current =
              syncedList.find(
                (c) => (myPeerId && c.peerId === myPeerId) || (c.isPc && c.name === charRef.current.name)
              ) || null;
            setCombatants(syncedList);
            setGroundItems(p.groundItems || []);
            setPartyPeers(p.partyList || []);
            if (Array.isArray(p.takenPregens)) setTakenPregensFromDm(p.takenPregens);
            if (p.houseRules2026) setHouseRules2026(p.houseRules2026);
            if (p.edition && p.edition !== edition && onChangeEdition) {
              onChangeEdition(p.edition);
            }
            if (p.gridCalibration) setGridCalibration(p.gridCalibration);
            if (p.playerHpVisibility === 'self' || p.playerHpVisibility === 'party') {
              setPlayerHpVisibility(p.playerHpVisibility);
            }
            if ('snippet' in p) {
              const incomingSnippet = (p.snippet as CroppedSnippetView | null) || null;
              setSnippet(incomingSnippet);
              if (incomingSnippet?.dataUrl) {
                const key = getSnippetKey(incomingSnippet);
                setLastDmSnippet(incomingSnippet);
                if (key !== lastSnippetKeyRef.current) {
                  lastSnippetKeyRef.current = key;
                  setActiveCropKind('snippet');
                  setCropViewerOpen(false);
                  setCombatMapDismissed(false);
                }
              }
            }
            if (p.masterClock) setClock(p.masterClock);
            if (roundChanged && p.phase === 'declaration') {
              setDeclaredIntent(null);
              setHasConfirmedTurn(false);
              setPlannedTacticalAction(null);
              setSelectedTargetId(null);
              setPendingDeclSpell(null);
              lastPromptedSpellTurnRef.current = '';
            } else if (p.phase === 'declaration') {
              const curDecl = declaredIntentRef.current;
              if (curDecl?.type !== 'turn_undead') {
                setHasConfirmedTurn(false);
                if (curDecl?.type !== 'spell') {
                  setPlannedTacticalAction(null);
                }
              }
            }
            const curSyncedMe = latestMyCombatantRef.current;
            const meAliveForDecl =
              !curSyncedMe?.hasFled &&
              !curSyncedMe?.isDead &&
              (curSyncedMe ? curSyncedMe.hp > 0 : charRef.current.hp > 0);
            if (
              Boolean(p.combatActive) &&
              p.phase === 'declaration' &&
              meAliveForDecl &&
              lastOpenedDeclRoundRef.current !== nextRound
            ) {
              lastOpenedDeclRoundRef.current = nextRound;
              setShowPrepSpellModal(false);
              setShowIntentModal(true);
            }
            if (!p.combatActive || p.phase === 'idle') {
              lastSyncedRoundRef.current = 1;
              lastOpenedDeclRoundRef.current = 0;
              lastPromptedSpellTurnRef.current = '';
              setRoundNumber(1);
              setIsFreeSurpriseRound(false);
              setRoundIsSimultaneous(false);
              setDeclaredIntent(null);
              setPlannedTacticalAction(null);
              setHasConfirmedTurn(false);
              setSelectedTargetId(null);
            }
            break;
          }
          case 'OPEN_DECLARATION_MODAL': {
            const curMe = latestMyCombatantRef.current;
            if (curMe?.hasFled || curMe?.isDead) break;
            const targetRound = typeof p.round === 'number' ? p.round : lastSyncedRoundRef.current;
            lastOpenedDeclRoundRef.current = targetRound;
            if (typeof p.round === 'number') {
              lastSyncedRoundRef.current = p.round;
              setRoundNumber(p.round);
            }
            setDeclaredIntent(null);
            setHasConfirmedTurn(false);
            setPlannedTacticalAction(null);
            setSelectedTargetId(null);
            setPendingDeclSpell(null);
            setShowPrepSpellModal(false);
            setShowIntentModal(true);
            break;
          }
          case 'INIT_BANNER': {
            setInitBanner({
              win: Boolean(p.win),
              title: p.title || (p.win ? '¡HABÉIS GANADO LA INICIATIVA!' : '¡LOS ENEMIGOS GANAN LA INICIATIVA!'),
              rolls: p.rolls || '',
              desc: p.desc || '',
            });
            break;
          }
          case 'TURN_BANNER': {
            setTurnBanner({ side: p.side || 'pcs', text: p.text || 'TURNO' });
            window.setTimeout(() => setTurnBanner(null), 2200);
            break;
          }
          case 'DRAMATIC_BANNER': {
            if (p && p.kind && p.title) {
              enqueueDramaticBanner({
                kind: p.kind,
                title: String(p.title),
                subtitle: p.subtitle ? String(p.subtitle) : undefined,
                durationMs: typeof p.durationMs === 'number' ? p.durationMs : undefined,
              });
            }
            break;
          }
          case 'NARRATIVE_ROLL': {
            setDiceNarrative(p as DiceNarrative);
            break;
          }
          case 'SECRET_ROLL_REVEAL': {
            const ok = Boolean(p.success);
            const who = p.charName || charRef.current.name || 'PJ';
            const when = p.time ? ` · Realizada a las ${p.time}` : '';
            const scopeLabel = p.scope === 'party' ? ' · Mostrada al grupo' : ' · Revelada por el Árbitro';
            setDiceNarrative({
              id: `reveal_${p.id || Date.now()}`,
              title: `TIRADA REVELADA · ${p.title || 'SECRETA'}`,
              breakdown: `${p.breakdown || `${p.roll} vs ${p.target}`}\n(${who}${when}${scopeLabel})`,
              finalResult: ok ? '¡ÉXITO!' : 'FALLO',
              statusType: ok ? 'success' : 'failure',
              dice: Array.isArray(p.dice) ? p.dice : [],
              isSecret: false,
            });
            break;
          }
          case 'DM_BROADCAST': {
            setDialog({ title: p.title || 'MENSAJE DEL ÁRBITRO', message: p.message || '', mode: 'alert' });
            break;
          }
          case 'APPLY_HP_DELTA': {
            setChar((prev) => {
              const nextHp = typeof p.newHp === 'number' ? p.newHp : Math.max(0, Math.min(prev.maxHp, prev.hp + (p.delta || 0)));
              if (nextHp > 0) setDeadDismissed(false);
              return { ...prev, hp: nextHp };
            });
            break;
          }
          case 'GIVE_XP': {
            const amt = Number(p.amount) || 0;
            if (amt !== 0) {
              setChar((prev) => {
                const mod =
                  OSE.gPrimeXpMod(prev.charClass, getEffectiveAbilities({ ...prev, edition }), edition) +
                  (getPassiveAccessoryBonuses(prev.equipment).xpPercent || 0);
                const adjusted = Math.round(amt * (1 + mod / 100));
                return { ...prev, xp: Math.max(0, prev.xp + adjusted) };
              });
              if (!p.silent) {
                setDialog({ title: 'EXPERIENCIA RECIBIDA', message: `Has recibido ${amt} PX base (ajustado por tu modificador de requisito principal).`, mode: 'alert' });
              }
            }
            break;
          }
          case 'GIVE_ITEM': {
            if (p.asCoinsMo) {
              const cType = (p.coinType as keyof CharacterState['coins']) || 'mo';
              setChar((prev) => ({
                ...prev,
                coins: { ...prev.coins, [cType]: (prev.coins[cType] || 0) + Number(p.asCoinsMo) },
              }));
            } else if (p.name) {
              const coinBundle = parseCoinBundle(String(p.name));
              if (coinBundle) {
                setChar((prev) => ({
                  ...prev,
                  coins: {
                    mp: (prev.coins.mp || 0) + (coinBundle.mp || 0),
                    mo: (prev.coins.mo || 0) + (coinBundle.mo || 0),
                    me: (prev.coins.me || 0) + (coinBundle.me || 0),
                    ml: (prev.coins.ml || 0) + (coinBundle.ml || 0),
                    mc: (prev.coins.mc || 0) + (coinBundle.mc || 0),
                  },
                }));
              } else {
                setChar((prev) => ({
                  ...prev,
                  equipment: [
                    ...prev.equipment,
                    { id: `eq_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name: p.name, weight: Number(p.weight) || 0, equipped: true },
                  ],
                }));
              }
            }
            break;
          }
          case 'TAKE_ITEM': {
            const idx = Number(p.index);
            if (!isNaN(idx)) {
              setChar((prev) => {
                const nextEq = prev.equipment.filter((_, i) => i !== idx);
                const san = sanitizeLightState({ ...prev, equipment: nextEq });
                return {
                  ...prev,
                  equipment: nextEq,
                  torchActive: san.torchActive,
                  torchTurns: san.torchTurns,
                  lanternActive: san.lanternActive,
                  lanternTurns: san.lanternTurns,
                };
              });
            }
            break;
          }
          case 'DM_APPLY_SHEET_EDIT': {
            const patch = p.patch as Partial<CharacterState> | undefined;
            if (patch && typeof patch === 'object') {
              setChar((prev) => {
                const nextEq = Array.isArray(patch.equipment) ? patch.equipment : prev.equipment;
                const merged: CharacterState = {
                  ...prev,
                  ...patch,
                  abilities: patch.abilities ? { ...prev.abilities, ...patch.abilities } : prev.abilities,
                  coins: patch.coins ? { ...prev.coins, ...patch.coins } : prev.coins,
                  equipment: nextEq,
                  spells: Array.isArray(patch.spells) ? patch.spells : prev.spells,
                  activeEffects: Array.isArray(patch.activeEffects) ? patch.activeEffects : prev.activeEffects,
                  hpHistory: patch.hpHistory ? { ...prev.hpHistory, ...patch.hpHistory } : prev.hpHistory,
                };
                const san = sanitizeLightState(merged);
                const next: CharacterState = {
                  ...merged,
                  torchActive: san.torchActive,
                  torchTurns: san.torchTurns,
                  lanternActive: san.lanternActive,
                  lanternTurns: san.lanternTurns,
                };
                if (next.hp > 0) setDeadDismissed(false);
                if (patch.selectedArmorName !== undefined) setSelectedArmorFilter(patch.selectedArmorName || 'none');
                if (patch.selectedMeleeName !== undefined) setSelectedMeleeName(patch.selectedMeleeName || '');
                if (patch.selectedMissileName !== undefined) setSelectedMissileName(patch.selectedMissileName || '');
                return next;
              });
              if (!p.silent) {
                setDialog({
                  title: 'FICHA ACTUALIZADA POR EL ÁRBITRO',
                  message: String(p.message || 'El Árbitro ha actualizado los datos de tu ficha.'),
                  mode: 'alert',
                });
              }
            }
            break;
          }
          case 'TIME_SYNC': {
            if (p.masterClock) setClock(p.masterClock);
            if (p.advanceByTurns) {
              applyLocalTimeEffects(p.advanceByTurns, true);
            }
            break;
          }
          case 'FORCE_SLEEP': {
            setSleepLockTurns(Math.max(0, Number(p.turns) || 0));
            break;
          }
          case 'SAVE_PROMPT': {
            if (p.promptId && p.combatantId) {
              setPendingSavePrompt({
                promptId: String(p.promptId),
                combatantId: String(p.combatantId),
                title: String(p.title || 'TIRADA DE SALVACIÓN'),
                sourceName: String(p.sourceName || 'Efecto en combate'),
                summary: String(p.summary || ''),
                saveType: (p.saveType as SaveCode) || 'H',
                saveMod: Number(p.saveMod) || 0,
              });
            }
            break;
          }
          case 'SAVE_PROMPT_CANCEL': {
            setPendingSavePrompt((prev) =>
              !prev || !p.promptId || prev.promptId === p.promptId ? null : prev
            );
            break;
          }
          case 'APPLY_EFFECT': {
            if (p.name) {
              const newEff: ActiveEffect = {
                id: p.id ? String(p.id) : `eff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                name: String(p.name),
                ac: Number(p.ac) || 0,
                atk: Number(p.atk) || 0,
                dmg: Number(p.dmg) || 0,
                save: Number(p.save) || 0,
                type: (p.type as 'buff' | 'debuff') || 'debuff',
                duration: p.duration !== undefined && p.duration !== null ? Number(p.duration) : null,
                unit: p.unit === 'turns' ? 'turns' : 'rounds',
                ...(typeof p.minAcAsc === 'number' ? { minAcAsc: p.minAcAsc } : {}),
                ...(p.note ? { note: String(p.note) } : {}),
                ...(p.dmgDice ? { dmgDice: String(p.dmgDice) } : {}),
              };
              setChar((prev) => ({
                ...prev,
                activeEffects: [...prev.activeEffects.filter((e) => e.name.toLowerCase() !== newEff.name.toLowerCase()), newEff],
              }));
            }
            break;
          }
          case 'REMOVE_EFFECT': {
            const removeId = p.id ? String(p.id) : '';
            const removeName = p.name ? String(p.name).toLowerCase() : '';
            if (removeId || removeName) {
              setChar((prev) => ({
                ...prev,
                activeEffects: prev.activeEffects.filter((e) => {
                  if (removeId && e.id === removeId) return false;
                  if (removeName && e.name.toLowerCase() === removeName) return false;
                  return true;
                }),
              }));
            }
            break;
          }
          case 'SESSION_PAUSE': {
            setPausedByDm(p.reason || 'Sesión en pausa por el Árbitro.');
            break;
          }
          case 'SESSION_RESUME': {
            setPausedByDm(null);
            break;
          }
          case 'TURN_CANCEL_ACK': {
            setHasConfirmedTurn(false);
            const curDecl = declaredIntentRef.current;
            if (curDecl?.type === 'spell' && curDecl.spellName) {
              setPlannedTacticalAction({ type: 'spell', spellName: curDecl.spellName });
            } else {
              setPlannedTacticalAction(null);
            }
            setSelectedTargetId(null);
            break;
          }
          case 'ROUND_END_ADVANCE': {
            const rounds = Number(p.rounds) || 1;
            setChar((prev) => {
              const nextEffects: ActiveEffect[] = [];
              for (const eff of prev.activeEffects) {
                if (eff.unit === 'rounds' && eff.duration !== null) {
                  const rem = eff.duration - rounds;
                  if (rem > 0) nextEffects.push({ ...eff, duration: rem });
                } else {
                  nextEffects.push(eff);
                }
              }
              return { ...prev, activeEffects: nextEffects };
            });
            break;
          }
          case 'SPELL_CAST_CONFIRMED':
          case 'SPELL_INTERRUPTED': {
            const spName = String(p.spellName || '').trim().toLowerCase();
            if (spName) {
              setChar((prev) => {
                let marked = false;
                return {
                  ...prev,
                  spells: prev.spells.map((s) => {
                    if (!marked && !s.spent && (s.displayName.toLowerCase() === spName || s.dbName.toLowerCase().includes(spName))) {
                      marked = true;
                      return { ...s, spent: true };
                    }
                    return s;
                  }),
                };
              });
            }
            if (env.type === 'SPELL_INTERRUPTED') {
              setDialog({
                title: '¡CONJURO INTERRUMPIDO!',
                message: `Recibiste daño o fallaste una salvación antes de actuar: "${p.spellName || 'tu conjuro'}" se ha perdido.`,
                mode: 'alert',
              });
            }
            break;
          }
          case 'MISSILE_FIRED': {
            setChar((prev) => {
              let nextEq = prev.equipment;
              const nextThrown = { ...prev.thrownUsed };
              if (p.reqAmmo) {
                nextEq = deductItemFromEquipment(nextEq, String(p.reqAmmo), 1);
              }
              if (p.thrownKey) {
                nextThrown[String(p.thrownKey)] = (nextThrown[String(p.thrownKey)] || 0) + 1;
              }
              return { ...prev, equipment: nextEq, thrownUsed: nextThrown };
            });
            break;
          }
          case 'PC_DEATH': {
            setDeadDismissed(false);
            setChar((prev) => ({ ...prev, hp: 0 }));
            break;
          }
          case 'PC_FLED': {
            setCombatMapDismissed(true);
            setShowIntentModal(false);
            setDeclaredIntent(null);
            setPlannedTacticalAction(null);
            setHasConfirmedTurn(false);
            setSelectedTargetId(null);
            enqueueDramaticBanner({
              kind: 'victory',
              title: '¡HAS HUIDO!',
              subtitle: 'Has logrado escapar con vida de la escena del combate.',
              durationMs: 3200,
            });
            break;
          }
          case 'PC_REVIVED': {
            setDeadDismissed(false);
            setForcedStatus(null);
            setChar((prev) => ({ ...prev, hp: Math.max(1, Number(p.newHp) || 1) }));
            break;
          }
          case 'PC_STATUS': {
            if (p.status === 'paralyzed' || p.status === 'petrified') {
              setForcedStatus({
                kind: p.status,
                text: p.status === 'petrified' ? 'Tu personaje ha sido petrificado.' : 'Tu personaje ha quedado paralizado.',
              });
            } else {
              setForcedStatus(null);
            }
            break;
          }
          case 'SYNC_SNIPPET': {
            const incomingSnippet = (p.snippet as CroppedSnippetView | null) || null;
            setSnippet(incomingSnippet);
            if (incomingSnippet?.dataUrl) {
              const key = getSnippetKey(incomingSnippet);
              setLastDmSnippet(incomingSnippet);
              if (key !== lastSnippetKeyRef.current) {
                lastSnippetKeyRef.current = key;
                setActiveCropKind('snippet');
                setCropViewerOpen(false);
                setCombatMapDismissed(false);
              }
            } else if (!combatActiveRef.current) {
              setCropViewerOpen(false);
            }
            break;
          }
          case 'MAP_EXPLORATION_VIEW': {
            if (p.dataUrl) {
              setLastExplorationMap({ title: p.title || 'PLANO DE LA ZONA', url: p.dataUrl });
              setActiveCropKind('exploration');
              setCropViewerOpen(true);
            }
            break;
          }
          case 'KICK': {
            clientRef.current?.destroy();
            clientRef.current = null;
            setConnStatus('disconnected');
            setCombatActive(false);
            setDialog({ title: 'DESCONECTADO', message: p.reason || 'El Árbitro ha cerrado tu conexión.', mode: 'alert' });
            break;
          }
          case 'PREGEN_TAKEN_REJECT': {
            clientRef.current?.destroy();
            clientRef.current = null;
            setConnStatus('disconnected');
            setCombatActive(false);
            const rejectedId = String(p.pregenId || '');
            const rejectedName = String(p.charName || charRef.current.name || 'este personaje');
            const takenList = Array.isArray(p.takenPregenIds)
              ? p.takenPregenIds.map(String)
              : rejectedId
                ? [rejectedId]
                : [];
            const targetRoom = String(p.roomCode || roomCode);
            if (onPregenTakenConflict) {
              onPregenTakenConflict({
                pregenId: rejectedId,
                charName: rejectedName,
                takenPregenIds: takenList,
                roomCode: targetRoom,
              });
            } else {
              setDialog({
                title: 'PERSONAJE YA ELEGIDO',
                message: `Otro jugador ya ha sincronizado con ${rejectedName} en la sala ${targetRoom}. Elige otro personaje distinto.`,
                mode: 'alert',
              });
            }
            break;
          }
          case 'TG_INVITE_REJECT': {
            clientRef.current?.destroy();
            clientRef.current = null;
            setConnStatus('disconnected');
            setCombatActive(false);
            setDialog({
              title: 'ACCESO RESTRINGIDO',
              message: String(p.message || 'Esta mesa solo permite la entrada a @usuarios invitados por el Árbitro.'),
              mode: 'alert',
            });
            break;
          }
        }
  };

  const startDevSimulation = (preset?: SimPresetId) => {
    if (clientRef.current) {
      clientRef.current.destroy();
      clientRef.current = null;
    }
    const curChar = charRef.current;
    if (!simActive) {
      preSimHpRef.current = curChar.hp > 0 ? curChar.hp : Math.max(1, curChar.maxHp || 1);
    }
    const isRestart = simActive || curChar.hp <= 0;
    const restoredHp = isRestart
      ? Math.max(1, preSimHpRef.current || curChar.maxHp || 1)
      : curChar.hp;
    const simChar: CharacterState = {
      ...curChar,
      hp: restoredHp,
      edition,
      selectedArmorName: selectedArmorFilter,
    };
    charRef.current = simChar;
    if (curChar.hp !== restoredHp) {
      setChar((prev) => ({ ...prev, hp: restoredHp }));
    }
    if (!simRef.current) {
      simRef.current = new PlayerDevSimulator(
        myPeerId,
        edition,
        (env) => handleHostMessageRef.current(env),
        (snap) => setSimStatus(snap)
      );
    } else {
      simRef.current.setEdition(edition);
    }
    simRef.current.setDeathsDoor(Boolean(houseRules2026.deathsDoor));
    if (dramaticTimerRef.current !== null) {
      window.clearTimeout(dramaticTimerRef.current);
      dramaticTimerRef.current = null;
    }
    dramaticQueueRef.current = [];
    setDramaticBanner(null);
    setDiceNarrative(null);
    setInitBanner(null);
    setTurnBanner(null);
    setDialog(null);
    setLootCorpseModal(null);
    setCombatMapDismissed(false);
    setShowIntentModal(false);
    setDeclaredIntent(null);
    setPlannedTacticalAction(null);
    setHasConfirmedTurn(false);
    setSelectedTargetId(null);
    setSimActive(true);
    setConnStatus('local_connected');
    setDeadDismissed(false);
    setForcedStatus(null);
    setPausedByDm(null);
    latestMyCombatantRef.current = null;
    simRef.current.start(simChar, preset);
  };

  const stopDevSimulation = () => {
    const savedHp = preSimHpRef.current;
    preSimHpRef.current = null;
    if (charRef.current.hp <= 0 && savedHp && savedHp > 0) {
      setChar((prev) => ({ ...prev, hp: savedHp }));
    }
    latestMyCombatantRef.current = null;
    setSimActive(false);
    setSimStatus(null);
    setSimLogOpen(false);
    setConnStatus('disconnected');
    setCombatActive(false);
    setCombatPhase('idle');
    setCombatants([]);
    setGroundItems([]);
    setShowIntentModal(false);
    setDeclaredIntent(null);
    setPlannedTacticalAction(null);
    setHasConfirmedTurn(false);
    setSelectedTargetId(null);
    setDeadDismissed(false);
    setForcedStatus(null);
  };

  const buildNetworkPayloadRef = useRef(buildNetworkPayload);
  buildNetworkPayloadRef.current = buildNetworkPayload;
  const handleHostMessageRef = useRef(handleHostMessage);
  handleHostMessageRef.current = handleHostMessage;

  useEffect(() => {
    const wasActive = prevCombatActiveRef.current;
    prevCombatActiveRef.current = combatActive;
    if (wasActive && !combatActive && !combatMapDismissed && !snippet?.dataUrl && lastDmSnippet?.dataUrl) {
      // Combat ended without an active map crop on board: keep the last DM snippet crop visible until closed
      setActiveCropKind('snippet');
      setCropViewerOpen(true);
    }
    if (!wasActive && combatActive) {
      setCombatMapDismissed(false);
      if (activeCropKind === 'snippet') {
        setCropViewerOpen(false);
      }
    }
  }, [combatActive, combatMapDismissed, snippet?.dataUrl, lastDmSnippet, activeCropKind]);

  const pullAsyncSnapshot = async (dmUser: string) => {
    const cleanDm = normalizeTelegramUsername(dmUser);
    if (!cleanDm) return;
    const tgId = telegramIdentityRef.current;
    const meUser = normalizeTelegramUsername(tgPlayerUsernameRef.current || tgId?.username);
    const res = await fetchAsyncTableState({
      dmUsername: cleanDm,
      playerUsername: meUser || undefined,
      initData: tgId?.initData,
    });
    if (!res.ok) {
      if (res.error && /invitad/i.test(res.error)) {
        handleHostMessageRef.current({
          type: 'TG_INVITE_REJECT',
          payload: { message: res.error },
        });
      }
      return;
    }
    setAsyncModeActive(true);
    asyncModeActiveRef.current = true;
    if (Array.isArray(res.feed)) {
      setAsyncFeed(res.feed);
    }
    if (res.snippet) {
      handleHostMessageRef.current({ type: 'SYNC_SNIPPET', payload: { snippet: res.snippet } });
    }
    if (res.syncState) {
      handleHostMessageRef.current({ type: 'SYNC_STATE', payload: res.syncState });
    }
    if (connStatusRef.current !== 'connected' && connStatusRef.current !== 'local_connected') {
      setConnStatusDetail(`Modo asíncrono activo · Mesa guardada de @${cleanDm}`);
    }
  };

  const connectToRoom = (targetRoom: string) => {
    if (simActive) {
      stopDevSimulation();
    }
    if (clientRef.current) {
      clientRef.current.destroy();
      clientRef.current = null;
    }
    const cleanRoom = targetRoom.trim() || 'MESA-OSE-01';
    setRoomCode(cleanRoom);
    roomCodeRef.current = cleanRoom;
    const tgDm = extractDmFromRoomCode(cleanRoom);
    setAsyncModeActive(Boolean(tgDm));
    asyncModeActiveRef.current = Boolean(tgDm);
    setSnippet(null);
    setCombatActive(false);
    setCombatPhase('idle');
    setCombatants([]);
    setGroundItems([]);
    setCombatMapDismissed(false);
    setCropViewerOpen(false);
    lastSnippetKeyRef.current = '';
    lastOpenedDeclRoundRef.current = 0;
    latestMyCombatantRef.current = null;
    setConnStatusDetail(`Conectando con mesa ${cleanRoom}...`);

    if (tgDm) {
      void pullAsyncSnapshot(tgDm).then(() => {
        // Also queue PLAYER_REGISTER so the DM sees the player even if offline right now
        const tgId = telegramIdentityRef.current;
        const meUser = normalizeTelegramUsername(tgPlayerUsernameRef.current || tgId?.username);
        void submitAsyncPlayerAction({
          dmUsername: tgDm,
          peerId: persistentClientIdRef.current || myPeerId,
          telegramUsername: meUser || undefined,
          initData: tgId?.initData,
          playerName: charRef.current.name || (meUser ? `@${meUser}` : 'Aventurero'),
          envelope: {
            type: 'PLAYER_REGISTER',
            payload: {
              ...buildNetworkPayloadRef.current(),
              clientPersistentId: persistentClientIdRef.current || myPeerId,
            },
          },
        });
      });
    }

    const client = new OSEP2PClient(cleanRoom, persistentClientIdRef.current || myPeerId, {
      onStatusChange: (status, detail) => {
        setConnStatus(status);
        if (detail !== undefined) setConnStatusDetail(detail);
      },
      onOpen: (actualPeerId) => {
        if (actualPeerId) setMyPeerId(actualPeerId);
        client.send({
          type: 'PLAYER_REGISTER',
          payload: {
            ...buildNetworkPayloadRef.current(),
            clientPersistentId: persistentClientIdRef.current || myPeerId,
          },
        });
      },
      onClose: () => {
        // Mark disconnected for visual indicator, but keep local combat/crop state during transient mobile drops
        setConnStatus('disconnected');
        setConnStatusDetail('Conexión perdida, reintentando...');
      },
      onMessage: (env) => handleHostMessageRef.current(env),
    });
    clientRef.current = client;
  };

  const autoConnectRanRef = useRef<string | null>(null);
  useEffect(() => {
    if (isDmInspect) return;
    if (!devMode && autoConnectRoom && autoConnectRanRef.current !== autoConnectRoom) {
      autoConnectRanRef.current = autoConnectRoom;
      connectToRoom(autoConnectRoom);
      onAutoConnectConsumed?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoConnectRoom, devMode, isDmInspect]);

  useEffect(() => {
    if (isDmInspect) return;
    if (devMode && wizStep === -1 && !simStartedRef.current && !clientRef.current) {
      simStartedRef.current = true;
      startDevSimulation('mixed');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devMode, wizStep, isDmInspect]);

  useEffect(() => {
    if (!devMode) setDevSecretRoll(null);
  }, [devMode]);

  useEffect(() => {
    return () => {
      clientRef.current?.destroy();
    };
  }, []);

  // =========================================================================
  // TIME & EFFECTS ENGINE
  // =========================================================================
  const applyLocalTimeEffects = (turns: number, fromDM = false, alwaysOpenModal = false) => {
    const msgs: { cls: string; text: string }[] = [];
    const activeSpellSummaries: string[] = [];
    const prev = charRef.current;

    const nextEffects: ActiveEffect[] = [];
    for (const eff of prev.activeEffects) {
      if (eff.duration === null || eff.duration === undefined) {
        nextEffects.push(eff);
      } else if (eff.unit === 'rounds') {
        msgs.push({ cls: 'alert-msg-red', text: `El efecto "${eff.name}" ha expirado.` });
      } else {
        const rem = eff.duration - turns;
        if (rem > 0) {
          activeSpellSummaries.push(`${eff.name} (${rem} T)`);
          if (settings.earlyWarning && rem === 1) {
            msgs.push({ cls: 'alert-msg-yellow', text: `Tu efecto "${eff.name}" se agotará al final del próximo turno.` });
          }
          nextEffects.push({ ...eff, duration: rem });
        } else {
          msgs.push({ cls: 'alert-msg-red', text: `El efecto "${eff.name}" ha expirado.` });
        }
      }
    }

    const lightAdv = advanceLightResources({
      equipment: prev.equipment,
      torchActive: prev.torchActive,
      torchTurns: prev.torchTurns,
      lanternActive: prev.lanternActive,
      lanternTurns: prev.lanternTurns,
      turns,
      earlyWarning: settings.earlyWarning,
    });
    lightAdv.alerts.forEach((a) => msgs.push(a));

    const nextChar: CharacterState = {
      ...prev,
      activeEffects: nextEffects,
      equipment: lightAdv.equipment,
      torchActive: lightAdv.torchActive,
      torchTurns: lightAdv.torchTurns,
      lanternActive: lightAdv.lanternActive,
      lanternTurns: lightAdv.lanternTurns,
    };
    charRef.current = nextChar;
    setChar(nextChar);

    if (sleepLockTurns > 0) {
      setSleepLockTurns((s) => Math.max(0, s - turns));
    }

    if (encInfo.overburdened) {
      msgs.unshift({ cls: 'alert-msg-red', text: '¡SOBRECARGA EXTREMA! Tu peso supera las 1600 mo. Tu movimiento es 0 y no puedes avanzar.' });
    }

    if (!fromDM) {
      const nextFatigue = clock.fatigue + turns;
      let nextEnc = clock.encounterCounter + turns;
      if (nextFatigue === 5 && settings.earlyWarning) {
        msgs.push({ cls: 'alert-msg-yellow', text: 'Turno 5/6: recuerda descansar en el turno 6 para evitar penalizaciones (-1 Atq/Daño).' });
      }
      if (nextFatigue >= 6) {
        msgs.push({ cls: 'alert-msg-red', text: '¡FATIGA CRÍTICA (6/6)! El grupo debe descansar un turno o sufrir -1 a Ataque y Daño.' });
      }
      if (settings.encounterFreq > 0 && nextEnc >= settings.encounterFreq) {
        nextEnc = 0;
        msgs.push({ cls: 'alert-msg-grey', text: `Toca Chequeo de Encuentros Aleatorios (cada ${settings.encounterFreq} turnos).` });
      }

      setClock((prev) => {
        let m = prev.minute + turns * 10;
        let h = prev.hour + Math.floor(m / 60);
        m = m % 60;
        const d = prev.day + Math.floor(h / 24);
        h = h % 24;
        return { ...prev, day: d, hour: h, minute: m, fatigue: nextFatigue, encounterCounter: nextEnc };
      });
    }

    if (alwaysOpenModal || msgs.length > 0) {
      void activeSpellSummaries;
      setTurnAlertMessages(msgs);
      setShowTurnAlertModal(true);
    }
  };

  const handleShortRest = () => {
    setClock((prev) => {
      let m = prev.minute + 10;
      let h = prev.hour + Math.floor(m / 60);
      m = m % 60;
      const d = prev.day + Math.floor(h / 24);
      h = h % 24;
      return { ...prev, day: d, hour: h, minute: m, fatigue: 0 };
    });
    setShowTurnAlertModal(false);
  };

  // =========================================================================
  // DICE ROLLS (SHEET & FREE ROLLER)
  // =========================================================================
  const emitRoll = (narrative: Omit<DiceNarrative, 'id'>) => {
    const full: DiceNarrative = { ...narrative, id: `roll_${Date.now()}` };
    setDiceNarrative(full);
    if (isConnected && clientRef.current) {
      clientRef.current.send({ type: 'PLAYER_ROLL', payload: { ...full, charName: char.name || 'Jugador' } });
    }
  };

  const emitBlindRoll = (
    title: string,
    roll: number,
    target: number,
    success: boolean,
    breakdown: string,
    dice: DiceNarrative['dice']
  ) => {
    const maskedDice: DiceNarrative['dice'] = dice.map((d) => ({
      faces: d.faces,
      result: 0,
      displayText: '?',
      tone: 'neutral',
    }));
    const rollId = `blind_${Date.now()}`;
    const full: DiceNarrative = {
      id: rollId,
      title,
      breakdown: 'Tirada realizada en secreto. Solo el Árbitro ve el resultado.',
      finalResult: 'ENVIADA AL ÁRBITRO',
      statusType: 'neutral',
      dice: maskedDice,
      isSecret: true,
    };
    if (devMode) {
      const now = new Date();
      const hh = String(now.getHours()).padStart(2, '0');
      const mm = String(now.getMinutes()).padStart(2, '0');
      setDevSecretRoll({ id: rollId, title, breakdown, success, dice, time: `${hh}:${mm}` });
    } else {
      setDevSecretRoll(null);
    }
    setDiceNarrative(full);
    if (isConnected) {
      sendToHost({
        type: 'PLAYER_BLIND_ROLL',
        payload: { id: rollId, title, roll, target, success, breakdown, dice, charName: char.name || 'Jugador' },
      });
    }
  };

  const revealDevSecretRoll = () => {
    if (!devMode || !devSecretRoll) return;
    setDiceNarrative({
      id: `dev_rev_${devSecretRoll.id}_${Date.now()}`,
      title: `[DEV] RESULTADO REAL · ${devSecretRoll.title}`,
      breakdown: `${devSecretRoll.breakdown}\n(Realizada a las ${devSecretRoll.time} · Solo visible en Modo Dev)`,
      finalResult: devSecretRoll.success ? '¡ÉXITO!' : 'FALLO',
      statusType: devSecretRoll.success ? 'success' : 'failure',
      dice: devSecretRoll.dice,
      isSecret: false,
    });
  };

  const getAdventureSkillTarget = (sourceId: string): number => {
    if (sourceId === 'skill-aa-val') return Math.max(1, 2 + OSE.gM(effAbilities.fue));
    if (sourceId === 'skill-et-val' || sourceId === 'skill-dc-val') {
      return char.charClass === 'enano' || (edition === '2026' && ['enano', 'duergar', 'gnomo', 'svirfneblin'].includes(activeRace)) ? 2 : 1;
    }
    if (sourceId === 'skill-cz-val') {
      return char.charClass === 'explorador' && edition === '2026' ? 2 : 1;
    }
    if (sourceId === 'skill-ep-val') {
      return ['enano', 'elfo', 'mediano'].includes(char.charClass) || (edition === '2026' && activeRace !== 'humano') ? 2 : 1;
    }
    if (sourceId === 'skill-es-val') {
      return char.charClass === 'elfo' || (edition === '2026' && ['elfo', 'semielfo', 'drow'].includes(activeRace)) ? 2 : 1;
    }
    return 1;
  };

  const checkMissileReadiness = (weapon: typeof activeMissileWeapon, onReady: () => void) => {
    if (!weapon || weapon.dmg === '0' || weapon.availableCount <= 0) {
      setDialog({
        title: 'SIN ARMAS A DISTANCIA',
        message: 'No tienes ningún arma de proyectiles o arrojadiza equipada en el inventario para atacar a distancia.',
        mode: 'alert',
      });
      return;
    }
    if (weapon.reqAmmo) {
      const left = getItemCountInInventory(char.equipment, weapon.reqAmmo);
      if (left <= 0) {
        const niceMap: Record<string, string> = {
          flecha: 'flechas',
          'flecha de plata': 'flechas con punta de plata',
          virote: 'saetas',
          piedra: 'piedras de honda',
          dardo: 'dardos',
        };
        const nice = niceMap[weapon.reqAmmo] || weapon.reqAmmo;
        setDialog({
          title: 'SIN MUNICIÓN',
          message: `No te quedan ${nice} en el inventario para disparar esta arma.`,
          mode: 'alert',
        });
        return;
      }
      if ((weapon.reqAmmo === 'flecha' || weapon.reqAmmo === 'flecha de plata') && !hasItemInInventory(char.equipment, 'carcaj')) {
        setDialog({
          title: 'FALTA CARCAJ',
          message:
            'No tienes un Carcaj para recargar ágilmente en medio de un combate.\n\n¿Estás disparando con preparación previa (ej. francotirador desde un tejado, emboscada)?',
          mode: 'confirm',
          onConfirm: onReady,
        });
        return;
      }
      if (weapon.reqAmmo === 'virote' && !hasItemInInventory(char.equipment, 'caja') && !hasItemInInventory(char.equipment, 'estuche')) {
        setDialog({
          title: 'FALTA CAJA DE SAETAS',
          message:
            'No tienes una Caja de virotes (estuche de saetas) para recargar en medio de un combate.\n\n¿Estás disparando con preparación previa (ej. ballesta apoyada y cargada)?',
          mode: 'confirm',
          onConfirm: onReady,
        });
        return;
      }
    }
    onReady();
  };

  const initSheetRoll = (task: { type: string; sourceId: string; title: string; useWisdom?: boolean; pct?: number; targetMorale?: number }) => {
    if (['attack', 'backstab', 'turn_undead'].includes(task.type) && isConnected && combatActive) {
      setDialog({
        title: 'COMBATE EN MESA',
        message:
          'Durante el combate de la mesa las acciones se declaran sobre el tablero: toca un objetivo para atacar' +
          (task.type === 'turn_undead'
            ? ', o declara Expulsar no muertos al inicio del asalto.'
            : task.type === 'backstab'
              ? ' y marca APUÑALAR si eres ladrón o asesino.'
              : '.'),
        mode: 'alert',
      });
      return;
    }

    if (task.type === 'attack' && task.sourceId === 'missile') {
      checkMissileReadiness(activeMissileWeapon, () => {
        setPreRollMod(0);
        setPreRollTask(task);
      });
      return;
    }

    setPreRollMod(0);
    setPreRollTask(task);
  };

  const executeSheetRoll = () => {
    if (!preRollTask) return;
    const mod = preRollMod;
    const task = preRollTask;
    setPreRollTask(null);

    if (task.type === 'stat') {
      const k = task.sourceId.replace('stat-', '') as keyof AbilityScores;
      const target = effAbilities[k] || 10;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const effRoll = d20 + mod;
      const ok = effRoll <= target;
      emitRoll({
        title: `Prueba de ${task.title}`,
        breakdown: `1d20 (${d20})${mod !== 0 ? ` ${OSE.fS(mod)}` : ''} = ${effRoll} vs ${target}`,
        finalResult: ok ? '¡ÉXITO!' : 'FALLO',
        statusType: ok ? 'success' : 'failure',
        dice: [{ faces: 20, result: d20 }],
      });
    } else if (task.type === 'save') {
      const idxMap: Record<string, number> = { 'save-m': 0, 'save-v': 1, 'save-p': 2, 'save-a': 3, 'save-h': 4 };
      const idx = idxMap[task.sourceId] ?? 0;
      const target = baseSaves[idx];
      const wisMod = task.useWisdom ? OSE.gM(effAbilities.sab) : 0;
      const totalMod = mod + wisMod + buffSave;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + totalMod;
      const ok = total >= target;
      emitRoll({
        title: task.title,
        breakdown: `1d20 (${d20})${totalMod !== 0 ? ` ${OSE.fS(totalMod)}` : ''} = ${total} vs ${target}+`,
        finalResult: ok ? '¡SALVADO!' : 'FALLO EN SALVACIÓN',
        statusType: ok ? 'success' : 'failure',
        dice: [{ faces: 20, result: d20 }],
      });
    } else if (task.type === 'attack' || task.type === 'backstab') {
      const isBackstab = task.type === 'backstab';
      const isMissile = !isBackstab && task.sourceId === 'missile';
      const weapon = isMissile ? activeMissileWeapon : activeMeleeWeapon;
      if (isMissile && (!weapon || weapon.dmg === '0' || weapon.availableCount <= 0)) {
        setDialog({ title: 'SIN ARMAS A DISTANCIA', message: 'No tienes ningún arma a distancia equipada.', mode: 'alert' });
        return;
      }

      const backstabBonus = isBackstab ? 4 : 0;
      const baseB = isMissile ? missileBonus : meleeBonus;
      const totalB = baseB + mod + backstabBonus;
      const d20 = Math.floor(Math.random() * 20) + 1;
      const total = d20 + totalB;

      // Consume Golpear weapon buff if active on selected melee weapon
      const wNameLower = (weapon?.name || '').toLowerCase();
      const activeStrike = !isMissile
        ? char.activeEffects.find(
            (e) =>
              e.dmgDice &&
              (!e.weapon || wNameLower.includes(e.weapon.toLowerCase()) || e.name.toLowerCase().includes(wNameLower))
          )
        : undefined;
      let strikeRoll = 0;
      if (activeStrike) {
        strikeRoll = Math.floor(Math.random() * 6) + 1;
      }

      const dmgFormula = weapon?.dmg || (isMissile ? '0' : '1d2');
      const dmgRoll = dmgFormula !== '0' ? rollDiceFormula(dmgFormula) : { total: 0, rolls: [], faces: 6, modifier: 0 };
      const wBonus = weapon?.bonus || 0;
      const wExtraDmg = weapon?.extraDmg || 0;
      const dmgMod = (isMissile ? 0 : OSE.gM(effAbilities.fue)) + buffDmg + fatiguePenalty + wBonus + wExtraDmg + strikeRoll;
      const baseDmg = dmgFormula !== '0' ? Math.max(1, dmgRoll.total + dmgMod) : 0;
      const bsMult = isBackstab ? parseInt((OSE.thief[Math.min(14, Math.max(1, char.level))]?.bs || 'x2').replace(/\D/g, ''), 10) || 2 : 1;
      const finalDmg = baseDmg * bsMult;

      // Track thrown weapons or deduct ammo on sheet rolls
      let consumptionNote = '';
      if (isMissile && weapon) {
        if (weapon.isThrown && weapon.thrownKey) {
          const tKey = weapon.thrownKey;
          setChar((prev) => ({
            ...prev,
            thrownUsed: { ...prev.thrownUsed, [tKey]: (prev.thrownUsed[tKey] || 0) + 1 },
          }));
          consumptionNote = ' · Arma arrojada (en el suelo)';
        } else if (weapon.reqAmmo) {
          const ammoKw = weapon.reqAmmo;
          setChar((prev) => ({
            ...prev,
            equipment: deductItemFromEquipment(prev.equipment, ammoKw, 1),
          }));
          consumptionNote = ` · -1 ${ammoKw}`;
        }
      }

      if (activeStrike) {
        setChar((prev) => ({
          ...prev,
          activeEffects: prev.activeEffects.filter((e) => e.id !== activeStrike.id),
        }));
      }

      const hitDesc =
        char.acSystem === 'asc'
          ? `Impacta CAA ${total} (CAD ${combatInfo.g - total})`
          : `Impacta CAD ${combatInfo.g - total} (CAA ${total})`;

      const diceList: DiceNarrative['dice'] =
        d20 === 1
          ? [{ faces: 20, result: d20 }]
          : [
              { faces: 20, result: d20 },
              ...dmgRoll.rolls.map((r) => ({ faces: dmgRoll.faces, result: r })),
              ...(activeStrike ? [{ faces: 6, result: strikeRoll }] : []),
            ];

      emitRoll({
        title: isBackstab ? `¡Apuñalar por la Espalda! (${weapon?.name || 'C. a C.'})` : `${task.title}${weapon ? ` (${weapon.name})` : ''}`,
        breakdown:
          `1d20 (${d20}) ${OSE.fS(totalB)} = ${total}` +
          (d20 !== 1 ? ` · Daño (${dmgFormula}${dmgMod ? OSE.fS(dmgMod) : ''}${bsMult > 1 ? ` ×${bsMult}` : ''}): ${finalDmg}` : ' · Ataque fallido') +
          (activeStrike ? ` · Golpear +${strikeRoll} (consumido)` : '') +
          consumptionNote,
        finalResult:
          d20 === 20
            ? `¡CRÍTICO! ${hitDesc} · ${finalDmg} daño`
            : d20 === 1
              ? '¡PIFIA (1 NATURAL)!'
              : `${hitDesc} · ${finalDmg} daño`,
        statusType: d20 === 1 ? 'failure' : 'success',
        dice: diceList,
      });
    } else if (task.type === 'initiative' || task.type === 'surprise') {
      const d6 = Math.floor(Math.random() * 6) + 1;
      const dexM = task.type === 'initiative' && initDexMod ? OSE.gM(effAbilities.des) : 0;
      const total = d6 + mod + dexM;
      emitRoll({
        title: task.title,
        breakdown: `1d6 (${d6})${mod + dexM !== 0 ? ` ${OSE.fS(mod + dexM)}` : ''}`,
        finalResult: task.type === 'surprise' ? (total <= 2 ? `¡SORPRENDIDO (${total})!` : `NO SORPRENDIDO (${total})`) : `INICIATIVA: ${total}`,
        statusType: task.type === 'surprise' ? (total <= 2 ? 'failure' : 'success') : 'neutral',
        dice: [{ faces: 6, result: d6 }],
      });
    } else if (task.type === 'skill') {
      const d6 = Math.floor(Math.random() * 6) + 1;
      const target = getAdventureSkillTarget(task.sourceId) + mod;
      const ok = d6 <= target;
      if (isConnected && isAdventureSkillSecret(task.sourceId)) {
        emitBlindRoll(task.title, d6, target, ok, `1d6 (${d6}) vs ${target}-en-6`, [{ faces: 6, result: d6 }]);
      } else {
        emitRoll({
          title: `Habilidad: ${task.title}`,
          breakdown: `1d6 (${d6}) vs ${target}-en-6`,
          finalResult: ok ? '¡ÉXITO!' : 'FALLO',
          statusType: ok ? 'success' : 'failure',
          dice: [{ faces: 6, result: d6 }],
        });
      }
    } else if (task.type === 'thief') {
      const thRow = OSE.thief[Math.min(14, Math.max(1, char.level))]!;
      const mapKey: Record<string, number> = {
        'thief-ac': thRow.ac,
        'thief-et': thRow.et,
        'thief-rb': thRow.rb,
        'thief-ms': thRow.ms,
        'thief-es': thRow.es,
        'thief-em': thRow.em,
        'thief-er': thRow.er,
      };
      const pctTarget = task.pct ?? mapKey[task.sourceId] ?? 15;
      const tens = Math.floor(Math.random() * 10);
      const units = Math.floor(Math.random() * 10);
      const roll100 = tens === 0 && units === 0 ? 100 : tens * 10 + units;
      const effRoll = roll100 + mod;
      const ok = effRoll <= pctTarget;
      const dice: DiceNarrative['dice'] = [
        { faces: 10, result: tens },
        { faces: 10, result: units },
      ];
      if (isConnected && isThiefSkillSecret(task.sourceId)) {
        emitBlindRoll(task.title, effRoll, pctTarget, ok, `d100 (${roll100}%)${mod ? ` ${OSE.fS(mod)}` : ''} = ${effRoll}% vs ${pctTarget}%`, dice);
      } else {
        emitRoll({
          title: task.title,
          breakdown: `d100 (${roll100}%)${mod ? ` ${OSE.fS(mod)}` : ''} = ${effRoll}% vs ${pctTarget}%`,
          finalResult: ok ? '¡ÉXITO!' : 'FALLO',
          statusType: ok ? 'success' : 'failure',
          dice,
        });
      }
    } else if (task.type === 'specialist_skill') {
      const pctTarget = task.pct || 50;
      const tens = Math.floor(Math.random() * 10);
      const units = Math.floor(Math.random() * 10);
      const roll100 = tens === 0 && units === 0 ? 100 : tens * 10 + units;
      const effRoll = roll100 + mod;
      const ok = effRoll <= pctTarget;
      const dice: DiceNarrative['dice'] = [
        { faces: 10, result: tens },
        { faces: 10, result: units },
      ];
      if (isConnected && isSpecialistSkillSecret(task.title)) {
        emitBlindRoll(task.title, effRoll, pctTarget, ok, `d100 (${roll100}%)${mod ? ` ${OSE.fS(mod)}` : ''} = ${effRoll}% vs ${pctTarget}%`, dice);
      } else {
        emitRoll({
          title: task.title,
          breakdown: `d100 (${roll100}%)${mod ? ` ${OSE.fS(mod)}` : ''} vs ${pctTarget}%`,
          finalResult: ok ? '¡ÉXITO!' : 'FALLO',
          statusType: ok ? 'success' : 'failure',
          dice,
        });
      }
    } else if (task.type === 'turn_undead') {
      const d1 = Math.floor(Math.random() * 6) + 1;
      const d2 = Math.floor(Math.random() * 6) + 1;
      const total = d1 + d2 + mod;
      const effectiveLv = Math.min(11, Math.max(1, char.charClass === 'paladin' ? Math.max(1, char.level - 2) : char.level));
      const row = OSE.tUndead[effectiveLv] || [];
      const names = ['Esqueletos', 'Zombis', 'Necrófagos', 'Espectros', 'Apariciones', 'Momias', 'Albedos', 'Vampiros'];
      const turned: string[] = [];
      const destroyed: string[] = [];
      row.forEach((v, i) => {
        if (v === 'D') destroyed.push(names[i]);
        else if (v === 'E') turned.push(names[i]);
        else if (v !== '—' && total >= parseInt(v, 10)) turned.push(names[i]);
      });
      const summary = [
        destroyed.length ? `Destruye: ${destroyed.join(', ')}` : '',
        turned.length ? `Expulsa: ${turned.join(', ')}` : '',
      ]
        .filter(Boolean)
        .join(' · ');
      emitRoll({
        title: `Expulsar Muertos${char.charClass === 'paladin' ? ' (Paladín)' : ''} (2d6)`,
        breakdown: `2d6 (${d1}+${d2})${mod !== 0 ? ` ${OSE.fS(mod)}` : ''} = ${total}${summary ? ` · ${summary}` : ''}`,
        finalResult: summary ? `RESULTADO: ${total}` : `FALLO (${total})`,
        statusType: summary ? 'success' : 'failure',
        dice: [
          { faces: 6, result: d1 },
          { faces: 6, result: d2 },
        ],
      });
    } else if (task.type === 'morale_check') {
      const d1 = Math.floor(Math.random() * 6) + 1;
      const d2 = Math.floor(Math.random() * 6) + 1;
      const total = d1 + d2 + mod;
      const target = task.targetMorale ?? 7;
      const ok = total <= target;
      emitRoll({
        title: task.title,
        breakdown: `2d6 (${d1}+${d2})${mod !== 0 ? ` ${OSE.fS(mod)}` : ''} = ${total} vs Moral ${target}`,
        finalResult: ok ? '¡PASA EL CHEQUEO!' : '¡FALLA LA MORAL!',
        statusType: ok ? 'success' : 'failure',
        dice: [
          { faces: 6, result: d1 },
          { faces: 6, result: d2 },
        ],
      });
    } else if (task.type === 'custom_spell') {
      const r = rollDiceFormula(preRollFormula);
      emitRoll({
        title: task.title,
        breakdown: `Fórmula ${preRollFormula}: [${r.rolls.join(', ')}]${r.modifier ? OSE.fS(r.modifier) : ''}`,
        finalResult: `TOTAL: ${r.total}`,
        statusType: 'neutral',
        dice: r.rolls.map((x) => ({ faces: r.faces, result: x })),
      });
    }
  };

  // =========================================================================
  // COMBAT PLAYER INTERACTIONS
  // =========================================================================
  const isMySideTurn = Boolean(
    effectiveCombatActive &&
      myCombatant &&
      !myCombatant.isDead &&
      !myCombatant.isAsleep &&
      !myCombatant.isParalyzed &&
      !myCombatant.isPetrified &&
      activeSide === 'pcs' &&
      (combatPhase === 'side1_input' || combatPhase === 'side2_input')
  );

  const canMoveNow = Boolean(
    isMySideTurn &&
      !hasConfirmedTurn &&
      (!declaredIntent || declaredIntent.type === 'attack' || declaredIntent.type === 'retreat' || declaredIntent.type === 'flee') &&
      myCombatant?.plannedAction?.type !== 'spell' &&
      myCombatant?.plannedAction?.type !== 'turn_undead'
  );

  const canMoveFreelyOutOfCombat = Boolean(
    !effectiveCombatActive &&
      !hasEscapedScene &&
      myCombatant &&
      !myCombatant.isDead &&
      !myCombatant.hasFled &&
      myCombatant.hp > 0 &&
      !myCombatant.isAsleep &&
      !myCombatant.isParalyzed &&
      !myCombatant.isPetrified
  );

  const isAutoDeclaredAction = declaredIntent?.type === 'turn_undead';

  // Auto-prompt target selection on player's turn ONLY when the declared spell requires a target
  useEffect(() => {
    if (!effectiveCombatActive || !isMySideTurn || hasConfirmedTurn || diceNarrative || initBanner) return;
    if (declaredIntent?.type !== 'spell' || !declaredIntent.spellName) return;
    if (plannedTacticalAction?.targetId) return;

    const req = getSpellTargetRequirement(declaredIntent.spellName);
    if (req === 'none') return;

    const turnKey = `${roundNumber}-${combatPhase}-${activeSide}-${declaredIntent.spellName}`;
    if (lastPromptedSpellTurnRef.current === turnKey) return;

    const hasCandidates = combatants.some((c) => {
      if (c.isDead || c.hasFled || c.hp <= 0) return false;
      if (!c.isPc && !c.isNpcAlly && !c.isRevealed) return false;
      if (req === 'ally') return c.isPc || Boolean(c.isNpcAlly);
      if (req === 'any') return true;
      return !c.isPc && !c.isNpcAlly;
    });
    if (!hasCandidates) return;

    lastPromptedSpellTurnRef.current = turnKey;
    setPendingDeclSpell({ spellName: declaredIntent.spellName, targetMode: req });
    setShowPrepSpellModal(true);
  }, [
    effectiveCombatActive,
    isMySideTurn,
    hasConfirmedTurn,
    diceNarrative,
    initBanner,
    declaredIntent,
    plannedTacticalAction?.targetId,
    roundNumber,
    combatPhase,
    activeSide,
    combatants,
  ]);

  const commitDeclaredSpell = (spellDisplayName: string, target?: { id: string; name: string } | null) => {
    const decl: CombatDeclaration = {
      type: 'spell',
      spellName: spellDisplayName,
      charName: char.name || 'PJ',
      targetId: target?.id || null,
      targetName: target?.name,
    };
    setDeclaredIntent(decl);
    setPlannedTacticalAction({
      type: 'spell',
      spellName: spellDisplayName,
      targetId: target?.id || null,
      targetName: target?.name,
    });
    setHasConfirmedTurn(false);
    setPendingDeclSpell(null);
    setShowPrepSpellModal(false);
    if (simActive || clientRef.current) {
      sendToHost({ type: 'COMBAT_DECLARATION', payload: { declaration: decl } });
    }
  };

  const handleIntentChoice = (type: CombatDeclaration['type']) => {
    if (type === 'spell') {
      setPendingDeclSpell(null);
      setShowIntentModal(false);
      setShowPrepSpellModal(true);
      return;
    }
    if (type === 'turn_undead') {
      const effectiveTurnLv = char.charClass === 'paladin' ? Math.max(1, char.level - 2) : char.level;
      const turnTable = OSE.tUndead[Math.min(11, Math.max(1, effectiveTurnLv))] || undefined;
      const decl: CombatDeclaration = {
        type: 'turn_undead',
        charName: char.name || 'PJ',
        clericLevel: effectiveTurnLv,
        turnTable,
      };
      setDeclaredIntent(decl);
      setPlannedTacticalAction({
        type: 'turn_undead',
        clericLevel: effectiveTurnLv,
        turnTable,
      });
      setHasConfirmedTurn(true);
      setShowIntentModal(false);
      if (simActive || clientRef.current) {
        sendToHost({ type: 'COMBAT_DECLARATION', payload: { declaration: decl } });
      }
      return;
    }
    const decl: CombatDeclaration = { type, charName: char.name || 'PJ' };
    setDeclaredIntent(decl);
    setShowIntentModal(false);
    if (simActive || clientRef.current) {
      sendToHost({ type: 'COMBAT_DECLARATION', payload: { declaration: decl } });
    }
  };

  const handleChooseDeclaredSpell = (spellDisplayName: string) => {
    commitDeclaredSpell(spellDisplayName, null);
  };

  const promptLootCorpse = (corpse: Combatant) => {
    if (!simActive && (!isConnected || !clientRef.current)) return;
    if (corpse.isPc || corpse.isNpcAlly || !corpse.isDead || corpse.isFleeing || corpse.hasFled) return;
    if (myCombatant) {
      if (myCombatant.isDead || myCombatant.hp <= 0) {
        setDialog({ title: 'PERSONAJE ABATIDO', message: 'No puedes saquear mientras estés abatido.', mode: 'alert' });
        return;
      }
      if (effectiveCombatActive) {
        const livingEnemiesCount = combatants.filter((c) => !c.isPc && !c.isNpcAlly && c.hp > 0 && !c.isDead && !c.isFleeing && !c.hasFled).length;
        if (livingEnemiesCount > 0 && activeSide !== 'pcs' && !roundIsSimultaneous) {
          setDialog({ title: 'NO ES TU TURNO', message: 'Solo puedes saquear cadáveres durante el turno de los aventureros en combate.', mode: 'alert' });
          return;
        }
        if (hasConfirmedTurn || myCombatant.hasActed) {
          setDialog({ title: 'ACCIÓN YA REALIZADA', message: 'Ya has realizado o confirmado tu acción en este asalto. Saquear un cadáver consume todo tu turno de combate.', mode: 'alert' });
          return;
        }
      }
      const feet = getFootprintChebyshevFeet(myCombatant, corpse, gridCalibration);
      const lootRange = Math.max(5, gridCalibration.scaleFeet || 10);
      if (feet > lootRange) {
        setDialog({
          title: 'DEMASIADO LEJOS',
          message: `Estás a ${feet}’ de ${corpse.name}. Acércate a distancia cuerpo a cuerpo (${lootRange}’ o menos) para saquearlo.`,
          mode: 'alert',
        });
        return;
      }
    }
    const items = (corpse.lootItems || [])
      .filter((it) => Boolean(it?.name))
      .map((it) => ({ name: it.name, weight: Number(it.weight) || 0, checked: true }));
    setLootCorpseModal({ corpseId: corpse.id, corpseName: corpse.name, items });
  };

  const handleSelectTarget = (targetId: string) => {
    setSelectedTargetId(targetId);
    const target = combatants.find((c) => c.id === targetId);
    if (!target) return;
    if (target.isDead && !target.isPc && !target.isNpcAlly) {
      if (target.isFleeing || target.hasFled) return;
      promptLootCorpse(target);
      return;
    }
    if (!isMySideTurn || hasConfirmedTurn) return;
    if (target.isDead || target.hasFled) return;

    if (declaredIntent?.type === 'turn_undead') {
      return;
    }

    // Declared spell: allow selecting valid target if the spell uses one; movement remains locked
    if (declaredIntent?.type === 'spell') {
      const spName = declaredIntent.spellName || plannedTacticalAction?.spellName || 'Conjuro';
      const req = getSpellTargetRequirement(spName);
      if (req === 'none') return;
      const valid =
        req === 'ally'
          ? Boolean(target.isPc || target.isNpcAlly)
          : req === 'any'
            ? Boolean(target.isPc || target.isNpcAlly || target.isRevealed)
            : Boolean(!target.isPc && !target.isNpcAlly && target.isRevealed);
      if (!valid) return;
      const nextAction: PlannedAction = {
        type: 'spell',
        spellName: spName,
        targetId: target.id,
        targetName: target.name,
        targetLockedAt: Date.now(),
      };
      setPlannedTacticalAction(nextAction);
      if (simActive || clientRef.current) {
        sendToHost({ type: 'TACTICAL_TARGET_PREVIEW', payload: { action: nextAction } });
      }
      return;
    }

    // Cannot attack while declaring defensive retreat or flee (OSE)
    if (declaredIntent?.type === 'retreat' || declaredIntent?.type === 'flee') {
      setDialog({
        title: declaredIntent.type === 'retreat' ? 'RETIRADA DEFENSIVA' : 'HUIDA',
        message: 'En OSE no puedes atacar durante una retirada o huida. Solo puedes moverte y pulsar "Confirmar turno".',
        mode: 'alert',
      });
      return;
    }

    // Stabilize dying ally (automatic full-turn action when adjacent, no roll)
    if (
      target.isPc &&
      !target.isDead &&
      (target.isAtDeathsDoor || (houseRules2026.deathsDoor && target.hp <= 0 && target.hp > -10)) &&
      target.id !== myCombatant?.id &&
      target.peerId !== myPeerId
    ) {
      if (target.isStabilized) {
        setDialog({
          title: 'YA ESTABILIZADO',
          message: `${target.name} ya está estabilizado y no sigue desangrándose. Necesita curación mágica o descanso para recuperar consciencia.`,
          mode: 'alert',
        });
        return;
      }
      const selfPos = myCombatant || { x: 0, y: 0, gridSize: 1 };
      const distFeet = getFootprintChebyshevFeet(selfPos, target, gridCalibration);
      const meleeReachFt = (gridCalibration.scaleFeet || 10) * 1.5;
      if (distFeet > meleeReachFt) {
        setDialog({
          title: 'DEMASIADO LEJOS',
          message: `Acércate junto a la ficha de ${target.name} para gastar tu turno en estabilizarlo (distancia actual: ${distFeet}’).`,
          mode: 'alert',
        });
        return;
      }
      const nextAction: PlannedAction = {
        type: 'stabilize',
        weaponName: 'Estabilizar (automático)',
        targetId: target.id,
        targetName: target.name,
        targetLockedAt: Date.now(),
      };
      setPlannedTacticalAction(nextAction);
      if (simActive || clientRef.current) {
        sendToHost({ type: 'TACTICAL_TARGET_PREVIEW', payload: { action: nextAction } });
      }
      setDialog({
        title: 'ESTABILIZAR COMPAÑERO',
        message: `Vas a gastar tu turno junto a ${target.name} para estabilizarlo automáticamente (sin tirada). Pulsa "Confirmar turno" para completar la acción.`,
        mode: 'alert',
      });
      return;
    }

    // Attack planning
    if (target.isPc || target.isNpcAlly) return;
    const selfPos = myCombatant || { x: 0, y: 0, gridSize: 1 };
    const distFeet = getFootprintChebyshevFeet(selfPos, target, gridCalibration);
    const meleeReachFt = (gridCalibration.scaleFeet || 10) * 1.5;

    const isMissile = tacticalWeaponMode === 'missile' || distFeet > meleeReachFt;
    const weapon = isMissile ? activeMissileWeapon : activeMeleeWeapon;
    if (!weapon) {
      setDialog({ title: 'SIN ARMA', message: 'No tienes un arma a distancia equipada para atacar a esa distancia.', mode: 'alert' });
      return;
    }

    const rInfo = isMissile ? getWeaponRangeMod(weapon.name, distFeet) : { mod: 0, label: 'Cuerpo a cuerpo' };
    if (isMissile && rInfo.mod === null) {
      setDialog({ title: 'FUERA DE ALCANCE', message: `${weapon.name}: ${rInfo.label} (Distancia actual: ${distFeet}’).`, mode: 'alert' });
      return;
    }

    const commitPlanned = () => {
      const baseAtk = isMissile ? missileBonus : meleeBonus;
      const canBackstab = (char.charClass === 'ladron' || char.charClass === 'asesino') && !isMissile;
      const backstabBonus = useBackstab && canBackstab ? 4 : 0;
      const mult = useBackstab && canBackstab ? OSE.thief[Math.min(14, char.level)]?.bs || 'x2' : null;
      const flankBonus = !useBackstab && useFlank && edition === '2026' && houseRules2026.flankBonus2 && !isMissile ? 2 : 0;
      const dmgFormula = mult ? `${weapon.dmg} (${mult})` : weapon.dmg;

      const nextAction: PlannedAction = {
        type: isMissile ? 'missile' : 'melee',
        weaponName: weapon.name,
        targetId: target.id,
        targetName: target.name,
        targetLockedAt: Date.now(),
        dmgFormula,
        ba: baseAtk + (rInfo.mod || 0) + backstabBonus + flankBonus,
        count: 1,
        rangeMod: rInfo.mod || 0,
        rangeLabel: flankBonus > 0 ? `${rInfo.label} · Espalda (+2)` : rInfo.label,
        isSlowWeapon: weapon.isSlow,
        backstab: Boolean(mult),
        flankAttack: flankBonus > 0,
        reqAmmo: weapon.reqAmmo,
        thrownKey: weapon.isThrown ? weapon.thrownKey || weapon.name : null,
      };
      setPlannedTacticalAction(nextAction);
      if (simActive || clientRef.current) {
        sendToHost({ type: 'TACTICAL_TARGET_PREVIEW', payload: { action: nextAction } });
      }
    };

    if (isMissile) {
      checkMissileReadiness(weapon, commitPlanned);
    } else {
      commitPlanned();
    }
  };

  const confirmTacticalTurn = () => {
    if (!isMySideTurn || hasConfirmedTurn) return;
    if (declaredIntent?.type === 'spell' && declaredIntent.spellName) {
      const req = getSpellTargetRequirement(declaredIntent.spellName);
      if (req !== 'none' && !plannedTacticalAction?.targetId) {
        const hasCandidates = combatants.some((c) => {
          if (c.isDead || c.hasFled || c.hp <= 0) return false;
          if (!c.isPc && !c.isNpcAlly && !c.isRevealed) return false;
          if (req === 'ally') return c.isPc || Boolean(c.isNpcAlly);
          if (req === 'any') return true;
          return !c.isPc && !c.isNpcAlly;
        });
        if (hasCandidates) {
          setPendingDeclSpell({ spellName: declaredIntent.spellName, targetMode: req });
          setShowPrepSpellModal(true);
          return;
        }
      }
    }
    setHasConfirmedTurn(true);
    let actionToSend = plannedTacticalAction;
    if (!actionToSend && declaredIntent?.type === 'retreat') {
      actionToSend = { type: 'retreat' };
    } else if (!actionToSend && declaredIntent?.type === 'flee') {
      actionToSend = { type: 'flee' };
    } else if (!actionToSend && declaredIntent?.type === 'spell' && declaredIntent.spellName) {
      actionToSend = { type: 'spell', spellName: declaredIntent.spellName };
    } else if (!actionToSend && declaredIntent?.type === 'turn_undead') {
      const effectiveTurnLv = char.charClass === 'paladin' ? Math.max(1, char.level - 2) : char.level;
      actionToSend = {
        type: 'turn_undead',
        clericLevel: effectiveTurnLv,
        turnTable: OSE.tUndead[Math.min(11, Math.max(1, effectiveTurnLv))] || undefined,
      };
    }

    if (simActive || clientRef.current) {
      sendToHost({ type: 'TACTICAL_END_TURN', payload: { action: actionToSend, charName: char.name } });
    }
  };

  // =========================================================================
  // SPELLS, SCROLLS, LIGHTS & DROP HELPERS
  // =========================================================================
  const toggleLightSource = (lightType: 'torch' | 'lantern') => {
    if (settings.trackerMode === 'disabled') return;
    const cur = charRef.current;
    const counts = getLightInventoryCounts(cur.equipment);
    if (lightType === 'torch') {
      if (!counts.hasTorch) {
        setDialog({ title: 'SIN ANTORCHA', message: 'No llevas ninguna antorcha en el equipo.', mode: 'alert' });
        return;
      }
      if (!cur.torchActive && cur.torchTurns <= 0) {
        setDialog({
          title: 'ANTORCHA SIN PREPARAR',
          message: `Tienes ${counts.torchCount} antorcha(s) en equipo. Pulsa en "0/6T ↺" para encender una (6 turnos).`,
          mode: 'alert',
        });
        return;
      }
      setChar((prev) => ({ ...prev, torchActive: !prev.torchActive }));
      return;
    }
    if (!counts.hasLantern) {
      setDialog({ title: 'SIN LINTERNA', message: 'No llevas ninguna linterna en el equipo.', mode: 'alert' });
      return;
    }
    if (!cur.lanternActive && cur.lanternTurns <= 0) {
      setDialog({
        title: 'LINTERNA SIN ACEITE',
        message: counts.hasOil
          ? `Tu linterna tiene 0 turnos. Pulsa en "0/24T ↺" para consumir 1 frasco de aceite (tienes ${counts.oilCount}).`
          : 'Tu linterna está vacía y no te quedan frascos de aceite en el equipo.',
        mode: 'alert',
      });
      return;
    }
    setChar((prev) => ({ ...prev, lanternActive: !prev.lanternActive }));
  };

  const refillLightSource = (lightType: 'torch' | 'lantern') => {
    const cur = charRef.current;
    const counts = getLightInventoryCounts(cur.equipment);
    if (lightType === 'torch') {
      if (!counts.hasTorch) {
        setDialog({ title: 'SIN ANTORCHAS', message: 'No te quedan antorchas en el equipo.', mode: 'alert' });
        return;
      }
      const replacePartial = cur.torchTurns > 0;
      if (replacePartial && counts.torchCount <= 1) {
        setDialog({
          title: 'ÚLTIMA ANTORCHA',
          message: `Esta es tu única antorcha y aún le quedan ${cur.torchTurns}/6 turnos. No puedes recargarla gratis sin otra antorcha en la mochila.`,
          mode: 'alert',
        });
        return;
      }
      setDialog({
        title: 'ENCENDER NUEVA ANTORCHA',
        message: replacePartial
          ? `¿Descartar la antorcha actual (${cur.torchTurns}/6T) y preparar una nueva (6T)? Se consumirá 1 antorcha (quedan ${counts.torchCount}).`
          : `¿Preparar una antorcha nueva de tu mochila (6 turnos / 1 hora)? Tienes ${counts.torchCount} antorcha(s).`,
        mode: 'confirm',
        onConfirm: () =>
          setChar((p) => {
            if (replacePartial) {
              const res = consumeTorchItem(p.equipment, 1);
              if (res.deducted <= 0) return p;
              return { ...p, equipment: res.next, torchTurns: 6 };
            }
            return { ...p, torchTurns: 6 };
          }),
      });
      return;
    }

    if (!counts.hasLantern) {
      setDialog({ title: 'SIN LINTERNA', message: 'No llevas ninguna linterna en el equipo.', mode: 'alert' });
      return;
    }
    if (!counts.hasOil) {
      setDialog({
        title: 'SIN ACEITE',
        message: 'Necesitas al menos 1 frasco de aceite en el equipo para rellenar la linterna (24 turnos).',
        mode: 'alert',
      });
      return;
    }
    setDialog({
      title: 'RELLENAR ACEITE',
      message: `¿Consumir 1 frasco de aceite (${counts.oilCount} disponible(s)) para rellenar la linterna a 24 turnos (4 horas)?`,
      mode: 'confirm',
      onConfirm: () =>
        setChar((p) => {
          const res = consumeOilFlaskItem(p.equipment, 1);
          if (res.deducted <= 0) return p;
          return { ...p, equipment: res.next, lanternTurns: 24 };
        }),
    });
  };

  const dropEquipmentItem = (item: CharacterState['equipment'][number]) => {
    setDialog({
      title: 'SOLTAR OBJETO',
      message: `¿Dejar "${item.name}" en el suelo?`,
      mode: 'confirm',
      onConfirm: () => {
        setChar((p) => {
          const nextEq = p.equipment.filter((x) => x.id !== item.id);
          const san = sanitizeLightState({ ...p, equipment: nextEq });
          return {
            ...p,
            equipment: nextEq,
            torchActive: san.torchActive,
            torchTurns: san.torchTurns,
            lanternActive: san.lanternActive,
            lanternTurns: san.lanternTurns,
          };
        });
        if (!isDmInspect && (simActive || (isConnected && clientRef.current))) {
          sendToHost({ type: 'PLAYER_DROP_ITEM', payload: { name: item.name, weight: item.weight } });
        }
      },
    });
  };

  const executeFinalizeSpellCast = (
    spellDef: SpellDefinition,
    displayName: string,
    spellId: string | null,
    isFromScroll: boolean,
    scrollItemId: string | undefined,
    targetPeerOrId: string | null
  ) => {
    if (isFromScroll && scrollItemId) {
      setChar((prev) => {
        const idx = prev.equipment.findIndex((e) => e.id === scrollItemId);
        if (idx === -1) return prev;
        const it = prev.equipment[idx];
        const qtyMatch = it.name.match(/\(x(\d+)\)$|x\s*(\d+)$/i);
        const curQty = qtyMatch ? parseInt(qtyMatch[1] || qtyMatch[2], 10) || 1 : 1;
        if (curQty > 1) {
          const base = it.name.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
          const next = [...prev.equipment];
          next[idx] = { ...it, name: `${base} (x${curQty - 1})` };
          return { ...prev, equipment: next };
        }
        return { ...prev, equipment: prev.equipment.filter((e) => e.id !== scrollItemId) };
      });
    } else if (spellId) {
      setChar((prev) => ({
        ...prev,
        spells: prev.spells.map((s) => (s.id === spellId ? { ...s, spent: true } : s)),
      }));
    }

    if (spellDef.f) {
      const resolvedFormula = spellDef.f.replace(/X/gi, String(char.level));
      const r = rollDiceFormula(resolvedFormula);
      const isHeal = /curar|sanar/i.test(displayName) && !/causar/i.test(displayName);
      emitRoll({
        title: `Conjuro: ${displayName}`,
        breakdown: `${resolvedFormula}: [${r.rolls.join(', ')}]${r.modifier ? OSE.fS(r.modifier) : ''}`,
        finalResult: `TOTAL: ${r.total}`,
        statusType: 'success',
        dice: r.rolls.map((x) => ({ faces: r.faces, result: x })),
      });
      if (targetPeerOrId && isConnected) {
        sendToHost({
          type: 'CAST_TARGETED_SPELL',
          payload: { targetPeerId: targetPeerOrId, spellName: displayName, hpHeal: isHeal ? r.total : 0, effectData: null },
        });
      } else if (isHeal) {
        setDialog({
          title: `CURACIÓN (${displayName})`,
          message: `Has recuperado ${r.total} PG con ${displayName}.\n\n¿Aplicar la curación a tu propio personaje? (Pulsa Cancelar si curaste a un compañero.)`,
          mode: 'confirm',
          onConfirm: () => {
            setChar((p) => ({ ...p, hp: Math.min(p.maxHp, p.hp + r.total) }));
          },
        });
      }
      return;
    }

    const resolved = resolveSpellActiveEffect(displayName, spellDef.d, char.level);
    const newEff = resolved.effect;
    const msg = `Has lanzado ${displayName}.\n${resolved.summary}`;

    if (newEff) {
      if (targetPeerOrId && isConnected && targetPeerOrId !== myPeerId) {
        sendToHost({
          type: 'CAST_TARGETED_SPELL',
          payload: {
            targetPeerId: targetPeerOrId,
            spellName: displayName,
            hpHeal: 0,
            effectData: newEff,
            conditions: resolved.conditions || null,
          },
        });
      } else {
        setChar((p) => ({
          ...p,
          activeEffects: [...p.activeEffects.filter((e) => e.name.toLowerCase() !== newEff.name.toLowerCase()), newEff],
        }));
      }
    }
    setDialog({ title: 'CONJURO LANZADO', message: msg, mode: 'alert' });
  };

  const initSheetSpellCast = (spellDef: SpellDefinition, displayName: string, spellId: string | null, isFromScroll = false, scrollItemId?: string) => {
    if (combatActive && myCombatant && (myCombatant.movementSpentThisRound > 0 || myCombatant.movedThisTurn)) {
      setDialog({ title: 'ACCIÓN BLOQUEADA', message: 'En combate OSE no puedes moverte y lanzar un conjuro en el mismo asalto.', mode: 'alert' });
      return;
    }
    if (displayName === 'Golpear') {
      setStrikeWeaponPrompt({ spellId, isFromScroll, scrollItemId });
      return;
    }
    if (isConnected && partyPeers.length > 1) {
      setSpellTargetPrompt({ spellDef, displayName, spellId, isFromScroll, scrollItemId });
      return;
    }
    executeFinalizeSpellCast(spellDef, displayName, spellId, isFromScroll, scrollItemId, null);
  };

  const castScrollItem = (item: CharacterState['equipment'][number]) => {
    const info = getScrollSpellInfo(item.name, edition);
    const sD = info?.sD || null;
    const db = getSpellsDb(edition);
    const isDivine = sD ? Object.values(db.clerigo || {}).some((arr) => arr.some((x) => x.n === sD.n)) : false;
    const isDruid = sD ? Object.values(db.druida || {}).some((arr) => arr.some((x) => x.n === sD.n)) : false;
    const isIllusionist = sD ? Object.values(db.ilusionista || {}).some((arr) => arr.some((x) => x.n === sD.n)) : false;
    const isArcane = sD ? Object.values(db.mago || {}).some((arr) => arr.some((x) => x.n === sD.n)) : false;
    const isProtection = /protecci[oó]n/i.test(item.name) && !isDivine && !isArcane && !isDruid && !isIllusionist;

    if (isProtection) {
      if (effAbilities.int < 6) {
        setDialog({ title: 'ANALFABETO', message: 'Tu Inteligencia es menor a 6. Tu personaje es analfabeto y no puede leer pergaminos.', mode: 'alert' });
        return;
      }
    } else if (isDivine && char.charClass !== 'clerigo' && !(edition === '2026' && char.charClass === 'paladin' && char.level >= 9)) {
      setDialog({ title: 'RESTRICCIÓN DE CLASE', message: 'Este es un pergamino de Magia Divina. Tu clase no puede leer este tipo de magia.', mode: 'alert' });
      return;
    } else if (isDruid && !['druida', 'bardo', 'explorador'].includes(char.charClass)) {
      setDialog({ title: 'RESTRICCIÓN DE CLASE', message: 'Este es un pergamino de Magia Druídica. Solo Druidas, Bardos (Nv2+) o Exploradores (Nv8+) pueden leerlo.', mode: 'alert' });
      return;
    } else if (isIllusionist && char.charClass !== 'ilusionista') {
      setDialog({ title: 'RESTRICCIÓN DE CLASE', message: 'Este es un pergamino de Ilusionista. Tu clase no puede leer este tipo de magia.', mode: 'alert' });
      return;
    } else if (isArcane) {
      if (char.charClass === 'ladron') {
        if (char.level < 10) {
          setDialog({ title: 'NIVEL INSUFICIENTE', message: 'Los ladrones solo pueden leer pergaminos arcanos a partir de Nivel 10.', mode: 'alert' });
          return;
        }
      } else if (!['mago', 'elfo'].includes(char.charClass) && !(edition === '2026' && char.charClass === 'explorador' && char.level >= 9)) {
        setDialog({ title: 'RESTRICCIÓN DE CLASE', message: 'Este es un pergamino de Magia Arcana. Tu clase no puede leer este tipo de magia.', mode: 'alert' });
        return;
      }
    }

    const label = info ? info.displayName : item.name;
    setDialog({
      title: 'LANZAR PERGAMINO',
      message: `¿Deseas leer y lanzar "${label}"? El pergamino se consumirá de tu inventario.`,
      mode: 'confirm',
      onConfirm: () => {
        if (isArcane && char.charClass === 'ladron' && char.level >= 10) {
          const tens = Math.floor(Math.random() * 10);
          const units = Math.floor(Math.random() * 10);
          const roll100 = tens === 0 && units === 0 ? 100 : tens * 10 + units;
          const failed = roll100 <= 10;
          emitRoll({
            title: 'Chequeo de Pergamino (Ladrón Nv 10+)',
            breakdown: `1d100 (${roll100}%) — Falla con 1–10%`,
            finalResult: failed ? `¡FALLO (${roll100}%)!` : `¡LECTURA EXITOSA (${roll100}%)!`,
            statusType: failed ? 'failure' : 'success',
            dice: [{ faces: 10, result: tens }, { faces: 10, result: units }],
          });
          if (failed) {
            setChar((p) => ({ ...p, equipment: deductItemFromEquipment(p.equipment, item.name, 1) }));
            return;
          }
        }
        if (sD) {
          initSheetSpellCast(sD, info!.displayName, null, true, item.id);
        } else {
          setChar((p) => ({ ...p, equipment: deductItemFromEquipment(p.equipment, item.name, 1) }));
          setDialog({ title: 'PERGAMINO LANZADO', message: `Has leído y consumido: ${item.name}.`, mode: 'alert' });
        }
      },
    });
  };

  // =========================================================================
  // BUY FROM SHOP (DEDUCTING COINS!)
  // =========================================================================
  const buyItem = (name: string, priceMo: number, weightMo: number, inWizard: boolean) => {
    const curGold = inWizard ? wizGold : char.coins.mo;
    if (priceMo > curGold) {
      setDialog({ title: 'ORO INSUFICIENTE', message: `Necesitas ${priceMo} mo y tienes ${curGold} mo.`, mode: 'alert' });
      return;
    }
    if (inWizard) {
      setWizGold((g) => g - priceMo);
    }
    setChar((prev) => {
      const nextEq = [
        ...prev.equipment,
        { id: `eq_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`, name, weight: weightMo, equipped: true },
      ];
      const nextTorchTurns = isTorchItem(name) && prev.torchTurns <= 0 ? 6 : prev.torchTurns;
      return {
        ...prev,
        coins: { ...prev.coins, mo: Math.max(0, (inWizard ? wizGold : prev.coins.mo) - priceMo) },
        equipment: nextEq,
        torchTurns: nextTorchTurns,
      };
    });
  };

  // =========================================================================
  // WIZARD HELPERS
  // =========================================================================
  const roll3d6Stats = () => {
    const roll3 = () =>
      Math.floor(Math.random() * 6) + 1 + Math.floor(Math.random() * 6) + 1 + Math.floor(Math.random() * 6) + 1;
    setChar((prev) => ({
      ...prev,
      abilities: { fue: roll3(), int: roll3(), sab: roll3(), des: roll3(), con: roll3(), car: roll3() },
    }));
  };

  const rollCharacterHP = (levelTarget = char.level, forceMax = false) => {
    const hd = OSE.gHD(char.charClass, edition);
    const conMod = OSE.gM(effAbilities.con);
    const d = forceMax ? hd : Math.floor(Math.random() * hd) + 1;
    const gain = Math.max(1, d + conMod);
    setChar((prev) => {
      const nextHistory = { ...prev.hpHistory, [levelTarget]: gain };
      const newMax = levelTarget === 1 ? gain : Math.max(1, prev.maxHp + gain);
      return { ...prev, maxHp: newMax, hp: newMax, hpHistory: nextHistory };
    });
    return { die: d, mod: conMod, total: gain };
  };

  // One-time initial DG roll in direct sheet mode (matches original rollHP)
  const handleRollInitialHP = () => {
    if (char.initialHpRolled) {
      setDialog({
        title: 'AVISO',
        message: 'Ya has tirado los Dados de Golpe para este personaje.\n¡No puedes hacerlo dos veces!',
        mode: 'alert',
      });
      return;
    }
    setDialog({
      title: 'PUNTOS DE GOLPE',
      message: '¿Tirar Dados de Golpe (DG) iniciales?\nEsto calculará tus PG según tu clase, nivel y bono de CON. Esta tirada solo se puede realizar una vez.',
      mode: 'confirm',
      onConfirm: () => {
        const cls = char.charClass;
        const lvl = Math.max(1, char.level || 1);
        const hd = OSE.gHD(cls, edition);
        const modCon = OSE.gM(effAbilities.con);
        const isMartial = ['guerrero', 'enano', 'paladin', 'explorador', 'caballero', 'barbaro'].includes(cls);
        const nextHistory: Record<number, number> = {};
        const dice: DiceNarrative['dice'] = [];
        const parts: string[] = [];
        let total = 0;

        for (let i = 1; i <= Math.min(lvl, 9); i++) {
          const d = i === 1 && edition === '2026' && houseRules2026.maxHpLevel1 ? hd : Math.floor(Math.random() * hd) + 1;
          const r = Math.max(1, d + modCon);
          nextHistory[i] = r;
          total += r;
          dice.push({ faces: hd, result: d });
          parts.push(`Nv ${i}: ${r} (${d}${OSE.fS(modCon)})`);
        }
        if (lvl > 9) {
          const flat = isMartial ? 2 : 1;
          for (let i = 10; i <= lvl; i++) {
            nextHistory[i] = flat;
            total += flat;
          }
          parts.push(`Nv 10–${lvl}: +${(lvl - 9) * flat}`);
        }

        total = Math.max(1, total);
        setChar((prev) => ({
          ...prev,
          maxHp: total,
          hp: total,
          hpHistory: nextHistory,
          initialHpRolled: true,
        }));
        emitRoll({
          title: `Dados de Golpe Iniciales (Nv ${lvl})`,
          breakdown: parts.join(' · '),
          finalResult: `PG MÁXIMOS: ${total}`,
          statusType: 'success',
          dice,
        });
      },
    });
  };

  // One-time initial gold roll (3d6 × 10)
  const handleRollInitialGold = () => {
    if (char.initialGoldRolled) {
      setDialog({
        title: 'AVISO',
        message: 'Ya has tirado el oro inicial para este personaje.\n¡No puedes hacerlo dos veces!',
        mode: 'alert',
      });
      return;
    }
    setDialog({
      title: 'ORO INICIAL',
      message: '¿Tirar 3d6 × 10 para tu oro inicial?\nEsto reemplazará tu valor actual de Oro (mo). Solo se puede tirar una vez.',
      mode: 'confirm',
      onConfirm: () => {
        const r = rollDiceFormula('3d6');
        const g = r.total * 10;
        setChar((p) => ({ ...p, coins: { ...p.coins, mo: g }, initialGoldRolled: true }));
        emitRoll({
          title: 'Oro Inicial (3d6 × 10)',
          breakdown: `3d6 (${r.rolls.join('+')}) = ${r.total} × 10`,
          finalResult: `${g} mo`,
          statusType: 'success',
          dice: r.rolls.map((x) => ({ faces: 6, result: x })),
        });
      },
    });
  };

  // Validate stats (3..18) and class/race minimums before locking direct-mode stats
  const handleAcceptStats = () => {
    const vals = Object.values(char.abilities);
    if (vals.some((v) => v < 3 || v > 18)) {
      setDialog({
        title: 'AVISO',
        message: 'Todas las características deben tener un valor entre 3 y 18 antes de ser aceptadas.',
        mode: 'alert',
      });
      return;
    }
    const { fue, int, sab, des, con, car } = char.abilities;
    const cls = char.charClass;
    let reqError = '';
    if (cls === 'enano' && con < 9) reqError = 'La clase Enano requiere un mínimo de 9 en Constitución (CON ≥ 9).';
    else if (cls === 'elfo' && int < 9) reqError = 'La clase Elfo requiere un mínimo de 9 en Inteligencia (INT ≥ 9).';
    else if (cls === 'mediano' && (con < 9 || des < 9)) reqError = 'La clase Mediano requiere un mínimo de 9 en Constitución y Destreza (CON ≥ 9, DES ≥ 9).';
    else if (edition === '2026') {
      if (cls === 'acrobata' && des < 9) reqError = 'El Acróbata requiere DES ≥ 9.';
      else if (cls === 'barbaro' && (con < 9 || des < 9)) reqError = 'El Bárbaro requiere CON ≥ 9 y DES ≥ 9.';
      else if (cls === 'bardo' && (des < 9 || int < 9)) reqError = 'El Bardo requiere DES ≥ 9 e INT ≥ 9.';
      else if (cls === 'caballero' && (con < 9 || des < 9)) reqError = 'El Caballero requiere CON ≥ 9 y DES ≥ 9.';
      else if (cls === 'explorador' && (con < 9 || sab < 9)) reqError = 'El Explorador requiere CON ≥ 9 y SAB ≥ 9.';
      else if (cls === 'ilusionista' && des < 9) reqError = 'El Ilusionista requiere DES ≥ 9.';
      else if (cls === 'paladin' && car < 9) reqError = 'El Paladín requiere CAR ≥ 9.';
      if (!reqError && activeRace === 'enano' && con < 9) reqError = 'La raza Enano requiere CON ≥ 9.';
      if (!reqError && activeRace === 'elfo' && int < 9) reqError = 'La raza Elfo requiere INT ≥ 9.';
      if (!reqError && activeRace === 'mediano' && (con < 9 || des < 9)) reqError = 'La raza Mediano requiere CON ≥ 9 y DES ≥ 9.';
      if (!reqError && activeRace === 'gnomo' && (con < 9 || int < 9)) reqError = 'La raza Gnomo requiere CON ≥ 9 e INT ≥ 9.';
      if (!reqError && activeRace === 'semielfo' && (car < 9 || con < 9)) reqError = 'La raza Semielfo requiere CAR ≥ 9 y CON ≥ 9.';
      if (!reqError && activeRace === 'drow' && int < 9) reqError = 'La raza Drow requiere INT ≥ 9.';
      if (!reqError && activeRace === 'duergar' && (con < 9 || int < 9)) reqError = 'La raza Duergar requiere CON ≥ 9 e INT ≥ 9.';
      if (!reqError && activeRace === 'svirfneblin' && con < 9) reqError = 'La raza Svirfneblin requiere CON ≥ 9.';
      void fue;
    }

    if (reqError) {
      setDialog({ title: 'REQUISITO NO CUMPLIDO', message: reqError, mode: 'alert' });
      return;
    }

    setDialog({
      title: 'FIJAR CARACTERÍSTICAS',
      message: '¿Deseas fijar las características y la clase definitivamente?\nUna vez aceptadas quedarán bloqueadas y se habilitará el selector de nivel.',
      mode: 'confirm',
      onConfirm: () => {
        setStatsLocked(true);
        setLevelLocked(false);
        setChar((p) => ({ ...p, statsLocked: true }));
      },
    });
  };

  // Dynamic HP update on manual level change (up/down) using hpHistory
  const handleLevelDropdownChange = (nextLvlRaw: number) => {
    const nextLvl = Math.max(1, Math.min(classMeta.maxLevel, nextLvlRaw || 1));
    const prevLvl = char.level;
    if (nextLvl === prevLvl) return;

    const hd = OSE.gHD(char.charClass, edition);
    const modCon = OSE.gM(effAbilities.con);
    const isMartial = ['guerrero', 'enano', 'paladin', 'explorador', 'caballero', 'barbaro'].includes(char.charClass);

    if (nextLvl > prevLvl) {
      let totalGained = 0;
      const lines: string[] = [];
      const nextHistory = { ...char.hpHistory };
      for (let l = prevLvl + 1; l <= nextLvl; l++) {
        let gain = 0;
        if (l <= 9) {
          const d = Math.floor(Math.random() * hd) + 1;
          gain = Math.max(1, d + modCon);
          lines.push(`Nv ${l} (1d${hd}${OSE.fS(modCon)}): +${gain} PG`);
        } else {
          gain = isMartial ? 2 : 1;
          lines.push(`Nv ${l}: +${gain} PG`);
        }
        nextHistory[l] = gain;
        totalGained += gain;
      }
      const nextMax = Math.max(1, char.maxHp + totalGained);
      setChar((p) => ({
        ...p,
        level: nextLvl,
        title: getClassTitle(p.charClass, nextLvl, edition),
        maxHp: nextMax,
        hp: nextMax,
        hpHistory: nextHistory,
      }));
      setDialog({
        title: 'SUBIDA DE NIVEL',
        message: `Has subido del Nivel ${prevLvl} al Nivel ${nextLvl}.\n\n${lines.join('\n')}\n\nPG ganados: +${totalGained} (Total Máx: ${nextMax})`,
        mode: 'alert',
      });
    } else {
      let totalLost = 0;
      const lines: string[] = [];
      const nextHistory = { ...char.hpHistory };
      for (let l = prevLvl; l > nextLvl; l--) {
        const lost =
          nextHistory[l] !== undefined && nextHistory[l] > 0
            ? nextHistory[l]
            : l <= 9
              ? Math.max(1, Math.round(hd / 2) + modCon)
              : isMartial
                ? 2
                : 1;
        lines.push(`Nv ${l}: -${lost} PG`);
        totalLost += lost;
        delete nextHistory[l];
      }
      const nextMax = Math.max(1, char.maxHp - totalLost);
      setChar((p) => ({
        ...p,
        level: nextLvl,
        title: getClassTitle(p.charClass, nextLvl, edition),
        maxHp: nextMax,
        hp: Math.min(nextMax, p.hp),
        hpHistory: nextHistory,
      }));
      setDialog({
        title: 'BAJADA DE NIVEL',
        message: `Has bajado del Nivel ${prevLvl} al Nivel ${nextLvl}.\n\n${lines.join('\n')}\n\nPG reducidos: -${totalLost} (Total Máx: ${nextMax})`,
        mode: 'alert',
      });
    }
  };

  // Auto-level check after gaining XP
  const checkAutoLevelForXp = (newXp: number, currentLvl: number) => {
    const table = OSE.xp[char.charClass] || OSE.xp.guerrero;
    let targetLvl = currentLvl;
    while (targetLvl < classMeta.maxLevel && table[targetLvl] && newXp >= table[targetLvl]) {
      targetLvl++;
    }
    if (targetLvl > currentLvl) {
      handleLevelDropdownChange(targetLvl);
    }
  };

  const applySessionXP = (): number | null => {
    const rawAmt = parseInt(xpSessionInput, 10) || 0;
    if (rawAmt <= 0) return null;
    const adjusted = Math.round(rawAmt * (1 + xpMod / 100));
    const nextXp = char.xp + adjusted;
    setChar((p) => ({ ...p, xp: nextXp }));
    setXpSessionInput('');
    setTimeout(() => checkAutoLevelForXp(nextXp, char.level), 50);
    return adjusted;
  };

  // Full Long Rest (matches original restHeal)
  const handleLongRest = () => {
    if (isConnected) {
      setDialog({
        title: 'DESCANSO LARGO',
        message: '¿Tu personaje dormirá 8 horas?',
        mode: 'confirm',
        onConfirm: () => {
          sendToHost({ type: 'PLAYER_SLEEP_START', payload: { hours: 8, turns: 48, charName: char.name || 'PJ' } });
          setSleepLockTurns(48);
        },
      });
      return;
    }

    const heal = Math.floor(Math.random() * 3) + 1;
    const hasSpells = spellCastConfigs.length > 0 || char.spells.length > 0;
    const pendingSessionXp = parseInt(xpSessionInput, 10) || 0;

    setClock((prev) => {
      let totalMins = prev.hour * 60 + prev.minute + 480;
      const newDays = Math.floor(totalMins / (24 * 60));
      totalMins = totalMins % (24 * 60);
      return {
        ...prev,
        day: prev.day + newDays,
        hour: Math.floor(totalMins / 60),
        minute: totalMins % 60,
        fatigue: 0,
        encounterCounter: 0,
      };
    });

    setChar((prev) => {
      const lightAdv = advanceLightResources({
        equipment: prev.equipment,
        torchActive: prev.torchActive,
        torchTurns: prev.torchTurns,
        lanternActive: prev.lanternActive,
        lanternTurns: prev.lanternTurns,
        turns: 48,
        earlyWarning: false,
      });
      return {
        ...prev,
        hp: Math.min(prev.maxHp, prev.hp + heal),
        equipment: lightAdv.equipment,
        torchActive: lightAdv.torchActive,
        torchTurns: lightAdv.torchTurns,
        lanternActive: lightAdv.lanternActive,
        lanternTurns: lightAdv.lanternTurns,
        spells: prev.spells.map((s) => ({ ...s, spent: false })),
        activeEffects: [],
      };
    });

    const spellMsg = hasSpells ? ' y conjuros restaurados' : '';
    const timeMsg = '\n\nHan pasado 8 horas (Descanso Largo). Efectos temporales limpiados y antorchas/linternas actualizadas.';

    if (pendingSessionXp > 0) {
      setDialog({
        title: 'DESCANSO LARGO',
        message: `Curaste ${heal} PG${spellMsg}.${timeMsg}\n\nTienes ${pendingSessionXp} PX pendientes.\n¿Cobrar ahora?`,
        mode: 'confirm',
        onConfirm: () => {
          const applied = applySessionXP();
          if (applied !== null) {
            setDialog({ title: 'EXPERIENCIA', message: `Cobrados ${applied} PX (bono ${OSE.fS(xpMod)}%).`, mode: 'alert' });
          }
        },
      });
    } else {
      setDialog({
        title: 'DESCANSO LARGO',
        message: `Curaste ${heal} PG${spellMsg}.${timeMsg}`,
        mode: 'alert',
      });
    }
  };

  // Thrown weapons recovery / discard helpers
  const thrownPendingEntries = useMemo(
    () => Object.entries(char.thrownUsed || {}).filter(([, count]) => count > 0),
    [char.thrownUsed]
  );

  const recoverThrownWeapon = (key: string) => {
    setChar((p) => {
      const next = { ...p.thrownUsed };
      if ((next[key] || 0) <= 1) delete next[key];
      else next[key] = next[key] - 1;
      return { ...p, thrownUsed: next };
    });
  };

  const discardThrownWeapon = (key: string) => {
    setChar((p) => {
      const next = { ...p.thrownUsed };
      if ((next[key] || 0) <= 1) delete next[key];
      else next[key] = next[key] - 1;
      return {
        ...p,
        thrownUsed: next,
        equipment: deductItemFromEquipment(p.equipment, key, 1),
      };
    });
  };

  const recoverAllThrown = () => {
    setChar((p) => ({ ...p, thrownUsed: {} }));
  };

  const discardAllThrown = () => {
    setDialog({
      title: 'DESCARTAR ARMAS ARROJADAS',
      message: '¿Seguro que deseas eliminar del inventario todas las armas arrojadas que están en el suelo?',
      mode: 'confirm',
      onConfirm: () => {
        setChar((p) => {
          let nextEq = p.equipment;
          for (const [k, count] of Object.entries(p.thrownUsed || {})) {
            if (count > 0) nextEq = deductItemFromEquipment(nextEq, k, count);
          }
          return { ...p, equipment: nextEq, thrownUsed: {} };
        });
      },
    });
  };

  const classMeta = useMemo(() => getClassMeta(char.charClass, edition), [char.charClass, edition]);
  const spellCastConfigs = useMemo(() => {
    const lv = Math.max(1, Math.min(14, char.level || 1));
    if (char.charClass === 'clerigo') {
      return [{ schoolKey: 'clerigo' as const, stateSchool: 'divine' as const, title: 'Magia Divina', slots: OSE.sCleric[lv] || [0, 0, 0, 0, 0] }];
    }
    if (char.charClass === 'mago') {
      return [{ schoolKey: 'mago' as const, stateSchool: 'arcane' as const, title: 'Magia Arcana', slots: OSE.sMage[lv] || [1, 0, 0, 0, 0, 0] }];
    }
    if (char.charClass === 'elfo') {
      return [{ schoolKey: 'mago' as const, stateSchool: 'arcane' as const, title: 'Magia Arcana', slots: OSE.sElf[Math.min(10, lv)] || [1, 0, 0, 0, 0] }];
    }
    if (edition === '2026') {
      if (char.charClass === 'druida') {
        return [{ schoolKey: 'druida' as const, stateSchool: 'druid' as const, title: 'Magia Druídica', slots: SPELL_SLOTS_2026.druida[lv] || [1, 0, 0, 0, 0] }];
      }
      if (char.charClass === 'ilusionista') {
        return [{ schoolKey: 'ilusionista' as const, stateSchool: 'illusionist' as const, title: 'Magia de Ilusionista', slots: SPELL_SLOTS_2026.ilusionista[lv] || [1, 0, 0, 0, 0, 0] }];
      }
      if (char.charClass === 'bardo') {
        const s = SPELL_SLOTS_2026.bardo[lv] || [0, 0, 0, 0];
        if (s.some((x) => x > 0)) {
          return [{ schoolKey: 'druida' as const, stateSchool: 'druid' as const, title: 'Magia de Bardo (Druídica)', slots: s }];
        }
      }
      if (char.charClass === 'paladin') {
        const s = SPELL_SLOTS_2026.paladin[lv] || [0, 0, 0];
        if (s.some((x) => x > 0)) {
          return [{ schoolKey: 'clerigo' as const, stateSchool: 'divine' as const, title: 'Magia Divina (Paladín)', slots: s }];
        }
      }
      if (char.charClass === 'explorador') {
        const list: { schoolKey: 'druida' | 'mago'; stateSchool: 'druid' | 'arcane'; title: string; slots: number[] }[] = [];
        const sD = SPELL_SLOTS_2026.exploradorDruida[lv] || [0, 0, 0];
        const sM = SPELL_SLOTS_2026.exploradorMago[lv] || [0, 0, 0];
        if (sD.some((x) => x > 0)) list.push({ schoolKey: 'druida', stateSchool: 'druid', title: 'Magia de Explorador (Druídica)', slots: sD });
        if (sM.some((x) => x > 0)) list.push({ schoolKey: 'mago', stateSchool: 'arcane', title: 'Magia de Explorador (Arcana)', slots: sM });
        return list;
      }
    }
    return [];
  }, [char.charClass, char.level, edition]);
  const spellSlotsRow = useMemo(() => spellCastConfigs[0]?.slots || [], [spellCastConfigs]);
  const specialSkills2026 = useMemo(
    () => (edition === '2026' ? getSpecialClassSkills2026(char.charClass, char.level) : null),
    [edition, char.charClass, char.level]
  );
  const canTurnUndead = char.charClass === 'clerigo' || (edition === '2026' && char.charClass === 'paladin' && char.level >= 3);
  const shopCatalog = useMemo(() => getShopDb(edition), [edition]);
  const languagesCatalog = useMemo(() => getLanguagesDb(edition), [edition]);
  const spellsDbActive = useMemo(() => getSpellsDb(edition), [edition]);
  const availableClassIds = useMemo<CharacterClassId[]>(
    () => (edition === '2026' ? [...OSE_2026_CLASS_ORDER, 'enano', 'elfo', 'mediano'] : (Object.keys(CLASS_INFO) as CharacterClassId[])),
    [edition]
  );
  const minHpAllowed = houseRules2026.deathsDoor ? -10 : 0;

  const maxExtraLanguages = Math.max(0, OSE.gM(effAbilities.int));
  const nativeLanguages = useMemo(
    () => getNativeLanguages(char.charClass, activeRace, char.alignment, edition, houseRules2026.noAlignmentLanguages),
    [char.charClass, activeRace, char.alignment, edition, houseRules2026.noAlignmentLanguages]
  );
  const nativeNormSet = useMemo(() => new Set(nativeLanguages.map(stripAccents)), [nativeLanguages]);

  const selectedLangTokens = useMemo(() => {
    const raw = char.languages
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const seen = new Set<string>();
    const deduped: string[] = [];
    for (const tok of raw) {
      const norm = stripAccents(tok);
      if (!seen.has(norm)) {
        seen.add(norm);
        deduped.push(tok);
      }
    }
    return deduped;
  }, [char.languages]);

  const extraSelectedTokens = useMemo(
    () => selectedLangTokens.filter((tok) => !nativeNormSet.has(stripAccents(tok))),
    [selectedLangTokens, nativeNormSet]
  );
  const isLangLimitReached = extraSelectedTokens.length >= maxExtraLanguages;
  const isLangOverLimit = extraSelectedTokens.length > maxExtraLanguages;

  const prevNativeRef = useRef<string[]>(nativeLanguages);
  const prevNativeKeyRef = useRef<string>(nativeLanguages.join('|'));
  useEffect(() => {
    const nextKey = nativeLanguages.join('|');
    if (prevNativeKeyRef.current === nextKey) return;
    const prevNative = prevNativeRef.current;
    prevNativeRef.current = nativeLanguages;
    prevNativeKeyRef.current = nextKey;
    setChar((p) => {
      const synced = syncLanguagesOnRuleChange(p.languages, prevNative, nativeLanguages);
      return synced === p.languages ? p : { ...p, languages: synced };
    });
  }, [nativeLanguages]);

  const showLanguageLimitDialog = () => {
    setDialog({
      title: 'LÍMITE DE IDIOMAS POR INTELIGENCIA',
      message:
        maxExtraLanguages === 0
          ? `Con Inteligencia ${effAbilities.int} (${OSE.fS(OSE.gM(effAbilities.int))}), no dispones de idiomas adicionales además de tus idiomas nativos (${nativeLanguages.join(', ')}).`
          : `Ya has seleccionado el máximo de ${maxExtraLanguages} idioma(s) adicional(es) permitido(s) por tu Inteligencia (${effAbilities.int}). Desmarca uno primero para elegir otro.`,
      mode: 'alert',
    });
  };

  const toggleLanguageOption = (lang: string) => {
    const norm = stripAccents(lang);
    if (nativeNormSet.has(norm)) return;
    const isAlreadyExtra = extraSelectedTokens.some((t) => stripAccents(t) === norm);
    if (isAlreadyExtra) {
      const nextExtras = extraSelectedTokens.filter((t) => stripAccents(t) !== norm);
      setChar((p) => ({ ...p, languages: [...nativeLanguages, ...nextExtras].join(', ') }));
      return;
    }
    if (extraSelectedTokens.length >= maxExtraLanguages) {
      showLanguageLimitDialog();
      return;
    }
    const nextExtras = [...extraSelectedTokens, lang];
    setChar((p) => ({ ...p, languages: [...nativeLanguages, ...nextExtras].join(', ') }));
  };

  const addCustomLanguage = () => {
    const trimmed = customLangInput.trim();
    if (!trimmed) return;
    const norm = stripAccents(trimmed);
    if (nativeNormSet.has(norm) || extraSelectedTokens.some((t) => stripAccents(t) === norm)) {
      setDialog({ title: 'IDIOMA DUPLICADO', message: `"${trimmed}" ya está incluido en los idiomas del personaje.`, mode: 'alert' });
      return;
    }
    if (extraSelectedTokens.length >= maxExtraLanguages) {
      showLanguageLimitDialog();
      return;
    }
    const nextExtras = [...extraSelectedTokens, trimmed];
    setChar((p) => ({ ...p, languages: [...nativeLanguages, ...nextExtras].join(', ') }));
    setCustomLangInput('');
  };

  const trimLanguagesToLimit = () => {
    const nextExtras = extraSelectedTokens.slice(0, maxExtraLanguages);
    setChar((p) => ({ ...p, languages: [...nativeLanguages, ...nextExtras].join(', ') }));
  };

  // =========================================================================
  // RENDER WIZARD OVERLAY
  // =========================================================================
  const renderWizard = () => {
    if (wizStep < 0) return null;
    return (
      <div id="wizard-overlay" className="wiz-overlay">
        <div className={`wiz-card ${edition === '2026' ? 'ose-book-page' : ''}`}>
          {edition === '2026' && <div className="ose-edge-tab" aria-hidden="true" />}
          <div className="title-logo" style={{ fontSize: '2rem' }}>OLD-SCHOOL ESSENTIALS</div>
          <div className="subtitle-logo" style={{ marginBottom: '20px' }}>
            CREACIÓN DE PERSONAJE · {edition === '2026' ? 'OSE 2026' : 'OSE BASIC'}
          </div>

          {wizStep === 0 && (
            <div className="flex-col align-center" style={{ gap: '14px' }}>
              <p style={{ textAlign: 'center', fontStyle: 'italic', margin: '0 0 4px 0' }}>
                ¿Cómo quieres crear tu personaje?
              </p>
              <button type="button" className="wiz-btn-choice" onClick={() => setWizStep(1)}>
                <span>MODO GUIADO</span>
                <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-body)', fontWeight: 'normal', textTransform: 'none', opacity: 0.85 }}>
                  (Paso a paso)
                </span>
              </button>
              <button
                type="button"
                className="wiz-btn-choice"
                onClick={() => {
                  setChar((p) => ({ ...p, wizardCompleted: true }));
                  setWizStep(-1);
                }}
              >
                <span>MODO DIRECTO</span>
                <span style={{ fontSize: '0.75rem', fontFamily: 'var(--font-body)', fontWeight: 'normal', textTransform: 'none', opacity: 0.85 }}>
                  (Hoja editable)
                </span>
              </button>
              <button
                type="button"
                className="btn-action mt-5"
                style={{ background: '#444', padding: '5px 10px' }}
                onClick={onExitToHub}
              >
                ← Volver al Hub
              </button>
            </div>
          )}

          {wizStep === 1 && (
            <div className="flex-col" style={{ gap: '10px' }}>
              <div className="flex align-center justify-between border-bottom pb-2 mb-2">
                <button type="button" className="btn-action clickable" style={{ fontSize: '1.1rem', padding: '2px 8px' }} onClick={() => setWizStep(0)}>
                  ←
                </button>
                <h2 className="wiz-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                  1. CARACTERÍSTICAS
                </h2>
                <div style={{ width: '30px' }} />
              </div>
              <div className="flex justify-between align-center mb-5">
                <span className="italic" style={{ fontSize: '0.85rem' }}>
                  Genera tus puntuaciones (3-18).
                </span>
                <button type="button" className="btn-action clickable" style={{ fontSize: '0.9rem' }} onClick={roll3d6Stats}>
                  TIRAR 3d6
                </button>
              </div>
              {(
                [
                  ['fue', 'FUE', 'Ataque/daño cuerpo a cuerpo'],
                  ['int', 'INT', 'Idiomas y alfabetización'],
                  ['sab', 'SAB', 'Salvación vs magia'],
                  ['des', 'DES', 'Ataque a distancia y CA'],
                  ['con', 'CON', 'Puntos de golpe'],
                  ['car', 'CAR', 'Reacciones y lealtad'],
                ] as [keyof AbilityScores, string, string][]
              ).map(([k, lbl, desc]) => {
                const mod = OSE.gM(char.abilities[k]);
                return (
                  <div className="stat-row" key={k}>
                    <div className="stat-box">{lbl}</div>
                    <div className="stat-input">
                      <input
                        type="number"
                        min={3}
                        max={18}
                        value={char.abilities[k]}
                        onChange={(e) =>
                          setChar((p) => ({
                            ...p,
                            abilities: { ...p.abilities, [k]: Math.max(3, Math.min(18, parseInt(e.target.value, 10) || 10)) },
                          }))
                        }
                      />
                    </div>
                    <div className="stat-bonus-slot">
                      <span className={`stat-bonus-chip ${getChipClass(mod)}`}>{OSE.fS(mod)}</span>
                    </div>
                    <div className="stat-desc">{desc}</div>
                  </div>
                );
              })}
              {edition === '2026' && (
                <div className="italic text-muted" style={{ fontSize: '0.76rem', textAlign: 'center' }}>
                  En OSE 2026, tu Raza seleccionada en el paso siguiente ajustará estas características.
                </div>
              )}
              <button
                type="button"
                className="btn-rest mt-10"
                style={{ padding: '10px', fontSize: '1.1rem', justifyContent: 'center' }}
                onClick={() => {
                  setStatsLocked(true);
                  setWizStep(2);
                }}
              >
                CONTINUAR
              </button>
            </div>
          )}

          {wizStep === 2 && (
            <div className="flex-col" style={{ gap: '10px' }}>
              <div className="flex align-center justify-between border-bottom pb-2 mb-2">
                <button type="button" className="btn-action clickable" style={{ fontSize: '1.1rem', padding: '2px 8px' }} onClick={() => setWizStep(1)}>
                  ←
                </button>
                <h2 className="wiz-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                  {edition === '2026' ? '2. RAZA, CLASE Y ALIN.' : '2. CLASE Y ALINEAMIENTO'}
                </h2>
                <div style={{ width: '30px' }} />
              </div>
              <div className="flex-col gap-5 mb-5">
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', fontFamily: 'var(--font-heading)' }}>NOMBRE DEL PERSONAJE:</span>
                <input
                  type="text"
                  placeholder="Ej. Borin"
                  value={char.name}
                  onChange={(e) => setChar((p) => ({ ...p, name: e.target.value }))}
                  style={{ border: '2px solid var(--border-color)', padding: '6px', fontSize: '1.05rem', background: 'var(--bg-color)' }}
                />
              </div>
              {edition === '2026' && (
                <div className="flex-col gap-5 mb-5">
                  <span style={{ fontSize: '0.8rem', fontWeight: 'bold', fontFamily: 'var(--font-heading)' }}>RAZA / LINAJE (OSE 2026):</span>
                  <select
                    value={activeRace}
                    onChange={(e) => {
                      const nextRace = e.target.value as RaceId;
                      setChar((p) => ({ ...p, race: nextRace }));
                    }}
                    style={{ border: '2px solid var(--border-color)', padding: '6px', fontSize: '1.05rem', background: 'var(--surface-input)' }}
                  >
                    {(Object.keys(OSE_2026_RACES) as RaceId[]).map((rid) => {
                      const rMeta = OSE_2026_RACES[rid];
                      const ok = rMeta.checkReqs(char.abilities);
                      const modText = Object.entries(rMeta.abilityMods || {})
                        .map(([k, v]) => `${k.toUpperCase()} ${(v as number) > 0 ? `+${v}` : v}`)
                        .join(', ');
                      return (
                        <option key={rid} value={rid} disabled={!ok}>
                          {rMeta.label}{modText ? ` (${modText})` : ''}{!ok ? ` — Req: ${rMeta.reqText}` : ''}
                        </option>
                      );
                    })}
                  </select>
                  <div className="italic" style={{ fontSize: '0.75rem', color: 'var(--text-muted, #444)', borderLeft: '2px solid var(--border-color)', paddingLeft: '6px' }}>
                    <b>{OSE_2026_RACES[activeRace].label}:</b> {OSE_2026_RACES[activeRace].infravision}.{' '}
                    {OSE_2026_RACES[activeRace].traits.slice(0, 2).join(' · ')}
                  </div>
                </div>
              )}
              <div className="flex-col gap-5 mb-5">
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', fontFamily: 'var(--font-heading)' }}>CLASE:</span>
                <select
                  value={char.charClass}
                  onChange={(e) => {
                    const cls = e.target.value as CharacterClassId;
                    const allowed = edition === '2026' ? OSE_2026_CLASSES[cls]?.allowedAlignments : undefined;
                    setChar((p) => {
                      const nextAlign = allowed && !allowed.includes(p.alignment) ? allowed[0] : p.alignment;
                      return {
                        ...p,
                        charClass: cls,
                        alignment: nextAlign,
                        title: getClassTitle(cls, p.level, edition),
                      };
                    });
                  }}
                  style={{ border: '2px solid var(--border-color)', padding: '6px', fontSize: '1.05rem', background: 'var(--surface-input)' }}
                >
                  {availableClassIds.map((cid) => {
                    if (edition === '2026') {
                      const cMeta = OSE_2026_CLASSES[cid];
                      const ok = cMeta?.checkReqs ? cMeta.checkReqs(effAbilities) : true;
                      return (
                        <option key={cid} value={cid} disabled={!ok}>
                          {cMeta.label} (1d{cMeta.hd}){!ok ? ` — Req: ${cMeta.reqText}` : ''}
                        </option>
                      );
                    }
                    const infoB = CLASS_INFO[cid] || CLASS_INFO.guerrero!;
                    const disabled =
                      (cid === 'enano' && char.abilities.con < 9) ||
                      (cid === 'elfo' && char.abilities.int < 9) ||
                      (cid === 'mediano' && (char.abilities.con < 9 || char.abilities.des < 9));
                    return (
                      <option key={cid} value={cid} disabled={disabled}>
                        {infoB.label} (1d{infoB.hd}){disabled ? ` — Req: ${infoB.reqText}` : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <div className="flex-col gap-5 mb-5">
                <span style={{ fontSize: '0.8rem', fontWeight: 'bold', fontFamily: 'var(--font-heading)' }}>ALINEAMIENTO:</span>
                <select
                  value={char.alignment}
                  onChange={(e) => setChar((p) => ({ ...p, alignment: e.target.value as Alignment }))}
                  style={{ border: '2px solid var(--border-color)', padding: '6px', fontSize: '1.05rem', background: 'var(--surface-input)' }}
                >
                  {(['Legal', 'Neutral', 'Caótico'] as Alignment[]).map((al) => {
                    const allowed = edition === '2026' ? OSE_2026_CLASSES[char.charClass]?.allowedAlignments : undefined;
                    const dis = Boolean(allowed && !allowed.includes(al));
                    return (
                      <option key={al} value={al} disabled={dis}>
                        {al}{dis ? ' (Restringido por clase)' : ''}
                      </option>
                    );
                  })}
                </select>
              </div>
              <button type="button" className="btn-rest mt-10" style={{ padding: '10px', fontSize: '1.1rem', justifyContent: 'center' }} onClick={() => setWizStep(3)}>
                CONTINUAR
              </button>
            </div>
          )}

          {wizStep === 3 && (
            <div className="flex-col" style={{ gap: '10px' }}>
              <div className="flex align-center justify-between border-bottom pb-2 mb-2">
                <button type="button" className="btn-action clickable" style={{ fontSize: '1.1rem', padding: '2px 8px' }} onClick={() => setWizStep(2)}>
                  ←
                </button>
                <h2 className="wiz-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                  3. PUNTOS DE GOLPE
                </h2>
                <div style={{ width: '30px' }} />
              </div>
              <div className="flex-col align-center gap-8 mt-5 mb-5" style={{ background: 'var(--surface-panel)', border: '2px solid var(--border-color)', padding: '12px' }}>
                <div className="flex align-center justify-center gap-8 flex-wrap">
                  <button
                    type="button"
                    id="wiz-hp-die-chip"
                    className="btn-action"
                    style={{ padding: '8px 12px', fontSize: '0.95rem', background: 'var(--surface-dark)', color: '#fff' }}
                    onClick={() => rollCharacterHP(1, false)}
                  >
                    TIRAR 1d{classMeta.hd}
                  </button>
                  {edition === '2026' && houseRules2026.maxHpLevel1 && (
                    <button
                      type="button"
                      className="btn-action"
                      style={{ padding: '8px 10px', fontSize: '0.88rem', background: '#1b5e20', color: '#fff' }}
                      onClick={() => {
                        setWizHpDieInput(classMeta.hd);
                        rollCharacterHP(1, true);
                      }}
                    >
                      MÁXIMO NV1 ({classMeta.hd})
                    </button>
                  )}
                  <span style={{ fontSize: '1.3rem', fontWeight: 'bold' }}>+</span>
                  <span className="trait-badge" style={{ margin: 0, fontSize: '0.95rem', padding: '7px 10px' }}>
                    CON: {OSE.fS(OSE.gM(effAbilities.con))}
                  </span>
                </div>
                <div className="flex align-center justify-center gap-6 mt-4">
                  <span style={{ fontSize: '0.82rem', fontStyle: 'italic' }}>Dado manual (1–{classMeta.hd}):</span>
                  <input
                    type="number"
                    min={1}
                    max={classMeta.hd}
                    value={wizHpDieInput}
                    onChange={(e) => {
                      const d = Math.max(1, Math.min(classMeta.hd, parseInt(e.target.value, 10) || 1));
                      setWizHpDieInput(d);
                      const total = Math.max(1, d + OSE.gM(effAbilities.con));
                      setChar((p) => ({ ...p, maxHp: total, hp: total, hpHistory: { 1: total } }));
                    }}
                    style={{ width: '56px', border: '2px solid #000', textAlign: 'center', fontWeight: 'bold', background: '#fff', height: '32px' }}
                  />
                </div>
                <div className="flex align-center justify-center border" style={{ background: '#fff', padding: '4px 8px', maxWidth: '180px', width: '100%' }}>
                  <div className="stat-box" style={{ height: '44px', width: '40px', fontSize: '1.2rem', marginRight: '8px' }}>
                    PG
                  </div>
                  <input
                    type="number"
                    value={char.maxHp}
                    min={1}
                    onChange={(e) => {
                      const v = Math.max(1, parseInt(e.target.value, 10) || 1);
                      setChar((p) => ({ ...p, maxHp: v, hp: v }));
                    }}
                    style={{ fontSize: '1.8rem', textAlign: 'center', fontWeight: 'bold' }}
                  />
                </div>
              </div>
              <button
                type="button"
                className="btn-rest mt-5"
                style={{ padding: '10px', fontSize: '1.1rem', justifyContent: 'center' }}
                onClick={() => {
                  setChar((p) => ({ ...p, initialHpRolled: true }));
                  setWizStep(4);
                }}
              >
                CONTINUAR
              </button>
            </div>
          )}

          {wizStep === 4 && (
            <div className="flex-col" style={{ gap: '10px' }}>
              <div className="flex align-center justify-between border-bottom pb-2 mb-2">
                <button type="button" className="btn-action clickable" style={{ fontSize: '1.1rem', padding: '2px 8px' }} onClick={() => setWizStep(3)}>
                  ←
                </button>
                <h2 className="wiz-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                  4. IDIOMAS Y ALFABETIZACIÓN
                </h2>
                <div style={{ width: '30px' }} />
              </div>
              <div className="flex justify-between align-center border padding-6 bg-light flex-wrap gap-4">
                <span className="bold" style={{ fontSize: '0.82rem' }}>
                  ALFABETIZACIÓN: {effAbilities.int >= 9 ? 'INSTRUIDO' : effAbilities.int >= 6 ? 'BÁSICO' : 'ANALFABETO'}
                </span>
                <span
                  className="trait-badge"
                  style={{
                    margin: 0,
                    background: isLangOverLimit ? '#b71c1c' : isLangLimitReached ? '#444' : '#1b5e20',
                  }}
                >
                  Extras INT: {extraSelectedTokens.length} / {maxExtraLanguages}
                </span>
              </div>
              <div className="padding-6 border" style={{ background: 'var(--surface-panel)', fontSize: '0.8rem' }}>
                <div className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '0.78rem', marginBottom: '4px' }}>
                  IDIOMAS NATIVOS AUTOMÁTICOS:
                </div>
                <div className="flex flex-wrap gap-4">
                  {nativeLanguages.map((nl) => (
                    <span key={nl} className="trait-badge" style={{ margin: 0 }}>
                      {nl} · NATIVO
                    </span>
                  ))}
                </div>
              </div>
              {isLangOverLimit && (
                <div className="alert-msg alert-msg-red flex justify-between align-center gap-6">
                  <span>
                    Excedes tu límite por INT ({extraSelectedTokens.length}/{maxExtraLanguages}). Desmarca {extraSelectedTokens.length - maxExtraLanguages}.
                  </span>
                  <button type="button" className="btn-action" style={{ background: '#b71c1c', color: '#fff', flexShrink: 0 }} onClick={trimLanguagesToLimit}>
                    Ajustar
                  </button>
                </div>
              )}
              {maxExtraLanguages === 0 && (
                <div className="italic" style={{ fontSize: '0.78rem', color: 'var(--text-muted, #555)' }}>
                  Con Inteligencia {effAbilities.int} ({OSE.fS(OSE.gM(effAbilities.int))}), solo hablas tus idiomas nativos.
                </div>
              )}
              <div className="flex-col gap-4" style={{ maxHeight: '220px', overflowY: 'auto' }}>
                {languagesCatalog.map((lang) => {
                  const isNative = nativeNormSet.has(stripAccents(lang));
                  const isExtra = !isNative && extraSelectedTokens.some((t) => stripAccents(t) === stripAccents(lang));
                  const locked = !isNative && !isExtra && isLangLimitReached;
                  return (
                    <button
                      type="button"
                      key={lang}
                      className={`lang-item-select ${isNative || isExtra ? 'selected' : ''} ${isNative ? 'native-lang' : ''} ${locked ? 'limit-locked' : ''}`}
                      onClick={() => toggleLanguageOption(lang)}
                    >
                      <span>{lang}</span>
                      <span>{isNative ? 'NATIVO' : isExtra ? '✓ EXTRA' : locked ? 'Límite INT' : '+'}</span>
                    </button>
                  );
                })}
              </div>
              <button
                type="button"
                className="btn-rest mt-5"
                style={{ padding: '10px', fontSize: '1.1rem', justifyContent: 'center' }}
                onClick={() => {
                  if (isLangOverLimit) {
                    setDialog({
                      title: 'AJUSTAR IDIOMAS',
                      message: `Tu Inteligencia (${effAbilities.int}) permite máximo ${maxExtraLanguages} idioma(s) adicional(es), pero tienes ${extraSelectedTokens.length}. ¿Deseas recortar automáticamente al límite para continuar?`,
                      mode: 'confirm',
                      onConfirm: () => {
                        trimLanguagesToLimit();
                        setWizStep(5);
                      },
                    });
                    return;
                  }
                  setWizStep(5);
                }}
              >
                CONTINUAR
              </button>
            </div>
          )}

          {wizStep === 5 && (
            <div className="flex-col" style={{ gap: '10px' }}>
              <div className="flex align-center justify-between border-bottom pb-2 mb-2">
                <button type="button" className="btn-action clickable" style={{ fontSize: '1.1rem', padding: '2px 8px' }} onClick={() => setWizStep(4)}>
                  ←
                </button>
                <h2 className="wiz-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                  5. ORO INICIAL
                </h2>
                <div style={{ width: '30px' }} />
              </div>
              <p className="italic text-center" style={{ margin: 0 }}>
                Tira 3d6 × 10 para determinar tu oro inicial (mo).
              </p>
              <div className="flex gap-10 align-center mt-10 mb-10">
                <button
                  type="button"
                  className="btn-action clickable"
                  style={{ padding: '12px', fontSize: '1.1rem' }}
                  onClick={() => {
                    const r = rollDiceFormula('3d6');
                    const g = r.total * 10;
                    setWizGold(g);
                    setChar((p) => ({ ...p, coins: { ...p.coins, mo: g } }));
                  }}
                >
                  TIRAR ORO
                </button>
                <input
                  type="number"
                  value={wizGold}
                  onChange={(e) => {
                    const g = Math.max(0, parseInt(e.target.value, 10) || 0);
                    setWizGold(g);
                    setChar((p) => ({ ...p, coins: { ...p.coins, mo: g } }));
                  }}
                  style={{ border: '2px solid black', textAlign: 'center', fontSize: '1.8rem', fontWeight: 'bold', height: '50px', flex: 1 }}
                />
              </div>
              <button
                type="button"
                className="btn-rest"
                style={{ padding: '10px', fontSize: '1.1rem', justifyContent: 'center' }}
                onClick={() => {
                  if (wizGold > 0 || char.coins.mo > 0) {
                    setChar((p) => ({ ...p, initialGoldRolled: true }));
                  }
                  setWizStep(6);
                }}
              >
                CONTINUAR
              </button>
            </div>
          )}

          {wizStep === 6 && (
            <div className="flex-col" style={{ gap: '10px' }}>
              <div className="flex align-center justify-between border-bottom pb-2 mb-2">
                <button type="button" className="btn-action clickable" style={{ fontSize: '1.1rem', padding: '2px 8px' }} onClick={() => setWizStep(5)}>
                  ←
                </button>
                <h2 className="wiz-title" style={{ margin: 0, border: 'none', padding: 0 }}>
                  6. EQUIPO INICIAL
                </h2>
                <div style={{ width: '30px' }} />
              </div>
              <div className="flex justify-between align-center" style={{ background: 'var(--surface-dark)', color: '#fff', padding: '8px 12px', borderRadius: '2px' }}>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1.1rem' }}>ORO DISPONIBLE:</span>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1.4rem', fontWeight: 'bold' }}>{wizGold} mo</span>
              </div>
              <div style={{ maxHeight: '300px', overflowY: 'auto', border: '2px solid var(--border-color)', padding: '5px', background: 'var(--surface-panel)' }}>
                {shopCatalog.map((cat) => (
                  <details key={cat.cat} style={{ marginBottom: '6px' }}>
                    <summary style={{ cursor: 'pointer', padding: '5px 8px', background: 'var(--surface-dark)', color: '#fff', fontFamily: 'var(--font-heading)', fontSize: '0.95rem' }}>
                      {cat.cat}
                    </summary>
                    <div style={{ paddingTop: '4px' }}>
                      {cat.i.map((item) => (
                        <div key={item.n} className="modal-spell-item" style={{ marginBottom: '2px', background: 'var(--bg-color)' }}>
                          <div>
                            <div className="bold">{item.n}</div>
                            <div className="italic" style={{ fontSize: '0.72rem', color: '#555' }}>
                              {item.p} mo · {item.w} mo peso {item.d ? `· ${item.d}` : ''}
                            </div>
                          </div>
                          <button type="button" className="btn-action" onClick={() => buyItem(item.n, item.p, item.w, true)}>
                            COMPRAR
                          </button>
                        </div>
                      ))}
                    </div>
                  </details>
                ))}
              </div>
              <button
                type="button"
                className="btn-rest"
                style={{ width: '100%', padding: '12px', fontSize: '1.2rem', justifyContent: 'center' }}
                onClick={() => {
                  setChar((p) => ({ ...p, wizardCompleted: true }));
                  setWizStep(-1);
                }}
              >
                FINALIZAR Y JUGAR
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const hasActiveDmSnippet = Boolean(snippet?.dataUrl);
  const hasPostCombatBoard = !effectiveCombatActive && hasActiveDmSnippet;
  const hasDmSnippet = Boolean(lastDmSnippet?.dataUrl);
  const hasExplorationMap = Boolean(lastExplorationMap?.url);
  const showPostCombatBoard =
    hasPostCombatBoard && !combatMapDismissed && !(cropViewerOpen && activeCropKind === 'exploration' && hasExplorationMap);
  const showCombatBoard = (effectiveCombatActive && !combatMapDismissed) || showPostCombatBoard;
  const showFloatingMap =
    cropViewerOpen &&
    Boolean(activeCropKind === 'exploration' ? hasExplorationMap : hasDmSnippet) &&
    ((!effectiveCombatActive && !hasPostCombatBoard) || activeCropKind === 'exploration');
  const hasAnyCropToReopen = hasActiveDmSnippet || hasDmSnippet || hasExplorationMap;
  const canShowReopenBanner =
    (effectiveCombatActive && combatMapDismissed) || (!effectiveCombatActive && hasAnyCropToReopen && !showPostCombatBoard && !showFloatingMap);

  const handleReopenLastCrop = () => {
    if (effectiveCombatActive && combatMapDismissed) {
      setCombatMapDismissed(false);
      return;
    }
    if (hasPostCombatBoard) {
      if (activeCropKind === 'exploration' && hasExplorationMap && !cropViewerOpen) {
        setCropViewerOpen(true);
      } else {
        setActiveCropKind('snippet');
        setCropViewerOpen(false);
        setCombatMapDismissed(false);
      }
      return;
    }
    const nextKind: 'snippet' | 'exploration' =
      activeCropKind === 'exploration' && hasExplorationMap
        ? 'exploration'
        : activeCropKind === 'snippet' && hasDmSnippet
          ? 'snippet'
          : hasDmSnippet
            ? 'snippet'
            : 'exploration';
    setActiveCropKind(nextKind);
    setCropViewerOpen(true);
  };

  const handleDmInspectSave = () => {
    if (!dmInspectMode) return;
    const san = sanitizeLightState(char);
    const finalChar: CharacterState = {
      ...char,
      edition: char.edition || edition,
      selectedArmorName: selectedArmorFilter,
      selectedMeleeName: selectedMeleeName || char.selectedMeleeName,
      selectedMissileName: selectedMissileName || char.selectedMissileName,
      torchActive: san.torchActive,
      torchTurns: san.torchTurns,
      lanternActive: san.lanternActive,
      lanternTurns: san.lanternTurns,
    };
    const lightParts: string[] = [];
    if (finalChar.torchActive) lightParts.push(`Antorcha ${finalChar.torchTurns}T`);
    if (finalChar.lanternActive) lightParts.push(`Linterna ${finalChar.lanternTurns}T`);
    if (finalChar.activeEffects.some((e) => isMagicLightEffectName(e.name))) lightParts.push('Luz mágica');
    const summary = `[ÁRBITRO EDITÓ FICHA] ${finalChar.name}: ${finalChar.charClass.toUpperCase()} Nv ${finalChar.level}, ${finalChar.hp}/${finalChar.maxHp} PG, ${finalChar.spells.length} conjuro(s), ${finalChar.equipment.length} objeto(s)${lightParts.length ? ` · Luz: ${lightParts.join(', ')}` : ' · Sin luz'}.`;
    dmBaselineRef.current = JSON.stringify(finalChar);
    dmInspectMode.onSave(dmInspectMode.peerId, finalChar, summary);
  };

  const handleDmInspectClose = () => {
    if (!dmInspectMode) return;
    if (dmDirty) {
      setDialog({
        title: 'CAMBIOS SIN GUARDAR',
        message: 'Has modificado la ficha pero aún no has guardado los cambios. ¿Salir y descartar?',
        mode: 'confirm',
        onConfirm: () => dmInspectMode.onClose(),
      });
      return;
    }
    dmInspectMode.onClose();
  };

  return (
    <>
      {!isDmInspect && renderWizard()}

      {dmInspectMode && (
        <div
          style={{
            position: 'sticky',
            top: 0,
            zIndex: 100080,
            background: '#0f172a',
            color: '#f8fafc',
            borderBottom: '2px solid #00ff88',
            padding: '8px 10px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.45)',
          }}
        >
          <div className="flex justify-between align-center flex-wrap gap-4">
            <div className="flex align-center gap-4 flex-wrap">
              <strong style={{ fontFamily: 'var(--font-heading)', fontSize: '0.92rem', letterSpacing: '0.03em' }}>
                VISTA DE ÁRBITRO · FICHA REAL DE {dmInspectMode.playerName.toUpperCase()}
              </strong>
              {dmDirty && (
                <span className="trait-badge" style={{ margin: 0, background: '#d97706', color: '#fff', fontSize: '0.68rem' }}>
                  Sin guardar
                </span>
              )}
            </div>
            <div className="flex align-center gap-4 flex-wrap">
              <button
                type="button"
                className="btn-action clickable"
                style={{
                  padding: '4px 10px',
                  fontSize: '0.74rem',
                  background: statsLocked ? '#334155' : '#b45309',
                  color: '#fff',
                  border: '1px solid #94a3b8',
                }}
                onClick={() => {
                  const nextLocked = !statsLocked;
                  setStatsLocked(nextLocked);
                  setLevelLocked(!nextLocked);
                }}
                title="Desbloquear o bloquear edición de atributos y clase"
              >
                {statsLocked ? 'Editar Atrib./Clase' : 'Bloquear Atrib.'}
              </button>
              <button
                type="button"
                className="btn-action clickable"
                style={{
                  padding: '4px 12px',
                  fontSize: '0.76rem',
                  fontWeight: 800,
                  background: dmDirty ? '#16a34a' : '#1e293b',
                  color: '#fff',
                  border: `1.5px solid ${dmDirty ? '#86efac' : '#64748b'}`,
                }}
                onClick={handleDmInspectSave}
              >
                Guardar y sincronizar
              </button>
              <button
                type="button"
                className="btn-action clickable"
                style={{ padding: '4px 10px', fontSize: '0.74rem', background: '#7f1d1d', color: '#fff' }}
                onClick={handleDmInspectClose}
              >
                Cerrar ✕
              </button>
            </div>
          </div>
          {dmInspectMode.allPlayers.length > 1 && (
            <div style={{ display: 'flex', gap: '4px', overflowX: 'auto' }}>
              {dmInspectMode.allPlayers.map((pl) => {
                const active = pl.peerId === dmInspectMode.peerId;
                return (
                  <button
                    key={pl.peerId}
                    type="button"
                    className="btn-action clickable btn-small"
                    onClick={() => {
                      if (active) return;
                      if (dmDirty) {
                        setDialog({
                          title: 'CAMBIOS SIN GUARDAR',
                          message: 'Tienes cambios sin guardar en esta ficha. ¿Cambiar de personaje y descartar?',
                          mode: 'confirm',
                          onConfirm: () => dmInspectMode.onSelectPlayer(pl.peerId),
                        });
                        return;
                      }
                      dmInspectMode.onSelectPlayer(pl.peerId);
                    }}
                    style={{
                      fontSize: '0.72rem',
                      padding: '2px 8px',
                      whiteSpace: 'nowrap',
                      background: active ? '#00ff88' : '#1e293b',
                      color: active ? '#000' : '#f8fafc',
                      border: `1px solid ${active ? '#00ff88' : '#475569'}`,
                    }}
                  >
                    {pl.name} (Nv.{pl.level})
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      <div className={`sheet ${edition === '2026' ? 'ose-book-page' : ''}`} id="main-sheet">
        {edition === '2026' && (
          <>
            <div className="ose-edge-tab" aria-hidden="true" />
            <div className="ose-edge-tab left-side" aria-hidden="true" />
          </>
        )}
        {/* BOTÓN RÁPIDO PARA REABRIR LA ÚLTIMA ESCENA DEL ÁRBITRO */}
        {canShowReopenBanner && (
          <div className="flex justify-center mb-5" style={{ width: '100%' }}>
            <button
              type="button"
              className="btn-rest"
              style={{ padding: '5px 14px', fontSize: '0.78rem' }}
              onClick={handleReopenLastCrop}
            >
              <span>{effectiveCombatActive ? 'MOSTRAR ESCENA DE COMBATE' : 'MOSTRAR ESCENA'}</span>
            </button>
          </div>
        )}
        {/* VISOR PERSISTENTE DE ESCENA / PLANO DEL ÁRBITRO (NO SE CIERRA SALVO QUE EL JUGADOR LO CIERRE) */}
        {showFloatingMap && (
          <div id="floating-map-viewport">
            <div className="floating-map-header">
              <span>
                {activeCropKind === 'exploration'
                  ? lastExplorationMap?.title || 'PLANO DE LA ZONA'
                  : 'ÚLTIMA ESCENA DE COMBATE'}
              </span>
              <div className="flex align-center gap-4">
                {(hasDmSnippet || hasPostCombatBoard) && hasExplorationMap && (
                  <button
                    type="button"
                    className="btn-delete"
                    style={{ fontSize: '0.68rem', padding: '1px 6px', background: '#333', color: '#fff', border: '1px solid #888' }}
                    title="Alternar entre escena de combate y plano enviado"
                    onClick={() => {
                      if (activeCropKind === 'exploration') {
                        if (hasPostCombatBoard) {
                          setCropViewerOpen(false);
                          setActiveCropKind('snippet');
                          setCombatMapDismissed(false);
                        } else {
                          setActiveCropKind('snippet');
                        }
                      } else {
                        setActiveCropKind('exploration');
                        setCropViewerOpen(true);
                      }
                    }}
                  >
                    {activeCropKind === 'exploration' ? 'Combate' : 'Plano'}
                  </button>
                )}
                <button
                  type="button"
                  className="btn-delete btn-danger"
                  title="Cerrar escena (podrás volver a abrirla con 'Mostrar escena')"
                  onClick={() => {
                    setCropViewerOpen(false);
                    if (hasPostCombatBoard && activeCropKind === 'exploration') {
                      setCombatMapDismissed(true);
                    }
                  }}
                >
                  ✕
                </button>
              </div>
            </div>
            <div className="floating-map-body">
              <img
                src={activeCropKind === 'exploration' ? lastExplorationMap!.url : lastDmSnippet!.dataUrl}
                alt={activeCropKind === 'exploration' ? 'Plano explorado' : 'Última escena enviada por el árbitro'}
              />
            </div>
          </div>
        )}

        {/* VISOR TÁCTICO DE COMBATE / ESCENA POST-COMBATE (NO SE CIERRA SALVO QUE EL JUGADOR LO CIERRE) */}
        {showCombatBoard && (
          <div id="combat-tactical-viewport">
            <div className="combat-viewport-header">
              <span>
                {!effectiveCombatActive
                  ? hasEscapedScene
                    ? 'HAS HUIDO · ESCENA DE COMBATE'
                    : combatants.some((c) => !c.isPc && !c.isNpcAlly && c.isDead)
                      ? 'COMBATE FINALIZADO · ESCENA'
                      : 'ESCENA DEL ÁRBITRO'
                  : `COMBATE · ASALTO ${roundNumber} (${
                      combatPhase === 'declaration'
                        ? 'DECLARACIÓN'
                        : isFreeSurpriseRound
                          ? 'SORPRESA'
                          : combatPhase === 'slow_resolution'
                            ? 'ARMAS LENTAS'
                            : roundIsSimultaneous
                              ? 'SIMULTÁNEO'
                              : activeSide === 'pcs'
                                ? 'TURNO PJs'
                                : 'TURNO ENEMIGO'
                    })`}
              </span>
              <div className="flex align-center gap-4">
                {hasExplorationMap && (
                  <button
                    type="button"
                    className="btn-delete"
                    style={{ fontSize: '0.68rem', padding: '1px 6px', background: '#333', color: '#fff', border: '1px solid #888' }}
                    title="Ver último plano enviado por el Árbitro"
                    onClick={() => {
                      setActiveCropKind('exploration');
                      setCropViewerOpen((open) => (activeCropKind === 'exploration' ? !open : true));
                    }}
                  >
                    Plano
                  </button>
                )}
                {effectiveCombatActive && combatPhase === 'declaration' && (
                  <button
                    type="button"
                    className="btn-delete btn-danger"
                    title="Cambiar declaración"
                    onClick={() => setShowIntentModal(true)}
                  >
                    ↺
                  </button>
                )}
                <button
                  type="button"
                  className="btn-delete btn-danger"
                  title="Cerrar escena (podrás reabrirla con 'Mostrar escena')"
                  onClick={() => {
                    setCombatMapDismissed(true);
                    if (!effectiveCombatActive) {
                      setCropViewerOpen(false);
                    }
                  }}
                >
                  ✕
                </button>
              </div>
            </div>

            {devMode && simActive && simStatus && (
              <div
                style={{
                  background: '#111',
                  color: '#f5f5f5',
                  padding: '6px 8px',
                  borderBottom: '1px solid #333',
                  fontSize: '0.72rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '5px',
                }}
              >
                <div className="flex justify-between align-center flex-wrap gap-4">
                  <span style={{ color: '#00ff88', fontFamily: 'var(--font-heading)', letterSpacing: '0.04em' }}>
                    SIMULADOR DEV · ÁRBITRO BOT
                    {simStatus.outcome === 'victory' ? ' · VICTORIA' : simStatus.outcome === 'fled' ? ' · HUIDA' : simStatus.outcome === 'defeat' ? ' · DERROTA' : ''}
                  </span>
                  <div className="flex align-center gap-4 flex-wrap">
                    <select
                      value={simStatus.preset}
                      onChange={(e) => startDevSimulation(e.target.value as SimPresetId)}
                      style={{ fontSize: '0.7rem', padding: '2px 4px', background: '#222', color: '#fff', border: '1px solid #555' }}
                    >
                      <option value="mixed">Goblins y Esqueletos</option>
                      <option value="orcs">Orcos (C. a C.)</option>
                      <option value="undead">No-muertos</option>
                    </select>
                    <label className="flex align-center gap-4 clickable" style={{ fontSize: '0.7rem', color: '#ddd' }}>
                      <input
                        type="checkbox"
                        checked={simStatus.forceTie}
                        onChange={(e) => simRef.current?.setForceTie(e.target.checked)}
                      />
                      Forzar empate
                    </label>
                    <label className="flex align-center gap-4 clickable" style={{ fontSize: '0.7rem', color: '#ddd' }}>
                      <input
                        type="checkbox"
                        checked={Boolean(simStatus.deathsDoor)}
                        onChange={(e) => {
                          const v = e.target.checked;
                          setHouseRules2026((p) => ({ ...p, deathsDoor: v }));
                          simRef.current?.setDeathsDoor(v);
                        }}
                      />
                      Al borde de la muerte
                    </label>
                    <button
                      type="button"
                      className="btn-action"
                      style={{ fontSize: '0.68rem', padding: '2px 6px', background: '#2e7d32', color: '#fff' }}
                      onClick={() => startDevSimulation(simStatus.preset)}
                    >
                      Reiniciar
                    </button>
                    <button
                      type="button"
                      className="btn-action"
                      style={{ fontSize: '0.68rem', padding: '2px 6px', background: '#444', color: '#fff' }}
                      onClick={() => setSimLogOpen((o) => !o)}
                    >
                      {simLogOpen ? 'Ocultar' : 'Registro'}
                    </button>
                    {devSecretRoll && (
                      <button
                        type="button"
                        className="btn-action"
                        style={{ fontSize: '0.68rem', padding: '2px 6px', background: '#111827', color: '#00ff88', border: '1px solid #00ff88' }}
                        onClick={revealDevSecretRoll}
                      >
                        Ver oculta (DEV)
                      </button>
                    )}
                    {edition === '2026' && onOpenPregenSelector && (
                      <button
                        type="button"
                        className="btn-action"
                        style={{ fontSize: '0.68rem', padding: '2px 6px', background: '#0056b3', color: '#fff' }}
                        onClick={() => {
                          const otherTaken = isConnected
                            ? takenPregensFromDm.filter((t) => t.peerId !== myPeerId).map((t) => t.pregenId)
                            : [];
                          onOpenPregenSelector(otherTaken, isConnected ? roomCode : null);
                        }}
                      >
                        Pregen.
                      </button>
                    )}
                    <button
                      type="button"
                      className="btn-action"
                      style={{ fontSize: '0.68rem', padding: '2px 6px', background: '#7f1d1d', color: '#fff' }}
                      onClick={stopDevSimulation}
                    >
                      Salir
                    </button>
                  </div>
                </div>
                <div className="flex gap-8 flex-wrap" style={{ color: '#ccc', fontSize: '0.68rem' }}>
                  <span>
                    <b>Aliados Bot:</b>{' '}
                    {simStatus.allySummary.map((a) => `${a.name} (${a.hp}/${a.maxHp}${a.status !== 'Activo' ? ` ${a.status}` : ''})`).join(' · ')}
                  </span>
                </div>
                {simLogOpen && (
                  <div
                    style={{
                      background: '#0a0a0a',
                      border: '1px solid #333',
                      padding: '5px 7px',
                      maxHeight: '110px',
                      overflowY: 'auto',
                      fontFamily: 'monospace',
                      fontSize: '0.68rem',
                      lineHeight: 1.35,
                      color: '#d4ffd4',
                    }}
                  >
                    {simStatus.logs.map((ln, idx) => (
                      <div key={idx}>{ln}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="combat-turn-indicator">
              <span
                className="trait-badge"
                style={{
                  background: !effectiveCombatActive ? '#333' : isMySideTurn ? '#1b5e20' : '#555',
                  fontSize: '0.85rem',
                  padding: '4px 10px',
                  margin: 0,
                }}
              >
                {!effectiveCombatActive
                  ? hasEscapedScene
                    ? 'HUIDA'
                    : combatants.some((c) => !c.isPc && !c.isNpcAlly && c.isDead)
                      ? 'FIN DE COMBATE'
                      : 'ESCENA'
                  : combatPhase === 'declaration'
                    ? 'DECLARACIÓN'
                    : combatPhase === 'slow_resolution'
                      ? 'ARMAS LENTAS'
                      : activeSide === 'pcs'
                        ? 'TURNO PJs'
                        : activeSide === 'monsters'
                          ? 'TURNO ENEMIGOS'
                          : `ASALTO ${roundNumber}`}
              </span>
              <span style={{ fontSize: '0.78rem', fontStyle: 'italic' }}>
                {!effectiveCombatActive
                  ? hasEscapedScene
                    ? 'Has escapado de la escena'
                    : 'Mueve tu ficha libremente · Toca un cadáver cercano o botín (◆) para saquear'
                  : myCombatant
                    ? `Mov. restante: ${declaredIntent?.type === 'spell' || myCombatant.plannedAction?.type === 'spell' ? 0 : myCombatant.movementRemaining}’ / ${
                        declaredIntent?.type === 'flee' || myCombatant.plannedAction?.type === 'flee'
                          ? getCombatantExplorationSpeed(myCombatant)
                          : declaredIntent?.type === 'retreat' || myCombatant.plannedAction?.type === 'retreat'
                            ? Math.floor(myCombatant.movementTotal / 2)
                            : myCombatant.speedFeet
                      }’${
                        declaredIntent?.type === 'spell' || myCombatant.plannedAction?.type === 'spell'
                          ? ' (conjuro · sin mov.)'
                          : declaredIntent?.type === 'flee' || myCombatant.plannedAction?.type === 'flee'
                            ? ' (exploración · huida)'
                            : declaredIntent?.type === 'retreat' || myCombatant.plannedAction?.type === 'retreat'
                              ? ' (½ retirada)'
                              : ''
                      }`
                    : 'Observando'}
              </span>
            </div>

            <div
              className="tactical-status-bar"
              style={{
                background: !effectiveCombatActive
                  ? '#2e7d32'
                  : combatPhase === 'declaration'
                    ? '#856404'
                    : hasConfirmedTurn
                      ? '#2e7d32'
                      : isMySideTurn && declaredIntent?.type === 'spell'
                        ? '#6b21a8'
                        : isMySideTurn
                          ? '#0056b3'
                          : '#555',
              }}
            >
              {!effectiveCombatActive
                ? hasEscapedScene
                  ? 'HAS ESCAPADO DE LA ESCENA — Puedes cerrarla con ✕ cuando quieras'
                  : 'ESCENA · MOVIMIENTO LIBRE — Acércate a distancia cuerpo a cuerpo para saquear cadáveres o recoger botín (◆)'
                : combatPhase === 'declaration'
                  ? declaredIntent
                    ? `INTENCIÓN DECLARADA: ${declaredIntent.type === 'attack' ? 'ATAQUE' : declaredIntent.type === 'spell' ? 'CONJURO' : declaredIntent.type === 'retreat' ? 'RETIRADA' : declaredIntent.type === 'flee' ? 'HUIDA' : 'EXPULSAR MUERTOS'}${declaredIntent.spellName ? ` (${declaredIntent.spellName}${declaredIntent.targetName ? ` → ${declaredIntent.targetName}` : ''})` : ''}${declaredIntent.type === 'spell' ? ' (sin movimiento · esperando iniciativa)' : isAutoDeclaredAction ? ' [Automático tras iniciativa]' : ' — Esperando Iniciativa'}`
                    : 'DECLARA TU INTENCIÓN PARA ESTE ASALTO'
                  : isAutoDeclaredAction
                    ? 'ACCIÓN AUTOMÁTICA: EXPULSAR NO MUERTOS — RESOLVIENDO'
                    : hasConfirmedTurn
                      ? roundIsSimultaneous
                        ? 'TURNO CONFIRMADO — SE RESOLVERÁ JUNTO A LOS ENEMIGOS DE UNA VEZ'
                        : 'TURNO CONFIRMADO — ESPERANDO AL RESTO DEL GRUPO'
                      : isMySideTurn
                        ? declaredIntent?.type === 'spell' && declaredIntent.spellName
                          ? (() => {
                              const req = getSpellTargetRequirement(declaredIntent.spellName);
                              if (req !== 'none' && !plannedTacticalAction?.targetId) {
                                return `CONJURO «${declaredIntent.spellName}» (SIN MOVIMIENTO) — ELIGE UN OBJETIVO PARA LANZARLO`;
                              }
                              return `CONJURO «${declaredIntent.spellName}»${plannedTacticalAction?.targetName ? ` → ${plannedTacticalAction.targetName}` : ''} (SIN MOVIMIENTO) — PULSA «CONFIRMAR»`;
                            })()
                          : plannedTacticalAction
                            ? `PLAN: ${plannedTacticalAction.weaponName || plannedTacticalAction.spellName || plannedTacticalAction.type}${plannedTacticalAction.targetName ? ` → ${plannedTacticalAction.targetName}` : ''}`
                            : declaredIntent?.type === 'retreat' || declaredIntent?.type === 'flee'
                              ? 'MUÉVETE EN LAS CELDAS AZULES Y PULSA «CONFIRMAR TURNO»'
                              : roundIsSimultaneous
                                ? 'ASALTO SIMULTÁNEO: MUÉVETE Y ELIGE TU ACCIÓN (SE RESUELVE TODO JUNTO)'
                                : 'TU TURNO: MUÉVETE EN LAS CELDAS AZULES Y TOCA UN ENEMIGO'
                        : 'ESPERANDO ACCIÓN DE LOS ENEMIGOS'}
            </div>

            {manualAoeSpell && (
              <div className="flex justify-between align-center" style={{ background: '#0369a1', color: '#fff', padding: '4px 10px', fontSize: '0.75rem', fontWeight: 'bold' }}>
                <span>Vista previa de área: {manualAoeSpell}</span>
                <button
                  type="button"
                  className="btn-action"
                  style={{ background: '#fff', color: '#0369a1', fontSize: '0.7rem', padding: '2px 8px' }}
                  onClick={() => setManualAoeSpell(null)}
                >
                  Ocultar área ✕
                </button>
              </div>
            )}

            <BattlemapCanvas
              role="player"
              calibration={gridCalibration}
              combatants={combatants}
              groundItems={groundItems}
              activeCombatantId={effectiveCombatActive ? activeActorId : null}
              selectedTargetId={selectedTargetId}
              livePlayerTargetId={effectiveCombatActive ? plannedTacticalAction?.targetId || null : null}
              ownPeerId={myPeerId}
              playerName={char.name}
              playerHpVisibility={playerHpVisibility}
              canActNow={effectiveCombatActive && isMySideTurn && !hasConfirmedTurn}
              canMove={(effectiveCombatActive && canMoveNow) || canMoveFreelyOutOfCombat}
              snippet={snippet}
              combatActive={effectiveCombatActive}
              aoePreview={playerAoePreview}
              onSelectToken={handleSelectTarget}
              onMoveToken={(id, newX, newY) => {
                if (effectiveCombatActive ? !canMoveNow : !canMoveFreelyOutOfCombat) return;
                if (myCombatant && id !== myCombatant.id && id !== `pc_${myPeerId}`) return;
                sendToHost({ type: 'TACTICAL_MOVE', payload: { x: newX, y: newY, charName: char.name } });
              }}
              onPickupGroundItem={(itemId) => {
                const gi = groundItems.find((g) => g.id === itemId);
                if (gi && myCombatant) {
                  if (myCombatant.isDead || myCombatant.hp <= 0) {
                    setDialog({ title: 'PERSONAJE ABATIDO', message: 'No puedes recoger objetos mientras estés abatido.', mode: 'alert' });
                    return;
                  }
                  const feet = getFootprintChebyshevFeet(myCombatant, { x: gi.x, y: gi.y, gridSize: 1 }, gridCalibration);
                  const lootRange = Math.max(5, gridCalibration.scaleFeet || 10);
                  if (feet > lootRange) {
                    setDialog({
                      title: 'DEMASIADO LEJOS',
                      message: `Estás a ${feet}’ de «${gi.name}». Acércate a distancia cuerpo a cuerpo (${lootRange}’ o menos) para recogerlo.`,
                      mode: 'alert',
                    });
                    return;
                  }
                }
                if (effectiveCombatActive && myCombatant) {
                  if (activeSide !== 'pcs' && !roundIsSimultaneous) {
                    setDialog({ title: 'NO ES TU TURNO', message: 'Solo puedes recoger objetos durante el turno de los aventureros en combate.', mode: 'alert' });
                    return;
                  }
                  if (hasConfirmedTurn || myCombatant.hasActed) {
                    setDialog({ title: 'ACCIÓN YA REALIZADA', message: 'Ya has realizado o confirmado tu acción en este asalto. Recoger objetos consume todo tu turno de combate.', mode: 'alert' });
                    return;
                  }
                  setHasConfirmedTurn(true);
                  setPlannedTacticalAction({
                    type: 'melee',
                    weaponName: 'Recoger del suelo',
                    count: 1,
                    dmgFormula: '0',
                    ba: 0,
                  });
                  sendToHost({
                    type: 'PLAYER_CONFIRM_ACTION',
                    payload: { action: { type: 'melee', weaponName: 'Recoger del suelo', count: 1, dmgFormula: '0', ba: 0 } },
                  });
                  sendToHost({ type: 'PICKUP_GROUND_ITEM', payload: { itemId } });
                  return;
                }
                if (gi) {
                  setDialog({
                    title: 'RECOGER DEL SUELO',
                    message: `¿Recoger «${gi.name}» (${gi.weight} mo) del suelo?`,
                    mode: 'confirm',
                    onConfirm: () => sendToHost({ type: 'PICKUP_GROUND_ITEM', payload: { itemId } }),
                  });
                } else {
                  sendToHost({ type: 'PICKUP_GROUND_ITEM', payload: { itemId } });
                }
              }}
            />

            {effectiveCombatActive && (
              <div className="padding-4 bg-light flex justify-between align-center gap-4 flex-wrap" style={{ borderTop: '1px solid #ccc' }}>
                <div className="flex gap-4 align-center">
                  <button
                    type="button"
                    className="btn-action"
                    style={{ background: tacticalWeaponMode === 'melee' ? '#000' : '#666' }}
                    onClick={() => setTacticalWeaponMode('melee')}
                  >
                    C. a C. ({activeMeleeWeapon?.name || 'Desarmado'})
                  </button>
                  <button
                    type="button"
                    className="btn-action"
                    style={{ background: tacticalWeaponMode === 'missile' ? '#000' : '#666' }}
                    onClick={() => setTacticalWeaponMode('missile')}
                  >
                    Distancia ({activeMissileWeapon?.name || 'Ninguna'})
                  </button>
                </div>
                {(char.charClass === 'ladron' || char.charClass === 'asesino') && (
                  <label className="flex align-center gap-4 clickable">
                    <input type="checkbox" checked={useBackstab} onChange={(e) => setUseBackstab(e.target.checked)} />
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.78rem', fontWeight: 'bold' }}>APUÑALAR (+4)</span>
                  </label>
                )}
                {edition === '2026' && houseRules2026.flankBonus2 && (
                  <label className="flex align-center gap-4 clickable">
                    <input type="checkbox" checked={useFlank} onChange={(e) => setUseFlank(e.target.checked)} />
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.78rem', fontWeight: 'bold' }}>ESPALDA (+2)</span>
                  </label>
                )}
              </div>
            )}
          </div>
        )}

        {/* HEADER */}
        {!isDmInspect && (
        <div className="flex justify-between align-center mb-4 hide-in-combat flex-wrap gap-4">
          <button type="button" className="btn-action" style={{ background: '#444', fontSize: '0.72rem' }} onClick={onExitToHub}>
            ← Menú Roles
          </button>
          <div className="flex align-center gap-4 flex-wrap">
            {edition === '2026' && onOpenPregenSelector && (
              <button
                type="button"
                className="btn-action"
                style={{ background: '#333', color: '#fff', fontSize: '0.72rem' }}
                title="Elegir otro personaje pregenerado"
                onClick={() => {
                  const otherTaken = isConnected
                    ? takenPregensFromDm.filter((t) => t.peerId !== myPeerId).map((t) => t.pregenId)
                    : [];
                  onOpenPregenSelector(otherTaken, isConnected ? roomCode : null);
                }}
              >
                Pregenerados
              </button>
            )}
            {devMode && !simActive && wizStep === -1 && (
              <button
                type="button"
                className="btn-action"
                style={{ background: '#1b5e20', color: '#fff', fontSize: '0.72rem' }}
                onClick={() => startDevSimulation('mixed')}
              >
                Simular Combate (Dev)
              </button>
            )}
            {devMode && devSecretRoll && (
              <button
                type="button"
                className="btn-action"
                style={{ background: '#111827', color: '#00ff88', border: '1px solid #00ff88', fontSize: '0.72rem' }}
                title="Solo visible en Modo Dev: muestra el resultado real de la última tirada oculta"
                onClick={revealDevSecretRoll}
              >
                Ver tirada oculta (DEV)
              </button>
            )}
            {onChangeEdition && (
              <button
                type="button"
                className="btn-action"
                style={{ background: edition === '2026' ? '#000' : '#fff', color: edition === '2026' ? '#fff' : '#000', border: '1px solid #000', fontSize: '0.72rem' }}
                title="Cambiar reglamento (Basic / 2026)"
                onClick={() => onChangeEdition(edition === '2026' ? 'basic' : '2026')}
              >
                {edition === '2026' ? 'OSE 2026' : 'OSE BASIC'} ⇄
              </button>
            )}
            <span className="trait-badge" style={{ margin: 0, background: isConnected ? '#1b5e20' : asyncModeActive ? '#0369a1' : '#444' }}>
              {simActive
                ? 'SIMULADOR DEV'
                : isConnected
                  ? isTelegramRoomCode(roomCode)
                    ? `TG: @${extractDmFromRoomCode(roomCode)}`
                    : `CONECTADO (${roomCode})`
                  : asyncModeActive && isTelegramRoomCode(roomCode)
                    ? `ASÍNCRONO (@${extractDmFromRoomCode(roomCode)})`
                    : 'FICHA LOCAL'}
            </span>
            {asyncToast && (
              <span className="trait-badge" style={{ margin: 0, background: '#0c4a6e' }}>
                {asyncToast}
              </span>
            )}
          </div>
        </div>
        )}

        <div className="title-logo hide-in-combat">OLD-SCHOOL ESSENTIALS</div>
        <div className="subtitle-logo hide-in-combat" id="sheet-subtitle">
          HOJA DE PERSONAJE - {classMeta.label.toUpperCase()} {edition === '2026' ? '· ED. 2026' : ''}
        </div>

        <input
          ref={portraitInputRef}
          type="file"
          accept=".jpg,.jpeg,.png,.webp,image/jpeg,image/png,image/webp"
          style={{ display: 'none' }}
          onChange={handlePortraitFileChange}
        />

        <div className={`hide-in-combat sheet-header-bar ${edition === '2026' ? 'is-2026' : ''}`}>
          <div className="header-fields" style={{ flex: 1, minWidth: 0, marginBottom: 0 }}>
          <div className="field-box">
            <div className="field-label">Nombre</div>
            <div className="field-input">
              <input type="text" id="char-name" value={char.name} onChange={(e) => setChar((p) => ({ ...p, name: e.target.value }))} />
            </div>
          </div>
          <div className="field-box">
            <div className="field-label">Título</div>
            <div className="field-input">
              <input type="text" id="char-title" value={char.title} onChange={(e) => setChar((p) => ({ ...p, title: e.target.value }))} />
            </div>
          </div>
          <div className="field-box">
            <div className="field-label">Clase</div>
            <div className="field-input">
              <select
                id="char-class"
                value={char.charClass}
                disabled={statsLocked}
                onChange={(e) => {
                  const cls = e.target.value as CharacterClassId;
                  const allowed = edition === '2026' ? OSE_2026_CLASSES[cls]?.allowedAlignments : undefined;
                  setChar((p) => {
                    const nextAlign = allowed && !allowed.includes(p.alignment) ? allowed[0] : p.alignment;
                    return { ...p, charClass: cls, alignment: nextAlign, title: getClassTitle(cls, p.level, edition) };
                  });
                }}
              >
                {availableClassIds.map((cid) => (
                  <option key={cid} value={cid}>
                    {edition === '2026' ? OSE_2026_CLASSES[cid]?.label || cid : CLASS_INFO[cid]?.label || cid}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <div className="field-box">
            <div className="field-label">Raza</div>
            <div className="field-input">
              {edition === '2026' ? (
                <select
                  id="char-race"
                  value={activeRace}
                  onChange={(e) => setChar((p) => ({ ...p, race: e.target.value as RaceId }))}
                  style={{ fontWeight: 'bold' }}
                >
                  {(Object.keys(OSE_2026_RACES) as RaceId[]).map((rid) => (
                    <option key={rid} value={rid}>
                      {OSE_2026_RACES[rid].label}
                    </option>
                  ))}
                </select>
              ) : (
                <input
                  type="text"
                  id="char-race"
                  readOnly
                  value={
                    char.charClass === 'enano'
                      ? 'Enano'
                      : char.charClass === 'elfo'
                        ? 'Elfo'
                        : char.charClass === 'mediano'
                          ? 'Mediano'
                          : 'Humano'
                  }
                  style={{ fontWeight: 'bold' }}
                />
              )}
            </div>
          </div>
          <div className="field-box">
            <div className="field-label">Nivel</div>
            <div className="field-input" style={{ position: 'relative' }}>
              <select
                id="char-level"
                value={char.level}
                disabled={levelLocked}
                onChange={(e) => handleLevelDropdownChange(parseInt(e.target.value, 10) || 1)}
              >
                {Array.from({ length: classMeta.maxLevel }, (_, i) => i + 1).map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
              {levelLocked && (
                <div
                  id="level-lock-overlay"
                  onClick={() => {
                    if (!statsLocked) {
                      setDialog({
                        title: 'AVISO',
                        message: 'Debes fijar primero tus características (botón ACEPTAR) antes de poder modificar tu nivel.',
                        mode: 'alert',
                      });
                    } else {
                      setDialog({
                        title: 'DESBLOQUEAR NIVEL',
                        message: '¿Deseas desbloquear el selector de nivel manual?',
                        mode: 'confirm',
                        onConfirm: () => setLevelLocked(false),
                      });
                    }
                  }}
                  style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, cursor: 'pointer', zIndex: 10 }}
                />
              )}
            </div>
          </div>
          <div className="field-box">
            <div className="field-label">Alin.</div>
            <div className="field-input">
              <select
                id="char-align"
                value={char.alignment}
                onChange={(e) => {
                  const nextAlign = e.target.value as Alignment;
                  setChar((p) => ({ ...p, alignment: nextAlign }));
                }}
              >
                <option value="Legal">Legal</option>
                <option value="Neutral">Neutral</option>
                <option value="Caótico">Caótico</option>
              </select>
            </div>
          </div>
          </div>

          {edition === '2026' && (
            <div className="sheet-header-portrait">
              <button
                type="button"
                title={char.portraitUrl ? 'Cambiar retrato JPG (≥120×120 px, ≤3 MB)' : 'Importar retrato JPG (≥120×120 px, ≤3 MB)'}
                onClick={() => portraitInputRef.current?.click()}
                style={{
                  flex: 1,
                  minHeight: 0,
                  width: '100%',
                  boxSizing: 'border-box',
                  border: '2px solid #000',
                  background: '#fff',
                  padding: 0,
                  margin: 0,
                  borderRadius: 0,
                  overflow: 'hidden',
                  cursor: 'pointer',
                  position: 'relative',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {char.portraitUrl ? (
                  <img
                    src={char.portraitUrl}
                    alt={char.name || 'Retrato'}
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: char.portraitUrl.startsWith('data:') ? 'cover' : 'contain',
                      objectPosition: '50% 50%',
                      margin: 'auto',
                      display: 'block',
                    }}
                  />
                ) : (
                  <div style={{ padding: '8px', textAlign: 'center', color: '#333', fontFamily: 'var(--font-body)' }}>
                    <div style={{ fontFamily: 'var(--font-display)', fontSize: '0.95rem', color: '#000', letterSpacing: '0.05em' }}>
                      RETRATO
                    </div>
                    <div style={{ fontSize: '0.72rem', lineHeight: 1.25, marginTop: '4px' }}>
                      Importar JPG
                    </div>
                    <div style={{ fontSize: '0.64rem', color: '#666', marginTop: '2px' }}>
                      mín. 120×120 px
                    </div>
                  </div>
                )}
              </button>
              <button
                type="button"
                onClick={() => setShowBackgroundModal(true)}
                style={{
                  width: '100%',
                  flexShrink: 0,
                  boxSizing: 'border-box',
                  background: '#000',
                  color: '#fff',
                  border: '2px solid #000',
                  borderTop: 'none',
                  borderRadius: 0,
                  padding: '5px 6px',
                  margin: 0,
                  fontFamily: 'var(--font-display)',
                  fontSize: '0.92rem',
                  lineHeight: 1.05,
                  letterSpacing: '0.08em',
                  textTransform: 'uppercase',
                  textAlign: 'center',
                  cursor: 'pointer',
                  display: 'block',
                }}
              >
                TRASFONDO
              </button>
            </div>
          )}
        </div>

        {/* ================= PAGINA 1 ================= */}
        <div className="print-page-1-grid">
          <div className="print-col-left">
            <div className="hide-in-combat">
              <div className="flex justify-between align-center mb-5 mt-5">
                <h2 style={{ margin: 0 }}>Características</h2>
                {!statsLocked && (
                  <div id="stats-action-container" className="flex gap-5 align-center">
                    <button type="button" id="btn-auto-3d6" className="btn-action clickable" style={{ fontSize: '0.85rem' }} onClick={roll3d6Stats}>
                      AUTO 3d6
                    </button>
                    <button
                      type="button"
                      id="btn-accept-stats"
                      className="btn-action clickable"
                      style={{ fontSize: '0.85rem', background: '#000', color: '#fff' }}
                      onClick={handleAcceptStats}
                    >
                      ACEPTAR
                    </button>
                  </div>
                )}
              </div>

              <div className="flex-col">
                {(
                  [
                    ['fue', 'FUE', 'Fuerza', 'Ataque/daño cuerpo a cuerpo, Abrir puertas'],
                    ['int', 'INT', 'Inteligencia', 'Idiomas, Alfabetización'],
                    ['sab', 'SAB', 'Sabiduría', 'Salvación vs magia'],
                    ['des', 'DES', 'Destreza', 'Atq. a distancia, CA, Iniciativa'],
                    ['con', 'CON', 'Constitución', 'Puntos de golpe'],
                    ['car', 'CAR', 'Carisma', 'Reacciones, Nº Ayudantes, Lealtad'],
                  ] as [keyof AbilityScores, string, string, string][]
                ).map(([k, abbr, full, desc]) => {
                  const eff = effAbilities[k];
                  const baseVal = char.abilities[k];
                  const mod = OSE.gM(eff);
                  return (
                    <div className="stat-row" key={k}>
                      <div
                        className="stat-box clickable"
                        onClick={() => setPreRollTask({ type: 'stat', sourceId: `stat-${k}`, title: full })}
                      >
                        {abbr}
                      </div>
                      <div className="stat-input">
                        <input
                          type="number"
                          id={`stat-${k}`}
                          value={eff}
                          min={3}
                          max={21}
                          readOnly={statsLocked}
                          onChange={(e) =>
                            setChar((p) => ({
                              ...p,
                              abilities: { ...p.abilities, [k]: Math.max(3, Math.min(18, parseInt(e.target.value, 10) || 10)) },
                            }))
                          }
                        />
                      </div>
                      <div className="stat-bonus-slot">
                        <span className={`stat-bonus-chip ${getChipClass(mod)}`}>{OSE.fS(mod)}</span>
                      </div>
                      <div className="stat-desc">
                        <span>
                          {desc}
                          {edition === '2026' && eff !== baseVal ? ` (Base ${baseVal})` : ''}
                        </span>
                      </div>
                    </div>
                  );
                })}
                <div style={{ fontSize: '0.75rem', fontStyle: 'italic', marginTop: '2px' }} className="bold">
                  Prueba: Tirar &le; valor en 1d20
                </div>
              </div>
            </div>

            <h2>Combate</h2>

            <div
              id="active-effects-container"
              style={{ background: 'var(--surface-panel)', border: '2px solid var(--border-color)', padding: '4px 6px', marginBottom: '6px', borderRadius: '2px' }}
            >
              <div className="flex justify-between align-center mb-5">
                <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 'bold', fontSize: '0.85rem' }}>EFECTOS TEMPORALES:</span>
                <button type="button" className="btn-action clickable" style={{ fontSize: '0.75rem' }} onClick={() => setShowAddEffectModal(true)}>
                  + AÑADIR EFECTO
                </button>
              </div>
              <div id="active-effects-list" className="flex flex-wrap gap-5">
                {char.activeEffects.length === 0 ? (
                  <span id="no-effects-msg" style={{ fontSize: '0.75rem', fontStyle: 'italic', color: '#666' }}>
                    Ningún efecto activo
                  </span>
                ) : (
                  char.activeEffects.map((eff) => (
                    <span
                      key={eff.id}
                      className="trait-badge clickable"
                      style={{ background: eff.type === 'debuff' ? '#880000' : '#0056b3', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                      onClick={() => setChar((p) => ({ ...p, activeEffects: p.activeEffects.filter((x) => x.id !== eff.id) }))}
                      title={eff.note ? `${eff.note} · Pulsa para quitar` : 'Pulsa para quitar efecto'}
                    >
                      {formatActiveEffectBadge(eff)} ✕
                    </span>
                  ))
                )}
              </div>
            </div>

            {/* BOX PG */}
            <div className="flex-col border mb-5" style={{ padding: '5px', background: 'var(--surface-panel)' }}>
              <div className="flex gap-10 align-center">
                <div className="stat-box" style={{ height: '55px', width: '42px', fontSize: '1.25rem' }}>
                  PG
                </div>
                <div style={{ width: '65px', height: '55px' }}>
                  <input
                    type="number"
                    id="hp-current"
                    value={char.hp}
                    min={minHpAllowed}
                    onChange={(e) => setChar((p) => ({ ...p, hp: Math.max(minHpAllowed, Math.min(p.maxHp, parseInt(e.target.value, 10) || 0)) }))}
                    style={{ fontSize: '2.2rem', textAlign: 'center', height: '100%', fontWeight: 'bold', borderBottom: '2px solid var(--border-color)' }}
                  />
                </div>
                <div className="flex-col gap-4" style={{ flex: 1 }}>
                  <div className="flex align-center gap-5">
                    <div className="stat-box clickable" style={{ height: '24px', width: '34px', fontSize: '0.8rem' }} onClick={() => setChar((p) => ({ ...p, hp: p.maxHp }))}>
                      Max
                    </div>
                    <div className="stat-input" style={{ height: '24px', width: '40px' }}>
                      <input
                        type="number"
                        id="hp-max"
                        value={char.maxHp}
                        min={1}
                        onChange={(e) => {
                          const m = Math.max(1, parseInt(e.target.value, 10) || 1);
                          setChar((p) => ({ ...p, maxHp: m, hp: Math.min(p.hp, m) }));
                        }}
                      />
                    </div>
                    <div className="italic" style={{ fontSize: '0.7rem', lineHeight: 1, flex: 1 }}>
                      PG máx.{effectiveMaxHp !== char.maxHp ? ` (Ef: ${effectiveMaxHp})` : ''}
                    </div>
                  </div>
                  <div className="flex align-center gap-5">
                    <div className="stat-box" style={{ height: '24px', width: '34px', fontSize: '1.1rem' }}>
                      ±
                    </div>
                    <div className="stat-input" style={{ height: '24px', width: '40px' }}>
                      <input type="text" id="mod-con-hp" readOnly value={OSE.fS(OSE.gM(effAbilities.con))} style={{ fontWeight: 'bold' }} />
                    </div>
                    <div className="italic" style={{ fontSize: '0.7rem', lineHeight: 1, flex: 1 }}>
                      Mod. CON aplicado
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-between align-center mt-5" style={{ borderTop: '1px solid #ccc', paddingTop: '4px' }}>
                <button type="button" className="btn-rest" onClick={handleLongRest}>
                  DESCANSO
                </button>
                <div className="flex gap-5 flex-wrap">
                  {[-5, -1, 1, 5].map((delta) => (
                    <button
                      key={delta}
                      type="button"
                      className="hp-btn"
                      onClick={() => setChar((p) => ({ ...p, hp: Math.max(minHpAllowed, Math.min(p.maxHp, p.hp + delta)) }))}
                    >
                      {delta > 0 ? `+${delta}` : delta}
                    </button>
                  ))}
                  <button type="button" className="hp-btn clickable" onClick={() => setChar((p) => ({ ...p, hp: p.maxHp }))}>
                    MAX
                  </button>
                  {!char.initialHpRolled && (
                    <button
                      type="button"
                      id="btn-roll-hp"
                      className="hp-btn clickable"
                      onClick={handleRollInitialHP}
                    >
                      TIRAR DG
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* BOX CA */}
            <div className="flex-col border mb-5" style={{ padding: '5px', background: 'var(--surface-panel)' }}>
              <div className="flex justify-between align-center mb-5" style={{ borderBottom: '1px solid #ccc', paddingBottom: '3px' }}>
                <span className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '0.85rem' }}>
                  SISTEMA DE CA:
                </span>
                <select
                  id="ac-system"
                  value={char.acSystem}
                  onChange={(e) => setChar((p) => ({ ...p, acSystem: e.target.value as 'asc' | 'desc' }))}
                  style={{ border: '1px solid black', background: 'white', fontSize: '0.8rem', padding: '1px', width: 'auto' }}
                >
                  <option value="asc">CA Ascendente (CAA)</option>
                  <option value="desc">CA Descendente (CAD)</option>
                </select>
              </div>
              <div className="flex gap-10 align-center">
                <div className="stat-box" style={{ height: '55px', width: '42px', fontSize: '1.25rem' }}>
                  CA
                </div>
                <div style={{ width: '65px', height: '55px' }}>
                  <input
                    type="number"
                    id="combat-ac"
                    value={acInfo.acDisplay}
                    readOnly
                    style={{ fontSize: '2.2rem', textAlign: 'center', height: '100%', fontWeight: 'bold', borderBottom: '2px solid var(--border-color)' }}
                  />
                </div>
                <div className="flex-col gap-4" style={{ flex: 1 }}>
                  <div className="flex align-center gap-5">
                    <div className="stat-box" style={{ height: '24px', width: '34px', fontSize: '0.8rem' }}>
                      Sin
                    </div>
                    <div className="stat-input" style={{ height: '24px', width: '40px' }}>
                      <input type="number" readOnly value={char.acSystem === 'asc' ? acInfo.unarmoredAcAsc : acInfo.unarmoredAcDesc} />
                    </div>
                    <div className="italic" style={{ fontSize: '0.7rem', lineHeight: 1, flex: 1 }}>
                      Sin armadura ({char.acSystem === 'asc' ? `CAD ${acInfo.acDesc}` : `CAA ${acInfo.acAsc}`})
                    </div>
                  </div>
                  <div className="flex align-center gap-5">
                    <div className="stat-box" style={{ height: '24px', width: '34px', fontSize: '1.1rem' }}>
                      ±
                    </div>
                    <div className="stat-input" style={{ height: '24px', width: '40px' }}>
                      <input type="text" readOnly value={OSE.fS(OSE.gM(effAbilities.des))} style={{ fontWeight: 'bold' }} />
                    </div>
                    <div className="italic" style={{ fontSize: '0.7rem', lineHeight: 1, flex: 1 }}>
                      Mod. DES a CA
                    </div>
                  </div>
                </div>
              </div>
              <div className="flex justify-between align-center mt-5" style={{ borderTop: '1px solid #ccc', paddingTop: '4px' }}>
                <div className="flex align-center gap-5" style={{ flex: 1 }}>
                  <span className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)' }}>
                    ARMADURA:
                  </span>
                  <select
                    value={selectedArmorFilter}
                    disabled={isNoArmorClass || (isLeatherOnlyClass && !hasLeatherArmorOption)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setSelectedArmorFilter(val);
                      setChar((p) => ({ ...p, selectedArmorName: val }));
                    }}
                    style={{ border: '1px solid black', background: 'white', fontSize: '0.8rem', padding: '1px' }}
                  >
                    <option value="none">Ninguna (CA {char.acSystem === 'asc' ? '10' : '9'})</option>
                    {acInfo.detectedArmors
                      .filter((a) => !isLeatherOnlyClass || a.isLeather)
                      .map((a) => (
                        <option key={a.name} value={a.name}>
                          {a.name} (CA {char.acSystem === 'asc' ? a.baseAsc : a.baseDesc})
                        </option>
                      ))}
                  </select>
                </div>
                <label className="flex align-center gap-5" style={{ cursor: 'pointer', marginLeft: '6px' }}>
                  <span className="bold" style={{ fontSize: '0.75rem', fontFamily: 'var(--font-heading)' }}>
                    ESCUDO (+{acInfo.highestShieldBonus || 1}):
                  </span>
                  <input
                    type="checkbox"
                    checked={char.useShield}
                    disabled={
                      acInfo.highestShieldBonus <= 0 ||
                      ['mago', 'ilusionista', 'ladron', 'acrobata', 'bardo'].includes(char.charClass)
                    }
                    onChange={(e) => setChar((p) => ({ ...p, useShield: e.target.checked }))}
                  />
                </label>
              </div>
            </div>

            <div className="flex justify-between align-center border mb-5 mt-5 flex-wrap gap-4" style={{ padding: '4px 6px', background: '#fafafa' }}>
              <div className="flex align-center gap-5 flex-wrap">
                <span className="bold" style={{ fontFamily: 'var(--font-heading)', fontSize: '1rem' }}>
                  INICIATIVA:
                </span>
                <button type="button" className="btn-action clickable" style={{ fontSize: '0.85rem' }} onClick={() => setPreRollTask({ type: 'initiative', sourceId: 'init', title: 'Iniciativa' })}>
                  TIRAR 1d6
                </button>
                <button type="button" className="btn-action clickable" style={{ fontSize: '0.85rem', background: '#444' }} onClick={() => setPreRollTask({ type: 'surprise', sourceId: 'surp', title: 'Sorpresa' })}>
                  SORPRESA (1d6)
                </button>
              </div>
              <label className="flex align-center gap-5" style={{ cursor: 'pointer' }}>
                <span className="bold" style={{ fontSize: '0.75rem' }}>
                  + MOD. DES
                </span>
                <input type="checkbox" checked={initDexMod} onChange={(e) => setInitDexMod(e.target.checked)} />
              </label>
            </div>

            <h2>Tiradas de Ataque</h2>
            <div className="flex gap-4 mb-4">
              <div className="flex-col flex" style={{ flex: 1, border: '2px solid var(--border-color)' }}>
                <div className="matrix-header-box clickable" onClick={() => initSheetRoll({ type: 'attack', sourceId: 'melee', title: 'Ataque Cuerpo a Cuerpo' })}>
                  C. A C.
                </div>
                <select
                  value={activeMeleeWeapon?.name || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedMeleeName(val);
                    setChar((p) => ({ ...p, selectedMeleeName: val }));
                  }}
                  style={{ textAlign: 'center', fontSize: '0.8rem', borderBottom: '1px solid #ccc', padding: '1px 0', background: '#f9f9f9' }}
                >
                  {weaponsInfo.melee.map((w) => (
                    <option key={w.name} value={w.name}>
                      {w.label || w.name}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  readOnly
                  className="clickable"
                  value={OSE.fS(meleeBonus)}
                  onClick={() => initSheetRoll({ type: 'attack', sourceId: 'melee', title: 'Ataque Cuerpo a Cuerpo' })}
                  style={{ height: '28px', textAlign: 'center', fontSize: '1.15rem', fontWeight: 'bold' }}
                />
              </div>

              <div className="flex-col flex" style={{ flex: 1, border: '2px solid var(--border-color)' }}>
                <div className="matrix-header-box clickable" onClick={() => initSheetRoll({ type: 'attack', sourceId: 'missile', title: 'Ataque a Distancia' })}>
                  DIST
                </div>
                <select
                  value={activeMissileWeapon?.name || ''}
                  onChange={(e) => {
                    const val = e.target.value;
                    setSelectedMissileName(val);
                    setChar((p) => ({ ...p, selectedMissileName: val }));
                  }}
                  style={{ textAlign: 'center', fontSize: '0.8rem', borderBottom: '1px solid #ccc', padding: '1px 0', background: '#f9f9f9' }}
                >
                  {weaponsInfo.missile.length === 0 ? (
                    <option value="">Sin armas a distancia</option>
                  ) : (
                    weaponsInfo.missile.map((w) => (
                      <option key={w.name} value={w.name}>
                        {w.label || w.name}
                      </option>
                    ))
                  )}
                </select>
                <input
                  type="text"
                  readOnly
                  className="clickable"
                  value={OSE.fS(missileBonus)}
                  onClick={() => initSheetRoll({ type: 'attack', sourceId: 'missile', title: 'Ataque a Distancia' })}
                  style={{ height: '28px', textAlign: 'center', fontSize: '1.15rem', fontWeight: 'bold' }}
                />
              </div>

              <div className="flex-col flex" style={{ flex: 1, border: '2px solid var(--border-color)', justifyContent: 'space-between' }}>
                <div className="matrix-header-box">BA</div>
                <input type="text" readOnly value={OSE.fS(combatInfo.b)} style={{ height: '28px', textAlign: 'center', fontSize: '1.15rem', fontWeight: 'bold', marginBottom: '3px' }} />
              </div>
            </div>

            {(char.charClass === 'ladron' || char.charClass === 'asesino') && (
              <div className="flex justify-center mb-4">
                <button
                  type="button"
                  className="btn-action clickable"
                  style={{ background: '#880000', color: '#fff', fontSize: '0.82rem', padding: '4px 12px', width: '100%', justifyContent: 'center' }}
                  onClick={() =>
                    initSheetRoll({
                      type: 'backstab',
                      sourceId: 'melee',
                      title: `Apuñalar por la Espalda (+4 / ${OSE.thief[Math.min(14, Math.max(1, char.level))]?.bs || 'x2'})`,
                    })
                  }
                >
                  APUÑALAR POR LA ESPALDA (+4 Atq · Daño {OSE.thief[Math.min(14, Math.max(1, char.level))]?.bs || 'x2'})
                </button>
              </div>
            )}

            {/* MATRIZ DE COMBATE 9..0 */}
            <div className="combat-matrix">
              {[9, 8, 7, 6, 5, 4, 3, 2, 1, 0].map((acD) => (
                <div className="matrix-col" key={acD}>
                  <div className="matrix-header-box">{acD}</div>
                  <input type="text" readOnly value={Math.max(2, Math.min(20, combatInfo.g - acD))} />
                </div>
              ))}
            </div>
            <div className="flex justify-between align-center mt-5">
              <span className="italic" style={{ fontSize: '0.75rem' }}>
                CAD: Matriz de impacto
              </span>
              <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1rem', fontWeight: 'bold' }}>
                GAC0 <input type="number" readOnly value={combatInfo.g} style={{ width: '36px', borderBottom: '2px solid var(--border-color)', textAlign: 'center', fontWeight: 'bold' }} />
              </span>
            </div>

          </div>

          {/* COLUMNA DERECHA */}
          <div className="print-col-right">
            <div className="print-portrait-container">
              <div className="print-portrait-box" />
              <div className="print-portrait-caption">Retrato del personaje</div>
            </div>

            <h2>Tiradas de Salvación</h2>
            <div className="flex-col">
              {(
                [
                  ['save-m', 'M', 'Muerte, veneno', baseSaves[0], false],
                  ['save-v', 'V', 'Varitas mágicas', baseSaves[1], true],
                  ['save-p', 'P', 'Parálisis, petrificación', baseSaves[2], false],
                  ['save-a', 'A', 'Ataques de aliento', baseSaves[3], false],
                  ['save-h', 'H', 'Hechizos, cetros, bastones', baseSaves[4], true],
                ] as [string, string, string, number, boolean][]
              ).map(([sid, letter, desc, val, wis]) => (
                <div className="stat-row" key={sid}>
                  <div
                    className="stat-box clickable"
                    onClick={() => setPreRollTask({ type: 'save', sourceId: sid, title: `Salvación ${desc}`, useWisdom: wis })}
                  >
                    {letter}
                  </div>
                  <div className="stat-input">
                    <input type="number" readOnly value={val} />
                  </div>
                  <div className="stat-desc">
                    <span>{desc}</span>
                  </div>
                </div>
              ))}
              <div className="stat-row">
                <div className="stat-box" style={{ fontSize: '1.3rem' }}>
                  ±
                </div>
                <div className="stat-input">
                  <input type="text" readOnly value={OSE.fS(OSE.gM(effAbilities.sab))} style={{ fontWeight: 'bold' }} />
                </div>
                <div className="stat-desc">
                  <span>Mod. SAB (Varitas/Hechizos)</span>
                </div>
              </div>
              <div style={{ fontSize: '0.75rem', fontStyle: 'italic', marginTop: '2px' }} className="bold">
                Salvación: Tirar &ge; valor en 1d20
              </div>
            </div>

            <div className="mt-10">
              <h2>Movimiento</h2>
              <div className="flex gap-5 mb-4 align-center mov-row">
                <div className="stat-box" style={{ height: '30px', width: '40px', fontSize: '0.85rem' }}>
                  Via
                </div>
                <div className="stat-input" style={{ height: '30px', width: '65px' }}>
                  <input type="text" readOnly value={`${encInfo.overlandMi} mi`} style={{ fontWeight: 'bold' }} />
                </div>
                <div className="italic" style={{ fontSize: '0.75rem', flex: 1 }}>
                  Viaje/Diario
                </div>
              </div>
              <div className="flex gap-5 mb-4 align-center mov-row">
                <div className="stat-box" style={{ height: '30px', width: '40px', fontSize: '0.85rem' }}>
                  Exp
                </div>
                <div className="stat-input" style={{ height: '30px', width: '65px' }}>
                  <input type="text" readOnly value={`${encInfo.explorationFt}’`} style={{ fontWeight: 'bold' }} />
                </div>
                <div className="italic" style={{ fontSize: '0.75rem', flex: 1 }}>
                  Exploración
                </div>
              </div>
              <div className="flex gap-5 mb-5 align-center mov-row">
                <div className="stat-box" style={{ height: '30px', width: '40px', fontSize: '0.85rem' }}>
                  Enc
                </div>
                <div className="stat-input" style={{ height: '30px', width: '65px' }}>
                  <input type="text" readOnly value={`${encInfo.encounterFt}’`} style={{ fontWeight: 'bold' }} />
                </div>
                <div className="italic" style={{ fontSize: '0.75rem', flex: 1 }}>
                  Encuentro (asalto)
                </div>
              </div>
            </div>

            <div id="sec-general-skills" className="hide-in-combat">
              <h2>Habilidades de Aventura</h2>
              <div className="flex-col gap-4">
                {[
                  ['skill-rc-val', 'RC', 'Recolectar', 1],
                  [
                    'skill-et-val',
                    'ET',
                    'Encontrar trampa',
                    char.charClass === 'enano' || (edition === '2026' && ['enano', 'duergar', 'gnomo', 'svirfneblin'].includes(activeRace)) ? 2 : 1,
                  ],
                  ['skill-cz-val', 'CZ', 'Cazar', char.charClass === 'explorador' && edition === '2026' ? 2 : 1],
                  [
                    'skill-ep-val',
                    'EP',
                    'Escuchar puerta',
                    ['enano', 'elfo', 'mediano'].includes(char.charClass) || (edition === '2026' && activeRace !== 'humano') ? 2 : 1,
                  ],
                  ['skill-aa-val', 'AA', 'Abrir puerta', Math.max(1, 2 + OSE.gM(effAbilities.fue))],
                  [
                    'skill-es-val',
                    'ES',
                    'Puerta secreta',
                    char.charClass === 'elfo' || (edition === '2026' && ['elfo', 'semielfo', 'drow'].includes(activeRace)) ? 2 : 1,
                  ],
                  ...(char.charClass === 'enano' || (edition === '2026' && ['enano', 'duergar', 'gnomo', 'svirfneblin'].includes(activeRace))
                    ? [['skill-dc-val', 'DC', 'Detectar construcción', 2]]
                    : []),
                ].map(([id, code, label, val]) => (
                  <div className="stat-row adventure-skill-row" key={String(id)}>
                    <div
                      className="stat-box clickable"
                      style={{ fontSize: '1rem', width: '32px', height: '32px' }}
                      onClick={() => setPreRollTask({ type: 'skill', sourceId: String(id), title: String(label) })}
                    >
                      {code}
                    </div>
                    <div className="stat-input input-with-label" style={{ height: '32px', width: '52px' }}>
                      <input type="number" readOnly value={Number(val)} />
                      <span className="inner-label">-en-6</span>
                    </div>
                    <div className="stat-desc">
                      <span>{label}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {char.charClass === 'ladron' && (
              <div id="sec-thief">
                <h2 className="hide-in-combat">Habilidades de Ladrón</h2>
                <div className="flex-col gap-4">
                  {(() => {
                    const th = OSE.thief[Math.min(14, Math.max(1, char.level))]!;
                    return [
                      ['thief-ac', 'AC', 'Abrir cerraduras', th.ac],
                      ['thief-et', 'ET', 'Encontrar trampas', th.et],
                      ['thief-rb', 'RB', 'Robar bolsillos', th.rb],
                      ['thief-ms', 'MS', 'Moverse en silencio', th.ms],
                      ['thief-es', 'ES', 'Esconderse', th.es],
                      ['thief-em', 'EM', 'Escalar muros', th.em],
                      ['thief-er', 'ER', 'Escuchar ruidos', th.er],
                    ].map(([id, code, label, pct]) => (
                      <div className="stat-row hide-in-combat" key={String(id)}>
                        <div
                          className="stat-box clickable"
                          style={{ fontSize: '1rem', width: '36px', height: '32px' }}
                          onClick={() => setPreRollTask({ type: 'thief', sourceId: String(id), title: String(label), pct: Number(pct) })}
                        >
                          {code}
                        </div>
                        <div className="input-percent">
                          <input type="number" readOnly value={Number(pct)} />
                          <span className="percent-symbol">%</span>
                        </div>
                        <div className="stat-desc">
                          <span>{label}</span>
                        </div>
                      </div>
                    ));
                  })()}
                </div>
              </div>
            )}

            {specialSkills2026 && (
              <div id="sec-specialist-skills" className="hide-in-combat">
                <h2>{specialSkills2026.label}</h2>
                <div className="flex-col gap-4">
                  {specialSkills2026.values.map(([name, val], idx) => {
                    const isPct = val.endsWith('%');
                    const pctNum = isPct ? parseInt(val, 10) : 0;
                    const shortCode = name
                      .split(' ')
                      .map((w) => w[0])
                      .join('')
                      .slice(0, 2)
                      .toUpperCase();
                    return (
                      <div className="stat-row" key={idx}>
                        <div
                          className={`stat-box ${isPct ? 'clickable' : ''}`}
                          style={{ fontSize: '0.9rem', width: '36px', height: '32px' }}
                          onClick={() => {
                            if (isPct) {
                              setPreRollTask({ type: 'specialist_skill', sourceId: `spec_${idx}`, title: name, pct: pctNum });
                            }
                          }}
                        >
                          {shortCode}
                        </div>
                        <div className="stat-input" style={{ width: '74px', height: '32px' }}>
                          <input type="text" readOnly value={val} style={{ fontWeight: 'bold', fontSize: '0.88rem' }} />
                        </div>
                        <div className="stat-desc">
                          <span>{name}</span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
            <div className="traits-lang-grid hide-in-combat">
              <div className="traits-box">
                <h2 style={{ margin: '0 0 4px 0' }}>{edition === '2026' ? 'Rasgos de Raza y Clase' : 'Rasgos de Clase'}</h2>
                <div className="trait-card">
                  <span className="trait-badge">{classMeta.label.toUpperCase()}</span>
                  <div style={{ fontSize: '0.8rem' }}>{classMeta.armorDesc}</div>
                  {edition === '2026' && OSE_2026_CLASSES[char.charClass]?.traits && (
                    <div style={{ fontSize: '0.74rem', marginTop: '3px', color: '#333' }}>
                      {OSE_2026_CLASSES[char.charClass].traits.join(' · ')}
                    </div>
                  )}
                </div>
                {edition === '2026' && OSE_2026_RACES[activeRace] && (
                  <div className="trait-card">
                    <span className="trait-badge">RAZA: {OSE_2026_RACES[activeRace].label.toUpperCase()}</span>
                    <div style={{ fontSize: '0.78rem' }}>
                      {OSE_2026_RACES[activeRace].infravision}. {OSE_2026_RACES[activeRace].traits.join(' · ')}
                    </div>
                  </div>
                )}
                {edition === 'basic' && char.charClass === 'enano' && (
                  <div className="trait-card">
                    <span className="trait-badge">ENANO</span>
                    <div style={{ fontSize: '0.8rem' }}>Infravisión 60’. Detectar construcción 2-en-6.</div>
                  </div>
                )}
                {edition === 'basic' && char.charClass === 'elfo' && (
                  <div className="trait-card">
                    <span className="trait-badge">ELFO</span>
                    <div style={{ fontSize: '0.8rem' }}>Inmune a parálisis de necrófagos. Infravisión 60’.</div>
                  </div>
                )}
                {edition === 'basic' && char.charClass === 'mediano' && (
                  <div className="trait-card">
                    <span className="trait-badge">MEDIANO</span>
                    <div style={{ fontSize: '0.8rem' }}>+1 a distancia, +2 CA vs gigantes.</div>
                  </div>
                )}
              </div>

              <div className="lang-box">
                <div className="flex justify-between align-center mb-4">
                  <h2 style={{ margin: 0 }}>Idiomas</h2>
                  <button
                    type="button"
                    id="btn-choose-languages"
                    className="btn-action clickable"
                    style={{ fontSize: '0.75rem', display: char.languagesFixed ? 'none' : undefined }}
                    onClick={() => setShowLanguageModal(true)}
                  >
                    + ELEGIR IDIOMAS
                  </button>
                </div>
                <div className="flex flex-col gap-4" style={{ flex: 1 }}>
                  <div className="flex flex-wrap gap-4 align-center">
                    <span className="trait-badge" style={{ margin: 0, fontSize: '0.75rem' }}>
                      {effAbilities.int >= 9 ? 'INSTRUIDO' : effAbilities.int >= 6 ? 'BÁSICO' : 'ANALFABETO'}
                    </span>
                    <span
                      className="trait-badge"
                      style={{
                        margin: 0,
                        fontSize: '0.72rem',
                        background: isLangOverLimit ? '#b71c1c' : '#444',
                      }}
                    >
                      Extras INT: {extraSelectedTokens.length}/{maxExtraLanguages}
                    </span>
                  </div>
                  <textarea
                    className="notes-area clickable"
                    readOnly
                    title={char.languagesFixed ? 'Idiomas fijados' : 'Pulsa para gestionar idiomas según tu Inteligencia'}
                    style={{ minHeight: '55px', fontSize: '0.88rem', flex: 1, cursor: char.languagesFixed ? 'default' : 'pointer' }}
                    value={char.languages}
                    onClick={() => {
                      if (!char.languagesFixed) setShowLanguageModal(true);
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ================= PAGINA 2 ================= */}
        <div className="page-break hide-in-combat">PÁGINA 2: MAGIA, EQUIPO Y EXPERIENCIA</div>

        <div className="print-page-2-grid">
          <div className="print-col-left">
            <div className="p2-gear">
              <h2>Sobrecarga y Peso Total</h2>
              <div className="encumbrance-bar">
                <div className={`enc-bracket ${encInfo.bracketIndex === 0 ? 'active' : ''}`}>
                  0-400 mo
                  <br />
                  <b>120’ (40’)</b>
                </div>
                <div className={`enc-bracket ${encInfo.bracketIndex === 1 ? 'active' : ''}`}>
                  401-600 mo
                  <br />
                  <b>90’ (30’)</b>
                </div>
                <div className={`enc-bracket ${encInfo.bracketIndex === 2 ? 'active' : ''}`}>
                  601-800 mo
                  <br />
                  <b>60’ (20’)</b>
                </div>
                <div className={`enc-bracket ${encInfo.bracketIndex === 3 ? 'active' : ''}`}>
                  801-1600 mo
                  <br />
                  <b>30’ (10’)</b>
                </div>
              </div>
              <div className="flex justify-between align-center border mt-4" style={{ padding: '4px 6px', background: 'var(--surface-panel)' }}>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.95rem', fontWeight: 'bold' }}>
                  PESO TOTAL (1 moneda = 1 mo):
                </span>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1.1rem', fontWeight: 'bold', color: encInfo.overburdened ? '#b71c1c' : 'var(--text-color)' }}>
                  {encInfo.totalWeightMo} mo ({encInfo.coinWeightMo} mon + {encInfo.gearWeightMo} eq)
                </span>
              </div>

              <div className="flex justify-between align-center mt-5 hide-in-combat">
                <h3 style={{ margin: 0 }}>Tesoro ({encInfo.totalCoinsCount} monedas = {encInfo.coinWeightMo} mo peso)</h3>
                {!char.initialGoldRolled && (
                  <button
                    type="button"
                    id="btn-initial-gold"
                    className="btn-action clickable"
                    style={{ fontSize: '0.75rem' }}
                    onClick={handleRollInitialGold}
                  >
                    ORO INICIAL (3d6×10)
                  </button>
                )}
              </div>

              <div className="hide-in-combat" style={{ gridTemplateColumns: 'repeat(5, 1fr)', gap: '3px', marginTop: '3px', display: 'grid', alignItems: 'stretch' }}>
                {(
                  [
                    ['mp', 'Plat (mp)'],
                    ['mo', 'Oro (mo)'],
                    ['me', 'Elec (me)'],
                    ['ml', 'Plata (ml)'],
                    ['mc', 'Cobre (mc)'],
                  ] as [keyof CharacterState['coins'], string][]
                ).map(([ck, label]) => (
                  <div className="border text-center flex-col justify-between" style={{ padding: '4px 2px' }} key={ck}>
                    <span style={{ fontSize: '0.65rem', fontWeight: 'bold' }}>{label}</span>
                    <input
                      type="number"
                      value={char.coins[ck]}
                      min={0}
                      onChange={(e) =>
                        setChar((p) => ({
                          ...p,
                          coins: { ...p.coins, [ck]: Math.max(0, parseInt(e.target.value, 10) || 0) },
                        }))
                      }
                      style={{ textAlign: 'center', fontSize: '1.05rem', fontWeight: 'bold', width: '100%' }}
                    />
                  </div>
                ))}
              </div>

              <div className="flex justify-between align-center mt-5 flex-wrap gap-4">
                <h3>Inventario y Equipo</h3>
                <div className="flex gap-4">
                  {isConnected && partyPeers.length > 0 && (
                    <button type="button" className="btn-transfer-inline" onClick={() => setShowTransferModal(true)}>
                      TRASPASAR
                    </button>
                  )}
                  <button type="button" className="btn-action" onClick={() => setShowShopModal(true)}>
                    + Tienda
                  </button>
                  <button
                    type="button"
                    className="btn-action"
                    onClick={() =>
                      setChar((p) => ({
                        ...p,
                        equipment: [...p.equipment, { id: `eq_${Date.now()}`, name: 'Nuevo objeto', weight: 10, equipped: true }],
                      }))
                    }
                  >
                    + Añadir Objeto
                  </button>
                </div>
              </div>

              {thrownPendingEntries.length > 0 && (
                <div
                  id="thrown-recovery-banner"
                  className="border mt-4"
                  style={{ background: '#fff3cd', borderColor: '#ffeeba', padding: '6px 8px', color: '#664d03' }}
                >
                  <div className="flex justify-between align-center flex-wrap gap-4 mb-4">
                    <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 'bold', fontSize: '0.84rem' }}>
                      ARMAS ARROJADAS EN EL SUELO:
                    </span>
                    <div className="flex gap-4">
                      <button type="button" className="btn-action" style={{ background: '#1b5e20', fontSize: '0.72rem' }} onClick={recoverAllThrown}>
                        Recoger Todo
                      </button>
                      <button type="button" className="btn-action btn-danger" style={{ fontSize: '0.72rem' }} onClick={discardAllThrown}>
                        Descartar Todo
                      </button>
                    </div>
                  </div>
                  <div className="flex-col gap-4">
                    {thrownPendingEntries.map(([name, count]) => (
                      <div key={name} className="flex justify-between align-center gap-4" style={{ fontSize: '0.8rem' }}>
                        <span>
                          <strong>{name}</strong> (×{count})
                        </span>
                        <div className="flex gap-4">
                          <button type="button" className="btn-action" style={{ background: '#1b5e20', fontSize: '0.7rem', padding: '2px 6px' }} onClick={() => recoverThrownWeapon(name)}>
                            Recoger
                          </button>
                          <button type="button" className="btn-action btn-danger" style={{ fontSize: '0.7rem', padding: '2px 6px' }} onClick={() => discardThrownWeapon(name)}>
                            Descartar
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="border mt-4" style={{ padding: '5px' }}>
                <div className="flex justify-between italic" style={{ fontSize: '0.75rem', borderBottom: '1px solid black', paddingBottom: '2px' }}>
                  <span>Descripción del objeto</span>
                  <span style={{ width: '80px', textAlign: 'center' }}>Peso (mo)</span>
                </div>
                <div className="flex-col gap-4 mt-4">
                  {char.equipment.length === 0 && (
                    <div className="italic text-muted text-center" style={{ padding: '8px', fontSize: '0.82rem' }}>
                      Mochila vacía. Usa "+ Tienda" o "+ Añadir Objeto".
                    </div>
                  )}
                  {char.equipment.map((item) => {
                    const torch = isTorchItem(item.name);
                    const lantern = isLanternItem(item.name);
                    const lightVisible = (torch || lantern) && settings.trackerMode !== 'disabled';
                    const scroll = isScrollItem(item.name);
                    const scrollInfo = scroll ? getScrollSpellInfo(item.name, edition) : null;
                    const magicAcc = isMagicAccessory(item.name);
                    const cleanItemName = item.name.replace(/\(x\d+\)$|x\s*\d+$/i, '').trim();
                    const isEquippedArmor = selectedArmorFilter !== 'none' && cleanItemName === selectedArmorFilter;
                    const isEquippedShield =
                      char.useShield &&
                      acInfo.shieldApplied > 0 &&
                      /escudo|rodela|broquel|paves|tarja/i.test(cleanItemName);
                    const isEquippedMelee =
                      Boolean(activeMeleeWeapon) &&
                      activeMeleeWeapon.name !== 'Desarmado (1d2)' &&
                      (activeMeleeWeapon.name === cleanItemName || activeMeleeWeapon.name.startsWith(`${cleanItemName} (`));
                    const isEquippedMissile =
                      Boolean(activeMissileWeapon) &&
                      (activeMissileWeapon.name === cleanItemName ||
                        activeMissileWeapon.name === `${cleanItemName} (Arroj.)` ||
                        activeMissileWeapon.name.startsWith(`${cleanItemName} (`));
                    const isGearEquipped = isEquippedArmor || isEquippedShield || isEquippedMelee || isEquippedMissile;
                    return (
                      <div className="item-row" key={item.id}>
                        {lightVisible && (() => {
                          const lCounts = getLightInventoryCounts(char.equipment);
                          const badgeTitle = torch
                            ? `Quedan ${lCounts.torchCount} antorcha(s). Pulsa para preparar nueva (6T).`
                            : `Aceite en mochila: ${lCounts.oilCount} frasco(s). Pulsa para consumir 1 frasco y rellenar (24T).`;
                          return (
                            <div className="flex align-center gap-2 flex-shrink-0">
                              <label className="magic-switch" title={torch ? 'Encender / Apagar antorcha' : 'Encender / Apagar linterna'}>
                                <input
                                  type="checkbox"
                                  checked={torch ? char.torchActive : char.lanternActive}
                                  onChange={() => toggleLightSource(torch ? 'torch' : 'lantern')}
                                />
                                <span className="magic-slider" />
                              </label>
                              <span
                                className="trait-badge"
                                style={{
                                  margin: 0,
                                  fontSize: '0.72rem',
                                  background: (torch ? char.torchActive : char.lanternActive) ? '#000' : '#666',
                                  padding: '2px 5px',
                                  cursor: 'pointer',
                                }}
                                title={badgeTitle}
                                onClick={() => refillLightSource(torch ? 'torch' : 'lantern')}
                              >
                                {torch ? `${char.torchTurns}/6T` : `${char.lanternTurns}/24T`} ↺
                              </span>
                            </div>
                          );
                        })()}
                        {!lightVisible && scroll && (
                          <div className="flex align-center gap-2 flex-shrink-0">
                            <button
                              type="button"
                              className="btn-action clickable"
                              style={{ padding: '2px 5px', fontSize: '0.72rem', background: '#000', color: '#fff' }}
                              onClick={() => castScrollItem(item)}
                            >
                              LANZAR
                            </button>
                            {scrollInfo && (
                              <button
                                type="button"
                                className="spell-link-btn"
                                style={{ padding: '1px 4px', fontSize: '0.7rem' }}
                                onClick={() => setSpellInfoModal(scrollInfo.sD)}
                              >
                                INFO
                              </button>
                            )}
                          </div>
                        )}
                        {!lightVisible && !scroll && magicAcc && (
                          <label className="magic-switch" title="Equipado (activado) / En mochila (desactivado)">
                            <input
                              type="checkbox"
                              checked={item.equipped}
                              onChange={(e) =>
                                setChar((p) => ({
                                  ...p,
                                  equipment: p.equipment.map((x) => (x.id === item.id ? { ...x, equipped: e.target.checked } : x)),
                                }))
                              }
                            />
                            <span className="magic-slider" />
                          </label>
                        )}
                        {!lightVisible && !scroll && !magicAcc && isGearEquipped && (
                          <span
                            className="trait-badge"
                            style={{
                              margin: 0,
                              fontSize: '0.62rem',
                              padding: '2px 5px',
                              background: '#166534',
                              color: '#fff',
                              flexShrink: 0,
                            }}
                            title="Equipo activo en combate"
                          >
                            EQUIPADO
                          </span>
                        )}
                        <input
                          type="text"
                          value={item.name}
                          onChange={(e) => {
                            const val = e.target.value;
                            setChar((p) => {
                              const nextEq = p.equipment.map((x) => (x.id === item.id ? { ...x, name: val } : x));
                              const san = sanitizeLightState({ ...p, equipment: nextEq });
                              return {
                                ...p,
                                equipment: nextEq,
                                torchActive: san.torchActive,
                                torchTurns: san.torchTurns,
                                lanternActive: san.lanternActive,
                                lanternTurns: san.lanternTurns,
                              };
                            });
                          }}
                        />
                        <input
                          type="number"
                          value={item.weight}
                          min={0}
                          onChange={(e) =>
                            setChar((p) => ({
                              ...p,
                              equipment: p.equipment.map((x) => (x.id === item.id ? { ...x, weight: Math.max(0, parseInt(e.target.value, 10) || 0) } : x)),
                            }))
                          }
                        />
                        <button
                          type="button"
                          className="btn-action clickable"
                          style={{ padding: '2px 6px', fontSize: '0.68rem', background: '#856404', color: '#fff' }}
                          title="Dejar caer al suelo"
                          onClick={() => dropEquipmentItem(item)}
                        >
                          Soltar
                        </button>
                        <button
                          type="button"
                          className="btn-delete"
                          onClick={() =>
                            setChar((p) => {
                              const nextEq = p.equipment.filter((x) => x.id !== item.id);
                              const san = sanitizeLightState({ ...p, equipment: nextEq });
                              return {
                                ...p,
                                equipment: nextEq,
                                torchActive: san.torchActive,
                                torchTurns: san.torchTurns,
                                lanternActive: san.lanternActive,
                                lanternTurns: san.lanternTurns,
                              };
                            })
                          }
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          <div className="print-col-right">
            {(canTurnUndead || spellCastConfigs.length > 0) && (
              <div className="p2-priority-magic">
          {canTurnUndead && (
            <div id="sec-turn-undead">
              <div className="flex align-center justify-between mb-4">
                <h2 style={{ margin: 0 }}>
                  Expulsar Muertos {char.charClass === 'paladin' ? `(Paladín Nv ${Math.max(1, char.level - 2)})` : ''}
                </h2>
                <button
                  type="button"
                  className="btn-action clickable"
                  style={{ fontSize: '0.8rem' }}
                  onClick={() => initSheetRoll({ type: 'turn_undead', sourceId: 'turn', title: 'Expulsar Muertos' })}
                >
                  TIRAR 2d6
                </button>
              </div>
              <table className="turn-table">
                <thead>
                  <tr>
                    <th>Esq</th>
                    <th>Zom</th>
                    <th>Nec</th>
                    <th>Esp</th>
                    <th>Apa</th>
                    <th>Mom</th>
                    <th>Alb</th>
                    <th>Vam</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    {(
                      OSE.tUndead[Math.min(11, char.charClass === 'paladin' ? Math.max(1, char.level - 2) : char.level)] || [
                        '7',
                        '9',
                        '11',
                        '—',
                        '—',
                        '—',
                        '—',
                        '—',
                      ]
                    ).map((v, idx) => (
                      <td key={idx}>
                        <input type="text" readOnly value={v} />
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {/* MAGIA (ARCANA / DIVINA / DRUÍDICA / ILUSIONISTA) */}
          {spellCastConfigs.map((cfg) => {
            let maxUsableIdx = -1;
            cfg.slots.forEach((slots, idx) => {
              const lvl = idx + 1;
              const hasSpells = char.spells.some(
                (s) => s.level === lvl && (!s.school || s.school === cfg.stateSchool || spellCastConfigs.length === 1)
              );
              if (slots > 0 || hasSpells) maxUsableIdx = idx;
            });
            const visibleSlots = maxUsableIdx >= 0 ? cfg.slots.slice(0, maxUsableIdx + 1) : [];

            return (
              <div
                key={`${cfg.schoolKey}-${cfg.stateSchool}`}
                id={cfg.stateSchool === 'arcane' ? 'sec-arcane-spells' : 'sec-divine-spells'}
              >
                <h2>{cfg.title}</h2>
                {visibleSlots.length === 0 ? (
                  <div className="italic text-muted" style={{ fontSize: '0.8rem', padding: '6px 0' }}>
                    Sin ranuras de conjuro disponibles en este nivel.
                  </div>
                ) : (
                  <>
                    <div
                      className="spell-slots-grid"
                      style={{ gridTemplateColumns: `repeat(${visibleSlots.length}, minmax(48px, 84px))` }}
                    >
                      {visibleSlots.map((slots, idx) => (
                        <div className="slot-card" key={idx}>
                          <div className="slot-header">NV {idx + 1}</div>
                          <input type="number" readOnly value={slots} />
                        </div>
                      ))}
                    </div>
                    {visibleSlots.map((_, idx) => {
                      const lvl = idx + 1;
                      const mySpells = char.spells.filter(
                        (s) => s.level === lvl && (!s.school || s.school === cfg.stateSchool || spellCastConfigs.length === 1)
                      );
                      return (
                        <div className="spell-level-block" key={lvl}>
                          <div className="spell-level-header">
                            <h3>Nivel {lvl}</h3>
                            <button
                              type="button"
                              className="btn-action"
                              onClick={() => {
                                const maxSlots = cfg.slots[idx] || 0;
                                if (mySpells.length >= maxSlots) {
                                  setDialog({
                                    title: 'LÍMITE DE CONJUROS',
                                    message: `Ya has memorizado el máximo permitido para Nivel ${lvl} (${maxSlots} ranura${maxSlots === 1 ? '' : 's'}).`,
                                    mode: 'alert',
                                  });
                                  return;
                                }
                                setSpellModalTarget({ school: cfg.schoolKey, level: lvl });
                              }}
                            >
                              + Añadir
                            </button>
                          </div>
                          <div className="flex-col gap-4">
                            {mySpells.map((sp) => {
                              const def = findSpellData(sp.dbName, edition);
                              return (
                                <div className="spell-row" key={sp.id}>
                                  <div className="spell-row-top">
                                    <input
                                      type="checkbox"
                                      checked={sp.spent}
                                      title="Marcar conjuro gastado"
                                      onChange={(e) =>
                                        setChar((p) => ({
                                          ...p,
                                          spells: p.spells.map((x) => (x.id === sp.id ? { ...x, spent: e.target.checked } : x)),
                                        }))
                                      }
                                    />
                                    <span className="spell-name-input" style={{ textDecoration: sp.spent ? 'line-through' : 'none', opacity: sp.spent ? 0.5 : 1 }}>
                                      {sp.displayName}
                                    </span>
                                  </div>
                                  <div className="spell-row-actions">
                                    {sp.isReversible && (
                                      <button
                                        type="button"
                                        className="spell-link-btn"
                                        title="Alternar forma reversible"
                                        style={{ background: sp.useReversed ? '#000' : '#eee', color: sp.useReversed ? '#fff' : '#000' }}
                                        onClick={() => {
                                          const parts = sp.dbName.split('↔').map((t) => t.trim());
                                          const nextRev = !sp.useReversed;
                                          const nextDisplay = nextRev && parts[1] ? parts[1] : parts[0];
                                          setChar((p) => ({
                                            ...p,
                                            spells: p.spells.map((x) => (x.id === sp.id ? { ...x, useReversed: nextRev, displayName: nextDisplay } : x)),
                                          }));
                                        }}
                                      >
                                        ↔
                                      </button>
                                    )}
                                    {def && (
                                      <button
                                        type="button"
                                        className="btn-action"
                                        style={{ padding: '2px 6px', fontSize: '0.72rem', opacity: sp.spent ? 0.4 : 1 }}
                                        disabled={sp.spent}
                                        onClick={() => initSheetSpellCast(def, sp.displayName, sp.id, false)}
                                      >
                                        LANZAR
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      className="spell-link-btn"
                                      onClick={() => {
                                        if (def) setSpellInfoModal(def);
                                      }}
                                    >
                                      INFO
                                    </button>
                                    <button
                                      type="button"
                                      className="btn-delete"
                                      onClick={() => setChar((p) => ({ ...p, spells: p.spells.filter((x) => x.id !== sp.id) }))}
                                    >
                                      ✕
                                    </button>
                                  </div>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </>
                )}
              </div>
            );
          })}
            </div>
            )}

            <div className="p2-meta">
              {/* RELOJ DE EXPLORACIÓN */}
              {settings.trackerMode !== 'disabled' && settings.trackerMode !== 'floating' && (
                <div className="mt-5 border hide-in-combat" style={{ padding: '6px', background: 'var(--surface-panel)' }} id="sec-time-tracker">
                  <div className="flex justify-between align-center mb-5" style={{ borderBottom: '1px solid #aaa', paddingBottom: '3px' }}>
                    <h3 style={{ margin: 0 }}>Reloj de Exploración</h3>
                    <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.8rem', fontWeight: 'bold' }}>
                      {clock.hour >= 6 && clock.hour < 12 ? 'MAÑANA' : clock.hour >= 12 && clock.hour < 20 ? 'TARDE' : 'NOCHE'}
                    </span>
                  </div>
                  <div className="flex align-center gap-8 mb-5">
                    <div className="flex-col">
                      <span className="italic" style={{ fontSize: '0.7rem' }}>
                        Día
                      </span>
                      <input
                        type="number"
                        value={clock.day}
                        min={1}
                        onChange={(e) => setClock((p) => ({ ...p, day: Math.max(1, parseInt(e.target.value, 10) || 1) }))}
                        style={{ width: '45px', fontWeight: 'bold', border: '2px solid black', background: '#fff', textAlign: 'center', height: '28px' }}
                      />
                    </div>
                    <div className="flex-col">
                      <span className="italic" style={{ fontSize: '0.7rem' }}>
                        Hora
                      </span>
                      <input
                        type="text"
                        readOnly
                        value={`${String(clock.hour).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')}`}
                        style={{ width: '70px', fontFamily: 'var(--font-heading)', fontWeight: 'bold', border: '2px solid black', background: '#fff', textAlign: 'center', height: '28px' }}
                      />
                    </div>
                    <div className="flex-col" style={{ flex: 1 }}>
                      <span className="italic" style={{ fontSize: '0.7rem' }}>
                        Avanzar Tiempo
                      </span>
                      <div className="flex gap-4">
                        <button type="button" className="hp-btn flex-1" style={{ height: '28px' }} onClick={() => applyLocalTimeEffects(1)}>
                          +1 TURNO
                        </button>
                        <button type="button" className="hp-btn flex-1" style={{ height: '28px' }} onClick={handleShortRest}>
                          DESCANSO
                        </button>
                        <button type="button" className="hp-btn flex-1" style={{ height: '28px' }} onClick={() => applyLocalTimeEffects(6)}>
                          +1 HORA
                        </button>
                      </div>
                    </div>
                  </div>
                  <div className="turn-boxes-grid">
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <div
                        key={n}
                        className={`turn-box-item ${n === 6 ? 'rest-box' : ''} ${clock.fatigue >= n ? (n === 6 ? 'exhausted' : 'active') : ''}`}
                      >
                        {n === 6 ? '! 6' : n}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="mt-5 border hide-in-combat" style={{ padding: '6px' }}>
                <div className="flex justify-between align-center mb-5" style={{ borderBottom: '1px solid #aaa', paddingBottom: '3px' }}>
                  <h3 style={{ margin: 0 }}>Experiencia</h3>
                  <span className="trait-badge" style={{ margin: 0, fontSize: '0.75rem' }}>
                    BONO PX: {OSE.fS(xpMod)}%
                  </span>
                </div>
                <div className="flex align-center gap-5 mb-5">
                  <div className="flex-col" style={{ flex: 1 }}>
                    <span className="italic" style={{ fontSize: '0.7rem' }}>
                      PX a cobrar
                    </span>
                    <div className="flex align-center gap-4">
                      <input
                        type="number"
                        placeholder="0"
                        value={xpSessionInput}
                        onChange={(e) => setXpSessionInput(e.target.value)}
                        style={{ fontSize: '1.1rem', fontWeight: 'bold', border: '2px solid var(--border-color)', textAlign: 'center', height: '30px' }}
                      />
                      <button
                        type="button"
                        className="hp-btn"
                        style={{ height: '30px', width: '55px', fontSize: '0.75rem' }}
                        onClick={() => {
                          const applied = applySessionXP();
                          if (applied !== null) {
                            setDialog({ title: 'EXPERIENCIA', message: `Cobrados ${applied} PX (bono ${OSE.fS(xpMod)}%).`, mode: 'alert' });
                          }
                        }}
                      >
                        COBRAR
                      </button>
                    </div>
                  </div>
                  <div className="flex-col" style={{ flex: 1 }}>
                    <span className="italic" style={{ fontSize: '0.7rem' }}>
                      PX Totales
                    </span>
                    <input
                      type="number"
                      value={char.xp}
                      onChange={(e) => setChar((p) => ({ ...p, xp: Math.max(0, parseInt(e.target.value, 10) || 0) }))}
                      style={{ fontSize: '1.15rem', fontWeight: 'bold', border: '2px solid var(--border-color)', textAlign: 'center', height: '30px' }}
                    />
                  </div>
                </div>
                <div className="flex align-center gap-5">
                  <div className="stat-box" style={{ height: '30px', width: '45px', fontSize: '0.9rem' }}>
                    Sig.
                  </div>
                  <div className="stat-input" style={{ flex: 1, height: '30px' }}>
                    <input
                      type="text"
                      readOnly
                      value={(OSE.xp[char.charClass] || OSE.xp.guerrero)[char.level] ? `${(OSE.xp[char.charClass] || OSE.xp.guerrero)[char.level]} PX` : 'Máx'}
                      style={{ fontSize: '1rem', fontWeight: 'bold' }}
                    />
                  </div>
                  <button
                    type="button"
                    className="hp-btn clickable"
                    style={{ fontSize: '0.8rem', height: '30px', padding: '0 8px' }}
                    onClick={() => {
                      const nextLvl = Math.min(classMeta.maxLevel, char.level + 1);
                      handleLevelDropdownChange(nextLvl);
                    }}
                  >
                    +LVL
                  </button>
                </div>
              </div>

              <div className="hide-in-combat">
                <h2 className="mt-5">Seguidores y Mercenarios</h2>
                <div className="box-container flex-col gap-5">
                  {(() => {
                    const maxRetainers = OSE.gMaxRetainers(effAbilities.car);
                    const baseLoyalty = OSE.gRetainerLoyalty(effAbilities.car);
                    const allAllies = combatants.filter((c) => Boolean(c.isNpcAlly) && !c.hasFled);
                    const isUnderMyCommand = (a: Combatant) =>
                      Boolean(
                        (a.allyMeta?.patronPeerId && myPeerId && a.allyMeta.patronPeerId === myPeerId) ||
                          (a.allyMeta?.patronName && char.name && a.allyMeta.patronName === char.name)
                      );
                    const myRetainers = allAllies.filter((a) => isUnderMyCommand(a) && (a.allyMeta?.kind === 'retainer' || a.isRetainer));
                    const myMercenaries = allAllies.filter((a) => isUnderMyCommand(a) && !(a.allyMeta?.kind === 'retainer' || a.isRetainer));
                    const sortedAllies = [...allAllies].sort((a, b) => Number(isUnderMyCommand(b)) - Number(isUnderMyCommand(a)));

                    return (
                      <>
                        <div className="flex justify-between align-center flex-wrap gap-4 border-bottom pb-2" style={{ fontSize: '0.78rem' }}>
                          <span style={{ fontVariantNumeric: 'tabular-nums' }}>
                            <strong>Cupo CAR {effAbilities.car}:</strong> {myRetainers.length}/{maxRetainers} Seguidores · <strong>Lealtad base:</strong> {baseLoyalty}
                          </span>
                          <span className="text-muted" style={{ fontVariantNumeric: 'tabular-nums' }}>
                            Mercenarios a tus órdenes: <strong>{myMercenaries.length}</strong> (sin límite CAR)
                          </span>
                        </div>
                        {sortedAllies.length === 0 ? (
                          <div className="italic text-muted" style={{ fontSize: '0.78rem' }}>
                            Sin seguidores ni mercenarios activos en la mesa. Solo el Árbitro los crea, mueve y dirige en combate.
                          </div>
                        ) : (
                          <div className="flex-col gap-4">
                            {sortedAllies.map((a) => {
                              const isMine = isUnderMyCommand(a);
                              const isRet = Boolean(a.allyMeta?.kind === 'retainer' || a.isRetainer);
                              const showHp = playerHpVisibility === 'party' || isMine;
                              const acDisp = char.acSystem === 'asc' ? a.ac : 19 - a.ac;
                              const fallen = a.isDead || a.hp <= 0;
                              return (
                                <div
                                  key={a.id}
                                  className="border padding-6"
                                  style={{
                                    background: fallen ? '#fef2f2' : isMine ? '#eff6ff' : '#f8fafc',
                                    borderColor: fallen ? '#fca5a5' : isMine ? '#93c5fd' : '#cbd5e1',
                                    fontSize: '0.78rem',
                                  }}
                                >
                                  <div className="flex justify-between align-center flex-wrap gap-4">
                                    <div className="flex align-center gap-4 flex-wrap">
                                      <strong>{a.name}</strong>
                                      <span
                                        style={{
                                          fontSize: '0.68rem',
                                          fontWeight: 'bold',
                                          padding: '1px 5px',
                                          background: isRet ? '#1e3a8a' : '#475569',
                                          color: '#fff',
                                        }}
                                      >
                                        {isRet ? `SEGUIDOR · Nv.${a.allyMeta?.level ?? 1}` : 'MERCENARIO'}
                                      </span>
                                      {a.allyMeta?.archetype && (
                                        <span className="text-muted">{a.allyMeta.archetype}</span>
                                      )}
                                    </div>
                                    <span
                                      style={{
                                        fontSize: '0.72rem',
                                        fontWeight: 'bold',
                                        color: fallen ? '#b91c1c' : isMine ? '#1d4ed8' : '#475569',
                                      }}
                                    >
                                      {fallen ? 'ABATIDO' : a.isFleeing ? 'HUYENDO' : isMine ? 'A tus órdenes' : `Órdenes: ${a.allyMeta?.patronName || 'Grupo'}`}
                                    </span>
                                  </div>
                                  <div className="mt-1" style={{ fontVariantNumeric: 'tabular-nums', color: '#1e293b' }}>
                                    CA {acDisp} · PG {showHp ? `${a.hp}/${a.maxHp}` : '—'} · MV {a.speedFeet}’ · {isRet ? 'Lealtad' : 'Moral'} {a.morale}
                                    {a.attacks.length > 0 && ` · Atq: ${a.attacks.map((x) => `${x.name} (${x.dmg})`).join(', ')}`}
                                  </div>
                                  {(a.allyMeta?.wageDesc || a.allyMeta?.notes) && (
                                    <div className="text-muted mt-1" style={{ fontSize: '0.72rem' }}>
                                      {a.allyMeta?.wageDesc && (
                                        <span>
                                          Trato: {a.allyMeta.wageDesc}
                                          {isRet && (a.allyMeta.xpEarned || 0) > 0 ? ` · ${a.allyMeta.xpEarned} PX` : ''}
                                        </span>
                                      )}
                                      {a.allyMeta?.wageDesc && a.allyMeta?.notes ? ' · ' : ''}
                                      {a.allyMeta?.notes && <span>{a.allyMeta.notes}</span>}
                                    </div>
                                  )}
                                </div>
                              );
                            })}
                            <div className="italic text-muted" style={{ fontSize: '0.72rem' }}>
                              Solo el Árbitro puede gestionar, mover o dirigir a seguidores y mercenarios.
                            </div>
                          </div>
                        )}
                      </>
                    );
                  })()}
                </div>

                <h2 className="mt-5">Otras Notas y Aventuras</h2>
                <div className="box-container">
                  <textarea
                    className="notes-area"
                    style={{ minHeight: '110px' }}
                    placeholder="Notas..."
                    value={char.notes}
                    onChange={(e) => setChar((p) => ({ ...p, notes: e.target.value }))}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>

        <div className="bottom-actions-container">
            <div className="action-btn-grid hide-in-combat">
              <button type="button" className="btn-rest" style={{ justifyContent: 'center' }} onClick={() => setShowExportModal(true)}>
                EXPORTAR FICHA
              </button>
              <button type="button" className="btn-rest" style={{ background: '#444', justifyContent: 'center' }} onClick={() => importInputRef.current?.click()}>
                IMPORTAR FICHA
              </button>
              <input
                ref={importInputRef}
                type="file"
                accept=".json"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  const r = new FileReader();
                  r.onload = (ev) => {
                    try {
                      const data = JSON.parse(String(ev.target?.result));
                      setChar({ ...createDefaultCharacter(edition), ...data, edition, wizardCompleted: true });
                      setWizStep(-1);
                    } catch {
                      setDialog({ title: 'ERROR', message: 'Archivo JSON inválido.', mode: 'alert' });
                    }
                  };
                  r.readAsText(f);
                }}
              />
            </div>

            <div className="flex justify-center align-center gap-10 mt-4 flex-wrap" style={{ width: '100%' }}>
              <button type="button" className="btn-rest hide-in-combat" style={{ padding: '6px 16px' }} onClick={() => setShowSettingsModal(true)}>
                <span>AJUSTES</span>
              </button>
              {hasAnyCropToReopen && (
                <button
                  type="button"
                  className="btn-rest"
                  style={{ padding: '6px 12px', fontSize: '0.78rem' }}
                  onClick={handleReopenLastCrop}
                >
                  <span>MOSTRAR ESCENA</span>
                </button>
              )}
              <button
                type="button"
                id="btn-connect-table"
                className={`btn-plug ${isConnected ? 'connected' : ''}`}
                title={
                  isConnected
                    ? isTelegramRoomCode(roomCode)
                      ? `Conectado a @${extractDmFromRoomCode(roomCode)} (Telegram)`
                      : `Conectado a ${roomCode}`
                    : 'Conectar a la Mesa'
                }
                onClick={() => {
                  setTgConnectError(null);
                  setTgResolveHint(null);
                  setShowConnectModal(true);
                  if (connectionMode === 'telegram') {
                    void refreshTgInvites();
                  }
                }}
              >
                <svg viewBox="0 0 24 24">
                  <path d="M8 2v4M16 2v4M6 6h12l-1 5a5 5 0 0 1-10 0L6 6z" />
                  <path d="M12 16v6" />
                </svg>
              </button>
            </div>

            <div className="flex justify-center mt-4 hide-in-combat" style={{ width: '100%' }}>
              <button
                type="button"
                className="btn-rest btn-danger"
                style={{ padding: '4px 12px', fontSize: '0.75rem' }}
                onClick={() =>
                  setDialog({
                    title: 'NUEVA FICHA',
                    message: '¿Seguro que deseas borrar la ficha actual y empezar de cero?',
                    mode: 'confirm',
                    onConfirm: () => {
                      const def = createDefaultCharacter(edition);
                      setChar(def);
                      setStatsLocked(false);
                      setLevelLocked(true);
                      setSelectedMeleeName('');
                      setSelectedMissileName('');
                      setSelectedArmorFilter('none');
                      setWizStep(0);
                    },
                  })
                }
              >
                NUEVA FICHA (BORRAR)
              </button>
            </div>
          </div>

          {edition === '2026' && (
            <div className="ose-page-footer hide-in-combat" aria-hidden="true">
              <span>OLD-SCHOOL ESSENTIALS · FICHA DE PERSONAJE 2026</span>
              <span className="ose-page-num-badge">PJ</span>
            </div>
          )}
      {/* BOTÓN FLOTANTE IZQUIERDO HEXAGONAL D20: CONFIRMAR TURNO / DECLARAR EN COMBATE (JUGADOR) */}
      {effectiveCombatActive && (() => {
        const allEnemiesDown = combatants.filter((c) => !c.isPc && !c.isNpcAlly && c.hp > 0 && !c.isDead && !c.isFleeing && !c.hasFled).length === 0 && combatants.some((c) => !c.isPc && !c.isNpcAlly);
        return (
          <div className="fab-left-container" id="player-fab-left-container">
            {combatPhase === 'declaration' && (
              <HexD20Button
                id="fab-player-declaration"
                tone="declaration"
                label={
                  declaredIntent
                    ? declaredIntent.type === 'attack'
                      ? 'ATAQUE'
                      : declaredIntent.type === 'spell'
                        ? 'CONJURO'
                        : declaredIntent.type === 'retreat'
                          ? 'RETIRADA'
                          : declaredIntent.type === 'flee'
                            ? 'HUIDA'
                            : 'EXPULSAR'
                    : 'DECLARAR'
                }
                sublabel={declaredIntent ? '✓ Listo' : 'Intención'}
                onClick={() => setShowIntentModal(true)}
                title={declaredIntent ? 'Cambiar declaración' : 'Declarar intención'}
              />
            )}

            {combatPhase !== 'declaration' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', alignItems: 'center' }}>
                {isAutoDeclaredAction ? (
                  <HexD20Button
                    tone="simultaneous"
                    disabled
                    label={declaredIntent?.type === 'turn_undead' ? 'EXPULSAR' : 'CONJURO'}
                    sublabel={declaredIntent?.type === 'turn_undead' ? 'No muertos' : (declaredIntent?.spellName || '').slice(0, 11)}
                  />
                ) : hasConfirmedTurn ? (
                  <>
                    <button
                      type="button"
                      className="fab-secondary-pill fab-secondary-pill--danger"
                      onClick={() => {
                        if (simActive || (isConnected && clientRef.current)) {
                          sendToHost({ type: 'PLAYER_CANCEL_TURN', payload: {} });
                        }
                        if (declaredIntent?.type === 'spell' && declaredIntent.spellName) {
                          setPlannedTacticalAction({ type: 'spell', spellName: declaredIntent.spellName });
                        } else {
                          setPlannedTacticalAction(null);
                        }
                        setSelectedTargetId(null);
                        setHasConfirmedTurn(false);
                      }}
                      title="Cancelar turno confirmado"
                    >
                      Deshacer
                    </button>
                    <HexD20Button
                      tone="pcs"
                      disabled
                      label="✓ ENVIADO"
                      sublabel="Esperando"
                    />
                  </>
                ) : isMySideTurn ? (
                  <>
                    {plannedTacticalAction && declaredIntent?.type !== 'spell' && (
                      <button
                        type="button"
                        className="fab-secondary-pill fab-secondary-pill--danger"
                        onClick={() => {
                          setPlannedTacticalAction(null);
                          setSelectedTargetId(null);
                          if (simActive || (isConnected && clientRef.current)) {
                            sendToHost({ type: 'TACTICAL_TARGET_PREVIEW', payload: { action: null } });
                          }
                        }}
                        title="Anular objetivo o ataque elegido"
                      >
                        ✕ Anular
                      </button>
                    )}
                    {declaredIntent?.type === 'spell' && declaredIntent.spellName && getSpellTargetRequirement(declaredIntent.spellName) !== 'none' && (
                      <button
                        type="button"
                        className="fab-secondary-pill"
                        style={{ background: '#6b21a8', color: '#fff', borderColor: '#3b0764' }}
                        onClick={() => {
                          const req = getSpellTargetRequirement(declaredIntent.spellName!);
                          if (req !== 'none') {
                            setPendingDeclSpell({ spellName: declaredIntent.spellName!, targetMode: req });
                            setShowPrepSpellModal(true);
                          }
                        }}
                        title="Elegir o cambiar objetivo del conjuro"
                      >
                        {plannedTacticalAction?.targetId ? 'Cambiar obj.' : 'Elegir obj.'}
                      </button>
                    )}
                    <HexD20Button
                      id="fab-player-confirm-turn"
                      tone={declaredIntent?.type === 'spell' ? 'simultaneous' : 'pcs'}
                      label="CONFIRMAR"
                      sublabel={
                        plannedTacticalAction?.targetName
                          ? plannedTacticalAction.targetName.slice(0, 10)
                          : declaredIntent?.type === 'spell'
                            ? (declaredIntent.spellName || 'Conjuro').slice(0, 10)
                            : 'Turno'
                      }
                      onClick={confirmTacticalTurn}
                      title="Confirmar tu turno en este asalto"
                    />
                  </>
                ) : allEnemiesDown ? (
                  <HexD20Button
                    tone="pcs"
                    disabled
                    label="SIN ENEMIGOS"
                    sublabel="Saquear libre"
                  />
                ) : (
                  <HexD20Button
                    tone="waiting"
                    disabled
                    label="TURNO"
                    sublabel="Enemigo..."
                  />
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* FAB */}
      {!isDmInspect && (
      <div className="fab-container">
        {canShowReopenBanner && (
          <button
            type="button"
            id="scene-fab"
            className="btn-action clickable"
            style={{ background: '#000', color: '#fff', border: '2px solid #fff', boxShadow: '0 4px 10px rgba(0,0,0,0.45)', fontSize: '0.78rem', padding: '6px 10px' }}
            onClick={handleReopenLastCrop}
          >
            MOSTRAR ESCENA
          </button>
        )}
        {settings.showFreeDiceFab && (
          <button type="button" className="fab-btn" title="Lanzador Libre de Dados" onClick={() => setShowFreeDiceModal(true)}>
            <svg viewBox="0 0 24 24">
              <polygon points="12 2 21 7 21 17 12 22 3 17 3 7" />
              <polygon points="12 6.5 18.5 15 5.5 15" />
              <line x1="12" y1="2" x2="12" y2="6.5" />
              <line x1="21" y1="7" x2="18.5" y2="15" />
              <line x1="21" y1="17" x2="18.5" y2="15" />
              <line x1="12" y1="22" x2="18.5" y2="15" />
              <line x1="12" y1="22" x2="5.5" y2="15" />
              <line x1="3" y1="17" x2="5.5" y2="15" />
              <line x1="3" y1="7" x2="5.5" y2="15" />
            </svg>
          </button>
        )}
        {settings.trackerMode !== 'disabled' && settings.trackerMode !== 'fixed' && (
          <button type="button" id="fab-hourglass" className="fab-btn" title="Avanzar 1 Turno" onClick={() => applyLocalTimeEffects(1, false, true)}>
            <svg viewBox="0 0 24 24">
              <path d="M5 2h14v3l-5 5 5 5v3H5v-3l5-5-5-5V2z" />
              <line x1="7" y1="2" x2="17" y2="2" />
              <line x1="7" y1="22" x2="17" y2="22" />
              <line x1="10" y1="14" x2="14" y2="14" />
            </svg>
          </button>
        )}
      </div>
      )}

      {/* MODALES DEL JUGADOR */}
      {showConnectModal && (
        <div className="modal-overlay" style={{ zIndex: 100040 }} onClick={(e) => { if (e.target === e.currentTarget) setShowConnectModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '390px', width: '100%' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>
                {connectionMode === 'telegram' ? 'CONECTAR POR TELEGRAM' : 'CONEXIÓN A MESA P2P'}
              </h3>
              <button type="button" className="btn-delete" onClick={() => setShowConnectModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '10px' }}>
              {onChangeConnectionMode && (
                <div className="edition-switch-track" role="radiogroup" aria-label="Método de conexión">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={connectionMode === 'telegram'}
                    className={`edition-switch-btn ${connectionMode === 'telegram' ? 'active' : ''}`}
                    style={{ padding: '6px' }}
                    onClick={() => {
                      setTgConnectError(null);
                      setTgResolveHint(null);
                      onChangeConnectionMode('telegram');
                      void refreshTgInvites();
                    }}
                  >
                    <span className="edition-btn-title" style={{ fontSize: '0.78rem', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Send size={12} /> TELEGRAM (@)
                    </span>
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={connectionMode === 'room'}
                    className={`edition-switch-btn ${connectionMode === 'room' ? 'active' : ''}`}
                    style={{ padding: '6px' }}
                    onClick={() => {
                      setTgConnectError(null);
                      setTgResolveHint(null);
                      onChangeConnectionMode('room');
                    }}
                  >
                    <span className="edition-btn-title" style={{ fontSize: '0.78rem' }}>CÓDIGO DE SALA</span>
                  </button>
                </div>
              )}

              {connectionMode === 'telegram' ? (
                <>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span className="bold" style={{ fontSize: '0.76rem', fontFamily: 'var(--font-heading)', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <span>TU @USUARIO DE TELEGRAM:</span>
                      {telegramIdentity?.verified && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#166534', fontSize: '0.68rem' }}>
                          <ShieldCheck size={12} /> VERIFICADO
                        </span>
                      )}
                    </span>
                    <input
                      type="text"
                      className="dm-input"
                      placeholder="@tu_usuario"
                      value={tgPlayerUsername ? `@${tgPlayerUsername}` : ''}
                      readOnly={Boolean(telegramIdentity?.inTelegram && telegramIdentity?.verified && telegramIdentity?.username)}
                      onChange={(e) => {
                        const clean = sanitizeTelegramUsernameInput(e.target.value);
                        setTgPlayerUsername(clean);
                        onUpdateManualTelegramUsername?.(clean);
                        if (tgConnectError) setTgConnectError(null);
                      }}
                      style={{ textAlign: 'center', fontWeight: 'bold' }}
                    />
                  </div>

                  {/* Invitaciones activas detectadas */}
                  <div style={{ border: '1px solid #000', padding: '8px', background: '#fafafa' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                      <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 700, fontSize: '0.74rem' }}>
                        INVITACIONES ACTIVAS ({tgInvites.length})
                      </span>
                      <button
                        type="button"
                        className="btn-action clickable"
                        style={{ padding: '2px 6px', fontSize: '0.68rem', display: 'inline-flex', alignItems: 'center', gap: '3px' }}
                        onClick={() => void refreshTgInvites()}
                        disabled={tgInvitesLoading}
                      >
                        <RefreshCw size={11} /> {tgInvitesLoading ? 'Buscando...' : 'Buscar'}
                      </button>
                    </div>
                    {tgInvites.length === 0 ? (
                      <div style={{ fontSize: '0.72rem', color: '#666', fontStyle: 'italic', textAlign: 'center' }}>
                        {tgPlayerUsername
                          ? `Sin invitaciones pendientes para @${tgPlayerUsername}. También puedes introducir el @usuario del Árbitro abajo.`
                          : 'Introduce tu @usuario y pulsa Buscar para ver mesas donde te hayan invitado.'}
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                        {tgInvites.map((inv) => (
                          <div
                            key={inv.dmUsername}
                            style={{
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              gap: '6px',
                              border: '1px solid #000',
                              background: '#fff',
                              padding: '5px 8px',
                            }}
                          >
                            <div style={{ display: 'flex', flexDirection: 'column', minWidth: 0 }}>
                              <strong style={{ fontFamily: 'var(--font-heading)', fontSize: '0.8rem' }}>
                                @{inv.dmUsername}
                              </strong>
                              <span style={{ fontSize: '0.68rem', color: '#555' }}>
                                {inv.dmName} · {inv.edition === '2026' ? 'OSE 2026' : 'OSE Basic'}
                              </span>
                            </div>
                            <button
                              type="button"
                              className="btn-rest clickable"
                              style={{ padding: '4px 10px', fontSize: '0.72rem' }}
                              onClick={() => {
                                setTgDmTarget(inv.dmUsername);
                                connectToRoom(inv.roomCode || buildTelegramRoomCode(inv.dmUsername));
                                setShowConnectModal(false);
                              }}
                            >
                              UNIRSE
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <span className="bold" style={{ fontSize: '0.76rem', fontFamily: 'var(--font-heading)' }}>
                      @USUARIO DEL ÁRBITRO (DM):
                    </span>
                    <input
                      type="text"
                      className="dm-input"
                      placeholder="@usuario_del_dm"
                      value={tgDmTarget ? `@${tgDmTarget}` : ''}
                      onChange={(e) => {
                        setTgDmTarget(sanitizeTelegramUsernameInput(e.target.value));
                        if (tgConnectError) setTgConnectError(null);
                        if (tgResolveHint) setTgResolveHint(null);
                      }}
                      style={{ textAlign: 'center', fontWeight: 'bold' }}
                    />
                  </div>

                  {tgResolveHint && (
                    <div style={{ fontSize: '0.72rem', textAlign: 'center', background: '#e0f2fe', color: '#0c4a6e', border: '1px solid #0369a1', padding: '4px 8px' }}>
                      {tgResolveHint}
                    </div>
                  )}
                  {tgConnectError && (
                    <div style={{ fontSize: '0.74rem', textAlign: 'center', color: '#b71c1c', fontWeight: 700 }}>
                      {tgConnectError}
                    </div>
                  )}
                  {connStatus !== 'disconnected' && connStatusDetail && (
                    <div
                      style={{
                        fontSize: '0.76rem',
                        textAlign: 'center',
                        padding: '4px 8px',
                        borderRadius: '2px',
                        background: isConnected ? '#e8f5e9' : connStatus === 'error' ? '#ffebee' : '#fff8e1',
                        color: isConnected ? '#1b5e20' : connStatus === 'error' ? '#b71c1c' : '#856404',
                        border: `1px solid ${isConnected ? '#a5d6a7' : connStatus === 'error' ? '#ef9a9a' : '#ffe082'}`,
                      }}
                    >
                      {connStatusDetail}
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn-rest"
                    style={{ justifyContent: 'center' }}
                    onClick={async () => {
                      const cleanDm = normalizeTelegramUsername(tgDmTarget);
                      if (!cleanDm) {
                        setTgConnectError('Introduce un @usuario válido del Árbitro (mínimo 3 caracteres).');
                        return;
                      }
                      const cleanMe = normalizeTelegramUsername(tgPlayerUsername);
                      if (cleanMe) onUpdateManualTelegramUsername?.(cleanMe);
                      const resolved = await resolveTelegramTable({
                        dmUsername: cleanDm,
                        playerUsername: cleanMe,
                        initData: telegramIdentity?.initData,
                      });
                      if (resolved.active && resolved.session?.inviteOnly && !resolved.isInvited) {
                        setTgResolveHint(`Aviso: @${cleanDm} tiene la mesa en modo "Solo invitados".`);
                      }
                      connectToRoom(resolved.roomCode || buildTelegramRoomCode(cleanDm));
                      setShowConnectModal(false);
                    }}
                  >
                    {tgDmTarget ? `CONECTAR A @${normalizeTelegramUsername(tgDmTarget) || tgDmTarget}` : 'CONECTAR POR TELEGRAM'}
                  </button>
                  {isConnected && (
                    <button
                      type="button"
                      className="btn-action btn-danger"
                      style={{ justifyContent: 'center', padding: '7px' }}
                      onClick={() => {
                        clientRef.current?.destroy();
                        clientRef.current = null;
                        setConnStatus('disconnected');
                        setCombatActive(false);
                        setShowConnectModal(false);
                      }}
                    >
                      DESCONECTAR
                    </button>
                  )}
                  {asyncModeActive && isTelegramRoomCode(roomCode) && (
                    <div style={{ border: '1px solid #0369a1', background: '#f0f9ff', padding: '7px 8px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px' }}>
                        <strong style={{ fontFamily: 'var(--font-heading)', fontSize: '0.72rem', color: '#0c4a6e' }}>
                          ACTIVIDAD ASÍNCRONA
                        </strong>
                        <button
                          type="button"
                          className="btn-action clickable"
                          style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                          onClick={() => void pullAsyncSnapshot(extractDmFromRoomCode(roomCode))}
                        >
                          Sincronizar ahora
                        </button>
                      </div>
                      {asyncFeed.length === 0 ? (
                        <div style={{ fontSize: '0.7rem', color: '#475569', fontStyle: 'italic' }}>
                          Las acciones y tiradas se guardan en el servidor aunque el Árbitro cierre Telegram.
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px', maxHeight: '110px', overflowY: 'auto' }}>
                          {asyncFeed.slice(-6).reverse().map((entry) => (
                            <div key={entry.id} style={{ fontSize: '0.69rem', color: '#1e293b', borderBottom: '1px dashed #cbd5e1', paddingBottom: '2px' }}>
                              <strong>{entry.author}:</strong> {entry.text}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                  {telegramConfig?.botConfigured && (
                    <div style={{ fontSize: '0.68rem', textAlign: 'center', color: '#555', fontStyle: 'italic' }}>
                      Verificación criptográfica de Telegram activa en el servidor.
                    </div>
                  )}
                </>
              ) : (
                <>
                  <span className="bold" style={{ fontSize: '0.8rem', fontFamily: 'var(--font-heading)' }}>
                    CÓDIGO DE SALA DEL ÁRBITRO:
                  </span>
                  <input
                    type="text"
                    className="dm-input"
                    value={roomCode}
                    onChange={(e) => setRoomCode(e.target.value)}
                    style={{ textAlign: 'center', fontWeight: 'bold' }}
                  />
                  {connStatus !== 'disconnected' && connStatusDetail && (
                    <div
                      style={{
                        fontSize: '0.76rem',
                        textAlign: 'center',
                        padding: '4px 8px',
                        borderRadius: '2px',
                        background: isConnected ? '#e8f5e9' : connStatus === 'error' ? '#ffebee' : '#fff8e1',
                        color: isConnected ? '#1b5e20' : connStatus === 'error' ? '#b71c1c' : '#856404',
                        border: `1px solid ${isConnected ? '#a5d6a7' : connStatus === 'error' ? '#ef9a9a' : '#ffe082'}`,
                      }}
                    >
                      {connStatusDetail}
                    </div>
                  )}
                  <button
                    type="button"
                    className="btn-rest"
                    style={{ justifyContent: 'center' }}
                    onClick={() => {
                      connectToRoom(roomCode);
                      setShowConnectModal(false);
                    }}
                  >
                    {isConnected ? 'RECONECTAR A SALA' : connStatus === 'connecting' ? 'REINTENTAR CONEXIÓN' : 'CONECTAR A LA MESA'}
                  </button>
                  {isConnected && (
                    <button
                      type="button"
                      className="btn-action btn-danger"
                      style={{ justifyContent: 'center', padding: '7px' }}
                      onClick={() => {
                        clientRef.current?.destroy();
                        clientRef.current = null;
                        setConnStatus('disconnected');
                        setCombatActive(false);
                        setShowConnectModal(false);
                      }}
                    >
                      DESCONECTAR
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {showIntentModal && (
        <div className="modal-overlay" style={{ zIndex: 100050 }}>
          <div className="modal-content" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h3 style={{ color: '#fff', margin: 0 }}>DECLARAR INTENCIÓN</h3>
              <span className="trait-badge" style={{ background: '#856404', fontSize: '0.7rem', margin: 0 }}>
                ASALTO
              </span>
            </div>
            <div className="modal-body" style={{ padding: '12px' }}>
              <p className="italic text-muted" style={{ fontSize: '0.85rem', margin: '0 0 10px 0' }}>
                ¿Qué hará tu personaje este asalto? (Se resuelve tras la iniciativa)
              </p>
              <div className="player-intent-option" onClick={() => handleIntentChoice('attack')}>
                <div className="player-intent-btn">ATAQUE NORMAL</div>
                <div className="player-intent-desc">Atacar cuerpo a cuerpo o a distancia. Puedes moverte y atacar.</div>
              </div>
              {spellCastConfigs.length > 0 && (
                <div className="player-intent-option" onClick={() => handleIntentChoice('spell')}>
                  <div className="player-intent-btn">LANZAR CONJURO</div>
                  <div className="player-intent-desc">Eliges el conjuro ahora. NO puedes moverte. Si recibes daño o fallas una salvación antes de actuar, se interrumpe.</div>
                </div>
              )}
              {canTurnUndead && (
                <div className="player-intent-option" onClick={() => handleIntentChoice('turn_undead')}>
                  <div className="player-intent-btn">EXPULSAR NO MUERTOS</div>
                  <div className="player-intent-desc">Presentas tu símbolo sagrado para ahuyentar o destruir no muertos (2d6).</div>
                </div>
              )}
              <div className="player-intent-option" onClick={() => handleIntentChoice('retreat')}>
                <div className="player-intent-btn">RETIRADA DEFENSIVA</div>
                <div className="player-intent-desc">
                  Te mueves hasta la mitad de tu velocidad de combate ({Math.floor((myCombatant?.movementTotal ?? encInfo.encounterFt) / 2)}’ de {myCombatant?.movementTotal ?? encInfo.encounterFt}’). No atacas ni otorgas +2 al enemigo.
                </div>
              </div>
              <div className="player-intent-option" onClick={() => handleIntentChoice('flee')}>
                <div className="player-intent-btn">HUIDA</div>
                <div className="player-intent-desc">
                  Huyes hasta tu velocidad máxima de exploración ({myCombatant ? getCombatantExplorationSpeed(myCombatant) : encInfo.explorationFt}’). Los enemigos en CaC te atacan con +2 y sin escudo; solo escapas de la escena si tu velocidad supera a la de los enemigos activos.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {showPrepSpellModal && (
        <div
          className="modal-overlay"
          style={{ zIndex: 100051 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setPendingDeclSpell(null);
              setShowPrepSpellModal(false);
            }
          }}
        >
          <div className="modal-content" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h3 style={{ color: '#fff', margin: 0 }}>
                {pendingDeclSpell ? `OBJETIVO: ${pendingDeclSpell.spellName.toUpperCase()}` : 'ELEGIR CONJURO'}
              </h3>
              <button
                type="button"
                className="btn-delete"
                onClick={() => {
                  setPendingDeclSpell(null);
                  setShowPrepSpellModal(false);
                }}
              >
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '10px' }}>
              {pendingDeclSpell ? (
                <>
                  <p className="italic text-muted" style={{ fontSize: '0.82rem', margin: '0 0 8px 0' }}>
                    Elige el objetivo de «{pendingDeclSpell.spellName}» (sin movimiento en este asalto).
                  </p>
                  {combatants
                    .filter((c) => {
                      if (c.isDead || c.hasFled || c.hp <= 0) return false;
                      if (!c.isPc && !c.isNpcAlly && !c.isRevealed) return false;
                      if (pendingDeclSpell.targetMode === 'ally') return c.isPc || Boolean(c.isNpcAlly);
                      if (pendingDeclSpell.targetMode === 'any') return true;
                      return !c.isPc && !c.isNpcAlly;
                    })
                    .map((t) => (
                      <div
                        key={t.id}
                        className="modal-spell-item"
                        onClick={() => {
                          if (combatPhase === 'declaration') {
                            commitDeclaredSpell(pendingDeclSpell.spellName, { id: t.id, name: t.name });
                            return;
                          }
                          const nextAction: PlannedAction = {
                            type: 'spell',
                            spellName: pendingDeclSpell.spellName,
                            targetId: t.id,
                            targetName: t.name,
                            targetLockedAt: Date.now(),
                          };
                          setPlannedTacticalAction(nextAction);
                          setSelectedTargetId(t.id);
                          setPendingDeclSpell(null);
                          setShowPrepSpellModal(false);
                          if (simActive || clientRef.current) {
                            sendToHost({ type: 'TACTICAL_TARGET_PREVIEW', payload: { action: nextAction } });
                          }
                        }}
                      >
                        <span>
                          <b>{t.name}{myCombatant && t.id === myCombatant.id ? ' (Tú)' : ''}</b>
                          {(t.isPc || t.isNpcAlly) && (playerHpVisibility === 'party' || (myCombatant && t.id === myCombatant.id) || t.name === char.name)
                            ? ` (${t.hp}/${t.maxHp} PG)`
                            : ''}
                        </span>
                        <span className="trait-badge" style={{ margin: 0 }}>
                          ELEGIR
                        </span>
                      </div>
                    ))}
                  {combatPhase === 'declaration' && (
                    <button
                      type="button"
                      className="btn-action"
                      style={{ width: '100%', justifyContent: 'center', marginTop: '8px', background: '#555' }}
                      onClick={() => setPendingDeclSpell(null)}
                    >
                      ← Volver a conjuros
                    </button>
                  )}
                </>
              ) : char.spells.filter((s) => !s.spent).length === 0 ? (
                <div className="italic text-muted">No tienes conjuros memorizados sin gastar.</div>
              ) : (
                char.spells
                  .filter((s) => !s.spent)
                  .map((s) => (
                    <div key={s.id} className="modal-spell-item" onClick={() => handleChooseDeclaredSpell(s.displayName)}>
                      <span>
                        <b>Nv {s.level}:</b> {s.displayName}
                      </span>
                      <span className="trait-badge" style={{ margin: 0 }}>
                        ELEGIR
                      </span>
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}

      {initBanner && (
        <div className="initiative-banner-modal" onClick={() => setInitBanner(null)}>
          <div className="initiative-banner-box" onClick={(e) => e.stopPropagation()}>
            <div className={initBanner.win ? 'initiative-title-win' : 'initiative-title-lose'}>{initBanner.title}</div>
            <div style={{ fontSize: '1rem', margin: '10px 0', fontWeight: 'bold' }}>{initBanner.rolls}</div>
            <div className="italic text-muted" style={{ fontSize: '0.85rem', marginBottom: '12px' }}>
              {initBanner.desc}
            </div>
            <button
              type="button"
              className="btn-action"
              style={{ width: '100%', justifyContent: 'center', padding: '8px', fontSize: '1rem' }}
              onClick={() => setInitBanner(null)}
            >
              ACEPTAR
            </button>
          </div>
        </div>
      )}

      {turnBanner && (
        <div className={`turn-banner ${turnBanner.side === 'pcs' ? 'turn-banner-pcs' : 'turn-banner-monsters'}`} onClick={() => setTurnBanner(null)}>
          {turnBanner.text}
        </div>
      )}

      <DramaticBanner banner={dramaticBanner} onDismiss={showNextDramaticBanner} />

      {showShopModal && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowShopModal(false); }}>
          <div className="modal-content" style={{ maxHeight: '85vh' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>TIENDA (SRD) · Oro: {char.coins.mo} mo</h3>
              <button type="button" className="btn-delete" onClick={() => setShowShopModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '10px', overflowY: 'auto' }}>
              {shopCatalog.map((cat) => (
                <details key={cat.cat} style={{ marginBottom: '6px' }}>
                  <summary style={{ cursor: 'pointer', padding: '6px 10px', background: 'var(--surface-dark)', color: '#fff', fontFamily: 'var(--font-heading)', fontSize: '1.05rem', borderRadius: '2px' }}>
                    {cat.cat}
                  </summary>
                  <div style={{ paddingTop: '4px' }}>
                    {cat.i.map((item) => (
                      <div key={item.n} className="modal-spell-item" style={{ marginBottom: '3px' }}>
                        <div>
                          <div className="bold">{item.n}</div>
                          <div className="italic" style={{ fontSize: '0.74rem', color: '#555' }}>
                            {item.p} mo · {item.w} mo peso {item.d ? `· ${item.d}` : ''}
                          </div>
                        </div>
                        <button type="button" className="btn-action" onClick={() => buyItem(item.n, item.p, item.w, false)}>
                          + COMPRAR
                        </button>
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          </div>
        </div>
      )}

      {spellModalTarget && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setSpellModalTarget(null); }}>
          <div className="modal-content">
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>
                CONJUROS {spellModalTarget.school.toUpperCase()} NV {spellModalTarget.level}
              </h3>
              <button type="button" className="btn-delete" onClick={() => setSpellModalTarget(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body">
              {(spellsDbActive[spellModalTarget.school]?.[spellModalTarget.level] || []).map((s) => (
                <div
                  key={s.n}
                  className="modal-spell-item"
                  onClick={() => {
                    const mappedSchool =
                      spellModalTarget.school === 'mago'
                        ? 'arcane'
                        : spellModalTarget.school === 'druida'
                          ? 'druid'
                          : spellModalTarget.school === 'ilusionista'
                            ? 'illusionist'
                            : 'divine';
                    setChar((p) => ({
                      ...p,
                      spells: [
                        ...p.spells,
                        {
                          id: `sp_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
                          dbName: s.n,
                          displayName: s.n.split('↔')[0].trim(),
                          level: spellModalTarget.level,
                          school: mappedSchool,
                          spent: false,
                          isReversible: s.n.includes('↔'),
                          useReversed: false,
                        },
                      ],
                    }));
                    setSpellModalTarget(null);
                  }}
                >
                  <span>{s.n}</span>
                  <span className="trait-badge" style={{ margin: 0 }}>
                    + AÑADIR
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {spellInfoModal && (
        <div className="modal-overlay" style={{ zIndex: 100060 }} onClick={(e) => { if (e.target === e.currentTarget) setSpellInfoModal(null); }}>
          <div className="modal-content" style={{ maxWidth: '450px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>{spellInfoModal.n}</h3>
              <button type="button" className="btn-delete" onClick={() => setSpellInfoModal(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', textAlign: 'left' }}>
              <div style={{ fontSize: '0.85rem', color: '#444', marginBottom: '10px', borderBottom: '1px solid #ccc', paddingBottom: '6px' }}>
                <strong>Alcance:</strong> {spellInfoModal.a}
                <br />
                <strong>Duración:</strong> {spellInfoModal.d}
              </div>
              <div style={{ lineHeight: 1.5, fontSize: '0.95rem', whiteSpace: 'pre-wrap' }}>{spellInfoModal.x}</div>
              {(() => {
                const spSpec = classifySpellSaveAndAoe(spellInfoModal.n, char.level || 1, edition);
                if (!spSpec?.aoe) return null;
                const isShowing = manualAoeSpell === spellInfoModal.n;
                return (
                  <div className="flex justify-between align-center gap-4" style={{ marginTop: '12px', paddingTop: '8px', borderTop: '1px solid #cbd5e1' }}>
                    <span style={{ fontSize: '0.78rem', color: '#0369a1', fontWeight: 'bold' }}>
                      Área: {formatAoeMeasure(spSpec.aoe)}
                    </span>
                    <button
                      type="button"
                      className="btn-action"
                      style={{ background: isShowing ? '#b91c1c' : '#0284c7', color: '#fff', fontSize: '0.75rem', padding: '5px 10px' }}
                      onClick={() => {
                        setManualAoeSpell(isShowing ? null : spellInfoModal.n);
                        setSpellInfoModal(null);
                      }}
                    >
                      {isShowing ? 'Ocultar área' : 'Ver área en mapa'}
                    </button>
                  </div>
                );
              })()}
            </div>
          </div>
        </div>
      )}

      {showLanguageModal && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowLanguageModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '400px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>IDIOMAS (OSE {edition === '2026' ? '2026' : 'SRD'})</h3>
              <button type="button" className="btn-delete" onClick={() => setShowLanguageModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px' }}>
              <div className="flex justify-between align-center border padding-6" style={{ background: 'var(--surface-panel)' }}>
                <span className="bold" style={{ fontSize: '0.82rem' }}>
                  INT {effAbilities.int} ({OSE.fS(OSE.gM(effAbilities.int))})
                </span>
                <span
                  className="trait-badge"
                  style={{
                    margin: 0,
                    background: isLangOverLimit ? '#b71c1c' : isLangLimitReached ? '#444' : '#1b5e20',
                  }}
                >
                  Extras: {extraSelectedTokens.length} / {maxExtraLanguages}
                </span>
              </div>
              <div className="padding-6 border" style={{ background: 'var(--bg-color)', fontSize: '0.78rem' }}>
                <div className="bold" style={{ fontFamily: 'var(--font-heading)', marginBottom: '4px' }}>
                  NATIVOS AUTOMÁTICOS:
                </div>
                <div className="flex flex-wrap gap-4">
                  {nativeLanguages.map((nl) => (
                    <span key={nl} className="trait-badge" style={{ margin: 0 }}>
                      {nl} · NATIVO
                    </span>
                  ))}
                </div>
              </div>
              {isLangOverLimit && (
                <div className="alert-msg alert-msg-red flex justify-between align-center gap-6">
                  <span>
                    Excedes el cupo de INT ({extraSelectedTokens.length}/{maxExtraLanguages}). Desmarca {extraSelectedTokens.length - maxExtraLanguages}.
                  </span>
                  <button type="button" className="btn-action" style={{ background: '#b71c1c', color: '#fff', flexShrink: 0 }} onClick={trimLanguagesToLimit}>
                    Ajustar
                  </button>
                </div>
              )}
              {maxExtraLanguages === 0 && (
                <div style={{ fontSize: '0.8rem', fontStyle: 'italic', color: 'var(--text-muted, #555)' }}>
                  Tu Inteligencia actual ({effAbilities.int}) no permite idiomas adicionales.
                </div>
              )}
              <div className="flex-col gap-4" style={{ maxHeight: '240px', overflowY: 'auto' }}>
                {[
                  ...languagesCatalog,
                  ...extraSelectedTokens.filter(
                    (ext) => !languagesCatalog.some((cat) => stripAccents(cat) === stripAccents(ext))
                  ),
                ].map((lang) => {
                  const isNative = nativeNormSet.has(stripAccents(lang));
                  const isExtra = !isNative && extraSelectedTokens.some((t) => stripAccents(t) === stripAccents(lang));
                  const locked = !isNative && !isExtra && isLangLimitReached;
                  return (
                    <button
                      type="button"
                      key={lang}
                      className={`lang-item-select ${isNative || isExtra ? 'selected' : ''} ${isNative ? 'native-lang' : ''} ${locked ? 'limit-locked' : ''}`}
                      onClick={() => toggleLanguageOption(lang)}
                    >
                      <span>{lang}</span>
                      <span>{isNative ? 'NATIVO' : isExtra ? '✓ EXTRA' : locked ? 'Límite INT' : '+'}</span>
                    </button>
                  );
                })}
              </div>
              <div className="flex gap-4 mt-4">
                <input
                  type="text"
                  className="dm-input"
                  placeholder={isLangLimitReached ? `Límite INT (${maxExtraLanguages}/${maxExtraLanguages}) alcanzado` : 'Otro idioma adicional...'}
                  value={customLangInput}
                  onChange={(e) => setCustomLangInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addCustomLanguage();
                    }
                  }}
                />
                <button
                  type="button"
                  className="btn-action"
                  style={isLangLimitReached ? { opacity: 0.55 } : undefined}
                  onClick={addCustomLanguage}
                >
                  + AÑADIR
                </button>
              </div>
              <div className="flex gap-4 mt-4">
                <button
                  type="button"
                  className="btn-rest"
                  style={{ flex: 1, justifyContent: 'center' }}
                  onClick={() => setShowLanguageModal(false)}
                >
                  CERRAR
                </button>
                <button
                  type="button"
                  className="btn-action"
                  style={{ flex: 1, justifyContent: 'center', background: '#000', color: '#fff' }}
                  onClick={() => {
                    if (isLangOverLimit) {
                      setDialog({
                        title: 'EXCESO DE IDIOMAS',
                        message: `Tu Inteligencia (${effAbilities.int}) permite máximo ${maxExtraLanguages} idioma(s) extra. Ajusta la selección antes de fijarlos.`,
                        mode: 'alert',
                      });
                      return;
                    }
                    setDialog({
                      title: 'FIJAR IDIOMAS',
                      message: '¿Deseas fijar tus idiomas definitivamente? Una vez guardados quedarán bloqueados.',
                      mode: 'confirm',
                      onConfirm: () => {
                        setChar((p) => ({ ...p, languagesFixed: true }));
                        setShowLanguageModal(false);
                      },
                    });
                  }}
                >
                  GUARDAR Y FIJAR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showAddEffectModal && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowAddEffectModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '360px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>AÑADIR EFECTO</h3>
              <button type="button" className="btn-delete" onClick={() => setShowAddEffectModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px', maxHeight: '75vh', overflowY: 'auto' }}>
              {SPELL_EFFECT_PRESETS.map((pr) => (
                <button
                  key={pr.name}
                  type="button"
                  className="btn-action clickable"
                  style={{ justifyContent: 'space-between', padding: '6px 10px', background: pr.type === 'debuff' ? '#880000' : '#0056b3', fontSize: '0.78rem' }}
                  title={pr.note || pr.label}
                  onClick={() => {
                    const { label: _lbl, ...effBase } = pr;
                    void _lbl;
                    setChar((p) => ({
                      ...p,
                      activeEffects: [
                        ...p.activeEffects.filter((e) => e.name.toLowerCase() !== effBase.name.toLowerCase()),
                        { id: `eff_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`, ...effBase },
                      ],
                    }));
                    setShowAddEffectModal(false);
                  }}
                >
                  <span>{pr.name}</span>
                  <span>{pr.label}</span>
                </button>
              ))}
              <div className="border-top mt-4 pt-4 flex-col gap-4">
                <input
                  type="text"
                  className="dm-input"
                  placeholder="Nombre efecto personalizado"
                  value={customEff.name}
                  onChange={(e) => setCustomEff((p) => ({ ...p, name: e.target.value }))}
                />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '5px' }}>
                  <label>
                    <span style={{ fontSize: '0.72rem' }}>Mod. CA:</span>
                    <input type="number" className="dm-input" value={customEff.ac} onChange={(e) => setCustomEff((p) => ({ ...p, ac: parseInt(e.target.value, 10) || 0 }))} />
                  </label>
                  <label>
                    <span style={{ fontSize: '0.72rem' }}>Mod. Atq:</span>
                    <input type="number" className="dm-input" value={customEff.atk} onChange={(e) => setCustomEff((p) => ({ ...p, atk: parseInt(e.target.value, 10) || 0 }))} />
                  </label>
                  <label>
                    <span style={{ fontSize: '0.72rem' }}>Mod. Daño:</span>
                    <input type="number" className="dm-input" value={customEff.dmg} onChange={(e) => setCustomEff((p) => ({ ...p, dmg: parseInt(e.target.value, 10) || 0 }))} />
                  </label>
                  <label>
                    <span style={{ fontSize: '0.72rem' }}>Mod. TS:</span>
                    <input type="number" className="dm-input" value={customEff.save} onChange={(e) => setCustomEff((p) => ({ ...p, save: parseInt(e.target.value, 10) || 0 }))} />
                  </label>
                  <label style={{ gridColumn: '1 / -1' }}>
                    <span style={{ fontSize: '0.72rem' }}>Duración en turnos (0 = Perm):</span>
                    <input type="number" className="dm-input" value={customEff.duration} onChange={(e) => setCustomEff((p) => ({ ...p, duration: parseInt(e.target.value, 10) || 0 }))} />
                  </label>
                </div>
                <button
                  type="button"
                  className="btn-action"
                  style={{ justifyContent: 'center', padding: '7px' }}
                  onClick={() => {
                    if (!customEff.name.trim()) return;
                    setChar((p) => ({
                      ...p,
                      activeEffects: [
                        ...p.activeEffects,
                        {
                          id: `eff_${Date.now()}`,
                          name: customEff.name.trim(),
                          ac: customEff.ac,
                          atk: customEff.atk,
                          dmg: customEff.dmg,
                          save: customEff.save,
                          type: customEff.atk < 0 || customEff.ac < 0 || customEff.dmg < 0 || customEff.save < 0 ? 'debuff' : 'buff',
                          duration: customEff.duration > 0 ? customEff.duration : null,
                          unit: 'turns',
                        },
                      ],
                    }));
                    setShowAddEffectModal(false);
                  }}
                >
                  AÑADIR EFECTO
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {preRollTask && (
        <div className="modal-overlay" style={{ zIndex: 100045 }} onClick={(e) => { if (e.target === e.currentTarget) setPreRollTask(null); }}>
          <div className="modal-content" style={{ maxWidth: '320px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>{preRollTask.title}</h3>
              <button type="button" className="btn-delete" onClick={() => setPreRollTask(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', textAlign: 'center' }}>
              <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1.1rem' }}>Modificador a la tirada:</span>
              <div className="flex justify-center align-center gap-5 mt-5 mb-10">
                <select
                  value={preRollMod}
                  onChange={(e) => setPreRollMod(parseInt(e.target.value, 10) || 0)}
                  style={{ width: '90px', height: '40px', border: '2px solid black', textAlign: 'center', fontWeight: 'bold', fontSize: '1.3rem' }}
                >
                  {[5, 4, 3, 2, 1, 0, -1, -2, -3, -4, -5].map((m) => (
                    <option key={m} value={m}>
                      {OSE.fS(m)}
                    </option>
                  ))}
                </select>
              </div>
              <button type="button" className="btn-rest" style={{ width: '100%', justifyContent: 'center', fontSize: '1.2rem', padding: '10px' }} onClick={executeSheetRoll}>
                LANZAR
              </button>
            </div>
          </div>
        </div>
      )}

      {showFreeDiceModal && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowFreeDiceModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '340px', textAlign: 'center' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>LANZADOR LIBRE DE DADOS</h3>
              <button type="button" className="btn-delete" onClick={() => setShowFreeDiceModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px' }}>
              <div style={{ gridTemplateColumns: 'repeat(4, 1fr)', gap: '5px', display: 'grid' }}>
                {[4, 6, 8, 10, 12, 20, 100].map((faces) => (
                  <button
                    key={faces}
                    type="button"
                    className="dice-chip-btn"
                    onClick={() => {
                      setShowFreeDiceModal(false);
                      if (faces === 100) {
                        const tens = Math.floor(Math.random() * 10);
                        const units = Math.floor(Math.random() * 10);
                        const total = tens === 0 && units === 0 ? 100 : tens * 10 + units;
                        emitRoll({ title: 'Tirada d100', breakdown: `${tens * 10} + ${units}`, finalResult: `${total}%`, dice: [{ faces: 10, result: tens }, { faces: 10, result: units }] });
                      } else {
                        const r = Math.floor(Math.random() * faces) + 1;
                        emitRoll({ title: `Tirada 1d${faces}`, breakdown: `1d${faces}`, finalResult: `${r}`, dice: [{ faces, result: r }] });
                      }
                    }}
                  >
                    d{faces}
                  </button>
                ))}
                <button type="button" className="dice-chip-btn" style={{ background: '#eee' }} onClick={() => setFreeFormula('')}>
                  BORRAR
                </button>
              </div>
              <div className="flex-col gap-4 mt-4">
                <button
                  type="button"
                  className="btn-action"
                  disabled={isConnected}
                  style={{ justifyContent: 'center', padding: '6px', opacity: isConnected ? 0.45 : 1 }}
                  onClick={() => {
                    setShowFreeDiceModal(false);
                    const d1 = Math.floor(Math.random() * 6) + 1;
                    const d2 = Math.floor(Math.random() * 6) + 1;
                    const modCar = OSE.gM(effAbilities.car);
                    const tot = d1 + d2 + modCar;
                    const desc = tot <= 2 ? '¡Hostil! Ataque' : tot <= 5 ? 'Hostil' : tot <= 8 ? 'Incierta' : tot <= 11 ? 'Favorable' : '¡Amistosa!';
                    const st = tot <= 5 ? 'failure' : tot >= 9 ? 'success' : 'neutral';
                    emitRoll({ title: 'Reacción Encuentro (2d6)', breakdown: `2d6 (${d1}+${d2}) ${OSE.fS(modCar)} CAR = ${tot}`, finalResult: desc, totalValue: tot, statusType: st, dice: [{ faces: 6, result: d1 }, { faces: 6, result: d2 }] });
                  }}
                >
                  Reacción Encuentro (2d6)
                </button>
                <button
                  type="button"
                  className="btn-action"
                  disabled={isConnected}
                  style={{ justifyContent: 'center', padding: '6px', opacity: isConnected ? 0.45 : 1 }}
                  onClick={() => {
                    setShowFreeDiceModal(false);
                    const d1 = Math.floor(Math.random() * 6) + 1;
                    const d2 = Math.floor(Math.random() * 6) + 1;
                    const modCar = OSE.gM(effAbilities.car);
                    const tot = d1 + d2 + modCar;
                    const desc = tot <= 2 ? 'Rechazo y hostilidad' : tot <= 5 ? 'Rechazo' : tot <= 8 ? 'Incierta' : tot <= 11 ? 'Acepta oferta' : 'Acepta con entusiasmo';
                    const st = tot <= 5 ? 'failure' : tot >= 9 ? 'success' : 'neutral';
                    emitRoll({ title: 'Reacción Sirviente (2d6)', breakdown: `2d6 (${d1}+${d2}) ${OSE.fS(modCar)} CAR = ${tot}`, finalResult: desc, totalValue: tot, statusType: st, dice: [{ faces: 6, result: d1 }, { faces: 6, result: d2 }] });
                  }}
                >
                  Reacción Sirviente (2d6)
                </button>
                <button
                  type="button"
                  className="btn-action btn-danger"
                  disabled={isConnected}
                  style={{ justifyContent: 'center', padding: '6px', opacity: isConnected ? 0.45 : 1 }}
                  onClick={() => {
                    setShowFreeDiceModal(false);
                    setMoraleTargetMode('custom');
                    setShowMoraleModal(true);
                  }}
                >
                  Chequeo de Moral (2d6)
                </button>
              </div>
              <input
                type="text"
                className="dm-input text-center mt-5"
                value={freeFormula}
                onChange={(e) => setFreeFormula(e.target.value)}
                style={{ fontFamily: 'var(--font-heading)', fontWeight: 'bold', fontSize: '1.1rem' }}
              />
              <button
                type="button"
                className="btn-rest"
                style={{ justifyContent: 'center', padding: '8px' }}
                onClick={() => {
                  const res = rollDiceFormula(freeFormula || '1d6');
                  setShowFreeDiceModal(false);
                  emitRoll({
                    title: `Tirada ${freeFormula}`,
                    breakdown: `[${res.rolls.join(', ')}]${res.modifier ? OSE.fS(res.modifier) : ''}`,
                    finalResult: `TOTAL: ${res.total}`,
                    totalValue: res.total,
                    statusType: 'neutral',
                    dice: res.rolls.map((x) => ({ faces: res.faces, result: x })),
                  });
                }}
              >
                LANZAR FÓRMULA
              </button>
            </div>
          </div>
        </div>
      )}

      {showSettingsModal && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowSettingsModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '360px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>AJUSTES</h3>
              <button type="button" className="btn-delete" onClick={() => setShowSettingsModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '10px' }}>
              <div>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.85rem', fontWeight: 'bold' }}>MODO DEL TRACKER:</span>
                <select
                  className="dm-select"
                  value={settings.trackerMode}
                  onChange={(e) => setSettings((p) => ({ ...p, trackerMode: e.target.value as PlayerSettings['trackerMode'] }))}
                >
                  <option value="both">Panel y Botón</option>
                  <option value="floating">Botón flotante</option>
                  <option value="fixed">Panel fijo</option>
                  <option value="disabled">Desactivado</option>
                </select>
              </div>
              <div>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.85rem', fontWeight: 'bold' }}>FRECUENCIA DE ENCUENTROS:</span>
                <select
                  className="dm-select"
                  value={settings.encounterFreq}
                  onChange={(e) => setSettings((p) => ({ ...p, encounterFreq: parseInt(e.target.value, 10) || 0 }))}
                >
                  <option value={1}>Cada 1 turno</option>
                  <option value={2}>Cada 2 turnos (Estándar OSE)</option>
                  <option value={3}>Cada 3 turnos</option>
                  <option value={4}>Cada 4 turnos</option>
                  <option value={0}>Desactivado</option>
                </select>
              </div>
              <div>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.85rem', fontWeight: 'bold' }}>MODO DE SOBRECARGA (OSE):</span>
                <select
                  className="dm-select"
                  value={char.encumbranceMode}
                  onChange={(e) => setChar((p) => ({ ...p, encumbranceMode: e.target.value as 'detailed' | 'basic' }))}
                >
                  <option value="detailed">Detallada (monedas + equipo en mo)</option>
                  <option value="basic">Básica (por armadura y tesoro)</option>
                </select>
              </div>
              <label className="flex align-center gap-8 clickable">
                <input type="checkbox" checked={settings.earlyWarning} onChange={(e) => setSettings((p) => ({ ...p, earlyWarning: e.target.checked }))} />
                <span style={{ fontSize: '0.85rem' }}>Avisos preventivos de turnos y antorchas</span>
              </label>
              <label className="flex align-center gap-8 clickable">
                <input type="checkbox" checked={settings.showFreeDiceFab} onChange={(e) => setSettings((p) => ({ ...p, showFreeDiceFab: e.target.checked }))} />
                <span style={{ fontSize: '0.85rem' }}>Botón flotante d20</span>
              </label>
              <ThemeSettingsControls />
              <button type="button" className="btn-rest" style={{ justifyContent: 'center' }} onClick={() => setShowSettingsModal(false)}>
                GUARDAR
              </button>
            </div>
          </div>
        </div>
      )}

      {showExportModal && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowExportModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '340px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>EXPORTAR PERSONAJE</h3>
              <button type="button" className="btn-delete" onClick={() => setShowExportModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '16px', gap: '10px' }}>
              <button
                type="button"
                className="chip-btn chip-btn-dark"
                onClick={() => {
                  setShowExportModal(false);
                  window.print();
                }}
              >
                IMPRIMIR FICHA / GUARDAR PDF
              </button>
              <button
                type="button"
                className="chip-btn"
                onClick={() => {
                  const blob = new Blob([JSON.stringify(char, null, 2)], { type: 'application/json' });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = `${(char.name || 'personaje').replace(/\s+/g, '_')}_OSE.json`;
                  a.click();
                  URL.revokeObjectURL(url);
                  setShowExportModal(false);
                }}
              >
                GUARDAR EN JSON
              </button>
            </div>
          </div>
        </div>
      )}

      {showTurnAlertModal && (
        <div id="turn-alert-modal" className="modal-overlay" style={{ zIndex: 100040 }} onClick={(e) => { if (e.target === e.currentTarget) setShowTurnAlertModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '340px', textAlign: 'center' }}>
            <div className="modal-header" style={{ justifyContent: 'center' }}>
              <h3 style={{ color: 'white', margin: 0 }}>TURNO REGISTRADO (+10 MIN)</h3>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px' }}>
              <div className="flex justify-between align-center border" style={{ padding: '4px 8px', background: '#fafafa' }}>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '1.05rem', fontWeight: 'bold' }}>
                  Día {clock.day} — {String(clock.hour).padStart(2, '0')}:{String(clock.minute).padStart(2, '0')}
                </span>
                <span style={{ fontFamily: 'var(--font-heading)', fontSize: '0.8rem', fontWeight: 'bold' }}>
                  {clock.hour < 6 ? 'Madrugada' : clock.hour < 12 ? 'Mañana' : clock.hour < 20 ? 'Tarde' : 'Noche'}
                </span>
              </div>
              <div className="turn-boxes-grid">
                {[1, 2, 3, 4, 5, 6].map((n) => {
                  const visualCount = clock.fatigue > 0 ? (clock.fatigue % 6 === 0 ? 6 : clock.fatigue % 6) : 0;
                  const active = visualCount >= n;
                  return (
                    <div key={n} className={`turn-box-item ${n === 6 ? 'rest-box' : ''} ${active ? 'active' : ''} ${clock.fatigue >= 6 ? 'exhausted' : ''}`}>
                      {n === 6 ? (active ? '! ✓' : '! 6') : active ? `✓ ${n}` : n}
                    </div>
                  );
                })}
              </div>
              <div style={{ fontSize: '0.8rem', textAlign: 'left', padding: '4px 6px', border: '1px solid #ccc', background: '#fff' }}>
                {(() => {
                  const san = sanitizeLightState(char);
                  const magicLights = char.activeEffects.filter((e) => isMagicLightEffectName(e.name));
                  const entries = [
                    san.torchActive ? `Antorcha: ${san.torchTurns}/6 T` : null,
                    san.lanternActive ? `Linterna: ${san.lanternTurns}/24 T` : null,
                    ...magicLights.map((e) => `${e.name}${e.duration !== null && e.duration !== undefined ? ` (${e.duration} T)` : ' (perm.)'}`),
                  ].filter(Boolean);
                  return entries.length > 0 ? (
                    <>
                      <b>LUCES ENCENDIDAS:</b> {entries.join(' | ')}
                    </>
                  ) : (
                    <>
                      <b>LUCES:</b> Todas apagadas
                    </>
                  );
                })()}
              </div>
              {char.activeEffects.some((e) => e.duration !== null && e.duration > 0) && (
                <div style={{ fontSize: '0.8rem', textAlign: 'left', padding: '4px 6px', border: '1px solid #ccc', background: '#fff' }}>
                  <b>MAGIA / EFECTOS:</b>{' '}
                  {char.activeEffects
                    .filter((e) => e.duration !== null && e.duration > 0)
                    .map((e) => `${e.name} (${e.duration} T)`)
                    .join(' | ')}
                </div>
              )}
              {turnAlertMessages.length > 0 && (
                <div className="flex-col gap-4 mt-4">
                  {turnAlertMessages.map((m, idx) => (
                    <div key={idx} className={`alert-msg ${m.cls}`}>
                      {m.text}
                    </div>
                  ))}
                </div>
              )}
              <div className="flex gap-4 mt-5">
                <button type="button" className="btn-action flex-1" style={{ background: '#fff', color: '#000', border: '2px solid #000', justifyContent: 'center', padding: '8px', fontSize: '0.8rem' }} onClick={handleShortRest}>
                  DESCANSO (10 MIN)
                </button>
                <button type="button" className="btn-action flex-1" style={{ justifyContent: 'center', padding: '8px', fontSize: '0.9rem' }} onClick={() => setShowTurnAlertModal(false)}>
                  ACEPTAR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {showTransferModal && (
        <div className="modal-overlay" onClick={(e) => { if (e.target === e.currentTarget) setShowTransferModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '360px' }}>
            <div className="modal-header">
              <h3 style={{ color: 'white', margin: 0 }}>TRASPASAR OBJETO / ORO</h3>
              <button type="button" className="btn-delete" onClick={() => setShowTransferModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '15px', gap: '8px' }}>
              <select className="dm-select" value={transferTarget} onChange={(e) => setTransferTarget(e.target.value)}>
                <option value="">Selecciona compañero...</option>
                {partyPeers
                  .filter((pp) => pp.peerId !== myPeerId)
                  .map((pp) => (
                    <option key={pp.peerId} value={pp.peerId}>
                      {pp.name}
                    </option>
                  ))}
              </select>
              {char.equipment.length > 0 && (
                <div className="flex gap-4">
                  <select className="dm-select flex-1" value={transferItemIdx} onChange={(e) => setTransferItemIdx(parseInt(e.target.value, 10) || 0)}>
                    {char.equipment.map((eq, idx) => (
                      <option key={eq.id} value={idx}>
                        {eq.name} ({eq.weight} mo)
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    className="btn-action"
                    onClick={() => {
                      const item = char.equipment[transferItemIdx];
                      if (!item || !transferTarget) return;
                      sendToHost({
                        type: 'TRANSFER_ITEM',
                        payload: { targetPeerId: transferTarget, itemName: item.name, weight: item.weight },
                      });
                      setChar((p) => {
                        const nextEq = p.equipment.filter((_, idx) => idx !== transferItemIdx);
                        const san = sanitizeLightState({ ...p, equipment: nextEq });
                        return {
                          ...p,
                          equipment: nextEq,
                          torchActive: san.torchActive,
                          torchTurns: san.torchTurns,
                          lanternActive: san.lanternActive,
                          lanternTurns: san.lanternTurns,
                        };
                      });
                      setShowTransferModal(false);
                    }}
                  >
                    ENVIAR OBJETO
                  </button>
                </div>
              )}
              <div className="flex gap-4">
                <select
                  className="dm-select"
                  style={{ width: '105px' }}
                  value={transferCoinType}
                  onChange={(e) => setTransferCoinType(e.target.value as keyof CharacterState['coins'])}
                >
                  <option value="mo">Oro (mo)</option>
                  <option value="mp">Plat (mp)</option>
                  <option value="me">Elec (me)</option>
                  <option value="ml">Plata (ml)</option>
                  <option value="mc">Cobre (mc)</option>
                </select>
                <input
                  type="number"
                  className="dm-input flex-1"
                  placeholder={`Cantidad (${transferCoinType})`}
                  value={transferCoins}
                  min={0}
                  max={char.coins[transferCoinType]}
                  onChange={(e) => setTransferCoins(Math.max(0, parseInt(e.target.value, 10) || 0))}
                />
                <button
                  type="button"
                  className="btn-action"
                  onClick={() => {
                    const avail = char.coins[transferCoinType] || 0;
                    if (!transferTarget || transferCoins <= 0 || transferCoins > avail) return;
                    sendToHost({
                      type: 'TRANSFER_ITEM',
                      payload: { targetPeerId: transferTarget, amountCoins: transferCoins, coinType: transferCoinType },
                    });
                    setChar((p) => ({ ...p, coins: { ...p.coins, [transferCoinType]: avail - transferCoins } }));
                    setShowTransferModal(false);
                  }}
                >
                  ENVIAR
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: SAQUEAR CADÁVER (SELECCIÓN MÚLTIPLE) */}
      {lootCorpseModal && (
        <div
          id="loot-choice-overlay"
          className="modal-overlay"
          style={{ zIndex: 100045 }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLootCorpseModal(null);
          }}
        >
          <div className="modal-content" style={{ maxWidth: '380px' }}>
            <div className="modal-header">
              <h3 style={{ color: '#fff', margin: 0 }}>SAQUEAR A {lootCorpseModal.corpseName.toUpperCase()}</h3>
              <button type="button" className="btn-delete" onClick={() => setLootCorpseModal(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '14px', gap: '8px' }}>
              {lootCorpseModal.items.length === 0 ? (
                <>
                  <div className="italic text-muted" style={{ fontSize: '0.88rem', textAlign: 'center', padding: '10px 0' }}>
                    Registras el cuerpo de {lootCorpseModal.corpseName}, pero no lleva objetos de valor ni equipo aprovechable.
                  </div>
                  <button
                    type="button"
                    className="btn-action clickable"
                    style={{ background: '#000', color: '#fff', justifyContent: 'center', padding: '8px' }}
                    onClick={() => setLootCorpseModal(null)}
                  >
                    CERRAR
                  </button>
                </>
              ) : (
                <>
                  <div className="flex justify-between align-center">
                    <div className="italic text-muted" style={{ fontSize: '0.8rem' }}>
                      Marca lo que te llevas. Lo demás se queda en el cuerpo.
                    </div>
                    <button
                      type="button"
                      className="btn-mini clickable"
                      onClick={() =>
                        setLootCorpseModal((p) => {
                          if (!p) return null;
                          const allChecked = p.items.every((it) => it.checked);
                          return { ...p, items: p.items.map((it) => ({ ...it, checked: !allChecked })) };
                        })
                      }
                    >
                      {lootCorpseModal.items.every((it) => it.checked) ? 'Ninguno' : 'Todos'}
                    </button>
                  </div>
                  <div style={{ maxHeight: '220px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    {lootCorpseModal.items.map((it, idx) => (
                      <label key={`${it.name}_${idx}`} className="flex align-center justify-between gap-8 border-bottom pb-2 clickable">
                        <span className="flex align-center gap-8">
                          <input
                            type="checkbox"
                            checked={it.checked}
                            onChange={(e) =>
                              setLootCorpseModal((p) =>
                                p
                                  ? {
                                      ...p,
                                      items: p.items.map((row, rIdx) =>
                                        rIdx === idx ? { ...row, checked: e.target.checked } : row
                                      ),
                                    }
                                  : null
                              )
                            }
                          />
                          <span>{it.name}</span>
                        </span>
                        {it.weight > 0 && (
                          <span className="text-muted" style={{ fontSize: '0.75rem' }}>
                            {it.weight} mo
                          </span>
                        )}
                      </label>
                    ))}
                  </div>
                  <div className="flex-col gap-4 mt-4">
                    <button
                      type="button"
                      className="btn-action clickable"
                      style={{ background: '#1b5e20', color: '#fff', justifyContent: 'center', padding: '8px' }}
                      onClick={() => {
                        const pickedList = lootCorpseModal.items.filter((it) => it.checked).map((it) => it.name);
                        if (pickedList.length === 0) {
                          setLootCorpseModal(null);
                          return;
                        }
                        const tag = `SEL:${pickedList.join('|')}`;
                        if (effectiveCombatActive) {
                          setHasConfirmedTurn(true);
                          setPlannedTacticalAction({
                            type: 'melee',
                            weaponName: `Saquear a ${lootCorpseModal.corpseName}`,
                            targetId: lootCorpseModal.corpseId,
                            targetName: lootCorpseModal.corpseName,
                            count: 1,
                            dmgFormula: '0',
                            ba: 0,
                          });
                          sendToHost({
                            type: 'PLAYER_CONFIRM_ACTION',
                            payload: { action: { type: 'melee', weaponName: `Saquear a ${lootCorpseModal.corpseName}`, count: 1, dmgFormula: '0', ba: 0 } },
                          });
                        }
                        sendToHost({
                          type: 'PLAYER_LOOT_CORPSE',
                          payload: { corpseId: lootCorpseModal.corpseId, itemName: tag, items: pickedList },
                        });
                        setLootCorpseModal(null);
                      }}
                    >
                      COGER LO SELECCIONADO ({lootCorpseModal.items.filter((it) => it.checked).length})
                    </button>
                    <button
                      type="button"
                      className="btn-action clickable"
                      style={{ background: '#000', color: '#fff', justifyContent: 'center', padding: '8px' }}
                      onClick={() => {
                        const allNames = lootCorpseModal.items.map((it) => it.name);
                        if (effectiveCombatActive) {
                          setHasConfirmedTurn(true);
                          setPlannedTacticalAction({
                            type: 'melee',
                            weaponName: `Saquear a ${lootCorpseModal.corpseName}`,
                            targetId: lootCorpseModal.corpseId,
                            targetName: lootCorpseModal.corpseName,
                            count: 1,
                            dmgFormula: '0',
                            ba: 0,
                          });
                          sendToHost({
                            type: 'PLAYER_CONFIRM_ACTION',
                            payload: { action: { type: 'melee', weaponName: `Saquear a ${lootCorpseModal.corpseName}`, count: 1, dmgFormula: '0', ba: 0 } },
                          });
                        }
                        sendToHost({
                          type: 'PLAYER_LOOT_CORPSE',
                          payload: { corpseId: lootCorpseModal.corpseId, itemName: 'ALL', items: allNames },
                        });
                        setLootCorpseModal(null);
                      }}
                    >
                      COGER TODO
                    </button>
                    <button
                      type="button"
                      className="btn-action clickable btn-danger"
                      style={{ justifyContent: 'center', padding: '8px' }}
                      onClick={() => setLootCorpseModal(null)}
                    >
                      DEJAR TODO
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: OBJETIVO DE CONJURO */}
      {spellTargetPrompt && (
        <div className="modal-overlay" style={{ zIndex: 100046 }} onClick={(e) => { if (e.target === e.currentTarget) setSpellTargetPrompt(null); }}>
          <div className="modal-content" style={{ maxWidth: '360px' }}>
            <div className="modal-header">
              <h3 style={{ color: '#fff', margin: 0 }}>OBJETIVO: {spellTargetPrompt.displayName.toUpperCase()}</h3>
              <button type="button" className="btn-delete" onClick={() => setSpellTargetPrompt(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', gap: '6px' }}>
              <button
                type="button"
                className="btn-action clickable"
                style={{ justifyContent: 'center', background: '#2e7d32', padding: '8px' }}
                onClick={() => {
                  const s = spellTargetPrompt;
                  setSpellTargetPrompt(null);
                  executeFinalizeSpellCast(s.spellDef, s.displayName, s.spellId, s.isFromScroll, s.scrollItemId, myPeerId);
                }}
              >
                SOBRE MÍ MISMO
              </button>
              {partyPeers
                .filter((pp) => pp.peerId !== myPeerId)
                .map((pp) => (
                  <button
                    key={pp.peerId}
                    type="button"
                    className="btn-action clickable"
                    style={{ justifyContent: 'center', background: '#0056b3', padding: '8px' }}
                    onClick={() => {
                      const s = spellTargetPrompt;
                      setSpellTargetPrompt(null);
                      executeFinalizeSpellCast(s.spellDef, s.displayName, s.spellId, s.isFromScroll, s.scrollItemId, pp.peerId);
                    }}
                  >
                    {pp.name}
                  </button>
                ))}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: GOLPEAR ARMA (+1d6 MAGIA) */}
      {strikeWeaponPrompt && (
        <div className="modal-overlay" style={{ zIndex: 100046 }} onClick={(e) => { if (e.target === e.currentTarget) setStrikeWeaponPrompt(null); }}>
          <div className="modal-content" style={{ maxWidth: '340px' }}>
            <div className="modal-header">
              <h3 style={{ color: '#fff', margin: 0 }}>CONJURO: GOLPEAR</h3>
              <button type="button" className="btn-delete" onClick={() => setStrikeWeaponPrompt(null)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '12px', gap: '6px' }}>
              <p className="italic text-muted" style={{ margin: 0, fontSize: '0.82rem' }}>
                Elige un arma para encantar (+1d6 daño mágico, 1 turno):
              </p>
              {weaponsInfo.melee.map((w) => (
                <button
                  key={w.name}
                  type="button"
                  className="modal-spell-item"
                  onClick={() => {
                    const p = strikeWeaponPrompt;
                    setStrikeWeaponPrompt(null);
                    if (p.isFromScroll && p.scrollItemId) {
                      setChar((prev) => ({
                        ...prev,
                        equipment: deductItemFromEquipment(prev.equipment, prev.equipment.find((e) => e.id === p.scrollItemId)?.name || 'Pergamino', 1),
                        activeEffects: [
                          ...prev.activeEffects,
                          { id: `eff_${Date.now()}`, name: `Golpear (${w.name})`, ac: 0, atk: 0, dmg: 0, save: 0, dmgDice: '1d6', weapon: w.name, type: 'buff', duration: 1, unit: 'turns' },
                        ],
                      }));
                    } else if (p.spellId) {
                      setChar((prev) => ({
                        ...prev,
                        spells: prev.spells.map((s) => (s.id === p.spellId ? { ...s, spent: true } : s)),
                        activeEffects: [
                          ...prev.activeEffects,
                          { id: `eff_${Date.now()}`, name: `Golpear (${w.name})`, ac: 0, atk: 0, dmg: 0, save: 0, dmgDice: '1d6', weapon: w.name, type: 'buff', duration: 1, unit: 'turns' },
                        ],
                      }));
                    } else {
                      setChar((prev) => ({
                        ...prev,
                        activeEffects: [
                          ...prev.activeEffects,
                          { id: `eff_${Date.now()}`, name: `Golpear (${w.name})`, ac: 0, atk: 0, dmg: 0, save: 0, dmgDice: '1d6', weapon: w.name, type: 'buff', duration: 1, unit: 'turns' },
                        ],
                      }));
                    }
                    setDialog({ title: 'CONJURO: GOLPEAR', message: `Has encantado ${w.name}: +1d6 daño mágico en tu próximo golpe (1 turno).`, mode: 'alert' });
                  }}
                >
                  <span>{w.name}</span>
                  <span className="trait-badge" style={{ margin: 0 }}>ENCANTAR</span>
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* OVERLAY: SUEÑO / PAUSA DM / INCAPACITACIÓN / MUERTE */}
      {sleepLockTurns > 0 && (
        <div id="sleep-lock-overlay" className="modal-overlay" style={{ zIndex: 100055, background: 'rgba(0,0,0,0.88)' }}>
          <div style={{ background: '#111', color: '#fff', border: '3px solid #fff', padding: '24px', maxWidth: '340px', textAlign: 'center' }}>
            <h2 style={{ color: '#fff', marginBottom: '8px' }}>PERSONAJE EN REPOSO</h2>
            <p className="italic" style={{ fontSize: '0.9rem', marginBottom: '12px' }}>
              Tu personaje está descansando mientras el grupo avanza.
            </p>
            <div style={{ fontFamily: 'var(--font-heading)', fontSize: '1.6rem', fontWeight: 'bold', marginBottom: '14px' }}>
              Turnos restantes: {sleepLockTurns}
            </div>
            <button
              type="button"
              className="btn-action clickable"
              style={{ background: '#fff', color: '#000', padding: '8px 14px', justifyContent: 'center' }}
              onClick={() => setSleepLockTurns(0)}
            >
              Despertar Forzosamente
            </button>
          </div>
        </div>
      )}

      {pausedByDm && (
        <div id="session-pause-overlay" className="modal-overlay" style={{ zIndex: 100056, background: 'rgba(0,0,0,0.9)' }}>
          <div style={{ background: '#111', color: '#fff', border: '3px solid #b71c1c', padding: '24px', maxWidth: '360px', textAlign: 'center' }}>
            <h2 style={{ color: '#fff', marginBottom: '8px' }}>MESA EN PAUSA</h2>
            <p className="italic" style={{ color: '#ffcdd2', fontSize: '0.9rem', marginBottom: '10px' }}>
              {pausedByDm}
            </p>
            <div style={{ fontSize: '0.78rem' }}>Las acciones continuarán cuando el Árbitro reanude la sesión.</div>
          </div>
        </div>
      )}

      {forcedStatus && (
        <div id="status-lock-overlay" className="modal-overlay" style={{ zIndex: 100057, background: 'rgba(0,0,0,0.9)' }}>
          <div style={{ background: '#111', color: '#fff', border: '3px solid #b8860b', padding: '24px', maxWidth: '360px', textAlign: 'center' }}>
            <h2 style={{ color: '#fff', marginBottom: '8px' }}>{forcedStatus.kind === 'petrified' ? 'PETRIFICADO' : 'PARALIZADO'}</h2>
            <p className="italic" style={{ fontSize: '0.9rem', marginBottom: '14px' }}>
              {forcedStatus.text}
            </p>
            <button
              type="button"
              className="btn-action clickable"
              style={{ background: '#fff', color: '#000', padding: '6px 12px', justifyContent: 'center' }}
              onClick={() => setForcedStatus(null)}
            >
              Cerrar aviso
            </button>
          </div>
        </div>
      )}

      {char.hp <= 0 && char.maxHp > 0 && char.wizardCompleted && (() => {
        const isDying = Boolean(houseRules2026.deathsDoor) && char.hp > -10;
        const isStabilized = isDying && Boolean(myCombatant?.isStabilized);
        return (
          <div
            id="death-overlay"
            className="modal-overlay"
            style={{
              zIndex: 100058,
              background: isDying ? 'rgba(0,0,0,0.95)' : '#050505',
            }}
          >
            <div
              style={{
                background: isDying ? '#111111' : '#09090b',
                color: '#f5f5f5',
                border: `3px solid ${isStabilized ? '#94a3b8' : isDying ? '#b8860b' : '#3f3f46'}`,
                padding: '28px 24px',
                maxWidth: '360px',
                width: '90vw',
                textAlign: 'center',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '12px',
                boxShadow: '0 16px 48px rgba(0,0,0,0.95)',
              }}
            >
              {isDying ? (
                <>
                  <div
                    style={{
                      width: '68px',
                      height: '68px',
                      borderRadius: '50%',
                      background: isStabilized ? '#e2e8f0' : '#fef3c7',
                      border: `3px solid ${isStabilized ? '#64748b' : '#b8860b'}`,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" width="40" height="40">
                      <path
                        d="M12 2C7.6 2 4 5.4 4 9.7c0 2.7 1.4 5.1 3.5 6.4V19a1 1 0 0 0 1 1h1.2v-2h1.5v2h1.6v-2h1.5v2h1.2a1 1 0 0 0 1-1v-2.9c2.1-1.3 3.5-3.7 3.5-6.4C20 5.4 16.4 2 12 2zm-3.2 9.8a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zm6.4 0a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zm-3.2 1.2l1.2 2h-2.4l1.2-2z"
                        fill="#09090b"
                      />
                    </svg>
                  </div>
                  <h2
                    style={{
                      color: isStabilized ? '#e2e8f0' : '#ffd54f',
                      margin: 0,
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.06em',
                      fontSize: '1.7rem',
                    }}
                  >
                    {isStabilized ? `ESTABILIZADO (${char.hp} PG)` : `AL BORDE DE LA MUERTE (${char.hp} PG)`}
                  </h2>
                  <p className="italic" style={{ fontSize: '0.9rem', margin: 0, lineHeight: 1.42, color: '#d4d4d8' }}>
                    {isStabilized
                      ? 'Un compañero ha detenido la hemorragia. Permaneces inconsciente y a salvo de desangrarte hasta recibir curación.'
                      : 'Estás inconsciente y pierdes 1 PG por asalto hasta -10 PG. Solo otro compañero puede estabilizarte gastando su turno junto a tu ficha (automático, sin tirada).'}
                  </p>
                </>
              ) : (
                <>
                  <div
                    style={{
                      width: '92px',
                      height: '92px',
                      borderRadius: '50%',
                      background: '#f5f5f5',
                      border: '4px solid #27272a',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 0 28px rgba(255,255,255,0.12)',
                    }}
                    aria-hidden="true"
                  >
                    <svg viewBox="0 0 24 24" width="58" height="58">
                      <path
                        d="M12 2C7.6 2 4 5.4 4 9.7c0 2.7 1.4 5.1 3.5 6.4V19a1 1 0 0 0 1 1h1.2v-2h1.5v2h1.6v-2h1.5v2h1.2a1 1 0 0 0 1-1v-2.9c2.1-1.3 3.5-3.7 3.5-6.4C20 5.4 16.4 2 12 2zm-3.2 9.8a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zm6.4 0a1.7 1.7 0 1 1 0-3.4 1.7 1.7 0 0 1 0 3.4zm-3.2 1.2l1.2 2h-2.4l1.2-2z"
                        fill="#09090b"
                      />
                    </svg>
                  </div>
                  <h2
                    style={{
                      color: '#ffffff',
                      margin: 0,
                      fontFamily: 'var(--font-display)',
                      letterSpacing: '0.12em',
                      fontSize: '2.1rem',
                      lineHeight: 1.05,
                    }}
                  >
                    HAS MUERTO
                  </h2>
                  <p className="italic" style={{ fontSize: '0.92rem', margin: 0, lineHeight: 1.42, color: '#a1a1aa' }}>
                    Tus Puntos de Golpe han llegado al límite letal ({char.hp} PG). Tu aventura ha terminado.
                  </p>
                </>
              )}
              {simActive && (
                <button
                  type="button"
                  className="btn-action clickable"
                  style={{ background: '#27272a', color: '#f5f5f5', border: '1px solid #52525b', padding: '7px 14px', marginTop: '6px', fontSize: '0.82rem' }}
                  onClick={() => startDevSimulation(simStatus?.preset)}
                >
                  Reiniciar simulación
                </button>
              )}
            </div>
          </div>
        );
      })()}

      {showMoraleModal && (
        <div className="modal-overlay" style={{ zIndex: 100046 }} onClick={(e) => { if (e.target === e.currentTarget) setShowMoraleModal(false); }}>
          <div className="modal-content" style={{ maxWidth: '340px' }}>
            <div className="modal-header">
              <h3 style={{ color: '#fff', margin: 0 }}>CHEQUEO DE MORAL (2d6)</h3>
              <button type="button" className="btn-delete" onClick={() => setShowMoraleModal(false)}>
                ✕
              </button>
            </div>
            <div className="modal-body" style={{ padding: '14px', gap: '10px' }}>
              <select
                className="dm-input"
                value={moraleTargetMode}
                onChange={(e) => setMoraleTargetMode(e.target.value as 'custom' | 'retainer')}
              >
                <option value="custom">Puntuación de Moral personalizada (2–12)</option>
                <option value="retainer">Lealtad del Ayudante (por CAR)</option>
              </select>
              {moraleTargetMode === 'custom' ? (
                <div className="flex align-center justify-center gap-6">
                  <span style={{ fontFamily: 'var(--font-heading)', fontWeight: 'bold' }}>Moral objetivo:</span>
                  <input
                    type="number"
                    min={2}
                    max={12}
                    value={moraleScoreVal}
                    onChange={(e) => setMoraleScoreVal(Math.max(2, Math.min(12, parseInt(e.target.value, 10) || 7)))}
                    style={{ width: '64px', border: '2px solid #000', textAlign: 'center', fontWeight: 'bold', fontSize: '1.2rem' }}
                  />
                </div>
              ) : (
                <div className="border padding-6 text-center" style={{ background: 'var(--surface-panel)', fontSize: '0.88rem' }}>
                  Lealtad del Ayudante (CAR {effAbilities.car}): <strong>{OSE.gRetainerLoyalty(effAbilities.car)}</strong>
                </div>
              )}
              <button
                type="button"
                className="btn-rest"
                style={{ width: '100%', justifyContent: 'center', padding: '10px' }}
                onClick={() => {
                  const target =
                    moraleTargetMode === 'retainer'
                      ? OSE.gRetainerLoyalty(effAbilities.car)
                      : Math.max(2, Math.min(12, moraleScoreVal));
                  setShowMoraleModal(false);
                  setPreRollMod(0);
                  setPreRollTask({
                    type: 'morale_check',
                    sourceId: 'morale',
                    title: moraleTargetMode === 'retainer' ? 'Moral / Lealtad Sirviente' : 'Chequeo de Moral (2d6)',
                    targetMorale: target,
                  });
                }}
              >
                TIRAR MORAL (2d6)
              </button>
            </div>
          </div>
        </div>
      )}

      {showBackgroundModal && (
        <div
          className="modal-overlay"
          style={{ zIndex: 100060, background: 'rgba(0,0,0,0.72)', padding: '12px' }}
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowBackgroundModal(false);
          }}
        >
          <div
            style={{
              width: '100%',
              maxWidth: '460px',
              background: '#fff',
              color: '#000',
              border: '2px solid #000',
              borderRadius: 0,
              boxShadow: '0 8px 28px rgba(0,0,0,0.4)',
              overflow: 'hidden',
              fontFamily: 'var(--font-body)',
            }}
          >
            <div
              style={{
                background: '#000',
                color: '#fff',
                padding: '8px 12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontFamily: 'var(--font-display)', fontSize: '1.1rem', letterSpacing: '0.06em', textTransform: 'uppercase' }}>
                TRASFONDO
              </span>
              <button
                type="button"
                aria-label="Cerrar trasfondo"
                onClick={() => setShowBackgroundModal(false)}
                style={{
                  background: 'transparent',
                  color: '#fff',
                  border: '1px solid #fff',
                  width: '26px',
                  height: '26px',
                  cursor: 'pointer',
                  fontWeight: 'bold',
                  fontSize: '0.9rem',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                ✕
              </button>
            </div>
            <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                <div
                  style={{
                    width: '72px',
                    height: '72px',
                    border: '2px solid #000',
                    background: '#fff',
                    flexShrink: 0,
                    overflow: 'hidden',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {char.portraitUrl ? (
                    <img
                      src={char.portraitUrl}
                      alt={char.name || 'Retrato'}
                      style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                    />
                  ) : (
                    <span style={{ fontSize: '0.62rem', color: '#666', textAlign: 'center', padding: '4px' }}>Sin retrato</span>
                  )}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontFamily: 'var(--font-display)', fontSize: '1.25rem', lineHeight: 1.05, textTransform: 'uppercase' }}>
                    {char.name || 'SIN NOMBRE'}—{classMeta.label}
                  </div>
                  <div style={{ fontSize: '0.8rem', color: '#333', marginTop: '2px' }}>
                    {edition === '2026' ? `${OSE_2026_RACES[activeRace]?.label || activeRace} · ` : ''}Nivel {char.level} · {char.alignment}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', marginTop: '6px', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      onClick={() => portraitInputRef.current?.click()}
                      style={{
                        background: '#000',
                        color: '#fff',
                        border: '1.5px solid #000',
                        padding: '3px 8px',
                        fontFamily: 'var(--font-display)',
                        fontSize: '0.7rem',
                        letterSpacing: '0.05em',
                        cursor: 'pointer',
                      }}
                    >
                      {char.portraitUrl ? 'CAMBIAR RETRATO JPG' : 'IMPORTAR RETRATO JPG'}
                    </button>
                    {char.portraitUrl && (
                      <button
                        type="button"
                        onClick={() => setChar((prev) => ({ ...prev, portraitUrl: undefined }))}
                        style={{
                          background: '#fff',
                          color: '#000',
                          border: '1.5px solid #000',
                          padding: '3px 8px',
                          fontFamily: 'var(--font-display)',
                          fontSize: '0.7rem',
                          letterSpacing: '0.05em',
                          cursor: 'pointer',
                        }}
                      >
                        QUITAR
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.72rem', fontWeight: 'bold', textTransform: 'uppercase', letterSpacing: '0.04em', marginBottom: '4px', color: '#222' }}>
                  Historia y origen
                </div>
                <textarea
                  value={char.background || ''}
                  onChange={(e) => setChar((prev) => ({ ...prev, background: e.target.value }))}
                  placeholder="Escribe el trasfondo, origen y motivaciones de tu personaje..."
                  rows={6}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    border: '1.5px solid #000',
                    borderRadius: 0,
                    padding: '8px 10px',
                    fontFamily: 'var(--font-body)',
                    fontSize: '0.92rem',
                    lineHeight: 1.4,
                    color: '#000',
                    background: '#fff',
                    resize: 'vertical',
                  }}
                />
                <div style={{ fontSize: '0.68rem', color: '#555', marginTop: '4px', fontStyle: 'italic' }}>
                  Retrato: JPG/PNG/WebP, mín. 120×120 px, máx. 3 MB, proporción entre 1:2 y 2:1. Se recorta automáticamente en círculo para el token.
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
      </div>

      {pendingSavePrompt && (() => {
        const idx = getSaveCodeIndex(pendingSavePrompt.saveType);
        const target = baseSaves[idx] ?? 15;
        const wisMod =
          pendingSavePrompt.saveType === 'V' || pendingSavePrompt.saveType === 'H'
            ? getWisdomSaveMod(effAbilities.sab)
            : 0;
        const totalMod = pendingSavePrompt.saveMod + wisMod + buffSave;

        const handleRollPromptSave = () => {
          const d20 = Math.floor(Math.random() * 20) + 1;
          const total = d20 + totalMod;
          const passed = total >= target;
          const prompt = pendingSavePrompt;
          setPendingSavePrompt(null);
          setDiceNarrative({
            id: `sv_${Date.now()}`,
            title: `Salvación · ${prompt.title}`,
            breakdown: `${getSaveCodeLabel(prompt.saveType)}\n1d20 (${d20})${totalMod !== 0 ? ` ${OSE.fS(totalMod)}` : ''} = ${total} vs ${target}+`,
            finalResult: passed ? '¡SALVADO!' : 'FALLO EN SALVACIÓN',
            statusType: passed ? 'success' : 'failure',
            dice: [{ faces: 20, result: d20 }],
          });
          sendToHost({
            type: 'SAVE_RESULT',
            payload: {
              promptId: prompt.promptId,
              combatantId: prompt.combatantId,
              roll: d20,
              mod: totalMod,
              total,
              target,
              passed,
            },
          });
        };

        return (
          <div className="modal-overlay" style={{ zIndex: 100080, background: 'rgba(0,0,0,0.78)', padding: '12px' }}>
            <div
              style={{
                width: '100%',
                maxWidth: '400px',
                background: '#fff',
                color: '#000',
                border: '3px solid #991b1b',
                boxShadow: '0 10px 30px rgba(0,0,0,0.5)',
                overflow: 'hidden',
                fontFamily: 'var(--font-body)',
              }}
            >
              <div
                style={{
                  background: '#991b1b',
                  color: '#fff',
                  padding: '9px 12px',
                  fontFamily: 'var(--font-display)',
                  fontSize: '1.05rem',
                  letterSpacing: '0.05em',
                  textTransform: 'uppercase',
                }}
              >
                TIRADA DE SALVACIÓN REQUERIDA
              </div>
              <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ fontWeight: 'bold', fontSize: '1.02rem' }}>{pendingSavePrompt.title}</div>
                <div style={{ fontSize: '0.84rem', color: '#333' }}>
                  Origen: <strong>{pendingSavePrompt.sourceName}</strong>
                </div>
                {pendingSavePrompt.summary && (
                  <div
                    style={{
                      fontSize: '0.83rem',
                      background: '#fef2f2',
                      border: '1px solid #fecaca',
                      padding: '8px 10px',
                      color: '#7f1d1d',
                    }}
                  >
                    {pendingSavePrompt.summary}
                  </div>
                )}
                <div
                  style={{
                    background: '#f8fafc',
                    border: '1.5px solid #000',
                    padding: '9px 10px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '3px',
                    fontSize: '0.85rem',
                  }}
                >
                  <div>
                    Categoría: <strong>{getSaveCodeLabel(pendingSavePrompt.saveType)}</strong>
                  </div>
                  <div>
                    Objetivo en ficha: <strong>{target}+</strong> (con modificador{' '}
                    <strong>{totalMod >= 0 ? `+${totalMod}` : totalMod}</strong>)
                  </div>
                </div>
                <button
                  type="button"
                  className="btn-rest"
                  style={{
                    width: '100%',
                    justifyContent: 'center',
                    padding: '12px',
                    background: '#991b1b',
                    color: '#fff',
                    borderColor: '#000',
                    fontSize: '0.96rem',
                  }}
                  onClick={handleRollPromptSave}
                >
                  TIRAR 1d20 DE SALVACIÓN
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      <DiceOverlay
        narrative={diceNarrative}
        combatants={combatants}
        devRevealAction={
          devMode && diceNarrative?.isSecret && devSecretRoll && devSecretRoll.id === diceNarrative.id
            ? { label: '[DEV] VER RESULTADO REAL', onReveal: revealDevSecretRoll }
            : undefined
        }
        onClose={() => {
          setDiceNarrative(null);
          if (simActive && simRef.current) {
            simRef.current.notifyNarrativeDismissed();
          }
        }}
      />
      <CustomDialogModal dialog={dialog} onClose={() => setDialog(null)} />
    </>
  );
};
