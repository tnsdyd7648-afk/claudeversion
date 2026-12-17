'use strict';
// v3.29.0 — 상담일지를 달마다 한글 파일(.hwpx)로 받기 (가상 자료만 사용)
const {boot:boot0,ok,done}=require('./h.js');const {stored57}=require('./fix57.js');
// jsdom에는 TextEncoder가 없어(실제 브라우저에는 있음) node 것을 빌려 줌
const boot=(...a)=>{const t=boot0(...a);t.w.TextEncoder=require('util').TextEncoder;return t};
const zlib=require('zlib');const path=require('path');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
const H=require(path.join(DIR,'hwpx-export.js'));
// 아주 작은 zip 읽기(시험용): 이름 → {method, data}
function unzip(buf){buf=Buffer.from(buf);const out=[];let p=0;while(buf.readUInt32LE(p)===0x04034b50){const method=buf.readUInt16LE(p+8),csz=buf.readUInt32LE(p+18),usz=buf.readUInt32LE(p+22),crc=buf.readUInt32LE(p+14),nl=buf.readUInt16LE(p+26),xl=buf.readUInt16LE(p+28);const name=buf.slice(p+30,p+30+nl).toString('utf8');const raw=buf.slice(p+30+nl+xl,p+30+nl+xl+csz);const data=method===8?zlib.inflateRawSync(raw):raw;out.push({name,method,data,usz,crc});p+=30+nl+xl+csz}return out}
const XML_OK=s=>{/* 여는 태그·닫는 태그 짝 맞추기 */const st=[];for(const m of s.matchAll(/<(\/?)([A-Za-z][\w:.-]*)[^>]*?(\/?)>/g)){if(m[0].startsWith('<?'))continue;if(m[3])continue;if(m[1]){if(st.pop()!==m[2])return false}else st.push(m[2])}return st.length===0};
(async()=>{
 console.log('[1] hwpx 파일 모양');
 {const notes=[{date:'2026-11-12',title:'사회적응훈련 3회기',topic:'대인관계 & <갈등>',content:'회원은 "잠을 못 자요"라고 말함.\n\n둘째 줄  (띄어쓰기 두 칸)',result:'다음 상담 예약',location:'상담실'},{date:'2026-11-03',title:'첫 상담',content:'초기 면담'},{date:'2026-10-30',title:'10월',content:'x'},{date:'',title:'날짜 없음'}];
  for(const compress of [true,false]){
   const r=await H.memberMonthHwpx({label:'회원 001',notes},'2026-11',{compress,now:new Date('2026-12-09T03:00:00Z')});
   const z=unzip(r.bytes);
   ok(z[0].name==='mimetype'&&z[0].method===0&&z[0].data.toString()==='application/hwp+zip','mimetype이 맨 앞·압축 안 함'+(compress?'':' (압축 없는 판)'));
   ok(z.every(f=>f.data.length===f.usz&&H._crc32(f.data)===f.crc),'모든 파일 크기·CRC 맞음');
   for(const n of ['version.xml','Contents/header.xml','Contents/section0.xml','Contents/content.hpf','META-INF/container.xml','META-INF/manifest.xml','settings.xml'])ok(z.some(f=>f.name===n),n+' 있음');
   const sec=z.find(f=>f.name==='Contents/section0.xml').data.toString('utf8'),hdr=z.find(f=>f.name==='Contents/header.xml').data.toString('utf8');
   ok(XML_OK(sec)&&XML_OK(hdr),'XML 태그 짝 맞음');
   ok(r.count===2&&r.fileName==='상담일지_회원 001_2026-11.hwpx','고른 달 2건만, 파일 이름',[r.count,r.fileName]);
   ok((sec.match(/<hp:tbl /g)||[]).length===2,'상담일지 한 건마다 표 하나');
   ok(sec.indexOf('첫 상담')<sec.indexOf('사회적응훈련 3회기'),'날짜 순서(11/3 → 11/12)');
   ok(!sec.includes('10월')&&!sec.includes('날짜 없음'),'다른 달·날짜 없는 일지는 안 들어감');
   ok(sec.includes('대인관계 &amp; &lt;갈등&gt;'),'특수 문자 바꿔 씀');
   ok(sec.includes('<hp:t>둘째 줄  (띄어쓰기 두 칸)</hp:t>')&&sec.includes('<hp:t/>'),'줄바꿈·빈 줄·띄어쓰기 그대로');
   ok(/<hp:t>상담일  2026-11-03    \(회원 001\)<\/hp:t>/.test(sec)&&!sec.includes('1/2'),'표 위에는 화면처럼 상담일 한 줄');
   ok(/paraPrIDRef="22"[^>]*><hp:run charPrIDRef="9"><hp:t>상담내용<\/hp:t>/.test(sec)&&/<hp:run charPrIDRef="10"><hp:t>첫 상담<\/hp:t>/.test(sec),'사용자가 고친 모양: 칸 이름 굵게 11pt·상담 제목 굵게 13pt');
   ok(/faceColor="#C0CDEF"/.test(hdr)&&/<hh:charPr id="9" height="1100"/.test(hdr)&&/<hh:charPr id="10" height="1300"/.test(hdr)&&/<hh:paraPr id="22"[^>]*>.*?breakNonLatinWord="KEEP_WORD"/.test(hdr),'칸 이름 파란 바탕·낱말 단위 줄바꿈');
   ok(sec.indexOf('<hp:secPr')<sec.indexOf('상담일  '),'쪽 설정이 첫 문단에');
   const labels=['상담 제목','검사도구','상담주제','상담목적/목표','상담개요','상담사유','상담장소','상담내용','상담자의견','개입내용','상담결과'];
   let last=-1,order=true;for(const l of labels){const i=sec.indexOf(`<hp:t>${l}</hp:t>`);if(i<=last)order=false;last=i}
   ok(order,'상담일지 양식과 같은 칸·같은 순서');
   ok((sec.match(/pageBreak="1"/g)||[]).length===1,'두 번째 일지는 새 쪽에서');
   ok(/<hh:borderFills itemCnt="4">/.test(hdr)&&/<hh:charProperties itemCnt="11">/.test(hdr)&&/<hh:paraProperties itemCnt="23">/.test(hdr),'header 개수 맞음');
   ok(/<hh:charPr id="7"[^>]*>.*?<hh:bold\/><hh:underline/.test(hdr),'굵은 글자 모양');
  }}
 console.log('[2] 달 목록');
 {const ms=H.monthsOf([{date:'2026-11-01'},{date:'2026-11-20'},{date:'2026-09-02'},{date:''}]);ok(JSON.stringify(ms)===JSON.stringify([['2026-11',2],['2026-09',1]]),'최근 달부터, 건수',ms)}
 console.log('[3] 상담일지 관리 화면에서 받기');
 {const t=boot(DIR,{stored:stored57()});let blob=null;t.w.URL.createObjectURL=b=>{blob=b;return 'blob:x'};
  t.ev("state.view='notes';paint()");
  const sel=t.$('#hwpxMonth');ok(!!sel&&sel.options.length===6,'달 고르기 칸(가상 회원 6개월)',sel&&sel.options.length);
  ok(sel&&/2026년 9월 \(1건\)/.test(sel.options[0].textContent),'최근 달이 먼저',sel&&sel.options[0].textContent);
  t.change(sel,'2026-06');t.click('[data-act="hwpx-month"]');
  await new Promise(r=>setTimeout(r,300));
  const dl=t.logs.filter(l=>l[0]==='download');
  ok(dl.length===1&&dl[0][1]==='상담일지_회원 001_2026-06.hwpx','고른 달 파일 받기',dl);
  ok(blob&&blob.type==='application/hwp+zip','파일 형식',blob&&blob.type);
  const buf=await new Promise(res=>{const fr=new t.w.FileReader();fr.onload=()=>res(new Uint8Array(fr.result));fr.readAsArrayBuffer(blob)});const z=unzip(buf);const sec=z.find(f=>f.name==='Contents/section0.xml').data.toString('utf8');
  ok(sec.includes('위생교육에 참여함.')&&!sec.includes('호수공원'),'그 달 일지 내용만',sec.length);
  ok(t.$('#hwpxMonth').value==='2026-06','다시 그려도 고른 달 유지');
  ok(!t.errors.length,'화면 오류 없음',t.errors);}
 console.log('[5] Claude판: .hwpx는 허용 형식이 아니라 .zip 안에 넣어 받기');
 {const saved=[];const t=boot(DIR,{stored:stored57(),host:{sample:null,downloads:{save:async r=>{saved.push(r);return{status:'saved'}}}}});
  await new Promise(r=>setTimeout(r,50));t.ev("state.view='notes';paint()");t.change('#hwpxMonth','2026-06');t.click('[data-act="hwpx-month"]');await new Promise(r=>setTimeout(r,400));
  ok(saved.length===1&&saved[0].filename==='상담일지_회원 001_2026-06.zip','zip 이름으로 저장',saved.map(s=>s.filename));
  if(saved[0]){const buf=await new Promise(res=>{const fr=new t.w.FileReader();fr.onload=()=>res(new Uint8Array(fr.result));fr.readAsArrayBuffer(saved[0].data)});
   const outer=unzip(buf);ok(outer.length===1&&outer[0].name==='상담일지_회원 001_2026-06.hwpx','zip 안에 한글 파일 하나',outer.map(f=>f.name));
   const inner=unzip(outer[0].data);ok(inner[0].name==='mimetype'&&inner.some(f=>f.name==='Contents/section0.xml'&&f.data.toString('utf8').includes('위생교육에 참여함.')),'안의 한글 파일 내용 그대로')}}
 console.log('[4] 상담일이 없으면 단추 꺼짐');
 {const st=stored57();st.members[0].notes.forEach(n=>n.date='');const t=boot(DIR,{stored:st});t.ev("state.view='notes';paint()");
  ok(!t.$('#hwpxMonth')&&t.$('.hwpx-box button').disabled,'단추 꺼짐')}
 done();setTimeout(()=>process.exit(process.exitCode||0),50);
})();
