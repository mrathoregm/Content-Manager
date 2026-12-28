# Content Manager — Project Memory & Handoff
_Last verified: 2026-12-26 (UTC)_

This is the single source of truth for future ChatGPT sessions working on this project. Update this file after every meaningful feature, database, security, deployment, or configuration change. Keep completed, pending, blocked, and unverified items separate. Never mark a feature complete just because UI exists.

## 1. Project identity

- Project: **Content Manager — Creator Command Center**
- GitHub repository: https://github.com/mrathoregm/Content-Manager
- Branch: `main`
- GitHub Pages app: https://mrathoregm.github.io/Content-Manager/
- Supabase project name: `Content manager`
- Supabase project ref: `qwcxqplvfnvgiljhnpqr`
- Supabase region: `ap-south-1` (Mumbai)
- Current hosting/deployment: GitHub Pages via GitHub Actions.
- **Do not deploy to Vercel.** No Vercel deployment is configured.
- Frontend is a static HTML/CSS/JavaScript PWA in `index.html`, with `manifest.webmanifest`, `icon.svg`, and GitHub Pages workflow.
- App uses Supabase JS from CDN and a public publishable key in the browser. Never put service-role/secret keys in frontend code.

## 2. User requirements and non-negotiable constraints

- Keep the app free-first / ₹0-first. Use free tiers and free/open models wherever practical.
- Do not activate paid APIs, subscriptions, paid GPU, or billing without explicit user approval.
- Never silently switch to paid AI providers.
- Do not use Vercel or trigger Vercel deployments unless the user explicitly asks.
- Preserve the existing premium dark gradient / multi-shade visual identity and mobile-responsive layout.
- Be transparent: a UI placeholder is not a working integration. Do not claim that AI generation, OAuth, publishing, rendering, or sync works until tested end-to-end.
- Make changes in small, reviewable steps. After a change that restores or enables a feature, ask the user to test that checkpoint and report the result before proceeding.
- Keep this `PROJECT_MEMORY.md` updated after every meaningful change. Add date, exact files/schema/functions changed, commit SHA, deployment status, tests actually performed, and remaining work.
- Keep Content Manager separate from the user's other project, Snap-IN. Never edit Snap-IN while working here.

## 3. Current repository and deployment state

- Default branch: `main`.
- Latest verified commit at this snapshot: `38ca59c2e41b2c3b1c4111a84e7efc14d9237e3f`.
- Latest commit message: `Add free Wan 2.2 ZeroGPU video option`.
- Latest GitHub Pages workflow run: `51924805268`, completed with conclusion `success`, for the latest commit above.
- The previous two latest deployments also succeeded: LTX video studio and Creator Autopilot.
- Repository files at this snapshot:
  - `.github/workflows/pages.yml`
  - `.nojekyll`
  - `README.md`
  - `icon.svg`
  - `index.html`
  - `manifest.webmanifest`
  - `PROJECT_MEMORY.md` (this file)
- There is no `supabase/` folder or migration SQL file in the GitHub repository at this snapshot. Supabase migration history exists in the hosted project (see section 5).

## 4. Features currently present in the frontend

### App shell and account
- Premium responsive dark-gradient creator dashboard.
- Sidebar and mobile bottom navigation.
- Sections: Overview, Trend Research, Idea Studio, Scripts & Captions, Video Production, Publishing Calendar, AI Agents, Account & Security, Settings.
- Installable PWA manifest and brand icon.
- Supabase email/password authentication.
- Account/profile area includes creator identity/profile fields, login email/account details, verification state, password reset/change and email change flows, and sign out.
- Creator profile fields in database include display name, username, bio, creator brand, website URL, avatar URL, broad location label, and separate business contact email.
- Profile image upload is **not implemented/verified**; only an optional avatar URL field exists in the schema.
- Personal preferences save preferred language and niche; settings save theme, language, niche mode, automation level and free-only budget mode.

### Content workspace
- Overview dashboard and saved-item counters.
- Trend Research: research brief UI and saved research library.
- Idea Studio: manual idea capture and AI generation of exactly five separate ideas.
- Scripts & Captions: script/draft creation, editing/searchable library, and platform-oriented script generation.
- Video Production: production pack/storyboard, voiceover, on-screen text, subtitle and editing-plan workflow; the app stores production pack and quality report text with content drafts.
- Publishing Calendar: personal draft scheduling and scheduled-draft list. Local timezone display was fixed on 2026-12-26.
- AI Agents: specialist agent UI/roles; real execution depends on the configured AI provider.
- Creator Autopilot: one prompt is intended to run research, generate five ideas, create a platform-ready script, create a production pack, and perform a quality review; saves research, ideas and draft/production pack to the workspace. UI/code exists; end-to-end live AI execution must still be tested after the provider key is confirmed configured.

### Video generation options
- LTX Video Fast (13B distilled) community Hugging Face ZeroGPU Space embedded in the Video Production page:
  `https://huggingface.co/spaces/Lightricks/ltx-video-distilled`
- Wan 2.2 TI2V-5B community Hugging Face ZeroGPU Space embedded in the Video Production page:
  `https://huggingface.co/spaces/OpenKing/wan2-video-generation`
- Prompt helpers can copy/use the creator's production script as a starting prompt.
- These are third-party community-hosted demos embedded/linked from the app, **not an app-owned rendering backend or guaranteed production API**. Free GPU capacity, queue, space availability, and limits are controlled by the host. Actual generated files are not automatically proven to be saved into the user's Content Manager library.

## 5. Supabase database — verified live state

Project ref: `qwcxqplvfnvgiljhnpqr`; status at verification: `ACTIVE_HEALTHY`; Postgres 17.

All 10 public tables were present and RLS-enabled at verification. The table listing reported 0 rows in each table at that moment; do not assume there is user data until rechecked.

1. `creator_profiles` — one row per user; creator identity/profile and preferences (user_id, display_name, preferred_language, niche, timezone, username, bio, creator_brand, website_url, avatar_url, location_label, contact_email).
2. `creator_workspaces` — owner workspaces, name and brand color.
3. `content_ideas` — ideas, hook, platforms, niche, format, rationale, trend score, workflow status, optional schedule.
4. `content_items` — content drafts/scripts/captions/hashtags/platforms, format/language, media and thumbnail paths, workflow status, schedule/publish fields, platform URLs, compliance notes, production_pack and quality_report.
5. `research_briefs` — topic, summary, key points, sources, platform signals, researched_at.
6. `agent_runs` — AI agent task/run status, input/output, errors and timestamps.
7. `social_connections` — YouTube/Instagram/Facebook/TikTok connection metadata/status/scopes. Table exists; actual OAuth is not configured/verified.
8. `publish_jobs` — per-content/per-platform publishing queue, status, schedule, attempts and external post details. Table exists; actual publishing is not configured/verified.
9. `comment_inbox` — comments, sentiment, suggested reply, moderation/review status. Table exists; live comment sync is not configured/verified.
10. `creator_settings` — theme, language, niche mode, automation level, budget mode and preferences.

### RLS and migration history
- RLS was enabled on all 10 public tables.
- Verified policies use `TO authenticated` and owner matching (`auth.uid() = owner_id` or `user_id`) for SELECT, INSERT, UPDATE and DELETE. UPDATE policies include both USING and WITH CHECK.
- Hosted Supabase migration history:
  - `20261225150539` — `content_manager_core_schema`
  - `20261225150658` — `content_manager_security_performance_tuning`
  - `20261225163925` — `expand_creator_account_profile`
- No storage buckets were returned by the Storage bucket query at verification. Profile/media uploads therefore still need a deliberate Storage setup with correct policies before implementation.
- Do not create duplicate tables or rerun the original schema blindly. Inspect the live schema and migration history before any database change.

## 6. Supabase Edge Function / AI backend

- Edge Function: `creator-ai`
- Status: ACTIVE; deployed version 6 at verification.
- JWT verification: enabled.
- It requires an authenticated Bearer session and validates the user against Supabase Auth.
- It expects the server-side secret `GEMINI_API_KEY`; the key is not embedded in the frontend.
- The function optionally reads `GEMINI_MODEL`; default in deployed code is `gemini-3.8-flash`.
- **Secret presence/value has not been verified. Never print or store secret values in this file.**
- If the Gemini key is absent, the function returns a clear 503 message asking for a free Google AI Studio key to be added as the Supabase Edge Function secret `GEMINI_API_KEY`.
- Supported actions in deployed version 6:
  - `trend_research`
  - `ideas`
  - `script`
  - `production_pack`
  - `quality_check`
- Trend research attempts to fetch Google Trends India RSS and topic-specific Google News RSS feeds, then asks Gemini to summarize/categorize supplied signals. These are RSS/news/search signals, not verified social-media view rankings.
- Function timeout to Gemini is 32 seconds; AI ideas request exactly five JSON objects.
- Live AI flow must be tested with a signed-in user and actual provider key; don't claim it works just because the function is deployed.

## 7. Completed change history (high-level, chronological)

### 2026-12-25 — Initial app and infrastructure
- Created premium creator dashboard.
- Added installable web app manifest and brand icon.
- Added GitHub Pages deployment workflow and disabled Jekyll processing.
- Added setup/integration README.
- Created Supabase core schema and security/performance tuning migrations.
- Expanded creator account/profile fields and account/security UI.
- Added account summary/profile menu.
- Deployment pipeline established on GitHub Pages.

### 2026-12-26 — Workspace, AI and production workflow
- Simplified personal workspace account/navigation while preserving personal content preferences.
- Improved idea and script workflows with searchable/editable libraries.
- Added saved research library and personal content scheduling.
- Fixed scheduled-draft local timezone display.
- Added AI creator workflow and Facebook channel as a target platform.
- Standardized script defaults for YouTube, Facebook and Instagram.
- Fixed AI controls.
- Added one-click Creator Autopilot.
- Persisted AI production packs with creator drafts.
- Fixed AI idea generation timeout handling and saving five separate ideas.
- Completed Creator Autopilot workflow with five ideas and quality review.
- Added free LTX Video Fast ZeroGPU text-to-video studio.
- Added free Wan 2.2 ZeroGPU video option.
- Latest deployment for Wan 2.2 commit succeeded (run 51924805268).

## 8. Known pending / not yet verified

### High priority
- Confirm whether `GEMINI_API_KEY` is configured in Supabase Edge Function Secrets (check presence only; never expose value).
- Sign in and test all AI actions end-to-end: research, five ideas, script, production pack, quality check and full Creator Autopilot.
- Verify generated outputs persist correctly after refresh/sign-out/sign-in.
- Verify account/profile update, password reset/change, email change and verification flows in a real account.
- Add and test profile photo upload via Supabase Storage; create private bucket and owner-only policies only after planning.
- Review leaked-password protection setting in Supabase Auth and enable if available in the current project plan/configuration.

### Integration phases
- Official YouTube OAuth.
- Official Meta OAuth for Instagram/Facebook.
- Token refresh, secure token storage and scopes.
- Real publishing API integration and scheduled publishing worker/cron/queue.
- YouTube/Meta analytics sync.
- Live comments inbox sync and approved reply workflow.
- Reliable live trend source ingestion and source freshness/attribution.
- Actual media generation/rendering pipeline, saving output files to Storage, thumbnails and exports.
- Connect AI agent run tracking to `agent_runs` with useful status/error display.
- Tests, retry handling, rate limits, cost/quota controls and monitoring.

### Product quality / security
- Check Supabase Security/Performance/Health issues after schema/function changes.
- Verify every table's grants and RLS; review any views/functions/triggers before adding them.
- Keep OAuth tokens and all provider secrets server-side only.
- Add clear consent and human approval before posting, replying, deleting or other external actions.
- Keep the UI honest about demo/placeholder vs active integrations.

## 9. Important technical notes

- The current UI and most JavaScript live in the single `index.html`; inspect before splitting files or replacing large sections.
- Use the existing Supabase project ref above; do not create a new project unless explicitly requested.
- Current frontend uses a public publishable key. Public publishable keys are intended for browser clients; never use service-role or secret keys in the browser.
- The Edge Function is the AI server boundary. Do not call Gemini directly from browser code or expose `GEMINI_API_KEY`.
- Existing hosted database migration history is the source of truth until a local migration workflow is added. There is currently no committed migration folder in this repo.
- The app README explicitly says paid providers remain disabled and YouTube/Meta OAuth, live trend ingestion, AI execution, media rendering, comment sync, analytics sync and publishing are integration phases. This README should be kept aligned as functionality becomes genuinely active.

## 10. Working protocol for every future ChatGPT session

1. Start by reading this file from the repository's `main` branch.
2. Verify the current latest commit and GitHub Pages workflow before changing code.
3. Verify live Supabase project status, table list/migrations, Edge Function version and relevant policies before database/backend changes.
4. Do not trust this file blindly if the live repo or Supabase differs; reconcile and update this file.
5. Make only the next requested change; do not make unrelated redesigns or migrations.
6. Test what can be tested. Clearly state what was and was not tested.
7. After successful implementation, update this file with:
   - Date/time
   - Feature and exact behavior
   - Files changed
   - Supabase migrations/tables/policies/functions changed (if any)
   - Git commit SHA
   - GitHub Actions deployment run/status
   - Actual tests and outcomes
   - Remaining issues
8. Commit the updated `PROJECT_MEMORY.md` to this same repository.
9. At the end of each session, provide the user a concise handoff summary and tell them to paste the latest contents of this file into the next chat if needed.

## 11. Next recommended checkpoint

Before adding another feature, verify the live Creator Autopilot with a signed-in account and check the AI provider key configuration. The code and Edge Function are deployed, but the presence of the Gemini secret and successful end-to-end AI generation are not yet verified.


### 2026-12-26 implementation verification
- Frontend commit: `be90cbbb979e9903ffbadb4db499f7c96cfc28a2` — `Expand Creator Studio UI with approval, episodic stories, meme sound lab and social hub`.
- GitHub Pages workflow run: `51971749166`, run #26, completed `success` for the frontend commit.
- Supabase `creator-ai` Edge Function deployed successfully at version `8` with JWT verification enabled.
- New AI actions in deployed function: `meme_audio_research` and `series_plan`.
- `meme_audio_research` searches Google News RSS for India-facing meme/audio terms and asks Gemini to return sourced suggestions and rights notes. It does not have official Instagram/YouTube trending-audio ranking access.
- `series_plan` asks Gemini for the requested number of connected ~60-second episodes in JSON. Frontend saves each episode as a separate `content_items` draft.
- Frontend now reads the existing `comment_inbox` table and displays up to 40 newest comments in Social Hub.
- Frontend reads `social_connections` to show connection status. Metrics remain explicitly marked as awaiting official API sync.
- Approval Queue can open a draft and change its status to `approved`. This is an internal approval state only; no external post is created or published.
- Audio preferences and the selected meme/sound recommendation are saved under `creator_settings.preferences`.
- No schema change or migration was executed.
- Verification performed: GitHub commit confirmed; GitHub Pages deployment workflow confirmed successful; Supabase Edge Function reported ACTIVE version 8 with both new actions present.
- Not yet tested: browser interaction on the live site; signed-in Meme & Sound Scout call; series generation and multi-row draft insert; saved audio preference round-trip; approval status update from the UI. These require user-session/browser testing.
- Still pending: continuous background autopilot/scheduler; actual video rendering and file storage; voice synthesis; editing/export pipeline; official YouTube/Meta OAuth; live platform metrics and comments sync; actual publishing APIs and worker/cron; platform-specific rights-cleared audio integrations.


### 2026-12-26 copyright-aware media and production update
- Frontend changes:
  - Added a Copyright & Rights Safety Gate panel to Video Production with a field for asset URLs/names and license/permission evidence, plus a preliminary AI risk-review action.
  - Production pack requests now include copyright-safe meme placement instructions and a detailed audio mix cue-sheet requirement: timestamps, track type, relative gain, speech ducking, fade-in/out, stop/switch points, and source/rights status.
  - Production requests pass any selected Meme & Sound Lab option and user-supplied rights notes into the AI production brief.
  - Meme & Sound Lab cards now display rights status/license/attribution and separate media/source links when supplied.
  - Drafts save copyright review results into the existing `content_items.compliance_notes` JSONB field. Reopening a draft restores the saved review.
  - Approval Queue now blocks internal approval unless the saved copyright review status is `PASS_WITH_DOCUMENTATION`. This is only internal workflow approval, not public publishing.
- Backend:
  - Supabase Edge Function `creator-ai` deployed ACTIVE at version 9 with JWT verification enabled.
  - Added `copyright_review` AI action. It is conservative: if permission/license/platform scope/commercial use/attribution is not evidenced, it should mark the asset unknown and block/request proof. It explicitly avoids fair-use guarantees.
  - `production_pack` now retrieves Google Trends/Google News RSS signals and attempts a Wikimedia Commons search. Commons candidates are filtered to CC0, Public Domain, or CC BY metadata; source page, direct asset URL, license, license URL and artist/attribution metadata are provided to Gemini. CC BY-SA/ND/NC are excluded from suggested candidates.
  - `meme_audio_research` also attempts Commons licensed-media lookup. Google News signals are not proof of social-platform virality; no official Instagram/YouTube/TikTok trending-audio API has been connected.
- Existing database schema reused; no migration or table change executed. The existing `content_items.compliance_notes` column is JSONB and RLS was confirmed enabled.
- Frontend commits:
  - `bab0d995d57a231c10519f34dd51943187e99e24` — Copyright & Rights Safety Gate UI and production brief wiring.
  - `f65ad82a28540f19b06c7fb5f25c25531059eddd` — display rights metadata and block approval unless a saved review passes.
  - `f4c24ded3ef6593e6873b80abcc7c648a9c6a3bf` — restore saved rights review when reopening a draft.
- Documentation commit: `d228d0647464db20c6faa21b66685c7b75c62ffe` updates README with the safety workflow and limitations.
- Not yet browser-tested: run copyright review while signed in; save a draft with PASS/NEEDS_USER_CHOICE/BLOCKED results; verify the review persists after refresh; confirm Approval Queue blocks non-PASS drafts and allows PASS_WITH_DOCUMENTATION drafts.
- Not yet implemented: actual automatic meme asset insertion into source footage, file-level soundtrack mixing/ducking/fades, final video rendering/export, and verified platform-native audio-library integration. The current AI output is an edit decision/cue sheet only. Copyright screening is not a legal guarantee.


- Follow-up frontend commits after the initial safety-gate commit:
  - `611c382dca974f3d1531148ec2f9653acd5c3d37` — raised the browser AI timeout to 60 seconds to allow the web research + Commons lookup + Gemini request chain, and clarified that the rights review must be saved with the draft.
  - `63e32f099e41ef108d4c09d5356f6b3603769042` — clears prior copyright review state when starting/saving a different draft to prevent one video's clearance from carrying over to another.
  - `78584af36f87ca7b41f8d13a7d2f1c6d1695e1c4` — restores the selected Meme & Sound Lab option from saved creator preferences for later production briefs.
- Latest frontend Pages workflow at the time of this note: run `51972765076` for commit `78584af36f87ca7b41f8d13a7d2f1c6d1695e1c4`; it was in progress/waiting and final outcome must be rechecked. Do not claim this final revision is live until that workflow succeeds.


### 2026-12-26 — Premium Creator Studio visual redesign
- User confirmed the premium dark-gradient reference direction and requested the Content Manager UI be brought closer to that polished creator-studio look.
- Updated `index.html` only: added a visual hero preview panel (storyboard/video preview, waveform, AI workflow chips), refined the dark multi-shade background, sidebar/navigation, typography, cards, buttons, pipeline tiles, forms, hover states, and mobile layout.
- Existing app sections, Supabase logic, AI actions, account/auth flow, content forms, and approval rules were left in place. No database, Edge Function, secrets, or paid provider changes.
- Frontend commit: `7b1f9794cecfc633a5c2510743d0b96c5c339966`.
- GitHub Pages workflow run: `51973816258`, run #38; queued at the time this note was written. Deployment is not yet confirmed.
- Tests performed: source anchors checked before edit; GitHub accepted the complete `index.html` update. No signed-in browser visual/functional test has been performed yet.
- Next checkpoint: wait for Pages deployment success, then open the live site on desktop/mobile and inspect the Overview hero, sidebar, cards, and all existing navigation/actions. Fix any visual overflow or regressions before proceeding.


### 2026-12-27 — First-party Core Intelligence foundation (development branch only)

- User clarified that Content Manager itself must have intelligence, not merely act as a dashboard for external AI services. The website must understand natural-language instructions, plan tasks, coordinate specialist agents, retain workspace memory, and use external models as tools.
- Development branch: `ai-studio-rebuild`, based on the currently verified `main` commit `671f34cfd2708572726541b90527a2c108c32375`. Draft PR #1 is open: https://github.com/mrathoregm/Content-Manager/pull/1. Check the current branch head/compare view for the latest commit count; this handoff file is updated in the same branch. **Not merged and not deployed to GitHub Pages.**
- Added `assets/js/core-intelligence.js` and loaded it from `index.html` with cache version `v=4`.
  - Adds a native Content Manager Intelligence panel to Overview, with Hindi/Hinglish free-text input and quick prompts.
  - Includes local intent/planning fallback, category and duration inference, specialist-agent plan display, serial action execution, and passes prior agent outputs into later steps.
  - Persists recent conversation turns, last plan, and explicitly stated stable preferences in the existing owner-protected `creator_settings.preferences.core_intelligence` JSON object. No new table or SQL migration.
  - Uses the existing `creator-ai` actions for execution; it does not claim that a production pack is an MP4 or that a video has been published.
- Added `supabase/functions/creator-brain/index.ts` and deployed a separate Edge Function `creator-brain`, ACTIVE version 1, JWT verification enabled. A non-deploying GitHub Actions syntax-validation workflow was added at `.github/workflows/validate-core-intelligence.yml`; a validation run has not yet been observed. It authenticates the user, returns a validated JSON intent/plan, and keeps provider keys server-side. It tries the configured `GEMINI_MODEL` / Gemini API (with `gemini-2.5-flash` fallback) and optionally uses `GROQ_API_KEY` with `openai/gpt-oss-120b` as a backup if configured. The existing `creator-ai` function remains unchanged at version 20.
- No new database tables, RLS policies, or SQL migrations were applied. No Vercel deployment. No GitHub Pages deployment. Main branch and live website remain unchanged.
- Verification performed: GitHub accepted all branch file commits; Supabase accepted and activated `creator-brain` v1; `list_edge_functions` confirms both `creator-brain` v1 and existing `creator-ai` v20 are ACTIVE. The new function's source bundled successfully after correcting a prompt-string escaping error.
- **Not yet verified:** signed-in browser call from the new Overview panel, Gemini planner response quality, Groq fallback (requires `GROQ_API_KEY` secret), memory persistence in a real user session, complete sequential workflow, mobile layout, or any MP4 render. Do not call this production-ready until these tests pass.
- Next checkpoint: create a safe preview path for `ai-studio-rebuild` (without changing the live main Pages deployment), then ask the user to test the new panel on the 8 GB ASUS Chromebook C523 and Samsung Galaxy S23 Plus. After that, improve Gemini/agent orchestration and implement provider connections one at a time.
- Device correction from user: ASUS Chromebook C523 has **8 GB RAM**, and the user also uses a **Samsung Galaxy S23 Plus**. Test both; do not assume the Chromebook has 4 GB RAM.


## 14. Creator Brain — seed-to-fruit operating system (2026-12-27)

### User's expanded requirement
- Creator Brain should behave like a human creative producer and autonomously manage the complete content lifecycle ("बीज से फल तक"): understand brief, research current web evidence, understand audience, choose original concepts, create truthful title/thumbnail packaging, hook/story/script, production plan, quality review, correction, private draft saving, approved publishing, and post-publication learning.
- It should understand specialist-agent roles and delegate work to them with previous outputs and clear task contracts.
- It should detect mistakes, make bounded corrections, and learn stable creator preferences.
- It should try to maximize the practical potential for discovery/sharing while never guaranteeing virality or inventing metrics.
- User wants to be asked one thing at a time only when a decision or missing credential is necessary; they will provide updates.
- User allows the assistant to ask what should/shouldn't be done.

### Changes committed on development branch only
- Branch: `ai-studio-rebuild`; production `main` and GitHub Pages were not changed.
- Added `CREATOR_BRAIN_PLAYBOOK.md`: operating doctrine, seed-to-fruit lifecycle, heuristic viral-potential rubric, platform-aware principles, agent contracts, delegation format, self-correction contract, autonomy boundaries and current integration caveats.
- Updated `supabase/functions/creator-brain/index.ts`: expanded system prompt with Producer/Chief Creator Officer role, end-to-end video workflow, specialist agent contracts, bounded self-correction, honest web research rules, platform principles, viral-potential rubric and approval boundaries.
- Updated `assets/js/core-intelligence.js`: clearer Creator Producer UI introduction, validates returned action names against an allowlist, persists model-suggested stable memory updates, adds a full seed-to-fruit quick prompt, and explains specialist-agent roles/approval boundaries in the UI.
- Updated `index.html`: bumped Core Intelligence asset cache version to v5 and AI Connections asset version to v2.
- Updated `.github/workflows/validate-core-intelligence.yml`: syntax checks now include both Core Intelligence and AI Connections browser scripts; paths include the playbook.
- AI Connections Hub work from the previous stage remains in this development branch.
- Recent relevant commits include:
  - `cec43262b57396125d171c1811fd5fbe97c5e2f1` — playbook
  - `80211167dedf403e2f8fcddef875cc21221a9697` — Creator Brain prompt doctrine
  - `2830be2ad3078f56b5a468a11664f49b05bcd2cb` — action allowlist and memory updates
  - `d893185119d93af5c830067f53ee10de7e28f166` — UI delegation explanation
  - `9b0f97781acb1472098c0917931e750f5da43f30` — cache version bump
  - `37356688931e051632d0b749e102c4b39ae5d4a8` — validation workflow paths

### Verified vs not yet verified
- The new playbook and source changes are committed to `ai-studio-rebuild`; latest verified validation workflow run passed.
- The deployed Supabase `creator-brain` Edge Function has NOT been updated in production; its new code exists in the branch only.
- The website frontend has NOT been merged to `main` or deployed to GitHub Pages.
- No signed-in browser end-to-end test has been run for the new planner prompt, memory updates, delegated execution, or AI Connections.
- The Creator Brain can currently orchestrate existing actions through the configured `creator-ai` Edge Function. Specialist names are role instructions, not separate AI models/providers unless separately connected and verified.
- Existing Trend Research currently uses a limited topic-specific Google News RSS sample before Gemini synthesis. This is not a general web crawler, complete search engine, social listening system, or direct social-platform analytics. More web/search integrations must be selected and tested separately.
- The system prompt defines bounded self-correction and review policy; a fully autonomous code patching agent, automatic quality-driven revision loop, real media rendering, OAuth publishing, and analytics feedback loop are not yet implemented/verified.
- No paid APIs enabled, no Vercel deployment, no production schema changes, no secrets changed.


### General web search layer added to development branch (2026-12-27)
- Added `supabase/functions/creator-ai/index.ts` to the development branch, sourced from the currently deployed `creator-ai` v20 Edge Function and extended with Tavily general web search.
- Trend research now attempts Tavily Search in keyless mode (`X-Tavily-Access-Mode: keyless`) when no `TAVILY_API_KEY` secret exists; if a key is present it uses Bearer auth. It keeps the existing Google News RSS fallback, deduplicates URLs, and sends result titles, URLs, dates, snippets and source types to Gemini.
- Tavily keyless mode is rate-limited and may be unavailable under load. Optional API key can be added later as server-side `TAVILY_API_KEY`; the user has not been asked to add it yet. Official Tavily documentation currently states keyless Search/Extract is available for free with rate limits, and a free account offers 1,000 monthly credits without a credit card.
- AI Connections Hub now identifies Tavily as the next web-search step after Gemini. Its live research integration has not yet been end-to-end tested.
- Validation workflow checks both browser JS modules and runs `deno check --no-lock` against both Creator Brain and Creator AI Edge Function source files. Initial type-check found a union-field issue and an EdgeRuntime type declaration gap; both were fixed. GitHub Actions run `52063186787` (commit `d8101606443daaaf4ad9da4652d6e0faaf9d1bdf`) completed successfully: browser syntax and both Edge Function type checks passed.
- This new Creator AI source is in the branch only; no production Edge Function deployment has occurred.


- Additional Tavily refinement: standalone `ideas`, `script`, `production_pack` and `series_plan` tasks now also attempt Tavily general search when no earlier Scout `trend_research` result is included. Full workflows reuse the earlier research context to reduce duplicate search calls. This code is still development-branch-only and needs a signed-in end-to-end run.


### Guardian self-correction loop added (2026-12-27)
- `creator-ai/index.ts`: added `revise_content` action. Guardian `quality_check` now requests structured JSON with PASS / REVISE / AVOID, issue severity, exact fixes, revision brief and evidence gaps. JSON response mode is enabled for quality checks. Creator AI accepts up to 10,000 characters of task context so the previous agent's draft and Guardian report can be handed off.
- `core-intelligence.js`: downstream agents receive up to 9,000 characters from recent prior outputs. After Guardian returns REVISE with a clear brief, Core Brain runs exactly one `revise_content` task and one second Guardian quality check. Only PASS after the second check counts as a completed quality gate. AVOID, invalid/malformed report, missing revision brief, failed revision/recheck, or second non-PASS stops the workflow as `needs_attention`; it does not publish.
- `creator-brain/index.ts`: planner is aware of the one-pass Guardian loop and `revise_content` action.
- Validation: GitHub Actions run `52063640915` (commit `88b4957d35acc5b0f4ebb5288b25353f9af58be2`) completed successfully. Browser JS syntax checks and Deno type checks for both Edge Functions passed.
- End-to-end behavior still awaits Gemini secret availability and a signed-in browser test. This loop is bounded and does not modify the Content Manager application source code itself.


## Live API audit and Connections update — 2026-12-28

- Rechecked the live Supabase project `qwcxqplvfnvgiljhnpqr` (Content manager, ap-south-1, ACTIVE_HEALTHY) and the main GitHub branch.
- Live Edge Functions are ACTIVE: `creator-brain` v7, `video-job-control` v4, `manage-video-pipeline-secrets` v3, `manage-video-ai-keys` v3, `creator-ai` v30, and `video-runner-bridge` v4.
- Queried Vault metadata only (never secret values). The only stored provider entries visible were owner-scoped Gemini, Groq and OpenRouter keys. Their actual validity and end-to-end response are not verified by metadata alone. No pipeline service credentials were found in the Vault name listing: Tavily, Serper, Cloudflare, Azure Speech, Pexels, Pixabay and Cloudinary still need owner-provided credentials if those optional paths are to be activated.
- Updated `assets/js/ai-connections.js` to expose missing active-worker service credential fields for Pexels, Pixabay and Cloudinary, and clarified which optional services are not wired (Pollinations and Hugging Face automatic adapters). Existing Tavily, Serper, Cloudflare and Azure fields remain. Commit: `c7efaadb41807647675b17551a1a82d2258b63de`.
- Provider API credentials cannot be created on the owner's behalf; the owner must create each free account/key and paste it into the authenticated Connections page. Keys must only be saved to Supabase Vault, never chat, Git, browser storage or workflow inputs. Add and verify one provider at a time.
- Worker code supports Tavily -> Serper optional research fallbacks, Cloudflare FLUX behind explicit free-allocation confirmation, Edge TTS -> optional Azure Speech -> gTTS, Pexels -> Pixabay stock video, and optional Cloudinary preview storage behind explicit free-plan confirmation. These are not equivalent to AI video generation.
- Social OAuth/publishing/analytics for YouTube and Meta remain deferred until the video pipeline and app are complete; no social credentials are present in the current active secret list.
- Supabase live security issue check returned a warning: leaked-password protection is disabled. This contradicts the earlier user-reported enabled state; treat the live checker as the current observed state and verify/enable in Supabase Auth settings.
- GitHub Actions validation for the Connections UI commit completed successfully. GitHub Pages deployment was still in progress at the time of this note; do not mark it deployed until a successful Pages run is observed.
- No provider key was tested, no AI/video generation was triggered, and no paid/billing service was activated during this audit.
