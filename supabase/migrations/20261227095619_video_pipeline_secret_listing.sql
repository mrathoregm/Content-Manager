create or replace function public.list_video_pipeline_secrets(p_owner_id uuid)
returns table(secret_name text,masked_key text,updated_at timestamptz)
language plpgsql security definer set search_path=''
as $$
begin
  if coalesce(auth.jwt()->>'role','')<>'service_role' then raise exception 'Service role only'; end if;
  if p_owner_id is null then raise exception 'Owner ID is required'; end if;
  return query select c.secret_name,
    repeat('•',greatest(0,least(8,length(ds.decrypted_secret)-4)))||right(ds.decrypted_secret,4),
    c.updated_at
  from private.video_pipeline_secret_configs c
  join vault.decrypted_secrets ds on ds.id=c.secret_id
  where c.owner_id=p_owner_id order by c.secret_name;
end;
$$;
revoke all on function public.list_video_pipeline_secrets(uuid) from public,anon,authenticated;
grant execute on function public.list_video_pipeline_secrets(uuid) to service_role;
