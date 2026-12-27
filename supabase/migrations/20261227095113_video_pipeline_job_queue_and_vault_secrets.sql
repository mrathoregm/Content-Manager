create table if not exists public.video_pipeline_jobs (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  brief jsonb not null,
  status text not null default 'queued' check (status in ('queued','running','awaiting_review','completed','failed','cancelled')),
  attempts integer not null default 0 check (attempts >= 0),
  result jsonb not null default '{}'::jsonb,
  preview_url text,
  error_message text,
  created_at timestamptz not null default now(),
  started_at timestamptz,
  finished_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists video_pipeline_jobs_queue_idx on public.video_pipeline_jobs(status,created_at);
create index if not exists video_pipeline_jobs_owner_idx on public.video_pipeline_jobs(owner_id,created_at desc);
alter table public.video_pipeline_jobs enable row level security;
revoke all on public.video_pipeline_jobs from anon,authenticated;
grant select on public.video_pipeline_jobs to authenticated;
drop policy if exists "Owners can read their video pipeline jobs" on public.video_pipeline_jobs;
create policy "Owners can read their video pipeline jobs" on public.video_pipeline_jobs for select to authenticated using ((select auth.uid())=owner_id);

create table if not exists private.video_pipeline_secret_configs (
  owner_id uuid not null references auth.users(id) on delete cascade,
  secret_name text not null,
  secret_id uuid not null unique,
  updated_at timestamptz not null default now(),
  primary key(owner_id,secret_name)
);
alter table private.video_pipeline_secret_configs enable row level security;
revoke all on private.video_pipeline_secret_configs from anon,authenticated;

create or replace function public.claim_video_pipeline_job()
returns table(id uuid,owner_id uuid,brief jsonb,attempts integer)
language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role only'; end if;
  return query
  with candidate as (
    select j.id from public.video_pipeline_jobs j
    where j.status='queued' and j.created_at>now()-interval '7 days'
    order by j.created_at asc for update skip locked limit 1
  )
  update public.video_pipeline_jobs j
  set status='running',attempts=j.attempts+1,started_at=now(),updated_at=now()
  from candidate c where j.id=c.id
  returning j.id,j.owner_id,j.brief,j.attempts;
end;
$$;

create or replace function public.update_video_pipeline_job(
  p_id uuid,p_status text,p_result jsonb default '{}'::jsonb,
  p_preview_url text default null,p_error_message text default null
) returns boolean language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role only'; end if;
  if p_status not in ('awaiting_review','completed','failed','cancelled') then raise exception 'Invalid terminal job status'; end if;
  update public.video_pipeline_jobs set status=p_status,result=coalesce(p_result,'{}'::jsonb),
    preview_url=nullif(p_preview_url,''),error_message=nullif(left(coalesce(p_error_message,''),2000),''),
    finished_at=case when p_status in ('completed','failed','cancelled') then now() else finished_at end,
    updated_at=now()
  where id=p_id and status in ('running','awaiting_review');
  return found;
end;
$$;

create or replace function public.save_video_pipeline_secret(p_owner_id uuid,p_secret_name text,p_secret_value text)
returns jsonb language plpgsql security definer set search_path=''
as $$
declare v_name text:=lower(trim(coalesce(p_secret_name,''))); v_value text:=trim(coalesce(p_secret_value,'')); v_id uuid;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role only'; end if;
  if p_owner_id is null or not exists(select 1 from public.creator_settings s where s.owner_id=p_owner_id) then raise exception 'Owner is not authorized'; end if;
  if v_name not in ('tavily_api_key','serper_api_key','cloudinary_cloud_name','cloudinary_api_key','cloudinary_api_secret','cloudflare_account_id','cloudflare_api_token','pollinations_api_key','huggingface_token','pexels_api_key','pixabay_api_key','youtube_client_id','youtube_client_secret','meta_app_id','meta_app_secret') then raise exception 'Unsupported pipeline secret'; end if;
  if length(v_value)<2 or length(v_value)>4096 then raise exception 'Secret length is invalid'; end if;
  select secret_id into v_id from private.video_pipeline_secret_configs where owner_id=p_owner_id and secret_name=v_name;
  if v_id is null then
    select vault.create_secret(v_value,'video_pipeline_'||p_owner_id::text||'_'||v_name,'Content Manager video pipeline secret') into v_id;
  else
    perform vault.update_secret(v_id,v_value,'video_pipeline_'||p_owner_id::text||'_'||v_name,'Content Manager video pipeline secret');
  end if;
  insert into private.video_pipeline_secret_configs(owner_id,secret_name,secret_id,updated_at)
  values(p_owner_id,v_name,v_id,now())
  on conflict(owner_id,secret_name) do update set secret_id=excluded.secret_id,updated_at=now();
  return jsonb_build_object('ok',true,'secret_name',v_name,'saved',true);
end;
$$;

create or replace function public.get_video_pipeline_runtime_secrets(p_owner_id uuid)
returns table(secret_name text,secret_value text)
language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role only'; end if;
  if p_owner_id is null then raise exception 'Owner ID is required'; end if;
  return query select c.secret_name,ds.decrypted_secret
  from private.video_pipeline_secret_configs c join vault.decrypted_secrets ds on ds.id=c.secret_id
  where c.owner_id=p_owner_id order by c.secret_name;
end;
$$;

create or replace function public.delete_video_pipeline_secret(p_owner_id uuid,p_secret_name text)
returns boolean language plpgsql security definer set search_path=''
as $$
declare v_id uuid;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role only'; end if;
  delete from private.video_pipeline_secret_configs
  where owner_id=p_owner_id and secret_name=lower(trim(coalesce(p_secret_name,'')))
  returning secret_id into v_id;
  if v_id is not null then delete from vault.secrets where id=v_id; end if;
  return v_id is not null;
end;
$$;

revoke all on function public.claim_video_pipeline_job() from public,anon,authenticated;
revoke all on function public.update_video_pipeline_job(uuid,text,jsonb,text,text) from public,anon,authenticated;
revoke all on function public.save_video_pipeline_secret(uuid,text,text) from public,anon,authenticated;
revoke all on function public.get_video_pipeline_runtime_secrets(uuid) from public,anon,authenticated;
revoke all on function public.delete_video_pipeline_secret(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_video_pipeline_job() to service_role;
grant execute on function public.update_video_pipeline_job(uuid,text,jsonb,text,text) to service_role;
grant execute on function public.save_video_pipeline_secret(uuid,text,text) to service_role;
grant execute on function public.get_video_pipeline_runtime_secrets(uuid) to service_role;
grant execute on function public.delete_video_pipeline_secret(uuid,text) to service_role;
