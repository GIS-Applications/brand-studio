# SQL appartenant à GIS Connect (projet GIS Factura)

> **⚠ À régulariser.** `connect.list_staff_directory` a été appliquée sur la base partagée **depuis une session du
> studio, hors du dépôt `gis-connect`**, ce qui est contraire à la règle (voir `CLAUDE.md`). Elle sera reprise par
> une PR du dépôt `gis-connect`, auditée par Kay. **Plus rien n'est appliqué dans le schéma `connect` depuis ce
> dépôt.** Deux défauts à trancher dans cette PR (détails : `docs/plans/bascule-base-partagee.md`, section 3.1) :
> elle décide des droits avec les rôles internes de Connect (`dg`, `supervisor`, `team_lead`), et elle expose
> l'e-mail de tout le personnel actif aux chefs d'équipe (décision de Kay attendue).

Ce dossier contient du SQL **déjà appliqué** sur GIS Factura (`jpnrpeelvwpjqyltxfeo`, schéma `connect`)
pour les besoins du studio. Il appartient au code de GIS Connect et n'est recopié ici que pour mémoire.

| Fichier | Version appliquée | Objet |
| --- | --- | --- |
| `20261205214923_connect_list_staff_directory.sql` | `20261205214923` | `connect.list_staff_directory(p_search, p_limit)` : annuaire des comptes actifs non invités, réservé aux rôles `dg`, `supervisor`, `team_lead` (sinon erreur `42501`), `EXECUTE` accordé à `authenticated` seulement. |

**À faire côté GIS Connect** : ajouter ce fichier, sous la même version, aux migrations du dépôt de
GIS Connect, pour que son historique corresponde à la base. Le contenu est identique, octet pour octet,
à la migration enregistrée dans `supabase_migrations.schema_migrations`.

Ne pas l'appliquer depuis ce dépôt : la fonction existe déjà.

Utilisation par le studio : l'Edge Function `studio-api` (action `directory.list`, et contrôle de
`staff.save`) l'appelle via `POST <CONNECT_URL>/rest/v1/rpc/list_staff_directory` avec le jeton de
l'utilisateur connecté, les en-têtes `apikey`, `Content-Profile: connect` et `Accept-Profile: connect`.

## Proposition à reprendre par la session Connect

| Fichier | État | Objet |
| --- | --- | --- |
| `brand_catalogue.sql` | **non appliqué**, à reprendre dans une petite PR du dépôt `gis-connect`, après C1b-2b | Catalogue `brand.*` validé par Kay le 06/12/2026 : 14 actions (6 sensibles), rôles `direction` (14 actions) et `operateur` (9 actions, sans émission). Ne change ni le statut, ni le nom, ni l'adresse de la plateforme, et ne donne aucun accès. |

Il est chargé en local par `npm run test:db`, dans une copie exacte des tables de la migration 16 : ses contraintes
sont donc vérifiées.
