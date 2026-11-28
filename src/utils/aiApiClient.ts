import { IS_STATIC_HOSTING } from '../config/runtimeMode';
import type { ModelPreferences, UnavailableModelInfo } from '../types';

export interface AiStatusEvent {
  type: 'status';
  phase: 'calling' | 'retrying' | 'fallback' | 'model_not_found';
  model: string;
  fromModel?: string;
  attempt?: number;
  maxRetries?: number;
  waitSeconds?: number;
  message: string;
}

export interface AiResultMeta {
  modelUsed: string;
  primaryModel: string;
  usedFallback: boolean;
  unavailableModels: UnavailableModelInfo[];
}

export interface CallAiOptions {
  modelPreferences?: ModelPreferences;
  onStatus?: (message: string, event?: AiStatusEvent) => void;
  onFallbackUsed?: (meta: AiResultMeta) => void;
  onUnavailableModels?: (models: UnavailableModelInfo[]) => void;
}

function sanitizeFriendlyThaiError(rawMessage: string): string {
  const trimmed = rawMessage.trim();
  if (!trimmed) {
    return 'เกิดข้อผิดพลาดในการเชื่อมต่อ AI กรุณากดปุ่ม "ลองใหม่" อีกครั้ง';
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
    return 'ระบบ AI ไม่สามารถตอบกลับได้ชั่วคราว กรุณากดปุ่ม "ลองใหม่" อีกครั้ง';
  }
  return trimmed;
}

export async function callAiEndpoint<TData = unknown>(
  url: string,
  payload: Record<string, unknown>,
  options: CallAiOptions = {}
): Promise<{ data: TData; meta?: AiResultMeta; section?: string }> {
  if (IS_STATIC_HOSTING) {
    throw new Error(
      'เวอร์ชันเว็บ Static นี้ใช้โหมด "Gemini แอพ (คัดลอกไปวาง)" เท่านั้น ไม่มีการเรียกเซิร์ฟเวอร์หรือ API'
    );
  }

  const body = JSON.stringify({
    ...payload,
    modelPreferences: options.modelPreferences,
  });

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-stream-status': '1',
    },
    body,
  });

  const contentType = response.headers.get('content-type') || '';

  // กรณีเซิร์ฟเวอร์ตอบกลับเป็น JSON ปกติ (เช่น error ก่อน stream หรือ proxy)
  if (!response.body || contentType.includes('application/json')) {
    const json = (await response.json().catch(() => null)) as {
      data?: TData;
      section?: string;
      meta?: AiResultMeta;
      error?: string;
      unavailableModels?: UnavailableModelInfo[];
    } | null;

    if (json?.unavailableModels?.length) {
      options.onUnavailableModels?.(json.unavailableModels);
    }
    if (json?.meta?.unavailableModels?.length) {
      options.onUnavailableModels?.(json.meta.unavailableModels);
    }

    if (!response.ok || !json || json.error || json.data === undefined) {
      throw new Error(
        sanitizeFriendlyThaiError(
          json?.error || 'ไม่สามารถสร้างผลลัพธ์ได้ในขณะนี้ กรุณากด "ลองใหม่" อีกครั้ง'
        )
      );
    }

    if (json.meta?.usedFallback) {
      options.onFallbackUsed?.(json.meta);
    }
    return { data: json.data, meta: json.meta, section: json.section };
  }

  // อ่าน NDJSON stream เพื่ออัปเดตสถานะลองใหม่ / สลับโมเดลสำรองแบบเรียลไทม์
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let finalResult: { data: TData; meta?: AiResultMeta; section?: string } | null = null;
  let streamError: string | null = null;

  const processLine = (line: string) => {
    const trimmed = line.trim();
    if (!trimmed) return;
    try {
      const event = JSON.parse(trimmed) as
        | AiStatusEvent
        | {
            type: 'result';
            data: TData;
            section?: string;
            meta?: AiResultMeta;
          }
        | {
            type: 'error';
            status?: number;
            error?: string;
            unavailableModels?: UnavailableModelInfo[];
          };

      if (event.type === 'status') {
        options.onStatus?.(event.message, event);
      } else if (event.type === 'result') {
        if (event.meta?.unavailableModels?.length) {
          options.onUnavailableModels?.(event.meta.unavailableModels);
        }
        if (event.meta?.usedFallback) {
          options.onFallbackUsed?.(event.meta);
        }
        finalResult = {
          data: event.data,
          meta: event.meta,
          section: event.section,
        };
      } else if (event.type === 'error') {
        if (event.unavailableModels?.length) {
          options.onUnavailableModels?.(event.unavailableModels);
        }
        streamError = sanitizeFriendlyThaiError(
          event.error || 'ไม่สามารถสร้างผลลัพธ์ได้ในขณะนี้ กรุณากด "ลองใหม่" อีกครั้ง'
        );
      }
    } catch {
      // ข้ามบรรทัดที่ parse ไม่ได้
    }
  };

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() ?? '';
    for (const line of lines) {
      processLine(line);
    }
  }

  if (buffer.trim()) {
    processLine(buffer);
  }

  if (streamError) {
    throw new Error(streamError);
  }

  if (!finalResult) {
    throw new Error('การเชื่อมต่อถูกตัดก่อนได้รับผลลัพธ์ครบถ้วน กรุณากดปุ่ม "ลองใหม่" อีกครั้ง');
  }

  return finalResult;
}
