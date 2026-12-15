"""Exercise real corpus import, studied-page retrieval and local model generation."""
import argparse
import json
import os
import re
import sys
import tempfile
import time
from pathlib import Path
from unittest.mock import patch

ROOT=Path(__file__).resolve().parents[1];sys.path.insert(0,str(ROOT))


def main():
    parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--book');parser.add_argument('--topic-test',action='store_true');parser.add_argument('--output',type=Path,default=ROOT/'artifacts/expanded-prototype-validation.json');args=parser.parse_args()
    # A fresh temporary data directory uses the bundled, hash-checked editions.
    output=args.output
    with tempfile.TemporaryDirectory(prefix='midad-study-pilot-') as folder,patch.dict(os.environ,{'MIDAD_DATA_DIR':folder,'MIDAD_RESUME_OCR':'0'}):
        from fastapi import FastAPI
        from fastapi.testclient import TestClient
        from voice_service import documents,study_corpus,study_ai
        config=study_corpus.manifest();prepared={b['id']:b for b in study_corpus.prepared_books()}
        selected=[b for b in config['books'] if not args.book or b['id']==args.book]
        if not selected or any(b['id'] not in prepared for b in selected):parser.error('Prepare the selected study books first.')
        report={'revision':config['revision'],'model':study_ai.model_name(),'modelStatus':study_ai.status(),'scope':'Disposable local library; no private accounts or cloud providers','books':[],'limitations':['Normalized word fidelity excludes punctuation and combining marks.','Source transcriptions and AI answers require editorial assessment.','These PDFs have new study pagination; source edition references can be missing.']}
        app=FastAPI();app.include_router(study_corpus.router);app.include_router(study_ai.router);client=TestClient(app)
        failures=0
        try:
            for book in selected:
                started=time.monotonic();response=client.post('/api/library/corpus/'+book['id']+'/import');response.raise_for_status();doc=response.json()['document']
                item={'id':book['id'],'title':book['title'],'version':book['version'],'documentId':doc['id'],'pages':doc['pages'],'words':prepared[book['id']]['words'],'wordFidelity':prepared[book['id']]['normalizedWordFidelity'],'importSeconds':round(time.monotonic()-started,3)}
                assert doc['done']==doc['pages'] and doc['source']['corpusId']==book['id']
                studied=[min(2,doc['pages']),min(5,doc['pages'])];item['studiedPages']=sorted(set(studied))
                search_text=documents.store.page(doc['id'],studied[0])['text'];tokens=re.findall(r'[^\W\d_]{4,}',search_text)
                assert tokens,'Expected searchable Arabic text.'
                matches=study_ai.retrieve(documents.store,tokens[len(tokens)//2],doc['id'],False,page_numbers=studied)
                assert matches and all(s['page'] in studied for s in matches)
                item['retrievalPassed']=True
                refusal=client.post('/api/library/ai/progress-quiz',json={'document_id':doc['id'],'pages':studied,'topic':'zzzz_unread_future_topic'})
                assert refusal.status_code==400;item['noEvidenceRefusalPassed']=True
                if failures<2:
                    generated=[];real_generate=study_ai.generate
                    def capture(prompt,schema):
                        value=real_generate(prompt,schema);generated.append(value.model_dump());return value
                    started=time.monotonic()
                    with patch.object(study_ai,'generate',side_effect=capture):response=client.post('/api/library/ai/progress-quiz',json={'document_id':doc['id'],'pages':studied,'count':4 if args.topic_test else 1,'topic':tokens[len(tokens)//2] if args.topic_test else '','type':'choice'})
                    if args.topic_test:item['topic']=tokens[len(tokens)//2]
                    item['generation']={'status':response.status_code,'seconds':round(time.monotonic()-started,2),'response':response.json(),'modelOutput':generated}
                    if response.status_code==200:
                        data=response.json();assert data['cards'] and all(page in studied for page in data['usedPages'])
                        for card in data['cards']:
                            assert not card['verified'] and card['pdfId']==doc['id'] and card['page'] in studied
                            assert len(card['choices'])==4 and 0<=card['answer']<4
                            assert card['choices'][card['answer']] in card['quote']
                            text=documents.store.page(doc['id'],card['page'])['text']
                            assert re.search(r'\s+'.join(re.escape(w) for w in card['quote'].split()),text)
                        item['citationAndProgressPassed']=True;failures=0
                    elif response.status_code in {429,503}:failures+=1
                    else:failures=0
                else:item['generation']={'status':'not run','reason':'Two consecutive model availability failures; retrieval and refusal checks still ran.'}
                report['books'].append(item);output.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
                print(json.dumps({k:item[k] for k in ['id','pages','retrievalPassed','generation'] if k!='generation'}|{'generationStatus':item['generation']['status'],'generationSeconds':item['generation'].get('seconds')}),flush=True)
            report['completeCorpus']=len(report['books'])==len(config['books'])
            report['allRetrievalPassed']=all(b['retrievalPassed'] and b['noEvidenceRefusalPassed'] for b in report['books'])
            report['allGenerationPassed']=all(b.get('citationAndProgressPassed') for b in report['books'])
            output.write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding='utf-8')
        finally:documents.base_store.executor.shutdown(wait=True)
    print('Evidence saved to '+str(output),flush=True)


if __name__=='__main__':main()
