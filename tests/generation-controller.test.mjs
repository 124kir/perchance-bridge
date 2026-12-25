import test from 'node:test';
import assert from 'node:assert/strict';
import {createGenerationController} from '../generation-controller.mjs';

test('one operation owns its chat and leases controls until it finishes', () => {
    const changes = [];
    const controller = createGenerationController(operation => changes.push(operation?.phase ?? 'idle'));
    const chat = {id:'scene'};
    const operation = controller.begin('drafting', chat);
    assert.equal(operation.chat, chat);
    assert.throws(() => controller.begin('preparing'), /уже/);
    assert.throws(() => operation.transition('publishing'), /Invalid generation transition/);
    operation.transition('preparing');
    operation.transition('reviewing');
    operation.transition('generating');
    controller.cancel();
    assert.throws(() => operation.check(), {name:'AbortError'});
    assert.throws(() => controller.begin('preparing'), /уже/);
    operation.finish();
    const next = controller.begin('preparing');
    assert.notEqual(next.id, operation.id);
    operation.finish();
    assert.equal(controller.active, next);
    next.finish();
    assert.deepEqual(changes, ['drafting','preparing','reviewing','generating','generating','idle','preparing','idle']);
});

test('cancellation stops the series after an in-progress publication settles', () => {
    const controller = createGenerationController();
    const operation = controller.begin('preparing');
    operation.transition('generating');
    operation.transition('saving');
    operation.transition('publishing');
    operation.record('/first.jpg');
    operation.transition('generating');
    operation.transition('publishing');
    controller.cancel();
    operation.record('/second.jpg');
    assert.equal(operation.completed, 2);
    assert.equal(operation.lastResult, '/second.jpg');
    assert.throws(() => operation.transition('generating'), {name:'AbortError'});
    operation.finish();
    assert.equal(controller.active, null);
});
