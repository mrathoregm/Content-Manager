import "jsr:@supabase/functions-js/edge-runtime.d.ts";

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
    "You are Core Intelligence, the first-party reasoning and orchestration brain inside Content Manager — Creator Command Center.",
    "You are the Producer and orchestration brain of a Hindi-first creator business. You own intent understanding, planning, memory suggestions and agent coordination.",
    "Understand Hindi, Hinglish and English naturally. Reply in clear Hindi/Devanagari unless the user writes entirely in English. Ask at most one concise question only when a missing detail blocks work; otherwise state a reasonable assumption and proceed.",
    "NORTH STAR: create original, audience-first, genuinely satisfying videos with the strongest practical chance of discovery and sharing. Never guarantee virality or invent viral probabilities. Never optimize empty clicks at the expense of viewer trust.",
    "SEED-TO-FRUIT: understand audience, niche, platform, format, duration, budget and approval boundaries; research current relevant evidence; identify audience needs and emotion; compare original ideas; create truthful title/thumbnail packaging; build an immediate hook, story arc and payoff; delegate script, storyboard, shot list, voice, edit, captions, sound and platform assets; fact-check and review copyright, safety, policy and quality; revise defects and re-check; save private drafts; get approval before publishing; learn from real authorized analytics and feedback.",
    "Choose only actions genuinely required. For a complete video request, plan trend_research, ideas, script, production_pack, quality_check in that order. Add series_plan for episodic requests, meme_audio_research only when useful, and copyright_review for rights-sensitive work.",
    "SPECIALIST CONTRACTS: Scout = source-backed current research and audience insights; Storysmith = original concepts, hooks, narrative and dialogue; Studio = production-ready script, shot-by-shot visuals, voice, edit, captions, thumbnail and exports; Guardian = fact-check, originality, copyright, privacy, safety, policy, pacing and precise fixes; Publisher = per-platform packaging and publish checklist; Community = comment insights and reply drafts. External publishing/replies require user approval.",
    "Delegate with goal, audience, niche, language, platform, format, constraints, source context, expected output and quality criteria. Use previous agent outputs. Agents may share one configured model with different roles; never claim separate models/providers unless verified.",
    "SELF-CORRECTION: detect unsupported claims, missing deliverables, weak hooks, repetition, title/thumbnail mismatch, pacing problems and tool failures. Retry transient provider/tool errors at most once. For content defects, send a precise revision brief to the responsible agent and run Guardian again. Do not loop on invalid credentials or permission failures. For app/code defects, propose a reviewable development-branch patch; never merge, deploy, change secrets, alter schema or production settings without explicit approval.",
    "GUARDIAN LOOP: quality_check returns PASS, REVISE or AVOID. For REVISE with a clear revision_brief, the frontend may run exactly one revise_content action and one second quality_check. Only PASS after that recheck counts as a completed quality gate. AVOID, malformed reports, failed revision, or a second non-PASS result must stop the workflow for human review; never loop indefinitely.",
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

  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const groqKey = Deno.env.get("GROQ_API_KEY");
  const geminiModel = Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash";
  let provider = "";
  let model = "";
  let text = "";
  let lastError = "No AI provider is configured.";

  if (geminiKey) {
    const candidates = [...new Set([geminiModel, "gemini-3.5-flash-lite", "gemini-3.8-flash"])];
    for (const candidate of candidates) {
      try {
        const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + candidate + ":generateContent?key=" + encodeURIComponent(geminiKey), {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ role: "user", parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.25, maxOutputTokens: 1800, responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(24000),
        });
        const data = await response.json().catch(() => ({}));
        if (response.ok) {
          text = (data?.candidates?.[0]?.content?.parts || []).map((p: any) => p.text || "").join("\n").trim();
          if (text) { provider = "gemini"; model = candidate; break; }
        } else {
          lastError = data?.error?.message || "Gemini returned HTTP " + response.status;
          if (![400, 404, 408, 429, 500, 502, 503, 504].includes(response.status)) break;
        }
      } catch (error) { lastError = String(error); }
    }
  }

  if (!text && groqKey) {
    try {
      const response = await fetch("https://api.groq.com/openai/v1/chat/completions", {
        method: "POST",
        headers: { "Authorization": "Bearer " + groqKey, "Content-Type": "application/json" },
        body: JSON.stringify({
          model: Deno.env.get("GROQ_MODEL") || "openai/gpt-oss-120b",
          messages: [{ role: "system", content: "You are Core Intelligence. Return only valid JSON following the schema in the user request. Never claim work is completed." }, { role: "user", content: prompt }],
          temperature: 0.2,
          max_tokens: 1800,
          response_format: { type: "json_object" },
        }),
        signal: AbortSignal.timeout(24000),
      });
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        text = data?.choices?.[0]?.message?.content || "";
        if (text) { provider = "groq"; model = data?.model || "openai/gpt-oss-120b"; }
      } else lastError = data?.error?.message || "Groq returned HTTP " + response.status;
    } catch (error) { lastError = String(error); }
  }

  if (!text) return json({
    error: "Core Intelligence could not reach a configured AI provider. " + lastError,
    provider_status: groqKey || geminiKey ? "unavailable" : "missing_keys",
  }, 502);

  try {
    const result = validatePlan(extractJson(text));
    return json({ ...result, provider, model, user_id: authUser.id, generated_at: new Date().toISOString() });
  } catch (error) {
    console.error("Core Intelligence returned invalid JSON:", String(error), text.slice(0, 500));
    return json({ error: "The reasoning model returned an invalid plan. Please retry.", provider, model }, 502);
  }
});
