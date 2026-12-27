#!/usr/bin/env python3
"""Private, free-only video worker for Content Manager.
Secrets come from a Supabase Vault bridge authenticated with GitHub Actions OIDC.
Provider keys are never passed as workflow inputs or printed in logs.
"""
from __future__ import annotations
import base64, json, os, re, shutil, subprocess, sys, textwrap, time, zipfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any
from urllib.parse import quote, urlparse
import requests

ROOT=Path(__file__).resolve().parent
OUTPUT=ROOT/"output"
BRIDGE_URL=os.environ.get("VIDEO_RUNNER_BRIDGE_URL","").rstrip("/")
OIDC_AUDIENCE=os.environ.get("VIDEO_RUNNER_OIDC_AUDIENCE","content-manager-video-runner")
HTTP=requests.Session()
HTTP.headers.update({"User-Agent":"ContentManagerVideoWorker/1.0"})
TIMEOUT=(10,45)
MAX_SCENES=12
FPS=30

class PipelineError(RuntimeError): pass

def log(message:str)->None:
    print("[video-pipeline] "+str(message)[:500],flush=True)

def run_cmd(args:list[str],timeout:int=300)->None:
    proc=subprocess.run(args,capture_output=True,text=True,timeout=timeout)
    if proc.returncode:
        raise PipelineError("Media command failed: "+(proc.stderr or proc.stdout or "failed")[-1200:])

def request_json(method:str,url:str,**kwargs:Any)->Any:
    response=HTTP.request(method,url,timeout=kwargs.pop("timeout",TIMEOUT),**kwargs)
    if response.status_code>=400:
        raise PipelineError(f"HTTP {response.status_code} from {urlparse(url).netloc}: {response.text[:700]}")
    if "application/json" in response.headers.get("content-type",""):
        return response.json()
    return response

def get_oidc_token()->str:
    endpoint=os.environ.get("ACTIONS_ID_TOKEN_REQUEST_URL","")
    request_token=os.environ.get("ACTIONS_ID_TOKEN_REQUEST_TOKEN","")
    if not endpoint or not request_token:
        raise PipelineError("GitHub Actions OIDC unavailable; use the protected workflow.")
    sep="&" if "?" in endpoint else "?"
    data=request_json("GET",endpoint+sep+"audience="+quote(OIDC_AUDIENCE,safe=""),
                      headers={"Authorization":"Bearer "+request_token})
    token=str(data.get("value",""))
    if not token: raise PipelineError("GitHub Actions did not issue an OIDC token.")
    return token

def bridge_call(token:str,body:dict[str,Any])->dict[str,Any]:
    if not BRIDGE_URL: raise PipelineError("VIDEO_RUNNER_BRIDGE_URL is missing.")
    data=request_json("POST",BRIDGE_URL,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},json=body)
    if not isinstance(data,dict) or not data.get("ok"):
        raise PipelineError(str(data.get("error","Runner bridge rejected request."))[:500])
    return data

def probe_duration(path:Path)->float:
    proc=subprocess.run(["ffprobe","-v","error","-show_entries","format=duration","-of","default=noprint_wrappers=1:nokey=1",str(path)],capture_output=True,text=True,timeout=30)
    if proc.returncode: raise PipelineError("ffprobe could not read media duration.")
    try: return max(.05,float(proc.stdout.strip()))
    except ValueError as exc: raise PipelineError("Media duration was not measurable.") from exc

def parse_model_list(value:Any)->list[str]:
    if not value:return []
    if isinstance(value,list):return [str(x).strip() for x in value if str(x).strip()][:12]
    raw=str(value).strip()
    try:
        parsed=json.loads(raw)
        if isinstance(parsed,list):return [str(x).strip() for x in parsed if str(x).strip()][:12]
    except Exception:pass
    return [x.strip() for x in raw.splitlines() if x.strip()][:12] or [raw]

def parse_json_payload(raw:str)->Any:
    value=raw.strip()
    value=re.sub(r"^\x60{3}(?:json)?\s*","",value,flags=re.I)
    value=re.sub(r"\s*\x60{3}$","",value)
    try:return json.loads(value)
    except json.JSONDecodeError:
        start=value.find("[");end=value.rfind("]")
        if start>=0 and end>start:return json.loads(value[start:end+1])
        start=value.find("{");end=value.rfind("}")
        if start>=0 and end>start:return json.loads(value[start:end+1])
        raise

def normalize_sources(items:list[dict[str,Any]])->list[dict[str,str]]:
    result=[];seen=set()
    for item in items:
        url=str(item.get("url") or item.get("link") or "").strip()
        title=str(item.get("title") or item.get("name") or "").strip()
        snippet=str(item.get("content") or item.get("snippet") or item.get("description") or "").strip()
        if not url.startswith(("https://","http://")) or url in seen:continue
        seen.add(url);result.append({"title":title[:220],"url":url[:1000],"snippet":snippet[:700]})
        if len(result)>=18:break
    return result

# STAGE 1: text/search only. No media model is used here.
def search_tavily(query:str,key:str)->list[dict[str,Any]]:
    data=request_json("POST","https://api.tavily.com/search",json={"api_key":key,"query":query,"topic":"news","search_depth":"basic","max_results":6,"include_answer":False,"include_raw_content":False})
    return normalize_sources(data.get("results",[]))

def search_duckduckgo(query:str)->list[dict[str,Any]]:
    try:
        from ddgs import DDGS
        return normalize_sources(list(DDGS().text(query,region="in-en",safesearch="moderate",timelimit="w",max_results=7)))
    except Exception as exc:
        log("DuckDuckGo search unavailable: "+str(exc)[:180]);return []

def search_serper(query:str,key:str)->list[dict[str,Any]]:
    data=request_json("POST","https://google.serper.dev/search",headers={"X-API-KEY":key,"Content-Type":"application/json"},json={"q":query,"gl":"in","hl":"en","num":7})
    return normalize_sources(data.get("organic",[]))

def research_topic(brief:dict[str,Any],secrets:dict[str,str])->dict[str,Any]:
    topic=str(brief.get("topic") or brief.get("niche") or "India creator trends").strip()
    queries=[f"{topic} trending topics India this week",f"{topic} viral short video ideas India recent",f"India current memes public reactions trends this week {topic}"]
    all_sources=[];methods=[]
    for query in queries:
        found=[]
        if secrets.get("tavily_api_key"):
            try:
                found=search_tavily(query,secrets["tavily_api_key"])
                if found:methods.append("Tavily")
            except Exception as exc:log("Tavily fallback: "+str(exc)[:160])
        if not found:
            found=search_duckduckgo(query)
            if found:methods.append("DuckDuckGo")
        if not found and secrets.get("serper_api_key"):
            try:
                found=search_serper(query,secrets["serper_api_key"])
                if found:methods.append("Serper")
            except Exception as exc:log("Serper fallback: "+str(exc)[:160])
        all_sources.extend(found)
    sources=normalize_sources(all_sources)
    if not sources:log("No live research sources found; ideas will be marked unverified.")
    return {"topic":topic,"language":str(brief.get("language") or "Hindi/Hinglish"),"queries":queries,"sources":sources,"search_methods":list(dict.fromkeys(methods)),"researched_at":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime()),"verification":"source-backed" if sources else "unverified-no-live-sources"}

# STAGE 2: Groq -> OpenRouter Free -> Gemini. Text reasoning only.
def provider_models(provider:dict[str,Any])->list[str]:
    models=parse_model_list(provider.get("model"));pid=str(provider.get("provider_id","")).lower()
    if pid=="openrouter":
        free=[m for m in models if m=="openrouter/free" or m.endswith(":free")]
        return free or ["openrouter/free"]
    if models:return models
    return {"groq":["openai/gpt-oss-120b","openai/gpt-oss-20b"],"gemini":["gemini-3.8-flash"]}.get(pid,[])

def call_openai_compatible(pid:str,key:str,model:str,system:str,prompt:str)->str:
    base="https://api.groq.com/openai/v1" if pid=="groq" else "https://openrouter.ai/api/v1"
    data=request_json("POST",base+"/chat/completions",headers={"Authorization":"Bearer "+key,"Content-Type":"application/json","HTTP-Referer":"https://mrathoregm.github.io/Content-Manager/","X-Title":"Content Manager"},json={"model":model,"messages":[{"role":"system","content":system},{"role":"user","content":prompt}],"temperature":.55,"max_tokens":5000,"response_format":{"type":"json_object"}},timeout=(15,75))
    return str(data["choices"][0]["message"]["content"]).strip()

def call_gemini(key:str,model:str,system:str,prompt:str)->str:
    url="https://generativelanguage.googleapis.com/v1beta/models/"+quote(model,safe="")+":generateContent"
    data=request_json("POST",url,headers={"x-goog-api-key":key,"Content-Type":"application/json"},json={"system_instruction":{"parts":[{"text":system}]},"contents":[{"role":"user","parts":[{"text":prompt}]}],"generationConfig":{"temperature":.55,"maxOutputTokens":5000}},timeout=(15,75))
    parts=data.get("candidates",[{}])[0].get("content",{}).get("parts",[])
    return "\n".join(str(p.get("text","")) for p in parts if p.get("text")).strip()

def call_text_provider(provider:dict[str,Any],system:str,prompt:str)->tuple[str,str]:
    pid=str(provider.get("provider_id","")).lower();key=str(provider.get("api_key",""))
    if not key:raise PipelineError("Provider key is missing.")
    last_error="No model configured."
    for model in provider_models(provider):
        try:
            if pid in ("groq","openrouter"):return call_openai_compatible(pid,key,model,system,prompt),model
            if pid=="gemini":return call_gemini(key,model,system,prompt),model
        except Exception as exc:
            last_error=str(exc);log(f"{pid}/{model} failed; trying next model: {last_error[:150]}")
    raise PipelineError(last_error)

def validate_scenes(value:Any)->list[dict[str,str]]:
    if isinstance(value,dict):value=value.get("scenes")
    if not isinstance(value,list) or not value:raise PipelineError("AI response must contain a non-empty scenes array.")
    required=("scene_id","voiceover_text","visual_type","visual_prompt","meme_overlay_keyword","bgm_mood")
    scenes=[]
    for index,raw in enumerate(value[:MAX_SCENES],1):
        if not isinstance(raw,dict):raise PipelineError(f"Scene {index} is not an object.")
        scene={key:str(raw.get(key,"")).strip() for key in required}
        if any(not scene[k] for k in required):raise PipelineError(f"Scene {index} is missing a required field.")
        scene["scene_id"]=f"scene_{index:02d}"
        scene["visual_type"]=scene["visual_type"].lower()
        if scene["visual_type"] not in ("image","video"):raise PipelineError(f"Scene {index} visual_type must be image or video.")
        if len(scene["voiceover_text"])>1400:raise PipelineError(f"Scene {index} voiceover is too long.")
        scenes.append(scene)
    return scenes

def custom_narration_matches(scenes:list[dict[str,str]],brief:dict[str,Any])->bool:
    expected=str(brief.get("custom_voiceover_text") or "")
    if not expected:return True
    normalize=lambda value:re.sub(r"\s+","",str(value))
    return normalize("".join(scene.get("voiceover_text","") for scene in scenes))==normalize(expected)

def create_script(brief:dict[str,Any],research:dict[str,Any],providers:list[dict[str,Any]])->tuple[list[dict[str,str]],dict[str,str]]:
    system=("You are a copyright-conscious short-video scriptwriter and scene director. Create original work only. "
            "Never reproduce movie/TV dialogue, lyrics, creator scripts, famous meme catchphrases, copyrighted characters, "
            "or imitate a living creator. Use research as factual context, never copy its wording. Avoid unsupported claims. " "If brief.custom_voiceover_text is supplied, preserve the exact narration wording and punctuation; divide it into scene voiceover_text segments in order without adding, deleting or rewriting spoken words. "
            "Return valid JSON only with a top-level scenes array. Each scene must contain scene_id, voiceover_text, "
            "visual_type (image or video), visual_prompt, meme_overlay_keyword, bgm_mood. Do not request copyrighted music.")
    prompt=json.dumps({"brief":brief,"research":research,"voiceover_text":brief.get("custom_voiceover_text") or None,"instructions":{"scene_count":"Usually 4-8 scenes appropriate to duration.","hook":"Hook in first 2 seconds, clear payoff, natural CTA.","visuals":"Original generic visual prompts; no brand logos or celebrity likenesses.","meme":"Short original reaction label, not a famous meme image or dialogue.","music":"Mood only; no copyrighted song or artist names."}},ensure_ascii=False)
    failures=[]
    order={"groq":1,"openrouter":2,"gemini":3}
    for provider in sorted(providers,key=lambda p:(order.get(str(p.get("provider_id","")).lower(),9),int(p.get("priority",99)))):
        pid=str(provider.get("provider_id","")).lower()
        if pid not in order:continue
        if pid=="gemini" and not brief.get("gemini_free_tier_confirmed",False):
            log("Gemini skipped: owner has not confirmed the API project is on its no-billing free tier.")
            continue
        try:
            raw,model=call_text_provider(provider,system,prompt)
            try:
                scenes=validate_scenes(parse_json_payload(raw))
                if not custom_narration_matches(scenes,brief) and brief.get("custom_voiceover_text"):
                    raise PipelineError("Generated scene narration did not preserve the supplied voiceover script exactly.")
            except Exception as issue:
                repair=prompt+"\n\nYour previous response failed validation: "+str(issue)+"\nReturn corrected complete JSON only.\nPrevious response:\n"+raw[:8000]
                raw,model=call_text_provider(provider,system,repair);scenes=validate_scenes(parse_json_payload(raw))
                if brief.get("custom_voiceover_text") and re.sub(r"\s+","", "".join(s["voiceover_text"] for s in scenes))!=re.sub(r"\s+","",str(brief["custom_voiceover_text"])):
                    raise PipelineError("Repaired scene narration did not preserve the supplied voiceover script exactly.")
            return scenes,{"provider":pid,"model":model,"fallback_order":"Groq -> OpenRouter Free -> Gemini"}
        except Exception as exc:
            failures.append(pid+": "+str(exc)[:200]);log("Text provider fallback: "+pid+" failed.")
    raise PipelineError("All configured text providers failed: "+" | ".join(failures))


# GUARDIAN GATE: review before media work so weak/risky scripts do not consume media quota.
def validate_guardian_report(value:Any)->dict[str,Any]:
    if not isinstance(value,dict):raise PipelineError("Guardian response must be a JSON object.")
    verdict=str(value.get("verdict","")).strip().upper()
    if verdict not in ("PASS","REVISE","AVOID"):raise PipelineError("Guardian verdict must be PASS, REVISE, or AVOID.")
    issues=value.get("issues",[])
    if not isinstance(issues,list):raise PipelineError("Guardian issues must be an array.")
    return {"verdict":verdict,"summary":str(value.get("summary","")).strip()[:1600],
            "issues":[str(x).strip()[:500] for x in issues[:12] if str(x).strip()],
            "revised_scenes":value.get("revised_scenes")}

def guardian_review_once(scenes:list[dict[str,str]],research:dict[str,Any],brief:dict[str,Any],
                         providers:list[dict[str,Any]],revision_notes:list[str]|None=None)->tuple[dict[str,Any],dict[str,str]]:
    system=("You are Guardian, a strict independent reviewer for short-form video drafts. "
            "Check factual support against supplied research, originality, copyright/reused-content risk, "
            "privacy, safety, advertiser suitability, platform policy risk, language, hook, story coherence, "
            "pacing, captionability and whether visuals can be legally sourced. Never claim legal certainty. "
            "Return JSON only: verdict PASS, REVISE, or AVOID; summary; issues array; revised_scenes array or null. " "If the brief contains custom_voiceover_text, never alter, reorder, add or remove any spoken words in revised_scenes; only adjust visual direction and non-spoken metadata. "
            "Use AVOID for clearly unsafe, copied, deceptive, or unfixable rights problems. Use REVISE for fixable "
            "problems and provide a complete corrected revised_scenes array with all required scene fields. "
            "Use PASS only when no blocking issue remains. Never invent evidence or claim monetization is guaranteed.")
    prompt=json.dumps({"brief":brief,"research":research,"scenes":scenes,
        "revision_notes":revision_notes or [],
        "required_scene_fields":["scene_id","voiceover_text","visual_type","visual_prompt","meme_overlay_keyword","bgm_mood"],
        "rules":["Treat missing/weak sources as uncertainty, not proof.","Do not approve copyrighted lyrics, dialogue, famous meme assets, or unlicensed music.",
                 "Do not approve unsupported factual claims.","Do not guarantee reach or monetization.","Keep language natural for the requested audience."]},
        ensure_ascii=False)
    order={"groq":1,"openrouter":2,"gemini":3}
    failures=[]
    for provider in sorted(providers,key=lambda p:(order.get(str(p.get("provider_id","")).lower(),9),int(p.get("priority",99)))):
        pid=str(provider.get("provider_id","")).lower()
        if pid not in order:continue
        if pid=="gemini" and not brief.get("gemini_free_tier_confirmed",False):continue
        try:
            raw,model=call_text_provider(provider,system,prompt)
            report=validate_guardian_report(parse_json_payload(raw))
            return report,{"provider":pid,"model":model}
        except Exception as exc:
            failures.append(pid+": "+str(exc)[:180])
            log("Guardian provider fallback: "+pid+" failed.")
    raise PipelineError("Guardian could not complete a valid review: "+" | ".join(failures))

def guardian_gate(scenes:list[dict[str,str]],research:dict[str,Any],brief:dict[str,Any],
                  providers:list[dict[str,Any]])->tuple[list[dict[str,str]],dict[str,Any]]:
    try:
        report,meta=guardian_review_once(scenes,research,brief,providers)
    except Exception as exc:
        return scenes,{"verdict":"REVIEW_REQUIRED","summary":"Automated Guardian review could not be completed.",
                       "issues":[str(exc)[:700]],"revisions":0,"provider":None}
    audit={"verdict":report["verdict"],"summary":report["summary"],"issues":report["issues"],
           "provider":meta,"revisions":0}
    if report["verdict"]=="PASS":return scenes,audit
    if report["verdict"]=="AVOID":
        audit["production_blocked"]=True
        return scenes,audit
    try:
        revised=validate_scenes(report.get("revised_scenes"))
        if not custom_narration_matches(revised,brief):
            audit["verdict"]="REVIEW_REQUIRED"
            audit["issues"]=(audit["issues"]+["Guardian revision changed the locked custom voiceover script; production is held to prevent audio/caption mismatch."])[:12]
            audit["production_blocked"]=True
            return scenes,audit
        audit["revisions"]=1
        second,second_meta=guardian_review_once(revised,research,brief,providers,report["issues"])
        audit["second_review"]={"verdict":second["verdict"],"summary":second["summary"],
                                "issues":second["issues"],"provider":second_meta}
        audit["verdict"]=second["verdict"]
        audit["summary"]=second["summary"]
        audit["issues"]=second["issues"]
        if second["verdict"]=="PASS":return revised,audit
        audit["production_blocked"]=True
        return revised,audit
    except Exception as exc:
        audit["verdict"]="REVIEW_REQUIRED"
        audit["issues"]=(audit["issues"]+[str(exc)[:500]])[:12]
        audit["production_blocked"]=True
        return scenes,audit

# STAGE 3: images only for image scenes. Commons is the no-key, rights-aware fallback.
def commons_image(query:str,destination:Path)->dict[str,str]|None:
    params={"action":"query","format":"json","generator":"search","gsrsearch":"filetype:bitmap "+query,"gsrnamespace":6,"gsrlimit":8,"prop":"imageinfo","iiprop":"url|extmetadata","iiurlwidth":1200}
    try:
        data=request_json("GET","https://commons.wikimedia.org/w/api.php",params=params,headers={"User-Agent":"ContentManager/1.0 (personal creator app)"})
        for page in data.get("query",{}).get("pages",{}).values():
            info=(page.get("imageinfo") or [{}])[0];meta=info.get("extmetadata",{})
            license_name=str(meta.get("LicenseShortName",{}).get("value","")).lower()
            if not any(x in license_name for x in ("public domain","cc0","cc by 4")):continue
            image_url=info.get("thumburl") or info.get("url")
            if not image_url:continue
            response=HTTP.get(image_url,timeout=(10,45));response.raise_for_status()
            if len(response.content)>15_000_000:continue
            destination.write_bytes(response.content)
            clean=lambda x:re.sub("<[^>]+>","",str(x))[:350]
            return {"source":"Wikimedia Commons","source_url":str(info.get("descriptionurl","")),"license":clean(meta.get("LicenseShortName",{}).get("value","Unknown")),"artist":clean(meta.get("Artist",{}).get("value","")),"attribution":clean(meta.get("Attribution",{}).get("value",""))}
    except Exception as exc:log("Commons image fallback unavailable: "+str(exc)[:160])
    return None

def make_placeholder_image(prompt:str,destination:Path)->None:
    from PIL import Image,ImageDraw,ImageFont
    w,h=1080,1920;img=Image.new("RGB",(w,h));pixels=img.load()
    for y in range(h):
        r=y/max(1,h-1);base=(int(18+18*r),int(27+18*r),int(50+30*r))
        for x in range(w):pixels[x,y]=(min(255,base[0]+int(x/w*10)),min(255,base[1]+int(x/w*8)),min(255,base[2]+int(x/w*14)))
    draw=ImageDraw.Draw(img)
    try:font=ImageFont.truetype("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",52)
    except Exception:font=ImageFont.load_default()
    lines=textwrap.wrap(prompt[:160],width=26);y=h//2-len(lines)*36
    for line in lines[:5]:
        box=draw.textbbox((0,0),line,font=font);draw.text(((w-(box[2]-box[0]))//2,y),line,font=font,fill=(238,242,255));y+=76
    img.save(destination,quality=92)

def cloudflare_image(prompt:str,secrets:dict[str,str],destination:Path)->dict[str,str]|None:
    account=secrets.get("cloudflare_account_id","")
    token=secrets.get("cloudflare_api_token","")
    if not (account and token):return None
    endpoint="https://api.cloudflare.com/client/v4/accounts/"+quote(account,safe="")+"/ai/run/@cf/black-forest-labs/flux-1-schnell"
    data=request_json("POST",endpoint,headers={"Authorization":"Bearer "+token,"Content-Type":"application/json"},
                      json={"prompt":prompt[:1800],"width":1024,"height":1536,"num_steps":4},timeout=(20,180))
    encoded=(data.get("result") or {}).get("image")
    if not encoded:raise PipelineError("Cloudflare image model returned no image data.")
    destination.write_bytes(base64.b64decode(encoded))
    return {"source":"Cloudflare Workers AI FLUX.1-schnell","source_url":"","license":"Review model and output terms before commercial use"}

def generate_scene_images(scenes:list[dict[str,str]],workdir:Path,secrets:dict[str,str],brief:dict[str,Any])->dict[str,dict[str,str]]:
    records={}
    for scene in scenes:
        if scene["visual_type"]!="image":continue
        sid=scene["scene_id"];path=workdir/f"{sid}.jpg";record=None
        # Cloudflare is opt-in because accounts on paid plans can incur charges beyond the daily free allocation.
        if brief.get("cloudflare_free_allocation_confirmed") and secrets.get("cloudflare_account_id") and secrets.get("cloudflare_api_token"):
            try:record=cloudflare_image(scene["visual_prompt"],secrets,path)
            except Exception as exc:log("Cloudflare image fallback unavailable: "+str(exc)[:150])
        if not record:record=commons_image(scene["visual_prompt"],path)
        if not record:
            make_placeholder_image(scene["visual_prompt"],path)
            record={"source":"Original app-generated title card","source_url":"","license":"Original graphic"}
        records[sid]={**record,"local_path":str(path)}
    return records

# STAGE 4: voiceover is generated and measured BEFORE any video clip is created.
# TTS service commercial rights are not presumed; human review is mandatory.
def is_hindi_language(language:str,text:str)->bool:
    return ("hi" in language.lower() or "hing" in language.lower()
            or any("\u0900"<=ch<="\u097f" for ch in text))

def tts_edge(text:str,destination:Path,language:str)->None:
    hindi=is_hindi_language(language,text)
    voices=["hi-IN-MadhurNeural","hi-IN-SwaraNeural"] if hindi else ["en-IN-PrabhatNeural","en-IN-NeerjaNeural"]
    errors=[]
    for voice in voices:
        try:
            destination.unlink(missing_ok=True)
            run_cmd(["edge-tts","--voice",voice,"--text",text,"--write-media",str(destination)],timeout=120)
            if destination.exists() and destination.stat().st_size>1000:return
            raise PipelineError("Edge TTS returned an empty audio file.")
        except Exception as exc:
            errors.append(voice+": "+str(exc)[:120])
    raise PipelineError("Microsoft Edge TTS voices failed: "+"; ".join(errors))

def build_azure_ssml(text:str,language:str)->str:
    import html
    hindi=is_hindi_language(language,text)
    voice="hi-IN-MadhurNeural" if hindi else "en-IN-PrabhatNeural"
    locale="hi-IN" if hindi else "en-IN"
    safe=html.escape(text,quote=False)
    return ('<speak version="1.0" xmlns="http://www.w3.org/2001/10/synthesis" '
            'xml:lang="'+locale+'"><voice name="'+voice+'">'+safe+'</voice></speak>')

def tts_azure(text:str,destination:Path,language:str,secrets:dict[str,str])->None:
    key=secrets.get("azure_speech_key","").strip()
    region=secrets.get("azure_speech_region","").strip().lower()
    if not key or not re.fullmatch(r"[a-z0-9-]{2,40}",region):
        raise PipelineError("Azure Speech F0 key/region is not configured.")
    endpoint=f"https://{region}.tts.speech.microsoft.com/cognitiveservices/v1"
    response=HTTP.post(endpoint,data=build_azure_ssml(text,language).encode("utf-8"),
        headers={"Ocp-Apim-Subscription-Key":key,"Content-Type":"application/ssml+xml",
                 "X-Microsoft-OutputFormat":"audio-24khz-48kbitrate-mono-mp3",
                 "User-Agent":"ContentManagerVideoWorker/1.0"},timeout=(10,90))
    if response.status_code>=400:
        raise PipelineError(f"Azure Speech returned HTTP {response.status_code}: {response.text[:350]}")
    if len(response.content)<1000 or not response.headers.get("content-type","").lower().startswith("audio/"):
        raise PipelineError("Azure Speech did not return a valid audio stream.")
    destination.write_bytes(response.content)

def tts_gtts(text:str,destination:Path)->None:
    from gtts import gTTS
    lang="hi" if any("\u0900"<=c<="\u097f" for c in text) else "en"
    gTTS(text=text,lang=lang,slow=False).save(str(destination))

def generate_voiceovers(scenes:list[dict[str,str]],workdir:Path,language:str,secrets:dict[str,str]|None=None)->dict[str,dict[str,Any]]:
    secrets=secrets or {}
    audio={}
    for scene in scenes:
        sid=scene["scene_id"];destination=workdir/f"{sid}.mp3";method=""
        errors=[]
        try:
            tts_edge(scene["voiceover_text"],destination,language);method="Microsoft Edge TTS (edge-tts)"
        except Exception as exc:
            errors.append("Edge TTS: "+str(exc)[:140])
            log("Microsoft Edge TTS unavailable; checking Azure Speech F0.")
            try:
                destination.unlink(missing_ok=True)
                tts_azure(scene["voiceover_text"],destination,language,secrets)
                method="Microsoft Azure Speech F0"
            except Exception as azure_exc:
                errors.append("Azure Speech: "+str(azure_exc)[:140])
                log("Azure Speech unavailable; trying gTTS fallback.")
                try:
                    destination.unlink(missing_ok=True)
                    tts_gtts(scene["voiceover_text"],destination);method="gTTS"
                except Exception as fallback:
                    errors.append("gTTS: "+str(fallback)[:140])
                    raise PipelineError("All TTS providers failed for "+sid+": "+" | ".join(errors))
        duration=round(probe_duration(destination),3)
        if duration<=0:raise PipelineError("TTS duration is invalid for "+sid)
        audio[sid]={"path":str(destination),"duration_seconds":duration,"provider":method,
                    "characters":len(scene["voiceover_text"]),"rights_review_required":True}
    return audio

def generate_media_parallel(scenes:list[dict[str,str]],workdir:Path,secrets:dict[str,str],brief:dict[str,Any])->tuple[dict[str,dict[str,str]],dict[str,dict[str,Any]]]:
    """Generate image assets and voice tracks concurrently after the Guardian gate."""
    generate_voice=not bool(brief.get("voiceover_asset_path"))
    with ThreadPoolExecutor(max_workers=2 if generate_voice else 1) as pool:
        image_future=pool.submit(generate_scene_images,scenes,workdir,secrets,brief)
        voice_future=pool.submit(generate_voiceovers,scenes,workdir,str(brief.get("language") or "Hindi/Hinglish"),secrets) if generate_voice else None
        images=image_future.result()
        audio=voice_future.result() if voice_future else {}
    return images,audio

# STAGE 5: stock video is optional; no paid HF inference is called in free-only mode.
def download_file(url:str,destination:Path,max_bytes:int=80_000_000)->bool:
    try:
        with HTTP.get(url,stream=True,timeout=(15,90)) as response:
            response.raise_for_status();size=0
            with destination.open("wb") as output:
                for chunk in response.iter_content(262144):
                    if not chunk:continue
                    size+=len(chunk)
                    if size>max_bytes:raise PipelineError("Media download exceeded size limit.")
                    output.write(chunk)
        return destination.exists() and destination.stat().st_size>10000
    except Exception as exc:
        log("Media download skipped: "+str(exc)[:150]);destination.unlink(missing_ok=True);return False

def search_pexels_video(query:str,key:str,destination:Path)->dict[str,str]|None:
    data=request_json("GET","https://api.pexels.com/v1/videos/search",headers={"Authorization":key},params={"query":query[:120],"per_page":8,"orientation":"portrait"})
    for video in data.get("videos",[]):
        files=sorted(video.get("video_files",[]),key=lambda f:(f.get("height",0),f.get("width",0)),reverse=True)
        for item in files:
            if item.get("link") and download_file(item["link"],destination):
                return {"source":"Pexels","source_url":str(video.get("url","")),"creator":str(video.get("user",{}).get("name","")),"license":"Pexels License; retain source attribution"}
    return None

def search_pixabay_video(query:str,key:str,destination:Path)->dict[str,str]|None:
    data=request_json("GET","https://pixabay.com/api/videos/",params={"key":key,"q":query[:100],"safesearch":"true","per_page":8})
    for hit in data.get("hits",[]):
        variants=hit.get("videos",{})
        for name in ("medium","small","large","tiny"):
            link=(variants.get(name) or {}).get("url")
            if link and download_file(link,destination):
                return {"source":"Pixabay","source_url":str(hit.get("pageURL","")),"creator":str(hit.get("user","")),"license":"Pixabay Content License; verify source page"}
    return None

def prepare_video_assets(scenes:list[dict[str,str]],images:dict[str,dict[str,str]],secrets:dict[str,str],workdir:Path)->dict[str,dict[str,str]]:
    records={}
    for scene in scenes:
        sid=scene["scene_id"]
        if scene["visual_type"]=="image":records[sid]=images.get(sid,{});continue
        path=workdir/f"{sid}.mp4";record=None;query=scene["visual_prompt"]
        if secrets.get("pexels_api_key"):
            try:record=search_pexels_video(query,secrets["pexels_api_key"],path)
            except Exception as exc:log("Pexels unavailable; trying Pixabay: "+str(exc)[:150])
        if not record and secrets.get("pixabay_api_key"):
            try:record=search_pixabay_video(query,secrets["pixabay_api_key"],path)
            except Exception as exc:log("Pixabay unavailable: "+str(exc)[:150])
        if record:records[sid]={**record,"local_path":str(path)}
        else:
            image=workdir/f"{sid}_fallback.jpg";record=commons_image(query,image)
            if not record:
                make_placeholder_image(query,image);record={"source":"Original app-generated title card","source_url":"","license":"Original graphic"}
            records[sid]={**record,"local_path":str(image),"fallback":"Ken Burns still"}
    return records

# STAGE 6: FFmpeg render and optional Cloudinary preview. Keep preview until owner review.
def srt_time(seconds:float)->str:
    ms=max(0,int(round(seconds*1000)));hours,ms=divmod(ms,3600000);minutes,ms=divmod(ms,60000);secs,ms=divmod(ms,1000)
    return f"{hours:02}:{minutes:02}:{secs:02},{ms:03}"

def ffmpeg_path(path:Path)->str:
    return str(path.resolve()).replace("\\","\\\\").replace(":","\\:").replace("'","\\'")

def render_scene_visual(scene:dict[str,str],asset:dict[str,str],duration:float,workdir:Path)->Path:
    sid=scene["scene_id"];source=Path(asset.get("local_path",""));clip=workdir/f"{sid}_visual.mp4"
    if not source.exists():
        source=workdir/f"{sid}_fallback.jpg";make_placeholder_image(scene["visual_prompt"],source)
    if source.suffix.lower() in (".mp4",".mov",".webm",".mkv"):
        run_cmd(["ffmpeg","-y","-stream_loop","-1","-i",str(source),"-t",f"{duration:.3f}","-vf","scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,fps=30,setsar=1","-an","-c:v","libx264","-preset","veryfast","-crf","24","-pix_fmt","yuv420p","-r",str(FPS),str(clip)],timeout=240)
    else:
        run_cmd(["ffmpeg","-y","-loop","1","-framerate",str(FPS),"-i",str(source),"-t",f"{duration:.3f}","-vf","scale=1080:1920:force_original_aspect_ratio=increase,crop=1080:1920,zoompan=z='min(zoom+0.0008,1.08)':d=1:s=1080x1920:fps=30,setsar=1","-an","-c:v","libx264","-preset","veryfast","-crf","24","-pix_fmt","yuv420p","-r",str(FPS),str(clip)],timeout=240)
    return clip


def caption_phrases(text:str,max_words:int=5)->list[str]:
    """Split narration into readable caption phrases without an external alignment API."""
    words=re.findall(r"\S+",str(text).strip())
    if not words:return []
    phrases=[];current=[]
    for word in words:
        current.append(word)
        boundary=bool(re.search(r"[.!?।,;:]$",word))
        if len(current)>=max_words or (boundary and len(current)>=2):
            phrases.append(" ".join(current));current=[]
    if current:phrases.append(" ".join(current))
    return phrases

def validate_final_render(path:Path,expected_duration:float)->dict[str,Any]:
    proc=subprocess.run(["ffprobe","-v","error","-show_streams","-show_format","-of","json",str(path)],capture_output=True,text=True,timeout=30)
    if proc.returncode:raise PipelineError("Final MP4 failed ffprobe validation.")
    try:data=json.loads(proc.stdout)
    except Exception as exc:raise PipelineError("Final MP4 metadata is invalid.") from exc
    streams=data.get("streams",[])
    video=next((s for s in streams if s.get("codec_type")=="video"),None)
    audio=next((s for s in streams if s.get("codec_type")=="audio"),None)
    if not video or not audio:raise PipelineError("Final MP4 must contain both video and voice audio.")
    if int(video.get("width",0))!=1080 or int(video.get("height",0))!=1920:raise PipelineError("Final video must be vertical 1080x1920.")
    actual=float((data.get("format") or {}).get("duration") or 0)
    if actual<=0 or abs(actual-expected_duration)>max(2.0,expected_duration*.08):raise PipelineError("Final MP4 duration does not match measured narration duration.")
    return {"duration_seconds":round(actual,3),"width":1080,"height":1920,"video_codec":video.get("codec_name"),"audio_codec":audio.get("codec_name")}

def render_final(scenes:list[dict[str,str]],assets:dict[str,dict[str,str]],audio:dict[str,dict[str,Any]],brief:dict[str,Any],workdir:Path)->Path:
    videos=[];waves=[];subs=[];cursor=0.0
    full_voice=str(brief.get("full_voiceover_path") or "")
    if full_voice:
        total_voice_duration=probe_duration(Path(full_voice))
        weights=[max(1,len(scene.get("voiceover_text","").split())) for scene in scenes]
        weight_total=sum(weights) or 1
        scene_durations={scene["scene_id"]:total_voice_duration*weights[i]/weight_total for i,scene in enumerate(scenes)}
    else:
        scene_durations={scene["scene_id"]:float(audio[scene["scene_id"]]["duration_seconds"]) for scene in scenes}
    for scene in scenes:
        sid=scene["scene_id"];duration=scene_durations[sid]
        videos.append(render_scene_visual(scene,assets.get(sid,{}),duration,workdir))
        if not full_voice:
            wav=workdir/f"{sid}.wav"
            run_cmd(["ffmpeg","-y","-i",audio[sid]["path"],"-ar","48000","-ac","2","-c:a","pcm_s16le",str(wav)],timeout=120);waves.append(wav)
        phrases=caption_phrases(scene["voiceover_text"])
        total_words=sum(max(1,len(p.split())) for p in phrases) or 1
        phrase_cursor=cursor
        for phrase in phrases:
            phrase_duration=duration*max(1,len(phrase.split()))/total_words
            subs.append(f"{len(subs)+1}\n{srt_time(phrase_cursor)} --> {srt_time(phrase_cursor+phrase_duration)}\n"+textwrap.fill(phrase,width=32)+"\n\n")
            phrase_cursor+=phrase_duration
        cursor+=duration
    vlist=workdir/"video_concat.txt";alist=workdir/"audio_concat.txt";srt=workdir/"captions.srt"
    vlist.write_text("".join("file '"+str(p.resolve()).replace("'","'\\''")+"'\n" for p in videos),encoding="utf-8")
    alist.write_text("".join("file '"+str(p.resolve()).replace("'","'\\''")+"'\n" for p in waves),encoding="utf-8")
    srt.write_text("".join(subs),encoding="utf-8")
    joined_v=workdir/"joined_video.mp4";joined_a=workdir/"joined_audio.wav"
    run_cmd(["ffmpeg","-y","-f","concat","-safe","0","-i",str(vlist),"-c","copy",str(joined_v)],timeout=300)
    if full_voice:
        joined_a=Path(full_voice)
    else:
        run_cmd(["ffmpeg","-y","-f","concat","-safe","0","-i",str(alist),"-c","copy",str(joined_a)],timeout=180)
    handle=str(brief.get("social_handle") or "").strip().lstrip("@")
    handle_file=workdir/"handle.txt";handle_file.write_text("@"+handle if handle else "",encoding="utf-8")
    cta_file=workdir/"cta.txt";cta_file.write_text(str(brief.get("cta") or "Like • Share • Follow"),encoding="utf-8")
    filters=["subtitles=filename='"+ffmpeg_path(srt)+"':force_style='FontName=DejaVu Sans,FontSize=24,PrimaryColour=&H00FFFFFF,OutlineColour=&H00000000,BorderStyle=3,Outline=2,Shadow=0,Alignment=2,MarginV=150'"]
    if handle:filters.append("drawtext=textfile='"+ffmpeg_path(handle_file)+"':fontcolor=white:fontsize=28:box=1:boxcolor=black@0.35:boxborderw=10:x=w-tw-40:y=40")
    scene_cursor=0.0
    for scene in scenes:
        duration=scene_durations[scene["scene_id"]]
        keyword=str(scene.get("meme_overlay_keyword","")).strip()
        if keyword:
            overlay_file=workdir/(scene["scene_id"]+"_meme.txt")
            overlay_file.write_text(keyword[:90],encoding="utf-8")
            filters.append("drawtext=textfile='"+ffmpeg_path(overlay_file)+"':fontcolor=yellow:fontsize=42:box=1:boxcolor=black@0.5:boxborderw=12:x=(w-tw)/2:y=h*0.14:enable='between(t\\,"+f"{scene_cursor:.3f}"+f"\\,{scene_cursor+duration:.3f}"+")'")
        scene_cursor+=duration
    filters.append("drawtext=textfile='"+ffmpeg_path(cta_file)+"':fontcolor=white:fontsize=46:box=1:boxcolor=black@0.55:boxborderw=20:x=(w-tw)/2:y=h*0.78:enable='gte(t\\,"+f"{max(0.0,cursor-2.5):.3f}"+")'")
    final=workdir/"final.mp4"
    bgm=str(brief.get("licensed_bgm_path") or "")
    if brief.get("bgm_license_verified") and bgm and Path(bgm).is_file():
        run_cmd(["ffmpeg","-y","-i",str(joined_v),"-i",str(joined_a),"-stream_loop","-1","-i",bgm,"-filter_complex","[1:a]volume=1.0[voice];[2:a]volume=0.15[bgm];[voice][bgm]amix=inputs=2:duration=first:dropout_transition=2[mix];[mix]loudnorm=I=-16:TP=-1.5:LRA=11[a]","-vf",",".join(filters),"-map","0:v:0","-map","[a]","-t",f"{cursor:.3f}","-c:v","libx264","-preset","veryfast","-crf","22","-c:a","aac","-b:a","192k","-pix_fmt","yuv420p","-movflags","+faststart",str(final)],timeout=600)
    else:
        run_cmd(["ffmpeg","-y","-i",str(joined_v),"-i",str(joined_a),"-vf",",".join(filters),"-map","0:v:0","-map","1:a:0","-af","loudnorm=I=-16:TP=-1.5:LRA=11","-t",f"{cursor:.3f}","-c:v","libx264","-preset","veryfast","-crf","22","-c:a","aac","-b:a","192k","-pix_fmt","yuv420p","-movflags","+faststart",str(final)],timeout=600)
    validate_final_render(final,cursor)
    return final

def upload_cloudinary(path:Path,job_id:str,secrets:dict[str,str],brief:dict[str,Any])->dict[str,str]|None:
    cloud=secrets.get("cloudinary_cloud_name","");key=secrets.get("cloudinary_api_key","");secret=secrets.get("cloudinary_api_secret","")
    if not brief.get("cloudinary_free_plan_confirmed",False):
        log("Cloudinary upload skipped until the owner confirms the free plan and 25-credit budget.")
        return None
    if not (cloud and key and secret):return None
    url=f"https://api.cloudinary.com/v1_1/{quote(cloud,safe='')}/video/upload"
    with path.open("rb") as media:
        response=HTTP.post(url,data={"folder":"content-manager/previews","public_id":"video_"+job_id,"overwrite":"true"},files={"file":("preview.mp4",media,"video/mp4")},auth=(key,secret),timeout=(30,300))
    if response.status_code>=400:raise PipelineError("Cloudinary upload failed: HTTP "+str(response.status_code))
    data=response.json()
    return {"secure_url":str(data.get("secure_url","")),"public_id":str(data.get("public_id","")),"resource_type":str(data.get("resource_type","video")),"bytes":str(data.get("bytes",""))}

def cloudinary_delete_after_verified_publish(asset:dict[str,str],secrets:dict[str,str],publish_confirmed:bool)->bool:
    """Only call after successful owner-approved publish, never after preview render."""
    if not publish_confirmed or not asset.get("public_id"):return False
    cloud=secrets.get("cloudinary_cloud_name","");key=secrets.get("cloudinary_api_key","");secret=secrets.get("cloudinary_api_secret","")
    if not (cloud and key and secret):return False
    url=f"https://api.cloudinary.com/v1_1/{quote(cloud,safe='')}/video/destroy"
    response=HTTP.post(url,data={"public_id":asset["public_id"],"invalidate":"true"},auth=(key,secret),timeout=TIMEOUT)
    return response.ok and response.json().get("result")=="ok"


ARTIFACT_CHUNK_BYTES=8*1024*1024
ARTIFACT_MAX_BYTES=420*1024*1024

def upload_chunked_artifact(path:Path,job_id:str,kind:str,token:str)->list[str]:
    paths=[];size=path.stat().st_size
    if size>ARTIFACT_MAX_BYTES:raise PipelineError("Artifact exceeds the private free-storage safety cap.")
    with path.open("rb") as stream:
        part=0
        while True:
            chunk=stream.read(ARTIFACT_CHUNK_BYTES)
            if not chunk:break
            signed=bridge_call(token,{"action":"artifact_upload_url","job_id":job_id,"kind":kind,"part":part})
            response=HTTP.put(str(signed["upload_url"]),data=chunk,headers={"Content-Type":"application/octet-stream"},timeout=(20,180))
            if response.status_code>=400:raise PipelineError("Private artifact upload failed: HTTP "+str(response.status_code))
            paths.append(str(signed["path"]));part+=1
    return paths

def persist_artifacts(workdir:Path,final:Path|None,job_id:str,token:str)->dict[str,Any]|None:
    try:
        archive=workdir/"pipeline-artifacts.zip"
        with zipfile.ZipFile(archive,"w",compression=zipfile.ZIP_DEFLATED,compresslevel=5) as z:
            for item in sorted(workdir.rglob("*")):
                if not item.is_file() or item==archive:continue
                rel=item.relative_to(workdir)
                z.write(item,arcname=str(rel))
        bundle_paths=upload_chunked_artifact(archive,job_id,"bundle",token)
        preview_paths=upload_chunked_artifact(final,job_id,"preview",token) if final and final.exists() else []
        return {"bundle":bundle_paths,"preview":preview_paths,"bundle_bytes":archive.stat().st_size,"preview_bytes":final.stat().st_size if final and final.exists() else 0,"stored_at":time.strftime("%Y-%m-%dT%H:%M:%SZ",time.gmtime())}
    except Exception as exc:
        log("Persistent storage unavailable; repair/download will remain disabled for this job: "+str(exc)[:240])
        return None

def restore_artifacts(parent_job_id:str,workdir:Path,token:str)->dict[str,Any]:
    data=bridge_call(token,{"action":"artifact_download_urls","job_id":parent_job_id})
    urls=data.get("bundle") or []
    if not urls:raise PipelineError("Parent job has no saved intermediate artifacts.")
    archive=workdir/"restored-artifacts.zip"
    with archive.open("wb") as output:
        for url in urls:
            response=HTTP.get(url,timeout=(20,180));response.raise_for_status();output.write(response.content)
            if output.tell()>ARTIFACT_MAX_BYTES:raise PipelineError("Saved artifact bundle exceeds the repair safety cap.")
    with zipfile.ZipFile(archive) as z:
        for member in z.infolist():
            target=(workdir/member.filename).resolve()
            if workdir.resolve() not in target.parents and target!=workdir.resolve():raise PipelineError("Unsafe path in saved artifact bundle.")
        z.extractall(workdir)
    archive.unlink(missing_ok=True)
    state_path=workdir/"pipeline_state.json"
    if not state_path.exists():raise PipelineError("Saved job state is missing; targeted repair cannot start.")
    state=json.loads(state_path.read_text(encoding="utf-8"))
    for section in ("audio","scene_assets"):
        records=state.get(section,{})
        for record in records.values():
            rel=record.get("path") if section=="audio" else record.get("local_path")
            if rel:
                absolute=str((workdir/rel).resolve())
                if section=="audio":record["path"]=absolute
                else:record["local_path"]=absolute
    return state

def save_pipeline_state(workdir:Path,scenes:list[dict[str,str]],research:dict[str,Any],ai:dict[str,str],
                        guardian:dict[str,Any],audio:dict[str,dict[str,Any]],assets:dict[str,dict[str,str]])->None:
    audio_copy={k:{**v,"path":Path(v["path"]).resolve().relative_to(workdir.resolve()).as_posix()} for k,v in audio.items()}
    assets_copy={k:{**v,"local_path":Path(v["local_path"]).resolve().relative_to(workdir.resolve()).as_posix()} for k,v in assets.items() if v.get("local_path")}
    state={"scenes":scenes,"research":research,"ai":ai,"guardian":guardian,"audio":audio_copy,"scene_assets":assets_copy}
    (workdir/"pipeline_state.json").write_text(json.dumps(state,ensure_ascii=False),encoding="utf-8")



def prepare_owner_bgm(brief:dict[str,Any],job_id:str,workdir:Path,token:str)->None:
    storage_path=str(brief.get("licensed_bgm_path") or "").strip()
    if not storage_path or not brief.get("bgm_license_verified"):return
    suffix=Path(storage_path).suffix.lower()
    if suffix not in (".mp3",".wav",".m4a",".aac",".ogg",".webm"):raise PipelineError("Owner BGM format is not supported.")
    destination=workdir/("owner_bgm"+suffix)
    if not destination.exists():
        signed=bridge_call(token,{"action":"user_asset_download_url","job_id":job_id,"path":storage_path})
        response=HTTP.get(str(signed.get("download_url","")),stream=True,timeout=(15,90));response.raise_for_status()
        size=0
        with destination.open("wb") as output:
            for chunk in response.iter_content(262144):
                if not chunk:continue
                size+=len(chunk)
                if size>50*1024*1024:raise PipelineError("Owner BGM file exceeds the 50 MiB limit.")
                output.write(chunk)
        if size<1000:raise PipelineError("Owner BGM upload is empty or invalid.")
    brief["licensed_bgm_path"]=str(destination)


def prepare_owner_voiceover(brief:dict[str,Any],job_id:str,workdir:Path,token:str)->dict[str,Any]|None:
    storage_path=str(brief.get("voiceover_asset_path") or "").strip()
    if not storage_path:return None
    if not storage_path.lower().endswith(".wav"):
        raise PipelineError("Owner voiceover must be a WAV asset.")
    destination=workdir/"owner_voiceover.wav"
    if not destination.exists():
        signed=bridge_call(token,{"action":"user_asset_download_url","job_id":job_id,"path":storage_path})
        url=str(signed.get("download_url") or "")
        if not url.startswith("https://"):raise PipelineError("Private voiceover download URL is invalid.")
        response=HTTP.get(url,stream=True,timeout=(15,120));response.raise_for_status()
        size=0
        with destination.open("wb") as output:
            for chunk in response.iter_content(262144):
                if not chunk:continue
                size+=len(chunk)
                if size>50*1024*1024:raise PipelineError("Voiceover exceeds the 50 MiB limit.")
                output.write(chunk)
        if size<1000:raise PipelineError("Uploaded voiceover is empty or invalid.")
    duration=round(probe_duration(destination),3)
    if duration<=0:raise PipelineError("Could not measure generated voiceover duration.")
    brief["full_voiceover_path"]=str(destination)
    return {"path":str(destination),"duration_seconds":duration,"provider":"Puter.js / "+str(brief.get("voiceover_provider") or "TTS"),"voice":str(brief.get("voiceover_voice") or ""),"speed":brief.get("voiceover_speed"),"rights_review_required":True,"characters":len(str(brief.get("custom_voiceover_text") or ""))}

def run_job(job:dict[str,Any],credentials:dict[str,Any],token:str)->None:
    job_id=str(job["id"]);brief=job.get("brief") if isinstance(job.get("brief"),dict) else {}
    providers=credentials.get("ai_providers",[]);secrets=credentials.get("pipeline",{})
    workdir=OUTPUT/job_id;workdir.mkdir(parents=True,exist_ok=True);log("Starting queued job "+job_id)
    repair=brief.get("_repair") if isinstance(brief.get("_repair"),dict) else None
    try:
        if repair:
            parent_id=str(repair.get("parent_job_id",""))
            if not re.fullmatch(r"[0-9a-f-]{36}",parent_id):raise PipelineError("Repair parent job is invalid.")
            state=restore_artifacts(parent_id,workdir,token)
            scenes=state["scenes"];research=state["research"];ai_meta=state["ai"];guardian=state["guardian"]
            audio=state.get("audio",{});assets=state.get("scene_assets",{})
            stage=str(repair.get("stage","render"));notes=str(repair.get("feedback",""))[:3000]
            log("Targeted repair requested for stage "+stage)
            if stage=="research":
                research=research_topic(brief,secrets)
                scenes,ai_meta=create_script(brief,research,providers)
                scenes,guardian=guardian_gate(scenes,research,brief,providers)
            elif stage=="script":
                scenes,ai_meta=create_script(brief,research,providers)
                scenes,guardian=guardian_gate(scenes,research,brief,providers)
            elif stage=="guardian":
                report,meta=guardian_review_once(scenes,research,brief,providers,[notes])
                guardian={**report,"provider":meta,"revisions":0}
                if report["verdict"]=="REVISE":
                    scenes=validate_scenes(report.get("revised_scenes"))
                    second,second_meta=guardian_review_once(scenes,research,brief,providers,report["issues"])
                    guardian={**second,"provider":second_meta,"revisions":1}
            if stage in ("research","script","guardian"):
                if guardian.get("verdict")!="PASS":
                    held={"job_id":job_id,"title":str(brief.get("title") or brief.get("topic") or "Video draft"),"scenes":scenes,"research":research,"ai":ai_meta,"guardian":guardian,"production_blocked":True,"next_step":"Guardian did not PASS. Review the report before media generation."}
                    bridge_call(token,{"action":"update","job_id":job_id,"status":"awaiting_review","result":held,"preview_url":""})
                    return
                images,audio=generate_media_parallel(scenes,workdir,secrets,brief)
                log("Image and audio generation completed in parallel for targeted repair")
                assets=prepare_video_assets(scenes,images,secrets,workdir)
            elif stage=="images":
                images=generate_scene_images(scenes,workdir,secrets,brief)
                assets=prepare_video_assets(scenes,images,secrets,workdir)
            elif stage=="voice":
                audio=generate_voiceovers(scenes,workdir,str(brief.get("language") or "Hindi/Hinglish"),secrets)
            elif stage=="video":
                images={k:v for k,v in assets.items() if Path(v.get("local_path","")).suffix.lower() in (".jpg",".jpeg",".png",".webp")}
                assets=prepare_video_assets(scenes,images,secrets,workdir)
            elif stage!="render":
                raise PipelineError("Unsupported repair stage.")
        else:
            research=research_topic(brief,secrets);log("Stage 1 complete; sources: "+str(len(research["sources"])))
            scenes,ai_meta=create_script(brief,research,providers);log("Stage 2 complete; text provider: "+ai_meta["provider"])
            scenes,guardian=guardian_gate(scenes,research,brief,providers)
            log("Guardian gate: "+guardian["verdict"])
            if guardian["verdict"]!="PASS":
                save_pipeline_state(workdir,scenes,research,ai_meta,guardian,{}, {})
                manifest=persist_artifacts(workdir,None,job_id,token)
                held={"job_id":job_id,"title":str(brief.get("title") or brief.get("topic") or "Video draft"),"scenes":scenes,"research":research,"ai":ai_meta,"guardian":guardian,"artifact_manifest":manifest,"production_blocked":True,"rights_review":{"automatic_monetization_guarantee":False},"next_step":"Guardian did not PASS. Review the report and request a targeted script/Guardian repair."}
                bridge_call(token,{"action":"update","job_id":job_id,"status":"awaiting_review","result":held,"preview_url":""})
                return
            images,audio=generate_media_parallel(scenes,workdir,secrets,brief)
            log("Stages 3–4 complete in parallel; image scenes: "+str(len(images))+"; voice tracks: "+str(len(audio)))
            assets=prepare_video_assets(scenes,images,secrets,workdir)
        custom_voice=prepare_owner_voiceover(brief,job_id,workdir,token)
        if custom_voice:audio={"full":custom_voice}
        durations={sid:item["duration_seconds"] for sid,item in audio.items()}
        prepare_owner_bgm(brief,job_id,workdir,token)
        final=render_final(scenes,assets,audio,brief,workdir)
        save_pipeline_state(workdir,scenes,research,ai_meta,guardian,audio,assets)
        manifest=persist_artifacts(workdir,final,job_id,token)
        cloud_asset=upload_cloudinary(final,job_id,secrets,brief);preview=cloud_asset.get("secure_url","") if cloud_asset else ""
        result={"job_id":job_id,"title":str(brief.get("title") or brief.get("topic") or "Video draft"),"scenes":scenes,"research":research,"ai":ai_meta,"audio":audio,"scene_assets":assets,"voice_durations_seconds":durations,"total_duration_seconds":round(sum(durations.values()),3),"local_preview_path":str(final.relative_to(ROOT)),"cloudinary":cloud_asset,"artifact_manifest":manifest,"guardian":guardian,"repair_of":repair.get("parent_job_id") if repair else None,"repair_stage":repair.get("stage") if repair else None,"rights_review":{"voice_provider_rights_review_required":True,"stock_asset_license_review_required":True,"music_added":bool(brief.get("bgm_license_verified") and brief.get("licensed_bgm_path")),"search_sources_verified":bool(research["sources"]),"automatic_monetization_guarantee":False,"publish_allowed":False},"next_step":"Owner review required. Publishing is disabled until every asset and voice license is verified."}
        bridge_call(token,{"action":"update","job_id":job_id,"status":"awaiting_review","result":result,"preview_url":preview})
        log("Preview ready for human review: "+(preview or "private Supabase Storage artifacts saved"))
    except Exception as exc:
        try:bridge_call(token,{"action":"update","job_id":job_id,"status":"failed","error_message":str(exc)[:1700],"result":{"job_id":job_id}})
        except Exception:pass
        raise

