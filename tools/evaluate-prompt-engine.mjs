import { once } from 'node:events';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { open, readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { parseArgs } from 'node:util';
import { BUILTIN_STYLES } from '../presets.mjs';
import { createPromptPipeline, normalizeImageDraft, requestImageDraft } from '../prompt-pipeline.mjs';
import { PROMPT_STRATEGIES } from '../prompt-strategies.mjs';

const { values } = parseArgs({options:{
    output:{type:'string'},
    ollama:{type:'string', default:'ollama'},
    model:{type:'string', multiple:true, default:['qwen2.5:14b','gemma3:12b']},
}});
if (!values.output) throw Error('Provide --output and a new JSONL output path.');

const cases = JSON.parse(await readFile(new URL('../tests/fixtures/prompt-engine-dialogues.json', import.meta.url), 'utf8'));
const limits = Object.freeze({legacy:[1,999,'chars'],flux:[30,80,'words'],
    klein:[40,70,'words'],artDirector:[50,95,'words'],hybrid:[45,75,'words']});
const style = BUILTIN_STYLES.find(s=>s.id==='cinematic');
const normal = await createPromptPipeline({style});
const wordCount = text => text.match(/[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*/g)?.length ?? 0;
const fit = (pipeline, text) => {
    try { return {fits:true, chars:pipeline.prepare(text).composed.length}; }
    catch (error) { return {fits:false, error:error.message}; }
};
const stressStyleChars=1200;
const stressPrefixChars=400;
const stress = await createPromptPipeline({style:{...style,positive:'s'.repeat(stressStyleChars)},prefix:'p'.repeat(stressPrefixChars)});
const stressDraftBudget = 2000 - (stress.prepare('x').composed.length - 1);
const options = Object.freeze({temperature:0, seed:42, num_ctx:4096, num_predict:512});

const reservation = createServer();
reservation.listen(0,'127.0.0.1');
await once(reservation,'listening');
const endpoint = `http://127.0.0.1:${reservation.address().port}`;
await new Promise((resolve,reject)=>reservation.close(error=>error ? reject(error) : resolve()));
const file = await open(values.output,'wx');
let server;
let loadedModel;
let serverError;
let failures=0;
const record = value => file.appendFile(JSON.stringify(value)+'\n');

async function local(path, post, timeout = 120000) {
    const response = await fetch(endpoint+path,{
        method:post ? 'POST' : 'GET',
        headers:post ? {'Content-Type':'application/json'} : undefined,
        body:post ? JSON.stringify(post) : undefined,
        signal:AbortSignal.timeout(timeout),
    });
    if (!response.ok) throw Error(`Ollama ${path}: HTTP ${response.status} ${(await response.text()).slice(0,200)}`);
    return response.json();
}

async function releaseModel() {
    if (!loadedModel) return;
    await local('/api/generate',{model:loadedModel,keep_alive:0,stream:false},10000);
    loadedModel=undefined;
}

try {
    server = spawn(values.ollama,['serve'],{windowsHide:true,stdio:'ignore',env:{
        ...process.env,OLLAMA_HOST:endpoint,OLLAMA_NO_CLOUD:'1',OLLAMA_NOPRUNE:'true',
        OLLAMA_MAX_LOADED_MODELS:'1',OLLAMA_NUM_PARALLEL:'1',
    }});
    server.on('error',error=>{serverError=error;});
    let catalogue;
    const deadline=Date.now()+20000;
    while(!catalogue && Date.now()<deadline) {
        if (serverError) throw serverError;
        if (server.exitCode !== null) throw Error(`Ollama exited with code ${server.exitCode}`);
        try { catalogue=await local('/api/tags',null,1000); } catch { await sleep(250); }
    }
    if (!catalogue) throw Error('Local Ollama did not start.');
    const models=values.model.map(name=>{
        const installed=catalogue.models.find(model=>model.name===name);
        if (!installed) throw Error(`Model ${name} is absent. This script uses installed weights only.`);
        return {name,digest:installed.digest,quantization:installed.details.quantization_level};
    });
    const {version} = await local('/api/version');
    await record({type:'configuration',ollama:version,models,options,strategies:PROMPT_STRATEGIES,
        limits,builtInStyle:style.id,stress:{styleChars:stressStyleChars,prefixChars:stressPrefixChars,availableDraftChars:stressDraftBudget}});
    for (const model of models) {
        console.log(`Starting ${model.name}`);
        loadedModel=model.name;
        for (const scenario of cases) {
            for (const strategy of Object.keys(PROMPT_STRATEGIES)) {
                let raw='';
                let modelReply;
                let answer;
                try {
                    answer = await requestImageDraft({
                        mainApi:'other', maxContext:options.num_ctx, chat:scenario.messages,
                        async generateQuietPrompt({quietPrompt,responseLength}) {
                            modelReply = await local('/api/chat',{model:model.name,
                                messages:[...scenario.messages,{role:'user',content:quietPrompt}],
                                options:{...options,num_predict:responseLength},stream:false,keep_alive:'5m'});
                            raw=modelReply.message?.content ?? '';
                            return raw;
                        },
                    },{mode:null,strategy,tokens:options.num_predict});
                } catch (error) {
                    failures++;
                    await record({type:'error',model:model.name,scenario:scenario.id,strategy,error:error.message,raw});
                    continue;
                }
                const draft=normalizeImageDraft(answer,null);
                const [min,max,unit]=limits[strategy];
                const length=unit==='words'?wordCount(answer):answer.length;
                await record({type:'output',model:model.name,scenario:scenario.id,strategy,raw,draft,
                    stop:modelReply.done_reason,contextTokens:modelReply.prompt_eval_count,generatedTokens:modelReply.eval_count,
                    metrics:{draftChars:draft.length,answerChars:answer.length,words:wordCount(answer),
                        draftTruncated:draft.length<answer.length,withinStrategy:length>=min && length<=max,
                        normal:fit(normal,draft),stress:fit(stress,draft)}});
            }
            console.log(`Completed ${model.name} / ${scenario.id}`);
        }
        await releaseModel();
    }
    await record({type:'completed',attempts:models.length*cases.length*Object.keys(PROMPT_STRATEGIES).length,failures});
    if (failures) process.exitCode=1;
} finally {
    try { await releaseModel(); }
    finally {
        if (server?.pid && server.exitCode===null && server.signalCode===null) {
            const exited=once(server,'exit');
            server.kill();
            await exited;
        }
        await file.close();
    }
}
