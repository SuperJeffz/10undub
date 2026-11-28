import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Clock,
  Copy,
  ExternalLink,
  RefreshCw,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';

export type GeminiAppImportOutcome =
  | {
      status: 'success';
      notes?: string[];
    }
  | {
      status: 'parse_error';
      errorTitle: string;
      errorDetail: string;
      repairPrompt: string;
    }
  | {
      status: 'missing_fields';
      missingLabels: string[];
      followUpPrompt?: string;
      followUpLabel?: string;
      savedPartialNotice?: string;
    };

interface GeminiAppPromptBoxProps {
  badge?: string;
  title: string;
  subtitle?: string;
  promptText: string;
  importButtonLabel?: string;
  onImportRawText: (rawText: string) => GeminiAppImportOutcome;
}

export function GeminiAppPromptBox({
  badge,
  title,
  subtitle,
  promptText,
  importButtonLabel = 'นำเข้า',
  onImportRawText,
}: GeminiAppPromptBoxProps) {
  const [activePrompt, setActivePrompt] = useState(promptText);
  const [promptModeNotice, setPromptModeNotice] = useState<string | null>(null);
  const [pastedText, setPastedText] = useState('');
  const [copiedPrompt, setCopiedPrompt] = useState(false);
  const [copiedRepair, setCopiedRepair] = useState(false);
  const [promptCopyFailed, setPromptCopyFailed] = useState(false);
  const [repairCopyFailed, setRepairCopyFailed] = useState(false);

  // สถานะรอคำตอบจากแท็บ Gemini และการตรวจจับเมื่อผู้ใช้สลับแท็บกลับมา
  const [waitingForGemini, setWaitingForGemini] = useState(false);
  const [returnedFromGemini, setReturnedFromGemini] = useState(false);
  const [isReadingClipboard, setIsReadingClipboard] = useState(false);
  const [clipboardReadNotice, setClipboardReadNotice] = useState<{
    kind: 'permission' | 'empty';
    message: string;
  } | null>(null);

  const [outcome, setOutcome] = useState<GeminiAppImportOutcome | null>(null);

  const promptTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const promptFallbackRef = useRef<HTMLTextAreaElement | null>(null);
  const pasteTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const repairTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  useEffect(() => {
    setActivePrompt(promptText);
    setPromptModeNotice(null);
    setPastedText('');
    setCopiedPrompt(false);
    setCopiedRepair(false);
    setPromptCopyFailed(false);
    setRepairCopyFailed(false);
    setWaitingForGemini(false);
    setReturnedFromGemini(false);
    setIsReadingClipboard(false);
    setClipboardReadNotice(null);
    setOutcome(null);
  }, [promptText]);

  // ตรวจจับการสลับแท็บ/หน้าต่างกลับมาเพื่อแสดงปุ่มใหญ่ "วางคำตอบจากคลิปบอร์ด" (ห้ามอ่านคลิปบอร์ดเองโดยผู้ใช้ไม่ได้กด)
  useEffect(() => {
    if (!waitingForGemini) return;

    const markReturned = () => {
      setReturnedFromGemini(true);
    };

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        markReturned();
      }
    };

    window.addEventListener('focus', markReturned);
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => {
      window.removeEventListener('focus', markReturned);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [waitingForGemini]);

  const tryWriteClipboard = useCallback(async (text: string): Promise<boolean> => {
    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.writeText !== 'function'
    ) {
      return false;
    }
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }, []);

  const focusAndSelect = (el: HTMLTextAreaElement | null) => {
    if (!el) return;
    window.requestAnimationFrame(() => {
      el.focus();
      el.select();
    });
  };

  const handleCopyAndOpenGemini = async () => {
    setClipboardReadNotice(null);
    const ok = await tryWriteClipboard(activePrompt);
    if (ok) {
      setCopiedPrompt(true);
      setPromptCopyFailed(false);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } else {
      setPromptCopyFailed(true);
      setTimeout(() => focusAndSelect(promptFallbackRef.current ?? promptTextareaRef.current), 0);
    }
    setWaitingForGemini(true);
    setReturnedFromGemini(false);
  };

  const handleCopyPromptOnly = async () => {
    setClipboardReadNotice(null);
    const ok = await tryWriteClipboard(activePrompt);
    if (ok) {
      setCopiedPrompt(true);
      setPromptCopyFailed(false);
      setTimeout(() => setCopiedPrompt(false), 2500);
    } else {
      setPromptCopyFailed(true);
      setTimeout(() => focusAndSelect(promptFallbackRef.current ?? promptTextareaRef.current), 0);
    }
    setWaitingForGemini(true);
    setReturnedFromGemini(false);
  };

  const handleCopyRepairPrompt = async (text: string, alsoWaitReturn = false) => {
    const ok = await tryWriteClipboard(text);
    if (ok) {
      setCopiedRepair(true);
      setRepairCopyFailed(false);
      setTimeout(() => setCopiedRepair(false), 2500);
    } else {
      setRepairCopyFailed(true);
      setTimeout(() => focusAndSelect(repairTextareaRef.current), 0);
    }
    if (alsoWaitReturn) {
      setClipboardReadNotice(null);
      setWaitingForGemini(true);
      setReturnedFromGemini(false);
    }
  };

  const runImportText = useCallback(
    (rawText: string) => {
      const result = onImportRawText(rawText);
      setOutcome(result);
      if (result.status === 'success') {
        setWaitingForGemini(false);
        setReturnedFromGemini(false);
        setClipboardReadNotice(null);
      }
      return result;
    },
    [onImportRawText]
  );

  // อ่านคลิปบอร์ดเมื่อผู้ใช้กดปุ่มเองเท่านั้น (ห้ามเรียกอัตโนมัติใน listener)
  const handlePasteFromClipboardAndImport = async () => {
    setClipboardReadNotice(null);
    setOutcome(null);

    if (
      typeof navigator === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.readText !== 'function'
    ) {
      setClipboardReadNotice({
        kind: 'permission',
        message:
          'เบราว์เซอร์นี้ไม่รองรับการอ่านคลิปบอร์ดอัตโนมัติ (ต้องใช้เบราว์เซอร์ที่รองรับ Clipboard API บน HTTPS) — กรุณากด Ctrl+V (หรือ Cmd+V บน Mac) วางคำตอบลงในช่องด้านล่างนี้ได้เลย',
      });
      focusAndSelect(pasteTextareaRef.current);
      return;
    }

    setIsReadingClipboard(true);
    try {
      const clipText = await navigator.clipboard.readText();
      if (!clipText || !clipText.trim()) {
        setClipboardReadNotice({
          kind: 'empty',
          message:
            'คลิปบอร์ดยังว่างอยู่ — กรุณากลับไปกดปุ่มคัดลอกคำตอบใน Gemini แล้วลองกดวางอีกครั้ง หรือกด Ctrl+V วางลงในช่องด้านล่าง',
        });
        focusAndSelect(pasteTextareaRef.current);
        return;
      }

      setPastedText(clipText);
      runImportText(clipText);
    } catch {
      setClipboardReadNotice({
        kind: 'permission',
        message:
          'เบราว์เซอร์ไม่อนุญาตให้อ่านคลิปบอร์ดอัตโนมัติ (ต้องกด "อนุญาต / Allow" การเข้าถึงคลิปบอร์ดในป๊อปอัปเบราว์เซอร์ หรือกดไอคอนรูปกุญแจ/ตั้งค่าข้างแถบ URL เพื่อเปิดสิทธิ์ Clipboard) — กด Ctrl+V (หรือ Cmd+V บน Mac) วางคำตอบในช่องด้านล่างนี้ได้ทันที',
      });
      focusAndSelect(pasteTextareaRef.current);
    } finally {
      setIsReadingClipboard(false);
    }
  };

  const handleImportClick = () => {
    setClipboardReadNotice(null);
    runImportText(pastedText);
  };

  const handleSwitchToFollowUp = (followUpPrompt: string, label?: string) => {
    setActivePrompt(followUpPrompt);
    setPromptModeNotice(
      label || 'สลับเป็นพรอมต์ขอส่งใหม่เฉพาะส่วนที่ยังขาดแล้ว — กด "คัดลอกพรอมต์ + เปิด Gemini" เพื่อส่งต่อในแชทเดิมได้เลย'
    );
    setPastedText('');
    setOutcome(null);
    setPromptCopyFailed(false);
    setClipboardReadNotice(null);
    setWaitingForGemini(false);
    setReturnedFromGemini(false);
  };

  return (
    <div className="space-y-5">
      <div className="space-y-1.5">
        {badge && (
          <span className="inline-flex items-center gap-1.5 text-xs font-mono font-semibold text-amber-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>{badge}</span>
          </span>
        )}
        <h3
          className="text-lg font-semibold text-slate-50"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          {title}
        </h3>
        {subtitle && <p className="text-xs sm:text-sm text-slate-400 leading-relaxed">{subtitle}</p>}
      </div>

      {promptModeNotice && (
        <div className="p-3 rounded-lg bg-sky-500/10 border border-sky-500/30 text-xs sm:text-sm text-sky-200">
          {promptModeNotice}
        </div>
      )}

      {/* ส่วนที่ 1: คัดลอกพรอมต์ + เปิด Gemini ในคลิกเดียว */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label className="text-xs sm:text-sm font-medium text-slate-200">
            1) ส่งพรอมต์ไปที่ Gemini แอพ
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href="https://gemini.google.com/app"
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                void handleCopyAndOpenGemini();
              }}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg transition-colors whitespace-nowrap"
            >
              {copiedPrompt ? (
                <>
                  <Check className="w-3.5 h-3.5" />
                  <span>คัดลอกแล้ว · เปิด Gemini</span>
                </>
              ) : (
                <>
                  <ExternalLink className="w-3.5 h-3.5" />
                  <span>คัดลอกพรอมต์ + เปิด Gemini</span>
                </>
              )}
            </a>

            <button
              type="button"
              onClick={() => {
                void handleCopyPromptOnly();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#0B0E14] border border-slate-700 hover:border-amber-400/60 text-slate-200 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Copy className="w-3.5 h-3.5 text-amber-400" />
              <span>คัดลอกอย่างเดียว</span>
            </button>
          </div>
        </div>

        {/* กรณีเบราว์เซอร์บล็อกการคัดลอกอัตโนมัติ -> กล่องพรอมต์เลือกข้อความทั้งหมดไว้ให้กด Ctrl+C เอง */}
        {promptCopyFailed && (
          <div
            role="alert"
            className="p-3 rounded-lg bg-amber-500/15 border border-amber-400/50 space-y-2 text-xs"
          >
            <div className="flex items-center justify-between gap-2 text-amber-200 font-semibold">
              <span>
                เบราว์เซอร์ไม่อนุญาตให้คัดลอกอัตโนมัติ — เลือกข้อความทั้งหมดให้แล้ว กด Ctrl+C (หรือ Cmd+C) แล้วนำไปวางในแท็บ Gemini ได้เลย
              </span>
              <button
                type="button"
                onClick={() => setPromptCopyFailed(false)}
                className="text-amber-300 underline cursor-pointer shrink-0"
              >
                ปิด
              </button>
            </div>
            <textarea
              ref={promptFallbackRef}
              readOnly
              rows={4}
              value={activePrompt}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
              aria-label="กล่องพรอมต์สำรองที่เลือกข้อความทั้งหมดไว้ให้คัดลอก"
              className="w-full bg-[#0B0E14] border border-amber-400/60 rounded-lg p-2.5 text-xs font-mono text-slate-100 focus:outline-none"
            />
          </div>
        )}

        <textarea
          ref={promptTextareaRef}
          readOnly
          rows={7}
          value={activePrompt}
          onFocus={(e) => e.currentTarget.select()}
          aria-label="พรอมต์สำหรับนำไปวางใน Gemini แอพ"
          className="w-full bg-[#0B0E14] border border-slate-700/90 rounded-lg px-3.5 py-2.5 text-xs font-mono text-slate-200 leading-relaxed focus:outline-none focus:border-amber-400"
        />
      </div>

      {/* แถบสถานะรอคำตอบจาก Gemini และปุ่มใหญ่ "วางคำตอบจากคลิปบอร์ด" เมื่อสลับแท็บกลับมา */}
      {waitingForGemini && (
        <div
          className={`rounded-xl border p-4 space-y-3 transition-colors ${
            returnedFromGemini
              ? 'bg-amber-400/12 border-amber-400/60'
              : 'bg-sky-500/10 border-sky-500/35'
          }`}
        >
          <div className="flex items-start gap-2.5">
            <Clock
              className={`w-4 h-4 shrink-0 mt-0.5 ${
                returnedFromGemini ? 'text-amber-300' : 'text-sky-300 animate-pulse'
              }`}
            />
            <div className="space-y-1 flex-1 min-w-0">
              <p
                className={`text-xs sm:text-sm font-semibold ${
                  returnedFromGemini ? 'text-amber-200' : 'text-sky-100'
                }`}
              >
                {returnedFromGemini
                  ? 'กลับมาที่ Hook Master แล้ว — กดปุ่มด้านล่างเพื่อวางคำตอบจาก Gemini ได้เลย'
                  : 'รอคำตอบจาก Gemini… พอได้คำตอบแล้วกดปุ่มคัดลอกใน Gemini แล้วกลับมาที่แท็บนี้'}
              </p>
              {!returnedFromGemini && (
                <p className="text-xs text-slate-300">
                  เมื่อสลับกลับมาที่แท็บนี้ ระบบจะแสดงปุ่มใหญ่สำหรับวางคำตอบจากคลิปบอร์ดให้อัตโนมัติ (หรือถ้าใช้สองหน้าจอคู่กัน สามารถกดวางได้เลย)
                </p>
              )}
            </div>
          </div>

          {returnedFromGemini ? (
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                disabled={isReadingClipboard}
                onClick={() => {
                  void handlePasteFromClipboardAndImport();
                }}
                className="w-full sm:w-auto inline-flex items-center justify-center gap-2.5 px-6 py-3.5 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] font-bold text-sm sm:text-base rounded-xl shadow-lg shadow-amber-500/10 transition-colors cursor-pointer disabled:opacity-60"
              >
                <ClipboardPaste className="w-5 h-5" />
                <span>
                  {isReadingClipboard ? 'กำลังอ่านคลิปบอร์ด...' : 'วางคำตอบจากคลิปบอร์ด'}
                </span>
              </button>
              <span className="text-xs text-slate-400">
                กดครั้งเดียวเพื่อนำเข้าและแสดงผลในแท็บทันที
              </span>
            </div>
          ) : (
            <div>
              <button
                type="button"
                disabled={isReadingClipboard}
                onClick={() => {
                  void handlePasteFromClipboardAndImport();
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0E14] border border-sky-400/40 hover:border-amber-400/60 text-sky-200 rounded-lg transition-colors cursor-pointer"
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>วางคำตอบจากคลิปบอร์ดเลย</span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* แจ้งเตือนสิทธิ์คลิปบอร์ดเมื่อกดวางแล้วเบราว์เซอร์ไม่อนุญาตหรือคลิปบอร์ดว่าง */}
      {clipboardReadNotice && (
        <div
          role="alert"
          className="p-3.5 rounded-xl bg-amber-500/12 border border-amber-400/50 flex items-start gap-2.5 text-xs sm:text-sm text-amber-100"
        >
          <AlertTriangle className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" />
          <p className="leading-relaxed">{clipboardReadNotice.message}</p>
        </div>
      )}

      {/* ส่วนที่ 2: ช่องวางคำตอบและปุ่มนำเข้า (รองรับทั้งกดปุ่มวางจากคลิปบอร์ดและ Ctrl+V เอง) */}
      <div className="space-y-2.5 pt-2 border-t border-slate-800">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <label
            htmlFor="gemini-paste-response"
            className="block text-xs sm:text-sm font-medium text-slate-200"
          >
            2) วางคำตอบจาก Gemini แล้วนำเข้า
          </label>

          {!waitingForGemini && (
            <button
              type="button"
              disabled={isReadingClipboard}
              onClick={() => {
                void handlePasteFromClipboardAndImport();
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0E14] border border-slate-700 hover:border-amber-400/60 text-amber-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <ClipboardPaste className="w-3.5 h-3.5" />
              <span>วางคำตอบจากคลิปบอร์ด</span>
            </button>
          )}
        </div>

        <textarea
          ref={pasteTextareaRef}
          id="gemini-paste-response"
          rows={6}
          value={pastedText}
          onChange={(e) => {
            setPastedText(e.target.value);
            if (outcome) setOutcome(null);
          }}
          placeholder="กดปุ่ม 'วางคำตอบจากคลิปบอร์ด' ด้านบน หรือกด Ctrl+V / Cmd+V วางคำตอบจาก Gemini ที่นี่ได้เลย"
          className={`w-full bg-[#0B0E14] border rounded-lg px-3.5 py-2.5 text-xs sm:text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none transition-colors ${
            clipboardReadNotice
              ? 'border-amber-400 ring-2 ring-amber-400/30'
              : 'border-slate-700 focus:border-amber-400'
          }`}
        />

        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={handleImportClick}
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] font-semibold text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <ClipboardPaste className="w-4 h-4" />
            <span>{importButtonLabel}</span>
          </button>

          {pastedText && (
            <button
              type="button"
              onClick={() => {
                setPastedText('');
                setOutcome(null);
                setClipboardReadNotice(null);
              }}
              className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4 cursor-pointer"
            >
              ล้างข้อความที่วาง
            </button>
          )}
        </div>
      </div>

      {/* แสดงผลความผิดพลาด + พรอมต์ขอส่งใหม่ หรือรายการส่วนที่ขาด */}
      {outcome?.status === 'parse_error' && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-red-500/10 border border-red-500/40 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h4 className="text-sm font-semibold text-red-200">{outcome.errorTitle}</h4>
              <p className="text-xs text-red-100/90 leading-relaxed">{outcome.errorDetail}</p>
            </div>
          </div>

          <div className="bg-[#0B0E14] border border-red-500/30 rounded-lg p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <Wrench className="w-3.5 h-3.5" />
                <span>พรอมต์ขอส่งใหม่ (คัดลอกไปบอก Gemini ในแชทเดิม)</span>
              </span>
              <div className="flex flex-wrap items-center gap-2">
                <a
                  href="https://gemini.google.com/app"
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={() => {
                    void handleCopyRepairPrompt(outcome.repairPrompt, true);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-md whitespace-nowrap"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>คัดลอกพรอมต์ขอส่งใหม่ + เปิด Gemini</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    void handleCopyRepairPrompt(outcome.repairPrompt, false);
                  }}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#131722] border border-slate-700 hover:border-amber-400/50 text-slate-200 rounded-md cursor-pointer whitespace-nowrap"
                >
                  {copiedRepair ? (
                    <>
                      <Check className="w-3 h-3 text-emerald-400" />
                      <span>คัดลอกแล้ว</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3 h-3" />
                      <span>คัดลอกอย่างเดียว</span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {repairCopyFailed && (
              <p className="text-xs text-amber-200">
                เบราว์เซอร์บล็อกการคัดลอกอัตโนมัติ — เลือกข้อความพรอมต์ขอส่งใหม่ด้านล่างไว้ให้แล้ว กด Ctrl+C / Cmd+C ได้เลย
              </p>
            )}

            <textarea
              ref={repairTextareaRef}
              readOnly
              rows={3}
              value={outcome.repairPrompt}
              onFocus={(e) => e.currentTarget.select()}
              onClick={(e) => e.currentTarget.select()}
              aria-label="พรอมต์ขอส่งใหม่สำหรับบอก Gemini"
              className="w-full bg-[#131722] border border-slate-800 rounded p-2 text-xs font-mono text-slate-200 leading-relaxed focus:outline-none focus:border-amber-400"
            />
          </div>
        </div>
      )}

      {outcome?.status === 'missing_fields' && (
        <div
          role="alert"
          className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-3"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1.5">
              <h4 className="text-sm font-semibold text-amber-200">
                ข้อมูลบางส่วนยังไม่ครบ ({outcome.missingLabels.length} รายการ)
              </h4>
              {outcome.savedPartialNotice && (
                <p className="text-xs text-emerald-300">{outcome.savedPartialNotice}</p>
              )}
              <ul className="list-disc list-inside text-xs text-amber-100/90 space-y-0.5">
                {outcome.missingLabels.map((label) => (
                  <li key={label}>{label}</li>
                ))}
              </ul>
            </div>
          </div>

          {outcome.followUpPrompt && (
            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() =>
                  handleSwitchToFollowUp(outcome.followUpPrompt!, outcome.followUpLabel)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>สร้างพรอมต์ขอส่งใหม่ (เฉพาะส่วนที่ขาด)</span>
              </button>
            </div>
          )}
        </div>
      )}

      {outcome?.status === 'success' && (
        <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-200 space-y-1">
          <div className="font-semibold flex items-center gap-1.5">
            <Check className="w-4 h-4 text-emerald-400" />
            <span>นำเข้าข้อมูลเรียบร้อยแล้ว</span>
          </div>
          {outcome.notes && outcome.notes.length > 0 && (
            <p className="text-emerald-200/80">หมายเหตุ: {outcome.notes.join(' · ')}</p>
          )}
        </div>
      )}
    </div>
  );
}

interface GeminiAppPromptModalProps {
  isOpen: boolean;
  badge?: string;
  title: string;
  subtitle?: string;
  promptText: string;
  importButtonLabel?: string;
  onImportRawText: (rawText: string) => GeminiAppImportOutcome;
  onClose: () => void;
}

export function GeminiAppPromptModal({
  isOpen,
  badge,
  title,
  subtitle,
  promptText,
  importButtonLabel,
  onImportRawText,
  onClose,
}: GeminiAppPromptModalProps) {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-xs flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div className="w-full max-w-3xl bg-[#131722] border border-slate-700 rounded-xl shadow-2xl my-8 overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-5 py-4 border-b border-slate-800 bg-[#0B0E14]/60">
          <span className="text-xs font-mono font-semibold text-amber-300">
            โหมดใช้ Gemini แอพ (คัดลอกไปวาง — ไม่ใช้ API)
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่าง"
            className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 max-h-[82vh] overflow-y-auto">
          <GeminiAppPromptBox
            badge={badge}
            title={title}
            subtitle={subtitle}
            promptText={promptText}
            importButtonLabel={importButtonLabel}
            onImportRawText={onImportRawText}
          />
        </div>
      </div>
    </div>
  );
}
