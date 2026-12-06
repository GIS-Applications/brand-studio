// Vérifie le contenu de dist/ selon le statut de la plateforme au build.
//   node scripts/check-dist.mjs design   → page « En conception » seule, aucun code du studio publié
//   node scripts/check-dist.mjs active   → studio complet
// Utilisé par la CI après chaque build.

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

const mode = process.argv[2];
if (mode !== "design" && mode !== "active") {
  console.error("Usage : node scripts/check-dist.mjs design|active");
  process.exit(2);
}

function files(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? files(p) : [p];
  });
}

const all = files("dist");
const js = all.filter((f) => f.endsWith(".js"));
const code = js.map((f) => readFileSync(f, "utf8")).join("\n");
const html = readFileSync("dist/index.html", "utf8");
const headers = readFileSync("dist/_headers", "utf8");
const failures = [];
const expect = (ok, message) => ok || failures.push(message);

// Communs aux deux modes : jamais indexé.
expect(/<meta name="robots" content="noindex, nofollow"/.test(html), "index.html : balise robots noindex absente");
expect(/X-Robots-Tag: noindex, nofollow/.test(headers), "_headers : X-Robots-Tag noindex absent");
expect(/Disallow: \//.test(readFileSync("dist/robots.txt", "utf8")), "robots.txt : Disallow absent");

// Marqueurs du studio : textes d'écrans, appels aux fonctions, bibliothèques d'export.
const STUDIO_MARKERS = ["Choisir dans GIS Connect", "studio-api", "directory.list", "verify-badge", "jsPDF", "html2canvas", "supabase"];
const found = STUDIO_MARKERS.filter((m) => code.includes(m));

if (mode === "design") {
  expect(js.length === 1, `mode conception : un seul fichier JS attendu, ${js.length} trouvés`);
  expect(found.length === 0, `mode conception : code du studio publié (${found.join(", ")})`);
  expect(code.includes("En conception"), "mode conception : page « En conception » absente");
} else {
  expect(found.length >= 4, `mode actif : studio incomplet (marqueurs trouvés : ${found.join(", ") || "aucun"})`);
}

if (failures.length) {
  for (const f of failures) console.error(`✗ ${f}`);
  process.exit(1);
}
console.log(`✓ dist conforme au mode « ${mode} » (${js.length} fichier(s) JS).`);
