import {readFileSync, writeFileSync} from 'node:fs'
const root = new URL('../worldgen/cache/park/',import.meta.url)
const stages = ['base31','art1','art2','final31']
const labels = ['Original','Agua y árboles','Arquitectura','Ajuste final']
const photos = ['lago','bar','calle','coloso','hipodromo','cruce']
const names = ['Laguito','Café y terraza','Fachadas','Coloso','Hipódromo','Cruce']
const records = stages.map(stage=>JSON.parse(readFileSync(new URL(stage+'/stats-showcase.json',root),'utf8')))
let html = `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Parque Independencia · La Capital</title>
<style>body{background:#12191b;color:#f8f3e8;font:16px/1.5 system-ui;max-width:1150px;margin:auto;padding:3vw}h1{font-size:clamp(30px,5vw,65px);margin:.2em 0}small,a,summary{color:#99dbca}figure{margin:0;position:relative}img{width:100%;display:block}figure img+img{position:absolute;inset:0;clip-path:inset(0 0 0 var(--cut,50%))}input{width:100%;accent-color:#94dfc7}table{width:100%;font-variant-numeric:tabular-nums;text-align:right;white-space:nowrap}td,th{padding:5px 10px;border-bottom:1px solid #384140}td:first-child,th:first-child{text-align:left}details{overflow:auto}summary{cursor:pointer}h2{margin-top:2em}span{float:right}</style>
<small>LA CAPITAL &nbsp; / &nbsp; PRUEBA VISUAL</small><h1>Parque Independencia</h1>
<p>Seis cámaras fijas del juego en Chromium a 1024 × 576 con clima despejado. Deslizá el control debajo de cada foto para comparar. En las tomas aéreas se amplió el alcance de cámara en todas las versiones.</p>
<p>${names.map((n,i)=>'<a href="#'+photos[i]+'">'+n+'</a>').join(' · ')}</p>`
for(const [i,key] of photos.entries()){
  html+=`<section id="${key}"><h2>${names[i]}</h2><span>Después →</span>← Antes
  <figure><img src="base31/${key}.png" alt="Antes"><img src="final31/${key}.png" alt="Después"></figure>
  <input aria-label="Comparar ${names[i]}" type="range" value="50" oninput="this.parentElement.style.setProperty('--cut',this.value+'%')">
  <details><summary>Mediciones y capturas de cada etapa</summary><table><tr><th>Versión</th><th>Llamadas</th><th>Triángulos</th><th>JS MiB</th><th>Inicio s</th></tr>`
  for(const [j,batch] of records.entries()){
    const row=batch.find(r=>r.name===key)
    html+=`<tr><td><a href="${stages[j]}/${key}.png">${labels[j]}</a></td><td>${row.drawCalls}</td><td>${row.triangles.toLocaleString('es-AR')}</td><td>${row.heapMB.toFixed(1)}</td><td>${(row.loadMs/1000).toFixed(2)}</td></tr>`
  }
  html+='</table></details></section>'
}
html+='<p>Una sesión por etapa. Inicio hasta el primer HUD con actividad, compartido por las seis cámaras. Las llamadas del HUD pueden excluir pases auxiliares. La memoria JS varía con la recolección de basura y no incluye VRAM. Los FPS automáticos de los JSON no miden la experiencia de juego en tu GPU.</p></html>'
writeFileSync(new URL('showcase.html',root),html)
