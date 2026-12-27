'use strict';
/* app.js: the page table, the ticket, common jobs and the page editor. */
{
const FM=[['pdf','PDF','merge, split, sign, shrink'],['docx','Word'],['xlsx','Excel'],['pptx','PowerPoint'],['epub','EPUB'],['md','Markdown'],['html','HTML'],['txt','Text'],['png','PNG'],['jpg','JPG'],['webp','WebP']];
/* PDF leads; ten more sit two by two */
$('fmts').insertAdjacentHTML('beforeend',FM.map(([k,n,d],i)=>`<label class="fmt"><input type="radio" name="fmt" id="f-${k}" value="${k}"${i?'':' checked'}><span>${n}${d?`<small>${d}</small>`:''}</span></label>`).join(''));
$('lang').innerHTML=Object.entries(LANGS).map(([k,n])=>`<option value="${k}">${n}</option>`).join('');
const fmt=()=>document.querySelector('[name=fmt]:checked').value,KEEP=['size','wmode','xmode','mdpics','dpi','tone','pmode','ocrp','ocr','lang','join','sheet','paper','imgfit','face','tsize','nums','numpos'];
const I=(d,c='')=>`<svg class="i ${c}" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON={left:'M14 5l-7 7 7 7',right:'M10 5l7 7-7 7',turn:'M19 12a7 7 0 1 1-2.2-5.1M17.5 3v4.3h-4.3',cut:'M6 6l12 12M18 6L6 18',pen:'M5 19l1-4L16.5 4.5l3 3L9 18zM14 7l3 3'};

let pages=[],past=[],next=[],isSample=false,busy=false,named=false,last=null,anchor=0;
const live=()=>[...new Set(pages.map(p=>p.src))];
const snap=()=>pages.map(p=>[p,p.rot,p.crop,p.marks]);
const keep=()=>{past.push(snap());next=[];if(past.length>120)past.shift()};
const back=s=>{pages=s.map(([p,r,c,m])=>{const ch=p.rot!==r||p.crop!==c||p.marks!==m;p.rot=r;p.crop=c;p.marks=m;if(ch)redraw1(p);return p});nameIt();show();if($('dlg').open)pages.length?openPage(Math.min(at,pages.length-1)):$('dlg').close()};
const undo=()=>{if(!past.length||busy)return;next.push(snap());back(past.pop())},redo=()=>{if(!next.length||busy)return;past.push(snap());back(next.pop())};

/* ---- the page table ---- */
let tq=Promise.resolve();
const see=new IntersectionObserver(es=>{for(const e of es){const p=e.target.pg;p.seen=e.isIntersecting;if(p.seen&&p.stale)queueThumb(p)}},{rootMargin:'400px'});
const queueThumb=p=>{p.stale=false;tq=tq.then(()=>thumb(p)).catch(()=>{})};
const redraw1=p=>{if(!p.el)return;p.stale=true;if(p.seen)queueThumb(p)};
const wantW=()=>innerWidth<=640?176:+$('zoom').value;
async function thumb(p){if(!pages.includes(p))return;const key=[p.rot,p.crop,p.marks,p.src.pdf],w=wantW(),k=Math.min(2,devicePixelRatio||1),c=await paint(p,{max:w*1.08*k});if(key.some((v,i)=>v!==[p.rot,p.crop,p.marks,p.src.pdf][i])){p.stale=true;if(p.seen)queueThumb(p);return}p.tw=w;p.el.querySelector('.look').replaceChildren(c)}
function card(p){const li=document.createElement('li');li.pg=p;li.draggable=true;li.innerHTML=`<button type="button" class="look" data-a="look"><span class="wait"></span></button><label class="cap"><input type="checkbox"><b></b><span></span></label><div class="tools">${[['left','Move earlier'],['right','Move later'],['turn','Rotate'],['pen','Mark up'],['cut','Remove']].map(([k,t])=>`<button type="button" data-a="${k}" title="${t}">${I(ICON[k])}</button>`).join('')}</div>`;const s=li.querySelector('.cap span');s.textContent=s.title=p.src.name;p.el=li;p.stale=true;see.observe(li);return li}
const NAME={look:'Open',left:'Move earlier:',right:'Move later:',turn:'Rotate',pen:'Mark up',cut:'Remove'};
function show(){const ol=$('sheets'),els=pages.map(p=>p.el||card(p));
 if(els.length!==ol.children.length||els.some((e,i)=>ol.children[i]!==e)){const f=document.activeElement;ol.replaceChildren(...els);if(f?.isConnected)f.focus({preventScroll:true})}
 const n=pages.filter(p=>p.sel).length;pages.forEach((p,i)=>{const e=p.el;e.querySelector('b').textContent=i+1;const c=e.querySelector('input');c.checked=p.sel;c.setAttribute('aria-label',`Select page ${i+1}`);e.classList.toggle('on',p.sel);e.classList.toggle('off',n>0&&!p.sel);for(const b of e.querySelectorAll('button')){const a=b.dataset.a;b.setAttribute('aria-label',NAME[a]+' page '+(i+1));if(a==='left')b.disabled=!i;if(a==='right')b.disabled=i===pages.length-1}});
 $('empty').hidden=!!pages.length;$('undo').disabled=!past.length;$('redo').disabled=!next.length;$('pagesDo').disabled=busy;
 $('selbar').hidden=!n;$('selN').textContent=`${n} selected`;if(document.activeElement!==$('range'))$('range').value=n?spell():'';
 $('sample').hidden=!isSample;$('sample').textContent='These are sample pages. Your files will replace them.';opts()}
/* the selection and the Pages box always say the same thing */
const spell=()=>{const a=pages.map((p,i)=>p.sel?i+1:0).filter(Boolean),o=[];for(const v of a){const e=o.at(-1);if(e&&e[1]===v-1)e[1]=v;else o.push([v,v])}return o.map(([x,y])=>x===y?x:`${x}-${y}`).join(', ')};
function readRange(){const t=$('range').value.trim(),n=pages.length,s=new Set(),bad=m=>{$('range').setAttribute('aria-invalid','true');$('rangeMsg').textContent=m;$('rangeMsg').hidden=false;return false};$('range').removeAttribute('aria-invalid');$('rangeMsg').hidden=true;
 if(t&&!/^all$/i.test(t))for(const part of t.split(/[,;]+/).map(x=>x.trim()).filter(Boolean)){const m=part.match(/^(?:(\d+)\s*(?:([-–])\s*(\d+)?)?|[-–]\s*(\d+))$/);if(!m)return bad('Write pages like 1-3, 5.');let a=+(m[1]||1),b=m[4]?+m[4]:m[2]?+(m[3]||n):a;if(a>b)[a,b]=[b,a];if(a<1||b>n)return bad(`There ${n===1?'is 1 page':`are ${n} pages`}.`);for(;a<=b;a++)s.add(a-1)}
 pages.forEach((p,i)=>p.sel=s.has(i));return true}
const chosen=()=>{const s=pages.filter(p=>p.sel);return s.length?s:pages};
const invalid=()=>$('range').getAttribute('aria-invalid')==='true';

/* the red counter: how many pages the next job will use */
const SEG=['abcdef','bc','abged','abgcd','fgbc','afgcd','afgedc','abc','abcdefg','abcdfg'],BAR={a:'M4 1h12l-3 4H7z',b:'M19 4v13l-3 2-2-2V8z',c:'M19 36V23l-3-2-2 2v9z',d:'M4 39h12l-3-4H7z',e:'M1 36V23l3-2 2 2v9z',f:'M1 4v13l3 2 2-2V8z',g:'M5 20l2-2h6l2 2-2 2H7z'};
let shown=-1;const led=n=>{if(n===shown)return;shown=n;const t=String(Math.min(n,9999)).padStart(3,' ');$('count').innerHTML=`<div aria-hidden="true"><svg viewBox="0 0 ${t.length*25-4} 40">${[...t].map((d,i)=>`<g transform="translate(${i*25})">${Object.entries(BAR).map(([k,p])=>`<path class="${d!==' '&&SEG[d].includes(k)?'a':'z'}" d="${p}"/>`).join('')}</g>`).join('')}</svg></div><span><span class="sr">${n} </span>${n===1?'page':'pages'}</span>`};
function opts(){const f=fmt(),ocr=f==='pdf'?$('ocrp').value:$('ocr').value;for(const e of document.querySelectorAll('[data-for]'))e.hidden=!e.dataset.for.split(' ').includes(f);
 $('langBox').hidden=/^(pptx|png|jpg|webp)$/.test(f)||ocr==='off'||f==='docx'&&$('wmode').value==='pic';$('posBox').hidden=$('nums').value==='none';
 const set=(id,n)=>$(id).querySelector('i').textContent=n?`${n} set`:'';set('dPaper',(f==='pdf'&&$('sheet').value!=='keep')+($('imgfit').value!=='match')+($('face').value!=='serif')+($('tsize').value!=='m'));set('dStamp',($('nums').value!=='none')+!!$('mark').value.trim()+!!$('pass').value);
 led(pages.length?chosen().length:0);if(!busy){$('go').disabled=!pages.length||invalid();const n=pages.filter(p=>p.sel).length;$('go').textContent=(n&&n<pages.length?`Convert ${plural(n,'page')} to `:'Convert to ')+FM.find(x=>x[0]===f)[1]}
 try{localStorage.setItem('pdfconv2',JSON.stringify({f,trim:$('trim').checked,...Object.fromEntries(KEEP.map(k=>[k,$(k).value]))}))}catch{}}

$('sheets').onclick=e=>{const li=e.target.closest('li');if(!li||busy)return;const p=li.pg,i=pages.indexOf(p),b=e.target.closest('[data-a]');
 if(e.target.matches('.cap input')){const v=e.target.checked;if(e.shiftKey){const[a,z]=[anchor,i].sort((x,y)=>x-y);for(let k=a;k<=z;k++)pages[k].sel=v}else p.sel=v;anchor=i;$('range').removeAttribute('aria-invalid');$('rangeMsg').hidden=true;return show()}
 if(!b)return;const a=b.dataset.a;if(a==='look'||a==='pen')return openPage(i,a==='pen'?null:'move');keep();
 if(a==='turn'){p.rot=(p.rot+90)%360;redraw1(p)}else{pages.splice(i,1);if(a==='left')pages.splice(i-1,0,p);if(a==='right')pages.splice(i+1,0,p)}
 show();if(a==='cut')(pages[Math.min(i,pages.length-1)]?.el.querySelector('[data-a=cut]')||$('empty')).focus();else p.el.scrollIntoView({block:'nearest',inline:'nearest'})};
$('selbar').onclick=e=>{const a=e.target.dataset?.s;if(!a||busy)return;const S=pages.filter(p=>p.sel);if(a!=='none')keep();
 if(a==='turn')for(const p of S){p.rot=(p.rot+90)%360;redraw1(p)}if(a==='cut')pages=pages.filter(p=>!p.sel);if(a==='only'){pages=S;S.forEach(p=>p.sel=false)}if(a==='none')S.forEach(p=>p.sel=false);
 if(a==='front')pages=[...S,...pages.filter(p=>!p.sel)];if(a==='end')pages=[...pages.filter(p=>!p.sel),...S];if(a==='dup')pages=pages.flatMap(p=>p.sel?[p,Object.assign(newPage(p.src,p.idx),{rot:p.rot,crop:p.crop,marks:p.marks})]:[p]);show();if($('selbar').hidden)$('add').focus()};
$('pagesDo').onchange=async e=>{const a=e.target.value;e.target.value='';if(busy)return;$('range').removeAttribute('aria-invalid');$('rangeMsg').hidden=true;
 if(a==='blank'){await ready;const d=await PDFLib.PDFDocument.create(),l=pages.at(-1),q=l&&await view(l);d.addPage(q?[q.W,q.H]:PAPER[$('paper').value]);const s=await openSrc({name:'Blank page',bytes:await d.save()});if(isSample){isSample=false}keep();const i=pages.findLastIndex(p=>p.sel);pages.splice(i<0?pages.length:i+1,0,...pagesOf(s));return show()}
 if(!pages.length)return;if(a==='clear')return clear();if(a==='back'||a==='sort'){keep();if(a==='back')pages=[...pages].reverse();else pages=[...pages].sort((x,y)=>x.src===y.src?0:x.src.name.localeCompare(y.src.name,undefined,{numeric:true}))}
 pages.forEach((p,i)=>{if(a==='all')p.sel=true;if(a==='odd')p.sel=i%2===0;if(a==='even')p.sel=i%2===1;if(a==='flip')p.sel=!p.sel});show()};
const clear=()=>{if(isSample){isSample=false;past=[];next=[]}else keep();pages=[];$('errs').textContent='';show();$('empty').focus()};
let zt;$('zoom').oninput=e=>{$('sheets').style.setProperty('--w',e.target.value+'px');clearTimeout(zt);zt=setTimeout(()=>{for(const p of pages)if((p.tw||0)<wantW()*.8)redraw1(p)},250)};
$('undo').onclick=undo;$('redo').onclick=redo;

let held=null;const unmark=()=>document.querySelectorAll('.into').forEach(x=>x.classList.remove('into'));
$('sheets').ondragstart=e=>{const li=e.target.closest('li');if(!li||busy)return e.preventDefault();held=li.pg.sel?pages.filter(p=>p.sel):[li.pg];held.forEach(p=>p.el.classList.add('drag'));e.dataTransfer.setData('text/plain','');e.dataTransfer.effectAllowed='move'};
$('sheets').ondragend=()=>{held?.forEach(p=>p.el.classList.remove('drag'));held=null;unmark()};
$('sheets').ondragover=e=>{if(!held)return;e.preventDefault();unmark();const li=e.target.closest('li');if(li&&!held.includes(li.pg))li.classList.add('into')};
$('sheets').ondrop=e=>{if(!held)return;e.preventDefault();const li=e.target.closest('li');if(li&&held.includes(li.pg))return;keep();const rest=pages.filter(p=>!held.includes(p));rest.splice(li?rest.indexOf(li.pg):rest.length,0,...held);pages=rest;show()};

/* ---- adding files ---- */
const fail=(n,e,f)=>{const li=document.createElement('li');li.append(n+': '+e.message);if(e.need&&f){const g=document.createElement('form');g.innerHTML='<input type="password" autocomplete="off" aria-label="Password"><button class="btn">Open</button>';g.querySelector('input').setAttribute('aria-label','Password for '+n);g.onsubmit=x=>{x.preventDefault();const v=g.querySelector('input').value;if(v){li.remove();addFiles([f],v)}};li.append(g);$('errs').append(li);g.querySelector('input').focus()}else $('errs').append(li)};
let queue=Promise.resolve();
function addFiles(list,pw){const fs=[...list];if(!fs.length||busy)return;if(!pw)$('errs').textContent='';queue=queue.then(async()=>{
 try{await ready}catch{return}
 stop=false;const fresh=[],notes=[];let n=0;for(const f of fs){$('sample').hidden=false;$('sample').textContent=`Opening ${f.name}${fs.length>1?`, file ${++n} of ${fs.length}`:''}.`;try{const S=await sources(f,pw);for(const s of S){fresh.push(...pagesOf(s));if(s.note)notes.push(`${s.name}: ${s.note}`)}if(S.skipped)notes.push(`${f.name}: ${plural(S.skipped,'file')} inside could not be opened.`)}catch(e){fail(f.name,e,f)}}
 if(fresh.length){if(isSample){pages=[];past=[];next=[];isSample=false}else keep();$('out').textContent='';$('after').hidden=true;last=null;pages.push(...fresh);nameIt()}
 show();if(notes.length){$('sample').hidden=false;$('sample').textContent=notes.join(' ')}}).catch(e=>fail('Could not open',e))}
const nameIt=()=>{if(!named){const s=pages[0]?.src.name||'converted';$('name').value=isSample?'sample':s.replace(/\.[^.]+$/,'')}};
const pickFile=()=>{if(!busy)$('file').click()};$('add').onclick=$('empty').onclick=pickFile;$('file').onchange=e=>{addFiles(e.target.files);e.target.value=''};
const hasFiles=e=>[...e.dataTransfer?.types||[]].includes('Files');
async function dropped(dt){const es=[...dt.items||[]].map(i=>i.webkitGetAsEntry?.()).filter(Boolean),fs=[...dt.files];if(!es.some(e=>e.isDirectory))return fs;const out=[],walk=async e=>{if(out.length>500||e.name[0]==='.')return;if(e.isFile)out.push(await new Promise((a,b)=>e.file(a,b)));else{const r=e.createReader();for(;;){const b=await new Promise((a,c)=>r.readEntries(a,c));if(!b.length)break;for(const x of b.sort((p,q)=>p.name.localeCompare(q.name,undefined,{numeric:true})))await walk(x)}}};for(const e of es)await walk(e);return out}
addEventListener('dragover',e=>{if(hasFiles(e)){e.preventDefault();document.body.classList.add('over')}});
addEventListener('dragleave',e=>{if(!e.relatedTarget)document.body.classList.remove('over')});
addEventListener('drop',async e=>{if(!hasFiles(e))return;e.preventDefault();document.body.classList.remove('over');if(!busy)addFiles(await dropped(e.dataTransfer))});
addEventListener('paste',e=>{if(e.clipboardData?.files.length&&!$('dlg').open)addFiles(e.clipboardData.files)});
addEventListener('keydown',e=>{const txt=e.target.matches?.('input:not([type=radio],[type=checkbox],[type=range]),textarea');if((e.metaKey||e.ctrlKey)&&!txt){const k=e.key.toLowerCase();if(k==='z'){e.preventDefault();e.shiftKey?redo():undo()}else if(k==='y'){e.preventDefault();redo()}else if(k==='a'&&!$('dlg').open&&pages.length){e.preventDefault();pages.forEach(p=>p.sel=true);show()}}
 else if(!txt&&!$('dlg').open&&(e.key==='Delete'||e.key==='Backspace')&&pages.some(p=>p.sel)){e.preventDefault();$('selbar').querySelector('[data-s=cut]').click()}});

/* ---- settings ---- */
$('ticket').addEventListener('input',e=>{const id=e.target.id;if(id==='name')named=!!e.target.value.trim();else if(id==='range'){readRange();show()}else if(id==='passShow')$('pass').type=e.target.checked?'text':'password';else opts()});
$('range').onblur=()=>{if(!invalid())show()};
for(const id of['paper','imgfit','face','tsize'])$(id).addEventListener('change',()=>{queue=queue.then(async()=>{await ready;for(const s of live().filter(s=>s.make&&s.kind!=='slides')){if(s.kind==='doc'&&id==='imgfit'||s.kind==='image'&&/face|tsize/.test(id)||s.kind==='image'&&id==='paper'&&$('imgfit').value==='match')continue;const n0=s.pdf.numPages;s.clean=false;await openSrc(s);const mine=pages.filter(p=>p.src===s);
  if(n0!==s.pdf.numPages){const i=pages.indexOf(mine[0]);pages=pages.filter(p=>p.src!==s);pages.splice(i,0,...pagesOf(s));past=[];next=[]}else for(const p of mine)redraw1(p)}show()}).catch(e=>fail('Settings',e))});

/* ---- common jobs ---- */
const setFmt=f=>$('f-'+f).checked=true,setV=o=>{for(const[k,v]of Object.entries(o))$(k).value=v};
const JOBS=[['Merge files','Add your files and drag them into order. They become one PDF.',()=>{setFmt('pdf');setV({join:'one',size:'full',sheet:'keep'})}],
 ['Shrink a PDF','Pictures inside get smaller and the text stays sharp.',()=>{setFmt('pdf');setV({size:'mid',join:'one'})}],
 ['Read a scan','Scanned pages become searchable. Pick the language, then convert.',()=>{setFmt('pdf');setV({ocrp:'scan',size:'full'})}],
 ['PDF to Word','You get text you can edit, with tables and pictures.',()=>{setFmt('docx');setV({wmode:'text',ocr:'scan'})}],
 ['Tables to Excel','Every table on your pages goes to its own sheet.',()=>{setFmt('xlsx');setV({xmode:'tables',ocr:'scan'})}],
 ['Fill in and sign','Type on the page, tick boxes and add your signature.',()=>{setFmt('pdf');openPage(first(),'sign')}],
 ['Black out text','Drag over what should go, or find a word on every page.',()=>{setFmt('pdf');openPage(first(),'cover')}],
 ['Split into pages','Each page becomes its own PDF, in one zip.',()=>{setFmt('pdf');setV({join:'page'})}],
 ['Print a booklet','Pages are laid out to print on both sides and fold.',()=>{setFmt('pdf');setV({sheet:'booklet',join:'one'});$('dPaper').open=true}],
 ['Lock with a password','Type a password below, then convert.',()=>{setFmt('pdf');$('dStamp').open=true;setTimeout(()=>$('pass').focus())}]];
const first=()=>Math.max(0,pages.findIndex(p=>p.sel));
$('jobs').innerHTML=JOBS.map(([n],i)=>`<button type="button" class="key" data-j="${i}">${n}</button>`).join('');
$('jobs').onclick=e=>{const j=JOBS[e.target.dataset?.j];if(!j||busy)return;if(!pages.length&&/sign|Black/.test(j[0]))return pickFile();j[2]();opts();say(j[1]);if(!$('dlg').open)$('ticket').scrollIntoView({block:'nearest'})};

/* ---- converting ---- */
self.say=(t,bad)=>{$('out').textContent=t;$('out').className=bad?'bad':'';if(t&&innerWidth<=640&&bad)$('out').scrollIntoView({block:'center'})};
const safe=s=>s.replace(/[\\/:*?"<>|\u0000-\u001f]/g,'-').trim(),base=()=>(safe($('name').value)||'converted').replace(/\.(pdf|docx|xlsx|pptx|epub|md|html|txt|png|jpe?g|webp|zip)$/i,'');
const settings=f=>({...Object.fromEntries(KEEP.map(k=>[k,$(k).value])),ocr:f==='pdf'?$('ocrp').value:$('ocr').value,trim:$('trim').checked,mark:$('mark').value.trim(),pass:$('pass').value,numstart:$('numstart').value,title:base(),lang2:{eng:'en',spa:'es',fra:'fr',deu:'de',tam:'ta',hin:'hi'}[$('lang').value]});
const make=(f,ps,step,o,start)=>f==='pdf'?toPdf(ps,step,o,start):f==='docx'?toWord(ps,step,o):f==='xlsx'?toExcel(ps,step,o):f==='pptx'?toSlides(ps,step,o):f==='epub'?toEpub(ps,step,o):f==='md'?toMd(ps,step,o):f==='html'?toHtml(ps,step,o):f==='txt'?toText(ps,step,o):toImages(ps,step,o,f,o.title);
async function run(f,ps,step){const o=settings(f),pic=/^(png|jpg|webp)$/.test(f);if(pic||o.join==='one')return make(f,ps,step,o,0);
 const groups=o.join==='page'?ps.map((p,i)=>[`${o.title}-${String(i+1).padStart(Math.max(2,String(ps.length).length),'0')}`,[p],i]):[...new Set(ps.map(p=>p.src))].map(s=>[safe(s.name.replace(/\.[^.]+$/,'')),ps.filter(p=>p.src===s),0]);
 if(groups.length===1)return make(f,ps,step,o,0);const fs=[],miss=[];for(const[n,g,i]of groups){try{const r=await make(f,g,step,{...o,title:n},i);fs.push([`${n}.${r.ext}`,r.data])}catch(e){if(e.stopped)throw e;miss.push(n)}await tick()}
 if(!fs.length)throw new Error('Nothing could be read from these pages.');return{ext:'zip',data:await zipUp(fs),note:`${plural(fs.length,'file')} inside.${miss.length?` Nothing to export from ${miss.slice(0,3).join(', ')}${miss.length>3?` and ${miss.length-3} more`:''}.`:''}`}}
let dl;const downloads=()=>dl??=self.claude?.use?self.claude.use('downloads'):Promise.resolve({save:({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(data);a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}});downloads();
async function save(){const r=last;if(!r)return;$('slip').textContent=r.name;if($('after').hidden)Sound.paper();$('after').hidden=false;$('copy').hidden=!r.text;const tail=`${r.was?` It was ${size(r.was)}.`:''}${r.note?' '+r.note.trim():''}`;say(`${r.name} is ready, ${size(r.data.size)}.${tail}`);
 let d;try{d=await Promise.race([downloads(),new Promise(ok=>setTimeout(ok,8000,null))])}catch{}
 if(!d){$('again').hidden=true;return say(`${r.name} is ready, but this browser can’t save files.${r.text?' Copy the text instead.':''}`,true)}
 $('again').hidden=false;try{await d.save({filename:r.name,data:r.data});say(`Saved ${r.name}, ${size(r.data.size)}.${tail}`)}
 catch(e){say(e.code==='declined'?`${r.name} is ready. Nothing was saved yet.`:e.code==='too_large'?`${r.name} is too large to save here. Try a smaller size or fewer pages.`:e.code==='rate_limited'?'Another save is still open. Finish it, then save again.':e.code==='host_unavailable'?'This app can’t save files. Open the page in a browser.':'The file could not be saved. Try “Save again”.',e.code!=='declined')}}
$('again').onclick=save;$('copy').onclick=async()=>{try{await navigator.clipboard.writeText(last.text);say('Text copied.')}catch{say('Copying was blocked by the browser.',true)}};
$('ticket').onsubmit=async e=>{e.preventDefault();if(busy){stop=true;dropReader();$('go').textContent='Stopping';return}
 await queue;const ps=[...chosen()],f=fmt();if(!ps.length||invalid())return;busy=true;document.body.classList.add('busy');Sound.run(true);stop=false;last=null;$('after').hidden=true;$('go').textContent='Stop';$('prog').hidden=false;$('prog').value=0;let n=0;const total=ps.length;
 const step=w=>{n=Math.min(n+1,total);$('prog').value=n/total;say(w==='Laying out'?'Laying out the sheets.':`${w} page ${n} of ${total}.`)};
 const giveUp=new Promise((_,no)=>{const t=setInterval(()=>{if(!busy)clearInterval(t);else if(stop){clearInterval(t);setTimeout(no,1500,STOP)}},200)});giveUp.catch(()=>{});
 try{const r=await Promise.race([run(f,ps,step),giveUp]);const S=[...new Set(ps.map(p=>p.src))],was=f==='pdf'&&r.ext==='pdf'&&/mid|low/.test($('size').value)&&S.every(s=>s.pdf.numPages===ps.filter(p=>p.src===s).length)?S.reduce((a,s)=>a+(s.bytesIn||0),0):0;last={...r,was:was>r.data.size?was:0,name:base()+'.'+r.ext}}catch(x){say(x?.stopped||stop?'Stopped. Nothing was saved.':x?.message||'The conversion failed.',!(x?.stopped||stop));if(!x?.stopped&&!stop)console.warn(x)}
 busy=false;document.body.classList.remove('busy');Sound.run(false);if(!last&&!stop)Sound.bad();$('prog').hidden=true;opts();if(last)await save()};

/* ---- the page editor ---- */
const TOOLS=[['move','Select','M6 3l12 9-6 1-3 6z','Click a mark to move, resize or delete it.'],['text','Text','M5 5h14M12 5v14M9 19h6','Click where the text should start.'],['pen','Draw','M5 19l1-4L16.5 4.5l3 3L9 18z','Draw on the page.'],['hi','Highlight','M4 20h16M7 15l8-9 4 3-8 8H7z','Drag over the words.'],['cover','Black out','M4 7h16v10H4zM4 13l6-6M7 17L17 7M14 17l6-6','Drag over what should go. It is removed for good when you save.'],['white','White out','M4 7h16v10H4z','Drag over what should go. It is removed for good when you save.'],['box','Box','M4 6h16v12H4zM7 9h10v6H7z','Drag to draw a frame.'],['tick','Tick','M5 13l4 4L19 7','Click to place a tick.'],['cross','Cross','M6 6l12 12M18 6L6 18','Click to place a cross.'],['sign','Sign','M3 17c3-9 6-9 5-3s3 1 5-1 2 3 4 1M3 21h18','Click where the signature goes.'],['pic','Picture','M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4','Click where the picture goes.'],['crop','Crop','M7 2v15h15M2 7h15v15','Drag over the part to keep.']];
$('etools').innerHTML=TOOLS.map(([k,n,d])=>`<button type="button" data-t="${k}" aria-pressed="false">${I(d)}${n}</button>`).join('');
const INK=['#17171a','#1f2fc4','#c4202f'],HI=['#ffe24a','#9fe8a0','#ffb3d1'];
let at=0,tool='move',cur=-1,draft=null,q=null,zoom=1,ink={line:INK[0],hi:HI[0]},sig=null,sigFor=null,drag=null,typing=null;
const pg=()=>pages[at],over=$('over'),isHi=()=>tool==='hi'||cur>=0&&pg().marks[cur]?.k==='hi';
async function openPage(i,t){if(!pages.length||busy)return;endType();at=i;cur=-1;draft=null;if(!$('dlg').open){$('dlg').showModal();zoom=1}setTool(t||tool);await fit();$('dlgn').textContent=`${i+1} of ${pages.length}`;$('prev').disabled=!i;$('next').disabled=i===pages.length-1}
async function fit(){const p=pg(),me=at,st=$('stage'),s=await view(p),room=[st.clientWidth-36,st.clientHeight-36],k=Math.max(.2,Math.min(room[0]/s.W,room[1]/s.H,2.2))*zoom,dp=Math.min(2,devicePixelRatio||1),c=await paint(p,{scale:k*dp,marks:false});if(at!==me||pg()!==p)return;q=c.q;for(const b of[$('base'),over]){b.width=c.width;b.height=c.height;b.style.width=c.width/dp+'px';b.style.height=c.height/dp+'px'}$('base').getContext('2d').drawImage(c,0,0);q.dp=dp;overlay()}
function overlay(){if(!q)return;const g=over.getContext('2d'),p=pg();g.globalCompositeOperation='source-over';g.drawImage($('base'),0,0);p.marks.forEach((m,i)=>{if(typing?.i!==i)drawMark(g,q.v,drag&&i===cur&&drag.m?drag.m:m)});if(draft&&draft.k!=='crop')drawMark(g,q.v,draft);
 const m=draft?.k==='crop'?draft:drag?.m||p.marks[cur];if(m&&!typing){const[x,y]=q.v.convertToViewportPoint(...m.o),s=q.v.scale,d=q.dp;g.save();if(m.k==='crop'){const b=markBox(q.v,m);g.fillStyle='#17171a99';g.beginPath();g.rect(0,0,over.width,over.height);g.rect(b[0],b[1],b[2]-b[0],b[3]-b[1]);g.fill('evenodd')}else{g.translate(x,y);g.rotate((q.v.rotation-m.r)*RAD);g.strokeStyle='#0b7a75';g.lineWidth=1.5*d;g.setLineDash([5*d,4*d]);g.strokeRect(-3*d,-3*d,m.w*s+6*d,m.h*s+6*d);g.setLineDash([]);g.fillStyle='#fff';g.fillRect(m.w*s-3*d,m.h*s-3*d,12*d,12*d);g.strokeRect(m.w*s-3*d,m.h*s-3*d,12*d,12*d)}g.restore()}
 const sel=p.marks[cur],k=sel?.k||tool;$('edel').hidden=!sel;$('eundo').disabled=!past.length;$('esizeBox').hidden=!/^(text|pen|box|tick|cross)$/.test(k);$('eink').hidden=/^(move|cover|white|sign|pic|crop)$/.test(k)||k==='pic';$('efind').hidden=tool!=='cover'&&tool!=='white';
 if(sel&&sel.k==='text')$('esize').value=sel.z;const pal=k==='hi'?HI:INK,on=sel?sel.c:k==='hi'?ink.hi:ink.line;$('eink').innerHTML=pal.map((c,i)=>`<button type="button" class="sw" style="--c:${c}" data-c="${c}" aria-pressed="${c===on}" aria-label="${k==='hi'?['Yellow','Green','Pink'][i]:['Black','Blue','Red'][i]}"></button>`).join('')}
function setTool(t){endType();tool=t;cur=t==='move'?cur:-1;draft=null;for(const b of $('etools').children)b.setAttribute('aria-pressed',b.dataset.t===t);$('ehint').textContent=TOOLS.find(x=>x[0]===t)[3];over.style.cursor=t==='move'?'default':t==='text'?'text':'crosshair';$('signbox').hidden=true;if(t==='sign'&&!sig)askSign();overlay()}
$('etools').onclick=e=>{const b=e.target.closest('[data-t]');if(!b)return;if(b.dataset.t==='pic'){sigFor='pic';$('signin').click()}setTool(b.dataset.t)};
const commit=m=>{keep();pg().marks=m;redraw1(pg());overlay();show()};
const px=e=>{const r=over.getBoundingClientRect();return[(e.clientX-r.left)*over.width/r.width,(e.clientY-r.top)*over.height/r.height]};
const toPdfPt=(x,y)=>q.v.convertToPdfPoint(x,y),turn=()=>((q.v.rotation%360)+360)%360;
const local=(m,[x,y])=>{const[X,Y]=q.v.convertToViewportPoint(...m.o),a=-(q.v.rotation-m.r)*RAD,dx=(x-X)/q.v.scale,dy=(y-Y)/q.v.scale;return[dx*Math.cos(a)-dy*Math.sin(a),dx*Math.sin(a)+dy*Math.cos(a)]};
const hit=P=>{const M=pg().marks,t=8*q.dp/q.v.scale;for(let i=M.length-1;i>=0;i--){const[x,y]=local(M[i],P);if(x>-t&&y>-t&&x<M[i].w+t&&y<M[i].h+t)return i}return-1};
const rect=(A,B,m)=>({...m,o:toPdfPt(Math.min(A[0],B[0]),Math.min(A[1],B[1])),r:turn(),w:Math.abs(B[0]-A[0])/q.v.scale,h:Math.abs(B[1]-A[1])/q.v.scale});
const measure=m=>{const g=over.getContext('2d');g.save();g.font=textFont(m.z);const L=m.t.split('\n');m.w=Math.max(8,...L.map(t=>g.measureText(t).width));m.h=L.length*m.z*1.25;g.restore();return m};
const lineW=()=>Math.max(.6,$('esize').value/9);
over.onpointerdown=e=>{if(e.button||!q||typing)return endType();const P=px(e);over.setPointerCapture(e.pointerId);const sel=pg().marks[cur];
 if(tool==='move'||sel&&hit(P)===cur){if(sel){const[x,y]=local(sel,P),t=14*q.dp/q.v.scale;if(Math.abs(x-sel.w-2)<t&&Math.abs(y-sel.h-2)<t){drag={P,how:'size',from:sel,m:sel};return}}cur=hit(P);if(cur>=0)drag={P,how:'move',from:pg().marks[cur],m:pg().marks[cur]};return overlay()}
 cur=-1;if(tool==='pen'){drag={P,how:'pen',pts:[P]};return}
 if(/^(hi|cover|white|box|crop)$/.test(tool)){drag={P,how:'rect'};return}
 if(tool==='text'){e.preventDefault();const i=hit(P);return type(i>=0&&pg().marks[i].k==='text'?i:-1,P)}
 if(tool==='tick'||tool==='cross'){const z=+$('esize').value,s=tool==='tick'?[[[0,.55],[.35,.95],[1,0]]]:[[[0,0],[1,1]],[[1,0],[0,1]]];return add({k:'pen',s,w:z,h:z,lw:Math.max(1,z/8),c:ink.line,...where(P,z,z)})}
 if(tool==='sign'||tool==='pic'){const g=tool==='sign'?sig:drag0;if(!g)return tool==='sign'?askSign():(sigFor='pic',$('signin').click());const w=Math.min(tool==='sign'?170:240,q.W*.6),h=w*g.ratio;add({k:'pic',im:g.im,blob:g.blob,w,h,...where(P,w,h)});setTool('move');cur=pg().marks.length-1;overlay()}};
let drag0=null;
const where=(P,w,h)=>({r:turn(),o:toPdfPt(P[0]-w/2*q.v.scale,P[1]-h/2*q.v.scale)}),add=m=>commit([...pg().marks,m]);
over.onpointermove=e=>{if(!drag){if(tool==='move')over.style.cursor=q&&hit(px(e))>=0?'move':'default';return}const P=px(e),f=drag.from;
 if(drag.how==='pen'){for(const x of e.getCoalescedEvents?.()||[e])drag.pts.push(px(x));draft=stroke(drag.pts)}
 else if(drag.how==='rect')draft=rect(drag.P,P,{k:tool==='white'?'cover':tool,c:tool==='hi'?ink.hi:tool==='cover'?'#17171a':tool==='white'?'#ffffff':ink.line,lw:lineW()});
 else if(drag.how==='move'){const[x,y]=q.v.convertToViewportPoint(...f.o);drag.m={...f,o:toPdfPt(x+P[0]-drag.P[0],y+P[1]-drag.P[1])}}
 else{let[w,h]=local(f,P);w=Math.max(6,w);h=Math.max(6,h);if(f.k==='text')drag.m=measure({...f,z:Math.max(4,Math.min(200,f.z*Math.max(w/f.w,h/f.h)))});else{if(f.k==='pic'||f.k==='pen'){const k=Math.max(w/f.w,h/f.h);w=f.w*k;h=f.h*k}drag.m={...f,w,h}}}
 overlay()};
over.onpointerup=over.onpointercancel=e=>{const d=drag,m=draft;drag=draft=null;if(!d)return;if(d.how==='pen'){return add(stroke(d.pts))}
 if(d.how==='rect'){if(!m||m.w<3||m.h<3)return overlay();if(m.k==='crop'){keep();const[a,b]=m.o,c=q.v.convertToViewportPoint(a,b),z=toPdfPt(c[0]+m.w*q.v.scale,c[1]+m.h*q.v.scale);pg().crop=[a,b,...z];redraw1(pg());show();setTool('move');return fit()}return add(m)}
 if(d.m!==d.from){const M=[...pg().marks];M[cur]=d.m;commit(M)}else overlay()};
over.ondblclick=e=>{const i=hit(px(e));if(i>=0&&pg().marks[i].k==='text')type(i,px(e))};
function stroke(pts){const s=q.v.scale,xs=pts.map(p=>p[0]),ys=pts.map(p=>p[1]),x=Math.min(...xs),y=Math.min(...ys),w=Math.max(1,(Math.max(...xs)-x)/s),h=Math.max(1,(Math.max(...ys)-y)/s);return{k:'pen',c:ink.line,lw:lineW(),o:toPdfPt(x,y),r:turn(),w,h,s:[pts.filter((p,i)=>!i||i===pts.length-1||Math.hypot(p[0]-pts[i-1][0],p[1]-pts[i-1][1])>.8).map(p=>[(p[0]-x)/s/w,(p[1]-y)/s/h])]}}
/* typing straight onto the page */
function type(i,P){const m=i>=0?pg().marks[i]:null,z=m?.z||+$('esize').value,t=document.createElement('textarea'),k=q.v.scale/q.dp,[x,y]=m?q.v.convertToViewportPoint(...m.o):[P[0],P[1]-z*.62*q.v.scale];t.value=m?.t||'';t.setAttribute('aria-label','Text on the page');t.spellcheck=false;t.style.cssText=`left:${x/q.dp}px;top:${y/q.dp}px;font:${z*k}px/1.25 "Helvetica Neue",Helvetica,Arial,sans-serif;color:${m?.c||ink.line};transform:rotate(${q.v.rotation-(m?.r??q.v.rotation)}deg)`;
 const grow=()=>{t.style.width='60px';t.style.height='0';t.style.width=t.scrollWidth+12+'px';t.style.height=t.scrollHeight+'px'};t.oninput=grow;typing={t,i,z,o:m?m.o:toPdfPt(x,y),r:m?.r??turn(),c:m?.c||ink.line};$('paperbox').append(t);cur=-1;overlay();grow();setTimeout(()=>t.focus());t.onblur=()=>setTimeout(endType);t.onkeydown=e=>{e.stopPropagation();if(e.key==='Escape'){e.preventDefault();endType()}}}
function endType(){if(!typing)return;const y=typing;typing=null;const v=y.t.value.replace(/\s+$/,'');y.t.onblur=null;y.t.remove();const M=[...pg().marks],old=M[y.i];if(old&&!v)M.splice(y.i,1);else if(v&&v!==old?.t){const m=measure({k:'text',t:v,z:y.z,c:y.c,o:y.o,r:y.r});old?M[y.i]=m:M.push(m)}else return overlay();commit(M)}
$('esize').oninput=e=>{const m=pg().marks[cur];if(!m)return;const M=[...pg().marks];M[cur]=m.k==='text'?measure({...m,z:+e.target.value}):{...m,lw:lineW()};pg().marks=M;overlay()};$('esize').onpointerdown=()=>{if(cur>=0)keep()};$('esize').onchange=()=>redraw1(pg());
$('eink').onclick=e=>{const c=e.target.dataset?.c;if(!c)return;ink[isHi()?'hi':'line']=c;const m=pg().marks[cur];if(m){const M=[...pg().marks];M[cur]={...m,c};commit(M)}else overlay()};
const del=()=>{if(cur<0)return;const M=[...pg().marks];M.splice(cur,1);cur=-1;commit(M)};$('edel').onclick=del;$('eundo').onclick=undo;
const step=d=>{const i=at+d;if(i>=0&&i<pages.length)openPage(i,tool)};$('prev').onclick=()=>step(-1);$('next').onclick=()=>step(1);
$('zin').onclick=()=>{zoom=Math.min(4,zoom*1.35);fit()};$('zout').onclick=()=>{zoom=Math.max(1,zoom/1.35);fit()};$('close').onclick=()=>$('dlg').close();
$('dlg').onclose=()=>{endType();$('signbox').hidden=true;pages[at]?.el?.querySelector('.look').focus({preventScroll:true})};$('dlg').oncancel=e=>{if(cur>=0||!$('signbox').hidden){e.preventDefault();cur=-1;$('signbox').hidden=true;overlay()}};
$('dlg').addEventListener('keydown',e=>{if(e.target.matches('input,textarea'))return;const m=pg()?.marks[cur],mv={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];if(m&&(e.key==='Delete'||e.key==='Backspace')){e.preventDefault();del()}else if(m&&mv){e.preventDefault();const[x,y]=q.v.convertToViewportPoint(...m.o),s=q.v.scale*(e.shiftKey?10:1),M=[...pg().marks];M[cur]={...m,o:toPdfPt(x+mv[0]*s,y+mv[1]*s)};commit(M)}else if(e.key==='PageDown'||e.key==='ArrowRight'&&e.target===over)step(1);else if(e.key==='PageUp'||e.key==='ArrowLeft'&&e.target===over)step(-1)});
let rt;addEventListener('resize',()=>{clearTimeout(rt);rt=setTimeout(()=>{if($('dlg').open)fit()},150)});

/* find a word and cover it on every page */
$('findgo').onclick=async()=>{const w=$('find').value.trim().toLowerCase();if(!w)return $('find').focus();const c=tool==='white'?'#ffffff':'#17171a',plan=[];let n=0,blind=0;$('ehint').textContent='Looking on every page.';
 for(const p of pages){const r=await pageWords(p),v=r.q.v;if(r.turn)blind++;if(!r.items.length){blind++;continue}
  const lines=[];for(const it of r.items){const l=lines.at(-1);if(l&&Math.abs(l.y-it.y)<it.z*.4&&it.x>=l.end-it.z*.5&&it.x-l.end<it.z*1.2){if(it.x-l.end>it.z*.17&&!/\s$/.test(l.t))l.t+=' ';l.parts.push([l.t.length,it]);l.t+=it.s;l.end=it.x+it.w}else lines.push({y:it.y,end:it.x+it.w,t:it.s,parts:[[0,it]]})}
  const M=[];for(const l of lines){const low=l.t.toLowerCase();for(let i=low.indexOf(w);i>=0;i=low.indexOf(w,i+w.length)){let x0=1e9,x1=-1e9,z=0;for(const[s,it]of l.parts){const a=Math.max(0,i-s),b=Math.min(it.s.length,i+w.length-s);if(b<=a)continue;x0=Math.min(x0,along(it,a));x1=Math.max(x1,along(it,b));z=Math.max(z,it.z)}if(x1<=x0)continue;const o=v.convertToPdfPoint(x0-z*.28,l.y-z*.95);M.push({k:'cover',c,o,r:((v.rotation%360)+360)%360,w:x1-x0+z*.56,h:z*1.3});n++}}
  if(M.length)plan.push([p,M])}
 if(plan.length){keep();for(const[p,M]of plan){p.marks=[...p.marks,...M];redraw1(p)}overlay();show()}
 $('ehint').textContent=(n?`Covered ${plural(n,'match').replace('matchs','matches')} on ${plural(plan.length,'page')}. Check each one before you save.`:'No match was found.')+(blind?` ${plural(blind,'page')} ${blind===1?'is a picture':'are pictures'} and could not be searched.`:'')};
$('find').onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();$('findgo').click()}};

/* the signature, kept only while the page is open */
const pad=$('pad');let ps=null;
function askSign(){$('signbox').hidden=false;const r=pad.getBoundingClientRect();pad.width=r.width*2;pad.height=r.height*2;const g=pad.getContext('2d');g.scale(2,2);g.lineCap=g.lineJoin='round';g.strokeStyle='#17171a';g.lineWidth=2.6;pad.used=false}
pad.onpointerdown=e=>{pad.setPointerCapture(e.pointerId);ps=[e.offsetX,e.offsetY];const g=pad.getContext('2d');g.beginPath();g.moveTo(...ps);g.lineTo(ps[0]+.1,ps[1]);g.stroke();pad.used=true};
pad.onpointermove=e=>{if(!ps)return;const g=pad.getContext('2d'),n=[e.offsetX,e.offsetY];g.beginPath();g.moveTo(...ps);g.lineTo(...n);g.stroke();ps=n};pad.onpointerup=pad.onpointercancel=()=>ps=null;
$('signclear').onclick=askSign;$('signno').onclick=()=>{$('signbox').hidden=true;if(!sig)setTool('move')};
$('signuse').onclick=async()=>{if(!pad.used)return;const g=pad.getContext('2d'),d=g.getImageData(0,0,pad.width,pad.height).data;let a=pad.width,b=pad.height,c=0,e=0;for(let y=0;y<pad.height;y++)for(let x=0;x<pad.width;x++)if(d[(y*pad.width+x)*4+3]){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);e=Math.max(e,y)}const k=canvas(c-a+8,e-b+8);k.getContext('2d').drawImage(pad,4-a,4-b);const blob=await blobOf(k);sig={blob,im:await loadImg(blob),ratio:k.height/k.width};$('signbox').hidden=true;overlay();over.focus()};
$('signfile').onclick=()=>{sigFor='sign';$('signin').click()};
$('signin').onchange=async e=>{const f=e.target.files[0];e.target.value='';if(!f)return;try{const im=await loadImg(f),k=Math.min(1,1600/Math.max(im.naturalWidth||600,im.naturalHeight||400)),c=canvas((im.naturalWidth||600)*k,(im.naturalHeight||400)*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);const blob=await blobOf(c),g={blob,im:await loadImg(blob),ratio:c.height/c.width};if(sigFor==='sign'){sig=g;$('signbox').hidden=true}else drag0=g;overlay()}catch(x){$('ehint').textContent=x.message}};

/* ---- machine noises: off until asked for, then remembered on this device ---- */
$('sound').onchange=e=>{Sound.set(e.target.checked);Sound.key();if(busy)Sound.run(e.target.checked);try{localStorage.setItem('fileconv-sound',e.target.checked?'1':'0')}catch{}};
try{if(localStorage.getItem('fileconv-sound')==='1'){$('sound').checked=true;Sound.set(true)}}catch{}
const KEYS='button:not(:disabled,.look),.fmt,select,summary,.ck,.cap';
addEventListener('pointerdown',e=>{if(!e.button&&e.target.closest?.(KEYS))Sound.key()},true);
addEventListener('keydown',e=>{if(e.repeat)return;const t=e.target;if((e.key==='Enter'||e.key===' ')&&t.closest?.('button,summary,[type=checkbox]')||/^Arrow/.test(e.key)&&t.name==='fmt')Sound.key()},true);

/* ---- start ---- */
try{const o=JSON.parse(localStorage.getItem('pdfconv2'));if(o){const r=$('f-'+o.f);if(r)r.checked=true;for(const k of KEEP)if([...$(k).options].some(x=>x.value===o[k]))$(k).value=o[k];$('trim').checked=o.trim!==false}else{if(!/^(en-US|en-CA|es-MX|fr-CA)/.test(navigator.language))$('paper').value='a4';const l={es:'spa',fr:'fra',de:'deu',ta:'tam',hi:'hin'}[navigator.language.slice(0,2)];if(l)$('lang').value=l}}catch{}
opts();$('go').textContent='Loading';$('go').disabled=true;
queue=ready.then(async()=>{try{await Promise.race([document.fonts.load('800 40px Archivo'),new Promise(r=>setTimeout(r,1500))])}catch{}
 const b=readBlocks(SAMPLE),all=[];for(const n of['poster.png','open-day.docx','type-card.png','letter-scan.jpg','postcard.png']){if(ART[n]){const pic=await ART[n]();all.push(...pagesOf(await openSrc({name:n,kind:'image',bytesIn:pic.size,make:x=>imagePdf([pic],x)})))}else all.push(...pagesOf(await openSrc({name:n,kind:'doc',make:()=>setType(b)})))}
 pages=all;isSample=true;nameIt();show()}).catch(e=>{$('sample').hidden=true;$('go').textContent='Could not start';fail('Could not start',e)});
/* files opened with the installed app, and the install key */
if('launchQueue'in self)launchQueue.setConsumer(async p=>{if(p.files?.length)addFiles(await Promise.all(p.files.map(f=>f.getFile())))});
let ask=null;addEventListener('beforeinstallprompt',e=>{e.preventDefault();ask=e;$('install').hidden=false});$('install').onclick=async()=>{if(!ask)return;const a=ask;ask=null;$('install').hidden=true;a.prompt()};addEventListener('appinstalled',()=>$('install').hidden=true);
self.PDFC={get pages(){return pages},addFiles,openPage};
}
