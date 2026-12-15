"""Download pinned transcriptions, create readable PDFs and check every extracted word."""
import argparse
import hashlib
import json
import re
import sys
import textwrap
import unicodedata
import urllib.request
from pathlib import Path

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT));sys.path.insert(0,str(ROOT/'.tools/corpus-python'))
from voice_service.study_corpus import manifest,corpus_root,parse_text,words,digest


def extract_study_page(page):
    from pypdf._cmap import get_encoding
    from bidi.algorithm import get_display
    fonts=page['/Resources']['/Font'];maps={};font=None;size=0;parts=[]
    # shortcut: these are our simple glyph-mapped PDF runs; arbitrary uploaded PDFs use the normal reader.
    for operands,operator in page.get_contents().operations:
        if operator==b'Tf':font=str(operands[0]);size=float(operands[1])
        elif operator==b'Tj' and size==12.5:
            if font not in maps:maps[font]=get_encoding(fonts[font].get_object())
            encoding,cmap=maps[font];value=operands[0]
            raw=value.original_bytes if hasattr(value,'original_bytes') else bytes(value)
            decoded=raw.decode(encoding) if isinstance(encoding,str) else ''.join(encoding.get(code,chr(code)) for code in raw)
            glyphs=''.join(cmap.get(char,char) for char in decoded)
            parts.append(get_display(glyphs))
    return ' '.join(unicodedata.normalize('NFKC',' '.join(parts)).split())


def download(book,key,suffix,config,root):
    path=root/'sources'/(book['id']+suffix)
    expected=book['sha256' if key=='path' else 'metadataSha256']
    if path.exists():
        if digest(path)!=expected:raise ValueError('Cached source changed: '+str(path))
        return path.read_text(encoding='utf-8')
    url=f"https://raw.githubusercontent.com/OpenITI/RELEASE/{config['revision']}/{book[key]}"
    with urllib.request.urlopen(urllib.request.Request(url,headers={'User-Agent':'MidadStudyPrototype/1.0'}),timeout=60) as response:data=response.read(12*1024*1024+1)
    if len(data)>12*1024*1024 or hashlib.sha256(data).hexdigest()!=expected:raise ValueError('Source integrity failed: '+book['id'])
    path.write_bytes(data);return data.decode('utf-8')


def build(book,config,root,font):
    import arabic_reshaper
    from bidi.algorithm import get_display
    from reportlab.pdfgen import canvas
    from reportlab.pdfbase import pdfmetrics
    from reportlab.pdfbase.ttfonts import TTFont
    from reportlab.lib.pagesizes import A4
    from pypdf import PdfReader
    source=download(book,'path','.txt',config,root);metadata=download(book,'metadata','.yml',config,root)
    segments,quality=parse_text(source)
    issue=re.search(r'^90#VERS#ISSUES###:\s*(.*)',metadata,re.M)
    issues=issue[1].split(', ') if issue and 'formalized issues' not in issue[1] else ['UPSTREAM_REVIEW_NOT_RECORDED']
    reshape=arabic_reshaper.ArabicReshaper(configuration={'delete_harakat':False,'shift_harakat_position':True,'support_ligatures':False})
    visual=lambda text:get_display(reshape.reshape(text))
    pdfmetrics.registerFont(TTFont('StudyArabic',str(font)))
    width,height=A4;body_width=width-104;lines=[]
    for segment in segments:
        pending=textwrap.wrap(segment['text'],width=82,break_long_words=False,break_on_hyphens=False)
        for line in pending:
            if pdfmetrics.stringWidth(visual(line),'StudyArabic',12.5)>body_width:
                lines.extend((s,segment['sourceRef']) for s in textwrap.wrap(line,width=58,break_long_words=False,break_on_hyphens=False))
            else:lines.append((line,segment['sourceRef']))
    pages=[];pdf_path=root/'pdfs'/(book['id']+'.pdf')
    output=canvas.Canvas(str(pdf_path),pagesize=A4,invariant=1,pageCompression=1)
    output.setViewerPreference('Direction','R2L')
    output.setTitle(book['title']+' · Midad study edition');output.setAuthor('OpenITI / Midad');output.setSubject(config['license']+'; source '+book['version'])
    for start in range(0,len(lines),30):
        content=lines[start:start+30];number=len(pages)+1;text='\n'.join(line for line,_ in content)
        refs=list(dict.fromkeys(ref for _,ref in content if ref))
        output.setFont('StudyArabic',15);output.drawRightString(width-52,height-45,visual(book['title']))
        output.setFont('Helvetica',8);output.drawString(52,height-63,'Midad digital study edition | New pagination | Page '+str(number))
        output.setFont('StudyArabic',12.5);y=height-100
        for line,_ in content:
            shown=visual(line)
            if pdfmetrics.stringWidth(shown,'StudyArabic',12.5)>body_width:raise ValueError('A source line does not fit its PDF page.')
            x=width-52
            for word in line.split():
                # Logical text runs keep numerals and parenthetical phrases in source order.
                for run in re.findall(r'\d+|[^\d]+',word):
                    shown=visual(run);output.drawRightString(x,y,shown)
                    x-=pdfmetrics.stringWidth(shown,'StudyArabic',12.5)
                x-=pdfmetrics.stringWidth(' ','StudyArabic',12.5)
            y-=20
        output.setFont('Helvetica',7);output.drawString(52,42,book['version'])
        output.drawString(52,30,config['license']+' | Source references: '+(', '.join(refs[:4]) or 'Not supplied'))
        output.showPage();pages.append({'page':number,'text':text,'sourceRefs':refs})
    output.save()
    mismatches=[];extracted_words=0
    with pdf_path.open('rb') as stream:
        pdf=PdfReader(stream)
        if len(pdf.pages)!=len(pages):raise ValueError('Unexpected PDF page count.')
        for index,page in enumerate(pages):
            actual=extract_study_page(pdf.pages[index])
            expected=words(page['text']);observed=words(actual);extracted_words+=len(observed)
            if expected!=observed:mismatches.append({'page':index+1,'expected':len(expected),'extracted':len(observed)})
            page['text']=actual
    if mismatches:
        (root/(book['id']+'-fidelity-errors.json')).write_text(json.dumps(mismatches,indent=2),encoding='utf-8')
        raise ValueError(f"{book['id']}: {len(mismatches)} pages changed source words during PDF extraction.")
    expected_all=words(' '.join(s['text'] for s in segments));actual_all=words(' '.join(p['text'] for p in pages))
    if expected_all!=actual_all:raise ValueError('Corpus pagination lost or reordered source words.')
    pages_path=root/'pages'/(book['id']+'.json');pages_path.write_text(json.dumps(pages,ensure_ascii=False),encoding='utf-8')
    return {'id':book['id'],'pages':len(pages),'words':extracted_words,'pdfBytes':pdf_path.stat().st_size,'pdfSha256':digest(pdf_path),'textSha256':digest(pages_path),'parser':'pypdf glyph maps in logical content order','normalizedWordFidelity':1.0,'editoriallyVerified':False,'sourceIssues':issues,**quality}


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--book');parser.add_argument('--font',type=Path,default=Path('C:/Windows/Fonts/arial.ttf'));args=parser.parse_args()
    # shortcut: this local pilot uses Windows Arial; bundle a licensed font for portable corpus builds.
    if not args.font.is_file():parser.error('Pass --font with a TrueType font that supports Arabic.')
    root=corpus_root();config=manifest()
    for name in ['sources','pdfs','pages']:(root/name).mkdir(parents=True,exist_ok=True)
    report_path=root/'report.json';results=json.loads(report_path.read_text(encoding='utf-8'))['books'] if report_path.exists() else []
    chosen=[b for b in config['books'] if not args.book or b['id']==args.book]
    if not chosen:parser.error('Unknown book identifier.')
    for book in chosen:
        result=build(book,config,root,args.font);results=[r for r in results if r['id']!=book['id']]+[result]
        report={'format':'midad-study-corpus-report','revision':config['revision'],'normalization':'NFKC; remove combining marks; compare letters and numbers in order. Punctuation/layout are excluded.','books':results}
        temporary=report_path.with_suffix('.tmp');temporary.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8');temporary.replace(report_path)
        print(json.dumps(result,ensure_ascii=True),flush=True)


if __name__=='__main__':main()
