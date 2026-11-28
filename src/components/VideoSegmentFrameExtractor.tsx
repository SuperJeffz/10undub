import { useEffect, useRef, useState, type DragEvent } from 'react';
import {
  AlertTriangle,
  Camera,
  Check,
  ClipboardCopy,
  Download,
  Film,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';

export interface ExtractedFrameData {
  dataUrl: string;
  labelTh: string;
  timestampSec: number;
}

interface VideoSegmentFrameExtractorProps {
  segmentNumber: number;
  videoUrl: string | null;
  videoName: string | null;
  extractedFrame: ExtractedFrameData | null;
  isUsedAsHandoff: boolean;
  onVideoFileSelect: (file: File) => void;
  onClearVideo: () => void;
  onFrameExtracted: (frame: ExtractedFrameData, setAsHandoff: boolean) => void;
  onPromoteToHandoff: (frame: ExtractedFrameData) => void;
}

export function VideoSegmentFrameExtractor({
  segmentNumber,
  videoUrl,
  videoName,
  extractedFrame,
  isUsedAsHandoff,
  onVideoFileSelect,
  onClearVideo,
  onFrameExtracted,
  onPromoteToHandoff,
}: VideoSegmentFrameExtractorProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [isDragging, setIsDragging] = useState(false);
  const [videoDuration, setVideoDuration] = useState(0);
  const [manualMode, setManualMode] = useState(false);
  const [manualTime, setManualTime] = useState(0);
  const [isExtracting, setIsExtracting] = useState(false);
  const [extractError, setExtractError] = useState<string | null>(null);
  const [copyImageStatus, setCopyImageStatus] = useState<'idle' | 'copied' | 'unsupported'>('idle');
  const [copyImageMessage, setCopyImageMessage] = useState<string | null>(null);

  useEffect(() => {
    setVideoDuration(0);
    setManualTime(0);
    setManualMode(false);
    setExtractError(null);
    setCopyImageStatus('idle');
    setCopyImageMessage(null);
  }, [videoUrl]);

  const handleFilePicked = (file: File | undefined) => {
    if (!file) return;
    const isVideo =
      file.type.startsWith('video/') || /\.(mp4|mov|webm|m4v)$/i.test(file.name);
    if (!isVideo) {
      setExtractError('กรุณาเลือกไฟล์วิดีโอ (.mp4, .mov, .webm) เท่านั้น');
      return;
    }
    setExtractError(null);
    onVideoFileSelect(file);
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    handleFilePicked(file);
  };

  const captureFrameAt = async (
    targetSec: number,
    labelTh: string,
    setAsHandoff: boolean
  ) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas) return;

    if (!video.videoWidth || !video.videoHeight) {
      setExtractError(
        'ยังโหลดภาพวิดีโอไม่เสร็จ หรือเบราว์เซอร์อ่านวิดีโอนี้ไม่ได้ กรุณาลองใหม่อีกครั้ง หรือแคปหน้าจอเฟรมสุดท้ายจากโปรแกรมเล่นวิดีโอแทน'
      );
      return;
    }

    setIsExtracting(true);
    setExtractError(null);

    try {
      const duration =
        Number.isFinite(video.duration) && video.duration > 0 ? video.duration : videoDuration;
      const clampedTime = Math.max(0, Math.min(targetSec, Math.max(0, duration - 0.02)));

      if (Math.abs(video.currentTime - clampedTime) > 0.01) {
        await new Promise<void>((resolve, reject) => {
          let settled = false;
          const timeoutId = window.setTimeout(() => {
            if (!settled) {
              settled = true;
              cleanup();
              resolve();
            }
          }, 2500);

          const onSeeked = () => {
            if (!settled) {
              settled = true;
              cleanup();
              resolve();
            }
          };

          const onErr = () => {
            if (!settled) {
              settled = true;
              cleanup();
              reject(new Error('seek_failed'));
            }
          };

          const cleanup = () => {
            window.clearTimeout(timeoutId);
            video.removeEventListener('seeked', onSeeked);
            video.removeEventListener('error', onErr);
          };

          video.addEventListener('seeked', onSeeked);
          video.addEventListener('error', onErr);
          video.currentTime = clampedTime;
        });
      }

      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        throw new Error('no_canvas_context');
      }
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL('image/png');
      onFrameExtracted(
        {
          dataUrl,
          labelTh,
          timestampSec: clampedTime,
        },
        setAsHandoff
      );
    } catch {
      setExtractError(
        'ไม่สามารถดึงเฟรมจากวิดีโอนี้ได้ในเบราว์เซอร์ (อาจเป็นโคเดกที่ไม่รองรับ) กรุณาเปิดวิดีโอแล้วแคปหน้าจอเฟรมสุดท้ายแทน'
      );
    } finally {
      setIsExtracting(false);
    }
  };

  const handleCopyFrameToClipboard = async () => {
    if (!extractedFrame) return;
    setCopyImageMessage(null);
    if (
      typeof ClipboardItem === 'undefined' ||
      !navigator.clipboard ||
      typeof navigator.clipboard.write !== 'function'
    ) {
      setCopyImageStatus('unsupported');
      setCopyImageMessage(
        'เบราว์เซอร์นี้ไม่รองรับการคัดลอกรูปไปคลิปบอร์ดโดยตรง กรุณากด “ดาวน์โหลด PNG” แทน'
      );
      return;
    }
    try {
      const response = await fetch(extractedFrame.dataUrl);
      const blob = await response.blob();
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
      setCopyImageStatus('copied');
      setTimeout(() => setCopyImageStatus('idle'), 2200);
    } catch {
      setCopyImageStatus('unsupported');
      setCopyImageMessage(
        'เบราว์เซอร์ปฏิเสธการคัดลอกรูปไปคลิปบอร์ด กรุณากด “ดาวน์โหลด PNG” แล้วอัปโหลดไฟล์เข้า Gemini แทน'
      );
    }
  };

  return (
    <div className="bg-[#131722] border border-slate-800 rounded-lg p-3.5 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-200">
          <Film className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>วางไฟล์ MP4 ที่ได้จาก Gemini & ดึงเฟรมส่งต่อ (เก็บในหน่วยความจำชั่วคราวเท่านั้น)</span>
        </div>

        {videoUrl && (
          <button
            type="button"
            onClick={onClearVideo}
            className="inline-flex items-center gap-1 text-[11px] text-slate-400 hover:text-red-300 cursor-pointer whitespace-nowrap"
          >
            <Trash2 className="w-3 h-3" />
            <span>เอาวิดีโอออก</span>
          </button>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="video/mp4,video/*"
        className="hidden"
        onChange={(e) => {
          handleFilePicked(e.target.files?.[0]);
          e.target.value = '';
        }}
      />

      {!videoUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={handleDrop}
          onClick={() => fileInputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              fileInputRef.current?.click();
            }
          }}
          className={`border border-dashed rounded-lg p-4 text-center transition-colors cursor-pointer ${
            isDragging
              ? 'border-amber-400 bg-amber-400/10 text-amber-200'
              : 'border-slate-700 bg-[#0B0E14] text-slate-300 hover:border-amber-400/60'
          }`}
        >
          <div className="flex flex-col items-center gap-1.5">
            <Upload className="w-4 h-4 text-amber-400" />
            <p className="text-xs font-medium">
              ลากไฟล์ MP4 ที่ได้จาก Gemini มาวางที่นี่ หรือคลิกเพื่อเลือกไฟล์
            </p>
            <p className="text-[11px] text-slate-500">
              วิดีโอจะเล่นบนเครื่องของคุณโดยไม่อัปโหลดขึ้นเซิร์ฟเวอร์ และไม่บันทึกทับพื้นที่จัดเก็บเบราว์เซอร์
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="grid lg:grid-cols-2 gap-3 items-start">
            {/* ซ้าย: ตัวเล่นวิดีโอ + ปุ่มดึงเฟรม */}
            <div className="space-y-2.5 bg-[#0B0E14] border border-slate-800 rounded-lg p-3">
              <div className="flex items-center justify-between gap-2 text-[11px] text-slate-400">
                <span className="truncate font-mono" title={videoName || undefined}>
                  {videoName || `segment-${segmentNumber}.mp4`}
                </span>
                {videoDuration > 0 && (
                  <span className="font-mono tabular-nums text-slate-400 shrink-0">
                    {videoDuration.toFixed(1)} วิ
                  </span>
                )}
              </div>

              <video
                ref={videoRef}
                src={videoUrl}
                controls
                playsInline
                preload="metadata"
                onLoadedMetadata={(e) => {
                  const dur = e.currentTarget.duration;
                  if (Number.isFinite(dur) && dur > 0) {
                    setVideoDuration(dur);
                    setManualTime(Math.max(0, dur - 0.05));
                  }
                }}
                onError={() =>
                  setExtractError(
                    'เบราว์เซอร์ไม่สามารถเปิดเล่นไฟล์วิดีโอนี้ได้ อาจเป็นรูปแบบไฟล์ที่ไม่รองรับ กรุณาแคปหน้าจอเฟรมสุดท้ายจากโปรแกรมเล่นวิดีโอแทน'
                  )
                }
                className="w-full max-h-[240px] rounded bg-black object-contain"
              />

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={() =>
                    captureFrameAt(
                      Math.max(0, (videoDuration || 10) - 0.05),
                      'เฟรมสุดท้าย (ส่งต่อช่วงถัดไป)',
                      true
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-amber-400 hover:bg-amber-300 disabled:opacity-50 text-[#0B0E14] rounded-md cursor-pointer whitespace-nowrap"
                >
                  <Camera className="w-3.5 h-3.5" />
                  <span>{isExtracting ? 'กำลังดึงเฟรม...' : 'ดึงเฟรมสุดท้าย'}</span>
                </button>

                <button
                  type="button"
                  disabled={isExtracting}
                  onClick={() =>
                    captureFrameAt(0.05, 'เฟรมแรก (ตรวจสอบการเปิดช่วง)', false)
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#131722] border border-slate-700 text-slate-200 hover:bg-slate-800 disabled:opacity-50 rounded-md cursor-pointer whitespace-nowrap"
                >
                  <span>ดึงเฟรมแรก</span>
                </button>

                <button
                  type="button"
                  onClick={() => setManualMode((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium border rounded-md cursor-pointer whitespace-nowrap ${
                    manualMode
                      ? 'bg-sky-500/15 border-sky-500/40 text-sky-300'
                      : 'bg-[#131722] border-slate-700 text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  <SlidersHorizontal className="w-3 h-3" />
                  <span>เลือกเฟรมเอง</span>
                </button>

                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="text-[11px] text-slate-400 hover:text-slate-200 underline underline-offset-4 cursor-pointer ml-auto"
                >
                  เปลี่ยนไฟล์ MP4
                </button>
              </div>

              {manualMode && (
                <div className="pt-2 border-t border-slate-800 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-300 font-mono tabular-nums">
                    <span>ตำแหน่งเวลา: {manualTime.toFixed(2)} วินาที</span>
                    <span>สูงสุด {(videoDuration || 10).toFixed(2)} วิ</span>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="range"
                      min={0}
                      max={Math.max(0.1, videoDuration || 10)}
                      step={0.05}
                      value={manualTime}
                      onChange={(e) => {
                        const val = Number(e.target.value);
                        setManualTime(val);
                        if (videoRef.current) {
                          videoRef.current.currentTime = val;
                        }
                      }}
                      className="flex-1 accent-amber-400 cursor-pointer"
                    />
                    <button
                      type="button"
                      disabled={isExtracting}
                      onClick={() =>
                        captureFrameAt(
                          manualTime,
                          `เฟรมที่เลือกเอง (${manualTime.toFixed(2)} วิ)`,
                          false
                        )
                      }
                      className="px-2.5 py-1 text-xs font-semibold bg-sky-500/20 border border-sky-500/40 text-sky-200 rounded hover:bg-sky-500/30 cursor-pointer whitespace-nowrap"
                    >
                      จับภาพเฟรมนี้
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* ขวา: ภาพเฟรม PNG ที่ดึงออกมาได้ */}
            <div className="bg-[#0B0E14] border border-slate-800 rounded-lg p-3 space-y-2.5">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-semibold text-emerald-300">
                  ภาพเฟรมที่ดึงได้ (PNG)
                </span>
                {extractedFrame && (
                  <span className="font-mono tabular-nums text-[11px] text-slate-400">
                    {extractedFrame.timestampSec.toFixed(2)} วิ
                  </span>
                )}
              </div>

              {extractedFrame ? (
                <>
                  <img
                    src={extractedFrame.dataUrl}
                    alt={`เฟรมที่ดึงจากช่วงที่ ${segmentNumber}`}
                    className="w-full max-h-[200px] rounded border border-slate-800 bg-black object-contain"
                  />
                  <div className="text-[11px] text-slate-400">
                    {extractedFrame.labelTh}
                    {isUsedAsHandoff && (
                      <span className="text-emerald-300 font-medium">
                        {' '}
                        · ส่งไปช่วงที่ {segmentNumber + 1} แล้ว
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <a
                      href={extractedFrame.dataUrl}
                      download={`hookmaster-seg-${segmentNumber}-frame-${extractedFrame.timestampSec.toFixed(1)}s.png`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold bg-emerald-500/15 border border-emerald-500/40 text-emerald-300 hover:bg-emerald-500/25 rounded-md whitespace-nowrap"
                    >
                      <Download className="w-3.5 h-3.5" />
                      <span>ดาวน์โหลด PNG</span>
                    </a>

                    <button
                      type="button"
                      onClick={handleCopyFrameToClipboard}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium bg-[#131722] border border-slate-700 text-slate-200 hover:bg-slate-800 rounded-md cursor-pointer whitespace-nowrap"
                    >
                      {copyImageStatus === 'copied' ? (
                        <>
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>คัดลอกรูปแล้ว</span>
                        </>
                      ) : (
                        <>
                          <ClipboardCopy className="w-3.5 h-3.5 text-slate-400" />
                          <span>คัดลอกรูปไปคลิปบอร์ด</span>
                        </>
                      )}
                    </button>

                    {!isUsedAsHandoff && (
                      <button
                        type="button"
                        onClick={() => onPromoteToHandoff(extractedFrame)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium bg-amber-400/10 border border-amber-400/30 text-amber-300 hover:bg-amber-400/20 rounded-md cursor-pointer whitespace-nowrap"
                      >
                        <span>ใช้เป็นเฟรมส่งต่อช่วงถัดไป</span>
                      </button>
                    )}
                  </div>

                  {copyImageMessage && (
                    <p className="text-[11px] text-amber-300">{copyImageMessage}</p>
                  )}
                </>
              ) : (
                <div className="py-10 text-center text-xs text-slate-500">
                  กดปุ่ม “ดึงเฟรมสุดท้าย” เพื่อให้ภาพโผล่อัตโนมัติในช่องแนบรูปของช่วงที่{' '}
                  {segmentNumber + 1}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {extractError && (
        <div
          role="alert"
          className="flex items-start gap-2 p-2.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-200"
        >
          <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <span>{extractError}</span>
        </div>
      )}

      <canvas ref={canvasRef} className="hidden" />
    </div>
  );
}
