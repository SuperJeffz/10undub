import {
  getPlatformConfig,
  type GeneratedContent,
  type MultiPlatformData,
  type PlatformId,
  type SavedProject,
  type StoryboardScene,
  type VideoBible,
  type VideoPromptPack,
} from '../types';
import { getVideoSegmentStatusLabel } from './videoPromptUtils';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function formatThaiDate(dateInput: string | Date): string {
  const date = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
  return date.toLocaleDateString('th-TH', {
    year: 'numeric',
    month: 'short',
    day: 'numeric',
  });
}

export function formatDurationLabel(minutes: number): string {
  if (minutes < 1) {
    return `${Math.round(minutes * 60)} วินาที`;
  }
  return `${minutes} นาที`;
}

// แปลง timeRange เช่น "00:00 - 00:05" ให้เป็น startTime / endTime
function splitTimeRange(timeRange: string): { startTime: string; endTime: string } {
  const parts = timeRange.split(/\s*[-–—]\s*/);
  if (parts.length >= 2) {
    return { startTime: parts[0].trim(), endTime: parts[1].trim() };
  }
  return { startTime: timeRange.trim(), endTime: timeRange.trim() };
}

function mapScenesForEditor(scenes: StoryboardScene[]) {
  return scenes.map((scene) => {
    const { startTime, endTime } = splitTimeRange(scene.timeRange);
    return {
      sceneNumber: scene.sceneNumber,
      startTime,
      endTime,
      timeRange: scene.timeRange,
      dialogue: scene.dialogue,
      visualAndCamera: scene.visualAndCamera,
      textOverlay: scene.textOverlay,
      soundAndMusic: scene.soundAndMusic,
      editingNotes: scene.editingNotes,
      imagePrompt: scene.imagePrompt || '',
    };
  });
}

// ฟีเจอร์ 7 & โหมดหลายแพลตฟอร์ม: ส่งออก JSON สำหรับแอพตัดต่อ
export function buildEditorJsonExport(project: SavedProject): string {
  const mp = project.multiPlatform;
  const videoBible = project.content.videoBible;

  // โหมดแพลตฟอร์มเดียว: คงโครงสร้างเดิม 100% (เพิ่ม videoBible / videoPromptPack เมื่อมี)
  if (!mp) {
    const platformCfg = getPlatformConfig(project.platform);
    const payload = {
      schemaVersion: '1.0.0',
      exportedAt: new Date().toISOString(),
      project: {
        id: project.id,
        topic: project.topic,
        platform: platformCfg.id,
        platformLabel: platformCfg.label,
        aspectRatio: platformCfg.aspectRatio,
        durationMinutes: project.durationMinutes,
        durationText: formatDurationLabel(project.durationMinutes),
        channelName: project.channelProfileName || '',
        masterVisualStyle: project.content.masterVisualStyle || '',
        totalEstimatedWords: project.content.totalEstimatedWords,
      },
      scenes: mapScenesForEditor(project.content.storyboard),
      ...(videoBible ? { videoBible } : {}),
      ...(project.content.videoPromptPack
        ? { videoPromptPack: project.content.videoPromptPack }
        : {}),
    };
    return JSON.stringify(payload, null, 2);
  }

  // โหมดหลายแพลตฟอร์ม: แยกเป็นโปรเจกต์ต่อคลิป พร้อม field บอกสัดส่วนภาพและแพลตฟอร์ม
  const mainCfg = getPlatformConfig(mp.mainPlatform, mp.facebookAspectRatio);
  const shortTargetLabels = mp.selectedPlatforms
    .filter((id) => id !== 'youtube_long')
    .map((id) => ({
      platform: id,
      platformLabel: getPlatformConfig(id, mp.facebookAspectRatio).label,
      aspectRatio:
        id === 'facebook'
          ? mp.facebookAspectRatio
          : getPlatformConfig(id, mp.facebookAspectRatio).aspectRatio,
    }));

  const projects = [
    {
      projectId: `${project.id}_main`,
      clipRole: 'main',
      clipLabel: 'คลิปหลัก (แนวนอน)',
      title: project.content.titles[0]?.title || project.topic,
      platform: mainCfg.id,
      platformLabel: mainCfg.label,
      aspectRatio: '16:9',
      durationMinutes: project.durationMinutes,
      durationText: formatDurationLabel(project.durationMinutes),
      sourceTimestampRange: 'เต็มเรื่อง',
      masterVisualStyle: project.content.masterVisualStyle || '',
      scenes: mapScenesForEditor(project.content.storyboard),
      ...(project.content.videoPromptPack
        ? { videoPromptPack: project.content.videoPromptPack }
        : {}),
    },
    ...mp.shortClips.map((sc) => ({
      projectId: `${project.id}_short_${sc.clipNumber}`,
      clipRole: 'short',
      clipLabel: `คลิปสั้นที่ ${sc.clipNumber}`,
      title: sc.title,
      platform: shortTargetLabels.map((s) => s.platform).join(', ') || 'tiktok',
      targetPlatforms: shortTargetLabels,
      aspectRatio: mp.sharedVisualPrompts ? '16:9 (center-crop to 9:16)' : '9:16',
      targetVideoAspectRatio: '9:16',
      durationSeconds: sc.targetDurationSeconds,
      durationText: `${sc.targetDurationSeconds} วินาที`,
      sourceTimestampRange: sc.sourceTimestampRange,
      masterVisualStyle: project.content.masterVisualStyle || '',
      scenes: mapScenesForEditor(sc.storyboard),
      ...(sc.videoPromptPack ? { videoPromptPack: sc.videoPromptPack } : {}),
    })),
  ];

  return JSON.stringify(
    {
      schemaVersion: '2.0.0',
      mode: 'multi-platform',
      exportedAt: new Date().toISOString(),
      topic: project.topic,
      channelName: project.channelProfileName || '',
      sharedVisualPrompts: mp.sharedVisualPrompts,
      masterVisualStyle: project.content.masterVisualStyle || '',
      ...(videoBible ? { videoBible } : {}),
      postingPlan: mp.postingPlan,
      projects,
    },
    null,
    2
  );
}

function buildVideoBibleHtml(bible?: VideoBible): string {
  if (!bible) return '';
  const charsHtml = bible.characters
    .map(
      (c) => `
      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:10px 12px;margin-bottom:8px;background:#f8fafc;">
        <p style="margin:0 0 4px 0;font-weight:700;">[${escapeHtml(c.code)}] ${escapeHtml(c.nameTh)}</p>
        <p style="margin:0 0 6px 0;font-family:monospace;font-size:12px;">${escapeHtml(c.fixedDescription)}</p>
        <p style="margin:0 0 4px 0;font-size:12px;color:#0369a1;"><strong>คำแนะนำอัปโหลดรูป:</strong> ${escapeHtml(c.uploadUsageTipTh)}</p>
        <div style="font-size:11px;font-family:monospace;color:#334155;">
          <div><strong>Front:</strong> ${escapeHtml(c.referencePortraitPrompts.front)}</div>
          <div><strong>3/4:</strong> ${escapeHtml(c.referencePortraitPrompts.threeQuarter)}</div>
          <div><strong>Side:</strong> ${escapeHtml(c.referencePortraitPrompts.sideProfile)}</div>
        </div>
      </div>`
    )
    .join('');

  const locsHtml = bible.locations
    .map(
      (l) => `
      <tr>
        <td style="font-weight:700;width:90px;">${escapeHtml(l.code)}</td>
        <td style="width:150px;">${escapeHtml(l.nameTh)}</td>
        <td style="font-family:monospace;font-size:12px;">${escapeHtml(l.fixedDescription)}</td>
      </tr>`
    )
    .join('');

  return `
    <h2>สมุดตัวละคร สมุดฉาก และสไตล์ภาพ (Live-Action Video AI Bible)</h2>
    <p style="font-size:13px;"><strong>Look Style:</strong> <span style="font-family:monospace;">${escapeHtml(bible.lookStyle)}</span></p>
    ${charsHtml}
    ${
      bible.locations.length > 0
        ? `<table>
      <thead><tr><th>รหัสฉาก</th><th>ชื่อฉาก</th><th>คำบรรยายฉากคงที่ (English)</th></tr></thead>
      <tbody>${locsHtml}</tbody>
    </table>`
        : ''
    }`;
}

function buildVideoPromptPackHtml(pack?: VideoPromptPack, heading = 'ชุดพรอมต์วิดีโอ AI แบ่งช่วงละ 10 วินาที (Live-Action)'): string {
  if (!pack || !pack.segments.length) return '';
  const rows = pack.segments
    .map(
      (seg) => `
      <tr>
        <td style="text-align:center;font-weight:700;">ช่วง ${seg.segmentNumber}<br/><span style="font-family:monospace;font-size:11px;">${escapeHtml(seg.timeRange)}</span><br/><span style="font-size:11px;color:#475569;font-weight:500;">${escapeHtml(getVideoSegmentStatusLabel(seg.status))} (${seg.attemptCount ?? 0})</span></td>
        <td style="font-family:monospace;font-size:11px;color:#0f172a;">
          <div>${escapeHtml(seg.fullPrompt)}</div>
          <div style="color:#64748b;margin-top:4px;"><strong>Negative:</strong> ${escapeHtml(seg.negativePrompt)}</div>
          ${seg.notesTh?.trim() ? `<div style="color:#b45309;margin-top:4px;font-family:sans-serif;"><strong>หมายเหตุ:</strong> ${escapeHtml(seg.notesTh.trim())}</div>` : ''}
        </td>
        <td style="font-size:12px;">
          <div>${escapeHtml(seg.audioAndDialogue)}</div>
          ${seg.isVoiceOver && seg.voiceOverTextTh && seg.voiceOverTextTh !== '-' ? `<div style="margin-top:4px;color:#0369a1;"><strong>บทอัดเสียง (VO):</strong> ${escapeHtml(seg.voiceOverTextTh)}</div>` : ''}
        </td>
        <td style="font-size:12px;">
          <div><strong>เริ่ม:</strong> ${escapeHtml(seg.startFrameInstruction)}</div>
          <div style="margin-top:4px;"><strong>จบ:</strong> ${escapeHtml(seg.endFrameDescription)}</div>
          <div style="margin-top:4px;color:#b45309;"><strong>รูปอ้างอิง:</strong> ${escapeHtml(seg.recommendedRefUploadTh)}</div>
        </td>
        <td style="font-size:12px;">
          <div><strong>ต่อเนื่อง:</strong> ${escapeHtml(seg.continuityNotesTh)}</div>
          <div style="margin-top:4px;color:#9a3412;"><strong>กันหน้าเพี้ยน:</strong> ${escapeHtml(seg.faceDriftWarningTh)}</div>
        </td>
      </tr>`
    )
    .join('');

  return `
    <h3>${escapeHtml(heading)} (${escapeHtml(pack.aspectRatio)})</h3>
    <table>
      <thead>
        <tr>
          <th style="width:85px;">ช่วง / เวลา</th>
          <th>พรอมต์หลัก (Prompt) & Negative</th>
          <th style="width:170px;">เสียง / บทพูด / VO</th>
          <th style="width:190px;">เฟรมเริ่ม / เฟรมจบ</th>
          <th style="width:170px;">ความต่อเนื่อง & กันหน้าเพี้ยน</th>
        </tr>
      </thead>
      <tbody>${rows}</tbody>
    </table>`;
}

// สร้าง HTML ที่จัดรูปแบบสวยงามสำหรับอัปโหลดแปลงเป็น Google Doc และดาวน์โหลดเป็น .doc/.html
export function buildExportHtml(
  topic: string,
  durationMinutes: number,
  createdAt: string,
  content: GeneratedContent,
  platformId?: PlatformId,
  channelProfileName?: string,
  multiPlatform?: MultiPlatformData
): string {
  const dateStr = formatThaiDate(createdAt);
  const durationLabel = formatDurationLabel(durationMinutes);
  const platformCfg = getPlatformConfig(
    platformId,
    multiPlatform?.facebookAspectRatio ?? '16:9'
  );

  // ส่วนตารางแผนโพสต์ (ไว้ต้นไฟล์เมื่อเป็นโหมดหลายแพลตฟอร์ม)
  const postingPlanHtml = multiPlatform?.postingPlan?.length
    ? `
    <h2>ตารางแผนโพสต์ (Multi-Platform Posting Plan)</h2>
    <table>
      <thead>
        <tr>
          <th style="width:45px;text-align:center;">ลำดับ</th>
          <th style="width:130px;">วัน/ช่วงเวลาแนะนำ</th>
          <th style="width:110px;">คลิป</th>
          <th style="width:120px;">แพลตฟอร์ม</th>
          <th style="width:75px;">ความยาว</th>
          <th style="width:105px;">ช่วงที่ตัดมา</th>
          <th>ชื่อคลิป / แคปชันที่แนะนำ และกลยุทธ์</th>
        </tr>
      </thead>
      <tbody>
        ${multiPlatform.postingPlan
          .map(
            (row) => `
          <tr>
            <td style="text-align:center;font-weight:700;">${row.order}</td>
            <td><strong>${escapeHtml(row.daySchedule)}</strong></td>
            <td>${escapeHtml(row.clipLabel)}</td>
            <td>${escapeHtml(row.platformLabel)} (${escapeHtml(row.aspectRatio)})</td>
            <td>${escapeHtml(row.durationText)}</td>
            <td style="font-family:monospace;">${escapeHtml(row.sourceTimestampRange)}</td>
            <td>
              <div><strong>${escapeHtml(row.recommendedTitleOrCaption)}</strong></div>
              <div style="font-size:12px;color:#475569;margin-top:3px;">${escapeHtml(row.strategyNote)}</div>
            </td>
          </tr>`
          )
          .join('')}
      </tbody>
    </table>`
    : '';

  const titlesHtml = content.titles
    .map(
      (t, i) => `
      <tr>
        <td style="width:42px;text-align:center;font-weight:600;">${i + 1}</td>
        <td style="width:140px;color:#0f172a;font-weight:600;">${escapeHtml(t.techniqueGroup || 'ทั่วไป')}</td>
        <td>
          <div><strong>${escapeHtml(t.title)}</strong></div>
          <div style="font-size:12px;color:#475569;margin-top:3px;">${escapeHtml(t.angle)}</div>
        </td>
        <td style="width:80px;text-align:center;font-weight:700;color:#b45309;">${
          typeof t.clickScore === 'number' ? `${t.clickScore.toFixed(1)}/10` : '-'
        }</td>
      </tr>`
    )
    .join('');

  const thumbnailsHtml = content.thumbnails
    .map(
      (th, i) => `
      <div style="border:1px solid #cbd5e1;border-radius:6px;padding:12px 14px;margin-bottom:10px;background:#f8fafc;">
        <p style="margin:0 0 6px 0;font-weight:700;color:#0f172a;">หน้าปกแบบที่ ${i + 1}: ${escapeHtml(th.concept)}</p>
        <p style="margin:0 0 4px 0;"><strong>ภาพหลัก / องค์ประกอบ:</strong> ${escapeHtml(th.visualElements)}</p>
        <p style="margin:0 0 4px 0;"><strong>ข้อความบนปก:</strong> ${escapeHtml(th.textOnThumbnail)}</p>
        ${th.colorScheme ? `<p style="margin:0 0 4px 0;"><strong>โทนสี:</strong> ${escapeHtml(th.colorScheme)}</p>` : ''}
        <p style="margin:0;color:#475569;"><strong>อารมณ์กระตุ้นคลิก:</strong> ${escapeHtml(th.emotionTrigger)}</p>
      </div>`
    )
    .join('');

  const abTestHtml = content.abTestPair
    ? `
    <div style="border:2px solid #0284c7;border-radius:6px;padding:14px;margin:16px 0;background:#f0f9ff;">
      <p style="margin:0 0 8px 0;font-weight:700;color:#0369a1;">ชุดทดสอบ A/B ที่เลือกไว้</p>
      <table>
        <thead>
          <tr>
            <th style="width:50%;">ชุด A</th>
            <th style="width:50%;">ชุด B</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td>
              <strong>ชื่อ:</strong> ${escapeHtml(content.abTestPair.pairA.title)}<br/>
              <strong>ปก:</strong> ${escapeHtml(content.abTestPair.pairA.thumbnailConcept)}<br/>
              <strong>ข้อความบนปก:</strong> ${escapeHtml(content.abTestPair.pairA.thumbnailText)}
            </td>
            <td>
              <strong>ชื่อ:</strong> ${escapeHtml(content.abTestPair.pairB.title)}<br/>
              <strong>ปก:</strong> ${escapeHtml(content.abTestPair.pairB.thumbnailConcept)}<br/>
              <strong>ข้อความบนปก:</strong> ${escapeHtml(content.abTestPair.pairB.thumbnailText)}
            </td>
          </tr>
        </tbody>
      </table>
    </div>`
    : '';

  const hooksHtml = content.hooks
    .map(
      (h, i) => `
      <div style="border:${h.isRecommended ? '2px solid #d97706' : '1px solid #cbd5e1'};border-radius:6px;padding:12px 14px;margin-bottom:10px;background:${h.isRecommended ? '#fffbeb' : '#ffffff'};">
        <p style="margin:0 0 6px 0;font-weight:700;color:#0f172a;">
          Hook #${i + 1} — ${escapeHtml(h.technique)} ${h.isRecommended ? '<span style="color:#b45309;">[แนะนำว่าดีที่สุด]</span>' : ''}
        </p>
        <p style="margin:0 0 4px 0;"><strong>บทพูดช่วงเปิดคลิป:</strong> "${escapeHtml(h.spokenLine)}"</p>
        <p style="margin:0 0 4px 0;"><strong>ภาพที่เห็น:</strong> ${escapeHtml(h.visualAction)}</p>
        <p style="margin:0 0 4px 0;"><strong>เหตุผลที่หยุดคนดูได้:</strong> ${escapeHtml(h.whyItWorks)}</p>
        ${h.recommendationReason ? `<p style="margin:0;color:#475569;"><strong>หมายเหตุ:</strong> ${escapeHtml(h.recommendationReason)}</p>` : ''}
      </div>`
    )
    .join('');

  const structureHtml = content.structure
    .map(
      (s) => `
      <tr>
        <td style="white-space:nowrap;font-weight:600;">${escapeHtml(s.timeRange)}</td>
        <td style="font-weight:600;">${escapeHtml(s.phase)}</td>
        <td>
          <div>${escapeHtml(s.summary)}</div>
          <div style="font-size:12px;color:#475569;margin-top:4px;">เป้าหมาย: ${escapeHtml(s.goal)}</div>
        </td>
        <td>
          <strong>${escapeHtml(s.retentionDeviceType)}</strong><br/>
          <span style="font-size:12px;color:#475569;">${escapeHtml(s.retentionDeviceDetail)}</span>
        </td>
      </tr>`
    )
    .join('');

  const scriptHtml = content.script
    .map(
      (line) => `
      <tr>
        <td style="white-space:nowrap;font-family:monospace;font-weight:600;color:#0f172a;">${escapeHtml(line.timestamp)}</td>
        <td style="color:#475569;font-size:13px;">${escapeHtml(line.speakerNote)}</td>
        <td style="font-size:15px;line-height:1.6;">${escapeHtml(line.spokenText)}</td>
        <td style="text-align:right;white-space:nowrap;color:#64748b;">${line.wordCount} คำ</td>
      </tr>`
    )
    .join('');

  const hasAnyImagePrompts = content.storyboard.some((sc) => Boolean(sc.imagePrompt));

  const storyboardHtml = content.storyboard
    .map(
      (scene) => `
      <tr>
        <td style="text-align:center;font-weight:700;">${scene.sceneNumber}</td>
        <td style="white-space:nowrap;font-family:monospace;">${escapeHtml(scene.timeRange)}</td>
        <td>${escapeHtml(scene.visualAndCamera)}</td>
        <td>${escapeHtml(scene.dialogue)}</td>
        <td><strong>${escapeHtml(scene.textOverlay)}</strong></td>
        <td>${escapeHtml(scene.soundAndMusic)}</td>
        <td>${escapeHtml(scene.editingNotes)}</td>
        ${
          hasAnyImagePrompts
            ? `<td style="font-family:monospace;font-size:12px;color:#334155;">${escapeHtml(
                scene.imagePrompt || '-'
              )}</td>`
            : ''
        }
      </tr>`
    )
    .join('');

  const checklistHtml = content.prePublishChecklist
    .map(
      (c) => `
      <li style="margin-bottom:6px;">
        <strong>[ ] ${escapeHtml(c.item)}</strong> — <span style="color:#475569;">${escapeHtml(c.reason)}</span>
      </li>`
    )
    .join('');

  // สร้าง HTML ของคลิปสั้นแต่ละคลิป (ถ้าเป็นโหมดหลายแพลตฟอร์ม)
  const shortClipsHtml = multiPlatform?.shortClips?.length
    ? multiPlatform.shortClips
        .map((sc) => {
          const scHasPrompts = sc.storyboard.some((s) => Boolean(s.imagePrompt));
          const scHooks = sc.hooks
            .map(
              (h, idx) => `
              <div style="border:${h.isRecommended ? '2px solid #d97706' : '1px solid #cbd5e1'};border-radius:6px;padding:10px 12px;margin-bottom:8px;background:${h.isRecommended ? '#fffbeb' : '#ffffff'};">
                <p style="margin:0 0 4px 0;font-weight:700;">Hook #${idx + 1} (${escapeHtml(h.technique)}) ${h.isRecommended ? '[แนะนำ]' : ''}</p>
                <p style="margin:0 0 4px 0;">"${escapeHtml(h.spokenLine)}"</p>
                <p style="margin:0;font-size:12px;color:#475569;">ภาพ: ${escapeHtml(h.visualAction)} · เหตุผล: ${escapeHtml(h.whyItWorks)}</p>
              </div>`
            )
            .join('');

          const scScript = sc.script
            .map(
              (line) => `
              <tr>
                <td style="white-space:nowrap;font-family:monospace;font-weight:600;">${escapeHtml(line.timestamp)}</td>
                <td style="color:#475569;font-size:12px;">${escapeHtml(line.speakerNote)}</td>
                <td>${escapeHtml(line.spokenText)}</td>
                <td style="text-align:right;white-space:nowrap;color:#64748b;">${line.wordCount} คำ</td>
              </tr>`
            )
            .join('');

          const scStoryboard = sc.storyboard
            .map(
              (scene) => `
              <tr>
                <td style="text-align:center;font-weight:700;">${scene.sceneNumber}</td>
                <td style="white-space:nowrap;font-family:monospace;">${escapeHtml(scene.timeRange)}</td>
                <td>${escapeHtml(scene.visualAndCamera)}</td>
                <td>${escapeHtml(scene.dialogue)}</td>
                <td><strong>${escapeHtml(scene.textOverlay)}</strong></td>
                <td>${escapeHtml(scene.soundAndMusic)}</td>
                <td>${escapeHtml(scene.editingNotes)}</td>
                ${
                  scHasPrompts
                    ? `<td style="font-family:monospace;font-size:12px;color:#334155;">${escapeHtml(
                        scene.imagePrompt || '-'
                      )}</td>`
                    : ''
                }
              </tr>`
            )
            .join('');

          const scAdaptations = sc.platformAdaptations
            .map(
              (ad) => `
              <tr>
                <td style="font-weight:700;width:130px;">${escapeHtml(ad.platformLabel)} (${escapeHtml(ad.aspectRatio)})</td>
                <td>${escapeHtml(ad.suggestedTitleOrCaption)}</td>
                <td>${escapeHtml(ad.cta)}</td>
                <td style="color:#0369a1;">${escapeHtml(ad.hashtags.join(' '))}</td>
              </tr>`
            )
            .join('');

          return `
            <hr style="margin:36px 0;border:none;border-top:3px solid #0f172a;" />
            <h2>คลิปสั้นที่ ${sc.clipNumber} (แนวตั้ง 9:16): ${escapeHtml(sc.title)}</h2>
            <p class="meta">
              ตัดมาจากช่วงคลิปหลัก: <strong>${escapeHtml(sc.sourceTimestampRange)}</strong> · ความยาวเป้าหมาย: <strong>${sc.targetDurationSeconds} วินาที</strong> (~${sc.totalEstimatedWords} คำ) · เหตุผลที่เลือก: ${escapeHtml(sc.whyThisSegment)}
            </p>

            <h3>CTA และแฮชแท็กแยกตามแพลตฟอร์ม</h3>
            <table>
              <thead>
                <tr>
                  <th>แพลตฟอร์ม</th>
                  <th>ชื่อคลิป / แคปชัน</th>
                  <th>CTA ปิดท้าย</th>
                  <th>แฮชแท็ก</th>
                </tr>
              </thead>
              <tbody>${scAdaptations}</tbody>
            </table>

            <h3>Hook 1-2 วินาทีแรก</h3>
            ${scHooks}

            <h3>สคริปต์คลิปสั้นที่ ${sc.clipNumber}</h3>
            <table>
              <thead>
                <tr>
                  <th style="width:100px;">เวลา</th>
                  <th style="width:130px;">จังหวะ / น้ำเสียง</th>
                  <th>บทพูด</th>
                  <th style="width:70px;text-align:right;">จำนวนคำ</th>
                </tr>
              </thead>
              <tbody>${scScript}</tbody>
            </table>

            <h3>สตอรี่บอร์ดแนวตั้ง (Safe Zone) — คลิปสั้นที่ ${sc.clipNumber}</h3>
            <table>
              <thead>
                <tr>
                  <th style="width:42px;">ฉาก</th>
                  <th style="width:95px;">ช่วงเวลา</th>
                  <th>ภาพ / มุมกล้อง</th>
                  <th>บทพูด</th>
                  <th>ข้อความบนจอ (Safe Zone)</th>
                  <th>เสียง / เพลง</th>
                  <th>หมายเหตุตัดต่อ</th>
                  ${scHasPrompts ? '<th>พรอมต์ภาพ (English)</th>' : ''}
                </tr>
              </thead>
              <tbody>${scStoryboard}</tbody>
            </table>
            ${buildVideoPromptPackHtml(
              sc.videoPromptPack,
              `ชุดพรอมต์วิดีโอ 10 วินาที — คลิปสั้นที่ ${sc.clipNumber}`
            )}
          `;
        })
        .join('')
    : '';

  const platformSummary = multiPlatform
    ? multiPlatform.selectedPlatforms
        .map((id) => {
          const cfg = getPlatformConfig(id, multiPlatform.facebookAspectRatio);
          return `${cfg.label} (${cfg.aspectRatio})`;
        })
        .join(', ')
    : `${platformCfg.label} (${platformCfg.aspectRatio})`;

  return `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <title>${escapeHtml(topic)} – สคริป+สตอรี่บอร์ด</title>
  <style>
    body { font-family: 'Noto Sans Thai', 'Sarabun', Arial, sans-serif; color: #0f172a; line-height: 1.6; max-width: 1020px; margin: 0 auto; padding: 24px; }
    h1 { font-size: 24px; margin: 0 0 6px 0; color: #0f172a; }
    h2 { font-size: 18px; margin: 28px 0 12px 0; padding-bottom: 6px; border-bottom: 2px solid #e2e8f0; color: #0f172a; }
    h3 { font-size: 15px; margin: 18px 0 8px 0; color: #1e293b; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 16px; font-size: 13px; }
    th, td { border: 1px solid #cbd5e1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background-color: #f1f5f9; font-weight: 700; color: #0f172a; }
    .meta { color: #475569; font-size: 14px; margin-bottom: 20px; }
  </style>
</head>
<body>
  <h1>${escapeHtml(topic)}</h1>
  <div class="meta">
    แพลตฟอร์ม: <strong>${escapeHtml(platformSummary)}</strong> ·
    ${channelProfileName ? `ช่อง: <strong>${escapeHtml(channelProfileName)}</strong> · ` : ''}
    ความยาวคลิปหลัก: <strong>${escapeHtml(durationLabel)}</strong> · จำนวนคำประมาณ: <strong>${content.totalEstimatedWords} คำ</strong> (${escapeHtml(content.targetDurationText)}) · วันที่สร้าง: ${escapeHtml(dateStr)}
    ${multiPlatform ? `<br/>โหมดหลายแพลตฟอร์ม: คลิปสั้น ${multiPlatform.shortCount} คลิป (${multiPlatform.shortDurationSeconds} วิ) · พรอมต์ภาพ: ${multiPlatform.sharedVisualPrompts ? 'ใช้ภาพแนวนอนร่วมกัน (ครอปกลางเป็นแนวตั้งได้)' : 'แยกสัดส่วนตามแต่ละแพลตฟอร์ม'}` : ''}
  </div>

  ${postingPlanHtml}

  ${multiPlatform ? '<hr style="margin:28px 0;border:none;border-top:3px solid #0f172a;" /><h2>ส่วนที่ 1: คลิปหลัก (แนวนอน 16:9)</h2>' : ''}

  <h2>1. Hook 5 แบบ (${escapeHtml(platformCfg.hookWindow)})</h2>
  ${hooksHtml}

  <h2>2. โครงเรื่องและจุดดึง Retention</h2>
  <table>
    <thead>
      <tr>
        <th style="width:110px;">ช่วงเวลา</th>
        <th style="width:130px;">ช่วง</th>
        <th>เนื้อหาและเป้าหมาย</th>
        <th style="width:210px;">Open Loop / Re-hook</th>
      </tr>
    </thead>
    <tbody>${structureHtml}</tbody>
  </table>

  <h2>3. สคริปต์เต็มพร้อม Timestamp</h2>
  <table>
    <thead>
      <tr>
        <th style="width:110px;">เวลา</th>
        <th style="width:140px;">จังหวะ / น้ำเสียง</th>
        <th>บทพูด</th>
        <th style="width:70px;text-align:right;">จำนวนคำ</th>
      </tr>
    </thead>
    <tbody>${scriptHtml}</tbody>
  </table>

  <h2>4. ตารางสตอรี่บอร์ด (Storyboard) ${hasAnyImagePrompts ? 'และพรอมต์ภาพประกอบ' : ''}</h2>
  ${
    content.masterVisualStyle
      ? `<p style="font-size:13px;color:#334155;margin-bottom:10px;"><strong>สไตล์ภาพหลัก (Master Visual Style):</strong> ${escapeHtml(content.masterVisualStyle)}</p>`
      : ''
  }
  <table>
    <thead>
      <tr>
        <th style="width:42px;">ฉาก</th>
        <th style="width:95px;">ช่วงเวลา</th>
        <th>ภาพ / มุมกล้อง / การเคลื่อนไหว</th>
        <th>บทพูด</th>
        <th>ข้อความบนจอ</th>
        <th>เสียงประกอบ / เพลง</th>
        <th>หมายเหตุตัดต่อ</th>
        ${hasAnyImagePrompts ? '<th>พรอมต์ภาพ (English AI Prompt)</th>' : ''}
      </tr>
    </thead>
    <tbody>${storyboardHtml}</tbody>
  </table>

  <h2>5. ชุดชื่อคลิป (${content.titles.length} แบบ)</h2>
  <table>
    <thead>
      <tr>
        <th style="width:42px;">#</th>
        <th style="width:140px;">เทคนิค</th>
        <th>ชื่อคลิปและเหตุผล</th>
        <th style="width:80px;text-align:center;">คะแนน</th>
      </tr>
    </thead>
    <tbody>${titlesHtml}</tbody>
  </table>

  <h2>6. ไอเดียภาพหน้าปก (${content.thumbnails.length} แบบ)</h2>
  ${thumbnailsHtml}
  ${abTestHtml}

  <h2>7. เช็กลิสต์ก่อนโพสต์</h2>
  <ul style="padding-left:20px;">${checklistHtml}</ul>

  ${buildVideoBibleHtml(content.videoBible)}
  ${buildVideoPromptPackHtml(content.videoPromptPack, multiPlatform ? 'ชุดพรอมต์วิดีโอ 10 วินาที — คลิปหลัก (16:9)' : 'ชุดพรอมต์วิดีโอ AI แบ่งช่วงละ 10 วินาที')}

  ${shortClipsHtml}
</body>
</html>`;
}

// ข้อความล้วนสำหรับปุ่ม "คัดลอกทั้งหมด"
export function buildPlainTextExport(
  topic: string,
  durationMinutes: number,
  content: GeneratedContent,
  platformId?: PlatformId,
  channelProfileName?: string,
  multiPlatform?: MultiPlatformData
): string {
  const platformCfg = getPlatformConfig(platformId, multiPlatform?.facebookAspectRatio);
  const lines: string[] = [];
  lines.push(`หัวข้อ: ${topic}`);
  if (multiPlatform) {
    lines.push(
      `โหมดหลายแพลตฟอร์ม: ${multiPlatform.selectedPlatforms
        .map((id) => getPlatformConfig(id, multiPlatform.facebookAspectRatio).label)
        .join(', ')}${channelProfileName ? ` | ช่อง: ${channelProfileName}` : ''}`
    );
  } else {
    lines.push(
      `แพลตฟอร์ม: ${platformCfg.label} (${platformCfg.aspectRatio})${channelProfileName ? ` | ช่อง: ${channelProfileName}` : ''}`
    );
  }
  lines.push(`ความยาวเป้าหมาย: ${formatDurationLabel(durationMinutes)} (${content.targetDurationText})`);
  lines.push('');

  if (multiPlatform?.postingPlan?.length) {
    lines.push('=== ตารางแผนโพสต์ ===');
    multiPlatform.postingPlan.forEach((row) => {
      lines.push(
        `${row.order}. [${row.daySchedule}] ${row.clipLabel} -> ${row.platformLabel} (${row.aspectRatio}, ${row.durationText}, ตัดจาก: ${row.sourceTimestampRange})\n   ชื่อ/แคปชัน: ${row.recommendedTitleOrCaption}\n   กลยุทธ์: ${row.strategyNote}`
      );
    });
    lines.push('');
  }

  lines.push('=== คลิปหลัก: 1. HOOK 5 แบบ ===');
  content.hooks.forEach((h, i) => {
    lines.push(
      `Hook #${i + 1} [${h.technique}]${h.isRecommended ? ' ★ แนะนำดีที่สุด' : ''}\n- บทพูด: "${h.spokenLine}"\n- ภาพ: ${h.visualAction}\n- เหตุผล: ${h.whyItWorks}`
    );
  });
  lines.push('');

  lines.push('=== 2. โครงเรื่อง ===');
  content.structure.forEach((s) => {
    lines.push(
      `[${s.timeRange}] ${s.phase} — ${s.summary}\n  เป้าหมาย: ${s.goal} | ${s.retentionDeviceType}: ${s.retentionDeviceDetail}`
    );
  });
  lines.push('');

  lines.push('=== 3. สคริปต์เต็ม ===');
  content.script.forEach((l) => {
    lines.push(`[${l.timestamp}] (${l.speakerNote}) ${l.spokenText}`);
  });
  lines.push('');

  lines.push('=== 4. สตอรี่บอร์ดและพรอมต์ภาพ ===');
  if (content.masterVisualStyle) {
    lines.push(`Master Visual Style: ${content.masterVisualStyle}`);
  }
  content.storyboard.forEach((sc) => {
    lines.push(
      `ฉาก ${sc.sceneNumber} [${sc.timeRange}]\n- ภาพ/มุมกล้อง: ${sc.visualAndCamera}\n- บทพูด: ${sc.dialogue}\n- ข้อความบนจอ: ${sc.textOverlay}\n- เสียง/เพลง: ${sc.soundAndMusic}\n- หมายเหตุตัดต่อ: ${sc.editingNotes}${sc.imagePrompt ? `\n- Image Prompt: ${sc.imagePrompt}` : ''}`
    );
  });
  lines.push('');

  lines.push(`=== 5. ชื่อคลิป ${content.titles.length} แบบ ===`);
  content.titles.forEach((t, i) => {
    const score = typeof t.clickScore === 'number' ? ` [คะแนน ${t.clickScore.toFixed(1)}/10]` : '';
    const group = t.techniqueGroup ? `[${t.techniqueGroup}] ` : '';
    lines.push(`${i + 1}. ${group}${t.title}${score} — ${t.angle}`);
  });
  lines.push('');

  lines.push(`=== 6. ไอเดียหน้าปก ${content.thumbnails.length} แบบ ===`);
  content.thumbnails.forEach((th, i) => {
    lines.push(
      `แบบ ${i + 1}: ${th.concept} | ข้อความบนปก: "${th.textOnThumbnail}"${th.colorScheme ? ` | สี: ${th.colorScheme}` : ''} | ภาพ: ${th.visualElements}`
    );
  });

  if (content.abTestPair) {
    lines.push('');
    lines.push('--- คู่ทดสอบ A/B ที่เลือก ---');
    lines.push(
      `ชุด A: ชื่อ "${content.abTestPair.pairA.title}" + ปก "${content.abTestPair.pairA.thumbnailConcept}" (${content.abTestPair.pairA.thumbnailText})`
    );
    lines.push(
      `ชุด B: ชื่อ "${content.abTestPair.pairB.title}" + ปก "${content.abTestPair.pairB.thumbnailConcept}" (${content.abTestPair.pairB.thumbnailText})`
    );
  }
  lines.push('');

  lines.push('=== 7. เช็กลิสต์ก่อนโพสต์ ===');
  content.prePublishChecklist.forEach((c) => {
    lines.push(`[ ] ${c.item} — ${c.reason}`);
  });

  if (content.videoBible) {
    lines.push('');
    lines.push('=== สมุดตัวละคร สมุดฉาก และสไตล์ภาพ (Video Bible) ===');
    lines.push(`Look Style: ${content.videoBible.lookStyle}`);
    content.videoBible.characters.forEach((c) => {
      lines.push(`[${c.code}] ${c.nameTh}: ${c.fixedDescription}`);
      lines.push(`  Front Portrait: ${c.referencePortraitPrompts.front}`);
      lines.push(`  3/4 Portrait: ${c.referencePortraitPrompts.threeQuarter}`);
      lines.push(`  Side Portrait: ${c.referencePortraitPrompts.sideProfile}`);
    });
    content.videoBible.locations.forEach((l) => {
      lines.push(`[${l.code}] ${l.nameTh}: ${l.fixedDescription}`);
    });
  }

  if (content.videoPromptPack?.segments?.length) {
    lines.push('');
    lines.push(`=== พรอมต์วิดีโอ AI 10 วินาที (${content.videoPromptPack.aspectRatio}) ===`);
    content.videoPromptPack.segments.forEach((seg) => {
      lines.push(
        `ช่วง ${seg.segmentNumber} (${seg.timeRange}) [${getVideoSegmentStatusLabel(seg.status)} · ครั้งที่เจน: ${seg.attemptCount ?? 0}]\n- Prompt: ${seg.fullPrompt}\n- Negative: ${seg.negativePrompt}\n- เสียง/บทพูด: ${seg.audioAndDialogue}${
          seg.isVoiceOver && seg.voiceOverTextTh && seg.voiceOverTextTh !== '-'
            ? `\n- บทอัดเสียง (VO): ${seg.voiceOverTextTh}`
            : ''
        }\n- เฟรมเริ่ม: ${seg.startFrameInstruction}\n- เฟรมจบ: ${seg.endFrameDescription}\n- ความต่อเนื่อง: ${seg.continuityNotesTh}\n- กันหน้าเพี้ยน: ${seg.faceDriftWarningTh}${
          seg.notesTh?.trim() ? `\n- หมายเหตุ: ${seg.notesTh.trim()}` : ''
        }`
      );
    });
  }

  if (multiPlatform?.shortClips?.length) {
    multiPlatform.shortClips.forEach((sc) => {
      lines.push('');
      lines.push(`==============================`);
      lines.push(`คลิปสั้นที่ ${sc.clipNumber} (แนวตั้ง 9:16): ${sc.title}`);
      lines.push(`ตัดมาจากช่วง: ${sc.sourceTimestampRange} | ความยาว: ${sc.targetDurationSeconds} วินาที`);
      lines.push(`เหตุผลที่เลือก: ${sc.whyThisSegment}`);
      lines.push('');
      lines.push('--- CTA & แฮชแท็กแต่ละแพลตฟอร์ม ---');
      sc.platformAdaptations.forEach((ad) => {
        lines.push(
          `[${ad.platformLabel} (${ad.aspectRatio})]\n  แคปชัน: ${ad.suggestedTitleOrCaption}\n  CTA: ${ad.cta}\n  แฮชแท็ก: ${ad.hashtags.join(' ')}`
        );
      });
      lines.push('');
      lines.push('--- Hook ใหม่ 1-2 วินาที ---');
      sc.hooks.forEach((h, i) => {
        lines.push(`Hook #${i + 1} [${h.technique}]${h.isRecommended ? ' ★ แนะนำ' : ''}: "${h.spokenLine}"`);
      });
      lines.push('');
      lines.push('--- สคริปต์คลิปสั้น ---');
      sc.script.forEach((l) => {
        lines.push(`[${l.timestamp}] (${l.speakerNote}) ${l.spokenText}`);
      });
      lines.push('');
      lines.push('--- สตอรี่บอร์ดแนวตั้ง ---');
      sc.storyboard.forEach((scene) => {
        lines.push(
          `ฉาก ${scene.sceneNumber} [${scene.timeRange}] ภาพ: ${scene.visualAndCamera} | ข้อความ: ${scene.textOverlay}${scene.imagePrompt ? ` | Prompt: ${scene.imagePrompt}` : ''}`
        );
      });
      if (sc.videoPromptPack?.segments?.length) {
        lines.push('');
        lines.push(`--- พรอมต์วิดีโอ AI 10 วินาที (คลิปสั้นที่ ${sc.clipNumber}) ---`);
        sc.videoPromptPack.segments.forEach((seg) => {
          lines.push(
            `ช่วง ${seg.segmentNumber} (${seg.timeRange}) [${getVideoSegmentStatusLabel(seg.status)} · ครั้งที่เจน: ${seg.attemptCount ?? 0}]\n- Prompt: ${seg.fullPrompt}\n- เสียง: ${seg.audioAndDialogue}\n- เฟรมเริ่ม: ${seg.startFrameInstruction} | เฟรมจบ: ${seg.endFrameDescription}${
              seg.notesTh?.trim() ? `\n- หมายเหตุ: ${seg.notesTh.trim()}` : ''
            }`
          );
        });
      }
    });
  }

  return lines.join('\n');
}

export function buildSectionCopyText(
  section: 'hooks' | 'structure' | 'script' | 'storyboard' | 'packaging',
  content: GeneratedContent
): string {
  switch (section) {
    case 'hooks':
      return content.hooks
        .map(
          (h, i) =>
            `Hook #${i + 1} (${h.technique})${h.isRecommended ? ' ★ แนะนำดีที่สุด' : ''}\nบทพูด: "${h.spokenLine}"\nภาพ: ${h.visualAction}\nเหตุผล: ${h.whyItWorks}`
        )
        .join('\n\n');
    case 'structure':
      return content.structure
        .map(
          (s) =>
            `[${s.timeRange}] ${s.phase}\nเป้าหมาย: ${s.goal}\nเนื้อหา: ${s.summary}\n${s.retentionDeviceType}: ${s.retentionDeviceDetail}`
        )
        .join('\n\n');
    case 'script':
      return content.script
        .map((l) => `[${l.timestamp}] (${l.speakerNote})\n${l.spokenText}`)
        .join('\n\n');
    case 'storyboard':
      return [
        content.masterVisualStyle ? `Master Visual Style: ${content.masterVisualStyle}\n` : '',
        ...content.storyboard.map(
          (sc) =>
            `ฉาก ${sc.sceneNumber} (${sc.timeRange})\nภาพ/มุมกล้อง: ${sc.visualAndCamera}\nบทพูด: ${sc.dialogue}\nText Overlay: ${sc.textOverlay}\nเสียง/เพลง: ${sc.soundAndMusic}\nตัดต่อ: ${sc.editingNotes}${sc.imagePrompt ? `\nImage Prompt: ${sc.imagePrompt}` : ''}`
        ),
      ]
        .filter(Boolean)
        .join('\n\n');
    case 'packaging':
      return [
        `ชื่อคลิป ${content.titles.length} แบบ:\n` +
          content.titles
            .map(
              (t, i) =>
                `${i + 1}. ${t.techniqueGroup ? `[${t.techniqueGroup}] ` : ''}${t.title}${typeof t.clickScore === 'number' ? ` (${t.clickScore.toFixed(1)}/10)` : ''} — ${t.angle}`
            )
            .join('\n'),
        `ไอเดียหน้าปก ${content.thumbnails.length} แบบ:\n` +
          content.thumbnails
            .map(
              (th, i) =>
                `${i + 1}. ${th.concept}\nภาพ: ${th.visualElements}\nข้อความ: ${th.textOnThumbnail}${th.colorScheme ? `\nสี: ${th.colorScheme}` : ''}`
            )
            .join('\n\n'),
        content.abTestPair
          ? `ชุดทดสอบ A/B:\nA: ${content.abTestPair.pairA.title} + ${content.abTestPair.pairA.thumbnailConcept}\nB: ${content.abTestPair.pairB.title} + ${content.abTestPair.pairB.thumbnailConcept}`
          : '',
        'เช็กลิสต์ก่อนโพสต์:\n' +
          content.prePublishChecklist.map((c) => `- ${c.item} (${c.reason})`).join('\n'),
      ]
        .filter(Boolean)
        .join('\n\n');
  }
}

export function buildAllImagePromptsText(
  content: GeneratedContent,
  multiPlatform?: MultiPlatformData
): string {
  const lines: string[] = [];
  if (content.masterVisualStyle) {
    lines.push(`Master Visual Style: ${content.masterVisualStyle}`);
    lines.push('');
  }
  const mainPrompts = content.storyboard.filter((sc) => Boolean(sc.imagePrompt));
  if (mainPrompts.length > 0) {
    if (multiPlatform) lines.push('=== คลิปหลัก (แนวนอน) ===');
    mainPrompts.forEach((sc) => {
      lines.push(`Scene ${sc.sceneNumber} (${sc.timeRange}):\n${sc.imagePrompt}`);
      lines.push('');
    });
  }
  if (multiPlatform?.shortClips?.length) {
    multiPlatform.shortClips.forEach((clip) => {
      const clipPrompts = clip.storyboard.filter((sc) => Boolean(sc.imagePrompt));
      if (clipPrompts.length > 0) {
        lines.push(`=== คลิปสั้นที่ ${clip.clipNumber}: ${clip.title} ===`);
        clipPrompts.forEach((sc) => {
          lines.push(`Scene ${sc.sceneNumber} (${sc.timeRange}):\n${sc.imagePrompt}`);
          lines.push('');
        });
      }
    });
  }
  return lines.join('\n').trim();
}
