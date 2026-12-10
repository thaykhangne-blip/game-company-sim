// Fictional production gates. Testing is paid for by the approved production
// workload; a discovered defect adds repair work, never another approval charge.
const QUALITY_POLICIES = [
  { id: 'smoke', name: 'Smoke tests', risk: .30, reworkShare: .35,
    description: 'Fast delivery checks the essentials and accepts more repair risk.' },
  { id: 'standard', name: 'Standard tests', risk: .15, reworkShare: .25,
    description: 'Balanced and collector priorities include the normal review pass.' },
  { id: 'thorough', name: 'Thorough tests', risk: .05, reworkShare: .15,
    description: 'Player care and quality focus include a more detailed review pass.' }
];
const EPSILON = 1e-8;
const MAX_HISTORY = 200;
const MAX_REVISIONS = 40;
const record = value => !!value && typeof value === 'object' && !Array.isArray(value);
const finite = value => typeof value === 'number' && Number.isFinite(value);
const integer = value => Number.isSafeInteger(value) && value >= 0;
const positive = value => finite(value) && value > 0;
const round = value => Number(value.toFixed(8));
const clamp = (value, low, high) => Math.min(high, Math.max(low, value));
const dayOf = state => integer(state?.d) ? state.d : 0;
const clone = value => JSON.parse(JSON.stringify(value));
const skipped = (reason, managed = false) => ({ ok: true, managed, changed: false, status: 'skipped', feedback: reason });

function hashText(text) {
  let hash = 2166136261;
  for (let index = 0; index < text.length; index++) hash = Math.imul(hash ^ text.charCodeAt(index), 16777619);
  return hash >>> 0;
}

function qualityPolicyForPriority(priority) {
  const id = priority === 'fast-delivery' ? 'smoke' : ['player-care', 'quality-focus'].includes(priority) ? 'thorough' : 'standard';
  return QUALITY_POLICIES.find(policy => policy.id === id);
}

function qualityRiskForPriority(priorityId, options = {}) {
  const bonus = finite(options.qualityBonus) ? clamp(options.qualityBonus, 0, .15) : 0;
  return round(clamp(qualityPolicyForPriority(priorityId).risk - bonus, .01, .40));
}

function stageContext(state, jobKey, index) {
  const job = typeof jobKey === 'string' ? state?.jobs?.[jobKey] : null;
  if (!record(job) || !Array.isArray(job.stages) || !integer(index) || index >= job.stages.length ||
      !positive(job.need) || !finite(job.prog) || job.prog < 0 ||
      job.stages.some(stage => !record(stage) || !positive(stage.need))) return null;
  const stage = job.stages[index], start = job.stages.slice(0, index).reduce((sum, entry) => sum + entry.need, 0);
  return { job, target: stage, index, start, end: start + stage.need, role: stage.role || 'eng',
    priorityId: stage.design?.priorityId || 'balanced',
    revision: integer(stage.revisions) ? stage.revisions : 0,
    signature: [stage.design?.optionId || 'baseline', stage.design?.priorityId || 'balanced',
      integer(stage.revisions) ? stage.revisions : 0, stage.characterRole || ''].join('|') };
}

function releaseContext(state, planId) {
  if (!integer(planId) || planId < 1) return null;
  const job = state?.jobs?.['releaseqa:' + planId];
  const plan = state?.releasePlans?.find(plan => plan.id === planId);
  if (!record(job) || !record(plan) || plan.qa?.status !== 'running' || job.planId !== planId ||
      !positive(job.need) || !finite(job.prog) || job.prog < 0 || Array.isArray(job.stages)) return null;
  return { job, target: job, plan, index: -1, start: 0, end: job.need, role: 'eng',
    priorityId: 'balanced', revision: 0, signature: 'release-qa:' + hashText(String(plan.qa.signature || 'release-qa')).toString(16) };
}

function quoteContext(context, options = {}) {
  if (!context) return null;
  const policy = qualityPolicyForPriority(context.priorityId), target = context.target;
  const qualityBonus = finite(options.qualityBonus) ? clamp(options.qualityBonus, 0, .15) : 0;
  const risk = qualityRiskForPriority(context.priorityId, { qualityBonus });
  const baseNeed = positive(target.baseNeed) ? target.baseNeed :
    positive(context.plan?.qa?.need) ? context.plan.qa.need : target.need;
  const reworkWork = round(clamp(baseNeed * policy.reworkShare, .25, 6));
  return { managed: context.job.qualityManaged === true, policy: policy.id, policyName: policy.name,
    priorityId: context.priorityId, risk, qualityBonus, reworkWork,
    description: policy.description, revision: context.revision, signature: context.signature,
    role: context.role, baseNeed, need: target.need };
}

function quoteStageTest(state, jobKey, index, options = {}) {
  return quoteContext(stageContext(state, jobKey, index), options);
}

function qualityJobReady(job) {
  if (!record(job)) return false;
  if (job.qualityManaged !== true) return true;
  if (!Array.isArray(job.stages)) return validTest(job.qualityTest) && job.qualityTest.status === 'passed';
  return job.stages.length > 0 && job.stages.every(stage => {
    const signature = [stage.design?.optionId || 'baseline', stage.design?.priorityId || 'balanced',
      integer(stage.revisions) ? stage.revisions : 0, stage.characterRole || ''].join('|');
    return !!stage.approved && validTest(stage.qualityTest) && stage.qualityTest.status === 'passed' &&
      stage.qualityTest.signature === signature;
  });
}

function validTest(test, withHistory = true) {
  return record(test) && test.version === 1 && integer(test.revision) &&
    typeof test.signature === 'string' && test.signature.length <= 2000 &&
    QUALITY_POLICIES.some(policy => policy.id === test.policy) && typeof test.priorityId === 'string' &&
    finite(test.risk) && test.risk >= 0 && test.risk <= 1 && finite(test.roll) && test.roll >= 0 && test.roll < 1 &&
    ['passed', 'rework'].includes(test.status) && integer(test.testedDay) &&
    (test.passedDay === null || integer(test.passedDay)) &&
    integer(test.defects) && test.defects <= 3 && finite(test.reworkWork) && test.reworkWork >= 0 && test.reworkWork <= 6 &&
    finite(test.totalReworkWork) && test.totalReworkWork >= test.reworkWork &&
    positive(test.needBefore) && positive(test.needAfter) &&
    // JS floating-point work values can differ by < 1e-8 after rounding.
    // Treat only material decreases as corruption, not 9.832500000000001 -> 9.8325.
    test.needAfter + EPSILON >= test.needBefore &&
    Math.abs(test.needAfter - test.needBefore - test.reworkWork) < EPSILON &&
    (test.status !== 'rework' || test.defects > 0 && test.reworkWork > 0 && test.passedDay === null) &&
    (test.status !== 'passed' || integer(test.passedDay)) &&
    (!withHistory || Array.isArray(test.history) && test.history.length <= MAX_REVISIONS && test.history.every(entry => validTest(entry, false)));
}

function ledger(state) {
  if (!record(state.quality) || state.quality.version !== 1) state.quality = { version: 1, nextJobId: 0, history: [] };
  return state.quality;
}

function shortRecord(test) {
  const { history, ...entry } = test;
  return clone(entry);
}

function remember(state, jobKey, context) {
  const saved = ledger(state), test = context.target.qualityTest;
  const key = [context.job.qualityId, context.index, test.revision, test.signature].join(':');
  const entry = { key, jobId: context.job.qualityId, jobKey, label: context.job.lb || jobKey,
    stageIndex: context.index, stageName: context.index === -1 ? 'Release QA' : context.target.name || 'Development stage',
    role: context.role, ...shortRecord(test) };
  const previous = saved.history.findIndex(entry => entry.key === key);
  if (previous >= 0) saved.history[previous] = entry;
  else saved.history.push(entry);
  saved.history = saved.history.slice(-MAX_HISTORY);
}

function deterministicRoll(state, context, jobKey) {
  const text = [finite(state.rs) ? Math.trunc(state.rs) : 1, context.job.qualityId, jobKey,
    context.index, context.signature].join('|');
  return hashText(text) / 4294967296;
}

function finishContext(state, jobKey, context, options = {}) {
  if (!context) return { ok: false, managed: false, changed: false, error: 'This quality gate is unavailable.' };
  const { job, target } = context;
  if (job.qualityManaged !== true) return skipped('This existing pipeline keeps its original completion rules.');
  if (![1, 2, 3].includes(state.ph) || !state.g || context.index >= 0 && !target.approved) {
    return { ok: false, managed: true, changed: false, error: 'Approve the active production stage before testing it.' };
  }
  const previous = validTest(target.qualityTest) ? target.qualityTest : null;
  if (previous?.signature === context.signature && previous.status === 'passed') {
    return { ok: true, managed: true, changed: false, status: 'passed', record: previous, reworkWork: 0,
      feedback: 'This stage has already passed its quality gate.' };
  }
  // Reconcile an earlier QA gate skipped by older saves. Advancing beyond
  // its boundary does not waive testing; a failure still creates repair work.
  const overdue = options.recoverMissed === true && job.prog > context.end + EPSILON;
  if (Math.abs(job.prog - context.end) > EPSILON && !overdue)
    return skipped('Finish the current stage workload before testing.', true);
  if (previous?.signature === context.signature && previous.status === 'rework') {
    previous.status = 'passed'; previous.passedDay = dayOf(state);
    remember(state, jobKey, context);
    return { ok: true, managed: true, changed: true, status: 'passed', record: previous, reworkWork: 0,
      feedback: 'Repairs verified. The saved defects are resolved and this stage can advance.' };
  }
  if (options.roll !== undefined && (!finite(options.roll) || options.roll < 0 || options.roll > 1)) {
    return { ok: false, managed: true, changed: false, error: 'The test result must be a valid probability sample.' };
  }
  const quote = quoteContext(context, options), saved = ledger(state);
  if (!integer(job.qualityId) || job.qualityId < 1) job.qualityId = ++saved.nextJobId;
  // A changed approval retains the old repair work. Reaching the new boundary
  // means that retained repair has now been completed, even if the revised
  // design discovers a different finding in its own test.
  if (previous?.status === 'rework') {
    previous.status = 'passed'; previous.passedDay = dayOf(state);
    remember(state, jobKey, context);
  }
  const roll = options.roll === undefined ? deterministicRoll(state, context, jobKey) : Math.min(options.roll, 1 - Number.EPSILON);
  const failed = roll < quote.risk, reworkWork = failed ? quote.reworkWork : 0;
  const priorHistory = previous ? [...previous.history, shortRecord(previous)].slice(-MAX_REVISIONS) : [];
  const test = target.qualityTest = { version: 1, revision: context.revision, signature: context.signature,
    policy: quote.policy, priorityId: quote.priorityId, risk: quote.risk, roll,
    status: failed ? 'rework' : 'passed', testedDay: dayOf(state), passedDay: failed ? null : dayOf(state),
    defects: failed ? Math.max(1, Math.min(3, Math.ceil((quote.risk - roll) / quote.risk * 3))) : 0,
    reworkWork, totalReworkWork: round((previous?.totalReworkWork || 0) + reworkWork),
    // Store both sides at the same precision; a no-defect QA pass should
    // never make its own saved work requirement look smaller.
    needBefore: round(target.need), needAfter: round(target.need + reworkWork), history: priorHistory };
  if (failed) {
    if (target !== job) target.need = test.needAfter;
    job.need = round(job.need + reworkWork);
    if (integer(job.itemId) && jobKey === 'r:' + job.itemId) {
      const item = state.items?.find(item => item.id === job.itemId);
      if (item) item.need = job.need;
    }
  }
  remember(state, jobKey, context);
  return { ok: true, managed: true, changed: true, status: test.status, record: test, reworkWork,
    feedback: failed ? test.defects + ' test finding' + (test.defects === 1 ? '' : 's') + '. Repair work added: ' + reworkWork +
      ' points. Existing progress is preserved; completing the repair passes this gate.' : 'Testing passed. This stage can advance.' };
}

function finishStageTest(state, jobKey, index, options = {}) {
  return finishContext(state, jobKey, stageContext(state, jobKey, index), options);
}

function finishReleaseQATest(state, planId, options = {}) {
  return finishContext(state, 'releaseqa:' + planId, releaseContext(state, planId), options);
}

function eachSavedTest(state, visit) {
  const jobs = [...Object.values(state.jobs || {}), ...Object.values(state.releaseContent || {}).map(content => content?.job)];
  for (const job of jobs) if (record(job)) {
    if (job.qualityTest !== undefined) visit(job.qualityTest);
    for (const stage of Array.isArray(job.stages) ? job.stages : []) if (stage?.qualityTest !== undefined) visit(stage.qualityTest);
  }
  for (const item of Array.isArray(state.items) ? state.items : []) for (const stage of Array.isArray(item?.production?.stages) ? item.production.stages : []) {
    if (stage?.qualityTest !== undefined) visit(stage.qualityTest);
  }
  for (const update of Array.isArray(state.updates) ? state.updates : []) for (const stage of Array.isArray(update?.production?.stages) ? update.production.stages : []) {
    if (stage?.qualityTest !== undefined) visit(stage.qualityTest);
  }
  for (const plan of Array.isArray(state.releasePlans) ? state.releasePlans : []) if (plan?.qa?.quality !== undefined) visit(plan.qa.quality);
}

function validateQualityState(state) {
  if (!record(state)) return false;
  const saved = state.quality;
  if (saved != null && (!record(saved) || saved.version !== 1 || !integer(saved.nextJobId) ||
      !Array.isArray(saved.history) || saved.history.length > MAX_HISTORY || saved.history.some(entry =>
        !validTest(entry, false) || typeof entry.key !== 'string' || !integer(entry.jobId) || entry.jobId < 1 ||
        typeof entry.jobKey !== 'string' || typeof entry.label !== 'string' || typeof entry.stageName !== 'string' ||
        !Number.isSafeInteger(entry.stageIndex) || entry.stageIndex < -1))) return false;
  let valid = true;
  eachSavedTest(state, test => { if (!validTest(test)) valid = false; });
  for (const job of Object.values(state.jobs || {})) {
    if (job?.qualityManaged !== undefined && typeof job.qualityManaged !== 'boolean') valid = false;
    if (job?.qualityId !== undefined && (!integer(job.qualityId) || job.qualityId < 1)) valid = false;
    if (job?.qualityManaged === true && Array.isArray(job.stages)) {
      let end = 0;
      for (const [index, stage] of job.stages.entries()) {
        if (!record(stage) || !positive(stage.need)) { valid = false; continue; }
        end += stage.need;
        if (job.prog >= end - EPSILON && !qualityJobReady({ qualityManaged: true, stages: [stage] })) {
          // A saved live-content pipeline can advance beyond a stage whose QA
          // was not recorded yet. This includes partially completed jobs and
          // a reconfigured stage with an obsolete (but valid) QA signature.
          // Preserve that save: the weekly simulation will perform the missing
          // quality gate and any subsequent repair before release.
          const recoverable = job.releaseManaged === true && job.releaseReady !== true &&
            (stage.approved === true || stage.approved === 1) &&
            (stage.qualityTest == null || validTest(stage.qualityTest));
          if (!recoverable) valid = false;
        }
      }
      if (!positive(job.need) || !finite(job.prog) || job.prog < 0 || job.prog > job.need + EPSILON ||
          Math.abs(end - job.need) > 1e-6) valid = false;
    }
  }
  return valid;
}

function migrateQuality(state) {
  // Existing jobs are deliberately never opted into gates by migration.
  const saved = ledger(state);
  saved.nextJobId = integer(saved.nextJobId) ? saved.nextJobId : 0;
  saved.history = (Array.isArray(saved.history) ? saved.history : []).filter(entry => validTest(entry, false) &&
    typeof entry.key === 'string' && integer(entry.jobId) && entry.jobId > 0 && typeof entry.jobKey === 'string' &&
    typeof entry.label === 'string' && typeof entry.stageName === 'string' && Number.isSafeInteger(entry.stageIndex) && entry.stageIndex >= -1).slice(-MAX_HISTORY);
  for (const job of Object.values(state.jobs || {})) if (integer(job?.qualityId)) saved.nextJobId = Math.max(saved.nextJobId, job.qualityId);
  for (const entry of saved.history) saved.nextJobId = Math.max(saved.nextJobId, entry.jobId);
  return saved;
}

function qualitySummary(state) {
  const history = (Array.isArray(state?.quality?.history) ? state.quality.history : []).filter(entry => validTest(entry, false));
  const repairs = [];
  for (const [key, job] of Object.entries(state?.jobs || {})) {
    const targets = Array.isArray(job.stages) ? job.stages : [job];
    let start = 0;
    for (const [index, target] of targets.entries()) {
      if (target.qualityTest?.status === 'rework') repairs.push({ key, name: job.lb || key,
        stageName: target.name || 'Release QA', role: target.role || job.roles?.[0] || 'eng',
        remaining: Math.max(0, round(start + target.need - job.prog)), reworkWork: target.qualityTest.reworkWork,
        defects: target.qualityTest.defects, stageIndex: Array.isArray(job.stages) ? index : -1 });
      start += target.need;
    }
  }
  return { policies: QUALITY_POLICIES.map(policy => ({ ...policy })), history: history.map(clone), repairs,
    tested: history.length, passed: history.filter(entry => entry.status === 'passed').length,
    findings: history.reduce((sum, entry) => sum + entry.defects, 0),
    rework: round(history.reduce((sum, entry) => sum + entry.reworkWork, 0)),
    limit: MAX_HISTORY, managedJobs: Object.values(state?.jobs || {}).filter(job => job.qualityManaged === true).length };
}

function rosterComposition(state) {
  const seen = new Set(), available = (Array.isArray(state?.items) ? state.items : []).filter(item => {
    if (!item?.done || item.releasePending === true || !integer(item.id) || item.id < 1 || seen.has(item.id)) return false;
    seen.add(item.id); return ['4c', '5c', '4w', '5w'].includes(item.t);
  });
  const characters = available.filter(item => item.t.endsWith('c')), weapons = available.filter(item => item.t.endsWith('w'));
  const dimensions = [
    ['character-roles', 'Character combat roles', 'character', 'roles', 'role', characters],
    ['character-elements', 'Character elements', 'character', 'elements', 'element', characters],
    ['character-types', 'Character weapon types', 'character', 'types', 'type', characters],
    ['weapon-functions', 'Weapon functions', 'weapon', 'functions', 'role', weapons],
    ['weapon-types', 'Weapon types', 'weapon', 'types', 'type', weapons]
  ];
  const categories = dimensions.map(([id, name, kind, frameworkKey, field, items]) => {
    const values = [...new Set((Array.isArray(state?.framework?.[frameworkKey]) ? state.framework[frameworkKey] : [])
      .filter(value => typeof value === 'string' && value.trim()))];
    const counts = values.map(name => ({ name, count: items.filter(item => item[field] === name).length }));
    const covered = counts.filter(entry => entry.count > 0).length;
    return { id, name, kind, total: values.length, covered, counts, missing: counts.filter(entry => !entry.count).map(entry => entry.name),
      coverage: values.length ? covered / values.length : null };
  });
  const defined = categories.filter(category => category.coverage !== null);
  const coverage = defined.length ? defined.reduce((sum, category) => sum + category.coverage, 0) / defined.length : null;
  const satisfactionDelta = coverage === null ? 0 : round(clamp((coverage - .5) * 6, -3, 3));
  const demandMultiplier = coverage === null ? 1 : round(clamp(1 + (coverage - .5) * .10, .95, 1.05));
  return { characters: characters.length, weapons: weapons.length, categories, coverage, satisfactionDelta, demandMultiplier,
    formula: 'Fictional roster breadth rule: average the share of framework categories covered by completed, available roster members. A 50% average is neutral; the effect is capped at ±3 satisfaction and ±5% purchase interest. Repeated members in one category do not stack the coverage bonus. Unpublished content is excluded.' };
}

export { QUALITY_POLICIES, qualityPolicyForPriority, qualityRiskForPriority, quoteStageTest, qualityJobReady, finishStageTest, finishReleaseQATest,
  qualitySummary, rosterComposition, migrateQuality, validateQualityState };
