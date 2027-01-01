import {HelpLinks} from "../shell/HelpDialog"
import {DemoLink} from "../demo/DemoControls"
import { EntitlementContext, fetchEntitlements, formatPlanViolation, type Entitlements } from "./entitlements.ts";
import { downloadDataExport } from "./dataExport";
import { importDataFile, importErrorMessage, previewRestore, restoreWorkspace, type RestorePreview } from "./dataImport";
import { AccountSettings, type AccountSection } from "./AccountSettings";
import { clearWorkspaceRecovery } from "../react-flow/layoutRecoveryController";
import { layoutRecoveryScope } from "../react-flow/layoutRecoveryScope";
import { AccountDialog } from "./AccountDialog";
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { rememberPanelPreference } from "../shell/workspacePanelState";
import { browserStorage, removeActiveLayout } from "../react-flow/workspacePreferences";
import logo from "../assets/my-way.svg";
import { validNewPassword } from "./profile";
import { AccountContext } from "./accountContext";
import { ApiError, authRequest, identityGeneration, onWorkspaceChanged, pauseWorkspaceWrites, networkState, onNetworkChange, onAuthInvalid, setCsrf, setIdentity } from "./http";
import { workspaceExit } from "./workspaceLifecycle";
import "./auth.css";

interface User { workspaceRevision: number; id: number; email: string; display_name: string }
interface PendingDeletion {
  deletion_due_at: string;
  can_cancel: boolean;
}
interface Session { workspace_revision: number; user: Omit<User, "workspaceRevision">; csrf_token: string }
type Screen = "login" | "register" | "forgot" | "resend" | "verify-email" | "reset-password";
const explanations: Record<string, string> = {
  authentication_required: "Your session ended. Sign in to continue.",
  session_expired: "Your session ended. Sign in to continue.",
  account_pending_deletion: "Account scheduled for deletion.",
  invalid_credentials: "Check your email and password.",
  email_verification_required: "Verify your email before signing in. You can request another email below.",
  account_blocked: "Access to this account is blocked. Contact the My Way operator.",
  registration_disabled: "New registrations are temporarily closed. Existing accounts can still sign in.",
  invalid_or_expired_token: "This link is invalid or has expired. Request a new email.",
  invalid_current_password: "The current password is incorrect.",
  rate_limited: "Please wait before trying again.",
  deletion_not_pending: "This account is no longer scheduled for deletion. Try signing in again.",
  deletion_window_closed: "The cancellation deadline has passed.",
  invalid_deletion_input: "Check your account details and password.",
  csrf_failed: "Your session changed. Please sign in again.",
};
function message(error: unknown) {
  if (error instanceof ApiError) return error.status === 429 ? explanations.rate_limited :
    explanations[error.code] ?? (error.status === 422 ? "Check the information you entered." : "Could not complete this request. Please try again.");
  return "Could not connect to My Way. Please try again.";
}
function initialLink(): { screen: Screen; token: string } {
  const match = /^#(verify-email|reset-password)(?:\/(.*))?$/.exec(location.hash);
  const closed = /^#\/?register\/?$/.test(location.hash) || /^\/register\/?$/.test(location.pathname);
  if (!match && !closed) return { screen: "login", token: "" };
  history.replaceState(null, "", closed ? "/" : location.pathname);
  return match ? { screen: match[1] as Screen, token: match[2] ?? "" } : { screen: "register", token: "" };
}
let channel: BroadcastChannel | null = null;
function notifyOtherTabs() { channel?.postMessage("session-changed"); }

export function AuthGate({ children }: { children: (user: User, generation: number) => ReactNode }) {
  const [link, setLink] = useState(initialLink);
  const { screen, token } = link;
  const linkPending = useRef(screen !== "login");
  const [user, setUser] = useState<User | null>(null);
  const userRef = useRef<User | null>(null);
  const [checking, setChecking] = useState(true);
  const [connectionError, setConnectionError] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  const [accountSection, setAccountSection] = useState<AccountSection>("profile");
  const [confirmDeletion, setConfirmDeletion] = useState(false);
  const [pendingDeletion, setPendingDeletion] = useState<PendingDeletion | null>(null);
  const [deletionPassword, setDeletionPassword] = useState("");
  const [leaving, setLeaving] = useState<"logout" | "password" | "delete" | null>(null);
  const [lossWarning, setLossWarning] = useState(false);
  const [progress, setProgress] = useState("");
  const [passwordError, setPasswordError] = useState("");
  const [replacing, setReplacing] = useState(false);
  const previewId = useRef(0);
  const [revision, setRevision] = useState(0);
  const [planSnapshot, setPlanSnapshot] = useState<{ revision: number; plan: Entitlements | null }>();
  const [planRefresh, setPlanRefresh] = useState(0);
  const refreshPlan = useCallback(() => setPlanRefresh(value => value + 1), []);
  const plan = planSnapshot && planSnapshot.revision === revision ? planSnapshot.plan : null;
  useEffect(() => {
    if (!user) return;
    const controller = new AbortController();
    fetchEntitlements(controller.signal).then(
      result => { if (!controller.signal.aborted) setPlanSnapshot({ revision, plan: result }); },
      () => { if (!controller.signal.aborted) setPlanSnapshot({ revision, plan: null }); },
    );
    return () => controller.abort();
  }, [user, revision, planRefresh]);
  const [restorePreview, setRestorePreview] = useState<{ file: File; counts: RestorePreview } | null>(null);
  const [restoreConfirmed, setRestoreConfirmed] = useState(false);
  const mounted = useRef(true);
  const validation = useRef(0);
  const [uncertain, setUncertain] = useState(false);
  const transferNotice = useRef<string | null>(null);
  const transferPending = useRef(false);
  const [fields, setFields] = useState({ email: "", password: "", current_password: "" });

  async function preCsrf() {
    const value = await authRequest<{ csrf_token: string }>("/csrf");
    setCsrf(value.csrf_token);
  }
  const closeWorkspace = useCallback((reason = "", preserve = true) => {
    // Snapshot captures the old scope before invalidating requests and unmounting.
    if (preserve) void workspaceExit()?.preserve().catch(() => {});
    transferNotice.current = null;
    setUncertain(false);
    userRef.current = null;
    setIdentity(null, null);
    setUser(null); setAccountOpen(false); setLeaving(null); setConfirmDeletion(false); setDeletionPassword(""); setRevision(v => v+1);
    setRestorePreview(null); setRestoreConfirmed(false);
    previewId.current++;
    setNotice(reason); setError(""); setPasswordError(""); setProgress(""); setPendingDeletion(null);
    setLossWarning(false); setBusy(false); setConnectionError(false); setReplacing(false);
    setFields({ email: "", password: "", current_password: "" });
    setLink({screen:"login",token:""}); linkPending.current = false;
  }, []);
  const adoptSession = useCallback((session: Session) => {
    const next = { ...session.user, workspaceRevision: session.workspace_revision };
    setIdentity(next.id, session.csrf_token, next.workspaceRevision);
    userRef.current = next;
    setUser(next);
    setRevision(v => v + 1);
    setConnectionError(false);
  }, []);

  const reloadRestoredWorkspace = useCallback(async (session: Session) => {
    const previous = userRef.current;
    if (!previous || previous.id !== session.user.id) return;
    workspaceExit()?.stopRecovery();
    setReplacing(true);
    setRestorePreview(null); setRestoreConfirmed(false); previewId.current++;
    setLeaving(null); setConfirmDeletion(false); setDeletionPassword(""); setPasswordError("");
    setFields({ email:"", password:"", current_password:"" });
    setBusy(false); setProgress(""); setError("");
    adoptSession(session);
    const started = identityGeneration();
    try {
      // A late cleanup must never remove a draft created after replacement.
      const scope = layoutRecoveryScope(previous.id, previous.workspaceRevision);
      if (scope) {
        removeActiveLayout(scope);
        rememberPanelPreference({ open:false, graphView:"search" }, browserStorage(), scope);
        await clearWorkspaceRecovery(scope);
      }
    } catch {
      if (started === identityGeneration()) {
        setError("The workspace changed. This browser could not clear old local recovery.");
        setAccountSection("data"); setAccountOpen(true);
      }
    } finally {
      if (started === identityGeneration()) setReplacing(false);
    }
  }, [adoptSession]);

  const validate = useCallback(async () => {
    if (linkPending.current) return;
    const started = identityGeneration();
    const attempt = ++validation.current;
    const current = () => mounted.current && attempt === validation.current && started === identityGeneration();
    try {
      const session = await authRequest<Session>("/me");
      if (!current()) return;
      if (!Number.isSafeInteger(session.workspace_revision)) throw Error("Workspace version unavailable");
      const previous = userRef.current;
      const confirmed = transferNotice.current;
      transferNotice.current = null;
      setUncertain(false); pauseWorkspaceWrites(false);
      networkState(false);
      if (previous?.id !== session.user.id) {
        if (previous) closeWorkspace();
        setPendingDeletion(null); setDeletionPassword(""); setLink({screen:"login",token:""});
        setFields({ email: "", password: "", current_password: "" }); setNotice(""); setError("");
        adoptSession(session); setAccountOpen(false);
      } else if (previous.workspaceRevision !== session.workspace_revision) {
        setNotice(confirmed || "The workspace changed. Loading the latest saved data.");
        await reloadRestoredWorkspace(session);
      } else {
        setCsrf(session.csrf_token);
        if (confirmed !== null) setNotice("No workspace replacement was found. Your local changes are still here.");
      }
    } catch (cause) {
      if (!current()) return;
      if (cause instanceof ApiError && [401, 403].includes(cause.status)) {
        if (userRef.current) closeWorkspace("Your session ended. Sign in to continue. Local recovery stays with your account.");
        else setConnectionError(false);
      } else {
        networkState(true);
      }
    } finally {
      if (mounted.current && attempt === validation.current) setChecking(false);
    }
  }, [adoptSession, closeWorkspace, reloadRestoredWorkspace]);

  const checkTransfer = useCallback((notice = "") => {
    if (!userRef.current) return;
    transferNotice.current = notice;
    pauseWorkspaceWrites(true);
    setUncertain(true);
    void validate();
  }, [validate]);

  function reconcile(cause: unknown, id: number) {
    if (cause instanceof ApiError && cause.status < 500 && cause.status !== 408 && cause.code !== "workspace_changed") return false;
    clearFile();
    channel?.postMessage({ type: "workspace-restored", userId: id });
    checkTransfer();
    return true;
  }

  useEffect(() => {
    mounted.current = true;
    onNetworkChange(setConnectionError);
    onWorkspaceChanged(checkTransfer);
    onAuthInvalid(cause => closeWorkspace(message(cause)));
    void Promise.resolve().then(() => { if (mounted.current) return validate(); });
    // A history restore can skip normal startup. Hide the cached document before
    // suspension and re-enter through the session gate on return.
    const suspend = (event: PageTransitionEvent) => {
      if (event.persisted) document.documentElement.hidden = true;
    };
    const resume = (event: PageTransitionEvent) => { if (event.persisted) location.reload(); };
    window.addEventListener("pagehide", suspend);
    window.addEventListener("pageshow", resume);
    const focus = () => { if (document.visibilityState === "visible") void validate(); };
    window.addEventListener("focus", focus);
    document.addEventListener("visibilitychange", focus);
    const heartbeat = window.setInterval(focus, 60000);
    const hashLink = () => {
      const incoming = initialLink();
      if (incoming.screen === "login") return;
      setPendingDeletion(null);
      closeWorkspace();
      linkPending.current = true; setLink(incoming); setChecking(false); setConnectionError(false);
    };
    window.addEventListener("hashchange", hashLink);
    if (typeof BroadcastChannel !== "undefined") {
      channel = new BroadcastChannel("myway-auth");
      channel.onmessage = event => {
        if (event.data?.type === "workspace-restored") {
          if (userRef.current?.id === event.data.userId) {
            previewId.current++;
            setAccountOpen(false); setBusy(false); setProgress(""); setLeaving(null); setConfirmDeletion(false);
            setFields({ email: "", password: "", current_password: "" }); setDeletionPassword("");
            setRestorePreview(null);
            setRestoreConfirmed(false);
            checkTransfer();
          }
          return;
        }
        // Stop the old workspace immediately; only /me establishes the next identity.
        if (linkPending.current) return;
        closeWorkspace("Session changed in another tab.");
        void validate();
      };
    }
    return () => {
      mounted.current = false; onAuthInvalid(null); onNetworkChange(null); onWorkspaceChanged(null);
      window.removeEventListener("pagehide", suspend);
      window.removeEventListener("pageshow", resume);
      window.removeEventListener("focus", focus);
      document.removeEventListener("visibilitychange", focus);
      window.removeEventListener("hashchange", hashLink);
      window.clearInterval(heartbeat); channel?.close(); channel = null;
    };
  }, [checkTransfer, closeWorkspace, validate]);

  function canLeaveEditor() {
    const leave = workspaceExit()?.leaveEditor;
    if (!leave) return true;
    return new Promise<boolean>(resolve => leave(() => resolve(true), () => {
      setAccountOpen(false); setPasswordError("");
      setLeaving(null);
      setConfirmDeletion(false);
      setRestorePreview(null);
      setRestoreConfirmed(false);
      setDeletionPassword("");
      setFields(v => ({ ...v, password: "", current_password: "" }));
      resolve(false);
    }));
  }

  function navigate(next: Screen) {
    linkPending.current = false; setLink({screen:next,token:""}); setError(""); setNotice("");
    setFields(v => ({ ...v, password: "", current_password: "" }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    if ((user || screen === "reset-password" || screen === "verify-email") && !validNewPassword(fields.password)) {
      if (user) setPasswordError("Use 15 to 128 characters.");
      else setError("Use 15 to 128 characters.");
      return;
    }
    if (user) { setPasswordError(""); await requestExit("password"); return; }
    const started = identityGeneration();
    setBusy(true); setError(""); setNotice("");
    try {
      await preCsrf();
      if (started !== identityGeneration()) return;
      if (screen === "login") {
        const session = await authRequest<Session>("/login", { email: fields.email, password: fields.password });
        if (!Number.isSafeInteger(session.workspace_revision)) throw Error("Workspace version unavailable");
        adoptSession(session);
        notifyOtherTabs();
      } else if (screen === "forgot" || screen === "resend") {
        await authRequest(screen === "forgot" ? "/password/forgot" : "/email/resend", { email: fields.email });
        setNotice("If eligible, you’ll receive a link."); return;
      } else if (screen === "verify-email" || screen === "reset-password") {
        await authRequest(screen === "verify-email" ? "/email/verify" : "/password/reset", { token, password: fields.password });
        navigate("login"); setNotice("Your password is set. Sign in to continue."); notifyOtherTabs();
      }
      setFields({ email: "", password: "", current_password: "" });
    } catch (cause) {
      if (started !== identityGeneration()) return;
      if (screen === "login" && cause instanceof ApiError && cause.code === "account_pending_deletion") {
        setPendingDeletion(cause.detail as PendingDeletion);
        setFields(value => ({ ...value, password: "" }));
      } else setError(message(cause));
    } finally { setBusy(false); }
  }

  type Exit = NonNullable<typeof leaving>;
  async function requestExit(action: Exit) {
    const started = identityGeneration();
    if (busy || !await canLeaveEditor() || started !== identityGeneration()) return;
    setError(""); setNotice(""); setLossWarning(false);
    if (workspaceExit()?.dirty && workspaceExit()?.busy) {
      setError("Finish your current workspace operation first."); return;
    }
    if (workspaceExit()?.dirty) setLeaving(action);
    else await finishExit(action, false);
  }

  async function finishExit(action: Exit, save: boolean) {
    if (busy) return;
    const started = identityGeneration();
    setBusy(true); setError("");
    try {
      const workspace = workspaceExit();
      if (save && (!workspace || !await workspace.save())) {
        if (started === identityGeneration()) setError("Could not save. Your changes are still here. Try again or cancel.");
        return;
      }
      if (!save && workspace?.dirty && !lossWarning) {
        try { await workspace.preserve(); }
        catch { if (started === identityGeneration()) setLossWarning(true); return; }
      }
      if (started !== identityGeneration()) return;
      if (action === "password") {
        await authRequest("/password/change", { current_password: fields.current_password, password: fields.password });
        closeWorkspace("Password changed. Sign in again.", false);
      } else if (action === "delete") {
        await authRequest("/account/deletion", { current_password: deletionPassword });
        closeWorkspace("Account scheduled for deletion. Sign in within 30 days to cancel.", false);
      } else {
        await authRequest("/logout", {});
        closeWorkspace("Signed out.", false);
      }
      notifyOtherTabs();
    } catch (cause) {
      if (started !== identityGeneration()) return;
      setLeaving(null); setLossWarning(false);
      if (action === "password") setPasswordError(message(cause));
      else setError(message(cause));
    } finally { setBusy(false); }
  }

  const alerts = <>{error && <p role="alert" className="error">{error}</p>}{notice && <p role="status">{notice}</p>}</>;
  const title = { login: "Sign in", register: "Registration is closed", forgot: "Reset your password", resend: "Resend verification",
    "verify-email": "Verify email and set password", "reset-password": "Set password" }[screen];
  const setup = screen === "verify-email" || screen === "reset-password";
  const invalidLink = setup && !/^[A-Za-z0-9_-]{32,128}$/.test(token);
  const form = <form onSubmit={event => void submit(event)}>
    <h1>{title}</h1>
    {(screen === "login" || screen === "register") && <p>Private beta. Registration is closed. Accounts are set up manually.</p>}
    {invalidLink && <p className="error" role="alert">{explanations.invalid_or_expired_token}</p>}
    {!invalidLink && screen !== "register" && <fieldset disabled={busy}>
      {!setup && <label>Email<input name="email" type="email" autoComplete="username" required maxLength={320}
        value={fields.email} onChange={e=>setFields({...fields,email:e.target.value})}/></label>}
      {(setup || screen === "login") && <label>{setup ? "New password (15–128 characters)" : "Password"}
        <input name="password" type="password" required autoComplete={setup ? "new-password" : "current-password"}
          value={fields.password} onChange={e=>setFields({...fields,password:e.target.value})}/></label>}
      {alerts}
      <div className="access-actions"><button type="submit">{busy ? "Please wait…" : setup || screen === "login" ? title : "Send email"}</button>{__GUEST_DEMO__ && screen==="login" && <DemoLink label="Try demo"/>}</div>
    </fieldset>}
    <nav aria-label="Account options">
      {(screen === "login" || screen === "reset-password") && <button type="button" disabled={busy} onClick={()=>navigate("forgot")}>Forgot password?</button>}
      {(screen === "login" || screen === "verify-email") && <button type="button" disabled={busy} onClick={()=>navigate("resend")}>Resend verification</button>}
      {screen !== "login" && <button type="button" disabled={busy} onClick={()=>navigate("login")}>Back to sign in</button>}
    </nav>
  </form>;

  async function cancelDeletion(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const started = identityGeneration();
    setBusy(true); setError("");
    try {
      await preCsrf();
      if (started !== identityGeneration()) return;
      await authRequest("/account/deletion/cancel", { email: fields.email, password: deletionPassword });
      setPendingDeletion(null);
      setNotice("Deletion canceled. Sign in to open your workspace.");
    } catch (cause) {
      if (started !== identityGeneration()) return;
      if (cause instanceof ApiError && cause.code === "deletion_window_closed") {
        setPendingDeletion(value => value && { ...value, can_cancel: false });
      }
      setError(message(cause));
    } finally {
      setDeletionPassword(""); setBusy(false);
    }
  }

  const deletionPasswordField = <label>Current password
    <input type="password" autoComplete="current-password" required
      value={deletionPassword} onChange={event => setDeletionPassword(event.target.value)} />
  </label>;
  const pendingForm = pendingDeletion && <div>
    <h1>Account scheduled for deletion</h1>
    <p>{fields.email}</p>
    <p>{pendingDeletion.can_cancel
      ? <>Your workspace is locked. You can cancel until <time dateTime={pendingDeletion.deletion_due_at}>{new Date(pendingDeletion.deletion_due_at).toLocaleString()}</time>.</>
      : "The cancellation deadline has passed."}</p>
    {alerts}
    {pendingDeletion.can_cancel && <form onSubmit={event => void cancelDeletion(event)}>
      <fieldset disabled={busy}>
        {deletionPasswordField}
        <button type="submit">Cancel account deletion</button>
      </fieldset>
    </form>}
    <button type="button" disabled={busy} onClick={() => {
      setPendingDeletion(null); setDeletionPassword(""); setError(""); setFields({ email:"", password:"", current_password:"" });
    }}>Back to sign in</button>
  </div>;

  async function exportData() {
    if (busy) return;
    const started = identityGeneration();
    setBusy(true);
    setError("");
    setNotice("");
    try {
      await downloadDataExport();
    } catch {
      if (started === identityGeneration()) setError("Could not download your data. Please try again.");
    } finally {
      setBusy(false);
    }
  }

  async function importData(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || busy || transferPending.current) return;
    const importForm = event.currentTarget;
    const file = new FormData(importForm).get("exportFile");
    if (!(file instanceof File)) return;

    const started = identityGeneration();
    transferPending.current = true;
    setBusy(true);
    setError("");
    setNotice(""); setProgress("Importing…");
    try {
      const workspace = workspaceExit();
      if (workspace?.busy) {
        setError("Finish your current workspace edits before importing.");
        return;
      }
      if (workspace?.dirty) { setError("Save or discard layout changes before importing."); return; }
      if (!await canLeaveEditor() || started !== identityGeneration()) return;
      const result = await importDataFile(file);
      if (started !== identityGeneration()) return;
      importForm.reset();
      channel?.postMessage({ type: "workspace-restored", userId: user.id });
      checkTransfer(`Import complete. Items: ${result.nodes}, connections: ${result.edges}, layouts: ${result.layouts}.`);
    } catch (cause) {
      if (started === identityGeneration() && !reconcile(cause, user.id)) {
        if (cause instanceof ApiError && cause.code === "plan_limit_exceeded") refreshPlan();
        setError(importErrorMessage(cause));
      }
    } finally {
      transferPending.current = false;
      setBusy(false); setProgress("");
    }
  }

  async function reviewRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const file = new FormData(event.currentTarget).get("restoreFile");
    if (!(file instanceof File) || !file.name) return;
    const started = identityGeneration();
    const id = ++previewId.current;
    setProgress("Checking file…"); setBusy(true); setError(""); setNotice(""); setRestoreConfirmed(false);
    try {
      const counts = await previewRestore(file);
      if (id === previewId.current && started === identityGeneration()) { setRestorePreview({ file, counts }); setAccountSection("data"); }
    } catch (cause) {
      if (id === previewId.current && started === identityGeneration()) setError(importErrorMessage(cause, "preview"));
    } finally {
      setBusy(false); setProgress("");
    }
  }

  async function confirmRestore(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!user || busy || transferPending.current || !restorePreview?.counts.eligibility.allowed || !restoreConfirmed) return;
    const id = previewId.current;
    if (!await canLeaveEditor() || id !== previewId.current || transferPending.current) return;
    if (workspaceExit()?.busy) {
      setError("Finish your current workspace edits before restoring.");
      return;
    }
    const started = identityGeneration();
    setBusy(true); setError(""); setNotice("");
    transferPending.current = true;
    try {
      setProgress("Replacing…");
      await restoreWorkspace(restorePreview.file);
      channel?.postMessage({ type: "workspace-restored", userId: user.id });
      if (started !== identityGeneration()) return;
      setRestorePreview(null); setRestoreConfirmed(false);
      checkTransfer("Workspace restored.");
    } catch (cause) {
      if (started === identityGeneration() && !reconcile(cause, user.id)) {
        setRestoreConfirmed(false);
        if (cause instanceof ApiError && cause.code === "plan_limit_exceeded") refreshPlan();
        setError(importErrorMessage(cause, "restore"));
      }
    } finally {
      transferPending.current = false;
      setBusy(false); setProgress("");
    }
  }

  function clearFile() {
    previewId.current++;
    setRestorePreview(null); setRestoreConfirmed(false); setError(""); setNotice("");
  }
  function closeSettings() {
    clearFile(); setPasswordError(""); setAccountOpen(false); setLeaving(null); setLossWarning(false);
    setConfirmDeletion(false); setDeletionPassword(""); setFields({ email:"", password:"", current_password:"" });
  }
  function back() {
    if (busy) return;
    setError(""); setNotice("");
    if (leaving) { setLeaving(null); setLossWarning(false); }
    else if (restorePreview) clearFile();
    else if (confirmDeletion) { setConfirmDeletion(false); setDeletionPassword(""); }
    else closeSettings();
  }

  if (checking || replacing) return <main className="gate"><p role="status">{checking ? "Checking session…" : "Loading workspace…"}</p></main>;
  if (user) return <AccountContext.Provider value={{ openAccount: () => { refreshPlan(); setAccountSection("profile"); setAccountOpen(true); setError(""); setNotice(""); } }}>
    {connectionError && <div className="connection-banner" role="status">Connection interrupted. Your workspace is still open. <button onClick={() => void validate()}>Retry</button></div>}
    <EntitlementContext.Provider value={{ plan, refresh: refreshPlan }}>
    {children(user, revision)}
    {uncertain && <AccountDialog busy={true} onClose={() => {}}>
      <h1>Check your workspace</h1>
      <p role="alert">We need to verify the saved data before you can make changes. No upload will be repeated.</p>
      <button onClick={() => void validate()}>Check saved workspace</button>
    </AccountDialog>}
    {accountOpen && !uncertain && <AccountDialog busy={busy} labelledBy="account-dialog-title" onClose={back}>
      {leaving ? <>
        <h1 id="account-dialog-title">Save your layout before signing out?</h1>
        <p>{leaving === "password" ? "Changing your password signs you out everywhere." : leaving === "delete" ? "Scheduling deletion locks your workspace." : "Only layout changes will be saved."}</p>
        {lossWarning ? <p role="alert" className="error">Local recovery is unavailable. Leaving now will lose your unsaved changes.</p>
          : <p>If you leave without saving, a recovery copy stays with this account on this device.</p>}
        {alerts}
        <button className="primary" disabled={busy} onClick={() => void finishExit(leaving,true)}>Save and sign out</button>
        <button disabled={busy} onClick={() => void finishExit(leaving,false)}>{lossWarning ? "Leave and lose changes" : "Leave without saving"}</button>
        <button disabled={busy} onClick={back}>Cancel</button>
      </> : restorePreview ? <>
        <h1 id="account-dialog-title">Replace your workspace?</h1>
        <p role="alert">All current workspace data and unsaved layout changes will be lost. This cannot be undone.</p>
        <p>{restorePreview.file.name}</p>
        <button type="button" disabled={busy} onClick={clearFile}>Choose another file</button>
        <ul>
          <li>Items: {restorePreview.counts.nodes}</li>
          <li>Connections: {restorePreview.counts.edges}</li>
          <li>Layouts: {restorePreview.counts.layouts}</li>
          <li>Positions: {restorePreview.counts.positions}</li>
          <li>Annotations: {restorePreview.counts.annotations}</li>
        </ul>
        {!restorePreview.counts.eligibility.allowed && <ul role="alert">
          {restorePreview.counts.eligibility.violations.map((violation, index) =>
            <li key={index}>{formatPlanViolation(violation, true)}</li>)}
        </ul>}
        {alerts}
        <button type="button" disabled={busy} onClick={() => void exportData()}>
          {error.startsWith("Could not download") ? "Retry download" : "Download current workspace (JSON)"}
        </button>
        <form onSubmit={event => void confirmRestore(event)}>
          <fieldset disabled={busy}>
            <label className="restore-confirmation"><input type="checkbox" required checked={restoreConfirmed} disabled={!restorePreview.counts.eligibility.allowed}
              onChange={event => setRestoreConfirmed(event.target.checked)} />
              I agree to replace my entire workspace.
            </label>
            <button className="restore-submit" type="submit" disabled={!restoreConfirmed || !restorePreview.counts.eligibility.allowed}>{progress || "Replace workspace"}</button>
            <button type="button" onClick={back}>Cancel</button>
          </fieldset>
        </form>
      </> : confirmDeletion ? <form onSubmit={event => { event.preventDefault(); void requestExit("delete"); }}>
        <h1 id="account-dialog-title">Delete your account?</h1>
        <p>Every session will be signed out and your workspace will be locked. You have 30 days to cancel before your account and workspace data can be permanently deleted.</p>
        {alerts}
        <fieldset disabled={busy}>
          {deletionPasswordField}
          <button className="restore-submit" type="submit">Schedule account deletion</button>
          <button type="button" onClick={back}>Cancel</button>
        </fieldset>
      </form> : <AccountSettings
          passwordError={passwordError}
          progress={progress}
          onFileChange={clearFile}
          displayName={user.display_name}
          email={user.email}
          section={accountSection}
          onSectionChange={section => {
            setAccountSection(section); setNotice(""); setError(""); setPasswordError("");
            setFields(v => ({ ...v, password:"", current_password:"" }));
          }}
          currentPassword={fields.current_password}
          newPassword={fields.password}
          onCurrentPasswordChange={value => setFields(fields => ({ ...fields, current_password: value }))}
          onNewPasswordChange={value => setFields(fields => ({ ...fields, password: value }))}
          onPasswordSubmit={event => void submit(event)}
          error={error}
          notice={notice}
          busy={busy}
          onExport={() => void exportData()}
          onImport={event => void importData(event)}
          onRestorePreview={event => void reviewRestore(event)}
          onDeleteAccount={() => {
            setAccountSection("danger"); setConfirmDeletion(true); setError(""); setNotice("");
            setFields(value => ({ ...value, password: "", current_password: "" }));
          }}
          onSignOut={() => void requestExit("logout")}
          onBackToWorkspace={closeSettings}
        />}
    </AccountDialog>}
    </EntitlementContext.Provider>
  </AccountContext.Provider>;
  return <main className="gate"><section className="auth-card">
    <img src={logo} alt="My Way" />
    {screen === "login" && !pendingForm && !connectionError && <header>
      <h2>Your life, piece by piece.</h2>
      <p>A private space to map the people, places and moments in your life and see how they connect.</p>
    </header>}
    {connectionError ? <><h1>Cannot connect to My Way</h1><button onClick={() => void validate()}>Try again</button> {__GUEST_DEMO__ && <DemoLink label="Try demo"/>}</> : pendingForm ?? form}
    <footer><HelpLinks/></footer>
  </section></main>;
}
