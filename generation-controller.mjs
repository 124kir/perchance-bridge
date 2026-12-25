const transitions = {
    drafting: ['preparing'],
    preparing: ['reviewing', 'generating'],
    reviewing: ['generating'],
    generating: ['saving', 'publishing'],
    saving: ['publishing'],
    publishing: ['generating'],
};

/** Owns one operation at a time. The owner releases it after pending work settles. */
export function createGenerationController(onChange = () => {}) {
    let active = null;
    let cancellation = null;
    let nextId = 0;
    return Object.freeze({
        get active() { return active; },
        begin(phase, chat = null, { signal } = {}) {
            signal?.throwIfAborted();
            if (active) throw Error('Генерация или подготовка промпта уже выполняется');
            if (!['drafting', 'preparing', 'saving'].includes(phase)) throw Error('Invalid initial generation phase');
            const controller = new AbortController();
            const abort = () => controller.abort(signal.reason);
            let currentPhase = phase;
            const results = [];
            const operation = Object.freeze({
                id: ++nextId,
                chat,
                signal: controller.signal,
                get phase() { return currentPhase; },
                get completed() { return results.length; },
                get lastResult() { return results.at(-1) || ''; },
                check() {
                    controller.signal.throwIfAborted();
                    if (active !== operation) throw Error('Generation operation is no longer active');
                },
                transition(next) {
                    operation.check();
                    if (next === currentPhase) return;
                    if (!transitions[currentPhase]?.includes(next)) {
                        throw Error(`Invalid generation transition: ${currentPhase} → ${next}`);
                    }
                    currentPhase = next;
                    onChange(active);
                },
                record(src) {
                    // A publication started before cancellation can still complete.
                    if (active !== operation || currentPhase !== 'publishing') throw Error('No publication in progress');
                    results.push(src);
                },
                finish() {
                    if (active !== operation) return;
                    signal?.removeEventListener('abort', abort);
                    active = null;
                    cancellation = null;
                    onChange(null);
                },
            });
            active = operation;
            cancellation = controller;
            signal?.addEventListener('abort', abort, { once: true });
            onChange(active);
            return operation;
        },
        cancel() {
            if (!active || active.signal.aborted) return;
            // Keep ownership until the current await has settled. In particular,
            // cancelling a save cannot undo a write already accepted by the host.
            const operation = active;
            cancellation.abort();
            onChange(active);
            return operation;
        },
    });
}

/** Shared serial dispatch for both chat publication and caller-owned portraits. */
export async function* generateImages(operation, count, { isCurrent = () => true, generate }) {
    for (let index = 0; index < count; index++) {
        operation.check();
        if (!isCurrent()) break;
        operation.transition('generating');
        const result = await generate(index);
        operation.check();
        yield { index, result };
    }
}

/** Retains published results if a later image fails or is cancelled. */
export async function runImageBatch(operation, count, {isCurrent, generate, save, publish}) {
    for await (const { index, result } of generateImages(operation, count, { isCurrent, generate })) {
        operation.transition('saving');
        const image = await save(result);
        // Cancellation after a completed save suppresses any new publication.
        operation.transition('publishing');
        const keepGoing = await publish(image, index);
        operation.record(image.src);
        operation.check();
        if (!keepGoing) break;
    }
    return operation.lastResult;
}
