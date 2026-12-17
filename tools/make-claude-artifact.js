#!/usr/bin/env node
// v3.28.0 Claude판 만들기: forms.html(양식 화면)을 claude.ai 아티팩트로 올릴 수 있게 claude-artifact/ 폴더에 다시 만든다.
//
//   npm install --no-save --ignore-scripts acorn@8.19.0 acorn-walk@8.3.5 magic-string@1.4.5
//   node tools/make-claude-artifact.js            # → claude-artifact/
//
// 하는 일
//  1) Claude 화면 안에서는 브라우저 confirm() 창이 뜨지 않는다(누르지 않아도 ‘취소’로 처리됨).
//     그래서 app.js의 confirm(...)을 화면 안 확인 창 `await uiConfirm(...)`으로 바꾸고,
//     그 함수와 그 함수를 부르는 곳을 차례로 async/await로 바꾼다(소스 app.js는 그대로 두고 복사본만 바꿈).
//  2) 화면(index.html)은 forms.html에서 만든다. 보안 머리글(CSP)·앱 설치 링크·‘일지 중심 작성’ 링크는 뺀다
//     (Claude 화면이 자체 보안 규칙을 씀). claude-host.js를 app.js보다 먼저 싣는다.
//  3) 글꼴·꾸밈·다른 스크립트는 그대로 복사한다.
'use strict';
const fs=require('fs'),path=require('path');
const ROOT=path.resolve(__dirname,'..');
const OUT=path.resolve(process.argv[2]||path.join(ROOT,'claude-artifact'));
const req=m=>{try{return require(m)}catch{return require(require.resolve(m,{paths:[process.cwd(),ROOT]}))}};
const acorn=req('acorn'),walk=req('acorn-walk');let MagicString=req('magic-string');MagicString=MagicString.default||MagicString;

function asyncify(src,{file='app.js',log=()=>{}}={}){
 const ast=acorn.parse(src,{ecmaVersion:'latest',sourceType:'script',locations:true});
 const ms=new MagicString(src);
 const parent=new Map();
 (function index(n,p){if(!n||typeof n.type!=='string')return;parent.set(n,p);for(const k of Object.keys(n)){if(k==='loc')continue;const v=n[k];if(Array.isArray(v))v.forEach(c=>c&&typeof c.type==='string'&&index(c,n));else if(v&&typeof v.type==='string')index(v,n)}})(ast,null);
 const isFn=n=>n&&/^(FunctionDeclaration|FunctionExpression|ArrowFunctionExpression)$/.test(n.type);
 const enclosingFn=n=>{let p=parent.get(n);while(p&&!isFn(p))p=parent.get(p);return p||null};
 const fnName=f=>{if(f.id)return f.id.name;const p=parent.get(f);if(p?.type==='VariableDeclarator'&&p.id.type==='Identifier')return p.id.name;return null};
 const asyncFns=new Set(),madeAsync=new Set(),awaited=new Set(),problems=[];
 const ARRAY_CB=/^(map|filter|some|every|find|findIndex|reduce|sort|flatMap|forEach)$/;
 function makeAsync(f,why){
  if(!f){problems.push(`${why}: 함수 밖(맨 위)에서 쓰임`);return}
  if(f.async){asyncFns.add(f);return}
  if(madeAsync.has(f))return;
  if(f.generator){problems.push(`${why}: generator 함수`);return}
  const p=parent.get(f);
  if(p?.type==='CallExpression'&&p.arguments.includes(f)){const nm=p.callee.property?.name||p.callee.name||'';if(ARRAY_CB.test(nm)){problems.push(`${why}: 배열 ${nm} 콜백 안(줄 ${f.loc.start.line})`);return}}
  if(p?.type==='Property'||p?.type==='MethodDefinition'){problems.push(`${why}: 객체 메서드(줄 ${f.loc.start.line})`);return}
  ms.prependLeft(f.start,'async ');madeAsync.add(f);asyncFns.add(f);
  log(`async 로 바꿈: ${fnName(f)||'(이름 없는 함수)'} 줄 ${f.loc.start.line} ← ${why}`);
 }
 function addAwait(call,why){if(awaited.has(call))return;const p=parent.get(call);if(p?.type==='AwaitExpression')return;
  awaited.add(call);ms.prependLeft(call.start,'(await ');ms.appendRight(call.end,')');makeAsync(enclosingFn(call),why)}
 // 1) confirm(...) → uiConfirm(...)
 const calls=[];walk.full(ast,n=>{if(n.type==='CallExpression')calls.push(n)});
 const inUiConfirm=c=>{const f=enclosingFn(c);return f&&fnName(f)==='uiConfirm'};
 for(const c of calls){if(c.callee.type==='Identifier'&&c.callee.name==='confirm'&&!inUiConfirm(c)){ms.overwrite(c.callee.start,c.callee.end,'uiConfirm');addAwait(c,'confirm 줄 '+c.loc.start.line)}}
 // 2) async로 바뀐 이름 있는 함수를 부르는 곳도 await (끝날 때까지 되풀이)
 const byName=new Map();
 for(const c of calls){if(c.callee.type==='Identifier'){const a=byName.get(c.callee.name)||[];a.push(c);byName.set(c.callee.name,a)}}
 const refs=new Map();walk.full(ast,n=>{if(n.type==='Identifier'){const a=refs.get(n.name)||[];a.push(n);refs.set(n.name,a)}});
 let changed=true,done=new Set();
 while(changed){changed=false;
  for(const f of [...madeAsync]){if(done.has(f))continue;done.add(f);changed=true;const nm=fnName(f);if(!nm){continue}
   for(const c of byName.get(nm)||[])addAwait(c,nm+'() 부름');
   // 값으로 넘기는 곳(콜백 등)은 사람이 확인해야 함
   for(const id of refs.get(nm)||[]){const p=parent.get(id);if(p?.type==='CallExpression'&&p.callee===id)continue;if(p?.type==='FunctionDeclaration'&&p.id===id)continue;if(p?.type==='VariableDeclarator'&&p.id===id)continue;
    problems.push(`${nm}: 값으로 쓰임(줄 ${id.loc.start.line}) — 결과가 Promise가 됨`)}}}
 return {code:ms.toString(),changed:madeAsync.size,confirms:calls.filter(c=>c.callee.type==='Identifier'&&c.callee.name==='confirm'&&!inUiConfirm(c)).length,problems};
}

const HOST_CSS=`<style>
/* v3.28.0 Claude판 화면 안 확인·알림 창 */
.host-dlg{border:1px solid #c9d3e0;border-radius:12px;padding:18px 20px;max-width:min(560px,92vw);box-shadow:0 10px 30px rgba(0,0,0,.18)}
.host-dlg::backdrop{background:rgba(15,23,42,.35)}
.host-dlg-msg{white-space:normal;line-height:1.6;max-height:60vh;overflow:auto;margin-bottom:14px;font-size:15px}
.host-badge{display:inline-block;margin-left:8px;padding:2px 8px;border-radius:999px;background:#e8f0fe;color:#0d47a1;font-size:12px;font-weight:600;vertical-align:middle}
</style>`;

function buildPage(html){
 let h=html;
 h=h.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>\s*/i,'');
 h=h.replace(/<!--\s*CSP:[\s\S]*?-->\s*/,'').replace(/<title>[^<]*<\/title>/,'<title>재활계획서 Claude판</title>');
 h=h.replace(/<link rel="manifest"[^>]*>\s*/i,'').replace(/<link rel="(?:icon|apple-touch-icon)"[^>]*>\s*/gi,'').replace(/<meta name="theme-color"[^>]*>\s*/i,'');
 h=h.replace(/<a class="btn small primary" href="\.\/"[^>]*>[\s\S]*?<\/a>\s*/,'');
 h=h.replace(/<a class="btn small" href="office\.html"[^>]*>[\s\S]*?<\/a>\s*/,'');  // v3.28.2: Claude판에는 오피스 화면이 없다
 h=h.replace(/(href|src)="([^"?]+)\?v=[^"]*"/g,'$1="$2"');
 h=h.replace(/<link rel="stylesheet" href="fonts\/[^"]*">\s*/,'');
 h=h.replace(/<\/head>/i,HOST_CSS+'\n</head>');
 h=h.replace(/<script src="hwp-paste\.js"/,'<script src="claude-host.js" defer></script>\n<script src="hwp-paste.js"');
 h=h.replace(/<script src=/g,'<script charset="utf-8" src='); // 스크립트 글자(한글)가 깨지지 않게
 h=h.replace(/(<h1>[^<]*<\/h1>)/,'$1<span class="host-badge">Claude판</span>');
 // 문서 뼈대(<!doctype>·<html>·<head>·<body>)는 아티팩트가 씌우므로 안쪽만 남긴다.
 const head=(/<head>([\s\S]*?)<\/head>/i.exec(h)||[])[1]||'';
 const body=(/<body[^>]*>([\s\S]*?)<\/body>/i.exec(h)||[])[1]||h;
 const headClean=head.replace(/<meta charset[^>]*>/i,'').replace(/<meta name="viewport"[^>]*>/i,'');
 if(!/claude-host\.js/.test(body))throw Error('claude-host.js를 넣을 자리를 찾지 못함');
 return headClean.trim()+'\n'+body.trim()+'\n';
}

function copy(src,dst){fs.mkdirSync(path.dirname(dst),{recursive:true});fs.copyFileSync(src,dst)}
function copyDir(src,dst){for(const e of fs.readdirSync(src,{withFileTypes:true})){const s=path.join(src,e.name),d=path.join(dst,e.name);if(e.isDirectory())copyDir(s,d);else copy(s,d)}}

function main(){
 fs.rmSync(OUT,{recursive:true,force:true});fs.mkdirSync(OUT,{recursive:true});
 const app=fs.readFileSync(path.join(ROOT,'app.js'),'utf8');
 const r=asyncify(app,{log:process.env.VERBOSE?console.log:()=>{}});
 if(r.problems.length){console.error('사람이 확인해야 할 곳:\n- '+r.problems.join('\n- '));if(!process.env.ALLOW_PROBLEMS)process.exit(1)}
 new Function(r.code); // 문법 확인
 fs.writeFileSync(path.join(OUT,'app.js'),r.code);
 for(const f of ['claude-host.js','hwp-paste.js','hwpx-template.js','hwpx-export.js','doctor-letter.js','pro-knowledge.js','document-check.js','theme.css'])copy(path.join(ROOT,f),path.join(OUT,f));
 // 글꼴(Pretendard 92개 파일)은 싣지 않고 컴퓨터 글꼴(맑은 고딕 등)을 쓴다 — 아티팩트 파일 수를 줄임.
 fs.writeFileSync(path.join(OUT,'index.html'),buildPage(fs.readFileSync(path.join(ROOT,'forms.html'),'utf8')));
 const files=[];(function ls(d){for(const e of fs.readdirSync(d,{withFileTypes:true})){const p=path.join(d,e.name);if(e.isDirectory())ls(p);else files.push(path.relative(OUT,p))}})(OUT);
 fs.writeFileSync(path.join(OUT,'files.json'),JSON.stringify(files.filter(f=>f!=='index.html'&&f!=='files.json').sort(),null,1));
 console.log(`Claude판 만듦: ${OUT}\n confirm ${r.confirms}곳 → 화면 안 확인 창, async로 바꾼 함수 ${r.changed}개, 파일 ${files.length}개`);
}
if(require.main===module)main();
module.exports={asyncify,buildPage};
