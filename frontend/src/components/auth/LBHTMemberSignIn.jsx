import { useEffect, useState } from "react";
import { LBHT_MEMBERS_CONTINUE_URL, LBHT_MEMBERS_SIGN_UP_URL, needsClassicSignIn } from "../../auth/lbhtHandoff.js";

export default function LBHTMemberSignIn({
  auth,
  onAuthenticated,
}) {
  const [session, setSession] = useState(null);
  const [checking, setChecking] = useState(true);
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;

    if (!auth?.configured) {
      setSession(null);
      setChecking(false);
      return;
    }

    const unsubscribe = auth.subscribe((_event, next) => {
      if (active) {
        setSession(next);
        setChecking(false);
      }
    });

    auth.getSession()
      .then(current => {
        if (active) {
          setSession(current);
          setChecking(false);
        }
      })
      .catch(() => {
        if (active) {
          setSession(null);
          setError("Unable to check your LBHT session.");
          setChecking(false);
        }
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, [auth]);

  async function handleSignIn(event) {
    event.preventDefault();

    if (busy || !auth?.configured) return;

    setBusy(true);
    setError("");

    try {
      const next = await auth.signInWithIdentifier({
        identifier,
        password,
      });

      setSession(next);
      setPassword("");

      if (typeof onAuthenticated === "function") {
        onAuthenticated(next);
      }
    } catch (signInError) {
      const message = String(signInError?.message || "");

      if (/email not confirmed/i.test(message)) {
        setError(
          "Email not confirmed. Check your inbox for the confirmation message."
        );
      } else if (
        /username/i.test(message) &&
        /resolve|unavailable/i.test(message)
      ) {
        setError(
          "Unable to verify that username right now. Please try again."
        );
      } else {
        setError("Invalid email/username or password.");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSignOut() {
    if (busy) return;

    setBusy(true);
    setError("");

    try {
      await auth.signOut();
      setSession(null);
      setPassword("");
    } catch {
      setError("Unable to sign out. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!auth?.configured) {
    return (
      <section className="mds_member_access mds_member_access_notice" aria-label="LBHT member authentication">
        <span className="mds_member_access_symbol" aria-hidden="true">!</span>
        <div>
          <h2>LBHT Member Access</h2>
          <p>Member sign-in is temporarily unavailable. You must be signed in to use the Mock Draft Simulator.</p>
        </div>
      </section>
    );
  }

  if (checking) {
    return (
      <section className="mds_member_access mds_member_access_notice" aria-label="LBHT member authentication">
        <span className="mds_member_access_symbol" aria-hidden="true">…</span>
        <p role="status">Checking your LBHT member session…</p>
      </section>
    );
  }

  if (session?.user?.id) {
    return (
      <section className="mds_member_access mds_member_access_signed_in" aria-label="LBHT member authentication">
        <div className="mds_member_access_identity">
          <span className="mds_member_access_symbol mds_member_access_success" aria-hidden="true">✓</span>
          <div>
            <h2>Signed in to LBHT</h2>
            <p>Member access confirmed. Configure your draft and enter the Draft Room.</p>
          </div>
        </div>
        <button className="mds_member_access_signout" type="button" onClick={handleSignOut} disabled={busy}>
          {busy ? "Please wait…" : "Sign Out"}
        </button>
        {error && <p className="mds_member_access_error" role="alert">{error}</p>}
      </section>
    );
  }

  // The member came from LBHT Members but could not be signed in automatically.
  const highlighted = needsClassicSignIn();

  return (
    <section className={`mds_member_access mds_member_access_signed_out${highlighted ? " mds_member_access_highlight" : ""}`} aria-label="LBHT member authentication">
      <div className="mds_member_access_intro">
        <span className="mds_member_access_symbol" aria-hidden="true">✦</span>
        <div>
          <p className="mds_member_access_eyebrow">LBHT MEMBER ACCESS</p>
          <h2>Sign in to enter the Draft Room</h2>
          {highlighted
            ? <p role="status"><strong>One more step:</strong> we couldn't carry your sign-in over from LBHT Members. Sign in here with the same username and password.</p>
            : <p>Use your existing LBHT account. Sign-in is required to use the Mock Draft Simulator; no separate simulator account is needed.</p>}
          {!highlighted && <p className="mds_member_access_signup">Already signed in to LBHT Members? <a href={LBHT_MEMBERS_CONTINUE_URL}>Continue with that account</a>.</p>}
          <p className="mds_member_access_signup">New to LBHT? <a href={LBHT_MEMBERS_SIGN_UP_URL}>Create a free account</a>.</p>
        </div>
      </div>

      <form className="mds_member_access_form" onSubmit={handleSignIn}>
        <div className="mds_member_access_field">
          <label htmlFor="lbht-member-identifier">Email or username</label>
          <input
            id="lbht-member-identifier"
            type="text"
            autoComplete="username"
            placeholder="Your LBHT username or email"
            required
            value={identifier}
            onChange={event => setIdentifier(event.target.value)}
            disabled={busy}
          />
        </div>
        <div className="mds_member_access_field">
          <label htmlFor="lbht-member-password">Password</label>
          <div className="mds_member_access_password">
            <input
              id="lbht-member-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              placeholder="Enter your password"
              required
              value={password}
              onChange={event => setPassword(event.target.value)}
              disabled={busy}
            />
            <button type="button" className="mds_member_access_visibility" onClick={() => setShowPassword(value => !value)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword} disabled={busy}>
              {showPassword ? "Hide" : "Show"}
            </button>
          </div>
        </div>
        <button className="mds_member_access_submit" type="submit" disabled={busy}>
          {busy ? "Signing in…" : "Sign In to LBHT"}
        </button>
        {error && <p className="mds_member_access_error" role="alert">{error}</p>}
      </form>
    </section>
  );
}
