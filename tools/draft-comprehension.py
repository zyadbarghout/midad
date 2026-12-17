"""Draft open-ended comprehension prompts with Qwen against exact Arabic excerpts."""
import concurrent.futures as cf
import argparse, json, re, time, urllib.request, urllib.error
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ROOM=ROOT/'reading-room'
CACHE=ROOT/'.tools/qwen-drafts'
CACHE.mkdir(exist_ok=True,parents=True)
def load(p):return json.loads(p.read_text('utf8'))

PREFIX="""صغ سؤال فهم واحدا قصيرا ومحددا بالعربية لتلميذ قرأ النص. اجعل الجواب معلومة صريحة في المقطع وحده. اسأل عن مضمون القول أو الحدث أو الشرط لا عن السند. استخدم كلمات المقطع. لا تطلب تعليلا لم يذكره المؤلف. لا تكتب الجواب."""
GRAMMAR='root ::= ("ما الذي " | "ما معنى " | "ما المقصود " | "ما حكم " | "ما الفرق " | "ما موقف " | "ما صفة " | "ما أثر " | "ما الشرط " | "ما وجه " | "ما الدليل " | "ما الفعل " | "ما سبب " | "ما الأمر " | "ما نتيجة " | "ما علاقة " | "ما مضمون " | "ماذا " | "متى " | "كيف " | "من " | "أي " | "بم " | "أين " | "فيم " | "علام " | "لماذا " | "بأي " | "كم " | "لمن " | "على من ") [ء-ي ،ـً-ْ«»0-9]{15,81} "؟"'

def passages(text,attempt=0):
    words=list(re.finditer(r'\S+',text))
    n=len(words)
    length=min(30,max(7,n//3))
    if n<12:return []
    fragments=[]
    for part in range(3):
        best=None
        lo=part*n//3
        hi=(part+1)*n//3
        for i in range(max(0,lo-3),max(lo+1,hi-length+4),3):
            end=min(n,i+length)
            quote=text[words[i].start():words[end-1].end()]
            if any(quote==prior for prior in fragments):continue
            score=len(quote)*.03-abs(i+length*.5-(lo+hi)/2)*.025
            score-=len(re.findall(r'[0-9|#@$^*]|\[ص|(?:^| )(?:بن|ابن|أبي|رضي|حدثنا|ثنا|أخبرنا|حدثني|سند|عن|رواه|إسناده|وصححه|أخرجه|بنت|نا)(?= )',quote))*1.6
            score+=len(re.findall(r'(?:^| )(?:إذا|فإن|وإن|حتى|لأن|قال|كان|يجوز|يجب|فقال|الذي|فمن|فلا|على|إلا|يعني|مثل|لأنه|كما|منع|بين|فإذا|ولو|ما|بأن|أما)(?= )',quote))*1.4
            if i==0 or re.search('[.،:؟»]$',words[i-1].group()):score+=2
            if end==n or re.search('[.،؟»]$',words[end-1].group()):score+=2
            if attempt:score+=((i*37+attempt*13)%31)/3
            if best is None or score>best[0]:best=score,quote
        if best:fragments.append(best[1])
    return fragments

def draft(task):
    book,number,part,quote,attempt=task
    content=re.sub(r'\s+',' ',re.sub(r'[|$#^*]+|\[ص: *[0-9]+ *\]', ' ',quote))
    instruction=PREFIX if not attempt else "اكتب سؤال فهم محددا ومفيدا عن مضمون النص. اذكر اسم الشخص أو الموضوع صراحة. يجب أن يكون الجواب في النص. لا تنسخ سؤالا منه. اكتب السؤال فقط."
    if attempt>=7:
        instruction="ضع سؤال فهم دقيقا عن موضوع النص بعبارة موجزة من ثماني كلمات. تجنب ذكر أسماء الأشخاص أو نسبة القول لأحد. اسأل عن شرط أو نتيجة أو وصف ورد في النص حرفيا. لا تذكر الجواب."
    prompt='<|im_start|>system\n'+instruction+'<|im_end|>\n<|im_start|>user\n'+content+'<|im_end|>\n<|im_start|>assistant\n'
    payload=dict(prompt=prompt,n_predict=48,grammar=GRAMMAR,temperature=.18+attempt*.12 if attempt<7 else .35,cache_prompt=True,seed=713+number+attempt*47)
    req=urllib.request.Request(args.server+'/completion',data=json.dumps(payload).encode(),headers={'Content-Type':'application/json'})
    try:
        with urllib.request.urlopen(req,timeout=240) as r:result=json.load(r)
    except urllib.error.HTTPError as e:raise RuntimeError(e.read()[:250]) from None
    prompts=result['content'].strip().splitlines()
    out=dict(book=book,page=number,part=part,prompt=prompts[0] if prompts else '',quote=quote,attempt=attempt)
    path=CACHE/f"{book}-{number}-{part}-{attempt}.json"
    path.write_text(json.dumps(out,ensure_ascii=False),'utf8')
    return out

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('--server',default='http://127.0.0.1:11883')
    parser.add_argument('--workers',type=int,default=32)
    parser.add_argument('--retry-list',type=Path)
    parser.add_argument('--limit',type=int,default=0)
    parser.add_argument('--attempt',type=int,default=0)
    parser.add_argument('--books',nargs='*')
    args=parser.parse_args()
    books=sorted(load(ROOM/'collection.json'),key=lambda b:(b['id']!='muwatta',b['pages']))
    tasks=[]
    retry=set(args.retry_list.read_text('utf8').splitlines()) if args.retry_list else None
    targets={k.rsplit('-',1)[0] for k in retry} if retry else set()
    for b in books:
        name=b['id']
        if args.books and name not in args.books:continue
        for p in load(ROOM/(name+'.json')):
            if retry is not None and f"{name}-{p['page']}" not in targets:continue
            for part,quote in enumerate(passages(p['text'],args.attempt)):
                if retry is not None and f"{name}-{p['page']}-{part}" not in retry:continue
                if (CACHE/f"{name}-{p['page']}-{part}-{args.attempt}.json").exists():continue
                tasks.append((name,p['page'],part,quote,args.attempt))
            if args.limit and len(tasks)>=args.limit:break
        if args.limit and len(tasks)>=args.limit:break
    if args.limit:tasks=tasks[:args.limit]
    start=time.monotonic()
    def safe_draft(task):
        for retry in range(3):
            try:return draft(task)
            except Exception as e:
                if retry==2:print('Failed',task[:3],str(e)[:150],flush=True)
                time.sleep(1)
    with cf.ThreadPoolExecutor(args.workers) as pool:
        for i,out in enumerate(pool.map(safe_draft,tasks),1):
            if i%96==0 or i==len(tasks):print(i,len(tasks),round(time.monotonic()-start,1),out and out['book'],flush=True)
