import { Link, useLocation } from "react-router-dom";

export default function LBHTApplicationShell({ children }) {
  const location = useLocation();
  const inDraft = location.pathname.startsWith("/draft/");
  const inResults = location.pathname.startsWith("/results/");
  const isDevelopmentTool = location.pathname.startsWith("/__dev/");
  const isDraftSurface = inDraft || location.pathname === "/__dev/draft-room-preview";

  return (
    <div className={`p28-app-shell${isDraftSurface ? " is-draft" : ""}`}>
      {!isDevelopmentTool && (
        <header className="p28-site-header">
          <div className="p28-site-header__inner">
            <Link className="p28-site-brand" to="/" aria-label="LBHT Draft Operations Center home">
              <img src="/site/Monogram.svg" alt="" aria-hidden="true" />
              <span>
                <strong>LBHT</strong>
                <small>Draft Operations Center</small>
              </span>
            </Link>

            <nav className="p28-site-nav" aria-label="LBHT product navigation">
              <a className="p28-site-nav__exit" href="https://lbhtshow.com/">LBHTShow.com</a>
              {!inDraft && <a className="p28-site-nav__exit" href="https://members.lbhtshow.com/" aria-label="Members Dashboard"><span className="p28-site-nav__long">Members </span>Dashboard</a>}
              <Link className={!inDraft && !inResults ? "is-active" : ""} to="/">Simulator</Link>
              <span className="p28-site-nav__status"><i aria-hidden="true" /> 2027 cycle</span>
            </nav>
          </div>
        </header>
      )}

      <div className="p28-app-shell__content">{children}</div>

      {!inDraft && !isDevelopmentTool && (
        <footer className="p28-site-footer">
          <div>
            <img src="/site/Monogram.svg" alt="" aria-hidden="true" />
            <p>Independent football intelligence and draft simulation from LBHT.</p>
          </div>
          <p>Not affiliated with or endorsed by the National Football League.</p>
        </footer>
      )}
    </div>
  );
}
