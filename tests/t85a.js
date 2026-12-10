// t85a — 「석이의 내맘대로 오피스」: 실제 로그인·개인정보 가림·AI 문서 생성·내려받기·결재
// 가상 자료만 씁니다(회원 이름은 '김민수', 연락처는 010-0000-0000 같은 가짜). 실제 Gemini·인터넷에 접속하지 않습니다.
const {JSDOM}=require('jsdom');
const fs=require('fs');const path=require('path');
const DIR=process.argv[2]||path.resolve(__dirname,'..');
const read=f=>fs.readFileSync(path.join(DIR,f),'utf8');

let passes=0,fails=0;
function ok(cond,name,extra){if(cond){passes++;console.log('  ✓ '+name)}else{fails++;console.log('  ✗ '+name+(extra!==undefined?' — '+(typeof extra==='string'?extra:JSON.stringify(extra)).slice(0,500):''))}}
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=1500){const t0=Date.now();while(Date.now()-t0<ms){if(fn())return true;await sleep(10)}return fn()}

/* ---------------- 가짜 서버 ---------------- */
function fakeResponse(data,status=200){const text=JSON.stringify(data);return{ok:status>=200&&status<300,status,headers:{get:()=>null},text:async()=>text,json:async()=>JSON.parse(text)}}
const DOC={log:{title:'상담일지 초안',sections:[
  {heading:'상담일시·목적',body:'2026-12-10 10:00, 일상생활 점검'},
  {heading:'회원 상태(주관적 호소)',body:'가명A 회원은 "요즘 잠을 못 잔다"고 함'},
  {heading:'상담 내용',body:'프로그램 참여가 늘었음'},
  {heading:'직원 개입',body:'수면 위생을 안내함'},
  {heading:'평가·변화',body:'참여 횟수가 주 2회에서 3회로 늘었음'},
  {heading:'향후 계획',body:'다음 주 프로그램 참여를 확인함'}],
  goalCandidates:['주 3회 스스로 프로그램실에 오기','잠자기 전 휴대전화를 30분 멀리 두기'],warnings:['수면제 복용 여부는 [확인 필요]']},
 plan:{title:'재활계획서 초안',sections:[
  {heading:'회원 기본정보',body:'가명A, 시설 입소 6개월'},
  {heading:'강점·약점',body:'강점: 프로그램 참여 증가'},
  {heading:'욕구',body:'스스로 프로그램실에 오고 싶어 함'},
  {heading:'장기목표',body:'1년 안에 지역 프로그램에 스스로 참여함'},
  {heading:'단기목표',body:'주 3회 스스로 프로그램실에 오기'},
  {heading:'개입·서비스 계획',body:'참여 확인 후 칭찬 스티커를 줌'},
  {heading:'평가 방법',body:'주간 참여 횟수를 기록함'}],
  goalCandidates:[],warnings:[]}};

function boot(opts={}){
 const o=Object.assign({authed:true,configured:true,code:'good-code-1234',ai:null,authFail:0},opts);
 const html=read('office.html').replace(/<script src="[^"]*" defer><\/script>/g,'');
 const dom=new JSDOM(html,{url:'https://claude-rehab-plan.vercel.app/office',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;
 const log={status:[],auth:[],gen:[],downloads:[],clip:{write:0,text:0,html:0},events:[],blobs:[]};
 w.URL.createObjectURL=()=>'blob:office';
 w.URL.revokeObjectURL=()=>{};
 const RealBlob=w.Blob;
 w.Blob=function(parts,opts){log.blobs.push({text:String((parts&&parts[0])||''),type:String((opts&&opts.type)||'')});return new RealBlob(parts,opts)};
 w.HTMLAnchorElement.prototype.click=function(){log.downloads.push({name:this.download||'',href:this.href})};
 w.ClipboardItem=function(obj){this.items=obj};
 w.confirm=()=>o.confirm!==false;
 w.navigator.clipboard={
  write:async items=>{log.clip.write++;const it=items&&items[0];if(it&&it.items){const keys=Object.keys(it.items);log.clip.text+=keys.includes('text/plain')?1:0;log.clip.html+=keys.includes('text/html')?1:0;log.clip.payload=await Promise.all(Object.entries(it.items).map(async ([k,b])=>[k,await (b&&b.text?b.text():String(b))]))}},
  writeText:async t=>{log.clip.text++;log.clip.payload=[['text/plain',t]]}
 };
 let authLeft=Number(o.authFail)||0;
 w.fetch=async(url,init={})=>{
  const u=String(url);
  if(u.endsWith('/api/status')){log.status.push(1);return fakeResponse({configured:o.configured,authenticated:o.authed&&!log.auth.length?true:o.authed})}
  if(u.endsWith('/api/auth')){const body=JSON.parse(init.body||'{}');log.auth.push(body.code);
   if(body.code!==o.code||authLeft-- >0)return fakeResponse({error:'기관 접속 코드를 확인하세요.'},401);
   return fakeResponse({ok:true})}
  if(u.endsWith('/api/generate')){
   const body=JSON.parse(init.body||'{}');log.gen.push({body,headers:init.headers||{}});
   if(typeof o.ai==='function'){const r=o.ai(body);if(r)return r}
   const sys=String(body.system||'');
   const key=/재활계획서/.test(sys)?'plan':'log';
   return fakeResponse({text:JSON.stringify(DOC[key]),model:'gemini-3.5-flash-lite',usage:{total:10}});
  }
  return fakeResponse({error:'없는 주소'},404);
 };
 const errors=[];w.addEventListener('error',e=>errors.push(String(e.message||e.error)));
 if(o.store)for(const [k,v] of Object.entries(o.store))w.localStorage.setItem(k,v);
 const run=f=>{w.eval(read(f))};
 if(!o.noPii)run('pii-core.js');
 run('office.js');
 const doc=w.document;
 return {w,doc,log,errors,dom,
  $:s=>doc.querySelector(s),$$:s=>[...doc.querySelectorAll(s)],
  click(sel){const el=typeof sel==='string'?doc.querySelector(sel):sel;if(!el)throw Error('요소 없음: '+sel);el.dispatchEvent(new w.MouseEvent('click',{bubbles:true}));return el},
  type(sel,value){const el=typeof sel==='string'?doc.querySelector(sel):sel;if(!el)throw Error('요소 없음: '+sel);el.value=value;el.dispatchEvent(new w.Event('input',{bubbles:true}));return el},
  async ready(){await until(()=>w.RehabOffice&&w.RehabOffice.state.gate.checked);await sleep(0)},
  api(){return w.RehabOffice},
  text(){return doc.body.textContent.replace(/\s+/g,' ')}};
}
const NOTE='12월 10일 오전 상담. 김민수 회원이 "요즘 잠을 못 자서 아침에 못 일어나요"라고 함. 연락처는 010-1234-5678, 메일 minsoo@example.com. 프로그램 참여는 주 2회에서 3회로 늘었음.';

(async()=>{
 /* ---------- 1. 파일·문서 자체 ---------- */
 console.log('[화면 파일]');
 {
  const html=read('office.html');
  ok(/<h1[^>]*>석이의 내맘대로 오피스<\/h1>/.test(html),'제목이 오피스로 표시됨');
  ok(!/<script(?![^>]*\bsrc=)/i.test(html),'인라인 <script> 없음(CSP script-src self)');
  ok(!/\son(click|load|change|submit|input)\s*=/i.test(html),'인라인 이벤트 처리 없음');
  ok(/href="office\.html"/.test(read('index.html')),'일지 중심 작성 화면에서 오피스로 가는 링크');
  ok(/href="office\.html"/.test(read('forms.html')),'양식 화면에서 오피스로 가는 링크');
  ok(/godseng\.mom/.test(html)&&/갓생맘/.test(html),'원작자 크레딧 유지');
  ok(/자유롭게 쓰되 무단 재판매 금지/.test(html),'라이선스 문구 유지');
  ok(!/껍데기|미설정\s*\(/.test(html)&&!/미설정 \(껍데기 모드\)/.test(read('office.js')),'가짜 연동 스텁(미설정 껍데기 모드) 없음');
  ok(!/AUTO\s*START|자동\s*시작\s*ON|매일\s*오전\s*9:00|NEXT\s*RUN/.test(html),'장식용 자동 시작 표시 없음');
  ok(/자동 실행/.test(read('office.js'))&&/혼자 시작하지 않습니다/.test(read('office.js')),'자동 실행은 실제 상태(없음)로 안내');
  ok(!/회원\s*A\b/.test(read('office.js')),'고정 자리표시자(회원 A) 없음');
  ok(!/Notion|Discord/.test(html)||/연결되어 있지 않습니다/.test(read('office.js')),'Notion/Discord는 실제 상태 설명으로만');
  const v=JSON.parse(read('vercel.json'));
  ok(Array.isArray(v.rewrites)&&v.rewrites.some(r=>r.source==='/office'&&r.destination==='/office.html'),'/office 주소 연결(rewrite)');
  ok(v.headers.some(h=>h.source==='/office.html'),'office.html 캐시 머리글');
  ok(/pii-core\.js/.test(html)&&/office\.js/.test(html),'개인정보 가림·오피스 스크립트를 함께 실음');
 }

 /* ---------- 2. 로그인 잠금 ---------- */
 console.log('[기관 접속 잠금]');
 {
  const t=boot({authed:false});await t.ready();
  const R=t.api();
  ok(t.$('#ofGate').hidden===false,'인증 전 접속 확인 화면');
  ok(t.$('#ofOffice').hidden===true,'인증 전에는 오피스 화면 감춤');
  ok(t.$('#ofCode')&&!t.$('#ofCode').hidden,'접속 코드 입력칸');
  t.type('#ofCode','wrong-code');
  t.click('[data-act="login"]');await until(()=>/올바르지 않습니다|확인하세요/.test(t.$('#ofGateMsg').textContent));
  ok(/올바르지 않습니다|확인하세요/.test(t.$('#ofGateMsg').textContent),'잘못된 코드는 막힘',t.$('#ofGateMsg').textContent);
  ok(t.$('#ofOffice').hidden===true,'잘못된 코드 뒤에도 잠김');
  t.type('#ofCode','good-code-1234');
  t.click('[data-act="login"]');await until(()=>t.$('#ofOffice').hidden===false);
  ok(t.$('#ofOffice').hidden===false,'올바른 코드로 오피스 열림');
  ok(t.$('#ofGate').hidden===true,'열리면 접속 확인 감춤');
  ok(t.log.auth.length===2&&t.log.auth[1]==='good-code-1234','접속 코드는 서버(/api/auth)로만 보냄');
  ok(!t.errors.length,'스크립트 오류 없음',t.errors);
 }
 {
  const t=boot({configured:false,authed:false});await t.ready();
  ok(/설정이 필요합니다/.test(t.$('#ofGateTitle').textContent),'서버 미설정 안내');
  ok(t.$('[data-act="login"]').disabled===true,'설정 전에는 접속 버튼 잠금');
 }

 /* ---------- 3. 지시 → 실제 생성 ---------- */
 console.log('[지시 → 문서 생성]');
 let T;
 {
  T=boot();await T.ready();
  const R=T.api();
  ok(R.DEPTS.length===12,'팀 12개',R.DEPTS.length);
  ok(Object.values(R.STAFF).reduce((a,x)=>a+x.length,0)===32,'스태프 32명',Object.values(R.STAFF).reduce((a,x)=>a+x.length,0));
  ok(T.$('#ofTeams').children.length===12,'팀 카드 12개');
  ok(T.$('#ofQuick').children.length===6||T.$('#ofQuick').children.length>=5,'문서 종류 빠른 버튼');

  // 자료 없이 지시하면 AI를 부르지 않는다
  T.click('[data-act="quick"]');
  await sleep(30);
  ok(T.log.gen.length===0,'자료 없이는 AI를 부르지 않음',T.log.gen.length);
  ok(/자료가 비어 있어요/.test(T.text()),'자료가 비었다고 알려 줌');

  // 상담일지
  T.type('#ofMember','회원 001');
  T.type('#ofNote',NOTE);
  T.type('#ofCommand','상담일지 초안 써 줘');
  T.click('[data-act="run"]');
  await until(()=>T.log.gen.length===1);
  const g1=T.log.gen[0];
  ok(g1&&/상담일지/.test(g1.body.system),'/api/generate 로 상담일지 요청',g1&&g1.body.system.slice(0,50));
  ok(g1.headers['x-requested-with']==='rehab-app','같은 출처 요청 표시');
  ok(Number.isInteger(g1.body.maxTokens)&&g1.body.maxTokens>=100&&g1.body.maxTokens<=65536,'토큰 한도 범위 안',g1.body.maxTokens);
  ok(String(g1.body.prompt).length>=10&&String(g1.body.prompt).length<=600000,'요청문 길이 범위 안');
  ok(/JSON/.test(g1.body.system),'JSON 하나로 답하도록 지시');

  // 개인정보 가림
  const p1=g1.body.prompt;
  ok(!/010-1234-5678/.test(p1),'연락처는 AI로 보내지 않음');
  ok(!/minsoo@example\.com/.test(p1),'이메일은 AI로 보내지 않음');
  ok(!/김민수/.test(p1),'실명은 AI로 보내지 않음');
  ok(/\[연락처\]/.test(p1),'연락처 자리에 [연락처] 표시');
  ok(/\[이메일\]/.test(p1),'이메일 자리에 [이메일] 표시');
  ok(/가명A/.test(p1),'이름은 가명A로 바뀜');

  // 창고에 쌓이고 미리보기에서 읽힌다
  await until(()=>R.state.docs.length===1&&T.$$('#ofDocs .of-doc').length===1);
  ok(T.$$('#ofDocs .of-doc').length===1,'결과물 창고에 문서 1건');
  ok(/상담일지 초안/.test(T.$('#ofDocs').textContent),'문서 제목이 창고에 보임');
  ok(/상담일지팀/.test(T.$('#ofDocs').textContent),'창고에 담당 팀이 함께 표시됨');
  T.click('#ofDocs [data-act="open"]');
  await until(()=>T.$('#ofModal').classList.contains('show'));
  ok(T.$('#ofModal').classList.contains('show'),'미리보기 창이 열림');
  ok(T.$$('#ofModalBody [data-sec-body]').length===6,'상담일지 6항목을 고칠 수 있음',T.$$('#ofModalBody [data-sec-body]').length);
  ok(/김민수/.test(T.$('#ofModalBody').textContent),'AI가 쓴 가명A가 이 브라우저에서 실명으로 되돌아옴');

  // 고치고 저장
  const secs=T.$$('#ofModalBody [data-sec-body]');
  secs[2].value='상담 내용 — 담당자가 직접 고친 문장임';
  T.click('[data-act="save-preview"]');
  await sleep(30);
  const doc=R.state.docs[0];
  ok(/담당자가 직접 고친 문장/.test(JSON.stringify(doc.sections)),'고친 내용이 문서에 저장됨');
  ok(doc.edited===true,'고쳤다고 표시됨');

  // 내려받기 3종
  T.click('#ofModalBody [data-act="dl"][data-kind="md"]');
  T.click('#ofModalBody [data-act="dl"][data-kind="txt"]');
  T.click('#ofModalBody [data-act="dl"][data-kind="doc"]');
  await sleep(20);
  const names=T.log.downloads.map(d=>d.name);
  ok(names.some(n=>/\.md$/.test(n)),'.md 내려받기',names);
  ok(names.some(n=>/\.txt$/.test(n)),'.txt 내려받기',names);
  ok(names.some(n=>/\.doc$/.test(n)),'.doc 내려받기(워드·한글)',names);
  const md=R.docMarkdown(doc);
  ok(/^# /m.test(md)&&/## 상담 내용/.test(md),'마크다운에 제목·항목이 들어감');
  const txt=R.docPlain(doc);
  ok(/\[상담 내용\]/.test(txt)&&/김민수|가명A/.test(txt),'붙여넣기용 글에 항목·머리말');
  ok(/<html/.test(R.docCopyHtml(doc))||/<p>/.test(R.docCopyHtml(doc)),'한글 붙여넣기용 HTML');

  // 한글 복사
  T.click('#ofModalBody [data-act="copy"]');
  await until(()=>T.log.clip.write>0||T.log.clip.text>0);
  ok(T.log.clip.write===1,'클립보드에 서식 있는 글로 복사');
  ok(T.log.clip.text>=1&&T.log.clip.html>=1,'글(text/plain)과 서식(text/html)을 함께 넣음',T.log.clip);

  // 결재 카드 → 승인 → 계획서
  T.click('[data-act="modal-close"]');
  const ap=R.state.approvals[0];
  ok(!!ap&&ap.goals.length===2,'상담일지에서 목표 후보 2개가 결재로 올라옴',ap&&ap.goals);
  ok(/주 3회 스스로 프로그램실에 오기/.test(T.$('#ofApprovals').textContent),'결재 카드에 실제 목표 문장');
  ok(!/회원 A/.test(T.$('#ofApprovals').textContent),'고정 문구(회원 A) 아님');
  const before=T.log.gen.length;
  T.click('#ofApprovals [data-act="approve"]');
  await until(()=>T.log.gen.length>before);
  const g2=T.log.gen[T.log.gen.length-1];
  ok(/재활계획서/.test(g2.body.system),'승인하면 재활계획서를 씀',g2.body.system.slice(0,40));
  ok(/주 3회 스스로 프로그램실에 오기/.test(g2.body.prompt),'승인한 목표가 요청문에 들어감');
  ok(/승인된 목표/.test(g2.body.prompt),'승인 표시가 요청문에 있음');
  await until(()=>R.state.docs.length>=2&&T.$$('#ofDocs .of-doc').length>=2);
  ok(R.state.docs.length===2,'계획서가 창고에 추가됨',R.state.docs.length);
  ok(R.state.approvals[0].status==='approved','결재 완료 표시');
  ok(/승인 완료/.test(T.$('#ofApprovals').textContent),'화면에도 승인 완료');

  // 현황 보고: 서버 호출 없음
  const g3=T.log.gen.length;
  T.type('#ofCommand','현황 보고');
  T.click('[data-act="run"]');
  await sleep(30);
  ok(T.log.gen.length===g3,'현황 보고는 AI를 부르지 않음');
  ok(/결재 대기|문서/.test(T.$('#ofFeed').textContent),'현황 보고가 피드에 정리됨');

  // 팀 누르기
  T.click('#ofTeams [data-team="strategy2"]');
  await sleep(10);
  ok(/재활계획서/.test(T.$('#ofCommand').value),'팀을 누르면 그 팀 지시문이 채워짐',T.$('#ofCommand').value);
  T.click('#ofTeams [data-team="brand"]');
  await sleep(10);
  ok(/의약품|지어내지/.test(T.$('#ofFeed').textContent),'연동 안 된 팀은 솔직하게 안내',T.$('#ofFeed').textContent.slice(-120));

  ok(!T.errors.length,'스크립트 오류 없음',T.errors);
 }

 /* ---------- 4. 저장·복원 ---------- */
 console.log('[저장·복원·남의 기록]');
 {
  await sleep(400);
  const saved=T.w.localStorage.getItem('rehab_office_v1');
  ok(!!saved&&/"docs"/.test(saved),'창고가 이 브라우저(rehab_office_v1)에 저장됨',String(saved).slice(0,80));
  const t2=boot({store:{rehab_office_v1:saved}});await t2.ready();
  const R=t2.api();
  ok(R.state.docs.length===2,'새로 열어도 창고 문서가 남아 있음(localStorage)',R.state.docs.length);
  ok(t2.$('#ofDocs').children.length===2,'화면에도 복원됨');
  t2.click('#ofDocs [data-act="del"]');
  await sleep(20);
  ok(R.state.docs.length===1,'문서 삭제');
  // 대시보드의 ‘모두 지우기’
  t2.click('[data-tab="dash"]');
  await sleep(20);
  ok(t2.$('#ofDash [data-act="clear-all"]')!==null,'대시보드에 저장 자료 지우기 버튼');
  t2.click('#ofDash [data-act="clear-all"]');
  await sleep(400);
  ok(t2.api().state.docs.length===0&&t2.api().state.approvals.length===0,'모두 지우면 창고·결재가 비워짐');
  ok(t2.w.localStorage.getItem('rehab_office_v1')===null,'브라우저 저장소에서도 지움');
 }
 {
  const t3=boot({confirm:false,store:{rehab_office_v1:JSON.stringify({v:1,member:'회원 003',docs:[],approvals:[],feed:[],note:''})}});await t3.ready();
  t3.click('[data-tab="dash"]');await sleep(20);
  t3.click('#ofDash [data-act="clear-all"]');await sleep(50);
  ok(t3.w.localStorage.getItem('rehab_office_v1')!==null,'취소하면 지우지 않음');
 }

 /* ---------- 4-1. 가림 부품이 없을 때 ---------- */
 console.log('[개인정보 가림 부품 점검]');
 {
  const t=boot({noPii:true});await t.ready();
  ok(typeof t.w.PiiCore==='undefined','pii-core.js 없이 열린 상태');
  t.type('#ofNote','김민수 회원 010-1234-5678 상담 메모.');
  t.click('[data-act="quick"]');await sleep(40);
  ok(t.log.gen.length===0,'가림 부품이 없으면 AI로 보내지 않음',t.log.gen.length);
  ok(/pii-core\.js/.test(t.$('#ofFeed').textContent),'무엇이 문제인지 알려 줌',t.$('#ofFeed').textContent.slice(-140));
 }

 /* ---------- 5. 오류 처리 ---------- */
 console.log('[오류 처리]');
 {
  const t=boot({ai:()=>fakeResponse({error:{message:'AI 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',code:'APP_RATE_LIMIT',limitKind:'minute'}},429)});
  await t.ready();
  t.type('#ofMember','회원 002');
  t.type('#ofNote','짧은 상담 메모. 회원이 산책을 다녀왔다고 함.');
  t.click('[data-act="quick"]');await sleep(40);
  ok(/요청이 너무 많습니다/.test(t.$('#ofFeed').textContent),'429 오류를 그대로 알려 줌',t.$('#ofFeed').textContent.slice(-160));
  ok(t.api().state.docs.length===0,'실패하면 창고에 넣지 않음');
  ok(t.api().state.busy===false,'실패해도 다시 지시할 수 있음');
 }
 {
  const t=boot({ai:()=>fakeResponse({error:{message:'기관 접속 인증이 필요합니다.',code:'AUTH_REQUIRED'}},401)});
  await t.ready();
  t.type('#ofNote','상담 메모입니다. 회원이 잠을 못 잔다고 함.');
  t.click('[data-act="quick"]');await sleep(40);
  ok(t.$('#ofGate').hidden===false,'401이면 다시 잠금');
  ok(t.api().state.gate.authed===false,'인증 상태 초기화');
 }
 {
  const t=boot({ai:()=>fakeResponse({text:'{ 이건 JSON 이 아닙니다',model:'x'})});
  await t.ready();
  t.type('#ofNote','상담 메모입니다. 회원이 산책을 했다고 함.');
  t.click('[data-act="quick"]');await sleep(40);
  ok(t.api().state.docs.length===1,'JSON이 아니어도 글 그대로 문서로 남김');
  ok(/이건 JSON 이 아닙니다/.test(JSON.stringify(t.api().state.docs[0].sections)),'받은 글을 잃지 않음');
 }

 /* ---------- 6. 지시문 해석 ---------- */
 console.log('[지시문 해석]');
 {
  const R=boot().api();
  ok(R.pickType('상담일지 초안 써줘')==='log','상담일지 → 상담일지팀');
  ok(R.pickType('재활계획서 작성해줘')==='plan','재활계획서 → 재활계획서팀');
  ok(R.pickType('이번 분기 재활평가서')==='eval','재활평가서 → 평가서팀');
  ok(R.pickType('주치의편지 써줘')==='letter','주치의편지 → 가족·기관 연계팀');
  ok(R.pickType('프로그램 활동지 만들어')==='program','활동지 → 프로그램 기획팀');
  ok(R.pickType('기록 검수해줘')==='check','검수 → 기록 검수팀');
  ok(R.pickType('오늘 뭐 할까')==='','알아볼 수 없는 지시는 문서를 만들지 않음');
  ok(R.isBrief('현황 보고해줘')===true,'현황 보고는 따로 처리');
  const req=R.buildRequest('log','상담일지 초안 써 줘','메모입니다.',[]);
  ok(req.prompt.length<=600000&&req.system.length<=4000,'요청문·지침 길이 한도 안');
  ok(/상담일지/.test(req.system),'문서 종류별 지침');
 }

 /* ---------- 6-1. 오피스 꾸미기(이름·캐릭터 직접 수정) ---------- */
 console.log('[오피스 꾸미기]');
 {
  const t=boot();await t.ready();
  const R=t.api();
  ok(typeof R.defaultCustom==='function'&&typeof R.importCustom==='function'&&typeof R.exportCustom==='function','꾸미기 기능이 실려 있음');
  ok(typeof R.CUSTOM_KEY==='string'&&R.CUSTOM_KEY!=='rehab_office_v1','꾸미기 설정은 문서 저장소와 분리');
  ok(t.$('.of-hero-links [data-tab="custom"]')!==null,'머리글에 꾸미기 버튼');
  ok(t.$('.of-tabs [data-tab="custom"]')!==null,'탭에 꾸미기 버튼');

  t.click('[data-tab="custom"]');await sleep(30);
  ok(t.$('#ofCustom')!==null&&t.$('#ofCustom').hidden===false,'꾸미기 화면이 열림');
  ok(t.$('#ofOffice').hidden===true,'꾸미기 화면에서는 오피스 화면을 감춤');
  ok(t.$$('#ofCustom [data-row^="team:"]').length===12,'팀 12개 편집 칸',t.$$('#ofCustom [data-row^="team:"]').length);
  ok(t.$$('#ofCustom [data-row^="staff:"]').length===32,'직원 32명 편집 칸',t.$$('#ofCustom [data-row^="staff:"]').length);
  ok(t.$('[data-cust="office:title"]')&&t.$('[data-cust="office:org"]')&&t.$('[data-cust="office:subtitle"]'),'오피스 이름·기관명·부제 입력칸');

  // 오피스 이름·기관명
  t.type('[data-cust="office:title"]','화정 새희망 오피스');await sleep(20);
  ok(/화정 새희망 오피스/.test(t.$('#ofOfficeTitle').textContent),'머리글 제목이 바로 바뀜',t.$('#ofOfficeTitle').textContent);
  ok(/화정 새희망 오피스/.test(t.doc.title),'브라우저 탭 제목도 바뀜',t.doc.title);
  t.type('[data-cust="office:org"]','새희망둥지');await sleep(20);
  ok(t.$('#ofOfficeOrg').hidden===false&&/새희망둥지/.test(t.$('#ofOfficeOrg').textContent),'기관명 배지가 보임');
  t.type('[data-cust="office:subtitle"]','우리 기관 문서 오피스');await sleep(20);
  ok(/우리 기관 문서 오피스/.test(t.$('#ofOfficeSub').textContent),'부제가 바뀜');

  // 바꿈 이름이 문서 머리말에도 들어간다
  t.type('#ofMember','회원 001');
  t.type('#ofNote',NOTE);
  t.click('#ofQuick [data-type="memo"]');
  await until(()=>R.state.docs.length===1);
  const md=R.docMarkdown(R.state.docs[0]);
  ok(/화정 새희망 오피스/.test(md),'문서 머리말에 바꿈 오피스 이름',md.split('\n')[3]);
  ok(/새희망둥지/.test(md),'문서 머리말에 기관명');

  // 팀 이름·아이콘·하는 일
  t.click('[data-tab="custom"]');await sleep(20);
  t.type('[data-cust="team:strategy2:name"]','계획서 작성방');await sleep(20);
  ok(/계획서 작성방/.test(t.$('#ofTeams').textContent),'팀 이름이 카드에 반영');
  t.type('[data-cust="team:strategy2:icon"]','🧩');await sleep(20);
  ok(/🧩/.test(t.$('#ofTeamCount').parentElement.textContent+t.$('#ofTeams').textContent),'팀 아이콘이 반영');
  t.type('[data-cust="team:strategy2:task"]','승인된 목표로 계획서를 씁니다');await sleep(20);
  ok(/승인된 목표로 계획서를 씁니다/.test(t.$('#ofTeams').textContent),'팀 하는 일이 반영');

  // 직원 이름·직책·캐릭터·색
  t.type('[data-cust="staff:strategy2:0:name"]','김서지');await sleep(20);
  ok(/김서지/.test(t.$('#ofTeams').textContent),'직원 이름이 팀 카드에 반영');
  t.type('[data-cust="staff:strategy2:0:role"]','계획서 총괄');await sleep(20);
  const chipOf=()=>t.$$('#ofTeams .of-person').find(x=>/김서지/.test(x.textContent));
  ok(chipOf()&&/계획서 총괄/.test(chipOf().getAttribute('title')||''),'직책이 말풍선에 반영');
  const row=t.$('#ofCustStaff-strategy2-0');
  ok(!!row,'직원 행을 아이디로 찾을 수 있음');
  t.click(row.querySelector('[data-act="emoji-pick"]'));await sleep(10);
  ok(row.querySelectorAll('.of-emoji-pop button').length>=20,'캐릭터 프리셋 목록이 열림',row.querySelectorAll('.of-emoji-pop button').length);
  t.click(row.querySelector('[data-act="emoji-set"][data-value="🦄"]'));await sleep(20);
  ok(/🦄/.test(row.textContent),'고른 캐릭터가 그 행에 보임');
  ok(/🦄/.test(t.$('#ofTeams').textContent),'캐릭터가 팀 카드에도 보임');
  t.click(row.querySelector('[data-act="color-set"][data-value="#e6f4ee"]'));await sleep(20);
  ok(R.state.custom.staff.strategy2[0].color==='#e6f4ee','아바타 배경색이 저장됨',R.state.custom.staff.strategy2[0].color);
  ok(!!chipOf().style.background,'아바타 칩에 배경색이 칠해짐',chipOf().getAttribute('style'));

  // 이 브라우저에 저장 → 새로 열어도 유지
  const saved=t.w.localStorage.getItem(R.CUSTOM_KEY);
  ok(!!saved&&/화정 새희망 오피스/.test(saved)&&/김서지/.test(saved),'꾸미기 설정이 이 브라우저에 저장됨');
  const t2=boot({store:{[R.CUSTOM_KEY]:saved}});await t2.ready();
  ok(/화정 새희망 오피스/.test(t2.$('#ofOfficeTitle').textContent),'새로 열어도 오피스 이름 남음');
  ok(/계획서 작성방/.test(t2.$('#ofTeams').textContent),'새로 열어도 팀 이름 남음');
  ok(/김서지/.test(t2.$('#ofTeams').textContent)&&/🦄/.test(t2.$('#ofTeams').textContent),'새로 열어도 직원 이름·캐릭터 남음');
  ok(/새희망둥지/.test(t2.doc.title),'새로 열어도 기관명이 탭 제목에 남음',t2.doc.title);

  // 설정 JSON 내보내기
  t.click('[data-tab="custom"]');await sleep(20);
  t.click('[data-act="custom-export"]');await sleep(20);
  const jsonDown=t.log.downloads.filter(d=>/\.json$/.test(d.name)).pop();
  ok(!!jsonDown,'설정 JSON 내보내기 내려받기',t.log.downloads.map(d=>d.name));
  const blob=t.log.blobs.filter(b=>/json/.test(b.type)).pop();
  let exported=null;
  try{exported=JSON.parse(blob&&blob.text)}catch{}
  ok(!!exported&&exported.office.title==='화정 새희망 오피스'&&exported.staff.strategy2[0].name==='김서지','내보낸 JSON에 바꾼 값이 들어감');

  // 설정 JSON 가져오기
  const res=R.importCustom(JSON.stringify({v:1,office:{title:'가져온 오피스',org:'가져온 기관'},
   teams:{strategy2:{name:'가져온 팀',icon:'🎯'}},staff:{strategy2:[{name:'가져온 팀장',role:'책임',emoji:'🐯',color:'#fdeef4'}]},
   quick:{log:'가져온 일지'},guide:'가져온 안내 문구'}));
  ok(res&&res.ok===true,'설정 JSON 가져오기');
  ok(/가져온 오피스/.test(t.$('#ofOfficeTitle').textContent),'가져오면 오피스 이름 반영');
  ok(/가져온 팀/.test(t.$('#ofTeams').textContent)&&/가져온 팀장/.test(t.$('#ofTeams').textContent),'가져오면 팀·직원 이름 반영');
  ok(/🐯/.test(t.$('#ofTeams').textContent),'가져오면 캐릭터 반영');
  ok(/가져온 일지/.test(t.$('#ofQuick').textContent),'가져오면 빠른 버튼 문구 반영');
  const bad=R.importCustom('{ 이건 JSON 이 아님');
  ok(bad&&bad.ok===false,'깨진 JSON은 받지 않음');
  ok(/가져온 오피스/.test(t.$('#ofOfficeTitle').textContent),'실패해도 기존 설정 그대로');

  // 빠른 지시 버튼 문구·안내 문구
  t.type('[data-cust="quick:log"]','일지 써줘');await sleep(20);
  ok(/일지 써줘/.test(t.$('#ofQuick').textContent),'빠른 버튼 문구가 바뀜');
  t.type('[data-cust="guide"]','새 안내 문구입니다');await sleep(20);
  t.type('#ofCommand','오늘 뭐 할까');
  t.click('[data-act="run"]');await sleep(30);
  ok(/새 안내 문구입니다/.test(t.$('#ofFeed').textContent),'내가 쓴 안내 문구가 지시창에 보임',t.$('#ofFeed').textContent.slice(-80));

  // 오피스 화면에서 직원을 눌러 바로 수정
  t.click('[data-tab="office"]');await sleep(20);
  const chip=t.$('#ofTeams [data-act="edit-staff"][data-team="qa"][data-index="1"]');
  ok(!!chip,'팀 카드의 직원 이름을 누를 수 있음');
  t.click(chip);await sleep(30);
  ok(t.$('#ofCustom').hidden===false,'직원을 누르면 꾸미기 화면으로 이동');
  ok(t.$('#ofCustStaff-qa-1').classList.contains('focus'),'그 직원 칸이 강조됨');
  ok(R.state.selectedTeam!=='qa','직원을 눌러도 팀에 일이 가지 않음',R.state.selectedTeam);

  // 기본값으로 초기화
  t.click('[data-act="custom-reset"]');await sleep(30);
  ok(/석이의 내맘대로 오피스/.test(t.$('#ofOfficeTitle').textContent),'초기화하면 오피스 이름이 처음으로');
  ok(t.$('#ofOfficeOrg').hidden===true,'초기화하면 기관명 배지 사라짐');
  ok(/상담메모팀/.test(t.$('#ofTeams').textContent)&&/박소담/.test(t.$('#ofTeams').textContent),'초기화하면 팀·직원 이름도 처음으로');
  ok(/🐰/.test(t.$('#ofTeams').textContent),'초기화하면 기본 캐릭터로');
  ok(t.w.localStorage.getItem(R.CUSTOM_KEY)===null,'초기화하면 저장한 설정도 지움');
  ok(/무단 재판매 금지/.test(t.$('.of-credit').textContent),'꾸며도 원작자 크레딧은 그대로');
  ok(!t.errors.length,'스크립트 오류 없음',t.errors);
 }
 {
  const t=boot({confirm:false});await t.ready();
  t.click('[data-tab="custom"]');await sleep(20);
  t.type('[data-cust="office:title"]','잠깐 바꾼 이름');await sleep(20);
  t.click('[data-act="custom-reset"]');await sleep(30);
  ok(/잠깐 바꾼 이름/.test(t.$('#ofOfficeTitle').textContent),'초기화를 취소하면 그대로 둠');
 }

 /* ---------- 7. 기존 화면 보존 ---------- */
 console.log('[기존 기능 보존]');
 {
  ok(/재활계획서 &amp; 재활평가서/.test(read('index.html')),'첫 화면 그대로');
  ok(/id="content"/.test(read('forms.html'))&&/hwp-paste\.js|doctor-letter\.js/.test(read('forms.html')),'양식 화면·주치의편지 스크립트 그대로');
  const app=read('app.js');
  ok(/LEGACY_TEXT_MAX=16000/.test(app),'본문 글자수 한도 16,000 유지');
  ok(/slice\(0,2700\)/.test(app),'항목 글자수 한도 2,700 유지');
  ok(/slice\(0,450\)/.test(app),'작성 방식 한도 450 유지');
  ok(/const KEY='rehab_office_v1'/.test(read('office.js'))&&/const KEY='sehuim_rehab_offline_v1'/.test(app),'오피스 저장소는 기존 기록과 분리');
 }

 console.log('\n결과: 통과 '+passes+' / 실패 '+fails);
 process.exitCode=fails?1:0;
})().catch(e=>{console.error(e);process.exitCode=1});
