import React from "react";
import { Link } from "react-router-dom";
import { ChevronRight } from "lucide-react";

// Consistent title block for every feature page: breadcrumb, icon, title, subtitle, action buttons.
export default function PageHeader({ icon, tone = "", title, subtitle, crumbs = [], children }) {
  return (
    <div className="pageHeader">
      <div>
        {crumbs.length > 0 && (
          <div className="crumbs">
            {crumbs.map(([to, label], i) => (
              <React.Fragment key={label}>
                {i > 0 && <ChevronRight size={12} />}
                {to ? <Link to={to}>{label}</Link> : <span>{label}</span>}
              </React.Fragment>
            ))}
          </div>
        )}
        <h1>{icon && <span className={`headIcon ${tone}`}>{icon}</span>}{title}</h1>
        {subtitle && <p>{subtitle}</p>}
      </div>
      {children && <div className="row">{children}</div>}
    </div>
  );
}
