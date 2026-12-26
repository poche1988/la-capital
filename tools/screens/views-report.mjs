// Interactive before/after report of two captured stages: node views-report.mjs before after
// Writes tools/worldgen/cache/park/views/report.html, a local file next to the captures.
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const [before = 'before', after = 'after'] = process.argv.slice(2)
const dir = resolve('../worldgen/cache/park/views')
const stats = (stage) => JSON.parse(readFileSync(`${dir}/${stage}/stats.json`, 'utf8'))
const [a, b] = [stats(before), stats(after)]
const names = { lakeside: 'Orilla del lago', cafe: 'Césped junto al café', path: 'Sendero', columns: 'Vista desde el lago', calendar: 'Calendario', lawn: 'Isla y café', stadium: 'Césped hacia el estadio', street: 'Edificios', crossing: 'Cruce de avenidas', aerial: 'Vista aérea', sunset: 'Atardecer', night: 'Noche', rain: 'Lluvia' }
const views = Object.keys(names).filter((v) => existsSync(`${dir}/${before}/${v}.png`) && existsSync(`${dir}/${after}/${v}.png`))
const n = (x) => (x ?? 0).toLocaleString('es-AR')
writeFileSync(`${dir}/report.html`, `<!doctype html><html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>La Capital: antes y después</title>
<style>
body{font:16px/1.5 system-ui;margin:0 auto;max-width:1280px;padding:24px;background:#14191b;color:#e8e6df}
figure{margin:0 0 40px}figcaption{font-size:20px;margin-bottom:8px}
.pair{position:relative;aspect-ratio:16/9;overflow:hidden;border-radius:6px}
.pair img{position:absolute;inset:0;width:100%;height:100%}.pair .old{clip-path:inset(0 calc(100% - var(--x,50%)) 0 0)}
.pair::after{content:"";position:absolute;top:0;bottom:0;left:var(--x,50%);width:2px;background:#fff}
.pair input{position:absolute;inset:0;width:100%;height:100%;opacity:0;cursor:ew-resize;margin:0;z-index:1}
.pair:focus-within{outline:3px solid #ffd68a}
.tag{position:absolute;top:10px;background:#000a;padding:2px 10px;border-radius:4px}
table{border-collapse:collapse;width:100%}td,th{padding:6px 10px;border-bottom:1px solid #394347;text-align:right}td:first-child,th:first-child{text-align:left}
</style><h1>Antes y después</h1><p>Mové el control sobre cada imagen. Calidad media, 1280 × 720.</p>
${views.map((v) => `<figure><figcaption>${names[v]}</figcaption><div class="pair"><img src="${after}/${v}.png" alt="Después"><img class="old" src="${before}/${v}.png" alt="Antes"><span class="tag" style="left:10px">Antes</span><span class="tag" style="right:10px">Después</span><input type="range" min="0" max="100" step="0.1" value="50" aria-label="Comparar ${names[v]}" oninput="this.parentNode.style.setProperty('--x',this.value+'%')"></div></figure>`).join('\n')}
<h2>Carga por escena</h2><table><tr><th>Vista<th>Llamadas antes<th>después<th>Triángulos antes<th>después</tr>
${views.map((v) => `<tr><td>${names[v]}<td>${n(a[v]?.drawCalls)}<td>${n(b[v]?.drawCalls)}<td>${n(a[v]?.triangles)}<td>${n(b[v]?.triangles)}</tr>`).join('\n')}
</table><p>Los tiempos por cuadro de estas capturas no se comparan: dependen de la temperatura y de los otros programas abiertos. La comparación alternada está en docs/GRAPHICS_OVERHAUL.md.</p></html>`)
console.log(`${dir}/report.html`, views.length)
