# Video Pipeline Worker

The worker is queue-driven. The web app creates a private job through the video-job-control
function; GitHub Actions polls the queue every 15 minutes. The runner authenticates to
video-runner-bridge using GitHub Actions OIDC. No provider key is placed in workflow
inputs, GitHub run metadata, or source code.

## Current sequence

1. Text/search research (Tavily, DuckDuckGo, optional Serper).
2. Text script generation (Groq, OpenRouter Free, Gemini; one bounded repair).
3. Still images for image scenes (Wikimedia Commons with a conservative license allow-list;
   original title-card fallback).
4. Voiceover generation: Microsoft Edge TTS (primary), Azure Speech F0 (optional secure key/region fallback), then gTTS; ffprobe measures each scene duration.
5. Stock footage (Pexels/Pixabay if configured; otherwise animate a still).
6. Guardian review before media work: PASS proceeds; REVISE permits one correction and one second review; AVOID, malformed reports or failed review stop media generation and hold a private draft for owner review.
7. FFmpeg render, captions, CTA, handle watermark, optional Cloudinary preview.

Audio is completed and measured before any Stage 5 video clip is rendered.

## Guardian and approval gate

- Guardian checks source support, originality, copyright/reused-content risk, privacy, safety, advertiser suitability, platform-policy risk, language, story coherence and pacing before image, voice or video work.
- A single bounded revision is allowed, followed by one second Guardian review. Any result other than PASS is held for owner review; media-generation stages are skipped.
- Guardian reports and provider/model metadata are saved with the private job result. This is a risk screen, not a legal opinion or monetization guarantee.

## Security

- Gemini/Groq/OpenRouter keys are read from the existing owner-scoped Vault RPC.
- Other service keys are stored through save_video_pipeline_secret and read only by
  the authenticated runner bridge.
- The bridge verifies GitHub's OIDC JWT, repository, branch, and exact workflow.
- The browser never receives Vault secrets. Do not add keys to localStorage,
  workflow inputs, artifacts, logs, or Git.
- video-job-control accepts only the signed-in user's Supabase session.

## Free-only and rights constraints

- Hugging Face Inference Providers are not called by default; free accounts have no
  included monthly inference credits.
- Gemini 3+ Google Search grounding is not used because it is not available on the
  free API tier. Use Tavily/DuckDuckGo/optional Serper for live search.
- Pollinations is not treated as unlimited free; image generation is not invoked
  without an explicitly configured, verified free allocation.
- Pexels/Pixabay assets retain source and license metadata for review.
- Edge TTS/gTTS output rights are not presumed. Every generated voice requires
  human commercial-rights review before publishing.
- Music is omitted unless the owner supplies a track and confirms its license.
- Cloudinary previews remain stored while awaiting review. Deleting an asset does
  not refund credits already used.
- No automatic public publishing or monetization guarantee is implemented.

## Required next integration

The UI still needs to expose job creation/status and a secure Settings manager for
Tavily, Serper, Cloudinary, Pexels and Pixabay credentials. The SQL RPCs and Edge
Functions in this foundation provide the server-side contract. Do not trigger a
provider test or render until the owner explicitly queues a video job.
