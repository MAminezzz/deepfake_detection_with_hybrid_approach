import { useEffect, useRef, useState } from "react";
import { Link, NavLink, Outlet, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import {
  BarChart3,
  Bell,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  Scan,
  Settings,
  User,
  X,
} from "lucide-react";
import AppLogo from "./AppLogo";
import { authAPI } from "../services/api";
import useAuthStore from "../context/authStore";
import useNotificationStore from "../context/notificationStore";

const navItems = [
  { to: "/app/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/app/analyze", label: "Analyser", icon: Scan },
  { to: "/app/history", label: "Historique", icon: History },
  { to: "/app/statistics", label: "Statistiques", icon: BarChart3 },
  { to: "/app/profile", label: "Profil", icon: User },
  { to: "/app/settings", label: "Paramètres", icon: Settings },
];

function UserAvatar({ user, avatarUrl, size = "md" }) {
  const initial = user?.first_name?.[0]?.toUpperCase() || "U";
  const sz = size === "sm" ? "h-9 w-9 text-sm" : "h-10 w-10 text-base";

  if (avatarUrl) {
    return (
      <img
        src={avatarUrl}
        alt=""
        className={`${sz} shrink-0 rounded-full object-cover ring-2 ring-cyber-cyan/30`}
      />
    );
  }

  return (
    <div
      className={`${sz} flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-cyber-cyan to-cyber-purple font-display font-bold text-cyber-bg`}
    >
      {initial}
    </div>
  );
}

function SidebarContent({ onNavigate, avatarUrl }) {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate("/login");
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <Link to="/app/dashboard" onClick={onNavigate} className="block shrink-0 px-5 py-5">
        <AppLogo to={null} size="md" />
      </Link>

      <nav className="min-h-0 flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            onClick={onNavigate}
            className={({ isActive }) =>
              `relative flex items-center gap-3 rounded-xl px-4 py-2.5 text-sm transition-colors ${
                isActive ? "text-cyber-cyan" : "text-white/50 hover:bg-white/5 hover:text-white"
              }`
            }
          >
            {({ isActive }) => (
              <>
                {isActive && (
                  <motion.div
                    layoutId="nav-active"
                    className="absolute inset-0 rounded-xl border border-cyber-cyan/30 bg-cyber-cyan/5"
                    transition={{ type: "spring", bounce: 0.2, duration: 0.5 }}
                  />
                )}
                <Icon className="relative z-10 h-5 w-5 shrink-0" />
                <span className="relative z-10">{label}</span>
              </>
            )}
          </NavLink>
        ))}
      </nav>

      <div className="shrink-0 border-t border-white/5 p-4">
        <div className="flex items-center gap-3 rounded-xl border border-white/5 bg-black/20 p-3">
          <UserAvatar user={user} avatarUrl={avatarUrl} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">
              {user?.first_name} {user?.last_name}
            </p>
            <p className="truncate text-xs text-white/40">{user?.email}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl border border-white/10 py-2 text-sm text-white/60 transition hover:border-cyber-pink/40 hover:text-cyber-pink"
        >
          <LogOut className="h-4 w-4" />
          Déconnexion
        </button>
      </div>
    </div>
  );
}

export default function DashboardLayout() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState(null);
  const notifRef = useRef(null);

  const user = useAuthStore((s) => s.user);
  const userId = user?.id;
  const notifications = useNotificationStore((s) =>
    userId ? s.byUser[userId] : undefined
  );
  const unread = useNotificationStore((s) => {
    if (!userId) return 0;
    const list = s.byUser[userId];
    if (!list?.length) return 0;
    return list.filter((n) => !n.read).length;
  });
  const markAllRead = useNotificationStore((s) => s.markAllRead);
  const notifList = notifications ?? [];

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

  useEffect(() => {
    const onDoc = (e) => {
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  return (
    <div className="min-h-screen bg-cyber-bg">
      {/* Sidebar desktop — fixe, toujours visible */}
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-64 flex-col border-r border-white/5 bg-cyber-surface/95 backdrop-blur-md lg:flex">
        <SidebarContent avatarUrl={avatarUrl} />
      </aside>

      <AnimatePresence>
        {mobileOpen && (
          <>
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setMobileOpen(false)}
              className="fixed inset-0 z-40 bg-black/60 lg:hidden"
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ type: "spring", damping: 25 }}
              className="fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-white/5 bg-cyber-surface lg:hidden"
            >
              <button
                type="button"
                onClick={() => setMobileOpen(false)}
                className="absolute right-3 top-4 z-10 text-white/50 hover:text-white"
              >
                <X className="h-6 w-6" />
              </button>
              <SidebarContent onNavigate={() => setMobileOpen(false)} avatarUrl={avatarUrl} />
            </motion.aside>
          </>
        )}
      </AnimatePresence>

      {/* Zone principale — décalée pour la sidebar fixe */}
      <div className="flex min-h-screen flex-col lg:pl-64">
        <header className="sticky top-0 z-30 flex shrink-0 items-center gap-4 border-b border-white/5 bg-cyber-bg/90 px-4 py-3 backdrop-blur-xl lg:px-8">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="rounded-lg p-2 text-white/60 hover:bg-white/5 lg:hidden"
          >
            <Menu className="h-6 w-6" />
          </button>
          <div className="flex-1" />
          <div className="relative flex items-center gap-3" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((o) => !o);
                if (userId && unread > 0) markAllRead(userId);
              }}
              className="relative rounded-xl border border-white/5 p-2 text-white/50 transition hover:border-cyber-cyan/30 hover:text-cyber-cyan"
            >
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute right-1 top-1 flex h-2 w-2">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyber-pink opacity-75" />
                  <span className="relative inline-flex h-2 w-2 rounded-full bg-cyber-pink" />
                </span>
              )}
            </button>

            <AnimatePresence>
              {notifOpen && (
                <motion.div
                  initial={{ opacity: 0, y: 8, scale: 0.96 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: 8, scale: 0.96 }}
                  className="absolute right-0 top-full z-50 mt-2 w-80 overflow-hidden rounded-xl border border-white/10 bg-cyber-surface shadow-2xl"
                >
                  <div className="border-b border-white/10 px-4 py-3">
                    <p className="font-display text-sm font-semibold">Notifications</p>
                  </div>
                  <div className="max-h-72 overflow-y-auto">
                    {notifList.length === 0 ? (
                      <p className="px-4 py-8 text-center text-sm text-white/40">
                        Aucune notification
                      </p>
                    ) : (
                      notifList.map((n) => (
                        <div
                          key={n.id}
                          className={`border-b border-white/5 px-4 py-3 text-sm ${
                            !n.read ? "bg-cyber-cyan/5" : ""
                          }`}
                        >
                          <p className="font-medium text-white/90">{n.title}</p>
                          {n.body && (
                            <p className="mt-0.5 text-xs text-white/50">{n.body}</p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>

            <UserAvatar user={user} avatarUrl={avatarUrl} size="sm" />
          </div>
        </header>

        <main className="flex-1 bg-[#05050f] p-4 text-white lg:p-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
