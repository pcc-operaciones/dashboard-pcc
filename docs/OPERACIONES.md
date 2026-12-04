# Operaciones PCC

Base de trabajo revisada el 23 de noviembre de 2026. La copia local está en `codex/atlas-gerencia-general`, commit `fb851e4`, y `config.json` indica noviembre de 2026. El commit coincide con la referencia local `origin/main` al momento de la revisión.

## Vistas y fuentes

| Vista | Fuente y punto de entrada |
|---|---|
| Área General, Por Módulo y Seguimiento Diario | Hojas de producción del período en `config.json`. `loadAll()` y `loadMod()` cargan los módulos. `PccData.tasks()` excluye fuentes sin configuración validada y hojas repetidas. |
| Alertas OP | `KPI_ALERTAS` en `KPI PCC MENSUAL`, consultada por `loadAlertas()`. |
| WIP | `EU_Lotes`, `TEX_Lotes` y `WIP_COSTOS` en `KPI PCC MENSUAL`, consultadas por `loadWip()`. El costo se cruza por empresa y orden de producción (OP). La cobertura y el corte se muestran en WIP. |
| Presupuesto | `PPTO mes` en `KPI PCC MENSUAL`, consultada por `loadPpto()`. |
| Históricos | Cierres nuevos de `OPS_CIERRES` y saldos del mismo corte en `OPS_WIP_CIERRES`. |

La navegación y las funciones de carga están en [index.html](../index.html). Las reglas de agregación y selección están en [data-quality.js](../data-quality.js), y los costos por estado y cliente en [wip-cost-groups.js](../wip-cost-groups.js).

## Reglas de los indicadores

- Eficiencia = minutos reales ÷ minutos teóricos, con los días activos y la exclusión de Servicios. Cumplimiento = unidades producidas ÷ meta en unidades. Rentabilidad = (ingresos − costos) ÷ ingresos. Cada indicador global suma sus bases válidas. [Indicadores](INDICADORES.md)
- En los módulos, la vigencia se mide con la última actividad registrada. El umbral configurado para Operaciones es de dos días calendario. En WIP, revisar la fecha del informe de lotes y el corte del costo como referencias distintas. [Vigencia de los datos](VIGENCIA-DATOS.md)
- `SyncExcel` publica el último corte de costos WIP a partir de cuatro Excel. `CONTROL_WIP!B2` contiene el corte común y `CONTROL_WIP!B3` muestra el estado de publicación. La vista suma costos conocidos y muestra la cobertura de OP. [Costos WIP en Producción](COSTOS-WIP-PRODUCCION.md)

## Revisión local

Ejecutar desde la carpeta `dashboard-pcc`, que contiene el repositorio Git del tablero.

```powershell
node scripts/serve-local.cjs
```

Abrir [Operaciones en la vista local](http://127.0.0.1:4174/#ops). Para comparar con las capturas del servidor de revisión, ejecutar `node scripts/review-server.cjs` y abrir [Operaciones en la versión de revisión](http://127.0.0.1:4173/after/#ops). La primera captura de una fuente requiere acceso a Google Sheets. [Configuración de la revisión](../README.md#comparación-local)

```powershell
node --test tests/*.test.cjs
git diff --check
```

## Históricos desde noviembre de 2026

El primer corte es el **30 de noviembre de 2026**. La pestaña muestra una fila por cierre registrado. Eficiencia, rentabilidad y cumplimiento se calculan desde los módulos diarios del período, con las fórmulas del tablero. No conforme usa las OP con fin de Presentación en ese mes. La cobertura de módulos queda guardada con los indicadores. WIP incorpora solamente las unidades y costos archivados para esa misma fecha.

### Cierre automático y panel

- **Operaciones → Históricos** muestra tarjetas del mes seleccionado y la tabla comparativa de cierres. `OPS_CIERRES` es el registro que alimenta el panel.
- `SyncExcel` guarda el mapa de fuentes del período y, durante la ejecución diaria de `calcularKPIs`, archiva el último mes terminado en hora Colombia si aún no tiene fila. El cálculo usa los mismos indicadores del tablero. Quedan visibles los módulos que aportaron actividad. Al cambiar de mes, se excluyen las hojas compartidas simultáneamente con la configuración nueva, ya que la lectura no puede atribuir sus filas al mes anterior.
- El archivo WIP se incorpora cuando se procesa el paquete de cuatro Excel del mismo fin de mes. Si todavía falta ese paquete, el panel muestra **Sin corte WIP del mes**. [Cierres WIP](COSTOS-WIP-PRODUCCION.md#cierres-mensuales)
- Para actualizar el código de cierre, generar el archivo con `node scripts/build-ops-close.cjs ruta-de-salida.gs` y sustituir `CierreOperaciones.gs` en `SyncExcel`. El archivo generado comparte la selección de módulos y el analizador de la vista de Operaciones. Conservar la llamada a `cerrarOperacionesAutomaticamente()` en `calcularKPIs` y su activador diario existente.

## Pendientes documentados

- Confirmar el archivo y los nombres de hojas de EU Moda, validar las fuentes de Presentación EU (`PREU2` y `PRES|PRES_EU`) y conciliar la asignación de `EF M4` y `EF PRESC`. [Control del cambio de la versión 2](VERSION-2.md#pendientes-de-conciliación-y-siguientes-entregas)
- Para validar WIP con el último corte, comprobar `CONTROL_WIP!B3`, `WIP_COSTOS` y la cantidad de OP activas con costo bajo los filtros de empresa y cliente. [Procedimiento de carga y validación](COSTOS-WIP-PRODUCCION.md)
