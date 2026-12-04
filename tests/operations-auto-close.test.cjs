const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const build = require('../scripts/build-ops-close.cjs');

test('el cálculo diario conserva el mapa del mes y registra una sola vez al cambiar de período', () => {
  const properties = new Map();
  const requests = [];
  const published = [];
  const read = [];
  let today = '2026-11-30';
  let config = {mes:'Noviembre', año:'2026', ids:{CORTE:'noviembre'}};
  let released = 0;
  const context = vm.createContext({
    PCC_OPS_PRIMER_CIERRE:'2026-11-30', PCC_OPS_CIERRES:'OPS_CIERRES', PCC_OPS_CIERRES_HEADER:[],
    Utilities:{formatDate:() => today},
    LockService:{getScriptLock:() => ({waitLock(){}, releaseLock(){released++;}})},
    PropertiesService:{getScriptProperties:() => ({getProperty:key => properties.get(key), setProperty:(key, value) => properties.set(key, value)})},
    ScriptApp:{getOAuthToken:() => 'test'}, Logger:{log(){}},
    UrlFetchApp:{fetch(url) {
      const body = url.includes('config.json') ? config : {values:[['Día','Unidades producidas','Unidades meta','Teóricos','Minutos reales','Ingresos','Total costos'], [30, 10, 20, 100, 80, 100, 10]]};
      if (url.includes('googleapis.com')) read.push(url);
      return {getResponseCode:() => 200, getContentText:() => JSON.stringify(body)};
    }},
    pccWipApi_(method, endpoint, body) {
      if (method === 'post') { published.push(body.requests[0]); return {}; }
      if (endpoint.startsWith('?fields')) return {sheets:published.length ? [{properties:{title:'OPS_CIERRES', sheetId:1}}] : []};
      return {values:[['O.P. número','CANTIDAD OP','NO CONFORMES COSTURA','FF PRESENTACIÓN'],['OP-1',100,5,'2026-11-30'],['OP-2',100,80,'2026-12-01']]};
    },
    pccWipRango_:range => range, pccWipValores_:() => published,
    pccOpsSolicitudesArchivo_(row) { requests.push(Array.from(row)); return [row]; },
  });
  vm.runInContext(build(), context);
  context.cerrarOperacionesAutomaticamente();
  assert.equal(published.length, 0);
  today = '2026-12-01';
  config = {mes:'Diciembre', año:'2026', ids:{CORTE:'diciembre'}};
  assert.match(context.cerrarOperacionesAutomaticamente(), /2026-11-30 registrado/);
  assert.match(read[0], /\/noviembre\//);
  assert.deepEqual(requests[0], ['2026-11-30', 0.8, 0.9, 0.5, 100, 5, 1, 1]);
  assert.match(context.cerrarOperacionesAutomaticamente(), /ya está registrado/);
  assert.equal(published.length, 1);
  assert.equal(released, 3);
});
