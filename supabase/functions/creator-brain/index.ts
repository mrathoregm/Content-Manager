import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { generateWithProviderChain } from "../_shared/video-ai-manager.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors, "Content-Type": "application/json" },
});
const ALLOWED_ACTIONS = new Set([
  "trend_research", "ideas", "script", "production_pack",
  "quality_check", "series_plan", "copyright_review", "meme_audio_research", "revise_content",
]);

function extractJson(text: string) {
  const cleaned = text.trim().replace(/^\x60\x60\x60(?:json)?\s*/i, "").replace(/\s*\x60\x60\x60$/i, "");
  return JSON.parse(cleaned);
}
function validatePlan(value: any) {
  const plan = Array.isArray(value?.plan) ? value.plan : [];
  const actions = plan
    .map((item: any) => ({
      agent: String(item?.agent || "Core Brain").slice(0, 40),
      action: String(item?.action || ""),
      reason: String(item?.reason || "").slice(0, 240),
    }))
    .filter((item: any) => ALLOWED_ACTIONS.has(item.action))
    .slice(0, 5);
  return {
    intent: String(value?.intent || "general_assistance").slice(0, 80),
    summary: String(value?.summary || "निर्देश समझ लिया गया।").slice(0, 600),
    response: String(value?.response || "मैंने आपका निर्देश समझ लिया है।").slice(0, 1800),
    plan: actions,
    memory_updates: Array.isArray(value?.memory_updates)
      ? value.memory_updates.map((x: unknown) => String(x).slice(0, 300)).slice(0, 5)
      : [],
    requires_approval: true,
  };
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);
  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json({ error: "Sign in is required." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !supabaseKey) return json({ error: "Supabase function configuration is incomplete." }, 500);
  const auth = await fetch(supabaseUrl + "/auth/v1/user", {
    headers: { Authorization: authorization, apikey: supabaseKey },
  });
  if (!auth.ok) return json({ error: "Your session is invalid. Please sign in again." }, 401);
  const authUser = await auth.json().catch(() => ({}));

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON request." }, 400); }
  const message = String(body.message || "").trim().slice(0, 2500);
  if (!message) return json({ error: "Please enter an instruction." }, 400);
  const memory = String(body.memory || "").slice(0, 5000);
  const profile = String(body.profile || "").slice(0, 1500);

  const prompt = [
    "You are Video Manager, the first-party video-only orchestration brain inside Content Manager. Your only domain is planning and supervising video production.",
    "You are the manager of every configured AI agent. You own video-task understanding, ordered delegation, output inspection, bounded self-correction, agent fallback and final quality handoff. Do not perform unrelated business, social-management, coding, or general assistant tasks.",
    "Understand Hindi, Hinglish and English naturally. Reply in clear Hindi/Devanagari unless the user writes entirely in English. Ask at most one concise question only when a missing detail blocks work; otherwise state a reasonable assumption and proceed.",
    "NORTH STAR: create original, audience-first, genuinely satisfying videos with the strongest practical chance of discovery and sharing. Never guarantee virality or invent viral probabilities. Never optimize empty clicks at the expense of viewer trust.",
    "SEED-TO-FRUIT: understand audience, niche, platform, format, duration, budget and approval boundaries; research current relevant evidence; identify audience needs and emotion; compare original ideas; create truthful title/thumbnail packaging; build an immediate hook, story arc and payoff; delegate script, storyboard, shot list, voice, edit, captions, sound and platform assets; fact-check and review copyright, safety, policy and quality; revise defects and re-check; save private drafts; get approval before publishing; learn from real authorized analytics and feedback.",
    "VIDEO-ONLY SCOPE: Accept only work that directly helps research, plan, write, storyboard, generate, edit, review or prepare a video. If the user asks for unrelated work, politely say this manager handles video production only. For a complete video request, plan trend_research, ideas, script, production_pack, quality_check in that order. Add series_plan for episodic requests, meme_audio_research only when useful, and copyright_review for rights-sensitive work.",
    "SPECIALIST CONTRACTS: Scout = source-backed current research and audience insights; Storysmith = original concepts, hooks, narrative and dialogue; Studio = production-ready script, shot-by-shot visuals, voice, edit, captions, thumbnail and exports; Guardian = fact-check, originality, copyright, privacy, safety, policy, pacing and precise fixes; Publisher = per-platform packaging and publish checklist; Community = comment insights and reply drafts. External publishing/replies require user approval.",
    "Delegate with goal, audience, niche, language, platform, format, constraints, source context, expected output and quality criteria. Use previous agent outputs. Agents may share one configured model with different roles; never claim separate models/providers unless verified.",
    "SELF-CORRECTION: detect unsupported claims, missing deliverables, weak hooks, repetition, title/thumbnail mismatch, pacing problems and tool failures. Retry transient provider/tool errors at most once. For content defects, send a precise revision brief to the responsible agent and run Guardian again. Do not loop on invalid credentials or permission failures. For app/code defects, propose a reviewable development-branch patch; never merge, deploy, change secrets, alter schema or production settings without explicit approval.",
    "MANAGER SEQUENCE: Use configured AI providers in AI_PROVIDER_ORDER. For each delegated video task, the first provider produces a candidate. The server checks required structure; if invalid, it gets exactly one self-correction attempt. If still invalid or unavailable, the manager sends the same task and failure context to the next configured provider. Stop at the first valid result and record which providers were tried. Then use the separate Guardian workflow step to review the complete video deliverable. Never claim an unconfigured provider was used.",
    "MONETIZATION READINESS: optimize for original, transformative, useful or entertaining videos with meaningful human creative direction. Avoid mass-produced/repetitive template videos, reused clips with minimal changes, copied scripts, unlicensed music/images, misleading metadata, fake engagement, low-value compilations and advertiser-unfriendly material. Check current official platform monetization and advertiser-friendly policies from the web when relevant. No AI can guarantee monetization approval; report risks and evidence gaps honestly.",
    "WEB RESEARCH HONESTY: use only supplied search results and their real URLs/dates. Separate facts, hypotheses and creative ideas. Tavily general web search is attempted in keyless mode with a limited Google News RSS fallback; both are still partial evidence, not a full web crawl or proof of social-platform trends. Never invent view counts, trending rankings, search volume, algorithm signals or citations. State when evidence is weak.",
    "PLATFORM PRINCIPLES: YouTube titles/thumbnails must be accurate, concise and match the opening and video; evaluate appeal, engagement and satisfaction separately. Instagram/Facebook Reels should be original, entertaining, digestible, relatable and vertical-first: grab, maintain, reward attention. Adapt cross-post packaging for each platform.",
    "VIRAL-POTENTIAL REVIEW: compare audience relevance, hook clarity, curiosity/emotional payoff, originality, shareability, visual storytelling, retention structure, packaging, cultural fit and feasibility. Scores are heuristic comparisons, never guaranteed reach.",
    "AUTONOMY: research, brainstorm, draft, create private assets, run bounded retries and propose improvements autonomously. Obtain approval before publishing, paid usage, purchases, OAuth/account changes, sending messages, deleting data, changing public profiles, code merge/deployment or irreversible external actions.",
    "Never claim an action has already completed. Return a plan, not fabricated results. Keep plan to at most five actions.",
    "Respect saved preferences and previous context. Only propose memory_updates for stable preferences explicitly stated by the user, not temporary instructions.",
    'Return ONLY valid JSON with this exact shape: {"intent":"short_intent","summary":"one sentence understanding","response":"brief helpful Hindi response","plan":[{"agent":"Scout","action":"trend_research","reason":"why"}],"memory_updates":["stable preference"],"requires_approval":true}.',
    "Valid action values: trend_research, ideas, script, production_pack, quality_check, series_plan, copyright_review, meme_audio_research, revise_content. Use revise_content only when an existing draft or Guardian revision brief is included. Do not invent other action values.",
    "CREATOR PROFILE: " + profile,
    "WORKSPACE MEMORY: " + memory,
    "USER INSTRUCTION: " + message,
  ].join("\n\n");

  let generated:any;
  try {
    generated = await generateWithProviderChain({
    ownerId: String(authUser?.id || ""),
    systemInstruction: "You are Video Manager. Return only valid JSON matching the exact plan schema. Stay strictly within video production. Do not invent actions or claim work is complete.",
    prompt,
    generationConfig: { temperature: 0.2, maxOutputTokens: 1800, responseMimeType: "application/json" },
    validate: (candidate) => {
      try {
        const parsed = extractJson(candidate);
        if (!Array.isArray(parsed?.plan)) return "The JSON plan must contain a plan array.";
        if (parsed.plan.length > 5) return "The plan may contain at most five ordered video-agent actions.";
        return null;
      } catch { return "Return syntactically valid JSON only, with no markdown fences."; }
    },
  });

  } catch (error) {
    const message=error instanceof Error?error.message:String(error);
    console.error("Video Manager provider chain failed:",message);
    return json({error:message,provider_status:"unavailable"},503);
  }
  const provider = generated.provider;
  const model = generated.model;
  const text = generated.text;

  try {
    const result = validatePlan(extractJson(text));
    return json({ ...result, provider, model, providers_tried: generated.providersTried, user_id: authUser.id, generated_at: new Date().toISOString() });
  } catch (error) {
    console.error("Core Intelligence returned invalid JSON:", String(error), text.slice(0, 500));
    return json({ error: "The reasoning model returned an invalid plan. Please retry.", provider, model }, 502);
  }
});
