export type BoothMode = 'together' | 'remote';

export type PosePack = 'friends' | 'couples' | 'all';

export type StepId = 'frame' | 'shoot' | 'pick' | 'style' | 'done';

export type FrameLayoutId = 'strip-4' | 'grid-6' | 'polaroid-2';

export type CanvaOverlayGridId = 'strip-4' | 'stack-3' | 'grid-2x2' | 'pair-2';

export type FilterId =
  | 'none'
  | 'soft-film'
  | 'warm-pastel'
  | 'bw'
  | 'dreamy-pink'
  | 'vintage';

export type FrameThemeId =
  | 'cream'
  | 'blush'
  | 'sky'
  | 'butter'
  | 'matcha'
  | 'lavender'
  | 'charcoal'
  | 'gingham-pink'
  | 'polka-blue';

export type CaptionFontId = 'sans' | 'hand' | 'mono';

export interface PosePrompt {
  id: string;
  pack: Exclude<PosePack, 'all'>;
  title: string;
  caption: string;
  artKey: string;
}

export interface CapturedShot {
  slotIndex: number;
  dataUrl: string;
  poseId: string;
  timestamp: number;
}

export interface PlacedSticker {
  uid: string;
  stickerId: string;
  /** Normalized horizontal coordinate [0..1] on the strip canvas */
  x: number;
  /** Normalized vertical coordinate [0..1] on the strip canvas */
  y: number;
  /** Relative scale multiplier */
  scale: number;
  /** Rotation in degrees */
  rotation: number;
}

export interface PhotoAdjustment {
  /** Normalized horizontal shift in [-1..1] (-1 = left, 0 = center, +1 = right) */
  panX: number;
  /** Normalized vertical shift in [-1..1] (-1 = up, 0 = center, +1 = down) */
  panY: number;
  /** Zoom multiplier in [1..2.5] (1 = cover fit) */
  zoom: number;
}

export interface StripStyleConfig {
  theme: FrameThemeId;
  filter: FilterId;
  caption: string;
  captionFont: CaptionFontId;
  showDate: boolean;
  showBrandStamp: boolean;
  stickers: PlacedSticker[];
  canvaTemplateId: string | null;
  canvaGrid: CanvaOverlayGridId;
  canvaInset: number;
  showCanvaCaptionOverlay?: boolean;
  photoAdjustments?: Record<number, PhotoAdjustment>;
}

export interface PartnerState {
  name: string;
  isGroup: boolean;
  connected: boolean;
  isDemo: boolean;
  cursor: { x: number; y: number } | null;
}

export type RoomMessage =
  | { type: 'hello'; name: string; isGroup: boolean }
  | { type: 'cursor'; x: number; y: number }
  | { type: 'nav_sync'; inBooth: boolean; step: StepId }
  | {
      type: 'sync_settings';
      layoutId?: FrameLayoutId;
      posePack?: PosePack;
      slotPoseIds?: string[];
      canvaTemplateId?: string | null;
      canvaGrid?: CanvaOverlayGridId;
      isGroup?: boolean;
      name?: string;
    }
  | { type: 'active_slot'; slotIndex: number }
  | { type: 'pose_change'; slotIndex: number; poseId: string }
  | { type: 'start_countdown'; slotIndex: number; durationSec: number; startAt: number }
  | { type: 'shot_captured'; slotIndex: number; dataUrl: string; poseId: string }
  | { type: 'sync_pick'; selectedSlotIndices: number[] }
  | { type: 'sync_style'; style: StripStyleConfig }
  | { type: 'reset_session'; slotPoseIds: string[] }
  | {
      type: 'sync_state';
      inBooth: boolean;
      step: StepId;
      layoutId: FrameLayoutId;
      posePack: PosePack;
      slotPoseIds: string[];
      activeSlot: number;
      selectedSlotIndices: number[];
      style: StripStyleConfig;
    }
  | { type: 'step_change'; step: StepId };
