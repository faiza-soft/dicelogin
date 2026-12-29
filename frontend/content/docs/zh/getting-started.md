---
title: 快速开始
description: 安装 DiceLogin、登录并打开你的第一个配置文件。
section: 基础
order: 1
---

## 安装

在[下载页面](/download)下载适合你电脑的安装程序——页面会自动为你选好。

**Windows**

1. 运行 `DiceLogin-Setup-….exe`。如果 Windows SmartScreen 显示警告，选择**更多信息 → 仍要运行**。
2. 安装完成后 DiceLogin 会自动打开。

**macOS**

1. 选择适合你 Mac 的文件：**Apple silicon**（M1 或更新）或 **Intel**。不确定？苹果菜单 →**关于本机**会显示芯片。
2. 打开 `.dmg`，把 **DiceLogin** 拖到**应用程序**。
3. 从“应用程序”打开 DiceLogin。首次打开时，如果 macOS 提示无法检查该应用，请打开**系统设置 → 隐私与安全性**并选择**仍要打开**。

**Linux**

- **AppImage**（任何发行版）：用 `chmod +x DiceLogin-*.AppImage` 让它可执行，然后运行。它会自动更新。
- **Debian / Ubuntu**：`sudo apt install ./DiceLogin-*-amd64.deb`，然后从应用列表中打开 DiceLogin。

你不需要安装浏览器。DiceLogin 会在配置文件第一次需要时自行下载引擎——DiceCore（Chromium）和 DiceFox（Firefox）——并在后台保持更新。你可以在**设置 → 浏览器引擎**中看到它们。

## 登录

用你的 DiceLogin 账号登录。还没有账号？选择**注册**，输入邮箱，再输入我们发给你的 6 位验证码。

> 每次登录都会在你的账号中显示为一台设备。你可以在**账号 → 设备**中退出不认识的设备。

## 创建第一个配置文件

1. 选择**新建配置文件**。
2. 起一个你能认出来的名字，比如对应的账号或客户。
3. 选择浏览器引擎——**DiceCore**（Chromium）或 **DiceFox**（Firefox）。
4. 如果使用代理，请添加代理。参见[代理](/docs/proxies)。
5. 保存，然后选择**打开**。

配置文件会在独立的浏览器窗口中打开。登录你需要的网站——下次打开这个配置文件时，你仍然是登录状态。

## 接下来

- 用[分组和标签](/docs/groups-and-tags)整理配置文件。
- 邀请团队：[团队和角色](/docs/team)。
- 用[本地 API](/docs/local-api) 实现自动化。
