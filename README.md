# GIS Brand & Print Studio (V2 Production)

Plateforme web interne de conception graphique, d'impression haute definition (300 DPI) et de controle terrain par QR Code concue pour **General Investment Services (GIS)** — Kinshasa, Republique Democratique du Congo.

---

## 1. Identite Officielle Verrouillee

* **Raison sociale :** General Investment Services (GIS)
* **Charte graphique :** Rouge GIS (`#DC141E`) et Bleu Marine (`#123466`)
* **Slogan :** *Cotoyez la qualite en faisant confiance a General Investment Services*
* **Mentions legales :** RCCM `CD/KIN/RCCM/14-A-05630` | ID. NAT. `01-G4701-N54518E` | IMPOT `A0902274H`
* **Poles d'expertise :** Nettoyage professionnel, Desinfection, Desinsectisation, Deratisation, Abattage d'arbres

---

## 2. Arborescence du Depot

```text
gis-brand-studio/
|-- index.html                                           # Application SPA (9 modules + portail public #verifier)
|-- css/
|   `-- styles.css                                       # Design system GIS, retournement 3D, calques imprimerie
|-- js/
|   `-- app.js                                           # Logique metier, export PNG/PDF, QR, signatures, Supabase
|-- assets/
|   |-- logo-gis-officiel.png                            # Logo officiel GIS haute resolution
|   |-- logo-gis.svg                                     # Logo vectoriel GIS
|   `-- favicon.svg                                      # Icone navigateur et PWA
|-- supabase/
|   |-- config.toml                                      # Configuration CLI Supabase
|   |-- migrations/
|   |   |-- 20261204000001_gis_studio_schema.sql         # Tables gis_*, numerotation atomique & triggers
|   |   `-- 20261204000002_gis_studio_rls_storage.sql    # Politiques RLS strictes (Direction/Admin) & Bucket Storage
|   `-- functions/
|       |-- _shared/cors.ts                              # En-tetes CORS & reponses JSON securisees
|       |-- verify-badge/index.ts                        # Edge Function 1 : Controle QR public + journalisation audit
|       `-- issue-document/index.ts                      # Edge Function 2 : Emission certifiee HMAC-SHA256 + alerte mail
|-- manifest.json                                        # Configuration PWA Android
|-- _headers                                             # En-tetes de securite Cloudflare Pages
|-- .env.example                                         # Modele des secrets Edge Functions
|-- .gitignore
|-- deploy-github.ps1                                    # Script PowerShell d'envoi vers GitHub
`-- README.md
```

---

## 3. Modules Front-End Inclus

1. **Tableau de Bord & Verrouillage PIN :** Indicateurs cles (agents actifs, certificats, missions, fiches), journal d'activite et bascule *Administration / Direction Generale* (PIN par defaut : `2026`).
2. **Carte de Service PVC (CR80 — 85,6 x 54 mm) :** Verticale ou horizontale, 3 themes GIS, studio photo avec recadrage par glisser-deposer, calques imprimerie (fonds perdus, zone de securite, traits de coupe), QR Code de verification et export PNG 300 DPI / PDF calibre Recto-Verso.
3. **Carte de Visite Corporate (85 x 55 mm) :** 3 modeles executifs, QR Code **vCard 3.0** lisible hors ligne, export PDF imprimeur Recto-Verso.
4. **Certificat Sanitaire 3D & Macaron Vitrine :** Numerotation sequentielle automatique (`GIS-3D-2026-XXX`), cachet officiel et visa Direction.
5. **Ordre de Mission A4 :** En-tete officiel, selection directe des agents actifs depuis la base du personnel, export PDF A4.
6. **Fiche d'Intervention Terrain Tactile :** Formulaire mobile/tablette avec double zone de signature tactile (Client + Superviseur GIS) et export rapport PDF A4.
7. **Kit Digital :** Signature email HTML (copie riche directe pour Gmail / Outlook) et generateur de visuels carres `1080 x 1080 px` pour WhatsApp Business.
8. **Base Agents & Planche d'Impression A4 :** Gestion du personnel (`ACTIF`, `SUSPENDU`, `EXPIRE`) et generation de planches A4 de 8 badges avec traits de coupe.
9. **Portail Public de Verification (`#verifier?matricule=GIS-2026-001`) :** Controle en temps reel par smartphone sur le terrain via l'Edge Function `verify-badge`.

---

## 4. Guide de Deploiement Pas a Pas

### Etape 1 : Pousser le projet sur GitHub (Windows PowerShell)

1. Creez un nouveau depot prive nomme `gis-brand-studio` dans votre organisation GitHub (`Mayelixs-tech`).
2. Decompressez l'archive dans votre dossier local (exemple : `A:\GIS-Brand-Studio`).
3. Ouvrez **PowerShell** et executez :

```powershell
Set-Location "A:\GIS-Brand-Studio"
.\deploy-github.ps1 -RepoUrl "https://github.com/Mayelixs-tech/gis-brand-studio.git"
```

*(Vous pouvez egalement deposer directement les fichiers via l'interface web GitHub : **Add file -> Upload files**).*

### Etape 2 : Deployer le Front-End sur Cloudflare Pages

1. Ouvrez **Cloudflare Dashboard -> Workers & Pages -> Create -> Pages -> Connect to Git**.
2. Selectionnez le depot `Mayelixs-tech/gis-brand-studio`.
3. Reglages de compilation :
   * **Framework preset :** `None`
   * **Build command :** *(laisser vide)*
   * **Build output directory :** `/`
4. Cliquez sur **Save and Deploy**. L'application est immediatement fonctionnelle (avec persistance locale de secours).

### Etape 3 : Appliquer les Migrations SQL RLS sur Supabase

Toutes les tables utilisent le prefixe `gis_` afin de cohabiter proprement dans un projet Supabase partage.

**Option A — Via le Tableau de Bord Supabase (SQL Editor) :**
1. Ouvrez **SQL Editor -> New Query** et executez `supabase/migrations/20261204000001_gis_studio_schema.sql`.
2. Executez ensuite `supabase/migrations/20261204000002_gis_studio_rls_storage.sql`.

**Option B — Via Supabase CLI (PowerShell) :**
```powershell
supabase login
supabase link --project-ref VOTRE_PROJECT_REF
supabase db push
```

### Etape 4 : Deployer les 2 Edge Functions TypeScript

Configurez d'abord les secrets de signature (et optionnellement votre cle Resend ou Brevo pour recevoir une notification email a chaque emission) :

```powershell
supabase secrets set GIS_SIGNING_SECRET="votre-cle-secrete-aleatoire-32-caracteres"
supabase secrets set GIS_DIRECTION_PIN="2026"

# Optionnel : alertes email automatiques (Resend ou Brevo)
supabase secrets set GIS_NOTIFY_EMAIL="direction@gis-rdc.com"
supabase secrets set RESEND_API_KEY="re_xxxxxxxxxxxx"
```

Deployez ensuite les deux fonctions :

```powershell
supabase functions deploy verify-badge --no-verify-jwt
supabase functions deploy issue-document --no-verify-jwt
```

### Etape 5 : Relier l'Interface au Backend Supabase

1. Ouvrez votre URL **Cloudflare Pages**.
2. Cliquez sur **Parametres & Supabase** en bas de la barre laterale.
3. Renseignez :
   * L'adresse physique exacte du siege de GIS a Kinshasa
   * Votre `Supabase Project URL` et votre cle `anon public`
   * (Optionnel) Votre cachet humide et la signature de la Direction Generale en PNG transparent
4. Enregistrez puis cliquez sur **Synchroniser**.
