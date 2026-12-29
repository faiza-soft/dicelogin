---
title: Equipo y roles
description: Invita a personas y decide qué puede hacer cada una.
section: Equipos
order: 6
---

Tu cuenta es tu equipo. Invita a personas por correo; inician sesión con su propia cuenta de DiceLogin y aceptan la invitación.

## Roles

| Rol | Puede |
|---|---|
| Owner | Todo, incluida la facturación. Eres tú. |
| Admin | Gestionar todos los perfiles, grupos, proxies, extensiones y miembros (excepto otros admins) |
| Manager | Crear, editar y abrir perfiles en sus grupos |
| Member | Abrir perfiles en sus grupos |

## Acceso a grupos

Cuando invitas a un Manager o Member, elige los grupos que puede ver. El Owner y los Admins siempre lo ven todo.

## Límite de perfiles de un miembro

Para que una persona no cree demasiados perfiles, abre **Editar** en un Manager o Admin en **Equipo** y fija un **Límite de perfiles**. Entonces solo podrá crear (o copiar) esa cantidad de perfiles en tu equipo. Los perfiles de la papelera no cuentan, y a ti, como Owner, nunca te limita. Deja el campo vacío para no fijar un límite propio; el límite de tu plan sigue aplicándose a todo el equipo. La lista de miembros muestra cuántos perfiles ha creado cada persona. Los perfiles recuperados de la papelera también cuentan: si eso haría que alguien superara su límite, súbelo antes.

## Qué puede hacer un miembro

En la misma ventana **Editar**, **Puede** tiene dos interruptores para un Manager o Admin:

- **Eliminar perfiles**: mover perfiles a la papelera y (en el caso de un Admin) vaciarla.
- **Exportar perfiles y cookies**: exportar perfiles a un archivo, exportar o copiar cookies y enviar perfiles a otra cuenta de DiceLogin.

Ambos están activados para un miembro nuevo. Si desactivas uno, sus botones desaparecen para esa persona y DiceLogin rechaza la acción si lo intenta de otra forma. Un Admin no puede darle a un Manager algo que él mismo no tiene. Las contraseñas de proxy no se pueden ocultar a un miembro: la app las necesita para abrir los perfiles.

## Direcciones IP permitidas

Para que los miembros solo trabajen desde tu oficina o tu VPN, añade sus direcciones en **Equipo → Direcciones IP permitidas**: una dirección (`203.0.113.7`) o un rango (`203.0.113.0/24`) por línea. **Añadir mi IP** añade la dirección desde la que estás ahora. Desde cualquier otro lugar, los miembros no pueden abrir ni ver los perfiles del equipo, y la app los devuelve a su propio espacio de trabajo con un mensaje que explica por qué. Deja la lista vacía para permitir cualquier dirección.

Solo el Owner puede cambiar esta lista, y al Owner nunca le bloquea.

## Trabajar en más de un equipo

Si te han invitado a otros equipos, cambia entre ellos con el selector de equipos. Cada equipo tiene sus propios perfiles, y tu rol puede ser distinto en cada uno.

## Bloqueo de perfiles

Un perfil abierto queda bloqueado para quien lo abrió. Los demás ven quién lo está usando. Si un ordenador se apagó sin cerrar DiceLogin, el bloqueo se libera solo al cabo de un minuto y medio, más o menos.

## PIN del perfil {#profile-pin}

El Owner, los Admins y los Managers pueden proteger un perfil con un PIN de 4 a 8 dígitos: en la lista de perfiles, abre el menú **⋯** del perfil y elige **Proteger con PIN**. A partir de ahí, quien abra el perfil, lo exporte, lo duplique o lea sus cookies debe introducir antes el PIN, en cualquier ordenador. Un PIN correcto se recuerda durante 8 horas en esa app. Tras 5 PIN incorrectos, esa persona debe esperar 15 minutos.

Un Manager necesita el PIN actual para cambiarlo o quitarlo. El **Owner** y los **Admins** del equipo pueden cambiar o quitar un PIN sin conocerlo, así que un PIN olvidado nunca es un callejón sin salida.

El PIN decide quién puede abrir un perfil. No cifra los datos del perfil.

## Uso

El Owner y los Admins ven **Cuenta → Uso**: cuánto tiempo estuvieron abiertos los perfiles cada día, los perfiles más usados y quién los abrió, en los últimos 7, 30 o 90 días. **CSV** descarga todas las sesiones (perfil, persona, ordenador, apertura, cierre, minutos).

## Registro de actividad

El Owner y los Admins pueden ver quién creó, abrió, cambió o eliminó qué —y cuándo— en la página **Registro de actividad**.
