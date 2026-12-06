import { PHASES, phaseReady, teamSkills, phaseRequirements } from "./talent.js";
import { FEATURES, initializeLaunch } from "./growth.js";


export const GENRES = ["Action RPG", "Turn-Based RPG", "Strategy", "Simulation", "Platformer", "Visual Novel"];
export const PLATFORMS = ["PC", "Mobile", "Console", "Multiplatform"];
export const SCOPES = {
  small: { label: "Small", budget: 90_000, baseMonths: 8, quality: 0 },
  medium: { label: "Medium", budget: 220_000, baseMonths: 14, quality: 8 },
  large: { label: "Large", budget: 480_000, baseMonths: 24, quality: 16 }
};
export const STAGES = [...PHASES.map(p=>p.name), "Ready to Release", "Released"];

export function createProject(state, input) {
  const name = String(input.name || "").trim();
  if (name.length < 2) return { ok: false, reason: "Give the game a name (at least two characters)." };
  if (!GENRES.includes(input.genre) || !PLATFORMS.includes(input.platform) || !SCOPES[input.scope]) {
    return { ok: false, reason: "Choose a valid genre, platform and scope." };
  }
  if (state.projects.some(project => project.name.toLowerCase() === name.toLowerCase())) {
    return { ok: false, reason: "A project with that name already exists." };
  }
  const scope = SCOPES[input.scope];
  const investment=input.investment??1;
  if(![0.8,1,1.3].includes(investment))return {ok:false,reason:"Invalid investment level."};
  const features=[...new Set(input.features??[])];
  if(features.some(id=>!Object.hasOwn(FEATURES,id)))return {ok:false,reason:"Invalid feature."};
  const budget=features.reduce((sum,id)=>sum+FEATURES[id].cost,0)+Math.round(scope.budget*investment*(input.platform==="Multiplatform"?1.4:1));
  const design={theme:input.theme??"Fantasy",art:input.art??"Anime",audience:input.audience??"Core",model:input.model??"Gacha",investment};
  for(const [key,options] of Object.entries({theme:["Fantasy","Sci-fi","Modern"],art:["Anime","Stylized","Realistic"],audience:["Core","Casual","Hardcore"],model:["Gacha","Free-to-play","Premium"]}))if(!options.includes(design[key]))return {ok:false,reason:"Invalid game design."};
  if (state.finance.cash < budget * 0.2) return { ok: false, reason: "You need at least 20% of the project budget in available cash to begin." };
  const project = {
    id: `project-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
    name, genre: input.genre, platform: input.platform, scope: input.scope,
    stage: "Concept", stageProgress: 0, overallProgress: 0,
    design, features, budget, spent: 0, quality: 50 + scope.quality + Math.round((investment-1)*20),
    assignedEmployeeIds: [], monthsInDevelopment: 0, qaScore: null
  };
  state.projects.push(project);
  log(state, `${name} entered concept development (${scope.label} ${input.genre}).`, "project");
  return { ok: true, project };
}

export function assignEmployee(state, projectId, employeeId) {
  const project = state.projects.find(item => item.id === projectId);
  const employee = state.employees.find(item => item.id === employeeId);
  if (!project || !employee) return { ok: false, reason: "Project or employee not found." };
  if (["Ready to Release", "Released"].includes(project.stage)) return { ok: false, reason: "Projects in QA-complete or released status cannot be reassigned." };
  const assignedElsewhere = state.projects.some(item => item.id !== projectId && item.assignedEmployeeIds.includes(employeeId));
  if (assignedElsewhere) return { ok: false, reason: "That employee is already assigned to another active project." };
  if (project.assignedEmployeeIds.includes(employeeId)) return { ok: false, reason: "That employee is already on this project." };
  if (!["development", "art", "audio", "publishing"].includes(employee.departmentId)) return { ok: false, reason: "Only production specialists can be assigned." };
  project.assignedEmployeeIds.push(employeeId);
  log(state, `${employee.name} assigned to ${project.name}.`, "project");
  return { ok: true };
}

export function unassignEmployee(state, projectId, employeeId) {
  const project = state.projects.find(item => item.id === projectId);
  if (!project) return { ok: false, reason: "Project not found." };
  project.assignedEmployeeIds = project.assignedEmployeeIds.filter(id => id !== employeeId);
  return { ok: true };
}

export function advanceProductionMonth(state) {
  const active = state.projects.filter(project => !["Ready to Release", "Released"].includes(project.stage));
  const results = [];
  for (const project of active) {
    const team = state.employees.filter(employee => project.assignedEmployeeIds.includes(employee.id));
    const devTeam = team.filter(employee => ["development", "art", "audio", "publishing"].includes(employee.departmentId));
    if (!devTeam.length) {
      log(state, `${project.name} is stalled. Assign a development, art or audio specialist to continue.`, "warning");
      continue;
    }
    if(project.stage==="Quality Assurance"){project.stage="Beta";}
    if(!phaseReady(state,project)){log(state,project.name+": team skill requirements not met.","warning");continue;}
    const missing=(project.features??[]).filter(id=>!devTeam.some(e=>e.departmentId===FEATURES[id]?.dept));
    if(project.stage==="Production"&&missing.length){log(state,project.name+": missing feature specialists.","warning");continue;}
    const capacity = Math.max(0.35, Math.min(1.5, (devTeam.length / 4) * (devTeam.length ? devTeam.reduce((s,e)=>s+e.skill,0) / devTeam.length / 75 : 0.5)));
    const phase=PHASES.find(x=>x.name===project.stage);if(!phase)continue;
    const increment=Math.max(1,Math.round(10000/(SCOPES[project.scope].baseMonths*phase.weight)*capacity*(state.research?.tools?.remaining===0?1.15:1)/(project.platform==="Multiplatform"?1.4:1)));
    const prior=PHASES.slice(0,PHASES.indexOf(phase)).reduce((n,x)=>n+x.weight,0);
    const work = Math.min(100 - project.stageProgress, increment);
    const monthlySpend = Math.max(0, Math.min(project.budget - project.spent, Math.round(project.budget * work * phase.weight / 10000)));
    project.monthsInDevelopment += 1;
    project.spent += monthlySpend;
    project.stageProgress = Math.min(100, project.stageProgress + increment);
    project.overallProgress = Math.min(100, Math.round(prior+phase.weight*project.stageProgress/100));
    if (project.stageProgress >= 100) {
      const previous = project.stage;
      const index = STAGES.indexOf(project.stage);
      project.stage = STAGES[Math.min(index + 1, STAGES.length - 1)];
      project.stageProgress = 0;
      if (previous === "Beta") {
        project.qaScore = Math.max(20, Math.min(100, Math.round(project.quality + (team.length ? team.reduce((s,e)=>s+e.skill,0)/team.length : 35) / 5 - 10)));
        const avg=dept=>{const staff=team.filter(e=>e.departmentId===dept);return staff.length?staff.reduce((n,e)=>n+e.skill,0)/staff.length:25;};
        project.qualityBreakdown={gameplay:Math.round(avg("development")),visuals:Math.round(avg("art")),audio:Math.round(avg("audio")),story:project.qaScore,stability:Math.round(avg("development"))};
        project.quality = Math.min(100,Math.round((project.qaScore+Object.values(project.qualityBreakdown).reduce((a,b)=>a+b,0)/5)/2)+(state.research?.pipeline?.remaining===0?5:0));
        project.defects=Math.max(0,100-project.qaScore);
      }
      if(project.stage==="Ready to Release"){project.overallProgress=100;const remainder=Math.max(0,project.budget-project.spent);project.spent+=remainder;results.push({id:project.id,spend:remainder});}
      log(state, `${project.name} moved into ${project.stage}.`, "project");
    } else {
      log(state, `${project.name}: ${project.stage} ${project.stageProgress}%.`, "project");
    }
    results.push({ id: project.id, spend: monthlySpend });
  }
  return results;
}

export function releaseProject(state, projectId) {
  const project = state.projects.find(item => item.id === projectId);
  if (!project || project.stage !== "Ready to Release") return { ok: false, reason: "The project must pass QA before release." };
  if(project.design?.model==="Gacha"&&!(project.characters??[]).some(c=>c.remaining===0))return {ok:false,reason:"Complete at least one launch character before release."};
  initializeLaunch(state,project);
  project.stage = "Released";
  project.assignedEmployeeIds = [];
  project.overallProgress = 100;
  project.releaseYear = state.calendar.year;
  project.releaseMonth = state.calendar.month;
  state.reputation = Math.min(100, state.reputation + Math.max(2, Math.round((project.quality - 40) / 10)));
  log(state, `${project.name} launched on ${project.platform}! QA score: ${project.qaScore ?? project.quality}/100.`, "project");
  return { ok: true, project };
}

function log(state, message, type) {
  state.log.unshift({ type, message });
  state.log = state.log.slice(0, 12);
}
