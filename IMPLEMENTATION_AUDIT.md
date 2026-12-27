# Full Prompt Implementation Audit

Audit date: 2026-12-27
Repository: https://github.com/mrathoregm/Content-Manager
Default branch: main
Hosting: GitHub Pages
Backend: Supabase (ap-south-1)
Budget policy: no paid API calls, no unapproved generation, no auto-publishing.

## Actual repository structure

```text
Content-Manager/
├── .github/
│   └── workflows/
│       ├── generate_video.yml
│       ├── pages.yml
│       ├── validate-core-intelligence.yml
│       └── validate-video-pipeline.yml
├── assets/
│   └── js/
│       ├── ai-connections.js
│       ├── core-intelligence.js
│       └── pipeline-studio.js
├── automation/
│   └── video_pipeline/
│       ├── README.md
│       ├── pipeline.py
│       ├── requirements.txt
│       └── smoke_test.py
├── supabase/
│   ├── functions/
│   │   ├── _shared/video-ai-manager.ts
│   │   ├── creator-ai/index.ts
│   │   ├── creator-brain/index.ts
│   │   ├── manage-video-ai-keys/index.ts
│   │   ├── manage-video-pipeline-secrets/index.ts
│   │   ├── video-job-control/index.ts
│   │   └── video-runner-bridge/index.ts
│   └── migrations/
│       ├── 20261227095113_video_pipeline_job_queue_and_vault_secrets.sql
│       ├── 20261227095619_video_pipeline_secret_listing.sql
│       └── 20261227110500_add_azure_speech_vault_keys.sql
├── CREATOR_BRAIN_PLAYBOOK.md
├── PROJECT_MEMORY.md
├── README.md
├── index.html
├── manifest.webmanifest
├── icon.svg
└── .nojekyll
```

## Stage-by-stage truth table

| Stage | Present in main | Exact implementation / gap |
|---|---|---|
| 1 Research | Partial | Video worker uses Tavily when configured, then DuckDuckGo, then Serper. It does not currently use Gemini Google Search Grounding. Creator Brain separately has Tavily/Google News RSS research, but this is not the same as the video worker's trend pipeline. |
| 2 Script | Present, bounded | Groq -> OpenRouter free models -> Gemini (Gemini only when the job explicitly confirms no-billing free tier). Strict scene JSON validation and one schema repair. |
| 2 Guardian | Present after PR #9 | Separate text-AI review before media work; one revision and one second review. Non-PASS or failed review holds the job and skips media generation. Not a legal/monetization guarantee. |
| 3 Images | Partial | Cloudflare FLUX is optional behind explicit free-allocation confirmation; then Wikimedia Commons conservative license allow-list; then original generated title-card graphic. Pollinations and Hugging Face are not wired into this worker. |
| 4 Voice | Present with caveats | edge-tts -> official Azure Speech F0 (if key/region configured) -> gTTS. Each file is measured with ffprobe before video asset assembly. Hugging Face Kokoro/MMS is not wired. Voice commercial rights require review. |
| 5 Video assets | Partial | Pexels -> Pixabay -> Commons/title-card Ken Burns fallback. No hosted AI-video generation. |
| 6 Render | Partial | FFmpeg vertical clips, measured scene durations, concat audio/video, SRT captions, meme-keyword text overlays, CTA and social handle. Background music is included only if owner supplies a track and confirms its license. Giphy/Tenor are not integrated. |
| 6 Storage | Partial | Optional Cloudinary final-preview upload after explicit free-plan confirmation. A Cloudinary delete helper exists but is not connected to a verified publish event. No Supabase Storage or GitHub Releases media fallback is currently wired. A temporary GitHub Actions artifact is kept for 7 days, but is not a persistent in-app preview URL. |
| 7 Preview | Partial | App can play the Cloudinary preview URL when one exists; it displays script, research and voice provider. Jobs without a hosted preview cannot stream from the worker's ephemeral filesystem. |
| 7 Smart repair | Not implemented | No user feedback action, no persisted per-stage assets, and no targeted stage-only rerun. |
| 7 Publish | Not implemented | Public publishing is disabled. No YouTube/Instagram OAuth flow or publish action is connected. |
| 8 Analytics/comments | Not implemented | No connected YouTube/Instagram metrics, comments inbox, sentiment summarizer or reply-draft workflow yet. |

## Free-tier corrections to the supplied prompt

- Hugging Face Inference Providers currently list **no included monthly credits for Free users**. Do not treat HF TTS or hosted video inference as a guaranteed ₹0 fallback. Source: https://huggingface.co/docs/inference-providers/main/pricing
- Pollinations no longer supports the old “unlimited, no-key” assumption. Free models have account-wide rate limits (20 requests/minute and 2,000 per rolling 24 hours) and require a positive eligible Quest/paid balance. Source: https://gen.pollinations.ai/docs/tag/text
- Cloudflare Workers AI currently includes 10,000 Neurons/day on Free; over-allocation requires Paid Workers plan. The app gates use behind an explicit confirmation. Source: https://developers.cloudflare.com/workers-ai/platform/pricing/
- Cloudinary Free is $0 with 25 monthly credits; storage, transformations and bandwidth all draw on the allowance. It is not a promise of unlimited video storage or streaming. Sources: https://cloudinary.com/pricing and https://cloudinary.com/documentation/billing_and_plans
- Pexels default API limits are 200 requests/hour and 20,000/month; attribution and API terms apply. Source: https://www.pexels.com/api/documentation/
- Pixabay default API limit is 100 requests per 60 seconds; attribution/source disclosure is requested. Source: https://pixabay.com/api/docs/
- YouTube Data API is free to call within quota, but OAuth and quota rules apply. `videos.insert` has a dedicated upload quota bucket and default daily limits; do not equate “free API” with unlimited upload. Source: https://developers.google.com/youtube/v3/docs/videos/insert
- Instagram publishing/insights require an Instagram Professional (Business or Creator) account, a Meta developer app, user-granted permissions and potentially App Review/Advanced Access. Consumer personal accounts are not supported by the API. Sources: https://www.postman.com/meta/instagram/documentation/6yqw8pt/instagram-api and https://developers.facebook.com/docs/insights/overview
- Gemini Google Search Grounding is not a safe ₹0 assumption for current Gemini 3+ API free-tier projects. Google developer forum guidance says Gemini 3+ API grounding is unavailable on the Free Tier; paid projects may have a monthly allowance then charge. Keep Tavily/DDG/Serper as the actual video research chain unless the owner's account and pricing explicitly verify otherwise. Source: https://discuss.ai.google.dev/t/google-search-grounding/191945

## Security and deployment facts

- The GitHub repository is **public** (the web app itself requires sign-in for private user data). Never put secrets in source code or frontend storage.
- API credentials are saved through authenticated Supabase Edge Functions into Supabase Vault. GitHub Actions uses OIDC to authenticate to the runner bridge; credentials are fetched server-side and are not passed as workflow_dispatch inputs or GitHub Secrets.
- The current workflow is enabled and scheduled every 15 minutes. The repository is public, so GitHub-hosted standard runner minutes for public repositories are free under GitHub's current Actions billing rules. Source: https://docs.github.com/en/actions/concepts/billing-and-usage
- The worker processes one queued job per run. It does not continuously generate content without a queued job.
- No real provider generation, voice generation, video job, upload, OAuth or publishing has been run as part of this audit.

## Required remaining work

1. Persist source assets and intermediate media (private Supabase Storage or Cloudinary with an owner-approved budget) so preview and stage-only repairs survive GitHub runner termination.
2. Add user feedback records and a repair API that reuses unaffected stored assets and reruns only the diagnosed stage plus render.
3. Implement YouTube OAuth, upload, scheduling, publish result verification and token refresh.
4. Implement Instagram Login / Graph API OAuth for Professional accounts, public media hosting, Reel publishing and publish verification.
5. Implement analytics collection for views/likes/followers/comments and insights, plus AI sentiment summaries and human-approved reply drafts.
6. Connect Cloudinary cleanup only after a verified successful publish and keep a retention option for the owner's review copy.
7. Run a real end-to-end test only after the owner has configured the required free-tier accounts/credentials and explicitly authorizes a single test job.

## Current verified deployment checkpoint

- PR #9 (Guardian pre-production gate) merged to main: commit `3878e0ff8bd3c81bd59aff4121cd16b80153cdd3`.
- Validate Video Pipeline workflow run #14 succeeded, including Node syntax, Python syntax, dependency install, FFmpeg/ffprobe, offline FFmpeg render smoke test and Deno type checks.
- GitHub Pages deployment run #77 succeeded for the same main commit.
- This verifies deployment and offline pipeline mechanics only. It does not verify live external provider accounts, actual TTS, real stock downloads, Cloudinary upload, social OAuth, publishing or analytics.
