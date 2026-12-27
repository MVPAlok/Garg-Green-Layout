import { Camera, Tag, Layers, Waves, Sun, Sunset, SlidersHorizontal, X } from 'lucide-react';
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
  mobileOpen,
  setMobileOpen,
}) {
  return (
    <>
      {/* Desktop / Tablet (md+): Single Razor-Clean Horizontal Strip */}
      <div className="hidden md:flex pointer-events-auto arch-sheet rounded-[4px] items-center divide-x divide-[var(--rule)] max-w-full overflow-x-auto arch-scroll">
        {/* Camera Presets */}
        <div className="flex items-center px-1 py-1 gap-0.5 flex-shrink-0">
          {PRESET_KEYS.map((key) => (
            <button
              key={key}
              type="button"
              disabled={!ready}
              onClick={() => onPreset(key)}
              className={`px-2.5 py-1 rounded-[2px] font-mono-tech text-[10px] font-semibold uppercase tracking-[0.05em] whitespace-nowrap transition-colors disabled:opacity-35 ${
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
          <span>{c.flow}</span>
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

      {/* Mobile (< md): Organized Floating Options Panel */}
      {mobileOpen && (
        <div className="md:hidden pointer-events-auto w-full arch-sheet rounded-[4px] p-3 animate-sheet-in space-y-3">
          <div className="flex items-center justify-between pb-2 border-b border-[var(--rule)]">
            <span className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.1em] text-[var(--accent)]">
              View &amp; Display Options
            </span>
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-0.5 text-[var(--muted)] hover:text-[var(--ink)]"
              aria-label="Close options"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Camera Views Grid */}
          <div>
            <p className="font-mono-tech text-[9.5px] uppercase tracking-[0.08em] text-[var(--muted)] mb-1.5">
              Camera Angle
            </p>
            <div className="grid grid-cols-3 gap-1.5">
              {PRESET_KEYS.map((key) => (
                <button
                  key={key}
                  type="button"
                  disabled={!ready}
                  onClick={() => {
                    onPreset(key);
                    setMobileOpen(false);
                  }}
                  className={`h-9 px-2 rounded-[3px] font-mono-tech text-[10px] font-semibold uppercase border transition-colors ${
                    activePreset === key
                      ? 'bg-[var(--ink)] text-white border-[var(--ink)]'
                      : 'bg-white/70 text-[var(--ink)] border-[var(--rule)]'
                  }`}
                >
                  {c.presets[key]}
                </button>
              ))}
            </div>
          </div>

          {/* Display Toggles Grid */}
          <div>
            <p className="font-mono-tech text-[9.5px] uppercase tracking-[0.08em] text-[var(--muted)] mb-1.5">
              Display Controls
            </p>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                disabled={!ready}
                onClick={onCycleLabels}
                className="h-9 px-2.5 rounded-[3px] bg-white/70 border border-[var(--rule)] flex items-center justify-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase text-[var(--ink)]"
              >
                <Tag className="w-3.5 h-3.5 text-[var(--accent)]" />
                {c.labels}: {c.labelModes[labelMode]}
              </button>

              <button
                type="button"
                disabled={!ready}
                onClick={onCycleRoofs}
                className="h-9 px-2.5 rounded-[3px] bg-white/70 border border-[var(--rule)] flex items-center justify-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase text-[var(--ink)]"
              >
                <Layers className="w-3.5 h-3.5 text-[var(--accent)]" />
                {c.roofs}: {c.roofModes[roofMode]}
              </button>

              <button
                type="button"
                disabled={!ready}
                onClick={onToggleFlow}
                className={`h-9 px-2.5 rounded-[3px] border flex items-center justify-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase ${
                  flowing
                    ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
                    : 'bg-white/70 border-[var(--rule)] text-[var(--muted)]'
                }`}
              >
                <Waves className="w-3.5 h-3.5" />
                {c.flow}: {flowing ? c.on : c.off}
              </button>

              <button
                type="button"
                disabled={!ready}
                onClick={onToggleLighting}
                className="h-9 px-2.5 rounded-[3px] bg-white/70 border border-[var(--rule)] flex items-center justify-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase text-[var(--ink)]"
              >
                {lighting === 'day' ? (
                  <Sun className="w-3.5 h-3.5 text-amber-600" />
                ) : (
                  <Sunset className="w-3.5 h-3.5 text-orange-600" />
                )}
                {c.lightModes[lighting]}
              </button>
            </div>
          </div>

          {/* Snapshot Button */}
          <button
            type="button"
            disabled={!ready}
            onClick={() => {
              onSnapshot();
              setMobileOpen(false);
            }}
            className="w-full h-10 rounded-[3px] bg-[var(--accent)] text-white flex items-center justify-center gap-2 font-mono-tech text-[10.5px] font-semibold uppercase tracking-wider"
          >
            <Camera className="w-3.5 h-3.5" />
            {snapshotToast ? c.snapshotSaved : c.snapshot}
          </button>
        </div>
      )}

      {/* Mobile (< md): Clean Compact Quick-Trigger Row */}
      <div className="md:hidden pointer-events-auto flex items-center justify-between gap-2 w-full">
        <button
          type="button"
          onClick={() => setMobileOpen((v) => !v)}
          disabled={!ready}
          className={`h-9 px-3 arch-sheet rounded-[4px] flex items-center gap-1.5 font-mono-tech text-[10px] font-semibold uppercase tracking-wider transition-colors disabled:opacity-40 ${
            mobileOpen ? 'bg-[var(--ink)] text-white' : 'text-[var(--ink)]'
          }`}
        >
          <SlidersHorizontal className="w-3.5 h-3.5 text-[var(--accent)]" />
          <span>{mobileOpen ? 'Close' : 'View Options'}</span>
        </button>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={!ready}
            onClick={onCycleRoofs}
            className="h-9 px-2.5 arch-sheet rounded-[4px] flex items-center gap-1 font-mono-tech text-[9.5px] font-semibold uppercase text-[var(--ink)] disabled:opacity-40"
          >
            <Layers className="w-3 h-3 text-[var(--accent)]" />
            <span>{c.roofModes[roofMode]}</span>
          </button>
          <button
            type="button"
            disabled={!ready}
            onClick={onToggleLighting}
            aria-label={c.lighting}
            className="h-9 w-9 arch-sheet rounded-[4px] flex items-center justify-center text-[var(--ink)] disabled:opacity-40"
          >
            {lighting === 'day' ? (
              <Sun className="w-3.5 h-3.5 text-amber-600" />
            ) : (
              <Sunset className="w-3.5 h-3.5 text-orange-600" />
            )}
          </button>
        </div>
      </div>
    </>
  );
}
