-- Lien facultatif entre un agent badgé et son compte GIS Connect (copie des infos à la création).
alter table public.gis_staff add column if not exists connect_user_id uuid;
create unique index if not exists gis_staff_connect_user_id_key
  on public.gis_staff (connect_user_id) where connect_user_id is not null;
comment on column public.gis_staff.connect_user_id is
  'Identifiant du compte GIS Connect (connect.profiles.id, projet GIS Factura). NULL = agent saisi manuellement.';

create or replace view public.gis_staff_effective
with (security_invoker = true) as
select id, matricule, nom_complet, poste, departement, telephone, email, photo_path, statut,
       date_expiration, created_by, created_at, updated_at, created_by_name, updated_by, updated_by_name,
       case
         when statut = 'SUSPENDU' then 'SUSPENDU'
         when statut = 'EXPIRE' or date_expiration < (now() at time zone 'Africa/Kinshasa')::date then 'EXPIRE'
         else 'ACTIF'
       end as statut_effectif,
       connect_user_id
from public.gis_staff s;
