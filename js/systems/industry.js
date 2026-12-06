const rivals = ["Nova Arc Games","Moonveil Interactive","Iron Lotus Studio","Pixel Harbor"];
export function ensureIndustry(state) {
 state.industry ??= { rivals:rivals.map((name,i)=>({name,reputation:25+i*12,revenue:40000+i*35000})), news:[] };
 state.settings ??= {compact:false};
 return state.industry;
}
export function advanceIndustry(state,period) {
 const industry=ensureIndustry(state), turn=state.calendar.monthCount;
 industry.rivals.forEach((r,i)=>{r.revenue=Math.max(1000,Math.round(r.revenue*(1+(((turn*7+i*3)%11)-5)/100)));r.reputation=Math.max(0,Math.min(100,r.reputation+((turn+i)%3)-1));});
 const rival=industry.rivals[turn%industry.rivals.length];
 const headlines=["announces a new game concept","expands its creative team","reports a new content milestone","reviews its publishing strategy"];
 industry.news.unshift({period:period.monthName+" "+period.year,headline:rival.name+" "+headlines[turn%4]+".",detail:"Estimated monthly revenue: $"+rival.revenue.toLocaleString("en-US")});
 industry.news.unshift({period:period.monthName+" "+period.year,headline:"Your studio closes another month",detail:"Operating result: $"+state.finance.profitThisMonth.toLocaleString("en-US")});
 industry.news=industry.news.slice(0,60);
}
