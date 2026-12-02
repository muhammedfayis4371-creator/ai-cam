import { useCallback, useEffect, useRef, useState } from 'react';
import type * as CocoSsd from '@tensorflow-models/coco-ssd';
import { PersonTracker } from '../services/heuristics';
import { FrameMotionAnalyzer } from '../services/motionAnalyzer';
import type {
  CameraStatus,
  DetectionZone,
  MediaSourceMode,
  ModelStatus,
  MotionAnalysis,
  TrackedPerson,
} from '../types/security';

const INFERENCE_INTERVAL_MS = 150; // ~6.6 FPS target within 5-10 FPS budget
const EMPTY_MOTION: MotionAnalysis = { segments: [], energy: 0, motionBox: null };

export function useCocoSsd(params: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  imageRef: React.RefObject<HTMLImageElement | null>;
  cameraStatus: CameraStatus;
  sourceMode: MediaSourceMode;
  fileRevision: number;
  sensitivity: number;
  detectionZone: DetectionZone;
  enabled: boolean;
}) {
  const {
    videoRef,
    imageRef,
    cameraStatus,
    sourceMode,
    fileRevision,
    sensitivity,
    detectionZone,
    enabled,
  } = params;

  const [modelStatus, setModelStatus] = useState<ModelStatus>('idle');
  const [tracks, setTracks] = useState<TrackedPerson[]>([]);
  const [motion, setMotion] = useState<MotionAnalysis>(EMPTY_MOTION);
  const [fps, setFps] = useState<number>(0);

  const modelRef = useRef<CocoSsd.ObjectDetection | null>(null);
  const modelLoadingRef = useRef(false);
  const trackerRef = useRef(new PersonTracker());
  const motionAnalyzerRef = useRef(new FrameMotionAnalyzer());
  const isInferringRef = useRef(false);
  const lastRunRef = useRef(0);
  const sensitivityRef = useRef(sensitivity);
  const zoneRef = useRef(detectionZone);

  sensitivityRef.current = sensitivity;
  zoneRef.current = detectionZone;

  // Reset motion & tracks whenever source changes
  useEffect(() => {
    trackerRef.current.reset();
    motionAnalyzerRef.current.reset();
    setTracks([]);
    setMotion(EMPTY_MOTION);
  }, [sourceMode, fileRevision]);

  // Load TensorFlow.js + coco-ssd once when media is ready (never cancel on status state update)
  useEffect(() => {
    if (!enabled || cameraStatus !== 'ready') return;
    if (modelRef.current || modelLoadingRef.current) return;

    let unmounted = false;
    modelLoadingRef.current = true;
    setModelStatus('loading');

    async function initModel() {
      try {
        const tf = await import('@tensorflow/tfjs');
        await tf.ready();
        const cocoSsd = await import('@tensorflow-models/coco-ssd');
        const loaded = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
        if (!unmounted) {
          modelRef.current = loaded;
          setModelStatus('ready');
        }
      } catch {
        if (!unmounted) {
          setModelStatus('error');
        }
      } finally {
        modelLoadingRef.current = false;
      }
    }

    void initModel();

    return () => {
      unmounted = true;
    };
  }, [cameraStatus, enabled]);

  // Run single-shot detection on uploaded static images
  const detectStaticImage = useCallback(async () => {
    const img = imageRef.current;
    const model = modelRef.current;
    if (!img || !model || !img.complete || !img.naturalWidth) return;

    const minScore = Math.max(0.25, 0.7 - (sensitivityRef.current / 100) * 0.42);
    try {
      const predictions = await model.detect(img, 10, minScore);
      const iw = img.naturalWidth;
      const ih = img.naturalHeight;
      const rawPeople = predictions
        .filter((p) => p.class === 'person')
        .map((p) => {
          const [x, y, w, h] = p.bbox;
          return {
            normBox: {
              x: Math.max(0, x / iw),
              y: Math.max(0, y / ih),
              width: Math.min(1, w / iw),
              height: Math.min(1, h / ih),
            },
            score: p.score,
            localMotion: 0,
          };
        });
      const nextTracks = trackerRef.current.update(
        rawPeople,
        Date.now(),
        zoneRef.current,
      );
      setTracks(nextTracks);
    } catch {
      // Ignore transient detection error
    }
  }, [imageRef]);

  useEffect(() => {
    if (sourceMode === 'image-file' && modelStatus === 'ready') {
      void detectStaticImage();
    }
  }, [sourceMode, fileRevision, modelStatus, sensitivity, detectionZone, detectStaticImage]);

  // Real-time loop for live camera AND uploaded video files (runs motion highlight lines even while model loads)
  useEffect(() => {
    if (!enabled || cameraStatus !== 'ready' || sourceMode === 'image-file') {
      if (sourceMode !== 'image-file') {
        trackerRef.current.reset();
        setTracks([]);
        setFps(0);
      }
      return;
    }

    let rafId = 0;
    let cancelled = false;

    const loop = (ts: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(loop);

      if (ts - lastRunRef.current < INFERENCE_INTERVAL_MS) return;

      const video = videoRef.current;
      if (
        !video ||
        video.readyState < 2 ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        return;
      }

      const prevRun = lastRunRef.current;
      lastRunRef.current = ts;

      // Always compute fast frame-diff motion highlight lines (works immediately!)
      const nextMotion = motionAnalyzerRef.current.analyze(
        video,
        sensitivityRef.current,
      );
      setMotion(nextMotion);

      const model = modelRef.current;
      if (!model || isInferringRef.current) {
        return;
      }

      isInferringRef.current = true;
      const startTs = performance.now();
      const minScore = Math.max(0.25, 0.7 - (sensitivityRef.current / 100) * 0.42);

      void model
        .detect(video, 8, minScore)
        .then((predictions) => {
          if (cancelled) return;
          const vw = video.videoWidth;
          const vh = video.videoHeight;
          const rawPeople = predictions
            .filter((p) => p.class === 'person')
            .map((p) => {
              const [x, y, w, h] = p.bbox;
              const normBox = {
                x: Math.max(0, x / vw),
                y: Math.max(0, y / vh),
                width: Math.min(1, w / vw),
                height: Math.min(1, h / vh),
              };
              return {
                normBox,
                score: p.score,
                localMotion: motionAnalyzerRef.current.sampleBoxMotion(normBox),
              };
            });

          const nextTracks = trackerRef.current.update(
            rawPeople,
            Date.now(),
            zoneRef.current,
          );
          setTracks(nextTracks);

          if (prevRun > 0) {
            const elapsed = Math.max(1, ts - prevRun);
            setFps(Math.min(10, Math.round(1000 / elapsed)));
          } else {
            const inferMs = performance.now() - startTs;
            setFps(
              inferMs > 0
                ? Math.min(10, Math.round(1000 / Math.max(150, inferMs)))
                : 6,
            );
          }
        })
        .catch(() => {
          // Ignore transient frame inference errors
        })
        .finally(() => {
          isInferringRef.current = false;
        });
    };

    rafId = requestAnimationFrame(loop);

    return () => {
      cancelled = true;
      cancelAnimationFrame(rafId);
    };
  }, [cameraStatus, enabled, sourceMode, videoRef]);

  return {
    modelStatus,
    tracks,
    motion,
    fps,
    detectStaticImage,
  };
}
