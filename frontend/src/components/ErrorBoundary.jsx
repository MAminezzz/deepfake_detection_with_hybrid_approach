import { Component } from "react";
import { Link } from "react-router-dom";

export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-[50vh] flex-col items-center justify-center rounded-2xl border border-cyber-pink/30 bg-cyber-surface/50 p-8 text-center">
          <p className="font-display text-lg font-bold text-cyber-pink">
            Erreur d&apos;affichage
          </p>
          <p className="mt-2 max-w-md text-sm text-white/50">
            Rechargez la page ou retournez au tableau de bord.
          </p>
          <Link to="/app/dashboard" className="btn-neon mt-6 text-sm">
            Tableau de bord
          </Link>
        </div>
      );
    }
    return this.props.children;
  }
}
