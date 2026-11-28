import { useState } from 'react';
import { ExternalLink, FileText, Search, Trash2 } from 'lucide-react';
import { getPlatformConfig, type SavedProject } from '../types';
import { formatDurationLabel, formatThaiDate } from '../utils/exportFormatter';

interface HistoryViewProps {
  history: SavedProject[];
  onSelectProject: (project: SavedProject) => void;
  onDeleteProject: (id: string) => void;
  onCreateNew: () => void;
}

export function HistoryView({
  history,
  onSelectProject,
  onDeleteProject,
  onCreateNew,
}: HistoryViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filtered = history.filter((item) =>
    item.topic.toLowerCase().includes(searchQuery.trim().toLowerCase())
  );

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1
            className="text-2xl font-bold text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            ประวัติงานที่เคยสร้าง
          </h1>
          <p className="text-sm text-slate-400 mt-1 tabular-nums">
            บันทึกไว้ในเบราว์เซอร์ทั้งหมด {history.length} รายการ
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
        >
          สร้างงานใหม่
        </button>
      </div>

      {history.length === 0 ? (
        <div className="bg-[#131722] border border-slate-800 rounded-xl p-10 text-center space-y-4">
          <FileText className="w-8 h-8 text-slate-500 mx-auto" />
          <div>
            <h2 className="text-base font-semibold text-slate-200">ยังไม่มีประวัติการสร้างงาน</h2>
            <p className="text-sm text-slate-400 mt-1">
              เมื่อคุณคิดสคริปต์และสตอรี่บอร์ด ระบบจะบันทึกประวัติไว้ที่นี่ให้เปิดดูย้อนหลังได้ทันที
            </p>
          </div>
          <button
            type="button"
            onClick={onCreateNew}
            className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] text-sm font-semibold rounded-lg transition-colors cursor-pointer"
          >
            เริ่มสร้างเรื่องแรก
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="ค้นหาตามหัวข้อคลิป..."
              className="w-full bg-[#131722] border border-slate-800 rounded-lg pl-10 pr-4 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          {filtered.length === 0 ? (
            <div className="bg-[#131722] border border-slate-800 rounded-xl p-8 text-center text-sm text-slate-400">
              ไม่พบงานที่ตรงกับคำค้นหา “{searchQuery}”
            </div>
          ) : (
            <div className="bg-[#131722] border border-slate-800 rounded-xl divide-y divide-slate-800/80">
              {filtered.map((item) => {
                const mp = item.multiPlatform;
                const pCfg = getPlatformConfig(item.platform, mp?.facebookAspectRatio);
                const platformLabelText = mp
                  ? mp.selectedPlatforms
                      .map((id) => getPlatformConfig(id, mp.facebookAspectRatio).shortLabel)
                      .join(' + ')
                  : pCfg.label;
                return (
                  <div
                    key={item.id}
                    className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 hover:bg-[#1A202E]/50 transition-colors"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectProject(item)}
                      className="text-left flex-1 min-w-0 cursor-pointer group"
                    >
                      <h3 className="text-base font-semibold text-slate-100 group-hover:text-amber-300 transition-colors truncate">
                        {item.topic}
                      </h3>
                      <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                        <span className="text-amber-300">{platformLabelText}</span>
                        {mp && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>
                              คลิปหลัก + สั้น {mp.shortClips.length} คลิป ({mp.shortDurationSeconds} วิ)
                            </span>
                          </>
                        )}
                        {item.channelProfileName && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span>{item.channelProfileName}</span>
                          </>
                        )}
                        <span aria-hidden="true">·</span>
                        <span>{formatDurationLabel(item.durationMinutes)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{item.content.totalEstimatedWords} คำ</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatThaiDate(item.createdAt)}</span>
                        {item.content.abTestPair && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-sky-400">จับคู่ A/B แล้ว</span>
                          </>
                        )}
                        {(item.content.videoPromptPack ||
                          mp?.shortClips.some((c) => Boolean(c.videoPromptPack))) && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-300">มีพรอมต์วิดีโอ 10 วิ</span>
                          </>
                        )}
                        {item.driveInfo && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-emerald-400">บันทึก Google Docs แล้ว</span>
                          </>
                        )}
                      </div>
                    </button>

                    <div className="flex items-center gap-2 shrink-0">
                      {item.driveInfo && (
                        <a
                          href={item.driveInfo.fileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#0B0E14] border border-slate-700 text-slate-200 rounded-lg hover:bg-slate-800 whitespace-nowrap"
                        >
                          <ExternalLink className="w-3.5 h-3.5 text-emerald-400" />
                          <span>Google Docs</span>
                        </a>
                      )}

                      {confirmDeleteId === item.id ? (
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProject(item.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium bg-red-500/20 border border-red-500/40 text-red-200 rounded-lg hover:bg-red-500/30 cursor-pointer whitespace-nowrap"
                          >
                            ยืนยันลบ
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer whitespace-nowrap"
                          >
                            ยกเลิก
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(item.id)}
                          title="ลบรายการนี้"
                          className="p-2 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-800 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
