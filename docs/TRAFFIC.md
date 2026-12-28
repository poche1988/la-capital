# Peatones y tránsito local

El cliente genera recorridos de ida y vuelta sobre una misma vereda. Los senderos peatonales conservan el eje. El índice espacial de 32 m recorta recorridos donde se cruzan con calzadas, accesos y autopistas. Se filtran puntos dentro de las huellas de edificios. Los tramos de menos de ocho metros se omiten. Los peatones dan la vuelta en las esquinas. No hay simulación de semáforos ni cruces peatonales todavía.

Por sector se intentan hasta 46 caminantes, con un máximo de 1200 entre los sectores cargados. La distancia de visibilidad limita el grupo activo. El tránsito apunta a 12 autos en baja, 20 en media y 28 en alta o Ultra. El número real depende de las calles disponibles. Las dimensiones de cada vehículo definen la zona de frenado y el barrido de su desplazamiento. El auto del jugador conserva el sistema de impactos existente. La simulación ambiental es local y no decide daño multijugador.

Para regenerar la variante femenina con fuentes locales CC0, ejecutar en Blender en segundo plano tools/assets/park_people.py y después tools/assets/park_stride.py con los argumentos finales `-- --female`. Comprimir walker_female.glb y stride_female.glb con gltfpack usando `-c -kn -noq` desde tools/worldgen/cache/park hasta client/public/park. Ambos modelos usan los créditos de client/public/park/ATTRIBUTION.txt.

Para verificar, ejecutar el cliente local en el puerto 5180 y desde tools/screens correr `node traffic.mjs transito`. La prueba inspecciona seis muestras en Oroño e introduce un obstáculo simulado en el grupo de peatones percibidos por un conductor. La captura se guarda antes de introducir el obstáculo. El tráfico inicial es aleatorio.

Los bancos se apoyan a lo largo del cordón, con patas, y solo donde todo el banco queda fuera de cualquier calzada y de las casas (`streetFurniture.ts`).

## Recursos candidatos

- [Kenney Car Kit](https://kenney-assets.itch.io/car-kit), modelos de autos, utilitarios y camiones CC0. La descarga oficial devolvió una página de error.
- [Quaternius Cars Pack](https://quaternius.com/packs/cars.html), alternativa CC0 para carrocerías.
- [ambientCG](https://ambientcg.com/view?id=PaintedMetal010), superficies de metal pintado con [licencia CC0](https://docs.ambientcg.com/license/).

La actualización usa las carrocerías existentes con una paleta ampliada y variantes de rugosidad y metalizado. No se incluyeron archivos de esos tres paquetes de vehículos o superficies.

## Obstáculos y choques

El cliente crea cilindros de Rapier para troncos, palmeras, postes y torres a 240 m del jugador. Los retira después de 260 m. La columnata usa su malla fija y conserva el paso entre pilares. El trabajador de cada sector recorta las huellas con las calzadas del sector y las vecinas cargadas antes de generar paredes, techos y colisiones. El margen es de 30 cm. No se recortan senderos peatonales. Si una geometría queda con un hueco interior que no admite el generador o el recorte falla, se omite esa parte. No hay distinción de niveles para túneles o pasos elevados.

Los conductores ambientales manejan con volante y pedales ([DRIVING.md](DRIVING.md)) y emplean una curva de quinto grado al sobrepasar. Se comprueba la trayectoria con el controlador cinemático de Rapier. Los choques usan la componente normal de la velocidad relativa. A partir de 3 m/s se deforma una copia privada de las piezas de carrocería cerca del contacto. Los daños acumulados limitan la velocidad y a partir de 0,32 aparece humo del capó. Se conservan hasta retirar el vehículo de la simulación. El volumen físico sigue siendo una caja. No se simulan piezas desprendidas, impulso rígido completo ni daño persistente de servidor.

Desde tools/screens ejecutar node crash.mjs prueba con Vite activo en 5180. En un navegador de prueba el script camina contra un tronco y una columna, fuerza un choque contra el árbol y otro contra el costado de una camioneta. Las capturas terminan en tools/worldgen/cache/park. Los vehículos en el césped son exclusivamente de prueba.

Las cebras se pintan donde un sendero de OSM cruza una calle. Son solo visuales: los conductores no ceden el paso en ellas.
