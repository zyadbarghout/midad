"""Typeset the checked page maps in Naskh. Retain the existing page boundaries."""
import io
import json
import re
import sys
import hashlib
import unicodedata
from functools import lru_cache
from itertools import groupby
from pathlib import Path
from unittest.mock import patch

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/'.tools/corpus-python'))
import uharfbuzz as hb
import pypdfium2 as pdfium
from fontTools.ttLib import TTFont
from fontTools.varLib.instancer import instantiateVariableFont
from fontTools.pens.ttGlyphPen import TTGlyphPen
from reportlab.pdfbase import pdfmetrics,ttfonts
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.colors import HexColor

ROOM=ROOT/'reading-room'
W,H=600,850
WIDTH=494
INK='#211e19'
GREEN='#17483c'
GOLD='#a58146'
load=lambda f:json.loads(f.read_text('utf8'))


class ArabicFont:
    """Combine positioning marks with base outlines, mapping each cluster back to Unicode."""
    def __init__(self):
        raw=(ROOM/'naskh.ttf').read_bytes()
        self.face=hb.Font(hb.Face(raw))
        self.ttf=instantiateVariableFont(TTFont(io.BytesIO(raw),recalcTimestamp=False),{'wght':400})
        assert self.ttf['head'].unitsPerEm==1000
        self.names=self.ttf.getGlyphOrder()[:]
        self.widths={}
        self.codes={}
        self.unicode={}
        self.space=self.ttf['hmtx'][self.ttf.getBestCmap()[32]][0]
        self.cmap_builder=ttfonts.makeToUnicodeCMap

    def shape_run(self,word):
        buffer=hb.Buffer()
        buffer.add_str(word)
        buffer.guess_segment_properties()
        hb.shape(self.face,buffer)
        items=list(zip(buffer.glyph_infos,buffer.glyph_positions))
        boundaries=sorted({i.cluster for i,_ in items}|{len(word)})
        ends=dict(zip(boundaries,boundaries[1:]))
        for at,cluster in groupby(items,key=lambda pair:pair[0].cluster):
            chars=word[at:ends[at]]
            pieces=[]
            advance=0
            for glyph,pos in cluster:
                if not glyph.codepoint: raise ValueError(f'Missing glyph in {word}')
                pieces.append((self.names[glyph.codepoint],advance+pos.x_offset,pos.y_offset))
                advance+=pos.x_advance
            key=chars,tuple(pieces),advance
            if key not in self.codes:
                code=0xe000+len(self.codes)
                if code>0xf8ff:raise ValueError('Too many glyph variants')
                pen=TTGlyphPen(self.ttf['glyf'])
                for name,x,y in pieces:pen.addComponent(name,(1,0,0,1,x,y))
                name=f'cluster{code}'
                glyph=pen.glyph()
                self.ttf['glyf'][name]=glyph
                glyph.recalcBounds(self.ttf['glyf'])
                self.ttf['hmtx'][name]=(advance,glyph.xMin)
                for table in self.ttf['cmap'].tables:
                    if table.isUnicode() and table.format in (4,12):table.cmap[code]=name
                self.codes[key]=chr(code)
                self.widths[chr(code)]=advance
                self.unicode[code]=chars
            yield self.codes[key]

    @lru_cache(maxsize=None)
    def shape(self,word):
        runs=re.findall(r'[0-9٠-٩]+|[a-zA-Z]+|[^0-9٠-٩a-zA-Z]+',word)
        shown=''.join(c for run in reversed(runs) for c in self.shape_run(run))
        return shown,sum(self.widths[c] for c in shown)

    def cmap(self,name,subset):
        original=self.cmap_builder(name,subset)
        def entry(m):
            code=int(m[2],16)
            return m[1]+self.unicode.get(code,chr(code)).encode('utf-16be').hex().upper()+'>'
        return re.sub(r'^(<[0-9A-F]{2}> <)([0-9A-F]{4})>$',entry,original,flags=re.M)

    def register(self):
        data=io.BytesIO()
        self.ttf.save(data)
        data.seek(0)
        pdfmetrics.registerFont(ttfonts.TTFont('Book',data,shapable=False))


def tokens(text):
    text=unicodedata.normalize('NFKC',text)
    return re.findall(r'[^\W\d_]+|\d+',''.join(c for c in text if not unicodedata.combining(c)))


def lines(font,words,size):
    row=[]
    width=0
    for glyphs,length in words:
        if row and (width+font.space+length)*size>WIDTH*1000:
            yield row,width
            row=[];width=0
        width+=length+(font.space if row else 0)
        row.append(glyphs)
    if row:yield row,width


def make_page(c,font,book,page):
    number=page['page']
    def write(text,x,y,size,color=GREEN,align='center'):
        shaped=' '.join(font.shape(word)[0] for word in reversed(text.split()))
        c.setFillColor(HexColor(color))
        c.setFont('Book',size)
        getattr(c,{'left':'drawString','right':'drawRightString','center':'drawCentredString'}[align])(x,y,shaped)
    c.setFillColor(HexColor('#fffdf7'));c.rect(0,0,W,H,fill=1,stroke=0)
    c.setStrokeColor(HexColor(GOLD));c.setLineWidth(.65)
    for y in (790,59):
        c.line(50,y,289,y);c.line(311,y,550,y)
        c.saveState();c.translate(300,y);c.rotate(45)
        c.setFillColor(HexColor(GOLD));c.rect(-3,-3,6,6,fill=1,stroke=0)
        c.rect(-5,-5,10,10);c.restoreState()
    write(book['title'],548,803,17,align='right')
    write(book['author'],52,803,14,align='left')
    write(str(number),300,29,17)
    write('مداد',548,30,14,align='right')
    c.setFont('Helvetica',7.5);c.setFillColor(HexColor(GREEN));c.drawString(52,32,'OpenITI  /  CC BY-NC-SA 4.0')
    source=page['text'].split()
    content=[font.shape(word) for word in source]
    for step in range(66,39,-1):
        size=step/4
        rows=list(lines(font,content,size))
        # PDFium interprets an attached hyphen on the right edge as a line join.
        if (len(rows)-1)*size*1.52<=673 and not any(
            len(row[0])>1 and font.unicode[ord(row[0][-1])]=='-' for row,_ in rows
        ):break
    leading=min(1.86*size,673/max(1,len(rows)-1))
    if leading<size*1.42:raise ValueError(f'Dense page {number}')
    c.setFillColor(HexColor(INK))
    for j,(row,width) in enumerate(rows):
        extra=WIDTH-width*size/1000
        if extra<-.01:raise ValueError(f'Long word on page {number}')
        stretch=extra/max(1,len(row)-1)
        if j==len(rows)-1 or stretch>size*.33:stretch=0
        x=53+extra-stretch*(len(row)-1)
        line=c.beginText(x,760-j*leading)
        line.setFont('Book',size);line.setWordSpace(stretch)
        line.textOut(' '.join(reversed(row)))
        line.setWordSpace(0);c.drawText(line)
    c.showPage()
    return size


def main():
    font=ArabicFont()
    books=load(ROOM/'collection.json')
    if sys.argv[1:]:books=[b for b in books if b['id'] in sys.argv[1:]]
    if not books:raise ValueError('Unknown edition')
    vocabulary=set('مداد 0 1 2 3 4 5 6 7 8 9'.split())
    for b in books:
        vocabulary.update((b['title']+' '+b['author']).split())
        for page in load(ROOM/(b['id']+'.json')):
            vocabulary.update(page['text'].split())
            vocabulary.add(str(page['page']))
    for word in sorted(vocabulary):font.shape(word)
    print(len(vocabulary),'words',len(font.codes),'clusters',flush=True)
    font.register()
    report=[]
    for b in books:
        target=ROOM/(b['id']+'.pdf')
        pages=load(ROOM/(b['id']+'.json'))
        out=io.BytesIO()
        c=Canvas(out,pagesize=(W,H),pageCompression=1,invariant=1)
        c.setViewerPreference('Direction','R2L')
        c.setTitle(b['title']);c.setAuthor(b['author'])
        c.setSubject('Midad study edition | OpenITI | CC BY-NC-SA 4.0 | '+b['version'])
        sizes=[make_page(c,font,b,p) for p in pages]
        with patch.object(ttfonts,'makeToUnicodeCMap',font.cmap):c.save()
        payload=out.getvalue()
        with pdfium.PdfDocument(payload) as doc:
            assert len(doc)==len(pages)
            for i,page in enumerate(pages):
                leaf=doc[i]
                txt=leaf.get_textpage()
                parsed=txt.get_text_bounded(0,68,W,784)
                if tokens(parsed)!=tokens(page['text']):
                    raise ValueError(f'PDF text extraction failed {b["id"]} {i+1}')
                txt.close();leaf.close()
        target.write_bytes(payload)
        report.append(dict(id=b['id'],pages=len(pages),normalizedWordMatch=True,bytes=len(payload),sha256=hashlib.sha256(payload).hexdigest(),
                           minimumPointSize=min(sizes),maximumPointSize=max(sizes)))
        print(b['id'],len(pages),len(payload),min(sizes),flush=True)
    if not sys.argv[1:]:
        (ROOT/'artifacts/print-editions.json').write_text(json.dumps(report,indent=2),'utf8')


if __name__=='__main__':main()
