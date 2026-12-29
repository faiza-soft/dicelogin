---
title: Importar perfis, cookies e dados do navegador
description: Traga perfis do AdsPower, Dolphin Anty, GoLogin e outras ferramentas, e logins existentes para um perfil.
section: Básico
order: 4
---

## Perfis de outra ferramenta

Vindo do AdsPower, Dolphin Anty, GoLogin, Multilogin ou outro navegador antidetect? Exporte lá sua lista de perfis como Excel (`.xlsx`), CSV ou TXT e, no DiceLogin, vá em **Perfis → Importar → Do AdsPower, Dolphin Anty, GoLogin ou outra ferramenta**.

A primeira linha precisa nomear as colunas. O DiceLogin reconhece os nomes usuais de cada ferramenta (`name`, `remark`, `group`, `proxy`, `proxy_host`, `proxy_port`, `domain_name`, `username`, `fakey`, `cookie`, `user_agent` e muitos outros). Ele lê:

| Coluna | O que vira |
|---|---|
| Nome, Notas, Grupo, Tags | O nome, as notas, o grupo (criado se não existir) e as tags do perfil |
| SO / Sistema, Navegador | Windows, macOS, Linux, Android ou iOS; DiceCore, ou DiceFox para perfis baseados no Firefox |
| Proxy (`socks5://user:pass@host:port`, `host:port:user:pass`), ou tipo / host / porta / usuário / senha do proxy | O proxy do perfil |
| Site da conta, Login, Senha, Chave 2FA | Uma conta salva, e o site como página inicial |
| Páginas iniciais, Cookies, User-agent | O mesmo no perfil. Qualquer formato de cookie abaixo funciona |

Antes de importar você vê cada linha, e as linhas com problema (como um proxy sem porta) ficam de fora com o motivo. Tudo o que o arquivo não informa — impressão digital, tela, fontes — recebe as configurações do próprio DiceLogin. Até 1.000 perfis por arquivo. **Modelo** salva um CSV com todas as colunas, pronto para preencher.

Arquivos antigos do Excel (`.xls`) não podem ser lidos: salve-os antes como `.xlsx` ou CSV.

### Direto do GoLogin ou do AdsPower

Para esses dois não é preciso arquivo: na mesma janela de importação, em **Ou direto do app**, escolha a ferramenta e clique em **Carregar**. Os perfis chegam à mesma prévia que um arquivo.

- **GoLogin**: cole um token da API (GoLogin → Settings → API). São lidos nomes, notas, tags, pasta, sistema, user-agent e proxy. Os proxies do próprio GoLogin não podem ser levados.
- **AdsPower**: o AdsPower precisa estar aberto neste computador. Adicione a chave da API só se a Local API do AdsPower pedir. São lidos nomes, notas, grupo, proxy e a conta salva (site, login, senha, chave 2FA).

Marque **Cookies também** para trazer também os cookies de cada perfil. O AdsPower os entrega um perfil por segundo, então uma lista longa demora um pouco. Nada é alterado na outra ferramenta, e o token não é guardado. Para Dolphin Anty, Multilogin e os demais, exporte um arquivo como acima.

## Cookies

Cole ou envie cookies ao criar ou editar um perfil. O DiceLogin lê os formatos de exportação mais comuns:

| Formato | Vem de |
|---|---|
| Lista JSON | Cookie-Editor, EditThisCookie, Puppeteer |
| JSON com `cookies` | Playwright storage state |
| Base64 JSON | Qualquer um dos JSON acima, escrito em base64 |
| `cookies.txt` | Formato Netscape, muitas ferramentas |

Os cookies são adicionados ao perfil na próxima vez que ele abrir. Até 3.000 cookies por perfil.

> Cookies são chaves de login. Só importe cookies de contas que são suas ou que você tem permissão para usar.

## Ver, editar e exportar cookies

Na lista de perfis, abra **⋯ → Cookies**. Você vê os cookies do perfil neste computador, agrupados por site. Você pode:

- alterar um valor ou a data de validade, excluir um cookie ou um site inteiro, ou adicionar um cookie
- **Exportá-los** como JSON (Cookie-Editor), Base64 JSON, `cookies.txt` (Netscape) ou Playwright storage state — ou **Copiar** o mesmo texto para colar em outro lugar. Busque um site antes (como `facebook.com`) para exportar ou copiar só os cookies dele: uma lista bem mais curta

Isso funciona com o perfil aberto ou fechado. Em perfis DiceFox, feche o perfil antes de salvar alterações. Toda exportação e cópia fica registrada no registro de atividades da sua equipe.

### Vários perfis de uma vez

Selecione perfis na lista e clique em **Cookies** na barra acima dela.

- **Exportar** salva um arquivo JSON com os cookies de cada perfil. Digite um site (como `facebook.com`) para pegar só os cookies dele.
- **Importar** recebe esse arquivo de volta, e cada perfil recebe de novo os próprios cookies. Ou cole qualquer lista de cookies (ou abra um arquivo JSON), e ela é adicionada a cada perfil selecionado. Os cookies que eles já têm ficam; um com o mesmo site, caminho e nome é substituído.

Um perfil com PIN pede o PIN. Perfis DiceFox precisam estar fechados para uma importação. Se um perfil não puder ser lido ou gravado, a janela diz qual e por quê, e os demais seguem normalmente.

## Dados da pasta de outro navegador

Você pode copiar a pasta de dados de um perfil de navegador existente para um perfil do DiceLogin. Feche o perfil antes e escolha a pasta de onde importar. O DiceLogin mostra o que copiou e o que deixou de fora.
