---
title: 指纹参数与引擎更新
description: 网站能读取的每个值、DiceLogin 在每个引擎中设置了什么，以及引擎更新有多快。
section: 基础
order: 2.5
---

网站通过许多小数值的组合来识别浏览器：user-agent、屏幕、时区、显卡、绘制图像的方式。当这些值**彼此一致并与代理一致**时，配置文件看起来就像一台真实、独立的电脑。一个与其他值不匹配的编造值比真实值更糟，所以 DiceLogin 只在能保持整体一致时才更改某个值。

## 每个引擎设置了什么

**DiceCore** 是 Chromium。**DiceFox** 是 Firefox；在 Windows、macOS 和 Linux 上，设为*自动*的配置文件使用它的[隐身引擎](/docs/profiles#dicefoxs-stealth-engine)，在浏览器内部设置这些值。*标准 DiceFox* 用于固定版本和手机配置文件。

| 值 | DiceCore | DiceFox 隐身 | 标准 DiceFox |
|---|---|---|---|
| User-agent 和 `navigator.platform` | 配置文件的系统，真实引擎版本 | 相同 | 相同 |
| Client Hints（`Sec-CH-UA`、`userAgentData`） | 与 user-agent 一致，完整版本列表 | —（Firefox 没有） | — |
| 时区 | 代理的（或所选） | 代理的（或所选） | 本机的 |
| 语言和 `Accept-Language` | 代理所在国家（或所选） | 相同 | 相同 |
| 位置（地理定位） | 代理的、禁止，或本机的 | 相同 | 相同 |
| WebRTC 地址 | 只经过代理（*保护我的 IP*） | 代理的 | 只经过代理 |
| 屏幕和像素比 | 配置文件的（或真实的） | 来自真实设备 | 本机的 |
| CPU 核心数 | 配置文件的 | 配置文件的 | 只能调低 |
| 内存大小 | 开启保护时 | 来自真实设备 | Firefox 会隐藏 |
| 显卡（WebGL 厂商和渲染器） | 开启保护时：该系统常见的型号 | 来自真实设备，含其 WebGL 细节 | 真实 |
| Canvas、WebGL 图像、音频 | 开启保护时：小而稳定的变化 | Firefox 自身的处理 | 开启保护时：Firefox 的抗指纹 |
| 字体 | 真实 | 配置文件所选系统的字体 | *仅标准字体*会隐藏你安装的字体 |
| 语音合成声音 | 开启保护时：该系统常见的 | 来自真实设备 | 真实 |
| 摄像头和麦克风（网站请求之前） | 开启保护时：你选择的数量 | 来自真实设备 | 真实 |
| TLS / HTTP2 握手 | 真实 Chrome 的 | 真实 Firefox 的 | 真实 Firefox 的 |
| `navigator.webdriver` | `false` | `false` | `false` |

页面、框架和 Worker 看到的值都相同。为配置文件生成的值在每次访问时保持不变；复制出的配置文件会得到新的值。有一个例外：DiceFox 隐身引擎的 canvas 值会在每次打开配置文件时改变。

TLS 握手从不伪造：DiceCore *就是* Chrome，DiceFox *就是* Firefox，所以它们的网络指纹对 user-agent 中的版本来说是真实的。

## 引擎更新

旧的浏览器版本是网站最容易发现的特征之一，所以 DiceLogin 会自动让引擎保持最新：

- **DiceCore** 在 DiceLogin 启动后不久检查新的稳定版 Chrome，之后每 12 小时检查一次。它使用 Google 官方的 Chrome for Testing 构建，与每个 Chrome 稳定版同时发布，所以新版本通常当天就能到达你的电脑。你仍在使用的旧版本的安全更新也会下载。
- **DiceFox** 在本机用过之后也以同样方式更新，它的隐身引擎会跟随每个新的 [Camoucat](https://github.com/daijro/camoucat) 版本。
- 设为**自动**的配置文件在下次启动时使用最新引擎打开。固定版本的配置文件保持原版本。
- 30 天未使用的引擎会被删除，最新的除外。

下载新的主版本前，DiceLogin 会先询问；已有版本的修复会自动下载。在**设置 → 浏览器引擎**中，你可以选择完全自动更新，或不在后台更新。

## 测试结果

DiceLogin 的每次改动，以及每周一针对最新的 Chrome 和 Firefox，都会在 Windows、macOS 和 Linux 上运行真实的 DiceCore 和 DiceFox 浏览器，检查页面、Worker 和新 iframe 报告的内容：user-agent 和 Client Hints、平台、语言、屏幕、CPU 和内存、代理后的时区，以及 `navigator.webdriver` 已关闭。每次运行的结果连同日期和每项检查，都公开在 [DiceLogin 的 CI](https://github.com/faiza-soft/dicelogin/actions/workflows/ci.yml) 任务摘要中，测试本身位于 [`desktop/e2e/launcher.e2e.ts`](https://github.com/faiza-soft/dicelogin/blob/main/desktop/e2e/launcher.e2e.ts)。[每月指纹报告](/fingerprint-report)（英文）会汇总这些结果，并加入公开测试网站。

## 自己检查

在配置文件中打开[指纹检测](/check)，看看网站读到了什么。BrowserLeaks、CreepJS 和 Pixelscan 等公开测试也可以；请用同一个代理进行比较，因为时区、语言和 WebRTC 地址都取决于它。
