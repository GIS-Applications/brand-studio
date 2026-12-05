import { assertEquals, assertThrows } from "jsr:@std/assert@1.0.13";
import { date, decodeImage, DOC_REF_RE, matricule, text, textList } from "../_shared/validate.ts";
import { HttpError } from "../_shared/http.ts";

const b64 = (bytes: number[]) => btoa(String.fromCharCode(...bytes, ...new Array(16).fill(0)));
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const JPEG = [0xff, 0xd8, 0xff, 0xe0];
const WEBP = [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50];

Deno.test("matricule : normalise et refuse les formats douteux", () => {
  assertEquals(matricule(" gis-2026-001 "), "GIS-2026-001");
  for (const bad of ["", "AB", "-GIS", "GIS 2026", "GIS_2026", "%", "A".repeat(41), 42, null]) {
    assertThrows(() => matricule(bad), HttpError);
  }
});

Deno.test("DOC_REF_RE", () => {
  for (const ok of ["GIS-3D-2026-001", "GIS-MAC-2026-1234", "GIS-OM-2026-000123", "GIS-INT-2027-010"]) {
    assertEquals(DOC_REF_RE.test(ok), true, ok);
  }
  for (const bad of ["GIS-XX-2026-001", "GIS-3D-26-001", "GIS-3D-2026-01", "gis-3d-2026-001x"]) {
    assertEquals(DOC_REF_RE.test(bad), false, bad);
  }
});

Deno.test("text : bornes, caractères de contrôle, obligatoire", () => {
  assertEquals(text({ a: "  Bonjour\u0000 " }, "a", "A", { max: 10 }), "Bonjour");
  assertEquals(text({}, "a", "A", { max: 10 }), null);
  assertThrows(() => text({}, "a", "A", { max: 10, required: true }), HttpError);
  assertThrows(() => text({ a: "x".repeat(11) }, "a", "A", { max: 10 }), HttpError);
  assertThrows(() => text({ a: "x" }, "a", "A", { min: 2, max: 10 }), HttpError);
  assertThrows(() => text({ a: 12 }, "a", "A", { max: 10 }), HttpError);
});

Deno.test("date : format AAAA-MM-JJ uniquement", () => {
  assertEquals(date({ d: "2026-12-05" }, "d", "D"), "2026-12-05");
  assertEquals(date({}, "d", "D"), null);
  assertThrows(() => date({}, "d", "D", true), HttpError);
  for (const bad of ["05/12/2026", "2026-13-45", "2026-12-05T00:00:00Z", 20261205]) {
    assertThrows(() => date({ d: bad }, "d", "D"), HttpError);
  }
});

Deno.test("textList : taille et éléments", () => {
  assertEquals(textList({ l: [" a ", "b"] }, "l", "L", 3, 5), ["a", "b"]);
  assertEquals(textList({}, "l", "L", 3, 5), []);
  assertThrows(() => textList({ l: ["a", "b", "c", "d"] }, "l", "L", 3, 5), HttpError);
  assertThrows(() => textList({ l: ["toolong"] }, "l", "L", 3, 5), HttpError);
  assertThrows(() => textList({ l: "a" }, "l", "L", 3, 5), HttpError);
});

Deno.test("decodeImage : type réel vérifié par octets magiques", () => {
  assertEquals(decodeImage(`data:image/png;base64,${b64(PNG)}`, "Img").mime, "image/png");
  assertEquals(decodeImage(`data:image/jpeg;base64,${b64(JPEG)}`, "Img").ext, "jpg");
  assertEquals(decodeImage(`data:image/webp;base64,${b64(WEBP)}`, "Img").ext, "webp");
  // Déclaré PNG mais contenu SVG/HTML : refusé.
  assertThrows(() => decodeImage(`data:image/png;base64,${btoa("<svg onload=alert(1)>")}`, "Img"), HttpError);
  assertThrows(() => decodeImage(`data:image/svg+xml;base64,${btoa("<svg/>")}`, "Img"), HttpError);
  assertThrows(() => decodeImage("https://example.com/a.png", "Img"), HttpError);
  assertThrows(() => decodeImage(`data:image/png;base64,${b64(PNG)}`, "Img", 4), HttpError);
});
