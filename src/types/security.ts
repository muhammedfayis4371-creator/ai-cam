export interface NormPoint {
  x: number;
  y: number;
  t: number;
}

export interface NormBox {
  /** Normalized 0..1 left coordinate */
  x: number;
  /** Normalized 0..1 top coordinate */
  y: number;
  /** Normalized 0..1 width */
  width: number;
  /** Normalized 0..1 height */
  height: number;
}

export interface MotionSegment {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  intensity: number;
}

export interface MotionAnalysis {
  segments: MotionSegment[];
  /** Overall normalized motion ratio 0..1 */
  energy: number;
  /** Bounding box of active motion cluster if detected */
  motionBox: NormBox | null;
}

export interface TrackedPerson {
  id: number;
  normBox: NormBox;
  score: number;
  firstSeenAt: number;
  lastSeenAt: number;
  dwellMs: number;
  /** Center displacement speed in normalized viewport units/sec */
  velocity: number;
  /** Intra-box pixel motion energy 0..1 */
  localMotion: number;
  /** Recent normalized center trail for trajectory highlight lines */
  trail: NormPoint[];
  inZone: boolean;
  isAlerted: boolean;
  alertLabel?: string;
  alertReason?: string;
}

export interface DetectionZone extends NormBox {
  enabled: boolean;
}

export type AlertSource =
  | 'gemini'
  | 'loitering'
  | 'velocity'
  | 'motion'
  | 'simulation';

export interface AlertRecord {
  id: string;
  timestamp: number;
  actionLabel: string;
  source: AlertSource;
  confidence: number;
  reason: string;
  snapshotDataUrl: string;
}

export interface GeminiActionResult {
  detected: boolean;
  confidence: number;
  reason: string;
  person_box?: [number, number, number, number] | null;
}

export interface AppSettings {
  geminiApiKey: string;
  watchFor: string;
  soundEnabled: boolean;
  voiceEnabled: boolean;
  sensitivity: number;
  cooldownSeconds: number;
  loiteringEnabled: boolean;
  loiteringSeconds: number;
  velocityEnabled: boolean;
  detectionZone: DetectionZone;
}

export interface ActiveAlertState {
  actionLabel: string;
  source: AlertSource;
  confidence: number;
  reason: string;
  triggeredAt: number;
  targetBox: NormBox | null;
}

export type MediaSourceMode = 'camera' | 'video-file' | 'image-file';

export type CameraStatus =
  | 'initializing'
  | 'ready'
  | 'denied'
  | 'unavailable'
  | 'error';

export type ModelStatus = 'idle' | 'loading' | 'ready' | 'error';

export type VisionStatus =
  | 'standby'
  | 'heuristic-only'
  | 'capturing'
  | 'analyzing'
  | 'rate-limited'
  | 'auth-error'
  | 'network-error';

export const ACTION_PRESETS = [
  'handing over something',
  'picking up a package',
  'climbing over gate',
  'tampering with door lock',
  'looking through window',
  'running with a bag',
] as const;
