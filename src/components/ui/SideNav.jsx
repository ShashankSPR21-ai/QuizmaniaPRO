import React from "react";
import { NavLink } from "react-router-dom";

/**
 * Grouped navigation used by both dashboards.
 * groups: [{ title, items: [{ to, icon: Icon, label, count?, attn?, end? }] }]
 */
export default function SideNav({ groups, label }) {
  return (
    <nav className="sideNav" aria-label={label}>
      {groups.map((g) => (
        <div className="sideGroup" key={g.title}>
          <div className="sideGroupTitle">{g.title}</div>
          {g.items.map(({ to, icon: Icon, label: text, count, attn, end }) => (
            <NavLink key={to} to={to} end={end} className="sideLink">
              <Icon size={17} />
              <span>{text}</span>
              {count ? <span className={`count ${attn ? "attn" : ""}`}>{count}</span> : null}
            </NavLink>
          ))}
        </div>
      ))}
    </nav>
  );
}
