export const items = ['Chicken Tenders', 'Boba', 'Tea', 'Syrup', 'Rice'];
export const weeks = Array.from({length: 17}, (_, t) => t);
export function example() {
  return {version: 2, gamma: 0.01, minimum: 2, M: 1000, weeks,
    items: items.map((name, i) => ({
      name, capacity: [600,400,300,240,800][i],
      volume: [0.01,0.01,0.02,0.02,0.005][i],
      initial: [200,120,100,80,300][i],
      demand: weeks.map(t => t === 0 ? 0 : t <= 3 ? [60,30,20,15,80][i] : null)
    }))};
}
export function validate(s) {
  const quantity = n => Number.isFinite(n) && n >= 0;
  if (s?.version !== 2 || !quantity(s.minimum) || !quantity(s.gamma) ||
      !Number.isInteger(s.M ?? 1000) || (s.M ?? 1000) < 1 ||
      s.weeks?.length !== weeks.length || !weeks.every(t => s.weeks[t] === t) ||
      s.items?.length !== items.length || !items.every((name,i) => {
        const a = s.items[i];
        return a?.name === name && quantity(a.capacity) && quantity(a.initial) &&
          quantity(a.volume) && a.volume > 0 && a.volume <= 1 &&
          a.demand?.length === weeks.length && weeks.every(t => a.demand[t] === null || quantity(a.demand[t]));
      })) throw Error('Use five items, weeks 0-16, nonnegative quantities and a positive integer order limit.');
  return {...s, M: s.M ?? 1000, items: s.items.map(item => ({...item, demand: [0, ...item.demand.slice(1)]}))};
}


export function forecast(demand) {
  const result = [0];
  for (let t = 1; t <= 16; t++) {
    const recent = result.slice(Math.max(1, t - 3), t).filter(Number.isFinite);
    result[t] = demand[t] ?? (recent.length
      ? Math.round(recent.reduce((sum, value) => sum + value, 0) / recent.length * 100) / 100
      : null);
  }
  return result;
}
