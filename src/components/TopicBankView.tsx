import { useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowUpRight,
  BookmarkPlus,
  Check,
  Loader2,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  getPlatformConfig,
  PLATFORMS,
  type AiExecutionMode,
  type ChannelProfile,
  type ModelPreferences,
  type PlatformId,
  type SavedTopicItem,
  type TopicIdeaSuggestion,
  type TopicStatus,
  type UnavailableModelInfo,
} from '../types';
import {
  buildSystemInstruction,
  buildTopicIdeasPrompt,
  composeGeminiAppPrompt,
  TOPIC_IDEAS_JSON_SCHEMA,
} from '../shared/promptBuilders';
import { callAiEndpoint, type AiResultMeta } from '../utils/aiApiClient';
import { formatThaiDate } from '../utils/exportFormatter';
import {
  extractAndRepairGeminiJson,
  validateTopicIdeasResult,
} from '../utils/geminiAppJsonParser';
import { GeminiAppPromptBox, type GeminiAppImportOutcome } from './GeminiAppPromptModal';

interface TopicBankViewProps {
  aiMode: AiExecutionMode;
  defaultPlatform: PlatformId;
  activeChannel: ChannelProfile | null;
  savedTopics: SavedTopicItem[];
  modelPreferences: ModelPreferences;
  onFallbackUsed: (meta: AiResultMeta) => void;
  onUnavailableModels: (models: UnavailableModelInfo[]) => void;
  onSaveTopic: (item: SavedTopicItem) => void;
  onUpdateStatus: (id: string, status: TopicStatus) => void;
  onDeleteTopic: (id: string) => void;
  onUseTopic: (title: string, platform: PlatformId) => void;
}

const STATUS_LABELS: Record<TopicStatus, string> = {
  todo: 'ยังไม่ทำ',
  in_progress: 'กำลังทำ',
  done: 'ทำแล้ว',
};

export function TopicBankView({
  aiMode,
  defaultPlatform,
  activeChannel,
  savedTopics,
  modelPreferences,
  onFallbackUsed,
  onUnavailableModels,
  onSaveTopic,
  onUpdateStatus,
  onDeleteTopic,
  onUseTopic,
}: TopicBankViewProps) {
  const [platform, setPlatform] = useState<PlatformId>(defaultPlatform);
  const [aiIdeas, setAiIdeas] = useState<TopicIdeaSuggestion[]>([]);
  const [isGenerating, setIsGenerating] = useState(false);
  const [liveStatus, setLiveStatus] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [geminiPromptText, setGeminiPromptText] = useState<string | null>(null);
  const [savedIdeaIndexes, setSavedIdeaIndexes] = useState<Record<number, boolean>>({});

  // เพิ่มหัวข้อเอง + กรองสถานะ
  const [manualTitle, setManualTitle] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | TopicStatus>('all');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleGenerateIdeas = async () => {
    setErrorMsg(null);
    setSavedIdeaIndexes({});

    if (aiMode === 'gemini_app') {
      const prompt = composeGeminiAppPrompt({
        systemInstruction: buildSystemInstruction(platform, activeChannel, []),
        userPrompt: buildTopicIdeasPrompt({
          platformId: platform,
          existingTopics: savedTopics.map((t) => t.title),
        }),
        outputSchema: TOPIC_IDEAS_JSON_SCHEMA,
      });
      setGeminiPromptText(prompt);
      return;
    }

    setGeminiPromptText(null);
    setIsGenerating(true);
    setLiveStatus(null);
    try {
      const { data } = await callAiEndpoint<{ ideas: TopicIdeaSuggestion[] }>(
        '/api/topic-ideas',
        {
          platform,
          channelProfile: activeChannel,
          existingTopics: savedTopics.map((t) => t.title),
        },
        {
          modelPreferences,
          onStatus: (msg) => setLiveStatus(msg),
          onFallbackUsed,
          onUnavailableModels,
        }
      );
      setAiIdeas(data?.ideas || []);
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : 'เกิดข้อผิดพลาดในการขอไอเดียหัวข้อ กรุณากด "ลองใหม่"'
      );
    } finally {
      setIsGenerating(false);
      setLiveStatus(null);
    }
  };

  const handleImportTopicIdeas = (rawText: string): GeminiAppImportOutcome => {
    const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
    if (parsed.ok === false) {
      return {
        status: 'parse_error',
        errorTitle: parsed.errorTitle,
        errorDetail: parsed.errorDetail,
        repairPrompt: parsed.repairPrompt,
      };
    }
    const check = validateTopicIdeasResult(parsed.data);
    if (check.ok === false) {
      return {
        status: 'missing_fields',
        missingLabels: check.missingLabels,
        followUpPrompt: geminiPromptText ?? undefined,
      };
    }
    setAiIdeas(check.data.ideas);
    setGeminiPromptText(null);
    return { status: 'success', notes: parsed.repairedNotes };
  };

  const handleSaveSuggestion = (idx: number, idea: TopicIdeaSuggestion) => {
    onSaveTopic({
      id: `tb_${Date.now()}_${idx}`,
      title: idea.title,
      platform,
      channelName: activeChannel?.channelName,
      reasonItWorks: idea.reasonItWorks,
      hookAngle: idea.hookAngle,
      status: 'todo',
      createdAt: new Date().toISOString(),
    });
    setSavedIdeaIndexes((prev) => ({ ...prev, [idx]: true }));
  };

  const handleAddManual = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = manualTitle.trim();
    if (!trimmed) return;
    onSaveTopic({
      id: `tb_${Date.now()}`,
      title: trimmed,
      platform,
      channelName: activeChannel?.channelName,
      reasonItWorks: 'เพิ่มหัวข้อด้วยตัวเอง',
      status: 'todo',
      createdAt: new Date().toISOString(),
    });
    setManualTitle('');
  };

  const filteredSaved = savedTopics.filter((item) =>
    statusFilter === 'all' ? true : item.status === statusFilter
  );

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-bold text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            คลังหัวข้อ (Topic Bank)
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            ให้ AI เสนอหัวข้อใหม่ 10 เรื่องตามสไตล์ช่อง{' '}
            <strong className="text-slate-200">{activeChannel?.channelName || 'ทั่วไป'}</strong> หรือเก็บหัวข้อไว้ทำทีหลัง
          </p>
        </div>
      </div>

      {/* ส่วนที่ 1: ให้ AI เสนอหัวข้อ 10 เรื่อง */}
      <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <span className="block text-sm font-medium text-slate-200">
              เลือกแพลตฟอร์มที่ต้องการไอเดียหัวข้อ
            </span>
            <div className="flex flex-wrap gap-2">
              {PLATFORMS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setPlatform(p.id)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap cursor-pointer ${
                    platform === p.id
                      ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                      : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={handleGenerateIdeas}
            disabled={isGenerating}
            className="inline-flex items-center justify-center gap-2 px-5 py-3 bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0E14] font-semibold text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start md:self-end"
          >
            {isGenerating ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>กำลังคิดหัวข้อ 10 เรื่อง...</span>
              </>
            ) : (
              <>
                <Sparkles className="w-4 h-4" />
                <span>
                  {aiMode === 'gemini_app'
                    ? 'สร้างพรอมต์เสนอหัวข้อ 10 เรื่อง'
                    : 'เสนอหัวข้อใหม่ 10 เรื่อง'}
                </span>
              </>
            )}
          </button>
        </div>

        {aiMode === 'gemini_app' && geminiPromptText && (
          <div className="pt-4 border-t border-slate-800">
            <GeminiAppPromptBox
              badge="โหมดใช้ Gemini แอพ (ไม่ใช้ API)"
              title="พรอมต์ขอไอเดียหัวข้อคลิปใหม่ 10 เรื่อง"
              subtitle="คัดลอกพรอมต์ไปวางใน Gemini แล้วนำคำตอบ JSON มาวางเพื่อแสดงรายการไอเดียทั้งหมด"
              promptText={geminiPromptText}
              importButtonLabel="นำเข้าไอเดีย 10 หัวข้อ"
              onImportRawText={handleImportTopicIdeas}
            />
          </div>
        )}

        {isGenerating && liveStatus && (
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
              onClick={handleGenerateIdeas}
              disabled={isGenerating}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ลองใหม่</span>
            </button>
          </div>
        )}

        {aiIdeas.length > 0 && (
          <div className="divide-y divide-slate-800/80 border-t border-slate-800 pt-2">
            {aiIdeas.map((idea, idx) => {
              const isSaved = Boolean(savedIdeaIndexes[idx]);
              return (
                <div
                  key={idx}
                  className="py-4 flex flex-col md:flex-row md:items-start justify-between gap-4"
                >
                  <div className="space-y-1.5 flex-1">
                    <div className="flex items-baseline gap-2.5">
                      <span className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <h3 className="text-base font-semibold text-slate-100">{idea.title}</h3>
                    </div>
                    <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                      <span className="text-slate-500">ทำไมน่าจะเวิร์ก: </span>
                      {idea.reasonItWorks}
                    </p>
                    <p className="text-xs text-amber-200/90">
                      <span className="text-slate-500">มุมเปิด Hook: </span>
                      “{idea.hookAngle}”
                    </p>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleSaveSuggestion(idx, idea)}
                      disabled={isSaved}
                      className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0B0E14] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                    >
                      {isSaved ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>เก็บแล้ว</span>
                        </>
                      ) : (
                        <>
                          <BookmarkPlus className="w-3.5 h-3.5 text-slate-400" />
                          <span>เก็บไว้ทำทีหลัง</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => onUseTopic(idea.title, platform)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                    >
                      <span>ใช้หัวข้อนี้</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* ส่วนที่ 2: รายการหัวข้อที่บันทึกไว้ */}
      <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-lg font-semibold text-slate-50 tabular-nums">
            หัวข้อที่เก็บไว้ ({savedTopics.length})
          </h2>

          <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#0B0E14] border border-slate-800 rounded-lg">
            {(['all', 'todo', 'in_progress', 'done'] as const).map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`px-3 py-1 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                  statusFilter === st
                    ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                    : 'text-slate-400 hover:text-slate-100'
                }`}
              >
                {st === 'all' ? 'ทั้งหมด' : STATUS_LABELS[st]}
              </button>
            ))}
          </div>
        </div>

        {/* เพิ่มหัวข้อเองแบบด่วน */}
        <form onSubmit={handleAddManual} className="flex flex-col sm:flex-row gap-2">
          <input
            type="text"
            value={manualTitle}
            onChange={(e) => setManualTitle(e.target.value)}
            placeholder="จดหัวข้อใหม่ที่นึกออกเก็บไว้ตรงนี้..."
            className="flex-1 bg-[#0B0E14] border border-slate-700 rounded-lg px-3.5 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 bg-[#1A202E] border border-slate-700 hover:bg-slate-800 text-slate-100 text-xs font-medium rounded-lg cursor-pointer whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>บันทึกหัวข้อ</span>
          </button>
        </form>

        {filteredSaved.length === 0 ? (
          <p className="text-sm text-slate-400 py-6 text-center">
            ยังไม่มีหัวข้อในหมวดนี้ กด “เสนอหัวข้อใหม่ 10 เรื่อง” ด้านบนหรือพิมพ์จดเก็บไว้ได้เลย
          </p>
        ) : (
          <div className="divide-y divide-slate-800/80">
            {filteredSaved.map((item) => {
              const pCfg = getPlatformConfig(item.platform);
              return (
                <div
                  key={item.id}
                  className="py-4 flex flex-col md:flex-row md:items-center justify-between gap-4"
                >
                  <div className="space-y-1 flex-1 min-w-0">
                    <h3 className="text-base font-medium text-slate-100">{item.title}</h3>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                      <span className="text-amber-300">{pCfg.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>{formatThaiDate(item.createdAt)}</span>
                      {item.reasonItWorks && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate max-w-md">{item.reasonItWorks}</span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <select
                      aria-label="สถานะหัวข้อ"
                      value={item.status}
                      onChange={(e) => onUpdateStatus(item.id, e.target.value as TopicStatus)}
                      className="bg-[#0B0E14] border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-200 focus:outline-none focus:border-amber-400 cursor-pointer"
                    >
                      <option value="todo">ยังไม่ทำ</option>
                      <option value="in_progress">กำลังทำ</option>
                      <option value="done">ทำแล้ว</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => onUseTopic(item.title, item.platform)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap"
                    >
                      <span>ใช้หัวข้อนี้</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>

                    {confirmDeleteId === item.id ? (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => {
                            onDeleteTopic(item.id);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2 py-1.5 text-xs bg-red-500/20 border border-red-500/40 text-red-200 rounded-lg cursor-pointer"
                        >
                          ลบ
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                        >
                          ยกเลิก
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(item.id)}
                        title="ลบหัวข้อ"
                        className="p-1.5 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-800 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
