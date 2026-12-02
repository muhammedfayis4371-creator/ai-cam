import type { ActiveAlertState, NormBox } from '../types/security';
import {
  drawFallbackBackdrop,
  drawPersonOverlay,
  drawSimulatedPersonSilhouette,
  mapNormBoxToCoverRect,
} from './overlayRenderer';

export function captureBurnedInSnapshot(params: {
  video: HTMLVideoElement | null;
  mirrored: boolean;
  alert: ActiveAlertState;
  fallbackTargetBox?: NormBox | null;
}): string {
  const { video, mirrored, alert, fallbackTargetBox } = params;
  const width = 640;
  const height = 480;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const hasLiveVideo =
    video !== null &&
    video.readyState >= 2 &&
    video.videoWidth > 0 &&
    video.videoHeight > 0;

  let srcW = width;
  let srcH = height;

  if (hasLiveVideo && video) {
    srcW = video.videoWidth;
    srcH = video.videoHeight;

    // Draw video using object-cover geometry
    const srcAspect = srcW / srcH;
    const dstAspect = width / height;
    let drawW = width;
    let drawH = height;
    let offsetX = 0;
    let offsetY = 0;

    if (srcAspect > dstAspect) {
      drawH = height;
      drawW = height * srcAspect;
      offsetX = (width - drawW) * 0.5;
    } else {
      drawW = width;
      drawH = width / srcAspect;
      offsetY = (height - drawH) * 0.5;
    }

    ctx.save();
    if (mirrored) {
      ctx.translate(width, 0);
      ctx.scale(-1, 1);
    }
    ctx.drawImage(video, offsetX, offsetY, drawW, drawH);
    ctx.restore();
  } else {
    drawFallbackBackdrop(
      ctx,
      width,
      height,
      Date.now(),
      'SIMULATION / OFFLINE SNAPSHOT',
    );
  }

  const targetBox = alert.targetBox ?? fallbackTargetBox ?? {
    x: 0.26,
    y: 0.22,
    width: 0.44,
    height: 0.62,
  };

  const rect = mapNormBoxToCoverRect(
    targetBox,
    srcW,
    srcH,
    width,
    height,
    hasLiveVideo ? mirrored : false,
  );

  if (!hasLiveVideo && alert.source === 'simulation') {
    drawSimulatedPersonSilhouette(ctx, rect);
  }

  drawPersonOverlay(ctx, rect, {
    alerted: true,
    label: alert.actionLabel,
    confidence: alert.confidence,
    inZone: true,
    pulsePhase: 0,
  });

  // Burn in tactical timestamp watermark
  const stamp = new Date(alert.triggeredAt).toLocaleString();
  const badgeText = `SENTINEL CAM • ${stamp} • ${Math.round(alert.confidence * 100)}%`;
  ctx.save();
  ctx.fillStyle = 'rgba(2, 6, 23, 0.82)';
  ctx.fillRect(0, height - 28, width, 28);
  ctx.fillStyle = '#fca5a5';
  ctx.font = '600 11px ui-monospace, SFMono-Regular, Menlo, monospace';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, 12, height - 14);
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.82);
}
