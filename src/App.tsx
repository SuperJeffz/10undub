import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, X } from 'lucide-react';
import { TopBar, type ActivePage } from './components/TopBar';
import { ComposerHome, type GenerateOptionsPayload } from './components/ComposerHome';
import { ResultsWorkspace } from './components/ResultsWorkspace';
import { MultiPlatformResults } from './components/MultiPlatformResults';
import { HistoryView } from './components/HistoryView';
import { SettingsView } from './components/SettingsView';
import { ChannelProfileView } from './components/ChannelProfileView';
import { HookCheckerView } from './components/HookCheckerView';
import { TopicBankView } from './components/TopicBankView';
import { HookLibraryView } from './components/HookLibraryView';
import {
  GeminiAppPromptModal,
  type GeminiAppImportOutcome,
} from './components/GeminiAppPromptModal';
import { GeminiAppWorkspace } from './components/GeminiAppWorkspace';
import { IS_STATIC_HOSTING } from './config/runtimeMode';
import {
  DEFAULT_MODEL_PREFERENCES,
  MODEL_CONFIG_VERSION,
  isValidAvailableModelId,
} from './config/models';
import {
  getPlatformConfig,
  type ABTestPair,
  type AiExecutionMode,
  type AppSettings,
  type AspectRatio,
  type ChannelProfile,
  type GeminiAppGranularity,
  type GeneratedContent,
  type GoogleAccountState,
  type HookIdea,
  type ModelPreferences,
  type PlatformId,
  type PostingPlanItem,
  type RegenerateSectionKey,
  type SavedProject,
  type SavedTopicItem,
  type ShortClipContent,
  type ShortClipRegenerateSectionKey,
  type TopicStatus,
  type UnavailableModelInfo,
  type VideoBible,
  type VideoPromptPack,
  type VideoSegmentPrompt,
  type WinningHookItem,
} from './types';
import {
  buildImagePromptsPrompt,
  buildRegenerateSectionPrompt,
  buildRegenerateShortSectionPrompt,
  buildRegenerateVideoSegmentPrompt,
  buildRegenerateVideoSegmentSystemInstruction,
  buildShortsPackPrompt,
  buildSystemInstruction,
  buildVideoBiblePrompt,
  buildVideoBibleSystemInstruction,
  buildVideoPromptsPrompt,
  buildVideoPromptsSystemInstruction,
  composeGeminiAppPrompt,
  IMAGE_PROMPTS_JSON_SCHEMA,
  SECTION_JSON_SCHEMAS,
  SHORT_CLIP_SECTION_JSON_SCHEMAS,
  SHORTS_PACK_JSON_SCHEMA,
  VIDEO_BIBLE_JSON_SCHEMA,
  VIDEO_PROMPTS_JSON_SCHEMA,
  VIDEO_SEGMENT_JSON_SCHEMA,
} from './shared/promptBuilders';
import {
  connectGoogleDrive,
  disconnectGoogleDrive,
  getInMemoryAccessToken,
  subscribeAuthState,
} from './services/googleAuth';
import { saveProjectToDrive } from './services/googleDrive';
import { callAiEndpoint, type AiResultMeta } from './utils/aiApiClient';
import {
  extractAndRepairGeminiJson,
  validateImagePromptsResult,
  validateSectionResult,
  validateShortSectionResult,
  validateShortsPackResult,
  validateVideoBibleResult,
  validateVideoPromptsResult,
  validateVideoSegmentResult,
} from './utils/geminiAppJsonParser';
import { rebuildVideoPackFromBible } from './utils/videoPromptUtils';

const SETTINGS_STORAGE_KEY = 'hookmaster_settings_v1';
const GEMINI_GRANULARITY_STORAGE_KEY = 'hookmaster_gemini_granularity_v1';
const HISTORY_STORAGE_KEY = 'hookmaster_history_v1';
const PROFILES_STORAGE_KEY = 'hookmaster_channel_profiles_v1';
const ACTIVE_PROFILE_KEY = 'hookmaster_active_channel_id_v1';
const TOPIC_BANK_STORAGE_KEY = 'hookmaster_topic_bank_v1';
const WINNING_HOOKS_STORAGE_KEY = 'hookmaster_winning_hooks_v1';

const DEFAULT_SETTINGS: AppSettings = {
  aiMode: 'gemini_app',
  modelConfigVersion: MODEL_CONFIG_VERSION,
  customClientId: '',
  folderName: 'Hook Master Scripts',
  primaryModel: DEFAULT_MODEL_PREFERENCES.primaryModel,
  fallbackModel1: DEFAULT_MODEL_PREFERENCES.fallbackModel1,
  fallbackModel2: DEFAULT_MODEL_PREFERENCES.fallbackModel2,
  fallbackModel3: DEFAULT_MODEL_PREFERENCES.fallbackModel3,
  unavailableModels: [],
};

const DEFAULT_CHANNEL_PROFILE: ChannelProfile = {
  id: 'ch_default_jarnjeff',
  channelName: 'จารย์เจฟ มาแล้วจ๊ะ',
  contentNiche: 'Top 10 เรื่องผี เรื่องลี้ลับ ตำนานสยองขวัญ',
  toneAndCatchphrases:
    'ลึกลับ น่าติดตาม เล่าเรื่องแบบเป็นกันเองแฝงความขนลุก คำติดปากเช่น "สวัสดีจ๊ะลูกศิษย์", "เรื่องนี้ฟังแล้วอย่าหันหลังกลับไปมองนะจ๊ะ"',
  targetAudience: 'คนชอบฟังเรื่องผี เรื่องลี้ลับ ก่อนนอน หรือระหว่างเดินทาง อายุ 18-40 ปี',
  presentationStyle: 'เสียงบรรยาย + ภาพประกอบบรรยากาศชวนขนลุก',
  taboos: 'ห้ามล้อเลียนความเชื่อส่วนบุคคล ห้ามใช้คำหยาบคายรุนแรง ห้ามเฉลยตอนจบตั้งแต่ต้นคลิป',
  updatedAt: new Date().toISOString(),
};

function safeReadStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function loadSettings(): AppSettings {
  const parsed = safeReadStorage<Partial<AppSettings>>(SETTINGS_STORAGE_KEY, {});
  const isCurrentVersion = parsed.modelConfigVersion === MODEL_CONFIG_VERSION;

  const migrated: AppSettings = {
    aiMode: IS_STATIC_HOSTING
      ? 'gemini_app'
      : parsed.aiMode === 'api'
        ? 'api'
        : 'gemini_app',
    modelConfigVersion: MODEL_CONFIG_VERSION,
    customClientId: typeof parsed.customClientId === 'string' ? parsed.customClientId : '',
    folderName:
      typeof parsed.folderName === 'string' && parsed.folderName.trim()
        ? parsed.folderName
        : 'Hook Master Scripts',
    primaryModel:
      isCurrentVersion && isValidAvailableModelId(parsed.primaryModel)
        ? parsed.primaryModel
        : DEFAULT_MODEL_PREFERENCES.primaryModel,
    fallbackModel1:
      isCurrentVersion && isValidAvailableModelId(parsed.fallbackModel1)
        ? parsed.fallbackModel1
        : DEFAULT_MODEL_PREFERENCES.fallbackModel1,
    fallbackModel2:
      isCurrentVersion && isValidAvailableModelId(parsed.fallbackModel2)
        ? parsed.fallbackModel2
        : DEFAULT_MODEL_PREFERENCES.fallbackModel2,
    fallbackModel3:
      isCurrentVersion && isValidAvailableModelId(parsed.fallbackModel3)
        ? parsed.fallbackModel3
        : DEFAULT_MODEL_PREFERENCES.fallbackModel3,
    unavailableModels: Array.isArray(parsed.unavailableModels) ? parsed.unavailableModels : [],
  };

  if (!isCurrentVersion && Object.keys(parsed).length > 0) {
    try {
      localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(migrated));
    } catch {
      // ignore storage errors
    }
  }

  return migrated;
}

function loadHistory(): SavedProject[] {
  const parsed = safeReadStorage<unknown>(HISTORY_STORAGE_KEY, []);
  if (!Array.isArray(parsed)) return [];
  return parsed.map((p) => ({
    ...p,
    platform: p.platform || 'youtube_long',
  }));
}

function loadChannelProfiles(): ChannelProfile[] {
  const parsed = safeReadStorage<unknown>(PROFILES_STORAGE_KEY, null);
  if (Array.isArray(parsed) && parsed.length > 0) {
    return parsed as ChannelProfile[];
  }
  return [DEFAULT_CHANNEL_PROFILE];
}

function loadActiveProfileId(profiles: ChannelProfile[]): string {
  try {
    const savedId = localStorage.getItem(ACTIVE_PROFILE_KEY);
    if (savedId && profiles.some((p) => p.id === savedId)) {
      return savedId;
    }
  } catch {
    // ignore storage errors
  }
  return profiles[0]?.id ?? DEFAULT_CHANNEL_PROFILE.id;
}

export default function App() {
  const [activePage, setActivePage] = useState<ActivePage>('compose');
  const [settings, setSettings] = useState<AppSettings>(loadSettings);
  const [history, setHistory] = useState<SavedProject[]>(loadHistory);
  const [channelProfiles, setChannelProfiles] = useState<ChannelProfile[]>(loadChannelProfiles);
  const [activeProfileId, setActiveProfileId] = useState<string>(() =>
    loadActiveProfileId(loadChannelProfiles())
  );
  const [topicBank, setTopicBank] = useState<SavedTopicItem[]>(() => {
    const parsed = safeReadStorage<unknown>(TOPIC_BANK_STORAGE_KEY, []);
    return Array.isArray(parsed) ? (parsed as SavedTopicItem[]) : [];
  });
  const [winningHooks, setWinningHooks] = useState<WinningHookItem[]>(() => {
    const parsed = safeReadStorage<unknown>(WINNING_HOOKS_STORAGE_KEY, []);
    return Array.isArray(parsed) ? (parsed as WinningHookItem[]) : [];
  });

  // สถานะฟอร์มหน้าแรก (รองรับทั้งแพลตฟอร์มเดียวและเลือกหลายแพลตฟอร์ม)
  const [composerTopic, setComposerTopic] = useState('');
  const [selectedPlatforms, setSelectedPlatforms] = useState<PlatformId[]>(['youtube_long']);
  const [facebookAspectRatio, setFacebookAspectRatio] = useState<AspectRatio>('16:9');
  const [activeProject, setActiveProject] = useState<SavedProject | null>(null);
  const [storageWarning, setStorageWarning] = useState<string | null>(null);

  const [account, setAccount] = useState<GoogleAccountState>({
    isConnected: false,
    authMode: null,
  });
  const [isConnectingGoogle, setIsConnectingGoogle] = useState(false);

  // สถานะระหว่างสร้างงานใหม่ + สถานะลองใหม่/สลับโมเดลสำรอง
  const [isGenerating, setIsGenerating] = useState(false);
  const [generationStep, setGenerationStep] = useState(0);
  const [generatingMultiMode, setGeneratingMultiMode] = useState(false);
  const [generateError, setGenerateError] = useState<string | null>(null);
  const [aiLiveStatus, setAiLiveStatus] = useState<string | null>(null);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  // สถานะสำหรับกู้คืนกรณีคลิปหลักสำเร็จแล้ว แต่คลิปสั้นหลายแพลตฟอร์มล้มเหลว
  const [pendingShortsPack, setPendingShortsPack] = useState<{
    projectId: string;
    options: GenerateOptionsPayload;
  } | null>(null);
  const [pendingShortsPackError, setPendingShortsPackError] = useState<string | null>(null);
  const [isRetryingShortsPack, setIsRetryingShortsPack] = useState(false);

  // สถานะระหว่างบันทึกลง Drive, คิดใหม่เฉพาะส่วน และสร้างพรอมต์ภาพ
  const [isSavingToDrive, setIsSavingToDrive] = useState(false);
  const [driveError, setDriveError] = useState<string | null>(null);
  const [regeneratingSection, setRegeneratingSection] =
    useState<RegenerateSectionKey | null>(null);
  const [regeneratingMultiKey, setRegeneratingMultiKey] = useState<string | null>(null);
  const [sectionError, setSectionError] = useState<string | null>(null);
  const [retrySectionAction, setRetrySectionAction] = useState<(() => void) | null>(null);

  const [isGeneratingPrompts, setIsGeneratingPrompts] = useState(false);
  const [generatingPromptScene, setGeneratingPromptScene] = useState<number | null>(null);
  const [generatingMultiPromptTarget, setGeneratingMultiPromptTarget] = useState<string | null>(
    null
  );
  const [promptError, setPromptError] = useState<string | null>(null);
  const [retryPromptsAction, setRetryPromptsAction] = useState<(() => void) | null>(null);

  // สถานะสำหรับฟีเจอร์ "สร้างพรอมต์วิดีโอ AI (แนวคนจริง 10 วินาที)"
  const [isGeneratingVideoBible, setIsGeneratingVideoBible] = useState(false);
  const [generatingVideoPromptTarget, setGeneratingVideoPromptTarget] = useState<string | null>(
    null
  );
  const [regeneratingVideoTarget, setRegeneratingVideoTarget] = useState<string | null>(null);
  const [videoPromptError, setVideoPromptError] = useState<string | null>(null);
  const [retryVideoPromptsAction, setRetryVideoPromptsAction] = useState<(() => void) | null>(null);

  // สถานะสำหรับโหมดใช้ Gemini แอพ (ไม่ใช้ API)
  const [geminiGranularity, setGeminiGranularity] = useState<GeminiAppGranularity>(() => {
    try {
      const saved = localStorage.getItem(GEMINI_GRANULARITY_STORAGE_KEY);
      return saved === 'stepped' ? 'stepped' : 'all_in_one';
    } catch {
      return 'all_in_one';
    }
  });
  const [geminiAppSession, setGeminiAppSession] = useState<{
    options: GenerateOptionsPayload;
    projectId: string;
  } | null>(null);
  const [geminiModalState, setGeminiModalState] = useState<{
    badge: string;
    title: string;
    subtitle?: string;
    promptText: string;
    importButtonLabel?: string;
    onImport: (rawText: string) => GeminiAppImportOutcome;
  } | null>(null);

  const activeProjectRef = useRef<SavedProject | null>(activeProject);
  activeProjectRef.current = activeProject;

  const aiMode: AiExecutionMode = IS_STATIC_HOSTING
    ? 'gemini_app'
    : settings.aiMode === 'api'
      ? 'api'
      : 'gemini_app';

  const activeChannel =
    channelProfiles.find((p) => p.id === activeProfileId) ?? channelProfiles[0] ?? null;

  const modelPreferences: ModelPreferences = {
    primaryModel: isValidAvailableModelId(settings.primaryModel)
      ? settings.primaryModel
      : DEFAULT_MODEL_PREFERENCES.primaryModel,
    fallbackModel1: isValidAvailableModelId(settings.fallbackModel1)
      ? settings.fallbackModel1
      : DEFAULT_MODEL_PREFERENCES.fallbackModel1,
    fallbackModel2: isValidAvailableModelId(settings.fallbackModel2)
      ? settings.fallbackModel2
      : DEFAULT_MODEL_PREFERENCES.fallbackModel2,
    fallbackModel3: isValidAvailableModelId(settings.fallbackModel3)
      ? settings.fallbackModel3
      : DEFAULT_MODEL_PREFERENCES.fallbackModel3,
  };

  useEffect(() => {
    const unsubscribe = subscribeAuthState((nextState) => {
      setAccount(nextState);
    });
    return unsubscribe;
  }, []);

  const safeWriteStorage = (key: string, value: unknown) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
      if (storageWarning) setStorageWarning(null);
    } catch {
      setStorageWarning(
        'พื้นที่เก็บข้อมูลในเบราว์เซอร์ (localStorage) ใกล้เต็ม กรุณาลบประวัติงานเก่าบางส่วนออก'
      );
    }
  };

  const persistHistory = (nextHistory: SavedProject[]) => {
    const sliced = nextHistory.slice(0, 50);
    setHistory(sliced);
    safeWriteStorage(HISTORY_STORAGE_KEY, sliced);
  };

  const handleSaveSettings = (next: AppSettings) => {
    setSettings(next);
    safeWriteStorage(SETTINGS_STORAGE_KEY, next);
  };

  const handleAiModeChange = (nextMode: AiExecutionMode) => {
    const resolvedMode: AiExecutionMode = IS_STATIC_HOSTING ? 'gemini_app' : nextMode;
    handleSaveSettings({
      ...settings,
      aiMode: resolvedMode,
    });
  };

  const handleReloadImportedStorageData = () => {
    const nextSettings = loadSettings();
    const nextHistory = loadHistory();
    const nextProfiles = loadChannelProfiles();
    const nextActiveProfileId = loadActiveProfileId(nextProfiles);
    const nextTopics = safeReadStorage<unknown>(TOPIC_BANK_STORAGE_KEY, []);
    const nextHooks = safeReadStorage<unknown>(WINNING_HOOKS_STORAGE_KEY, []);

    setSettings(nextSettings);
    setHistory(nextHistory);
    setChannelProfiles(nextProfiles);
    setActiveProfileId(nextActiveProfileId);
    setTopicBank(Array.isArray(nextTopics) ? (nextTopics as SavedTopicItem[]) : []);
    setWinningHooks(Array.isArray(nextHooks) ? (nextHooks as WinningHookItem[]) : []);

    try {
      const savedGranularity = localStorage.getItem(GEMINI_GRANULARITY_STORAGE_KEY);
      setGeminiGranularity(savedGranularity === 'stepped' ? 'stepped' : 'all_in_one');
    } catch {
      // ignore storage errors
    }

    setActiveProject((prev) => {
      if (!prev) return null;
      return nextHistory.find((item) => item.id === prev.id) ?? prev;
    });
  };

  const handleGeminiGranularityChange = (next: GeminiAppGranularity) => {
    setGeminiGranularity(next);
    try {
      localStorage.setItem(GEMINI_GRANULARITY_STORAGE_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const handleRecordUnavailableModels = (reported: UnavailableModelInfo[]) => {
    if (!reported.length) return;
    setSettings((prev) => {
      const existing = prev.unavailableModels ?? [];
      const mergedMap = new Map<string, UnavailableModelInfo>();
      for (const item of existing) {
        mergedMap.set(item.model, item);
      }
      for (const item of reported) {
        mergedMap.set(item.model, item);
      }
      const next: AppSettings = {
        ...prev,
        unavailableModels: Array.from(mergedMap.values()),
      };
      safeWriteStorage(SETTINGS_STORAGE_KEY, next);
      return next;
    });
  };

  const handleClearUnavailableModels = () => {
    setSettings((prev) => {
      const next: AppSettings = { ...prev, unavailableModels: [] };
      safeWriteStorage(SETTINGS_STORAGE_KEY, next);
      return next;
    });
  };

  const handleFallbackUsed = (meta: AiResultMeta) => {
    setFallbackNotice(
      `โมเดลหลัก "${meta.primaryModel}" ไม่พร้อมใช้งานชั่วคราว — กำลังใช้โมเดลสำรอง "${meta.modelUsed}" แทนโดยอัตโนมัติ`
    );
  };

  const handleSelectActiveProfile = (id: string) => {
    setActiveProfileId(id);
    try {
      localStorage.setItem(ACTIVE_PROFILE_KEY, id);
    } catch {
      // ignore storage errors
    }
  };

  const handleSaveChannelProfile = (profile: ChannelProfile) => {
    const exists = channelProfiles.some((p) => p.id === profile.id);
    const next = exists
      ? channelProfiles.map((p) => (p.id === profile.id ? profile : p))
      : [profile, ...channelProfiles];
    setChannelProfiles(next);
    safeWriteStorage(PROFILES_STORAGE_KEY, next);
    handleSelectActiveProfile(profile.id);
  };

  const handleDeleteChannelProfile = (id: string) => {
    if (channelProfiles.length <= 1) return;
    const next = channelProfiles.filter((p) => p.id !== id);
    setChannelProfiles(next);
    safeWriteStorage(PROFILES_STORAGE_KEY, next);
    if (activeProfileId === id && next[0]) {
      handleSelectActiveProfile(next[0].id);
    }
  };

  // จัดการคลังหัวข้อ
  const handleSaveTopicItem = (item: SavedTopicItem) => {
    const next = [item, ...topicBank];
    setTopicBank(next);
    safeWriteStorage(TOPIC_BANK_STORAGE_KEY, next);
  };

  const handleUpdateTopicStatus = (id: string, status: TopicStatus) => {
    const next = topicBank.map((t) => (t.id === id ? { ...t, status } : t));
    setTopicBank(next);
    safeWriteStorage(TOPIC_BANK_STORAGE_KEY, next);
  };

  const handleDeleteTopicItem = (id: string) => {
    const next = topicBank.filter((t) => t.id !== id);
    setTopicBank(next);
    safeWriteStorage(TOPIC_BANK_STORAGE_KEY, next);
  };

  const handleUseTopicFromBank = (title: string, platform: PlatformId) => {
    setComposerTopic(title);
    setSelectedPlatforms([platform]);
    setGenerateError(null);
    setGeminiAppSession(null);
    setActivePage('compose');
  };

  // จัดการคลัง Hook ที่เวิร์ก
  const persistWinningHooks = (next: WinningHookItem[]) => {
    setWinningHooks(next);
    safeWriteStorage(WINNING_HOOKS_STORAGE_KEY, next);
  };

  const handleAddOrUpdateWinningHook = (item: WinningHookItem) => {
    const exists = winningHooks.some((h) => h.id === item.id);
    const next = exists
      ? winningHooks.map((h) => (h.id === item.id ? item : h))
      : [item, ...winningHooks];
    persistWinningHooks(next);
  };

  const handleDeleteWinningHook = (id: string) => {
    persistWinningHooks(winningHooks.filter((h) => h.id !== id));
  };

  const getReferenceHooksForPlatform = (platform: PlatformId): WinningHookItem[] => {
    const matching = winningHooks.filter((h) => h.platform === platform);
    if (matching.length >= 3) {
      return matching.slice(0, 5);
    }
    const others = winningHooks.filter((h) => h.platform !== platform);
    return [...matching, ...others].slice(0, 5);
  };

  const handleConnectGoogle = async (): Promise<string | null> => {
    setIsConnectingGoogle(true);
    setDriveError(null);
    try {
      const res = await connectGoogleDrive(settings.customClientId);
      setAccount(res.account);
      return res.accessToken;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'ไม่สามารถเชื่อมต่อบัญชี Google ได้';
      setDriveError(msg);
      return null;
    } finally {
      setIsConnectingGoogle(false);
    }
  };

  const handleDisconnectGoogle = async () => {
    await disconnectGoogleDrive();
    setAccount({ isConnected: false, authMode: null });
  };

  const updateProjectRecord = (updated: SavedProject) => {
    setActiveProject(updated);
    setHistory((prev) => {
      const next = prev.some((p) => p.id === updated.id)
        ? prev.map((p) => (p.id === updated.id ? updated : p))
        : [updated, ...prev];
      const sliced = next.slice(0, 50);
      safeWriteStorage(HISTORY_STORAGE_KEY, sliced);
      return sliced;
    });
  };

  const buildAiCallOptions = (overridePrefs?: ModelPreferences) => ({
    modelPreferences: overridePrefs ?? modelPreferences,
    onStatus: (msg: string) => setAiLiveStatus(msg),
    onFallbackUsed: (meta: AiResultMeta) =>
      handleFallbackUsed({
        ...meta,
        primaryModel: modelPreferences.primaryModel,
      }),
    onUnavailableModels: handleRecordUnavailableModels,
  });

  const prioritizeWorkingModel = (
    basePrefs: ModelPreferences,
    workingModel: string
  ): ModelPreferences => {
    const ordered = [
      workingModel,
      basePrefs.primaryModel,
      basePrefs.fallbackModel1,
      basePrefs.fallbackModel2,
      basePrefs.fallbackModel3,
    ].filter((id, idx, arr) => Boolean(id) && arr.indexOf(id) === idx);
    return {
      primaryModel: ordered[0] ?? basePrefs.primaryModel,
      fallbackModel1: ordered[1] ?? basePrefs.fallbackModel1,
      fallbackModel2: ordered[2] ?? basePrefs.fallbackModel2,
      fallbackModel3: ordered[3] ?? basePrefs.fallbackModel3,
    };
  };

  // ฟังก์ชันสร้างชุดคลิปสั้น + แผนโพสต์สำหรับโหมดหลายแพลตฟอร์ม (ใช้ได้ทั้งตอนสร้างครั้งแรกและตอน "ลองใหม่เฉพาะส่วนที่ล้มเหลว")
  const runShortsPackStage = async (
    baseProject: SavedProject,
    options: GenerateOptionsPayload,
    mainPlatform: PlatformId,
    overridePrefs?: ModelPreferences
  ): Promise<SavedProject> => {
    const mainContent = baseProject.content;
    const recommendedMainHook =
      mainContent.hooks.find((h) => h.isRecommended)?.spokenLine ||
      mainContent.hooks[0]?.spokenLine ||
      '';
    const shortRefHooks = getReferenceHooksForPlatform('tiktok');

    const { data: shortsData } = await callAiEndpoint<{
      shortClips: ShortClipContent[];
      postingPlan: PostingPlanItem[];
    }>(
      '/api/generate-shorts-pack',
      {
        topic: options.topic,
        durationMinutes: options.durationMinutes,
        selectedPlatforms: options.selectedPlatforms,
        facebookAspectRatio: options.facebookAspectRatio,
        shortCount: options.shortCount,
        shortDurationSeconds: options.shortDurationSeconds,
        channelProfile: activeChannel,
        referenceHooks: shortRefHooks,
        mainClip: {
          mainTitle: mainContent.titles[0]?.title || options.topic,
          mainOpeningHook: recommendedMainHook,
          masterVisualStyle: mainContent.masterVisualStyle,
          script: mainContent.script,
        },
      },
      buildAiCallOptions(overridePrefs)
    );

    const multiPlatformData = {
      selectedPlatforms: options.selectedPlatforms,
      facebookAspectRatio: options.facebookAspectRatio,
      shortCount: options.shortCount,
      shortDurationSeconds: options.shortDurationSeconds,
      sharedVisualPrompts: options.sharedVisualPrompts,
      mainPlatform,
      shortClips: shortsData.shortClips,
      postingPlan: shortsData.postingPlan || [],
    };

    const updatedProject: SavedProject = {
      ...baseProject,
      multiPlatform: multiPlatformData,
    };

    updateProjectRecord(updatedProject);
    setPendingShortsPack(null);
    setPendingShortsPackError(null);
    return updatedProject;
  };

  const handleRetryShortsPack = async () => {
    if (!activeProject || !pendingShortsPack || isRetryingShortsPack) return;

    if (aiMode === 'gemini_app') {
      const opts = pendingShortsPack.options;
      const mainContent = activeProject.content;
      const recommendedMainHook =
        mainContent.hooks.find((h) => h.isRecommended)?.spokenLine ||
        mainContent.hooks[0]?.spokenLine ||
        '';
      const promptText = composeGeminiAppPrompt({
        systemInstruction: buildSystemInstruction(
          'tiktok',
          activeChannel,
          getReferenceHooksForPlatform('tiktok')
        ),
        userPrompt: buildShortsPackPrompt({
          topic: opts.topic,
          durationMinutes: opts.durationMinutes,
          selectedPlatforms: opts.selectedPlatforms,
          facebookAspectRatio: opts.facebookAspectRatio,
          shortCount: opts.shortCount,
          shortDurationSeconds: opts.shortDurationSeconds,
          mainClip: {
            mainTitle: mainContent.titles[0]?.title || opts.topic,
            mainOpeningHook: recommendedMainHook,
            script: mainContent.script,
          },
        }),
        outputSchema: SHORTS_PACK_JSON_SCHEMA,
      });

      setGeminiModalState({
        badge: 'โหมดใช้ Gemini แอพ · คลิปสั้นหลายแพลตฟอร์ม',
        title: `สร้างพรอมต์แพ็กเกจคลิปสั้น ${opts.shortCount} คลิป + แผนโพสต์`,
        promptText,
        importButtonLabel: 'นำเข้าชุดคลิปสั้นและแผนโพสต์',
        onImport: (rawText) => {
          const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
          if (parsed.ok === false) {
            return {
              status: 'parse_error',
              errorTitle: parsed.errorTitle,
              errorDetail: parsed.errorDetail,
              repairPrompt: parsed.repairPrompt,
            };
          }
          const check = validateShortsPackResult(parsed.data);
          if (check.ok === false) {
            return {
              status: 'missing_fields',
              missingLabels: check.missingLabels,
              followUpPrompt: promptText,
            };
          }
          const latest = activeProjectRef.current ?? activeProject;
          updateProjectRecord({
            ...latest,
            multiPlatform: {
              selectedPlatforms: opts.selectedPlatforms,
              facebookAspectRatio: opts.facebookAspectRatio,
              shortCount: opts.shortCount,
              shortDurationSeconds: opts.shortDurationSeconds,
              sharedVisualPrompts: opts.sharedVisualPrompts,
              mainPlatform: latest.platform,
              shortClips: check.data.shortClips,
              postingPlan: check.data.postingPlan,
            },
          });
          setPendingShortsPack(null);
          setPendingShortsPackError(null);
          setGeminiModalState(null);
          return { status: 'success', notes: parsed.repairedNotes };
        },
      });
      return;
    }

    setIsRetryingShortsPack(true);
    setPendingShortsPackError(null);
    setAiLiveStatus(null);

    try {
      const completed = await runShortsPackStage(
        activeProject,
        pendingShortsPack.options,
        activeProject.platform
      );

      const token = getInMemoryAccessToken();
      if (token) {
        setIsSavingToDrive(true);
        try {
          const driveInfo = await saveProjectToDrive(
            token,
            settings.folderName,
            completed.topic,
            completed.durationMinutes,
            completed.createdAt,
            completed.content,
            completed.platform,
            completed.channelProfileName,
            completed.multiPlatform
          );
          updateProjectRecord({ ...completed, driveInfo });
        } catch (driveErr) {
          setDriveError(
            driveErr instanceof Error
              ? driveErr.message
              : 'บันทึกไฟล์ลง Google Drive ไม่สำเร็จ คุณสามารถคัดลอกหรือดาวน์โหลดไฟล์สำรองได้ทันที'
          );
        } finally {
          setIsSavingToDrive(false);
        }
      }
    } catch (err) {
      setPendingShortsPackError(
        err instanceof Error
          ? err.message
          : 'ไม่สามารถสร้างส่วนคลิปสั้นหลายแพลตฟอร์มได้ กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"'
      );
    } finally {
      setIsRetryingShortsPack(false);
      setAiLiveStatus(null);
    }
  };

  const MAIN_PARTS_ORDER: RegenerateSectionKey[] = [
    'hooks',
    'structure',
    'script',
    'storyboard',
    'packaging',
  ];

  const MAIN_PART_LABELS: Record<RegenerateSectionKey, string> = {
    hooks: 'Hook 5 แบบ',
    structure: 'โครงเรื่อง',
    script: 'สคริปต์เต็ม',
    storyboard: 'สตอรี่บอร์ด',
    packaging: 'ชื่อคลิป & หน้าปก',
  };

  function createEmptyGeneratedContent(durationMinutes: number): GeneratedContent {
    const durationLabel =
      durationMinutes < 1 ? `${Math.round(durationMinutes * 60)} วินาที` : `${durationMinutes} นาที`;
    return {
      targetDurationText: durationLabel,
      totalEstimatedWords: Math.round(durationMinutes * 160),
      hooks: [],
      structure: [],
      script: [],
      storyboard: [],
      titles: [],
      thumbnails: [],
      prePublishChecklist: [],
    };
  }

  function buildPartContextFromContent(content: GeneratedContent) {
    const recommendedHook =
      content.hooks.find((h) => h.isRecommended)?.spokenLine ||
      content.hooks[0]?.spokenLine ||
      '';
    const structureSummary = content.structure
      .map((s) => `[${s.timeRange}] ${s.phase}: ${s.summary}`)
      .join('\n');
    const scriptDigest = content.script
      .map((l) => `[${l.timestamp}] ${l.spokenText}`)
      .join('\n');
    return {
      recommendedHook: recommendedHook || undefined,
      structureSummary: structureSummary || undefined,
      scriptDigest: scriptDigest || undefined,
    };
  }

  // สร้างเนื้อหาคลิปหลักทีละส่วนย่อย (Hook -> โครงเรื่อง -> สคริปต์ -> สตอรี่บอร์ด -> ชื่อ & หน้าปก)
  const runMainPartsSequence = async (params: {
    baseProject: SavedProject;
    aspectRatioOverride?: AspectRatio;
    referenceHooks: WinningHookItem[];
    startPartIndex?: number;
    isMulti: boolean;
    onProgressStep?: (step: number) => void;
  }): Promise<
    | { completed: true; project: SavedProject; effectivePrefs: ModelPreferences }
    | { completed: false; project: SavedProject; failedPartIndex: number; errorMessage: string }
  > => {
    const startIdx = params.startPartIndex ?? 0;
    let sessionPrefs: ModelPreferences = modelPreferences;
    let workingProject: SavedProject = {
      ...params.baseProject,
      content: { ...params.baseProject.content },
    };

    for (let idx = startIdx; idx < MAIN_PARTS_ORDER.length; idx++) {
      const part = MAIN_PARTS_ORDER[idx];
      if (params.onProgressStep) {
        if (params.isMulti) {
          params.onProgressStep(idx < 3 ? 0 : 1);
        } else {
          params.onProgressStep(idx <= 2 ? idx : 3);
        }
      }

      try {
        const context = buildPartContextFromContent(workingProject.content);
        const { data: partData, meta } = await callAiEndpoint<Partial<GeneratedContent>>(
          '/api/generate-part',
          {
            topic: workingProject.topic,
            durationMinutes: workingProject.durationMinutes,
            platform: workingProject.platform,
            aspectRatioOverride: params.aspectRatioOverride,
            channelProfile: activeChannel,
            referenceHooks: part === 'hooks' ? params.referenceHooks : [],
            part,
            context,
          },
          buildAiCallOptions(sessionPrefs)
        );

        // หากส่วนก่อนหน้าต้องสลับไปใช้โมเดลสำรองที่ใช้งานได้จริง ให้จำไว้ใช้กับส่วนที่เหลือของรอบนี้ทันที
        if (meta?.modelUsed && meta.modelUsed !== sessionPrefs.primaryModel) {
          sessionPrefs = prioritizeWorkingModel(sessionPrefs, meta.modelUsed);
          handleFallbackUsed({
            ...meta,
            primaryModel: modelPreferences.primaryModel,
          });
        }

        workingProject = {
          ...workingProject,
          content: {
            ...workingProject.content,
            ...partData,
          },
        };

        // บันทึกความคืบหน้าทันทีที่แต่ละส่วนสำเร็จ เพื่อไม่ให้สูญเสียงานหากส่วนถัดไปล้มเหลว
        updateProjectRecord(workingProject);
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : `เกิดข้อผิดพลาดในส่วน "${MAIN_PART_LABELS[part]}"`;
        if (idx === 0 && workingProject.content.hooks.length === 0) {
          throw err;
        }
        return {
          completed: false,
          project: workingProject,
          failedPartIndex: idx,
          errorMessage: msg,
        };
      }
    }

    return { completed: true, project: workingProject, effectivePrefs: sessionPrefs };
  };

  const saveCompletedProjectToDrive = async (project: SavedProject, isMulti: boolean) => {
    const token = getInMemoryAccessToken();
    if (!token) {
      setDriveError(
        'ยังไม่ได้เชื่อมต่อบัญชี Google จึงยังไม่ได้บันทึกอัตโนมัติ — กดปุ่ม "บันทึกลง Google Drive" หรือคัดลอก/ดาวน์โหลดด้านล่างได้ทันที'
      );
      return project;
    }

    setGenerationStep(4);
    setIsSavingToDrive(true);
    try {
      const driveInfo = await saveProjectToDrive(
        token,
        settings.folderName,
        project.topic,
        project.durationMinutes,
        project.createdAt,
        project.content,
        project.platform,
        project.channelProfileName,
        isMulti ? project.multiPlatform : undefined
      );
      const withDrive = { ...project, driveInfo };
      updateProjectRecord(withDrive);
      return withDrive;
    } catch (driveErr) {
      const msg =
        driveErr instanceof Error
          ? driveErr.message
          : 'บันทึกไฟล์ลง Google Drive ไม่สำเร็จ คุณสามารถคัดลอกหรือดาวน์โหลดไฟล์สำรองได้ทันที';
      setDriveError(msg);
      return project;
    } finally {
      setIsSavingToDrive(false);
    }
  };

  // กู้คืนต่อจากส่วนย่อยที่ล้มเหลวโดยไม่ต้องเริ่มสร้างใหม่ทั้งหมด
  const handleResumePartialMainParts = async (
    partialProject: SavedProject,
    failedPartIndex: number,
    options: GenerateOptionsPayload,
    aspectRatioOverride?: AspectRatio
  ) => {
    const failedPart = MAIN_PARTS_ORDER[failedPartIndex];
    const isMulti = options.selectedPlatforms.length > 1;
    setRegeneratingSection(failedPart);
    setRegeneratingMultiKey(`main:${failedPart}`);
    setSectionError(null);
    setRetrySectionAction(null);
    setAiLiveStatus(null);

    try {
      const referenceHooks = getReferenceHooksForPlatform(partialProject.platform);
      const seqResult = await runMainPartsSequence({
        baseProject: partialProject,
        aspectRatioOverride,
        referenceHooks,
        startPartIndex: failedPartIndex,
        isMulti,
      });

      if (!seqResult.completed) {
        const nextFailedPart = MAIN_PARTS_ORDER[seqResult.failedPartIndex];
        setSectionError(
          `ส่วน "${MAIN_PART_LABELS[nextFailedPart]}" ยังไม่สำเร็จ (บันทึกส่วนที่เสร็จแล้วไว้เรียบร้อย) — ${seqResult.errorMessage}`
        );
        setRetrySectionAction(
          () => () =>
            handleResumePartialMainParts(
              seqResult.project,
              seqResult.failedPartIndex,
              options,
              aspectRatioOverride
            )
        );
        return;
      }

      if (!isMulti) {
        await saveCompletedProjectToDrive(seqResult.project, false);
        return;
      }

      try {
        const completedProject = await runShortsPackStage(
          seqResult.project,
          options,
          partialProject.platform,
          seqResult.effectivePrefs
        );
        await saveCompletedProjectToDrive(completedProject, true);
      } catch (shortsErr) {
        const msg =
          shortsErr instanceof Error
            ? shortsErr.message
            : 'ไม่สามารถสร้างคลิปสั้นหลายแพลตฟอร์มได้ กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"';
        setPendingShortsPack({ projectId: seqResult.project.id, options });
        setPendingShortsPackError(msg);
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการสร้างส่วนที่เหลือ กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"';
      setSectionError(msg);
      setRetrySectionAction(
        () => () =>
          handleResumePartialMainParts(
            partialProject,
            failedPartIndex,
            options,
            aspectRatioOverride
          )
      );
    } finally {
      setRegeneratingSection(null);
      setRegeneratingMultiKey(null);
      setAiLiveStatus(null);
    }
  };

  // สร้างงาน: รองรับทั้งโหมดใช้ API และโหมดใช้ Gemini แอพ (ไม่เรียก API)
  const handleGenerate = async (options: GenerateOptionsPayload) => {
    const isMulti = options.selectedPlatforms.length > 1;
    setGenerateError(null);
    setAiLiveStatus(null);
    setPendingShortsPack(null);
    setPendingShortsPackError(null);
    setDriveError(null);
    setSectionError(null);
    setRetrySectionAction(null);
    setPromptError(null);
    setRetryPromptsAction(null);
    setVideoPromptError(null);
    setRetryVideoPromptsAction(null);

    if (aiMode === 'gemini_app') {
      const mainPlatform: PlatformId = !isMulti
        ? options.selectedPlatforms[0] ?? 'youtube_long'
        : options.selectedPlatforms.includes('youtube_long')
          ? 'youtube_long'
          : options.selectedPlatforms.includes('facebook') && options.facebookAspectRatio === '16:9'
            ? 'facebook'
            : 'youtube_long';

      const draftProject: SavedProject = {
        id: `hm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        topic: options.topic,
        durationMinutes: options.durationMinutes,
        platform: mainPlatform,
        channelProfileName: activeChannel?.channelName,
        createdAt: new Date().toISOString(),
        content: createEmptyGeneratedContent(options.durationMinutes),
      };
      setActiveProject(draftProject);
      setGeminiAppSession({ options, projectId: draftProject.id });
      setActivePage('compose');
      return;
    }

    setIsGenerating(true);
    setGeneratingMultiMode(isMulti);
    setGenerationStep(0);

    if (!isMulti) {
      // ===== โหมดแพลตฟอร์มเดียว (แบ่งคำขอย่อย 5 ส่วน) =====
      const platform = options.selectedPlatforms[0] ?? 'youtube_long';
      const aspectRatioOverride =
        platform === 'facebook' ? options.facebookAspectRatio : undefined;

      try {
        const createdAt = new Date().toISOString();
        const baseProject: SavedProject = {
          id: `hm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
          topic: options.topic,
          durationMinutes: options.durationMinutes,
          platform,
          channelProfileName: activeChannel?.channelName,
          createdAt,
          content: createEmptyGeneratedContent(options.durationMinutes),
        };

        const seqResult = await runMainPartsSequence({
          baseProject,
          aspectRatioOverride,
          referenceHooks: getReferenceHooksForPlatform(platform),
          isMulti: false,
          onProgressStep: (step) => setGenerationStep(step),
        });

        if (!seqResult.completed) {
          const failedPart = MAIN_PARTS_ORDER[seqResult.failedPartIndex];
          setSectionError(
            `ส่วน "${MAIN_PART_LABELS[failedPart]}" ยังไม่สำเร็จ (บันทึกส่วนที่เสร็จแล้วไว้เรียบร้อย) — ${seqResult.errorMessage}`
          );
          setRetrySectionAction(
            () => () =>
              handleResumePartialMainParts(
                seqResult.project,
                seqResult.failedPartIndex,
                options,
                aspectRatioOverride
              )
          );
          setActivePage('results');
          return;
        }

        await saveCompletedProjectToDrive(seqResult.project, false);
        setActivePage('results');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'เกิดข้อผิดพลาดในการสร้างคอนเทนต์ กรุณากด "ลองใหม่"';
        setGenerateError(msg);
      } finally {
        setIsGenerating(false);
        setAiLiveStatus(null);
      }
      return;
    }

    // ===== โหมดหลายแพลตฟอร์มจากหัวข้อเดียว (คลิปหลักแบ่งย่อย 5 ส่วน + คลิปสั้น) =====
    const mainPlatform: PlatformId = options.selectedPlatforms.includes('youtube_long')
      ? 'youtube_long'
      : options.selectedPlatforms.includes('facebook') && options.facebookAspectRatio === '16:9'
        ? 'facebook'
        : 'youtube_long';

    try {
      const createdAt = new Date().toISOString();
      const baseProject: SavedProject = {
        id: `hm_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
        topic: options.topic,
        durationMinutes: options.durationMinutes,
        platform: mainPlatform,
        channelProfileName: activeChannel?.channelName,
        createdAt,
        content: createEmptyGeneratedContent(options.durationMinutes),
      };

      const seqResult = await runMainPartsSequence({
        baseProject,
        aspectRatioOverride: '16:9',
        referenceHooks: getReferenceHooksForPlatform(mainPlatform),
        isMulti: true,
        onProgressStep: (step) => setGenerationStep(step),
      });

      if (!seqResult.completed) {
        const failedPart = MAIN_PARTS_ORDER[seqResult.failedPartIndex];
        setSectionError(
          `ส่วน "${MAIN_PART_LABELS[failedPart]}" ของคลิปหลักยังไม่สำเร็จ (บันทึกส่วนที่เสร็จแล้วไว้เรียบร้อย) — ${seqResult.errorMessage}`
        );
        setRetrySectionAction(
          () => () =>
            handleResumePartialMainParts(
              seqResult.project,
              seqResult.failedPartIndex,
              options,
              '16:9'
            )
        );
        setActivePage('results');
        return;
      }

      const savedMainProject = seqResult.project;

      // ขั้นตอนถัดไป: คัดช่วงเด็ดและเขียนใหม่เป็นคลิปสั้นแนวตั้ง + แผนโพสต์
      setGenerationStep(2);
      const shortsTimer = window.setTimeout(() => {
        setGenerationStep((prev) => (prev < 3 ? 3 : prev));
      }, 3200);

      let completedProject: SavedProject;
      try {
        completedProject = await runShortsPackStage(
          savedMainProject,
          options,
          mainPlatform,
          seqResult.effectivePrefs
        );
        window.clearTimeout(shortsTimer);
      } catch (shortsErr) {
        window.clearTimeout(shortsTimer);
        const msg =
          shortsErr instanceof Error
            ? shortsErr.message
            : 'ไม่สามารถสร้างคลิปสั้นหลายแพลตฟอร์มได้ กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"';
        setPendingShortsPack({ projectId: savedMainProject.id, options });
        setPendingShortsPackError(msg);
        setActivePage('results');
        return;
      }

      await saveCompletedProjectToDrive(completedProject, true);
      setActivePage('results');
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการสร้างแพ็กเกจหลายแพลตฟอร์ม กรุณากด "ลองใหม่"';
      setGenerateError(msg);
    } finally {
      setIsGenerating(false);
      setAiLiveStatus(null);
    }
  };

  // บันทึกลง Google Drive จากหน้าผลลัพธ์
  const handleManualSaveToDrive = async () => {
    if (!activeProject) return;
    setIsSavingToDrive(true);
    setDriveError(null);

    try {
      let token = getInMemoryAccessToken();
      if (!token) {
        token = await handleConnectGoogle();
      }
      if (!token) {
        setIsSavingToDrive(false);
        return;
      }

      const driveInfo = await saveProjectToDrive(
        token,
        settings.folderName,
        activeProject.topic,
        activeProject.durationMinutes,
        activeProject.createdAt,
        activeProject.content,
        activeProject.platform,
        activeProject.channelProfileName,
        activeProject.multiPlatform
      );

      updateProjectRecord({ ...activeProject, driveInfo });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'ไม่สามารถบันทึกลง Google Drive ได้ กรุณาตรวจสอบสิทธิ์หรือดาวน์โหลดไฟล์สำรองแทน';
      setDriveError(msg);
    } finally {
      setIsSavingToDrive(false);
    }
  };

  // คิดใหม่เฉพาะส่วนของคลิปเดียว / คลิปหลัก
  const handleRegenerateSection = async (section: RegenerateSectionKey) => {
    if (!activeProject || regeneratingSection || regeneratingMultiKey) return;

    if (aiMode === 'gemini_app') {
      const partContext = buildPartContextFromContent(activeProject.content);
      const contextSummary = partContext.recommendedHook
        ? `Hook หลักที่เลือกใช้: "${partContext.recommendedHook}"`
        : '';
      const effectiveAspectRatio: AspectRatio = activeProject.multiPlatform
        ? '16:9'
        : getPlatformConfig(activeProject.platform, facebookAspectRatio).aspectRatio;
      const promptText = composeGeminiAppPrompt({
        systemInstruction: buildSystemInstruction(
          activeProject.platform,
          activeChannel,
          section === 'hooks' ? getReferenceHooksForPlatform(activeProject.platform) : []
        ),
        userPrompt: buildRegenerateSectionPrompt({
          section,
          topic: activeProject.topic,
          durationMinutes: activeProject.durationMinutes,
          platformId: activeProject.platform,
          effectiveAspectRatio,
          contextSummary,
        }),
        outputSchema: SECTION_JSON_SCHEMAS[section],
      });

      setGeminiModalState({
        badge: 'คิดใหม่เฉพาะส่วน',
        title: `พรอมต์คิดใหม่: ${MAIN_PART_LABELS[section]}`,
        subtitle:
          'คัดลอกพรอมต์ไปวางใน Gemini แล้วนำคำตอบ JSON กลับมาวางเพื่ออัปเดตเฉพาะส่วนนี้',
        promptText,
        importButtonLabel: `นำเข้า${MAIN_PART_LABELS[section]}`,
        onImport: (rawText) => {
          const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
          if (parsed.ok === false) {
            return {
              status: 'parse_error',
              errorTitle: parsed.errorTitle,
              errorDetail: parsed.errorDetail,
              repairPrompt: parsed.repairPrompt,
            };
          }
          const latest = activeProjectRef.current ?? activeProject;
          const check = validateSectionResult(section, parsed.data, latest.durationMinutes);
          if (check.ok === false) {
            return {
              status: 'missing_fields',
              missingLabels: check.missingLabels,
              followUpPrompt: promptText,
            };
          }
          updateProjectRecord({
            ...latest,
            content: { ...latest.content, ...check.data },
          });
          setGeminiModalState(null);
          return { status: 'success', notes: parsed.repairedNotes };
        },
      });
      return;
    }

    setRegeneratingSection(section);
    setRegeneratingMultiKey(`main:${section}`);
    setSectionError(null);
    setRetrySectionAction(null);
    setAiLiveStatus(null);

    try {
      const partContext = buildPartContextFromContent(activeProject.content);
      const contextSummary = partContext.recommendedHook
        ? `Hook หลักที่เลือกใช้: "${partContext.recommendedHook}"`
        : '';

      const { data } = await callAiEndpoint<Partial<GeneratedContent>>(
        '/api/regenerate-section',
        {
          topic: activeProject.topic,
          durationMinutes: activeProject.durationMinutes,
          platform: activeProject.platform,
          channelProfile: activeChannel,
          referenceHooks:
            section === 'hooks' ? getReferenceHooksForPlatform(activeProject.platform) : [],
          section,
          contextSummary,
          context: partContext,
        },
        buildAiCallOptions()
      );

      const updatedContent: GeneratedContent = {
        ...activeProject.content,
        ...data,
      };

      updateProjectRecord({
        ...activeProject,
        content: updatedContent,
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการคิดใหม่เฉพาะส่วน กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"';
      setSectionError(msg);
      setRetrySectionAction(() => () => handleRegenerateSection(section));
    } finally {
      setRegeneratingSection(null);
      setRegeneratingMultiKey(null);
      setAiLiveStatus(null);
    }
  };

  // คิดใหม่เฉพาะส่วนของคลิปสั้นแต่ละอันในโหมดหลายแพลตฟอร์ม
  const handleRegenerateShortSection = async (
    clipNumber: number,
    section: ShortClipRegenerateSectionKey
  ) => {
    if (!activeProject?.multiPlatform || regeneratingMultiKey) return;
    const targetClip = activeProject.multiPlatform.shortClips.find(
      (c) => c.clipNumber === clipNumber
    );
    if (!targetClip) return;

    if (aiMode === 'gemini_app') {
      const shortSectionLabels: Record<ShortClipRegenerateSectionKey, string> = {
        hooks: 'Hook คลิปสั้น',
        script: 'สคริปต์คลิปสั้น',
        storyboard: 'สตอรี่บอร์ดคลิปสั้น',
        adaptations: 'CTA & แฮชแท็กแยกแพลตฟอร์ม',
      };
      const promptText = composeGeminiAppPrompt({
        systemInstruction: buildSystemInstruction(
          'tiktok',
          activeChannel,
          section === 'hooks' ? getReferenceHooksForPlatform('tiktok') : []
        ),
        userPrompt: buildRegenerateShortSectionPrompt({
          topic: activeProject.topic,
          section,
          shortClip: {
            clipNumber: targetClip.clipNumber,
            title: targetClip.title,
            sourceTimestampRange: targetClip.sourceTimestampRange,
            targetDurationSeconds: targetClip.targetDurationSeconds,
          },
          selectedPlatforms: activeProject.multiPlatform.selectedPlatforms,
          facebookAspectRatio: activeProject.multiPlatform.facebookAspectRatio,
        }),
        outputSchema: SHORT_CLIP_SECTION_JSON_SCHEMAS[section],
      });

      setGeminiModalState({
        badge: `คลิปสั้น #${clipNumber} · คิดใหม่เฉพาะส่วน`,
        title: `พรอมต์คิดใหม่: ${shortSectionLabels[section]} (คลิปสั้น #${clipNumber})`,
        promptText,
        importButtonLabel: `นำเข้า${shortSectionLabels[section]}`,
        onImport: (rawText) => {
          const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
          if (parsed.ok === false) {
            return {
              status: 'parse_error',
              errorTitle: parsed.errorTitle,
              errorDetail: parsed.errorDetail,
              repairPrompt: parsed.repairPrompt,
            };
          }
          const check = validateShortSectionResult(
            section,
            parsed.data,
            targetClip.targetDurationSeconds
          );
          if (check.ok === false) {
            return {
              status: 'missing_fields',
              missingLabels: check.missingLabels,
              followUpPrompt: promptText,
            };
          }
          const latest = activeProjectRef.current ?? activeProject;
          if (latest.multiPlatform) {
            updateProjectRecord({
              ...latest,
              multiPlatform: {
                ...latest.multiPlatform,
                shortClips: latest.multiPlatform.shortClips.map((sc) =>
                  sc.clipNumber === clipNumber ? { ...sc, ...check.data } : sc
                ),
              },
            });
          }
          setGeminiModalState(null);
          return { status: 'success', notes: parsed.repairedNotes };
        },
      });
      return;
    }

    const key = `short_${clipNumber}:${section}`;
    setRegeneratingMultiKey(key);
    setSectionError(null);
    setRetrySectionAction(null);
    setAiLiveStatus(null);

    try {
      const { data } = await callAiEndpoint<Partial<ShortClipContent>>(
        '/api/regenerate-short-section',
        {
          topic: activeProject.topic,
          section,
          shortClip: {
            clipNumber: targetClip.clipNumber,
            title: targetClip.title,
            sourceTimestampRange: targetClip.sourceTimestampRange,
            targetDurationSeconds: targetClip.targetDurationSeconds,
          },
          selectedPlatforms: activeProject.multiPlatform.selectedPlatforms,
          facebookAspectRatio: activeProject.multiPlatform.facebookAspectRatio,
          channelProfile: activeChannel,
          referenceHooks: section === 'hooks' ? getReferenceHooksForPlatform('tiktok') : [],
        },
        buildAiCallOptions()
      );

      const updatedClips = activeProject.multiPlatform.shortClips.map((sc) =>
        sc.clipNumber === clipNumber ? { ...sc, ...data } : sc
      );

      updateProjectRecord({
        ...activeProject,
        multiPlatform: {
          ...activeProject.multiPlatform,
          shortClips: updatedClips,
        },
      });
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการคิดใหม่เฉพาะส่วนของคลิปสั้น กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"';
      setSectionError(msg);
      setRetrySectionAction(() => () => handleRegenerateShortSection(clipNumber, section));
    } finally {
      setRegeneratingMultiKey(null);
      setAiLiveStatus(null);
    }
  };

  // บันทึก 👍/👎 เข้าคลัง Hook ที่เวิร์ก
  const recordHookFeedbackToLibrary = (
    hook: HookIdea,
    platform: PlatformId,
    topic: string,
    prevFeedback: 'up' | 'down' | null | undefined,
    nextFeedback: 'up' | 'down' | null
  ) => {
    if (nextFeedback === 'up') {
      const exists = winningHooks.some(
        (wh) => wh.hookText.trim() === hook.spokenLine.trim()
      );
      if (!exists) {
        persistWinningHooks([
          {
            id: `wh_${Date.now()}`,
            hookText: hook.spokenLine,
            technique: hook.technique,
            platform,
            topic,
            metricsNote: '',
            source: 'liked',
            createdAt: new Date().toISOString(),
          },
          ...winningHooks,
        ]);
      }
    } else if (prevFeedback === 'up') {
      persistWinningHooks(
        winningHooks.filter((wh) => wh.hookText.trim() !== hook.spokenLine.trim())
      );
    }
  };

  const handleHookFeedback = (
    hookIndex: number,
    hook: HookIdea,
    feedback: 'up' | 'down'
  ) => {
    if (!activeProject) return;
    const currentFeedback = activeProject.content.hooks[hookIndex]?.feedback;
    const nextFeedback = currentFeedback === feedback ? null : feedback;

    const updatedHooks = activeProject.content.hooks.map((h, i) =>
      i === hookIndex ? { ...h, feedback: nextFeedback } : h
    );
    updateProjectRecord({
      ...activeProject,
      content: { ...activeProject.content, hooks: updatedHooks },
    });

    recordHookFeedbackToLibrary(
      hook,
      activeProject.platform,
      activeProject.topic,
      currentFeedback,
      nextFeedback
    );
  };

  const handleShortHookFeedback = (
    clipNumber: number,
    hookIndex: number,
    hook: HookIdea,
    feedback: 'up' | 'down'
  ) => {
    if (!activeProject?.multiPlatform) return;
    const targetClip = activeProject.multiPlatform.shortClips.find(
      (c) => c.clipNumber === clipNumber
    );
    if (!targetClip) return;

    const currentFeedback = targetClip.hooks[hookIndex]?.feedback;
    const nextFeedback = currentFeedback === feedback ? null : feedback;

    const updatedClips = activeProject.multiPlatform.shortClips.map((sc) => {
      if (sc.clipNumber !== clipNumber) return sc;
      return {
        ...sc,
        hooks: sc.hooks.map((h, i) =>
          i === hookIndex ? { ...h, feedback: nextFeedback } : h
        ),
      };
    });

    updateProjectRecord({
      ...activeProject,
      multiPlatform: {
        ...activeProject.multiPlatform,
        shortClips: updatedClips,
      },
    });

    const shortPlatform =
      activeProject.multiPlatform.selectedPlatforms.find((p) => p !== 'youtube_long') ||
      'tiktok';

    recordHookFeedbackToLibrary(
      hook,
      shortPlatform,
      `${activeProject.topic} (สั้น #${clipNumber})`,
      currentFeedback,
      nextFeedback
    );
  };

  // สร้างพรอมต์ภาพ (โหมดแพลตฟอร์มเดียว)
  const handleGenerateImagePrompts = async (
    masterStyle: string,
    sceneNumbers?: number[]
  ) => {
    if (!activeProject || isGeneratingPrompts) return;

    const targetScenes = sceneNumbers
      ? activeProject.content.storyboard.filter((sc) => sceneNumbers.includes(sc.sceneNumber))
      : activeProject.content.storyboard;

    if (targetScenes.length === 0) return;

    if (aiMode === 'gemini_app') {
      const { systemInstruction, prompt } = buildImagePromptsPrompt({
        topic: activeProject.topic,
        platformId: activeProject.platform,
        aspectRatio: getPlatformConfig(activeProject.platform, facebookAspectRatio).aspectRatio,
        sharedVisualPrompts: false,
        masterVisualStyle: masterStyle,
        channelProfile: activeChannel,
        scenes: targetScenes,
      });
      const promptText = composeGeminiAppPrompt({
        systemInstruction,
        userPrompt: prompt,
        outputSchema: IMAGE_PROMPTS_JSON_SCHEMA,
      });
      setGeminiModalState({
        badge: 'พรอมต์ภาพ AI',
        title:
          sceneNumbers?.length === 1
            ? `สร้างพรอมต์ภาพเฉพาะฉากที่ ${sceneNumbers[0]}`
            : `สร้างพรอมต์ภาพประกอบครบ ${targetScenes.length} ฉาก`,
        promptText,
        importButtonLabel: 'นำเข้าพรอมต์ภาพ',
        onImport: (rawText) => {
          const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
          if (parsed.ok === false) {
            return {
              status: 'parse_error',
              errorTitle: parsed.errorTitle,
              errorDetail: parsed.errorDetail,
              repairPrompt: parsed.repairPrompt,
            };
          }
          const check = validateImagePromptsResult(parsed.data);
          if (check.ok === false) {
            return {
              status: 'missing_fields',
              missingLabels: check.missingLabels,
              followUpPrompt: promptText,
            };
          }
          const latest = activeProjectRef.current ?? activeProject;
          const promptMap = new Map<number, string>();
          for (const item of check.data.prompts) {
            promptMap.set(item.sceneNumber, item.imagePrompt);
          }
          updateProjectRecord({
            ...latest,
            content: {
              ...latest.content,
              masterVisualStyle:
                check.data.masterVisualStyle || masterStyle || latest.content.masterVisualStyle,
              storyboard: latest.content.storyboard.map((sc) =>
                promptMap.has(sc.sceneNumber)
                  ? { ...sc, imagePrompt: promptMap.get(sc.sceneNumber) }
                  : sc
              ),
            },
          });
          setGeminiModalState(null);
          return { status: 'success', notes: parsed.repairedNotes };
        },
      });
      return;
    }

    setIsGeneratingPrompts(true);
    setGeneratingPromptScene(sceneNumbers?.length === 1 ? sceneNumbers[0] : null);
    setPromptError(null);
    setRetryPromptsAction(null);
    setAiLiveStatus(null);

    try {
      const { data } = await callAiEndpoint<{
        masterVisualStyle?: string;
        prompts: Array<{ sceneNumber: number; imagePrompt: string }>;
      }>(
        '/api/generate-image-prompts',
        {
          topic: activeProject.topic,
          platform: activeProject.platform,
          channelProfile: activeChannel,
          masterVisualStyle: masterStyle,
          scenes: targetScenes.map((sc) => ({
            sceneNumber: sc.sceneNumber,
            timeRange: sc.timeRange,
            visualAndCamera: sc.visualAndCamera,
            dialogue: sc.dialogue,
          })),
        },
        buildAiCallOptions()
      );

      const returnedStyle = String(data.masterVisualStyle || masterStyle || '');
      const promptMap = new Map<number, string>();
      for (const item of data.prompts || []) {
        promptMap.set(item.sceneNumber, item.imagePrompt);
      }

      const updatedStoryboard = activeProject.content.storyboard.map((sc) =>
        promptMap.has(sc.sceneNumber)
          ? { ...sc, imagePrompt: promptMap.get(sc.sceneNumber) }
          : sc
      );

      updateProjectRecord({
        ...activeProject,
        content: {
          ...activeProject.content,
          masterVisualStyle: returnedStyle,
          storyboard: updatedStoryboard,
        },
      });
    } catch (err) {
      setPromptError(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการสร้างพรอมต์ภาพ กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"'
      );
      setRetryPromptsAction(() => () => handleGenerateImagePrompts(masterStyle, sceneNumbers));
    } finally {
      setIsGeneratingPrompts(false);
      setGeneratingPromptScene(null);
      setAiLiveStatus(null);
    }
  };

  const openGeminiImagePromptsQueue = (
    queue: Array<'main' | `short_${number}`>,
    index: number,
    runningStyle: string,
    sharedVisualPrompts: boolean,
    sceneNumbers?: number[]
  ) => {
    const latestProject = activeProjectRef.current;
    if (!latestProject?.multiPlatform || index >= queue.length) {
      setGeminiModalState(null);
      return;
    }
    const itemTarget = queue[index];
    const isMain = itemTarget === 'main';
    const clipNum = isMain ? null : Number(itemTarget.replace('short_', ''));
    const shortClip =
      clipNum !== null
        ? latestProject.multiPlatform.shortClips.find((c) => c.clipNumber === clipNum)
        : undefined;

    const scenes = isMain
      ? sceneNumbers
        ? latestProject.content.storyboard.filter((sc) => sceneNumbers.includes(sc.sceneNumber))
        : latestProject.content.storyboard
      : shortClip
        ? sceneNumbers
          ? shortClip.storyboard.filter((sc) => sceneNumbers.includes(sc.sceneNumber))
          : shortClip.storyboard
        : [];

    if (scenes.length === 0) {
      openGeminiImagePromptsQueue(queue, index + 1, runningStyle, sharedVisualPrompts, sceneNumbers);
      return;
    }

    const platformId = isMain ? latestProject.multiPlatform.mainPlatform : 'tiktok';
    const aspectRatio: AspectRatio = isMain ? '16:9' : '9:16';
    const { systemInstruction, prompt } = buildImagePromptsPrompt({
      topic: latestProject.topic,
      platformId,
      aspectRatio,
      sharedVisualPrompts,
      masterVisualStyle: runningStyle,
      channelProfile: activeChannel,
      scenes,
    });
    const promptText = composeGeminiAppPrompt({
      systemInstruction,
      userPrompt: prompt,
      outputSchema: IMAGE_PROMPTS_JSON_SCHEMA,
    });

    const targetTitle = isMain ? 'คลิปหลัก (16:9)' : `คลิปสั้น #${clipNum}`;
    setGeminiModalState({
      badge:
        queue.length > 1
          ? `พรอมต์ภาพ (${index + 1}/${queue.length})`
          : 'พรอมต์ภาพ AI',
      title: `สร้างพรอมต์ภาพ: ${targetTitle}`,
      subtitle:
        queue.length > 1
          ? 'เมื่อนำเข้าคลิปนี้สำเร็จ ระบบจะเปิดพรอมต์ของคลิปถัดไปในชุดให้อัตโนมัติ'
          : undefined,
      promptText,
      importButtonLabel: 'นำเข้าพรอมต์ภาพ',
      onImport: (rawText) => {
        const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
        if (parsed.ok === false) {
          return {
            status: 'parse_error',
            errorTitle: parsed.errorTitle,
            errorDetail: parsed.errorDetail,
            repairPrompt: parsed.repairPrompt,
          };
        }
        const check = validateImagePromptsResult(parsed.data);
        if (check.ok === false) {
          return {
            status: 'missing_fields',
            missingLabels: check.missingLabels,
            followUpPrompt: promptText,
          };
        }
        const nextStyle =
          runningStyle || check.data.masterVisualStyle || latestProject.content.masterVisualStyle || '';
        const map = new Map<number, string>();
        for (const item of check.data.prompts) {
          map.set(item.sceneNumber, item.imagePrompt);
        }

        const current = activeProjectRef.current;
        if (current?.multiPlatform) {
          if (isMain) {
            updateProjectRecord({
              ...current,
              content: {
                ...current.content,
                masterVisualStyle: nextStyle,
                storyboard: current.content.storyboard.map((sc) =>
                  map.has(sc.sceneNumber) ? { ...sc, imagePrompt: map.get(sc.sceneNumber) } : sc
                ),
              },
            });
          } else {
            updateProjectRecord({
              ...current,
              content: {
                ...current.content,
                masterVisualStyle: nextStyle,
              },
              multiPlatform: {
                ...current.multiPlatform,
                shortClips: current.multiPlatform.shortClips.map((sc) =>
                  sc.clipNumber === clipNum
                    ? {
                        ...sc,
                        storyboard: sc.storyboard.map((s) =>
                          map.has(s.sceneNumber) ? { ...s, imagePrompt: map.get(s.sceneNumber) } : s
                        ),
                      }
                    : sc
                ),
              },
            });
          }
        }

        if (index + 1 < queue.length) {
          openGeminiImagePromptsQueue(queue, index + 1, nextStyle, sharedVisualPrompts, sceneNumbers);
        } else {
          setGeminiModalState(null);
        }
        return { status: 'success', notes: parsed.repairedNotes };
      },
    });
  };

  // สร้างพรอมต์ภาพ (โหมดหลายแพลตฟอร์ม: คลิปหลัก / คลิปสั้นเฉพาะอัน / ทั้งชุด — บันทึกความคืบหน้าทีละคลิปเพื่อกู้คืนเฉพาะส่วนที่ล้มเหลวได้)
  const handleGenerateMultiImagePrompts = async (
    target: 'main' | `short_${number}` | 'all_clips',
    masterStyle: string,
    sharedVisualPrompts: boolean,
    sceneNumbers?: number[],
    onlyClipsAfterFailure?: Array<'main' | `short_${number}`>
  ) => {
    if (!activeProject?.multiPlatform || isGeneratingPrompts) return;

    const queue: Array<'main' | `short_${number}`> = onlyClipsAfterFailure
      ? onlyClipsAfterFailure
      : target === 'all_clips'
        ? [
            'main',
            ...activeProject.multiPlatform.shortClips.map(
              (sc) => `short_${sc.clipNumber}` as `short_${number}`
            ),
          ]
        : [target];

    if (aiMode === 'gemini_app') {
      openGeminiImagePromptsQueue(queue, 0, masterStyle, sharedVisualPrompts, sceneNumbers);
      return;
    }

    setIsGeneratingPrompts(true);
    setPromptError(null);
    setRetryPromptsAction(null);
    setAiLiveStatus(null);
    const targetIndicator =
      target === 'all_clips'
        ? 'all_clips'
        : `${target}:${sceneNumbers?.length === 1 ? sceneNumbers[0] : 'all'}`;
    setGeneratingMultiPromptTarget(targetIndicator);

    let runningStyle = masterStyle;
    let workingProject: SavedProject = {
      ...activeProject,
      content: { ...activeProject.content },
      multiPlatform: {
        ...activeProject.multiPlatform,
        shortClips: [...activeProject.multiPlatform.shortClips],
      },
    };

    try {
      const requestPromptsForScenes = async (
        scenes: Array<{
          sceneNumber: number;
          timeRange: string;
          visualAndCamera: string;
          dialogue: string;
        }>,
        platformId: PlatformId,
        aspectRatio: AspectRatio
      ) => {
        const { data } = await callAiEndpoint<{
          masterVisualStyle?: string;
          prompts: Array<{ sceneNumber: number; imagePrompt: string }>;
        }>(
          '/api/generate-image-prompts',
          {
            topic: workingProject.topic,
            platform: platformId,
            aspectRatio,
            sharedVisualPrompts,
            channelProfile: activeChannel,
            masterVisualStyle: runningStyle,
            scenes,
          },
          buildAiCallOptions()
        );
        if (!runningStyle && data.masterVisualStyle) {
          runningStyle = String(data.masterVisualStyle);
        }
        const map = new Map<number, string>();
        for (const item of data.prompts || []) {
          map.set(item.sceneNumber, item.imagePrompt);
        }
        return map;
      };

      for (let qIdx = 0; qIdx < queue.length; qIdx++) {
        const itemTarget = queue[qIdx];
        try {
          if (itemTarget === 'main') {
            const targetScenes = sceneNumbers
              ? workingProject.content.storyboard.filter((sc) =>
                  sceneNumbers.includes(sc.sceneNumber)
                )
              : workingProject.content.storyboard;
            if (targetScenes.length > 0) {
              const map = await requestPromptsForScenes(
                targetScenes,
                workingProject.multiPlatform!.mainPlatform,
                '16:9'
              );
              workingProject = {
                ...workingProject,
                content: {
                  ...workingProject.content,
                  masterVisualStyle: runningStyle,
                  storyboard: workingProject.content.storyboard.map((sc) =>
                    map.has(sc.sceneNumber)
                      ? { ...sc, imagePrompt: map.get(sc.sceneNumber) }
                      : sc
                  ),
                },
              };
              updateProjectRecord(workingProject);
            }
          } else {
            const clipNum = Number(itemTarget.replace('short_', ''));
            const clipIdx = workingProject.multiPlatform!.shortClips.findIndex(
              (c) => c.clipNumber === clipNum
            );
            if (clipIdx >= 0) {
              const clip = workingProject.multiPlatform!.shortClips[clipIdx];
              const targetScenes = sceneNumbers
                ? clip.storyboard.filter((sc) => sceneNumbers.includes(sc.sceneNumber))
                : clip.storyboard;

              if (targetScenes.length > 0) {
                const map = await requestPromptsForScenes(targetScenes, 'tiktok', '9:16');
                const nextShortClips = workingProject.multiPlatform!.shortClips.map((sc, idx) =>
                  idx === clipIdx
                    ? {
                        ...sc,
                        storyboard: sc.storyboard.map((s) =>
                          map.has(s.sceneNumber)
                            ? { ...s, imagePrompt: map.get(s.sceneNumber) }
                            : s
                        ),
                      }
                    : sc
                );
                workingProject = {
                  ...workingProject,
                  content: {
                    ...workingProject.content,
                    masterVisualStyle: runningStyle,
                  },
                  multiPlatform: {
                    ...workingProject.multiPlatform!,
                    shortClips: nextShortClips,
                  },
                };
                updateProjectRecord(workingProject);
              }
            }
          }
        } catch (stepErr) {
          const remainingQueue = queue.slice(qIdx);
          const msg =
            stepErr instanceof Error
              ? stepErr.message
              : 'เกิดข้อผิดพลาดในการสร้างพรอมต์ภาพบางส่วน';
          setPromptError(
            remainingQueue.length < queue.length
              ? `${msg} (บันทึกพรอมต์ส่วนที่เสร็จแล้วไว้เรียบร้อย เหลืออีก ${remainingQueue.length} คลิป)`
              : msg
          );
          setRetryPromptsAction(
            () => () =>
              handleGenerateMultiImagePrompts(
                target,
                runningStyle,
                sharedVisualPrompts,
                sceneNumbers,
                remainingQueue
              )
          );
          return;
        }
      }
    } finally {
      setIsGeneratingPrompts(false);
      setGeneratingMultiPromptTarget(null);
      setAiLiveStatus(null);
    }
  };

  const handleUpdateMasterVisualStyle = (style: string) => {
    if (!activeProject) return;
    updateProjectRecord({
      ...activeProject,
      content: {
        ...activeProject.content,
        masterVisualStyle: style,
      },
    });
  };

  const handleToggleSharedVisualPrompts = (shared: boolean) => {
    if (!activeProject?.multiPlatform) return;
    updateProjectRecord({
      ...activeProject,
      multiPlatform: {
        ...activeProject.multiPlatform,
        sharedVisualPrompts: shared,
      },
    });
  };

  const handleSaveABPair = (pair: ABTestPair) => {
    if (!activeProject) return;
    updateProjectRecord({
      ...activeProject,
      content: {
        ...activeProject.content,
        abTestPair: pair,
      },
    });
  };

  // === ฟีเจอร์ "สร้างพรอมต์วิดีโอ AI (แนวคนจริง 10 วินาที)" ===
  const handleGenerateVideoBible = async () => {
    if (!activeProject || isGeneratingVideoBible) return;

    if (aiMode === 'gemini_app') {
      const shortClipsSummary = activeProject.multiPlatform?.shortClips.map((sc) => ({
        clipNumber: sc.clipNumber,
        title: sc.title,
        scenes: sc.storyboard.map((s) => s.visualAndCamera).join(' / '),
      }));
      const promptText = composeGeminiAppPrompt({
        systemInstruction: buildVideoBibleSystemInstruction(),
        userPrompt: buildVideoBiblePrompt({
          topic: activeProject.topic,
          channelProfile: activeChannel,
          storyboard: activeProject.content.storyboard,
          shortClipsSummary,
          lookStyle: activeProject.content.videoBible?.lookStyle,
        }),
        outputSchema: VIDEO_BIBLE_JSON_SCHEMA,
      });

      setGeminiModalState({
        badge: 'พรอมต์วิดีโอ AI · ขั้นที่ 1',
        title: 'สร้างสมุดตัวละคร & สมุดฉาก (Character & Look Bible)',
        subtitle:
          'กำหนดหน้าตา เสื้อผ้า ฉาก และสไตล์ภาพตายตัวเพื่อให้เจนวิดีโอต่อเนื่องหลายช่วงแล้วไม่เพี้ยน',
        promptText,
        importButtonLabel: 'นำเข้าสมุดตัวละคร & ฉาก',
        onImport: (rawText) => {
          const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
          if (parsed.ok === false) {
            return {
              status: 'parse_error',
              errorTitle: parsed.errorTitle,
              errorDetail: parsed.errorDetail,
              repairPrompt: parsed.repairPrompt,
            };
          }
          const latest = activeProjectRef.current ?? activeProject;
          const check = validateVideoBibleResult(
            parsed.data,
            latest.content.videoBible?.lookStyle
          );
          if (check.ok === false) {
            return {
              status: 'missing_fields',
              missingLabels: check.missingLabels,
              followUpPrompt: promptText,
            };
          }
          updateProjectRecord({
            ...latest,
            content: {
              ...latest.content,
              videoBible: check.data,
            },
          });
          setGeminiModalState(null);
          return { status: 'success', notes: parsed.repairedNotes };
        },
      });
      return;
    }

    setIsGeneratingVideoBible(true);
    setVideoPromptError(null);
    setRetryVideoPromptsAction(null);
    setAiLiveStatus(null);

    try {
      const shortClipsSummary = activeProject.multiPlatform?.shortClips.map((sc) => ({
        clipNumber: sc.clipNumber,
        title: sc.title,
        scenes: sc.storyboard.map((s) => s.visualAndCamera).join(' / '),
      }));

      const { data: nextBible } = await callAiEndpoint<VideoBible>(
        '/api/generate-video-bible',
        {
          topic: activeProject.topic,
          channelProfile: activeChannel,
          storyboard: activeProject.content.storyboard,
          shortClipsSummary,
          lookStyle: activeProject.content.videoBible?.lookStyle,
        },
        buildAiCallOptions()
      );

      updateProjectRecord({
        ...activeProject,
        content: {
          ...activeProject.content,
          videoBible: nextBible,
        },
      });
    } catch (err) {
      setVideoPromptError(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการสร้างสมุดตัวละคร กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"'
      );
      setRetryVideoPromptsAction(() => () => handleGenerateVideoBible());
    } finally {
      setIsGeneratingVideoBible(false);
      setAiLiveStatus(null);
    }
  };

  const handleUpdateVideoBible = (nextBible: VideoBible) => {
    if (!activeProject) return;
    updateProjectRecord({
      ...activeProject,
      content: {
        ...activeProject.content,
        videoBible: {
          ...nextBible,
          updatedAt: new Date().toISOString(),
        },
      },
    });
  };

  const handleApplyBibleToAllPrompts = (nextBible: VideoBible) => {
    if (!activeProject) return;
    const stampedBible: VideoBible = {
      ...nextBible,
      updatedAt: new Date().toISOString(),
    };
    const updatedMainPack = activeProject.content.videoPromptPack
      ? rebuildVideoPackFromBible(activeProject.content.videoPromptPack, stampedBible)
      : undefined;

    const updatedMultiPlatform = activeProject.multiPlatform
      ? {
          ...activeProject.multiPlatform,
          shortClips: activeProject.multiPlatform.shortClips.map((sc) =>
            sc.videoPromptPack
              ? {
                  ...sc,
                  videoPromptPack: rebuildVideoPackFromBible(sc.videoPromptPack, stampedBible),
                }
              : sc
          ),
        }
      : undefined;

    updateProjectRecord({
      ...activeProject,
      content: {
        ...activeProject.content,
        videoBible: stampedBible,
        videoPromptPack: updatedMainPack,
      },
      multiPlatform: updatedMultiPlatform,
    });
  };

  const handleGenerateVideoPrompts = async (
    target: 'main' | `short_${number}`,
    bibleOverride?: VideoBible
  ) => {
    if (!activeProject || generatingVideoPromptTarget) return;
    const bibleToUse = bibleOverride ?? activeProject.content.videoBible;
    if (!bibleToUse) {
      setVideoPromptError('กรุณาสร้างสมุดตัวละครและฉากก่อนสร้างชุดพรอมต์วิดีโอ');
      return;
    }

    const mp = activeProject.multiPlatform;
    let aspectRatio: AspectRatio = '16:9';
    let sharedVisualPrompts = false;
    let durationSeconds = Math.round(activeProject.durationMinutes * 60);
    let storyboard = activeProject.content.storyboard;
    let script = activeProject.content.script;

    if (target === 'main') {
      if (!mp) {
        aspectRatio = getPlatformConfig(activeProject.platform, facebookAspectRatio).aspectRatio;
      } else {
        aspectRatio = '16:9';
      }
    } else if (mp) {
      const clipNum = Number(target.replace('short_', ''));
      const shortClip = mp.shortClips.find((c) => c.clipNumber === clipNum);
      if (!shortClip) {
        setVideoPromptError('ไม่พบข้อมูลคลิปสั้น');
        return;
      }
      aspectRatio = '9:16';
      sharedVisualPrompts = mp.sharedVisualPrompts;
      durationSeconds = shortClip.targetDurationSeconds;
      storyboard = shortClip.storyboard;
      script = shortClip.script;
    }

    if (aiMode === 'gemini_app') {
      const promptText = composeGeminiAppPrompt({
        systemInstruction: buildVideoPromptsSystemInstruction({
          durationSeconds,
          channelProfile: activeChannel,
        }),
        userPrompt: buildVideoPromptsPrompt({
          topic: activeProject.topic,
          aspectRatio,
          sharedVisualPrompts,
          durationSeconds,
          storyboard,
          script,
          videoBible: bibleToUse,
        }),
        outputSchema: VIDEO_PROMPTS_JSON_SCHEMA,
      });

      setGeminiModalState({
        badge: 'พรอมต์วิดีโอ AI 10 วินาที',
        title:
          target === 'main'
            ? 'สร้างชุดพรอมต์วิดีโอ 10 วินาที (คลิปหลัก)'
            : `สร้างชุดพรอมต์วิดีโอ 10 วินาที (คลิปสั้น #${target.replace('short_', '')})`,
        subtitle:
          'หลังนำเข้า แอพจะใส่บล็อกตัวละคร ฉาก และสไตล์ภาพจากสมุดตัวละครแบบคำต่อคำให้โดยอัตโนมัติ',
        promptText,
        importButtonLabel: 'นำเข้าชุดพรอมต์วิดีโอ 10 วิ',
        onImport: (rawText) => {
          const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
          if (parsed.ok === false) {
            return {
              status: 'parse_error',
              errorTitle: parsed.errorTitle,
              errorDetail: parsed.errorDetail,
              repairPrompt: parsed.repairPrompt,
            };
          }
          const check = validateVideoPromptsResult(
            parsed.data,
            bibleToUse,
            aspectRatio,
            sharedVisualPrompts
          );
          if (check.ok === false) {
            return {
              status: 'missing_fields',
              missingLabels: check.missingLabels,
              followUpPrompt: promptText,
            };
          }
          const latest = activeProjectRef.current ?? activeProject;
          if (target === 'main') {
            updateProjectRecord({
              ...latest,
              content: {
                ...latest.content,
                videoBible: bibleToUse,
                videoPromptPack: check.data,
              },
            });
          } else if (latest.multiPlatform) {
            const clipNum = Number(target.replace('short_', ''));
            updateProjectRecord({
              ...latest,
              content: {
                ...latest.content,
                videoBible: bibleToUse,
              },
              multiPlatform: {
                ...latest.multiPlatform,
                shortClips: latest.multiPlatform.shortClips.map((sc) =>
                  sc.clipNumber === clipNum ? { ...sc, videoPromptPack: check.data } : sc
                ),
              },
            });
          }
          setGeminiModalState(null);
          return { status: 'success', notes: parsed.repairedNotes };
        },
      });
      return;
    }

    setGeneratingVideoPromptTarget(target);
    setVideoPromptError(null);
    setRetryVideoPromptsAction(null);
    setAiLiveStatus(null);

    try {
      const { data: pack } = await callAiEndpoint<VideoPromptPack>(
        '/api/generate-video-prompts',
        {
          topic: activeProject.topic,
          aspectRatio,
          sharedVisualPrompts,
          durationSeconds,
          channelProfile: activeChannel,
          storyboard,
          script,
          videoBible: bibleToUse,
        },
        buildAiCallOptions()
      );

      if (target === 'main') {
        updateProjectRecord({
          ...activeProject,
          content: {
            ...activeProject.content,
            videoBible: bibleToUse,
            videoPromptPack: pack,
          },
        });
      } else if (mp) {
        const clipNum = Number(target.replace('short_', ''));
        updateProjectRecord({
          ...activeProject,
          content: {
            ...activeProject.content,
            videoBible: bibleToUse,
          },
          multiPlatform: {
            ...mp,
            shortClips: mp.shortClips.map((sc) =>
              sc.clipNumber === clipNum ? { ...sc, videoPromptPack: pack } : sc
            ),
          },
        });
      }
    } catch (err) {
      setVideoPromptError(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการสร้างพรอมต์วิดีโอ กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"'
      );
      setRetryVideoPromptsAction(() => () => handleGenerateVideoPrompts(target, bibleOverride));
    } finally {
      setGeneratingVideoPromptTarget(null);
      setAiLiveStatus(null);
    }
  };

  const handleRegenerateVideoSegment = async (
    target: 'main' | `short_${number}`,
    segment: VideoSegmentPrompt
  ) => {
    if (!activeProject || !activeProject.content.videoBible || regeneratingVideoTarget) return;

    const mp = activeProject.multiPlatform;
    let aspectRatio: AspectRatio = '16:9';
    let sharedVisualPrompts = false;
    let currentPack = activeProject.content.videoPromptPack;

    if (target === 'main') {
      aspectRatio = mp
        ? '16:9'
        : getPlatformConfig(activeProject.platform, facebookAspectRatio).aspectRatio;
    } else if (mp) {
      const clipNum = Number(target.replace('short_', ''));
      const shortClip = mp.shortClips.find((c) => c.clipNumber === clipNum);
      aspectRatio = '9:16';
      sharedVisualPrompts = mp.sharedVisualPrompts;
      currentPack = shortClip?.videoPromptPack;
    }

    const prevSeg = currentPack?.segments.find(
      (s) => s.segmentNumber === segment.segmentNumber - 1
    );

    if (aiMode === 'gemini_app') {
      const bible = activeProject.content.videoBible;
      const promptText = composeGeminiAppPrompt({
        systemInstruction: buildRegenerateVideoSegmentSystemInstruction(segment),
        userPrompt: buildRegenerateVideoSegmentPrompt({
          topic: activeProject.topic,
          aspectRatio,
          videoBible: bible,
          segment,
          prevEndFrame: prevSeg?.endFrameDescription || '',
          issueNote: segment.notesTh,
        }),
        outputSchema: VIDEO_SEGMENT_JSON_SCHEMA,
      });

      setGeminiModalState({
        badge: `คิดใหม่เฉพาะช่วงที่ ${segment.segmentNumber}`,
        title: `พรอมต์คิดใหม่ช่วงที่ ${segment.segmentNumber} (${segment.timeRange})`,
        promptText,
        importButtonLabel: `นำเข้าช่วงที่ ${segment.segmentNumber}`,
        onImport: (rawText) => {
          const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
          if (parsed.ok === false) {
            return {
              status: 'parse_error',
              errorTitle: parsed.errorTitle,
              errorDetail: parsed.errorDetail,
              repairPrompt: parsed.repairPrompt,
            };
          }
          const latest = activeProjectRef.current ?? activeProject;
          const latestBible = latest.content.videoBible ?? bible;
          const check = validateVideoSegmentResult(
            parsed.data,
            latestBible,
            aspectRatio,
            sharedVisualPrompts,
            segment.segmentNumber,
            segment.timeRange,
            {
              notesTh: segment.notesTh,
              attemptCount: segment.attemptCount,
            }
          );
          if (check.ok === false) {
            return {
              status: 'missing_fields',
              missingLabels: check.missingLabels,
              followUpPrompt: promptText,
            };
          }
          const nextSeg: VideoSegmentPrompt = {
            ...check.data,
            status: 'pending',
            notesTh: segment.notesTh ?? check.data.notesTh ?? '',
            attemptCount: segment.attemptCount ?? check.data.attemptCount ?? 0,
          };
          if (target === 'main' && latest.content.videoPromptPack) {
            updateProjectRecord({
              ...latest,
              content: {
                ...latest.content,
                videoPromptPack: {
                  ...latest.content.videoPromptPack,
                  segments: latest.content.videoPromptPack.segments.map((s) =>
                    s.segmentNumber === nextSeg.segmentNumber ? nextSeg : s
                  ),
                },
              },
            });
          } else if (latest.multiPlatform) {
            const clipNum = Number(target.replace('short_', ''));
            updateProjectRecord({
              ...latest,
              multiPlatform: {
                ...latest.multiPlatform,
                shortClips: latest.multiPlatform.shortClips.map((sc) => {
                  if (sc.clipNumber !== clipNum || !sc.videoPromptPack) return sc;
                  return {
                    ...sc,
                    videoPromptPack: {
                      ...sc.videoPromptPack,
                      segments: sc.videoPromptPack.segments.map((s) =>
                        s.segmentNumber === nextSeg.segmentNumber ? nextSeg : s
                      ),
                    },
                  };
                }),
              },
            });
          }
          setGeminiModalState(null);
          return { status: 'success', notes: parsed.repairedNotes };
        },
      });
      return;
    }

    const regKey = `${target}:${segment.segmentNumber}`;
    setRegeneratingVideoTarget(regKey);
    setVideoPromptError(null);
    setRetryVideoPromptsAction(null);
    setAiLiveStatus(null);

    try {
      const { data: nextSeg } = await callAiEndpoint<VideoSegmentPrompt>(
        '/api/regenerate-video-segment',
        {
          topic: activeProject.topic,
          aspectRatio,
          sharedVisualPrompts,
          videoBible: activeProject.content.videoBible,
          segment,
          prevEndFrame: prevSeg?.endFrameDescription || '',
          issueNote: segment.notesTh || '',
        },
        buildAiCallOptions()
      );

      const mergedSeg: VideoSegmentPrompt = {
        ...nextSeg,
        status: 'pending',
        notesTh: segment.notesTh ?? nextSeg.notesTh ?? '',
        attemptCount: segment.attemptCount ?? nextSeg.attemptCount ?? 0,
      };

      const latest = activeProjectRef.current ?? activeProject;
      if (target === 'main' && latest.content.videoPromptPack) {
        updateProjectRecord({
          ...latest,
          content: {
            ...latest.content,
            videoPromptPack: {
              ...latest.content.videoPromptPack,
              segments: latest.content.videoPromptPack.segments.map((s) =>
                s.segmentNumber === mergedSeg.segmentNumber ? mergedSeg : s
              ),
            },
          },
        });
      } else if (latest.multiPlatform) {
        const clipNum = Number(target.replace('short_', ''));
        updateProjectRecord({
          ...latest,
          multiPlatform: {
            ...latest.multiPlatform,
            shortClips: latest.multiPlatform.shortClips.map((sc) => {
              if (sc.clipNumber !== clipNum || !sc.videoPromptPack) return sc;
              return {
                ...sc,
                videoPromptPack: {
                  ...sc.videoPromptPack,
                  segments: sc.videoPromptPack.segments.map((s) =>
                    s.segmentNumber === mergedSeg.segmentNumber ? mergedSeg : s
                  ),
                },
              };
            }),
          },
        });
      }
    } catch (err) {
      setVideoPromptError(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการคิดใหม่เฉพาะช่วง กรุณากด "ลองใหม่เฉพาะส่วนที่ล้มเหลว"'
      );
      setRetryVideoPromptsAction(() => () => handleRegenerateVideoSegment(target, segment));
    } finally {
      setRegeneratingVideoTarget(null);
      setAiLiveStatus(null);
    }
  };

  const handleUpdateVideoSegment = (
    target: 'main' | `short_${number}`,
    updatedSegment: VideoSegmentPrompt
  ) => {
    const latest = activeProjectRef.current ?? activeProject;
    if (!latest) return;

    if (target === 'main' && latest.content.videoPromptPack) {
      const nextProject: SavedProject = {
        ...latest,
        content: {
          ...latest.content,
          videoPromptPack: {
            ...latest.content.videoPromptPack,
            segments: latest.content.videoPromptPack.segments.map((s) =>
              s.segmentNumber === updatedSegment.segmentNumber ? updatedSegment : s
            ),
          },
        },
      };
      activeProjectRef.current = nextProject;
      updateProjectRecord(nextProject);
    } else if (latest.multiPlatform) {
      const clipNum = Number(target.replace('short_', ''));
      const nextProject: SavedProject = {
        ...latest,
        multiPlatform: {
          ...latest.multiPlatform,
          shortClips: latest.multiPlatform.shortClips.map((sc) => {
            if (sc.clipNumber !== clipNum || !sc.videoPromptPack) return sc;
            return {
              ...sc,
              videoPromptPack: {
                ...sc.videoPromptPack,
                segments: sc.videoPromptPack.segments.map((s) =>
                  s.segmentNumber === updatedSegment.segmentNumber ? updatedSegment : s
                ),
              },
            };
          }),
        },
      };
      activeProjectRef.current = nextProject;
      updateProjectRecord(nextProject);
    }
  };

  const handleSelectHistoryProject = (project: SavedProject) => {
    setActiveProject(project);
    setDriveError(null);
    setSectionError(null);
    setRetrySectionAction(null);
    setPromptError(null);
    setRetryPromptsAction(null);
    setVideoPromptError(null);
    setRetryVideoPromptsAction(null);
    setPendingShortsPack(null);
    setPendingShortsPackError(null);
    setActivePage('results');
  };

  const handleDeleteHistoryProject = (id: string) => {
    const next = history.filter((item) => item.id !== id);
    persistHistory(next);
    if (activeProject?.id === id) {
      setActiveProject(null);
      if (activePage === 'results') {
        setActivePage('history');
      }
    }
  };

  return (
    <div className="min-h-screen bg-[#0B0E14] text-slate-100 flex flex-col">
      <TopBar
        activePage={activePage}
        hasActiveResult={Boolean(activeProject)}
        historyCount={history.length}
        winningHooksCount={winningHooks.length}
        account={account}
        isConnectingGoogle={isConnectingGoogle}
        onNavigate={(page) => {
          if (page === 'compose') {
            setGeminiAppSession(null);
          }
          setActivePage(page);
        }}
        onConnectGoogle={handleConnectGoogle}
        onDisconnectGoogle={handleDisconnectGoogle}
      />

      {storageWarning && (
        <div className="max-w-[1240px] mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200">
            {storageWarning}
          </div>
        </div>
      )}

      {fallbackNotice && (
        <div className="max-w-[1240px] mx-auto w-full px-4 sm:px-6 pt-4">
          <div className="flex items-center justify-between gap-3 p-3 rounded-lg bg-sky-500/10 border border-sky-500/30 text-xs sm:text-sm text-sky-200">
            <div className="flex items-center gap-2 min-w-0">
              <AlertTriangle className="w-4 h-4 text-sky-400 shrink-0" />
              <span>{fallbackNotice}</span>
            </div>
            <button
              type="button"
              onClick={() => setFallbackNotice(null)}
              aria-label="ปิดการแจ้งเตือนโมเดลสำรอง"
              className="p-1 text-sky-300 hover:text-sky-100 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      <main className="flex-1">
        {activePage === 'compose' &&
          (geminiAppSession && activeProject?.id === geminiAppSession.projectId ? (
            <GeminiAppWorkspace
              options={geminiAppSession.options}
              granularity={geminiGranularity}
              project={activeProject}
              activeChannel={activeChannel}
              referenceHooks={getReferenceHooksForPlatform(activeProject.platform)}
              shortReferenceHooks={getReferenceHooksForPlatform('tiktok')}
              onGranularityChange={handleGeminiGranularityChange}
              onUpdateProject={updateProjectRecord}
              onFinishToResults={async (finalProject) => {
                updateProjectRecord(finalProject);
                setGeminiAppSession(null);
                setActivePage('results');
                if (getInMemoryAccessToken()) {
                  await saveCompletedProjectToDrive(
                    finalProject,
                    Boolean(finalProject.multiPlatform)
                  );
                }
              }}
              onBackToComposer={() => {
                setGeminiAppSession(null);
              }}
            />
          ) : (
            <ComposerHome
              topic={composerTopic}
              selectedPlatforms={selectedPlatforms}
              facebookAspectRatio={facebookAspectRatio}
              activeChannel={activeChannel}
              channelProfiles={channelProfiles}
              winningHooksCount={winningHooks.length}
              aiMode={aiMode}
              geminiGranularity={geminiGranularity}
              isGenerating={isGenerating}
              generationStep={generationStep}
              generatingMultiMode={generatingMultiMode}
              liveStatus={aiLiveStatus}
              errorMsg={generateError}
              account={account}
              folderName={settings.folderName}
              onAiModeChange={handleAiModeChange}
              onGeminiGranularityChange={handleGeminiGranularityChange}
              onTopicChange={setComposerTopic}
              onSelectedPlatformsChange={setSelectedPlatforms}
              onFacebookAspectRatioChange={setFacebookAspectRatio}
              onSelectChannelProfile={handleSelectActiveProfile}
              onGenerate={handleGenerate}
              onConnectGoogle={handleConnectGoogle}
              onOpenSettings={() => setActivePage('settings')}
              onOpenChannelProfiles={() => setActivePage('channel-profile')}
            />
          ))}

        {activePage === 'results' &&
          activeProject &&
          (activeProject.multiPlatform ? (
            <MultiPlatformResults
              project={activeProject}
              isSavingToDrive={isSavingToDrive}
              driveError={driveError}
              regeneratingKey={regeneratingMultiKey}
              sectionError={sectionError}
              isGeneratingPrompts={isGeneratingPrompts}
              generatingPromptTarget={generatingMultiPromptTarget}
              promptError={promptError}
              isGeneratingVideoBible={isGeneratingVideoBible}
              generatingVideoPromptTarget={generatingVideoPromptTarget}
              regeneratingVideoTarget={regeneratingVideoTarget}
              liveStatus={aiLiveStatus}
              videoPromptError={videoPromptError}
              onRetrySection={retrySectionAction ?? undefined}
              onRetryPrompts={retryPromptsAction ?? undefined}
              onRetryVideoPrompts={retryVideoPromptsAction ?? undefined}
              onRegenerateMainSection={handleRegenerateSection}
              onRegenerateShortSection={handleRegenerateShortSection}
              onSaveToDrive={handleManualSaveToDrive}
              onNewProject={() => {
                setGenerateError(null);
                setComposerTopic('');
                setGeminiAppSession(null);
                setActivePage('compose');
              }}
              onOpenSettings={() => setActivePage('settings')}
              onMainHookFeedback={handleHookFeedback}
              onShortHookFeedback={handleShortHookFeedback}
              onGenerateImagePrompts={handleGenerateMultiImagePrompts}
              onUpdateMasterVisualStyle={handleUpdateMasterVisualStyle}
              onToggleSharedVisualPrompts={handleToggleSharedVisualPrompts}
              onSaveABPair={handleSaveABPair}
              onGenerateVideoBible={handleGenerateVideoBible}
              onUpdateVideoBible={handleUpdateVideoBible}
              onApplyBibleToAllPrompts={handleApplyBibleToAllPrompts}
              onGenerateVideoPrompts={handleGenerateVideoPrompts}
              onRegenerateVideoSegment={handleRegenerateVideoSegment}
              onUpdateVideoSegment={handleUpdateVideoSegment}
            />
          ) : (
            <ResultsWorkspace
              project={activeProject}
              isSavingToDrive={isSavingToDrive}
              driveError={driveError}
              regeneratingSection={regeneratingSection}
              sectionError={sectionError}
              isGeneratingPrompts={isGeneratingPrompts}
              generatingPromptScene={generatingPromptScene}
              promptError={promptError}
              isGeneratingVideoBible={isGeneratingVideoBible}
              isGeneratingVideoPrompts={generatingVideoPromptTarget === 'main'}
              regeneratingVideoTarget={regeneratingVideoTarget}
              liveStatus={aiLiveStatus}
              videoPromptError={videoPromptError}
              pendingShortsPackError={
                pendingShortsPack?.projectId === activeProject.id ? pendingShortsPackError : null
              }
              isRetryingShortsPack={isRetryingShortsPack}
              onRetryShortsPack={handleRetryShortsPack}
              onRetrySection={retrySectionAction ?? undefined}
              onRetryPrompts={retryPromptsAction ?? undefined}
              onRetryVideoPrompts={retryVideoPromptsAction ?? undefined}
              onRegenerateSection={handleRegenerateSection}
              onSaveToDrive={handleManualSaveToDrive}
              onNewProject={() => {
                setGenerateError(null);
                setComposerTopic('');
                setGeminiAppSession(null);
                setActivePage('compose');
              }}
              onOpenSettings={() => setActivePage('settings')}
              onHookFeedback={handleHookFeedback}
              onGenerateImagePrompts={handleGenerateImagePrompts}
              onUpdateMasterVisualStyle={handleUpdateMasterVisualStyle}
              onSaveABPair={handleSaveABPair}
              onGenerateVideoBible={handleGenerateVideoBible}
              onUpdateVideoBible={handleUpdateVideoBible}
              onApplyBibleToAllPrompts={handleApplyBibleToAllPrompts}
              onGenerateVideoPrompts={handleGenerateVideoPrompts}
              onRegenerateVideoSegment={handleRegenerateVideoSegment}
              onUpdateVideoSegment={handleUpdateVideoSegment}
            />
          ))}

        {activePage === 'hook-checker' && (
          <HookCheckerView
            aiMode={aiMode}
            defaultPlatform={selectedPlatforms[0] ?? 'youtube_long'}
            activeChannel={activeChannel}
            modelPreferences={modelPreferences}
            onFallbackUsed={handleFallbackUsed}
            onUnavailableModels={handleRecordUnavailableModels}
            onSaveWinningHook={(hookText, technique, platform, topic) => {
              handleAddOrUpdateWinningHook({
                id: `wh_${Date.now()}`,
                hookText,
                technique,
                platform,
                topic,
                metricsNote: '',
                source: 'liked',
                createdAt: new Date().toISOString(),
              });
            }}
          />
        )}

        {activePage === 'topic-bank' && (
          <TopicBankView
            aiMode={aiMode}
            defaultPlatform={selectedPlatforms[0] ?? 'youtube_long'}
            activeChannel={activeChannel}
            savedTopics={topicBank}
            modelPreferences={modelPreferences}
            onFallbackUsed={handleFallbackUsed}
            onUnavailableModels={handleRecordUnavailableModels}
            onSaveTopic={handleSaveTopicItem}
            onUpdateStatus={handleUpdateTopicStatus}
            onDeleteTopic={handleDeleteTopicItem}
            onUseTopic={handleUseTopicFromBank}
          />
        )}

        {activePage === 'hook-library' && (
          <HookLibraryView
            hooks={winningHooks}
            defaultPlatform={selectedPlatforms[0] ?? 'youtube_long'}
            onAddOrUpdateHook={handleAddOrUpdateWinningHook}
            onDeleteHook={handleDeleteWinningHook}
          />
        )}

        {activePage === 'channel-profile' && (
          <ChannelProfileView
            profiles={channelProfiles}
            activeProfileId={activeProfileId}
            onSelectActiveProfile={handleSelectActiveProfile}
            onSaveProfile={handleSaveChannelProfile}
            onDeleteProfile={handleDeleteChannelProfile}
            onBack={() => setActivePage('compose')}
          />
        )}

        {activePage === 'history' && (
          <HistoryView
            history={history}
            onSelectProject={handleSelectHistoryProject}
            onDeleteProject={handleDeleteHistoryProject}
            onCreateNew={() => {
              setGeminiAppSession(null);
              setActivePage('compose');
            }}
          />
        )}

        {activePage === 'settings' && (
          <SettingsView
            settings={settings}
            onSaveSettings={handleSaveSettings}
            onClearUnavailableModels={handleClearUnavailableModels}
            onDataImported={handleReloadImportedStorageData}
            onBack={() => setActivePage(activeProject ? 'results' : 'compose')}
          />
        )}
      </main>

      <GeminiAppPromptModal
        isOpen={Boolean(geminiModalState)}
        badge={geminiModalState?.badge}
        title={geminiModalState?.title ?? ''}
        subtitle={geminiModalState?.subtitle}
        promptText={geminiModalState?.promptText ?? ''}
        importButtonLabel={geminiModalState?.importButtonLabel}
        onImportRawText={(raw) =>
          geminiModalState
            ? geminiModalState.onImport(raw)
            : {
                status: 'parse_error',
                errorTitle: 'เกิดข้อผิดพลาด',
                errorDetail: 'ไม่พบสถานะพรอมต์',
                repairPrompt: '',
              }
        }
        onClose={() => setGeminiModalState(null)}
      />
    </div>
  );
}
