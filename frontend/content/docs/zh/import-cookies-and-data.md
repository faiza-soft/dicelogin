---
title: 导入配置文件、Cookie 和浏览器数据
description: 从 AdsPower、Dolphin Anty、GoLogin 等工具迁移配置文件，并把已有的登录状态导入配置文件。
section: 基础
order: 4
---

## 来自其他工具的配置文件

要从 AdsPower、Dolphin Anty、GoLogin、Multilogin 或其他指纹浏览器迁移过来？先在那边把配置文件列表导出为 Excel（`.xlsx`）、CSV 或 TXT，然后在 DiceLogin 中进入**配置文件 → 导入 → 从 AdsPower、Dolphin Anty、GoLogin 或其他工具导入**。

第一行必须是列名。DiceLogin 能识别各工具常用的列名（`name`、`remark`、`group`、`proxy`、`proxy_host`、`proxy_port`、`domain_name`、`username`、`fakey`、`cookie`、`user_agent` 等等）。它会读取：

| 列 | 对应内容 |
|---|---|
| 名称、备注、分组、标签 | 配置文件的名称、备注、分组（不存在则创建）和标签 |
| 操作系统 / 系统、浏览器 | Windows、macOS、Linux、Android 或 iOS；DiceCore，或基于 Firefox 的配置文件使用 DiceFox |
| 代理（`socks5://user:pass@host:port`、`host:port:user:pass`），或代理类型 / 主机 / 端口 / 用户名 / 密码 | 配置文件的代理 |
| 账号网站、登录名、密码、2FA 密钥 | 一个保存的账号，网站作为启动页 |
| 启动页、Cookie、User-agent | 在配置文件中保持一致。下面任何 Cookie 格式都可以 |

导入前你能看到每一行，有问题的行（比如代理缺少端口）会被跳过并注明原因。文件中没有的内容——指纹、屏幕、字体——都使用 DiceLogin 自己的设置。每个文件最多 1,000 个配置文件。**模板**会保存一个包含所有列、可直接填写的 CSV。

旧版 Excel 文件（`.xls`）无法读取：请先另存为 `.xlsx` 或 CSV。

### 直接从 GoLogin 或 AdsPower 导入

这两个工具不需要文件：在同一个导入窗口中，在**或直接从应用导入**下选择工具并点击**加载**。配置文件会进入与文件相同的预览。

- **GoLogin**：粘贴 API 令牌（GoLogin → Settings → API）。会读取名称、备注、标签、文件夹、系统、user-agent 和代理。GoLogin 自带的代理无法带走。
- **AdsPower**：AdsPower 必须在此电脑上打开。只有当 AdsPower 的 Local API 要求时才需填写 API 密钥。会读取名称、备注、分组、代理以及保存的账号（网站、登录名、密码、2FA 密钥）。

勾选**同时导入 Cookie**，即可同时带上每个配置文件的 Cookie。AdsPower 每秒只提供一个配置文件的 Cookie，所以列表较长时需要一些时间。不会更改另一个工具中的任何内容，也不会保留令牌。对于 Dolphin Anty、Multilogin 等工具，请按上述方法导出文件。

## Cookie

创建或编辑配置文件时可以粘贴或上传 Cookie。DiceLogin 能读取常见的导出格式：

| 格式 | 来源 |
|---|---|
| JSON 列表 | Cookie-Editor、EditThisCookie、Puppeteer |
| 带 `cookies` 的 JSON | Playwright storage state |
| Base64 JSON | 上面任一 JSON，以 base64 编码 |
| `cookies.txt` | Netscape 格式，许多工具都支持 |

Cookie 会在配置文件下次打开时添加。每个配置文件最多 3,000 个 Cookie。

> Cookie 就是登录钥匙。只导入属于你或你被允许使用的账号的 Cookie。

## 查看、编辑和导出 Cookie

在配置文件列表中打开 **⋯ → Cookie**。你会看到该配置文件在此电脑上的 Cookie，按网站分组。你可以：

- 修改值或过期时间、删除单个 Cookie 或整个网站，或添加 Cookie
- 把它们**导出**为 JSON（Cookie-Editor）、Base64 JSON、`cookies.txt`（Netscape）或 Playwright storage state——或者**复制**同样的文本粘贴到别处。先搜索某个网站（如 `facebook.com`），就能只导出或复制它的 Cookie：列表会短得多

配置文件打开或关闭时都可以使用。对于 DiceFox 配置文件，保存更改前请先关闭配置文件。每次导出和复制都会记录到团队的审计日志中。

### 一次处理多个配置文件

在列表中选中配置文件，然后点击上方栏中的 **Cookie**。

- **导出**会保存一个包含每个配置文件 Cookie 的 JSON 文件。输入一个网站（如 `facebook.com`）即可只取该网站的 Cookie。
- **导入**可以把这个文件读回来，每个配置文件重新得到自己的 Cookie。也可以粘贴任意 Cookie 列表（或打开 JSON 文件），它会被添加到每个所选配置文件。它们已有的 Cookie 会保留；网站、路径和名称都相同的 Cookie 会被替换。

设有 PIN 码的配置文件会要求输入 PIN 码。导入时 DiceFox 配置文件必须处于关闭状态。如果某个配置文件无法读取或写入，窗口会说明是哪一个及原因，其余的照常进行。

## 来自其他浏览器文件夹的数据

你可以把现有浏览器配置文件的数据文件夹复制到 DiceLogin 配置文件中。先关闭配置文件，然后选择要导入的文件夹。DiceLogin 会显示复制了什么、跳过了什么。
