/* AI Connections Hub — sequential provider onboarding. Keys are sent only to the authenticated Edge Function and stored encrypted in Supabase Vault. */
(() => {
  'use strict';
  const rootId = 'cmConnectionsRoot';
  const PROJECT = 'qwcxqplvfnvgiljhnpqr';
  const STYLE = `
  #cmConnections{display:grid;gap:14px}
  #cmConnections .connHero{padding:20px;border:1px solid #ffffff18;border-radius:20px;background:linear-gradient(120deg,#182548,#242044 58%,#12343b)}
  #cmConnections .connHero h2{font:800 17px Manrope;margin:0 0 7px}
  #cmConnections .connHero p{font-size:11px;line-height:1.7;color:#bdc8e2;margin:0}
  #cmConnections .connCard{padding:18px;border:1px solid #ffffff18;border-radius:18px;background:linear-gradient(145deg,#151f36,#101729)}
  #cmConnections .connTop{display:flex;justify-content:space-between;align-items:center;gap:12px}
  #cmConnections .connTitle{display:flex;align-items:center;gap:11px}
  #cmConnections .connIcon{width:40px;height:40px;border-radius:13px;background:#9b7cff25;display:grid;place-items:center;font-size:18px}
  #cmConnections h3{font:800 13px Manrope;margin:0}
  #cmConnections .connMeta{font-size:9px;color:#8f9dbb;margin-top:4px}
  #cmConnections .connStatus{font-size:9px;padding:6px 9px;border-radius:20px;background:#ffffff0d;color:#b8c5df;white-space:nowrap}
  #cmConnections .connStatus.ok{color:#58d6a3;background:#58d6a31a}
  #cmConnections .connStatus.warn{color:#ffc078;background:#ffc07818}
  #cmConnections .connSteps{display:grid;gap:9px;margin:15px 0}
  #cmConnections .connStep{display:flex;gap:10px;align-items:flex-start;padding:11px;border:1px solid #ffffff12;border-radius:12px;background:#ffffff05}
  #cmConnections .connNum{width:22px;height:22px;flex:0 0 22px;border-radius:50%;display:grid;place-items:center;background:#8b7cff25;color:#c9c0ff;font-size:10px;font-weight:800}
  #cmConnections .connStep b{font-size:10px;display:block;margin:1px 0 4px}
  #cmConnections .connStep p{font-size:9px;line-height:1.6;color:#9aa8c5;margin:0}
  #cmConnections .connActions{display:flex;gap:8px;flex-wrap:wrap;margin-top:13px}
  #cmConnections .connNote{font-size:9px;line-height:1.65;color:#8f9dbb;margin-top:12px}
  #cmConnections .connResult{font-size:10px;line-height:1.6;padding:11px;border-radius:12px;background:#ffffff08;margin-top:12px;white-space:pre-wrap}
  #cmConnections .connResult.ok{border:1px solid #58d6a344;color:#a8f0d2}
  #cmConnections .connResult.bad{border:1px solid #ff9c7844;color:#ffc2a8}
  #cmConnections .connNext{padding:16px;border:1px dashed #ffffff25;border-radius:16px;color:#8795b2;font-size:10px;line-height:1.6}

  #cmConnections .connFormGrid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}
  #cmConnections .connFormGrid label{display:grid;gap:6px;font-size:10px;color:#cbd5eb}
  #cmConnections .connFormGrid .wide{grid-column:1/-1}
  #cmConnections .connOptional{color:#91a0be;font-weight:400}
  #cmConnections .connInput{width:100%;min-width:0;box-sizing:border-box;border:1px solid #ffffff20;border-radius:10px;background:#0b1222;color:#eef3ff;padding:11px 12px;font:12px inherit;outline:none}
  #cmConnections .connInput:focus{border-color:#9b8cff}
  #cmConnections .connProviderList{display:grid;gap:8px;margin-top:10px}
  #cmConnections .connProviderRow{display:flex;align-items:center;justify-content:space-between;gap:10px;padding:11px;border:1px solid #ffffff14;border-radius:12px;background:#ffffff05}
  #cmConnections .connProviderRow b{display:block;font-size:11px}
  #cmConnections .connProviderRow small{display:block;font-size:9px;color:#94a2bf;margin-top:4px;overflow-wrap:anywhere}
  #cmConnections .connDelete{border:1px solid #ff9c7844;border-radius:9px;background:#ff9c7810;color:#ffc2a8;padding:7px 9px;font-size:9px}
  #cmConnections .connEmpty{font-size:10px;color:#91a0be;padding:12px;border:1px dashed #ffffff20;border-radius:10px}
  #cmConnections .connCapabilities{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:9px;margin:14px 0}
  #cmConnections .connCapabilities>div{padding:12px;border:1px solid #ffffff14;border-radius:12px;background:#ffffff05}
  #cmConnections .connCapabilities b{display:block;font-size:10px;margin-bottom:6px;color:#e8edff}
  #cmConnections .connCapabilities small{display:block;color:#91a0be;font-size:9px;line-height:1.55;margin-top:4px}
  @media(max-width:520px){#cmConnections .connCapabilities{grid-template-columns:1fr}}
  @media(max-width:520px){#cmConnections .connFormGrid{grid-template-columns:1fr}#cmConnections .connFormGrid .wide{grid-column:auto}}
  `;
  const $ = id => document.getElementById(id);
  let state = { manager: { status: 'not_tested', provider: null, model: null, testedAt: null }, gemini: { status: 'not_tested', model: null, testedAt: null }, updatedAt: null };
  let busy = false;
  let savingProvider = false;
  let providerConfigs = [];
  const FREE_MODELS={gemini:['gemini-3.8-flash','gemini-3.6-flash','gemini-3.5-flash-lite','gemini-3.1-flash-lite'],groq:['openai/gpt-oss-120b','qwen/qwen3.8-27b','openai/gpt-oss-20b','llama-3.3-70b-versatile'],openrouter:['openrouter/free','deepseek/deepseek-r1:free','qwen/qwen-2.5-72b-instruct:free','meta-llama/llama-3.3-70b-instruct:free','nvidia/nemotron-3.5-super-vl:free','google/gemma-4-26b-a4b-it:free']};
  const SERVICE_SECRETS=[
    ['tavily_api_key','Tavily Search API Key','password','Web research · optional search enhancement'],
    ['serper_api_key','Serper API Key','password','Web research · optional Google results fallback'],
    ['cloudflare_account_id','Cloudflare Account ID','text','Image generation · required with Workers AI token'],
    ['cloudflare_api_token','Cloudflare Workers AI Token','password','Image generation · optional free-allocation FLUX'],
    ['azure_speech_key','Azure Speech Key','password','Voice generation · optional fallback'],
    ['azure_speech_region','Azure Speech Region','text','Voice generation · required with Speech key'],
    ['pexels_api_key','Pexels API Key','password','Stock video · worker integration'],
    ['pixabay_api_key','Pixabay API Key','password','Stock video · worker integration'],
    ['cloudinary_cloud_name','Cloudinary Cloud Name','text','Preview storage · optional'],
    ['cloudinary_api_key','Cloudinary API Key','password','Preview storage · optional'],
    ['cloudinary_api_secret','Cloudinary API Secret','password','Preview storage · optional']
  ];
  let serviceSecrets=[];
  const escapeHtml = value => String(value??'').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));

  function currentUser(){ try { return typeof user !== 'undefined' ? user : window.user || null; } catch (_) { return window.user || null; } }
  function currentDb(){ try { return typeof db !== 'undefined' ? db : window.db || null; } catch (_) { return window.db || null; } }
  function render(){
    const root=$(rootId); if(!root)return;
    const ok=state.manager?.status==='connected'||state.gemini?.status==='connected';
    const activeProvider=state.manager?.provider||'not tested';
    root.innerHTML=`
      <div id="cmConnections">
        <div class="connHero"><h2>AI Provider Connections</h2><p>Connect your free AI providers and manage model preferences securely.</p></div>
        <div class="connCard" id="cmProviderManagerCard">
          <div class="connTop"><div><h3>Text Generation Providers</h3><div class="connMeta">Gemini · Groq · OpenRouter · Automatic fallback</div></div><span class="connStatus ok">No test / no quota used</span></div>
          <div class="connNote">API keys are encrypted in Supabase Vault. They are never stored in browser storage or exposed in the client. Saved keys are masked and cannot be viewed again.</div>
          <div class="connFormGrid">
            <label>AI Provider<select id="cmProviderSelect" class="connInput">
              <option value="gemini">Google Gemini · Free tier</option><option value="groq">Groq · Free plan</option><option value="openrouter">OpenRouter · Free models</option>
            </select></label>
            <label>Priority (1 = first)<input id="cmProviderPriority" class="connInput" type="number" min="1" max="99" value="${Math.max(1,providerConfigs.length+1)}"></label>
            <label class="wide">API Key<input id="cmProviderKey" class="connInput" type="password" autocomplete="new-password" placeholder="Paste provider API key here"></label>
            <label class="wide">Model IDs <span class="connOptional">(one model ID per line; listed order is fallback order)</span><textarea id="cmProviderModel" class="connInput" rows="5" autocomplete="off" placeholder="The first model runs first; the next model is tried if it fails or is unavailable."></textarea><small class="connOptional">Suggested model IDs are prefilled. Keep the order you want to use.</small></label>
          </div>
          <div class="connActions"><button class="btn primary" id="cmSaveProvider" type="button" ${savingProvider?'disabled':''}>${savingProvider?'Saving securely…':'Save API Key Securely'}</button><button class="btn secondary" id="cmTestGemini" type="button" ${busy?'disabled':''}>Test AI Connections</button></div>
          <div id="cmProviderSaveResult" class="connResult" style="display:none"></div>
          <div class="connNote"><b>Connected providers</b> · Set priority 1 for the primary provider, then add backup providers.</div>
          <div id="cmProviderList" class="connProviderList">${renderProviderList()}</div>
        </div>

        <div class="connCard" id="cmServiceConnections">
          <div class="connTop"><div><h3>Connect Other AI Services</h3><div class="connMeta">Image · Video · Voice · Research</div></div><span class="connStatus">Secure credentials</span></div>
          <p class="connNote">Add credentials for optional generation and research services. Keys are stored in Supabase Vault and are never exposed in browser storage. Saving a key does not run a generation request.</p>
          <div class="connCapabilities">
            <div><b>Image generation</b><small>Cloudflare FLUX.1-schnell · Active worker option</small><small>Pollinations · not wired into the active worker</small></div>
            <div><b>Stock video & preview storage</b><small>Pexels / Pixabay · optional stock-video sources</small><small>Cloudinary · optional hosted preview; free credits are limited</small></div>
            <div><b>Voice generation</b><small>Puter TTS · OpenAI, ElevenLabs and AWS Polly options in Voiceover Studio</small><small>Azure Speech · Worker fallback · Edge TTS / gTTS need no key</small><small>Kokoro WASM · Integration pending</small></div>
            <div><b>Web research</b><small>Tavily and Serper · Optional API credentials</small><small>Keyless research fallback remains available</small></div>
          </div>
          <div class="connFormGrid">
            ${SERVICE_SECRETS.map(item=>'<label>'+escapeHtml(item[1])+'<input class="connInput" id="cmSecret-'+item[0]+'" type="'+item[2]+'" autocomplete="off" placeholder="'+(item[2]==='password'?'Paste key here':'Enter value')+'"><small class="connOptional">'+escapeHtml(item[3])+'</small><button class="btn secondary" type="button" data-save-service="'+item[0]+'">Save securely</button></label>').join('')}
          </div>
          <div class="connNote">Only add keys for services used by the active worker. Cloudflare FLUX requires explicit free-allocation confirmation. Azure is an optional voice fallback; Edge TTS and gTTS need no key. Pexels/Pixabay provide stock-video assets, not AI-generated video. Cloudinary is optional and consumes its free-plan credits. Pollinations and Hugging Face automatic adapters are not active, so no key is requested for them.</div>
          <div id="cmServiceResult" class="connResult" style="display:none"></div>
          <div class="connNote"><b>Saved service credentials</b></div><div id="cmServiceList" class="connProviderList">${renderServiceList()}</div>
        </div>
      </div>`;
    const saveButton=$('cmSaveProvider'); if(saveButton)saveButton.onclick=saveProvider;
    const testButton=$('cmTestGemini'); if(testButton)testButton.onclick=testGemini;
    document.querySelectorAll('[data-save-service]').forEach(button=>button.onclick=()=>saveServiceSecret(button.dataset.saveService,button));
    document.querySelectorAll('[data-remove-service]').forEach(button=>button.onclick=()=>removeServiceSecret(button.dataset.removeService));
    const providerSelect=$('cmProviderSelect'); if(providerSelect)providerSelect.onchange=updateProviderFields;
    updateProviderFields();
    document.querySelectorAll('[data-delete-provider]').forEach(button=>button.onclick=()=>deleteProvider(button.dataset.deleteProvider));
  }

  function renderServiceList(){
    if(!serviceSecrets.length)return '<div class="connEmpty">No additional service credentials saved yet.</div>';
    return serviceSecrets.map(item=>{
      const label=SERVICE_SECRETS.find(x=>x[0]===item.secret_name)?.[1]||item.secret_name;
      return '<div class="connProviderRow"><div><b>'+escapeHtml(label)+'</b><small>'+escapeHtml(item.masked_key||'Saved securely')+'</small></div><button type="button" class="connDelete" data-remove-service="'+escapeHtml(item.secret_name)+'">Remove</button></div>';
    }).join('');
  }
  function renderProviderList(){
    if(!providerConfigs.length)return '<div class="connEmpty">No providers connected yet. Add your first provider above.</div>';
    return providerConfigs.map(item=>{let models=[];try{models=JSON.parse(item.model||'[]');}catch(_){models=[item.model].filter(Boolean);}if(!Array.isArray(models))models=[String(models)];return '<div class="connProviderRow"><div><b>'+escapeHtml(item.provider_id.toUpperCase())+' · Priority '+escapeHtml(item.priority)+'</b><small>'+escapeHtml(models.join(' → ')||'Default model')+' · '+escapeHtml(item.masked_key||'••••')+' · Encrypted in Vault</small></div><button type="button" class="connDelete" data-delete-provider="'+escapeHtml(item.provider_id)+'">Remove</button></div>';}).join('');
  }
  function updateProviderFields(){
    const provider=$('cmProviderSelect')?.value;
    const model=$('cmProviderModel');
    if(model){model.value=FREE_MODELS[provider].join('\n');model.placeholder='One model ID per line; first = highest priority';}
  }
  async function serviceRequest(body){
    const client=currentDb(),u=currentUser();if(!client||!u)throw new Error('Sign in to your workspace first.');
    const {data,error}=await client.functions.invoke('manage-video-pipeline-secrets',{body});
    if(error)throw error;if(data?.error)throw new Error(data.error);return data;
  }
  async function refreshServiceSecrets(){
    const data=await serviceRequest({action:'list'});serviceSecrets=Array.isArray(data.keys)?data.keys:[];
    const box=$('cmServiceList');if(!box)return;
    if(!serviceSecrets.length){box.innerHTML='<div class="connEmpty">No additional service credentials saved yet.</div>';return;}
    box.innerHTML=serviceSecrets.map(item=>{
      const label=SERVICE_SECRETS.find(x=>x[0]===item.secret_name)?.[1]||item.secret_name;
      return '<div class="connProviderRow"><div><b>'+escapeHtml(label)+'</b><small>'+escapeHtml(item.masked_key||'Saved securely')+'</small></div><button type="button" class="connDelete" data-remove-service="'+escapeHtml(item.secret_name)+'">Remove</button></div>';
    }).join('');
    box.querySelectorAll('[data-remove-service]').forEach(button=>button.onclick=()=>removeServiceSecret(button.dataset.removeService));
  }
  async function saveServiceSecret(name,button){
    const input=$('cmSecret-'+name),value=input?.value?.trim()||'',result=$('cmServiceResult');
    if(!value){result.style.display='block';result.className='connResult bad';result.textContent='Enter a value first.';return;}
    button.disabled=true;button.textContent='Saving…';
    try{await serviceRequest({action:'save',secret_name:name,secret_value:value});input.value='';result.style.display='block';result.className='connResult ok';result.textContent='Saved '+name+' securely. No provider generation was triggered.';await refreshServiceSecrets();}
    catch(error){result.style.display='block';result.className='connResult bad';result.textContent='Save failed: '+String(error?.message||error);}
    finally{button.disabled=false;button.textContent='Save securely';}
  }
  async function removeServiceSecret(name){
    if(!window.confirm('Remove '+name+' from secure storage?'))return;
    const result=$('cmServiceResult');
    try{await serviceRequest({action:'delete',secret_name:name});result.style.display='block';result.className='connResult ok';result.textContent='Removed '+name+' from secure storage.';await refreshServiceSecrets();}
    catch(error){result.style.display='block';result.className='connResult bad';result.textContent='Remove failed: '+String(error?.message||error);}
  }
  async function providerRequest(body){
    const client=currentDb(),u=currentUser();if(!client||!u)throw new Error('Sign in to your workspace first.');
    const {data,error}=await client.functions.invoke('manage-video-ai-keys',{body});
    if(error)throw error;
    if(data?.error)throw new Error(data.error);
    return data?.data;
  }
  async function refreshProviderConfigs(){
    const data=await providerRequest({action:'list'});
    providerConfigs=Array.isArray(data)?data.filter(item=>['gemini','groq','openrouter'].includes(String(item.provider_id||'').toLowerCase())):[];
  }
  async function saveProvider(){
    if(savingProvider)return;
    const provider=$('cmProviderSelect')?.value;
    const key=$('cmProviderKey')?.value?.trim()||'';
    const modelLines=($('cmProviderModel')?.value||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const model=JSON.stringify([...new Set(modelLines)]);
    const priority=Number($('cmProviderPriority')?.value||providerConfigs.length+1);
    if(!key){const r=$('cmProviderSaveResult');r.style.display='block';r.className='connResult bad';r.textContent='Enter an API key first.';return;}
    if(!modelLines.length){const r=$('cmProviderSaveResult');r.style.display='block';r.className='connResult bad';r.textContent='Enter at least one model ID.';return;}
    if(!Number.isInteger(priority)||priority<1||priority>99){const r=$('cmProviderSaveResult');r.style.display='block';r.className='connResult bad';r.textContent='Priority must be an integer between 1 and 99.';return;}
    savingProvider=true;render();
    const status=$('cmProviderSaveResult');status.style.display='block';status.textContent='Encrypting and securely storing the API key…';
    try{
      const saved=await providerRequest({action:'save',provider_id:provider,api_key:key,model,priority});
      $('cmProviderKey').value='';
      await refreshProviderConfigs();render();
      const message=$('cmProviderSaveResult');message.style.display='block';message.className='connResult ok';message.textContent='✓ '+String(saved?.provider_id||provider).toUpperCase()+' API key saved securely. No generation request or quota test was used.';
    }catch(error){
      const message=$('cmProviderSaveResult');message.style.display='block';message.className='connResult bad';message.textContent='Save failed: '+String(error?.message||error);
    }finally{savingProvider=false;const button=$('cmSaveProvider');if(button){button.disabled=false;button.textContent='Save API Key Securely';}}
  }
  async function deleteProvider(provider){
    if(!window.confirm(provider.toUpperCase()+' saved API key? Remove it?'))return;
    try{await providerRequest({action:'delete',provider_id:provider});await refreshProviderConfigs();render();}
    catch(error){const result=$('cmProviderSaveResult');result.style.display='block';result.className='connResult bad';result.textContent='Removal failed: '+String(error?.message||error);}
  }

  async function load(){
    const client=currentDb(),u=currentUser();if(!client||!u)return;
    try{
      const {data,error}=await client.from('creator_settings').select('preferences').eq('owner_id',u.id).maybeSingle();
      if(error)throw error;
      const saved=data?.preferences?.api_connections;
      if(saved&&typeof saved==='object')state={...state,...saved};
    }catch(e){console.warn('Could not load API connection checklist:',e);}
    try{await refreshProviderConfigs();}catch(e){console.warn("Could not load saved AI provider list:",e);}
    try{await refreshServiceSecrets();}catch(e){console.warn('Could not load saved service credentials:',e);}
    render();
  }
  async function persist(){
    const client=currentDb(),u=currentUser();if(!client||!u)return;
    const {data,error}=await client.from('creator_settings').select('preferences').eq('owner_id',u.id).maybeSingle();
    if(error)throw error;
    const preferences={...(data?.preferences||{}),api_connections:{...state,updatedAt:new Date().toISOString()}};
    const result=await client.from('creator_settings').upsert({owner_id:u.id,preferences});
    if(result.error)throw result.error;
  }
  async function testGemini(){
    if(busy)return;
    const client=currentDb(),u=currentUser();
    const out=$('cmGeminiResult');
    if(!client||!u){out.style.display='block';out.className='connResult bad';out.textContent='Sign in to your Content Manager workspace first.';return;}
    busy=true;render();
    const result=$('cmGeminiResult');result.style.display='block';result.className='connResult';result.textContent='Testing the configured provider chain…';
    try{
      const {data,error}=await client.functions.invoke('creator-brain',{body:{
        message:'Connection health check. Reply briefly in Hindi and return an empty plan. Do not execute any creator action.',
        memory:'{}',profile:'Content Manager connection verification'
      }});
      if(error)throw error;
      if(data?.error)throw new Error(data.error);
      if(!data?.provider)throw new Error('Manager returned a response without provider metadata.');
      state.manager={status:'connected',provider:data.provider,model:data.model||'AI model',providers_tried:Array.isArray(data.providers_tried)?data.providers_tried:[],testedAt:new Date().toISOString()};
      await persist();
      render();
      const successResult=$('cmGeminiResult');successResult.style.display='block';successResult.className='connResult ok';successResult.textContent='✓ Connection test successful. Provider: '+state.manager.provider+' · Model: '+state.manager.model+' · Tried: '+(state.manager.providers_tried||[]).join(' → ')+'. Authenticated provider response received.';
    }catch(e){
      const message=String(e?.message||e);
      state.manager={status:'not_tested',provider:null,model:null,testedAt:new Date().toISOString(),lastError:message.slice(0,500)};
      try{await persist();}catch(saveError){console.warn('Could not persist test status:',saveError);}
      result.className='connResult bad';
      result.textContent=message.includes('missing_keys')||message.toLowerCase().includes('no ai provider')||message.toLowerCase().includes('could not reach a configured')
        ?'No saved AI provider is available. Add a provider API key and run the test again.\n\nDetails: '+message
        :'Connection test failed. The provider is not marked as verified.\n\nTechnical details: '+message;
    }finally{busy=false;const button=$('cmTestGemini');if(button){button.disabled=false;button.textContent='Test AI Connections';}}
  }
  function mount(){
    const root=$(rootId);if(!root)return;
    if(!document.getElementById('cmConnectionsStyle')){const style=document.createElement('style');style.id='cmConnectionsStyle';style.textContent=STYLE;document.head.appendChild(style);}
    render();load();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  document.addEventListener('click',e=>{if(e.target.closest('[data-page="connections"]'))setTimeout(load,50);});
  window.addEventListener('cm:user-ready',load);
  try{const client=currentDb();if(client?.auth)client.auth.onAuthStateChange((event,session)=>{if(session?.user)setTimeout(load,0);});}catch(_){}
})();
