import { startResearch, startTraining, campaign } from "./systems/growth.js";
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

function handleHire(event) {
  event.preventDefault();
  const error = document.getElementById("hire-error");
  const result = hireEmployee(state,{
    name:document.getElementById("hire-name").value,
    role:document.getElementById("hire-role").value,
    departmentId:document.getElementById("hire-department").value
  });
  if (!result.ok) { error.textContent=result.reason; return; }
  error.textContent="";
  document.getElementById("hire-form").reset();
  syncDepartmentSelect();
  persistAndRender();
}

function handleEmployeeAction(event) {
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

function syncDepartmentSelect() {
  const department=getRoleDepartment(document.getElementById("hire-role").value);
  if(department)document.getElementById("hire-department").value=department;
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
document.getElementById("hire-form").addEventListener("submit",handleHire);
document.getElementById("employee-list").addEventListener("click",handleEmployeeAction);
document.getElementById("office-upgrades").addEventListener("click",handleUpgrade);
document.getElementById("project-panel").addEventListener("click",handleProductionAction);
document.getElementById("location-panel").addEventListener("click",handleLocationUpgrade);
document.getElementById("hire-role").addEventListener("change",syncDepartmentSelect);

const yearSelect=document.getElementById("founding-year");
const currentYear=new Date().getFullYear();
for(let year=currentYear;year>=1998;year-=1){const option=document.createElement("option");option.value=String(year);option.textContent=String(year);yearSelect.appendChild(option);}
HIRABLE_ROLES.forEach(role=>{const option=document.createElement("option");option.value=role;option.textContent=`${role} · $${getRoleSalary(role).toLocaleString("en-US")}/mo`;document.getElementById("hire-role").appendChild(option);});
syncDepartmentSelect();
if(state){renderDashboard(state);showDashboard();}else{showSetup();}

// Keep all panels mounted so existing forms and event handlers remain intact.
function selectManagementTab(tab,sub) {
  for (const button of document.querySelectorAll("[data-tab]")) button.setAttribute("aria-pressed", String(button.dataset.tab === tab));
  const panels=[...document.querySelectorAll("[data-screen]")];
  const subs=[...new Set(panels.filter(p=>p.dataset.screen===tab).map(p=>p.dataset.sub).filter(Boolean))];
  sub=subs.includes(sub)?sub:subs[0];
  const nav=document.getElementById("management-subtabs");nav.replaceChildren();nav.hidden=subs.length<2;
  for(const name of subs){const b=document.createElement("button");b.type="button";b.textContent=name;b.setAttribute("aria-pressed",String(name===sub));b.addEventListener("click",()=>selectManagementTab(tab,name));nav.append(b);}
  for(const panel of panels)panel.hidden=panel.dataset.screen!==tab || (!!panel.dataset.sub && panel.dataset.sub!==sub);
  document.getElementById("management-content").scrollTop=0;
}
for (const button of document.querySelectorAll("[data-tab]")) button.addEventListener("click", () => selectManagementTab(button.dataset.tab));
selectManagementTab("overview");

document.getElementById("compact-mode").addEventListener("change",event=>{if(!state)return;state.settings.compact=event.target.checked;persistAndRender();});
document.getElementById("export-save").addEventListener("click",()=>{if(!state)return;const url=URL.createObjectURL(new Blob([JSON.stringify(state,null,2)],{type:"application/json"}));const a=document.createElement("a");a.href=url;a.download="gacha-studio-save.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);});

document.getElementById("import-save").addEventListener("change",async event=>{const file=event.target.files[0];try{if(!file)return;if(file.size>5000000)throw Error("Save exceeds 5 MB");const candidate=normalizeSave(JSON.parse(await file.text()));if(!window.confirm("Replace current company with this backup?"))return;if(!saveState(candidate))throw Error("Unable to store backup");state=candidate;renderDashboard(state);showDashboard();}catch(error){window.alert("Import failed: "+error.message);}finally{event.target.value="";}});

for(const [id,attr,action] of [["research-list","research",b=>startResearch(state,b.dataset.research)],["training-list","train",b=>startTraining(state,b.dataset.train)],["marketing-list","campaign",b=>campaign(state,b.dataset.campaign,Number(b.dataset.amount))]])document.getElementById(id).addEventListener("click",e=>{const b=e.target.closest("[data-"+attr+"]");if(!b||!state)return;const r=action(b);if(!r.ok)window.alert(r.reason);else persistAndRender();});
