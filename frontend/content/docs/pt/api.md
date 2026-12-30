---
title: API na nuvem e webhooks
description: Gerencie perfis dos seus próprios servidores, abra-os nos seus computadores e seja avisado quando algo acontecer.
section: Automação
order: 9
---

A API na nuvem é para programas que rodam em qualquer lugar: o seu servidor, um job agendado, um fluxo do n8n ou do Zapier. Com ela você pode criar e alterar perfis, proxies e grupos, ler o uso e abrir ou fechar perfis em computadores que rodam o DiceLogin.

A [API local](/docs/local-api) roda só no computador em que o DiceLogin está aberto, e é ela que você usa para controlar o próprio navegador (Puppeteer, Playwright, Selenium).

A API está em todos os planos, inclusive no Free. Planos maiores podem fazer mais requisições por minuto.

## Início rápido

1. Crie uma chave em **Conta → API e webhooks** com as permissões `profiles:read` e `profiles:write`.
2. Crie 50 perfis, cada um com a própria impressão digital e um proxy da sua lista:

::: code-group

```bash [cURL]
curl https://api.dicelogin.com/api/v1/profiles/bulk-create \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "count": 50,
    "namePattern": "Shop {n}",
    "settings": { "tags": ["shop"] },
    "proxies": { "mode": "list", "list": "203.0.113.10:1080:user:pass\n203.0.113.11:1080:user:pass" }
  }'
```

```js [Node.js]
const res = await fetch("https://api.dicelogin.com/api/v1/profiles/bulk-create", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.DICELOGIN_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    count: 50,
    namePattern: "Shop {n}",
    settings: { tags: ["shop"] },
    proxies: { mode: "list", list: "203.0.113.10:1080:user:pass\n203.0.113.11:1080:user:pass" },
  }),
});
const { created, failed } = await res.json();
for (const p of created) console.log(p.id, p.name);
```

```python [Python]
import os, requests

r = requests.post(
    "https://api.dicelogin.com/api/v1/profiles/bulk-create",
    headers={"Authorization": f"Bearer {os.environ['DICELOGIN_KEY']}"},
    json={
        "count": 50,
        "namePattern": "Shop {n}",
        "settings": {"tags": ["shop"]},
        "proxies": {"mode": "list", "list": "203.0.113.10:1080:user:pass\n203.0.113.11:1080:user:pass"},
    },
)
r.raise_for_status()
for p in r.json()["created"]:
    print(p["id"], p["name"])
```

```php [PHP]
<?php
$ch = curl_init("https://api.dicelogin.com/api/v1/profiles/bulk-create");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("DICELOGIN_KEY"),
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "count" => 50,
        "namePattern" => "Shop {n}",
        "settings" => ["tags" => ["shop"]],
        "proxies" => ["mode" => "list", "list" => "203.0.113.10:1080:user:pass\n203.0.113.11:1080:user:pass"],
    ]),
]);
$result = json_decode(curl_exec($ch), true);
foreach ($result["created"] as $p) {
    echo $p["id"], " ", $p["name"], "\n";
}
```

:::

3. Liste-os com `GET /profiles`.

Escolha uma linguagem uma vez e todos os exemplos da página mudam para ela.

Para abrir os perfis e controlá-los com Puppeteer, Playwright ou Selenium, use a [API local](/docs/local-api) no computador em que o DiceLogin roda.

## Chaves de API

Em **Conta → API e webhooks**, o dono da equipe ou um admin cria uma chave e escolhe as permissões dela. A chave é mostrada uma vez. Envie-a em toda requisição:

```http
Authorization: Bearer dl_live_…
```

Uma chave funciona na sua equipe, com o acesso do dono, e só dentro das suas permissões:

| Permissão | Permite |
|---|---|
| `profiles:read` | listar perfis, ler um (com cookies e senhas), atividade, uso |
| `profiles:write` | criar, editar, duplicar, excluir perfis e modelos |
| `proxies:read` / `proxies:write` | proxies salvos (ler, verificar um proxy não salvo / adicionar, alterar, verificar, excluir) |
| `groups:read` / `groups:write` | grupos |
| `launch` | abrir e fechar perfis nos seus computadores; execuções, fluxos e agendamentos |
| `webhooks` | gerenciar webhooks |

Exclua uma chave e ela para de funcionar na hora. Toda mudança feita com uma chave aparece no registro de auditoria como `owner@example.com (API key "name")`.

**Limites:** Free 30, Pro 120, Business 300 requisições por minuto por chave; um plano Custom pode ter mais. `X-RateLimit-Limit` sempre mostra o seu. Toda resposta traz `X-RateLimit-Limit`, `X-RateLimit-Remaining` e `X-RateLimit-Reset`. Acima do limite você recebe `429` com `Retry-After`. Além disso, um endereço IP pode fazer 600 requisições por minuto no total (cabeçalhos `RateLimit-*`) — se um servidor usa várias chaves, é esse limite que conta.

## Endpoints

URL base: `https://api.dicelogin.com/api/v1`. A descrição completa, para Postman, Insomnia ou geradores de código, está em [`/api/v1/openapi.json`](https://api.dicelogin.com/api/v1/openapi.json).

| Método | Caminho | |
|---|---|---|
| GET | `/profiles` | todos os perfis (sem senhas nem cookies) |
| POST | `/profiles` | criar um perfil |
| GET | `/profiles/{id}` | um perfil com seus segredos |
| PATCH | `/profiles/{id}` | alterá-lo — só os campos que você enviar |
| DELETE | `/profiles/{id}` | mover para a lixeira |
| POST | `/profiles/{id}/clone` | duplicar |
| POST | `/profiles/bulk-create` | criar até 500 de uma vez, a partir de configurações ou de um modelo |
| POST | `/profiles/bulk-edit` | alterar algumas configurações de vários |
| POST | `/profiles/bulk-update` | mover vários para um grupo, definir o status, adicionar ou remover tags |
| POST | `/profiles/bulk-delete` | mover vários para a lixeira (`{ "ids": [...] }`) |
| GET | `/profiles/trash` | perfis na lixeira |
| POST | `/profiles/trash/restore` | trazer perfis de volta da lixeira (`{ "ids": [...] }`) — eles voltam a contar no limite do plano |
| POST | `/profiles/trash/purge` | excluir de vez: `{ "ids": [...] }`, ou `{ "all": true }` para esvaziar a lixeira. Não pode ser desfeito |
| GET | `/profiles/{id}/revisions` | versões anteriores das configurações de um perfil: quem mudou o quê, e quando |
| POST | `/profiles/{id}/revisions/{revisionId}/restore` | voltar a uma versão anterior (os cookies ficam como estão agora) |
| GET | `/profiles/tags` | todas as tags em uso |
| GET | `/profiles/{id}/activity` | aberturas, fechamentos e aberturas que falharam |
| POST | `/profiles/{id}/pin/verify` | desbloquear um perfil com PIN |
| GET, POST | `/templates` | modelos de perfil |
| POST | `/profiles/{id}/launch` | abri-lo num computador |
| POST | `/profiles/{id}/stop` | fechá-lo |
| GET | `/devices` | computadores em que você pode abrir perfis |
| GET, POST | `/groups` | grupos |
| GET, POST | `/statuses` | status de perfil (Novo, Ativo, …); crie um com `name` e `color` |
| PATCH, DELETE | `/statuses/{id}` | renomear, mudar a cor ou excluir um status (os perfis dele continuam) |
| PATCH, DELETE | `/groups/{id}` | renomear, mudar a cor ou excluir um grupo (os perfis dele continuam) |
| GET, POST | `/proxies` | proxies salvos |
| GET, PATCH | `/proxies/{id}` | um proxy salvo (com a senha) / alterá-lo — todo perfil que o usa acompanha |
| POST | `/proxies/{id}/assign` | usar um proxy salvo em até 500 perfis (`{ "profileIds": [...] }`) |
| POST | `/proxies/import` | salvar uma lista de proxies, um por linha |
| POST | `/proxies/bulk-delete` | excluir proxies salvos |
| POST | `/proxies/check` | verificar proxies salvos |
| POST | `/proxy/check-proxy` | verificar um proxy que não está salvo |
| GET | `/usage?days=30` | estatísticas de uso |
| GET, POST | `/webhooks` | webhooks |
| PATCH, DELETE | `/webhooks/{id}` | alterar (url, eventos, ativo) ou excluir |
| POST | `/webhooks/{id}/test` | enviar um ping de teste agora |
| GET | `/webhooks/{id}/deliveries` | as últimas 50 entregas |
| GET, POST | `/runs` | execuções: um fluxo, um script, Cookie Robot, abrir ou fechar em vários perfis ([Automação](/docs/automation)) |
| GET | `/runs/{id}` | uma execução com o resultado de cada perfil |
| POST | `/runs/{id}/cancel` | parar o que ainda não começou |
| GET, POST, PATCH, DELETE | `/flows` | fluxos |
| GET, POST, PUT, DELETE | `/schedules` | agendamentos |

## Criar perfis

Envie só o que você quer escolher — o resto é preenchido. `{ "name": "Shop 12" }` cria um perfil Windows 11 com DiceCore e um user agent compatível.

| Campo | Quando omitido |
|---|---|
| `os.type` | `windows` (ou `mac`, `linux`, `android`, `ios`) |
| `os.version` | a habitual daquele sistema (Windows 11, macOS 15 …) |
| `browser.type` | `chromium` (DiceCore); `firefox` é o DiceFox |
| `browser.version` | uma das 10 versões mais novas do DiceCore ou do DiceFox (a lista avança sozinha); omitido: uma das 3 mais novas |
| `userAgent` | montado para combinar com o sistema e o navegador |
| `proxy` | sem proxy |
| `groupId`, `tags`, `remark`, `tabs`, `cookie`, `fingerprint` | nenhum, ou os padrões do app |

::: code-group

```bash [cURL]
curl https://api.dicelogin.com/api/v1/profiles \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{
    "name": "Shop 12",
    "os": { "type": "windows" },
    "browser": { "type": "chromium" },
    "tags": ["shop"],
    "tabs": ["https://example.com"],
    "proxy": { "setting": "custom", "type": "socks5", "host": "203.0.113.10", "port": 1080, "username": "u", "password": "p" }
  }'
```

```js [Node.js]
const res = await fetch("https://api.dicelogin.com/api/v1/profiles", {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.DICELOGIN_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({
    name: "Shop 12",
    os: { type: "windows" },
    browser: { type: "chromium" },
    tags: ["shop"],
    tabs: ["https://example.com"],
    proxy: { setting: "custom", type: "socks5", host: "203.0.113.10", port: 1080, username: "u", password: "p" },
  }),
});
const { profile } = await res.json();
console.log(profile.id, profile.userAgent);
```

```python [Python]
import os, requests

r = requests.post(
    "https://api.dicelogin.com/api/v1/profiles",
    headers={"Authorization": f"Bearer {os.environ['DICELOGIN_KEY']}"},
    json={
        "name": "Shop 12",
        "os": {"type": "windows"},
        "browser": {"type": "chromium"},
        "tags": ["shop"],
        "tabs": ["https://example.com"],
        "proxy": {"setting": "custom", "type": "socks5", "host": "203.0.113.10", "port": 1080, "username": "u", "password": "p"},
    },
)
r.raise_for_status()
profile = r.json()["profile"]
print(profile["id"], profile["userAgent"])
```

```php [PHP]
<?php
$ch = curl_init("https://api.dicelogin.com/api/v1/profiles");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("DICELOGIN_KEY"),
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => json_encode([
        "name" => "Shop 12",
        "os" => ["type" => "windows"],
        "browser" => ["type" => "chromium"],
        "tags" => ["shop"],
        "tabs" => ["https://example.com"],
        "proxy" => ["setting" => "custom", "type" => "socks5", "host" => "203.0.113.10", "port" => 1080, "username" => "u", "password" => "p"],
    ]),
]);
$profile = json_decode(curl_exec($ch), true)["profile"];
echo $profile["id"], " ", $profile["userAgent"], "\n";
```

:::

**Vários de uma vez:** `POST /profiles/bulk-create` com `count` (1–500), `namePattern` (`{n}` vira 1, 2, 3 …), `settings` (os mesmos campos acima) ou um `templateId`, e `proxies`:

| `proxies.mode` | Cada perfil recebe |
|---|---|
| `none` | sem proxy |
| `base` | o proxy em `settings` |
| `saved` | os proxies salvos em `savedProxyIds`, em sequência |
| `list` | os proxies em `list`, em sequência — um por linha: `host:port`, `host:port:user:pass` ou `socks5://user:pass@host:port` |

Quando `settings` não tem `userAgent`, cada perfil novo recebe o seu. A resposta lista `created` e `failed` (com o motivo) e para no limite de perfis do plano.

## Alterar perfis

`PATCH /profiles/{id}` muda só os campos que você enviar; o resto continua como está. Envie `null` para limpar um campo (`"proxy": null` remove o proxy).

- `fingerprint` é alterado campo a campo: `{ "fingerprint": { "webrtc": "protect" } }` não mexe no fuso horário, no idioma nem no resto.
- `os`, `browser`, `proxy`, `tabs`, `tags` e `platforms` são substituídos por inteiro — envie a lista completa.
- Mude `os` ou `browser` sem um `userAgent` e o perfil recebe um user agent novo e compatível.

```bash
curl -X PATCH https://api.dicelogin.com/api/v1/profiles/$ID   -H "Authorization: Bearer $DICELOGIN_KEY"   -H "Content-Type: application/json"   -d '{ "remark": "Ready for checkout", "tags": ["shop", "paid"] }'
```

**Vários de uma vez:** `POST /profiles/bulk-edit` com `ids` (até 500) e qualquer um destes:

| Campo | Exemplo |
|---|---|
| `remark` | `{ "mode": "replace", "text": "…" }` ou `"mode": "append"` |
| `proxy` | `{ "mode": "none" }` ou `{ "mode": "saved", "savedProxyId": "…" }` |
| `fingerprint` | `{ "webrtc": "protect", "timezone": "proxy", "language": "proxy", "location": "proxy" }` — só os campos enviados |
| `tabs` | `{ "mode": "append", "urls": ["https://example.com"] }` ou `"mode": "replace"` |
| `protection` | `true` ou `false`: liga a proteção extra (somente perfis do DiceCore) ou desliga; as outras escolhas de proteção continuam |

**Grupo, status e tags de vários:** `POST /profiles/bulk-update` com `ids` e qualquer um de `groupId` (`null` os tira do grupo), `statusId` (de `GET /statuses`; `null` o limpa), `addTags`, `removeTags`.

**Perfis com PIN** respondem `423 PIN_REQUIRED`. Desbloqueie um com `POST /profiles/{id}/pin/verify { "pin": "1234" }` e envie o token devolvido como `X-Profile-Unlock` pelas próximas 8 horas.

## Abrir perfis nos seus computadores

O navegador roda num computador com o DiceLogin, nunca nos nossos servidores. Para deixar a API abrir perfis num computador, ative **Configurações → Automação → Permitir controle remoto** no app DiceLogin daquele computador. Enquanto o app estiver aberto e com login, ele aparece em `GET /devices`.

::: code-group

```bash [cURL]
curl -X POST https://api.dicelogin.com/api/v1/profiles/$ID/launch \
  -H "Authorization: Bearer $DICELOGIN_KEY" \
  -H "Content-Type: application/json" \
  -d '{ "device_id": "DEVICE_ID", "headless": false }'
```

```js [Node.js]
const res = await fetch(`https://api.dicelogin.com/api/v1/profiles/${profileId}/launch`, {
  method: "POST",
  headers: {
    Authorization: `Bearer ${process.env.DICELOGIN_KEY}`,
    "Content-Type": "application/json",
  },
  body: JSON.stringify({ device_id: "DEVICE_ID", headless: false }),
});
console.log(res.status); // 202: the command was sent
```

```python [Python]
import os, requests

r = requests.post(
    f"https://api.dicelogin.com/api/v1/profiles/{profile_id}/launch",
    headers={"Authorization": f"Bearer {os.environ['DICELOGIN_KEY']}"},
    json={"device_id": "DEVICE_ID", "headless": False},
)
print(r.status_code)  # 202: the command was sent
```

```php [PHP]
<?php
$ch = curl_init("https://api.dicelogin.com/api/v1/profiles/$profileId/launch");
curl_setopt_array($ch, [
    CURLOPT_POST => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_HTTPHEADER => [
        "Authorization: Bearer " . getenv("DICELOGIN_KEY"),
        "Content-Type: application/json",
    ],
    CURLOPT_POSTFIELDS => json_encode(["device_id" => "DEVICE_ID", "headless" => false]),
]);
curl_exec($ch);
echo curl_getinfo($ch, CURLINFO_HTTP_CODE), "\n"; // 202: the command was sent
```

:::

- Sem `device_id`, o DiceLogin escolhe o computador em que o perfil está aberto ou foi aberto por último. Se esse computador não estiver conectado e só houver um conectado, ele usa esse. Caso contrário, você recebe `409 CHOOSE_DEVICE` com a lista.
- A resposta é `202`: o comando foi enviado. Se o perfil abriu aparece na atividade dele e nos webhooks `profile.opened` ou `launch.failed`.
- A porta de automação fica naquele computador (`127.0.0.1`). Para controlar o navegador com um script, rode o script naquele computador com a [API local](/docs/local-api).

## Webhooks

Adicione um webhook em **Conta → API e webhooks** (ou `POST /webhooks`) com uma URL https e os eventos que você quer:

| Evento | Quando |
|---|---|
| `profile.created` / `profile.deleted` | um perfil é criado (também ao duplicar ou criar vários) ou movido para a lixeira |
| `profile.opened` / `profile.closed` | um perfil abre ou fecha em qualquer computador (`data.source`: app, local-api, remote) |
| `launch.failed` | um perfil não conseguiu abrir (`data.error`) |
| `proxy.ip_changed` | o proxy de um perfil aberto passou a usar outro IP |
| `snapshot.created` | um backup na nuvem de um perfil foi salvo |
| `invoice.paid` | uma fatura foi paga |
| `run.finished` | todos os perfis de uma execução terminaram, falharam ou foram cancelados (`data.counts`) |

Cada entrega é um `POST` com JSON:

```json
{
  "id": "evt_…",
  "event": "profile.opened",
  "createdAt": "2026-12-02T10:15:00.000Z",
  "workspaceId": "…",
  "data": { "profileId": "…", "profileName": "Shop 12", "source": "remote", "device": "OFFICE-PC", "by": "you@example.com" }
}
```

**Verifique a assinatura.** O cabeçalho `X-DiceLogin-Signature` tem a forma `t=1764670500,v1=5f2c…`. É um HMAC-SHA256 de `<t>.<raw body>`, com o segredo do webhook como chave:

::: code-group

```js [Node.js]
import crypto from "node:crypto";

function verify(rawBody, header, secret) {
  const { t, v1 } = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  if (Math.abs(Date.now() / 1000 - Number(t)) > 300) return false; // older than 5 minutes
  const expected = crypto.createHmac("sha256", secret).update(`${t}.${rawBody}`).digest("hex");
  return v1?.length === expected.length && crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(v1));
}
```

```python [Python]
import hashlib, hmac, time

def verify(raw_body: bytes, header: str, secret: str) -> bool:
    parts = dict(p.split("=", 1) for p in header.split(","))
    t, v1 = parts.get("t", "0"), parts.get("v1", "")
    if abs(time.time() - int(t)) > 300:  # older than 5 minutes
        return False
    expected = hmac.new(secret.encode(), f"{t}.".encode() + raw_body, hashlib.sha256).hexdigest()
    return hmac.compare_digest(expected, v1)
```

```php [PHP]
<?php
function verify(string $rawBody, string $header, string $secret): bool {
    parse_str(str_replace(",", "&", $header), $parts);
    $t = $parts["t"] ?? "0";
    $v1 = $parts["v1"] ?? "";
    if (abs(time() - (int) $t) > 300) return false; // older than 5 minutes
    $expected = hash_hmac("sha256", "$t.$rawBody", $secret);
    return hash_equals($expected, $v1);
}
```

:::

Verifique o corpo bruto exatamente como chegou — não um JSON que você interpretou e escreveu de novo.

Responda com qualquer `2xx` em até 10 segundos. Se não responder, o DiceLogin tenta de novo depois de 30 segundos e outra vez depois de 5 minutos. Um webhook que falha 20 vezes seguidas é desativado; reative-o quando o seu servidor estiver consertado. As últimas 50 entregas de cada webhook aparecem no portal.

## Erros

| Status | Código | Significado |
|---|---|---|
| 401 | `API_KEY_REQUIRED`, `INVALID_API_KEY`, `API_KEY_EXPIRED` | sem chave, chave errada, ou uma chave excluída ou expirada |
| 403 | `MISSING_SCOPE` | a chave não tem essa permissão |
| 402 | `PLAN_REQUIRED` | o plano não tem perfis — abrir um precisa de um plano que tenha |
| 403 | `PLAN_NO_API` | o plano da equipe não inclui a API |
| 403 | `PLAN_LIMIT_PROFILES` | o limite de perfis do plano foi atingido |
| 404 | `PROFILE_NOT_FOUND` | não existe esse perfil nesta equipe |
| 409 | `NO_DEVICE`, `CHOOSE_DEVICE`, `DEVICE_NOT_CONNECTED` | abertura remota: nenhum computador, ou diga qual |
| 423 | `PIN_REQUIRED` | o perfil tem PIN |
| 429 | `RATE_LIMITED` | vá mais devagar (veja `Retry-After`) |

`POST /proxy/check-proxy` sempre responde `200`: um proxy que não funciona dá `{ "success": false, "error": "…why…" }`.
