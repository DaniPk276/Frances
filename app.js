
const $=s=>document.querySelector(s), $$=s=>[...document.querySelectorAll(s)];
const STORE='francaisEcritureV1';
let cards=[], session=[], index=0, currentMode='mixed', direction='es-fr', lastAction=null, checked=false;
let state={progress:{},history:{},settings:{goal:20,sessionSize:15,tolerance:'normal',voiceRate:.9,theme:'system'},streak:0,lastDate:null};

function toast(msg){const t=$('#toast');t.textContent=msg;t.classList.add('show');setTimeout(()=>t.classList.remove('show'),2200)}
function load(){try{const x=JSON.parse(localStorage.getItem(STORE));if(x)state={...state,...x,settings:{...state.settings,...x.settings}}}catch(e){}}
function save(){try{localStorage.setItem(STORE,JSON.stringify(state))}catch(e){toast('No se pudo guardar el progreso')}}
const dayKey=(d=new Date())=>d.toISOString().slice(0,10);
const prog=id=>state.progress[id]||{reps:0,interval:0,ease:2.5,due:dayKey(),lapses:0,status:'new',last:null};
function normalize(s){
 return String(s||'').toLowerCase().trim()
  .replace(/[’‘`´]/g,"'")
  .replace(/[.,!?;:«»"“”()[\]{}]/g,' ')
  .replace(/\s+/g,' ')
  .normalize('NFD').replace(/[\u0300-\u036f]/g,'');
}
function levenshtein(a,b){const m=a.length,n=b.length,dp=Array.from({length:m+1},(_,i)=>[i]);for(let j=1;j<=n;j++)dp[0][j]=j;for(let i=1;i<=m;i++)for(let j=1;j<=n;j++)dp[i][j]=Math.min(dp[i-1][j]+1,dp[i][j-1]+1,dp[i-1][j-1]+(a[i-1]===b[j-1]?0:1));return dp[m][n]}
function similarity(a,b){a=normalize(a);b=normalize(b);if(!a&&!b)return 1;return 1-levenshtein(a,b)/Math.max(a.length,b.length,1)}
function wordDiff(user,target){
 const u=new Set(normalize(user).split(' ').filter(Boolean)), t=normalize(target).split(' ').filter(Boolean);
 return [...new Set(t.filter(w=>w.length>2&&!u.has(w)))].slice(0,10)
}
function acceptedAnswers(card){return [direction==='es-fr'?card.fr:card.es,...(card.alternatives||[])].filter(Boolean)}
function gradeAnswer(user,card){
 const sims=acceptedAnswers(card).map(a=>({a,s:similarity(user,a)})).sort((x,y)=>y.s-x.s);const best=sims[0];
 const thresholds=state.settings.tolerance==='strict'?[.97,.86]:state.settings.tolerance==='generous'?[.90,.70]:[.94,.78];
 return {best:best.a,score:best.s,status:best.s>=thresholds[0]?'good':best.s>=thresholds[1]?'almost':'bad'}
}
function dueCards(){const d=dayKey();return cards.filter(c=>prog(c.id).due<=d&&prog(c.id).status!=='suspended')}
function updateStreak(){const t=dayKey();if(state.lastDate===t)return;const y=new Date();y.setDate(y.getDate()-1);state.streak=state.lastDate===dayKey(y)?state.streak+1:1;state.lastDate=t}
function addHistory(correct){const k=dayKey();state.history[k]=state.history[k]||{count:0,correct:0};state.history[k].count++;if(correct)state.history[k].correct++}
function schedule(card,grade,autoCorrect){
 const old=JSON.parse(JSON.stringify(prog(card.id)));lastAction={id:card.id,old,history:dayKey(),correct:autoCorrect};
 const p={...old},d=new Date();
 if(grade==='again'){p.reps=0;p.interval=0;p.ease=Math.max(1.3,p.ease-.2);p.lapses++;p.status='learning'}
 if(grade==='hard'){p.interval=Math.max(1,Math.round((p.interval||1)*1.2));p.ease=Math.max(1.3,p.ease-.15);p.status='learning'}
 if(grade==='good'){p.reps++;p.interval=p.reps===1?1:p.reps===2?3:Math.max(4,Math.round(p.interval*p.ease));p.status=p.interval>=21?'mastered':'review'}
 if(grade==='easy'){p.reps++;p.ease+=.15;p.interval=p.reps===1?4:Math.max(7,Math.round((p.interval||3)*p.ease*1.3));p.status=p.interval>=21?'mastered':'review'}
 d.setDate(d.getDate()+p.interval);p.due=dayKey(d);p.last=new Date().toISOString();state.progress[card.id]=p;addHistory(autoCorrect);updateStreak();save()
}
function showView(id){$$('.view').forEach(v=>v.classList.toggle('active',v.id===id));$$('.bottom-nav button').forEach(b=>b.classList.toggle('active',b.dataset.view===id));$('#pageTitle').textContent={home:'Inicio',practice:'Practicar',library:'Biblioteca',stats:'Progreso',settings:'Ajustes'}[id];if(id==='library')renderLibrary();if(id==='stats')renderStats()}
function start(mode='mixed'){
 currentMode=mode;const pool=dueCards().length?dueCards():cards;
 session=[...pool].sort(()=>Math.random()-.5).slice(0,state.settings.sessionSize);index=0;showView('practice');renderExercise()
}
function chooseDirection(){
 if(currentMode==='dictation')return 'dictation';
 if(currentMode==='mixed')return Math.random()>.5?'es-fr':'fr-es';
 return currentMode
}
function renderExercise(){
 checked=false;const c=session[index];if(!c){finish();return}
 direction=chooseDirection();$('#levelBadge').textContent=c.level;$('#categoryBadge').textContent=c.category;$('#answerInput').value='';
 $('#feedback').classList.add('hidden');$('#reviewButtons').classList.add('hidden');$('#checkBtn').classList.remove('hidden');
 $('#listenBtn').classList.toggle('hidden',direction!=='dictation');$('#accentRow').classList.toggle('hidden',direction==='fr-es');
 if(direction==='es-fr'){$('#instruction').textContent='Escribe en francés';$('#promptText').textContent=c.es}
 if(direction==='fr-es'){$('#instruction').textContent='Traduce al español';$('#promptText').textContent=c.fr}
 if(direction==='dictation'){$('#instruction').textContent='Escucha y escribe en francés';$('#promptText').textContent='Pulsa “Escuchar frase”'}
 $('#sessionCounter').textContent=`${index+1}/${session.length}`;$('#sessionBar').style.width=`${index/session.length*100}%`;
 setTimeout(()=>$('#answerInput').focus(),100)
}
function speak(){const c=session[index];if(!c||!('speechSynthesis'in window))return toast('La voz no está disponible');speechSynthesis.cancel();const u=new SpeechSynthesisUtterance(c.fr);u.lang='fr-FR';u.rate=state.settings.voiceRate;const vs=speechSynthesis.getVoices();u.voice=vs.find(v=>v.lang?.toLowerCase().startsWith('fr'))||null;speechSynthesis.speak(u)}
function check(){
 const c=session[index],user=$('#answerInput').value.trim();if(!user)return toast('Escribe una respuesta');
 if(direction==='dictation')direction='es-fr';const result=gradeAnswer(user,c);checked=true;
 $('#feedback').classList.remove('hidden');$('#reviewButtons').classList.remove('hidden');$('#checkBtn').classList.add('hidden');
 const rb=$('#resultBadge');rb.className='result-badge '+result.status;rb.textContent=result.status==='good'?'Correcto':result.status==='almost'?'Casi correcto':'Necesita revisión';
 $('#userAnswer').textContent=user;$('#correctAnswer').textContent=result.best;$('#explanationText').textContent=c.explanation||'Compara tu respuesta con la versión recomendada.';
 const missing=wordDiff(user,result.best);$('#missingWords').textContent=missing.length?'Palabras o elementos que faltan: '+missing.join(', '):'';
}
function review(grade){const c=session[index],res=gradeAnswer($('#answerInput').value,c);schedule(c,grade,res.status==='good');index++;renderExercise();refresh()}
function undo(){if(!lastAction)return toast('No hay nada que deshacer');state.progress[lastAction.id]=lastAction.old;const h=state.history[lastAction.history];if(h){h.count=Math.max(0,h.count-1);if(lastAction.correct)h.correct=Math.max(0,h.correct-1)}save();if(index>0)index--;lastAction=null;renderExercise();refresh();toast('Última respuesta deshecha')}
function finish(){$('#promptText').textContent='Sesión completada';$('#instruction').textContent='¡Buen trabajo!';$('#answerInput').classList.add('hidden');$('#checkBtn').classList.add('hidden');$('#reviewButtons').classList.add('hidden');$('#sessionBar').style.width='100%';toast('Sesión completada');setTimeout(()=>{$('#answerInput').classList.remove('hidden')},500)}
function renderHome(){const h=state.history[dayKey()]||{count:0};$('#dueMetric').textContent=dueCards().length;$('#streakMetric').textContent=state.streak;$('#masteredMetric').textContent=cards.filter(c=>prog(c.id).status==='mastered').length;$('#todayMetric').textContent=h.count;$('#goalMetric').textContent=state.settings.goal;$('#dailyBar').style.width=Math.min(100,h.count/state.settings.goal*100)+'%'}
function renderFilters(){const cats=['Todas',...[...new Set(cards.map(c=>c.category))]];$('#categoryFilters').innerHTML=cats.map((c,i)=>`<button class="filter ${i?'':'active'}" data-cat="${escapeHtml(c)}">${escapeHtml(c)}</button>`).join('')}
function escapeHtml(s){return String(s).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function renderLibrary(){const q=normalize($('#search').value),cat=$('#categoryFilters .active')?.dataset.cat||'Todas';const list=cards.filter(c=>(cat==='Todas'||c.category===cat)&&normalize(c.fr+' '+c.es+' '+c.category+' '+c.subcategory).includes(q));$('#libraryList').innerHTML=list.slice(0,250).map(c=>`<article class="panel library-item"><strong>${escapeHtml(c.fr)}</strong><p>${escapeHtml(c.es)}</p><small>${escapeHtml(c.category)} · ${c.level}</small></article>`).join('')||'<p>No hay resultados.</p>'}
function renderStats(){const all=Object.values(state.history),total=all.reduce((a,b)=>a+b.count,0),correct=all.reduce((a,b)=>a+b.correct,0),errors=total-correct;$('#accuracyStat').textContent=total?Math.round(correct/total*100)+'%':'0%';$('#reviewedStat').textContent=total;$('#masteredStat').textContent=cards.filter(c=>prog(c.id).status==='mastered').length;$('#errorStat').textContent=errors;const days=[];for(let i=6;i>=0;i--){const d=new Date();d.setDate(d.getDate()-i);const k=dayKey(d);days.push({l:d.toLocaleDateString('es',{weekday:'short'}).slice(0,2),n:state.history[k]?.count||0})}const max=Math.max(1,...days.map(x=>x.n));$('#weeklyChart').innerHTML=days.map(x=>`<div class="bar" style="height:${Math.max(4,x.n/max*100)}%"><small>${x.l}</small></div>`).join('')}
function refresh(){renderHome();renderStats()}
function applySettings(){$('#goalInput').value=state.settings.goal;$('#sessionSizeInput').value=state.settings.sessionSize;$('#toleranceSelect').value=state.settings.tolerance;$('#voiceRate').value=state.settings.voiceRate;if(state.settings.theme==='dark')document.documentElement.classList.add('dark')}
function exportData(){const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:'application/json'}));a.download='francais-ecriture-progreso.json';a.click();URL.revokeObjectURL(a.href)}
async function importData(file){try{const x=JSON.parse(await file.text());if(!x||typeof x!=='object'||!x.settings)throw 0;state={...state,...x};save();applySettings();refresh();toast('Progreso importado')}catch(e){toast('Copia de seguridad inválida')}}
async function init(){
 load();try{const r=await fetch('./data/cards.json');if(!r.ok)throw 0;cards=await r.json()}catch(e){toast('No se pudieron cargar las tarjetas');return}
 renderFilters();applySettings();refresh();
 $('#startToday').onclick=()=>start('mixed');$$('.mode').forEach(b=>b.onclick=()=>start(b.dataset.mode));$$('.bottom-nav button').forEach(b=>b.onclick=()=>b.dataset.view==='practice'?start('mixed'):showView(b.dataset.view));
 $('#exitSession').onclick=()=>showView('home');$('#undoBtn').onclick=undo;$('#listenBtn').onclick=speak;$('#checkBtn').onclick=check;$$('#reviewButtons button').forEach(b=>b.onclick=()=>review(b.dataset.grade));
 $('#accentRow').onclick=e=>{if(e.target.tagName!=='BUTTON')return;const t=$('#answerInput'),start=t.selectionStart,end=t.selectionEnd;t.value=t.value.slice(0,start)+e.target.textContent+t.value.slice(end);t.focus();t.selectionStart=t.selectionEnd=start+e.target.textContent.length};
 $('#answerInput').addEventListener('keydown',e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();checked?review('good'):check()}});
 $('#search').oninput=renderLibrary;$('#categoryFilters').onclick=e=>{if(!e.target.matches('.filter'))return;$$('.filter').forEach(x=>x.classList.remove('active'));e.target.classList.add('active');renderLibrary()};
 $('#goalInput').onchange=e=>{state.settings.goal=Math.max(5,Math.min(100,+e.target.value||20));save();refresh()};$('#sessionSizeInput').onchange=e=>{state.settings.sessionSize=Math.max(5,Math.min(50,+e.target.value||15));save()};$('#toleranceSelect').onchange=e=>{state.settings.tolerance=e.target.value;save()};$('#voiceRate').oninput=e=>{state.settings.voiceRate=+e.target.value;save()};
 $('#themeBtn').onclick=()=>{state.settings.theme=document.documentElement.classList.toggle('dark')?'dark':'light';save()};$('#exportBtn').onclick=exportData;$('#importFile').onchange=e=>e.target.files[0]&&importData(e.target.files[0]);$('#resetBtn').onclick=()=>{if(confirm('¿Seguro que quieres borrar todo el progreso?')){localStorage.removeItem(STORE);location.reload()}};
 if('serviceWorker'in navigator)navigator.serviceWorker.register('./service-worker.js').catch(()=>{})
}
document.addEventListener('DOMContentLoaded',init);
