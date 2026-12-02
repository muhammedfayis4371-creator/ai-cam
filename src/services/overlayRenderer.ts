import type {
  DetectionZone,
  MotionAnalysis,
  NormBox,
  TrackedPerson,
} from '../types/security';

export interface RenderBoxRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export type MediaFitMode = 'cover' | 'contain';

function computeMediaTransform(
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  fitMode: MediaFitMode,
) {
  if (!srcWidth || !srcHeight || !dstWidth || !dstHeight) {
    return { drawW: dstWidth, drawH: dstHeight, offsetX: 0, offsetY: 0 };
  }

  const srcAspect = srcWidth / srcHeight;
  const dstAspect = dstWidth / dstHeight;

  let drawW = dstWidth;
  let drawH = dstHeight;
  let offsetX = 0;
  let offsetY = 0;

  const useWidthFit =
    fitMode === 'cover' ? srcAspect <= dstAspect : srcAspect > dstAspect;

  if (useWidthFit) {
    drawW = dstWidth;
    drawH = dstWidth / srcAspect;
    offsetY = (dstHeight - drawH) * 0.5;
  } else {
    drawH = dstHeight;
    drawW = dstHeight * srcAspect;
    offsetX = (dstWidth - drawW) * 0.5;
  }

  return { drawW, drawH, offsetX, offsetY };
}

export function mapNormPointToCanvas(
  nx: number,
  ny: number,
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  mirrored = false,
  fitMode: MediaFitMode = 'cover',
): { x: number; y: number } {
  const { drawW, drawH, offsetX, offsetY } = computeMediaTransform(
    srcWidth,
    srcHeight,
    dstWidth,
    dstHeight,
    fitMode,
  );
  const px = mirrored ? 1 - nx : nx;
  return {
    x: offsetX + px * drawW,
    y: offsetY + ny * drawH,
  };
}

/**
 * Computes normalized 0..1 box mapped onto a target canvas using object-cover or object-contain geometry.
 */
export function mapNormBoxToCoverRect(
  normBox: NormBox,
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  mirrored = false,
  fitMode: MediaFitMode = 'cover',
): RenderBoxRect {
  const { drawW, drawH, offsetX, offsetY } = computeMediaTransform(
    srcWidth,
    srcHeight,
    dstWidth,
    dstHeight,
    fitMode,
  );

  const rawX = mirrored ? 1 - (normBox.x + normBox.width) : normBox.x;

  return {
    x: offsetX + rawX * drawW,
    y: offsetY + normBox.y * drawH,
    width: normBox.width * drawW,
    height: normBox.height * drawH,
  };
}

export function drawCornerBrackets(
  ctx: CanvasRenderingContext2D,
  rect: RenderBoxRect,
  color: string,
  lineWidth: number,
  bracketLen: number,
): void {
  const { x, y, width, height } = rect;
  const len = Math.min(bracketLen, width * 0.32, height * 0.32);

  ctx.save();
  ctx.strokeStyle = color;
  ctx.lineWidth = lineWidth;
  ctx.lineCap = 'square';

  ctx.beginPath();
  ctx.moveTo(x, y + len);
  ctx.lineTo(x, y);
  ctx.lineTo(x + len, y);

  ctx.moveTo(x + width - len, y);
  ctx.lineTo(x + width, y);
  ctx.lineTo(x + width, y + len);

  ctx.moveTo(x + width, y + height - len);
  ctx.lineTo(x + width, y + height);
  ctx.lineTo(x + width - len, y + height);

  ctx.moveTo(x + len, y + height);
  ctx.lineTo(x, y + height);
  ctx.lineTo(x, y + height - len);
  ctx.stroke();
  ctx.restore();
}

/**
 * Draws glowing contour & perimeter highlight lines around detected human movement.
 */
export function drawMotionHighlightLines(
  ctx: CanvasRenderingContext2D,
  motion: MotionAnalysis,
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  mirrored: boolean,
  fitMode: MediaFitMode,
  alerted: boolean,
): void {
  if (motion.segments.length === 0) return;

  ctx.save();
  ctx.lineCap = 'round';

  for (const seg of motion.segments) {
    const p1 = mapNormPointToCanvas(
      seg.x1,
      seg.y1,
      srcWidth,
      srcHeight,
      dstWidth,
      dstHeight,
      mirrored,
      fitMode,
    );
    const p2 = mapNormPointToCanvas(
      seg.x2,
      seg.y2,
      srcWidth,
      srcHeight,
      dstWidth,
      dstHeight,
      mirrored,
      fitMode,
    );

    const alpha = Math.min(0.95, 0.38 + seg.intensity * 0.62);
    if (alerted || seg.intensity > 0.72) {
      ctx.strokeStyle = `rgba(239, 68, 68, ${alpha.toFixed(2)})`;
      ctx.shadowColor = 'rgba(239, 68, 68, 0.85)';
      ctx.shadowBlur = 8;
      ctx.lineWidth = 2.4;
    } else if (seg.intensity > 0.45) {
      ctx.strokeStyle = `rgba(250, 204, 21, ${alpha.toFixed(2)})`;
      ctx.shadowColor = 'rgba(250, 204, 21, 0.65)';
      ctx.shadowBlur = 6;
      ctx.lineWidth = 2;
    } else {
      ctx.strokeStyle = `rgba(34, 211, 238, ${alpha.toFixed(2)})`;
      ctx.shadowColor = 'rgba(34, 211, 238, 0.55)';
      ctx.shadowBlur = 5;
      ctx.lineWidth = 1.6;
    }

    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
  }

  ctx.restore();
}

export function drawPersonMovementTrail(
  ctx: CanvasRenderingContext2D,
  person: TrackedPerson,
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  mirrored: boolean,
  fitMode: MediaFitMode,
): void {
  if (person.trail.length < 2) return;

  ctx.save();
  const points = person.trail.map((pt) =>
    mapNormPointToCanvas(
      pt.x,
      pt.y,
      srcWidth,
      srcHeight,
      dstWidth,
      dstHeight,
      mirrored,
      fitMode,
    ),
  );

  // Draw glowing segmented trail lines fading from oldest to newest
  for (let i = 1; i < points.length; i++) {
    const progress = i / (points.length - 1);
    ctx.strokeStyle = person.isAlerted
      ? `rgba(248, 113, 113, ${(0.25 + progress * 0.75).toFixed(2)})`
      : `rgba(34, 211, 238, ${(0.2 + progress * 0.75).toFixed(2)})`;
    ctx.lineWidth = 1.5 + progress * 2.2;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(points[i - 1].x, points[i - 1].y);
    ctx.lineTo(points[i].x, points[i].y);
    ctx.stroke();
  }

  // Draw forward velocity vector line from latest centroid
  const last = points[points.length - 1];
  const prev = points[points.length - 2];
  const vx = (last.x - prev.x) * 2.2;
  const vy = (last.y - prev.y) * 2.2;
  if (Math.hypot(vx, vy) > 4) {
    ctx.strokeStyle = person.isAlerted ? '#fca5a5' : '#67e8f9';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(last.x, last.y);
    ctx.lineTo(last.x + vx, last.y + vy);
    ctx.stroke();

    ctx.fillStyle = person.isAlerted ? '#ef4444' : '#22d3ee';
    ctx.beginPath();
    ctx.arc(last.x + vx, last.y + vy, 3.2, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}

export function drawPersonOverlay(
  ctx: CanvasRenderingContext2D,
  rect: RenderBoxRect,
  options: {
    alerted: boolean;
    label: string;
    confidence?: number;
    inZone?: boolean;
    pulsePhase?: number;
    localMotion?: number;
  },
): void {
  const {
    alerted,
    label,
    confidence,
    inZone = true,
    pulsePhase = 0,
    localMotion = 0,
  } = options;
  const { x, y, width, height } = rect;

  ctx.save();

  if (alerted) {
    const pulseAlpha = 0.22 + 0.14 * Math.sin(pulsePhase * 0.01);
    ctx.fillStyle = `rgba(239, 68, 68, ${pulseAlpha.toFixed(3)})`;
    ctx.fillRect(x, y, width, height);

    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 2.5;
    ctx.shadowColor = 'rgba(239, 68, 68, 0.9)';
    ctx.shadowBlur = 14;
    ctx.strokeRect(x, y, width, height);
    ctx.shadowBlur = 0;

    drawCornerBrackets(ctx, rect, '#fca5a5', 4, 20);

    const tagText = `⚠️ ALERT: ${label.toUpperCase()}`;
    ctx.font = '700 12px ui-monospace, SFMono-Regular, Menlo, monospace';
    const textMetrics = ctx.measureText(tagText);
    const padX = 10;
    const tagW = Math.min(ctx.canvas.width - 16, textMetrics.width + padX * 2);
    const tagH = 26;
    const tagX = Math.max(8, Math.min(x, ctx.canvas.width - tagW - 8));
    const tagY = Math.max(8, y - tagH - 8);

    ctx.fillStyle = '#dc2626';
    ctx.beginPath();
    ctx.roundRect(tagX, tagY, tagW, tagH, 6);
    ctx.fill();

    ctx.strokeStyle = '#fecaca';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.fillStyle = '#ffffff';
    ctx.textBaseline = 'middle';
    ctx.fillText(tagText, tagX + padX, tagY + tagH / 2, tagW - padX * 2);
  } else {
    const movingHighlight = localMotion > 0.25;
    const stroke = !inZone
      ? 'rgba(148, 163, 184, 0.45)'
      : movingHighlight
        ? 'rgba(250, 204, 21, 0.95)'
        : 'rgba(34, 211, 238, 0.9)';
    ctx.strokeStyle = stroke;
    ctx.lineWidth = movingHighlight ? 2.2 : 1.75;
    ctx.strokeRect(x, y, width, height);

    if (inZone) {
      drawCornerBrackets(
        ctx,
        rect,
        movingHighlight ? '#fde047' : '#67e8f9',
        2.5,
        12,
      );
    }

    const pct =
      typeof confidence === 'number' ? ` ${Math.round(confidence * 100)}%` : '';
    const motionTag = movingHighlight ? ' • MOVING' : '';
    const pillText = `${label}${pct}${motionTag}`;
    ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
    const textMetrics = ctx.measureText(pillText);
    const padX = 7;
    const tagW = textMetrics.width + padX * 2;
    const tagH = 20;
    const tagX = Math.max(4, Math.min(x, ctx.canvas.width - tagW - 4));
    const tagY = Math.max(4, y - tagH - 4);

    ctx.fillStyle = inZone
      ? movingHighlight
        ? 'rgba(113, 63, 18, 0.88)'
        : 'rgba(8, 51, 68, 0.86)'
      : 'rgba(15, 23, 42, 0.72)';
    ctx.beginPath();
    ctx.roundRect(tagX, tagY, tagW, tagH, 4);
    ctx.fill();

    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = inZone
      ? movingHighlight
        ? '#fef08a'
        : '#a5f3fc'
      : '#94a3b8';
    ctx.textBaseline = 'middle';
    ctx.fillText(pillText, tagX + padX, tagY + tagH / 2);
  }

  ctx.restore();
}

export function drawDetectionZoneOverlay(
  ctx: CanvasRenderingContext2D,
  zone: DetectionZone,
  width: number,
  height: number,
  alertActive: boolean,
): void {
  if (!zone.enabled) return;

  const zx = zone.x * width;
  const zy = zone.y * height;
  const zw = zone.width * width;
  const zh = zone.height * height;

  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.42)';
  ctx.beginPath();
  ctx.rect(0, 0, width, height);
  ctx.rect(zx, zy, zw, zh);
  ctx.fill('evenodd');

  ctx.strokeStyle = alertActive
    ? 'rgba(239, 68, 68, 0.9)'
    : 'rgba(34, 211, 238, 0.75)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([8, 6]);
  ctx.strokeRect(zx, zy, zw, zh);
  ctx.setLineDash([]);

  drawCornerBrackets(
    ctx,
    { x: zx, y: zy, width: zw, height: zh },
    alertActive ? '#ef4444' : '#22d3ee',
    3,
    18,
  );

  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, monospace';
  const label = 'ACTIVE ZONE';
  const tw = ctx.measureText(label).width;
  ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
  ctx.fillRect(zx + 6, Math.max(4, zy - 18), tw + 10, 16);
  ctx.fillStyle = alertActive ? '#fca5a5' : '#67e8f9';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, zx + 11, Math.max(12, zy - 10));
  ctx.restore();
}

export function drawFallbackBackdrop(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  timeMs: number,
  statusText: string,
): void {
  ctx.save();
  const grad = ctx.createLinearGradient(0, 0, 0, height);
  grad.addColorStop(0, '#020617');
  grad.addColorStop(0.5, '#0f172a');
  grad.addColorStop(1, '#020617');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  ctx.strokeStyle = 'rgba(30, 41, 59, 0.65)';
  ctx.lineWidth = 1;
  const step = 36;
  for (let gx = 0; gx < width; gx += step) {
    ctx.beginPath();
    ctx.moveTo(gx, 0);
    ctx.lineTo(gx, height);
    ctx.stroke();
  }
  for (let gy = 0; gy < height; gy += step) {
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(width, gy);
    ctx.stroke();
  }

  const sweepY = ((timeMs * 0.08) % (height + 80)) - 40;
  const sweepGrad = ctx.createLinearGradient(0, sweepY - 30, 0, sweepY + 30);
  sweepGrad.addColorStop(0, 'rgba(34, 211, 238, 0)');
  sweepGrad.addColorStop(0.5, 'rgba(34, 211, 238, 0.14)');
  sweepGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
  ctx.fillStyle = sweepGrad;
  ctx.fillRect(0, sweepY - 30, width, 60);

  const cx = width * 0.5;
  const cy = height * 0.48;
  ctx.strokeStyle = 'rgba(56, 189, 248, 0.25)';
  ctx.lineWidth = 1.25;
  ctx.beginPath();
  ctx.arc(cx, cy, 44, 0, Math.PI * 2);
  ctx.moveTo(cx - 58, cy);
  ctx.lineTo(cx - 24, cy);
  ctx.moveTo(cx + 24, cy);
  ctx.lineTo(cx + 58, cy);
  ctx.moveTo(cx, cy - 58);
  ctx.lineTo(cx, cy - 24);
  ctx.moveTo(cx, cy + 24);
  ctx.lineTo(cx, cy + 58);
  ctx.stroke();

  ctx.fillStyle = 'rgba(148, 163, 184, 0.78)';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textAlign = 'center';
  ctx.fillText(statusText, cx, cy + 72);
  ctx.restore();
}

export function drawSimulatedPersonSilhouette(
  ctx: CanvasRenderingContext2D,
  rect: RenderBoxRect,
): void {
  const { x, y, width, height } = rect;
  const cx = x + width * 0.5;
  ctx.save();
  ctx.fillStyle = 'rgba(239, 68, 68, 0.14)';
  ctx.strokeStyle = 'rgba(248, 113, 113, 0.55)';
  ctx.lineWidth = 1.5;

  const headR = Math.min(width, height) * 0.13;
  ctx.beginPath();
  ctx.arc(cx, y + height * 0.18, headR, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.roundRect(
    cx - width * 0.24,
    y + height * 0.32,
    width * 0.48,
    height * 0.42,
    12,
  );
  ctx.fill();
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(cx + width * 0.2, y + height * 0.4);
  ctx.lineTo(cx + width * 0.46, y + height * 0.46);
  ctx.lineWidth = 8;
  ctx.lineCap = 'round';
  ctx.stroke();
  ctx.restore();
}

export function drawTracksOnContext(
  ctx: CanvasRenderingContext2D,
  tracks: TrackedPerson[],
  srcWidth: number,
  srcHeight: number,
  dstWidth: number,
  dstHeight: number,
  mirrored: boolean,
  pulsePhase: number,
  fitMode: MediaFitMode = 'cover',
): void {
  for (const person of tracks) {
    drawPersonMovementTrail(
      ctx,
      person,
      srcWidth,
      srcHeight,
      dstWidth,
      dstHeight,
      mirrored,
      fitMode,
    );

    const rect = mapNormBoxToCoverRect(
      person.normBox,
      srcWidth,
      srcHeight,
      dstWidth,
      dstHeight,
      mirrored,
      fitMode,
    );
    drawPersonOverlay(ctx, rect, {
      alerted: person.isAlerted,
      label: person.isAlerted ? person.alertLabel || 'ALERT' : 'Person',
      confidence: person.score,
      inZone: person.inZone,
      pulsePhase,
      localMotion: person.localMotion,
    });
  }
}
