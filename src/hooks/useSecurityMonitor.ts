import { useCallback, useEffect, useRef, useState } from 'react';
import {
  playWarningSiren,
  speakAlertWarning,
  stopAlertsAudio,
  unlockAudio,
} from '../services/audioAlert';
import {
  analyzeActionSequence,
  captureFrameFromSource,
  VisionApiError,
} from '../services/geminiVision';
import {
  evaluateHeuristics,
  geminiBoxToNormBox,
} from '../services/heuristics';
import { captureBurnedInSnapshot } from '../services/snapshot';
import {
  clearAllAlerts,
  deleteAlertById,
  loadAlerts,
  saveAlert,
} from '../services/storage';
import type {
  ActiveAlertState,
  AlertRecord,
  AlertSource,
  AppSettings,
  MediaSourceMode,
  MotionAnalysis,
  NormBox,
  TrackedPerson,
  VisionStatus,
} from '../types/security';

const VISION_CADENCE_MS = 2500;
const FRAME_GAP_MS = 500;
const ALERT_DISPLAY_MS = 4500;

export function useSecurityMonitor(params: {
  settings: AppSettings;
  tracks: TrackedPerson[];
  motion: MotionAnalysis;
  videoRef: React.RefObject<HTMLVideoElement | null>;
  imageRef: React.RefObject<HTMLImageElement | null>;
  sourceMode: MediaSourceMode;
  fileRevision: number;
  mirrored: boolean;
}) {
  const {
    settings,
    tracks,
    motion,
    videoRef,
    imageRef,
    sourceMode,
    fileRevision,
    mirrored,
  } = params;

  const [isArmed, setIsArmed] = useState(false);
  const [activeAlert, setActiveAlert] = useState<ActiveAlertState | null>(null);
  const [alerts, setAlerts] = useState<AlertRecord[]>([]);
  const [visionStatus, setVisionStatus] = useState<VisionStatus>('standby');
  const [visionNote, setVisionNote] = useState<string>('');

  const lastAlertSavedAtRef = useRef<number>(0);
  const lastVisionRunAtRef = useRef<number>(0);
  const visionBusyRef = useRef<boolean>(false);
  const abortControllerRef = useRef<AbortController | null>(null);
  const alertClearTimerRef = useRef<number | null>(null);
  const isArmedRef = useRef(isArmed);
  const settingsRef = useRef(settings);
  const tracksRef = useRef(tracks);
  const sourceModeRef = useRef(sourceMode);
  const mirroredRef = useRef(mirrored);

  isArmedRef.current = isArmed;
  settingsRef.current = settings;
  tracksRef.current = tracks;
  sourceModeRef.current = sourceMode;
  mirroredRef.current = mirrored;

  // Hydrate saved alert history on mount
  useEffect(() => {
    void loadAlerts().then(setAlerts).catch(() => {});
  }, []);

  const scheduleAlertClear = useCallback(() => {
    if (alertClearTimerRef.current !== null) {
      window.clearTimeout(alertClearTimerRef.current);
    }
    alertClearTimerRef.current = window.setTimeout(() => {
      setActiveAlert(null);
      alertClearTimerRef.current = null;
    }, ALERT_DISPLAY_MS);
  }, []);

  const triggerAlert = useCallback(
    (payload: {
      actionLabel: string;
      source: AlertSource;
      confidence: number;
      reason: string;
      targetBox: NormBox | null;
      bypassCooldown?: boolean;
    }) => {
      const now = Date.now();
      const cooldownMs = Math.max(1, settingsRef.current.cooldownSeconds) * 1000;
      const inCooldown = now - lastAlertSavedAtRef.current < cooldownMs;

      if (!payload.bypassCooldown && inCooldown) {
        return;
      }

      lastAlertSavedAtRef.current = now;

      const nextActive: ActiveAlertState = {
        actionLabel: payload.actionLabel,
        source: payload.source,
        confidence: payload.confidence,
        reason: payload.reason,
        triggeredAt: now,
        targetBox: payload.targetBox,
      };
      setActiveAlert(nextActive);
      scheduleAlertClear();

      if (settingsRef.current.soundEnabled) {
        playWarningSiren();
      }
      if (settingsRef.current.voiceEnabled) {
        speakAlertWarning(payload.actionLabel);
      }

      const activeMediaEl =
        sourceModeRef.current === 'image-file'
          ? imageRef.current
          : videoRef.current;

      const snapshotDataUrl = captureBurnedInSnapshot({
        media: activeMediaEl,
        mirrored: mirroredRef.current,
        alert: nextActive,
        fallbackTargetBox: payload.targetBox,
      });

      const record: AlertRecord = {
        id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
        timestamp: now,
        actionLabel: payload.actionLabel,
        source: payload.source,
        confidence: payload.confidence,
        reason: payload.reason,
        snapshotDataUrl,
      };

      setAlerts((prev) => [record, ...prev].slice(0, 50));
      void saveAlert(record);
    },
    [imageRef, scheduleAlertClear, videoRef],
  );

  // Evaluate local heuristics (loitering, velocity, and human motion lines) while Armed
  useEffect(() => {
    if (!isArmed) return;
    if (tracks.length === 0 && !motion.motionBox) return;

    const trigger = evaluateHeuristics(tracks, motion, {
      loiteringEnabled: settings.loiteringEnabled,
      loiteringSeconds: settings.loiteringSeconds,
      velocityEnabled: settings.velocityEnabled,
      sensitivity: settings.sensitivity,
      zone: settings.detectionZone,
    });

    if (trigger) {
      triggerAlert({
        actionLabel:
          trigger.kind === 'loitering'
            ? 'Suspicious Loitering'
            : trigger.kind === 'motion'
              ? 'Suspicious Human Movement'
              : 'Sudden High-Velocity Motion',
        source: trigger.kind,
        confidence: trigger.confidence,
        reason: trigger.reason,
        targetBox: trigger.box,
      });
    }
  }, [
    isArmed,
    tracks,
    motion,
    settings.loiteringEnabled,
    settings.loiteringSeconds,
    settings.velocityEnabled,
    settings.sensitivity,
    settings.detectionZone,
    triggerAlert,
  ]);

  // Analyze uploaded static image once when Armed or newly uploaded
  const analyzeStaticImageNow = useCallback(async () => {
    const img = imageRef.current;
    const watchTarget = settingsRef.current.watchFor.trim();
    if (!img || !img.complete || !img.naturalWidth) return;

    if (!settingsRef.current.geminiApiKey.trim()) {
      const firstPerson = tracksRef.current.find((t) => t.inZone);
      if (firstPerson) {
        triggerAlert({
          actionLabel: watchTarget || 'Person Detected in Upload',
          source: 'motion',
          confidence: firstPerson.score,
          reason: 'Person detected in uploaded image (add Gemini key for action matching)',
          targetBox: firstPerson.normBox,
          bypassCooldown: true,
        });
      }
      return;
    }

    const frame = captureFrameFromSource(img);
    if (!frame || !watchTarget) return;

    visionBusyRef.current = true;
    setVisionStatus('analyzing');
    setVisionNote(`Analyzing uploaded photo for "${watchTarget}"...`);

    try {
      const result = await analyzeActionSequence({
        apiKey: settingsRef.current.geminiApiKey,
        watchFor: watchTarget,
        frames: [frame],
        sensitivity: settingsRef.current.sensitivity,
      });

      const minConfidence = Math.max(
        0.35,
        0.85 - (settingsRef.current.sensitivity / 100) * 0.45,
      );

      if (result.matched && result.confidence >= minConfidence) {
        const parsedBox =
          geminiBoxToNormBox(result.person_box) ??
          tracksRef.current.find((t) => t.inZone)?.normBox ??
          null;
        triggerAlert({
          actionLabel: watchTarget,
          source: 'gemini',
          confidence: result.confidence,
          reason: result.reason,
          targetBox: parsedBox,
          bypassCooldown: true,
        });
        setVisionStatus('standby');
        setVisionNote(`Matched: ${result.reason}`);
      } else {
        setVisionStatus('standby');
        setVisionNote(`Photo clear (${Math.round(result.confidence * 100)}%)`);
      }
    } catch (err) {
      if (err instanceof VisionApiError) {
        setVisionStatus(
          err.kind === 'auth'
            ? 'auth-error'
            : err.kind === 'rate-limit'
              ? 'rate-limited'
              : 'network-error',
        );
        setVisionNote(err.message);
      }
    } finally {
      visionBusyRef.current = false;
    }
  }, [imageRef, triggerAlert]);

  useEffect(() => {
    if (isArmed && sourceMode === 'image-file') {
      void analyzeStaticImageNow();
    }
  }, [isArmed, sourceMode, fileRevision, analyzeStaticImageNow]);

  // Throttled 2-frame Gemini Vision check every 2.5s for live camera or uploaded video
  useEffect(() => {
    if (!isArmed || sourceMode === 'image-file') {
      if (!isArmed) {
        setVisionStatus('standby');
        setVisionNote('');
        abortControllerRef.current?.abort();
        visionBusyRef.current = false;
      }
      return;
    }

    const hasApiKey = settings.geminiApiKey.trim().length > 0;
    if (!hasApiKey) {
      setVisionStatus('heuristic-only');
      setVisionNote('No API key — using local heuristics');
      return;
    }

    setVisionStatus('standby');
    setVisionNote('Vision AI armed — waiting for person');

    const intervalId = window.setInterval(() => {
      if (!isArmedRef.current || visionBusyRef.current) return;

      const inZonePeople = tracksRef.current.filter((t) => t.inZone);
      if (inZonePeople.length === 0) return;

      const now = Date.now();
      if (now - lastVisionRunAtRef.current < VISION_CADENCE_MS) return;

      const video = videoRef.current;
      if (!video || video.readyState < 2) return;

      const watchTarget = settingsRef.current.watchFor.trim();
      if (!watchTarget) return;

      visionBusyRef.current = true;
      lastVisionRunAtRef.current = now;

      const controller = new AbortController();
      abortControllerRef.current = controller;

      void (async () => {
        try {
          setVisionStatus('capturing');
          setVisionNote('Capturing 2-frame strip...');

          const frame1 = captureFrameFromSource(video);
          if (!frame1) return;

          await new Promise<void>((resolve) => {
            window.setTimeout(resolve, FRAME_GAP_MS);
          });

          if (!isArmedRef.current || controller.signal.aborted) return;

          const frame2 = captureFrameFromSource(video);
          const frames = frame2 ? [frame1, frame2] : [frame1];

          setVisionStatus('analyzing');
          setVisionNote(`Checking "${watchTarget}"...`);

          const result = await analyzeActionSequence({
            apiKey: settingsRef.current.geminiApiKey,
            watchFor: watchTarget,
            frames,
            sensitivity: settingsRef.current.sensitivity,
            signal: controller.signal,
          });

          if (!isArmedRef.current) return;

          const minConfidence = Math.max(
            0.35,
            0.85 - (settingsRef.current.sensitivity / 100) * 0.45,
          );

          if (result.matched && result.confidence >= minConfidence) {
            const parsedBox =
              geminiBoxToNormBox(result.person_box) ??
              tracksRef.current.find((t) => t.inZone)?.normBox ??
              null;

            triggerAlert({
              actionLabel: watchTarget,
              source: 'gemini',
              confidence: result.confidence,
              reason: result.reason,
              targetBox: parsedBox,
            });
            setVisionStatus('standby');
            setVisionNote(`Matched: ${result.reason}`);
          } else {
            setVisionStatus('standby');
            setVisionNote(`Clear (${Math.round(result.confidence * 100)}%)`);
          }
        } catch (err) {
          if (err instanceof DOMException && err.name === 'AbortError') return;
          if (err instanceof VisionApiError) {
            if (err.kind === 'auth') {
              setVisionStatus('auth-error');
              setVisionNote('Invalid Gemini key — heuristic fallback active');
            } else if (err.kind === 'rate-limit') {
              setVisionStatus('rate-limited');
              setVisionNote('Rate limited — slowing Vision checks');
              lastVisionRunAtRef.current = Date.now() + 6000;
            } else {
              setVisionStatus('network-error');
              setVisionNote('Vision network issue — local heuristics active');
            }
          }
        } finally {
          visionBusyRef.current = false;
        }
      })();
    }, 300);

    return () => {
      window.clearInterval(intervalId);
      abortControllerRef.current?.abort();
    };
  }, [isArmed, sourceMode, settings.geminiApiKey, triggerAlert, videoRef]);

  const toggleArm = useCallback(() => {
    void unlockAudio();
    setIsArmed((prev) => {
      const next = !prev;
      if (!next) {
        setActiveAlert(null);
        stopAlertsAudio();
      }
      return next;
    });
  }, []);

  const triggerSimulatedMatch = useCallback(() => {
    void unlockAudio();
    const actionLabel =
      settingsRef.current.watchFor.trim() || 'handing over something';
    const existingPerson =
      tracksRef.current.find((t) => t.inZone) ?? tracksRef.current[0];
    const targetBox: NormBox = existingPerson?.normBox ?? {
      x: 0.25,
      y: 0.22,
      width: 0.48,
      height: 0.56,
    };

    triggerAlert({
      actionLabel,
      source: 'simulation',
      confidence: 0.96,
      reason: `Simulated match for "${actionLabel}"`,
      targetBox,
      bypassCooldown: true,
    });
  }, [triggerAlert]);

  const dismissActiveAlert = useCallback(() => {
    if (alertClearTimerRef.current !== null) {
      window.clearTimeout(alertClearTimerRef.current);
      alertClearTimerRef.current = null;
    }
    setActiveAlert(null);
    stopAlertsAudio();
  }, []);

  const removeAlert = useCallback((id: string) => {
    setAlerts((prev) => prev.filter((item) => item.id !== id));
    void deleteAlertById(id);
  }, []);

  const clearAlerts = useCallback(() => {
    setAlerts([]);
    void clearAllAlerts();
  }, []);

  useEffect(() => {
    return () => {
      if (alertClearTimerRef.current !== null) {
        window.clearTimeout(alertClearTimerRef.current);
      }
      abortControllerRef.current?.abort();
      stopAlertsAudio();
    };
  }, []);

  return {
    isArmed,
    activeAlert,
    alerts,
    visionStatus,
    visionNote,
    toggleArm,
    triggerSimulatedMatch,
    analyzeStaticImageNow,
    dismissActiveAlert,
    removeAlert,
    clearAlerts,
  };
}
