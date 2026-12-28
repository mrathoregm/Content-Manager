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


---

## Live implementation update — 2026-12-27 (after PR #11)

This section supersedes the earlier Smart Repair / persistent storage status above.

### Newly implemented
- **Private persistent artifacts:** Supabase Storage bucket `video-pipeline-assets` is private. Worker uploads 8 MiB chunks through short-lived signed upload URLs issued by the OIDC-protected bridge. Bucket object limit is 50 MiB per chunk; no service-role key is sent to the browser or runner.
- **Persistent preview:** final MP4 is stored as chunks and the signed preview URLs are generated on demand for the authenticated owner. Cloudinary remains optional.
- **Supervisor feedback:** owner can submit feedback, select the affected stage, and queue a repair job. Feedback is recorded in `video_pipeline_feedback`.
- **Targeted repair worker:** supports Research, Script, Guardian, Images, Voice, Video assets and FFmpeg Render. It restores the saved job bundle, reruns the selected stage and its dependent stages, and reuses unaffected assets.
- **Guardian-held drafts:** script/research state is saved even when Guardian blocks media generation, allowing Script/Guardian repair without generating media.
- **Deployment:** PR #11 merged as `7584742ef422a667352c7b6a7ff24d1ab614ea53`; GitHub Pages deployment run #79 succeeded. Supabase migration `20261227114254_video_pipeline_artifacts_and_feedback` applied. `video-runner-bridge` and `video-job-control` are ACTIVE version 2.
- **CI:** Validate Video Pipeline run #19 succeeded, including JS syntax, Python syntax, dependencies, FFmpeg/ffprobe, offline render smoke test and Deno type checks.
- **Verification boundary:** no real video job, provider API, media upload or repair cycle has been run. Smart Repair is implemented and deployed, but its first end-to-end run remains unverified until an owner-authorized test job is created.

### Remaining Partial features — implementation backlog before social integrations

| Stage | Partial feature | Work that can still be completed without a new external API key | Key / external dependency when needed |
|---|---|---|---|
| 1 Research | Trend research coverage and ranking | Better deduplication, freshness scoring, source quality labels, topic clustering, and a reusable research brief | Tavily or Serper for stronger search coverage; current DuckDuckGo fallback remains |
| 3 Images | Image creation / sourcing | Improve original title-card graphics, image sizing, crop safety and per-scene fallback handling | Cloudflare Workers AI key/account for optional FLUX; Commons remains no-key fallback |
| 5 Video | Video asset coverage | Better scene-to-asset matching, local still/video fallback, aspect-ratio checks and clip validation | Pexels and/or Pixabay keys for stock-video search; hosted AI video is not wired and is not assumed free |
| 6 Render | Captions, BGM and polish | Better phrase-level caption timing, layout controls, transition presets, safe-area checks, audio normalization and user-supplied licensed BGM upload | No API key for local FFmpeg processing; a music file must be supplied by the owner with rights confirmed |
| 6 Storage | Retention and cleanup | Add owner controls for retention, delete old bundles/previews and storage quota warnings | Supabase Storage quota applies; Cloudinary is optional and consumes its plan credits |
| 7 Preview | Review and asset inspection | Add downloadable source/asset manifest, per-scene asset inspection and repair history | No new API key for UI/metadata work |
| 7 Supervisor | Better diagnostics | Add repair history, stage diff and validation report improvements | Existing configured text provider (Groq/OpenRouter/Gemini) for AI diagnosis; no new platform key |

### Not implemented / intentionally deferred until the final social-platform stage

- YouTube OAuth, channel connection, upload, scheduling, publish verification and token refresh.
- Instagram / Facebook OAuth, professional account connection, media publishing and publish verification.
- Platform analytics collection, audience metrics, comments retrieval, sentiment summaries and reply drafts tied to connected accounts.
- Verified-publish-triggered cleanup of hosted media.

These are intentionally deferred per owner instruction. No YouTube, Instagram or Facebook work is to begin until the rest of the creator app and media pipeline are complete.

### Current API/key checklist (not requested to add yet)

Already supported by the secure in-app Vault manager:
- Text AI: Groq, OpenRouter, Gemini (ordered fallback; Gemini only with no-billing free-tier confirmation).
- Research: Tavily, Serper (optional; DuckDuckGo fallback works without a key).
- Image: Cloudflare account ID + Workers AI token (optional; requires explicit free-allocation confirmation).
- Voice: Azure Speech key + region (optional fallback; Edge TTS and gTTS remain available).
- Stock video: Pexels, Pixabay (optional).
- Cloudinary cloud name + API key + API secret (optional; free-plan usage confirmation required).

No social-platform keys are requested at this stage.


### Additional Stage 6 work completed after PR #11

- **PR #12 merged:** phrase-level SRT caption cues are now generated locally from measured scene narration duration; FFmpeg applies loudness normalization; final MP4 is checked with ffprobe for video/audio streams, vertical 1080×1920 dimensions and duration consistency. Offline smoke test covers caption splitting and final MP4 validation. Timing is estimated from word count, not a phoneme-level forced-alignment service.
- **PR #13 merged:** owner can optionally upload their own MP3/WAV/M4A/AAC/OGG/WEBM background track (maximum 50 MiB). The UI requires an explicit rights confirmation. Upload goes directly to the private Supabase Storage bucket through a short-lived signed URL; the worker downloads it through the authenticated OIDC bridge and uses it only when the owner confirmation is true. Saved repair bundles retain the track.
- BGM storage allow-list migration `20261227114924_allow_owner_bgm_upload` applied; bucket remains private, with a 50 MiB per-object limit.
- Supabase Edge Functions `video-job-control` and `video-runner-bridge` are ACTIVE version 3.
- GitHub Pages deployment run #82 succeeded.
- No music file, AI generation, or external provider API test was run. The new BGM upload flow is code/infra deployed but awaits the owner's first real upload test.


### Final no-new-key implementation pass — 2026-12-27

- **PR #14 merged:** Review panel now lists each scene's visual source, license, creator/artist attribution and source page, plus voice/stock rights warnings, owner BGM status and persistent-storage sizes.
- **GitHub Pages deployment #84 succeeded** for the asset-review panel.
- **Current remaining Partial list (before social-platform work):**
  1. **Research:** stronger source freshness/relevance scoring, clustering and ranking; current DuckDuckGo works without a key, Tavily/Serper remain optional.
  2. **Images:** improve no-key Commons/title-card selection, crop/subject framing and fallback quality; Cloudflare FLUX remains optional and allocation-gated.
  3. **Video assets:** stronger clip relevance/quality validation and better no-key still fallback; Pexels/Pixabay need keys. No hosted AI-video service is wired as a guaranteed free option.
  4. **Render polish:** transition presets, more caption layout controls and final safe-area/legibility checks. Phrase captions, audio loudness normalization, MP4 stream/dimension/duration validation and owner BGM upload are now implemented.
  5. **Storage lifecycle:** owner-controlled deletion/retention, quota warnings and safe cleanup of old bundles/previews. Persistent private storage and signed previews are implemented; storage usage remains subject to the Supabase plan allowance.
  6. **Supervisor UX:** repair history, per-stage before/after comparison and richer diagnostics. Stage-specific repair itself is implemented.
- **Still Not Implemented and deliberately postponed:** YouTube/Instagram/Facebook OAuth and publishing; connected-account analytics; platform comments retrieval, sentiment summaries and reply workflows; publish-confirmed asset cleanup. These stay for the final platform stage as instructed.
- No new API key is needed for phrase captions, loudness normalization, MP4 validation, private artifact storage, targeted repair, owner-supplied BGM upload, or asset-license inspection.
- **No live provider generation or BGM upload has been run.** CI/offline FFmpeg tests pass; first end-to-end owner test remains pending.


## Creator Voiceover Studio — implemented and deployed 2026-12-27

- **PR #15 merged:** https://github.com/mrathoregm/Content-Manager/pull/15
- **GitHub Pages deployment #86 succeeded:** https://github.com/mrathoregm/Content-Manager/actions/runs/52106124146
- **Validation run #33 succeeded:** browser JS syntax, Python syntax, FFmpeg render smoke test including full-track voiceover merge, and Deno checks.
- New `assets/js/voiceover-studio.js` and Puter.js v2 CDN script loaded by `index.html`.
- Studio providers are routed through Puter.js: OpenAI `gpt-4o-mini-tts`, ElevenLabs `eleven_v3`, and AWS Polly neural as an optional no-key provider. Voices are loaded dynamically through Puter's voice catalogue.
- Five creator mood presets, custom mood field, OpenAI instructions, ElevenLabs v3 emotion tags/stability, preview, 0.8x–1.3x playback speed, MP3 download, and speed-adjusted WAV export are implemented.
- A generated WAV can be attached to the next video job. It uploads directly to the private `video-pipeline-assets` bucket through a signed owner-authenticated upload URL. The OIDC runner bridge verifies that the asset path belongs to the queued job owner.
- The video worker uses the exact supplied narration text (the script model must segment it without changing spoken words), measures the WAV, distributes visual scene timing by narration word count, and merges the full WAV track with visuals/captions/BGM using FFmpeg.
- Guardian revisions are prevented from silently changing locked custom narration; mismatches hold the job for review to avoid audio/caption drift.
- Supabase Edge Functions `video-job-control` and `video-runner-bridge` are ACTIVE version 4. The private storage bucket remains private, 50 MiB per file, and accepts `audio/wav`.
- **Billing/availability caveats:** Puter uses a user-pays model: each user's free allowance may be followed by paid usage. It is not an unlimited permanent ₹0 guarantee. OpenAI currently marks `gpt-4o-mini-tts` deprecated with shutdown scheduled for 2027-01-06; the UI displays this warning. ElevenLabs usage through Puter is also subject to the user's Puter allowance/billing.
- No real voice generation or provider API test was run. The code, FFmpeg full-track merge, and deployment are verified; the first live Puter sign-in/generation/upload test remains pending owner action.


## Live API inventory — 2026-12-28

### Verified backend inventory
- Supabase project `qwcxqplvfnvgiljhnpqr` is ACTIVE_HEALTHY in Mumbai; six relevant Edge Functions are ACTIVE (creator-brain v7, creator-ai v30, video-job-control v4, video-runner-bridge v4, manage-video-ai-keys v3, manage-video-pipeline-secrets v3).
- Vault metadata query found only owner-scoped Gemini, Groq and OpenRouter entries. This proves stored entries exist, not that their credentials are valid. No optional pipeline service key names were present in the metadata result.
- The worker source contains adapters for Tavily/Serper research, Cloudflare FLUX, Azure Speech F0 fallback, Pexels/Pixabay stock footage and Cloudinary preview upload. Each is optional and needs the corresponding owner key(s); Cloudflare/Cloudinary require explicit free-budget confirmation.
- Connections UI now exposes Pexels, Pixabay and Cloudinary fields alongside existing Tavily, Serper, Cloudflare and Azure fields. Pollinations and Hugging Face remain unrequested because their automatic adapters are not active. UI commit: `c7efaadb41807647675b17551a1a82d2258b63de`.

### API onboarding order (₹0-first)
1. Tavily — first choice for stronger research; free tier currently advertises 1,000 credits/month without a card. Keep fallback and stop before any paid plan/overage. [Official pricing](https://www.tavily.com/pricing).
2. Pexels — free stock-video source; default limit 200 requests/hour and 20,000/month, with required source/photographer attribution. [Docs](https://www.pexels.com/api/documentation/).
3. Pixabay — free stock-video source; default 100 requests/60 seconds, cache search results for 24 hours and download assets to our storage rather than permanently hotlinking. [Docs](https://pixabay.com/api/docs/).
4. Azure Speech F0 — optional voice fallback; free tier advertises 0.5M neural TTS characters/month. [Pricing](https://azure.microsoft.com/en-in/pricing/details/speech/).
5. Cloudflare Workers AI — optional image generation; 10,000 Neurons/day free allocation, hard stop at quota; some models require billing. [Pricing](https://developers.cloudflare.com/workers-ai/platform/pricing/).
6. Cloudinary — optional previews; 25 monthly credits, no card on Free. Keep disabled until owner confirms usage budget. [Pricing](https://cloudinary.com/pricing).
7. Serper — optional second search provider only if free quota/account is confirmed; do not enable paid overage.

### Not yet ready / deliberately deferred
- Pollinations and Hugging Face automatic adapters are not wired; do not request their keys now.
- YouTube and Meta OAuth, publishing, analytics and comments are not yet implemented/verified. Keep for the later social-integration phase.
- Supabase issue check reported leaked-password protection disabled (warning); recheck Auth settings and enable before inviting additional users.
- The owner must create provider accounts and supply keys. No secret values are stored in GitHub or this audit. Test each key through the authenticated manager before marking it connected.
- UI validation passed for the 2026-12-28 Connections change; GitHub Pages deployment status must be checked separately. No real API test or media job was run.
