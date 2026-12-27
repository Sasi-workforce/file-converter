'use strict';
/* make.js: building PDFs. Copy pages, draw marks, lay text under scans, keep links,
   bookmarks and form fields, sweep out anything that belongs to no page, shrink, impose, lock. */
const nm=s=>PDFLib.PDFName.of(s);
const dictOf=o=>o instanceof PDFLib.PDFDict?o:o instanceof PDFLib.PDFStream?o.dict:null;
const annotsOf=node=>{const a=node.lookup(nm('Annots'));return a instanceof PDFLib.PDFArray?a:null};

/* Before copying: cut every thread from a page to other pages, scripts or app data. */
function scrub(s){if(s.clean)return;const{PDFDict,PDFArray,PDFName}=PDFLib;for(const pg of s.lib.getPages()){const n=pg.node;for(const k of['AA','B','PieceInfo','Thumb','StructParents','Metadata','PresSteps','Trans','Dur'])n.delete(nm(k));
  const A=annotsOf(n);if(!A)continue;const keep=[];for(let i=0;i<A.size();i++){const raw=A.get(i),d=s.lib.context.lookup(raw);if(!(d instanceof PDFDict))continue;const type=d.lookup(nm('Subtype')),act=d.lookup(nm('A')),kind=act instanceof PDFDict?act.lookup(nm('S')):null;d.delete(nm('P'));d.delete(nm('AA'));d.delete(nm('StructParent'));
   if(type===nm('Link')){if(d.has(nm('Dest'))||kind!==nm('URI'))continue;act.delete(nm('Next'))}else if(kind)d.delete(nm('A'));if(/^\/(FileAttachment|Movie|Sound|RichMedia|Screen|3D)$/.test(String(type)))continue;
   for(let f=d,t=0;t<9&&(f=f.lookup(nm('Parent')))instanceof PDFDict;t++){f.delete(nm('AA'));const k=f.lookup(nm('Kids'));if(k instanceof PDFArray)for(let j=0;j<k.size();j++){const w=k.lookup(j);if(w instanceof PDFDict){w.delete(nm('P'));w.delete(nm('AA'))}}}
   keep.push(raw)}
  n.set(nm('Annots'),s.lib.context.obj(keep))}
 s.clean=true}
async function goalOf(pdf,dest){try{const d=typeof dest==='string'?await pdf.getDestination(dest):dest;if(!Array.isArray(d))return-1;return typeof d[0]==='number'?d[0]:await pdf.getPageIndex(d[0])}catch{return-1}}

function keepForms(doc,sets){const{PDFDict,PDFArray,PDFObjectCopier,PDFHexString}=PDFLib,c=doc.context,fields=[],names=new Set();let dr=null,da=null;
 for(const[s,pgs]of sets){const af=s.lib.catalog.lookup(nm('AcroForm'));if(!(af instanceof PDFDict))continue;const live=new Set(),tops=new Set();
  for(const g of pgs){const A=annotsOf(g.node);if(!A)continue;for(let i=0;i<A.size();i++){let r=A.get(i),d=c.lookup(r);if(!(d instanceof PDFDict)||d.lookup(nm('Subtype'))!==nm('Widget'))continue;if(!(r instanceof PDFLib.PDFRef)){r=c.register(d);A.set(i,r)}live.add(r);for(let k=0;k<20&&d.get(nm('Parent'))instanceof PDFLib.PDFRef;k++){r=d.get(nm('Parent'));live.add(r);d=c.lookup(r)}tops.add(r)}}
  if(!tops.size)continue;for(const r of live){const k=c.lookup(r)?.lookup(nm('Kids'));if(k instanceof PDFArray)c.lookup(r).set(nm('Kids'),c.obj(Array.from({length:k.size()},(_,i)=>k.get(i)).filter(x=>live.has(x))))}
  for(const r of tops){const d=c.lookup(r),t=d.lookup(nm('T'));let v=t?.decodeText?.()||'field',u=v;for(let i=2;names.has(u);i++)u=v+' '+i;names.add(u);if(u!==v)d.set(nm('T'),PDFHexString.fromText(u));fields.push(r)}
  const copy=PDFObjectCopier.for(s.lib.context,c),R=af.lookup(nm('DR'));if(R instanceof PDFDict){const n=copy.copy(R);if(!dr)dr=n;else for(const[k,v]of n.entries()){const have=dr.lookup(k),add=c.lookup(v);if(have instanceof PDFDict&&add instanceof PDFDict){for(const[a,b]of add.entries())if(!have.has(a))have.set(a,b)}else if(!have)dr.set(k,v)}}da??=af.lookup(nm('DA'))&&copy.copy(af.lookup(nm('DA')))}
 if(fields.length)doc.catalog.set(nm('AcroForm'),c.register(c.obj({Fields:fields,...(dr?{DR:dr}:{}),...(da?{DA:da}:{})})));return fields.length}

async function bookmarks(doc,ps,out,byFile){const c=doc.context,srcs=[...new Set(ps.map(p=>p.src))],pageFor=(s,i)=>{const k=ps.findIndex(p=>p.src===s&&p.idx===i);return k<0?null:out[k]},tree=[];
 for(const s of srcs){const conv=async(a,deep)=>{const r=[];for(const o of a||[]){const g=pageFor(s,await goalOf(s.pdf,o.dest)),k=deep<6?await conv(o.items,deep+1):[];if(g&&o.title)r.push({t:o.title,g,k});else r.push(...k)}return r},own=await conv(await s.pdf.getOutline().catch(()=>null),0);
  if(srcs.length>1&&byFile)tree.push({t:s.name.replace(/\.[^.]+$/,''),g:out[ps.findIndex(p=>p.src===s)],k:own});else tree.push(...own)}
 if(!tree.length)return;const build=(a,parent)=>{const refs=a.map(()=>c.nextRef());let n=0;a.forEach((o,i)=>{const d=c.obj({Title:PDFLib.PDFHexString.fromText(o.t),Parent:parent,Dest:[o.g.ref,'XYZ',null,null,null]});if(i)d.set(nm('Prev'),refs[i-1]);if(i<a.length-1)d.set(nm('Next'),refs[i+1]);if(o.k.length){const k=build(o.k,refs[i]);d.set(nm('First'),k.r[0]);d.set(nm('Last'),k.r.at(-1));d.set(nm('Count'),c.obj(-k.r.length))}c.assign(refs[i],d);n++});return{r:refs}};
 const root=c.nextRef(),k=build(tree,root);c.assign(root,c.obj({Type:'Outlines',First:k.r[0],Last:k.r.at(-1),Count:tree.length}));doc.catalog.set(nm('Outlines'),root)}

/* Keep only what the pages in this file reach. Nothing from a removed or blacked-out page stays behind. */
function sweep(doc){const{PDFRef,PDFDict,PDFArray,PDFStream}=PDFLib,c=doc.context,mine=new Set(doc.getPages().map(p=>p.ref)),seen=new Set(),todo=[c.trailerInfo.Root,c.trailerInfo.Info].filter(Boolean);
 while(todo.length){const o=todo.pop();if(o instanceof PDFRef){if(seen.has(o))continue;const v=c.lookup(o);if(v instanceof PDFDict&&v.get(nm('Type'))===nm('Page')&&!mine.has(o))continue;seen.add(o);if(v)todo.push(v)}else if(o instanceof PDFDict)for(const[,v]of o.entries())todo.push(v);else if(o instanceof PDFArray)for(let i=0;i<o.size();i++)todo.push(o.get(i));else if(o instanceof PDFStream)todo.push(o.dict)}
 for(const[r]of c.enumerateIndirectObjects())if(!seen.has(r))c.delete(r)}

/* Shrink the pictures inside a PDF and leave its text alone. */
async function shrink(doc,level,step){const{PDFRawStream,PDFNumber,PDFArray,PDFDict}=PDFLib,c=doc.context,[max,q]=level==='low'?[1100,.5]:[1800,.7],L=c.enumerateIndirectObjects().filter(([,o])=>o instanceof PDFRawStream&&o.dict.lookup(nm('Subtype'))===nm('Image'));let n=0;
 for(const[ref,o]of L){step?.(`Shrinking picture ${++n} of ${L.length}.`);await tick();try{const d=o.dict,num=k=>{const v=d.lookup(nm(k));return v instanceof PDFNumber?v.asNumber():0},w=num('Width'),h=num('Height');if(w*h<30000||d.has(nm('ImageMask'))||d.has(nm('Mask'))||d.has(nm('Decode')))continue;let f=d.lookup(nm('Filter'));if(f instanceof PDFArray)f=f.size()===1?f.lookup(0):null;let cs=d.lookup(nm('ColorSpace')),ch=0;if(cs===nm('DeviceRGB'))ch=3;else if(cs===nm('DeviceGray'))ch=1;else if(cs instanceof PDFArray){const k=cs.lookup(0);if(k===nm('ICCBased'))ch=cs.lookup(1).dict.lookup(nm('N')).asNumber();else if(k===nm('CalRGB'))ch=3;else if(k===nm('CalGray'))ch=1}if(ch!==1&&ch!==3)continue;
   let im;if(f===nm('DCTDecode'))im=await createImageBitmap(new Blob([o.contents],{type:'image/jpeg'}),{imageOrientation:'none'}).catch(()=>createImageBitmap(new Blob([o.contents],{type:'image/jpeg'})));
   else if(f===nm('FlateDecode')&&num('BitsPerComponent')===8){let b=PDFLib.decodePDFRawStream(o).decode();const dp=d.lookup(nm('DecodeParms')),P=dp instanceof PDFDict?dp.lookup(nm('Predictor'))?.asNumber()||1:1,row=w*ch;if(P>=10&&b.length>=(row+1)*h)b=unfilter(b,row,h,ch);else if(P!==1&&b.length!==row*h)continue;if(b.length<row*h)continue;const x=new ImageData(w,h),a=x.data;for(let i=0,j=0;i<w*h*4;i+=4,j+=ch){a[i]=b[j];a[i+1]=b[j+(ch>1?1:0)];a[i+2]=b[j+(ch>1?2:0)];a[i+3]=255}im=await createImageBitmap(x)}else continue;
   if(im.width!==w||im.height!==h)continue;const k=Math.min(1,max/Math.max(w,h)),cv=canvas(w*k,h*k);const g=cv.getContext('2d');g.imageSmoothingQuality='high';g.drawImage(im,0,0,cv.width,cv.height);im.close();const out=await bytesOf(await blobOf(cv,'image/jpeg',q));if(out.length>o.contents.length*.92)continue;
   const e=d.clone(c);for(const[k,v]of Object.entries({Filter:nm('DCTDecode'),ColorSpace:nm('DeviceRGB'),Width:PDFNumber.of(cv.width),Height:PDFNumber.of(cv.height),BitsPerComponent:PDFNumber.of(8),Length:PDFNumber.of(out.length)}))e.set(nm(k),v);e.delete(nm('DecodeParms'));c.assign(ref,PDFRawStream.of(e,out))}catch(x){if(x.stopped)throw x}}}
function unfilter(b,row,h,bpp){const o=new Uint8Array(row*h);for(let y=0,p=0;y<h;y++){const t=b[p++],s=y*row;for(let x=0;x<row;x++){const a=x>=bpp?o[s+x-bpp]:0,u=y?o[s+x-row]:0,c=x>=bpp&&y?o[s+x-row-bpp]:0;let v=b[p++];if(t===1)v+=a;else if(t===2)v+=u;else if(t===3)v+=(a+u)>>1;else if(t===4){const q=a+u-c,A=Math.abs(q-a),B=Math.abs(q-u),C=Math.abs(q-c);v+=A<=B&&A<=C?a:B<=C?u:c}o[s+x]=v}}return o}

/* several pages to a sheet, a folded booklet, or every page on one paper size */
async function impose(bytes,how,paper){const{PDFDocument,PDFStream,PDFDict}=PDFLib,src=await PDFDocument.load(bytes),out=await PDFDocument.create(),L=PDFLib;for(const pg of src.getPages())bake(src,pg);
 const P=src.getPages(),hold=P.filter(p=>p.node.lookup(nm('Contents'))),E=new Map();if(hold.length){const em=await out.embedPages(hold,hold.map(p=>{const b=p.getCropBox();return{left:b.x,bottom:b.y,right:b.x+b.width,top:b.y+b.height}}));hold.forEach((p,i)=>E.set(p,em[i]))}
 const[pw,ph]=PAPER[paper],turned=p=>{const b=p.getCropBox(),r=((p.getRotation().angle%360)+360)%360;return{r,w:r%180?b.height:b.width,h:r%180?b.width:b.height,b}},m=how==='one'?0:18;
 const put=(g,p,x,y,w,h)=>{const e=p&&E.get(p);if(!e)return;const t=turned(p),k=Math.min((w-2*m)/t.w,(h-2*m)/t.h,how==='one'?9:1.6),ox=x+(w-t.w*k)/2,oy=y+(h-t.h*k)/2,[a,b,c,d,ex,ey]={0:[1,0,0,1,0,0],90:[0,-1,1,0,0,t.b.width],180:[-1,0,0,-1,t.b.width,t.b.height],270:[0,1,-1,0,t.b.height,0]}[t.r]||[1,0,0,1,0,0];g.pushOperators(L.pushGraphicsState(),L.concatTransformationMatrix(a*k,b*k,c*k,d*k,ox+ex*k,oy+ey*k));g.drawPage(e,{x:0,y:0});g.pushOperators(L.popGraphicsState())};
 if(how==='one')for(const p of P){const t=turned(p),wide=t.w>t.h,W=wide?ph:pw,H=wide?pw:ph;put(out.addPage([W,H]),p,0,0,W,H)}
 else if(how==='two')for(let i=0;i<P.length;i+=2){const g=out.addPage([ph,pw]);put(g,P[i],0,0,ph/2,pw);put(g,P[i+1],ph/2,0,ph/2,pw)}
 else if(how==='four'){const wide=turned(P[0]).w>turned(P[0]).h,W=wide?ph:pw,H=wide?pw:ph;for(let i=0;i<P.length;i+=4){const g=out.addPage([W,H]);[0,1,2,3].forEach(j=>put(g,P[i+j],(j%2)*W/2,j<2?H/2:0,W/2,H/2))}}
 else{const n=Math.ceil(P.length/4)*4;for(let i=0;i<n/2;i++){const g=out.addPage([ph,pw]),[l,r]=i%2?[i,n-1-i]:[n-1-i,i];put(g,P[l],0,0,ph/2,pw);put(g,P[r],ph/2,0,ph/2,pw)}}
 return out}
/* draw notes, stamps and form fields into the page itself */
function bake(doc,pg){const{PDFDict,PDFStream,PDFNumber,PDFArray}=PDFLib,L=PDFLib,A=annotsOf(pg.node);if(!A)return;for(let i=0;i<A.size();i++){const d=A.lookup(i);if(!(d instanceof PDFDict))continue;const f=d.lookup(nm('F'))?.asNumber?.()||0,t=d.lookup(nm('Subtype'));if(f&2||f&32||t===nm('Popup')||t===nm('Link'))continue;let n=d.lookup(nm('AP'))instanceof PDFDict?d.lookup(nm('AP')).lookup(nm('N')):null;if(n instanceof PDFDict)n=n.lookup(d.lookup(nm('AS'))||nm('Off'));if(!(n instanceof PDFStream))continue;
  const nums=a=>a instanceof PDFArray?Array.from({length:a.size()},(_,i)=>a.lookup(i).asNumber()):null,R=nums(d.lookup(nm('Rect'))),B=nums(n.dict.lookup(nm('BBox'))),M=nums(n.dict.lookup(nm('Matrix')))||[1,0,0,1,0,0];if(!R||!B)continue;const pts=[[B[0],B[1]],[B[2],B[1]],[B[0],B[3]],[B[2],B[3]]].map(([x,y])=>[M[0]*x+M[2]*y+M[4],M[1]*x+M[3]*y+M[5]]),x0=Math.min(...pts.map(p=>p[0])),x1=Math.max(...pts.map(p=>p[0])),y0=Math.min(...pts.map(p=>p[1])),y1=Math.max(...pts.map(p=>p[1]));if(x1-x0<.01||y1-y0<.01)continue;
  const rx=Math.min(R[0],R[2]),ry=Math.min(R[1],R[3]),sx=Math.abs(R[2]-R[0])/(x1-x0),sy=Math.abs(R[3]-R[1])/(y1-y0);n.dict.set(nm('Type'),nm('XObject'));n.dict.set(nm('Subtype'),nm('Form'));const ref=doc.context.getObjectRef(n)||doc.context.register(n),key=pg.node.newXObject('Ann',ref);pg.pushOperators(L.pushGraphicsState(),L.concatTransformationMatrix(sx,0,0,sy,rx-x0*sx,ry-y0*sy),L.drawObject(key),L.popGraphicsState())}
 pg.node.delete(nm('Annots'))}

async function toPdf(ps,step,o,start=0){const{PDFDocument,degrees,rgb}=PDFLib,L=PDFLib,doc=await PDFDocument.create(),made=[],flat=p=>o.size==='flat'||!p.src.lib||p.marks.some(m=>m.k==='cover'),sets=[],hidden=ps.some(p=>p.marks.some(m=>m.k==='cover'));let shots=0,lost=0;
 for(const s of new Set(ps.map(p=>p.src))){const mine=ps.filter(p=>p.src===s&&!flat(p));if(!mine.length)continue;scrub(s);const c=await doc.copyPages(s.lib,mine.map(p=>p.idx));mine.forEach((p,i)=>made[ps.indexOf(p)]=c[i]);sets.push([s,c])}
 const out=[],links=[];for(let i=0;i<ps.length;i++){const p=ps[i];step(o.ocr!=='off'?'Reading':'Setting');let pg=made[i],at=[1,0,0,1,0,0],W,H;const q=await view(p);W=q.W;H=q.H;
  let words=null;if(o.ocr!=='off'){const t=await q.pg.getTextContent(),n=t.items.reduce((a,x)=>a+(x.str||'').trim().length,0);if(o.ocr==='all'||flat(p)||await isScan(q,n))words=await recognise(p,o.lang)}
  if(pg){doc.addPage(pg);if(p.rot)pg.setRotation(degrees(((pg.getRotation().angle+p.rot)%360+360)%360));
   if(p.crop){const[a,b,c,d]=p.crop,x=Math.min(a,c),y=Math.min(b,d),w=Math.abs(c-a),h=Math.abs(d-b);pg.setCropBox(x,y,w,h);pg.setMediaBox(x,y,w,h);for(const k of['BleedBox','TrimBox','ArtBox'])pg.node.delete(nm(k))}
   at=placeOf(q);if(p.marks.length)await pdfMarks(doc,pg,p.marks);
   for(const a of await q.pg.getAnnotations().catch(()=>[]))if(a.subtype==='Link'&&a.dest){const g=await goalOf(p.src.pdf,a.dest),k=g<0?-1:ps.findIndex(x=>x.src===p.src&&x.idx===g);if(k>=0)links.push([i,k,a.rect]);else lost++}}
  else{const c=await paint(p,{scale:(o.size==='flat'?150:200)/72}),im=await doc.embedJpg(await bytesOf(await blobOf(c,'image/jpeg',o.size==='flat'?.7:.88)));c.width=0;pg=doc.addPage([W,H]);pg.drawImage(im,{x:0,y:0,width:W,height:H});if(o.size!=='flat'&&!p.src.lib)shots++}
  if(words?.length)ghostText(doc,pg,words.map(w=>({...w,y:H-w.y})),at);
  if(o.mark){const f=doc.markFont??=await doc.embedFont(L.StandardFonts.HelveticaBold);const known=letters(f),t=[...o.mark].filter(c=>known.has(c.codePointAt(0))).join('')||' ';const a=Math.atan2(H,W),z=Math.min(140,Math.hypot(W,H)*.72/f.widthOfTextAtSize(t,1)),w=f.widthOfTextAtSize(t,z);pg.pushOperators(L.pushGraphicsState(),L.concatTransformationMatrix(...at));pg.drawText(t,{x:W/2-Math.cos(a)*w/2+Math.sin(a)*z*.35,y:H/2-Math.sin(a)*w/2-Math.cos(a)*z*.35,size:z,font:f,rotate:degrees(a/RAD),color:rgb(.35,.35,.4),opacity:.2});pg.pushOperators(L.popGraphicsState())}
  if(o.nums!=='none'){const f=doc.numFont??=await doc.embedFont(L.StandardFonts.TimesRoman),k=start+i+(+o.numstart||1),t={n:`${k}`,of:`${k} of ${start+ps.length+(+o.numstart||1)-1}`,dash:`– ${k} –`}[o.nums],z=11,w=f.widthOfTextAtSize(t,z),x=o.numpos[1]==='c'?(W-w)/2:o.numpos[1]==='r'?W-36-w:36,y=o.numpos[0]==='t'?H-30:22;pg.pushOperators(L.pushGraphicsState(),L.concatTransformationMatrix(...at));pg.drawText(t,{x,y,size:z,font:f});pg.pushOperators(L.popGraphicsState())}
  out.push(pg);if(i%6===0)await tick()}
 for(const[i,k,r]of links){const c=doc.context;out[i].node.addAnnot(c.register(c.obj({Type:'Annot',Subtype:'Link',Rect:r,Border:[0,0,0],Dest:[out[k].ref,'XYZ',null,null,null]})))}
 const forms=keepForms(doc,sets);if(!hidden)await bookmarks(doc,ps,out,true);await doc.flush();sweep(doc);
 const sm=o.size==='mid'||o.size==='low';if(sm)await shrink(doc,o.size,t=>say(t));
 let fin=doc;if(o.sheet!=='keep'){step('Laying out');fin=await impose(await doc.save({useObjectStreams:true,updateFieldAppearances:false}),o.sheet,o.paper)}
 fin.setTitle(o.title,{showInWindowTitleBar:true});fin.setProducer('File converter');fin.setCreator('File converter');fin.setCreationDate(new Date());fin.setModificationDate(new Date());
 if(o.pass){fin.encrypt({userPassword:o.pass,ownerPassword:o.pass+uuid(),permissions:{printing:'highResolution',modifying:true,copying:true,annotating:true,fillingForms:true,contentAccessibility:true,documentAssembly:true}})}
 const data=new Blob([await fin.save({useObjectStreams:!o.pass,updateFieldAppearances:false})],{type:'application/pdf'}),note=[pics(shots,'could not be copied directly and went in as'),hidden?'Blacked-out pages are flat pictures, so nothing is left underneath.':'',o.pass?'Locked with your password.':'',o.sheet==='booklet'?'Print on both sides, flipped on the short edge, then fold.':''].filter(Boolean).join(' ');
 return{ext:'pdf',data,note}}
