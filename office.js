'use strict';
/* 「석이의 내맘대로 오피스」 — 실제 문서 생성 화면 (v1)
 *
 * 원본 툴(AI Office 시작 파일, © godseng.mom)의 팀 12개·스태프 32명 구성과
 * ‘대표 지시 → 진행 → 결재 → 결과물 창고’ 흐름을 그대로 이어받아, 화면만 있던 부분을
 * 이 사이트의 실제 엔진(api/auth.js 세션 인증 · pii-core.js 개인정보 가림 · api/generate.js)에 연결했습니다.
 *
 * 이 파일이 하는 일
 *  1) /api/status 로 서버 설정·기관 인증 상태를 확인하고, 인증 전에는 아무것도 만들지 않는다.
 *  2) 상담메모·지시문에서 개인정보를 가린 뒤(pii-core.js) /api/generate 로 문서 초안을 받는다.
 *  3) 결과를 결과물 창고에 쌓고, 그 자리에서 읽고 고치고, .md/.txt/.doc 로 내려받고,
 *     한글에 붙여넣을 수 있게 서식 있는 글(text/html + text/plain)로 복사한다.
 *  4) 상담일지에서 뽑힌 목표 후보는 결재 카드로 올리고, 승인하면 그 목표로 재활계획서를 쓴다.
 *
 * 원본에 있던 가짜 연동(Notion/Discord ‘껍데기 모드’), 장식용 AUTO START, 고정 결재 카드,
 * 고정 결과물 2행은 넣지 않았습니다. 화면에 보이는 상태는 모두 실제 상태입니다.
 */
(function(){
if(typeof window==='undefined')return;
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>Array.prototype.slice.call(r.querySelectorAll(s));
const str=v=>typeof v==='string'?v:(v==null?'':String(v));
const clean=v=>str(v).trim();
const esc=v=>str(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

const KEY='rehab_office_v1';
const NOTE_MAX=16000;      // claudeversion의 과거 문서 본문 한도와 같은 값
const DOC_MAX=40;          // 창고에 남기는 문서 수
const FEED_MAX=40;

/* ---------------- 1. 오피스 구성 (원본 그대로) ---------------- */
const DEPTS=[
 {id:'research',name:'상담메모팀',short:'memo.inbox',icon:'📝',task:'두서없는 상담 메모 모으기',doc:'memo'},
 {id:'brand',name:'약국이 복약관찰팀',short:'yakkuk.lab',icon:'💊',task:'회원 복용약 성분·부작용 관찰',doc:null,why:'의약품 공공데이터가 연결되어 있지 않아 성분·부작용을 지어내지 않습니다. 관찰한 내용을 메모에 적어 주시면 정리만 합니다.'},
 {id:'strategy1',name:'상담일지팀',short:'counsel.log',icon:'🗂️',task:'메모 → 상담일지 6항목 초안',doc:'log'},
 {id:'qa',name:'기록 검수팀',short:'record.check',icon:'🛡️',task:'문체·개인정보·근거 검수',doc:'check'},
 {id:'strategy2',name:'재활계획서팀',short:'rehab.plan',icon:'📑',task:'승인된 목표로 재활계획서 작성',doc:'plan'},
 {id:'reels',name:'평가서팀',short:'eval.report',icon:'📊',task:'분기 평가서 초안',doc:'eval'},
 {id:'carousel',name:'프로그램 기획팀',short:'program.room',icon:'🧩',task:'목표에 맞춘 재활 프로그램 활동지',doc:'program'},
 {id:'partner',name:'가족·기관 연계팀',short:'link.desk',icon:'🤝',task:'보호자·병원 연락 기록 정리 · 주치의편지 초안',doc:'letter'},
 {id:'finance',name:'행정·서류팀',short:'admin.doc',icon:'🗃️',task:'시설 행정 서류·통계 정리',doc:null,why:'행정 서류는 파일을 받은 뒤에 정리합니다. 이 화면은 회원 문서 초안만 만듭니다.'},
 {id:'review',name:'전문가 SNS팀',short:'sns.post',icon:'📣',task:'정신건강 뉴스 → 게시물 아이디어',doc:null,why:'회원 기록은 게시물에 쓰지 않습니다. 이 화면에서는 회원 문서만 다룹니다.'},
 {id:'ops',name:'자기계발팀',short:'study.club',icon:'📚',task:'영어·중국어 공부 주제 정리',doc:null,why:'공부 주제 정리는 이 화면의 일이 아닙니다. 회원 문서를 만들 때는 비서실과 함께 움직입니다.'},
 {id:'secretary',name:'비서실',short:'secretary.hq',icon:'📋',task:'전체 한줄보고·최종 브리핑',doc:null,why:''}
];
const DEPT=Object.fromEntries(DEPTS.map(d=>[d.id,d]));
/* 스태프 한 줄 = [이름, 직책, 캐릭터(이모지), 아바타 배경색]. 뒤의 두 칸은 「⚙️ 오피스 꾸미기」에서 바꿀 수 있습니다. */
const STAFF={
 research:[['박소담','상담메모 팀장','🐰','#e8f1f5'],['오태윤','메모 정리','🐻','#fdf9ee'],['하은채','행동 관찰 기록','🐱','#efedfa']],
 brand:[['오은솔','복약관찰 팀장','🦊','#fdece8'],['신재원','복용약 정리','🐼','#f1f3f5'],['임다혜','부작용 관찰','🐨','#e6f4ee']],
 strategy1:[['정하윤','상담일지 팀장','🦉','#e8f1f5'],['정유진','일지 초안','🐤','#fdf9ee'],['배시현','전문가 의견 문장','🐹','#f1f3f5']],
 qa:[['윤규아','기록 검수 팀장','🦁','#efedfa'],['강태오','근거 확인','🐯','#e8f1f5'],['문세라','문체 검수','🐸','#e6f4ee']],
 strategy2:[['서지안','재활계획서 팀장','🐧','#fdece8'],['조민서','목표 설정','🐮','#e8f1f5'],['백가온','개입 계획','🐷','#fdeef4']],
 reels:[['송리원','평가서 팀장','🦄','#efedfa'],['권지호','변화 기록','🐢','#e6f4ee'],['유세아','평가 문장','🐳','#e8f1f5']],
 carousel:[['이가림','프로그램 기획 팀장','🐙','#fdf9ee'],['남주하','활동지 제작','🦋','#fdeef4'],['표하늘','일상생활 훈련','🌻','#eef7e3']],
 partner:[['정파랑','연계 팀장','🐶','#e8f1f5'],['구예성','보호자 소통','🐷','#fdece8']],
 finance:[['오재민','행정 팀장','🐔','#f1f3f5'],['심우진','통계·서류','🦝','#f1f3f5']],
 review:[['강성아','SNS 팀장','🐦','#eef7e3'],['마지훈','뉴스 수집','🐧','#e8f1f5'],['여름','게시물 아이디어','🌸','#fdeef4']],
 ops:[['안도현','자기계발 팀장','🐵','#fdf9ee'],['천유나','중국어 대화 준비','🐼','#efedfa']],
 secretary:[['이다정','비서실장','🎀','#fdeef4'],['홍보람','브리핑 정리','🐿️','#e6f4ee']]
};

/* ---------------- 2. 문서 종류 ---------------- */
const DOC_TYPES={
 memo:{name:'상담메모 정리',icon:'📝',team:'research',maxTokens:6000,
  guide:'날짜별 사실 → 회원이 한 말 → 직원이 한 일 → 결정할 것 순서로 정리합니다. 해석·진단을 넣지 않습니다.',sections:'자료 확인, 날짜별 정리, 회원이 한 말, 직원이 한 일, 결정할 것'},
 log:{name:'상담일지',icon:'🗂️',team:'strategy1',maxTokens:12000,
  guide:'기관 상담일지 6항목(상담일시·목적 / 회원 상태 / 상담 내용 / 직원 개입 / 평가·변화 / 향후 계획)으로 씁니다. 사실과 관찰만 쓰고, 회원의 말은 따옴표로 남깁니다.',sections:'상담일시·목적, 회원 상태(주관적 호소), 상담 내용, 직원 개입, 평가·변화, 향후 계획'},
 plan:{name:'재활계획서',icon:'📑',team:'strategy2',maxTokens:24000,
  guide:'회원 기본정보 / 강점·약점 / 욕구 / 장기목표 / 단기목표(누가·무엇을·얼마나 자주) / 개입·서비스 계획 / 평가 방법 순서로 씁니다. 목표는 숫자로 확인할 수 있게 씁니다.',sections:'회원 기본정보, 강점·약점, 욕구, 장기목표, 단기목표, 개입·서비스 계획, 평가 방법'},
 eval:{name:'재활평가서',icon:'📊',team:'reels',maxTokens:24000,
  guide:'평가 기간 / 목표별 수행 정도 / 변화 / 미달성 목표와 사유 / 종합 평가 / 차기 계획 순서로 씁니다. 자료에 없는 성과를 만들지 않고, 변화가 작아도 근거와 함께 씁니다.',sections:'평가 기간, 목표별 수행 정도, 변화, 미달성 목표와 사유, 종합 평가, 차기 계획'},
 letter:{name:'주치의편지',icon:'✉️',team:'partner',maxTokens:12000,
  guide:'시설에서 지내는 회원의 경과를 주치의께 알리는 편지입니다. 최근 경과 / 현재 상태 / 시설에서의 활동 / 협조 요청 순서로, 정중한 서신 문체로 씁니다.',sections:'최근 경과, 현재 상태, 시설에서의 활동, 협조 요청'},
 program:{name:'프로그램 활동지',icon:'🧩',team:'carousel',maxTokens:8000,
  guide:'회원 기능 수준에 맞춰 쉽고 짧은 활동으로 짭니다. 활동 목표 / 준비물 / 진행 순서 / 예상 시간 / 유의점 순서로 씁니다.',sections:'활동 목표, 준비물, 진행 순서, 예상 시간, 유의점'},
 check:{name:'기록 검수',icon:'🛡️',team:'qa',maxTokens:6000,
  guide:'문서를 새로 쓰지 않습니다. 자료에서 ① 문체가 ~함/~임으로 끝나지 않는 문장 ② 근거(관찰한 행동)가 없는 판단 ③ 실명·연락처 같은 개인정보 ④ 빠진 항목을 찾아 고칠 곳만 알려 줍니다.',sections:'문체, 근거 없는 문장, 개인정보, 빠진 항목, 고칠 곳'}
};
const TYPE_IDS=Object.keys(DOC_TYPES);

/* ---------------- 2-1. 꾸미기(오피스 이름·팀·직원 캐릭터) 기본값 ----------------
   사용자가 화면에서 바꾼 값은 이 브라우저(localStorage)에만 저장하고,
   기본값은 지우지 않고 그대로 남겨 「기본값으로 초기화」가 언제나 되돌아갈 수 있게 합니다. */
const CUSTOM_KEY='rehab_office_custom_v1';
const OFFICE_DEFAULT={
 title:'석이의 내맘대로 오피스',
 tag:'naemam_office.exe',
 subtitle:'상담메모 → 상담일지 → 결재 → 계획서·평가서·편지 · 실제 AI가 쓰고, 대표님이 결정합니다',
 org:''
};
const GUIDE_DEFAULT='이렇게 지시해 주세요 — 「상담일지 초안 써 줘」 · 「재활계획서」 · 「재활평가서」 · 「주치의편지」 · 「프로그램 활동지」 · 「기록 검수」 · 「현황 보고」. 상담메모를 넣고 지시하면 바로 문서로 만듭니다.';
const DEPT_BASE=DEPTS.map(d=>({id:d.id,name:d.name,short:d.short,icon:d.icon,task:d.task}));
const STAFF_BASE={};
Object.keys(STAFF).forEach(id=>{STAFF_BASE[id]=STAFF[id].map(r=>({name:r[0],role:r[1],emoji:r[2]||'',color:r[3]||''}))});
const AVATAR_COLORS=[['하늘','#e8f1f5'],['민트','#e6f4ee'],['크림','#fdf9ee'],['살구','#fdece8'],['라벤더','#efedfa'],['회색','#f1f3f5'],['연두','#eef7e3'],['분홍','#fdeef4']];
const EMOJI_PRESETS=['🙂','😀','🐰','🐻','🐱','🐶','🦊','🐼','🐨','🦁','🐯','🐹','🦉','🐧','🐤','🐸','🐵','🦄','🐮','🐷','🐔','🐙','🦋','🐢','🐳','🐿️','🌸','🌻','🌱','🍀','⭐','✨','🎀','💼','📚','🧩','🎨','🎵','☕','🧸','🚀','💡'];
function isHex(v){return /^#[0-9a-fA-F]{6}$/.test(clean(v))}
function clip(v,n){return clean(v).slice(0,n)}
function emojiClip(v){return Array.from(clean(v)).slice(0,3).join('')}
function defaultCustom(){
 const c={v:1,office:{title:OFFICE_DEFAULT.title,tag:OFFICE_DEFAULT.tag,subtitle:OFFICE_DEFAULT.subtitle,org:OFFICE_DEFAULT.org},teams:{},staff:{},quick:{},guide:GUIDE_DEFAULT};
 DEPT_BASE.forEach(d=>{c.teams[d.id]={icon:d.icon,name:d.name,short:d.short,task:d.task}});
 Object.keys(STAFF_BASE).forEach(id=>{c.staff[id]=STAFF_BASE[id].map(s=>({name:s.name,role:s.role,emoji:s.emoji,color:s.color}))});
 TYPE_IDS.forEach(t=>{c.quick[t]=DOC_TYPES[t].name});
 return c;
}
function normCustom(raw){
 const base=defaultCustom();
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return base;
 const o=(raw.office&&typeof raw.office==='object')?raw.office:{};
 base.office.title=clip(o.title,60)||base.office.title;
 base.office.tag=clip(o.tag,24)||base.office.tag;
 base.office.subtitle=clip(o.subtitle,160)||base.office.subtitle;
 base.office.org=clip(o.org,40);
 const teams=(raw.teams&&typeof raw.teams==='object')?raw.teams:{};
 DEPT_BASE.forEach(d=>{const t=teams[d.id];if(!t||typeof t!=='object')return;const c=base.teams[d.id];
  c.icon=emojiClip(t.icon)||c.icon;c.name=clip(t.name,20)||c.name;c.short=clip(t.short,24)||c.short;c.task=clip(t.task,60)||c.task});
 const staff=(raw.staff&&typeof raw.staff==='object')?raw.staff:{};
 Object.keys(STAFF_BASE).forEach(id=>{const list=staff[id];if(!Array.isArray(list))return;
  base.staff[id]=base.staff[id].map((s,i)=>{const r=list[i];if(!r||typeof r!=='object')return s;
   return {name:clip(r.name,16)||s.name,role:clip(r.role,24)||s.role,emoji:emojiClip(r.emoji),color:isHex(r.color)?clean(r.color):''}})});
 const quick=(raw.quick&&typeof raw.quick==='object')?raw.quick:{};
 TYPE_IDS.forEach(t=>{if(typeof quick[t]==='string'&&clean(quick[t]))base.quick[t]=clip(quick[t],24)});
 if(typeof raw.guide==='string'&&clean(raw.guide))base.guide=clip(raw.guide,400);
 return base;
}
function loadCustom(){
 let raw=null;
 try{raw=JSON.parse(localStorage.getItem(CUSTOM_KEY)||'null')}catch{}
 state.custom=normCustom(raw);
}
function saveCustom(){
 try{localStorage.setItem(CUSTOM_KEY,JSON.stringify(state.custom))}catch{}
}
function officeLabel(){
 const o=(state.custom&&state.custom.office)||OFFICE_DEFAULT;
 return o.org?(o.org+' · '+o.title):o.title;
}
function quickLabel(t){const q=state.custom&&state.custom.quick;return (q&&q[t])||DOC_TYPES[t].name}
/* 바꾼 값을 화면과 팀·직원 목록에 그대로 앉힌다(기본 배열을 덮어쓰되 DEPT_BASE·STAFF_BASE는 그대로 둔다). */
function applyCustom(){
 const c=state.custom||defaultCustom();
 const o=c.office||OFFICE_DEFAULT;
 const h=$('#ofOfficeTitle');if(h)h.textContent=o.title||OFFICE_DEFAULT.title;
 const tag=$('#ofOfficeTag');if(tag)tag.textContent=o.tag||'';
 const sub=$('#ofOfficeSub');if(sub)sub.textContent=o.subtitle||OFFICE_DEFAULT.subtitle;
 const org=$('#ofOfficeOrg');if(org){org.textContent=o.org||'';org.hidden=!o.org}
 try{document.title=officeLabel()}catch{}
 DEPTS.forEach(d=>{const t=c.teams&&c.teams[d.id];if(!t)return;
  const b=DEPT_BASE.find(x=>x.id===d.id)||d;
  d.icon=t.icon||b.icon;d.name=t.name||b.name;d.short=t.short||b.short;d.task=t.task||b.task});
 Object.keys(STAFF).forEach(id=>{const list=c.staff&&c.staff[id];if(!list)return;
  STAFF[id].forEach((row,i)=>{const s=list[i];if(!s)return;const b=(STAFF_BASE[id]||[])[i]||{};
   row[0]=s.name||b.name||'';row[1]=s.role||b.role||'';row[2]=s.emoji;row[3]=s.color})});
 quickButtons();
}

/* ---------------- 3. 상태 ---------------- */
const state={
 tab:'office',
 gate:{checked:false,configured:null,authed:false,offline:false},
 member:'',global:'',note:'',command:'',
 feed:[],approvals:[],docs:[],
 selectedTeam:'',
 busy:false,busyText:'',
 preview:null,
 custom:null,
 notice:null
};
function nowIso(){return new Date().toISOString()}
function dateKst(v){const d=new Date(v||Date.now());if(!Number.isFinite(d.getTime()))return '';const p=n=>String(n).padStart(2,'0');return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())}
function timeKst(v){const d=new Date(v||Date.now());if(!Number.isFinite(d.getTime()))return '';const p=n=>String(n).padStart(2,'0');return p(d.getHours())+':'+p(d.getMinutes())}
function sameDay(a,b){return dateKst(a)===dateKst(b)}

/* ---------------- 4. 저장(이 브라우저에만) ---------------- */
function load(){
 try{
  const raw=JSON.parse(localStorage.getItem(KEY)||'null');
  if(!raw||typeof raw!=='object')return;
  state.member=str(raw.member).slice(0,40);
  state.global=str(raw.global).slice(0,2000);
  state.note=str(raw.note).slice(0,NOTE_MAX);
  state.docs=(Array.isArray(raw.docs)?raw.docs:[]).filter(d=>d&&typeof d==='object'&&DOC_TYPES[d.type]).map(normDoc).filter(Boolean).slice(0,DOC_MAX);
  state.approvals=(Array.isArray(raw.approvals)?raw.approvals:[]).filter(a=>a&&typeof a==='object'&&Array.isArray(a.goals)).slice(0,30);
  state.feed=(Array.isArray(raw.feed)?raw.feed:[]).filter(f=>f&&typeof f==='object').slice(-FEED_MAX);
 }catch{}
}
let saveTimer=0;
function save(){
 clearTimeout(saveTimer);
 saveTimer=setTimeout(()=>{
  try{localStorage.setItem(KEY,JSON.stringify({v:1,member:state.member,global:state.global,note:state.note,
   docs:state.docs.slice(0,DOC_MAX),approvals:state.approvals.slice(0,30),feed:state.feed.slice(-FEED_MAX)}))}catch{}
 },300);
}
function normDoc(d){
 const t=DOC_TYPES[d.type];if(!t)return null;
 const sections=(Array.isArray(d.sections)?d.sections:[]).map(s=>({heading:clean(s&&s.heading)||'내용',body:str(s&&s.body)})).filter(s=>s.heading||s.body);
 return {id:str(d.id)||('d'+Math.random().toString(36).slice(2,9)),type:d.type,team:d.team||t.team,icon:d.icon||t.icon,
  title:clean(d.title)||(t.name+' 초안'),summary:str(d.summary),sections,
  warnings:(Array.isArray(d.warnings)?d.warnings:[]).map(clean).filter(Boolean),
  member:str(d.member).slice(0,40),at:str(d.at)||nowIso(),
  goals:(Array.isArray(d.goals)?d.goals:[]).map(clean).filter(Boolean).slice(0,4),
  model:str(d.model),edited:!!d.edited,status:['draft','ok','no'].includes(d.status)?d.status:'draft'};
}

/* ---------------- 5. 개인정보 가림 (pii-core.js) ---------------- */
function piiCore(){return (typeof window.PiiCore!=='undefined'&&window.PiiCore)?window.PiiCore:null}
function setPiiContext(){const p=piiCore();if(!p)return;try{p.setContext({piiNames:state.global},state.global)}catch{}}
function maskText(t){const p=piiCore();if(!p)return str(t);try{return p.mask(str(t),state.member)}catch{return str(t)}}
function unmaskText(t){const p=piiCore();if(!p)return str(t);try{return p.unmask(str(t))}catch{return str(t)}}

/* ---------------- 6. 서버 호출 ---------------- */
function serverFetch(path,opts){
 const o=opts||{};
 return fetch(path,Object.assign({credentials:'same-origin',cache:'no-store'},o));
}
async function readJson(r){try{return await r.json()}catch{return null}}
function errText(e){
 const code=str(e&&e.code),status=Number(e&&e.status)||0;
 if(status===401)return '기관 접속 인증이 필요합니다. 접속 코드를 다시 넣어 주세요.';
 if(status===429)return str(e&&e.message)||'AI 요청이 너무 많습니다. 잠시 뒤 다시 시도해 주세요.';
 if(status===503)return 'AI 서버 설정이 끝나지 않았습니다. 기관 관리자에게 물어봐 주세요.';
 return str(e&&e.message)||'AI 요청을 마치지 못했습니다.';
}
async function callGenerate(system,prompt,maxTokens){
 const ctrl=new AbortController();
 const timer=setTimeout(()=>{try{ctrl.abort()}catch{}},300000);
 let r;
 try{
  r=await serverFetch('/api/generate',{method:'POST',signal:ctrl.signal,
   headers:{'content-type':'application/json','x-requested-with':'rehab-app'},
   body:JSON.stringify({system:str(system).slice(0,4000),prompt:str(prompt).slice(0,600000),maxTokens})});
 }catch(e){
  const err=new Error(ctrl.signal.aborted?'AI 응답 시간이 너무 깁니다. 잠시 뒤 다시 시도해 주세요.':'AI 서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.');
  err.status=0;throw err;
 }finally{clearTimeout(timer)}
 const d=await readJson(r);
 if(!r.ok){
  const err=new Error(str(d&&d.error&&d.error.message)||('AI 서버 응답 '+r.status));
  err.status=r.status;err.code=str(d&&d.error&&d.error.code);throw err;
 }
 return {text:str(d&&d.text),truncated:!!(d&&d.truncated),model:str(d&&d.model),usage:d&&d.usage};
}

/* ---------------- 7. 지시 → 문서 종류 고르기 ---------------- */
const ROUTES=[
 [/주치의|편지|병원\s*연락/,'letter'],
 [/재활\s*계획|계획서|목표\s*수정/,'plan'],
 [/재활\s*평가|평가서|분기\s*평가/,'eval'],
 [/활동지|프로그램/,'program'],
 [/검수|검토|점검/,'check'],
 [/상담\s*일지|일지/,'log'],
 [/메모\s*정리|상담\s*메모|메모/,'memo']
];
const BRIEF_RE=/현황|보고|브리핑|상황/;
function pickType(text){
 const t=clean(text);
 if(!t)return '';
 for(const [re,type] of ROUTES)if(re.test(t))return type;
 return '';
}
function isBrief(text){return BRIEF_RE.test(clean(text))&&!pickType(text)}

/* ---------------- 8. 요청문 만들기 ---------------- */
const RULES=[
 '한국어로 씁니다. 실무 서식 문체(~함/~임)로 개조식으로 씁니다.',
 '[자료]에 없는 사실·날짜·수치·진단·약 이름을 만들지 않습니다. 확인되지 않은 곳은 반드시 [확인 필요]라고 적습니다.',
 '회원은 [자료]에 적힌 표기(가명A 등)를 그대로 부릅니다. 새 이름을 만들지 않습니다.',
 '진단·처방·약물 용량은 쓰지 않습니다.',
 '회원의 존엄을 지키는 표현을 씁니다. 낙인·비하 표현을 쓰지 않습니다.',
 '답은 아래 JSON 객체 하나만 보냅니다. 설명·머리말·코드 표시를 붙이지 않습니다.',
 '{"title":"문서 제목","summary":"한 줄 요약","sections":[{"heading":"항목 이름","body":"내용"}],"goalCandidates":["재활목표 후보 문장"],"warnings":["확인할 점"]}'
].join('\n');

function buildRequest(type,cmd,note,goals){
 const dt=DOC_TYPES[type];
 // 보내기 직전, 한 곳에서만 개인정보를 가린다(담당자가 적은 이름 → 가명A, 연락처 → [연락처] …).
 const target=maskText(clean(state.member))||'미지정';
 const cmdM=maskText(clean(cmd));
 const noteM=maskText(str(note));
 const goalsM=(Array.isArray(goals)?goals:[]).map(g=>maskText(clean(g))).filter(Boolean);
 const system=[
  '당신은 정신재활시설의 '+dt.name+' 담당자입니다. 주어진 자료만 근거로 문서 초안을 씁니다.',
  '문서 지침: '+dt.guide,
  '항목: '+dt.sections+' — 이 항목을 heading 으로 하나씩 씁니다.',
  (type==='plan'||type==='eval')?'goalCandidates 에는 goal 설정에 쓸 수 있는 측정 가능한 목표 문장을 1~3개 담습니다.':'goalCandidates 는 빈 배열로 둡니다.',
  RULES
 ].join('\n');
 const lines=['[대상] '+target];
 if(cmdM)lines.push('[지시] '+cmdM);
 if(goalsM.length){
  lines.push('[승인된 목표]');
  goalsM.forEach(g=>lines.push('- '+g));
  lines.push('이 승인된 목표만 계획서·평가서의 목표로 씁니다. 목표를 새로 만들지 않습니다.');
 }
 lines.push('[자료]');
 lines.push(noteM||'(자료 없음)');
 lines.push('[요청] 위 자료로 '+dt.name+' 초안을 '+dt.sections+' 항목으로 채워 JSON 하나로 답합니다.');
 return {system,prompt:lines.join('\n'),maxTokens:dt.maxTokens};
}

/* ---------------- 9. 답 읽기 ---------------- */
function parseAnswer(text,dt){
 let s=clean(text).replace(/^```(?:json)?\s*/i,'').replace(/```$/,'');
 let v=null;
 try{v=JSON.parse(s)}catch{const a=s.indexOf('{'),b=s.lastIndexOf('}');if(a>=0&&b>a){try{v=JSON.parse(s.slice(a,b+1))}catch{v=null}}}
 const sections=[];
 if(v&&Array.isArray(v.sections)){
  for(const x of v.sections){
   if(!x)continue;
   const heading=clean(x.heading)||clean(x.name)||'내용';
   const body=str(typeof x.body==='string'?x.body:(x.content!=null?x.content:''));
   if(clean(body)||heading!=='내용')sections.push({heading,body:body.trim()});
  }
 }
 if(!sections.length&&clean(s))sections.push({heading:dt.name+' 초안',body:clean(s)});
 const goals=(v&&Array.isArray(v.goalCandidates)?v.goalCandidates:[]).map(x=>clean(typeof x==='string'?x:(x&&x.text))).filter(x=>x&&x.length>=4).slice(0,4);
 const warnings=(v&&Array.isArray(v.warnings)?v.warnings:[]).map(x=>clean(typeof x==='string'?x:(x&&x.message))).filter(Boolean).slice(0,8);
 return {title:clean(v&&v.title),summary:clean(v&&v.summary),sections,goals,warnings};
}

/* ---------------- 10. 피드·결재·문서 ---------------- */
function pushFeed(who,name,text){
 state.feed.push({who,name:str(name),text:str(text),at:nowIso()});
 if(state.feed.length>FEED_MAX)state.feed=state.feed.slice(-FEED_MAX);
}
function teamLead(teamId){const list=STAFF[teamId]||[];return list.length?list[0][0]:'비서실'}
function deptName(id){return (DEPT[id]&&DEPT[id].name)||'오피스'}
function statusLabel(s){return s==='ok'?'승인 완료':s==='no'?'반려':'초안'}
function makeDoc(type,parsed,extra){
 const dt=DOC_TYPES[type];
 const d={id:'d'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),type,team:dt.team,icon:dt.icon,
  title:unmaskText(parsed.title)||(dt.name+' 초안'),summary:unmaskText(parsed.summary),
  sections:parsed.sections.map(s=>({heading:unmaskText(s.heading),body:unmaskText(s.body)})),
  warnings:parsed.warnings.map(unmaskText),member:state.member,at:nowIso(),
  goals:parsed.goals.map(unmaskText),
  model:str(extra&&extra.model),edited:false,status:'draft'};
 return normDoc(d);
}
function pushApproval(doc){
 if(!doc.goals||!doc.goals.length)return null;
 const ap={id:'a'+Date.now().toString(36)+Math.random().toString(36).slice(2,6),
  title:'재활목표 수정안 — '+(clean(state.member)||'회원'),
  goals:doc.goals.slice(0,4),docId:doc.id,status:'pending',at:nowIso()};
 state.approvals.unshift(ap);
 return ap;
}
function findDoc(id){return state.docs.find(d=>d.id===id)||null}
function findAp(id){return state.approvals.find(a=>a.id===id)||null}

/* ---------------- 11. 실행 ---------------- */
function setBusy(on,text){
 state.busy=!!on;state.busyText=text||'';
 const el=$('#ofBusy');
 if(el)el.textContent=state.busy?('⏳ '+state.busyText):'';
 paint();
}
async function runJob(type,opts){
 const o=opts||{};
 if(!DOC_TYPES[type])return;
 if(state.busy){notify('이미 문서를 만들고 있어요. 끝나면 이어서 하겠습니다.','warn');return}
 if(!state.gate.authed){
  if(state.gate.configured===false)notify('AI 서버 설정이 아직 끝나지 않았습니다. 기관 관리자에게 GEMINI_API_KEY·APP_ACCESS_CODE·APP_SESSION_SECRET 설정을 요청해 주세요.','err');
  else notify('기관 접속 코드를 먼저 넣어 주세요.','err');
  return;
 }
 // pii-core.js를 못 불러왔으면 가린 글을 만들 수 없다. 이름이 그대로 AI로 나가지 않게 아예 만들지 않는다.
 if(!piiCore()){
  const msg='개인정보를 가리는 부품(pii-core.js)을 불러오지 못해 문서를 만들지 않았습니다. 페이지를 새로 고침한 뒤 다시 시도해 주세요.';
  pushFeed('err','비서실',msg);notify(msg,'err');paint();return;
 }
 if(!opts)syncInputs();
 const dt=DOC_TYPES[type];
 const cmd=clean(o.cmd!=null?o.cmd:state.command)||(dt.name+' 초안을 써 줘');
 const note=str(o.note!=null?o.note:state.note);
 const goals=(Array.isArray(o.goals)?o.goals:[]).map(clean).filter(Boolean);
 if(!clean(note)&&!goals.length){
  pushFeed('system','비서실','자료가 비어 있어요. 상담메모나 지시 자료를 먼저 넣어 주세요. (자료 없이 문서를 쓰면 지어낸 문장이 됩니다.)');
  paint();return;
 }
 pushFeed('ceo','대표',cmd);
 pushFeed('team',teamLead(dt.team),dt.name+' 초안을 만들겠습니다. 자료에서 이름·연락처·주소는 가린 뒤 AI로 보냅니다.');
 setBusy(true,deptName(dt.team)+' · '+dt.name+' 쓰는 중…');
 const t0=Date.now();
 try{
  const req=buildRequest(type,cmd,note,goals);
  const r=await callGenerate(req.system,req.prompt,req.maxTokens);
  const doc=makeDoc(type,parseAnswer(r.text,dt),{model:r.model});
  if(r.truncated)doc.warnings.push('답이 길이 한도에 걸려 일부가 잘렸습니다. 항목을 나눠 다시 만들어 주세요.');
  state.docs.unshift(doc);
  if(state.docs.length>DOC_MAX)state.docs=state.docs.slice(0,DOC_MAX);
  const sec=((Date.now()-t0)/1000).toFixed(1);
  pushFeed('team',teamLead(dt.team),deptName(dt.team)+': '+dt.name+' 초안을 만들었어요. ('+sec+'초 · 항목 '+doc.sections.length+'개) 결과물 창고에서 바로 읽고 고칠 수 있습니다.');
  if(type==='log'){
   const ap=pushApproval(doc);
   if(ap)pushFeed('team','서지안','상담일지에서 재활목표 후보 '+ap.goals.length+'개를 뽑아 결재에 올렸습니다. 승인하시면 그 목표로 재활계획서를 씁니다.');
   else pushFeed('system','비서실','이 일지에는 결재에 올릴 목표 후보가 없었습니다. 상담일지에 회원의 희망이나 참여 변화를 조금 더 적어 주시면 목표로 뽑아 드립니다.');
  }
  if(type==='plan')pushFeed('team','이다정','재활계획서 초안이 나왔습니다. 서명 전에 기관 서식과 맞는지 한 번 봐 주세요.');
  notify(dt.name+' 초안을 만들었습니다. 결과물 창고에서 열어 보세요.','ok');
 }catch(e){
  const msg=errText(e);
  if(Number(e&&e.status)===401){state.gate.authed=false}
  pushFeed('err',deptName(dt.team),msg);
  notify(msg,'err');
 }finally{
  setBusy(false,'');
  save();
 }
}

/* ---------------- 12. 현황 보고(서버 호출 없음) ---------------- */
function briefNow(){
 const today=state.docs.filter(d=>sameDay(d.at));
 const pending=state.approvals.filter(a=>a.status==='pending');
 const done=state.approvals.filter(a=>a.status==='approved');
 const lines=[];
 lines.push('대표님, 지금 상황 정리했습니다.');
 lines.push('· 오늘 만든 문서 '+today.length+'건 · 창고 전체 '+state.docs.length+'건');
 if(today.length)lines.push('· 오늘 문서: '+today.slice(0,4).map(d=>d.title).join(' / '));
 lines.push('· 결재 대기 '+pending.length+'건'+(pending.length?' — '+pending[0].title:''));
 if(done.length)lines.push('· 승인 완료 '+done.length+'건');
 if(state.busy)lines.push('· 지금 '+state.busyText);
 if(!today.length&&!pending.length)lines.push('· 아직 오늘 만든 문서가 없습니다. 상담메모를 넣고 지시해 주세요.');
 pushFeed('team','이다정',lines.join('\n'));
 paint();
}

/* ---------------- 13. 내려받기·복사 ---------------- */
function safeName(s){return clean(s).replace(/[\\/:*?"<>|\r\n]+/g,' ').replace(/\s+/g,' ').trim().slice(0,60)||'문서'}
function fileBase(doc){return safeName(doc.title)+'_'+dateKst(doc.at).replace(/-/g,'')}
function docMarkdown(doc){
 const out=['# '+doc.title,''];
 out.push('- 회원: '+(clean(doc.member)||'미지정'));
 out.push('- 작성일: '+dateKst(doc.at));
 out.push('- 담당: '+deptName(doc.team)+' · '+officeLabel());
 out.push('- 상태: '+statusLabel(doc.status));
 out.push('');
 if(doc.warnings.length)out.push('> 확인할 점: '+doc.warnings.join(' / '),'');
 for(const s of doc.sections)out.push('## '+s.heading,'',s.body,'');
 out.push('---','AI가 만든 초안입니다. 대표님 확인 전에는 확정 문서가 아닙니다.');
 return out.join('\n');
}
function docPlain(doc){
 const out=[doc.title,''];
 out.push('회원: '+(clean(doc.member)||'미지정')+'    작성일: '+dateKst(doc.at)+'    담당: '+deptName(doc.team));
 out.push('');
 for(const s of doc.sections){out.push('['+s.heading+']');out.push(s.body);out.push('')}
 if(doc.warnings.length){out.push('[확인할 점]');doc.warnings.forEach(w=>out.push('- '+w));out.push('')}
 return out.join('\n');
}
function docWordHtml(doc){
 const rows=doc.sections.map(s=>'<h2>'+esc(s.heading)+'</h2>'+str(s.body).split(/\n{2,}/).map(p=>'<p>'+esc(p).replace(/\n/g,'<br>')+'</p>').join('')).join('');
 const warn=doc.warnings.length?'<p class="warn"><b>확인할 점</b><br>'+doc.warnings.map(w=>'· '+esc(w)).join('<br>')+'</p>':'';
 return '<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>'+esc(doc.title)+'</title>'+
  '<style>body{font-family:"Malgun Gothic","Apple SD Gothic Neo",sans-serif;font-size:11pt;line-height:1.6;margin:20mm}h1{font-size:16pt;text-align:center}h2{font-size:12pt;margin:14pt 0 4pt}table{border-collapse:collapse;margin-bottom:12pt}td{border:1px solid #666;padding:4pt 6pt;font-size:10pt}p{margin:4pt 0}.warn{color:#8a4b12}</style></head><body>'+
  '<h1>'+esc(doc.title)+'</h1>'+
  '<table><tr><td>회원</td><td>'+esc(clean(doc.member)||'미지정')+'</td><td>작성일</td><td>'+esc(dateKst(doc.at))+'</td></tr>'+
  '<tr><td>담당</td><td colspan="3">'+esc(deptName(doc.team))+' · '+esc(officeLabel())+'</td></tr></table>'+
  rows+warn+'<p style="margin-top:16pt;color:#666">AI가 만든 초안입니다. 대표님 확인 전에는 확정 문서가 아닙니다.</p></body></html>';
}
function download(name,text,mime){
 try{
  const blob=new Blob([text],{type:mime});
  const url=URL.createObjectURL(blob);
  const a=document.createElement('a');
  a.href=url;a.download=name;a.rel='noopener';
  a.style.display='none';
  document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>{try{URL.revokeObjectURL(url)}catch{}},1500);
  return true;
 }catch(e){notify('파일을 만들지 못했습니다. 브라우저를 확인해 주세요.','err');return false}
}
function downloadDoc(doc,kind){
 if(!doc)return;
 if(kind==='md'){download(fileBase(doc)+'.md',docMarkdown(doc),'text/markdown;charset=utf-8');notify('.md 파일을 내려받았습니다.','ok')}
 else if(kind==='txt'){download(fileBase(doc)+'.txt',docPlain(doc),'text/plain;charset=utf-8');notify('.txt 파일을 내려받았습니다.','ok')}
 else if(kind==='doc'){download(fileBase(doc)+'.doc',docWordHtml(doc),'application/msword;charset=utf-8');notify('.doc 파일을 내려받았습니다. 워드·한글에서 열립니다.','ok')}
}
/* 한글 붙여넣기: 한글은 클립보드의 서식 있는 글(HTML)을 표·문단으로 살려 붙입니다.
   hwp-paste.js가 한글에서 복사한 글을 읽는 것과 같은 원리로, 내보낼 때는 반대로 HTML과 글을 함께 넣습니다. */
function docCopyHtml(doc){
 const body=doc.sections.map(s=>'<p><b>['+esc(s.heading)+']</b></p>'+str(s.body).split(/\n/).map(l=>'<p>'+esc(l)+'</p>').join('')).join('');
 return '<div>'+body+'</div>';
}
async function copyDoc(doc){
 if(!doc)return false;
 const plain=docPlain(doc);
 try{
  const nav=typeof navigator!=='undefined'?navigator:null;
  if(nav&&nav.clipboard&&typeof window.ClipboardItem==='function'){
   const item=new window.ClipboardItem({'text/plain':new Blob([plain],{type:'text/plain'}),'text/html':new Blob([docCopyHtml(doc)],{type:'text/html'})});
   await nav.clipboard.write([item]);
   notify('복사했습니다. 한글에서 붙여넣기(Ctrl+V)하면 항목이 살아서 들어갑니다.','ok');
   return true;
  }
  if(nav&&nav.clipboard&&nav.clipboard.writeText){
   await nav.clipboard.writeText(plain);
   notify('복사했습니다. 한글에서 붙여넣기(Ctrl+V) 하세요.','ok');
   return true;
  }
 }catch(e){}
 // 클립보드 권한이 없을 때: 화면의 글을 골라 복사하는 방식
 try{
  const ta=document.createElement('textarea');
  ta.value=plain;ta.setAttribute('readonly','readonly');
  ta.style.position='fixed';ta.style.left='-9999px';
  document.body.appendChild(ta);ta.select();
  const ok=document.execCommand&&document.execCommand('copy');
  ta.remove();
  notify(ok?'복사했습니다. 한글에서 붙여넣기(Ctrl+V) 하세요.':'복사하지 못했습니다. 미리보기에서 글을 직접 골라 복사해 주세요.',ok?'ok':'warn');
  return !!ok;
 }catch(e){notify('복사하지 못했습니다. 미리보기에서 글을 직접 골라 복사해 주세요.','warn');return false}
}

/* ---------------- 14. 화면 ---------------- */
function notify(text,kind){
 state.notice={text:str(text),kind:kind||'ok'};
 const el=$('#ofNotice');
 if(el){el.className='of-notice show '+(state.notice.kind);el.textContent=state.notice.text}
}
function clearNotice(){state.notice=null;const el=$('#ofNotice');if(el){el.className='of-notice';el.textContent=''}}
function statusOfTeam(id){
 const d=DEPT[id];if(!d)return {cls:'info',text:'안내'};
 if(state.busy&&d.doc&&DOC_TYPES[d.doc]&&state.busyText.indexOf(d.name)>=0)return {cls:'run',text:'작업 중'};
 const n=state.docs.filter(x=>x.team===id).length;
 if(n)return {cls:'doc',text:'완료 '+n};
 return d.doc?{cls:'doc',text:'문서 생성'}:{cls:'info',text:'안내'};
}
function personChips(teamId){
 const list=STAFF[teamId]||[];
 return list.map((r,i)=>{
  const name=str(r[0]),role=str(r[1]),emoji=str(r[2]),color=str(r[3]);
  const bg=isHex(color)?' style="background:'+esc(color)+'"':'';
  return '<span class="of-person'+(i===0?' lead':'')+'"'+bg+' data-act="edit-staff" data-team="'+esc(teamId)+'" data-index="'+i+'" title="'+esc(role)+' — 누르면 이 직원의 이름·캐릭터를 바꿉니다">'+
   (emoji?'<span class="of-av" aria-hidden="true">'+esc(emoji)+'</span>':'')+esc(name)+'</span>';
 }).join('');
}
function renderTeams(){
 const box=$('#ofTeams');if(!box)return;
 box.innerHTML=DEPTS.map(d=>{
  const st=statusOfTeam(d.id);
  const staff=personChips(d.id);
  const run=st.cls==='run'?'<span class="of-team-run"><span class="of-spin" aria-hidden="true"></span>'+esc(state.busyText||'작업 중')+'</span>':'';
  return '<button type="button" class="of-team" data-act="team" data-team="'+esc(d.id)+'" aria-pressed="'+(state.selectedTeam===d.id?'true':'false')+'" title="'+esc(d.name+' — '+d.task)+'">'+
   '<span class="of-team-top"><span class="of-ic" aria-hidden="true">'+esc(d.icon)+'</span><span class="of-team-name">'+esc(d.name)+'</span></span>'+
   '<span class="of-room">'+esc(d.short)+'</span>'+
   '<span class="of-task">'+esc(d.task)+'</span>'+
   '<span class="of-staff">'+staff+'</span>'+run+
   '<span class="of-badge '+st.cls+'">'+esc(st.text)+'</span></button>';
 }).join('');
 const c=$('#ofTeamCount');if(c)c.textContent=String(DEPTS.length);
}
function renderFeed(){
 const box=$('#ofFeed');if(!box)return;
 box.innerHTML=state.feed.slice(-FEED_MAX).map(f=>{
  const cls=f.who==='ceo'?'ceo':f.who==='system'?'system':f.who==='err'?'err':'team';
  return '<div class="of-msg '+cls+'"><span class="of-who">'+esc(f.name||'오피스')+'</span><span class="of-say">'+esc(f.text)+'<time>'+esc(timeKst(f.at))+'</time></span></div>';
 }).join('')||'<div class="of-empty">아직 보고가 없어요. 상담메모를 넣고 지시해 보세요.</div>';
 box.scrollTop=box.scrollHeight;
 const c=$('#ofFeedCount');if(c)c.textContent=String(state.feed.length);
}
function renderApprovals(){
 const box=$('#ofApprovals');if(!box)return;
 const list=state.approvals.slice(0,6);
 box.innerHTML=list.length?list.map(a=>{
  const done=a.status==='approved',rej=a.status==='rejected';
  return '<div class="of-approval'+(done?' done':'')+(rej?' rejected':'')+'">'+
   '<div class="of-ap-top"><b>'+esc(a.title)+'</b>'+(done?'<span class="of-state ok">승인 완료</span>':rej?'<span class="of-state no">반려</span>':'<span class="of-state wait">결재 대기</span>')+'</div>'+
   '<ol>'+a.goals.map(g=>'<li>'+esc(g)+'</li>').join('')+'</ol>'+
   '<p class="of-ap-note">'+esc(done?'승인하신 목표로 재활계획서를 씁니다.':rej?'반려했습니다. 상담일지를 고쳐 다시 올릴 수 있습니다.':'이 목표로 재활계획서를 쓸까요?')+'</p>'+
   '<div class="of-row">'+(done||rej?'':'<button type="button" class="of-btn primary small" data-act="approve" data-id="'+esc(a.id)+'">승인</button><button type="button" class="of-btn ghost small" data-act="reject" data-id="'+esc(a.id)+'">반려</button>')+'</div></div>';
 }).join(''):'<div class="of-empty">올라온 결재가 없어요. 상담일지를 만들면 목표 후보가 여기로 올라옵니다.</div>';
 const c=$('#ofApCount');if(c)c.textContent=String(state.approvals.filter(a=>a.status==='pending').length);
}
function renderDocs(){
 const box=$('#ofDocs');if(!box)return;
 box.innerHTML=state.docs.length?state.docs.map(d=>{
  return '<div class="of-doc">'+
   '<div class="of-doc-top"><span class="of-doc-ic" aria-hidden="true">'+esc(d.icon)+'</span>'+
   '<span class="of-doc-main"><strong>'+esc(d.title)+'</strong>'+
   '<span class="of-doc-meta">'+esc(deptName(d.team))+' · '+esc(dateKst(d.at))+' '+esc(timeKst(d.at))+' · 항목 '+d.sections.length+'개'+(d.edited?' · 고침':'')+'</span></span>'+
   '<span class="of-state '+d.status+'">'+esc(statusLabel(d.status))+'</span></div>'+
   '<div class="of-doc-btns">'+
   '<button type="button" class="of-btn small primary" data-act="open" data-id="'+esc(d.id)+'">열기·수정</button>'+
   '<button type="button" class="of-btn small ghost" data-act="dl" data-kind="md" data-id="'+esc(d.id)+'">.md</button>'+
   '<button type="button" class="of-btn small ghost" data-act="dl" data-kind="txt" data-id="'+esc(d.id)+'">.txt</button>'+
   '<button type="button" class="of-btn small ghost" data-act="dl" data-kind="doc" data-id="'+esc(d.id)+'">.doc</button>'+
   '<button type="button" class="of-btn small ghost" data-act="copy" data-id="'+esc(d.id)+'">한글 복사</button>'+
   '<button type="button" class="of-btn small danger" data-act="del" data-id="'+esc(d.id)+'">삭제</button>'+
   '</div></div>';
 }).join(''):'<div class="of-empty">아직 만든 문서가 없어요. 상담메모를 넣고 「지시」를 눌러 보세요.</div>';
 const c=$('#ofDocCount');if(c)c.textContent=String(state.docs.length);
}
function quickButtons(){
 const box=$('#ofQuick');if(!box)return;
 box.innerHTML=TYPE_IDS.map(t=>'<button type="button" data-act="quick" data-type="'+esc(t)+'" title="'+esc(DOC_TYPES[t].name)+'">'+esc(DOC_TYPES[t].icon+' '+quickLabel(t))+'</button>').join('');
}
function renderGate(){
 const gate=$('#ofGate'),office=$('#ofOffice'),dash=$('#ofDash'),todo=$('#ofTodo'),custom=$('#ofCustom');
 if(!gate)return;
 const g=state.gate;
 const open=g.configured===true&&g.authed;
 if(open){gate.hidden=true}else{gate.hidden=false}
 if(office)office.hidden=!(open&&state.tab==='office');
 if(dash)dash.hidden=!(open&&state.tab==='dash');
 if(todo)todo.hidden=!(open&&state.tab==='todo');
 if(custom)custom.hidden=!(open&&state.tab==='custom');
 if(open)return;
 const msg=$('#ofGateMsg'),code=$('#ofCode'),btn=gate.querySelector('[data-act="login"]');
 const title=$('#ofGateTitle'),desc=gate.querySelector('p');
 if(g.offline){
  if(title)title.textContent='서버에 연결하지 못했습니다';
  if(desc)desc.textContent='인터넷 연결과 사이트 주소(https://…)를 확인해 주세요. 내려받은 HTML 파일을 더블클릭해 열면 AI 기능은 작동하지 않습니다.';
  if(code)code.hidden=true;if(btn)btn.hidden=true;
  if(msg){msg.className='of-gate-msg err';msg.textContent=''}
  return;
 }
 if(code)code.hidden=false;if(btn)btn.hidden=false;
 if(g.configured===false){
  if(title)title.textContent='AI 서버 설정이 필요합니다';
  if(desc)desc.textContent='기관 관리자가 Vercel 환경변수 GEMINI_API_KEY · APP_ACCESS_CODE · APP_SESSION_SECRET 을 넣고 다시 배포해야 이 화면이 작동합니다.';
  if(btn)btn.disabled=true;
  if(msg&&!msg.textContent){msg.className='of-gate-msg err';msg.textContent='설정 전에는 문서를 만들 수 없습니다.'}
  return;
 }
 if(btn)btn.disabled=false;
 if(title)title.textContent='기관 접속 확인';
 if(desc)desc.textContent='이 화면은 회원 기록을 다룹니다. 기관 관리자가 정한 접속 코드를 넣어야 열립니다. AI 회사 API 키가 아닙니다.';
}
function renderDash(){
 const el=$('#ofDash');if(!el)return;
 const today=state.docs.filter(d=>sameDay(d.at));
 const pending=state.approvals.filter(a=>a.status==='pending');
 const warn=state.docs.filter(d=>d.warnings.length);
 const rows=DEPTS.map(d=>{
  const n=state.docs.filter(x=>x.team===d.id).length;
  const staff=(STAFF[d.id]||[]).length;
  const role=d.doc?('문서 생성 · '+DOC_TYPES[d.doc].name):(d.id==='secretary'?'현황 보고':'안내 전용');
  return '<tr><td>'+esc(d.icon+' '+d.name)+'</td><td>'+esc(teamLead(d.id))+'</td><td>'+staff+'명</td><td>'+esc(role)+'</td><td>'+n+'건</td></tr>';
 }).join('');
 const conn=(label,value,note)=>'<dt>'+esc(label)+'</dt><dd>'+esc(value)+(note?' <span class="of-footnote">'+esc(note)+'</span>':'')+'</dd>';
 el.innerHTML=
  '<div class="of-stats">'+
   '<div class="of-stat"><span>창고 문서</span><strong>'+state.docs.length+'</strong></div>'+
   '<div class="of-stat"><span>오늘 만든 문서</span><strong>'+today.length+'</strong></div>'+
   '<div class="of-stat"><span>결재 대기</span><strong>'+pending.length+'</strong></div>'+
   '<div class="of-stat"><span>확인할 점 있는 문서</span><strong>'+warn.length+'</strong></div>'+
  '</div>'+
  '<div class="of-panel"><h2>🔌 연결 상태 (실제)</h2><dl class="of-kv">'+
   conn('AI 서버',state.gate.configured?'설정됨':'설정 안 됨',state.gate.configured?'':'기관 관리자 환경변수 필요')+
   conn('기관 접속',state.gate.authed?'인증됨':'인증 전','세션 쿠키 8시간')+
   conn('문서 저장',state.docs.length+'건 · 이 브라우저에만','서버에 올리지 않습니다')+
   conn('외부 전송','없음','Notion·Discord 같은 외부 전송은 연결되어 있지 않습니다')+
   conn('자동 실행','없음','정해진 시각에 혼자 시작하지 않습니다. 대표님이 지시할 때 작동합니다')+
  '</dl><p class="of-footnote">만든 문서와 결재 기록은 이 브라우저에만 저장됩니다. 다른 사람과 함께 쓰는 컴퓨터라면 아래 「모두 지우기」로 지워 주세요.</p>'+
   '<div class="of-row"><button type="button" class="of-btn danger small" data-act="clear-all">이 브라우저의 오피스 자료 모두 지우기</button></div>'+
   '<p class="of-footnote">내보내기는 결과물 창고의 .md · .txt · .doc 내려받기와 한글 붙여넣기 복사입니다. .hwpx 서식 채우기는 아직 넣지 않았습니다 — 한글에서 .doc을 열거나 붙여넣기 복사를 쓰세요.</p></div>'+
  '<div class="of-panel" style="margin-top:12px"><h2>👥 팀 12개 · 스태프 32명</h2>'+
   '<div style="overflow-x:auto"><table class="of-table"><thead><tr><th>팀</th><th>팀장</th><th>인원</th><th>이 화면에서 하는 일</th><th>만든 문서</th></tr></thead><tbody>'+rows+'</tbody></table></div></div>';
}
function renderTodo(){
 const el=$('#ofTodo');if(!el)return;
 const pending=state.approvals.filter(a=>a.status==='pending');
 const warn=state.docs.filter(d=>d.warnings.length).slice(0,8);
 const drafts=state.docs.filter(d=>d.status==='draft'&&!d.edited).slice(0,6);
 el.innerHTML=
  '<div class="of-panel"><h2>🗳️ 결재할 일 <span class="of-count">'+pending.length+'</span></h2>'+
   (pending.length?pending.map(a=>'<div class="of-approval"><div class="of-ap-top"><b>'+esc(a.title)+'</b><span class="of-state wait">결재 대기</span></div>'+
    '<ol>'+a.goals.map(g=>'<li>'+esc(g)+'</li>').join('')+'</ol>'+
    '<div class="of-row"><button type="button" class="of-btn primary small" data-act="approve" data-id="'+esc(a.id)+'">승인하고 계획서 쓰기</button>'+
    '<button type="button" class="of-btn ghost small" data-act="reject" data-id="'+esc(a.id)+'">반려</button>'+
    (a.docId&&findDoc(a.docId)?'<button type="button" class="of-btn ghost small" data-act="open" data-id="'+esc(a.docId)+'">근거 상담일지 열기</button>':'')+
    '</div></div>').join(''):'<div class="of-empty">결재할 안건이 없어요.</div>')+
  '</div>'+
  '<div class="of-panel" style="margin-top:12px"><h2>🔎 확인이 필요한 문서 <span class="of-count">'+warn.length+'</span></h2>'+
   (warn.length?warn.map(d=>'<div class="of-doc"><div class="of-doc-top"><span class="of-doc-ic">'+esc(d.icon)+'</span><span class="of-doc-main"><strong>'+esc(d.title)+'</strong><span class="of-doc-meta">'+esc(d.warnings.slice(0,2).join(' / '))+'</span></span>'+
    '<button type="button" class="of-btn small primary" data-act="open" data-id="'+esc(d.id)+'">열기</button></div></div>').join(''):'<div class="of-empty">확인이 필요한 문서가 없어요.</div>')+
  '</div>'+
  '<div class="of-panel" style="margin-top:12px"><h2>📄 아직 안 고친 초안 <span class="of-count">'+drafts.length+'</span></h2>'+
   (drafts.length?drafts.map(d=>'<div class="of-doc"><div class="of-doc-top"><span class="of-doc-ic">'+esc(d.icon)+'</span><span class="of-doc-main"><strong>'+esc(d.title)+'</strong><span class="of-doc-meta">'+esc(dateKst(d.at))+' · '+esc(deptName(d.team))+'</span></span>'+
    '<button type="button" class="of-btn small" data-act="open" data-id="'+esc(d.id)+'">열기·수정</button></div></div>').join(''):'<div class="of-empty">고칠 초안이 없어요.</div>')+
  '</div>';
}
/* ---------------- 14-1. 오피스 꾸미기 (이름·캐릭터 직접 수정) ---------------- */
let customRender=false;
function swatchButtons(value){
 const v=clean(value);
 return AVATAR_COLORS.map(([label,hex])=>'<button type="button" class="of-swatch'+(v===hex?' on':'')+'" data-act="color-set" data-value="'+hex+'" style="background:'+hex+'" title="'+esc(label)+'" aria-label="'+esc(label)+'"></button>').join('');
}
function renderCustom(){
 const el=$('#ofCustom');if(!el)return;
 const c=state.custom||defaultCustom();
 const teamRows=DEPTS.map(d=>{
  const t=c.teams[d.id]||{};
  return '<div class="of-cust-row" data-row="team:'+esc(d.id)+'">'+
   '<div class="of-cust-line">'+
    '<input class="of-cust-emoji" type="text" maxlength="4" data-cust="team:'+esc(d.id)+':icon" value="'+esc(t.icon||'')+'" aria-label="'+esc(d.name)+' 아이콘">'+
    '<button type="button" class="of-btn small ghost" data-act="emoji-pick" title="아이콘 고르기">🙂</button>'+
    '<input type="text" maxlength="20" data-cust="team:'+esc(d.id)+':name" value="'+esc(t.name||'')+'" aria-label="팀 이름" placeholder="팀 이름">'+
    '<input type="text" maxlength="24" data-cust="team:'+esc(d.id)+':short" value="'+esc(t.short||'')+'" aria-label="방 이름" placeholder="방 이름(영문)">'+
   '</div>'+
   '<div class="of-cust-line">'+
    '<input class="of-cust-wide" type="text" maxlength="60" data-cust="team:'+esc(d.id)+':task" value="'+esc(t.task||'')+'" aria-label="팀이 하는 일" placeholder="팀이 하는 일">'+
   '</div></div>';
 }).join('');
 const staffRows=Object.keys(STAFF_BASE).map(id=>{
  const d=DEPT[id]||{name:id,icon:''};
  const list=(c.staff&&c.staff[id])||[];
  const rows=list.map((s,i)=>'<div class="of-cust-row" id="ofCustStaff-'+esc(id)+'-'+i+'" data-row="staff:'+esc(id)+':'+i+'">'+
   '<span class="of-person of-preview'+(i===0?' lead':'')+'"'+(isHex(s.color)?' style="background:'+esc(s.color)+'"':'')+'>'+
    '<span class="of-av" aria-hidden="true">'+esc(s.emoji||'')+'</span><span class="pv-name">'+esc(s.name||'')+'</span></span>'+
   '<div class="of-cust-line">'+
    '<input type="text" maxlength="16" data-cust="staff:'+esc(id)+':'+i+':name" value="'+esc(s.name||'')+'" aria-label="직원 이름" placeholder="이름">'+
    '<input type="text" maxlength="24" data-cust="staff:'+esc(id)+':'+i+':role" value="'+esc(s.role||'')+'" aria-label="직책" placeholder="직책">'+
    '<input class="of-cust-emoji" type="text" maxlength="4" data-cust="staff:'+esc(id)+':'+i+':emoji" value="'+esc(s.emoji||'')+'" aria-label="캐릭터">'+
    '<button type="button" class="of-btn small ghost" data-act="emoji-pick" title="캐릭터 고르기">🙂</button>'+
   '</div>'+
   '<div class="of-swatches">'+(i===0?'<span class="of-swatch-tag">팀장</span>':'')+swatchButtons(s.color)+
    '<button type="button" class="of-btn small ghost" data-act="color-clear">색 없이</button>'+
    '<input type="color" class="of-color" data-cust="staff:'+esc(id)+':'+i+':color" value="'+(isHex(s.color)?s.color:'#e8f1f5')+'" aria-label="아바타 배경색">'+
   '</div></div>').join('');
  return '<div class="of-cust-team"><h3>'+esc((d.icon||'')+' '+d.name)+' <span class="of-count">'+list.length+'명</span></h3>'+rows+'</div>';
 }).join('');
 const quickRows=TYPE_IDS.map(t=>'<label class="of-cust-q">'+esc(DOC_TYPES[t].icon+' '+DOC_TYPES[t].name)+'<input type="text" maxlength="24" data-cust="quick:'+esc(t)+'" value="'+esc(quickLabel(t))+'" aria-label="'+esc(DOC_TYPES[t].name)+' 버튼 문구"></label>').join('');
 el.innerHTML=
  '<div class="of-panel"><h2>🏷️ 오피스 이름·기관명</h2>'+'<p class="of-sub">바꾸면 머리글과 문서 타이틀에 바로 반영됩니다.</p>'+
   '<div class="of-cust-grid2">'+
    '<label>오피스 이름<input type="text" maxlength="60" data-cust="office:title" value="'+esc(c.office.title)+'"></label>'+
    '<label>기관명 (문서 머리말)<input type="text" maxlength="40" data-cust="office:org" value="'+esc(c.office.org||'')+'" placeholder="예) 새희망둥지"></label>'+
    '<label>영문 태그<input type="text" maxlength="24" data-cust="office:tag" value="'+esc(c.office.tag)+'"></label>'+
   '</div>'+
   '<label>부제<input type="text" maxlength="160" data-cust="office:subtitle" value="'+esc(c.office.subtitle)+'"></label>'+
   '<div class="of-row of-cust-actions">'+
    '<button type="button" class="of-btn small primary" data-act="custom-save">저장</button>'+
    '<button type="button" class="of-btn small ghost" data-act="custom-export">설정 JSON 내보내기</button>'+
    '<button type="button" class="of-btn small ghost" data-act="custom-import">설정 JSON 가져오기</button>'+
    '<button type="button" class="of-btn small danger" data-act="custom-reset">기본값으로 초기화</button>'+
   '</div>'+
   '<input type="file" id="ofCustFile" class="of-file" accept=".json,application/json">'+
   '<p class="of-footnote">고친 내용은 입력하는 대로 이 브라우저에 저장됩니다. 다른 PC에서 이어 쓰려면 「설정 JSON 내보내기」로 받은 파일을 그 PC에서 「설정 JSON 가져오기」로 열어 주세요. 원작자 크레딧과 화면 구성은 그대로 남습니다.</p>'+
  '</div>'+
  '<div class="of-panel" style="margin-top:12px"><h2>🏢 팀 이름·아이콘·하는 일 <span class="of-count">'+DEPTS.length+'</span></h2><p class="of-sub">팀 카드에 보이는 아이콘·이름·방 이름·하는 일을 바꿉니다.</p>'+teamRows+'</div>'+
  '<div class="of-panel" style="margin-top:12px"><h2>👥 직원 이름·직책·캐릭터 <span class="of-count">'+String(Object.values(STAFF_BASE).reduce((a,x)=>a+x.length,0))+'</span></h2><p class="of-sub">이름·직책·캐릭터(이모지)와 아바타 배경색을 바꿉니다. 쓰는 이모지가 없으면 칸에 직접 붙여넣어도 됩니다.</p>'+staffRows+'</div>'+
  '<div class="of-panel" style="margin-top:12px"><h2>⌨️ 빠른 지시 버튼·안내 문구</h2><p class="of-sub">「대표 지시창」 아래 빠른 버튼의 문구와, 지시를 알아듣지 못했을 때 보여 줄 안내 문구입니다.</p>'+
   '<div class="of-cust-quick">'+quickRows+'</div>'+
   '<label class="of-cust-guide">안내 문구<textarea maxlength="400" rows="4" data-cust="guide">'+esc(c.guide)+'</textarea></label>'+
  '</div>';
}
function writeCustom(key,raw){
 const c=state.custom;if(!c)return;
 const p=str(key).split(':'),v=str(raw);
 if(p[0]==='office'){
  const f=p[1];
  if(f!=='title'&&f!=='tag'&&f!=='subtitle'&&f!=='org')return;
  c.office[f]=clean(v).slice(0,f==='subtitle'?160:f==='org'?40:f==='tag'?24:60);
 }else if(p[0]==='team'){
  const t=c.teams[p[1]];if(!t)return;
  const f=p[2];
  if(f!=='icon'&&f!=='name'&&f!=='short'&&f!=='task')return;
  t[f]=(f==='icon'?emojiClip(v):clip(v,f==='task'?60:f==='short'?24:20));
 }else if(p[0]==='staff'){
  const list=c.staff[p[1]];if(!list)return;
  const s=list[Number(p[2])];if(!s)return;
  const f=p[3];
  if(f==='color'){s.color=isHex(v)?clean(v):''}
  else if(f==='name'||f==='role'||f==='emoji')s[f]=(f==='emoji'?emojiClip(v):clip(v,f==='role'?24:16));
  else return;
 }else if(p[0]==='quick'){
  if(!DOC_TYPES[p[1]])return;
  c.quick[p[1]]=clean(v).slice(0,24)||DOC_TYPES[p[1]].name;
 }else if(p[0]==='guide'){
  c.guide=clean(v).slice(0,400)||GUIDE_DEFAULT;
 }else return;
 applyCustom();
 saveCustom();
}
function refreshCustomPreview(row){
 if(!row||!row.dataset)return;
 const p=str(row.dataset.row).split(':');
 if(p[0]!=='staff')return;
 const s=state.custom&&state.custom.staff&&state.custom.staff[p[1]]&&state.custom.staff[p[1]][Number(p[2])];
 if(!s)return;
 const pv=row.querySelector('.of-preview');if(!pv)return;
 pv.style.background=isHex(s.color)?s.color:'';
 pv.innerHTML='<span class="of-av" aria-hidden="true">'+esc(s.emoji||'')+'</span><span class="pv-name">'+esc(s.name||'')+'</span>';
}
function customInput(input){
 const key=input&&input.dataset?input.dataset.cust:'';
 if(!key)return;
 writeCustom(key,input.value);
 customRender=false;
 const row=input.closest?input.closest('.of-cust-row'):null;
 refreshCustomPreview(row);
 paint();
}
function toggleEmojiPalette(btn){
 const row=btn.closest?btn.closest('.of-cust-row'):null;if(!row)return;
 const old=row.querySelector('.of-emoji-pop');
 if(old){old.remove();return}
 const pop=document.createElement('div');
 pop.className='of-emoji-pop';
 pop.innerHTML=EMOJI_PRESETS.map(e=>'<button type="button" data-act="emoji-set" data-value="'+e+'">'+e+'</button>').join('');
 row.appendChild(pop);
}
function pickEmoji(btn){
 const row=btn.closest?btn.closest('.of-cust-row'):null;if(!row)return;
 const input=row.querySelector('input.of-cust-emoji');if(!input)return;
 input.value=str(btn.dataset.value);
 customInput(input);
 const pop=row.querySelector('.of-emoji-pop');if(pop)pop.remove();
}
function pickColor(btn,hex){
 const row=btn.closest?btn.closest('.of-cust-row'):null;if(!row)return;
 const p=str(row.dataset.row).split(':');
 if(p[0]!=='staff')return;
 const key='staff:'+p[1]+':'+p[2]+':color';
 const v=hex===undefined?str(btn.dataset.value):hex;
 writeCustom(key,v);
 const input=row.querySelector('input.of-color');
 if(input&&v){try{input.value=v}catch{}}
 row.querySelectorAll('.of-swatch').forEach(s=>s.classList.toggle('on',str(s.dataset.value)===v));
 refreshCustomPreview(row);
 customRender=false;paint();
}
function openStaffEditor(teamId,index){
 if(!DEPT[teamId]&&!STAFF[teamId])return;
 state.tab='custom';customRender=true;paint();
 const row=$('#ofCustStaff-'+teamId+'-'+index);
 if(!row){notify('그 직원을 꾸미기 화면에서 찾지 못했습니다. 새로 고침한 뒤 다시 시도해 주세요.','warn');return}
 row.classList.add('focus');
 if(typeof row.scrollIntoView==='function'){try{row.scrollIntoView({block:'center'})}catch{}}
 const input=row.querySelector('input[data-cust$=":name"]');
 if(input&&typeof input.focus==='function'){try{input.focus()}catch{}}
 notify('「'+(state.custom.teams[teamId].name||'')+'」 '+((state.custom.staff[teamId]&&state.custom.staff[teamId][index]||{}).name||'')+' 님의 이름·캐릭터 칸입니다. 고치면 바로 저장됩니다.','ok');
}
function exportCustom(){
 const name='오피스_꾸미기_설정_'+dateKst().replace(/-/g,'')+'.json';
 const ok=download(name,JSON.stringify(state.custom,null,2),'application/json;charset=utf-8');
 if(ok)notify('오피스 꾸미기 설정을 JSON 파일로 내려받았습니다. 다른 PC에서 「설정 JSON 가져오기」로 열면 그대로 이어 쓸 수 있습니다.','ok');
}
function importCustom(text){
 let raw=null;
 try{raw=JSON.parse(str(text))}catch{notify('JSON 파일을 읽지 못했습니다. 이 화면에서 내보낸 파일인지 확인해 주세요.','err');return {ok:false,message:'JSON을 읽지 못했습니다.'}}
 if(!raw||typeof raw!=='object'||Array.isArray(raw)){notify('JSON 파일 형식이 맞지 않습니다. 이 화면에서 내보낸 파일을 써 주세요.','err');return {ok:false,message:'형식이 맞지 않습니다.'}}
 state.custom=normCustom(raw);
 applyCustom();saveCustom();
 customRender=true;paint();
 notify('오피스 꾸미기 설정을 가져왔습니다. 마음에 들지 않으면 「기본값으로 초기화」를 눌러 주세요.','ok');
 return {ok:true,message:'가져왔습니다.'};
}
function importCustomFile(input){
 const f=input&&input.files&&input.files[0];
 if(!f)return;
 try{
  const FR=typeof window.FileReader==='function'?window.FileReader:null;
  if(!FR){notify('이 브라우저에서는 파일을 읽지 못합니다. 설정 JSON을 열어 내용을 붙여넣는 방식으로 다시 시도해 주세요.','err');return}
  const fr=new FR();
  fr.onload=()=>{importCustom(fr.result);try{input.value=''}catch{}};
  fr.onerror=()=>notify('설정 파일을 읽지 못했습니다.','err');
  fr.readAsText(f);
 }catch(e){notify('설정 파일을 읽지 못했습니다.','err')}
}
function resetCustom(){
 let yes=false;
 try{yes=typeof window.confirm==='function'?window.confirm('오피스 이름·팀 이름·직원 이름과 캐릭터 설정을 처음 상태로 되돌립니다. 만든 문서와 결재는 그대로 남습니다. 계속할까요?'):false}catch{yes=false}
 if(!yes)return;
 state.custom=defaultCustom();
 try{localStorage.removeItem(CUSTOM_KEY)}catch{}
 applyCustom();
 customRender=true;paint();
 notify('오피스 꾸미기를 처음 상태로 되돌렸습니다.','ok');
}

function paint(){
 $$('.of-tab').forEach(b=>b.setAttribute('aria-selected',b.dataset.tab===state.tab?'true':'false'));
 renderGate();
 renderTeams();renderFeed();renderApprovals();renderDocs();
 renderDash();renderTodo();
 if(customRender){customRender=false;renderCustom();}
 const busyEl=$('#ofBusy');
 if(busyEl)busyEl.textContent=state.busy?('⏳ '+state.busyText):'';
 $$('#ofOffice [data-act="run"],#ofOffice [data-act="quick"],#ofOffice [data-act="brief"]').forEach(b=>{b.disabled=!!state.busy});
}

/* ---------------- 15. 미리보기(수정) ---------------- */
function localChecks(doc){
 const out=[];
 const mark=doc.sections.filter(s=>/\[확인 필요\]|확인 필요/.test(s.body)).map(s=>s.heading);
 if(mark.length)out.push('확인 표시가 남은 항목: '+mark.join(', '));
 const empty=doc.sections.filter(s=>!clean(s.body)).map(s=>s.heading);
 if(empty.length)out.push('비어 있는 항목: '+empty.join(', '));
 if((doc.type==='plan'||doc.type==='eval')&&!/\d/.test(doc.sections.map(s=>s.body).join(' ')))out.push('목표에 횟수·기간 같은 숫자가 보이지 않습니다. 측정할 수 있게 고쳐 주세요.');
 if(doc.warnings.length)out.push('AI가 남긴 확인할 점 '+doc.warnings.length+'개');
 if(!out.length)out.push('규칙 점검에서 걸린 곳이 없습니다. 다만 내용의 정확성은 상담 원문과 대조해 확인하세요.');
 return out;
}
function openModal(id){
 const doc=findDoc(id);if(!doc)return;
 state.preview=id;
 const m=$('#ofModal');
 if(m){m.classList.add('show');m.setAttribute('aria-hidden','false')}
 renderModal();
}
function closeModal(){
 state.preview=null;
 const m=$('#ofModal');
 if(m){m.classList.remove('show');m.setAttribute('aria-hidden','true')}
}
function renderModal(msg){
 const doc=state.preview?findDoc(state.preview):null;
 const title=$('#ofModalTitle'),body=$('#ofModalBody');
 if(!body)return;
 if(!doc){if(title)title.textContent='문서 미리보기';body.innerHTML='';return}
 if(title)title.textContent=doc.title+' — 읽고 고치기';
 const secs=doc.sections.map((s,i)=>'<div class="of-sec-row"><label>항목 '+(i+1)+' 이름</label>'+
  '<input type="text" data-sec-heading="'+i+'" value="'+esc(s.heading)+'">'+
  '<label>내용</label><textarea class="of-sec" data-sec-body="'+i+'">'+esc(s.body)+'</textarea></div>').join('');
 body.innerHTML=
  '<div class="of-field"><label for="ofEditTitle">제목</label><input id="ofEditTitle" type="text" value="'+esc(doc.title)+'"></div>'+
  '<p class="of-footnote">'+esc(deptName(doc.team))+' · '+esc(dateKst(doc.at))+' '+esc(timeKst(doc.at))+' · '+esc(statusLabel(doc.status))+(doc.member?' · 회원 '+esc(doc.member):'')+'</p>'+
  secs+
  '<div class="of-row"><button type="button" class="of-btn small ghost" data-act="add-section">+ 항목 추가</button></div>'+
  (doc.warnings.length?'<div class="of-panel" style="margin-top:10px;background:#fffaf0"><b>AI가 남긴 확인할 점</b><ul class="of-warn-list">'+doc.warnings.map(w=>'<li>'+esc(w)+'</li>').join('')+'</ul></div>':'')+
  '<div class="of-panel" style="margin-top:10px"><b>규칙 점검</b><ul class="of-check-list">'+localChecks(doc).map(x=>'<li>'+esc(x)+'</li>').join('')+'</ul>'+
  '<p class="of-footnote">AI를 쓰지 않는 정해진 규칙 점검입니다. 표시가 없다고 내용이 맞다는 뜻은 아닙니다.</p></div>'+
  '<p id="ofModalMsg" class="of-footnote" role="status">'+(msg?esc(msg):'고친 뒤 「저장」을 누르면 창고의 문서가 바뀝니다. 내려받기·복사는 저장한 내용으로 만듭니다.')+'</p>'+
  '<div class="of-modal-foot">'+
   '<button type="button" class="of-btn primary" data-act="save-preview" data-id="'+esc(doc.id)+'">저장</button>'+
   '<button type="button" class="of-btn ghost small" data-act="dl" data-kind="md" data-id="'+esc(doc.id)+'">.md</button>'+
   '<button type="button" class="of-btn ghost small" data-act="dl" data-kind="txt" data-id="'+esc(doc.id)+'">.txt</button>'+
   '<button type="button" class="of-btn ghost small" data-act="dl" data-kind="doc" data-id="'+esc(doc.id)+'">.doc</button>'+
   '<button type="button" class="of-btn ghost small" data-act="copy" data-id="'+esc(doc.id)+'">한글 붙여넣기 복사</button>'+
   '<span class="of-spacer"></span>'+
   '<button type="button" class="of-btn small danger" data-act="del" data-id="'+esc(doc.id)+'">삭제</button>'+
  '</div>';
}
function savePreview(id){
 const doc=findDoc(id);if(!doc)return;
 const titleEl=$('#ofEditTitle');
 if(titleEl)doc.title=clean(titleEl.value).slice(0,120)||doc.title;
 const heads=$$('#ofModalBody [data-sec-heading]');
 const bodies=$$('#ofModalBody [data-sec-body]');
 const next=[];
 for(let i=0;i<heads.length;i++){
  const h=clean(heads[i].value).slice(0,80)||'내용';
  const b=str(bodies[i]?bodies[i].value:'').replace(/^\n/,'');
  next.push({heading:h,body:b});
 }
 doc.sections=next.length?next:doc.sections;
 doc.edited=true;
 save();paint();renderModal('저장했습니다. 창고의 문서를 고친 내용으로 바꿨습니다.');
}
function addSection(){
 const doc=state.preview?findDoc(state.preview):null;if(!doc)return;
 // 화면에 있는 고친 내용을 먼저 문서에 옮겨 두고 항목을 하나 붙인다.
 savePreviewQuiet(doc);
 doc.sections.push({heading:'새 항목',body:''});
 renderModal('항목을 하나 붙였습니다. 이름과 내용을 채우고 저장하세요.');
}
function savePreviewQuiet(doc){
 const heads=$$('#ofModalBody [data-sec-heading]'),bodies=$$('#ofModalBody [data-sec-body]');
 if(!heads.length)return;
 const next=[];
 for(let i=0;i<heads.length;i++)next.push({heading:clean(heads[i].value).slice(0,80)||'내용',body:str(bodies[i]?bodies[i].value:'').replace(/^\n/,'')});
 doc.sections=next;
}

/* ---------------- 16. 결재 처리 ---------------- */
async function approve(id){
 const ap=findAp(id);if(!ap||ap.status!=='pending')return;
 ap.status='approved';
 const doc=findDoc(ap.docId);
 if(doc)doc.status='ok';
 save();paint();
 pushFeed('ceo','대표','승인합니다. 이 목표로 계획서를 써 주세요.');
 pushFeed('team','서지안','승인 받았습니다. 승인된 목표만 넣어 재활계획서를 쓰겠습니다.');
 paint();
 await runJob('plan',{cmd:'승인된 재활목표로 재활계획서 작성',goals:ap.goals});
}
function reject(id){
 const ap=findAp(id);if(!ap||ap.status!=='pending')return;
 ap.status='rejected';
 const doc=findDoc(ap.docId);
 if(doc)doc.status='no';
 pushFeed('ceo','대표','이번 목표는 반려합니다.');
 pushFeed('team','정하윤','알겠습니다. 상담일지에 회원의 희망과 참여 변화를 더 적어 다시 올리겠습니다.');
 save();paint();
}

function clearAll(){
 let yes=false;
 try{yes=typeof window.confirm==='function'?window.confirm('이 브라우저에 저장된 오피스 문서·결재·자료를 모두 지웁니다. 내려받은 파일은 그대로 남습니다. 계속할까요?'):false}catch{yes=false}
 if(!yes)return;
 clearTimeout(saveTimer); // 지우기 직전에 예약된 저장이 뒤늦게 다시 쓰지 않게 한다
 state.docs=[];state.approvals=[];state.feed=[];state.note='';state.command='';state.preview=null;
 closeModal();
 const n=$('#ofNote');if(n)n.value='';
 const c=$('#ofCommand');if(c)c.value='';
 try{localStorage.removeItem(KEY)}catch{}
 updateNoteCount();paint();notify('이 브라우저의 오피스 자료를 모두 지웠습니다.','ok');
}

/* ---------------- 17. 사건 처리 ---------------- */
document.addEventListener('click',ev=>{
 const el=ev.target&&ev.target.closest?ev.target.closest('[data-act]'):null;
 if(!el){if(ev.target&&ev.target.id==='ofModal'&&state.preview)closeModal();return}
 const act=el.dataset.act;
 const id=el.dataset.id||'';
 if(act==='tab'){state.tab=el.dataset.tab||'office';if(state.tab==='custom')customRender=true;clearNotice();paint();return}
 if(act==='login'){login();return}
 if(act==='relogin-check'){state.gate.checked=false;checkStatus();return}
 if(act==='run'){
  syncInputs();
  const cmd=clean(state.command);
  if(isBrief(cmd)){briefNow();return}
  const type=pickType(cmd)||(!cmd&&clean(state.note)?'log':'');
  if(!type){
   pushFeed('system','비서실',(state.custom&&state.custom.guide)||GUIDE_DEFAULT);
   paint();return;
  }
  runJob(type);return;
 }
 if(act==='quick'){runJob(el.dataset.type||'log');return}
 if(act==='brief'){briefNow();return}
 if(act==='clear-note'){state.note='';state.command='';const n=$('#ofNote');if(n)n.value='';const c=$('#ofCommand');if(c)c.value='';updateNoteCount();save();notify('자료를 비웠습니다. 창고의 문서는 그대로 있습니다.','ok');return}
 if(act==='team'){
  const tid=el.dataset.team||'';state.selectedTeam=tid;
  const d=DEPT[tid];
  if(d&&d.doc){
   state.command=d.name+' '+DOC_TYPES[d.doc].name+' 초안 써 줘';
   const c=$('#ofCommand');if(c)c.value=state.command;
   pushFeed('team',teamLead(tid),d.name+'입니다. '+DOC_TYPES[d.doc].name+' 초안을 만들 수 있어요. 상담메모를 넣고 「지시」를 눌러 주세요.');
  }else if(d){
   pushFeed('team',teamLead(tid),d.why||(d.name+': 이 화면에서 하는 일은 현황 보고입니다.'));
  }
  paint();return;
 }
 if(act==='approve'){approve(id);return}
 if(act==='reject'){reject(id);return}
 if(act==='open'){openModal(id);return}
 if(act==='dl'){downloadDoc(findDoc(id),el.dataset.kind||'md');return}
 if(act==='copy'){copyDoc(findDoc(id));return}
 if(act==='del'){
  const doc=findDoc(id);if(!doc)return;
  state.docs=state.docs.filter(d=>d.id!==id);
  if(state.preview===id)closeModal();
  save();paint();notify('문서를 창고에서 지웠습니다.','ok');return;
 }
 if(act==='clear-all'){clearAll();return}
 if(act==='modal-close'){closeModal();return}
 if(act==='save-preview'){savePreview(id);return}
 if(act==='add-section'){addSection();return}
 if(act==='edit-staff'){openStaffEditor(el.dataset.team||'',Number(el.dataset.index)||0);return}
 if(act==='custom-save'){saveCustom();customRender=true;paint();notify('오피스 꾸미기 설정을 저장했습니다. 이 브라우저를 닫았다 열어도 그대로 남습니다.','ok');return}
 if(act==='custom-export'){exportCustom();return}
 if(act==='custom-import'){const f=$('#ofCustFile');if(f)f.click();else notify('가져오기 칸을 찾지 못했습니다. 화면을 새로 고침한 뒤 다시 시도해 주세요.','err');return}
 if(act==='custom-reset'){resetCustom();return}
 if(act==='emoji-pick'){toggleEmojiPalette(el);return}
 if(act==='emoji-set'){pickEmoji(el);return}
 if(act==='color-set'){pickColor(el);return}
 if(act==='color-clear'){pickColor(el,'');return}
});
document.addEventListener('input',ev=>{
 const t=ev.target;if(!t)return;
 if(t.dataset&&t.dataset.cust){customInput(t);return}
 if(!t.id)return;
 if(t.id==='ofMember'){state.member=str(t.value).slice(0,40);setPiiContext();save();return}
 if(t.id==='ofGlobal'){state.global=str(t.value).slice(0,2000);setPiiContext();save();return}
 if(t.id==='ofNote'){state.note=str(t.value).slice(0,NOTE_MAX);updateNoteCount();save();return}
 if(t.id==='ofCommand'){state.command=str(t.value).slice(0,500);return}
});
document.addEventListener('keydown',ev=>{
 if(!ev||!ev.target)return;
 if(ev.target.id==='ofCode'&&ev.key==='Enter'){ev.preventDefault();login();return}
 if(ev.target.id==='ofCommand'&&ev.key==='Enter'){ev.preventDefault();const btn=document.querySelector('#ofOffice [data-act="run"]');if(btn&&!btn.disabled)btn.click();return}
 if(ev.key==='Escape'&&state.preview){closeModal()}
});
function updateNoteCount(){
 const el=$('#ofNoteCount');
 if(el)el.textContent=state.note.length.toLocaleString()+' / '+NOTE_MAX.toLocaleString()+'자';
}
document.addEventListener('change',ev=>{
 const t=ev.target;if(!t)return;
 if(t.id==='ofCustFile'){importCustomFile(t);return}
});

function syncInputs(){
 const m=$('#ofMember'),g=$('#ofGlobal'),n=$('#ofNote'),c=$('#ofCommand');
 if(m&&m.value!==state.member)state.member=str(m.value).slice(0,40);
 if(g&&g.value!==state.global)state.global=str(g.value).slice(0,2000);
 if(n&&n.value!==state.note)state.note=str(n.value).slice(0,NOTE_MAX);
 if(c&&c.value!==state.command)state.command=str(c.value).slice(0,500);
 setPiiContext();
}

/* ---------------- 18. 접속 ---------------- */
async function checkStatus(){
 try{
  const r=await serverFetch('/api/status');
  if(!r.ok){state.gate.offline=true;state.gate.configured=null;state.gate.authed=false;paint();return}
  const d=await readJson(r);
  state.gate.offline=false;
  state.gate.configured=!!(d&&d.configured);
  state.gate.authed=!!(d&&d.authenticated);
 }catch(e){
  state.gate.offline=true;state.gate.configured=null;state.gate.authed=false;
 }
 state.gate.checked=true;
 paint();
}
async function login(){
 const input=$('#ofCode');
 const code=input?str(input.value):'';
 const msg=$('#ofGateMsg');
 const setMsg=(t,cls)=>{if(msg){msg.className='of-gate-msg '+(cls||'');msg.textContent=t}};
 if(!code.trim()){setMsg('기관 접속 코드를 입력해 주세요.','err');return}
 setMsg('확인 중…','');
 try{
  const r=await serverFetch('/api/auth',{method:'POST',headers:{'content-type':'application/json','x-requested-with':'rehab-app'},body:JSON.stringify({code})});
  const d=await readJson(r);
  if(!r.ok){
   setMsg(r.status===401?'기관 접속 코드가 올바르지 않습니다.':str(d&&d.error)||('접속하지 못했습니다 (HTTP '+r.status+')'),'err');
   return;
  }
  state.gate.authed=true;
  if(input)input.value='';
  setMsg('접속했습니다.','ok');
  pushFeed('system','비서실','출근 준비 완료. 상담메모를 넣고 지시해 주세요.');
  paint();
 }catch(e){
  setMsg('서버에 연결하지 못했습니다. 인터넷 연결을 확인해 주세요.','err');
 }
}

/* ---------------- 19. 시작 ---------------- */
function fillInputs(){
 const m=$('#ofMember');if(m)m.value=state.member;
 const g=$('#ofGlobal');if(g)g.value=state.global;
 const n=$('#ofNote');if(n)n.value=state.note;
 const c=$('#ofCommand');if(c)c.value=state.command;
 updateNoteCount();
}
function init(){
 load();
 loadCustom();
 applyCustom();
 setPiiContext();
 fillInputs();
 quickButtons();
 paint();
 checkStatus();
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init);
else init();

// 시험·점검용 손잡이(화면에서는 쓰지 않습니다)
window.RehabOffice={state,DEPTS,STAFF,DOC_TYPES,pickType,isBrief,buildRequest,parseAnswer,docMarkdown,docPlain,
 runJob,approve,reject,checkStatus,paint,docCopyHtml,fileBase,localChecks,NOTE_MAX,
 defaultCustom,normCustom,loadCustom,saveCustom,applyCustom,writeCustom,importCustom,exportCustom,resetCustom,
 officeLabel,quickLabel,openStaffEditor,DEPT_BASE,STAFF_BASE,EMOJI_PRESETS,AVATAR_COLORS,CUSTOM_KEY};
})();
