import { useEffect, useRef } from 'react';
import type { FacingMode } from '../hooks/useCameraFeed';
import {
  drawDetectionZoneOverlay,
  drawFallbackBackdrop,
  drawMotionHighlightLines,
  drawPersonOverlay,
  drawSimulatedPersonSilhouette,
  drawTracksOnContext,
  mapNormBoxToCoverRect,
  type MediaFitMode,
} from '../services/overlayRenderer';
import type {
  ActiveAlertState,
  CameraStatus,
  DetectionZone,
  MediaSourceMode,
  MotionAnalysis,
  TrackedPerson,
} from '../types/security';

interface CameraCanvasProps {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  imageRef: React.RefObject<HTMLImageElement | null>;
  cameraStatus: CameraStatus;
  sourceMode: MediaSourceMode;
  uploadedImageUrl: string | null;
  onImageLoaded: () => void;
  facingMode: FacingMode;
  tracks: TrackedPerson[];
  motion: MotionAnalysis;
  activeAlert: ActiveAlertState | null;
  detectionZone: DetectionZone;
  onUpdateZone: (zone: DetectionZone) => void;
}

export function CameraCanvas({
  videoRef,
  imageRef,
  cameraStatus,
  sourceMode,
  uploadedImageUrl,
  onImageLoaded,
  facingMode,
  tracks,
  motion,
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

  const mirrored = sourceMode === 'camera' && facingMode === 'user';
  const hasLiveMedia = cameraStatus === 'ready';
  const fitMode: MediaFitMode = sourceMode === 'camera' ? 'cover' : 'contain';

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
      const img = imageRef.current;

      let srcW = w;
      let srcH = h;
      if (sourceMode === 'image-file' && img && img.naturalWidth > 0) {
        srcW = img.naturalWidth;
        srcH = img.naturalHeight;
      } else if (hasLiveMedia && video && video.videoWidth > 0) {
        srcW = video.videoWidth;
        srcH = video.videoHeight;
      }

      if (!hasLiveMedia) {
        const statusLabel =
          cameraStatus === 'initializing'
            ? 'INITIALIZING CAMERA SENSOR...'
            : cameraStatus === 'denied'
              ? 'CAMERA DENIED • UPLOAD FILE OR SIMULATE'
              : 'NO CAMERA • UPLOAD FILE OR SIMULATE';
        drawFallbackBackdrop(ctx, w, h, ts, statusLabel);
      }

      drawDetectionZoneOverlay(
        ctx,
        detectionZone,
        w,
        h,
        activeAlert !== null,
      );

      // Draw real-time human motion highlighting lines
      if (sourceMode !== 'image-file') {
        drawMotionHighlightLines(
          ctx,
          motion,
          srcW,
          srcH,
          w,
          h,
          mirrored,
          fitMode,
          activeAlert !== null,
        );
      }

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
        mirrored,
        ts,
        fitMode,
      );

      if (activeAlert && mergedTracks.length === 0 && activeAlert.targetBox) {
        const rect = mapNormBoxToCoverRect(
          activeAlert.targetBox,
          srcW,
          srcH,
          w,
          h,
          mirrored,
          fitMode,
        );
        if (!hasLiveMedia && activeAlert.source === 'simulation') {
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
    fitMode,
    hasLiveMedia,
    imageRef,
    mirrored,
    motion,
    sourceMode,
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
        className={`h-full w-full transition-opacity duration-300 ${
          fitMode === 'contain' ? 'object-contain' : 'object-cover'
        } ${
          hasLiveMedia && sourceMode !== 'image-file'
            ? 'opacity-100'
            : 'opacity-0 pointer-events-none'
        } ${mirrored ? '-scale-x-100' : ''}`}
      />

      {sourceMode === 'image-file' && uploadedImageUrl && (
        <img
          ref={imageRef}
          src={uploadedImageUrl}
          alt="Uploaded security footage frame"
          onLoad={onImageLoaded}
          className="absolute inset-0 h-full w-full object-contain"
        />
      )}

      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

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
