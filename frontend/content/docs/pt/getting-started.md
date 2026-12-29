---
title: Primeiros passos
description: Instale o DiceLogin, entre na sua conta e abra seu primeiro perfil.
section: Básico
order: 1
---

## Instalar

Baixe o instalador para o seu computador na [página de download](/download) — ela escolhe o certo para você.

**Windows**

1. Execute `DiceLogin-Setup-….exe`. Se o Windows SmartScreen mostrar um aviso, escolha **Mais informações → Executar assim mesmo**.
2. O DiceLogin abre quando a instalação termina.

**macOS**

1. Escolha o arquivo para o seu Mac: **Apple silicon** (M1 ou mais novo) ou **Intel**. Não tem certeza? Menu Apple → **Sobre Este Mac** mostra o chip.
2. Abra o `.dmg` e arraste o **DiceLogin** para **Aplicativos**.
3. Abra o DiceLogin a partir de Aplicativos. Na primeira vez, se o macOS disser que não pode verificar o app, abra **Ajustes do Sistema → Privacidade e Segurança** e escolha **Abrir Mesmo Assim**.

**Linux**

- **AppImage** (qualquer distribuição): torne-o executável com `chmod +x DiceLogin-*.AppImage` e depois execute. Ele se atualiza sozinho.
- **Debian / Ubuntu**: `sudo apt install ./DiceLogin-*-amd64.deb` e depois abra o DiceLogin pelos seus apps.

Você não precisa instalar um navegador. O DiceLogin baixa os próprios motores — DiceCore (Chromium) e DiceFox (Firefox) — na primeira vez que um perfil precisa de um, e os mantém atualizados em segundo plano. Você pode vê-los em **Configurações → Motores de navegador**.

## Entrar

Entre com sua conta DiceLogin. Ainda não tem conta? Escolha **Criar conta**, digite seu e-mail e o código de 6 dígitos que enviamos.

> Cada login aparece como um dispositivo na sua conta. Você pode desconectar dispositivos que não reconhece em **Conta → Dispositivos**.

## Crie seu primeiro perfil

1. Escolha **Novo perfil**.
2. Dê um nome que você reconheça, como a conta ou o cliente a que ele se refere.
3. Escolha o motor do navegador — **DiceCore** (Chromium) ou **DiceFox** (Firefox).
4. Adicione um proxy, se você usa. Veja [Proxies](/docs/proxies).
5. Salve e escolha **Abrir**.

O perfil abre em uma janela de navegador própria. Entre nos sites de que precisa — na próxima vez que abrir o perfil, você continuará conectado.

## Próximos passos

- Mantenha os perfis em ordem com [grupos e tags](/docs/groups-and-tags).
- Convide sua equipe: [Equipe e funções](/docs/team).
- Automatize com a [Local API](/docs/local-api).
