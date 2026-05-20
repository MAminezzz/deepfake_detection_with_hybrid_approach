import React from "react";
import ReactDOM from "react-dom/client";
import { BrowserRouter } from "react-router-dom";
import { Toaster } from "react-hot-toast";
import App from "./App";
import AuthBootstrap from "./components/AuthBootstrap";
import RootErrorBoundary from "./components/RootErrorBoundary";
import "./styles/index.css";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <RootErrorBoundary>
    <BrowserRouter>
      <AuthBootstrap>
        <App />
      </AuthBootstrap>
      <Toaster
        position="top-right"
        toastOptions={{
          duration: 4000,
          style: {
            background: "#0f1023",
            color: "#fff",
            border: "1px solid rgba(0, 240, 255, 0.3)",
            borderRadius: "12px",
            fontFamily: "Space Grotesk, sans-serif",
          },
          success: {
            iconTheme: { primary: "#00ff9f", secondary: "#0f1023" },
            style: { borderColor: "rgba(0, 255, 159, 0.4)" },
          },
          error: {
            iconTheme: { primary: "#ff2bd6", secondary: "#0f1023" },
            style: { borderColor: "rgba(255, 43, 214, 0.4)" },
          },
        }}
      />
    </BrowserRouter>
    </RootErrorBoundary>
  </React.StrictMode>
);
