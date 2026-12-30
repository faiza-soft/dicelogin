---
title: Parâmetros de impressão digital e atualizações dos motores
description: Cada valor que um site pode ler, o que o DiceLogin define em cada motor e com que rapidez os motores são atualizados.
section: Básico
order: 2.5
---

Um site reconhece um navegador por muitos pequenos valores juntos: o user-agent, a tela, o fuso horário, a placa de vídeo, o jeito como ele desenha imagens. Um perfil parece um computador real e separado quando esses valores **concordam entre si e com o proxy**. Um valor inventado que não combina com o resto é pior que o real, então o DiceLogin só muda um valor quando consegue manter tudo coerente.

## O que cada motor define

O **DiceCore** é Chromium. O **DiceFox** é Firefox; no Windows, macOS e Linux, perfis em *Automático* usam o seu [motor stealth](/docs/profiles#dicefoxs-stealth-engine), que define os valores dentro do próprio navegador. O *DiceFox padrão* é o usado em versões fixas e perfis de celular.

| Valor | DiceCore | DiceFox stealth | DiceFox padrão |
|---|---|---|---|
| User-agent e `navigator.platform` | O sistema do perfil, versão real do motor | Igual | Igual |
| Client Hints (`Sec-CH-UA`, `userAgentData`) | Batem com o user-agent, lista completa de versões | — (o Firefox não tem) | — |
| Fuso horário | Do proxy (ou escolhido) | Do proxy (ou escolhido) | Deste computador |
| Idioma e `Accept-Language` | País do proxy (ou escolhido) | Igual | Igual |
| Localização (geolocalização) | Do proxy, bloqueada ou deste computador | Igual | Igual |
| Endereço WebRTC | Só pelo proxy (*Proteger meu IP*) | O do proxy | Só pelo proxy |
| Tela e proporção de pixels | Do perfil (ou reais) | De um dispositivo real | Deste computador |
| Núcleos de CPU | Do perfil | Do perfil | Só podem ser reduzidos |
| Quantidade de memória | Com Proteção | De um dispositivo real | O Firefox esconde |
| Placa de vídeo (fabricante e renderizador WebGL) | Com Proteção: uma comum para o sistema | De um dispositivo real, com seus detalhes WebGL | Real |
| Canvas, imagens WebGL, áudio | Com Proteção: pequenas mudanças estáveis | Tratamento próprio do Firefox | Com Proteção: a resistência do Firefox |
| Fontes | Reais | As fontes do sistema do perfil | *Só fontes padrão* esconde as fontes que você instalou |
| Vozes de fala | Com Proteção: as habituais do sistema | De um dispositivo real | Reais |
| Câmeras e microfones (antes de um site pedir) | Com Proteção: o número que você escolher | De um dispositivo real | Reais |
| Handshake TLS / HTTP2 | O do Chrome real | O do Firefox real | O do Firefox real |
| `navigator.webdriver` | `false` | `false` | `false` |

Páginas, frames e workers veem os mesmos valores. Os valores criados por perfil continuam iguais em cada visita; um perfil duplicado recebe novos. Uma exceção: o valor de canvas do motor stealth do DiceFox muda a cada vez que o perfil é aberto.

O handshake TLS nunca é falsificado: o DiceCore *é* o Chrome e o DiceFox *é* o Firefox, então a impressão digital de rede deles é a real para a versão do user-agent.

## Atualizações dos motores

Uma versão antiga de navegador é uma das coisas mais fáceis de um site notar, então o DiceLogin mantém seus motores atualizados sozinho:

- O **DiceCore** procura um novo Chrome estável logo depois que o DiceLogin inicia e depois a cada 12 horas. Ele usa as compilações oficiais Chrome for Testing do Google, que saem junto com cada versão estável do Chrome, então uma nova versão costuma chegar ao seu computador no mesmo dia. Atualizações de segurança de versões antigas que você ainda usa também são baixadas.
- O **DiceFox** é atualizado da mesma forma depois de ter sido usado no computador, e o seu motor stealth acompanha cada nova versão do [Camoucat](https://github.com/daijro/camoucat).
- Perfis em **Automático** abrem no motor mais novo na próxima vez que iniciarem. Perfis com versão fixa continuam nela.
- Motores sem uso há 30 dias são removidos, exceto o mais novo.

O DiceLogin pergunta antes de baixar uma nova versão principal; as correções da versão que você já tem são baixadas sozinhas. Em **Configurações → Motores de navegador** você pode escolher atualizações totalmente automáticas ou nenhuma em segundo plano.

## Resultados dos testes

A cada mudança no DiceLogin, e toda segunda-feira com os Chrome e Firefox mais novos, navegadores DiceCore e DiceFox reais rodam no Windows, macOS e Linux e verificam o que uma página, um Worker e um novo iframe informam: o user-agent e os Client Hints, a plataforma, os idiomas, a tela, a CPU e a memória, o fuso horário atrás de um proxy, e que `navigator.webdriver` está desligado. Os resultados de cada execução, com a data e cada verificação, são públicos nos resumos dos jobs do [CI do DiceLogin](https://github.com/faiza-soft/dicelogin/actions/workflows/ci.yml), e o próprio teste está em [`desktop/e2e/launcher.e2e.ts`](https://github.com/faiza-soft/dicelogin/blob/main/desktop/e2e/launcher.e2e.ts). O [relatório mensal de impressão digital](/fingerprint-report) (em inglês) os resume e inclui sites de teste públicos.

## Confira você mesmo

Abra a [verificação de impressão digital](/check) dentro de um perfil para ver o que os sites leem. Testes públicos como BrowserLeaks, CreepJS e Pixelscan também servem; compare-os com o mesmo proxy, porque o fuso horário, o idioma e o endereço WebRTC dependem dele.
