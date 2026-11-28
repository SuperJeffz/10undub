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
  type ShortClipRegenerateSectionKey,
  type StoryboardScene,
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

type TopGroupKey = 'plan' | 'main' | `short_${number}`;
type MainSubTab =
  | 'hooks'
  | 'structure'
  | 'script'
  | 'storyboard'
  | 'prompts'
  | 'video-prompts'
  | 'packaging';
type ShortSubTab =
  | 'hooks'
  | 'script'
  | 'storyboard'
  | 'prompts'
  | 'video-prompts'
  | 'adaptations';

interface MultiPlatformResultsProps {
  project: SavedProject;
  isSavingToDrive: boolean;
  driveError: string | null;
  regeneratingKey: string | null; // e.g. "main:hooks" or "short_1:script"
  sectionError: string | null;
  isGeneratingPrompts: boolean;
  generatingPromptTarget: string | null; // e.g. "main:all", "main:2", "short_1:all", "short_1:3", "all_clips"
  promptError: string | null;
  isGeneratingVideoBible: boolean;
  generatingVideoPromptTarget: string | null; // "main" | "short_1"
  regeneratingVideoTarget: string | null; // "main:1" | "short_1:2"
  liveStatus?: string | null;
  videoPromptError: string | null;
  onRetrySection?: () => void;
  onRetryPrompts?: () => void;
  onRetryVideoPrompts?: () => void;
  onRegenerateMainSection: (section: RegenerateSectionKey) => void;
  onRegenerateShortSection: (
    clipNumber: number,
    section: ShortClipRegenerateSectionKey
  ) => void;
  onSaveToDrive: () => void;
  onNewProject: () => void;
  onOpenSettings: () => void;
  onMainHookFeedback: (hookIndex: number, hook: HookIdea, feedback: 'up' | 'down') => void;
  onShortHookFeedback: (
    clipNumber: number,
    hookIndex: number,
    hook: HookIdea,
    feedback: 'up' | 'down'
  ) => void;
  onGenerateImagePrompts: (
    target: 'main' | `short_${number}` | 'all_clips',
    masterStyle: string,
    sharedVisualPrompts: boolean,
    sceneNumbers?: number[]
  ) => void;
  onUpdateMasterVisualStyle: (style: string) => void;
  onToggleSharedVisualPrompts: (shared: boolean) => void;
  onSaveABPair: (pair: ABTestPair) => void;
  onGenerateVideoBible: () => void;
  onUpdateVideoBible: (bible: VideoBible) => void;
  onApplyBibleToAllPrompts: (bible: VideoBible) => void;
  onGenerateVideoPrompts: (
    target: 'main' | `short_${number}`,
    bibleOverride?: VideoBible
  ) => void;
  onRegenerateVideoSegment: (
    target: 'main' | `short_${number}`,
    segment: VideoSegmentPrompt
  ) => void;
  onUpdateVideoSegment: (
    target: 'main' | `short_${number}`,
    segment: VideoSegmentPrompt
  ) => void;
}

export function MultiPlatformResults({
  project,
  isSavingToDrive,
  driveError,
  regeneratingKey,
  sectionError,
  isGeneratingPrompts,
  generatingPromptTarget,
  promptError,
  isGeneratingVideoBible,
  generatingVideoPromptTarget,
  regeneratingVideoTarget,
  liveStatus,
  videoPromptError,
  onRetrySection,
  onRetryPrompts,
  onRetryVideoPrompts,
  onRegenerateMainSection,
  onRegenerateShortSection,
  onSaveToDrive,
  onNewProject,
  onOpenSettings,
  onMainHookFeedback,
  onShortHookFeedback,
  onGenerateImagePrompts,
  onUpdateMasterVisualStyle,
  onToggleSharedVisualPrompts,
  onSaveABPair,
  onGenerateVideoBible,
  onUpdateVideoBible,
  onApplyBibleToAllPrompts,
  onGenerateVideoPrompts,
  onRegenerateVideoSegment,
  onUpdateVideoSegment,
}: MultiPlatformResultsProps) {
  const mp = project.multiPlatform!;
  const [activeGroup, setActiveGroup] = useState<TopGroupKey>('main');
  const [mainTab, setMainTab] = useState<MainSubTab>('hooks');
  const [shortTab, setShortTab] = useState<ShortSubTab>('hooks');

  const [copiedAll, setCopiedAll] = useState(false);
  const [copiedSub, setCopiedSub] = useState<string | null>(null);
  const [copiedPromptId, setCopiedPromptId] = useState<string | null>(null);
  const [masterStyleDraft, setMasterStyleDraft] = useState(
    project.content.masterVisualStyle || ''
  );
  const [checkedItems, setCheckedItems] = useState<Record<number, boolean>>({});

  // Modal ส่งออก JSON สำหรับตัดต่อ
  const [showJsonModal, setShowJsonModal] = useState(false);
  const [copiedJson, setCopiedJson] = useState(false);

  // ตัวจับคู่ A/B
  const [showABBuilder, setShowABBuilder] = useState(false);
  const [titleAIdx, setTitleAIdx] = useState(0);
  const [thumbAIdx, setThumbAIdx] = useState(0);
  const [titleBIdx, setTitleBIdx] = useState(1);
  const [thumbBIdx, setThumbBIdx] = useState(1);
  const [abSavedNotice, setAbSavedNotice] = useState(false);

  useEffect(() => {
    setMasterStyleDraft(project.content.masterVisualStyle || '');
  }, [project.id, project.content.masterVisualStyle]);

  const { topic, durationMinutes, channelProfileName, createdAt, content, driveInfo } = project;

  const platformSummary = mp.selectedPlatforms
    .map((id) => {
      const cfg = getPlatformConfig(id, mp.facebookAspectRatio);
      return `${cfg.shortLabel} (${cfg.aspectRatio})`;
    })
    .join(' · ');

  const activeShortClip = activeGroup.startsWith('short_')
    ? mp.shortClips.find((c) => c.clipNumber === Number(activeGroup.replace('short_', ''))) ??
      mp.shortClips[0]
    : null;

  const handleCopyAll = async () => {
    const text = buildPlainTextExport(
      topic,
      durationMinutes,
      content,
      project.platform,
      channelProfileName,
      mp
    );
    await navigator.clipboard.writeText(text);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 2000);
  };

  const handleDownloadFile = (extension: 'doc' | 'html') => {
    const html = buildExportHtml(
      topic,
      durationMinutes,
      createdAt,
      content,
      project.platform,
      channelProfileName,
      mp
    );
    const mime =
      extension === 'doc' ? 'application/msword;charset=utf-8' : 'text/html;charset=utf-8';
    const blob = new Blob(['\ufeff', html], { type: mime });
    const url = URL.createObjectURL(blob);
    const safeTopic = topic.replace(/[\\/:*?"<>|]/g, '_').slice(0, 60);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${safeTopic} – แพ็กเกจหลายแพลตฟอร์ม.${extension}`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const editorJsonString = showJsonModal ? buildEditorJsonExport(project) : '';

  const handleCopyEditorJson = async () => {
    await navigator.clipboard.writeText(buildEditorJsonExport(project));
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
    a.download = `${safeTopic} – multi-platform-editor.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  const handleCopyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedSub(id);
    setTimeout(() => setCopiedSub(null), 2000);
  };

  const handleCopyPrompt = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedPromptId(id);
    setTimeout(() => setCopiedPromptId(null), 2000);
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

  // เรนเดอร์บล็อกพรอมต์ภาพที่ใช้ร่วมกันระหว่างคลิปหลักและคลิปสั้นแต่ละอัน
  const renderPromptsPanel = (
    targetKey: 'main' | `short_${number}`,
    scenes: StoryboardScene[],
    nativeAspectRatio: '16:9' | '9:16'
  ) => {
    const hasPrompts = scenes.some((sc) => Boolean(sc.imagePrompt));
    const effectiveRatio = mp.sharedVisualPrompts ? '16:9 (ครอปกลางเป็น 9:16 ได้)' : nativeAspectRatio;
    const isTargetAllLoading =
      isGeneratingPrompts &&
      (generatingPromptTarget === `${targetKey}:all` ||
        generatingPromptTarget === 'all_clips');

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
          <div>
            <h2
              className="text-lg font-semibold text-slate-50"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              พรอมต์ภาพประกอบ ({effectiveRatio})
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              สไตล์ภาพหลักคงที่ทั้งคลิปหลักและคลิปสั้นทุกแพลตฟอร์ม ({scenes.length} ฉาก)
            </p>
          </div>
          {hasPrompts && (
            <button
              type="button"
              onClick={() =>
                handleCopyPrompt(
                  `${targetKey}:all`,
                  scenes
                    .filter((s) => s.imagePrompt)
                    .map((s) => `Scene ${s.sceneNumber} (${s.timeRange}):\n${s.imagePrompt}`)
                    .join('\n\n')
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {copiedPromptId === `${targetKey}:all` ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>คัดลอกคลิปนี้ทั้งหมดแล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>คัดลอกพรอมต์คลิปนี้</span>
                </>
              )}
            </button>
          )}
        </div>

        {/* ควบคุม Master Visual Style + โหมดใช้ภาพร่วมกัน */}
        <div className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-end gap-3">
            <div className="flex-1">
              <label
                htmlFor={`master-style-${targetKey}`}
                className="block text-xs font-medium text-slate-300 mb-1.5"
              >
                สไตล์ภาพหลัก (Master Visual Style — ใช้คุมโทนเดียวกันทุกแพลตฟอร์ม)
              </label>
              <input
                id={`master-style-${targetKey}`}
                type="text"
                value={masterStyleDraft}
                onChange={(e) => {
                  setMasterStyleDraft(e.target.value);
                  onUpdateMasterVisualStyle(e.target.value);
                }}
                placeholder="เช่น Cinematic moody horror, 35mm film grain, volumetric fog, teal and amber"
                className="w-full bg-[#131722] border border-slate-700 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-mono text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={isGeneratingPrompts}
                onClick={() =>
                  onGenerateImagePrompts(targetKey, masterStyleDraft, mp.sharedVisualPrompts)
                }
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-60 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap"
              >
                {isTargetAllLoading ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>กำลังสร้างพรอมต์คลิปนี้...</span>
                  </>
                ) : (
                  <>
                    <ImageIcon className="w-3.5 h-3.5" />
                    <span>สร้างพรอมต์คลิปนี้ทุกฉาก</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={isGeneratingPrompts}
                onClick={() =>
                  onGenerateImagePrompts('all_clips', masterStyleDraft, mp.sharedVisualPrompts)
                }
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#131722] border border-amber-400/40 text-amber-300 rounded-lg hover:bg-amber-400/10 disabled:opacity-60 cursor-pointer whitespace-nowrap"
              >
                {isGeneratingPrompts && generatingPromptTarget === 'all_clips' ? (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    <span>กำลังสร้างครบทุกคลิป...</span>
                  </>
                ) : (
                  <span>สร้างพรอมต์ครบทุกคลิป</span>
                )}
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-800/80 text-xs">
            <label className="flex items-center gap-2 text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={mp.sharedVisualPrompts}
                onChange={(e) => onToggleSharedVisualPrompts(e.target.checked)}
                className="h-4 w-4 rounded border-slate-600 bg-slate-900 accent-amber-400 cursor-pointer"
              />
              <span>
                <strong>ภาพประกอบใช้ร่วมกันได้</strong>{' '}
                <span className="text-slate-400">
                  (เปิด = ภาพแนวนอน 16:9 วางจุดสำคัญตรงกลางเพื่อครอปเป็น 9:16 ได้ / ปิด = แยกสัดส่วนตามแพลตฟอร์ม)
                </span>
              </span>
            </label>

            <button
              type="button"
              onClick={() =>
                handleCopyPrompt(
                  'all_clips_copy',
                  buildAllImagePromptsText(content, mp) || 'ยังไม่มีพรอมต์ที่สร้างไว้'
                )
              }
              className="text-slate-400 hover:text-slate-200 underline underline-offset-4 cursor-pointer whitespace-nowrap"
            >
              {copiedPromptId === 'all_clips_copy'
                ? 'คัดลอกพรอมต์ทุกคลิปแล้ว'
                : 'คัดลอกพรอมต์ทุกคลิปที่มี'}
            </button>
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

        {/* รายการพรอมต์ต่อฉาก */}
        <div className="space-y-3">
          {scenes.map((scene) => {
            const sceneKey = `${targetKey}:${scene.sceneNumber}`;
            const isSceneLoading =
              isGeneratingPrompts && generatingPromptTarget === sceneKey;
            return (
              <div
                key={scene.sceneNumber}
                className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-2.5"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-baseline gap-2.5 text-xs">
                    <span className="font-mono tabular-nums font-semibold text-amber-400">
                      ฉากที่ {scene.sceneNumber}
                    </span>
                    <span className="font-mono tabular-nums text-slate-400">
                      {scene.timeRange}
                    </span>
                    <span aria-hidden="true" className="text-slate-600">
                      ·
                    </span>
                    <span className="text-slate-300">{scene.visualAndCamera}</span>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {scene.imagePrompt && (
                      <button
                        type="button"
                        onClick={() => handleCopyPrompt(sceneKey, scene.imagePrompt!)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs bg-[#131722] border border-slate-700 text-slate-200 rounded-md hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                      >
                        {copiedPromptId === sceneKey ? (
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
                    )}

                    <button
                      type="button"
                      disabled={isGeneratingPrompts}
                      onClick={() =>
                        onGenerateImagePrompts(
                          targetKey,
                          masterStyleDraft,
                          mp.sharedVisualPrompts,
                          [scene.sceneNumber]
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-amber-400/10 border border-amber-400/30 text-amber-300 rounded-md hover:bg-amber-400/20 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      {isSceneLoading ? (
                        <>
                          <Loader2 className="w-3 h-3 animate-spin" />
                          <span>กำลังสร้าง...</span>
                        </>
                      ) : (
                        <span>{scene.imagePrompt ? 'สร้างใหม่' : 'สร้างพรอมต์ภาพ'}</span>
                      )}
                    </button>
                  </div>
                </div>

                {scene.imagePrompt ? (
                  <p className="font-mono text-xs text-slate-200 bg-[#131722] border border-slate-800 rounded p-3 leading-relaxed">
                    {scene.imagePrompt}
                  </p>
                ) : (
                  <p className="text-xs text-slate-500">
                    ยังไม่ได้สร้างพรอมต์ภาพสำหรับฉากนี้ — กด “สร้างพรอมต์ภาพ” หรือ “สร้างพรอมต์คลิปนี้ทุกฉาก”
                  </p>
                )}
              </div>
            );
          })}
        </div>
      </div>
    );
  };

  return (
    <section className="max-w-[1240px] mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-6">
      {/* ส่วนหัวโปรเจกต์หลายแพลตฟอร์ม */}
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
              <span className="text-amber-300 font-medium">{platformSummary}</span>
              {channelProfileName && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>ช่อง {channelProfileName}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>คลิปหลัก {formatDurationLabel(durationMinutes)}</span>
              <span aria-hidden="true">·</span>
              <span>
                คลิปสั้น {mp.shortClips.length} คลิป ({mp.shortDurationSeconds} วิ)
              </span>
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

        {/* Google Drive + ทางสำรอง + JSON */}
        <div className="pt-4 border-t border-slate-800/80 flex flex-col xl:flex-row xl:items-center justify-between gap-4">
          <div className="flex-1 min-w-0">
            {isSavingToDrive ? (
              <div className="flex items-center gap-2.5 text-sm text-amber-300">
                <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                <span>กำลังอัปโหลดแพ็กเกจหลายแพลตฟอร์มเป็น Google Doc เดียวลง Drive…</span>
              </div>
            ) : driveInfo ? (
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2 text-sm text-emerald-400 font-medium">
                  <Check className="w-4 h-4 shrink-0" />
                  <span>บันทึก Google Doc รวมทุกคลิปเรียบร้อย ({driveInfo.folderName})</span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={driveInfo.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 rounded-lg hover:bg-emerald-500/25 whitespace-nowrap"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>เปิดไฟล์ใน Google Docs</span>
                  </a>
                  <a
                    href={driveInfo.folderUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 whitespace-nowrap"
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
                    บันทึกทุกคลิปและแผนโพสต์ลง Google Doc ไฟล์เดียว
                  </span>
                )}
                <button
                  type="button"
                  onClick={onSaveToDrive}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap self-start shrink-0"
                >
                  <UploadCloud className="w-3.5 h-3.5" />
                  <span>บันทึกลง Google Drive</span>
                </button>
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleCopyAll}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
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
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              <span>ดาวน์โหลด .doc</span>
            </button>

            <button
              type="button"
              onClick={() => handleDownloadFile('html')}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5 text-slate-400" />
              <span>.html</span>
            </button>

            <button
              type="button"
              onClick={() => setShowJsonModal(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#1A202E] border border-amber-400/40 text-amber-300 rounded-lg hover:bg-amber-400/10 cursor-pointer whitespace-nowrap"
            >
              <Code2 className="w-3.5 h-3.5" />
              <span>ส่งออก JSON สำหรับตัดต่อ</span>
            </button>
          </div>
        </div>
      </div>

      {Boolean(regeneratingKey) && liveStatus && (
        <div className="flex items-center gap-2.5 p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs sm:text-sm text-amber-200">
          <Loader2 className="w-4 h-4 text-amber-400 animate-spin shrink-0" />
          <span>{liveStatus}</span>
        </div>
      )}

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
              disabled={Boolean(regeneratingKey)}
              onClick={onRetrySection}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-red-500/20 hover:bg-red-500/30 border border-red-400/40 text-red-100 rounded-lg cursor-pointer whitespace-nowrap shrink-0 disabled:opacity-50"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>ลองใหม่เฉพาะส่วนที่ล้มเหลว</span>
            </button>
          )}
        </div>
      )}

      {/* กลุ่มบนสุด: แผนโพสต์ / คลิปหลัก (แนวนอน) / คลิปสั้นที่ 1, 2, 3... (แนวตั้ง) */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveGroup('main')}
          className={`min-h-[42px] px-4 py-2 text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
            activeGroup === 'main'
              ? 'bg-amber-400 text-[#0B0E14] border-amber-400'
              : 'bg-[#131722] text-slate-300 border-slate-800 hover:border-slate-700 hover:text-slate-100'
          }`}
        >
          คลิปหลัก (แนวนอน 16:9)
        </button>

        {mp.shortClips.map((sc) => {
          const key: TopGroupKey = `short_${sc.clipNumber}`;
          const isActive = activeGroup === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setActiveGroup(key)}
              className={`min-h-[42px] px-4 py-2 text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
                isActive
                  ? 'bg-amber-400 text-[#0B0E14] border-amber-400'
                  : 'bg-[#131722] text-slate-300 border-slate-800 hover:border-slate-700 hover:text-slate-100'
              }`}
            >
              คลิปสั้นที่ {sc.clipNumber} (แนวตั้ง 9:16)
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => setActiveGroup('plan')}
          className={`min-h-[42px] px-4 py-2 text-sm font-semibold rounded-xl border transition-colors whitespace-nowrap cursor-pointer ${
            activeGroup === 'plan'
              ? 'bg-sky-400 text-[#0B0E14] border-sky-400'
              : 'bg-[#131722] text-sky-300 border-sky-500/30 hover:border-sky-400/60'
          }`}
        >
          ตารางแผนโพสต์ ({mp.postingPlan.length})
        </button>
      </div>

      {/* ===== กลุ่ม: ตารางแผนโพสต์ ===== */}
      {activeGroup === 'plan' && (
        <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
            <div>
              <h2
                className="text-lg font-semibold text-slate-50"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                ตารางแผนโพสต์ (Multi-Platform Posting Plan)
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                ลำดับวันเวลาที่แนะนำ แพลตฟอร์ม ความยาว ช่วงที่ตัดมาจากคลิปหลัก และแคปชันแนะนำ
              </p>
            </div>
            <button
              type="button"
              onClick={() =>
                handleCopyText(
                  'posting_plan',
                  mp.postingPlan
                    .map(
                      (r) =>
                        `${r.order}. [${r.daySchedule}] ${r.clipLabel} -> ${r.platformLabel} (${r.aspectRatio}, ${r.durationText}, ตัดจาก: ${r.sourceTimestampRange})\nชื่อ/แคปชัน: ${r.recommendedTitleOrCaption}\nกลยุทธ์: ${r.strategyNote}`
                    )
                    .join('\n\n')
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
            >
              {copiedSub === 'posting_plan' ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span>คัดลอกแผนโพสต์แล้ว</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5 text-slate-400" />
                  <span>คัดลอกแผนโพสต์</span>
                </>
              )}
            </button>
          </div>

          <div className="hidden md:block overflow-x-auto border border-slate-800 rounded-lg">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-[#0B0E14] border-b border-slate-800 text-xs font-semibold text-slate-300">
                  <th className="py-3 px-3 w-14 text-center">ลำดับ</th>
                  <th className="py-3 px-3 min-w-[140px]">วัน/เวลาที่ควรลง</th>
                  <th className="py-3 px-3 min-w-[120px]">คลิป</th>
                  <th className="py-3 px-3 min-w-[130px]">แพลตฟอร์ม</th>
                  <th className="py-3 px-3 w-24">ความยาว</th>
                  <th className="py-3 px-3 w-28">ช่วงที่ตัดมา</th>
                  <th className="py-3 px-3 min-w-[260px]">ชื่อคลิป / แคปชันที่แนะนำ & กลยุทธ์</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-800/80">
                {mp.postingPlan.map((row) => (
                  <tr key={row.order} className="hover:bg-[#1A202E]/60 align-top">
                    <td className="py-3.5 px-3 text-center font-mono tabular-nums font-semibold text-amber-400">
                      {row.order}
                    </td>
                    <td className="py-3.5 px-3 font-medium text-slate-100">{row.daySchedule}</td>
                    <td className="py-3.5 px-3 text-slate-200">{row.clipLabel}</td>
                    <td className="py-3.5 px-3 text-xs">
                      <span className="text-amber-300 font-medium">{row.platformLabel}</span>
                      <span className="text-slate-500 block font-mono">{row.aspectRatio}</span>
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-xs text-slate-300">
                      {row.durationText}
                    </td>
                    <td className="py-3.5 px-3 font-mono tabular-nums text-xs text-sky-300 whitespace-nowrap">
                      {row.sourceTimestampRange}
                    </td>
                    <td className="py-3.5 px-3 space-y-1">
                      <p className="text-slate-100 font-medium">{row.recommendedTitleOrCaption}</p>
                      <p className="text-xs text-slate-400">{row.strategyNote}</p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="md:hidden space-y-3">
            {mp.postingPlan.map((row) => (
              <div
                key={row.order}
                className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-2 text-xs"
              >
                <div className="flex items-center justify-between font-mono tabular-nums">
                  <span className="text-amber-400 font-semibold">
                    #{row.order} · {row.daySchedule}
                  </span>
                  <span className="text-slate-400">
                    {row.platformLabel} ({row.aspectRatio})
                  </span>
                </div>
                <p className="text-sm font-semibold text-slate-100">
                  {row.recommendedTitleOrCaption}
                </p>
                <p className="text-slate-300">
                  {row.clipLabel} · {row.durationText} · ตัดจาก: {row.sourceTimestampRange}
                </p>
                <p className="text-slate-400">{row.strategyNote}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ===== กลุ่ม: คลิปหลัก (แนวนอน) ===== */}
      {activeGroup === 'main' && (
        <div className="space-y-4">
          <div
            role="tablist"
            className="flex items-center gap-1.5 p-1.5 bg-[#131722] border border-slate-800 rounded-xl overflow-x-auto"
          >
            {(
              [
                { id: 'hooks', label: 'Hook 5 แบบ' },
                { id: 'structure', label: 'โครงเรื่อง' },
                { id: 'script', label: 'สคริปต์เต็ม' },
                { id: 'storyboard', label: 'สตอรี่บอร์ด (16:9)' },
                { id: 'prompts', label: 'พรอมต์ภาพ' },
                { id: 'video-prompts', label: 'พรอมต์วิดีโอ' },
                { id: 'packaging', label: 'ชื่อ & หน้าปก' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={mainTab === t.id}
                onClick={() => setMainTab(t.id)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  mainTab === t.id
                    ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-[#1A202E]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7">
            {/* MAIN: HOOKS */}
            {mainTab === 'hooks' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-50">
                      Hook คลิปหลัก (3-5 วินาทีแรก)
                    </h2>
                    <p className="text-xs text-slate-400 mt-0.5">
                      กด 👍 เพื่อเก็บเข้า “คลัง Hook ที่เวิร์ก” ให้ AI เรียนรู้สไตล์ของคุณ
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText('main:hooks', buildSectionCopyText('hooks', content))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                    >
                      {copiedSub === 'main:hooks' ? (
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
                      disabled={Boolean(regeneratingKey)}
                      onClick={() => onRegenerateMainSection('hooks')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg hover:bg-amber-400/20 disabled:opacity-50 cursor-pointer whitespace-nowrap"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${regeneratingKey === 'main:hooks' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {regeneratingKey === 'main:hooks' ? 'กำลังคิดใหม่...' : 'คิดใหม่เฉพาะส่วนนี้'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {content.hooks.map((hook, idx) => (
                    <article
                      key={`${hook.id}-${idx}`}
                      className={`p-5 rounded-xl border ${
                        hook.feedback === 'down'
                          ? 'bg-[#0B0E14]/60 border-slate-800/50 opacity-65'
                          : hook.isRecommended
                            ? 'bg-amber-400/[0.06] border-amber-400/50'
                            : 'bg-[#0B0E14] border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                        <div className="flex flex-wrap items-baseline gap-2 text-sm">
                          <span className="font-mono tabular-nums font-semibold text-amber-400">
                            0{idx + 1}.
                          </span>
                          <span className="font-semibold text-slate-100">{hook.technique}</span>
                          {hook.isRecommended && (
                            <span className="text-xs font-semibold text-amber-300">
                              · แนะนำว่าดีที่สุด
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => onMainHookFeedback(idx, hook, 'up')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border cursor-pointer ${
                              hook.feedback === 'up'
                                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                : 'bg-[#131722] border-slate-700 text-slate-300'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>{hook.feedback === 'up' ? 'เก็บแล้ว' : 'ชอบ'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => onMainHookFeedback(idx, hook, 'down')}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border cursor-pointer ${
                              hook.feedback === 'down'
                                ? 'bg-red-500/20 border-red-500/50 text-red-300'
                                : 'bg-[#131722] border-slate-700 text-slate-400'
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-base font-medium text-slate-50 leading-relaxed mb-3">
                        “{hook.spokenLine}”
                      </p>
                      <div className="grid sm:grid-cols-2 gap-3 pt-3 border-t border-slate-800/80 text-xs sm:text-sm text-slate-300">
                        <p>
                          <span className="text-slate-500 block text-xs">ภาพที่เห็น:</span>
                          {hook.visualAction}
                        </p>
                        <p>
                          <span className="text-slate-500 block text-xs">เหตุผลที่หยุดคนดูได้:</span>
                          {hook.whyItWorks}
                        </p>
                      </div>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* MAIN: STRUCTURE */}
            {mainTab === 'structure' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <h2 className="text-lg font-semibold text-slate-50">
                    โครงเรื่องคลิปหลักและจังหวะ Retention
                  </h2>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText('main:structure', buildSectionCopyText('structure', content))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>{copiedSub === 'main:structure' ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(regeneratingKey)}
                      onClick={() => onRegenerateMainSection('structure')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${regeneratingKey === 'main:structure' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {regeneratingKey === 'main:structure' ? 'กำลังคิดใหม่...' : 'คิดใหม่เฉพาะส่วนนี้'}
                      </span>
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-slate-800/80">
                  {content.structure.map((seg, idx) => (
                    <div key={idx} className="py-4 first:pt-1 last:pb-1 space-y-2">
                      <div className="flex flex-wrap items-baseline gap-2.5 text-sm">
                        <span className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                          {seg.timeRange}
                        </span>
                        <span className="font-semibold text-slate-50">{seg.phase}</span>
                        <span className="text-xs text-slate-400">· {seg.goal}</span>
                      </div>
                      <p className="text-sm text-slate-200">{seg.summary}</p>
                      <p className="text-xs text-slate-300 bg-[#0B0E14] border border-slate-800 rounded px-3 py-2">
                        <strong className="text-amber-300">{seg.retentionDeviceType}:</strong>{' '}
                        {seg.retentionDeviceDetail}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* MAIN: SCRIPT */}
            {mainTab === 'script' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-50">สคริปต์เต็มคลิปหลัก</h2>
                    <p className="text-xs text-slate-400 tabular-nums">
                      ประมาณ {content.totalEstimatedWords} คำ ({content.targetDurationText})
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText('main:script', buildSectionCopyText('script', content))
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>{copiedSub === 'main:script' ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(regeneratingKey)}
                      onClick={() => onRegenerateMainSection('script')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${regeneratingKey === 'main:script' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {regeneratingKey === 'main:script' ? 'กำลังคิดใหม่...' : 'คิดใหม่เฉพาะส่วนนี้'}
                      </span>
                    </button>
                  </div>
                </div>
                <div className="divide-y divide-slate-800/80">
                  {content.script.map((line, idx) => (
                    <div
                      key={idx}
                      className="py-3.5 grid grid-cols-1 md:grid-cols-[115px_170px_1fr_60px] gap-2 md:gap-4 items-baseline"
                    >
                      <span className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                        {line.timestamp}
                      </span>
                      <span className="text-xs text-slate-400">{line.speakerNote}</span>
                      <span className="text-sm sm:text-base text-slate-100 leading-relaxed">
                        {line.spokenText}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 md:text-right">
                        {line.wordCount} คำ
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* MAIN: STORYBOARD */}
            {mainTab === 'storyboard' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <h2 className="text-lg font-semibold text-slate-50">
                      สตอรี่บอร์ดคลิปหลัก (แนวนอน 16:9)
                    </h2>
                    <p className="text-xs text-slate-400">
                      สัดส่วนภาพ 16:9 สำหรับคลิปยาว ({content.storyboard.length} ฉาก)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          'main:storyboard',
                          buildSectionCopyText('storyboard', content)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>{copiedSub === 'main:storyboard' ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(regeneratingKey)}
                      onClick={() => onRegenerateMainSection('storyboard')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${regeneratingKey === 'main:storyboard' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {regeneratingKey === 'main:storyboard' ? 'กำลังคิดใหม่...' : 'คิดใหม่เฉพาะส่วนนี้'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="hidden md:block overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#0B0E14] border-b border-slate-800 text-xs font-semibold text-slate-300">
                        <th className="py-3 px-3 w-12 text-center">ฉาก</th>
                        <th className="py-3 px-3 w-28">ช่วงเวลา</th>
                        <th className="py-3 px-3">ภาพ / มุมกล้อง (16:9)</th>
                        <th className="py-3 px-3">บทพูด</th>
                        <th className="py-3 px-3">ข้อความบนจอ</th>
                        <th className="py-3 px-3">เสียง / เพลง</th>
                        <th className="py-3 px-3">หมายเหตุตัดต่อ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {content.storyboard.map((sc) => (
                        <tr key={sc.sceneNumber} className="align-top hover:bg-[#1A202E]/60">
                          <td className="py-3 px-3 text-center font-mono tabular-nums font-semibold text-amber-400">
                            {sc.sceneNumber}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-300 whitespace-nowrap">
                            {sc.timeRange}
                          </td>
                          <td className="py-3 px-3 text-slate-200">{sc.visualAndCamera}</td>
                          <td className="py-3 px-3 text-slate-100">{sc.dialogue}</td>
                          <td className="py-3 px-3 text-amber-200 font-medium">{sc.textOverlay}</td>
                          <td className="py-3 px-3 text-xs text-slate-300">{sc.soundAndMusic}</td>
                          <td className="py-3 px-3 text-xs text-slate-400">{sc.editingNotes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden space-y-3">
                  {content.storyboard.map((sc) => (
                    <div
                      key={sc.sceneNumber}
                      className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-2 text-xs"
                    >
                      <div className="flex justify-between font-mono text-amber-400">
                        <span>ฉากที่ {sc.sceneNumber}</span>
                        <span className="text-slate-400">{sc.timeRange}</span>
                      </div>
                      <p className="text-sm text-slate-100 font-medium">{sc.dialogue}</p>
                      <p className="text-slate-300">ภาพ: {sc.visualAndCamera}</p>
                      <p className="text-amber-200">ข้อความบนจอ: {sc.textOverlay}</p>
                      <p className="text-slate-400">
                        เสียง: {sc.soundAndMusic} · ตัดต่อ: {sc.editingNotes}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* MAIN: PROMPTS */}
            {mainTab === 'prompts' &&
              renderPromptsPanel('main', content.storyboard, '16:9')}

            {/* MAIN: VIDEO PROMPTS (10s Live-Action) */}
            {mainTab === 'video-prompts' && (
              <VideoPromptsPanel
                clipLabel="คลิปหลัก (แนวนอน 16:9)"
                aspectRatio="16:9"
                bible={content.videoBible}
                pack={content.videoPromptPack}
                isGeneratingBible={isGeneratingVideoBible}
                isGeneratingVideoPrompts={generatingVideoPromptTarget === 'main'}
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

            {/* MAIN: PACKAGING (TITLES, THUMBNAILS, A/B, CHECKLIST) */}
            {mainTab === 'packaging' && (
              <div className="space-y-7">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <h2 className="text-lg font-semibold text-slate-50">
                    ชื่อคลิป หน้าปก และทดสอบ A/B
                  </h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setShowABBuilder((v) => !v)}
                      className="px-3 py-1.5 text-xs font-semibold bg-sky-500/15 border border-sky-500/40 text-sky-300 rounded-lg cursor-pointer"
                    >
                      {showABBuilder ? 'ปิดตัวจับคู่ A/B' : 'จับคู่ A/B'}
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          'main:packaging',
                          buildSectionCopyText('packaging', content)
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>{copiedSub === 'main:packaging' ? 'คัดลอกแล้ว' : 'คัดลอก'}</span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(regeneratingKey)}
                      onClick={() => onRegenerateMainSection('packaging')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${regeneratingKey === 'main:packaging' ? 'animate-spin' : ''}`}
                      />
                      <span>
                        {regeneratingKey === 'main:packaging' ? 'กำลังคิดใหม่...' : 'คิดใหม่เฉพาะส่วนนี้'}
                      </span>
                    </button>
                  </div>
                </div>

                {(showABBuilder || content.abTestPair) && (
                  <div className="bg-[#0B0E14] border border-sky-500/35 rounded-xl p-5 space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-sm font-semibold text-sky-300">ชุดทดสอบ A/B</h3>
                      {abSavedNotice && (
                        <span className="text-xs text-emerald-400">บันทึกคู่ A/B แล้ว</span>
                      )}
                    </div>
                    {showABBuilder ? (
                      <div className="space-y-4">
                        <div className="grid md:grid-cols-2 gap-4">
                          <div className="p-4 rounded-lg bg-[#131722] border border-slate-800 space-y-2.5">
                            <span className="text-xs font-mono text-amber-400">ชุด A</span>
                            <select
                              value={titleAIdx}
                              onChange={(e) => setTitleAIdx(Number(e.target.value))}
                              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
                            >
                              {content.titles.map((t, i) => (
                                <option key={i} value={i}>
                                  {i + 1}. {t.title}
                                </option>
                              ))}
                            </select>
                            <select
                              value={thumbAIdx}
                              onChange={(e) => setThumbAIdx(Number(e.target.value))}
                              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
                            >
                              {content.thumbnails.map((th, i) => (
                                <option key={i} value={i}>
                                  ปก {i + 1}: {th.textOnThumbnail} — {th.concept}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="p-4 rounded-lg bg-[#131722] border border-slate-800 space-y-2.5">
                            <span className="text-xs font-mono text-sky-400">ชุด B</span>
                            <select
                              value={titleBIdx}
                              onChange={(e) => setTitleBIdx(Number(e.target.value))}
                              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
                            >
                              {content.titles.map((t, i) => (
                                <option key={i} value={i}>
                                  {i + 1}. {t.title}
                                </option>
                              ))}
                            </select>
                            <select
                              value={thumbBIdx}
                              onChange={(e) => setThumbBIdx(Number(e.target.value))}
                              className="w-full bg-[#0B0E14] border border-slate-700 rounded px-2.5 py-2 text-xs text-slate-100"
                            >
                              {content.thumbnails.map((th, i) => (
                                <option key={i} value={i}>
                                  ปก {i + 1}: {th.textOnThumbnail} — {th.concept}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={handleSaveABClick}
                          className="px-4 py-2 bg-amber-400 text-[#0B0E14] text-xs font-semibold rounded-lg cursor-pointer"
                        >
                          บันทึกคู่ A/B ลงโปรเจกต์
                        </button>
                      </div>
                    ) : (
                      content.abTestPair && (
                        <div className="grid md:grid-cols-2 gap-4 text-xs sm:text-sm">
                          <div className="p-3.5 rounded bg-[#131722] border border-slate-800">
                            <span className="text-amber-400 font-mono text-xs">ชุด A:</span>{' '}
                            <p className="font-semibold text-slate-100 mt-1">
                              {content.abTestPair.pairA.title}
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                              ปก: {content.abTestPair.pairA.thumbnailConcept} (
                              {content.abTestPair.pairA.thumbnailText})
                            </p>
                          </div>
                          <div className="p-3.5 rounded bg-[#131722] border border-slate-800">
                            <span className="text-sky-400 font-mono text-xs">ชุด B:</span>{' '}
                            <p className="font-semibold text-slate-100 mt-1">
                              {content.abTestPair.pairB.title}
                            </p>
                            <p className="text-xs text-slate-400 mt-1">
                              ปก: {content.abTestPair.pairB.thumbnailConcept} (
                              {content.abTestPair.pairB.thumbnailText})
                            </p>
                          </div>
                        </div>
                      )
                    )}
                  </div>
                )}

                <div className="divide-y divide-slate-800/80 border border-slate-800 rounded-lg bg-[#0B0E14]">
                  {content.titles.map((t, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    >
                      <div>
                        <p className="text-sm sm:text-base font-medium text-slate-100">
                          {idx + 1}. {t.title}
                        </p>
                        <p className="text-xs text-slate-400">
                          {t.techniqueGroup ? `${t.techniqueGroup} · ` : ''}
                          {t.angle}
                        </p>
                      </div>
                      {typeof t.clickScore === 'number' && (
                        <span className="font-mono tabular-nums text-xs font-semibold text-amber-300 shrink-0">
                          {t.clickScore.toFixed(1)}/10
                        </span>
                      )}
                    </div>
                  ))}
                </div>

                <div className="grid md:grid-cols-3 gap-4">
                  {content.thumbnails.map((th, idx) => (
                    <div
                      key={idx}
                      className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-2 text-xs text-slate-300"
                    >
                      <span className="font-mono text-amber-400 font-semibold">
                        หน้าปกแบบที่ 0{idx + 1}
                      </span>
                      <p className="text-sm font-semibold text-slate-100">{th.concept}</p>
                      <p>{th.visualElements}</p>
                      <p className="text-amber-200 font-semibold">ข้อความ: {th.textOnThumbnail}</p>
                      {th.colorScheme && <p>สี: {th.colorScheme}</p>}
                    </div>
                  ))}
                </div>

                <div className="space-y-2">
                  <h3 className="text-sm font-semibold text-slate-200">เช็กลิสต์ก่อนโพสต์</h3>
                  {content.prePublishChecklist.map((check, idx) => (
                    <label
                      key={idx}
                      className="flex items-start gap-2.5 p-3 rounded-lg bg-[#0B0E14] border border-slate-800 cursor-pointer text-xs sm:text-sm"
                    >
                      <input
                        type="checkbox"
                        checked={Boolean(checkedItems[idx])}
                        onChange={() =>
                          setCheckedItems((prev) => ({ ...prev, [idx]: !prev[idx] }))
                        }
                        className="mt-0.5 h-4 w-4 accent-amber-400"
                      />
                      <div>
                        <span
                          className={
                            checkedItems[idx] ? 'line-through text-slate-500' : 'text-slate-100'
                          }
                        >
                          {check.item}
                        </span>
                        <span className="block text-xs text-slate-400">{check.reason}</span>
                      </div>
                    </label>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ===== กลุ่ม: คลิปสั้น (แนวตั้ง) คลิปที่ 1, 2, 3... ===== */}
      {activeShortClip && (
        <div className="space-y-4">
          {/* สรุปหัวข้อคลิปสั้นและช่วงที่ตัดมาจากคลิปหลัก */}
          <div className="bg-[#131722] border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1">
              <div className="flex flex-wrap items-baseline gap-2 text-xs font-mono tabular-nums">
                <span className="text-amber-400 font-semibold">
                  คลิปสั้นที่ {activeShortClip.clipNumber}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-sky-300">
                  ตัดจากคลิปหลักช่วง {activeShortClip.sourceTimestampRange}
                </span>
                <span className="text-slate-600">·</span>
                <span className="text-slate-300">
                  {activeShortClip.targetDurationSeconds} วินาที (~
                  {activeShortClip.totalEstimatedWords} คำ)
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-bold text-slate-50">
                {activeShortClip.title}
              </h2>
              <p className="text-xs text-slate-400">{activeShortClip.whyThisSegment}</p>
            </div>
          </div>

          {/* แท็บย่อยของคลิปสั้นแต่ละอัน */}
          <div
            role="tablist"
            className="flex items-center gap-1.5 p-1.5 bg-[#131722] border border-slate-800 rounded-xl overflow-x-auto"
          >
            {(
              [
                { id: 'hooks', label: 'Hook (1-2 วิ)' },
                { id: 'script', label: 'สคริปต์' },
                { id: 'storyboard', label: 'สตอรี่บอร์ด (9:16 Safe Zone)' },
                { id: 'prompts', label: 'พรอมต์ภาพ' },
                { id: 'video-prompts', label: 'พรอมต์วิดีโอ' },
                { id: 'adaptations', label: 'CTA & แฮชแท็กแต่ละแพลตฟอร์ม' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={shortTab === t.id}
                onClick={() => setShortTab(t.id)}
                className={`min-h-[38px] px-3.5 py-1.5 text-xs sm:text-sm font-medium rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  shortTab === t.id
                    ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                    : 'text-slate-400 hover:text-slate-100 hover:bg-[#1A202E]'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7">
            {/* SHORT: HOOKS */}
            {shortTab === 'hooks' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-50">
                      Hook ใหม่สำหรับคลิปสั้นที่ {activeShortClip.clipNumber} (1-2 วินาทีแรก)
                    </h3>
                    <p className="text-xs text-slate-400">
                      เขียนใหม่เฉพาะจุดพีคนี้ ไม่ซ้ำประโยคเปิดคลิปหลัก
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          `short_${activeShortClip.clipNumber}:hooks`,
                          activeShortClip.hooks
                            .map((h, i) => `Hook #${i + 1} (${h.technique}): "${h.spokenLine}"`)
                            .join('\n\n')
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {copiedSub === `short_${activeShortClip.clipNumber}:hooks`
                          ? 'คัดลอกแล้ว'
                          : 'คัดลอก'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(regeneratingKey)}
                      onClick={() =>
                        onRegenerateShortSection(activeShortClip.clipNumber, 'hooks')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          regeneratingKey === `short_${activeShortClip.clipNumber}:hooks`
                            ? 'animate-spin'
                            : ''
                        }`}
                      />
                      <span>
                        {regeneratingKey === `short_${activeShortClip.clipNumber}:hooks`
                          ? 'กำลังคิดใหม่...'
                          : 'คิดใหม่เฉพาะส่วนนี้'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="space-y-4">
                  {activeShortClip.hooks.map((hook, idx) => (
                    <article
                      key={idx}
                      className={`p-5 rounded-xl border ${
                        hook.feedback === 'down'
                          ? 'bg-[#0B0E14]/60 border-slate-800/50 opacity-65'
                          : hook.isRecommended
                            ? 'bg-amber-400/[0.06] border-amber-400/50'
                            : 'bg-[#0B0E14] border-slate-800'
                      }`}
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 mb-2.5">
                        <div className="flex items-baseline gap-2 text-sm">
                          <span className="font-mono text-amber-400 font-semibold">
                            0{idx + 1}.
                          </span>
                          <span className="font-semibold text-slate-100">{hook.technique}</span>
                          {hook.isRecommended && (
                            <span className="text-xs font-semibold text-amber-300">· แนะนำ</span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              onShortHookFeedback(
                                activeShortClip.clipNumber,
                                idx,
                                hook,
                                'up'
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border cursor-pointer ${
                              hook.feedback === 'up'
                                ? 'bg-emerald-500/20 border-emerald-500/50 text-emerald-300'
                                : 'bg-[#131722] border-slate-700 text-slate-300'
                            }`}
                          >
                            <ThumbsUp className="w-3.5 h-3.5" />
                            <span>{hook.feedback === 'up' ? 'เก็บแล้ว' : 'ชอบ'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onShortHookFeedback(
                                activeShortClip.clipNumber,
                                idx,
                                hook,
                                'down'
                              )
                            }
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs rounded-lg border cursor-pointer ${
                              hook.feedback === 'down'
                                ? 'bg-red-500/20 border-red-500/50 text-red-300'
                                : 'bg-[#131722] border-slate-700 text-slate-400'
                            }`}
                          >
                            <ThumbsDown className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                      <p className="text-base font-medium text-slate-50 leading-relaxed mb-2.5">
                        “{hook.spokenLine}”
                      </p>
                      <p className="text-xs text-slate-300">
                        <span className="text-slate-500">ภาพ: </span>
                        {hook.visualAction} · <span className="text-slate-500">เหตุผล: </span>
                        {hook.whyItWorks}
                      </p>
                    </article>
                  ))}
                </div>
              </div>
            )}

            {/* SHORT: SCRIPT */}
            {shortTab === 'script' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-50">
                      สคริปต์คลิปสั้นที่ {activeShortClip.clipNumber} (
                      {activeShortClip.targetDurationSeconds} วินาที)
                    </h3>
                    <p className="text-xs text-slate-400">
                      จบในตัว มีจุดพีค Payoff และปิดด้วย CTA ชวนดูคลิปเต็มบน YouTube
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          `short_${activeShortClip.clipNumber}:script`,
                          activeShortClip.script
                            .map((l) => `[${l.timestamp}] (${l.speakerNote})\n${l.spokenText}`)
                            .join('\n\n')
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {copiedSub === `short_${activeShortClip.clipNumber}:script`
                          ? 'คัดลอกแล้ว'
                          : 'คัดลอก'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(regeneratingKey)}
                      onClick={() =>
                        onRegenerateShortSection(activeShortClip.clipNumber, 'script')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          regeneratingKey === `short_${activeShortClip.clipNumber}:script`
                            ? 'animate-spin'
                            : ''
                        }`}
                      />
                      <span>
                        {regeneratingKey === `short_${activeShortClip.clipNumber}:script`
                          ? 'กำลังคิดใหม่...'
                          : 'คิดใหม่เฉพาะส่วนนี้'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="divide-y divide-slate-800/80">
                  {activeShortClip.script.map((line, idx) => (
                    <div
                      key={idx}
                      className="py-3.5 grid grid-cols-1 md:grid-cols-[115px_170px_1fr_60px] gap-2 md:gap-4 items-baseline"
                    >
                      <span className="font-mono tabular-nums text-xs font-semibold text-amber-400">
                        {line.timestamp}
                      </span>
                      <span className="text-xs text-slate-400">{line.speakerNote}</span>
                      <span className="text-sm sm:text-base text-slate-100 leading-relaxed">
                        {line.spokenText}
                      </span>
                      <span className="text-xs font-mono tabular-nums text-slate-500 md:text-right">
                        {line.wordCount} คำ
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SHORT: STORYBOARD */}
            {shortTab === 'storyboard' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-50">
                      สตอรี่บอร์ดแนวตั้ง 9:16 (เปลี่ยนภาพทุก 3-5 วินาที · Safe Zone)
                    </h3>
                    <p className="text-xs text-slate-400">
                      ข้อความบนจอตัวใหญ่ วางในเขตปลอดภัยกลางจอ (หลบ UI ขอบบน-ขอบล่างของ TikTok/Shorts/Reels)
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        handleCopyText(
                          `short_${activeShortClip.clipNumber}:storyboard`,
                          activeShortClip.storyboard
                            .map(
                              (sc) =>
                                `ฉาก ${sc.sceneNumber} (${sc.timeRange})\nภาพ: ${sc.visualAndCamera}\nบทพูด: ${sc.dialogue}\nข้อความบนจอ (Safe Zone): ${sc.textOverlay}\nเสียง: ${sc.soundAndMusic}\nตัดต่อ: ${sc.editingNotes}`
                            )
                            .join('\n\n')
                        )
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#1A202E] border border-slate-700 text-slate-200 rounded-lg cursor-pointer"
                    >
                      <Copy className="w-3.5 h-3.5 text-slate-400" />
                      <span>
                        {copiedSub === `short_${activeShortClip.clipNumber}:storyboard`
                          ? 'คัดลอกแล้ว'
                          : 'คัดลอก'}
                      </span>
                    </button>
                    <button
                      type="button"
                      disabled={Boolean(regeneratingKey)}
                      onClick={() =>
                        onRegenerateShortSection(activeShortClip.clipNumber, 'storyboard')
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          regeneratingKey === `short_${activeShortClip.clipNumber}:storyboard`
                            ? 'animate-spin'
                            : ''
                        }`}
                      />
                      <span>
                        {regeneratingKey === `short_${activeShortClip.clipNumber}:storyboard`
                          ? 'กำลังคิดใหม่...'
                          : 'คิดใหม่เฉพาะส่วนนี้'}
                      </span>
                    </button>
                  </div>
                </div>

                <div className="hidden md:block overflow-x-auto border border-slate-800 rounded-lg">
                  <table className="w-full text-left border-collapse text-sm">
                    <thead>
                      <tr className="bg-[#0B0E14] border-b border-slate-800 text-xs font-semibold text-slate-300">
                        <th className="py-3 px-3 w-12 text-center">ฉาก</th>
                        <th className="py-3 px-3 w-28">ช่วงเวลา</th>
                        <th className="py-3 px-3">ภาพ / มุมกล้อง (9:16)</th>
                        <th className="py-3 px-3">บทพูด</th>
                        <th className="py-3 px-3">ข้อความบนจอ (Safe Zone)</th>
                        <th className="py-3 px-3">เสียง / เพลง</th>
                        <th className="py-3 px-3">หมายเหตุตัดต่อ</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/80">
                      {activeShortClip.storyboard.map((sc) => (
                        <tr key={sc.sceneNumber} className="align-top hover:bg-[#1A202E]/60">
                          <td className="py-3 px-3 text-center font-mono tabular-nums font-semibold text-amber-400">
                            {sc.sceneNumber}
                          </td>
                          <td className="py-3 px-3 font-mono tabular-nums text-xs text-slate-300 whitespace-nowrap">
                            {sc.timeRange}
                          </td>
                          <td className="py-3 px-3 text-slate-200">{sc.visualAndCamera}</td>
                          <td className="py-3 px-3 text-slate-100">{sc.dialogue}</td>
                          <td className="py-3 px-3 text-amber-200 font-medium">{sc.textOverlay}</td>
                          <td className="py-3 px-3 text-xs text-slate-300">{sc.soundAndMusic}</td>
                          <td className="py-3 px-3 text-xs text-slate-400">{sc.editingNotes}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <div className="md:hidden space-y-3">
                  {activeShortClip.storyboard.map((sc) => (
                    <div
                      key={sc.sceneNumber}
                      className="bg-[#0B0E14] border border-slate-800 rounded-lg p-4 space-y-2 text-xs"
                    >
                      <div className="flex justify-between font-mono text-amber-400">
                        <span>ฉากที่ {sc.sceneNumber}</span>
                        <span className="text-slate-400">{sc.timeRange}</span>
                      </div>
                      <p className="text-sm text-slate-100 font-medium">{sc.dialogue}</p>
                      <p className="text-slate-300">ภาพ: {sc.visualAndCamera}</p>
                      <p className="text-amber-200">ข้อความบนจอ (Safe Zone): {sc.textOverlay}</p>
                      <p className="text-slate-400">
                        เสียง: {sc.soundAndMusic} · ตัดต่อ: {sc.editingNotes}
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* SHORT: PROMPTS */}
            {shortTab === 'prompts' &&
              renderPromptsPanel(
                `short_${activeShortClip.clipNumber}`,
                activeShortClip.storyboard,
                '9:16'
              )}

            {/* SHORT: VIDEO PROMPTS (10s Live-Action 9:16 using shared Bible) */}
            {shortTab === 'video-prompts' && (
              <VideoPromptsPanel
                clipLabel={`คลิปสั้นที่ ${activeShortClip.clipNumber} (แนวตั้ง 9:16)`}
                aspectRatio="9:16"
                sharedCenterCrop={mp.sharedVisualPrompts}
                bible={content.videoBible}
                pack={activeShortClip.videoPromptPack}
                isGeneratingBible={isGeneratingVideoBible}
                isGeneratingVideoPrompts={
                  generatingVideoPromptTarget === `short_${activeShortClip.clipNumber}`
                }
                regeneratingSegmentNumber={
                  regeneratingVideoTarget?.startsWith(
                    `short_${activeShortClip.clipNumber}:`
                  )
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
                  onGenerateVideoPrompts(
                    `short_${activeShortClip.clipNumber}`,
                    bibleOverride
                  )
                }
                onRegenerateSegment={(seg) =>
                  onRegenerateVideoSegment(`short_${activeShortClip.clipNumber}`, seg)
                }
                onUpdateSegment={(seg) =>
                  onUpdateVideoSegment(`short_${activeShortClip.clipNumber}`, seg)
                }
              />
            )}

            {/* SHORT: PLATFORM ADAPTATIONS (CTA & HASHTAGS) */}
            {shortTab === 'adaptations' && (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-800">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-50">
                      CTA แคปชัน และแฮชแท็กสำหรับแต่ละแพลตฟอร์ม
                    </h3>
                    <p className="text-xs text-slate-400">
                      ปรับคำกระตุ้นการมีส่วนร่วมและแฮชแท็กเฉพาะแพลตฟอร์มของคลิปสั้นที่{' '}
                      {activeShortClip.clipNumber}
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={Boolean(regeneratingKey)}
                    onClick={() =>
                      onRegenerateShortSection(activeShortClip.clipNumber, 'adaptations')
                    }
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-amber-300 bg-amber-400/10 border border-amber-400/30 rounded-lg cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw
                      className={`w-3.5 h-3.5 ${
                        regeneratingKey === `short_${activeShortClip.clipNumber}:adaptations`
                          ? 'animate-spin'
                          : ''
                      }`}
                    />
                    <span>
                      {regeneratingKey === `short_${activeShortClip.clipNumber}:adaptations`
                        ? 'กำลังคิดใหม่...'
                        : 'คิดใหม่เฉพาะส่วนนี้'}
                    </span>
                  </button>
                </div>

                <div className="grid md:grid-cols-2 gap-4">
                  {activeShortClip.platformAdaptations.map((ad, i) => (
                    <div
                      key={i}
                      className="bg-[#0B0E14] border border-slate-800 rounded-xl p-4 space-y-3"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-sm font-semibold text-amber-300">
                          {ad.platformLabel} ({ad.aspectRatio})
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            handleCopyText(
                              `ad_${activeShortClip.clipNumber}_${i}`,
                              `${ad.suggestedTitleOrCaption}\n\nCTA: ${ad.cta}\n\n${ad.hashtags.join(' ')}`
                            )
                          }
                          className="text-xs text-slate-400 hover:text-slate-100 cursor-pointer"
                        >
                          {copiedSub === `ad_${activeShortClip.clipNumber}_${i}`
                            ? 'คัดลอกแล้ว'
                            : 'คัดลอก'}
                        </button>
                      </div>
                      <div className="space-y-1.5 text-xs sm:text-sm">
                        <p className="text-slate-100 font-medium">
                          {ad.suggestedTitleOrCaption}
                        </p>
                        <p className="text-slate-300">
                          <span className="text-slate-500">CTA ปิดท้าย: </span>
                          {ad.cta}
                        </p>
                        <p className="text-sky-300 text-xs">{ad.hashtags.join(' ')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Modal ส่งออก JSON สำหรับแอพตัดต่อ (แยกเป็นโปรเจกต์ต่อคลิป) */}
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
                  ส่งออก JSON สำหรับแอพตัดต่อ (Schema v2.0.0 — แยกโปรเจกต์ต่อคลิป)
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  รวมคลิปหลักและคลิปสั้นทั้งหมด แยกโปรเจกต์พร้อมระบุสัดส่วนภาพ แพลตฟอร์ม และพรอมต์ภาพ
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
