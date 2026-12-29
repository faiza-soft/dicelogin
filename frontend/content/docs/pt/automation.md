---
title: Execuções, fluxos, agendamentos e scripts
description: Deixe o DiceLogin abrir perfis e fazer os mesmos passos em muitos deles, agora ou num horário agendado.
section: Automação
order: 7
---

A página **Automação** do app para desktop faz trabalho em muitos perfis: abre-os por um tempo, roda um *fluxo* (passos que você monta sem código) ou roda o seu próprio *script*. Você pode iniciar uma execução agora ou criar um agendamento.

## Onde as tarefas rodam

Os navegadores sempre rodam nos seus computadores, não nos nossos servidores. Um computador só recebe tarefas quando **Executar tarefas neste computador** está ativado (página Automação ou Configurações → Automação) e o DiceLogin está aberto nele.

- **No máximo … perfis ao mesmo tempo** define quantos perfis esse computador trata juntos.
- Um computador com menos de 1,5 GB de memória livre não recebe novas tarefas até a memória liberar.
- Uma execução pode ser destinada a um computador ou a *qualquer computador da equipe que execute tarefas*.

## Executar em muitos perfis

Na página **Perfis**, selecione perfis e escolha **Executar…**:

- **Executar um fluxo** ou **Executar um script**: cada perfil abre, faz o trabalho e fecha, a menos que você desmarque *Fechar cada perfil ao terminar*.
- **Cookie Robot**: cada perfil visita uma lista de sites (veja abaixo).
- **Abrir os perfis**: eles ficam abertos ou fecham depois dos minutos que você escolher.
- **Fechar os perfis**.

Acompanhe o andamento em **Automação → Execuções**. Cada perfil mostra *concluído*, *falhou* com o motivo, *em execução*, *aguardando* ou *perdido*. Clique num perfil para ver o registro passo a passo e os valores que o fluxo leu. **Cancelar o resto** para os perfis que ainda não começaram; os que estão rodando param no próximo passo.

## Cookie Robot

O Cookie Robot dá ao perfil um pouco de navegação comum: cookies e histórico dos sites que você escolher. Selecione perfis, escolha **Cookie Robot** e digite os sites, um por linha (até 100). *Adicionar sites populares* preenche alguns conhecidos.

- Ele abre cada site, rola e lê por um tempo aleatório entre os dois que você definir, e pode abrir de 1 a 5 páginas em cada site.
- Ele só segue links do mesmo site. Não preenche nada, não aperta botões e evita links de sair, excluir, comprar ou baixar.
- Ele não responde a avisos de cookies ("Aceitar todos"), então alguns sites gravam menos cookies.
- Um site que não abre é pulado. O resultado mostra os sites visitados e os cookies antes e depois.

Funciona em perfis DiceCore e também em **Agendamentos**. O computador precisa do DiceLogin 0.2.0 ou mais novo para rodá-lo.

## Fluxos

Um fluxo é uma lista de passos:

| Passo | O que faz |
|---|---|
| Abrir página | vai para um endereço |
| Esperar elemento | espera até algo aparecer na página |
| Clicar | clica nele como um mouse, na posição dele |
| Digitar texto | clica no campo e digita, uma tecla por vez |
| Pressionar tecla | Enter, Tab, Escape, setas… |
| Rolar | rola a página, ou até um elemento |
| Esperar (aleatório) | pausa por um tempo aleatório entre dois valores |
| Captura de tela | salva uma imagem da página naquele computador |
| Ler texto | salva o texto de um elemento (ou um atributo) como valor |
| Se o elemento existir | roda uma lista de passos se ele estiver lá, outra se não |
| Repetir | roda passos várias vezes (`{{i}}` é 1, 2, 3…) |
| Parar | encerra o fluxo |

Os elementos são encontrados com seletores CSS, como `#login`, `button[type=submit]` ou `.price`. O texto pode usar variáveis:

- `{{profile.name}}` e `{{profile.id}}`
- valores que você passa para a execução, em linhas `name=value`
- valores que um passo **Ler texto** salvou antes no fluxo

**Grave em vez de digitar os passos:** no editor de fluxos, escolha um perfil DiceCore aberto e clique em **Gravar**. Use o navegador normalmente e depois clique em **Parar e adicionar passos**. Páginas abertas, cliques, digitação e Enter viram passos. Campos de senha são salvos como `{{password}}`, nunca o que você digitou; informe o valor real ao iniciar a execução.

Os fluxos rodam em perfis DiceCore (Chrome). Eles usam a entrada do próprio navegador, então as páginas veem cliques e teclas comuns. As capturas de tela ficam salvas na pasta do DiceLogin naquele computador.

Use fluxos só em sites e contas que você tem permissão para automatizar. Fluxos não resolvem CAPTCHAs.

## Agendamentos

**Automação → Agendamentos** abre perfis, ou roda um fluxo, script ou Cookie Robot, em horários definidos. Exemplos: todo dia útil às 09:00 e às 18:30, ou a cada 6 horas.

- Escolha perfis, ou todos os perfis de um grupo.
- Escolha o fuso horário e o computador que vai rodar.
- Se nesse horário o computador não estiver com o DiceLogin aberto e as tarefas ativadas, a execução é marcada como **perdida** após 30 minutos. Ela não roda atrasada.

## Scripts

Scripts são programas Node.js seus, por exemplo com Puppeteer ou Playwright. Eles ficam numa pasta em cada computador (**Automação → Scripts → Abrir a pasta de scripts**) e nunca são enviados, então um script só roda no computador onde você o colocou. `example.js` mostra o básico. Instale `puppeteer-core` nessa pasta com `npm install puppeteer-core`.

Um script recebe:

| | |
|---|---|
| `DICELOGIN_WS_ENDPOINT` | o endereço de automação do perfil aberto |
| `DICELOGIN_PROTOCOL` | `cdp` (DiceCore) ou `webDriverBiDi` (DiceFox) |
| `DICELOGIN_PROFILE` | `{ "id", "name" }` |
| `DICELOGIN_VARS` | os valores da execução |
| `DICELOGIN_OUTPUT_DIR` | uma pasta para os arquivos que ele gerar |

Imprima uma linha `DICELOGIN_RESULT {"orders": 3}` para mostrar um resultado na execução.

Por segurança, um script só pode ler e gravar a pasta de scripts, não pode iniciar outros programas e é parado no limite de tempo (10 minutos, a menos que a execução defina outro).

## Pela API

Com uma chave de API que tenha a permissão **launch**, `POST /api/v1/runs` inicia uma execução, e `/api/v1/flows` e `/api/v1/schedules` gerenciam fluxos e agendamentos (veja a [API na nuvem](/docs/api)). O webhook `run.finished` avisa quando todos os perfis de uma execução terminaram.
