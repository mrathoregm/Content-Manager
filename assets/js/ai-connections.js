/* AI Connections Hub — sequential, test-gated provider onboarding.
 * API secrets are never collected in the browser or stored in workspace tables.
 */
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
  `;
  const $ = id => document.getElementById(id);
  let state = { gemini: { status: 'not_tested', model: null, testedAt: null }, updatedAt: null };
  let busy = false;

  function currentUser(){ try { return typeof user !== 'undefined' ? user : window.user || null; } catch (_) { return window.user || null; } }
  function currentDb(){ try { return typeof db !== 'undefined' ? db : window.db || null; } catch (_) { return window.db || null; } }
  function render(){
    const root=$(rootId); if(!root)return;
    const ok=state.gemini?.status==='connected';
    root.innerHTML=`
      <div id="cmConnections">
        <div class="connHero"><div class="eyebrow">ONE REQUIREMENT AT A TIME</div><h2>${ok?'पहला AI कनेक्शन सफल है':'पहला कनेक्शन: Gemini API'}</h2><p>${ok?'Gemini का live request सफल रहा। Creator Brain अब अगले provider की तैयारी दिखा सकता है।':'अभी हम सिर्फ Gemini जोड़ेंगे। इसे सफलतापूर्वक टेस्ट किए बिना कोई दूसरी API नहीं माँगी जाएगी।'}</p></div>
        <div class="connCard">
          <div class="connTop"><div class="connTitle"><div class="connIcon">✦</div><div><h3>Google Gemini</h3><div class="connMeta">Primary reasoning provider · Creator Brain</div></div></div><span class="connStatus ${ok?'ok':'warn'}">${ok?'✓ Tested & connected':'● Awaiting verification'}</span></div>
          <div class="connSteps">
            <div class="connStep"><span class="connNum">1</span><div><b>Google AI Studio खोलें</b><p>अपने Google account से sign in करके Gemini API key बनाएँ।</p></div></div>
            <div class="connStep"><span class="connNum">2</span><div><b>Key को Supabase में सुरक्षित जोड़ें</b><p>Project Settings → Edge Functions → Secrets में नाम <b>GEMINI_API_KEY</b> और value में अपनी key डालें। Key को Content Manager के form या ChatGPT chat में paste न करें।</p></div></div>
            <div class="connStep"><span class="connNum">3</span><div><b>यहाँ वापस आकर live test चलाएँ</b><p>Test button Creator Brain को authenticated request भेजेगा। सफलता तभी दिखेगी जब backend Gemini से वास्तविक जवाब प्राप्त करेगा।</p></div></div>
          </div>
          <div class="connActions">
            <button class="btn" id="cmGetGemini" type="button">Open Google AI Studio ↗</button>
            <button class="btn secondary" id="cmOpenSecrets" type="button">Open Supabase Secrets ↗</button>
            <button class="btn ghost" id="cmTestGemini" type="button" ${busy?'disabled':''}>${busy?'Testing…':'Test Gemini connection'}</button>
          </div>
          <div class="connNote">सुरक्षा: API key browser, local storage, chat history या creator_settings table में save नहीं होती। इस project में Supabase secret-management API उपलब्ध नहीं है, इसलिए secret एक बार Supabase dashboard में जोड़ना होगा।</div>
          ${state.gemini?.testedAt?`<div class="connNote">Last test: ${new Date(state.gemini.testedAt).toLocaleString()}</div>`:''}
          <div id="cmGeminiResult" class="connResult" style="display:none"></div>
        </div>
        ${ok?`<div class="connCard"><div class="connTop"><div><h3>Web Search: Tavily</h3><div class="connMeta">General web research · Keyless fallback integrated</div></div><span class="connStatus ok">Code added · Live test pending</span></div><p class="connNote">Trend Research में Tavily का general web search जोड़ा गया है। अभी यह rate-limited keyless mode से कोशिश करेगा और Google News RSS fallback रखेगा। जरूरत पड़ने पर अगला optional setup TAVILY_API_KEY होगा। Tavily की official free tier में 1,000 credits/month और no-card signup बताया गया है; पहले keyless test करेंगे।</p></div>`:`<div class="connNext">अगला चरण अभी locked है। Gemini live test सफल होने के बाद Trend Research में Tavily web search का परीक्षण करेंगे। अभी दूसरी API key जोड़ने की जरूरत नहीं है।</div>`}
      </div>`;
    $('cmGetGemini').onclick=()=>window.open('https://aistudio.google.com/app/apikey','_blank','noopener');
    $('cmOpenSecrets').onclick=()=>window.open('https://supabase.com/dashboard/project/'+PROJECT+'/settings/functions','_blank','noopener');
    $('cmTestGemini').onclick=testGemini;
  }
  async function load(){
    const client=currentDb(),u=currentUser();if(!client||!u)return;
    try{
      const {data,error}=await client.from('creator_settings').select('preferences').eq('owner_id',u.id).maybeSingle();
      if(error)throw error;
      const saved=data?.preferences?.api_connections;
      if(saved&&typeof saved==='object')state={...state,...saved};
    }catch(e){console.warn('Could not load API connection checklist:',e);}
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
    const result=$('cmGeminiResult');result.style.display='block';result.className='connResult';result.textContent='Gemini से सुरक्षित server-side test चल रहा है…';
    try{
      const {data,error}=await client.functions.invoke('creator-brain',{body:{
        message:'Connection health check. Reply briefly in Hindi and return an empty plan. Do not execute any creator action.',
        memory:'{}',profile:'Content Manager connection verification'
      }});
      if(error)throw error;
      if(data?.error)throw new Error(data.error);
      if(data?.provider!=='gemini')throw new Error('Backend returned a response, but provider was '+String(data?.provider||'unknown')+'. Gemini is not yet verified.');
      state.gemini={status:'connected',model:data.model||'Gemini',testedAt:new Date().toISOString()};
      await persist();
      render();
      const successResult=$('cmGeminiResult');successResult.style.display='block';successResult.className='connResult ok';successResult.textContent='✓ Gemini live test successful. Model: '+state.gemini.model+'. Creator Brain ने authenticated request पर वास्तविक provider response प्राप्त किया।';
    }catch(e){
      const message=String(e?.message||e);
      state.gemini={status:'not_tested',model:null,testedAt:new Date().toISOString(),lastError:message.slice(0,500)};
      try{await persist();}catch(saveError){console.warn('Could not persist test status:',saveError);}
      result.className='connResult bad';
      result.textContent=message.includes('missing_keys')||message.toLowerCase().includes('no ai provider')||message.toLowerCase().includes('could not reach a configured')
        ?'Gemini key अभी Supabase Edge Function Secrets में उपलब्ध नहीं मिली। कृपया GEMINI_API_KEY नाम और सही value जाँचें, फिर इसी बटन से दोबारा test करें।\n\nतकनीकी विवरण: '+message
        :'Test सफल नहीं हुआ। Gemini अभी connected नहीं माना जाएगा।\n\nतकनीकी विवरण: '+message;
    }finally{busy=false;const button=$('cmTestGemini');if(button){button.disabled=false;button.textContent='Test Gemini connection';}}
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
