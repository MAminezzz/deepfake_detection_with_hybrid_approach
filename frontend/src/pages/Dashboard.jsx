import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AlertTriangle, CheckCircle, Film, Percent, Scan } from "lucide-react";
import toast from "react-hot-toast";
import { dashboardAPI } from "../services/api";
import useAuthStore from "../context/authStore";

const PIE_COLORS = ["#00ff9f", "#ff2bd6"];

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const [stats, setStats] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  useEffect(() => {
    const load = async () => {
      setLoadError(null);
      try {
        const [statsRes, timelineRes] = await Promise.all([
          dashboardAPI.stats(),
          dashboardAPI.timeline(7),
        ]);
        setStats(statsRes.data);
        setTimeline(timelineRes.data.timeline || []);
      } catch (err) {
        console.error(err);
        setLoadError(err.message || "Impossible de charger le dashboard");
        toast.error(err.message);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, []);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyber-cyan border-t-transparent" />
      </div>
    );
  }

  const kpis = [
    { label: "Analyses totales", value: stats?.total_analyses ?? 0, icon: Film, color: "text-cyber-cyan" },
    { label: "Vidéos réelles", value: stats?.total_real ?? 0, icon: CheckCircle, color: "text-cyber-green" },
    { label: "Deepfakes détectés", value: stats?.total_fake ?? 0, icon: AlertTriangle, color: "text-cyber-pink" },
    { label: "Ratio fake", value: `${stats?.fake_ratio ?? 0}%`, icon: Percent, color: "text-cyber-purple" },
  ];

  const pieData = [
    { name: "Réelles", value: stats?.total_real ?? 0 },
    { name: "Fake", value: stats?.total_fake ?? 0 },
  ].filter((d) => d.value > 0);

  const pieFallback = pieData.length === 0 ? [{ name: "Aucune", value: 1 }] : pieData;

  const chartData = timeline.map((d) => ({
    date: d.date?.slice(5) || d.date,
    real: d.real,
    fake: d.fake,
  }));

  return (
    <div className="space-y-8 text-white">
      <div>
        <h1 className="font-display text-2xl font-bold lg:text-3xl">
          Bonjour{user?.first_name ? `, ${user.first_name}` : ""}
        </h1>
        <p className="text-white/50">Vue d&apos;ensemble de vos analyses personnelles</p>
      </div>

      {loadError && (
        <div className="rounded-xl border border-cyber-yellow/30 bg-cyber-yellow/10 px-4 py-3 text-sm text-cyber-yellow">
          {loadError}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {kpis.map((kpi, i) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className="cyber-card p-5"
          >
            <div className="flex items-start justify-between">
              <div>
                <p className="text-sm text-white/50">{kpi.label}</p>
                <p className="mt-2 font-display text-3xl font-bold">{kpi.value}</p>
              </div>
              <kpi.icon className={`h-8 w-8 ${kpi.color}`} />
            </div>
          </motion.div>
        ))}
      </div>

      <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="cyber-card cyber-grid-bg relative overflow-hidden p-8">
        <div className="scan-line" />
        <div className="relative z-10 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-display text-xl font-bold">Analyser une nouvelle vidéo</h2>
            <p className="text-white/50">Détectez les deepfakes en quelques secondes</p>
          </div>
          <Link to="/app/analyze" className="btn-neon flex items-center gap-2">
            <Scan className="h-5 w-5" />
            Lancer une analyse
          </Link>
        </div>
      </motion.div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className="cyber-card p-5 lg:col-span-2">
          <h3 className="mb-4 font-display font-semibold">Activité (7 jours)</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="realGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00ff9f" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#00ff9f" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="fakeGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff2bd6" stopOpacity={0.4} />
                    <stop offset="100%" stopColor="#ff2bd6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.05)" />
                <XAxis dataKey="date" stroke="rgba(255,255,255,0.3)" fontSize={12} />
                <YAxis stroke="rgba(255,255,255,0.3)" fontSize={12} />
                <Tooltip contentStyle={{ background: "#0f1023", border: "1px solid rgba(0,240,255,0.2)" }} />
                <Area type="monotone" dataKey="real" stroke="#00ff9f" fill="url(#realGrad)" name="Réelles" />
                <Area type="monotone" dataKey="fake" stroke="#ff2bd6" fill="url(#fakeGrad)" name="Fake" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="cyber-card p-5">
          <h3 className="mb-4 font-display font-semibold">Répartition</h3>
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieFallback}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  dataKey="value"
                  label={({ name, percent }) =>
                    percent != null && !Number.isNaN(percent)
                      ? `${name} ${(percent * 100).toFixed(0)}%`
                      : name
                  }
                >
                  {pieFallback.map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={{ background: "#0f1023", border: "1px solid rgba(0,240,255,0.2)" }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      <div className="cyber-card p-5">
        <h3 className="mb-4 font-display font-semibold">Analyses récentes</h3>
        {!stats?.recent_analyses?.length ? (
          <p className="text-white/40">Aucune analyse pour le moment.</p>
        ) : (
          <div className="space-y-3">
            {stats.recent_analyses.map((item) => (
              <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-white/5 bg-cyber-surface/50 px-4 py-3">
                <div>
                  <p className="font-medium">{item.filename}</p>
                  <p className="text-xs text-white/40">
                    {new Date(item.created_at).toLocaleDateString("fr-FR", {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </p>
                </div>
                <div className="flex items-center gap-3">
                  <span
                    className={
                      item.final_verdict === "FAKE"
                        ? "badge-fake"
                        : item.final_verdict === "UNKNOWN"
                          ? "rounded-full border border-cyber-yellow/40 bg-cyber-yellow/10 px-2 py-0.5 text-xs text-cyber-yellow"
                          : "badge-real"
                    }
                  >
                    {item.final_verdict === "FAKE"
                      ? "DEEPFAKE"
                      : item.final_verdict === "UNKNOWN"
                        ? "ÉCHEC"
                        : "AUTHENTIQUE"}
                  </span>
                  <span className="font-mono text-sm text-cyber-cyan">
                    {(item.confidence_score * 100).toFixed(1)}%
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
