import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckSquare,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Film,
  ImagePlus,
  Info,
  Loader2,
  MapPin,
  Paperclip,
  Plus,
  RefreshCw,
  RotateCcw,
  Square,
  Trash2,
  UserCheck,
  Volume2,
} from 'lucide-react';
import type {
  AspectRatio,
  VideoBible,
  VideoBibleCharacter,
  VideoBibleLocation,
  VideoGenerationQuotaState,
  VideoPromptPack,
  VideoSegmentPrompt,
  VideoSegmentStatus,
} from '../types';
import {
  DEFAULT_LIVE_ACTION_LOOK_STYLE,
  formatAllVideoPromptsCopyText,
  formatSingleVideoSegmentCopyText,
} from '../utils/videoPromptUtils';
import {
  VideoSegmentFrameExtractor,
  type ExtractedFrameData,
} from './VideoSegmentFrameExtractor';

interface VideoPromptsPanelProps {
  clipLabel: string;
  aspectRatio: AspectRatio;
  sharedCenterCrop?: boolean;
  bible?: VideoBible;
  pack?: VideoPromptPack;
  isGeneratingBible: boolean;
  isGeneratingVideoPrompts: boolean;
  regeneratingSegmentNumber: number | null;
  liveStatus?: string | null;
  errorMsg: string | null;
  onRetryFailed?: () => void;
  onGenerateBible: () => void;
  onUpdateBible: (nextBible: VideoBible) => void;
  onApplyBibleToAllPrompts: (nextBible: VideoBible) => void;
  onGenerateVideoPrompts: (bibleOverride?: VideoBible) => void;
  onRegenerateSegment: (segment: VideoSegmentPrompt) => void;
  onUpdateSegment?: (segment: VideoSegmentPrompt) => void;
}

const VIDEO_ROUND_STORAGE_KEY = 'hookmaster_video_round_v1';
const ROUND_DURATION_MS = 5 * 60 * 60 * 1000;

const WORKFLOW_STEPS = [
  '1. เจนรูปต้นแบบตัวละคร 3 มุม',
  '2. เจนช่วงที่ 1 (แนบรูปต้นแบบตัวละคร)',
  '3. ดึงเฟรมสุดท้ายของช่วงที่ 1',
  '4. เจนช่วงที่ 2 (แนบเฟรมสุดท้ายช่วง 1 + รูปตัวละคร)',
  '5. ทำซ้ำทีละ 10 วินาทีจนครบทุกช่วง',
  '6. ตัดต่อรวม + ใส่เสียงบรรยาย / SFX / ซับไตเติล',
];

const SEGMENT_STATUS_OPTIONS: Array<{
  value: VideoSegmentStatus;
  label: string;
  activeClass: string;
}> = [
  {
    value: 'pending',
    label: 'ยังไม่ทำ',
    activeClass: 'bg-slate-700 text-slate-100 border-slate-500',
  },
  {
    value: 'generating',
    label: 'กำลังเจนใน Gemini',
    activeClass: 'bg-sky-500/20 text-sky-200 border-sky-400/60',
  },
  {
    value: 'done',
    label: 'เสร็จ',
    activeClass: 'bg-emerald-500/20 text-emerald-200 border-emerald-400/60',
  },
  {
    value: 'needs_redo',
    label: 'ต้องเจนใหม่',
    activeClass: 'bg-red-500/20 text-red-200 border-red-400/60',
  },
];

function loadQuotaState(): VideoGenerationQuotaState {
  try {
    const raw = localStorage.getItem(VIDEO_ROUND_STORAGE_KEY);
    if (!raw) return { clipsUsedInRound: 0, roundStartedAt: null };
    const parsed = JSON.parse(raw) as VideoGenerationQuotaState;
    return {
      clipsPerRound:
        typeof parsed.clipsPerRound === 'number' && parsed.clipsPerRound > 0
          ? parsed.clipsPerRound
          : undefined,
      roundStartedAt:
        typeof parsed.roundStartedAt === 'string' ? parsed.roundStartedAt : null,
      clipsUsedInRound:
        typeof parsed.clipsUsedInRound === 'number' && parsed.clipsUsedInRound >= 0
          ? parsed.clipsUsedInRound
          : 0,
    };
  } catch {
    return { clipsUsedInRound: 0, roundStartedAt: null };
  }
}

function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

interface LocalRefImage {
  url: string;
  name: string;
}

interface LocalVideoFile {
  url: string;
  name: string;
}

export function VideoPromptsPanel({
  clipLabel,
  aspectRatio,
  sharedCenterCrop = false,
  bible,
  pack,
  isGeneratingBible,
  isGeneratingVideoPrompts,
  regeneratingSegmentNumber,
  liveStatus,
  errorMsg,
  onRetryFailed,
  onGenerateBible,
  onUpdateBible,
  onApplyBibleToAllPrompts,
  onGenerateVideoPrompts,
  onRegenerateSegment,
  onUpdateSegment,
}: VideoPromptsPanelProps) {
  const [draftBible, setDraftBible] = useState<VideoBible | undefined>(bible);
  const [bibleDirty, setBibleDirty] = useState(false);
  const [appliedNotice, setAppliedNotice] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [clipboardFallbackSeg, setClipboardFallbackSeg] = useState<number | null>(null);
  const [waitingVideoSeg, setWaitingVideoSeg] = useState<number | null>(null);
  const [workflowDone, setWorkflowDone] = useState<Record<number, boolean>>({});
  const fallbackTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // สถานะรอบการเจน 5 ชม. (เก็บใน localStorage ปลอดภัยด้วย try/catch)
  const [quotaState, setQuotaState] = useState<VideoGenerationQuotaState>(loadQuotaState);
  const [quotaStorageError, setQuotaStorageError] = useState<string | null>(null);
  const [nowMs, setNowMs] = useState(() => Date.now());

  // ไฟล์สื่อชั่วคราวในหน่วยความจำเบราว์เซอร์เท่านั้น (ห้ามเก็บลง localStorage)
  const [charRefImages, setCharRefImages] = useState<Record<string, LocalRefImage>>({});
  const [segmentVideos, setSegmentVideos] = useState<Record<number, LocalVideoFile>>({});
  const [segmentExtractedFrames, setSegmentExtractedFrames] = useState<
    Record<number, ExtractedFrameData>
  >({});
  const [handoffFrames, setHandoffFrames] = useState<Record<number, ExtractedFrameData>>({});
  const [copyHandoffMsg, setCopyHandoffMsg] = useState<Record<number, string>>({});

  const createdObjectUrlsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    setDraftBible(bible);
    setBibleDirty(false);
  }, [bible?.updatedAt, bible]);

  useEffect(() => {
    if (!quotaState.roundStartedAt) return;
    const timer = window.setInterval(() => setNowMs(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [quotaState.roundStartedAt]);

  useEffect(() => {
    const urlsRef = createdObjectUrlsRef.current;
    return () => {
      urlsRef.forEach((url) => URL.revokeObjectURL(url));
      urlsRef.clear();
    };
  }, []);

  const persistQuotaState = (next: VideoGenerationQuotaState) => {
    setQuotaState(next);
    try {
      localStorage.setItem(VIDEO_ROUND_STORAGE_KEY, JSON.stringify(next));
      if (quotaStorageError) setQuotaStorageError(null);
    } catch {
      setQuotaStorageError(
        'ไม่สามารถบันทึกตัวนับรอบ 5 ชั่วโมงลงเบราว์เซอร์ได้ แต่ยังใช้งานนับรอบต่อในหน้านี้ได้'
      );
    }
  };

  const handleCopy = async (id: string, text: string) => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.writeText !== 'function'
    ) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 2000);
      return true;
    } catch {
      return false;
    }
  };

  const handleDownloadAllTxt = () => {
    if (!pack) return;
    const text = formatAllVideoPromptsCopyText(draftBible, pack, clipLabel);
    const blob = new Blob(['\ufeff', text], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeLabel = clipLabel.replace(/[\\/:*?"<>|]/g, '_').slice(0, 50);
    const a = document.createElement('a');
    a.href = url;
    a.download = `video-prompts-${safeLabel}.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCharRefImageUpload = (
    charCode: string,
    angleKey: 'front' | 'threeQuarter' | 'sideProfile',
    file: File | undefined
  ) => {
    if (!file) return;
    const key = `${charCode}:${angleKey}`;
    const objectUrl = URL.createObjectURL(file);
    createdObjectUrlsRef.current.add(objectUrl);

    setCharRefImages((prev) => {
      const old = prev[key];
      if (old?.url) {
        URL.revokeObjectURL(old.url);
        createdObjectUrlsRef.current.delete(old.url);
      }
      return {
        ...prev,
        [key]: { url: objectUrl, name: file.name },
      };
    });
  };

  const handleRemoveCharRefImage = (
    charCode: string,
    angleKey: 'front' | 'threeQuarter' | 'sideProfile'
  ) => {
    const key = `${charCode}:${angleKey}`;
    setCharRefImages((prev) => {
      const old = prev[key];
      if (old?.url) {
        URL.revokeObjectURL(old.url);
        createdObjectUrlsRef.current.delete(old.url);
      }
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSegmentVideoSelect = (segmentNumber: number, file: File) => {
    const objectUrl = URL.createObjectURL(file);
    createdObjectUrlsRef.current.add(objectUrl);

    setSegmentVideos((prev) => {
      const old = prev[segmentNumber];
      if (old?.url) {
        URL.revokeObjectURL(old.url);
        createdObjectUrlsRef.current.delete(old.url);
      }
      return {
        ...prev,
        [segmentNumber]: { url: objectUrl, name: file.name },
      };
    });
    if (waitingVideoSeg === segmentNumber) {
      setWaitingVideoSeg(null);
    }
  };

  const handleClearSegmentVideo = (segmentNumber: number) => {
    setSegmentVideos((prev) => {
      const old = prev[segmentNumber];
      if (old?.url) {
        URL.revokeObjectURL(old.url);
        createdObjectUrlsRef.current.delete(old.url);
      }
      const next = { ...prev };
      delete next[segmentNumber];
      return next;
    });
  };

  const handleCopyHandoffFrame = async (sourceSegNum: number, dataUrl: string) => {
    if (
      typeof ClipboardItem === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.write !== 'function'
    ) {
      setCopyHandoffMsg((prev) => ({
        ...prev,
        [sourceSegNum]: 'เบราว์เซอร์ไม่รองรับคัดลอกรูป กรุณากด “ดาวน์โหลด PNG” แทน',
      }));
      return;
    }
    try {
      const res = await fetch(dataUrl);
      const blob = await res.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopyHandoffMsg((prev) => ({
        ...prev,
        [sourceSegNum]: 'คัดลอกรูปแล้ว — กด Ctrl+V วางใน Gemini ได้เลย',
      }));
      setTimeout(() => {
        setCopyHandoffMsg((prev) => {
          const next = { ...prev };
          delete next[sourceSegNum];
          return next;
        });
      }, 2500);
    } catch {
      setCopyHandoffMsg((prev) => ({
        ...prev,
        [sourceSegNum]: 'คัดลอกรูปไม่สำเร็จ กรุณากด “ดาวน์โหลด PNG” แล้วแนบไฟล์ใน Gemini',
      }));
    }
  };

  const handleCopyAndOpenGemini = async (seg: VideoSegmentPrompt) => {
    // 1. คัดลอกพรอมต์ (ถ้าเบราว์เซอร์บล็อก ให้เปิดกล่อง textarea ที่เลือกข้อความทั้งหมดไว้ให้กดคัดลอกเอง)
    const ok = await handleCopy(`open-gemini-${seg.segmentNumber}`, seg.fullPrompt);
    if (!ok) {
      setClipboardFallbackSeg(seg.segmentNumber);
      setTimeout(() => {
        fallbackTextareaRef.current?.focus();
        fallbackTextareaRef.current?.select();
      }, 0);
    } else if (clipboardFallbackSeg === seg.segmentNumber) {
      setClipboardFallbackSeg(null);
    }
    setWaitingVideoSeg(seg.segmentNumber);

    // 2. นับจำนวนคลิปในรอบ 5 ชั่วโมง (เริ่มรอบให้อัตโนมัติถ้ายังไม่เริ่ม)
    const nextStartedAt = quotaState.roundStartedAt || new Date().toISOString();
    persistQuotaState({
      ...quotaState,
      roundStartedAt: nextStartedAt,
      clipsUsedInRound: (quotaState.clipsUsedInRound ?? 0) + 1,
    });

    // 3. เพิ่มครั้งที่เจนและอัปเดตสถานะเป็นกำลังเจน (ถ้าเดิมเป็น pending)
    if (onUpdateSegment) {
      onUpdateSegment({
        ...seg,
        status: !seg.status || seg.status === 'pending' ? 'generating' : seg.status,
        attemptCount: (seg.attemptCount ?? 0) + 1,
      });
    }
  };

  const updateDraftCharacter = (
    idx: number,
    field: keyof Pick<VideoBibleCharacter, 'nameTh' | 'fixedDescription' | 'uploadUsageTipTh'>,
    value: string
  ) => {
    if (!draftBible) return;
    const nextChars = draftBible.characters.map((c, i) =>
      i === idx ? { ...c, [field]: value } : c
    );
    const updated = { ...draftBible, characters: nextChars };
    setDraftBible(updated);
    setBibleDirty(true);
    onUpdateBible(updated);
  };

  const updateDraftLocation = (
    idx: number,
    field: keyof Pick<VideoBibleLocation, 'nameTh' | 'fixedDescription'>,
    value: string
  ) => {
    if (!draftBible) return;
    const nextLocs = draftBible.locations.map((l, i) =>
      i === idx ? { ...l, [field]: value } : l
    );
    const updated = { ...draftBible, locations: nextLocs };
    setDraftBible(updated);
    setBibleDirty(true);
    onUpdateBible(updated);
  };

  const handleAddLocation = () => {
    if (!draftBible) return;
    const nextIndex = draftBible.locations.length + 1;
    const updated: VideoBible = {
      ...draftBible,
      locations: [
        ...draftBible.locations,
        {
          code: `LOC_${nextIndex}`,
          nameTh: `ฉากเพิ่มเติม ${nextIndex}`,
          fixedDescription:
            'Dimly lit interior room in Thailand at night, wooden furniture, eerie quiet atmosphere, light rain outside window.',
        },
      ],
    };
    setDraftBible(updated);
    setBibleDirty(true);
    onUpdateBible(updated);
  };

  const updateDraftLookStyle = (value: string) => {
    if (!draftBible) return;
    const updated = { ...draftBible, lookStyle: value };
    setDraftBible(updated);
    setBibleDirty(true);
    onUpdateBible(updated);
  };

  const handleApplyAllSegments = () => {
    if (!draftBible) return;
    onApplyBibleToAllPrompts(draftBible);
    setBibleDirty(false);
    setAppliedNotice(true);
    setTimeout(() => setAppliedNotice(false), 2500);
  };

  const effectiveRatioText =
    sharedCenterCrop && aspectRatio === '9:16'
      ? '16:9 (จัดจุดสำคัญตรงกลางเพื่อครอปเป็น 9:16)'
      : aspectRatio;

  const segments = pack?.segments ?? [];
  const doneCount = segments.filter((s) => s.status === 'done').length;
  const totalCount = segments.length;
  const progressPercent = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;

  const roundStartedMs = quotaState.roundStartedAt
    ? new Date(quotaState.roundStartedAt).getTime()
    : null;
  const roundRemainingMs =
    roundStartedMs && !Number.isNaN(roundStartedMs)
      ? Math.max(0, roundStartedMs + ROUND_DURATION_MS - nowMs)
      : null;
  const clipsUsed = quotaState.clipsUsedInRound ?? 0;
  const clipsLimit = quotaState.clipsPerRound;
  const isQuotaReached = Boolean(clipsLimit && clipsLimit > 0 && clipsUsed >= clipsLimit);

  const hasLocalMediaLoaded =
    Object.keys(segmentVideos).length > 0 || Object.keys(charRefImages).length > 0;

  return (
    <div className="space-y-6">
      {/* ส่วนหัว */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
        <div>
          <h2
            className="text-lg font-semibold text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            พรอมต์วิดีโอ AI แนวคนจริง (ช่วงละ 10 วินาที) · {clipLabel}
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            สัดส่วน {effectiveRatioText} · ล็อกหน้าตา เสื้อผ้า ฉาก และโทนภาพให้คงที่ตลอดเรื่อง
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isGeneratingBible || isGeneratingVideoPrompts}
            onClick={onGenerateBible}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 disabled:opacity-50 cursor-pointer whitespace-nowrap"
          >
            {isGeneratingBible ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin text-amber-400" />
                <span>กำลังสร้างสมุดตัวละคร & ฉาก...</span>
              </>
            ) : (
              <>
                <UserCheck className="w-3.5 h-3.5 text-amber-400" />
                <span>{draftBible ? 'สร้างสมุดตัวละครใหม่' : '1. สร้างสมุดตัวละคร & ฉากก่อน'}</span>
              </>
            )}
          </button>

          {draftBible && (
            <button
              type="button"
              disabled={isGeneratingVideoPrompts || isGeneratingBible}
              onClick={() => onGenerateVideoPrompts(draftBible)}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap"
            >
              {isGeneratingVideoPrompts ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  <span>กำลังแบ่งช่วง 10 วิ...</span>
                </>
              ) : (
                <>
                  <Film className="w-3.5 h-3.5" />
                  <span>
                    {pack ? '2. สร้างชุดพรอมต์ 10 วิใหม่' : '2. สร้างชุดพรอมต์วิดีโอ 10 วิ'}
                  </span>
                </>
              )}
            </button>
          )}
        </div>
      </div>

      {(isGeneratingBible || isGeneratingVideoPrompts || regeneratingSegmentNumber !== null) &&
        liveStatus && (
          <div className="flex items-center gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs sm:text-sm text-amber-200">
            <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
            <span>{liveStatus}</span>
          </div>
        )}

      {errorMsg && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-200"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{errorMsg}</span>
          </div>
          {onRetryFailed && (
            <button
              type="button"
              onClick={onRetryFailed}
              disabled={isGeneratingBible || isGeneratingVideoPrompts || regeneratingSegmentNumber !== null}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ลองใหม่เฉพาะส่วนที่ล้มเหลว</span>
            </button>
          )}
        </div>
      )}

      {/* เช็กลิสต์ลำดับการทำงาน 6 ขั้นตอน */}
      <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-xs font-semibold text-amber-300 uppercase tracking-wide">
            ลำดับการทำงานแนะนำ (เพื่อไม่ให้หน้าตัวละครเพี้ยน)
          </h3>
          <span className="text-[11px] font-mono tabular-nums text-slate-400">
            ทำแล้ว {Object.values(workflowDone).filter(Boolean).length}/{WORKFLOW_STEPS.length} ขั้น
          </span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
          {WORKFLOW_STEPS.map((step, idx) => {
            const checked = Boolean(workflowDone[idx]);
            return (
              <button
                key={step}
                type="button"
                onClick={() =>
                  setWorkflowDone((prev) => ({ ...prev, [idx]: !prev[idx] }))
                }
                className={`text-left p-2.5 rounded-lg border text-xs transition-colors flex items-start gap-2 cursor-pointer ${
                  checked
                    ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-200'
                    : 'bg-[#131722] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                {checked ? (
                  <CheckSquare className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                )}
                <span className="leading-relaxed">{step}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ตัวนับรอบการเจน 5 ชั่วโมง + กำหนดจำนวนคลิปต่อรอบเอง */}
      <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-400 shrink-0" />
            <div>
              <h3 className="text-xs font-semibold text-slate-100">
                ตัวจับเวลารอบเจนใน Gemini (รอบละ 5 ชั่วโมง) & นับจำนวนคลิปที่เจนไป
              </h3>
              <p className="text-[11px] text-slate-400">
                ตรวจสอบโควตาจริงของบัญชีคุณได้ใน Gemini → Settings → Usage Limits แล้วกรอกค่าไว้เพื่อช่วยเตือน
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                persistQuotaState({
                  ...quotaState,
                  roundStartedAt: new Date().toISOString(),
                  clipsUsedInRound: quotaState.roundStartedAt ? clipsUsed : 0,
                })
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <Clock className="w-3.5 h-3.5" />
              <span>{quotaState.roundStartedAt ? 'เริ่มรอบ 5 ชม. ใหม่' : 'เริ่มรอบเจน'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                persistQuotaState({
                  ...quotaState,
                  roundStartedAt: null,
                  clipsUsedInRound: 0,
                })
              }
              className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#131722] border border-slate-700 text-slate-300 hover:bg-slate-800 rounded-lg cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>รีเซ็ตรอบ</span>
            </button>
          </div>
        </div>

        <div className="grid sm:grid-cols-3 gap-3 text-xs">
          <div className="bg-[#131722] border border-slate-800 rounded-lg p-3 flex flex-col justify-between gap-1.5">
            <label
              htmlFor="quota-clips-per-round"
              className="text-[11px] font-medium text-slate-400"
            >
              ต่อรอบเจนได้ประมาณกี่คลิป (กรอกเอง)
            </label>
            <input
              id="quota-clips-per-round"
              type="number"
              min={1}
              max={500}
              value={clipsLimit ?? ''}
              placeholder="เช่น 10 หรือดูใน Usage Limits"
              onChange={(e) => {
                const raw = e.target.value.trim();
                const num = raw === '' ? undefined : Math.max(1, Math.floor(Number(raw)));
                persistQuotaState({
                  ...quotaState,
                  clipsPerRound: num && Number.isFinite(num) ? num : undefined,
                });
              }}
              className="w-full bg-[#0B0E14] border border-slate-700 rounded-md px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="bg-[#131722] border border-slate-800 rounded-lg p-3 flex flex-col justify-between gap-1.5">
            <span className="text-[11px] font-medium text-slate-400">
              เวลาที่เหลือในรอบ 5 ชั่วโมง
            </span>
            <div className="font-mono tabular-nums text-base font-bold text-slate-100">
              {roundRemainingMs === null
                ? 'ยังไม่เริ่มรอบ'
                : roundRemainingMs === 0
                  ? 'ครบ 5 ชม. แล้ว (รีเซ็ตได้)'
                  : formatCountdown(roundRemainingMs)}
            </div>
          </div>

          <div className="bg-[#131722] border border-slate-800 rounded-lg p-3 flex flex-col justify-between gap-1.5">
            <span className="text-[11px] font-medium text-slate-400">
              จำนวนคลิปที่ส่งเจนในรอบนี้
            </span>
            <div className="flex items-center justify-between gap-2">
              <span
                className={`font-mono tabular-nums text-base font-bold ${
                  isQuotaReached ? 'text-amber-300' : 'text-slate-100'
                }`}
              >
                {clipsUsed}
                {clipsLimit ? ` / ${clipsLimit} คลิป` : ' คลิป'}
              </span>
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() =>
                    persistQuotaState({
                      ...quotaState,
                      clipsUsedInRound: Math.max(0, clipsUsed - 1),
                    })
                  }
                  aria-label="ลดจำนวนคลิปในรอบนี้"
                  className="px-2 py-0.5 text-xs font-mono bg-[#0B0E14] border border-slate-700 text-slate-300 rounded hover:bg-slate-800 cursor-pointer"
                >
                  -1
                </button>
                <button
                  type="button"
                  onClick={() =>
                    persistQuotaState({
                      ...quotaState,
                      roundStartedAt: quotaState.roundStartedAt || new Date().toISOString(),
                      clipsUsedInRound: clipsUsed + 1,
                    })
                  }
                  aria-label="เพิ่มจำนวนคลิปในรอบนี้"
                  className="px-2 py-0.5 text-xs font-mono bg-[#0B0E14] border border-slate-700 text-slate-200 rounded hover:bg-slate-800 cursor-pointer"
                >
                  +1
                </button>
              </div>
            </div>
          </div>
        </div>

        {isQuotaReached && (
          <div
            role="alert"
            className="flex items-start gap-2 p-3 rounded-lg bg-amber-500/15 border border-amber-400/50 text-xs text-amber-100"
          >
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <span>
              เจนครบจำนวนที่ตั้งไว้สำหรับรอบนี้แล้ว ({clipsUsed}/{clipsLimit} คลิป) กรุณาเช็กโควตาจริงใน{' '}
              <span className="font-semibold text-amber-200">Gemini → Settings → Usage Limits</span>{' '}
              และพักรอรอบ 5 ชั่วโมงรีเซ็ตก่อนเจนต่อ
            </span>
          </div>
        )}

        {quotaStorageError && (
          <p className="text-[11px] text-amber-300">{quotaStorageError}</p>
        )}
      </div>

      {/* กรณียังไม่มีสมุดตัวละคร */}
      {!draftBible ? (
        <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-6 sm:p-8 text-center space-y-3">
          <p className="text-sm text-slate-200 font-medium">
            ขั้นตอนแรก: สร้าง “สมุดตัวละคร & สมุดฉากและสไตล์ภาพ” ก่อนเสมอ
          </p>
          <p className="text-xs text-slate-400 max-w-xl mx-auto leading-relaxed">
            AI จะกำหนดหน้าตา เสื้อผ้า ฉาก และสไตล์ภาพคนจริงแบบตายตัว พร้อมพรอมต์รูปต้นแบบ 3 มุมต่อตัวละคร
            เพื่อให้คุณตรวจสอบ/แก้ไขก่อนนำไปสร้างชุดพรอมต์วิดีโอช่วงละ 10 วินาที
          </p>
          <div className="pt-2">
            <button
              type="button"
              disabled={isGeneratingBible}
              onClick={onGenerateBible}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0E14] rounded-lg cursor-pointer"
            >
              {isGeneratingBible ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>กำลังสร้างสมุดตัวละคร & ฉาก...</span>
                </>
              ) : (
                <>
                  <UserCheck className="w-4 h-4" />
                  <span>สร้างสมุดตัวละคร & ฉากจากสตอรี่บอร์ด</span>
                </>
              )}
            </button>
          </div>
        </div>
      ) : (
        <div className="space-y-6">
          {/* ส่วนที่ 1: สมุดสไตล์ภาพหลัก (Look Bible) + ปุ่มอัปเดตพรอมต์ทุกช่วง */}
          <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  สมุดสไตล์ภาพหลัก (Look Bible — ต่อท้าย/นำหน้าทุกพรอมต์แบบคำต่อคำ)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  ค่าเริ่มต้นเหมาะกับแนวคนจริงสมจริง (Photorealistic 35mm) แก้ไขได้ตามต้องการ
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateDraftLookStyle(DEFAULT_LIVE_ACTION_LOOK_STYLE)}
                  className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4 cursor-pointer"
                >
                  ใช้ค่าเริ่มต้นคนจริงสมจริง
                </button>
                {pack && pack.segments.length > 0 && (
                  <button
                    type="button"
                    onClick={handleApplyAllSegments}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                      bibleDirty
                        ? 'bg-amber-400 text-[#0B0E14] border-amber-400 hover:bg-amber-300'
                        : 'bg-[#131722] text-amber-300 border-amber-400/40 hover:bg-amber-400/10'
                    }`}
                  >
                    {appliedNotice ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                        <span>อัปเดตพรอมต์ทุกช่วงแล้ว</span>
                      </>
                    ) : (
                      <>
                        <RefreshCw className="w-3.5 h-3.5" />
                        <span>อัปเดตพรอมต์ทุกช่วง</span>
                      </>
                    )}
                  </button>
                )}
              </div>
            </div>

            <textarea
              rows={2}
              value={draftBible.lookStyle}
              onChange={(e) => updateDraftLookStyle(e.target.value)}
              className="w-full bg-[#131722] border border-slate-700 rounded-lg px-3.5 py-2.5 text-xs font-mono text-slate-100 focus:outline-none focus:border-amber-400 resize-none"
            />
          </div>

          {/* ส่วนที่ 2: สมุดตัวละคร (Character Bible) ไม่เกิน 3 ตัว + แนบรูปอ้างอิงในหน่วยความจำ */}
          <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-100">
                  สมุดตัวละคร (Character Bible — {draftBible.characters.length} ตัวละครหลัก)
                </h3>
                <p className="text-xs text-slate-400 mt-0.5">
                  บล็อกภาษาอังกฤษด้านล่างจะถูกคัดลอกคำต่อคำลงในทุกช่วงที่ตัวละครปรากฏ (แก้แล้วกด “อัปเดตพรอมต์ทุกช่วง”)
                </p>
              </div>
            </div>

            {draftBible.characters.length === 0 ? (
              <p className="text-xs text-slate-400">เรื่องนี้ไม่มีตัวละครหลักที่เป็นบุคคล</p>
            ) : (
              <div className="space-y-4">
                {draftBible.characters.map((char, idx) => (
                  <div
                    key={`${char.code}-${idx}`}
                    className="bg-[#131722] border border-slate-800 rounded-xl p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[200px]">
                        <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-amber-400/15 text-amber-300 border border-amber-400/30">
                          {char.code}
                        </span>
                        <input
                          type="text"
                          value={char.nameTh}
                          onChange={(e) => updateDraftCharacter(idx, 'nameTh', e.target.value)}
                          aria-label={`ชื่อตัวละคร ${char.code}`}
                          className="bg-[#0B0E14] border border-slate-700 rounded-md px-2.5 py-1 text-sm font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
                        />
                      </div>
                      <span className="text-xs text-sky-300">{char.uploadUsageTipTh}</span>
                    </div>

                    <div>
                      <label className="block text-[11px] font-medium text-slate-400 mb-1">
                        คำบรรยายตัวละครแบบตายตัว (Locked English Block — แก้ไขได้)
                      </label>
                      <textarea
                        rows={3}
                        value={char.fixedDescription}
                        onChange={(e) =>
                          updateDraftCharacter(idx, 'fixedDescription', e.target.value)
                        }
                        className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-xs font-mono text-slate-200 leading-relaxed focus:outline-none focus:border-amber-400 resize-y"
                      />
                    </div>

                    {/* พรอมต์รูปต้นแบบตัวละคร 3 มุม + เก็บภาพอ้างอิงชั่วคราวในเบราว์เซอร์ */}
                    <div className="pt-2 border-t border-slate-800/80 space-y-2">
                      <span className="block text-[11px] font-semibold text-slate-300">
                        พรอมต์รูปต้นแบบตัวละคร 3 มุม (นำไปเจนภาพใน Gemini แล้วแนบกลับมาเก็บดูตัวอย่างชั่วคราวได้ที่นี่)
                      </span>
                      <div className="grid md:grid-cols-3 gap-2.5">
                        {(
                          [
                            { key: 'front', label: 'มุมด้านหน้า (Front)' },
                            { key: 'threeQuarter', label: 'มุมเฉียง 3/4' },
                            { key: 'sideProfile', label: 'มุมด้านข้าง (Side)' },
                          ] as const
                        ).map((angle) => {
                          const promptVal = char.referencePortraitPrompts?.[angle.key] || '';
                          const copyKey = `portrait-${char.code}-${angle.key}`;
                          const refKey = `${char.code}:${angle.key}`;
                          const localImg = charRefImages[refKey];

                          return (
                            <div
                              key={angle.key}
                              className="bg-[#0B0E14] border border-slate-800 rounded-lg p-2.5 space-y-2 flex flex-col justify-between"
                            >
                              <div className="space-y-1.5">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="text-[11px] font-semibold text-amber-300">
                                    {angle.label}
                                  </span>
                                  <button
                                    type="button"
                                    onClick={() => handleCopy(copyKey, promptVal)}
                                    className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-amber-300 cursor-pointer"
                                  >
                                    {copiedId === copyKey ? (
                                      <>
                                        <Check className="w-3 h-3 text-emerald-400" />
                                        <span>คัดลอกแล้ว</span>
                                      </>
                                    ) : (
                                      <>
                                        <Copy className="w-3 h-3" />
                                        <span>คัดลอก</span>
                                      </>
                                    )}
                                  </button>
                                </div>
                                <p className="font-mono text-[11px] text-slate-300 leading-relaxed">
                                  {promptVal}
                                </p>
                              </div>

                              {/* ภาพต้นแบบที่ผู้ใช้วางเก็บชั่วคราว */}
                              <div className="pt-2 border-t border-slate-800/70 space-y-1.5">
                                {localImg ? (
                                  <div className="space-y-1.5">
                                    <img
                                      src={localImg.url}
                                      alt={`${char.code} ${angle.label}`}
                                      className="w-full h-28 object-cover rounded border border-slate-700 bg-black"
                                    />
                                    <div className="flex items-center justify-between gap-2 text-[11px]">
                                      <a
                                        href={localImg.url}
                                        download={`${char.code}-${angle.key}-${localImg.name}`}
                                        className="inline-flex items-center gap-1 text-emerald-300 hover:text-emerald-200 whitespace-nowrap"
                                      >
                                        <Download className="w-3 h-3" />
                                        <span>ดาวน์โหลดรูป</span>
                                      </a>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          handleRemoveCharRefImage(char.code, angle.key)
                                        }
                                        className="inline-flex items-center gap-1 text-slate-400 hover:text-red-300 cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                        <span>ลบรูป</span>
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <label className="inline-flex items-center gap-1.5 text-[11px] text-sky-300 hover:text-sky-200 cursor-pointer">
                                    <ImagePlus className="w-3.5 h-3.5" />
                                    <span>แนบรูปต้นแบบที่เจนแล้ว (เก็บในหน่วยความจำ)</span>
                                    <input
                                      type="file"
                                      accept="image/*"
                                      className="hidden"
                                      onChange={(e) => {
                                        handleCharRefImageUpload(
                                          char.code,
                                          angle.key,
                                          e.target.files?.[0]
                                        );
                                        e.target.value = '';
                                      }}
                                    />
                                  </label>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* ส่วนที่ 3: สมุดฉาก (Location Bible) */}
          <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <MapPin className="w-4 h-4 text-amber-400" />
                <h3 className="text-sm font-semibold text-slate-100">
                  สมุดฉาก (Location Bible — {draftBible.locations.length} ฉากหลัก)
                </h3>
              </div>
              <button
                type="button"
                onClick={handleAddLocation}
                className="inline-flex items-center gap-1 text-xs text-amber-300 hover:text-amber-200 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>เพิ่มฉาก</span>
              </button>
            </div>

            <div className="grid md:grid-cols-2 gap-3">
              {draftBible.locations.map((loc, idx) => (
                <div
                  key={`${loc.code}-${idx}`}
                  className="bg-[#131722] border border-slate-800 rounded-lg p-3.5 space-y-2"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-bold px-2 py-0.5 rounded bg-sky-500/15 text-sky-300 border border-sky-500/30">
                      {loc.code}
                    </span>
                    <input
                      type="text"
                      value={loc.nameTh}
                      onChange={(e) => updateDraftLocation(idx, 'nameTh', e.target.value)}
                      aria-label={`ชื่อฉาก ${loc.code}`}
                      className="flex-1 bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1 text-xs font-semibold text-slate-100 focus:outline-none focus:border-amber-400"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={loc.fixedDescription}
                    onChange={(e) =>
                      updateDraftLocation(idx, 'fixedDescription', e.target.value)
                    }
                    className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-1.5 text-xs font-mono text-slate-300 leading-relaxed focus:outline-none focus:border-amber-400 resize-y"
                  />
                </div>
              ))}
            </div>

            {pack && pack.segments.length > 0 && (
              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={handleApplyAllSegments}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap"
                >
                  {appliedNotice ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>อัปเดตสมุดตัวละคร/ฉากเข้าทุกช่วงแล้ว</span>
                    </>
                  ) : (
                    <>
                      <RefreshCw className="w-3.5 h-3.5" />
                      <span>อัปเดตพรอมต์ทุกช่วง</span>
                    </>
                  )}
                </button>
              </div>
            )}
          </div>

          {/* ส่วนที่ 4: รายการการ์ดพรอมต์วิดีโอช่วงละ 10 วินาที */}
          {!pack || pack.segments.length === 0 ? (
            <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-6 text-center space-y-3">
              <p className="text-sm text-slate-200 font-medium">
                ตรวจสอบสมุดตัวละครและฉากด้านบนเรียบร้อยแล้ว พร้อมสร้างชุดพรอมต์ช่วงละ 10 วินาที
              </p>
              <button
                type="button"
                disabled={isGeneratingVideoPrompts}
                onClick={() => onGenerateVideoPrompts(draftBible)}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0E14] rounded-lg cursor-pointer"
              >
                {isGeneratingVideoPrompts ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>กำลังแปลงสตอรี่บอร์ดเป็นพรอมต์ 10 วิ...</span>
                  </>
                ) : (
                  <>
                    <Film className="w-4 h-4" />
                    <span>สร้างชุดพรอมต์วิดีโอ 10 วินาที ({aspectRatio})</span>
                  </>
                )}
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {/* แถบสรุปความคืบหน้า + ปุ่มคัดลอกชุด / ดาวน์โหลด .txt */}
              <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-semibold text-slate-50">
                      ชุดพรอมต์วิดีโอ {pack.segments.length} ช่วง (ช่วงละ 10 วินาที · {effectiveRatioText})
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      โหมดเสียง:{' '}
                      {pack.narrationMode === 'voice_over'
                        ? 'เสียงบรรยาย (Voice-over — ตัวละครไม่ขยับปาก พร้อมบทบรรยายแยกสำหรับอัดเสียง)'
                        : pack.narrationMode === 'on_camera'
                          ? 'ตัวละครพูดออกกล้อง (จำกัด ≤ 25-30 คำ/10 วิ)'
                          : 'ผสมเสียงบรรยายและพูดออกกล้อง'}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopy(
                          'copy-all-video-segments',
                          formatAllVideoPromptsCopyText(draftBible, pack, clipLabel)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      {copiedId === 'copy-all-video-segments' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>คัดลอกทั้งหมดแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                          <span>คัดลอกพรอมต์ทุกช่วงเป็นชุด</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={handleDownloadAllTxt}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5 text-slate-400" />
                      <span>ดาวน์โหลดเป็น .txt</span>
                    </button>
                  </div>
                </div>

                {/* Progress Bar: เสร็จ X/Y ช่วง */}
                <div className="space-y-1.5 pt-2 border-t border-slate-800/80">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-slate-300 font-medium">
                      ความคืบหน้าการเจนวิดีโอทุกช่วง
                    </span>
                    <span className="font-mono tabular-nums font-semibold text-emerald-300">
                      เสร็จ {doneCount}/{totalCount} ช่วง ({progressPercent}%)
                    </span>
                  </div>
                  <div className="h-2 w-full bg-slate-800 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-emerald-500 transition-all duration-300"
                      style={{ width: `${progressPercent}%` }}
                    />
                  </div>
                </div>
              </div>

              {/* แจ้งเตือนเมื่อเปิดงานเก่าที่บันทึกไว้ (ไฟล์สื่อไม่ได้อยู่ใน localStorage) */}
              {!hasLocalMediaLoaded && (
                <div className="flex items-start gap-2.5 p-3 rounded-lg bg-slate-900/80 border border-slate-800 text-xs text-slate-300">
                  <Info className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                  <span>
                    หากเปิดงานเก่าที่บันทึกไว้ ไฟล์วิดีโอ MP4 และรูปอ้างอิงที่เคยลากวางจะไม่ถูกเก็บในเบราว์เซอร์ กรุณาวางไฟล์ใหม่หากต้องการดึงเฟรมหรือดูภาพอ้างอิง
                  </span>
                </div>
              )}

              {/* การ์ดแต่ละช่วง 10 วินาที */}
              <div className="space-y-5">
                {pack.segments.map((seg) => {
                  const isSegLoading = regeneratingSegmentNumber === seg.segmentNumber;
                  const segCopyId = `seg-${seg.segmentNumber}`;
                  const promptCopyId = `seg-prompt-${seg.segmentNumber}`;
                  const negCopyId = `seg-neg-${seg.segmentNumber}`;
                  const currentStatus: VideoSegmentStatus = seg.status ?? 'pending';
                  const attemptCount = seg.attemptCount ?? 0;

                  const prevHandoffFrame =
                    seg.segmentNumber > 1 ? handoffFrames[seg.segmentNumber - 1] : undefined;
                  const segVideo = segmentVideos[seg.segmentNumber];
                  const segExtracted = segmentExtractedFrames[seg.segmentNumber] ?? null;
                  const isThisExtractedUsedAsHandoff = Boolean(
                    segExtracted &&
                      handoffFrames[seg.segmentNumber]?.dataUrl === segExtracted.dataUrl
                  );

                  return (
                    <article
                      key={seg.segmentNumber}
                      className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4"
                    >
                      {/* หัวการ์ดช่วง */}
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-800/80">
                        <div className="flex flex-wrap items-center gap-2.5 text-xs">
                          <span className="font-mono tabular-nums text-sm font-bold text-amber-400">
                            ช่วงที่ {seg.segmentNumber} = {seg.timeRange}
                          </span>
                          <span className="font-mono tabular-nums text-slate-400">
                            ({seg.sceneDurationSeconds} วิ · {seg.shotCount} ช็อต)
                          </span>
                          <span className="font-mono text-sky-300">
                            {seg.locationCode}
                            {seg.characterCodes.length > 0
                              ? ` · ${seg.characterCodes.join(', ')}`
                              : ''}
                          </span>
                          <span className="text-slate-400">
                            · {seg.isVoiceOver ? 'เสียงบรรยาย (ไม่ขยับปาก)' : 'พูดออกกล้อง'}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleCopy(promptCopyId, seg.fullPrompt)}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#131722] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === promptCopyId ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-emerald-400" />
                                <span>คัดลอกพรอมต์แล้ว</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 text-slate-400" />
                                <span>คัดลอกพรอมต์ช่วงนี้</span>
                              </>
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              handleCopy(segCopyId, formatSingleVideoSegmentCopyText(seg))
                            }
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-[#131722] border border-slate-700 text-slate-300 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                          >
                            {copiedId === segCopyId ? (
                              <>
                                <Check className="w-3 h-3 text-emerald-400" />
                                <span>คัดลอกครบชุดแล้ว</span>
                              </>
                            ) : (
                              <span>คัดลอกรายละเอียด</span>
                            )}
                          </button>

                          <button
                            type="button"
                            disabled={isSegLoading || isGeneratingVideoPrompts}
                            onClick={() => onRegenerateSegment(seg)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-[#131722] border border-slate-700 text-amber-300 rounded-lg hover:border-amber-400/50 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                          >
                            <RefreshCw
                              className={`w-3 h-3 ${isSegLoading ? 'animate-spin' : ''}`}
                            />
                            <span>
                              {isSegLoading ? 'กำลังคิดใหม่...' : 'คิดพรอมต์ช่วงนี้ใหม่'}
                            </span>
                          </button>
                        </div>
                      </div>

                      {/* ปุ่มหลัก: คัดลอกพรอมต์ + เปิด Gemini (ใช้ <a> แท้ ห้าม window.open) */}
                      <div className="bg-[#131722] border border-amber-400/30 rounded-lg p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div className="space-y-1">
                          <div className="text-xs font-semibold text-amber-200">
                            ขั้นตอนเจนวิดีโอใน Gemini (ทำทีละช่วง 10 วินาที)
                          </div>
                          <p className="text-xs text-slate-300">
                            ใน Gemini: เลือกสร้างวิดีโอ → วางพรอมต์ → แนบรูปตามรายการด้านล่าง → กดส่ง
                          </p>
                        </div>

                        <a
                          href="https://gemini.google.com/app"
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={() => {
                            void handleCopyAndOpenGemini(seg);
                          }}
                          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          {copiedId === `open-gemini-${seg.segmentNumber}` ? (
                            <>
                              <Check className="w-4 h-4" />
                              <span>คัดลอกแล้ว · เปิด Gemini</span>
                            </>
                          ) : (
                            <>
                              <ExternalLink className="w-4 h-4" />
                              <span>คัดลอกพรอมต์ + เปิด Gemini</span>
                            </>
                          )}
                        </a>
                      </div>

                      {waitingVideoSeg === seg.segmentNumber && (
                        <div className="bg-sky-500/10 border border-sky-500/35 rounded-lg p-3 flex items-start gap-2.5 text-xs text-sky-100">
                          <Clock className="w-4 h-4 text-sky-300 shrink-0 mt-0.5 animate-pulse" />
                          <p className="leading-relaxed">
                            รอไฟล์วิดีโอจาก Gemini… ขั้นตอนนี้ผลลัพธ์เป็นไฟล์วิดีโอ MP4 เมื่อได้คลิปแล้วให้กดดาวน์โหลดจาก Gemini แล้วนำมาลากวางในช่องอัปโหลด MP4 ด้านล่างนี้ได้เลย
                          </p>
                        </div>
                      )}

                      {clipboardFallbackSeg === seg.segmentNumber && (
                        <div className="bg-amber-500/10 border border-amber-400/40 rounded-lg p-3 space-y-1.5 text-xs">
                          <div className="flex items-center justify-between text-amber-200 font-medium">
                            <span>
                              เบราว์เซอร์บล็อกการคัดลอกอัตโนมัติ — เลือกข้อความทั้งหมดไว้ให้แล้ว กด Ctrl+C / Cmd+C ได้เลย
                            </span>
                            <button
                              type="button"
                              onClick={() => setClipboardFallbackSeg(null)}
                              className="text-amber-300 underline cursor-pointer"
                            >
                              ปิด
                            </button>
                          </div>
                          <textarea
                            ref={fallbackTextareaRef}
                            readOnly
                            rows={3}
                            value={seg.fullPrompt}
                            onFocus={(e) => e.currentTarget.select()}
                            onClick={(e) => e.currentTarget.select()}
                            className="w-full bg-[#0B0E14] border border-amber-400/40 rounded p-2 font-mono text-xs text-slate-100"
                          />
                        </div>
                      )}

                      {/* รายการรูปที่ต้องแนบใน Gemini สำหรับช่วงนี้ */}
                      <div className="bg-[#131722] border border-slate-800 rounded-lg p-3.5 space-y-2.5">
                        <div className="flex items-center gap-2 text-xs font-semibold text-sky-300">
                          <Paperclip className="w-3.5 h-3.5 shrink-0" />
                          <span>รูปที่ต้องแนบใน Gemini สำหรับช่วงที่ {seg.segmentNumber}</span>
                        </div>

                        {seg.segmentNumber === 1 ? (
                          <div className="space-y-2 text-xs text-slate-300">
                            {seg.characterCodes.length > 0 ? (
                              <div className="grid sm:grid-cols-2 gap-2.5">
                                {seg.characterCodes.map((code) => {
                                  const frontImg = charRefImages[`${code}:front`];
                                  const threeQuarterImg = charRefImages[`${code}:threeQuarter`];
                                  const previewImg = frontImg || threeQuarterImg;
                                  return (
                                    <div
                                      key={code}
                                      className="bg-[#0B0E14] border border-slate-800 rounded-md p-2.5 flex items-center gap-3"
                                    >
                                      {previewImg ? (
                                        <img
                                          src={previewImg.url}
                                          alt={`ต้นแบบ ${code}`}
                                          className="w-14 h-14 object-cover rounded border border-slate-700 shrink-0 bg-black"
                                        />
                                      ) : (
                                        <div className="w-14 h-14 rounded border border-dashed border-slate-700 flex items-center justify-center text-[10px] text-slate-500 shrink-0">
                                          รอรูป
                                        </div>
                                      )}
                                      <div className="min-w-0">
                                        <div className="font-mono font-semibold text-amber-300">
                                          รูปต้นแบบตัวละคร {code}
                                        </div>
                                        <p className="text-[11px] text-slate-400">
                                          {previewImg
                                            ? `แนบรูปมุมด้านหน้า / 3/4 (${previewImg.name})`
                                            : 'แนบรูปต้นแบบมุมด้านหน้า หรือ 3/4 ที่เจนเตรียมไว้จากสมุดตัวละครด้านบน'}
                                        </p>
                                      </div>
                                    </div>
                                  );
                                })}
                              </div>
                            ) : (
                              <p className="text-slate-400">
                                ช่วงที่ 1 นี้ไม่มีตัวละครบุคคล — วางพรอมต์เพื่อเริ่มสร้างภาพบรรยากาศได้เลย
                              </p>
                            )}
                          </div>
                        ) : (
                          <div className="space-y-2.5 text-xs">
                            {/* ข้อ 1: เฟรมสุดท้ายของช่วง N-1 */}
                            <div className="bg-[#0B0E14] border border-slate-800 rounded-md p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                              {prevHandoffFrame ? (
                                <>
                                  <img
                                    src={prevHandoffFrame.dataUrl}
                                    alt={`เฟรมสุดท้ายของช่วงที่ ${seg.segmentNumber - 1}`}
                                    className="w-28 h-16 object-cover rounded border border-emerald-500/40 bg-black shrink-0"
                                  />
                                  <div className="flex-1 min-w-0 space-y-1">
                                    <div className="font-semibold text-emerald-300">
                                      1) เฟรมสุดท้ายของช่วงที่ {seg.segmentNumber - 1} (พร้อมใช้แล้ว)
                                    </div>
                                    <p className="text-[11px] text-slate-400">
                                      {prevHandoffFrame.labelTh} — แนบภาพนี้เป็นเฟรมเริ่มต้นใน Gemini
                                    </p>
                                    {copyHandoffMsg[seg.segmentNumber - 1] && (
                                      <p className="text-[11px] text-amber-300">
                                        {copyHandoffMsg[seg.segmentNumber - 1]}
                                      </p>
                                    )}
                                  </div>
                                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                    <a
                                      href={prevHandoffFrame.dataUrl}
                                      download={`hookmaster-seg-${seg.segmentNumber - 1}-handoff.png`}
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 rounded hover:bg-emerald-500/25 whitespace-nowrap"
                                    >
                                      <Download className="w-3 h-3" />
                                      <span>ดาวน์โหลด PNG</span>
                                    </a>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        handleCopyHandoffFrame(
                                          seg.segmentNumber - 1,
                                          prevHandoffFrame.dataUrl
                                        )
                                      }
                                      className="inline-flex items-center gap-1 px-2.5 py-1 text-[11px] bg-[#131722] border border-slate-700 text-slate-200 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                                    >
                                      <Copy className="w-3 h-3" />
                                      <span>คัดลอกรูป</span>
                                    </button>
                                  </div>
                                </>
                              ) : (
                                <div className="text-slate-300">
                                  <span className="font-semibold text-amber-300">
                                    1) เฟรมสุดท้ายของช่วงที่ {seg.segmentNumber - 1}:{' '}
                                  </span>
                                  <span className="text-slate-400">
                                    ยังไม่ได้ดึงเฟรม — เมื่อเจนช่วงที่ {seg.segmentNumber - 1} เสร็จ ให้วางไฟล์ MP4 ในการ์ดช่วงที่ {seg.segmentNumber - 1} แล้วกด “ดึงเฟรมสุดท้าย” ภาพจะมาโผล่ตรงนี้ให้อัตโนมัติ
                                  </span>
                                </div>
                              )}
                            </div>

                            {/* ข้อ 2: รูปต้นแบบตัวละคร (ถ้ามีในช่วงนี้) */}
                            {seg.characterCodes.length > 0 && (
                              <div className="bg-[#0B0E14] border border-slate-800 rounded-md p-2.5 flex flex-wrap items-center gap-3">
                                <span className="text-slate-300 font-medium">
                                  2) รูปต้นแบบตัวละครอ้างอิง:
                                </span>
                                {seg.characterCodes.map((code) => {
                                  const previewImg =
                                    charRefImages[`${code}:front`] ||
                                    charRefImages[`${code}:threeQuarter`];
                                  return (
                                    <div
                                      key={code}
                                      className="inline-flex items-center gap-2 bg-[#131722] border border-slate-700 rounded px-2 py-1"
                                    >
                                      {previewImg && (
                                        <img
                                          src={previewImg.url}
                                          alt={code}
                                          className="w-6 h-6 rounded object-cover"
                                        />
                                      )}
                                      <span className="font-mono text-[11px] text-amber-300">
                                        {code}
                                      </span>
                                    </div>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        )}
                      </div>

                      {/* 2. พรอมต์หลักย่อหน้าเดียวพร้อมวาง */}
                      <div>
                        <span className="block text-[11px] font-semibold text-slate-400 mb-1.5">
                          พรอมต์หลักพร้อมวาง (English Single Paragraph — สไตล์ → ฉาก → ตัวละคร → จังหวะวินาที → กล้อง → แสง → สัดส่วน → ความยาว)
                        </span>
                        <p className="font-mono text-xs text-slate-100 bg-[#131722] border border-slate-800 rounded-lg p-3.5 leading-relaxed select-all">
                          {seg.fullPrompt}
                        </p>
                      </div>

                      {/* บทบรรยายแยกสำหรับอัดเสียง (ถ้าเป็น Voice-over) */}
                      {seg.isVoiceOver && seg.voiceOverTextTh && seg.voiceOverTextTh !== '-' && (
                        <div className="bg-sky-500/[0.07] border border-sky-500/30 rounded-lg p-3 flex items-start gap-2.5 text-xs">
                          <Volume2 className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                          <div>
                            <span className="font-semibold text-sky-300 block mb-0.5">
                              บทบรรยายแยกสำหรับอัดเสียง (Voice-Over — ตัวละครในภาพไม่ขยับปาก):
                            </span>
                            <p className="text-slate-100 leading-relaxed">{seg.voiceOverTextTh}</p>
                          </div>
                        </div>
                      )}

                      {/* 3-5. เสียง / เฟรมเริ่ม / เฟรมจบ */}
                      <div className="grid md:grid-cols-3 gap-3 text-xs">
                        <div className="bg-[#131722] border border-slate-800 rounded-lg p-3 space-y-1">
                          <span className="block font-semibold text-slate-300">
                            เสียงและบทพูด (Audio / Dialogue)
                          </span>
                          <p className="text-slate-300 leading-relaxed">{seg.audioAndDialogue}</p>
                        </div>

                        <div className="bg-[#131722] border border-slate-800 rounded-lg p-3 space-y-1">
                          <span className="block font-semibold text-emerald-300">
                            เฟรมเริ่ม (Start Frame)
                          </span>
                          <p className="text-slate-300 leading-relaxed">
                            {seg.startFrameInstruction}
                          </p>
                          {seg.recommendedRefUploadTh && (
                            <p className="text-[11px] text-amber-300 pt-1 border-t border-slate-800">
                              รูปที่ต้องอัปโหลด: {seg.recommendedRefUploadTh}
                            </p>
                          )}
                        </div>

                        <div className="bg-[#131722] border border-slate-800 rounded-lg p-3 space-y-1">
                          <span className="block font-semibold text-sky-300">
                            เฟรมจบ (End Frame — ใช้ต่อช่วงถัดไป)
                          </span>
                          <p className="text-slate-300 leading-relaxed">
                            {seg.endFrameDescription}
                          </p>
                        </div>
                      </div>

                      {/* 6. Negative Prompt + 7-8. ความต่อเนื่องและข้อควรระวังหน้าเพี้ยน */}
                      <div className="grid lg:grid-cols-3 gap-3 text-xs">
                        <div className="bg-[#131722] border border-slate-800 rounded-lg p-3 space-y-1.5">
                          <div className="flex items-center justify-between">
                            <span className="font-semibold text-slate-400">Negative Prompt</span>
                            <button
                              type="button"
                              onClick={() => handleCopy(negCopyId, seg.negativePrompt)}
                              className="text-[11px] text-slate-400 hover:text-amber-300 cursor-pointer"
                            >
                              {copiedId === negCopyId ? 'คัดลอกแล้ว' : 'คัดลอก'}
                            </button>
                          </div>
                          <p className="font-mono text-[11px] text-slate-400 leading-relaxed">
                            {seg.negativePrompt}
                          </p>
                        </div>

                        <div className="bg-[#131722] border border-slate-800 rounded-lg p-3 space-y-1">
                          <span className="block font-semibold text-slate-300">
                            บันทึกความต่อเนื่อง
                          </span>
                          <p className="text-slate-300 leading-relaxed">
                            {seg.continuityNotesTh}
                          </p>
                        </div>

                        <div className="bg-amber-500/[0.06] border border-amber-500/25 rounded-lg p-3 space-y-1">
                          <span className="block font-semibold text-amber-300">
                            ข้อควรระวัง & ทางแก้หน้าเพี้ยน
                          </span>
                          <p className="text-amber-100/90 leading-relaxed">
                            {seg.faceDriftWarningTh}
                          </p>
                        </div>
                      </div>

                      {/* ตัวติดตามสถานะการเจน, จำนวนครั้ง, หมายเหตุปัญหา และปุ่ม "สร้างพรอมต์แก้" */}
                      <div className="bg-[#131722] border border-slate-800 rounded-lg p-3.5 space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-medium text-slate-400 mr-1">
                              สถานะช่วงนี้:
                            </span>
                            {SEGMENT_STATUS_OPTIONS.map((opt) => {
                              const isActive = currentStatus === opt.value;
                              return (
                                <button
                                  key={opt.value}
                                  type="button"
                                  onClick={() =>
                                    onUpdateSegment?.({
                                      ...seg,
                                      status: opt.value,
                                    })
                                  }
                                  className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer whitespace-nowrap ${
                                    isActive
                                      ? opt.activeClass
                                      : 'bg-[#0B0E14] border-slate-700 text-slate-400 hover:text-slate-200'
                                  }`}
                                >
                                  {opt.label}
                                </button>
                              );
                            })}
                          </div>

                          <div className="flex items-center gap-2 text-xs">
                            <span className="text-slate-400">ครั้งที่เจน:</span>
                            <div className="inline-flex items-center gap-1 bg-[#0B0E14] border border-slate-700 rounded-md px-1.5 py-0.5">
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateSegment?.({
                                    ...seg,
                                    attemptCount: Math.max(0, attemptCount - 1),
                                  })
                                }
                                aria-label="ลดจำนวนครั้งที่เจน"
                                className="px-1.5 text-slate-400 hover:text-slate-100 font-mono cursor-pointer"
                              >
                                -
                              </button>
                              <span className="font-mono tabular-nums font-semibold text-slate-100 px-1">
                                {attemptCount}
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  onUpdateSegment?.({
                                    ...seg,
                                    attemptCount: attemptCount + 1,
                                  })
                                }
                                aria-label="เพิ่มจำนวนครั้งที่เจน"
                                className="px-1.5 text-slate-400 hover:text-slate-100 font-mono cursor-pointer"
                              >
                                +
                              </button>
                            </div>
                          </div>
                        </div>

                        <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                          <input
                            type="text"
                            value={seg.notesTh ?? ''}
                            onChange={(e) =>
                              onUpdateSegment?.({
                                ...seg,
                                notesTh: e.target.value,
                              })
                            }
                            placeholder="จดหมายเหตุ/ปัญหาที่เจอ (เช่น มือเกิน, หน้าเพี้ยน, มืดเกินไป, Gemini ปฏิเสธพรอมต์...)"
                            className="flex-1 bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-1.5 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                          />

                          {currentStatus === 'needs_redo' && (
                            <button
                              type="button"
                              disabled={isSegLoading || isGeneratingVideoPrompts}
                              onClick={() => onRegenerateSegment(seg)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 border border-red-400/50 text-red-100 rounded-lg disabled:opacity-50 cursor-pointer whitespace-nowrap shrink-0"
                            >
                              <RefreshCw
                                className={`w-3.5 h-3.5 ${isSegLoading ? 'animate-spin' : ''}`}
                              />
                              <span>
                                {isSegLoading ? 'กำลังสร้างพรอมต์แก้...' : 'สร้างพรอมต์แก้'}
                              </span>
                            </button>
                          )}
                        </div>
                      </div>

                      {/* ลากไฟล์ MP4 ที่ได้จาก Gemini มาวางเพื่อดูตัวอย่าง & ดึงเฟรมสุดท้ายส่งต่อช่วงถัดไป */}
                      <VideoSegmentFrameExtractor
                        segmentNumber={seg.segmentNumber}
                        videoUrl={segVideo?.url ?? null}
                        videoName={segVideo?.name ?? null}
                        extractedFrame={segExtracted}
                        isUsedAsHandoff={isThisExtractedUsedAsHandoff}
                        onVideoFileSelect={(file) =>
                          handleSegmentVideoSelect(seg.segmentNumber, file)
                        }
                        onClearVideo={() => handleClearSegmentVideo(seg.segmentNumber)}
                        onFrameExtracted={(frame, setAsHandoff) => {
                          setSegmentExtractedFrames((prev) => ({
                            ...prev,
                            [seg.segmentNumber]: frame,
                          }));
                          if (setAsHandoff) {
                            setHandoffFrames((prev) => ({
                              ...prev,
                              [seg.segmentNumber]: frame,
                            }));
                          }
                        }}
                        onPromoteToHandoff={(frame) => {
                          setHandoffFrames((prev) => ({
                            ...prev,
                            [seg.segmentNumber]: frame,
                          }));
                        }}
                      />
                    </article>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
