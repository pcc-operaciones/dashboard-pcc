(function(root){
'use strict';
const C=root.PccCostModel||(typeof require==='function'?require('./cost-model.js'):null);
const W=root.PccWipCostGroups||(typeof require==='function'?require('./wip-cost-groups.js'):null);
const finite=n=>typeof n==='number'&&Number.isFinite(n);
const norm=s=>String(s??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toUpperCase();
const company=s=>norm(s).includes('TEX')?'TEX':norm(s)==='EU'?'EU':'';
const hierarchy=[{company:'TEX',line:'TEXSION',cats:['EVA','LAXO','DISNEY','DOTACIÓN']},{company:'EU',line:'EU',cats:['EU Línea','EU Moda']},{company:'EU',line:'YETRO',cats:['YETRO']},{company:'EU',line:'TWO&TWO',cats:['TWO&TWO']}];
const stageFields=['fProg','fCorte','fConf','fTint','fPres'];
const stageNames=['Planeación','Corte','Confección','Tintorería','Presentación'];
const processNames={CORTE:'Corte',EU:'EU Línea',MODA:'EU Moda',TEX:'Costura TEX',SERV:'Servicios especiales',PRES:'Pres. TEX',PREU:'Pres. EU',PREU2:'Pres. EU2 Línea'};
function performanceDetail(mods,key,supported,calculate){
 const lastDay=key?new Date(Date.UTC(+key.slice(0,4),+key.slice(5,7),0)).getUTCDate():0;
 const days=supported?[...new Set(mods.flatMap(m=>(m.daily||[]).map(d=>Number(d.dia))).filter(d=>Number.isInteger(d)&&d>=1&&d<=lastDay))].sort((a,b)=>a-b):[];
 const processIds=[...Object.keys(processNames),...new Set(mods.map(m=>m.pk).filter(pk=>pk&&!processNames[pk]))];
 const metric=(field,meta)=>({meta,
  values:days.map(day=>calculate?.(mods.map(m=>({...m,daily:(m.daily||[]).filter(d=>Number(d.dia)===day)})),field)??null),
  processes:supported?processIds.map(id=>({id,name:processNames[id]||id,value:calculate?.(mods.filter(m=>m.pk===id),field)??null})).filter(p=>finite(p.value)):[]
 });
 return {days,efficiency:metric('ef',.75),compliance:metric('cumpl',1)};
}
const monthNames=['Ene.','Feb.','Mar.','Abr.','May.','Jun.','Jul.','Ago.','Sep.','Oct.','Nov.','Dic.'];
const stateOrder=['RETENIDO/INSUMOS','PLANEACION','CORTE','ESTAMPADO','BORDADO','CORTADO','CONFECCION','CONFECCIONADO','TINTORERIA','ESTAMPADO CONFECCIONADO','BORDADO CONFECCIONADO','NO CONFORME','COSTEO','PRESENTACION POR INSUMOS','PRESENTACION','PENDIENTE POR FICHA'];
function taxonomy(co,raw,description,inventory=false){
 const s=norm(raw),d=norm(description);let line=co==='TEX'?'TEXSION':co==='EU'?'EU':'Sin clasificar',cats=[];
 if(/YETRO/.test(s)){line='YETRO';cats=['YETRO'];}
 else if(/TWO|TYT/.test(s)){line='TWO&TWO';cats=['TWO&TWO'];}
 else if(co==='EU'){
  if(/MODA|NEW|NUEV/.test(s))cats=['EU Moda'];
  else if(/LINEA|BASICO|LIQUID|DOTAC/.test(s))cats=['EU Línea'];
 }else if(co==='TEX'){
  if(s==='EVA')cats=['EVA'];if(s==='LAXO')cats=['LAXO'];if(s==='DISNEY')cats=['DISNEY'];if(/DOTAC/.test(s))cats=['DOTACIÓN'];
  // Misma clasificación por descripción que los filtros del Inventario PT.
  if(inventory){cats=[];if(/DISNEY|MICKEY|MINNIE|FROZEN|MARVEL|CARS|SNOOPY|KUROM|HELLO KIT|SANRIO|JURASSIC|SPIDER/.test(d))cats.push('DISNEY');if(d.includes('EVA'))cats.push('EVA');if(d.includes('LAXO'))cats.push('LAXO');if(/DOTAC|UNIFORME/.test(d))cats.push('DOTACIÓN');}
 }
 return {company:co,line,cats};
}
function cleanFilters(value={}){
 const f={company:[...new Set((Array.isArray(value.company)?value.company:[]).filter(x=>['EU','TEX'].includes(x)))],line:[],category:[]};
 const allowed=hierarchy.filter(h=>!f.company.length||f.company.includes(h.company));
 f.line=[...new Set((Array.isArray(value.line)?value.line:[]).filter(x=>allowed.some(h=>h.line===x)))];
 f.category=[...new Set((Array.isArray(value.category)?value.category:[]).filter(x=>allowed.some(h=>(!f.line.length||f.line.includes(h.line))&&h.cats.includes(x))))];return f;
}
function matches(r,f){return (!f.company.length||f.company.includes(r.company))&&(!f.line.length||f.line.includes(r.line))&&(!f.category.length||r.cats.some(c=>f.category.includes(c)));}
const sum=(rows,key)=>rows.reduce((s,r)=>s+(finite(r[key])?r[key]:0),0);
const mean=(rows,key)=>{const valid=rows.filter(r=>finite(r[key]));return valid.length?sum(valid,key)/valid.length:null;};
function monthsBetween(from,to){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||!/^\d{4}-\d{2}-\d{2}$/.test(to||'')||from>to)return [];
 const result=[];let y=+from.slice(0,4),m=+from.slice(5,7);while(y+'-'+String(m).padStart(2,'0')<=to.slice(0,7)&&result.length<120){result.push(y+'-'+String(m).padStart(2,'0'));if(++m>12){m=1;y++;}}return result;
}
function movementSeries(rows,from,to,entryKey,exitKey,dateKey){
 const keys=monthsBetween(from,to);return {keys,labels:keys.map(key=>monthNames[+key.slice(5)-1]+(key.slice(0,4)!==to.slice(0,4)?' '+key.slice(0,4):'')+((key===from.slice(0,7)&&from.slice(8)!=='01')||(key===to.slice(0,7)&&+to.slice(8)!==new Date(Date.UTC(+to.slice(0,4),+to.slice(5,7),0)).getUTCDate())?'*':'')),received:keys.map(k=>sum(rows.filter(r=>String(r[dateKey]).slice(0,7)===k),entryKey)),shipped:keys.map(k=>sum(rows.filter(r=>String(r[dateKey]).slice(0,7)===k),exitKey)),from,to};
}
const activeStates={
 PLANEACION:['programacion','ini'], CORTE:['corte','ini'], CORTADO:['corte','fin'],
 BORDADO:['bordado','ini'], BORDADO_CONFECCIONADO:['bordado','fin'],
 CONFECCION:['confeccion','ini'], CONFECCIONADO:['confeccion','fin'],
 TINTORERIA:['tintoreria','ini'], PRESENTACION:['presentacion','ini']
};
const dayFormat=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/Bogota',year:'numeric',month:'2-digit',day:'2-digit'});
const bogotaDay=now=>dayFormat.format(now);
function daysSince(from,to){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(from||'')||from>to)return null;
 const start=new Date(from);
 if(!finite(+start)||start.toISOString().slice(0,10)!==from)return null;
 return Math.round((new Date(to)-start)/86400000);
}
function lotAge(lot,today=bogotaDay(new Date())){
 const state=activeStates[norm(lot.estado).replace(/ /g,'_')];
 const date=lot.stateSince||(state?lot.traza?.[state[0]]?.[state[1]]:null);
 const start=lot.traza?.programacion?.ini||lot.fProgD;
 const stateDays=daysSince(date,today),processDays=daysSince(start,today);
 return {stateSince:stateDays===null?null:date,stateDays,processSince:processDays===null?null:start,processDays};
}
function wipValuation(input,lots,match,supported){
 const cutoff=input?.costCutoff||'';
 if(!supported||!input?.costs?.size||daysSince(cutoff,cutoff)!==0)return null;
 const visible=lots.filter(match);
 const included=match;
 const byScope=W.groupCosts(lots,input.costs,lot=>included(lot)?'scope':'outside',true);
 const scope=byScope.get('scope')||{total:0,ops:0,withCost:0};
 const stages=W.groupCosts(lots,input.costs,lot=>included(lot)?lot.estado:null);
 const ageAtCut=lot=>lotAge(lot,cutoff).processDays;
 const ages=W.groupCosts(lots,input.costs,lot=>{
  if(!included(lot))return 'outside';
  const processDays=ageAtCut(lot);
  return processDays===null?'unknown':processDays>90?'aged':'recent';
 });
 const amount=group=>group&&(group.withCost||!group.ops)?group.total:null;
 const aged=ages.get('aged'),unknown=ages.get('unknown');
 return {cutoff,value:amount(scope),ops:scope.ops,withCost:scope.withCost,
  components:['mp','mo','cif'].map(key=>scope.withCost?scope[key]:null),
  agedValue:amount(aged)??(!aged&&!unknown?0:null),
  agedUnits:sum(visible.filter(lot=>ageAtCut(lot)>90),'cant'),
  agedPartial:!!unknown||!!aged&&aged.withCost<aged.ops,
  stages:[...stages].filter(([name])=>name!==null).map(([name,g])=>({name,value:amount(g),ops:g.ops,withCost:g.withCost}))};
}
function inventoryConsolidated({inv,log,ops}){
 const pt=inv.rows;
 const groups=[
  ['Inventario PT','Primeras',pt.filter(r=>!r.esSeg&&!r.esCobros)],
  ['Inventario PT','Segundas',pt.filter(r=>r.esSeg)],
  ['Inventario PT','Cobros',pt.filter(r=>!r.esSeg&&r.esCobros)]
 ].map(([area,section,rows])=>{
  const agedRows=rows.filter(r=>finite(r.u3)&&r.u3!==0);
  const valuedAge=agedRows.filter(r=>finite(r.c3)&&(r.c3!==0||r.missingCostUnits===0));
  return {area,section,cutoff:inv.cutoff,value:inv.ready?sum(rows,'knownValue'):null,
   status:inv.ready?(rows.some(r=>!finite(r.knownValue)||r.missingCostUnits>0)?'Costo conocido parcial':'Costo ERP'):inv.status,
   agedUnits:inv.ready?sum(agedRows,'u3'):null,
   agedValue:inv.ready&&(!agedRows.length||valuedAge.length)?sum(valuedAge,'c3'):null,
   agedStatus:inv.ready?(valuedAge.length<agedRows.length||agedRows.some(r=>r.missingCostUnits>0)?'Valoración parcial · costo faltante':'Costo ERP'):inv.status};
 });

 const otherWarehouse=row=>!log.warehouses.some(({warehouse})=>warehouse===row.warehouse);
 const additional=log.rows.filter(otherWarehouse);
 const logisticsScope=log.companies.join(' + ')+' · total por empresa'+(log.ready&&log.status!=='ready'?' · último corte validado':'');
 const logisticsGroup=(section,value,ageRows)=>{
  const quantities=new Map();
  if(log.ageReady)for(const {unit,qty} of ageRows){
   if(unit&&finite(qty?.[3]))quantities.set(unit,(quantities.get(unit)||0)+qty[3]);
  }
  return {area:'Logística',section,cutoff:log.meta.corte_inventario,value,status:log.ready?logisticsScope:log.status,
   agedValue:log.ageReady?sum(ageRows,'riskValue'):null,agedQuantities:[...quantities],
   agedStatus:log.ageReady?'FIFO estimado · '+logisticsScope:log.ageMessage||'Antigüedad FIFO no disponible'};
 };
 for(const {warehouse,name,value} of log.warehouses){
  groups.push(logisticsGroup(name,value,log.ageRows.filter(row=>row.warehouse===warehouse)));
 }
 const additionalAge=log.ageRows.filter(otherWarehouse);
 if(additional.length||additionalAge.length)groups.push(logisticsGroup('Otras bodegas',sum(additional,'costTotal'),additionalAge));
 const wip=ops.wipValue;
 groups.push(
  {area:'Operaciones PCC',section:'Producto en proceso (WIP)',cutoff:wip?.cutoff||'',value:wip?.value??null,units:ops.wipUnits,
   status:wip?wip.withCost+' de '+wip.ops+' OP con costo':!ops.wipSupported?'Categoría sin desglose':sourceWipStatus(ops.wipStatus),
   agedValue:wip?.agedValue??null,agedUnits:wip?.agedUnits??ops.agedUnits,
   agedStatus:wip?.agedPartial?'Parcial · faltan costos o fechas':wip?'Desde programación':'Costo WIP sin corte'},
  {area:'Ventas',section:'Inventario Tienda Yetro',cutoff:'',value:null,status:'Fuente por integrar',
   agedValue:null,agedStatus:'Fuente por integrar'},
  {area:'Ventas',section:'Inventario Tienda Two&Two',cutoff:'',value:null,status:'Fuente por integrar',
   agedValue:null,agedStatus:'Fuente por integrar'}
 );
 const valued=groups.filter(row=>finite(row.value));
 const partial=valued.length<groups.length||groups.some(row=>row.status==='Costo conocido parcial')||!!wip&&wip.withCost<wip.ops;
 const valuedAge=groups.filter(row=>finite(row.agedValue));
 return {rows:groups,total:valued.length?sum(valued,'value'):null,partial,
  agedTotal:valuedAge.length?sum(valuedAge,'agedValue'):null};
}
function sourceWipStatus(status){
 return status==='loading'?'Consultando':status==='error'?'Fuente no disponible':'Costo WIP sin corte';
}
function build(input,filterValue={},deps={},costSelection){
 const filters=cleanFilters(filterValue),key=deps.period?.(input.config)||null,year=key?.slice(0,4),monthCount=key?+key.slice(5):0,months=monthNames.slice(0,monthCount),keys=months.map((_,i)=>year+'-'+String(i+1).padStart(2,'0'));
 const scoped=filters.company.length===1||!!(filters.line.length||filters.category.length),match=r=>matches(r,filters);
 const ready=s=>s?.status==='ready',state=s=>s?.status||'loading';
 const rawCosts=ready(input.cos)?input.cos.rows||[]:[];
 const identities=new Map();
 const costs=rawCosts.map(r=>{const tax=C.classify(r),identity=JSON.stringify([tax.company,r.fecha,r.ref,r.lote??null]),occurrence=identities.get(identity)||0;identities.set(identity,occurrence+1);return {...r,...tax,id:'cost-'+encodeURIComponent(identity)+'-'+occurrence,sourceCategory:r.subcat||''};}).filter(match);
 const costPeriod=C.period(rawCosts,costSelection,deps.now?.()||new Date()),selected=costs.filter(r=>C.inPeriod(r,costPeriod)),validRent=selected.filter(r=>finite(r.rent));
 const costReady=ready(input.cos),costSummary=C.summary(selected),refs=C.references(selected);
 const lineMap={EU:'EU',TEXSION:'TEX',YETRO:'YETRO','TWO&TWO':'TWOTWO'};
 const nativeLines=filters.line.length?filters.line.map(line=>lineMap[line]):filters.company.length===1?filters.company[0]==='EU'?['EU','YETRO','TWOTWO']:['TEX']:[];
 const cos={status:state(input.cos),ready:costReady,period:costPeriod,count:costReady?costSummary.count:null,rent:costReady?costSummary.rent:null,ccu:costReady?costSummary.ccu:null,margin:costReady?costSummary.margin:null,profit:costReady?costSummary.profit:null,units:costReady?costSummary.units:null,negative:costReady&&validRent.length?validRent.filter(r=>r.rent<0):[],negativeCount:costReady&&validRent.length?validRent.filter(r=>r.rent<0).length:null,rows:selected,references:refs,rankings:C.rankings(refs),variation:C.variations(costs,costPeriod.anchor,new Set(refs.map(r=>r.id))),nativeFilters:{years:costPeriod.years,periods:costPeriod.periods,lineas:nativeLines,subcats:filters.category.length?[...new Set(costs.map(r=>r.sourceCategory))]:[]},monthly:costPeriod.keys.map(k=>{const rs=selected.filter(r=>r.fecha===k);return {rent:mean(rs,'rent'),ccu:mean(rs,'ccu'),margin:mean(rs,'margen')};}),records:input.cos?.records||[]};
 const wipReady=ready(input.wip),wipUnsupported=filters.category.some(x=>hierarchy[0].cats.includes(x));
 const normalizedLots=wipReady?(input.wip.all||[]).map(r=>({...r,...taxonomy(r.empresa,r.empresa==='TEX'?r.mundo:r.clasificacion)})):[];
 const allLots=normalizedLots.filter(match);
 const activeLot=r=>r.estado&&!['ENTREGADO','CANCELADO'].includes(r.estado)&&r.cant>0;
 const today=bogotaDay(deps.now?.()||new Date());
 const lots=allLots.filter(activeLot).map(r=>({...r,...lotAge(r,today)}));
 const states=[...new Set(lots.map(r=>r.estado))].sort((a,b)=>(stateOrder.indexOf(a)<0?99:stateOrder.indexOf(a))-(stateOrder.indexOf(b)<0?99:stateOrder.indexOf(b))).map(name=>{const rows=lots.filter(r=>r.estado===name);return {name,lots:rows.length,units:sum(rows,'cant')};});
 const ops={status:state(input.ops),wipStatus:state(input.wip),ready:ready(input.ops)&&!!key,wipReady:wipReady&&!wipUnsupported,performanceSupported:!scoped,wipSupported:!wipUnsupported,lots,wipUnits:wipReady&&!wipUnsupported?sum(lots,'cant'):null,states,stages:stageNames.map((name,i)=>({name,values:keys.map(k=>wipReady&&!wipUnsupported?sum(allLots.filter(r=>r[stageFields[i]]===k),'cant'):null)})),efficiency:ready(input.ops)&&key&&!scoped?deps.ops?.(input.ops.mods||[],'ef')??null:null,compliance:ready(input.ops)&&key&&!scoped?deps.ops?.(input.ops.mods||[],'cumpl')??null:null,records:input.ops?.records||[]};
 ops.performance=performanceDetail(input.ops?.mods||[],key,ops.ready&&ops.performanceSupported,deps.ops);
 ops.agedLots=lots.filter(lot=>lot.processDays>90).sort((a,b)=>b.processDays-a.processDays);
 ops.undatedUnits=ops.wipReady?sum(lots.filter(lot=>lot.processDays===null),'cant'):null;
 ops.agedUnits=ops.wipReady&&(!lots.length||ops.undatedUnits<ops.wipUnits)?sum(ops.agedLots,'cant'):null;
 ops.wipValue=wipValuation(input.wip,normalizedLots.filter(activeLot),match,ops.wipReady);
 if(ops.wipValue){
  const byStage=new Map(ops.wipValue.stages.map(row=>[row.name,row]));
  ops.wipValue.stages=states.map(({name,units})=>({name,units,value:null,ops:0,withCost:0,...byStage.get(name)}));
 }
 const invReady=ready(input.inv);
 const inventory=invReady?(input.inv.rows||[]).map(r=>({...r,...taxonomy(company(r.empresa),r.lineaReal||r.linea,r.desc,true)})).filter(match):[];
 const principal=inventory.filter(r=>!r.esSeg&&!r.esCobros);
 const units=r=>finite(r.totalUds)?r.totalUds:['u0','u1','u2','u3'].reduce((s,k)=>s+(finite(r[k])?r[k]:0),0);
 const missing=inventory.reduce((s,r)=>s+(finite(r.missingCostUnits)?r.missingCostUnits:Math.abs(units(r))),0);
 const known=inventory.reduce((s,r)=>s+(finite(r.knownValue)?r.knownValue:0),0);
 const taxonomyByRef=new Map((input.inv?.rows||[]).map(r=>[JSON.stringify([r.empresa,r.ref]),r.lineaReal||r.linea]));
 const moves=invReady?(input.inv.movements||[]).map(r=>({...r,...taxonomy(company(r.empresa),taxonomyByRef.get(JSON.stringify([r.empresa,r.ref]))||r.linea,r.desc,true),received:r.tipo==='EOP'&&finite(r.entradas)?r.entradas:0,shipped:r.tipo==='RM'&&finite(r.salidas)?r.salidas:0})).filter(r=>['EOP','RM'].includes(r.tipo)&&match(r)):[];
 const range=input.inv?.period||{},from=range.from||range.start||'',to=range.to||range.end||'';
 const inv={status:state(input.inv),ready:invReady,rows:inventory,principalRows:principal,units:invReady?inventory.reduce((s,r)=>s+units(r),0):null,principal:invReady?principal.reduce((s,r)=>s+units(r),0):null,age:['u0','u1','u2','u3'].map(k=>invReady?sum(principal,k):null),knownValue:invReady?known:null,missingCostUnits:invReady?missing:null,cutoff:input.inv?.cutoff||'',movements:movementSeries(moves,from,to,'received','shipped','fecha'),records:input.inv?.records||[]};
 inv.agedShare=inv.principal>0?inv.age[3]/inv.principal:null;
 const valuedAge=principal.filter(r=>finite(r.c3));
 inv.agedValue=invReady&&(!principal.length||valuedAge.length)?sum(valuedAge,'c3'):null;
 inv.agedMissingUnits=invReady?sum(principal.filter(r=>r.missingCostUnits>0||!finite(r.c3)),'u3'):null;
 const pendingOps=input.inv?.pendingOps;
 inv.pendingOpsStatus=state(pendingOps);
 inv.pendingOps=ready(pendingOps)?pendingOps.rows||[]:[];
 inv.pendingUnits=ready(pendingOps)?sum(inv.pendingOps,'porRecibir'):null;
 const logReady=ready(input.log)||input.log?.stockReady===true,logSupported=!filters.line.length&&!filters.category.length;
 // Los materiales solo tienen desglose por empresa. Una línea/categoría delimita
 // su empresa matriz, pero no convierte el total empresarial en un subtotal de línea.
 const logCompanies=[...new Set(hierarchy.filter(h=>(!filters.company.length||filters.company.includes(h.company))&&(!filters.line.length||filters.line.includes(h.line))&&(!filters.category.length||h.cats.some(c=>filters.category.includes(c)))).map(h=>h.company))];
 const logRows=logReady?(input.log.stock||[]).filter(r=>logCompanies.includes(r.company)):[];
 const logAge=logReady?(input.log.age||[]).filter(r=>logCompanies.includes(r.company)):[];
 const movementsReady=logReady&&(input.log?.movementsReady??ready(input.log));
 const logMoves=movementsReady?(input.log.moves||[]).filter(r=>logCompanies.includes(r.company)):[];
 const meta=input.log?.meta||{},ageReady=logReady&&input.log.ageReady;
 const log={status:state(input.log),supported:logSupported,companies:logCompanies,ready:logReady,ageReady,meta,rows:logRows,ageRows:logAge,ageMessage:input.log?.ageMessage||'',error:input.log?.error||'',total:logReady?sum(logRows,'costTotal'):null,aged:ageReady?sum(logAge,'riskValue'):null,unknown:ageReady?logAge.reduce((s,r)=>s+(r.values?.[4]||0),0):null,warehouses:[['MT001','Telas'],['MT002','Insumos'],['MT005','Avíos']].filter(([warehouse])=>warehouse!=='MT005'||logRows.some(r=>r.warehouse===warehouse)).map(([warehouse,name])=>({warehouse,name,value:logReady?sum(logRows.filter(r=>r.warehouse===warehouse),'costTotal'):null})),byCompany:['EU','TEX'].filter(co=>logCompanies.includes(co)).map(co=>({company:co,value:sum(logRows.filter(r=>r.company===co),'costTotal')})),movements:movementSeries(logMoves,meta.movimientos_desde||'',meta.movimientos_hasta||'','inCost','outCost','date')};
 log.movementsReady=movementsReady;
 return {key,year,months,keys,label:key?input.config.mes+' '+year:'Período no configurado',filters,scoped,ops,cos,inv,log,inventory:inventoryConsolidated({inv,log,ops})};
}
const api={build,cleanFilters,matches,taxonomy,hierarchy,monthsBetween,monthNames,lotAge};root.PccAtlasModel=api;if(typeof module!=='undefined')module.exports=api;
})(typeof window!=='undefined'?window:globalThis);
