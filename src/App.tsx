import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { DoneStep } from './components/DoneStep';
import { FrameStep } from './components/FrameStep';
import { LandingScreen } from './components/LandingScreen';
import { MultiplayerCursor } from './components/MultiplayerCursor';
import { PickStep } from './components/PickStep';
import { ProgressHeader } from './components/ProgressHeader';
import { ShootStep } from './components/ShootStep';
import { StyleStep } from './components/StyleStep';
import { CANVA_TEMPLATES } from './data/canvaTemplates';
import { FRAME_LAYOUTS } from './data/frames';
import {
  getPosesForPack,
  pickInitialSlotPoses,
  POSE_PROMPTS,
} from './data/poses';
import { useCamera } from './hooks/useCamera';
import { useRemoteRoom } from './hooks/useRemoteRoom';
import type {
  BoothMode,
  CapturedShot,
  FrameLayoutId,
  PosePack,
  PosePrompt,
  RoomMessage,
  StepId,
  StripStyleConfig,
} from './types/booth';
import { playPopSound } from './utils/sound';

const DEFAULT_STYLE: StripStyleConfig = {
  theme: 'blush',
  filter: 'soft-film',
  caption: 'sunday memories ♡',
  captionFont: 'hand',
  showDate: true,
  showBrandStamp: true,
  stickers: [],
  canvaTemplateId: null,
  canvaGrid: 'strip-4',
  canvaInset: 0.1,
  showCanvaCaptionOverlay: false,
  photoAdjustments: {},
};

function resolveSlotPoses(ids: string[], fallbackPack: PosePack): PosePrompt[] {
  const mapped = ids
    .map((id) => POSE_PROMPTS.find((p) => p.id === id))
    .filter((p): p is PosePrompt => Boolean(p));
  if (mapped.length === 6) return mapped;
  return pickInitialSlotPoses(fallbackPack, 6);
}

export function App() {
  const [inBooth, setInBooth] = useState(false);
  const [mode, setMode] = useState<BoothMode>('together');
  const [posePack, setPosePack] = useState<PosePack>('all');
  const [localName, setLocalName] = useState('Aiden');
  const [localIsGroup, setLocalIsGroup] = useState(false);

  const [step, setStep] = useState<StepId>('frame');
  const [layoutId, setLayoutId] = useState<FrameLayoutId>('strip-4');
  const [slotPoses, setSlotPoses] = useState<PosePrompt[]>(() =>
    pickInitialSlotPoses('all', 6),
  );
  const [shots, setShots] = useState<(CapturedShot | null)[]>([
    null,
    null,
    null,
    null,
    null,
    null,
  ]);
  const [activeSlot, setActiveSlot] = useState(0);
  const [selectedSlotIndices, setSelectedSlotIndices] = useState<number[]>([]);
  const [stripStyle, setStripStyle] = useState<StripStyleConfig>(DEFAULT_STYLE);

  const [muted, setMuted] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [incomingCountdown, setIncomingCountdown] = useState<{
    slotIndex: number;
    durationSec: number;
    nonce: number;
  } | null>(null);

  const camera = useCamera(localName || 'You');

  // Refs for latest state so incoming `hello` can push a full snapshot cleanly
  const latestStateRef = useRef({
    inBooth,
    step,
    layoutId,
    posePack,
    slotPoses,
    activeSlot,
    selectedSlotIndices,
    stripStyle,
  });
  latestStateRef.current = {
    inBooth,
    step,
    layoutId,
    posePack,
    slotPoses,
    activeSlot,
    selectedSlotIndices,
    stripStyle,
  };

  const sendMessageRef = useRef<((msg: RoomMessage) => void) | null>(null);
  const isHostRef = useRef(false);
  const countdownNonceRef = useRef(0);

  const handleRoomMessage = useCallback((msg: RoomMessage) => {
    if (msg.type === 'hello') {
      // Host sends a full state snapshot so joining partner immediately syncs
      if (isHostRef.current && sendMessageRef.current) {
        const s = latestStateRef.current;
        sendMessageRef.current({
          type: 'sync_state',
          inBooth: s.inBooth,
          step: s.step,
          layoutId: s.layoutId,
          posePack: s.posePack,
          slotPoseIds: s.slotPoses.map((p) => p.id),
          activeSlot: s.activeSlot,
          selectedSlotIndices: s.selectedSlotIndices,
          style: s.stripStyle,
        });
      }
    } else if (msg.type === 'sync_state') {
      setInBooth(msg.inBooth);
      setStep(msg.step);
      setLayoutId(msg.layoutId);
      setPosePack(msg.posePack);
      setSlotPoses(resolveSlotPoses(msg.slotPoseIds, msg.posePack));
      setActiveSlot(msg.activeSlot);
      setSelectedSlotIndices(msg.selectedSlotIndices);
      setStripStyle(msg.style);
    } else if (msg.type === 'nav_sync') {
      setInBooth(msg.inBooth);
      setStep(msg.step);
    } else if (msg.type === 'step_change') {
      setInBooth(true);
      setStep(msg.step);
    } else if (msg.type === 'sync_settings') {
      if (msg.layoutId) setLayoutId(msg.layoutId);
      if (msg.posePack) {
        setPosePack(msg.posePack);
        if (msg.slotPoseIds?.length) {
          setSlotPoses(resolveSlotPoses(msg.slotPoseIds, msg.posePack));
        } else {
          setSlotPoses(pickInitialSlotPoses(msg.posePack, 6));
        }
      } else if (msg.slotPoseIds?.length) {
        setSlotPoses(resolveSlotPoses(msg.slotPoseIds, latestStateRef.current.posePack));
      }
      if (msg.canvaTemplateId !== undefined || msg.canvaGrid !== undefined) {
        setStripStyle((prev) => ({
          ...prev,
          canvaTemplateId:
            msg.canvaTemplateId !== undefined
              ? msg.canvaTemplateId
              : prev.canvaTemplateId,
          canvaGrid: msg.canvaGrid ?? prev.canvaGrid,
        }));
      }
    } else if (msg.type === 'active_slot') {
      setActiveSlot(msg.slotIndex);
    } else if (msg.type === 'pose_change') {
      const found = POSE_PROMPTS.find((p) => p.id === msg.poseId);
      if (found) {
        setSlotPoses((prev) =>
          prev.map((p, i) => (i === msg.slotIndex ? found : p)),
        );
      }
    } else if (msg.type === 'start_countdown') {
      // Ensure partner is on the Shoot screen and update slot locally without echoing
      setInBooth(true);
      setStep('shoot');
      setActiveSlot(msg.slotIndex);
      setIncomingCountdown({
        slotIndex: msg.slotIndex,
        durationSec: msg.durationSec,
        nonce: ++countdownNonceRef.current,
      });
    } else if (msg.type === 'sync_pick') {
      setSelectedSlotIndices(msg.selectedSlotIndices);
    } else if (msg.type === 'sync_style') {
      setStripStyle(msg.style);
    } else if (msg.type === 'reset_session') {
      setShots([null, null, null, null, null, null]);
      setSelectedSlotIndices([]);
      setActiveSlot(0);
      setSlotPoses(resolveSlotPoses(msg.slotPoseIds, latestStateRef.current.posePack));
      setStripStyle(DEFAULT_STYLE);
      setStep('frame');
    }
  }, []);

  const remote = useRemoteRoom({
    localName,
    localIsGroup,
    localStream: camera.stream,
    onMessage: handleRoomMessage,
  });

  sendMessageRef.current = remote.sendMessage;
  isHostRef.current = remote.isHost;

  const sendToPartner = useCallback(
    (msg: RoomMessage) => {
      if (mode === 'remote' && remote.partner.connected && !remote.partner.isDemo) {
        remote.sendMessage(msg);
      }
    },
    [mode, remote],
  );

  const navigateBooth = useCallback(
    (nextInBooth: boolean, nextStep: StepId, broadcast = true) => {
      setInBooth(nextInBooth);
      setStep(nextStep);
      if (broadcast) {
        sendToPartner({ type: 'nav_sync', inBooth: nextInBooth, step: nextStep });
      }
    },
    [sendToPartner],
  );

  // Auto-detect ?room=XXXXXX on initial load
  const initializedUrlRoomRef = useRef(false);
  useEffect(() => {
    if (initializedUrlRoomRef.current) return;
    initializedUrlRoomRef.current = true;
    const params = new URLSearchParams(window.location.search);
    const roomParam = params.get('room');
    if (roomParam && roomParam.trim()) {
      setMode('remote');
      setLocalName('Angie');
      remote.joinRoom(roomParam);
    }
  }, [remote]);

  // Start local camera automatically when entering Shoot step
  useEffect(() => {
    if (inBooth && step === 'shoot' && !camera.stream && !camera.isLoading) {
      camera.startCamera();
    }
  }, [inBooth, step, camera]);

  const handleChangeMode = (nextMode: BoothMode) => {
    setMode(nextMode);
    if (nextMode === 'together' && remote.roomCode) {
      remote.leaveRoom();
    }
  };

  const handleChangePosePack = (nextPack: PosePack) => {
    setPosePack(nextPack);
    const newPoses = pickInitialSlotPoses(nextPack, 6);
    setSlotPoses(newPoses);
    sendToPartner({
      type: 'sync_settings',
      posePack: nextPack,
      slotPoseIds: newPoses.map((p) => p.id),
    });
  };

  const handleShufflePose = (slotIndex: number) => {
    const pool = getPosesForPack(posePack);
    const current = slotPoses[slotIndex];
    const candidates = pool.filter((p) => p.id !== current?.id);
    const picked =
      candidates[Math.floor(Math.random() * candidates.length)] ?? pool[0];
    if (!picked) return;

    playPopSound(muted);
    setSlotPoses((prev) => prev.map((p, i) => (i === slotIndex ? picked : p)));
    sendToPartner({
      type: 'pose_change',
      slotIndex,
      poseId: picked.id,
    });
  };

  const handleSelectSlot = useCallback(
    (slotIndex: number) => {
      setActiveSlot(slotIndex);
      sendToPartner({ type: 'active_slot', slotIndex });
    },
    [sendToPartner],
  );

  const handleCaptureSlot = useCallback(
    (slotIndex: number, dataUrl: string, poseId: string) => {
      setShots((prev) => {
        const next = [...prev];
        next[slotIndex] = {
          slotIndex,
          dataUrl,
          poseId,
          timestamp: Date.now(),
        };

        // Advance active slot to next empty slot if available
        const nextEmpty = next.findIndex((s, i) => i > slotIndex && !s);
        if (nextEmpty !== -1) {
          setActiveSlot(nextEmpty);
        } else {
          const firstEmpty = next.findIndex((s) => !s);
          if (firstEmpty !== -1) {
            setActiveSlot(firstEmpty);
          }
        }
        return next;
      });
    },
    [],
  );

  const layout = FRAME_LAYOUTS[layoutId];
  const activeCanvaTemplate = useMemo(
    () =>
      stripStyle.canvaTemplateId
        ? CANVA_TEMPLATES.find((t) => t.id === stripStyle.canvaTemplateId) ?? null
        : null,
    [stripStyle.canvaTemplateId],
  );
  const requiredShotCount = activeCanvaTemplate
    ? activeCanvaTemplate.shotCount
    : layout.pickCount;

  const computeInitialPickedSlots = useCallback(
    (needCount: number, currentShots: (CapturedShot | null)[]) => {
      const available = currentShots
        .map((s, idx) => (s ? idx : -1))
        .filter((idx) => idx !== -1);
      return available.slice(0, needCount);
    },
    [],
  );

  const handleProceedToPick = () => {
    const picked = computeInitialPickedSlots(requiredShotCount, shots);
    setSelectedSlotIndices(picked);
    sendToPartner({ type: 'sync_pick', selectedSlotIndices: picked });
    navigateBooth(true, 'pick');
  };

  const handleToggleSlotSelection = (slotIndex: number) => {
    playPopSound(muted);
    setSelectedSlotIndices((prev) => {
      const next = prev.includes(slotIndex)
        ? prev.filter((i) => i !== slotIndex)
        : prev.length >= requiredShotCount
          ? [...prev.slice(1), slotIndex]
          : [...prev, slotIndex];
      sendToPartner({ type: 'sync_pick', selectedSlotIndices: next });
      return next;
    });
  };

  const handleAutoPick = () => {
    playPopSound(muted);
    const available = shots
      .map((s, idx) => (s ? idx : -1))
      .filter((idx) => idx !== -1);
    const shuffled = [...available].sort(() => Math.random() - 0.5);
    const next = shuffled.slice(0, requiredShotCount);
    setSelectedSlotIndices(next);
    sendToPartner({ type: 'sync_pick', selectedSlotIndices: next });
  };

  const handleReorderSelectedSlots = useCallback(
    (nextIndices: number[]) => {
      // Preserve each shot's pan/zoom adjustment when its position changes
      const prevIndices = selectedSlotIndices;
      const prevAdj = stripStyle.photoAdjustments ?? {};
      const nextAdj: Record<number, { panX: number; panY: number; zoom: number }> = {};

      nextIndices.forEach((boothSlotIdx, newPos) => {
        const oldPos = prevIndices.indexOf(boothSlotIdx);
        if (oldPos !== -1 && prevAdj[oldPos]) {
          nextAdj[newPos] = prevAdj[oldPos];
        }
      });

      const nextStyle: StripStyleConfig = {
        ...stripStyle,
        photoAdjustments: nextAdj,
      };

      setSelectedSlotIndices(nextIndices);
      setStripStyle(nextStyle);
      sendToPartner({ type: 'sync_pick', selectedSlotIndices: nextIndices });
      sendToPartner({ type: 'sync_style', style: nextStyle });
    },
    [selectedSlotIndices, sendToPartner, stripStyle],
  );

  const handleChangeStyleSynced = useCallback(
    (updater: (prev: StripStyleConfig) => StripStyleConfig) => {
      setStripStyle((prev) => {
        const next = updater(prev);
        sendToPartner({ type: 'sync_style', style: next });
        return next;
      });
    },
    [sendToPartner],
  );

  const pickedShots = useMemo<CapturedShot[]>(() => {
    return selectedSlotIndices
      .map((slotIdx) => shots[slotIdx])
      .filter((s): s is CapturedShot => Boolean(s));
  }, [selectedSlotIndices, shots]);

  const capturedCount = shots.filter(Boolean).length;

  const canAccessStep = (target: StepId): boolean => {
    if (target === 'frame' || target === 'shoot') return true;
    if (target === 'pick') return capturedCount > 0;
    if (target === 'style' || target === 'done') {
      return capturedCount > 0 && selectedSlotIndices.length > 0;
    }
    return false;
  };

  const handleSelectStep = (target: StepId) => {
    if (target === 'pick' && selectedSlotIndices.length === 0) {
      const picked = computeInitialPickedSlots(requiredShotCount, shots);
      setSelectedSlotIndices(picked);
      sendToPartner({ type: 'sync_pick', selectedSlotIndices: picked });
    }
    navigateBooth(true, target);
  };

  const handleCopyInvite = async () => {
    if (!remote.roomCode) return;
    const url = `${window.location.origin}${window.location.pathname}?room=${remote.roomCode}`;
    await navigator.clipboard.writeText(url);
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2200);
  };

  const handleStartNewSession = () => {
    const newPoses = pickInitialSlotPoses(posePack, 6);
    setShots([null, null, null, null, null, null]);
    setSelectedSlotIndices([]);
    setActiveSlot(0);
    setSlotPoses(newPoses);
    setStripStyle(DEFAULT_STYLE);
    setStep('frame');
    sendToPartner({
      type: 'reset_session',
      slotPoseIds: newPoses.map((p) => p.id),
    });
  };

  const handlePointerMoveRoot = (e: React.PointerEvent<HTMLDivElement>) => {
    if (mode !== 'remote' || !remote.partner.connected || remote.partner.isDemo) {
      return;
    }
    const nx = e.clientX / Math.max(1, window.innerWidth);
    const ny = e.clientY / Math.max(1, window.innerHeight);
    remote.sendCursor(nx, ny);
  };

  return (
    <div
      onPointerMove={handlePointerMoveRoot}
      className="min-h-screen bg-[#FAF9F6] text-[#2C2627]"
    >
      {mode === 'remote' && <MultiplayerCursor partner={remote.partner} />}

      {!inBooth ? (
        <LandingScreen
          mode={mode}
          onChangeMode={handleChangeMode}
          posePack={posePack}
          onChangePosePack={handleChangePosePack}
          localName={localName}
          onChangeLocalName={setLocalName}
          localIsGroup={localIsGroup}
          onChangeLocalIsGroup={setLocalIsGroup}
          roomCode={remote.roomCode}
          roomStatus={remote.status}
          roomError={remote.error}
          partner={remote.partner}
          onCreateRoom={remote.createRoom}
          onJoinRoom={remote.joinRoom}
          onStartDemoPartner={remote.startDemoPartner}
          onCopyInvite={handleCopyInvite}
          copiedInvite={copiedInvite}
          onEnterBooth={() => navigateBooth(true, 'frame')}
        />
      ) : (
        <div className="min-h-screen pb-12">
          <ProgressHeader
            currentStep={step}
            onSelectStep={handleSelectStep}
            canAccessStep={canAccessStep}
            mode={mode}
            roomCode={remote.roomCode}
            partner={remote.partner}
            muted={muted}
            onToggleMute={() => setMuted((m) => !m)}
            onCopyInvite={handleCopyInvite}
            copiedInvite={copiedInvite}
            onExitToHome={() => navigateBooth(false, 'frame')}
          />

          <main>
            {step === 'frame' && (
              <FrameStep
                selectedLayout={layoutId}
                selectedCanvaTemplateId={stripStyle.canvaTemplateId}
                onSelectLayout={(nextLayout) => {
                  setLayoutId(nextLayout);
                  setStripStyle((prev) => ({ ...prev, canvaTemplateId: null }));
                  sendToPartner({
                    type: 'sync_settings',
                    layoutId: nextLayout,
                    canvaTemplateId: null,
                  });
                }}
                onSelectCanvaTemplate={(tpl) => {
                  const mappedLayout: FrameLayoutId =
                    tpl.shotCount <= 2
                      ? 'polaroid-2'
                      : tpl.shotCount >= 5
                        ? 'grid-6'
                        : 'strip-4';
                  setLayoutId(mappedLayout);
                  setStripStyle((prev) => ({
                    ...prev,
                    canvaTemplateId: tpl.id,
                    canvaGrid: tpl.defaultGrid,
                  }));
                  sendToPartner({
                    type: 'sync_settings',
                    layoutId: mappedLayout,
                    canvaTemplateId: tpl.id,
                    canvaGrid: tpl.defaultGrid,
                  });
                }}
                onContinue={() => navigateBooth(true, 'shoot')}
              />
            )}

            {step === 'shoot' && (
              <ShootStep
                mode={mode}
                posePack={posePack}
                onChangePosePack={handleChangePosePack}
                slotPoses={slotPoses}
                onShufflePose={handleShufflePose}
                shots={shots}
                activeSlot={activeSlot}
                onSelectSlot={handleSelectSlot}
                onCaptureSlot={handleCaptureSlot}
                localStream={camera.stream}
                isDemoCamera={camera.isDemo}
                cameraError={camera.error}
                onEnableDemoCamera={() => camera.enableDemoCamera(localName || 'You')}
                onRetryWebcam={camera.startCamera}
                remoteStream={remote.remoteStream}
                localName={localName}
                localIsGroup={localIsGroup}
                onToggleLocalIsGroup={() => setLocalIsGroup((g) => !g)}
                partner={remote.partner}
                onStartDemoPartner={remote.startDemoPartner}
                onBroadcastCountdown={(slotIndex, durationSec) => {
                  sendToPartner({
                    type: 'start_countdown',
                    slotIndex,
                    durationSec,
                    startAt: Date.now(),
                  });
                }}
                incomingCountdownTrigger={incomingCountdown}
                muted={muted}
                requiredCount={requiredShotCount}
                onProceedToPick={handleProceedToPick}
              />
            )}

            {step === 'pick' && (
              <PickStep
                shots={shots}
                layoutId={layoutId}
                pickCount={requiredShotCount}
                activeCanvaTemplate={activeCanvaTemplate}
                stripStyle={stripStyle}
                selectedSlotIndices={selectedSlotIndices}
                onToggleSlotSelection={handleToggleSlotSelection}
                onReorderSelectedSlots={handleReorderSelectedSlots}
                onAutoPick={handleAutoPick}
                onBackToShoot={() => navigateBooth(true, 'shoot')}
                onProceedToStyle={() => navigateBooth(true, 'style')}
              />
            )}

            {step === 'style' && (
              <StyleStep
                shots={pickedShots}
                allShots={shots}
                selectedSlotIndices={selectedSlotIndices}
                requiredCount={requiredShotCount}
                onReorderOrReplaceSlots={handleReorderSelectedSlots}
                layoutId={layoutId}
                style={stripStyle}
                onChangeStyle={handleChangeStyleSynced}
                onFinish={() => navigateBooth(true, 'done')}
              />
            )}

            {step === 'done' && (
              <DoneStep
                shots={pickedShots}
                layoutId={layoutId}
                style={stripStyle}
                roomCode={remote.roomCode}
                onBackToStyle={() => navigateBooth(true, 'style')}
                onStartNewSession={handleStartNewSession}
              />
            )}
          </main>
        </div>
      )}
    </div>
  );
}

export default App;
