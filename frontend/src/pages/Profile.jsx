import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Calendar,
  Camera,
  Film,
  Mail,
  Settings,
  Shield,
  Sparkles,
  User,
} from "lucide-react";
import toast from "react-hot-toast";
import { authAPI } from "../services/api";
import useAuthStore from "../context/authStore";

export default function Profile() {
  const storeUser = useAuthStore((s) => s.user);
  const updateUser = useAuthStore((s) => s.updateUser);
  const [user, setUser] = useState(storeUser);
  const [loading, setLoading] = useState(true);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  useEffect(() => {
    authAPI
      .me()
      .then(({ data }) => {
        setUser(data);
        updateUser(data);
      })
      .catch(console.error)
      .finally(() => setLoading(false));
  }, [updateUser]);

  useEffect(() => {
    let url = null;
    if (!user?.avatar_url) {
      setAvatarUrl(null);
      return undefined;
    }
    authAPI
      .avatarBlob()
      .then((blob) => {
        url = URL.createObjectURL(blob);
        setAvatarUrl(url);
      })
      .catch(() => setAvatarUrl(null));
    return () => {
      if (url) URL.revokeObjectURL(url);
    };
  }, [user?.avatar_url]);

  const handleAvatarChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      toast.error("Choisissez une image (JPG, PNG, WEBP)");
      return;
    }
    setUploading(true);
    try {
      const { data } = await authAPI.uploadAvatar(file);
      setUser(data);
      updateUser(data);
      toast.success("Photo de profil mise à jour");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setUploading(false);
      e.target.value = "";
    }
  };

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyber-cyan border-t-transparent" />
      </div>
    );
  }

  const initial = user?.first_name?.[0]?.toUpperCase() || "U";
  const fullName = `${user?.first_name ?? ""} ${user?.last_name ?? ""}`.trim();
  const memberSince = user?.created_at
    ? new Date(user.created_at).toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "—";
  const birthDate = user?.birth_date
    ? new Date(user.birth_date).toLocaleDateString("fr-FR")
    : "—";
  const analyses = user?.total_analyses ?? 0;

  const infoCards = [
    { icon: User, label: "Prénom", value: user?.first_name, color: "cyan" },
    { icon: User, label: "Nom", value: user?.last_name, color: "purple" },
    { icon: Mail, label: "Email", value: user?.email, color: "pink", wide: true },
    { icon: Calendar, label: "Naissance", value: birthDate, color: "cyan" },
    { icon: Calendar, label: "Membre depuis", value: memberSince, color: "purple" },
    { icon: Film, label: "Analyses", value: String(analyses), color: "green" },
  ];

  const colorMap = {
    cyan: "from-cyber-cyan/20 border-cyber-cyan/30 text-cyber-cyan",
    purple: "from-cyber-purple/20 border-cyber-purple/30 text-cyber-purple",
    pink: "from-cyber-pink/20 border-cyber-pink/30 text-cyber-pink",
    green: "from-cyber-green/20 border-cyber-green/30 text-cyber-green",
  };

  return (
    <div className="mx-auto max-w-5xl space-y-8">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyber-cyan/80">
          Espace personnel
        </p>
        <h1 className="font-display text-3xl font-bold">Mon profil</h1>
      </motion.div>

      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        className="relative overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-cyber-surface via-[#0a0a18] to-cyber-bg p-6 sm:p-8"
      >
        <div className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-cyber-cyan/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-16 left-10 h-48 w-48 rounded-full bg-cyber-purple/10 blur-3xl" />

        <div className="relative flex flex-col gap-8 lg:flex-row lg:items-center">
          <div className="relative shrink-0">
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="group relative h-32 w-32 overflow-hidden rounded-2xl border-2 border-cyber-cyan/40 shadow-[0_0_40px_rgba(0,240,255,0.2)]"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-cyber-cyan via-cyber-purple to-cyber-pink font-display text-5xl font-black text-cyber-bg">
                  {initial}
                </div>
              )}
              <span className="absolute inset-0 flex items-center justify-center bg-black/60 opacity-0 transition group-hover:opacity-100">
                <Camera className="h-8 w-8" />
              </span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="hidden"
              onChange={handleAvatarChange}
            />
            <span className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full border-2 border-cyber-bg bg-cyber-green">
              <Shield className="h-4 w-4 text-cyber-bg" />
            </span>
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <Sparkles className="h-4 w-4 text-cyber-yellow" />
              <span className="rounded-full border border-cyber-green/40 bg-cyber-green/10 px-3 py-0.5 text-xs font-semibold text-cyber-green">
                Compte vérifié
              </span>
            </div>
            <h2 className="mt-2 font-display text-2xl font-bold sm:text-3xl">
              {fullName || "Utilisateur"}
            </h2>
            <p className="mt-1 text-white/55">{user?.email}</p>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              disabled={uploading}
              className="mt-4 text-sm text-cyber-cyan hover:underline"
            >
              {uploading ? "Envoi en cours…" : "Changer la photo de profil"}
            </button>
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-3 sm:grid-cols-1">
            <div className="rounded-2xl border border-cyber-cyan/25 bg-cyber-cyan/5 px-6 py-4 text-center">
              <p className="font-display text-4xl font-black text-cyber-cyan">{analyses}</p>
              <p className="text-[10px] uppercase tracking-widest text-white/40">Analyses</p>
            </div>
            <Link
              to="/app/settings"
              className="flex items-center justify-center gap-2 rounded-2xl border border-white/10 bg-white/5 px-4 py-4 text-sm text-white/70 transition hover:border-cyber-purple/40 hover:text-white"
            >
              <Settings className="h-4 w-4" />
              Paramètres
            </Link>
          </div>
        </div>
      </motion.div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {infoCards.map((card, i) => (
          <motion.div
            key={card.label}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`rounded-2xl border bg-gradient-to-br p-5 ${colorMap[card.color]} ${
              card.wide ? "sm:col-span-2 lg:col-span-3" : ""
            }`}
          >
            <card.icon className="mb-3 h-5 w-5 opacity-80" />
            <p className="text-[10px] font-bold uppercase tracking-widest opacity-60">
              {card.label}
            </p>
            <p className="mt-1 truncate text-lg font-semibold text-white">{card.value ?? "—"}</p>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
