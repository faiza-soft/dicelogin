---
title: Sincronização na nuvem e backups
description: Abra um perfil em qualquer computador da sua equipe e continue conectado.
section: Equipes
order: 6.5
---

Quando um perfil fecha, o DiceLogin salva os logins e os dados dos sites dele na nuvem. Quando alguém da sua equipe o abre em outro computador, essa cópia é baixada primeiro — então o perfil abre conectado, onde quer que abra.

## O que vai junto

| Incluído | Não incluído |
|---|---|
| Cookies (logins) | Cache (o navegador recria) |
| Local storage, session storage, IndexedDB | Senhas salvas dentro do navegador — use as **Contas** do perfil |
| Armazenamento das extensões | Downloads |
| Favoritos e histórico | |

## Privado desde o início

Tudo é **criptografado no seu computador** com a chave da sua equipe antes de ser enviado. Nossos servidores só guardam dados embaralhados.

## Como funciona

1. Você abre um perfil. Se a nuvem tiver uma cópia mais nova, o DiceLogin a baixa, verifica e coloca no lugar.
2. Você trabalha normalmente.
3. Você fecha o perfil. O DiceLogin salva de volta e então libera o perfil para seus colegas.

Se um salvamento não terminar (por exemplo, sem internet), o DiceLogin tenta de novo na próxima vez que o perfil abrir neste computador.

## Backups

Abra **⋯ → Backups na nuvem** para ver os salvamentos recentes (hora, computador, pessoa, tamanho).

- **Fazer backup agora** cria um backup que fica guardado até você excluí-lo.
- **Restaurar** torna uma cópia mais antiga a atual — o perfil abre com ela na próxima vez, em qualquer computador.
- Os salvamentos automáticos são mantidos conforme o seu plano; os mais antigos são removidos.

## Desativar

*Privacidade → Sincronização na nuvem → Só neste computador* mantém os dados de um perfil em um computador. Perfis configurados para apagar cookies ao fechar não são sincronizados.

## Armazenamento

Todo plano inclui armazenamento na nuvem para a equipe inteira, inclusive o plano Grátis (500 MB); ele aparece em **Backups na nuvem**, e a página de [Preços](/pricing) mostra quanto cada plano recebe. Durante a oferta de lançamento, toda conta recebe o armazenamento do maior plano.

## Movendo perfis entre contas

**Exportar** (selecione perfis, ou ⋯ → *Exportar para arquivo*) salva configurações, proxies e senhas das contas — e, se quiser, os cookies importados — em um arquivo `.dicelogin` protegido por senha. **Importar**, no topo da lista de perfis, os adiciona à equipe em que você está trabalhando.

## Histórico

**⋯ → Histórico** lista cada alteração nas configurações de um perfil. *Restaurar* traz as configurações anteriores de volta; cookies e dados de navegação ficam como estão.
