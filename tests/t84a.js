'use strict';
// v3.28.1 글자 수 자르기·임의 변경 재점검 후속 시험 — 가상 회원 자료만 씀. 실제 AI에는 보내지 않음(가짜 답).
// 1) Gemini 서버: 첫 화면(format:'text')은 JSON 형식 강제 없이 보냄
// 2) 첫 화면: 칸 이름 너그럽게 읽기, 잘림 알림, 양식에 넣기(보관 5판·빈 칸은 기존 내용 유지), 세부활동 자르기 없앰
// 3) 양식 화면: 요인 ‘확인 필요’ 유지, 미달성이어도 달성 요인 유지, 판정은 바꾸지 않고 알림, 방해 요인 자동 채움 없음
// 4) 주치의편지 칸 글자 수 한도
const fs=require('fs');const path=require('path');const {JSDOM}=require('jsdom');
const ROOT=path.resolve(__dirname,'..');
let pass=0,fail=0;const ok=(c,msg,extra)=>{if(c){pass++;console.log('✓ '+msg)}else{fail++;console.log('✗ '+msg+(extra!==undefined?' — '+JSON.stringify(extra).slice(0,500):''))}};
const OLD_KEY='sehuim_rehab_offline_v1';
const tick=()=>new Promise(r=>setTimeout(r,30));

// ---------- 1. Gemini 서버 함수 ----------
async function apiPart(){
 process.env.GEMINI_API_KEY='k'.repeat(30);process.env.APP_ACCESS_CODE='x'.repeat(12);process.env.APP_SESSION_SECRET='s'.repeat(40);delete process.env.GEMINI_MODEL;
 const shared=require(path.join(ROOT,'api/_shared.cjs'));
 delete require.cache[require.resolve(path.join(ROOT,'api/generate.js'))];const gen=require(path.join(ROOT,'api/generate.js'));
 const calls=[];
 global.fetch=async(u,o={})=>{calls.push(o.body?JSON.parse(o.body):null);return{ok:true,status:200,json:async()=>({candidates:[{content:{parts:[{text:'[회원 욕구]\n문장임.'}]},finishReason:'MAX_TOKENS'}]}),headers:{get:()=>null}}};
 const run=body=>new Promise(resolve=>{const headers={host:'a.vercel.app',origin:'https://a.vercel.app','x-requested-with':'rehab-app','x-forwarded-proto':'https',cookie:shared.sessionCookie({headers:{},socket:{}}).split(';')[0]};
  const res={statusCode:200,h:{},setHeader(k,v){this.h[k]=v},end(t){resolve({status:this.statusCode,body:JSON.parse(t)})}};
  gen({method:'POST',headers,body,socket:{remoteAddress:'9.9.'+Math.floor(Math.random()*250)+'.'+Math.floor(Math.random()*250)}},res)});
 const a=await run({system:'시스템 안내 문장입니다.',prompt:'요청 본문 문장입니다.',maxTokens:65536,format:'text'});
 ok(a.status===200&&!('responseMimeType' in calls[0].generationConfig),'첫 화면 요청(format:text)은 JSON 형식을 강제하지 않음',calls[0]?.generationConfig);
 ok(a.body.truncated===true,'길이 한도에 걸리면 truncated로 알려 줌',a.body);
 await run({system:'시스템 안내 문장입니다.',prompt:'요청 본문 문장입니다.',maxTokens:800});
 ok(calls[1].generationConfig.responseMimeType==='application/json','양식 화면 요청은 예전처럼 JSON 형식');
}

// ---------- 2. 첫 화면 ----------
const notes=[];const add=(d,t,c)=>notes.push({date:d,topic:t,content:c});
const longAct='복약 점검표를 회원과 함께 하나씩 확인하며 아침과 저녁 약을 모두 먹었는지, 졸림이나 어지러움 같은 불편이 있었는지, 외래 진료 때 주치의에게 전할 내용까지 정리하고 복약 점검표를 함께 확인함.';
for(let i=0;i<14;i++)add(`2026-${String(5+Math.floor(i/3)).padStart(2,'0')}-${String(3+(i%3)*9).padStart(2,'0')}`,'복약 점검',longAct);
const arch=[1,2,3,4].map(i=>({savedAt:`2026-0${i}-01T00:00:00Z`,plan:{goals:[{id:'a'+i,long:'보관 '+i}]}}));
const old={members:[{id:'m1',label:'회원 001',periodStart:'2026-05-01',periodEnd:'2026-10-31',notes,
 plan:{familyVoice:'“아들이 약을 잘 먹었으면 해요.”',familyNeed:'가족은 복약 유지를 바람.',psycho:['▪ 기존 1','▪ 기존 2','▪ 기존 3','▪ 기존 4','▪ 기존 5','▪ 기존 6','▪ 기존 7','▪ 기존 8'],opinion:'기존 종합의견임.',goals:[{id:'old1',long:'옛 장기목표',short:'옛 단기목표'}],services:[]},
 planArchive:arch,evalArchive:[1,2,3].map(i=>({savedAt:`2026-0${i}-01T00:00:00Z`,evaluation:{overall:'옛 평가 '+i}})),evaluation:{overall:'기존 종합평가임.'},finalizedDocs:{}}],memberId:'m1',save:true};
async function boot(seed,fetchFn){
 const html=fs.readFileSync(path.join(ROOT,'index.html'),'utf8').replace(/<script[^>]*><\/script>/g,'');
 const dom=new JSDOM(html,{url:'https://example.test/',runScripts:'outside-only',pretendToBeVisual:true});
 const w=dom.window;w.confirm=()=>true;w.print=()=>{};w.scrollTo=()=>{};w.open=()=>null;if(fetchFn)w.fetch=fetchFn;
 for(const [k,v] of Object.entries(seed||{}))w.localStorage.setItem(k,v);
 if(w.document.readyState==='loading')await new Promise(r=>w.document.addEventListener('DOMContentLoaded',r,{once:true}));
 for(const f of ['pii-core.js','log-steps.js','log-first.js'])w.eval(fs.readFileSync(path.join(ROOT,f),'utf8'));
 return w;
}
async function firstPart(){
 let sent=null;
 const fakeFetch=async(url,opt)=>{sent=JSON.parse(opt.body);const S=w.LogSteps;
  const text=[...S.planFields(),...S.evalFields()].map((f,i)=>i===0?`**[${f.label}]**\n복약 후 졸림을 줄이고 싶어 함. (근거 1)\n두 번째 줄임. (근거 2)`:i===1?`[${f.label}:]\n졸림을 견디며 복약함. (근거 1)`:`### ${f.label}\n복약 점검표를 함께 확인함. (근거 1)`).join('\n\n')+'\n\n[참고]\n프로그램이 넣지 않을 줄임.';
  return{ok:true,json:async()=>({text,truncated:true})}};
 const w=await boot({[OLD_KEY]:JSON.stringify(old)},fakeFetch);const d=w.document;const S=w.LogSteps,L=w.LogFirst;
 const rows=L._state.ents.flatMap(e=>e.rows);
 ok(rows.some(r=>r.act===longAct),'정리표 ‘한 일’을 80자에서 자르지 않음',rows[0]?.act);
 d.querySelector('[data-sact="quick-auto"]').click();await tick();await tick();
 ok(sent&&sent.format==='text'&&sent.maxTokens===65536,'첫 화면 Gemini 요청: 글 형식·넉넉한 길이 한도',sent&&{format:sent.format,maxTokens:sent.maxTokens});
 const fl=[...S.planFields(),...S.evalFields()];
 ok(S.getVal(fl[0].key)==='복약 후 졸림을 줄이고 싶어 함.\n두 번째 줄임.','굵게 쓴 칸 이름(**[ ]**)도 알아보고 줄바꿈 유지',S.getVal(fl[0].key));
 ok(S.getVal(fl[1].key)==='졸림을 견디며 복약함.','끝에 쌍점이 붙은 칸 이름도 알아봄',S.getVal(fl[1].key));
 ok(S.getVal(fl[2].key)==='복약 점검표를 함께 확인함.','### 칸 이름도 알아봄');
 ok(!/프로그램이 넣지 않을 줄/.test(fl.map(f=>S.getVal(f.key)).join('\n')),'칸 이름이 아닌 [참고] 아래 줄은 칸에 섞지 않음');
 const msg=d.body.textContent;
 ok(/잘렸습니다/.test(msg),'답이 길이 한도에서 잘리면 알림');
 ok(/칸 이름 밖에 있던 줄 1개/.test(msg),'넣지 않은 줄 수 알림');
 // parseAnswer 직접
 {const F=[{key:'a',label:'회원 욕구'},{key:'b',label:'목표 1 장기목표'}];
  const p=S.parseAnswer('회원 욕구: 바로 쓴 문장임.\n[목표 1 장기 목표]\n장기 문장이다.',F);
  ok(p.a?.text==='바로 쓴 문장임.'&&p.b?.text==='장기 문장이다.','‘칸 이름: 내용’ 한 줄, 띄어쓰기가 다른 칸 이름도 읽음',p);
  const j=S.parseAnswer('{"회원 욕구":"x"}',F);ok(!j.a,'JSON 모양 답은 칸으로 읽지 않음(형식이 다르면 비어 있음으로 알림)')}
 // 강점 4개 → 최종 검토 알림
 S.setVal('strength','협조적임\n성실함\n꾸준함\n밝음');
 ok(S.issues().some(x=>/강점 4개/.test(x.text)),'강점이 3칸보다 많으면 최종 검토에서 알림');
 S.setVal('strength','협조적임\n성실함');
 // 빈 칸으로 만들어 두고 양식에 넣기
 for(const f of S.planFields())if(/^psycho|familyVoice|familyNeed|opinion/.test(f.key))S.setVal(f.key,'');
 S.setVal('familyVoice','');S.setVal('opinion','');S.setVal('eopinion','');S.setVal('overall','');
 S.goals().forEach(g=>{const ev={};}); // 요인 칸은 그대로
 const g0=S.goals()[0];if(g0){const e=S.getVal('e0.achMember');S.setVal('e0.achMember','')}
 L.goStep(7);d.querySelector('[data-sact="send"][data-which="both"]').click();
 const mo=JSON.parse(w.localStorage.getItem(OLD_KEY)).members[0];
 ok(mo.planArchive.length===5&&mo.planArchive[1].plan.goals[0].long==='보관 1'&&mo.planArchive[0].plan.goals[0].long==='옛 장기목표','양식에 넣기: 이전 계획서 보관 5판 유지(새 판을 앞에 쌓음)',mo.planArchive.map(a=>a.plan?.goals?.[0]?.long));
 ok(mo.evalArchive.length===4&&mo.evalArchive[0].evaluation.overall==='기존 종합평가임.','이전 평가서 보관도 쌓음',mo.evalArchive.length);
 ok(mo.plan.familyVoice==='“아들이 약을 잘 먹었으면 해요.”'&&mo.plan.familyNeed==='가족은 복약 유지를 바람.','첫 화면에서 빈 가족 칸은 양식의 기존 내용 유지');
 ok(mo.plan.psycho.filter(x=>/^▪ 기존/.test(x)).length>=7,'첫 화면에서 비어 있는 심리사회 칸은 기존 내용 유지',mo.plan.psycho);
 ok(mo.plan.opinion==='기존 종합의견임.'&&mo.evaluation.overall==='기존 종합평가임.','빈 종합의견·종합평가는 기존 내용 유지');
 const eg=mo.evaluation.goals[0];
 if(eg){const lines=eg.activity.split('\n');
  ok(lines.length>12,'평가서 세부활동을 12줄에서 자르지 않음',lines.length);
  ok(lines.every(l=>!/…$/.test(l))&&lines.some(l=>l.includes(longAct)),'세부활동 문장을 80자에서 자르지 않음',lines[0]);
  ok(eg.achMember==='','빈 달성 요인에 ‘해당사항 없음’을 지어 넣지 않음',eg.achMember)}
 else ok(false,'평가서 목표가 만들어짐');
 ok(/근거 상담기록: /.test(mo.plan.managerBasis)&&mo.plan.managerBasis.split(', ').length>10,'근거 상담기록 날짜를 10개에서 자르지 않음',mo.plan.managerBasis);
}

// ---------- 3·4. 양식 화면 ----------
async function classicPart(){
 const {boot:hboot}=require('./h.js');
 const t=hboot(ROOT,{});
 t.ev('aiFormatNotes=[]');
 ok(t.ev('memberFactor("- 확인 필요")').includes('확인 필요'),'회원 요인 ‘확인 필요’를 ‘해당사항 없음’으로 바꾸지 않음',t.ev('memberFactor("- 확인 필요")'));
 ok(t.ev('staffFactor("자료 확인 필요")').includes('확인 필요'),'직원 요인 ‘자료 확인 필요’도 그대로');
 ok(t.ev('memberFactor("")')==='해당사항 없음'&&t.ev('staffFactor("해당사항 없음.")')==='해당사항 없음','빈칸·해당사항 없음은 그대로 해당사항 없음');
 // 판정 낮추기 → 알림만
 const r0='▪ 6개월간 주 3회 이상 산책 참여\n- 산책에 주 1회 참여하여 성과목표 달성함.';
 const r1=t.ev(`enforceVerdicts(${JSON.stringify(r0)})`);
 ok(r1===r0,'AI 판정 ‘달성함’을 프로그램이 바꾸지 않음',r1);
 ok(t.ev('aiFormatNotes.some(x=>/부분 달성함.?일 수 있음|달성하지 못함.?일 수 있음/.test(x))'),'대신 완료 창 안내에 알림',t.ev('aiFormatNotes'));
 // 상담일지 사건으로 판정 낮추기 → 알림만, 방해 요인 자동 채움 없음
 t.ev(`(()=>{const m=member();m.notes=[{date:'2026-05-02',title:'산책',body:'산책 프로그램 참여를 거부함.',included:true},{date:'2026-05-09',title:'산책',body:'산책 프로그램 참여를 거부함.',included:true},{date:'2026-05-16',title:'산책',body:'산책 프로그램 참여를 거부함.',included:true}];})()`);
 t.ev('aiFormatNotes=[]');
 const g={goalId:'x',result:'▪ 6개월간 월 2회 이상 산책 프로그램 참여\n- 산책 프로그램에 꾸준히 참여하여 성과목표 달성함.',blockMember:'',blockStaff:'',achMember:'',achStaff:''};
 const out=JSON.parse(t.ev(`(()=>{const g=${JSON.stringify(g)};const inc=applyIncidents(g,{short:'산책 프로그램 월 2회 이상 참여'},member());fillBlockFactors(g,member(),inc);return JSON.stringify({g,n:aiFormatNotes})})()`));
 ok(out.g.result===g.result,'상담일지 사건이 있어도 판정 문장을 바꾸지 않음',out.g.result);
 ok(out.g.blockMember===''&&out.g.blockStaff==='','방해 요인을 프로그램이 지어 넣지 않음',out.g);
 ok(out.n.some(x=>/판정은 바꾸지 않았으니 확인/.test(x)),'사건 기록은 알림으로 보여 줌',out.n);
 // 근거 걸러내기로 다 빠진 요인
 const gf=t.ev(`groundFactor('- 다른 회원 ○○복지관 바리스타 교육에 참여함.',{keep:'',topic:'산책 프로그램'})`);
 ok(gf!=='해당사항 없음','요인 문장이 다 빠지면 ‘해당사항 없음’ 대신 확인 필요',gf);
 // 주치의편지 칸 한도
 const big='가'.repeat(5000);
 const dl=JSON.parse(t.ev(`JSON.stringify(DoctorLetter.applyDraft(DoctorLetter.empty(),{programs:${JSON.stringify(big)},sections:{mood:{status:${JSON.stringify(big)}}}}))`));
 ok(dl.programs.length===5000,'주치의편지 AI 초안을 1,800자에서 자르지 않음',dl.programs.length);
 ok(dl.sections.mood.status.length===5000,'주치의편지 영역 칸을 2,700자에서 자르지 않음',dl.sections.mood.status.length);
 // JSON 고치기 재요청: 앞 6,000자만 보내지 않음
 ok(!/String\(res\.text\|\|'\(빈 응답\)'\)\.slice\(0,6000\)/.test(fs.readFileSync(path.join(ROOT,'app.js'),'utf8')),'깨진 답을 고칠 때 답 전체를 보냄');
}

(async()=>{
 console.log('[1] Gemini 서버');await apiPart();
 console.log('[2] 첫 화면');await firstPart();
 console.log('[3] 양식 화면·주치의편지');await classicPart();
 console.log(`결과: 통과 ${pass} / 실패 ${fail}`);process.exit(fail?1:0);
})().catch(e=>{console.log('✗ 시험 중 오류: '+(e.stack||e));console.log(`결과: 통과 ${pass} / 실패 ${fail+1}`);process.exit(1)});
