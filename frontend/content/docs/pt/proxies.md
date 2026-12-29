---
title: Proxies
description: Dê a cada perfil sua própria rota de rede.
section: Básico
order: 3
---

O DiceLogin funciona com os proxies que você já tem. Ele aceita **HTTP**, **HTTPS**, **SOCKS5**, **SOCKS4** e **SSH**, com ou sem usuário e senha (SOCKS4 não tem senha — só um user id).

## Definir um proxy em um perfil

Nas configurações do perfil, abra **Proxy**, escolha o tipo e informe host, porta e — se necessário — usuário e senha. Use **Verificar** para ver se o proxy responde e qual endereço IP os sites vão ver.

## Proxies salvos

A página **Proxies** guarda uma lista que você pode reutilizar:

- **Adicione** um proxy, ou **Importe** vários de uma vez colando uma lista.
- **Verifique** os proxies para ver quais funcionam. A verificação mostra o IP de saída, cidade e país, a rapidez da resposta, o provedor (ISP) e se o endereço parece residencial, móvel ou de datacenter. Ela também consulta listas de spam conhecidas (SpamCop, Barracuda, UCEPROTECT, PSBL, Spamhaus) sobre o IP e diz se ele é conhecido como proxy ou VPN — muitos sites desconfiam de um IP em lista de spam, então escolha outro para contas importantes.
- **Trocar IP**: se o seu provedor fornece um link de rotação, adicione-o ao proxy como *Link de troca de IP*. O botão de rotação o chama a partir do seu computador e verifica o proxy de novo para você ver o novo endereço.
- **Atribua** um proxy salvo a vários perfis de uma vez.

As listas coladas podem usar estes formatos, um proxy por linha:

```
host:port
host:port:username:password
username:password@host:port
socks5://username:password@host:port
socks4://host:port
ssh://username:password@host:22
```

## Proxies SSH

Qualquer servidor em que você consiga entrar por SSH funciona como proxy — uma VPS barata basta. Escolha **SSH** e informe o servidor, a porta (normalmente 22), o usuário e a senha. Para entrar com uma chave, cole a chave privada (todo o texto `-----BEGIN … PRIVATE KEY-----`) no campo de senha; chaves protegidas por frase secreta não são aceitas. O servidor precisa permitir encaminhamento TCP (`AllowTcpForwarding yes`, o padrão).

Quando o perfil abre, o DiceLogin mantém uma conexão SSH para ele e envia o tráfego do navegador por ela, como `ssh -D` faria. Se a conexão cair, o perfil fica sem internet em vez de passar a usar a sua.

## Proxies reserva

Nas configurações de **Rede** de um perfil, você pode adicionar até cinco proxies salvos como **reserva**. Quando o perfil abre, o DiceLogin verifica primeiro o proxy dele; se não responder, usa o primeiro reserva que responder e avisa qual foi. Se nenhum responder, o perfil não abre — ele nunca passa a usar a sua própria conexão.

## Com o perfil aberto

- **Dados usados** — a lista de perfis mostra quantos dados cada perfil aberto enviou e recebeu pelo proxy. Útil para proxies residenciais cobrados por tráfego.
- **Mudanças de IP** — a cada dois minutos o DiceLogin pergunta por onde o proxy está saindo. Se o endereço mudou (um proxy rotativo, ou o provedor reconectou), você recebe um aviso com um botão para fechar o perfil.

## Bom saber

- As senhas de proxy são guardadas criptografadas. O navegador nunca as vê — o DiceLogin se conecta ao proxy por ele.
- Um perfil sem proxy usa a sua conexão de internet normal.
- Com *Igual ao proxy*, o fuso horário, a localização e o idioma vêm de onde o proxy está. O DiceLogin consulta um serviço de localização pelo proxy quando o perfil abre; se não conseguir, você vê um aviso e, daquela vez, são usados os valores do computador.
- Mantenha o **WebRTC** em *Proteger* para que o WebRTC não mostre seu IP real ao lado do proxy.
- **DNS**: com um proxy, os nomes dos sites são resolvidos pelo proxy, não pelo seu computador. O DiceLogin também bloqueia consultas locais no navegador, para que um erro não revele quais sites você visita.
- **IPv6**: todo o tráfego das páginas passa pelo proxy, então seu próprio endereço IPv6 não é usado. Se o proxy só tem IPv4, os sites só veem IPv4.
