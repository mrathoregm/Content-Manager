/* Content Manager Core Intelligence v1
 * First-party intent router, workflow planner and persistent workspace memory.
 * External models remain tools; this module owns orchestration and user context.
 */
(() => {
  'use strict';
  const STYLE = `
  #cmBrain{margin:0 0 17px;border:1px solid #ffffff1c;border-radius:20px;background:linear-gradient(145deg,#121d34,#171b38 60%,#10323a);overflow:hidden;box-shadow:0 18px 42px #0003}
  #cmBrain .brainHead{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:16px 18px;border-bottom:1px solid #ffffff12}
  #cmBrain .brainIdentity{display:flex;align-items:center;gap:11px}
  #cmBrain .brainOrb{width:38px;height:38px;border-radius:13px;display:grid;place-items:center;background:linear-gradient(135deg,#58e5dc33,#9b7cff55);border:1px solid #9b7cff66;font-size:19px}
  #cmBrain h3{font:800 13px Manrope;margin:0}
  #cmBrain .brainSub{font-size:9px;color:#93a2c0;margin-top:4px}
  #cmBrain .brainState{font-size:9px;color:#58d6a3;white-space:nowrap}
  #cmBrain .brainBody{padding:14px 16px}
  #cmBrain .brainWelcome{font-size:11px;line-height:1.7;color:#c4cde3;margin:0 0 12px}
  #cmBrain .brainQuick{display:flex;flex-wrap:wrap;gap:7px;margin:0 0 12px}
  #cmBrain .brainQuick button{border:1px solid #ffffff1c;background:#ffffff09;color:#dce5fb;border-radius:20px;padding:7px 10px;font-size:9px}
  #cmBrain .brainLog{display:grid;gap:9px;max-height:300px;overflow:auto;margin:0 0 12px}
  #cmBrain .brainMsg{max-width:94%;padding:10px 12px;border-radius:13px;font-size:10px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}
  #cmBrain .brainMsg.user{justify-self:end;background:#6d62c633;border:1px solid #9b7cff55;color:#f1efff}
  #cmBrain .brainMsg.assistant{justify-self:start;background:#ffffff09;border:1px solid #ffffff12;color:#dce5fb}
  #cmBrain .brainMsg small{display:block;color:#8d9ab7;font-size:8px;margin-bottom:4px}
  #cmBrain .brainComposer{display:flex;gap:8px;align-items:flex-end}
  #cmBrain textarea{flex:1;min-height:44px;max-height:110px;resize:vertical;background:#080f20;border:1px solid #ffffff20;border-radius:12px;color:#fff;padding:11px;font:11px 'DM Sans',sans-serif;outline:none}
  #cmBrain textarea:focus{border-color:#58e5dc88}
  #cmBrain .brainSend{min-width:82px}
  #cmBrain .brainFoot{font-size:8px;color:#8190ae;margin-top:9px;line-height:1.5}
  #cmBrain .brainProgress{height:4px;background:#ffffff12;border-radius:8px;overflow:hidden;margin:10px 0 0;display:none}
  #cmBrain .brainProgress i{display:block;height:100%;width:30%;background:linear-gradient(90deg,#58e5dc,#9b7cff,#ff79b7);animation:cmBrainPulse 1.2s ease-in-out infinite alternate}
  @keyframes cmBrainPulse{from{transform:translateX(-15%)}to{transform:translateX(230%)}}
  @media(max-width:600px){#cmBrain .brainHead{padding:13px}#cmBrain .brainBody{padding:12px}#cmBrain .brainSend{min-width:65px;padding:10px}}
  `;
  const el = (id) => document.getElementById(id);
  const safe = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const nowLabel = () => new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  let busy = false, planning = false;
  let memory = {turns:[], creatorPreferences:{}, lastPlan:null, learnedNotes:[]};

  function mount(){
    if(el('cmBrain')) return;
    const overview=el('page-overview');
    const hero=overview?.querySelector('.hero');
    if(!hero) return;
    const style=document.createElement('style');style.textContent=STYLE;document.head.appendChild(style);
    const section=document.createElement('section');section.id='cmBrain';section.setAttribute('aria-label','Content Manager Core Intelligence');
    section.innerHTML=`
      <div class="brainHead">
        <div class="brainIdentity"><div class="brainOrb">✦</div><div><h3>Content Manager Intelligence</h3><div class="brainSub">VIDEO-ONLY MANAGER · SEQUENTIAL AI ROUTING · QUALITY CONTROL</div></div></div>
        <span class="brainState" id="cmBrainState">● Ready</span>
      </div>
      <div class="brainBody">
        <p class="brainWelcome">मैं केवल वीडियो प्रोडक्शन संभालता हूँ। आपका निर्देश समझकर AI एजेंट्स को प्राथमिकता के क्रम में काम दूँगा, हर जवाब की जाँच करूँगा, जरूरत पर एक बार सुधार करवाऊँगा और जवाब सही न हो तो अगले AI को दूँगा। मेरा फोकस वीडियो की originality, quality, copyright और monetization-readiness पर रहेगा।</p>
        <div class="brainQuick">
          <button type="button" data-brain-prompt="आज मेरे चैनल के लिए एक नया वीडियो आइडिया खोजो।">आज का आइडिया खोजो</button>
          <button type="button" data-brain-prompt="मेरे चैनल के लिए एक मजबूत वायरल-पोटेंशियल वीडियो बीज से फल तक तैयार करो। रिसर्च से क्वालिटी चेक तक पूरा काम करो।">पूरा वीडियो बनाओ</button>
          <button type="button" data-brain-prompt="हरियाणवी फैमिली कॉमेडी पर 5 मिनट का वीडियो तैयार करो।">5 मिनट का वीडियो</button>
          <button type="button" data-brain-prompt="मेरे पिछले काम और मेरी पसंद का सार बताओ।">मेरी पसंद याद है?</button>
        </div>
        <div class="brainLog" id="cmBrainLog" aria-live="polite"></div>
        <div class="brainComposer"><textarea id="cmBrainInput" rows="2" placeholder="जैसे: मेरे चैनल के लिए आज एक मजेदार हरियाणवी वीडियो बनाओ…"></textarea><button class="btn brainSend" id="cmBrainSend" type="button">Send ✦</button></div>
        <div class="brainProgress" id="cmBrainProgress"><i></i></div>
        <div class="brainFoot">Video Manager केवल वीडियो के काम पर केंद्रित है: Scout रिसर्च, Storysmith कहानी/स्क्रिप्ट, Studio प्रोडक्शन और Guardian quality/policy जाँच करेगा। Manager configured AI providers को क्रम से आजमाएगा; खराब या अधूरे जवाब पर एक bounded self-correction के बाद अगले provider को काम देगा। Web research जरूरत पर होगी; स्थायी knowledge archive नहीं बनाया जाएगा।</div>
      </div>`;
    hero.insertAdjacentElement('afterend',section);
    el('cmBrainSend').addEventListener('click',submit);
    el('cmBrainInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();submit();}});
    section.querySelectorAll('[data-brain-prompt]').forEach(b=>b.addEventListener('click',()=>{el('cmBrainInput').value=b.dataset.brainPrompt;submit();}));
    loadMemory();
  }

  function renderLog(){
    const box=el('cmBrainLog');if(!box)return;
    box.innerHTML=memory.turns.slice(-12).map(t=>'<div class="brainMsg '+(t.role==='user'?'user':'assistant')+'"><small>'+(t.role==='user'?'YOU':'CONTENT MANAGER')+' · '+safe(t.time||'')+'</small>'+safe(t.text)+'</div>').join('');
    box.scrollTop=box.scrollHeight;
  }
  function addTurn(role,text){
    memory.turns.push({role,text:String(text).slice(0,5000),time:nowLabel()});
    memory.turns=memory.turns.slice(-30);renderLog();persistMemory();
  }
  async function loadMemory(){
    try{
      if(!window.db && typeof db==='undefined')return;
      if(!window.user && typeof user==='undefined')return;
      const activeUser=typeof user!=='undefined'?user:window.user;if(!activeUser)return;
      const {data,error}=await db.from('creator_settings').select('preferences').eq('owner_id',activeUser.id).maybeSingle();
      if(error)throw error;
      const saved=data?.preferences?.core_intelligence;
      if(saved&&typeof saved==='object')memory={...memory,...saved,turns:Array.isArray(saved.turns)?saved.turns.slice(-30):[]};
      renderLog();
      if(!memory.turns.length)addTurn('assistant','मैं तैयार हूँ। आप जो काम बताएँगे, पहले उसका उद्देश्य समझकर फिर सही workflow चुनूँगा।');
    }catch(error){console.warn('Core Intelligence memory could not be loaded:',error.message||error);}
  }
  let persistTimer=null;
  function persistMemory(){
    clearTimeout(persistTimer);
    persistTimer=setTimeout(async()=>{
      try{
        const activeUser=typeof user!=='undefined'?user:window.user;if(!activeUser)return;
        const {data,error}=await db.from('creator_settings').select('preferences').eq('owner_id',activeUser.id).maybeSingle();
        if(error)throw error;
        const preferences={...(data?.preferences||{}),core_intelligence:{...memory,updatedAt:new Date().toISOString()}};
        const saved=await db.from('creator_settings').upsert({owner_id:activeUser.id,preferences});
        if(saved.error)throw saved.error;
      }catch(error){console.warn('Core Intelligence memory save failed:',error.message||error);}
    },500);
  }
  function classify(text){
    const s=text.toLowerCase();
    const makeVideo=/(वीडियो|video|रील|reel|short|एपिसोड|episode).*(बना|तैयार|create|make|बनाओ|करो)|(बना|तैयार|create|make).*(वीडियो|video|रील|reel|short)/i.test(s);
    const research=/(रिसर्च|research|ट्रेंड|trend|आज.*आइडिया|आइडिया खोज|idea खोज)/i.test(s);
    const script=/(स्क्रिप्ट|script|कहानी|story|डायलॉग|dialogue)/i.test(s);
    const idea=/(आइडिया|ideas|idea|विषय|topic)/i.test(s);
    const quality=/(जाँच|check|quality|सुधार|improve|गलती)/i.test(s);
    const category=/हरियाण|haryanvi/i.test(s)?'Haryanvi':/भक्ति|devotional|कृष्ण|राम/i.test(s)?'Devotional':/टेक|technology|tech|ai|एआई/i.test(s)?'Technology':/रोमांस|प्यार|love|romance/i.test(s)?'Romance':/कॉमेडी|comedy|मजेदार|funny|हँसी/i.test(s)?'Comedy':'Hindi creator content';
    const duration=(s.match(/(\d+)\s*(मिनट|minute|min)/i)||[])[1]||'5';
    return {makeVideo,research,script,idea,quality,category,duration};
  }
  function buildPlan(text,intent){
    const steps=[];
    if(intent.research||intent.makeVideo||intent.idea)steps.push({agent:'Scout',task:'विषय, दर्शक और उपलब्ध स्रोतों की जाँच'});
    if(intent.idea||intent.makeVideo)steps.push({agent:'Storysmith',task:'मौलिक concept, hook और कहानी'});
    if(intent.script||intent.makeVideo)steps.push({agent:'Storysmith',task:'Hindi narration, dialogue और captions'});
    if(intent.makeVideo)steps.push({agent:'Studio',task:'दृश्य, आवाज़ और production package'});
    if(intent.quality||intent.makeVideo)steps.push({agent:'Guardian',task:'तथ्य, भाषा, originality और quality check'});
    if(!steps.length)steps.push({agent:'Core Brain',task:'निर्देश समझना, संदर्भ देखना और अगला उचित कदम तय करना'});
    return {goal:text,category:intent.category,durationMinutes:Number(intent.duration),steps,approvalRequired:true,createdAt:new Date().toISOString()};
  }
  async function askCoreBrain(message){
    const context={learnedNotes:memory.learnedNotes.slice(-15),lastPlan:memory.lastPlan,recentTurns:memory.turns.slice(-8)};
    const {data,error}=await db.functions.invoke('creator-brain',{body:{
      message,
      memory:JSON.stringify(context).slice(0,4800),
      profile:String(el('niche')?.value||'Hindi creator for Indian audience').slice(0,1200)
    }});
    if(error)throw error;
    if(data?.error)throw new Error(data.error);
    return data;
  }
  async function submit(){
    if(busy||planning)return;
    const input=el('cmBrainInput'),text=input.value.trim();if(!text)return;
    const activeUser=typeof user!=='undefined'?user:window.user;
    if(!activeUser){addTurn('user',text);addTurn('assistant','पहले अपने Content Manager अकाउंट में sign in करें। उसके बाद मैं आपकी निजी memory और AI workflow इस्तेमाल कर सकूँगा।');return;}
    input.value='';addTurn('user',text);
    if(/हमेशा|आगे से|ध्यान रखना|मेरी पसंद|मुझे .* पसंद|I prefer|always/i.test(text)){
      memory.learnedNotes.push(text.slice(0,500));memory.learnedNotes=memory.learnedNotes.slice(-20);persistMemory();
    }
    const intent=classify(text);
    const asksMemory=/(मेरी पसंद|क्या याद|याद है|पिछला काम|मेरे बारे में)/i.test(text);
    if(asksMemory){
      const notes=memory.learnedNotes.slice(-5).join(' · ')||'अभी तक आपकी कोई अतिरिक्त creator preference दर्ज नहीं है।';
      addTurn('assistant','मेरी workspace memory में '+memory.turns.filter(t=>t.role==='user').length+' हाल के निर्देश उपलब्ध हैं। पिछली दर्ज पसंद: '+notes+'। आप जो नई शैली या नियम बताएँगे, उसे आगे के काम में संदर्भ के रूप में रखूँगा।');
      return;
    }
    planning=true;el('cmBrainState').textContent='● Thinking';
    let brain=null,plannerNote='';
    try{brain=await askCoreBrain(text);}catch(error){plannerNote='AI planner अभी उपलब्ध नहीं था, इसलिए मैंने अपने local intent rules से fallback plan बनाया।';console.warn('Core Brain planner fallback:',error.message||error);}
    const allowedActions=new Set(["trend_research","ideas","script","production_pack","quality_check","series_plan","copyright_review","meme_audio_research","revise_content"]);
    const remoteActions=Array.isArray(brain?.plan)?brain.plan.map(x=>x.action).filter(action=>allowedActions.has(action)):[];
    if(Array.isArray(brain?.memory_updates)&&brain.memory_updates.length){
      memory.learnedNotes=[...memory.learnedNotes,...brain.memory_updates.map(x=>String(x).slice(0,300))].slice(-20);
      persistMemory();
    }
    const localPlan=buildPlan(text,intent);
    const plan=brain?{
      goal:text,category:intent.category,durationMinutes:Number(intent.duration),
      summary:brain.summary,steps:brain.plan.map(x=>({agent:x.agent,task:x.reason+' · '+x.action})),
      approvalRequired:true,createdAt:new Date().toISOString()
    }:localPlan;
    memory.lastPlan=plan;
    const understood=brain?.response||('मैंने आपका उद्देश्य समझा: '+intent.category+' · लगभग '+intent.duration+' मिनट।');
    addTurn('assistant',understood+(plannerNote?'\n'+plannerNote:'')+(plan.steps.length?'\nमेरी योजना:\n'+plan.steps.map((s,i)=>(i+1)+'. '+s.agent+' — '+s.task).join('\n'):''));
    const actions=remoteActions.length?remoteActions:null;
    planning=false;el('cmBrainState').textContent='● Ready';
    if(!actions&&!intent.makeVideo&&!intent.research&&!intent.script&&!intent.idea&&!intent.quality){
      addTurn('assistant','मैंने आपका निर्देश समझ लिया। इस काम के लिए अभी कोई सुरक्षित executable agent action नहीं चुना गया, इसलिए बिना जरूरी टूल के नकली परिणाम नहीं बनाऊँगा।');
      return;
    }
    if(actions&&actions.length===0)return;
    await executePlan(text,intent,plan,actions);
  }
  async function executePlan(topic,intent,plan,plannedActions){
    busy=true;el('cmBrainSend').disabled=true;el('cmBrainState').textContent='● Working';el('cmBrainProgress').style.display='block';
    try{
      const actions=plannedActions?.length?plannedActions.slice(0,5):[];
      if(!actions.length){
        if(intent.makeVideo)actions.push('trend_research','ideas','script','production_pack','quality_check');
        else if(intent.research&&intent.idea)actions.push('trend_research','ideas');
        else if(intent.research)actions.push('trend_research');
        else if(intent.script)actions.push('script');
        else if(intent.idea)actions.push('ideas');
        else if(intent.quality)actions.push('quality_check');
      }
      const outputs=[];
      let needsAttention=false, finalQualityVerdict=null;
      const parseGuardianReport=value=>{try{const fence=String.fromCharCode(96).repeat(3);const cleaned=String(value||"").trim().replace(new RegExp("^"+fence+"(?:json)?\\s*","i"),"").replace(new RegExp("\\s*"+fence+"$"),"");return JSON.parse(cleaned)}catch(_){return null}};
      for(let i=0;i<actions.length;i++){
        const action=actions[i];
        el('cmBrainState').textContent='● '+(i+1)+'/'+actions.length+' '+action.replace('_',' ');
        const priorContext=outputs.slice(-3).map(item=>item.action+': '+String(item.result?.output||'').slice(0,2200)).join('\n');
        const stepTopic=(topic+'\nCreator Brain plan: '+JSON.stringify(plan)+'\nPrevious workflow output: '+priorContext).slice(0,9000);
        const result=await runCreatorAI(action,stepTopic);
        if(!result)throw new Error('The '+action+' step did not return a successful result. Check the existing AI agent output and retry.');
        outputs.push({action,result});
        addTurn('assistant',labelAction(action)+' · Provider: '+String(result.provider||'configured AI')+' · Model: '+String(result.model||'not reported')+' · Tried: '+(Array.isArray(result.providers_tried)?result.providers_tried.join(' → '):String(result.provider||'one provider')));
        const raw=typeof result.output==='string'?result.output:JSON.stringify(result.output||result);
        if(action==='quality_check'){
          const report=parseGuardianReport(raw);
          if(report){
            finalQualityVerdict=String(report.verdict||'UNKNOWN').toUpperCase();
            addTurn('assistant','Guardian verdict: '+finalQualityVerdict+'\n'+String(report.summary||'')+(Array.isArray(report.issues)?'\n'+report.issues.map(x=>'• '+String(x.issue||'')+' → '+String(x.fix||'')).join('\n'):''));
            if(finalQualityVerdict!=='PASS'&&finalQualityVerdict!=='REVISE'&&finalQualityVerdict!=='AVOID'){
              needsAttention=true;
              addTurn('assistant','Guardian का verdict पढ़ा नहीं जा सका। मैं इसे PASS नहीं मानूँगा; मानव समीक्षा जरूरी है।');
              break;
            }
            if(finalQualityVerdict==='REVISE'&&!String(report.revision_brief||'').trim()){
              needsAttention=true;
              addTurn('assistant','Guardian ने सुधार माँगा है, लेकिन स्पष्ट revision brief नहीं दिया। मैंने अनुमान से बदलाव नहीं किया; मानव समीक्षा जरूरी है।');
              break;
            }
            if(finalQualityVerdict==='AVOID'){
              needsAttention=true;
              addTurn('assistant','यह draft safety, rights या policy के कारण रोक दिया गया है। इसे publish नहीं किया जाएगा; पहले मानव समीक्षा जरूरी है।');
              break;
            }
            if(finalQualityVerdict==='REVISE'&&String(report.revision_brief||'').trim()){
              addTurn('assistant','Guardian ने सुधार योग्य कमियाँ पकड़ी हैं। मैं एक सीमित automatic revision कर रहा हूँ और फिर दोबारा जाँचूँगा।');
              const repairContext=(topic+'\nPREVIOUS AGENT OUTPUTS:\n'+outputs.slice(-3).map(x=>x.action+': '+String(x.result?.output||'').slice(0,2200)).join('\n')+'\nGUARDIAN REVISION BRIEF:\n'+String(report.revision_brief)+'\nISSUES:\n'+JSON.stringify(report.issues||[])).slice(0,9500);
              const lastDraftOutput=outputs.filter(x=>!['trend_research','quality_check'].includes(x.action)).slice(-1)[0];
              const preferredFallback=lastDraftOutput?.result?.provider;
              let repaired=await runCreatorAI('revise_content',repairContext,preferredFallback?[preferredFallback]:[]);
              if(!repaired&&preferredFallback){
                addTurn('assistant','अगले configured AI से सुधार नहीं हो सका; अब उपलब्ध provider chain को दोबारा मौका दे रहा हूँ।');
                repaired=await runCreatorAI('revise_content',repairContext);
              }
              if(!repaired){
                needsAttention=true;
                addTurn('assistant','स्वतः सुधार पूरा नहीं हो सका। पुराना draft सुरक्षित है; इसे अधूरा मानकर मानव समीक्षा के लिए रोक दिया है।');
                break;
              }
              outputs.push({action:'revise_content',result:repaired});
              const revisedText=typeof repaired.output==='string'?repaired.output:JSON.stringify(repaired.output||repaired);
              addTurn('assistant','Self-correction editor ने एक revision तैयार किया।\n'+revisedText.slice(0,2200));
              const recheck=await runCreatorAI('quality_check',(repairContext+'\nREVISED DRAFT:\n'+revisedText).slice(0,9500));
              if(!recheck){
                needsAttention=true;
                addTurn('assistant','Revision के बाद Guardian की दोबारा जाँच नहीं हो सकी। इसे approved नहीं माना जाएगा।');
                break;
              }
              outputs.push({action:'quality_check_recheck',result:recheck});
              const recheckText=typeof recheck.output==='string'?recheck.output:JSON.stringify(recheck.output||recheck);
              const finalReport=parseGuardianReport(recheckText);
              finalQualityVerdict=String(finalReport?.verdict||'UNKNOWN').toUpperCase();
              addTurn('assistant','दूसरी Guardian जाँच: '+finalQualityVerdict+'\n'+String(finalReport?.summary||recheckText).slice(0,1500));
              if(finalQualityVerdict!=='PASS'){
                needsAttention=true;
                addTurn('assistant','एक automatic सुधार और दोबारा जाँच के बाद भी कुछ बातें बाकी हैं। मैंने आगे का काम रोक दिया है; अब तुम्हारी समीक्षा चाहिए।');
                break;
              }
            }
          }else{
            needsAttention=true;
            addTurn('assistant','Guardian का quality report valid JSON में नहीं मिला। इसे PASS नहीं माना जाएगा; कृपया review करें।\\n'+raw.slice(0,1600));
            break;
          }
        }
      }
      if(needsAttention){
        memory.lastPlan={...plan,status:'needs_attention',completedAt:new Date().toISOString(),completedActions:outputs.map(x=>x.action),qualityVerdict:finalQualityVerdict};
        addTurn('assistant','Workflow अधूरा रखा गया है। कोई public publishing नहीं हुई। पहले बची हुई quality/safety समस्या की समीक्षा करें।');
      }else{
        memory.lastPlan={...plan,status:'completed',completedAt:new Date().toISOString(),completedActions:outputs.map(x=>x.action),qualityVerdict:finalQualityVerdict};
        if(outputs.some(x=>x.action==='production_pack'))memory.learnedNotes.push('वीडियो workflow चुना: '+intent.category+', '+intent.duration+' मिनट।');
        addTurn('assistant',outputs.some(x=>x.action==='production_pack')?'प्रारंभिक AI workflow पूरा हुआ। यह production package और Guardian review है; वास्तविक MP4 render और publish अलग चरण हैं। वीडियो को सार्वजनिक करने से पहले तुम्हारा approval जरूरी रहेगा।':'आपका अनुरोधित चरण पूरा हुआ। परिणाम ऊपर दिए हैं।');
      }
    }catch(error){
      memory.lastPlan={...plan,status:'needs_attention',error:String(error.message||error)};
      addTurn('assistant','यहाँ काम रुक गया: '+String(error.message||error)+'। मैंने इसे अधूरा चिह्नित किया है; बिना सफल परिणाम के आगे का चरण नहीं चलाऊँगा।');
    }finally{
      busy=false;el('cmBrainSend').disabled=false;el('cmBrainState').textContent='● Ready';el('cmBrainProgress').style.display='none';persistMemory();
    }
  }
  function labelAction(action){return ({trend_research:'Scout रिसर्च',ideas:'Storysmith आइडिया',script:'स्क्रिप्ट',production_pack:'Studio production pack',quality_check:'Guardian जाँच',revise_content:'स्वतः सुधार'})[action]||action;}

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  if(typeof db!=='undefined'&&db?.auth){
    db.auth.getSession().then(({data})=>{if(data?.session?.user)setTimeout(loadMemory,0);});
    db.auth.onAuthStateChange((event,session)=>{if(session?.user)setTimeout(loadMemory,0);});
  }
  window.addEventListener('cm:user-ready',loadMemory);
})();
