const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8').replace(/\r\n/g, '\n');

function build() {
  const html = read('index.html');
  const groups = html.match(/^const CFG = (\{[\s\S]*?^\});/m)?.[1];
  const numbers = html.match(/^const pN = [\s\S]*?^const pP = [\s\S]*?^\};/m)?.[0];
  const parser = html.match(/^function parseDailyWithMap\(rows\) \{[\s\S]*?^\}/m)?.[0];
  if (!groups || !numbers || !parser) throw new Error('No se localizaron el mapa y los parsers compartidos de Operaciones.');
  return ['// Generado por scripts/build-ops-close.cjs.', `const PCC_OPS_GRUPOS_BASE = ${groups};`, numbers, parser,
    read('data-quality.js'), read('operations-history-model.js'), read('apps-script/production-wip/CierreOperaciones.gs')].join('\n\n');
}

if (require.main === module) {
  if (process.argv[2]) fs.writeFileSync(process.argv[2], build());
  else process.stdout.write(build());
}
module.exports = build;
