'use strict';
// v3.30.0 — 남은 보완 4가지 (가상 자료만 사용, 실제 AI에는 보내지 않음)
// 1) 판정 실적 대조: 실적 기록 없이 ‘달성함’이면 안내만(글은 그대로)  2) 강점·약점·심리사회 근거 없는 문장 안내
// 3) 시설·병원 이름 자동 가림(app.js·pii-core.js 같게)  4) 화면 버전 표시 통일
const fs=require('fs');const path=require('path');const {JSDOM}=require('jsdom');
const {boot,ok,done}=require('./h.js');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
(async()=>{
 const t=boot(DIR,{});
 const setNotes=notes=>t.ev(`(()=>{const m=member();m.periodStart='2026-05-01';m.periodEnd='2026-10-31';m.notes=${JSON.stringify(notes)}.map(n=>({...n,included:true}));})()`);
 console.log('[1] 판정 실적 대조');
 setNotes([{date:'2026-05-03',title:'복약',body:'복약 점검표를 회원과 함께 확인하였고 아침 약을 스스로 복용함.'},{date:'2026-06-03',title:'산책',body:'산책 프로그램에 참여하도록 권유함.'},{date:'2026-07-03',title:'산책',body:'산책 프로그램에 참여하도록 안내함.'}]);
 const run=(g,base)=>JSON.parse(t.ev(`(()=>{aiFormatNotes=[];lastActs=serviceEvidence(member());const g=${JSON.stringify(g)};const before=g.result;const n=verdictEvidence(g,${JSON.stringify(base)},member(),noteSentences(member()));return JSON.stringify({n,same:before===g.result})})()`));
 {const r=run({result:'▪ 산책 프로그램 주 1회 참여\n- 산책 프로그램에 꾸준히 참여하여 성과목표 달성함.'},{short:'산책 프로그램 주 1회 참여'});
  ok(r.n.length===1&&/실제로 한 기록을 찾지 못했음/.test(r.n[0]),'권유·안내만 있는 항목을 ‘달성함’으로 쓰면 알림',r.n);
  ok(r.same,'AI 문장은 바꾸지 않음')}
 {const r=run({result:'▪ 복약 점검 월 1회 참여\n- 복약 점검표를 확인하고 약을 복용하여 성과목표 달성함.'},{short:'복약 점검 월 1회 참여'});
  ok(r.n.some(x=>/확인된 수행 기록은 1회뿐/.test(x)),'기준(월 1회·6개월)보다 실적이 크게 모자라고 횟수도 없으면 알림',r.n)}
 {const r=run({result:'▪ 복약 점검 기간 중 1회 참여\n- 복약 점검표를 확인하여 성과목표 달성함.'},{short:'복약 점검 기간 중 1회 참여'});
  ok(r.n.length===0,'실적 기록이 있으면 알리지 않음',r.n)}
 {const r=run({result:'▪ 산책 프로그램 주 1회 참여\n- 참여 기록이 없어 성과목표 달성하지 못함.'},{short:'산책 프로그램 주 1회 참여'});
  ok(r.n.length===0,'‘달성하지 못함’은 대조하지 않음',r.n)}
 {const r=run({result:'▪ 무단 외출 0건 유지\n- 기간 동안 무단 외출이 없어 성과목표 달성함.'},{short:'무단 외출 0건 유지'});
  ok(r.n.length===1&&/생활일지·사고기록/.test(r.n[0]),'0건 기준은 상담일지만으로 확인 못 함을 알림',r.n)}
 {const r=run({result:'▪ 무단 외출 0건 유지\n- 생활일지와 사고기록을 확인한 결과 무단 외출이 없어 성과목표 달성함.'},{short:'무단 외출 0건 유지'});
  ok(r.n.length===0,'다른 기록을 확인했다고 쓴 0건 항목은 알리지 않음',r.n)}

 console.log('[1-2] 첫 화면: 문장의 판정 말과 프로그램 판정 대조');
 {const notes=[];for(let i=0;i<3;i++)notes.push({date:`2026-0${5+i}-03`,topic:'복약 점검',content:'복약 점검표를 회원과 함께 확인하고 약을 복용함.'});
  const old={members:[{id:'m1',label:'회원 001',periodStart:'2026-05-01',periodEnd:'2026-10-31',notes,plan:{},evaluation:{},finalizedDocs:{}}],memberId:'m1',save:true};
  const html=fs.readFileSync(path.join(DIR,'index.html'),'utf8').replace(/<script[^>]*><\/script>/g,'');
  const d2=new JSDOM(html,{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});const w=d2.window;w.confirm=()=>true;w.scrollTo=()=>{};w.open=()=>null;
  w.localStorage.setItem('sehuim_rehab_offline_v1',JSON.stringify(old));
  if(w.document.readyState==='loading')await new Promise(r=>w.document.addEventListener('DOMContentLoaded',r,{once:true}));
  for(const f of ['pii-core.js','log-steps.js','log-first.js'])w.eval(fs.readFileSync(path.join(DIR,f),'utf8'));
  await new Promise(r=>setTimeout(r,30));const S=w.LogSteps;S.autoConfirm();S.goals().length=0;S.goals().push(S.normGoal({area:S.facts()[0].area,behavior:'복약 점검',per:'month',n:2}));
  ok(S.finalVerdict(S.goals()[0])==='miss','시험 준비: 프로그램 판정 미달성(6개월 기준 12회)',S.finalVerdict(S.goals()[0]));
  S.setVal('e0.analysis','복약 점검에 꾸준히 참여하여 목표를 달성함.');
  const vc=S.mustCheck().filter(x=>x.kind==='verdict');
  ok(vc.length===1&&/정리표 실적은 목표 12회 중 \d+회라 판정은 ‘미달성’/.test(vc[0].text),'문장은 ‘달성’인데 횟수 판정은 미달성이면 꼭 확인할 곳에 표시',vc);
  ok(S.getVal('e0.analysis')==='복약 점검에 꾸준히 참여하여 목표를 달성함.','문장은 바꾸지 않음');
  ok(S.issues().some(x=>/문장은 ‘달성’/.test(x.text)),'최종 검토 목록에도 표시');
  S.setVal('e0.analysis','목표 12회 중 3회 참여하여 달성하지 못함.');
  ok(!S.mustCheck().some(x=>x.kind==='verdict'),'판정 말이 맞으면 표시 안 함')}

 console.log('[2] 지어낸 내용 대조');
 setNotes([{date:'2026-05-03',title:'복약',body:'복약 점검표를 회원과 함께 확인함. 어머니와 통화하며 다툼이 있었다고 말함.'},{date:'2026-06-03',title:'요리',body:'요리 프로그램에서 반찬 만들기에 참여함.'}]);
 {const p={strength:['복약 관리에 협조적임','바리스타 자격 취득 의지가 높음',''],weakness:['해당사항 없음','',''],psycho:['▪ 보호자와의 갈등이 있었음','','','▪ 바리스타 취업을 희망함','','','▪ 당뇨 관리가 필요함','']};
  const n=JSON.parse(t.ev(`JSON.stringify(groundingNotes(${JSON.stringify(p)},member(),new Set()))`));
  ok(n.some(x=>/강점 “바리스타/.test(x)),'상담일지에 없는 강점을 알림',n);
  ok(!n.some(x=>/복약 관리에 협조적임/.test(x)),'근거 있는 강점은 알리지 않음',n);
  ok(!n.some(x=>/보호자와의 갈등/.test(x)),'같은 뜻 낱말(어머니·다툼)로 근거를 찾음',n);
  ok(n.some(x=>/심리사회 4번/.test(x))&&n.some(x=>/심리사회 7번/.test(x)),'근거 없는 심리사회 문장을 영역 번호와 함께 알림',n);
  ok(!n.some(x=>/해당사항 없음/.test(x)),'‘해당사항 없음’은 보지 않음',n);
  const n2=JSON.parse(t.ev(`JSON.stringify(groundingNotes(${JSON.stringify(p)},member(),new Set(['바리스타 자격 취득 의지가 높음'])))`));
  ok(!n2.some(x=>/강점 “바리스타/.test(x)),'지난 계획서에서 이어 쓴 강점은 보지 않음',n2)}

 console.log('[3] 시설·병원 이름 자동 가림');
 const cases=[['서울대학교병원에서 진료받음',true],['강남구정신건강복지센터 사례관리',true],['마음편한정신건강의학과의원에서 약 처방',true],['행복복지관 요리교실',true],['한마음교회 예배',true],['서울고등학교 졸업',true],
  ['대학병원 외래 진료',false],['정신건강복지센터에 연계',false],['정신건강의학과 진료',false],['고등학교 졸업',false],['국회의원 이야기',false],['센터장님과 상담',false],['병원비 부담',false],['보건소에서 검진',false],['요양병원 입원',false],['주민센터 방문',false]];
 const dom=new JSDOM('<!doctype html><body></body>',{runScripts:'outside-only'});dom.window.eval(fs.readFileSync(path.join(DIR,'pii-core.js'),'utf8'));const P=dom.window.PiiCore;P.setContext({piiNames:''},'');
 for(const [s,hide] of cases){const a=t.ev(`maskPII(${JSON.stringify(s)})`),b=P.mask(s);
  ok(hide?/기관[A-Z]/.test(a):a===s,(hide?'가림: ':'그대로: ')+s,a);
  ok(a.replace(/기관[A-Z]\d*/g,'X')===b.replace(/기관[A-Z]\d*/g,'X'),'첫 화면(pii-core.js)도 같게: '+s,b)}
 {const a=t.ev(`maskPII('서울대학교병원 외래 후 서울대학교병원에 다시 감')`);ok((a.match(/기관[A-Z]/g)||[]).length===2&&new Set(a.match(/기관[A-Z]/g)).size===1,'같은 기관은 같은 가명',a);
  ok(t.ev(`unmaskPII(${JSON.stringify(a)})`)==='서울대학교병원 외래 후 서울대학교병원에 다시 감','AI 답의 가명은 원래 이름으로 되돌림')}

 console.log('[4] 화면 버전 표시');
 const VER=JSON.parse(fs.readFileSync(path.join(DIR,'package.json'),'utf8')).version;
 ok(VER==='3.30.0','package.json 3.30.0',VER);
 ok(t.$('#appVersion')?.textContent==='v'+VER,'양식 화면 머리글 v'+VER,t.$('#appVersion')?.textContent);
 const idx=fs.readFileSync(path.join(DIR,'index.html'),'utf8');const vs=[...idx.matchAll(/\?v=([\d.]+)/g)].map(m=>m[1]);
 ok(vs.length>=3&&vs.every(v=>v===VER),'첫 화면 index.html ?v= 모두 '+VER,vs);
 ok(fs.readFileSync(path.join(DIR,'log-first.js'),'utf8').includes(`const RELEASE='${VER}'`),'log-first.js RELEASE');
 done();
})().catch(e=>{console.error(e);process.exitCode=1});
