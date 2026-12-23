import { readFileSync, writeFileSync } from 'node:fs'
import { strict as assert } from 'node:assert'
const root = new URL('../worldgen/cache/park/', import.meta.url)
function load(stage) {
  const rows = JSON.parse(readFileSync(new URL(stage + '/stats-8.json', root)))
  assert.equal(rows.length, 8)
  return rows
}
const a = load('antes')
const b = load('despues')
const views = ['Vista aérea', 'El Laguito', 'Bar y terraza', 'Hipódromo', 'Bulevar Oroño', 'Coloso', 'Senderos', 'Cruce de avenidas']
const format = (n, digits=0) => n.toLocaleString('es-AR', { maximumFractionDigits: digits })
const fields = [['drawCalls','Llamadas de dibujo'],['triangles','Triángulos'],['chunkMs','Generación por sector (ms)']]
const avg = (rows,key) => rows.reduce((sum,r)=>sum+r[key],0)/rows.length
let html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>La Capital · Parque Independencia</title>
<style>
body{margin:4vw auto;background:#101a20;color:#edf1ea;font:16px/1.55 system-ui;width:min(94%,1550px)}
h1{font-size:clamp(28px,4vw,64px);letter-spacing:-.04em;margin:0}h2{margin:42px 0 12px}
small,strong{color:#90ddbe}p{max-width:85ch;color:#c0cbd1}
section{display:grid;grid-template-columns:1fr 1fr;gap:12px}img{width:100%;display:block;border-radius:6px}
figure{margin:0}figcaption{margin:6px 0 10px;color:#c8d5dc}table{border-collapse:collapse}td,th{padding:8px 20px 8px 0;text-align:right;border-bottom:1px solid #354950}td:first-child,th:first-child{text-align:left}
@media(max-width:740px){section{display:block}td,th{font-size:13px}}
</style>
<small>LA CAPITAL &nbsp; / &nbsp; ROSARIO</small><h1>Parque Independencia</h1>
<p>Ocho cámaras fijas a las 16:30. Playwright y Chromium, calidad media, 1024 × 576. Las vistas aéreas usan mayor distancia de visión y ajustes de cámara en ambas versiones. Hacé clic para ver cada captura en tamaño completo.</p>
<table><tr><th>Promedio de las ocho vistas</th><th>Antes · 9f757b3</th><th>Ahora</th><th>Variación</th></tr>`
for(const [key,name] of fields){
  const x=avg(a,key),y=avg(b,key)
  console.log(key,x,y,100*(y/x-1))
  html+=`<tr><td>${name}</td><td>${format(x,2)}</td><td>${format(y,2)}</td><td>${format(100*(y/x-1),1)} %</td></tr>`
}
html+='</table><p>Una muestra por vista. Los tiempos corresponden al indicador de generación de sectores del juego y dependen de la carga del equipo. No miden los FPS de una GPU física. Las dos versiones usan el mismo mapa remoto.</p>'
for(const [i,row] of a.entries()){
  assert.equal(row.name,b[i].name)
  for(const k of ['x','z'])assert.ok(Math.abs(row.position[k]-b[i].position[k])<.5)
  html+='<h2>'+views[i]+'</h2><section>'
  for(const [stage,r] of [['antes',row],['despues',b[i]]]){
    const file=stage+'/'+r.name+'.png'
    html+=`<figure><a href="${file}"><img loading="lazy" src="${file}" alt="${views[i]}"></a><figcaption><strong>${stage==='antes'?'Antes':'Ahora'}</strong> · ${format(r.drawCalls)} llamadas · ${format(r.triangles)} triángulos · ${format(r.chunkMs,2)} ms/sector</figcaption></figure>`
  }
  html+='</section>'
}
html+='<p>Cartografía © colaboradores de OpenStreetMap · Municipalidad de Rosario (ODC-By).</p></html>'
writeFileSync(new URL('comparacion.html',root),html)
