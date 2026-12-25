import test from 'node:test';
import assert from 'node:assert/strict';
import {createImageRequest, createPromptPipeline} from '../prompt-pipeline.mjs';

test('snapshot uses the confirmed preparation and survives later edits and settings changes', async () => {
    const style={positive:'ink wash',negative:'glare'};
    const pipeline=await createPromptPipeline({style,prefix:'night',negativePrompt:'blur'});
    style.positive='new style';
    const prepared=pipeline.prepare(' bridge ');
    const settings={resolution:'512x512',seed:42,guidanceScale:7,count:2};
    const request=createImageRequest(prepared,settings,'data:image/png;base64,AAAA');
    settings.seed=123;
    pipeline.prepare('next edit','mist');
    assert.deepEqual(request,{
        prompt:'bridge, ink wash, night',negativePrompt:'blur, glare',resolution:'512x512',
        guidanceScale:7,seed:42,removeBackground:undefined,count:2,referenceImage:'data:image/png;base64,AAAA',
    });
    assert.equal(Object.isFrozen(request),true);
});

test('editor can fix invalid text and validates the transformed negative prompt',async()=>{
    const pipeline=await createPromptPipeline({applyModifications:true,loadModifiers:async()=>({
        applySafeModifications:(prompt,negative)=>({prompt,negative:negative+'x'}),
    })});
    assert.throws(()=>pipeline.prepare(''),/пустой/);
    assert.throws(()=>pipeline.prepare('a'.repeat(2001)),/2000/);
    assert.throws(()=>pipeline.prepare('apple','b'.repeat(1000)),/1000/);
    assert.equal(pipeline.prepare('apple','blur').negative,'blurx');
});
