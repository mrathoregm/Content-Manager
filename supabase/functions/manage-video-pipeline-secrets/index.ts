import "jsr:@supabase/functions-js/edge-runtime.d.ts";

const cors={"Access-Control-Allow-Origin":"*","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS"};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const allowed=new Set(["azure_speech_key","azure_speech_region","tavily_api_key","serper_api_key","cloudinary_cloud_name","cloudinary_api_key","cloudinary_api_secret","cloudflare_account_id","cloudflare_api_token","pollinations_api_key","huggingface_token","pexels_api_key","pixabay_api_key","youtube_client_id","youtube_client_secret","meta_app_id","meta_app_secret"]);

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
 const action=String(body.action||"list"),name=String(body.secret_name||"").toLowerCase();
 if((action==="save"||action==="delete"||action==="test")&&!allowed.has(name))return json({error:"Unsupported service key."},400);
 const rpc=async(fn:string,args:Record<string,unknown>)=>{
  const response=await fetch(base+"/rest/v1/rpc/"+fn,{method:"POST",headers:{apikey:serviceKey,Authorization:"Bearer "+serviceKey,"Content-Type":"application/json"},body:JSON.stringify(args),signal:AbortSignal.timeout(15000)});
  const data=await response.json().catch(()=>({}));
  if(!response.ok)throw new Error(String(data?.message||"Secure key storage failed.").slice(0,250));
  return data;
 };
 try{
  if(action==="test"){
   const value=String(body.secret_value||"").trim();
   if(value.length<2||value.length>4096)return json({error:"Key length is invalid."},400);
   let response:Response|undefined;
   if(name==="huggingface_token"){
    response=await fetch("https://huggingface.co/api/whoami-v2",{headers:{Authorization:"Bearer "+value},signal:AbortSignal.timeout(12000)});
   }else if(name==="azure_speech_key"){
    const region=String(body.region||"").trim().toLowerCase();
    if(!/^[a-z0-9-]{2,40}$/.test(region))return json({error:"Enter a valid Azure Speech region."},400);
    response=await fetch("https://"+region+".api.cognitive.microsoft.com/sts/v1.0/issueToken",{method:"POST",headers:{"Ocp-Apim-Subscription-Key":value},signal:AbortSignal.timeout(12000)});
   }else if(name==="cloudflare_api_token"){
    const account=String(body.account_id||"").trim();
    if(!/^[a-f0-9]{32}$/i.test(account))return json({error:"Enter a valid Cloudflare Account ID."},400);
    response=await fetch("https://api.cloudflare.com/client/v4/accounts/"+account+"/tokens/verify",{headers:{Authorization:"Bearer "+value},signal:AbortSignal.timeout(12000)});
   }else if(name==="pexels_api_key"){
    response=await fetch("https://api.pexels.com/videos/popular?per_page=1",{headers:{Authorization:value},signal:AbortSignal.timeout(12000)});
   }else if(name==="pixabay_api_key"){
    response=await fetch("https://pixabay.com/api/?key="+encodeURIComponent(value)+"&q=creator&per_page=3",{signal:AbortSignal.timeout(12000)});
   }else if(name==="tavily_api_key"){
    response=await fetch("https://api.tavily.com/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({api_key:value,query:"connection test",max_results:1,search_depth:"basic"}),signal:AbortSignal.timeout(15000)});
   }else if(name==="serper_api_key"){
    response=await fetch("https://google.serper.dev/search",{method:"POST",headers:{"Content-Type":"application/json","X-API-KEY":value},body:JSON.stringify({q:"connection test",num:1}),signal:AbortSignal.timeout(15000)});
   }else if(name==="cloudinary_api_key"||name==="cloudinary_api_secret"){
    const cloud=String(body.cloud_name||"").trim(),apiKey=name==="cloudinary_api_key"?value:String(body.api_key||"").trim(),apiSecret=name==="cloudinary_api_secret"?value:String(body.api_secret||"").trim();
    if(!/^[A-Za-z0-9_-]{1,100}$/.test(cloud)||!apiKey||!apiSecret)return json({error:"Enter Cloudinary cloud name, API key and API secret."},400);
    const basic=btoa(apiKey+":"+apiSecret);
    response=await fetch("https://api.cloudinary.com/v1_1/"+cloud+"/resources/image?max_results=1",{headers:{Authorization:"Basic "+basic},signal:AbortSignal.timeout(12000)});
   }else if(name==="pollinations_api_key"){
    return json({ok:true,supported:false,message:"Pollinations has no quota-safe credential verification endpoint."});
   }else{
    return json({ok:true,supported:false,message:"This is a configuration field, not a testable API key."});
   }
   const connected=Boolean(response?.ok);
   return json({ok:true,supported:true,connected,status:response?.status||0});
  }
  if(action==="save"){
   const value=String(body.secret_value||"").trim();
   if(value.length<2||value.length>4096)return json({error:"Key length is invalid."},400);
   const saved=await rpc("save_video_pipeline_secret",{p_owner_id:ownerId,p_secret_name:name,p_secret_value:value});
   return json({ok:true,data:saved});
  }
  if(action==="delete"){
   const deleted=await rpc("delete_video_pipeline_secret",{p_owner_id:ownerId,p_secret_name:name});
   return json({ok:true,deleted:Boolean(deleted)});
  }
  if(action==="list"){
   const rows=await rpc("list_video_pipeline_secrets",{p_owner_id:ownerId});
   return json({ok:true,keys:Array.isArray(rows)?rows:[]});
  }
  return json({error:"Unsupported action."},400);
 }catch(error){
  console.error("Pipeline key manager failed:",String(error));
  return json({error:"Could not update secure service-key storage."},503);
 }
});