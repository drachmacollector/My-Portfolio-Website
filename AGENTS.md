# AGENTS.md

Personal portfolio for Nakul Bhadade: a single-page, chaptered, dark site built with **React 18 + TypeScript + Vite**, deployed on Netlify.

- Live: https://nakul-web.netlify.app
- Repo: https://github.com/drachmacollector/My-Portfolio-Website
- Design system: [DESIGN.md](DESIGN.md) (colors, type, components). Project overview and notes: [README.md](README.md). Read both before changing anything visual or any copy.

> This is **Vite**, not Next.js. Never add `"use client"`.

## Commands

```bash
npm install
npm run dev       # dev server on port 8080
npm run build     # production build -> dist/
npm run lint      # ESLint
npm run preview
```

Run `npm run build` and `npm run lint` before committing.

## Stack

React 18, TypeScript 5, Vite 5 (SWC), Tailwind 3 (+ tailwindcss-animate), GSAP 3 + ScrollTrigger + `@gsap/react`, Lenis, Radix (Dialog, Tooltip), lucide-react. Netlify Functions for Spotify (playlist pick) and Duolingo. (`framer-motion` is still in `package.json` but unused in `src/`.)

## Layout

```
src/
├── main.tsx, App.tsx          # App renders <Index /> only (no router)
├── pages/Index.tsx            # Composes Preloader, Chrome, sections, TargetCursor; inits Lenis
├── sections/                  # One file per chapter, in page order:
│   Hero, About, Experience, Work, Mun, Renders, Contact
├── components/                # Shared pieces: Chrome (nav/rail), Preloader, TargetCursor,
│                              # Tape, De (German text + gloss), NowPlaying, Duolingo, Monkeytype, Icons
├── constants/content.ts       # ALL copy and data (SECTIONS, ABOUT, KPMG, PROJECTS, EXPERIENCE, MUN, RENDERS, CONTACT, DE/GLOSS, tapes)
├── lib/gsap.ts                # Registers plugins; exports gsap, ScrollTrigger, useGSAP, media queries, hushRail()
├── lib/utils.ts               # cn() = clsx + tailwind-merge
├── animations/smooth-scroll.ts# Lenis init, bridged to the GSAP ticker; skipped on touch devices
└── styles/index.css           # All CSS (Tailwind layers + named classes)
netlify/functions/             # spotify.ts, duolingo.ts
public/
├── fonts/                     # Aostala (display), General (body), Grenze Gotisch (German blackletter)
├── img/                       # .webp images, each with a .webp.json provenance sidecar
├── projects/, tech/, flags/, blender/
└── Nakul_Resume.pdf
```

## Conventions

- **Content lives in `src/constants/content.ts`.** Don't hardcode copy or data in components.
- **Styling:** Tailwind with tokens from `tailwind.config.ts` (`ink`, `bone`, `blood`, `paper`, ... and fonts `display`/`body`). No inline brand hex values, no `<style>` tags in components; named classes go in `src/styles/index.css`.
- **German accent language:** German (blackletter) is the site's second script. Wrap it with the `De` component / `lang="de"` and add its English to `GLOSS` so the cursor tooltip can show it.
- **Motion:** use GSAP through `@/lib/gsap` (don't re-register plugins). Pinned or scrubbed sequences only run under `DESKTOP_MOTION`; always respect `prefers-reduced-motion`. CSS for ambient loops. Call `ScrollTrigger.refresh()` after layout-changing loads.
- **Modals:** pause Lenis while a dialog is open and resume it on close.
- **Cursor:** `TargetCursor` locks onto `button`, `summary`, `a.rounded-full`, and `[lang="de"][data-cursor-label]` below the hero. New interactive elements should match one of these.
- **Images:** add new raster images as `.webp` in `public/img/` with a `.webp.json` sidecar recording their origin. Use URL-safe lowercase-hyphenated filenames, descriptive `alt`, and `loading="lazy"` below the fold.
- **SEO:** semantic tags, one `h1`, no skipped heading levels. Keep the JSON-LD in `index.html` in sync with roles and links.

## Confidentiality

KPMG work is presented as a case study only. Never add client data, internal screenshots or confidential details.

## Netlify

- `netlify.toml`: build `npm run build`, publish `dist`, functions in `netlify/functions`, dev port 8080.
- `spotify.ts` needs no env vars (public playlist embed + oEmbed). Playlist id and rotation interval are constants at its top.

## Don't commit

`dist/`, `node_modules/`, lockfiles other than `package-lock.json`, or secrets/`.env`.
