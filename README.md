# Content Manager

Premium, mobile-responsive creator command center built with HTML, CSS, JavaScript and Supabase.

## Included
- Supabase email/password authentication
- Private creator profile and preferences
- Cloud-saved content ideas, scripts/drafts and research briefs
- Overview dashboard, production checklist, publishing calendar shell, accounts and comments workspaces
- Responsive dark gradient design with distinct specialist-agent identities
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
Social channel OAuth, live trend ingestion, AI model execution, media rendering, comment sync, analytics sync and publishing are integration phases—not falsely simulated as active. YouTube and Meta require their own app credentials, permissions and redirect configuration. Paid providers remain disabled by design.

No Vercel deployment is configured.
