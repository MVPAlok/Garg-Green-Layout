import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { STOP_KEYS, STOP_META } from '../data/plantCopy';

export default function InspectorCard({ c, stop, onPrev, onNext, onClose }) {
  const isOverview = stop < 0;
  const key = isOverview ? null : STOP_KEYS[stop];
  const info = isOverview ? c.whole : c.stops[key];
  const meta = isOverview ? null : STOP_META[key];

  return (
    <aside
      key={stop}
      className="animate-sheet-in fixed right-3 sm:right-5 top-[72px] sm:top-[84px] z-20 w-[min(300px,calc(100vw-24px))] arch-sheet arch-tick-box rounded-[4px] overflow-hidden"
    >
      {/* Top Emerald Index Bar */}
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

      {/* Content */}
      <div className="p-4 sm:p-5 relative overflow-hidden">
        {/* Subtle Architectural Index Mark */}
        <span
          aria-hidden="true"
          className="pointer-events-none select-none font-mono-tech font-semibold text-[4.5rem] leading-none text-[var(--ink)] opacity-[0.045] absolute -right-1 -top-2"
        >
          {isOverview ? '00' : meta.num}
        </span>

        <h2 className="relative text-lg sm:text-[1.25rem] font-bold tracking-[-0.02em] leading-[1.15] text-[var(--ink)] mb-2.5 pr-4">
          {info.title}
        </h2>
        <p className="relative text-[12.5px] leading-[1.55] text-[var(--muted)] mb-4">
          {info.desc}
        </p>

        {/* Crisp Technical Specification Line */}
        <div className="border-t border-b border-[var(--rule)] py-2.5 mb-4">
          <p className="font-mono-tech text-[10px] uppercase tracking-[0.08em] text-[var(--muted)] mb-1">
            Specification
          </p>
          <p className="font-mono-tech text-[11px] font-medium text-[var(--ink)] leading-snug">
            {info.size}
          </p>
        </div>

        {/* Hairline Prev / Next Controls */}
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
  );
}
