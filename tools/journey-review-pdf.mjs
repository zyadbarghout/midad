// Prints the review sheet of the learning game: node tools/journey-review-pdf.mjs
// Run it after every change to reading-room/journey.json, so the scholar reads what is played.
import {writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {open,wait} from '../tests/journey-play/browser.mjs';
const out=fileURLToPath(new URL('../reading-room/journey-review.pdf',import.meta.url)),b=await open({w:900,h:1200});
try{
  await b.go('journey-review.html');let count=0;for(let i=0;i<60&&!count;i++){await wait(250);count=await b.run(`await document.fonts.ready;return $$('.q').length`);}
  if(!count||b.errors.length)throw Error('The sheet did not load. '+(b.errors[0]||''));
  // The links would point at a server that is gone when the sheet is read.
  await b.run(`for(const a of $$('a'))a.outerHTML=a.innerHTML`);
  const {data}=await b.send('Page.printToPDF',{preferCSSPageSize:true,printBackground:true});
  writeFileSync(out,Buffer.from(data,'base64'));console.log(count+' points printed to reading-room/journey-review.pdf');
}catch(e){console.log(e.message);process.exitCode=1;}
await b.close();
