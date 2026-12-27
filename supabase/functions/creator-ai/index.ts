import "jsr:@supabase/functions-js/edge-runtime.d.ts";

declare const EdgeRuntime: { waitUntil(promise: Promise<unknown>): void };

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });


async function runTrendResearchInBackground(args: {
  supabaseUrl: string; supabaseKey: string; authorization: string; jobId: string;
  ownerId: string; topic: string; language: string; niche: string; siteContext: string; platforms: string;
}) {
  const { supabaseUrl, supabaseKey, authorization, jobId, ownerId, topic, language, niche, siteContext, platforms } = args;
  const updateJob = async (patch: Record<string, unknown>) => {
    const response = await fetch(supabaseUrl + "/rest/v1/agent_runs?id=eq." + encodeURIComponent(jobId) + "&owner_id=eq." + encodeURIComponent(ownerId), {
      method: "PATCH",
      headers: { apikey: supabaseKey, Authorization: authorization, "Content-Type": "application/json", Prefer: "return=minimal" },
      body: JSON.stringify(patch),
    });
    if (!response.ok) throw new Error("Could not update research job (" + response.status + ").");
  };
  try {
    const decode = (value: string) => value.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
    const parseFeed = (xml: string) => [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 20).map((match) => {
      const item = match[1];
      const read = (tag: string) => decode(item.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i"))?.[1] || "");
      return { title: read("title"), url: read("link"), published: read("pubDate") };
    }).filter((item) => item.title && item.url);
    let sectionTitle = "creator video";
    try { sectionTitle = String(JSON.parse(siteContext)?.page_title || sectionTitle); } catch {}
    const query = [topic, niche, sectionTitle, "India"].filter(Boolean).join(" ").slice(0, 220);
    const feedUrl = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=en-IN&gl=IN&ceid=IN:en";
    let xml = "";
    try {
      const response = await fetch(feedUrl, { headers: { "User-Agent": "ContentManagerCreatorResearch/1.0" }, signal: AbortSignal.timeout(12000) });
      if (response.ok) xml = await response.text();
    } catch (error) { console.warn("Topic-specific news feed unavailable:", String(error)); }
    const topicTokens = topic.toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter((word) => word.length >= 3);
    const freshCutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const rssSources: Array<{title:string;url:string;published?:string;content?:string;score?:number;source_type:string}> = parseFeed(xml).filter((item) => {
      const title = item.title.toLowerCase();
      const relevant = !topicTokens.length || topicTokens.some((word) => title.includes(word));
      const publishedAt = Date.parse(item.published);
      return relevant && (!Number.isFinite(publishedAt) || publishedAt >= freshCutoff);
    }).slice(0, 8).map((item) => ({ title: item.title, url: item.url, published: item.published, content: "", score: 0, source_type: "news_rss" }));
    // Tavily general web search. Keyless mode is rate-limited; an owner can
    // later add TAVILY_API_KEY as a server-side Supabase Edge Function secret.
    let webSources: Array<{title:string;url:string;published?:string;content?:string;score?:number;source_type:string}> = [];
    try {
      const tavilyHeaders: Record<string,string> = { "Content-Type": "application/json" };
      const tavilyKey = Deno.env.get("TAVILY_API_KEY");
      if (tavilyKey) tavilyHeaders["Authorization"] = "Bearer " + tavilyKey;
      else tavilyHeaders["X-Tavily-Access-Mode"] = "keyless";
      const tavilyResponse = await fetch("https://api.tavily.com/search", {
        method: "POST",
        headers: tavilyHeaders,
        body: JSON.stringify({ query, search_depth: "basic", topic: "general", max_results: 8, include_answer: false, include_raw_content: false }),
        signal: AbortSignal.timeout(14000),
      });
      const tavilyData = await tavilyResponse.json().catch(() => ({}));
      if (tavilyResponse.ok && Array.isArray(tavilyData.results)) {
        webSources = tavilyData.results
          .filter((item:any) => item && typeof item.title === "string" && typeof item.url === "string")
          .map((item:any) => ({ title:item.title, url:item.url, content:String(item.content||"").slice(0,900), score:Number(item.score||0), published:item.published_date||"", source_type:"web_search" }))
          .slice(0,8);
      } else {
        console.warn("Tavily web search unavailable; retaining RSS fallback:", tavilyData?.detail || tavilyData?.message || tavilyResponse.status);
      }
    } catch (error) {
      console.warn("Tavily web search failed; retaining RSS fallback:", String(error));
    }
    const sources = [...webSources, ...rssSources].filter((item,index,all) => all.findIndex(other => other.url === item.url) === index).slice(0,14);
    const feedText = sources.length
      ? "CURRENT TOPIC-SPECIFIC WEB SEARCH AND NEWS RESULTS. Treat snippets as evidence to inspect, not unquestionable facts; cite URLs and dates. These results do not prove social-platform rankings:\\n" + sources.map((item) => "- [" + item.source_type + "] " + item.title + " | " + item.url + " | " + (item.published || "date not supplied") + (item.content ? " | " + item.content : "")).join("\\n")
      : "No sufficiently relevant web/news items were found for this exact topic. Say evidence is limited; do not replace it with unrelated trends or invented sources.";
    const apiKey = Deno.env.get("GEMINI_API_KEY");
    if (!apiKey) throw new Error("GEMINI_API_KEY is not configured in Supabase Edge Function Secrets.");
    const prompt = "You are the research agent inside Content Manager — Creator Command Center. This request originated from: " + siteContext + ". Follow that section's purpose first; do not answer as a generic chatbot. Creator profile/niche: " + (niche || "Indian home-video creator: relatable home, family, everyday-life and situational videos; do not drift into unrelated niches") + ". Platforms: " + (platforms || "YouTube, Instagram and Facebook") + ". Language: " + (language || "Hinglish") + ". Primary topic supplied by the user: " + JSON.stringify(topic) + ". Even one word is a valid topic: infer the narrowest sensible creator angle from it, but do not broaden it into unrelated topics. Use the supplied topic-specific general web search results and Google News RSS article results as limited live research evidence. They are not a complete web crawl or proof of social-platform trends. If no directly relevant recent items are supplied, say that current evidence is limited and do not invent sources. Search India/Indian audience context unless the topic clearly specifies another geography. Include only sources directly relevant to the topic and this site section; exclude unrelated national headlines, sports, weather, politics or celebrity news unless explicitly requested. Distinguish verified web facts from interpretation and original creative ideas. Do not claim social-platform virality, rankings, views or search volume unless a source explicitly verifies those metrics. Return: (1) concise current signals with dates and source-backed facts, (2) what those signals mean for this creator, (3) five original video ideas/hooks tightly matched to the topic and section, (4) suggested formats for selected platforms, (5) fact-check/copyright risks, (6) source links. If search returns no useful relevant evidence, state that instead of filling space with unrelated trends.\n\n" + feedText
    const configuredModel = Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash";
    const modelCandidates = [...new Set([
      configuredModel,
      "gemini-3.5-flash-lite",
      "gemini-3.5-flash",
    ])];
    let result: any = null;
    let model = configuredModel;
    let lastModelError = "AI model is temporarily unavailable.";
    for (let attempt = 0; attempt < modelCandidates.length; attempt++) {
      model = modelCandidates[attempt];
      try {
        const aiResponse = await fetch(
          "https://generativelanguage.googleapis.com/v1beta/models/" + model + ":generateContent?key=" + encodeURIComponent(apiKey),
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              system_instruction: {
                parts: [{ text: "You are the autonomous Hindi-language creator agent inside Content Manager. Write all user-facing output in clear natural Hindi (Devanagari); preserve URLs, proper nouns and necessary English platform terms. Follow the originating website section and selected category. Never fabricate sources, current dates, licenses, trend rankings or live metrics. Prefer clear headings and useful production-ready detail." }],
              },
              contents: [{ role: "user", parts: [{ text: prompt }] }],
              generationConfig: { temperature: 0.55, maxOutputTokens: 4200 },
            }),
            signal: AbortSignal.timeout(38000),
          },
        );
        result = await aiResponse.json().catch(() => ({}));
        if (aiResponse.ok) break;
        const apiMessage = result?.error?.message || ("Gemini request failed (" + aiResponse.status + ").");
        lastModelError = apiMessage;
        const retryable = [408, 429, 500, 502, 503, 504].includes(aiResponse.status);
        if (!retryable || attempt === modelCandidates.length - 1) {
          throw new Error(apiMessage);
        }
        console.warn("Trend research model unavailable; trying fallback:", model, aiResponse.status);
      } catch (error) {
        lastModelError = error instanceof Error ? error.message : String(error);
        const retryable = /temporar|high demand|overload|unavailable|503|429|timeout|timed out|fetch failed/i.test(lastModelError);
        if (!retryable || attempt === modelCandidates.length - 1) throw new Error(lastModelError);
        console.warn("Trend research model attempt failed; trying fallback:", model, lastModelError);
      }
      await new Promise((resolve) => setTimeout(resolve, 1200 * (attempt + 1)));
    }
    if (!result?.candidates?.[0]?.content?.parts) {
      throw new Error("All available AI models are currently busy. Last error: " + lastModelError);
    }
    const parts = result?.candidates?.[0]?.content?.parts || [];
    const output = parts.map((part: { text?: string }) => part.text || "").filter(Boolean).join("\n").trim();
    if (!output) throw new Error("AI returned an empty research report. Please retry.");
    await updateJob({
      status: "completed",
      output: { action: "trend_research", output, sources, research_query: query, model, usage: result?.usageMetadata || null },
      error_message: null,
      finished_at: new Date().toISOString(),
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Trend research could not be completed.";
    console.error("Trend research background job failed:", message);
    try { await updateJob({ status: "failed", error_message: message.slice(0, 2000), finished_at: new Date().toISOString() }); }
    catch (saveError) { console.error("Could not save trend research failure:", String(saveError)); }
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Method not allowed." }, 405);

  const authorization = req.headers.get("Authorization") || "";
  if (!authorization.startsWith("Bearer ")) return json({ error: "Sign in is required." }, 401);

  const supabaseUrl = Deno.env.get("SUPABASE_URL");
  const supabaseKey = req.headers.get("apikey") || Deno.env.get("SUPABASE_ANON_KEY") || Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
  if (!supabaseUrl || !supabaseKey) return json({ error: "Supabase function configuration is incomplete." }, 500);

  const authCheck = await fetch(`${supabaseUrl}/auth/v1/user`, {
    headers: { Authorization: authorization, apikey: supabaseKey },
  });
  if (!authCheck.ok) return json({ error: "Your session is invalid or expired. Please sign in again." }, 401);
  const authUser = await authCheck.json().catch(() => ({}));

  const apiKey = Deno.env.get("GEMINI_API_KEY");
  if (!apiKey) return json({
    error: "AI engine is deployed, but it is not activated yet. Add a free Google AI Studio Gemini API key in Supabase Edge Function Secrets as GEMINI_API_KEY. The key stays on the server and is never exposed in this website."
  }, 503);

  let body: Record<string, unknown>;
  try { body = await req.json(); } catch { return json({ error: "Invalid JSON request." }, 400); }

  const allowed = ["trend_research", "ideas", "script", "production_pack", "quality_check", "meme_audio_research", "series_plan", "copyright_review", "revise_content"];
  const action = String(body.action || "");
  if (!allowed.includes(action)) return json({ error: "Unsupported AI task." }, 400);

  const language = "Hindi";
  const niche = String(body.niche || "Hindi home-video creator: relatable home, family, comedy, original love stories, tech and general knowledge for Indian audience").slice(0, 240);
  const siteContext = String(body.site_context || "Content Manager / unspecified section").slice(0, 500);
  const platforms = Array.isArray(body.platforms)
    ? body.platforms.map(String).filter((p) => ["youtube", "facebook", "instagram"].includes(p)).join(", ")
    : "YouTube, Facebook, Instagram";
  const topic = String(body.topic || "").slice(0, 10000);
  const autoDiscover = /auto.?discover|ai\s*खुद\s*चुने|trend\s*discover/i.test(topic);
  if (["trend_research", "ideas", "script", "production_pack", "quality_check", "meme_audio_research", "copyright_review", "revise_content"].includes(action) && !topic.trim()) {
    return json({ error: "Tell the AI your niche, topic, or video idea first." }, 400);
  }

  if (action === "trend_research") {
    const ownerId = String(authUser?.id || "");
    if (!ownerId) return json({ error: "Could not identify the signed-in user." }, 401);
    const createJob = await fetch(supabaseUrl + "/rest/v1/agent_runs", {
      method: "POST",
      headers: { apikey: supabaseKey, Authorization: authorization, "Content-Type": "application/json", Prefer: "return=representation" },
      body: JSON.stringify({
        owner_id: ownerId, agent_key: "trend_research", task: topic, status: "running",
        input_summary: "Site-aware, web-grounded creator research: " + siteContext.slice(0, 160), output: {}, started_at: new Date().toISOString(),
      }),
    });
    const createdRows = await createJob.json().catch(() => []);
    if (!createJob.ok || !Array.isArray(createdRows) || !createdRows[0]?.id) {
      console.error("Could not create trend research job:", JSON.stringify(createdRows));
      return json({ error: "Could not start the research job. Please refresh and try again." }, 500);
    }
    const jobId = String(createdRows[0].id);
    EdgeRuntime.waitUntil(runTrendResearchInBackground({
      supabaseUrl, supabaseKey, authorization, jobId, ownerId, topic, language, niche, siteContext, platforms,
    }));
    return json({ action, job_id: jobId, status: "running" });
  }


  const instructions: Record<string, string> = {
    trend_research: `पहले Content Manager में चुनी गई category और Hindi home-video creator profile समझो। यदि topic केवल category है तो उसी category के भीतर एक concrete video subject खुद चुनो। Supplied current India news/search signals को केवल relevant evidence की तरह उपयोग करो; unrelated headlines को शामिल मत करो। ये signals social-platform view rankings का प्रमाण नहीं हैं। Supplied URLs cite करो, facts और creative suggestions अलग रखो। Return: relevant current signals with dates, audience interest, five original Hindi video angles, fact-check/copyright risks and exact source URLs. Topic/category: ${topic}`,
    ideas: `${autoDiscover ? "AI खुद चुने मोड: उपलब्ध सबसे ताज़ा India-facing trend signals से meme formats, short-video concepts, editing/presentation styles और audio/sound trends की inspiration लो। फिर पाँच नए original concepts बनाओ। किसी creator का video, meme artwork, script, catchphrase या audio recording copy/recreate मत करो। उपलब्ध स्रोत यदि social-platform trend charts/audio rankings नहीं दिखाते, तो किसी sound को अभी trending होने का दावा मत करो।" : ""} केवल हिन्दी में EXACTLY 5 अलग और original video ideas बनाओ। Indian home-video creator profile और selected category के भीतर रहो। चुने हुए विषय से बाहर मत जाओ। Topic/category: ${topic}. Return ONLY valid JSON, with no markdown fences and no extra text, in this exact shape: {"ideas":[{"title":"...","hook":"A 3-second opening line","concept":"What happens in the video, with a clear original angle","audience_value":"Why an Indian viewer would care","format":"Short Video or Long Video"}]}. Include exactly five objects. Make the ideas genuinely different, specific, easy to produce, and suitable for YouTube, Facebook and Instagram. Avoid copied formats and virality guarantees.`,
    script: `केवल हिन्दी में Indian home-video creator के लिए ready-to-record original video script लिखो। Topic/category से बाहर मत जाओ। Return these exact sections: VIDEO_TITLE: (one title); SCRIPT: (full spoken script with scene/voiceover beats, hook, payoff and natural CTA); CAPTION: (ready-to-post caption); HASHTAGS: (relevant hashtags). Match language: ${language}. Adapt for: ${platforms}. Topic: ${topic}`,
    production_pack: `केवल हिन्दी में expert video editor, meme researcher और copyright-safety producer की तरह काम करो। Original creator video के लिए full production and edit decision sheet बनाओ। अंत में VIDEO_GENERATION_PROMPT: के अंतर्गत एक standalone, detailed vertical 9:16 prompt भी दो जिसे text-to-video generator में सीधे इस्तेमाल किया जा सके। उस prompt में subject, action, setting, camera, lighting, shot continuity, visual style और Hindi text-rendering limitations स्पष्ट हों। Include scene-by-scene storyboard with exact timestamps and visual prompts; original meme moments at the exact time they improve the joke or emotion; use original AI-created recreations by default and never copy a viral meme image/video, creator clip, movie/TV scene, screenshot or character without permission. Autonomously select the single best option only when the supplied source and reuse rights are clear for the target platforms. If rights or relevance are unclear, do not ask the user to research or type anything: automatically fall back to original AI-generated visual recreations, original voice, original sound effects and platform-native music-library cues. Clearly label any external sound that is only a suggestion and is not inserted into the edit. Include a detailed AUDIO MIX TIMELINE table with time in/out, track type (voice/music/SFX/meme audio), cue, gain in dB relative to voice, duck-under-speech amount, fade-in/fade-out, exact stop/switch point and source/rights status. Lower music under speech, raise only in speech gaps, fade or stop at transitions, and switch tracks only when story beat warrants it. Include voiceover, on-screen text, subtitles, pacing and platform export notes. Never recommend reusing commercial songs or meme audio downloaded from another social platform. Do not assume a song licensed on one platform is licensed on another. Use each platform native music library separately, original audio, or assets with explicit compatible CC0/Public Domain/CC BY license and required attribution. If source/license cannot be verified, mark that external asset BLOCKED and automatically use the original fallback; do not pause the workflow or request a typed explanation. Avoid CC BY-SA/ND/NC assets unless exact use is confirmed compatible. No legal guarantees. Language: ${language}. Topic/script: ${topic}`,
    quality_check: `Review the complete creator brief and supplied draft/production outputs for originality, factual reliability, copyright/reused-content risks, misleading claims, platform suitability, audience value, hook strength, story progression, pacing, title/thumbnail promise and technical completeness. Do not give legal guarantees. Return ONLY valid JSON, no markdown fences, with exact shape: {"verdict":"PASS|REVISE|AVOID","score":0,"issues":[{"severity":"high|medium|low","issue":"specific defect","fix":"specific correction"}],"revision_brief":"precise instructions for one bounded revision, or empty string when PASS","evidence_gaps":["claims or rights that cannot be verified"],"summary":"short Hindi explanation"}. Use PASS only when no material issue remains; use AVOID for serious rights/safety/policy blockers that should not be automatically rewritten. Content and prior agent outputs: ${topic}`,
    revise_content: `You are the self-correction editor. The input contains the original creator brief, previous draft(s), and Guardian quality report. Preserve correct material and creator voice. Fix only the specific issues identified by Guardian; do not invent facts or sources, do not introduce copyright or safety risks, and do not remove the core idea. Return the complete revised deliverable in the same format as the draft, followed by a short CHANGELOG listing each fix. If a defect cannot be safely fixed from supplied evidence, mark it unresolved rather than guessing. Input: ${topic}`,
    copyright_review: `केवल हिन्दी में इस proposed video और listed assets का conservative preliminary copyright/licensing risk screen करो: ${topic}. Original AI visuals, original voice और platform-native licensed audio को प्राथमिकता दो; unclear rights को safe मत बताओ। Return ONLY valid JSON: {"overall_status":"PASS_WITH_DOCUMENTATION|NEEDS_USER_CHOICE|BLOCKED","summary":"...","assets":[{"asset":"...","risk":"low|medium|high|unknown","evidence_provided":"...","missing_proof":"...","decision":"allow_with_attribution|use_platform_library_only|replace_with_original|block_until_permission","reason":"..."}],"safe_replacements":["..."],"pre_publish_checklist":["..."]}. Do not pretend to verify rights from a name or URL alone. If ownership, license, permission, platform scope, commercial use or attribution is not evidenced in supplied information, mark unknown and BLOCK or request proof. Fair use/fair dealing is fact-specific and must never be promised. A trending meme is not automatically free to reuse. Music licensed inside one platform library is platform-specific unless its terms explicitly say otherwise. This is a risk screen, not legal advice or a guarantee.`,
    meme_audio_research: `यदि AI खुद चुने मोड है, तो current India-facing meme formats, reaction sounds, short-form audio, songs और video editing styles के trend signals से प्रेरणा लेकर original use सुझाओ; कोई existing video/meme/audio copy मत करो। केवल हिन्दी में current India-facing meme formats, reaction sounds, short-form audio और songs खोजो जो इसी selected video category और exact topic से directly relevant हों: ${topic}. Unrelated sounds या generic lists मत दो। Use only supplied current search/news signals and supplied Wikimedia Commons metadata. Do not claim an audio is trending on Instagram/YouTube unless the supplied source proves it. Return ONLY valid JSON: {"recommendations":[{"type":"meme|song|sound|image|video","name":"specific format or asset","trend_signal":"what the available source signal says and its date if known","suggested_use":"an original way this creator could use it","platforms":["youtube","instagram","facebook"],"rights_status":"CC0|Public Domain|CC BY|platform-library-only|unknown","license":"exact license from supplied metadata or unknown","attribution":"exact artist/attribution string if supplied","asset_url":"exact direct asset URL if supplied, else empty","source_url":"exact source page URL or empty","rights_note":"specific reuse conditions and restrictions"}],"notes":"limitations and verification steps"}. Give 4-6 options. Prefer original recreations, platform-cleared library audio, and CC0/Public Domain/CC BY assets. Never imply a popular commercial song is automatically licensed for reuse. Do not invent URLs, license names or trend rankings. If live sources are missing, say so and provide no fabricated trend claims.`,
    series_plan: `Create an original connected short-form story series for an Indian creator. User brief: ${topic}. Return ONLY valid JSON: {"series_title":"...","series_arc":"overall premise, characters, continuity and ending","episodes":[{"episode_number":1,"title":"...","hook":"first 3 seconds","script":"complete spoken and scene script designed for approximately 60 seconds","cliffhanger":"...","caption":"...","hashtags":["#..."],"visual_notes":"..."}]}. Return exactly the episode count requested in the brief. Every episode must be approximately one minute, feel like one chapter of the same story, preserve character and plot continuity, have a strong opening hook and a satisfying mini-payoff, and end with a compelling but honest next-episode reason to return. Episode 1 must establish the premise; the final episode must resolve the central story. Avoid copyrighted characters, copied plots, or imitating a living creator. Use language and style requested by the user.`,
  };


  let externalResearch = "";
  let researchSources: { title: string; url: string; published?: string }[] = [];
  if (["ideas", "script", "production_pack", "meme_audio_research", "series_plan"].includes(action)) {
    const decode = (value: string) => value.replace(/<!\[CDATA\[|\]\]>/g, "").replace(/<[^>]+>/g, "")
      .replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'")
      .replace(/&lt;/g, "<").replace(/&gt;/g, ">").trim();
    const parseFeed = (xml: string) => [...xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)].slice(0, 20).map((match) => {
      const item = match[1];
      const read = (tag: string) => decode(item.match(new RegExp("<" + tag + "(?:\\s[^>]*)?>([\\s\\S]*?)</" + tag + ">", "i"))?.[1] || "");
      return { title: read("title"), url: read("link"), published: read("pubDate") };
    }).filter((item) => item.title && item.url);
    let sectionTitle = "creator video";
    try { sectionTitle = String(JSON.parse(siteContext)?.page_title || sectionTitle); } catch {}
    const actionTerms: Record<string, string> = {
      ideas: "video ideas audience",
      script: "video storytelling script",
      production_pack: "home video production editing",
      meme_audio_research: "meme audio reels sounds",
      series_plan: "short video series storytelling",
    };
    const query = [topic, niche, sectionTitle, actionTerms[action] || "", "India"].filter(Boolean).join(" ").slice(0, 220);
    const feedUrl = "https://news.google.com/rss/search?q=" + encodeURIComponent(query) + "&hl=en-IN&gl=IN&ceid=IN:en";
    let xml = "";
    try {
      const response = await fetch(feedUrl, { headers: { "User-Agent": "ContentManagerCreatorResearch/1.0" }, signal: AbortSignal.timeout(10000) });
      if (response.ok) xml = await response.text();
    } catch (error) { console.warn("Topic-specific research feed unavailable:", String(error)); }
    const topicTokens = topic.toLowerCase().split(/[^a-z0-9\u0900-\u097f]+/).filter((word) => word.length >= 3);
    const freshCutoff = Date.now() - 90 * 24 * 60 * 60 * 1000;
    const relevantItems = parseFeed(xml).filter((item) => {
      const title = item.title.toLowerCase();
      const relevant = !topicTokens.length || topicTokens.some((word) => title.includes(word));
      const publishedAt = Date.parse(item.published);
      return relevant && (!Number.isFinite(publishedAt) || publishedAt >= freshCutoff);
    }).slice(0, 10);
    const rssResearchSources = relevantItems.map((item) => ({ title: item.title, url: item.url, published: item.published, content: "", source_type: "news_rss" }));
    let tavilyResearchSources: Array<{title:string;url:string;published?:string;content:string;source_type:string}> = [];
    let tavilyResearchText = "";
    // Reuse the earlier Scout research during a full workflow to avoid duplicate searches.
    if (!/trend_research:/i.test(topic)) {
      try {
        const tavilyHeaders: Record<string,string> = { "Content-Type": "application/json" };
        const tavilyKey = Deno.env.get("TAVILY_API_KEY");
        if (tavilyKey) tavilyHeaders["Authorization"] = "Bearer " + tavilyKey;
        else tavilyHeaders["X-Tavily-Access-Mode"] = "keyless";
        const tavilyResponse = await fetch("https://api.tavily.com/search", {
          method: "POST",
          headers: tavilyHeaders,
          body: JSON.stringify({ query, search_depth: "basic", topic: "general", max_results: 6, include_answer: false, include_raw_content: false }),
          signal: AbortSignal.timeout(12000),
        });
        const tavilyData = await tavilyResponse.json().catch(() => ({}));
        if (tavilyResponse.ok && Array.isArray(tavilyData.results)) {
          tavilyResearchSources = tavilyData.results
            .filter((item:any) => item && typeof item.title === "string" && typeof item.url === "string")
            .map((item:any) => ({ title:item.title, url:item.url, published:item.published_date||"", content:String(item.content||"").slice(0,700), source_type:"web_search" }))
            .slice(0,6);
          tavilyResearchText = tavilyResearchSources.length
            ? "GENERAL WEB SEARCH RESULTS (Tavily; use as source leads, verify claims and cite exact URLs):\\n" + tavilyResearchSources.map(item => "- " + item.title + " | " + item.url + " | " + (item.published||"date not supplied") + " | " + item.content).join("\\n")
            : "";
        } else {
          console.warn("Tavily research search unavailable; retaining RSS context:", tavilyData?.detail || tavilyData?.message || tavilyResponse.status);
        }
      } catch (error) { console.warn("Tavily research search failed; retaining RSS context:", String(error)); }
    }
    const allResearchSources = [...tavilyResearchSources, ...rssResearchSources].filter((item,index,all) => all.findIndex(other => other.url === item.url) === index);
    researchSources = allResearchSources.map((item) => ({ title: item.title, url: item.url, published: item.published }));
    const rssResearchText = rssResearchSources.length
      ? "TOPIC-SPECIFIC CURRENT NEWS RESULTS (Google News RSS; not proof of platform virality):\\n" + rssResearchSources.map((item) => "- " + item.title + " | " + item.url + " | " + (item.published || "date not supplied")).join("\\n")
      : "";
    externalResearch = [tavilyResearchText, rssResearchText].filter(Boolean).join("\\n\\n") ||
      "No sufficiently relevant web/news items were found for this exact topic and site section. Say so clearly; do not substitute unrelated trending headlines or invent sources.";
    if (action === "meme_audio_research" || action === "production_pack") {
      try {
        const commonsUrl = "https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=" + encodeURIComponent(topic || "home video") + "&gsrnamespace=6&gsrlimit=8&prop=imageinfo&iiprop=url%7Cextmetadata&iiurlwidth=640&format=json";
        const commonsResponse = await fetch(commonsUrl, { headers: { "User-Agent": "ContentManagerCreatorStudio/1.0 (copyright-aware media discovery)" }, signal: AbortSignal.timeout(9000) });
        if (commonsResponse.ok) {
          const commonsData = await commonsResponse.json();
          const pages = Object.values(commonsData?.query?.pages || {}) as Record<string, unknown>[];
          const cleanMeta = (value: unknown) => String((value as { value?: string } | undefined)?.value || "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ").trim().slice(0, 500);
          const candidates = pages.map((page) => {
            const info = (page as { imageinfo?: Record<string, unknown>[] }).imageinfo?.[0] || {};
            const meta = (info as { extmetadata?: Record<string, unknown> }).extmetadata || {};
            const license = cleanMeta(meta.LicenseShortName);
            return { title: String(page.title || ""), url: String((info as { thumburl?: string; url?: string }).thumburl || (info as { url?: string }).url || ""), page: String((info as { descriptionurl?: string }).descriptionurl || ""), license, licenseUrl: cleanMeta(meta.LicenseUrl), artist: cleanMeta(meta.Artist), attribution: cleanMeta(meta.Attribution), allowed: /^(CC0|Public domain|CC BY(\s|$))/i.test(license) };
          }).filter((asset) => asset.title && asset.page);
          const accepted = candidates.filter((asset) => asset.allowed).slice(0, 6);
          researchSources.push(...accepted.map((asset) => ({ title: asset.title + " (" + asset.license + ")", url: asset.page })));
          externalResearch += "\n\nWIKIMEDIA COMMONS MEDIA SEARCH (metadata supplied by Commons; only CC0/Public Domain/CC BY candidates shown; verify each item page before use):\n" + (accepted.length ? accepted.map((asset) => "- " + asset.title + " | direct_asset=" + asset.url + " | source_page=" + asset.page + " | license=" + asset.license + " | license_url=" + asset.licenseUrl + " | artist=" + asset.artist + " | attribution=" + asset.attribution).join("\n") : "No CC0/Public Domain/CC BY candidates found. Use original AI-generated media or a separately verified licensed source.");
        } else { externalResearch += "\nWikimedia Commons lookup unavailable. Do not invent asset links or licenses."; }
      } catch { externalResearch += "\nWikimedia Commons lookup failed. Do not invent asset links or licenses."; }
    }
  }

  const configuredModel = Deno.env.get("GEMINI_MODEL") || "gemini-3.8-flash";
  const modelCandidates = [...new Set([configuredModel, "gemini-3.5-flash-lite", "gemini-3.8-flash"])];
  const requestBody: Record<string, unknown> = {
    system_instruction: {
      parts: [{ text: "You are a careful, practical AI creator assistant for one Indian creator. Never claim to have published content, edited a video file, or verified a live metric unless you actually did. Prefer original, monetization-safe work. Be concise but useful. Do not invent facts or sources." }],
    },
    contents: [{ role: "user", parts: [{ text: "SITE CONTEXT: " + siteContext + ". You are an AI agent operating inside this exact Content Manager section, not a generic chatbot. Follow the section purpose. " + (autoDiscover ? "AUTO-DISCOVER MODE: The user wants current trend-inspired originality, not random topics and not copying. Prioritize freshest available India trend evidence for meme patterns, short-video ideas, editing styles and audio/sound cues. Treat RSS/news as limited leads only, never as proof of live platform rankings. State evidence gaps honestly. Create new original concepts inspired by broad patterns; never copy source videos, meme assets, scripts, catchphrases or audio recordings. Suggest commercial/trending music only via the relevant platform’s own licensed library; otherwise use original music/SFX. " : "") + "CREATOR PROFILE: " + (niche || "Indian home-video creator focused on relatable home, family and everyday-life videos; do not drift into unrelated niches") + ". LANGUAGE: " + language + ". PLATFORMS: " + platforms + ". USER TOPIC: " + topic + ". Treat even a one-word topic as valid, infer only a narrow relevant angle, and never pad the answer with unrelated trending subjects. When current facts, trends, examples, audio, platform rules or references matter, use Google Search grounding and prefer recent, directly relevant India sources. Never invent dates, rankings, metrics or source links. Clearly separate verified facts from creative suggestions. " + instructions[action] + (externalResearch ? "\n\nCURRENT RESEARCH LEADS (filter strictly for relevance; not proof of platform virality):\n" + externalResearch : "") }] }],
    generationConfig: { temperature: action === "quality_check" ? 0.2 : 0.75, maxOutputTokens: action === "trend_research" ? 2600 : action === "ideas" ? 3000 : action === "series_plan" ? 7500 : action === "production_pack" ? 6500 : 5000, ...(["ideas", "quality_check"].includes(action) ? { responseMimeType: "application/json" } : {}) },
  };


  let result: any = null;
  let model = configuredModel;
  let lastProviderError = "Gemini could not complete this task.";
  for (let attempt = 0; attempt < modelCandidates.length; attempt++) {
    model = modelCandidates[attempt];
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(apiKey)}`,
        { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(requestBody), signal: AbortSignal.timeout(24000) },
      );
      const data = await response.json().catch(() => ({}));
      if (response.ok) {
        result = data;
        break;
      }
      lastProviderError = data?.error?.message || "Gemini returned HTTP " + response.status;
      const retryable = [408, 429, 500, 502, 503, 504].includes(response.status);
      if (!retryable || attempt === modelCandidates.length - 1) {
        return json({ error: lastProviderError, provider_status: response.status }, response.status === 429 ? 429 : 502);
      }
      console.warn("Creator task model unavailable; trying fallback:", model, response.status);
    } catch (error) {
      lastProviderError = error instanceof Error ? error.message : String(error);
      if (attempt === modelCandidates.length - 1) break;
      console.warn("Creator task model attempt failed; trying fallback:", model, lastProviderError);
    }
    await new Promise((resolve) => setTimeout(resolve, 900 * (attempt + 1)));
  }
  if (!result) {
    return json({ error: "All configured Gemini models are temporarily unavailable. " + lastProviderError, provider_status: 503 }, 503);
  }

  const parts = result?.candidates?.[0]?.content?.parts || [];
  const output = parts.map((part: { text?: string }) => part.text || "").filter(Boolean).join("\n").trim();
  if (!output) return json({ error: "The AI returned an empty response. Please try again." }, 502);

  const grounding = result?.candidates?.[0]?.groundingMetadata;
  const sources = (grounding?.groundingChunks || [])
    .map((chunk: { web?: { uri?: string; title?: string } }) => chunk.web)
    .filter((web: { uri?: string } | undefined) => !!web?.uri)
    .map((web: { uri?: string; title?: string }) => ({ title: web.title || web.uri, url: web.uri }));

  return json({ action, output, sources: [...researchSources, ...sources], model, usage: result?.usageMetadata || null });
});