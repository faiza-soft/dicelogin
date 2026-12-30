---
title: Línea de comandos (CLI)
description: Gestiona perfiles, proxies y ejecuciones desde un terminal o un script de shell.
section: Automatización
order: 8.5
---

`dicelogin` es una pequeña línea de comandos para la [API en la nube](/docs/api) y la [API local](/docs/local-api). Úsala en un terminal, un script de shell, una tarea cron o en CI. Necesita Node.js 18 o posterior y nada más.

> **Aún no está publicada.** La línea de comandos todavía no está en npm, así que hoy no se puede instalar. Esta página muestra cómo funcionará. Mientras tanto, usa la [API en la nube](/docs/api) o la [API local](/docs/local-api).

## Iniciar sesión

```bash
dicelogin login
```

`login` pide una clave de API: crea una en **Cuenta → API y webhooks** con los permisos que necesites. La clave se comprueba y se guarda en `~/.dicelogin/cli.json`, que solo tú puedes leer. `dicelogin logout` la olvida.

En scripts y en CI, define la clave en una variable de entorno:

```bash
export DICELOGIN_KEY=dl_live_...
dicelogin profiles
```

## Perfiles

Un perfil se indica por su id o por su número, como `#12`.

```bash
dicelogin profiles                                   # all profiles
dicelogin profiles --tag shop --group "Shops"        # some of them
dicelogin profiles --search mail --json              # JSON for scripts

dicelogin profiles create --name "Shop 1" --os mac --browser dicefox \
  --proxy socks5://user:pass@203.0.113.10:1080 --tag shop

dicelogin profiles bulk-create --count 50 --name "Shop {n}" --proxies proxies.txt --tag shop

dicelogin profiles get '#12'                         # with its secrets (--pin 1234 if it has a PIN)
dicelogin profiles delete '#12' '#13'                # to the trash
dicelogin profiles restore <id>
```

`--browser` es `dicecore` (Chromium) o `dicefox` (Firefox); `--os` es `windows`, `mac`, `linux`, `android` o `ios`. Lo que no indiques recibe los valores por defecto de DiceLogin, como en la app. `--proxy` acepta `type://user:pass@host:port`, `host:port` o `host:port:user:pass`; `--saved-proxy <id>` usa uno de tu lista de proxies.

## Abrir y cerrar perfiles

En **este ordenador** (la app de escritorio abierta, con **Ajustes → API local** activada):

```bash
dicelogin profiles start '#12' --local
# Started — DevTools: ws://127.0.0.1:9333/devtools/browser/...
dicelogin profiles stop '#12' --local
```

La dirección que imprime es a la que se conectan Puppeteer, Playwright o Selenium; ver [API local](/docs/local-api). La API local tiene su propia clave en la app; pásala con `--local-key` o `DICELOGIN_LOCAL_KEY` si no es la misma que tu clave de la nube.

En **otro ordenador** que ejecute DiceLogin con *Permitir el control remoto* activado:

```bash
dicelogin devices                                    # connected computers
dicelogin profiles start '#12' --device <device id> --headless
dicelogin profiles stop '#12'
```

## Proxies, grupos y automatización

```bash
dicelogin proxies                                    # saved proxies with their last check
dicelogin proxies import proxies.txt --type socks5   # one per line; --dry-run to only count
cat list.txt | dicelogin proxies import -
dicelogin proxies check                              # check all (exit IP, country, latency)

dicelogin groups
dicelogin groups create "Shops"

dicelogin flows
dicelogin runs start --kind flow --flow <flow id> --profiles '#1,#2,#3'
dicelogin runs start --kind cookies --sites google.com,youtube.com --profiles '#4'
dicelogin runs                                       # progress of recent runs
dicelogin runs get <run id>
dicelogin usage --days 30
```

## Cualquier otra llamada

`dicelogin api` envía cualquier solicitud a la API en la nube, o con `--local` a la API local, e imprime la respuesta JSON:

```bash
dicelogin api GET /templates
dicelogin api PATCH /profiles/<id> --data '{"remark":"checked"}'
dicelogin api POST /groups --data @group.json
```

La [referencia de la API](/docs/api) enumera todas las rutas.

## Opciones y códigos de salida

| Opción | Variable de entorno | |
|---|---|---|
| `--json` | | Imprime JSON en lugar de una tabla |
| `--key` | `DICELOGIN_KEY` | Clave de la API en la nube |
| `--local-key` | `DICELOGIN_LOCAL_KEY` | Clave de la API local, si es distinta |
| `--api-url` | `DICELOGIN_API_URL` | Por defecto `https://api.dicelogin.com/api/v1` |
| `--local-url` | `DICELOGIN_LOCAL_URL` | Por defecto `http://127.0.0.1:17900/api/v1` |

El comando termina con `0` cuando funcionó, con `1` cuando la API lo rechazó o no se pudo alcanzar (el mensaje explica por qué) y con `2` cuando el propio comando era incorrecto. Cada llamada cuenta para las solicitudes por minuto de tu clave, como cualquier llamada a la API.
