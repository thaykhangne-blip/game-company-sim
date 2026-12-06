import assert from 'node:assert/strict';
import { work } from '../../src/simulation.js';
import { availableReleaseContent, saveReleasePlan, startReleaseQA, publishReleasePlan } from '../../src/release-planning.js';

function publishReadyContent(state, jobKey) {
  const content = availableReleaseContent(state).find(content => content.jobKey === jobKey && content.ready);
  if (!content) return null;
  const result = saveReleasePlan(state, { name: 'Release ' + content.name, notes: 'Verified production release.',
    contentKeys: [content.key], targetWeek: Math.floor(state.d / 7) + 1 });
  assert.equal(result.ok, true, result.error);
  const plan = result.plan;
  const qa = startReleaseQA(state, plan.id);
  assert.equal(qa.ok, true, qa.error);
  for (let count = 0; state.jobs['releaseqa:' + plan.id] && count < 100; count++) {
    state.d += 7; work();
  }
  assert.equal(state.jobs['releaseqa:' + plan.id], undefined, 'release QA must complete');
  const shipped = publishReleasePlan(state, plan.id);
  assert.equal(shipped.ok, true, shipped.error);
  return plan;
}

export { publishReadyContent };
