(function(root) {
  'use strict';
  const sheet = 'OPS_FUENTES_MES';
  const header = ['PERIODO','FUENTES','ACTIVADO_EN'];
  const validPeriod = period => /^20\d{2}-(0[1-9]|1[0-2])$/.test(String(period ?? ''));
  const validKey = key => typeof key === 'string' && /^[A-Za-z][\w]{0,49}$/.test(key) && !['constructor','prototype'].includes(key);
  const safeLabel = name => typeof name === 'string' && !!name.trim() && !/[<>\x00-\x1f]/.test(name);
  const bookId = input => {
    const s = String(input ?? '').trim();
    if (/^[\w-]{20,100}$/.test(s)) return s;
    return s.match(/^https:\/\/docs\.google\.com\/spreadsheets\/d\/([\w-]{20,100})(?:[/?#]|$)/i)?.[1] || '';
  };
  function read(rows) {
    const records = new Map();
    if (!rows.length) return records;
    if (!header.every((name,i) => rows[0][i] === name)) throw new Error('Encabezados inválidos del registro de Operaciones.');
    for (const [period,json,activatedAt] of rows.slice(1)) {
      if (!period && !json) continue;
      if (!validPeriod(period)) throw new Error('Período inválido en el registro de Operaciones.');
      const config = JSON.parse(json);
      if (config?.periodo !== period || !Array.isArray(config.fuentes) || (!config.fuentes.length && config.sinFuentes !== true) ||
          !config.fuentes.every(f => f && validKey(f.pk) && validKey(f.mk) && bookId(f.id) === f.id &&
            !!f.id && safeLabel(f.sheet) && safeLabel(f.nombre) && (f.nombrePlanta == null || safeLabel(f.nombrePlanta)))) {
        throw new Error('Fuentes inválidas en el registro de Operaciones.');
      }
      records.set(period,{...config,activatedAt});
    }
    return records;
  }
  function apply(base, rows) {
    const months = 'Enero Febrero Marzo Abril Mayo Junio Julio Agosto Septiembre Octubre Noviembre Diciembre'.split(' ');
    const month = months.findIndex(name => name.toLowerCase() === String(base.mes).toLowerCase()) + 1;
    const basePeriod = month ? base.año + '-' + String(month).padStart(2,'0') : '';
    const records = read(rows);
    const latest = [...records.keys()].sort().at(-1);
    if (!latest || latest < basePeriod) return base;
    const record = records.get(latest);
    const ids = Object.fromEntries(record.fuentes.map(source => [source.pk,source.id]));
    return {...base, mes:months[Number(latest.slice(-2))-1], año:latest.slice(0,4), ids,
      fuentesOperaciones:record.fuentes, registroOperaciones:latest};
  }
  const api = {sheet, header, validPeriod, safeLabel, bookId, read, apply};
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.PccOpsSourceRegistry = api;
})(globalThis);
