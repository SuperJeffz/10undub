// ============================================================================
// ตัวแปรกลางกำหนดชื่อโมเดล Gemini และ Thinking Level ทั้งเว็บแอพ
// (แก้ที่เดียวมีผลทั้งเซิร์ฟเวอร์และหน้าตั้งค่า)
// ============================================================================

export const GEMINI_MODELS = {
  PRIMARY: 'gemini-3.8-flash',
  FALLBACK_1: 'gemini-3.7-flash',
  FALLBACK_2: 'gemini-3.6-flash',
  FALLBACK_LAST: 'gemini-3.5-flash-lite',
} as const;

export type AppThinkingLevel = 'LOW' | 'MEDIUM';

// Thinking Level สำหรับ gemini-3.8-flash (ห้ามใช้ MINIMAL เด็ดขาดเพราะรุ่นนี้ไม่รองรับ)
export const GEMINI_THINKING_LEVELS = {
  GENERAL: 'LOW' as AppThinkingLevel, // งานทั่วไป: Hook, ชื่อคลิป, หน้าปก, พรอมต์ภาพ, เช็ก Hook, คลังหัวข้อ
  DETAILED: 'MEDIUM' as AppThinkingLevel, // งานละเอียด: สคริปต์เต็ม และ สตอรี่บอร์ด
} as const;

// ระบุว่ารุ่นใดรองรับ thinkingLevel (รุ่นสำรองที่ไม่รองรับจะไม่ส่งพารามิเตอร์ thinkingConfig)
export const MODEL_SUPPORTS_THINKING_LEVEL: Record<string, boolean> = {
  [GEMINI_MODELS.PRIMARY]: true,
  [GEMINI_MODELS.FALLBACK_1]: false,
  [GEMINI_MODELS.FALLBACK_2]: false,
  [GEMINI_MODELS.FALLBACK_LAST]: false,
};

// Timeout ต่อคำขออย่างน้อย 120 วินาที (120,000 ms)
export const GEMINI_REQUEST_TIMEOUT_MS = 120000;

// เวลารอก่อนลองใหม่เมื่อเจอ Deadline expired / 503 / 429 / UNAVAILABLE (2, 5, 10 วินาที — สูงสุด 3 ครั้ง)
export const RETRY_DELAYS_MS = [2000, 5000, 10000] as const;

export const MODEL_CONFIG_VERSION = 2;

export interface GeminiModelOption {
  id: string;
  label: string;
  description: string;
  defaultRole: 'primary' | 'fallback1' | 'fallback2' | 'fallbackLast';
}

export const AVAILABLE_GEMINI_MODELS: GeminiModelOption[] = [
  {
    id: GEMINI_MODELS.PRIMARY,
    label: 'Gemini 3.8 Flash',
    description: 'โมเดลหลักแนะนำ — รองรับ Thinking (low/medium) คุณภาพสูงสุดสำหรับคิดงานทุกส่วน',
    defaultRole: 'primary',
  },
  {
    id: GEMINI_MODELS.FALLBACK_1,
    label: 'Gemini 3.7 Flash',
    description: 'โมเดลสำรองอันดับ 1 — ทำงานแทนทันทีเมื่อโมเดลหลักไม่ว่างครบ 3 ครั้ง',
    defaultRole: 'fallback1',
  },
  {
    id: GEMINI_MODELS.FALLBACK_2,
    label: 'Gemini 3.6 Flash',
    description: 'โมเดลสำรองอันดับ 2 — สำรองถัดไปเมื่อโมเดลก่อนหน้าไม่พร้อมใช้งาน',
    defaultRole: 'fallback2',
  },
  {
    id: GEMINI_MODELS.FALLBACK_LAST,
    label: 'Gemini 3.5 Flash-Lite',
    description: 'โมเดลสำรองลำดับสุดท้าย — เร็ว เบา และเสถียรสูง',
    defaultRole: 'fallbackLast',
  },
];

export const DEFAULT_MODEL_PREFERENCES = {
  primaryModel: GEMINI_MODELS.PRIMARY,
  fallbackModel1: GEMINI_MODELS.FALLBACK_1,
  fallbackModel2: GEMINI_MODELS.FALLBACK_2,
  fallbackModel3: GEMINI_MODELS.FALLBACK_LAST,
} as const;

export function isValidAvailableModelId(id: unknown): id is string {
  return (
    typeof id === 'string' &&
    AVAILABLE_GEMINI_MODELS.some((m) => m.id === id.trim())
  );
}

export function resolveModelSequence(prefs?: {
  primaryModel?: string;
  fallbackModel1?: string;
  fallbackModel2?: string;
  fallbackModel3?: string;
}): string[] {
  const candidates = [
    isValidAvailableModelId(prefs?.primaryModel)
      ? prefs!.primaryModel.trim()
      : GEMINI_MODELS.PRIMARY,
    isValidAvailableModelId(prefs?.fallbackModel1)
      ? prefs!.fallbackModel1.trim()
      : GEMINI_MODELS.FALLBACK_1,
    isValidAvailableModelId(prefs?.fallbackModel2)
      ? prefs!.fallbackModel2.trim()
      : GEMINI_MODELS.FALLBACK_2,
    isValidAvailableModelId(prefs?.fallbackModel3)
      ? prefs!.fallbackModel3.trim()
      : GEMINI_MODELS.FALLBACK_LAST,
    GEMINI_MODELS.PRIMARY,
    GEMINI_MODELS.FALLBACK_1,
    GEMINI_MODELS.FALLBACK_2,
    GEMINI_MODELS.FALLBACK_LAST,
  ];

  const seen = new Set<string>();
  const ordered: string[] = [];
  for (const m of candidates) {
    if (!seen.has(m)) {
      seen.add(m);
      ordered.push(m);
    }
  }
  return ordered;
}
