import { useState, type FormEvent } from 'react';
import { Check, Pencil, Plus, Trash2, UserCheck } from 'lucide-react';
import type { ChannelProfile } from '../types';

interface ChannelProfileViewProps {
  profiles: ChannelProfile[];
  activeProfileId: string;
  onSelectActiveProfile: (id: string) => void;
  onSaveProfile: (profile: ChannelProfile) => void;
  onDeleteProfile: (id: string) => void;
  onBack: () => void;
}

const EMPTY_FORM = {
  id: '',
  channelName: '',
  contentNiche: '',
  toneAndCatchphrases: '',
  targetAudience: '',
  presentationStyle: '',
  taboos: '',
};

export function ChannelProfileView({
  profiles,
  activeProfileId,
  onSelectActiveProfile,
  onSaveProfile,
  onDeleteProfile,
  onBack,
}: ChannelProfileViewProps) {
  const [isEditing, setIsEditing] = useState(false);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const startCreate = () => {
    setForm({ ...EMPTY_FORM, id: `ch_${Date.now()}` });
    setFormError(null);
    setIsEditing(true);
  };

  const startEdit = (profile: ChannelProfile) => {
    setForm({
      id: profile.id,
      channelName: profile.channelName,
      contentNiche: profile.contentNiche,
      toneAndCatchphrases: profile.toneAndCatchphrases,
      targetAudience: profile.targetAudience,
      presentationStyle: profile.presentationStyle,
      taboos: profile.taboos,
    });
    setFormError(null);
    setIsEditing(true);
  };

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault();
    if (!form.channelName.trim() || !form.contentNiche.trim()) {
      setFormError('กรุณากรอกชื่อช่องและแนวคอนเทนต์ให้ครบถ้วน');
      return;
    }
    onSaveProfile({
      id: form.id || `ch_${Date.now()}`,
      channelName: form.channelName.trim(),
      contentNiche: form.contentNiche.trim(),
      toneAndCatchphrases: form.toneAndCatchphrases.trim(),
      targetAudience: form.targetAudience.trim(),
      presentationStyle: form.presentationStyle.trim(),
      taboos: form.taboos.trim(),
      updatedAt: new Date().toISOString(),
    });
    setIsEditing(false);
  };

  return (
    <section className="max-w-4xl mx-auto px-4 sm:px-6 py-8 sm:py-12 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1
            className="text-2xl font-bold text-slate-50"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            สไตล์ช่อง (Channel Profiles)
          </h1>
          <p className="text-sm text-slate-400 mt-1">
            เลือกหรือสร้างโปรไฟล์ช่องเพื่อให้ Gemini เขียน Hook และสคริปต์ด้วยน้ำเสียงเฉพาะของช่องนั้น
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          {!isEditing && (
            <button
              type="button"
              onClick={startCreate}
              className="inline-flex items-center gap-1.5 px-4 py-2 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] text-sm font-semibold rounded-lg transition-colors cursor-pointer whitespace-nowrap"
            >
              <Plus className="w-4 h-4" />
              <span>เพิ่มสไตล์ช่องใหม่</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBack}
            className="px-4 py-2 text-sm font-medium text-slate-300 bg-[#131722] border border-slate-700 rounded-lg hover:bg-slate-800 cursor-pointer whitespace-nowrap"
          >
            กลับหน้าหลัก
          </button>
        </div>
      </div>

      {isEditing ? (
        <form
          onSubmit={handleSubmit}
          className="bg-[#131722] border border-slate-800 rounded-xl p-5 sm:p-8 space-y-5"
        >
          <h2 className="text-lg font-semibold text-slate-50">
            {profiles.some((p) => p.id === form.id) ? 'แก้ไขโปรไฟล์ช่อง' : 'สร้างโปรไฟล์ช่องใหม่'}
          </h2>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ch-name" className="block text-sm font-medium text-slate-200 mb-1.5">
                ชื่อช่อง *
              </label>
              <input
                id="ch-name"
                type="text"
                value={form.channelName}
                onChange={(e) => setForm({ ...form, channelName: e.target.value })}
                placeholder="เช่น จารย์เจฟ มาแล้วจ๊ะ"
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label htmlFor="ch-niche" className="block text-sm font-medium text-slate-200 mb-1.5">
                แนวคอนเทนต์ *
              </label>
              <input
                id="ch-niche"
                type="text"
                value={form.contentNiche}
                onChange={(e) => setForm({ ...form, contentNiche: e.target.value })}
                placeholder="เช่น Top 10 เรื่องผี, ไอทีรีวิว, การเงินวัยรุ่น"
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ch-tone" className="block text-sm font-medium text-slate-200 mb-1.5">
              โทนเสียงและคำติดปาก
            </label>
            <textarea
              id="ch-tone"
              rows={2}
              value={form.toneAndCatchphrases}
              onChange={(e) => setForm({ ...form, toneAndCatchphrases: e.target.value })}
              placeholder="เช่น เป็นกันเอง กวนนิดๆ น่าติดตาม คำติดปาก: 'สวัสดีจ๊ะลูกศิษย์'"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-none"
            />
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="ch-audience" className="block text-sm font-medium text-slate-200 mb-1.5">
                กลุ่มผู้ชม
              </label>
              <input
                id="ch-audience"
                type="text"
                value={form.targetAudience}
                onChange={(e) => setForm({ ...form, targetAudience: e.target.value })}
                placeholder="เช่น คนวัยทำงานอายุ 20-35 ปี ชอบฟังก่อนนอน"
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <div>
              <label htmlFor="ch-style" className="block text-sm font-medium text-slate-200 mb-1.5">
                รูปแบบการนำเสนอ
              </label>
              <input
                id="ch-style"
                type="text"
                value={form.presentationStyle}
                onChange={(e) => setForm({ ...form, presentationStyle: e.target.value })}
                placeholder="เช่น เสียงบรรยาย + ภาพประกอบ, พูดหน้ากล้องเร็วๆ"
                className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>
          </div>

          <div>
            <label htmlFor="ch-taboos" className="block text-sm font-medium text-slate-200 mb-1.5">
              สิ่งที่ห้ามพูด / ห้ามทำ
            </label>
            <textarea
              id="ch-taboos"
              rows={2}
              value={form.taboos}
              onChange={(e) => setForm({ ...form, taboos: e.target.value })}
              placeholder="เช่น ห้ามใช้คำหยาบ ห้ามสปอยล์ตอนจบตั้งแต่ 10 วิแรก"
              className="w-full bg-[#0B0E14] border border-slate-700 rounded-lg px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:border-amber-400 resize-none"
            />
          </div>

          {formError && <p className="text-sm text-red-400">{formError}</p>}

          <div className="flex items-center gap-3 pt-2">
            <button
              type="submit"
              className="px-5 py-2.5 bg-amber-400 hover:bg-amber-300 text-[#0B0E14] font-semibold text-sm rounded-lg transition-colors cursor-pointer"
            >
              บันทึกโปรไฟล์
            </button>
            <button
              type="button"
              onClick={() => setIsEditing(false)}
              className="px-4 py-2.5 text-sm text-slate-300 hover:text-slate-100 cursor-pointer"
            >
              ยกเลิก
            </button>
          </div>
        </form>
      ) : (
        <div className="space-y-4">
          {profiles.map((profile) => {
            const isActive = profile.id === activeProfileId;
            return (
              <article
                key={profile.id}
                className={`p-5 sm:p-6 rounded-xl border transition-colors ${
                  isActive
                    ? 'bg-amber-400/[0.06] border-amber-400/50'
                    : 'bg-[#131722] border-slate-800'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-baseline gap-2.5">
                      <h2 className="text-lg font-bold text-slate-50">{profile.channelName}</h2>
                      <span aria-hidden="true" className="text-slate-600">
                        ·
                      </span>
                      <span className="text-sm text-amber-300">{profile.contentNiche}</span>
                      {isActive && (
                        <>
                          <span aria-hidden="true" className="text-slate-600">
                            ·
                          </span>
                          <span className="text-xs font-semibold text-emerald-400">
                            กำลังใช้งานอยู่
                          </span>
                        </>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    {isActive ? (
                      <span className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-300 bg-emerald-500/15 border border-emerald-500/30 rounded-lg whitespace-nowrap">
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>เลือกใช้อยู่</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onSelectActiveProfile(profile.id)}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-[#0B0E14] bg-amber-400 hover:bg-amber-300 rounded-lg transition-colors cursor-pointer whitespace-nowrap"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>ใช้โปรไฟล์นี้</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => startEdit(profile)}
                      title="แก้ไขโปรไฟล์"
                      className="p-2 text-slate-400 hover:text-slate-100 bg-[#0B0E14] border border-slate-800 rounded-lg hover:border-slate-700 cursor-pointer"
                    >
                      <Pencil className="w-4 h-4" />
                    </button>

                    {profiles.length > 1 && (
                      confirmDeleteId === profile.id ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => {
                              onDeleteProfile(profile.id);
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 text-xs font-medium bg-red-500/20 border border-red-500/40 text-red-200 rounded-lg cursor-pointer whitespace-nowrap"
                          >
                            ยืนยันลบ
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
                          onClick={() => setConfirmDeleteId(profile.id)}
                          title="ลบโปรไฟล์"
                          className="p-2 text-slate-400 hover:text-red-400 bg-[#0B0E14] border border-slate-800 rounded-lg hover:border-slate-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    )}
                  </div>
                </div>

                <div className="mt-4 pt-4 border-t border-slate-800/80 grid sm:grid-cols-2 gap-3 text-xs text-slate-300 leading-relaxed">
                  <p>
                    <span className="text-slate-500 block">โทนเสียงและคำติดปาก:</span>
                    {profile.toneAndCatchphrases || '-'}
                  </p>
                  <p>
                    <span className="text-slate-500 block">รูปแบบการนำเสนอ:</span>
                    {profile.presentationStyle || '-'}
                  </p>
                  <p>
                    <span className="text-slate-500 block">กลุ่มผู้ชม:</span>
                    {profile.targetAudience || '-'}
                  </p>
                  <p>
                    <span className="text-slate-500 block">สิ่งที่ห้ามพูด / ห้ามทำ:</span>
                    {profile.taboos || '-'}
                  </p>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
