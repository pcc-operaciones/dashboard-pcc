// Este archivo se instala junto con las funciones compartidas que genera build-ops-close.cjs.
const PCC_OPS_CONFIG_URL = 'https://pcc-operaciones.github.io/dashboard-pcc/config.json';
const PCC_OPS_CONFIG_PREFIX = 'OPS_CONFIG_PERIODO_';
const PCC_OPS_MESES = 'ENERO FEBRERO MARZO ABRIL MAYO JUNIO JULIO AGOSTO SEPTIEMBRE OCTUBRE NOVIEMBRE DICIEMBRE'.split(' ');

function pccOpsPeriodo_(config) {
  const month = PCC_OPS_MESES.indexOf(String(config.mes || '').trim().toUpperCase()) + 1;
  const year = String(config.año || '');
  if (!month || !/^20\d{2}$/.test(year) || !config.ids || typeof config.ids !== 'object') {
    throw new Error('El tablero no tiene una configuración mensual válida.');
  }
  return year + '-' + String(month).padStart(2, '0');
}

function pccOpsFuentes_(config) {
  const groups = JSON.parse(JSON.stringify(PCC_OPS_GRUPOS_BASE));
  Object.entries(config.ids).forEach(([key, id]) => { if (groups[key] && id) groups[key].id = id; });
  Object.entries(config.plantasExtra || {}).forEach(([key, data]) => {
    if (!groups[key] && data.id && data.id !== 'ID-DEL-ARCHIVO-DRIVE') groups[key] = {id:data.id, mods:data.mods || {}};
  });
  Object.entries(config.modulosExtra || {}).forEach(([key, data]) => {
    const [pk, mk] = key.split('|');
    if (groups[pk] && mk && data.sheet && data.sheet !== 'EF MOD8') groups[pk].mods[mk] = data.sheet;
  });
  return PccData.tasks(groups, config).items.map(({pk, mk}) => ({pk, id:groups[pk].id, sheet:groups[pk].mods[mk]}));
}

function pccOpsLeerModulo_(source, token) {
  const sheet = "'" + source.sheet.replace(/'/g, "''") + "'!A1:AF90";
  const url = 'https://sheets.googleapis.com/v4/spreadsheets/' + encodeURIComponent(source.id) + '/values/' + encodeURIComponent(sheet);
  const response = UrlFetchApp.fetch(url, {headers:{Authorization:'Bearer ' + token}, muteHttpExceptions:true});
  if (response.getResponseCode() !== 200) throw new Error('HTTP ' + response.getResponseCode());
  const parsed = parseDailyWithMap(JSON.parse(response.getContentText()).values || []);
  if (parsed.cm.dia == null) throw new Error('Encabezado diario no reconocido');
  return {pk:source.pk, daily:parsed.daily};
}

function pccOpsUltimoMesCompleto_(today) {
  const [year, month] = today.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, 0)).toISOString().slice(0,10);
}

function pccOpsLeerConfiguracion_() {
  const response = UrlFetchApp.fetch(PCC_OPS_CONFIG_URL + '?cierre=' + Date.now(), {muteHttpExceptions:true});
  if (response.getResponseCode() !== 200) throw new Error('Configuración del tablero no disponible.');
  return JSON.parse(response.getContentText());
}

function pccOpsClaveFuente_(source) {
  return source.id + '|' + source.sheet.trim().toUpperCase();
}

function cerrarOperacionesAutomaticamente() {
  const lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    const today = Utilities.formatDate(new Date(), 'America/Bogota', 'yyyy-MM-dd');
    const cutoff = pccOpsUltimoMesCompleto_(today);
    const period = cutoff.slice(0,7);
    const config = pccOpsLeerConfiguracion_();
    const currentPeriod = pccOpsPeriodo_(config);
    const currentSources = pccOpsFuentes_(config);
    if (!currentSources.length) throw new Error('La configuración mensual no tiene módulos de Operaciones.');
    const properties = PropertiesService.getScriptProperties();
    properties.setProperty(PCC_OPS_CONFIG_PREFIX + currentPeriod, JSON.stringify(currentSources));
    if (cutoff < PCC_OPS_PRIMER_CIERRE) return 'Primer cierre a partir de noviembre de 2026.';
    const sheets = pccWipApi_('get', '?fields=sheets(properties(sheetId,title))').sheets || [];
    const byName = {};
    sheets.forEach(sheet => { byName[sheet.properties.title] = sheet.properties.sheetId; });
    const prior = byName[PCC_OPS_CIERRES] == null ? [] : pccWipValores_(PCC_OPS_CIERRES + '!A:A');
    if (prior.some(row => row[0] === cutoff)) return 'El cierre del ' + cutoff + ' ya está registrado.';

    const stored = properties.getProperty(PCC_OPS_CONFIG_PREFIX + period);
    if (!stored) throw new Error('No se guardó la configuración de Operaciones del mes ' + period + '.');
    const sources = JSON.parse(stored);
    const reused = currentPeriod > period ? new Set(currentSources.map(pccOpsClaveFuente_)) : new Set();
    const modules = [];
    const token = ScriptApp.getOAuthToken();
    for (const source of sources) {
      if (reused.has(pccOpsClaveFuente_(source))) {
        Logger.log('Cierre ' + period + ': fuente compartida con el mes nuevo ' + source.pk + ' / ' + source.sheet);
        continue;
      }
      try { modules.push(pccOpsLeerModulo_(source, token)); }
      catch (error) { Logger.log('Cierre ' + period + ': ' + source.pk + ' / ' + source.sheet + ' (' + error.message + ')'); }
    }
    const quality = pccWipApi_('get', pccWipRango_('CALIDAD_BD!A:N') + '?valueRenderOption=UNFORMATTED_VALUE').values || [];
    const row = PccOpsHistoryModel.snapshot(cutoff, modules, sources.length, PccOpsHistoryModel.qualityForMonth(quality, period), PccData.ops);
    if (row.slice(1,4).every(value => value === null)) throw new Error('No hay bases válidas para calcular los KPI del ' + period + '.');
    const cells = row.map(value => value === null ? '' : value);
    const requests = pccOpsSolicitudesArchivo_(cells, PCC_OPS_CIERRES, PCC_OPS_CIERRES_HEADER, byName, sheets, 1000000000);
    if (requests.length) pccWipApi_('post', ':batchUpdate', {requests});
    const status = 'Cierre ' + cutoff + ' registrado: ' + row[6] + ' de ' + row[7] + ' módulos con actividad.';
    Logger.log(status);
    return status;
  } finally {
    lock.releaseLock();
  }
}
