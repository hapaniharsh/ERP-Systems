(() => {
  const config = window.ERP_SUPABASE_CONFIG;
  if (!config || !window.supabase?.createClient) return;

  const client = window.supabase.createClient(config.url, config.publishableKey, {
    auth: {
      autoRefreshToken: true,
      detectSessionInUrl: true,
      flowType: "pkce",
      persistSession: true
    }
  });
  let session = null;
  let workspaceId = null;
  let syncTimer = null;
  const pendingSyncs = new Set();
  let syncing = false;

  function showMessage(message, isError = false) {
    const status = document.querySelector("[data-auth-status]");
    if (!status) return;
    status.textContent = message;
    status.classList.toggle("error", isError);
    status.hidden = !message;
  }

  function renderAccount(sessionValue) {
    const label = document.querySelector("#auth-state-label");
    const email = document.querySelector("#auth-state-email");
    const signIn = document.querySelector("#account-sign-in");
    const signOut = document.querySelector("#account-sign-out");
    const passwordForm = document.querySelector("#password-update-form");
    const warning = document.querySelector("#account-security-note");
    const teamSettings = document.querySelector(".team-settings");

    if (label) label.textContent = sessionValue ? "Signed in" : "Not signed in";
    if (email) email.textContent = sessionValue?.user?.email || "Sign in to sync your business data.";
    if (signIn) signIn.hidden = Boolean(sessionValue);
    if (signOut) signOut.hidden = !sessionValue;
    if (passwordForm) passwordForm.hidden = !sessionValue;
    if (warning) warning.hidden = Boolean(sessionValue);
    if (teamSettings) teamSettings.hidden = !sessionValue;
  }

  function appPayload() {
    return window.erpApp?.getCloudData();
  }

  async function saveWorkspaceNow() {
    if (!session || !workspaceId || !window.erpApp) return;
    const payload = appPayload();
    const { error } = await client
      .from("erp_workspaces")
      .update({ data: payload, updated_at: new Date().toISOString() })
      .eq("id", workspaceId);
    if (error) throw error;
  }

  async function saveUserProfileNow() {
    if (!session || !window.erpApp) return;
    const { error } = await client
      .from("erp_user_profiles")
      .upsert(
        { user_id: session.user.id, data: window.erpApp.getCloudUserProfile(), updated_at: new Date().toISOString() },
        { onConflict: "user_id" }
      );
    if (error) throw error;
  }

  function scheduleSave(kind = "workspace") {
    if (!session) return;
    pendingSyncs.add(kind === "user" ? "user" : "workspace");
    window.clearTimeout(syncTimer);
    syncTimer = window.setTimeout(async () => {
      const kinds = [...pendingSyncs];
      pendingSyncs.clear();
      syncTimer = null;
      try {
        await Promise.all(kinds.map(syncKind => (
          syncKind === "user" ? saveUserProfileNow() : saveWorkspaceNow()
        )));
      } catch (error) {
        console.error("Could not sync changes to Supabase.", error);
        window.erpApp?.showCloudSyncError();
      }
    }, 500);
  }

  async function loadWorkspace() {
    const { data: id, error: workspaceError } = await client.rpc("erp_get_or_create_workspace");
    if (workspaceError) throw workspaceError;
    if (!id) throw new Error("Supabase did not return a workspace.");
    workspaceId = id;

    const { data: row, error: dataError } = await client
      .from("erp_workspaces")
      .select("data")
      .eq("id", workspaceId)
      .single();
    if (dataError) throw dataError;

    const remoteData = row.data;
    const storageMarker = localStorage.getItem("erp-local-data-migrated-user");
    if (remoteData && Object.keys(remoteData).length) {
      window.erpApp.applyCloudData(remoteData);
    } else if (!storageMarker) {
      await saveWorkspaceNow();
      localStorage.setItem("erp-local-data-migrated-user", session.user.id);
    } else if (storageMarker === session.user.id) {
      await saveWorkspaceNow();
    } else {
      window.erpApp.applyCloudData({});
    }
  }

  async function loadUserProfile() {
    const { data, error } = await client
      .from("erp_user_profiles")
      .select("data")
      .eq("user_id", session.user.id)
      .maybeSingle();
    if (error) throw error;
    if (data?.data && Object.keys(data.data).length) {
      window.erpApp.applyCloudUserProfile(data.data);
      return;
    }

    const profileMarker = localStorage.getItem("erp-profile-migrated-user");
    if (!profileMarker || profileMarker === session.user.id) {
      await saveUserProfileNow();
      localStorage.setItem("erp-profile-migrated-user", session.user.id);
    } else {
      window.erpApp.applyCloudUserProfile({});
    }
  }

  async function loadTeam() {
    const [membersResult, invitesResult] = await Promise.all([
      client.rpc("erp_list_workspace_members"),
      client.rpc("erp_list_workspace_invites")
    ]);
    if (membersResult.error) throw membersResult.error;
    if (invitesResult.error && !String(invitesResult.error.message).includes("Only the workspace owner")) {
      throw invitesResult.error;
    }
    renderTeam(membersResult.data || [], invitesResult.error ? [] : invitesResult.data || []);
  }

  function renderTeam(members, invites) {
    const list = document.querySelector("#team-members");
    const ownerOnly = document.querySelector("#team-owner-controls");
    if (!list) return;

    list.replaceChildren();
    members.forEach(member => {
      const item = document.createElement("li");
      const description = document.createElement("span");
      description.textContent = `${member.email} · ${member.role}`;
      item.append(description);

      if (member.role === "member" && members.some(entry => entry.user_id === session?.user?.id && entry.role === "owner")) {
        const remove = document.createElement("button");
        remove.className = "text-button";
        remove.type = "button";
        remove.textContent = "Remove";
        remove.addEventListener("click", async () => {
          try {
            const { error } = await client.rpc("erp_remove_workspace_member", { target_user_id: member.user_id });
            if (error) throw error;
            await loadTeam();
          } catch (error) {
            console.error("Could not remove the team member.", error);
            showMessage(error.message || "Could not remove the team member.", true);
          }
        });
        item.append(remove);
      }
      list.append(item);
    });

    invites.forEach(invite => {
      const item = document.createElement("li");
      item.textContent = `${invite.email} · Invitation pending`;
      list.append(item);
    });
    if (ownerOnly) {
      ownerOnly.hidden = !members.some(entry => entry.user_id === session?.user?.id && entry.role === "owner");
    }
  }

  async function initialize() {
    const { data, error } = await client.auth.getSession();
    if (error) throw error;
    session = data.session;
    renderAccount(session);
    if (!session) {
      if (localStorage.getItem("erp-authenticated-user")) {
        window.location.replace("login.html");
        return { locked: true };
      }
      return { locked: false };
    }

    localStorage.setItem("erp-authenticated-user", session.user.id);

    try {
      await loadWorkspace();
      await loadUserProfile();
      await loadTeam();
      await saveWorkspaceNow();
      window.erpApp?.setCloudSyncState(true, session.user.email);
      showMessage("");
      return { locked: false };
    } catch (syncError) {
      console.error("Could not initialize Supabase workspace data.", syncError);
      window.erpApp?.setCloudSyncState(false, session.user.email);
      throw syncError;
    }
  }

  client.auth.onAuthStateChange((event, nextSession) => {
    session = nextSession;
    renderAccount(session);
    if (event === "SIGNED_OUT") {
      workspaceId = null;
      window.clearTimeout(syncTimer);
      syncTimer = null;
      pendingSyncs.clear();
      window.erpApp?.setCloudSyncState(false, "");
      if (localStorage.getItem("erp-authenticated-user")) window.location.replace("login.html");
    }
  });

  document.querySelector("#account-sign-out")?.addEventListener("click", async () => {
    try {
      const { error } = await client.auth.signOut();
      if (error) throw error;
      window.location.href = "login.html";
    } catch (error) {
      console.error("Could not sign out.", error);
      showMessage(error.message || "Could not sign out. Try again.", true);
    }
  });

  document.querySelector("#team-invite-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const input = document.querySelector("#team-invite-email");
    try {
      const { data, error } = await client.rpc("erp_invite_workspace_member", { target_email: input.value.trim() });
      if (error) throw error;
      input.value = "";
      showMessage(data === "member_added" ? "Team member added to the workspace." : "Invitation saved. They can join after creating an account.");
      await loadTeam();
    } catch (error) {
      console.error("Could not invite the team member.", error);
      showMessage(error.message || "Could not invite the team member.", true);
    }
  });

  document.querySelector("#password-update-form")?.addEventListener("submit", async event => {
    event.preventDefault();
    const password = document.querySelector("#new-password").value;
    const confirmation = document.querySelector("#confirm-password").value;
    if (password.length < 10) {
      showMessage("Use a password with at least 10 characters.", true);
      return;
    }
    if (password !== confirmation) {
      showMessage("The passwords do not match.", true);
      return;
    }
    try {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw error;
      event.target.reset();
      showMessage("Password updated.");
    } catch (error) {
      console.error("Could not update the password.", error);
      showMessage(error.message || "Could not update the password.", true);
    }
  });

  window.addEventListener("online", () => {
    if (!session) return;
    saveWorkspaceNow().catch(error => {
      console.error("Could not sync local changes after reconnecting.", error);
      window.erpApp?.showCloudSyncError();
    });
  });
  window.addEventListener("focus", () => {
    if (!session || syncing) return;
    syncing = true;
    loadWorkspace()
      .catch(error => {
        console.error("Could not refresh workspace data.", error);
        window.erpApp?.showCloudSyncError();
      })
      .finally(() => { syncing = false; });
  });

  window.erpCloud = {
    client,
    initialize,
    scheduleSave,
    showMessage,
    isSignedIn: () => Boolean(session),
    signIn: (credentials) => client.auth.signInWithPassword(credentials),
    signUp: (credentials, options) => client.auth.signUp({ ...credentials, options }),
    resetPassword: (email, redirectTo) => client.auth.resetPasswordForEmail(email, { redirectTo }),
    updatePassword: (password) => client.auth.updateUser({ password })
  };
})();
