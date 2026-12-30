---
title: Parámetros de huella digital y actualizaciones de los motores
description: Cada valor que un sitio puede leer, lo que DiceLogin define en cada motor y con qué rapidez se actualizan los motores.
section: Básico
order: 2.5
---

Un sitio reconoce un navegador por muchos valores pequeños a la vez: el user-agent, la pantalla, la zona horaria, la tarjeta gráfica, cómo dibuja imágenes. Un perfil parece un ordenador real e independiente cuando esos valores **coinciden entre sí y con el proxy**. Un valor inventado que no encaja con el resto es peor que el real, así que DiceLogin solo cambia un valor cuando puede mantener todo coherente.

## Qué define cada motor

**DiceCore** es Chromium. **DiceFox** es Firefox; en Windows, macOS y Linux, los perfiles en *Automático* usan su [motor sigiloso](/docs/profiles#dicefoxs-stealth-engine), que define los valores dentro del propio navegador. El *DiceFox estándar* es el que se usa para versiones fijas y perfiles de móvil.

| Valor | DiceCore | DiceFox sigiloso | DiceFox estándar |
|---|---|---|---|
| User-agent y `navigator.platform` | El sistema del perfil, versión real del motor | Igual | Igual |
| Client Hints (`Sec-CH-UA`, `userAgentData`) | Coinciden con el user-agent, lista completa de versiones | — (Firefox no tiene) | — |
| Zona horaria | La del proxy (o la elegida) | La del proxy (o la elegida) | La de este ordenador |
| Idioma y `Accept-Language` | País del proxy (o el elegido) | Igual | Igual |
| Ubicación (geolocalización) | La del proxy, bloqueada o la de este ordenador | Igual | Igual |
| Dirección WebRTC | Solo a través del proxy (*Proteger mi IP*) | La del proxy | Solo a través del proxy |
| Pantalla y proporción de píxeles | Las del perfil (o reales) | De un dispositivo real | Las de este ordenador |
| Núcleos de CPU | Los del perfil | Los del perfil | Solo se pueden reducir |
| Cantidad de memoria | Con Protección | De un dispositivo real | Firefox la oculta |
| Tarjeta gráfica (fabricante y renderizador WebGL) | Con Protección: una habitual para el sistema | De un dispositivo real, con sus detalles WebGL | Real |
| Canvas, imágenes WebGL, audio | Con Protección: cambios pequeños y estables | El tratamiento propio de Firefox | Con Protección: la resistencia de Firefox |
| Fuentes | Reales | Las fuentes del sistema del perfil | *Solo fuentes estándar* oculta las fuentes que instalaste |
| Voces de síntesis | Con Protección: las habituales del sistema | De un dispositivo real | Reales |
| Cámaras y micrófonos (antes de que un sitio lo pida) | Con Protección: el número que elijas | De un dispositivo real | Reales |
| Handshake TLS / HTTP2 | El de Chrome real | El de Firefox real | El de Firefox real |
| `navigator.webdriver` | `false` | `false` | `false` |

Las páginas, los frames y los workers ven los mismos valores. Los valores creados para cada perfil se mantienen en cada visita; un perfil duplicado recibe otros nuevos. Una excepción: el valor de canvas del motor sigiloso de DiceFox cambia cada vez que se abre el perfil.

El handshake TLS nunca se falsifica: DiceCore *es* Chrome y DiceFox *es* Firefox, así que su huella de red es la real para la versión del user-agent.

## Actualizaciones de los motores

Una versión antigua del navegador es de lo más fácil de notar para un sitio, así que DiceLogin mantiene sus motores al día por sí solo:

- **DiceCore** busca un nuevo Chrome estable poco después de que DiceLogin se inicia y luego cada 12 horas. Usa las compilaciones oficiales Chrome for Testing de Google, que salen junto con cada versión estable de Chrome, así que una versión nueva suele llegar a tu ordenador el mismo día. También se descargan las actualizaciones de seguridad de versiones antiguas que aún uses.
- **DiceFox** se actualiza igual una vez que se ha usado en el ordenador, y su motor sigiloso sigue cada nueva versión de [Camoucat](https://github.com/daijro/camoucat).
- Los perfiles en **Automático** se abren con el motor más nuevo la próxima vez que se inician. Los perfiles con una versión fija se quedan en ella.
- Los motores que no se han usado en 30 días se eliminan, salvo el más nuevo.

DiceLogin pregunta antes de descargar una nueva versión principal; las correcciones de la versión que ya tienes se descargan solas. En **Ajustes → Motores del navegador** puedes elegir actualizaciones totalmente automáticas o ninguna en segundo plano.

## Resultados de las pruebas

Con cada cambio de DiceLogin, y cada lunes con los Chrome y Firefox más recientes, se ejecutan navegadores DiceCore y DiceFox reales en Windows, macOS y Linux y se comprueba lo que informan una página, un Worker y un iframe nuevo: el user-agent y los Client Hints, la plataforma, los idiomas, la pantalla, la CPU y la memoria, la zona horaria detrás de un proxy, y que `navigator.webdriver` está desactivado. Los resultados de cada ejecución, con la fecha y cada comprobación, son públicos en los resúmenes de los jobs del [CI de DiceLogin](https://github.com/faiza-soft/dicelogin/actions/workflows/ci.yml), y la propia prueba está en [`desktop/e2e/launcher.e2e.ts`](https://github.com/faiza-soft/dicelogin/blob/main/desktop/e2e/launcher.e2e.ts). El [informe mensual de huella digital](/fingerprint-report) (en inglés) los resume y añade sitios de prueba públicos.

## Compruébalo tú mismo

Abre la [comprobación de huella](/check) dentro de un perfil para ver lo que leen los sitios. También sirven pruebas públicas como BrowserLeaks, CreepJS y Pixelscan; compáralas con el mismo proxy, porque la zona horaria, el idioma y la dirección WebRTC dependen de él.
