import { Link, useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import useAuthStore from "../context/authStore";
import {
  Brain,
  Eye,
  Shield,
  Zap,
  Upload,
  Scan,
  CheckCircle2,
} from "lucide-react";
import AppLogo from "../components/AppLogo";
import FaceScannerHero from "../components/FaceScannerHero";

const features = [
  {
    icon: Brain,
    title: "IA Hybride",
    desc: "Notre moteur combine rapidité et précision pour des analyses fiables en conditions réelles.",
    color: "cyan",
  },
  {
    icon: Zap,
    title: "Ultra-rapide",
    desc: "Résultats en quelques secondes grâce à un pipeline optimisé et un cache intelligent.",
    color: "purple",
  },
  {
    icon: Shield,
    title: "Haute Précision",
    desc: "Entraînée sur des milliers d'échantillons pour minimiser les faux positifs et négatifs.",
    color: "pink",
  },
  {
    icon: Eye,
    title: "Vision faciale avancée",
    desc: "Analyse intelligente de chaque portrait pour un verdict fiable et rapide.",
    color: "green",
  },
];

const steps = [
  { icon: Upload, num: "01", title: "Uploadez votre vidéo", desc: "Glissez-déposez ou sélectionnez un fichier vidéo (MP4, AVI, MOV…)" },
  { icon: Scan, num: "02", title: "Notre IA analyse", desc: "Votre vidéo est examinée en profondeur par notre technologie anti-deepfake" },
  { icon: CheckCircle2, num: "03", title: "Verdict instantané", desc: "Obtenez un résultat clair : authentique ou deepfake, avec un score de confiance" },
];

const stats = [
  { value: "99%", label: "Précision cible" },
  { value: "<30s", label: "Temps d'analyse" },
  { value: "100MB", label: "Taille max" },
];

const iconColors = {
  cyan: "text-cyber-cyan",
  purple: "text-cyber-purple",
  pink: "text-cyber-pink",
  green: "text-cyber-green",
};

export default function Welcome() {
  const navigate = useNavigate();
  const logout = useAuthStore((s) => s.logout);

  const goToLogin = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="relative min-h-screen overflow-hidden bg-cyber-bg">
      <div className="pointer-events-none fixed inset-0 cyber-grid-bg opacity-40" />
      <div className="pointer-events-none fixed inset-0 aurora-bg" />
      <motion.div className="pointer-events-none fixed -left-32 top-20 h-96 w-96 rounded-full bg-cyber-cyan/10 blur-[100px] animate-float" />
      <motion.div className="pointer-events-none fixed right-0 top-1/3 h-80 w-80 rounded-full bg-cyber-purple/15 blur-[100px] animate-float" style={{ animationDelay: "2s" }} />
      <motion.div className="pointer-events-none fixed bottom-20 left-1/3 h-72 w-72 rounded-full bg-cyber-pink/10 blur-[100px] animate-float" style={{ animationDelay: "4s" }} />

      <nav className="relative z-50 flex items-center justify-between px-6 py-5 lg:px-12">
        <AppLogo to="/" size="md" />
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goToLogin}
            className="btn-outline-neon hidden sm:inline-flex text-sm py-2 px-4"
          >
            Connexion
          </button>
          <Link to="/register" className="btn-neon text-sm py-2 px-5">
            S'inscrire
          </Link>
        </div>
      </nav>

      <section className="relative z-10 mx-auto grid max-w-7xl items-center gap-12 px-6 py-16 lg:grid-cols-2 lg:px-12 lg:py-24">
        <motion.div
          initial={{ opacity: 0, x: -40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.8 }}
        >
          <span className="badge-neon mb-6">Powered by Hybrid AI Detection</span>
          <h1 className="font-display text-5xl font-black leading-none tracking-tight sm:text-6xl lg:text-7xl">
            ZERO
            <br />
            <span className="text-gradient" data-text="TOLERANCE">TOLERANCE</span>
            <br />
            FOR FAKE.
          </h1>
          <p className="mt-6 max-w-lg text-lg text-white/60 leading-relaxed">
            Détectez les deepfakes vidéo avec une IA entraînée maison. Analyse frame par frame,
            haute précision, résultats en quelques secondes.
          </p>
          <div className="mt-8 flex flex-wrap gap-4">
            <Link to="/register" className="btn-neon">Commencer gratuitement</Link>
            <button type="button" onClick={goToLogin} className="btn-outline-neon">
              Se connecter
            </button>
          </div>
          <div className="mt-10 flex flex-wrap gap-8">
            {stats.map((s, i) => (
              <motion.div
                key={s.label}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.5 + i * 0.1 }}
              >
                <p className="font-display text-2xl font-bold text-cyber-cyan">{s.value}</p>
                <p className="text-sm text-white/40">{s.label}</p>
              </motion.div>
            ))}
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, scale: 0.9 }}
          animate={{ opacity: 1, scale: 1 }}
          transition={{ duration: 0.8, delay: 0.2 }}
          className="cyber-card flex items-center justify-center p-6 sm:p-8"
        >
          <FaceScannerHero />
        </motion.div>
      </section>

      <section className="relative z-10 mx-auto max-w-7xl px-6 py-24 lg:px-12">
        <motion.h2
          initial={{ opacity: 0 }}
          whileInView={{ opacity: 1 }}
          viewport={{ once: true }}
          className="mb-12 text-center font-display text-3xl font-bold"
        >
          Pourquoi <span className="text-gradient">ZEROFAKE</span> ?
        </motion.h2>
        <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {features.map((f, i) => (
            <motion.div
              key={f.title}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.1 }}
              whileHover={{ y: -8 }}
              className="cyber-card group p-6 transition-shadow hover:shadow-[0_0_30px_rgba(0,240,255,0.15)]"
            >
              <f.icon className={`mb-4 h-10 w-10 ${iconColors[f.color]}`} />
              <h3 className="font-display text-lg font-semibold">{f.title}</h3>
              <p className="mt-2 text-sm text-white/50">{f.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-7xl px-6 py-24 lg:px-12">
        <h2 className="mb-16 text-center font-display text-3xl font-bold">
          Comment ça <span className="text-gradient">marche</span> ?
        </h2>
        <div className="grid gap-8 md:grid-cols-3">
          {steps.map((s, i) => (
            <motion.div
              key={s.num}
              initial={{ opacity: 0, y: 30 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true }}
              transition={{ delay: i * 0.15 }}
              className="cyber-card relative p-8 text-center"
            >
              <span className="font-display text-4xl font-black text-cyber-cyan/20">{s.num}</span>
              <s.icon className="mx-auto mt-4 mb-4 h-12 w-12 text-cyber-purple" />
              <h3 className="font-display text-xl font-semibold">{s.title}</h3>
              <p className="mt-3 text-sm text-white/50">{s.desc}</p>
            </motion.div>
          ))}
        </div>
      </section>

      <section className="relative z-10 mx-auto max-w-4xl px-6 pb-24 lg:px-12">
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          whileInView={{ opacity: 1, scale: 1 }}
          viewport={{ once: true }}
          className="cyber-card cyber-grid-bg relative overflow-hidden p-12 text-center"
        >
          <div className="scan-line" />
          <h2 className="font-display text-3xl font-bold">Prêt à démasquer les deepfakes ?</h2>
          <p className="mt-4 text-white/50">Rejoignez ZEROFAKE gratuitement et protégez-vous dès maintenant.</p>
          <Link to="/register" className="btn-neon mt-8 inline-flex">Créer mon compte</Link>
        </motion.div>
      </section>

      <footer className="relative z-10 border-t border-white/5 px-6 py-8 text-center text-sm text-white/40">
        <p>© 2026 ZEROFAKE — Zero Tolerance for Fake.</p>
        <p className="mt-2">React · FastAPI · PyTorch · MongoDB · Redis</p>
      </footer>
    </div>
  );
}
