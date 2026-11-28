// โครงสร้างข้อมูลหลักสำหรับ Hook Master (รองรับทั้งโหมดแพลตฟอร์มเดียวและหลายแพลตฟอร์ม)

export type PlatformId =
  | 'youtube_long'
  | 'youtube_shorts'
  | 'tiktok'
  | 'reels'
  | 'facebook';

export type AspectRatio = '16:9' | '9:16';

export interface PlatformConfig {
  id: PlatformId;
  label: string;
  shortLabel: string;
  aspectRatio: AspectRatio;
  hookWindow: string;
  guidance: string;
}

export const PLATFORMS: PlatformConfig[] = [
  {
    id: 'youtube_long',
    label: 'YouTube ยาว',
    shortLabel: 'YT ยาว',
    aspectRatio: '16:9',
    hookWindow: '3-5 วินาทีแรก',
    guidance:
      'วิดีโอแนวนอน 16:9 เน้น Curiosity Gap และ High Stakes ใน 3-5 วินาทีแรก วาง Open Loop ข้ามช่วง ไต่ระดับความเข้มข้น และ CTA ชวนดูคลิปถัดไปหรือกดติดตาม',
  },
  {
    id: 'youtube_shorts',
    label: 'YouTube Shorts',
    shortLabel: 'Shorts',
    aspectRatio: '9:16',
    hookWindow: '1-2 วินาทีแรก',
    guidance:
      'วิดีโอแนวตั้ง 9:16 ต้องเข้าประเด็นและหยุดนิ้วภายใน 1-2 วินาทีแรก ตัดฉับไว ข้อความบนจอตัวใหญ่ วางกลางจอใน Safe Zone หลบไอคอนขวาและด้านล่าง จบวนลูปหรือ CTA สั้นๆ กดติดตาม',
  },
  {
    id: 'tiktok',
    label: 'TikTok',
    shortLabel: 'TikTok',
    aspectRatio: '9:16',
    hookWindow: '1-2 วินาทีแรก',
    guidance:
      'วิดีโอแนวตั้ง 9:16 Hook ต้องกระแทกใจใน 1-2 วินาที ภาษาพูดกันเอง มี Re-hook/Pattern Interrupt ทุก 3-5 วินาที ข้อความบนจอตัวใหญ่ระดับสายตา (Safe Zone หลบแถบขวาและล่าง) และ CTA ชวนคอมเมนต์/เซฟ/แชร์',
  },
  {
    id: 'reels',
    label: 'Reels',
    shortLabel: 'Reels',
    aspectRatio: '9:16',
    hookWindow: '1-2 วินาทีแรก',
    guidance:
      'วิดีโอแนวตั้ง 9:16 ดึงความสนใจด้วยภาพและประโยคเปิดใน 1-2 วินาที เล่ากระชับ จังหวะลื่นไหล ข้อความบนจออ่านง่ายใน Safe Zone กลางจอ และ CTA ชวนแชร์หรือบันทึกไว้ดูซ้ำ',
  },
  {
    id: 'facebook',
    label: 'Facebook',
    shortLabel: 'Facebook',
    aspectRatio: '16:9',
    hookWindow: '1-3 วินาทีแรก',
    guidance:
      'ดึงดูดสายตาใน 1-3 วินาทีแรกแม้คนดูปิดเสียง (ต้องมี Text Overlay เปิดเรื่องชัดเจน) เล่าเรื่องเข้าใจง่ายชวนอินและชวนถกเถียงในคอมเมนต์และแชร์ต่อ',
  },
];

export function getPlatformConfig(
  id?: PlatformId,
  facebookAspectRatio: AspectRatio = '16:9'
): PlatformConfig {
  const found = PLATFORMS.find((p) => p.id === id) ?? PLATFORMS[0];
  if (found.id === 'facebook') {
    return {
      ...found,
      aspectRatio: facebookAspectRatio,
    };
  }
  return found;
}

// 1. โปรไฟล์สไตล์ช่อง (Channel Profile)
export interface ChannelProfile {
  id: string;
  channelName: string;
  contentNiche: string;
  toneAndCatchphrases: string;
  targetAudience: string;
  presentationStyle: string;
  taboos: string;
  updatedAt: string;
}

export interface TitleIdea {
  title: string;
  angle: string;
  techniqueGroup?: string;
  clickScore?: number;
}

export interface ThumbnailIdea {
  concept: string;
  visualElements: string;
  textOnThumbnail: string;
  colorScheme?: string;
  emotionTrigger: string;
}

export interface ABTestPair {
  pairA: {
    title: string;
    thumbnailConcept: string;
    thumbnailText: string;
  };
  pairB: {
    title: string;
    thumbnailConcept: string;
    thumbnailText: string;
  };
  savedAt: string;
}

export interface HookIdea {
  id: number;
  technique: string;
  spokenLine: string;
  visualAction: string;
  whyItWorks: string;
  isRecommended: boolean;
  recommendationReason: string;
  feedback?: 'up' | 'down' | null;
}

export interface StructureSegment {
  phase: string;
  timeRange: string;
  goal: string;
  summary: string;
  retentionDeviceType: string;
  retentionDeviceDetail: string;
}

export interface ScriptLine {
  timestamp: string;
  speakerNote: string;
  spokenText: string;
  wordCount: number;
}

export interface StoryboardScene {
  sceneNumber: number;
  timeRange: string;
  visualAndCamera: string;
  dialogue: string;
  textOverlay: string;
  soundAndMusic: string;
  editingNotes: string;
  imagePrompt?: string;
}

export interface ChecklistItem {
  item: string;
  reason: string;
}

// โครงสร้างสำหรับฟีเจอร์ "สร้างพรอมต์วิดีโอ AI (แนวคนจริง 10 วินาที)"
export interface VideoBibleCharacter {
  code: string; // เช่น CHAR_A, CHAR_B, CHAR_C
  nameTh: string;
  fixedDescription: string; // ย่อหน้าภาษาอังกฤษตายตัว
  referencePortraitPrompts: {
    front: string;
    threeQuarter: string;
    sideProfile: string;
  };
  uploadUsageTipTh: string;
}

export interface VideoBibleLocation {
  code: string; // เช่น LOC_1
  nameTh: string;
  fixedDescription: string; // บล็อกฉากภาษาอังกฤษตายตัว
}

export interface VideoBible {
  characters: VideoBibleCharacter[];
  locations: VideoBibleLocation[];
  lookStyle: string;
  updatedAt: string;
}

export type VideoSegmentStatus = 'pending' | 'generating' | 'done' | 'needs_redo';

export interface VideoSegmentPrompt {
  segmentNumber: number;
  timeRange: string; // เช่น 00:00-00:10
  sceneDurationSeconds: number;
  shotCount: number; // 1 หรือ 2 ช็อตสูงสุด
  isVoiceOver: boolean;
  voiceOverTextTh?: string; // บทบรรยายแยกสำหรับอัดเสียงถ้าเป็น voice-over
  styleBlock: string;
  locationCode: string;
  locationBlock: string;
  characterCodes: string[];
  characterBlocks: string[];
  actionAndCamera: string; // 0-3s / 3-7s / 7-10s + camera + lighting + aspect ratio
  fullPrompt: string; // ย่อหน้าเดียวพร้อมวาง
  audioAndDialogue: string;
  startFrameInstruction: string;
  endFrameDescription: string;
  negativePrompt: string;
  continuityNotesTh: string;
  faceDriftWarningTh: string;
  recommendedRefUploadTh: string;
  status?: VideoSegmentStatus;
  notesTh?: string;
  attemptCount?: number;
}

export interface VideoPromptPack {
  aspectRatio: AspectRatio;
  sharedCenterCrop: boolean;
  narrationMode: 'voice_over' | 'on_camera' | 'mixed';
  segments: VideoSegmentPrompt[];
  generatedAt: string;
}

export interface VideoGenerationQuotaState {
  clipsPerRound?: number;
  roundStartedAt?: string | null;
  clipsUsedInRound?: number;
}

export interface GeneratedContent {
  titles: TitleIdea[];
  thumbnails: ThumbnailIdea[];
  hooks: HookIdea[];
  structure: StructureSegment[];
  script: ScriptLine[];
  totalEstimatedWords: number;
  targetDurationText: string;
  storyboard: StoryboardScene[];
  prePublishChecklist: ChecklistItem[];
  masterVisualStyle?: string;
  abTestPair?: ABTestPair;
  videoBible?: VideoBible;
  videoPromptPack?: VideoPromptPack;
}

export type RegenerateSectionKey =
  | 'hooks'
  | 'structure'
  | 'script'
  | 'storyboard'
  | 'packaging';

// โครงสร้างสำหรับโหมดลงหลายแพลตฟอร์มจากหัวข้อเดียว
export interface PlatformAdaptation {
  platform: PlatformId;
  platformLabel: string;
  aspectRatio: AspectRatio;
  suggestedTitleOrCaption: string;
  cta: string;
  hashtags: string[];
}

export interface ShortClipContent {
  clipNumber: number;
  title: string;
  sourceTimestampRange: string;
  targetDurationSeconds: 30 | 45 | 60;
  whyThisSegment: string;
  hooks: HookIdea[];
  script: ScriptLine[];
  totalEstimatedWords: number;
  storyboard: StoryboardScene[];
  platformAdaptations: PlatformAdaptation[];
  videoPromptPack?: VideoPromptPack;
}

export interface PostingPlanItem {
  order: number;
  daySchedule: string;
  clipLabel: string;
  platform: PlatformId;
  platformLabel: string;
  aspectRatio: AspectRatio;
  durationText: string;
  sourceTimestampRange: string;
  recommendedTitleOrCaption: string;
  strategyNote: string;
}

export interface MultiPlatformData {
  selectedPlatforms: PlatformId[];
  facebookAspectRatio: AspectRatio;
  shortCount: number;
  shortDurationSeconds: 30 | 45 | 60;
  sharedVisualPrompts: boolean;
  mainPlatform: PlatformId;
  shortClips: ShortClipContent[];
  postingPlan: PostingPlanItem[];
}

export type ShortClipRegenerateSectionKey =
  | 'hooks'
  | 'script'
  | 'storyboard'
  | 'adaptations';

export interface DriveSaveInfo {
  fileId: string;
  fileName: string;
  fileUrl: string;
  folderId: string;
  folderName: string;
  folderUrl: string;
  savedAt: string;
}

export interface SavedProject {
  id: string;
  topic: string;
  durationMinutes: number;
  platform: PlatformId;
  channelProfileName?: string;
  createdAt: string;
  content: GeneratedContent;
  multiPlatform?: MultiPlatformData;
  driveInfo?: DriveSaveInfo;
}

export interface UnavailableModelInfo {
  model: string;
  reason: string;
  detectedAt: string;
}

export interface ModelPreferences {
  primaryModel: string;
  fallbackModel1: string;
  fallbackModel2: string;
  fallbackModel3: string;
}

export type AiExecutionMode = 'api' | 'gemini_app';
export type GeminiAppGranularity = 'all_in_one' | 'stepped';

export interface AppSettings {
  aiMode?: AiExecutionMode;
  customClientId: string;
  folderName: string;
  modelConfigVersion?: number;
  primaryModel?: string;
  fallbackModel1?: string;
  fallbackModel2?: string;
  fallbackModel3?: string;
  unavailableModels?: UnavailableModelInfo[];
}

export interface GoogleAccountState {
  isConnected: boolean;
  authMode: 'built-in' | 'custom-gis' | null;
  displayName?: string;
  email?: string;
}

// 3. ผลลัพธ์ตัวเช็ก Hook
export interface HookCheckDimension {
  key: 'curiosity' | 'promiseClarity' | 'speedToPoint' | 'patternInterrupt' | 'channelFit';
  label: string;
  score: number;
  reason: string;
}

export interface HookRewriteSuggestion {
  technique: string;
  hookText: string;
  whatChanged: string;
  whyBetter: string;
}

export interface HookCheckResult {
  overallScore: number;
  verdict: string;
  dimensions: HookCheckDimension[];
  rewrites: HookRewriteSuggestion[];
}

// 6. คลังหัวข้อ (Topic Bank)
export type TopicStatus = 'todo' | 'in_progress' | 'done';

export interface TopicIdeaSuggestion {
  title: string;
  reasonItWorks: string;
  hookAngle: string;
}

export interface SavedTopicItem {
  id: string;
  title: string;
  platform: PlatformId;
  channelName?: string;
  reasonItWorks: string;
  hookAngle?: string;
  status: TopicStatus;
  createdAt: string;
}

// 8. คลัง Hook ที่เวิร์ก (Winning Hook Library)
export interface WinningHookItem {
  id: string;
  hookText: string;
  technique: string;
  platform: PlatformId;
  topic: string;
  metricsNote: string;
  source: 'liked' | 'manual';
  createdAt: string;
}
