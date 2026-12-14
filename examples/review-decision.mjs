import { readFileSync } from 'node:fs';
import { basename } from 'node:path';
import { fileURLToPath } from 'node:url';

const threshold = 0.70;

function explain({ confidence, requires_approval, routed_to, action }) {
  const valid = Number.isFinite(confidence) && confidence >= 0 && confidence <= 1;
  const meetsThreshold = valid && confidence >= threshold;
  let score;
  if (confidence === undefined) {
    score = 'Missing confidence.';
  } else if (!valid) {
    score = 'Invalid confidence: expected a number from 0 to 1.';
  } else {
    const comparison = meetsThreshold ? 'meets' : 'is below';
    score = `Confidence ${confidence} ${comparison} ${threshold.toFixed(2)}.`;
  }

  const flags = [];
  if (requires_approval === true) flags.push('requires_approval is true.');
  if (requires_approval !== undefined && typeof requires_approval !== 'boolean') {
    flags.push('Invalid requires_approval: expected true or false.');
  }
  if (typeof routed_to === 'string' && routed_to.trim().toLowerCase() === 'human_review') {
    flags.push('routed_to is human_review.');
  }
  if (typeof action === 'string' && ['send', 'schedule', 'reschedule'].includes(action.trim().toLowerCase())) {
    flags.push('Get human approval before sending email or changing a calendar.');
  }
  const review = !meetsThreshold || flags.length > 0;
  return [review ? 'Human review recommended.' : 'No review flag.', score, ...flags].join(' ');
}

const files = process.argv.slice(2);
if (!files.length) {
  for (const level of ['high', 'low']) {
    files.push(fileURLToPath(new URL(`../payloads/agent-response-${level}-confidence.json`, import.meta.url)));
  }
}

console.log('Preview only. No action taken. Template approval steps do not block writes.');
for (const file of files) {
  const label = file === '-' ? 'stdin' : basename(file);
  let response;
  try {
    response = JSON.parse(readFileSync(file === '-' ? 0 : file, 'utf8'));
  } catch {
    // Keep malformed payload contents out of parser diagnostics.
  }
  if (!response || typeof response !== 'object' || Array.isArray(response)) {
    console.error(`${label}: Expected a readable JSON response object.`);
    process.exitCode = 1;
    continue;
  }
  console.log(`${label}: ${explain(response)}`);
}
