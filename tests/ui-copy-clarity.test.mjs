import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const source = file => readFileSync(new URL('../src/'+file, import.meta.url),'utf8');

test('Live workspace has one actionable status layer, not repeated how-to banners', () => {
  const live=source('live-ui.js');
  const bugs=source('live-bugfixes-ui.js');
  const editor=source('release-package-ui.js');
  assert.doesNotMatch(live,/LIVE_WORKFLOW_STEPS|placeLiveWorkflowGuide|data-live-workflow/);
  assert.doesNotMatch(bugs,/class="bug-fixing-flow"/);
  assert.doesNotMatch(editor,/config-step/);
  assert.match(editor,/No rotation commissioned/);
  assert.match(editor,/without a refund/);
  assert.doesNotMatch(editor,/Edits require another QA pass/);
  assert.match(editor,/Your QA progress is preserved/);
});

test('CEO review does not repeat the full manager proposal in its approval summary', () => {
  const brief=source('executive-directives-ui.js');
  assert.match(brief,/Department proposal/);
  assert.match(brief,/Review &amp; approve/);
  assert.doesNotMatch(brief,/Remaining assignments|No assignment gaps|All planned work assigned/);
  assert.match(brief,/const scopes=compact &&/);
  assert.doesNotMatch(brief,/Review the managers’ plan and authorize production/);
  assert.doesNotMatch(brief,/Save changes now, or approve below/);
  const release=source('release-planning-ui.js');
  assert.match(release,/Edit planning parameters/);
  assert.match(release,/CEO approval required/);
  assert.doesNotMatch(release,/Review approved directives/);
  assert.match(release,/Release QA/);
});

test('Shortened notes keep meaningful risks and save protection', () => {
  const settings=source('settings.js');
  assert.match(settings,/Reset this game\?/);
  assert.match(settings,/Use Save now to download a copy/);
  assert.doesNotMatch(settings,/Export backup|Backup text|Paste your backup|<textarea/i);
  assert.match(settings,/previous autosave/i);
  const qa=source('quality-ui.js');
  assert.match(qa,/Current defect risk/);
  assert.match(qa,/repair work/i);
  const marketing=source('marketing-activity-ui.js');
  assert.match(marketing,/Ad fatigue/);
  assert.match(marketing,/Players expect more from your game/);
  const design=source('design-ui.js');
  assert.doesNotMatch(design,/These are suggestions, not mandatory choices/);
  assert.match(design,/stage-error/);
});

test('Live HUD uses state-based tips instead of constant generic coaching', () => {
  const ui=source('ui.js');
  assert.doesNotMatch(ui,/Keep players happy and plan your next update/);
  assert.doesNotMatch(ui,/Your team is working on the game/);
  assert.match(ui,/return text\?'💡 '\+text:''/);
  const social=source('social-timeline-ui.js');
  assert.doesNotMatch(social,/caption generated automatically/);
  assert.match(social,/Publish post/);
});

test('Modal actions are unshaded buttons on the same panel, never a sticky footer',()=>{
  const design=source('design.css');
  const studio=source('studio-os.css');
  assert.doesNotMatch(design,/\.design-dialog \.modal-actions\s*\{\s*position:\s*sticky/s);
  assert.match(design,/\.design-dialog \.modal-actions\s*\{[^}]*position:\s*static/s);
  assert.match(studio,/#md \.modal-actions\s*\{[^}]*position:static;/s);
  assert.match(studio,/#md \.modal-actions\s*\{[^}]*background:transparent;/s);
  assert.match(studio,/#md \.modal-actions\s*\{[^}]*border:0;/s);
  assert.doesNotMatch(studio,/#md \.banner-editor-dialog \.modal-actions/,
    'the clean footer is a shared default, not a banner-only override');
});
