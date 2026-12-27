-- Allow owners to upload an optional, licensed background-music file to the private pipeline bucket.
update storage.buckets
set allowed_mime_types=array[
  'application/zip','video/mp4','application/octet-stream',
  'audio/mpeg','audio/mp3','audio/wav','audio/x-wav','audio/mp4','audio/aac','audio/ogg','audio/webm'
],
file_size_limit=52428800
where id='video-pipeline-assets';
