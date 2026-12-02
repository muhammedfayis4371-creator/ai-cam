import type { GeminiActionResult } from '../types/security';

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent';

export interface CapturedFrame {
  mimeType: 'image/jpeg';
  base64Data: string;
}

export class VisionApiError extends Error {
  public readonly kind: 'auth' | 'rate-limit' | 'network' | 'parse';

  constructor(
    kind: 'auth' | 'rate-limit' | 'network' | 'parse',
    message: string,
  ) {
    super(message);
    this.kind = kind;
  }
}

/**
 * Captures a scaled JPEG frame from an active <video> or <canvas> source.
 */
export function captureFrameFromSource(
  source: HTMLVideoElement | HTMLImageElement | HTMLCanvasElement,
  maxWidth = 640,
): CapturedFrame | null {
  const srcWidth =
    source instanceof HTMLVideoElement
      ? source.videoWidth
      : source instanceof HTMLImageElement
        ? source.naturalWidth
        : source.width;
  const srcHeight =
    source instanceof HTMLVideoElement
      ? source.videoHeight
      : source instanceof HTMLImageElement
        ? source.naturalHeight
        : source.height;

  if (!srcWidth || !srcHeight) return null;

  const scale = Math.min(1, maxWidth / srcWidth);
  const targetWidth = Math.max(160, Math.round(srcWidth * scale));
  const targetHeight = Math.max(120, Math.round(srcHeight * scale));

  const offscreen = document.createElement('canvas');
  offscreen.width = targetWidth;
  offscreen.height = targetHeight;
  const ctx = offscreen.getContext('2d');
  if (!ctx) return null;

  ctx.drawImage(source, 0, 0, targetWidth, targetHeight);
  const dataUrl = offscreen.toDataURL('image/jpeg', 0.72);
  const base64Data = dataUrl.split(',')[1];
  if (!base64Data) return null;

  return {
    mimeType: 'image/jpeg',
    base64Data,
  };
}

function parseStrictResult(text: string): GeminiActionResult {
  const cleaned = text
    .trim()
    .replace(/^```json\s*/i, '')
    .replace(/^```\s*/i, '')
    .replace(/```$/i, '')
    .trim();

  const parsed = JSON.parse(cleaned) as Partial<GeminiActionResult>;
  const matched = Boolean(parsed.matched);
  const confidence =
    typeof parsed.confidence === 'number' && !Number.isNaN(parsed.confidence)
      ? Math.max(0, Math.min(1, parsed.confidence))
      : matched
        ? 0.8
        : 0.1;
  const reason =
    typeof parsed.reason === 'string' && parsed.reason.trim().length > 0
      ? parsed.reason.trim()
      : matched
        ? 'Action matched in frame sequence'
        : 'No matching action observed';

  let personBox: [number, number, number, number] | null = null;
  if (Array.isArray(parsed.person_box) && parsed.person_box.length === 4) {
    const nums = parsed.person_box.map((n) => Number(n));
    if (nums.every((n) => !Number.isNaN(n))) {
      personBox = [nums[0], nums[1], nums[2], nums[3]];
    }
  }

  return {
    matched,
    confidence,
    reason,
    person_box: personBox,
  };
}

export async function analyzeActionSequence(params: {
  apiKey: string;
  watchFor: string;
  frames: CapturedFrame[];
  sensitivity: number;
  signal?: AbortSignal;
}): Promise<GeminiActionResult> {
  const { apiKey, watchFor, frames, sensitivity, signal } = params;
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new VisionApiError('auth', 'Missing Gemini API key');
  }
  if (frames.length === 0) {
    throw new VisionApiError('network', 'No frames captured');
  }

  const thresholdHint =
    sensitivity >= 75
      ? 'Be responsive to subtle signs of the action.'
      : sensitivity <= 35
        ? 'Only mark matched=true if the action is unmistakable.'
        : 'Use balanced security judgement.';

  const prompt = [
    `You are a real-time security camera AI analyzing ${frames.length} sequential frames captured 500ms apart (chronological order).`,
    `Target action to detect: "${watchFor}".`,
    thresholdHint,
    'Return ONLY strict JSON matching this exact schema:',
    '{ "matched": boolean, "confidence": number, "reason": string, "person_box": [ymin, xmin, ymax, xmax] | null }',
    'Rules:',
    '- confidence is a float between 0 and 1.',
    '- person_box uses normalized 0..1000 coordinates [ymin, xmin, ymax, xmax] around the primary person performing the action (or null if matched is false).',
    '- Keep reason concise (under 14 words).',
  ].join('\n');

  const parts: Array<
    | { text: string }
    | { inline_data: { mime_type: string; data: string } }
  > = [{ text: prompt }];

  frames.forEach((frame, idx) => {
    parts.push({ text: `Frame ${idx + 1} (T+${(idx * 0.5).toFixed(1)}s):` });
    parts.push({
      inline_data: {
        mime_type: frame.mimeType,
        data: frame.base64Data,
      },
    });
  });

  let response: Response;
  try {
    response = await fetch(
      `${GEMINI_ENDPOINT}?key=${encodeURIComponent(trimmedKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 256,
            responseMimeType: 'application/json',
          },
        }),
        signal,
      },
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    throw new VisionApiError('network', 'Network error reaching Gemini API');
  }

  if (response.status === 400 || response.status === 401 || response.status === 403) {
    throw new VisionApiError('auth', `Gemini API auth rejected (${response.status})`);
  }
  if (response.status === 429) {
    throw new VisionApiError('rate-limit', 'Gemini API rate limit reached');
  }
  if (!response.ok) {
    throw new VisionApiError('network', `Gemini API HTTP ${response.status}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      content?: { parts?: Array<{ text?: string }> };
    }>;
  };
  const rawText = payload.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  if (!rawText) {
    throw new VisionApiError('parse', 'Empty response from Gemini');
  }

  try {
    return parseStrictResult(rawText);
  } catch {
    throw new VisionApiError('parse', 'Invalid JSON returned by Gemini');
  }
}
