import { Camera, Tag, Layers, Waves, Sun, Sunset } from 'lucide-react';
import { PRESET_KEYS } from '../data/plantCopy';

export default function ViewControls({
  c,
  ready,
  activePreset,
  onPreset,
  labelMode,
  onCycleLabels,
  roofMode,
  onCycleRoofs,
  flowing,
  onToggleFlow,
  lighting,
  onToggleLighting,
  onSnapshot,
  snapshotToast,
}) {
  return (
    <div className="pointer-events-auto arch-sheet rounded-[4px] flex items-center divide-x divide-[var(--rule)] max-w-full overflow-x-auto arch-scroll">
      {/* Camera Presets */}
      <div className="flex items-center px-1 py-1 gap-0.5 flex-shrink-0">
        {PRESET_KEYS.map((key) => (
          <button
            key={key}
            type="button"
            disabled={!ready}
            onClick={() => onPreset(key)}
            className={`px-2 sm:px-2.5 py-1 rounded-[2px] font-mono-tech text-[10px] font-semibold uppercase tracking-[0.05em] whitespace-nowrap transition-colors disabled:opacity-35 ${
              activePreset === key
                ? 'bg-[var(--ink)] text-white'
                : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-black/5'
            }`}
          >
            {c.presets[key]}
          </button>
        ))}
      </div>

      {/* Labels */}
      <button
        type="button"
        disabled={!ready}
        onClick={onCycleLabels}
        title={`${c.labels} (L)`}
        className="h-8 px-2.5 flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--ink)] hover:bg-black/5 whitespace-nowrap disabled:opacity-35 transition-colors flex-shrink-0"
      >
        <Tag className="w-3 h-3 text-[var(--accent)]" />
        <span>{c.labelModes[labelMode]}</span>
      </button>

      {/* Roofs */}
      <button
        type="button"
        disabled={!ready}
        onClick={onCycleRoofs}
        className="h-8 px-2.5 flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--ink)] hover:bg-black/5 whitespace-nowrap disabled:opacity-35 transition-colors flex-shrink-0"
      >
        <Layers className="w-3 h-3 text-[var(--accent)]" />
        <span>{c.roofs}: {c.roofModes[roofMode]}</span>
      </button>

      {/* Flow */}
      <button
        type="button"
        disabled={!ready}
        onClick={onToggleFlow}
        className={`h-8 px-2.5 flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.04em] whitespace-nowrap disabled:opacity-35 transition-colors flex-shrink-0 ${
          flowing
            ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
            : 'text-[var(--muted)] hover:bg-black/5'
        }`}
      >
        <Waves className="w-3 h-3" />
        <span className="hidden sm:inline">{c.flow}</span>
      </button>

      {/* Lighting */}
      <button
        type="button"
        disabled={!ready}
        onClick={onToggleLighting}
        className="h-8 px-2.5 flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.04em] text-[var(--ink)] hover:bg-black/5 whitespace-nowrap disabled:opacity-35 transition-colors flex-shrink-0"
      >
        {lighting === 'day' ? (
          <Sun className="w-3 h-3 text-amber-600" />
        ) : (
          <Sunset className="w-3 h-3 text-orange-600" />
        )}
        <span>{c.lightModes[lighting]}</span>
      </button>

      {/* Save PNG */}
      <button
        type="button"
        disabled={!ready}
        onClick={onSnapshot}
        className="h-8 px-3 flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.05em] text-[var(--accent)] hover:bg-[var(--accent)] hover:text-white whitespace-nowrap disabled:opacity-35 transition-colors flex-shrink-0"
      >
        <Camera className="w-3 h-3" />
        <span>{snapshotToast ? c.snapshotSaved : c.snapshot}</span>
      </button>
    </div>
  );
}
