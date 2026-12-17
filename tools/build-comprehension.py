"""Assemble Qwen questions, flag weak drafts and verify each supporting excerpt."""
import argparse, json, re, unicodedata
from collections import Counter
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
ROOM=ROOT/'reading-room'
CACHE=ROOT/'.tools/qwen-drafts'
BANK=ROOM/'comprehension'
load=lambda path:json.loads(path.read_text('utf8'))

# Editorial revisions to Qwen drafts. Both delimiters belong to the excerpt.
edits={
    ('muwatta',1):[
        ('ما الذي اعترض عليه أبو مسعود الأنصاري في تصرّف المغيرة بن شعبة؟','أن المغيرة','يا مغيرة،'),
        ('كيف وصفت عائشة موضع الشمس حين كان النبي يصلي العصر؟','ولقد حدثتني عائشة','قبل أن تظهر.'),
        ('كيف بيّن النبي للسائل وقت صلاة الصبح بصلاته في يومين متتاليين؟','جاء رجل إلى','ما بين هذين وقت».')],
    ('riyad',1):[
        ('ما الغاية من خلق الجن والإنس، وما الذي يترتب عليها في نظر المؤلف؟','وما خلقت','بالزهادة,'),
        ('بم شبّه الشاعر الدنيا والأعمال الصالحة، وكيف ربط بينهما؟','إن لله عبادا','فيها سفنا'),
        ('ما الذي أراد المؤلف أن يحققه للقارئ بجمع هذا المختصر؟','فرأيت أن أجمع','وطهارات القلوب')],
    ('alfiyya',25):[
        ('بأي صفات مدح الشاعر الآل في الشطر الأول؟','وآله','البررة'),
        ('بأي لفظين وصف الشاعر الصحب في الشطر الثاني؟','وصحبه','الخيرة'),
        ('من الفئتان اللتان جمعهما الشاعر في ختام الألفية؟','وآله','الخيرة')]
}

def norm(text):
    return ' '.join(re.findall('[ء-غف-ي]+',''.join(c for c in unicodedata.normalize('NFKD',text) if not unicodedata.combining(c))))

stop=set(norm('ما الذي ماذا كيف لماذا متى هذا هذه على عند الذي التي بالنسبة ورد حيث قال النص المقطع منه عليه وفق حسب إذا فيه هناك الشيء حول الله رسول صلى وسلم رضي عنه عنه كان يكون وما هو هي الذين كما ذكر تحدث عنه هنا قيل بذلك فقال إلى بعد قبل بين فعل عندما الأمر قام لذلك').split())
def keywords(text):
    return {re.sub('^(?:[وفب]?ال|[وف])','',w) for w in norm(text).split() if len(w)>=3 and w not in stop}

def inspect(d,used):
    q=d['prompt'].strip().replace('ما هو الذي ','ما الذي ').replace('ما هو ما ','ما ').replace('ما هو معنى ','ما معنى ')
    d['prompt']=q
    a=norm(q);b=norm(d['quote'])
    key=keywords(q);shared=key&keywords(d['quote'])
    if a in used:return 'repeat'
    if not q.endswith('؟') or len(q.split())<5 or q.count('«')!=q.count('»'):return 'form'
    if re.search(r'(?:قول|قال|يقول) الله صلى|النبي رضي الله|محمد بن علي|يا رسول الله؟$|ما معنى قول النبي صلى الله عليه وسلم في الحديث',q):return 'attribution'
    if len(q)>=88 or re.search('النبي محمد بن |رأى رضي الله|قول الشاعر في البيت؟|من هو الشخص الذي|فعل الشخص في النص',q):return 'wording'
    if any(w in a and w not in b for w in ('ابراهيم','موسي','يوسف','سليمان','اسماعيل','يعقوب','جبريل','عيسي','فرعون','قريش','عائشه','هريره','عثمان','معاويه','داود','سفيان','قريظه','خالد','الانصار')):return 'name'
    if ('النبي ' in a or 'رسول الله' in a) and not re.search('النبي|رسول|صلي الله|محمد|نبي|ﷺ',b):return 'attribution'
    if a in b or (len(a.split())>5 and a.partition(' ')[2] in b):return 'echo'
    if not shared or (len(key)>=5 and len(shared)<2):
        roots={k[:4] for k in key if len(k)>=4}
        if not (roots&{k[:4] for k in keywords(d['quote'])}):return 'vague'
    if re.search(r'(?:.*(?:الراوي|رقم الحديث|عنوان الفصل|النص المذكور|في أي صفحة|السند|الإسناد).*|السند|الإسناد|إسناده|الراوي|رقم الحديث|عنوان الفصل|النص المذكور|في أي صفحة|في هذا المقطع فقط|ماذا ماذا|الذي الذي|ماذا ما |ما هي ما |ما الذي ما |ما معنى ما معنى|وفقًا للمقطع فقط|(?: في| عن| من| إلى| على| أو| ثم| الذي| التي| عندما| أن| إذا| هذا| يا| كما| كان| لم| قال| هو| بن| لا| و| بما| قبل| إن| إلا)؟)$',q):return 'wording'
    if any(w==v for w,v in zip(a.split(),a.split()[1:]) if len(w)>2):return 'repeat-word'

def widen(text,quote):
    # Avoid beginning/ending halfway through a sentence when showing evidence.
    a=text.index(quote);b=a+len(quote)
    start=max(0,a-120)
    last=list(re.finditer(r'[.؟!]\s+',text[start:a]))
    if last:a=start+last[-1].end()
    elif start>0:a=text.find(' ',start,a)+1 or a
    else:a=0
    if text[b-1] not in '.؟!':
        end=re.search(r'[.؟!](?= |$)',text[b:b+150])
        if end:b+=end.end()
        else:
            stop=text.find(' ',b+90)
            b=len(text) if stop<0 else stop
    return text[a:b].strip()

def main():
    parser=argparse.ArgumentParser()
    parser.add_argument('--check',action='store_true')
    parser.add_argument('--retry-list',type=Path,default=ROOT/'.tools/retry.txt')
    args=parser.parse_args()
    cache={}
    for path in CACHE.glob('*.json'):
        if not re.search(r'-[012]-\d+\.json$',path.name):continue
        try:d=load(path)
        except (json.JSONDecodeError,PermissionError):continue
        cache.setdefault((d['book'],d['page'],d['part']),[]).append(d)
    openings=load(ROOT/'tools/edited-openings.json')
    corrections=load(ROOT/'tools/edited-prompts.json')
    retries=[];stats=Counter();books={};problems=[]
    for book in load(ROOM/'collection.json'):
        k=book['id'];rows=books[k]=[]
        for page in load(ROOM/(k+'.json')):
            text=page['text'];n=page['page'];used=set();row=[]
            rows.append(row)
            if n==1 and k in openings:
                for card in openings[k]:
                    assert card['quote'] in text
                    row.append(dict(prompt=card['prompt'],quote=widen(text,card['quote'])))
                    stats['edited']+=1
                continue
            if (k,n) in edits:
                for q,left,right in edits[k,n]:
                    a=text.index(left)
                    row.append(dict(prompt=q,quote=text[a:text.index(right,a)+len(right)]))
                    stats['edited']+=1
                continue
            for part in range(3):
                key=f'{k}-{n}-{part}'
                if key in corrections:
                    card=corrections[key]
                    assert card['quote'] in text
                    row.append(dict(prompt=card['prompt'],quote=widen(text,card['quote'])))
                    used.add(norm(card['prompt']))
                    stats['edited']+=1
                    continue
                drafts=cache.get((k,n,part),[])
                if not drafts:
                    stats['missing']+=1;continue
                for d in sorted(drafts,key=lambda d:d['attempt']):
                    reason=inspect(d,used)
                    if not reason:break
                else:
                    retries.append(f'{k}-{n}-{part}')
                    problems.append([retries[-1],reason,d['prompt'],d['quote']])
                    stats[reason]+=1;continue
                assert d['quote'] in text
                used.add(norm(d['prompt']))
                stats['attempt'+str(d['attempt'])]+=1
                row.append(dict(prompt=d['prompt'],quote=widen(text,d['quote'])))
    print(stats,'retry',len(retries))
    args.retry_list.write_text('\n'.join(retries),'utf8')
    args.retry_list.with_suffix('.json').write_text(json.dumps(problems,ensure_ascii=False),'utf8')
    if args.check:return
    if retries or stats['missing']:raise ValueError('incomplete bank')
    BANK.mkdir(exist_ok=True)
    for k,rows in books.items():
        assert all(len(row)==3 and len({norm(d['prompt']) for d in row})==3 for row in rows)
        (BANK/(k+'.json')).write_text(json.dumps(rows,ensure_ascii=False,separators=(',',':')),'utf8')
    pages=sum(len(rows) for rows in books.values())
    report=dict(model='qwen3:4b-instruct (Q4_K_M)',books=len(books),pages=pages,questions=pages*3,selection=stats,
        verification='Automated form, distinctness and exact evidence checks. Self-assessment, not semantic certification.')
    (ROOT/'artifacts/comprehension-report.json').write_text(json.dumps(report,indent=2)+'\n','utf8')

if __name__=='__main__':main()
