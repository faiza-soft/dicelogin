---
title: Ejecuciones, flujos, programaciones y scripts
description: Deja que DiceLogin abra perfiles y haga los mismos pasos en muchos de ellos, ahora o según una programación.
section: Automatización
order: 7
---

La página **Automatización** de la app de escritorio hace trabajo en muchos perfiles: los abre un rato, ejecuta un *flujo* (pasos que montas sin código) o ejecuta tu propio *script*. Puedes iniciar una ejecución ahora o crear una programación.

## Dónde se ejecutan las tareas

Los navegadores siempre se ejecutan en tus ordenadores, no en nuestros servidores. Un ordenador solo acepta tareas cuando **Ejecutar tareas en este ordenador** está activado (página Automatización o Ajustes → Automatización) y DiceLogin está abierto en él.

- **Como máximo … perfiles a la vez** define cuántos perfiles maneja ese ordenador a la vez.
- Un ordenador con menos de 1,5 GB de memoria libre no acepta tareas nuevas hasta que se libera memoria.
- Una ejecución puede ir a un ordenador concreto o a *cualquier ordenador del equipo que ejecute tareas*.

## Ejecutar en muchos perfiles

En la página **Perfiles**, selecciona perfiles y elige **Ejecutar…**:

- **Ejecutar un flujo** o **Ejecutar un script**: cada perfil se abre, hace el trabajo y se cierra, salvo que desmarques *Cerrar cada perfil al terminar*.
- **Cookie Robot**: cada perfil visita una lista de sitios (ver abajo).
- **Abrir los perfiles**: se quedan abiertos o se cierran tras los minutos que elijas.
- **Cerrar los perfiles**.

Sigue el progreso en **Automatización → Ejecuciones**. Cada perfil muestra *hecho*, *fallido* con el motivo, *en ejecución*, *en espera* o *perdido*. Pulsa en un perfil para ver su registro paso a paso y los valores que leyó el flujo. **Cancelar el resto** detiene los perfiles que no han empezado; los que están en marcha se detienen en su siguiente paso.

## Cookie Robot

Cookie Robot da a un perfil algo de navegación normal: cookies e historial de los sitios que elijas. Selecciona perfiles, elige **Cookie Robot** e introduce los sitios, uno por línea (hasta 100). *Añadir sitios populares* rellena algunos conocidos.

- Abre cada sitio, se desplaza y lee durante un tiempo aleatorio entre los dos que indiques, y puede abrir de 1 a 5 páginas en cada sitio.
- Solo sigue enlaces del mismo sitio. No rellena nada, no pulsa botones y evita enlaces de cerrar sesión, eliminar, comprar o descargar.
- No responde a los avisos de cookies ("Aceptar todas"), así que algunos sitios guardan menos cookies.
- Un sitio que no se abre se omite. El resultado muestra los sitios visitados y las cookies antes y después.

Funciona en perfiles DiceCore y también en **Programaciones**. El ordenador necesita DiceLogin 0.2.0 o posterior para ejecutarlo.

## Flujos

Un flujo es una lista de pasos:

| Paso | Qué hace |
|---|---|
| Abrir página | va a una dirección |
| Esperar elemento | espera hasta que algo aparece en la página |
| Clic | hace clic en él como un ratón, en su posición |
| Escribir texto | hace clic en el campo y escribe, tecla a tecla |
| Pulsar tecla | Enter, Tab, Escape, flechas… |
| Desplazar | desplaza la página, o hasta un elemento |
| Esperar (aleatorio) | se detiene un tiempo aleatorio entre dos valores |
| Captura de pantalla | guarda una imagen de la página en ese ordenador |
| Leer texto | guarda el texto de un elemento (o un atributo) como valor |
| Si existe el elemento | ejecuta una lista de pasos si está y otra si no |
| Repetir | ejecuta pasos varias veces (`{{i}}` es 1, 2, 3…) |
| Detener | termina el flujo |

Los elementos se encuentran con selectores CSS, como `#login`, `button[type=submit]` o `.price`. El texto puede usar variables:

- `{{profile.name}}` y `{{profile.id}}`
- valores que pasas a la ejecución, como líneas `name=value`
- valores que un paso **Leer texto** guardó antes en el flujo

**Graba en lugar de escribir los pasos:** en el editor de flujos, elige un perfil DiceCore abierto y pulsa **Grabar**. Usa el navegador con normalidad y luego pulsa **Detener y añadir pasos**. Las páginas que abres, los clics, lo que escribes y Enter se convierten en pasos. Los campos de contraseña se guardan como `{{password}}`, nunca lo que escribiste; indica el valor real al iniciar la ejecución.

Los flujos se ejecutan en perfiles DiceCore (Chrome). Usan la entrada propia del navegador, así que las páginas ven clics y pulsaciones normales. Las capturas se guardan en la carpeta de DiceLogin de ese ordenador.

Usa flujos solo en sitios y cuentas que tengas permiso para automatizar. Los flujos no resuelven CAPTCHAs.

## Programaciones

**Automatización → Programaciones** abre perfiles, o ejecuta un flujo, un script o Cookie Robot, a horas fijas. Por ejemplo: cada día laborable a las 09:00 y a las 18:30, o cada 6 horas.

- Elige perfiles, o todos los perfiles de un grupo.
- Elige la zona horaria y el ordenador que lo ejecuta.
- Si a esa hora el ordenador no tiene DiceLogin abierto con las tareas activadas, la ejecución se marca como **perdida** a los 30 minutos. No se ejecuta tarde.

## Scripts

Los scripts son tus propios programas de Node.js, por ejemplo con Puppeteer o Playwright. Están en una carpeta de cada ordenador (**Automatización → Scripts → Abrir la carpeta de scripts**) y nunca se suben, así que un script solo se ejecuta en el ordenador donde lo pongas. `example.js` muestra lo básico. Instala `puppeteer-core` en esa carpeta con `npm install puppeteer-core`.

Un script recibe:

| | |
|---|---|
| `DICELOGIN_WS_ENDPOINT` | la dirección de automatización del perfil abierto |
| `DICELOGIN_PROTOCOL` | `cdp` (DiceCore) o `webDriverBiDi` (DiceFox) |
| `DICELOGIN_PROFILE` | `{ "id", "name" }` |
| `DICELOGIN_VARS` | los valores de la ejecución |
| `DICELOGIN_OUTPUT_DIR` | una carpeta para los archivos que genere |

Imprime una línea `DICELOGIN_RESULT {"orders": 3}` para mostrar un resultado en la ejecución.

Por seguridad, un script solo puede leer y escribir la carpeta de scripts, no puede iniciar otros programas y se detiene al llegar a su límite de tiempo (10 minutos, salvo que la ejecución indique otro).

## Desde la API

Con una clave de API que tenga el permiso **launch**, `POST /api/v1/runs` inicia una ejecución, y `/api/v1/flows` y `/api/v1/schedules` gestionan flujos y programaciones (ver [API en la nube](/docs/api)). El webhook `run.finished` te avisa cuando todos los perfiles de una ejecución han terminado.
