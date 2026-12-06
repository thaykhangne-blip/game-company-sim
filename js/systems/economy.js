import { addLog } from "../state/company-state.js";
import { advanceCalendar, getCurrentPeriod } from "./calendar.js";
import { syncDepartments } from "./people.js";
import { applyMonthlyWorkforceEffects } from "./operations.js";
import { advanceProductionMonth } from "./production.js";

export function calculatePayroll(departments) {
  return departments.reduce((total, department) => total + department.monthlyPayroll, 0);
}

export function runMonth(state) {
  const period = getCurrentPeriod(state.calendar);
  const openingCash = state.finance.cash;
  syncDepartments(state);
  const payroll = calculatePayroll(state.departments);
  const overhead = state.finance.monthlyOverhead;
  const production = advanceProductionMonth(state);
  const developmentSpend = production.reduce((sum, item) => sum + item.spend, 0);
  const expenses = payroll + overhead + developmentSpend;
  const revenue = state.projects.filter(p => p.stage === "Released").reduce((sum,p) => sum + Math.round(18000 * (p.quality / 50) * Math.pow(0.97, Math.max(0,(state.calendar.year-(p.releaseYear ?? state.calendar.year))*12+state.calendar.month-(p.releaseMonth ?? state.calendar.month)))), 0);

  state.finance.revenueThisMonth = revenue;
  state.finance.expensesThisMonth = expenses;
  state.finance.totalRevenue += revenue;
  state.finance.totalExpenses += expenses;
  state.finance.cash += revenue - expenses;
  state.finance.profitThisMonth = revenue - expenses;
  state.finance.history ??= [];
  state.finance.history.push({ ...period, openingCash, payroll, overhead, developmentSpend, revenue, expenses, profit: revenue - expenses, cash: state.finance.cash });
  applyMonthlyWorkforceEffects(state);
  state.finance.companyValue = Math.max(0, Math.round(
    2_400_000 + state.finance.cash * 0.35 + state.reputation * 18_000
  ));
  addLog(state, `${period.monthName} ${period.year} closed. Revenue: ${revenue.toLocaleString("en-US")}. Payroll, premises and production costs: $${expenses.toLocaleString("en-US")}.`, "finance");
  advanceCalendar(state.calendar);
  return { period, payroll, overhead, developmentSpend, expenses, revenue,
    cash: state.finance.cash, bankrupt: state.finance.cash < 0 };
}

export function getCurrentPeriodLabel(calendar) {
  const period = getCurrentPeriod(calendar);
  return `${period.monthName} ${period.year}`;
}
