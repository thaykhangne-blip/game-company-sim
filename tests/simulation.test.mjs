import test from 'node:test';
import assert from 'node:assert/strict';
import { createCompany } from '../js/state/company-state.js';
import { runMonth } from '../js/core/simulation.js';
import { hireEmployee, fireEmployee } from '../js/systems/people.js';
import { createProject, assignEmployee, releaseProject } from '../js/systems/production.js';
const fresh = () => createCompany({companyName:'Test Studio',ceoName:'Founder',foundingYear:2026});
test('monthly accounting reconciles and calendar advances', () => {
 const s=fresh(), opening=s.finance.cash;
 const r=runMonth(s);
 assert.equal(s.finance.cash,opening+r.revenue-r.expenses);
 assert.equal(r.expenses,r.payroll+r.overhead+r.developmentSpend);
 assert.equal(s.finance.history.length,1);
 assert.equal(s.calendar.month,2);
});
test('identical states yield identical turns',()=>{
 const a=fresh(), b=structuredClone(a);
 assert.deepEqual(runMonth(a),runMonth(b)); assert.deepEqual(a,b);
});
test('December rolls over',()=>{const s=fresh();s.calendar.month=12;runMonth(s);assert.equal(s.calendar.year,2027);assert.equal(s.calendar.month,1);});
test('bankrupt company cannot advance',()=>{const s=fresh();s.finance.cash=-1;const before=structuredClone(s);assert.equal(runMonth(s).skipped,true);assert.deepEqual(s,before);});
test('invalid finances leave original state untouched',()=>{const s=fresh();s.finance.monthlyOverhead='invalid';const before=structuredClone(s);assert.throws(()=>runMonth(s));assert.deepEqual(s,before);});
test('production stalls without staff and release requires QA',()=>{const s=fresh();const p=createProject(s,{name:'Test RPG',genre:'Action RPG',platform:'Mobile',scope:'small'}).project;runMonth(s);assert.equal(s.projects[0].spent,0);assert.equal(releaseProject(s,p.id).ok,false);});
test('dismissal clears project assignments',()=>{const s=fresh();const e=hireEmployee(s,{name:'Engineer',role:'Software Engineer',departmentId:'development'}).employee;const p=createProject(s,{name:'Test RPG',genre:'Action RPG',platform:'Mobile',scope:'small'}).project;assert.equal(assignEmployee(s,p.id,e.id).ok,true);assert.equal(fireEmployee(s,e.id).ok,true);assert.deepEqual(p.assignedEmployeeIds,[]);});
test('released game generates revenue',()=>{const s=fresh();const p=createProject(s,{name:'Test RPG',genre:'Action RPG',platform:'Mobile',scope:'small'}).project;p.stage='Ready to Release';p.characters=[{remaining:0}];assert.equal(releaseProject(s,p.id).ok,true);assert.ok(runMonth(s).revenue>0);});

import { upgradeLocation } from '../js/systems/locations.js';
test('capital purchase reconciles without double charge',()=>{const s=fresh(), opening=s.finance.cash;assert.equal(upgradeLocation(s,'shared').ok,true);runMonth(s);const r=s.finance.history.at(-1);assert.equal(r.openingCash,opening);assert.equal(r.capitalSpend,45000);assert.equal(r.cash,opening+r.revenue-r.expenses-r.capitalSpend);assert.equal(s.finance.pendingCapitalSpend,0);});
test('industry advances with monthly news',()=>{const s=fresh();runMonth(s);assert.equal(s.industry.rivals.length,4);assert.equal(s.industry.news.length,2);});

import { normalizeSave } from '../js/state/company-state.js';
test('v4 migration preserves cash and supplies industry defaults',()=>{const s=fresh();s.version=4;delete s.industry;delete s.settings;delete s.finance.pendingCapitalSpend;const migrated=normalizeSave(s);assert.equal(migrated.version,5);assert.equal(migrated.finance.cash,s.finance.cash);assert.equal(migrated.industry.rivals.length,4);assert.equal(migrated.finance.pendingCapitalSpend,0);});
test('save export round trip preserves state',()=>{const s=fresh();runMonth(s);assert.deepEqual(normalizeSave(JSON.parse(JSON.stringify(s))),s);});
test('invalid and future saves rejected',()=>{assert.throws(()=>normalizeSave({}));const s=fresh();s.version=99;assert.throws(()=>normalizeSave(s));});

test('multiplatform ambitious project has adjusted budget',()=>{const s=fresh();const r=createProject(s,{name:'New RPG',genre:'Action RPG',platform:'Multiplatform',scope:'small',investment:1.3});assert.equal(r.ok,true);assert.equal(r.project.budget,163800);assert.equal(r.project.design.model,'Gacha');});
test('invalid design rejected',()=>{const s=fresh();assert.equal(createProject(s,{name:'New RPG',genre:'Action RPG',platform:'Mobile',scope:'small',theme:'invalid'}).ok,false);});

import { startResearch,startTraining,campaign } from '../js/systems/growth.js';
test('research costs reconcile and completes in two months',()=>{const s=fresh(),opening=s.finance.cash;assert.equal(startResearch(s,'tools').ok,true);const r=runMonth(s);assert.equal(r.programSpend,30000);assert.equal(s.finance.cash,opening+r.revenue-r.expenses);runMonth(s);assert.equal(s.research.tools.remaining,0);});
test('training completes and raises skill',()=>{const s=fresh(),id=s.employees[0].id,skill=s.employees[0].skill;assert.equal(startTraining(s,id).ok,true);runMonth(s);runMonth(s);assert.ok(s.employees[0].skill>=skill+8);});
test('features increase project budget and campaign raises hype',()=>{const s=fresh(),p=createProject(s,{name:'Feature RPG',genre:'Action RPG',platform:'Mobile',scope:'small',features:['combat']}).project;assert.equal(p.budget,120000);assert.equal(campaign(s,p.id,10000).ok,true);assert.equal(p.hype,4);});

import { generateCandidates, requirements, ready, SKILLS } from '../js/systems/talent.js';
import { hireCandidate, getRoleDepartment, getRoleSalary } from '../js/systems/people.js';
test('candidate search and hire preserve skill profile',()=>{const s=fresh();const pool=generateCandidates(s,['Finance Analyst'],getRoleDepartment,getRoleSalary);assert.equal(pool.length,6);assert.equal(new Set(pool.map(c=>c.name)).size,6);const c=pool[0];const r=hireCandidate(s,c.id);assert.equal(r.ok,true);assert.deepEqual(r.employee.skills,c.skills);assert.equal(r.employee.salary,c.salary);});
test('project requires all six skill totals',()=>{const s=fresh(),p=createProject(s,{name:'Skill RPG',genre:'Action RPG',platform:'Mobile',scope:'small'}).project;assert.equal(ready(s,p),false);const e=hireEmployee(s,{name:'Specialist',role:'Software Engineer',departmentId:'development'}).employee;assignEmployee(s,p.id,e.id);e.skills=requirements(p);assert.equal(ready(s,p),true);e.skills.Marketing=0;assert.equal(ready(s,p),false);});

import { corporateBenefits, promoteEmployee } from '../js/systems/people.js';
import { trainingCost } from '../js/systems/growth.js';
test('finance staff reduce overhead',()=>{const s=fresh();hireEmployee(s,{name:'Accountant',role:'Finance Analyst',departmentId:'finance'});assert.ok(corporateBenefits(s).overheadDiscount>0);assert.ok(runMonth(s).overhead<s.finance.monthlyOverhead);});
test('targeted training improves selected skill',()=>{const s=fresh();const e=hireEmployee(s,{name:'Artist',role:'2D Artist',departmentId:'art'}).employee;const before=e.skills.Art;assert.equal(startTraining(s,e.id,'Art').ok,true);runMonth(s);runMonth(s);assert.equal(s.employees.find(x=>x.id===e.id).skills.Art,before+8);});
test('HR reduces training cost and improves candidate quality',()=>{const s=fresh();hireEmployee(s,{name:'Recruiter',role:'HR Specialist',departmentId:'hr'});assert.ok(trainingCost(s)<5000);assert.ok(corporateBenefits(s).candidateBonus>0);});
test('promotion increases salary and prevents immediate repeat',()=>{const s=fresh(),e=hireEmployee(s,{name:'Veteran',role:'QA Tester',departmentId:'development'}).employee;e.skill=65;e.experience=6;const pay=e.salary;assert.equal(promoteEmployee(s,e.id).ok,true);assert.equal(e.salary,Math.round(pay*1.1));assert.equal(promoteEmployee(s,e.id).ok,false);});

import { PHASES,phaseRequirements } from '../js/systems/talent.js';
import { createCharacter,startBanner,advanceGacha } from '../js/systems/gacha.js';
test('pipeline weights sum to 100 and concept differs from beta',()=>{assert.equal(PHASES.reduce((n,p)=>n+p.weight,0),100);const p={scope:'small',stage:'Concept'};const concept=phaseRequirements(p);p.stage='Beta';assert.ok(phaseRequirements(p).QA>concept.QA);});
test('gacha launch requires completed character and banner generates revenue',()=>{const s=fresh(),p=createProject(s,{name:'Gacha RPG',genre:'Action RPG',platform:'Mobile',scope:'small'}).project;p.stage='Ready to Release';assert.equal(releaseProject(s,p.id).ok,false);assert.equal(createCharacter(s,p.id,{name:'Astra',rarity:5,element:'Light',role:'Support'}).ok,true);p.characters[0].remaining=0;p.characters[0].quality=80;assert.equal(releaseProject(s,p.id).ok,true);assert.equal(startBanner(s,p.id,p.characters[0].id).ok,true);assert.ok(advanceGacha(s)>0);assert.equal(p.banner.remaining,0);});
