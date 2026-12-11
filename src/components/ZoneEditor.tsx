import React, { useEffect, useRef, useState } from 'react';
import { Eye, Plus, Trash2 } from 'lucide-react';
import { ConcreteFinish, Point2D, PrintZone, ProcessedLogo, Product, SurfaceType } from '../types';
import { getSampleVoraLogoDataUrl, processLogoImage } from '../engine/logoProcessor';
import { renderProductMockup } from '../engine/mockupEngine';

interface ZoneEditorProps {
  imageUrl: string;
  zones: PrintZone[];
  onChangeZones: (zones: PrintZone[]) => void;
}

const SURFACE_OPTIONS: { value: SurfaceType; label: string }[] = [
  { value: 'dark_matte', label: 'Dark Matte' },
  { value: 'light_matte', label: 'Light Matte' },
  { value: 'metallic', label: 'Metallic / Silver' },
  { value: 'fabric_dark', label: 'Dark Fabric' },
  { value: 'fabric_light', label: 'Light Fabric / Canvas' },
  { value: 'clear_pvc', label: 'Clear PVC / Transparent' },
];

const FINISH_OPTIONS: { value: ConcreteFinish; label: string }[] = [
  { value: 'original', label: 'UV Full Color' },
  { value: 'white', label: 'White Print' },
  { value: 'silver', label: 'Silver Laser' },
  { value: 'gold', label: 'Gold Foil' },
  { value: 'embroidery', label: 'Embroidery' },
  { value: 'deboss', label: 'Blind Deboss' },
  { value: 'dark', label: 'Charcoal / Dark' },
];

export const ZoneEditor: React.FC<ZoneEditorProps> = ({
  imageUrl,
  zones,
  onChangeZones,
}) => {
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [showSample, setShowSample] = useState(true);
  const [sampleLogo, setSampleLogo] = useState<ProcessedLogo | null>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const dragInfo = useRef<{
    type: 'corner' | 'move' | null;
    cornerIdx: number;
    startX: number;
    startY: number;
    origCorners: [Point2D, Point2D, Point2D, Point2D];
  }>({
    type: null,
    cornerIdx: 0,
    startX: 0,
    startY: 0,
    origCorners: [
      { x: 0.3, y: 0.3 },
      { x: 0.7, y: 0.3 },
      { x: 0.7, y: 0.7 },
      { x: 0.3, y: 0.7 },
    ],
  });

  useEffect(() => {
    processLogoImage(getSampleVoraLogoDataUrl(), 'VORA-Sample.svg', {
      removeBackground: false,
      tolerance: 30,
    })
      .then(setSampleLogo)
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (selectedIdx >= zones.length && zones.length > 0) {
      setSelectedIdx(zones.length - 1);
    }
  }, [zones.length, selectedIdx]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || !imageUrl) return;
    const dummyProduct: Product = {
      id: 'preview',
      nameEn: 'Preview',
      nameAr: 'معاينة',
      subtitleEn: '',
      subtitleAr: '',
      category: 'accessories',
      imageUrl,
      active: true,
      sortOrder: 0,
      zones,
    };
    renderProductMockup(canvas, dummyProduct, showSample ? sampleLogo : null, {
      maxWidth: 780,
      showZoneGuides: false,
    }).catch(() => {});
  }, [imageUrl, zones, showSample, sampleLogo]);

  const activeZone = zones[selectedIdx];

  const updateActiveZone = (patch: Partial<PrintZone>) => {
    if (!activeZone) return;
    const next = zones.map((z, i) => (i === selectedIdx ? { ...z, ...patch } : z));
    onChangeZones(next);
  };

  const addZone = () => {
    const newZone: PrintZone = {
      id: `zone-${Date.now()}`,
      label: `Print Area ${zones.length + 1}`,
      corners: [
        { x: 0.35, y: 0.38 },
        { x: 0.65, y: 0.38 },
        { x: 0.65, y: 0.62 },
        { x: 0.35, y: 0.62 },
      ],
      surface: 'dark_matte',
      defaultFinish: 'white',
      opacity: 0.9,
      shadingStrength: 0.35,
    };
    onChangeZones([...zones, newZone]);
    setSelectedIdx(zones.length);
  };

  const removeZone = (idx: number) => {
    if (zones.length <= 1) return;
    const next = zones.filter((_, i) => i !== idx);
    onChangeZones(next);
    setSelectedIdx(Math.max(0, idx - 1));
  };

  const clamp01 = (v: number) => Math.max(0.01, Math.min(0.99, Number(v.toFixed(4))));

  const startCornerDrag = (e: React.PointerEvent, cornerIdx: number) => {
    if (!activeZone) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragInfo.current = {
      type: 'corner',
      cornerIdx,
      startX: e.clientX,
      startY: e.clientY,
      origCorners: activeZone.corners.map((c) => ({ ...c })) as [
        Point2D,
        Point2D,
        Point2D,
        Point2D,
      ],
    };
  };

  const startMoveDrag = (e: React.PointerEvent) => {
    if (!activeZone) return;
    e.stopPropagation();
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    dragInfo.current = {
      type: 'move',
      cornerIdx: 0,
      startX: e.clientX,
      startY: e.clientY,
      origCorners: activeZone.corners.map((c) => ({ ...c })) as [
        Point2D,
        Point2D,
        Point2D,
        Point2D,
      ],
    };
  };

  const handlePointerMove = (e: React.PointerEvent) => {
    if (!dragInfo.current.type || !stageRef.current || !activeZone) return;
    const rect = stageRef.current.getBoundingClientRect();
    const dx = (e.clientX - dragInfo.current.startX) / Math.max(1, rect.width);
    const dy = (e.clientY - dragInfo.current.startY) / Math.max(1, rect.height);

    if (dragInfo.current.type === 'corner') {
      const idx = dragInfo.current.cornerIdx;
      const orig = dragInfo.current.origCorners[idx];
      const nextCorners = activeZone.corners.map((c, i) =>
        i === idx ? { x: clamp01(orig.x + dx), y: clamp01(orig.y + dy) } : c
      ) as [Point2D, Point2D, Point2D, Point2D];
      updateActiveZone({ corners: nextCorners });
    } else if (dragInfo.current.type === 'move') {
      const nextCorners = dragInfo.current.origCorners.map((orig) => ({
        x: clamp01(orig.x + dx),
        y: clamp01(orig.y + dy),
      })) as [Point2D, Point2D, Point2D, Point2D];
      updateActiveZone({ corners: nextCorners });
    }
  };

  const handlePointerUp = () => {
    dragInfo.current.type = null;
  };

  const cornerLabels = ['TL', 'TR', 'BR', 'BL'];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {zones.map((z, i) => (
            <button
              key={z.id}
              type="button"
              onClick={() => setSelectedIdx(i)}
              className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
                i === selectedIdx ? 'liquid-pill-active' : 'liquid-pill vora-text-soft'
              }`}
            >
              {i + 1}. {z.label}
            </button>
          ))}
          <button
            type="button"
            onClick={addZone}
            className="liquid-pill vora-gold flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Add Zone</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowSample((s) => !s)}
          className={`liquid-pill flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
            showSample ? 'vora-gold' : 'vora-text-muted'
          }`}
        >
          <Eye className="h-3.5 w-3.5" />
          <span>{showSample ? 'Test Logo: ON' : 'Test Logo: OFF'}</span>
        </button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[1fr_290px]">
        {/* Interactive 4-Corner Stage */}
        <div className="vora-border flex items-center justify-center rounded-2xl border bg-white p-3">
          <div
            ref={stageRef}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            className="relative inline-block max-h-[460px] select-none touch-none"
          >
            <canvas
              ref={canvasRef}
              className="block max-h-[460px] w-auto max-w-full rounded-lg"
            />

            {/* SVG Polygon Overlay */}
            <svg
              viewBox="0 0 100 100"
              preserveAspectRatio="none"
              className="pointer-events-none absolute inset-0 h-full w-full"
            >
              {zones.map((z, idx) => {
                const pts = z.corners.map((c) => `${c.x * 100},${c.y * 100}`).join(' ');
                const isSelected = idx === selectedIdx;
                return (
                  <polygon
                    key={z.id}
                    points={pts}
                    fill={isSelected ? 'rgba(200,146,62,0.14)' : 'rgba(59,130,246,0.08)'}
                    stroke={isSelected ? '#C8923E' : 'rgba(59,130,246,0.75)'}
                    strokeWidth={isSelected ? 0.6 : 0.35}
                    strokeDasharray={isSelected ? '' : '1.4 1.2'}
                  />
                );
              })}
            </svg>

            {/* Draggable Center Handle + 4 Corner Handles for Active Zone */}
            {activeZone && (
              <>
                {(() => {
                  const cx = activeZone.corners.reduce((acc, c) => acc + c.x, 0) / 4;
                  const cy = activeZone.corners.reduce((acc, c) => acc + c.y, 0) / 4;
                  return (
                    <div
                      onPointerDown={startMoveDrag}
                      style={{ left: `${cx * 100}%`, top: `${cy * 100}%` }}
                      className="absolute z-10 flex h-8 w-8 -translate-x-1/2 -translate-y-1/2 cursor-move items-center justify-center rounded-full border-2 border-white bg-[#141C2C]/90 text-[10px] font-bold text-[#F5D89B] shadow-lg sm:h-7 sm:w-7 sm:text-[9px]"
                      title="Drag to move entire print zone"
                    >
                      ✛
                    </div>
                  );
                })()}

                {activeZone.corners.map((c, ci) => (
                  <div
                    key={ci}
                    onPointerDown={(e) => startCornerDrag(e, ci)}
                    style={{ left: `${c.x * 100}%`, top: `${c.y * 100}%` }}
                    className="absolute z-20 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 cursor-grab items-center justify-center rounded-full border-2 border-[#141C2C] bg-[#F3D494] text-[9px] font-extrabold text-[#141C2C] shadow-lg active:cursor-grabbing sm:h-6 sm:w-6"
                    title={`Drag ${cornerLabels[ci]} corner`}
                  >
                    {cornerLabels[ci]}
                  </div>
                ))}
              </>
            )}
          </div>
        </div>

        {/* Active Zone Inspector Controls */}
        {activeZone && (
          <div className="vora-subtle-surface space-y-3 rounded-2xl p-4 text-xs">
            <div className="flex items-center justify-between">
              <span className="vora-gold font-bold">Zone Settings</span>
              {zones.length > 1 && (
                <button
                  type="button"
                  onClick={() => removeZone(selectedIdx)}
                  className="flex items-center gap-1 rounded-full px-2 py-1 text-rose-500 hover:bg-rose-500/10"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Delete</span>
                </button>
              )}
            </div>

            <div>
              <label className="vora-text-muted mb-1 block font-medium">Zone Label</label>
              <input
                type="text"
                value={activeZone.label}
                onChange={(e) => updateActiveZone({ label: e.target.value })}
                className="vora-input w-full rounded-xl px-3 py-2"
              />
            </div>

            <div>
              <label className="vora-text-muted mb-1 block font-medium">Surface Type</label>
              <select
                value={activeZone.surface}
                onChange={(e) => updateActiveZone({ surface: e.target.value as SurfaceType })}
                className="vora-select w-full rounded-xl px-3 py-2"
              >
                {SURFACE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="vora-text-muted mb-1 block font-medium">Default Finish</label>
              <select
                value={activeZone.defaultFinish}
                onChange={(e) =>
                  updateActiveZone({ defaultFinish: e.target.value as ConcreteFinish })
                }
                className="vora-select w-full rounded-xl px-3 py-2"
              >
                {FINISH_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="vora-text-muted mb-1 block font-medium">Clip Shape</label>
              <div className="grid grid-cols-2 gap-1.5">
                {(['rect', 'ellipse'] as const).map((shape) => (
                  <button
                    key={shape}
                    type="button"
                    onClick={() => updateActiveZone({ clipShape: shape })}
                    className={`rounded-xl py-1.5 font-semibold ${
                      (activeZone.clipShape || 'rect') === shape
                        ? 'liquid-pill-active'
                        : 'liquid-pill vora-text-soft'
                    }`}
                  >
                    {shape === 'rect' ? 'Rectangle' : 'Circle / Oval'}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="vora-text-muted font-medium">Opacity</span>
                <span className="vora-gold font-mono font-bold">
                  {Math.round(activeZone.opacity * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0.4}
                max={1}
                step={0.02}
                value={activeZone.opacity}
                onChange={(e) => updateActiveZone({ opacity: Number(e.target.value) })}
                className="glass-slider w-full"
              />
            </div>

            <div>
              <div className="mb-1 flex justify-between">
                <span className="vora-text-muted font-medium">Surface Lighting Blend</span>
                <span className="vora-gold font-mono font-bold">
                  {Math.round((activeZone.shadingStrength ?? 0.35) * 100)}%
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={0.8}
                step={0.05}
                value={activeZone.shadingStrength ?? 0.35}
                onChange={(e) =>
                  updateActiveZone({ shadingStrength: Number(e.target.value) })
                }
                className="glass-slider w-full"
              />
            </div>

            <p className="vora-text-muted pt-1 text-[11px] leading-relaxed">
              Tip: Drag the 4 gold corners (TL, TR, BR, BL) to match tilted products like notebooks, pens, or gift boxes.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};
