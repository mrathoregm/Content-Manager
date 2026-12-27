import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\s+/i,"").trim();
 if(!token)return json({error:"Sign in is required."},401);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const publicKey=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
 if(!url||!serviceKey||!publicKey)return json({error:"Server configuration is incomplete."},500);
 const base=url.replace(/\/$/,"");
 const auth=await fetch(base+"/auth/v1/user",{headers:{apikey:publicKey,Authorization:"Bearer "+token},signal:AbortSignal.timeout(10000)});
 if(!auth.ok)return json({error:"Your sign-in session is invalid or expired."},401);
 const user=await auth.json().catch(()=>({})),ownerId=String(user?.id||"");
 if(!ownerId)return json({error:"Could not verify account owner."},401);
 let body:Record<string,unknown>={};try{body=await req.json();}catch{return json({error:"Invalid JSON body."},400);}
 const action=String(body.action||"create");
 try{
  if(action==="create"){
   const brief=body.brief;
   if(!brief||typeof brief!=="object"||Array.isArray(brief))return json({error:"A video brief object is required."},400);
   if(JSON.stringify(brief).length>16000)return json({error:"Video brief is too large (16 KB maximum)."},413);
   const response=await fetch(base+"/rest/v1/video_pipeline_jobs?select=id,status,created_at",{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({owner_id:ownerId,brief,status:"queued"}),signal:AbortSignal.timeout(12000)});
   const rows=await response.json().catch(()=>[]);
   if(!response.ok)return json({error:"Could not queue video job."},500);
   const job=Array.isArray(rows)?rows[0]:null;
   if(!job?.id)return json({error:"Job was not created."},500);
   return json({ok:true,job});
  }
  if(action==="status"){
   const id=String(body.job_id||"");if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Valid job_id is required."},400);
   const response=await fetch(base+"/rest/v1/video_pipeline_jobs?id=eq."+encodeURIComponent(id)+"&owner_id=eq."+encodeURIComponent(ownerId)+"&select=id,status,result,preview_url,error_message,created_at,started_at,finished_at&limit=1",{headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey},signal:AbortSignal.timeout(10000)});
   const rows=await response.json().catch(()=>[]);if(!response.ok)return json({error:"Could not read job status."},500);
   return json({ok:true,job:Array.isArray(rows)?(rows[0]||null):null});
  }
  if(action==="list"){
   const response=await fetch(base+"/rest/v1/video_pipeline_jobs?owner_id=eq."+encodeURIComponent(ownerId)+"&select=id,status,preview_url,error_message,created_at,finished_at&order=created_at.desc&limit=20",{headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey},signal:AbortSignal.timeout(10000)});
   const rows=await response.json().catch(()=>[]);if(!response.ok)return json({error:"Could not list video jobs."},500);
   return json({ok:true,jobs:Array.isArray(rows)?rows:[]});
  }


  if(action==="bgm_upload_url"){
   const fileName=String(body.file_name||"").split(/[\\/]/).pop()||"",ext=fileName.toLowerCase().match(/\.[a-z0-9]+$/)?.[0]||"";
   const mimeByExt:Record<string,string>={".mp3":"audio/mpeg",".wav":"audio/wav",".m4a":"audio/mp4",".aac":"audio/aac",".ogg":"audio/ogg",".webm":"audio/webm"};
   if(!mimeByExt[ext])return json({error:"Supported BGM formats: MP3, WAV, M4A, AAC, OGG or WEBM."},400);
   const requested=String(body.content_type||"").toLowerCase();
   if(requested&&!["application/octet-stream",mimeByExt[ext],"audio/mp3","audio/x-wav"].includes(requested))return json({error:"The selected file type does not match its extension."},400);
   const path=ownerId+"/bgm/"+crypto.randomUUID()+ext;
   const signed=await fetch(base+"/storage/v1/object/upload/sign/video-pipeline-assets/"+path,{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey},signal:AbortSignal.timeout(15000)});
   const payload=await signed.json().catch(()=>({}));if(!signed.ok)return json({error:"Could not prepare private BGM upload."},500);
   const raw=String(payload.url||payload.signedURL||"");let uploadUrl=raw.startsWith("http")?raw:base+"/storage/v1"+(raw.startsWith("/")?raw:"/"+raw);
   if(payload.token&&!uploadUrl.includes("token="))uploadUrl+=(uploadUrl.includes("?")?"&":"?")+"token="+encodeURIComponent(String(payload.token));
   return json({ok:true,path,upload_url:uploadUrl,content_type:mimeByExt[ext]});
  }

  if(action==="voiceover_upload_url"){
   const fileName=String(body.file_name||"").split(/[\\/]/).pop()||"";
   if(!fileName.toLowerCase().endsWith(".wav"))return json({error:"Voiceover upload must be a WAV file exported by Creator Voice Lab."},400);
   const requested=String(body.content_type||"").toLowerCase();
   if(requested&&requested!=="audio/wav"&&requested!=="audio/x-wav"&&requested!=="application/octet-stream")return json({error:"Voiceover content type must be audio/wav."},400);
   const path=ownerId+"/voiceover/"+crypto.randomUUID()+".wav";
   const signed=await fetch(base+"/storage/v1/object/upload/sign/video-pipeline-assets/"+path,{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey},signal:AbortSignal.timeout(15000)});
   const payload=await signed.json().catch(()=>({}));if(!signed.ok)return json({error:"Could not prepare private voiceover upload."},500);
   const raw=String(payload.url||payload.signedURL||"");let uploadUrl=raw.startsWith("http")?raw:base+"/storage/v1"+(raw.startsWith("/")?raw:"/"+raw);
   if(payload.token&&!uploadUrl.includes("token="))uploadUrl+=(uploadUrl.includes("?")?"&":"?")+"token="+encodeURIComponent(String(payload.token));
   return json({ok:true,path,upload_url:uploadUrl,content_type:"audio/wav"});
  }
  if(action==="repair"){
   const id=String(body.job_id||""),stage=String(body.stage||""),feedback=String(body.feedback||"").trim();
   const stages=["research","script","guardian","images","voice","video","render"];
   if(!/^[0-9a-f-]{36}$/i.test(id)||!stages.includes(stage)||feedback.length<3||feedback.length>3000)return json({error:"Valid job, repair stage and 3–3000 character feedback are required."},400);
   const parentResponse=await fetch(base+"/rest/v1/video_pipeline_jobs?id=eq."+encodeURIComponent(id)+"&owner_id=eq."+encodeURIComponent(ownerId)+"&select=id,brief,result,status&limit=1",{headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey},signal:AbortSignal.timeout(10000)});
   const parents=await parentResponse.json().catch(()=>[]);const parent=Array.isArray(parents)?parents[0]:null;
   if(!parent)return json({error:"Parent job was not found."},404);
   if(!Array.isArray(parent.result?.artifact_manifest?.bundle)||!parent.result.artifact_manifest.bundle.length)return json({error:"This job has no saved intermediate assets yet. Targeted repair is available for jobs created after persistent storage is enabled."},409);
   const brief={...(parent.brief||{}),_repair:{parent_job_id:id,stage,feedback}};
   const create=await fetch(base+"/rest/v1/video_pipeline_jobs?select=id,status,created_at",{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({owner_id:ownerId,brief,status:"queued"}),signal:AbortSignal.timeout(12000)});
   const created=await create.json().catch(()=>[]);if(!create.ok||!Array.isArray(created)||!created[0]?.id)return json({error:"Could not queue targeted repair."},500);
   const job=created[0];
   const feedbackInsert=await fetch(base+"/rest/v1/video_pipeline_feedback?select=id",{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({owner_id:ownerId,job_id:id,repair_job_id:job.id,stage,feedback,status:"queued"}),signal:AbortSignal.timeout(10000)});
   if(!feedbackInsert.ok)return json({error:"Repair was queued, but feedback audit record could not be saved."},500);
   return json({ok:true,job});
  }
  if(action==="preview"){
   const id=String(body.job_id||"");if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Valid job_id is required."},400);
   const response=await fetch(base+"/rest/v1/video_pipeline_jobs?id=eq."+encodeURIComponent(id)+"&owner_id=eq."+encodeURIComponent(ownerId)+"&select=result&limit=1",{headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey},signal:AbortSignal.timeout(10000)});
   const rows=await response.json().catch(()=>[]);const manifest=Array.isArray(rows)?rows[0]?.result?.artifact_manifest:null;
   if(!Array.isArray(manifest?.preview)||!manifest.preview.length)return json({error:"A playable persistent preview is not available for this job."},404);
   const urls=await Promise.all(manifest.preview.map(async(path:string)=>{
    const signed=await fetch(base+"/storage/v1/object/sign/video-pipeline-assets/"+path,{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},body:JSON.stringify({expiresIn:900}),signal:AbortSignal.timeout(12000)});
    const data=await signed.json().catch(()=>({}));if(!signed.ok)throw new Error("Could not sign preview URL.");
    const value=String(data.signedURL||data.signedUrl||"");return value.startsWith("http")?value:base+"/storage/v1"+(value.startsWith("/")?value:"/"+value);
   }));
   return json({ok:true,urls});
  }
  if(action==="cancel"){
   const id=String(body.job_id||"");if(!/^[0-9a-f-]{36}$/i.test(id))return json({error:"Valid job_id is required."},400);
   const now=new Date().toISOString();
   const response=await fetch(base+"/rest/v1/video_pipeline_jobs?id=eq."+encodeURIComponent(id)+"&owner_id=eq."+encodeURIComponent(ownerId)+"&status=eq.queued",{method:"PATCH",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json",Prefer:"return=representation"},body:JSON.stringify({status:"cancelled",updated_at:now,finished_at:now}),signal:AbortSignal.timeout(10000)});
   const rows=await response.json().catch(()=>[]);if(!response.ok)return json({error:"Could not cancel queued job."},500);
   return json({ok:true,cancelled:Array.isArray(rows)&&rows.length>0});
  }
  return json({error:"Unsupported action."},400);
 }catch(error){console.error("Video job control failed:",String(error));return json({error:"Video job service is temporarily unavailable."},503);}
});