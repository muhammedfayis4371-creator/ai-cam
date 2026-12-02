import { useEffect, useRef, useState } from 'react';
import type * as CocoSsd from '@tensorflow-models/coco-ssd';
import { PersonTracker } from '../services/heuristics';
import type {
  CameraStatus,
  DetectionZone,
  ModelStatus,
  TrackedPerson,
} from '../types/security';

const INFERENCE_INTERVAL_MS = 150; // ~6.6 FPS target within 5-10 FPS budget

export function useCocoSsd(params: {
  videoRef: React.RefObject<HTMLVideoElement | null>;
  cameraStatus: CameraStatus;
  sensitivity: number;
  detectionZone: DetectionZone;
  enabled: boolean;
}) {
  const { videoRef, cameraStatus, sensitivity, detectionZone, enabled } = params;

  const [modelStatus, setModelStatus] = useState<ModelStatus>('idle');
  const [tracks, setTracks] = useState<TrackedPerson[]>([]);
  const [fps, setFps] = useState<number>(0);

  const modelRef = useRef<CocoSsd.ObjectDetection | null>(null);
  const trackerRef = useRef(new PersonTracker());
  const isInferringRef = useRef(false);
  const lastRunRef = useRef(0);
  const sensitivityRef = useRef(sensitivity);
  const zoneRef = useRef(detectionZone);

  sensitivityRef.current = sensitivity;
  zoneRef.current = detectionZone;

  useEffect(() => {
    if (!enabled || cameraStatus !== 'ready') return;
    if (modelRef.current || modelStatus === 'loading') return;

    let cancelled = false;
    setModelStatus('loading');

    async function initModel() {
      try {
        const tf = await import('@tensorflow/tfjs');
        await tf.ready();
        const cocoSsd = await import('@tensorflow-models/coco-ssd');
        const loaded = await cocoSsd.load({ base: 'lite_mobilenet_v2' });
        if (!cancelled) {
          modelRef.current = loaded;
          setModelStatus('ready');
        }
      } catch {
        if (!cancelled) {
          setModelStatus('error');
        }
      }
    }

    void initModel();

    return () => {
      cancelled = true;
    };
  }, [cameraStatus, enabled, modelStatus]);

  useEffect(() => {
    if (!enabled || cameraStatus !== 'ready' || modelStatus !== 'ready') {
      trackerRef.current.reset();
      setTracks([]);
      setFps(0);
      return;
    }

    let rafId = 0;
    let cancelled = false;

    const loop = (ts: number) => {
      if (cancelled) return;
      rafId = requestAnimationFrame(loop);

      if (isInferringRef.current) return;
      if (ts - lastRunRef.current < INFERENCE_INTERVAL_MS) return;

      const video = videoRef.current;
      const model = modelRef.current;
      if (
        !video ||
        !model ||
        video.readyState < 2 ||
        video.videoWidth === 0 ||
        video.videoHeight === 0
      ) {
        return;
      }

      isInferringRef.current = true;
      const startTs = performance.now();
      const prevRun = lastRunRef.current;
      lastRunRef.current = ts;

      const minScore = Math.max(0.28, 0.72 - (sensitivityRef.current / 100) * 0.4);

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
              return {
                normBox: {
                  x: Math.max(0, x / vw),
                  y: Math.max(0, y / vh),
                  width: Math.min(1, w / vw),
                  height: Math.min(1, h / vh),
                },
                score: p.score,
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
            const instantFps = Math.min(10, Math.round(1000 / elapsed));
            setFps(instantFps);
          } else {
            const inferMs = performance.now() - startTs;
            setFps(inferMs > 0 ? Math.min(10, Math.round(1000 / Math.max(150, inferMs))) : 6);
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
  }, [cameraStatus, enabled, modelStatus, videoRef]);

  return {
    modelStatus,
    tracks,
    fps,
  };
}
