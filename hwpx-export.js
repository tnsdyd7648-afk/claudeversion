// v3.29.0 상담일지를 한글 파일(.hwpx)로 내려받기.
// - 한글로 저장한 빈 문서(hwpx-template.js)를 바탕으로, 상담일지 화면과 같은 표(상담 제목, 검사도구|상담주제 …
//   상담결과)를 상담일지 한 건마다 한 쪽씩 만든다.
// - hwpx는 zip 파일이다. 첫 파일 mimetype은 압축하지 않고 맨 앞에 둔다(한글이 이것으로 형식을 알아봄).
// - 브라우저(window.RehabHwpx)와 node 시험(module.exports) 양쪽에서 쓴다. 바깥 라이브러리는 쓰지 않는다.
(function(g){
'use strict';
const T=(typeof module!=='undefined'&&module.exports)?require('./hwpx-template.js'):g.HwpxTemplate;

// 상담일지 화면(app.js notesPage)과 같은 순서·같은 이름. [왼쪽 이름, 칸, 오른쪽 이름, 칸] 또는 한 줄 전체.
// 칸 높이는 화면 칸 최소 높이(제목 46px, 보통 58px, 상담내용 225px, 상담결과 100px)를 1px≈75 HWPUNIT로 옮김. 글이 길면 한글이 칸을 늘림.
const ROWS=[
 {wide:['상담 제목','title'],h:3450},
 {pair:['검사도구','tool','상담주제','topic'],h:4350},
 {pair:['상담목적/목표','purpose','상담개요','overview'],h:4350},
 {pair:['상담사유','reason','상담장소','location'],h:4350},
 {wide:['상담내용','content'],h:16900},
 {pair:['상담자의견','counselorOpinion','개입내용','intervention'],h:4350},
 {wide:['상담결과','result'],h:7500}
];
const PAGE_W=42520;           // A4, 왼쪽·오른쪽 여백 30mm(빈 문서 그대로)의 본문 너비(HWPUNIT)
const LABEL_W=8700, VALUE_W=(PAGE_W-2*LABEL_W)/2; // 이름 칸 + 내용 칸 두 쌍 = 본문 너비
const BF_CELL=3, BF_LABEL=4;  // 테두리(실선), 테두리+옅은 회색 바탕
// 칸 이름·상담 제목 모양은 사용자가 한글에서 직접 고친 예시(2026-12-09)를 따름: 칸 이름 굵게 11pt·파란 바탕 #C0CDEF·양쪽 정렬·낱말 단위 줄바꿈, 상담 제목 굵게 13pt.
const CP_NORMAL=0, CP_BOLD=7, CP_TITLE=8, CP_LABEL=9, CP_TITLEVAL=10;
const PP_BODY=0, PP_CENTER=20, PP_CELL=21, PP_LABEL=22;

function esc(s){return String(s??'').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F￾￿]/g,'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))}
function lines(s){const t=String(s??'').replace(/\r\n?/g,'\n').replace(/\t/g,'    ');const a=t.split('\n');while(a.length>1&&!a[a.length-1].trim())a.pop();while(a.length>1&&!a[0].trim())a.shift();return a}

// ---------- header.xml: 표 테두리 2개, 굵은 글자 2개, 문단 모양 2개를 더함 ----------
function bump(xml,tag,add){const re=new RegExp('<hh:'+tag+' itemCnt="(\\d+)">');const m=xml.match(re);if(!m)throw Error('hwpx 틀에 '+tag+'가 없음');return {xml:xml.replace(re,`<hh:${tag} itemCnt="${Number(m[1])+add}">`),n:Number(m[1])}}
function itemById(xml,tag,id){const s=xml.indexOf(`<hh:${tag} id="${id}"`);if(s<0)throw Error(`hwpx 틀에 ${tag} ${id}가 없음`);const close=`</hh:${tag}>`;const e=xml.indexOf(close,s);return xml.slice(s,e+close.length)}
function buildHeader(){
 let h=T['Contents/header.xml'];
 let r=bump(h,'borderFills',2);h=r.xml;if(r.n!==2)throw Error('hwpx 틀 테두리 개수가 예상과 다름');
 const border=(id,fill)=>`<hh:borderFill id="${id}" threeD="0" shadow="0" centerLine="NONE" breakCellSeparateLine="0"><hh:slash type="NONE" Crooked="0" isCounter="0"/><hh:backSlash type="NONE" Crooked="0" isCounter="0"/><hh:leftBorder type="SOLID" width="0.12 mm" color="#000000"/><hh:rightBorder type="SOLID" width="0.12 mm" color="#000000"/><hh:topBorder type="SOLID" width="0.12 mm" color="#000000"/><hh:bottomBorder type="SOLID" width="0.12 mm" color="#000000"/><hh:diagonal type="SOLID" width="0.1 mm" color="#000000"/>${fill?`<hc:fillBrush><hc:winBrush faceColor="${fill}" hatchColor="#999999" alpha="0"/></hc:fillBrush>`:''}</hh:borderFill>`;
 h=h.replace('</hh:borderFills>',border(BF_CELL,'')+border(BF_LABEL,'#C0CDEF')+'</hh:borderFills>');
 r=bump(h,'charProperties',4);h=r.xml;if(r.n!==7)throw Error('hwpx 틀 글자 모양 개수가 예상과 다름');
 const cp0=itemById(h,'charPr',0);
 const boldOf=(id,height)=>cp0.replace('<hh:charPr id="0"',`<hh:charPr id="${id}"`).replace('height="1000"',`height="${height}"`).replace('<hh:underline','<hh:bold/><hh:underline');
 h=h.replace('</hh:charProperties>',boldOf(CP_BOLD,1000)+boldOf(CP_TITLE,1600)+boldOf(CP_LABEL,1100)+boldOf(CP_TITLEVAL,1300)+'</hh:charProperties>');
 r=bump(h,'paraProperties',3);h=r.xml;if(r.n!==20)throw Error('hwpx 틀 문단 모양 개수가 예상과 다름');
 const pp0=itemById(h,'paraPr',0);
 const center=pp0.replace('<hh:paraPr id="0"',`<hh:paraPr id="${PP_CENTER}"`).replace('horizontal="JUSTIFY"','horizontal="CENTER"');
 const cell=pp0.replace('<hh:paraPr id="0"',`<hh:paraPr id="${PP_CELL}"`).replace('horizontal="JUSTIFY"','horizontal="LEFT"').replace(/<hh:lineSpacing type="PERCENT" value="160"/g,'<hh:lineSpacing type="PERCENT" value="130"');
 const label=pp0.replace('<hh:paraPr id="0"',`<hh:paraPr id="${PP_LABEL}"`).replace('breakNonLatinWord="BREAK_WORD"','breakNonLatinWord="KEEP_WORD"').replace(/<hh:lineSpacing type="PERCENT" value="160"/g,'<hh:lineSpacing type="PERCENT" value="130"');
 h=h.replace('</hh:paraProperties>',center+cell+label+'</hh:paraProperties>');
 return h;
}

// ---------- section0.xml ----------
function buildSection(docs){
 const sk=T['Contents/section0.xml'];
 const head=sk.slice(0,sk.indexOf('<hp:p '));
 const rs=sk.indexOf('<hp:run charPrIDRef="0"><hp:secPr'),re=sk.indexOf('</hp:run>',sk.indexOf('</hp:ctrl>',rs))+'</hp:run>'.length;
 if(rs<0||re<rs)throw Error('hwpx 틀에 쪽 설정이 없음');
 const secRun=sk.slice(rs,re);
 let pid=0,tid=0;
 const P=(runs,{pp=PP_BODY,pageBreak=false}={})=>`<hp:p id="${++pid}" paraPrIDRef="${pp}" styleIDRef="0" pageBreak="${pageBreak?1:0}" columnBreak="0" merged="0">${runs}</hp:p>`;
 const R=(text,cp=CP_NORMAL)=>`<hp:run charPrIDRef="${cp}">${text?`<hp:t>${esc(text)}</hp:t>`:'<hp:t/>'}</hp:run>`;
 const cellParas=(text,cp,pp=PP_CELL)=>lines(text).map(l=>P(R(l,cp),{pp})).join('');
 const tc=(col,row,span,w,h,bf,inner,valign)=>`<hp:tc name="" header="0" hasMargin="0" protect="0" editable="0" dirty="0" borderFillIDRef="${bf}"><hp:subList id="" textDirection="HORIZONTAL" lineWrap="BREAK" vertAlign="${valign}" linkListIDRef="0" linkListNextIDRef="0" textWidth="0" textHeight="0" hasTextRef="0" hasNumRef="0">${inner}</hp:subList><hp:cellAddr colAddr="${col}" rowAddr="${row}"/><hp:cellSpan colSpan="${span}" rowSpan="1"/><hp:cellSz width="${w}" height="${h}"/><hp:cellMargin left="510" right="510" top="283" bottom="283"/></hp:tc>`;
 const table=n=>{
  const trs=ROWS.map((row,ri)=>{
   const lab=(name,c)=>tc(c,ri,1,LABEL_W,row.h,BF_LABEL,cellParas(name,CP_LABEL,PP_LABEL),'CENTER');
   const val=(key,c,span,w)=>tc(c,ri,span,w,row.h,BF_CELL,cellParas(n[key],key==='title'?CP_TITLEVAL:CP_NORMAL),'TOP');
   if(row.wide)return `<hp:tr>${lab(row.wide[0],0)}${val(row.wide[1],1,3,PAGE_W-LABEL_W)}</hp:tr>`;
   const [l1,k1,l2,k2]=row.pair;return `<hp:tr>${lab(l1,0)}${val(k1,1,1,VALUE_W)}${lab(l2,2)}${val(k2,3,1,VALUE_W)}</hp:tr>`;
  }).join('');
  const H=ROWS.reduce((a,r)=>a+r.h,0);
  return `<hp:run charPrIDRef="0"><hp:tbl id="${1000+(++tid)}" zOrder="${tid-1}" numberingType="TABLE" textWrap="TOP_AND_BOTTOM" textFlow="BOTH_SIDES" lock="0" dropcapstyle="None" pageBreak="CELL" repeatHeader="0" rowCnt="${ROWS.length}" colCnt="4" cellSpacing="0" borderFillIDRef="${BF_CELL}" noAdjust="0"><hp:sz width="${PAGE_W}" widthRelTo="ABSOLUTE" height="${H}" heightRelTo="ABSOLUTE" protect="0"/><hp:pos treatAsChar="0" affectLSpacing="0" flowWithText="1" allowOverlap="0" holdAnchorAndSO="0" vertRelTo="PARA" horzRelTo="COLUMN" vertAlign="TOP" horzAlign="LEFT" vertOffset="0" horzOffset="0"/><hp:outMargin left="0" right="0" top="0" bottom="0"/><hp:inMargin left="510" right="510" top="283" bottom="283"/>${trs}</hp:tbl></hp:run>`;
 };
 let body='';
 docs.forEach((d,i)=>{
  // 화면처럼 표 위에 '상담일' 한 줄만(회원 이름은 맨 끝에 괄호로). 제목 줄은 heading이 있을 때만.
  if(d.heading)body+=P((i===0?secRun:'')+R(d.heading,CP_TITLE),{pp:PP_CENTER,pageBreak:i>0});
  body+=P((!d.heading&&i===0?secRun:'')+R(d.info||''),{pageBreak:!d.heading&&i>0});
  body+=P(table(d.note));
  body+=P(R(''));
 });
 if(!docs.length)body=P(secRun+R('상담일지가 없습니다.'));
 return head+body+'</hs:sec>';
}

// ---------- zip ----------
const CRC=(()=>{const t=new Uint32Array(256);for(let n=0;n<256;n++){let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;t[n]=c>>>0}return t})();
function crc32(b){let c=0xFFFFFFFF;for(let i=0;i<b.length;i++)c=CRC[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0}
async function deflateRaw(b){
 if(typeof CompressionStream!=='function')return null;
 try{const cs=new CompressionStream('deflate-raw');const out=new Response(new Blob([b]).stream().pipeThrough(cs));return new Uint8Array(await out.arrayBuffer())}catch{return null}
}
async function zip(files,{date=new Date(),compress=true}={}){
 const enc=new TextEncoder();
 const dt=((date.getHours()<<11)|(date.getMinutes()<<5)|(date.getSeconds()>>1))&0xFFFF;
 const dd=(((date.getFullYear()-1980)<<9)|((date.getMonth()+1)<<5)|date.getDate())&0xFFFF;
 const locals=[],centrals=[];let off=0;
 for(const f of files){
  const name=enc.encode(f.name),data=typeof f.data==='string'?enc.encode(f.data):f.data;
  const crc=crc32(data);let method=0,body=data;
  if(compress&&f.store!==true){const z=await deflateRaw(data);if(z&&z.length<data.length){method=8;body=z}}
  const lh=new DataView(new ArrayBuffer(30));
  lh.setUint32(0,0x04034b50,true);lh.setUint16(4,20,true);lh.setUint16(6,0x0800,true);lh.setUint16(8,method,true);lh.setUint16(10,dt,true);lh.setUint16(12,dd,true);
  lh.setUint32(14,crc,true);lh.setUint32(18,body.length,true);lh.setUint32(22,data.length,true);lh.setUint16(26,name.length,true);lh.setUint16(28,0,true);
  locals.push(new Uint8Array(lh.buffer),name,body);
  const ch=new DataView(new ArrayBuffer(46));
  ch.setUint32(0,0x02014b50,true);ch.setUint16(4,20,true);ch.setUint16(6,20,true);ch.setUint16(8,0x0800,true);ch.setUint16(10,method,true);ch.setUint16(12,dt,true);ch.setUint16(14,dd,true);
  ch.setUint32(16,crc,true);ch.setUint32(20,body.length,true);ch.setUint32(24,data.length,true);ch.setUint16(28,name.length,true);ch.setUint32(42,off,true);
  centrals.push(new Uint8Array(ch.buffer),name);
  off+=30+name.length+body.length;
 }
 const csize=centrals.reduce((a,b)=>a+b.length,0);
 const end=new DataView(new ArrayBuffer(22));
 end.setUint32(0,0x06054b50,true);end.setUint16(8,files.length,true);end.setUint16(10,files.length,true);end.setUint32(12,csize,true);end.setUint32(16,off,true);
 const parts=[...locals,...centrals,new Uint8Array(end.buffer)];
 const out=new Uint8Array(parts.reduce((a,b)=>a+b.length,0));let p=0;for(const x of parts){out.set(x,p);p+=x.length}
 return out;
}

// ---------- 묶기 ----------
function pad(n){return String(n).padStart(2,'0')}
function contentHpf(title,now){
 const iso=now.toISOString().replace(/\.\d+Z$/,'Z');
 return T['Contents/content.hpf']
  .replace('<opf:title/>',`<opf:title>${esc(title)}</opf:title>`)
  .replace(/synthetic-fixture-author/g,'재활기록 프로그램')
  .replace(/(<opf:meta name="CreatedDate" content="text">)[^<]*/,`$1${iso}`)
  .replace(/(<opf:meta name="ModifiedDate" content="text">)[^<]*/,`$1${iso}`)
  .replace(/(<opf:meta name="date" content="text">)[^<]*/,`$1${now.getFullYear()}년 ${now.getMonth()+1}월 ${now.getDate()}일`);
}
// docs: [{heading, info, note:{title,tool,…,result}}]
async function buildHwpx(docs,{title='상담일지',now=new Date(),compress=true}={}){
 if(!T)throw Error('한글 파일 틀(hwpx-template.js)을 불러오지 못했습니다. 화면을 새로 고쳐 주세요.');
 const preview=docs.map(d=>[d.heading,d.info].filter(Boolean).concat([...ROWS.flatMap(r=>r.wide?[r.wide[0]+': '+(d.note[r.wide[1]]||'')]:[r.pair[0]+': '+(d.note[r.pair[1]]||''),r.pair[2]+': '+(d.note[r.pair[3]]||'')])]).join('\r\n')).join('\r\n\r\n').slice(0,1024);
 const files=[
  {name:'mimetype',data:'application/hwp+zip',store:true},
  {name:'version.xml',data:T['version.xml']},
  {name:'Contents/header.xml',data:buildHeader()},
  {name:'Contents/section0.xml',data:buildSection(docs)},
  {name:'Preview/PrvText.txt',data:preview},
  {name:'settings.xml',data:T['settings.xml'].replace(/pos="\d+"/,'pos="0"')},
  {name:'META-INF/container.rdf',data:T['META-INF/container.rdf']},
  {name:'Contents/content.hpf',data:contentHpf(title,now)},
  {name:'META-INF/container.xml',data:T['META-INF/container.xml']},
  {name:'META-INF/manifest.xml',data:T['META-INF/manifest.xml']}
 ];
 return zip(files,{date:now,compress});
}

// 회원 한 명의 상담일지 중 한 달(YYYY-MM) 것만 날짜 순서로.
function notesOfMonth(notes,month){
 return (notes||[]).map((n,i)=>({n,i})).filter(({n})=>String(n.date||'').slice(0,7)===month)
  .sort((a,b)=>String(a.n.date).localeCompare(String(b.n.date))||a.i-b.i);
}
function monthsOf(notes){const c=new Map();for(const n of notes||[]){const m=String(n.date||'').slice(0,7);if(/^\d{4}-\d{2}$/.test(m))c.set(m,(c.get(m)||0)+1)}return [...c.entries()].sort((a,b)=>b[0].localeCompare(a[0]))}
function safeName(s){return String(s||'').replace(/[\\/:*?"<>|\u0000-\u001F]/g,'_').replace(/\s+/g,' ').trim().slice(0,60)||'회원'}
async function memberMonthHwpx(member,month,opts={}){
 const list=notesOfMonth(member.notes,month);
 const docs=list.map(({n})=>({heading:'',info:`상담일  ${n.date||''}${member.label?`    (${member.label})`:''}`,note:n}));
 const bytes=await buildHwpx(docs,{title:`상담일지 ${member.label||''} ${month}`,...opts});
 return {bytes,count:list.length,fileName:`상담일지_${safeName(member.label)}_${month}.hwpx`};
}

// Claude판(claude.ai 화면)은 .hwpx 받기를 허용하지 않아, 만든 파일을 .zip 하나에 그대로(압축 없이) 담는다.
function wrapZip(name,bytes){return zip([{name,data:bytes,store:true}],{compress:false})}
const API={buildHwpx,memberMonthHwpx,wrapZip,notesOfMonth,monthsOf,ROWS,_zip:zip,_crc32:crc32,_buildHeader:buildHeader,_buildSection:buildSection};
if(typeof module!=='undefined'&&module.exports)module.exports=API;else g.RehabHwpx=API;
})(typeof window!=='undefined'?window:globalThis);
