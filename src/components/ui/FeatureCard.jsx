import React from "react";
import { Link } from "react-router-dom";
import { ArrowRight } from "lucide-react";

// A clickable container that sends the user to a feature page.
export default function FeatureCard({ to, icon, tone = "grape", title, text, cta = "Open", badge }) {
  return (
    <Link to={to} className={`featureCard tone-${tone}`}>
      {badge ? <span className="fBadge badge brand">{badge}</span> : null}
      <span className="fIcon">{icon}</span>
      <h3>{title}</h3>
      <p>{text}</p>
      <span className="fGo">{cta} <ArrowRight size={15} /></span>
    </Link>
  );
}
