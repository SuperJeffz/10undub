import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  Check,
  ClipboardPaste,
  Copy,
  Cpu,
  Info,
  RotateCcw,
  Save,
  Trash2,
} from 'lucide-react';
import {
  AVAILABLE_GEMINI_MODELS,
  DEFAULT_MODEL_PREFERENCES,
  MODEL_CONFIG_VERSION,
  isValidAvailableModelId,
} from '../config/models';
import type { AiExecutionMode, AppSettings } from '../types';
import { formatThaiDate } from '../utils/exportFormatter';

interface SettingsViewProps {
  settings: AppSettings;
  onSaveSettings: (next: AppSettings) => void;
  onClearUnavailableModels: () => void;
  onBack: () => void;
}

export function SettingsView({
  settings,
  onSaveSettings,
  onClearUnavailableModels,
  onBack,
}: SettingsViewProps) {
  const [aiMode, setAiMode] = useState<AiExecutionMode>(
    settings.aiMode === 'api' ? 'api' : 'gemini_app'
  );
  const [clientId, setClientId] = useState(settings.customClientId);
  const [folderName, setFolderName] = useState(settings.folderName);
  const [primaryModel, setPrimaryModel] = useState(
    isValidAvailableModelId(settings.primaryModel)
      ? settings.primaryModel
      : DEFAULT_MODEL_PREFERENCES.primaryModel
  );
  const [fallbackModel1, setFallbackModel1] = useState(
    isValidAvailableModelId(settings.fallbackModel1)
      ? settings.fallbackModel1
      : DEFAULT_MODEL_PREFERENCES.fallbackModel1
  );
  const [fallbackModel2, setFallbackModel2] = useState(
    isValidAvailableModelId(settings.fallbackModel2)
      ? settings.fallbackModel2
      : DEFAULT_MODEL_PREFERENCES.fallbackModel2
  );
  const [fallbackModel3, setFallbackModel3] = useState(
    isValidAvailableModelId(settings.fallbackModel3)
      ? settings.fallbackModel3
      : DEFAULT_MODEL_PREFERENCES.fallbackModel3
  );
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  useEffect(() => {
    setAiMode(settings.aiMode === 'api' ? 'api' : 'gemini_app');
  }, [settings.aiMode]);

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : '';
  const unavailableModels = settings.unavailableModels ?? [];

  const handleCopyOrigin = async () => {
    if (!currentOrigin) return;
    await navigator.clipboard.writeText(currentOrigin);
    setCopiedOrigin(true);
    setTimeout(() => setCopiedOrigin(false), 2000);
  };

  const handleResetModels = () => {
    setPrimaryModel(DEFAULT_MODEL_PREFERENCES.primaryModel);
    setFallbackModel1(DEFAULT_MODEL_PREFERENCES.fallbackModel1);
    setFallbackModel2(DEFAULT_MODEL_PREFERENCES.fallbackModel2);
    setFallbackModel3(DEFAULT_MODEL_PREFERENCES.fallbackModel3);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    onSaveSettings({
      ...settings,
      aiMode,
      modelConfigVersion: MODEL_CONFIG_VERSION,
      customClientId: clientId.trim(),
      folderName: folderName.trim() || 'Hook Master Scripts',
      primaryModel,
      fallbackModel1,
      fallbackModel2,
      fallbackModel3,
    });
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 2500);
  };

  return (
    <section className="max-w-3xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="flex items-center justify-between gap-4 mb-6">
        <div>
          <h1
            className="text-2xl font-bold text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ตั้งค่าแอพ โมเดล AI และ Google Drive
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            เลือกโมเดลหลัก/สำรองสำหรับคิดงาน พร้อมกำหนดโฟลเดอร์ Google Drive (เก็บค่าไว้ในเบราว์เซอร์ของคุณเท่านั้น)
          </p>
        </div>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 text-sm font-medium text-slate-300 bg-[#131722] border border-slate-700 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap shrink-0"
        >
          กลับหน้าหลัก
        </button>
      </div>

      <form
        onSubmit={handleSubmit}
        className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-8 space-y-7"
      >
        {/* สวิตช์เลือกโหมด AI */}
        <div className="space-y-3 pb-6 border-b border-slate-800/80">
          <div className="flex items-center gap-2 text-slate-100 font-semibold text-base">
            <ClipboardPaste className="w-4 h-4 text-amber-400 shrink-0" />
            <span>โหมดการใช้งาน AI</span>
          </div>

          <div className="grid sm:grid-cols-2 gap-3">
            <button
              type="button"
              onClick={() => setAiMode('api')}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                aiMode === 'api'
                  ? 'bg-amber-400/10 border-amber-400 text-slate-50'
                  : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="text-sm font-semibold text-amber-300">ใช้ API</div>
              <p className="text-xs text-slate-400 leading-relaxed">
                เรียก Gemini API อัตโนมัติในคลิกเดียว (ต้องมี GEMINI_API_KEY ในระบบ)
              </p>
            </button>

            <button
              type="button"
              onClick={() => setAiMode('gemini_app')}
              className={`text-left p-4 rounded-xl border transition-colors cursor-pointer space-y-1 ${
                aiMode === 'gemini_app'
                  ? 'bg-amber-400/10 border-amber-400 text-slate-50'
                  : 'bg-[#0B0E14] border-slate-800 text-slate-300 hover:border-slate-700'
              }`}
            >
              <div className="text-sm font-semibold text-amber-300">
                ใช้ Gemini แอพ (คัดลอกไปวาง)
              </div>
              <p className="text-xs text-slate-400 leading-relaxed">
                ไม่เรียก API เลยแม้แต่ครั้งเดียว ใช้งานได้โดยไม่ต้องมี API key โดยคัดลอกพรอมต์ไปวางใน gemini.google.com/app แล้วนำผลลัพธ์กลับมาวาง
              </p>
            </button>
          </div>
        </div>

        {/* ส่วนตั้งค่าโมเดล AI (Gemini) */}
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-slate-100 font-semibold text-base">
              <Cpu className="w-4 h-4 text-amber-400 shrink-0" />
              <span>เลือกโมเดล AI (สำหรับโหมดใช้ API)</span>
            </div>
            <button
              type="button"
              onClick={handleResetModels}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-slate-300 bg-[#0B0E14] border border-slate-700 rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3 h-3" />
              <span>รีเซ็ตเป็นค่าเริ่มต้น</span>
            </button>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            ทุกคำขอตั้งเวลาสูงสุด 120+ วินาที และแยกสร้างทีละส่วนย่อย หากพบ 503 / 429 / UNAVAILABLE หรือ Deadline expired ระบบจะลองใหม่อัตโนมัติสูงสุด 3 ครั้ง (รอ 2, 5, 10 วินาที) แล้วสลับไปโมเดลสำรองถัดไปทันที (หรือข้ามทันทีเมื่อพบ 404)
          </p>

          {unavailableModels.length > 0 && (
            <div className="p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-amber-200">
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                  <span>ตรวจพบโมเดลที่ไม่พร้อมใช้งานในระบบ (404 / model not found)</span>
                </div>
                <button
                  type="button"
                  onClick={onClearUnavailableModels}
                  className="inline-flex items-center gap-1 px-2.5 py-1 text-xs text-amber-200 hover:text-amber-100 bg-[#0B0E14]/60 border border-amber-500/30 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <Trash2 className="w-3 h-3" />
                  <span>ล้างการแจ้งเตือน</span>
                </button>
              </div>
              <ul className="space-y-1.5 text-xs text-amber-100/90">
                {unavailableModels.map((item) => (
                  <li
                    key={item.model}
                    className="flex flex-wrap items-center justify-between gap-2 bg-[#0B0E14]/60 rounded-lg px-3 py-2 border border-amber-500/20"
                  >
                    <div>
                      <code className="font-mono font-semibold text-amber-300">{item.model}</code>
                      <span className="text-slate-300 ml-2">— {item.reason}</span>
                    </div>
                    <span className="text-[11px] text-slate-400 tabular-nums">
                      ตรวจพบเมื่อ {formatThaiDate(item.detectedAt)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="primary-model"
                className="block text-xs font-medium text-slate-200 mb-1.5"
              >
                1. โมเดลหลัก (Primary)
              </label>
              <select
                id="primary-model"
                value={primaryModel}
                onChange={(e) => setPrimaryModel(e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-amber-300 focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                {AVAILABLE_GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fallback-model-1"
                className="block text-xs font-medium text-slate-200 mb-1.5"
              >
                2. โมเดลสำรองอันดับ 1
              </label>
              <select
                id="fallback-model-1"
                value={fallbackModel1}
                onChange={(e) => setFallbackModel1(e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                {AVAILABLE_GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fallback-model-2"
                className="block text-xs font-medium text-slate-200 mb-1.5"
              >
                3. โมเดลสำรองอันดับ 2
              </label>
              <select
                id="fallback-model-2"
                value={fallbackModel2}
                onChange={(e) => setFallbackModel2(e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                {AVAILABLE_GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label
                htmlFor="fallback-model-3"
                className="block text-xs font-medium text-slate-200 mb-1.5"
              >
                4. โมเดลสำรองลำดับสุดท้าย
              </label>
              <select
                id="fallback-model-3"
                value={fallbackModel3}
                onChange={(e) => setFallbackModel3(e.target.value)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2.5 text-sm font-mono text-slate-100 focus:outline-none focus:border-amber-400 cursor-pointer"
              >
                {AVAILABLE_GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.id}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="bg-[#0B0E14] border border-slate-800/80 rounded-lg p-3.5 space-y-1.5 text-xs text-slate-400">
            {AVAILABLE_GEMINI_MODELS.map((m) => {
              const isUnavailable = unavailableModels.some((u) => u.model === m.id);
              return (
                <div key={m.id} className="flex flex-wrap items-baseline gap-2">
                  <code className="font-mono text-slate-200 font-semibold">{m.id}</code>
                  <span>— {m.description}</span>
                  {isUnavailable && (
                    <span className="text-red-300 font-medium">(เคยตอบ 404 ไม่พบโมเดล)</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* ส่วนตั้งค่า Google Drive */}
        <div className="border-t border-slate-800/80 pt-6">
          <label
            htmlFor="folder-name"
            className="block text-sm font-medium text-slate-200 mb-2"
          >
            ชื่อโฟลเดอร์ใน Google Drive
          </label>
          <input
            id="folder-name"
            type="text"
            value={folderName}
            onChange={(e) => setFolderName(e.target.value)}
            placeholder="Hook Master Scripts"
            className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
          <p className="text-xs text-slate-400 mt-1.5">
            หากยังไม่มีโฟลเดอร์ชื่อนี้ใน Google Drive แอพจะสร้างให้ใหม่โดยอัตโนมัติ (ค่าเริ่มต้น: Hook Master Scripts)
          </p>
        </div>

        <div className="border-t border-slate-800/80 pt-6">
          <label
            htmlFor="oauth-client-id"
            className="block text-sm font-medium text-slate-200 mb-2"
          >
            Google OAuth Client ID (ไม่บังคับ — ใช้เมื่อต้องการใช้ Client ID ของคุณเอง)
          </label>
          <input
            id="oauth-client-id"
            type="text"
            value={clientId}
            onChange={(e) => setClientId(e.target.value)}
            placeholder="xxxxxxxxxxxx-xxxxxxxxxxxxxxxxxxxxxxxxxxxxxxxx.apps.googleusercontent.com"
            className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-4 py-2.5 text-sm font-mono text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-400"
          />
          <p className="text-xs text-slate-400 mt-1.5">
            หากเว้นว่างไว้ แอพจะใช้ระบบเชื่อมต่อ Google มาตรฐานให้ทันทีโดยไม่ต้องตั้งค่าเพิ่ม แต่ถ้าใส่ Client ID ของคุณเอง แอพจะใช้ Google Identity Services ขอสิทธิ์เฉพาะ scope{' '}
            <code className="font-mono text-slate-300">https://www.googleapis.com/auth/drive.file</code> เท่านั้น
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-2">
          <button
            type="submit"
            className="inline-flex items-center gap-2 px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] font-semibold text-sm rounded-lg transition-colors cursor-pointer whitespace-nowrap"
          >
            <Save className="w-4 h-4" />
            <span>บันทึกการตั้งค่า</span>
          </button>

          {savedNotice && (
            <span className="inline-flex items-center gap-1.5 text-sm text-emerald-400 font-medium">
              <Check className="w-4 h-4" />
              <span>บันทึกเรียบร้อยแล้ว</span>
            </span>
          )}
        </div>
      </form>

      {/* คู่มือวิธีสร้าง Client ID */}
      <div className="mt-6 bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7 space-y-4">
        <div className="flex items-center gap-2 text-slate-100 font-semibold text-base">
          <Info className="w-4 h-4 text-amber-400 shrink-0" />
          <span>วิธีสร้าง Google OAuth Client ID ของคุณเอง</span>
        </div>

        <ol className="list-decimal list-inside space-y-2.5 text-sm text-slate-300 leading-relaxed">
          <li>
            ไปที่{' '}
            <span className="font-medium text-slate-100">
              Google Cloud Console → APIs &amp; Services → Library
            </span>{' '}
            แล้วค้นหาและกด Enable <strong className="text-slate-100">Google Drive API</strong>
          </li>
          <li>
            ไปที่เมนู{' '}
            <span className="font-medium text-slate-100">
              APIs &amp; Services → Credentials → Create Credentials → OAuth client ID
            </span>
          </li>
          <li>
            เลือก Application type เป็น <strong className="text-slate-100">Web application</strong>
          </li>
          <li>
            ในช่อง <strong className="text-slate-100">Authorized JavaScript origins</strong> ให้เพิ่ม URL ของแอพนี้ลงไป:
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <code className="px-3 py-1.5 bg-[#0B0E14] border border-slate-700 rounded-md font-mono text-xs text-amber-300 break-all">
                {currentOrigin}
              </code>
              <button
                type="button"
                onClick={handleCopyOrigin}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap"
              >
                {copiedOrigin ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>คัดลอกแล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอก URL</span>
                  </>
                )}
              </button>
            </div>
          </li>
          <li>
            กดสร้าง แล้วคัดลอก <strong className="text-slate-100">Client ID</strong> มาวางในช่องด้านบน จากนั้นกดบันทึกการตั้งค่า
          </li>
        </ol>
      </div>
    </section>
  );
}
