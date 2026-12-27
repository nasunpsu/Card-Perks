-- Single-site, single-family installation. Configure the random gateway digest
-- separately in a privileged session. An empty configuration fails closed.
create schema cp_private;
revoke all on schema cp_private from public,anon,authenticated;
grant usage on schema cp_private to anon,authenticated;
create table cp_private.gateway(
 singleton boolean primary key default true check(singleton),
 family uuid not null references public.cp_wallets(owner_id),
 digest bytea not null check(octet_length(digest)=32)
);
create table cp_private.visitors(
 subject text primary key, address text not null,
 status text not null check(status in ('owner','pending','member'))
);
create unique index one_site_owner on cp_private.visitors(status) where status='owner';
revoke all on cp_private.visitors,cp_private.gateway from public,anon,authenticated;

create function cp_private.dispatch(op text, visitor text, address text, args jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
 family_id uuid;
 role_name text;
 bound boolean;
 result jsonb;
 target text:=args->>'target';
begin
 select g.family into family_id from cp_private.gateway g
 where g.digest=sha256(convert_to(current_setting('request.headers',true)::jsonb->>'x-cp-gateway','UTF8'));
 if family_id is null or nullif(visitor,'') is null then raise insufficient_privilege; end if;
 if op='bind' then
  if auth.uid() is distinct from family_id then raise insufficient_privilege; end if;
  perform 1 from cp_private.gateway for update;
  if exists(select from cp_private.visitors where status='owner') then raise insufficient_privilege; end if;
  insert into cp_private.visitors values(visitor,address,'owner')
  on conflict(subject) do update set status='owner',address=excluded.address;
  -- Cut over atomically only after proof of the original owner's session.
  revoke select(owner_id,cards,revision) on public.cp_wallets from authenticated;
  revoke select on public.cp_members from authenticated;
  revoke execute on function public.cp_start(boolean),public.cp_save(uuid,bigint,jsonb),public.cp_invite(text) from authenticated;
  return 'true';
 end if;
 select exists(select from cp_private.visitors where status='owner') into bound;
 select status into role_name from cp_private.visitors where subject=visitor for share;
 if op='me' then
  return jsonb_build_object('role',coalesce(role_name,'guest'),'bound',bound);
 end if;
 if op='request' and role_name is null then
  insert into cp_private.visitors values(visitor,address,'pending') on conflict do nothing;
  return 'true';
 end if;
 if role_name is null or role_name='pending' then raise insufficient_privilege; end if;
 if op='read' then
  select jsonb_build_object('cards',cards,'revision',revision) into result
  from public.cp_wallets where owner_id=family_id;
  return result;
 elsif op='save' then
  update public.cp_wallets set cards=args->'cards',revision=revision+1
  where owner_id=family_id and revision=(args->>'revision')::bigint
  returning to_jsonb(revision) into result;
  if result is null then raise sqlstate 'PT409' using message='Refresh required';end if;
  return result;
 end if;
 if role_name<>'owner' then raise insufficient_privilege; end if;
 if op='members' then
  return coalesce((select jsonb_agg(to_jsonb(v)) from cp_private.visitors v where status<>'owner'),'[]');
 elsif op='approve' then
  update cp_private.visitors set status='member' where subject=target and status='pending';
 elsif op='remove' then
  delete from cp_private.visitors where subject=target and status<>'owner';
 else raise insufficient_privilege;
 end if;
 if not found then raise insufficient_privilege;end if;
 return 'true';
end $$;
create function public.cp_site(op text,visitor text,address text,args jsonb)
returns jsonb language sql security invoker set search_path='' as $$
 select cp_private.dispatch(op,visitor,address,args)
$$;
revoke all on function cp_private.dispatch(text,text,text,jsonb),public.cp_site(text,text,text,jsonb) from public;
grant execute on function cp_private.dispatch(text,text,text,jsonb),public.cp_site(text,text,text,jsonb) to anon,authenticated;
