import {composeNegative, composePrompt} from './presets.mjs';
import {requestChatPrompt} from './prompt-builder.mjs';
import {promptStrategy} from './prompt-strategies.mjs';

const unchanged = (prompt, negative) => ({prompt, negative});

/** Source chat stays with SillyTavern's context builder. Only its draft reaches the editor. */
export function requestImageDraft(context, {mode, strategy, tokens, onDiagnostic, assertActive}) {
    if (mode === 3) {
        return [...context.chat].reverse().find(m => !m.is_system && typeof m.mes === 'string' && m.mes.trim())?.mes;
    }
    let instruction = promptStrategy(strategy);
    if (mode === 'cast') {
        instruction += ' Show all visually relevant characters together in one group composition. Describe each person distinctly and their positions relative to one another.';
    } else if (typeof mode === 'number') {
        const template = context.extensionSettings.sd?.prompts?.[mode];
        if (!template) throw Error('Шаблон Image Generation не загружен. Открой настройки штатного расширения.');
        instruction = context.substituteParams(String(template));
    }
    return requestChatPrompt(context, instruction, {tokens, onDiagnostic, assertActive});
}

export function normalizeImageDraft(answer, mode) {
    const text = String(answer || '');
    if (mode !== 3) return text.replace(/^```(?:\w+)?\s*|```$/g, '').trim().slice(0, 1700);
    const prompt = text.trim();
    if (prompt.length > 2000) throw Error('Последнее сообщение длиннее 2000 символов. Используй режим с подготовкой промпта.');
    return prompt;
}

/** Creates an editor session with a fixed style and one preparation path for preview and submission. */
export async function createPromptPipeline({
    style, prefix, negativePrompt = '', diagnosticOnly = false, applyModifications = false,
    loadModifiers,
}) {
    const selectedStyle = Object.freeze({...style});
    const initialNegative = diagnosticOnly ? '' : composeNegative(negativePrompt, selectedStyle);
    let modify = unchanged;
    if (applyModifications && loadModifiers) {
        try {
            const optional = await loadModifiers();
            if (typeof optional?.applySafeModifications === 'function') modify = optional.applySafeModifications;
        } catch { /* The local extension is optional. */ }
    }
    let lastPrepared;
    return Object.freeze({
        initialNegative,
        prepare(description, negativeInput = initialNegative) {
            const prompt = description.trim();
            const inputNegative = negativeInput.trim();
            if (lastPrepared?.prompt === prompt && lastPrepared.inputNegative === inputNegative) return lastPrepared;
            if (inputNegative.length > 1000) throw Error('Негативный промпт длиннее 1000 символов.');
            let modified;
            try { modified = modify(prompt, inputNegative); }
            catch { modified = unchanged(prompt, inputNegative); }
            const negative = modified.negative.trim();
            if (negative.length > 1000) throw Error('Негативный промпт длиннее 1000 символов.');
            const composed = composePrompt(modified.prompt, selectedStyle, prefix);
            lastPrepared = Object.freeze({prompt, inputNegative, negative, composed});
            return lastPrepared;
        },
    });
}

/** The provider receives only the confirmed text, image parameters and optional appearance reference. */
export function createImageRequest(prepared, {resolution, guidanceScale, seed, removeBackground, count}, referenceImage) {
    return Object.freeze({
        prompt: prepared.composed,
        negativePrompt: prepared.negative,
        resolution, guidanceScale, seed, removeBackground, count, referenceImage,
    });
}
