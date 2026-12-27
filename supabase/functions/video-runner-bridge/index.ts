import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createRemoteJWKSet, jwtVerify } from "npm:jose@6.0.11";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const jwks=createRemoteJWKSet(new URL("https://token.actions.githubusercontent.com/.well-known/jwks"));
const EXPECTED_REPO="mrathoregm/Content-Manager";
const EXPECTED_WORKFLOW="mrathoregm/Content-Manager/.github/workflows/generate_video.yml@refs/heads/main";
const AUDIENCE="content-manager-video-runner";
async function verifyRunner(req:Request){
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"").trim();
 if(!token)throw new Error("Missing runner identity");
 const verified=await jwtVerify(token,jwks,{issuer:"https://token.actions.githubusercontent.com",audience:AUDIENCE,algorithms:["RS256"]});
 const c=verified.payload as Record<string,unknown>;
 if(c.repository!==EXPECTED_REPO||c.repository_owner!=="mrathoregm"||c.ref!=="refs/heads/main"||c.workflow_ref!==EXPECTED_WORKFLOW)throw new Error("Untrusted workflow");
}
async function rpc(base:string,key:string,name:string,args:Record<string,unknown>){
 const r=await fetch(base+"/rest/v1/rpc/"+name,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(15000)});
 const data=await r.json().catch(()=>({}));if(!r.ok)throw new Error("Secure database operation failed: "+r.status);return data;
}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 try{await verifyRunner(req);}catch{return json({error:"Unauthorized GitHub Actions runner."},401);}
 const url=Deno.env.get("SUPABASE_URL"),key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 if(!url||!key)return json({error:"Runner bridge is not configured."},500);
 const base=url.replace(/\/$/,"");let body:Record<string,unknown>={};try{body=await req.json();}catch{return json({error:"Invalid JSON body."},400);}
 const action=String(body.action||"claim");
 try{
  if(action==="claim"){
   const claimed=await rpc(base,key,"claim_video_pipeline_job",{});
   const job=Array.isArray(claimed)?claimed[0]:null;if(!job?.id)return json({ok:true,job:null});
   const [aiRows,secretRows]=await Promise.all([
    rpc(base,key,"get_video_ai_provider_runtime_secrets",{p_owner_id:job.owner_id}),
    rpc(base,key,"get_video_pipeline_runtime_secrets",{p_owner_id:job.owner_id})
   ]);
   const aiProviders=Array.isArray(aiRows)?aiRows.map((r:Record<string,unknown>)=>({provider_id:String(r.provider_id||""),api_key:String(r.api_key||""),model:r.model==null?null:String(r.model),priority:Number(r.priority||99)})):[];
   const pipeline:Record<string,string>={};
   if(Array.isArray(secretRows))for(const row of secretRows as Record<string,unknown>[]){const n=String(row.secret_name||""),v=String(row.secret_value||"");if(n&&v)pipeline[n]=v;}
   return json({ok:true,job:{id:job.id,brief:job.brief,attempts:job.attempts},credentials:{ai_providers:aiProviders,pipeline}});
  }


  if(action==="user_asset_download_url"){
   const id=String(body.job_id||""),path=String(body.path||"");
   if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Invalid job_id."},400);
   const rows=await fetch(base+"/rest/v1/video_pipeline_jobs?id=eq."+encodeURIComponent(id)+"&select=owner_id,brief&limit=1",{headers:{apikey:key,Authorization:"Bearer "+key},signal:AbortSignal.timeout(10000)}).then(r=>r.json());
   const job=Array.isArray(rows)?rows[0]:null;if(!job)return json({error:"Job not found."},404);
   const isBgm=path===String(job.brief?.licensed_bgm_path||"")&&path.startsWith(String(job.owner_id)+"/bgm/")&&/\.(mp3|wav|m4a|aac|ogg|webm)$/i.test(path);
   const isVoice=path===String(job.brief?.voiceover_asset_path||"")&&path.startsWith(String(job.owner_id)+"/voiceover/")&&path.toLowerCase().endsWith(".wav");
   if(!isBgm&&!isVoice)return json({error:"Audio asset path is not authorized for this job."},403);
   const signed=await fetch(base+"/storage/v1/object/sign/video-pipeline-assets/"+path,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:900}),signal:AbortSignal.timeout(15000)});
   const data=await signed.json().catch(()=>({}));if(!signed.ok)throw new Error("Could not sign owner BGM download.");
   const value=String(data.signedURL||data.signedUrl||"");const downloadUrl=value.startsWith("http")?value:base+"/storage/v1"+(value.startsWith("/")?value:"/"+value);
   return json({ok:true,download_url:downloadUrl});
  }
  if(action==="artifact_upload_url"){
   const id=String(body.job_id||""),kind=String(body.kind||""),part=Number(body.part||0);
   if(!/^[0-9a-f-]{36}$/i.test(id)||!["bundle","preview"].includes(kind)||!Number.isInteger(part)||part<0||part>500)return json({error:"Invalid artifact request."},400);
   const rows=await fetch(base+"/rest/v1/video_pipeline_jobs?id=eq."+encodeURIComponent(id)+"&select=owner_id&limit=1",{headers:{apikey:key,Authorization:"Bearer "+key},signal:AbortSignal.timeout(10000)}).then(r=>r.json());
   const owner=Array.isArray(rows)?rows[0]?.owner_id:null;if(!owner)return json({error:"Job not found."},404);
   const path=owner+"/"+id+"/"+kind+"."+String(part).padStart(4,"0");
   const signed=await fetch(base+"/storage/v1/object/upload/sign/video-pipeline-assets/"+path,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"x-upsert":"true"},signal:AbortSignal.timeout(15000)});
   const payload=await signed.json().catch(()=>({}));if(!signed.ok)throw new Error("Could not create private artifact upload URL.");
   const raw=String(payload.url||payload.signedURL||"");let uploadUrl=raw.startsWith("http")?raw:base+"/storage/v1"+(raw.startsWith("/")?raw:"/"+raw);if(payload.token&&!uploadUrl.includes("token="))uploadUrl+=(uploadUrl.includes("?")?"&":"?")+"token="+encodeURIComponent(String(payload.token));
   return json({ok:true,path,upload_url:uploadUrl,token:payload.token||null});
  }
  if(action==="artifact_download_urls"){
   const id=String(body.job_id||"");if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Invalid job_id."},400);
   const rows=await fetch(base+"/rest/v1/video_pipeline_jobs?id=eq."+encodeURIComponent(id)+"&select=owner_id,result&limit=1",{headers:{apikey:key,Authorization:"Bearer "+key},signal:AbortSignal.timeout(10000)}).then(r=>r.json());
   const row=Array.isArray(rows)?rows[0]:null;if(!row)return json({error:"Job not found."},404);
   const manifest=row.result?.artifact_manifest;if(!manifest||!Array.isArray(manifest.bundle))return json({error:"Persistent artifacts are not available for this job."},404);
   const sign=async(path:string)=>{const res=await fetch(base+"/storage/v1/object/sign/video-pipeline-assets/"+path,{method:"POST",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:900}),signal:AbortSignal.timeout(15000)});const d=await res.json().catch(()=>({}));if(!res.ok)throw new Error("Could not sign a private artifact URL.");const u=String(d.signedURL||d.signedUrl||"");return u.startsWith("http")?u:base+"/storage/v1"+(u.startsWith("/")?u:"/"+u);};
   const [bundle,preview]=await Promise.all([Promise.all(manifest.bundle.map((p:string)=>sign(String(p)))),Promise.all((Array.isArray(manifest.preview)?manifest.preview:[]).map((p:string)=>sign(String(p))))]);
   return json({ok:true,bundle,preview,manifest:{bundle_bytes:manifest.bundle_bytes||0,preview_bytes:manifest.preview_bytes||0}});
  }
  if(action==="update"){
   const id=String(body.job_id||""),status=String(body.status||"");
   if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Invalid job_id."},400);
   if(!["awaiting_review","completed","failed","cancelled"].includes(status))return json({error:"Invalid job status."},400);
   const result=body.result&&typeof body.result==="object"?body.result:{};
   const preview=typeof body.preview_url==="string"?body.preview_url.slice(0,2000):null;
   const error=typeof body.error_message==="string"?body.error_message.slice(0,1800):null;
   const updated=await rpc(base,key,"update_video_pipeline_job",{p_id:id,p_status:status,p_result:result,p_preview_url:preview,p_error_message:error});
   if(updated){await fetch(base+"/rest/v1/video_pipeline_feedback?repair_job_id=eq."+encodeURIComponent(id),{method:"PATCH",headers:{apikey:key,Authorization:"Bearer "+key,"Content-Type":"application/json",Prefer:"return=minimal"},body:JSON.stringify({status:status==="failed"?"failed":"completed",updated_at:new Date().toISOString()}),signal:AbortSignal.timeout(10000)});}
   return json({ok:Boolean(updated)});
  }
  return json({error:"Unsupported runner action."},400);
 }catch(error){console.error("Video runner bridge failed:",String(error));return json({error:"Runner bridge operation failed."},503);}
});