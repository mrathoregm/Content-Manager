# Content Manager

Premium, mobile-responsive creator command center built with HTML, CSS, JavaScript and Supabase.

## Included
- Supabase email/password authentication
- Private creator profile and preferences
- Cloud-saved content ideas, scripts/drafts and research briefs
- Premium responsive dark-gradient creator workspace with specialist AI agent identities
- Trend research, AI idea generation, script/caption drafting and production-pack planning
- Episodic Story Studio: generates connected 5/7/8/10-episode story plans and saves each episode as a separate draft
- Meme & Sound Lab: AI-assisted India-facing meme/audio discovery leads, Wikimedia Commons CC0/Public Domain/CC BY media candidates with source/license metadata, rights notes, option selection and saved audio preferences
- Copyright & Rights Safety Gate: preliminary asset/license risk screen; unknown or undocumented rights are blocked from internal approval
- Copyright-aware production briefs: original meme insert suggestions, alternatives when uncertain, and timestamped soundtrack cue sheets for music ducking, fades, stops, and track switches
- Approval Queue requires a saved copyright review marked PASS_WITH_DOCUMENTATION before internal approval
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
- Meme/audio discovery currently uses Google News RSS search signals, Wikimedia Commons metadata and Gemini suggestions. It is not an official Instagram/YouTube/TikTok trend or trending-audio feed. Commons metadata is a discovery aid; open each source page and verify its current license and attribution requirements before use.
- Copyright review is a conservative AI-assisted preliminary screen, not legal advice and not a guarantee against claims or strikes. Rights evidence must be retained. A platform-native music library license may be platform-specific; do not reuse that audio on other platforms unless its terms allow it.
- Meme placement and audio mix timing are currently generated as an editor cue sheet. The app does not yet insert meme files into footage, mix audio tracks, or render/export the finished video automatically.
- Episodic Story Studio generates and saves episode drafts; it does not yet generate finished video files automatically.
- Social channel OAuth, official platform trend ingestion, media rendering, voice synthesis, editing/export, comment sync, analytics sync, scheduled publishing workers and external publishing APIs are still integration phases.
- Approval Queue changes only the internal draft status. No external post, comment reply or other public action is performed.
- YouTube and Meta require their own app credentials, permissions and redirect configuration.
- Paid providers remain disabled by design.

No Vercel deployment is configured.
