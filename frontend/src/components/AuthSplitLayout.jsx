import { Link } from "react-router-dom";
import { Shield, Sparkles, Zap } from "lucide-react";
import AppLogo from "./AppLogo";
import FaceScannerHero from "./FaceScannerHero";

const floatingItems = [
  { icon: Shield, text: "Protection anti-deepfake" },
  { icon: Zap, text: "Analyse en quelques secondes" },
  { icon: Sparkles, text: "Résultat clair en quelques instants" },
];

export default function AuthSplitLayout({
  children,
  title,
  subtitle,
  variant = "login",
}) {
  const isRegister = variant === "register";

  const headline = isRegister ? (
    <>
      REJOIGNEZ
      <br />
      <span className="text-gradient">LA LUTTE</span>
      <br />
      CONTRE LE FAKE.
    </>
  ) : (
    <>
      BIENVENUE
      <br />
      <span className="text-gradient">DANS</span>
      <br />
      ZEROFAKE.
    </>
  );

  const visualOverlay = (
    <div className="relative z-20 flex h-full min-h-[38vh] flex-col justify-between p-6 sm:p-10 lg:min-h-screen lg:p-10 xl:p-14">
      <div>
        <AppLogo to="/" size="lg" className="drop-shadow-lg" />
        <h2 className="mt-8 font-display text-2xl font-black leading-tight sm:text-3xl xl:text-4xl">
          {headline}
        </h2>
        <p className="mt-3 max-w-md text-sm text-white/70 sm:text-base">{subtitle}</p>
      </div>

      <ul className="mt-8 hidden space-y-3 sm:block lg:mt-0">
        {floatingItems.map((item) => (
          <li key={item.text} className="flex items-center gap-3 text-sm text-white/80">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-cyber-cyan/30 bg-black/40 backdrop-blur-sm">
              <item.icon className="h-4 w-4 text-cyber-cyan" />
            </div>
            {item.text}
          </li>
        ))}
      </ul>
    </div>
  );

  return (
    <div className="min-h-screen w-full bg-cyber-bg">
      <div className="pointer-events-none fixed inset-0 cyber-grid-bg opacity-25" />
      <div className="pointer-events-none fixed inset-0 aurora-bg" />

      <div className="relative z-10 flex min-h-screen w-full flex-col lg:flex-row">
        {/* Panneau visuel — plein écran (moitié gauche desktop, bandeau haut mobile) */}
        <section className="relative w-full lg:fixed lg:left-0 lg:top-0 lg:h-screen lg:w-1/2">
          <FaceScannerHero fill />
          <div className="pointer-events-none absolute inset-0 z-10 bg-gradient-to-b from-cyber-bg/92 via-cyber-bg/55 to-cyber-bg/88 lg:bg-gradient-to-r lg:from-cyber-bg/95 lg:via-cyber-bg/50 lg:to-cyber-bg/75" />
          {visualOverlay}
        </section>

        {/* Formulaire — moitié droite pleine hauteur */}
        <section className="relative flex min-h-0 w-full flex-1 flex-col justify-center overflow-y-auto bg-cyber-bg px-4 py-8 sm:px-10 lg:ml-[50%] lg:min-h-screen lg:w-1/2 lg:px-12 lg:py-10 xl:px-16">
          <div className="mb-6 flex items-center justify-between gap-4 lg:hidden">
            <AppLogo to="/" size="sm" />
            <div className="flex gap-3 text-xs font-medium">
              <Link
                to="/login"
                className={!isRegister ? "text-cyber-cyan" : "text-white/40 hover:text-white/70"}
              >
                Connexion
              </Link>
              <Link
                to="/register"
                className={isRegister ? "text-cyber-cyan" : "text-white/40 hover:text-white/70"}
              >
                Inscription
              </Link>
            </div>
          </div>

          <div className="mx-auto w-full max-w-lg">
            <div className="rounded-2xl border border-cyber-cyan/20 bg-[#0c0d1a]/90 p-6 shadow-[0_0_48px_rgba(0,240,255,0.08)] backdrop-blur-sm sm:p-8">
              <h1 className="font-display text-2xl font-bold text-white">{title}</h1>
              <p className="mt-2 text-sm text-white/50 lg:hidden">{subtitle}</p>
              <div className="mt-6">{children}</div>
            </div>

            <p className="mt-6 text-center text-xs text-white/30">
              <Link to="/" className="hover:text-cyber-cyan">
                ← Retour à l&apos;accueil
              </Link>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
