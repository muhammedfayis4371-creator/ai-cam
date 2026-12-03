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
 * Captures a scaled JPEG frame from an active <video>, <img>, or <canvas> source.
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
  const dataUrl = offscreen.toDataURL('image/jpeg', 0.75);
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

  const jsonMatch = cleaned.match(/\{[\s\S]*\}/);
  const jsonText = jsonMatch ? jsonMatch[0] : cleaned;

  const parsed = JSON.parse(jsonText) as Partial<GeminiActionResult> & {
    matched?: boolean;
  };
  const detected = Boolean(parsed.detected ?? parsed.matched);
  const confidence =
    typeof parsed.confidence === 'number' && !Number.isNaN(parsed.confidence)
      ? Math.max(0, Math.min(1, parsed.confidence))
      : detected
        ? 0.85
        : 0.1;
  const reason =
    typeof parsed.reason === 'string' && parsed.reason.trim().length > 0
      ? parsed.reason.trim()
      : detected
        ? 'Target action clearly visible across frames'
        : 'Target action not observed';

  let personBox: [number, number, number, number] | null = null;
  if (Array.isArray(parsed.person_box) && parsed.person_box.length === 4) {
    const nums = parsed.person_box.map((n) => Number(n));
    if (nums.every((n) => !Number.isNaN(n))) {
      personBox = [nums[0], nums[1], nums[2], nums[3]];
    }
  }

  return {
    detected,
    confidence,
    reason,
    person_box: personBox,
  };
}

async function readApiErrorMessage(response: Response): Promise<string> {
  try {
    const data = (await response.json()) as {
      error?: { message?: string; status?: string };
    };
    if (data?.error?.message) {
      return data.error.message;
    }
  } catch {
    // Ignore non-JSON error body
  }
  return `HTTP ${response.status}`;
}

async function postGeminiRequest(
  apiKey: string,
  body: Record<string, unknown>,
  signal?: AbortSignal,
): Promise<Response> {
  try {
    return await fetch(
      `${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
      },
    );
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') {
      throw err;
    }
    const hint =
      typeof navigator !== 'undefined' && !navigator.onLine
        ? 'Device is offline'
        : 'Network/CORS blocked request to generativelanguage.googleapis.com';
    throw new VisionApiError('network', hint);
  }
}

export async function analyzeActionSequence(params: {
  apiKey: string;
  watchFor: string;
  frames: CapturedFrame[];
  signal?: AbortSignal;
}): Promise<GeminiActionResult> {
  const { apiKey, watchFor, frames, signal } = params;
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    throw new VisionApiError('auth', 'Missing Gemini API key');
  }
  if (frames.length === 0) {
    throw new VisionApiError('network', 'No frames captured');
  }

  const prompt = [
    'You are a strict security camera event detector.',
    'You will be given a chronological sequence of frames from a camera.',
    '',
    `Target action to detect: "${watchFor}"`,
    '',
    'Rules:',
    '1. Return "detected": true ONLY if the target action is clearly visible across the frames.',
    '2. Ignore all other movements, normal walking, or unrelated gestures.',
    '3. If the action is ambiguous or only partially visible, return false.',
    '',
    'Respond ONLY in valid JSON:',
    '{',
    '  "detected": boolean,',
    '  "confidence": float (0.0 to 1.0),',
    '  "reason": "brief 1-sentence explanation"',
    '}',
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

  // Disable thinking tokens on gemini-2.5-flash so output budget goes strictly to fast JSON
  let response = await postGeminiRequest(
    trimmedKey,
    {
      contents: [{ parts }],
      generationConfig: {
        temperature: 0.1,
        maxOutputTokens: 512,
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingBudget: 0 },
      },
    },
    signal,
  );

  // Fallback without thinkingConfig if a gateway/endpoint rejects the field
  if (response.status === 400) {
    const firstMsg = await readApiErrorMessage(response);
    if (firstMsg.toLowerCase().includes('thinking')) {
      response = await postGeminiRequest(
        trimmedKey,
        {
          contents: [{ parts }],
          generationConfig: {
            temperature: 0.1,
            maxOutputTokens: 1024,
            responseMimeType: 'application/json',
          },
        },
        signal,
      );
    } else {
      throw new VisionApiError('auth', `Gemini 400: ${firstMsg}`);
    }
  }

  if (response.status === 400 || response.status === 401 || response.status === 403) {
    const msg = await readApiErrorMessage(response);
    throw new VisionApiError('auth', `API auth error (${response.status}): ${msg}`);
  }
  if (response.status === 429) {
    throw new VisionApiError('rate-limit', 'Gemini API rate limit (429)');
  }
  if (!response.ok) {
    const msg = await readApiErrorMessage(response);
    throw new VisionApiError('network', `Gemini ${response.status}: ${msg}`);
  }

  const payload = (await response.json()) as {
    candidates?: Array<{
      finishReason?: string;
      content?: { parts?: Array<{ text?: string; thought?: boolean }> };
    }>;
  };

  const partsList = payload.candidates?.[0]?.content?.parts ?? [];
  const rawText =
    partsList.find((p) => !p.thought && typeof p.text === 'string')?.text ??
    partsList.map((p) => p.text ?? '').join('\n').trim();

  if (!rawText) {
    const reason = payload.candidates?.[0]?.finishReason ?? 'EMPTY';
    throw new VisionApiError('parse', `Empty Gemini response (${reason})`);
  }

  try {
    return parseStrictResult(rawText);
  } catch {
    throw new VisionApiError('parse', 'Malformed JSON from Gemini');
  }
}

export async function testGeminiConnection(
  apiKey: string,
): Promise<{ ok: boolean; message: string }> {
  const trimmedKey = apiKey.trim();
  if (!trimmedKey) {
    return { ok: false, message: 'Enter an API key first' };
  }

  try {
    const res = await postGeminiRequest(trimmedKey, {
      contents: [{ parts: [{ text: 'Reply with {"ok":true}' }] }],
      generationConfig: {
        maxOutputTokens: 64,
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingBudget: 0 },
      },
    });
    if (!res.ok) {
      const msg = await readApiErrorMessage(res);
      return { ok: false, message: `Error ${res.status}: ${msg}` };
    }
    return { ok: true, message: 'Connected to gemini-2.5-flash' };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Connection failed',
    };
  }
}
