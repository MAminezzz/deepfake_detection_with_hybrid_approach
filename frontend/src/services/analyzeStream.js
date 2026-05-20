import useAuthStore from "../context/authStore";

function parseSSEChunk(buffer) {
  const events = [];
  const parts = buffer.split("\n\n");
  const remainder = parts.pop() || "";

  for (const part of parts) {
    const line = part
      .split("\n")
      .find((l) => l.startsWith("data: "));
    if (!line) continue;
    try {
      events.push(JSON.parse(line.slice(6)));
    } catch {
      /* fragment incomplet */
    }
  }

  return { events, remainder };
}

/**
 * Analyse vidéo avec progression temps réel (SSE via XHR).
 * - onUploadProgress : progression réelle de l'envoi réseau
 * - onEvent : événements serveur (extract, detect, predict…)
 */
export function analyzeVideoStream(file, { onUploadProgress, onEvent, onComplete, onError }) {
  return new Promise((resolve, reject) => {
    const token = useAuthStore.getState().accessToken;
    const xhr = new XMLHttpRequest();
    const formData = new FormData();
    formData.append("file", file);

    let sseBuffer = "";
    let lastLength = 0;
    let settled = false;

    const finish = (err, data) => {
      if (settled) return;
      settled = true;
      if (err) {
        onError?.(err);
        reject(err);
      } else {
        onComplete?.(data);
        resolve(data);
      }
    };

    xhr.open("POST", "/api/detection/analyze/stream");
    if (token) {
      xhr.setRequestHeader("Authorization", `Bearer ${token}`);
    }

    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable && onUploadProgress) {
        const pct = Math.round((e.loaded / e.total) * 100);
        onUploadProgress(pct, e.loaded, e.total);
        onEvent?.({
          type: "progress",
          phase: "upload",
          status: pct >= 100 ? "completed" : "running",
          label: "Téléversement vidéo",
          progress: Math.min(pct * 0.1, 10),
          phaseProgress: pct,
          message:
            pct >= 100
              ? "Envoi terminé — traitement serveur…"
              : `Envoi ${pct}% (${(e.loaded / (1024 * 1024)).toFixed(1)} Mo)`,
        });
      }
    };

    xhr.onreadystatechange = () => {
      if (xhr.readyState === XMLHttpRequest.LOADING || xhr.readyState === XMLHttpRequest.DONE) {
        const chunk = xhr.responseText.substring(lastLength);
        lastLength = xhr.responseText.length;
        if (chunk) {
          sseBuffer += chunk;
          const { events, remainder } = parseSSEChunk(sseBuffer);
          sseBuffer = remainder;
          for (const evt of events) {
            if (evt.type === "progress") {
              onEvent?.(evt);
            } else if (evt.type === "result") {
              finish(null, evt.data);
            } else if (evt.type === "error") {
              finish(new Error(evt.message || "Erreur d'analyse"));
            }
          }
        }
      }

      if (xhr.readyState === XMLHttpRequest.DONE) {
        if (xhr.status >= 200 && xhr.status < 300) {
          if (!settled) {
            finish(new Error("Analyse terminée sans résultat — réessayez"));
          }
        } else if (xhr.status === 401) {
          useAuthStore.getState().logout();
          finish(new Error("Session expirée — reconnectez-vous"));
        } else {
          let msg = "Erreur serveur lors de l'analyse";
          try {
            const body = JSON.parse(xhr.responseText);
            if (body.detail) msg = typeof body.detail === "string" ? body.detail : msg;
          } catch {
            /* ignore */
          }
          finish(new Error(msg));
        }
      }
    };

    xhr.onerror = () => {
      finish(
        new Error(
          "Connexion interrompue. Vérifiez que le backend tourne (python -m app.main) et relancez npm run dev."
        )
      );
    };

    xhr.ontimeout = () => {
      finish(new Error("Délai dépassé — la vidéo est peut-être trop longue à analyser."));
    };

    xhr.timeout = 600000;
    xhr.send(formData);

    return () => xhr.abort();
  });
}
