import React from "react";
import { TriangleAlert, RotateCcw } from "lucide-react";

export default class ErrorBoundary extends React.Component {
  state = { error: null };
  static getDerivedStateFromError(error) { return { error }; }
  componentDidCatch(error, info) { console.error("Quizmania crashed:", error, info); }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="container" style={{ padding: "4rem 0" }}>
        <div className="card emptyState">
          <TriangleAlert size={40} />
          <h2>Something went wrong</h2>
          <p className="muted small">{String(this.state.error.message || this.state.error)}</p>
          <button className="primaryBtn" onClick={() => window.location.reload()}>
            <RotateCcw size={16} /> Reload Quizmania
          </button>
        </div>
      </div>
    );
  }
}
