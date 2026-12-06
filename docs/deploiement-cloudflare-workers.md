# Déploiement du front V2 sur Cloudflare Workers

Worker : **`brand-studio`** — <https://brand-studio.gis-rdc.workers.dev>
Dépôt : `gis-applications/brand-studio`

Le Worker ne contient aucun script : il sert les fichiers statiques de `dist/` (configuration dans
`wrangler.jsonc`). Les URL inconnues renvoient `index.html`, ce qui ouvre directement les liens QR
`/verifier/badge/…` et `/verifier/document?ref=…&h=…`. Les en-têtes de sécurité viennent de
`public/_headers`, copié dans `dist/`.

> **Plateforme en conception (décision P9).** Tant que la plateforme `brand` n'est pas `active` dans
> GIS Connect, le site publié n'affiche qu'une page « En conception » : aucun accès, aucun code du
> studio dans `dist/` (vérifié en CI par `npm run check:dist -- design`), pages non indexées
> (`noindex`, `robots.txt`). Le studio complet n'est construit que si la variable de build
> `VITE_PLATFORM_STATUS` vaut `active`. **Ne pas l'ajouter dans Cloudflare avant la mise en ligne.**

> Les variables `VITE_*` sont lues **au build** et copiées dans le JavaScript. Elles se déclarent dans
> les variables **de build**, pas dans les variables d'exécution du Worker. Toute modification impose
> un nouveau build. Aucune de ces valeurs n'est secrète.

---

## 1. Réglages du tableau de bord (Workers Builds)

Cloudflare → **Workers & Pages** → **brand-studio** → **Settings** → **Build**.

### Dépôt Git

Le Worker doit être relié à `gis-applications/brand-studio`. S'il ne l'est pas : **Connect** → GitHub →
choisir le dépôt.

### Configuration du build (Build configuration → Edit)

| Champ | Valeur |
| --- | --- |
| Build command | `npm ci && npm run build` |
| Deploy command | `npx wrangler deploy` |
| Non-production branch deploy command | `npx wrangler versions upload` (valeur par défaut) |
| Root directory / Path | `/` (vide) |

Remplacer toute commande héritée de la V1 (par exemple un `wrangler deploy --assets=./` sans build) :
la configuration est désormais dans `wrangler.jsonc`.

### Variables de build (Build → Variables and secrets → Add)

| Nom | Valeur |
| --- | --- |
| `VITE_CONNECT_URL` | `https://jpnrpeelvwpjqyltxfeo.supabase.co` |
| `VITE_CONNECT_PUBLISHABLE_KEY` | `sb_publishable_q9ZsL2E-5eZtxP1PHJOx1w_K2gvjILM` |
| `VITE_FUNCTIONS_URL` | `https://tpsjddcjgeuzgvjlbqmb.supabase.co/functions/v1` |
| `VITE_PUBLIC_APP_URL` | `https://brand-studio.gis-rdc.workers.dev` |
| `NODE_VERSION` | `22` |

Type « Text » suffit (valeurs publiques). Sans `VITE_PLATFORM_STATUS=active`, ces variables ne sont
pas utilisées (page « En conception »). Une fois `VITE_PLATFORM_STATUS=active` ajoutée, au moment de la
mise en ligne seulement, le build échoue avec un message explicite si l'une des trois premières manque,
ou si un hôte n'est pas autorisé par la CSP de `public/_headers`.

### Branches (Branch control)

| Champ | Valeur |
| --- | --- |
| Production branch | `platform-v2` (jusqu'à la fusion dans `main`, puis remettre `main`) |
| Builds for non-production branches | désactivé pour l'instant |

`main` contient encore la V1, sans `wrangler.jsonc` : ses builds échoueraient ou republieraient la V1.

---

## 2. Lancer le premier déploiement

**Deployments** → **Retry build** sur le dernier build de `platform-v2`, ou pousser un commit sur
`platform-v2`. Le journal doit montrer :

```text
npm ci && npm run build      → ✓ built in …
npx wrangler deploy          → Uploaded brand-studio … https://brand-studio.gis-rdc.workers.dev
```

Retour arrière : **Deployments** → version précédente → **Rollback** (ne remet que les fichiers : la V1
reste inutilisable avec la nouvelle base).

---

## 3. Côté Edge Functions

Si le secret `GIS_ALLOWED_ORIGINS` est défini sur GIS Projects, il doit contenir
`https://brand-studio.gis-rdc.workers.dev`, sinon le navigateur refusera les réponses de `studio-api`
(les portails publics de vérification ne sont pas concernés).

---

## 4. Vérifier en ligne que la V2 est servie

```bash
# En-têtes de la V2 (CSP limitée aux deux projets Supabase)
curl -sI https://brand-studio.gis-rdc.workers.dev/ | grep -i content-security-policy

# Accès direct à une URL de QR : 200 et la page de l'application (pas de 404)
curl -s -o /dev/null -w "%{http_code}\n" https://brand-studio.gis-rdc.workers.dev/verifier/badge/GIS-TEST-000

# Plus de trace de la V1
curl -s https://brand-studio.gis-rdc.workers.dev/ | grep -c 'id="root"'     # 1
curl -s https://brand-studio.gis-rdc.workers.dev/js/app.js | grep -c 'PIN' # 0 (renvoie l'index V2)
```

Dans un navigateur (fenêtre privée, pour ne pas réutiliser le cache de la V1) :

1. L'accueil affiche **« Brand & Print Studio — Connectez-vous avec votre compte GIS Connect »**, avec
   les seuls champs **E-mail** et **Mot de passe** et le bouton **Se connecter**.
   Plus de panneau PIN, plus de champ « Supabase Project URL » ou de clé.
2. Une connexion avec un compte `dg` affiche les menus **Paramètres** et **Journal d'audit** ; un compte
   `supervisor` ou `team_lead` ne les voit pas ; un autre rôle est refusé.
3. Scanner le QR d'un badge (ou ouvrir `/verifier/badge/<matricule>`) affiche le résultat du serveur.
4. Outils de développement → Console : aucune erreur « Content Security Policy ».

Si l'ancienne interface apparaît encore, vider le cache du site (la V1 était servie sans empreinte de
fichiers) et vérifier dans **Deployments** que la version active vient de `platform-v2`.
