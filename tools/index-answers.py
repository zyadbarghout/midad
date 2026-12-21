"""Generate single-page answer anchors from SHA-pinned scans in .tools/print-source."""
import hashlib
import itertools
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

import pymupdf
from rapidfuzz import fuzz

ROOM = Path('reading-room')
OUT = ROOM / 'answers'
OUT.mkdir(exist_ok=True)


def read(path):
    return json.loads((ROOM / (path+'.json')).read_text(encoding='utf8'))


def norm(text):
    text = unicodedata.normalize('NFKD', text).translate(str.maketrans('ىیةکؤئ', 'ييهكوي'))
    return re.sub('[^ء-غف-يک]', '', text)


def embedded(page):
    # The archive text layer stores Arabic in visual order.
    words = page.get_text('words')
    for _, line in itertools.groupby(words, lambda w: w[5:7]):
        for w in reversed(list(line)):
            rect = pymupdf.Rect(w[:4]) * page.rotation_matrix
            x, y = 10000/page.rect.width, 10000/page.rect.height
            yield w[4][::-1], round(rect.x0*x), round(rect.y0*y), round(rect.width*x), round(rect.height*y)


def grams(text):
    return {text[i:i+5] for i in range(len(text)-4)}


def boxes(coords):
    rows = []
    for x,y,w,h in coords:
        right, bottom = min(10000,x+w), min(10000,y+h)
        x,y = max(0,x),max(0,y)
        if right<=x or bottom<=y:
            continue
        if rows:
            a,b,c,d = rows[-1]
            if min(d,bottom)-max(b,y) > .25*min(d-b,bottom-y) and max(a-right,x-c)<350:
                rows[-1] = min(a,x),min(b,y),max(c,right),max(d,bottom)
                continue
        rows.append((x,y,right,bottom))
    return [[x,y,r-x,b-y] for x,y,r,b in rows]


def index(book, meta):
    path = Path('.tools/print-source') / (book+'_ocr.pdf')
    layers = {}
    inverted = defaultdict(set)

    def add(n, source, words):
        chars, coords = [], []
        for word,x,y,w,h in words:
            text = norm(word)
            chars.append(text)
            coords.extend([(x,y,w,h)]*len(text))
        text = ''.join(chars)
        layers[n,source] = text,coords
        for g in grams(text):
            inverted[g].add((n,source))

    if hashlib.sha256(path.read_bytes()).hexdigest()!=meta['sha256']:
        raise ValueError(f'Unexpected edition for {book}')
    with pymupdf.open(path) as doc:
        assert len(doc)==meta['count']
        for n,page in enumerate(doc,1):
            add(n,0,embedded(page))
    for n,words in enumerate(read('positions/'+book),1):
        if words:
            add(n,1,words)

    def match(q):
        if len(q)<18:
            return
        votes = Counter(key for g in grams(q) for key in inverted.get(g,()))
        hits = {}
        for key,v in sorted(votes.items(),key=lambda item:(-item[1],item[0]))[:8]:
            if v<2:
                break
            n,_ = key
            text,coords = layers[key]
            # Estimate the offset from shared fragments before fine alignment.
            offsets = Counter()
            for i in range(0,len(q)-4,3):
                g = q[i:i+5]
                pos = text.find(g)
                if pos>=0 and text.find(g,pos+1)<0:
                    offsets[(pos-i+6)//12] += 1
            if not offsets:
                continue
            offset = offsets.most_common(1)[0][0]*12
            margin = 12+len(q)//8
            left = max(0,offset-margin)
            window = text[left:offset+len(q)+margin]
            if fuzz.ratio(q,window)<45:
                continue
            a = fuzz.partial_ratio_alignment(q,window,score_cutoff=70)
            if not a:
                continue
            start,end = left+a.dest_start,left+a.dest_end
            excerpt = text[start:end]
            score = fuzz.ratio(q,excerpt)
            if score < (94 if len(q)<30 else 86 if len(q)<55 else 78):
                continue
            k = min(18,len(q)//3)
            if min(fuzz.ratio(q[:k],excerpt[:k]),fuzz.ratio(q[-k:],excerpt[-k:]))<65:
                continue
            rects = boxes(coords[start:end])
            if not rects or any(h>650 or w>9600 for x,y,w,h in rects):
                continue
            if score>hits.get(n,(0,))[0]:
                hits[n] = score,rects
        ranked = sorted(hits,key=lambda n:-hits[n][0])
        if ranked and (len(ranked)==1 or hits[ranked[0]][0]-hits[ranked[1]][0]>6):
            return ranked[0],hits[ranked[0]][1]

    bank = read('practice/'+book)
    questions = {c['id']:c['quote'] for group in bank['pages']+[u['questions'] for u in bank['chapters']] for c in group}
    for prefix,folder in [('q','comprehension'),('w','questions')]:
        for p,row in enumerate(read(folder+'/'+book),1):
            for i,c in enumerate(row):
                questions[f'{prefix}{p}-{i}'] = c['quote']
    answers = {key:hit for key,quote in questions.items() if (hit:=match(norm(quote)))}
    # Visually checked against the pinned Riyad scans, including vowel-heavy lines.
    if book=='riyad':
        anchors = {
            '12c60d91f99f783b': [27,[[888,2481,4728,302],[845,2811,8596,311],[1347,3152,8095,302]]],
            '68961da66580111f': [27,[[845,5652,5229,302],[6848,6002,2593,302]]],
            'ff7d8dc926060497': [27,[[831,6304,7249,292],[831,6615,8610,311],[3095,6946,6347,311]]],
            '0a3bfb52665c33c0': [28,[[1945,2326,7329,313]]],
            '8a5b2c84f04de505': [28,[[595,4985,7489,332],[6241,5347,3077,303]]],
            '400632224cea254e': [28,[[595,5357,5602,303],[8563,5699,769,274]]],
            '4d1a04a6033f7626': [28,[[595,6188,8200,313],[8171,6540,1161,293]]],
            'cf9cc2ddc203d67d': [30,[[629,2787,7586,314],[5457,3131,3757,304],[4186,3503,4500,294]]],
            'cce93dd5d932ffc4': [29,[[827,4737,5991,312],[827,5078,8573,312],[8060,5429,1341,292]]],
        }
        assert anchors.keys() <= questions.keys()
        answers.update(anchors)
    if book=='alfiyya':
        answers['3b75d3ac0c8ff583'] = [6,[[1150,3210,7100,335],[1150,3610,7100,335]]]
        answers['5ae2eabdef315ed7'] = [6,[[1150,4900,7100,335]]]
    if book=='nukhba':
        answers['f5c9e51e7b4933d7'] = [3,[[1050,960,7560,360],[6100,1330,3100,330]]]
    assert answers.keys() <= questions.keys()
    (OUT/(book+'.json')).write_text(json.dumps(answers,separators=(',',':'))+'\n',encoding='utf8',newline='\n')
    print(book,len(answers),len(questions),len(set(a[0] for a in answers.values())),flush=True)


if __name__=='__main__':
    scans = read('scans')
    for book in sys.argv[1:] or scans:
        index(book,scans[book])
