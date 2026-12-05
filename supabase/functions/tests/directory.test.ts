import { assertEquals, assertRejects } from "jsr:@std/assert@1.0.13";
import { HttpError } from "../_shared/http.ts";
import { requireSession } from "../_shared/connect.ts";
import {
  connectUserIdParam,
  type DirectoryDeps,
  enrichDirectory,
  fetchConnectDirectory,
  listDirectory,
  searchParam,
  verifyConnectLink,
} from "../studio-api/directory.ts";

Deno.env.set("CONNECT_URL", "https://connect.test/");
Deno.env.set("CONNECT_ANON_KEY", "sb_publishable_test");

const ALICE = "11111111-1111-4111-8111-111111111111";
const BOB = "22222222-2222-4222-8222-222222222222";
const TOKEN = "header.payload.sig";

const people = [
  { id: ALICE, full_name: "Alice Mbuyi", job_title: "Superviseur", email: "alice@gis.cd" },
  { id: BOB, full_name: "Bob Kasongo", job_title: null, email: "bob@gis.cd" },
];

/** Simule Connect : enregistre les requêtes et renvoie la réponse donnée. */
function mockConnect(status: number, body: unknown): Request[] {
  const calls: Request[] = [];
  globalThis.fetch = (input: string | URL | Request, init?: RequestInit) => {
    calls.push(new Request(input, init));
    return Promise.resolve(new Response(JSON.stringify(body), { status }));
  };
  return calls;
}

function deps(links: { connect_user_id: string; matricule: string }[] = []): DirectoryDeps {
  return {
    links: () => Promise.resolve(links),
    linkedMatricule: (id) => Promise.resolve(links.find((l) => l.connect_user_id === id)?.matricule ?? null),
  };
}

async function expectStatus(p: Promise<unknown>, status: number, code?: string): Promise<HttpError> {
  const err = await assertRejects(() => p, HttpError);
  assertEquals(err.status, status);
  if (code) assertEquals(err.code, code);
  return err;
}

Deno.test("directory.list : appel de connect.list_staff_directory avec le jeton de l'utilisateur", async () => {
  const calls = mockConnect(200, people);
  const res = await listDirectory(TOKEN, { search: "  ali " }, deps());
  assertEquals(calls.length, 1);
  const req = calls[0];
  assertEquals(req.method, "POST");
  assertEquals(req.url, "https://connect.test/rest/v1/rpc/list_staff_directory");
  assertEquals(req.headers.get("authorization"), `Bearer ${TOKEN}`);
  assertEquals(req.headers.get("apikey"), "sb_publishable_test");
  assertEquals(req.headers.get("content-profile"), "connect");
  assertEquals(req.headers.get("accept-profile"), "connect");
  assertEquals(await req.json(), { p_search: "ali", p_limit: 200 });
  assertEquals(res.people.length, 2);
});

Deno.test("directory.list : enrichit avec already_badged et matricule", async () => {
  mockConnect(200, people);
  const res = await listDirectory(TOKEN, {}, deps([{ connect_user_id: ALICE, matricule: "GIS-2026-001" }]));
  assertEquals(res.people[0].already_badged, true);
  assertEquals(res.people[0].matricule, "GIS-2026-001");
  assertEquals(res.people[1].already_badged, false);
  assertEquals(res.people[1].matricule, null);
});

Deno.test("directory.list : recherche absente, bornée à 100 caractères, type vérifié", async () => {
  const calls = mockConnect(200, []);
  await listDirectory(TOKEN, {}, deps());
  assertEquals((await calls[0].json()).p_search, null);
  assertEquals(searchParam("x".repeat(250))?.length, 100);
  assertEquals(searchParam("   "), null);
  assertEquals(searchParam("a\u0000b"), "a b");
  await expectStatus(listDirectory(TOKEN, { search: 42 }, deps()), 400);
});

Deno.test("directory.list : traduction des erreurs Connect", async () => {
  mockConnect(401, { message: "JWT expired" });
  await expectStatus(fetchConnectDirectory(TOKEN, null), 401, "UNAUTHENTICATED");
  // Rôle refusé par connect.list_staff_directory (42501 → 403) : ne déconnecte pas le studio.
  mockConnect(403, { code: "42501", message: "Accès réservé à la Direction et aux superviseurs." });
  await expectStatus(fetchConnectDirectory(TOKEN, null), 403, "DIRECTORY_FORBIDDEN");
  mockConnect(500, { message: "boom" });
  await expectStatus(fetchConnectDirectory(TOKEN, null), 502, "CONNECT_UNAVAILABLE");
  mockConnect(200, { not: "an array" });
  await expectStatus(fetchConnectDirectory(TOKEN, null), 502, "CONNECT_UNAVAILABLE");
  globalThis.fetch = () => Promise.reject(new TypeError("network down"));
  await expectStatus(fetchConnectDirectory(TOKEN, null), 502, "CONNECT_UNAVAILABLE");
});

Deno.test("directory.list : ignore les lignes mal formées", async () => {
  mockConnect(200, [...people, { id: "pas-un-uuid", full_name: "X" }, null]);
  const list = await fetchConnectDirectory(TOKEN, null);
  assertEquals(list.map((p) => p.id), [ALICE, BOB]);
  assertEquals(enrichDirectory(list, []).every((p) => !p.already_badged), true);
});

Deno.test("staff.save : identifiant Connect validé (uuid)", () => {
  assertEquals(connectUserIdParam(undefined), null);
  assertEquals(connectUserIdParam(""), null);
  assertEquals(connectUserIdParam(ALICE.toUpperCase()), ALICE);
  for (const bad of ["abc", 12, "11111111-1111-4111-8111-11111111111", "'; drop table--"]) {
    try {
      connectUserIdParam(bad);
      throw new Error(`accepté : ${bad}`);
    } catch (err) {
      assertEquals((err as HttpError).status, 400);
    }
  }
});

Deno.test("staff.save : lien accepté si la personne figure dans l'annuaire", async () => {
  const calls = mockConnect(200, people);
  const person = await verifyConnectLink(TOKEN, BOB, deps());
  assertEquals(person.full_name, "Bob Kasongo");
  // Relecture serveur de l'annuaire complet (plafond de la fonction Connect).
  assertEquals(await calls[0].json(), { p_search: null, p_limit: 500 });
});

Deno.test("staff.save : doublon refusé (409) sans interroger Connect", async () => {
  const calls = mockConnect(200, people);
  const err = await expectStatus(
    verifyConnectLink(TOKEN, ALICE, deps([{ connect_user_id: ALICE, matricule: "GIS-2026-001" }])),
    409,
    "ALREADY_BADGED",
  );
  assertEquals(err.message, "Cette personne a déjà un badge (matricule GIS-2026-001).");
  assertEquals(calls.length, 0);
});

Deno.test("staff.save : identifiant absent de l'annuaire refusé", async () => {
  mockConnect(200, people);
  await expectStatus(verifyConnectLink(TOKEN, "33333333-3333-4333-8333-333333333333", deps()), 400, "CONNECT_USER_UNKNOWN");
});

Deno.test("staff.save : rôle refusé par Connect", async () => {
  mockConnect(403, { code: "42501" });
  await expectStatus(verifyConnectLink(TOKEN, BOB, deps()), 403, "DIRECTORY_FORBIDDEN");
});

Deno.test("requireSession renvoie le jeton validé et réutilise le cache", async () => {
  const calls = mockConnect(200, [{ id: ALICE, full_name: "Alice", app_role: "supervisor", is_active: true, must_change_password: false }]);
  const request = () => new Request("https://fn.test/studio-api", { method: "POST", headers: { Authorization: "Bearer cache.test.token" } });
  const first = await requireSession(request());
  const second = await requireSession(request());
  assertEquals(first.token, "cache.test.token");
  assertEquals(second.actor, first.actor);
  assertEquals(first.actor.role, "operateur");
  assertEquals(calls.length, 1);
});
