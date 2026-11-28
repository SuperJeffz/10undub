// ยูทิลิตี้ส่งออก/นำเข้าข้อมูลทั้งหมดใน localStorage ของ Hook Master สำหรับย้ายลิงก์หรือสำรองข้อมูล

export const HOOK_MASTER_BACKUP_KEYS = [
  'hookmaster_settings_v1',
  'hookmaster_gemini_granularity_v1',
  'hookmaster_history_v1',
  'hookmaster_channel_profiles_v1',
  'hookmaster_active_channel_id_v1',
  'hookmaster_topic_bank_v1',
  'hookmaster_winning_hooks_v1',
  'hookmaster_video_round_v1',
] as const;

type BackupKey = (typeof HOOK_MASTER_BACKUP_KEYS)[number];

const JSON_ARRAY_KEYS = new Set<BackupKey>([
  'hookmaster_history_v1',
  'hookmaster_channel_profiles_v1',
  'hookmaster_topic_bank_v1',
  'hookmaster_winning_hooks_v1',
]);

const JSON_OBJECT_KEYS = new Set<BackupKey>([
  'hookmaster_settings_v1',
  'hookmaster_video_round_v1',
]);

const PLAIN_STRING_KEYS = new Set<BackupKey>([
  'hookmaster_gemini_granularity_v1',
  'hookmaster_active_channel_id_v1',
]);

export interface HookMasterBackupPayload {
  app: 'Hook Master';
  schemaVersion: 1;
  exportedAt: string;
  origin: string;
  data: Partial<Record<BackupKey, unknown>>;
}

export function exportAllAppDataJson(): string {
  const data: Partial<Record<BackupKey, unknown>> = {};

  for (const key of HOOK_MASTER_BACKUP_KEYS) {
    try {
      const raw = localStorage.getItem(key);
      if (raw === null) continue;
      if (PLAIN_STRING_KEYS.has(key)) {
        data[key] = raw;
      } else {
        try {
          data[key] = JSON.parse(raw);
        } catch {
          data[key] = raw;
        }
      }
    } catch {
      // ข้ามคีย์ที่อ่านไม่ได้
    }
  }

  const payload: HookMasterBackupPayload = {
    app: 'Hook Master',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    origin: typeof window !== 'undefined' ? window.location.origin : '',
    data,
  };

  return JSON.stringify(payload, null, 2);
}

export function downloadAllAppDataBackup(): void {
  const json = exportAllAppDataJson();
  const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const datePart = new Date().toISOString().slice(0, 10);
  const a = document.createElement('a');
  a.href = url;
  a.download = `hook-master-backup-${datePart}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function importAllAppDataJson(
  rawJson: string
): { ok: true; restoredKeys: number; summaryTh: string } | { ok: false; errorTh: string } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      errorTh: 'ไฟล์ที่เลือกไม่ใช่รูปแบบ JSON ที่ถูกต้อง กรุณาเลือกไฟล์สำรองจาก Hook Master (.json)',
    };
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return {
      ok: false,
      errorTh: 'โครงสร้างไฟล์สำรองไม่ถูกต้อง',
    };
  }

  const obj = parsed as Record<string, unknown>;
  const dataSource =
    obj.data && typeof obj.data === 'object' && !Array.isArray(obj.data)
      ? (obj.data as Record<string, unknown>)
      : obj;

  const validEntries: Array<[BackupKey, unknown]> = [];
  for (const key of HOOK_MASTER_BACKUP_KEYS) {
    if (!(key in dataSource)) continue;
    const val = dataSource[key];
    if (val === undefined || val === null) continue;

    if (JSON_ARRAY_KEYS.has(key) && !Array.isArray(val)) {
      continue;
    }
    if (JSON_OBJECT_KEYS.has(key) && (typeof val !== 'object' || Array.isArray(val))) {
      continue;
    }
    if (PLAIN_STRING_KEYS.has(key) && typeof val !== 'string') {
      continue;
    }
    validEntries.push([key, val]);
  }

  if (validEntries.length === 0) {
    return {
      ok: false,
      errorTh: 'ไม่พบข้อมูลของ Hook Master ในไฟล์นี้ (ตรวจสอบว่าเลือกไฟล์สำรองถูกต้อง)',
    };
  }

  let restoredKeys = 0;
  try {
    for (const [key, val] of validEntries) {
      if (PLAIN_STRING_KEYS.has(key)) {
        localStorage.setItem(key, String(val));
      } else {
        localStorage.setItem(key, JSON.stringify(val));
      }
      restoredKeys += 1;
    }
  } catch {
    return {
      ok: false,
      errorTh:
        'ไม่สามารถเขียนข้อมูลลงเบราว์เซอร์ได้ (พื้นที่ localStorage อาจเต็มหรือถูกบล็อก) กรุณาลองลบงานเก่าออกบางส่วน',
    };
  }

  const dataMap = Object.fromEntries(validEntries) as Partial<Record<BackupKey, unknown>>;
  const historyCount = Array.isArray(dataMap.hookmaster_history_v1)
    ? dataMap.hookmaster_history_v1.length
    : 0;
  const profilesCount = Array.isArray(dataMap.hookmaster_channel_profiles_v1)
    ? dataMap.hookmaster_channel_profiles_v1.length
    : 0;
  const topicsCount = Array.isArray(dataMap.hookmaster_topic_bank_v1)
    ? dataMap.hookmaster_topic_bank_v1.length
    : 0;
  const hooksCount = Array.isArray(dataMap.hookmaster_winning_hooks_v1)
    ? dataMap.hookmaster_winning_hooks_v1.length
    : 0;

  const parts: string[] = [];
  if (historyCount > 0) parts.push(`ประวัติงาน ${historyCount} ชิ้น`);
  if (profilesCount > 0) parts.push(`โปรไฟล์ช่อง ${profilesCount} ช่อง`);
  if (topicsCount > 0) parts.push(`คลังหัวข้อ ${topicsCount} เรื่อง`);
  if (hooksCount > 0) parts.push(`คลัง Hook ${hooksCount} รายการ`);

  const summaryTh =
    parts.length > 0
      ? `นำเข้าข้อมูลสำเร็จ (${parts.join(', ')})`
      : `นำเข้าการตั้งค่าเรียบร้อยแล้ว (${restoredKeys} รายการ)`;

  return { ok: true, restoredKeys, summaryTh };
}
