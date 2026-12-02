import { useCallback, useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { AlertBanner } from './components/AlertBanner';
import { AlertsDrawer } from './components/AlertsDrawer';
import { CameraCanvas } from './components/CameraCanvas';
import { ControlDock } from './components/ControlDock';
import { SettingsModal } from './components/SettingsModal';
import { StealthOverlay } from './components/StealthOverlay';
import { WatchForBar } from './components/WatchForBar';
import { useCameraFeed } from './hooks/useCameraFeed';
import { useCocoSsd } from './hooks/useCocoSsd';
import { useSecurityMonitor } from './hooks/useSecurityMonitor';
import { loadSettings, saveSettings } from './services/storage';
import type { AppSettings } from './types/security';

export function App() {
  const [settings, setSettings] = useState<AppSettings>(() => loadSettings());
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [stealthActive, setStealthActive] = useState(false);

  const updateSettings = useCallback((next: AppSettings) => {
    setSettings(next);
    saveSettings(next);
  }, []);

  const {
    videoRef,
    imageRef,
    facingMode,
    sourceMode,
    status: cameraStatus,
    errorMessage: cameraError,
    uploadedFileName,
    uploadedImageUrl,
    fileRevision,
    isVideoPaused,
    toggleFacingMode,
    retryCamera,
    loadUploadedFile,
    switchToLiveCamera,
    toggleVideoPlayback,
  } = useCameraFeed();

  const { modelStatus, tracks, motion, fps, detectStaticImage } = useCocoSsd({
    videoRef,
    imageRef,
    cameraStatus,
    sourceMode,
    fileRevision,
    sensitivity: settings.sensitivity,
    detectionZone: settings.detectionZone,
    enabled: true,
  });

  const {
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
  } = useSecurityMonitor({
    settings,
    tracks,
    motion,
    videoRef,
    imageRef,
    sourceMode,
    fileRevision,
    mirrored: sourceMode === 'camera' && facingMode === 'user',
  });

  const handleImageLoaded = useCallback(() => {
    void detectStaticImage().then(() => {
      if (isArmed) {
        void analyzeStaticImageNow();
      }
    });
  }, [analyzeStaticImageNow, detectStaticImage, isArmed]);

  // Wake screen from stealth automatically if a real threat alert triggers
  useEffect(() => {
    if (activeAlert) {
      setStealthActive(false);
    }
  }, [activeAlert]);

  return (
    <main className="relative flex h-[100dvh] w-full flex-col justify-between overflow-hidden bg-slate-950 select-none">
      {/* Background Live Video / Uploaded File + Canvas Overlay */}
      <div className="absolute inset-0 z-0">
        <CameraCanvas
          videoRef={videoRef}
          imageRef={imageRef}
          cameraStatus={cameraStatus}
          sourceMode={sourceMode}
          uploadedImageUrl={uploadedImageUrl}
          onImageLoaded={handleImageLoaded}
          facingMode={facingMode}
          tracks={tracks}
          motion={motion}
          activeAlert={activeAlert}
          detectionZone={settings.detectionZone}
          onUpdateZone={(zone) =>
            updateSettings({ ...settings, detectionZone: zone })
          }
        />
      </div>

      {/* Top HUD: Status Pills + Watch For Action Bar + Alert Banner */}
      <div className="pointer-events-none relative z-20 flex flex-col">
        <WatchForBar
          watchFor={settings.watchFor}
          onChangeWatchFor={(watchFor) =>
            updateSettings({ ...settings, watchFor })
          }
          isArmed={isArmed}
          cameraStatus={cameraStatus}
          sourceMode={sourceMode}
          modelStatus={modelStatus}
          visionStatus={visionStatus}
          visionNote={visionNote}
          fps={fps}
          motionEnergy={motion.energy}
          hasApiKey={settings.geminiApiKey.trim().length > 0}
          peopleCount={tracks.length}
        />

        {cameraError && sourceMode === 'camera' && (
          <div className="pointer-events-auto mx-3 mt-1.5 flex items-center justify-between gap-2 rounded-xl border border-amber-500/40 bg-amber-950/75 px-3 py-1.5 text-[11px] text-amber-200 backdrop-blur-md">
            <span className="truncate">{cameraError}</span>
            <button
              type="button"
              onClick={retryCamera}
              className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-amber-500/20 px-2 py-0.5 font-semibold text-amber-100 hover:bg-amber-500/30"
            >
              <RefreshCw className="h-3 w-3" />
              Retry
            </button>
          </div>
        )}

        <AlertBanner alert={activeAlert} onDismiss={dismissActiveAlert} />
      </div>

      {/* Bottom HUD: Arm / Upload File / Simulate / Tactical Controls */}
      <ControlDock
        isArmed={isArmed}
        onToggleArm={toggleArm}
        onSimulateMatch={triggerSimulatedMatch}
        sourceMode={sourceMode}
        uploadedFileName={uploadedFileName}
        isVideoPaused={isVideoPaused}
        onToggleVideoPlayback={toggleVideoPlayback}
        onUploadFile={loadUploadedFile}
        onSwitchToLiveCamera={switchToLiveCamera}
        onAnalyzePhoto={() => {
          void detectStaticImage().then(() => analyzeStaticImageNow());
        }}
        facingMode={facingMode}
        onToggleCamera={toggleFacingMode}
        soundEnabled={settings.soundEnabled}
        onToggleSound={() =>
          updateSettings({ ...settings, soundEnabled: !settings.soundEnabled })
        }
        voiceEnabled={settings.voiceEnabled}
        onToggleVoice={() =>
          updateSettings({ ...settings, voiceEnabled: !settings.voiceEnabled })
        }
        zoneEnabled={settings.detectionZone.enabled}
        onToggleZone={() =>
          updateSettings({
            ...settings,
            detectionZone: {
              ...settings.detectionZone,
              enabled: !settings.detectionZone.enabled,
            },
          })
        }
        onEnableStealth={() => setStealthActive(true)}
        alertsCount={alerts.length}
        onOpenAlerts={() => setAlertsOpen(true)}
        onOpenSettings={() => setSettingsOpen(true)}
      />

      {/* Drawers & Overlays */}
      <AlertsDrawer
        open={alertsOpen}
        alerts={alerts}
        onClose={() => setAlertsOpen(false)}
        onDeleteAlert={removeAlert}
        onClearAll={clearAlerts}
      />

      <SettingsModal
        open={settingsOpen}
        settings={settings}
        onUpdate={updateSettings}
        onClose={() => setSettingsOpen(false)}
      />

      <StealthOverlay
        active={stealthActive}
        isArmed={isArmed}
        onWake={() => setStealthActive(false)}
      />
    </main>
  );
}

export default App;
