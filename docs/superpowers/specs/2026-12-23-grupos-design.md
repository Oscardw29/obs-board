# Bloque 2: grupos de elementos

Estado: pendiente de aprobación · 2026-12-23

Segundo de cuatro bloques. Hecho: 1) guardado, vistas previas y Google. Siguen: 3) animaciones, 4) escena del login.

## Para qué

En un directo se montan conjuntos (un marcador, un rótulo con su icono) que deben comportarse como una sola cosa. Hoy hay que volver a seleccionar cada pieza para moverla, y el panel Capas se llena de tarjetas sueltas.

## Objetivos

1. Agrupar y desagrupar varios elementos desde el tablero o desde Capas.
2. Mover, cambiar de tamaño y girar un grupo como una pieza, sin que se deforme ni se desarme.
3. En Capas, un grupo ocupa una sola tarjeta apilada, tenga los elementos que tenga.
4. Todo se guarda, se deshace y se ve en tiempo real como el resto de cambios, también en OBS.

**Fuera de alcance:** grupos dentro de grupos, meter o sacar elementos arrastrándolos en Capas, estirar un grupo solo a lo ancho o a lo alto, y animar el grupo como una pieza (bloque 3; hasta entonces, cada elemento se anima por separado, como ahora).

**Sería un fracaso si:** un grupo se desarma al moverlo, el texto cambia de líneas al agrandarlo, dos personas agrupando a la vez dejan algo roto, o arrastrar se vuelve más lento.

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| **A. Cada elemento guarda a qué grupo pertenece (elegido)** | Usa el guardado, el deshacer y el tiempo real actuales; no cambia la base de datos | Sin grupos anidados |
| B. Un objeto "grupo" aparte | Permite anidar y guardar datos propios del grupo | Puede quedar vacío o roto si dos personas editan a la vez; toca servidor, OBS y vistas previas |

Oscar dejó esta elección en manos de la propuesta y decidió que el grupo pueda **moverse, cambiar de tamaño y girar**.

## Cómo se usa

### En el tablero

```
   ┌ ─ ─ ─ ○ ─ ─ ─ ┐      ○ girar
   ■  ★  MARCADOR  ■      ■ tamaño (4 esquinas)
   │     2 — 1     │
   ■ ─ ─ ─ ─ ─ ─ ─ ■
       [ Agrupar ]        "Desagrupar" si ya es un grupo
```

- **Agrupar:** aparece con dos o más elementos seleccionados, justo debajo del cuadro. Si no cabe en pantalla, se queda dentro del área visible. Atajos: `Ctrl+G` y `Ctrl+Mayús+G`.
- **Desagrupar:** sustituye a "Agrupar" cuando la selección es exactamente un grupo. Los elementos quedan seleccionados.
- **Agrupar un grupo con otra cosa** lo une todo en un grupo nuevo.
- **Un clic** en cualquier elemento selecciona el grupo entero. El recuadro de selección también atrapa grupos enteros.
- **Doble clic** selecciona solo ese elemento, para moverlo o editarlo sin salir del grupo; si es un texto, lo abre para escribir. A partir de ahí, un clic en otro elemento del mismo grupo selecciona ese. Un clic fuera o `Esc` termina.
- **Clic sin arrastrar dentro del cuadro:** selecciona lo que hay debajo si aún no está seleccionado; con `Mayús` o `Ctrl`, lo añade o lo quita. Hoy el cuadro lo tapa y no deja alcanzarlo.
- **Tamaño y giro** funcionan con cualquier selección múltiple, esté agrupada o no.
- Quien solo puede ver no tiene botones ni tiradores.

### En Capas

```
┌─────────────────────────────┐
│ ▸ ▣  Marcador · 5    🔓  👁 │
└┬───────────────────────────┬┘
 └┬─────────────────────────┬┘     2 elementos: una tarjeta detrás
  └─────────────────────────┘      3 o más: dos detrás, nunca más
```

- Con dos o más capas seleccionadas aparece "Agrupar" (o "Desagrupar") arriba del panel.
- La tarjeta muestra la miniatura del elemento de más arriba, el nombre y cuántos hay. Un clic selecciona el grupo; la flecha lo despliega y muestra sus elementos, con sus botones actuales.
- Subir, bajar, arrastrar, duplicar, eliminar, renombrar, bloquear y ocultar actúan sobre el grupo entero.
- Dentro de un grupo desplegado se puede reordenar, sin salir de él. Soltar otra capa sobre un elemento del grupo la coloca encima o debajo del grupo.

## Reglas

- **Orden:** al agrupar, los elementos se juntan a la altura del que estaba más arriba, conservando su orden entre ellos.
- **Nombre:** "Grupo", "Grupo 2"… como el resto de elementos.
- **Bloqueo:** si un elemento está bloqueado, el grupo entero se comporta como bloqueado: no se mueve, gira ni cambia de tamaño. Así nunca se desarma. El candado de la tarjeta bloquea o desbloquea a todos. En una selección sin agrupar, los bloqueados se quedan quietos, como hoy.
- **Ocultar:** si queda alguno visible, el ojo oculta todos; si no, los muestra todos. `Mayús+H` sigue la misma regla.
- **Duplicar:** crea un grupo nuevo con copias en el mismo orden. `Ctrl+D` también funciona con varios elementos sueltos.
- **Borrar elementos:** un grupo con un solo elemento deja de tratarse como grupo. Deshacer el borrado lo recupera.
- **Borrador:** los trozos de un trazo borrado a medias siguen en el grupo.
- **Deshacer:** agrupar, desagrupar y cada gesto son un paso, solo de tus acciones.

## Tamaño y giro

- **Tamaño:** solo desde las esquinas y siempre en proporción, con la esquina opuesta quieta. Un estirado libre deformaría los elementos girados.
- Se escala todo lo que se ve: posición, tamaño, extremos de líneas, grosores, esquinas redondeadas, letra, contorno, espaciado y margen interior del texto. Así las líneas de texto no cambian.
- Los trazos a mano ya se estiran con su caja, así que su grosor no se escala otra vez.
- **Límite:** el lado mayor de la selección no baja de 20 px.
- **Giro:** cada elemento gira alrededor del centro común. `Mayús` va de 15 en 15 grados y el imán funciona como hoy.
- Durante el giro el cuadro gira con el grupo; al soltar vuelve a quedar recto alrededor del resultado.
- Cada paso se calcula desde el inicio del gesto, para no acumular redondeos.

## Varias personas a la vez

- Si dos personas agrupan a la vez elementos en común, cada elemento queda en el último grupo que se guardó. El grupo que quede con uno solo deja de serlo.
- Si alguien mueve un elemento del grupo mientras otra persona cambia su color, se conservan los dos cambios, como ahora.
- Si por un cambio simultáneo queda otra capa en medio de un grupo, la tarjeta sigue siendo una y el siguiente reordenado lo corrige.
- Si dos nombres del mismo grupo no coinciden, se muestra el del elemento de más arriba.

## Para quien lo construya

- Campos nuevos y opcionales en `BoardElement`: `groupId`, `groupName` y `textPaddingScale` (1 si falta). Viajan en `data`, sin cambios de SQL. Un grupo son dos o más elementos con el mismo `groupId`.
- La lógica va en funciones puras con pruebas (`src/lib/groups.ts`): formar y deshacer grupos, ampliar una selección a grupos completos, filas de Capas, reordenar, duplicar, escalar y girar. `BoardEditor` y `LayersPanel` solo las usan.
- Al escalar, escribir también los valores por defecto que no estén guardados (por ejemplo, letra 36 o grosor 4); si no, esos no crecerían. Guardar hasta dos decimales.
- El estado "dentro del grupo" no se guarda: la selección es una parte del grupo, no el grupo entero.
- Los gestos nuevos siguen el camino actual: `captureFields` al empezar, `saveGesture` al terminar, y se cierran igual: cambiar de ventana los guarda donde estén y `Esc` los cancela.
- `computeResizeSnap` debe excluir todos los elementos de la selección, no uno.
- El cuadro de selección está por encima de los elementos: para saber qué hay debajo, buscar `data-element-id` en el punto del clic.

## Incluido aparte: permisos de la biblioteca

Hoy se puede mover un archivo propio a un tablero sin tener permiso de edición en él (`updateMediaAsset`). Se comprobará también el tablero de destino, en la nube y en local, con su prueba y su propio commit.

## Cómo se comprobará

- Pruebas automáticas de las reglas anteriores, incluidos elementos girados, líneas, texto con fondo, grupos con un bloqueado y dos personas agrupando a la vez.
- En el navegador: agrupar desde los dos sitios, mover, escalar, girar, entrar con doble clic, duplicar, reordenar y deshacer.
- Dos editores y la vista de OBS a la vez: los tres deben terminar iguales.
- Un grupo de 50 elementos debe moverse, escalarse y girar sin tirones, con su medida.
