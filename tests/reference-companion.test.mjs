import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFile} from 'node:fs/promises';
const code=await readFile(new URL('../perchance-companion.user.js',import.meta.url),'utf8');
test('reference iframe sends image via site controls and returns generated image once',async()=>{
 const session='a'.repeat(32),id='b'.repeat(32),listeners=new Map(),storage=new Map(),events=[];
 const elements={};
 const make=(id,value='')=>elements[id]={id,value,disabled:false,dispatchEvent(){},click(){},getAttribute(){return ''}};
 const prompt=make('promptInput'),input=make('fileInput'),button=make('genBtn'),grid=make('resultsGrid');
 for(const id of ['negInput','styleInput','refModeInput','refStrengthInput','guidanceInput','seedInput'])make(id);
 const preview={complete:true,naturalWidth:512,getAttribute:()=> 'data:image/png;base64,AAAA'};
 let generated=false;
 input.dispatchEvent=()=>events.push('reference-input');
 grid.querySelectorAll=()=>generated?[{complete:true,naturalWidth:512,src:'data:image/png;base64,AAAA'}]:[];
 button.click=()=>{events.push('generate');generated=true;};
 const size={textContent:'Square 1:1',click(){events.push('size');}};
 const document={readyState:'complete',referrer:'https://perchance.org/rigen',
  querySelector(sel){if(sel==='#refPreview')return preview;if(sel==='#clearRefBtn')return null;return elements[sel.slice(1)]||null;},
  querySelectorAll(sel){return sel==='#sizeSeg button'?[size]:[];},
  getElementById:id=>elements[id],addEventListener(){}};
 const loc=new URL('https://c55253ccc7ba7b68505c6a5a13389daa.perchance.org/rigen?pbSession='+session+'&pbReturnOrigin=http%3A%2F%2F192.168.31.213%3A8000');
 const win={parent:{},top:{},addEventListener(){}};win.parent=win.top;
 const context={window:win,location:loc,document,URL,URLSearchParams,Date,Uint8Array,atob,Event:class{constructor(type){this.type=type;}},File:class{},DataTransfer:class{constructor(){this.files=[];this.items={add:file=>this.files.push(file)};}},setTimeout:fn=>queueMicrotask(fn),
 GM_setValue:(k,v)=>{storage.set(k,v);events.push(v);},GM_deleteValue:k=>storage.delete(k),
 GM_addValueChangeListener:(k,cb)=>{listeners.set(k,cb);return 1;},GM_removeValueChangeListener(){}};
 vm.runInNewContext(code,context);
 const cb=listeners.get('perchance-bridge-v2:'+session+':request');assert.ok(cb);
 cb('',null,{kind:'generate',id,prompt:'portrait',sentAt:Date.now(),options:{referenceImage:'data:image/png;base64,AAAA',resolution:'512x512',guidanceScale:7}},true);
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(prompt.value,'portrait');assert.equal(elements.refModeInput.value,'face');assert.equal(events.filter(e=>e==='generate').length,1);
 const result=events.find(e=>e?.kind==='result');assert.equal(result.id,id);assert.equal(result.result.dataUrl,'data:image/png;base64,AAAA');assert.equal(storage.size,0);
});
test('reference channel waits for late Perchance controls before announcing readiness',()=>{
 const session='a'.repeat(32),listeners=new Map(),events=[];let callback,available=false,disconnects=0;
 const elements=Object.fromEntries(['fileInput','promptInput','genBtn','resultsGrid'].map(id=>[id,{}]));
 const document={readyState:'complete',documentElement:{},referrer:'https://perchance.org/',querySelector:s=>available?elements[s.slice(1)]||null:null,addEventListener(){}};
 const win={parent:{},top:{}};win.parent=win.top;
 const context={window:win,location:new URL('https://c55253ccc7ba7b68505c6a5a13389daa.perchance.org/rigen?pbSession='+session+'&pbReturnOrigin=http%3A%2F%2Flocalhost%3A8000'),document,URL,URLSearchParams,Date,
 MutationObserver:class{constructor(cb){callback=cb;}observe(){}disconnect(){disconnects++;}},
 GM_setValue:(k,v)=>events.push(v),GM_deleteValue(){},GM_addValueChangeListener:(k,cb)=>{listeners.set(k,cb);return 1;},GM_removeValueChangeListener(){}};
 vm.runInNewContext(code,context);
 assert.equal(events.some(e=>e.kind==='ready'),false);
 available=true;callback();callback();
 assert.equal(events.filter(e=>e.kind==='ready').length,1);
 assert.equal(events.find(e=>e.kind==='ready').reference,true);
 assert.equal(disconnects,1);
});

test('reference adapter reports busy after cancellation until the previous image finishes',()=>{
 const session='a'.repeat(32),first='b'.repeat(32),second='c'.repeat(32),third='d'.repeat(32),listeners=new Map(),events=[],timers=[];
 const elements={};for(const id of ['fileInput','promptInput','genBtn','resultsGrid','negInput','styleInput','refModeInput','refStrengthInput','guidanceInput','seedInput'])elements[id]={value:'',disabled:false,dispatchEvent(){},click(){}};
 let generated=false;elements.resultsGrid.querySelectorAll=()=>generated?[{complete:true,naturalWidth:512,src:'data:image/png;base64,AAAA'}]:[];
 const preview={complete:true,naturalWidth:512,getAttribute:()=> 'data:image/png;base64,AAAA'};
 const document={readyState:'complete',referrer:'https://perchance.org/rigen',querySelector:s=>s==='#refPreview'?preview:elements[s.slice(1)]||null,querySelectorAll:()=>[{textContent:'Square 1:1',click(){}}],getElementById:id=>elements[id]};
 const win={parent:{},top:{}};win.parent=win.top;
 const context={window:win,location:new URL('https://c55253ccc7ba7b68505c6a5a13389daa.perchance.org/rigen?pbSession='+session+'&pbReturnOrigin=http%3A%2F%2Flocalhost%3A8000'),document,URL,URLSearchParams,Date,Uint8Array,atob,Event:class{},File:class{},DataTransfer:class{constructor(){this.files=[];this.items={add:f=>this.files.push(f)};}},setTimeout:fn=>timers.push(fn),GM_setValue:(k,v)=>events.push(v),GM_deleteValue(){},GM_addValueChangeListener:(k,cb)=>{listeners.set(k,cb);return 1;},GM_removeValueChangeListener(){}};
 vm.runInNewContext(code,context);const send=p=>listeners.get('perchance-bridge-v2:'+session+':request')('',null,{...p,sentAt:Date.now()},true);
 const request=id=>({kind:'generate',id,prompt:'portrait',options:{referenceImage:'data:image/png;base64,AAAA',resolution:'512x512'}});
 send(request(first));send({kind:'cancel',id:first});send(request(second));
 assert.ok(events.some(e=>e.kind==='busy'&&e.id===second));
 generated=true;timers.shift()();assert.equal(events.some(e=>e.kind==='result'&&e.id===first),false);
 send(request(third));assert.ok(events.some(e=>e.kind==='accepted'&&e.id===third));
});
