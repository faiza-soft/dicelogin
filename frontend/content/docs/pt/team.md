---
title: Equipe e funções
description: Convide pessoas e decida o que cada uma pode fazer.
section: Equipes
order: 6
---

Sua conta é a sua equipe. Convide pessoas por e-mail; elas entram com a própria conta DiceLogin e aceitam o convite.

## Funções

| Função | Pode |
|---|---|
| Owner | Tudo, inclusive o faturamento. É você. |
| Admin | Gerenciar todos os perfis, grupos, proxies, extensões e membros (exceto outros admins) |
| Manager | Criar, editar e abrir perfis nos seus grupos |
| Member | Abrir perfis nos seus grupos |

## Acesso aos grupos

Ao convidar um Manager ou Member, escolha os grupos que ele pode ver. Owner e Admins sempre veem tudo.

## Limite de perfis por membro

Para evitar que uma pessoa crie perfis demais, abra **Editar** em um Manager ou Admin na **Equipe** e defina o **Limite de perfis**. Assim ela só pode criar (ou copiar) essa quantidade de perfis na sua equipe. Perfis na lixeira não contam, e você, como Owner, nunca é limitado por isso. Deixe o campo vazio para não ter um limite próprio; o limite do seu plano continua valendo para a equipe inteira. A lista de membros mostra quantos perfis cada pessoa criou. Perfis restaurados da lixeira também contam: se isso fizer alguém passar do limite, aumente-o antes.

## O que um membro pode fazer

Na mesma janela **Editar**, **A pessoa pode** tem duas chaves para um Manager ou Admin:

- **Excluir perfis**: mover perfis para a lixeira e (para um Admin) esvaziá-la.
- **Exportar perfis e cookies**: exportar perfis para um arquivo, exportar ou copiar cookies e enviar perfis para outra conta DiceLogin.

As duas vêm ligadas para um membro novo. Desligue uma e os botões somem para ele, e o DiceLogin recusa a ação se ele tentar de outro jeito. Um Admin não pode dar a um Manager algo que ele mesmo não recebeu. As senhas de proxy não podem ser escondidas de um membro: o app precisa delas para abrir os perfis.

## Endereços IP permitidos

Para que os membros só trabalhem a partir do seu escritório ou VPN, adicione os endereços em **Equipe → Endereços IP permitidos**: um endereço (`203.0.113.7`) ou um intervalo (`203.0.113.0/24`) por linha. **Adicionar meu IP** adiciona o endereço em que você está agora. De qualquer outro lugar, os membros não conseguem abrir nem ver os perfis da equipe, e o app os leva de volta ao próprio espaço de trabalho com uma mensagem explicando o motivo. Deixe a lista vazia para permitir qualquer endereço.

Só o Owner pode alterar essa lista, e o Owner nunca é bloqueado por ela.

## Trabalhando em mais de uma equipe

Se você foi convidado para outras equipes, alterne entre elas com o seletor de equipes. Cada equipe tem seus próprios perfis, e sua função pode ser diferente em cada uma.

## Travas de perfil

Um perfil aberto fica travado para quem o abriu. Os outros veem quem está usando. Se um computador foi desligado sem fechar o DiceLogin, a trava se libera sozinha depois de cerca de um minuto e meio.

## PIN do perfil {#profile-pin}

Owners, Admins e Managers podem proteger um perfil com um PIN de 4 a 8 dígitos: na lista de perfis, abra o menu **⋯** do perfil e escolha **Proteger com PIN**. A partir daí, quem abrir o perfil, exportá-lo, duplicá-lo ou ler os cookies dele precisa digitar o PIN antes — em qualquer computador. Um PIN correto fica lembrado por 8 horas naquele app. Depois de 5 PINs errados, a pessoa precisa esperar 15 minutos.

Um Manager precisa do PIN atual para alterá-lo ou removê-lo. O **Owner** e os **Admins** da equipe podem alterar ou remover um PIN sem saber qual é, então um PIN esquecido nunca é um beco sem saída.

O PIN decide quem pode abrir um perfil. Ele não criptografa os dados do perfil.

## Uso

Owners e Admins veem **Conta → Uso**: quanto tempo os perfis ficaram abertos por dia, os perfis mais usados e quem os abriu, nos últimos 7, 30 ou 90 dias. **CSV** baixa todas as sessões (perfil, pessoa, computador, aberto, fechado, minutos).

## Registro de atividades

Owners e Admins podem ver quem criou, abriu, alterou ou excluiu o quê — e quando — na página **Registro de atividades**.
