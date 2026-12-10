import {example, validate, weeks, forecast} from './model.js';
const $ = id => document.getElementById(id);
const key = 'isr-ordering.scenario.v2';
let scenario = example();
let selectedWeek = 4;
let revision = 0;
const el = (tag, text) => Object.assign(document.createElement(tag), {textContent: text ?? ''});
const notice = text => $('notice').textContent = text;
const fmt = n => n.toLocaleString(undefined, {maximumFractionDigits: 3});

function inputsUpdated() {
  revision++;
  $('issues').replaceChildren();
  $('status').textContent = 'Inputs updated';
  $('status').className = 'badge';
  $('result-note').textContent = 'Run the model to calculate a plan for these inputs.';
  notice('');
}

function numeric(value, label, update, min = 0, max = Infinity, step = 'any') {
  const input = el('input');
  Object.assign(input, {type:'number', min:String(min), step, value});
  if (Number.isFinite(max)) input.max = String(max);
  input.setAttribute('aria-label', label);
  input.onchange = () => {
    const n = input.valueAsNumber;
    if (!Number.isFinite(n) || n < min || n > max || (step === '1' && !Number.isInteger(n))) {
      input.value = value;
      notice('Enter a value within the allowed range.');
      return;
    }
    value = n;
    update(n);
    inputsUpdated();
  };
  return input;
}
function setupTable(id, labels) {
  const table = $(id), head = table.createTHead(), row = head.insertRow();
  for (const label of labels) row.append(el('th', label));
  return table.createTBody();
}
function render(resetResults = true) {
  if (resetResults) {
    inputsUpdated();
    $('status').textContent = 'Ready for input';
  }
  $('week-entry').replaceChildren();
  $('gamma-field').replaceChildren(numeric(scenario.gamma, 'Final inventory weight', n => scenario.gamma = n));
  $('minimum-field').replaceChildren(numeric(scenario.minimum, 'Minimum pallets per order', n => scenario.minimum = n));
  $('limit-field').replaceChildren(numeric(scenario.M, 'Maximum units per order', n => scenario.M = n, 1, Infinity, '1'));
  $('parameters').replaceChildren();
  $('matrix').replaceChildren();
  const params = setupTable('parameters', ['Item','Capacity · units','Starting inventory · units','Pallet fraction per unit']);
  const demand = setupTable('matrix', ['Item', ...weeks.slice(1).map(t => 'W'+t)]);
  for (const a of scenario.items) {
    const row = params.insertRow();
    row.append(el('th', a.name));
    for (const [field,label,min,max] of [['capacity','capacity',0,Infinity],['initial','starting inventory',0,Infinity],['volume','pallet fraction',0.000001,1]]) {
      row.insertCell().append(numeric(a[field], a.name+' '+label, n => a[field] = n, min, max));
    }
    const line = demand.insertRow();
    line.append(el('th',a.name));
    const estimates = forecast(a.demand);
    const entry = document.createElement('label');
    entry.append(el('span', a.name));
    const input = el('input');
    Object.assign(input, {type:'number', min:'0', step:'any',
      value:a.demand[selectedWeek] ?? '', placeholder:estimates[selectedWeek] ?? 'No prior data'});
    input.setAttribute('aria-label', a.name+' demand for week '+selectedWeek);
    input.onchange = () => {
      if (input.validity.badInput || (input.value !== '' && (!Number.isFinite(input.valueAsNumber) || input.valueAsNumber < 0))) {
        input.value = a.demand[selectedWeek] ?? '';
        return notice('Enter a nonnegative demand or leave the field blank.');
      }
      a.demand[selectedWeek] = input.value === '' ? null : input.valueAsNumber;
      inputsUpdated();
      const updated = forecast(a.demand);
      input.placeholder = updated[selectedWeek] ?? 'No prior data';
      for (const t of weeks.slice(1)) {
        line.cells[t].textContent = updated[t] ?? '—';
        line.cells[t].classList.toggle('estimated', a.demand[t] === null);
      }
    };
    entry.append(input);
    $('week-entry').append(entry);
    for (const t of weeks.slice(1)) {
      const cell = line.insertCell();
      cell.textContent = estimates[t] ?? '—';
      if (a.demand[t] === null) cell.className = 'estimated';
    }
  }
}
function load() {
  try {
    const saved = localStorage.getItem(key);
    if (!saved) return notice('No saved scenario in this browser yet.');
    scenario = validate(JSON.parse(saved)); selectNextWeek();
    render();
    notice('Saved inputs loaded.');
  } catch { notice('Saved inputs could not be loaded. You can import a JSON file instead.'); }
}
$('save-local').onclick = () => {
  try {
    localStorage.setItem(key, JSON.stringify(validate(scenario)));
    notice('All inputs saved in this browser.');
  } catch { notice('Browser storage is unavailable. Export a JSON copy to keep your inputs.'); }
};
$('load-local').onclick = load;
$('reset').onclick = () => { scenario = example(); selectNextWeek(); render(); notice('Example inputs loaded. Your saved copy is still available.'); };
$('save').onclick = () => {
  const url = URL.createObjectURL(new Blob([JSON.stringify(scenario,null,2)], {type:'application/json'}));
  const a = el('a'); a.href=url; a.download='isr-ordering-inputs.json'; a.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('import').onclick = () => $('file').click();
$('file').onchange = async () => {
  try {
    const file = $('file').files[0];
    if (!file) return;
    if (file.size > 1000000) throw Error('Choose a JSON file smaller than 1 MB.');
    scenario = validate(JSON.parse(await file.text())); selectNextWeek();
    render();
    notice('Inputs imported. Save in this browser to reuse them next time.');
  } catch (e) { notice(e.message); }
  finally { $('file').value=''; }
};
function resultTable(title, headers, rows, parent = $('issues')) {
  parent.append(el('h3', title));
  const wrap = el('div'); wrap.className = 'scroll';
  const table = el('table');
  const head = table.createTHead().insertRow();
  headers.forEach(label => head.append(el('th', label)));
  const body = table.createTBody();
  for (const values of rows) {
    const row = body.insertRow();
    values.forEach((value, i) => row.append(el(i === 0 ? 'th' : 'td', value)));
  }
  wrap.append(table); parent.append(wrap);
}

function showResults(data) {
  $('status').textContent = data.status === 'infeasible' ? 'Infeasible' : 'Optimal';
  $('status').className = 'badge ' + (data.status === 'infeasible' ? 'bad' : 'good');
  $('result-note').textContent = data.message;
  $('issues').replaceChildren();
  if (!data.items) return;
  const feature = el('div'); feature.className = 'feature';
  feature.append(el('span', 'Orders over the semester'), el('strong', data.num_orders),
    el('p', data.order_weeks.length ? 'Place orders in weeks ' + data.order_weeks.join(', ') + '.' : 'Starting inventory covers all demand.'));
  $('issues').append(feature);
  const metrics = el('div'); metrics.className = 'metrics';
  for (const [label, value] of [['Total pallets', data.total_pallets], ['Objective value', data.objective]]) {
    const card = el('article'); card.append(el('span', label), el('strong', fmt(value))); metrics.append(card);
  }
  $('issues').append(metrics, el('p', 'Objective = number of orders + final inventory weight × ending units.'));
  resultTable('Item totals', ['Item', 'Ordered units', 'Ending units'],
    data.items.map(item => [item.name, fmt(item.total_ordered), fmt(item.final_inventory)]));
  if (data.order_weeks.length) {
    resultTable('Order schedule', ['Place in week', 'Arrives in week', ...data.items.map(item => item.name), 'Pallets'],
      data.order_weeks.map(t => [t, t + 1, ...data.items.map(item => fmt(item.orders[t])), fmt(data.pallets[t])]));
  }
  const details = el('details'); details.append(el('summary', 'Weekly inventory'));
  details.append(el('p', "Inventory before each week's demand. Ending units are after Week 16 demand."));
  resultTable('Inventory · units', ['Item', ...weeks.slice(1).map(t => 'W' + t), 'Ending'],
    data.items.map(item => [item.name, ...item.inventory.slice(1).map(fmt), fmt(item.final_inventory)]), details);
  $('issues').append(details);
}

$('check').onclick = async () => {
  if (location.protocol === 'file:') return notice('Start python server.py and open http://localhost:8000 to run the model.');
  let runRevision;
  try {
    const inputs = validate(scenario);
    inputs.items = inputs.items.map(item => ({...item, demand: forecast(item.demand)}));
    if (inputs.items.some(item => item.demand.includes(null))) return notice('Enter Week 1 demand for each item to start the forecast.');
    runRevision = revision;
    $('check').disabled = true;
    $('check').textContent = 'Running model…';
    $('status').textContent = 'Solving';
    $('status').className = 'badge';
    $('issues').replaceChildren();
    $('result-note').textContent = 'Calculating an ordering plan…';
    notice('');
    const response = await fetch('/api/solve', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(inputs)});
    const data = await response.json();
    if (runRevision !== revision) return;
    if (!response.ok) throw Error(data.message || 'The model could not be run.');
    showResults(data);
  } catch (e) {
    if (runRevision !== undefined && runRevision !== revision) return;
    $('status').textContent = 'Unable to run';
    $('status').className = 'badge bad';
    $('result-note').textContent = 'Check the inputs and try again.';
    notice(e.message);
  } finally {
    $('check').disabled = false;
    $('check').textContent = 'Run model';
  }
};
for (const t of weeks.slice(1)) {
  const option = el('option', 'Week '+t);
  option.value = t;
  $('entry-week').append(option);
}
function selectNextWeek() {
  const next = weeks.slice(1).find(t => scenario.items.some(item => item.demand[t] === null));
  selectedWeek = next ?? 16;
  $('entry-week').value = selectedWeek;
}
$('entry-week').onchange = () => { selectedWeek = Number($('entry-week').value); render(false); };
selectNextWeek();
render();
try { if (localStorage.getItem(key)) load(); } catch {}



