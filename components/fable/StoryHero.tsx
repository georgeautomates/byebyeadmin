'use client';

// Home page hero: a 720vh scroll film. One sticky viewport holds the WebGL
// scene (StoryScene) and six copy "acts" that cross-fade as you scroll.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { C, FONT, MONO } from '@/lib/constants';
import { useCalendly } from '@/lib/calendly-context';
import type { StoryScene } from './StoryScene';

export const DISPLAY = "'Archivo', 'Nunito Sans', sans-serif";

const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);
const smooth = (a: number, b: number, x: number) => {
  const t = clamp01((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};

// [start, end] in scroll progress. Keep in step with the beats in StoryScene.
const RANGES: [number, number][] = [
  [-1, 0.125],
  [0.15, 0.285],
  [0.31, 0.43],
  [0.47, 0.615],
  [0.655, 0.81],
  [0.85, 2],
];
const RAIL = ['The problem', 'The reality', 'Software fails', 'The solution', 'The payoff', 'Get started'];

const css = `
.fb-hero{position:relative;height:720vh;background:#05070f}
.fb-sticky{position:sticky;top:0;height:100vh;height:100svh;overflow:hidden;background:radial-gradient(120% 80% at 70% 100%,#1a2440 0%,#05070f 60%);--ink:#F5F2EF;--ink-dim:rgba(245,242,239,.72)}
.fb-canvas{position:absolute;inset:0;width:100%;height:100%;display:block;transition:opacity 1.2s ease}
.fb-scrim{position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,rgba(5,7,15,.82) 0%,rgba(5,7,15,.45) 34%,rgba(5,7,15,0) 62%)}
.fb-scrim.r{background:linear-gradient(270deg,rgba(5,7,15,.8) 0%,rgba(5,7,15,.4) 36%,rgba(5,7,15,0) 62%)}
.fb-cream{position:absolute;left:0;right:0;bottom:0;height:42%;pointer-events:none;background:linear-gradient(180deg,rgba(245,242,239,0) 0%,#F5F2EF 92%)}
.fb-act{position:absolute;top:0;bottom:0;display:flex;flex-direction:column;justify-content:center;width:min(47vw,640px);color:var(--ink);transition:color .5s ease;will-change:transform,opacity}
.fb-left{left:max(5vw,calc((100vw - 1320px)/2))}
.fb-right{right:max(7vw,calc((100vw - 1320px)/2))}
.fb-center{left:0;right:0;margin:0 auto;width:min(92vw,900px);text-align:center;align-items:center;justify-content:flex-start;padding-top:17vh}
.fb-top{left:0;right:0;margin:0 auto;width:min(92vw,1080px);flex-direction:row;align-items:center;justify-content:center;gap:clamp(20px,4vw,56px);bottom:auto;padding-top:clamp(84px,12vh,130px)}
.fb-top .fb-list{margin-top:18px;gap:7px}
.fb-tag{font-family:${MONO};font-size:.74rem;letter-spacing:.18em;text-transform:uppercase;color:${C.accent};font-weight:700;margin-bottom:22px;display:flex;gap:12px;align-items:center}
.fb-tag i{display:block;width:34px;height:2px;background:${C.accent}}
.fb-h{font-family:${DISPLAY};font-stretch:68%;font-weight:900;text-transform:uppercase;line-height:.9;letter-spacing:-.005em;margin:0;font-size:clamp(2.7rem,5.6vw,5.6rem)}
.fb-h2{font-size:clamp(2.4rem,4.7vw,4.7rem)}
.fb-h em{font-style:normal;color:${C.accent}}
.fb-p{font-family:${FONT};font-size:clamp(1rem,1.25vw,1.2rem);line-height:1.6;color:var(--ink-dim);margin:26px 0 0;max-width:33em;transition:color .5s ease}
.fb-big{font-family:${DISPLAY};font-stretch:64%;font-weight:900;line-height:.78;font-size:clamp(9rem,19vw,17rem);color:${C.accent};letter-spacing:-.02em;font-variant-numeric:tabular-nums}
.fb-list{list-style:none;padding:0;margin:26px 0 0;display:grid;gap:10px;font-family:${FONT};font-size:clamp(.98rem,1.15vw,1.12rem);color:var(--ink-dim)}
.fb-list li{display:flex;gap:12px;align-items:baseline}
.fb-list li:before{content:'';flex:none;width:8px;height:8px;border-radius:50%;background:${C.accent};transform:translateY(-1px)}
.fb-btns{display:flex;gap:14px;flex-wrap:wrap;margin-top:34px;justify-content:center}
.fb-btn{font-family:${FONT};font-weight:800;font-size:1.02rem;padding:17px 30px;border-radius:999px;border:2px solid ${C.accent};background:${C.accent};color:#fff;cursor:pointer;text-decoration:none;transition:transform .2s ease,box-shadow .2s ease,background .2s ease;display:inline-block}
.fb-btn:hover{transform:translateY(-2px);box-shadow:0 14px 34px rgba(232,97,45,.35)}
.fb-btn.ghost{background:rgba(255,255,255,.55);color:${C.text};border-color:rgba(31,41,55,.28);backdrop-filter:blur(8px)}
.fb-btn.ghost:hover{box-shadow:0 14px 34px rgba(31,41,55,.14)}
.fb-cue{position:absolute;left:50%;bottom:26px;transform:translateX(-50%);font-family:${MONO};font-size:.68rem;letter-spacing:.2em;text-transform:uppercase;color:rgba(245,242,239,.6);display:flex;flex-direction:column;align-items:center;gap:10px}
.fb-cue i{display:block;width:1px;height:38px;background:linear-gradient(180deg,rgba(245,242,239,.7),rgba(245,242,239,0));animation:fbCue 1.8s ease-in-out infinite;transform-origin:top}
@keyframes fbCue{0%{transform:scaleY(0)}55%{transform:scaleY(1)}100%{transform:scaleY(1);opacity:0}}
.fb-rail{position:absolute;right:28px;top:50%;transform:translateY(-50%);display:flex;flex-direction:column;gap:18px;align-items:flex-end;color:var(--ink);transition:color .5s ease}
.fb-rail div{display:flex;align-items:center;gap:12px;font-family:${MONO};font-size:.62rem;letter-spacing:.14em;text-transform:uppercase;opacity:.38;transition:opacity .4s ease}
.fb-rail div span{opacity:0;transition:opacity .4s ease}
.fb-rail div i{display:block;width:14px;height:2px;background:currentColor;transition:width .4s ease,background .4s ease}
.fb-rail div.on{opacity:1}
.fb-rail div.on span{opacity:1}
.fb-rail div.on i{width:34px;background:${C.accent}}
@media (max-width:767px){
  .fb-sticky{height:calc(100svh - 60px);top:60px}
  .fb-top .fb-list,.fb-top .fb-tag{display:none}
  .fb-top{flex-direction:column;gap:6px;bottom:0;padding-top:0}
  .fb-act,.fb-center,.fb-top{left:20px;right:20px;width:auto;margin:0;text-align:left;align-items:flex-start;justify-content:flex-end;padding:0 0 9vh}
  .fb-scrim,.fb-scrim.r{background:linear-gradient(0deg,rgba(5,7,15,.9) 0%,rgba(5,7,15,.55) 42%,rgba(5,7,15,0) 70%)}
  .fb-h{font-size:clamp(2.3rem,11.5vw,3.4rem)}
  .fb-h2{font-size:clamp(2.1rem,10vw,3rem)}
  .fb-big{font-size:38vw}
  .fb-rail,.fb-cue{display:none}
  .fb-btns{justify-content:flex-start}
  .fb-btn{padding:15px 22px;font-size:.96rem}
}
@media (prefers-reduced-motion:reduce){.fb-cue i{animation:none}}
`;

export function StoryHero() {
  const { openCalendly } = useCalendly();
  const wrap = useRef<HTMLElement>(null);
  const sticky = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const scrim = useRef<HTMLDivElement>(null);
  const scrimR = useRef<HTMLDivElement>(null);
  const cream = useRef<HTMLDivElement>(null);
  const cue = useRef<HTMLDivElement>(null);
  const count = useRef<HTMLSpanElement>(null);
  const acts = useRef<(HTMLDivElement | null)[]>([]);
  const rail = useRef<(HTMLDivElement | null)[]>([]);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    const el = wrap.current!;
    let scene: StoryScene | null = null;
    let dead = false;
    let raf = 0;
    let ps = -1;
    let last = performance.now();
    let navDark: boolean | null = null;
    let px = 0;
    let py = 0;
    const t0 = performance.now();

    import('./StoryScene')
      .then(({ createStoryScene }) => {
        if (dead || !canvas.current) return;
        try {
          scene = createStoryScene(canvas.current, () => setReady(true));
        } catch {
          setReady(true); // no WebGL: the copy still works over the CSS backdrop
        }
      })
      .catch(() => setReady(true));

    const setNav = (dark: boolean) => {
      if (dark === navDark) return;
      navDark = dark;
      window.dispatchEvent(new CustomEvent('bba:nav-theme', { detail: dark ? 'dark' : 'light' }));
    };

    const frame = (now: number) => {
      raf = requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      const rect = el.getBoundingClientRect();
      const vh = window.innerHeight;
      if (rect.bottom < -40 || rect.top > vh) {
        setNav(false);
        return;
      }
      const target = clamp01(-rect.top / Math.max(1, rect.height - vh));
      ps = ps < 0 ? target : ps + (target - ps) * Math.min(1, dt * 9);
      const p = ps;
      const d1 = smooth(0.56, 0.7, p);

      scene?.render(p, (now - t0) / 1000, dt, px, py);

      const s = sticky.current!;
      const dark = d1 > 0.5;
      s.style.setProperty('--ink', dark ? '#1F2937' : '#F5F2EF');
      s.style.setProperty('--ink-dim', dark ? 'rgba(31,41,55,.78)' : 'rgba(245,242,239,.72)');
      setNav(!dark && rect.bottom > 60);
      const sideR = smooth(0.42, 0.47, p);
      if (scrim.current) scrim.current.style.opacity = String((1 - d1) * (1 - sideR));
      if (scrimR.current) scrimR.current.style.opacity = String((1 - d1) * sideR);
      if (cream.current) cream.current.style.opacity = String(smooth(0.86, 0.99, p));
      if (cue.current) cue.current.style.opacity = String(1 - smooth(0.005, 0.03, p));
      if (count.current) count.current.textContent = String(Math.round(60 * smooth(0.655, 0.74, p)));

      let active = 0;
      RANGES.forEach(([a, b], i) => {
        const node = acts.current[i];
        if (!node) return;
        const inn = smooth(a, a + 0.035, p);
        const out = smooth(b - 0.035, b, p);
        const vis = inn * (1 - out);
        node.style.opacity = String(vis);
        node.style.visibility = vis < 0.01 ? 'hidden' : 'visible';
        node.style.pointerEvents = vis > 0.6 ? 'auto' : 'none';
        node.style.transform = `translate3d(0,${((1 - inn) * 44 - out * 44).toFixed(1)}px,0)`;
        if (p >= a - 0.02) active = i;
      });
      rail.current.forEach((r, i) => r?.classList.toggle('on', i === active));
    };
    raf = requestAnimationFrame(frame);

    const onResize = () => scene?.resize();
    const onMove = (e: PointerEvent) => {
      px = (e.clientX / window.innerWidth) * 2 - 1;
      py = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener('resize', onResize);
    window.addEventListener('pointermove', onMove, { passive: true });
    return () => {
      dead = true;
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('pointermove', onMove);
      window.dispatchEvent(new CustomEvent('bba:nav-theme', { detail: 'light' }));
      scene?.dispose();
    };
  }, []);

  const act = (i: number) => (n: HTMLDivElement | null) => {
    acts.current[i] = n;
  };

  return (
    <section ref={wrap} className="fb-hero" data-section="story">
      <style>{css}</style>
      <div ref={sticky} className="fb-sticky">
        <canvas ref={canvas} className="fb-canvas" style={{ opacity: ready ? 1 : 0 }} aria-hidden />
        <div ref={scrim} className="fb-scrim" />
        <div ref={scrimR} className="fb-scrim r" style={{ opacity: 0 }} />
        <div ref={cream} className="fb-cream" style={{ opacity: 0 }} />

        <div ref={act(0)} className="fb-act fb-left">
          <div className="fb-tag"><i />AI automation for UK haulage</div>
          <h1 className="fb-h">
            Your back office is the hardest-working part of your fleet. <em>And it&rsquo;s done by hand.</em>
          </h1>
          <p className="fb-p">Orders typed in. Invoices chased. Portals checked every hour. That&rsquo;s about to change.</p>
        </div>

        <div ref={act(1)} className="fb-act fb-left" style={{ opacity: 0 }}>
          <div className="fb-tag"><i />01 / The reality</div>
          <h2 className="fb-h fb-h2">
            You didn&rsquo;t get into haulage to do <em>data entry.</em>
          </h2>
          <p className="fb-p">
            But right now, data entry is running your office. Someone&rsquo;s typing every order by hand. Matching PODs at the end of the week. Logging into eight portals a day just to check nothing&rsquo;s been missed.
          </p>
        </div>

        <div ref={act(2)} className="fb-act fb-left" style={{ opacity: 0 }}>
          <div className="fb-tag"><i />02 / Software fails</div>
          <h2 className="fb-h fb-h2">
            Software was meant to fix this. <em>It just moved the admin around.</em>
          </h2>
          <p className="fb-p">
            New system to manage. Data to keep clean. Staff to train on it. The jobs still got typed in by hand, just into a different screen. That&rsquo;s not a solution. That&rsquo;s a new problem.
          </p>
        </div>

        <div ref={act(3)} className="fb-act fb-right" style={{ opacity: 0 }}>
          <div className="fb-tag"><i />03 / The solution</div>
          <h2 className="fb-h fb-h2">
            Not software you work in. <em>Software that does the work.</em>
          </h2>
          <p className="fb-p">
            It reads the emails. Matches the PODs. Checks the portals. Raises the invoices. And it learns your operation as it goes: Mark&rsquo;s shorthand, Dave&rsquo;s usual order, the quirks only your team know.
          </p>
        </div>

        <div ref={act(4)} className="fb-act fb-top" style={{ opacity: 0 }}>
          <div className="fb-big"><span ref={count}>0</span></div>
          <div>
            <div className="fb-tag"><i />04 / The payoff</div>
            <h2 className="fb-h fb-h2">hours a month, back.</h2>
            <ul className="fb-list">
              <li>Orders processed before you get in</li>
              <li>Invoices out the same day</li>
              <li>Compliance green without anyone touching it</li>
              <li>Your admin person doing work that needs a person</li>
            </ul>
          </div>
        </div>

        <div ref={act(5)} className="fb-act fb-center" style={{ opacity: 0 }}>
          <h2 className="fb-h">
            We set it up. You say <em>bye-bye admin.</em>
          </h2>
          <p className="fb-p" style={{ marginLeft: 'auto', marginRight: 'auto' }}>
            No enterprise budget. No IT department. No big switch. We run it alongside your operation until you&rsquo;re confident it works, then it goes live.
          </p>
          <div className="fb-btns">
            <Link href="/assessment" className="fb-btn">Find out what&rsquo;s possible →</Link>
            <button type="button" className="fb-btn ghost" onClick={openCalendly}>Book a straight conversation</button>
          </div>
        </div>

        <div className="fb-rail" aria-hidden>
          {RAIL.map((label, i) => (
            <div key={label} ref={(n) => { rail.current[i] = n; }} className={i === 0 ? 'on' : ''}>
              <span>{label}</span><i />
            </div>
          ))}
        </div>
        <div ref={cue} className="fb-cue" aria-hidden>Scroll<i /></div>
      </div>
    </section>
  );
}
