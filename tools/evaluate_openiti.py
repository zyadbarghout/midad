"""Evaluate the published historical Arabic recognizer on actual page images."""
import json
import sys
import time
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]


def main():
    import torch
    torch.set_num_threads(4)
    from PIL import Image
    from kraken import blla, rpred
    from kraken.lib import models, vgsl
    model_dir=ROOT/'.tools/models/openiti'
    net=models.load_any(str(model_dir/'apt-20221130.mlmodel'),device='cpu')
    layout=vgsl.TorchVGSLModel.load_model(str(model_dir/'layout-20210711_AQ.mlmodel'))
    print('Loaded OpenITI models',flush=True)
    for name in sys.argv[1:]:
        image=Image.open(name).convert('RGB')
        start=time.monotonic()
        segmentation=blla.segment(image,model=layout,device='cpu',text_direction='horizontal-rl')
        records=list(rpred.rpred(net,image,segmentation))
        text='\n'.join(r.prediction for r in records)
        result={'text':text,'seconds':time.monotonic()-start,'lines':len(records),'completed':True}
        target=Path(name).with_suffix('.openiti.json')
        target.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding='utf-8')
        print(target,result['seconds'],result['lines'],flush=True)


if __name__=='__main__':
    main()
