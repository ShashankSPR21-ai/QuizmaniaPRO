import React from "react";
import { Star } from "lucide-react";

export default function Stars({ value = 0, onChange, size }) {
  const px = size || (onChange ? 22 : 15);
  return (
    <div className="row" role={onChange ? "radiogroup" : "img"} aria-label={`Rating: ${value} of 5`} style={{ gap: 2 }}>
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" aria-label={`${n} star${n > 1 ? "s" : ""}`} disabled={!onChange}
          onClick={() => onChange?.(value === n ? 0 : n)}
          style={{ background: "none", border: 0, padding: 2, cursor: onChange ? "pointer" : "default", color: n <= value ? "var(--warning)" : "var(--border-subtle)" }}>
          <Star size={px} fill={n <= value ? "currentColor" : "none"} />
        </button>
      ))}
    </div>
  );
}
