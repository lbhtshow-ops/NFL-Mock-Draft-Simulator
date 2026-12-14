import { lbhtApi, lbhtMemberAuth } from "../auth/lbhtApi";
import P28LandingPage from "../components/p28/P28LandingPage.jsx";
import "../styles/p28-active.css";
import { defaultTradeOfferPreference } from "../engines/tradeIntelligence/MDSTradeMarketPacing.js";
/* 
    * Home page component. Handles mock draft creation and team selection.
*/


// Import necessary libraries and hooks
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";


// Function to handle the draft creation process
function Home({ apiURL }) {
    // Define API URL from environment variable
    
    // Initialize navigate function from react-router
    const navigate = useNavigate();

    // Initialize state variables for draft settings
    const [name, setName] = useState("");
    const [numRounds, setNumRounds] = useState(1);
    const [year, setYear] = useState(2027);
    const [autoPickDelay, setAutoPickDelay] = useState(1400);
    const [draftMode, setDraftModeState] = useState("standard");
    // BETA-10: incoming trade-offer preference; choosing a mode applies that mode's default.
    // V25.5: an offer preference the user picked is kept when the mode changes afterwards (re-clicking a mode
    // used to silently reset it); until the user picks one, each mode applies its own default.
    const [tradeOffers, setTradeOffersState] = useState(defaultTradeOfferPreference("standard"));
    const [tradeOffersChosen, setTradeOffersChosen] = useState(false);
    const setTradeOffers = (preference) => { setTradeOffersChosen(true); setTradeOffersState(preference); };
    const setDraftMode = (mode) => { setDraftModeState(mode); if (!tradeOffersChosen) setTradeOffersState(defaultTradeOfferPreference(mode)); };
    const [, setYearDropdownInteracted] = useState(false);

    // Initialize state variables for team selection
    const [teamsLoading, setTeamsLoading] = useState(true);
    const [teamsError, setTeamsError] = useState("");
    const [teams, setTeams] = useState([]);
    const [selectedTeams, setSelectedTeams] = useState([]);

    // Initialize state variables for draft creation status
    const [loading, setLoading] = useState(false);
    const [memberSession, setMemberSession] = useState(null);
    const [authChecking, setAuthChecking] = useState(true);
    const [authError, setAuthError] = useState("");
    const draftSubmissionRef = useRef(false);
    const [dots, setDots] = useState("");
    const [error, setError] = useState("");

    
    // Fetch teams from the API when the component mounts
    useEffect(() => {
        const fetchTeams = async () => {
            setTeamsLoading(true);
            setTeamsError("");
            const requestStartedAt = Date.now();

            try {
                // Create an abort controller for timeout
                const controller = new AbortController();
                const timeoutId = setTimeout(() => {
                    controller.abort();
                }, 45000); // 45 second timeout

                // NFL team selection is draft-class independent.
                // Prospect/draft-year filtering happens when the draft is created and loaded,
                // not when loading the 32 team control options.
                const response = await lbhtApi.get(`/teams/`, {
                    signal: controller.signal,
                    timeout: 45000,
                    headers: {
                        "Cache-Control": "no-cache",
                        "Pragma": "no-cache",
                    }
                });
                
                clearTimeout(timeoutId);

const teamsData = Array.isArray(response.data)
  ? response.data
  : response.data.teams || response.data.data || [];

setTeams(teamsData);

const loadTime = Date.now() - requestStartedAt;
console.log(`Teams loaded in ${loadTime}ms`);

            } catch (err) {
                console.error("Failed to fetch teams", err);

                if (err.name === "AbortError" || err.code === "ECONNABORTED") {
                    setTeamsError("Server is starting up (this can take up to 60 seconds on first visit). Please wait...");
                } else if (err.response?.status >= 500) {
                    setTeamsError("Server error. Please refresh the page.");
                } else {
                    setTeamsError("Failed to fetch teams. Please check your connection and try again.");
                }
            } finally {
                setTeamsLoading(false);
            }
        };

        fetchTeams();
    }, [apiURL]);

    useEffect(() => {
        if (loading) {
            const interval = setInterval(() => {
                setDots(prev => prev.length < 3 ? prev + "." : "");
            }, 500);

            return () => clearInterval(interval);
        } else {
            setDots("");
        }
    }, [loading]);

    // useEffect(() => {
    //     if (darkMode) {
    //         document.documentElement.classList.add("dark_mode");
    //     } else {
    //         document.documentElement.classList.remove("dark_mode");
    //     }
    // }, [darkMode]);

    // Handle team selection toggle
    const handleToggleTeam = (teamId) => {
        setSelectedTeams((prev) => prev.includes(teamId) ? prev.filter((id) => id !== teamId) : [...prev, teamId]);
    };

    // Handle select all/deselect all teams
    const handleSelectAll = () => {
        if (selectedTeams.length === teams.length) {
            setSelectedTeams([]);
        } else {
            setSelectedTeams(teams.map((team) => team.id));
        }
    };

const handleResetSettings = () => {
  setName("");
  setNumRounds(1);
  setYear(2027);
  setAutoPickDelay(1400);
  setDraftModeState("standard");
  setTradeOffersChosen(false);
  setTradeOffersState(defaultTradeOfferPreference("standard"));
  setSelectedTeams([]);
  setYearDropdownInteracted(false);
};

    useEffect(() => {
        let active = true;

        if (!lbhtMemberAuth.configured) {
            setMemberSession(null);
            setAuthChecking(false);
            return;
        }

        const unsubscribe = lbhtMemberAuth.subscribe((_event, session) => {
            if (active) {
                setMemberSession(session);
                setAuthChecking(false);
            }
        });

        lbhtMemberAuth.getSession()
            .then(session => {
                if (active) {
                    setMemberSession(session);
                    setAuthChecking(false);
                }
            })
            .catch(() => {
                if (active) {
                    setMemberSession(null);
                    setAuthError("Unable to verify your LBHT session.");
                    setAuthChecking(false);
                }
            });

        return () => {
            active = false;
            unsubscribe();
        };
    }, []);

    // Handle draft creation
    const setupReady =
        !teamsLoading &&
        !teamsError &&
        teams.length > 0 &&
        Number.isInteger(numRounds) &&
        numRounds >= 1 &&
        numRounds <= 7 &&
        Boolean(draftMode) &&
        Number.isFinite(autoPickDelay);

    const handleStartDraft = async () => {
        if (draftSubmissionRef.current) return;

        if (!setupReady) {
            setError("Wait for teams to load and complete draft configuration.");
            return;
        }

        if (authChecking || !memberSession?.user?.id) {
            setError("Sign in to your LBHT account before creating a draft.");
            return;
        }

        draftSubmissionRef.current = true;

        let verifiedSession;
        try {
            verifiedSession = await lbhtMemberAuth.getSession();
        } catch {
            verifiedSession = null;
        }

        if (
            !verifiedSession?.user?.id ||
            verifiedSession.user.id !== memberSession.user.id
        ) {
            draftSubmissionRef.current = false;
            setMemberSession(null);
            setError("Your LBHT session has expired. Sign in again.");
            return;
        }
        
        setLoading(true);
        setError("");

        try {
            await lbhtApi.get("/beta/access");

            // Create new mock draft with selected settings
            const result = await lbhtApi.post(`/mock_drafts/bootstrap`, {
                name: name || "Mock Draft",
                num_rounds: numRounds,
                year: year,
                user_team_ids: selectedTeams,
                draft_mode: draftMode,
                runtime_contract_version: "2.1"
            });
            const createdDraft = result.data;

            // Navigate to the created draft page with the created draft data
            navigate(`/draft/${createdDraft.id}`, { state: { createdDraft, autoPickDelay, draftMode, tradeOffers } });
        } catch (err) {
            const detail = err?.response?.data?.detail;
            if (err?.response?.status === 503) {
                // Server configuration or the sign-in provider is unavailable. This is
                // not a sign-in failure, so the member session is kept.
                setError("The simulator could not verify your account right now. You are still signed in; try again in a moment.");
            } else if (err?.response?.status === 403) {
                setError("This LBHT account doesn't have access to the private beta yet.");
            } else if (err?.response?.status === 401) {
                setMemberSession(null);
                setError("Your LBHT session has expired. Sign in again.");
            } else {
                // The server's detail is kept for support in the console, not shown to members.
                if (detail) console.error("Mock draft creation failed:", detail);
                setError("We couldn't start your mock draft. Please try again.");
            }
        } finally {
            setLoading(false);
            draftSubmissionRef.current = false;
        }
    };

    // Render home page
    return <P28LandingPage
      auth={lbhtMemberAuth}
      memberSession={memberSession}
      authChecking={authChecking}
      authError={authError}
      onAuthenticated={setMemberSession}
      teams={teams}
      teamsLoading={teamsLoading}
      teamsError={teamsError}
      selectedTeams={selectedTeams}
      onToggleTeam={handleToggleTeam}
      onSelectAll={handleSelectAll}
      year={year}
      onYearChange={(event) => {
        setYear(Number(event.target.value));
        setSelectedTeams([]);
        setYearDropdownInteracted(true);
      }}
      numRounds={numRounds}
      setNumRounds={setNumRounds}
      draftMode={draftMode}
      setDraftMode={setDraftMode}
      autoPickDelay={autoPickDelay}
      setAutoPickDelay={setAutoPickDelay}
      tradeOffers={tradeOffers}
      setTradeOffers={setTradeOffers}
      loading={loading}
      dots={dots}
      error={error}
      setupReady={setupReady}
      onStartDraft={handleStartDraft}
      onReset={handleResetSettings}
    />;
}

export default Home;
