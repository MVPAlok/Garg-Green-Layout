import { useCallback, useEffect, useRef, useState } from 'react';
import { copy, STOP_KEYS, STOP_META } from './data/plantCopy';
import TopBar from './components/TopBar';
import ZoneDock from './components/ZoneDock';
import InspectorCard from './components/InspectorCard';
import ViewControls from './components/ViewControls';
import LoadingOverlay from './components/LoadingOverlay';

const DWELL_MS = 6500;
const LABEL_ORDER = ['all', 'active', 'off'];
const ROOF_ORDER = ['auto', 'open', 'closed'];

function getInitialStop() {
  if (typeof window === 'undefined') return -1;
  const param = new URLSearchParams(window.location.search).get('stop');
  if (!param) return -1;
  return STOP_KEYS.indexOf(param);
}

export default function App() {
  const [language, setLanguage] = useState('en');
  const [state, setState] = useState('idle'); // idle | ready | failed
  const [stop, setStop] = useState(getInitialStop);
  const [playing, setPlaying] = useState(false);
  const [finished, setFinished] = useState(false);
  const [showHud, setShowHud] = useState(true);
  const [cardOpen, setCardOpen] = useState(true);
  const [mobileExpanded, setMobileExpanded] = useState(false);
  const [mobileOptionsOpen, setMobileOptionsOpen] = useState(false);
  const [activePreset, setActivePreset] = useState('overview');
  const [labelMode, setLabelMode] = useState('all'); // all | active | off
  const [roofMode, setRoofMode] = useState('auto'); // auto | open | closed
  const [flowing, setFlowing] = useState(true);
  const [lighting, setLighting] = useState('day'); // day | golden
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [snapshotToast, setSnapshotToast] = useState(false);

  const canvasRef = useRef(null);
  const plantRef = useRef(null);
  const labelRefs = useRef([]);
  const stopRef = useRef(stop);
  const labelModeRef = useRef(labelMode);

  const c = copy[language] || copy.en;

  useEffect(() => {
    stopRef.current = stop;
    const url = new URL(window.location.href);
    if (stop >= 0) url.searchParams.set('stop', STOP_KEYS[stop]);
    else url.searchParams.delete('stop');
    window.history.replaceState({}, '', url);
  }, [stop]);

  useEffect(() => {
    labelModeRef.current = labelMode;
  }, [labelMode]);

  const placeLabels = useCallback((points) => {
    const placed = [];
    points
      .map((p, i) => ({ ...p, i }))
      .sort((a, b) => b.y - a.y)
      .forEach(({ x, y, on, i }) => {
        const el = labelRefs.current[i];
        if (!el) return;
        el.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
        el.style.visibility = on ? 'visible' : 'hidden';
        let lift = 26;
        if (on && stopRef.current < 0 && labelModeRef.current === 'all') {
          const half = ((Number(el.dataset.w) || el.firstChild?.offsetWidth || 90)) / 2 + 6;
          el.dataset.w = String(el.firstChild?.offsetWidth || 90);
          for (
            let tries = 0;
            tries < 8 && placed.some((q) => Math.abs(q.x - x) < q.half + half && Math.abs(q.top - (y - lift)) < 32);
            tries += 1
          ) {
            lift += 20;
          }
          placed.push({ x, half, top: y - lift });
        }
        el.style.setProperty('--lift', `${lift}px`);
      });
  }, []);

  useEffect(() => {
    let gone = false;
    const init = async () => {
      try {
        const { createPlant } = await import('./scene/plantScene.js');
        if (gone) return;
        const plant = await createPlant(canvasRef.current, {
          phone: window.matchMedia('(max-width: 767px)').matches,
          onDrag: () => setPlaying(false),
          onFrame: placeLabels,
        });
        if (gone) {
          plant.dispose();
          return;
        }
        plantRef.current = plant;
        if (stopRef.current >= 0) {
          plant.goTo(stopRef.current, true);
        }
        plant.run(true);
        setState('ready');
      } catch (err) {
        console.error('3D plant viewer failed to initialize:', err);
        if (!gone) setState('failed');
      }
    };
    init();

    const onResize = () => plantRef.current?.resize();
    window.addEventListener('resize', onResize);
    return () => {
      gone = true;
      window.removeEventListener('resize', onResize);
      plantRef.current?.dispose();
      plantRef.current = null;
    };
  }, [placeLabels]);

  useEffect(() => {
    labelRefs.current.forEach((el) => {
      if (el) delete el.dataset.w;
    });
  }, [language]);

  const goToStop = useCallback((idx) => {
    setPlaying(false);
    setFinished(false);
    setStop(idx);
    setCardOpen(true);
    setMobileOptionsOpen(false);
    stopRef.current = idx;
    if (idx < 0) setActivePreset('overview');
    else setActivePreset('');
    plantRef.current?.goTo(idx, false);
  }, []);

  const handleTogglePlay = useCallback(() => {
    if (playing) {
      setPlaying(false);
      return;
    }
    setFinished(false);
    setCardOpen(true);
    setMobileOptionsOpen(false);
    setMobileExpanded(false);
    const target = stop < 0 || stop === STOP_KEYS.length - 1 ? 0 : stop;
    setStop(target);
    stopRef.current = target;
    setActivePreset('');
    plantRef.current?.goTo(target, false);
    setPlaying(true);
  }, [playing, stop]);

  useEffect(() => {
    if (!playing) return undefined;
    const id = setTimeout(() => {
      if (stop < STOP_KEYS.length - 1) {
        const next = stop + 1;
        setStop(next);
        stopRef.current = next;
        plantRef.current?.goTo(next, false);
      } else {
        setPlaying(false);
        setFinished(true);
        setStop(-1);
        stopRef.current = -1;
        setActivePreset('overview');
        plantRef.current?.goTo(-1, false);
      }
    }, DWELL_MS);
    return () => clearTimeout(id);
  }, [playing, stop]);

  const handlePrev = useCallback(() => {
    goToStop(stop <= 0 ? STOP_KEYS.length - 1 : stop - 1);
  }, [stop, goToStop]);

  const handleNext = useCallback(() => {
    goToStop(stop >= STOP_KEYS.length - 1 ? 0 : stop + 1);
  }, [stop, goToStop]);

  const handlePreset = useCallback((key) => {
    setPlaying(false);
    setFinished(false);
    setStop(-1);
    stopRef.current = -1;
    setActivePreset(key);
    plantRef.current?.setPreset(key, false);
  }, []);

  const handleReset = useCallback(() => {
    setPlaying(false);
    setFinished(false);
    setStop(-1);
    stopRef.current = -1;
    setActivePreset('overview');
    setCardOpen(true);
    setMobileExpanded(false);
    setMobileOptionsOpen(false);
    plantRef.current?.resetView();
  }, []);

  const handleCycleLabels = useCallback(() => {
    setLabelMode((m) => LABEL_ORDER[(LABEL_ORDER.indexOf(m) + 1) % LABEL_ORDER.length]);
  }, []);

  const handleCycleRoofs = useCallback(() => {
    setRoofMode((m) => {
      const next = ROOF_ORDER[(ROOF_ORDER.indexOf(m) + 1) % ROOF_ORDER.length];
      plantRef.current?.setRoofsMode(next);
      return next;
    });
  }, []);

  const handleToggleFlow = useCallback(() => {
    setFlowing((f) => {
      const next = !f;
      plantRef.current?.setFlowing(next);
      return next;
    });
  }, []);

  const handleToggleLighting = useCallback(() => {
    setLighting((m) => {
      const next = m === 'day' ? 'golden' : 'day';
      plantRef.current?.setLighting(next);
      return next;
    });
  }, []);

  const handleToggleFullscreen = useCallback(() => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  }, []);

  const handleSnapshot = useCallback(() => {
    const plant = plantRef.current;
    if (!plant) return;
    const dataUrl = plant.capturePng();
    const link = document.createElement('a');
    link.download = `VFBE-01-12TPD-${stop >= 0 ? STOP_KEYS[stop] : activePreset || 'overview'}.png`;
    link.href = dataUrl;
    link.click();
    setSnapshotToast(true);
    setTimeout(() => setSnapshotToast(false), 2000);
  }, [stop, activePreset]);

  useEffect(() => {
    const onFs = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFs);
    return () => document.removeEventListener('fullscreenchange', onFs);
  }, []);

  useEffect(() => {
    const onKey = (e) => {
      if (state !== 'ready') return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.code === 'Space') {
        e.preventDefault();
        handleTogglePlay();
      } else if (e.key === 'ArrowRight') {
        handleNext();
      } else if (e.key === 'ArrowLeft') {
        handlePrev();
      } else if (e.key === 'r' || e.key === 'R') {
        handleReset();
      } else if (e.key === 'l' || e.key === 'L') {
        handleCycleLabels();
      } else if (e.key === 'f' || e.key === 'F') {
        handleToggleFullscreen();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [state, handleTogglePlay, handleNext, handlePrev, handleReset, handleCycleLabels, handleToggleFullscreen]);

  const ready = state === 'ready';

  return (
    <main
      className="relative w-full h-[100dvh] overflow-hidden bg-[#d8dfd9]"
      lang={language}
      data-lighting={lighting}
    >
      {/* Poster Fallback */}
      <img
        src="/images/plant-12tpd.webp"
        alt="12 TPD CBG Plant Layout VFBE-01"
        className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-700 ${
          ready ? 'opacity-0 pointer-events-none' : 'opacity-100'
        }`}
      />

      {/* Full-Viewport 3D Canvas */}
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 w-full h-full block cursor-grab active:cursor-grabbing transition-opacity duration-700 ${
          ready ? 'opacity-100' : 'opacity-0'
        }`}
        role="img"
        aria-label={c.subtitle}
      />

      {/* Architectural Leader-Line Callout Pins */}
      {ready && (
        <div className={`pin-layer mode-${labelMode}`}>
          {STOP_KEYS.map((key, i) => (
            <button
              key={`${language}-${key}`}
              type="button"
              ref={(el) => {
                labelRefs.current[i] = el;
              }}
              className={`pin-btn ${i === stop ? 'is-active' : ''}`}
              onClick={() => goToStop(i)}
            >
              <span className="pin-chip">
                <span className="pin-num">{STOP_META[key].num}</span>
                <span>{c.stops[key].title}</span>
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Loading / Fallback Overlay */}
      <LoadingOverlay c={c} state={state} />

      {/* Top Architectural Title Block & Single Instrument Strip */}
      <TopBar
        c={c}
        language={language}
        setLanguage={setLanguage}
        showHud={showHud}
        setShowHud={setShowHud}
        onReset={handleReset}
        isFullscreen={isFullscreen}
        onToggleFullscreen={handleToggleFullscreen}
        ready={ready}
      />

      {showHud && (
        <>
          {/* Desktop Top-Right Architectural Spec Sheet (mobile renders inside bottom stack) */}
          {cardOpen && (
            <div className="hidden md:block">
              <InspectorCard
                c={c}
                stop={stop}
                expanded={mobileExpanded}
                setExpanded={setMobileExpanded}
                onPrev={handlePrev}
                onNext={handleNext}
                onClose={() => {
                  if (stop >= 0) goToStop(-1);
                  setCardOpen(false);
                }}
              />
            </div>
          )}

          {/* Unified Bottom Drafting Dock (Organized Stack on Mobile, Clean Ruler on Desktop) */}
          <div className="pointer-events-none fixed left-3 right-3 bottom-0 z-20 flex flex-col items-center gap-2 safe-bottom sm:pb-5">
            {/* Mobile Compact / Expandable Zone Info Sheet */}
            {cardOpen && !mobileOptionsOpen && (
              <div className="md:hidden w-full">
                <InspectorCard
                  c={c}
                  stop={stop}
                  expanded={mobileExpanded}
                  setExpanded={setMobileExpanded}
                  onPrev={handlePrev}
                  onNext={handleNext}
                  onClose={() => {
                    if (stop >= 0) goToStop(-1);
                    setCardOpen(false);
                  }}
                />
              </div>
            )}

            <ViewControls
              c={c}
              ready={ready}
              activePreset={activePreset}
              onPreset={handlePreset}
              labelMode={labelMode}
              onCycleLabels={handleCycleLabels}
              roofMode={roofMode}
              onCycleRoofs={handleCycleRoofs}
              flowing={flowing}
              onToggleFlow={handleToggleFlow}
              lighting={lighting}
              onToggleLighting={handleToggleLighting}
              onSnapshot={handleSnapshot}
              snapshotToast={snapshotToast}
              mobileOpen={mobileOptionsOpen}
              setMobileOpen={setMobileOptionsOpen}
            />
            <ZoneDock
              c={c}
              language={language}
              stop={stop}
              playing={playing}
              finished={finished}
              ready={ready}
              onSelectStop={goToStop}
              onTogglePlay={handleTogglePlay}
              onPrev={handlePrev}
              onNext={handleNext}
            />
          </div>
        </>
      )}
    </main>
  );
}
