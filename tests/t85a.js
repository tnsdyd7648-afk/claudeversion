// v3.28.2 — 계획서·평가서 전문성(관찰→개입 기법→기능 변화), 평가서 척도·사전/사후 점수,
// 타 회원 혼입 방지(대상 회원 명시), 개인정보 마스킹 보강(이름 나열·숫자 가명·이니셜), 안전 경고 유지,
// 범용 서류작업 지침(독자·목적, 작성 전 사실 추출·교차 점검, 추측 금지 [확인 필요]) (가상 자료·가짜 답만 사용)
const {boot,ok,done,sleep}=require('./h.js');const {stored57,member57}=require('./fix57.js');const {makeAI,stepOf}=require('./fakeai.js');
const fs=require('fs'),path=require('path'),{JSDOM}=require('jsdom');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
(async()=>{
 console.log('[1] 요청문 첫 줄에 대상 회원을 밝혀 다른 회원 기록 혼입을 막음');
 {const t=boot(DIR,{stored:stored57(),ai:makeAI()});await t.ev("runLocalAI('plan')");
  const A=t.prompts.find(b=>stepOf(String(b.prompt||''))==='A');
  ok(!!A&&/^\[대상 회원: 회원 001 —/.test(String(A.prompt)),'단계별 요청문 첫 줄',String(A&&A.prompt).slice(0,80));
  ok(/다른 회원의 이름·기록·발언·실적은 옮기지 않는다/.test(String(A.prompt)),'다른 회원 기록 금지 문구 포함');}
 {const ON={rehab_gemini_oneshot_v1:'on'};const t=boot(DIR,{stored:stored57(),storage:ON,ai:body=>{const p=String(body.prompt);if(!/===== \[step1\]/.test(p))return makeAI()(body);const parts=p.split(/===== \[step\d\] [^=]+ =====\n/).slice(1);const out={};parts.forEach((x,i)=>{out['step'+(i+1)]=makeAI()({prompt:x})});return out}});
  await t.ev("runLocalAI('plan-eval')");
  ok(t.prompts.length===1&&/\[대상 회원: 회원 001 —/.test(String(t.prompts[0].prompt)),'한 번에 보내는 요청문에도 대상 회원 명시');}

 console.log('[2] 계획서·평가서 프롬프트의 전문성 기준');
 {const t=boot(DIR,{stored:stored57(),ai:makeAI()});await t.ev("runLocalAI('plan-eval')");
  const all=t.prompts.map(b=>String(b.system||'')+'\n'+String(b.prompt||'')).join('\n');
  ok(/전문성 기준 — 관찰 → 개입 기법 → 기능 변화/.test(all),'관찰→개입 기법→기능 변화 3단 구조 지침');
  ok(/인지적 재구조화/.test(all)&&/단계적 노출/.test(all)&&/자기결정 강화/.test(all)&&/현실검증/.test(all),'표준 개입 기법 용어 제시');
  ok(/일지에 없는 사실·진단·점수·횟수/.test(all),'기록에 없는 사실·점수 금지 유지');
  const C=t.prompts.find(b=>stepOf(String(b.prompt||''))==='C');
  ok(/달성·미달성 요인 구분/.test(String(C.prompt))&&/회원 내적 요인/.test(String(C.prompt))&&/외적·기관 개입 요인/.test(String(C.prompt)),'평가서 달성·미달성 요인을 내적/외적 요인으로 구분');
  ok(/활동명\(예: ‘산책 프로그램’\), 단순 참여 사실, 다른 회원의 발언·사례/.test(String(C.prompt)),'활동명·타 회원 발언을 달성 요인으로 쓰지 않게 지시');}

 console.log('[3] 사례관리자 판단 근거(managerBasis)에 실제 개입 이유가 들어감');
 {const t=boot(DIR,{stored:stored57()});
  const r=t.ev("compileManagerInterventions([{title:'생활리듬 유지',reason:'산책 프로그램 참여를 거부한 날이 있음.\\n규칙적인 기상 지원 필요',sources:[1,5]},{title:'금전관리',reason:'용돈 기입장 작성을 어려워함.',sources:[4]}],null,null)");
  ok(/^1\. \[기록 1, 5\] 생활리듬 유지 — 산책 프로그램 참여를 거부한 날이 있음/.test(r.managerBasis),'기록 번호·제목·이유 첫 줄',r.managerBasis);
  ok(/2\. \[기록 4\] 금전관리 — 용돈 기입장 작성을 어려워함/.test(r.managerBasis),'두 번째 항목도 이유 포함');
  ok(!/^1\. \[기록 1, 5\] 생활리듬 유지$/m.test(r.managerBasis),'제목만 나열하지 않음');}

 console.log('[4] 평가서 척도·사전/사후 점수 — 저장 구조·입력·증감 표시');
 {const t=boot(DIR,{stored:stored57()});
  ok(t.ev("'scale' in emptyEvalGoal()"),'emptyEvalGoal에 scale');
  const g=t.ev("normEvalGoal({short:'x',scale:'불안척도(BAI)',before:'24',after:'15'})");
  ok(g.scale==='불안척도(BAI)'&&g.before==='24'&&g.after==='15','normEvalGoal이 scale·사전·사후 유지');
  ok(t.ev("normEvalGoal({short:'옛 문서'})").scale==='','scale 없는 기존 문서도 빈 값으로 호환');
  const st=stored57();const m=st.members[0];
  m.evaluation={participation:[{type:'사회심리재활',service:'',resource:''}],goals:[{goalId:'g1',basis:'',short:'산책 프로그램에 주 2회 참여함.',activity:'',indicator:'',scale:'불안척도(BAI)',before:'24',after:'15',result:'성과목표 달성함.',analysis:'',achMember:'',achStaff:'',blockMember:'',blockStaff:''}],overall:'',opinion:''};
  const t2=boot(DIR,{stored:st});t2.ev("state.view='evaluation';paint()");
  const sc=t2.$('[data-bind="evaluation.goals.0.scale"]'),bf=t2.$('[data-bind="evaluation.goals.0.before"]'),af=t2.$('[data-bind="evaluation.goals.0.after"]');
  ok(!!sc&&sc.value==='불안척도(BAI)'&&!!bf&&bf.value==='24'&&!!af&&af.value==='15','평가 화면에 척도·사전·사후 입력칸과 값');
  const delta=t2.$('[data-bind="evaluation.goals.0.before"]').closest('table').querySelector('.delta');
  ok(!!delta&&delta.textContent==='-9','증감 표시(-9)');
  t2.change(af,'17');
  ok(t2.$('[data-bind="evaluation.goals.0.before"]').closest('table').querySelector('.delta').textContent==='-7','사후 점수를 고치면 증감이 바로 바뀜');
  const txt=t2.ev("blocksToTxt(buildDocument(member(),'evaluation'))");
  ok(/측정 척도/.test(txt)&&/불안척도\(BAI\)/.test(txt)&&/24 → 17 \(-7\)/.test(txt),'메모장(.txt)·인쇄 문서에 척도와 사전→사후(증감)');
  t2.ev("state.view='evaluation';paint()");ok(/측정 척도·점수/.test(t2.$('#content').textContent),'화면에 측정 척도·점수 줄');}

 console.log('[5] AI가 기록에 없는 척도·점수를 쓰면 비우고 알림');
 {const st=stored57();const m=st.members[0];
  m.notes[0].content=(m.notes[0].content||'')+' 불안척도(BAI) 사전 24점, 평가기간 말 15점으로 줄었음.';
  const t=boot(DIR,{stored:st});
  const goals=t.ev("member().plan.goals");
  void goals;
  const r1=t.ev("compileAIEvaluation(member().plan.goals,{participation:[],goals:member().plan.goals.map(g=>({goalId:g.id,activity:['a'],result:['성과목표 달성함.'],analysis:'- 변화 있음.',scale:'불안척도(BAI)',before:'24',after:'15'}))},member().evaluation,member())");
  ok(r1.goals[0].before==='24'&&r1.goals[0].after==='15'&&r1.goals[0].scale==='불안척도(BAI)','상담일지에 적힌 점수는 반영');
  const r2=t.ev("compileAIEvaluation(member().plan.goals,{participation:[],goals:member().plan.goals.map(g=>({goalId:g.id,activity:['a'],result:['성과목표 달성함.'],analysis:'- 변화 있음.',scale:'우울척도(CES-D)',before:'41',after:'12'}))},member().evaluation,member())");
  ok(r2.goals[0].before===''&&r2.goals[0].after===''&&r2.goals[0].scale==='','기록에 없는 점수·척도는 비움');
  ok(t.ev('aiFormatNotes.join(" ")').includes('확인되지 않아 비웠습니다'),'확인 필요 안내');}

 console.log('[6] 개인정보 마스킹 — 이름 나열·숫자 가명·이니셜');
 {const t=boot(DIR,{stored:stored57()});
  const m=(s)=>t.ev(`maskPII(${JSON.stringify(s)},'회원 001')`);
  ok(m('박유성, 김민수 두 회원이 참석함')==='가명A, 가명B 두 회원이 참석함','호칭 없는 이름 나열(박유성, 김민수)');
  ok(!/박유성/.test(m('박유성,\n산책 프로그램 참여를 거부함')),'줄 머리의 이름(박유성,)');
  ok(/^가명[A-Z] 회원과 상담함/.test(m('최00 회원과 상담함.')),'숫자 가명(최00 회원)',m('최00 회원과 상담함.'));
  ok(/^가명[A-Z] ?회원과 통화함/.test(m('K회원과 통화함.')),'이니셜(K회원)',m('K회원과 통화함.'));
  ok(m('구어체, 서술형')==='구어체, 서술형'&&m('사회적 지지망, 지역사회 통합')==='사회적 지지망, 지역사회 통합','보통 낱말은 가리지 않음');}
 {const w=new JSDOM('<html></html>',{runScripts:'outside-only'}).window;
  w.eval(fs.readFileSync(path.join(DIR,'pii-core.js'),'utf8'));
  const m=(s)=>w.PiiCore.mask(s,'회원 001');
  ok(m('참석자: 박유성, 이정희')==='참석자: 가명A, 가명B','일지 중심 작성(pii-core)도 이름 나열 가림',m('참석자: 박유성, 이정희'));
  ok(/^가명[A-Z] 회원과 상담함/.test(m('최00 회원과 상담함.')),'pii-core 숫자 가명');
  ok(/^가명[A-Z] ?회원과 통화함/.test(m('K회원과 통화함.')),'pii-core 이니셜');}

 console.log('[7] 안전 경고는 경고 숨김 설정과 별개로 유지');
 {const st=stored57();st.members[0].notes[0].content=(st.members[0].notes[0].content||'')+' 주민등록번호 900101-1234567 확인함.';
  const t=boot(DIR,{stored:st});ok(t.ev('SHOW_WARNINGS')===false,'일반 경고는 숨김 설정 유지');
  ok(t.ev('SHOW_SAFETY_WARNINGS')===true,'안전 경고는 켜 둠');
  t.ev("state.view='notes';paint()");ok(!!t.$('#content .pii'),'상담일지 화면에 개인정보 경고 표시');
  const c0=t.logs.length;t.ev('confirmPiiForExport()');
  ok(t.logs.slice(c0).some(l=>l[0]==='confirm'&&/개인식별정보/.test(l[1])),'평문 내보내기 전 개인정보 확인');}

 console.log('[8] 범용 서류작업 지침 — 독자·목적, 작성 전 사실 추출·교차 점검, 추측 금지([확인 필요])');
 {const t=boot(DIR,{stored:stored57(),ai:makeAI()});await t.ev("runLocalAI('plan-eval')");
  const all=t.prompts.map(b=>String(b.system||'')+'\n'+String(b.prompt||'')).join('\n');
  ok(/외부 평가 위원과 사례관리 슈퍼바이저가 검토하는 공식 재활계획서·재활평가서/.test(all),'독자·목적으로 프롬프트에 명시');
  ok(/작성 전 사실 추출·교차 점검/.test(all)&&/날짜가 어긋나거나/.test(all)&&/비어서 확인해야 할 곳을 reviewNotes에 먼저 적는다/.test(all),'작성 전 사실 추출·교차 점검 지시');
  ok(/추측해 채우지 않고 그 자리에 \[확인 필요\]/.test(all),'추측 금지 + [확인 필요] 표시');
  ok(t.ev('AI_SYSTEM.length')<=4000,'서버 시스템 한도(4000자) 안',t.ev('AI_SYSTEM.length'));
  ok(!/본문 칸에는 ‘확인 필요’/.test(t.ev('AI_SYSTEM')),'본문 확인 표시를 막던 옛 문구는 없앰');
  ok(!t.logs.some(l=>l[0]==='alert'&&/\[확인 필요\] 표시/.test(l[1])),'표시가 없으면 검토 의견에 넣지 않음');}
 {const t=boot(DIR,{stored:stored57()});
  const r=t.ev("(()=>{const n=[];const c=noteCheckMarks({goals:[{long:'생활리듬을 유지한다.',plan:'- [확인 필요] 보호자 상담 일정을 정한다.',target:'산책 주 2회 이상 참여'}]},{goals:[{activity:['[확인 필요] 프로그램 참여 횟수를 확인한다.']}],overall:'- 참여가 이어짐.'},n);return {c,n}})()");
  ok(r.c===2,'본문에 남은 [확인 필요] 자리를 셈',r.c);
  ok(r.n.length===1&&/\[확인 필요\] 표시 2곳/.test(r.n[0])&&/목표 1/.test(r.n[0])&&/보호자 상담 일정/.test(r.n[0]),'검토 의견에 자리·문맥을 모아 표시',r.n);
  const none=t.ev("(()=>{const n=[];const c=noteCheckMarks({goals:[{plan:'- 주 1회 점검표를 함께 확인한다.'}]},{goals:[{result:['산책 주 2회 참여하여 성과목표 달성함.']}],overall:'- 참여가 이어짐.'},n);return {c,n}})()");
  ok(none.c===0&&none.n.length===0,'표시가 없으면 검토 의견을 붙이지 않음');}

 console.log('[9] 버전 표기');
 {const VER=JSON.parse(fs.readFileSync(path.join(DIR,'package.json'),'utf8')).version;
  ok(/^3\.(?:28|29|3\d)\.\d+$/.test(VER)&&fs.readFileSync(path.join(DIR,'app.js'),'utf8').includes(`APP_RELEASE='${VER}-`),'APP_RELEASE와 package.json 일치',VER);}
 done();
})().catch(e=>{console.error(e);process.exitCode=1});
