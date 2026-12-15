/*
  * Main App component. Sets up main application routes using React Router.
*/


// Import necessary libraries and components
import { BrowserRouter as Router, Routes, Route } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import axios from "axios";
import LBHTApplicationShell from "./components/layout/LBHTApplicationShell.jsx";
import P29WorkspaceErrorBoundary from "./components/p28/P29WorkspaceErrorBoundary.jsx";
import "./App.css";
import "./styles/p28-foundation.css";

const Home = lazy(() => import("./pages/Home.jsx"));
const Draft = lazy(() => import("./pages/Draft.jsx"));
const Results = lazy(() => import("./pages/Results.jsx"));
const FootballIntelligenceOperationsCenter = lazy(() =>
  import("./pages/FootballIntelligenceOperationsCenter.jsx")
);

const DraftRoomPreview = lazy(() => import("./pages/P28DraftPreview.jsx"));
const ProspectIntelligencePreview = lazy(() => import("./pages/ProspectIntelligencePreview.jsx"));
const DraftResultsPreview = lazy(() => import("./pages/DraftResultsPreview.jsx"));
const ScoutingPreview = lazy(() => import("./pages/ScoutingPreview.jsx"));
const ProspectVerificationCenter = lazy(() => import("./pages/ProspectVerificationCenter.jsx"));
const PromotionAdmin = lazy(() => import("./pages/PromotionAdmin.jsx"));
const ContributorScoutingAdmin = lazy(() => import("./pages/ContributorScoutingAdmin.jsx"));
const ContributorScoutingWorkspace = lazy(() => import("./pages/ContributorScoutingWorkspace.jsx"));

const footballIntelligenceOperationsEnabled =
  import.meta.env.DEV ||
  import.meta.env.VITE_ENABLE_FOOTBALL_INTELLIGENCE_OPS === "true";

const draftRoomPreviewEnabled =
  import.meta.env.DEV ||
  import.meta.env.VITE_ENABLE_FID_DRAFT_ROOM_PREVIEW === "true";

// Function to set up the main application routes
function App() {
  const productionApiURL =
    import.meta.env.VITE_API_URL ||
    "https://lbht-mds-api.onrender.com";

  // During local Vite development, use the same-origin /api proxy. This avoids
  // browser CORS enforcement while preserving the production API URL in builds.
  const apiURL = import.meta.env.DEV ? "/api" : productionApiURL;

  useEffect(() => {

    // Preload critical data to wake up backend server
    const preloadData = async () => {
      try {
        
        // Ping health endpoint to wake up server
        await axios.get(`${apiURL}/health`, { timeout: 30000 });

        // Preload teams data
        await axios.get(`${apiURL}/teams/`, { timeout: 30000 });

        console.log("Backend preloaded successfully");
      } catch (error) {
        console.log("Preload failed (this is normal on first visit):", error.message);
      }
    }

    preloadData();
  }, []);

  return (
    <Router>
      <LBHTApplicationShell>
       <Routes>
        <Route path="/" element={<Suspense fallback={<div className="p28-route-state" role="status">Preparing the simulator…</div>}><Home apiURL={apiURL} /></Suspense>} />
        <Route path="/draft/:draftId" element={<Suspense fallback={<div className="p28-route-state" role="status">Opening the Draft Operations Center…</div>}><Draft apiURL={apiURL} /></Suspense>} />
        <Route path="/results/:draftId" element={<P29WorkspaceErrorBoundary workspace="Draft results"><Suspense fallback={<div className="p28-route-state" role="status">Building the draft recap…</div>}><Results apiURL={apiURL} /></Suspense></P29WorkspaceErrorBoundary>} />
        <Route path="/shared-results/:shareToken" element={<Suspense fallback={<div className="p28-route-state" role="status">Opening shared draft results…</div>}><Results apiURL={apiURL} shared /></Suspense>} />
        <Route path="/admin/promotions" element={<Suspense fallback={<div className="p28-route-state" role="status">Checking administrator access…</div>}><PromotionAdmin /></Suspense>} />
        <Route path="/admin/scouting" element={<Suspense fallback={<div className="p28-route-state" role="status">Checking scouting administrator access…</div>}><ContributorScoutingAdmin /></Suspense>} />
        <Route path="/contributor/scouting" element={<Suspense fallback={<div className="p28-route-state" role="status">Checking contributor access…</div>}><ContributorScoutingWorkspace /></Suspense>} />
        {footballIntelligenceOperationsEnabled && (
          <Route
            path="/__dev/prospect-verification"
            element={
              <Suspense fallback={<div role="status">Loading Prospect Verification Center…</div>}>
                <ProspectVerificationCenter />
              </Suspense>
            }
          />
        )}
        {footballIntelligenceOperationsEnabled && (
          <Route
            path="/__dev/football-intelligence"
            element={
              <Suspense
                fallback={
                  <div role="status">
                    Loading Football Intelligence Operations Center…
                  </div>
                }
              >
                <FootballIntelligenceOperationsCenter />
              </Suspense>
            }
          />
        )}
        {draftRoomPreviewEnabled && (
          <Route
            path="/__dev/prospect-intelligence-preview"
            element={<Suspense fallback={<div role="status">Loading Prospect Intelligence preview…</div>}><ProspectIntelligencePreview /></Suspense>}
          />
        )}
        {draftRoomPreviewEnabled && (
          <Route
            path="/__dev/draft-room-preview"
            element={
              <Suspense fallback={<div role="status">Loading fixture Draft Room preview…</div>}>
                <DraftRoomPreview />
              </Suspense>
            }
          />
        )}
        {draftRoomPreviewEnabled && (
          <Route path="/__dev/scouting-preview" element={<Suspense fallback={<div role="status">Loading scouting preview…</div>}><ScoutingPreview /></Suspense>} />
        )}
        {draftRoomPreviewEnabled && (
          <Route
            path="/__dev/draft-results-preview"
            element={
              <Suspense fallback={<div role="status">Loading fixture Draft Results preview…</div>}>
                <DraftResultsPreview />
              </Suspense>
            }
          />
        )}
       </Routes>
      </LBHTApplicationShell>
    </Router>
  );
}

export default App;
