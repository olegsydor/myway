import {HelpLinks} from "../shell/HelpDialog"
import { layoutLimitMessage, useEntitlements } from "./entitlements.ts";
import { profileLabel } from "./profile.ts";
import { workspaceExit } from "./workspaceLifecycle.ts";
import { useEffect, useRef, type FormEvent, type KeyboardEvent } from "react";

export type AccountSection = "profile" | "data" | "danger";

interface AccountSettingsProps {
  displayName: string;
  email: string;
  section: AccountSection;
  onSectionChange: (section: AccountSection) => void;
  currentPassword: string;
  newPassword: string;
  onCurrentPasswordChange: (value: string) => void;
  onNewPasswordChange: (value: string) => void;
  onPasswordSubmit: (event: FormEvent<HTMLFormElement>) => void;
  error: string;
  notice: string;
  busy: boolean;
  progress?: string;
  onFileChange?: () => void;
  passwordError?: string;
  onExport: () => void;
  onImport: (event: FormEvent<HTMLFormElement>) => void;
  onRestorePreview: (event: FormEvent<HTMLFormElement>) => void;
  onDeleteAccount: () => void;
  onSignOut: () => void;
  onBackToWorkspace: () => void;
}

const sections: { id: AccountSection; label: string }[] = [
  { id: "profile", label: "Profile & Security" },
  { id: "data", label: "Your Data" },
  { id: "danger", label: "Danger Zone" },
];

const sectionIds: Record<AccountSection, { tab: string; panel: string }> = {
  profile: { tab: "account-tab-profile", panel: "account-panel-profile" },
  data: { tab: "account-tab-data", panel: "account-panel-data" },
  danger: { tab: "account-tab-danger", panel: "account-panel-danger" },
};

export function AccountSettings(props: AccountSettingsProps) {
  const { plan } = useEntitlements();
  const { name, initials } = profileLabel(props.displayName);
  const workspace = workspaceExit();
  const fileLimits = plan && `Up to ${plan.limits.layouts} layouts` +
    (plan.plan === "free" ? `, ${plan.limits.nodes} items and ${plan.limits.annotations_per_layout} annotations per layout.` : ".");
  const tabs = useRef<Array<HTMLButtonElement | null>>([]);

  const feedback = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (props.error || props.notice) feedback.current?.scrollIntoView?.({ block:"nearest" });
  }, [props.error, props.notice]);

  function moveTab(event: KeyboardEvent<HTMLButtonElement>, current: AccountSection) {
    const index = sections.findIndex(item => item.id === current);
    let next: number | null = null;
    if (event.key === "ArrowRight" || event.key === "ArrowDown") next = (index + 1) % sections.length;
    else if (event.key === "ArrowLeft" || event.key === "ArrowUp") next = (index - 1 + sections.length) % sections.length;
    else if (event.key === "Home") next = 0;
    else if (event.key === "End") next = sections.length - 1;
    if (next === null) return;
    event.preventDefault();
    const section = sections[next].id;
    props.onSectionChange(section);
    tabs.current[next]?.focus();
  }

  return <div className="account-settings">
    <header className="account-settings__header">
      <h1 id="account-dialog-title">Account Settings</h1>
      <button type="button" aria-label="Close settings" disabled={props.busy} onClick={props.onBackToWorkspace}>×</button>
    </header>
    <div className="account-settings__identity" aria-label="Account details">
      <b>{initials}</b>
      <div>
        {name.length > 35 ? <details>
          <summary title={name}><strong>{name}</strong></summary>
        </details> : <strong>{name}</strong>}
        <span>{props.email}</span>
      </div>
    </div>

    <div className="account-settings__tabs" role="tablist" aria-label="Account settings sections">
      {sections.map((item, index) => <button
        key={item.id}
        ref={element => { tabs.current[index] = element; }}
        id={sectionIds[item.id].tab}
        type="button"
        role="tab"
        aria-controls={sectionIds[item.id].panel}
        aria-selected={props.section === item.id}
        tabIndex={props.section === item.id ? 0 : -1}
        disabled={props.busy}
        onClick={() => props.onSectionChange(item.id)}
        onKeyDown={event => moveTab(event, item.id)}
      >{item.label}</button>)}
    </div>

    <div ref={feedback} className="account-settings__feedback" aria-live="off">
      {props.error && <p role="alert" className="error">{props.error}</p>}
      {props.progress && <p role="status">{props.progress}</p>}
      {props.notice && <p role="status">{props.notice}</p>}
    </div>

    <section id={sectionIds.profile.panel} role="tabpanel" aria-labelledby={sectionIds.profile.tab} hidden={props.section !== "profile"}>
      <div className="account-settings__card">
        <h2>Plan &amp; Usage</h2>
        {!plan ? <p>Plan information is temporarily unavailable</p> : <>
          <strong>{plan.plan === "pro"
            ? plan.source === "early_tester" && !plan.expires_at ? "Pro · Early tester access" : "Pro"
            : "Free"}</strong>
          <span> · Layouts: {plan.usage.layouts} of {plan.limits.layouts}</span>
          <p>Items: {plan.usage.nodes}{plan.limits.nodes === null ? " (no plan limit)" : ` of ${plan.limits.nodes}`}
            {" · "}Annotations: {workspace?.annotationCount ?? "–"}{plan.limits.annotations_per_layout === null ? " (no plan limit)"
              : ` of ${plan.limits.annotations_per_layout}`} in {workspace?.layoutName ?? "current layout"}</p>
          {plan.usage.layouts > plan.limits.layouts && <p>Existing layouts remain available. {layoutLimitMessage(plan.limits.layouts)}</p>}
          {plan.expires_at && <p>Access ends {new Intl.DateTimeFormat(undefined, {
            dateStyle: "medium", timeStyle: "short",
          }).format(new Date(plan.expires_at))}</p>}
        </>}
      </div>
      <div className="account-settings__card">
        <h2>Password</h2>
        <details open={props.passwordError ? true : undefined}>
          <summary>Change password</summary>
          <form onSubmit={props.onPasswordSubmit}>
            <fieldset disabled={props.busy}>
              <label>Current password
                <input name="current_password" type="password" autoComplete="current-password" required
                  value={props.currentPassword} onChange={event => props.onCurrentPasswordChange(event.target.value)} />
              </label>
              <label>New password (15–128 characters)
                <input name="password" type="password" autoComplete="new-password" required
                  value={props.newPassword} onChange={event => props.onNewPasswordChange(event.target.value)} />
              </label>
              {props.passwordError && <span role="alert" className="error">{props.passwordError}</span>}
              <button type="submit">{props.busy ? "Please wait…" : "Change password and sign out"}</button>
            </fieldset>
          </form>
        </details>
      </div>
      <div className="account-settings__card">
        <h2>Session</h2>
        <p>Sign out of My Way on this device. Your workspace recovery stays with your account.</p>
        <button type="button" className="account-settings__secondary" disabled={props.busy} onClick={props.onSignOut}>Sign out</button>
      </div>
    </section>

    <section id={sectionIds.data.panel} role="tabpanel" aria-labelledby={sectionIds.data.tab} hidden={props.section !== "data"}>
      <div className="account-settings__card">
        <h2>Export workspace</h2>
        <p>Unsaved changes aren’t included. Keep this file private.</p>
        <button type="button" disabled={props.busy} onClick={props.onExport}>{props.error.startsWith("Could not download") ? "Retry download" : "Download my data (JSON)"}</button>
      </div>
      <div className="account-settings__card">
        <details name="transfer">
          <summary>Import into an empty account</summary>
          <p>Only an empty workspace with no layouts or just the original default Main qualifies.</p>
          <p>My Way JSON · 64 MiB maximum. {fileLimits}</p>
          <form onSubmit={props.onImport}>
            <fieldset disabled={props.busy}>
              <label>My Way export file
                <input name="exportFile" type="file" onChange={props.onFileChange} accept=".json,application/json" required />
              </label>
              <button type="submit">Import data (JSON)</button>
              <button type="button" onClick={event => {
                event.currentTarget.closest("form")?.reset();
                event.currentTarget.closest("details")?.removeAttribute("open");
                props.onFileChange?.();
              }}>Back</button>
            </fieldset>
          </form>
        </details>
      </div>
      <div className="account-settings__card account-settings__card--restore">
        <details name="transfer">
          <summary>Restore / Replace workspace</summary>
          <p className="account-settings__warning">Preview a My Way JSON file up to 64 MiB before replacing the entire workspace.</p>

          <form onSubmit={props.onRestorePreview}>
            <fieldset disabled={props.busy && props.progress !== "Checking file…"}>
              <label>Restore from a My Way JSON export
                <input name="restoreFile" type="file" onChange={props.onFileChange} accept=".json,application/json" required />
              </label>
              <button type="submit" disabled={props.busy}>Preview restore</button>
            </fieldset>
          </form>
        </details>
      </div>
    </section>

    <section id={sectionIds.danger.panel} role="tabpanel" aria-labelledby={sectionIds.danger.tab} hidden={props.section !== "danger"}>
      <div className="account-settings__card account-settings__danger">
        <h2>Delete account</h2>
        <p>Schedule your account and workspace for deletion. You can cancel within 30 days.</p>
        <button type="button" disabled={props.busy} onClick={props.onExport}>{props.error.startsWith("Could not download") ? "Retry download" : "Download current workspace (JSON)"}</button>{" "}
        <button type="button" className="account-settings__danger-button" disabled={props.busy} onClick={props.onDeleteAccount}>Delete account</button>
      </div>
    </section>

    <footer className="account-settings__footer">
      <button type="button" className="account-settings__secondary" disabled={props.busy} onClick={props.onBackToWorkspace}>Back to workspace</button>
      <HelpLinks account/>
    </footer>
  </div>;
}
