import type { ClusterPillar, RawWord, SessionPhase } from '../types/mindmap';
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  CX,
  CY,
  R_CORE,
  R_MID,
  R_OUTER_BASE,
  ROLE_LABELS,
  computeMindMapLayout,
  getInwardCurveControlPoint,
} from './mindMapLayout';

export interface ExportMindMapParams {
  title: string;
  phase: SessionPhase;
  words: RawWord[];
  clusters: ClusterPillar[];
  coreSentence: string;
  qaCount: number;
}

const FONT_SANS = '"Plus Jakarta Sans", "IBM Plex Sans KR", -apple-system, BlinkMacSystemFont, sans-serif';
const FONT_MONO = '"IBM Plex Mono", ui-monospace, SFMono-Regular, monospace';

function sanitizeFilename(name: string): string {
  const base = (name || '역마인드맵').trim().replace(/[\\/:*?"<>|]/g, '-').replace(/\s+/g, '-');
  return base || '역마인드맵';
}

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines: number
): string[] {
  const trimmed = text.trim();
  if (!trimmed) return [];

  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    const test = current + ch;
    if (ctx.measureText(test).width > maxWidth && current.length > 0) {
      // Try breaking at last space if reasonable
      const lastSpace = current.lastIndexOf(' ');
      if (lastSpace > current.length * 0.45) {
        lines.push(current.slice(0, lastSpace).trim());
        current = current.slice(lastSpace + 1) + ch;
      } else {
        lines.push(current.trim());
        current = ch;
      }
      if (lines.length === maxLines - 1) {
        // Remaining text goes into final line (truncated cleanly if needed)
        const rest = (current + trimmed.slice(i + 1)).trim();
        let finalLine = rest;
        if (ctx.measureText(finalLine).width > maxWidth) {
          while (finalLine.length > 1 && ctx.measureText(`${finalLine}…`).width > maxWidth) {
            finalLine = finalLine.slice(0, -1);
          }
          finalLine = `${finalLine}…`;
        }
        lines.push(finalLine);
        return lines;
      }
    } else {
      current = test;
    }
  }

  if (current.trim()) {
    lines.push(current.trim());
  }
  return lines;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
}

function drawArrowHead(
  ctx: CanvasRenderingContext2D,
  tipX: number,
  tipY: number,
  angle: number,
  size: number,
  color: string
) {
  ctx.save();
  ctx.translate(tipX, tipY);
  ctx.rotate(angle);
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-size, -size * 0.48);
  ctx.lineTo(-size, size * 0.48);
  ctx.closePath();
  ctx.fillStyle = color;
  ctx.fill();
  ctx.restore();
}

export async function exportMindMapAsPng(params: ExportMindMapParams): Promise<void> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready;
  }

  const scale = 2;
  const headerH = 68;
  const totalW = CANVAS_WIDTH;
  const totalH = CANVAS_HEIGHT + headerH;

  const canvas = document.createElement('canvas');
  canvas.width = totalW * scale;
  canvas.height = totalH * scale;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('이미지 캔버스를 초기화할 수 없습니다.');
  }

  ctx.scale(scale, scale);

  // 1. Background + Subtle Drafting Dot Grid
  ctx.fillStyle = '#F7F8FA';
  ctx.fillRect(0, 0, totalW, totalH);

  ctx.fillStyle = 'rgba(15, 23, 42, 0.08)';
  for (let gx = 16; gx < totalW; gx += 24) {
    for (let gy = headerH + 16; gy < totalH; gy += 24) {
      ctx.fillRect(gx, gy, 1.2, 1.2);
    }
  }

  // 2. Top Editorial Header Bar
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, totalW, headerH);
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(0, headerH);
  ctx.lineTo(totalW, headerH);
  ctx.stroke();

  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = '#0F172A';
  ctx.font = `700 18px ${FONT_SANS}`;
  ctx.fillText(params.title || '역 마인드맵', 28, 26);

  ctx.fillStyle = '#64748B';
  ctx.font = `500 12px ${FONT_SANS}`;
  const metaLine = `가장자리 단어 ${params.words.length}개  ·  수렴 축 ${params.clusters.length}개  ·  질문 ${params.qaCount}회`;
  ctx.fillText(metaLine, 28, 48);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#2563EB';
  ctx.font = `600 12px ${FONT_SANS}`;
  ctx.fillText('가장자리 원재료  →  중간 수렴 축  →  중심 한 문장', totalW - 28, 36);

  // Shift coordinate system down for radial stage
  ctx.save();
  ctx.translate(0, headerH);

  // 3. Concentric Architectural Guide Rings
  ctx.save();
  ctx.setLineDash([4, 6]);
  ctx.strokeStyle = '#CBD5E1';
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.arc(CX, CY, R_OUTER_BASE, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([2, 4]);
  ctx.beginPath();
  ctx.arc(CX, CY, R_MID, 0, Math.PI * 2);
  ctx.stroke();

  ctx.setLineDash([]);
  ctx.strokeStyle = '#DBEAFE';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.arc(CX, CY, R_CORE + 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 11px ${FONT_SANS}`;
  ctx.fillText('가장자리 · 흩어진 단어와 발견된 디테일', CX, CY - R_OUTER_BASE - 12);
  ctx.fillText('중간 수렴 축', CX, CY - R_MID - 10);

  const { positionedClusters, positionedWords } = computeMindMapLayout(params.clusters, params.words);

  // 4. Inward Flow Vectors / Arrows
  if (positionedClusters.length === 0) {
    positionedWords.forEach((w) => {
      const dx = CX - w.x;
      const dy = CY - w.y;
      const dist = Math.hypot(dx, dy) || 1;
      const targetX = CX - (dx / dist) * (R_CORE + 18);
      const targetY = CY - (dy / dist) * (R_CORE + 18);

      ctx.save();
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(w.x, w.y);
      ctx.lineTo(targetX, targetY);
      ctx.stroke();
      ctx.restore();

      drawArrowHead(ctx, targetX, targetY, Math.atan2(dy, dx), 7, '#94A3B8');
    });
  } else {
    // Outer word -> Middle cluster quadratic paths
    positionedWords.forEach((w) => {
      const targetCluster =
        positionedClusters.find((c) => c.id === w.clusterId) ?? positionedClusters[0];
      if (!targetCluster) return;

      const dx = targetCluster.x - w.x;
      const dy = targetCluster.y - w.y;
      const dist = Math.hypot(dx, dy) || 1;
      const endX = targetCluster.x - (dx / dist) * 42;
      const endY = targetCluster.y - (dy / dist) * 26;
      const { cxCtrl, cyCtrl } = getInwardCurveControlPoint(w.x, w.y, endX, endY, 0.18);

      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(w.x, w.y);
      ctx.quadraticCurveTo(cxCtrl, cyCtrl, endX, endY);
      ctx.stroke();

      const tangentAngle = Math.atan2(endY - cyCtrl, endX - cxCtrl);
      drawArrowHead(ctx, endX, endY, tangentAngle, 6.5, '#94A3B8');
    });

    // Middle cluster -> Center core trunks
    positionedClusters.forEach((c) => {
      const dx = CX - c.x;
      const dy = CY - c.y;
      const dist = Math.hypot(dx, dy) || 1;
      const startX = c.x + (dx / dist) * 44;
      const startY = c.y + (dy / dist) * 28;
      const endX = CX - (dx / dist) * (R_CORE + 16);
      const endY = CY - (dy / dist) * (R_CORE + 16);

      ctx.strokeStyle = '#64748B';
      ctx.lineWidth = 1.85;
      ctx.beginPath();
      ctx.moveTo(startX, startY);
      ctx.lineTo(endX, endY);
      ctx.stroke();

      drawArrowHead(ctx, endX, endY, Math.atan2(dy, dx), 7.5, '#64748B');
    });
  }

  // 5. Outer Rim Word Specimen Nodes
  positionedWords.forEach((w) => {
    const isDiscovered = w.source === 'answer';
    ctx.font = `500 13px ${FONT_SANS}`;
    const textWidth = Math.min(ctx.measureText(w.text).width, 144);
    const boxW = Math.max(textWidth + 24, 56);
    const boxH = isDiscovered ? 42 : 30;
    const bx = w.x - boxW / 2;
    const by = w.y - boxH / 2;

    drawRoundedRect(ctx, bx, by, boxW, boxH, 6);
    ctx.fillStyle = isDiscovered ? '#FFFBEB' : '#FFFFFF';
    ctx.fill();
    ctx.strokeStyle = isDiscovered ? '#FCD34D' : '#CBD5E1';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#0F172A';
    ctx.font = `500 13px ${FONT_SANS}`;
    const labelText =
      ctx.measureText(w.text).width > 144 ? `${w.text.slice(0, 10)}…` : w.text;
    ctx.fillText(labelText, w.x, isDiscovered ? by + 15 : w.y);

    if (isDiscovered) {
      ctx.fillStyle = '#B45309';
      ctx.font = `500 10px ${FONT_SANS}`;
      ctx.fillText('질문 발견', w.x, by + 31);
    }
  });

  // 6. Middle Ring Cluster Pillar Cards
  positionedClusters.forEach((c) => {
    const boxW = 144;
    const boxH = 48;
    const bx = c.x - boxW / 2;
    const by = c.y - boxH / 2;

    drawRoundedRect(ctx, bx, by, boxW, boxH, 6);
    ctx.fillStyle = '#F8FAFC';
    ctx.fill();
    ctx.strokeStyle = '#CBD5E1';
    ctx.lineWidth = 1.2;
    ctx.stroke();

    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#64748B';
    ctx.font = `500 10px ${FONT_SANS}`;
    ctx.fillText(ROLE_LABELS[c.role] ?? '수렴 축', c.x, by + 15);

    ctx.fillStyle = '#0F172A';
    ctx.font = `600 12px ${FONT_SANS}`;
    ctx.fillText(c.title, c.x, by + 33);
  });

  // 7. Center Core Circle & One-Sentence Synthesis
  ctx.beginPath();
  ctx.arc(CX, CY, R_CORE, 0, Math.PI * 2);
  ctx.fillStyle = '#FFFFFF';
  ctx.fill();
  ctx.strokeStyle = params.phase === 'questioning' ? '#2563EB' : '#CBD5E1';
  ctx.lineWidth = 2.2;
  ctx.stroke();

  const coreLabel =
    params.phase === 'braindump'
      ? `가장자리 ${params.words.length}단어`
      : params.qaCount === 0
        ? '잠정 중심 문장'
        : `수렴 ${params.qaCount}단계`;

  const displayCore =
    params.coreSentence.trim() || '가장자리 단어가 모이면 중심 한 문장이 형성됩니다';

  ctx.font = `600 14px ${FONT_SANS}`;
  const coreLines = wrapTextLines(ctx, displayCore, R_CORE * 1.56, 6);
  const lineHeight = 20;
  const blockHeight = coreLines.length * lineHeight;
  const startY = CY - blockHeight / 2 + 10;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#1D4ED8';
  ctx.font = `600 11px ${FONT_MONO}`;
  ctx.fillText(coreLabel, CX, startY - 20);

  ctx.fillStyle = '#0F172A';
  ctx.font = `600 14px ${FONT_SANS}`;
  coreLines.forEach((line, idx) => {
    ctx.fillText(line, CX, startY + idx * lineHeight);
  });

  ctx.restore();

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob((b) => resolve(b), 'image/png')
  );
  if (!blob) {
    throw new Error('PNG 이미지 파일을 생성하지 못했습니다.');
  }

  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFilename(params.title)}-역마인드맵.png`;
  link.click();
  URL.revokeObjectURL(url);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function wrapCharsRoughly(text: string, maxCharsPerLine: number, maxLines: number): string[] {
  const clean = text.trim();
  if (!clean) return [];
  const lines: string[] = [];
  let cursor = 0;
  while (cursor < clean.length && lines.length < maxLines) {
    const remaining = clean.slice(cursor);
    if (remaining.length <= maxCharsPerLine) {
      lines.push(remaining);
      break;
    }
    if (lines.length === maxLines - 1) {
      lines.push(`${remaining.slice(0, maxCharsPerLine - 1)}…`);
      break;
    }
    let splitAt = maxCharsPerLine;
    const spaceIdx = remaining.slice(0, maxCharsPerLine + 1).lastIndexOf(' ');
    if (spaceIdx > maxCharsPerLine * 0.45) {
      splitAt = spaceIdx;
    }
    lines.push(remaining.slice(0, splitAt).trim());
    cursor += splitAt;
    while (clean[cursor] === ' ') cursor++;
  }
  return lines;
}

export function exportMindMapAsSvg(params: ExportMindMapParams): void {
  const headerH = 68;
  const totalW = CANVAS_WIDTH;
  const totalH = CANVAS_HEIGHT + headerH;
  const { positionedClusters, positionedWords } = computeMindMapLayout(params.clusters, params.words);

  const lines: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${totalW}" height="${totalH}" viewBox="0 0 ${totalW} ${totalH}">`,
    `<defs>`,
    `  <pattern id="dot-grid" width="24" height="24" patternUnits="userSpaceOnUse">`,
    `    <circle cx="12" cy="12" r="0.9" fill="rgba(15,23,42,0.08)" />`,
    `  </pattern>`,
    `  <marker id="arrow-muted" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">`,
    `    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#94A3B8" />`,
    `  </marker>`,
    `  <marker id="arrow-trunk" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="6.5" markerHeight="6.5" orient="auto-start-reverse">`,
    `    <path d="M 0 1.5 L 9 5 L 0 8.5 z" fill="#64748B" />`,
    `  </marker>`,
    `</defs>`,
    `<rect width="${totalW}" height="${totalH}" fill="#F7F8FA" />`,
    `<rect y="${headerH}" width="${totalW}" height="${CANVAS_HEIGHT}" fill="url(#dot-grid)" />`,
    `<rect width="${totalW}" height="${headerH}" fill="#FFFFFF" />`,
    `<line x1="0" y1="${headerH}" x2="${totalW}" y2="${headerH}" stroke="#E2E8F0" stroke-width="1" />`,
    `<text x="28" y="28" font-family=${escapeXml(FONT_SANS)} font-size="18" font-weight="700" fill="#0F172A">${escapeXml(params.title || '역 마인드맵')}</text>`,
    `<text x="28" y="49" font-family=${escapeXml(FONT_SANS)} font-size="12" font-weight="500" fill="#64748B">${escapeXml(`가장자리 단어 ${params.words.length}개 · 수렴 축 ${params.clusters.length}개 · 질문 ${params.qaCount}회`)}</text>`,
    `<text x="${totalW - 28}" y="38" text-anchor="end" font-family=${escapeXml(FONT_SANS)} font-size="12" font-weight="600" fill="#2563EB">가장자리 원재료 → 중간 수렴 축 → 중심 한 문장</text>`,
    `<g transform="translate(0, ${headerH})">`,
    `  <circle cx="${CX}" cy="${CY}" r="${R_OUTER_BASE}" fill="none" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="4 6" />`,
    `  <circle cx="${CX}" cy="${CY}" r="${R_MID}" fill="none" stroke="#CBD5E1" stroke-width="1" stroke-dasharray="2 4" />`,
    `  <circle cx="${CX}" cy="${CY}" r="${R_CORE + 12}" fill="none" stroke="#DBEAFE" stroke-width="1.5" />`,
    `  <text x="${CX}" y="${CY - R_OUTER_BASE - 12}" text-anchor="middle" font-family=${escapeXml(FONT_SANS)} font-size="11" font-weight="500" fill="#94A3B8">가장자리 · 흩어진 단어와 발견된 디테일</text>`,
    `  <text x="${CX}" y="${CY - R_MID - 10}" text-anchor="middle" font-family=${escapeXml(FONT_SANS)} font-size="11" font-weight="500" fill="#94A3B8">중간 수렴 축</text>`,
  ];

  if (positionedClusters.length === 0) {
    positionedWords.forEach((w) => {
      const dx = CX - w.x;
      const dy = CY - w.y;
      const dist = Math.hypot(dx, dy) || 1;
      const tx = CX - (dx / dist) * (R_CORE + 18);
      const ty = CY - (dy / dist) * (R_CORE + 18);
      lines.push(
        `  <line x1="${w.x.toFixed(1)}" y1="${w.y.toFixed(1)}" x2="${tx.toFixed(1)}" y2="${ty.toFixed(1)}" stroke="#CBD5E1" stroke-width="1.2" stroke-dasharray="3 4" marker-end="url(#arrow-muted)" />`
      );
    });
  } else {
    positionedWords.forEach((w) => {
      const targetCluster =
        positionedClusters.find((c) => c.id === w.clusterId) ?? positionedClusters[0];
      if (!targetCluster) return;
      const dx = targetCluster.x - w.x;
      const dy = targetCluster.y - w.y;
      const dist = Math.hypot(dx, dy) || 1;
      const ex = targetCluster.x - (dx / dist) * 42;
      const ey = targetCluster.y - (dy / dist) * 26;
      const { cxCtrl, cyCtrl } = getInwardCurveControlPoint(w.x, w.y, ex, ey, 0.18);
      lines.push(
        `  <path d="M ${w.x.toFixed(1)} ${w.y.toFixed(1)} Q ${cxCtrl.toFixed(1)} ${cyCtrl.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}" fill="none" stroke="#CBD5E1" stroke-width="1.25" marker-end="url(#arrow-muted)" />`
      );
    });

    positionedClusters.forEach((c) => {
      const dx = CX - c.x;
      const dy = CY - c.y;
      const dist = Math.hypot(dx, dy) || 1;
      const sx = c.x + (dx / dist) * 44;
      const sy = c.y + (dy / dist) * 28;
      const ex = CX - (dx / dist) * (R_CORE + 16);
      const ey = CY - (dy / dist) * (R_CORE + 16);
      lines.push(
        `  <line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${ex.toFixed(1)}" y2="${ey.toFixed(1)}" stroke="#64748B" stroke-width="1.8" marker-end="url(#arrow-trunk)" />`
      );
    });
  }

  positionedWords.forEach((w) => {
    const isDiscovered = w.source === 'answer';
    const estWidth = Math.min(Math.max(w.text.length * 13 + 28, 60), 168);
    const boxH = isDiscovered ? 42 : 30;
    const bx = w.x - estWidth / 2;
    const by = w.y - boxH / 2;
    lines.push(
      `  <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="${estWidth}" height="${boxH}" rx="6" fill="${isDiscovered ? '#FFFBEB' : '#FFFFFF'}" stroke="${isDiscovered ? '#FCD34D' : '#CBD5E1'}" stroke-width="1" />`,
      `  <text x="${w.x.toFixed(1)}" y="${(isDiscovered ? by + 16 : w.y + 4).toFixed(1)}" text-anchor="middle" font-family=${escapeXml(FONT_SANS)} font-size="13" font-weight="500" fill="#0F172A">${escapeXml(w.text)}</text>`
    );
    if (isDiscovered) {
      lines.push(
        `  <text x="${w.x.toFixed(1)}" y="${(by + 33).toFixed(1)}" text-anchor="middle" font-family=${escapeXml(FONT_SANS)} font-size="10" font-weight="500" fill="#B45309">질문 발견</text>`
      );
    }
  });

  positionedClusters.forEach((c) => {
    const bx = c.x - 72;
    const by = c.y - 24;
    lines.push(
      `  <rect x="${bx.toFixed(1)}" y="${by.toFixed(1)}" width="144" height="48" rx="6" fill="#F8FAFC" stroke="#CBD5E1" stroke-width="1.2" />`,
      `  <text x="${c.x.toFixed(1)}" y="${(by + 16).toFixed(1)}" text-anchor="middle" font-family=${escapeXml(FONT_SANS)} font-size="10" font-weight="500" fill="#64748B">${escapeXml(ROLE_LABELS[c.role] ?? '수렴 축')}</text>`,
      `  <text x="${c.x.toFixed(1)}" y="${(by + 35).toFixed(1)}" text-anchor="middle" font-family=${escapeXml(FONT_SANS)} font-size="12" font-weight="600" fill="#0F172A">${escapeXml(c.title)}</text>`
    );
  });

  const coreLabel =
    params.phase === 'braindump'
      ? `가장자리 ${params.words.length}단어`
      : params.qaCount === 0
        ? '잠정 중심 문장'
        : `수렴 ${params.qaCount}단계`;
  const displayCore =
    params.coreSentence.trim() || '가장자리 단어가 모이면 중심 한 문장이 형성됩니다';
  const coreLines = wrapCharsRoughly(displayCore, 15, 6);
  const startY = CY - (coreLines.length * 20) / 2 + 12;

  lines.push(
    `  <circle cx="${CX}" cy="${CY}" r="${R_CORE}" fill="#FFFFFF" stroke="${params.phase === 'questioning' ? '#2563EB' : '#CBD5E1'}" stroke-width="2.2" />`,
    `  <text x="${CX}" y="${(startY - 20).toFixed(1)}" text-anchor="middle" font-family=${escapeXml(FONT_MONO)} font-size="11" font-weight="600" fill="#1D4ED8">${escapeXml(coreLabel)}</text>`
  );
  coreLines.forEach((line, idx) => {
    lines.push(
      `  <text x="${CX}" y="${(startY + idx * 20).toFixed(1)}" text-anchor="middle" font-family=${escapeXml(FONT_SANS)} font-size="14" font-weight="600" fill="#0F172A">${escapeXml(line)}</text>`
    );
  });

  lines.push(`</g>`, `</svg>`);

  const blob = new Blob([lines.join('\n')], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `${sanitizeFilename(params.title)}-역마인드맵.svg`;
  link.click();
  URL.revokeObjectURL(url);
}
