import { useEffect, useState, type FormEvent } from 'react';
import { ArrowRight, Check, Loader2, AlertCircle, RefreshCw } from 'lucide-react';
import { IS_STATIC_HOSTING } from '../config/runtimeMode';
import {
  getPlatformConfig,
  PLATFORMS,
  type AiExecutionMode,
  type AspectRatio,
  type ChannelProfile,
  type GeminiAppGranularity,
  type GoogleAccountState,
  type PlatformId,
} from '../types';

export type DurationPreset = '0.5' | '1' | '3' | '5' | '10' | 'custom';

export interface GenerateOptionsPayload {
  topic: string;
  durationMinutes: number;
  selectedPlatforms: PlatformId[];
  facebookAspectRatio: AspectRatio;
  shortCount: number;
  shortDurationSeconds: 30 | 45 | 60;
  sharedVisualPrompts: boolean;
}

interface ComposerHomeProps {
  topic: string;
  selectedPlatforms: PlatformId[];
  facebookAspectRatio: AspectRatio;
  activeChannel: ChannelProfile | null;
  channelProfiles: ChannelProfile[];
  winningHooksCount: number;
  aiMode: AiExecutionMode;
  geminiGranularity: GeminiAppGranularity;
  isGenerating: boolean;
  generationStep: number;
  generatingMultiMode: boolean;
  liveStatus: string | null;
  errorMsg: string | null;
  account: GoogleAccountState;
  folderName: string;
  onAiModeChange: (next: AiExecutionMode) => void;
  onGeminiGranularityChange: (next: GeminiAppGranularity) => void;
  onTopicChange: (next: string) => void;
  onSelectedPlatformsChange: (next: PlatformId[]) => void;
  onFacebookAspectRatioChange: (next: AspectRatio) => void;
  onSelectChannelProfile: (id: string) => void;
  onGenerate: (options: GenerateOptionsPayload) => void;
  onConnectGoogle: () => void;
  onOpenSettings: () => void;
  onOpenChannelProfiles: () => void;
}

const DURATION_OPTIONS: Array<{ id: DurationPreset; label: string; minutes?: number }> = [
  { id: '0.5', label: '30 วิ', minutes: 0.5 },
  { id: '1', label: '1 นาที', minutes: 1 },
  { id: '3', label: '3 นาที', minutes: 3 },
  { id: '5', label: '5 นาที', minutes: 5 },
  { id: '10', label: '10 นาที', minutes: 10 },
  { id: 'custom', label: 'กรอกเอง' },
];

const SINGLE_GENERATION_STEPS = [
  'ส่วนที่ 1/5: กำลังคิด Hook หยุดนิ้ว 5 แบบให้ตรงสไตล์ช่อง…',
  'ส่วนที่ 2/5: กำลังออกแบบโครงเรื่องและจุด Re-hook / Open Loop…',
  'ส่วนที่ 3/5: กำลังเขียนสคริปต์เต็มพร้อม Timestamp ให้ตรงความยาว…',
  'ส่วนที่ 4–5/5: กำลังสร้างตารางสตอรี่บอร์ด และชุดชื่อคลิป + หน้าปก…',
  'กำลังบันทึกเป็น Google Doc ลงโฟลเดอร์ Google Drive…',
];

const MULTI_GENERATION_STEPS = [
  'ส่วนที่ 1: กำลังสร้างคลิปหลักแนวนอน (Hook 5 แบบ → โครงเรื่อง → สคริปต์)…',
  'ส่วนที่ 2: กำลังวางสตอรี่บอร์ดคลิปหลัก (16:9) และชุดชื่อคลิป/หน้าปก…',
  'ส่วนที่ 3: กำลังคัดช่วงเด็ดจากคลิปหลักมาเขียนใหม่เป็นคลิปสั้นแนวตั้ง (9:16)…',
  'ส่วนที่ 4: กำลังปรับ Hook 1-2 วิ, Safe Zone สตอรี่บอร์ด, แฮชแท็ก และตารางแผนโพสต์…',
  'กำลังบันทึกทุกคลิปและแผนโพสต์ลง Google Doc เดียวใน Drive…',
];

export function ComposerHome({
  topic,
  selectedPlatforms,
  facebookAspectRatio,
  activeChannel,
  channelProfiles,
  winningHooksCount,
  aiMode,
  geminiGranularity,
  isGenerating,
  generationStep,
  generatingMultiMode,
  liveStatus,
  errorMsg,
  account,
  folderName,
  onAiModeChange,
  onGeminiGranularityChange,
  onTopicChange,
  onSelectedPlatformsChange,
  onFacebookAspectRatioChange,
  onSelectChannelProfile,
  onGenerate,
  onConnectGoogle,
  onOpenSettings,
  onOpenChannelProfiles,
}: ComposerHomeProps) {
  const [preset, setPreset] = useState<DurationPreset>('3');
  const [customMinutes, setCustomMinutes] = useState('7');
  const [shortCount, setShortCount] = useState<number>(3);
  const [shortDurationSeconds, setShortDurationSeconds] = useState<30 | 45 | 60>(45);
  const [sharedVisualPrompts, setSharedVisualPrompts] = useState<boolean>(true);
  const [validationError, setValidationError] = useState<string | null>(null);

  const isMultiPlatform = selectedPlatforms.length > 1;
  const isSingleShort =
    selectedPlatforms.length === 1 &&
    (selectedPlatforms[0] === 'youtube_shorts' ||
      selectedPlatforms[0] === 'tiktok' ||
      selectedPlatforms[0] === 'reels');

  // ปรับเวลาเริ่มต้นให้เหมาะสมเมื่อเลือกแพลตฟอร์มเดียวที่เป็นคลิปสั้น vs โหมดหลายแพลตฟอร์ม/คลิปยาว
  useEffect(() => {
    if (isSingleShort && preset === '3') {
      setPreset('1');
    } else if (!isSingleShort && preset === '0.5' && selectedPlatforms.includes('youtube_long')) {
      setPreset('5');
    }
  }, [isSingleShort, selectedPlatforms]);

  const resolvedMinutes =
    preset === 'custom'
      ? Number(customMinutes)
      : DURATION_OPTIONS.find((o) => o.id === preset)?.minutes ?? 3;

  const estimatedWords =
    Number.isFinite(resolvedMinutes) && resolvedMinutes > 0
      ? Math.round(resolvedMinutes * 160)
      : 0;

  const togglePlatform = (id: PlatformId) => {
    if (validationError) setValidationError(null);
    if (selectedPlatforms.includes(id)) {
      if (selectedPlatforms.length === 1) {
        return; // ต้องเหลืออย่างน้อย 1 แพลตฟอร์มเสมอ
      }
      onSelectedPlatformsChange(selectedPlatforms.filter((item) => item !== id));
    } else {
      onSelectedPlatformsChange([...selectedPlatforms, id]);
    }
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = topic.trim();
    if (trimmed.length < 2) {
      setValidationError('กรุณากรอกหัวข้อเรื่องที่ต้องการทำคลิปอย่างน้อย 2 ตัวอักษร');
      return;
    }
    if (selectedPlatforms.length === 0) {
      setValidationError('กรุณาเลือกอย่างน้อย 1 แพลตฟอร์ม');
      return;
    }
    if (!Number.isFinite(resolvedMinutes) || resolvedMinutes < 0.25 || resolvedMinutes > 60) {
      setValidationError('กรุณาระบุความยาวคลิปตั้งแต่ 0.25 ถึง 60 นาที');
      return;
    }
    setValidationError(null);
    onGenerate({
      topic: trimmed,
      durationMinutes: resolvedMinutes,
      selectedPlatforms,
      facebookAspectRatio,
      shortCount,
      shortDurationSeconds,
      sharedVisualPrompts,
    });
  };

  if (isGenerating) {
    const steps = generatingMultiMode ? MULTI_GENERATION_STEPS : SINGLE_GENERATION_STEPS;
    const platformSummary = selectedPlatforms
      .map((id) => getPlatformConfig(id, facebookAspectRatio).shortLabel)
      .join(' + ');

    return (
      <section className="max-w-2xl mx-auto px-4 sm:px-6 py-12 sm:py-20">
        <div className="bg-[#131722] border border-slate-800 rounded-xl p-6 sm:p-10">
          <h2
            className="text-xl sm:text-2xl font-semibold text-slate-50 mb-2"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {generatingMultiMode
              ? `กำลังสร้างแพ็กเกจหลายแพลตฟอร์ม (คลิปหลัก + คลิปสั้น ${shortCount} คลิป)`
              : 'กำลังสร้างคอนเทนต์ให้คุณ'}
          </h2>
          <p className="text-sm text-slate-400 mb-6 truncate">
            {platformSummary} · {topic}
          </p>

          {liveStatus && (
            <div className="mb-6 flex items-center gap-2.5 px-3.5 py-2.5 rounded-lg bg-amber-400/10 border border-amber-400/30 text-xs sm:text-sm text-amber-200">
              <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
              <span>{liveStatus}</span>
            </div>
          )}

          <div className="space-y-4">
            {steps.map((label, idx) => {
              const isDone = idx < generationStep;
              const isCurrent = idx === generationStep;
              return (
                <div
                  key={label}
                  className={`flex items-center gap-3.5 py-2.5 px-3.5 rounded-lg border transition-colors ${
                    isCurrent
                      ? 'bg-[#1A202E] border-amber-500/40 text-slate-50'
                      : isDone
                        ? 'bg-transparent border-slate-800/60 text-slate-300'
                        : 'bg-transparent border-transparent text-slate-500'
                  }`}
                >
                  <div className="w-6 h-6 flex items-center justify-center shrink-0">
                    {isDone ? (
                      <Check className="w-4 h-4 text-emerald-400" />
                    ) : isCurrent ? (
                      <Loader2 className="w-4 h-4 text-amber-400 animate-spin" />
                    ) : (
                      <span className="text-xs font-mono tabular-nums text-slate-600">
                        0{idx + 1}
                      </span>
                    )}
                  </div>
                  <span className="text-sm font-medium">{label}</span>
                </div>
              );
            })}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-2xl mx-auto px-4 sm:px-6 py-10 sm:py-16">
      <div className="mb-7 sm:mb-9">
        <h1
          className="text-3xl sm:text-4xl font-bold text-slate-50 tracking-tight mb-3 text-balance"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          คิด Hook หยุดนิ้ว สคริปต์ และสตอรี่บอร์ดในคลิกเดียว
        </h1>
        <p className="text-sm sm:text-base text-slate-400 leading-relaxed">
          เลือกได้ทั้งลงแพลตฟอร์มเดียวหรือสร้างทีเดียวครบหลายแพลตฟอร์มจากหัวข้อเดียว พร้อมบันทึก Google Docs อัตโนมัติ
        </p>
      </div>

      {/* สวิตช์โหมด AI (ใช้ API vs ใช้ Gemini แอพ) + แถบสไตล์ช่องแบบกระชับ */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2 px-1 text-xs text-slate-400">
        <div className="flex flex-wrap items-center gap-3">
          {IS_STATIC_HOSTING ? (
            <div className="inline-flex items-center gap-1.5 px-2.5 py-1 bg-amber-400/10 border border-amber-400/35 rounded-lg text-xs font-medium text-amber-300">
              <span>เวอร์ชันนี้ใช้โหมด Gemini แอพเท่านั้น</span>
            </div>
          ) : (
            <div
              role="group"
              aria-label="เลือกโหมดการทำงานของ AI"
              className="inline-flex p-0.5 bg-[#131722] border border-slate-800 rounded-lg"
            >
              <button
                type="button"
                onClick={() => onAiModeChange('api')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  aiMode === 'api'
                    ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                ใช้ API
              </button>
              <button
                type="button"
                onClick={() => onAiModeChange('gemini_app')}
                className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  aiMode === 'gemini_app'
                    ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                ใช้ Gemini แอพ (คัดลอกไปวาง)
              </button>
            </div>
          )}

          <div className="flex items-center gap-2">
            <span>สไตล์ช่อง:</span>
            <select
              aria-label="เลือกสไตล์ช่อง"
              value={activeChannel?.id ?? ''}
              onChange={(e) => onSelectChannelProfile(e.target.value)}
              className="bg-[#131722] border border-slate-800 rounded-md px-2.5 py-1 text-xs font-medium text-amber-300 focus:outline-none focus:border-amber-400 cursor-pointer"
            >
              {channelProfiles.map((ch) => (
                <option key={ch.id} value={ch.id}>
                  {ch.channelName}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={onOpenChannelProfiles}
              className="text-slate-400 hover:text-slate-200 underline underline-offset-4 cursor-pointer"
            >
              จัดการโปรไฟล์
            </button>
          </div>
        </div>

        {winningHooksCount > 0 && (
          <span className="tabular-nums text-slate-500">
            เรียนรู้จากคลัง Hook แล้ว {winningHooksCount} รายการ
          </span>
        )}
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-8 space-y-6"
      >
        {/* 1. หัวข้อคลิป */}
        <div>
          <label
            htmlFor="video-topic"
            className="block text-sm font-medium text-slate-200 mb-2"
          >
            1. หัวข้อของเรื่องที่จะทำคลิป
          </label>
          <textarea
            id="video-topic"
            rows={3}
            value={topic}
            onChange={(e) => {
              onTopicChange(e.target.value);
              if (validationError) setValidationError(null);
            }}
            placeholder="เช่น 10 อันดับโรงพยาบาลร้างที่คนขับแกร็บไม่กล้าผ่านตอนตี 3..."
            className="w-full bg-[#0B0E14] border border-slate-700/80 rounded-lg px-4 py-3 text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 focus:ring-1 focus:ring-amber-400/50 transition-colors resize-none"
          />
        </div>

        {/* 2. ตัวเลือกแพลตฟอร์มแบบ Checkbox เลือกได้หลายอัน */}
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
            <span className="text-sm font-medium text-slate-200">
              2. แพลตฟอร์มที่ต้องการลงคลิป (เลือกได้หลายอัน)
            </span>
            <span className="text-xs text-slate-400 tabular-nums">
              {isMultiPlatform
                ? `โหมดหลายแพลตฟอร์ม (${selectedPlatforms.length} แพลตฟอร์ม)`
                : `โหมดแพลตฟอร์มเดียว (${getPlatformConfig(selectedPlatforms[0], facebookAspectRatio).aspectRatio})`}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {PLATFORMS.map((p) => {
              const isChecked = selectedPlatforms.includes(p.id);
              const displayRatio = p.id === 'facebook' ? facebookAspectRatio : p.aspectRatio;
              return (
                <div
                  key={p.id}
                  className={`rounded-lg border transition-colors ${
                    isChecked
                      ? 'bg-amber-400/10 border-amber-400/60'
                      : 'bg-[#0B0E14] border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <label className="flex items-center justify-between gap-2 px-3.5 py-2.5 min-h-[44px] cursor-pointer select-none">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => togglePlatform(p.id)}
                        className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-amber-400 cursor-pointer shrink-0"
                      />
                      <span
                        className={`text-sm font-medium truncate ${
                          isChecked ? 'text-amber-200' : 'text-slate-200'
                        }`}
                      >
                        {p.label}
                      </span>
                    </div>
                    <span className="text-xs font-mono tabular-nums text-slate-400 shrink-0">
                      {displayRatio}
                    </span>
                  </label>

                  {/* ตัวเลือกสัดส่วนของ Facebook (แนวนอน / แนวตั้ง) */}
                  {p.id === 'facebook' && isChecked && (
                    <div className="px-3.5 pb-2.5 pt-1 border-t border-amber-400/20 flex items-center justify-between gap-2 text-xs">
                      <span className="text-slate-400">สัดส่วน Facebook:</span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onFacebookAspectRatioChange('16:9')}
                          className={`px-2 py-1 rounded border cursor-pointer whitespace-nowrap ${
                            facebookAspectRatio === '16:9'
                              ? 'bg-amber-400 text-[#0B0E14] border-amber-400 font-semibold'
                              : 'bg-[#0B0E14] border-slate-700 text-slate-300'
                          }`}
                        >
                          แนวนอน 16:9
                        </button>
                        <button
                          type="button"
                          onClick={() => onFacebookAspectRatioChange('9:16')}
                          className={`px-2 py-1 rounded border cursor-pointer whitespace-nowrap ${
                            facebookAspectRatio === '9:16'
                              ? 'bg-amber-400 text-[#0B0E14] border-amber-400 font-semibold'
                              : 'bg-[#0B0E14] border-slate-700 text-slate-300'
                          }`}
                        >
                          แนวตั้ง 9:16
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* 3. ระยะเวลาคลิปที่ต้องการ (คลิปหลัก / คลิปเดียว) */}
        <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2 mb-2.5">
            <span className="text-sm font-medium text-slate-200">
              {isMultiPlatform
                ? '3. ระยะเวลาคลิปหลัก (แนวนอน)'
                : '3. ระยะเวลาคลิปที่ต้องการ'}
            </span>
            {estimatedWords > 0 && (
              <span className="text-xs font-mono tabular-nums text-slate-400">
                ประมาณ {estimatedWords.toLocaleString()} คำ (160 คำ/นาที)
              </span>
            )}
          </div>

          <div className="grid grid-cols-3 sm:grid-cols-6 gap-2">
            {DURATION_OPTIONS.map((option) => {
              const isSelected = preset === option.id;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => setPreset(option.id)}
                  className={`min-h-[44px] px-3 py-2 rounded-lg text-sm font-medium border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isSelected
                      ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                      : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700 hover:text-slate-100'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>

          {preset === 'custom' && (
            <div className="mt-3 flex items-center gap-3">
              <label htmlFor="custom-minutes" className="text-sm text-slate-300 whitespace-nowrap">
                ระบุความยาว (นาที):
              </label>
              <input
                id="custom-minutes"
                type="number"
                step="0.5"
                min="0.25"
                max="60"
                value={customMinutes}
                onChange={(e) => setCustomMinutes(e.target.value)}
                className="w-28 bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-sm font-mono tabular-nums text-slate-100 focus:outline-none focus:border-amber-400"
              />
              <span className="text-xs text-slate-400">นาที (เช่น 0.5 = 30 วินาที)</span>
            </div>
          )}
        </div>

        {/* ตัวเลือกเฉพาะโหมดหลายแพลตฟอร์ม (ปรากฏเมื่อเลือกมากกว่า 1 แพลตฟอร์ม) */}
        {isMultiPlatform && (
          <div className="pt-5 border-t border-slate-800/80 space-y-5">
            <div className="grid sm:grid-cols-2 gap-4">
              <div>
                <span className="block text-xs font-medium text-slate-300 mb-2">
                  จำนวนคลิปสั้นที่ต้องการตัดจากคลิปยาว
                </span>
                <div className="grid grid-cols-5 gap-1.5">
                  {[1, 2, 3, 4, 5].map((num) => (
                    <button
                      key={num}
                      type="button"
                      onClick={() => setShortCount(num)}
                      className={`min-h-[40px] rounded-lg text-sm font-mono tabular-nums font-medium border transition-colors cursor-pointer ${
                        shortCount === num
                          ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                          : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {num}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <span className="block text-xs font-medium text-slate-300 mb-2">
                  ความยาวคลิปสั้นแต่ละคลิป
                </span>
                <div className="grid grid-cols-3 gap-1.5">
                  {([30, 45, 60] as const).map((sec) => (
                    <button
                      key={sec}
                      type="button"
                      onClick={() => setShortDurationSeconds(sec)}
                      className={`min-h-[40px] rounded-lg text-xs sm:text-sm font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                        shortDurationSeconds === sec
                          ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                          : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                      }`}
                    >
                      {sec} วิ
                    </button>
                  ))}
                </div>
              </div>
            </div>

            <label className="flex items-start gap-3 p-3.5 rounded-lg bg-[#0B0E14] border border-slate-800 hover:border-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={sharedVisualPrompts}
                onChange={(e) => setSharedVisualPrompts(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded border-slate-600 bg-slate-900 accent-amber-400 cursor-pointer shrink-0"
              />
              <div>
                <span className="block text-sm font-medium text-slate-100">
                  ภาพประกอบใช้ร่วมกันได้
                </span>
                <span className="block text-xs text-slate-400 mt-0.5 leading-relaxed">
                  {sharedVisualPrompts
                    ? 'เปิดอยู่: พรอมต์ภาพจะถูกเขียนเป็นแนวนอน 16:9 โดยจัดจุดสำคัญไว้ตรงกลางภาพ เพื่อนำไปครอปเป็นแนวตั้ง 9:16 ได้ทันที'
                    : 'ปิดอยู่: พรอมต์ภาพจะถูกเขียนแยกตามสัดส่วนของแต่ละแพลตฟอร์ม (16:9 สำหรับแนวนอน และ 9:16 สำหรับแนวตั้ง)'}
                </span>
              </div>
            </label>
          </div>
        )}

        {(validationError || errorMsg) && (
          <div
            role="alert"
            className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-200"
          >
            <div className="flex items-start gap-2.5 min-w-0 flex-1">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{validationError || errorMsg}</span>
            </div>
            {errorMsg && !validationError && (
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>ลองใหม่</span>
              </button>
            )}
          </div>
        )}

        {/* ตัวเลือกรูปแบบพรอมต์เมื่อใช้โหมด Gemini แอพ */}
        {aiMode === 'gemini_app' && (
          <div className="pt-4 border-t border-slate-800/80 space-y-2">
            <span className="block text-xs font-medium text-slate-300">
              รูปแบบการสร้างพรอมต์สำหรับโหมด Gemini แอพ
            </span>
            <div className="grid sm:grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => onGeminiGranularityChange('all_in_one')}
                className={`text-left px-3.5 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  geminiGranularity === 'all_in_one'
                    ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                    : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="font-semibold">ทั้งชุดในครั้งเดียว</div>
                <div className="text-slate-400 mt-0.5">คัดลอกวางรอบเดียวได้ครบทุกส่วน</div>
              </button>

              <button
                type="button"
                onClick={() => onGeminiGranularityChange('stepped')}
                className={`text-left px-3.5 py-2.5 rounded-lg border text-xs transition-colors cursor-pointer ${
                  geminiGranularity === 'stepped'
                    ? 'bg-amber-400/15 border-amber-400 text-amber-200'
                    : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                }`}
              >
                <div className="font-semibold">แยกทีละส่วน</div>
                <div className="text-slate-400 mt-0.5">
                  Hook → โครงเรื่อง+สคริปต์ → สตอรี่บอร์ด → ชื่อ&ปก → พรอมต์ภาพ/วิดีโอ
                </div>
              </button>
            </div>
          </div>
        )}

        {/* ปุ่มหลัก */}
        <button
          type="submit"
          className="w-full min-h-[52px] px-6 py-3.5 bg-amber-400 hover:bg-amber-300 active:bg-amber-500 text-[#0B0E14] font-semibold text-base rounded-lg transition-colors flex items-center justify-center gap-2 cursor-pointer"
        >
          <span>
            {aiMode === 'gemini_app'
              ? isMultiPlatform
                ? `สร้างพรอมต์ (${selectedPlatforms.length} แพลตฟอร์ม)`
                : 'สร้างพรอมต์'
              : isMultiPlatform
                ? `คิดครบชุด (${selectedPlatforms.length} แพลตฟอร์ม)`
                : 'คิดให้เลย'}
          </span>
          <ArrowRight className="w-5 h-5" />
        </button>
      </form>

      {/* สถานะการบันทึกอัตโนมัติแบบเรียบง่าย */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-400 px-1">
        {account.isConnected ? (
          <span>
            พร้อมบันทึกอัตโนมัติลงโฟลเดอร์ <strong className="text-slate-200">{folderName}</strong> ใน Google Drive
          </span>
        ) : (
          <span>
            ยังไม่ได้เชื่อมต่อ Google Drive (ผลลัพธ์จะแสดงบนจอพร้อมปุ่มคัดลอก/ดาวน์โหลดสำรอง)
          </span>
        )}
        <div className="flex items-center gap-4">
          {!account.isConnected && (
            <button
              type="button"
              onClick={onConnectGoogle}
              className="text-amber-400 hover:text-amber-300 underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              เชื่อมต่อ Drive ตอนนี้
            </button>
          )}
          <button
            type="button"
            onClick={onOpenSettings}
            className="text-slate-400 hover:text-slate-200 underline underline-offset-4 cursor-pointer whitespace-nowrap"
          >
            ตั้งค่าโฟลเดอร์ / Client ID
          </button>
        </div>
      </div>
    </section>
  );
}
