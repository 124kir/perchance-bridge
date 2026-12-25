import { generateImages } from './generation-controller.mjs';
import { createImageRequest, createPromptPipeline } from './prompt-pipeline.mjs';

const referencePattern = /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/;

// Public v1 interface for same-origin extensions. The caller reviews the text
// and owns the returned images. Bridge owns the operation and transport.
export function createPortraitInterface({ generation, provider, onDiagnostic }) {
    const select = reference => provider.select({ transport: 'tab', reference, portrait: true });
    const busy = () => Boolean(generation.active || provider.connecting);
    return Object.freeze({
        version: 1,
        capabilities() {
            const text = select(false);
            const reference = select(true);
            return {
                resolutions: [...text.capabilities.resolutions],
                maxCount: 8,
                maxReferences: reference.capabilities.references,
                textConnected: text.connection === 'ready',
                referenceConnected: reference.connection === 'ready',
            };
        },
        busy,
        async connect({ reference = false } = {}) {
            if (busy()) throw Error('bridge-busy');
            if (select(reference).connection === 'ready') return;
            await provider.connect({ reference, onDiagnostic, portrait: true });
        },
        async generate({ prompt, negativePrompt = '', resolution, references = [], count = 1, signal, onProgress }) {
            if (busy()) throw Error('bridge-busy');
            if (typeof prompt !== 'string' || !prompt.trim() || prompt.length > 2000 ||
                typeof negativePrompt !== 'string' || negativePrompt.length > 1000 ||
                !Array.isArray(references) || references.length > 1 ||
                references.some(value => typeof value !== 'string' || value.length > 7_000_000 ||
                    !referencePattern.test(value)) ||
                !Number.isInteger(count) || count < 1 || count > 8) throw Error('bridge-input');

            const route = select(references.length > 0);
            if (!route.capabilities.resolutions.includes(resolution)) throw Error('bridge-input');
            if (route.connection !== 'ready') throw Error('bridge-connect');
            if (count > route.maxCount) throw Error('bridge-companion');

            const operation = generation.begin('preparing', null, { signal });
            const referenceImage = references[0];
            try {
                // The caller already composed and approved the portrait. Use
                // the shared preparation path without chat styles or modifiers.
                const pipeline = await createPromptPipeline({});
                operation.check();
                const request = createImageRequest(pipeline.prepare(prompt, negativePrompt), { resolution, count }, referenceImage);
                const images = [];
                for await (const { result } of generateImages(operation, request.count, {
                    generate: index => route.generate(request, { index, signal: operation.signal, onDiagnostic }),
                })) {
                    const image = { dataUrl: result.dataUrl, url: result.url };
                    images.push(image);
                    onProgress?.(image, images.length);
                    operation.check();
                }
                return { images, cost: null };
            } catch (error) {
                operation.check();
                if (error?.code === 'channel-not-connected') throw Error('bridge-connect', { cause: error });
                throw error;
            } finally { operation.finish(); }
        },
    });
}
