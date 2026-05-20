import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";

const FACES = [
  {
    id: "m",
    src: "https://images.unsplash.com/photo-1507003211169-0a1dd7228f2d?w=800&h=1000&fit=crop&crop=faces&facepad=0.2",
    focus: "50% 35%",
    scale: 1.12,
    alt: "Portrait homme",
  },
  {
    id: "f",
    src: "https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=800&h=1000&fit=crop&crop=faces&facepad=0.2",
    focus: "50% 32%",
    scale: 1.1,
    alt: "Portrait femme",
  },
];

const STATUS = ["Analyse en cours…", "Vérification…", "Scan actif"];

const LANDMARKS = [
  [38, 42],
  [62, 42],
  [50, 52],
  [44, 58],
  [56, 58],
];

function CornerBrackets({ large = false }) {
  if (large) {
    return (
      <>
        <span className="absolute left-4 top-4 h-8 w-8 border-l-2 border-t-2 border-cyber-cyan/60" />
        <span className="absolute right-4 top-4 h-8 w-8 border-r-2 border-t-2 border-cyber-cyan/60" />
        <span className="absolute bottom-4 left-4 h-8 w-8 border-b-2 border-l-2 border-cyber-cyan/60" />
        <span className="absolute bottom-4 right-4 h-8 w-8 border-b-2 border-r-2 border-cyber-cyan/60" />
      </>
    );
  }
  return (
    <>
      <span className="absolute left-2 top-2 h-5 w-5 border-l-2 border-t-2 border-cyber-cyan/70" />
      <span className="absolute right-2 top-2 h-5 w-5 border-r-2 border-t-2 border-cyber-cyan/70" />
      <span className="absolute bottom-2 left-2 h-5 w-5 border-b-2 border-l-2 border-cyber-cyan/70" />
      <span className="absolute bottom-2 right-2 h-5 w-5 border-b-2 border-r-2 border-cyber-cyan/70" />
    </>
  );
}

export default function FaceScannerHero({ compact = false, fill = false }) {
  const [idx, setIdx] = useState(0);
  const [statusIdx, setStatusIdx] = useState(0);
  const [failed, setFailed] = useState({ m: false, f: false });

  const w = compact ? 260 : 320;
  const h = compact ? 300 : 380;
  const face = FACES[idx];
  const ok = !failed[face.id];

  useEffect(() => {
    const t = setInterval(() => setIdx((i) => (i + 1) % FACES.length), 5000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    const t = setInterval(() => setStatusIdx((i) => (i + 1) % STATUS.length), 2600);
    return () => clearInterval(t);
  }, []);

  const frameClass = fill
    ? "relative h-full w-full min-h-[280px] bg-[#07070f]"
    : "relative overflow-hidden rounded-2xl bg-[#07070f] shadow-[0_0_40px_rgba(0,240,255,0.08)] ring-1 ring-cyber-cyan/30";

  const frameStyle = fill ? undefined : { width: w, height: h };

  const statusBlock = (
    <div
      className={
        fill
          ? "absolute bottom-8 left-0 right-0 z-30 flex flex-col items-center gap-3 px-4"
          : "mt-5 flex flex-col items-center gap-3"
      }
    >
      <AnimatePresence mode="wait">
        <motion.p
          key={statusIdx}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0 }}
          className="flex items-center gap-2 text-sm font-medium text-white/90 drop-shadow-lg"
        >
          <span className="h-2 w-2 animate-pulse rounded-full bg-cyber-cyan" />
          {STATUS[statusIdx]}
        </motion.p>
      </AnimatePresence>
      <div className="flex gap-2">
        {FACES.map((f, i) => (
          <button
            key={f.id}
            type="button"
            aria-label={f.alt}
            onClick={() => setIdx(i)}
            className={`h-1.5 rounded-full transition-all duration-300 ${
              i === idx
                ? "w-6 bg-cyber-cyan"
                : "w-1.5 bg-white/25 hover:bg-white/40"
            }`}
          />
        ))}
      </div>
    </div>
  );

  return (
    <div
      className={
        fill ? "absolute inset-0 h-full w-full" : "flex w-full flex-col items-center"
      }
    >
      <div className={frameClass} style={frameStyle}>
        {!fill && <CornerBrackets />}
        {fill && <CornerBrackets large />}

        <div className="absolute inset-0 overflow-hidden">
          <AnimatePresence mode="wait">
            {ok ? (
              <motion.div
                key={face.id}
                className="absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.5 }}
              >
                <img
                  src={face.src}
                  alt={face.alt}
                  onError={() =>
                    setFailed((p) => ({ ...p, [face.id]: true }))
                  }
                  className="h-full w-full object-cover"
                  style={{
                    objectPosition: face.focus,
                    transform: `scale(${face.scale})`,
                    transformOrigin: face.focus,
                  }}
                  draggable={false}
                />
              </motion.div>
            ) : (
              <motion.div
                key="fb"
                className="h-full w-full bg-cyber-surface"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              />
            )}
          </AnimatePresence>
          <div className="pointer-events-none absolute inset-0 bg-[#050510]/30" />
        </div>

        <svg
          className="pointer-events-none absolute inset-0 z-10 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          aria-hidden
        >
          {LANDMARKS.map(([x, y], i) => (
            <motion.circle
              key={i}
              cx={x}
              cy={y}
              r="0.9"
              fill="#00f0ff"
              animate={{ opacity: [0.3, 1, 0.3] }}
              transition={{
                duration: 1.4,
                delay: i * 0.08,
                repeat: Infinity,
              }}
            />
          ))}
        </svg>

        <div className="pointer-events-none absolute inset-0 z-20 overflow-hidden">
          <motion.div
            className="absolute left-0 right-0"
            initial={{ top: "-12%" }}
            animate={{ top: ["-12%", "112%"] }}
            transition={{
              duration: fill ? 3.2 : 2.6,
              repeat: Infinity,
              ease: "linear",
            }}
          >
            <div
              className="absolute bottom-full left-0 right-0"
              style={{
                height: "28%",
                background:
                  "linear-gradient(to bottom, transparent, rgba(0,240,255,0.06))",
              }}
            />
            <div className="relative h-[3px] w-full bg-cyber-cyan shadow-[0_0_16px_#00f0ff,0_0_32px_rgba(0,240,255,0.8)]" />
            <div
              className="w-full"
              style={{
                height: fill ? "96px" : "72px",
                background:
                  "linear-gradient(to bottom, rgba(0,240,255,0.45) 0%, rgba(0,240,255,0.12) 35%, transparent 100%)",
              }}
            />
          </motion.div>
        </div>

        <div
          className="pointer-events-none absolute inset-0 z-[5] opacity-[0.07]"
          style={{
            backgroundImage:
              "linear-gradient(rgba(0,240,255,1) 1px, transparent 1px), linear-gradient(90deg, rgba(0,240,255,1) 1px, transparent 1px)",
            backgroundSize: "24px 24px",
          }}
        />

        {fill && statusBlock}
      </div>

      {!fill && statusBlock}
    </div>
  );
}
