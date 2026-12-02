<div align="center">

<img src="public/favicon.svg" alt="Nakul Bhadade logo" width="96" height="96" />

# Nakul Bhadade

**AI consulting, applied ML, and things that actually ship.**

B.Tech CSE (AI & ML) at IIIT Nagpur. This is the source for my portfolio.

[**Visit the live site →**](https://nakul-web.netlify.app)

</div>

---

## What's on the site

A single scrolling page, told in chapters:

| | |
| --- | --- |
| **Hero** | Who I am, in one screen |
| **About** | The short version, plus the Spotify-style personal bits |
| **Experience** | KPMG (AI consulting for a state government), The Consistent Academy and more |
| **Work** | Projects I've built, with code and downloads |
| **Model UN** | Debate and diplomacy, kept compact |
| **Renders** | Blender 3D art and animation |
| **Contact** | The easiest way to reach me |

Little personal touches live around the edges: a Spotify "on repeat" widget (a song from my playlist, reshuffled every ~4.5 hours), a Duolingo streak, Monkeytype stats and a Blender gallery. The look is dark and cinematic, with blackletter German as an accent and a single splash of red.

## Run it yourself

```bash
npm install
npm run dev
```

That starts the site at `http://localhost:8080`. A few other commands:

```bash
npm run build     # production build into dist/
npm run preview   # preview that build locally
npm run lint      # check the code
```

To try the Netlify functions locally, use `netlify dev` instead.

The Spotify widget needs no API key: it reads my public playlist and Spotify's keyless oEmbed. To change the playlist, edit `PLAYLIST_ID` in `netlify/functions/spotify.ts`.

## Built with

React · TypeScript · Vite · Tailwind CSS · shadcn-ui · GSAP · Lenis · Netlify (hosting, forms, functions)

## Finding your way around

```
src/sections/          one file per chapter, in page order
src/components/        shared pieces (nav, cursor, widgets)
src/constants/content.ts   every word of copy and all the data
public/                fonts, images, project screens, renders, resume
netlify/functions/     Spotify playlist and Duolingo endpoints
```

Want to change some text? It's all in [`content.ts`](src/constants/content.ts). The visual rules (colours, type, components) are in [DESIGN.md](DESIGN.md), and contributor conventions are in [AGENTS.md](AGENTS.md).

## Good to know

- **The contact form** runs on Netlify Forms. Keep the hidden `contact` form in `index.html` in step with the React one.
- **KPMG work is a case study only.** No client data, internal screenshots or confidential documents in this repo, ever.
- **Brand logos are the real ones.** KPMG, Spotify, Monkeytype and friends use their official marks, never lookalikes.
- **Nothing is made up.** No invented testimonials, quotes or metrics.

---

<div align="center">

Made by Nakul. Say hi on the [site](https://nakul-web.netlify.app).

</div>
