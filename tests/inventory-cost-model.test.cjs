const test=require('node:test');
const assert=require('node:assert/strict');
const {monthly,byArea}=require('../inventory-cost-model.js');
const {readWip}=require('../operations-history-model.js');

test('Costo inventarios: compara los saldos por área y conserva los datos pendientes',()=>{
 const cutoff='2026-11-12';
 assert.deepEqual(byArea([
  {area:'Inventario PT',value:80,agedValue:35,cutoff},
  {area:'Logística',value:50,agedValue:0,cutoff},
  {area:'Inventario PT',value:20,agedValue:null,cutoff},
  {area:'Ventas',value:null,agedValue:null,cutoff:''}
 ]),[
  {area:'Inventario PT',value:100,agedValue:35,cutoffs:[cutoff]},
  {area:'Logística',value:50,agedValue:0,cutoffs:[cutoff]},
  {area:'Ventas',value:null,agedValue:null,cutoffs:[]}
 ]);
});

test('Costo inventarios: distingue cierre exacto, corte parcial y fuente sin valoración',()=>{
 const pt=(cutoff,value)=>({cutoff,summary:[
  {company:'EU',knownValue:value,knownCostUnits:1,missingCostUnits:0},
  {company:'TEX',knownValue:0,knownCostUnits:0,missingCostUnits:3}
 ]});
 const log=(cutoff,value)=>({cutoff,summary:[{company:'EU',value}]});
 const source={currentMonth:'2026-11',count:3,company:'EU',
  pt:[pt('2026-08-31',60),pt('2026-09-30',70),pt('2026-10-29',90)],
  log:[log('2026-08-31',50),log('2026-09-30',60),log('2026-10-31',70)]};
 const exact=monthly({...source,exact:true});
 assert.deepEqual(exact.map(p=>p.total),[110,130,70]);
 assert.deepEqual(exact.map(p=>p.delta),[null,20,null]);
 const available=monthly(source);
 assert.equal(available[2].values.pt.cutoff,'2026-10-29');
 assert.equal(available[2].values.pt.exact,false);
 assert.equal(available[2].values.log.exact,true);
 assert.equal(available[2].total,null);
 assert.equal(monthly({...source,company:'TEX'})[0].values.pt.value,null);
 assert.equal(monthly({...source,company:''})[1].delta,null);
});

test('Costo inventarios: incorpora el cierre WIP de noviembre en ambos modos y solo para todas las empresas',()=>{
 const wip=[...readWip([
  ['FECHA_CORTE','UNIDADES_WIP','VALOR_CONOCIDO_COP','OP_ACTIVAS','OP_CON_COSTO'],
  ['2026-11-30',100,250,3,2],
  ['2026-12-31',80,150,2,2]
 ]).values()];
 const options={wip,currentMonth:'2026-12',count:2,
  pt:[{cutoff:'2026-11-30',summary:[{company:'EU',knownValue:400,knownCostUnits:10,missingCostUnits:0}]}],
  log:[{cutoff:'2026-11-24',summary:[{company:'EU',value:300}]}]};
 for(const exact of [false,true]){
  const [oct,nov]=monthly({...options,exact});
  assert.equal(oct.values.wip,null);
  assert.deepEqual(nov.values.wip,{cutoff:'2026-11-30',value:250,partial:true,exact:true});
  assert.deepEqual(nov.valued,exact?['wip','pt']:['wip','pt','log']);
  assert.equal(nov.total,exact?650:null);
  for(const company of ['EU','TEX'])assert.equal(monthly({...options,exact,company})[1].values.wip,null);
 }
 const earlier=[{cutoff:'2026-11-28',value:180,active:2,matched:2},{cutoff:'2026-11-24',value:200,active:2,matched:2}];
 assert.deepEqual(monthly({...options,wip:earlier})[1].values.wip,{cutoff:'2026-11-28',value:180,partial:false,exact:false});
 assert.equal(monthly({...options,wip:earlier,exact:true})[1].values.wip,null);
});
