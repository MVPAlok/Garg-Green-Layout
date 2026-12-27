import { useEffect, useRef } from 'react';
import { Play, Pause, RotateCw, ChevronLeft, ChevronRight } from 'lucide-react';
import { STOP_KEYS, STOP_META } from '../data/plantCopy';

const SHORT_NAMES = {
  en: {
    raw: 'Raw Shed',
    digester: 'Digesters',
    balloon: 'Balloons',
    purification: 'Purification',
    co2: 'CO₂ Plant',
    cascade: 'Cascade',
    heat: 'Hot Water',
    products: 'Pellets',
  },
  hi: {
    raw: 'कच्चा शेड',
    digester: 'डाइजेस्टर',
    balloon: 'बैलून',
    purification: 'प्यूरिफिकेशन',
    co2: 'CO₂ प्लांट',
    cascade: 'कैस्केड',
    heat: 'हॉट वॉटर',
    products: 'पेलेट',
  },
  mr: {
    raw: 'कच्चे शेड',
    digester: 'डायजेस्टर',
    balloon: 'बलून',
    purification: 'शुद्धीकरण',
    co2: 'CO₂ प्लांट',
    cascade: 'कॅस्केड',
    heat: 'हॉट वॉटर',
    products: 'पेलेट',
  },
};

export default function ZoneDock({
  c,
  language,
  stop,
  playing,
  finished,
  ready,
  onSelectStop,
  onTogglePlay,
  onPrev,
  onNext,
}) {
  const short = SHORT_NAMES[language] || SHORT_NAMES.en;
  const navRef = useRef(null);

  // Smoothly auto-scroll active zone chip into center view on small screens
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;
    const activeIndex = stop < 0 ? 0 : stop + 1;
    const btn = nav.children[activeIndex];
    if (btn) {
      nav.scrollTo({
        left: btn.offsetLeft - nav.clientWidth / 2 + btn.clientWidth / 2,
        behavior: 'smooth',
      });
    }
  }, [stop]);

  return (
    <div className="pointer-events-auto arch-sheet rounded-[4px] flex items-stretch w-full md:w-auto max-w-full overflow-hidden">
      {/* Tour Play Button */}
      <button
        type="button"
        onClick={onTogglePlay}
        disabled={!ready}
        aria-label={playing ? c.pause : finished ? c.replay : c.play}
        className="px-3 sm:px-4 h-11 bg-[var(--accent)] hover:bg-[var(--accent-hover)] text-white flex items-center gap-1.5 sm:gap-2 text-[11px] font-mono-tech font-semibold uppercase tracking-[0.06em] flex-shrink-0 disabled:opacity-40 transition-colors"
      >
        {playing ? (
          <Pause className="w-3.5 h-3.5 fill-current" />
        ) : finished ? (
          <RotateCw className="w-3.5 h-3.5" />
        ) : (
          <Play className="w-3.5 h-3.5 fill-current" />
        )}
        <span className="hidden sm:inline">{playing ? c.pause : finished ? c.replay : c.play}</span>
      </button>

      {/* Prev / Next Step */}
      <div className="flex items-stretch border-r border-[var(--rule)] flex-shrink-0">
        <button
          type="button"
          onClick={onPrev}
          disabled={!ready}
          title={`${c.prev} (←)`}
          aria-label={c.prev}
          className="w-9 flex items-center justify-center text-[var(--ink)] hover:bg-black/5 disabled:opacity-35 transition-colors border-r border-[var(--rule)]"
        >
          <ChevronLeft className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={onNext}
          disabled={!ready}
          title={`${c.next} (→)`}
          aria-label={c.next}
          className="w-9 flex items-center justify-center text-[var(--ink)] hover:bg-black/5 disabled:opacity-35 transition-colors"
        >
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>

      {/* Horizontal Blueprint Zone Ruler */}
      <nav ref={navRef} className="flex-1 flex items-stretch overflow-x-auto arch-scroll divide-x divide-[var(--rule)] min-w-0">
        <button
          type="button"
          onClick={() => onSelectStop(-1)}
          disabled={!ready}
          className={`relative px-3 sm:px-3.5 h-11 flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold flex-shrink-0 transition-colors ${
            stop === -1
              ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
              : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-black/[0.03]'
          }`}
        >
          <span className="font-mono-tech text-[10px] opacity-70">00</span>
          <span>{c.overview}</span>
          {stop === -1 && <span className="absolute left-0 right-0 bottom-0 h-[2.5px] bg-[var(--accent)]" />}
        </button>

        {STOP_KEYS.map((key, i) => {
          const active = i === stop;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onSelectStop(i)}
              disabled={!ready}
              title={c.stops[key].title}
              className={`relative px-3 sm:px-3.5 h-11 flex items-center gap-1.5 whitespace-nowrap text-[11px] font-semibold flex-shrink-0 transition-colors ${
                active
                  ? 'text-[var(--accent)] bg-[var(--accent-soft)]'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-black/[0.03]'
              }`}
            >
              <span className="font-mono-tech text-[10px] opacity-75">{STOP_META[key].num}</span>
              <span>{short[key]}</span>
              {active && <span className="absolute left-0 right-0 bottom-0 h-[2.5px] bg-[var(--accent)]" />}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
