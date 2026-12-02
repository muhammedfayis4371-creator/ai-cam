import type { MotionAnalysis, MotionSegment, NormBox } from '../types/security';

const GRID_W = 64;
const GRID_H = 48;

/**
 * Computes fast frame-to-frame pixel differences on a 64x48 grid and emits
 * normalized contour/highlight line segments around moving edges.
 */
export class FrameMotionAnalyzer {
  private readonly offscreen: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D | null;
  private prevLuma: Uint8Array | null = null;
  private activeGrid: Float32Array = new Float32Array(GRID_W * GRID_H);

  constructor() {
    this.offscreen = document.createElement('canvas');
    this.offscreen.width = GRID_W;
    this.offscreen.height = GRID_H;
    this.ctx = this.offscreen.getContext('2d', { willReadFrequently: true });
  }

  public reset(): void {
    this.prevLuma = null;
    this.activeGrid.fill(0);
  }

  public analyze(
    source: HTMLVideoElement | HTMLImageElement,
    sensitivity: number,
  ): MotionAnalysis {
    if (!this.ctx) {
      return { segments: [], energy: 0, motionBox: null };
    }

    const srcW =
      source instanceof HTMLVideoElement ? source.videoWidth : source.naturalWidth;
    const srcH =
      source instanceof HTMLVideoElement ? source.videoHeight : source.naturalHeight;

    if (!srcW || !srcH) {
      return { segments: [], energy: 0, motionBox: null };
    }

    this.ctx.drawImage(source, 0, 0, GRID_W, GRID_H);
    const imgData = this.ctx.getImageData(0, 0, GRID_W, GRID_H).data;
    const currLuma = new Uint8Array(GRID_W * GRID_H);

    for (let i = 0, p = 0; i < currLuma.length; i++, p += 4) {
      // Fast luminance approximation
      currLuma[i] = (imgData[p] * 77 + imgData[p + 1] * 150 + imgData[p + 2] * 29) >> 8;
    }

    if (!this.prevLuma) {
      this.prevLuma = currLuma;
      return { segments: [], energy: 0, motionBox: null };
    }

    // Higher sensitivity => lower pixel delta threshold (14..38)
    const diffThreshold = Math.round(38 - (sensitivity / 100) * 24);
    let activeCells = 0;
    let minGx = GRID_W;
    let minGy = GRID_H;
    let maxGx = -1;
    let maxGy = -1;

    for (let y = 0; y < GRID_H; y++) {
      for (let x = 0; x < GRID_W; x++) {
        const idx = y * GRID_W + x;
        const delta = Math.abs(currLuma[idx] - this.prevLuma[idx]);
        const prevHeat = this.activeGrid[idx] * 0.45;
        const instHeat =
          delta >= diffThreshold ? Math.min(1, delta / (diffThreshold * 2.2)) : 0;
        const heat = Math.max(prevHeat, instHeat);
        this.activeGrid[idx] = heat;

        if (heat > 0.28) {
          activeCells++;
          if (x < minGx) minGx = x;
          if (y < minGy) minGy = y;
          if (x > maxGx) maxGx = x;
          if (y > maxGy) maxGy = y;
        }
      }
    }

    this.prevLuma = currLuma;

    // Emit crisp boundary & diagonal highlight lines around active motion cells
    const segments: MotionSegment[] = [];
    const cellW = 1 / GRID_W;
    const cellH = 1 / GRID_H;

    for (let y = 1; y < GRID_H - 1; y++) {
      for (let x = 1; x < GRID_W - 1; x++) {
        const idx = y * GRID_W + x;
        const heat = this.activeGrid[idx];
        if (heat <= 0.3) continue;

        const left = this.activeGrid[idx - 1] > 0.3;
        const right = this.activeGrid[idx + 1] > 0.3;
        const up = this.activeGrid[idx - GRID_W] > 0.3;
        const down = this.activeGrid[idx + GRID_W] > 0.3;

        const nx = x * cellW;
        const ny = y * cellH;

        if (!up) {
          segments.push({ x1: nx, y1: ny, x2: nx + cellW, y2: ny, intensity: heat });
        }
        if (!down) {
          segments.push({
            x1: nx,
            y1: ny + cellH,
            x2: nx + cellW,
            y2: ny + cellH,
            intensity: heat,
          });
        }
        if (!left) {
          segments.push({ x1: nx, y1: ny, x2: nx, y2: ny + cellH, intensity: heat });
        }
        if (!right) {
          segments.push({
            x1: nx + cellW,
            y1: ny,
            x2: nx + cellW,
            y2: ny + cellH,
            intensity: heat,
          });
        }

        // Subtle interior vector/scan line for dense moving body regions
        if (left && right && (x + y) % 3 === 0) {
          segments.push({
            x1: nx,
            y1: ny + cellH * 0.5,
            x2: nx + cellW,
            y2: ny + cellH * 0.5,
            intensity: heat * 0.75,
          });
        }
      }
    }

    const energy = Math.min(1, activeCells / (GRID_W * GRID_H * 0.18));
    const motionBox: NormBox | null =
      activeCells >= 6 && maxGx >= minGx && maxGy >= minGy
        ? {
            x: Math.max(0, (minGx - 1) * cellW),
            y: Math.max(0, (minGy - 1) * cellH),
            width: Math.min(1, (maxGx - minGx + 3) * cellW),
            height: Math.min(1, (maxGy - minGy + 3) * cellH),
          }
        : null;

    return { segments, energy, motionBox };
  }

  public sampleBoxMotion(box: NormBox): number {
    const startX = Math.max(0, Math.floor(box.x * GRID_W));
    const endX = Math.min(GRID_W - 1, Math.ceil((box.x + box.width) * GRID_W));
    const startY = Math.max(0, Math.floor(box.y * GRID_H));
    const endY = Math.min(GRID_H - 1, Math.ceil((box.y + box.height) * GRID_H));

    let count = 0;
    let sum = 0;
    for (let y = startY; y <= endY; y++) {
      for (let x = startX; x <= endX; x++) {
        sum += this.activeGrid[y * GRID_W + x];
        count++;
      }
    }
    return count > 0 ? Math.min(1, (sum / count) * 3.2) : 0;
  }
}
