import { Component } from "react";

export default class RootErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error, info) {
    console.error("Erreur application:", error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            minHeight: "100vh",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: 16,
            background: "#05050f",
            color: "#fff",
            fontFamily: "system-ui, sans-serif",
            padding: 24,
            textAlign: "center",
          }}
        >
          <h1 style={{ fontSize: 20, color: "#ff2bd6" }}>Une erreur est survenue</h1>
          <p style={{ opacity: 0.6, maxWidth: 400 }}>
            Rechargez la page. Si le problème persiste, videz le cache du navigateur.
          </p>
          <button
            type="button"
            onClick={() => window.location.reload()}
            style={{
              padding: "10px 24px",
              borderRadius: 12,
              border: "1px solid #00f0ff",
              background: "transparent",
              color: "#00f0ff",
              cursor: "pointer",
            }}
          >
            Recharger
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}
