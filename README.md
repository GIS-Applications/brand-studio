# GIS Brand & Print Studio (V2)

Studio interne de **General Investment Services (GIS)**, Kinshasa : badges CR80, cartes de visite,
certificats sanitaires 3D et macarons, ordres de mission, fiches d'intervention signées, kit digital,
base du personnel. Les documents sont émis et signés côté serveur et sont vérifiables publiquement par QR code.

Dépôt : `gis-applications/brand-studio`.

---

## 1. Architecture

| Élément | Rôle |
| --- | --- |
| **Front** (`src/`) | React 19 + TypeScript, Vite, Tailwind compilé. Servi par le Worker Cloudflare **`brand-studio`** (assets statiques). |
| **GIS Connect** (Supabase Auth du projet GIS Factura) | Connexion des utilisateurs. Le front n'obtient qu'un jeton de session. |
| **Edge Functions** (`supabase/functions/`, projet GIS Projects) | `studio-api` (studio authentifié), `verify-badge` et `verify-document` (portails publics). |
| **Base & fichiers** (GIS Projects) | Tables `gis_*`, bucket privé `gis-assets`, lus et écrits uniquement par les fonctions (service role). |

Le navigateur ne parle à aucune table : toutes les données passent par les Edge Functions, qui vérifient
le jeton auprès de Connect (`connect.my_profile()`) à chaque appel.

### Rôles

| Rôle GIS Connect | Rôle studio | Accès |
| --- | --- | --- |
| `dg` | Direction | Tout, dont Paramètres, Journal d'audit, suspension de badge, annulation de document |
| `supervisor`, `team_lead` | Opérateur | Création et impression |
| autre rôle, compte inactif, mot de passe à changer | — | Refusé |

### Routes

| Route | Accès |
| --- | --- |
| `/` et modules (`/badge`, `/carte-visite`, `/certificat`, `/ordre-mission`, `/intervention`, `/registre`, `/kit`, `/agents`) | Connecté |
| `/parametres`, `/audit` | Direction |
| `/verifier`, `/verifier/badge/:matricule`, `/verifier/document?ref=…&h=…` | Public, toujours interrogé côté serveur |

L'ancien format `/#verifier?matricule=…` est redirigé vers `/verifier/badge/…`.

### Documents et QR

- Certificats, macarons, ordres de mission et fiches d'intervention reçoivent leur **référence du serveur**
  (`GIS-3D-AAAA-NNN`, `GIS-MAC-…`, `GIS-OM-…`, `GIS-INT-…`) et une empreinte HMAC-SHA256.
- Le QR pointe vers `/verifier/document?ref=…&h=…` ; le **code court** `XXXX-XXXX-XXXX` est imprimé sous
  le QR pour une saisie manuelle sur `/verifier`.
- Aucun PNG/PDF n'est exportable avant l'attribution de la référence.

### Exports d'impression

Chaque gabarit est rendu hors écran à **taille fixe**, puis rastérisé à la taille exacte du format
physique à **300 DPI** (CR80 : 1011 × 638 px, A4 : 2480 × 3508 px). Les PNG déclarent 300 DPI (bloc `pHYs`)
et les PDF ont les dimensions exactes en millimètres. La planche A4 place 8 badges avec traits de coupe et
verso en miroir. Le visuel WhatsApp fait 1080 × 1080 px.

---

## 2. Développement

Prérequis : Node.js 22, Deno 2 (pour les fonctions).

```bash
cp .env.example .env.local      # valeurs publiques, aucune clé secrète
npm ci
npm run dev                     # http://localhost:5173
npm run build && npx wrangler dev   # le Worker en local, avec _headers et repli SPA
```

| Commande | Effet |
| --- | --- |
| `npm run lint` | ESLint (interdit `dangerouslySetInnerHTML`, `innerHTML`, `eval`) |
| `npm run typecheck` | TypeScript strict |
| `npm test` | Vitest (front et génération des en-têtes) |
| `npm run build` | Build de production dans `dist/` (contrôle la CSP de `public/_headers`) |
| `npx wrangler deploy --dry-run` | Vérifie la configuration du Worker sans rien publier |
| `cd supabase/functions && deno task check / lint / test` | Fonctions Edge |

La CI GitHub Actions (`.github/workflows/ci.yml`) exécute toutes ces étapes à chaque push et pull request.

### Configuration (`VITE_*`)

| Variable | Contenu |
| --- | --- |
| `VITE_CONNECT_URL` | URL du projet GIS Connect (GIS Factura) |
| `VITE_CONNECT_PUBLISHABLE_KEY` | Clé publiable de GIS Connect (publique par nature) |
| `VITE_FUNCTIONS_URL` | `https://<projet GIS Projects>.supabase.co/functions/v1` |
| `VITE_PUBLIC_APP_URL` | URL publique du studio, utilisée dans les QR (vide : origine courante) |

Ces valeurs sont lues **au build**. Aucune clé n'est saisie dans l'interface ni stockée dans le navigateur ;
seule la session GIS Connect est conservée par le client Supabase Auth. Le build de production échoue si
une variable obligatoire manque.

---

## 3. Déploiement du front (Cloudflare Workers)

Le front est un site statique servi par le Worker `brand-studio`
(<https://brand-studio.gis-rdc.workers.dev>), sans script : `wrangler.jsonc` publie `./dist` avec le
repli « single-page-application », si bien que les liens QR `/verifier/badge/…` et
`/verifier/document?ref=…&h=…` s'ouvrent en accès direct.

- Build : `npm ci && npm run build` (les variables `VITE_*` sont des **variables de build**).
- Déploiement : `npx wrangler deploy` (wrangler est épinglé dans `devDependencies`).
- En-têtes : `public/_headers` (copié dans `dist/`) : CSP stricte limitée aux deux projets Supabase,
  HSTS, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, `X-Frame-Options`. Le build échoue si un hôte
  des variables `VITE_*` n'est pas autorisé par la CSP.

Procédure complète du tableau de bord (Workers Builds) : [`docs/deploiement-cloudflare-workers.md`](docs/deploiement-cloudflare-workers.md).

---

## 4. Edge Functions (projet GIS Projects)

### Secrets

Les fonctions lisent ces secrets (Dashboard → Edge Functions → Secrets, ou `supabase secrets set`) :

| Secret | Obligatoire | Contenu |
| --- | --- | --- |
| `CONNECT_URL` | oui | URL du projet GIS Connect |
| `CONNECT_ANON_KEY` | oui | Clé publiable/anon de GIS Connect |
| `GIS_SIGNING_SECRET` | oui | Secret HMAC aléatoire, **48 caractères minimum** (ex. `openssl rand -base64 48`) |
| `GIS_ALLOWED_ORIGINS` | conseillé | Origines autorisées pour `studio-api`, séparées par des virgules |
| `GIS_NOTIFY_EMAIL`, `GIS_FROM_EMAIL`, `RESEND_API_KEY` ou `BREVO_API_KEY` | non | Alerte e-mail à chaque émission |

`SUPABASE_URL` et `SUPABASE_SERVICE_ROLE_KEY` sont fournis automatiquement par Supabase.
Changer `GIS_SIGNING_SECRET` invalide les QR de tous les documents déjà émis.

### Déploiement

Les trois fonctions vérifient elles-mêmes l'appelant (`verify_jwt = false` dans `supabase/config.toml`) :

```bash
supabase functions deploy studio-api --no-verify-jwt --project-ref tpsjddcjgeuzgvjlbqmb
supabase functions deploy verify-badge --no-verify-jwt --project-ref tpsjddcjgeuzgvjlbqmb
supabase functions deploy verify-document --no-verify-jwt --project-ref tpsjddcjgeuzgvjlbqmb
```

---

## 5. Base de données : ne pas lancer `supabase db push`

GIS Projects est **partagé** avec d'autres applications (GIS Appro, portail de demandes…) qui ont leurs
propres migrations distantes. Depuis ce dépôt :

- **ne lancez jamais** `supabase db push` ni `supabase migration repair` : l'historique distant contient
  des migrations d'autres applications, absentes d'ici ;
- les migrations du studio, déjà appliquées sous ces versions, sont
  `supabase/migrations/20261205120429_brand_studio_v2.sql` et
  `supabase/migrations/20261205214939_gis_staff_connect_link.sql` (lien facultatif agent ↔ compte GIS Connect) ;
- le SQL créé côté GIS Connect pour le studio (`connect.list_staff_directory`) est recopié dans
  `docs/gis-connect/` : il appartient au dépôt de GIS Connect ;
- les migrations V1 sont conservées dans `supabase/legacy/` pour mémoire et ne doivent pas être rejouées ;
- toute nouvelle évolution du schéma s'applique comme migration ciblée (SQL Editor ou `apply_migration`),
  puis son fichier est ajouté ici sous la version attribuée par Supabase.

Objets à ne jamais modifier depuis ce dépôt : `appro_*`, `demandes`, `prospects`, `services`, `profiles`,
`limites_envoi`, `compteurs_reference` et la fonction `soumettre-demande`.

---

## 6. Arborescence

```text
src/
  components/   interface (menu, formulaires, aperçu 3D, signature tactile)
  lib/          API, authentification, URL, export 300 DPI, PNG, vCard, QR
  pages/        modules du studio
  public/       portails publics de vérification
  session/      session GIS Connect et rôle
  templates/    gabarits d'impression (props uniquement, rendus à taille fixe)
build/          contrôle de la CSP de public/_headers au build
public/         favicon, logos, manifeste, _headers (en-têtes du Worker)
wrangler.jsonc  configuration du Worker (assets statiques)
supabase/
  functions/    studio-api, verify-badge, verify-document, _shared, tests
  migrations/   migration V2 (déjà appliquée)
  legacy/       migrations V1 (non appliquées)
```
