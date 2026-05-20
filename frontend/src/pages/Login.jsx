import { useEffect, useState } from "react";
import { Link, useNavigate, useLocation } from "react-router-dom";
import { Eye, EyeOff, Loader2 } from "lucide-react";
import toast from "react-hot-toast";
import { authAPI } from "../services/api";
import useAuthStore from "../context/authStore";
import AuthSplitLayout from "../components/AuthSplitLayout";

export default function Login() {
  const navigate = useNavigate();
  const location = useLocation();
  const setAuth = useAuthStore((s) => s.setAuth);
  const logout = useAuthStore((s) => s.logout);
  const [email, setEmail] = useState(location.state?.email ?? "");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (location.state?.fromRegister) {
      toast.success("Compte créé ! Connectez-vous avec votre email et mot de passe.");
    }
  }, [location.state?.fromRegister]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      logout();
      const { data } = await authAPI.login({ email, password });
      setAuth(data);
      toast.success("Connexion réussie !");
      navigate("/app/dashboard", { replace: true });
    } catch (err) {
      toast.error(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthSplitLayout
      variant="login"
      title="Connexion"
      subtitle="Détectez les deepfakes avec une IA entraînée pour protéger l'authenticité des vidéos."
    >
      <form onSubmit={handleSubmit} className="space-y-5">
        <div>
          <label className="mb-2 block text-sm text-white/60">Email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className="input-cyber"
            placeholder="vous@email.com"
            autoComplete="email"
          />
        </div>
        <div>
          <label className="mb-2 block text-sm text-white/60">Mot de passe</label>
          <div className="relative">
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="input-cyber pr-12"
              placeholder="••••••••"
              autoComplete="current-password"
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-3 top-1/2 -translate-y-1/2 text-white/40 hover:text-cyber-cyan"
            >
              {showPassword ? <EyeOff size={20} /> : <Eye size={20} />}
            </button>
          </div>
        </div>
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm text-cyber-cyan hover:underline">
            Mot de passe oublié ?
          </Link>
        </div>
        <button type="submit" disabled={loading} className="btn-neon w-full disabled:opacity-50">
          {loading ? <Loader2 className="mx-auto h-5 w-5 animate-spin" /> : "Se connecter"}
        </button>
      </form>

      <p className="mt-6 text-center text-sm text-white/50">
        Pas encore de compte ?{" "}
        <Link to="/register" className="text-cyber-cyan hover:underline">
          S&apos;inscrire
        </Link>
      </p>
    </AuthSplitLayout>
  );
}
