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
  @media(max-width:520px){#cmConnections .connFormGrid{grid-template-columns:1fr}#cmConnections .connFormGrid .wide{grid-column:auto}}
  `;
  const $ = id => document.getElementById(id);
  let state = { manager: { status: 'not_tested', provider: null, model: null, testedAt: null }, gemini: { status: 'not_tested', model: null, testedAt: null }, updatedAt: null };
  let busy = false;
  let savingProvider = false;
  let providerConfigs = [];
  const FREE_MODELS={gemini:['gemini-3.8-flash','gemini-3.6-flash','gemini-3.5-flash-lite','gemini-3.1-flash-lite'],groq:['openai/gpt-oss-120b','qwen/qwen3.8-27b','openai/gpt-oss-20b'],openrouter:['openrouter/free','nvidia/nemotron-3.5-super-vl:free','google/gemma-4-26b-a4b-it:free']};
  const escapeHtml = value => String(value??'').replace(/[&<>"]/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[ch]));

  function currentUser(){ try { return typeof user !== 'undefined' ? user : window.user || null; } catch (_) { return window.user || null; } }
  function currentDb(){ try { return typeof db !== 'undefined' ? db : window.db || null; } catch (_) { return window.db || null; } }
  function render(){
    const root=$(rootId); if(!root)return;
    const ok=state.manager?.status==='connected'||state.gemini?.status==='connected';
    const activeProvider=state.manager?.provider||'not tested';
    root.innerHTML=`
      <div id="cmConnections">
        <div class="connHero"><div class="eyebrow">VIDEO MANAGER · PROVIDER ORCHESTRATION</div><h2>${ok?'AI Manager Queue is verified':'पहले सभी AI Providers जोड़ें'}</h2><p>${ok?'Manager ने configured provider से वास्तविक जवाब प्राप्त किया।':'अभी कोई test न चलाएँ। पहले सभी AI providers की keys जोड़ें और priority तय करें; फिर एक साथ Manager Queue test करेंगे।'}</p></div>
        <div class="connCard">
          <div class="connTop"><div class="connTitle"><div class="connIcon">✦</div><div><h3>Sequential AI Manager</h3><div class="connMeta">First provider → validate → one repair → next provider</div></div></div><span class="connStatus ${ok?'ok':'warn'}">${ok?'✓ Verified':'● Setup pending'}</span></div>
          <p class="connNote">हर video task पहले priority list के पहले configured AI को जाएगा। जवाब की structure जाँची जाएगी; खराब/अधूरा हो तो उसी AI से एक सुधार होगा। फिर भी सही न हो तो अगला configured AI वही task संभालेगा। Manager provider, model और tried order दर्ज करेगा।</p>
          <div class="connSteps">
            <div class="connStep"><span class="connNum">1</span><div><b>यहीं API key जोड़ें</b><p>नीचे provider चुनकर API key डालें। Save दबाते ही key encrypted Supabase Vault में सुरक्षित होगी।</p></div></div>
            <div class="connStep"><span class="connNum">2</span><div><b>एक या अधिक AI Providers जोड़ें</b><p>Gemini, Groq और OpenRouter के free API providers को इसी पेज से जोड़ सकते हैं।</p></div></div>
            <div class="connStep"><span class="connNum">3</span><div><b>Priority चुनें</b><p>हर provider के लिए priority number दें। 1 सबसे पहले चलेगा; समान priority पर सुरक्षित सूची का क्रम लागू होगा।</p></div></div>
          </div>
          <div class="connActions">
            
            <button class="btn ghost" id="cmTestGemini" type="button" ${busy?'disabled':''}>${busy?'Testing…':'Test Manager Queue (बाद में)'}</button>
          </div>
          <div class="connNote">Last verified provider: ${ok?activeProvider:'—'}${state.manager?.model?' · '+state.manager.model:''}${state.manager?.testedAt?' · '+new Date(state.manager.testedAt).toLocaleString():''}</div>
          <div id="cmGeminiResult" class="connResult" style="display:none"></div>
        </div>
        
        <div class="connCard" id="cmProviderManagerCard">
          <div class="connTop"><div><h3>अपने AI Providers यहीं जोड़ें</h3><div class="connMeta">Secure in-app setup · encrypted Supabase Vault storage</div></div><span class="connStatus ok">No test / no quota used</span></div>
          <div class="connNote">API key सिर्फ Save करते समय सुरक्षित server endpoint को भेजी जाती है। Browser storage, creator profile और सामान्य database table में key नहीं रखी जाती। बाद में key दोबारा दिखाई नहीं जाएगी; बदलने के लिए नई key save करें।</div>
          <div class="connFormGrid">
            <label>AI Provider<select id="cmProviderSelect" class="connInput">
              <option value="gemini">Google Gemini · Free tier</option><option value="groq">Groq · Free plan</option><option value="openrouter">OpenRouter · Free models</option>
            </select></label>
            <label>Priority (1 = first)<input id="cmProviderPriority" class="connInput" type="number" min="1" max="99" value="${Math.max(1,providerConfigs.length+1)}"></label>
            <label class="wide">API Key<input id="cmProviderKey" class="connInput" type="password" autocomplete="new-password" placeholder="Paste provider API key here"></label>
            <label class="wide">Model IDs <span class="connOptional">(एक लाइन में एक मॉडल; ऊपर से नीचे fallback order)</span><textarea id="cmProviderModel" class="connInput" rows="5" autocomplete="off" placeholder="पहले मॉडल से शुरुआत होगी; failure/limit पर अगला मॉडल चलेगा।"></textarea><small class="connOptional">नीचे दिए गए मॉडल IDs में से चुनकर एक-एक लाइन में डालें।</small></label>
          </div>
          <div class="connActions"><button class="btn primary" id="cmSaveProvider" type="button" ${savingProvider?'disabled':''}>${savingProvider?'Saving securely…':'Save API Key Securely'}</button></div>
          <div id="cmProviderSaveResult" class="connResult" style="display:none"></div>
          <div class="connNote"><b>Saved providers</b> — keys are masked. Use priority numbers to choose the order.</div>
          <div id="cmProviderList" class="connProviderList">${renderProviderList()}</div>
        </div>
<div class="connCard"><div class="connTop"><div><h3>Provider support</h3><div class="connMeta">Managed securely inside this app</div></div><span class="connStatus ok">3 free providers</span></div><p class="connNote">फिलहाल free API access वाले Gemini, Groq और OpenRouter उपलब्ध हैं। OpenAI, DeepSeek और Mistral API शामिल नहीं हैं क्योंकि इनके API इस्तेमाल के लिए भुगतान/बिलिंग चाहिए। हर saved provider encrypted Supabase Vault से runtime पर पढ़ा जाएगा। API keys की plaintext copy app database या browser storage में नहीं रखी जाती।</p></div>
        <div class="connCard"><div class="connTop"><div><h3>Web Research</h3><div class="connMeta">Separate from AI providers</div></div><span class="connStatus ok">Keyless search fallback in code</span></div><p class="connNote">Tavily keyless mode और Google News RSS source leads के रूप में इस्तेमाल होते हैं। ये AI agents नहीं हैं और social-platform trend rankings का प्रमाण नहीं हैं। जरूरत पड़ने पर TAVILY_API_KEY अलग server-side secret के रूप में जोड़ी जा सकती है। Web research हर task पर जरूरत के अनुसार होगी; permanent knowledge archive नहीं बनाया जाएगा।</p></div>
      </div>`;
    const saveButton=$('cmSaveProvider'); if(saveButton)saveButton.onclick=saveProvider;
    const providerSelect=$('cmProviderSelect'); if(providerSelect)providerSelect.onchange=updateProviderFields;
    updateProviderFields();
    document.querySelectorAll('[data-delete-provider]').forEach(button=>button.onclick=()=>deleteProvider(button.dataset.deleteProvider));
    $('cmTestGemini').onclick=testGemini;
  }

  function renderProviderList(){
    if(!providerConfigs.length)return '<div class="connEmpty">अभी कोई API key सेव नहीं है। ऊपर से पहला provider जोड़ें।</div>';
    return providerConfigs.map(item=>{let models=[];try{models=JSON.parse(item.model||'[]');}catch(_){models=[item.model].filter(Boolean);}if(!Array.isArray(models))models=[String(models)];return '<div class="connProviderRow"><div><b>'+escapeHtml(item.provider_id.toUpperCase())+' · Priority '+escapeHtml(item.priority)+'</b><small>'+escapeHtml(models.join(' → ')||'Default model')+' · '+escapeHtml(item.masked_key||'••••')+' · Encrypted in Vault</small></div><button type="button" class="connDelete" data-delete-provider="'+escapeHtml(item.provider_id)+'">Remove</button></div>';}).join('');
  }
  function updateProviderFields(){
    const provider=$('cmProviderSelect')?.value;
    const model=$('cmProviderModel');
    if(model){model.value=FREE_MODELS[provider].join('\n');model.placeholder='One model ID per line; first = highest priority';}
  }
  async function providerRequest(body){
    const client=currentDb(),u=currentUser();if(!client||!u)throw new Error('पहले Content Manager में sign in करें।');
    const {data,error}=await client.functions.invoke('manage-video-ai-keys',{body});
    if(error)throw error;
    if(data?.error)throw new Error(data.error);
    return data?.data;
  }
  async function refreshProviderConfigs(){
    const data=await providerRequest({action:'list'});
    providerConfigs=Array.isArray(data)?data:[];
  }
  async function saveProvider(){
    if(savingProvider)return;
    const provider=$('cmProviderSelect')?.value;
    const key=$('cmProviderKey')?.value?.trim()||'';
    const modelLines=($('cmProviderModel')?.value||'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
    const model=JSON.stringify([...new Set(modelLines)]);
    const priority=Number($('cmProviderPriority')?.value||providerConfigs.length+1);
    if(!key){const r=$('cmProviderSaveResult');r.style.display='block';r.className='connResult bad';r.textContent='पहले API key डालें।';return;}
    if(!modelLines.length){const r=$('cmProviderSaveResult');r.style.display='block';r.className='connResult bad';r.textContent='कम-से-कम एक Model ID डालें।';return;}
    if(!Number.isInteger(priority)||priority<1||priority>99){const r=$('cmProviderSaveResult');r.style.display='block';r.className='connResult bad';r.textContent='Priority 1 से 99 के बीच रखें।';return;}
    savingProvider=true;render();
    const status=$('cmProviderSaveResult');status.style.display='block';status.textContent='API key encrypted Vault में सुरक्षित की जा रही है…';
    try{
      const saved=await providerRequest({action:'save',provider_id:provider,api_key:key,model,priority});
      $('cmProviderKey').value='';
      await refreshProviderConfigs();render();
      const message=$('cmProviderSaveResult');message.style.display='block';message.className='connResult ok';message.textContent='✓ '+String(saved?.provider_id||provider).toUpperCase()+' API key सुरक्षित सेव हो गई। कोई AI request या quota test नहीं चला।';
    }catch(error){
      const message=$('cmProviderSaveResult');message.style.display='block';message.className='connResult bad';message.textContent='Save नहीं हो पाया: '+String(error?.message||error);
    }finally{savingProvider=false;const button=$('cmSaveProvider');if(button){button.disabled=false;button.textContent='Save API Key Securely';}}
  }
  async function deleteProvider(provider){
    if(!window.confirm(provider.toUpperCase()+' की saved API key हटानी है?'))return;
    try{await providerRequest({action:'delete',provider_id:provider});await refreshProviderConfigs();render();}
    catch(error){const result=$('cmProviderSaveResult');result.style.display='block';result.className='connResult bad';result.textContent='Remove नहीं हो पाया: '+String(error?.message||error);}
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
    if(!client||!u){out.style.display='block';out.className='connResult bad';out.textContent='पहले Content Manager में sign in करें।';return;}
    busy=true;render();
    const result=$('cmGeminiResult');result.style.display='block';result.className='connResult';result.textContent='AI Manager का authenticated queue test चल रहा है…';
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
      const successResult=$('cmGeminiResult');successResult.style.display='block';successResult.className='connResult ok';successResult.textContent='✓ AI Manager live test successful. Provider: '+state.manager.provider+' · Model: '+state.manager.model+' · Tried: '+(state.manager.providers_tried||[]).join(' → ')+'. Authenticated provider response received.';
    }catch(e){
      const message=String(e?.message||e);
      state.manager={status:'not_tested',provider:null,model:null,testedAt:new Date().toISOString(),lastError:message.slice(0,500)};
      try{await persist();}catch(saveError){console.warn('Could not persist test status:',saveError);}
      result.className='connResult bad';
      result.textContent=message.includes('missing_keys')||message.toLowerCase().includes('no ai provider')||message.toLowerCase().includes('could not reach a configured')
        ?'कोई saved AI provider उपलब्ध नहीं मिला। पहले इसी पेज पर API key सेव करें; फिर बाद में Manager Queue test करें।\n\nतकनीकी विवरण: '+message
        :'Test सफल नहीं हुआ। Gemini अभी connected नहीं माना जाएगा।\n\nतकनीकी विवरण: '+message;
    }finally{busy=false;const button=$('cmTestGemini');if(button){button.disabled=false;button.textContent='Test Manager Queue';}}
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
