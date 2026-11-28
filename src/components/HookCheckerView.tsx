import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  BookmarkPlus,
  Check,
  Copy,
  Loader2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import {
  PLATFORMS,
  type AiExecutionMode,
  type ChannelProfile,
  type HookCheckResult,
  type ModelPreferences,
  type PlatformId,
  type UnavailableModelInfo,
} from '../types';
import {
  buildHookCheckPrompt,
  buildSystemInstruction,
  composeGeminiAppPrompt,
  HOOK_CHECK_JSON_SCHEMA,
} from '../shared/promptBuilders';
import { callAiEndpoint, type AiResultMeta } from '../utils/aiApiClient';
import {
  extractAndRepairGeminiJson,
  validateHookCheckResult,
} from '../utils/geminiAppJsonParser';
import { GeminiAppPromptBox, type GeminiAppImportOutcome } from './GeminiAppPromptModal';

interface HookCheckerViewProps {
  aiMode: AiExecutionMode;
  defaultPlatform: PlatformId;
  activeChannel: ChannelProfile | null;
  modelPreferences: ModelPreferences;
  onFallbackUsed: (meta: AiResultMeta) => void;
  onUnavailableModels: (models: UnavailableModelInfo[]) => void;
  onSaveWinningHook: (hookText: string, technique: string, platform: PlatformId, topic: string) => void;
}

export function HookCheckerView({
  aiMode,
  defaultPlatform,
  activeChannel,
  modelPreferences,
  onFallbackUsed,
  onUnavailableModels,
  onSaveWinningHook,
}: HookCheckerViewProps) {
  const [hookText, setHookText] = useState('');
  const [platform, setPlatform] = useState<PlatformId>(defaultPlatform);
  const [useChannelStyle, setUseChannelStyle] = useState(true);
  const [isChecking, setIsChecking] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [result, setResult] = useState<HookCheckResult | null>(null);
  const [geminiPromptText, setGeminiPromptText] = useState<string | null>(null);
  const [copiedIdx, setCopiedIdx] = useState<number | null>(null);
  const [savedIdx, setSavedIdx] = useState<number | null>(null);

  const runCheck = async () => {
    const trimmed = hookText.trim();
    if (trimmed.length < 4) {
      setErrorMsg('กรุณาวางประโยค Hook อย่างน้อย 4 ตัวอักษร');
      return;
    }

    setErrorMsg(null);
    setSavedIdx(null);

    if (aiMode === 'gemini_app') {
      const prompt = composeGeminiAppPrompt({
        systemInstruction: buildSystemInstruction(
          platform,
          useChannelStyle ? activeChannel : null,
          []
        ),
        userPrompt: buildHookCheckPrompt({
          hookText: trimmed,
          platformId: platform,
        }),
        outputSchema: HOOK_CHECK_JSON_SCHEMA,
      });
      setGeminiPromptText(prompt);
      return;
    }

    setGeminiPromptText(null);
    setIsChecking(true);
    setLiveStatus(null);

    try {
      const { data } = await callAiEndpoint<HookCheckResult>(
        '/api/check-hook',
        {
          hookText: trimmed,
          platform,
          channelProfile: useChannelStyle ? activeChannel : null,
        },
        {
          modelPreferences,
          onStatus: (msg) => setLiveStatus(msg),
          onFallbackUsed,
          onUnavailableModels,
        }
      );
      setResult(data);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการตรวจ Hook กรุณากด "ลองใหม่"'
      );
    } finally {
      setIsChecking(false);
      setLiveStatus(null);
    }
  };

  const handleImportHookCheck = (rawText: string): GeminiAppImportOutcome => {
    const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
    if (parsed.ok === false) {
      return {
        status: 'parse_error',
        errorTitle: parsed.errorTitle,
        errorDetail: parsed.errorDetail,
        repairPrompt: parsed.repairPrompt,
      };
    }
    const check = validateHookCheckResult(parsed.data);
    if (check.ok === false) {
      return {
        status: 'missing_fields',
        missingLabels: check.missingLabels,
        followUpPrompt: geminiPromptText ?? undefined,
      };
    }
    setResult(check.data);
    setGeminiPromptText(null);
    return { status: 'success', notes: parsed.repairedNotes };
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    await runCheck();
  };

  const handleCopyRewrite = async (idx: number, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedIdx(idx);
    setTimeout(() => setCopiedIdx(null), 2000);
  };

  const handleSaveRewrite = (idx: number, hook: string, technique: string) => {
    onSaveWinningHook(hook, technique, platform, 'ปรับปรุงจากตัวเช็ก Hook');
    setSavedIdx(idx);
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <div>
        <h1
          className="text-2xl font-bold text-slate-50"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          ตัวเช็ก Hook
        </h1>
        <p className="text-sm text-slate-400 mt-1">
          วาง Hook ที่คิดเองเพื่อประเมินคะแนน 5 ด้าน พร้อมรับเวอร์ชันแก้ที่ดีขึ้น 3 แบบทันที
        </p>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7 space-y-5"
      >
        <div>
          <label htmlFor="hook-draft" className="block text-sm font-medium text-slate-200 mb-2">
            ประโยค Hook ที่คุณคิดไว้ (1-5 วินาทีแรก)
          </label>
          <textarea
            id="hook-draft"
            rows={3}
            value={hookText}
            onChange={(e) => {
              setHookText(e.target.value);
              if (errorMsg) setErrorMsg(null);
            }}
            placeholder="เช่น สวัสดีครับวันนี้ผมจะมาเล่าเรื่องโรงพยาบาลร้างที่เขาว่าเฮี้ยนที่สุดในไทย..."
            className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-4 py-3 text-base text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-none"
          />
        </div>

        <div>
          <span className="block text-sm font-medium text-slate-200 mb-2">
            เลือกแพลตฟอร์มที่จะโพสต์
          </span>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {PLATFORMS.map((p) => {
              const selected = platform === p.id;
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlatform(p.id)}
                  className={`min-h-[42px] px-3 py-2 rounded-lg text-xs sm:text-sm font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    selected
                      ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                      : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              );
            })}
          </div>
        </div>

        {activeChannel && (
          <label className="flex items-center gap-2.5 text-sm text-slate-300 cursor-pointer">
            <input
              type="checkbox"
              checked={useChannelStyle}
              onChange={(e) => setUseChannelStyle(e.target.checked)}
              className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-amber-400"
            />
            <span>
              ตรวจความเข้ากับสไตล์ช่อง <strong className="text-slate-100">{activeChannel.channelName}</strong>
            </span>
          </label>
        )}

        {isChecking && liveStatus && (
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
            <div className="flex items-start gap-2 min-w-0 flex-1">
              <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
            <button
              type="button"
              onClick={runCheck}
              disabled={isChecking}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ลองใหม่</span>
            </button>
          </div>
        )}

        <button
          type="submit"
          disabled={isChecking}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0E14] font-semibold text-sm rounded-lg transition-colors cursor-pointer"
        >
          {isChecking ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>กำลังวิเคราะห์ Hook...</span>
            </>
          ) : (
            <>
              <Sparkles className="w-4 h-4" />
              <span>{aiMode === 'gemini_app' ? 'สร้างพรอมต์ตรวจ Hook' : 'ตรวจ Hook เลย'}</span>
            </>
          )}
        </button>
      </form>

      {aiMode === 'gemini_app' && geminiPromptText && (
        <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7">
          <GeminiAppPromptBox
            badge="โหมดใช้ Gemini แอพ (ไม่ใช้ API)"
            title="พรอมต์ตรวจ Hook และเสนอเวอร์ชันแก้ 3 แบบ"
            subtitle="คัดลอกพรอมต์ด้านล่างไปวางใน Gemini แล้วนำคำตอบ JSON มาวางเพื่อแสดงคะแนน 5 ด้านและเวอร์ชันแก้ทันที"
            promptText={geminiPromptText}
            importButtonLabel="นำเข้าผลการตรวจ Hook"
            onImportRawText={handleImportHookCheck}
          />
        </div>
      )}

      {result && (
        <div className="space-y-6">
          {/* คะแนนรวมและคะแนน 5 ด้าน */}
          <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 pb-4 border-b border-slate-800">
              <div>
                <h2 className="text-lg font-semibold text-slate-50">ผลการประเมิน Hook</h2>
                <p className="text-sm text-slate-300 mt-1">{result.verdict}</p>
              </div>
              <div className="text-2xl sm:text-3xl font-bold font-mono tabular-nums text-amber-400 shrink-0">
                {result.overallScore.toFixed(1)}
                <span className="text-sm font-normal text-slate-400"> / 10</span>
              </div>
            </div>

            <div className="divide-y divide-slate-800/80">
              {result.dimensions.map((dim) => (
                <div key={dim.key} className="py-3.5 first:pt-1 last:pb-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-sm font-medium text-slate-100">{dim.label}</span>
                    <span className="font-mono tabular-nums text-sm font-semibold text-amber-300">
                      {dim.score.toFixed(1)} / 10
                    </span>
                  </div>
                  <div className="w-full h-1.5 bg-[#0B0E14] rounded-full overflow-hidden">
                    <div
                      className="h-full bg-amber-400 rounded-full"
                      style={{ width: `${Math.min(100, Math.max(0, dim.score * 10))}%` }}
                    />
                  </div>
                  <p className="text-xs text-slate-400 leading-relaxed">{dim.reason}</p>
                </div>
              ))}
            </div>
          </div>

          {/* เวอร์ชันแก้ที่ดีขึ้น 3 แบบ */}
          <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7 space-y-4">
            <h2 className="text-lg font-semibold text-slate-50">เวอร์ชันแก้ที่ดีขึ้น 3 แบบ</h2>
            <div className="space-y-4">
              {result.rewrites.map((rw, idx) => (
                <article
                  key={idx}
                  className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-baseline gap-2 text-sm">
                      <span className="font-mono tabular-nums font-semibold text-amber-400">
                        0{idx + 1}.
                      </span>
                      <span className="font-semibold text-slate-100">{rw.technique}</span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopyRewrite(idx, rw.hookText)}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-200 bg-[#131722] border border-slate-700 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        {copiedIdx === idx ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>คัดลอกแล้ว</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3.5 h-3.5 text-slate-400" />
                            <span>คัดลอก</span>
                          </>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleSaveRewrite(idx, rw.hookText, rw.technique)}
                        disabled={savedIdx === idx}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg hover:bg-amber-400/20 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                      >
                        {savedIdx === idx ? (
                          <>
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                            <span>เก็บเข้าคลังแล้ว</span>
                          </>
                        ) : (
                          <>
                            <BookmarkPlus className="w-3.5 h-3.5" />
                            <span>เก็บเข้าคลัง Hook</span>
                          </>
                        )}
                      </button>
                    </div>
                  </div>

                  <p className="text-base font-medium text-slate-50 leading-relaxed">
                    “{rw.hookText}”
                  </p>

                  <div className="grid sm:grid-cols-2 gap-3 pt-2 border-t border-slate-800/80 text-xs text-slate-300 leading-relaxed">
                    <p>
                      <span className="text-slate-500 block">สิ่งที่ปรับแก้:</span>
                      {rw.whatChanged}
                    </p>
                    <p>
                      <span className="text-slate-500 block">ทำไมถึงดีกว่าเดิม:</span>
                      {rw.whyBetter}
                    </p>
                  </div>
                </article>
              ))}
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
