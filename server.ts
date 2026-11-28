import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  GEMINI_MODELS,
  GEMINI_REQUEST_TIMEOUT_MS,
  GEMINI_THINKING_LEVELS,
  MODEL_SUPPORTS_THINKING_LEVEL,
  RETRY_DELAYS_MS,
  resolveModelSequence,
  type AppThinkingLevel,
} from './src/config/models.ts';
import {
  DEFAULT_LIVE_ACTION_LOOK_STYLE,
  HOOK_CHECK_JSON_SCHEMA,
  IMAGE_PROMPTS_JSON_SCHEMA,
  PLATFORM_RULES,
  SECTION_JSON_SCHEMAS,
  SHORTS_PACK_JSON_SCHEMA,
  SHORT_CLIP_SECTION_JSON_SCHEMAS,
  TOPIC_IDEAS_JSON_SCHEMA,
  VIDEO_BIBLE_JSON_SCHEMA,
  VIDEO_PROMPTS_JSON_SCHEMA,
  VIDEO_SEGMENT_JSON_SCHEMA,
  buildGenerationPartPrompt,
  buildHookCheckPrompt,
  buildImagePromptsPrompt,
  buildRegenerateSectionPrompt,
  buildRegenerateShortSectionPrompt,
  buildRegenerateVideoSegmentPrompt,
  buildRegenerateVideoSegmentSystemInstruction,
  buildShortsPackPrompt,
  buildSystemInstruction,
  buildTopicIdeasPrompt,
  buildVideoBiblePrompt,
  buildVideoBibleSystemInstruction,
  buildVideoPromptsPrompt,
  buildVideoPromptsSystemInstruction,
  formatDurationThai,
  hydrateSegmentWithVerbatimBible,
  normalizeScriptWordCounts,
  validateScriptLength,
  type ChannelProfileInput,
  type ReferenceHookInput,
  type ScriptWordCountShape,
  type VideoBibleInput,
} from './src/shared/promptBuilders.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface ModelPreferencesInput {
  primaryModel?: string;
  fallbackModel1?: string;
  fallbackModel2?: string;
  fallbackModel3?: string;
}

interface UnavailableModelReport {
  model: string;
  reason: string;
  detectedAt: string;
}

interface AiGenerationMeta {
  modelUsed: string;
  primaryModel: string;
  usedFallback: boolean;
  unavailableModels: UnavailableModelReport[];
}

interface AiStreamStatusEvent {
  type: 'status';
  phase: 'calling' | 'retrying' | 'fallback' | 'model_not_found';
  model: string;
  fromModel?: string;
  attempt?: number;
  maxRetries?: number;
  waitSeconds?: number;
  message: string;
}

// เก็บรายชื่อโมเดลที่ตรวจพบขณะรันว่ารองรับ thinkingConfig ไม่ได้ เพื่อไม่ต้องส่งพารามิเตอร์นั้นซ้ำ
const runtimeUnsupportedThinkingModels = new Set<string>();

function resolveThinkingConfigForModel(
  model: string,
  thinkingLevel?: AppThinkingLevel
): { thinkingLevel: ThinkingLevel } | undefined {
  if (!thinkingLevel) return undefined;
  if (!MODEL_SUPPORTS_THINKING_LEVEL[model] || runtimeUnsupportedThinkingModels.has(model)) {
    return undefined;
  }
  // ห้ามใช้ ThinkingLevel.MINIMAL เด็ดขาด (รองรับเฉพาะ LOW และ MEDIUM)
  return {
    thinkingLevel:
      thinkingLevel === 'MEDIUM' ? ThinkingLevel.MEDIUM : ThinkingLevel.LOW,
  };
}

// Gemini 3.8 ต้องเรียกผ่าน Interactions API ซึ่งใช้ JSON Schema แบบตัวพิมพ์เล็ก
function toInteractionJsonSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toInteractionJsonSchema);
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    result[key] =
      key === 'type' && typeof val === 'string' ? val.toLowerCase() : toInteractionJsonSchema(val);
  }
  return result;
}

// โมเดลสำรองผ่าน ai.models.generateContent ใช้ Type enum แบบตัวพิมพ์ใหญ่
function toGenAiSchema(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(toGenAiSchema);
  if (!value || typeof value !== 'object') return value;
  const result: Record<string, unknown> = {};
  for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
    result[key] =
      key === 'type' && typeof val === 'string' ? val.toUpperCase() : toGenAiSchema(val);
  }
  return result;
}

function getInteractionThinkingLevel(thinkingLevel?: AppThinkingLevel): 'low' | 'medium' {
  return thinkingLevel === 'MEDIUM' ? 'medium' : 'low';
}

function getGeminiClient() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('MISSING_GEMINI_API_KEY');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
      timeout: GEMINI_REQUEST_TIMEOUT_MS,
      retryOptions: {
        attempts: 1,
      },
    },
  });
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractErrorDetails(err: unknown): {
  statusCode?: number;
  code?: string;
  message: string;
} {
  const obj = typeof err === 'object' && err !== null ? (err as Record<string, unknown>) : null;
  let statusCode =
    typeof obj?.status === 'number'
      ? obj.status
      : typeof obj?.statusCode === 'number'
        ? obj.statusCode
        : undefined;
  let code = typeof obj?.code === 'string' ? obj.code : undefined;
  let message = err instanceof Error ? err.message : String(err ?? '');

  const trimmed = message.trim();
  if (trimmed.startsWith('{') && trimmed.endsWith('}')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        error?: { code?: number; status?: string; message?: string };
      };
      if (parsed?.error) {
        if (!statusCode && typeof parsed.error.code === 'number') {
          statusCode = parsed.error.code;
        }
        if (!code && typeof parsed.error.status === 'string') {
          code = parsed.error.status;
        }
        if (typeof parsed.error.message === 'string') {
          message = parsed.error.message;
        }
      }
    } catch {
      // ignore non-JSON message
    }
  }

  return { statusCode, code, message };
}

// 429 แบบโควต้ารายวัน (Free Tier) ไม่ควรเสียเวลาลองใหม่ 3 รอบ เพราะโควต้ารีเซ็ตใช้เวลาหลายชั่วโมง
function isRateLimitQuotaExhaustedError(err: unknown): boolean {
  const { statusCode, code, message } = extractErrorDetails(err);
  return (
    statusCode === 429 ||
    code === 'RESOURCE_EXHAUSTED' ||
    /rate limit exceeded|requests per day|per day on free tier|quota.*exceeded/i.test(message)
  );
}

function isModelNotFoundError(err: unknown): boolean {
  const { statusCode, code, message } = extractErrorDetails(err);
  if (statusCode === 404 || code === 'NOT_FOUND') return true;
  return /model[^.\n]*not found|is not found for api version|models\/[^\s]+ is not found|\b404\b.*not found|\bNOT_FOUND\b/i.test(
    message
  );
}

function isUnsupportedThinkingConfigError(err: unknown): boolean {
  const { statusCode, code, message } = extractErrorDetails(err);
  if (statusCode !== 400 && code !== 'INVALID_ARGUMENT') return false;
  return /thinking|thinking_level|thinkingConfig|thinking_budget/i.test(message);
}

function isTransientRetryableError(err: unknown): boolean {
  const { statusCode, code, message } = extractErrorDetails(err);
  if (
    statusCode === 503 ||
    statusCode === 429 ||
    statusCode === 500 ||
    statusCode === 502 ||
    statusCode === 504
  ) {
    return true;
  }
  if (
    code === 'UNAVAILABLE' ||
    code === 'RESOURCE_EXHAUSTED' ||
    code === 'INTERNAL' ||
    code === 'DEADLINE_EXCEEDED'
  ) {
    return true;
  }
  return /\b503\b|\b429\b|\b504\b|UNAVAILABLE|RESOURCE_EXHAUSTED|DEADLINE_EXCEEDED|deadline expired|overloaded|temporarily unavailable|high demand|too many requests|rate limit|ECONNRESET|ETIMEDOUT|fetch failed|socket hang up|timeout|timed out|aborted|AbortError|TimeoutError/i.test(
    message
  );
}

function isFatalAuthOrBadRequestError(err: unknown): boolean {
  const { statusCode, code, message } = extractErrorDetails(err);
  if (
    message.includes('MISSING_GEMINI_API_KEY') ||
    message.includes('API_KEY_INVALID') ||
    message.includes('PERMISSION_DENIED') ||
    code === 'PERMISSION_DENIED' ||
    statusCode === 401 ||
    statusCode === 403
  ) {
    return true;
  }
  if (
    statusCode === 400 &&
    !isModelNotFoundError(err) &&
    !isUnsupportedThinkingConfigError(err)
  ) {
    return true;
  }
  return false;
}

class AiGenerationError extends Error {
  causeError: unknown;
  unavailableModels: UnavailableModelReport[];

  constructor(causeError: unknown, unavailableModels: UnavailableModelReport[]) {
    super(causeError instanceof Error ? causeError.message : String(causeError));
    this.causeError = causeError;
    this.unavailableModels = unavailableModels;
  }
}

function mapGeminiErrorToUserMessage(err: unknown): {
  status: number;
  message: string;
  unavailableModels: UnavailableModelReport[];
} {
  const unavailableModels =
    err instanceof AiGenerationError ? err.unavailableModels : [];
  const rootErr = err instanceof AiGenerationError ? err.causeError : err;
  const { statusCode, code, message } = extractErrorDetails(rootErr);

  if (message.includes('MISSING_GEMINI_API_KEY')) {
    return {
      status: 500,
      message: 'ยังไม่ได้ตั้งค่า GEMINI_API_KEY บนเซิร์ฟเวอร์ กรุณาตรวจสอบการตั้งค่า Secrets',
      unavailableModels,
    };
  }
  if (
    message.includes('PERMISSION_DENIED') ||
    message.includes('API_KEY_INVALID') ||
    code === 'PERMISSION_DENIED' ||
    statusCode === 401 ||
    statusCode === 403
  ) {
    return {
      status: 403,
      message: 'API Key ของ Gemini ไม่ถูกต้องหรือไม่มีสิทธิ์ใช้งาน กรุณาตรวจสอบการตั้งค่า Secrets',
      unavailableModels,
    };
  }
  if (isModelNotFoundError(rootErr)) {
    return {
      status: 404,
      message:
        'ไม่พบโมเดล AI ที่เลือกใช้งานในระบบ (404) กรุณาตรวจสอบรายชื่อโมเดลในหน้าตั้งค่า แล้วลองใหม่อีกครั้ง',
      unavailableModels,
    };
  }
  if (
    statusCode === 429 ||
    code === 'RESOURCE_EXHAUSTED' ||
    /\b429\b|RESOURCE_EXHAUSTED|rate limit|too many requests/i.test(message)
  ) {
    return {
      status: 429,
      message:
        'โควต้า Gemini หมดตามจำนวนคำขอต่อวัน (Free Tier) กรุณารอจนโควต้ารีเซ็ต เปลี่ยนโมเดลในหน้าตั้งค่า หรืออัปเกรดแพ็กเกจ แล้วกด "ลองใหม่"',
      unavailableModels,
    };
  }
  if (
    statusCode === 503 ||
    code === 'UNAVAILABLE' ||
    /\b503\b|UNAVAILABLE|overloaded|high demand|temporarily unavailable/i.test(message)
  ) {
    return {
      status: 503,
      message:
        'ขณะนี้ระบบ AI มีผู้ใช้งานหนาแน่นชั่วคราว (ลองใหม่ 3 ครั้งและสลับโมเดลสำรองครบแล้ว) กรุณากดปุ่ม "ลองใหม่" อีกครั้งในอีกสักครู่',
      unavailableModels,
    };
  }
  if (
    (rootErr instanceof Error && rootErr.name === 'SyntaxError') ||
    message.includes('JSON') ||
    message.includes('EMPTY_MODEL_RESPONSE')
  ) {
    return {
      status: 502,
      message: 'ระบบได้รับข้อมูลจาก AI ไม่สมบูรณ์หลังจากลองใหม่แล้ว กรุณากดปุ่ม "ลองใหม่" อีกครั้ง',
      unavailableModels,
    };
  }
  if (
    statusCode === 504 ||
    code === 'DEADLINE_EXCEEDED' ||
    /deadline expired|DEADLINE_EXCEEDED|timeout|timed out|aborted|AbortError|TimeoutError|ETIMEDOUT/i.test(
      message
    )
  ) {
    return {
      status: 504,
      message:
        'โมเดล AI ใช้เวลาประมวลผลนานเกินกำหนด (Deadline expired) หลังจากลองใหม่ 3 ครั้งและสลับโมเดลสำรองแล้ว กรุณากดปุ่ม "ลองใหม่" อีกครั้ง',
      unavailableModels,
    };
  }
  return {
    status: 500,
    message:
      'ไม่สามารถเชื่อมต่อบริการ AI ได้ในขณะนี้หลังจากลองโมเดลหลักและโมเดลสำรองแล้ว กรุณากดปุ่ม "ลองใหม่" อีกครั้ง',
    unavailableModels,
  };
}

// ฟังก์ชันเรียก Gemini พร้อม:
// 1) ตั้ง thinkingLevel สำหรับรุ่นที่รองรับ (LOW สำหรับงานทั่วไป, MEDIUM สำหรับสคริปต์/สตอรี่บอร์ด) และไม่ส่งพารามิเตอร์นี้ถ้าโมเดลไม่รองรับ
// 2) Timeout อย่างน้อย 120 วินาที และลองใหม่อัตโนมัติสูงสุด 3 ครั้ง (2, 5, 10 วินาที) เมื่อเจอ Deadline expired / 503 / 429 / UNAVAILABLE
// 3) สลับไปโมเดลสำรองตามลำดับจริงเมื่อครบ 3 ครั้ง หรือข้ามทันทีเมื่อเจอ 404
async function generateJsonWithFallbackAndRetry(
  prompt: string,
  responseSchema: object,
  systemInstruction: string,
  modelPrefs?: ModelPreferencesInput,
  onStatus?: (event: AiStreamStatusEvent) => void,
  options?: {
    thinkingLevel?: AppThinkingLevel;
    requestTimeoutMs?: number;
    partLabel?: string;
    validateResult?: (parsed: unknown) => { valid: boolean; reason?: string };
    validationRetries?: number;
  }
): Promise<{ parsed: unknown; meta: AiGenerationMeta }> {
  const ai = getGeminiClient();
  const modelsToTry = resolveModelSequence(modelPrefs);
  const primaryModel = modelsToTry[0] || GEMINI_MODELS.PRIMARY;
  const unavailableModels: UnavailableModelReport[] = [];
  const effectiveTimeoutMs = Math.max(
    GEMINI_REQUEST_TIMEOUT_MS,
    options?.requestTimeoutMs ?? GEMINI_REQUEST_TIMEOUT_MS
  );
  const labelPrefix = options?.partLabel ? `[${options.partLabel}] ` : '';
  let lastError: unknown = null;

  for (let modelIdx = 0; modelIdx < modelsToTry.length; modelIdx++) {
    const model = modelsToTry[modelIdx];
    const isFallback = modelIdx > 0;

    if (isFallback) {
      const prevModel = modelsToTry[modelIdx - 1];
      onStatus?.({
        type: 'status',
        phase: 'fallback',
        model,
        fromModel: prevModel,
        message: `${labelPrefix}กำลังสลับไปใช้โมเดลสำรอง ${model} แทน ${prevModel}...`,
      });
    } else {
      onStatus?.({
        type: 'status',
        phase: 'calling',
        model,
        message: `${labelPrefix}กำลังเรียกใช้โมเดลหลัก ${model}...`,
      });
    }

    let transientRetryCount = 0;
    let jsonFormatFixUsed = false;
    let validationRetryCount = 0;
    let currentPrompt = prompt;

    while (true) {
      try {
        const thinkingConfig = resolveThinkingConfigForModel(
          model,
          options?.thinkingLevel
        );

        const promptForAttempt = !jsonFormatFixUsed
          ? currentPrompt
          : `${currentPrompt}\n\n[สำคัญมาก: ตอบกลับเป็น JSON ที่ถูกต้องตาม schema เท่านั้น ห้ามมีข้อความอื่นหรือ markdown wrapper]`;

        let rawText = '';
        if (model === GEMINI_MODELS.PRIMARY) {
          // Gemini 3.8 ขึ้นไปต้องเรียกผ่าน Interactions API (generateContent + thinkingConfig แบบเก่าใช้ไม่ได้)
          const interaction = await ai.interactions.create(
            {
              model,
              input: promptForAttempt,
              system_instruction: systemInstruction,
              generation_config: {
                thinking_level: getInteractionThinkingLevel(options?.thinkingLevel),
              },
              response_format: {
                type: 'text',
                mime_type: 'application/json',
                schema: toInteractionJsonSchema(responseSchema) as { [key: string]: unknown },
              },
            },
            { timeout_ms: effectiveTimeoutMs }
          );
          rawText = (interaction.output_text ?? '').trim();
        } else {
          const response = await ai.models.generateContent({
            model,
            contents: promptForAttempt,
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
              responseSchema: toGenAiSchema(responseSchema),
              ...(thinkingConfig ? { thinkingConfig } : {}),
              abortSignal: AbortSignal.timeout(effectiveTimeoutMs),
              httpOptions: {
                timeout: effectiveTimeoutMs,
                retryOptions: {
                  attempts: 1,
                },
              },
            },
          });
          rawText = (response.text ?? '').trim();
        }
        if (!rawText) {
          throw new Error('EMPTY_MODEL_RESPONSE');
        }

        const cleanedJson = rawText
          .replace(/^```json\s*/i, '')
          .replace(/^```\s*/i, '')
          .replace(/```$/i, '')
          .trim();

        const parsed = JSON.parse(cleanedJson);

        if (options?.validateResult) {
          const check = options.validateResult(parsed);
          const retryTotal = options.validationRetries ?? 2;
          if (!check.valid && validationRetryCount < retryTotal) {
            validationRetryCount += 1;
            const reason = check.reason || 'ผลลัพธ์ไม่ตรงตามเงื่อนไข';
            onStatus?.({
              type: 'status',
              phase: 'retrying',
              model,
              message: `${labelPrefix}${reason} กำลังให้ AI ปรับใหม่ครั้งที่ ${validationRetryCount}/${retryTotal}...`,
            });
            currentPrompt = `${prompt}\n\n[คำสั่งแก้ไขรอบที่ ${validationRetryCount}: ${reason} ตอบเป็น JSON ใหม่ทั้งชุดตาม schema เดิมทุกฟิลด์ ห้ามตัดฟิลด์]`;
            continue;
          }
        }

        return {
          parsed,
          meta: {
            modelUsed: model,
            primaryModel,
            usedFallback: model !== primaryModel,
            unavailableModels,
          },
        };
      } catch (err) {
        lastError = err;

        // หากโมเดลนี้ไม่รองรับ thinkingConfig ให้จำไว้และลองเรียกใหม่ทันทีโดยไม่ส่งพารามิเตอร์นั้น
        if (
          isUnsupportedThinkingConfigError(err) &&
          !runtimeUnsupportedThinkingModels.has(model)
        ) {
          runtimeUnsupportedThinkingModels.add(model);
          continue;
        }

        if (isFatalAuthOrBadRequestError(err)) {
          throw new AiGenerationError(err, unavailableModels);
        }

        // 429 / หมดโควต้ารายวัน -> ข้ามโมเดลนี้ทันทีโดยไม่รอ 2/5/10 วินาที
        if (isRateLimitQuotaExhaustedError(err)) {
          const { message: quotaMessage } = extractErrorDetails(err);
          unavailableModels.push({
            model,
            reason: `429 / หมดโควต้า (${quotaMessage.slice(0, 220)})`,
            detectedAt: new Date().toISOString(),
          });
          const nextModel = modelsToTry[modelIdx + 1];
          onStatus?.({
            type: 'status',
            phase: 'fallback',
            model: nextModel || model,
            fromModel: model,
            message: `${labelPrefix}โมเดล ${model} หมดโควต้า (429) ${
              nextModel ? `กำลังสลับไป ${nextModel} ทันที...` : 'ไม่มีโมเดลสำรองให้สลับ'
            }`,
          });
          break;
        }

        // 404 / model not found -> ข้ามทันทีไปโมเดลถัดไป และจำชื่อโมเดลที่ไม่พร้อมใช้งาน
        if (isModelNotFoundError(err)) {
          const reason = '404 / ไม่พบโมเดลนี้ในระบบ (model not found)';
          unavailableModels.push({
            model,
            reason,
            detectedAt: new Date().toISOString(),
          });
          onStatus?.({
            type: 'status',
            phase: 'model_not_found',
            model,
            message: `${labelPrefix}ไม่พบโมเดล ${model} (404) กำลังข้ามไปโมเดลสำรองถัดไป...`,
          });
          break;
        }

        // JSON parse / empty response -> ลองแก้ 1 ครั้งบนโมเดลเดิม
        const { message } = extractErrorDetails(err);
        const isJsonIssue =
          (err instanceof Error && err.name === 'SyntaxError') ||
          message.includes('EMPTY_MODEL_RESPONSE');

        if (isJsonIssue) {
          if (!jsonFormatFixUsed) {
            jsonFormatFixUsed = true;
            onStatus?.({
              type: 'status',
              phase: 'retrying',
              model,
              message: `${labelPrefix}ได้รับข้อมูลจาก ${model} ไม่ครบถ้วน กำลังจัดรูปแบบใหม่อัตโนมัติ...`,
            });
            continue;
          }
          break;
        }

        // Deadline expired / 503 / 429 / UNAVAILABLE -> ลองใหม่สูงสุด 3 ครั้ง (รอ 2, 5, 10 วินาที) ก่อนสลับโมเดล
        if (isTransientRetryableError(err) || transientRetryCount < RETRY_DELAYS_MS.length) {
          if (transientRetryCount < RETRY_DELAYS_MS.length) {
            const waitMs = RETRY_DELAYS_MS[transientRetryCount];
            transientRetryCount += 1;
            const waitSeconds = Math.round(waitMs / 1000);
            onStatus?.({
              type: 'status',
              phase: 'retrying',
              model,
              attempt: transientRetryCount,
              maxRetries: RETRY_DELAYS_MS.length,
              waitSeconds,
              message: `${labelPrefix}โมเดล ${model} ไม่ว่างหรือใช้เวลานาน กำลังลองใหม่ครั้งที่ ${transientRetryCount}/${RETRY_DELAYS_MS.length} ใน ${waitSeconds} วินาที...`,
            });
            await sleep(waitMs);
            continue;
          }
          break;
        }

        break;
      }
    }
  }

  throw new AiGenerationError(
    lastError ?? new Error('ไม่สามารถสร้างผลลัพธ์ได้จากทุกโมเดล'),
    unavailableModels
  );
}

class RouteValidationError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

async function executeAiRoute(
  req: express.Request,
  res: express.Response,
  handler: (
    onStatus: (ev: AiStreamStatusEvent) => void,
    modelPrefs?: ModelPreferencesInput
  ) => Promise<{ body: Record<string, unknown>; meta: AiGenerationMeta }>
) {
  const wantsStream = req.headers['x-stream-status'] === '1';
  const modelPrefs = (req.body?.modelPreferences ?? undefined) as ModelPreferencesInput | undefined;

  if (wantsStream) {
    res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders?.();
  }

  const emitStatus = (ev: AiStreamStatusEvent) => {
    if (wantsStream && !res.writableEnded) {
      res.write(`${JSON.stringify(ev)}\n`);
    }
  };

  try {
    const { body, meta } = await handler(emitStatus, modelPrefs);
    if (wantsStream) {
      if (!res.writableEnded) {
        res.write(`${JSON.stringify({ type: 'result', ...body, meta })}\n`);
        res.end();
      }
    } else {
      res.json({ ...body, meta });
    }
  } catch (err) {
    if (err instanceof RouteValidationError) {
      if (wantsStream) {
        if (!res.writableEnded) {
          res.write(
            `${JSON.stringify({
              type: 'error',
              status: err.status,
              error: err.message,
              unavailableModels: [],
            })}\n`
          );
          res.end();
        }
      } else {
        res.status(err.status).json({ error: err.message });
      }
      return;
    }

    const mapped = mapGeminiErrorToUserMessage(err);
    if (wantsStream) {
      if (!res.writableEnded) {
        res.write(
          `${JSON.stringify({
            type: 'error',
            status: mapped.status,
            error: mapped.message,
            unavailableModels: mapped.unavailableModels,
          })}\n`
        );
        res.end();
      }
    } else {
      res.status(mapped.status).json({
        error: mapped.message,
        unavailableModels: mapped.unavailableModels,
      });
    }
  }
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '4mb' }));

  // Helper สำหรับสร้างทีละส่วนย่อย (Hook, โครงเรื่อง, สคริปต์, สตอรี่บอร์ด, ชื่อ+หน้าปก+เช็กลิสต์)
  const PART_META: Record<
    string,
    { label: string; thinkingLevel: AppThinkingLevel; timeoutMs: number }
  > = {
    hooks: {
      label: 'คิด Hook 5 แบบ',
      thinkingLevel: GEMINI_THINKING_LEVELS.GENERAL,
      timeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
    },
    structure: {
      label: 'ออกแบบโครงเรื่อง',
      thinkingLevel: GEMINI_THINKING_LEVELS.GENERAL,
      timeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
    },
    script: {
      label: 'เขียนสคริปต์เต็ม',
      thinkingLevel: GEMINI_THINKING_LEVELS.DETAILED,
      timeoutMs: 150000,
    },
    storyboard: {
      label: 'สร้างสตอรี่บอร์ด',
      thinkingLevel: GEMINI_THINKING_LEVELS.DETAILED,
      timeoutMs: 150000,
    },
    packaging: {
      label: 'คิดชื่อคลิป & หน้าปก',
      thinkingLevel: GEMINI_THINKING_LEVELS.GENERAL,
      timeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
    },
  };

  // 1A. Endpoint สร้างทีละส่วนย่อย (Hook → โครงเรื่อง → สคริปต์ → สตอรี่บอร์ด → ชื่อ & หน้าปก)
  app.post('/api/generate-part', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const durationMinutes = Number(req.body?.durationMinutes);
      const part = typeof req.body?.part === 'string' ? req.body.part : '';
      const platformId = typeof req.body?.platform === 'string' ? req.body.platform : 'youtube_long';
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const referenceHooks = Array.isArray(req.body?.referenceHooks)
        ? (req.body.referenceHooks as ReferenceHookInput[])
        : [];
      const context = (req.body?.context ?? undefined) as
        | {
            recommendedHook?: string;
            structureSummary?: string;
            scriptDigest?: string;
            contextSummary?: string;
          }
        | undefined;

      if (!topic || topic.length < 2 || topic.length > 300) {
        throw new RouteValidationError(
          400,
          'กรุณากรอกหัวข้อคลิปที่ต้องการ (ความยาว 2-300 ตัวอักษร)'
        );
      }
      if (!Number.isFinite(durationMinutes) || durationMinutes < 0.25 || durationMinutes > 60) {
        throw new RouteValidationError(
          400,
          'กรุณาระบุความยาวคลิปที่ถูกต้อง (ระหว่าง 0.25 ถึง 60 นาที)'
        );
      }
      if (!(part in SECTION_JSON_SCHEMAS)) {
        throw new RouteValidationError(400, 'ไม่พบส่วนย่อยที่ต้องการสร้าง');
      }

      const platform = PLATFORM_RULES[platformId] ?? PLATFORM_RULES.youtube_long;
      const effectiveAspectRatio =
        req.body?.aspectRatioOverride === '9:16' || req.body?.aspectRatioOverride === '16:9'
          ? (req.body.aspectRatioOverride as '9:16' | '16:9')
          : platform.aspectRatio;

      const systemInstruction = buildSystemInstruction(platformId, channelProfile, referenceHooks);
      const prompt = buildGenerationPartPrompt({
        part,
        topic,
        durationMinutes,
        platformId,
        effectiveAspectRatio,
        context,
      });
      const metaCfg = PART_META[part] ?? PART_META.hooks;

      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        SECTION_JSON_SCHEMAS[part],
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: metaCfg.thinkingLevel,
          requestTimeoutMs: metaCfg.timeoutMs,
          partLabel: metaCfg.label,
          ...(part === 'script'
            ? {
                validateResult: (value: unknown) => validateScriptLength(value, durationMinutes),
                validationRetries: 1,
              }
            : {}),
        }
      );

      return {
        body: {
          section: part,
          data:
            part === 'script'
              ? normalizeScriptWordCounts(parsed as ScriptWordCountShape, durationMinutes)
              : parsed,
        },
        meta,
      };
    });
  });

  // 1B. Endpoint หลัก: แบ่งการสร้างเป็นคำขอย่อยทีละส่วน (Hook -> โครงเรื่อง -> สคริปต์ -> สตอรี่บอร์ด -> ชื่อ+หน้าปก)
  app.post('/api/generate', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const durationMinutes = Number(req.body?.durationMinutes);
      const platformId = typeof req.body?.platform === 'string' ? req.body.platform : 'youtube_long';
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const referenceHooks = Array.isArray(req.body?.referenceHooks)
        ? (req.body.referenceHooks as ReferenceHookInput[])
        : [];

      if (!topic || topic.length < 2 || topic.length > 300) {
        throw new RouteValidationError(
          400,
          'กรุณากรอกหัวข้อคลิปที่ต้องการ (ความยาว 2-300 ตัวอักษร)'
        );
      }
      if (!Number.isFinite(durationMinutes) || durationMinutes < 0.25 || durationMinutes > 60) {
        throw new RouteValidationError(
          400,
          'กรุณาระบุความยาวคลิปที่ถูกต้อง (ระหว่าง 0.25 ถึง 60 นาที)'
        );
      }

      const platform = PLATFORM_RULES[platformId] ?? PLATFORM_RULES.youtube_long;
      const effectiveAspectRatio =
        req.body?.aspectRatioOverride === '9:16' || req.body?.aspectRatioOverride === '16:9'
          ? (req.body.aspectRatioOverride as '9:16' | '16:9')
          : platform.aspectRatio;

      const systemInstruction = buildSystemInstruction(platformId, channelProfile, referenceHooks);
      const runPart = async (
        part: 'hooks' | 'structure' | 'script' | 'storyboard' | 'packaging',
        context?: {
          recommendedHook?: string;
          structureSummary?: string;
          scriptDigest?: string;
        }
      ) => {
        const prompt = buildGenerationPartPrompt({
          part,
          topic,
          durationMinutes,
          platformId,
          effectiveAspectRatio,
          context,
        });
        const metaCfg = PART_META[part];
        return generateJsonWithFallbackAndRetry(
          prompt,
          SECTION_JSON_SCHEMAS[part],
          systemInstruction,
          modelPrefs,
          onStatus,
          {
            thinkingLevel: metaCfg.thinkingLevel,
            requestTimeoutMs: metaCfg.timeoutMs,
            partLabel: metaCfg.label,
            ...(part === 'script'
              ? {
                  validateResult: (value: unknown) => validateScriptLength(value, durationMinutes),
                  validationRetries: 1,
                }
              : {}),
          }
        );
      };

      const hooksRes = await runPart('hooks');
      const hooksData = hooksRes.parsed as {
        hooks?: Array<{ isRecommended?: boolean; spokenLine?: string }>;
      };
      const recommendedHook =
        hooksData.hooks?.find((h) => h.isRecommended)?.spokenLine ||
        hooksData.hooks?.[0]?.spokenLine ||
        '';

      const structureRes = await runPart('structure', { recommendedHook });
      const structureData = structureRes.parsed as {
        structure?: Array<{ phase?: string; timeRange?: string; summary?: string }>;
      };
      const structureSummary = (structureData.structure || [])
        .map((s) => `[${s.timeRange || ''}] ${s.phase || ''}: ${s.summary || ''}`)
        .join('\n');

      const scriptRes = await runPart('script', { recommendedHook, structureSummary });
      const scriptData = normalizeScriptWordCounts(
        scriptRes.parsed as ScriptWordCountShape,
        durationMinutes
      ) as {
        script?: Array<{ timestamp?: string; spokenText?: string; wordCount?: number }>;
        totalEstimatedWords?: number;
        targetDurationText?: string;
      };
      const scriptDigest = (scriptData.script || [])
        .map((l) => `[${l.timestamp || ''}] ${l.spokenText || ''}`)
        .join('\n');

      const storyboardRes = await runPart('storyboard', { structureSummary, scriptDigest });
      const storyboardData = storyboardRes.parsed as {
        masterVisualStyle?: string;
        storyboard?: unknown[];
      };

      const packagingRes = await runPart('packaging', { recommendedHook, scriptDigest });
      const packagingData = packagingRes.parsed as {
        titles?: unknown[];
        thumbnails?: unknown[];
        prePublishChecklist?: unknown[];
      };

      const mergedUnavailable = [
        ...hooksRes.meta.unavailableModels,
        ...structureRes.meta.unavailableModels,
        ...scriptRes.meta.unavailableModels,
        ...storyboardRes.meta.unavailableModels,
        ...packagingRes.meta.unavailableModels,
      ];
      const uniqueUnavailable = Array.from(
        new Map(mergedUnavailable.map((u) => [u.model, u])).values()
      );
      const usedFallback =
        hooksRes.meta.usedFallback ||
        structureRes.meta.usedFallback ||
        scriptRes.meta.usedFallback ||
        storyboardRes.meta.usedFallback ||
        packagingRes.meta.usedFallback;

      return {
        body: {
          data: {
            titles: packagingData.titles || [],
            thumbnails: packagingData.thumbnails || [],
            hooks: hooksData.hooks || [],
            structure: structureData.structure || [],
            script: scriptData.script || [],
            totalEstimatedWords: scriptData.totalEstimatedWords || 0,
            targetDurationText: scriptData.targetDurationText || formatDurationThai(durationMinutes),
            masterVisualStyle: storyboardData.masterVisualStyle || '',
            storyboard: storyboardData.storyboard || [],
            prePublishChecklist: packagingData.prePublishChecklist || [],
          },
        },
        meta: {
          modelUsed: storyboardRes.meta.modelUsed,
          primaryModel: hooksRes.meta.primaryModel,
          usedFallback,
          unavailableModels: uniqueUnavailable,
        },
      };
    });
  });

  // 2. Endpoint สำหรับ "คิดใหม่เฉพาะส่วนนี้"
  app.post('/api/regenerate-section', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const durationMinutes = Number(req.body?.durationMinutes);
      const section = typeof req.body?.section === 'string' ? req.body.section : '';
      const platformId = typeof req.body?.platform === 'string' ? req.body.platform : 'youtube_long';
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const referenceHooks = Array.isArray(req.body?.referenceHooks)
        ? (req.body.referenceHooks as ReferenceHookInput[])
        : [];

      if (!topic || topic.length < 2 || topic.length > 300) {
        throw new RouteValidationError(400, 'หัวข้อคลิปไม่ถูกต้อง');
      }
      if (!Number.isFinite(durationMinutes) || durationMinutes < 0.25 || durationMinutes > 60) {
        throw new RouteValidationError(400, 'ความยาวคลิปไม่ถูกต้อง');
      }
      if (!(section in SECTION_JSON_SCHEMAS)) {
        throw new RouteValidationError(400, 'ไม่พบหมวดหมู่ที่ต้องการคิดใหม่');
      }

      const systemInstruction = buildSystemInstruction(platformId, channelProfile, referenceHooks);
      const prompt = buildRegenerateSectionPrompt({
        section,
        topic,
        durationMinutes,
        platformId,
        contextSummary:
          typeof req.body?.contextSummary === 'string' ? req.body.contextSummary : undefined,
      });

      const metaCfg = PART_META[section] ?? PART_META.hooks;
      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        SECTION_JSON_SCHEMAS[section],
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: metaCfg.thinkingLevel,
          requestTimeoutMs: metaCfg.timeoutMs,
          partLabel: metaCfg.label,
          ...(section === 'script'
            ? {
                validateResult: (value: unknown) => validateScriptLength(value, durationMinutes),
                validationRetries: 1,
              }
            : {}),
        }
      );
      return {
        body: {
          section,
          data:
            section === 'script'
              ? normalizeScriptWordCounts(parsed as ScriptWordCountShape, durationMinutes)
              : parsed,
        },
        meta,
      };
    });
  });

  // 3. Endpoint สำหรับ "ตัวเช็ก Hook"
  app.post('/api/check-hook', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const hookText = typeof req.body?.hookText === 'string' ? req.body.hookText.trim() : '';
      const platformId = typeof req.body?.platform === 'string' ? req.body.platform : 'youtube_long';
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;

      if (!hookText || hookText.length < 4 || hookText.length > 1000) {
        throw new RouteValidationError(
          400,
          'กรุณาวางประโยค Hook ที่ต้องการตรวจสอบ (ความยาว 4-1000 ตัวอักษร)'
        );
      }

      const systemInstruction = buildSystemInstruction(platformId, channelProfile);
      const prompt = buildHookCheckPrompt({ hookText, platformId });

      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        HOOK_CHECK_JSON_SCHEMA,
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: GEMINI_THINKING_LEVELS.GENERAL,
          requestTimeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
          partLabel: 'ตัวเช็ก Hook',
        }
      );
      return { body: { data: parsed }, meta };
    });
  });

  // 4. Endpoint สำหรับ "สร้างพรอมต์ภาพประกอบต่อฉาก / ทั้งเรื่อง"
  app.post('/api/generate-image-prompts', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const platformId = typeof req.body?.platform === 'string' ? req.body.platform : 'youtube_long';
      const masterVisualStyle =
        typeof req.body?.masterVisualStyle === 'string' ? req.body.masterVisualStyle.trim() : '';
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const scenes = Array.isArray(req.body?.scenes) ? req.body.scenes : [];

      if (!topic || scenes.length === 0) {
        throw new RouteValidationError(400, 'ไม่พบข้อมูลฉากที่ต้องการสร้างพรอมต์ภาพ');
      }

      const platform = PLATFORM_RULES[platformId] ?? PLATFORM_RULES.youtube_long;
      const requestedAspect =
        req.body?.aspectRatio === '9:16' || req.body?.aspectRatio === '16:9'
          ? (req.body.aspectRatio as '9:16' | '16:9')
          : platform.aspectRatio;
      const sharedVisualPrompts = Boolean(req.body?.sharedVisualPrompts);

      const { systemInstruction, prompt } = buildImagePromptsPrompt({
        topic,
        platformId,
        aspectRatio: requestedAspect,
        sharedVisualPrompts,
        masterVisualStyle,
        channelProfile,
        scenes,
      });

      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        IMAGE_PROMPTS_JSON_SCHEMA,
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: GEMINI_THINKING_LEVELS.GENERAL,
          requestTimeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
          partLabel: 'สร้างพรอมต์ภาพ',
        }
      );
      return { body: { data: parsed }, meta };
    });
  });

  // 5. Endpoint สำหรับ "คลังหัวข้อ — เสนอหัวข้อใหม่ 10 เรื่อง"
  app.post('/api/topic-ideas', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const platformId = typeof req.body?.platform === 'string' ? req.body.platform : 'youtube_long';
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const existingTopics = Array.isArray(req.body?.existingTopics)
        ? (req.body.existingTopics as string[]).slice(0, 20)
        : [];

      const systemInstruction = buildSystemInstruction(platformId, channelProfile);
      const prompt = buildTopicIdeasPrompt({ platformId, existingTopics });

      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        TOPIC_IDEAS_JSON_SCHEMA,
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: GEMINI_THINKING_LEVELS.GENERAL,
          requestTimeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
          partLabel: 'เสนอหัวข้อใหม่',
        }
      );
      return { body: { data: parsed }, meta };
    });
  });

  // 6. Endpoint สำหรับโหมด "ลงหลายแพลตฟอร์ม" — ตัดและเขียนใหม่เป็นคลิปสั้นแนวตั้ง + ตารางแผนโพสต์
  app.post('/api/generate-shorts-pack', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const durationMinutes = Number(req.body?.durationMinutes);
      const selectedPlatforms = Array.isArray(req.body?.selectedPlatforms)
        ? (req.body.selectedPlatforms as string[])
        : ['youtube_long', 'tiktok'];
      const facebookAspectRatio =
        req.body?.facebookAspectRatio === '9:16' ? '9:16' : '16:9';
      const shortCount = Math.min(5, Math.max(1, Number(req.body?.shortCount) || 3));
      const shortDurationSeconds = [30, 45, 60].includes(Number(req.body?.shortDurationSeconds))
        ? Number(req.body.shortDurationSeconds)
        : 45;
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const referenceHooks = Array.isArray(req.body?.referenceHooks)
        ? (req.body.referenceHooks as ReferenceHookInput[])
        : [];
      const mainClip = req.body?.mainClip as {
        mainTitle?: string;
        mainOpeningHook?: string;
        masterVisualStyle?: string;
        script?: Array<{ timestamp?: string; spokenText?: string }>;
      };

      if (!topic || !mainClip || !Array.isArray(mainClip.script)) {
        throw new RouteValidationError(400, 'ไม่พบข้อมูลคลิปหลักสำหรับสร้างคลิปสั้น');
      }

      const systemInstruction = buildSystemInstruction('tiktok', channelProfile, referenceHooks);
      const prompt = buildShortsPackPrompt({
        topic,
        durationMinutes,
        selectedPlatforms,
        facebookAspectRatio,
        shortCount,
        shortDurationSeconds,
        mainClip: {
          mainTitle: mainClip.mainTitle,
          mainOpeningHook: mainClip.mainOpeningHook,
          script: mainClip.script,
        },
      });

      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        SHORTS_PACK_JSON_SCHEMA,
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: GEMINI_THINKING_LEVELS.DETAILED,
          requestTimeoutMs: 150000,
          partLabel: 'สร้างชุดคลิปสั้นหลายแพลตฟอร์ม',
        }
      );
      return { body: { data: parsed }, meta };
    });
  });

  // 7. Endpoint สำหรับ "คิดใหม่เฉพาะส่วนนี้" ของคลิปสั้นแต่ละคลิปในโหมดหลายแพลตฟอร์ม
  app.post('/api/regenerate-short-section', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const section = typeof req.body?.section === 'string' ? req.body.section : '';
      const shortClip = req.body?.shortClip as {
        clipNumber?: number;
        title?: string;
        sourceTimestampRange?: string;
        targetDurationSeconds?: number;
      };
      const selectedPlatforms = Array.isArray(req.body?.selectedPlatforms)
        ? (req.body.selectedPlatforms as string[])
        : ['tiktok', 'youtube_shorts'];
      const facebookAspectRatio =
        req.body?.facebookAspectRatio === '9:16' ? '9:16' : '16:9';
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const referenceHooks = Array.isArray(req.body?.referenceHooks)
        ? (req.body.referenceHooks as ReferenceHookInput[])
        : [];

      if (!topic || !shortClip || !(section in SHORT_CLIP_SECTION_JSON_SCHEMAS)) {
        throw new RouteValidationError(400, 'ข้อมูลสำหรับคิดใหม่เฉพาะส่วนของคลิปสั้นไม่ครบถ้วน');
      }

      const systemInstruction = buildSystemInstruction('tiktok', channelProfile, referenceHooks);
      const prompt = buildRegenerateShortSectionPrompt({
        topic,
        section,
        shortClip,
        selectedPlatforms,
        facebookAspectRatio,
      });

      const shortPartThinking: AppThinkingLevel =
        section === 'script' || section === 'storyboard'
          ? GEMINI_THINKING_LEVELS.DETAILED
          : GEMINI_THINKING_LEVELS.GENERAL;
      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        SHORT_CLIP_SECTION_JSON_SCHEMAS[section],
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: shortPartThinking,
          requestTimeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
          partLabel: `คลิปสั้น #${shortClip.clipNumber}`,
        }
      );
      return { body: { section, data: parsed }, meta };
    });
  });

  // 8. Endpoint: สร้าง "สมุดตัวละคร + สมุดฉากและสไตล์ภาพ" (Video Bible) แนวคนจริงจากสตอรี่บอร์ด
  app.post('/api/generate-video-bible', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const storyboard = Array.isArray(req.body?.storyboard) ? req.body.storyboard : [];
      const shortClipsSummary = Array.isArray(req.body?.shortClipsSummary)
        ? req.body.shortClipsSummary
        : [];
      const existingLookStyle =
        typeof req.body?.lookStyle === 'string' && req.body.lookStyle.trim()
          ? req.body.lookStyle.trim()
          : DEFAULT_LIVE_ACTION_LOOK_STYLE;

      if (!topic || storyboard.length === 0) {
        throw new RouteValidationError(400, 'ไม่พบข้อมูลสตอรี่บอร์ดสำหรับสร้างสมุดตัวละคร');
      }

      const systemInstruction = buildVideoBibleSystemInstruction();
      const prompt = buildVideoBiblePrompt({
        topic,
        channelProfile,
        storyboard,
        shortClipsSummary,
        lookStyle: existingLookStyle,
      });

      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        VIDEO_BIBLE_JSON_SCHEMA,
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: GEMINI_THINKING_LEVELS.GENERAL,
          requestTimeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
          partLabel: 'สมุดตัวละคร & ฉาก',
        }
      );
      const data = parsed as {
        lookStyle?: string;
        characters?: Array<Record<string, unknown>>;
        locations?: Array<Record<string, unknown>>;
      };

      const normalized = {
        lookStyle: (data.lookStyle || existingLookStyle).trim(),
        characters: Array.isArray(data.characters) ? data.characters.slice(0, 3) : [],
        locations: Array.isArray(data.locations) ? data.locations : [],
        updatedAt: new Date().toISOString(),
      };

      return { body: { data: normalized }, meta };
    });
  });

  // 9. Endpoint: แปลงสตอรี่บอร์ดเป็นชุดพรอมต์วิดีโอ AI แบ่งช่วงละ 10 วินาที (แนวคนจริง)
  app.post('/api/generate-video-prompts', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const aspectRatio: '16:9' | '9:16' = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
      const sharedVisualPrompts = Boolean(req.body?.sharedVisualPrompts);
      const durationSeconds = Math.max(10, Number(req.body?.durationSeconds) || 60);
      const channelProfile = (req.body?.channelProfile ?? null) as ChannelProfileInput | null;
      const storyboard = Array.isArray(req.body?.storyboard) ? req.body.storyboard : [];
      const script = Array.isArray(req.body?.script) ? req.body.script : [];
      const videoBible = (req.body?.videoBible ?? null) as VideoBibleInput | null;

      if (!topic || storyboard.length === 0 || !videoBible) {
        throw new RouteValidationError(
          400,
          'ข้อมูลไม่ครบ กรุณาสร้างสมุดตัวละครและสตอรี่บอร์ดก่อนสร้างพรอมต์วิดีโอ'
        );
      }

      const systemInstruction = buildVideoPromptsSystemInstruction({
        durationSeconds,
        channelProfile,
      });
      const prompt = buildVideoPromptsPrompt({
        topic,
        aspectRatio,
        sharedVisualPrompts,
        durationSeconds,
        storyboard,
        script,
        videoBible,
      });

      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        VIDEO_PROMPTS_JSON_SCHEMA,
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: GEMINI_THINKING_LEVELS.DETAILED,
          requestTimeoutMs: 150000,
          partLabel: 'พรอมต์วิดีโอ 10 วิ',
        }
      );
      const raw = parsed as {
        narrationMode?: string;
        segments?: Array<Record<string, unknown>>;
      };

      const segments = Array.isArray(raw.segments)
        ? raw.segments.map((seg) =>
            hydrateSegmentWithVerbatimBible(seg, videoBible, aspectRatio, sharedVisualPrompts)
          )
        : [];

      const narrationMode =
        raw.narrationMode === 'on_camera' || raw.narrationMode === 'mixed'
          ? raw.narrationMode
          : 'voice_over';

      return {
        body: {
          data: {
            aspectRatio,
            sharedCenterCrop: Boolean(sharedVisualPrompts && aspectRatio === '9:16'),
            narrationMode,
            segments,
            generatedAt: new Date().toISOString(),
          },
        },
        meta,
      };
    });
  });

  // 10. Endpoint: คิดใหม่เฉพาะช่วง 10 วินาทีเดียว (Regenerate single video prompt segment)
  app.post('/api/regenerate-video-segment', async (req, res) => {
    await executeAiRoute(req, res, async (onStatus, modelPrefs) => {
      const topic = typeof req.body?.topic === 'string' ? req.body.topic.trim() : '';
      const aspectRatio: '16:9' | '9:16' = req.body?.aspectRatio === '9:16' ? '9:16' : '16:9';
      const sharedVisualPrompts = Boolean(req.body?.sharedVisualPrompts);
      const videoBible = (req.body?.videoBible ?? null) as VideoBibleInput | null;
      const segment = req.body?.segment as {
        segmentNumber?: number;
        timeRange?: string;
        sceneDurationSeconds?: number;
        audioAndDialogue?: string;
        voiceOverTextTh?: string;
        notesTh?: string;
        attemptCount?: number;
      };
      const prevEndFrame =
        typeof req.body?.prevEndFrame === 'string' ? req.body.prevEndFrame : '';
      const issueNote =
        typeof req.body?.issueNote === 'string'
          ? req.body.issueNote.trim()
          : typeof segment?.notesTh === 'string'
            ? segment.notesTh.trim()
            : '';

      if (!topic || !videoBible || !segment?.segmentNumber) {
        throw new RouteValidationError(400, 'ข้อมูลไม่ครบสำหรับคิดใหม่เฉพาะช่วงนี้');
      }

      const systemInstruction = buildRegenerateVideoSegmentSystemInstruction(segment);
      const prompt = buildRegenerateVideoSegmentPrompt({
        topic,
        aspectRatio,
        videoBible,
        segment,
        prevEndFrame,
        issueNote,
      });

      const { parsed, meta } = await generateJsonWithFallbackAndRetry(
        prompt,
        VIDEO_SEGMENT_JSON_SCHEMA,
        systemInstruction,
        modelPrefs,
        onStatus,
        {
          thinkingLevel: GEMINI_THINKING_LEVELS.GENERAL,
          requestTimeoutMs: GEMINI_REQUEST_TIMEOUT_MS,
          partLabel: `พรอมต์วิดีโอช่วง ${segment.segmentNumber}`,
        }
      );

      const hydrated = hydrateSegmentWithVerbatimBible(
        {
          ...(parsed as Record<string, unknown>),
          segmentNumber: segment.segmentNumber,
          timeRange: segment.timeRange,
          status: 'pending',
          notesTh: typeof segment.notesTh === 'string' ? segment.notesTh : '',
          attemptCount: typeof segment.attemptCount === 'number' ? segment.attemptCount : 0,
        },
        videoBible,
        aspectRatio,
        sharedVisualPrompts
      );

      return { body: { data: hydrated }, meta };
    });
  });

  // Static / Vite middleware
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  const server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`Hook Master server running on http://localhost:${PORT}`);
  });
  // ป้องกัน Node HTTP server ตัดการเชื่อมต่อระหว่างลองใหม่ / สลับโมเดลสำรอง
  server.requestTimeout = 0;
  server.headersTimeout = 0;
  server.keepAliveTimeout = 65000;
}

startServer();
