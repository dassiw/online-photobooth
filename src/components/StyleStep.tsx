import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Calendar,
  ChevronLeft,
  ChevronRight,
  LayoutTemplate,
  Move,
  Palette,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Sparkles,
  Sticker,
  Trash2,
  Type,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { CANVA_TEMPLATES } from '../data/canvaTemplates';
import {
  FRAME_THEMES,
  PHOTO_FILTERS,
  STICKERS,
  stickerToDataUri,
} from '../data/frames';
import type {
  CaptionFontId,
  CapturedShot,
  FrameLayoutId,
  PhotoAdjustment,
  PlacedSticker,
  StripStyleConfig,
} from '../types/booth';
import {
  getNormalizedPhotoSlots,
  getStripDimensions,
  renderPhotoStrip,
} from '../utils/canvas';

interface StyleStepProps {
  shots: CapturedShot[];
  allShots: (CapturedShot | null)[];
  selectedSlotIndices: number[];
  requiredCount: number;
  onReorderOrReplaceSlots: (nextSelectedSlotIndices: number[]) => void;
  layoutId: FrameLayoutId;
  style: StripStyleConfig;
  onChangeStyle: (updater: (prev: StripStyleConfig) => StripStyleConfig) => void;
  onFinish: () => void;
}

type StyleTab = 'photos' | 'canva' | 'frame' | 'filter' | 'stickers' | 'caption';

const DEFAULT_ADJ: PhotoAdjustment = { panX: 0, panY: 0, zoom: 1 };

export const StyleStep: React.FC<StyleStepProps> = ({
  shots,
  allShots,
  selectedSlotIndices,
  requiredCount,
  onReorderOrReplaceSlots,
  layoutId,
  style,
  onChangeStyle,
  onFinish,
}) => {
  const [activeTab, setActiveTab] = useState<StyleTab>('photos');
  const [selectedStickerUid, setSelectedStickerUid] = useState<string | null>(null);
  const [selectedPhotoIndex, setSelectedPhotoIndex] = useState<number>(0);
  const [dragOrderPos, setDragOrderPos] = useState<number | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const previewContainerRef = useRef<HTMLDivElement | null>(null);
  const draggingStickerUidRef = useRef<string | null>(null);
  const draggingPhotoRef = useRef<{
    photoIndex: number;
    rotation: number;
    slotW: number;
    slotH: number;
    startClientX: number;
    startClientY: number;
    startAdj: PhotoAdjustment;
  } | null>(null);

  const dims = getStripDimensions(layoutId, style);
  const isWidePreview = dims.width / dims.height >= 0.68;

  const photoSlots = useMemo(
    () => getNormalizedPhotoSlots(layoutId, style),
    [layoutId, style],
  );

  // Clamp selected photo index when switching to a template with fewer slots
  const safeSelectedPhotoIndex =
    selectedPhotoIndex < Math.max(1, selectedSlotIndices.length)
      ? selectedPhotoIndex
      : 0;

  // Re-render canvas preview whenever strip inputs change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    renderPhotoStrip(canvas, shots, layoutId, style);
  }, [shots, layoutId, style]);

  const getAdjustment = (photoIdx: number): PhotoAdjustment => {
    return style.photoAdjustments?.[photoIdx] ?? DEFAULT_ADJ;
  };

  const setAdjustment = (photoIdx: number, patch: Partial<PhotoAdjustment>) => {
    onChangeStyle((prev) => {
      const current = prev.photoAdjustments?.[photoIdx] ?? DEFAULT_ADJ;
      const nextAdj: PhotoAdjustment = {
        panX: Math.max(-1, Math.min(1, patch.panX ?? current.panX)),
        panY: Math.max(-1, Math.min(1, patch.panY ?? current.panY)),
        zoom: Math.max(1, Math.min(2.5, patch.zoom ?? current.zoom)),
      };
      return {
        ...prev,
        photoAdjustments: {
          ...(prev.photoAdjustments ?? {}),
          [photoIdx]: nextAdj,
        },
      };
    });
  };

  const resetAdjustment = (photoIdx: number) => {
    onChangeStyle((prev) => {
      const nextMap = { ...(prev.photoAdjustments ?? {}) };
      delete nextMap[photoIdx];
      return { ...prev, photoAdjustments: nextMap };
    });
  };

  const resetAllAdjustments = () => {
    onChangeStyle((prev) => ({ ...prev, photoAdjustments: {} }));
  };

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
    onReorderOrReplaceSlots(next);
    setSelectedPhotoIndex(toPos);
  };

  const replaceSlotShot = (pos: number, newBoothSlotIdx: number) => {
    if (pos < 0 || pos >= Math.max(selectedSlotIndices.length, requiredCount)) return;
    const next = [...selectedSlotIndices];
    next[pos] = newBoothSlotIdx;
    onReorderOrReplaceSlots(next);
    resetAdjustment(pos);
  };

  const addSticker = (stickerId: string) => {
    const uid = `stk-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const newSticker: PlacedSticker = {
      uid,
      stickerId,
      x: 0.25 + Math.random() * 0.5,
      y: 0.18 + Math.random() * 0.62,
      scale: 1,
      rotation: Math.round((Math.random() - 0.5) * 18),
    };
    onChangeStyle((prev) => ({
      ...prev,
      stickers: [...prev.stickers, newSticker],
    }));
    setSelectedStickerUid(uid);
  };

  const updateSelectedSticker = (patch: Partial<PlacedSticker>) => {
    if (!selectedStickerUid) return;
    onChangeStyle((prev) => ({
      ...prev,
      stickers: prev.stickers.map((s) =>
        s.uid === selectedStickerUid ? { ...s, ...patch } : s,
      ),
    }));
  };

  const removeSelectedSticker = () => {
    if (!selectedStickerUid) return;
    onChangeStyle((prev) => ({
      ...prev,
      stickers: prev.stickers.filter((s) => s.uid !== selectedStickerUid),
    }));
    setSelectedStickerUid(null);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const box = previewContainerRef.current;
    if (!box) return;

    // 1. Sticker drag takes priority
    const stickerUid = draggingStickerUidRef.current;
    if (stickerUid) {
      const rect = box.getBoundingClientRect();
      const nx = Math.min(0.95, Math.max(0.05, (e.clientX - rect.left) / rect.width));
      const ny = Math.min(0.95, Math.max(0.05, (e.clientY - rect.top) / rect.height));
      onChangeStyle((prev) => ({
        ...prev,
        stickers: prev.stickers.map((s) =>
          s.uid === stickerUid ? { ...s, x: nx, y: ny } : s,
        ),
      }));
      return;
    }

    // 2. Direct photo pan inside frame slot
    const dragPhoto = draggingPhotoRef.current;
    if (dragPhoto) {
      const dx = e.clientX - dragPhoto.startClientX;
      const dy = e.clientY - dragPhoto.startClientY;
      const rad = (-dragPhoto.rotation * Math.PI) / 180;
      const localDx = dx * Math.cos(rad) - dy * Math.sin(rad);
      const localDy = dx * Math.sin(rad) + dy * Math.cos(rad);

      const movedDist = Math.hypot(dx, dy);
      const nextZoom =
        dragPhoto.startAdj.zoom < 1.15 && movedDist > 4
          ? 1.2
          : dragPhoto.startAdj.zoom;

      const panX = dragPhoto.startAdj.panX + (localDx / Math.max(40, dragPhoto.slotW)) * 2.2;
      const panY = dragPhoto.startAdj.panY + (localDy / Math.max(40, dragPhoto.slotH)) * 2.2;

      setAdjustment(dragPhoto.photoIndex, { panX, panY, zoom: nextZoom });
    }
  };

  const stopAllDrags = () => {
    draggingStickerUidRef.current = null;
    draggingPhotoRef.current = null;
  };

  const selectedSticker =
    style.stickers.find((s) => s.uid === selectedStickerUid) ?? null;
  const selectedAdj = getAdjustment(safeSelectedPhotoIndex);
  const hasAnyAdjustment = Object.keys(style.photoAdjustments ?? {}).length > 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-7 sm:px-6">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center rounded-full bg-[#FDE8EE] px-3 py-1 text-xs font-bold text-[#D96B84]">
            Step 4 of 5
          </span>
          <h1 className="font-display mt-2 text-2xl font-bold text-[#2C2627] sm:text-3xl">
            Decorate &amp; position your strip
          </h1>
          <p className="mt-1 text-sm text-[#7A6F72]">
            Drag photos directly inside their frame slots to reposition, scroll to zoom,
            reorder in the <strong>Photos</strong> tab, or add Canva frames &amp; stickers.
          </p>
        </div>

        <button
          type="button"
          onClick={onFinish}
          className="inline-flex items-center gap-2 rounded-2xl bg-[#D96B84] px-6 py-3 text-sm font-bold text-white shadow-sm transition hover:bg-[#C95C75]"
        >
          <span>Finish &amp; Export</span>
          <ArrowRight className="h-4.5 w-4.5" />
        </button>
      </div>

      <div className="grid items-start gap-7 lg:grid-cols-[0.95fr_1.05fr]">
        {/* Left: Interactive Canvas Preview + Photo Pan Layer + Sticker Drag Layer */}
        <div className="flex flex-col items-center rounded-3xl border border-[#EAE3DC] bg-white p-5 shadow-sm">
          <div
            ref={previewContainerRef}
            onPointerMove={handlePointerMove}
            onPointerUp={stopAllDrags}
            onPointerLeave={stopAllDrags}
            className="relative overflow-hidden rounded-2xl shadow-lg select-none"
            style={{
              width: isWidePreview ? 'min(100%, 370px)' : 'min(100%, 275px)',
              aspectRatio: `${dims.width} / ${dims.height}`,
            }}
          >
            <canvas ref={canvasRef} className="block h-full w-full" />

            {/* Photo slot interactive drag/pan hit regions (z-10, beneath stickers) */}
            {photoSlots.map((slot, idx) => {
              const isSelectedPhoto =
                !selectedSticker && slot.photoIndex === safeSelectedPhotoIndex;
              return (
                <button
                  key={`photo-slot-${idx}`}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    const box = previewContainerRef.current;
                    if (!box) return;
                    const rect = box.getBoundingClientRect();
                    setSelectedStickerUid(null);
                    setSelectedPhotoIndex(slot.photoIndex);
                    draggingPhotoRef.current = {
                      photoIndex: slot.photoIndex,
                      rotation: slot.rotation,
                      slotW: slot.w * rect.width,
                      slotH: slot.h * rect.height,
                      startClientX: e.clientX,
                      startClientY: e.clientY,
                      startAdj: { ...getAdjustment(slot.photoIndex) },
                    };
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  }}
                  onWheel={(e) => {
                    e.preventDefault();
                    setSelectedStickerUid(null);
                    setSelectedPhotoIndex(slot.photoIndex);
                    const cur = getAdjustment(slot.photoIndex);
                    const delta = e.deltaY < 0 ? 0.1 : -0.1;
                    setAdjustment(slot.photoIndex, { zoom: cur.zoom + delta });
                  }}
                  style={{
                    left: `${slot.cx * 100}%`,
                    top: `${slot.cy * 100}%`,
                    width: `${slot.w * 100}%`,
                    height: `${slot.h * 100}%`,
                    transform: `translate(-50%, -50%) rotate(${slot.rotation}deg)`,
                  }}
                  className={`absolute z-10 cursor-move touch-none rounded-sm transition-shadow ${
                    isSelectedPhoto
                      ? 'ring-2 ring-[#5B9BD5]/90 ring-inset'
                      : 'hover:ring-2 hover:ring-[#5B9BD5]/45 hover:ring-inset'
                  }`}
                  title={`Drag to reposition Photo ${slot.photoIndex + 1} (scroll to zoom)`}
                >
                  <span className="sr-only">Photo {slot.photoIndex + 1}</span>
                </button>
              );
            })}

            {/* Sticker drag handles (z-20, on top of photo slots) */}
            {style.stickers.map((stk) => {
              const def = STICKERS.find((d) => d.id === stk.stickerId);
              if (!def) return null;
              const isSelected = stk.uid === selectedStickerUid;
              const widthPct = 17 * stk.scale;

              return (
                <button
                  key={stk.uid}
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    draggingPhotoRef.current = null;
                    draggingStickerUidRef.current = stk.uid;
                    setSelectedStickerUid(stk.uid);
                    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
                  }}
                  style={{
                    left: `${stk.x * 100}%`,
                    top: `${stk.y * 100}%`,
                    width: `${widthPct}%`,
                    aspectRatio: `${def.aspect}`,
                    transform: `translate(-50%, -50%) rotate(${stk.rotation}deg)`,
                  }}
                  className={`absolute z-20 cursor-grab touch-none rounded-lg transition-shadow active:cursor-grabbing ${
                    isSelected
                      ? 'ring-2 ring-[#D96B84] ring-offset-2'
                      : 'hover:ring-2 hover:ring-[#5B9BD5]/70'
                  }`}
                  title="Drag to move sticker"
                >
                  <span className="sr-only">{def.label}</span>
                </button>
              );
            })}
          </div>

          {/* Quick Controls Bar below Preview (Sticker OR Selected Photo) */}
          {selectedSticker ? (
            <div className="mt-4 flex flex-wrap items-center gap-2 rounded-2xl border border-[#EAE3DC] bg-[#FAF9F6] px-3 py-2 text-xs font-bold">
              <span className="text-[#7A6F72]">Selected sticker:</span>
              <button
                type="button"
                onClick={() =>
                  updateSelectedSticker({
                    scale: Math.min(1.9, +(selectedSticker.scale + 0.15).toFixed(2)),
                  })
                }
                className="rounded-lg bg-white p-1.5 text-[#2C2627] ring-1 ring-[#EAE3DC] hover:text-[#D96B84]"
                title="Make bigger"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSelectedSticker({
                    scale: Math.max(0.55, +(selectedSticker.scale - 0.15).toFixed(2)),
                  })
                }
                className="rounded-lg bg-white p-1.5 text-[#2C2627] ring-1 ring-[#EAE3DC] hover:text-[#D96B84]"
                title="Make smaller"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() =>
                  updateSelectedSticker({
                    rotation: (selectedSticker.rotation + 15) % 360,
                  })
                }
                className="rounded-lg bg-white p-1.5 text-[#2C2627] ring-1 ring-[#EAE3DC] hover:text-[#D96B84]"
                title="Rotate"
              >
                <RotateCw className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={removeSelectedSticker}
                className="rounded-lg bg-[#FDE8EE] p-1.5 text-[#D96B84] hover:bg-[#FAD6E1]"
                title="Delete sticker"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            selectedSlotIndices.length > 0 && (
              <div className="mt-4 flex flex-wrap items-center justify-center gap-1.5 rounded-2xl border border-[#EAE3DC] bg-[#FAF9F6] px-3 py-2 text-xs font-bold">
                <span className="mr-1 text-[#3C76B0]">
                  Photo {safeSelectedPhotoIndex + 1}
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setAdjustment(safeSelectedPhotoIndex, {
                      zoom: selectedAdj.zoom - 0.15,
                    })
                  }
                  className="rounded-lg bg-white p-1.5 text-[#2C2627] ring-1 ring-[#EAE3DC] hover:text-[#5B9BD5]"
                  title="Zoom out"
                >
                  <ZoomOut className="h-3.5 w-3.5" />
                </button>
                <span className="min-w-[36px] text-center text-[11px] text-[#7A6F72]">
                  {selectedAdj.zoom.toFixed(1)}×
                </span>
                <button
                  type="button"
                  onClick={() =>
                    setAdjustment(safeSelectedPhotoIndex, {
                      zoom: selectedAdj.zoom + 0.15,
                    })
                  }
                  className="rounded-lg bg-white p-1.5 text-[#2C2627] ring-1 ring-[#EAE3DC] hover:text-[#5B9BD5]"
                  title="Zoom in"
                >
                  <ZoomIn className="h-3.5 w-3.5" />
                </button>

                <span className="mx-1 h-4 w-px bg-[#E3D9D0]" />

                <button
                  type="button"
                  disabled={safeSelectedPhotoIndex === 0}
                  onClick={() =>
                    moveOrder(safeSelectedPhotoIndex, safeSelectedPhotoIndex - 1)
                  }
                  className="rounded-lg bg-white p-1.5 text-[#2C2627] ring-1 ring-[#EAE3DC] hover:text-[#D96B84] disabled:opacity-35"
                  title="Move earlier in frame"
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  disabled={safeSelectedPhotoIndex >= selectedSlotIndices.length - 1}
                  onClick={() =>
                    moveOrder(safeSelectedPhotoIndex, safeSelectedPhotoIndex + 1)
                  }
                  className="rounded-lg bg-white p-1.5 text-[#2C2627] ring-1 ring-[#EAE3DC] hover:text-[#D96B84] disabled:opacity-35"
                  title="Move later in frame"
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </button>

                <button
                  type="button"
                  onClick={() => resetAdjustment(safeSelectedPhotoIndex)}
                  className="ml-1 inline-flex items-center gap-1 rounded-lg bg-white px-2 py-1 text-[11px] text-[#7A6F72] ring-1 ring-[#EAE3DC] hover:text-[#D96B84]"
                  title="Reset position and zoom for this photo"
                >
                  <RotateCcw className="h-3 w-3" />
                  <span>Reset</span>
                </button>
              </div>
            )
          )}
        </div>

        {/* Right: Style Editor Tabs */}
        <div className="rounded-3xl border border-[#EAE3DC] bg-white p-5 shadow-sm">
          {/* Tab Buttons */}
          <div className="grid grid-cols-3 gap-1.5 rounded-2xl bg-[#FAF9F6] p-1.5 sm:grid-cols-6">
            {(
              [
                { id: 'photos', label: 'Photos', icon: Move },
                { id: 'canva', label: 'Canva', icon: LayoutTemplate },
                { id: 'frame', label: 'Frame', icon: Palette },
                { id: 'filter', label: 'Filter', icon: SlidersHorizontal },
                { id: 'stickers', label: 'Stickers', icon: Sticker },
                { id: 'caption', label: 'Caption', icon: Type },
              ] as const
            ).map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => setActiveTab(id)}
                className={`flex items-center justify-center gap-1 rounded-xl px-1.5 py-2.5 text-[11px] font-bold transition ${
                  activeTab === id
                    ? 'bg-white text-[#D96B84] shadow-xs'
                    : 'text-[#7A6F72] hover:text-[#2C2627]'
                }`}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{label}</span>
              </button>
            ))}
          </div>

          {/* Tab Panels */}
          <div className="mt-5">
            {activeTab === 'photos' && (
              <div className="space-y-5">
                {/* 1. Reorder Photos in Frame */}
                <div>
                  <div className="flex items-center justify-between">
                    <h2 className="font-display text-sm font-bold text-[#2C2627]">
                      Photo Order in Frame
                    </h2>
                    <span className="text-[11px] text-[#7A6F72]">
                      Drag or use ← → to swap order
                    </span>
                  </div>

                  <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-4">
                    {selectedSlotIndices.map((boothSlotIdx, pos) => {
                      const shot = allShots[boothSlotIdx];
                      const active = pos === safeSelectedPhotoIndex;
                      return (
                        <div
                          key={`${boothSlotIdx}-${pos}`}
                          draggable
                          onDragStart={() => setDragOrderPos(pos)}
                          onDragOver={(e) => e.preventDefault()}
                          onDrop={() => {
                            if (dragOrderPos !== null && dragOrderPos !== pos) {
                              moveOrder(dragOrderPos, pos);
                            }
                            setDragOrderPos(null);
                          }}
                          onDragEnd={() => setDragOrderPos(null)}
                          onClick={() => {
                            setSelectedStickerUid(null);
                            setSelectedPhotoIndex(pos);
                          }}
                          className={`flex cursor-grab flex-col rounded-2xl border p-2 transition active:cursor-grabbing ${
                            active
                              ? 'border-[#5B9BD5] bg-[#E8F2FC]/55 ring-2 ring-[#5B9BD5]/25'
                              : 'border-[#EAE3DC] bg-[#FAF9F6] hover:border-[#5B9BD5]/60'
                          }`}
                        >
                          <div className="relative aspect-[4/3] w-full overflow-hidden rounded-xl bg-white">
                            {shot && (
                              <img
                                src={shot.dataUrl}
                                alt={`Slot ${pos + 1}`}
                                className="h-full w-full object-cover"
                              />
                            )}
                            <span
                              className={`absolute top-1 left-1 flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-white ${
                                active ? 'bg-[#5B9BD5]' : 'bg-[#D96B84]'
                              }`}
                            >
                              {pos + 1}
                            </span>
                          </div>

                          <div className="mt-1.5 flex items-center justify-between">
                            <button
                              type="button"
                              disabled={pos === 0}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveOrder(pos, pos - 1);
                              }}
                              className="rounded-lg bg-white p-1 text-[#7A6F72] ring-1 ring-[#EAE3DC] hover:text-[#2C2627] disabled:opacity-30"
                              title="Move earlier"
                            >
                              <ChevronLeft className="h-3 w-3" />
                            </button>
                            <span className="text-[10px] font-bold text-[#7A6F72]">
                              #{boothSlotIdx + 1}
                            </span>
                            <button
                              type="button"
                              disabled={pos === selectedSlotIndices.length - 1}
                              onClick={(e) => {
                                e.stopPropagation();
                                moveOrder(pos, pos + 1);
                              }}
                              className="rounded-lg bg-white p-1 text-[#7A6F72] ring-1 ring-[#EAE3DC] hover:text-[#2C2627] disabled:opacity-30"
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

                {/* 2. Replace Selected Slot with Any Captured Shot */}
                <div className="border-t border-[#EAE3DC] pt-4">
                  <h3 className="text-xs font-bold text-[#7A6F72]">
                    Replace Slot {safeSelectedPhotoIndex + 1} with:
                  </h3>
                  <div className="mt-2 grid grid-cols-6 gap-2">
                    {allShots.map((shot, boothIdx) => {
                      const isCurrent =
                        selectedSlotIndices[safeSelectedPhotoIndex] === boothIdx;
                      return (
                        <button
                          key={boothIdx}
                          type="button"
                          disabled={!shot}
                          onClick={() => shot && replaceSlotShot(safeSelectedPhotoIndex, boothIdx)}
                          className={`relative aspect-square overflow-hidden rounded-xl border-2 transition ${
                            !shot
                              ? 'cursor-not-allowed border-dashed border-[#DFD5CC] bg-[#FAF9F6] opacity-50'
                              : isCurrent
                                ? 'border-[#5B9BD5] ring-2 ring-[#E8F2FC]'
                                : 'border-[#EAE3DC] hover:border-[#D96B84]'
                          }`}
                          title={shot ? `Use Shot #${boothIdx + 1}` : 'Empty shot'}
                        >
                          {shot ? (
                            <img
                              src={shot.dataUrl}
                              alt={`Shot ${boothIdx + 1}`}
                              className="h-full w-full object-cover"
                            />
                          ) : (
                            <span className="text-[10px] font-bold text-[#B5A9AC]">
                              {boothIdx + 1}
                            </span>
                          )}
                          <span className="absolute right-0.5 bottom-0.5 rounded bg-white/90 px-1 text-[9px] font-bold text-[#2C2627]">
                            #{boothIdx + 1}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* 3. Position & Zoom Sliders for Selected Photo */}
                <div className="space-y-3 rounded-2xl border border-[#EAE3DC] bg-[#FAF9F6] p-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="font-display text-sm font-bold text-[#2C2627]">
                      Position &amp; Zoom · Photo {safeSelectedPhotoIndex + 1}
                    </h3>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => resetAdjustment(safeSelectedPhotoIndex)}
                        className="rounded-lg bg-white px-2.5 py-1 text-[11px] font-bold text-[#7A6F72] ring-1 ring-[#EAE3DC] hover:text-[#D96B84]"
                      >
                        Reset Slot
                      </button>
                      {hasAnyAdjustment && (
                        <button
                          type="button"
                          onClick={resetAllAdjustments}
                          className="rounded-lg bg-[#FDE8EE] px-2.5 py-1 text-[11px] font-bold text-[#D96B84] hover:bg-[#FAD6E1]"
                        >
                          Reset All
                        </button>
                      )}
                    </div>
                  </div>

                  <label className="block">
                    <div className="flex justify-between text-[11px] font-bold text-[#7A6F72]">
                      <span>Zoom</span>
                      <span>{selectedAdj.zoom.toFixed(2)}×</span>
                    </div>
                    <input
                      type="range"
                      min={1}
                      max={2.5}
                      step={0.05}
                      value={selectedAdj.zoom}
                      onChange={(e) =>
                        setAdjustment(safeSelectedPhotoIndex, {
                          zoom: parseFloat(e.target.value),
                        })
                      }
                      className="mt-1 w-full accent-[#5B9BD5]"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between text-[11px] font-bold text-[#7A6F72]">
                      <span>Horizontal (Left ↔ Right)</span>
                      <span>{Math.round(selectedAdj.panX * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.02}
                      value={selectedAdj.panX}
                      onChange={(e) =>
                        setAdjustment(safeSelectedPhotoIndex, {
                          panX: parseFloat(e.target.value),
                        })
                      }
                      className="mt-1 w-full accent-[#5B9BD5]"
                    />
                  </label>

                  <label className="block">
                    <div className="flex justify-between text-[11px] font-bold text-[#7A6F72]">
                      <span>Vertical (Up ↕ Down)</span>
                      <span>{Math.round(selectedAdj.panY * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min={-1}
                      max={1}
                      step={0.02}
                      value={selectedAdj.panY}
                      onChange={(e) =>
                        setAdjustment(safeSelectedPhotoIndex, {
                          panY: parseFloat(e.target.value),
                        })
                      }
                      className="mt-1 w-full accent-[#5B9BD5]"
                    />
                  </label>

                  <p className="text-[11px] text-[#8B7E81]">
                    Tip: You can also drag any photo directly inside the frame preview on
                    the left to pan it (zooming slightly helps reveal more room to move).
                  </p>
                </div>
              </div>
            )}

            {activeTab === 'canva' && (
              <div className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h2 className="font-display text-sm font-bold text-[#2C2627]">
                    Canva Photo Booth Templates ({CANVA_TEMPLATES.length})
                  </h2>
                  {style.canvaTemplateId && (
                    <button
                      type="button"
                      onClick={() =>
                        onChangeStyle((prev) => ({ ...prev, canvaTemplateId: null }))
                      }
                      className="rounded-full bg-[#FDE8EE] px-3 py-1 text-[11px] font-bold text-[#D96B84] hover:bg-[#FAD6E1]"
                    >
                      Use Classic Frame Instead
                    </button>
                  )}
                </div>

                {style.canvaTemplateId && (() => {
                  const activeTpl = CANVA_TEMPLATES.find((t) => t.id === style.canvaTemplateId);
                  return (
                    <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#EAE3DC] bg-[#FAF9F6] p-3.5">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E8F2FC] px-3 py-1 text-[11px] font-bold text-[#3C76B0]">
                        <Sparkles className="h-3.5 w-3.5" />
                        <span>
                          Fits {activeTpl?.shotCount ?? 4}{' '}
                          {(activeTpl?.shotCount ?? 4) === 1 ? 'photo' : 'photos'} directly
                          into template frames
                        </span>
                      </span>

                      <button
                        type="button"
                        onClick={() =>
                          onChangeStyle((prev) => ({
                            ...prev,
                            showCanvaCaptionOverlay: !prev.showCanvaCaptionOverlay,
                          }))
                        }
                        className={`rounded-xl border px-3 py-1.5 text-[11px] font-bold transition ${
                          style.showCanvaCaptionOverlay
                            ? 'border-[#D96B84] bg-[#FDE8EE] text-[#D96B84]'
                            : 'border-[#EAE3DC] bg-white text-[#7A6F72] hover:text-[#2C2627]'
                        }`}
                      >
                        Add Caption &amp; Date Pill Overlay:{' '}
                        {style.showCanvaCaptionOverlay ? 'ON' : 'OFF'}
                      </button>
                    </div>
                  );
                })()}

                <div className="grid max-h-[360px] grid-cols-3 gap-2.5 overflow-y-auto pr-1">
                  {CANVA_TEMPLATES.map((tpl) => {
                    const active = style.canvaTemplateId === tpl.id;
                    return (
                      <button
                        key={tpl.id}
                        type="button"
                        onClick={() =>
                          onChangeStyle((prev) => ({
                            ...prev,
                            canvaTemplateId: tpl.id,
                            canvaGrid: tpl.defaultGrid,
                          }))
                        }
                        className={`flex flex-col rounded-2xl border p-2 text-left transition ${
                          active
                            ? 'border-[#5B9BD5] bg-[#E8F2FC]/55 ring-2 ring-[#5B9BD5]/25'
                            : 'border-[#EAE3DC] bg-[#FAF9F6] hover:border-[#5B9BD5]/60'
                        }`}
                      >
                        <div className="flex h-28 w-full items-center justify-center overflow-hidden rounded-xl bg-[#EAE2DB] p-1">
                          <img
                            src={tpl.imageUrl}
                            alt={tpl.title}
                            loading="lazy"
                            className="max-h-full max-w-full rounded-md object-contain"
                          />
                        </div>
                        <span className="mt-1 inline-block w-fit rounded-full bg-[#FDE8EE] px-1.5 py-0.5 text-[9px] font-bold text-[#D96B84]">
                          {tpl.shotCount} {tpl.shotCount === 1 ? 'photo' : 'photos'}
                        </span>
                        <span className="mt-1 line-clamp-2 text-[10px] leading-tight font-bold text-[#2C2627]">
                          {tpl.title}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'frame' && (
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#2C2627]">
                    Classic Pastel Frames
                  </h2>
                  {style.canvaTemplateId && (
                    <span className="text-[11px] font-medium text-[#7A6F72]">
                      Picking a color switches off Canva template
                    </span>
                  )}
                </div>
                <div className="mt-3 grid grid-cols-3 gap-3">
                  {FRAME_THEMES.map((theme) => {
                    const active = !style.canvaTemplateId && style.theme === theme.id;
                    return (
                      <button
                        key={theme.id}
                        type="button"
                        onClick={() =>
                          onChangeStyle((prev) => ({
                            ...prev,
                            canvaTemplateId: null,
                            theme: theme.id,
                          }))
                        }
                        className={`flex items-center gap-2.5 rounded-2xl border p-3 text-left transition ${
                          active
                            ? 'border-[#D96B84] bg-[#FDE8EE]/45 ring-2 ring-[#D96B84]/20'
                            : 'border-[#EAE3DC] bg-[#FAF9F6] hover:border-[#D96B84]/50'
                        }`}
                      >
                        <span
                          className="h-7 w-7 shrink-0 rounded-full border border-black/10 shadow-2xs"
                          style={{
                            backgroundColor: theme.swatch,
                            backgroundImage:
                              theme.pattern === 'gingham-pink'
                                ? 'repeating-linear-gradient(45deg, rgba(217,107,132,0.25) 0 4px, transparent 4px 8px)'
                                : theme.pattern === 'polka-blue'
                                  ? 'radial-gradient(rgba(91,155,213,0.45) 2px, transparent 2px)'
                                  : undefined,
                            backgroundSize:
                              theme.pattern === 'polka-blue' ? '8px 8px' : undefined,
                          }}
                        />
                        <span className="text-xs font-bold text-[#2C2627]">
                          {theme.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'filter' && (
              <div>
                <h2 className="font-display text-sm font-bold text-[#2C2627]">
                  Photo Filter
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                  {PHOTO_FILTERS.map((filter) => {
                    const active = style.filter === filter.id;
                    return (
                      <button
                        key={filter.id}
                        type="button"
                        onClick={() =>
                          onChangeStyle((prev) => ({ ...prev, filter: filter.id }))
                        }
                        className={`flex flex-col items-center rounded-2xl border p-3 transition ${
                          active
                            ? 'border-[#D96B84] bg-[#FDE8EE]/45 ring-2 ring-[#D96B84]/20'
                            : 'border-[#EAE3DC] bg-[#FAF9F6] hover:border-[#D96B84]/50'
                        }`}
                      >
                        <div
                          className="h-14 w-full overflow-hidden rounded-xl border border-black/5"
                          style={{ background: filter.previewBg }}
                        >
                          {shots[0] && (
                            <img
                              src={shots[0].dataUrl}
                              alt={filter.name}
                              className="h-full w-full object-cover"
                              style={{ filter: filter.cssFilter }}
                            />
                          )}
                        </div>
                        <span className="mt-2 text-xs font-bold text-[#2C2627]">
                          {filter.name}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'stickers' && (
              <div>
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-sm font-bold text-[#2C2627]">
                    Tap to Add Stickers
                  </h2>
                  {style.stickers.length > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        onChangeStyle((prev) => ({ ...prev, stickers: [] }));
                        setSelectedStickerUid(null);
                      }}
                      className="text-xs font-bold text-[#D96B84] hover:underline"
                    >
                      Clear all ({style.stickers.length})
                    </button>
                  )}
                </div>

                <div className="mt-3 grid grid-cols-4 gap-2.5 sm:grid-cols-5">
                  {STICKERS.map((sticker) => (
                    <button
                      key={sticker.id}
                      type="button"
                      onClick={() => addSticker(sticker.id)}
                      className="flex flex-col items-center justify-center rounded-2xl border border-[#EAE3DC] bg-[#FAF9F6] p-2.5 transition hover:-translate-y-0.5 hover:border-[#D96B84] hover:bg-[#FDE8EE]/50"
                    >
                      <img
                        src={stickerToDataUri(sticker)}
                        alt={sticker.label}
                        className="h-11 w-11 object-contain"
                      />
                      <span className="mt-1 truncate text-[10px] font-bold text-[#7A6F72]">
                        {sticker.label}
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {activeTab === 'caption' && (
              <div className="space-y-4">
                <div>
                  <label
                    htmlFor="strip-caption"
                    className="font-display block text-sm font-bold text-[#2C2627]"
                  >
                    Bottom Strip Caption
                  </label>
                  <input
                    id="strip-caption"
                    type="text"
                    maxLength={36}
                    value={style.caption}
                    onChange={(e) =>
                      onChangeStyle((prev) => ({ ...prev, caption: e.target.value }))
                    }
                    placeholder="sunday memories ♡"
                    className="mt-2 w-full rounded-xl border border-[#EAE3DC] bg-[#FAF9F6] px-4 py-2.5 text-sm font-semibold text-[#2C2627] outline-none focus:border-[#D96B84] focus:bg-white"
                  />
                </div>

                <div>
                  <span className="block text-xs font-bold text-[#7A6F72]">
                    Caption Font
                  </span>
                  <div className="mt-2 grid grid-cols-3 gap-2">
                    {(
                      [
                        { id: 'hand', label: 'Handwritten', cls: 'font-hand text-lg' },
                        { id: 'sans', label: 'Cute Sans', cls: 'font-display text-xs' },
                        { id: 'mono', label: 'Film Mono', cls: 'font-mono-booth text-xs' },
                      ] as { id: CaptionFontId; label: string; cls: string }[]
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() =>
                          onChangeStyle((prev) => ({ ...prev, captionFont: f.id }))
                        }
                        className={`rounded-xl border py-2 font-bold transition ${
                          style.captionFont === f.id
                            ? 'border-[#D96B84] bg-[#FDE8EE] text-[#D96B84]'
                            : 'border-[#EAE3DC] bg-[#FAF9F6] text-[#2C2627]'
                        } ${f.cls}`}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid gap-2 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() =>
                      onChangeStyle((prev) => ({ ...prev, showDate: !prev.showDate }))
                    }
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                      style.showDate
                        ? 'border-[#D96B84] bg-[#FDE8EE]/50 text-[#D96B84]'
                        : 'border-[#EAE3DC] bg-[#FAF9F6] text-[#7A6F72]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Date Stamp</span>
                    </span>
                    <span>{style.showDate ? 'ON' : 'OFF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      onChangeStyle((prev) => ({
                        ...prev,
                        showBrandStamp: !prev.showBrandStamp,
                      }))
                    }
                    className={`flex items-center justify-between rounded-xl border px-3.5 py-2.5 text-xs font-bold transition ${
                      style.showBrandStamp
                        ? 'border-[#5B9BD5] bg-[#E8F2FC] text-[#3C76B0]'
                        : 'border-[#EAE3DC] bg-[#FAF9F6] text-[#7A6F72]'
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <Sparkles className="h-3.5 w-3.5" />
                      <span>Studio Stamp</span>
                    </span>
                    <span>{style.showBrandStamp ? 'ON' : 'OFF'}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
