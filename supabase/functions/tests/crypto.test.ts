import { assert, assertEquals, assertRejects, assertThrows } from "jsr:@std/assert@1.0.13";
import {
  documentMessage,
  hmacHex,
  MIN_SECRET_LENGTH,
  normalizeShortCode,
  shortCode,
  signingSecret,
  timingSafeEqual,
} from "../_shared/crypto.ts";
import { HttpError } from "../_shared/http.ts";

Deno.test("hmacHex : vecteur RFC 4231 n°2", async () => {
  assertEquals(
    await hmacHex("Jefe", "what do ya want for nothing?"),
    "5bdcc146bf60754e6a042426089575c75a003f089d2739839dec58b964ec3843",
  );
});

Deno.test("documentMessage : champs signés dans un ordre fixe, versionné", () => {
  assertEquals(
    documentMessage({
      reference: "GIS-3D-2026-001",
      type_doc: "CERTIFICAT_3D",
      client_nom: "Hôtel X",
      date_intervention: "2026-12-05",
    }),
    "v2|GIS-3D-2026-001|CERTIFICAT_3D|Hôtel X|2026-12-05",
  );
});

Deno.test("une modification du client change l'empreinte", async () => {
  const base = { reference: "GIS-OM-2026-004", type_doc: "ORDRE_MISSION", date_intervention: "2026-12-05" };
  const a = await hmacHex("s".repeat(48), documentMessage({ ...base, client_nom: "Client A" }));
  const b = await hmacHex("s".repeat(48), documentMessage({ ...base, client_nom: "Client B" }));
  assertEquals(a.length, 64);
  assert(a !== b);
});

Deno.test("shortCode et normalizeShortCode se répondent", () => {
  const hash = "abcdef0123456789".repeat(4);
  assertEquals(shortCode(hash), "ABCD-EF01-2345");
  assertEquals(normalizeShortCode(" abcd ef01-2345 "), hash.slice(0, 12));
  assertEquals(normalizeShortCode("ABCD-EF01-2345"), hash.slice(0, 12));
  assertEquals(normalizeShortCode("<script>"), "c");
});

Deno.test("timingSafeEqual", () => {
  assert(timingSafeEqual("abc", "abc"));
  assert(!timingSafeEqual("abc", "abd"));
  assert(!timingSafeEqual("abc", "abcd"));
});

Deno.test("signingSecret : absent, trop court, valide", () => {
  Deno.env.delete("GIS_SIGNING_SECRET");
  assertThrows(() => signingSecret(), HttpError);
  Deno.env.set("GIS_SIGNING_SECRET", "x".repeat(MIN_SECRET_LENGTH - 1));
  assertThrows(() => signingSecret(), HttpError);
  Deno.env.set("GIS_SIGNING_SECRET", "x".repeat(MIN_SECRET_LENGTH));
  assertEquals(signingSecret().length, MIN_SECRET_LENGTH);
  Deno.env.delete("GIS_SIGNING_SECRET");
});

Deno.test("hmacHex refuse une clé vide", async () => {
  await assertRejects(() => hmacHex("", "x"));
});
