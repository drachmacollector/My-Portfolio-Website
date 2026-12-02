import { useCallback, useEffect, useRef, useState } from "react";
import * as Dialog from "@radix-ui/react-dialog";
import { RENDERS, RENDERS_COPY, DE, pad2 } from "@/constants/content";
import { gsap, useGSAP, DESKTOP_MOTION, ANY_MOTION, hushRail, prefersReducedMotion } from "@/lib/gsap";
import { getLenis } from "@/animations/smooth-scroll";
import { Spiral } from "@/lib/spiral";
import { ArrowLeft, ArrowRight, Close, Play } from "@/components/Icons";
import NowPlaying from "@/components/NowPlaying";
import Monkeytype from "@/components/Monkeytype";
import Duolingo from "@/components/Duolingo";
import De from "@/components/De";

const src = (file: string) => `/blender/${encodeURIComponent(file)}`;
const isVideo = (file: string) => file.endsWith(".mp4");

/** How many renders the page stays pinned for before it lets go. */
const PINNED_CARDS = 3;
/** Scroll distance per pinned card, as a fraction of the viewport height. */
const PIN_PER_CARD = 0.5;
/** Spiral units per wheel pixel when scrolling on the spiral itself. */
const WHEEL_SPEED = 0.0065;
/** How far the spiral is "behind" before the section reaches the top, so it is already moving on entry. */
const PRE_ROLL = 2.5;

/** "ANIMATION" running past, each word paired with the Blender mark at cap height. */
const MarqueeRow = ({ dir }: { dir: 1 | -1 }) => (
  <div className="overflow-hidden">
    <div className="rn-row marquee-track" data-dir={dir}>
      {[0, 1, 2, 3].map((k) => (
        <span
          key={k}
          className="display flex shrink-0 items-center gap-[0.28em] whitespace-nowrap pr-[0.5em] text-[clamp(4rem,11vw,10rem)] leading-[0.95]"
          aria-hidden={k > 0}
        >
          Animation
          <img
            src="/img/logo-blender.svg"
            alt={k === 0 ? "Blender" : ""}
            className="h-[0.8em] w-auto"
            width={181}
            height={148}
          />
        </span>
      ))}
    </div>
  </div>
);

/** Static tile, used when motion is reduced or WebGL is unavailable. */
const Tile = ({ i, onOpen }: { i: number; onOpen: (i: number) => void }) => {
  const r = RENDERS[i];
  const vid = useRef<HTMLVideoElement>(null);
  const [armed, setArmed] = useState(false);
  const start = () => {
    if (!isVideo(r.file)) return;
    setArmed(true);
    requestAnimationFrame(() => vid.current?.play().catch(() => {}));
  };
  const stop = () => vid.current?.pause();
  return (
    <button
      onClick={() => onOpen(i)}
      onPointerEnter={start}
      onPointerLeave={stop}
      onFocus={start}
      onBlur={stop}
      className="group relative aspect-[16/10] w-full overflow-hidden rounded-2xl bg-ink-3 text-left"
      aria-label={`Open ${r.title}`}
    >
      <img src={r.still} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />
      {armed && isVideo(r.file) && (
        <video
          ref={vid}
          src={src(r.file)}
          muted
          loop
          playsInline
          preload="none"
          className="absolute inset-0 h-full w-full object-cover"
        />
      )}
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-between bg-[linear-gradient(to_top,rgba(11,11,12,0.85),transparent)] p-5 pt-16">
        <span>
          <span className="fraktur block text-[1.1rem] text-blood-hi">{pad2(i + 1)}</span>
          <span className="display text-[1.5rem]">{r.title}</span>
        </span>
        {isVideo(r.file) && (
          <span className="grid h-10 w-10 place-items-center rounded-full bg-bone/10 backdrop-blur-sm transition-colors duration-300 group-hover:bg-blood">
            <Play className="h-3.5 w-3.5" />
          </span>
        )}
      </span>
    </button>
  );
};

const Renders = () => {
  const root = useRef<HTMLElement>(null);
  const stage = useRef<HTMLDivElement>(null);
  const spiral = useRef<Spiral | null>(null);
  const scroll = useRef({ pre: 0, pin: 0 }); // 0..1 each, written by ScrollTrigger
  const [open, setOpen] = useState<number | null>(null);
  const [fallback, setFallback] = useState(() => prefersReducedMotion());
  const [center, setCenter] = useState(0);
  const [hovered, setHovered] = useState<number | null>(null);
  const [engaged, setEngaged] = useState(false);
  const [touch] = useState(() => typeof window !== "undefined" && window.matchMedia("(hover: none)").matches);

  // --- WebGL spiral ---------------------------------------------------------
  useEffect(() => {
    const host = stage.current;
    if (fallback || !host) return;

    let s: Spiral;
    try {
      s = new Spiral(
        host,
        RENDERS.map((r) => ({ title: r.title, still: r.still, video: isVideo(r.file) ? src(r.file) : undefined })),
      );
    } catch {
      setFallback(true);
      return;
    }
    spiral.current = s;
    s.onCenter = setCenter;
    s.onHover = setHovered;

    const toBase = () => {
      const { pre, pin } = scroll.current;
      return -(1 - pre) * PRE_ROLL + pin * s.offsetOf(PINNED_CARDS);
    };
    const tick = (_t: number, dt: number) => {
      s.setBase(toBase());
      s.tick(dt / 1000);
    };
    gsap.ticker.add(tick);

    const io = new IntersectionObserver(([e]) => s.setVisible(e.isIntersecting), { rootMargin: "10% 0px" });
    io.observe(host);
    const ro = new ResizeObserver(() => s.resize());
    ro.observe(host);

    // Scrolling *on* the spiral browses it instead of the page. It only engages after a
    // real pointer movement over it (not when the page scrolls the spiral under a resting
    // cursor), and lets go after one full lap so it can never trap the page.
    let isEngaged = false;
    let lap = 0;
    const engage = (on: boolean) => {
      if (on === isEngaged) return;
      isEngaged = on;
      lap = 0;
      setEngaged(on);
    };
    const onWheel = (e: WheelEvent) => {
      const k = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      const horizontal = Math.abs(e.deltaX) > Math.abs(e.deltaY);
      if (!horizontal && (!isEngaged || lap > s.total)) return;
      const d = (horizontal ? e.deltaX : e.deltaY) * k * WHEEL_SPEED;
      e.preventDefault();
      e.stopPropagation(); // keep Lenis (listening on window) out of it
      s.nudge(d);
      lap += Math.abs(d);
    };

    // Drag / swipe sideways to browse; a press without a drag opens the card.
    let down: { x: number; y: number; id: number; moved: boolean } | null = null;
    const onDown = (e: PointerEvent) => {
      if (e.button !== 0) return;
      down = { x: e.clientX, y: e.clientY, id: e.pointerId, moved: false };
    };
    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") {
        if (e.movementX || e.movementY) engage(true);
        s.setPointer(e.clientX, e.clientY);
      }
      if (!down || down.id !== e.pointerId) return;
      const dx = e.clientX - down.x;
      if (!down.moved && Math.hypot(dx, e.clientY - down.y) > 6) {
        down.moved = true;
        host.setPointerCapture(e.pointerId);
      }
      if (down.moved) {
        s.nudge(-dx * s.unitsPerPx);
        down.x = e.clientX;
        down.y = e.clientY;
      }
    };
    const onUp = (e: PointerEvent) => {
      if (!down || down.id !== e.pointerId) return;
      if (!down.moved) {
        const i = s.pick(e.clientX, e.clientY);
        if (i !== null) setOpen(i);
      }
      if (host.hasPointerCapture(e.pointerId)) host.releasePointerCapture(e.pointerId);
      down = null;
    };
    const onCancel = () => (down = null);
    const onLeave = (e: PointerEvent) => {
      if (e.pointerType !== "mouse") return;
      engage(false);
      s.clearPointer();
    };

    host.addEventListener("wheel", onWheel, { passive: false });
    host.addEventListener("pointerdown", onDown);
    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerup", onUp);
    host.addEventListener("pointercancel", onCancel);
    host.addEventListener("pointerleave", onLeave);

    return () => {
      gsap.ticker.remove(tick);
      io.disconnect();
      ro.disconnect();
      host.removeEventListener("wheel", onWheel);
      host.removeEventListener("pointerdown", onDown);
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerup", onUp);
      host.removeEventListener("pointercancel", onCancel);
      host.removeEventListener("pointerleave", onLeave);
      s.dispose();
      spiral.current = null;
    };
  }, [fallback]);

  // --- Scroll choreography ---------------------------------------------------
  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add(ANY_MOTION, () => {
        gsap.utils.toArray<HTMLElement>(".rn-row").forEach((row) => {
          const dir = Number(row.dataset.dir);
          gsap.fromTo(
            row,
            { xPercent: dir > 0 ? -25 : 0 },
            {
              xPercent: dir > 0 ? 0 : -25,
              ease: "none",
              scrollTrigger: { trigger: row, start: "top bottom", end: "bottom top", scrub: true },
            },
          );
        });
      });
      if (fallback) return () => mm.revert();

      // Desktop: hold the page for the first few renders, then let it carry on.
      mm.add(DESKTOP_MOTION, () => {
        gsap.timeline({
          scrollTrigger: {
            trigger: ".rn-pin",
            start: "top bottom",
            end: "top top",
            onUpdate: (st) => (scroll.current.pre = st.progress),
          },
        });
        gsap.timeline({
          scrollTrigger: {
            trigger: ".rn-pin",
            start: "top top",
            end: () => `+=${window.innerHeight * PIN_PER_CARD * PINNED_CARDS}`,
            pin: true,
            invalidateOnRefresh: true,
            onUpdate: (st) => (scroll.current.pin = st.progress),
            onToggle: (st) => hushRail("renders", st.isActive),
          },
        });
        return () => hushRail("renders", false);
      });

      // Smaller screens: no pin, the spiral simply turns as the section passes.
      mm.add("(max-width: 1023px) and (prefers-reduced-motion: no-preference)", () => {
        gsap.timeline({
          scrollTrigger: {
            trigger: ".rn-pin",
            start: "top bottom",
            end: "bottom top",
            onUpdate: (st) => {
              scroll.current.pre = Math.min(1, st.progress * 2);
              scroll.current.pin = Math.max(0, st.progress * 2 - 1);
            },
          },
        });
      });
      return () => mm.revert();
    },
    { scope: root, dependencies: [fallback], revertOnUpdate: true },
  );

  useEffect(() => {
    const lenis = getLenis();
    if (open !== null) lenis?.stop();
    else lenis?.start();
    spiral.current?.setPaused(open !== null);
  }, [open]);

  const step = useCallback(
    (d: number) => setOpen((o) => (o === null ? o : (o + d + RENDERS.length) % RENDERS.length)),
    [],
  );

  useEffect(() => {
    if (open === null) return;
    // Capture phase, so a focused video can't swallow the keys for seeking.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault();
      e.stopPropagation();
      step(e.key === "ArrowRight" ? 1 : -1);
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, step]);

  const current = open !== null ? RENDERS[open] : null;
  const shown = hovered ?? center;

  return (
    <section id="renders" ref={root} className="relative overflow-hidden bg-ink pt-[clamp(76px,11vh,130px)]" aria-label="3D work">
      <div className="text-bone">
        <MarqueeRow dir={1} />
      </div>

      <div className="rn-pin relative flex flex-col justify-center py-12 lg:h-[100svh] lg:py-10">
        <div className="shell flex flex-wrap items-end justify-between gap-6">
          <p className="max-w-[46ch] text-[1.02rem] leading-relaxed text-bone/75">{RENDERS_COPY.intro}</p>
          <p className="label flex items-baseline gap-2 text-bone/50">
            <span className="fraktur text-[1.3rem] text-blood">{RENDERS.length}</span> pieces ·
            <De className="text-[1.3rem] text-blood">{DE.renders}</De>
          </p>
        </div>

        {fallback ? (
          <div className="shell mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {RENDERS.map((_, i) => (
              <Tile key={i} i={i} onOpen={setOpen} />
            ))}
          </div>
        ) : (
          <>
            <div
              ref={stage}
              className="relative my-4 h-[min(78vw,440px)] w-full touch-pan-y select-none lg:my-2 lg:h-auto lg:min-h-0 lg:flex-1"
            >
              {/* Keyboard and screen-reader route into the canvas. */}
              <ul className="sr-only">
                {RENDERS.map((r, i) => (
                  <li key={r.file}>
                    <button
                      onFocus={() => spiral.current?.focus(i)}
                      onBlur={() => spiral.current?.focus(null)}
                      onClick={() => setOpen(i)}
                    >
                      Open {r.title}
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="shell flex flex-wrap items-center justify-between gap-4" aria-hidden="true">
              <p
                className={`label inline-flex items-center gap-2.5 transition-colors duration-300 ${
                  engaged ? "text-bone" : "text-bone/45"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full transition-colors duration-300 ${engaged ? "bg-blood-hi" : "bg-bone/30"}`}
                />
                {touch ? RENDERS_COPY.touchHint : RENDERS_COPY.hint} {RENDERS.length}
              </p>
              <p className="flex items-baseline gap-3">
                <span className="fraktur text-[1.2rem] text-bone/50">
                  <span className="text-blood-hi">{pad2(shown + 1)}</span> / {pad2(RENDERS.length)}
                </span>
                <span className="display text-[1.4rem]">{RENDERS[shown].title}</span>
                {RENDERS[shown].badge && (
                  <span className="label rounded-full bg-blood px-3 py-1 text-bone max-sm:hidden">{RENDERS[shown].badge}</span>
                )}
              </p>
            </div>
          </>
        )}
      </div>

      {/* Off the clock */}
      <div className="shell grid gap-px overflow-hidden pb-[clamp(76px,11vh,130px)] pt-6">
        <div className="grid gap-px overflow-hidden rounded-2xl border border-bone/10 bg-bone/10 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1.4fr]">
          <Monkeytype />
          <Duolingo />
          <div className="grid md:col-span-2 xl:col-span-1">
            <NowPlaying />
          </div>
        </div>
      </div>

      <Dialog.Root open={open !== null} onOpenChange={(o) => !o && setOpen(null)}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[80] bg-ink/95 backdrop-blur-sm data-[state=open]:animate-[fadeIn_.3s_ease-out]" />
          <Dialog.Content
            className="fixed inset-0 z-[81] flex flex-col p-4 outline-none md:p-8"
            aria-describedby={undefined}
          >
            <div className="flex items-center justify-between">
              <Dialog.Title className="display text-[1.6rem]">{current?.title}</Dialog.Title>
              <Dialog.Close className="grid h-12 w-12 place-items-center rounded-2xl border border-bone/15" aria-label="Close">
                <Close />
              </Dialog.Close>
            </div>
            <div className="relative mt-4 flex min-h-0 flex-1 items-center justify-center">
              {current &&
                (isVideo(current.file) ? (
                  <video
                    key={current.file}
                    src={src(current.file)}
                    poster={current.still}
                    controls
                    autoPlay
                    playsInline
                    className="max-h-full max-w-full rounded-xl"
                  />
                ) : (
                  <img src={src(current.file)} alt={current.title} className="max-h-full max-w-full rounded-xl object-contain" />
                ))}
            </div>
            <div className="mt-4 flex items-center justify-between">
              <button onClick={() => step(-1)} className="label inline-flex items-center gap-2 rounded-full border border-bone/20 px-5 py-3 hover:border-bone">
                <ArrowLeft /> Previous
              </button>
              <span className="fraktur text-[1.2rem] text-bone/60">
                <span className="text-blood-hi">{open !== null && open + 1}</span> / {RENDERS.length}
              </span>
              <button onClick={() => step(1)} className="label inline-flex items-center gap-2 rounded-full border border-bone/20 px-5 py-3 hover:border-bone">
                Next <ArrowRight />
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </section>
  );
};

export default Renders;
