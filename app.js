import {example, validate, weeks, forecast} from './model.js';
const $ = id => document.getElementById(id);
const key = 'isr-ordering.scenario.v2';
let scenario = example();
let selectedWeek = 4;
const el = (tag, text) => Object.assign(document.createElement(tag), {textContent: text ?? ''});
const notice = text => $('notice').textContent = text;

function numeric(value, label, update, min = 0, max = Infinity) {
  const input = el('input');
  Object.assign(input, {type:'number', min:String(min), step:'any', value});
  if (Number.isFinite(max)) input.max = String(max);
  input.setAttribute('aria-label', label);
  input.onchange = () => {
    const n = input.valueAsNumber;
    if (!Number.isFinite(n) || n < min || n > max) {
      input.value = value;
      notice('Enter a value within the allowed range.');
      return;
    }
    value = n;
    update(n);
    $('issues').replaceChildren();
    $('status').textContent = 'Inputs updated';
  };
  return input;
}
function setupTable(id, labels) {
  const table = $(id), head = table.createTHead(), row = head.insertRow();
  for (const label of labels) row.append(el('th', label));
  return table.createTBody();
}
function render() {
  $('issues').replaceChildren();
  $('status').textContent = 'Ready for input';
  $('week-entry').replaceChildren();
  $('gamma-field').replaceChildren(numeric(scenario.gamma, 'Final inventory weight', n => scenario.gamma = n));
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
      $('status').textContent = 'Inputs updated';
      $('issues').replaceChildren();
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
$('check').onclick = async () => {
  if (location.protocol === 'file:') return notice('This local preview supports editing and saving inputs. The solver connects through the hosted API.');
  try {
    const snapshot = JSON.stringify(scenario);
    const inputs = validate(scenario);
    inputs.items = inputs.items.map(item => ({...item, demand: forecast(item.demand)}));
    if (inputs.items.some(item => item.demand.includes(null))) return notice('Enter Week 1 demand for each item to start the forecast.');
    const response = await fetch('/api/solve', {method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(inputs)});
    const data = await response.json();
    if (snapshot !== JSON.stringify(scenario)) return;
    $('status').textContent = response.ok ? data.status : 'Solver unavailable';
    $('issues').replaceChildren();
    notice(data.message);
    for (const item of data.items ?? []) $('issues').append(el('p', item.name+' — Orders: '+item.orders.join(', ')+' · Inventory: '+item.inventory.join(', ')));
  } catch (e) { notice(e.message); }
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
$('entry-week').onchange = () => { selectedWeek = Number($('entry-week').value); render(); };
selectNextWeek();
render();
try { if (localStorage.getItem(key)) load(); } catch {}



