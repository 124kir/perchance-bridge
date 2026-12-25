import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {once} from 'node:events';
import {mkdtemp,readFile,realpath,rm,writeFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {createServer} from 'node:net';
import {tmpdir} from 'node:os';
import {basename,dirname,join,resolve} from 'node:path';

const [installation, playwrightModule, chrome, tracesPath] = process.argv.slice(2);
if (!installation || !playwrightModule || !chrome) {
    throw Error('Usage: node tests/reliability.browser.mjs <SillyTavern dir> <Playwright module> <Chrome executable> [trace JSON]');
}
const require = createRequire(import.meta.url);
const {chromium} = require(playwrightModule);
const loopback = createServer();
loopback.listen(0,'127.0.0.1');
await once(loopback,'listening');
const port = loopback.address().port;
await new Promise(resolve => loopback.close(resolve));
const base = `http://127.0.0.1:${port}`;
const bridge = '/scripts/extensions/third-party/perchance-bridge';
const avatar = await readFile(new URL('./perchance-apple.jpg', import.meta.url));
const image = 'data:image/jpeg;base64,' + avatar.toString('base64');
const temp = await realpath(tmpdir());
const lab = await mkdtemp(join(temp,'perchance-092-'));
let server, browser;
try {
    const config = join(lab,'config.yaml');
    await writeFile(config,'listen: false\nbrowserLaunch:\n  enabled: false\nextensions:\n  autoUpdate: false\nenableServerPlugins: false\nenableCorsProxy: false\n');
    server = spawn(process.execPath,['server.js','--configPath',config,'--dataRoot',join(lab,'data'),'--port',String(port)],
        {cwd:resolve(installation),windowsHide:true,stdio:['ignore','pipe','pipe']});
    await new Promise((resolve,reject) => {
        let output = '';
        const timer = setTimeout(()=>finish(Error('Isolated SillyTavern did not start.')),60000);
        const finish = error => {
            clearTimeout(timer);
            server.off('exit',onExit);
            error ? reject(error) : resolve();
        };
        const onExit = code => finish(Error(`Isolated SillyTavern exited (${code}): ${output}`));
        server.once('exit',onExit);
        server.once('error',finish);
        server.stderr.on('data',chunk=>{
            output=(output+chunk).slice(-2000);
        });
        server.stdout.on('data',chunk=>{
            output=(output+chunk).slice(-2000);
            if (output.includes(base) && /listening/i.test(output)) finish();
        });
    });
    browser = await chromium.launch({executablePath: chrome,headless:true});
    const page = await browser.newPage({serviceWorkers:'block'});
    const captured = [];
    const imageRequests = [];
    const savedChats = [];
    let responseText = 'Fictional test response about an illustrated scene.';
    page.on('pageerror', e => console.log('PAGE ERROR',e.message));
    page.on('response', r => {
        const path=new URL(r.url()).pathname;
        if(path==='/api/chats/save' || path==='/api/chats/group/save')savedChats.push(r.status());
        if(new URL(r.url()).origin===base && r.status()>=500)console.log('LOCAL HTTP',r.status(),path);
    });
    page.on('console', e => {
        if (e.type() === 'warning' && /token|Perchance/i.test(e.text())) console.log('PAGE WARN',e.text());
    });
    await page.context().route('**/*',async route=>{
        const url=new URL(route.request().url());
        if(url.origin==='https://perchance.org')return route.fulfill({contentType:'text/html',body:'<!doctype html><title>Local companion fixture</title>'});
        if(url.origin!==base)return route.abort();
        if(url.pathname==='/api/horde/status')return route.fulfill({json:{}});
        if(url.pathname==='/api/horde/text-models')return route.fulfill({json:[]});
        if(url.pathname==='/api/extensions/update')return route.fulfill({json:{}});
        if(url.pathname==='/api/extensions/discover'){
            const response=await route.fetch();
            const entries=await response.json();
            return route.fulfill({json:entries.filter(e=>e.type==='system' || e.name==='third-party/perchance-bridge')});
        }
        if(url.pathname==='/api/backends/chat-completions/generate'){
            captured.push(route.request().postDataJSON());
            return route.fulfill({json:{choices:[{index:0,message:{role:'assistant',content:responseText},finish_reason:'stop'}],usage:{prompt_tokens:100,completion_tokens:10,total_tokens:110}}});
        }
        if(url.pathname==='/thumbnail' && url.searchParams.get('type')==='avatar')return route.fulfill({contentType:'image/jpeg',body:avatar});
        return route.continue();
    });
    await page.exposeBinding('captureFixtureImage',(_source,packet)=>imageRequests.push({
        prompt:packet.prompt, negativePrompt:packet.options.negativePrompt,
        hasReference:packet.options.referenceImage?.startsWith('data:image/jpeg;base64,') ?? false,
    }));
    await page.addInitScript(({image,base})=>{
        if(location.origin!==base)return;
        const deliver=(p,fields)=>window.postMessage({api:'perchance-bridge-companion-v2',sessionId:p.sessionId,id:p.id,...fields},location.origin);
        window.addEventListener('message',async event=>{
            const p=event.data;
            if(event.origin!==location.origin || p?.api!=='perchance-bridge-client-v2')return;
            if(p.kind==='init'){
                deliver(p,{kind:'local-ready',version:'0.6.1'});
                setTimeout(()=>deliver(p,{kind:'ready',version:'0.6.1',reference:document.querySelector('#pb_reference_use').checked}),25);
            }
            if(p.kind==='generate'){
                await window.captureFixtureImage(p);
                deliver(p,{kind:'accepted'});
                deliver(p,{kind:'result',result:{ok:true,dataUrl:image}});
            }
        });
    },{image,base});
    await page.goto(base);
    await page.waitForSelector('#perchance_bridge_panel, #pb_generate', {state:'attached',timeout:45000});
    const setup=await page.evaluate(async () => {
        const st=await import('/script.js');
        window.jQuery('#main_api').val('openai').trigger('change');
        st.setOnlineStatus('fixture');
        const c=SillyTavern.getContext();
        c.chatCompletionSettings.openai_max_context=8192;
        const card={name:'Nera Lab',avatar:'nera-lab.png',chat:'Shared scene',description:'Nera has a copper bob and green coat.',first_mes:'',data:{name:'Nera Lab',description:'Nera has a copper bob and green coat.',extensions:{}}};
        c.characters.push(card);
        st.setCharacterId(c.characters.indexOf(card));
        st.setCharacterName(card.name);
        Object.assign(c.extensionSettings.perchance_bridge,{transport:'tab', reviewBeforeSend:false, imageCount:1, styleId:'none', lastPrompt:'stored draft'});
        const user=(mes,extra={})=>({name:'Writer',mes,is_user:true,is_system:false,extra});
        const ai=(mes,extra={})=>({name:'Nera Lab',mes,is_user:false,is_system:false,extra});
        const cliff=ai('CLIFF_MARKER Nera in a green coat watches a city under a giant tree from a cliff.');
        const station=ai('STATION_MARKER Nera studies an old ticket in a station at midnight.');
        const market=user('MARKET_MARKER Nera enters a festive market and reaches for a parcel under paper lanterns.');
        const imageLabel=ai('[Perchance image]',{media:[{url:'/fixture.jpg',type:'image',title:'IMAGE_TITLE_MARKER earlier cliff prompt',source:'generated'}]});
        c.chat.splice(0,c.chat.length,cliff);
        const waitFor=async (condition, label)=>{
            const deadline=Date.now()+10000;
            while(!condition()){
                if(Date.now()>deadline)throw Error('Timed out waiting for '+label);
                await new Promise(resolve=>setTimeout(resolve,25));
            }
        };
        window.lab={c,st,user,ai,cliff,station,market,imageLabel,waitFor};
        return {api:c.mainApi,online:c.onlineStatus,version:document.querySelector('#pb_generate').closest('.inline-drawer')?.querySelector('b')?.textContent};
    });
    console.log('SETUP',JSON.stringify(setup));
    assert.equal(setup.version,'Perchance Bridge 0.9.3');
    const traces={};
    const run=async (label, change, candidate=false)=>{
        const before=captured.length;
        const result=await page.evaluate(async ({change,candidate,bridge})=>{
            const {c,st,cliff,station,market,imageLabel,user,waitFor}=window.lab;
            switch(change){
                case 'market':c.chat.push(station,imageLabel,market);break;
                case 'translated':market.extra.display_text=market.mes;market.mes='MARKET_TRANSLATED Нера с зелёным пальто выходит на праздничный рынок под бумажными фонарями.';break;
                case 'original-view':market.extra.display_text='DISPLAY_MARKER Пользовательский перевод только для отображения';break;
                case 'long':c.chat.splice(1,0,...Array.from({length:90},(_,i)=>user(`FILLER_${i} `+'old story about a stone corridor and dusty lights. '.repeat(45))));break;
                case 'rp':c.setExtensionPrompt('reliability-rp-fixture','RP_MARKER Retain a green coat; use earlier location only when still in the scene.',st.extension_prompt_types.IN_CHAT,0);break;
                case 'imageTitle':imageLabel.extra.media[0].append_title=true;break;
                case 'late':{
                    c.chat.splice(0,c.chat.length,cliff,station);
                    c.eventSource.once(c.eventTypes.GENERATE_AFTER_DATA,()=>c.chat.push(market));
                    break;
                }
            }
            if(change.startsWith('quiet')){
                const {requestChatPrompt}=await import(bridge+'/prompt-builder.mjs');
                const contextSize = change==='quiet-8192' ? 8192 : change==='quiet-one-token' ? 4097 : 4096;
                const context=SillyTavern.getContext();
                context.chatCompletionSettings.openai_max_context=contextSize;
                const originalResponse=context.chatCompletionSettings.openai_max_tokens;
                let result;
                try {
                    result=await requestChatPrompt({...context,generateRawData:undefined},'QUIET_MARKER Illustrate the latest visible scene.',{tokens:change==='quiet-512'?512:4096});
                } catch(error) {
                    result=error.code ?? error.message;
                }
                if(context.chatCompletionSettings.openai_max_tokens!==originalResponse)throw Error('Response settings were not restored');
                const expected=change==='quiet'?'prompt-context-budget':change==='quiet-one-token'?'prompt-empty-context':null;
                if(expected && result!==expected)throw Error(`Expected ${expected}, received ${result}`);
                return result;
            }
            if(change==='raw-last'){
                document.querySelector('#pb_native_mode').value='3';
                document.querySelector('#pb_native_draft').click();
                return document.querySelector('#pb_prompt').value;
            }
            if(!candidate){
                const button=document.querySelector(change==='latest'?'#pb_native_draft':'#pb_draft');
                if(change==='latest')document.querySelector('#pb_native_mode').value='4';
                button.click();
                await waitFor(()=>!button.disabled,'draft controls');
                return document.querySelector('#pb_status').textContent;
            }
            const {requestChatPrompt}=await import(bridge+'/prompt-builder.mjs');
            return requestChatPrompt(SillyTavern.getContext(),'Create a single image prompt in English. Illustrate the latest visually significant scene as the main subject. Start with its setting and current action. Use earlier messages only for established appearance, surroundings and continuity. Return only visual details in one paragraph under 1000 characters.',{tokens:4096});
        },{change,candidate,bridge});
        const batch=captured.slice(before);
        traces[label]=batch;
        const messages=batch[0]?.messages ?? [];
        console.log('MODEL',label,JSON.stringify({result,requests:batch.length,roles:messages.map(m=>m.role).join(','),
            markers:messages.flatMap(m=>JSON.stringify(m).match(/(?:CLIFF|STATION|MARKET|IMAGE_TITLE|DISPLAY|RP|QUIET)_MARKER|MARKET_TRANSLATED|\[Perchance image\]|FILLER_\d+|PB_IMAGE_TASK/g) ?? [])}));
        return batch;
    };
    const first=await run('cliff baseline','cliff');
    const second=await run('market baseline','market');
    const alt=await run('market candidate','same',true);
    const translated=await run('translated mes','translated');
    const display=await run('different display_text','original-view');
    await run('native last template','latest');
    const rp=await run('native in-chat RP injection','rp');
    const title=await run('enabled media title','imageTitle');
    const long=await run('long history','long');
    const late=await run('market arrives after context assembly','late');
    const quiet=await run('native quiet fallback','quiet');
    const quietOne=await run('native quiet with one token for context','quiet-one-token');
    const quietSmall=await run('native quiet with smaller response','quiet-512');
    const quietContext=await run('native quiet with larger context','quiet-8192');
    await run('raw last without model','raw-last');
    if (tracesPath) await writeFile(tracesPath,JSON.stringify(traces,null,2),{flag:'wx'});
    for (const sample of [first,second,alt,translated,display,rp,title,long,late,quietSmall,quietContext])assert.equal(sample.length,1);
    const text=sample=>JSON.stringify(sample[0].messages);
    assert.match(text(second),/MARKET_MARKER/);
    assert.match(text(second),/\[Perchance image\]/);
    assert.doesNotMatch(text(second),/IMAGE_TITLE_MARKER/);
    assert.deepEqual(second[0].messages.slice(0,-1),alt[0].messages.slice(0,-1));
    assert.match(second[0].messages.at(-1).content,/current or most recent visually significant scene/);
    assert.match(alt[0].messages.at(-1).content,/latest visually significant scene as the main subject/);
    assert.match(text(translated),/MARKET_TRANSLATED/);
    assert.doesNotMatch(text(display),/DISPLAY_MARKER/);
    assert.match(text(rp),/RP_MARKER/);
    assert.match(text(title),/IMAGE_TITLE_MARKER/);
    assert.doesNotMatch(text(long),/CLIFF_MARKER/);
    assert.match(text(long),/MARKET_TRANSLATED/);
    assert.doesNotMatch(text(late),/MARKET_TRANSLATED/);
    assert.equal(quiet.length,0);
    assert.equal(quietOne.length,0);
    assert.match(text(quietSmall),/MARKET_TRANSLATED/);
    assert.match(text(quietContext),/MARKET_TRANSLATED/);
    assert.equal(traces['raw last without model'].length,0);
    const proof=async()=>await page.evaluate(async () => {
        const {c,waitFor}=window.lab;
        document.querySelector('#pb_connect').click();
        await waitFor(()=>!document.querySelector('#pb_connect').disabled,'Image API connection');
        const before=c.chat.length;
        const beforeSettings=JSON.stringify(c.extensionSettings.perchance_bridge);
        const editor=document.querySelector('#pb_prompt');
        editor.value='unsaved draft';
        document.querySelector('#pb_test').click();
        await waitFor(()=>!document.querySelector('#pb_test').disabled,'diagnostic image');
        const sample={chat: c.chat.length-before,editor:editor.value,settingsPreserved:beforeSettings===JSON.stringify(c.extensionSettings.perchance_bridge),preview:document.querySelector('#pb_preview').getAttribute('src'),status:document.querySelector('#pb_status').textContent};
        const transfer=new DataTransfer();
        transfer.items.add(new File(['{"styles":[{}]}'],'bad.json',{type:'application/json'}));
        const styleImport=document.querySelector('#pb_import');
        styleImport.files=transfer.files;
        styleImport.dispatchEvent(new Event('change'));
        await waitFor(()=>!styleImport.disabled,'invalid style import');
        const invalidImportPreserved=beforeSettings===JSON.stringify(c.extensionSettings.perchance_bridge);
        const normal=await c.executeSlashCommandsWithOptions('/perchance a copper clock in a station');
        const ordinaryImage=c.chat.at(-1)?.extra?.media?.[0]?.url;
        document.querySelector('#pb_reference_use').checked=true;
        document.querySelector('#pb_connect').click();
        await waitFor(()=>!document.querySelector('#pb_connect').disabled,'rigen connection');
        const reference=await c.executeSlashCommandsWithOptions('/perchance a green coat at a festival market');
        return {sample,invalidImportPreserved,normal:normal?.pipe,ordinaryImage,reference:reference?.pipe,referenceImage:c.chat.at(-1)?.extra?.media?.[0]?.url,status:document.querySelector('#pb_status').textContent,additions:c.chat.length-before};
    });
    const result=await proof();
    const sample={...result.sample,preview:result.sample.preview?.slice(0,22)};
    console.log('IMAGES',JSON.stringify({...result,sample,imageRequests,savedChats}));
    assert.equal(sample.chat,0);
    assert.equal(sample.editor,'unsaved draft');
    assert.equal(sample.settingsPreserved,true);
    assert.equal(result.invalidImportPreserved,true);
    assert.match(sample.preview,/^data:image\/jpeg/);
    assert.equal(result.additions,2);
    assert.match(result.ordinaryImage,/^\/user\/images\//);
    assert.match(result.referenceImage,/^\/user\/images\//);
    assert.deepEqual(savedChats,[200,200]);
    assert.deepEqual(imageRequests.map(i=>i.hasReference),[false,false,true]);

    await page.evaluate(()=>{
        const {c}=window.lab;
        c.extensionSettings.perchance_bridge.reviewBeforeSend=true;
        document.querySelector('#pb_prompt').value='x'.repeat(2100);
        const button=document.querySelector('#pb_generate');
        button.dispatchEvent(new Event('click'));
        button.dispatchEvent(new Event('click'));
    });
    const review=page.locator('dialog[open]').filter({has:page.locator('#pb_review_prompt')});
    await review.locator('#pb_review_prompt').waitFor();
    assert.match(await review.locator('#pb_review_error').textContent(),/2000/);
    assert.match(await review.locator('#pb_review_summary').textContent(),/processing happens in Perchance/);
    await review.locator('.popup-button-ok').click();
    assert.equal(await review.isVisible(),true);
    assert.equal(imageRequests.length,3);
    await review.locator('#pb_review_prompt').fill('stone bridge under lanterns');
    await review.locator('#pb_review_negative').fill(' mist ');
    const approved=await review.locator('#pb_review_final').inputValue();
    const approvedNegative=await review.locator('#pb_review_final_negative').inputValue();
    assert.equal(approvedNegative,'mist');
    await review.locator('.popup-button-ok').click();
    await page.waitForFunction(()=>!document.querySelector('#pb_generate').disabled);
    assert.equal(imageRequests.length,4);
    assert.deepEqual(imageRequests[3],{prompt:approved,negativePrompt:approvedNegative,hasReference:true});

    responseText='   ';
    const modelCalls=captured.length;
    await page.evaluate(()=>{
        window.lab.emptyRecovery=window.lab.c.executeSlashCommandsWithOptions('/perchance-chat');
    });
    await review.locator('#pb_review_prompt').waitFor();
    assert.equal(await review.locator('#pb_review_prompt').inputValue(),'');
    assert.equal(imageRequests.length,4);
    await review.locator('#pb_review_prompt').fill('manual sketch of a lighthouse');
    await review.locator('.popup-button-ok').click();
    await page.evaluate(()=>window.lab.emptyRecovery);
    assert.equal(captured.length,modelCalls+1);
    assert.equal(imageRequests.length,5);
    assert.equal(imageRequests[4].prompt,'manual sketch of a lighthouse');
    assert.deepEqual(savedChats,[200,200,200,200]);
    console.log('REVIEW',JSON.stringify({oversizedPromptCorrected:true,duplicateStartBlocked:true,
        payloadMatchesPreview:true,emptyModelRecovered:true,imageRequests:imageRequests.length,savedChats}));
}finally{
    try { await browser?.close(); }
    finally {
        if (server?.exitCode === null && server.signalCode === null && server.pid) {
            const exited = once(server,'exit');
            server.kill();
            await exited;
        }
        const resolvedLab = await realpath(lab);
        if (dirname(resolvedLab) === temp && basename(resolvedLab).startsWith('perchance-092-')) {
            await rm(resolvedLab,{recursive:true,maxRetries:3,retryDelay:100});
        }
    }
}
