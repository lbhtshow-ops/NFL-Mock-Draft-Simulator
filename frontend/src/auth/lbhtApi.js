import axios from "axios";

import { createLBHTAuthClient } from "./LBHTAuthClient.js";
import { createLBHTSessionAdapter } from "./LBHTSessionAdapter.js";
import { createLBHTDraftApiClient } from "./LBHTDraftApiClient.js";
import { createLBHTPublicApiClient } from "./LBHTPublicApiClient.js";
import { createLBHTApiRouter } from "./LBHTApiRouter.js";
import { createLBHTUsernameEmailAuth } from "./LBHTUsernameEmailAuth.js";

const PRODUCTION_ORIGIN =
  "https://lbht-mds-api.onrender.com";

const development = import.meta.env.DEV === true;

const baseURL = development
  ? "/api"
  : (import.meta.env.VITE_API_URL || PRODUCTION_ORIGIN);

// Public reference data must not depend on authentication startup.
const publicApi = createLBHTPublicApiClient({
  axios,
  baseURL,
  development,
});

const authURL = import.meta.env.VITE_LBHT_AUTH_SUPABASE_URL;
const authKey = import.meta.env.VITE_LBHT_AUTH_SUPABASE_ANON_KEY;

const authConfigured =
  typeof authURL === "string" &&
  /^https:\/\/[a-z0-9]{20}\.supabase\.co\/?$/.test(authURL) &&
  typeof authKey === "string" &&
  authKey.trim().length > 0;

// Missing configuration never authorizes a protected operation.
const unavailableSessionAdapter = Object.freeze({
  async getSession() {
    return null;
  },

  async getAccessToken() {
    throw new Error("LBHT member authentication unavailable");
  },

  subscribe(callback) {
    if (typeof callback !== "function") {
      throw new Error("Session callback required");
    }
    return () => {};
  },
});

const authClient = authConfigured
  ? createLBHTAuthClient({
      url: authURL,
      anonKey: authKey,
    })
  : null;

const sessionAdapter = authClient
  ? createLBHTSessionAdapter(authClient)
  : unavailableSessionAdapter;

const draftApi = createLBHTDraftApiClient({
  baseURL,
  trustedOrigin: PRODUCTION_ORIGIN,
  development,
  sessionAdapter,
});

// Uploaded scouting images are stored as API-relative paths (/scouting/media/<id>.webp).
const SCOUTING_MEDIA_PATH = /^\/scouting\/media\/[0-9a-f-]{36}\.webp$/;
export const resolveLBHTMediaUrl = (url) => (typeof url === "string" && SCOUTING_MEDIA_PATH.test(url) ? `${baseURL}${url}` : url || null);

export const lbhtApi = createLBHTApiRouter({
  draftApi,
  publicApi,
});

const usernameEmailAuth = authClient
  ? createLBHTUsernameEmailAuth(authClient)
  : null;

export const lbhtMemberAuth = Object.freeze({
  async signInWithIdentifier({ identifier, password } = {}) {
    if (!usernameEmailAuth) {
      throw new Error("LBHT member authentication unavailable");
    }

    return usernameEmailAuth.signIn({ identifier, password });
  },

  // One-time code from LBHT Members (see lbhtHandoff.js).
  async signInWithHandoff(code) {
    if (!authClient) {
      throw new Error("LBHT member authentication unavailable");
    }

    const { data, error } = await authClient.auth.verifyOtp({
      token_hash: code,
      type: "email",
    });

    if (error) throw error;

    if (!data?.session?.user?.id || !data.session.access_token) {
      throw new Error("LBHT sign-in session unavailable");
    }

    return data.session;
  },

  configured: authConfigured,

  async getSession() {
    return sessionAdapter.getSession();
  },

  subscribe(callback) {
    return sessionAdapter.subscribe(callback);
  },

  async signInWithPassword({ email, password } = {}) {
    if (!authClient) {
      throw new Error("LBHT member authentication unavailable");
    }

    if (
      typeof email !== "string" ||
      !email.trim() ||
      typeof password !== "string" ||
      !password
    ) {
      throw new Error("Email and password required");
    }

    const { data, error } =
      await authClient.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

    if (error) throw error;

    if (!data?.session?.user?.id ||
        !data?.session?.access_token) {
      throw new Error("LBHT sign-in session unavailable");
    }

    return data.session;
  },

  async signOut() {
    if (!authClient) {
      throw new Error("LBHT member authentication unavailable");
    }

    const { error } = await authClient.auth.signOut();

    if (error) throw error;
  },
});