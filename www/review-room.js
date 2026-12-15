import {escapeHTML as esc} from './state.js';
import {getEdition} from './editions.js';
import {getLesson} from './content.js';
import {quizBuilderPanel,mountQuizBuilder} from './quiz-builder.js';

const DAY=86400000;
export function scheduleCard(previous,rating,now=Date.now()){
  if(!['again','hard','good','easy'].includes(rating))throw Error('Choose a recall rating.');
  const old=previous||{intervalDays:0,repetitions:0,lapses:0},interval=old.intervalDays||0;
  const days=rating==='again'?10/1440:rating==='hard'?(interval?Math.max(1,interval*1.2):1):rating==='good'?(interval?Math.max(2,interval*2.5):2):(interval?Math.max(4,interval*3.5):4);
  const intervalDays=Math.min(36500,days);
  return {dueAt:now+intervalDays*DAY,intervalDays,repetitions:old.repetitions+1,lapses:old.lapses+(rating==='again'?1:0),lastRating:rating};
}
export function dueCards(state,now=Date.now(),book=''){
  return (state.studyCards||[]).filter(c=>c.verified&&(!book||c.pdfId===book||c.lessonId===book)&&(!state.cardSchedule[c.id]||state.cardSchedule[c.id].dueAt<=now)).sort((a,b)=>(state.cardSchedule[a.id]?.dueAt||0)-(state.cardSchedule[b.id]?.dueAt||0));
}
const sourceLink=c=>c.pdfId?`#pdf/${encodeURIComponent(c.pdfId)}/${c.page||1}`:c.lessonId?`#read/${encodeURIComponent(c.lessonId)}`:'#review';
const duration=days=>days<1?Math.round(days*1440)+' min':Math.round(days*10)/10+' days';

export function reviewWorkbench(state){
  const cards=state.studyCards||[],due=dueCards(state).length,unverified=cards.filter(c=>!c.verified).length;
  const books=[...new Map(cards.map(c=>[c.pdfId||c.lessonId||'',c.title||'My study cards'])).entries()];
  return `${quizBuilderPanel()}<section class="review-workbench"><div class="eyebrow">YOUR BOOKS · YOUR RECALL</div><h2>Practice from any book.</h2><p>Turn a selected passage or note into a recall card or multiple-choice question. Keep the quotation and page beside the answer, then check it against the source before studying.</p><div class="recall-stats"><div><b>${cards.length}</b><span>Your cards</span></div><div><b>${due}</b><span>Due now</span></div><div><b>${unverified}</b><span>Need checking</span></div></div>${state.recallSession?'<div class="review-session-banner">You have a saved card session. <a href="#cards">Resume your session →</a></div>':''}<label for="review-book">Book / deck</label><select id="review-book"><option value="">All my books</option>${books.map(([id,title])=>`<option value="${esc(id)}">${esc(title)}</option>`).join('')}</select><div class="recall-actions"><button class="btn btn-dark" data-recall-start="due" ${due?'':'disabled'}>Study due cards</button><button class="btn btn-outline" data-recall-start="all" ${cards.some(c=>c.verified)?'':'disabled'}>Practice all checked cards</button><button class="btn btn-dark" data-recall-start="quiz" ${cards.some(c=>c.verified&&c.type==='choice')?'':'disabled'}>Take a quiz from my questions</button><button class="btn btn-outline" data-card-new>Create question / card</button><button class="btn btn-outline" data-action="start-quiz" data-id="practice">Try the 12 source-based sample questions</button></div><p id="recall-status" class="reader-help" role="status">Again: 10 minutes · Hard: sooner · Good / Easy: longer intervals. Unchecked cards stay outside the review queue.</p><details><summary>Manage cards (${cards.length})</summary><div class="review-card-list">${cards.map(c=>`<article class="review-card-row"><div><p dir="auto">${esc(c.front)}</p><small>${esc(c.title||'My study cards')} ${c.page?'· p. '+c.page:''} · ${c.type==='choice'?'Multiple choice':'Recall'} · ${c.verified?'Checked':'Needs checking'}${state.cardSchedule[c.id]?' · next '+esc(new Date(state.cardSchedule[c.id].dueAt).toLocaleString()):' · new'}</small></div><div><button class="btn btn-outline" data-card-edit="${c.id}">Edit</button><button class="btn btn-outline" data-card-delete="${c.id}">Delete</button></div></article>`).join('')||'<p class="reader-help">Select words in a book and choose Make card, or create your own question here.</p>'}</div></details></section>`;
}

export function cardsPage(state){
  const session=state.recallSession;if(!session)return '<p class="empty">No active session. <a href="#review">Choose cards to study.</a></p>';
  const c=state.studyCards.find(c=>c.id===session.ids[session.index]);
  if(!c){const answered=session.ratings.filter(r=>typeof r.correct==='boolean'),missed=answered.filter(r=>!r.correct);return `<section class="recall-card"><div class="eyebrow">SESSION COMPLETE</div><h1>${session.mode==='quiz'?'Your quiz results':'Your next review is scheduled.'}</h1><p>${session.ratings.length} cards reviewed. Missed cards are due again in 10 minutes.</p>${answered.length?`<p class="quiz-score">${answered.filter(r=>r.correct).length} / ${answered.length} correct · ${Math.round(100*answered.filter(r=>r.correct).length/answered.length)}%</p><p>Results are saved in quiz history.</p>${missed.length?`<details open><summary>Review ${missed.length} missed answers</summary>${missed.map(r=>{const card=state.studyCards.find(c=>c.id===r.id);return card?`<article class="quiz-missed"><p dir="auto">${esc(card.front)}</p><b dir="auto">${esc(card.back)}</b><p><a href="${sourceLink(card)}">Revisit the source${card.page?' · PDF page '+card.page:''}</a></p></article>`:'';}).join('')}</details>`:''}`:''}<div class="recall-actions">${missed.length?'<button class="btn btn-dark" data-quiz-retry>Retry missed questions now</button>':''}<button class="btn btn-outline" data-recall-end>Back to review</button></div></section>`;}
  const revealed=session.revealed;
  const quiz=session.mode==='quiz';
  return `<a href="#review" class="back-link">← Back to review · session saves automatically</a><section class="recall-card"><div class="eyebrow">${quiz?'QUIZ · ':''}${esc(c.title||'MY STUDY CARDS')} · ${session.index+1} / ${session.ids.length}</div><progress class="quiz-progress" value="${session.index}" max="${session.ids.length}" aria-label="Questions completed"></progress><h2 dir="auto">${esc(c.front)}</h2>${c.type==='choice'?`<div class="answer-list">${c.choices.map((choice,index)=>`<button class="answer ${session.choice===index?'chosen':''} ${revealed&&index===c.answer?'correct':''} ${revealed&&index===session.choice&&index!==c.answer?'incorrect':''}" data-recall-choice="${index}" ${revealed?'disabled':''}><span>${String.fromCharCode(65+index)}</span><b dir="auto">${esc(choice)}</b></button>`).join('')}</div>`:''}${revealed?`<div class="recall-answer" dir="auto">${esc(c.back)}</div>${c.type==='choice'?`<p class="choice-feedback" role="status">${session.choice===c.answer?'Correct.':'Incorrect. Compare the answer with the quotation below.'}${quiz?'':session.choice===c.answer?' Rate how easily you recalled it.':' Choose Again to practice it sooner.'}</p>`:''}${c.quote?`<details open><summary>Original quotation</summary><blockquote class="card-source" dir="auto">${esc(c.quote)}</blockquote></details>`:''}<a class="recall-source-link" href="${sourceLink(c)}">Open original passage${c.page?' · page '+c.page:''} ↗</a>${quiz?`<button class="btn btn-dark" data-quiz-next>${session.index+1===session.ids.length?'Finish quiz':'Next question'} →</button>`:`<div class="recall-ratings">${['again','hard','good','easy'].map(r=>`<button data-rating="${r}">${r[0].toUpperCase()+r.slice(1)}<small>${duration(scheduleCard(state.cardSchedule[c.id],r).intervalDays)}</small></button>`).join('')}</div>`}`:`<p class="reader-help">${quiz?'Choose an answer, then check it.':'Try to recall the answer before revealing it.'}</p><button class="btn btn-dark" data-recall-reveal ${c.type==='choice'&&session.choice===null?'disabled':''}>${c.type==='choice'?'Check answer':'Show answer'}</button>`}</section>`;
}

export function mountReviewRoom({area,getState,update,go,notice,render}){
  const events=new AbortController(),signal=events.signal;
  const disposeBuilder=mountQuizBuilder({area,getState,update,go,notice,render});
  area.addEventListener('click',e=>{
    const target=e.target.closest('button');if(!target)return;
    if(target.hasAttribute('data-card-new'))document.dispatchEvent(new CustomEvent('midad:create-card',{detail:{}}));
    if(target.dataset.cardEdit)document.dispatchEvent(new CustomEvent('midad:create-card',{detail:{editId:target.dataset.cardEdit}}));
    if(target.dataset.cardDelete&&confirm('Delete this card and its review schedule? The original passage and notes will remain.')){
      if(update(s=>{
        const id=target.dataset.cardDelete;s.studyCards=s.studyCards.filter(c=>c.id!==id);delete s.cardSchedule[id];
        const session=s.recallSession;if(session){
          const index=session.ids.indexOf(id);
          if(index>=0){session.ids.splice(index,1);if(index<session.index)session.index--;else if(index===session.index){session.revealed=false;session.choice=null;}}
        }
      })){render();}
    }
    if(target.dataset.recallStart){
      const state=getState(),book=area.querySelector('#review-book')?.value||'';
      const cards=target.dataset.recallStart==='due'?dueCards(state,Date.now(),book):state.studyCards.filter(c=>c.verified&&(target.dataset.recallStart!=='quiz'||c.type==='choice')&&(!book||c.pdfId===book||c.lessonId===book));
      if(!cards.length){notice('No checked cards match this deck. Create or check a card first.');return;}
      if(state.recallSession&&!confirm('Start a new session and replace the saved card session?')){go('cards');return;}
      if(update(s=>{s.recallSession={ids:cards.slice(0,100).map(c=>c.id),index:0,revealed:false,choice:null,ratings:[],mode:target.dataset.recallStart==='quiz'?'quiz':'review'};}))go('cards');
    }
    if(target.dataset.recallChoice!==undefined&&update(s=>{s.recallSession.choice=Number(target.dataset.recallChoice);}))render();
    if(target.hasAttribute('data-recall-reveal')&&update(s=>{s.recallSession.revealed=true;}))render();
    if(target.dataset.rating||target.hasAttribute('data-quiz-next')){
      const session=getState().recallSession,id=session?.ids[session.index],card=getState().studyCards.find(c=>c.id===id);if(!id||!session.revealed||!card)return;
      if(update(s=>{
        const rating=session.mode==='quiz'?(session.choice===card.answer?'good':'again'):target.dataset.rating;
        s.cardSchedule[id]=scheduleCard(s.cardSchedule[id],rating);
        s.recallSession.ratings.push({id,rating,...(card.type==='choice'?{correct:session.choice===card.answer}:{})});
        s.recallSession.index++;s.recallSession.revealed=false;s.recallSession.choice=null;
        if(s.recallSession.index===s.recallSession.ids.length){const answers=s.recallSession.ratings.filter(r=>typeof r.correct==='boolean').map(r=>({id:r.id,correct:r.correct}));if(answers.length)s.quizHistory.push({mode:'cards',modeLabel:'Book cards',completedAt:new Date().toISOString(),total:answers.length,correct:answers.filter(a=>a.correct).length,answers});}
      }))render();
    }
    if(target.hasAttribute('data-quiz-retry')){const missed=getState().recallSession?.ratings.filter(r=>r.correct===false).map(r=>r.id)||[];if(missed.length&&update(s=>{s.recallSession={ids:missed,index:0,revealed:false,choice:null,ratings:[],mode:'quiz'};}))render();}
    if(target.hasAttribute('data-recall-end')){if(update(s=>{s.recallSession=null;}))go('review');}
  },{signal});
  return ()=>{events.abort();disposeBuilder();};
}

export function mountCardCapture({getState,update,notice,onSaved}){
  let dialog=null;
  document.addEventListener('midad:create-card',event=>{
    dialog?.remove();const info=event.detail||{},existing=getState().studyCards.find(c=>c.id===info.editId);
    const book=getEdition(info.pdfId),lesson=getLesson(info.lessonId),source=existing||{quote:info.quote||'',pdfId:info.pdfId,page:info.page,lessonId:info.lessonId,title:book?.title||lesson?.title||info.title||''};
    dialog=document.createElement('dialog');dialog.className='card-editor';dialog.setAttribute('aria-label','Create or edit a study card');
    dialog.innerHTML=`<h2>${existing?'Edit study card':'Make a study card'}</h2><form id="study-card-form"><label>Question type<select name="type"><option value="recall">Recall · reveal and rate</option><option value="choice">Multiple-choice quiz</option></select></label><label>Question<textarea name="front" required maxlength="10000" dir="auto" placeholder="What do you want to remember?">${esc(existing?.front||'')}</textarea></label><label>Answer / explanation<textarea name="back" required maxlength="50000" dir="auto">${esc(existing?.back||source.quote||'')}</textarea></label><div data-card-choice-fields hidden><label>Choices · one per line (2–6)<textarea name="choices" maxlength="6000" dir="auto">${esc(existing?.choices?.join('\n')||'')}</textarea></label><label>Correct choice number<input name="answer" type="number" min="1" max="6" value="${(existing?.answer||0)+1}"></label></div><label>Source quotation<textarea name="quote" maxlength="50000" dir="auto">${esc(source.quote||'')}</textarea></label><p class="reader-help">${esc(source.title||'Personal study card')}${source.page?' · page '+source.page:''}. Quoted OCR can be wrong; compare your question and answer with the original.</p><label class="card-verified"><input name="verified" type="checkbox" ${existing?.verified?'checked':''}> I checked the question and answer against the source. Add it to my review queue.</label><p data-card-error role="status"></p><div class="card-editor-actions"><button class="btn btn-dark">Save card</button><button type="button" class="btn btn-outline" data-card-cancel>Cancel</button></div></form>`;
    document.body.append(dialog);const form=dialog.querySelector('form'),kind=form.elements.type;
    kind.value=existing?.type||'recall';const toggle=()=>{form.querySelector('[data-card-choice-fields]').hidden=kind.value!=='choice';};kind.addEventListener('change',toggle);toggle();
    if(source.quote){
      const make=document.createElement('button');make.type='button';make.className='btn btn-outline';make.textContent='Make a fill-in-the-blank card from this quotation';
      form.elements.front.parentElement.before(make);
      make.onclick=()=>{
        const quotation=String(form.elements.quote.value).trim().slice(0,9000),words=quotation.split(/\s+/).filter(Boolean);
        if(words.length<4){form.querySelector('[data-card-error]').textContent='Select at least four words for a fill-in-the-blank card.';return;}
        const start=Math.floor(words.length/2),answer=words.slice(start,start+Math.min(3,words.length-start)).join(' ');
        form.elements.front.value='Complete the quotation:\n'+quotation.replace(answer,'[…]');form.elements.back.value=answer;kind.value='recall';form.elements.verified.checked=false;toggle();
      };
    }
    form.querySelector('[data-card-cancel]').onclick=()=>dialog.close();dialog.addEventListener('close',()=>dialog.remove());
    form.onsubmit=e=>{
      e.preventDefault();const data=new FormData(form),type=data.get('type'),choices=String(data.get('choices')).split('\n').map(x=>x.trim()).filter(Boolean),answer=Number(data.get('answer'))-1;
      const error=form.querySelector('[data-card-error]');
      if(type==='choice'&&(choices.length<2||choices.length>6||choices.some(v=>v.length>1000)||answer<0||answer>=choices.length||new Set(choices).size!==choices.length)){error.textContent='Enter 2–6 distinct choices and the number of the correct choice.';return;}
      const card={id:existing?.id||crypto.randomUUID(),type,front:String(data.get('front')).trim(),back:String(data.get('back')).trim(),quote:String(data.get('quote')),verified:data.get('verified')==='on',createdAt:existing?.createdAt||new Date().toISOString(),...(source.pdfId?{pdfId:source.pdfId,page:source.page||1}:{}),...(source.lessonId?{lessonId:source.lessonId}:{}),title:source.title||'',...(type==='choice'?{choices,answer}:{})};
      if(!card.front||!card.back){error.textContent='Enter both a question and an answer.';return;}
      if(update(s=>{const i=s.studyCards.findIndex(c=>c.id===card.id);if(i>=0){s.studyCards[i]=card;delete s.cardSchedule[card.id];}else s.studyCards.push(card);})){dialog.close();notice(card.verified?'Card saved to your review queue.':'Draft card saved. Check it before studying.');onSaved?.();}else error.textContent='Card could not be saved. Export a backup and check device storage.';
    };
    dialog.showModal();form.elements.front.focus();
  });
  window.addEventListener('midad:account-changing',()=>dialog?.close());
}
