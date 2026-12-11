(function() {
  'use strict';
  const model = window.PccOpsHistoryModel;
  const get = id => document.getElementById(`ops-history-${id}`);
  const quantity = new Intl.NumberFormat('es-CO');
  const percent = new Intl.NumberFormat('es-CO', {style:'percent', maximumFractionDigits:2});
  const currency = new Intl.NumberFormat('es-CO', {style:'currency', currency:'COP', maximumFractionDigits:2});
  const month = new Intl.DateTimeFormat('es-CO', {month:'long', year:'numeric', timeZone:'UTC'});
  const format = (formatter, value) => value == null ? '—' : formatter.format(value);
  let rows = [];
  let pending;
  let loaded = false;

  const monthLabel = key => month.format(new Date(`${key}-01T12:00:00Z`));

  function metrics(row) {
    const wip = row.wip;
    return [
      ['Eficiencia', format(percent, row.efficiency), `${row.loaded} de ${row.expected} módulos con actividad`],
      ['Rentabilidad', format(percent, row.profitability)],
      ['Cumplimiento', format(percent, row.compliance)],
      ['No conforme', row.units > 0 ? format(percent, row.nonconforming / row.units) : '—',
        row.units > 0 ? `${quantity.format(row.nonconforming)} de ${quantity.format(row.units)} unidades` : 'Sin registros de calidad'],
      ['Unidades WIP', format(quantity, wip?.units), wip ? 'Corte '+wip.cutoff.split('-').reverse().join('/') : 'Sin corte WIP del mes'],
      ['Valor WIP conocido', format(currency, wip?.value), wip ? `${quantity.format(wip.matched)} de ${quantity.format(wip.active)} OP con costo` : 'Sin corte WIP del mes'],
    ];
  }

  function renderCards(visible) {
    get('summary').hidden = !visible.length;
    if (!visible.length) return;
    const select = get('month');
    const selected = select.value;
    select.replaceChildren(...visible.map(row => new Option(monthLabel(row.key), row.key)));
    const row = visible.find(item => item.key === selected) || visible[0];
    select.value = row.key;
    get('period').textContent = `Resultados de ${monthLabel(row.key)}`;
    get('cards').replaceChildren(...metrics(row).map(([label, value, note]) => {
      const card = document.createElement('div');
      const title = document.createElement('dt');
      const amount = document.createElement('dd');
      title.textContent = label;
      amount.textContent = value;
      card.append(title, amount);
      if (note) {
        const caption = document.createElement('small');
        caption.textContent = note;
        amount.append(caption);
      }
      return card;
    }));
  }

  function render() {
    const year = get('year').value;
    const visible = rows.filter(row => !year || row.key.startsWith(year));
    get('caption').textContent = year ? `Indicadores mensuales de ${year}` : 'Indicadores mensuales de Operaciones';
    get('empty').hidden = visible.length > 0;
    get('empty').textContent = rows.length ? 'No hay cierres registrados para este año.' : 'Todavía no hay cierres automáticos publicados.';
    get('table').hidden = visible.length === 0;
    renderCards(visible);
    get('month').onchange = () => renderCards(visible);
    get('body').replaceChildren(...visible.map(row => {
      const tr = document.createElement('tr');
      const th = document.createElement('th');
      th.scope = 'row';
      th.textContent = monthLabel(row.key);
      tr.append(th);
      for (const [, value, note] of metrics(row)) {
        const cell = tr.insertCell();
        cell.textContent = value;
        if (note) {
          const sub = document.createElement('small');
          sub.textContent = note;
          cell.append(sub);
        }
      }
      return tr;
    }));
  }

  async function readClose(read, sheet, range, parse) {
    try {
      return parse(await read(sheet, range));
    } catch (error) {
      if (error.status === 400 && (/Unable to parse range/i.test(error.message) || error.code === 'SOURCE_UNAVAILABLE')) return new Map();
      throw error;
    }
  }

  const readWip = read => readClose(read, 'OPS_WIP_CIERRES', 'A:E', model.readWip);

  async function load(read, force = false) {
    if (pending) return pending;
    if (loaded && !force) return;
    const sources = [
      ['Operaciones', () => readClose(read, 'OPS_CIERRES', 'A:H', model.readOps)],
      ['WIP', () => readWip(read)],
    ];
    get('status').textContent = 'Consultando los cierres registrados…';
    get('panel').setAttribute('aria-busy', 'true');
    pending = Promise.allSettled(sources.map(([, readSource]) => readSource())).then(results => {
      const unavailable = sources.filter((_, i) => results[i].status === 'rejected').map(([label]) => label);
      const data = results.map(result => result.status === 'fulfilled' ? result.value : new Map());
      rows = model.compile(...data);
      const selected = get('year').value;
      const years = [...new Set(rows.map(row => row.key.slice(0, 4)))];
      get('year').replaceChildren(new Option('Todos los años', ''), ...years.map(year => new Option(year, year)));
      get('year').value = years.includes(selected) ? selected : '';
      get('year').onchange = render;
      const messages = [];
      if (unavailable.length) messages.push(`Fuentes no disponibles: ${unavailable.join(', ')}.`);
      get('status').textContent = messages.join(' ');
      loaded = unavailable.length === 0 && rows.length > 0;
      render();
    }).finally(() => {
      get('panel').removeAttribute('aria-busy');
      pending = null;
    });
    return pending;
  }

  window.PccOpsHistory = {load, readWip, scope: () => get('year').value || 'Todos los años'};
})();
