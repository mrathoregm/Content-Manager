# Content Manager

Premium, mobile-responsive creator command center built with HTML, CSS, JavaScript and Supabase.

## Included
- Supabase email/password authentication
- Private creator profile and preferences
- Cloud-saved content ideas, scripts/drafts and research briefs
- Premium responsive dark-gradient creator workspace with specialist AI agent identities
- Trend research, AI idea generation, script/caption drafting and production-pack planning
- Episodic Story Studio: generates connected 5/7/8/10-episode story plans and saves each episode as a separate draft
- Meme & Sound Lab: AI-assisted India-facing meme/audio discovery leads, rights notes, option selection and saved audio preferences
- Approval Queue: review drafts and mark them internally approved; approval does not publish externally
- Social Hub: per-platform connection status and unified display of comments already present in the workspace database
- Creator dashboard pipeline: Discover → Create → Produce → Review → Grow
- GitHub Pages deployment workflow

## Deploy
GitHub Actions deploys the static site to GitHub Pages when changes are pushed to `main`.
Open **Settings → Pages** and ensure the source is **GitHub Actions** if GitHub has not enabled it automatically.

Expected site URL: https://mrathoregm.github.io/Content-Manager/

## Supabase
The frontend uses the project's public publishable key. It is designed for browser use; never put a Supabase service-role key in frontend code.
The database must retain RLS policies restricting each row to its authenticated owner.

In Supabase → Authentication → URL Configuration, add the GitHub Pages URL to:
- Site URL: https://mrathoregm.github.io/Content-Manager/
- Redirect URLs: https://mrathoregm.github.io/Content-Manager/**

Email confirmation can be enabled. New users may need to verify their email before signing in.

## Important limitations
- Meme/audio discovery currently uses Google News RSS search signals and Gemini suggestions. It is not an official Instagram/YouTube trending-audio feed, and audio rights must be checked for each platform.
- Episodic Story Studio generates and saves episode drafts; it does not yet generate finished video files automatically.
- Social channel OAuth, official platform trend ingestion, media rendering, voice synthesis, editing/export, comment sync, analytics sync, scheduled publishing workers and external publishing APIs are still integration phases.
- Approval Queue changes only the internal draft status. No external post, comment reply or other public action is performed.
- YouTube and Meta require their own app credentials, permissions and redirect configuration.
- Paid providers remain disabled by design.

No Vercel deployment is configured.
