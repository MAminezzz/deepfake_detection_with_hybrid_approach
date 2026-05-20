import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion, AnimatePresence } from "framer-motion";
import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import { authAPI } from "../services/api";
import useAuthStore from "../context/authStore";
import AuthSplitLayout from "../components/AuthSplitLayout";

function PasswordCheck({ ok, label }) {
  return (
    <motion.div
      initial={{ opacity: 0, x: -10 }}
      animate={{ opacity: 1, x: 0 }}
      className="flex items-center gap-2 text-sm"
    >
      {ok ? <Check className="h-4 w-4 text-cyber-green" /> : <X className="h-4 w-4 text-white/30" />}
      <span className={ok ? "text-cyber-green" : "text-white/40"}>{label}</span>
    </motion.div>
  );
}

export default function Register() {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);

  useEffect(() => {
    logout();
  }, [logout]);
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    birth_date: "",
    email: "",
    password: "",
    confirm_password: "",
  });
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const checks = useMemo(
    () => ({
      length: form.password.length >= 8,
      upper: /[A-Z]/.test(form.password),
      digit: /\d/.test(form.password),
    }),
    [form.password]
  );

  const passwordsMatch =
    form.password === form.confirm_password && form.confirm_password.length > 0;
  const allChecksOk = checks.length && checks.upper && checks.digit;
  const isValid =
    form.first_name &&
    form.last_name &&
    form.birth_date &&
    form.email &&
    allChecksOk &&
    passwordsMatch;

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isValid) return;
    setLoading(true);
    try {
      await authAPI.register(form);
      toast.success("Compte créé ! Connectez-vous avec votre email et mot de passe.");
      navigate("/login", { state: { email: form.email, fromRegister: true } });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      variant="register"
      title="Créer un compte"
      subtitle="Rejoignez ZEROFAKE et analysez vos vidéos en toute confiance."
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-sm text-white/60">Prénom *</label>
            <input
              required
              value={form.first_name}
              onChange={update("first_name")}
              className="input-cyber"
            />
          </div>
          <div>
            <label className="mb-1 block text-sm text-white/60">Nom *</label>
            <input
              required
              value={form.last_name}
              onChange={update("last_name")}
              className="input-cyber"
            />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm text-white/60">Date de naissance *</label>
          <input
            type="date"
            required
            value={form.birth_date}
            onChange={update("birth_date")}
            className="input-cyber"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-white/60">Email *</label>
          <input
            type="email"
            required
            value={form.email}
            onChange={update("email")}
            className="input-cyber"
          />
        </div>
        <div>
          <label className="mb-1 block text-sm text-white/60">Mot de passe *</label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              value={form.password}
              onChange={update("password")}
              className="input-cyber pr-12"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40"
            >
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
          <div className="mt-3 space-y-1">
            <PasswordCheck ok={checks.length} label="8+ caractères" />
            <PasswordCheck ok={checks.upper} label="Au moins 1 majuscule" />
            <PasswordCheck ok={checks.digit} label="Au moins 1 chiffre" />
          </div>
        </div>
        <div>
          <label className="mb-1 block text-sm text-white/60">Confirmation *</label>
          <input
            type="password"
            required
            value={form.confirm_password}
            onChange={update("confirm_password")}
            className="input-cyber"
          />
          <AnimatePresence>
            {form.confirm_password && (
              <motion.p
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className={`mt-2 text-sm ${passwordsMatch ? "text-cyber-green" : "text-cyber-pink"}`}
              >
                {passwordsMatch
                  ? "✓ Les mots de passe correspondent"
                  : "✗ Les mots de passe ne correspondent pas"}
              </motion.p>
            )}
          </AnimatePresence>
        </div>
        <button
          type="submit"
          disabled={!isValid || loading}
          className="btn-neon w-full disabled:cursor-not-allowed disabled:opacity-40"
        >
          {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Créer mon compte"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-white/50">
        Déjà inscrit ?{" "}
        <Link to="/login" className="text-cyber-cyan hover:underline">
          Se connecter
        </Link>
      </p>
    </AuthSplitLayout>
  );
}
