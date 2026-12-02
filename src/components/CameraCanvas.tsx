import { useEffect, useRef } from 'react';
import type { FacingMode } from '../hooks/useCameraFeed';
import {
  drawDetectionZoneOverlay,
  drawFallbackBackdrop,
  drawPersonOverlay,
  drawSimulatedPersonSilhouette,
  drawTracksOnContext,
  mapNormBoxToCoverRect,
} from '../services/overlayRenderer';
import type {
  ActiveAlertState,
  CameraStatus,
  DetectionZone,
  TrackedPerson,
} from '../types/security';

interface CameraCanvasProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraStatus: CameraStatus;
  facingMode: FacingMode;
  tracks: TrackedPerson[];
  activeAlert: ActiveAlertState | null;
  detectionZone: DetectionZone;
  onUpdateZone: (zone: DetectionZone) => void;
}

export function CameraCanvas({
  videoRef,
  cameraStatus,
  facingMode,
  tracks,
  activeAlert,
  detectionZone,
  onUpdateZone,
}: CameraCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const dragStateRef = useRef<{
    startX: number;
    startY: number;
    origZone: DetectionZone;
  } | null>(null);

  const mirrored = facingMode === 'user';
  const hasLiveVideo = cameraStatus === 'ready';

  // Sync canvas dimensions to container viewport
  useEffect(() => {
    const container = containerRef.current;
    const canvas = canvasRef.current;
    if (!container || !canvas) return;

    const syncSize = () => {
      const rect = container.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
    };

    syncSize();
    const observer = new ResizeObserver(syncSize);
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  // Render live overlay loop (smooth pulse when alerted or fallback radar sweep)
  useEffect(() => {
    let rafId = 0;

    const render = (ts: number) => {
      rafId = requestAnimationFrame(render);
      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const video = videoRef.current;
      const srcW =
        hasLiveVideo && video && video.videoWidth > 0 ? video.videoWidth : w;
      const srcH =
        hasLiveVideo && video && video.videoHeight > 0 ? video.videoHeight : h;

      if (!hasLiveVideo) {
        const statusLabel =
          cameraStatus === 'initializing'
            ? 'INITIALIZING CAMERA SENSOR...'
            : cameraStatus === 'denied'
              ? 'CAMERA DENIED • SIMULATION READY'
              : 'NO CAMERA SENSOR • SIMULATION READY';
        drawFallbackBackdrop(ctx, w, h, ts, statusLabel);
      }

      drawDetectionZoneOverlay(
        ctx,
        detectionZone,
        w,
        h,
        activeAlert !== null,
      );

      // Render normal tracked people (cyan boxes), highlighting any alerted match
      const mergedTracks: TrackedPerson[] = tracks.map((person) => {
        if (!activeAlert) return person;
        return {
          ...person,
          isAlerted: true,
          alertLabel: activeAlert.actionLabel,
        };
      });

      drawTracksOnContext(
        ctx,
        mergedTracks,
        srcW,
        srcH,
        w,
        h,
        hasLiveVideo ? mirrored : false,
        ts,
      );

      // If an alert is active and there is no live tracked person box (e.g. Simulate Match or Gemini box)
      if (activeAlert && mergedTracks.length === 0 && activeAlert.targetBox) {
        const rect = mapNormBoxToCoverRect(
          activeAlert.targetBox,
          srcW,
          srcH,
          w,
          h,
          hasLiveVideo ? mirrored : false,
        );
        if (!hasLiveVideo && activeAlert.source === 'simulation') {
          drawSimulatedPersonSilhouette(ctx, rect);
        }
        drawPersonOverlay(ctx, rect, {
          alerted: true,
          label: activeAlert.actionLabel,
          confidence: activeAlert.confidence,
          inZone: true,
          pulsePhase: ts,
        });
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [
    activeAlert,
    cameraStatus,
    detectionZone,
    hasLiveVideo,
    mirrored,
    tracks,
    videoRef,
  ]);

  const handleZonePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!detectionZone.enabled) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      origZone: detectionZone,
    };
  };

  const handleZonePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragStateRef.current;
    const container = containerRef.current;
    if (!drag || !container) return;

    const rect = container.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const dx = (e.clientX - drag.startX) / rect.width;
    const dy = (e.clientY - drag.startY) / rect.height;

    const nextX = Math.max(
      0.02,
      Math.min(0.98 - drag.origZone.width, drag.origZone.x + dx),
    );
    const nextY = Math.max(
      0.12,
      Math.min(0.84 - drag.origZone.height, drag.origZone.y + dy),
    );

    onUpdateZone({
      ...drag.origZone,
      x: nextX,
      y: nextY,
    });
  };

  const handleZonePointerUp = () => {
    dragStateRef.current = null;
  };

  return (
    <div
      ref={containerRef}
      className="relative h-full w-full overflow-hidden bg-slate-950"
    >
      <video
        ref={videoRef}
        playsInline
        muted
        autoPlay
        className={`h-full w-full object-cover transition-opacity duration-300 ${
          hasLiveVideo ? 'opacity-100' : 'opacity-0'
        } ${mirrored ? '-scale-x-100' : ''}`}
      />

      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Draggable Detection Zone handle when enabled */}
      {detectionZone.enabled && (
        <div
          role="region"
          aria-label="Drag detection zone"
          onPointerDown={handleZonePointerDown}
          onPointerMove={handleZonePointerMove}
          onPointerUp={handleZonePointerUp}
          onPointerCancel={handleZonePointerUp}
          style={{
            left: `${detectionZone.x * 100}%`,
            top: `${detectionZone.y * 100}%`,
            width: `${detectionZone.width * 100}%`,
            height: `${detectionZone.height * 100}%`,
          }}
          className="absolute z-10 cursor-move touch-none rounded-sm border border-transparent"
        >
          <span className="pointer-events-none absolute bottom-1.5 right-2 rounded bg-slate-950/75 px-1.5 py-0.5 font-mono text-[10px] text-cyan-300">
            DRAG ZONE
          </span>
        </div>
      )}
    </div>
  );
}
