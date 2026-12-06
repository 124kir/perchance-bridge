import test from 'node:test';
import assert from 'node:assert/strict';
import { PROMPT_STRATEGIES, promptStrategy } from '../prompt-strategies.mjs';
import { requestChatPrompt } from '../prompt-builder.mjs';

test('all five strategies reach the text model and preserve the dialogue', async () => {
    assert.deepEqual(Object.keys(PROMPT_STRATEGIES), ['legacy', 'flux', 'klein', 'artDirector', 'hybrid']);
    for (const [id, instruction] of Object.entries(PROMPT_STRATEGIES)) {
        let received;
        const c = { mainApi:'other', chat:[{mes:'A fictional festival market'}], generateQuietPrompt:async args => { received = args; return 'A market scene'; } };
        assert.equal(await requestChatPrompt(c, promptStrategy(id)), 'A market scene');
        assert.equal(received.quietPrompt, instruction);
        assert.equal(c.chat[0].mes, 'A fictional festival market');
    }
});

test('unknown saved strategies fall back to the original instruction', () => {
    for (const id of [undefined, '', 'unknown', '__proto__']) assert.equal(promptStrategy(id), PROMPT_STRATEGIES.legacy);
    assert.match(PROMPT_STRATEGIES.legacy, /under 1000 characters/);
});
