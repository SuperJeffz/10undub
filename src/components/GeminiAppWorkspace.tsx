import { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Film,
  Image as ImageIcon,
  Layers,
  Sparkles,
} from 'lucide-react';
import type { GenerateOptionsPayload } from './ComposerHome';
import { GeminiAppPromptBox, type GeminiAppImportOutcome } from './GeminiAppPromptModal';
import {
  buildFullSinglePrompt,
  buildGenerationPartPrompt,
  buildImagePromptsPrompt,
  buildShortsPackPrompt,
  buildStructureAndScriptPrompt,
  buildSystemInstruction,
  buildVideoBiblePrompt,
  buildVideoBibleSystemInstruction,
  buildVideoPromptsPrompt,
  buildVideoPromptsSystemInstruction,
  composeGeminiAppPrompt,
  FULL_CONTENT_JSON_SCHEMA,
  IMAGE_PROMPTS_JSON_SCHEMA,
  SECTION_JSON_SCHEMAS,
  SHORTS_PACK_JSON_SCHEMA,
  STRUCTURE_AND_SCRIPT_JSON_SCHEMA,
  VIDEO_BIBLE_JSON_SCHEMA,
  VIDEO_PROMPTS_JSON_SCHEMA,
} from '../shared/promptBuilders';
import {
  getPlatformConfig,
  type AspectRatio,
  type ChannelProfile,
  type GeminiAppGranularity,
  type GeneratedContent,
  type PlatformId,
  type RegenerateSectionKey,
  type SavedProject,
  type WinningHookItem,
} from '../types';
import {
  extractAndRepairGeminiJson,
  validateFullContentCompleteness,
  validateImagePromptsResult,
  validateSectionResult,
  validateShortsPackResult,
  validateVideoBibleResult,
  validateVideoPromptsResult,
} from '../utils/geminiAppJsonParser';

type SteppedKey =
  | 'hooks'
  | 'structure_script'
  | 'storyboard'
  | 'packaging'
  | 'shorts_pack'
  | 'visual_prompts';

type AllInOneKey = 'all_in_one_main' | 'shorts_pack';
type ActiveStepKey = AllInOneKey | SteppedKey;
type VisualStepSubMode = 'image_prompts' | 'video_bible' | 'video_prompts';

interface GeminiAppWorkspaceProps {
  options: GenerateOptionsPayload;
  granularity: GeminiAppGranularity;
  project: SavedProject;
  activeChannel: ChannelProfile | null;
  referenceHooks: WinningHookItem[];
  shortReferenceHooks: WinningHookItem[];
  onGranularityChange: (next: GeminiAppGranularity) => void;
  onUpdateProject: (updated: SavedProject) => void;
  onFinishToResults: (finalProject: SavedProject) => void;
  onBackToComposer: () => void;
}

function buildContextSummaryFromContent(content: GeneratedContent) {
  const recommendedHook =
    content.hooks.find((h) => h.isRecommended)?.spokenLine || content.hooks[0]?.spokenLine || '';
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

function buildMissingSectionsFollowUpPrompt(params: {
  missingSections: RegenerateSectionKey[];
  topic: string;
  durationMinutes: number;
  platformId: PlatformId;
  effectiveAspectRatio: AspectRatio;
  channelProfile: ChannelProfile | null;
  referenceHooks: WinningHookItem[];
  existingContent: GeneratedContent;
}): string {
  const systemInstruction = buildSystemInstruction(
    params.platformId,
    params.channelProfile,
    params.missingSections.includes('hooks') ? params.referenceHooks : []
  );
  const ctx = buildContextSummaryFromContent(params.existingContent);
  const instructions = params.missingSections
    .map((sec, idx) => {
      const partText = buildGenerationPartPrompt({
        part: sec,
        topic: params.topic,
        durationMinutes: params.durationMinutes,
        platformId: params.platformId,
        effectiveAspectRatio: params.effectiveAspectRatio,
        context: ctx,
      });
      return `${idx + 1}. ${partText}`;
    })
    .join('\n\n');

  const mergedProperties: Record<string, unknown> = {};
  const mergedRequired: string[] = [];
  for (const sec of params.missingSections) {
    const schema = SECTION_JSON_SCHEMAS[sec] as {
      properties?: Record<string, unknown>;
      required?: string[];
    };
    if (schema?.properties) {
      Object.assign(mergedProperties, schema.properties);
    }
    if (schema?.required) {
      mergedRequired.push(...schema.required);
    }
  }

  return composeGeminiAppPrompt({
    systemInstruction,
    userPrompt: `คำตอบก่อนหน้ายังขาดบางส่วน กรุณาส่งเฉพาะส่วนที่ยังขาดสำหรับหัวข้อ "${params.topic}" โดยให้ต่อเนื่องกับข้อมูลที่มีอยู่แล้ว:\n\n${instructions}`,
    outputSchema: {
      type: 'object',
      properties: mergedProperties,
      required: mergedRequired,
    },
  });
}

export function GeminiAppWorkspace({
  options,
  granularity,
  project,
  activeChannel,
  referenceHooks,
  shortReferenceHooks,
  onGranularityChange,
  onUpdateProject,
  onFinishToResults,
  onBackToComposer,
}: GeminiAppWorkspaceProps) {
  const isMulti = options.selectedPlatforms.length > 1;
  const mainPlatform = project.platform;
  const effectiveAspectRatio: AspectRatio = isMulti
    ? '16:9'
    : getPlatformConfig(mainPlatform, options.facebookAspectRatio).aspectRatio;

  const [step, setStep] = useState<ActiveStepKey>(
    granularity === 'all_in_one' ? 'all_in_one_main' : 'hooks'
  );
  const [visualSubMode, setVisualSubMode] = useState<VisualStepSubMode>('image_prompts');

  const stepsList: Array<{ key: ActiveStepKey; label: string; isDone: boolean }> = useMemo(() => {
    if (granularity === 'all_in_one') {
      const mainComplete =
        project.content.hooks.length > 0 &&
        project.content.structure.length > 0 &&
        project.content.script.length > 0 &&
        project.content.storyboard.length > 0 &&
        project.content.titles.length > 0;
      const list: Array<{ key: ActiveStepKey; label: string; isDone: boolean }> = [
        { key: 'all_in_one_main', label: isMulti ? '1. คลิปหลักทั้งชุด' : '1. คอนเทนต์ทั้งชุด', isDone: mainComplete },
      ];
      if (isMulti) {
        list.push({
          key: 'shorts_pack',
          label: '2. คลิปสั้น & แผนโพสต์',
          isDone: Boolean(project.multiPlatform?.shortClips?.length),
        });
      }
      return list;
    }

    const base: Array<{ key: ActiveStepKey; label: string; isDone: boolean }> = [
      { key: 'hooks', label: '1. Hook', isDone: project.content.hooks.length > 0 },
      {
        key: 'structure_script',
        label: '2. โครงเรื่อง+สคริปต์',
        isDone: project.content.structure.length > 0 && project.content.script.length > 0,
      },
      { key: 'storyboard', label: '3. สตอรี่บอร์ด', isDone: project.content.storyboard.length > 0 },
      {
        key: 'packaging',
        label: '4. ชื่อคลิป & ปก',
        isDone: project.content.titles.length > 0 && project.content.thumbnails.length > 0,
      },
    ];
    if (isMulti) {
      base.push({
        key: 'shorts_pack',
        label: '5. คลิปสั้น & แผนโพสต์',
        isDone: Boolean(project.multiPlatform?.shortClips?.length),
      });
    }
    base.push({
      key: 'visual_prompts',
      label: isMulti ? '6. พรอมต์ภาพ/วิดีโอ' : '5. พรอมต์ภาพ/วิดีโอ',
      isDone: Boolean(
        project.content.storyboard.some((s) => s.imagePrompt) || project.content.videoPromptPack
      ),
    });
    return base;
  }, [granularity, isMulti, project]);

  const currentStepIndex = Math.max(
    0,
    stepsList.findIndex((s) => s.key === step)
  );

  const hasAnyImportedData =
    project.content.hooks.length > 0 ||
    project.content.structure.length > 0 ||
    project.content.script.length > 0 ||
    project.content.storyboard.length > 0 ||
    project.content.titles.length > 0 ||
    Boolean(project.multiPlatform?.shortClips?.length);

  const handleSwitchGranularity = (next: GeminiAppGranularity) => {
    onGranularityChange(next);
    setStep(next === 'all_in_one' ? 'all_in_one_main' : 'hooks');
  };

  // สร้างพรอมต์ตามขั้นตอนปัจจุบัน
  const currentPromptSpec = useMemo(() => {
    const ctx = buildContextSummaryFromContent(project.content);

    if (step === 'all_in_one_main') {
      const systemInstruction = buildSystemInstruction(
        mainPlatform,
        activeChannel,
        referenceHooks
      );
      const userPrompt = buildFullSinglePrompt({
        topic: project.topic,
        durationMinutes: project.durationMinutes,
        platformId: mainPlatform,
        effectiveAspectRatio,
      });
      return {
        badge: isMulti ? 'ขั้นตอนที่ 1/2 · คลิปหลักทั้งชุด' : 'โหมดครั้งเดียวครบทั้งชุด',
        title: isMulti
          ? 'สร้างพรอมต์สำหรับคลิปหลักแนวนอนทั้งชุด'
          : 'สร้างพรอมต์ครบชุด (Hook + โครงเรื่อง + สคริปต์ + สตอรี่บอร์ด + ชื่อคลิป & หน้าปก)',
        subtitle:
          'คัดลอกพรอมต์นี้ไปวางใน Gemini แอพ (หากใช้โหมดครั้งเดียวแล้วคำตอบยาวจนขาดบางส่วน สามารถกดสลับเป็น "แยกทีละส่วน" หรือขอเพิ่มเฉพาะส่วนที่ขาดได้ทันที)',
        promptText: composeGeminiAppPrompt({
          systemInstruction,
          userPrompt,
          outputSchema: FULL_CONTENT_JSON_SCHEMA,
        }),
      };
    }

    if (step === 'hooks') {
      return {
        badge: `ขั้นตอนที่ 1/${stepsList.length} · แยกทีละส่วน`,
        title: 'ขั้นที่ 1: คิด Hook 5 แบบ',
        subtitle:
          'เริ่มจากการคิด Hook ที่หยุดนิ้วคนดูได้ ระบบจะส่งโปรไฟล์ช่องและคลัง Hook ที่เวิร์กให้ Gemini ด้วย',
        promptText: composeGeminiAppPrompt({
          systemInstruction: buildSystemInstruction(mainPlatform, activeChannel, referenceHooks),
          userPrompt: buildGenerationPartPrompt({
            part: 'hooks',
            topic: project.topic,
            durationMinutes: project.durationMinutes,
            platformId: mainPlatform,
            effectiveAspectRatio,
          }),
          outputSchema: SECTION_JSON_SCHEMAS.hooks,
        }),
      };
    }

    if (step === 'structure_script') {
      return {
        badge: `ขั้นตอนที่ 2/${stepsList.length} · แยกทีละส่วน`,
        title: 'ขั้นที่ 2: โครงเรื่อง + สคริปต์เต็มพร้อม Timestamp',
        subtitle: ctx.recommendedHook
          ? `นำ Hook ที่แนะนำจากขั้นที่ 1 ("${ctx.recommendedHook.slice(0, 70)}...") ไปต่อยอดเป็นโครงเรื่องและสคริปต์ให้อัตโนมัติ`
          : 'สร้างโครงเรื่องพร้อมจุด Re-hook / Open Loop และสคริปต์เต็มตามความยาวที่กำหนด',
        promptText: composeGeminiAppPrompt({
          systemInstruction: buildSystemInstruction(mainPlatform, activeChannel, []),
          userPrompt: buildStructureAndScriptPrompt({
            topic: project.topic,
            durationMinutes: project.durationMinutes,
            platformId: mainPlatform,
            effectiveAspectRatio,
            context: ctx,
          }),
          outputSchema: STRUCTURE_AND_SCRIPT_JSON_SCHEMA,
        }),
      };
    }

    if (step === 'storyboard') {
      return {
        badge: `ขั้นตอนที่ 3/${stepsList.length} · แยกทีละส่วน`,
        title: 'ขั้นที่ 3: ตารางสตอรี่บอร์ด + สไตล์ภาพหลัก',
        subtitle:
          'ส่งโครงเรื่องและสคริปต์จากขั้นก่อนหน้าเข้าไปให้ Gemini วางมุมกล้อง Text Overlay และเสียงประกอบครบทุกฉาก',
        promptText: composeGeminiAppPrompt({
          systemInstruction: buildSystemInstruction(mainPlatform, activeChannel, []),
          userPrompt: buildGenerationPartPrompt({
            part: 'storyboard',
            topic: project.topic,
            durationMinutes: project.durationMinutes,
            platformId: mainPlatform,
            effectiveAspectRatio,
            context: ctx,
          }),
          outputSchema: SECTION_JSON_SCHEMAS.storyboard,
        }),
      };
    }

    if (step === 'packaging') {
      return {
        badge: `ขั้นตอนที่ 4/${stepsList.length} · แยกทีละส่วน`,
        title: 'ขั้นที่ 4: ชื่อคลิป 10 แบบ + หน้าปก 5 แบบ + เช็กลิสต์ก่อนโพสต์',
        subtitle:
          'คิดแพ็กเกจดึงดูดคลิกให้สอดคล้องกับ Hook และสคริปต์ของคลิป',
        promptText: composeGeminiAppPrompt({
          systemInstruction: buildSystemInstruction(mainPlatform, activeChannel, []),
          userPrompt: buildGenerationPartPrompt({
            part: 'packaging',
            topic: project.topic,
            durationMinutes: project.durationMinutes,
            platformId: mainPlatform,
            effectiveAspectRatio,
            context: ctx,
          }),
          outputSchema: SECTION_JSON_SCHEMAS.packaging,
        }),
      };
    }

    if (step === 'shorts_pack') {
      const recommendedMainHook = ctx.recommendedHook || '';
      const mainTitle = project.content.titles[0]?.title || project.topic;
      return {
        badge:
          granularity === 'all_in_one'
            ? 'ขั้นตอนที่ 2/2 · คลิปสั้น & แผนโพสต์'
            : `ขั้นตอนที่ 5/${stepsList.length} · คลิปสั้น & แผนโพสต์`,
        title: `สร้างแพ็กเกจคลิปสั้น ${options.shortCount} คลิป + ตารางแผนโพสต์`,
        subtitle:
          'นำสคริปต์คลิปหลักที่นำเข้าแล้วมาคัดช่วงเด็ดและเขียนใหม่เป็นคลิปสั้นสำหรับแพลตฟอร์มแนวตั้ง พร้อมแผนโพสต์ครบทุกแพลตฟอร์ม',
        promptText: composeGeminiAppPrompt({
          systemInstruction: buildSystemInstruction('tiktok', activeChannel, shortReferenceHooks),
          userPrompt: buildShortsPackPrompt({
            topic: project.topic,
            durationMinutes: project.durationMinutes,
            selectedPlatforms: options.selectedPlatforms,
            facebookAspectRatio: options.facebookAspectRatio,
            shortCount: options.shortCount,
            shortDurationSeconds: options.shortDurationSeconds,
            mainClip: {
              mainTitle,
              mainOpeningHook: recommendedMainHook,
              script: project.content.script,
            },
          }),
          outputSchema: SHORTS_PACK_JSON_SCHEMA,
        }),
      };
    }

    // visual_prompts
    if (visualSubMode === 'video_bible') {
      return {
        badge: `ขั้นตอนสุดท้าย (${stepsList.length}/${stepsList.length}) · ตัวเลือกเสริม`,
        title: 'ขั้นที่ 5 (เสริม): สร้างสมุดตัวละคร & ฉาก (สำหรับวิดีโอ AI 10 วิ)',
        subtitle:
          'กำหนดรูปร่างหน้าตา เสื้อผ้า และฉากตายตัวเพื่อให้เจนวิดีโอหลายช่วงแล้วหน้าไม่เพี้ยน',
        promptText: composeGeminiAppPrompt({
          systemInstruction: buildVideoBibleSystemInstruction(),
          userPrompt: buildVideoBiblePrompt({
            topic: project.topic,
            channelProfile: activeChannel,
            storyboard: project.content.storyboard,
            shortClipsSummary: project.multiPlatform?.shortClips.map((sc) => ({
              clipNumber: sc.clipNumber,
              title: sc.title,
              scenes: sc.storyboard.map((s) => s.visualAndCamera).join(' / '),
            })),
            lookStyle: project.content.videoBible?.lookStyle,
          }),
          outputSchema: VIDEO_BIBLE_JSON_SCHEMA,
        }),
      };
    }

    if (visualSubMode === 'video_prompts' && project.content.videoBible) {
      const durationSeconds = Math.round(project.durationMinutes * 60);
      return {
        badge: `ขั้นตอนสุดท้าย (${stepsList.length}/${stepsList.length}) · ตัวเลือกเสริม`,
        title: 'ขั้นที่ 5 (เสริม): สร้างชุดพรอมต์วิดีโอ AI 10 วินาที (คลิปหลัก)',
        subtitle:
          'แปลงสตอรี่บอร์ดเป็นพรอมต์วิดีโอทีละ 10 วินาที พร้อมบล็อกตัวละครและฉากอัตโนมัติหลังนำเข้า',
        promptText: composeGeminiAppPrompt({
          systemInstruction: buildVideoPromptsSystemInstruction({
            durationSeconds,
            channelProfile: activeChannel,
          }),
          userPrompt: buildVideoPromptsPrompt({
            topic: project.topic,
            aspectRatio: effectiveAspectRatio,
            sharedVisualPrompts: isMulti ? options.sharedVisualPrompts : false,
            durationSeconds,
            storyboard: project.content.storyboard,
            script: project.content.script,
            videoBible: project.content.videoBible,
          }),
          outputSchema: VIDEO_PROMPTS_JSON_SCHEMA,
        }),
      };
    }

    const { systemInstruction, prompt } = buildImagePromptsPrompt({
      topic: project.topic,
      platformId: mainPlatform,
      aspectRatio: effectiveAspectRatio,
      sharedVisualPrompts: isMulti ? options.sharedVisualPrompts : false,
      masterVisualStyle: project.content.masterVisualStyle,
      channelProfile: activeChannel,
      scenes: project.content.storyboard,
    });

    return {
      badge: `ขั้นตอนสุดท้าย (${stepsList.length}/${stepsList.length}) · ตัวเลือกเสริม`,
      title: 'ขั้นที่ 5 (เสริม): สร้างพรอมต์ภาพประกอบครบทุกฉาก',
      subtitle:
        'สร้างพรอมต์ภาพภาษาอังกฤษสำหรับทุกฉากในสตอรี่บอร์ด หรือกด "ดูผลลัพธ์เลย" เพื่อไปจัดการต่อในหน้าผลลัพธ์ก็ได้',
      promptText: composeGeminiAppPrompt({
        systemInstruction,
        userPrompt: prompt,
        outputSchema: IMAGE_PROMPTS_JSON_SCHEMA,
      }),
    };
  }, [
    step,
    visualSubMode,
    project,
    activeChannel,
    referenceHooks,
    shortReferenceHooks,
    mainPlatform,
    effectiveAspectRatio,
    isMulti,
    options,
    granularity,
    stepsList.length,
  ]);

  const handleImportRawText = (rawText: string): GeminiAppImportOutcome => {
    const parsed = extractAndRepairGeminiJson<Record<string, unknown>>(rawText);
    if (parsed.ok === false) {
      return {
        status: 'parse_error',
        errorTitle: parsed.errorTitle,
        errorDetail: parsed.errorDetail,
        repairPrompt: parsed.repairPrompt,
      };
    }

    if (step === 'all_in_one_main') {
      const check = validateFullContentCompleteness(parsed.data, project.durationMinutes);
      const mergedContent: GeneratedContent = {
        ...project.content,
        ...check.partialContent,
      };
      const updatedProject: SavedProject = {
        ...project,
        content: mergedContent,
      };

      const hasAnythingNew = Object.keys(check.partialContent).length > 0;
      if (hasAnythingNew) {
        onUpdateProject(updatedProject);
      }

      // ตรวจความครบถ้วนจากข้อมูลที่รวมแล้ว (รองรับกรณีส่งตามหลังเฉพาะส่วนที่ขาด)
      const mergedCheck = validateFullContentCompleteness(
        mergedContent as unknown as Record<string, unknown>,
        project.durationMinutes
      );

      if (!mergedCheck.isComplete) {
        const followUpPrompt = buildMissingSectionsFollowUpPrompt({
          missingSections: mergedCheck.missingSections,
          topic: project.topic,
          durationMinutes: project.durationMinutes,
          platformId: mainPlatform,
          effectiveAspectRatio,
          channelProfile: activeChannel,
          referenceHooks,
          existingContent: mergedContent,
        });
        return {
          status: 'missing_fields',
          missingLabels: mergedCheck.missingLabels,
          savedPartialNotice: hasAnythingNew
            ? 'บันทึกส่วนที่มีครบแล้วไว้ให้เรียบร้อย สามารถกดขอเฉพาะส่วนที่ยังขาดต่อได้เลย'
            : undefined,
          followUpPrompt,
        };
      }

      if (isMulti) {
        setStep('shorts_pack');
        return { status: 'success', notes: parsed.repairedNotes };
      }

      onFinishToResults(updatedProject);
      return { status: 'success', notes: parsed.repairedNotes };
    }

    if (step === 'hooks') {
      const check = validateSectionResult('hooks', parsed.data, project.durationMinutes);
      if (check.ok === false) {
        return {
          status: 'missing_fields',
          missingLabels: check.missingLabels,
          followUpPrompt: currentPromptSpec.promptText,
        };
      }
      onUpdateProject({
        ...project,
        content: { ...project.content, ...check.data },
      });
      setStep('structure_script');
      return { status: 'success', notes: parsed.repairedNotes };
    }

    if (step === 'structure_script') {
      const check = validateSectionResult(
        'structure_script',
        parsed.data,
        project.durationMinutes
      );
      if (check.ok === false) {
        return {
          status: 'missing_fields',
          missingLabels: check.missingLabels,
          followUpPrompt: currentPromptSpec.promptText,
        };
      }
      onUpdateProject({
        ...project,
        content: { ...project.content, ...check.data },
      });
      setStep('storyboard');
      return { status: 'success', notes: parsed.repairedNotes };
    }

    if (step === 'storyboard') {
      const check = validateSectionResult('storyboard', parsed.data, project.durationMinutes);
      if (check.ok === false) {
        return {
          status: 'missing_fields',
          missingLabels: check.missingLabels,
          followUpPrompt: currentPromptSpec.promptText,
        };
      }
      onUpdateProject({
        ...project,
        content: { ...project.content, ...check.data },
      });
      setStep('packaging');
      return { status: 'success', notes: parsed.repairedNotes };
    }

    if (step === 'packaging') {
      const check = validateSectionResult('packaging', parsed.data, project.durationMinutes);
      if (check.ok === false) {
        return {
          status: 'missing_fields',
          missingLabels: check.missingLabels,
          followUpPrompt: currentPromptSpec.promptText,
        };
      }
      onUpdateProject({
        ...project,
        content: { ...project.content, ...check.data },
      });
      setStep(isMulti ? 'shorts_pack' : 'visual_prompts');
      return { status: 'success', notes: parsed.repairedNotes };
    }

    if (step === 'shorts_pack') {
      const check = validateShortsPackResult(parsed.data);
      if (check.ok === false) {
        return {
          status: 'missing_fields',
          missingLabels: check.missingLabels,
          followUpPrompt: currentPromptSpec.promptText,
        };
      }
      const updatedProject: SavedProject = {
        ...project,
        multiPlatform: {
          selectedPlatforms: options.selectedPlatforms,
          facebookAspectRatio: options.facebookAspectRatio,
          shortCount: options.shortCount,
          shortDurationSeconds: options.shortDurationSeconds,
          sharedVisualPrompts: options.sharedVisualPrompts,
          mainPlatform,
          shortClips: check.data.shortClips,
          postingPlan: check.data.postingPlan,
        },
      };
      onUpdateProject(updatedProject);

      if (granularity === 'all_in_one') {
        onFinishToResults(updatedProject);
      } else {
        setStep('visual_prompts');
      }
      return { status: 'success', notes: parsed.repairedNotes };
    }

    // visual_prompts
    if (visualSubMode === 'video_bible') {
      const check = validateVideoBibleResult(parsed.data, project.content.videoBible?.lookStyle);
      if (check.ok === false) {
        return {
          status: 'missing_fields',
          missingLabels: check.missingLabels,
          followUpPrompt: currentPromptSpec.promptText,
        };
      }
      onUpdateProject({
        ...project,
        content: { ...project.content, videoBible: check.data },
      });
      setVisualSubMode('video_prompts');
      return { status: 'success', notes: parsed.repairedNotes };
    }

    if (visualSubMode === 'video_prompts' && project.content.videoBible) {
      const check = validateVideoPromptsResult(
        parsed.data,
        project.content.videoBible,
        effectiveAspectRatio,
        isMulti ? options.sharedVisualPrompts : false
      );
      if (check.ok === false) {
        return {
          status: 'missing_fields',
          missingLabels: check.missingLabels,
          followUpPrompt: currentPromptSpec.promptText,
        };
      }
      const updatedProject: SavedProject = {
        ...project,
        content: { ...project.content, videoPromptPack: check.data },
      };
      onUpdateProject(updatedProject);
      onFinishToResults(updatedProject);
      return { status: 'success', notes: parsed.repairedNotes };
    }

    const imgCheck = validateImagePromptsResult(parsed.data);
    if (imgCheck.ok === false) {
      return {
        status: 'missing_fields',
        missingLabels: imgCheck.missingLabels,
        followUpPrompt: currentPromptSpec.promptText,
      };
    }

    const promptMap = new Map<number, string>();
    for (const p of imgCheck.data.prompts) {
      promptMap.set(p.sceneNumber, p.imagePrompt);
    }
    const updatedProject: SavedProject = {
      ...project,
      content: {
        ...project.content,
        masterVisualStyle:
          imgCheck.data.masterVisualStyle || project.content.masterVisualStyle,
        storyboard: project.content.storyboard.map((sc) =>
          promptMap.has(sc.sceneNumber)
            ? { ...sc, imagePrompt: promptMap.get(sc.sceneNumber) }
            : sc
        ),
      },
    };
    onUpdateProject(updatedProject);
    onFinishToResults(updatedProject);
    return { status: 'success', notes: parsed.repairedNotes };
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-10 space-y-6">
      {/* แถบหัวเรื่อง + ปุ่มย้อนกลับ / สลับโหมดครั้งเดียวหรือแยกทีละส่วน */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1 min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-amber-300">
            <Sparkles className="w-3.5 h-3.5" />
            <span>โหมดใช้ Gemini แอพ (ไม่ใช้ API)</span>
          </div>
          <h1
            className="text-xl sm:text-2xl font-bold text-slate-50 truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {project.topic}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onBackToComposer}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#131722] border border-slate-700 hover:bg-slate-800 text-slate-200 rounded-lg cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>แก้ไขหัวข้อ</span>
          </button>

          {hasAnyImportedData && (
            <button
              type="button"
              onClick={() => onFinishToResults(project)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold bg-amber-400 hover:bg-amber-300 text-[#0B0E14] rounded-lg cursor-pointer whitespace-nowrap"
            >
              <span>เปิดดูผลลัพธ์ที่มีตอนนี้</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* ตัวเลือก "ทั้งชุดในครั้งเดียว" vs "แยกทีละส่วน" + Step Progress Bar */}
      <div className="bg-[#131722] border border-slate-800 rounded-xl p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-xs font-medium text-slate-300 flex items-center gap-1.5">
            <Layers className="w-3.5 h-3.5 text-amber-400" />
            <span>รูปแบบการสร้างพรอมต์:</span>
          </span>

          <div className="inline-flex p-1 bg-[#0B0E14] border border-slate-800 rounded-lg">
            <button
              type="button"
              onClick={() => handleSwitchGranularity('all_in_one')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                granularity === 'all_in_one'
                  ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              ทั้งชุดในครั้งเดียว
            </button>
            <button
              type="button"
              onClick={() => handleSwitchGranularity('stepped')}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer whitespace-nowrap ${
                granularity === 'stepped'
                  ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              แยกทีละส่วน (แนะนำสำหรับคลิปยาว)
            </button>
          </div>
        </div>

        {/* ตัวบอกความคืบหน้าแต่ละขั้น */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-800/80">
          {stepsList.map((s, idx) => {
            const isCurrent = idx === currentStepIndex;
            return (
              <button
                key={s.key}
                type="button"
                onClick={() => setStep(s.key)}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer whitespace-nowrap ${
                  isCurrent
                    ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                    : s.isDone
                      ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300 hover:bg-emerald-500/15'
                      : 'bg-[#0B0E14] border-slate-800 text-slate-400 hover:text-slate-200'
                }`}
              >
                {s.isDone && <Check className="w-3 h-3 text-emerald-400 shrink-0" />}
                <span>{s.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* ตัวเลือกย่อยเมื่ออยู่ในขั้นตอน visual_prompts */}
      {step === 'visual_prompts' && (
        <div className="bg-[#131722] border border-slate-800 rounded-xl p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setVisualSubMode('image_prompts')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                visualSubMode === 'image_prompts'
                  ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                  : 'bg-[#0B0E14] border-slate-800 text-slate-300'
              }`}
            >
              <ImageIcon className="w-3.5 h-3.5" />
              <span>พรอมต์ภาพนิ่งทุกฉาก</span>
            </button>

            <button
              type="button"
              onClick={() => setVisualSubMode('video_bible')}
              className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                visualSubMode === 'video_bible'
                  ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                  : 'bg-[#0B0E14] border-slate-800 text-slate-300'
              }`}
            >
              <Film className="w-3.5 h-3.5" />
              <span>1) สมุดตัวละคร & ฉาก (วิดีโอ AI 10 วิ)</span>
            </button>

            {project.content.videoBible && (
              <button
                type="button"
                onClick={() => setVisualSubMode('video_prompts')}
                className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border cursor-pointer whitespace-nowrap ${
                  visualSubMode === 'video_prompts'
                    ? 'bg-amber-400/15 border-amber-400 text-amber-300'
                    : 'bg-[#0B0E14] border-slate-800 text-slate-300'
                }`}
              >
                <Film className="w-3.5 h-3.5" />
                <span>2) ชุดพรอมต์วิดีโอ 10 วิ</span>
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={() => onFinishToResults(project)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/40 text-emerald-200 rounded-lg cursor-pointer whitespace-nowrap self-start sm:self-auto"
          >
            <span>ข้ามขั้นนี้และเปิดดูผลลัพธ์</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* กล่องพรอมต์ + ช่องวางคำตอบ */}
      <div className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7">
        <GeminiAppPromptBox
          badge={currentPromptSpec.badge}
          title={currentPromptSpec.title}
          subtitle={currentPromptSpec.subtitle}
          promptText={currentPromptSpec.promptText}
          importButtonLabel="นำเข้า"
          onImportRawText={handleImportRawText}
        />
      </div>
    </section>
  );
}
