import { Maximize2, Minimize2, RotateCcw, Eye, EyeOff } from 'lucide-react';

const LANGS = [
  { code: 'en', label: 'EN' },
  { code: 'hi', label: 'हिं' },
  { code: 'mr', label: 'मर' },
];

export default function TopBar({
  c,
  language,
  setLanguage,
  showHud,
  setShowHud,
  onReset,
  isFullscreen,
  onToggleFullscreen,
  ready,
}) {
  return (
    <header className="pointer-events-none fixed top-0 left-0 right-0 z-30 flex items-center justify-between gap-2 px-3 sm:px-5 safe-top sm:pt-5">
      {/* Architectural Drawing Title Block */}
      <div className="pointer-events-auto arch-sheet arch-tick-box rounded-[4px] flex items-stretch overflow-hidden min-w-0">
        <div className="px-2.5 sm:px-3 py-2 sm:py-2.5 flex items-center justify-center border-r border-[var(--rule)] bg-[var(--accent)] text-white flex-shrink-0">
          <img
            src="/logo.png"
            alt="Victoria Ferrouss BioEnergy"
            className="h-5 w-5 sm:h-7 sm:w-7 object-contain brightness-0 invert"
          />
        </div>
        <div className="px-2.5 sm:px-3.5 py-1.5 sm:py-2 flex flex-col justify-center min-w-0">
          <h1 className="hidden sm:block text-[13px] font-bold tracking-[0.02em] text-[var(--ink)] uppercase truncate leading-tight">
            {c.brand}
          </h1>
          <h1 className="sm:hidden text-[11px] font-bold tracking-[0.03em] text-[var(--ink)] uppercase truncate leading-tight">
            VFBE-01 · 12 TPD
          </h1>
          <div className="flex items-center gap-1.5 sm:gap-2 mt-0.5 font-mono-tech text-[9px] sm:text-[10px] text-[var(--muted)] tracking-[0.04em] uppercase truncate">
            <span className="hidden sm:inline font-semibold text-[var(--accent)]">VFBE-01</span>
            <span className="hidden sm:inline opacity-40">/</span>
            <span className="hidden sm:inline">12 TPD CBG</span>
            <span className="hidden md:inline opacity-40">/</span>
            <span className="hidden md:inline">11.45 ACRES</span>
            <span className="sm:hidden text-[var(--accent)] font-semibold">VFE BioEnergy</span>
          </div>
        </div>
      </div>

      {/* Single Crisp Instrument Strip */}
      <div className="pointer-events-auto arch-sheet rounded-[4px] flex items-center divide-x divide-[var(--rule)] flex-shrink-0">
        {/* Language */}
        <div className="flex items-center px-0.5 sm:px-1 py-0.5 sm:py-1 gap-0.5">
          {LANGS.map((l) => (
            <button
              key={l.code}
              type="button"
              onClick={() => setLanguage(l.code)}
              className={`px-1.5 sm:px-2 py-1.5 sm:py-1 rounded-[2px] text-[10px] font-mono-tech font-semibold transition-colors ${
                language === l.code
                  ? 'bg-[var(--ink)] text-white'
                  : 'text-[var(--muted)] hover:text-[var(--ink)] hover:bg-black/5'
              }`}
            >
              {l.label}
            </button>
          ))}
        </div>

        {/* Hide / Show UI */}
        <button
          type="button"
          onClick={() => setShowHud((v) => !v)}
          title={showHud ? c.controlsHide : c.controlsShow}
          className="h-9 px-2 sm:px-3 flex items-center gap-1.5 text-[11px] font-semibold text-[var(--ink)] hover:bg-black/5 transition-colors"
        >
          {showHud ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
          <span className="hidden md:inline font-mono-tech text-[10px] uppercase tracking-wider">
            {showHud ? c.controlsHide : c.controlsShow}
          </span>
        </button>

        {/* Reset */}
        <button
          type="button"
          onClick={onReset}
          disabled={!ready}
          title={`${c.reset} (R)`}
          className="h-9 w-8 sm:w-9 flex items-center justify-center text-[var(--ink)] hover:bg-black/5 disabled:opacity-35 transition-colors"
        >
          <RotateCcw className="w-3.5 h-3.5" />
        </button>

        {/* Fullscreen (desktop & supported screens) */}
        <button
          type="button"
          onClick={onToggleFullscreen}
          title={isFullscreen ? `${c.exitFullscreen} (F)` : `${c.fullscreen} (F)`}
          className="hidden sm:flex h-9 w-9 items-center justify-center text-[var(--ink)] hover:bg-black/5 transition-colors"
        >
          {isFullscreen ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
      </div>
    </header>
  );
}
