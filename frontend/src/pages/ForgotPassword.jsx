import { useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import toast from "react-hot-toast";
import AppLogo from "../components/AppLogo";
import { authAPI } from "../services/api";

const STEPS = ["email", "code", "reset"];

function AuthShell({ children }) {
  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-cyber-bg px-4 py-12">
      <div className="pointer-events-none fixed inset-0 cyber-grid-bg opacity-30" />
      <div className="pointer-events-none fixed inset-0 aurora-bg" />
      <motion.div initial={{ opacity: 0, y: 24 }} animate={{ opacity: 1, y: 0 }} className="relative z-10 w-full max-w-md">
        {children}
      </motion.div>
    </div>
  );
}

function StepIndicator({ current }) {
  const idx = STEPS.indexOf(current);
  return (
    <div className="mb-8 flex items-center justify-center gap-2">
      {STEPS.map((s, i) => (
        <div key={s} className="flex items-center gap-2">
          <div
            className={`flex h-8 w-8 items-center justify-center rounded-full font-mono text-sm font-bold ${
              i <= idx ? "bg-gradient-to-r from-cyber-cyan to-cyber-purple text-cyber-bg" : "border border-white/20 text-white/40"
            }`}
          >
            {i + 1}
          </div>
          {i < STEPS.length - 1 && <motion.div className="h-0.5 w-8 rounded" animate={{ backgroundColor: i < idx ? "#00f0ff" : "rgba(255,255,255,0.1)" }} />}
        </div>
      ))}
    </div>
  );
}

function PasswordCheck({ ok, label }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      {ok ? <Check className="h-4 w-4 text-cyber-green" /> : <X className="h-4 w-4 text-white/30" />}
      <span className={ok ? "text-cyber-green" : "text-white/40"}>{label}</span>
    </div>
  );
}

export default function ForgotPassword() {
  const navigate = useNavigate();
  const [step, setStep] = useState("email");
  const [email, setEmail] = useState("");
  const [code, setCode] = useState(["", "", "", "", "", ""]);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const inputsRef = useRef([]);

  const codeString = code.join("");
  const checks = {
    length: newPassword.length >= 8,
    upper: /[A-Z]/.test(newPassword),
    digit: /\d/.test(newPassword),
  };
  const resetValid =
    checks.length && checks.upper && checks.digit && newPassword === confirmPassword && confirmPassword.length > 0;

  const handleCodeChange = (index, value) => {
    if (!/^\d?$/.test(value)) return;
    const next = [...code];
    next[index] = value;
    setCode(next);
    if (value && index < 5) inputsRef.current[index + 1]?.focus();
  };

  const handleCodeKeyDown = (index, e) => {
    if (e.key === "Backspace" && !code[index] && index > 0) inputsRef.current[index - 1]?.focus();
  };

  const sendCode = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await authAPI.forgotPassword(email);
      toast.success("Code envoyé par email 📧");
      setStep("code");
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyCode = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await authAPI.verifyResetCode({ email, code: codeString });
      setStep("reset");
    } catch (err) {
      toast.error(err.message || "Code invalide ou expiré");
    } finally {
      setLoading(false);
    }
  };

  const resetPassword = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      await authAPI.resetPassword({
        email,
        code: codeString,
        new_password: newPassword,
        confirm_new_password: confirmPassword,
      });
      toast.success("Mot de passe modifié avec succès ✅");
      navigate("/login");
    } catch (err) {
      toast.error(err.message || "Code invalide ou expiré");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell>
      <div className="cyber-card relative overflow-hidden p-8">
        <div className="scan-line" />
        <div className="mb-4 text-center">
          <div className="mx-auto mb-4 flex justify-center">
            <AppLogo to={null} size="md" showText={false} />
          </div>
          <h1 className="font-display text-xl font-bold">Réinitialisation</h1>
        </div>
        <StepIndicator current={step} />

        {step === "email" && (
          <form onSubmit={sendCode} className="space-y-5">
            <div>
              <label className="mb-2 block text-sm text-white/60">Email</label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} className="input-cyber" />
            </div>
            <button type="submit" disabled={loading} className="btn-neon w-full">
              {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Envoyer le code"}
            </button>
          </form>
        )}

        {step === "code" && (
          <form onSubmit={verifyCode} className="space-y-5">
            <p className="text-center text-sm text-white/50">Entrez le code à 6 chiffres reçu par email</p>
            <div className="flex justify-center gap-2">
              {code.map((digit, i) => (
                <input
                  key={i}
                  ref={(el) => (inputsRef.current[i] = el)}
                  type="text"
                  inputMode="numeric"
                  maxLength={1}
                  value={digit}
                  onChange={(e) => handleCodeChange(i, e.target.value)}
                  onKeyDown={(e) => handleCodeKeyDown(i, e)}
                  className="input-cyber h-14 w-11 text-center font-mono text-xl"
                />
              ))}
            </div>
            <button type="submit" disabled={loading || codeString.length !== 6} className="btn-neon w-full disabled:opacity-40">
              {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Vérifier le code"}
            </button>
          </form>
        )}

        {step === "reset" && (
          <form onSubmit={resetPassword} className="space-y-4">
            <div>
              <label className="mb-1 block text-sm text-white/60">Nouveau mot de passe</label>
              <div className="relative">
                <input
                  type={showPassword ? "text" : "password"}
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="input-cyber pr-12"
                />
                <button type="button" onClick={() => setShowPassword(!showPassword)} className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40">
                  {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
                </button>
              </div>
              <div className="mt-2 space-y-1">
                <PasswordCheck ok={checks.length} label="8+ caractères" />
                <PasswordCheck ok={checks.upper} label="Au moins 1 majuscule" />
                <PasswordCheck ok={checks.digit} label="Au moins 1 chiffre" />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-sm text-white/60">Confirmation</label>
              <input type="password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} className="input-cyber" />
            </div>
            <button type="submit" disabled={!resetValid || loading} className="btn-neon w-full disabled:opacity-40">
              {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Réinitialiser le mot de passe"}
            </button>
          </form>
        )}

        <Link to="/login" className="mt-6 block text-center text-sm text-cyber-cyan hover:underline">
          Retour à la connexion
        </Link>
      </div>
    </AuthShell>
  );
}
