import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { releasePackageEditor } from '../src/release-package-ui.js';

const source = name => readFileSync(new URL('../src/' + name, import.meta.url), 'utf8');

test('the obsolete question-mark tooltip system is fully removed', () => {
  const sources = ["live-ui","banner-ui","economy-ui","staff-ui","training-ui","market-ui","quality-ui","updates-ui","live-promotions-ui","ui","roster","roster-commission-ui","roster-production-ui","design-plan-ui","design-ui","marketing-ui","app-store-ui","live-events-ui","social-timeline-ui","release-package-ui","release-planning-ui","live-update-creation"];
  for (const name of sources) {
    const code = source(name + '.js');
    assert.doesNotMatch(code, /helpTip\(/, name + ' must not insert question-mark tips');
    assert.doesNotMatch(code, /ui-help\.js/, name + ' must not import deleted tooltip helper');
  }
  assert.doesNotMatch(source('live-ops-update.css'), /\.help-tooltip/);
  assert.equal(existsSync(new URL('../src/ui-help.js', import.meta.url)), false);
});

test('only decision-critical guidance remains visible', () => {
  assert.match(source('roster.js'), /More detail raises appeal, cost, and workload/);
  assert.match(source('roster.js'), /More appeal, cost, and development time/);
  assert.match(source('staff-ui.js'), /Training reduces availability/);
  assert.match(source('design-plan-ui.js'), /Applies to all unfinished stages/);
  assert.match(source('release-planning-ui.js'), /Publishes once release requirements are met/);
  assert.match(source('updates-ui.js'), /Choose any released or planned character or weapon/);
  assert.match(source('market-ui.js'), /Rival updates are estimates/);
  const content = releasePackageEditor({
    plan: { name: 'Update', notes: '' }, token: '1', refresh: 'noop()',
    contentOptions: '<label>New hero</label>', version: '1.2.0'
  });
  assert.doesNotMatch(content, /help-tooltip|aria-label="\?"/);
  assert.doesNotMatch(content,/Edits require another QA pass/);
  const passed=releasePackageEditor({plan:{name:'Update',notes:'',status:'ready',qa:{status:'passed'}},
    token:'2',refresh:'noop()',contentOptions:'<label>New hero</label>',version:'1.2.0'});
  assert.match(passed,/Production locked/);
  assert.match(passed,/Release notes/);
  assert.doesNotMatch(passed,/New hero|Choose bug fixes|Edits require another QA pass/);
});
