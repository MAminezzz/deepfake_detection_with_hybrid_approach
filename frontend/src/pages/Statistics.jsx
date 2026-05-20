import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  AlertTriangle,
  BarChart3,
  CheckCircle,
  Film,
  Percent,
  TrendingUp,
} from "lucide-react";
import { dashboardAPI } from "../services/api";

const PIE_COLORS = ["#00ff9f", "#ff2bd6", "#fbbf24"];

const tooltipStyle = {
  background: "#0a0b14",
  border: "1px solid rgba(0,240,255,0.25)",
  borderRadius: "12px",
  fontSize: "12px",
};

export default function Statistics() {
  const [stats, setStats] = useState(null);
  const [timeline, setTimeline] = useState([]);
  const [days, setDays] = useState(7);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [statsRes, timelineRes] = await Promise.all([
          dashboardAPI.stats(),
          dashboardAPI.timeline(days),
        ]);
        setStats(statsRes.data);
        setTimeline(timelineRes.data.timeline || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [days]);

  if (loading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyber-cyan border-t-transparent" />
      </div>
    );
  }

  const total = stats?.total_analyses ?? 0;
  const real = stats?.total_real ?? 0;
  const fake = stats?.total_fake ?? 0;
  const unknown = Math.max(0, total - real - fake);

  const heroStats = [
    {
      label: "Total analyses",
      value: total,
      icon: Film,
      color: "text-cyber-cyan",
      border: "border-cyber-cyan/20",
      bg: "from-cyber-cyan/10",
    },
    {
      label: "Ratio deepfake",
      value: `${stats?.fake_ratio ?? 0}%`,
      icon: Percent,
      color: "text-cyber-purple",
      border: "border-cyber-purple/20",
      bg: "from-cyber-purple/10",
    },
    {
      label: "Authentiques",
      value: real,
      icon: CheckCircle,
      color: "text-cyber-green",
      border: "border-cyber-green/20",
      bg: "from-cyber-green/10",
    },
    {
      label: "Deepfakes",
      value: fake,
      icon: AlertTriangle,
      color: "text-cyber-pink",
      border: "border-cyber-pink/20",
      bg: "from-cyber-pink/10",
    },
  ];

  const pieData = [
    { name: "Authentiques", value: real },
    { name: "Deepfakes", value: fake },
    ...(unknown > 0 ? [{ name: "Échecs", value: unknown }] : []),
  ].filter((d) => d.value > 0);

  const chartData = timeline.map((d) => ({
    date: d.date?.slice(5) || d.date,
    total: d.count,
    real: d.real,
    fake: d.fake,
  }));

  const barData = chartData.slice(-7);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }}>
          <p className="text-xs font-medium uppercase tracking-[0.2em] text-cyber-purple/80">
            Analytics
          </p>
          <h1 className="mt-1 font-display text-3xl font-bold">Statistiques</h1>
          <p className="mt-1 text-white/50">
            Tendances et répartition de vos analyses vidéo
          </p>
        </motion.div>
        <div className="flex gap-2 rounded-xl border border-white/10 bg-cyber-surface/40 p-1">
          {[7, 14, 30].map((d) => (
            <button
              key={d}
              onClick={() => setDays(d)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                days === d
                  ? "bg-cyber-cyan/20 text-cyber-cyan"
                  : "text-white/50 hover:text-white"
              }`}
            >
              {d} jours
            </button>
          ))}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {heroStats.map((s, i) => (
          <motion.div
            key={s.label}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className={`rounded-2xl border bg-gradient-to-br ${s.bg} to-transparent ${s.border} p-6`}
          >
            <s.icon className={`mb-4 h-8 w-8 ${s.color}`} />
            <p className="text-xs uppercase tracking-wider text-white/40">
              {s.label}
            </p>
            <p className="mt-1 font-display text-3xl font-bold">{s.value}</p>
          </motion.div>
        ))}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-white/5 bg-cyber-surface/30 p-6 lg:col-span-2"
        >
          <div className="mb-6 flex items-center gap-2">
            <TrendingUp className="h-5 w-5 text-cyber-cyan" />
            <h3 className="font-display text-lg font-semibold">
              Activité ({days} jours)
            </h3>
          </div>
          <div className="h-80">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={chartData}>
                <defs>
                  <linearGradient id="statReal" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#00ff9f" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#00ff9f" stopOpacity={0} />
                  </linearGradient>
                  <linearGradient id="statFake" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#ff2bd6" stopOpacity={0.45} />
                    <stop offset="100%" stopColor="#ff2bd6" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
                <XAxis dataKey="date" stroke="rgba(255,255,255,0.35)" fontSize={11} />
                <YAxis stroke="rgba(255,255,255,0.35)" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="real"
                  stroke="#00ff9f"
                  strokeWidth={2}
                  fill="url(#statReal)"
                  name="Authentiques"
                />
                <Area
                  type="monotone"
                  dataKey="fake"
                  stroke="#ff2bd6"
                  strokeWidth={2}
                  fill="url(#statFake)"
                  name="Deepfakes"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </motion.div>

        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.08 }}
          className="rounded-2xl border border-white/5 bg-cyber-surface/30 p-6"
        >
          <div className="mb-4 flex items-center gap-2">
            <BarChart3 className="h-5 w-5 text-cyber-purple" />
            <h3 className="font-display text-lg font-semibold">Verdicts</h3>
          </div>
          <div className="mx-auto h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData.length ? pieData : [{ name: "Aucune", value: 1 }]}
                  cx="50%"
                  cy="50%"
                  innerRadius={50}
                  outerRadius={80}
                  paddingAngle={3}
                  dataKey="value"
                >
                  {(pieData.length ? pieData : [{ value: 1 }]).map((_, i) => (
                    <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip contentStyle={tooltipStyle} />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 space-y-2">
            {pieData.map((d, i) => (
              <div key={d.name} className="flex items-center justify-between text-sm">
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ background: PIE_COLORS[i % PIE_COLORS.length] }}
                  />
                  {d.name}
                </span>
                <span className="font-mono text-white/70">{d.value}</span>
              </div>
            ))}
          </div>
        </motion.div>
      </div>

      {barData.length > 0 && (
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl border border-white/5 bg-cyber-surface/30 p-6"
        >
          <h3 className="mb-4 font-display text-lg font-semibold">
            Volume quotidien (aperçu)
          </h3>
          <div className="h-56">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={barData}>
                <CartesianGrid stroke="rgba(255,255,255,0.06)" strokeDasharray="4 4" />
                <XAxis dataKey="date" stroke="rgba(255,255,255,0.35)" fontSize={11} />
                <YAxis stroke="rgba(255,255,255,0.35)" fontSize={11} allowDecimals={false} />
                <Tooltip contentStyle={tooltipStyle} />
                <Bar dataKey="total" fill="#00f0ff" name="Total" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </motion.div>
      )}
    </div>
  );
}
