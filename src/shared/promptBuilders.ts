// ============================================================================
// โค้ดสร้างพรอมต์และ Schema กลางชุดเดียวที่ใช้ร่วมกันทั้ง:
// 1) โหมดใช้ API (server.ts)
// 2) โหมดใช้ Gemini แอพ (คัดลอกไปวางใน browser)
// ============================================================================

export interface ChannelProfileInput {
  channelName?: string;
  contentNiche?: string;
  toneAndCatchphrases?: string;
  targetAudience?: string;
  presentationStyle?: string;
  taboos?: string;
}

export interface ReferenceHookInput {
  hookText?: string;
  technique?: string;
  topic?: string;
  metricsNote?: string;
}

export interface PartPromptContext {
  recommendedHook?: string;
  structureSummary?: string;
  scriptDigest?: string;
  contextSummary?: string;
}

export const PLATFORM_RULES: Record<
  string,
  { label: string; aspectRatio: '16:9' | '9:16'; hookWindow: string; ruleText: string }
> = {
  youtube_long: {
    label: 'YouTube ยาว',
    aspectRatio: '16:9',
    hookWindow: '3-5 วินาทีแรก',
    ruleText:
      'แพลตฟอร์ม YouTube วิดีโอยาว (แนวนอน 16:9): เปิด Hook ภายใน 3-5 วินาทีแรกด้วย Curiosity Gap + Stakes, วาง Open Loop ข้ามช่วง, ไต่ระดับความตื่นเต้นก่อนจุดพีค, สตอรี่บอร์ดระบุเฟรมภาพ 16:9 และปิดด้วย CTA ชวนดูคลิปถัดไปหรือกดติดตาม',
  },
  youtube_shorts: {
    label: 'YouTube Shorts',
    aspectRatio: '9:16',
    hookWindow: '1-2 วินาทีแรก',
    ruleText:
      'แพลตฟอร์ม YouTube Shorts (แนวตั้ง 9:16): Hook ต้องหยุดนิ้วให้ได้ภายใน 1-2 วินาทีแรก ห้ามเกริ่นนำ, ตัดสลับภาพ/จังหวะเร็วทุก 3-6 วินาที, Text Overlay ต้องตัวใหญ่ กระชับ และอยู่ใน Safe Zone กลางจอ (หลบไอคอนด้านขวาและแถบข้อความด้านล่าง), สัดส่วนภาพสตอรี่บอร์ดเป็นแนวตั้ง 9:16 และจบแบบวนลูปหรือ CTA สั้นๆ กดติดตาม',
  },
  tiktok: {
    label: 'TikTok',
    aspectRatio: '9:16',
    hookWindow: '1-2 วินาทีแรก',
    ruleText:
      'แพลตฟอร์ม TikTok (แนวตั้ง 9:16): Hook ต้องกระแทกความสนใจใน 1-2 วินาทีแรก, ภาษาพูดเป็นกันเองมากและจังหวะเร็ว มี Re-hook/Pattern Interrupt ทุก 5-10 วินาที, ข้อความบนจอตัวใหญ่ วางใน Safe Zone ระดับสายตา (หลบปุ่มขวาและแคปชันล่าง), เฟรมภาพสตอรี่บอร์ดเป็นแนวตั้ง 9:16, CTA ชวนคอมเมนต์/เซฟ/แชร์',
  },
  reels: {
    label: 'Reels',
    aspectRatio: '9:16',
    hookWindow: '1-2 วินาทีแรก',
    ruleText:
      'แพลตฟอร์ม Instagram/Facebook Reels (แนวตั้ง 9:16): ดึงดูดสายตาด้วยภาพและประโยคเปิดใน 1-2 วินาทีแรก, เล่ากระชับ ภาพสวยลื่นไหล, ข้อความบนจอวางใน Safe Zone กลางจออ่านง่าย, เฟรมภาพสตอรี่บอร์ดเป็นแนวตั้ง 9:16 และ CTA ชวนแชร์ลงสตอรี่หรือกดบันทึก',
  },
  facebook: {
    label: 'Facebook',
    aspectRatio: '16:9',
    hookWindow: '1-3 วินาทีแรก',
    ruleText:
      'แพลตฟอร์ม Facebook Video (แนวนอน 16:9 หรือ 4:5): 1-3 วินาทีแรกต้องดึงคนดูที่เลื่อนฟีดแบบปิดเสียงให้หยุดดูได้ด้วย Text Overlay เปิดเรื่องที่ตัวใหญ่ชัดและภาพสะดุดตา, เน้นการเล่าเรื่องที่เข้าถึงง่าย ชวนให้คนอินและถกเถียงในคอมเมนต์, CTA ชวนแชร์และแสดงความคิดเห็น',
  },
};

export const BASE_STRATEGIST_INSTRUCTION = `คุณคือนักวางกลยุทธ์คอนเทนต์วิดีโอระดับโลก ที่เชี่ยวชาญการสร้างคลิป YouTube, Reels, TikTok และ Shorts ตามหลักการของครีเอเตอร์ที่ประสบความสำเร็จสูงสุดระดับโลก (เช่น แนวทางของ MrBeast)

จงยึดหลักการต่อไปนี้อย่างเคร่งครัดทุกครั้งที่คิดงาน:
1. Hook ช่วงเปิดคลิปต้องหยุดนิ้วคนดูให้ได้ทันที ด้วยการสร้างช่องว่างความอยากรู้ (Curiosity Gap), คำสัญญาที่ชัดเจน (Clear Value Promise), ความเสี่ยงสูง/ผลลัพธ์ที่คาดไม่ถึง (High Stakes), หรือภาพ/ประโยคที่ขัดความคาดหมาย (Pattern Interrupt)
2. ห้ามมีช่วงน่าเบื่อหรือช่วงยืดเยื้อเด็ดขาด ต้องมีจุดเปลี่ยน (Pattern Interrupt) หรือ Re-hook ใหม่เป็นระยะอย่างสม่ำเสมอ
3. ใช้เทคนิค Open Loop เปิดคำถามหรือปมค้างไว้ตั้งแต่ช่วงต้น แล้วค่อยทยอยเฉลยหรือเฉลยเต็มๆ ช่วงท้าย เพื่อรั้งคนดูให้อยู่จนจบคลิป
4. ไต่ระดับความตื่นเต้นและมูลค่าของเรื่อง (Escalation) ให้ช่วงกลางและช่วงท้ายเด็ด เข้มข้น และน่าติดตามกว่าช่วงต้นเสมอ
5. ตัดทุกคำที่ไม่จำเป็นทิ้ง ใช้ประโยคสั้น กระชับ พูดภาษาคนจริงๆ แบบธรรมชาติ ไม่ใช้คำทางการหรือคำฟุ่มเฟือย
6. จบด้วย Payoff ที่คุ้มค่าและตรงตามที่สัญญาไว้ใน Hook ตอนต้น แล้วค่อยปิดด้วย CTA สั้นๆ ที่กระชับและเหมาะกับแพลตฟอร์ม

กฎด้านความยาวและภาษา:
- ตอบเป็นภาษาไทยที่เป็นธรรมชาติ น่าฟัง และเหมาะกับการพูดออกกล้องทั้งหมด (ยกเว้นพรอมต์ภาพที่เป็นภาษาอังกฤษเมื่อถูกร้องขอ)
- คำนวณความเร็วการพูดภาษาไทยประมาณ 150-170 คำต่อนาที (เฉลี่ย 160 คำต่อนาที)
- สคริปต์เต็มต้องมีจำนวนคำรวมและ Timestamp ต่อประโยคสอดคล้องกับความยาวคลิปที่ผู้ใช้เลือกอย่างแม่นยำ`;

export const DEFAULT_LIVE_ACTION_LOOK_STYLE =
  'photorealistic, shot on cinema camera, 35mm lens, natural skin texture, soft cinematic lighting, subtle film grain, realistic color grading';

export const DEFAULT_VIDEO_NEGATIVE_PROMPT =
  'no text, no subtitles, no watermark, no extra fingers, no deformed hands, no face morphing, no changing clothes, no cartoon or CGI look';

export function formatDurationThai(durationMinutes: number): string {
  if (durationMinutes < 1) {
    const seconds = Math.round(durationMinutes * 60);
    return `${seconds} วินาที`;
  }
  return `${durationMinutes} นาที`;
}

// นับคำภาษาไทยด้วย Intl.Segmenter (แม่นกว่าการนับช่องว่างหรือตัวเลขที่ AI รายงานเอง)
const thaiWordSegmenter =
  typeof Intl !== 'undefined' && typeof Intl.Segmenter === 'function'
    ? new Intl.Segmenter('th', { granularity: 'word' })
    : null;

export function countThaiWords(text: string): number {
  const cleaned = String(text ?? '').trim();
  if (!cleaned) return 0;
  if (thaiWordSegmenter) {
    let count = 0;
    for (const part of thaiWordSegmenter.segment(cleaned)) {
      if (part.isWordLike) count += 1;
    }
    return count;
  }
  return cleaned.split(/\s+/).filter(Boolean).length;
}

export interface ScriptWordCountShape {
  script?: Array<{ wordCount?: number; spokenText?: string }>;
  totalEstimatedWords?: number;
  targetDurationText?: string;
}

export function normalizeScriptWordCounts<T extends ScriptWordCountShape>(
  data: T,
  durationMinutes: number
): T & { totalEstimatedWords: number; targetDurationText: string } {
  const script = Array.isArray(data.script)
    ? data.script.map((line) => ({
        ...line,
        wordCount: countThaiWords(String(line.spokenText ?? '')),
      }))
    : data.script;
  const totalEstimatedWords = Array.isArray(script)
    ? script.reduce((sum, line) => sum + Number(line.wordCount || 0), 0)
    : 0;
  const targetWords = Math.round(durationMinutes * 160);
  return {
    ...data,
    script,
    totalEstimatedWords,
    targetDurationText: `${formatDurationThai(durationMinutes)} (~${targetWords} คำ)`,
  };
}

export function validateScriptLength(
  parsed: unknown,
  durationMinutes: number
): { valid: boolean; reason?: string } {
  const script = (parsed as ScriptWordCountShape | null)?.script;
  if (!Array.isArray(script) || script.length === 0) {
    return { valid: false, reason: 'ไม่พบสคริปต์ในผลลัพธ์' };
  }
  const total = script.reduce(
    (sum, line) => sum + countThaiWords(String(line.spokenText ?? '')),
    0
  );
  const minWords = Math.round(durationMinutes * 150 * 0.9);
  const maxWords = Math.round(durationMinutes * 170 * 1.1);
  if (total < minWords) {
    return {
      valid: false,
      reason: `บทพูดสั้นเกินไป (ตัดคำภาษาไทยได้ ${total} คำ เป้าหมาย ${minWords}-${maxWords} คำ) ให้เขียนเนื้อหาเพิ่มให้พูดได้ครบ ${formatDurationThai(durationMinutes)}`,
    };
  }
  if (total > maxWords) {
    return {
      valid: false,
      reason: `บทพูดยาวเกินไป (ตัดคำภาษาไทยได้ ${total} คำ เป้าหมาย ${minWords}-${maxWords} คำ) ให้ตัดเนื้อหาให้พอดี`,
    };
  }
  return { valid: true };
}

export function buildSystemInstruction(
  platformId?: string,
  channelProfile?: ChannelProfileInput | null,
  referenceHooks?: ReferenceHookInput[]
): string {
  const parts: string[] = [BASE_STRATEGIST_INSTRUCTION];

  const platform = PLATFORM_RULES[platformId ?? 'youtube_long'] ?? PLATFORM_RULES.youtube_long;
  parts.push(`\n[ข้อกำหนดแพลตฟอร์มเป้าหมาย]\n${platform.ruleText}`);

  if (channelProfile && channelProfile.channelName) {
    parts.push(`\n[โปรไฟล์สไตล์ช่องที่ต้องสวมบทบาทในการเขียน]
- ชื่อช่อง: ${channelProfile.channelName}
- แนวคอนเทนต์: ${channelProfile.contentNiche || '-'}
- โทนเสียงและคำติดปาก: ${channelProfile.toneAndCatchphrases || '-'}
- กลุ่มผู้ชมหลัก: ${channelProfile.targetAudience || '-'}
- รูปแบบการนำเสนอ: ${channelProfile.presentationStyle || '-'}
- สิ่งที่ห้ามพูด / ห้ามทำเด็ดขาด: ${channelProfile.taboos || 'ไม่มี'}
*สำคัญมาก: ปรับน้ำเสียง จังหวะการเล่า และคำติดปากในบทพูด/Hook ให้เป็นเอกลักษณ์ของช่อง "${channelProfile.channelName}" อย่างเป็นธรรมชาติ และหลีกเลี่ยงสิ่งที่ห้ามทำอย่างเคร่งครัด*`);
  }

  if (Array.isArray(referenceHooks) && referenceHooks.length > 0) {
    const formatted = referenceHooks
      .slice(0, 5)
      .map(
        (h, i) =>
          `${i + 1}. "${h.hookText || ''}" (เทคนิค: ${h.technique || '-'}, หัวข้อเดิม: ${h.topic || '-'}${h.metricsNote ? `, ผลลัพธ์: ${h.metricsNote}` : ''})`
      )
      .join('\n');
    parts.push(`\n[คลัง Hook ที่เคยเวิร์กจริงของช่องนี้ — ใช้เรียนรู้รสนิยมของผู้ใช้]
${formatted}
*คำแนะนำ: จงวิเคราะห์จังหวะ น้ำเสียง และโครงสร้างจิตวิทยาที่ผู้ใช้ชอบจากตัวอย่างเหล่านี้ เพื่อปรับ Hook ใหม่ให้โดนใจสไตล์นี้มากขึ้น แต่ห้ามลอกประโยคเดิมซ้ำเด็ดขาด ต้องคิดประโยคใหม่ที่เหมาะกับหัวข้อปัจจุบัน*`);
  }

  return parts.join('\n');
}

// ============================================================================
// JSON Schema กลาง (ใช้ทั้งใน API Mode และ Gemini App Mode)
// ============================================================================

export const FULL_CONTENT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    titles: {
      type: 'array',
      description: 'ไอเดียชื่อคลิปที่น่าคลิก 10 แบบ จัดกลุ่มตามเทคนิคจิตวิทยา พร้อมคะแนนความน่าคลิกเต็ม 10',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'ชื่อคลิปภาษาไทย' },
          techniqueGroup: {
            type: 'string',
            description: 'กลุ่มเทคนิค เช่น ความอยากรู้, ตัวเลข, ความกลัว/ความเสี่ยง, ท้าทายความเชื่อ, ผลลัพธ์สุดขั้ว',
          },
          angle: { type: 'string', description: 'เหตุผลหรือจุดดึงดูดของชื่อนี้' },
          clickScore: { type: 'number', description: 'คะแนนประเมินความน่าคลิก 1.0 ถึง 10.0' },
        },
        required: ['title', 'techniqueGroup', 'angle', 'clickScore'],
      },
    },
    thumbnails: {
      type: 'array',
      description: 'ไอเดียภาพหน้าปก (Thumbnail) 5 แบบ',
      items: {
        type: 'object',
        properties: {
          concept: { type: 'string', description: 'คอนเซปต์หลักของภาพหน้าปก' },
          visualElements: { type: 'string', description: 'ภาพหลัก สีหน้า วัตถุ การจัดวางองค์ประกอบ' },
          textOnThumbnail: { type: 'string', description: 'ข้อความสั้นๆ บนปก (ไม่เกิน 4 คำ)' },
          colorScheme: { type: 'string', description: 'โทนสีหลักและสีตัดกันที่แนะนำ' },
          emotionTrigger: { type: 'string', description: 'อารมณ์หรือความอยากรู้ที่กระตุ้นให้คนกด' },
        },
        required: ['concept', 'visualElements', 'textOnThumbnail', 'colorScheme', 'emotionTrigger'],
      },
    },
    hooks: {
      type: 'array',
      description: 'Hook 5 แบบ สำหรับช่วงเปิดคลิป โดยต้องมี 1 แบบที่ isRecommended เป็น true',
      items: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          technique: { type: 'string', description: 'เทคนิคที่ใช้ เช่น Curiosity Gap, High Stakes, Contrarian' },
          spokenLine: { type: 'string', description: 'บทพูดจริงในช่วงเปิดคลิป' },
          visualAction: { type: 'string', description: 'ภาพ มุมกล้อง หรือแอ็กชันที่เห็นในช่วงเปิดคลิป' },
          whyItWorks: { type: 'string', description: 'เหตุผลเชิงจิตวิทยาที่หยุดนิ้วคนดูได้' },
          isRecommended: { type: 'boolean', description: 'เป็น Hook ที่แนะนำว่าดีที่สุดหรือไม่ (เลือกเพียง 1 แบบ)' },
          recommendationReason: { type: 'string', description: 'เหตุผลเพิ่มเติมหากแนะนำ (ถ้าไม่ใช่ใส่คำอธิบายสั้นๆ)' },
        },
        required: ['id', 'technique', 'spokenLine', 'visualAction', 'whyItWorks', 'isRecommended', 'recommendationReason'],
      },
    },
    structure: {
      type: 'array',
      description: 'โครงเรื่องแบ่งเป็นช่วง (Hook -> เปิดเรื่อง -> ไต่ระดับ -> จุดพีค -> Payoff -> CTA) พร้อมระบุ Re-hook และ Open loop',
      items: {
        type: 'object',
        properties: {
          phase: { type: 'string', description: 'ชื่อช่วง เช่น Hook, เปิดเรื่อง, ไต่ระดับ 1, จุดพีค, Payoff, CTA' },
          timeRange: { type: 'string', description: 'ช่วงเวลา เช่น 00:00 - 00:05' },
          goal: { type: 'string', description: 'เป้าหมายด้าน Retention ของช่วงนี้' },
          summary: { type: 'string', description: 'สรุปเนื้อหาและจุดไต่ระดับความตื่นเต้น' },
          retentionDeviceType: { type: 'string', description: 'เครื่องมือดึงคนดูที่ใช้ เช่น Hook, Open Loop, Re-hook / Pattern Interrupt, Payoff' },
          retentionDeviceDetail: { type: 'string', description: 'รายละเอียดของ Re-hook หรือ Open loop ที่ใส่ในช่วงนี้' },
        },
        required: ['phase', 'timeRange', 'goal', 'summary', 'retentionDeviceType', 'retentionDeviceDetail'],
      },
    },
    script: {
      type: 'array',
      description: 'สคริปต์เต็มแบบมี Timestamp ต่อประโยค ความยาวสอดคล้องกับเวลาที่กำหนด (150-170 คำ/นาที)',
      items: {
        type: 'object',
        properties: {
          timestamp: { type: 'string', description: 'เวลา เช่น 00:00 - 00:04' },
          speakerNote: { type: 'string', description: 'น้ำเสียง จังหวะ หรืออารมณ์การพูด' },
          spokenText: { type: 'string', description: 'บทพูดภาษาคนจริงๆ สั้น กระชับ' },
          wordCount: { type: 'integer', description: 'จำนวนคำโดยประมาณของประโยคนี้' },
        },
        required: ['timestamp', 'speakerNote', 'spokenText', 'wordCount'],
      },
    },
    totalEstimatedWords: { type: 'integer', description: 'จำนวนคำรวมทั้งหมดของสคริปต์' },
    targetDurationText: { type: 'string', description: 'สรุปความยาวเป้าหมาย เช่น 3 นาที (~480 คำ)' },
    masterVisualStyle: {
      type: 'string',
      description: 'คำอธิบายสไตล์ภาพหลักเป็นภาษาอังกฤษสั้นๆ สำหรับคุมโทนภาพประกอบให้เหมือนกันทั้งคลิป',
    },
    storyboard: {
      type: 'array',
      description: 'ตารางสตอรี่บอร์ดต่อฉาก ครอบคลุมตั้งแต่ต้นจนจบคลิป สอดคล้องกับสัดส่วนภาพของแพลตฟอร์ม',
      items: {
        type: 'object',
        properties: {
          sceneNumber: { type: 'integer' },
          timeRange: { type: 'string', description: 'ช่วงเวลาของฉาก เช่น 00:00 - 00:05' },
          visualAndCamera: { type: 'string', description: 'ภาพ มุมกล้อง ขนาดภาพ สัดส่วนเฟรม และการเคลื่อนไหว' },
          dialogue: { type: 'string', description: 'บทพูดหรือเสียงบรรยายในฉากนี้' },
          textOverlay: { type: 'string', description: 'ข้อความที่ขึ้นบนหน้าจอ (ระบุตำแหน่ง Safe Zone สำหรับคลิปแนวตั้ง ถ้าไม่มีระบุว่า -)' },
          soundAndMusic: { type: 'string', description: 'เสียงประกอบ SFX และอารมณ์เพลง BGM' },
          editingNotes: { type: 'string', description: 'หมายเหตุตัดต่อ เช่น จังหวะตัด, Zoom in, B-roll, Pattern Interrupt' },
        },
        required: ['sceneNumber', 'timeRange', 'visualAndCamera', 'dialogue', 'textOverlay', 'soundAndMusic', 'editingNotes'],
      },
    },
    prePublishChecklist: {
      type: 'array',
      description: 'เช็กลิสต์สั้นๆ ก่อนโพสต์เพื่อเช็ก Retention และคุณภาพ 5-6 ข้อ',
      items: {
        type: 'object',
        properties: {
          item: { type: 'string', description: 'รายการที่ต้องตรวจสอบ' },
          reason: { type: 'string', description: 'เหตุผลด้าน Retention หรือ CTR' },
        },
        required: ['item', 'reason'],
      },
    },
  },
  required: [
    'titles',
    'thumbnails',
    'hooks',
    'structure',
    'script',
    'totalEstimatedWords',
    'targetDurationText',
    'masterVisualStyle',
    'storyboard',
    'prePublishChecklist',
  ],
} as const;

export const SECTION_JSON_SCHEMAS: Record<string, object> = {
  hooks: {
    type: 'object',
    properties: {
      hooks: FULL_CONTENT_JSON_SCHEMA.properties.hooks,
    },
    required: ['hooks'],
  },
  structure: {
    type: 'object',
    properties: {
      structure: FULL_CONTENT_JSON_SCHEMA.properties.structure,
    },
    required: ['structure'],
  },
  script: {
    type: 'object',
    properties: {
      script: FULL_CONTENT_JSON_SCHEMA.properties.script,
      totalEstimatedWords: FULL_CONTENT_JSON_SCHEMA.properties.totalEstimatedWords,
      targetDurationText: FULL_CONTENT_JSON_SCHEMA.properties.targetDurationText,
    },
    required: ['script', 'totalEstimatedWords', 'targetDurationText'],
  },
  storyboard: {
    type: 'object',
    properties: {
      masterVisualStyle: FULL_CONTENT_JSON_SCHEMA.properties.masterVisualStyle,
      storyboard: FULL_CONTENT_JSON_SCHEMA.properties.storyboard,
    },
    required: ['masterVisualStyle', 'storyboard'],
  },
  packaging: {
    type: 'object',
    properties: {
      titles: FULL_CONTENT_JSON_SCHEMA.properties.titles,
      thumbnails: FULL_CONTENT_JSON_SCHEMA.properties.thumbnails,
      prePublishChecklist: FULL_CONTENT_JSON_SCHEMA.properties.prePublishChecklist,
    },
    required: ['titles', 'thumbnails', 'prePublishChecklist'],
  },
};

export const STRUCTURE_AND_SCRIPT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    structure: FULL_CONTENT_JSON_SCHEMA.properties.structure,
    script: FULL_CONTENT_JSON_SCHEMA.properties.script,
    totalEstimatedWords: FULL_CONTENT_JSON_SCHEMA.properties.totalEstimatedWords,
    targetDurationText: FULL_CONTENT_JSON_SCHEMA.properties.targetDurationText,
  },
  required: ['structure', 'script', 'totalEstimatedWords', 'targetDurationText'],
};

export const HOOK_CHECK_JSON_SCHEMA = {
  type: 'object',
  properties: {
    overallScore: { type: 'number', description: 'คะแนนรวมเฉลี่ยเต็ม 10 (ทศนิยม 1 ตำแหน่ง)' },
    verdict: { type: 'string', description: 'สรุปจุดแข็งจุดอ่อนของ Hook นี้สั้นๆ' },
    dimensions: {
      type: 'array',
      description: 'คะแนนแยก 5 ด้าน (curiosity, promiseClarity, speedToPoint, patternInterrupt, channelFit)',
      items: {
        type: 'object',
        properties: {
          key: { type: 'string', description: 'curiosity | promiseClarity | speedToPoint | patternInterrupt | channelFit' },
          label: { type: 'string', description: 'ชื่อเกณฑ์ภาษาไทย' },
          score: { type: 'number', description: 'คะแนน 0-10' },
          reason: { type: 'string', description: 'เหตุผลสั้นๆ กระชับ ตรงจุด' },
        },
        required: ['key', 'label', 'score', 'reason'],
      },
    },
    rewrites: {
      type: 'array',
      description: 'เวอร์ชันแก้ที่ดีขึ้น 3 แบบ',
      items: {
        type: 'object',
        properties: {
          technique: { type: 'string', description: 'เทคนิคที่ใช้' },
          hookText: { type: 'string', description: 'บทพูด Hook ที่ปรับปรุงใหม่' },
          whatChanged: { type: 'string', description: 'ระบุว่าแก้อะไรจากต้นฉบับ' },
          whyBetter: { type: 'string', description: 'อธิบายว่าทำไมเวอร์ชันนี้จึงหยุดคนดูได้ดีกว่า' },
        },
        required: ['technique', 'hookText', 'whatChanged', 'whyBetter'],
      },
    },
  },
  required: ['overallScore', 'verdict', 'dimensions', 'rewrites'],
};

export const IMAGE_PROMPTS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    masterVisualStyle: {
      type: 'string',
      description: 'English description of the cohesive master art/visual style used across all scenes',
    },
    prompts: {
      type: 'array',
      items: {
        type: 'object',
        properties: {
          sceneNumber: { type: 'integer' },
          imagePrompt: {
            type: 'string',
            description:
              'Detailed English image generation prompt specifying subject, environment, lighting, mood, camera angle, framing aspect ratio, and consistent master style',
          },
        },
        required: ['sceneNumber', 'imagePrompt'],
      },
    },
  },
  required: ['masterVisualStyle', 'prompts'],
};

export const TOPIC_IDEAS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    ideas: {
      type: 'array',
      description: 'ไอเดียหัวข้อคลิปใหม่ 10 เรื่องที่เหมาะกับโปรไฟล์ช่องและแพลตฟอร์ม',
      items: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'หัวข้อคลิปที่น่าสนใจและเฉพาะเจาะจง' },
          reasonItWorks: { type: 'string', description: 'เหตุผลเชิงกลยุทธ์ว่าทำไมหัวข้อนี้น่าจะเวิร์กและยอดวิวดี' },
          hookAngle: { type: 'string', description: 'ไอเดียมุมเปิดคลิป 1-2 ประโยคแรก' },
        },
        required: ['title', 'reasonItWorks', 'hookAngle'],
      },
    },
  },
  required: ['ideas'],
};

export const SHORT_CLIP_OBJECT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    clipNumber: { type: 'integer' },
    title: { type: 'string', description: 'ชื่อ/คอนเซปต์ของคลิปสั้นนี้' },
    sourceTimestampRange: {
      type: 'string',
      description: 'ช่วงเวลาที่ตัดมาจากคลิปหลัก เช่น 01:15 - 02:05',
    },
    targetDurationSeconds: { type: 'integer', description: 'ความยาวเป็นวินาที (30, 45, หรือ 60)' },
    whyThisSegment: {
      type: 'string',
      description: 'เหตุผลที่เลือกช่วงนี้จากคลิปหลักมาทำคลิปสั้น',
    },
    hooks: {
      type: 'array',
      description: 'Hook ใหม่ 3-5 แบบภายใน 1-2 วินาทีแรก (ห้ามใช้ประโยคเปิดเดิมของคลิปหลัก)',
      items: FULL_CONTENT_JSON_SCHEMA.properties.hooks.items,
    },
    script: {
      type: 'array',
      description: 'สคริปต์เขียนใหม่ให้จบในตัว มีจุดพีค Payoff และปิดด้วย CTA ชวนดูคลิปเต็มบน YouTube',
      items: FULL_CONTENT_JSON_SCHEMA.properties.script.items,
    },
    totalEstimatedWords: { type: 'integer' },
    storyboard: {
      type: 'array',
      description: 'สตอรี่บอร์ดจังหวะเร็ว เปลี่ยนภาพ/จังหวะทุก 3-5 วินาที ข้อความบนจอตัวใหญ่ใน Safe Zone กลางจอ',
      items: FULL_CONTENT_JSON_SCHEMA.properties.storyboard.items,
    },
    platformAdaptations: {
      type: 'array',
      description: 'CTA แคปชัน และแฮชแท็กที่ปรับให้เหมาะกับแต่ละแพลตฟอร์มคลิปสั้นที่เลือก',
      items: {
        type: 'object',
        properties: {
          platform: { type: 'string', description: 'youtube_shorts | tiktok | reels | facebook' },
          platformLabel: { type: 'string' },
          aspectRatio: { type: 'string', description: '9:16 หรือ 16:9' },
          suggestedTitleOrCaption: { type: 'string' },
          cta: { type: 'string', description: 'CTA ปิดท้ายที่เหมาะกับแพลตฟอร์มนั้นและชวนไปดูคลิปเต็มบน YouTube' },
          hashtags: {
            type: 'array',
            items: { type: 'string' },
          },
        },
        required: ['platform', 'platformLabel', 'aspectRatio', 'suggestedTitleOrCaption', 'cta', 'hashtags'],
      },
    },
  },
  required: [
    'clipNumber',
    'title',
    'sourceTimestampRange',
    'targetDurationSeconds',
    'whyThisSegment',
    'hooks',
    'script',
    'totalEstimatedWords',
    'storyboard',
    'platformAdaptations',
  ],
} as const;

export const SHORTS_PACK_JSON_SCHEMA = {
  type: 'object',
  properties: {
    shortClips: {
      type: 'array',
      items: SHORT_CLIP_OBJECT_JSON_SCHEMA,
    },
    postingPlan: {
      type: 'array',
      description: 'ตารางแผนโพสต์เรียงลำดับวันเวลาที่ควรลงของทั้งคลิปหลักและคลิปสั้นทุกแพลตฟอร์ม',
      items: {
        type: 'object',
        properties: {
          order: { type: 'integer' },
          daySchedule: { type: 'string', description: 'เช่น วันที่ 1 (18:00 น.) - ลงคลิปหลักก่อน หรือ วันที่ 2 - ลงคลิปสั้นกระตุ้น' },
          clipLabel: { type: 'string', description: 'เช่น คลิปหลัก (แนวนอน) หรือ คลิปสั้นที่ 1' },
          platform: { type: 'string' },
          platformLabel: { type: 'string' },
          aspectRatio: { type: 'string' },
          durationText: { type: 'string' },
          sourceTimestampRange: { type: 'string', description: 'ช่วงที่ตัดมา (สำหรับคลิปหลักใส่ "เต็มเรื่อง")' },
          recommendedTitleOrCaption: { type: 'string' },
          strategyNote: { type: 'string', description: 'เหตุผลลำดับการโพสต์ เช่น โพสต์สั้นดึงคนดูไปคลิปเต็ม' },
        },
        required: [
          'order',
          'daySchedule',
          'clipLabel',
          'platform',
          'platformLabel',
          'aspectRatio',
          'durationText',
          'sourceTimestampRange',
          'recommendedTitleOrCaption',
          'strategyNote',
        ],
      },
    },
  },
  required: ['shortClips', 'postingPlan'],
};

export const SHORT_CLIP_SECTION_JSON_SCHEMAS: Record<string, object> = {
  hooks: {
    type: 'object',
    properties: {
      hooks: SHORT_CLIP_OBJECT_JSON_SCHEMA.properties.hooks,
    },
    required: ['hooks'],
  },
  script: {
    type: 'object',
    properties: {
      script: SHORT_CLIP_OBJECT_JSON_SCHEMA.properties.script,
      totalEstimatedWords: { type: 'integer' },
    },
    required: ['script', 'totalEstimatedWords'],
  },
  storyboard: {
    type: 'object',
    properties: {
      storyboard: SHORT_CLIP_OBJECT_JSON_SCHEMA.properties.storyboard,
    },
    required: ['storyboard'],
  },
  adaptations: {
    type: 'object',
    properties: {
      platformAdaptations: SHORT_CLIP_OBJECT_JSON_SCHEMA.properties.platformAdaptations,
    },
    required: ['platformAdaptations'],
  },
};

export const VIDEO_BIBLE_JSON_SCHEMA = {
  type: 'object',
  properties: {
    lookStyle: {
      type: 'string',
      description:
        'Single English photorealistic live-action cinema look style block used at the start of every prompt',
    },
    characters: {
      type: 'array',
      description: 'ตัวละครหลักที่ปรากฏในเรื่อง ไม่เกิน 3 ตัว',
      items: {
        type: 'object',
        properties: {
          code: { type: 'string', description: 'รหัสตัวละคร เช่น CHAR_A, CHAR_B, CHAR_C' },
          nameTh: { type: 'string', description: 'ชื่อหรือบทบาทภาษาไทย' },
          fixedDescription: {
            type: 'string',
            description:
              'Strict locked single-paragraph English description: gender, approx age, ethnicity/skin tone, face shape, hair style+color, eye color, distinctive marks (mole/scar/glasses/facial hair), build, exact outfit and footwear worn throughout',
          },
          referencePortraitPrompts: {
            type: 'object',
            properties: {
              front: {
                type: 'string',
                description:
                  'Photorealistic front-facing character reference portrait prompt on plain neutral studio background with soft even lighting',
              },
              threeQuarter: {
                type: 'string',
                description:
                  'Photorealistic 3/4 angle character reference portrait prompt on plain neutral studio background with soft even lighting',
              },
              sideProfile: {
                type: 'string',
                description:
                  'Photorealistic side-profile character reference portrait prompt on plain neutral studio background with soft even lighting',
              },
            },
            required: ['front', 'threeQuarter', 'sideProfile'],
          },
          uploadUsageTipTh: {
            type: 'string',
            description: 'คำแนะนำสั้นๆ ภาษาไทยว่าต้องอัปโหลดรูปต้นแบบไหนในคลิป',
          },
        },
        required: [
          'code',
          'nameTh',
          'fixedDescription',
          'referencePortraitPrompts',
          'uploadUsageTipTh',
        ],
      },
    },
    locations: {
      type: 'array',
      description: 'สมุดฉากหลักที่ปรากฏในเรื่อง',
      items: {
        type: 'object',
        properties: {
          code: { type: 'string', description: 'รหัสฉาก เช่น LOC_1, LOC_2' },
          nameTh: { type: 'string', description: 'ชื่อฉากภาษาไทย' },
          fixedDescription: {
            type: 'string',
            description:
              'Strict locked English location description covering physical environment, key props, time of day, and weather/atmosphere',
          },
        },
        required: ['code', 'nameTh', 'fixedDescription'],
      },
    },
  },
  required: ['lookStyle', 'characters', 'locations'],
};

export const VIDEO_SEGMENT_JSON_SCHEMA = {
  type: 'object',
  properties: {
    segmentNumber: { type: 'integer' },
    timeRange: { type: 'string', description: 'ช่วงเวลา 10 วินาที เช่น 00:00-00:10' },
    sceneDurationSeconds: { type: 'integer', description: 'ความยาวช่วงเป็นวินาที (ปกติ 10, ช่วงสุดท้ายสั้นกว่าได้)' },
    shotCount: { type: 'integer', description: 'จำนวนช็อตในช่วงนี้ (1 หรือสูงสุด 2 ช็อต)' },
    isVoiceOver: {
      type: 'boolean',
      description: 'true ถ้าเป็นเสียงบรรยายที่ไม่ให้ตัวละครขยับปากพูด, false ถ้าตัวละครพูดออกกล้อง',
    },
    voiceOverTextTh: {
      type: 'string',
      description: 'บทบรรยายภาษาไทยแยกไว้สำหรับอัดเสียงต่างหาก (ถ้าไม่มีใส่ "-")',
    },
    locationCode: { type: 'string', description: 'รหัสฉากจากสมุดฉาก เช่น LOC_1' },
    characterCodes: {
      type: 'array',
      description: 'รหัสตัวละครที่อยู่ในช็อตนี้ (ไม่เกิน 2 ตัวต่อ 1 ช็อต)',
      items: { type: 'string' },
    },
    actionAndCamera: {
      type: 'string',
      description:
        'English action timed second-by-second (e.g. "0-3s: ..., 3-7s: ..., 7-10s: ...") followed by camera angle & movement and lighting & mood. Do NOT repeat the character/location/style blocks here.',
    },
    audioAndDialogue: {
      type: 'string',
      description:
        'เสียงและบทพูด (ถ้าพูดออกกล้องจำกัด <= 25-30 คำภาษาไทยต่อ 10 วิ + เสียงบรรยากาศ + ดนตรี; ถ้าเป็น voice-over ระบุว่าไม่มีขยับปาก + เสียงบรรยากาศ + ดนตรี)',
    },
    startFrameInstruction: {
      type: 'string',
      description:
        'ช่วงที่ 1 ให้บอกให้ใช้รูปต้นแบบตัวละคร; ช่วงถัดไปให้ขึ้นต้นว่า "ใช้เฟรมสุดท้ายของช่วงก่อนหน้าเป็นเฟรมเริ่ม" พร้อมบรรยายภาพเฟรมนั้นสั้นๆ',
    },
    endFrameDescription: {
      type: 'string',
      description: 'บรรยายภาพเฟรมสุดท้ายของช่วงนี้ เพื่อให้ช่วงถัดไปต่อได้เนียน',
    },
    continuityNotesTh: {
      type: 'string',
      description: 'บันทึกความต่อเนื่องภาษาไทย: ตำแหน่งของ ทิศทางการมอง ชุดตัวละคร',
    },
    faceDriftWarningTh: {
      type: 'string',
      description:
        'ข้อควรระวังหน้าเพี้ยนภาษาไทยและทางแก้ (เช่น ถ้าหมุนตัวหรือใกล้เกินให้ถ่ายจากด้านหลัง ใช้เงา หรือช็อตมือแทนใบหน้า)',
    },
    recommendedRefUploadTh: {
      type: 'string',
      description: 'แนะนำสั้นๆ ภาษาไทยว่าต้องอัปโหลดรูปต้นแบบตัวละครไหนและเฟรมไหนในเครื่องมือเจนวิดีโอ',
    },
  },
  required: [
    'segmentNumber',
    'timeRange',
    'sceneDurationSeconds',
    'shotCount',
    'isVoiceOver',
    'voiceOverTextTh',
    'locationCode',
    'characterCodes',
    'actionAndCamera',
    'audioAndDialogue',
    'startFrameInstruction',
    'endFrameDescription',
    'continuityNotesTh',
    'faceDriftWarningTh',
    'recommendedRefUploadTh',
  ],
};

export const VIDEO_PROMPTS_JSON_SCHEMA = {
  type: 'object',
  properties: {
    narrationMode: {
      type: 'string',
      description: 'voice_over | on_camera | mixed',
    },
    segments: {
      type: 'array',
      items: VIDEO_SEGMENT_JSON_SCHEMA,
    },
  },
  required: ['narrationMode', 'segments'],
};

// ============================================================================
// Video Bible Hydration Helper (ใช้ร่วมกันทั้ง API และ Gemini App Mode)
// ============================================================================

export interface BibleCharacterInput {
  code?: string;
  nameTh?: string;
  fixedDescription?: string;
}

export interface BibleLocationInput {
  code?: string;
  nameTh?: string;
  fixedDescription?: string;
}

export interface VideoBibleInput {
  lookStyle?: string;
  characters?: BibleCharacterInput[];
  locations?: BibleLocationInput[];
}

export function hydrateSegmentWithVerbatimBible(
  rawSeg: Record<string, unknown>,
  bible: VideoBibleInput,
  aspectRatio: '16:9' | '9:16',
  sharedVisualPrompts: boolean
) {
  const lookStyle = (bible.lookStyle || '').trim() || DEFAULT_LIVE_ACTION_LOOK_STYLE;
  const locList = Array.isArray(bible.locations) ? bible.locations : [];
  const charList = Array.isArray(bible.characters) ? bible.characters : [];

  const locCode = String(rawSeg.locationCode || locList[0]?.code || 'LOC_1').trim();
  const matchedLoc =
    locList.find((l) => (l.code || '').trim().toUpperCase() === locCode.toUpperCase()) ??
    locList[0];
  const locationBlock = (matchedLoc?.fixedDescription || '').trim();

  const rawCharCodes = Array.isArray(rawSeg.characterCodes)
    ? rawSeg.characterCodes.map((c) => String(c).trim()).filter(Boolean)
    : [];
  const cappedCharCodes = rawCharCodes.slice(0, 2);

  const characterBlocks: string[] = [];
  const resolvedCharCodes: string[] = [];
  for (const code of cappedCharCodes) {
    const matched = charList.find(
      (c) => (c.code || '').trim().toUpperCase() === code.toUpperCase()
    );
    if (matched?.fixedDescription) {
      resolvedCharCodes.push((matched.code || code).trim());
      characterBlocks.push(matched.fixedDescription.trim());
    }
  }

  const sceneDurationSeconds = Math.min(10, Math.max(1, Number(rawSeg.sceneDurationSeconds) || 10));
  const actionAndCamera = String(rawSeg.actionAndCamera || '').trim();
  const ratioSuffix =
    sharedVisualPrompts && aspectRatio === '9:16'
      ? 'Aspect ratio 16:9 horizontal master framing with all key subjects strictly centered inside the middle vertical 9:16 safe-crop zone.'
      : `Aspect ratio ${aspectRatio}${
          aspectRatio === '9:16'
            ? ' vertical live-action framing, subject centered in safe zone.'
            : ' widescreen live-action cinema framing.'
        }`;
  const durationSuffix = `Duration ${sceneDurationSeconds} seconds.`;

  const fullPrompt = [
    lookStyle,
    locationBlock,
    ...characterBlocks,
    actionAndCamera,
    ratioSuffix,
    durationSuffix,
  ]
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean)
    .map((p) => (/[.!?]$/.test(p) ? p : `${p}.`))
    .join(' ');

  const rawStatus = rawSeg.status;
  const status: 'pending' | 'generating' | 'done' | 'needs_redo' =
    rawStatus === 'generating' || rawStatus === 'done' || rawStatus === 'needs_redo'
      ? rawStatus
      : 'pending';

  return {
    segmentNumber: Number(rawSeg.segmentNumber) || 1,
    timeRange: String(rawSeg.timeRange || '00:00-00:10'),
    sceneDurationSeconds,
    shotCount: Math.min(2, Math.max(1, Number(rawSeg.shotCount) || 1)),
    isVoiceOver: Boolean(rawSeg.isVoiceOver),
    voiceOverTextTh: String(rawSeg.voiceOverTextTh || ''),
    styleBlock: lookStyle,
    locationCode: matchedLoc?.code || locCode,
    locationBlock,
    characterCodes: resolvedCharCodes,
    characterBlocks,
    actionAndCamera,
    fullPrompt,
    audioAndDialogue: String(rawSeg.audioAndDialogue || ''),
    startFrameInstruction: String(rawSeg.startFrameInstruction || ''),
    endFrameDescription: String(rawSeg.endFrameDescription || ''),
    negativePrompt: DEFAULT_VIDEO_NEGATIVE_PROMPT,
    continuityNotesTh: String(rawSeg.continuityNotesTh || ''),
    faceDriftWarningTh: String(rawSeg.faceDriftWarningTh || ''),
    recommendedRefUploadTh: String(rawSeg.recommendedRefUploadTh || ''),
    status,
    notesTh: typeof rawSeg.notesTh === 'string' ? rawSeg.notesTh : '',
    attemptCount: typeof rawSeg.attemptCount === 'number' ? rawSeg.attemptCount : 0,
  };
}

// ============================================================================
// Shared Prompt Builders (ใช้โค้ดชุดเดียวกัน 100% ระหว่าง API Mode & Gemini App)
// ============================================================================

export function buildGenerationPartPrompt(params: {
  part: string;
  topic: string;
  durationMinutes: number;
  platformId: string;
  effectiveAspectRatio: '16:9' | '9:16';
  context?: PartPromptContext;
}): string {
  const platform = PLATFORM_RULES[params.platformId] ?? PLATFORM_RULES.youtube_long;
  const durationText = formatDurationThai(params.durationMinutes);
  const targetWords = Math.round(params.durationMinutes * 160);
  const minWords = Math.round(params.durationMinutes * 150);
  const maxWords = Math.round(params.durationMinutes * 170);

  const ctxLines: string[] = [];
  if (params.context?.recommendedHook) {
    ctxLines.push(`- Hook เปิดคลิปที่เลือกใช้: "${params.context.recommendedHook}"`);
  }
  if (params.context?.structureSummary) {
    ctxLines.push(`- โครงเรื่องของคลิป:\n${params.context.structureSummary.slice(0, 2200)}`);
  }
  if (params.context?.scriptDigest) {
    ctxLines.push(`- สคริปต์ประกอบ:\n${params.context.scriptDigest.slice(0, 3500)}`);
  }
  if (params.context?.contextSummary) {
    ctxLines.push(`- บริบทเพิ่มเติม:\n${params.context.contextSummary.slice(0, 1500)}`);
  }
  const ctxBlock =
    ctxLines.length > 0
      ? `\n\nข้อมูลบริบทจากส่วนก่อนหน้า (ต้องสอดคล้องกัน):\n${ctxLines.join('\n')}`
      : '';

  const partPrompts: Record<string, string> = {
    hooks: `สร้าง "Hook 5 แบบ" สำหรับแพลตฟอร์ม ${platform.label} (ช่วงเปิดคลิป ${platform.hookWindow}, สัดส่วนภาพ ${params.effectiveAspectRatio})
- หัวข้อคลิป: "${params.topic}"
- ความยาวคลิปเป้าหมาย: ${durationText}
คำสั่ง: คิด Hook 5 แบบที่ใช้เทคนิคหลากหลาย (Curiosity Gap, Clear Value Promise, High Stakes, Contrarian, Pattern Interrupt) ระบุบทพูดตามน้ำเสียงช่อง ภาพ/มุมกล้อง เหตุผลเชิงจิตวิทยา และเลือกเพียง 1 แบบที่ isRecommended=true พร้อมเหตุผล`,

    structure: `ออกแบบ "โครงเรื่อง (Structure)" แบบละเอียดสำหรับแพลตฟอร์ม ${platform.label} (${params.effectiveAspectRatio})
- หัวข้อคลิป: "${params.topic}"
- ความยาวคลิปเป้าหมาย: ${durationText}
คำสั่ง: แบ่งช่วงเวลาจริงต่อเนื่องตั้งแต่ 00:00 จนครบ ${durationText} (Hook → เปิดเรื่อง → ไต่ระดับ → จุดพีค → Payoff → CTA) พร้อมระบุเป้าหมาย Retention และตำแหน่ง Open Loop กับ Re-hook / Pattern Interrupt ที่เหมาะกับ ${platform.label}${ctxBlock}`,

    script: `เขียน "สคริปต์เต็มพร้อม Timestamp" แบบประโยคต่อประโยคสำหรับ ${platform.label}
- หัวข้อคลิป: "${params.topic}"
- ความยาวคลิปเป้าหมาย: ${durationText} (${params.durationMinutes} นาที)
- เป้าหมายจำนวนคำพูดภาษาไทยที่ต้องเขียนจริง: ${targetWords} คำ (ยอมรับได้เฉพาะช่วง ${minWords}-${maxWords} คำ)
- กฎนับคำ: ให้ตัดคำภาษาไทยแบบคำต่อคำ (เช่น "ผู้/โดยสาร" = 2 คำ, "โรง/พยาบาล" = 2 คำ) ห้ามนับเฉพาะคำที่คั่นด้วยช่องว่าง และห้ามรายงานจำนวนคำต่ำกว่าความจริง
- กฎบังคับ: spokenText ทุกบรรทัดรวมกันต้องมีคำจริงอยู่ในช่วง ${minWords}-${maxWords} คำ มิเช่นนั้นถือว่าใช้ไม่ได้และจะถูกส่งกลับมาแก้
- wordCount ของแต่ละบรรทัด = จำนวนคำจริงของ spokenText บรรทัดนั้น (ตัดคำภาษาไทย) ส่วน totalEstimatedWords = ผลรวม wordCount ทุกบรรทัด
- กระจายจำนวนคำตามความยาว Timestamp: ช่วงเวลายาวต้องมีคำมากกว่าช่วงเวลาสั้น เพื่อให้พูดได้จริงตลอด ${durationText}
คำสั่ง: เขียนบทพูดภาษาคนจริงๆ สั้น กระชับ ตรงตามน้ำเสียง/คำติดปากของช่อง และมี Timestamp เรียงต่อเนื่องตั้งแต่ 00:00 จนจบที่ ${durationText} พร้อมระบุ targetDurationText เช่น "${durationText} (~${targetWords} คำ)" และ totalEstimatedWords${ctxBlock}`,

    storyboard: `กำหนด masterVisualStyle (ภาษาอังกฤษ 1 ประโยคที่คุมโทนภาพทั้งเรื่อง) และสร้าง "ตารางสตอรี่บอร์ดต่อฉาก" สำหรับ ${platform.label}
- หัวข้อคลิป: "${params.topic}"
- สัดส่วนเฟรมภาพ: ${params.effectiveAspectRatio}
- ความยาวคลิป: ${durationText}
คำสั่ง: แบ่งฉากครอบคลุมตั้งแต่ 00:00 จนจบ ${durationText} ระบุมุมกล้องขนาดภาพสัดส่วน ${params.effectiveAspectRatio}, บทพูดในฉาก, ข้อความบนจอ Text Overlay (ระบุตำแหน่ง Safe Zone สำหรับแนวตั้ง 9:16), เสียง SFX/BGM และหมายเหตุตัดต่อ${ctxBlock}`,

    packaging: `คิดแพ็กเกจดึงดูดคลิก (Packaging & Checklist) สำหรับ ${platform.label}
- หัวข้อคลิป: "${params.topic}"
- ความยาวคลิป: ${durationText}
คำสั่ง:
1. คิดไอเดียชื่อคลิป 10 แบบ จัดกลุ่มตามเทคนิคจิตวิทยา (เช่น ความอยากรู้, ตัวเลข, ความกลัว/ความเสี่ยง, ท้าทายความเชื่อ, ผลลัพธ์สุดขั้ว) พร้อมคะแนนความน่าคลิกเต็ม 10
2. คิดไอเดียภาพหน้าปก (Thumbnail) 5 แบบ ระบุภาพหลัก ข้อความบนปกไม่เกิน 4 คำ โทนสี และอารมณ์กระตุ้นคลิก
3. สร้างเช็กลิสต์ก่อนโพสต์ 5-6 ข้อ เน้นจุดที่ช่วยรักษา Retention และเพิ่ม CTR บน ${platform.label}${ctxBlock}`,
  };

  return partPrompts[params.part] || '';
}

export function buildStructureAndScriptPrompt(params: {
  topic: string;
  durationMinutes: number;
  platformId: string;
  effectiveAspectRatio: '16:9' | '9:16';
  context?: PartPromptContext;
}): string {
  const structurePrompt = buildGenerationPartPrompt({ ...params, part: 'structure' });
  const scriptPrompt = buildGenerationPartPrompt({ ...params, part: 'script' });
  return `ทำ 2 ส่วนต่อเนื่องกันให้สอดคล้อง 100%:

=== ส่วน ก: โครงเรื่อง (structure) ===
${structurePrompt}

=== ส่วน ข: สคริปต์เต็มพร้อม Timestamp (script) ===
${scriptPrompt}`;
}

export function buildFullSinglePrompt(params: {
  topic: string;
  durationMinutes: number;
  platformId: string;
  effectiveAspectRatio: '16:9' | '9:16';
}): string {
  const platform = PLATFORM_RULES[params.platformId] ?? PLATFORM_RULES.youtube_long;
  const durationText = formatDurationThai(params.durationMinutes);
  const hooksPrompt = buildGenerationPartPrompt({ ...params, part: 'hooks' });
  const structurePrompt = buildGenerationPartPrompt({ ...params, part: 'structure' });
  const scriptPrompt = buildGenerationPartPrompt({ ...params, part: 'script' });
  const storyboardPrompt = buildGenerationPartPrompt({ ...params, part: 'storyboard' });
  const packagingPrompt = buildGenerationPartPrompt({ ...params, part: 'packaging' });

  return `คิดคอนเทนต์ครบทุกส่วนในครั้งเดียวสำหรับหัวข้อ "${params.topic}"
- แพลตฟอร์มเป้าหมาย: ${platform.label} (สัดส่วนภาพ ${params.effectiveAspectRatio}, ช่วงเปิดคลิป ${platform.hookWindow})
- ความยาวคลิปเป้าหมาย: ${durationText} (${params.durationMinutes} นาที)

ต้องสร้างให้ครบทุกส่วนต่อไปนี้และให้เชื่อมโยงกันตั้งแต่ต้นจนจบ (ยึด Hook ที่เลือก isRecommended=true ไปต่อยอดในโครงเรื่อง สคริปต์ และสตอรี่บอร์ด):

1. ${hooksPrompt}

2. ${structurePrompt}

3. ${scriptPrompt}

4. ${storyboardPrompt}

5. ${packagingPrompt}`;
}

export function buildRegenerateSectionPrompt(params: {
  section: string;
  topic: string;
  durationMinutes: number;
  platformId: string;
  effectiveAspectRatio?: '16:9' | '9:16';
  contextSummary?: string;
}): string {
  const platform = PLATFORM_RULES[params.platformId] ?? PLATFORM_RULES.youtube_long;
  const effectiveRatio = params.effectiveAspectRatio ?? platform.aspectRatio;
  const durationText = formatDurationThai(params.durationMinutes);
  const targetWords = Math.round(params.durationMinutes * 160);
  const minWords = Math.round(params.durationMinutes * 150);
  const maxWords = Math.round(params.durationMinutes * 170);
  const contextSnippet = params.contextSummary
    ? `\nบริบทของงานเดิมที่ควรให้สอดคล้องกัน:\n${String(params.contextSummary).slice(0, 1800)}`
    : '';

  const sectionPrompts: Record<string, string> = {
    hooks: `คิด "Hook 5 แบบ" ชุดใหม่สำหรับ ${platform.label} (${platform.hookWindow}) ที่สดกว่าเดิม แรงกว่าเดิม และหลากหลายมุมมองมากขึ้น สำหรับหัวข้อ "${params.topic}" ความยาว ${durationText} โดยต้องเลือก 1 แบบที่ดีที่สุด (isRecommended=true)`,
    structure: `ออกแบบ "โครงเรื่อง" ชุดใหม่สำหรับ ${platform.label} ที่วางจังหวะไต่ระดับและ Pattern Interrupt ให้เข้มข้นยิ่งขึ้น สำหรับหัวข้อ "${params.topic}" ความยาว ${durationText} (ครบตั้งแต่ 00:00 ถึง ${durationText})`,
    script: `เขียน "สคริปต์เต็มพร้อม Timestamp" เวอร์ชันใหม่ที่กระชับ พูดลื่นไหลเป็นธรรมชาติและตรงสไตล์ช่อง สำหรับหัวข้อ "${params.topic}" บน ${platform.label} ความยาว ${durationText} (ต้องตัดคำภาษาไทยได้จริง ${minWords}-${maxWords} คำ เฉลี่ย ${targetWords} คำ ห้ามนับแค่คำที่คั่นด้วยช่องว่าง wordCount แต่ละบรรทัดต้องตรงกับคำจริงของ spokenText และ totalEstimatedWords ต้องเป็นผลรวมทุกบรรทัด)`,
    storyboard: `สร้าง "ตารางสตอรี่บอร์ด" ชุดใหม่พร้อม masterVisualStyle ภาษาอังกฤษ ที่มีมุมกล้องสัดส่วน ${effectiveRatio} จังหวะตัดต่อ Text Overlay (อยู่ใน Safe Zone สำหรับแนวตั้ง) และเสียงประกอบที่ดึงดูดสายตามากขึ้น ตั้งแต่ต้นจนครบ ${durationText} สำหรับหัวข้อ "${params.topic}"`,
    packaging: `คิด "ไอเดียชื่อคลิป 10 แบบ" (จัดกลุ่มตามเทคนิคและให้คะแนนความน่าคลิก), "ไอเดียภาพหน้าปก 5 แบบ" (ภาพหลัก ข้อความไม่เกิน 4 คำ สี อารมณ์) และ "เช็กลิสต์ก่อนโพสต์" ชุดใหม่ สำหรับหัวข้อ "${params.topic}" บน ${platform.label} ความยาว ${durationText}`,
  };

  return `${sectionPrompts[params.section] || ''}${contextSnippet}`;
}

export function buildHookCheckPrompt(params: {
  hookText: string;
  platformId: string;
}): string {
  const platform = PLATFORM_RULES[params.platformId] ?? PLATFORM_RULES.youtube_long;
  return `วิเคราะห์และให้คะแนน Hook ที่ผู้ใช้คิดเองต่อไปนี้สำหรับแพลตฟอร์ม ${platform.label} (เกณฑ์เปิดคลิป ${platform.hookWindow}):

"${params.hookText}"

คำสั่งการประเมิน:
1. ให้คะแนนเต็ม 10 แยก 5 ด้าน โดยใช้ key ที่กำหนดไว้ตรงตัว:
   - key: "curiosity", label: "ความอยากรู้ (Curiosity Gap)"
   - key: "promiseClarity", label: "ความชัดเจนของคำสัญญา"
   - key: "speedToPoint", label: "ความเร็วเข้าประเด็น"
   - key: "patternInterrupt", label: "ความขัดความคาดหมาย"
   - key: "channelFit", label: "ความเข้ากับสไตล์ช่อง"
   พร้อมเหตุผลสั้นๆ ที่ตรงไปตรงมาและนำไปปรับใช้ได้จริง
2. คำนวณ overallScore เต็ม 10 (ทศนิยม 1 ตำแหน่ง) และสรุป verdict สั้นๆ
3. คิดเวอร์ชันแก้ที่ดีขึ้น 3 แบบ โดยแต่ละแบบต้องใช้เทคนิคต่างกัน ระบุชัดว่าแก้อะไร (whatChanged) และทำไมถึงดีกว่าเดิม (whyBetter)`;
}

export function buildImagePromptsPrompt(params: {
  topic: string;
  platformId: string;
  aspectRatio?: '16:9' | '9:16';
  sharedVisualPrompts?: boolean;
  masterVisualStyle?: string;
  channelProfile?: ChannelProfileInput | null;
  scenes: Array<{
    sceneNumber?: number;
    timeRange?: string;
    visualAndCamera?: string;
    dialogue?: string;
  }>;
}): { systemInstruction: string; prompt: string } {
  const platform = PLATFORM_RULES[params.platformId] ?? PLATFORM_RULES.youtube_long;
  const requestedAspect = params.aspectRatio ?? platform.aspectRatio;
  const sharedVisualPrompts = Boolean(params.sharedVisualPrompts);
  const masterVisualStyle = (params.masterVisualStyle || '').trim();

  const aspectDescription = sharedVisualPrompts
    ? 'widescreen 16:9 aspect ratio (--ar 16:9) with strictly CENTERED subject composition and generous side breathing room so the exact same image can be cleanly center-cropped into 9:16 vertical short-form video without cutting off the main subject'
    : requestedAspect === '9:16'
      ? 'vertical 9:16 aspect ratio (--ar 9:16), composed cleanly for vertical short-form video with subject centered in the safe zone'
      : 'cinematic widescreen 16:9 aspect ratio (--ar 16:9)';

  const scenesListText = params.scenes
    .slice(0, 40)
    .map(
      (s) =>
        `Scene ${s.sceneNumber} (${s.timeRange || ''}): Visual/Camera="${s.visualAndCamera || ''}", Dialogue="${s.dialogue || ''}"`
    )
    .join('\n');

  const prompt = `You are a cinematic visual director creating AI image generation prompts (Midjourney / Imagen / Flux) in detailed English.

Video Topic: "${params.topic}"
Target Platform: ${platform.label} (${aspectDescription})
Channel Context: ${params.channelProfile?.channelName || 'General Creator'} - ${params.channelProfile?.contentNiche || ''} - ${params.channelProfile?.presentationStyle || ''}
${
  masterVisualStyle
    ? `REQUIRED Master Visual Style (keep this EXACT visual style consistent in every scene prompt): "${masterVisualStyle}"`
    : `First define a cohesive, vivid English "masterVisualStyle" suited to the topic and channel, then apply that exact style consistently across every scene.`
}

Generate a detailed English imagePrompt for EVERY scene listed below. Each imagePrompt must explicitly describe:
- Subject & action
- Environment & atmosphere
- Lighting & color palette
- Camera angle & lens framing
- The consistent Master Visual Style
- Aspect ratio & framing requirement: ${aspectDescription}

Scenes to generate prompts for:
${scenesListText}`;

  return {
    systemInstruction:
      'You output strictly structured JSON with detailed, production-ready English image generation prompts.',
    prompt,
  };
}

export function buildTopicIdeasPrompt(params: {
  platformId: string;
  existingTopics: string[];
}): string {
  const platform = PLATFORM_RULES[params.platformId] ?? PLATFORM_RULES.youtube_long;
  const avoidList =
    params.existingTopics.length > 0
      ? `\nหลีกเลี่ยงหัวข้อที่ซ้ำกับรายการเดิมเหล่านี้:\n- ${params.existingTopics.slice(0, 20).join('\n- ')}`
      : '';

  return `เสนอไอเดียหัวข้อคลิปใหม่ 10 เรื่อง ที่เหมาะกับแพลตฟอร์ม ${platform.label} และสไตล์ช่องที่กำหนดมากที่สุด

เกณฑ์การคิดหัวข้อ:
- ต้องมีศักยภาพในการดึงยอดวิวและ Retention สูง (Curiosity Gap ชัด, High Stakes, หรือแปลกใหม่คาดไม่ถึง)
- ระบุเหตุผลเชิงกลยุทธ์ว่าทำไมหัวข้อนี้น่าจะเวิร์ก (reasonItWorks)
- ระบุมุมเปิดคลิป 1-2 ประโยคแรก (hookAngle) ที่สอดคล้องกับ ${platform.hookWindow}${avoidList}`;
}

export function buildShortsPackPrompt(params: {
  topic: string;
  durationMinutes: number;
  selectedPlatforms: string[];
  facebookAspectRatio: '16:9' | '9:16';
  shortCount: number;
  shortDurationSeconds: number;
  mainClip: {
    mainTitle?: string;
    mainOpeningHook?: string;
    script: Array<{ timestamp?: string; spokenText?: string }>;
  };
}): string {
  const shortCount = Math.min(5, Math.max(1, Number(params.shortCount) || 3));
  const shortDurationSeconds = [30, 45, 60].includes(Number(params.shortDurationSeconds))
    ? Number(params.shortDurationSeconds)
    : 45;
  const targetShortWords = Math.round((shortDurationSeconds / 60) * 160);
  const minShortWords = Math.round((shortDurationSeconds / 60) * 145);
  const maxShortWords = Math.round((shortDurationSeconds / 60) * 175);

  const mainScriptDigest = params.mainClip.script
    .slice(0, 60)
    .map((line) => `[${line.timestamp || ''}] ${line.spokenText || ''}`)
    .join('\n');

  const shortTargetPlatforms = params.selectedPlatforms
    .filter((p) => p !== 'youtube_long')
    .map((p) => {
      const rule = PLATFORM_RULES[p] ?? PLATFORM_RULES.tiktok;
      const ar = p === 'facebook' ? params.facebookAspectRatio : rule.aspectRatio;
      return `${rule.label} (id: ${p}, สัดส่วน ${ar})`;
    });

  return `คุณได้รับมอบหมายให้ต่อยอด "คลิปหลักแนวนอน" ไปลงหลายแพลตฟอร์มจากหัวข้อเดียว: "${params.topic}"

ข้อมูลคลิปหลัก:
- ชื่อเรื่องหลัก: ${params.mainClip.mainTitle || params.topic}
- Hook เปิดคลิปหลัก (ห้ามนำประโยคเปิดนี้ไปใช้ซ้ำในคลิปสั้น): "${params.mainClip.mainOpeningHook || ''}"
- ความยาวคลิปหลัก: ${formatDurationThai(params.durationMinutes)}
- สคริปต์คลิปหลักพร้อม Timestamp:
${mainScriptDigest}

ภารกิจที่ 1: คัดเลือกช่วงที่เด็ดที่สุด ${shortCount} ช่วงจากคลิปหลัก แล้ว "เขียนใหม่" เป็นคลิปสั้นแนวตั้ง ${shortCount} คลิป (ความยาวคลิปละ ${shortDurationSeconds} วินาที, ~${targetShortWords} คำ, ช่วง ${minShortWords}-${maxShortWords} คำ):
กฎบังคับของคลิปสั้นแต่ละคลิป:
1. ระบุ sourceTimestampRange ว่าตัดมาจากช่วงไหนของคลิปหลัก (เช่น "01:10 - 01:55")
2. มี Hook ใหม่ของตัวเองภายใน 1-2 วินาทีแรก (สร้าง 3-5 แบบ เลือก 1 แบบที่ isRecommended=true) ห้ามใช้ประโยคเปิดเดิมของคลิปหลักเด็ดขาด
3. ต้องจบในตัว มีจุดพีคและ Payoff ชัดเจนภายใน ${shortDurationSeconds} วินาที
4. จังหวะเล่าเร็วขึ้น สตอรี่บอร์ดต้องเปลี่ยนภาพหรือจังหวะตัดทุกๆ 3-5 วินาที ระบุเฟรมภาพแนวตั้ง 9:16 และข้อความบนจอ (Text Overlay) ตัวใหญ่อ่านง่ายในเขตปลอดภัย Safe Zone (เว้นขอบบน 15% และขอบล่าง 25% เพื่อหลบ UI ของ TikTok/Shorts/Reels)
5. ปิดท้ายสคริปต์ด้วย CTA ที่ชวนคนดูไปดูคลิปเต็มต่อบน YouTube
6. ใน platformAdaptations ให้ปรับคำพูด CTA แคปชัน และแฮชแท็กให้เหมาะสมแยกตามแพลตฟอร์มเหล่านี้: ${
    shortTargetPlatforms.length > 0
      ? shortTargetPlatforms.join(', ')
      : 'YouTube Shorts (youtube_shorts), TikTok (tiktok), Reels (reels)'
  }

ภารกิจที่ 2: สร้าง "ตารางแผนโพสต์ (postingPlan)" สรุปครบทุกแพลตฟอร์มที่ผู้ใช้เลือก (${params.selectedPlatforms
    .map((id) => `${(PLATFORM_RULES[id] || PLATFORM_RULES.youtube_long).label} (${id})`)
    .join(', ')}) โดยวางกลยุทธ์ลำดับวันและเวลาที่ควรโพสต์ (เช่น โพสต์คลิปหลักก่อน แล้วทยอยปล่อยคลิปสั้นทีละวัน หรือปล่อยคลิปสั้นเรียกน้ำย่อยก่อน)`;
}

export function buildRegenerateShortSectionPrompt(params: {
  topic: string;
  section: string;
  shortClip: {
    clipNumber?: number;
    title?: string;
    sourceTimestampRange?: string;
    targetDurationSeconds?: number;
  };
  selectedPlatforms: string[];
  facebookAspectRatio: '16:9' | '9:16';
}): string {
  const sec = params.shortClip.targetDurationSeconds || 45;
  const targetWords = Math.round((sec / 60) * 160);
  const shortTargetPlatforms = params.selectedPlatforms
    .filter((p) => p !== 'youtube_long')
    .map((p) => {
      const rule = PLATFORM_RULES[p] ?? PLATFORM_RULES.tiktok;
      const ar = p === 'facebook' ? params.facebookAspectRatio : rule.aspectRatio;
      return `${rule.label} (id: ${p}, สัดส่วน ${ar})`;
    })
    .join(', ');

  const prompts: Record<string, string> = {
    hooks: `คิด "Hook ใหม่ 5 แบบ" สำหรับคลิปสั้นที่ ${params.shortClip.clipNumber} ("${params.shortClip.title}") ที่ตัดมาจากช่วง ${params.shortClip.sourceTimestampRange} ของหัวข้อ "${params.topic}" โดยต้องหยุดนิ้วใน 1-2 วินาทีแรก (เลือก 1 แบบที่ดีที่สุด isRecommended=true)`,
    script: `เขียน "สคริปต์คลิปสั้นพร้อม Timestamp" เวอร์ชันใหม่สำหรับคลิปสั้นที่ ${params.shortClip.clipNumber} ("${params.shortClip.title}") ความยาว ${sec} วินาที (~${targetWords} คำ) ที่เล่าเร็ว จบในตัว มี Payoff และปิดด้วย CTA ชวนดูคลิปเต็มบน YouTube`,
    storyboard: `สร้าง "ตารางสตอรี่บอร์ดแนวตั้ง 9:16" เวอร์ชันใหม่สำหรับคลิปสั้นที่ ${params.shortClip.clipNumber} ("${params.shortClip.title}") ความยาว ${sec} วินาที เปลี่ยนภาพทุก 3-5 วินาที ข้อความบนจอตัวใหญ่ใน Safe Zone กลางจอ (หลบ UI ด้านบนและล่าง)`,
    adaptations: `คิด "CTA แคปชัน และแฮชแท็ก" ชุดใหม่ที่ดึงดูดการมีส่วนร่วมสำหรับคลิปสั้นที่ ${params.shortClip.clipNumber} ("${params.shortClip.title}") แยกตามแพลตฟอร์ม: ${shortTargetPlatforms}`,
  };

  return prompts[params.section] || '';
}

export function buildVideoBibleSystemInstruction(): string {
  return `คุณคือผู้กำกับภาพยนตร์และหัวหน้าฝ่ายแคสติ้ง/ออกแบบงานสร้างแนวคนจริง (Photorealistic Live-Action) สำหรับงาน AI Video Generation ที่ต้องการความต่อเนื่องของใบหน้า เสื้อผ้า ฉาก และแสงตลอดทั้งเรื่อง
กฎสำคัญ:
1. สร้างตัวละครหลักไม่เกิน 3 ตัว (รหัส CHAR_A, CHAR_B, CHAR_C) หากเป็นเรื่องผีหรือสิ่งเหนือธรรมชาติ ห้ามสร้างตัวละครผีแบบเห็นหน้าชัด ให้ใช้ตัวละครคนจริงที่เจอเหตุการณ์แทน และเล่าผีผ่านแสง เงา เสียง และปฏิกิริยาตัวละคร
2. fixedDescription ของแต่ละตัวละครต้องเป็นภาษาอังกฤษ 1 ย่อหน้า "ตายตัว" ห้ามใช้คำกว้างๆ ต้องระบุให้ครบ: เพศ, อายุโดยประมาณ, เชื้อชาติ/โทนผิว (เช่น Thai man/woman), รูปหน้า, ทรงผม+สีผม, สีตา, ลักษณะเด่น (ไฝ แผลเป็น แว่น หนวด หรือระบุว่าไม่มี), รูปร่าง, และเสื้อผ้า+รองเท้าที่ใส่ตลอดทั้งเรื่อง (ห้ามเปลี่ยนชุดเว้นแต่เนื้อเรื่องบังคับ)
3. referencePortraitPrompts ของแต่ละตัวละครต้องมี 3 มุม (front, threeQuarter, sideProfile) บนฉากหลังเรียบสีเทาอ่อน/กลาง แสงนุ่มสม่ำเสมอ สไตล์ photorealistic (อิงตามรายละเอียดตัวละครแบบคำต่อคำ)
4. สร้างสมุดฉาก (locations: LOC_1, LOC_2, ...) ด้วยบล็อกภาษาอังกฤษตายตัว ระบุสถานที่ ของประกอบ เวลา และสภาพอากาศให้ชัดเจน`;
}

export function buildVideoBiblePrompt(params: {
  topic: string;
  channelProfile?: ChannelProfileInput | null;
  storyboard: Array<{
    sceneNumber?: number;
    timeRange?: string;
    visualAndCamera?: string;
    dialogue?: string;
  }>;
  shortClipsSummary?: Array<{ clipNumber?: number; title?: string; scenes?: string }>;
  lookStyle?: string;
}): string {
  const existingLookStyle = (params.lookStyle || '').trim() || DEFAULT_LIVE_ACTION_LOOK_STYLE;
  const storyboardDigest = params.storyboard
    .slice(0, 40)
    .map(
      (s) =>
        `ฉาก ${s.sceneNumber} (${s.timeRange}): ภาพ=${s.visualAndCamera || ''} | บท=${s.dialogue || ''}`
    )
    .join('\n');

  const shortsDigest =
    params.shortClipsSummary && params.shortClipsSummary.length > 0
      ? `\nข้อมูลคลิปสั้นร่วมเรื่อง:\n${params.shortClipsSummary
          .slice(0, 5)
          .map(
            (sc) => `คลิปสั้น ${sc.clipNumber} (${sc.title}): ${sc.scenes || ''}`
          )
          .join('\n')}`
      : '';

  return `สร้างสมุดตัวละคร (Character Bible) และสมุดฉากและสไตล์ภาพ (Location & Look Bible) สำหรับเรื่อง: "${params.topic}"
${
  params.channelProfile?.channelName
    ? `ช่อง: ${params.channelProfile.channelName} (${params.channelProfile.contentNiche || ''}) | รูปแบบการนำเสนอ: ${params.channelProfile.presentationStyle || ''}`
    : ''
}

สตอรี่บอร์ดต้นฉบับ:
${storyboardDigest}
${shortsDigest}

ข้อกำหนด lookStyle:
- ใช้สไตล์ภาพแนวคนจริงสมจริง (Photorealistic Live-Action) ที่เข้ากับโทนเรื่องนี้ โดยยึดแนวทางจาก "${existingLookStyle}"`;
}

export function buildVideoPromptsSystemInstruction(params: {
  durationSeconds: number;
  channelProfile?: ChannelProfileInput | null;
}): string {
  const durationSeconds = Math.max(10, Number(params.durationSeconds) || 60);
  const expectedSegments = Math.max(1, Math.min(36, Math.ceil(durationSeconds / 10)));
  const presentationStyle = params.channelProfile?.presentationStyle || '';
  const isLikelyVoiceOver =
    /เสียงบรรยาย|voice\s*over|เล่าเรื่อง|บรรยาย/i.test(presentationStyle) &&
    !/พูดออกกล้อง|หน้ากล้อง/i.test(presentationStyle);

  return `คุณคือผู้เชี่ยวชาญการเขียนพรอมต์สำหรับ AI Video Generator ที่สร้างวิดีโอได้ครั้งละ 10 วินาที ในสไตล์คนจริงสมจริง (Photorealistic Live-Action)

กฎเหล็กที่ต้องปฏิบัติตามทุกข้อ:
1. แบ่งช่วงละ 10 วินาทีพอดี (เช่น 00:00-00:10, 00:10-00:20, ... ช่วงสุดท้ายสั้นกว่าได้ถ้าเวลาคลิปไม่ลงตัว) ให้ครอบคลุมความยาว ~${durationSeconds} วินาที (ประมาณ ${expectedSegments} ช่วง)
2. ห้ามยัดเหตุการณ์เกิน: 1 ช่วง (10 วินาที) = 1 ช็อตต่อเนื่อง หรือสูงสุด 2 ช็อต และมีแอ็กชันหลักเพียง 1-2 อย่างเท่านั้น
3. กฎบทพูดและเสียง:
   - รูปแบบการนำเสนอของช่อง: "${presentationStyle || 'เสียงบรรยาย + ภาพประกอบ'}" (${isLikelyVoiceOver ? 'เน้น voice_over' : 'ตรวจตามบท'})
   - ถ้าเป็น Voice-Over (isVoiceOver=true): ให้กำหนดใน actionAndCamera และ audioAndDialogue ชัดเจนว่า "ตัวละครไม่ขยับปากพูด (no lip movement / closed mouth listening or reacting)" และแยกบทบรรยายภาษาไทยที่จะเอาไปอัดเสียงต่างหากไว้ใน voiceOverTextTh
   - ถ้าเป็นตัวละครพูดออกกล้อง (isVoiceOver=false): คำนวณให้พูดจบภายใน 10 วินาที (ภาษาไทยไม่เกิน 25-30 คำต่อช่วง 10 วินาที) ถ้ายาวเกินให้แบ่งไปช่วงถัดไป
4. ใน actionAndCamera ให้เขียนภาษาอังกฤษไล่ตามจังหวะวินาที เช่น "0-3s: ..., 3-7s: ..., 7-10s: ..." ตามด้วยมุมกล้องและการเคลื่อนกล้อง และแสงและอารมณ์
   - **ห้าม** เขียนย้ำคำบรรยายตัวละคร/ฉาก/สไตล์ซ้ำใน actionAndCamera และ **ห้าม** ใช้คำว่า "same person" หรือ "as before" (ระบบจะนำบล็อกคำต่อคำจาก characterCodes และ locationCode มาต่อให้เองอัตโนมัติ)
5. กฎป้องกันหน้าเพี้ยน (Face Consistency Rules):
   - ใช้ช็อตกลาง (medium shot) ถึงช็อตใกล้พอดี (medium close-up) ไม่หมุนหน้าเร็ว ไม่เปลี่ยนมุมกล้องรุนแรง
   - characterCodes ต่อ 1 ช่วง ต้องมีไม่เกิน 2 คนเสมอ (0, 1, หรือ 2 คน)
   - ช็อตแรกของทุกฉากใหม่ต้องเห็นหน้าตัวละครชัดเจนพอสมควรเพื่อให้ AI ล็อกหน้าได้
   - ถ้าเรื่องมีผีหรือสิ่งเหนือธรรมชาติ ห้ามให้เห็นหน้าผีชัดๆ เด็ดขาด ให้เล่าด้วยแสง เงา เสียง และปฏิกิริยาความกลัวของตัวละครคนจริงแทน
   - ถ้าช่วงไหนมีโอกาสหน้าเพี้ยน ให้บอกข้อควรระวังและทางแก้ไว้ใน faceDriftWarningTh (เช่น ถ่ายจากด้านหลัง ใช้เงา หรือช็อตมือแทนใบหน้า)
6. เฟรมเริ่ม/เฟรมจบ:
   - ช่วงที่ 1: startFrameInstruction ให้แนะนำให้ใช้รูปต้นแบบตัวละคร (ด้านหน้า หรือ 3/4)
   - ช่วงที่ 2 เป็นต้นไป: startFrameInstruction ต้องขึ้นต้นว่า "ใช้เฟรมสุดท้ายของช่วงก่อนหน้าเป็นเฟรมเริ่ม" แล้วอธิบายสั้นๆ ว่าเฟรมนั้นควรหน้าตาอย่างไร
   - endFrameDescription: บรรยายภาพสุดท้ายของช่วงนี้เพื่อให้ช่วงถัดไปต่อได้เนียน
7. ความปลอดภัยเนื้อหา (Gemini Safety):
   - เลี่ยงฉากรุนแรง นองเลือด หรือโหดเกินไป เพราะ Gemini อาจปฏิเสธพรอมต์ ให้เล่าบรรยากาศลึกลับ/ตึงเครียดผ่านแสง เงา เสียง และสีหน้าของตัวละครแทน`;
}

export function buildVideoPromptsPrompt(params: {
  topic: string;
  aspectRatio: '16:9' | '9:16';
  sharedVisualPrompts: boolean;
  durationSeconds: number;
  storyboard: Array<{
    sceneNumber?: number;
    timeRange?: string;
    visualAndCamera?: string;
    dialogue?: string;
    soundAndMusic?: string;
  }>;
  script: Array<{ timestamp?: string; spokenText?: string }>;
  videoBible: VideoBibleInput;
}): string {
  const durationSeconds = Math.max(10, Number(params.durationSeconds) || 60);
  const expectedSegments = Math.max(1, Math.min(36, Math.ceil(durationSeconds / 10)));
  const charactersRef = (params.videoBible.characters || [])
    .map((c) => `- ${c.code} (${c.nameTh}): ${c.fixedDescription}`)
    .join('\n');
  const locationsRef = (params.videoBible.locations || [])
    .map((l) => `- ${l.code} (${l.nameTh}): ${l.fixedDescription}`)
    .join('\n');

  const storyboardDigest = params.storyboard
    .slice(0, 40)
    .map(
      (s) =>
        `ฉาก ${s.sceneNumber} (${s.timeRange}): ภาพ=${s.visualAndCamera || ''} | บท=${s.dialogue || ''} | เสียง=${s.soundAndMusic || ''}`
    )
    .join('\n');

  const scriptDigest = params.script
    .slice(0, 50)
    .map((l) => `[${l.timestamp}] ${l.spokenText}`)
    .join('\n');

  return `แปลงสตอรี่บอร์ดของเรื่อง "${params.topic}" เป็นชุดพรอมต์วิดีโอ AI แนวคนจริง ช่วงละ 10 วินาที

ข้อมูลจำเพาะ:
- สัดส่วนภาพเป้าหมาย: ${params.aspectRatio}${
    params.sharedVisualPrompts && params.aspectRatio === '9:16'
      ? ' (โหมดภาพใช้ร่วมกัน: จัดองค์ประกอบตัวละครและเหตุการณ์ให้อยู่ตรงกลางภาพเพื่อครอปจาก 16:9 เป็น 9:16 ได้พอดี)'
      : ''
  }
- ความยาวคลิปโดยรวม: ~${durationSeconds} วินาที (จำนวนช่วงประมาณ ${expectedSegments} ช่วง)

สมุดตัวละครที่ต้องอ้างอิงด้วย code เท่านั้น:
${charactersRef || '(ไม่มีตัวละคร — ใช้ฉากบรรยากาศ)'}

สมุดฉากที่ต้องอ้างอิงด้วย code เท่านั้น:
${locationsRef}

สตอรี่บอร์ดต้นฉบับ:
${storyboardDigest}

สคริปต์ประกอบ:
${scriptDigest}`;
}

export function buildRegenerateVideoSegmentSystemInstruction(segment: {
  segmentNumber?: number;
  timeRange?: string;
}): string {
  return `คุณคือผู้กำกับและนักเขียนพรอมต์ AI Video แนวคนจริง 10 วินาที
กฎ:
- คิดพรอมต์ช่วงที่ ${segment.segmentNumber} (${segment.timeRange}) เวอร์ชันใหม่ที่ลื่นไหล สมจริง และป้องกันหน้าเพี้ยนดียิ่งขึ้น
- จำกัดตัวละครไม่เกิน 2 ตัวต่อช็อต, 1-2 ช็อต/ช่วง, ไม่แสดงหน้าผีชัดๆ (ใช้แสง เงา เสียง ปฏิกิริยาตัวละคร)
- เลี่ยงฉากรุนแรง นองเลือด หรือโหดเกินไป เพราะ Gemini อาจปฏิเสธพรอมต์
- actionAndCamera เขียนเป็นภาษาอังกฤษไล่ตามวินาที (0-3s, 3-7s, 7-10s) + มุมกล้อง + แสงและอารมณ์ โดยไม่ต้องใส่บล็อกตัวละคร/ฉาก/สไตล์ซ้ำ`;
}

export function buildRegenerateVideoSegmentPrompt(params: {
  topic: string;
  aspectRatio: '16:9' | '9:16';
  videoBible: VideoBibleInput;
  segment: {
    segmentNumber?: number;
    timeRange?: string;
    sceneDurationSeconds?: number;
    audioAndDialogue?: string;
    voiceOverTextTh?: string;
  };
  prevEndFrame?: string;
  issueNote?: string;
}): string {
  const charactersRef = (params.videoBible.characters || [])
    .map((c) => `- ${c.code} (${c.nameTh}): ${c.fixedDescription}`)
    .join('\n');
  const locationsRef = (params.videoBible.locations || [])
    .map((l) => `- ${l.code} (${l.nameTh}): ${l.fixedDescription}`)
    .join('\n');
  const issueSection = params.issueNote?.trim()
    ? `\nปัญหาที่ผู้ใช้พบจากการเจนรอบก่อน (ต้องแก้ไขจุดนี้ในพรอมต์ใหม่ให้ดีขึ้น): "${params.issueNote.trim()}"`
    : '';

  return `คิดใหม่เฉพาะช่วงที่ ${params.segment.segmentNumber} (เวลา ${params.segment.timeRange}, ยาว ${params.segment.sceneDurationSeconds || 10} วินาที) สำหรับหัวข้อ "${params.topic}" (สัดส่วน ${params.aspectRatio})
สมุดตัวละคร: ${charactersRef}
สมุดฉาก: ${locationsRef}
${params.prevEndFrame ? `เฟรมสุดท้ายของช่วงก่อนหน้า (ต้องต่อเนื่องกัน): ${params.prevEndFrame}` : 'เป็นช่วงแรกของคลิป ใช้รูปต้นแบบตัวละครเป็นเฟรมเริ่ม'}
บทพูด/บรรยายเดิม: ${params.segment.voiceOverTextTh || params.segment.audioAndDialogue || '-'}${issueSection}`;
}

// ============================================================================
// ตัวประกอบ "พรอมต์สมบูรณ์ 1 ก้อน" สำหรับคัดลอกไปวางใน Gemini แอพ
// ============================================================================

export function composeGeminiAppPrompt(params: {
  systemInstruction: string;
  userPrompt: string;
  outputSchema: object;
}): string {
  return `${params.systemInstruction}

========================================
[คำสั่งงานที่ต้องทำให้สำเร็จ]
========================================
${params.userPrompt}

========================================
[โครงสร้าง JSON Schema ที่ต้องตอบกลับให้ครบทุกฟิลด์]
========================================
\`\`\`json
${JSON.stringify(params.outputSchema, null, 2)}
\`\`\`

ข้อกำหนดรูปแบบคำตอบ (สำคัญที่สุด — ห้ามฝ่าฝืน):
ตอบเป็น JSON ล้วน อยู่ใน code block เดียว ห้ามมีข้อความอื่นนอก code block ห้ามตัดทอน ถ้ายาวมากให้จบด้วยครบทุกวงเล็บ`;
}
