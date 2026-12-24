# Bloque 3: animaciones

Estado: aprobado por Oscar el 2026-12-24

Tercero de cuatro bloques. Hechos: 1) guardado, vistas previas y Google; 2) grupos. Sigue: 4) escena del login.

## Para qué

En un directo, los marcadores, títulos y alertas tienen que llamar la atención sin prepararlos en otro programa. Hoy hay pocas animaciones, casi no se ajustan, el brillo solo es azul y los grupos no se pueden animar.

## Objetivos

1. Más animaciones de entrada, bucle y salida, y combinaciones listas para usar.
2. Cada animación con sus propios ajustes, incluidas las que ya existen.
3. Brillo de un color elegido o con los colores del propio elemento, cada parte con el suyo.
4. Un movimiento y una luz a la vez.
5. Un grupo se anima como una sola pieza.

**Fuera de alcance:** líneas de tiempo o fotogramas propios, texto letra a letra, animar varios elementos sueltos a la vez (hay que agruparlos), y sincronizar el instante exacto entre distintas pantallas.

**Sería un fracaso si:** las piezas de un grupo se separan al animarse, un video o audio se reinicia al agrupar o al probar una animación, los tableros actuales cambian de aspecto, u OBS pierde fluidez con un uso normal.

## Decisiones de Oscar

- El grupo se anima como una pieza, alrededor de su centro común.
- Cada elemento combina un bucle de movimiento y otro de luz.
- Opción A para los grupos (abajo).

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Elementos sincronizados (elegido)** | Agrupar en directo no reinicia videos; no cambia el orden de las capas | Al desvanecerse, las piezas superpuestas se transparentan unas sobre otras un instante |
| B. Un contenedor real para el grupo | Desvanecido perfecto | Reinicia los videos al agrupar o desagrupar; rehace el dibujo de capas |
| C. Una librería de animación | Muchos efectos hechos | Más peso en OBS y no resuelve nada que A no cubra |

## Catálogo

En **negrita**, lo nuevo.

### Entrada (16) y salida (13)

| Entrada | Salida | Ajustes propios |
|---|---|---|
| Desvanecer | Desvanecer | — |
| Pop elástico, Zoom rebote | Encoger, **Acercar y desaparecer** | Tamaño inicial o final |
| Deslizar arriba, abajo, desde derecha, desde izquierda | Salir arriba, abajo, izquierda, derecha | Distancia |
| Giro suave, **Rodar** | **Girar** | Ángulo |
| Enfoque | Desenfoque | Desenfoque |
| Volteo 3D, **Volteo lateral** | **Volteo 3D** | Ángulo |
| **Caída con rebote** | **Caer** | Distancia |
| **Revelar**, **Estirar** | **Ocultar**, **Aplastar** | Dirección |
| **Destello** | — | Fuerza de la luz |

Todas tienen duración y tipo de movimiento (suave, rebote…); la entrada, además, retraso. Al planear se añadió a Zoom rebote el ajuste "Rebote", necesario para que los tableros actuales se vean igual, y Caída con rebote usa su propia curva, sin selector. La salida hoy no deja elegir el tipo de movimiento.

### Bucle de movimiento (12)

| Animación | Ajustes propios |
|---|---|
| Flotar | Distancia, dirección (vertical, horizontal, diagonal) |
| Rebote | Altura |
| Vibrar | Distancia, dirección (horizontal, vertical) |
| Oscilar | Ángulo |
| Pulso, Latido | Crecimiento |
| Rotación continua | Sentido |
| **Péndulo** (cuelga de arriba) | Ángulo |
| **Órbita** (círculo pequeño) | Radio, sentido |
| **Gelatina** (se aplasta y estira) | Fuerza |
| **Giro 3D** (como una moneda) | Eje, sentido |
| **Llamar la atención** (sacudida con aumento) | Fuerza |

Todas tienen ciclo (0,3–10 s) y pausa entre ciclos (0–10 s). La pausa permite, por ejemplo, un botón que se sacude cada 5 segundos.

### Bucle de luz (6)

| Animación | Ajustes propios |
|---|---|
| Resplandor (sube y baja) | Color, tamaño, brillo mínimo y máximo |
| **Brillo fijo** | Color, tamaño, brillo |
| **Neón averiado** (parpadeos irregulares) | Color, tamaño, brillo |
| **Brillo arcoíris** | Tamaño, brillo |
| **Aparecer y desaparecer** | Opacidad mínima |
| Ciclo cromático | — |

- Todas tienen ciclo, menos Brillo fijo. Tienen pausa Resplandor, Neón averiado y Aparecer y desaparecer.
- **Color:** "Un color", con el selector actual, o "Colores del elemento". Este último es el valor inicial al elegir una luz nueva.
- Las partes negras o muy oscuras casi no iluminan con sus propios colores. El panel lo dice junto a esa opción.
- **Tamaño:** de 4 a 40 px. Es el tope que protege la fluidez.

### Combinaciones listas (6)

Un clic cambia solo la animación, nunca los colores ni el estilo:

| Nombre | Entrada | Movimiento | Luz | Salida |
|---|---|---|---|---|
| Marcador en vivo | Deslizar abajo | — | Brillo fijo | Salir arriba |
| Alerta | Zoom rebote | Llamar la atención, con pausa de 3 s | Resplandor | Encoger |
| Título elegante | Revelar | — | — | Ocultar |
| Letrero de neón | Destello | — | Neón averiado | Desvanecer |
| Pegatina | Pop elástico | Oscilar | — | Encoger |
| Flotante | Desvanecer | Flotar | Resplandor | Desvanecer |

Las luces de las combinaciones usan los colores del elemento.

## El panel de animación

```
┌ Marcador · grupo de 5 ─── [▶ Probar] ┐
│ Combinaciones: [Alerta] [Neón] …     │
│                                      │
│ ENTRADA      [Caída con rebote   ▾]  │
│   Duración ──●──   Distancia ──●──   │
│ MOVIMIENTO   [Flotar             ▾]  │
│   Ciclo ──●──  Pausa ●──  Dirección  │
│ LUZ          [Resplandor         ▾]  │
│   (•) Colores del elemento ( ) Un color
│   Tamaño ──●──   Brillo ──●──        │
│ SALIDA       [Desvanecer         ▾]  │
└──────────────────────────────────────┘
```

- Solo aparecen los ajustes de la animación elegida. "Sin entrada", "Sin bucle", "Sin luz" y "Sin salida" no muestran ninguno.
- Al cambiar de animación se ponen sus valores iniciales, pero se conservan la duración, el ciclo y la pausa que ya hubieras ajustado.
- **Grupo seleccionado:** el panel edita la animación del grupo. **Un elemento dentro del grupo** (doble clic): edita la suya.
- **Varios elementos sueltos:** el panel explica que hay que agruparlos y ofrece el botón "Agrupar".
- **Probar** reproduce entrada y bucles, también en OBS, como ahora. No reinicia videos ni audios. La salida se ve al ocultar en OBS; en el editor se podrá probar con un botón junto a su nombre, que solo la reproduce en tu pantalla.
- La "Intensidad de movimiento" común desaparece: la sustituyen los ajustes de cada animación.

## Reglas para los grupos

- El movimiento del grupo se suma al de cada elemento: una estrella puede girar sobre sí misma mientras el marcador flota.
- **Luz:** el grupo ilumina todas sus piezas a la vez. Si una pieza tiene luz propia, conserva la suya; sumar dos brillos la quemaría.
- Con piezas superpuestas, el brillo de la de arriba también cae sobre la de abajo.
- **Centro:** el del cuadro del grupo, sin contar los audios, que en OBS no se ven. Las piezas ocultas sí cuentan, para que el centro no salte.
- **Entrada:** se reproduce cuando el grupo pasa de no tener nada visible a tener algo visible. **Salida:** cuando deja de tener algo visible. Todas las piezas permanecen hasta que acaba la salida más larga. Si el grupo no tiene salida, cada pieza usa la suya, como ahora.
- Mostrar u ocultar una sola pieza usa solo la animación de esa pieza. Al aparecer, se une al movimiento del grupo en el punto en que esté.
- **Agrupar:** el grupo nuevo empieza sin animación. Si se une un grupo ya animado, conserva esa animación; si hay varios, la del que esté más arriba.
- **Desagrupar** quita la animación del grupo; deshacer la recupera. **Duplicar** la copia.
- Cambiar el tamaño del grupo no cambia las distancias ni el tamaño del brillo.
- Si dos personas cambian la animación a la vez, queda la última.

## Tableros actuales

- Se leen sin convertirlos ni ejecutar SQL. "Resplandor" y "Ciclo cromático" pasan a Luz; el resto sigue en Movimiento.
- La intensidad guardada se traduce al ajuste de cada animación, así que se ven igual. La excepción es el resplandor azul: conserva color, tamaño máximo y ritmo, pero ahora varía la fuerza de la luz y no su tamaño.
- Los presets de estilo, los tuyos y los incluidos, siguen funcionando con la misma traducción. Aplicados a un grupo, cambian la animación de cada pieza, como ahora.
- Al publicar hay que recargar los editores y OBS. Una pantalla sin recargar no mostrará las animaciones nuevas.

## Para quien lo construya

- **Datos:** en `ElementAnimationConfig` se añaden `light` y los ajustes propios de cada fase; en `BoardElement`, `groupAnimation`, igual en todas las piezas, como `groupName`. Si no coincide, vale el de la pieza de más arriba. Todo viaja en `data`. Una función pura traduce lo antiguo al leer; solo se escribe el formato nuevo al editar.
- **Catálogo único:** una tabla con nombre, ajustes, límites, valores iniciales y fotogramas. De ella salen el panel y la reproducción. Funciones puras y con pruebas.
- **Reproducción:** Web Animations API del navegador en lugar de los `@keyframes` `ob*`, que se retiran. Permite la pausa entre ciclos, poner todos los bucles en el mismo reloj y repetir sin volver a montar el elemento. Hoy `key={animKey}` lo desmonta y por eso reinicia los videos.
- **Bucles:** los de un elemento suelto empiezan al acabar su entrada, como ahora. Los de un grupo siguen un reloj común de la página, para que una pieza que llega tarde encaje; por eso corren también durante la entrada del grupo.
- **Capa del grupo:** una caja del tamaño del cuadro del grupo, por fuera del giro del elemento. Así el centro, la perspectiva y "Revelar" coinciden en todas las piezas. Debe existir siempre, también sin grupo, para que agrupar no desmonte nada. No puede capturar clics ni cambiar el orden de capas.
- **Recorte:** "Revelar" y "Estirar" no deben dejar ningún recorte puesto al terminar, o cortarían el brillo.
- **Brillo:** un filtro SVG por elemento que difumina la propia imagen y la multiplica por una fuerza animada (`flood-opacity`); con un color, difumina la silueta y la tiñe. Probado en una página aparte: funciona con las dos opciones y con arcoíris. La zona del filtro debe dejar sitio al tamaño máximo.
- Los cambios de visibilidad de un grupo ya llegan a OBS en un solo mensaje. Hay que tratarlos juntos para distinguir la salida del grupo de la de una pieza.
- Las vistas previas de "Tus tableros" siguen sin animar.

## Cómo se comprobará

- Pruebas automáticas: traducción de lo antiguo, catálogo completo, pausa entre ciclos, y reglas de grupo (centro, entrada, salida, agrupar, desagrupar, duplicar).
- En el navegador: cada animación, y un grupo con piezas giradas cuyas distancias entre sí se miden durante la animación.
- Un video en marcha no debe reiniciarse al agrupar, desagrupar, probar ni cambiar ajustes.
- Dos editores y OBS a la vez: ocultar y mostrar un grupo, y una sola pieza.
- Fluidez con 10 brillos y con un grupo de 20 piezas, comparada con la versión actual. El panel de pruebas limita a unas 30 imágenes por segundo, así que la comprobación final en OBS le toca a Oscar.
