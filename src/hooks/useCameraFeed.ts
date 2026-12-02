import { useCallback, useEffect, useRef, useState } from 'react';
import type { CameraStatus, MediaSourceMode } from '../types/security';

export type FacingMode = 'environment' | 'user';

export function useCameraFeed() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const imageRef = useRef<HTMLImageElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const [facingMode, setFacingMode] = useState<FacingMode>('environment');
  const [sourceMode, setSourceMode] = useState<MediaSourceMode>('camera');
  const [status, setStatus] = useState<CameraStatus>('initializing');
  const [errorMessage, setErrorMessage] = useState<string>('');
  const [uploadedFileName, setUploadedFileName] = useState<string>('');
  const [uploadedImageUrl, setUploadedImageUrl] = useState<string | null>(null);
  const [fileRevision, setFileRevision] = useState<number>(0);
  const [isVideoPaused, setIsVideoPaused] = useState<boolean>(false);
  const [cameraRevision, setCameraRevision] = useState(0);

  const revokeObjectUrl = useCallback(() => {
    if (objectUrlRef.current) {
      URL.revokeObjectURL(objectUrlRef.current);
      objectUrlRef.current = null;
    }
  }, []);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      for (const track of streamRef.current.getTracks()) {
        track.stop();
      }
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  useEffect(() => {
    if (sourceMode !== 'camera') return;
    let cancelled = false;

    async function startCamera() {
      stopStream();
      setStatus('initializing');
      setErrorMessage('');

      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices ||
        !navigator.mediaDevices.getUserMedia
      ) {
        if (!cancelled) {
          setStatus('unavailable');
          setErrorMessage('Camera API unavailable — upload a file or use simulation');
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1280 },
            height: { ideal: 720 },
          },
          audio: false,
        });

        if (cancelled) {
          for (const track of stream.getTracks()) track.stop();
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (video) {
          video.removeAttribute('src');
          video.loop = false;
          video.srcObject = stream;
          try {
            await video.play();
          } catch {
            // Autoplay may resolve asynchronously on mobile browsers
          }
        }
        setIsVideoPaused(false);
        setStatus('ready');
      } catch (err) {
        if (cancelled) return;
        const name = err instanceof DOMException ? err.name : '';
        if (name === 'NotAllowedError' || name === 'PermissionDeniedError') {
          setStatus('denied');
          setErrorMessage('Camera permission denied — upload a file or use simulation');
        } else if (
          name === 'NotFoundError' ||
          name === 'DevicesNotFoundError' ||
          name === 'OverconstrainedError'
        ) {
          setStatus('unavailable');
          setErrorMessage('No camera sensor detected — upload a file or use simulation');
        } else {
          setStatus('error');
          setErrorMessage('Camera stream unavailable — upload a file or use simulation');
        }
      }
    }

    void startCamera();

    return () => {
      cancelled = true;
      stopStream();
    };
  }, [facingMode, cameraRevision, sourceMode, stopStream]);

  useEffect(() => {
    return () => {
      revokeObjectUrl();
      stopStream();
    };
  }, [revokeObjectUrl, stopStream]);

  const loadUploadedFile = useCallback(
    (file: File) => {
      stopStream();
      revokeObjectUrl();

      const url = URL.createObjectURL(file);
      objectUrlRef.current = url;
      setUploadedFileName(file.name);
      setErrorMessage('');

      if (file.type.startsWith('image/')) {
        if (videoRef.current) {
          videoRef.current.removeAttribute('src');
          videoRef.current.load();
        }
        setUploadedImageUrl(url);
        setSourceMode('image-file');
        setIsVideoPaused(false);
        setStatus('ready');
        setFileRevision((r) => r + 1);
      } else {
        setUploadedImageUrl(null);
        setSourceMode('video-file');
        setIsVideoPaused(false);
        setStatus('ready');
        setFileRevision((r) => r + 1);

        const video = videoRef.current;
        if (video) {
          video.srcObject = null;
          video.src = url;
          video.loop = true;
          video.muted = true;
          video.playsInline = true;
          void video.play().catch(() => {
            setIsVideoPaused(true);
          });
        }
      }
    },
    [revokeObjectUrl, stopStream],
  );

  const switchToLiveCamera = useCallback(() => {
    revokeObjectUrl();
    setUploadedImageUrl(null);
    setUploadedFileName('');
    if (videoRef.current) {
      videoRef.current.removeAttribute('src');
      videoRef.current.load();
    }
    setSourceMode('camera');
    setCameraRevision((r) => r + 1);
  }, [revokeObjectUrl]);

  const toggleVideoPlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || sourceMode !== 'video-file') return;
    if (video.paused) {
      void video.play().then(() => setIsVideoPaused(false)).catch(() => {});
    } else {
      video.pause();
      setIsVideoPaused(true);
    }
  }, [sourceMode]);

  const toggleFacingMode = useCallback(() => {
    if (sourceMode !== 'camera') {
      switchToLiveCamera();
      return;
    }
    setFacingMode((prev) => (prev === 'environment' ? 'user' : 'environment'));
  }, [sourceMode, switchToLiveCamera]);

  const retryCamera = useCallback(() => {
    if (sourceMode !== 'camera') {
      switchToLiveCamera();
      return;
    }
    setCameraRevision((r) => r + 1);
  }, [sourceMode, switchToLiveCamera]);

  return {
    videoRef,
    imageRef,
    facingMode,
    sourceMode,
    status,
    errorMessage,
    uploadedFileName,
    uploadedImageUrl,
    fileRevision,
    isVideoPaused,
    toggleFacingMode,
    retryCamera,
    loadUploadedFile,
    switchToLiveCamera,
    toggleVideoPlayback,
  };
}
