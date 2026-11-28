import type {
  AspectRatio,
  VideoBible,
  VideoPromptPack,
  VideoSegmentPrompt,
  VideoSegmentStatus,
} from '../types';

export const DEFAULT_LIVE_ACTION_LOOK_STYLE =
  'photorealistic, shot on cinema camera, 35mm lens, natural skin texture, soft cinematic lighting, subtle film grain, realistic color grading';

export const DEFAULT_VIDEO_NEGATIVE_PROMPT =
  'no text, no subtitles, no watermark, no extra fingers, no deformed hands, no face morphing, no changing clothes, no cartoon or CGI look';

export function getVideoSegmentStatusLabel(status?: VideoSegmentStatus): string {
  switch (status) {
    case 'generating':
      return 'กำลังเจนใน Gemini';
    case 'done':
      return 'เสร็จ';
    case 'needs_redo':
      return 'ต้องเจนใหม่';
    default:
      return 'ยังไม่ทำ';
  }
}

// ประกอบพรอมต์หลักของช่วง 10 วินาทีใหม่อย่างแม่นยำตามลำดับ:
// สไตล์ภาพ → ฉาก (คำต่อคำ) → ตัวละคร (คำต่อคำ) → แอ็กชัน 0-3s / 3-7s / 7-10s + มุมกล้อง + แสง → สัดส่วนภาพ → ความยาววิดีโอ
export function assembleVideoFullPrompt(params: {
  lookStyle: string;
  locationBlock: string;
  characterBlocks: string[];
  actionAndCamera: string;
  aspectRatio: AspectRatio;
  sharedCenterCrop?: boolean;
  sceneDurationSeconds?: number;
}): string {
  const style = params.lookStyle.trim() || DEFAULT_LIVE_ACTION_LOOK_STYLE;
  const loc = params.locationBlock.trim();
  const chars = params.characterBlocks.map((c) => c.trim()).filter(Boolean);
  const action = params.actionAndCamera.trim();
  const durationSec = Math.min(10, Math.max(1, Number(params.sceneDurationSeconds) || 10));

  const ratioSuffix =
    params.sharedCenterCrop && params.aspectRatio === '9:16'
      ? 'Aspect ratio 16:9 horizontal master framing with all key subjects strictly centered inside the middle vertical 9:16 safe-crop zone.'
      : `Aspect ratio ${params.aspectRatio}${
          params.aspectRatio === '9:16'
            ? ' vertical live-action framing, subject centered in safe zone.'
            : ' widescreen live-action cinema framing.'
        }`;
  const durationSuffix = `Duration ${durationSec} seconds.`;

  return [style, loc, ...chars, action, ratioSuffix, durationSuffix]
    .map((part) => part.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((part) => (/[.!?]$/.test(part) ? part : `${part}.`))
    .join(' ');
}

// ใช้เมื่อผู้ใช้แก้ไขสมุดตัวละคร / สมุดฉาก / สไตล์ภาพ แล้วกด "อัปเดตพรอมต์ทุกช่วง"
export function rebuildVideoPackFromBible(
  pack: VideoPromptPack,
  bible: VideoBible
): VideoPromptPack {
  const locMap = new Map(bible.locations.map((l) => [l.code.trim(), l.fixedDescription.trim()]));
  const charMap = new Map(bible.characters.map((c) => [c.code.trim(), c.fixedDescription.trim()]));
  const lookStyle = bible.lookStyle.trim() || DEFAULT_LIVE_ACTION_LOOK_STYLE;

  const updatedSegments: VideoSegmentPrompt[] = pack.segments.map((seg) => {
    const nextLocBlock =
      (seg.locationCode && locMap.get(seg.locationCode.trim())) || seg.locationBlock;

    const nextCharBlocks =
      seg.characterCodes && seg.characterCodes.length > 0
        ? seg.characterCodes.map((code, idx) => {
            const found = charMap.get(code.trim());
            return found ?? seg.characterBlocks[idx] ?? '';
          })
        : seg.characterBlocks;

    const cleanCharBlocks = nextCharBlocks.filter(Boolean);

    const rebuiltFull = assembleVideoFullPrompt({
      lookStyle,
      locationBlock: nextLocBlock,
      characterBlocks: cleanCharBlocks,
      actionAndCamera: seg.actionAndCamera,
      aspectRatio: pack.aspectRatio,
      sharedCenterCrop: pack.sharedCenterCrop,
      sceneDurationSeconds: seg.sceneDurationSeconds,
    });

    return {
      ...seg,
      styleBlock: lookStyle,
      locationBlock: nextLocBlock,
      characterBlocks: cleanCharBlocks,
      fullPrompt: rebuiltFull,
      negativePrompt: seg.negativePrompt || DEFAULT_VIDEO_NEGATIVE_PROMPT,
    };
  });

  return {
    ...pack,
    segments: updatedSegments,
  };
}

export function formatSingleVideoSegmentCopyText(seg: VideoSegmentPrompt): string {
  const lines: string[] = [
    `=== ช่วง ${seg.segmentNumber} (${seg.timeRange}) ===`,
    `พรอมต์หลัก (Prompt):`,
    seg.fullPrompt,
    '',
    `Negative Prompt: ${seg.negativePrompt}`,
    `เสียงและบทพูด: ${seg.audioAndDialogue}`,
  ];
  if (seg.isVoiceOver && seg.voiceOverTextTh) {
    lines.push(`บทบรรยายแยกสำหรับอัดเสียง (Voice-Over): ${seg.voiceOverTextTh}`);
  }
  lines.push(`เฟรมเริ่ม: ${seg.startFrameInstruction}`);
  lines.push(`เฟรมจบ: ${seg.endFrameDescription}`);
  lines.push(`แนะนำอัปโหลดรูปอ้างอิง: ${seg.recommendedRefUploadTh}`);
  lines.push(`บันทึกความต่อเนื่อง: ${seg.continuityNotesTh}`);
  lines.push(`ข้อควรระวังหน้าเพี้ยน: ${seg.faceDriftWarningTh}`);
  lines.push(`สถานะ: ${getVideoSegmentStatusLabel(seg.status)} (ครั้งที่เจน: ${seg.attemptCount ?? 0})`);
  if (seg.notesTh?.trim()) {
    lines.push(`หมายเหตุ: ${seg.notesTh.trim()}`);
  }
  return lines.join('\n');
}

export function formatAllVideoPromptsCopyText(
  bible: VideoBible | undefined,
  pack: VideoPromptPack,
  clipTitle?: string
): string {
  const lines: string[] = [];
  if (clipTitle) {
    lines.push(`### ${clipTitle} (${pack.aspectRatio}) ###`);
    lines.push('');
  }
  if (bible) {
    lines.push('--- สไตล์ภาพหลัก (Look Bible) ---');
    lines.push(bible.lookStyle);
    lines.push('');
    if (bible.characters.length > 0) {
      lines.push('--- สมุดตัวละคร (Character Bible) ---');
      bible.characters.forEach((c) => {
        lines.push(`[${c.code}] ${c.nameTh}: ${c.fixedDescription}`);
      });
      lines.push('');
    }
    if (bible.locations.length > 0) {
      lines.push('--- สมุดฉาก (Location Bible) ---');
      bible.locations.forEach((l) => {
        lines.push(`[${l.code}] ${l.nameTh}: ${l.fixedDescription}`);
      });
      lines.push('');
    }
  }
  pack.segments.forEach((seg) => {
    lines.push(formatSingleVideoSegmentCopyText(seg));
    lines.push('');
  });
  return lines.join('\n').trim();
}
