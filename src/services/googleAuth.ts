import { initializeApp, getApps } from 'firebase/app';
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signOut,
  type User,
} from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { GoogleAccountState } from '../types';

export const DRIVE_FILE_SCOPE = 'https://www.googleapis.com/auth/drive.file';

// ประกาศ Type สำหรับ Google Identity Services (GIS)
interface GisTokenResponse {
  access_token?: string;
  error?: string;
  error_description?: string;
  expires_in?: number;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: GisTokenResponse) => void;
            error_callback?: (error: { type: string; message?: string }) => void;
          }) => GisTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

// เริ่มต้น Firebase App สำหรับโหมดเข้าสู่ระบบมาตรฐานของแอพ
const app = getApps().length > 0 ? getApps()[0] : initializeApp(firebaseConfig);
const auth = getAuth(app);

const googleProvider = new GoogleAuthProvider();
googleProvider.addScope(DRIVE_FILE_SCOPE);

// เก็บ Access Token ไว้ในหน่วยความจำเท่านั้น (ห้ามเก็บใน localStorage หรือ sessionStorage)
let cachedAccessToken: string | null = null;
let cachedAuthMode: 'built-in' | 'custom-gis' | null = null;
let tokenExpiresAt = 0;
let isSigningIn = false;

export function getInMemoryAccessToken(): string | null {
  if (!cachedAccessToken) return null;
  if (tokenExpiresAt > 0 && Date.now() >= tokenExpiresAt) {
    cachedAccessToken = null;
    return null;
  }
  return cachedAccessToken;
}

export function clearInMemoryToken() {
  cachedAccessToken = null;
  cachedAuthMode = null;
  tokenExpiresAt = 0;
}

// ติดตามสถานะการเข้าสู่ระบบของ Firebase Auth
export function subscribeAuthState(
  onStateChange: (state: GoogleAccountState) => void
): () => void {
  return onAuthStateChanged(auth, (user: User | null) => {
    if (user && cachedAccessToken && cachedAuthMode === 'built-in') {
      onStateChange({
        isConnected: true,
        authMode: 'built-in',
        displayName: user.displayName ?? undefined,
        email: user.email ?? undefined,
      });
    } else if (cachedAccessToken && cachedAuthMode === 'custom-gis') {
      onStateChange({
        isConnected: true,
        authMode: 'custom-gis',
        displayName: 'บัญชี Google (Custom Client ID)',
      });
    } else if (!isSigningIn) {
      if (!user) {
        clearInMemoryToken();
      }
      onStateChange({
        isConnected: false,
        authMode: null,
      });
    }
  });
}

// ขอ Token ผ่าน Google Identity Services (GIS) เมื่อผู้ใช้ระบุ Custom Client ID ในหน้าตั้งค่า
function requestGisToken(clientId: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(
        new Error(
          'กำลังโหลดสคริปต์ Google Identity Services อยู่ หรือถูกบล็อกโดยเบราว์เซอร์ กรุณาลองรีเฟรชหน้าแล้วกดใหม่อีกครั้ง'
        )
      );
      return;
    }

    try {
      const client = oauth2.initTokenClient({
        client_id: clientId.trim(),
        scope: DRIVE_FILE_SCOPE,
        callback: (response: GisTokenResponse) => {
          if (response.error || !response.access_token) {
            reject(
              new Error(
                response.error_description ||
                  response.error ||
                  'ไม่ได้รับสิทธิ์เข้าถึง Google Drive'
              )
            );
            return;
          }
          const expiresInMs = (response.expires_in ?? 3500) * 1000;
          cachedAccessToken = response.access_token;
          cachedAuthMode = 'custom-gis';
          tokenExpiresAt = Date.now() + expiresInMs - 60_000;
          resolve(response.access_token);
        },
        error_callback: (err) => {
          reject(
            new Error(
              err.message ||
                'การเปิดหน้าต่างล็อกอิน Google ถูกยกเลิกหรือถูกบล็อก (Popup blocked)'
            )
          );
        },
      });

      client.requestAccessToken({ prompt: 'consent' });
    } catch (err) {
      reject(
        err instanceof Error
          ? err
          : new Error('ไม่สามารถเริ่มต้น Google Identity Services ได้ โปรดตรวจสอบ Client ID')
      );
    }
  });
}

// เข้าสู่ระบบและรับ Access Token (เลือกอัตโนมัติระหว่าง Custom Client ID กับระบบมาตรฐานของแอพ)
export async function connectGoogleDrive(
  customClientId?: string
): Promise<{ accessToken: string; account: GoogleAccountState }> {
  const trimmedClientId = customClientId?.trim() ?? '';

  if (trimmedClientId) {
    isSigningIn = true;
    try {
      const accessToken = await requestGisToken(trimmedClientId);
      const account: GoogleAccountState = {
        isConnected: true,
        authMode: 'custom-gis',
        displayName: 'บัญชี Google (Custom Client ID)',
      };
      return { accessToken, account };
    } finally {
      isSigningIn = false;
    }
  }

  // โหมดมาตรฐาน: ใช้ Firebase Auth + Google OAuth ที่ผูกกับแอพ
  isSigningIn = true;
  try {
    const result = await signInWithPopup(auth, googleProvider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error('ไม่ได้รับ Access Token จาก Google กรุณาลองใหม่อีกครั้ง');
    }
    cachedAccessToken = credential.accessToken;
    cachedAuthMode = 'built-in';
    tokenExpiresAt = Date.now() + 50 * 60 * 1000;

    const account: GoogleAccountState = {
      isConnected: true,
      authMode: 'built-in',
      displayName: result.user.displayName ?? undefined,
      email: result.user.email ?? undefined,
    };
    return { accessToken: cachedAccessToken, account };
  } finally {
    isSigningIn = false;
  }
}

export async function disconnectGoogleDrive(): Promise<void> {
  const token = cachedAccessToken;
  const mode = cachedAuthMode;
  clearInMemoryToken();

  if (mode === 'custom-gis' && token && window.google?.accounts?.oauth2?.revoke) {
    window.google.accounts.oauth2.revoke(token);
  }
  if (auth.currentUser) {
    await signOut(auth);
  }
}
