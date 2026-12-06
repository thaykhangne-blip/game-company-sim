export const SAVE_KEY = "gachaStudioSimulation";
export const STARTING_CASH = 850_000;
export const STARTING_REPUTATION = 10;
export const MONTHLY_OVERHEAD = 15_000;
export const MONTH_NAMES = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December"
];

export const STARTING_DEPARTMENTS = [
  { id: "management", name: "Management", headcount: 1, monthlyPayroll: 0 },
  { id: "development", name: "Development", headcount: 0, monthlyPayroll: 0 },
  { id: "art", name: "Art & Design", headcount: 0, monthlyPayroll: 0 },
  { id: "audio", name: "Audio", headcount: 0, monthlyPayroll: 0 },
  { id:"finance",name:"Finance",headcount:0,monthlyPayroll:0 },
  { id:"admin",name:"Office Administration",headcount:0,monthlyPayroll:0 },
  { id:"hr",name:"Human Resources",headcount:0,monthlyPayroll:0 },
  { id: "publishing", name: "Publishing", headcount: 0, monthlyPayroll: 0 }
];

export const PROJECT_BUDGET = 250_000;
export const PROJECT_MONTHLY_SPEND = 27_500;
export const PROJECT_MONTHLY_PROGRESS = 12;