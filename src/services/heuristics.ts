import type { DetectionZone, NormBox, TrackedPerson } from '../types/security';

export interface RawDetection {
  normBox: NormBox;
  score: number;
}

export interface HeuristicTrigger {
  kind: 'loitering' | 'velocity';
  person: TrackedPerson;
  reason: string;
  confidence: number;
}

function boxIou(a: NormBox, b: NormBox): number {
  const x1 = Math.max(a.x, b.x);
  const y1 = Math.max(a.y, b.y);
  const x2 = Math.min(a.x + a.width, b.x + b.width);
  const y2 = Math.min(a.y + a.height, b.y + b.height);
  const interW = Math.max(0, x2 - x1);
  const interH = Math.max(0, y2 - y1);
  const inter = interW * interH;
  if (inter <= 0) return 0;
  const union = a.width * a.height + b.width * b.height - inter;
  return union > 0 ? inter / union : 0;
}

function boxCenter(b: NormBox): { cx: number; cy: number } {
  return { cx: b.x + b.width * 0.5, cy: b.y + b.height * 0.5 };
}

export function isBoxInsideZone(box: NormBox, zone: DetectionZone): boolean {
  if (!zone.enabled) return true;
  const { cx, cy } = boxCenter(box);
  return (
    cx >= zone.x &&
    cx <= zone.x + zone.width &&
    cy >= zone.y &&
    cy <= zone.y + zone.height
  );
}

/**
 * Matches raw person detections to previous tracks using IoU + center proximity,
 * computing dwell time and movement velocity in normalized coordinates/sec.
 */
export class PersonTracker {
  private nextId = 1;
  private tracks: TrackedPerson[] = [];

  public reset(): void {
    this.tracks = [];
  }

  public update(
    detections: RawDetection[],
    now: number,
    zone: DetectionZone,
  ): TrackedPerson[] {
    const unmatchedPrev = new Set(this.tracks.map((t) => t.id));
    const nextTracks: TrackedPerson[] = [];

    for (const det of detections) {
      let bestMatch: TrackedPerson | null = null;
      let bestScore = 0;

      for (const prev of this.tracks) {
        if (!unmatchedPrev.has(prev.id)) continue;
        const iou = boxIou(det.normBox, prev.normBox);
        if (iou > 0.2 && iou > bestScore) {
          bestScore = iou;
          bestMatch = prev;
        }
      }

      const inZone = isBoxInsideZone(det.normBox, zone);

      if (bestMatch) {
        unmatchedPrev.delete(bestMatch.id);
        const dtSec = Math.max(0.05, (now - bestMatch.lastSeenAt) / 1000);
        const c1 = boxCenter(bestMatch.normBox);
        const c2 = boxCenter(det.normBox);
        const dist = Math.hypot(c2.cx - c1.cx, c2.cy - c1.cy);
        const instantVelocity = dist / dtSec;
        // Exponential smoothing to avoid jitter spikes from box edge noise
        const velocity = bestMatch.velocity * 0.55 + instantVelocity * 0.45;
        const dwellMs = inZone ? bestMatch.dwellMs + (now - bestMatch.lastSeenAt) : 0;

        nextTracks.push({
          id: bestMatch.id,
          normBox: det.normBox,
          score: det.score,
          firstSeenAt: bestMatch.firstSeenAt,
          lastSeenAt: now,
          dwellMs,
          velocity,
          inZone,
          isAlerted: false,
        });
      } else {
        nextTracks.push({
          id: this.nextId++,
          normBox: det.normBox,
          score: det.score,
          firstSeenAt: now,
          lastSeenAt: now,
          dwellMs: 0,
          velocity: 0,
          inZone,
          isAlerted: false,
        });
      }
    }

    this.tracks = nextTracks;
    return nextTracks;
  }
}

export function evaluateHeuristics(
  tracks: TrackedPerson[],
  options: {
    loiteringEnabled: boolean;
    loiteringSeconds: number;
    velocityEnabled: boolean;
    sensitivity: number;
  },
): HeuristicTrigger | null {
  const sensitivityFactor = 1.4 - (options.sensitivity / 100) * 0.8; // 1.32 at low sens -> 0.6 at high sens
  const velocityThreshold = 0.42 * sensitivityFactor;
  const loiterMsThreshold = options.loiteringSeconds * 1000 * sensitivityFactor;

  for (const person of tracks) {
    if (!person.inZone) continue;

    if (options.velocityEnabled && person.velocity >= velocityThreshold) {
      return {
        kind: 'velocity',
        person,
        confidence: Math.min(0.95, 0.65 + (person.velocity - velocityThreshold)),
        reason: `Sudden rapid movement detected (${person.velocity.toFixed(2)} u/s)`,
      };
    }

    if (options.loiteringEnabled && person.dwellMs >= loiterMsThreshold) {
      const dwellSec = (person.dwellMs / 1000).toFixed(1);
      return {
        kind: 'loitering',
        person,
        confidence: Math.min(0.94, 0.7 + (person.dwellMs - loiterMsThreshold) / 10000),
        reason: `Person lingering in monitored zone for ${dwellSec}s`,
      };
    }
  }

  return null;
}

/**
 * Converts Gemini [ymin, xmin, ymax, xmax] (0..1000 or 0..1) into normalized 0..1 NormBox.
 */
export function geminiBoxToNormBox(
  box: [number, number, number, number] | null | undefined,
): NormBox | null {
  if (!box || box.length !== 4) return null;
  const [rawYmin, rawXmin, rawYmax, rawXmax] = box;
  if (
    [rawYmin, rawXmin, rawYmax, rawXmax].some(
      (v) => typeof v !== 'number' || Number.isNaN(v),
    )
  ) {
    return null;
  }

  const maxVal = Math.max(rawYmin, rawXmin, rawYmax, rawXmax);
  const scale = maxVal > 1.5 ? 1000 : 1;

  const ymin = Math.max(0, Math.min(1, rawYmin / scale));
  const xmin = Math.max(0, Math.min(1, rawXmin / scale));
  const ymax = Math.max(0, Math.min(1, rawYmax / scale));
  const xmax = Math.max(0, Math.min(1, rawXmax / scale));

  const width = xmax - xmin;
  const height = ymax - ymin;
  if (width <= 0.01 || height <= 0.01) return null;

  return { x: xmin, y: ymin, width, height };
}
