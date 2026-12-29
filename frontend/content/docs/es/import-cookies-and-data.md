---
title: Importar perfiles, cookies y datos del navegador
description: Trae perfiles de AdsPower, Dolphin Anty, GoLogin y otras herramientas, y sesiones ya iniciadas a un perfil.
section: Básico
order: 4
---

## Perfiles de otra herramienta

¿Vienes de AdsPower, Dolphin Anty, GoLogin, Multilogin u otro navegador antidetect? Exporta allí tu lista de perfiles como Excel (`.xlsx`), CSV o TXT y, en DiceLogin, ve a **Perfiles → Importar → Desde AdsPower, Dolphin Anty, GoLogin u otra herramienta**.

La primera fila debe nombrar las columnas. DiceLogin reconoce los nombres habituales de cada herramienta (`name`, `remark`, `group`, `proxy`, `proxy_host`, `proxy_port`, `domain_name`, `username`, `fakey`, `cookie`, `user_agent` y muchos más). Lee:

| Columna | En qué se convierte |
|---|---|
| Nombre, Notas, Grupo, Etiquetas | El nombre, las notas, el grupo (se crea si no existe) y las etiquetas del perfil |
| SO / Sistema, Navegador | Windows, macOS, Linux, Android o iOS; DiceCore, o DiceFox para perfiles basados en Firefox |
| Proxy (`socks5://user:pass@host:port`, `host:port:user:pass`), o tipo / host / puerto / usuario / contraseña del proxy | El proxy del perfil |
| Sitio de la cuenta, Usuario, Contraseña, Clave 2FA | Una cuenta guardada, y el sitio como página de inicio |
| Páginas de inicio, Cookies, User-agent | Lo mismo en el perfil. Sirve cualquier formato de cookies de abajo |

Antes de importar ves cada fila, y las filas con algún problema (como un proxy sin puerto) se omiten con el motivo. Todo lo que el archivo no dice —huella digital, pantalla, fuentes— recibe los ajustes propios de DiceLogin. Hasta 1000 perfiles por archivo. **Plantilla** guarda un CSV con todas las columnas, listo para rellenar.

Los archivos antiguos de Excel (`.xls`) no se pueden leer: guárdalos antes como `.xlsx` o CSV.

### Directamente desde GoLogin o AdsPower

Para estas dos no hace falta archivo: en la misma ventana de importación, en **O directamente desde la app**, elige la herramienta y pulsa **Cargar**. Los perfiles llegan a la misma vista previa que un archivo.

- **GoLogin**: pega un token de API (GoLogin → Settings → API). Se leen nombres, notas, etiquetas, carpeta, sistema, user-agent y proxy. Los proxies propios de GoLogin no se pueden llevar.
- **AdsPower**: AdsPower debe estar abierto en este ordenador. Añade la clave de API solo si la Local API de AdsPower la pide. Se leen nombres, notas, grupo, proxy y la cuenta guardada (sitio, usuario, contraseña, clave 2FA).

Marca **Cookies también** para traer además las cookies de cada perfil. AdsPower las entrega a razón de un perfil por segundo, así que una lista larga tarda un rato. No se cambia nada en la otra herramienta y el token no se guarda. Para Dolphin Anty, Multilogin y el resto, exporta un archivo como se explica arriba.

## Cookies

Pega o sube cookies al crear o editar un perfil. DiceLogin lee los formatos de exportación habituales:

| Formato | Viene de |
|---|---|
| Lista JSON | Cookie-Editor, EditThisCookie, Puppeteer |
| JSON con `cookies` | Playwright storage state |
| Base64 JSON | Cualquiera de los JSON de arriba, escrito en base64 |
| `cookies.txt` | Formato Netscape, muchas herramientas |

Las cookies se añaden al perfil la próxima vez que se abra. Hasta 3000 cookies por perfil.

> Las cookies son llaves de inicio de sesión. Importa solo cookies de cuentas que sean tuyas o que tengas permiso para usar.

## Ver, editar y exportar cookies

En la lista de perfiles, abre **⋯ → Cookies**. Verás las cookies del perfil en este ordenador, agrupadas por sitio. Puedes:

- cambiar un valor o la fecha de caducidad, eliminar una cookie o un sitio entero, o añadir una cookie
- **Exportarlas** como JSON (Cookie-Editor), Base64 JSON, `cookies.txt` (Netscape) o Playwright storage state, o **Copiar** el mismo texto para pegarlo en otro sitio. Busca antes un sitio (como `facebook.com`) para exportar o copiar solo sus cookies: una lista mucho más corta

Funciona con el perfil abierto o cerrado. En los perfiles DiceFox, cierra el perfil antes de guardar los cambios. Cada exportación y copia queda anotada en el registro de actividad de tu equipo.

### Muchos perfiles a la vez

Selecciona perfiles en la lista y pulsa **Cookies** en la barra de encima.

- **Exportar** guarda un archivo JSON con las cookies de cada perfil. Escribe un sitio (como `facebook.com`) para tomar solo las cookies de ese sitio.
- **Importar** recibe ese archivo de vuelta y cada perfil vuelve a tener sus propias cookies. O pega cualquier lista de cookies (o abre un archivo JSON) y se añade a cada perfil seleccionado. Las cookies que ya tienen se quedan; una con el mismo sitio, ruta y nombre se reemplaza.

Un perfil con PIN lo pide. Los perfiles DiceFox deben estar cerrados para una importación. Si un perfil no se puede leer o escribir, la ventana dice cuál y por qué, y el resto continúa.

## Datos de la carpeta de otro navegador

Puedes copiar la carpeta de datos de un perfil de navegador existente a un perfil de DiceLogin. Cierra antes el perfil y elige la carpeta desde la que importar. DiceLogin muestra qué copió y qué omitió.
