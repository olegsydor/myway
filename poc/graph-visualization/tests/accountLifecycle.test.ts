import assert from "node:assert/strict";
import test from "node:test";
import { profileLabel, validNewPassword } from "../src/auth/profile.ts";
import { authRequest, invalidateWorkspace, onAuthInvalid, request, setIdentity, StaleRequest } from "../src/auth/http.ts";
import { workspaceIsDirty } from "../src/shared/persistentLayouts.ts";
import { previewRestore } from "../src/auth/dataImport.ts";

test("initials use first and last names and a neutral fallback", () => {
  assert.deepEqual(profileLabel("  Марія   Леся   Гай  "), {name:"Марія   Леся   Гай", initials:"МГ"});
  assert.equal(profileLabel("Ліля").initials, "Л");
  assert.equal(profileLabel("Я".repeat(255)).name.length, 255);
  assert.deepEqual(profileLabel("  "), {name:"Account", initials:"A"});
});

test("new password limits count Unicode code points, preserving whitespace", () => {
  for (const n of [14,15,128,129]) {
    assert.equal(validNewPassword("🌿".repeat(n)), n >= 15 && n <= 128);
  }
  assert.ok(validNewPassword(" " + "a".repeat(14)));
});

test("an empty first visit needs no recovery or save before import", () => {
  assert.equal(workspaceIsDirty([], [], null), false);
  assert.equal(workspaceIsDirty([{data:{originalId:1},position:{x:1,y:2}}], [], null), true);
});

test("connection loss keeps identity and requires same-session validation before write", async t => {
  setIdentity(1, "a");
  t.after(() => { setIdentity(null,null); onAuthInvalid(null); });
  const paths: string[] = [];
  let invalid = false;
  onAuthInvalid(() => { invalid = true; });
  t.mock.method(globalThis,"fetch",async (path:string) => {
    paths.push(path);
    if (path === "/api/graph") throw new TypeError("offline");
    return Response.json({user:{id:2},csrf_token:"b"});
  });
  await assert.rejects(request("/api/graph"), /offline/);
  assert.equal(invalid,false);
  await assert.rejects(request("/api/nodes",{method:"POST"}),StaleRequest);
  assert.deepEqual(paths,["/api/graph","/api/auth/me"]);
  assert.ok(invalid);
});

test("authenticated password change handles expiry, invalid login stays public", async t => {
  t.after(() => { setIdentity(null,null); onAuthInvalid(null); });
  let count = 0;
  onAuthInvalid(() => { count++; });
  t.mock.method(globalThis,"fetch",async () => Response.json({detail:"session_expired"},{status:401}));
  await assert.rejects(authRequest("/login",{}));
  assert.equal(count,0);
  setIdentity(1,"a");
  await assert.rejects(authRequest("/password/change",{}));
  assert.equal(count,1);
});

test("replacement rejects late restore preview even when the owner stays the same", async t => {
  setIdentity(1,"a");
  t.after(() => setIdentity(null,null));
  t.mock.method(globalThis,"fetch",async () => {
    invalidateWorkspace();
    return Response.json({eligibility:{allowed:true,violations:[]}});
  });
  await assert.rejects(previewRestore(new File(["{}"],"map.json")),StaleRequest);
});

test("open Search is scoped to one account and ignores unowned browser preferences", async () => {
  const {initialPanelPreference,rememberPanelPreference} = await import("../src/shell/workspacePanelState.ts");
  const values = new Map<string,string>();
  const storage = {getItem:(k:string)=>values.get(k) ?? null, setItem:(k:string,v:string)=>values.set(k,v)};
  const open = {open:true,graphView:"search"} as const;
  rememberPanelPreference(open,storage);
  rememberPanelPreference(open,storage,"A");
  assert.equal(initialPanelPreference(1280,storage,"B").preference.open,false);
  assert.deepEqual(initialPanelPreference(1280,storage,"A").preference,open);
});

test("uncertain transfer blocks writes until a read verifies the revision", async t => {
  const { pauseWorkspaceWrites, onWorkspaceChanged } = await import("../src/auth/http.ts");
  setIdentity(1, "a", 4);
  t.after(() => { onWorkspaceChanged(null); setIdentity(null, null); });
  let changed = false;
  onWorkspaceChanged(() => { changed = true; });
  const fetch = t.mock.method(globalThis, "fetch", async (_path, init) => {
    assert.equal(init.headers.get("X-Workspace-Revision"), "4");
    return Response.json({detail:"workspace_changed"}, {status:409});
  });
  pauseWorkspaceWrites(true);
  await assert.rejects(request("/api/nodes", {method:"POST"}), StaleRequest);
  assert.equal(fetch.mock.callCount(), 0);
  await assert.rejects(request("/api/graph"), /workspace_changed/);
  assert.ok(changed);
});
