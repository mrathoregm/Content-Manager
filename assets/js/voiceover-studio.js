/* Creator Voiceover Studio — Puter.js browser TTS, preview, exports and pipeline hand-off. */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const moods={
  funny:{label:'Funny & Energetic Reel Creator',instructions:'Perform like a funny, high-energy short-form comedy creator. Keep the pace lively and conversational. Make punchlines land with a tiny pause immediately before them, add playful emphasis on the funniest word, use a light smile in the voice, vary pitch naturally, and avoid shouting or sounding robotic.',tag:'[excited]',stability:0.32},
  sarcastic:{label:'Sarcastic & Taunting',instructions:'Use a dry, witty, teasing sarcastic delivery. Slightly stretch key words, add knowing pauses, use subtle irony and playful mock disbelief. Keep it humorous rather than cruel, aggressive or insulting.',tag:'[sarcastic]',stability:0.58},
  dramatic:{label:'Dramatic & Shocked Storyteller',instructions:'Tell this like a dramatic story creator. Build suspense gradually, slow down before reveals, use expressive surprise on shocking moments, and pause briefly before the payoff. Keep diction clear and emotionally believable.',tag:'[surprised]',stability:0.42},
  hype:{label:'Hype & Excited YouTuber',instructions:'Deliver with bold, upbeat YouTuber energy. Start with a strong hook, use dynamic emphasis, brisk but intelligible pacing, enthusiastic pitch variation and confident excitement. Do not scream or distort words.',tag:'[excited]',stability:0.28},
  calm:{label:'Calm & Aesthetic Model Voice',instructions:'Speak in a soft, smooth, stylish and relaxed creator voice. Use gentle energy, elegant pacing, warm tone, controlled breaths and clean pronunciation. Avoid exaggerated emotion.',tag:'[whispers]',stability:0.72}
 };
 let ready=null,objectUrl='',busy=false,voiceCache={};
 const voicesFallback={
  openai:['alloy','ash','coral','echo','fable','nova','onyx','sage','shimmer','ballad','verse','marin','cedar'],
  elevenlabs:['21m00Tcm4TlvDq8ikWAM'],
  'aws-polly':['Aditi','Kajal','Raveena','Joanna','Matthew','Salli','Kajal']
 };
 function status(message,kind=''){const el=$('vStatus');if(!el)return;el.textContent=message;el.className='psResult '+kind;el.style.display='block';}
 function setBusy(value){busy=value;['vGenerate','vRetry'].forEach(id=>{const b=$(id);if(b)b.disabled=value;});}
 function provider(){return $('vProvider')?.value||'openai';}
 function updateVoiceHint(){const p=provider();const el=$('vProviderHint');if(!el)return;el.textContent=p==='openai'?'OpenAI gpt-4o-mini-tts via Puter. This model is scheduled for API retirement on 6 Jan 2027; verify current availability.':p==='elevenlabs'?'ElevenLabs eleven_v3 via Puter. Usage is charged to the signed-in Puter account after its free allowance.':'AWS Polly via Puter; available voices depend on language and engine.';}
 async function loadVoices(){
  const p=provider(),sel=$('vVoice');if(!sel)return;updateVoiceHint();sel.innerHTML='<option>Loading voices…</option>';
  try{
   if(!window.puter?.ai?.txt2speech?.listVoices)throw new Error('Puter voice catalogue is not available.');
   const list=await puter.ai.txt2speech.listVoices({provider:p});
   voiceCache[p]=Array.isArray(list)?list:[];
   const rows=voiceCache[p].filter(v=>v&&v.id);
   const fallback=voicesFallback[p]||[];
   const options=rows.length?rows.map(v=>({id:String(v.id),name:String(v.name||v.id),desc:String(v.description||'')})):fallback.map(id=>({id,name:id,desc:''}));
   sel.innerHTML=options.map(v=>'<option value="'+escapeHtml(v.id)+'">'+escapeHtml(v.name)+(v.desc?' — '+escapeHtml(v.desc):'')+'</option>').join('')||'<option value="">No voices returned</option>';
   if(p==='openai'&&options.some(v=>v.id==='nova'))sel.value='nova';
   if(p==='elevenlabs'&&options.some(v=>v.id==='21m00Tcm4TlvDq8ikWAM'))sel.value='21m00Tcm4TlvDq8ikWAM';
   if(p==='aws-polly'&&options.some(v=>v.id==='Aditi'))sel.value='Aditi';
  }catch(e){
   const opts=(voicesFallback[p]||[]).map(id=>'<option value="'+escapeHtml(id)+'">'+escapeHtml(id)+'</option>').join('');
   sel.innerHTML=opts||'<option value="">Voice list unavailable</option>';
   status('Voice list could not be refreshed. Showing built-in choices. '+friendlyError(e),'bad');
  }
 }
 function escapeHtml(s){return String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));}
 function friendlyError(e){
  const raw=String(e?.message||e||'Unknown error');
  if(/sign.?in|auth|login|unauthor/i.test(raw))return 'Puter sign-in is required. Sign in to Puter when its window appears, then press Retry.';
  if(/network|fetch|offline|timeout|load failed/i.test(raw))return 'Network problem. Check your internet connection and press Retry.';
  if(/quota|credit|limit|billing|payment/i.test(raw))return 'Puter account usage allowance may be exhausted. Check Puter usage/billing before retrying.';
  return raw.slice(0,280);
 }
 function getAudioBlob(audio){
  if(!audio||!audio.src)throw new Error('Puter returned no playable audio source.');
  return fetch(audio.src).then(r=>{if(!r.ok)throw new Error('Could not read generated audio (HTTP '+r.status+').');return r.blob();});
 }
 function moodInstruction(){
  const preset=moods[$('vMood')?.value||'funny']||moods.funny;
  const custom=$('vCustomMood')?.value?.trim()||'';
  return preset.instructions+(custom?' Additional creator direction: '+custom:'');
 }
 async function generate(){
  if(busy)return;
  const text=$('vText')?.value?.trim()||'';
  if(!text){status('Enter your voiceover script first.','bad');return;}
  if(!$('vRightsConfirm')?.checked){status('Confirm that you have the rights to use this script before generating audio.','bad');return;}
  if(text.length>3000){status('Puter TTS supports up to 3,000 characters. Shorten the script or split it into clips.','bad');return;}
  if(!window.puter?.ai?.txt2speech){status('Puter.js has not loaded. Check your internet connection and retry.','bad');return;}
  setBusy(true);status('Generating voice… Complete Puter sign-in if prompted.');
  try{
   const p=provider(),m=moods[$('vMood').value]||moods.funny,voice=$('vVoice').value,opts={provider:p,voice};
   if(p==='openai'){
    opts.model='gpt-4o-mini-tts';opts.response_format='mp3';opts.instructions=moodInstruction();
   }else if(p==='elevenlabs'){
    opts.model='eleven_v3';opts.output_format='mp3_44100_128';
    opts.voice_settings={stability:m.stability,similarity_boost:0.75};
   }else{
    opts.engine='neural';opts.language=/Hindi/i.test($('psLanguage')?.value||'Hindi')?'hi-IN':'en-IN';
   }
   let input=text;
   if(p==='elevenlabs')input=m.tag+' '+text;
   const result=await puter.ai.txt2speech(input,opts);
   const blob=await getAudioBlob(result);
   if(!blob||blob.size<500)throw new Error('Generated audio file is empty or too small.');
   ready={blob,text,provider:p,voice,createdAt:new Date().toISOString(),mime:blob.type||'audio/mpeg'};
   if(objectUrl)URL.revokeObjectURL(objectUrl);
   objectUrl=URL.createObjectURL(blob);
   const player=$('vPlayer');player.src=objectUrl;player.playbackRate=Number($('vSpeed').value||1.1);$('vAudioWrap').style.display='block';
   $('vGeneratedMeta').textContent=(p==='openai'?'OpenAI · gpt-4o-mini-tts':p==='elevenlabs'?'ElevenLabs · eleven_v3':'AWS Polly')+' · '+voice+' · '+(blob.size/1024).toFixed(0)+' KB';
   $('vUseNextJob').checked=true;
   status('Voiceover is ready. Preview it, adjust the speed, then attach it to the next video job.','ok');
  }catch(e){ready=null;status('Voiceover generation failed. '+friendlyError(e)+' Retry दबाकर फिर कोशिश करें।','bad');}
  finally{setBusy(false);}
 }
 async function makeWav(blob,speed){
  const bytes=await blob.arrayBuffer(),AudioCtx=window.AudioContext||window.webkitAudioContext;
  if(!AudioCtx||!window.OfflineAudioContext)throw new Error('WAV speed conversion is not available in this browser. You can download the MP3 instead.');
  const ctx=new AudioCtx();let decoded;
  try{decoded=await ctx.decodeAudioData(bytes.slice(0));}finally{await ctx.close();}
  const rate=decoded.sampleRate,channels=Math.min(decoded.numberOfChannels,2),length=Math.max(1,Math.ceil(decoded.length/Math.max(.5,speed)));
  const offline=new OfflineAudioContext(channels,length,rate),source=offline.createBufferSource();source.buffer=decoded;source.playbackRate.value=speed;source.connect(offline.destination);source.start(0);
  const rendered=await offline.startRendering();
  const interleaved=new Float32Array(rendered.length*channels);
  for(let i=0;i<rendered.length;i++)for(let ch=0;ch<channels;ch++)interleaved[i*channels+ch]=rendered.getChannelData(ch)[i];
  return new Blob([encodeWav(interleaved,channels,rate)],{type:'audio/wav'});
 }
 function encodeWav(samples,channels,rate){
  const buffer=new ArrayBuffer(44+samples.length*2),view=new DataView(buffer);
  const write=(offset,str)=>{for(let i=0;i<str.length;i++)view.setUint8(offset+i,str.charCodeAt(i));};
  write(0,'RIFF');view.setUint32(4,36+samples.length*2,true);write(8,'WAVE');write(12,'fmt ');view.setUint32(16,16,true);view.setUint16(20,1,true);view.setUint16(22,channels,true);view.setUint32(24,rate,true);view.setUint32(28,rate*channels*2,true);view.setUint16(32,channels*2,true);view.setUint16(34,16,true);write(36,'data');view.setUint32(40,samples.length*2,true);
  for(let i=0;i<samples.length;i++){const s=Math.max(-1,Math.min(1,samples[i]));view.setInt16(44+i*2,s<0?s*32768:s*32767,true);}return buffer;
 }
 function download(blob,name){const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=name;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1500);}
 async function downloadWav(){if(!ready)return;try{status('Preparing WAV at the selected speed…');const wav=await makeWav(ready.blob,Number($('vSpeed').value||1.1));download(wav,'creator-voiceover-'+Date.now()+'.wav');status('The speed-adjusted WAV has been downloaded.','ok');}catch(e){status(friendlyError(e),'bad');}}
 async function getReadyAsset(){
  if(!ready||!$('vUseNextJob')?.checked)return null;
  const blob=await makeWav(ready.blob,Number($('vSpeed').value||1.1));
  return {blob,text:ready.text,filename:'creator-voiceover.wav',contentType:'audio/wav',provider:ready.provider,voice:ready.voice,speed:Number($('vSpeed').value||1.1)};
 }
 function mount(){
  const root=$('cmVoiceoverStudio');if(!root||root.dataset.mounted)return;root.dataset.mounted='1';
  root.innerHTML='<style>'+
   '#cmVoiceoverStudio{margin:0 0 14px}#cmVoiceoverStudio .vGrid{display:grid;grid-template-columns:1fr 1fr;gap:10px}#cmVoiceoverStudio textarea{width:100%;min-height:125px;resize:vertical;border:1px solid #ffffff20;border-radius:10px;background:#0b1222;color:#eef3ff;padding:12px;font:12px \"DM Sans\",sans-serif}#cmVoiceoverStudio input[type=range]{width:100%;accent-color:#58e5dc}#cmVoiceoverStudio .vRange{display:flex;align-items:center;gap:10px}#cmVoiceoverStudio .vRange output{min-width:45px;color:#58e5dc;font-weight:800}#cmVoiceoverStudio .vPlayer{width:100%;margin-top:12px}#cmVoiceoverStudio .vWarn{font-size:9px;color:#ffc078;line-height:1.6;padding:9px 11px;border-radius:9px;background:#ffc07812;margin:8px 0}#cmVoiceoverStudio .vCheck{display:flex;gap:8px;align-items:center;color:#b8c5df;font-size:10px;margin-top:10px}#cmVoiceoverStudio .vCheck input{width:auto}#cmVoiceoverStudio .vBtns{display:flex;flex-wrap:wrap;gap:8px;margin-top:12px}@media(max-width:600px){#cmVoiceoverStudio .vGrid{grid-template-columns:1fr}}'+
   '</style><div class=\"psCard\"><div class=\"psHead\"><div><div class=\"eyebrow\">CREATOR VOICE LAB · PUTER.JS</div><h3>AI Creator Voiceover Studio</h3></div><span class=\"pill\">No API key in app</span></div>'+
   '<p class=\"psSub\">Funny, comedy and creator-style voiceovers for Shorts / Reels. Generated audio can be attached to the next Video Job and merged by FFmpeg.</p>'+
   '<div class=\"vWarn\">Puter uses a user-pays model: each signed-in Puter account has a free allowance, then Puter may charge the account holder. This is not guaranteed unlimited ₹0 usage. OpenAI gpt-4o-mini-tts is scheduled for API shutdown on 6 Jan 2027.</div>'+
   '<div class=\"psField\"><label for=\"vText\">Voiceover script (max 3,000 characters)</label><textarea id=\"vText\" maxlength=\"3000\" placeholder=\"Enter your creator-style voiceover script here…\"></textarea><span class=\"psHint\" id=\"vCharCount\">0 / 3000 characters</span></div>'+
   '<div class=\"vGrid\" style=\"margin-top:10px\"><div class=\"psField\"><label for=\"vProvider\">Voice provider (via Puter)</label><select id=\"vProvider\"><option value=\"openai\">OpenAI · gpt-4o-mini-tts</option><option value=\"elevenlabs\">ElevenLabs · eleven_v3</option><option value=\"aws-polly\">Puter · AWS Polly Neural</option></select><span class=\"psHint\" id=\"vProviderHint\"></span></div><div class=\"psField\"><label for=\"vVoice\">Creator voice</label><select id=\"vVoice\"><option>Loading voices…</option></select></div>'+
   '<div class=\"psField\"><label for=\"vMood\">Voice Style / Mood</label><select id=\"vMood\"><option value=\"funny\">Funny & Energetic Reel Creator</option><option value=\"sarcastic\">Sarcastic & Taunting</option><option value=\"dramatic\">Dramatic & Shocked Storyteller</option><option value=\"hype\">Hype & Excited YouTuber</option><option value=\"calm\">Calm & Aesthetic Model Voice</option></select></div><div class=\"psField\"><label for=\"vCustomMood\">Custom mood direction (optional)</label><input id=\"vCustomMood\" maxlength=\"400\" placeholder=\"e.g. desi Haryanvi comic timing, playful pauses\"><span class=\"psHint\">Detailed custom instructions apply to OpenAI. ElevenLabs v3 uses the selected emotion tag and voice settings.</span></div></div>'+
   '<div class=\"psField\" style=\"margin-top:12px\"><label for=\"vSpeed\">Playback / export speed</label><div class=\"vRange\"><input id=\"vSpeed\" type=\"range\" min=\"0.8\" max=\"1.3\" step=\"0.05\" value=\"1.1\"><output id=\"vSpeedValue\">1.10x</output></div><span class=\"psHint\">Default 1.10x. WAV export and Video Job use this selected speed; MP3 download is the original generated audio.</span></div>'+
   '<label class=\"vCheck\"><input id=\"vRightsConfirm\" type=\"checkbox\"> I have the right to use this script and understand the voice is AI-generated.</label>'+
   '<div class=\"vBtns\"><button id=\"vGenerate\" class=\"psBtn\" type=\"button\">✦ Generate Voiceover</button><button id=\"vRetry\" class=\"psBtn secondary\" type=\"button\" disabled>Retry</button></div>'+
   '<div id=\"vStatus\" class=\"psResult\" style=\"display:none\"></div><div id=\"vAudioWrap\" style=\"display:none\"><audio id=\"vPlayer\" class=\"vPlayer\" controls></audio><p id=\"vGeneratedMeta\" class=\"psSub\"></p><div class=\"vBtns\"><button id=\"vDownloadMp3\" class=\"psBtn secondary\" type=\"button\">Download MP3</button><button id=\"vDownloadWav\" class=\"psBtn secondary\" type=\"button\">Download WAV (speed adjusted)</button></div><label class=\"vCheck\"><input id=\"vUseNextJob\" type=\"checkbox\" checked> Use this voiceover in my next Video Job and merge it with the generated visuals.</label></div>'+
   '<p class=\"psSub\">AI-generated voice disclosure: the resulting voice is synthetic. Review provider terms and usage rights before publishing.</p></div>';
  $('vProvider').addEventListener('change',loadVoices);$('vGenerate').addEventListener('click',generate);$('vRetry').addEventListener('click',generate);
  $('vText').addEventListener('input',()=>{$('vCharCount').textContent=$('vText').value.length+' / 3000 characters';});
  $('vSpeed').addEventListener('input',()=>{const n=Number($('vSpeed').value);$('vSpeedValue').textContent=n.toFixed(2)+'x';if($('vPlayer').src)$('vPlayer').playbackRate=n;});
  $('vDownloadMp3').addEventListener('click',()=>{if(ready)download(ready.blob,'creator-voiceover.mp3');});
  $('vDownloadWav').addEventListener('click',downloadWav);
  $('vMood').addEventListener('change',()=>{if(ready)status('Mood changed. Generate again to apply the new delivery style.');});
  loadVoices();
 }
 window.ContentManagerVoiceoverStudio={mount,getReadyAsset,hasReady:()=>Boolean(ready&&$('vUseNextJob')?.checked),clear:()=>{ready=null;if(objectUrl)URL.revokeObjectURL(objectUrl);objectUrl='';}};
})();