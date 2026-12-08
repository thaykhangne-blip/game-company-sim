import assert from 'node:assert/strict';
import { work } from '../../src/simulation.js';
import { setEventWeek } from '../../src/live-event-calendar.js';
import { availableReleaseContent, saveReleasePlan, startReleaseQA, publishReleasePlan, pendingReleasePlan } from '../../src/release-planning.js';
import { savePlannedRelease } from './planned-live-work.mjs';

function publishReadyContent(state, jobKey) {
  const content = availableReleaseContent(state).find(content => content.jobKey === jobKey && content.ready);
  if (!content) return null;
  const result = savePlannedRelease(state, { name: 'Release ' + content.name, notes: 'Verified production release.',
    contentKeys: [content.key], targetWeek: null });
  assert.equal(result.ok, true, result.error);
  const plan = result.plan;
  const qa = startReleaseQA(state, plan.id);
  assert.equal(qa.ok, true, qa.error);
  for (let count = 0; state.jobs['releaseqa:' + plan.id] && count < 100; count++) {
    state.d += 7; work();
  }
  assert.equal(state.jobs['releaseqa:' + plan.id], undefined, 'release QA must complete');
  const setup = saveReleasePlan(state, { name: plan.name, notes: plan.notes,
    contentKeys: [...plan.contentKeys], bannerChoice: false,
    targetWeek: Math.floor(state.d / 7) + 1 }, plan.id);
  assert.equal(setup.ok, true, setup.error);
  const publishedWeek = Math.floor(state.d / 7) + 1;
  for (const update of (state.updates || []).filter(row =>
    row.type === 'event' && plan.contentKeys.includes('u:' + row.id)))
    assert.equal(setEventWeek(state, update.id, publishedWeek).ok, true);
  const shipped = publishReleasePlan(state, plan.id);
  assert.equal(shipped.ok, true, shipped.error);
  return plan;
}

export { publishReadyContent };
