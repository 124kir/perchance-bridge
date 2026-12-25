import test from 'node:test';
import assert from 'node:assert/strict';
import {createPerchanceProvider} from '../perchance-provider.mjs';

test('Image API and rigen select their capabilities and preserve the wire request', async () => {
    const calls=[];
    const provider=createPerchanceProvider({
        open:async ({reference})=>({sessionId:reference?'ref':'image',reference,companionVersion:'0.6.1'}),
        request:async (...args)=>{ calls.push(args); return {url:'https://example.test/fixture.png'}; },
    });
    const options={transport:'tab'};
    assert.equal(provider.select(options).connection,'disconnected');
    const opening=provider.connect({reference:false});
    assert.equal(provider.select(options).connection,'connecting');
    await opening;
    const api=provider.select(options);
    assert.equal(api.id,'perchance-image-api');
    assert.equal(api.maxCount,8);
    assert.equal(api.capabilities.references,0);
    assert.equal(api.capabilities.cancellation,'stop-waiting');
    assert.equal(provider.select({...options,reference:true}).connection,'reference-mismatch');
    assert.equal(provider.select({transport:'iframe',reference:true}).connection,'reference-unavailable');
    const request={prompt:'bridge',negativePrompt:'mist',seed:42,guidanceScale:7,resolution:'512x512'};
    await api.generate(request,{index:1});
    assert.equal(calls[0][1].channel.sessionId,'image');
    assert.equal(calls[0][1].seed,43);
    await provider.connect({reference:true});
    await assert.rejects(api.generate(request),{code:'channel-not-connected'});
    const reference=provider.select({...options,reference:true});
    assert.equal(reference.id,'perchance-rigen');
    assert.equal(reference.capabilities.references,1);
    assert.equal(reference.capabilities.promptProcessing,'reference-description');
    assert.equal(reference.capabilities.removeBackground,false);
    await reference.generate({...request,referenceImage:'fixture'});
    assert.equal(calls[1][0],request.prompt);
    assert.equal(calls[1][1].negativePrompt,request.negativePrompt);
    assert.equal(calls[1][1].channel.sessionId,'ref');
    assert.equal(calls[1][1].referenceImage,'fixture');
});

test('only a connection failure invalidates the current tab route', async () => {
    let code='companion-busy';
    const provider=createPerchanceProvider({
        open:async()=>({closed:false}),
        request:async()=>{ throw Object.assign(Error(code),{code}); },
    });
    const settings={transport:'tab'};
    await provider.connect({reference:false});
    const route=provider.select(settings);
    assert.equal(route.maxCount,1);
    await assert.rejects(route.generate({prompt:'apple'}),{code});
    assert.equal(provider.select(settings).connection,'ready');
    code='tab-timeout';
    await assert.rejects(route.generate({prompt:'apple'}),{code});
    assert.equal(provider.select(settings).connection,'disconnected');
    assert.equal(provider.select({transport:'iframe'}).connection,'ready');
});
