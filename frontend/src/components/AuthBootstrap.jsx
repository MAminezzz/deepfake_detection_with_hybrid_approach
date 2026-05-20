import { useEffect, useState } from "react";
import axios from "axios";
import useAuthStore from "../context/authStore";
import { authAPI } from "../services/api";

export default function AuthBootstrap({ children }) {
  const [ready, setReady] = useState(
    () => useAuthStore.persist?.hasHydrated?.() ?? false
  );

  useEffect(() => {
    let cancelled = false;

    const finish = () => {
      if (!cancelled) {
        useAuthStore.getState().setAuthReady(true);
        setReady(true);
      }
    };

    const run = async () => {
      if (!useAuthStore.persist.hasHydrated()) {
        await new Promise((resolve) => {
          const unsub = useAuthStore.persist.onFinishHydration(() => {
            unsub();
            resolve();
          });
        });
      }
      if (cancelled) return;

      const { refreshToken, logout, setAccessToken, updateUser } = useAuthStore.getState();

      if (refreshToken) {
        try {
          const { data } = await axios.post(
            "/api/auth/refresh",
            { refresh_token: refreshToken },
            { timeout: 8000 }
          );
          if (!cancelled) {
            setAccessToken(data.access_token);
            try {
              const me = await authAPI.me();
              if (!cancelled) updateUser(me.data);
            } catch {
              /* ignore */
            }
          }
        } catch (err) {
          if (!cancelled && err.response?.status === 401) logout();
        }
      }

      finish();
    };

    if (useAuthStore.persist.hasHydrated()) {
      run();
    } else {
      const unsub = useAuthStore.persist.onFinishHydration(() => {
        unsub();
        run();
      });
    }

    const safety = setTimeout(finish, 4000);

    return () => {
      cancelled = true;
      clearTimeout(safety);
    };
  }, []);

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#05050f]">
        <div className="h-10 w-10 animate-spin rounded-full border-2 border-cyan-400 border-t-transparent" />
        <p className="text-sm text-white/50">Chargement…</p>
      </div>
    );
  }

  return children;
}
