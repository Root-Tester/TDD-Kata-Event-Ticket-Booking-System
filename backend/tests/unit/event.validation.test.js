import {test} from 'node:test';
import assert from 'node:assert/strict';
import {validateEventName} from '../../src/modules/events/event.validation.js';
import {validateEventCode} from '../../src/modules/events/event.validation.js';

test('test should accept a non-empty event name', () => {
    assert.equal(validateEventName('Tech Conference'), true);
});

test('test should reject an empty event name', () => {
    assert.equal(validateEventName(''), false);
});

test('test should reject an event name with only whitespace', () => {
    assert.equal(validateEventName('   '), false);
});

test('should accept a valid event code', () => {
    assert.equal(validateEventCode('EVT-7K4M9Q2PXA'), true);
});

test('should reject an event code with incorrect prefix', () => {
    assert.equal(validateEventCode('ABC-7K4M9Q2PXA'), false);
});

test('should reject an event code with incorrect length', () => {
    assert.equal(validateEventCode('EVT-7K4M9Q'), false);
});

test('should reject lowercase event code', () => {
    assert.equal(validateEventCode('EVT-7k4m9q2pxa'), false);
});

test('should reject ambiguous characters', () => {
    assert.equal(validateEventCode('EVT-7K4M9Q2PO'), false);
});