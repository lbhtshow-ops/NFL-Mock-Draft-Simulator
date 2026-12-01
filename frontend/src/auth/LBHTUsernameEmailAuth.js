export function createLBHTUsernameEmailAuth(authClient) {
  if (
    !authClient?.auth?.signInWithPassword ||
    typeof authClient.rpc !== "function"
  ) {
    throw new Error("Invalid LBHT authentication client");
  }

  return Object.freeze({
    async signIn({ identifier, password } = {}) {
      if (
        typeof identifier !== "string" ||
        typeof password !== "string" ||
        !identifier.trim() ||
        !password
      ) {
        throw new Error("Email/username and password required");
      }

      const input = identifier.trim();
      let loginEmail = input;

      if (!input.includes("@")) {
        const { data, error } = await authClient.rpc(
          "get_email_by_username",
          { p_username: input }
        );

        if (error) {
          throw new Error("Unable to resolve LBHT username");
        }

        if (
          typeof data !== "string" ||
          !data.trim() ||
          !data.includes("@")
        ) {
          throw new Error("Invalid email/username or password");
        }

        loginEmail = data.trim();
      }

      const { data, error } =
        await authClient.auth.signInWithPassword({
          email: loginEmail,
          password,
        });

      if (error) {
        const message = String(error.message || "");

        if (/email not confirmed/i.test(message)) {
          throw new Error(
            "Email not confirmed. Check your inbox for the confirmation message."
          );
        }

        throw new Error("Invalid email/username or password");
      }

      if (
        !data?.session?.user?.id ||
        !data.session.access_token
      ) {
        throw new Error("LBHT authentication session unavailable");
      }

      return data.session;
    },
  });
}