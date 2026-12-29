---
title: Sincronización en la nube y copias
description: Abre un perfil en cualquier ordenador de tu equipo y sigue con la sesión iniciada.
section: Equipos
order: 6.5
---

Cuando se cierra un perfil, DiceLogin guarda sus inicios de sesión y los datos de los sitios en la nube. Cuando alguien de tu equipo lo abre en otro ordenador, primero se descarga esa copia, así que el perfil se abre con la sesión iniciada, donde sea que se abra.

## Qué se sincroniza

| Incluido | No incluido |
|---|---|
| Cookies (inicios de sesión) | Caché (el navegador la vuelve a crear) |
| Local storage, session storage, IndexedDB | Contraseñas guardadas dentro del navegador: usa las **Cuentas** del perfil |
| Almacenamiento de extensiones | Descargas |
| Marcadores e historial | |

## Privado por diseño

Todo se **cifra en tu ordenador** con la clave propia de tu equipo antes de subirse. Nuestros servidores solo guardan datos cifrados.

## Cómo funciona

1. Abres un perfil. Si la nube tiene una copia más reciente, DiceLogin la descarga, la comprueba y la coloca en su sitio.
2. Trabajas como siempre.
3. Cierras el perfil. DiceLogin lo vuelve a guardar y luego libera el perfil para tus compañeros.

Si un guardado no termina (por ejemplo, sin internet), DiceLogin lo vuelve a intentar la próxima vez que el perfil se abra en este ordenador.

## Copias

Abre **⋯ → Copias en la nube** para ver los guardados recientes (hora, ordenador, persona, tamaño).

- **Hacer copia ahora** crea una copia que se conserva hasta que la elimines.
- **Restaurar** convierte una copia anterior en la actual: el perfil se abre con ella la próxima vez, en cualquier ordenador.
- Los guardados automáticos se conservan según tu plan; los más antiguos se eliminan.

## Desactivarla

*Privacidad → Sincronización en la nube → Solo en este ordenador* mantiene los datos de un perfil en un ordenador. Los perfiles configurados para borrar las cookies al cerrarse no se sincronizan.

## Almacenamiento

Todos los planes incluyen almacenamiento en la nube para todo el equipo, también el plan Gratis (500 MB); se muestra en **Copias en la nube**, y la página de [Precios](/pricing) indica cuánto recibe cada plan. Durante la oferta de lanzamiento, todas las cuentas reciben el almacenamiento del plan más grande.

## Mover perfiles entre cuentas

**Exportar** (selecciona perfiles, o ⋯ → *Exportar a archivo*) guarda los ajustes, los proxies y las contraseñas de las cuentas —y, si quieres, las cookies importadas— en un archivo `.dicelogin` protegido con contraseña. **Importar**, arriba en la lista de perfiles, los añade al equipo en el que estás trabajando.

## Historial

**⋯ → Historial** muestra cada cambio en los ajustes de un perfil. *Restaurar* vuelve a poner los ajustes anteriores; las cookies y los datos de navegación se quedan como están.
