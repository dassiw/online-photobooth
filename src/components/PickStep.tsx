import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Wand2,
} from 'lucide-react';
import type { CanvaTemplateSpec } from '../data/canvaTemplates';
import { FRAME_LAYOUTS } from '../data/frames';
import type { CapturedShot, FrameLayoutId, StripStyleConfig } from '../types/booth';
import { renderPhotoStrip } from '../utils/canvas';

interface PickStepProps {
  shots: (CapturedShot | null)[];
  layoutId: FrameLayoutId;
  pickCount?: number;
  activeCanvaTemplate?: CanvaTemplateSpec | null;
  stripStyle?: StripStyleConfig;
  selectedSlotIndices: number[];
  onToggleSlotSelection: (slotIndex: number) => void;
  onReorderSelectedSlots: (nextSelectedSlotIndices: number[]) => void;
  onAutoPick: () => void;
  onBackToShoot: () => void;
  onProceedToStyle: () => void;
}

export const PickStep: React.FC<PickStepProps> = ({
  shots,
  layoutId,
  pickCount,
  activeCanvaTemplate,
  stripStyle,
  selectedSlotIndices,
  onToggleSlotSelection,
  onReorderSelectedSlots,
  onAutoPick,
  onBackToShoot,
  onProceedToStyle,
}) => {
  const layout = FRAME_LAYOUTS[layoutId];
  const needCount = pickCount ?? layout.pickCount;
  const previewCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [dragPos, setDragPos] = useState<number | null>(null);

  const previewShots = useMemo<CapturedShot[]>(() => {
    return selectedSlotIndices
      .map((slotIdx) => shots[slotIdx])
      .filter((s): s is CapturedShot => Boolean(s));
  }, [selectedSlotIndices, shots]);

  useEffect(() => {
    if (!activeCanvaTemplate || !stripStyle) return;
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    renderPhotoStrip(canvas, previewShots, layoutId, stripStyle);
  }, [activeCanvaTemplate, layoutId, previewShots, stripStyle]);

  const titleLabel = activeCanvaTemplate ? activeCanvaTemplate.title : layout.name;

  const moveOrder = (fromPos: number, toPos: number) => {
    if (
      toPos < 0 ||
      toPos >= selectedSlotIndices.length ||
      fromPos === toPos
    ) {
      return;
    }
    const next = [...selectedSlotIndices];
    const [moved] = next.splice(fromPos, 1);
    next.splice(toPos, 0, moved);
    onReorderSelectedSlots(next);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#FDE8EE] px-3 py-1 text-xs font-bold text-[#D96B84]">
            Step 3 of 5
          </span>
          <h1 className="font-display mt-2 text-2xl font-bold text-[#2C2627] sm:text-3xl">
            Pick {needCount} favorite {needCount === 1 ? 'shot' : 'shots'}
          </h1>
          <p className="mt-1 text-sm text-[#7A6F72]">
            Tap photos in the order you want them inside {titleLabel}, or reorder them below.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onAutoPick}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE3DC] bg-white px-4 py-2 text-xs font-bold text-[#2C2627] transition hover:bg-[#FAF9F6]"
          >
            <Wand2 className="h-3.5 w-3.5 text-[#D96B84]" />
            <span>Auto-Pick</span>
          </button>
          <button
            type="button"
            onClick={onBackToShoot}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#EAE3DC] bg-white px-4 py-2 text-xs font-bold text-[#7A6F72] transition hover:text-[#2C2627]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Retake Shots</span>
          </button>
        </div>
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1.35fr_0.75fr]">
        {/* Left: Captured Shots 3x2 Grid */}
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {shots.map((shot, idx) => {
            const pickOrder = selectedSlotIndices.indexOf(idx);
            const isPicked = pickOrder !== -1;

            return (
              <button
                key={idx}
                type="button"
                disabled={!shot}
                onClick={() => shot && onToggleSlotSelection(idx)}
                className={`group relative aspect-[4/3] overflow-hidden rounded-2xl border-2 bg-white transition ${
                  !shot
                    ? 'cursor-not-allowed border-dashed border-[#DFD5CC] opacity-55'
                    : isPicked
                      ? 'border-[#D96B84] shadow-md ring-4 ring-[#FDE8EE]'
                      : 'border-[#EAE3DC] hover:border-[#D96B84]/60'
                }`}
              >
                {shot ? (
                  <img
                    src={shot.dataUrl}
                    alt={`Captured shot ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-xs font-semibold text-[#A5999C]">
                    Shot {idx + 1} empty
                  </div>
                )}

                <span className="absolute top-2 left-2 rounded-full bg-white/90 px-2 py-0.5 text-[10px] font-bold text-[#2C2627]">
                  #{idx + 1}
                </span>

                {isPicked && (
                  <span className="absolute top-2 right-2 flex h-7 w-7 items-center justify-center rounded-full bg-[#D96B84] text-xs font-extrabold text-white shadow-sm">
                    {pickOrder + 1}
                  </span>
                )}
              </button>
            );
          })}
        </div>

        {/* Right: Order Controls + Live Strip / Canva Template Preview */}
        <div className="flex flex-col justify-between rounded-3xl border border-[#EAE3DC] bg-white p-5 shadow-sm">
          <div>
            <div className="flex items-center justify-between gap-2">
              <h2 className="font-display line-clamp-1 text-sm font-bold text-[#2C2627]">
                {titleLabel}
              </h2>
              <span className="shrink-0 rounded-full bg-[#FDE8EE] px-2.5 py-0.5 text-xs font-bold text-[#D96B84]">
                {selectedSlotIndices.length}/{needCount} picked
              </span>
            </div>

            {/* Order in Frame Bar */}
            {selectedSlotIndices.length > 1 && (
              <div className="mt-3 rounded-2xl border border-[#EAE3DC] bg-[#FAF9F6] p-2.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-[11px] font-bold text-[#7A6F72]">
                    Order in Frame
                  </span>
                  <span className="text-[10px] text-[#8B7E81]">
                    Drag or use ← →
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {selectedSlotIndices.map((slotIdx, pos) => {
                    const pickedShot = shots[slotIdx];
                    if (!pickedShot) return null;
                    return (
                      <div
                        key={`${slotIdx}-${pos}`}
                        draggable
                        onDragStart={() => setDragPos(pos)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => {
                          if (dragPos !== null && dragPos !== pos) {
                            moveOrder(dragPos, pos);
                          }
                          setDragPos(null);
                        }}
                        onDragEnd={() => setDragPos(null)}
                        className={`flex w-[64px] cursor-grab flex-col items-center rounded-xl border bg-white p-1 shadow-2xs transition active:cursor-grabbing ${
                          dragPos === pos
                            ? 'border-[#D96B84] opacity-60'
                            : 'border-[#EAE3DC] hover:border-[#5B9BD5]'
                        }`}
                      >
                        <div className="relative aspect-[4/3] w-full overflow-hidden rounded-lg">
                          <img
                            src={pickedShot.dataUrl}
                            alt={`Order ${pos + 1}`}
                            className="h-full w-full object-cover"
                          />
                          <span className="absolute top-0.5 left-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-[#D96B84] text-[9px] font-bold text-white">
                            {pos + 1}
                          </span>
                        </div>
                        <div className="mt-1 flex w-full items-center justify-between">
                          <button
                            type="button"
                            disabled={pos === 0}
                            onClick={() => moveOrder(pos, pos - 1)}
                            className="rounded p-0.5 text-[#7A6F72] hover:bg-[#FAF9F6] hover:text-[#2C2627] disabled:opacity-30"
                            title="Move earlier"
                          >
                            <ChevronLeft className="h-3 w-3" />
                          </button>
                          <span className="text-[9px] font-bold text-[#8B7E81]">
                            #{slotIdx + 1}
                          </span>
                          <button
                            type="button"
                            disabled={pos === selectedSlotIndices.length - 1}
                            onClick={() => moveOrder(pos, pos + 1)}
                            className="rounded p-0.5 text-[#7A6F72] hover:bg-[#FAF9F6] hover:text-[#2C2627] disabled:opacity-30"
                            title="Move later"
                          >
                            <ChevronRight className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            <div className="mt-4 flex justify-center rounded-2xl bg-[#FAF9F6] p-4">
              {activeCanvaTemplate ? (
                <div
                  className="overflow-hidden rounded-xl shadow-md"
                  style={{
                    width:
                      activeCanvaTemplate.width / activeCanvaTemplate.height >= 0.68
                        ? 'min(100%, 240px)'
                        : 'min(100%, 175px)',
                    aspectRatio: `${activeCanvaTemplate.width} / ${activeCanvaTemplate.height}`,
                  }}
                >
                  <canvas ref={previewCanvasRef} className="block h-full w-full" />
                </div>
              ) : (
                <div
                  className={`grid gap-2 rounded-2xl border border-[#EAE3DC] bg-white p-3 shadow-xs ${
                    layout.cols === 2 ? 'w-56 grid-cols-2' : 'w-36 grid-cols-1'
                  }`}
                >
                  {Array.from({ length: needCount }).map((_, pos) => {
                    const slotIdx = selectedSlotIndices[pos];
                    const pickedShot = slotIdx !== undefined ? shots[slotIdx] : null;
                    return (
                      <div
                        key={pos}
                        className="flex aspect-[4/3] items-center justify-center overflow-hidden rounded-lg bg-[#F5EFE9]"
                      >
                        {pickedShot ? (
                          <img
                            src={pickedShot.dataUrl}
                            alt={`Slot ${pos + 1}`}
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-[11px] font-bold text-[#B5A9AC]">
                            {pos + 1}
                          </span>
                        )}
                      </div>
                    );
                  })}
                  <div
                    className={`pt-1 text-center text-[9px] font-bold text-[#8B7E81] ${
                      layout.cols === 2 ? 'col-span-2' : ''
                    }`}
                  >
                    PURIKURA STUDIO
                  </div>
                </div>
              )}
            </div>
          </div>

          <button
            type="button"
            disabled={selectedSlotIndices.length === 0}
            onClick={onProceedToStyle}
            className="mt-5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#D96B84] px-6 py-3.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#C95C75] disabled:cursor-not-allowed disabled:opacity-45"
          >
            <Check className="h-4 w-4" />
            <span>Style Your Strip</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
};
