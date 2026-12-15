"""Recognize bounded text regions at readable resolution, not a shrunken whole page."""
import time
import threading
from PIL import ImageOps,Image
from .vision_ocr import fast_vision_ocr,PADDLE_REVISION,available as vision_available

MODEL_ID='PaddleOCR-VL-1.6 / text-region pipeline'
REVISION=PADDLE_REVISION+':regions-1'

def text_regions(image,max_regions=8):
    """Cut at horizontal whitespace. Do not infer text or use a book reference."""
    import numpy as np
    gray=ImageOps.autocontrast(image.convert('L'),cutoff=.5)
    pixels=np.asarray(gray);height,width=pixels.shape
    # Ignore scanner edges; retain marginal text and page numbers.
    left=max(1,int(width*.025));right=max(left+1,int(width*.975))
    ink=(pixels[:,left:right]<155).mean(axis=1)
    active=ink>.009
    runs=[];start=None
    for i,value in enumerate(active):
        if value and start is None:start=i
        elif not value and start is not None:runs.append([start,i]);start=None
    if start is not None:runs.append([start,height])
    merged=[];gap=max(3,int(height*.004))
    for a,b in runs:
        if merged and a-merged[-1][1]<=gap:merged[-1][1]=b
        else:merged.append([a,b])
    merged=[r for r in merged if r[1]-r[0]>max(2,height*.002)]
    gray.close()
    if not merged:return []
    # Keep each group below roughly a quarter-page. This preserves small Arabic
    # glyphs when the vision processor applies its own physical pixel limit.
    groups=[];current=[]
    for line in merged:
        if current and (line[1]-current[0][0]>height*.23 or len(current)>=5):groups.append(current);current=[]
        current.append(line)
    if current:groups.append(current)
    while len(groups)>max_regions:
        i=min(range(len(groups)-1),key=lambda i:groups[i+1][-1][1]-groups[i][0][0]);groups[i:i+2]=[groups[i]+groups[i+1]]
    padding=max(4,int(height*.004))
    return [(0,max(0,g[0][0]-padding),width,min(height,g[-1][1]+padding)) for g in groups]

class LayoutOCR:
    model_id=MODEL_ID
    revision=REVISION
    provider='paddle'
    def __init__(self):self.lock=threading.Lock()
    def recognize(self,image,stop=None,progress=None):
        if not vision_available('paddle'):raise RuntimeError('Install the Arabic region OCR model: tools/setup-ocr.ps1 -Model paddle.')
        began=time.monotonic();parts=[]
        regions=text_regions(image)
        if not regions:return '',None,0
        with self.lock:
            for index,bounds in enumerate(regions):
                if stop is not None and stop.is_set():raise RuntimeError('Extraction paused.')
                if progress:progress(index+1,len(regions))
                crop=image.crop(bounds)
                try:
                    # Mild contrast correction retains the source glyphs. No
                    # language-model rewrite, spelling repair or invented text.
                    prepared=ImageOps.autocontrast(crop.convert('RGB'),cutoff=.3)
                    try:text,_,_=fast_vision_ocr.recognize(prepared,stop=stop)
                    finally:prepared.close()
                    if text.strip():parts.append(text.strip())
                finally:crop.close()
        return '\n\n'.join(parts),None,round(time.monotonic()-began,2)

layout_ocr=LayoutOCR()
