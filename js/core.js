'use strict';
/* core.js: libraries, images, and reading every kind of file into PDF pages.
   Every input becomes a "source" {name, kind, lib, pdf, rec}: lib is the pdf-lib
   document (for writing), pdf the pdf.js one (for drawing and reading), and rec,
   when the file had real structure, the blocks that landed on each page. */
const $=i=>document.getElementById(i);
const got={};
const lib=n=>got[n]??=new Promise((ok,no)=>{const s=document.createElement('script');s.onload=ok;s.onerror=()=>{delete got[n];s.remove();no(new Error('A part of the converter could not load. Close the app and open it again.'))};LOCAL.url(`vendor/${n}.js`).then(u=>{s.src=u;document.head.append(s)},no)});
/* the page's own data files: letter maps, fallback fonts, reading models */
const assets={};
const asset=(n,as='json')=>assets[n]??=LOCAL.read('assets/'+n,as).catch(()=>{delete assets[n];throw new Error('A data file could not load. If this is its first use, connect to the internet and try again.')});
const b64=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
const to64=b=>{let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s)};
class CMaps{async fetch({name}){const m=(await asset('cmaps.json')).find(x=>x.n===name);if(!m)throw new Error('No letter map '+name);return{cMapData:b64(m.d),compressionType:1}}}
class StdFonts{async fetch({filename}){const m=(await asset('fonts.json')).find(x=>x.n===filename);if(!m)throw new Error('No font '+filename);return b64(m.d)}}

let stop=false;
const STOP={stopped:1},tick=()=>new Promise((ok,no)=>setTimeout(()=>stop?no(STOP):ok()));
const PAPER={letter:[612,792],a4:[595.28,841.89],legal:[612,1008],a5:[419.53,595.28]};
const size=n=>n<1024?n+' bytes':n<1048576?Math.round(n/1024)+' KB':(n/1048576).toFixed(1)+' MB';
const plural=(n,w)=>n+' '+w+(n===1?'':'s');
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const okUrl=u=>/^(https?:|mailto:)/i.test(u||'')?u:'';
const uuid=()=>{const b=crypto.getRandomValues(new Uint8Array(16));b[6]=b[6]&15|64;b[8]=b[8]&63|128;return[...b].map((v,i)=>(/^(4|6|8|10)$/.test(i)?'-':'')+v.toString(16).padStart(2,'0')).join('')};
const RAD=Math.PI/180;

/* ---- pictures ---- */
const canvas=(w,h)=>{const c=document.createElement('canvas');c.width=Math.max(1,Math.round(w));c.height=Math.max(1,Math.round(h));return c};
const blobOf=(c,t='image/png',q)=>new Promise((ok,no)=>c.toBlob(b=>b?ok(b):no(new Error('This page is too large for your browser to draw. Try a lower resolution.')),t,q));
const bytesOf=async b=>new Uint8Array(await b.arrayBuffer());
function exifTurn(b){const v=new DataView(b.buffer,b.byteOffset,b.byteLength);let o=2;
 try{while(o<v.byteLength-4){const m=v.getUint16(o),len=v.getUint16(o+2);if(m===0xffe1&&v.getUint32(o+4)===0x45786966){const t=o+10,le=v.getUint16(t)===0x4949,d=t+v.getUint32(t+4,le),n=v.getUint16(d,le);for(let i=0;i<n;i++)if(v.getUint16(d+2+i*12,le)===0x112)return v.getUint16(d+10+i*12,le);return 1}if((m&0xff00)!==0xff00||m===0xffda)break;o+=2+len}}catch{}return 1}
async function loadImg(blob){const u=URL.createObjectURL(blob);try{const im=new Image();im.src=u;await im.decode();return im}catch{throw new Error('This picture could not be opened. It may be damaged.')}finally{setTimeout(()=>URL.revokeObjectURL(u),1000)}}
async function redraw(blob,alpha){const im=await loadImg(blob),w=im.naturalWidth||1200,h=im.naturalHeight||900,k=Math.min(1,Math.sqrt(16e6/(w*h))),c=canvas(w*k,h*k);c.getContext('2d').drawImage(im,0,0,c.width,c.height);return bytesOf(await blobOf(c,alpha?'image/png':'image/jpeg',.93))}
async function embedImg(doc,blob){let b=await bytesOf(blob);const jpg=b[0]===0xff&&b[1]===0xd8,png=b[0]===0x89&&b[1]===0x50;
 try{if(jpg&&exifTurn(b)<2)return await doc.embedJpg(b);if(png)return await doc.embedPng(b)}catch{}
 b=await redraw(blob,!jpg);return jpg?doc.embedJpg(b):doc.embedPng(b)}
const dataBlob=u=>{const i=u.indexOf(','),h=u.slice(0,i),d=u.slice(i+1);return new Blob([/;base64/.test(h)?b64(d.replace(/\s/g,'')):new TextEncoder().encode(decodeURIComponent(d))],{type:h.slice(5).split(';')[0]})};
const blobData=async(b,t)=>`data:${t||b.type};base64,${to64(await bytesOf(b))}`;
/* phone photos and scanner files the browser can't draw by itself */
async function heicBlobs(buf){await lib('heif');const m=typeof libheif==='function'?await libheif():libheif,im=new m.HeifDecoder().decode(buf)[0];if(!im)throw new Error('This photo could not be opened. It may be damaged.');
 const w=im.get_width(),h=im.get_height(),c=canvas(w,h),g=c.getContext('2d'),d=g.createImageData(w,h);await new Promise((ok,no)=>im.display(d,r=>r?ok():no(new Error('This photo could not be opened.'))));g.putImageData(d,0,0);return[await blobOf(c,'image/jpeg',.94)]}
async function tiffBlobs(buf){await lib('pako');await lib('utif');const out=[];for(const f of UTIF.decode(buf)){UTIF.decodeImage(buf,f);if(!f.width)continue;const c=canvas(f.width,f.height),g=c.getContext('2d');g.putImageData(new ImageData(new Uint8ClampedArray(UTIF.toRGBA8(f)),f.width,f.height),0,0);out.push(await blobOf(c,'image/png'))}if(!out.length)throw new Error('No picture was found in this file.');return out}
async function imagePdf(blobs,src){const doc=await PDFLib.PDFDocument.create(),match=$('imgfit').value==='match';src.native=[];
 for(const blob of blobs){const im=await embedImg(doc,blob);
  if(match){const k=Math.min(.75,842/Math.max(im.width,im.height)),w=im.width*k,h=im.height*k;doc.addPage([w,h]).drawImage(im,{x:0,y:0,width:w,height:h});src.native.push(72/k)}
  else{let[W,H]=PAPER[$('paper').value];if(im.width>im.height)[W,H]=[H,W];const m=28,k=Math.min((W-2*m)/im.width,(H-2*m)/im.height,.75),w=im.width*k,h=im.height*k;doc.addPage([W,H]).drawImage(im,{x:(W-w)/2,y:(H-h)/2,width:w,height:h})}}
 return doc.save()}

/* ---- blocks: the one shape every document is read into and written from ----
   {k:'h1'|'h2'|'h3'|'p'|'li'|'pre'|'table'|'img'|'hr'|'break', runs, rows, ind, mark, al, src}
   run {t, b, i, m, u, pre}: text, bold, italic, monospace, link */
const BLOCK=/^(P|DIV|SECTION|ARTICLE|MAIN|HEADER|FOOTER|NAV|ASIDE|FIGURE|FIGCAPTION|UL|OL|LI|DL|DT|DD|H[1-6]|PRE|BLOCKQUOTE|FORM|DETAILS|SUMMARY|ADDRESS|BODY)$/;
const SKIP=/^(SCRIPT|STYLE|TEMPLATE|NOSCRIPT|HEAD|SVG|IFRAME|OBJECT)$/i;
function readBlocks(html){const root=typeof html==='string'?new DOMParser().parseFromString(html,'text/html').body:html,out=[],T=n=>n.tagName.toUpperCase();
 const styled=(c,s)=>{const t=T(c);return{...s,b:s.b||/^(B|STRONG|TH)$/.test(t),i:s.i||/^(I|EM|CITE)$/.test(t),m:s.m||/^(CODE|KBD|SAMP|PRE|TT)$/.test(t),u:t==='A'?okUrl(c.getAttribute('href')):s.u}};
 const text=(d,s)=>({t:s.pre?d.replace(/\t/g,'    ').replace(/ /g,'\u00a0'):d.replace(/\s+/g,' '),...s});
 const inline=(n,s,a)=>{for(const c of n.childNodes){if(c.nodeType===3)a.push(text(c.data,s));else if(c.nodeType===1&&!SKIP.test(c.tagName)){if(T(c)==='BR')a.push({t:'\n',...s});else{inline(c,styled(c,s),a);if(/^(P|DIV|LI)$/.test(T(c))&&c.nextElementSibling)a.push({t:'\n',...s})}}}return a};
 const walk=(n,s,x)=>{let cur=[];const flush=()=>{if(cur.some(r=>/\S/.test(r.t))){out.push({k:x.k||'p',runs:cur,ind:x.ind||0,mark:x.mark,al:x.al});x.mark=null}cur=[]};
  for(const c of n.childNodes){
   if(c.nodeType===3){cur.push(text(c.data,s));continue}
   if(c.nodeType!==1||SKIP.test(c.tagName))continue;const t=T(c);
   if(t==='BR')cur.push({t:'\n',...s});
   else if(t==='IMG'){flush();const u=c.getAttribute('src')||'';if(/^data:image\//.test(u))out.push({k:'img',src:u})}
   else if(t==='HR'){flush();out.push({k:'hr'})}
   else if(t==='TABLE'){flush();const rows=[...c.getElementsByTagName('*')].filter(e=>T(e)==='TR').map(r=>[...r.children].filter(e=>/^T[DH]$/.test(T(e))).map(e=>inline(e,styled(e,s),[])));if(rows.length)out.push({k:'table',rows})}
   else if(t==='UL'||t==='OL'){flush();let i=+c.getAttribute('start')||1;for(const li of c.children)walk(li,s,{k:'li',ind:(x.ind||0)+1,mark:t==='OL'?i+++'.':'•'})}
   else if(/^H[1-6]$/.test(t)){flush();walk(c,{...s,b:true},{k:'h'+Math.min(3,+t[1])})}
   else if(t==='PRE'){flush();walk(c,{...s,m:true,pre:true},{k:'pre',ind:x.ind})}
   else if(t==='BLOCKQUOTE'){flush();walk(c,{...s,i:true},{k:'p',ind:(x.ind||0)+1})}
   else if(BLOCK.test(t)||[...c.children].some(e=>BLOCK.test(T(e))||/^(IMG|TABLE)$/.test(T(e)))){flush();walk(c,styled(c,s),{...x,mark:x.mark,al:/center/.test(c.getAttribute('style')||c.getAttribute('align')||'')?'c':x.al});x.mark=null}
   else inline({childNodes:[c]},s,cur)}
  flush()};
 walk(root,{},{});return out}

/* A font with no visible letters. It lays real, selectable text under pictures of text. */
const GHOST='AAEAAAAKAIAAAwAgT1MvMkQ4QJAAAAEoAAAAYGNtYXAADABzAAABkAAAADRnbHlmAAAAAAAAAcwAAAABaGVhZC3CHeoAAACsAAAANmhoZWEDIgEuAAAA5AAAACRobXR4AfQAAAAAAYgAAAAGbG9jYQAAAAAAAAHEAAAABm1heHAAAwACAAABCAAAACBuYW1lqYikHwAAAdAAAABmcG9zdABIAAAAAAI4AAAAJgABAAAAAQAAY7iUnF8PPPUAAwPoAAAAAOdV7oUAAAAA51XuhQAAAAAAAAAAAAAAAwACAAAAAAAAAAEAAAMg/zgAAAH0AAAAAAAAAAEAAAAAAAAAAAAAAAAAAAABAAEAAAACAAAAAAAAAAAAAgAAAAAAAAAAAAAAAAAAAAAAAwH0AZAABQAEAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAABAAAAAAAAAAAAAAAAPz8/PwAAACAAIAMg/zgAAAAAAAAAAAAAAAAAAAAAAAAAAAAgAAAB9AAAAAAAAAAAAAIAAAADAAAAFAADAAEAAAAUAAQAIAAAAAQABAABAAAAIP//AAAAIP///+EAAQAAAAAAAAAAAAAAAAAAAAAAAAAEADYAAQAAAAAAAQAJAAAAAQAAAAAAAgAHAAkAAwABBAkAAQASABAAAwABBAkAAgAOACJHbHlwaGxlc3NSZWd1bGFyAEcAbAB5AHAAaABsAGUAcwBzAFIAZQBnAHUAbABhAHIAAAACAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAIAAABEAAA=';
function ghost(doc){if(doc.ghostRef)return doc.ghostRef;const{PDFString:S}=PDFLib,c=doc.context,f=b64(GHOST),map=new Uint8Array(131072);for(let i=1;i<map.length;i+=2)map[i]=1;
 const cmap='/CIDInit /ProcSet findresource begin\n12 dict begin\nbegincmap\n/CIDSystemInfo << /Registry (Adobe) /Ordering (UCS) /Supplement 0 >> def\n/CMapName /Adobe-Identity-UCS def\n/CMapType 2 def\n1 begincodespacerange\n<0000> <FFFF>\nendcodespacerange\n1 beginbfrange\n<0000> <FFFF> <0000>\nendbfrange\nendcmap\nCMapName currentdict /CMap defineresource pop\nend\nend';
 const file=c.register(c.flateStream(f,{Length1:f.length})),desc=c.register(c.obj({Type:'FontDescriptor',FontName:'Glyphless',Flags:4,FontBBox:[0,-200,500,800],ItalicAngle:0,Ascent:800,Descent:-200,CapHeight:800,StemV:80,FontFile2:file})),
 cid=c.register(c.obj({Type:'Font',Subtype:'CIDFontType2',BaseFont:'Glyphless',CIDSystemInfo:{Registry:S.of('Adobe'),Ordering:S.of('Identity'),Supplement:0},DW:500,FontDescriptor:desc,CIDToGIDMap:c.register(c.flateStream(map))}));
 return doc.ghostRef=c.register(c.obj({Type:'Font',Subtype:'Type0',BaseFont:'Glyphless',Encoding:'Identity-H',DescendantFonts:[cid],ToUnicode:c.register(c.flateStream(cmap))}))}
/* words [{s,x,y,w,z}] in y-up page units; m is the matrix that places that space on the page */
function ghostText(doc,pg,words,m=[1,0,0,1,0,0]){if(!words.length)return;const L=PDFLib,key=pg.node.newFontDictionary('Ghost',ghost(doc)),ops=[L.pushGraphicsState(),L.concatTransformationMatrix(...m),L.beginText(),L.setTextRenderingMode(3)];
 for(const w of words){if(!w.s||!(w.w>0))continue;let hex='';for(let i=0;i<w.s.length;i++)hex+=w.s.charCodeAt(i).toString(16).padStart(4,'0');ops.push(L.setFontAndSize(key,w.z),L.setCharacterSqueeze(w.w/(w.s.length*.5*w.z)*100),L.setTextMatrix(1,0,0,1,w.x,w.y),L.showText(L.PDFHexString.of(hex+'0020')))}
 pg.pushOperators(...ops,L.endText(),L.popGraphicsState())}

/* ---- the typesetter ---- */
const letters=f=>new Set(f.getCharacterSet());
async function setter(doc,face=$('face').value){const F=PDFLib.StandardFonts,sans=face==='sans',N=sans?['Helvetica','HelveticaBold','HelveticaOblique','HelveticaBoldOblique']:['TimesRoman','TimesRomanBold','TimesRomanItalic','TimesRomanBoldItalic'];
 const fonts={};for(const[k,n]of Object.entries({'':N[0],b:N[1],i:N[2],bi:N[3],m:'Courier',mb:'CourierBold'}))fonts[k]=await doc.embedFont(F[n]);
 const fk=s=>s.m?(s.b?'mb':'m'):(s.b?'b':'')+(s.i?'i':''),known=letters(fonts['']),ctx=canvas(1,1).getContext('2d');
 const can=ch=>known.has(ch.codePointAt(0));
 const css=(s,z)=>`${s.i?'italic ':''}${s.b?'700 ':''}${z}px ${s.m?'monospace':sans?'Arial,sans-serif':'"Times New Roman",serif'}`;
 const wide=(t,s,z,pic)=>{if(pic){ctx.font=css(s,z);return ctx.measureText(t).width}return fonts[fk(s)].widthOfTextAtSize(t,z)};
 const clean=t=>t.replace(/[\u200b\ufeff\u00ad\u0000-\u0009\u000b-\u001f]/g,'').replace(/[\u2010\u2011]/g,'-').replace(/\u202f/g,'\u00a0');
 const seg=self.Intl?.Segmenter?new Intl.Segmenter():null,chars=t=>seg?[...seg.segment(t)].map(x=>x.segment):[...t];
 /* runs to lines; a letter the PDF fonts lack is drawn as a picture so every script shows */
 const lines=(runs,z,max)=>{const L=[[]];let x=0,word=[],ww=0,gap=false;const sp=wide(' ',runs[0]||{},z),turn=how=>{L.push([]);L.at(-1).how=how;x=0};
  const put=()=>{if(!word.length)return;const g=gap&&L.at(-1).length?sp:0;if(x+g+ww>max&&L.at(-1).length)turn(' ');
   if(ww>max){let first=true;for(const p of word)for(const ch of chars(p.t)){const w=wide(ch,p.s,z,p.pic);if(x+w>max&&x)turn('');const e=L.at(-1).at(-1);if(e&&e.s===p.s&&e.pic===p.pic&&!first){e.t+=ch;e.w+=w}else L.at(-1).push({...p,t:ch,w,x,g:first&&gap});first=false;x+=w}}
   else{if(L.at(-1).length)x+=g;word.forEach((p,i)=>{L.at(-1).push({...p,x,g:!i&&g>0});x+=p.w})}
   word=[];ww=0;gap=false};
  for(const s of runs)for(const t of clean(s.t).split(/([ \n]+)/)){if(!t)continue;if(/^[ \n]+$/.test(t)){put();gap=true;for(const c of t)if(c==='\n')turn('\n');continue}const pic=[...t].some(c=>!can(c)),w=wide(t,s,z,pic);word.push({t,s,w,pic});ww+=w}
  put();while(L.length>1&&!L.at(-1).length)L.pop();for(const l of L)l.w=l.length?l.at(-1).x+l.at(-1).w:0;return L};
 const{rgb}=PDFLib,blue=rgb(.12,.18,.77);
 const draw=async(pg,line,x0,base,z,color)=>{const under=[];for(let i=0;i<line.length;i++){const p=line[i],col=p.s.u?blue:p.s.c||color;
   if(p.s.u)link(doc,pg,[x0+p.x,base-z*.25,x0+p.x+p.w,base+z*.8],p.s.u);
   if(!p.pic){let t=p.t,end=p.x+p.w;while(line[i+1]&&!line[i+1].pic&&line[i+1].s===p.s&&Math.abs(line[i+1].x-end-(line[i+1].g?wide(' ',p.s,z):0))<.7){const q=line[++i];t+=(q.g?' ':'')+q.t;end=q.x+q.w}pg.drawText(t.replace(/\u00a0/g,' '),{x:x0+p.x,y:base,size:z,font:fonts[fk(p.s)],...(col?{color:col}:{})});continue}
   let t=p.t;under.push({s:p.t,x:x0+p.x,y:base,w:p.w,z});while(line[i+1]?.pic&&line[i+1].s===p.s){const q=line[++i];t+=(q.g?' ':'')+q.t;under.push({s:q.t,x:x0+q.x,y:base,w:q.w,z})}
   const k=4,w=wide(t,p.s,z,true),c=canvas(w*k+8,z*1.8*k),g=c.getContext('2d');g.scale(k,k);g.font=css(p.s,z);if(col)g.fillStyle=`rgb(${[col.red,col.green,col.blue].map(v=>Math.round(v*255))})`;g.fillText(t,1,z*1.25);
   const im=await doc.embedPng(await(await blobOf(c)).arrayBuffer());pg.drawImage(im,{x:x0+p.x-1,y:base-z*.55,width:c.width/k,height:c.height/k})}
  ghostText(doc,pg,under)};
 return{fonts,lines,draw,wide}}
function link(doc,pg,rect,url){const c=doc.context;pg.node.addAnnot(c.register(c.obj({Type:'Annot',Subtype:'Link',Rect:rect,Border:[0,0,0],A:{Type:'Action',S:'URI',URI:PDFLib.PDFString.of(encodeURI(decodeURI2(url)))}})))}
const decodeURI2=u=>{try{return decodeURI(u)}catch{return u}};
const lineRuns=l=>{const o=[];for(const p of l){const t=(p.g?' ':'')+p.t,e=o.at(-1);if(e&&e.s===p.s)e.t+=t;else o.push({...p.s,t,s:p.s})}return o.map(({s,...r})=>r)};

async function setType(blocks){const{PDFDocument,rgb}=PDFLib,doc=await PDFDocument.create(),S=await setter(doc),{lines,draw,fonts}=S;let[W,H]=PAPER[$('paper').value];
 if(Math.max(0,...blocks.map(b=>b.k==='table'?Math.max(...b.rows.map(r=>r.length)):0))>7)[W,H]=[H,W];
 const M=W>H?46:68,up={s:.88,m:1,l:1.18}[$('tsize').value]||1,grey=rgb(.6,.6,.6),rec=[[]];
 let pg=doc.addPage([W,H]),y=H-M;const fresh=()=>{pg=doc.addPage([W,H]);y=H-M;rec.push([])};
 const Z={h1:[26,1.12,18,10],h2:[17,1.2,16,5],h3:[13,1.25,12,3],p:[11.5,1.42,0,8],li:[11.5,1.42,0,4],pre:[9.5,1.35,0,8]};let n=0;
 for(const b of blocks){if(++n%40===0)await tick();
  if(b.k==='break'){if(y<H-M)fresh();continue}
  if(b.k==='hr'){y-=8;if(y<M)fresh();pg.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:.6,color:grey});y-=14;rec.at(-1).push(b);continue}
  if(b.k==='img'){try{const im=await embedImg(doc,dataBlob(b.src)),k=Math.min(.75,(W-2*M)/im.width,(H-2*M)/im.height),h=im.height*k,w=im.width*k;if(y-h<M)fresh();pg.drawImage(im,{x:M,y:y-h,width:w,height:h});y-=h+12;rec.at(-1).push({...b,w,h})}catch{}continue}
  if(b.k==='table'){y=await setTable(b,y);continue}
  let[z,lead,before,after]=Z[b.k]||Z.p;z*=up;const ind=(b.ind||0)*20,max=W-2*M-ind,L=lines(b.runs,z,max),lh=z*lead;
  if(y<H-M)y-=before;if(b.k[0]==='h'&&y-lh*L.length-40<M)fresh();
  let part=null,parts=0;
  for(let i=0;i<L.length;i++){if(y-lh<M){fresh();part=null}
   if(!part){part={...b,runs:[],mark:parts++?null:b.mark};rec.at(-1).push(part)}
   if(!i&&b.mark)pg.drawText(b.mark,{x:M+ind-(b.mark==='•'?12:Math.max(16,fonts[''].widthOfTextAtSize(b.mark,z)+5)),y:y-z,size:z,font:fonts['']});
   const r=lineRuns(L[i]);if(part.runs.length&&r.length)r[0]={...r[0],t:(L[i].how??' ')+r[0].t};else if(part.runs.length)r.push({t:'\n'});part.runs.push(...r);
   await draw(pg,L[i],M+ind+(b.al==='c'?(max-L[i].w)/2:0),y-z,z);y-=lh}
  if(parts===1)part.runs=b.runs;y-=after}
 while(rec.length>1&&!rec.at(-1).length&&doc.getPageCount()>1){rec.pop();doc.removePage(doc.getPageCount()-1)}
 return{bytes:await doc.save(),rec};
 async function setTable(b,y0){y=y0;const cols=Math.max(1,...b.rows.map(r=>r.length)),pad=4,full=W-2*M;let z=(cols>10?7:cols>7?8.5:10)*up;
  /* give each column room for its longest word, then share the rest by how much it holds */
  const least=Array(cols).fill(18),want=Array(cols).fill(18);for(const r of b.rows.slice(0,400))r.forEach((c,i)=>{const t=c.map(q=>q.t).join(''),st=c[0]||{};want[i]=Math.max(want[i],Math.min(full*.6,S.wide(t.replace(/[^\x20-\x7e]/g,'x'),st,z)+2*pad+2));for(const w of t.split(/\s+/))least[i]=Math.max(least[i],Math.min(full/cols*1.6,S.wide(w.replace(/[^\x20-\x7e]/g,'x'),st,z)+2*pad+2))});
  const sum=a=>a.reduce((p,q)=>p+q,0);let cw;if(sum(want)<=full)cw=want.map(w=>w+(full-sum(want))*w/sum(want));else if(sum(least)>=full){const k=full/sum(least);cw=least.map(w=>w*k)}else{const k=(full-sum(least))/(sum(want)-sum(least)||1);cw=least.map((w,i)=>w+(want[i]-w)*k)}
  const at=cw.map((_,i)=>M+sum(cw.slice(0,i))),lh=z*1.35;let frag=null,n=0;
  for(const r of b.rows){if(++n%60===0)await tick();const cs=r.map((c,i)=>lines(c,z,cw[i]-2*pad)),tall=Math.max(1,...cs.map(c=>c.length));if(Math.min(tall*lh+8,H/2)>y-M){fresh();frag=null}
   if(!frag){frag={k:'table',rows:[]};rec.at(-1).push(frag)}frag.rows.push(r);
   pg.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:.5,color:grey});y-=4;
   for(let k=0;k<tall;k++){if(y-lh<M){fresh();frag=null}for(let c=0;c<cs.length;c++)if(cs[c][k])await draw(pg,cs[c][k],at[c]+pad+(r[c].n?cw[c]-2*pad-cs[c][k].w:0),y-z,z);y-=lh}y-=4}
  pg.drawLine({start:{x:M,y},end:{x:W-M,y},thickness:.5,color:grey});return y-14}}

/* ---- zipped office files ---- */
const parseXml=s=>new DOMParser().parseFromString(s,'application/xml');
async function openZip(buf){await lib('jszip');let z;try{z=await JSZip.loadAsync(buf)}catch{throw new Error('This file could not be read. It may be damaged or locked with a password.')}
 let total=0;z.forEach((_,f)=>{total+=f._data?.uncompressedSize||0});if(total>6e8)throw new Error('This file unpacks to more than 600 MB, which is too large to open here.');
 const X=async p=>{const f=z.file(p);return f?parseXml(await f.async('string')):null};
 const near=(p,t)=>{if(t[0]==='/')return t.slice(1);const a=p.split('/').slice(0,-1);for(const s of t.split('/'))s==='..'?a.pop():s!=='.'&&a.push(s);return a.join('/')};
 const rels=async p=>{const d=await X(p.replace(/([^/]+)$/,'_rels/$1.rels')),m={};if(d)for(const r of d.getElementsByTagName('Relationship'))m[r.getAttribute('Id')]={t:near(p,r.getAttribute('Target')),k:r.getAttribute('Type').split('/').pop()};return m};
 return{z,X,near,rels}}
const tags=(e,n)=>e?[...e.getElementsByTagName(n)]:[],tag1=(e,n)=>e?.getElementsByTagName(n)[0],kid=(e,n)=>e&&[...e.children].find(c=>c.tagName===n);

const BUILTIN={9:'0%',10:'0.00%',1:'0',2:'0.00',3:'#,##0',4:'#,##0.00',14:'d',15:'d',16:'d',17:'d',18:'t',19:'t',20:'t',21:'t',22:'dt',37:'#,##0',38:'#,##0',39:'#,##0.00',40:'#,##0.00',44:'#,##0.00'};
function showNum(v,code){const bare=(code||'').replace(/"[^"]*"|\[[^\]]*\]|\\./g,'');
 if(/^(d|t|dt)$/.test(code||'')||/[ymdhs]/i.test(bare)&&!/[#0]/.test(bare.replace(/0+$/,''))){const d=new Date(Math.round((v-25569)*864e5)),p=n=>String(n).padStart(2,'0'),day=`${d.getUTCFullYear()}-${p(d.getUTCMonth()+1)}-${p(d.getUTCDate())}`,hm=`${p(d.getUTCHours())}:${p(d.getUTCMinutes())}`,hasD=code==='d'||code==='dt'||/[yd]/i.test(bare),hasT=code==='t'||code==='dt'||/[hs]/i.test(bare);return[hasD&&day,hasT&&hm].filter(Boolean).join(' ')}
 const pct=/%/.test(bare),dec=(bare.split(';')[0].match(/\.([0#]+)/)||[])[1];if(!code||code==='General')return String(+v.toPrecision(12));
 const n=(pct?v*100:v),t=Math.abs(n).toLocaleString('en-US',{useGrouping:/,/.test(bare),minimumFractionDigits:dec?dec.replace(/#/g,'').length:0,maximumFractionDigits:dec?dec.length:0});
 const cur=(code.match(/[$€£¥₹]/)||[''])[0];return(n<0?'-':'')+cur+t+(pct?'%':'')}
async function xlsxBlocks(buf){const{X,rels,z}=await openZip(buf),wb=await X('xl/workbook.xml');if(!wb)throw new Error('This spreadsheet could not be read. Save it as .xlsx first.');const R=await rels('xl/workbook.xml'),out=[];
 const sst=await X('xl/sharedStrings.xml'),str=e=>tags(e,'t').filter(t=>t.parentNode.tagName!=='rPh').map(t=>t.textContent).join(''),shared=tags(sst,'si').map(str);
 const st=await X('xl/styles.xml'),fm={...BUILTIN};for(const f of tags(st,'numFmt'))fm[f.getAttribute('numFmtId')]=f.getAttribute('formatCode');
 const bolds=tags(tag1(st,'fonts'),'font').map(f=>!!kid(f,'b')),xf=tags(tag1(st,'cellXfs'),'xf').map(x=>({f:fm[x.getAttribute('numFmtId')],b:bolds[x.getAttribute('fontId')]}));
 const many=tags(wb,'sheet').filter(s=>!/hidden/i.test(s.getAttribute('state')||''));let cut=0;
 for(const s of many){const d=await X(R[s.getAttribute('r:id')]?.t||'');if(!d)continue;const rows=[];
  for(const r of tags(d,'row')){const row=[];for(const c of tags(r,'c')){const ref=(c.getAttribute('r')||'').replace(/\d/g,''),i=ref?[...ref].reduce((a,ch)=>a*26+ch.charCodeAt(0)-64,0)-1:row.length,t=c.getAttribute('t'),v=tag1(c,'v')?.textContent,sty=xf[c.getAttribute('s')]||{};if(i>200)continue;
    let val='',num=false;if(t==='s')val=shared[v]||'';else if(t==='inlineStr')val=str(c);else if(t==='b')val=v==='1'?'TRUE':'FALSE';else if(v!==undefined){if(t==='str'||t==='e'||isNaN(v))val=v;else{val=showNum(+v,sty.f);num=!/^\d{4}-\d\d|^\d\d:/.test(val)}}
    const cell=val===''?[]:[{t:val,b:sty.b}];cell.n=num;row[i]=cell}
   for(let i=0;i<row.length;i++)row[i]??=[];if(row.some(c=>c.length))rows.push(row);if(rows.length>=5000){cut++;break}}
  if(!rows.length)continue;const used=rows.reduce((a,r)=>{r.forEach((c,i)=>{if(c.length)a[i]=1});return a},[]);
  if(out.length)out.push({k:'break'});if(many.length>1)out.push({k:'h2',runs:[{t:s.getAttribute('name'),b:true}]});
  out.push({k:'table',rows:headAlign(rows.map(r=>used.map((u,i)=>u?r[i]||[]:null).filter(Boolean)))})}
 if(cut)out.note='Only the first 5,000 rows of each sheet were read.';return out}
function csvBlocks(text,tab){const sep=tab?'\t':(text.split('\n')[0].match(/;/g)||[]).length>(text.split('\n')[0].match(/,/g)||[]).length?';':',',rows=[];let row=[],f='',q=false;const cell=()=>{const c=f===''?[]:[{t:f,b:!rows.length}];c.n=rows.length>0&&f!==''&&!isNaN(f.replace(/[$,%\s]/g,''));row.push(c);f=''};
 for(let i=0;i<text.length;i++){const c=text[i];if(q){if(c==='"'){if(text[i+1]==='"'){f+='"';i++}else q=false}else f+=c}else if(c==='"'&&!f)q=true;else if(c===sep)cell();else if(c==='\n'){cell();if(row.some(x=>x.length))rows.push(row);row=[]}else if(c!=='\r')f+=c}
 if(f||row.length){cell();rows.push(row)}return rows.length?[{k:'table',rows:headAlign(rows)}]:[]}
const headAlign=R=>{if(R.length>1&&!R[0].some(c=>c.n))R[0].forEach((c,i)=>c.n=!!R[1][i]?.n);return R};
async function epubBlocks(buf){const{z,X,near}=await openZip(buf),c=await X('META-INF/container.xml'),opf=tag1(c,'rootfile')?.getAttribute('full-path'),d=opf&&await X(opf);if(!d)throw new Error('This book could not be read. It may be locked by its store.');
 const items={};for(const i of tags(d,'item').concat(tags(d,'opf:item')))items[i.getAttribute('id')]=near(opf,decodeURI2(i.getAttribute('href')));const out=[];
 for(const r of tags(d,'itemref').concat(tags(d,'opf:itemref'))){const p=items[r.getAttribute('idref')],f=p&&z.file(p);if(!f)continue;const s=await f.async('string');let h=parseXml(s);if(h.querySelector('parsererror'))h=new DOMParser().parseFromString(s,'text/html');
  for(const im of[...h.getElementsByTagName('img'),...h.getElementsByTagName('image')]){const u=im.getAttribute('src')||im.getAttribute('xlink:href'),g=u&&z.file(near(p,decodeURI2(u)));if(!g)continue;const t={png:'png',gif:'gif',svg:'svg+xml',webp:'webp'}[u.split('.').pop().toLowerCase()]||'jpeg',data=`data:image/${t};base64,${await g.async('base64')}`;
   if(im.localName==='img')im.setAttribute('src',data);else{const n=h.createElementNS('http://www.w3.org/1999/xhtml','img');n.setAttribute('src',data);(im.closest('svg')||im).replaceWith(n)}}
  const b=readBlocks(h.getElementsByTagName('body')[0]||h.documentElement);if(b.length){if(out.length)out.push({k:'break'});out.push(...b)}}
 return out}
async function odtBlocks(buf){const{z,X}=await openZip(buf),d=await X('content.xml');if(!d)throw new Error('This document could not be read.');const out=[],lv=(n,i)=>{for(const c of n.children){const t=c.localName;
  if(t==='h')out.push({k:'h'+Math.min(3,+c.getAttribute('text:outline-level')||1),runs:[{t:txt(c),b:true}]});else if(t==='p'){for(const im of c.getElementsByTagName('draw:image'))pics.push([out.length,im.getAttribute('xlink:href')]);const s=txt(c);if(s.trim())out.push(i?{k:'li',ind:i,mark:'•',runs:[{t:s}]}:{k:'p',runs:[{t:s}]});}
  else if(t==='list')for(const li of c.children)lv(li,i+1);else if(t==='table')out.push({k:'table',rows:tags(c,'table:table-row').map(r=>tags(r,'table:table-cell').map(x=>[{t:txt(x)}]))});else if(t==='section')lv(c,i)}},
 txt=n=>[...n.childNodes].map(c=>c.nodeType===3?c.data:c.localName==='s'?' '.repeat(+c.getAttribute('text:c')||1):c.localName==='tab'?'    ':c.localName==='line-break'?'\n':c.localName==='note'||c.localName==='frame'?'':txt(c)).join(''),pics=[];
 lv(tag1(d,'office:text')||d.documentElement,0);
 for(const[i,h]of pics.reverse()){const f=z.file(h);if(f)out.splice(i,0,{k:'img',src:`data:image/${/png$/i.test(h)?'png':'jpeg'};base64,${await f.async('base64')}`})}return out}

/* ---- PowerPoint: each slide is drawn in place ---- */
async function setSlides(buf){const{z,X,rels}=await openZip(buf),pr=await X('ppt/presentation.xml');if(!pr)throw new Error('This presentation could not be read. Save it as .pptx first.');
 const{PDFDocument,rgb}=PDFLib,doc=await PDFDocument.create(),S=await setter(doc,'sans'),R=await rels('ppt/presentation.xml'),E=12700,sz=tag1(pr,'p:sldSz'),W=+sz.getAttribute('cx')/E,H=+sz.getAttribute('cy')/E,rec=[],cache={};let missed=0;
 const load=async p=>cache[p]??={d:await X(p),r:await rels(p),p},by=(r,k)=>Object.values(r).find(x=>x.k===k)?.t;
 for(const id of tags(pr,'p:sldId')){await tick();const s=await load(R[id.getAttribute('r:id')].t);if(!s.d)continue;const lay=await load(by(s.r,'slideLayout')||''),mas=await load(by(lay.r||{},'slideMaster')||''),th=await load(by(mas.r||{},'theme')||'');
  const theme={};for(const c of tag1(th.d,'a:clrScheme')?.children||[])theme[c.localName]=[c.firstElementChild?.getAttribute('val'),c.firstElementChild?.getAttribute('lastClr')].find(v=>/^[0-9a-f]{6}$/i.test(v||''));
  const cm=tag1(mas.d,'p:clrMap'),name=n=>cm?.getAttribute(n)||{tx1:'dk1',bg1:'lt1',tx2:'dk2',bg2:'lt2'}[n]||n;
  const color=f=>{if(!f)return null;const c=f.tagName==='a:srgbClr'||f.tagName==='a:schemeClr'?f:tag1(f,'a:srgbClr')||tag1(f,'a:schemeClr')||tag1(f,'a:sysClr');if(!c)return null;const h=c.tagName==='a:schemeClr'?theme[name(c.getAttribute('val'))]:c.getAttribute('lastClr')||c.getAttribute('val');if(!/^[0-9a-f]{6}$/i.test(h||''))return null;let v=[0,2,4].map(i=>parseInt(h.substr(i,2),16)/255);const m=+(tag1(c,'a:lumMod')?.getAttribute('val')||1e5)/1e5,o=+(tag1(c,'a:lumOff')?.getAttribute('val')||0)/1e5;v=v.map(x=>Math.max(0,Math.min(1,x*m+o)));return rgb(...v)};
  const fillOf=p=>{const f=kid(p,'a:solidFill');if(f)return color(f);const g=kid(p,'a:gradFill');return g?color(tag1(g,'a:gs')):null};
  const pg=doc.addPage([W,H]),out=[];rec.push(out);
  for(const q of[s,lay,mas]){const bg=tag1(q.d,'p:bg');if(!bg)continue;const p=kid(bg,'p:bgPr'),c=p?fillOf(p):color(kid(bg,'p:bgRef')),b=p&&tag1(kid(p,'a:blipFill'),'a:blip');if(c)pg.drawRectangle({x:0,y:0,width:W,height:H,color:c});else if(b)await pic(b,q,0,0,W,H);break}
  async function pic(b,q,x,y,w,h){const t=q.r[b.getAttribute('r:embed')]?.t,f=t&&z.file(t);if(!f)return;if(!/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(t)){missed++;return}const bl=new Blob([await f.async('uint8array')],{type:/svg$/i.test(t)?'image/svg+xml':'image/'+t.split('.').pop().toLowerCase().replace('jpg','jpeg')});
   try{const sr=b.parentNode&&tag1(b.parentNode,'a:srcRect');let use=bl;if(sr&&sr.attributes.length){const im=await loadImg(bl),g=k=>+(sr.getAttribute(k)||0)/1e5,c=canvas(im.naturalWidth*(1-g('l')-g('r')),im.naturalHeight*(1-g('t')-g('b')));c.getContext('2d').drawImage(im,-im.naturalWidth*g('l'),-im.naturalHeight*g('t'));use=await blobOf(c)}
    pg.drawImage(await embedImg(doc,use),{x,y:H-y-h,width:w,height:h});if(w<W*.9)out.push({k:'img',src:await blobData(use),w,h})}catch{missed++}}
  const ph=e=>tag1(e,'p:ph'),match=(q,p)=>p&&tags(q.d,'p:sp').find(e=>{const o=ph(e);if(!o)return false;const t=n=>(n.getAttribute('type')||'body').replace('ctrTitle','title').replace('subTitle','body'),i=p.getAttribute('idx');return q===mas?t(o)===t(p):i?o.getAttribute('idx')===i:t(o)===t(p)});
  const box=(x,T)=>{const o=kid(x,'a:off'),e=kid(x,'a:ext');return o&&e?[T[0]+o.getAttribute('x')/E*T[2],T[1]+o.getAttribute('y')/E*T[3],e.getAttribute('cx')/E*T[2],e.getAttribute('cy')/E*T[3]]:null};
  const texts=async(tx,B,o)=>{const[x,y,w,h]=B,bp=o.bp,ins=k=>{for(const b of bp){const v=b?.getAttribute(k);if(v!==null&&v!==undefined)return v/E}return k==='lIns'||k==='rIns'?7.2:3.6},anc=bp.map(b=>b?.getAttribute('anchor')).find(Boolean)||'t';
   const paras=kids(tx,'a:p').map(p=>{const pp=kid(p,'a:pPr'),lv=+(pp?.getAttribute('lvl')||0),st=o.st.map(l=>l&&kid(l,`a:lvl${lv+1}pPr`)),pick=(a,d)=>pp?.getAttribute(a)??st.map(l=>l?.getAttribute(a)).find(v=>v!=null)??d,def=st.map(l=>l&&kid(l,'a:defRPr')),dz=+(def.map(d=>d?.getAttribute('sz')).find(Boolean)||1800)/100,db=def.map(d=>d?.getAttribute('b')).find(v=>v!=null)==='1',dc=def.map(d=>d&&color(kid(d,'a:solidFill'))).find(Boolean);
     let z=0;const runs=[];for(const r of p.children){if(r.tagName==='a:br'){runs.push({t:'\n'});continue}if(r.tagName!=='a:r'&&r.tagName!=='a:fld')continue;const rp=kid(r,'a:rPr'),t=kid(r,'a:t')?.textContent||'',b=rp?.getAttribute('b');z=Math.max(z,rp?.getAttribute('sz')?rp.getAttribute('sz')/100:dz);runs.push({t,b:b==null?db:b==='1',i:rp?.getAttribute('i')==='1',c:color(kid(rp,'a:solidFill'))||dc||o.col})}
     const none=pp&&kid(pp,'a:buNone'),bu=!none&&([pp,...st].map(l=>l&&(kid(l,'a:buNone')?'none':kid(l,'a:buChar')||kid(l,'a:buAutoNum')?'yes':0)).find(Boolean)==='yes');return{runs,z:z||dz,lv,al:pick('algn','l'),bu:bu&&runs.some(r=>r.t.trim())}});
   if(!paras.some(p=>p.runs.some(r=>r.t.trim())))return;const l=ins('lIns'),iw=Math.max(10,w-l-ins('rIns')),ih=h-ins('tIns')-ins('bIns');let k=1,set;
   for(;;){set=paras.map(p=>{const z=p.z*k,id=p.lv*z*.9+(p.bu?z*.9:0);return{p,z,id,L:S.lines(p.runs.length?p.runs:[{t:''}],z,iw-id)}});const tall=set.reduce((a,q)=>a+q.L.length*q.z*1.2+q.z*.25,0);if(tall<=ih+4||k<.45){set.tall=tall;break}k*=.94}
   let cy=y+ins('tIns')+(anc==='ctr'?Math.max(0,(ih-set.tall)/2):anc==='b'?Math.max(0,ih-set.tall):0);
   for(const{p,z,id,L}of set){if(p.bu)pg.drawText('•',{x:x+l+id-z*.8,y:H-cy-z,size:z,font:S.fonts[''],color:p.runs[0].c||rgb(0,0,0)});for(const ln of L){const off=p.al==='ctr'?(iw-id-ln.w)/2:p.al==='r'?iw-id-ln.w:0;await S.draw(pg,ln,x+l+id+off,H-cy-z,z,rgb(0,0,0));cy+=z*1.2}cy+=z*.25;
    if(p.runs.some(r=>r.t.trim()))out.push({k:o.title?'h2':p.bu?'li':'p',mark:p.bu?'•':null,ind:p.bu?p.lv+1:0,runs:p.runs.map(({c,...r})=>r)})}};
  const kids=(e,n)=>e?[...e.children].filter(c=>c.tagName===n):[];
  const tree=async(n,q,T,deco)=>{for(const e of n.children){const t=e.tagName;
   if(t==='p:grpSp'){const x=tag1(kid(e,'p:grpSpPr'),'a:xfrm'),b=x&&box(x,T),co=kid(x,'a:chOff'),ce=kid(x,'a:chExt');if(!b||!ce||!+ce.getAttribute('cx')||!+ce.getAttribute('cy'))await tree(e,q,T,deco);else{const sx=b[2]/(ce.getAttribute('cx')/E),sy=b[3]/(ce.getAttribute('cy')/E);await tree(e,q,[b[0]-co.getAttribute('x')/E*sx,b[1]-co.getAttribute('y')/E*sy,sx,sy],deco)}continue}
   const p=ph(e);if(deco&&p)continue;const sp=kid(e,'p:spPr'),L=match(lay,p),M=match(mas,L?ph(L):p);
   if(t==='p:graphicFrame'){const x=kid(e,'p:xfrm'),B=x&&box(x,T),tb=tag1(e,'a:tbl');if(!B)continue;if(!tb){missed++;continue}const cw=tags(tb,'a:gridCol').map(c=>c.getAttribute('w')/E),k=B[2]/(cw.reduce((a,b)=>a+b,0)||1),rows=[];let y=B[1];
     for(const r of kids(tb,'a:tr')){const h=r.getAttribute('h')/E;let x=B[0],i=0;const row=[];for(const c of kids(r,'a:tc')){const w=cw[i++]*k,f=fillOf(kid(c,'a:tcPr')||c),tx=kid(c,'a:txBody'),keep=out.length;pg.drawRectangle({x,y:H-y-h,width:w,height:h,borderColor:rgb(.7,.7,.7),borderWidth:.5,...(f?{color:f}:{})});if(tx)await texts(tx,[x,y,w,h],{bp:[kid(tx,'a:bodyPr')],st:[],col:null});out.length=keep;row.push(tx?[{t:kids(tx,'a:p').map(p=>tags(p,'a:t').map(v=>v.textContent).join('')).join('\n')}]:[]);x+=w}y+=h;rows.push(row)}out.push({k:'table',rows});continue}
   const x=[sp,kid(L,'p:spPr'),kid(M,'p:spPr')].map(v=>v&&kid(v,'a:xfrm')).find(Boolean),B=x&&box(x,T);if(!B)continue;
   if(t==='p:pic'){const b=tag1(e,'a:blip');if(b)await pic(b,q,...B);continue}
   if(t!=='p:sp'&&t!=='p:cxnSp')continue;const[bx,by2,bw,bh]=B,sty=kid(e,'p:style'),fill=kid(sp,'a:noFill')?null:fillOf(sp)||(sty&&t==='p:sp'?color(kid(sty,'a:fillRef')):null)||(!p?null:[L,M].map(v=>v&&fillOf(kid(v,'p:spPr'))).find(Boolean)),ln=kid(sp,'a:ln'),lc=ln&&!kid(ln,'a:noFill')?color(kid(ln,'a:solidFill')):null,g=tag1(sp,'a:prstGeom')?.getAttribute('prst')||'rect',st={...(fill?{color:fill}:{}),...(lc?{borderColor:lc,borderWidth:Math.max(.5,(ln.getAttribute('w')||9525)/E)}:{})};
   if(t==='p:cxnSp'||g==='line')pg.drawLine({start:{x:bx,y:H-by2},end:{x:bx+bw,y:H-by2-bh},thickness:+(ln?.getAttribute('w')||9525)/E,color:lc||rgb(.4,.4,.4)});
   else if(fill||lc){if(g==='ellipse')pg.drawEllipse({x:bx+bw/2,y:H-by2-bh/2,xScale:bw/2,yScale:bh/2,...st});else pg.drawRectangle({x:bx,y:H-by2-bh,width:bw,height:bh,...st})}
   const tx=kid(e,'p:txBody');if(tx){const ty=p?.getAttribute('type')||'',title=/title/i.test(ty)&&!/sub/i.test(ty),ms=tag1(mas.d,'p:txStyles'),base=p?kid(ms,title?'p:titleStyle':/^(dt|ftr|sldNum)$/.test(ty)?'p:otherStyle':'p:bodyStyle'):null;
    await texts(tx,B,{title,bp:[kid(tx,'a:bodyPr'),kid(kid(L,'p:txBody'),'a:bodyPr'),kid(kid(M,'p:txBody'),'a:bodyPr')],st:[kid(tx,'a:lstStyle'),kid(kid(L,'p:txBody'),'a:lstStyle'),kid(kid(M,'p:txBody'),'a:lstStyle'),base],col:sty?color(kid(sty,'a:fontRef')):color2(theme[name('tx1')])})}}};
  const color2=h=>/^[0-9a-f]{6}$/i.test(h||'')?rgb(...[0,2,4].map(i=>parseInt(h.substr(i,2),16)/255)):null,one=[0,0,1,1];
  if(s.d.documentElement.getAttribute('showMasterSp')!=='0')for(const q of[mas,lay])if(q.d)await tree(tag1(q.d,'p:spTree'),q,one,true);
  await tree(tag1(s.d,'p:spTree'),s,one,false)}
 return{bytes:await doc.save(),rec,note:missed?`${plural(missed,'chart')} in the slides could not be drawn.`:''}}

/* ---- sources ---- */
const NEED={need:'password'};
async function openSrc(s){let bytes=s.make?await s.make(s):s.bytes;s.rec=null;if(bytes.rec){s.rec=bytes.rec;s.note=bytes.note||s.note;bytes=bytes.bytes}
 try{s.pdf=await pdfjsLib.getDocument({data:bytes.slice(),password:s.pw,isEvalSupported:false,verbosity:0,CMapReaderFactory:CMaps,StandardFontDataFactory:StdFonts,cMapUrl:'x',cMapPacked:true,standardFontDataUrl:'x'}).promise}
 catch(e){if(e.name==='PasswordException')throw Object.assign(new Error(s.pw?'That password did not work. Try again.':'This PDF needs a password.'),NEED);throw new Error('This file could not be read as a PDF. It may be damaged.')}
 if(!s.make){const may=await s.pdf.getPermissions();if(may&&!s.pw&&!(may.includes(16)&&(may.includes(8)||may.includes(1024))))throw Object.assign(new Error('The owner of this PDF has locked copying or changes. Enter the owner password to go on.'),NEED)}
 s.lib=null;try{s.lib=await PDFLib.PDFDocument.load(bytes,{updateMetadata:false,...(s.pw?{password:s.pw}:{password:''})})}catch{}
 if(s.lib&&s.lib.getPageCount()!==s.pdf.numPages)s.lib=null;return s}
const IMG=/^(png|jpe?g|jfif|webp|gif|bmp|avif|svg|ico)$/;
async function sources(f,pw,depth=0){const n=f.name,ext=(n.match(/\.([^.]+)$/)?.[1]||'').toLowerCase(),s={name:n,pw,bytesIn:f.size};if(!f.size)throw new Error('This file is empty.');
 const buf=()=>f.arrayBuffer(),image=b=>{s.kind='image';s.make=x=>imagePdf(b,x)},docs=b=>{if(!b.length)throw new Error('Nothing to convert was found in this file.');s.kind='doc';s.note=b.note;s.blocks=b;s.make=()=>setType(b)};
 const head=new Uint8Array(await f.slice(0,4096).arrayBuffer()),starts=t=>[...t].every((c,i)=>head[i]===c.charCodeAt(0));
 if(ext==='pdf'||f.type==='application/pdf'||starts('%PDF'))s.bytes=new Uint8Array(await buf());
 else if(/^(heic|heif|hif)$/.test(ext))image(await heicBlobs(await buf()));
 else if(/^tiff?$/.test(ext))image(await tiffBlobs(await buf()));
 else if(IMG.test(ext)||f.type.startsWith('image/'))image([ext==='svg'?new Blob([f],{type:'image/svg+xml'}):f]);
 else if(ext==='docx'){await lib('mammoth');let h;try{h=(await mammoth.convertToHtml({arrayBuffer:await buf()})).value}catch{throw new Error('This Word file could not be read. It may be damaged or locked with a password.')}docs(readBlocks(h))}
 else if(/^(xlsx|xlsm)$/.test(ext))docs(await xlsxBlocks(await buf()));
 else if(/^(csv|tsv)$/.test(ext))docs(csvBlocks(await f.text(),ext==='tsv'));
 else if(/^(pptx|ppsx)$/.test(ext)){const b=await buf();s.kind='slides';s.make=()=>setSlides(b)}
 else if(ext==='epub')docs(await epubBlocks(await buf()));
 else if(ext==='odt')docs(await odtBlocks(await buf()));
 else if(ext==='zip'){if(depth)return[];const{z}=await openZip(await buf()),out=[];for(const e of Object.values(z.files).filter(e=>!e.dir&&!/(^|\/)(__MACOSX|\.)/.test(e.name)).sort((a,b)=>a.name.localeCompare(b.name,undefined,{numeric:true})).slice(0,300)){try{out.push(...await sources(new File([await e.async('blob')],e.name.split('/').pop()),undefined,1))}catch(x){if(x.stopped)throw x;out.skipped=(out.skipped||0)+1}}if(!out.length)throw new Error('No files that can be converted were found inside.');return out}
 else if(/^(md|markdown)$/.test(ext)){await lib('marked');docs(readBlocks(marked.parse(await f.text())))}
 else if(/^(html?|xhtml)$/.test(ext))docs(readBlocks(await f.text()));
 else if(/^(doc|xls|ppt)$/.test(ext))throw new Error(`Old .${ext} files are not supported. Save it as .${ext}x first.`);
 else if(/^(pages|numbers|key|rtf)$/.test(ext))throw new Error('This file type is not supported. Export it as PDF or Word first.');
 else if(!head.includes(0))docs(readBlocks('<pre>\n'+esc((await f.text()).replace(/\r\n?/g,'\n'))+'</pre>'));
 else throw new Error('This file type is not supported.');
 return[await openSrc(s)]}
let uid=0;
const newPage=(src,idx)=>({id:++uid,src,idx,rot:0,crop:null,marks:[],sel:false});
const pagesOf=s=>Array.from({length:s.pdf.numPages},(_,i)=>newPage(s,i));
const ready=(async()=>{await Promise.all([lib('pdflib'),lib('pdfjs')]);pdfjsLib.GlobalWorkerOptions.workerPort=new Worker(await LOCAL.url('vendor/pdfworker.js'))})();
