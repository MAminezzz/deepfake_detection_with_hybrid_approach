import { useCallback, useEffect, useRef, useState } from "react";
import { useDropzone } from "react-dropzone";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertTriangle,
  CheckCircle2,
  Film,
  Loader2,
  Pause,
  Play,
  ScanLine,
  Upload,
  Video,
  Zap,
} from "lucide-react";
import toast from "react-hot-toast";
import AnalysisPipeline, {
  applyProgressEvent,
  createInitialPipelineState,
} from "../components/AnalysisPipeline";
import { analyzeVideoStream } from "../services/analyzeStream";
import useAuthStore from "../context/authStore";
import useNotificationStore from "../context/notificationStore";

const MAX_SIZE = 100 * 1024 * 1024;

function formatDuration(seconds) {
  if (!seconds && seconds !== 0) return "—";
  const m = Math.floor(seconds / 60);
  const s = Math.round(seconds % 60);
  return m > 0 ? `${m} min ${s} s` : `${s} s`;
}

function verdictMeta(verdict, analysisOk) {
  if (!analysisOk || verdict === "UNKNOWN") {
    return {
      title: "Analyse impossible",
      subtitle: "Aucune image n'a pu être évaluée par l'IA",
      color: "text-cyber-yellow",
      bg: "bg-cyber-yellow/15",
      border: "border-cyber-yellow/30",
      Icon: AlertTriangle,
    };
  }
  if (verdict === "FAKE") {
    return {
      title: "Deepfake détecté",
      subtitle: "L'IA estime que cette vidéo a été manipulée ou générée artificiellement",
      color: "text-cyber-pink",
      bg: "bg-cyber-pink/15",
      border: "border-cyber-pink/30",
      Icon: AlertTriangle,
    };
  }
  return {
    title: "Vidéo authentique",
    subtitle: "L'IA n'a pas détecté de signes majeurs de manipulation sur les images analysées",
    color: "text-cyber-green",
    bg: "bg-cyber-green/15",
    border: "border-cyber-green/30",
    Icon: CheckCircle2,
  };
}

export default function Analyze() {
  const [file, setFile] = useState(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoMeta, setVideoMeta] = useState({ duration: 0, width: 0, height: 0 });
  const [isPlaying, setIsPlaying] = useState(false);
  const [analyzing, setAnalyzing] = useState(false);
  const [result, setResult] = useState(null);
  const [pipelineSteps, setPipelineSteps] = useState(createInitialPipelineState);
  const [overallProgress, setOverallProgress] = useState(0);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);
  const videoRef = useRef(null);
  const abortRef = useRef(null);
  const analysisStartRef = useRef(null);

  const onDrop = useCallback((accepted, rejected) => {
    if (rejected.length) {
      toast.error("Fichier invalide ou trop volumineux (max 100 Mo)");
      return;
    }
    setFile(accepted[0]);
    setResult(null);
    setIsPlaying(false);
    setPipelineSteps(createInitialPipelineState());
    setOverallProgress(0);
    setElapsedSeconds(0);
  }, []);

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    accept: { "video/*": [".mp4", ".avi", ".mov", ".mkv", ".webm"] },
    maxSize: MAX_SIZE,
    multiple: false,
    disabled: analyzing,
  });

  useEffect(() => {
    if (!file) {
      setVideoUrl(null);
      return undefined;
    }
    const url = URL.createObjectURL(file);
    setVideoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  useEffect(() => {
    if (!videoUrl || !videoRef.current) return;
    const el = videoRef.current;
    const onLoaded = () => {
      setVideoMeta({
        duration: el.duration || 0,
        width: el.videoWidth,
        height: el.videoHeight,
      });
    };
    el.addEventListener("loadedmetadata", onLoaded);
    return () => el.removeEventListener("loadedmetadata", onLoaded);
  }, [videoUrl]);

  const togglePlay = () => {
    const el = videoRef.current;
    if (!el) return;
    if (el.paused) {
      el.play();
      setIsPlaying(true);
    } else {
      el.pause();
      setIsPlaying(false);
    }
  };

  const resetSelection = () => {
    if (analyzing) return;
    abortRef.current?.();
    setFile(null);
    setResult(null);
    setPipelineSteps(createInitialPipelineState());
    setOverallProgress(0);
    setElapsedSeconds(0);
    setIsPlaying(false);
  };

  const handleProgressEvent = useCallback((event) => {
    if (event.type !== "progress") return;
    setPipelineSteps((prev) => applyProgressEvent(prev, event));
    if (event.progress != null) setOverallProgress(event.progress);
  }, []);

  useEffect(() => {
    if (!analyzing) return undefined;
    analysisStartRef.current = Date.now();
    const tick = setInterval(() => {
      if (analysisStartRef.current) {
        setElapsedSeconds(Math.floor((Date.now() - analysisStartRef.current) / 1000));
      }
    }, 1000);
    return () => clearInterval(tick);
  }, [analyzing]);

  const runAnalysis = async () => {
    if (!file) return;
    setAnalyzing(true);
    setResult(null);
    setPipelineSteps(createInitialPipelineState());
    setOverallProgress(0);
    setElapsedSeconds(0);
    if (videoRef.current) {
      videoRef.current.pause();
      setIsPlaying(false);
    }

    try {
      await analyzeVideoStream(file, {
        onUploadProgress: (pct) => {
          handleProgressEvent({
            type: "progress",
            phase: "upload",
            status: pct >= 100 ? "completed" : "running",
            progress: Math.min(pct * 0.1, 10),
            phaseProgress: pct,
            message:
              pct >= 100
                ? "Envoi terminé"
                : `Téléversement ${pct}%`,
          });
        },
        onEvent: handleProgressEvent,
        onComplete: (data) => {
          setOverallProgress(100);
          setResult(data);
          const userId = useAuthStore.getState().user?.id;
          if (userId && data.analysis_ok !== false) {
            useNotificationStore.getState().add(userId, {
              title: "Nouvelle analyse faite !",
              body: data.final_verdict === "FAKE"
                ? "Deepfake détecté sur votre vidéo."
                : data.final_verdict === "REAL"
                  ? "Vidéo authentique confirmée."
                  : "Analyse terminée.",
            });
          }
          if (data.analysis_ok === false) {
            toast.error(data.message || "Analyse impossible");
          } else {
            toast.success("Analyse terminée !");
          }
        },
        onError: (err) => {
          toast.error(err.message);
          setPipelineSteps((prev) => {
            const next = { ...prev };
            const running = Object.keys(next).find((k) => next[k].status === "running");
            if (running) {
              next[running] = { ...next[running], status: "error", message: err.message };
            }
            return next;
          });
        },
      });
    } catch (err) {
      if (err?.message) toast.error(err.message);
    } finally {
      setAnalyzing(false);
    }
  };

  const analysisOk = result?.analysis_ok !== false && result?.final_verdict !== "UNKNOWN";
  const meta = result ? verdictMeta(result.final_verdict, analysisOk) : null;

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      className="mx-auto max-w-6xl space-y-6"
    >
      <header>
        <motion.div initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }}>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-cyber-cyan/80">
            Détection deepfake
          </p>
          <h1 className="font-display text-3xl font-bold">Analyser une vidéo</h1>
          <p className="mt-1 max-w-lg text-sm text-white/50">
            Importez une vidéo et obtenez un verdict en quelques instants.
          </p>
        </motion.div>
      </header>

      <motion.div layout className="grid gap-6 lg:grid-cols-5">
        <motion.div layout className="lg:col-span-3">
          <motion.div className="cyber-card overflow-hidden">
            <motion.div
              className="relative aspect-video bg-black/60"
              animate={analyzing ? { boxShadow: "0 0 40px rgba(0,240,255,0.15)" } : {}}
            >
              {videoUrl ? (
                <>
                  <video
                    ref={videoRef}
                    src={videoUrl}
                    className="h-full w-full object-contain"
                    playsInline
                    onEnded={() => setIsPlaying(false)}
                    onPlay={() => setIsPlaying(true)}
                    onPause={() => setIsPlaying(false)}
                  />
                  {analyzing && (
                    <>
                      <motion.div
                        className="pointer-events-none absolute inset-0 bg-gradient-to-b from-cyber-cyan/10 via-transparent to-cyber-purple/10"
                        animate={{ opacity: [0.4, 0.9, 0.4] }}
                        transition={{ duration: 1.5, repeat: Infinity }}
                      />
                      <motion.div
                        className="pointer-events-none absolute left-0 right-0 h-0.5 bg-cyber-cyan shadow-[0_0_12px_#00f0ff]"
                        animate={{ top: ["0%", "100%", "0%"] }}
                        transition={{ duration: 2.2, repeat: Infinity, ease: "linear" }}
                      />
                    </>
                  )}
                  <motion.div className="absolute bottom-3 left-3 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={togglePlay}
                      disabled={analyzing}
                      className="flex h-10 w-10 items-center justify-center rounded-full border border-white/20 bg-black/50 backdrop-blur transition hover:border-cyber-cyan/50 disabled:opacity-40"
                    >
                      {isPlaying ? (
                        <Pause className="h-4 w-4" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4" />
                      )}
                    </button>
                    {videoMeta.duration > 0 && (
                      <span className="rounded-lg bg-black/50 px-2 py-1 text-xs text-white/70 backdrop-blur">
                        {formatDuration(videoMeta.duration)}
                        {videoMeta.width > 0 && ` · ${videoMeta.width}×${videoMeta.height}`}
                      </span>
                    )}
                  </motion.div>
                  {analyzing && (
                    <div className="absolute right-3 top-3 flex items-center gap-2 rounded-lg border border-cyber-cyan/30 bg-black/60 px-3 py-1.5 text-xs text-cyber-cyan backdrop-blur">
                      <ScanLine className="h-3.5 w-3.5 animate-pulse" />
                      Analyse en cours
                    </div>
                  )}
                </>
              ) : (
                <motion.div className="flex h-full min-h-[220px] flex-col items-center justify-center gap-3 p-8 text-center text-white/40">
                  <Video className="h-14 w-14 text-white/20" />
                  <p>Votre vidéo s&apos;affichera ici après sélection</p>
                </motion.div>
              )}
            </motion.div>

            <AnimatePresence>
              {file && (
                <motion.div
                  initial={{ opacity: 0, height: 0 }}
                  animate={{ opacity: 1, height: "auto" }}
                  exit={{ opacity: 0, height: 0 }}
                  className="flex flex-wrap items-center gap-3 border-t border-white/5 p-4"
                >
                  <Film className="h-8 w-8 text-cyber-purple" />
                  <motion.div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{file.name}</p>
                    <p className="text-sm text-white/45">
                      {(file.size / (1024 * 1024)).toFixed(2)} Mo
                    </p>
                  </motion.div>
                  <button
                    type="button"
                    onClick={resetSelection}
                    disabled={analyzing}
                    className="btn-outline-neon text-sm py-2 px-4 disabled:opacity-40"
                  >
                    Changer
                  </button>
                  <button
                    type="button"
                    onClick={runAnalysis}
                    disabled={analyzing}
                    className="btn-neon shrink-0 disabled:opacity-50"
                  >
                    {analyzing ? (
                      <>
                        <Loader2 className="h-5 w-5 animate-spin" />
                        Analyse…
                      </>
                    ) : (
                      <>
                        <Zap className="h-5 w-5" />
                        Lancer l&apos;analyse
                      </>
                    )}
                  </button>
                </motion.div>
              )}
            </AnimatePresence>
          </motion.div>
        </motion.div>

        <motion.div layout className="flex flex-col gap-4 lg:col-span-2">
          {!file && (
            <motion.div
              {...getRootProps()}
              whileHover={{ scale: 1.01 }}
              whileTap={{ scale: 0.99 }}
              className={`cyber-card flex flex-1 cursor-pointer flex-col items-center justify-center border-2 border-dashed p-8 text-center transition-all ${
                isDragActive
                  ? "border-cyber-cyan bg-cyber-cyan/5"
                  : "border-white/10 hover:border-cyber-cyan/40"
              }`}
            >
              <input {...getInputProps()} />
              <Upload className="mb-4 h-12 w-12 text-cyber-cyan" />
              <p className="font-medium">
                {isDragActive ? "Déposez la vidéo ici…" : "Glissez-déposez ou cliquez"}
              </p>
              <p className="mt-2 text-sm text-white/40">MP4, AVI, MOV, MKV, WEBM — max 100 Mo</p>
            </motion.div>
          )}

          <AnimatePresence mode="wait">
            {analyzing && (
              <AnalysisPipeline
                stepsState={pipelineSteps}
                overallProgress={overallProgress}
                elapsedSeconds={elapsedSeconds}
              />
            )}
          </AnimatePresence>

          <AnimatePresence>
            {result && meta && !analyzing && (
              <motion.div
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                className={`cyber-card border p-6 ${meta.border}`}
              >
                <motion.div
                  initial={{ scale: 0.8, opacity: 0 }}
                  animate={{ scale: 1, opacity: 1 }}
                  className={`mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl ${meta.bg} ${meta.color}`}
                >
                  <meta.Icon className="h-8 w-8" />
                </motion.div>

                <h2 className={`text-center font-display text-2xl font-black ${meta.color}`}>
                  {meta.title}
                </h2>
                <p className="mt-2 text-center text-sm text-white/55">{meta.subtitle}</p>

                {!analysisOk && result.message && (
                  <p className="mt-4 rounded-xl border border-cyber-yellow/30 bg-cyber-yellow/10 p-3 text-sm text-cyber-yellow">
                    {result.message}
                  </p>
                )}

                {analysisOk && (
                  <div className="mt-8 border-t border-white/5 pt-6 text-center">
                    <p className="text-xs uppercase tracking-wider text-white/40">
                      Indice de confiance
                    </p>
                    <p className={`mt-2 font-display text-4xl font-bold ${meta.color}`}>
                      {(result.confidence_score * 100).toFixed(0)}%
                    </p>
                    <p className="mt-2 text-xs text-white/35">
                      Résultat basé sur l&apos;analyse complète de votre vidéo
                    </p>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => {
                    setResult(null);
                    setPipelineSteps(createInitialPipelineState());
                    setOverallProgress(0);
                  }}
                  className="btn-outline-neon mt-5 w-full text-sm"
                >
                  Nouvelle analyse
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}
