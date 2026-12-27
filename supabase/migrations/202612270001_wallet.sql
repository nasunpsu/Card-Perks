-- One household per account. Keep mutations behind narrowly scoped functions.
create table public.cp_wallets(
 owner_id uuid primary key references auth.users on delete cascade,
 cards jsonb not null default '[]' check(jsonb_typeof(cards)='array' and octet_length(cards::text)<1000000),
 revision bigint not null default 0,
 invite_email text, expires timestamptz
);
create table public.cp_members(
 user_id uuid primary key references auth.users on delete cascade,
 owner_id uuid not null references public.cp_wallets on delete cascade
);
alter table public.cp_wallets enable row level security;
alter table public.cp_members enable row level security;
revoke all on public.cp_members, public.cp_wallets from anon, authenticated, public;
grant select on public.cp_members to authenticated;
grant select(owner_id,cards,revision) on public.cp_wallets to authenticated;
create policy own_membership on public.cp_members for select to authenticated using(user_id=auth.uid());
create policy family_read on public.cp_wallets for select to authenticated using(
 owner_id in (select m.owner_id from public.cp_members m where m.user_id=auth.uid())
);

create function public.cp_start(join_family boolean) returns void
language plpgsql security definer set search_path='' as $$
declare family uuid;
begin
 if join_family then
  update public.cp_wallets w set invite_email=null, expires=null
  from auth.users u where u.id=auth.uid() and u.email_confirmed_at is not null
  and lower(u.email)=w.invite_email and w.expires>now()
  returning w.owner_id into family;
  if family is null then raise exception 'No active invitation'; end if;
 else
  insert into public.cp_wallets(owner_id) values(auth.uid()) returning owner_id into family;
 end if;
 insert into public.cp_members values(auth.uid(),family);
end $$;

create function public.cp_invite(email text) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.cp_wallets set invite_email=nullif(lower(trim(email)),''), expires=now()+interval '48 hours'
 where owner_id=auth.uid();
 if not found then raise exception 'Owner only'; end if;
end $$;

create function public.cp_save(family uuid, expected bigint, payload jsonb) returns bigint
language plpgsql security definer set search_path='' as $$
declare result bigint;
begin
 update public.cp_wallets w set cards=payload, revision=w.revision+1
 where w.owner_id=family and w.revision=expected and exists(
 select 1 from public.cp_members m where m.user_id=auth.uid() and m.owner_id=family)
 returning revision into result;
 if result is null then raise exception 'Refresh required'; end if;
 return result;
end $$;

revoke execute on function public.cp_start(boolean), public.cp_invite(text), public.cp_save(uuid,bigint,jsonb) from public,anon;
grant execute on function public.cp_start(boolean), public.cp_invite(text), public.cp_save(uuid,bigint,jsonb) to authenticated;
