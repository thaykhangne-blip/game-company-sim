import { advanceGacha } from "../systems/gacha.js";
import { advanceGrowth, gameRevenue } from "../systems/growth.js";
import { advanceIndustry } from "../systems/industry.js";
import { addLog } from "../state/company-state.js";
import { advanceCalendar, getCurrentPeriod } from "../systems/calendar.js";
import { syncDepartments, corporateBenefits } from "../systems/people.js";
import { applyMonthlyWorkforceEffects } from "../systems/operations.js";
import { advanceProductionMonth } from "../systems/production.js";

export function calculatePayroll(departments) {
  return departments.reduce((total, department) => total + department.monthlyPayroll, 0);
}

export function runMonth(state) {
  if (state.finance.cash < 0) return { cash: state.finance.cash, bankrupt: true, skipped: true };
  const draft = JSON.parse(JSON.stringify(state));
  const result = closeMonth(draft);
  if (![result.cash, result.expenses, result.revenue].every(Number.isFinite)) throw new Error("Invalid monthly financial result");
  Object.assign(state, draft);
  return result;
}

function closeMonth(state) {
  const period = getCurrentPeriod(state.calendar);
  const capitalSpend = state.finance.pendingCapitalSpend ?? 0;
  const programSpend=state.finance.pendingProgramSpend??0;
  const openingCash = state.finance.cash + capitalSpend + programSpend;
  syncDepartments(state);
  const payroll = calculatePayroll(state.departments);
  const benefits=corporateBenefits(state);
  const overhead = Math.round(state.finance.monthlyOverhead*(1-benefits.overheadDiscount));
  const production = advanceProductionMonth(state);
  const developmentSpend = production.reduce((sum, item) => sum + item.spend, 0);
  const expenses = payroll + overhead + developmentSpend + programSpend;
  const bannerRevenue=advanceGacha(state);
  const revenue = bannerRevenue + state.projects.filter(p => p.stage === "Released").reduce((sum,p) => sum + gameRevenue(p,Math.max(0,(state.calendar.year-(p.releaseYear ?? state.calendar.year))*12+state.calendar.month-(p.releaseMonth ?? state.calendar.month))), 0);

  state.finance.revenueThisMonth = revenue;
  state.finance.expensesThisMonth = expenses;
  state.finance.totalRevenue += revenue;
  state.finance.totalExpenses += expenses;
  state.finance.cash += revenue - expenses + programSpend;
  state.finance.profitThisMonth = revenue - expenses;
  state.finance.history ??= [];
  state.finance.history.push({ ...period, openingCash, payroll, overhead, developmentSpend, programSpend, capitalSpend, revenue, expenses, profit: revenue - expenses, cash: state.finance.cash });
  state.finance.pendingCapitalSpend = 0;
  state.finance.pendingProgramSpend=0;
  advanceGrowth(state);
  applyMonthlyWorkforceEffects(state);
  for(const e of state.employees)e.morale=Math.min(100,e.morale+benefits.moraleBonus);
  syncDepartments(state);
  state.finance.companyValue = Math.max(0, Math.round(
    2_400_000 + state.finance.cash * 0.35 + state.reputation * 18_000
  ));
  addLog(state, `${period.monthName} ${period.year} closed. Revenue: ${revenue.toLocaleString("en-US")}. Payroll, premises and production costs: $${expenses.toLocaleString("en-US")}.`, "finance");
  advanceIndustry(state,period);
  advanceCalendar(state.calendar);
  return { period, payroll, overhead, developmentSpend, programSpend, expenses, revenue,
    cash: state.finance.cash, bankrupt: state.finance.cash < 0 };
}

export function getCurrentPeriodLabel(calendar) {
  const period = getCurrentPeriod(calendar);
  return `${period.monthName} ${period.year}`;
}
