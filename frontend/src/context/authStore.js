import { create } from "zustand";
import { persist } from "zustand/middleware";

const useAuthStore = create(
  persist(
    (set) => ({
      user: null,
      accessToken: null,
      refreshToken: null,
      isAuthenticated: false,
      authReady: false,

      setAuth: (payload) =>
        set({
          accessToken: payload.access_token,
          refreshToken: payload.refresh_token,
          user: payload.user,
          isAuthenticated: true,
          authReady: true,
        }),

      updateUser: (user) => set({ user }),

      setAccessToken: (accessToken) =>
        set({ accessToken, isAuthenticated: true, authReady: true }),

      logout: () =>
        set({
          user: null,
          accessToken: null,
          refreshToken: null,
          isAuthenticated: false,
          authReady: true,
        }),

      setAuthReady: (ready) => set({ authReady: ready }),
    }),
    {
      name: "zerofake_auth",
      partialize: (state) => ({
        user: state.user,
        accessToken: state.accessToken,
        refreshToken: state.refreshToken,
        isAuthenticated: state.isAuthenticated,
      }),
      onRehydrateStorage: () => (state, err) => {
        const store = useAuthStore.getState();
        if (err) {
          console.error("Erreur restauration session:", err);
          store.setAuthReady(true);
          return;
        }
        if (state?.refreshToken && state?.accessToken) {
          useAuthStore.setState({ isAuthenticated: true });
        }
        store.setAuthReady(true);
      },
    }
  )
);

export default useAuthStore;
