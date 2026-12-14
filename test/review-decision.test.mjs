import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';

function run(args = [], input = '') {
  return spawnSync(process.execPath, ['examples/review-decision.mjs', ...args], {
    cwd: new URL('../', import.meta.url), encoding: 'utf8', input,
  });
}

test('the sample draft needs approval even though its score meets the threshold', () => {
  const { status, stdout, stderr } = run();
  assert.equal(status, 0, stderr);
  assert.match(stdout, /agent-response-high-confidence\.json: Human review recommended\. Confidence 0\.94 meets 0\.70\. requires_approval is true\./);
  assert.match(stdout, /No action taken\. Template approval steps do not block writes\./);
  assert.doesNotMatch(stdout, /stakeholder@example\.com/);
});

test('the sample research result needs review even without an approval request', () => {
  const { status, stdout, stderr } = run();
  assert.equal(status, 0, stderr);
  assert.match(stdout, /agent-response-low-confidence\.json: Human review recommended\. Confidence 0\.45 is below 0\.70\./);
});

function preview(response) {
  const { status, stdout, stderr } = run(['-'], JSON.stringify(response));
  assert.equal(status, 0, stderr);
  return stdout;
}

test('0.70 meets the threshold, but a value just below it does not', () => {
  assert.match(preview({ confidence: 0.70 }), /No review flag\. Confidence 0\.7 meets 0\.70\./);
  assert.match(preview({ confidence: 0.699 }), /Human review recommended\. Confidence 0\.699 is below 0\.70\./);
});

test('zero is a valid low score and does not hide the approval flag', () => {
  const output = preview({ confidence: 0, requires_approval: true });
  assert.match(output, /Human review recommended\. Confidence 0 is below 0\.70\. requires_approval is true\./);
});

test('missing confidence is not replaced with classification confidence', () => {
  const output = preview({ classification_confidence: 1 });
  assert.match(output, /Human review recommended\. Missing confidence\./);
});

test('only numbers from 0 through 1 are valid confidence scores', () => {
  for (const confidence of ['0.99', true, null, [1], -0.01, 1.01]) {
    assert.match(preview({ confidence }), /Human review recommended\. Invalid confidence: expected a number from 0 to 1\./);
  }
  assert.match(preview({ confidence: 1 }), /No review flag\./);
});

test('padded routes, actions and ambiguous approval flags still trigger review', () => {
  for (const fields of [
    { action: ' Send ' }, { routed_to: ' HUMAN_REVIEW ' },
    { requires_approval: 'true' }, { requires_approval: null },
  ]) {
    assert.match(preview({ confidence: 0.98, ...fields }), /Human review recommended/);
  }
  assert.match(preview({ confidence: 0.98, requires_approval: false }), /No review flag/);
});

test('a high score does not cancel a human review route', () => {
  const output = preview({ confidence: 1, routed_to: 'human_review' });
  assert.match(output, /Human review recommended\..*routed_to is human_review\./);
});

test('send and calendar writes still need a person even without an approval flag', () => {
  for (const action of ['send', 'schedule', 'reschedule']) {
    const output = preview({ confidence: 1, action, requires_approval: false });
    assert.match(output, /Human review recommended\..*Get human approval before/);
  }
});

test('unreadable files, malformed JSON and non-objects fail without printing payloads', () => {
  for (const [args, input] of [[['missing-response.json']], [['-'], 'private text'], [['-'], '[]'], [['-'], 'null']]) {
    const { status, stdout, stderr } = run(args, input);
    assert.equal(status, 1);
    assert.match(stderr, /Expected a readable JSON response object\./);
    assert.doesNotMatch(stderr + stdout, /private text|No review flag/);
  }
});
