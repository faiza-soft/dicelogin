---
title: Perfiles de navegador
description: Qué mantiene separado un perfil y los ajustes que puedes cambiar.
section: Básico
order: 2
---

Un perfil es un navegador independiente. Tiene sus propias cookies, almacenamiento local, caché, historial, sitios guardados y extensiones. Dos perfiles no comparten nada.

## Motor del navegador

| Motor | Basado en | Ideal para |
|---|---|---|
| DiceCore | Chromium | La mayoría de los sitios; automatización con la API local |
| DiceFox | Firefox | Cuando quieres un navegador Firefox |

El motor se elige al crear el perfil. DiceCore es un motor Chromium y DiceFox un motor Firefox. DiceLogin descarga ambos por sí mismo y los mantiene al día; cada perfil sigue teniendo sus propios datos, totalmente separados. Deja la versión en **Automático** para usar siempre la más nueva, o elige una versión fija.

### Versiones del navegador (motores DiceCore)

Un perfil en **Automático** usa el motor DiceCore más nuevo del ordenador en el que se abre; si aún no hay ninguno, DiceLogin descarga primero el estable. Los motores se actualizan en segundo plano. Para usar en su lugar el Chrome instalado en el ordenador, activa *Usar el Chrome y el Firefox instalados en este ordenador* en **Ajustes → Motores del navegador**. Para ejecutar una versión exacta, descárgala en **Ajustes → Motores del navegador** (compilaciones oficiales Chrome for Testing de Google) y elígela en *Versión* del perfil. El user-agent siempre muestra la versión que realmente se ejecuta, así que nunca discrepan.

> Un perfil abierto una vez con un Chrome más nuevo no puede volver a uno más antiguo: Chrome rechaza versiones antiguas de sus datos.

### El motor sigiloso de DiceFox {#dicefoxs-stealth-engine}

Un perfil DiceFox de Windows, macOS o Linux en **Automático** se abre con el motor sigiloso de DiceFox. Es un Firefox que define la huella dentro del propio navegador, no con scripts que un sitio pudiera encontrar:

- la zona horaria, el lugar y el idioma que coinciden con el proxy
- la pantalla, los núcleos de CPU, la tarjeta gráfica (con los detalles WebGL que le corresponden), las fuentes, las voces, la lista de cámaras y micrófonos
- la dirección que muestra WebRTC: la del proxy

Las páginas, los frames y los workers ven los mismos valores. El dispositivo se toma de ordenadores reales, así que sus piezas encajan entre sí, y el perfil lo conserva cada vez que se abre. Solo cambia si cambias el sistema, la CPU o la pantalla del perfil.

El motor es [Camoucat](https://github.com/daijro/camoucat), un Firefox de código abierto (MPL-2.0). Ocupa unos 1,3 GB porque incluye las fuentes de los tres sistemas. Se descarga la primera vez que un perfil lo necesita; hasta que esté listo, los perfiles se abren con el DiceFox estándar. Los perfiles con versión fija, y los perfiles Android e iOS, usan el DiceFox estándar. Para usar siempre el estándar, desactiva *Motor sigiloso de DiceFox* en **Ajustes → Motores del navegador**.

## Dispositivo

*Dispositivo* define lo que los sitios pueden leer del hardware: tamaño de pantalla y proporción de píxeles, núcleos de CPU, Do Not Track y si los sitios pueden pedir la cámara y el micrófono. *Real* mantiene los valores de este ordenador. El user-agent, `navigator.platform` y los Client Hints siempre coinciden con el sistema operativo que elijas. En el DiceFox estándar la pantalla no puede cambiar; *Solo fuentes estándar* oculta las fuentes que instalaste tú. El motor sigiloso define ambas cosas.

### Perfiles Android e iOS

Los sitios muestran a estos perfiles su versión móvil. En DiceCore la página se muestra como un teléfono en el centro de la ventana, bajo una barra con su tamaño, y las páginas reciben la pantalla, la proporción de píxeles y el táctil de un teléfono. Los clics del ratón funcionan como toques y la rueda del ratón sigue desplazando. *Real* significa el tamaño habitual para ese tipo de teléfono; elige *Elegir* para otro tamaño. La ventana se abre lo bastante grande para el teléfono entero; en una pantalla pequeña se corta la parte de abajo. Estos perfiles no tienen herramientas de desarrollo (F12).

Los perfiles abiertos para automatización (API local, API en la nube) se abren en su lugar en una ventana estrecha y alta; la página se dibuja más grande o más pequeña para llenarla.

Para abrir uno como ventana normal, desactiva *Vista móvil* en *Dispositivo*. Los sitios siguen recibiendo el user-agent del teléfono (y el táctil, en DiceCore), pero la pantalla de este ordenador (o el tamaño que elijas), así que muchos muestran su versión de escritorio.

DiceFox muestra el teléfono del mismo modo, con la barra propia de Firefox encima, en el DiceFox que descarga DiceLogin (un Firefox que elegiste tú recibe en su lugar una ventana estrecha). Su proporción de píxeles es un número entero (el 2,625 de Android pasa a 3), y las pestañas nuevas se abren en blanco, porque la página Nueva pestaña de Firefox está hecha para ordenador.

Sigue siendo un navegador de escritorio que se presenta como teléfono, así que los sitios cuidadosos pueden notarlo. En DiceFox, los sitios aún pueden ver el tamaño de pantalla de este ordenador.

Comprueba cualquier perfil con la [comprobación de huella](/check): ábrela dentro del perfil.

## Ajustes

- **User agent**: lo que el navegador informa de sí mismo. DiceLogin pone uno adecuado para el motor y la versión.
- **Zona horaria**: *Igual que el proxy* (por defecto) averigua dónde está el proxy cada vez que se abre el perfil y usa esa zona horaria. O usa la de este ordenador, o elige una. El DiceFox estándar (Firefox) siempre usa la zona horaria del ordenador; su motor sigiloso sigue este ajuste.
- **Ubicación**: lo que reciben los sitios cuando piden tu ubicación: *Igual que el proxy*, *Bloquear* o la de este ordenador. Los sitios igualmente tienen que preguntarte primero.
- **Idioma**: el idioma principal del país del proxy, el idioma del ordenador o uno que elijas, como `en-US` o `de-DE`.
- **WebRTC**: elige si WebRTC puede revelar tu IP real. *Proteger* es el valor por defecto y el recomendado con un proxy.
- **Proxy**: ver [Proxies](/docs/proxies).
- **Páginas de inicio y cuentas**: sitios que se abren al iniciar el perfil.
- **Grupo, etiquetas y nota**: para encontrar el perfil más tarde.

## Protección (experimental)

Los perfiles nuevos de DiceCore empiezan con la **Protección** activada; puedes desactivarla. Los perfiles de DiceFox, las plantillas y los perfiles que ya tienes quedan como están, y los perfiles creados con la API solo la tienen si la pides. Cuando está activada:

- **DiceCore** cambia valores que los sitios usan para reconocer un ordenador:
  - dibujos (canvas; el cambio en las imágenes WebGL está desactivado al principio, porque algunos sitios lo notan)
  - sonido procesado (audio)
  - tamaños medidos de elementos
  - opcionalmente: el nombre de la tarjeta gráfica (una habitual para el sistema del perfil, con WebGPU oculto para que ambos no discrepen), la cantidad de memoria, la batería, el tipo de conexión, las voces de síntesis y cuántas cámaras y micrófonos ve un sitio antes de preguntar.
- **DiceFox** activa en su lugar la protección contra huellas propia de Firefox.

Cada perfil recibe sus propios valores. Se mantienen en cada visita, porque unos valores que cambian cada vez ya son una señal de alarma. Un perfil duplicado recibe sus propios valores nuevos.

Estos cambios se hacen con scripts de página, antes de que se ejecute el código de cualquier sitio, en cada pestaña, frame y worker. La mayoría de los sitios no lo notarán, pero los cuidadosos sí pueden. Deja como están los perfiles que ya funcionan bien.

## Personalizar

La parte **Personalizar** de un perfil configura el navegador como lo haría una persona a mano. Son ajustes propios del navegador, así que los sitios no ven nada fuera de lo normal.

- **Marcadores.** Se muestran en la barra de marcadores, opcionalmente en carpetas. DiceLogin los actualiza cada vez que se abre el perfil. Los marcadores que añades tú en el navegador se conservan. En DiceFox, los marcadores que añades dentro de una carpeta de DiceLogin se reemplazan la próxima vez que se abre el perfil.
- **Al abrir.** *Páginas de inicio* abre la página de inicio de DiceLogin y las páginas del perfil. *Continuar donde lo dejé* vuelve a abrir las pestañas de la última vez.
- **Página principal.** DiceFox la usa para el botón Inicio. En DiceCore se abre como primera página de inicio, porque Chrome bloquea el ajuste del botón Inicio.
- **Color.** Colorea el navegador DiceCore y la página de inicio, para distinguir las ventanas de cada perfil.
- **Descargas.** Una carpeta de descargas para el perfil, y si preguntar dónde guardar cada archivo. La carpeta se crea al abrir el perfil. Si su unidad no existe en un ordenador, ese ordenador usa la carpeta Descargas habitual.
- **Cookies de terceros, notificaciones, ventanas emergentes, guardar contraseñas, traducción.**

## Abrir y cerrar

Elige **Abrir** para iniciar un perfil y **Detener** (o cierra su ventana) para terminarlo. Mientras un perfil está abierto, queda bloqueado para ti: tus compañeros ven que está en uso y no pueden abrirlo a la vez.

Junto a **En ejecución**, la lista de perfiles muestra cuánto del ordenador usa el navegador del perfil: CPU (parte del ordenador entero) y memoria, del navegador y todas sus pestañas juntas. Si el ordenador tiene menos de 1,5 GB de memoria libre cuando abres otro perfil, DiceLogin te avisa.

Un perfil con un icono de candado tiene PIN: ver [PIN del perfil](/docs/team#profile-pin).

## Perfil rápido

**Perfil rápido** (arriba de la lista de perfiles) abre un navegador temporal con un clic. Al cerrarlo, sus cookies, su historial y sus sitios guardados se eliminan para siempre: no va a la Papelera y nunca se guarda en la nube. Los archivos que descargaste se quedan en tu carpeta Descargas.

La flecha junto al botón define el navegador, un proxy guardado y una página de inicio. DiceLogin los recuerda en este ordenador. Sin proxy, los sitios ven tu IP real. Un perfil rápido cuenta como uno de los perfiles de tu plan mientras está abierto.

## Estado y favoritos

- El **Estado** indica en qué punto está un perfil: *Nuevo*, *Activo*, *Calentamiento* o *Baneado*. Púlsalo en la lista para cambiarlo, o selecciona muchos perfiles y elige **Grupo, estado y etiquetas**. Filtra la lista por estado arriba.
- La lista de estados es tuya: **Editar estados…** en el mismo menú los añade, renombra, cambia de color o elimina (propietario y administradores). Todo el equipo ve la misma lista.
- **Favoritos**: pulsa la estrella junto a un nombre. Los perfiles con estrella salen primero en la lista, y la pestaña *Favoritos* muestra solo esos. Tus estrellas son tuyas; tus compañeros tienen las suyas.

## Muchos perfiles a la vez

- **Duplicar** (⋯ → Duplicar) copia los ajustes de un perfil en hasta 50 perfiles nuevos. Las cookies importadas solo se copian si marcas la casilla.
- **Plantillas**: ⋯ → *Guardar como plantilla*, o *Guardar estos ajustes como plantilla* en el formulario del perfil. Los perfiles nuevos pueden *Empezar desde* una plantilla. Las plantillas nunca guardan cookies ni contraseñas.
- **Crear muchos** (arriba de la lista de perfiles) crea hasta 500 perfiles a partir de una plantilla, con nombres numerados como `Shop {n}`, y reparte un proxy a cada uno, de tu lista de Proxies o de una lista pegada.
- **Editar ajustes** (selecciona antes los perfiles) cambia el proxy, la zona horaria, la ubicación, el idioma, WebRTC, la protección extra, las páginas de inicio, las notas o *Al cerrar* en todos ellos. Todo lo que dejes en *Dejar como está* se mantiene. Activar o desactivar la protección extra cambia la huella digital del perfil la próxima vez que se abre.

## Ventanas y el sincronizador

Con perfiles abiertos, **Ventanas** (arriba de la lista de perfiles) ofrece:

- **Organizar**: *Lado a lado* da a cada ventana abierta su parte de la pantalla en la que está la ventana de DiceLogin; *Apiladas* las pone unas sobre otras, cada una un poco más abajo.
- **Sincronizador**: elige una ventana **principal** y las que la **siguen**, y pulsa **Iniciar**. Los clics, el desplazamiento, lo que escribes, las teclas y las direcciones a las que vas (escritas en la barra de direcciones, atrás y adelante) en la ventana principal se repiten en las demás, en la pestaña que muestre cada una. Organiza antes las ventanas lado a lado: un clic cae en el mismo lugar relativo de cada página, así que las páginas deben verse parecidas. Detenlo en el mismo sitio; también se detiene cuando se cierra la ventana principal.

Los sitios no pueden ver el sincronizador: lo que reciben las ventanas seguidoras es entrada normal, y las páginas de la ventana principal no ven qué las escucha. Ambas funciones sirven con perfiles DiceCore y DiceFox, y se pueden mezclar: una ventana principal DiceCore puede guiar ventanas DiceFox y al revés. DiceFox necesita el motor Firefox que descarga DiceLogin; un Firefox que elegiste tú en **Ajustes → Motores del navegador** no se puede organizar ni sincronizar.

## Cuando se cierra el perfil

*Privacidad → Al cerrar* puede borrar la caché, las cookies (cierra tus sesiones en los sitios) o todo cada vez que se cierra el perfil. Las cookies importadas se vuelven a añadir la próxima vez que se abre.

## Espacio en disco

Cada perfil guarda como máximo unos 100 MB de archivos de páginas (imágenes, scripts); el navegador descarta por sí solo los más antiguos. Para liberar más, haz clic en **Borrar caché** en la parte superior de la aplicación (muestra cuánta hay, en todas las páginas), o selecciona perfiles en la página Perfiles y elige **Borrar caché**. Solo se borra la caché: las cookies, las sesiones iniciadas, el historial y los datos propios de los sitios se conservan. Los perfiles abiertos no se tocan. La próxima vez los sitios cargan un poco más despacio, porque vuelven a descargar sus archivos. DiceLogin te avisa cuando quedan menos de 5 GB libres en la unidad.

## Eliminar

Los perfiles eliminados van a la **Papelera**, donde puedes restaurarlos. Eliminar desde la Papelera borra el perfil para siempre. También se borran sus datos de navegador en el ordenador desde el que lo eliminas; un perfil que solo está en la Papelera los conserva.
