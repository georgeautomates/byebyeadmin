'use client';

// Homepage hero v3: "Show the admin, not just the lorry".
// Text is SSR-rendered; a poster image per shot is on screen from first paint;
// the WebGL scene crossfades in over the posters once the model has loaded and
// the camera is synced to the current scroll position.

import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { preload } from 'react-dom';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { C, FONT, MONO } from '@/lib/constants';
import { useCalendly } from '@/lib/calendly-context';
import { useLenis } from '@/components/LenisProvider';
import {
  HERO_V3_MODEL_URL, POSTER_PROGRESS, ACT_RANGES, actOpacity, actIndexAt, posterWeights, smoothstep,
  type HeroPosterKey,
} from '@/lib/heroV3Timeline';

gsap.registerPlugin(ScrollTrigger);

import type { HeroSafeRegion } from './HeroV3Scene';

const HeroV3Scene = dynamic(() => import('./HeroV3Scene'), { ssr: false, loading: () => null });

interface Act { headline: string; highlight: string; sub: string; label: string }

// Approved copy (Plans/hero-v3-brief.md). No em dashes.
const ACTS: Act[] = [
  {
    label: 'The pile-up',
    // Problem
    headline: 'Your office runs on manual admin.',
    highlight: 'It’s costing you 60 hours a month.',
    sub: 'Orders retyped from emails. PODs chased. Portals checked every hour. All by hand.',
  },
  {
    label: 'The sort',
    // Solution
    headline: 'We build AI that does that admin for you.',
    highlight: 'Automatically, every day.',
    sub: 'It reads the order emails, matches the PODs, checks the portals and raises the invoices. Your team just checks it.',
  },
  {
    label: 'Clear road',
    // Outcome
    headline: 'Those 60 hours come back.',
    highlight: 'You say bye-bye admin.',
    sub: 'Invoices out the same day. Nothing missed. We set it up and run it alongside you until it’s proven.',
  },
];

const POSTERS: { key: HeroPosterKey; alt: string }[] = [
  { key: 'a', alt: 'A lorry surrounded by floating order emails, PODs and invoices marked overdue' },
  { key: 'b', alt: 'An orange AI agent node pulling the paperwork into one stream, each card marked done' },
  { key: 'c', alt: 'The lorry driving on along a clear, open road' },
];

// Responsive layout and reduced motion need media queries, which inline
// styles cannot express. Everything else in this component is inline.
const CSS = `
.hv3-root{position:relative;height:300vh}
.hv3-sticky{position:sticky;top:0;height:100vh;height:100dvh;overflow:hidden;background:${C.bg}}
.hv3-fill{position:absolute;inset:0}
.hv3-poster{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.hv3-grad{position:absolute;inset:0;pointer-events:none;background:linear-gradient(to right,rgba(245,242,239,0.9) 0%,rgba(245,242,239,0.7) 26%,rgba(245,242,239,0) 46%)}
.hv3-acts{position:absolute;left:8%;top:0;bottom:0;width:min(500px,34vw);display:flex;align-items:center}
.hv3-act{position:absolute;left:0;right:0}
.hv3-h1{font-size:clamp(2rem,3.4vw,3.3rem)}
.hv3-sub{font-size:clamp(1rem,1.25vw,1.15rem)}
.hv3-bar{position:absolute;top:92px;left:8%;width:min(400px,32vw)}
.hv3-hint{position:absolute;left:8%;bottom:40px}
.hv3-cta-out{display:none}
@media (max-width:767px){
  .hv3-root{height:280vh}
  .hv3-sticky{top:60px;height:calc(100vh - 60px);height:calc(100dvh - 60px)}
  .hv3-grad{background:linear-gradient(to bottom,rgba(245,242,239,0.94) 0%,rgba(245,242,239,0.8) 32%,rgba(245,242,239,0) 48%)}
  .hv3-acts{left:20px;right:20px;width:auto;top:68px;bottom:auto;display:block}
  .hv3-act{top:0}
  .hv3-h1{font-size:1.7rem}
  .hv3-sub{font-size:0.98rem}
  .hv3-bar{top:12px;left:20px;right:20px;width:auto}
  .hv3-hint{left:0;right:0;bottom:22px;align-items:center !important}
  .hv3-cta-in{display:none !important}
  .hv3-cta-out{display:flex;position:absolute;left:20px;right:20px;bottom:24px;flex-direction:column;gap:10px}
}
@media (prefers-reduced-motion:reduce){
  .hv3-root{height:auto}
  .hv3-sticky{position:relative;height:auto;overflow:visible;display:flex;flex-direction:column}
  .hv3-media{position:relative !important;height:56vh;order:2}
  .hv3-grad,.hv3-bar,.hv3-hint,.hv3-poster-b,.hv3-poster-c,.hv3-canvas,.hv3-cta-out{display:none !important}
  .hv3-acts{position:relative;left:auto;right:auto;top:auto;bottom:auto;width:auto;max-width:640px;display:block;padding:120px 24px 32px 8%;order:1}
  .hv3-act{position:relative;opacity:1 !important;visibility:visible !important;transform:none !important;pointer-events:auto !important;margin-bottom:40px}
  .hv3-cta-in{display:flex !important}
}
@keyframes hv3Dot{0%{transform:translateY(0);opacity:1}100%{transform:translateY(12px);opacity:0}}
@keyframes hv3Pulse{0%{box-shadow:0 0 0 0 rgba(232,97,45,0.45)}70%{box-shadow:0 0 0 8px rgba(232,97,45,0)}100%{box-shadow:0 0 0 0 rgba(232,97,45,0)}}
`;

type Mode = 'pending' | 'motion' | 'reduced';

export function HeroV3() {
  // Start the model download during HTML parse, before any JS runs.
  preload(HERO_V3_MODEL_URL, { as: 'fetch', crossOrigin: 'anonymous' });

  const rootRef = useRef<HTMLDivElement>(null);
  const actRefs = useRef<(HTMLDivElement | null)[]>([]);
  const ctaOutRef = useRef<HTMLDivElement>(null);
  const posterRefs = useRef<Record<string, HTMLImageElement | null>>({});
  const hintRef = useRef<HTMLDivElement>(null);
  const fillRef = useRef<HTMLDivElement>(null);
  const endFadeRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef(0);
  const stickyRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  // Region of the canvas the lorry, cards and node must stay inside (kept
  // clear of the text column). Measured from the real DOM, read every frame.
  const safeRef = useRef<HeroSafeRegion>({ x0: 0.47, x1: 0.97, y0: 0.17, y1: 0.95 });
  const stickyTop = () => (stickyRef.current ? parseFloat(getComputedStyle(stickyRef.current).top) || 0 : 0);
  const actRef = useRef(0);

  const [mode, setMode] = useState<Mode>('pending');
  const [poster, setPoster] = useState<HeroPosterKey | number | null>(null);
  const [debug, setDebug] = useState(false);
  const [sceneReady, setSceneReady] = useState(false);
  const [postersHidden, setPostersHidden] = useState(false);
  const [activeAct, setActiveAct] = useState(0);
  const [isMobile, setIsMobile] = useState(false);
  const { openCalendly } = useCalendly();
  const { lenis } = useLenis();

  // Apply one progress value to every DOM layer (no React re-render per frame)
  const apply = useCallback((p: number) => {
    progressRef.current = p;
    ACTS.forEach((_, i) => {
      const el = actRefs.current[i];
      if (!el) return;
      const o = actOpacity(i, p);
      const dir = p < ACT_RANGES[i][0] + 0.1 ? 1 : -1;
      el.style.opacity = o.toFixed(3);
      el.style.transform = `translate3d(0, ${((1 - o) * 14 * dir).toFixed(1)}px, 0)`;
      el.style.visibility = o < 0.002 ? 'hidden' : 'visible';
    });
    if (ctaOutRef.current) {
      const o = actOpacity(2, p);
      ctaOutRef.current.style.opacity = o.toFixed(3);
      ctaOutRef.current.style.visibility = o < 0.002 ? 'hidden' : 'visible';
    }
    const w = posterWeights(p);
    if (posterRefs.current.b) posterRefs.current.b.style.opacity = w.b.toFixed(3);
    if (posterRefs.current.c) posterRefs.current.c.style.opacity = w.c.toFixed(3);
    if (hintRef.current) hintRef.current.style.opacity = (1 - smoothstep(0.004, 0.03, p)).toFixed(3);
    if (fillRef.current) fillRef.current.style.transform = `scaleX(${p.toFixed(4)})`;
    if (endFadeRef.current) endFadeRef.current.style.opacity = smoothstep(0.86, 1, p).toFixed(3);
    const a = actIndexAt(p);
    if (a !== actRef.current) { actRef.current = a; setActiveAct(a); }
  }, []);

  // Decide mode on the client: reduced motion, poster capture, or normal
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const pp = params.get('heroPoster');
    if (pp) {
      const n = Number(pp);
      setPoster(pp === 'a' || pp === 'b' || pp === 'c' ? pp : Number.isFinite(n) ? n : null);
    }
    setDebug(params.has('heroDebug'));
    setIsMobile(window.innerWidth < 768);
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    setMode(mq.matches && !pp ? 'reduced' : 'motion');
  }, []);

  // Measure the text column so the 3D subject is framed clear of it.
  // Desktop: everything right of the widest act (+32px). Mobile: everything
  // below the tallest act (+16px) and above the bottom CTAs.
  useEffect(() => {
    const measure = () => {
      const sticky = stickyRef.current;
      if (!sticky) return;
      const s = sticky.getBoundingClientRect();
      if (!s.width || !s.height) return;
      let right = 0, bottom = 0;
      actRefs.current.forEach((el) => {
        if (!el) return;
        const r = el.getBoundingClientRect();
        right = Math.max(right, r.right - s.left);
        bottom = Math.max(bottom, r.bottom - s.top);
      });
      const bar = barRef.current?.getBoundingClientRect();
      const barBottom = bar ? bar.bottom - s.top : 0;
      if (window.innerWidth >= 768) {
        safeRef.current = {
          x0: Math.min(0.6, (right + 32) / s.width),
          x1: 0.97,
          y0: Math.max(0.06, (barBottom + 16) / s.height),
          y1: 0.95,
        };
      } else {
        const cta = ctaOutRef.current?.getBoundingClientRect();
        const ctaTop = cta && cta.height > 0 ? cta.top - s.top : s.height * 0.97;
        safeRef.current = {
          x0: 0.03,
          x1: 0.97,
          y0: Math.min(0.6, (bottom + 16) / s.height),
          y1: Math.max(0.7, (ctaTop - 12) / s.height),
        };
      }
    };
    measure();
    const id = requestAnimationFrame(measure);
    document.fonts?.ready.then(measure).catch(() => undefined);
    window.addEventListener('resize', measure);
    return () => { cancelAnimationFrame(id); window.removeEventListener('resize', measure); };
  }, [mode, isMobile, poster]);

  // Scroll -> progress
  useEffect(() => {
    if (mode !== 'motion') return;
    if (poster !== null) {
      apply(typeof poster === 'number' ? poster : POSTER_PROGRESS[poster]);
      return;
    }
    const root = rootRef.current;
    if (!root) return;
    const st = ScrollTrigger.create({
      trigger: root,
      // On mobile the sticky viewport sits below the 60px nav (top: 60px)
      start: () => `top ${stickyTop()}px`,
      end: 'bottom bottom',
      onUpdate: (s) => apply(s.progress),
      onRefresh: (s) => apply(s.progress),
    });
    apply(st.progress);
    return () => st.kill();
  }, [mode, poster, apply]);

  // Once the canvas has faded in, stop compositing the posters underneath
  useEffect(() => {
    if (!sceneReady) { setPostersHidden(false); return; }
    const id = setTimeout(() => setPostersHidden(true), 1100);
    return () => clearTimeout(id);
  }, [sceneReady]);

  const onSceneReady = useCallback(() => setSceneReady(true), []);
  const onSceneLost = useCallback(() => setSceneReady(false), []);

  const scrollToAct = (i: number) => {
    const root = rootRef.current;
    if (!root) return;
    const p = [0, 0.5, 0.86][i];
    const y = root.offsetTop - stickyTop() + p * (root.offsetHeight - window.innerHeight);
    if (lenis) lenis.scrollTo(y, { duration: 1.4 });
    else window.scrollTo({ top: y, behavior: 'smooth' });
  };

  const posterMode = poster !== null;
  const showScene = mode === 'motion';

  return (
    <section ref={rootRef} className="hv3-root" aria-label="ByeByeAdmin: AI that does your haulage admin">
      <style>{CSS}</style>
      {posterMode && <style>{'nav,nextjs-portal{display:none !important}.hv3-sticky{top:0 !important;height:100vh !important}.hv3-grad,.hv3-end,.hv3-bar,.hv3-acts,.hv3-act,.hv3-cta-out,.hv3-hint{visibility:hidden !important}'}</style>}

      <div ref={stickyRef} className="hv3-sticky">
        {/* Posters + 3D canvas */}
        <div className="hv3-fill hv3-media">
          <div
            className="hv3-fill"
            style={{ visibility: postersHidden || posterMode ? 'hidden' : 'visible' }}
            aria-hidden={sceneReady}
          >
            {POSTERS.map((ps, i) => (
              <picture key={ps.key}>
                <source media="(max-width: 767px)" srcSet={`/hero/poster-${ps.key}-m.webp`} />
                <img
                  ref={(el) => { posterRefs.current[ps.key] = el; }}
                  className={`hv3-poster hv3-poster-${ps.key}`}
                  src={`/hero/poster-${ps.key}.webp`}
                  alt={i === 0 ? ps.alt : ''}
                  fetchPriority={i === 0 ? 'high' : 'low'}
                  decoding="async"
                  style={{ opacity: i === 0 ? 1 : 0 }}
                />
              </picture>
            ))}
          </div>

          {showScene && (
            <div
              className="hv3-fill hv3-canvas"
              style={{
                opacity: sceneReady || posterMode ? 1 : 0,
                transition: posterMode ? 'none' : 'opacity 0.9s ease',
              }}
            >
              <HeroV3Scene
                progressRef={progressRef}
                safeRef={safeRef}
                poster={posterMode}
                debug={debug}
                onReady={onSceneReady}
                onLost={onSceneLost}
              />
            </div>
          )}
        </div>

        {/* Text layer. Hidden (but still laid out) in poster mode so the scene can
            frame itself around the same text column the live page has. */}
        {(
          <>
            {/* One subtle gradient for legibility */}
            <div className="hv3-grad" />

            {/* Fade into the next section, only at the very end */}
            <div
              ref={endFadeRef}
              className="hv3-end"
              style={{
                position: 'absolute', left: 0, right: 0, bottom: 0, height: 90, opacity: 0,
                background: `linear-gradient(to bottom, rgba(255,255,255,0), ${C.bgWhite})`, pointerEvents: 'none',
              }}
            />

            {/* Progress bar */}
            <div ref={barRef} className="hv3-bar" style={{ zIndex: 3 }}>
              <ProgressBar active={activeAct} fillRef={fillRef} onStop={scrollToAct} />
            </div>

            {/* Acts */}
            <div className="hv3-acts" style={{ zIndex: 2 }}>
              {ACTS.map((act, i) => (
                <div
                  key={act.label}
                  ref={(el) => { actRefs.current[i] = el; }}
                  className="hv3-act"
                  aria-hidden={i !== activeAct && mode === 'motion'}
                  style={{
                    opacity: i === 0 ? 1 : 0,
                    visibility: i === 0 ? 'visible' : 'hidden',
                    pointerEvents: i === activeAct ? 'auto' : 'none',
                    willChange: 'opacity, transform',
                  }}
                >
                  {i === 0 ? (
                    <h1 className="hv3-h1" style={headlineStyle}>
                      {act.headline} <span style={{ color: C.accent }}>{act.highlight}</span>
                    </h1>
                  ) : (
                    <h2 className="hv3-h1" style={headlineStyle}>
                      {act.headline} <span style={{ color: C.accent }}>{act.highlight}</span>
                    </h2>
                  )}
                  <p className="hv3-sub" style={subStyle}>{act.sub}</p>
                  {i === 2 && (
                    <div className="hv3-cta-in" style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 28 }}>
                      <HeroLink href="/assessment" primary>Find Out What&apos;s Possible →</HeroLink>
                      <HeroLink onClick={openCalendly}>Book a Straight Conversation</HeroLink>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Mobile: Act 3 CTAs sit in the thumb zone at the bottom */}
            <div ref={ctaOutRef} className="hv3-cta-out" style={{ zIndex: 3, opacity: 0, visibility: 'hidden' }}>
              {isMobile && (
                <>
                  <HeroLink href="/assessment" primary fullWidth>Find Out What&apos;s Possible →</HeroLink>
                  <HeroLink onClick={openCalendly} fullWidth solid>Book a Straight Conversation</HeroLink>
                </>
              )}
            </div>

            {/* Scroll hint */}
            <div
              ref={hintRef}
              className="hv3-hint"
              aria-hidden="true"
              style={{ zIndex: 2, display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 8, pointerEvents: 'none' }}
            >
              <span style={{ fontFamily: FONT, fontSize: '0.75rem', fontWeight: 800, letterSpacing: '0.16em', textTransform: 'uppercase', color: 'rgba(31,41,55,0.6)' }}>
                Scroll to see it work
              </span>
              <div style={{ width: 22, height: 34, border: '2px solid rgba(31,41,55,0.4)', borderRadius: 11, display: 'flex', justifyContent: 'center', paddingTop: 6 }}>
                <div style={{ width: 4, height: 4, borderRadius: 2, background: C.accent, animation: 'hv3Dot 1.6s ease infinite' }} />
              </div>
            </div>
          </>
        )}
      </div>
    </section>
  );
}

const headlineStyle: React.CSSProperties = {
  fontFamily: FONT,
  fontWeight: 900,
  color: C.text,
  lineHeight: 1.08,
  letterSpacing: '-0.025em',
  margin: '0 0 16px',
};

const subStyle: React.CSSProperties = {
  fontFamily: FONT,
  color: C.textMid,
  lineHeight: 1.6,
  maxWidth: 480,
  margin: 0,
  fontWeight: 600,
};

// ── Progress bar: 3 stops with readable labels ────────────────────────────────
function ProgressBar({ active, fillRef, onStop }: { active: number; fillRef: React.RefObject<HTMLDivElement | null>; onStop: (i: number) => void }) {
  return (
    <div style={{ position: 'relative', paddingTop: 2 }}>
      {/* Track spans dot 1 to dot 3 */}
      <div style={{ position: 'absolute', top: 8, left: 7, right: 7, height: 2, background: 'rgba(31,41,55,0.14)', borderRadius: 1 }}>
        <div ref={fillRef} style={{ position: 'absolute', inset: 0, background: C.teal, transformOrigin: 'left center', transform: 'scaleX(0)', borderRadius: 1 }} />
      </div>
      <div style={{ position: 'relative', display: 'flex', justifyContent: 'space-between' }}>
        {ACTS.map((act, i) => {
          const isActive = i === active;
          const visited = i < active;
          const align = i === 0 ? 'flex-start' : i === ACTS.length - 1 ? 'flex-end' : 'center';
          return (
            <Fragment key={act.label}>
              <button
                type="button"
                onClick={() => onStop(i)}
                aria-current={isActive ? 'step' : undefined}
                style={{
                  display: 'flex', flexDirection: 'column', alignItems: align, gap: 7,
                  background: 'none', border: 'none', padding: 0, cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    width: 16, height: 16, borderRadius: '50%',
                    background: isActive ? C.accent : visited ? C.teal : C.bgWhite,
                    border: isActive || visited ? 'none' : '2px solid rgba(31,41,55,0.25)',
                    boxSizing: 'border-box',
                    animation: isActive ? 'hv3Pulse 2s ease-out infinite' : 'none',
                    transition: 'background 0.3s ease',
                  }}
                />
                <span
                  style={{
                    fontFamily: MONO, fontSize: '0.72rem', letterSpacing: '0.04em', whiteSpace: 'nowrap',
                    fontWeight: isActive ? 800 : 600,
                    color: isActive ? C.text : visited ? C.teal : C.textMid,
                    transition: 'color 0.3s ease',
                  }}
                >
                  {act.label}
                </span>
              </button>
            </Fragment>
          );
        })}
      </div>
    </div>
  );
}

// ── Hero link button (same pattern as v2) ─────────────────────────────────────
function HeroLink({ children, href, onClick, primary, fullWidth, solid }: { children: React.ReactNode; href?: string; onClick?: () => void; primary?: boolean; fullWidth?: boolean; solid?: boolean }) {
  const styles: React.CSSProperties = {
    display: 'block',
    width: fullWidth ? '100%' : 'auto',
    textAlign: 'center',
    fontFamily: FONT,
    fontSize: '0.95rem',
    fontWeight: 700,
    padding: '14px 28px',
    borderRadius: 8,
    textDecoration: 'none',
    letterSpacing: '0.01em',
    transition: 'all 0.2s ease',
    cursor: 'pointer',
    ...(primary
      ? { background: C.accent, color: '#FFFFFF', border: 'none' }
      : { background: solid ? 'rgba(255,255,255,0.92)' : 'transparent', color: C.accent, border: '1.5px solid rgba(232,97,45,0.55)' }),
  };
  if (href) return <Link href={href} style={styles}>{children}</Link>;
  return <button type="button" onClick={onClick} style={styles}>{children}</button>;
}
