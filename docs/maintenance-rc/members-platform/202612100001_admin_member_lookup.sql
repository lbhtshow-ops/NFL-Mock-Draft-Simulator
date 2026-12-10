-- LBHT members platform: least-privilege member lookup for MDS Scouting Administration account linking.
-- Proposed migration for the members platform (NOT applied). Owner applies it to the members platform project.
--
-- What it exposes: id, username and email of at most 10 members, and only to a signed-in caller whose own
-- profile has is_admin = true. Username prefix (3-32 letters/digits/_) or one exact email address; LIKE wildcards are
-- impossible because the username pattern is validated and email matching is exact. No other column, no listing.
-- MDS calls it with the administrator's own access token (no service-role or other server credential), after MDS has
-- separately checked the caller is an MDS content administrator. Both checks must pass.
create or replace function public.lbht_admin_member_lookup(p_query text)
returns table (id uuid, username text, email text)
language plpgsql stable security definer set search_path = ''
as $$
declare
  q text := trim(coalesce(p_query, ''));
begin
  if (select auth.uid()) is null
     or not exists (select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin) then
    raise exception 'not authorized' using errcode = '42501';
  end if;
  if position('@' in q) > 0 then
    if char_length(q) > 254 or q !~ '^[^\s@,()*%]+@[^\s@,()*%]+\.[A-Za-z]{2,24}$' then
      raise exception 'invalid query' using errcode = '22023';
    end if;
    return query select p.id, p.username, p.email from public.profiles p where lower(p.email) = lower(q) limit 1;
  else
    if q !~ '^[A-Za-z0-9_]{3,32}$' then
      raise exception 'invalid query' using errcode = '22023';
    end if;
    -- '_' is a LIKE wildcard: escape it so the prefix is literal.
    return query select p.id, p.username, p.email from public.profiles p
      where lower(p.username) like replace(lower(q), '_', '\_') || '%' escape '\'
      order by p.username limit 10;
  end if;
end;
$$;
revoke all on function public.lbht_admin_member_lookup(text) from public, anon;
grant execute on function public.lbht_admin_member_lookup(text) to authenticated;
comment on function public.lbht_admin_member_lookup(text) is 'MDS scouting account linking: admin-only, id/username/email, max 10 rows.';
