-- Annuaire du personnel pour le GIS Brand Studio (création des badges).
-- Réservé aux rôles qui ont accès au studio : dg, supervisor, team_lead.
-- Ne renvoie que les comptes actifs non invités, et uniquement l'identité utile au badge.
create or replace function connect.list_staff_directory(p_search text default null, p_limit integer default 200)
returns table(id uuid, full_name text, job_title text, email text)
language plpgsql
stable
security definer
set search_path to ''
as $function$
declare
  v_role   text := connect.current_app_role()::text;
  v_limit  int  := least(greatest(coalesce(p_limit, 200), 1), 500);
  v_search text := nullif(left(btrim(coalesce(p_search, '')), 100), '');
  v_like   text;
begin
  if v_role is null or v_role not in ('dg', 'supervisor', 'team_lead') then
    raise exception 'Accès réservé à la Direction et aux superviseurs.' using errcode = '42501';
  end if;
  if v_search is not null then
    v_like := '%' || replace(replace(replace(v_search, '\', '\\'), '%', '\%'), '_', '\_') || '%';
  end if;

  return query
  select p.id, p.full_name, p.job_title, u.email::text
  from connect.profiles as p
  left join auth.users as u on u.id = p.id
  where p.is_active
    and p.kind <> 'guest'
    and (v_like is null or p.full_name ilike v_like escape '\' or u.email ilike v_like escape '\')
  order by lower(p.full_name), p.id
  limit v_limit;
end;
$function$;

revoke all on function connect.list_staff_directory(text, integer) from public, anon;
grant execute on function connect.list_staff_directory(text, integer) to authenticated;
