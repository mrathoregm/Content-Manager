-- Content Manager user_api_keys
-- Plaintext credentials are never stored in this table. Secret values remain in Supabase Vault.
create table if not exists public.user_api_keys (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  provider_id text not null check (provider_id ~ '^[a-z0-9][a-z0-9_-]{1,79}$'),
  key_type text not null check (key_type in ('text','service','oauth')),
  vault_secret_id uuid not null,
  masked_key text not null default '••••',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint user_api_keys_owner_provider_unique unique (owner_id, provider_id)
);
comment on table public.user_api_keys is 'Per-user API credential registry. Secret values live only in Supabase Vault; this table stores Vault references and masked metadata.';
alter table public.user_api_keys enable row level security;
drop policy if exists "Users can view their own API key metadata" on public.user_api_keys;
create policy "Users can view their own API key metadata"
  on public.user_api_keys for select to authenticated
  using ((select auth.uid()) = owner_id);
revoke all on table public.user_api_keys from anon, authenticated;
grant select on table public.user_api_keys to authenticated;
grant all on table public.user_api_keys to service_role;

-- Keep this registry synchronized with the existing Vault-backed credential stores.
create or replace function private.sync_user_api_key_metadata()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_owner uuid; v_provider text; v_secret_id uuid; v_key_type text;
  v_updated timestamptz; v_secret text;
begin
  if tg_op = 'DELETE' then
    if tg_table_name = 'video_ai_provider_configs' then
      delete from public.user_api_keys where owner_id = old.owner_id and provider_id = old.provider_id;
    else
      delete from public.user_api_keys where owner_id = old.owner_id and provider_id = old.secret_name;
    end if;
    return old;
  end if;
  v_owner := new.owner_id; v_secret_id := new.secret_id; v_updated := coalesce(new.updated_at, now());
  if tg_table_name = 'video_ai_provider_configs' then v_provider := new.provider_id; v_key_type := 'text';
  else v_provider := new.secret_name; v_key_type := 'service'; end if;
  select coalesce(ds.decrypted_secret, '') into v_secret from vault.decrypted_secrets ds where ds.id = v_secret_id;
  insert into public.user_api_keys(owner_id, provider_id, key_type, vault_secret_id, masked_key, created_at, updated_at)
  values (v_owner, v_provider, v_key_type, v_secret_id,
    repeat('•', greatest(4, least(12, length(v_secret)-4))) || right(v_secret, 4), now(), v_updated)
  on conflict (owner_id, provider_id) do update set
    key_type=excluded.key_type, vault_secret_id=excluded.vault_secret_id,
    masked_key=excluded.masked_key, updated_at=excluded.updated_at;
  return new;
end; $$;
revoke all on function private.sync_user_api_key_metadata() from public, anon, authenticated;
drop trigger if exists sync_ai_provider_key_metadata on private.video_ai_provider_configs;
create trigger sync_ai_provider_key_metadata after insert or update or delete on private.video_ai_provider_configs
for each row execute function private.sync_user_api_key_metadata();
drop trigger if exists sync_pipeline_secret_key_metadata on private.video_pipeline_secret_configs;
create trigger sync_pipeline_secret_key_metadata after insert or update or delete on private.video_pipeline_secret_configs
for each row execute function private.sync_user_api_key_metadata();

insert into public.user_api_keys(owner_id, provider_id, key_type, vault_secret_id, masked_key, updated_at)
select c.owner_id, c.provider_id, 'text', c.secret_id,
  repeat('•', greatest(4, least(12, length(coalesce(ds.decrypted_secret,''))-4))) || right(coalesce(ds.decrypted_secret,''),4), c.updated_at
from private.video_ai_provider_configs c left join vault.decrypted_secrets ds on ds.id=c.secret_id
on conflict (owner_id,provider_id) do update set key_type=excluded.key_type,vault_secret_id=excluded.vault_secret_id,masked_key=excluded.masked_key,updated_at=excluded.updated_at;

insert into public.user_api_keys(owner_id, provider_id, key_type, vault_secret_id, masked_key, updated_at)
select c.owner_id, c.secret_name, 'service', c.secret_id,
  repeat('•', greatest(4, least(12, length(coalesce(ds.decrypted_secret,''))-4))) || right(coalesce(ds.decrypted_secret,''),4), c.updated_at
from private.video_pipeline_secret_configs c left join vault.decrypted_secrets ds on ds.id=c.secret_id
on conflict (owner_id,provider_id) do update set key_type=excluded.key_type,vault_secret_id=excluded.vault_secret_id,masked_key=excluded.masked_key,updated_at=excluded.updated_at;


-- Server-only listing for the unified API Vault. Returns masked metadata, never decrypted values.
create or replace function public.list_user_api_keys(p_owner_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
begin
  if coalesce(auth.jwt()->>'role','') <> 'service_role' then raise exception 'Service role only'; end if;
  if p_owner_id is null or not exists(select 1 from public.creator_settings s where s.owner_id=p_owner_id) then raise exception 'Owner is not authorized'; end if;
  return coalesce((select jsonb_agg(jsonb_build_object('provider_id',k.provider_id,'key_type',k.key_type,'masked_key',k.masked_key,'updated_at',k.updated_at) order by k.key_type,k.provider_id) from public.user_api_keys k where k.owner_id=p_owner_id),'[]'::jsonb);
end; $$;
revoke all on function public.list_user_api_keys(uuid) from public, anon, authenticated;
grant execute on function public.list_user_api_keys(uuid) to service_role;
