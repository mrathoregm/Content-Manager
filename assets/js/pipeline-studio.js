/* Private Video Pipeline Studio. Secrets are sent only to authenticated Supabase functions. */
(() => {
 'use strict';
 const ROOT_ID='cmPipelineStudio', SECRET_FN='manage-video-pipeline-secrets', JOB_FN='video-job-control';
 const $=id=>document.getElementById(id);
 const safe=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const secrets=[
  ['azure_speech_key','Microsoft Azure Speech Key','password','Voice'],
  ['azure_speech_region','Azure Speech Region','text','Voice'],
  ['tavily_api_key','Tavily Search API Key','password','Research'],
  ['serper_api_key','Serper API Key','password','Research'],
  ['cloudinary_cloud_name','Cloudinary Cloud Name','text','Preview storage'],
  ['cloudinary_api_key','Cloudinary API Key','password','Preview storage'],
  ['cloudinary_api_secret','Cloudinary API Secret','password','Preview storage'],
  ['pexels_api_key','Pexels API Key','password','Stock video'],
  ['pixabay_api_key','Pixabay API Key','password','Stock video'],
  ['cloudflare_account_id','Cloudflare Account ID','text','Optional image generation'],
  ['cloudflare_api_token','Cloudflare Workers AI Token','password','Optional image generation'],
  ['pollinations_api_key','Pollinations API Key','password','Optional image generation'],
  ['huggingface_token','Hugging Face Access Token','password','AI video generation']
 ];
 const styles=[
 '#cmPipelineStudio{display:grid;gap:14px;margin:0 0 16px}',
 '#cmPipelineStudio .psCard{padding:18px;border:1px solid #ffffff18;border-radius:19px;background:linear-gradient(145deg,#151f36,#101729)}',
 '#cmPipelineStudio .psHead{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:13px}',
 '#cmPipelineStudio h3{font:800 13px Manrope;margin:0}',
 '#cmPipelineStudio .psSub{font-size:10px;line-height:1.65;color:#91a0be;margin:6px 0 12px}',
 '#cmPipelineStudio .psGrid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}',
 '#cmPipelineStudio .psField{display:grid;gap:6px;min-width:0}',
 '#cmPipelineStudio .psField label{font-size:10px;color:#cbd5eb}',
 '#cmPipelineStudio input,#cmPipelineStudio select{width:100%;min-width:0;box-sizing:border-box;border:1px solid #ffffff20;border-radius:10px;background:#0b1222;color:#eef3ff;padding:11px 12px;font:12px "DM Sans",sans-serif}',
 '#cmPipelineStudio .psHint{font-size:9px;color:#8190ad;line-height:1.5}',
 '#cmPipelineStudio .psGroup{font-size:9px;letter-spacing:1.5px;text-transform:uppercase;color:#58e5dc;font-weight:800;margin:16px 0 8px}',
 '#cmPipelineStudio .psKeyRow,#cmPipelineStudio .psJobRow{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:10px 0;border-bottom:1px solid #ffffff10}',
 '#cmPipelineStudio .psKeyRow b,#cmPipelineStudio .psJobRow b{display:block;font-size:10px}',
 '#cmPipelineStudio .psKeyRow small,#cmPipelineStudio .psJobRow small{display:block;color:#8e9bb8;font-size:9px;margin-top:4px;overflow-wrap:anywhere}',
 '#cmPipelineStudio .psResult{font-size:10px;line-height:1.6;padding:10px 12px;border-radius:10px;background:#ffffff08;margin-top:10px;white-space:pre-wrap}',
 '#cmPipelineStudio .psResult.ok{border:1px solid #58d6a344;color:#a8f0d2}#cmPipelineStudio .psResult.bad{border:1px solid #ff9c7844;color:#ffc2a8}',
 '#cmPipelineStudio .psBtns{display:flex;gap:8px;flex-wrap:wrap;margin-top:12px}',
 '#cmPipelineStudio .psBtn{border:0;border-radius:10px;padding:10px 13px;font-size:10px;font-weight:800;color:#07101b;background:linear-gradient(110deg,#58e5dc,#9b7cff);cursor:pointer}',
 '#cmPipelineStudio .psBtn.secondary{background:#19233b;border:1px solid #ffffff18;color:#e8edff}#cmPipelineStudio .psBtn.danger{background:#351f2a;border:1px solid #ff9c7844;color:#ffc2a8}',
 '#cmPipelineStudio .psBtn:disabled{opacity:.45;cursor:not-allowed}',
 '#cmPipelineStudio .psCheck{display:flex;align-items:flex-start;gap:8px;font-size:9px;color:#aab6d0;line-height:1.5;margin-top:10px}#cmPipelineStudio .psCheck input{width:auto;margin-top:1px}',
 '#cmPipelineStudio .psPreview{width:100%;max-height:520px;background:#05070d;border-radius:13px;margin-top:12px}',
 '#cmPipelineStudio .psEmpty{padding:16px;border:1px dashed #ffffff20;border-radius:12px;color:#8996b3;font-size:10px}',
 '@media(max-width:600px){#cmPipelineStudio .psGrid{grid-template-columns:1fr}#cmPipelineStudio .psCard{padding:14px}}'
 ].join('');
 let mounted=false,loading=false,activeReviewJob=null,previewObjectUrl=null;
 function client(){try{return typeof db!=='undefined'?db:window.db||null}catch(_){return window.db||null}}
 function activeUser(){try{return typeof user!=='undefined'?user:window.user||null}catch(_){return window.user||null}}
 async function invoke(fn,body){
  const c=client();if(!c||!activeUser())throw new Error('Sign in to your Content Manager workspace first.');
  const r=await c.functions.invoke(fn,{body});if(r.error)throw r.error;if(r.data?.error)throw new Error(r.data.error);return r.data;
 }
 function render(){
  const root=$(ROOT_ID);if(!root)return;
  const groups=[...new Set(secrets.map(x=>x[3]))];
  let html='<style>'+styles+'</style>';
  html+='<div class="psCard"><div class="psHead"><div><div class="eyebrow">PRIVATE AUTOMATION · SECURE VAULT</div><h3>API Keys & Settings Manager</h3></div><span class="pill">Vault encrypted</span></div>';
  html+='<p class="psSub">Keys are sent only to authenticated Supabase functions and stored in Supabase Vault. They are never saved in browser localStorage or GitHub workflow inputs. Saving a key does not test it or use generation quota.</p>';
  groups.forEach(group=>{
   html+='<div class="psGroup">'+safe(group)+'</div><div class="psGrid">';
   secrets.filter(x=>x[3]===group).forEach(s=>{
    html+='<div class="psField"><label for="ps-'+s[0]+'">'+safe(s[1])+'</label><input id="ps-'+s[0]+'" type="'+s[2]+'" autocomplete="off" placeholder="'+(s[2]==='password'?'Paste key here':'Enter value')+'"><span class="psHint">'+(s[0]==='azure_speech_region'?'Use the region shown in your Azure Speech resource.':'Optional provider credential.')+'</span><button class="psBtn secondary" type="button" data-save-secret="'+s[0]+'">Save securely</button></div>';
   });
   html+='</div>';
  });
  html+='<div id="psSecretStatus" class="psResult" style="display:none"></div><div class="psGroup">Saved credentials</div><div id="psSavedSecrets"><div class="psEmpty">Loading saved-key status…</div></div></div>';
  html+='<div id="cmVoiceoverStudio"></div>';
  html+='<div class="psCard"><div class="psHead"><div><div class="eyebrow">STAGES 1–6 · EXPLICIT RUN</div><h3>Video Automation Job</h3></div><span class="pill">Human review required</span></div>';
  html+='<p class="psSub">A job runs only after you press Create Video Job. Voiceover is generated and measured before video assets are assembled. Publishing remains disabled.</p>';
  html+='<div class="psGrid"><div class="psField"><label for="psTopic">Topic / video idea</label><input id="psTopic" maxlength="500" placeholder="Example: A funny story about a Haryanvi family"></div>';
  html+='<div class="psField"><label for="psLanguage">Voice language</label><select id="psLanguage"><option>Hindi/Hinglish</option><option>Hindi</option><option>English (India)</option></select></div>';
  html+='<div class="psField"><label for="psDuration">Target length</label><select id="psDuration"><option value="1">1 minute</option><option value="3" selected>3 minutes</option><option value="5">5 minutes</option><option value="8">8 minutes</option><option value="10">10 minutes</option></select></div>';
  html+='<div class="psField"><label for="psHandle">Social handle watermark</label><input id="psHandle" maxlength="80" placeholder="@yourhandle"></div></div>';
  html+='<label class="psCheck"><input id="psGeminiFree" type="checkbox"> I confirm my Gemini API project is on the no-billing free tier.</label>';
  html+='<label class="psCheck"><input id="psCloudinaryFree" type="checkbox"> I confirm my Cloudinary account is on the free plan and accept preview quota usage.</label>';
  html+='<label class="psCheck"><input id="psCloudflareFree" type="checkbox"> I confirm my Cloudflare Workers AI allocation is free and enable optional image fallback.</label>';
  html+='<div class="psField"><label for="psBgmFile">Optional background music (owner-supplied)</label><input id="psBgmFile" type="file" accept=".mp3,.wav,.m4a,.aac,.ogg,.webm,audio/*"><span class="psHint">MP3, WAV, M4A, AAC, OGG or WEBM · max 50 MB · uploaded to your private storage.</span></div>';
  html+='<label class="psCheck"><input id="psBgmLicense" type="checkbox"> I own this music or have permission to use it in this video, including commercial use if applicable.</label>';
  html+='<div class="psBtns"><button id="psCreateJob" class="psBtn" type="button">✦ Create Video Job</button><button id="psRefreshJobs" class="psBtn secondary" type="button">Refresh jobs</button></div>';
  html+='<div id="psJobStatus" class="psResult" style="display:none"></div><div class="psGroup">Recent jobs</div><div id="psJobs"><div class="psEmpty">Loading jobs…</div></div></div>';
  html+='<div class="psCard"><div class="psHead"><div><div class="eyebrow">STAGE 7 · OWNER REVIEW</div><h3>Preview & Supervisor Review</h3></div><span id="psReviewStatus" class="pill">No job selected</span></div><div id="psReviewBody" class="psEmpty">Select a completed job to inspect its script, research sources, voice provider and hosted preview.</div></div>';
  root.innerHTML=html;
  window.ContentManagerVoiceoverStudio?.mount();
  root.querySelectorAll('[data-save-secret]').forEach(b=>b.addEventListener('click',()=>saveSecret(b.dataset.saveSecret,b)));
  $('psCreateJob').addEventListener('click',createJob);$('psRefreshJobs').addEventListener('click',refreshJobs);
 }
 function statusBox(id,message,kind=''){const el=$(id);if(!el)return;el.style.display='block';el.className='psResult '+kind;el.textContent=message;}
 async function refreshSecrets(){
  const data=await invoke(SECRET_FN,{action:'list'}),items=Array.isArray(data.keys)?data.keys:[];
  const box=$('psSavedSecrets');if(!box)return;
  if(!items.length){box.innerHTML='<div class="psEmpty">No additional pipeline keys saved yet.</div>';return;}
  box.innerHTML=items.map(x=>{
   const label=secrets.find(s=>s[0]===x.secret_name)?.[1]||x.secret_name;
   return '<div class="psKeyRow"><div><b>'+safe(label)+'</b><small>'+safe(x.masked_key||'Saved securely')+' · '+safe(x.updated_at||'')+'</small></div><button type="button" class="psBtn danger" data-remove-secret="'+safe(x.secret_name)+'">Remove</button></div>';
  }).join('');
  box.querySelectorAll('[data-remove-secret]').forEach(b=>b.addEventListener('click',()=>removeSecret(b.dataset.removeSecret)));
 }
 async function saveSecret(name,button){
  const input=$('ps-'+name),value=input?.value?.trim()||'';if(!value){statusBox('psSecretStatus','Enter a key or value first.','bad');return;}
  button.disabled=true;button.textContent='Saving securely…';
  try{await invoke(SECRET_FN,{action:'save',secret_name:name,secret_value:value});input.value='';statusBox('psSecretStatus','Saved '+name+' securely in Supabase Vault. No provider test was run.','ok');await refreshSecrets();}
  catch(e){statusBox('psSecretStatus','Save failed: '+(e.message||String(e)),'bad');}
  finally{button.disabled=false;button.textContent='Save securely';}
 }
 async function removeSecret(name){
  if(!confirm('Remove '+name+' from Supabase Vault?'))return;
  try{await invoke(SECRET_FN,{action:'delete',secret_name:name});statusBox('psSecretStatus','Removed '+name+' from Vault.','ok');await refreshSecrets();}
  catch(e){statusBox('psSecretStatus','Remove failed: '+(e.message||String(e)),'bad');}
 }
 async function createJob(){
  if(loading)return;const topic=$('psTopic').value.trim();if(!topic){statusBox('psJobStatus','Enter a video topic first.','bad');return;}
  const brief={topic,language:$('psLanguage').value,duration_minutes:Number($('psDuration').value),
   social_handle:$('psHandle').value.trim().replace(/^@/,''),cta:'Like • Share • Subscribe / Follow',
   gemini_free_tier_confirmed:$('psGeminiFree').checked,cloudinary_free_plan_confirmed:$('psCloudinaryFree').checked,
   cloudflare_free_allocation_confirmed:$('psCloudflareFree').checked,approval_required:true,publish_allowed:false};
  const bgmFile=$('psBgmFile')?.files?.[0]||null;
  const voiceAsset=await window.ContentManagerVoiceoverStudio?.getReadyAsset?.().catch(e=>{statusBox('psJobStatus','Voiceover export failed: '+(e.message||String(e)),'bad');return null;});
  if(window.ContentManagerVoiceoverStudio?.hasReady?.()&&!voiceAsset){statusBox('psJobStatus','Selected voiceover could not be prepared. Regenerate it or untick Use this voiceover.','bad');return;}
  if(voiceAsset){brief.custom_voiceover_text=voiceAsset.text;brief.voiceover_provider=voiceAsset.provider;brief.voiceover_voice=voiceAsset.voice;brief.voiceover_speed=voiceAsset.speed;}
  if(bgmFile&&!$('psBgmLicense').checked){statusBox('psJobStatus','Confirm that you have the rights to use this background music before attaching it.','bad');return;}
  if(bgmFile&&bgmFile.size>50*1024*1024){statusBox('psJobStatus','The background music file exceeds 50 MB.','bad');return;}
  loading=true;$('psCreateJob').disabled=true;statusBox('psJobStatus','Creating your private video job…');
  try{
   if(voiceAsset){
    statusBox('psJobStatus','Uploading generated voiceover to private storage…');
    const signedVoice=await invoke(JOB_FN,{action:'voiceover_upload_url',file_name:voiceAsset.filename,content_type:voiceAsset.contentType});
    const voiceUpload=await fetch(signedVoice.upload_url,{method:'PUT',headers:{'Content-Type':signedVoice.content_type},body:voiceAsset.blob});
    if(!voiceUpload.ok)throw new Error('Private voiceover upload failed: HTTP '+voiceUpload.status);
    brief.voiceover_asset_path=signedVoice.path;
   }
   if(bgmFile){
    statusBox('psJobStatus','Uploading your licensed BGM to private storage…');
    const signed=await invoke(JOB_FN,{action:'bgm_upload_url',file_name:bgmFile.name,content_type:bgmFile.type||'application/octet-stream'});
    const upload=await fetch(signed.upload_url,{method:'PUT',headers:{'Content-Type':signed.content_type},body:bgmFile});
    if(!upload.ok)throw new Error('Private BGM upload failed: HTTP '+upload.status);
    brief.licensed_bgm_path=signed.path;brief.bgm_license_verified=true;
   }
   const data=await invoke(JOB_FN,{action:'create',brief});
   statusBox('psJobStatus','Job queued: '+data.job.id+'. Worker checks the queue every 15 minutes.','ok');await refreshJobs();
  }catch(e){statusBox('psJobStatus','Could not create job: '+(e.message||String(e)),'bad');}
  finally{loading=false;$('psCreateJob').disabled=false;}
 }
 async function refreshJobs(){
  try{
   const data=await invoke(JOB_FN,{action:'list'}),jobs=Array.isArray(data.jobs)?data.jobs:[],box=$('psJobs');if(!box)return;
   if(!jobs.length){box.innerHTML='<div class="psEmpty">No video jobs yet. Create one above when ready.</div>';return;}
   box.innerHTML=jobs.map(j=>'<div class="psJobRow"><div><b>'+safe(j.status.replaceAll('_',' ').toUpperCase())+'</b><small>'+safe(j.id)+' · '+safe(new Date(j.created_at).toLocaleString())+(j.error_message?' · '+safe(j.error_message):'')+'</small></div><div class="psBtns"><button type="button" class="psBtn secondary" data-view-job="'+safe(j.id)+'">View</button>'+(j.status==='queued'?'<button type="button" class="psBtn danger" data-cancel-job="'+safe(j.id)+'">Cancel</button>':'')+'</div></div>').join('');
   box.querySelectorAll('[data-view-job]').forEach(b=>b.addEventListener('click',()=>viewJob(b.dataset.viewJob)));
   box.querySelectorAll('[data-cancel-job]').forEach(b=>b.addEventListener('click',()=>cancelJob(b.dataset.cancelJob)));
  }catch(e){const box=$('psJobs');if(box)box.innerHTML='<div class="psEmpty">Could not load jobs: '+safe(e.message||String(e))+'</div>';}
 }
 async function cancelJob(id){
  try{const d=await invoke(JOB_FN,{action:'cancel',job_id:id});statusBox('psJobStatus',d.cancelled?'Queued job cancelled.':'Job already claimed; it cannot be cancelled from the queue.','ok');await refreshJobs();}
  catch(e){statusBox('psJobStatus','Cancel failed: '+(e.message||String(e)),'bad');}
 }
 async function viewJob(id){
  const data=await invoke(JOB_FN,{action:'status',job_id:id}),job=data.job;if(!job){statusBox('psJobStatus','Job not found.','bad');return;}
  $('psReviewStatus').textContent=job.status.replaceAll('_',' ');
  if(!job.result||!Object.keys(job.result).length){
   $('psReviewBody').innerHTML='<div class="psEmpty">Job '+safe(job.status)+'. '+safe(job.error_message||'No result yet.')+'</div>';
   const serverBox=$('finalVideoServerPreview');if(serverBox)serverBox.innerHTML='<div class="psEmpty">Private video job '+safe(job.status)+'. The preview will appear here when rendering is complete.</div>';
   window.finalVideoServerReady=false;window.finalVideoServerJobId=id;window.finalVideoServerGuardianPass=false;
   if($('finalVideoStatus'))$('finalVideoStatus').textContent='Video job '+job.status.replaceAll('_',' ')+'. Refresh after it finishes.';
   return job;
  }
  const r=job.result,ai=r.ai||{},audio=Object.values(r.audio||{}),research=r.research||{},sources=Array.isArray(research.sources)?research.sources:[],preview=job.preview_url||(r.cloudinary||{}).secure_url||'',sceneAssets=r.scene_assets||{},rights=r.rights_review||{};
  const sourceHtml=sources.slice(0,8).map(s=>'<li><a href="'+safe(s.url)+'" target="_blank" rel="noopener noreferrer">'+safe(s.title||s.url)+'</a></li>').join('');
  const guardian=r.guardian||{};
  const assetRows=Object.entries(sceneAssets).map(([sid,a])=>{const link=String(a.source_url||'').startsWith('https://')?'<a href="'+safe(a.source_url)+'" target="_blank" rel="noopener noreferrer">Source / license page</a>':'';return '<li><b>'+safe(sid)+'</b> · '+safe(a.source||'Unknown source')+'<br><span class="psSub">License: '+safe(a.license||'Not supplied')+'</span>'+(a.creator||a.artist||a.attribution?'<br><span class="psSub">Attribution: '+safe(a.creator||a.artist||a.attribution)+'</span>':'')+(a.fallback?'<br><span class="psSub">Fallback: '+safe(a.fallback)+'</span>':'')+(link?'<br>'+link:'')+'</li>';}).join('');
  const rightsHtml='<div class="psGroup">Rights & production checks</div><p class="psSub">Voice license review: '+(rights.voice_provider_rights_review_required?'Required':'Not flagged')+' · Stock license review: '+(rights.stock_asset_license_review_required?'Required':'Not flagged')+' · Owner BGM: '+(rights.music_added?'Added after rights confirmation':'Not added')+' · Automatic monetization guarantee: No</p>';
  const storageHtml=r.artifact_manifest?'<p class="psSub">Private assets saved · bundle '+(Number(r.artifact_manifest.bundle_bytes||0)/1048576).toFixed(1)+' MB · preview '+(Number(r.artifact_manifest.preview_bytes||0)/1048576).toFixed(1)+' MB</p>':'<p class="psSub">Private asset bundle was not saved for this job.</p>';
  const guardianHtml=guardian.verdict?'<div class="psGroup">Guardian review · '+safe(guardian.verdict)+'</div><p class="psSub">'+safe(guardian.summary||'')+'</p>'+(Array.isArray(guardian.issues)&&guardian.issues.length?'<ul>'+guardian.issues.map(x=>'<li>'+safe(x)+'</li>').join('')+'</ul>':'<p class="psSub">No blocking issues reported. This is a risk screen, not a legal or monetization guarantee.</p>'):'<p class="psSub">Guardian review metadata is not available for this older job.</p>';
  let persistentPreview='';
  if(!preview&&Array.isArray(r.artifact_manifest?.preview)&&r.artifact_manifest.preview.length){
   try{const signed=await invoke(JOB_FN,{action:'preview',job_id:id});const parts=await Promise.all(signed.urls.map(async u=>{const response=await fetch(u);if(!response.ok)throw new Error('Preview chunk download failed.');return response.blob();}));if(previewObjectUrl)URL.revokeObjectURL(previewObjectUrl);previewObjectUrl=URL.createObjectURL(new Blob(parts,{type:'video/mp4'}));persistentPreview=previewObjectUrl;}
   catch(e){persistentPreview='';statusBox('psJobStatus','Private preview could not be loaded: '+(e.message||String(e)),'bad');}
  }
  const serverPreview=preview||persistentPreview;
  const serverBox=$('finalVideoServerPreview');
  if(serverBox)serverBox.innerHTML=serverPreview?'<video class="preview-video" controls playsinline style="display:block;margin-top:10px" src="'+safe(serverPreview)+'"></video>':'<div class="psEmpty">The private video is not playable yet. Check the job status and stored preview artifacts.</div>';
  window.finalVideoServerReady=!!serverPreview;
  window.finalVideoServerJobId=id;
  window.finalVideoServerGuardianPass=String(guardian.verdict||'').toUpperCase()==='PASS';
  if($('finalVideoStatus'))$('finalVideoStatus').textContent=serverPreview?'Private server preview ready. Watch the complete video before approval.':'Private preview is not available for this job yet.';
  const canRepair=Array.isArray(r.artifact_manifest?.bundle)&&r.artifact_manifest.bundle.length>0;
  const repairOptions=(r.audio&&Object.keys(r.audio).length&&r.scene_assets&&Object.keys(r.scene_assets).length)?'<option value="research">1 · Research</option><option value="script">2 · Script / scene direction</option><option value="guardian">Guardian review</option><option value="images">3 · Images</option><option value="voice">4 · Voiceover</option><option value="video">5 · Video assets</option><option value="render">6 · FFmpeg render / captions</option>':'<option value="research">1 · Research</option><option value="script">2 · Script / scene direction</option><option value="guardian">Guardian review</option>';
  $('psReviewBody').innerHTML='<b>'+safe(r.title||'Video draft')+'</b><p class="psSub">Text AI: '+safe(ai.provider||'unknown')+' / '+safe(ai.model||'')+' · Search: '+safe((research.search_methods||[]).join(', ')||'No live sources')+' · Duration: '+safe(r.total_duration_seconds||'?')+' sec</p>'+guardianHtml+
   (preview?'<video class="psPreview" controls playsinline src="'+safe(preview)+'"></video>':(persistentPreview?'<video class="psPreview" controls playsinline src="'+safe(persistentPreview)+'"></video>':'<div class="psEmpty">Persistent preview is not available for this job.</div>'))+
   '<div class="psGroup">Script & scenes</div><ol>'+((r.scenes||[]).map(s=>'<li><b>'+safe(s.scene_id)+'</b>: '+safe(s.voiceover_text)+'</li>').join(''))+'</ol>'+
   '<div class="psGroup">Visual assets & licenses</div><ul>'+(assetRows||'<li>No media assets generated yet.</li>')+'</ul>'+rightsHtml+storageHtml+
   '<div class="psGroup">Voice generation</div><p class="psSub">'+safe([...new Set(audio.map(a=>a.provider))].join(', ')||'No audio metadata')+' · ffprobe measured scene durations.</p>'+
   '<div class="psGroup">Research sources</div><ul>'+sourceHtml+'</ul>'+
   (canRepair?'<div class="psGroup">Supervisor feedback · targeted repair</div><p class="psSub">Choose the stage that needs correction. The worker restores saved assets and reruns that stage plus dependent stages only. No job is published automatically.</p><div class="psField"><label for="psRepairStage">Stage to repair</label><select id="psRepairStage">'+repairOptions+'</select></div><div class="psField"><label for="psRepairFeedback">What should be corrected?</label><textarea id="psRepairFeedback" rows="3" maxlength="3000" placeholder="Write the problem and the change you want…"></textarea></div><div class="psBtns"><button id="psSubmitRepair" class="psBtn" type="button">Queue targeted repair</button></div><div id="psRepairStatus" class="psResult" style="display:none"></div>':'<p class="psSub">Targeted repair will be available for jobs created after private artifact storage is enabled.</p>')+
   '<p class="psSub">Rights review required. Publishing remains disabled.</p>';
  const repairButton=$('psSubmitRepair');if(repairButton)repairButton.addEventListener('click',submitRepair);
  return job;
 }
 async function init(){
  if(mounted)return;mounted=true;render();
  try{await refreshSecrets();}catch(e){statusBox('psSecretStatus','Sign in to manage keys: '+(e.message||String(e)),'bad');}
  await refreshJobs();setInterval(()=>{if(document.visibilityState==='visible'&&activeUser())refreshJobs();},30000);
 }
 function mount(){
  const page=$('page-production');if(!page)return;
  if(!$(ROOT_ID)){const node=document.createElement('div');node.id=ROOT_ID;page.insertBefore(node,page.children[1]||null);}
  init();
 }
 if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',mount,{once:true});else mount();
 window.ContentManagerPipelineStudio={refreshJobs,refreshSecrets,viewJob};
})();