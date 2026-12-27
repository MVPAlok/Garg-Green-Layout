export default function LoadingOverlay({ c, state }) {
  if (state === 'ready') return null;

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex items-center justify-center p-4">
      {state === 'idle' && (
        <div className="arch-sheet arch-tick-box rounded-[4px] px-7 py-6 max-w-sm w-full">
          <p className="font-mono-tech text-[10px] font-semibold uppercase tracking-[0.14em] text-[var(--accent)] mb-2">
            VFBE-01 · 12 TPD
          </p>
          <h2 className="text-base font-bold text-[var(--ink)] mb-1">{c.loadingTitle}</h2>
          <p className="text-xs text-[var(--muted)] leading-relaxed mb-4">{c.loadingSub}</p>
          <div className="h-[2px] w-full bg-black/10 overflow-hidden">
            <div className="h-full w-1/2 bg-[var(--accent)] loading-bar-run" />
          </div>
        </div>
      )}

      {state === 'failed' && (
        <div className="arch-sheet rounded-[4px] px-6 py-4 max-w-md border-amber-600/40">
          <p className="text-xs font-semibold text-amber-900">{c.webglError}</p>
        </div>
      )}
    </div>
  );
}
