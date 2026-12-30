import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { answerQuestion, askConfirm, askText, cancelQuestions, textProblem, useAskStore } from '../src/store/askStore.ts';

const shown = () => useAskStore.getState().list[0];

describe('questions', () => {
  it('wait for each other, and leaving the page answers all of them with no', async () => {
    const first = askConfirm({ title: 'A', yes: 'Yes' });
    const second = askText({ title: 'B', yes: 'Yes', label: 'Reason' });
    assert.equal(shown().question.title, 'A');
    cancelQuestions();
    assert.equal(await first, false);
    assert.equal(await second, null);
    assert.equal(shown(), undefined);
  });

  it('give every answer to the right question', async () => {
    const first = askConfirm({ title: 'A', yes: 'Yes' });
    const second = askText({ title: 'B', yes: 'Yes', label: 'Reason' });
    answerQuestion(shown().id, '');
    assert.equal(await first, true);
    assert.equal(shown().question.title, 'B');
    answerQuestion(shown().id, '  Wrong weight ');
    assert.equal(await second, 'Wrong weight');
  });

  it('take only the first answer of a double click', async () => {
    const first = askConfirm({ title: 'A', yes: 'Yes' });
    const second = askConfirm({ title: 'B', yes: 'Yes' });
    const { id } = shown();
    answerQuestion(id, '');
    answerQuestion(id, '');
    assert.equal(await first, true);
    assert.equal(shown().question.title, 'B');
    answerQuestion(shown().id, null);
    assert.equal(await second, false);
  });

  it('tell what is wrong with the typed text', () => {
    const q = { title: 'A', yes: 'Yes', label: 'Reason' };
    assert.equal(textProblem(q, ''), null);
    assert.equal(textProblem({ ...q, required: true }, '   '), 'Please write a reason');
    assert.equal(textProblem({ ...q, required: true }, 'Wrong weight'), null);
    assert.equal(textProblem({ ...q, mustEqual: '12' }, '11'), 'The number is not the same');
    assert.equal(textProblem({ ...q, mustEqual: '12' }, ''), 'The number is not the same');
    assert.equal(textProblem({ ...q, mustEqual: '12' }, ' 12 '), null);
  });
});
