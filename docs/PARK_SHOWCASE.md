# Parque Independencia · prueba gráfica

Se trabajó sobre 31caae3. El juego sigue usando los sectores de 250 m y las colisiones originales. La copa es un render de [tree_small_02 de Poly Haven](https://polyhaven.com/a/tree_small_02), CC0. Las superficies conservan las texturas PBR del proyecto, incluido [Ground037 de ambientCG](https://ambientcg.com/view?id=Ground037). El kit de arquitectura es propio. Las aberturas, equipos, portones y tanques son interpretaciones visuales sobre las huellas existentes. El eje de un muro no prueba dónde está el ingreso real.

## Reproducción

- Ejecutar tools/assets/canopy.py en Blender 5.3 con --background --factory-startup. Usa el glTF completo de 1K en tools/worldgen/cache/park/tree_small_02 y reinicia la escena del proceso de lote. No ejecutarlo en una sesión de trabajo.
- tools/assets/architecture.py crea una escena temporal. Geometry Nodes instancia las lamas y se evalúa antes de exportar. Comprimir desde la raíz con `gltfpack -i tools/worldgen/cache/park/architecture.glb -o client/public/park/architecture.glb -c -kn -noq`. Los colores se guardan por vértice y los materiales se aplican en el cliente.
- En tools/screens ejecutar `node showcase.mjs nombre`. Vite usa el puerto 5186, con Chromium y seis encuadres. Para recrear el informe se requieren las capturas de base31, art1, art2 y final31 y luego `node showcase-report.mjs`. Los resultados de esta ejecución quedaron en tools/worldgen/cache/park/showcase.html y no se publican con el juego.
- WebGL medio y alto reflejan árboles, palmeras, café y terraza en una textura de 448 × 252 hasta 20 veces por segundo cerca del lago. Se reproyecta entre actualizaciones. No refleja actores ni toda la ciudad. Bajo evita este pase. Ultra conserva su ruta WebGPU, sin prueba visual en esta tanda.

## Mediciones

Una sesión de navegador automatizado por versión. Promedios simples de seis muestras del HUD y del heap JS. El arranque se midió una vez por sesión desde la navegación hasta el primer HUD activo. Las capturas aéreas amplían el plano lejano y, a gran altura, la visibilidad. El clima y el horario inicial son iguales, con pequeñas diferencias de simulación y carga de sectores.

| Etapa | Llamadas HUD | Triángulos | JS MiB | Arranque s |
|---|---:|---:|---:|---:|
| Original | 179 | 775218 | 240 | 19,45 |
| Follaje y agua | 181 | 747758 | 226 | 13,45 |
| Arquitectura | 186 | 850261 | 317 | 8,43 |
| Ajuste final | 180 | 759816 | 323 | 11,35 |

Las llamadas pueden excluir pases secundarios. El heap aumentó y requiere una prueba sostenida con recolección de basura controlada. No es memoria de GPU. Los JSON conservan los FPS de cada toma para diagnóstico del navegador automatizado. No establecen el rendimiento en hardware ni una mejora del tiempo de arranque.

## Control geográfico

Desde la raíz, `node tools/worldgen/park-survey.mjs` une las huellas de OSM y [Overture](OVERTURE.md), calles, capas del [parque municipal](https://datosabiertos.rosario.gob.ar/dataset/b79de690-7089-44b2-9929-c7569bef9198), torres y cotas en tools/worldgen/cache/park/elevation-survey.json. Requiere los sectores locales del mundo, projection.json de park.py y [S33W061.hgt.gz](https://s3.amazonaws.com/elevation-tiles-prod/skadi/S33/S33W061.hgt.gz) en esa caché. [Terrain Tiles de Mapzen](https://registry.opendata.aws/terrain-tiles/), GMTED2010 y SRTM de USGS. [Créditos y condiciones](https://github.com/tilezen/joerd/blob/master/docs/attribution.md).

Se muestrea el primer vértice de cada edificio a un segundo de arco y se registra el eje del lado más largo en grados desde el norte, módulo 180. Conservar est para alturas estimadas. Las cotas del terreno no definen desniveles jugables. Las cuatro torres se leen del modelo actual. No se confirmó su posición exacta con un relevamiento nuevo. No se incorporaron ortofotos ni imágenes de [Mapillary](https://help.mapillary.com/hc/en-us/articles/115001770409-CC-BY-SA-license-for-open-data) sin comprobar la licencia y la atribución de cada toma.

## Alternativas evaluadas

- [Meshy Pro](https://www.meshy.ai/pricing) anuncia USD 20 mensuales. La [API](https://docs.meshy.ai/en/api/pricing) consume créditos. Primera opción para ensayar ornamentos y monumentos con fotos autorizadas. No sirve como medición de huellas. [Rodin](https://hyper3d.ai/pricing) anuncia créditos directos a USD 1,50 cada uno. El costo por modelo depende de la operación. No se enviaron imágenes ni se consumieron créditos.
- [Blosm Pro](https://prochitecture.gumroad.com/l/blosm) figura a EUR 17,80 y agilizaría importaciones. No concede derechos sobre imágenes de terceros. [Geopogo](https://geopogo.ai/blender-ai) anuncia USD 29 de lanzamiento y duplica en parte el puente local. Para Sketchfab se requiere verificar la licencia de cada archivo y si admite redistribución como GLB descargable.
- [San Verde](https://github.com/ryanfitzpatrickio/san_verde) separa los manifiestos de modelos de la ubicación de los recursos y usa WebGPU. Se mantuvo la carga por URL base del proyecto, las instancias y los sectores existentes. No se copió código ni contenido.
- [3DTilesRendererJS](https://github.com/NASA-AMMOS/3DTilesRendererJS) y el [ejemplo de Three.js](https://threejs.org/examples/webgl_loader_3dtiles.html) permiten estudiar refinamiento según error en pantalla y caché LRU limitada por bytes. En una prueba aislada habría que controlar el presupuesto de texturas, los créditos visibles y la transformación al origen local. La [cobertura oficial](https://developers.google.com/maps/documentation/javascript/3d/coverage) no permitió confirmar el detalle del parque. Las [condiciones de Google](https://developers.google.com/maps/documentation/tile/policies) limitan almacenamiento y extracción. Sin autorización de uso, cobertura y facturación confirmadas no se activó el proveedor ni se descargaron mallas.

La variante posterior de la costa se regenera con uv run --python 3.13 --with shapely==2.2.0 tools/worldgen/park.py --planting-only. Requiere los insumos locales de park.py. Mantiene la topografía jugable y comprueba las zonas reservadas antes de actualizar los árboles. Las piedras, los arbustos, las plantaciones suplementarias y la terminación del borde del lago son detalles procedurales. Las mediciones anteriores corresponden a la etapa previa a las colisiones y al aumento del tránsito.
