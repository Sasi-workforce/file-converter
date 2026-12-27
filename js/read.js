'use strict';
/* read.js: drawing a page, its marks, and reading words, tables and pictures back out. */

/* A page as the person sees it: turned, cropped. v is the pdf.js viewport, W and H its size in points. */
async function view(p,{scale=1,max=0,turn=0}={}){const pg=await p.src.pdf.getPage(p.idx+1),rotation=((pg.rotate+p.rot+turn)%360+360)%360,v0=pg.getViewport({scale:1,rotation});let b=[0,0,v0.width,v0.height];
 if(p.crop){const r=v0.convertToViewportRectangle(p.crop);b=[Math.min(r[0],r[2]),Math.min(r[1],r[3]),Math.max(r[0],r[2]),Math.max(r[1],r[3])]}
 const W=b[2]-b[0],H=b[3]-b[1];if(max)scale=Math.min(max/W,max*1.32/H);const cap=Math.sqrt(16.5e6/(W*H)),cut=scale>cap*1.001;scale=Math.min(scale,cap);
 return{pg,W,H,cut,scale,v:pg.getViewport({scale,rotation,offsetX:-b[0]*scale,offsetY:-b[1]*scale})}}
/* the matrix from upright, y-up page space to the PDF's own space */
const placeOf=({v,H,scale})=>{const P=(x,y)=>v.convertToPdfPoint(x*scale,(H-y)*scale),o=P(0,0),x=P(1,0),y=P(0,1);return[x[0]-o[0],x[1]-o[1],y[0]-o[0],y[1]-o[1],o[0],o[1]]};
async function paint(p,o={}){const q=await view(p,o),c=canvas(q.v.width&&q.W*q.scale,q.H*q.scale),g=c.getContext('2d',{alpha:false,willReadFrequently:!!o.read});g.fillStyle='#fff';g.fillRect(0,0,c.width,c.height);await q.pg.render({canvasContext:g,viewport:q.v}).promise;if(o.marks!==false)for(const m of p.marks)drawMark(g,q.v,m);c.cut=q.cut;c.q=q;return c}

/* ---- marks: {k, o:[x,y] in PDF space, r: page turn when made, then its own shape in points, y down } ---- */
const textFont=z=>`${z}px "Helvetica Neue",Helvetica,Arial,sans-serif`;
function drawMark(g,v,m){const[x,y]=v.convertToViewportPoint(...m.o);g.save();g.translate(x,y);g.rotate((v.rotation-m.r)*RAD);g.scale(v.scale,v.scale);
 if(m.k==='text'){g.font=textFont(m.z);g.fillStyle=m.c;m.t.split('\n').forEach((t,i)=>g.fillText(t,0,m.z*(.95+i*1.25)))}
 else if(m.k==='pen'){g.strokeStyle=m.c;g.lineWidth=m.lw;g.lineCap=g.lineJoin='round';for(const s of m.s){g.beginPath();s.forEach(([a,b],i)=>i?g.lineTo(a*m.w,b*m.h):g.moveTo(a*m.w,b*m.h));if(s.length===1)g.lineTo(s[0][0]*m.w+.01,s[0][1]*m.h);g.stroke()}}
 else if(m.k==='hi'){g.globalCompositeOperation='multiply';g.fillStyle=m.c;g.fillRect(0,0,m.w,m.h)}
 else if(m.k==='cover'){g.fillStyle=m.c;g.fillRect(0,0,m.w,m.h)}
 else if(m.k==='box'){g.strokeStyle=m.c;g.lineWidth=m.lw;g.strokeRect(0,0,m.w,m.h)}
 else if(m.k==='pic')g.drawImage(m.im,0,0,m.w,m.h);
 g.restore()}
const hexRgb=h=>PDFLib.rgb(...[1,3,5].map(i=>parseInt(h.substr(i,2),16)/255));
async function pdfMarks(doc,pg,marks){const L=PDFLib;for(const m of marks){const c=Math.cos(m.r*RAD),s=Math.sin(m.r*RAD);pg.pushOperators(L.pushGraphicsState(),L.concatTransformationMatrix(c,s,-s,c,...m.o));
 if(m.k==='text'){const S=doc.markSet??=await setter(doc,'sans'),L2=m.t.split('\n');for(let i=0;i<L2.length;i++)if(L2[i].trim())await S.draw(pg,S.lines([{t:L2[i].replace(/ /g,'\u00a0')}],m.z,1e6)[0],0,-m.z*(.95+i*1.25),m.z,hexRgb(m.c))}
 else if(m.k==='pen')for(const q of m.s)pg.drawSvgPath('M'+(q.length>1?q:[q[0],[q[0][0]+.001,q[0][1]]]).map(([a,b])=>(a*m.w).toFixed(2)+' '+(b*m.h).toFixed(2)).join('L'),{x:0,y:0,borderColor:hexRgb(m.c),borderWidth:m.lw,borderLineCap:L.LineCapStyle.Round});
 else if(m.k==='hi')pg.drawRectangle({x:0,y:-m.h,width:m.w,height:m.h,color:hexRgb(m.c),blendMode:L.BlendMode.Multiply});
 else if(m.k==='box')pg.drawRectangle({x:0,y:-m.h,width:m.w,height:m.h,borderColor:hexRgb(m.c),borderWidth:m.lw});
 else if(m.k==='pic')pg.drawImage(await embedImg(doc,m.blob),{x:0,y:-m.h,width:m.w,height:m.h});
 pg.pushOperators(L.popGraphicsState())}}

/* ---- text recognition, on this device ---- */
const LANGS={eng:'English',spa:'Español',fra:'Français',deu:'Deutsch',tam:'தமிழ்',hin:'हिन्दी'};
let eng=null;
async function reader(lang){if(eng?.lang===lang)return eng.w;dropReader();await lib('tess');const set=/tam|hin/.test(lang)?[lang,'eng']:[lang],parts=['self.D={};'];for(const l of set)parts.push(`D.${l}="`,await asset(`ocr-${l}.txt`,'text'),'";');
 parts.push(`const F=self.fetch;self.fetch=async u=>{const m=String(u).match(/(\\w+)\\.traineddata/);if(!m)return F(u);const s=atob(D[m[1]]);delete D[m[1]];return{ok:true,arrayBuffer:async()=>Uint8Array.from(s,c=>c.charCodeAt(0)).buffer}};`,await LOCAL.read('vendor/tesscore.js','text'),'\n;\n',await LOCAL.read('vendor/tessworker.js','text'));
 const url=URL.createObjectURL(new Blob(parts,{type:'text/javascript'}));
 const w=await Promise.race([Tesseract.createWorker(set,1,{workerPath:url,workerBlobURL:false,corePath:'core.js',cacheMethod:'none',langPath:'https://local.invalid',errorHandler:()=>{}}),new Promise((_,no)=>setTimeout(()=>no(new Error('Text recognition did not start. Reload the page and try again.')),90000))]);
 eng={lang,w};return w}
function dropReader(){eng?.w.terminate();eng=null}
const coverKey=p=>p.marks.filter(m=>m.k==='cover').map(m=>[m.o,m.w,m.h]).join();
/* words as {s,x,y,w,z} in upright page points, y down, y the baseline */
async function recognise(p,lang){const key=[p.rot,p.crop,coverKey(p),lang].join('|');if(p.ocr?.key===key)return p.ocr.items;const w=await reader(lang);if(stop)throw STOP;
 const q=await view(p),c=await paint(p,{scale:Math.min(300/72,3300/Math.max(q.W,q.H))}),k=c.q.scale,{data}=await w.recognize(c,{},{blocks:true,text:false});c.width=0;if(stop)throw STOP;const items=[];
 for(const b of data.blocks||[])for(const a of b.paragraphs)for(const l of a.lines){const ws=l.words.filter(w=>w.confidence>40&&w.text.trim()&&!/(.)\1{4,}/.test(w.text));if(!ws.length||ws.length<3&&ws.every(w=>w.confidence<80&&w.text.length<4))continue;const hs=ws.map(w=>w.bbox.y1-w.bbox.y0).sort((a,b)=>a-b),big=hs[Math.floor(hs.length*.75)];
  const bl=l.baseline,slope=bl&&bl.x1>bl.x0?(bl.y1-bl.y0)/(bl.x1-bl.x0):0,at=x=>bl?bl.y0+slope*(x-bl.x0):l.bbox.y1-big*.2;
  /* letter size from how far tall letters rise above the line */
  const up=ws.filter(w=>/[A-Zbdfhkl0-9]/.test(w.text)).map(w=>at((w.bbox.x0+w.bbox.x1)/2)-w.bbox.y0).filter(v=>v>2).sort((a,b)=>a-b),z=Math.max(4,Math.round((up.length?up[up.length>>1]/.73:big*1.05)/k*2)/2);
  for(const w of ws)items.push({s:w.text.replace(/\u200c/g,''),x:w.bbox.x0/k,y:Math.min(at(w.bbox.x0),l.bbox.y1)/k,w:(w.bbox.x1-w.bbox.x0)/k,z})}
 /* one size per line of thinking: even out small differences between lines */
 const zs=items.map(i=>i.z).sort((a,b)=>a-b),mid=zs[zs.length>>1];for(const i of items)if(Math.abs(i.z-mid)<mid*.2)i.z=mid;
 p.ocr={key,items};return items}

/* ---- a PDF page's own words ---- */
const ruler=canvas(1,1).getContext('2d');
/* where character i of a piece of text falls, by the shape of a similar font */
const along=(o,i)=>{ruler.font=`${o.b?'700 ':''}${o.i?'italic ':''}20px ${o.m?'monospace':'Georgia,serif'}`;return o.x+o.w*ruler.measureText(o.s.slice(0,i)).width/(ruler.measureText(o.s).width||1)};
function cutLinks(o,links){if(!o.s.trim())return[o];const l=links.find(l=>o.x<l.x1-1&&o.x+o.w>l.x0+1&&o.y-o.z*.3>l.y0&&o.y-o.z*.3<l.y1);if(!l)return[o];const at=[0];o.s.replace(/\s+/g,(m,i)=>{at.push(i+m.length)});at.push(o.s.length);const near=x=>at.reduce((b,i)=>Math.abs(along(o,i)-x)<Math.abs(along(o,b)-x)?i:b,0),a=near(l.x0),b=near(l.x1+2);if(b<=a)return[o];
 const part=(i,j,u)=>i<j?[{...o,s:o.s.slice(i,j),x:along(o,i),w:along(o,j)-along(o,i),u}]:[];return[...part(0,a),...part(a,b,l.u),...cutLinks({...o,s:o.s.slice(b),x:along(o,b),w:o.x+o.w-along(o,b)},links.filter(x=>x!==l))].filter(p=>p.s)}
async function pageWords(p,turn=0){const q=await view(p,{turn}),tc=await q.pg.getTextContent(),U=pdfjsLib.Util,face={},out=[],away={};if(!tc.items.some(i=>i.str?.trim()))return{q,items:[],turn};
 const ops=await q.pg.getOperatorList();for(const f of Object.keys(tc.styles)){let n='';try{n=q.pg.commonObjs.get(f)?.name||''}catch{}face[f]={b:/bold|black|heavy|semibold|demi/i.test(n),i:/italic|oblique/i.test(n),m:/mono|courier|consol|menlo|typewriter/i.test(n)}}
 const links=(await q.pg.getAnnotations().catch(()=>[])).filter(a=>okUrl(a.url)).map(a=>{const r=q.v.convertToViewportRectangle(a.rect);return{u:a.url,x0:Math.min(r[0],r[2]),x1:Math.max(r[0],r[2]),y0:Math.min(r[1],r[3]),y1:Math.max(r[1],r[3])}});
 for(const it of tc.items){if(it.str===undefined)continue;const m=U.transform(q.v.transform,it.transform),z=Math.hypot(m[2],m[3])||10,a=(Math.round(Math.atan2(m[1],m[0])/RAD/90)*90+360)%360;away[a]=(away[a]||0)+it.str.trim().length;if(a)continue;
  const o={s:it.str.replace(/[\uf0b7\uf0a7]/g,'•').replace(/\u0000/g,''),x:m[4],y:m[5],w:it.width,z,...face[it.fontName]};out.push(...cutLinks(o,links))}
 /* a page scanned or saved sideways: read it the way its text runs */
 const main=+(Object.entries(away).sort((a,b)=>b[1]-a[1])[0]?.[0]||0);if(main&&!turn)return pageWords(p,(360-main)%360);
 return{q,items:out.filter(o=>o.x>-2&&o.x<q.W+2&&o.y>-2&&o.y<q.H+z0(o)),ops,turn}}
const z0=o=>o.z;
/* where the pictures sit, read from the drawing commands */
function pictures(q,ops,items){const O=pdfjsLib.OPS,U=pdfjsLib.Util,box=[];let m=[1,0,0,1,0,0];const st=[];if(!ops)return box;
 ops.fnArray.forEach((f,i)=>{const a=ops.argsArray[i];if(f===O.save)st.push(m);else if(f===O.restore)m=st.pop()||m;else if(f===O.transform)m=U.transform(m,a);else if(f===O.paintFormXObjectBegin){st.push(m);if(a[0])m=U.transform(m,a[0])}else if(f===O.paintFormXObjectEnd)m=st.pop()||m;
  else if(f===O.paintImageXObject||f===O.paintInlineImageXObject||f===O.paintImageMaskXObject||f===O.paintJpegXObject){const t=U.transform(q.v.transform,m),r=U.getAxialAlignedBoundingBox([0,0,1,1],t);box.push([Math.max(0,r[0]),Math.max(0,r[1]),Math.min(q.W,r[2]),Math.min(q.H,r[3])])}});
 const B=[];for(let b of box.filter(b=>b[2]-b[0]>4&&b[3]-b[1]>4)){for(let i=0;i<B.length;){const c=B[i];if(b[0]<c[2]+1.5&&b[2]>c[0]-1.5&&b[1]<c[3]+1.5&&b[3]>c[1]-1.5){b=[Math.min(b[0],c[0]),Math.min(b[1],c[1]),Math.max(b[2],c[2]),Math.max(b[3],c[3])];B.splice(i,1);i=0}else i++}B.push(b)}
 return B.filter(b=>{const w=b[2]-b[0],h=b[3]-b[1];if(w<20||h<20||w*h>q.W*q.H*.85)return false;return items.reduce((n,t)=>n+(t.x>b[0]-1&&t.x<b[2]&&t.y>b[1]&&t.y<b[3]+1?t.s.trim().length:0),0)<30})}

/* no words, or next to none on top of a picture */
async function isScan(q,chars){if(!chars||chars>=12)return!chars;const O=pdfjsLib.OPS,f=(await q.pg.getOperatorList()).fnArray;return f.includes(O.paintImageXObject)||f.includes(O.paintInlineImageXObject)||f.includes(O.paintImageMaskXObject)}
/* one page as blocks; null when it has no words to read */
/* pics: the format can hold pictures, so a poster with a few words stays a picture */
async function readPage(p,{ocr='off',lang='eng',pics=true}={}){const clean=!p.marks.length&&!p.crop;
 if(p.src.rec&&clean&&p.src.kind!=='image'){const r=p.src.rec[p.idx]||[];if(r.length)return r;if(p.src.kind==='doc')return[]}
 let{q,items,ops,turn}=await pageWords(p),scanned=false;const chars=items.reduce((n,i)=>n+i.s.trim().length,0);
 if(ocr==='all'||ocr==='scan'&&await isScan(q,chars)){const o=await recognise(p,lang),n=o.reduce((a,i)=>a+i.s.length,0);if(pics&&ocr==='scan'&&!chars&&o.length<25)return null;if(n>chars*2||ocr==='all'){items=o;scanned=true;if(turn)q=await view(p)}}
 const covers=p.marks.filter(m=>m.k==='cover').map(m=>markBox(q.v,m));if(covers.length&&!scanned)items=items.filter(i=>!covers.some(b=>i.x<b[2]+1&&i.x+i.w>b[0]-1&&i.y-i.z*.85<b[3]+1&&i.y+i.z*.25>b[1]-1));
 if(!scanned)for(const m of p.marks)if(m.k==='text'){const b=markBox(q.v,m);m.t.split('\n').forEach((t,i)=>items.push({s:t,x:b[0],y:b[1]+m.z*(.95+i*1.25),w:t.length*m.z*.5,z:m.z}))}
 if(!items.some(i=>i.s.trim()))return null;
 let im=[];if(pics&&!scanned){const B=pictures(q,ops,items);if(B.length){const c=await paint(p,{turn,scale:200/72}),k=c.q.scale;for(const b of B){const w=b[2]-b[0],h=b[3]-b[1],d=canvas(w*k,h*k);d.getContext('2d').drawImage(c,-b[0]*k,-b[1]*k);im.push({k:'img',src:await blobData(await blobOf(d,'image/jpeg',.9),'image/jpeg'),w,h,y:b[1]})}c.width=0}}
 const B=structure(items,im,q.W,q.H);if(scanned){const n={};for(const b of B)if(b.z)n[b.z]=(n[b.z]||0)+plain(b).length;const own=+(Object.entries(n).sort((a,b)=>b[1]-a[1])[0]?.[0]||0);for(const b of B)b.own=own}return B}
/* a mark's box in view points */
function markBox(v,m){const a=(v.rotation-m.r)*RAD,[x,y]=v.convertToViewportPoint(...m.o),k=v.scale,w=m.w||0,h=m.h||0,P=[[0,0],[w,0],[0,h],[w,h]].map(([i,j])=>[x+(i*Math.cos(a)-j*Math.sin(a))*k,y+(i*Math.sin(a)+j*Math.cos(a))*k]);return[Math.min(...P.map(p=>p[0])),Math.min(...P.map(p=>p[1])),Math.max(...P.map(p=>p[0])),Math.max(...P.map(p=>p[1]))]}

const MARK=/^([•▪◦‣●○■–]|[-*](?=\s)|\(?(?:\d{1,3}|[a-zA-Z]|[ivx]{1,4})[.)](?=\s|$))\s*/;
function structure(items,pics,W,H){
 /* words to pieces: a wide gap starts a new piece, which may be a table cell */
 const F=[];let l=null,sp=false;for(const it of items){if(!it.s.trim()){sp=true;continue}const near=l&&Math.abs(it.y-l.y)<Math.max(l.z,it.z)*.42&&it.x>l.end-l.z*.7,gap=near?it.x-l.end:0,tag=l&&MARK.test(l.t+' ')&&l.t.trim().length<5;
  if(!near||gap>Math.max(l.z,it.z)*(tag?5:1.3)){l={x:it.x,y:it.y,end:it.x,z:it.z,t:'',runs:[]};F.push(l);sp=false}
  let t=it.s;if(l.t&&!/\s$/.test(l.t)&&!/^\s/.test(t)&&(sp||gap>l.z*.17))t=' '+t;const e=l.runs.at(-1);if(e&&!e.b===!it.b&&!e.i===!it.i&&!e.m===!it.m&&e.u===it.u)e.t+=t;else l.runs.push({t,b:it.b,i:it.i,m:it.m,u:it.u});
  l.t+=t;const n=t.trim().length;if(n>(l.big||0)){l.big=n;l.z=it.z;l.y=it.y}l.end=Math.max(l.end,it.x+it.w);sp=false}
 for(const f of F)f.t=f.t.trim();
 /* text in columns keeps the order it was written in; anything else is read top to bottom */
 let side=0;const wideF=F.filter(f=>f.end-f.x>W*.26&&f.t.length>18);for(let i=0;i<wideF.length&&side<5;i++)for(let j=i+1;j<Math.min(wideF.length,i+120);j++){const a=wideF[i],b=wideF[j];if(Math.abs(a.y-b.y)<a.z*.6&&(a.end<b.x||b.end<a.x)){side++;break}}
 const rows=[];if(side>=5)for(const f of F)rows.push({y:f.y,z:f.z,f:[f]});
 else{for(const f of[...F].sort((a,b)=>a.y-b.y||a.x-b.x)){const r=rows.findLast(r=>Math.abs(r.y-f.y)<Math.min(r.z,f.z)*.45);if(r)r.f.push(f);else rows.push({y:f.y,z:f.z,f:[f]})}rows.sort((a,b)=>a.y-b.y);for(const r of rows){r.f.sort((a,b)=>a.x-b.x);r.z=r.f.reduce((m,f)=>f.t.length>m.t.length?f:m).z}}
 const lone=f=>f.t.length<5&&(MARK.test(f.t+' ')||/^\d{1,3}$/.test(f.t));
 const out=[],cellsOf=(r,C)=>{const c=C.map(()=>[]);for(const f of r.f){let best=0,s=-1e9;C.forEach((k,i)=>{const o=Math.min(k[1],f.end)-Math.max(k[0],f.x);if(o>s){s=o;best=i}});c[best].push(f)}return c};
 const table=i=>{if(rows[i].f.length<2)return null;let last=i;for(let j=i+1;j<rows.length;j++){if(rows[j].y-rows[j-1].y>Math.max(rows[j].z,rows[j-1].z)*3.4)break;if(rows[j].f.length>1)last=j;else if(j-last>2)break}
  const R=rows.slice(i,last+1),n=Math.max(...R.map(r=>r.f.length)),full=R.filter(r=>r.f.length>=Math.max(2,n*.6));if(full.length<(n>2?2:3))return null;
  const C=[];for(const f of full.flatMap(r=>r.f).sort((a,b)=>a.x-b.x)){const c=C.at(-1);if(c&&f.x<c[1]+1)c[1]=Math.max(c[1],f.end);else C.push([f.x,f.end])}if(C.length<2||C.length<n*.7)return null;
  /* a heading set left over numbers set right is one column, not two */
  for(let k=0;k<C.length-1;){const has=R.map(r=>{const c=cellsOf(r,C);return[c[k].length>0,c[k+1].length>0]}),a=has.filter(h=>h[0]).length,b=has.filter(h=>h[1]).length;if(!has.some(h=>h[0]&&h[1])&&Math.min(a,b)<=2){C[k][1]=C[k+1][1];C.splice(k+1,1)}else k++}
  if(C.length<2||C.length===2&&full.every(r=>lone(r.f[0])))return null;
  const T=[];let end=i,py=0;for(let j=i;j<=last;j++){const r=rows[j];if(r.f.some(f=>C.filter(c=>Math.min(c[1],f.end)-Math.max(c[0],f.x)>4).length>1)&&r.f.length===1&&f1(r).length>40)break;const c=cellsOf(r,C),flat=c.map(fs=>fs.flatMap((f,k)=>k?[{t:' '},...f.runs]:f.runs));
   if(T.length&&!c[0].length&&r.y-py<r.z*1.5&&r.f.length<C.length)flat.forEach((x,k)=>{if(x.length)T.at(-1)[k].push({t:' '},...x)});else T.push(flat);py=r.y;end=j}
  if(T.length<2)return null;for(const r of T)for(const c of r)c.n=/^[-(]?[$€£¥₹]?\s?-?[\d,]*\.?\d+\s?%?\)?$/.test(c.map(x=>x.t).join('').trim());return{end,b:{k:'table',rows:T,y:rows[i].y}}};
 const f1=r=>r.f.map(f=>f.t).join(' ');
 const L=F.map(f=>f),rightOf=x=>Math.max(...L.filter(f=>Math.abs(f.x-x)<24).map(f=>f.end)),left=Math.min(...F.map(f=>f.x));let prev=null;
 for(let i=0;i<rows.length;i++){const t=side>=5?null:table(i);if(t){out.push(t.b);i=t.end;prev=null;continue}
  const r=rows[i];if(r.f.length===2&&/^\d{1,3}$/.test(r.f[0].t)&&r.f[1].x-r.f[0].end<r.z*5){r.f[1]={...r.f[1],x:r.f[0].x,t:r.f[0].t+'. '+r.f[1].t,runs:[{t:r.f[0].t+'. '},...r.f[1].runs]};r.f.shift()}
  const runs=r.f.flatMap((f,k)=>k?[{t:'   '},...f.runs]:f.runs).map(x=>({...x})),a={x:r.f[0].x,end:r.f.at(-1).end,y:r.y,z:r.z,t:f1(r),b:!!r.f[0].runs[0].b,m:r.f[0].runs.every(x=>x.m)},mk=a.t.match(MARK),o=out.at(-1),R=rightOf(prev?.x??a.x),dy=prev?a.y-prev.y:0;
  const mid=Math.abs((a.x+a.end)/2-W/2)<6&&a.end-a.x<W*.62&&a.x-left>W*.06;
  const join=prev&&!mk&&Math.abs(prev.z-a.z)<Math.max(.8,a.z*.08)&&dy>0&&dy<a.z*1.8&&prev.b===a.b&&!(prev.mid&&!mid)&&(a.m||prev.end>R-(R-prev.x)*.22||prev.mid&&mid)&&!(a.x>prev.x+a.z*.9&&!prev.mk&&!mid)&&!!o.pre===a.m;
  if(join){const e=o.runs.at(-1);if(a.m)e.t+='\n';else if(!/[-\s]$/.test(e.t))e.t+=' ';else if(/[a-z]-$/.test(e.t)&&/^[a-z]/.test(a.t))e.t=e.t.slice(0,-1);for(const x of runs){const e=o.runs.at(-1);if(!e.b===!x.b&&!e.i===!x.i&&!e.m===!x.m&&e.u===x.u)e.t+=x.t;else o.runs.push(x)}}
  else{const b={k:'p',z:a.z,y:a.y,edge:a.y<H*.1||a.y>H*.9,runs,pre:a.m,al:mid?'c':undefined};if(mk&&a.t.length>mk[0].length){b.k='li';b.mark=/^[•▪◦‣●○■–*-]/.test(mk[1])?'•':mk[1];b.ind=1+Math.min(3,Math.max(0,Math.round((a.x-left)/20)-1));let cut=mk[0].trim().length;for(const x of b.runs){const lead=x.t.length-x.t.trimStart().length,n=Math.min(cut,x.t.length-lead);x.t=x.t.slice(lead+n);cut-=n;if(!cut){x.t=x.t.trimStart();if(x.t)break}}b.runs=b.runs.filter(x=>x.t)}
   out.push(b)}
  prev={...a,mk:!!mk||join&&prev.mk,mid}}
 /* lines that count 1, 2, 3 are a list even without dots */
 const num=b=>b?.k==='p'&&!b.pre?+(plain(b).match(/^(\d{1,3})\s+\S/)||[])[1]:NaN;for(let i=0;i<out.length;i++){let j=i;while(num(out[j+1])===num(out[j])+1)j++;if(j>i)for(let k=i;k<=j;k++){const b=out[k];b.mark=num(b)+'.';b.k='li';b.ind=1;b.runs[0].t=b.runs[0].t.replace(/^\s*\d+\s*/,'');if(!b.runs[0].t)b.runs.shift()}i=j}
 for(const m of pics){const i=side>=5?-1:out.findIndex(b=>b.y>m.y+m.h*.5);i<0?out.push(m):out.splice(i,0,m)}
 return out}
const plain=b=>(b.runs||[]).map(r=>r.t).join('').replace(/\u00a0/g,' ');

/* sizes to headings across the whole document; repeated page heads and feet left out on request */
function finish(pages,{trim=true,flow=false}={}){const n={},all=pages.filter(Boolean);for(const b of all.flat())if(b.z){const z=Math.round(b.z*2)/2;n[z]=(n[z]||0)+plain(b).length}const base=+(Object.entries(n).sort((a,b)=>b[1]-a[1])[0]?.[0]||11);
 const key=b=>b.runs&&b.edge&&plain(b).length<100?plain(b).trim().replace(/\d+/g,'#')+'|'+Math.round(b.y/6):'',seen={};if(trim&&all.length>2)for(const p of all)for(const k of new Set(p.map(key)))if(k)seen[k]=(seen[k]||0)+1;
 const out=pages.map(p=>p&&p.filter(b=>!(seen[key(b)]>Math.max(2,all.length*.5))).map(b=>{if(!b.z)return b;const r=b.z/(b.own||base),len=plain(b).trim().length,bold=b.runs.every(x=>x.b||!x.t.trim());let k=b.k;if(b.pre)k='pre';else if(k==='p'&&len<180)k=r>=1.65?'h1':r>=1.28?'h2':r>=1.1||bold&&r>=.98&&len<90&&!/[.,;:]$/.test(plain(b).trim())?'h3':k;return{...b,k}}));
 if(flow)for(let i=0;i<out.length-1;i++){const a=out[i]?.at(-1),b=out[i+1]?.[0];if(a?.k==='p'&&b?.k==='p'&&!/[.!?:"”]\s*$/.test(plain(a))&&/^[a-z(]/.test(plain(b).trim())){out[i]=[...out[i].slice(0,-1),{...a,runs:[...a.runs,{t:' '},...b.runs]}];out[i+1]=out[i+1].slice(1)}
  const T=a=>JSON.stringify(a.rows[0].map(x=>plain({runs:x})));if(a?.k==='table'&&b?.k==='table'&&a.rows[0].length===b.rows[0].length&&(T(a)===T(b))){out[i+1]=[{...a,rows:[...a.rows,...b.rows.slice(1)]},...out[i+1].slice(1)];out[i]=out[i].slice(0,-1)}}
 return{pages:out,base}}
