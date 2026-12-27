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
  #cmBrain .workflowControls{display:flex;align-items:center;justify-content:space-between;gap:10px;margin:0 0 13px}
  #cmBrain .workflowStages{display:grid;gap:9px;margin:0 0 14px}
  #cmBrain .workflowStage{border:1px solid #ffffff16;border-radius:13px;background:#ffffff06;padding:12px}
  #cmBrain .workflowStageHead{display:flex;align-items:center;justify-content:space-between;gap:10px}
  #cmBrain .workflowStage b{font-size:10px}
  #cmBrain .workflowStage small{display:block;color:#93a2c0;font-size:9px;margin-top:4px;line-height:1.5}
  #cmBrain .workflowStageDetails{display:none;margin-top:10px;padding-top:10px;border-top:1px solid #ffffff14;white-space:pre-wrap;overflow-wrap:anywhere;color:#cbd5eb;font-size:9px;line-height:1.6;max-height:260px;overflow:auto}
  #cmBrain .workflowStage.open .workflowStageDetails{display:block}
  #cmBrain .workflowActions{display:flex;gap:7px;flex-wrap:wrap;margin-top:10px}
  #cmBrain .workflowButton{border:1px solid #ffffff20;border-radius:9px;background:#18233b;color:#e8edff;padding:7px 10px;font-size:9px;font-weight:700}
  #cmBrain .workflowButton.primary{background:linear-gradient(110deg,#58e5dc,#9b7cff);color:#07101b;border:0}
  #cmBrain .brainLog{display:grid;gap:9px;max-height:300px;overflow:auto;margin:0 0 12px}
  #cmBrain .brainMsg{max-width:94%;padding:10px 12px;border-radius:13px;font-size:10px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere}
  #cmBrain .brainMsg.user{justify-self:end;background:#6d62c633;border:1px solid #9b7cff55;color:#f1efff}
  #cmBrain .brainMsg.assistant{justify-self:start;background:#ffffff09;border:1px solid #ffffff12;color:#dce5fb}
  #cmBrain .brainMsg small{display:block;color:#8d9ab7;font-size:8px;margin-bottom:4px}
  #cmBrain .brainComposer{display:flex;gap:8px;align-items:flex-end}
  #cmBrain textarea{flex:1;min-height:44px;max-height:110px;resize:vertical;background:#080f20;border:1px solid #ffffff20;border-radius:12px;color:#fff;padding:11px;font:11px 'DM Sans',sans-serif;outline:none}
  #cmBrain textarea:focus{border-color:#58e5dc88}
  #cmBrain .brainSend{min-width:82px}
  #cmBrain .brainProgress{height:4px;background:#ffffff12;border-radius:8px;overflow:hidden;margin:10px 0 0;display:none}
  #cmBrain .brainProgress i{display:block;height:100%;width:30%;background:linear-gradient(90deg,#58e5dc,#9b7cff,#ff79b7);animation:cmBrainPulse 1.2s ease-in-out infinite alternate}
  @keyframes cmBrainPulse{from{transform:translateX(-15%)}to{transform:translateX(230%)}}
  @media(max-width:600px){#cmBrain .brainHead{padding:13px}#cmBrain .brainBody{padding:12px}#cmBrain .brainSend{min-width:65px;padding:10px}}
  `;
  const el = (id) => document.getElementById(id);
  const safe = (value) => String(value ?? '').replace(/[&<>"']/g, ch => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));
  const nowLabel = () => new Date().toLocaleTimeString([], {hour:'2-digit',minute:'2-digit'});
  let busy = false, planning = false, autoMode = false, approvalQueue = [], activeApproval = null;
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
        <div class="brainIdentity"><div class="brainOrb">✦</div><div><h3>Production Workflow</h3><div class="brainSub">AI-POWERED CONTENT PIPELINE</div></div></div>
        <span class="brainState" id="cmBrainState">● Ready</span>
      </div>
      <div class="brainBody">
        <div class="workflowControls"><span class="brainSub" id="cmWorkflowMode">Manual review</span><button class="workflowButton" id="cmWorkflowAuto" type="button">Automatic: OFF</button></div>
        <div class="workflowStages" id="cmWorkflowStages"><div class="connEmpty">Your workflow stages will appear here when a task starts.</div></div>
        <div class="brainLog" id="cmBrainLog" aria-live="polite"></div>
        <div class="brainComposer"><textarea id="cmBrainInput" rows="2" placeholder="Describe the content you want to create…"></textarea><button class="btn brainSend" id="cmBrainSend" type="button">Create</button></div>
        <div class="brainProgress" id="cmBrainProgress"><i></i></div>
      </div>`;
    hero.insertAdjacentElement('afterend',section);
    el('cmBrainSend').addEventListener('click',submit);
    el('cmBrainInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();submit();}});
    el('cmWorkflowAuto').addEventListener('click',toggleAutoMode);
    renderWorkflow();
    installStageObserver();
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
      autoMode=Boolean(memory.autoMode);
      renderLog();renderWorkflow();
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
  function renderWorkflow(){
    const box=el('cmWorkflowStages');if(!box)return;
    const runs=Array.isArray(memory.stageRuns)?memory.stageRuns.slice(-8):[];
    box.innerHTML=runs.length?runs.map((run,index)=>'<div class="workflowStage" data-stage-index="'+index+'"><div class="workflowStageHead"><div><b>'+safe(run.label||run.action)+'</b><small>'+safe(run.status||'Completed')+' · '+safe(run.provider||'Provider unavailable')+' · '+safe(run.model||'Model not reported')+'</small></div><button class="workflowButton" type="button" data-stage-view="'+index+'">AI</button></div><div class="workflowStageDetails">'+safe(run.task||'')+'\n\nProvider attempts: '+safe((run.providers_tried||[]).join(' → ')||run.provider||'Not reported')+'\n\n'+safe(run.output||'No output returned.')+'</div>'+(run.waiting?'<div class="workflowActions"><button class="workflowButton primary" type="button" data-stage-approve="'+index+'">Approve & Continue</button></div>':'')+'</div>').join(''):'<div class="connEmpty">Your workflow stages will appear here when a task starts.</div>';
    const auto=el('cmWorkflowAuto');if(auto)auto.textContent='Automatic: '+(autoMode?'ON':'OFF');
    const mode=el('cmWorkflowMode');if(mode)mode.textContent=autoMode?'Automatic execution':'Manual stage approval';
    box.querySelectorAll('[data-stage-view]').forEach(button=>button.onclick=()=>button.closest('.workflowStage')?.classList.toggle('open'));
    box.querySelectorAll('[data-stage-approve]').forEach(button=>button.onclick=approveCurrentStage);
  }
  function activateNextApproval(){
    if(activeApproval||!approvalQueue.length)return;
    activeApproval=approvalQueue.shift();
    activeApproval.run.waiting=true;
    activeApproval.run.status='Awaiting approval';
    renderWorkflow();
  }
  async function recordStage(action,topic,result){
    if(!Array.isArray(memory.stageRuns))memory.stageRuns=[];
    const run={action,label:labelAction(action),task:String(topic||'').slice(0,2200),provider:String(result.provider||'configured AI'),model:String(result.model||'not reported'),providers_tried:Array.isArray(result.providers_tried)?result.providers_tried:[],output:typeof result.output==='string'?result.output:JSON.stringify(result.output||result),status:autoMode?'Completed':'Queued for approval',waiting:false};
    memory.stageRuns.push(run);memory.stageRuns=memory.stageRuns.slice(-8);persistMemory();renderWorkflow();
    if(autoMode)return;
    await new Promise(resolve=>{approvalQueue.push({run,resolve});activateNextApproval();});
    run.waiting=false;run.status=autoMode?'Auto-approved':'Approved';persistMemory();renderWorkflow();
  }
  function installStageObserver(){
    const original=window.runCreatorAI;
    if(typeof original!=='function'||original.__cmObserved)return;\n    window.cmRunCreatorAI=original;
    const wrapped=async function(action,topic,excludeProviders=[]){
      const result=await original(action,topic,excludeProviders);
      if(result)await recordStage(action,topic,result);
      return result;
    };
    wrapped.__cmObserved=true;window.runCreatorAI=wrapped;
  }
  function toggleAutoMode(){
    autoMode=!autoMode;memory.autoMode=autoMode;
    if(autoMode){
      if(activeApproval){const current=activeApproval;activeApproval=null;current.run.waiting=false;current.run.status='Auto-approved';current.resolve();}
      while(approvalQueue.length){const item=approvalQueue.shift();item.run.waiting=false;item.run.status='Auto-approved';item.resolve();}
    }else activateNextApproval();
    persistMemory();renderWorkflow();
  }
  function approveCurrentStage(){
    if(!activeApproval)return;
    const current=activeApproval;activeApproval=null;current.run.waiting=false;current.run.status='Approved';current.resolve();
    persistMemory();renderWorkflow();activateNextApproval();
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
    if(intent.research||intent.makeVideo||intent.idea)steps.push({agent:'Scout',task:'Research topic, audience and available sources'});
    if(intent.idea||intent.makeVideo)steps.push({agent:'Storysmith',task:'Develop an original concept, hook and story'});
    if(intent.script||intent.makeVideo)steps.push({agent:'Storysmith',task:'Create narration, dialogue and captions'});
    if(intent.makeVideo)steps.push({agent:'Studio',task:'Prepare visuals, voice and production package'});
    if(intent.quality||intent.makeVideo)steps.push({agent:'Guardian',task:'Check facts, language, originality and quality'});
    if(!steps.length)steps.push({agent:'Core Brain',task:'Understand the request, review context and select the next action'});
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
    if(!activeUser){addTurn('user',text);addTurn('assistant','Sign in to your Content Manager account first. Then I can use your private workspace memory and AI workflow.');return;}
    input.value='';addTurn('user',text);
    if(/हमेशा|आगे से|ध्यान रखना|मेरी पसंद|मुझे .* पसंद|I prefer|always/i.test(text)){
      memory.learnedNotes.push(text.slice(0,500));memory.learnedNotes=memory.learnedNotes.slice(-20);persistMemory();
    }
    const intent=classify(text);
    const asksMemory=/(मेरी पसंद|क्या याद|याद है|पिछला काम|मेरे बारे में)/i.test(text);
    if(asksMemory){
      const notes=memory.learnedNotes.slice(-5).join(' · ')||'No additional creator preferences have been saved yet.';
      addTurn('assistant','Your workspace memory contains '+memory.turns.filter(t=>t.role==='user').length+' recent user instructions. Last saved preferences: '+notes+' . Any new style or rules you provide will be used as context for future work.');
      return;
    }
    planning=true;el('cmBrainState').textContent='● Thinking';
    let brain=null,plannerNote='';
    try{brain=await askCoreBrain(text);}catch(error){plannerNote='The AI planner was unavailable, so I created a fallback plan using local intent rules.';console.warn('Core Brain planner fallback:',error.message||error);}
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
    const understood=brain?.response||('I understood your goal: '+intent.category+' · approximately '+intent.duration+' minutes.');
    addTurn('assistant',understood+(plannerNote?'\n'+plannerNote:'')+(plan.steps.length?'\nPlan:\n'+plan.steps.map((s,i)=>(i+1)+'. '+s.agent+' — '+s.task).join('\n'):''));
    const actions=remoteActions.length?remoteActions:null;
    planning=false;el('cmBrainState').textContent='● Ready';
    if(!actions&&!intent.makeVideo&&!intent.research&&!intent.script&&!intent.idea&&!intent.quality){
      addTurn('assistant','I understood your instruction. No safe executable agent action was selected for this task, so I will not fabricate a result without the required tool.');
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
      memory.stageRuns=[];renderWorkflow();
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
              addTurn('assistant','The Guardian verdict could not be read. I will not treat it as PASS; human review is required.');
              break;
            }
            if(finalQualityVerdict==='REVISE'&&!String(report.revision_brief||'').trim()){
              needsAttention=true;
              addTurn('assistant','Guardian requested a revision but did not provide a clear revision brief. I did not make assumptions; human review is required.');
              break;
            }
            if(finalQualityVerdict==='AVOID'){
              needsAttention=true;
              addTurn('assistant','This draft is blocked for safety, rights or policy reasons. It will not be published until it receives human review.');
              break;
            }
            if(finalQualityVerdict==='REVISE'&&String(report.revision_brief||'').trim()){
              addTurn('assistant','Guardian found issues that can be revised. I am preparing one limited automatic revision and will run the checks again.');
              const repairContext=(topic+'\nPREVIOUS AGENT OUTPUTS:\n'+outputs.slice(-3).map(x=>x.action+': '+String(x.result?.output||'').slice(0,2200)).join('\n')+'\nGUARDIAN REVISION BRIEF:\n'+String(report.revision_brief)+'\nISSUES:\n'+JSON.stringify(report.issues||[])).slice(0,9500);
              const lastDraftOutput=outputs.filter(x=>!['trend_research','quality_check'].includes(x.action)).slice(-1)[0];
              const preferredFallback=lastDraftOutput?.result?.provider;
              let repaired=await runCreatorAI('revise_content',repairContext,preferredFallback?[preferredFallback]:[]);
              if(!repaired&&preferredFallback){
                addTurn('assistant','The next configured AI could not complete the revision. I am retrying the available provider chain.');
                repaired=await runCreatorAI('revise_content',repairContext);
              }
              if(!repaired){
                needsAttention=true;
                addTurn('assistant','Automatic revision could not be completed. The previous draft is preserved and this task is paused for human review.');
                break;
              }
              outputs.push({action:'revise_content',result:repaired});
              const revisedText=typeof repaired.output==='string'?repaired.output:JSON.stringify(repaired.output||repaired);
              addTurn('assistant','The self-correction editor prepared a revision.\n'+revisedText.slice(0,2200));
              const recheck=await runCreatorAI('quality_check',(repairContext+'\nREVISED DRAFT:\n'+revisedText).slice(0,9500));
              if(!recheck){
                needsAttention=true;
                addTurn('assistant','Guardian could not recheck the revision. It will not be marked as approved.');
                break;
              }
              outputs.push({action:'quality_check_recheck',result:recheck});
              const recheckText=typeof recheck.output==='string'?recheck.output:JSON.stringify(recheck.output||recheck);
              const finalReport=parseGuardianReport(recheckText);
              finalQualityVerdict=String(finalReport?.verdict||'UNKNOWN').toUpperCase();
              addTurn('assistant','Second Guardian review: '+finalQualityVerdict+'\n'+String(finalReport?.summary||recheckText).slice(0,1500));
              if(finalQualityVerdict!=='PASS'){
                needsAttention=true;
                addTurn('assistant','Some issues remain after one automatic revision and recheck. I have paused the workflow for your review.');
                break;
              }
            }
          }else{
            needsAttention=true;
            addTurn('assistant','The Guardian quality report was not valid JSON. It will not be treated as PASS; please review it.\\n'+raw.slice(0,1600));
            break;
          }
        }
      }
      if(needsAttention){
        memory.lastPlan={...plan,status:'needs_attention',completedAt:new Date().toISOString(),completedActions:outputs.map(x=>x.action),qualityVerdict:finalQualityVerdict};
        addTurn('assistant','The workflow remains incomplete. Nothing was published publicly. Review the remaining quality or safety issue first.');
      }else{
        memory.lastPlan={...plan,status:'completed',completedAt:new Date().toISOString(),completedActions:outputs.map(x=>x.action),qualityVerdict:finalQualityVerdict};
        if(outputs.some(x=>x.action==='production_pack'))memory.learnedNotes.push('Video workflow selected: '+intent.category+', '+intent.duration+' minutes.');
        addTurn('assistant',outputs.some(x=>x.action==='production_pack')?'The initial AI workflow is complete. This includes the production package and Guardian review; MP4 rendering and publishing are separate stages. Your approval is required before anything is published.':'The requested stage is complete. The result is shown above.');
      }
    }catch(error){
      memory.lastPlan={...plan,status:'needs_attention',error:String(error.message||error)};
      addTurn('assistant','The workflow stopped here: '+String(error.message||error)+'. I marked this task as incomplete. The next stage will not run without a successful result.');
    }finally{
      busy=false;el('cmBrainSend').disabled=false;el('cmBrainState').textContent='● Ready';el('cmBrainProgress').style.display='none';renderWorkflow();persistMemory();
    }
  }
  function labelAction(action){return ({trend_research:'Trend & Source Research',ideas:'Idea Generation',meme_audio_research:'Meme & Audio Research',script:'Script Development',production_pack:'Production Planning',quality_check:'Quality & Rights Review',copyright_review:'Copyright Review',revise_content:'Content Revision'})[action]||action;}

  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
  if(typeof db!=='undefined'&&db?.auth){
    db.auth.getSession().then(({data})=>{if(data?.session?.user)setTimeout(loadMemory,0);});
    db.auth.onAuthStateChange((event,session)=>{if(session?.user)setTimeout(loadMemory,0);});
  }
  window.addEventListener('cm:user-ready',loadMemory);
})();
