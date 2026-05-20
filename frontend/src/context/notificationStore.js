import { create } from "zustand";
import { persist } from "zustand/middleware";

const EMPTY_LIST = [];

const useNotificationStore = create(
  persist(
    (set, get) => ({
      byUser: {},

      add: (userId, notification) => {
        if (!userId) return;
        const entry = {
          id: `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`,
          read: false,
          createdAt: new Date().toISOString(),
          ...notification,
        };
        set((state) => ({
          byUser: {
            ...state.byUser,
            [userId]: [entry, ...(state.byUser[userId] || EMPTY_LIST)].slice(0, 30),
          },
        }));
      },

      markAllRead: (userId) =>
        set((state) => ({
          byUser: {
            ...state.byUser,
            [userId]: (state.byUser[userId] || EMPTY_LIST).map((n) => ({ ...n, read: true })),
          },
        })),

      clear: (userId) =>
        set((state) => ({
          byUser: { ...state.byUser, [userId]: EMPTY_LIST },
        })),

      forUser: (userId) => get().byUser[userId] || EMPTY_LIST,

      unreadCount: (userId) =>
        (get().byUser[userId] || EMPTY_LIST).filter((n) => !n.read).length,
    }),
    { name: "zerofake_notifications" }
  )
);

export default useNotificationStore;
