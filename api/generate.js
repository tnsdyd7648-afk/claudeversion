'use strict';
// Gemini Developer API: 접속코드 인증 및 요청량 제한 적용.
// API 키는 서버 비공개 환경변수에만 저장하며, 외부 AI 입력/응답을 로그에 남기지 않는다.
const {send,envStatus,postSameOrigin,jsonBody,sessionValid,allowRequest}=require('./_shared.cjs');
// v3.21.67: 기본 모델을 gemini-3.5-flash-lite로 바꿈(무료 등급, 구글이 3.1 Flash-Lite의 대체 모델로 지정).
// Vercel 환경변수 GEMINI_MODEL을 넣으면 그 모델을 쓴다.
const DEFAULT_MODEL='gemini-3.5-flash-lite';
// Gemini 3.5 이후 모델은 temperature 값을 쓰지 않는다(구글 안내: 무시됨, 보내지 말 것). 그 전 모델(3.1 등)에는
// 같은 상담일지로 쓸 때 문장이 들쭉날쭉하지 않도록 낮은 값을 그대로 보낸다.
const keepsTemperature=m=>{const v=/^gemini-(\d+(?:\.\d+)?)-/.exec(String(m||''));return !v||Number(v[1])<3.5};
const MODEL_RE=/^gemini-[a-z0-9.-]{4,90}$/;
// v3.21.70: 답 길이 한도를 4,500 → 16,000토큰으로 늘림. Gemini 3 계열은 '생각(thinking)'에 쓴 토큰도 이 한도 안에서 쓰므로,
// 한도가 낮으면 생각하느라 한도를 다 쓰고 실제 답(계획서 문장)이 짧아지거나 중간에 잘렸음. 무료 등급 모델의 출력 한도(65,536) 안임.
// v3.23.8: Claude와 같은 요청문 하나로 욕구·목표·평가를 한 번에 받으므로 모델 출력 한도(65,536)까지 허용한다.
const MAX_OUT=65536;
// 생각 깊이(선택): Vercel 환경변수 GEMINI_THINKING_LEVEL = minimal | low | medium | high. 넣지 않으면 모델 기본값을 쓴다.
const THINK_RE=/^(minimal|low|medium|high)$/;
const thinksByLevel=m=>{const v=/^gemini-(\d+(?:\.\d+)?)-/.exec(String(m||''));return !!v&&Number(v[1])>=3};
// v3.21.49: 구글이 모델을 종료·교체해 설정된 모델을 쓸 수 없게 되면(404 등),
// 이 키로 쓸 수 있는 가장 최신 Flash-Lite(없으면 Flash) 정식 모델을 자동으로 찾아 이어서 쓴다.
// 찾은 모델은 서버가 켜져 있는 동안 기억하고, 관리자가 GEMINI_MODEL을 바꾸면 다시 찾는다.
let autoModel={from:'',to:''};
function modelGone(status,data){const msg=String(data?.error?.message||'');return status===404||(status===400&&/not\s*found|is not supported|no longer (?:available|supported)|deprecated|retired|shut\s*down/i.test(msg))}
async function findLatestModel(key,signal){
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{headers:{'x-goog-api-key':key},signal});
 if(!r.ok)return '';
 const d=await r.json().catch(()=>null);
 const names=(Array.isArray(d?.models)?d.models:[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>String(m.name||'').replace(/^models\//,''));
 const pick=re=>names.map(n=>{const mt=re.exec(n);return mt?{n,v:parseFloat(mt[1])}:null}).filter(Boolean).sort((a,b)=>b.v-a.v)[0]?.n||'';
 const best=pick(/^gemini-(\d+(?:\.\d+)?)-flash-lite$/)||pick(/^gemini-(\d+(?:\.\d+)?)-flash$/);
 return MODEL_RE.test(best)?best:'';
}
// v3.21.54: 구글 서버가 과부하(500·503 등)이면 이 키로 쓸 수 있는 다른 정식 Flash-Lite/Flash 모델로 한 번 더 시도한다.
// 모델 목록은 10분 동안 기억해 요청마다 목록을 다시 받지 않는다.
let modelCache={at:0,names:[]};
async function listModels(key,signal){
 if(modelCache.names.length&&Date.now()-modelCache.at<10*60*1000)return modelCache.names;
 const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200',{headers:{'x-goog-api-key':key},signal});
 if(!r.ok)return [];
 const d=await r.json().catch(()=>null);
 const names=(Array.isArray(d?.models)?d.models:[]).filter(m=>(m.supportedGenerationMethods||[]).includes('generateContent')).map(m=>String(m.name||'').replace(/^models\//,''));
 modelCache={at:Date.now(),names};return names;
}
async function otherModel(key,current,signal){
 const names=await listModels(key,signal);
 const rank=re=>names.map(n=>{const mt=re.exec(n);return mt?{n,v:parseFloat(mt[1])}:null}).filter(Boolean).sort((a,b)=>b.v-a.v).map(x=>x.n);
 const order=[...rank(/^gemini-(\d+(?:\.\d+)?)-flash-lite$/),...rank(/^gemini-(\d+(?:\.\d+)?)-flash$/)];
 return order.find(n=>n!==current&&MODEL_RE.test(n))||'';
}
const busy=s=>s===500||s===502||s===503||s===504;
// 오류 원인 기록(Vercel Logs에서 확인용). 상담 내용·AI 답변은 남기지 않고 상태 코드와 구글 오류 종류만 남긴다.
function logFail(info){try{console.error('[gemini]',JSON.stringify(info))}catch{}}
// 키 문제(만료·차단·잘못된 키)는 관리자가 할 일을 구체적으로 알려 준다.
const KEY_FIX='Google AI Studio(aistudio.google.com)에서 새 API 키를 만든 뒤, Vercel 프로젝트 Settings → Environment Variables의 GEMINI_API_KEY 값을 새 키로 바꾸고 다시 배포(Redeploy)하세요.';
function keyProblem(status,data){const t=JSON.stringify(data?.error||{});
 if(/API_KEY_INVALID|API key not valid|API_KEY_EXPIRED|expired/i.test(t))return 'Gemini API 키가 만료되었거나 올바르지 않습니다. '+KEY_FIX;
 if(/blocked|leaked|API_KEY_SERVICE_BLOCKED|unrestricted|standard (?:api )?key/i.test(t))return 'Gemini API 키가 구글에서 차단되었습니다(오래 쓰지 않았거나 제한이 없는 예전 방식의 키). '+KEY_FIX;
 if(status===401||status===403)return 'Gemini API 키에 이 서비스를 쓸 권한이 없습니다. '+KEY_FIX;
 return ''}
// v3.21.58: 오류마다 기계가 읽는 code를 함께 보낸다(화면 안내·재시도 방식을 code로 정함). 사람이 읽는 message는 그대로 둔다.
// 개인정보 형식에 따른 자동 차단은 사용하지 않습니다.
// 개인정보 자동 분류·가상 여부 검사 없음. 외부 AI 데이터 처리 조건을 기관에서 검토해야 합니다.

function quotaType(status, data){
 if(status!==429)return '';
 const violations=(data?.error?.details||[]).flatMap(x=>Array.isArray(x?.violations)?x.violations:[]);
 const hints=violations.map(x=>String(x.quotaId||'')+' '+String(x.quotaMetric||'')).join(' ')+' '+String(data?.error?.message||'');
 return /(?:per.day|per_day|PerDay|Daily|requests.per.day|RPD|daily)/i.test(hints)?'daily':
        /(?:per.minute|per_minute|PerMinute|RPM|TPM|minute)/i.test(hints)?'minute':'unknown';
}
function retryAfterSeconds(data,headers){
 const raw=Number(headers?.get?.('retry-after'));
 if(Number.isFinite(raw)&&raw>0)return Math.min(120,Math.ceil(raw));
 for(const x of data?.error?.details||[]){
  const d=String(x?.retryDelay||'');const m=/^(\d+(?:\.\d+)?)s$/.exec(d);
  if(m)return Math.min(120,Math.ceil(Number(m[1])));
 }
 return 0;
}
module.exports=async function(req,res){
 if(req.method!=='POST')return send(res,405,{error:'POST 요청만 허용합니다.'},{Allow:'POST'});
 if(!postSameOrigin(req)||req.headers['x-requested-with']!=='rehab-app')return send(res,403,{error:'허용되지 않은 요청입니다.'});
 if(!envStatus().configured)return send(res,503,{error:{message:'무료 Gemini AI 서버 설정이 완료되지 않았습니다.',code:'SERVER_UNCONFIGURED'}});
 if(!sessionValid(req))return send(res,401,{error:{message:'기관 접속 인증이 필요합니다.',code:'AUTH_REQUIRED'}});
 const client=String(req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown').split(',')[0];
 if(!allowRequest('generate',client,30,60*1000))return send(res,429,{error:{message:'AI 요청이 너무 많습니다. 잠시 후 다시 시도해 주세요.',limitKind:'minute',code:'APP_RATE_LIMIT'}},{'Retry-After':'60'});
 const b=jsonBody(req);
 const system=typeof b?.system==='string'?b.system:'';
 const prompt=typeof b?.prompt==='string'?b.prompt:'';
 const maxTokens=Number(b?.maxTokens);
 // v3.28.1: 첫 화면(일지 중심)은 ‘[칸 이름]’ 줄 형식으로 답을 받는다. format:'text'이면 JSON 형식 강제를 빼고 보낸다(양식 화면은 그대로 JSON).
 const plainText=b?.format==='text';
 if(system.length<10||system.length>4000||prompt.length<10||prompt.length>600000||!Number.isInteger(maxTokens)||maxTokens<100||maxTokens>MAX_OUT)
  return send(res,400,{error:{message:'AI 요청 자료의 길이 또는 형식이 올바르지 않습니다.',code:'BAD_INPUT'}});
 const configuredModel=(process.env.GEMINI_MODEL||DEFAULT_MODEL).trim();
 if(!MODEL_RE.test(configuredModel))return send(res,503,{error:{message:'Gemini 모델 설정이 올바르지 않습니다.',code:'MODEL_CONFIG_ERROR'}});
 let model=autoModel.from===configuredModel&&autoModel.to?autoModel.to:configuredModel;
 const ctrl=new AbortController(),timeout=setTimeout(()=>ctrl.abort(),290000); // v3.23.8: 한 번에 쓰는 긴 답(vercel.json maxDuration 300초)
 try{
  // v3.21.54: 붙여넣을 때 섞인 공백·줄바꿈·보이지 않는 문자·한글을 뺀다(이런 글자가 있으면 구글에 요청 자체를 보내지 못함).
  const key=String(process.env.GEMINI_API_KEY||'').replace(/[^\x21-\x7E]/g,'');
  const t0=Date.now();
  const think=String(process.env.GEMINI_THINKING_LEVEL||'').trim().toLowerCase();
  let useThink=THINK_RE.test(think);
  const call=m=>fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(m)+':generateContent',{
   method:'POST',signal:ctrl.signal,
   headers:{'x-goog-api-key':key,'content-type':'application/json'},
   body:JSON.stringify({
    systemInstruction:{parts:[{text:system}]},
    contents:[{role:'user',parts:[{text:prompt}]}],
    generationConfig:{...(keepsTemperature(m)?{temperature:0.15}:{}),maxOutputTokens:maxTokens,...(plainText?{}:{responseMimeType:'application/json'}),...(useThink&&thinksByLevel(m)?{thinkingConfig:{thinkingLevel:think}}:{})}
   })
  });
  let up=await call(model);
  let data=await up.json().catch(()=>null);
  // 이 모델이 생각 깊이 설정을 받지 않으면(400) 설정을 빼고 한 번 더 보낸다.
  if(!up.ok&&up.status===400&&useThink&&/thinking/i.test(String(data?.error?.message||''))){useThink=false;up=await call(model);data=await up.json().catch(()=>null)}
  if(!up.ok&&modelGone(up.status,data)){
   const next=await findLatestModel(key,ctrl.signal).catch(()=>'');
   if(next&&next!==model){autoModel={from:configuredModel,to:next};model=next;up=await call(model);data=await up.json().catch(()=>null)}
  }
  let tried='';
  if(!up.ok&&busy(up.status)&&Date.now()-t0<20000){
   const first={status:up.status,google:String(data?.error?.status||'').replace(/[^A-Z_]/g,'').slice(0,40),model};
   const alt=await otherModel(key,model,ctrl.signal).catch(()=>'');
   if(alt){tried=alt;const up2=await call(alt);const data2=await up2.json().catch(()=>null);
    if(up2.ok){logFail({...first,fallback:alt,fallbackOk:true});up=up2;data=data2;model=alt}
    else logFail({...first,fallback:alt,fallbackStatus:up2.status});/* 다른 모델도 실패하면 처음 오류(과부하)를 그대로 알린다 */}
  }
  if(!up.ok){
   const status=up.status;
   const gStatus=String(data?.error?.status||'').replace(/[^A-Z_]/g,'').slice(0,40);
   logFail({status,google:gStatus,model,fallback:tried||undefined});
   if(status===429){
    const kind=quotaType(status,data),delay=retryAfterSeconds(data,up.headers);
    const message=kind==='daily'
     ?'Gemini 무료 일일 사용 한도에 도달했습니다. 태평양시간 다음 자정(한국시간 오후 4~5시) 이후 다시 이용해 주세요.'
     :kind==='minute'
       ?'Gemini 분당 요청·토큰 한도에 도달했습니다. 잠시 뒤 재시도해 주세요.'
       :'Gemini 무료 사용량 또는 요청 속도 제한에 도달했습니다. 잠시 후 다시 시도하거나 일일 한도 초기화를 기다려 주세요.';
    const extra=delay?{'Retry-After':String(delay)}:{};
    return send(res,429,{error:{message,limitKind:kind,code:'QUOTA_LIMIT'}},extra);
   }
   const kp=keyProblem(status,data);
   if(kp)return send(res,401,{error:{message:kp,keyProblem:true,code:'KEY_PROBLEM'}});
   const message=(status===401||status===403)?'관리자에게 Gemini API 키·프로젝트 이용 권한을 확인해 달라고 요청하세요.':
    status===404?'설정된 Gemini 모델에 접근할 수 없습니다. 관리자에게 모델명과 무료 등급 사용 가능 여부를 확인해 달라고 요청하세요.':
    status===400?'AI 모델 설정 또는 입력 형식을 확인해 주세요.':
    status>=500?`Gemini 서버가 일시적으로 응답하지 않습니다(구글 응답 ${status}${gStatus?' '+gStatus:''}${status===503?' — 사용자가 많아 과부하':''})${tried?`. 다른 모델(${tried})로도 시도했지만 실패했습니다`:''}. 1~2분 뒤 다시 시도해 주세요.`:'AI 요청을 처리하지 못했습니다.';
   const code=status>=500?'UPSTREAM_SERVICE_ERROR':status===404?'MODEL_NOT_FOUND':status===400?'UPSTREAM_BAD_REQUEST':'UPSTREAM_REQUEST_ERROR';
   return send(res,status>=500?502:status,{error:{message,code,...(status>=500?{providerStatus:status}:{})}});
  }
  const parts=data?.candidates?.[0]?.content?.parts;
  const content=Array.isArray(parts)?parts.filter(x=>typeof x?.text==='string').map(x=>x.text).join(''):'';
  const finish=data?.candidates?.[0]?.finishReason;
  if(!content.trim()){
   const block=String(data?.promptFeedback?.blockReason||'').replace(/[^A-Z_]/g,'').slice(0,40),fin=String(finish||'').replace(/[^A-Z_]/g,'').slice(0,40);
   logFail({status:200,empty:true,block,finish:fin,model});
   const safety=/SAFETY|BLOCKLIST|PROHIBITED|SPII|RECITATION|IMAGE_SAFETY/.test(block+' '+fin);
   const why=block?`요청 차단: ${block}`:fin?`종료 사유: ${fin}`:'빈 응답';
   const message=`Gemini가 답을 만들지 않았습니다(${why}). `+(safety?'상담일지의 일부 표현이 구글 안전 기준에 걸렸을 수 있습니다. 체크한 상담일지를 줄이거나 표현을 바꿔 다시 시도해 주세요.':fin==='MAX_TOKENS'?'답이 길이 제한에 걸렸습니다. 다시 시도해 주세요.':'잠시 뒤 다시 시도해 주세요.');
   return send(res,safety?422:502,{error:{message,code:safety?'SAFETY_BLOCKED':'EMPTY_RESPONSE'}});
  }
  const u=data?.usageMetadata||{};const usage=(Number.isFinite(u.totalTokenCount)&&u.totalTokenCount>=0)?{input:Number(u.promptTokenCount)||0,output:Number(u.candidatesTokenCount)||0,thinking:Number(u.thoughtsTokenCount)||0,total:Number(u.totalTokenCount)}:null;
  return send(res,200,{text:content,truncated:finish==='MAX_TOKENS',usage,model});
 }catch(e){
  if(e?.name==='AbortError')return send(res,504,{error:{message:'Gemini 응답 시간이 초과되었습니다.',code:'TIMEOUT'}});
  const code=String(e?.cause?.code||e?.code||e?.name||'').replace(/[^A-Za-z0-9_]/g,'').slice(0,40);
  logFail({status:502,fetchError:code});
  return send(res,502,{error:{message:`Gemini 서버에 접속할 수 없습니다${code?`(${code})`:''}.`+(code==='TypeError'?' Vercel 환경변수 GEMINI_API_KEY 값을 지우고 Google AI Studio의 복사 버튼으로 다시 넣은 뒤 Redeploy 해 주세요.':' 잠시 뒤 다시 시도해 주세요.'),code:'NETWORK_FAILURE'}});
 }finally{clearTimeout(timeout)}
};
