export function advisorStatus(state) {
  // One employment record, salary and training schedule serve both titles.
  const employees = [state, state?.otherGame].flatMap(game =>
    Array.isArray(game?.staff?.employees) ? game.staff.employees.filter(employee =>
      employee.role === 'advisor' && Number.isInteger(employee.skill) &&
      employee.skill >= 1 && employee.skill <= 5) : []);
  const ranked = employees.map(employee => ({ id: employee.id, name: employee.name,
    skill: employee.skill, trained: !!employee.training,
    effective: Math.max(1, employee.skill - (employee.training ? 1 : 0)) }))
    .sort((a, b) => b.effective - a.effective || b.skill - a.skill || a.id - b.id);
  const best = ranked[0] || null;
  return { hired: !!best, advisor: best, count: ranked.length, skill: best?.effective || 0,
    level: !best ? 'Not hired' : best.effective >= 5 ? 'Expert' :
      best.effective >= 4 ? 'Experienced' : best.effective >= 3 ? 'Capable' :
        best.effective >= 2 ? 'Developing' : 'Junior' };
}
