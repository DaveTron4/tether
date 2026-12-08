import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fill, firstName, lastFour, render, templateFor, validateTemplates, DEFAULT_TEMPLATES } from './reminderTemplates.js';
import { inSendWindow } from '../services/reminder.service.js';

test('fills known placeholders and leaves unknown ones', () => {
    assert.equal(fill('Hi {customer_first_name}, {nope}', { customer_first_name: 'Ana' }), 'Hi Ana, {nope}');
});

test('a store\'s own wording replaces the default; empty falls back', () => {
    assert.deepEqual(templateFor('bill_due', { bill_due: { subject: 'Pay up', body: '  ' } }), {
        subject: 'Pay up', body: DEFAULT_TEMPLATES.bill_due.body,
    });
    assert.deepEqual(templateFor('repair_ready', null), DEFAULT_TEMPLATES.repair_ready);
});

test('validates custom wording', () => {
    assert.equal(validateTemplates({ bill_due: { subject: 'ok', body: null } }), null);
    assert.match(validateTemplates({ party: {} })!, /Unknown reminder/);
    assert.match(validateTemplates({ bill_due: { subject: 'a\nb' } })!, /one line/);
    assert.match(validateTemplates({ bill_due: { body: 'x'.repeat(2001) } })!, /at most/);
});

test('render adds the store footer and unsubscribe link, and escapes HTML', () => {
    const email = render({ subject: 'Hi {x}', body: 'Line <b>1</b>\n\nLine 2' }, { x: 'there' },
        { name: 'Joe\'s Phones', phone: '555', address: null, unsubscribeUrl: 'https://app/unsubscribe?token=t' });
    assert.equal(email.subject, 'Hi there');
    assert.match(email.text, /Joe's Phones · 555/);
    assert.match(email.text, /Stop these emails: https:\/\/app\/unsubscribe\?token=t$/);
    assert.match(email.html, /Line &lt;b&gt;1&lt;\/b&gt;/);
    assert.equal((email.html.match(/<p style="margin:0 0 14px">/g) ?? []).length, 2);
});

test('names and account numbers', () => {
    assert.equal(firstName('  Maria  Lopez '), 'Maria');
    assert.equal(firstName(''), 'there');
    assert.equal(lastFour('4045550123'), '0123');
    assert.equal(lastFour(null), '----');
});

test('send hours, including windows past midnight', () => {
    assert.equal(inSendWindow(9, 9, 20), true);
    assert.equal(inSendWindow(20, 9, 20), false);
    assert.equal(inSendWindow(8, 9, 20), false);
    assert.equal(inSendWindow(23, 20, 8), true);
    assert.equal(inSendWindow(3, 20, 8), true);
    assert.equal(inSendWindow(12, 20, 8), false);
    assert.equal(inSendWindow(23, 0, 24), true);
});
