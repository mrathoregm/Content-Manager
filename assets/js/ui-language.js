/* Lightweight bilingual UI text layer. Keeps generated/user content untouched unless it matches a known interface label. */
(() => {
  'use strict';
  const pairs = [
    ["AI Video Studio","आपका AI वीडियो स्टूडियो"],
    ["Text Generation Providers","Text Generation Providers"],
    ["Gemini · Groq · OpenRouter · Automatic fallback","Gemini · Groq · OpenRouter · Automatic fallback"],


    ["Enter your voiceover script first.","सबसे पहले अपना voiceover script लिखें।"],
    ["Confirm that you have the rights to use this script before generating audio.","Audio generate करने से पहले इस script के उपयोग के अधिकार की पुष्टि करें।"],
    ["Puter TTS supports up to 3,000 characters. Shorten the script or split it into clips.","Puter TTS में अधिकतम 3,000 characters की सीमा है। Script छोटा करें या clips में बाँटें।"],
    ["Puter.js has not loaded. Check your internet connection and retry.","Puter.js load नहीं हुआ। Internet connection जाँचें और दोबारा प्रयास करें।"],
    ["Generating voice… Complete Puter sign-in if prompted.","Voice generate हो रही है… Puter sign-in माँगे तो पूरा करें।"],
    ["Voiceover is ready. Preview it, adjust the speed, then attach it to the next video job.","Voiceover तैयार है। Preview सुनें, speed adjust करें और अगले video job में जोड़ें।"],
    ["Voiceover generation failed. ","Voiceover generate नहीं हो पाया। "],
    ["WAV speed conversion is not available in this browser. You can download the MP3 instead.","इस browser में WAV speed conversion उपलब्ध नहीं है। MP3 डाउनलोड कर सकते हैं।"],
    ["Preparing WAV at the selected speed…","चुनी हुई speed पर WAV तैयार हो रही है…"],
    ["The speed-adjusted WAV has been downloaded.","Speed-adjusted WAV डाउनलोड हो गई।"],
    ["Enter your creator-style voiceover script here…","अपना creator-style voiceover script यहाँ लिखें…"],
    ["Sign in to your Content Manager workspace first.","पहले Content Manager workspace में sign in करें।"],
    ["Example: A funny story about a Haryanvi family","उदाहरण: हरियाणवी परिवार की मजेदार कहानी"],
    ["Enter a key or value first.","पहले key या value डालें।"],
    ["Enter a video topic first.","पहले video topic लिखें।"],
    ["Confirm that you have the rights to use this background music before attaching it.","BGM जोड़ने से पहले उसके usage rights की पुष्टि करें।"],
    ["The background music file exceeds 50 MB.","BGM file 50 MB से बड़ी है।"],
    ["Save failed: ","Save नहीं हो पाया: "],
    [" saved API key? Remove it?"," की saved API key हटानी है?"],
    ["Removal failed: ","Remove नहीं हो पाया: "],
    ["Technical details: ","तकनीकी विवरण: "],
    ["I understood your instruction. No safe executable agent action was selected for this task, so I will not fabricate a result without the required tool.","मैंने आपका निर्देश समझ लिया। इस काम के लिए कोई सुरक्षित executable agent action नहीं चुना गया, इसलिए जरूरी tool के बिना नकली परिणाम नहीं बनाऊँगा।"],
    ["The Guardian verdict could not be read. I will not treat it as PASS; human review is required.","Guardian का verdict पढ़ा नहीं जा सका। मैं इसे PASS नहीं मानूँगा; human review जरूरी है।"],
    ["Guardian requested a revision but did not provide a clear revision brief. I did not make assumptions; human review is required.","Guardian ने revision माँगा है लेकिन स्पष्ट brief नहीं दिया। मैंने अनुमान नहीं लगाया; human review जरूरी है।"],
    ["This draft is blocked for safety, rights or policy reasons. It will not be published until it receives human review.","यह draft safety, rights या policy कारणों से रोका गया है। Human review के बिना publish नहीं होगा।"],
    ["Guardian found issues that can be revised. I am preparing one limited automatic revision and will run the checks again.","Guardian ने सुधार योग्य कमियाँ पकड़ी हैं। मैं एक सीमित automatic revision करके दोबारा जाँचूँगा।"],
    ["Automatic revision could not be completed. The previous draft is preserved and this task is paused for human review.","Automatic revision पूरा नहीं हुआ। पिछला draft सुरक्षित है और यह काम human review के लिए रोक दिया गया है।"],
    ["The self-correction editor prepared a revision.","Self-correction editor ने revision तैयार किया।"],
    ["Guardian could not recheck the revision. It will not be marked as approved.","Guardian revision की दोबारा जाँच नहीं कर पाया। इसे approved नहीं माना जाएगा।"],
    ["Some issues remain after one automatic revision and recheck. I have paused the workflow for your review.","एक automatic revision और recheck के बाद भी कुछ issues बाकी हैं। मैंने workflow आपकी review के लिए रोक दिया है।"],
    ["The Guardian quality report was not valid JSON. It will not be treated as PASS; please review it.","Guardian quality report valid JSON नहीं था। इसे PASS नहीं माना जाएगा; कृपया review करें।"],
    ["The workflow remains incomplete. Nothing was published publicly. Review the remaining quality or safety issue first.","Workflow अधूरा है। कुछ भी public publish नहीं हुआ। पहले बची हुई quality या safety समस्या देखें।"],
    ["The initial AI workflow is complete. This includes the production package and Guardian review; MP4 rendering and publishing are separate stages. Your approval is required before anything is published.","प्रारंभिक AI workflow पूरा हुआ। इसमें production package और Guardian review शामिल हैं; MP4 rendering और publishing अलग चरण हैं। कुछ भी publish करने से पहले आपकी approval जरूरी है।"],
    ["The requested stage is complete. The result is shown above.","अनुरोधित चरण पूरा हुआ। परिणाम ऊपर दिया गया है।"],
    ["The workflow stopped here: ","Workflow यहाँ रुक गया: "],
    ["I marked this task as incomplete. The next stage will not run without a successful result.","मैंने इस task को अधूरा mark किया है। सफल परिणाम के बिना अगला चरण नहीं चलेगा।"]


    ["Language","भाषा"],
    ["Image generation","Image generation"],
    ["Video generation","Video generation"],
    ["Voice generation","Voice generation"],
    ["Web research","Web research"],
    ["Active worker option","Worker में उपलब्ध"],
    ["Credential slot added; automatic adapter pending","Credential field जोड़ा गया; automatic adapter बाकी"],
    ["Automatic API generation adapter pending","Automatic API adapter बाकी"],
    ["Current embed/manual workflow","मौजूदा embed/manual workflow"],
    ["Optional API credentials","Optional API credentials"],
    ["Keyless search fallback remains available","Keyless search fallback उपलब्ध है"],
    ["Priority (1 = first)","Priority (1 = सबसे पहले)"],
    ["API Key","API Key"],
    ["Model IDs","Model IDs"],
    ["Save securely","सुरक्षित सेव करें"],
    ["Remove","हटाएँ"],


    ["Hindi","हिन्दी"],
    ["The AI video generator opens below. The current free external generator cannot yet be started remotely or have its generated file saved automatically by this website.","AI video generator नीचे खुलता है। Free external generator को इस website से remotely start या उसकी generated file को अपने-आप save करना अभी संभव नहीं है।"],
    ["Production packs include exact meme insertion moments and a soundtrack cue sheet covering music ducking under speech, rises in gaps, fades, stops and track changes. This is an edit decision sheet; rendering-engine integration is still required to mix memes and audio into the final video file.","Production packs now include exact meme insertion moments and a soundtrack cue sheet: when music lowers under speech, rises in gaps, fades, stops or switches tracks. यह edit decision sheet है। वास्तविक video file में meme/audio mix करने के लिए rendering engine integration अभी बाकी है।"],
    ["Generate AI video from a text prompt using LTX Video Fast (13B distilled). It uses Hugging Face's shared free GPU quota, not a paid API. A securely connected Hugging Face token is required for automatic start. The current integration is embedded/manual; AI prepares the prompt.","Generate real AI video from a text prompt using LTX Video Fast (13B distilled). This uses Hugging Face's free shared GPU quota, not a paid API. इस free generator को website से पूरी तरह auto-start करने के लिए Hugging Face token की secure connection चाहिए। अभी यह embed/manual mode में है; AI prompt पहले से तैयार करेगा।"],
    ["Free-tier limit: Hugging Face documents five minutes of GPU runtime per day for a free account. This is compute time, not five minutes of finished video. Shared queues, rate limits and Space availability apply. If the embedded generator does not load or sign-in fails, use “Open generator”. Enter the prompt, select Generate, download the MP4 and select it in Review & Publish for preview.","Free-tier limit: Hugging Face documents 5 minutes of GPU runtime per day for a free account. This is compute time, not five minutes of finished video. Shared queues, rate limits and Space availability apply. If the embedded generator does not load or sign-in fails, use “Open generator”. Generator में prompt डालकर Generate दबाएँ और MP4 डाउनलोड करें; फिर Review & Publish में preview के लिए चुनें।"],


    ["Autopilot will prepare your Hindi script...","Autopilot आपके लिए Hindi script बनाएगा..."],
    ["The external AI video generator opens below. Remote generation and automatic file saving are not available in the current integration.","AI video generator नीचे खुलता है। Free external generator को इस website से remotely start या उसकी generated file को अपने-आप save करना अभी संभव नहीं है।"],
    ["This is an edit decision sheet. Meme/audio mixing in the rendered video still requires the rendering integration.","यह edit decision sheet है। वास्तविक video file में meme/audio mix करने के लिए rendering engine integration अभी बाकी है।"],
    ["AI captions and hashtags will appear here.","AI caption और hashtags यहाँ आएँगे।"],
    ["A secure Hugging Face token is required to start this generator automatically. It currently runs in embedded/manual mode; AI prepares the prompt.","इस free generator को website से पूरी तरह auto-start करने के लिए Hugging Face token की secure connection चाहिए। अभी यह embed/manual mode में है; AI prompt पहले से तैयार करेगा।"],
    ["Autopilot will prepare the video prompt here...","Autopilot यहाँ video prompt अपने आप भरेगा..."],
    ["Enter the prompt in the generator, select Generate and download the MP4. Then select it in Review & Publish for preview.","Generator में prompt डालकर Generate दबाएँ और MP4 डाउनलोड करें; फिर Review & Publish में preview के लिए चुनें।"],
    ["Select a video category first.","पहले video category चुनें।"],
    ["Enter a video topic first.","पहले video topic लिखें।"],
    ["Enter a key or value first.","पहले key/value डालें।"],
    ["Stage 1/6 · Researching current, category-specific information…","चरण 1/6 · AI वेब पर ताज़ा और category-specific जानकारी खोज रहा है…"],
    ["Stage 2/6 · Generating ideas and researching meme/audio assets…","चरण 2/6 · AI ideas और meme/audio research साथ-साथ कर रहा है…"],
    ["Stage 3/6 · Selecting the strongest idea and writing the Hindi script, caption and hashtags…","चरण 3/6 · सबसे मजबूत idea चुनकर Hindi script, caption और hashtags लिख रहा है…"],
    ["Stage 4/6 · Building the storyboard and edit timeline from the script, memes and audio…","चरण 4/6 · Script, meme और sound को जोड़कर storyboard तथा edit timeline बना रहा है…"],
    ["Stage 4/6 · Creating the storyboard, scene prompts, meme placements and audio mix timeline…","चरण 4/6 · Storyboard, scene prompts, meme insertion और audio mixing timeline बना रहा है…"],
    ["Stage 5/6 · Reviewing quality, factual accuracy and copyright risk…","चरण 5/6 · Quality, factual accuracy और copyright risk साथ-साथ जाँच रहा है…"],
    ["Stage 6/6 · Saving the research, ideas and complete video draft to your workspace…","चरण 6/6 · Research, ideas और पूरा video draft आपके workspace में save कर रहा है…"],
    ["✓ Ready · Research, five ideas, the Hindi script, caption, hashtags, meme/audio research, edit plan and safety checks have been saved. Render and preview the final video in Video Studio.","✓ तैयार · Research, पाँच ideas, Hindi script, caption, hashtags, meme/audio research, edit plan और safety checks save हो गए। अब Video Studio में final video render/preview करें।"],
    ["AI has prepared the complete Hindi video draft.","AI ने पूरा Hindi video draft तैयार कर दिया।"],
    ["Stopped:","रुक गया:"],
    ["Research did not complete.","Research पूरी नहीं हुई।"],
    ["Video ideas could not be generated.","Video ideas नहीं बन पाए।"],
    ["Meme/audio research did not complete.","Meme/audio research पूरी नहीं हुई।"],
    ["AI did not return five valid ideas. This run was left incomplete.","AI ने पाँच valid ideas नहीं दिए; इस run को अधूरा रखा गया।"],
    ["The script and caption were not generated.","Script और caption तैयार नहीं हुए।"],
    ["The script was empty.","Script खाली मिला।"],
    ["The production/edit plan was not generated.","Production/edit plan तैयार नहीं हुआ।"],
    ["The quality review did not complete.","Quality review पूरी नहीं हुई।"],
    ["The copyright review did not complete.","Copyright review पूरी नहीं हुई।"],
    ["No verified sound option was found.","कोई verified sound option नहीं मिला।"],
    ["The audio result could not be parsed. Use original voice/SFX as the fallback.","Sound result parse नहीं हुआ; original voice/SFX fallback इस्तेमाल करें।"],
    ["Audio research is ready. Verify the rights status of every asset.","Sound research तैयार है। Rights status हर asset के लिए verify करें।"],
    ["No verified external sound was found.","कोई verified external sound नहीं मिला।"],
    ["AI will prioritize original voice, music cues and sound effects.","AI original voice, music cue और sound effects को प्राथमिकता देगा।"],
    ["Selected: ","चुना गया: "],
    [" · AI will now research and prepare the video draft."," · अब AI खुद research करके पूरा video draft तैयार करेगा।"],
    ["✦ Preparing your video…","✦ AI वीडियो तैयार कर रहा है…"],
    ["Preview ready: ","Preview ready: "],
    ["Watch the full video before approving it in Review & Publish.","इसे पूरा देखकर ही Review & Publish में approval दें।"],
    ["Open this draft in Video Studio first.","पहले इसी draft का Open in Video Studio बटन दबाएँ।"],
    ["Select the final MP4 for this draft and watch the full video first.","पहले इसी draft की final MP4 चुनें और पूरा video देखें।"],
    ["Select the final MP4 for this draft.","इस draft के लिए final MP4 चुनें।"],
    ["Some initial work was saved. Check your library.","कुछ शुरुआती काम save हुआ है; library में जाँचें।"]

    ["Production Workflow","प्रोडक्शन वर्कफ़्लो"],
    ["AI-POWERED CONTENT PIPELINE","AI-संचालित कंटेंट पाइपलाइन"],
    ["Manual review","मैन्युअल समीक्षा"],
    ["Automatic execution","स्वचालित संचालन"],
    ["Automatic: OFF","ऑटोमैटिक: बंद"],
    ["Automatic: ON","ऑटोमैटिक: चालू"],
    ["Your workflow stages will appear here when a task starts.","काम शुरू होने पर आपके workflow के चरण यहाँ दिखाई देंगे।"],
    ["Describe the content you want to create…","बताएँ कि आप किस तरह का content बनाना चाहते हैं…"],
    ["Create","बनाएँ"],
    ["AI Provider Connections","AI Provider कनेक्शन"],
    ["Connect your free AI providers and manage model preferences securely.","अपने free AI providers connect करें और model preferences सुरक्षित रूप से manage करें।"],
    ["Connect AI Providers","AI Providers जोड़ें"],
    ["No test / no quota used","कोई test नहीं / quota इस्तेमाल नहीं हुआ"],
    ["Connect Other AI Services","अन्य AI Services जोड़ें"],
    ["Image · Video · Voice · Research","Image · Video · Voice · Research"],
    ["Saved service credentials","Saved service credentials"],
    ["Loading saved credentials…","Saved credentials लोड हो रही हैं…"],
    ["Test AI Connections","AI कनेक्शन जाँचें"],
    ["Save API Key Securely","API Key सुरक्षित सेव करें"],
    ["No providers connected yet. Add your first provider above.","अभी कोई provider connect नहीं है। ऊपर पहला provider जोड़ें।"],
    ["No additional service credentials saved yet.","अभी कोई अतिरिक्त service credential सेव नहीं है।"],
    ["Awaiting approval","Approval का इंतज़ार"],
    ["Auto-approved","Automatic approval"],
    ["Approved","Approved"],

    ["Choose a category and let AI prepare the research, script, sound direction and production plan.","एक category चुनें और AI से research, script, sound direction तथा production plan तैयार करवाएँ।"],
    ["Select a category. AI will prepare research, ideas, scripts, captions, sound direction and an edit plan. Review the final video before approval.","Category चुनें। AI research, ideas, scripts, captions, sound direction और edit plan तैयार करेगा। Approval से पहले final video देखें।"],
    ["Create a video","वीडियो बनाएँ"],
    ["Choose a category. AI will select the most suitable format and prepare the content.","Category चुनें। AI सही format चुनकर content तैयार करेगा।"],
    ["Start creating","बनाना शुरू करें"],
    ["Choose a category. AI will prepare the research, idea, script, caption, sound and production plan.","Category चुनें। AI research, idea, script, caption, sound और production plan तैयार करेगा।"],
    ["Create with AI","AI के साथ बनाएँ"],
    ["Choose a topic area. AI will select the format, angle and original concept.","मुख्य विषय चुनें। AI format, angle और original concept तय करेगा।"],
    ["Memes, family moments and everyday comedy","Memes, family और रोज़मर्रा की comedy"],
    ["Relationships, original stories and episodes","रिश्ते, original stories और episodes"],
    ["AI, apps, general knowledge and verified information","AI, apps, GK और verified जानकारी"],
    ["Devotion & inspiration","भक्ति और प्रेरणा"],
    ["Devotion, life and positive ideas","भक्ति, जीवन और सकारात्मक विचार"],
    ["AI selects","AI खुद चुने"],
    ["Research and select the best topic and format","Research करके सबसे अच्छा topic और format चुने"],
    ["Select a category to start the AI workflow.","AI workflow शुरू करने के लिए category चुनें।"],
    ["Create video from selected category","चुनी हुई category पर video बनाएँ"],
    ["Your video library","आपकी video library"],
    ["No ideas yet.","अभी कोई idea नहीं है।"],
    ["AI-generated concepts will appear here.","AI के बनाए concepts यहाँ दिखाई देंगे।"],
    ["Your script, caption, meme/audio timeline and editing plan will appear here.","आपकी script, caption, meme/audio timeline और editing plan यहाँ दिखाई देंगे।"],
    ["In-video assets","वीडियो के अंदर के assets"],
    ["AI finds relevant meme moments, sound effects and music cues for the video and places them on the production timeline.","AI वीडियो के लिए relevant meme moments, sound effects और music cues खोजकर production timeline में जोड़ेगा।"],
    ["Audio research has not started yet.","Audio research अभी शुरू नहीं हुई।"],
    ["No audio assets selected yet.","अभी कोई audio asset नहीं चुना गया।"],
    ["Autopilot will research audio assets for this video.","Autopilot इस video के लिए audio assets खोजेगा।"],
    ["Review the final video, caption and tags. Publishing requires your approval.","Final video, caption और tags देखें। Publish करने के लिए आपकी approval जरूरी है।"],
    ["Open the draft you want to review, then select its MP4 here. This is a local preview; the file is not uploaded. Watch the full video before approval.","जिस draft को review करना है उसे खोलें और उसकी MP4 यहाँ चुनें। यह local preview है; file upload नहीं होती। Approval से पहले पूरा video देखें।"],
    ["No final video preview is available yet.","अभी final video preview उपलब्ध नहीं है।"],
    ["Approving here marks the draft as approved. Official account connections and publishing permissions are required to upload. No public post is sent automatically.","यहाँ approval देने से draft approved होगा। Upload के लिए official account connection और permissions जरूरी हैं। कोई public post अपने-आप नहीं भेजी जाएगी।"],
    ["Connect and test the AI providers you want to use. Provider routing is handled automatically.","अपने AI providers connect और test करें। Provider routing अपने-आप होगी।"],
    ["Choose the interface language and preferred content language in settings.","Settings में interface और content language चुनें।"],
    ["Manage your workspace preferences and content defaults.","Workspace preferences और content defaults manage करें।"],
    ["Default content language: Hindi. AI selects a topic and format based on the chosen category.","Default content language: Hindi. AI चुनी हुई category के अनुसार topic और format चुनेगा।"],
    ["AI-generated content stays in your private workspace.","AI content आपके private workspace में रहेगा।"],
    ["Your final approval","आपकी final approval"],
    ["Publishing approval is available only after video review.","Video review के बाद ही publishing approval मिलेगा।"],
    ["Autopilot will create your Hindi script...","Autopilot आपके लिए Hindi script बनाएगा..."],
    ["The AI video generator opens below. Remote generation and automatic file saving are not available for this external free generator.","AI video generator नीचे खुलता है। Free external generator को इस website से remotely start या उसकी generated file को अपने-आप save करना अभी संभव नहीं है।"],
    ["This is an edit decision sheet. Meme/audio mixing in the rendered video still requires the rendering integration.","यह edit decision sheet है। वास्तविक video file में meme/audio mix करने के लिए rendering engine integration अभी बाकी है।"],
    ["AI captions and hashtags will appear here.","AI caption और hashtags यहाँ आएँगे।"],
    ["A secure Hugging Face token is required to start this generator automatically. It currently runs in embedded/manual mode; AI prepares the prompt.","इस free generator को website से पूरी तरह auto-start करने के लिए Hugging Face token की secure connection चाहिए। अभी यह embed/manual mode में है; AI prompt पहले से तैयार करेगा।"],
    ["Autopilot will prepare the video prompt here...","Autopilot यहाँ video prompt अपने आप भरेगा..."],
    ["Enter the prompt in the generator, select Generate and download the MP4. Then select it in Review & Publish for preview.","Generator में prompt डालकर Generate दबाएँ और MP4 डाउनलोड करें; फिर Review & Publish में preview के लिए चुनें।"],
    ["Select a video category first.","पहले video category चुनें।"],
    ["Selected: ","चुना गया: "],
    [" · AI will now research and prepare the video draft."," · अब AI खुद research करके पूरा video draft तैयार करेगा।"],
    ["✦ Preparing your video…","✦ AI वीडियो तैयार कर रहा है…"],
    ["Stage 1/6 · Researching current, category-specific information…","चरण 1/6 · AI वेब पर ताज़ा और category-specific जानकारी खोज रहा है…"],
    ["Stage 2/6 · Generating ideas and researching meme/audio assets…","चरण 2/6 · AI ideas और meme/audio research साथ-साथ कर रहा है…"],
    ["Stage 3/6 · Selecting the strongest idea and writing the Hindi script, caption and hashtags…","चरण 3/6 · सबसे मजबूत idea चुनकर Hindi script, caption और hashtags लिख रहा है…"],
    ["Stage 4/6 · Building the storyboard and edit timeline from the script, memes and audio…","चरण 4/6 · Script, meme और sound को जोड़कर storyboard तथा edit timeline बना रहा है…"],
    ["Stage 4/6 · Creating the storyboard, scene prompts, meme placements and audio mix timeline…","चरण 4/6 · Storyboard, scene prompts, meme insertion और audio mixing timeline बना रहा है…"],
    ["Stage 5/6 · Reviewing quality, factual accuracy and copyright risk…","चरण 5/6 · Quality, factual accuracy और copyright risk साथ-साथ जाँच रहा है…"],
    ["Stage 6/6 · Saving the research, ideas and complete video draft to your workspace…","चरण 6/6 · Research, ideas और पूरा video draft आपके workspace में save कर रहा है…"],
    ["✓ Ready · Research, five ideas, the Hindi script, caption, hashtags, meme/audio research, edit plan and safety checks have been saved. Render and preview the final video in Video Studio.","✓ तैयार · Research, पाँच ideas, Hindi script, caption, hashtags, meme/audio research, edit plan और safety checks save हो गए। अब Video Studio में final video render/preview करें।"],
    ["AI has prepared the complete Hindi video draft.","AI ने पूरा Hindi video draft तैयार कर दिया।"],
    ["Research did not complete.","Research पूरी नहीं हुई।"],
    ["Video ideas could not be generated.","Video ideas नहीं बन पाए।"],
    ["Meme/audio research did not complete.","Meme/audio research पूरी नहीं हुई।"],
    ["AI did not return five valid ideas. This run was left incomplete.","AI ने पाँच valid ideas नहीं दिए; इस run को अधूरा रखा गया।"],
    ["The script and caption were not generated.","Script और caption तैयार नहीं हुए।"],
    ["The script was empty.","Script खाली मिला।"],
    ["The production/edit plan was not generated.","Production/edit plan तैयार नहीं हुआ।"],
    ["The quality review did not complete.","Quality review पूरी नहीं हुई।"],
    ["The copyright review did not complete.","Copyright review पूरी नहीं हुई।"],
    ["The audio result could not be parsed. Use original voice/SFX as the fallback.","Sound result parse नहीं हुआ; original voice/SFX fallback इस्तेमाल करें।"],
    ["No verified sound option was found.","कोई verified sound option नहीं मिला।"],
    ["Audio research is ready. Verify the rights status of every asset.","Sound research तैयार है। Rights status हर asset के लिए verify करें।"],
    ["Stopped:","रुक गया:"],
    [" Some initial work was saved. Check your library."," कुछ शुरुआती काम save हुआ है; library में जाँचें।"],
    ["Open this draft in Video Studio first.","पहले इसी draft का Open in Video Studio बटन दबाएँ।"],
    ["Select this draft's final MP4 and watch the full video first.","पहले इसी draft की final MP4 चुनें और पूरा video देखें।"],
    ["Select the final MP4 for this draft.","इस draft के लिए final MP4 चुनें।"]
    ["Hindi","हिन्दी"],
    ["The AI video generator opens below. Remote generation and automatic file saving are not available for this external free generator.","AI video generator नीचे खुलता है। Free external generator को इस website से remotely start या उसकी generated file को अपने-आप save करना अभी संभव नहीं है।"],
    ["Production packs include exact meme insertion moments and a soundtrack cue sheet covering music ducking under speech, rises in gaps, fades, stops and track changes. This is an edit decision sheet; rendering-engine integration is still required to mix memes and audio into the final video file.","Production packs now include exact meme insertion moments and a soundtrack cue sheet: when music lowers under speech, rises in gaps, fades, stops or switches tracks. यह edit decision sheet है। वास्तविक video file में meme/audio mix करने के लिए rendering engine integration अभी बाकी है।"],
    ["Generate AI video from a text prompt using LTX Video Fast (13B distilled). It uses Hugging Face's shared free GPU quota, not a paid API. A securely connected Hugging Face token is required for automatic start. The current integration is embedded/manual; AI prepares the prompt.","Generate real AI video from a text prompt using LTX Video Fast (13B distilled). This uses Hugging Face's free shared GPU quota, not a paid API. इस free generator को website से पूरी तरह auto-start करने के लिए Hugging Face token की secure connection चाहिए। अभी यह embed/manual mode में है; AI prompt पहले से तैयार करेगा।"],
    ["Free-tier limit: Hugging Face documents five minutes of GPU runtime per day for a free account. This is compute time, not five minutes of finished video. Shared queues, rate limits and Space availability apply. If the embedded generator does not load or sign-in fails, use “Open generator”. Enter the prompt, select Generate, download the MP4 and select it in Review & Publish for preview.","Free-tier limit: Hugging Face documents 5 minutes of GPU runtime per day for a free account. This is compute time, not five minutes of finished video. Shared queues, rate limits and Space availability apply. If the embedded generator does not load or sign-in fails, use “Open generator”. Generator में prompt डालकर Generate दबाएँ और MP4 डाउनलोड करें; फिर Review & Publish में preview के लिए चुनें।"],
  ];
  const enToHi = new Map(pairs), hiToEn = new Map(pairs.map(([en,hi])=>[hi,en]));
  let language = 'en';
  function apply(root=document.body){
    if(!root)return;
    const map=language==='hi'?enToHi:hiToEn;
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);
    const nodes=[];while(walker.nextNode())nodes.push(walker.currentNode);
    for(const node of nodes){
      const raw=node.nodeValue||'',trimmed=raw.trim();if(!trimmed)continue;
      const translated=map.get(trimmed);if(translated!==undefined&&translated!==trimmed)node.nodeValue=raw.replace(trimmed,translated);
    }
    root.querySelectorAll?.('[placeholder],[title],[aria-label]').forEach(el=>{
      for(const attr of ['placeholder','title','aria-label']){
        const value=el.getAttribute(attr);if(!value)continue;
        const translated=map.get(value.trim());if(translated!==undefined)el.setAttribute(attr,translated);
      }
    });
  }
  function setLanguage(next){
    language=next==='hi'?'hi':'en';
    document.documentElement.lang=language;
    try{localStorage.setItem('cm-ui-language',language)}catch(_){}
    apply(document.body);
    const select=document.getElementById('uiLanguageSelect');if(select)select.value=language;
  }
  function init(){
    const select=document.getElementById('uiLanguageSelect');
    let saved='en';try{saved=localStorage.getItem('cm-ui-language')||'en'}catch(_){}
    if(select)select.addEventListener('change',()=>setLanguage(select.value));
    setLanguage(saved);
    const observer=new MutationObserver(records=>records.forEach(record=>{
      if(record.type==='characterData'){apply(record.target.parentElement);return;}
      record.addedNodes?.forEach(node=>{if(node.nodeType===Node.ELEMENT_NODE)apply(node);else if(node.nodeType===Node.TEXT_NODE)apply(node.parentElement);});
    }));
    observer.observe(document.body,{childList:true,subtree:true,characterData:true});
    observer.takeRecords();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
  window.cmSetUiLanguage=setLanguage;
})();