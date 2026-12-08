import { useEffect, useRef, useState } from "react";

/**
 * The page gets wrong as you scroll.
 *
 * One scroll listener on the snap container writes a single number,
 * `--creep` (0 at the top, 1 at the bottom), plus a `data-creep` stage on
 * <html>. Everything else — vignette, grain, organic blood curtains, eyes in
 * the dark, scanlines, and the copy that starts noticing you — is CSS keyed
 * off that number, so the effect costs one property write per frame and no
 * layout work.
 *
 * The stages are deliberately uneven: the first two thirds only feel slightly
 * off, and the last third is where the page stops pretending.
 */

const WHISPERS: Record<number, string> = {
  1: "keep scrolling",
  2: "you have been here before",
  3: "don't look behind you",
  4: "it is already inside the page",
};

const DEEP_WHISPERS = [
  "your cursor is still moving",
  "something is behind the screen",
  "why are you still scrolling?",
  "the clock stopped",
  "don't turn around",
  "it is watching from the dark",
  "you cannot go back up",
  "it knows you are still here",
];

const TAB_TITLES = [
  "don't look behind you",
  "it is still scrolling",
  "behind you",
  "why are you still here?",
  "you can't leave",
  "it sees you",
];

const FLASH_MESSAGES = [
  "DON'T LOOK BEHIND YOU",
  "IT SEES YOU",
  "STOP SCROLLING",
  "YOU CAN'T LEAVE",
  "IT IS BEHIND YOU",
];

const FLASH_MILESTONES = new Set([2, 5, 9, 14, 20, 28, 38]);

function stageFor(progress: number): number {
  if (progress < 0.18) return 0;
  if (progress < 0.38) return 1;
  if (progress < 0.58) return 2;
  if (progress < 0.78) return 3;
  return 4;
}

export default function Creep() {
  const [stage, setStage] = useState(0);
  const [echoCount, setEchoCount] = useState(0);
  const [flashText, setFlashText] = useState<string | null>(null);
  const lastStage = useRef(0);
  const lastEcho = useRef(0);
  const base = useRef(0);
  const originalTitle = useRef<string>("");
  const eyesRef = useRef<HTMLDivElement>(null);
  const firedMilestones = useRef<Set<number>>(new Set());

  useEffect(() => {
    const shell = document.querySelector<HTMLElement>(".scroll-shell");
    if (!shell) return;

    originalTitle.current = document.title;
    let frame = 0;
    let flashTimer: number | undefined;

    const update = () => {
      frame = 0;
      const max = shell.scrollHeight - shell.clientHeight;
      // The endless copies make the page taller forever. Measure progress
      // against the real page only (frozen at the first copy), otherwise every
      // appended section would drag the visitor back up the descent.
      const echoes = Number(document.documentElement.dataset.echoes ?? 0);
      if (!echoes) base.current = max;
      const span = echoes && base.current ? base.current : max;
      const progress = span > 0 ? Math.min(1, Math.max(0, shell.scrollTop / span)) : 0;
      const root = document.documentElement;
      root.style.setProperty("--creep", progress.toFixed(4));

      const next = stageFor(progress);
      // Always write the attribute (stage 0 is a real stage, and CSS relies on
      // the attribute existing), but only re-render React when it changes.
      root.dataset.creep = String(next);
      if (next !== lastStage.current) {
        lastStage.current = next;
        setStage(next);
      }

      if (echoes !== lastEcho.current) {
        lastEcho.current = echoes;
        setEchoCount(echoes);

        // Trigger a brief subliminal flash at specific deep echo milestones.
        if (
          FLASH_MILESTONES.has(echoes) &&
          !firedMilestones.current.has(echoes) &&
          !window.matchMedia("(prefers-reduced-motion: reduce)").matches
        ) {
          firedMilestones.current.add(echoes);
          const msg = FLASH_MESSAGES[echoes % FLASH_MESSAGES.length];
          setFlashText(msg);
          if (flashTimer) window.clearTimeout(flashTimer);
          flashTimer = window.setTimeout(() => setFlashText(null), 160);
        }
      }

      // Mutate document title in deeper stages, restore when back near the top.
      if (next <= 2) {
        if (document.title !== originalTitle.current) {
          document.title = originalTitle.current;
        }
      } else if (next === 3) {
        document.title = "keep scrolling...";
      } else if (echoes > 0) {
        document.title = TAB_TITLES[echoes % TAB_TITLES.length];
      } else {
        document.title = "don't look behind you";
      }
    };

    const onScroll = () => {
      if (!frame) frame = window.requestAnimationFrame(update);
    };

    // Eyes subtly track the visitor's cursor in the dark.
    const onPointerMove = (e: PointerEvent) => {
      const container = eyesRef.current;
      if (!container) return;
      const nx = (e.clientX / window.innerWidth - 0.5) * 2; // -1..1
      const ny = (e.clientY / window.innerHeight - 0.5) * 2; // -1..1
      container.style.setProperty("--eye-x", `${(nx * 4.5).toFixed(2)}px`);
      container.style.setProperty("--eye-y", `${(ny * 3.2).toFixed(2)}px`);
    };

    update();
    shell.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onScroll);
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    // Images and the Lanyard card settle after first paint and grow the page;
    // without this the visitor could reach the visual bottom while the ratio
    // still reads "middle" and the descent never arrives.
    const resize = new ResizeObserver(onScroll);
    Array.from(shell.children).forEach((child) => resize.observe(child));
    window.addEventListener("load", onScroll);
    return () => {
      shell.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onScroll);
      window.removeEventListener("load", onScroll);
      window.removeEventListener("pointermove", onPointerMove);
      resize.disconnect();
      if (frame) window.cancelAnimationFrame(frame);
      if (flashTimer) window.clearTimeout(flashTimer);
      if (originalTitle.current) document.title = originalTitle.current;
    };
  }, []);

  const activeWhisper =
    echoCount > 0
      ? DEEP_WHISPERS[(echoCount - 1) % DEEP_WHISPERS.length]
      : (WHISPERS[stage] ?? "");

  return (
    <div aria-hidden="true" className="creep-layer">
      <div className="creep-vignette" />
      <div className="creep-scanlines" />
      <div className="creep-grain" />

      {/* Organic, viscous blood curtains seeping from the top edge, plus
          heavier coagulated drips and falling droplets in the endless copies. */}
      <div className="creep-blood">
        {/* Primary blood curtain (starts appearing around mid-scroll) */}
        <svg
          className="creep-blood-svg creep-blood-svg-main"
          viewBox="0 0 1440 420"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="blood-grad-main" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#1c0003" />
              <stop offset="22%" stopColor="#59000a" />
              <stop offset="68%" stopColor="#8a0314" />
              <stop offset="92%" stopColor="#4a0007" />
              <stop offset="100%" stopColor="#260004" />
            </linearGradient>
            <linearGradient id="blood-gloss" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="rgba(255,140,155,0.28)" />
              <stop offset="60%" stopColor="rgba(255,60,80,0.12)" />
              <stop offset="100%" stopColor="rgba(255,60,80,0)" />
            </linearGradient>
          </defs>
          <path
            fill="url(#blood-grad-main)"
            d="M0,0 L1440,0 L1440,26
               C1410,28 1398,74 1392,118 C1388,144 1378,144 1375,115 C1370,66 1356,34 1326,32
               C1294,30 1286,62 1282,92 C1279,112 1272,112 1270,88 C1266,48 1244,24 1200,24
               C1156,24 1148,88 1140,186 C1136,232 1120,236 1117,188 C1111,92 1098,38 1064,34
               C1028,30 1016,74 1011,132 C1008,164 997,164 994,128 C988,62 968,26 926,24
               C888,22 878,60 874,104 C871,130 863,130 860,98 C855,46 832,22 790,26
               C748,30 740,118 732,248 C728,308 710,312 706,246 C700,122 686,42 648,32
               C608,22 596,68 591,126 C588,158 577,156 574,120 C568,54 544,22 504,26
               C466,30 456,94 449,176 C445,218 431,218 428,172 C422,88 402,32 362,28
               C324,24 314,68 310,112 C307,138 298,136 296,106 C290,48 268,22 224,26
               C184,30 174,104 166,204 C162,254 146,256 143,202 C136,102 120,38 86,32
               C54,26 44,68 39,116 C36,142 27,140 25,110 C20,58 10,30 0,24 Z"
          />
          {/* Wet specular highlights along the thickest tendrils */}
          <path
            fill="url(#blood-gloss)"
            d="M150,42 C154,94 156,160 154,214 C151,214 148,160 146,94 Z
               M436,40 C440,86 441,142 438,186 C435,186 433,142 432,86 Z
               M716,46 C721,116 723,198 720,268 C716,268 713,198 711,116 Z
               M1126,42 C1130,94 1132,154 1129,202 C1126,202 1124,154 1122,94 Z"
          />
        </svg>

        {/* Secondary deeper coagulated curtain (opens up in endless copies) */}
        <svg
          className="creep-blood-svg creep-blood-svg-deep"
          viewBox="0 0 1440 520"
          preserveAspectRatio="none"
        >
          <defs>
            <linearGradient id="blood-grad-deep" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#120002" />
              <stop offset="30%" stopColor="#420007" />
              <stop offset="75%" stopColor="#6e000e" />
              <stop offset="100%" stopColor="#240004" />
            </linearGradient>
          </defs>
          <path
            fill="url(#blood-grad-deep)"
            d="M0,0 L1440,0 L1440,36
               C1390,38 1372,120 1362,240 C1356,304 1336,306 1332,238 C1324,116 1300,44 1244,36
               C1186,28 1172,140 1162,296 C1156,378 1134,380 1128,292 C1118,136 1094,46 1036,38
               C974,30 960,118 950,232 C944,296 924,294 918,228 C908,114 880,40 818,36
               C756,32 742,162 730,356 C724,448 698,450 692,352 C680,158 654,48 594,38
               C532,28 518,132 508,274 C502,346 480,344 474,270 C464,128 436,42 374,36
               C312,30 298,148 286,318 C280,402 256,404 250,314 C238,144 212,44 152,36
               C96,28 82,118 72,226 C66,284 46,282 42,222 C34,116 18,44 0,34 Z"
          />
        </svg>

        {/* Slow, heavy falling blood droplets in deep horror stages */}
        <div className="creep-blood-drops">
          <span className="blood-drop" style={{ left: "11%", animationDelay: "0s", animationDuration: "5.2s" }} />
          <span className="blood-drop" style={{ left: "30%", animationDelay: "1.9s", animationDuration: "6.4s" }} />
          <span className="blood-drop" style={{ left: "50%", animationDelay: "0.7s", animationDuration: "4.6s" }} />
          <span className="blood-drop" style={{ left: "68%", animationDelay: "3.1s", animationDuration: "5.8s" }} />
          <span className="blood-drop" style={{ left: "78%", animationDelay: "2.4s", animationDuration: "6.9s" }} />
          <span className="blood-drop" style={{ left: "92%", animationDelay: "4.2s", animationDuration: "5.5s" }} />
        </div>

        {/* Blood splatters / smears on the peripheral edges in deep copies */}
        <div className="creep-blood-splatters">
          <svg className="blood-splatter blood-splatter-left" viewBox="0 0 220 260">
            <path
              fill="#5a000b"
              d="M18,40 C42,32 68,52 76,84 C84,114 62,148 82,182 C92,198 76,216 64,202 C48,184 54,148 34,132 C16,118 8,92 12,62 Z"
            />
            <circle cx="96" cy="64" r="9" fill="#6b000d" />
            <circle cx="114" cy="92" r="4.5" fill="#5a000b" />
            <circle cx="88" cy="132" r="6" fill="#4a0008" />
            <circle cx="106" cy="168" r="3.5" fill="#6b000d" />
            <ellipse cx="48" cy="226" rx="5" ry="14" fill="#4a0008" />
          </svg>
          <svg className="blood-splatter blood-splatter-right" viewBox="0 0 220 260">
            <path
              fill="#52000a"
              d="M202,52 C176,46 154,70 148,104 C142,138 164,166 144,204 C134,222 150,238 164,222 C180,202 172,162 192,142 C208,126 214,96 208,68 Z"
            />
            <circle cx="122" cy="78" r="8" fill="#6b000d" />
            <circle cx="104" cy="112" r="4" fill="#4a0008" />
            <circle cx="132" cy="156" r="5.5" fill="#5a000b" />
            <ellipse cx="168" cy="242" rx="4.5" ry="12" fill="#3d0006" />
          </svg>
        </div>

        {/* Bottom blood pool seeping upward */}
        <div className="creep-blood-pool" />
      </div>

      {/* Eyes in the dark margins — subtly track the cursor and blink */}
      <div ref={eyesRef} className="creep-eyes">
        <div className="creep-eye-pair creep-eye-pair-1">
          <span className="creep-eye"><span className="creep-pupil" /></span>
          <span className="creep-eye"><span className="creep-pupil" /></span>
        </div>
        <div className="creep-eye-pair creep-eye-pair-2">
          <span className="creep-eye"><span className="creep-pupil" /></span>
          <span className="creep-eye"><span className="creep-pupil" /></span>
        </div>
        <div className="creep-eye-pair creep-eye-pair-3">
          <span className="creep-eye"><span className="creep-pupil" /></span>
          <span className="creep-eye"><span className="creep-pupil" /></span>
        </div>
      </div>

      {/* Brief subliminal flash at deep echo milestones */}
      {flashText && (
        <div className="creep-flash">
          <span>{flashText}</span>
        </div>
      )}

      <p className="creep-whisper">{activeWhisper}</p>
    </div>
  );
}
