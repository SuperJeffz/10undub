import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Image as ImageIcon,
  Loader2,
  Plus,
  RefreshCw,
  ThumbsDown,
  ThumbsUp,
  UploadCloud,
  X,
} from 'lucide-react';
import {
  getPlatformConfig,
  type ABTestPair,
  type HookIdea,
  type RegenerateSectionKey,
  type SavedProject,
  type VideoBible,
  type VideoSegmentPrompt,
} from '../types';
import {
  buildAllImagePromptsText,
  buildEditorJsonExport,
  buildExportHtml,
  buildPlainTextExport,
  buildSectionCopyText,
  formatDurationLabel,
  formatThaiDate,
} from '../utils/exportFormatter';
import { VideoPromptsPanel } from './VideoPromptsPanel';

type ResultTab =
  | 'hooks'
  | 'structure'
  | 'script'
  | 'storyboard'
  | 'video-prompts'
  | 'packaging';

interface ResultsWorkspaceProps {
  project: SavedProject;
  isSavingToDrive: boolean;
  driveError: string | null;
  regeneratingSection: RegenerateSectionKey | null;
  sectionError: string | null;
  isGeneratingPrompts: boolean;
  generatingPromptScene: number | null;
  promptError: string | null;
  isGeneratingVideoBible: boolean;
  isGeneratingVideoPrompts: boolean;
  regeneratingVideoTarget: string | null;
  liveStatus?: string | null;
  videoPromptError: string | null;
  pendingShortsPackError?: string | null;
  isRetryingShortsPack?: boolean;
  onRetryShortsPack?: () => void;
  onRetrySection?: () => void;
  onRetryPrompts?: () => void;
  onRetryVideoPrompts?: () => void;
  onRegenerateSection: (section: RegenerateSectionKey) => void;
  onSaveToDrive: () => void;
  onNewProject: () => void;
  onOpenSettings: () => void;
  onHookFeedback: (hookIndex: number, hook: HookIdea, feedback: 'up' | 'down') => void;
  onGenerateImagePrompts: (masterStyle: string, sceneNumbers?: number[]) => void;
  onUpdateMasterVisualStyle: (style: string) => void;
  onSaveABPair: (pair: ABTestPair) => void;
  onGenerateVideoBible: () => void;
  onUpdateVideoBible: (bible: VideoBible) => void;
  onApplyBibleToAllPrompts: (bible: VideoBible) => void;
  onGenerateVideoPrompts: (target: 'main', bibleOverride?: VideoBible) => void;
  onRegenerateVideoSegment: (target: 'main', segment: VideoSegmentPrompt) => void;
  onUpdateVideoSegment: (target: 'main', segment: VideoSegmentPrompt) => void;
}

const TABS: Array<{ id: ResultTab; label: string }> = [
  { id: 'hooks', label: 'Hook 5 แบบ' },
  { id: 'structure', label: 'โครงเรื่อง' },
  { id: 'script', label: 'สคริปต์เต็ม' },
  { id: 'storyboard', label: 'สตอรี่บอร์ด' },
  { id: 'video-prompts', label: 'พรอมต์วิดีโอ' },
  { id: 'packaging', label: 'ชื่อ & หน้าปก' },
];

export function ResultsWorkspace({
  project,
  isSavingToDrive,
  driveError,
  regeneratingSection,
  sectionError,
  isGeneratingPrompts,
  generatingPromptScene,
  promptError,
  isGeneratingVideoBible,
  isGeneratingVideoPrompts,
  regeneratingVideoTarget,
  liveStatus,
  videoPromptError,
  pendingShortsPackError,
  isRetryingShortsPack,
  onRetryShortsPack,
  onRetrySection,
  onRetryPrompts,
  onRetryVideoPrompts,
  onRegenerateSection,
  onSaveToDrive,
  onNewProject,
  onOpenSettings,
  onHookFeedback,
  onGenerateImagePrompts,
  onUpdateMasterVisualStyle,
  onSaveABPair,
  onGenerateVideoBible,
  onUpdateVideoBible,
  onApplyBibleToAllPrompts,
  onGenerateVideoPrompts,
  onRegenerateVideoSegment,
  onUpdateVideoSegment,
}: ResultsWorkspaceProps) {
  const [activeTab, setActiveTab] = useState<ResultTab>('hooks');
  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedSection, setCopiedSection] = useState<ResultTab | null>(null);
  const [copiedPromptScene, setCopiedPromptScene] = useState<number | 'all' | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});
  const [masterStyleDraft, setMasterStyleDraft] = useState(
    project.content.masterVisualStyle || ''
  );

  // สถานะ Modal ส่งออก JSON สำหรับตัดต่อ
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // สถานะการจับคู่ A/B
  const [showABBuilder, setShowABBuilder] = useState(false);
  const [titleAIdx, setTitleAIdx] = useState(0);
  const [thumbAIdx, setThumbAIdx] = useState(0);
  const [titleBIdx, setTitleBIdx] = useState(1);
  const [thumbBIdx, setThumbBIdx] = useState(1);
  const [abSavedNotice, setAbSavedNotice] = useState(false);

  const { topic, durationMinutes, platform, channelProfileName, createdAt, content, driveInfo } =
    project;
  const platformCfg = getPlatformConfig(platform);

  useEffect(() => {
    setMasterStyleDraft(project.content.masterVisualStyle || '');
  }, [project.id, project.content.masterVisualStyle]);

  const handleCopyAll = async () => {
    const text = buildPlainTextExport(
      topic,
      durationMinutes,
      content,
      platform,
      channelProfileName
    );
    await navigator.clipboard.writeText(text);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleCopySection = async (section: ResultTab) => {
    if (section === 'video-prompts') return;
    const text = buildSectionCopyText(section, content);
    await navigator.clipboard.writeText(text);
    setCopiedSection(section);
    setTimeout(() => setCopiedSection(null), 2000);
  };

  const handleDownloadFile = (extension: 'doc' | 'html') => {
    const html = buildExportHtml(
      topic,
      durationMinutes,
      createdAt,
      content,
      platform,
      channelProfileName
    );
    const mime =
      extension === 'doc' ? 'application/msword;charset=utf-8' : 'text/html;charset=utf-8';
    const blob = new Blob(['\ufeff', html], { type: mime });
    const url = URL.createObjectURL(blob);
    const safeTopic = topic.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTopic} – สคริป+สตอรี่บอร์ด.${extension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const editorJsonString = showJsonModal ? buildEditorJsonExport(project) : '';

  const handleCopyEditorJson = async () => {
    const json = buildEditorJsonExport(project);
    await navigator.clipboard.writeText(json);
    setCopiedJson(true);
    setTimeout(() => setCopiedJson(false), 2000);
  };

  const handleDownloadEditorJson = () => {
    const json = buildEditorJsonExport(project);
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const safeTopic = topic.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTopic} – editor-storyboard.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyPrompt = async (sceneNum: number, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedPromptScene(sceneNum);
    setTimeout(() => setCopiedPromptScene(null), 2000);
  };

  const handleCopyAllPrompts = async () => {
    const text = buildAllImagePromptsText(content);
    if (!text) return;
    await navigator.clipboard.writeText(text);
    setCopiedPromptScene('all');
    setTimeout(() => setCopiedPromptScene(null), 2000);
  };

  const handleSaveABClick = () => {
    const tA = content.titles[titleAIdx] ?? content.titles[0];
    const thA = content.thumbnails[thumbAIdx] ?? content.thumbnails[0];
    const tB = content.titles[titleBIdx] ?? content.titles[1] ?? content.titles[0];
    const thB = content.thumbnails[thumbBIdx] ?? content.thumbnails[1] ?? content.thumbnails[0];
    if (!tA || !thA || !tB || !thB) return;

    onSaveABPair({
      pairA: {
        title: tA.title,
        thumbnailConcept: thA.concept,
        thumbnailText: thA.textOnThumbnail,
      },
      pairB: {
        title: tB.title,
        thumbnailConcept: thB.concept,
        thumbnailText: thB.textOnThumbnail,
      },
      savedAt: new Date().toISOString(),
    });
    setAbSavedNotice(true);
    setShowABBuilder(false);
    setTimeout(() => setAbSavedNotice(false), 2500);
  };

  const hasAnyImagePrompts = content.storyboard.some((sc) => Boolean(sc.imagePrompt));

  const renderSectionActions = (section: RegenerateSectionKey) => {
    const isRegenerating = regeneratingSection === section;
    const isCopied = copiedSection === section;

    return (
      <div className="flex items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => handleCopySection(section)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-200 bg-[#1A202E] border border-slate-700/80 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          {isCopied ? (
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
          onClick={() => onRegenerateSection(section)}
          disabled={Boolean(regeneratingSection)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg hover:bg-amber-400/20 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${isRegenerating ? 'animate-spin' : ''}`} />
          <span>{isRegenerating ? 'กำลังคิดใหม่...' : 'คิดใหม่เฉพาะส่วนนี้'}</span>
        </button>
      </div>
    );
  };

  return (
    <section className="max-w-[1200px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* ส่วนหัวโปรเจกต์ + สถานะ Google Drive + ทางสำรอง & ส่งออก JSON */}
      <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
          <div className="min-w-0">
            <h1
              className="text-xl sm:text-2xl font-bold text-slate-50 leading-snug break-words"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {topic}
            </h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
              <span className="text-amber-300 font-medium">
                {platformCfg.label} ({platformCfg.aspectRatio})
              </span>
              {channelProfileName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>ช่อง {channelProfileName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>ความยาว {formatDurationLabel(durationMinutes)}</span>
              <span aria-hidden="true">·</span>
              <span>{content.targetDurationText || `${content.totalEstimatedWords} คำ`}</span>
              <span aria-hidden="true">·</span>
              <span>สร้างเมื่อ {formatThaiDate(createdAt)}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={onNewProject}
            className="inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-slate-200 bg-[#1A202E] border border-slate-700 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>สร้างเรื่องใหม่</span>
          </button>
        </div>

        {/* แถบสถานะ Google Drive และปุ่มสำรอง + ส่งออก JSON */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            {isSavingToDrive ? (
              <div className="flex items-center gap-2.5 text-sm text-amber-300">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>กำลังอัปโหลดและแปลงเป็น Google Doc ลงใน Google Drive…</span>
              </div>
            ) : driveInfo ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 text-sm text-emerald-400 font-medium">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>บันทึกเป็น Google Doc เรียบร้อยแล้ว ({driveInfo.folderName})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={driveInfo.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 rounded-lg hover:bg-emerald-500/25 transition-colors whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>เปิดไฟล์ใน Google Docs</span>
                  </a>
                  <a
                    href={driveInfo.folderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 transition-colors whitespace-nowrap"
                  >
                    <FolderOpen className="w-3.5 h-3.5 text-slate-400" />
                    <span>เปิดโฟลเดอร์</span>
                  </a>
                  <button
                    type="button"
                    onClick={onSaveToDrive}
                    className="text-xs text-slate-400 hover:text-slate-200 underline underline-offset-4 cursor-pointer whitespace-nowrap px-1"
                  >
                    อัปเดตไฟล์ใหม่
                  </button>
                </div>
              </div>
            ) : (
              <div className="flex flex-col sm:flex-row sm:items-center gap-2.5">
                {driveError ? (
                  <div className="flex items-start gap-2 text-xs sm:text-sm text-amber-200">
                    <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    <span>
                      {driveError}{' '}
                      <button
                        type="button"
                        onClick={onOpenSettings}
                        className="underline underline-offset-4 text-amber-300 hover:text-amber-200 cursor-pointer"
                      >
                        ตรวจสอบตั้งค่า
                      </button>
                    </span>
                  </div>
                ) : (
                  <span className="text-xs sm:text-sm text-slate-400">
                    ต้องการเก็บไฟล์นี้ลง Google Docs ใน Drive ของคุณหรือไม่?
                  </span>
                )}
                <button
                  type="button"
                  onClick={onSaveToDrive}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start shrink-0"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>บันทึกลง Google Drive</span>
                </button>
              </div>
            )}
          </div>

          {/* ปุ่มทางสำรอง + ส่งออก JSON สำหรับตัดต่อ */}
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              {copiedAll ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>คัดลอกทั้งหมดแล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>คัดลอกทั้งหมด</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => handleDownloadFile('doc')}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              <span>ดาวน์โหลด .doc</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadFile('html')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              <span>.html</span>
            </button>

            <button
              type="button"
              onClick={() => setShowJsonModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-amber-400/40 text-amber-300 rounded-lg hover:bg-amber-400/10 transition-colors cursor-pointer whitespace-nowrap shrink-0"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>ส่งออก JSON สำหรับตัดต่อ</span>
            </button>
          </div>
        </div>
      </div>

      {/* แจ้งเตือนกรณีสร้างคลิปหลักสำเร็จแล้ว แต่ส่วนคลิปสั้นหลายแพลตฟอร์มล้มเหลว */}
      {pendingShortsPackError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-4 rounded-xl bg-amber-500/10 border border-amber-500/40 text-sm text-amber-100"
        >
          <div className="space-y-1 min-w-0 flex-1">
            <div className="flex items-center gap-2 font-semibold text-amber-300">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>คลิปหลักสร้างเสร็จและเก็บไว้ให้แล้ว แต่ส่วนคลิปสั้นหลายแพลตฟอร์มยังไม่สำเร็จ</span>
            </div>
            <p className="text-xs text-amber-100/90">{pendingShortsPackError}</p>
            {isRetryingShortsPack && liveStatus && (
              <p className="text-xs text-amber-300 flex items-center gap-1.5 pt-1">
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                <span>{liveStatus}</span>
              </p>
            )}
          </div>
          {onRetryShortsPack && (
            <button
              type="button"
              disabled={isRetryingShortsPack}
              onClick={onRetryShortsPack}
              className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap shrink-0"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isRetryingShortsPack ? 'animate-spin' : ''}`} />
              <span>
                {isRetryingShortsPack
                  ? 'กำลังสร้างคลิปสั้นต่อ...'
                  : 'ลองใหม่เฉพาะส่วนที่ล้มเหลว (สร้างคลิปสั้น)'}
              </span>
            </button>
          )}
        </div>
      )}

      {/* สถานะลองใหม่อัตโนมัติ / สลับโมเดลสำรองขณะคิดใหม่เฉพาะส่วน */}
      {Boolean(regeneratingSection) && liveStatus && (
        <div className="flex items-center gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs sm:text-sm text-amber-200">
          <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
          <span>{liveStatus}</span>
        </div>
      )}

      {/* แจ้งเตือน Error หากคิดใหม่เฉพาะส่วนไม่สำเร็จ */}
      {sectionError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-200"
        >
          <div className="flex items-start gap-2.5 min-w-0 flex-1">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <span>{sectionError}</span>
          </div>
          {onRetrySection && (
            <button
              type="button"
              disabled={Boolean(regeneratingSection)}
              onClick={onRetrySection}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ลองใหม่เฉพาะส่วนที่ล้มเหลว</span>
            </button>
          )}
        </div>
      )}

      {/* แถบแท็บผลลัพธ์ 5 หมวด */}
      <div
        role="tablist"
        aria-label="หมวดหมู่ผลลัพธ์"
        className="flex items-center gap-1.5 p-1.5 bg-[#131722] border border-slate-800 rounded-xl overflow-x-auto"
      >
        {TABS.map((tab) => {
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              role="tab"
              aria-selected={isActive}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`min-h-[40px] px-4 py-2 text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                isActive
                  ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                  : 'text-slate-400 hover:text-slate-100 hover:bg-[#1A202E]'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* เนื้อหาแต่ละแท็บ */}
      <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7">
        {/* TAB 1: HOOK 5 แบบ + ปุ่ม 👍/👎 เรียนรู้รสนิยม */}
        {activeTab === 'hooks' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h2
                  className="text-lg font-semibold text-slate-50"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Hook 5 แบบ ({platformCfg.hookWindow})
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  กด 👍 เพื่อบันทึกเข้า “คลัง Hook ที่เวิร์ก” ให้ AI เรียนรู้สไตล์ที่คุณชอบในงานถัดไป
                </p>
              </div>
              {renderSectionActions('hooks')}
            </div>

            <div className="space-y-4">
              {content.hooks.map((hook, idx) => {
                const isUp = hook.feedback === 'up';
                const isDown = hook.feedback === 'down';
                return (
                  <article
                    key={`${hook.id}-${idx}`}
                    className={`p-5 rounded-xl border transition-colors ${
                      isDown
                        ? 'bg-[#0B0E14]/60 border-slate-800/50 opacity-65'
                        : hook.isRecommended
                          ? 'bg-amber-400/[0.06] border-amber-400/50'
                          : 'bg-[#0B0E14] border-slate-800'
                    }`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
                      <div className="flex flex-wrap items-baseline gap-2.5 text-sm">
                        <span className="font-mono tabular-nums font-semibold text-amber-400">
                          0{idx + 1}.
                        </span>
                        <span className="font-semibold text-slate-100">{hook.technique}</span>
                        {hook.isRecommended && (
                          <>
                            <span aria-hidden="true" className="text-slate-600">
                              ·
                            </span>
                            <span className="text-xs font-semibold text-amber-300">
                              แนะนำว่าดีที่สุด
                            </span>
                          </>
                        )}
                      </div>

                      {/* ปุ่ม 👍 / 👎 */}
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => onHookFeedback(idx, hook, 'up')}
                          title="ชอบ Hook นี้ (เก็บเข้าคลัง Hook ที่เวิร์ก)"
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                            isUp
                              ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                              : 'bg-[#131722] border-slate-700 text-slate-300 hover:border-emerald-500/40 hover:text-emerald-300'
                          }`}
                        >
                          <ThumbsUp className="w-3.5 h-3.5" />
                          <span>{isUp ? 'เก็บเข้าคลังแล้ว' : 'ชอบ'}</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onHookFeedback(idx, hook, 'down')}
                          title="ยังไม่โดน"
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium rounded-lg border transition-colors cursor-pointer whitespace-nowrap ${
                            isDown
                              ? 'bg-red-500/20 border-red-500/50 text-red-300'
                              : 'bg-[#131722] border-slate-700 text-slate-400 hover:border-red-500/40 hover:text-red-300'
                          }`}
                        >
                          <ThumbsDown className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <p className="text-base sm:text-lg font-medium text-slate-50 leading-relaxed mb-4">
                      “{hook.spokenLine}”
                    </p>

                    <div className="grid sm:grid-cols-2 gap-4 pt-3 border-t border-slate-800/80 text-sm">
                      <div>
                        <span className="block text-xs font-medium text-slate-400 mb-1">
                          ภาพที่เห็นในช่วงเปิดคลิป
                        </span>
                        <p className="text-slate-200 leading-relaxed">{hook.visualAction}</p>
                      </div>
                      <div>
                        <span className="block text-xs font-medium text-slate-400 mb-1">
                          เหตุผลที่หยุดคนดูได้
                        </span>
                        <p className="text-slate-200 leading-relaxed">{hook.whyItWorks}</p>
                      </div>
                    </div>

                    {hook.recommendationReason && (
                      <p className="mt-3 text-xs text-slate-400">
                        หมายเหตุกลยุทธ์: {hook.recommendationReason}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB 2: โครงเรื่อง */}
        {activeTab === 'structure' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h2
                  className="text-lg font-semibold text-slate-50"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  โครงเรื่องและจังหวะ Retention
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  แบ่งช่วงตั้งแต่ Hook → เปิดเรื่อง → ไต่ระดับ → จุดพีค → Payoff → CTA พร้อมจุด Re-hook และ Open Loop
                </p>
              </div>
              {renderSectionActions('structure')}
            </div>

            {content.structure.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                ยังไม่มีข้อมูลโครงเรื่อง — กรุณากดปุ่ม “คิดใหม่เฉพาะส่วนนี้” หรือ “ลองใหม่เฉพาะส่วนที่ล้มเหลว” ด้านบน
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {content.structure.map((seg, idx) => (
                  <div key={`${seg.phase}-${idx}`} className="py-5 first:pt-1 last:pb-1">
                    <div className="flex flex-wrap items-baseline gap-3 mb-2">
                      <span className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                        {seg.timeRange}
                      </span>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <h3 className="text-base font-semibold text-slate-50">{seg.phase}</h3>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="text-xs text-slate-400">{seg.goal}</span>
                    </div>

                    <p className="text-sm sm:text-base text-slate-200 leading-relaxed mb-3">
                      {seg.summary}
                    </p>

                    <div className="text-xs text-slate-300 bg-[#0B0E14] border border-slate-800 rounded-lg px-3.5 py-2.5">
                      <span className="font-semibold text-amber-300">{seg.retentionDeviceType}: </span>
                      <span className="text-slate-300">{seg.retentionDeviceDetail}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 3: สคริปต์เต็ม */}
        {activeTab === 'script' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h2
                  className="text-lg font-semibold text-slate-50"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  สคริปต์เต็มพร้อม Timestamp
                </h2>
                <p className="text-xs text-slate-400 mt-0.5 tabular-nums">
                  ความยาวเป้าหมาย {formatDurationLabel(durationMinutes)} · ประมาณ {content.totalEstimatedWords} คำ (150-170 คำ/นาที)
                </p>
              </div>
              {renderSectionActions('script')}
            </div>

            {content.script.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                ยังไม่มีข้อมูลสคริปต์เต็ม — กรุณากดปุ่ม “คิดใหม่เฉพาะส่วนนี้” หรือ “ลองใหม่เฉพาะส่วนที่ล้มเหลว” ด้านบน
              </div>
            ) : (
              <div className="divide-y divide-slate-800/80">
                {content.script.map((line, idx) => (
                  <div
                    key={`${line.timestamp}-${idx}`}
                    className="py-4 first:pt-1 last:pb-1 grid grid-cols-1 md:grid-cols-[120px_180px_1fr_64px] gap-2 md:gap-4 items-baseline"
                  >
                    <div className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                      {line.timestamp}
                    </div>
                    <div className="text-xs text-slate-400">{line.speakerNote}</div>
                    <div className="text-base text-slate-100 leading-relaxed">{line.spokenText}</div>
                    <div className="text-xs font-mono tabular-nums text-slate-500 md:text-right">
                      {line.wordCount} คำ
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* TAB 4: สตอรี่บอร์ด + พรอมต์ภาพประกอบต่อฉาก */}
        {activeTab === 'storyboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h2
                  className="text-lg font-semibold text-slate-50"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  ตารางสตอรี่บอร์ด (Storyboard) · {platformCfg.aspectRatio}
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  มุมกล้อง ภาพที่เห็น ข้อความบนจอ และสร้างพรอมต์ภาพประกอบภาษาอังกฤษที่คุมสไตล์คงที่ทั้งเรื่อง ({content.storyboard.length} ฉาก)
                </p>
              </div>
              {renderSectionActions('storyboard')}
            </div>

            {/* แถบกำหนดสไตล์ภาพหลัก + ปุ่มสร้างพรอมต์ภาพทั้งเรื่อง */}
            <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 space-y-3">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
                <div className="flex-1">
                  <label
                    htmlFor="master-visual-style"
                    className="block text-xs font-medium text-slate-300 mb-1.5"
                  >
                    สไตล์ภาพหลัก (Master Visual Style — กำหนดเองหรือเว้นไว้ให้ AI เสนอให้)
                  </label>
                  <input
                    id="master-visual-style"
                    type="text"
                    value={masterStyleDraft}
                    onChange={(e) => {
                      setMasterStyleDraft(e.target.value);
                      onUpdateMasterVisualStyle(e.target.value);
                    }}
                    placeholder="เช่น Cinematic dark atmospheric horror, moody teal and amber lighting, 35mm film grain"
                    className="w-full bg-[#131722] border border-slate-700 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onGenerateImagePrompts(masterStyleDraft)}
                    disabled={isGeneratingPrompts}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0E14] rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                  >
                    {isGeneratingPrompts && generatingPromptScene === null ? (
                      <>
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        <span>กำลังสร้างพรอมต์ทั้งเรื่อง...</span>
                      </>
                    ) : (
                      <>
                        <ImageIcon className="w-3.5 h-3.5" />
                        <span>สร้างพรอมต์ภาพทั้งเรื่อง</span>
                      </>
                    )}
                  </button>

                  {hasAnyImagePrompts && (
                    <button
                      type="button"
                      onClick={handleCopyAllPrompts}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#131722] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      {copiedPromptScene === 'all' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>คัดลอกพรอมต์ทั้งหมดแล้ว</span>
                        </>
                      ) : (
                        <>
                          <Copy className="w-3.5 h-3.5 text-slate-400" />
                          <span>คัดลอกพรอมต์ทั้งหมด</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>

              {isGeneratingPrompts && liveStatus && (
                <div className="flex items-center gap-2 text-xs text-amber-300">
                  <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                  <span>{liveStatus}</span>
                </div>
              )}

              {promptError && (
                <div
                  role="alert"
                  className="flex flex-wrap items-center justify-between gap-2.5 p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200"
                >
                  <span>{promptError}</span>
                  {onRetryPrompts && (
                    <button
                      type="button"
                      disabled={isGeneratingPrompts}
                      onClick={onRetryPrompts}
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 rounded-md cursor-pointer whitespace-nowrap disabled:opacity-50"
                    >
                      <RefreshCw className="w-3 h-3" />
                      <span>ลองใหม่เฉพาะส่วนที่ล้มเหลว</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* มุมมองตารางสำหรับ Desktop / Tablet */}
            <div className="hidden md:block overflow-x-auto border border-slate-800 rounded-lg">
              <table className="w-full text-left border-collapse text-sm">
                <thead>
                  <tr className="bg-[#0B0E14] border-b border-slate-800 text-xs font-semibold text-slate-300">
                    <th className="py-3 px-3 w-14 text-center">ฉาก</th>
                    <th className="py-3 px-3 w-28">ช่วงเวลา</th>
                    <th className="py-3 px-3 min-w-[170px]">ภาพ / มุมกล้อง</th>
                    <th className="py-3 px-3 min-w-[180px]">บทพูด</th>
                    <th className="py-3 px-3 min-w-[130px]">ข้อความบนจอ</th>
                    <th className="py-3 px-3 min-w-[130px]">เสียง / เพลง</th>
                    <th className="py-3 px-3 min-w-[140px]">หมายเหตุตัดต่อ</th>
                    <th className="py-3 px-3 min-w-[230px]">พรอมต์ภาพ (English)</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-800/80">
                  {content.storyboard.map((scene) => {
                    const isThisSceneLoading =
                      isGeneratingPrompts && generatingPromptScene === scene.sceneNumber;
                    return (
                      <tr
                        key={scene.sceneNumber}
                        className="hover:bg-[#1A202E]/60 transition-colors align-top"
                      >
                        <td className="py-3.5 px-3 text-center font-mono tabular-nums font-semibold text-amber-400">
                          {scene.sceneNumber}
                        </td>
                        <td className="py-3.5 px-3 font-mono tabular-nums text-xs text-slate-300 whitespace-nowrap">
                          {scene.timeRange}
                        </td>
                        <td className="py-3.5 px-3 text-slate-200 leading-relaxed">
                          {scene.visualAndCamera}
                        </td>
                        <td className="py-3.5 px-3 text-slate-100 leading-relaxed">
                          {scene.dialogue}
                        </td>
                        <td className="py-3.5 px-3 font-medium text-amber-200">
                          {scene.textOverlay}
                        </td>
                        <td className="py-3.5 px-3 text-slate-300 text-xs leading-relaxed">
                          {scene.soundAndMusic}
                        </td>
                        <td className="py-3.5 px-3 text-slate-400 text-xs leading-relaxed">
                          {scene.editingNotes}
                        </td>
                        <td className="py-3.5 px-3 text-xs space-y-2">
                          {scene.imagePrompt ? (
                            <>
                              <p className="font-mono text-[11px] text-slate-300 leading-relaxed bg-[#0B0E14] border border-slate-800 rounded p-2">
                                {scene.imagePrompt}
                              </p>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleCopyPrompt(scene.sceneNumber, scene.imagePrompt!)
                                  }
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] bg-[#1A202E] border border-slate-700 text-slate-200 rounded hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                                >
                                  {copiedPromptScene === scene.sceneNumber ? (
                                    <>
                                      <Check className="w-3 h-3 text-emerald-400" />
                                      <span>คัดลอกแล้ว</span>
                                    </>
                                  ) : (
                                    <>
                                      <Copy className="w-3 h-3" />
                                      <span>คัดลอกพรอมต์</span>
                                    </>
                                  )}
                                </button>
                                <button
                                  type="button"
                                  disabled={isGeneratingPrompts}
                                  onClick={() =>
                                    onGenerateImagePrompts(masterStyleDraft, [scene.sceneNumber])
                                  }
                                  className="px-2 py-1 text-[11px] text-amber-300 hover:text-amber-200 cursor-pointer disabled:opacity-50"
                                >
                                  {isThisSceneLoading ? 'กำลังสร้าง...' : 'สร้างใหม่'}
                                </button>
                              </div>
                            </>
                          ) : (
                            <button
                              type="button"
                              disabled={isGeneratingPrompts}
                              onClick={() =>
                                onGenerateImagePrompts(masterStyleDraft, [scene.sceneNumber])
                              }
                              className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#0B0E14] border border-slate-700 text-amber-300 rounded-md hover:border-amber-400/50 cursor-pointer disabled:opacity-50 whitespace-nowrap"
                            >
                              {isThisSceneLoading ? (
                                <>
                                  <Loader2 className="w-3 h-3 animate-spin" />
                                  <span>กำลังสร้าง...</span>
                                </>
                              ) : (
                                <>
                                  <ImageIcon className="w-3 h-3" />
                                  <span>สร้างพรอมต์ภาพ</span>
                                </>
                              )}
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* มุมมองการ์ดเรียงฉากสำหรับมือถือ */}
            <div className="md:hidden space-y-4">
              {content.storyboard.map((scene) => {
                const isThisSceneLoading =
                  isGeneratingPrompts && generatingPromptScene === scene.sceneNumber;
                return (
                  <div
                    key={scene.sceneNumber}
                    className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-2.5 text-sm"
                  >
                    <div className="flex items-center justify-between text-xs font-mono tabular-nums">
                      <span className="font-semibold text-amber-400">
                        ฉากที่ {scene.sceneNumber}
                      </span>
                      <span className="text-slate-400">{scene.timeRange}</span>
                    </div>
                    <p className="text-slate-100 font-medium leading-relaxed">{scene.dialogue}</p>
                    <div className="space-y-1.5 pt-2 border-t border-slate-800/80 text-xs text-slate-300">
                      <p>
                        <span className="text-slate-500">ภาพ/มุมกล้อง:</span> {scene.visualAndCamera}
                      </p>
                      <p>
                        <span className="text-slate-500">ข้อความบนจอ:</span>{' '}
                        <span className="text-amber-200 font-medium">{scene.textOverlay}</span>
                      </p>
                      <p>
                        <span className="text-slate-500">เสียง/เพลง:</span> {scene.soundAndMusic}
                      </p>
                      <p>
                        <span className="text-slate-500">ตัดต่อ:</span> {scene.editingNotes}
                      </p>
                    </div>

                    <div className="pt-2 border-t border-slate-800/80 space-y-2">
                      {scene.imagePrompt ? (
                        <>
                          <p className="font-mono text-[11px] text-slate-300 bg-[#131722] border border-slate-800 rounded p-2.5 leading-relaxed">
                            {scene.imagePrompt}
                          </p>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() =>
                                handleCopyPrompt(scene.sceneNumber, scene.imagePrompt!)
                              }
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs bg-[#131722] border border-slate-700 text-slate-200 rounded-md"
                            >
                              {copiedPromptScene === scene.sceneNumber ? (
                                <>
                                  <Check className="w-3 h-3 text-emerald-400" />
                                  <span>คัดลอกแล้ว</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="w-3 h-3" />
                                  <span>คัดลอกพรอมต์</span>
                                </>
                              )}
                            </button>
                            <button
                              type="button"
                              disabled={isGeneratingPrompts}
                              onClick={() =>
                                onGenerateImagePrompts(masterStyleDraft, [scene.sceneNumber])
                              }
                              className="text-xs text-amber-300"
                            >
                              {isThisSceneLoading ? 'กำลังสร้าง...' : 'สร้างใหม่'}
                            </button>
                          </div>
                        </>
                      ) : (
                        <button
                          type="button"
                          disabled={isGeneratingPrompts}
                          onClick={() =>
                            onGenerateImagePrompts(masterStyleDraft, [scene.sceneNumber])
                          }
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#131722] border border-slate-700 text-amber-300 rounded-md"
                        >
                          <ImageIcon className="w-3.5 h-3.5" />
                          <span>
                            {isThisSceneLoading ? 'กำลังสร้างพรอมต์...' : 'สร้างพรอมต์ภาพ'}
                          </span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* TAB: พรอมต์วิดีโอ AI แนวคนจริง 10 วินาที */}
        {activeTab === 'video-prompts' && (
          <VideoPromptsPanel
            clipLabel={`${platformCfg.label} (${platformCfg.aspectRatio})`}
            aspectRatio={platformCfg.aspectRatio}
            bible={content.videoBible}
            pack={content.videoPromptPack}
            isGeneratingBible={isGeneratingVideoBible}
            isGeneratingVideoPrompts={isGeneratingVideoPrompts}
            regeneratingSegmentNumber={
              regeneratingVideoTarget?.startsWith('main:')
                ? Number(regeneratingVideoTarget.split(':')[1])
                : null
            }
            liveStatus={liveStatus}
            errorMsg={videoPromptError}
            onRetryFailed={onRetryVideoPrompts}
            onGenerateBible={onGenerateVideoBible}
            onUpdateBible={onUpdateVideoBible}
            onApplyBibleToAllPrompts={onApplyBibleToAllPrompts}
            onGenerateVideoPrompts={(bibleOverride) =>
              onGenerateVideoPrompts('main', bibleOverride)
            }
            onRegenerateSegment={(seg) => onRegenerateVideoSegment('main', seg)}
            onUpdateSegment={(seg) => onUpdateVideoSegment('main', seg)}
          />
        )}

        {/* TAB 5: ชื่อ & หน้าปก A/B + เช็กลิสต์ก่อนโพสต์ */}
        {activeTab === 'packaging' && (
          <div className="space-y-8">
            <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
              <div>
                <h2
                  className="text-lg font-semibold text-slate-50"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  ชุดชื่อคลิป หน้าปก และทดสอบ A/B
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  ชื่อคลิป {content.titles.length} แบบจัดกลุ่มตามเทคนิค, หน้าปก {content.thumbnails.length} แบบ และจับคู่ A/B เพื่อนำไปทดสอบจริง
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {content.titles.length > 0 && content.thumbnails.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setShowABBuilder((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold bg-sky-500/15 border border-sky-500/40 text-sky-300 rounded-lg hover:bg-sky-500/25 transition-colors cursor-pointer whitespace-nowrap"
                  >
                    <span>{showABBuilder ? 'ปิดตัวจับคู่ A/B' : 'จับคู่ A/B'}</span>
                  </button>
                )}
                {renderSectionActions('packaging')}
              </div>
            </div>

            {/* แสดงผลคู่ A/B ที่บันทึกไว้ หรือตัวเลือกจับคู่ A/B */}
            {(showABBuilder || content.abTestPair) && (
              <div className="bg-[#0B0E14] border border-sky-500/35 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-sky-300">
                    ชุดทดสอบ A/B (Title + Thumbnail Pairing)
                  </h3>
                  {abSavedNotice && (
                    <span className="text-xs font-medium text-emerald-400 flex items-center gap-1">
                      <Check className="w-3.5 h-3.5" />
                      บันทึกคู่ A/B ลงประวัติเรียบร้อย
                    </span>
                  )}
                </div>

                {showABBuilder ? (
                  <div className="space-y-4">
                    <div className="grid md:grid-cols-2 gap-4">
                      {/* ชุด A */}
                      <div className="p-4 rounded-lg bg-[#131722] border border-slate-800 space-y-3">
                        <span className="text-xs font-mono font-semibold text-amber-400">
                          ชุดทดสอบ A
                        </span>
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">เลือกชื่อคลิป A</label>
                          <select
                            value={titleAIdx}
                            onChange={(e) => setTitleAIdx(Number(e.target.value))}
                            className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
                          >
                            {content.titles.map((t, i) => (
                              <option key={i} value={i}>
                                {i + 1}. {t.title}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">เลือกหน้าปก A</label>
                          <select
                            value={thumbAIdx}
                            onChange={(e) => setThumbAIdx(Number(e.target.value))}
                            className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
                          >
                            {content.thumbnails.map((th, i) => (
                              <option key={i} value={i}>
                                แบบ {i + 1}: {th.textOnThumbnail} — {th.concept}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>

                      {/* ชุด B */}
                      <div className="p-4 rounded-lg bg-[#131722] border border-slate-800 space-y-3">
                        <span className="text-xs font-mono font-semibold text-sky-400">
                          ชุดทดสอบ B
                        </span>
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">เลือกชื่อคลิป B</label>
                          <select
                            value={titleBIdx}
                            onChange={(e) => setTitleBIdx(Number(e.target.value))}
                            className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
                          >
                            {content.titles.map((t, i) => (
                              <option key={i} value={i}>
                                {i + 1}. {t.title}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-xs text-slate-400 mb-1">เลือกหน้าปก B</label>
                          <select
                            value={thumbBIdx}
                            onChange={(e) => setThumbBIdx(Number(e.target.value))}
                            className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-xs text-slate-100"
                          >
                            {content.thumbnails.map((th, i) => (
                              <option key={i} value={i}>
                                แบบ {i + 1}: {th.textOnThumbnail} — {th.concept}
                              </option>
                            ))}
                          </select>
                        </div>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={handleSaveABClick}
                      className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] text-xs font-semibold rounded-lg cursor-pointer"
                    >
                      บันทึกคู่ A/B ลงในโปรเจกต์
                    </button>
                  </div>
                ) : (
                  content.abTestPair && (
                    <div className="grid md:grid-cols-2 gap-4 text-sm">
                      <div className="p-4 rounded-lg bg-[#131722] border border-slate-800 space-y-1.5">
                        <span className="text-xs font-mono font-semibold text-amber-400">ชุด A</span>
                        <p className="font-semibold text-slate-100">
                          {content.abTestPair.pairA.title}
                        </p>
                        <p className="text-xs text-slate-300">
                          ปก: {content.abTestPair.pairA.thumbnailConcept} (ข้อความ: “
                          {content.abTestPair.pairA.thumbnailText}”)
                        </p>
                      </div>
                      <div className="p-4 rounded-lg bg-[#131722] border border-slate-800 space-y-1.5">
                        <span className="text-xs font-mono font-semibold text-sky-400">ชุด B</span>
                        <p className="font-semibold text-slate-100">
                          {content.abTestPair.pairB.title}
                        </p>
                        <p className="text-xs text-slate-300">
                          ปก: {content.abTestPair.pairB.thumbnailConcept} (ข้อความ: “
                          {content.abTestPair.pairB.thumbnailText}”)
                        </p>
                      </div>
                    </div>
                  )
                )}
              </div>
            )}

            {/* ไอเดียชื่อคลิป 10 แบบ */}
            <div>
              <h3 className="text-sm font-semibold text-slate-200 mb-3">
                01. ไอเดียชื่อคลิป ({content.titles.length} แบบ จัดกลุ่มตามเทคนิค)
              </h3>
              <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-[#0B0E14]">
                {content.titles.map((t, idx) => (
                  <div
                    key={idx}
                    className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-baseline gap-3 flex-1 min-w-0">
                      <span className="font-mono tabular-nums text-xs font-semibold text-amber-400 shrink-0">
                        {String(idx + 1).padStart(2, '0')}
                      </span>
                      <div className="min-w-0">
                        <p className="text-base font-medium text-slate-100">{t.title}</p>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
                          {t.techniqueGroup && (
                            <>
                              <span className="text-amber-300 font-medium">{t.techniqueGroup}</span>
                              <span aria-hidden="true">·</span>
                            </>
                          )}
                          <span>{t.angle}</span>
                        </div>
                      </div>
                    </div>

                    {typeof t.clickScore === 'number' && (
                      <div className="font-mono tabular-nums text-sm font-semibold text-amber-300 shrink-0">
                        {t.clickScore.toFixed(1)}
                        <span className="text-xs font-normal text-slate-500"> / 10</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* ไอเดียภาพหน้าปก 5 แบบ */}
            <div>
              <h3 className="text-sm font-semibold text-slate-200 mb-3">
                02. ไอเดียภาพหน้าปก (Thumbnail) {content.thumbnails.length} แบบ
              </h3>
              <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                {content.thumbnails.map((th, idx) => (
                  <div
                    key={idx}
                    className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-3"
                  >
                    <div className="text-xs font-mono tabular-nums font-semibold text-amber-400">
                      แบบที่ 0{idx + 1}
                    </div>
                    <p className="text-sm font-semibold text-slate-100 leading-snug">
                      {th.concept}
                    </p>
                    <div className="space-y-2 text-xs text-slate-300 leading-relaxed">
                      <p>
                        <span className="text-slate-500 block">ภาพหลัก / องค์ประกอบ:</span>
                        {th.visualElements}
                      </p>
                      <p>
                        <span className="text-slate-500 block">ข้อความบนปก (ไม่เกิน 4 คำ):</span>
                        <span className="text-amber-200 font-semibold">{th.textOnThumbnail}</span>
                      </p>
                      {th.colorScheme && (
                        <p>
                          <span className="text-slate-500 block">โทนสีแนะนำ:</span>
                          {th.colorScheme}
                        </p>
                      )}
                      <p>
                        <span className="text-slate-500 block">อารมณ์กระตุ้นคลิก:</span>
                        {th.emotionTrigger}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* เช็กลิสต์ก่อนโพสต์ */}
            <div>
              <h3 className="text-sm font-semibold text-slate-200 mb-3">
                03. เช็กลิสต์ก่อนโพสต์ (Retention Check)
              </h3>
              <div className="space-y-2.5">
                {content.prePublishChecklist.map((check, idx) => {
                  const isChecked = Boolean(checkedItems[idx]);
                  return (
                    <label
                      key={idx}
                      className="flex items-start gap-3 p-3.5 rounded-lg bg-[#0B0E14] border border-slate-800 hover:border-slate-700 cursor-pointer transition-colors"
                    >
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() =>
                          setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className="mt-1 h-4 w-4 rounded border-slate-600 bg-slate-900 text-amber-400 focus:ring-amber-400 accent-amber-400 cursor-pointer"
                      />
                      <div>
                        <p
                          className={`text-sm font-medium ${
                            isChecked ? 'line-through text-slate-500' : 'text-slate-100'
                          }`}
                        >
                          {check.item}
                        </p>
                        <p className="text-xs text-slate-400 mt-0.5">{check.reason}</p>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Modal ส่งออก JSON สำหรับแอพตัดต่อ */}
      {showJsonModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ส่งออก JSON สำหรับแอพตัดต่อ"
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-[#131722] border border-slate-700 rounded-xl max-w-3xl w-full max-h-[88vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h2 className="text-base font-semibold text-slate-50">
                  ส่งออก JSON สำหรับแอพตัดต่อ (Schema v1.0.0)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  รวมข้อมูลโปรเจกต์ แพลตฟอร์ม สัดส่วนภาพ และรายการฉากพร้อม Timestamp และพรอมต์ภาพ
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowJsonModal(false)}
                className="p-1.5 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-4 sm:p-5 overflow-auto flex-1 bg-[#0B0E14]">
              <pre className="text-xs font-mono text-slate-200 leading-relaxed whitespace-pre-wrap break-words">
                {editorJsonString}
              </pre>
            </div>

            <div className="px-5 py-3.5 border-t border-slate-800 flex flex-wrap items-center justify-end gap-2.5 bg-[#131722]">
              <button
                type="button"
                onClick={handleCopyEditorJson}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-100 rounded-lg hover:bg-slate-800 cursor-pointer"
              >
                {copiedJson ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-emerald-400" />
                    <span>คัดลอก JSON แล้ว</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5" />
                    <span>คัดลอก JSON</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={handleDownloadEditorJson}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>ดาวน์โหลดไฟล์ .json</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
