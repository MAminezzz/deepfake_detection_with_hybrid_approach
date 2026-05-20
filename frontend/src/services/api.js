import axios from "axios";
import useAuthStore from "../context/authStore";

const api = axios.create({
  baseURL: "/api",
  timeout: 300000,
});

let refreshPromise = null;

api.interceptors.request.use((config) => {
  const token = useAuthStore.getState().accessToken;
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  async (error) => {
    const original = error.config;
    const status = error.response?.status;

    if (
      status === 401 &&
      original &&
      !original._retry &&
      !String(original.url || "").includes("/auth/refresh") &&
      !String(original.url || "").includes("/auth/login")
    ) {
      const { refreshToken, logout, setAccessToken } = useAuthStore.getState();
      if (refreshToken) {
        original._retry = true;
        try {
          if (!refreshPromise) {
            refreshPromise = axios
              .post("/api/auth/refresh", { refresh_token: refreshToken })
              .finally(() => {
                refreshPromise = null;
              });
          }
          const { data } = await refreshPromise;
          setAccessToken(data.access_token);
          original.headers.Authorization = `Bearer ${data.access_token}`;
          return api(original);
        } catch {
          logout();
          const path = window.location.pathname;
          if (!path.startsWith("/login") && !path.startsWith("/register") && path !== "/") {
            window.location.href = "/login";
          }
          return Promise.reject(error);
        }
      } else {
        logout();
        const path = window.location.pathname;
        if (!path.startsWith("/login") && !path.startsWith("/register") && path !== "/") {
          window.location.href = "/login";
        }
        return Promise.reject(error);
      }
    }

    const detail = error.response?.data?.detail;

    let message =
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((d) => d.msg || d).join(", ")
          : error.message;

    if (!error.response) {
      message =
        "Impossible de joindre le serveur. Vérifiez que le backend tourne (python -m app.main) et que le frontend utilise npm run dev.";
      return Promise.reject(new Error(message));
    } else if (status === 401) {
      message =
        typeof detail === "string" && detail !== "Invalid or expired token"
          ? detail
          : "Session expirée — reconnectez-vous";
    } else if (status === 400 && typeof detail === "string") {
      message = detail;
    } else if (status === 422) {
      message =
        typeof detail === "string"
          ? detail
          : "Données invalides — vérifiez le formulaire";
    } else if (status === 500 || status === 502 || status === 503) {
      message =
        typeof detail === "string" &&
        detail &&
        !detail.toLowerCase().includes("internal server error")
          ? detail
          : "Serveur indisponible — vérifiez que le backend tourne sur le port 8000 (python -m app.main).";
    }

    return Promise.reject(new Error(message));
  }
);

export async function fetchBlobWithAuth(url) {
  const token = useAuthStore.getState().accessToken;
  const res = await fetch(url, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!res.ok) {
    let msg = "Fichier inaccessible";
    try {
      const body = await res.json();
      if (typeof body.detail === "string") msg = body.detail;
    } catch {
      if (res.status === 404) msg = "Fichier introuvable (404)";
    }
    throw new Error(msg);
  }
  return res.blob();
}

export const authAPI = {
  register: (data) => api.post("/auth/register", data),
  login: (data) => api.post("/auth/login", data),
  me: () => api.get("/auth/me"),
  logout: () => api.post("/auth/logout"),
  forgotPassword: (email) => api.post("/auth/forgot-password", { email }),
  verifyResetCode: (data) => api.post("/auth/verify-reset-code", data),
  resetPassword: (data) => api.post("/auth/reset-password", data),
  changePassword: (data) => api.post("/auth/change-password", data),
  uploadAvatar: (file) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post("/auth/avatar", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });
  },
  avatarBlob: () => fetchBlobWithAuth("/api/auth/me/avatar"),
};

export const detectionAPI = {
  analyze: (file, onUploadProgress) => {
    const formData = new FormData();
    formData.append("file", file);
    return api.post("/detection/analyze", formData, {
      headers: { "Content-Type": "multipart/form-data" },
      onUploadProgress,
    });
  },
  history: (params) => api.get("/detection/history", { params }),
  result: (id) => api.get(`/detection/result/${id}`),
  videoBlob: (id) => fetchBlobWithAuth(`/api/detection/result/${id}/video`),
  delete: (id) => api.delete(`/detection/result/${id}`),
};

export const dashboardAPI = {
  stats: () => api.get("/dashboard/stats"),
  timeline: (days = 7) => api.get("/dashboard/timeline", { params: { days } }),
};

export default api;
