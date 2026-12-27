// Shared video-only AI provider manager.
// API keys are read from encrypted Supabase Vault at runtime, with Edge Function Secrets as a backwards-compatible fallback.
export type VideoAIRequest = {
  systemInstruction: string;
  prompt: string;
  generationConfig?: Record<string, unknown>;
  validate?: (text: string) => string | null;
  maxProviders?: number;
  excludeProviders?: string[];
  ownerId?: string;
};
type Provider = { id:string; kind:"gemini"|"openai"; key:string; baseUrl?:string; model:string };
type ProviderResult = { text:string; provider:string; model:string; usage:unknown; providersTried:string[] };
type VaultProvider = { provider_id:string; api_key:string; model:string|null; priority:number };

async function loadVaultProviders(ownerId:string):Promise<VaultProvider[]> {
  const url=Deno.env.get("SUPABASE_URL");
  const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!url||!key) return [];
  try {
    const response=await fetch(url.replace(/\\/$/,"")+"/rest/v1/rpc/get_video_ai_provider_runtime_secrets",{
      method:"POST",headers:{"apikey":key,"Authorization":"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({p_owner_id:ownerId}),signal:AbortSignal.timeout(8000)
    });
    if(!response.ok) { console.warn("Vault provider lookup unavailable:",response.status); return []; }
    const rows=await response.json();
    return Array.isArray(rows)?rows.filter(row=>row?.provider_id&&row?.api_key):[];
  } catch(error) { console.warn("Vault provider lookup failed:",String(error)); return []; }
}

function configuredProviders(vaultProviders:VaultProvider[]=[]): Provider[] {
  const providers = new Map<string,Provider>();
  const add = (id:string, kind:"gemini"|"openai", keyEnv:string, modelEnv:string, defaultModel:string, baseUrl?:string) => {
    const key = Deno.env.get(keyEnv);
    if (!key) return;
    const model = Deno.env.get(modelEnv) || defaultModel;
    if (!model) return;
    providers.set(id,{id,kind,key,model,baseUrl});
  };
  add("gemini","gemini","GEMINI_API_KEY","GEMINI_MODEL","gemini-3.8-flash");
  add("groq","openai","GROQ_API_KEY","GROQ_MODEL","openai/gpt-oss-120b","https://api.groq.com/openai/v1");
  add("openrouter","openai","OPENROUTER_API_KEY","OPENROUTER_MODEL","","https://openrouter.ai/api/v1");
  add("openai","openai","OPENAI_API_KEY","OPENAI_MODEL","gpt-4.1-mini","https://api.openai.com/v1");
  add("deepseek","openai","DEEPSEEK_API_KEY","DEEPSEEK_MODEL","deepseek-chat","https://api.deepseek.com/v1");
  add("mistral","openai","MISTRAL_API_KEY","MISTRAL_MODEL","mistral-small-latest","https://api.mistral.ai/v1");

  // Add any OpenAI-compatible provider without changing code.
  // Example CUSTOM_AI_PROVIDERS:
  // [{"id":"my-provider","api_key_env":"MY_PROVIDER_API_KEY","base_url":"https://example.com/v1","model":"model-name"}]
  try {
    const custom = JSON.parse(Deno.env.get("CUSTOM_AI_PROVIDERS") || "[]");
    if (Array.isArray(custom)) for (const item of custom.slice(0,12)) {
      const id = String(item?.id || "").trim().toLowerCase().replace(/[^a-z0-9_-]/g,"").slice(0,40);
      const keyEnv = String(item?.api_key_env || "").trim();
      const baseUrl = String(item?.base_url || "").trim().replace(/\/+$/,"");
      const model = String(item?.model || "").trim();
      const key = keyEnv ? Deno.env.get(keyEnv) : "";
      if (id && key && /^https:\/\//i.test(baseUrl) && model) providers.set(id,{id,kind:"openai",key,baseUrl,model});
    }
  } catch (error) { console.warn("CUSTOM_AI_PROVIDERS is not valid JSON:",String(error)); }

  const vaultOrder:Provider[]=[];
  const baseUrls:Record<string,string>={groq:"https://api.groq.com/openai/v1",openrouter:"https://openrouter.ai/api/v1",openai:"https://api.openai.com/v1",deepseek:"https://api.deepseek.com/v1",mistral:"https://api.mistral.ai/v1"};
  for(const row of vaultProviders) {
    const id=String(row.provider_id).toLowerCase();
    if(!["gemini","groq","openrouter","openai","deepseek","mistral"].includes(id)) continue;
    const model=String(row.model||({gemini:"gemini-3.8-flash",groq:"openai/gpt-oss-120b",openai:"gpt-4.1-mini",deepseek:"deepseek-chat",mistral:"mistral-small-latest"} as Record<string,string>)[id]||"");
    if(!model) continue;
    const provider:Provider={id,kind:id==="gemini"?"gemini":"openai",key:String(row.api_key),model,baseUrl:baseUrls[id]};
    providers.set(id,provider);
    vaultOrder.push(provider);
  }
  const requested = (Deno.env.get("AI_PROVIDER_ORDER") || "gemini,groq,openrouter,openai,deepseek,mistral")
    .split(",").map(x=>x.trim().toLowerCase()).filter(Boolean);
  const ordered:Provider[]=[...vaultOrder];
  for (const id of requested) { const provider=providers.get(id); if(provider&&!ordered.some(x=>x.id===id)) ordered.push(provider); }
  for (const [id,provider] of providers) if (!ordered.some(x=>x.id===id)) ordered.push(provider);
  return ordered;
}

async function callProvider(provider:Provider, systemInstruction:string, prompt:string, generationConfig:Record<string,unknown> = {}) {
  if (provider.kind === "gemini") {
    const response = await fetch("https://generativelanguage.googleapis.com/v1beta/models/"+encodeURIComponent(provider.model)+":generateContent?key="+encodeURIComponent(provider.key),{
      method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify({system_instruction:{parts:[{text:systemInstruction}]},contents:[{role:"user",parts:[{text:prompt}]}],generationConfig}),
      signal:AbortSignal.timeout(28000),
    });
    const data = await response.json().catch(()=>({}));
    if (!response.ok) throw new Error(data?.error?.message || provider.id+" HTTP "+response.status);
    const text = (data?.candidates?.[0]?.content?.parts || []).map((p:any)=>p.text||"").filter(Boolean).join("\n").trim();
    if (!text) throw new Error(provider.id+" returned an empty response.");
    return {text,usage:data?.usageMetadata||null};
  }
  const maxTokens = Number(generationConfig.maxOutputTokens || 3000);
  const body:any = {
    model:provider.model,
    messages:[{role:"system",content:systemInstruction},{role:"user",content:prompt}],
    temperature:Number(generationConfig.temperature ?? 0.5),
    max_tokens:maxTokens,
  };
  if (generationConfig.responseMimeType === "application/json") body.response_format={type:"json_object"};
  const response = await fetch((provider.baseUrl || "")+"/chat/completions",{
    method:"POST",
    headers:{"Authorization":"Bearer "+provider.key,"Content-Type":"application/json"},
    body:JSON.stringify(body),
    signal:AbortSignal.timeout(28000),
  });
  const data = await response.json().catch(()=>({}));
  if (!response.ok) throw new Error(data?.error?.message || provider.id+" HTTP "+response.status);
  const text = String(data?.choices?.[0]?.message?.content || "").trim();
  if (!text) throw new Error(provider.id+" returned an empty response.");
  return {text,usage:data?.usage||null};
}

export async function generateWithProviderChain(request:VideoAIRequest):Promise<ProviderResult> {
  const excluded = new Set((request.excludeProviders || []).map(x=>String(x).toLowerCase()));
  const vaultProviders = request.ownerId ? await loadVaultProviders(request.ownerId) : [];
  const providers = configuredProviders(vaultProviders).filter(provider=>!excluded.has(provider.id));
  if (!providers.length) throw new Error("No video AI provider is configured. Add provider API keys as Supabase Edge Function Secrets.");
  const tried:string[]=[];
  const failures:string[]=[];
  for (const provider of providers.slice(0,Math.max(1,request.maxProviders||providers.length))) {
    tried.push(provider.id);
    try {
      let result = await callProvider(provider,request.systemInstruction,request.prompt,request.generationConfig||{});
      let issue = request.validate?.(result.text) || null;
      if (issue) {
        // One bounded self-correction attempt with the same provider.
        const repairPrompt = "Your previous response failed this validation: "+issue+
          "\n\nRepair it. Return the complete corrected answer only. Do not invent facts, sources, rights or capabilities.\n\nORIGINAL TASK:\n"+
          request.prompt+"\n\nYOUR PREVIOUS RESPONSE:\n"+result.text;
        try {
          result = await callProvider(provider,request.systemInstruction,repairPrompt,request.generationConfig||{});
          issue = request.validate?.(result.text) || null;
        } catch (repairError) {
          issue = "Self-correction failed: "+String(repairError);
        }
      }
      if (!issue) return {text:result.text,provider:provider.id,model:provider.model,usage:result.usage,providersTried:tried};
      failures.push(provider.id+": "+issue);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      failures.push(provider.id+": "+message);
      console.warn("Video AI provider failed; manager will try the next configured provider:",provider.id,message);
    }
  }
  throw new Error("No configured video AI provider returned a valid answer. Tried: "+tried.join(", ")+". "+failures.join(" | ").slice(0,1400));
}
