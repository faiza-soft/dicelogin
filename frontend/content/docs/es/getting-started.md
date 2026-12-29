---
title: Primeros pasos
description: Instala DiceLogin, inicia sesión y abre tu primer perfil.
section: Básico
order: 1
---

## Instalar

Descarga el instalador para tu ordenador desde la [página de descarga](/download): elige el adecuado por ti.

**Windows**

1. Ejecuta `DiceLogin-Setup-….exe`. Si Windows SmartScreen muestra un aviso, elige **Más información → Ejecutar de todas formas**.
2. DiceLogin se abre al terminar la instalación.

**macOS**

1. Elige el archivo para tu Mac: **Apple silicon** (M1 o posterior) o **Intel**. ¿No estás seguro? Menú Apple → **Acerca de este Mac** muestra el chip.
2. Abre el `.dmg` y arrastra **DiceLogin** a **Aplicaciones**.
3. Abre DiceLogin desde Aplicaciones. La primera vez, si macOS dice que no puede comprobar la app, abre **Ajustes del Sistema → Privacidad y seguridad** y elige **Abrir igualmente**.

**Linux**

- **AppImage** (cualquier distribución): hazlo ejecutable con `chmod +x DiceLogin-*.AppImage` y ejecútalo. Se actualiza solo.
- **Debian / Ubuntu**: `sudo apt install ./DiceLogin-*-amd64.deb` y luego abre DiceLogin desde tus aplicaciones.

No necesitas instalar un navegador. DiceLogin descarga sus propios motores —DiceCore (Chromium) y DiceFox (Firefox)— la primera vez que un perfil necesita uno, y los mantiene al día en segundo plano. Puedes verlos en **Ajustes → Motores del navegador**.

## Iniciar sesión

Inicia sesión con tu cuenta de DiceLogin. ¿Aún no tienes cuenta? Elige **Registrarse**, escribe tu correo e introduce el código de 6 dígitos que te enviamos.

> Cada inicio de sesión aparece como un dispositivo en tu cuenta. Puedes cerrar la sesión de los dispositivos que no reconozcas en **Cuenta → Dispositivos**.

## Crea tu primer perfil

1. Elige **Nuevo perfil**.
2. Ponle un nombre que reconozcas, como la cuenta o el cliente al que corresponde.
3. Elige el motor del navegador: **DiceCore** (Chromium) o **DiceFox** (Firefox).
4. Añade un proxy si usas uno. Consulta [Proxies](/docs/proxies).
5. Guarda y elige **Abrir**.

El perfil se abre en su propia ventana del navegador. Inicia sesión en los sitios que necesites: la próxima vez que abras el perfil, seguirás con la sesión iniciada.

## Qué sigue

- Mantén los perfiles en orden con [grupos y etiquetas](/docs/groups-and-tags).
- Invita a tu equipo: [Equipo y roles](/docs/team).
- Automatiza con la [Local API](/docs/local-api).
