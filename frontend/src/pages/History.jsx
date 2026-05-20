import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  AlertCircle,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Film,
  Search,
  Trash2,
  X,
  XCircle,
} from "lucide-react";
import toast from "react-hot-toast";
import { detectionAPI } from "../services/api";

const PAGE_SIZE = 10;

const FILTERS = [
  { id: "ALL", label: "Tous" },
  { id: "REAL", label: "Authentiques" },
  { id: "FAKE", label: "Deepfakes" },
  { id: "UNKNOWN", label: "Échecs" },
];

function verdictStyle(verdict) {
  if (verdict === "FAKE") {
    return {
      badge: "badge-fake",
      label: "DEEPFAKE",
      icon: XCircle,
      accent: "text-cyber-pink",
      ring: "border-cyber-pink/30",
      glow: "from-cyber-pink/10",
    };
  }
  if (verdict === "UNKNOWN") {
    return {
      badge:
        "rounded-full border border-cyber-yellow/40 bg-cyber-yellow/10 px-3 py-1 text-xs font-semibold text-cyber-yellow",
      label: "ÉCHEC",
      icon: AlertCircle,
      accent: "text-cyber-yellow",
      ring: "border-cyber-yellow/30",
      glow: "from-cyber-yellow/10",
    };
  }
  return {
    badge: "badge-real",
    label: "AUTHENTIQUE",
    icon: CheckCircle2,
    accent: "text-cyber-green",
    ring: "border-cyber-green/30",
    glow: "from-cyber-green/10",
  };
}

function formatFullDate(iso) {
  const d = new Date(iso);
  return d.toLocaleString("fr-FR", {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function DetailModal({ item, onClose }) {
  const [detail, setDetail] = useState(null);
  const [videoUrl, setVideoUrl] = useState(null);
  const [videoError, setVideoError] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let revoked = null;
    const load = async () => {
      setLoading(true);
      setVideoError(null);
      setVideoUrl(null);
      try {
        const { data } = await detectionAPI.result(item.id);
        setDetail(data);

        try {
          const blob = await detectionAPI.videoBlob(item.id);
          revoked = URL.createObjectURL(blob);
          setVideoUrl(revoked);
        } catch (err) {
          const legacy = !data.has_video && !item.has_video;
          setVideoError(
            legacy
              ? "Cette analyse date d'avant l'archivage des vidéos. Relancez l'analyse du même fichier pour la revoir ici."
              : err.message || "Impossible de charger la vidéo archivée"
          );
        }
      } catch (err) {
        toast.error(err.message);
        onClose();
      } finally {
        setLoading(false);
      }
    };
    load();
    return () => {
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [item.id, item.has_video, onClose]);

  const style = verdictStyle(detail?.final_verdict || item.final_verdict);

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <motion.div
        initial={{ scale: 0.95, y: 20 }}
        animate={{ scale: 1, y: 0 }}
        exit={{ scale: 0.95, y: 20 }}
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-cyber-cyan/20 bg-cyber-surface shadow-2xl"
      >
        <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
          <h2 className="font-display text-lg font-bold">Détail de l&apos;analyse</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-white/50 hover:bg-white/10 hover:text-white"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {loading ? (
          <div className="flex h-48 items-center justify-center">
            <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyber-cyan border-t-transparent" />
          </div>
        ) : (
          <div className="space-y-5 p-6">
            <div className="flex flex-wrap items-center gap-3">
              <span className={style.badge}>{style.label}</span>
              <p className="truncate font-medium">{detail?.filename || item.filename}</p>
            </div>

            <div className="flex items-start gap-2 rounded-xl border border-white/10 bg-black/30 px-4 py-3 text-sm">
              <Calendar className="mt-0.5 h-4 w-4 shrink-0 text-cyber-cyan" />
              <div>
                <p className="text-white/40">Date et heure exactes</p>
                <p className="font-medium capitalize">
                  {formatFullDate(detail?.created_at || item.created_at)}
                </p>
              </div>
            </div>

            {videoUrl ? (
              <video
                src={videoUrl}
                controls
                playsInline
                className="aspect-video w-full rounded-xl border border-cyber-cyan/20 bg-black object-contain"
              />
            ) : (
              <div className="flex aspect-video flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-cyber-yellow/25 bg-cyber-yellow/5 px-6 text-center">
                <Film className="h-10 w-10 text-cyber-yellow/50" />
                <p className="text-sm text-cyber-yellow/90">
                  {videoError || "Vidéo non disponible"}
                </p>
                <p className="text-xs text-white/35">
                  Les nouvelles analyses archivent automatiquement la vidéo sur le serveur.
                </p>
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-center">
                <p className="text-xs text-white/40">Indice de confiance</p>
                <p className={`mt-1 font-display text-2xl font-bold ${style.accent}`}>
                  {((detail?.confidence_score ?? 0) * 100).toFixed(0)}%
                </p>
              </div>
              <div className="rounded-xl border border-white/10 bg-black/30 p-4 text-center">
                <p className="text-xs text-white/40">Risque de manipulation</p>
                <p className="mt-1 font-display text-2xl font-bold text-cyber-purple">
                  {((detail?.fake_probability ?? 0) * 100).toFixed(0)}%
                </p>
              </div>
            </div>
          </div>
        )}
      </motion.div>
    </motion.div>
  );
}

function DeleteConfirmModal({ filename, onCancel, onConfirm, deleting }) {
  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
      onClick={onCancel}
    >
      <motion.div
        initial={{ scale: 0.95 }}
        animate={{ scale: 1 }}
        exit={{ scale: 0.95 }}
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border-2 border-red-500/50 bg-cyber-surface p-6 shadow-[0_0_40px_rgba(239,68,68,0.2)]"
      >
        <p className="text-center font-display text-lg font-bold text-red-400">
          Êtes-vous sûr de supprimer ?
        </p>
        <p className="mt-3 text-center text-sm text-white/60">
          L&apos;analyse <span className="text-white">{filename}</span> sera définitivement
          supprimée de la base de données (vidéo incluse).
        </p>
        <div className="mt-6 flex gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={deleting}
            className="btn-outline-neon flex-1 py-2.5 text-sm"
          >
            Annuler
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={deleting}
            className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white transition hover:bg-red-500 disabled:opacity-50"
          >
            {deleting ? "Suppression…" : "Supprimer"}
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

export default function History() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [skip, setSkip] = useState(0);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [detailItem, setDetailItem] = useState(null);
  const [deleteItem, setDeleteItem] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const load = async () => {
    setLoading(true);
    try {
      const { data } = await detectionAPI.history({ limit: PAGE_SIZE, skip });
      setItems(data.items || []);
      setTotal(data.total || 0);
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [skip]);

  const filtered = useMemo(
    () =>
      items.filter((item) => {
        const matchSearch = item.filename
          ?.toLowerCase()
          .includes(search.toLowerCase());
        const matchFilter =
          filter === "ALL" ||
          (filter === "REAL" && item.final_verdict === "REAL") ||
          (filter === "FAKE" && item.final_verdict === "FAKE") ||
          (filter === "UNKNOWN" && item.final_verdict === "UNKNOWN");
        return matchSearch && matchFilter;
      }),
    [items, search, filter]
  );

  const counts = useMemo(() => {
    const c = { ALL: items.length, REAL: 0, FAKE: 0, UNKNOWN: 0 };
    items.forEach((i) => {
      if (i.final_verdict === "REAL") c.REAL++;
      else if (i.final_verdict === "FAKE") c.FAKE++;
      else if (i.final_verdict === "UNKNOWN") c.UNKNOWN++;
    });
    return c;
  }, [items]);

  const confirmDelete = async () => {
    if (!deleteItem) return;
    setDeleting(true);
    try {
      await detectionAPI.delete(deleteItem.id);
      toast.success("Analyse supprimée");
      setDeleteItem(null);
      load();
    } catch (err) {
      toast.error(err.message);
    } finally {
      setDeleting(false);
    }
  };

  const totalPages = Math.ceil(total / PAGE_SIZE);
  const currentPage = Math.floor(skip / PAGE_SIZE) + 1;

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-xs font-medium uppercase tracking-[0.2em] text-cyber-cyan/80">
          Archives
        </p>
        <h1 className="mt-1 font-display text-3xl font-bold">Historique</h1>
        <p className="mt-1 text-white/50">
          {total} analyse{total !== 1 ? "s" : ""} enregistrée{total !== 1 ? "s" : ""}
        </p>
      </motion.div>

      <div className="flex flex-col gap-4 lg:flex-row lg:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-white/30" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filtrer par nom de fichier…"
            className="input-cyber pl-11"
          />
        </div>
        <div className="flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={`rounded-xl px-4 py-2.5 text-sm font-medium transition ${
                filter === f.id
                  ? "border border-cyber-cyan/40 bg-cyber-cyan/15 text-cyber-cyan"
                  : "border border-white/10 text-white/50 hover:border-white/20 hover:text-white"
              }`}
            >
              {f.label}
              <span className="ml-2 text-xs opacity-60">({counts[f.id] ?? 0})</span>
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="flex h-48 items-center justify-center rounded-2xl border border-white/5 bg-cyber-surface/30">
          <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyber-cyan border-t-transparent" />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-white/10 bg-cyber-surface/20 p-16 text-center">
          <Film className="mx-auto mb-4 h-12 w-12 text-white/20" />
          <p className="font-display text-lg text-white/60">Aucune analyse</p>
        </div>
      ) : (
        <div className="space-y-3">
          {filtered.map((item, i) => {
            const style = verdictStyle(item.final_verdict);
            const confidence = ((item.confidence_score ?? 0) * 100).toFixed(1);

            return (
              <motion.article
                key={item.id}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: i * 0.04 }}
                className={`rounded-2xl border border-white/5 bg-gradient-to-r ${style.glow} to-transparent p-5 transition hover:border-white/15`}
              >
                <div className="flex flex-wrap items-center gap-4">
                  <div
                    className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border bg-black/30 ${style.ring}`}
                  >
                    <Film className={`h-6 w-6 ${style.accent}`} />
                  </div>

                  <div className="min-w-0 flex-1">
                    <p className="truncate font-display font-semibold">{item.filename}</p>
                    <p className="mt-1 flex items-center gap-2 text-xs text-white/40">
                      <Clock className="h-3.5 w-3.5" />
                      {new Date(item.created_at).toLocaleString("fr-FR")}
                    </p>
                  </div>

                  <span className={style.badge}>{style.label}</span>
                  <span className={`font-mono text-lg font-bold ${style.accent}`}>
                    {confidence}%
                  </span>

                  <div className="flex gap-1">
                    <button
                      type="button"
                      onClick={() => setDetailItem(item)}
                      title="Voir le détail"
                      className="rounded-xl border border-transparent p-2.5 text-white/50 transition hover:border-cyber-cyan/30 hover:bg-cyber-cyan/10 hover:text-cyber-cyan"
                    >
                      <Eye className="h-5 w-5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteItem(item)}
                      title="Supprimer"
                      className="rounded-xl border border-transparent p-2.5 text-white/50 transition hover:border-red-500/40 hover:bg-red-500/10 hover:text-red-400"
                    >
                      <Trash2 className="h-5 w-5" />
                    </button>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-center gap-4 pt-2">
          <button
            disabled={skip === 0}
            onClick={() => setSkip(Math.max(0, skip - PAGE_SIZE))}
            className="btn-outline-neon flex items-center gap-1 py-2 disabled:opacity-30"
          >
            <ChevronLeft className="h-4 w-4" /> Précédent
          </button>
          <span className="rounded-full border border-white/10 px-4 py-2 text-sm text-white/50">
            Page {currentPage} / {totalPages}
          </span>
          <button
            disabled={skip + PAGE_SIZE >= total}
            onClick={() => setSkip(skip + PAGE_SIZE)}
            className="btn-outline-neon flex items-center gap-1 py-2 disabled:opacity-30"
          >
            Suivant <ChevronRight className="h-4 w-4" />
          </button>
        </div>
      )}

      <AnimatePresence>
        {detailItem && (
          <DetailModal item={detailItem} onClose={() => setDetailItem(null)} />
        )}
        {deleteItem && (
          <DeleteConfirmModal
            filename={deleteItem.filename}
            deleting={deleting}
            onCancel={() => setDeleteItem(null)}
            onConfirm={confirmDelete}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
