// Shared video-only AI provider manager.
// Free-tier provider keys are read from encrypted Supabase Vault at runtime.
export type VideoAIRequest = {
  systemInstruction: string; prompt: string; generationConfig?: Record<string, unknown>;
  validate?: (text: string) => string | null; maxProviders?: number; timeoutMs?: number; excludeProviders?: string[]; ownerId?: string;
};
type Provider = { id: string; kind: "gemini" | "openai"; key: string; baseUrl?: string; model: string; priority: number };
type ProviderResult = { text: string; provider: string; model: string; usage: unknown; providersTried: string[] };
type VaultProvider = { provider_id: string; api_key: string; model: string | null; priority: number };

async function loadVaultProviders(ownerId: string): Promise<VaultProvider[]> {
  const url = Deno.env.get("SUPABASE_URL"), key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if (!url || !key) return [];
  try {
    const response = await fetch(url.replace(/\/$/, "") + "/rest/v1/rpc/get_video_ai_provider_runtime_secrets", {
      method: "POST", headers: { "apikey": key, "Authorization": "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ p_owner_id: ownerId }), signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) { console.warn("Vault provider lookup unavailable:", response.status); return []; }
    const rows = await response.json();
    return Array.isArray(rows) ? rows.filter(row => row?.provider_id && row?.api_key) : [];
  } catch (error) { console.warn("Vault provider lookup failed:", String(error)); return []; }
}

function parseModels(value: string | null, providerId: string): string[] {
  const defaults: Record<string, string[]> = {
    gemini: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite", "gemini-3.1-flash-lite"],
    groq: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b", "llama-3.3-70b-versatile"],
    openrouter: ["openrouter/free", "deepseek/deepseek-r1:free", "qwen/qwen-2.5-72b-instruct:free", "meta-llama/llama-3.3-70b-instruct:free", "nvidia/nemotron-3.5-super-vl:free", "google/gemma-4-26b-a4b-it:free"]
  };
  if (!value) return defaults[providerId] || [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) return parsed.map(String).filter(Boolean).slice(0, 12);
  } catch { /* Backward-compatible single model ID. */ }
  return [value].filter(Boolean);
}

function configuredProviders(vaultProviders: VaultProvider[] = []): Provider[] {
  const providers: Provider[] = [];
  const baseUrls: Record<string, string> = {
    groq: "https://api.groq.com/openai/v1", openrouter: "https://openrouter.ai/api/v1"
  };
  const supported = new Set(["gemini", "groq", "openrouter"]);
  for (const row of vaultProviders) {
    const id = String(row.provider_id).toLowerCase();
    if (!supported.has(id)) continue;
    const key = String(row.api_key || "");
    if (!key) continue;
    for (const model of parseModels(row.model, id)) {
      providers.push({ id, kind: id === "gemini" ? "gemini" : "openai", key, model, baseUrl: baseUrls[id], priority: Number(row.priority) || 99 });
    }
  }
  // Legacy Edge Function secrets remain supported only for providers with a free API tier.
  const legacy: Record<string, { keyEnv: string; modelEnv: string; models: string[]; baseUrl?: string; kind: "gemini" | "openai" }> = {
    gemini: { keyEnv: "GEMINI_API_KEY", modelEnv: "GEMINI_MODEL", models: ["gemini-3.8-flash", "gemini-3.6-flash", "gemini-3.5-flash-lite"], kind: "gemini" },
    groq: { keyEnv: "GROQ_API_KEY", modelEnv: "GROQ_MODEL", models: ["openai/gpt-oss-120b", "qwen/qwen3.8-27b", "openai/gpt-oss-20b"], baseUrl: "https://api.groq.com/openai/v1", kind: "openai" },
    openrouter: { keyEnv: "OPENROUTER_API_KEY", modelEnv: "OPENROUTER_MODEL", models: ["openrouter/free"], baseUrl: "https://openrouter.ai/api/v1", kind: "openai" }
  };
  for (const [id, config] of Object.entries(legacy)) {
    if (providers.some(item => item.id === id)) continue;
    const key = Deno.env.get(config.keyEnv);
    if (!key) continue;
    const selected = Deno.env.get(config.modelEnv);
    const models = selected ? [selected, ...config.models.filter(model => model !== selected)] : config.models;
    for (const model of models) providers.push({ id, kind: config.kind, key, model, baseUrl: config.baseUrl, priority: 90 });
  }
  return providers.sort((a, b) => a.priority - b.priority || ["gemini", "groq", "openrouter"].indexOf(a.id) - ["gemini", "groq", "openrouter"].indexOf(b.id));
}

async function callProvider(provider: Provider, systemInstruction: string, prompt: string, generationConfig: Record<string, unknown> = {}, timeoutMs = 28000) {
  if (provider.kind === "gemini") {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/" + encodeURIComponent(provider.model) + ":generateContent?key=" + encodeURIComponent(provider.key), {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ system_instruction: { parts: [{ text: systemInstruction }] }, contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig }),
      signal: AbortSignal.timeout(timeoutMs)
    });
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data?.error?.message || provider.id + " HTTP " + response.status);
    const text = (data?.candidates?.[0]?.content?.parts || []).map((part: any) => part.text || "").filter(Boolean).join("\n").trim();
    if (!text) throw new Error(provider.id + " returned an empty response.");
    return { text, usage: data?.usageMetadata || null };
  }
  const body: any = {
    model: provider.model, messages: [{ role: "system", content: systemInstruction }, { role: "user", content: prompt }],
    temperature: Number(generationConfig.temperature ?? 0.5), max_tokens: Number(generationConfig.maxOutputTokens || 3000)
  };
  if (generationConfig.responseMimeType === "application/json") body.response_format = { type: "json_object" };
  const response = await fetch((provider.baseUrl || "") + "/chat/completions", {
    method: "POST", headers: { "Authorization": "Bearer " + provider.key, "Content-Type": "application/json" },
    body: JSON.stringify(body), signal: AbortSignal.timeout(timeoutMs)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data?.error?.message || provider.id + " HTTP " + response.status);
  const text = String(data?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error(provider.id + " returned an empty response.");
  return { text, usage: data?.usage || null };
}

export async function generateWithProviderChain(request: VideoAIRequest): Promise<ProviderResult> {
  const excluded = new Set((request.excludeProviders || []).map(value => String(value).toLowerCase()));
  const vaultProviders = request.ownerId ? await loadVaultProviders(request.ownerId) : [];
  const providers = configuredProviders(vaultProviders).filter(provider => !excluded.has(provider.id));
  if (!providers.length) throw new Error("No free video AI provider is configured. Add a Gemini, Groq or OpenRouter API key.");
  const tried: string[] = [], failures: string[] = [];
  for (const provider of providers.slice(0, Math.max(1, request.maxProviders || providers.length))) {
    const label = provider.id + "/" + provider.model;
    tried.push(label);
    try {
      let result = await callProvider(provider, request.systemInstruction, request.prompt, request.generationConfig || {}, request.timeoutMs || 28000);
      let issue = request.validate?.(result.text) || null;
      if (issue) {
        const repairPrompt = "Your previous response failed this validation: " + issue +
          "\n\nRepair it. Return the complete corrected answer only. Do not invent facts, sources, rights or capabilities.\n\nORIGINAL TASK:\n" +
          request.prompt + "\n\nYOUR PREVIOUS RESPONSE:\n" + result.text;
        try {
          result = await callProvider(provider, request.systemInstruction, repairPrompt, request.generationConfig || {}, request.timeoutMs || 28000);
          issue = request.validate?.(result.text) || null;
        } catch (repairError) { issue = "Self-correction failed: " + String(repairError); }
      }
      if (!issue) return { text: result.text, provider: provider.id, model: provider.model, usage: result.usage, providersTried: tried };
      failures.push(label + ": " + issue);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(label + ": " + message);
      console.warn("Free AI model failed; trying the next configured model:", label, message);
    }
  }
  throw new Error("No configured free AI model returned a valid answer. Tried: " + tried.join(" → ") + ". " + failures.join(" | ").slice(0, 1400));
}
