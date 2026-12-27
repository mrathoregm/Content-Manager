import "jsr:@supabase/functions-js/edge-runtime.d.ts";
const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:cors});
 if(req.method!=="POST")return json({error:"Method not allowed"},405);
 const token=(req.headers.get("Authorization")||"").replace(/^Bearer\\s+/i,"").trim();
 if(!token)return json({error:"Sign in is required."},401);
 const url=Deno.env.get("SUPABASE_URL"),serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
 const publicKey=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY");
 if(!url||!serviceKey||!publicKey)return json({error:"Server configuration is incomplete."},500);
 const base=url.replace(/\\/$/,"");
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