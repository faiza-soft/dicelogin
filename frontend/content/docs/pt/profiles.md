---
title: Perfis de navegador
description: O que um perfil mantém separado e as configurações que você pode mudar.
section: Básico
order: 2
---

Um perfil é um navegador separado. Ele tem os próprios cookies, armazenamento local, cache, histórico, sites salvos e extensões. Nada é compartilhado entre dois perfis.

## Motor do navegador

| Motor | Baseado em | Bom para |
|---|---|---|
| DiceCore | Chromium | A maioria dos sites; automação com a API local |
| DiceFox | Firefox | Quando você quer um navegador Firefox |

O motor é escolhido ao criar o perfil. O DiceCore é um motor Chromium e o DiceFox um motor Firefox. O DiceLogin baixa os dois sozinho e os mantém atualizados; cada perfil continua com os próprios dados, totalmente separados. Deixe a versão em **Automático** para sempre usar a mais nova, ou escolha uma versão fixa.

### Versões do navegador (motores DiceCore)

Um perfil em **Automático** usa o motor DiceCore mais novo do computador em que abre; se ainda não houver nenhum, o DiceLogin baixa primeiro o estável. Os motores são atualizados em segundo plano. Para usar o Chrome instalado no computador, ative *Usar o Chrome e o Firefox instalados neste computador* em **Configurações → Motores de navegador**. Para rodar uma versão exata, baixe-a em **Configurações → Motores de navegador** (compilações oficiais Chrome for Testing do Google) e escolha-a em *Versão* no perfil. O user-agent sempre mostra a versão que realmente roda, então os dois nunca discordam.

> Um perfil aberto uma vez com um Chrome mais novo não pode voltar a um mais antigo — o Chrome recusa versões antigas dos seus dados.

### O motor stealth do DiceFox {#dicefoxs-stealth-engine}

Um perfil DiceFox de Windows, macOS ou Linux em **Automático** abre no motor stealth do DiceFox. É um Firefox que define a impressão digital dentro do próprio navegador, não com scripts que um site poderia encontrar:

- o fuso horário, o local e o idioma que combinam com o proxy
- a tela, os núcleos de CPU, a placa de vídeo (com os detalhes WebGL que pertencem a ela), as fontes, as vozes, a lista de câmeras e microfones
- o endereço que o WebRTC mostra: o do proxy

Páginas, frames e workers veem os mesmos valores. O dispositivo vem de computadores reais, então suas partes combinam entre si, e o perfil o mantém sempre que abre. Ele só muda se você mudar o sistema, a CPU ou a tela do perfil.

O motor é o [Camoucat](https://github.com/daijro/camoucat), um Firefox de código aberto (MPL-2.0). Ele tem cerca de 1,3 GB porque traz as fontes dos três sistemas. É baixado na primeira vez que um perfil precisa dele; até estar pronto, os perfis abrem no DiceFox padrão. Perfis com versão fixa, e perfis Android e iOS, usam o DiceFox padrão. Para sempre usar o padrão, desative *Motor stealth do DiceFox* em **Configurações → Motores de navegador**.

## Dispositivo

*Dispositivo* define o que os sites podem ler sobre o hardware: tamanho da tela e proporção de pixels, núcleos de CPU, Do Not Track e se os sites podem pedir a câmera e o microfone. *Real* mantém os valores deste computador. O user-agent, `navigator.platform` e os Client Hints sempre concordam com o sistema operacional que você escolher. No DiceFox padrão a tela não pode mudar; *Só fontes padrão* esconde as fontes que você mesmo instalou. O motor stealth define os dois.

### Perfis Android e iOS

Os sites mostram a versão móvel a esses perfis. No DiceCore a página aparece como um celular no meio da janela, abaixo de uma barra com o tamanho dele, e as páginas recebem a tela, a proporção de pixels e o toque de um celular. Cliques do mouse funcionam como toques, e a roda do mouse continua rolando. *Real* significa o tamanho usual para aquele tipo de celular; escolha *Escolher* para outro tamanho. A janela abre grande o bastante para o celular inteiro; numa tela pequena a parte de baixo fica cortada. Esses perfis não têm ferramentas de desenvolvedor (F12).

Perfis abertos para automação (API local, API na nuvem) abrem numa janela estreita e alta; a página é desenhada maior ou menor para preenchê-la.

Para abrir um deles como janela comum, desative *Visualização móvel* em *Dispositivo*. Os sites continuam recebendo o user-agent do celular (e o toque, no DiceCore), mas a tela deste computador (ou o tamanho que você escolher), então muitos mostram a versão para desktop.

O DiceFox mostra o celular do mesmo jeito, com a barra do próprio Firefox acima, no DiceFox que o DiceLogin baixa (um Firefox que você mesmo escolheu recebe uma janela estreita). A proporção de pixels é um número inteiro (o 2,625 do Android vira 3), e as novas abas abrem em branco, porque a página Nova aba do Firefox foi feita para computador.

Continua sendo um navegador de desktop que se apresenta como celular, então sites cuidadosos podem perceber. No DiceFox, os sites ainda podem ver o tamanho da tela deste computador.

Confira qualquer perfil com a [verificação de impressão digital](/check) — abra-a dentro do perfil.

## Configurações

- **User agent** — o que o navegador informa sobre si. O DiceLogin preenche um adequado ao motor e à versão.
- **Fuso horário** — *Igual ao proxy* (o padrão) descobre onde o proxy está toda vez que o perfil abre e usa esse fuso. Ou use o deste computador, ou escolha um. O DiceFox padrão (Firefox) sempre usa o fuso do computador; o motor stealth segue esta configuração.
- **Localização** — o que os sites recebem quando pedem a sua localização: *Igual ao proxy*, *Bloquear* ou a deste computador. Os sites ainda precisam pedir a você primeiro.
- **Idioma** — o idioma principal do país do proxy, o idioma do computador ou um que você escolher, como `en-US` ou `de-DE`.
- **WebRTC** — escolha se o WebRTC pode revelar o seu IP real. *Proteger* é o padrão e o recomendado com proxy.
- **Proxy** — veja [Proxies](/docs/proxies).
- **Páginas iniciais e contas** — sites que abrem quando o perfil inicia.
- **Grupo, tags e nota** — para encontrar o perfil depois.

## Proteção (experimental)

Perfis novos do DiceCore começam com a **Proteção** ligada; você pode desligá-la. Perfis do DiceFox, modelos e perfis que você já tem continuam como estão, e perfis criados pela API só a têm quando você pede. Quando ativada:

- O **DiceCore** muda valores que os sites usam para reconhecer um computador:
  - desenhos (canvas; a mudança nas imagens WebGL começa desativada, porque alguns sites a percebem)
  - som processado (áudio)
  - tamanhos medidos de elementos
  - opcionalmente: o nome da placa de vídeo (uma comum para o sistema do perfil, com o WebGPU escondido para que os dois não discordem), a quantidade de memória, a bateria, o tipo de conexão, as vozes de fala e quantas câmeras e microfones um site vê antes de pedir.
- O **DiceFox** ativa, em vez disso, a proteção contra impressão digital do próprio Firefox.

Cada perfil recebe os próprios valores. Eles continuam iguais em cada visita, porque valores que mudam toda vez já são um sinal de alerta. Um perfil duplicado recebe novos valores próprios.

Essas mudanças são feitas com scripts de página, antes de qualquer código do site rodar, em cada aba, frame e worker. A maioria dos sites não vai perceber, mas sites cuidadosos podem. Deixe como estão os perfis que já funcionam bem.

## Personalizar

A parte **Personalizar** de um perfil configura o navegador como uma pessoa faria à mão. São configurações do próprio navegador, então os sites não veem nada fora do comum.

- **Favoritos.** Aparecem na barra de favoritos, opcionalmente em pastas. O DiceLogin os atualiza sempre que o perfil abre. Favoritos que você mesmo adiciona no navegador são mantidos. No DiceFox, favoritos que você adiciona dentro de uma pasta do DiceLogin são substituídos na próxima vez que o perfil abrir.
- **Ao abrir.** *Páginas iniciais* abre a página inicial do DiceLogin e as páginas do perfil. *Continuar de onde parei* reabre as abas da última vez.
- **Página inicial.** O DiceFox a usa no botão Início. No DiceCore ela abre como primeira página inicial, porque o Chrome trava a configuração do botão Início.
- **Cor.** Colore o navegador DiceCore e a página inicial, para você distinguir as janelas dos perfis.
- **Downloads.** Uma pasta de downloads para o perfil, e se deve perguntar onde salvar cada arquivo. A pasta é criada quando o perfil abre. Se a unidade dela não existir num computador, esse computador usa a pasta Downloads habitual.
- **Cookies de terceiros, notificações, pop-ups, salvar senhas, tradução.**

## Abrir e fechar

Escolha **Abrir** para iniciar um perfil e **Parar** (ou feche a janela dele) para encerrá-lo. Enquanto um perfil está aberto, ele fica bloqueado para você: os colegas veem que está em uso e não podem abri-lo ao mesmo tempo.

Ao lado de **Em execução**, a lista de perfis mostra quanto do computador o navegador do perfil usa: CPU (parcela do computador inteiro) e memória, do navegador e de todas as abas juntos. Se o computador tiver menos de 1,5 GB de memória livre quando você abrir outro perfil, o DiceLogin avisa.

Um perfil com ícone de cadeado tem PIN — veja [PIN do perfil](/docs/team#profile-pin).

## Perfil rápido

**Perfil rápido** (no topo da lista de perfis) abre um navegador temporário com um clique. Quando você o fecha, os cookies, o histórico e os sites salvos dele são apagados de vez: ele não vai para a Lixeira e nunca é salvo na nuvem. Os arquivos baixados ficam na sua pasta Downloads.

A seta ao lado do botão define o navegador, um proxy salvo e uma página inicial. O DiceLogin os lembra neste computador. Sem proxy, os sites veem o seu IP real. Um perfil rápido conta como um dos perfis do seu plano enquanto está aberto.

## Status e favoritos

- O **Status** diz em que ponto o perfil está: *Novo*, *Ativo*, *Aquecimento* ou *Banido*. Clique nele na lista para mudar, ou selecione vários perfis e escolha **Grupo, status e tags**. Filtre a lista por status no topo.
- A lista de status é sua: **Editar status…** no mesmo menu adiciona, renomeia, muda a cor ou exclui (dono e admins). Todos da equipe veem a mesma lista.
- **Favoritos** — clique na estrela ao lado do nome. Perfis com estrela vêm primeiro na lista, e a aba *Favoritos* mostra só eles. As suas estrelas são só suas; os colegas têm as deles.

## Vários perfis de uma vez

- **Duplicar** (⋯ → Duplicar) copia as configurações de um perfil para até 50 perfis novos. Cookies importados só são copiados se você marcar a caixa.
- **Modelos** — ⋯ → *Salvar como modelo*, ou *Salvar estas configurações como modelo* no formulário do perfil. Perfis novos podem *Começar de* um modelo. Modelos nunca guardam cookies nem senhas.
- **Criar vários** (no topo da lista de perfis) cria até 500 perfis a partir de um modelo, com nomes numerados como `Shop {n}`, e distribui um proxy para cada — da sua lista de Proxies ou de uma lista colada.
- **Editar configurações** (selecione perfis antes) muda proxy, fuso horário, localização, idioma, WebRTC, proteção extra, páginas iniciais, notas ou *Ao fechar* de todos eles. Tudo o que você deixar em *Manter como está* continua igual. Ligar ou desligar a proteção extra muda a impressão digital do perfil na próxima vez que ele abrir.

## Janelas e o sincronizador

Com perfis abertos, **Janelas** (no topo da lista de perfis) tem:

- **Organizar** — *Lado a lado* dá a cada janela aberta uma parte da tela em que a janela do DiceLogin está; *Empilhadas* coloca umas sobre as outras, cada uma um pouco mais abaixo.
- **Sincronizador** — escolha uma janela **principal** e as que a **seguem**, depois clique em **Iniciar**. Cliques, rolagem, digitação, teclas e endereços que você visita (digitados na barra de endereço, voltar e avançar) na janela principal são feitos nas outras, na aba que cada uma estiver mostrando. Organize as janelas lado a lado antes: um clique cai no mesmo ponto relativo de cada página, então as páginas devem ter aparência parecida. Pare-o no mesmo lugar; ele também para quando a janela principal fecha.

Os sites não conseguem ver o sincronizador: o que as janelas seguidoras recebem é entrada comum, e as páginas da janela principal não veem o que as escuta. Os dois funcionam com perfis DiceCore e DiceFox, e podem ser misturados: uma janela principal DiceCore pode conduzir janelas DiceFox e vice-versa. O DiceFox precisa do motor Firefox que o DiceLogin baixa; um Firefox que você mesmo escolheu em **Configurações → Motores de navegador** não pode ser organizado nem sincronizado.

## Quando o perfil fecha

*Privacidade → Ao fechar* pode limpar o cache, os cookies (sai dos sites) ou tudo sempre que o perfil fecha. Cookies importados são adicionados de novo na próxima vez que ele abrir.

## Espaço em disco

Cada perfil guarda no máximo cerca de 100 MB de arquivos de páginas (imagens, scripts); o navegador descarta sozinho os mais antigos. Para liberar mais, clique em **Limpar cache** no topo do aplicativo (mostra quanto há, em todas as páginas), ou selecione perfis na página Perfis e escolha **Limpar cache**. Só o cache é apagado: cookies, logins, histórico e os dados dos próprios sites permanecem. Perfis abertos não são alterados. Na próxima vez os sites carregam um pouco mais devagar, porque baixam seus arquivos de novo. O DiceLogin avisa quando a unidade tem menos de 5 GB livres.

## Excluir

Perfis excluídos vão para a **Lixeira**, onde você pode restaurá-los. Excluir da Lixeira remove o perfil de vez. Os dados do navegador dele no computador em que você o exclui também são apagados; um perfil que está só na Lixeira os mantém.
