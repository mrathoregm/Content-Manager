-- Private, chunked media persistence and owner feedback for targeted repair.
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('video-pipeline-assets','video-pipeline-assets',false,52428800,array['application/zip','video/mp4','application/octet-stream'])
on conflict (id) do update set public=false,file_size_limit=excluded.file_size_limit,allowed_mime_types=excluded.allowed_mime_types;

create table if not exists public.video_pipeline_feedback (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  job_id uuid not null references public.video_pipeline_jobs(id) on delete cascade,
  repair_job_id uuid references public.video_pipeline_jobs(id) on delete set null,
  stage text not null check (stage in ('research','script','guardian','images','voice','video','render')),
  feedback text not null check (char_length(feedback) between 3 and 3000),
  status text not null default 'queued' check (status in ('queued','completed','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists video_pipeline_feedback_owner_idx on public.video_pipeline_feedback(owner_id,created_at desc);
create index if not exists video_pipeline_feedback_job_idx on public.video_pipeline_feedback(job_id,created_at desc);
alter table public.video_pipeline_feedback enable row level security;
revoke all on public.video_pipeline_feedback from anon,authenticated;
grant select on public.video_pipeline_feedback to authenticated;
drop policy if exists "Owners can read their video pipeline feedback" on public.video_pipeline_feedback;
create policy "Owners can read their video pipeline feedback"
on public.video_pipeline_feedback for select to authenticated
using ((select auth.uid())=owner_id);

comment on table public.video_pipeline_feedback is 'Owner feedback and stage-specific repair requests; private to the job owner.';
comment on bucket storage.buckets is 'Private bucket for chunked Content Manager pipeline artifacts.';
