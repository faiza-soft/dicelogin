---
title: Proxies
description: Da a cada perfil su propia ruta de red.
section: Básico
order: 3
---

DiceLogin funciona con los proxies que ya tienes. Admite **HTTP**, **HTTPS**, **SOCKS5**, **SOCKS4** y **SSH**, con o sin usuario y contraseña (SOCKS4 no tiene contraseñas, solo un user id).

## Poner un proxy en un perfil

En los ajustes del perfil, abre **Proxy**, elige el tipo e introduce host, puerto y, si hace falta, usuario y contraseña. Usa **Comprobar** para ver si el proxy responde y qué dirección IP verán los sitios.

## Proxies guardados

La página **Proxies** guarda una lista que puedes reutilizar:

- **Añade** un proxy, o **Importa** muchos a la vez pegando una lista.
- **Comprueba** los proxies para ver cuáles funcionan. La comprobación muestra la IP de salida, la ciudad y el país, lo rápido que respondió el proxy, el proveedor (ISP) y si la dirección parece residencial, móvil o de centro de datos. También consulta listas de spam conocidas (SpamCop, Barracuda, UCEPROTECT, PSBL, Spamhaus) sobre la IP y dice si se conoce como proxy o VPN: muchos sitios desconfían de una IP en una lista de spam, así que elige otra para las cuentas importantes.
- **Cambiar IP**: si tu proveedor te da un enlace de rotación, añádelo al proxy como *Enlace para cambiar la IP*. El botón de rotar lo llama desde tu ordenador y vuelve a comprobar el proxy para que veas la nueva dirección.
- **Asigna** un proxy guardado a muchos perfiles en un solo paso.

Las listas pegadas pueden usar estos formatos, un proxy por línea:

```
host:port
host:port:username:password
username:password@host:port
socks5://username:password@host:port
socks4://host:port
ssh://username:password@host:22
```

## Proxies SSH

Cualquier servidor al que puedas entrar por SSH sirve como proxy; basta con un VPS barato. Elige **SSH** e introduce el servidor, el puerto (normalmente 22), el usuario y la contraseña. Para entrar con una clave, pega la clave privada (todo el texto `-----BEGIN … PRIVATE KEY-----`) en el campo de contraseña; no se admiten claves protegidas con frase de contraseña. El servidor debe permitir el reenvío TCP (`AllowTcpForwarding yes`, el valor predeterminado).

Cuando se abre el perfil, DiceLogin mantiene una conexión SSH para él y envía el tráfico del navegador a través de ella, como haría `ssh -D`. Si la conexión se cae, el perfil se queda sin internet en lugar de pasar a usar la tuya.

## Proxies de respaldo

En los ajustes de **Red** de un perfil puedes añadir hasta cinco proxies guardados como **respaldo**. Cuando se abre el perfil, DiceLogin comprueba primero su proxy; si no responde, usa el primer respaldo que sí responda y te dice cuál. Si ninguno responde, el perfil no se abre: nunca pasa a usar tu propia conexión.

## Mientras un perfil está abierto

- **Datos usados**: la lista de perfiles muestra cuántos datos ha enviado y recibido cada perfil abierto a través de su proxy. Útil para proxies residenciales que cobran por tráfico.
- **Cambios de IP**: cada dos minutos DiceLogin pregunta por dónde sale el proxy. Si la dirección cambió (un proxy rotativo, o el proveedor se reconectó), recibes un aviso con un botón para cerrar el perfil.

## Conviene saber

- Las contraseñas de proxy se guardan cifradas. El navegador nunca las ve: DiceLogin se conecta al proxy por él.
- Un perfil sin proxy usa tu conexión a internet normal.
- Con *Igual que el proxy*, la zona horaria, la ubicación y el idioma salen de donde está el proxy. DiceLogin consulta un servicio de ubicación a través del proxy al abrir el perfil; si no puede, ves un aviso y esa vez se usan los valores del ordenador.
- Deja **WebRTC** en *Proteger* para que WebRTC no pueda mostrar tu IP real junto al proxy.
- **DNS**: con un proxy, los nombres de los sitios los resuelve el proxy, no tu ordenador. DiceLogin también bloquea las consultas locales en el navegador, para que un error no revele qué sitios visitas.
- **IPv6**: todo el tráfico de las páginas pasa por el proxy, así que no se usa tu propia dirección IPv6. Si tu proxy solo tiene IPv4, los sitios solo ven IPv4.
