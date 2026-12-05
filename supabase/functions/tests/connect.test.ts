import { assertEquals, assertRejects } from "jsr:@std/assert@1.0.13";
import { requireActor, requireDirection, studioRoleFor } from "../_shared/connect.ts";
import { HttpError } from "../_shared/http.ts";

Deno.env.set("CONNECT_URL", "https://connect.test");
Deno.env.set("CONNECT_ANON_KEY", "sb_publishable_test");

const realFetch = globalThis.fetch;
let counter = 0;

/** Simule connect.my_profile() et renvoie le jeton (unique, pour éviter le cache). */
function mockConnect(status: number, body: unknown): { token: string; calls: Request[] } {
  const calls: Request[] = [];
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
    calls.push(new Request(input, init));
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  };
  counter++;
  return { token: `header.payload${counter}.sig`, calls };
}

function req(token?: string): Request {
  return new Request("https://fn.test/studio-api", {
    method: "POST",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
}

const profile = (over: Record<string, unknown> = {}) => [{
  id: "8c1d6f7e-0000-4000-8000-000000000001",
  full_name: "Directeur Test",
  app_role: "dg",
  is_active: true,
  must_change_password: false,
  ...over,
}];

async function expectStatus(p: Promise<unknown>, status: number, code?: string) {
  const err = await assertRejects(() => p, HttpError);
  assertEquals(err.status, status);
  if (code) assertEquals(err.code, code);
}

Deno.test("correspondance des rôles Connect", () => {
  assertEquals(studioRoleFor("dg"), "direction");
  assertEquals(studioRoleFor("supervisor"), "operateur");
  assertEquals(studioRoleFor("team_lead"), "operateur");
  for (const r of ["staff", "admin", "agent", "", "DG"]) assertEquals(studioRoleFor(r), null, r);
});

Deno.test("jeton absent ou malformé : 401", async () => {
  await expectStatus(requireActor(req()), 401, "UNAUTHENTICATED");
  await expectStatus(requireActor(req("bad token with spaces")), 401, "UNAUTHENTICATED");
});

Deno.test("Connect refuse le jeton : 401", async () => {
  const { token } = mockConnect(401, { message: "JWT expired" });
  await expectStatus(requireActor(req(token)), 401, "UNAUTHENTICATED");
});

Deno.test("rôle staff refusé : 403", async () => {
  const { token } = mockConnect(200, profile({ app_role: "staff" }));
  await expectStatus(requireActor(req(token)), 403, "FORBIDDEN_ROLE");
});

Deno.test("compte inactif (aucune ligne) : 403", async () => {
  const { token } = mockConnect(200, []);
  await expectStatus(requireActor(req(token)), 403, "INACTIVE");
});

Deno.test("mot de passe à changer : 403", async () => {
  const { token } = mockConnect(200, profile({ must_change_password: true }));
  await expectStatus(requireActor(req(token)), 403, "MUST_CHANGE_PASSWORD");
});

Deno.test("Connect en erreur : 502", async () => {
  const { token } = mockConnect(500, {});
  await expectStatus(requireActor(req(token)), 502, "CONNECT_UNAVAILABLE");
});

Deno.test("DG accepté, appel Connect correct, cache de 60 s", async () => {
  const { token, calls } = mockConnect(200, profile());
  const actor = await requireActor(req(token));
  assertEquals(actor.role, "direction");
  assertEquals(actor.name, "Directeur Test");
  assertEquals(calls.length, 1);
  const call = calls[0];
  assertEquals(call.url, "https://connect.test/rest/v1/rpc/my_profile");
  assertEquals(call.headers.get("authorization"), `Bearer ${token}`);
  assertEquals(call.headers.get("apikey"), "sb_publishable_test");
  assertEquals(call.headers.get("content-profile"), "connect");
  assertEquals(call.headers.get("accept-profile"), "connect");
  await requireActor(req(token));
  assertEquals(calls.length, 1);
});

Deno.test("superviseur : opérateur, actions Direction refusées", async () => {
  const { token } = mockConnect(200, profile({ app_role: "supervisor", full_name: null }));
  const actor = await requireActor(req(token));
  assertEquals(actor.role, "operateur");
  assertEquals(actor.name, "Utilisateur GIS");
  try {
    requireDirection(actor);
    throw new Error("aurait dû échouer");
  } catch (err) {
    assertEquals((err as HttpError).status, 403);
  }
  globalThis.fetch = realFetch;
});
