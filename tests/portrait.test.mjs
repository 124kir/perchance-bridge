import test from 'node:test';
import assert from 'node:assert/strict';
import { createPortraitInterface } from '../portrait-interface.mjs';
import { createGenerationController } from '../generation-controller.mjs';
import { createPerchanceProvider } from '../perchance-provider.mjs';

function fixture(request) {
    const generation = createGenerationController();
    const provider = createPerchanceProvider({
        open: async ({ reference }) => ({ sessionId: reference ? 'reference' : 'text', reference, companionVersion: '0.6.1' }),
        request,
    });
    return { generation, provider, api: createPortraitInterface({ generation, provider }) };
}

test('v1 uses the existing transport with explicit image references and returns images', async () => {
    const calls = [];
    const { api, provider } = fixture(async (prompt, options) => {
        calls.push([prompt, options]);
        return { dataUrl: 'data:image/png;base64,AAAA' };
    });
    const spec = { prompt: 'A fictional astronomer', resolution: '512x512', count: 2,
        references: ['data:image/jpeg;base64,AAAA'] };
    await assert.rejects(api.generate(spec), /bridge-connect/);
    await api.connect({ reference: true });
    assert.equal(api.capabilities().referenceConnected, true);
    assert.equal(api.capabilities().textConnected, false);
    await provider.connect({ reference: false });
    assert.equal(api.capabilities().textConnected, true);
    assert.equal(api.capabilities().referenceConnected, true);
    const progress = [];
    const result = await api.generate({ ...spec, negativePrompt: ' glare ', onProgress: (_, count) => progress.push(count) });
    assert.equal(result.images.length, 2);
    assert.equal(result.cost, null);
    assert.deepEqual(progress, [1, 2]);
    assert.equal(calls.length, 2);
    assert.equal(calls[0][0], spec.prompt);
    assert.equal(calls[0][1].negativePrompt, 'glare');
    assert.equal(calls[0][1].referenceImage, spec.references[0]);
    assert.equal(calls[0][1].transport, 'tab');
    await assert.rejects(api.generate({ ...spec, references: ['https://example.test/a'] }), /bridge-input/);
    const cancellation = new AbortController();
    cancellation.abort();
    await assert.rejects(api.generate({ ...spec, signal: cancellation.signal }), { name: 'AbortError' });
    assert.equal(calls.length, 2);
});

test('Portrait caller abort retains the shared lock until transport settles and suppresses late results', async () => {
    let dispatch;
    const submitted = new Promise(resolve => { dispatch = resolve; });
    let requests = 0;
    const { api, generation } = fixture(async (_, { signal }) => {
        requests++;
        return new Promise(resolve => dispatch({ signal, resolve }));
    });
    await api.connect();
    const cancellation = new AbortController();
    const spec = { prompt: 'Synthetic tower', resolution: '512x512', count: 2 };
    const progress = [];
    const result = api.generate({ ...spec, signal: cancellation.signal, onProgress: image => progress.push(image) });
    const transport = await submitted;
    const reason = new DOMException('Caller cancelled', 'AbortError');
    cancellation.abort(reason);
    assert.equal(transport.signal.reason, reason);
    assert.equal(api.busy(), true);
    assert.throws(() => generation.begin('preparing'), /уже выполняется/);
    transport.resolve({ dataUrl: 'data:image/png;base64,AAAA' });
    await assert.rejects(result, error => error === reason);
    assert.equal(api.busy(), false);
    assert.equal(requests, 1);
    assert.deepEqual(progress, []);
});
