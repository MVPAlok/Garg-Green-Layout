import { ChevronLeft, ChevronRight, ChevronDown, ChevronUp, X } from 'lucide-react';
import { STOP_KEYS, STOP_META } from '../data/plantCopy';

export default function InspectorCard({
  c,
  stop,
  expanded,
  setExpanded,
  onPrev,
  onNext,
  onClose,
}) {
  const isOverview = stop < 0;
  const key = isOverview ? null : STOP_KEYS[stop];
  const info = isOverview ? c.whole : c.stops[key];
  const meta = isOverview ? null : STOP_META[key];

  return (
    <>
      {/* Desktop / Tablet (md+): Top-Right Architectural Spec Sheet */}
      <aside
        key={`desk-${stop}`}
        className="hidden md:block animate-sheet-in fixed right-5 top-[84px] z-20 w-[300px] arch-sheet arch-tick-box rounded-[4px] overflow-hidden"
      >
        <div className="px-4 py-2 border-b border-[var(--rule)] flex items-center justify-between gap-2 bg-black/[0.025]">
          <div className="flex items-center gap-2 min-w-0 font-mono-tech text-[10px] font-semibold uppercase tracking-[0.09em] text-[var(--accent)] truncate">
            <span>{isOverview ? '00' : meta.num}</span>
            <span className="opacity-40">—</span>
            <span className="truncate">{isOverview ? c.whole.badge : c.categories[meta.category]}</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close specification sheet"
            className="p-0.5 text-[var(--muted)] hover:text-[var(--ink)] transition-colors"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="p-5 relative overflow-hidden">
          <span
            aria-hidden="true"
            className="pointer-events-none select-none font-mono-tech font-semibold text-[4.5rem] leading-none text-[var(--ink)] opacity-[0.045] absolute -right-1 -top-2"
          >
            {isOverview ? '00' : meta.num}
          </span>

          <h2 className="relative text-[1.25rem] font-bold tracking-[-0.02em] leading-[1.15] text-[var(--ink)] mb-2.5 pr-4">
            {info.title}
          </h2>
          <p className="relative text-[12.5px] leading-[1.55] text-[var(--muted)] mb-4">
            {info.desc}
          </p>

          <div className="border-t border-b border-[var(--rule)] py-2.5 mb-4">
            <p className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[var(--muted)] mb-1">
              Specification
            </p>
            <p className="font-mono-tech text-[11px] font-medium text-[var(--ink)] leading-snug">
              {info.size}
            </p>
          </div>

          <div className="grid grid-cols-2 border border-[var(--rule)] rounded-[3px] overflow-hidden divide-x divide-[var(--rule)]">
            <button
              type="button"
              onClick={onPrev}
              className="h-9 flex items-center justify-center gap-1 text-[11px] font-mono-tech font-semibold uppercase tracking-wider text-[var(--ink)] hover:bg-black/5 transition-colors"
            >
              <ChevronLeft className="w-3.5 h-3.5" />
              {c.prev}
            </button>
            <button
              type="button"
              onClick={onNext}
              className="h-9 flex items-center justify-center gap-1 text-[11px] font-mono-tech font-semibold uppercase tracking-wider bg-[var(--accent)] text-white hover:bg-[var(--accent-hover)] transition-colors"
            >
              {c.next}
              <ChevronRight className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile (< md): Non-Obstructing Bottom Expandable Info Sheet */}
      <div className="md:hidden pointer-events-auto w-full arch-sheet rounded-[4px] overflow-hidden animate-sheet-in">
        {/* Compact Always-Clean Summary Header Row */}
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left bg-black/[0.02]"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="font-mono-tech text-[10px] font-semibold px-1.5 py-0.5 rounded-[2px] bg-[var(--accent)] text-white flex-shrink-0">
              {isOverview ? '00' : meta.num}
            </span>
            <div className="min-w-0">
              <p className="text-[12.5px] font-bold text-[var(--ink)] truncate leading-tight">
                {info.title}
              </p>
              <p className="font-mono-tech text-[9.5px] text-[var(--muted)] truncate leading-tight mt-0.5">
                {isOverview ? c.whole.badge : meta.dims}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 flex-shrink-0 text-[var(--accent)]">
            <span className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-wider">
              {expanded ? 'Less' : 'Details'}
            </span>
            {expanded ? <ChevronDown className="w-4 h-4" /> : <ChevronUp className="w-4 h-4" />}
          </div>
        </button>

        {/* Expanded Body */}
        {expanded && (
          <div className="px-3.5 pb-3.5 pt-2.5 border-t border-[var(--rule)] max-h-[38dvh] overflow-y-auto arch-scroll">
            <p className="font-mono-tech text-[9.5px] font-semibold uppercase tracking-[0.08em] text-[var(--accent)] mb-1.5">
              {isOverview ? c.whole.badge : c.categories[meta.category]}
            </p>
            <p className="text-[12px] leading-[1.55] text-[var(--muted)] mb-3">
              {info.desc}
            </p>
            <div className="border-t border-b border-[var(--rule)] py-2 mb-3">
              <p className="font-mono-tech text-[9px] uppercase tracking-[0.08em] text-[var(--muted)] mb-0.5">
                Specification
              </p>
              <p className="font-mono-tech text-[10.5px] font-medium text-[var(--ink)]">
                {info.size}
              </p>
            </div>
            <div className="grid grid-cols-2 border border-[var(--rule)] rounded-[3px] overflow-hidden divide-x divide-[var(--rule)]">
              <button
                type="button"
                onClick={onPrev}
                className="h-9 flex items-center justify-center gap-1 text-[10.5px] font-mono-tech font-semibold uppercase text-[var(--ink)] hover:bg-black/5"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                {c.prev}
              </button>
              <button
                type="button"
                onClick={onNext}
                className="h-9 flex items-center justify-center gap-1 text-[10.5px] font-mono-tech font-semibold uppercase bg-[var(--accent)] text-white"
              >
                {c.next}
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}
