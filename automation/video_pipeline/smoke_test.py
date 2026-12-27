from pathlib import Path
import subprocess
import tempfile
import sys

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import pipeline


def main():
    with tempfile.TemporaryDirectory(prefix="cm-video-smoke-") as tmp:
        work = Path(tmp)
        image = work / "still.jpg"
        from PIL import Image, ImageDraw
        frame = Image.new("RGB", (720, 1280), (24, 34, 58))
        ImageDraw.Draw(frame).text((80, 500), "PIPELINE SMOKE TEST", fill="white")
        frame.save(image, quality=90)

        voice = work / "voice.wav"
        subprocess.run([
            "ffmpeg", "-y", "-f", "lavfi", "-i",
            "sine=frequency=440:duration=1.5", "-ar", "48000", "-ac", "2",
            "-c:a", "pcm_s16le", str(voice)
        ], check=True, capture_output=True)

        # Guardian schema checks are local and never call a provider.
        valid = pipeline.validate_guardian_report({
            "verdict": "PASS", "summary": "Original and adequately sourced.",
            "issues": [], "revised_scenes": None
        })
        assert valid["verdict"] == "PASS"
        assert pipeline.custom_narration_matches([{"voiceover_text": "Exact spoken words."}], {"custom_voiceover_text": "Exact spoken words."})
        assert not pipeline.custom_narration_matches([{"voiceover_text": "Changed spoken words."}], {"custom_voiceover_text": "Exact spoken words."})
        try:
            pipeline.validate_guardian_report({"verdict": "MAYBE", "issues": []})
            raise AssertionError("Invalid Guardian verdict was accepted.")
        except pipeline.PipelineError:
            pass

        # Caption phrase splitting is local and keeps cues short/readable.
        phrases = pipeline.caption_phrases("पहला छोटा वाक्य। दूसरा वाक्य बहुत अच्छा है और थोड़ा लंबा है।", max_words=5)
        assert len(phrases) >= 2 and all(1 <= len(p.split()) <= 5 for p in phrases)

        # Azure SSML is a pure local transformation; no paid/free API call is made in CI.
        ssml = pipeline.build_azure_ssml('नमस्ते & welcome <creator>', 'Hindi/Hinglish')
        assert 'hi-IN-MadhurNeural' in ssml
        assert '&amp;' in ssml and '&lt;creator&gt;' in ssml

        scenes = [{
            "scene_id": "scene_01",
            "voiceover_text": "This is a local render test.",
            "visual_type": "image",
            "visual_prompt": "Original test frame",
            "meme_overlay_keyword": "SMOKE TEST",
            "bgm_mood": "none",
        }]
        assets = {"scene_01": {"local_path": str(image)}}
        audio = {"scene_01": {"path": str(voice), "duration_seconds": 1.5}}
        output = pipeline.render_final(
            scenes, assets, audio,
            {"social_handle": "creator_test", "cta": "Like • Share • Follow"},
            work,
        )
        assert output.exists() and output.stat().st_size > 10000
        duration = pipeline.probe_duration(output)
        assert 1.2 <= duration <= 1.8, f"Unexpected output duration: {duration}"
        metadata = pipeline.validate_final_render(output, 1.5)
        assert metadata["width"] == 1080 and metadata["height"] == 1920 and metadata["audio_codec"]
        # Full-track browser-generated voiceover merge uses no external API.
        custom_work = work / "custom-voiceover"
        custom_work.mkdir()
        custom_output = pipeline.render_final(
            scenes, assets, {},
            {"full_voiceover_path": str(voice), "social_handle": "creator_test"},
            custom_work,
        )
        custom_meta = pipeline.validate_final_render(custom_output, 1.5)
        assert custom_meta["width"] == 1080 and custom_meta["height"] == 1920
        assert 1.2 <= custom_meta["duration_seconds"] <= 1.8
        print(f"FFmpeg render smoke test passed: {duration:.3f}s; full voiceover merge passed.")


if __name__ == "__main__":
    main()
