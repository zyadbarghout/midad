"""Download the tested snapshots before starting local inference."""
import json
from pathlib import Path

MODEL_REVISION='b36bdf4416864d84f47ca77ce3decf34f6ab16cc'
TOKENIZER_REVISION='528e871c2a26c4f0f7773b9754e2e1acae20899d'


def main():
    from huggingface_hub import snapshot_download
    target=Path(__file__).resolve().parents[1]/'.tools'/'models'/'VoiceTut-TTS'
    target.mkdir(parents=True,exist_ok=True)
    expected={'model':MODEL_REVISION,'audio_tokenizer':TOKENIZER_REVISION}
    ready=target/'.ready.json'
    if ready.exists() and json.loads(ready.read_text())==expected:
        print('The tested VoiceTut model is already installed.')
        return
    snapshot_download('mohammedaly22/VoiceTut-TTS',revision=MODEL_REVISION,local_dir=target)
    snapshot_download('eustlb/higgs-audio-v2-tokenizer',revision=TOKENIZER_REVISION,local_dir=target/'audio_tokenizer')
    pending=target/'.ready.pending.json';pending.write_text(json.dumps(expected));pending.replace(ready)
    print('VoiceTut checkpoint, tokenizer and built-in voices are ready.')


if __name__=='__main__':
    main()
