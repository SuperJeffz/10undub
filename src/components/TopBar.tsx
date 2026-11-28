import type { GoogleAccountState } from '../types';
import { LogOut } from 'lucide-react';

export type ActivePage =
  | 'compose'
  | 'results'
  | 'hook-checker'
  | 'topic-bank'
  | 'hook-library'
  | 'channel-profile'
  | 'history'
  | 'settings';

interface TopBarProps {
  activePage: ActivePage;
  hasActiveResult: boolean;
  historyCount: number;
  winningHooksCount: number;
  account: GoogleAccountState;
  isConnectingGoogle: boolean;
  onNavigate: (page: ActivePage) => void;
  onConnectGoogle: () => void;
  onDisconnectGoogle: () => void;
}

export function TopBar({
  activePage,
  hasActiveResult,
  historyCount,
  winningHooksCount,
  account,
  isConnectingGoogle,
  onNavigate,
  onConnectGoogle,
  onDisconnectGoogle,
}: TopBarProps) {
  const navLinkClass = (isActive: boolean) =>
    `text-xs sm:text-sm font-medium whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
      isActive
        ? 'text-amber-400 border-amber-400'
        : 'text-slate-400 border-transparent hover:text-slate-100'
    }`;

  return (
    <header className="sticky top-0 z-30 bg-[#0B0E14]/90 backdrop-blur-md border-b border-slate-800/80">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4 sm:gap-6">
        {/* Zone 1: Brand Wordmark (Single text element) */}
        <button
          type="button"
          onClick={() => onNavigate('compose')}
          className="text-lg sm:text-xl font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0 cursor-pointer hover:text-amber-400 transition-colors"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Hook Master
        </button>

        {/* Zone 2: Clean Single-Line Navigation Links */}
        <nav className="flex items-center gap-3.5 sm:gap-5 overflow-x-auto no-scrollbar">
          <button
            type="button"
            onClick={() => onNavigate('compose')}
            className={navLinkClass(activePage === 'compose')}
          >
            สร้างใหม่
          </button>
          {hasActiveResult && (
            <button
              type="button"
              onClick={() => onNavigate('results')}
              className={navLinkClass(activePage === 'results')}
            >
              ผลงานล่าสุด
            </button>
          )}
          <button
            type="button"
            onClick={() => onNavigate('hook-checker')}
            className={navLinkClass(activePage === 'hook-checker')}
          >
            เช็ก Hook
          </button>
          <button
            type="button"
            onClick={() => onNavigate('topic-bank')}
            className={navLinkClass(activePage === 'topic-bank')}
          >
            คลังหัวข้อ
          </button>
          <button
            type="button"
            onClick={() => onNavigate('hook-library')}
            className={navLinkClass(activePage === 'hook-library')}
          >
            คลัง Hook{winningHooksCount > 0 ? ` (${winningHooksCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('channel-profile')}
            className={navLinkClass(activePage === 'channel-profile')}
          >
            สไตล์ช่อง
          </button>
          <button
            type="button"
            onClick={() => onNavigate('history')}
            className={navLinkClass(activePage === 'history')}
          >
            ประวัติ{historyCount > 0 ? ` (${historyCount})` : ''}
          </button>
          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className={navLinkClass(activePage === 'settings')}
          >
            ตั้งค่า
          </button>
        </nav>

        {/* Zone 3: Single Primary Google Account Action */}
        <div className="flex items-center shrink-0">
          {account.isConnected ? (
            <div className="flex items-center gap-2">
              <span className="hidden xl:inline text-xs text-slate-300 max-w-[140px] truncate">
                {account.email || account.displayName || 'เชื่อมต่อ Drive แล้ว'}
              </span>
              <button
                type="button"
                onClick={onDisconnectGoogle}
                title="ออกจากระบบ Google"
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-300 bg-[#131722] border border-slate-700/80 rounded-lg hover:bg-slate-800 hover:text-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5 text-slate-400" />
                <span>ออก</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={onConnectGoogle}
              disabled={isConnectingGoogle}
              className="gsi-material-button"
            >
              <div className="gsi-material-button-content-wrapper">
                <div className="gsi-material-button-icon">
                  <svg
                    version="1.1"
                    xmlns="http://www.w3.org/2000/svg"
                    viewBox="0 0 48 48"
                    style={{ display: 'block' }}
                  >
                    <path
                      fill="#EA4335"
                      d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
                    />
                    <path
                      fill="#4285F4"
                      d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
                    />
                    <path
                      fill="#34A853"
                      d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
                    />
                    <path fill="none" d="M0 0h48v48H0z" />
                  </svg>
                </div>
                <span className="hidden sm:inline">
                  {isConnectingGoogle ? 'กำลังเชื่อมต่อ...' : 'เชื่อมต่อ Drive'}
                </span>
                <span className="sm:hidden">
                  {isConnectingGoogle ? 'รอ...' : 'Google'}
                </span>
              </div>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
