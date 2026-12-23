'use client';

// Home page sections that follow the story hero: manifesto, the six-agent 3D
// deck, the rollout process and the closing call to action.
import { useEffect, useRef, type RefObject } from 'react';
import Link from 'next/link';
import { C, DISPLAY, FONT, MONO } from '@/lib/constants';
import { useCalendly } from '@/lib/calendly-context';

const NIGHT = '#0B1120';
const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Calls `cb` every frame while `ref` is on screen. */
function useFrameWhileVisible<T extends HTMLElement>(ref: RefObject<T | null>, cb: (rect: DOMRect, vh: number) => void) {
  const fn = useRef(cb);
  fn.current = cb;
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    let raf = 0;
    let on = false;
    const tick = () => {
      fn.current(el.getBoundingClientRect(), window.innerHeight);
      if (on) raf = requestAnimationFrame(tick);
    };
    const io = new IntersectionObserver(([e]) => {
      const was = on;
      on = e.isIntersecting;
      if (on && !was) raf = requestAnimationFrame(tick);
    });
    io.observe(el);
    tick();
    return () => {
      on = false;
      io.disconnect();
      cancelAnimationFrame(raf);
    };
  }, [ref]);
}

const css = `
.fs-tag{font-family:${MONO};font-size:.74rem;letter-spacing:.18em;text-transform:uppercase;color:${C.accent};font-weight:700;display:flex;gap:12px;align-items:center}
.fs-tag i{display:block;width:34px;height:2px;background:${C.accent}}
.fs-wrap{max-width:1320px;margin:0 auto;padding:0 max(5vw,24px)}
.fs-h{font-family:${DISPLAY};font-stretch:68%;font-weight:900;text-transform:uppercase;line-height:.92;margin:0}
.fs-h em{font-style:normal;color:${C.accent}}

.fs-man{background:${C.bg};padding:clamp(90px,16vh,180px) 0 clamp(70px,12vh,140px)}
.fs-man p.say{font-family:${DISPLAY};font-stretch:78%;font-weight:800;font-size:clamp(1.9rem,4.3vw,4rem);line-height:1.08;letter-spacing:-.01em;color:${C.text};margin:28px 0 0;max-width:22em}
.fs-man p.say span{opacity:.14;transition:opacity .25s linear}
.fs-man p.say span.hot{color:${C.accent}}
.fs-stats{display:grid;grid-template-columns:repeat(3,1fr);gap:0;margin-top:clamp(56px,9vh,110px);border-top:2px solid ${C.text}}
.fs-stats div{padding:26px 28px 0 0}
.fs-stats b{display:block;font-family:${DISPLAY};font-stretch:66%;font-weight:900;font-size:clamp(4rem,8.5vw,8rem);line-height:.9;color:${C.text};text-transform:uppercase}
.fs-stats em{display:block;font-style:normal;font-family:${DISPLAY};font-stretch:68%;font-weight:900;text-transform:uppercase;font-size:clamp(1.3rem,2vw,1.9rem);color:${C.accent};margin-top:6px}
.fs-stats span{display:block;font-family:${FONT};font-size:1rem;line-height:1.5;color:${C.textMid};margin-top:12px;max-width:22em}

.fs-intro{background:${C.bg};padding:clamp(20px,5vh,60px) 0 clamp(30px,6vh,70px)}
.fs-intro .fs-h{font-size:clamp(2.2rem,4.6vw,4.4rem);color:${C.text};margin-top:22px;max-width:17em}
.fs-intro p{font-family:${FONT};font-size:clamp(1.02rem,1.2vw,1.16rem);line-height:1.6;color:${C.textMid};margin:22px 0 0;max-width:38em}
.fs-deck{position:relative;background:${C.bg}}
.fs-deck-sticky{position:sticky;top:0;height:100vh;height:100svh;overflow:hidden;display:grid;grid-template-columns:minmax(0,44fr) minmax(0,56fr);align-items:center;gap:3vw;max-width:1320px;margin:0 auto;padding:60px max(5vw,24px) 0}
.fs-deck-head{position:absolute;top:92px;left:max(5vw,24px)}
.fs-copy{position:relative;height:min(56vh,460px)}
.fs-copy>div{position:absolute;inset:0;display:flex;flex-direction:column;justify-content:center;will-change:transform,opacity}
.fs-copy h3{font-family:${DISPLAY};font-stretch:68%;font-weight:900;text-transform:uppercase;font-size:clamp(2.2rem,4.1vw,4rem);line-height:.92;margin:16px 0 0;color:${C.text}}
.fs-copy h3 em{font-style:normal;color:${C.accent}}
.fs-copy p{font-family:${FONT};font-size:clamp(1rem,1.15vw,1.12rem);line-height:1.6;color:${C.textMid};margin:20px 0 0;max-width:30em}
.fs-stat{margin-top:26px;display:flex;align-items:baseline;gap:14px}
.fs-stat b{font-family:${DISPLAY};font-stretch:66%;font-weight:900;font-size:clamp(2.4rem,3.6vw,3.4rem);line-height:1;color:${C.accent}}
.fs-stat span{font-family:${MONO};font-size:.68rem;letter-spacing:.14em;text-transform:uppercase;color:${C.textDim}}
.fs-num{font-family:${MONO};font-size:.74rem;letter-spacing:.18em;color:${C.accent};font-weight:700;text-transform:uppercase}
.fs-stage{position:relative;height:min(70vh,600px);perspective:1500px;perspective-origin:50% 40%}
.fs-stage-in{position:absolute;inset:0;transform-style:preserve-3d;transform:rotateY(-13deg) rotateX(5deg)}
.fs-card{position:absolute;left:46%;top:50%;width:min(540px,100%);margin-left:calc(min(540px,100%)/-2);transform-style:preserve-3d;will-change:transform,opacity;background:${NIGHT};color:#E8ECF4;border-radius:20px;border:1px solid rgba(255,255,255,.09);box-shadow:0 40px 90px -30px rgba(11,17,32,.6),0 0 0 1px rgba(11,17,32,.4);padding:22px 24px 20px;font-family:${MONO};font-size:.78rem;line-height:1.5}
.fs-card header{display:flex;align-items:center;gap:10px;color:${C.accent};letter-spacing:.14em;font-size:.68rem;font-weight:700;text-transform:uppercase;padding-bottom:14px;border-bottom:1px solid rgba(255,255,255,.08)}
.fs-card header i{display:block;width:8px;height:8px;border-radius:50%;background:${C.accent};box-shadow:0 0 0 4px rgba(232,97,45,.22);animation:fsPulse 1.6s ease-in-out infinite}
@keyframes fsPulse{50%{box-shadow:0 0 0 8px rgba(232,97,45,0)}}
.fs-msg{margin-top:14px;background:rgba(255,255,255,.05);border-radius:10px;padding:12px 14px;color:#C9D1E0}
.fs-msg small{display:block;color:#7C879B;font-size:.66rem;margin-bottom:6px}
.fs-rows{margin-top:14px;border:1px solid rgba(232,97,45,.28);border-radius:10px;background:rgba(232,97,45,.05);padding:6px 14px}
.fs-rows div{display:flex;justify-content:space-between;gap:16px;padding:7px 0;border-bottom:1px solid rgba(255,255,255,.06)}
.fs-rows div:last-child{border-bottom:0}
.fs-rows span:first-child{color:#7C879B}
.fs-rows .ok{color:#4ADE80}
.fs-rows .warn{color:#FBBF24}
.fs-foot{margin-top:14px;color:#4ADE80;font-size:.7rem;letter-spacing:.1em;text-transform:uppercase;display:flex;gap:8px;align-items:center}
.fs-pips{z-index:30;position:absolute;left:0;right:0;bottom:26px;display:flex;justify-content:center;gap:22px;font-family:${MONO};font-size:.64rem;letter-spacing:.14em;text-transform:uppercase;color:${C.textLight}}
.fs-pips span{transition:color .3s ease;padding-top:10px;border-top:2px solid transparent}
.fs-pips span.on{color:${C.text};border-top-color:${C.accent}}

.fs-proc{background:${NIGHT};color:#F5F2EF;padding:clamp(90px,15vh,170px) 0}
.fs-proc .fs-h{font-size:clamp(2.3rem,5vw,4.8rem);margin-top:22px;max-width:14em}
.fs-steps{display:grid;grid-template-columns:repeat(3,1fr);gap:0;margin-top:clamp(50px,8vh,90px);position:relative}
.fs-line{position:absolute;top:0;left:0;right:0;height:2px;background:rgba(245,242,239,.14)}
.fs-line i{display:block;height:100%;background:${C.accent};transform-origin:left;transform:scaleX(0)}
.fs-steps article{padding:30px 34px 0 0}
.fs-steps small{font-family:${MONO};font-size:.7rem;letter-spacing:.16em;text-transform:uppercase;color:${C.accent};font-weight:700}
.fs-steps h3{font-family:${DISPLAY};font-stretch:68%;font-weight:900;text-transform:uppercase;font-size:clamp(1.7rem,2.6vw,2.5rem);line-height:.95;margin:12px 0 0}
.fs-steps p{font-family:${FONT};font-size:1.02rem;line-height:1.6;color:rgba(245,242,239,.7);margin:14px 0 0;max-width:24em}

.fs-cta{background:${NIGHT};color:#F5F2EF;padding:clamp(60px,10vh,110px) 0 clamp(90px,14vh,150px);overflow:hidden;text-align:center;position:relative}
.fs-marq{display:flex;gap:0;white-space:nowrap;font-family:${DISPLAY};font-stretch:64%;font-weight:900;text-transform:uppercase;font-size:clamp(3.4rem,9vw,8.5rem);line-height:1;color:rgba(245,242,239,.1);animation:fsMarq 46s linear infinite;width:max-content}
.fs-marq.b{animation-direction:reverse;animation-duration:58s;margin-top:6px}
.fs-marq span{padding:0 .28em;position:relative}
.fs-marq span:after{content:'';position:absolute;left:.18em;right:.18em;top:52%;height:.07em;background:${C.accent}}
@keyframes fsMarq{to{transform:translateX(-50%)}}
.fs-cta .fs-h{font-size:clamp(2.4rem,5.6vw,5.4rem);margin:clamp(50px,8vh,90px) auto 0;max-width:13em}
.fs-cta p{font-family:${FONT};font-size:1.12rem;color:rgba(245,242,239,.7);margin:22px 0 0}
.fs-btns{display:flex;gap:14px;flex-wrap:wrap;justify-content:center;margin-top:36px}
.fs-btn{font-family:${FONT};font-weight:800;font-size:1.02rem;padding:17px 30px;border-radius:999px;border:2px solid ${C.accent};background:${C.accent};color:#fff;cursor:pointer;text-decoration:none;transition:transform .2s ease,box-shadow .2s ease;display:inline-block}
.fs-btn:hover{transform:translateY(-2px);box-shadow:0 14px 34px rgba(232,97,45,.4)}
.fs-btn.ghost{background:transparent;border-color:rgba(245,242,239,.35);color:#F5F2EF}

@media (max-width:860px){
  .fs-stats,.fs-steps{grid-template-columns:1fr}
  .fs-stats div{padding:22px 0 26px;border-bottom:1px solid ${C.border}}
  .fs-steps article{padding:26px 0 18px;border-top:1px solid rgba(245,242,239,.14)}
  .fs-line{display:none}
  .fs-deck-sticky{grid-template-columns:1fr;grid-template-rows:auto auto 1fr;gap:0;padding:18px 20px 44px;align-items:start;height:calc(100svh - 60px);top:60px}
  .fs-deck-head{position:static;margin-bottom:6px}
  .fs-copy{height:230px}
  .fs-copy>div{justify-content:flex-start}
  .fs-copy h3{font-size:clamp(1.7rem,7.6vw,2.4rem);margin-top:8px}
  .fs-copy p{font-size:.92rem;line-height:1.45;margin-top:10px}
  .fs-stat{display:none}
  .fs-stage{height:100%;min-height:300px}
  .fs-stage-in{transform:rotateY(-6deg) rotateX(4deg)}
  .fs-card{left:50%;top:6px;--cy:0%;font-size:.66rem;padding:14px 14px 12px;border-radius:14px}
  .fs-rows div{padding:4px 0}
  .fs-msg{padding:8px 10px;margin-top:10px}
  .fs-rows,.fs-foot{margin-top:10px}
  .fs-pips{gap:8px;bottom:16px}
  .fs-pips span{font-size:0;width:30px;padding:0;border-top:3px solid ${C.border}}
  .fs-copy{height:214px}
}
@media (prefers-reduced-motion:reduce){.fs-marq,.fs-card header i{animation:none}}
`;

export function SectionStyles() {
  return <style>{css}</style>;
}

// ── Manifesto ────────────────────────────────────────────────────────────────
const SAY: [string, boolean][] = [
  ['Bye Bye Admin is the AI automation partner for UK haulage operators.', false],
  ['We set it up, we run it, we manage it,', true],
  ['while your team gets on with running the fleet.', false],
];

export function Manifesto() {
  const ref = useRef<HTMLParagraphElement>(null);
  useFrameWhileVisible(ref, (rect, vh) => {
    const el = ref.current!;
    const p = clamp01((vh * 0.88 - rect.top) / (vh * 0.5 + rect.height * 0.6));
    const words = el.children;
    for (let i = 0; i < words.length; i++) {
      (words[i] as HTMLElement).style.opacity = String(0.14 + 0.86 * clamp01(p * (words.length + 4) - i));
    }
  });
  return (
    <section className="fs-man" data-section="manifesto">
      <div className="fs-wrap">
        <div className="fs-tag"><i />What we are</div>
        <p className="say" ref={ref}>
          {SAY.flatMap(([text, hot], s) =>
            text.split(' ').map((w, i) => (
              <span key={`${s}-${i}`} className={hot ? 'hot' : undefined}>{w} </span>
            )),
          )}
        </p>
        <div className="fs-stats">
          <div><b>1</b><em>industry</em><span>Haulage only. Not a generalist platform retrofitted to transport.</span></div>
          <div><b>3–100</b><em>vehicles</em><span>Built for UK operators without an IT department or an enterprise budget.</span></div>
          <div><b>70</b><em>vehicle live test</em><span>Proven on a working Kent operation first. Real jobs, real routes, real pressure.</span></div>
        </div>
      </div>
    </section>
  );
}

// ── Agent deck ───────────────────────────────────────────────────────────────
type Row = [string, string, ('ok' | 'warn')?];
type Agent = {
  pip: string;
  name: string;
  title: [string, string];
  body: string;
  stat: [string, string];
  from?: string;
  quote?: string;
  rows: Row[];
  foot: string;
};

const AGENTS: Agent[] = [
  {
    pip: 'Orders', name: 'Order Entry', title: ['Every inbound order', 'handled in under 3 seconds.'],
    body: 'It reads emails, WhatsApp messages and customer portals, and turns them into jobs. Vague requests, misspelled names, "same as last week": it figures it out.',
    stat: ['47', 'Orders processed today'],
    from: 'mark@johnson-logistics.co.uk · 09:42',
    quote: '"hi can you do Dave\'s usual for tomorrow please? 12 pallets mixed ambient, deliver to Tesco DC Thurrock"',
    rows: [['Customer', 'Johnson Logistics'], ['Collection', "Dave's, Unit 4, Thurrock"], ['Goods', '12 × Mixed Ambient Pallets'], ['Date', 'Tomorrow · 08:00'], ['Rate', '£245.00']],
    foot: 'Order #JL-4821 confirmed · parsed in 2.8s',
  },
  {
    pip: 'PODs', name: 'POD Matching', title: ['Every delivery note', 'matched before you blink.'],
    body: 'Incoming PODs are cross-referenced against open jobs in real time. Digital, photographed or barely legible: matched. Discrepancies flagged. Zero manual checking.',
    stat: ['100%', 'Match accuracy'],
    from: 'Incoming POD · photographed 14:33',
    rows: [['Job', '#4821 = #4821', 'ok'], ['Customer', 'Tesco DC = Tesco DC', 'ok'], ['Pallets', '12 = 12', 'ok'], ['Signed', '14:32 · ETA 14:00', 'ok'], ['Driver', 'M. Hughes', 'ok']],
    foot: '99.8% match · filed to TMS · invoice triggered',
  },
  {
    pip: 'Compliance', name: 'Compliance', title: ['Tachograph chaos turned', 'into clean records.'],
    body: 'Driver hours, rest periods, O-licence deadlines: all monitored. Issues flagged before they become fines. Audit-ready reports generated automatically.',
    stat: ['Zero', 'Violations this quarter'],
    from: 'Daily hours · WTD limit 10h',
    quote: 'S. Patel approaching 10h limit. Rest break required by 16:45. Dispatcher notified.',
    rows: [['M. Hughes', '8h 20m · compliant', 'ok'], ['S. Patel', '9h 05m · review', 'warn'], ['D. Williams', '6h 45m · compliant', 'ok']],
    foot: 'Flagged before the limit, not after',
  },
  {
    pip: 'Invoicing', name: 'Invoicing', title: ['Invoice out the moment', "the job's done."],
    body: 'No end-of-week batch. No chasing the right rate. It applies your agreed price and sends the invoice automatically, with the POD attached.',
    stat: ['£12,450', 'Invoiced today'],
    from: "Today's invoices · auto-generated",
    rows: [['#4818 Tesco DC Thurrock', '£380.00'], ['#4819 Johnson Logistics', '£245.00'], ['#4820 Asda Lutterworth', '£520.00'], ['#4821 Lidl DC Avonmouth', '£310.00'], ['#4822 Morrisons Bridgwater', '£418.00']],
    foot: 'Raised and sent the same second',
  },
  {
    pip: 'Routes', name: 'Route Planning', title: ['Every run optimised', 'before the driver leaves.'],
    body: 'Live traffic, delivery windows, driver hours, vehicle capacity: all factored in. Manifest sent to the driver. No more planning runs by hand.',
    stat: ['23', 'Routes planned today'],
    from: 'dispatch@haulco.co.uk · 07:18',
    quote: '"Can you plan tomorrow\'s runs? 8 drops, Thurrock to Bristol corridor, mixed loads"',
    rows: [['01 Tesco DC Swindon', '07:45 · 8 plt'], ['02 Asda Avonmouth', '09:10 · 6 plt'], ['03 Lidl Bristol East', '10:35 · 12 plt'], ['04 Co-op Chippenham', '12:20 · 4 plt']],
    foot: '14% distance saved · 9h 20m driver hours',
  },
  {
    pip: 'Comms', name: 'Customer Comms', title: ['Every customer query', 'answered in under 4 seconds.'],
    body: 'Status updates, ETA queries, booking confirmations: handled instantly from live tracking data. Only escalated when a human decision is needed.',
    stat: ['3.2s', 'Average response time'],
    from: 'sarah@megaloads.co.uk · 09:41:18',
    quote: "What's the ETA on our delivery to Lutterworth? Driver hasn't checked in.",
    rows: [['Job', '#4820'], ['Position', '14 miles from Lutterworth'], ['ETA', '11:05', 'ok'], ['Reply sent', '09:41:21', 'ok']],
    foot: '94% handled autonomously · 0 missed',
  },
];

export function AgentDeck() {
  const wrap = useRef<HTMLElement>(null);
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  const copy = useRef<(HTMLDivElement | null)[]>([]);
  const pips = useRef<(HTMLSpanElement | null)[]>([]);
  const n = AGENTS.length;

  useFrameWhileVisible(wrap, (rect, vh) => {
    const small = window.innerWidth <= 860;
    const prog = clamp01(-rect.top / Math.max(1, rect.height - vh));
    // hold each card for a beat, then move on
    const raw = prog * (n - 1);
    const base = Math.floor(raw);
    const f = raw - base;
    const eased = base + clamp01((f - 0.25) / 0.5) ** 2 * (3 - 2 * clamp01((f - 0.25) / 0.5));
    const k = small ? 0.55 : 1;
    for (let i = 0; i < n; i++) {
      const d = eased - i;
      const card = cards.current[i];
      if (card) {
        let t: string;
        let o: number;
        if (d <= 0) {
          const a = -d;
          t = `translate3d(${a * 14 * k}px,${-a * 44 * k}px,${-a * 170 * k}px)`;
          o = clamp01(1 - a * 0.3);
        } else {
          t = `translate3d(${-d * 60 * k}px,${d * 62}vh,${d * 320 * k}px) rotateX(${-d * 42}deg)`;
          o = clamp01(1 - d * 1.5);
        }
        card.style.transform = `translateY(var(--cy, -50%)) ${t}`;
        card.style.opacity = String(o);
        card.style.visibility = o < 0.01 ? 'hidden' : 'visible';
        card.style.zIndex = String(n - i);
      }
      const c = copy.current[i];
      if (c) {
        const o = clamp01(1 - Math.abs(d) * 2.4);
        c.style.opacity = String(o);
        c.style.visibility = o < 0.01 ? 'hidden' : 'visible';
        c.style.transform = `translate3d(0,${(-d * 46).toFixed(1)}px,0)`;
      }
      pips.current[i]?.classList.toggle('on', Math.round(eased) === i);
    }
  });

  return (
    <>
    <section className="fs-intro" data-section="agents-intro">
      <div className="fs-wrap">
        <div className="fs-tag"><i />What it actually does</div>
        <h2 className="fs-h">Six admin jobs your office does by hand. <em>Each one now has an AI agent doing it.</em></h2>
        <p>An agent is software that does one job from start to finish, the way a member of your team would. Here are the six we set up, with a real example of each. Keep scrolling.</p>
      </div>
    </section>
    <section ref={wrap} className="fs-deck" style={{ height: `${n * 85 + 100}vh` }} data-section="agents">
      <div className="fs-deck-sticky">
        <div className="fs-deck-head fs-tag"><i />The six admin jobs we automate</div>
        <div className="fs-copy">
          {AGENTS.map((a, i) => (
            <div key={a.name} ref={(el) => { copy.current[i] = el; }} style={{ opacity: i ? 0 : 1 }}>
              <span className="fs-num">0{i + 1} / {a.name}</span>
              <h3>{a.title[0]} <em>{a.title[1]}</em></h3>
              <p>{a.body}</p>
              <div className="fs-stat"><b>{a.stat[0]}</b><span>{a.stat[1]}</span></div>
            </div>
          ))}
        </div>
        <div className="fs-stage" aria-hidden>
          <div className="fs-stage-in">
            {AGENTS.map((a, i) => (
              <div key={a.name} className="fs-card" ref={(el) => { cards.current[i] = el; }}>
                <header><i />{a.name} agent · live</header>
                {(a.from || a.quote) && (
                  <div className="fs-msg">
                    {a.from && <small>{a.from}</small>}
                    {a.quote}
                  </div>
                )}
                <div className="fs-rows">
                  {a.rows.map(([l, v, tone]) => (
                    <div key={l}><span>{l}</span><span className={tone}>{v}</span></div>
                  ))}
                </div>
                <div className="fs-foot">✓ {a.foot}</div>
              </div>
            ))}
          </div>
        </div>
        <div className="fs-pips" aria-hidden>
          {AGENTS.map((a, i) => (
            <span key={a.pip} ref={(el) => { pips.current[i] = el; }}>{a.pip}</span>
          ))}
        </div>
      </div>
    </section>
    </>
  );
}

// ── Process ──────────────────────────────────────────────────────────────────
const STEPS = [
  ['Weeks 1–4', 'Learning mode', 'It watches your operation. Reads the emails, learns your customers, understands your formats. Touches nothing.'],
  ['Weeks 5–8', 'Review mode', 'It starts processing. Your team reviews every output before anything goes live. You see it working on your real jobs.'],
  ['Week 9+', 'Running on its own', 'It handles the jobs it is confident on and flags anything uncertain for human sign-off. You stay in control.'],
];

export function Process() {
  const ref = useRef<HTMLDivElement>(null);
  const line = useRef<HTMLElement>(null);
  useFrameWhileVisible(ref, (rect, vh) => {
    if (line.current) line.current.style.transform = `scaleX(${clamp01((vh * 0.85 - rect.top) / (vh * 0.55)).toFixed(3)})`;
  });
  return (
    <section className="fs-proc" data-section="process">
      <div className="fs-wrap">
        <div className="fs-tag"><i />How it goes live</div>
        <h2 className="fs-h">Nothing goes live until <em>you&rsquo;ve watched it work.</em></h2>
        <div className="fs-steps" ref={ref}>
          <div className="fs-line"><i ref={line} /></div>
          {STEPS.map(([when, name, body]) => (
            <article key={name}>
              <small>{when}</small>
              <h3>{name}</h3>
              <p>{body}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}

// ── Final CTA ────────────────────────────────────────────────────────────────
const WORDS_A = ['PODs', 'CMR', 'Manifest', 'Invoices', 'Driver logs', 'DVSA', 'Consignment notes', 'Tachograph'];
const WORDS_B = ['VAT return', 'Delivery notes', 'Job sheets', 'Rate cards', 'Portals', 'Aged debt', 'Order entry', 'Remittance'];

export function FinalCTA() {
  const { openCalendly } = useCalendly();
  const row = (words: string[], cls: string) => (
    <div className={`fs-marq ${cls}`} aria-hidden>
      {[...words, ...words].map((w, i) => <span key={i}>{w}</span>)}
    </div>
  );
  return (
    <section className="fs-cta" data-section="cta">
      {row(WORDS_A, 'a')}
      {row(WORDS_B, 'b')}
      <div className="fs-wrap">
        <h2 className="fs-h">Find out how much this could save your fleet. <em>Five minutes. Free.</em></h2>
        <p>Get your numbers first. Decide after.</p>
        <div className="fs-btns">
          <Link href="/assessment" className="fs-btn">Take the free assessment →</Link>
          <button type="button" className="fs-btn ghost" onClick={openCalendly}>Book a 15-minute call</button>
        </div>
      </div>
    </section>
  );
}
