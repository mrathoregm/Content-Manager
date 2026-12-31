# Content Manager — Creator Command Center | Project State

_Last repository inspection: 2026-12-31 (Asia/Kolkata)_  
_Quick-start handoff for future ChatGPT sessions. Read this file first, then consult the detailed project documents linked below. Verify the live repository, Supabase and provider status before relying on any historical status._

## 1. Project identity

- Product: **Content Manager — Creator Command Center**.
- Repository: https://github.com/mrathoregm/Content-Manager
- Default branch: `main`.
- GitHub Pages site: https://mrathoregm.github.io/Content-Manager/
- Frontend: static HTML/CSS/JavaScript PWA. Main shell and most page markup/styles remain in `index.html`; specialist modules live in `assets/js/`.
- Supabase project ref: `qwcxqplvfnvgiljhnpqr`, Mumbai region (`ap-south-1`) per the latest checked-in implementation audit.
- Hosting/deployment: GitHub Pages via GitHub Actions.
- No Vercel deployment. Do not deploy to Vercel or trigger Vercel usage unless explicitly requested.
- Keep this project fully separate from Snap-IN.

## 2. Owner goals and hard constraints

- Private, owner-first Creator Command Center; possible multi-user support later, but owner-only API-key and management controls.
- Budget = ₹0/free-tier first. No paid provider, paid plan, paid overage, billing, GPU or subscription without explicit approval.
- Never silently switch to a paid model/provider. Check current free-tier limits and stop before paid overage.
- Language preference: Hinglish/Hindi for creator output. Niche/mode: research. Automation preference: maximum, within the owner's safety and approval limits.
- User's long-term goal: research trends and viral potential, generate original ideas and episodes, scripts, scenes, voice, video, edits, captions, platform packaging, then support publishing, analytics and comments.
- Target video duration includes a 5-minute goal where feasible. The current pipeline job form offers 1/3/5/8/10-minute targets; a selected target is not proof of successful generation.
- Owner keeps final approval. Never auto-publish, auto-reply publicly or take an irreversible external action without explicit owner approval.
- Copyright/monetization safety matters: prefer original scripts/assets, retain source/license evidence, block unknown rights from approval, and never promise a copyright strike-free or monetization-safe outcome.
- Connect and verify providers sequentially, one at a time. Never call a key connected unless a real authenticated provider test succeeded.
- Preserve the premium, polished, dark-gradient, mobile-responsive Creator Studio design.
- Keep the owner informed; explain blockers and ask only one decision at a time when a decision is required.

## 3. Existing detailed project records

Use these together; do not replace or ignore them:

- `PROJECT_MEMORY.md` — long-form owner requirements, prior decisions, project history and working protocol. Its opening metadata says it was last verified 2026-12-26, so reconcile it against newer sources.
- `IMPLEMENTATION_AUDIT.md` — detailed pipeline truth table, architecture, API inventory, deployment/test boundaries and later implementation updates. The checked-in copy includes an API inventory dated 2026-12-28.
- `CREATOR_BRAIN_PLAYBOOK.md` — Creator Brain role, provider delegation, fallback and approval rules.
- `README.md` — user-facing feature summary and important limitations.
- `automation/video_pipeline/README.md` — worker/pipeline setup and behavior.

If these documents conflict, inspect current code and Supabase. Record the newer verified state here and then reconcile the older detailed document in a separate focused update.

## 4. Current repository architecture reviewed on 2026-12-31

### Frontend modules

The current `index.html` loads:
- `assets/js/ui-language.js`
- `assets/js/core-intelligence.js`
- `assets/js/ai-connections.js`
- `assets/js/voiceover-studio.js`
- `assets/js/pipeline-studio.js`
- `assets/js/creator-command-center.js`

Main page includes Overview, Research, Ideas, Scripts, Production, Calendar, Agents, Approval, Social, Account, Connections, Settings and Studio/Vault areas. The current source includes the premium responsive dashboard shell.

### Creator Brain and agent roles

Preserve the specialist roles:
- **Scout** — trend/topic research and source discovery.
- **Storysmith** — original concept, hook, script, dialogue and captions.
- **Studio** — scene, visual, voice and production planning.
- **Guardian** — facts, originality, rights, safety, policy and quality review.
- **Publisher** — future distribution/scheduling integration.
- **Community** — future comments/audience-care workflow.

These are task roles, not necessarily six separate AI models. Creator Brain coordinates tasks and delegates to configured providers. Provider/model metadata must be recorded; validate outputs and use sequential fallback rather than claiming every agent is independently powered.

### Secure API management

- `assets/js/ai-connections.js` implements a sequential AI Connections Hub for Gemini, Groq and OpenRouter, plus connection testing through the authenticated `creator-brain` function.
- `assets/js/pipeline-studio.js` implements the private API Keys & Settings Manager and explicit video-job controls.
- Provider credentials are submitted to authenticated Supabase Edge Functions and stored in Supabase Vault. The pipeline manager explicitly states keys are not stored in browser localStorage or GitHub workflow inputs.
- Saving a key is not the same as testing it. A successful save/list response must not be described as a verified provider connection.
- Do not put provider secrets in frontend source, localStorage, database user rows, logs, GitHub Actions inputs or this document.
- Owner preference for a simple, sequential one-provider-at-a-time onboarding flow remains important.

### Video pipeline architecture (checked-in audit)

- Research: Tavily when configured, DuckDuckGo fallback, then Serper when configured. Google News RSS is also used for research signals in the Creator Brain. These are not official social-platform trending rankings.
- Text/script: Groq → OpenRouter free models → Gemini with an explicit no-billing/free-tier confirmation gate.
- Guardian: separate pre-media review; non-PASS/failed review holds the job and prevents media generation.
- Images: optional Cloudflare FLUX with explicit free-allocation confirmation → Wikimedia Commons conservative license allow-list → original generated title-card fallback. Pollinations/Hugging Face adapters must not be assumed active just because they were discussed.
- Voice: edge-tts → optional Azure Speech F0 → gTTS fallback in the worker. A separate Creator Voiceover Studio exists; its providers/allowances must be checked before use.
- Stock/video assets: Pexels → Pixabay → Commons/title-card Ken Burns fallback. No hosted AI-video generation should be represented as an unlimited free service.
- Rendering: FFmpeg vertical video, scene timing, captions, CTA/social handle and audio merge/normalization/validation. Phrase-level caption timing is estimated, not phoneme-level forced alignment.
- Storage: private Supabase Storage artifacts and signed previews; optional Cloudinary preview upload only with explicit free-plan confirmation.
- Smart Repair: owner feedback and stage-specific repair workflow are implemented in the checked-in audit, but the first real end-to-end repair cycle was not verified there.
- Job worker: GitHub Actions schedule checks the queue every 15 minutes; one queued job per run. It is not an always-running autonomous process and does not create content unless a job is queued.

## 5. API and integration status — be precise

### Backend inventory recorded in the 2026-12-28 audit

- Supabase project was reported ACTIVE_HEALTHY in Mumbai.
- Vault metadata showed owner-scoped Gemini, Groq and OpenRouter entries. This proves entries existed, **not** that credentials were valid or provider calls succeeded.
- Optional Tavily, Serper, Cloudflare, Azure Speech, Pexels, Pixabay and Cloudinary adapters/fields exist in code. Their credentials were not confirmed present in the audit's Vault metadata result.
- Each optional provider must be configured and tested through the authenticated manager before it is marked connected.
- Cloudflare and Cloudinary require explicit free-budget confirmation.
- No API secret values belong in project documentation.

### Provider/cost caveats

- Cloudinary Free has a finite monthly credit allowance; do not treat it as unlimited storage or video delivery.
- Cloudflare Workers AI has a finite free allocation; stop at quota.
- Pexels/Pixabay have rate limits and attribution/terms to follow.
- Hugging Face hosted inference is not a guaranteed ₹0 fallback for free accounts.
- Pollinations must not be treated as unlimited/no-key.
- Puter-based voice features may become user-pays after any free allowance; do not use paid quota without approval.
- Any model/provider whose current free-tier status is uncertain must remain disabled until verified.
- Keep paid OpenAI use disabled unless the owner explicitly approves it.

## 6. Current feature status: implemented in code vs proven live

### Present in repository / implementation audit
- Supabase email/password authentication and private creator workspace.
- Saved research, ideas, scripts/drafts and production briefs.
- Creator Brain orchestration and specialist agent roles.
- Secure API connection and Vault manager modules.
- Video job queue, private artifact storage, preview flow and stage-specific repair code.
- Guardian and copyright review gates.
- Episodic story planning and draft saving.
- Meme/audio discovery and source/license notes.
- Voiceover studio and FFmpeg production workflow.
- Internal approval queue. Approval changes internal draft status only; it is not public publishing.
- Social Hub UI and database structures for connections/comments.

### Not yet verified by a real end-to-end run
- Live provider credentials and real research/script generation.
- A real video job using live external providers, real voice generation, stock downloads and hosted preview.
- First real owner voiceover generation/upload and first Smart Repair cycle.
- Live platform OAuth, publishing, analytics or comments synchronization.

### Not implemented / deliberately deferred in the checked-in audit
- YouTube OAuth/upload/scheduling/publish verification/token refresh.
- Instagram/Facebook OAuth and official publishing integration.
- Connected-platform analytics and insights collection.
- Live platform comment retrieval, sentiment summaries and human-approved reply drafts.
- Public auto-publishing and auto-replies.
- Verified-publish-triggered cleanup.

The checked-in audit says social-platform work is deliberately postponed until the creator app and media pipeline are ready. Do not start social OAuth/publishing before that stage unless the owner changes the order.

## 7. Important next steps

Proceed one checkpoint at a time:

1. Read the latest `IMPLEMENTATION_AUDIT.md`, `PROJECT_MEMORY.md` and this file; reconcile dates/claims.
2. Verify current GitHub Actions workflow status and Supabase project/functions/migrations. Do not assume historical success is current.
3. Inspect Vault metadata only (never reveal values). Test the existing Gemini/Groq/OpenRouter provider chain with an owner-authorized connection test; record exact result and model.
4. Onboard optional providers sequentially in the agreed ₹0-first order. A sensible next candidate from the 2026-12-28 audit is Tavily, then Pexels, then Pixabay, then Azure Speech F0; confirm current free limits before each. Do not request social keys yet.
5. Run one explicitly owner-authorized end-to-end test video job only after provider readiness and free-tier confirmations. Record every stage's provider, result, quota/cost caveat and failure.
6. Verify persistent preview, stage repair, voiceover/BGM, Guardian and copyright evidence.
7. Only after the creator/media workflow is reliable, begin the later YouTube/Meta OAuth, publishing, analytics and comments phase.

## 8. Latest source checkpoints inspected

| File | Inspected blob SHA |
|---|---|
| `index.html` | `c191e602169a3c1c92e0f6e009f25e6b1797fc9c` |
| `README.md` | `27087b0d0d8495905ed1b5c9c7fe21c54beae279` |
| `IMPLEMENTATION_AUDIT.md` | `ee73f57c2a6ff017b0f84e95a6b9024f0c603b80` |
| `PROJECT_MEMORY.md` | `5c8cf9626f640b1ba31c16906cd87af9e6325598` |
| `CREATOR_BRAIN_PLAYBOOK.md` | `0403d1c0f6aa96510fb5d0dc0ada61dabd36eb95` |
| `assets/js/ai-connections.js` | `a9fde2e86bc88e9362ff46a592ff98e301bb165f` |
| `assets/js/core-intelligence.js` | `bfb2635f53b4312e09c38940aae94bc15884aa08` |
| `assets/js/pipeline-studio.js` | `3df968050ec984e577171350aadb912ecd9064a0` |

Latest inspected documentation commit:  
https://github.com/mrathoregm/Content-Manager/commit/bd324bad06de98e7aa4b9896fbd5edc156131711

## 9. Handoff protocol

At the start of every Content Manager session:
1. Read this `PROJECT_STATE.md` first.
2. Read the relevant detailed sections of `IMPLEMENTATION_AUDIT.md`, `PROJECT_MEMORY.md` and `CREATOR_BRAIN_PLAYBOOK.md`.
3. Check the live main branch and GitHub Actions status.
4. Check Supabase directly before backend/database/security work.
5. Verify provider/key status without exposing secrets.
6. Make only the requested next change; do not claim untested functionality.
7. After each meaningful change, update this file and the relevant detailed record with exact files, migration/function changes, commit SHA, deployment status and tests actually run.

This is a project handoff summary, not a verbatim transcript of all prior chats. Keep old chats until the owner is comfortable that important decisions are preserved here.
