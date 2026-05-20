import { useState } from "react";
import { motion } from "framer-motion";
import {
  Bell,
  Calendar,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Mail,
  Shield,
  User,
} from "lucide-react";
import toast from "react-hot-toast";
import { authAPI } from "../services/api";
import useAuthStore from "../context/authStore";

function Toggle({ enabled, onChange }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!enabled)}
      className={`relative h-7 w-12 rounded-full transition-colors ${enabled ? "bg-cyber-cyan" : "bg-white/10"}`}
    >
      <motion.div
        animate={{ x: enabled ? 22 : 2 }}
        transition={{ type: "spring", stiffness: 500, damping: 30 }}
        className="absolute top-1 h-5 w-5 rounded-full bg-white shadow"
      />
    </button>
  );
}

function PasswordField({ label, value, onChange, show, onToggle, placeholder }) {
  return (
    <div>
      <label className="mb-2 block text-xs font-semibold uppercase tracking-wider text-white/45">
        {label}
      </label>
      <div className="relative">
        <input
          type={show ? "text" : "password"}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className="input-cyber pr-12"
          autoComplete="off"
        />
        <button
          type="button"
          onClick={onToggle}
          className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-white"
        >
          {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
        </button>
      </div>
    </div>
  );
}

const TABS = [
  { id: "account", label: "Compte", icon: User },
  { id: "security", label: "Sécurité", icon: Shield },
  { id: "notifs", label: "Notifications", icon: Bell },
];

export default function Settings() {
  const user = useAuthStore((s) => s.user);
  const [tab, setTab] = useState("account");
  const [notifEmail, setNotifEmail] = useState(true);
  const [notifAnalysis, setNotifAnalysis] = useState(true);
  const [notifNews, setNotifNews] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showCurrent, setShowCurrent] = useState(false);
  const [showNew, setShowNew] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (!currentPassword || !newPassword || !confirmPassword) {
      toast.error("Remplissez tous les champs");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Les nouveaux mots de passe ne correspondent pas");
      return;
    }
    if (newPassword.length < 8) {
      toast.error("Le mot de passe doit contenir au moins 8 caractères");
      return;
    }

    setSavingPassword(true);
    try {
      const { data } = await authAPI.changePassword({
        current_password: currentPassword,
        new_password: newPassword,
        confirm_new_password: confirmPassword,
      });
      toast.success(data.message || "Mot de passe modifié");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setSavingPassword(false);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-8">
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <p className="text-xs font-semibold uppercase tracking-[0.25em] text-cyber-purple/80">
          Configuration
        </p>
        <h1 className="font-display text-3xl font-bold">Paramètres</h1>
        <p className="mt-1 text-white/50">Compte, sécurité et préférences</p>
      </motion.div>

      <div className="flex flex-wrap gap-2 rounded-2xl border border-white/10 bg-cyber-surface/40 p-2">
        {TABS.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex flex-1 items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-medium transition sm:flex-none ${
              tab === id
                ? "bg-gradient-to-r from-cyber-cyan/20 to-cyber-purple/20 text-cyber-cyan shadow-[0_0_20px_rgba(0,240,255,0.1)]"
                : "text-white/45 hover:bg-white/5 hover:text-white"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      <AnimatePresenceTab tab={tab} id="account">
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-cyber-cyan/20 bg-gradient-to-br from-cyber-surface/80 to-cyber-bg/60 p-6 md:p-8"
        >
          <h2 className="font-display text-lg font-bold">Informations du compte</h2>
          <p className="mt-1 text-sm text-white/45">Données enregistrées sur ZEROFAKE</p>
          <div className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-black/30 p-5">
              <User className="mb-2 h-5 w-5 text-cyber-cyan" />
              <p className="text-xs text-white/40">Nom complet</p>
              <p className="mt-1 text-lg font-semibold">
                {user?.first_name} {user?.last_name}
              </p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/30 p-5">
              <Mail className="mb-2 h-5 w-5 text-cyber-pink" />
              <p className="text-xs text-white/40">Email</p>
              <p className="mt-1 truncate text-lg font-semibold">{user?.email}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-black/30 p-5 sm:col-span-2">
              <Calendar className="mb-2 h-5 w-5 text-cyber-purple" />
              <p className="text-xs text-white/40">Date de naissance</p>
              <p className="mt-1 text-lg font-semibold">
                {user?.birth_date
                  ? new Date(user.birth_date).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "long",
                      year: "numeric",
                    })
                  : "—"}
              </p>
            </div>
          </div>
        </motion.section>
      </AnimatePresenceTab>

      <AnimatePresenceTab tab={tab} id="security">
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-cyber-purple/25 bg-gradient-to-br from-cyber-purple/10 via-cyber-surface/60 to-cyber-bg/50 p-6 md:p-8"
        >
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-cyber-purple/20">
              <KeyRound className="h-6 w-6 text-cyber-purple" />
            </div>
            <div>
              <h2 className="font-display text-lg font-bold">Mot de passe</h2>
              <p className="text-sm text-white/45">Enregistré directement dans MongoDB</p>
            </div>
          </div>
          <form onSubmit={handleChangePassword} className="space-y-4">
            <PasswordField
              label="Mot de passe actuel"
              value={currentPassword}
              onChange={setCurrentPassword}
              show={showCurrent}
              onToggle={() => setShowCurrent((s) => !s)}
              placeholder="••••••••"
            />
            <div className="grid gap-4 sm:grid-cols-2">
              <PasswordField
                label="Nouveau mot de passe"
                value={newPassword}
                onChange={setNewPassword}
                show={showNew}
                onToggle={() => setShowNew((s) => !s)}
                placeholder="8 car., majuscule + chiffre"
              />
              <PasswordField
                label="Confirmation"
                value={confirmPassword}
                onChange={setConfirmPassword}
                show={showConfirm}
                onToggle={() => setShowConfirm((s) => !s)}
                placeholder="Répétez le mot de passe"
              />
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              className="btn-neon flex items-center gap-2 disabled:opacity-50"
            >
              <Lock className="h-4 w-4" />
              {savingPassword ? "Enregistrement…" : "Mettre à jour le mot de passe"}
            </button>
          </form>
        </motion.section>
      </AnimatePresenceTab>

      <AnimatePresenceTab tab={tab} id="notifs">
        <motion.section
          initial={{ opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-3xl border border-cyber-pink/20 bg-cyber-surface/50 p-6 md:p-8"
        >
          <h2 className="font-display text-lg font-bold">Notifications</h2>
          <p className="mt-1 text-sm text-white/45">Préférences locales (cloche du dashboard)</p>
          <div className="mt-6 space-y-3">
            {[
              { label: "Emails de bienvenue", desc: "À l'inscription", state: notifEmail, set: setNotifEmail },
              { label: "Résultats d'analyse", desc: "Alerte après chaque scan", state: notifAnalysis, set: setNotifAnalysis },
              { label: "Actualités ZEROFAKE", desc: "Nouveautés produit", state: notifNews, set: setNotifNews },
            ].map((n) => (
              <div
                key={n.label}
                className="flex items-center justify-between rounded-2xl border border-white/10 bg-black/25 px-5 py-4"
              >
                <div>
                  <p className="font-medium">{n.label}</p>
                  <p className="text-xs text-white/40">{n.desc}</p>
                </div>
                <Toggle enabled={n.state} onChange={n.set} />
              </div>
            ))}
          </div>
        </motion.section>
      </AnimatePresenceTab>
    </div>
  );
}

function AnimatePresenceTab({ tab, id, children }) {
  if (tab !== id) return null;
  return children;
}
