import { ELEMENTS, ROLES } from "../systems/gacha.js";
import { PHASES, phaseRequirements } from "../systems/talent.js";
import { corporateBenefits } from "../systems/people.js";
import { SKILLS, requirements, teamSkills, skillProfile } from "../systems/talent.js";
import { RESEARCH, FEATURES } from "../systems/growth.js";
import { calculatePayroll, getCurrentPeriodLabel } from "../systems/economy.js";
import { OFFICE_UPGRADES } from "../systems/operations.js";
import { LOCATIONS, getNextLocation } from "../systems/locations.js";
import { SCOPES } from "../systems/production.js";

const money = value => new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 0 }).format(value);

export function renderDashboard(state) {
  document.getElementById("candidate-list").innerHTML=(state.candidates??[]).map(c=>`<section class="production-card"><h3>${escapeHTML(c.name)}</h3><p>${escapeHTML(c.role)} · ${money(c.salary)}/mo</p>${skillGrid(c.skills)}<button class="secondary" data-hire-candidate="${escapeHTML(c.id)}">Hire candidate</button></section>`).join("")||"<p>Search to discover six candidates.</p>";
  const payroll = calculatePayroll(state.departments);
  document.getElementById("rival-list").innerHTML = (state.industry?.rivals ?? []).slice().sort((a,b)=>b.revenue-a.revenue).map(r=>`<div class="finance-row"><span>${escapeHTML(r.name)} · reputation ${r.reputation}/100</span><b>${money(r.revenue)}/mo</b></div>`).join("");
  document.getElementById("industry-news").innerHTML = (state.industry?.news ?? []).map(n=>`<section class="news-item"><small>${escapeHTML(n.period)}</small><h3>${escapeHTML(n.headline)}</h3><p>${escapeHTML(n.detail)}</p></section>`).join("") || "<p>Advance a month to generate industry news.</p>";
  const rows=(state.finance.history ?? []).slice(-12);
  const max=Math.max(1,...rows.flatMap(r=>[Math.abs(r.cash),Math.abs(r.revenue),Math.abs(r.expenses)]));
  document.getElementById("trend-chart").innerHTML=rows.map(r=>`<section class="trend-row"><strong>${escapeHTML(r.monthName)} ${r.year}</strong>${[["Cash",r.cash],["Revenue",r.revenue],["Expenses",r.expenses]].map(([label,value])=>`<div><span>${label}: ${money(value)}</span><div class="trend-track"><i style="width:${Math.abs(value)/max*100}%"></i></div></div>`).join("")}</section>`).join("") || "<p>No monthly history yet.</p>";
  document.getElementById("compact-mode").checked=!!state.settings?.compact;
  document.getElementById("dashboard").classList.toggle("compact-mode",!!state.settings?.compact);
  const allProjects=state.projects??[];
  const projectList = allProjects.filter(p=>p.stage!=="Released");
  document.getElementById("research-list").innerHTML=Object.entries(RESEARCH).map(([id,r])=>`<div class="upgrade-row"><div><strong>${r.name}</strong><small>${r.months} months · ${money(r.cost)} · ${state.research?.[id]?state.research[id].remaining===0?"Completed":state.research[id].remaining+" months left":"Available"}</small></div><button class="secondary" data-research="${id}" ${state.research?.[id]?"disabled":""}>Research</button></div>`).join("");
  const benefits=corporateBenefits(state);document.getElementById("corporate-benefits").textContent=`Corporate bonuses: overhead −${Math.round(benefits.overheadDiscount*100)}% · morale +${benefits.moraleBonus}/month · training −${Math.round(benefits.trainingDiscount*100)}% · candidate skill +${benefits.candidateBonus}`;
  document.getElementById("marketing-list").innerHTML=projectList.map(p=>`<div class="production-card"><h3>${escapeHTML(p.name)}</h3><p>Hype: ${p.hype??0}/100 · Spent: ${money(p.marketingSpend??0)}</p>${[10000,25000,50000].map(a=>`<button class="secondary" data-campaign="${escapeHTML(p.id)}" data-amount="${a}">${money(a)}</button>`).join(" ")}</div>`).join("")||"<p>No active projects.</p>";
  renderGacha(state);
  document.getElementById("portfolio-list").innerHTML=allProjects.filter(p=>p.stage==="Released").map(p=>`<div class="production-card"><h3>${escapeHTML(p.name)}</h3><p>Quality: ${p.quality}/100 · Active players: ${p.players??"Legacy title"} · Lifetime revenue: ${money(p.lifetimeRevenue??0)}</p></div>`).join("")||"<p>No released games yet.</p>";

  document.getElementById("dash-name").textContent = state.company.companyName;
  document.getElementById("dash-subtitle").textContent = `Founded in ${state.company.foundingYear} · ${state.company.ceoName}, Founder & CEO`;
  document.getElementById("profile-ceo").textContent = state.company.ceoName;
  document.getElementById("profile-year").textContent = state.company.foundingYear;
  document.getElementById("seal-year").textContent = state.company.foundingYear;
  document.getElementById("year-chip").textContent = getCurrentPeriodLabel(state.calendar);
  document.getElementById("footer-company").textContent = state.company.companyName.toUpperCase();
  document.getElementById("stat-value").textContent = money(state.finance.companyValue);
  document.getElementById("stat-cash").textContent = money(state.finance.cash);
  document.getElementById("stat-employees").textContent = String(state.employees.length);
  document.getElementById("stat-reputation").innerHTML = `${state.reputation}<span>/100</span>`;
  document.getElementById("stat-revenue").textContent = money(state.finance.revenueThisMonth);
  document.getElementById("stat-expenses").textContent = money(state.finance.expensesThisMonth);
  document.getElementById("stat-profit").textContent = money(state.finance.profitThisMonth ?? 0);
  document.getElementById("stat-payroll").textContent = money(payroll);
  document.getElementById("stat-overhead").textContent = money(Math.round(state.finance.monthlyOverhead*(1-benefits.overheadDiscount)));

  document.getElementById("finance-history").innerHTML = (state.finance.history ?? []).slice(-6).reverse().map(row => `<div class="finance-row"><span>${escapeHTML(row.monthName)} ${row.year}</span><b>${money(row.revenue - row.expenses - (row.capitalSpend ?? 0))}</b></div>`).join("") || "<p>No closed months yet.</p>";
  document.getElementById("department-list").innerHTML = state.departments.map(department => `
    <div class="department-row"><span>${escapeHTML(department.name)}</span><b>${department.headcount} staff</b><small>${money(department.monthlyPayroll)}/mo · skill ${department.averageSkill || 0}</small></div>`).join("");

  document.getElementById("employee-list").innerHTML = state.employees
    .slice().sort((a,b)=>a.departmentId.localeCompare(b.departmentId)||a.name.localeCompare(b.name))
    .map(employee => `
      <div class="employee-row">
        <div class="employee-main"><span class="avatar">${escapeHTML(employee.name.slice(0,1).toUpperCase())}</span><div><strong>${escapeHTML(employee.name)}</strong><small>${escapeHTML(employee.role)} · ${escapeHTML(departmentName(state,employee.departmentId))}</small></div></div>
        <div class="employee-stats"><span>SKILL <b>${employee.skill}</b></span><span>MORALE <b>${employee.morale}</b></span><span>EXP <b>${employee.experience}mo</b></span></div>
        ${skillGrid(employee.skills??skillProfile(employee.role,employee.skill))}<div class="employee-pay">${money(employee.salary)}<small>/month</small></div>
        <button class="secondary" data-train="${escapeHTML(employee.id)}" ${employee.trainingRemaining>0?"disabled":""}>${employee.trainingRemaining>0?"Training · "+employee.trainingRemaining+"mo":"Train"}</button>${employee.role!=="Founder & CEO"?`<button class="secondary" data-promote="${escapeHTML(employee.id)}">Promote · rank ${employee.rank??0}</button>`:""}
        ${employee.role === "Founder & CEO" ? '<span class="ceo-lock" title="Founder role">★</span>' : `<button class="fire-button" type="button" data-fire-employee="${escapeHTML(employee.id)}" aria-label="Dismiss ${escapeHTML(employee.name)}">×</button>`}
      </div>`).join("");

  document.getElementById("project-panel").innerHTML = projectList.length ? projectList.map(project => {
    const available = state.employees.filter(employee => ["development","art","audio","publishing"].includes(employee.departmentId) && !projectList.some(other => other.id !== project.id && other.stage !== "Released" && other.assignedEmployeeIds.includes(employee.id)) && !project.assignedEmployeeIds.includes(employee.id));
    const assigned = state.employees.filter(employee => project.assignedEmployeeIds.includes(employee.id));
    return `<section class="production-card">
      <div class="project-title"><span class="project-symbol">✦</span><div><strong>${escapeHTML(project.name)}</strong><small>${escapeHTML(project.genre)} · ${escapeHTML(project.platform)} · ${escapeHTML(SCOPES[project.scope]?.label || project.scope)} scope</small></div><span class="stage-pill">${escapeHTML(project.stage)}</span></div>
      <div class="progress-track"><span style="width:${project.overallProgress}%"></span></div>${pipelineStrip(project)}${requirementGrid(state,project)}
      <div class="project-meta"><span>${project.overallProgress}% overall</span><span>${money(project.spent)} / ${money(project.budget)}</span></div>
      <div class="project-meta"><span>Stage progress</span><b>${project.stageProgress}%</b></div>
      ${project.design?`<div class="project-meta"><span>${escapeHTML(project.design.theme)} · ${escapeHTML(project.design.art)} · ${escapeHTML(project.design.audience)} · ${escapeHTML(project.design.model)}</span></div>`:""}${project.qualityBreakdown?`<div class="project-meta">${Object.entries(project.qualityBreakdown).map(([k,v])=>`<span>${escapeHTML(k)}: ${v}/100</span>`).join("")}</div>`:""}${project.features?.length?`<p>Features: ${project.features.map(id=>escapeHTML(FEATURES[id]?.name??id)).join(", ")}</p>`:""}<div class="assigned-list"><span>TEAM: ${assigned.length ? assigned.map(e=>`<button type="button" class="assigned-chip" data-unassign-project="${project.id}" data-employee-id="${e.id}">${escapeHTML(e.name)} ×</button>`).join("") : "No specialists assigned"}</span></div>
      ${project.stage === "Ready to Release" ? `<button class="secondary release-button" data-release-project="${project.id}">RELEASE GAME</button>` : project.stage === "Released" ? '<span class="released-label">LIVE IN THE MARKET</span>' : `<div class="assign-row"><select data-assign-select="${project.id}" aria-label="Choose project team member"><option value="">Assign a specialist...</option>${available.map(e=>`<option value="${e.id}">${escapeHTML(e.name)} · ${escapeHTML(e.role)}</option>`).join("")}</select><button class="secondary" data-assign-project="${project.id}">ASSIGN</button></div>`}
      ${project.qaScore !== null ? `<div class="project-meta"><span>QA score</span><b>${project.qaScore}/100</b></div>` : ""}
    </section>`;
  }).join("") : '<p class="empty-project">No game in development. Create your first IP concept below.</p>';
  document.getElementById("start-project").disabled = state.finance.cash < 0;
  document.getElementById("advance-month").disabled = state.finance.cash < 0 || !projectList.some(p=>p.stage!=="Released") && state.employees.length === 0;
  document.getElementById("activity-log").innerHTML = state.log.map(item=>`<li class="log-${escapeHTML(item.type)}">${escapeHTML(item.message)}</li>`).join("");

  document.getElementById("office-upgrades").innerHTML = OFFICE_UPGRADES.map(upgrade => {
    const owned = state.office.upgrades.includes(upgrade.id);
    return `<div class="upgrade-row"><div><strong>${escapeHTML(upgrade.name)}</strong><small>${escapeHTML(upgrade.description)}</small><small>+${upgrade.morale} morale · +${money(upgrade.monthlyCost)}/mo upkeep</small></div><button type="button" class="secondary upgrade-button" data-upgrade="${upgrade.id}" ${owned?"disabled":""}>${owned?"INSTALLED":money(upgrade.cost)}</button></div>`;
  }).join("");

  const nextLocation = getNextLocation(state);
  document.getElementById("location-panel").innerHTML = `<div class="location-current"><strong>${escapeHTML(state.location.name)}</strong><span>Capacity: ${state.location.capacity} staff</span><small>${money(state.location.monthlyCost)}/month premises cost</small></div>${nextLocation ? `<div class="location-next"><div><b>Next: ${escapeHTML(nextLocation.name)}</b><small>${escapeHTML(nextLocation.description)}</small><small>${money(nextLocation.cost)} upfront · ${money(nextLocation.monthlyCost)}/mo</small></div><button class="secondary" data-location-upgrade="${nextLocation.id}" ${state.finance.cash<nextLocation.cost?"disabled":""}>UPGRADE</button></div>` : '<p class="empty-project">You have reached the largest available headquarters.</p>'}`;
  document.getElementById("bankruptcy-warning").classList.toggle("hidden",state.finance.cash>=0);

}

function departmentName(state,id){return state.departments.find(d=>d.id===id)?.name||"Unassigned";}
function escapeHTML(value){return String(value).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));}

export function showDashboard(){document.getElementById("setup").classList.add("hidden");document.getElementById("loading-screen").classList.add("hidden");document.getElementById("dashboard").classList.remove("hidden");}
export function showSetup(){document.getElementById("dashboard").classList.add("hidden");document.getElementById("loading-screen").classList.add("hidden");document.getElementById("setup").classList.remove("hidden");}
export function showLoading(message="Preparing your company headquarters..."){document.getElementById("setup").classList.add("hidden");document.getElementById("dashboard").classList.add("hidden");document.getElementById("loading-message").textContent=message;document.getElementById("loading-screen").classList.remove("hidden");}

const SKILL_VISUALS={Art:["art","✿"],Engineering:["engineering","⚙"],Writing:["writing","✎"],QA:["qa","◇"],Design:["design","✦"],Marketing:["marketing","↗"]};
function skillOrb(k,value,target=100,requirement=false){const [color,symbol]=SKILL_VISUALS[k];const progress=Math.max(0,Math.min(100,Number(value)/target*100));return `<div class="skill-item skill-${color}"><div class="skill-orb" style="--skill-progress:${progress}%" role="img" aria-label="${k}: ${value} out of ${target}"><div class="skill-core"><span aria-hidden="true">${symbol}</span><b>${value}</b></div></div><small>${k}</small>${requirement?`<span class="skill-target ${value>=target?"met":"unmet"}">${value>=target?"✓":"○"} / ${target}</span>`:""}</div>`;}
function skillGrid(skills){return '<div class="skill-grid">'+SKILLS.map(k=>skillOrb(k,Number(skills[k]??0))).join("")+'</div>';}
function requirementGrid(s,p){const have=teamSkills(s,p),need=phaseRequirements(p);return '<div class="skill-grid requirement-orbs">'+SKILLS.map(k=>skillOrb(k,have[k],need[k],true)).join("")+'</div>';}

function pipelineStrip(p){const index=PHASES.findIndex(x=>x.name===p.stage);return '<div class="pipeline-strip">'+PHASES.map((x,i)=>'<span class="'+(i===index?'current':i<index||p.stage==="Ready to Release"?'done':'')+'">'+(i+1)+'. '+x.name+'</span>').join("")+'</div>';}
function renderGacha(s){const games=s.projects.filter(p=>p.design?.model==="Gacha"&&p.stage!=="Concept");document.getElementById("character-workspace").innerHTML=games.map(p=>`<section class="production-card"><h3>${escapeHTML(p.name)}</h3><form data-character-project="${escapeHTML(p.id)}"><input name="name" required maxlength="60" placeholder="Character name"><select name="rarity"><option value="4">4 star · $30k</option><option value="5">5 star · $60k</option></select><select name="element">${ELEMENTS.map(x=>`<option>${x}</option>`).join("")}</select><select name="role">${ROLES.map(x=>`<option>${x}</option>`).join("")}</select><button class="primary">Develop character</button></form><p>Character team minimum: Art 30 · Design 25 · Engineering 20 · QA 15</p>${(p.characters??[]).map(c=>`<p class="character-token rarity-${c.rarity}">${"★".repeat(c.rarity)} ${escapeHTML(c.name)} · ${escapeHTML(c.element)} · ${escapeHTML(c.role)} · ${c.remaining?c.remaining+" months remaining":"Ready · Quality "+c.quality}</p>`).join("")}${p.stage==="Released"?`<form data-live-project="${escapeHTML(p.id)}"><select name="employee">${s.employees.filter(e=>["development","art","audio","publishing"].includes(e.departmentId)&&!s.projects.some(x=>x.assignedEmployeeIds.includes(e.id))).map(e=>`<option value="${escapeHTML(e.id)}">${escapeHTML(e.name)}</option>`).join("")}</select><button class="secondary">Assign live staff</button></form>${p.assignedEmployeeIds.map(id=>`<button class="secondary" data-live-remove="${escapeHTML(p.id)}" data-employee="${escapeHTML(id)}">Remove ${escapeHTML(s.employees.find(e=>e.id===id)?.name??id)}</button>`).join(" ")}`:""}</section>`).join("")||"<p>Create a gacha game and complete concept first.</p>";document.getElementById("banner-workspace").innerHTML=games.filter(p=>p.stage==="Released").map(p=>`<section class="production-card"><h3>${escapeHTML(p.name)}</h3><p>Trust ${p.trust??75}/100 · Currency distributed ${p.premiumCurrency??0} · Last banner revenue ${money(p.bannerRevenue??0)}</p><p>5-star base rate 0.6% · 90-pull pity · 50% featured chance</p><p>${p.banner?.remaining>0?"Banner active":"No active banner"}</p>${(p.characters??[]).filter(c=>!c.remaining).map(c=>`<button class="secondary" data-banner-project="${escapeHTML(p.id)}" data-character="${escapeHTML(c.id)}" ${p.banner?.remaining>0?"disabled":""}>Feature ${escapeHTML(c.name)}</button>`).join(" ")}</section>`).join("")||"<p>Release a gacha title to run banners.</p>";}
