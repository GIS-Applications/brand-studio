# SQL appartenant à GIS Connect (projet GIS Factura)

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
