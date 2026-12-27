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
  "quality_check", "series_plan", "copyright_review", "meme_audio_research",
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
    "Understand Hindi, Hinglish and English naturally. Reply in clear Hindi/Devanagari unless the user writes entirely in English.",
    "Choose only actions that are genuinely required. Do not create a video if the user only asks a question. For a complete video request, plan research, ideas, script, production_pack, then quality_check in that order.",
    "Use these specialist agents: Scout handles research; Storysmith handles ideas/scripts/series; Studio handles production packs; Guardian handles quality/copyright; Publisher and Community require explicit human approval and are not executable in this planner.",
    "Never claim an action has already completed. Return a plan, not fabricated results. Keep plan to at most five actions.",
    "Respect saved preferences and previous context. Only propose memory_updates for stable preferences explicitly stated by the user, not temporary instructions.",
    'Return ONLY valid JSON with this exact shape: {"intent":"short_intent","summary":"one sentence understanding","response":"brief helpful Hindi response","plan":[{"agent":"Scout","action":"trend_research","reason":"why"}],"memory_updates":["stable preference"],"requires_approval":true}.',
    "Valid action values: trend_research, ideas, script, production_pack, quality_check, series_plan, copyright_review, meme_audio_research. Do not invent other action values.",
    "CREATOR PROFILE: " + profile,
    "WORKSPACE MEMORY: " + memory,
    "USER INSTRUCTION: " + message,
  ].join("\n\n");

  const geminiKey = Deno.env.get("GEMINI_API_KEY");
  const groqKey = Deno.env.get("GROQ_API_KEY");
  const geminiModel = Deno.env.get("GEMINI_MODEL") || "gemini-2.5-flash";
  let provider = "";
  let model = "";
  let text = "";
  let lastError = "No AI provider is configured.";

  if (geminiKey) {
    const candidates = [...new Set([geminiModel, "gemini-2.5-flash"])];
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
