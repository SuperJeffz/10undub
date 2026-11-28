import {
  DEFAULT_LIVE_ACTION_LOOK_STYLE,
  hydrateSegmentWithVerbatimBible,
  normalizeScriptWordCounts,
} from '../shared/promptBuilders';
import type {
  AspectRatio,
  GeneratedContent,
  HookCheckDimension,
  HookCheckResult,
  HookIdea,
  PostingPlanItem,
  RegenerateSectionKey,
  ShortClipContent,
  ShortClipRegenerateSectionKey,
  TopicIdeaSuggestion,
  VideoBible,
  VideoPromptPack,
  VideoSegmentPrompt,
} from '../types';

export type GeminiJsonParseResult<T = Record<string, unknown>> =
  | {
      ok: true;
      data: T;
      repairedNotes: string[];
    }
  | {
      ok: false;
      errorTitle: string;
      errorDetail: string;
      repairPrompt: string;
    };

function buildRepairPrompt(reasonSummary: string): string {
  return `คำตอบก่อนหน้าไม่สามารถอ่านเป็น JSON ได้ (สาเหตุ: ${reasonSummary})
กรุณาส่งใหม่ให้ครบ เป็น JSON ล้วน อยู่ใน code block เดียว ตามที่ขอ ห้ามมีข้อความอื่นนอก code block ห้ามตัดทอน ถ้ายาวมากให้จบด้วยครบทุกวงเล็บ`;
}

function stripOuterCodeFence(raw: string): { text: string; strippedFence: boolean } {
  const trimmed = raw.trim();
  // กรณีมี ```json ... ``` ครบ
  const completeMatch = trimmed.match(/```(?:json|JSON)?\s*\n?([\s\S]*?)```/);
  if (completeMatch && completeMatch[1]?.includes('{')) {
    return { text: completeMatch[1].trim(), strippedFence: true };
  }
  // กรณี Gemini ถูกตัดกลางทางทำให้มี ```json เปิดไว้แต่ไม่มี ``` ปิด
  const openOnlyMatch = trimmed.match(/```(?:json|JSON)?\s*\n?([\s\S]*)$/);
  if (openOnlyMatch && trimmed.startsWith('```') && openOnlyMatch[1]?.includes('{')) {
    return { text: openOnlyMatch[1].trim(), strippedFence: true };
  }
  return { text: trimmed, strippedFence: false };
}

interface ExtractObjectOutcome {
  ok: true;
  jsonText: string;
  hadSurroundingText: boolean;
}

interface ExtractObjectFailure {
  ok: false;
  errorTitle: string;
  errorDetail: string;
  shortReason: string;
}

function extractFirstBalancedJsonObject(
  input: string
): ExtractObjectOutcome | ExtractObjectFailure {
  const startIdx = input.indexOf('{');
  if (startIdx === -1) {
    return {
      ok: false,
      errorTitle: 'ไม่พบข้อมูล JSON ในคำตอบ',
      errorDetail:
        'ข้อความที่วางไม่มีโครงสร้าง JSON (ไม่พบเครื่องหมาย { ) อาจคัดลอกมาเฉพาะคำอธิบายหรือ Gemini ไม่ได้ตอบเป็น JSON',
      shortReason: 'ไม่พบโครงสร้าง JSON ({ ... }) ในข้อความที่ส่งมา',
    };
  }

  let inString = false;
  let escaped = false;
  const stack: Array<'{' | '['> = [];

  for (let i = startIdx; i < input.length; i++) {
    const ch = input[i];

    if (inString) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        escaped = true;
        continue;
      }
      if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      continue;
    }

    if (ch === '{' || ch === '[') {
      stack.push(ch);
    } else if (ch === '}' || ch === ']') {
      const expected = ch === '}' ? '{' : '[';
      const top = stack[stack.length - 1];
      if (top === expected) {
        stack.pop();
        if (stack.length === 0) {
          const jsonText = input.slice(startIdx, i + 1);
          const leading = input.slice(0, startIdx).trim();
          const trailing = input.slice(i + 1).trim();
          return {
            ok: true,
            jsonText,
            hadSurroundingText: Boolean(leading || trailing),
          };
        }
      } else if (stack.length > 0) {
        // วงเล็บปิดไม่ตรงคู่ เช่น เปิด [ แล้วปิด }
        return {
          ok: false,
          errorTitle: 'รูปแบบวงเล็บ JSON ไม่ถูกต้อง',
          errorDetail: `พบเครื่องหมายปิด "${ch}" ที่ไม่ตรงกับวงเล็บเปิด "${top}" (อาจเกิดจากการคัดลอกไม่ครบหรือ JSON เสียหาย)`,
          shortReason: `วงเล็บ "${ch}" ไม่ตรงกับ "${top}"`,
        };
      }
    }
  }

  // มาถึงท้ายข้อความแล้วยังปิดไม่ครบ => ถูกตัดกลางทาง
  const missingCloses = stack
    .slice()
    .reverse()
    .map((open) => (open === '{' ? '}' : ']'))
    .join(' ');
  const tailHint = inString
    ? 'ข้อความถูกตัดขาดกลางประโยคในเครื่องหมายคำพูด (")'
    : `ขาดวงเล็บปิด ${missingCloses}`;

  return {
    ok: false,
    errorTitle: 'JSON ถูกตัดกลางทาง — ข้อมูลไม่ครบ',
    errorDetail: `คำตอบจาก Gemini ถูกตัดจบก่อนจะครบโครงสร้าง (${tailHint}) จึงยังไม่สามารถนำเข้าได้อย่างสมบูรณ์ กรุณาคัดลอก "พรอมต์แก้ไข" ด้านล่างไปให้ Gemini ส่งใหม่`,
    shortReason: `JSON ถูกตัดกลางทาง (${tailHint})`,
  };
}

function stripJsonCommentsOutsideStrings(text: string): string {
  let out = '';
  let inString = false;
  let escaped = false;
  let i = 0;

  while (i < text.length) {
    const ch = text[i];
    const next = text[i + 1];

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      i += 1;
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      i += 1;
      continue;
    }

    if (ch === '/' && next === '/') {
      i += 2;
      while (i < text.length && text[i] !== '\n') i += 1;
      continue;
    }

    if (ch === '/' && next === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i += 1;
      i += 2;
      continue;
    }

    out += ch;
    i += 1;
  }

  return out;
}

function escapeRawControlCharsInStrings(text: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      if (escaped) {
        out += ch;
        escaped = false;
        continue;
      }
      if (ch === '\\') {
        out += ch;
        escaped = true;
        continue;
      }
      if (ch === '"') {
        out += ch;
        inString = false;
        continue;
      }
      if (ch === '\n') {
        out += '\\n';
        continue;
      }
      if (ch === '\r') {
        out += '\\r';
        continue;
      }
      if (ch === '\t') {
        out += '\\t';
        continue;
      }
      out += ch;
      continue;
    }

    if (ch === '"') {
      inString = true;
    }
    out += ch;
  }

  return out;
}

function removeTrailingCommasOutsideStrings(text: string): string {
  let out = '';
  let inString = false;
  let escaped = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === '\\') {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === ',') {
      let lookAhead = i + 1;
      while (lookAhead < text.length && /\s/.test(text[lookAhead])) {
        lookAhead += 1;
      }
      if (text[lookAhead] === '}' || text[lookAhead] === ']') {
        continue;
      }
    }

    out += ch;
  }

  return out;
}

function replaceCurlyQuotesOutsideStandardStrings(text: string): string {
  return text.replace(/[\u201C\u201D]/g, '"').replace(/[\u2018\u2019]/g, "'");
}

function tryParseObject<T>(text: string): { success: true; value: T } | { success: false; error: unknown } {
  try {
    const parsed = JSON.parse(text);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { success: false, error: new Error('ผลลัพธ์ต้องเป็น JSON Object ({ ... })') };
    }
    return { success: true, value: parsed as T };
  } catch (err) {
    return { success: false, error: err };
  }
}

export function extractAndRepairGeminiJson<T = Record<string, unknown>>(
  rawText: string
): GeminiJsonParseResult<T> {
  const trimmed = String(rawText ?? '').trim();
  if (!trimmed) {
    return {
      ok: false,
      errorTitle: 'ยังไม่ได้วางคำตอบจาก Gemini',
      errorDetail: 'กรุณาวางข้อความ JSON ที่คัดลอกจาก Gemini แอพลงในช่องก่อนกดนำเข้า',
      repairPrompt: buildRepairPrompt('ยังไม่ได้รับข้อมูลคำตอบ'),
    };
  }

  const { text: withoutFence } = stripOuterCodeFence(trimmed);
  const extracted = extractFirstBalancedJsonObject(withoutFence);

  if (extracted.ok === false) {
    // ลองแปลง smart quotes แล้วสแกนอีกครั้ง เผื่อ Gemini ใช้ “...” แทน "..." ในโครง JSON
    const curlyAttemptText = replaceCurlyQuotesOutsideStandardStrings(withoutFence);
    if (curlyAttemptText !== withoutFence) {
      const retryExtract = extractFirstBalancedJsonObject(curlyAttemptText);
      if (retryExtract.ok) {
        const cleaned = removeTrailingCommasOutsideStrings(
          escapeRawControlCharsInStrings(stripJsonCommentsOutsideStrings(retryExtract.jsonText))
        );
        const parsedCurly = tryParseObject<T>(cleaned);
        if (parsedCurly.success) {
          return {
            ok: true,
            data: parsedCurly.value,
            repairedNotes: ['แก้เครื่องหมายคำพูดแบบโค้ง (“ ”) ให้เป็น JSON มาตรฐานอัตโนมัติ'],
          };
        }
      }
    }

    return {
      ok: false,
      errorTitle: extracted.errorTitle,
      errorDetail: extracted.errorDetail,
      repairPrompt: buildRepairPrompt(extracted.shortReason),
    };
  }

  const candidate = extracted.jsonText;
  const repairedNotes: string[] = [];

  // 1) ลอง parse ตรงๆ ก่อนเสมอ เพื่อไม่ไปยุ่งกับอัญประกาศไทย “...” ที่อยู่ใน string ถูกต้องแล้ว
  const direct = tryParseObject<T>(candidate);
  if (direct.success) {
    return { ok: true, data: direct.value, repairedNotes };
  }

  // 2) ลองซ่อมรูปแบบมาตรฐาน: ลบคอมเมนต์, escape newline ดิบใน string, ลบ comma เกินท้ายรายการ
  let repaired = stripJsonCommentsOutsideStrings(candidate);
  if (repaired !== candidate) repairedNotes.push('ตัดข้อความคอมเมนต์ออกจาก JSON อัตโนมัติ');

  const escapedCtrl = escapeRawControlCharsInStrings(repaired);
  if (escapedCtrl !== repaired) repairedNotes.push('แปลงการขึ้นบรรทัดใหม่ในบทพูดให้ถูกต้องอัตโนมัติ');
  repaired = escapedCtrl;

  const noTrailing = removeTrailingCommasOutsideStrings(repaired);
  if (noTrailing !== repaired) repairedNotes.push('ลบเครื่องหมาย comma (,) เกินท้ายรายการอัตโนมัติ');
  repaired = noTrailing;

  const afterStandardRepair = tryParseObject<T>(repaired);
  if (afterStandardRepair.success) {
    return { ok: true, data: afterStandardRepair.value, repairedNotes };
  }

  // 3) ขั้นสุดท้าย: แปลง smart quotes เป็น quote มาตรฐานเฉพาะเมื่อ parse ข้างต้นไม่ผ่าน
  const curlyReplaced = removeTrailingCommasOutsideStrings(
    escapeRawControlCharsInStrings(
      stripJsonCommentsOutsideStrings(replaceCurlyQuotesOutsideStandardStrings(candidate))
    )
  );
  const afterCurlyRepair = tryParseObject<T>(curlyReplaced);
  if (afterCurlyRepair.success) {
    return {
      ok: true,
      data: afterCurlyRepair.value,
      repairedNotes: [
        ...repairedNotes,
        'แก้เครื่องหมายคำพูดแบบโค้ง (“ ”) ให้เป็น JSON มาตรฐานอัตโนมัติ',
      ],
    };
  }

  const parseErrMsg =
    afterStandardRepair.error instanceof Error
      ? afterStandardRepair.error.message
      : 'โครงสร้าง JSON ไม่ถูกต้องตามไวยากรณ์';

  return {
    ok: false,
    errorTitle: 'ไม่สามารถอ่าน JSON ได้ (รูปแบบผิดพลาด)',
    errorDetail: `ตรวจพบข้อผิดพลาดทางไวยากรณ์ JSON: ${parseErrMsg} (อาจเกิดจากเครื่องหมายคำพูดซ้อนกันหรือถูกแก้ไขกลางทาง)`,
    repairPrompt: buildRepairPrompt(parseErrMsg),
  };
}

// ============================================================================
// Validators & Normalizers สำหรับผลลัพธ์แต่ละประเภท
// ============================================================================

function normalizeHooksArray(raw: unknown): HookIdea[] {
  if (!Array.isArray(raw)) return [];
  const mapped: HookIdea[] = raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      id: Number(item.id) || idx + 1,
      technique: String(item.technique || `เทคนิคที่ ${idx + 1}`),
      spokenLine: String(item.spokenLine || ''),
      visualAction: String(item.visualAction || ''),
      whyItWorks: String(item.whyItWorks || ''),
      isRecommended: Boolean(item.isRecommended),
      recommendationReason: String(item.recommendationReason || ''),
    }))
    .filter((h) => h.spokenLine.trim().length > 0);

  if (mapped.length > 0 && !mapped.some((h) => h.isRecommended)) {
    mapped[0].isRecommended = true;
  }
  return mapped;
}

function normalizeStructureArray(raw: unknown): GeneratedContent['structure'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      phase: String(item.phase || `ช่วงที่ ${idx + 1}`),
      timeRange: String(item.timeRange || '-'),
      goal: String(item.goal || ''),
      summary: String(item.summary || ''),
      retentionDeviceType: String(item.retentionDeviceType || '-'),
      retentionDeviceDetail: String(item.retentionDeviceDetail || '-'),
    }));
}

function normalizeScriptArray(raw: unknown): GeneratedContent['script'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      timestamp: String(item.timestamp || '00:00'),
      speakerNote: String(item.speakerNote || ''),
      spokenText: String(item.spokenText || ''),
      wordCount: Number(item.wordCount) || 0,
    }))
    .filter((l) => l.spokenText.trim().length > 0);
}

function normalizeStoryboardArray(raw: unknown): GeneratedContent['storyboard'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item, idx) => ({
      sceneNumber: Number(item.sceneNumber) || idx + 1,
      timeRange: String(item.timeRange || '-'),
      visualAndCamera: String(item.visualAndCamera || ''),
      dialogue: String(item.dialogue || ''),
      textOverlay: String(item.textOverlay || '-'),
      soundAndMusic: String(item.soundAndMusic || ''),
      editingNotes: String(item.editingNotes || ''),
      imagePrompt: typeof item.imagePrompt === 'string' ? item.imagePrompt : undefined,
    }));
}

function normalizeTitlesArray(raw: unknown): GeneratedContent['titles'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      title: String(item.title || ''),
      angle: String(item.angle || ''),
      techniqueGroup: typeof item.techniqueGroup === 'string' ? item.techniqueGroup : undefined,
      clickScore: typeof item.clickScore === 'number' ? item.clickScore : undefined,
    }))
    .filter((t) => t.title.trim().length > 0);
}

function normalizeThumbnailsArray(raw: unknown): GeneratedContent['thumbnails'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      concept: String(item.concept || ''),
      visualElements: String(item.visualElements || ''),
      textOnThumbnail: String(item.textOnThumbnail || ''),
      colorScheme: typeof item.colorScheme === 'string' ? item.colorScheme : undefined,
      emotionTrigger: String(item.emotionTrigger || ''),
    }))
    .filter((t) => t.concept.trim().length > 0 || t.visualElements.trim().length > 0);
}

function normalizeChecklistArray(raw: unknown): GeneratedContent['prePublishChecklist'] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      item: String(item.item || ''),
      reason: String(item.reason || ''),
    }))
    .filter((c) => c.item.trim().length > 0);
}

export interface FullContentCompletenessResult {
  partialContent: Partial<GeneratedContent>;
  missingSections: RegenerateSectionKey[];
  missingLabels: string[];
  isComplete: boolean;
}

export function validateFullContentCompleteness(
  raw: Record<string, unknown>,
  durationMinutes: number
): FullContentCompletenessResult {
  const hooks = normalizeHooksArray(raw.hooks);
  const structure = normalizeStructureArray(raw.structure);
  const rawScript = normalizeScriptArray(raw.script);
  const storyboard = normalizeStoryboardArray(raw.storyboard);
  const titles = normalizeTitlesArray(raw.titles);
  const thumbnails = normalizeThumbnailsArray(raw.thumbnails);
  const prePublishChecklist = normalizeChecklistArray(raw.prePublishChecklist);
  const masterVisualStyle =
    typeof raw.masterVisualStyle === 'string' ? raw.masterVisualStyle.trim() : undefined;

  const partialContent: Partial<GeneratedContent> = {};
  const missingSections: RegenerateSectionKey[] = [];
  const missingLabels: string[] = [];

  if (hooks.length > 0) {
    partialContent.hooks = hooks;
  } else {
    missingSections.push('hooks');
    missingLabels.push('Hook 5 แบบ (hooks)');
  }

  if (structure.length > 0) {
    partialContent.structure = structure;
  } else {
    missingSections.push('structure');
    missingLabels.push('โครงเรื่อง (structure)');
  }

  if (rawScript.length > 0) {
    const normalizedScript = normalizeScriptWordCounts(
      { script: rawScript },
      durationMinutes
    );
    partialContent.script = normalizedScript.script;
    partialContent.totalEstimatedWords = normalizedScript.totalEstimatedWords;
    partialContent.targetDurationText = normalizedScript.targetDurationText;
  } else {
    missingSections.push('script');
    missingLabels.push('สคริปต์เต็ม (script)');
  }

  if (storyboard.length > 0) {
    partialContent.storyboard = storyboard;
    if (masterVisualStyle) partialContent.masterVisualStyle = masterVisualStyle;
  } else {
    missingSections.push('storyboard');
    missingLabels.push('สตอรี่บอร์ด (storyboard)');
  }

  const missingPackagingParts: string[] = [];
  if (titles.length > 0) {
    partialContent.titles = titles;
  } else {
    missingPackagingParts.push('ไอเดียชื่อคลิป (titles)');
  }
  if (thumbnails.length > 0) {
    partialContent.thumbnails = thumbnails;
  } else {
    missingPackagingParts.push('ไอเดียภาพหน้าปก (thumbnails)');
  }
  if (prePublishChecklist.length > 0) {
    partialContent.prePublishChecklist = prePublishChecklist;
  } else {
    missingPackagingParts.push('เช็กลิสต์ก่อนโพสต์ (prePublishChecklist)');
  }

  if (missingPackagingParts.length > 0) {
    missingSections.push('packaging');
    missingLabels.push(...missingPackagingParts);
  }

  return {
    partialContent,
    missingSections,
    missingLabels,
    isComplete: missingSections.length === 0,
  };
}

export function validateSectionResult(
  section: RegenerateSectionKey | 'structure_script',
  raw: Record<string, unknown>,
  durationMinutes: number
):
  | { ok: true; data: Partial<GeneratedContent> }
  | { ok: false; missingLabels: string[] } {
  if (section === 'hooks') {
    const hooks = normalizeHooksArray(raw.hooks);
    if (hooks.length === 0) {
      return { ok: false, missingLabels: ['Hook 5 แบบ (hooks)'] };
    }
    return { ok: true, data: { hooks } };
  }

  if (section === 'structure') {
    const structure = normalizeStructureArray(raw.structure);
    if (structure.length === 0) {
      return { ok: false, missingLabels: ['โครงเรื่อง (structure)'] };
    }
    return { ok: true, data: { structure } };
  }

  if (section === 'script') {
    const rawScript = normalizeScriptArray(raw.script);
    if (rawScript.length === 0) {
      return { ok: false, missingLabels: ['สคริปต์เต็ม (script)'] };
    }
    const normalized = normalizeScriptWordCounts({ script: rawScript }, durationMinutes);
    return {
      ok: true,
      data: {
        script: normalized.script,
        totalEstimatedWords: normalized.totalEstimatedWords,
        targetDurationText: normalized.targetDurationText,
      },
    };
  }

  if (section === 'structure_script') {
    const structure = normalizeStructureArray(raw.structure);
    const rawScript = normalizeScriptArray(raw.script);
    const missing: string[] = [];
    if (structure.length === 0) missing.push('โครงเรื่อง (structure)');
    if (rawScript.length === 0) missing.push('สคริปต์เต็ม (script)');
    if (missing.length > 0) {
      return { ok: false, missingLabels: missing };
    }
    const normalized = normalizeScriptWordCounts({ script: rawScript }, durationMinutes);
    return {
      ok: true,
      data: {
        structure,
        script: normalized.script,
        totalEstimatedWords: normalized.totalEstimatedWords,
        targetDurationText: normalized.targetDurationText,
      },
    };
  }

  if (section === 'storyboard') {
    const storyboard = normalizeStoryboardArray(raw.storyboard);
    if (storyboard.length === 0) {
      return { ok: false, missingLabels: ['สตอรี่บอร์ด (storyboard)'] };
    }
    const masterVisualStyle =
      typeof raw.masterVisualStyle === 'string' && raw.masterVisualStyle.trim()
        ? raw.masterVisualStyle.trim()
        : undefined;
    return {
      ok: true,
      data: masterVisualStyle ? { storyboard, masterVisualStyle } : { storyboard },
    };
  }

  // packaging
  const titles = normalizeTitlesArray(raw.titles);
  const thumbnails = normalizeThumbnailsArray(raw.thumbnails);
  const prePublishChecklist = normalizeChecklistArray(raw.prePublishChecklist);
  const missing: string[] = [];
  if (titles.length === 0) missing.push('ไอเดียชื่อคลิป (titles)');
  if (thumbnails.length === 0) missing.push('ไอเดียภาพหน้าปก (thumbnails)');
  if (prePublishChecklist.length === 0) missing.push('เช็กลิสต์ก่อนโพสต์ (prePublishChecklist)');
  if (missing.length > 0) {
    return { ok: false, missingLabels: missing };
  }
  return {
    ok: true,
    data: { titles, thumbnails, prePublishChecklist },
  };
}

export function validateShortsPackResult(raw: Record<string, unknown>):
  | {
      ok: true;
      data: { shortClips: ShortClipContent[]; postingPlan: PostingPlanItem[] };
    }
  | { ok: false; missingLabels: string[] } {
  if (!Array.isArray(raw.shortClips) || raw.shortClips.length === 0) {
    return { ok: false, missingLabels: ['รายการคลิปสั้น (shortClips)'] };
  }

  const shortClips: ShortClipContent[] = raw.shortClips
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((sc, idx) => {
      const targetDurationSeconds: 30 | 45 | 60 =
        sc.targetDurationSeconds === 30 ||
        sc.targetDurationSeconds === 45 ||
        sc.targetDurationSeconds === 60
          ? sc.targetDurationSeconds
          : 45;
      const rawScript = normalizeScriptArray(sc.script);
      const normalized = normalizeScriptWordCounts(
        { script: rawScript },
        targetDurationSeconds / 60
      );
      const adaptationsRaw = Array.isArray(sc.platformAdaptations) ? sc.platformAdaptations : [];
      const platformAdaptations = adaptationsRaw
        .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
        .map((a) => ({
          platform: (String(a.platform || 'tiktok') as ShortClipContent['platformAdaptations'][number]['platform']),
          platformLabel: String(a.platformLabel || 'TikTok'),
          aspectRatio: (a.aspectRatio === '16:9' ? '16:9' : '9:16') as AspectRatio,
          suggestedTitleOrCaption: String(a.suggestedTitleOrCaption || ''),
          cta: String(a.cta || ''),
          hashtags: Array.isArray(a.hashtags) ? a.hashtags.map((h) => String(h)) : [],
        }));

      return {
        clipNumber: Number(sc.clipNumber) || idx + 1,
        title: String(sc.title || `คลิปสั้นที่ ${idx + 1}`),
        sourceTimestampRange: String(sc.sourceTimestampRange || '-'),
        targetDurationSeconds,
        whyThisSegment: String(sc.whyThisSegment || ''),
        hooks: normalizeHooksArray(sc.hooks),
        script: normalized.script || [],
        totalEstimatedWords: normalized.totalEstimatedWords || 0,
        storyboard: normalizeStoryboardArray(sc.storyboard),
        platformAdaptations,
      };
    });

  if (shortClips.length === 0) {
    return { ok: false, missingLabels: ['รายการคลิปสั้น (shortClips)'] };
  }

  const postingPlan: PostingPlanItem[] = Array.isArray(raw.postingPlan)
    ? raw.postingPlan
        .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
        .map((p, idx) => ({
          order: Number(p.order) || idx + 1,
          daySchedule: String(p.daySchedule || ''),
          clipLabel: String(p.clipLabel || ''),
          platform: (String(p.platform || 'youtube_long') as PostingPlanItem['platform']),
          platformLabel: String(p.platformLabel || ''),
          aspectRatio: (p.aspectRatio === '9:16' ? '9:16' : '16:9') as AspectRatio,
          durationText: String(p.durationText || ''),
          sourceTimestampRange: String(p.sourceTimestampRange || ''),
          recommendedTitleOrCaption: String(p.recommendedTitleOrCaption || ''),
          strategyNote: String(p.strategyNote || ''),
        }))
    : [];

  return { ok: true, data: { shortClips, postingPlan } };
}

export function validateShortSectionResult(
  section: ShortClipRegenerateSectionKey,
  raw: Record<string, unknown>,
  targetDurationSeconds: number
):
  | { ok: true; data: Partial<ShortClipContent> }
  | { ok: false; missingLabels: string[] } {
  if (section === 'hooks') {
    const hooks = normalizeHooksArray(raw.hooks);
    return hooks.length > 0
      ? { ok: true, data: { hooks } }
      : { ok: false, missingLabels: ['Hook คลิปสั้น (hooks)'] };
  }
  if (section === 'script') {
    const rawScript = normalizeScriptArray(raw.script);
    if (rawScript.length === 0) {
      return { ok: false, missingLabels: ['สคริปต์คลิปสั้น (script)'] };
    }
    const normalized = normalizeScriptWordCounts(
      { script: rawScript },
      targetDurationSeconds / 60
    );
    return {
      ok: true,
      data: {
        script: normalized.script,
        totalEstimatedWords: normalized.totalEstimatedWords,
      },
    };
  }
  if (section === 'storyboard') {
    const storyboard = normalizeStoryboardArray(raw.storyboard);
    return storyboard.length > 0
      ? { ok: true, data: { storyboard } }
      : { ok: false, missingLabels: ['สตอรี่บอร์ดคลิปสั้น (storyboard)'] };
  }

  const adaptationsRaw = Array.isArray(raw.platformAdaptations) ? raw.platformAdaptations : [];
  if (adaptationsRaw.length === 0) {
    return { ok: false, missingLabels: ['CTA และแฮชแท็กแยกแพลตฟอร์ม (platformAdaptations)'] };
  }
  const platformAdaptations = adaptationsRaw
    .filter((a): a is Record<string, unknown> => Boolean(a && typeof a === 'object'))
    .map((a) => ({
      platform: (String(a.platform || 'tiktok') as ShortClipContent['platformAdaptations'][number]['platform']),
      platformLabel: String(a.platformLabel || 'TikTok'),
      aspectRatio: (a.aspectRatio === '16:9' ? '16:9' : '9:16') as AspectRatio,
      suggestedTitleOrCaption: String(a.suggestedTitleOrCaption || ''),
      cta: String(a.cta || ''),
      hashtags: Array.isArray(a.hashtags) ? a.hashtags.map((h) => String(h)) : [],
    }));
  return { ok: true, data: { platformAdaptations } };
}

export function validateImagePromptsResult(raw: Record<string, unknown>):
  | {
      ok: true;
      data: {
        masterVisualStyle?: string;
        prompts: Array<{ sceneNumber: number; imagePrompt: string }>;
      };
    }
  | { ok: false; missingLabels: string[] } {
  if (!Array.isArray(raw.prompts) || raw.prompts.length === 0) {
    return { ok: false, missingLabels: ['รายการพรอมต์ภาพ (prompts)'] };
  }
  const prompts = raw.prompts
    .filter((p): p is Record<string, unknown> => Boolean(p && typeof p === 'object'))
    .map((p, idx) => ({
      sceneNumber: Number(p.sceneNumber) || idx + 1,
      imagePrompt: String(p.imagePrompt || '').trim(),
    }))
    .filter((p) => p.imagePrompt.length > 0);

  if (prompts.length === 0) {
    return { ok: false, missingLabels: ['พรอมต์ภาพภาษาอังกฤษในแต่ละฉาก (imagePrompt)'] };
  }

  return {
    ok: true,
    data: {
      masterVisualStyle:
        typeof raw.masterVisualStyle === 'string' && raw.masterVisualStyle.trim()
          ? raw.masterVisualStyle.trim()
          : undefined,
      prompts,
    },
  };
}

export function validateVideoBibleResult(
  raw: Record<string, unknown>,
  fallbackLookStyle?: string
): { ok: true; data: VideoBible } | { ok: false; missingLabels: string[] } {
  const missing: string[] = [];
  const rawChars = Array.isArray(raw.characters) ? raw.characters : [];
  const rawLocs = Array.isArray(raw.locations) ? raw.locations : [];

  if (rawLocs.length === 0) missing.push('สมุดฉาก (locations)');
  if (!raw.lookStyle && !fallbackLookStyle && rawChars.length === 0 && rawLocs.length === 0) {
    missing.push('สมุดตัวละครและสไตล์ภาพ (characters, lookStyle)');
  }
  if (missing.length > 0) {
    return { ok: false, missingLabels: missing };
  }

  const characters = rawChars
    .filter((c): c is Record<string, unknown> => Boolean(c && typeof c === 'object'))
    .map((c, idx) => {
      const refs =
        c.referencePortraitPrompts && typeof c.referencePortraitPrompts === 'object'
          ? (c.referencePortraitPrompts as Record<string, unknown>)
          : {};
      return {
        code: String(c.code || `CHAR_${String.fromCharCode(65 + idx)}`),
        nameTh: String(c.nameTh || `ตัวละคร ${idx + 1}`),
        fixedDescription: String(c.fixedDescription || ''),
        referencePortraitPrompts: {
          front: String(refs.front || ''),
          threeQuarter: String(refs.threeQuarter || ''),
          sideProfile: String(refs.sideProfile || ''),
        },
        uploadUsageTipTh: String(c.uploadUsageTipTh || ''),
      };
    });

  const locations = rawLocs
    .filter((l): l is Record<string, unknown> => Boolean(l && typeof l === 'object'))
    .map((l, idx) => ({
      code: String(l.code || `LOC_${idx + 1}`),
      nameTh: String(l.nameTh || `ฉาก ${idx + 1}`),
      fixedDescription: String(l.fixedDescription || ''),
    }));

  const lookStyle = String(
    raw.lookStyle || fallbackLookStyle || DEFAULT_LIVE_ACTION_LOOK_STYLE
  ).trim();

  return {
    ok: true,
    data: {
      lookStyle,
      characters,
      locations,
      updatedAt: new Date().toISOString(),
    },
  };
}

export function validateVideoPromptsResult(
  raw: Record<string, unknown>,
  bible: VideoBible,
  aspectRatio: AspectRatio,
  sharedVisualPrompts: boolean
): { ok: true; data: VideoPromptPack } | { ok: false; missingLabels: string[] } {
  if (!Array.isArray(raw.segments) || raw.segments.length === 0) {
    return { ok: false, missingLabels: ['รายการช่วงพรอมต์วิดีโอ 10 วินาที (segments)'] };
  }

  const segments: VideoSegmentPrompt[] = raw.segments
    .filter((s): s is Record<string, unknown> => Boolean(s && typeof s === 'object'))
    .map((seg) => hydrateSegmentWithVerbatimBible(seg, bible, aspectRatio, sharedVisualPrompts));

  const narrationMode: VideoPromptPack['narrationMode'] =
    raw.narrationMode === 'on_camera' || raw.narrationMode === 'mixed'
      ? raw.narrationMode
      : 'voice_over';

  return {
    ok: true,
    data: {
      aspectRatio,
      sharedCenterCrop: Boolean(sharedVisualPrompts && aspectRatio === '9:16'),
      narrationMode,
      segments,
      generatedAt: new Date().toISOString(),
    },
  };
}

export function validateVideoSegmentResult(
  raw: Record<string, unknown>,
  bible: VideoBible,
  aspectRatio: AspectRatio,
  sharedVisualPrompts: boolean,
  fallbackSegmentNumber: number,
  fallbackTimeRange: string,
  existingMeta?: { notesTh?: string; attemptCount?: number }
): { ok: true; data: VideoSegmentPrompt } | { ok: false; missingLabels: string[] } {
  if (!raw.actionAndCamera && !raw.startFrameInstruction) {
    return {
      ok: false,
      missingLabels: ['รายละเอียดฉากและการเคลื่อนกล้อง (actionAndCamera)'],
    };
  }
  const hydrated = hydrateSegmentWithVerbatimBible(
    {
      ...raw,
      segmentNumber: raw.segmentNumber ?? fallbackSegmentNumber,
      timeRange: raw.timeRange ?? fallbackTimeRange,
      status: 'pending',
      notesTh: existingMeta?.notesTh ?? (typeof raw.notesTh === 'string' ? raw.notesTh : ''),
      attemptCount:
        existingMeta?.attemptCount ??
        (typeof raw.attemptCount === 'number' ? raw.attemptCount : 0),
    },
    bible,
    aspectRatio,
    sharedVisualPrompts
  );
  return { ok: true, data: hydrated };
}

export function validateHookCheckResult(raw: Record<string, unknown>):
  | { ok: true; data: HookCheckResult }
  | { ok: false; missingLabels: string[] } {
  const missing: string[] = [];
  const rawDims = Array.isArray(raw.dimensions) ? raw.dimensions : [];
  const rawRewrites = Array.isArray(raw.rewrites) ? raw.rewrites : [];

  if (typeof raw.overallScore !== 'number' && Number.isNaN(Number(raw.overallScore))) {
    missing.push('คะแนนรวม (overallScore)');
  }
  if (rawDims.length === 0) missing.push('คะแนนแยก 5 ด้าน (dimensions)');
  if (rawRewrites.length === 0) missing.push('เวอร์ชันแก้ที่ดีขึ้น 3 แบบ (rewrites)');
  if (missing.length > 0) {
    return { ok: false, missingLabels: missing };
  }

  const validKeys = new Set<HookCheckDimension['key']>([
    'curiosity',
    'promiseClarity',
    'speedToPoint',
    'patternInterrupt',
    'channelFit',
  ]);
  const fallbackKeys: HookCheckDimension['key'][] = [
    'curiosity',
    'promiseClarity',
    'speedToPoint',
    'patternInterrupt',
    'channelFit',
  ];

  const dimensions: HookCheckDimension[] = rawDims
    .filter((d): d is Record<string, unknown> => Boolean(d && typeof d === 'object'))
    .map((d, idx) => {
      const k = String(d.key || '');
      const key = validKeys.has(k as HookCheckDimension['key'])
        ? (k as HookCheckDimension['key'])
        : fallbackKeys[idx % fallbackKeys.length];
      return {
        key,
        label: String(d.label || key),
        score: Math.min(10, Math.max(0, Number(d.score) || 0)),
        reason: String(d.reason || ''),
      };
    });

  const rewrites = rawRewrites
    .filter((r): r is Record<string, unknown> => Boolean(r && typeof r === 'object'))
    .map((r) => ({
      technique: String(r.technique || ''),
      hookText: String(r.hookText || ''),
      whatChanged: String(r.whatChanged || ''),
      whyBetter: String(r.whyBetter || ''),
    }))
    .filter((r) => r.hookText.trim().length > 0);

  if (rewrites.length === 0) {
    return { ok: false, missingLabels: ['เวอร์ชันแก้ที่ดีขึ้น (rewrites)'] };
  }

  return {
    ok: true,
    data: {
      overallScore: Math.min(10, Math.max(0, Number(raw.overallScore) || 0)),
      verdict: String(raw.verdict || ''),
      dimensions,
      rewrites,
    },
  };
}

export function validateTopicIdeasResult(raw: Record<string, unknown>):
  | { ok: true; data: { ideas: TopicIdeaSuggestion[] } }
  | { ok: false; missingLabels: string[] } {
  if (!Array.isArray(raw.ideas) || raw.ideas.length === 0) {
    return { ok: false, missingLabels: ['รายการไอเดียหัวข้อ (ideas)'] };
  }
  const ideas: TopicIdeaSuggestion[] = raw.ideas
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((item) => ({
      title: String(item.title || '').trim(),
      reasonItWorks: String(item.reasonItWorks || ''),
      hookAngle: String(item.hookAngle || ''),
    }))
    .filter((i) => i.title.length > 0);

  if (ideas.length === 0) {
    return { ok: false, missingLabels: ['ชื่อหัวข้อคลิป (title)'] };
  }
  return { ok: true, data: { ideas } };
}
