import { useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, ThumbsUp, Trash2 } from 'lucide-react';
import {
  getPlatformConfig,
  PLATFORMS,
  type PlatformId,
  type WinningHookItem,
} from '../types';
import { formatThaiDate } from '../utils/exportFormatter';

interface HookLibraryViewProps {
  hooks: WinningHookItem[];
  defaultPlatform: PlatformId;
  onAddOrUpdateHook: (item: WinningHookItem) => void;
  onDeleteHook: (id: string) => void;
}

export function HookLibraryView({
  hooks,
  defaultPlatform,
  onAddOrUpdateHook,
  onDeleteHook,
}: HookLibraryViewProps) {
  const [platformFilter, setPlatformFilter] = useState<'all' | PlatformId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isEditing, setIsEditing] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [hookText, setHookText] = useState('');
  const [technique, setTechnique] = useState('');
  const [platform, setPlatform] = useState<PlatformId>(defaultPlatform);
  const [topic, setTopic] = useState('');
  const [metricsNote, setMetricsNote] = useState('');

  const openCreate = () => {
    setEditingId(null);
    setHookText('');
    setTechnique('Curiosity Gap');
    setPlatform(defaultPlatform);
    setTopic('');
    setMetricsNote('');
    setIsEditing(true);
  };

  const openEdit = (item: WinningHookItem) => {
    setEditingId(item.id);
    setHookText(item.hookText);
    setTechnique(item.technique);
    setPlatform(item.platform);
    setTopic(item.topic);
    setMetricsNote(item.metricsNote);
    setIsEditing(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!hookText.trim()) return;

    const existing = editingId ? hooks.find((h) => h.id === editingId) : null;
    onAddOrUpdateHook({
      id: editingId || `wh_${Date.now()}`,
      hookText: hookText.trim(),
      technique: technique.trim() || 'กำหนดเอง',
      platform,
      topic: topic.trim() || 'ผลงานจริงของช่อง',
      metricsNote: metricsNote.trim(),
      source: existing?.source ?? 'manual',
      createdAt: existing?.createdAt ?? new Date().toISOString(),
    });
    setIsEditing(false);
  };

  const filtered = hooks.filter((h) => {
    const matchPlatform = platformFilter === 'all' || h.platform === platformFilter;
    const q = searchQuery.trim().toLowerCase();
    const matchQuery =
      !q ||
      h.hookText.toLowerCase().includes(q) ||
      h.topic.toLowerCase().includes(q) ||
      h.technique.toLowerCase().includes(q);
    return matchPlatform && matchQuery;
  });

  return (
    <section className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-bold text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            คลัง Hook ที่เวิร์ก
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            ทุกครั้งที่สร้างงานใหม่ ระบบจะดึง Hook ที่ชอบ 3-5 อันล่าสุดที่ตรงแพลตฟอร์มไปให้ AI เรียนรู้รสนิยมโดยไม่ลอกประโยคเดิม
          </p>
        </div>

        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap shrink-0 self-start"
        >
          <Plus className="w-4 h-4" />
          <span>เพิ่ม Hook ที่เคยเวิร์ก</span>
        </button>
      </div>

      {isEditing && (
        <form
          onSubmit={handleSubmit}
          className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-7 space-y-4"
        >
          <h2 className="text-base font-semibold text-slate-100">
            {editingId ? 'แก้ไข Hook ในคลัง' : 'เพิ่ม Hook ที่เคยเวิร์กจริงของช่อง'}
          </h2>

          <div>
            <label htmlFor="wh-text" className="block text-sm font-medium text-slate-200 mb-1.5">
              ประโยค Hook *
            </label>
            <textarea
              id="wh-text"
              rows={2}
              required
              value={hookText}
              onChange={(e) => setHookText(e.target.value)}
              placeholder="เช่น อย่าเพิ่งปิดไฟนอน ถ้าคุณยังไม่ได้ฟังเรื่องชั้น 4 ของตึกนี้..."
              className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-none"
            />
          </div>

          <div className="grid sm:grid-cols-3 gap-4">
            <div>
              <label htmlFor="wh-platform" className="block text-xs font-medium text-slate-300 mb-1.5">
                แพลตฟอร์ม
              </label>
              <select
                id="wh-platform"
                value={platform}
                onChange={(e) => setPlatform(e.target.value as PlatformId)}
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 focus:outline-none focus:border-amber-400"
              >
                {PLATFORMS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="wh-tech" className="block text-xs font-medium text-slate-300 mb-1.5">
                เทคนิคที่ใช้
              </label>
              <input
                id="wh-tech"
                type="text"
                value={technique}
                onChange={(e) => setTechnique(e.target.value)}
                placeholder="เช่น Curiosity Gap, High Stakes"
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label htmlFor="wh-metrics" className="block text-xs font-medium text-slate-300 mb-1.5">
                ผลลัพธ์จริง (ถ้ามี)
              </label>
              <input
                id="wh-metrics"
                type="text"
                value={metricsNote}
                onChange={(e) => setMetricsNote(e.target.value)}
                placeholder="เช่น ยอดวิว 850K · Retention 72%"
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="wh-topic" className="block text-xs font-medium text-slate-300 mb-1.5">
              หัวข้อคลิป
            </label>
            <input
              id="wh-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="เช่น 10 อันดับโรงพยาบาลร้างในไทย"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
            />
          </div>

          <div className="flex items-center gap-3 pt-1">
            <button
              type="submit"
              className="px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] text-sm font-semibold rounded-lg cursor-pointer"
            >
              บันทึกลงคลัง
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-4 py-2 text-sm text-slate-400 hover:text-slate-200 cursor-pointer"
            >
              ยกเลิก
            </button>
          </div>
        </form>
      )}

      {/* ตัวกรองและค้นหา */}
      <div className="flex flex-col md:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="ค้นหาประโยค Hook, เทคนิค หรือหัวข้อ..."
            className="w-full bg-[#131722] border border-slate-800 rounded-lg pl-10 pr-4 py-2 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#131722] border border-slate-800 rounded-lg">
          <button
            type="button"
            onClick={() => setPlatformFilter('all')}
            className={`px-3 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
              platformFilter === 'all'
                ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                : 'text-slate-400 hover:text-slate-100'
            }`}
          >
            ทั้งหมด ({hooks.length})
          </button>
          {PLATFORMS.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setPlatformFilter(p.id)}
              className={`px-2.5 py-1.5 text-xs font-medium rounded-md cursor-pointer whitespace-nowrap ${
                platformFilter === p.id
                  ? 'bg-amber-400 text-[#0B0E14] font-semibold'
                  : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {p.shortLabel}
            </button>
          ))}
        </div>
      </div>

      {filtered.length === 0 ? (
        <div className="bg-[#131722] border border-slate-800 rounded-xl p-10 text-center space-y-3">
          <ThumbsUp className="w-8 h-8 text-slate-500 mx-auto" />
          <p className="text-base font-semibold text-slate-200">ยังไม่มี Hook ในคลัง</p>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            กดปุ่ม 👍 บน Hook ที่ชอบในหน้าผลลัพธ์ หรือกด “เพิ่ม Hook ที่เคยเวิร์ก” เพื่อให้ AI เรียนรู้สไตล์ของคุณ
          </p>
        </div>
      ) : (
        <div className="bg-[#131722] border border-slate-800 rounded-xl divide-y divide-slate-800/80">
          {filtered.map((item) => {
            const pCfg = getPlatformConfig(item.platform);
            return (
              <div
                key={item.id}
                className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
              >
                <div className="space-y-1.5 flex-1">
                  <p className="text-base font-medium text-slate-50 leading-relaxed">
                    “{item.hookText}”
                  </p>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 tabular-nums">
                    <span className="text-amber-300 font-medium">{pCfg.label}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.technique}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.topic}</span>
                    {item.metricsNote && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="text-emerald-400 font-medium">{item.metricsNote}</span>
                      </>
                    )}
                    <span aria-hidden="true">·</span>
                    <span>{formatThaiDate(item.createdAt)}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEdit(item)}
                    title="แก้ไข"
                    className="p-2 text-slate-400 hover:text-slate-100 rounded-lg hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>

                  {confirmDeleteId === item.id ? (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          onDeleteHook(item.id);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 text-xs bg-red-500/20 border border-red-500/40 text-red-200 rounded-lg cursor-pointer"
                      >
                        ยืนยัน
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 text-xs text-slate-400 hover:text-slate-200 cursor-pointer"
                      >
                        ยกเลิก
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(item.id)}
                      title="ลบออกจากคลัง"
                      className="p-2 text-slate-400 hover:text-red-400 rounded-lg hover:bg-slate-800 cursor-pointer"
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
    </section>
  );
}
