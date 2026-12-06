import { createCharacter, assignLiveStaff, startBanner } from "./systems/gacha.js";
import { generateCandidates } from "./systems/talent.js";
import { hireCandidate, corporateBenefits, promoteEmployee } from "./systems/people.js";
import { startResearch, startTraining, trainingCost, campaign } from "./systems/growth.js";
import { createCompany, loadState, saveState, clearState, addLog, normalizeSave } from "./state/company-state.js";
import { runMonth } from "./systems/economy.js";
import { renderDashboard, showDashboard, showSetup, showLoading } from "./ui/render.js";
import { HIRABLE_ROLES, getRoleDepartment, getRoleSalary, hireEmployee, fireEmployee } from "./systems/people.js";
import { purchaseOfficeUpgrade } from "./systems/operations.js";
import { createProject, assignEmployee, unassignEmployee, releaseProject } from "./systems/production.js";
import { upgradeLocation } from "./systems/locations.js";

let state = loadState();

function persistAndRender() { if (!saveState(state)) window.alert("Save failed. Your current session is still active, but progress may be lost on reload."); renderDashboard(state); }

function beginCompany(event) {
  event.preventDefault();
  const company = {
    companyName: document.getElementById("company-name").value.trim(),
    foundingYear: Number(document.getElementById("founding-year").value),
    ceoName: document.getElementById("ceo-name").value.trim()
  };
  const error = document.getElementById("error");
  if (!company.companyName || !company.ceoName || !company.foundingYear) {
    error.textContent = "Complete all three fields before establishing your company.";
    return;
  }
  if (company.foundingYear < 1998 || company.foundingYear > new Date().getFullYear()) {
    error.textContent = "Choose a valid founding year.";
    return;
  }
  const submit = document.querySelector("#company-form button[type='submit']");
  submit.disabled = true;
  showLoading("Registering your company and preparing the home office...");
  state = createCompany(company);
  window.setTimeout(() => {
    persistAndRender();
    showDashboard();
    submit.disabled = false;
  }, 1150);
}

function handleCreateProject(event) {
  event.preventDefault();
  const result = createProject(state, {
    name: document.getElementById("project-name").value,
    genre: document.getElementById("project-genre").value,
    platform: document.getElementById("project-platform").value,
    scope: document.getElementById("project-scope").value,
    theme:document.getElementById("project-theme").value, art:document.getElementById("project-art").value, audience:document.getElementById("project-audience").value, model:document.getElementById("project-model").value, investment:Number(document.getElementById("project-investment").value),features:[...document.querySelectorAll("input[name=feature]:checked")].map(e=>e.value)
  });
  if (!result.ok) { window.alert(result.reason); return; }
  document.getElementById("project-create-form").reset();
  selectManagementTab("development","Projects");
  persistAndRender();
}

function handleAdvanceMonth() {
  if (!state || state.finance.cash < 0) return;
  const result = runMonth(state);
  addLog(state, `Cash balance: ${new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:0}).format(result.cash)}.`, "finance");
  if (result.bankrupt) addLog(state,"WARNING: The company has run out of cash. The simulation is paused.","warning");
  persistAndRender();
}



function handleEmployeeAction(event) {
  const train=event.target.closest("[data-train]");if(train){const e=state.employees.find(x=>x.id===train.dataset.train);if(!e)return;const dialog=document.getElementById("training-dialog");dialog.dataset.employee=e.id;document.getElementById("training-title").textContent="Train "+e.name;document.getElementById("training-details").textContent="2 months · $"+trainingCost(state).toLocaleString()+" · +8 selected skill (general improves overall skill).";document.getElementById("training-error").textContent="";document.getElementById("training-course").value="general";updateTrainingSkill();dialog.showModal();return;}
  const promote=event.target.closest("[data-promote]");if(promote){if(!confirm("Promote employee with a 10% salary increase?"))return;const r=promoteEmployee(state,promote.dataset.promote);if(!r.ok)alert(r.reason);else persistAndRender();return;}
  const button=event.target.closest("[data-fire-employee]");
  if(!button)return;
  const employee=state.employees.find(item=>item.id===button.dataset.fireEmployee);
  if(!employee||!window.confirm(`Dismiss ${employee.name}? This removes their monthly salary from payroll.`))return;
  const result=fireEmployee(state,employee.id);
  if(!result.ok){window.alert(result.reason);return;}
  persistAndRender();
}

function handleUpgrade(event) {
  const button=event.target.closest("[data-upgrade]");
  if(!button)return;
  const result=purchaseOfficeUpgrade(state,button.dataset.upgrade);
  if(!result.ok){window.alert(result.reason);return;}
  persistAndRender();
}

function handleProductionAction(event) {
  const unassignButton = event.target.closest("[data-unassign-project]");
  if (unassignButton) {
    unassignEmployee(state, unassignButton.dataset.unassignProject, unassignButton.dataset.employeeId);
    persistAndRender();
    return;
  }
  const assignButton=event.target.closest("[data-assign-project]");
  if(assignButton){
    const projectId=assignButton.dataset.assignProject;
    const select=document.querySelector(`[data-assign-select="${projectId}"]`);
    if(!select?.value){window.alert("Choose a specialist to assign.");return;}
    const result=assignEmployee(state,projectId,select.value);
    if(!result.ok){window.alert(result.reason);return;}
    persistAndRender();
    return;
  }
  const releaseButton=event.target.closest("[data-release-project]");
  if(releaseButton){
    const result=releaseProject(state,releaseButton.dataset.releaseProject);
    if(!result.ok){window.alert(result.reason);return;}
    persistAndRender();
  }
}

function handleLocationUpgrade(event) {
  const button=event.target.closest("[data-location-upgrade]");
  if(!button)return;
  const result=upgradeLocation(state,button.dataset.locationUpgrade);
  if(!result.ok){window.alert(result.reason);return;}
  persistAndRender();
}



function handleReset() {
  if(!window.confirm("Start a new company? This will erase the current saved simulation."))return;
  clearState();state=null;showSetup();
  document.getElementById("company-form").reset();
  document.getElementById("error").textContent="";
}

document.getElementById("company-form").addEventListener("submit",beginCompany);
document.getElementById("advance-month").addEventListener("click",handleAdvanceMonth);
document.getElementById("project-create-form").addEventListener("submit",handleCreateProject);
document.getElementById("reset").addEventListener("click",handleReset);
document.getElementById("employee-list").addEventListener("click",handleEmployeeAction);
document.getElementById("office-upgrades").addEventListener("click",handleUpgrade);
document.getElementById("project-panel").addEventListener("click",handleProductionAction);
document.getElementById("location-panel").addEventListener("click",handleLocationUpgrade);

const yearSelect=document.getElementById("founding-year");
const currentYear=new Date().getFullYear();
for(let year=currentYear;year>=1998;year-=1){const option=document.createElement("option");option.value=String(year);option.textContent=String(year);yearSelect.appendChild(option);}
if(state){renderDashboard(state);showDashboard();}else{showSetup();}

// Keep all panels mounted so existing forms and event handlers remain intact.
let activeMenu="";
let menuTransition;
function selectManagementTab(tab,sub) {
  for (const button of document.querySelectorAll("[data-tab]")) button.setAttribute("aria-pressed", String(button.dataset.tab === tab));
  const panels=[...document.querySelectorAll("[data-screen]")];
  const subs=[...new Set(panels.filter(p=>p.dataset.screen===tab).map(p=>p.dataset.sub).filter(Boolean))];
  if(tab==="organization"){const order=["Departments","Recruitment","HR","Finance","Headquarters","Facilities"];subs.sort((a,b)=>order.indexOf(a)-order.indexOf(b));}
  sub=subs.includes(sub)?sub:subs[0];
  const key=tab+":"+sub;const changed=key!==activeMenu;activeMenu=key;
  const nav=document.getElementById("management-subtabs");nav.replaceChildren();nav.hidden=subs.length<2;
  for(const name of subs){const b=document.createElement("button");b.type="button";b.textContent=name;b.setAttribute("aria-pressed",String(name===sub));b.addEventListener("click",()=>selectManagementTab(tab,name));nav.append(b);}
  for(const panel of panels)panel.hidden=panel.dataset.screen!==tab || (!!panel.dataset.sub && panel.dataset.sub!==sub);
  const content=document.getElementById("management-content");
  if(changed){content.scrollTop=0;menuTransition?.cancel();if(!window.matchMedia("(prefers-reduced-motion: reduce)").matches&&content.animate){menuTransition=content.animate([{opacity:.35,transform:"translateY(5px)"},{opacity:1,transform:"translateY(0)"}],{duration:220,easing:"cubic-bezier(.2,.75,.25,1)"});}}

}
for (const button of document.querySelectorAll("[data-tab]")) button.addEventListener("click", () => selectManagementTab(button.dataset.tab));
selectManagementTab("overview");

document.getElementById("compact-mode").addEventListener("change",event=>{if(!state)return;state.settings.compact=event.target.checked;persistAndRender();});
document.getElementById("export-save").addEventListener("click",()=>{if(!state)return;const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="gacha-studio-save.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});

document.getElementById("import-save").addEventListener("change",async event=>{const file=event.target.files[0];try{if(!file)return;if(file.size>5000000)throw Error("Save exceeds 5 MB");const candidate=normalizeSave(JSON.parse(await file.text()));if(!window.confirm("Replace current company with this backup?"))return;if(!saveState(candidate))throw Error("Unable to store backup");state=candidate;renderDashboard(state);showDashboard();}catch(error){window.alert("Import failed: "+error.message);}finally{event.target.value="";}});

for(const [id,attr,action] of [["research-list","research",b=>startResearch(state,b.dataset.research)],["marketing-list","campaign",b=>campaign(state,b.dataset.campaign,Number(b.dataset.amount))]])document.getElementById(id).addEventListener("click",e=>{const b=e.target.closest("[data-"+attr+"]");if(!b||!state)return;const r=action(b);if(!r.ok)window.alert(r.reason);else persistAndRender();});

for(const role of HIRABLE_ROLES){const o=document.createElement("option");o.value=role;o.textContent=role;document.getElementById("candidate-role").append(o);}
document.getElementById("generate-candidates").addEventListener("click",()=>{if(!state)return;const role=document.getElementById("candidate-role").value;generateCandidates(state,role?[role]:HIRABLE_ROLES,getRoleDepartment,getRoleSalary,corporateBenefits(state).candidateBonus);persistAndRender();});
document.getElementById("candidate-list").addEventListener("click",e=>{const b=e.target.closest("[data-hire-candidate]");if(!b||!state)return;const r=hireCandidate(state,b.dataset.hireCandidate);document.getElementById("hire-error").textContent=r.ok?"":r.reason;if(r.ok)persistAndRender();});

document.getElementById("training-cancel").addEventListener("click",()=>document.getElementById("training-dialog").close());document.getElementById("training-confirm").addEventListener("click",()=>{const d=document.getElementById("training-dialog");const r=startTraining(state,d.dataset.employee,document.getElementById("training-course").value);if(!r.ok){document.getElementById("training-error").textContent=r.reason;return;}d.close();persistAndRender();});

function updateTrainingSkill(){const d=document.getElementById("training-dialog"),k=document.getElementById("training-course").value,e=state?.employees.find(x=>x.id===d.dataset.employee);const preview=document.getElementById("training-skill-preview");const v=k==="general"?e?.skill:e?.skills?.[k];preview.className="training-skill skill-"+k.toLowerCase();preview.textContent=k+": "+(v??0)+" → "+Math.min(100,(v??0)+8);}
document.getElementById("training-course").addEventListener("change",updateTrainingSkill);

document.getElementById("character-workspace").addEventListener("submit",e=>{e.preventDefault();const f=e.target,data=Object.fromEntries(new FormData(f));const r=f.dataset.characterProject?createCharacter(state,f.dataset.characterProject,data):assignLiveStaff(state,f.dataset.liveProject,data.employee);if(!r.ok)alert(r.reason);else persistAndRender();});
document.getElementById("character-workspace").addEventListener("click",e=>{const b=e.target.closest("[data-live-remove]");if(!b)return;const p=state.projects.find(x=>x.id===b.dataset.liveRemove);p.assignedEmployeeIds=p.assignedEmployeeIds.filter(id=>id!==b.dataset.employee);persistAndRender();});
document.getElementById("banner-workspace").addEventListener("click",e=>{const b=e.target.closest("[data-banner-project]");if(!b)return;const r=startBanner(state,b.dataset.bannerProject,b.dataset.character);if(!r.ok)alert(r.reason);else persistAndRender();});
