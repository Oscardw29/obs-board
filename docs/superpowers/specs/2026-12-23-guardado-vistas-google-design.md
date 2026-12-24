# Bloque 1: guardado fiable, vistas previas y Google

Estado: pendiente de aprobación · 2026-12-23

Primero de cuatro bloques. Siguen: 2) grupos, 3) animaciones, 4) escena del login. Cada uno tendrá su propio diseño.

## Para qué

OBoardS se usa en directo: varias personas editan a la vez y OBS muestra el resultado. Un cambio que se ve en pantalla pero no se guarda desaparece después, posiblemente en pleno directo. Este bloque hace que lo que se ve sea lo que queda guardado, que la página principal muestre cada tablero y que el acceso con Google funcione o explique por qué no.

## Objetivos

1. Ningún cambio se pierde por hacer acciones rápidas, cambiar de ventana o salir del tablero.
2. Lo que hace una persona no borra lo que hace otra, ni al editar el mismo elemento a la vez (campos distintos).
3. Cada tarjeta de "Tus tableros" muestra el contenido real del tablero.
4. El botón de Google inicia sesión o muestra un motivo concreto.

**Fuera de alcance:** edición sin conexión tras cerrar la pestaña, escritura simultánea dentro del mismo texto (gana el último), grupos, animaciones y escena del login.

**Sería un fracaso si:** el editor se siente más lento, OBS muestra saltos o parpadeos nuevos, o deshacer revierte trabajo ajeno.

## Enfoques considerados

| Enfoque | A favor | En contra |
|---|---|---|
| A. Corregir solo la app | No toca Supabase | Dos personas editando el mismo elemento a la vez aún pueden perder un cambio |
| **B. A + combinar los cambios en la base de datos (elegido)** | Cubre también ese caso y reduce viajes al servidor | Hay que ejecutar el SQL una vez antes de publicar |
| C. Motor de colaboración (Yjs) | Lo más robusto, permite trabajar sin conexión | Rehace guardado y tiempo real; excesivo aquí |

Oscar eligió B.

## Causas

Reproducidas:

- **Arrastre rápido:** al soltar se guarda la posición del último dibujado de React, no la real. Pantalla `[315,363]`, guardado `[96,80]`.
- **Cambio de ventana durante el arrastre:** se cancela la acción sin guardar ni revertir. Pantalla `[610,654]`, guardado `[462,513]`.
- **Orden de la cola:** un cambio nuevo se fusiona con uno anterior y adelanta a los intermedios. El usuario deja 3 y se guarda 2.

Vistas en el código, sin reproducir:

- Deshacer, rehacer, reordenar capas, borrado parcial, "ocultar videos" y "mostrar todo" envían el tablero completo y pisan cambios ajenos.
- En la nube, cada cambio lee el elemento, lo combina en el servidor y lo reescribe entero.
- Los cambios con retardo (texto y alto) guardan solo el último campo, y no cuentan como pendientes.
- El servidor responde 403 también ante fallos de la base de datos, así que nunca se reintentan.
- Al salir del tablero, la cola pendiente se descarta.
- Quitar un campo no se guarda: se envía como `undefined` y desaparece del mensaje. Por ejemplo, volver de una fuente propia a una integrada.
- Una lectura del tablero iniciada antes de un cambio puede aplicarse después y taparlo.

## Diseño

### Estado del editor

- Todo cambio de elementos, local o remoto, pasa por una sola función que actualiza al momento la referencia (`elementsRef`) y el estado de React. Nada guarda ya un valor atrasado.
- Al perder el foco o cambiar de pestaña: mover, redimensionar y rotar terminan y se guardan donde estén; un trazo o forma a medias se conserva si tiene tamaño válido; el borrador no borra nada.
- Si el propietario pausa o expulsa a alguien a mitad de una acción, esa acción se revierte.

### Cola de guardado

- Se respeta siempre el orden. Un cambio solo se fusiona con el **último** elemento de la cola, y nunca con el que ya se está enviando.
- Los cambios de campos se agrupan: mientras viaja una petición, los siguientes se acumulan y salen juntos.
- El retardo al escribir texto acumula todos los campos y cuenta como pendiente.
- Fallo de red o del servidor: el cambio se conserva y se reintenta con espera creciente (máximo 10 s), con aviso visible.
- Rechazo definitivo (sin permiso, datos inválidos): se descarta, se avisa y se recarga el tablero cuando la cola quede vacía.
- El servidor distingue 403 (permiso), 404 (tablero), 400 (datos) y 5xx (base de datos).
- Cambiar un elemento que otra persona ya borró no es un error: se ignora y no lo resucita.
- Una recarga del tablero se descarta si hubo algún cambio local desde que se pidió.

### Al salir

- El enlace a "Tus tableros" espera a que la cola termine, 2 s como máximo. Si no alcanza, la cola sigue enviando en segundo plano.
- Al cerrar o recargar la pestaña con cambios pendientes, el navegador pide confirmación. Además se intenta un último envío.

### Solo se envía lo que cambió

- Desaparece el envío del tablero completo (acción `replace` y evento `elements:replace`). Cada operación manda elementos creados, campos cambiados y elementos borrados. Duplicar un tablero usa la creación múltiple.
- En un cambio, `null` en un campo significa "quitar ese campo", igual en base de datos, modo local, editor y OBS. Los `undefined` se convierten en `null` al enviar. Así deshacer puede devolver un campo a "sin valor".

### Deshacer y rehacer

- El historial guarda, por acción propia, los valores de antes y después de lo que esa acción tocó. Máximo 40, como ahora.
- Deshacer restaura un campo solo si conserva el valor que tú dejaste. Si otra persona lo cambió después, se respeta el suyo.
- Deshacer un borrado recrea los elementos; deshacer una creación los borra. Si otra persona ya borró el elemento, se omite.
- Los cambios de estilo y texto también entran en el historial. Hoy solo se revierten por casualidad, al restaurar el tablero entero. Los ajustes seguidos del mismo control cuentan como una acción.
- Reproducir o pausar audio y video no entra en el historial.

### Base de datos

Nueva función en `supabase/schema.sql`: `patch_board_elements(target_board_id text, patches jsonb)`.

- Recibe `[{elementId, patch}]`, sin elementos repetidos, y devuelve los elementos actualizados.
- En una sola sentencia combina cada `patch` con lo guardado, quita los campos en `null` y mantiene `id` y `boardId`.
- Actualiza `z_index`, `visible`, `updatedAt` y la fecha del tablero.
- Se ejecuta con los permisos de quien la llama (`security invoker`), así que RLS sigue vigente. Solo `authenticated` y `service_role` pueden usarla. La app sigue comprobando permisos antes.
- La usan los cambios individuales, múltiples, de video, de audio y la visibilidad por autor.
- Si no existe, el guardado falla con un aviso que pide ejecutar `schema.sql`. No hay camino alternativo: ocultaría justo el fallo que se quiere eliminar.

El modo local ya combina los cambios de forma segura; solo adopta la regla de `null`. Si `.data/db.json` existe pero no se puede leer, mostrará un error en vez de reemplazarlo por la demo, como hace hoy.

### Tiempo real

Una posición enviada durante un arrastre nunca debe pisar la posición final en otro editor ni en OBS. En modo local van en peticiones separadas y podrían llegar desordenadas: comprobarlo y, si ocurre, numerarlas como ya se hace con los trazos.

### Vistas previas

La vista previa funciona en local; el fallo de la nube **no está reproducido**. El diseño elimina las diferencias con el editor y hace visible la causa si persiste.

- Los elementos de cada tablero se leen con una consulta propia, como en el editor: hasta 40 visibles por tablero, más el total de elementos.
- Si la consulta falla, la tarjeta dice "No se pudo cargar la vista previa" y el error queda en el registro. Ya no se confunde con un tablero vacío.
- "Tablero vacío" aparece solo sin elementos ni fondo. Si todo está oculto, dice "Todo está oculto".
- Se muestra la foto de fondo con su ajuste y opacidad, aunque no salga en OBS.
- La escala se calcula según el ancho de la tarjeta. Hoy es fija.
- Audio y video conservan su miniatura actual, sin reproducirse.
- Los datos se actualizan al volver a la página, también con el botón Atrás.

### Google

- Antes de redirigir, se consulta a Supabase si Google está activado. Si no lo está, se muestra "El acceso con Google no está activado en Supabase".
- Se muestran también los fallos al iniciar y al volver (`/login?error=...`), siempre con mensajes propios, nunca con texto tomado de la URL.
- Si el navegador no tiene la configuración de Supabase, se indica que hay que volver a desplegar.
- Si Supabase devuelve el código a la página principal en vez de a `/auth/callback`, se reenvía allí.
- El README incluirá los pasos de configuración:
  1. En Google Cloud, crear un cliente OAuth web con la URL `https://<proyecto>.supabase.co/auth/v1/callback`.
  2. En Supabase, Authentication → Providers → Google: activarlo y pegar el ID y el secreto.
  3. En Supabase, Authentication → URL Configuration: poner el dominio como Site URL y añadir `https://<dominio>/auth/callback`.

Esos pasos los hace Oscar: requieren sus cuentas y un secreto.

## Publicación

1. Ejecutar `supabase/schema.sql` completo en el SQL Editor. Se puede repetir sin riesgo y es compatible con la versión actual.
2. Publicar la nueva versión.
3. Recargar los editores abiertos y la fuente de OBS. Un editor antiguo no podrá deshacer ni reordenar hasta recargar.

## Comprobación

- **Pruebas automáticas** con el ejecutor incluido en Node, sin dependencias nuevas: orden y fusión de la cola, reintentos, rechazo definitivo, cálculo de diferencias, `null`, y deshacer con cambios ajenos.
- **En el navegador, modo local:** repetir los tres casos reproducidos; dos editores más OBS editando a la vez; salir justo después de un cambio; tarjetas vacía, oculta, con fondo y con elementos.
- **En la nube:** la función SQL, las vistas previas y Google necesitan el Supabase de Oscar. Se darán por comprobados solo después de probarlos allí.

## A criterio de quien lo construya

Nombres y reparto de archivos, tiempos exactos de espera y agrupación, textos menores y cómo se representa internamente el historial.
