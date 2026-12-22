const assert = require("node:assert/strict");
const path = require("node:path");
const fs = require("node:fs");
const vm = require("node:vm");
const { createRequire } = require("node:module");
const mobileRequire = createRequire(path.resolve(__dirname, "../package.json"));
const { createClient } = mobileRequire("@supabase/supabase-js");
const ts = mobileRequire("typescript");
const source = fs.readFileSync(
  path.resolve(__dirname, "../lib/auth/session-listener.ts"),
  "utf8",
);
const compiled = ts.transpileModule(source, {
  compilerOptions: {
    module: ts.ModuleKind.CommonJS,
    target: ts.ScriptTarget.ES2020,
  },
}).outputText;
const compiledModule = { exports: {} };
vm.runInNewContext(compiled, {
  module: compiledModule,
  exports: compiledModule.exports,
});
const { listenForSession } = compiledModule.exports;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const tables = ["schedules", "profiles", "news_articles", "events"];

// All credentials and data are inert fixtures. Every HTTP request is handled
// in memory: no user credentials, production data, or external requests.
function fixtureSession(expired) {
  return {
    access_token: "inert-local-fixture-token",
    refresh_token: "inert-local-fixture-refresh",
    expires_at: Math.floor(Date.now() / 1000) + (expired ? -60 : 3600),
    expires_in: 3600,
    token_type: "bearer",
    user: { id: "fixture-user", aud: "authenticated", role: "authenticated" },
  };
}

async function run({
  label,
  authenticated = true,
  expired = false,
  deferred = false,
  lateListener = false,
  reusedStore,
}) {
  const storageKey = "mobile-startup-repro";
  const store =
    reusedStore ||
    new Map(
      authenticated
        ? [[storageKey, JSON.stringify(fixtureSession(expired))]]
        : [],
    );
  const events = [],
    requests = [],
    settled = [];
  const started = performance.now();
  let profileLoadsStarted = 0,
    profileLoadsCompleted = 0;
  let sessionResolved = false;
  const client = createClient(
    "https://mobile-startup-repro.invalid",
    "inert-local-api-key",
    {
      auth: {
        storageKey,
        autoRefreshToken: true,
        persistSession: true,
        detectSessionInUrl: false,
        storage: {
          getItem: async (key) => {
            await delay(5);
            return store.get(key) || null;
          },
          setItem: async (key, value) => {
            store.set(key, value);
          },
          removeItem: async (key) => {
            store.delete(key);
          },
        },
      },
      global: {
        fetch: async (input) => {
          const url = new URL(String(input));
          if (url.hostname !== "mobile-startup-repro.invalid")
            throw Error("External HTTP prohibited");
          requests.push(url.pathname);
          await delay(2);
          if (url.pathname === "/auth/v1/token")
            return new Response(JSON.stringify(fixtureSession(false)), {
              status: 200,
              headers: { "Content-Type": "application/json" },
            });
          const data = url.searchParams.get("id")
            ? { id: "fixture-user" }
            : [{ id: "fixture-row" }];
          return new Response(JSON.stringify(data), {
            status: 200,
            headers: { "Content-Type": "application/json" },
          });
        },
      },
    },
  );
  // Realtime transport is unrelated to this test; do not open any sockets.
  client.realtime.setAuth = async () => {};
  if (lateListener) await client.auth.initialize();
  const readProfile = async () => {
    profileLoadsStarted++;
    const result = await client
      .from("profiles")
      .select("*")
      .eq("id", "fixture-user")
      .single();
    profileLoadsCompleted++;
    return result;
  };
  void client.auth.getSession().then(async ({ data: { session } }) => {
    if (session?.user) await readProfile();
    sessionResolved = true;
  });
  const callback = deferred
    ? (event, session) => {
        events.push(event);
        if (session?.user)
          setTimeout(() => {
            void readProfile();
          }, 0);
      }
    : async (event, session) => {
        events.push(event);
        if (session?.user) await readProfile();
      };
  const unsubscribe = deferred
    ? listenForSession(client.auth, async (session, event) => {
        events.push(event);
        if (session?.user) await readProfile();
      })
    : (() => {
        const {
          data: { subscription },
        } = client.auth.onAuthStateChange(callback);
        return () => subscription.unsubscribe();
      })();
  for (const table of tables)
    void client
      .from(table)
      .select("id")
      .limit(1)
      .then(() => {
        settled.push({ table, ms: Math.round(performance.now() - started) });
      });
  await delay(500);
  unsubscribe();
  await client.auth.stopAutoRefresh();
  const result = {
    label,
    elapsedObservationMs: 500,
    events,
    sessionResolved,
    pagesResolved: settled.length,
    pageCompletionMs: settled.map((x) => x.ms),
    profileLoadsStarted,
    profileLoadsCompleted,
    requestsSent: requests.length,
    restRequestsSent: requests.filter((p) => p.startsWith("/rest/")).length,
    refreshRequests: requests.filter((p) => p === "/auth/v1/token").length,
    storedSessionFresh:
      !!store.get(storageKey) &&
      JSON.parse(store.get(storageKey)).expires_at > Date.now() / 1000,
  };
  assert.equal(
    result.pagesResolved,
    deferred || lateListener || !authenticated ? 4 : 0,
    label,
  );
  if (deferred)
    assert.equal(
      profileLoadsCompleted,
      profileLoadsStarted,
      "Deferred profile queries must actually finish",
    );
  console.log(JSON.stringify(result));
  return { store, result };
}

(async () => {
  await run({ label: "fresh session, current async listener" });
  const expired = await run({
    label: "expired session, current async listener",
    expired: true,
  });
  await run({
    label: "immediate restart after refreshed session was persisted",
    reusedStore: expired.store,
    lateListener: true,
  });
  await run({
    label: "fresh session, listener registered after initialization",
    lateListener: true,
  });
  await run({ label: "guest, current async listener", authenticated: false });
  await run({
    label: "fresh session, production session listener",
    deferred: true,
  });
  await run({
    label: "expired session, production session listener",
    expired: true,
    deferred: true,
  });
})().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
