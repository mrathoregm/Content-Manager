import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const allowed=new Set(["gemini","groq","openrouter"]);

Deno.serve(async(req:Request)=>{
  if(req.method==="OPTIONS") return new Response("ok",{headers:cors});
  if(req.method!=="POST") return json({error:"Method not allowed"},405);
  const authHeader=req.headers.get("Authorization")||"";
  const token=authHeader.replace(/^Bearer\s+/i,"").trim();
  if(!token) return json({error:"Sign in is required."},401);
  const url=Deno.env.get("SUPABASE_URL");
  const serviceKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  const publicKey=Deno.env.get("SUPABASE_ANON_KEY")||Deno.env.get("SUPABASE_PUBLISHABLE_KEY")||serviceKey;
  if(!url||!serviceKey||!publicKey) return json({error:"Server configuration is incomplete."},500);
  const base=url.replace(/\/$/,"");
  const auth=await fetch(base+"/auth/v1/user",{headers:{"apikey":publicKey,"Authorization":"Bearer "+token},signal:AbortSignal.timeout(10000)});
  if(!auth.ok) return json({error:"Your sign-in session is invalid or expired. Please sign in again."},401);
  const authUser=await auth.json().catch(()=>({}));
  const ownerId=String(authUser?.id||"");
  if(!ownerId) return json({error:"Could not verify the signed-in owner."},401);
  let body:any={};
  try{body=await req.json();}catch{return json({error:"Invalid request body."},400);}
  const action=String(body.action||"list");
  const rpcName=action==="save"?"save_video_ai_provider":action==="delete"?"delete_video_ai_provider":action==="list"?"list_video_ai_providers":action==="registry"?"list_user_api_keys":"";
  if(!rpcName) return json({error:"Unsupported action."},400);
  if(action==="save"&&!allowed.has(String(body.provider_id||"").toLowerCase())) return json({error:"Unsupported AI provider."},400);
  if(action==="save"&&typeof body.api_key!=="string") return json({error:"Enter an API key."},400);
  const args=action==="registry"?{p_owner_id:ownerId}:action==="save"?{
    p_owner_id:ownerId,
    p_provider_id:String(body.provider_id).toLowerCase(),
    p_api_key:body.api_key,
    p_model:typeof body.model==="string"?body.model:null,
    p_priority:Number.isFinite(Number(body.priority))?Number(body.priority):null,
  }:action==="delete"?{p_owner_id:ownerId,p_provider_id:String(body.provider_id||"").toLowerCase()}:{p_owner_id:ownerId};
  try{
    const response=await fetch(base+"/rest/v1/rpc/"+rpcName,{
      method:"POST",
      headers:{"apikey":serviceKey,"Authorization":"Bearer "+serviceKey,"Content-Type":"application/json"},
      body:JSON.stringify(args),signal:AbortSignal.timeout(15000),
    });
    const result=await response.json().catch(()=>({}));
    if(!response.ok) return json({error:String(result?.message||result?.hint||"Could not save provider settings.").slice(0,350)},response.status);
    return json({ok:true,data:result});
  }catch(error){
    console.error("Video AI key manager request failed:",String(error));
    return json({error:"Could not reach secure provider storage. Please try again."},503);
  }
});
