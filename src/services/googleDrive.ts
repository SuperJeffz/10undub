import type { DriveSaveInfo, GeneratedContent, PlatformId } from '../types';
import { buildExportHtml, formatThaiDate } from '../utils/exportFormatter';

const DRIVE_FILES_API = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_API = 'https://www.googleapis.com/upload/drive/v3/files';

function escapeDriveQueryValue(val: string): string {
  return val.replace(/\\/g, '\\\\').replace(/'/g, "\\'");
}

async function parseDriveError(res: Response, fallbackMsg: string): Promise<Error> {
  try {
    const body = await res.json();
    const apiMsg = body?.error?.message || '';
    if (res.status === 401) {
      return new Error('สิทธิ์การเข้าถึง Google Drive หมดอายุ กรุณาเชื่อมต่อบัญชี Google ใหม่อีกครั้ง');
    }
    if (res.status === 403) {
      if (apiMsg.toLowerCase().includes('has not been used') || apiMsg.toLowerCase().includes('disabled')) {
        return new Error(
          'โปรเจกต์ Google Cloud ของคุณยังไม่ได้เปิดใช้งาน Google Drive API กรุณาเปิดใช้งานใน APIs & Services → Library'
        );
      }
      return new Error(`ไม่มีสิทธิ์เขียนไฟล์ลง Google Drive (${apiMsg || '403 Forbidden'})`);
    }
    return new Error(apiMsg || fallbackMsg);
  } catch {
    return new Error(`${fallbackMsg} (HTTP ${res.status})`);
  }
}

// ค้นหาโฟลเดอร์ตามชื่อ ถ้ายังไม่มีให้สร้างใหม่
async function findOrCreateFolder(accessToken: string, folderName: string): Promise<string> {
  const cleanName = folderName.trim() || 'Hook Master Scripts';
  const query = `name = '${escapeDriveQueryValue(cleanName)}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`;
  const searchUrl = `${DRIVE_FILES_API}?q=${encodeURIComponent(query)}&fields=files(id,name)&spaces=drive`;

  const searchRes = await fetch(searchUrl, {
    headers: {
      Authorization: `Bearer ${accessToken}`,
    },
  });

  if (!searchRes.ok) {
    throw await parseDriveError(searchRes, 'ไม่สามารถค้นหาโฟลเดอร์ใน Google Drive ได้');
  }

  const searchData = (await searchRes.json()) as { files?: Array<{ id: string; name: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  // สร้างโฟลเดอร์ใหม่
  const createRes = await fetch(DRIVE_FILES_API, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name: cleanName,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });

  if (!createRes.ok) {
    throw await parseDriveError(createRes, 'ไม่สามารถสร้างโฟลเดอร์ใน Google Drive ได้');
  }

  const created = (await createRes.json()) as { id: string };
  return created.id;
}

// อัปโหลดเนื้อหา HTML แบบ multipart โดยแปลงเป็น Google Doc อัตโนมัติ
export async function saveProjectToDrive(
  accessToken: string,
  folderName: string,
  topic: string,
  durationMinutes: number,
  createdAt: string,
  content: GeneratedContent,
  platformId?: PlatformId,
  channelProfileName?: string,
  multiPlatform?: import('../types').MultiPlatformData
): Promise<DriveSaveInfo> {
  const cleanFolderName = folderName.trim() || 'Hook Master Scripts';
  const folderId = await findOrCreateFolder(accessToken, cleanFolderName);

  const dateStr = formatThaiDate(createdAt);
  const fileName = `${topic.trim()} – สคริป+สตอรี่บอร์ด – ${dateStr}`;
  const htmlContent = buildExportHtml(
    topic,
    durationMinutes,
    createdAt,
    content,
    platformId,
    channelProfileName,
    multiPlatform
  );

  const metadata = {
    name: fileName,
    mimeType: 'application/vnd.google-apps.document',
    parents: [folderId],
  };

  const boundary = `hook_master_boundary_${Date.now()}`;
  const multipartBody = [
    `--${boundary}`,
    'Content-Type: application/json; charset=UTF-8',
    '',
    JSON.stringify(metadata),
    `--${boundary}`,
    'Content-Type: text/html; charset=UTF-8',
    '',
    htmlContent,
    `--${boundary}--`,
  ].join('\r\n');

  const uploadRes = await fetch(
    `${DRIVE_UPLOAD_API}?uploadType=multipart&fields=id,name,webViewLink`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    }
  );

  if (!uploadRes.ok) {
    throw await parseDriveError(uploadRes, 'ไม่สามารถอัปโหลดเอกสารไปยัง Google Drive ได้');
  }

  const uploaded = (await uploadRes.json()) as {
    id: string;
    name: string;
    webViewLink?: string;
  };

  return {
    fileId: uploaded.id,
    fileName: uploaded.name,
    fileUrl: uploaded.webViewLink || `https://docs.google.com/document/d/${uploaded.id}/edit`,
    folderId,
    folderName: cleanFolderName,
    folderUrl: `https://drive.google.com/drive/folders/${folderId}`,
    savedAt: new Date().toISOString(),
  };
}
