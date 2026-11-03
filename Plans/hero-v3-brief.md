# Hero v3 Brief: "Show the admin, not just the lorry"

**Status:** Draft for George's sign-off · **Branch:** `staging` · **Date:** 2026-11-03

## Why we're rebuilding

From the review of the live hero (desktop 1440×900 + mobile 390×844 captures):

- The camera spends ~70% of the scroll too close to the model: cab roof, grey panels, a dark blur of trailer side. The lorry only reads clearly in the final act.
- The visuals never illustrate the copy. The words say "admin", the screen shows a road.
- 6 acts, ~260 words, 500vh of scroll. Each act says its point twice (headline, then a paragraph restating it).
- Three overlays (cream wash, edge vignette, heavy fog) wash out the scene.
- 13.2MB model behind a full-page loader. Mobile nav disappears during the hero.

## The idea

The lorry stays as the anchor, but **the paperwork is the hero**. Orders, PODs, invoices and portal logins are visible as floating document cards. The scroll acts out the before → after:

1. **Pile-up.** Cards swarm around the lorry, stacking, jittering, overdue stamps. Chaos.
2. **The sort.** An orange agent node switches on and pulls the cards into one clean stream. Each card flips to a teal "done" state and files away.
3. **Clear road.** Cards are gone, the lorry drives on, camera pulls back to reveal an open route. CTA.

The animation makes the argument. The text just labels it.

## Story and copy (3 acts, max ~25 words each)

No em dashes. Orange = `highlight` span, as today.

| Act | Scroll | Headline | Highlight | Support line |
|---|---|---|---|---|
| 1 · Problem | 0–33% | Your office runs on manual admin. | It's costing you 60 hours a month. | Orders retyped from emails. PODs chased. Portals checked every hour. All by hand. |
| 2 · Solution | 33–66% | We build AI that does that admin for you. | Automatically, every day. | It reads the order emails, matches the PODs, checks the portals and raises the invoices. Your team just checks it. |
| 3 · Outcome | 66–100% | Those 60 hours come back. | You say bye-bye admin. | Invoices out the same day. Nothing missed. We set it up and run it alongside you until it's proven. |

Copy rule (George, 2026-11-03): each act must state its role in plain words. Problem names the pain and its cost, Solution says what we build and what it does, Outcome says what you get. The 60 hours is the through-line: lost in act 1, returned in act 3.

Act 3 keeps both CTAs: **Find Out What's Possible →** (`/assessment`) and **Book a Straight Conversation** (Calendly).

Cut from v2: "hardest-working part of your fleet", "Software was supposed to handle this", the Mark/Dave line. These can move to sections further down the page if George wants them.

## Camera: three shots, film-style

Hard rule: **the lorry is never wider than 60% of the frame**, and the left ~40% (desktop) stays clean for text.

| Shot | Scroll | Framing | Movement |
|---|---|---|---|
| A · Establishing | 0–33% | 3/4 front, lorry right-of-centre at ~40% frame width, cards orbiting | Slow push-in, small (no closer than full lorry in frame) |
| B · Tracking | 33–66% | Side-on, slightly elevated, agent node visible above/ahead of cab | Camera tracks alongside as lorry moves; cards stream past camera into node |
| C · Reveal | 66–100% | Rises to top-down (the one good shot from v2), route curving ahead | Pull-up and back, lorry small on open road |

Intro (on load): settle into Shot A over ~1.2s. No snap, no fly-through.

## Document cards

- **Five types:** Order email, POD, Invoice, Portal login, Spreadsheet row. Each is a simple flat card: icon, title, two lines of fake data, status chip.
- **Rendering:** Three.js planes with `CanvasTexture`, drawn once per type and reused across instances. ~20–24 cards on desktop, ~12 on mobile.
- **States:**
  - **Chaos** (act 1): random orbit, slight wobble, some cards with a red "OVERDUE" or "MISSING POD" chip.
  - **Captured** (act 2): eased onto a spline into the agent node, chip flips to teal "DONE", card shrinks and fades.
  - **Gone** (act 3).
- **Agent node:** reuse the existing `buildAIHub` glow concept. Orange core, soft bloom only on this object.
- **Palette:** cards in warm white (`#FFFFFF` on `#F5F2EF` scene), dark text `#1F2937`, orange `#E8612D` for problems, teal `#2D8B8B` for done.

## Scene and look

- **Keep:** the lorry model, the road/route system, the route minimap (smaller), the progress bar (3 stops, readable labels).
- **Lighting:** brighter, cleaner, soft shadow under the lorry. Light fog only at the horizon.
- **Overlays:** one subtle left-side gradient for text legibility. Drop the edge vignette and the heavy fog.
- **Scroll length:** 300vh desktop, 280vh mobile (down from 500/550).
- **Scroll hint:** visible (dark text at ~60% opacity), fades after first scroll.

## Performance targets

| Target | Now | Goal |
|---|---|---|
| Lorry model | 13.2MB | ≤ 2MB (meshopt/Draco + WebP textures via `gltf-transform`) |
| First headline visible | after model load | immediately (SSR text + static poster image of Shot A) |
| Full-page loading screen | blocks page | removed; replaced by **three scroll-synced posters** (one per shot, crossfaded by scroll) so the lorry is on screen from first paint at any scroll position. 3D crossfades in over the poster at the matching camera state; model fetch starts via `<link rel="preload">` |
| Frame rate | n/a | 60fps on M1 desktop, ≥ 30fps mid-range Android; DPR capped at 1.5 |
| Reduced motion | not handled | `prefers-reduced-motion` → poster + 3 acts stacked, no scroll-jacking |

## Mobile

- Text top ~45% of screen, scene below. Nav stays visible throughout.
- Simpler camera path (no side-on tracking shot). Fewer cards, no bloom.
- Text never shown mid-fade: each act holds fully opaque for at least 60% of its range.

## Build plan

Built on `staging`. Fable orchestrates, Opus subagents build. Old `ThreeHero`/`HeroScroll` stay in the repo until v3 is approved, so rollback is a one-line import change.

| Phase | Work | Output |
|---|---|---|
| 0 · Prep | Compress `lorry.glb`; self-host fonts via `next/font/local` (fixes the Google Fonts build flake); render Shot A poster | Assets ≤ 2MB, stable builds |
| 1 · Scene + camera | New `HeroV3Scene.tsx`: lorry, road, lighting, 3-shot camera timeline, grey placeholder cards | Shots A/B/C framed correctly |
| 2 · Card system | Card textures, chaos → captured → gone states, agent node | The story plays on scroll |
| 3 · Copy + overlays + mobile | New `HeroV3.tsx` text layer, progress bar, mobile path, reduced motion | Full hero |
| 4 · QA | Scripted screenshots at 10 scroll points × desktop/mobile, Lighthouse, console errors, `tsc` | Evidence pack, then push to `staging` |

## Done means

- [ ] Every one of the 10 desktop and 10 mobile captures shows the lorry fully or clearly framed (no frame dominated by a close-up surface or blur)
- [ ] The three story beats are readable from the visuals alone with text hidden
- [ ] ≤ 80 words of hero copy in total
- [ ] Model ≤ 2MB; headline visible before 3D loads
- [ ] No console errors; `tsc --noEmit` passes; staging build green
- [ ] Mobile nav visible throughout; no text caught mid-fade in captures
- [ ] George approves on byebyeadmin-staging.vercel.app before anything merges to `main`

## Decisions (George, 2026-11-03)

1. Copy above approved as the starting draft.
2. Cards use realistic-looking fake data: invented customer names and job numbers, never real clients.
3. Loading screen can go, **on condition the lorry is visible immediately**, including for people who scroll before 3D loads. Solved by scroll-synced posters (see Performance targets).
