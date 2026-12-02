(() => {
  const cloud = window.erpCloud;
  const status = document.querySelector("[data-auth-status]");
  const setStatus = (message, isError = false) => {
    if (!status) return;
    status.textContent = message;
    status.hidden = !message;
    status.classList.toggle("error", isError);
  };

  if (!cloud) {
    setStatus("Authentication could not load. Check your connection and reload this page.", true);
    return;
  }

  const loginForm = document.querySelector("#login-form");
  if (loginForm) {
    const signInButton = document.querySelector("#sign-in-submit");
    const signUpButton = document.querySelector("#sign-up-submit");
    const recoveryPanel = document.querySelector("#recovery-password-panel");
    const loginPanel = document.querySelector("#login-form-panel");

    loginForm.addEventListener("submit", async event => {
      event.preventDefault();
      setStatus("");
      signInButton.disabled = true;
      try {
        const { error } = await cloud.signIn({
          email: document.querySelector("#login-email").value.trim(),
          password: document.querySelector("#login-password").value
        });
        if (error) throw error;
        window.location.href = "index.html";
      } catch (error) {
        console.error("Sign-in failed.", error);
        setStatus(error.message || "Could not sign in. Check your email and password.", true);
      } finally {
        signInButton.disabled = false;
      }
    });

    signUpButton?.addEventListener("click", async () => {
      setStatus("");
      const password = document.querySelector("#login-password").value;
      if (password.length < 10) {
        setStatus("Use a password with at least 10 characters.", true);
        return;
      }
      signUpButton.disabled = true;
      try {
        const { data, error } = await cloud.signUp(
          { email: document.querySelector("#login-email").value.trim(), password },
          { emailRedirectTo: new URL("index.html", window.location.href).href }
        );
        if (error) throw error;
        if (data.session) {
          window.location.href = "index.html";
          return;
        }
        setStatus("Check your email to confirm your account, then return here to sign in.");
      } catch (error) {
        console.error("Account creation failed.", error);
        setStatus(error.message || "Could not create your account.", true);
      } finally {
        signUpButton.disabled = false;
      }
    });

    const showRecoveryForm = async () => {
      const { data, error } = await cloud.client.auth.getSession();
      if (error) {
        setStatus(error.message, true);
        return;
      }
      if (!data.session) {
        setStatus("This password reset link is invalid or expired. Request a new one.", true);
        return;
      }
      loginPanel.hidden = true;
      recoveryPanel.hidden = false;
      setStatus("Choose a new password for your account.");
    };

    cloud.client.auth.onAuthStateChange(event => {
      if (event === "PASSWORD_RECOVERY") showRecoveryForm();
    });
    if (new URLSearchParams(window.location.search).has("reset")) {
      window.setTimeout(showRecoveryForm, 0);
    }

    document.querySelector("#recovery-password-form")?.addEventListener("submit", async event => {
      event.preventDefault();
      const password = document.querySelector("#recovery-new-password").value;
      const confirmation = document.querySelector("#recovery-confirm-password").value;
      if (password.length < 10 || password !== confirmation) {
        setStatus(password.length < 10 ? "Use a password with at least 10 characters." : "The passwords do not match.", true);
        return;
      }
      try {
        const { error } = await cloud.updatePassword(password);
        if (error) throw error;
        setStatus("Password updated. Taking you to your workspace.");
        window.location.href = "index.html#profile";
      } catch (error) {
        console.error("Password reset failed.", error);
        setStatus(error.message || "Could not update the password.", true);
      }
    });
  }

  const resetForm = document.querySelector("#reset-form");
  resetForm?.addEventListener("submit", async event => {
    event.preventDefault();
    const submit = document.querySelector("#reset-submit");
    submit.disabled = true;
    setStatus("");
    try {
      const redirectTo = new URL("login.html?reset=1", window.location.href).href;
      const { error } = await cloud.resetPassword(document.querySelector("#reset-email").value.trim(), redirectTo);
      if (error) throw error;
      setStatus("If that email belongs to an account, a password reset link will arrive shortly.");
    } catch (error) {
      console.error("Could not send the password reset email.", error);
      setStatus(error.message || "Could not request a reset email. Try again.", true);
    } finally {
      submit.disabled = false;
    }
  });
})();
