create or replace function public.save_video_pipeline_secret(p_owner_id uuid,p_secret_name text,p_secret_value text)
returns jsonb
language plpgsql
security definer
set search_path=''
as $$
declare
  v_name text:=lower(trim(coalesce(p_secret_name,'')));
  v_value text:=trim(coalesce(p_secret_value,''));
  v_id uuid;
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then
    raise exception 'Service role only';
  end if;
  if p_owner_id is null or not exists(select 1 from public.creator_settings s where s.owner_id=p_owner_id) then
    raise exception 'Owner is not authorized';
  end if;
  if v_name not in (
    'azure_speech_key','azure_speech_region',
    'tavily_api_key','serper_api_key','cloudinary_cloud_name','cloudinary_api_key',
    'cloudinary_api_secret','cloudflare_account_id','cloudflare_api_token',
    'pollinations_api_key','huggingface_token','pexels_api_key','pixabay_api_key',
    'youtube_client_id','youtube_client_secret','meta_app_id','meta_app_secret'
  ) then raise exception 'Unsupported pipeline secret'; end if;
  if length(v_value)<2 or length(v_value)>4096 then raise exception 'Secret length is invalid'; end if;
  if v_name='azure_speech_region' and v_value !~ '^[A-Za-z0-9-]{2,40}$' then
    raise exception 'Azure Speech region format is invalid';
  end if;
  select secret_id into v_id from private.video_pipeline_secret_configs
   where owner_id=p_owner_id and secret_name=v_name;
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
revoke all on function public.save_video_pipeline_secret(uuid,text,text) from public,anon,authenticated;
grant execute on function public.save_video_pipeline_secret(uuid,text,text) to service_role;
