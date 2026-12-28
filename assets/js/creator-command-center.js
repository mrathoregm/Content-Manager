/* Creator Command Center — five-step pipeline and unified API vault. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const dbClient=()=>{try{return typeof db!=='undefined'?db:window.db||null}catch(_){return window.db||null}};
 const activeUser=()=>{try{return typeof user!=='undefined'?user:window.user||null}catch(_){return window.user||null}};
 const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const STEPS=[
  {title:'Trend Search & Topic Discovery',short:'Trend Search',action:'trend_research',color:'#06B6D4',hint:'Current topics, sources and audience signals'},
  {title:'Script · Edit & Preview',short:'Script',action:'script',color:'#F43F5E',hint:'Review, edit and approve before media work'},
  {title:'Visuals & Photo Generation',short:'Visuals',action:'production_pack',color:'#8B5CF6',hint:'Storyboard, scene prompts and image direction'},
  {title:'Audio & Voice Generation',short:'Audio',action:'meme_audio_research',color:'#F59E0B',hint:'Voice, music and sound cues · prepared alongside visuals'},
  {title:'Safety Review & Final Pack',short:'Final Pack',action:'quality_check',color:'#10B981',hint:'Quality, rights, safety and final production checklist'}
 ];
 const empty=()=>({topic:'',active:0,auto:false,autoApprove:false,contentItemId:null,videoJobId:null,steps:STEPS.map(()=>({status:'idle',output:'',edit:false,refine:'',approvedAt:null,updatedAt:null}))});
 let state=empty(),saving=false,running=false,providerRows=[],serviceRows=[];
 const SERVICE=[
  {id:'huggingface',label:'Hugging Face',category:'Video',fields:[{id:'huggingface_token',label:'Access Token'}]},
  {id:'pollinations',label:'Pollinations',category:'Images',fields:[{id:'pollinations_api_key',label:'API Key'}]},
  {id:'cloudflare',label:'Cloudflare AI',category:'Images',fields:[{id:'cloudflare_account_id',label:'Account ID',type:'text'},{id:'cloudflare_api_token',label:'API Token'}]},
  {id:'azure_speech',label:'Azure Speech',category:'Voice',fields:[{id:'azure_speech_key',label:'Speech Key'},{id:'azure_speech_region',label:'Region',type:'text'}]},
  {id:'tavily',label:'Tavily Search',category:'Research',fields:[{id:'tavily_api_key',label:'API Key'}]},
  {id:'serper',label:'Serper Search',category:'Research',fields:[{id:'serper_api_key',label:'API Key'}]},
  {id:'pexels',label:'Pexels',category:'Stock',fields:[{id:'pexels_api_key',label:'API Key'}]},
  {id:'pixabay',label:'Pixabay',category:'Stock',fields:[{id:'pixabay_api_key',label:'API Key'}]},
  {id:'cloudinary',label:'Cloudinary',category:'Storage',fields:[{id:'cloudinary_cloud_name',label:'Cloud Name',type:'text'},{id:'cloudinary_api_key',label:'API Key'},{id:'cloudinary_api_secret',label:'API Secret'}]}
 ];
 const TEXT_PROVIDERS=[
  ['gemini','Google Gemini','gemini-3.8-flash'],
  ['groq','Groq','openai/gpt-oss-120b'],
  ['openrouter','OpenRouter','openrouter/free']
 ];
 function notify(message){if(typeof toast==='function')toast(message);else alert(message)}
 async function loadState(){
  const c=dbClient(),u=activeUser();if(!c||!u)return;
  const {data,error}=await c.from('creator_settings').select('preferences').eq('owner_id',u.id).maybeSingle();
  if(error)throw error;
  const saved=data?.preferences?.studio_pipeline;
  if(saved&&Array.isArray(saved.steps)){state={...empty(),...saved,auto:false,autoApprove:!!saved.autoApprove,steps:STEPS.map((_,i)=>({...empty().steps[i],...(saved.steps[i]||{})}))};state.steps.forEach(step=>{if(step.status==='running')step.status='idle'});}
 }
 async function persistState(){
  const c=dbClient(),u=activeUser();if(!c||!u)throw new Error('Sign in first.');
  const {data,error}=await c.from('creator_settings').select('preferences').eq('owner_id',u.id).maybeSingle();
  if(error)throw error;
  const preferences={...(data?.preferences||{}),studio_pipeline:JSON.parse(JSON.stringify(state))};
  const {error:saveError}=await c.from('creator_settings').upsert({owner_id:u.id,preferences},{onConflict:'owner_id'});
  if(saveError)throw saveError;
 }
 function statusLabel(step){return step.status==='done'?'✓ Done':step.status==='running'?'Running':step.status==='review'?'Needs review':step.status==='stale'?'Needs refresh':step.status==='error'?'Error':'Pending'}
 function markDownstreamStale(index){state.steps.slice(index+1).forEach(step=>{if(step.status==='done'||step.status==='review'||step.status==='idle'||step.status==='error'){step.status='stale';step.approvedAt=null}})}
 function showStep(index){
  const next=Math.max(0,Math.min(STEPS.length-1,Number(index)));
  if(next===state.active)return;
  state.active=next;renderStudio();persistState().catch(()=>{});
 }
 function renderStudio(){
  const root=$('cmCreatorStudio');if(!root)return;
  const active=state.steps[state.active]||state.steps[0],meta=STEPS[state.active];
  root.innerHTML=`
   <div class="cm-shell-card">
    <div class="cm-topic-panel"><div class="cm-topic-copy"><div class="eyebrow">OPTIONAL CREATOR INPUT</div><b>What would you like to create?</b><small>Leave this empty and AI will discover a relevant topic. Add your own idea whenever you want.</small></div><div class="cm-topic-field"><span aria-hidden="true">✦</span><input id="cmPipelineTopic" aria-label="Optional video idea or topic" placeholder="Enter a topic or leave blank for AI discovery…" value="${esc(state.topic)}"></div><button type="button" class="btn" id="cmRunTopic" ${running?"disabled":""}>${running&&state.active===0?"Searching…":"▶ Run topic search"}</button><div class="cm-topic-meta"><span>Manual topic is optional</span><span class="cm-tag">${state.steps.filter(x=>x.status==='done').length}/5 Approved</span></div><label class="cm-auto-approve"><input id="cmAutoApprove" type="checkbox" ${state.autoApprove?'checked':''}> Auto-approve completed stages</label></div>
    <div class="cm-step-index" style="margin-top:14px">${STEPS.map((s,i)=>`<button type="button" data-step-index="${i}" class="${i===state.active?'active':''}" style="--step:${s.color}"><b>0${i+1} · ${s.short}</b><small>${state.steps[i].status==='running'?'Running…':state.steps[i].status==='error'?'Failed · Retry':statusLabel(state.steps[i])+' · Run'}</small></button>`).join('')}</div>
   </div>
   <article class="cm-step-card" style="--step:${meta.color}">
    <div class="cm-step-top"><div><div class="eyebrow">STEP 0${state.active+1} / 05</div><h2>${meta.title}</h2><div class="muted" style="font-size:10px;margin-top:5px">${meta.hint}</div></div><span class="cm-step-status">${statusLabel(active)}</span></div><div class="cm-step-live" role="status">${esc(active.message||"Ready — tap Run to start this step.")}</div>
    <details class="cm-step-output" open><summary>${state.active===1?'Script Preview · review before approval':'Generated Output'}</summary><pre>${esc(active.output||'No output yet. Run this step to generate its result.')}</pre></details>${state.active===1?'<div class="cm-review-note"><b>Review gate</b><span>Edit the script above, preview the complete wording, then choose Approve & Next. Visuals and audio will not start before this approval.</span></div>':''}${state.active===4?'<div class="cm-review-note"><b>What is the Final Pack?</b><span>A production handoff: approved script, visual plan, audio cues, quality findings, rights checks and the remaining steps before a private video preview. It does not publish anything.</span></div>':''}
    <div class="cm-step-actions">
     <div class="cm-control"><div class="cm-control-head"><span>✎ Manual Edit</span><button class="miniBtn" id="cmToggleEdit">${active.edit?'Close':'Edit'}</button></div>${active.edit?`<textarea id="cmManualText">${esc(active.output)}</textarea><button class="btn secondary" id="cmSaveEdit">Save</button>`:''}</div>
     <div class="cm-control"><div class="cm-control-head"><span>✦ AI Refine</span><span class="cm-tag">This step only</span></div><input id="cmRefineInput" placeholder="Tell AI what to change in this step..." value="${esc(active.refine||'')}"><button class="btn secondary" id="cmRefine">Update Step</button></div>
    </div>
    <div class="cm-step-footer">
     <button class="miniBtn cm-step-nav" id="cmPrevStep" ${state.active===0?'disabled':''}>← Prev</button>
     <button class="btn" id="cmApproveNext" ${running?'disabled':''}>Approve & Next →</button>
     <button class="miniBtn cm-step-nav" id="cmNextStep" ${state.active===4?'disabled':''}>Next →</button>
     <button class="btn secondary" id="cmAutoPilot" ${running&&!state.auto?'disabled':''}>⚡ Auto-Pilot Mode ${state.auto?'ON':'OFF'}</button>
     <button class="btn" id="cmRunStep" ${running?'disabled':''}>${running?'Running…':active.output?'Run this stage again':'▶ Run this stage'}</button>
     ${state.active===4&&state.steps.every(x=>x.status==='done')&&!state.videoJobId?'<button class="btn" id="cmCreatePrivateVideo" type="button">Create private video ↗</button>':''}
     ${state.active===4&&state.videoJobId?'<button class="btn secondary" id="cmCheckPrivateVideo" type="button">Check private preview</button>':''}
    </div>
    ${state.active===4&&state.steps.every(x=>x.status==='done')&&!state.videoJobId?'<div class="cm-review-note"><b>Free-tier generation permissions</b><label><input id="cmAllowCloudflare" type="checkbox"> I confirm Cloudflare Workers AI free allocation is available for scene images.</label><label><input id="cmAllowGemini" type="checkbox"> I confirm my Gemini project is on the no-billing free tier.</label></div>':''}
    ${state.videoJobId?'<div class="cm-review-note"><b>Private video job queued</b><span>Job ID: '+esc(state.videoJobId)+' · The server worker will generate scene images and voice tracks in parallel, then save the MP4 to private storage.</span></div>':''}
   </article>
   <div class="cm-shell-card" style="display:flex;justify-content:space-between;gap:12px;align-items:center;flex-wrap:wrap"><span class="muted" style="font-size:10px">Progress · ${Math.round(state.steps.filter(x=>x.status==='done').length/5*100)}%</span><span class="cm-tag">${state.auto?'Auto-Pilot Active':'Manual Review'}</span></div>`;
  
  $('cmAutoApprove').addEventListener('change',async e=>{state.autoApprove=!!e.target.checked;await persistState();renderStudio();notify(state.autoApprove?'Auto-approval enabled for completed stages.':'Manual approval required for each stage.')});$('cmPipelineTopic').addEventListener('change',e=>{const next=e.target.value.trim();if(next!==state.topic){state.topic=next;state.active=0;state.steps.forEach(step=>{if(step.output){step.status='stale';step.approvedAt=null}});setTimeout(renderStudio,0)}persistState().catch(err=>notify(err.message))});
  root.querySelectorAll('[data-step-index]').forEach(b=>b.addEventListener('click',()=>runStep(Number(b.dataset.stepIndex),'')));
  $('cmRunTopic').onclick=async()=>{state.topic=$('cmPipelineTopic').value.trim();state.active=0;state.steps.forEach((step,i)=>{if(i>0&&step.output){step.status='stale';step.approvedAt=null}});await persistState().catch(()=>{});await runStep(0,'')};
  $('cmPrevStep').onclick=()=>showStep(state.active-1);
  $('cmNextStep').onclick=()=>showStep(state.active+1);
  const stepCard=root.querySelector('.cm-step-card');
  let swipeX=0,swipeY=0;
  stepCard.addEventListener('touchstart',e=>{const t=e.touches[0];swipeX=t.clientX;swipeY=t.clientY;},{passive:true});
  stepCard.addEventListener('touchend',e=>{
   const t=e.changedTouches[0],dx=t.clientX-swipeX,dy=t.clientY-swipeY;
   if(Math.abs(dx)<65||Math.abs(dx)<Math.abs(dy)*1.35||e.target.closest('input,textarea,button,select,summary,a,[contenteditable="true"]'))return;
   showStep(state.active+(dx<0?1:-1));
  },{passive:true});
  $('cmToggleEdit').onclick=()=>{active.edit=!active.edit;renderStudio()};
  $('cmSaveEdit')?.addEventListener('click',async()=>{active.output=$('cmManualText').value;active.edit=false;active.status='review';active.approvedAt=null;active.updatedAt=new Date().toISOString();markDownstreamStale(state.active);await persistState();renderStudio();notify('Saved')});
  $('cmRefineInput').addEventListener('input',e=>active.refine=e.target.value);
  $('cmRefine').onclick=async()=>{active.refine=$('cmRefineInput').value.trim();await runStep(state.active,active.refine);};
  $('cmRunStep').onclick=()=>runStep(state.active,'');
  $('cmApproveNext').onclick=async()=>{if(!active.output.trim()||!['review','done'].includes(active.status)){notify('Regenerate this step first');return}active.status='done';active.approvedAt=new Date().toISOString();if(state.active<4)state.active++;await persistState();renderStudio();};
  $('cmAutoPilot').onclick=()=>toggleAutoPilot(state.active);
  $('cmCreatePrivateVideo')?.addEventListener('click',createPrivateVideo);
  $('cmCheckPrivateVideo')?.addEventListener('click',checkPrivateVideo);
 }
 async function executeAI(action,prompt){
  const fn=window.cmRunCreatorAI||window.runCreatorAI;
  if(typeof fn!=='function')throw new Error('AI runner is not ready. Refresh and try again.');
  const result=await fn(action,prompt);
  if(!result)throw new Error('No AI output returned. Check your provider connection.');
  return typeof result.output==='string'?result.output:JSON.stringify(result.output||result,null,2);
 }
 async function runStep(index,refine=''){
  if(running)return;const step=state.steps[index],meta=STEPS[index];
  const topicBrief=state.topic.trim()||'No manual topic was supplied. Discover a current, relevant topic for a Hindi/Hinglish creator and Indian audience; choose a focused original angle and clearly identify the sources used.';
  if(index>0&&state.steps.slice(0,index).some(previous=>previous.status!=='done')){state.active=index;renderStudio();notify('Approve the previous steps first, then run this stage.');return}
  state.active=index;running=true;step.status='running';step.message=index===0?'Connecting to trend sources…':'Preparing AI stage…';step.updatedAt=new Date().toISOString();if(index===0)step.output='Searching current India-facing trends and source signals…';renderStudio();
  try{
   const context='CREATOR TOPIC: '+topicBrief+'\nCURRENT STEP: '+meta.title+'\n'+(refine?'USER REFINEMENT: '+refine+'\n':'')+'Use prior approved outputs only as context; do not regenerate earlier steps.\nPRIOR APPROVED OUTPUTS:\n'+state.steps.slice(0,index).map((s,i)=>'STEP '+(i+1)+': '+String(s.output||'').slice(0,5000)).join('\n\n');
   if(index===2){
    step.output='VISUAL STORYBOARD & IMAGE PROMPTS\n'+await executeAI('production_pack',context+'\nFOCUS ONLY ON VISUALS: create a scene-by-scene storyboard, original image-generation prompts, visual references, shot types, transitions and safe asset direction. Do not rewrite the approved spoken script.');
   }else if(index===3){
    step.output='VOICE, MUSIC & SOUND PLAN\n'+await executeAI('meme_audio_research',context+'\nFOCUS ONLY ON AUDIO: prepare voiceover delivery direction, voice style, music mood, sound effects, meme cues, timing, ducking, rights status and source links where available. Do not rewrite the approved spoken script or regenerate visuals.');
   }else if(index===4){
    const [quality,rights]=await Promise.all([
     executeAI('quality_check',context+'\nReview the complete content pack for factual, platform and safety issues. Return a clear verdict and fixes.'),
     executeAI('copyright_review',context+'\nCheck copyright and reuse risk for the complete content pack. Do not invent licenses or claim verification without evidence.')
    ]);
    const finalPack=state.steps.slice(0,4).map((item,i)=>'STEP 0'+(i+1)+' · '+STEPS[i].title+'\n'+(item.output||'Missing output')).join('\n\n');
    step.output='FINAL ASSEMBLY PACK\n'+finalPack+'\n\nQUALITY REVIEW\n'+quality+'\n\nCOPYRIGHT REVIEW\n'+rights;
   }else step.output=await executeAI(meta.action,context);
   const requiresHumanScriptApproval=index===1&&!state.autoApprove;step.status=state.autoApprove||state.auto&&!requiresHumanScriptApproval?'done':'review';step.progress=100;step.message=step.status==='done'?'Completed and approved.':'Output ready — review, edit or approve.';step.approvedAt=state.autoApprove||state.auto&&!requiresHumanScriptApproval?new Date().toISOString():null;step.updatedAt=new Date().toISOString();step.refine='';markDownstreamStale(index===2?3:index);
   await persistState();
  }catch(error){step.status='error';step.progress=0;step.message='Failed: '+(error.message||'Unknown error')+' · Tap Run to retry.';step.updatedAt=new Date().toISOString();if(index===2){state.steps[3].status='idle';state.steps[3].message='Waiting for the Visuals stage.'}await persistState().catch(()=>{});notify(error.message||'Step failed');}
  finally{running=false;renderStudio()}
 }
 async function toggleAutoPilot(start){
  state.auto=!state.auto;const enabled=state.auto;renderStudio();
  if(enabled&&state.steps.slice(0,start).some(step=>step.status!=='done')){state.auto=false;renderStudio();notify('Approve previous steps first');return}
  if(!enabled){await persistState();notify('Auto-Pilot paused');return}
  for(let i=start;i<5&&state.auto;i++){
   if(state.steps[i].status==='done')continue;
   state.active=i;renderStudio();await runStep(i,'');
   if(state.steps[i].status==='error'){state.auto=false;break}
   if(i===1&&state.steps[1].status==='review'){state.auto=false;notify('Your script is ready. Review, edit and approve it before visuals or audio generation.');break}
  }
  state.auto=false;await persistState();renderStudio();
 }
 async function createPrivateVideo(){
  if(running)return;
  let queuedJobId='';
  const c=dbClient(),u=activeUser();if(!c||!u){notify('Sign in first.');return}
  if(!state.steps.every(x=>x.status==='done')){notify('Approve all five workflow stages first.');return}
  const raw=state.steps[1].output||'';
  const parsed=typeof window.parseAIScript==='function'?window.parseAIScript(raw,state.topic):{title:state.topic,script:raw};
  const spoken=String(parsed?.script||raw).trim();
  if(!spoken){notify('The approved script is empty. Reopen the Script step and review it.');return}
  const title=String(parsed?.title||state.topic||'AI-selected video').trim();
  const payload={owner_id:u.id,title,script:spoken,caption:String(parsed?.caption||''),platforms:['youtube','instagram','facebook'],language:'Hindi/Hinglish',status:'in_review',production_pack:[state.steps[2].output,state.steps[3].output,state.steps[4].output].join('\\n\\n'),quality_report:state.steps[4].output,compliance_notes:{creator_studio_approved_at:new Date().toISOString()}};
  try{
   const inserted=await c.from('content_items').insert(payload).select('id').single();
   if(inserted.error)throw inserted.error;
   state.contentItemId=inserted.data.id;await persistState();
   const brief={topic:title,custom_voiceover_text:spoken,content_item_id:inserted.data.id,language:'Hindi/Hinglish',duration_minutes:1,cta:'Like · Share · Follow',gemini_free_tier_confirmed:!!$('cmAllowGemini')?.checked,cloudflare_free_allocation_confirmed:!!$('cmAllowCloudflare')?.checked,cloudinary_free_plan_confirmed:false,approval_required:true,publish_allowed:false};
   const job=await invoke('video-job-control',{action:'create',brief});
   queuedJobId=job.job.id;state.videoJobId=queuedJobId;await persistState();
   const notes={creator_studio_approved_at:new Date().toISOString(),video_job_id:queuedJobId,video_job_status:'queued'};
   const saved=await c.from('content_items').update({compliance_notes:notes}).eq('id',inserted.data.id).eq('owner_id',u.id);
   if(saved.error)throw saved.error;
   notify('Private video job queued. Images and voice will be generated in parallel after the server Guardian gate. Nothing is published.');
   await window.cmRefresh?.();renderStudio();
  }catch(error){if(queuedJobId){state.videoJobId=queuedJobId;notify('Job '+queuedJobId+' was queued, but its draft link needs repair: '+(error.message||String(error)));}else notify('Could not create private video: '+(error.message||String(error)));persistState().catch(()=>{});renderStudio()}
 }
 async function checkPrivateVideo(){
  if(!state.videoJobId){notify('No private video job has been created yet.');return}
  try{
   const job=await window.ContentManagerPipelineStudio?.viewJob?.(state.videoJobId);
   if(!job)throw new Error('The server video job could not be read.');
   if(state.contentItemId){
    const c=dbClient(),u=activeUser();
    if(c&&u){const {data:item}=await c.from('content_items').select('compliance_notes').eq('id',state.contentItemId).eq('owner_id',u.id).maybeSingle();const notes={...(item?.compliance_notes||{}),video_job_id:state.videoJobId,video_job_status:job.status};await c.from('content_items').update({compliance_notes:notes}).eq('id',state.contentItemId).eq('owner_id',u.id);}
   }
   notify(job.status==='awaiting_review'&&window.finalVideoServerReady?'Private server preview is ready. Review it in Review & Publish.':'Video job status: '+job.status.replaceAll('_',' ')+'.');
   if(job.status==='awaiting_review'&&window.finalVideoServerReady)document.querySelector('[data-page="review"]')?.click();
  }catch(error){notify('Could not check private preview: '+(error.message||String(error)))}
 }
 async function invoke(fn,body){const c=dbClient(),u=activeUser();if(!c||!u)throw new Error('Sign in first');const {data,error}=await c.functions.invoke(fn,{body});if(error)throw error;if(data?.error)throw new Error(data.error);return data}
 async function loadVault(){
  serviceRows=[];
  if(!dbClient()||!activeUser()){renderVault();return}
  try{
   const registry=await invoke('manage-video-ai-keys',{action:'registry'});
   providerRows=Array.isArray(registry?.data)?registry.data:[];
  }catch(e){
   providerRows=[];
   try{const d=await invoke('manage-video-ai-keys',{action:'list'});serviceRows.push(...(Array.isArray(d?.data)?d.data:[]).map(x=>({...x,key_type:'text'})))}catch(_){}
   try{const d=await invoke('manage-video-pipeline-secrets',{action:'list'});serviceRows.push(...(Array.isArray(d?.keys)?d.keys:[]).map(x=>({...x,provider_id:x.secret_name,key_type:'service'})))}catch(_){}
  }
  renderVault();
 }
 function renderVault(){
  const root=$('cmApiVault');if(!root)return;
  const groups=[
   ...TEXT_PROVIDERS.map(([id,label,model])=>({id,label,category:'Text',kind:'text',model,fields:[{id,label:'API Key'}]})),
   ...SERVICE
  ];
  const puterSignedIn=!!window.puter?.auth?.isSignedIn?.();
  root.innerHTML='<div class="cm-shell-card"><div class="cm-toolbar"><span class="cm-tag">Supabase Vault</span><span class="cm-tag">RLS Enabled</span><span class="cm-tag">No Local Storage</span><span class="cm-tag" title="Secrets stay encrypted in Supabase Vault. Only masked metadata is returned to this browser.">ⓘ</span></div></div><div class="cm-vault-grid">'+groups.map(group=>{
   const rows=group.fields.map(field=>providerRows.find(x=>x.provider_id===field.id)||serviceRows.find(x=>(x.provider_id||x.secret_name)===field.id)).filter(Boolean);
   const saved=rows.length>0;
   const fields=group.fields.map(field=>{
    const row=providerRows.find(x=>x.provider_id===field.id)||serviceRows.find(x=>(x.provider_id||x.secret_name)===field.id);
    const placeholder=field.type==='text'?'Enter '+field.label:(row?.masked_key||'••••••••••••');
    return '<label class="cm-vault-field"><small>'+esc(field.label)+'</small><div class="cm-vault-inputrow"><input type="'+(field.type==='text'?'text':'password')+'" autocomplete="new-password" id="cm-key-'+esc(field.id)+'" placeholder="'+esc(placeholder)+'">'+(field.type==='text'?'':'<button class="miniBtn" data-show="'+esc(field.id)+'">Show</button>')+'</div></label>';
   }).join('');
   return '<div class="cm-vault-card" data-provider="'+esc(group.id)+'"><div class="cm-vault-title"><div><h3>'+esc(group.label)+'</h3><small>'+esc(group.category)+' · '+(saved?'Saved':'Not configured')+'</small></div><span class="cm-vault-dot '+(saved?'is-saved':'')+'"></span></div><div class="cm-vault-fields">'+fields+'</div><div class="cm-vault-actions"><button class="miniBtn" data-test="'+esc(group.id)+'">Test Connection</button><button class="btn" data-save="'+esc(group.id)+'">Save to Cloud</button><button class="miniBtn" data-remove="'+esc(group.id)+'">Remove</button></div><div class="cm-vault-status" id="cm-vault-status-'+esc(group.id)+'"></div></div>';
  }).join('')+'</div><div class="cm-shell-card" style="margin-top:12px"><h3 style="font-size:12px;margin:0 0 6px">Puter</h3><small class="muted" title="Puter uses its own sign-in flow, not a static API key.">ⓘ Sign-in</small><div class="cm-vault-actions"><span class="cm-tag" id="cmPuterState">'+(puterSignedIn?'✓ Connected':'Not connected')+'</span><button class="miniBtn" id="cmPuterConnect" '+(puterSignedIn?'hidden':'')+'>Connect Puter</button></div></div>';
  root.querySelectorAll('[data-show]').forEach(b=>b.onclick=()=>{const i=$('cm-key-'+b.dataset.show);i.type=i.type==='password'?'text':'password';b.textContent=i.type==='password'?'Show':'Hide'});
  root.querySelectorAll('[data-save]').forEach(b=>b.onclick=()=>saveKey(b.dataset.save));
  root.querySelectorAll('[data-remove]').forEach(b=>b.onclick=()=>removeKey(b.dataset.remove));
  root.querySelectorAll('[data-test]').forEach(b=>b.onclick=()=>testKey(b.dataset.test));
  $('cmPuterConnect').onclick=async()=>{try{if(!window.puter?.auth?.signIn)throw new Error('Puter sign-in is not available in this browser.');await window.puter.auth.signIn();notify('Puter sign-in completed');renderVault()}catch(e){notify(e.message||'Puter sign-in failed')}};
 }
 async function saveKey(id){
  const status=$('cm-vault-status-'+id),textProvider=TEXT_PROVIDERS.find(x=>x[0]===id);
  try{
   if(textProvider){
    const value=$('cm-key-'+id).value.trim();if(!value){status.textContent='Enter a key first';return}
    await invoke('manage-video-ai-keys',{action:'save',provider_id:id,api_key:value,model:textProvider[2],priority:TEXT_PROVIDERS.findIndex(x=>x[0]===id)+1});
   }else{
    const group=SERVICE.find(x=>x.id===id);if(!group)return;
    let savedCount=0;
    for(const field of group.fields){const value=$('cm-key-'+field.id)?.value?.trim();if(!value)continue;await invoke('manage-video-pipeline-secrets',{action:'save',secret_name:field.id,secret_value:value});savedCount++}
    if(!savedCount){status.textContent='Enter a value first';return}
   }
   status.textContent='Saved securely';await loadVault();
  }catch(e){status.textContent='Save failed: '+(e.message||'Try again')}
 }
 async function removeKey(id){
  if(!confirm('Remove this saved credential from Supabase Vault?'))return;
  const status=$('cm-vault-status-'+id),textProvider=TEXT_PROVIDERS.find(x=>x[0]===id);
  try{
   if(textProvider)await invoke('manage-video-ai-keys',{action:'delete',provider_id:id});
   else{const group=SERVICE.find(x=>x.id===id);for(const field of group?.fields||[])await invoke('manage-video-pipeline-secrets',{action:'delete',secret_name:field.id})}
   status.textContent='Removed';await loadVault();
  }catch(e){status.textContent='Remove failed: '+(e.message||'Try again')}
 }
 async function testKey(id){
  const status=$('cm-vault-status-'+id),textProvider=TEXT_PROVIDERS.find(x=>x[0]===id);
  if(textProvider){
   if($('cm-key-'+id)?.value?.trim()){status.textContent='Save key before testing';return}
   status.textContent='Testing · small token request…';
   const excluded=TEXT_PROVIDERS.map(x=>x[0]).filter(x=>x!==id);
   try{const out=await executeAI('quality_check','Return only the exact text CONNECTION_OK. This is a minimal connectivity check.',excluded);status.textContent=out?'Connected':'No response';}
   catch(e){status.textContent='Test failed: '+(e.message||'Connection error')}return;
  }
  const group=SERVICE.find(x=>x.id===id);if(!group)return;
  const values=Object.fromEntries(group.fields.map(field=>[field.id,$('cm-key-'+field.id)?.value?.trim()||'']));
  if(id==='pollinations'){status.textContent='No quota-safe test';return}
  if(id==='tavily'||id==='serper'){if(!confirm('This test may use one provider credit. Continue only if your free quota covers it.')){status.textContent='Test cancelled';return}}
  let secretName='',secretValue='';
  if(id==='cloudflare'){secretName='cloudflare_api_token';secretValue=values.cloudflare_api_token}
  else if(id==='azure_speech'){secretName='azure_speech_key';secretValue=values.azure_speech_key}
  else if(id==='cloudinary'){secretName=values.cloudinary_api_key?'cloudinary_api_key':'cloudinary_api_secret';secretValue=values[secretName]}
  else{secretName=group.fields[0].id;secretValue=values[secretName]}
  if(!secretValue){status.textContent='Re-enter key to test';return}
  const body={action:'test',secret_name:secretName,secret_value:secretValue,region:values.azure_speech_region,account_id:values.cloudflare_account_id,cloud_name:values.cloudinary_cloud_name,api_key:values.cloudinary_api_key,api_secret:values.cloudinary_api_secret};
  try{
   status.textContent='Testing securely…';
   const result=await invoke('manage-video-pipeline-secrets',body);
   status.textContent=result?.supported===false?(result.message||'Test unavailable'):result?.connected?'Connected':'Test failed · HTTP '+(result?.status||'error');
  }catch(e){status.textContent='Test failed: '+(e.message||'Connection error')}
 }
 function mount(){
  if(!$('cmCreatorStudio')||!$('cmApiVault'))return;
  
  // Paint the first workspace immediately; hydrate saved state in the background.
  // This prevents an empty first screen while Supabase is resolving the session/settings.
  renderStudio();
  loadState().then(renderStudio).catch(e=>{renderStudio();notify(e.message||'Could not load pipeline')});
  renderVault();loadVault();
 }
 window.addEventListener('cm:user-ready',()=>{loadState().then(renderStudio).catch(()=>{});loadVault()});
 const authClient=dbClient();if(authClient?.auth)authClient.auth.onAuthStateChange((event,session)=>{if(session?.user){setTimeout(()=>{loadState().then(renderStudio).catch(()=>{});loadVault()},0)}else if(event==='SIGNED_OUT'){state=empty();providerRows=[];serviceRows=[];renderStudio();renderVault()}});
 document.addEventListener('click',e=>{if(e.target.closest('[data-page="vault"]'))loadVault();if(e.target.closest('[data-page="studio"]'))loadState().then(renderStudio).catch(()=>{})});
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
})();
