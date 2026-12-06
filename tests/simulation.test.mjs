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
test('released game generates revenue',()=>{const s=fresh();const p=createProject(s,{name:'Test RPG',genre:'Action RPG',platform:'Mobile',scope:'small'}).project;p.stage='Ready to Release';assert.equal(releaseProject(s,p.id).ok,true);assert.ok(runMonth(s).revenue>0);});

import { purchaseOfficeUpgrade } from '../js/systems/operations.js';
test('capital purchase reconciles without double charge',()=>{const s=fresh(), opening=s.finance.cash;assert.equal(purchaseOfficeUpgrade(s,'workspace').ok,true);runMonth(s);const r=s.finance.history.at(-1);assert.equal(r.openingCash,opening);assert.equal(r.capitalSpend,45000);assert.equal(r.cash,opening+r.revenue-r.expenses-r.capitalSpend);assert.equal(s.finance.pendingCapitalSpend,0);});
test('industry advances with monthly news',()=>{const s=fresh();runMonth(s);assert.equal(s.industry.rivals.length,4);assert.equal(s.industry.news.length,2);});
