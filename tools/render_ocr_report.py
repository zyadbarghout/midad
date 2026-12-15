"""Make a self-contained, reviewable before/after artifact from actual results."""
import base64
import html
import json
from pathlib import Path

root=Path(__file__).resolve().parents[1]
data=json.loads((root/'artifacts/ocr-comparison-0.7.json').read_text(encoding='utf-8'))
image=base64.b64encode((root/'.tools/ocr-reference-crop.png').read_bytes()).decode()
selected='Qari NF4'
cards=[]
for label,name in [('Previous OCR','Tesseract'),('Detailed Arabic OCR',selected)]:
    row=data['engines'][name]
    cards.append(f'<section><h2>{label}</h2><p>{html.escape(name)} · {row["character_error_rate"]:.1%} normalized character error</p><article lang="ar" dir="rtl">{html.escape(row["text"])}</article></section>')
rows=''.join(f'<tr><td>{html.escape(name)}</td><td>{row["character_error_rate"]:.1%}</td><td>{row["word_error_rate"]:.1%}</td><td>{"Completed" if row["completed"] else "Incomplete"}</td></tr>' for name,row in data['engines'].items())
page='''<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Midad OCR comparison</title><style>
*{box-sizing:border-box}body{margin:0;background:#f8f5ef;color:#28283e;font:16px/1.65 system-ui,sans-serif}main{max-width:1500px;margin:auto;padding:36px}h1,h2{font-family:Georgia,serif;font-weight:400}h1{font-size:38px;margin-bottom:8px}.comparison{display:grid;grid-template-columns:1fr 1fr 1fr;gap:22px;align-items:start}section{padding:22px;border:1px solid #dfd8cf;background:white;border-radius:12px;min-width:0}section h2{margin:0}img{width:100%;height:auto}article{font:25px/2.1 'Traditional Arabic',serif;white-space:pre-wrap;overflow-wrap:anywhere}table{border-collapse:collapse;width:100%;font-size:14px}td,th{padding:10px;text-align:left;border-bottom:1px solid #ddd}summary{cursor:pointer;font-weight:bold}details{margin-top:26px}@media(max-width:900px){main{padding:18px}.comparison{grid-template-columns:1fr}table{font-size:12px}td,th{padding:6px}}
</style><main><h1>Reading the actual scan</h1><p>Al-Ajurrumiyyah · PDF page 15 · Midad 0.7.0</p><p>The new local recognizer makes fewer character errors, but many words still need correction. This is one manually checked body crop. Scores ignore diacritics and punctuation; they do not establish whole-book accuracy.</p><div class="comparison"><section><h2>Original image</h2><p>The recognizers received this image without a reference transcript.</p><img alt="Historical Arabic evaluation passage" src="data:image/png;base64,'''+image+'"></section>'+''.join(cards)+'</div><details><summary>All measured candidates</summary><table><thead><tr><th>Pipeline</th><th>Character error</th><th>Word error</th><th>Completion</th></tr></thead><tbody>'+rows+'</tbody></table><p>Inserted words can make word error exceed 100%. See OCR_REVIEW.md for conditions, full-page checks and rejected candidates.</p></details><details><summary>Manually transcribed reference</summary><article lang="ar" dir="rtl">'+html.escape(data['sample']['reference'])+'</article></details></main></html>'
(root/'artifacts/ocr-comparison-0.7.html').write_text(page,encoding='utf-8')
print('Created self-contained OCR comparison report.')
