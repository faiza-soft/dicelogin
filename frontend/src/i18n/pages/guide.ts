import { SYSTEMS_SEO } from "@/content/compare";
import type { Locale } from "../config";

// The guide (/antidetect-browser) and the system pages (/antidetect-browser/[os])
// in every language. {name} is filled in.

type Point = { title: string; text: string };
type QA = { q: string; a: string };
type SystemItem = { title: string; intro: string; points: Point[]; faq: QA[] };

const en = {
  title: "What is an antidetect browser? How it works",
  description:
    "An antidetect browser runs many browser profiles, each with its own fingerprint, proxy and cookies, so your accounts stay apart. How it works, what it's for, and how to choose one.",
  breadcrumb: "Antidetect browser",
  eyebrow: "Guide",
  heroTitle: "What is an antidetect browser?",
  heroText:
    "A browser that runs many separate profiles. Each one looks to websites like a different computer — its own fingerprint, IP address and cookies — so your accounts stay apart.",
  download: "Download DiceLogin",
  testBrowser: "Test your browser",
  signalsTitle: "How sites tell visitors apart",
  signalsText:
    "Cookies are only the start. Sites also read dozens of details about your device and network. An antidetect browser gives every profile its own set, and keeps it the same every time.",
  signals: [
    { title: "Fingerprint", text: "User agent and Client Hints, screen, processor cores, languages, time zone, and — with extra protection — canvas, WebGL, audio and more." },
    { title: "Network", text: "Its own proxy, with the time zone, location and language set to match the proxy's country, and WebRTC kept from showing your real IP." },
    { title: "Storage", text: "Its own cookies, logins, history and extensions — nothing shared with your other profiles or your everyday browser." },
  ],
  agreeBefore:
    "The values have to agree with each other: a profile with a German proxy but a US time zone stands out more than one with no changes at all. DiceLogin sets them together, and its ",
  agreeLink: "fingerprint check",
  agreeAfter: " shows what a site sees.",
  usesTitle: "What people use it for",
  uses: [
    "Agencies and freelancers running the social media or ad accounts of many clients",
    "Online sellers with a store on several marketplaces",
    "Affiliate and growth teams testing offers in different regions",
    "QA and support teams checking how a site looks from other countries and devices",
    "Anyone who wants work and personal accounts kept fully apart",
  ],
  moreBefore: "More in ",
  moreLink: "use cases",
  moreAfter: ".",
  lookTitle: "What to look for in one",
  look: [
    { strong: "More than one engine.", text: " If every profile is Chromium, they share its quirks. DiceLogin has DiceCore (Chromium) and DiceFox (Firefox)." },
    { strong: "Fingerprints that agree.", text: " System, user agent, time zone and language set together, not at random." },
    { strong: "Team features.", text: " Roles, access by group, and profiles locked while someone uses them." },
    { strong: "Automation.", text: " An API and support for Puppeteer, Playwright or Selenium." },
  ],
  price: { strong: "A fair price per profile", before: " — see the ", link: "comparison", after: "." },
  systemsTitle: "DiceLogin on your system",
  readMore: "Read more",
  comparing: "Comparing products?",
  questions: "Questions",
  faq: [
    {
      q: "Is an antidetect browser legal?",
      a: "Yes — it's a browser with separate profiles. What matters is how it's used: follow the rules of the sites you use. DiceLogin must not be used for fraud, spam or to get around a ban (see our Acceptable Use Policy).",
    },
    {
      q: "Is it the same as incognito mode or a VPN?",
      a: "No. Incognito only forgets cookies when you close it, and a VPN only changes your IP. Sites can still recognise the same device from its fingerprint. An antidetect browser gives each profile its own fingerprint, IP and storage that stay the same every time you open it.",
    },
    {
      q: "Do I need proxies?",
      a: "To make each profile look like a different person on the network, yes — one proxy per profile. DiceLogin checks each proxy, shows its country, and sets the profile's time zone and language to match.",
    },
    {
      q: "Can my team use the same profiles?",
      a: "Yes. Invite people, give them access to groups of profiles, and they open them without ever seeing the passwords. A profile open on one computer is locked on the others.",
    },
  ] as QA[],
  systemEyebrow: "DiceLogin for {name}",
  downloadFor: "Download for {name}",
  allFeatures: "See all features",
  otherSystems: "Other systems",
  compare: "Compare",
  systems: Object.fromEntries(SYSTEMS_SEO.map((s) => [s.slug, { title: s.title, intro: s.intro, points: s.points, faq: s.faq }])) as Record<string, SystemItem>,
};

export type GuideWords = typeof en;

const ru: GuideWords = {
  title: "Что такое антидетект-браузер? Как он работает",
  description:
    "Антидетект-браузер запускает множество профилей браузера, у каждого свой отпечаток, прокси и cookie, — и ваши аккаунты не пересекаются. Как он работает, для чего нужен и как его выбрать.",
  breadcrumb: "Антидетект-браузер",
  eyebrow: "Руководство",
  heroTitle: "Что такое антидетект-браузер?",
  heroText:
    "Браузер, который запускает множество отдельных профилей. Для сайтов каждый выглядит как другой компьютер — со своим отпечатком, IP-адресом и cookie, — поэтому ваши аккаунты не пересекаются.",
  download: "Скачать DiceLogin",
  testBrowser: "Проверить свой браузер",
  signalsTitle: "Как сайты отличают посетителей",
  signalsText:
    "Cookie — это только начало. Сайты также считывают десятки параметров вашего устройства и сети. Антидетект-браузер даёт каждому профилю свой набор и сохраняет его неизменным при каждом запуске.",
  signals: [
    { title: "Отпечаток", text: "User agent и Client Hints, экран, ядра процессора, языки, часовой пояс, а с дополнительной защитой — canvas, WebGL, звук и многое другое." },
    { title: "Сеть", text: "Свой прокси; часовой пояс, местоположение и язык — под страну прокси, а WebRTC не показывает ваш настоящий IP." },
    { title: "Хранилище", text: "Свои cookie, входы, история и расширения — ничего общего с другими профилями или вашим обычным браузером." },
  ],
  agreeBefore:
    "Значения должны сочетаться: профиль с немецким прокси, но американским часовым поясом бросается в глаза сильнее, чем профиль вообще без изменений. DiceLogin задаёт их согласованно, а его ",
  agreeLink: "проверка отпечатка",
  agreeAfter: " показывает, что видит сайт.",
  usesTitle: "Для чего его используют",
  uses: [
    "Агентства и фрилансеры, ведущие соцсети или рекламные кабинеты многих клиентов",
    "Онлайн-продавцы с магазинами на нескольких маркетплейсах",
    "Арбитражные и growth-команды, тестирующие офферы в разных регионах",
    "QA и поддержка, проверяющие, как сайт выглядит из других стран и с других устройств",
    "Все, кто хочет полностью разделить рабочие и личные аккаунты",
  ],
  moreBefore: "Больше примеров — в разделе «",
  moreLink: "Сценарии",
  moreAfter: "».",
  lookTitle: "На что смотреть при выборе",
  look: [
    { strong: "Больше одного движка.", text: " Если все профили на Chromium, у них общие особенности. В DiceLogin есть DiceCore (Chromium) и DiceFox (Firefox)." },
    { strong: "Согласованные отпечатки.", text: " Система, user agent, часовой пояс и язык задаются вместе, а не случайно." },
    { strong: "Функции для команды.", text: " Роли, доступ по группам и блокировка профиля, пока им кто-то пользуется." },
    { strong: "Автоматизация.", text: " API и поддержка Puppeteer, Playwright или Selenium." },
  ],
  price: { strong: "Честная цена за профиль", before: " — см. ", link: "сравнение", after: "." },
  systemsTitle: "DiceLogin на вашей системе",
  readMore: "Подробнее",
  comparing: "Сравниваете продукты?",
  questions: "Вопросы",
  faq: [
    {
      q: "Законен ли антидетект-браузер?",
      a: "Да — это браузер с отдельными профилями. Важно, как его используют: соблюдайте правила сайтов, которыми пользуетесь. DiceLogin нельзя использовать для мошенничества, спама или обхода блокировок (см. наши Правила допустимого использования).",
    },
    {
      q: "Это то же самое, что режим инкогнито или VPN?",
      a: "Нет. Инкогнито лишь забывает cookie при закрытии, а VPN меняет только IP. Сайты всё равно могут узнать то же устройство по отпечатку. Антидетект-браузер даёт каждому профилю собственные отпечаток, IP и хранилище, которые не меняются при каждом открытии.",
    },
    {
      q: "Нужны ли прокси?",
      a: "Чтобы каждый профиль выглядел в сети как другой человек — да, по одному прокси на профиль. DiceLogin проверяет каждый прокси, показывает его страну и подстраивает часовой пояс и язык профиля.",
    },
    {
      q: "Может ли команда пользоваться одними и теми же профилями?",
      a: "Да. Пригласите людей, дайте им доступ к группам профилей — и они будут открывать их, не видя паролей. Профиль, открытый на одном компьютере, заблокирован на остальных.",
    },
  ],
  systemEyebrow: "DiceLogin для {name}",
  downloadFor: "Скачать для {name}",
  allFeatures: "Все возможности",
  otherSystems: "Другие системы",
  compare: "Сравнение",
  systems: {
    windows: {
      title: "Антидетект-браузер для Windows",
      intro:
        "DiceLogin работает на Windows 10 и 11. Каждый профиль открывается как отдельный браузер со своим отпечатком, прокси и cookie — и при необходимости может выглядеть как браузер на Mac, Linux или телефоне.",
      points: [
        { title: "Один установщик, без других браузеров", text: "Приложение само скачивает движки DiceCore (Chromium) и DiceFox (Firefox) и обновляет их." },
        { title: "Любая система на одном ПК", text: "Профиль может представляться как Windows, macOS, Linux, Android или iOS. DiceLogin предупредит, если выбор сайтам легко раскусить." },
        { title: "Автоматизация остаётся локальной", text: "Управляйте профилями из Puppeteer, Playwright или Selenium через Local API или собирайте сценарии без кода в приложении." },
      ],
      faq: [
        { q: "Какие версии Windows поддерживаются?", a: "Windows 10 и Windows 11, 64-бит." },
        { q: "Нужно ли устанавливать Chrome или Firefox?", a: "Нет. DiceLogin скачивает собственные движки при первом открытии профиля, которому они нужны." },
        {
          q: "Может ли профиль на Windows выглядеть как Mac?",
          a: "Да. Выберите для профиля macOS, и user agent с Client Hints подстроятся. Некоторые детали — например, видеокарта — всё равно берутся с вашего ПК, если их не скрывает дополнительная защита.",
        },
      ],
    },
    mac: {
      title: "Антидетект-браузер для Mac",
      intro:
        "DiceLogin — нативное приложение для Mac на Apple silicon (M1 и новее) и Intel, с macOS 12 Monterey или новее. Запускайте множество профилей рядом, у каждого — свой отпечаток, прокси и cookie.",
      points: [
        { title: "Создан для Apple silicon", text: "Отдельная загрузка для Mac на M-чипах — приложение работает нативно, без Rosetta." },
        { title: "Профили Chromium и Firefox", text: "Движки DiceCore и DiceFox скачиваются и обновляются приложением — больше ничего ставить не нужно." },
        { title: "Вся команда, любая система", text: "Делитесь профилями с коллегами на Windows или Linux. Облачная синхронизация переносит cookie и входы между компьютерами." },
      ],
      faq: [
        { q: "Работает ли DiceLogin на Mac с M1, M2, M3 и M4?", a: "Да — скачайте версию для Apple silicon. Для Mac на Intel есть своя загрузка." },
        { q: "Какие версии macOS поддерживаются?", a: "macOS 12 Monterey или новее." },
        { q: "Можно ли открыть на Mac профиль, созданный на Windows?", a: "Да. Профили хранятся в вашем аккаунте DiceLogin; с облачной синхронизацией их cookie и данные доступны на любом компьютере." },
      ],
    },
    linux: {
      title: "Антидетект-браузер для Linux",
      intro:
        "Не каждый антидетект-браузер работает на Linux. DiceLogin работает — как AppImage для любого дистрибутива или пакет .deb для Debian и Ubuntu — с теми же возможностями, что на Windows и Mac.",
      points: [
        { title: "AppImage или .deb", text: "AppImage работает на большинстве 64-битных дистрибутивов и обновляется сам; .deb ставится как любой пакет Ubuntu." },
        { title: "Серверы и автоматизация", text: "Запускайте профили без окна из скриптов через Local API или дайте облачному API открывать профили на Linux-машине." },
        { title: "Профили, не похожие на Linux", text: "Пользователей Linux на большинстве сайтов мало. Задайте профилю Windows или macOS, и DiceLogin подстроит user agent и Client Hints." },
      ],
      faq: [
        { q: "Какие дистрибутивы поддерживаются?", a: "64-битные Ubuntu 22.04, Debian 12, Fedora 39 или аналогичные. AppImage работает и на большинстве других." },
        { q: "Можно ли запускать профили без экрана?", a: "Да. Запускайте профили в headless-режиме через Local API — они сохраняют user agent, прокси и остальные настройки." },
        { q: "Чего-то не хватает в версии для Linux?", a: "Нет — приложение, движки и автоматизация одинаковы на всех трёх системах." },
      ],
    },
  },
};

const zh: GuideWords = {
  title: "什么是反检测浏览器？它如何工作",
  description: "反检测浏览器可运行多个浏览器配置文件，每个都有自己的指纹、代理和 Cookie，让你的账号彼此隔离。了解它的工作原理、用途以及如何挑选。",
  breadcrumb: "反检测浏览器",
  eyebrow: "指南",
  heroTitle: "什么是反检测浏览器？",
  heroText: "一种能运行多个独立配置文件的浏览器。在网站看来，每个配置文件都像一台不同的电脑——有自己的指纹、IP 地址和 Cookie——因此你的账号彼此隔离。",
  download: "下载 DiceLogin",
  testBrowser: "检测你的浏览器",
  signalsTitle: "网站如何区分访客",
  signalsText: "Cookie 只是开始。网站还会读取你设备和网络的几十项细节。反检测浏览器为每个配置文件提供一套独立的数值，并且每次打开都保持不变。",
  signals: [
    { title: "指纹", text: "用户代理和 Client Hints、屏幕、处理器核心数、语言、时区，以及（开启额外防护时）canvas、WebGL、音频等。" },
    { title: "网络", text: "独立的代理，时区、位置和语言与代理所在国家一致，并防止 WebRTC 暴露你的真实 IP。" },
    { title: "存储", text: "独立的 Cookie、登录状态、历史记录和扩展——与其他配置文件或你的日常浏览器完全不共享。" },
  ],
  agreeBefore: "这些数值必须彼此一致：使用德国代理却是美国时区的配置文件，比完全不做修改更显眼。DiceLogin 会一并设置它们，而它的",
  agreeLink: "指纹检测",
  agreeAfter: "会显示网站看到了什么。",
  usesTitle: "人们用它做什么",
  uses: [
    "为众多客户管理社交媒体或广告账号的代理机构和自由职业者",
    "在多个电商平台开店的在线卖家",
    "在不同地区测试优惠的联盟营销和增长团队",
    "检查网站在其他国家和设备上显示效果的 QA 与客服团队",
    "任何想把工作账号和个人账号彻底分开的人",
  ],
  moreBefore: "更多内容见",
  moreLink: "使用场景",
  moreAfter: "。",
  lookTitle: "挑选时要看什么",
  look: [
    { strong: "不止一种内核。", text: "如果所有配置文件都是 Chromium，它们就会有相同的特征。DiceLogin 提供 DiceCore（Chromium）和 DiceFox（Firefox）。" },
    { strong: "彼此一致的指纹。", text: "系统、用户代理、时区和语言一并设置，而不是随机生成。" },
    { strong: "团队功能。", text: "角色、按分组授权，以及有人使用时自动锁定配置文件。" },
    { strong: "自动化。", text: "提供 API，并支持 Puppeteer、Playwright 或 Selenium。" },
  ],
  price: { strong: "合理的单个配置文件价格", before: "——参见", link: "对比", after: "。" },
  systemsTitle: "你的系统上的 DiceLogin",
  readMore: "阅读更多",
  comparing: "正在比较产品？",
  questions: "常见问题",
  faq: [
    {
      q: "反检测浏览器合法吗？",
      a: "合法——它就是一个带有独立配置文件的浏览器。关键在于如何使用：请遵守你所使用网站的规则。DiceLogin 不得用于欺诈、垃圾信息或规避封禁（参见我们的《可接受使用政策》）。",
    },
    {
      q: "它和无痕模式或 VPN 一样吗？",
      a: "不一样。无痕模式只是在关闭时清除 Cookie，VPN 只更换你的 IP。网站仍能通过指纹认出同一台设备。反检测浏览器为每个配置文件提供独立的指纹、IP 和存储，并且每次打开都保持不变。",
    },
    {
      q: "我需要代理吗？",
      a: "要让每个配置文件在网络上看起来像不同的人，需要——每个配置文件一个代理。DiceLogin 会检测每个代理、显示其所在国家，并相应设置配置文件的时区和语言。",
    },
    {
      q: "我的团队能使用同样的配置文件吗？",
      a: "可以。邀请成员、给他们分配配置文件分组的访问权限，他们就能打开这些配置文件而看不到密码。在一台电脑上打开的配置文件会在其他电脑上被锁定。",
    },
  ],
  systemEyebrow: "{name} 版 DiceLogin",
  downloadFor: "下载 {name} 版",
  allFeatures: "查看全部功能",
  otherSystems: "其他系统",
  compare: "对比",
  systems: {
    windows: {
      title: "Windows 反检测浏览器",
      intro: "DiceLogin 可在 Windows 10 和 11 上运行。每个配置文件都作为独立浏览器打开，拥有自己的指纹、代理和 Cookie——需要时还能伪装成 Mac、Linux 或手机浏览器。",
      points: [
        { title: "一个安装包，无需其他浏览器", text: "应用会自行下载 DiceCore（Chromium）和 DiceFox（Firefox）内核并保持更新。" },
        { title: "一台电脑，任意系统", text: "配置文件可以显示为 Windows、macOS、Linux、Android 或 iOS。当某个选择容易被网站识破时，DiceLogin 会提醒你。" },
        { title: "自动化留在本地", text: "通过本地 API 用 Puppeteer、Playwright 或 Selenium 控制配置文件，或在应用中搭建无代码流程。" },
      ],
      faq: [
        { q: "支持哪些 Windows 版本？", a: "64 位的 Windows 10 和 Windows 11。" },
        { q: "需要安装 Chrome 或 Firefox 吗？", a: "不需要。首次打开需要某个内核的配置文件时，DiceLogin 会自行下载。" },
        { q: "Windows 上的配置文件能伪装成 Mac 吗？", a: "可以。为配置文件选择 macOS，其用户代理和 Client Hints 会随之调整。有些细节（比如显卡）仍来自你的电脑，除非开启额外防护将其遮盖。" },
      ],
    },
    mac: {
      title: "Mac 反检测浏览器",
      intro: "DiceLogin 是一款原生 Mac 应用，支持 Apple 芯片（M1 及更新）和 Intel，需 macOS 12 Monterey 或更高版本。并排运行多个浏览器配置文件，每个都有自己的指纹、代理和 Cookie。",
      points: [
        { title: "为 Apple 芯片打造", text: "M 系列 Mac 有单独的下载包，应用原生运行，无需 Rosetta。" },
        { title: "Chromium 和 Firefox 配置文件", text: "DiceCore 和 DiceFox 内核由应用下载并更新——无需安装其他任何东西。" },
        { title: "整个团队，任意系统", text: "与使用 Windows 或 Linux 的同事共享配置文件。云同步会在电脑之间同步 Cookie 和登录状态。" },
      ],
      faq: [
        { q: "DiceLogin 支持 M1、M2、M3 和 M4 Mac 吗？", a: "支持——请下载 Apple 芯片版本。Intel Mac 有单独的下载包。" },
        { q: "支持哪些 macOS 版本？", a: "macOS 12 Monterey 或更高版本。" },
        { q: "能在 Mac 上打开在 Windows 上创建的配置文件吗？", a: "可以。配置文件保存在你的 DiceLogin 账号中；开启云同步后，它们的 Cookie 和数据会跟随到任何电脑。" },
      ],
    },
    linux: {
      title: "Linux 反检测浏览器",
      intro: "并不是每款反检测浏览器都支持 Linux。DiceLogin 支持——提供适用于任何发行版的 AppImage，以及适用于 Debian 和 Ubuntu 的 .deb 包——功能与 Windows 和 Mac 版完全相同。",
      points: [
        { title: "AppImage 或 .deb", text: "AppImage 可在大多数 64 位发行版上运行并自动更新；.deb 像普通 Ubuntu 软件包一样安装。" },
        { title: "服务器和自动化", text: "通过本地 API 从脚本以无界面方式运行配置文件，或让云端 API 在 Linux 机器上打开配置文件。" },
        { title: "不像 Linux 的配置文件", text: "大多数网站的 Linux 用户很少。为配置文件选择 Windows 或 macOS，DiceLogin 会相应调整用户代理和 Client Hints。" },
      ],
      faq: [
        { q: "支持哪些发行版？", a: "64 位的 Ubuntu 22.04、Debian 12、Fedora 39 或类似版本。AppImage 也能在大多数其他发行版上运行。" },
        { q: "能在没有屏幕的情况下运行配置文件吗？", a: "可以。通过本地 API 以无界面（headless）方式启动配置文件——它们会保留用户代理、代理和其他设置。" },
        { q: "Linux 版缺少什么功能吗？", a: "没有——应用、内核和自动化在三个系统上完全相同。" },
      ],
    },
  },
};

const vi: GuideWords = {
  title: "Trình duyệt antidetect là gì? Cách hoạt động",
  description:
    "Trình duyệt antidetect chạy nhiều hồ sơ trình duyệt, mỗi hồ sơ có vân tay, proxy và cookie riêng, để các tài khoản của bạn luôn tách biệt. Cách hoạt động, dùng để làm gì và cách chọn.",
  breadcrumb: "Trình duyệt antidetect",
  eyebrow: "Hướng dẫn",
  heroTitle: "Trình duyệt antidetect là gì?",
  heroText:
    "Một trình duyệt chạy nhiều hồ sơ riêng biệt. Với các trang web, mỗi hồ sơ trông như một máy tính khác — có vân tay, địa chỉ IP và cookie riêng — nên các tài khoản của bạn luôn tách biệt.",
  download: "Tải DiceLogin",
  testBrowser: "Kiểm tra trình duyệt của bạn",
  signalsTitle: "Cách trang web phân biệt người truy cập",
  signalsText:
    "Cookie chỉ là khởi đầu. Trang web còn đọc hàng chục chi tiết về thiết bị và mạng của bạn. Trình duyệt antidetect cho mỗi hồ sơ một bộ giá trị riêng và giữ nguyên mỗi lần mở.",
  signals: [
    { title: "Vân tay", text: "User agent và Client Hints, màn hình, số nhân CPU, ngôn ngữ, múi giờ, và — khi bật bảo vệ bổ sung — canvas, WebGL, âm thanh và hơn nữa." },
    { title: "Mạng", text: "Proxy riêng, với múi giờ, vị trí và ngôn ngữ khớp với quốc gia của proxy, và WebRTC không để lộ IP thật của bạn." },
    { title: "Lưu trữ", text: "Cookie, đăng nhập, lịch sử và tiện ích riêng — không chia sẻ gì với các hồ sơ khác hay trình duyệt hằng ngày của bạn." },
  ],
  agreeBefore:
    "Các giá trị phải khớp với nhau: một hồ sơ có proxy Đức nhưng múi giờ Mỹ còn nổi bật hơn một hồ sơ không thay đổi gì. DiceLogin đặt chúng cùng lúc, và ",
  agreeLink: "công cụ kiểm tra vân tay",
  agreeAfter: " của nó cho thấy trang web nhìn thấy gì.",
  usesTitle: "Mọi người dùng nó để làm gì",
  uses: [
    "Agency và freelancer quản lý tài khoản mạng xã hội hoặc quảng cáo của nhiều khách hàng",
    "Người bán online có cửa hàng trên nhiều sàn",
    "Đội affiliate và growth thử nghiệm ưu đãi ở nhiều khu vực",
    "Đội QA và hỗ trợ kiểm tra trang web hiển thị thế nào từ quốc gia và thiết bị khác",
    "Bất kỳ ai muốn tách hoàn toàn tài khoản công việc và cá nhân",
  ],
  moreBefore: "Xem thêm trong ",
  moreLink: "trường hợp sử dụng",
  moreAfter: ".",
  lookTitle: "Nên chú ý gì khi chọn",
  look: [
    { strong: "Nhiều hơn một lõi.", text: " Nếu mọi hồ sơ đều là Chromium, chúng có chung đặc điểm. DiceLogin có DiceCore (Chromium) và DiceFox (Firefox)." },
    { strong: "Vân tay nhất quán.", text: " Hệ điều hành, user agent, múi giờ và ngôn ngữ được đặt cùng nhau, không ngẫu nhiên." },
    { strong: "Tính năng nhóm.", text: " Vai trò, quyền theo nhóm và khóa hồ sơ khi có người đang dùng." },
    { strong: "Tự động hóa.", text: " Có API và hỗ trợ Puppeteer, Playwright hoặc Selenium." },
  ],
  price: { strong: "Giá hợp lý cho mỗi hồ sơ", before: " — xem ", link: "so sánh", after: "." },
  systemsTitle: "DiceLogin trên hệ điều hành của bạn",
  readMore: "Đọc thêm",
  comparing: "Đang so sánh sản phẩm?",
  questions: "Câu hỏi",
  faq: [
    {
      q: "Trình duyệt antidetect có hợp pháp không?",
      a: "Có — đó là một trình duyệt với các hồ sơ riêng biệt. Điều quan trọng là cách dùng: hãy tuân thủ quy định của các trang bạn dùng. Không được dùng DiceLogin để lừa đảo, spam hay lách lệnh cấm (xem Chính sách sử dụng chấp nhận được của chúng tôi).",
    },
    {
      q: "Nó có giống chế độ ẩn danh hay VPN không?",
      a: "Không. Ẩn danh chỉ xóa cookie khi bạn đóng, còn VPN chỉ đổi IP. Trang web vẫn nhận ra cùng một thiết bị qua vân tay. Trình duyệt antidetect cho mỗi hồ sơ vân tay, IP và bộ nhớ riêng, giữ nguyên mỗi lần bạn mở.",
    },
    {
      q: "Tôi có cần proxy không?",
      a: "Để mỗi hồ sơ trông như một người khác trên mạng thì có — mỗi hồ sơ một proxy. DiceLogin kiểm tra từng proxy, hiển thị quốc gia và đặt múi giờ, ngôn ngữ của hồ sơ cho khớp.",
    },
    {
      q: "Nhóm của tôi có dùng chung hồ sơ được không?",
      a: "Được. Mời thành viên, cấp quyền vào các nhóm hồ sơ, và họ mở hồ sơ mà không bao giờ thấy mật khẩu. Hồ sơ đang mở trên một máy sẽ bị khóa trên các máy khác.",
    },
  ],
  systemEyebrow: "DiceLogin cho {name}",
  downloadFor: "Tải cho {name}",
  allFeatures: "Xem mọi tính năng",
  otherSystems: "Hệ điều hành khác",
  compare: "So sánh",
  systems: {
    windows: {
      title: "Trình duyệt antidetect cho Windows",
      intro:
        "DiceLogin chạy trên Windows 10 và 11. Mỗi hồ sơ mở như một trình duyệt riêng, với vân tay, proxy và cookie riêng — và có thể trông như trình duyệt trên Mac, Linux hoặc điện thoại nếu bạn cần.",
      points: [
        { title: "Một bộ cài, không cần trình duyệt khác", text: "Ứng dụng tự tải lõi DiceCore (Chromium) và DiceFox (Firefox) và luôn cập nhật chúng." },
        { title: "Mọi hệ điều hành trên một PC", text: "Hồ sơ có thể hiện là Windows, macOS, Linux, Android hoặc iOS. DiceLogin cảnh báo khi lựa chọn dễ bị trang web phát hiện." },
        { title: "Tự động hóa ngay trên máy", text: "Điều khiển hồ sơ bằng Puppeteer, Playwright hoặc Selenium qua Local API, hoặc dựng luồng không cần code trong ứng dụng." },
      ],
      faq: [
        { q: "Hỗ trợ những phiên bản Windows nào?", a: "Windows 10 và Windows 11, 64-bit." },
        { q: "Có cần cài Chrome hoặc Firefox không?", a: "Không. DiceLogin tự tải lõi trình duyệt lần đầu bạn mở một hồ sơ cần đến nó." },
        {
          q: "Hồ sơ trên Windows có thể trông như Mac không?",
          a: "Có. Chọn macOS cho hồ sơ, user agent và Client Hints sẽ khớp theo. Một số chi tiết — như card đồ họa — vẫn lấy từ PC của bạn trừ khi bảo vệ bổ sung che chúng đi.",
        },
      ],
    },
    mac: {
      title: "Trình duyệt antidetect cho Mac",
      intro:
        "DiceLogin là ứng dụng gốc cho Mac chip Apple silicon (M1 trở lên) và Intel, trên macOS 12 Monterey trở lên. Chạy nhiều hồ sơ cạnh nhau, mỗi hồ sơ có vân tay, proxy và cookie riêng.",
      points: [
        { title: "Xây dựng cho Apple silicon", text: "Bản tải riêng cho Mac chip M, để ứng dụng chạy gốc, không cần Rosetta." },
        { title: "Hồ sơ Chromium và Firefox", text: "Lõi DiceCore và DiceFox do ứng dụng tải và cập nhật — không cần cài thêm gì." },
        { title: "Cả nhóm, mọi hệ điều hành", text: "Chia sẻ hồ sơ với người dùng Windows hoặc Linux. Đồng bộ đám mây mang cookie và đăng nhập giữa các máy." },
      ],
      faq: [
        { q: "DiceLogin có chạy trên Mac M1, M2, M3 và M4 không?", a: "Có — hãy tải bản Apple silicon. Mac Intel có bản tải riêng." },
        { q: "Hỗ trợ những phiên bản macOS nào?", a: "macOS 12 Monterey trở lên." },
        { q: "Tôi có mở được trên Mac hồ sơ tạo trên Windows không?", a: "Được. Hồ sơ nằm trong tài khoản DiceLogin của bạn; khi bật đồng bộ đám mây, cookie và dữ liệu đi theo chúng sang bất kỳ máy nào." },
      ],
    },
    linux: {
      title: "Trình duyệt antidetect cho Linux",
      intro:
        "Không phải trình duyệt antidetect nào cũng chạy trên Linux. DiceLogin thì có — dưới dạng AppImage cho mọi bản phân phối, hoặc gói .deb cho Debian và Ubuntu — với đầy đủ tính năng như trên Windows và Mac.",
      points: [
        { title: "AppImage hoặc .deb", text: "AppImage chạy trên hầu hết bản phân phối 64-bit và tự cập nhật; .deb cài như mọi gói Ubuntu." },
        { title: "Máy chủ và tự động hóa", text: "Chạy hồ sơ không giao diện từ script với Local API, hoặc để cloud API mở hồ sơ trên máy Linux." },
        { title: "Hồ sơ không trông như Linux", text: "Hầu hết trang web có ít người dùng Linux. Đặt Windows hoặc macOS cho hồ sơ và DiceLogin khớp user agent và Client Hints." },
      ],
      faq: [
        { q: "Hỗ trợ những bản phân phối nào?", a: "Ubuntu 22.04, Debian 12, Fedora 39 64-bit hoặc tương tự. AppImage chạy được trên hầu hết các bản khác." },
        { q: "Có chạy hồ sơ không cần màn hình được không?", a: "Được. Mở hồ sơ ở chế độ headless qua Local API — chúng giữ user agent, proxy và các cài đặt khác." },
        { q: "Bản Linux có thiếu gì không?", a: "Không — ứng dụng, lõi trình duyệt và tự động hóa giống nhau trên cả ba hệ điều hành." },
      ],
    },
  },
};

const pt: GuideWords = {
  title: "O que é um navegador antidetect? Como funciona",
  description:
    "Um navegador antidetect roda muitos perfis de navegador, cada um com sua impressão digital, proxy e cookies, para que suas contas fiquem separadas. Como funciona, para que serve e como escolher um.",
  breadcrumb: "Navegador antidetect",
  eyebrow: "Guia",
  heroTitle: "O que é um navegador antidetect?",
  heroText:
    "Um navegador que roda muitos perfis separados. Para os sites, cada um parece um computador diferente — com sua impressão digital, endereço IP e cookies — então suas contas ficam separadas.",
  download: "Baixar o DiceLogin",
  testBrowser: "Teste seu navegador",
  signalsTitle: "Como os sites diferenciam visitantes",
  signalsText:
    "Cookies são só o começo. Os sites também leem dezenas de detalhes do seu dispositivo e da sua rede. Um navegador antidetect dá a cada perfil o próprio conjunto e o mantém igual sempre.",
  signals: [
    { title: "Impressão digital", text: "User agent e Client Hints, tela, núcleos do processador, idiomas, fuso horário e — com proteção extra — canvas, WebGL, áudio e mais." },
    { title: "Rede", text: "Proxy próprio, com fuso horário, localização e idioma de acordo com o país do proxy, e o WebRTC sem mostrar seu IP real." },
    { title: "Armazenamento", text: "Cookies, logins, histórico e extensões próprios — nada compartilhado com seus outros perfis ou seu navegador do dia a dia." },
  ],
  agreeBefore:
    "Os valores precisam combinar entre si: um perfil com proxy alemão mas fuso horário dos EUA chama mais atenção do que um sem nenhuma mudança. O DiceLogin os define juntos, e a sua ",
  agreeLink: "verificação de impressão digital",
  agreeAfter: " mostra o que um site vê.",
  usesTitle: "Para que as pessoas usam",
  uses: [
    "Agências e freelancers que cuidam das redes sociais ou contas de anúncios de muitos clientes",
    "Vendedores online com loja em vários marketplaces",
    "Equipes de afiliados e growth testando ofertas em regiões diferentes",
    "Equipes de QA e suporte vendo como um site aparece em outros países e dispositivos",
    "Quem quer manter contas de trabalho e pessoais totalmente separadas",
  ],
  moreBefore: "Mais em ",
  moreLink: "casos de uso",
  moreAfter: ".",
  lookTitle: "O que procurar em um",
  look: [
    { strong: "Mais de um motor.", text: " Se todos os perfis são Chromium, eles compartilham suas peculiaridades. O DiceLogin tem DiceCore (Chromium) e DiceFox (Firefox)." },
    { strong: "Impressões digitais coerentes.", text: " Sistema, user agent, fuso horário e idioma definidos juntos, não ao acaso." },
    { strong: "Recursos de equipe.", text: " Funções, acesso por grupo e perfis bloqueados enquanto alguém os usa." },
    { strong: "Automação.", text: " Uma API e suporte a Puppeteer, Playwright ou Selenium." },
  ],
  price: { strong: "Um preço justo por perfil", before: " — veja a ", link: "comparação", after: "." },
  systemsTitle: "O DiceLogin no seu sistema",
  readMore: "Leia mais",
  comparing: "Comparando produtos?",
  questions: "Perguntas",
  faq: [
    {
      q: "Um navegador antidetect é legal?",
      a: "Sim — é um navegador com perfis separados. O que importa é como ele é usado: siga as regras dos sites que você usa. O DiceLogin não pode ser usado para fraude, spam ou para contornar um banimento (veja nossa Política de Uso Aceitável).",
    },
    {
      q: "É o mesmo que o modo anônimo ou uma VPN?",
      a: "Não. O modo anônimo só esquece os cookies ao fechar, e uma VPN só muda seu IP. Os sites ainda conseguem reconhecer o mesmo dispositivo pela impressão digital. Um navegador antidetect dá a cada perfil impressão digital, IP e armazenamento próprios, que continuam iguais sempre que você o abre.",
    },
    {
      q: "Preciso de proxies?",
      a: "Para que cada perfil pareça uma pessoa diferente na rede, sim — um proxy por perfil. O DiceLogin verifica cada proxy, mostra o país e ajusta o fuso horário e o idioma do perfil.",
    },
    {
      q: "Minha equipe pode usar os mesmos perfis?",
      a: "Sim. Convide pessoas, dê acesso a grupos de perfis, e elas os abrem sem nunca ver as senhas. Um perfil aberto em um computador fica bloqueado nos outros.",
    },
  ],
  systemEyebrow: "DiceLogin para {name}",
  downloadFor: "Baixar para {name}",
  allFeatures: "Ver todos os recursos",
  otherSystems: "Outros sistemas",
  compare: "Comparar",
  systems: {
    windows: {
      title: "Navegador antidetect para Windows",
      intro:
        "O DiceLogin roda no Windows 10 e 11. Cada perfil abre como um navegador próprio, com impressão digital, proxy e cookies próprios — e pode parecer um navegador de Mac, Linux ou celular se você precisar.",
      points: [
        { title: "Um instalador, nenhum outro navegador", text: "O app baixa os próprios motores DiceCore (Chromium) e DiceFox (Firefox) e os mantém atualizados." },
        { title: "Qualquer sistema em um PC", text: "Um perfil pode se apresentar como Windows, macOS, Linux, Android ou iOS. O DiceLogin avisa quando uma escolha é fácil de os sites perceberem." },
        { title: "Automação que fica local", text: "Controle perfis com Puppeteer, Playwright ou Selenium pela Local API, ou crie fluxos sem código no app." },
      ],
      faq: [
        { q: "Quais versões do Windows são suportadas?", a: "Windows 10 e Windows 11, 64 bits." },
        { q: "Preciso ter o Chrome ou o Firefox instalado?", a: "Não. O DiceLogin baixa os próprios motores na primeira vez que você abre um perfil que precise de um." },
        {
          q: "Um perfil no Windows pode parecer um Mac?",
          a: "Sim. Escolha macOS para o perfil e o user agent e os Client Hints acompanham. Alguns detalhes — como a placa de vídeo — ainda vêm do seu PC, a menos que a proteção extra os mascare.",
        },
      ],
    },
    mac: {
      title: "Navegador antidetect para Mac",
      intro:
        "O DiceLogin é um app nativo para Macs com Apple silicon (M1 ou mais recente) e Intel, no macOS 12 Monterey ou mais recente. Rode muitos perfis lado a lado, cada um com sua impressão digital, proxy e cookies.",
      points: [
        { title: "Feito para Apple silicon", text: "Um download separado para Macs com chip M, para o app rodar de forma nativa, sem Rosetta." },
        { title: "Perfis Chromium e Firefox", text: "Os motores DiceCore e DiceFox são baixados e atualizados pelo app — nada mais para instalar." },
        { title: "Toda a equipe, qualquer sistema", text: "Compartilhe perfis com quem usa Windows ou Linux. A sincronização na nuvem leva cookies e logins entre computadores." },
      ],
      faq: [
        { q: "O DiceLogin funciona em Macs M1, M2, M3 e M4?", a: "Sim — baixe a versão para Apple silicon. Macs Intel têm o próprio download." },
        { q: "Quais versões do macOS são suportadas?", a: "macOS 12 Monterey ou mais recente." },
        { q: "Posso abrir no Mac um perfil criado no Windows?", a: "Sim. Os perfis ficam na sua conta DiceLogin; com a sincronização na nuvem ativada, cookies e dados os acompanham em qualquer computador." },
      ],
    },
    linux: {
      title: "Navegador antidetect para Linux",
      intro:
        "Nem todo navegador antidetect roda no Linux. O DiceLogin roda — como AppImage para qualquer distribuição, ou pacote .deb para Debian e Ubuntu — com os mesmos recursos do Windows e do Mac.",
      points: [
        { title: "AppImage ou .deb", text: "O AppImage roda na maioria das distribuições de 64 bits e se atualiza sozinho; o .deb instala como qualquer pacote do Ubuntu." },
        { title: "Servidores e automação", text: "Rode perfis sem interface a partir de scripts com a Local API, ou deixe a API na nuvem abrir perfis em uma máquina Linux." },
        { title: "Perfis que não parecem Linux", text: "A maioria dos sites vê poucos usuários de Linux. Dê ao perfil Windows ou macOS e o DiceLogin ajusta o user agent e os Client Hints." },
      ],
      faq: [
        { q: "Quais distribuições são suportadas?", a: "Ubuntu 22.04, Debian 12, Fedora 39 de 64 bits ou similares. O AppImage funciona na maioria das outras." },
        { q: "Posso rodar perfis sem tela?", a: "Sim. Inicie perfis em modo headless pela Local API — eles mantêm user agent, proxy e o resto das configurações." },
        { q: "Falta algo na versão para Linux?", a: "Não — o app, os motores e a automação são os mesmos nos três sistemas." },
      ],
    },
  },
};

const es: GuideWords = {
  title: "¿Qué es un navegador antidetect? Cómo funciona",
  description:
    "Un navegador antidetect ejecuta muchos perfiles de navegador, cada uno con su huella, proxy y cookies, para que tus cuentas se mantengan separadas. Cómo funciona, para qué sirve y cómo elegir uno.",
  breadcrumb: "Navegador antidetect",
  eyebrow: "Guía",
  heroTitle: "¿Qué es un navegador antidetect?",
  heroText:
    "Un navegador que ejecuta muchos perfiles separados. Para los sitios web, cada uno parece un ordenador distinto —con su propia huella, dirección IP y cookies—, así que tus cuentas se mantienen separadas.",
  download: "Descargar DiceLogin",
  testBrowser: "Prueba tu navegador",
  signalsTitle: "Cómo distinguen los sitios a sus visitantes",
  signalsText:
    "Las cookies son solo el principio. Los sitios también leen decenas de detalles de tu dispositivo y tu red. Un navegador antidetect da a cada perfil su propio conjunto y lo mantiene igual cada vez.",
  signals: [
    { title: "Huella", text: "User agent y Client Hints, pantalla, núcleos del procesador, idiomas, zona horaria y —con protección extra— canvas, WebGL, audio y más." },
    { title: "Red", text: "Su propio proxy, con zona horaria, ubicación e idioma acordes al país del proxy, y WebRTC sin mostrar tu IP real." },
    { title: "Almacenamiento", text: "Sus propias cookies, sesiones, historial y extensiones: nada compartido con tus otros perfiles ni con tu navegador de siempre." },
  ],
  agreeBefore:
    "Los valores deben concordar entre sí: un perfil con un proxy alemán pero zona horaria de EE. UU. llama más la atención que uno sin ningún cambio. DiceLogin los ajusta juntos, y su ",
  agreeLink: "comprobación de huella",
  agreeAfter: " muestra lo que ve un sitio.",
  usesTitle: "Para qué se usa",
  uses: [
    "Agencias y freelancers que gestionan las redes sociales o cuentas publicitarias de muchos clientes",
    "Vendedores online con tienda en varios marketplaces",
    "Equipos de afiliados y growth que prueban ofertas en distintas regiones",
    "Equipos de QA y soporte que comprueban cómo se ve un sitio desde otros países y dispositivos",
    "Cualquiera que quiera mantener totalmente separadas sus cuentas personales y de trabajo",
  ],
  moreBefore: "Más en ",
  moreLink: "casos de uso",
  moreAfter: ".",
  lookTitle: "Qué buscar en uno",
  look: [
    { strong: "Más de un motor.", text: " Si todos los perfiles son Chromium, comparten sus rarezas. DiceLogin tiene DiceCore (Chromium) y DiceFox (Firefox)." },
    { strong: "Huellas coherentes.", text: " Sistema, user agent, zona horaria e idioma definidos juntos, no al azar." },
    { strong: "Funciones de equipo.", text: " Roles, acceso por grupo y perfiles bloqueados mientras alguien los usa." },
    { strong: "Automatización.", text: " Una API y compatibilidad con Puppeteer, Playwright o Selenium." },
  ],
  price: { strong: "Un precio justo por perfil", before: ": mira la ", link: "comparativa", after: "." },
  systemsTitle: "DiceLogin en tu sistema",
  readMore: "Leer más",
  comparing: "¿Comparando productos?",
  questions: "Preguntas",
  faq: [
    {
      q: "¿Es legal un navegador antidetect?",
      a: "Sí: es un navegador con perfiles separados. Lo que importa es cómo se usa: respeta las reglas de los sitios que uses. DiceLogin no debe usarse para fraude, spam ni para saltarse un bloqueo (consulta nuestra Política de uso aceptable).",
    },
    {
      q: "¿Es lo mismo que el modo incógnito o una VPN?",
      a: "No. El modo incógnito solo olvida las cookies al cerrarlo, y una VPN solo cambia tu IP. Los sitios aún pueden reconocer el mismo dispositivo por su huella. Un navegador antidetect da a cada perfil su propia huella, IP y almacenamiento, que se mantienen iguales cada vez que lo abres.",
    },
    {
      q: "¿Necesito proxies?",
      a: "Para que cada perfil parezca una persona distinta en la red, sí: un proxy por perfil. DiceLogin comprueba cada proxy, muestra su país y ajusta la zona horaria y el idioma del perfil.",
    },
    {
      q: "¿Puede mi equipo usar los mismos perfiles?",
      a: "Sí. Invita a personas, dales acceso a grupos de perfiles y los abrirán sin ver nunca las contraseñas. Un perfil abierto en un ordenador queda bloqueado en los demás.",
    },
  ],
  systemEyebrow: "DiceLogin para {name}",
  downloadFor: "Descargar para {name}",
  allFeatures: "Ver todas las funciones",
  otherSystems: "Otros sistemas",
  compare: "Comparar",
  systems: {
    windows: {
      title: "Navegador antidetect para Windows",
      intro:
        "DiceLogin funciona en Windows 10 y 11. Cada perfil se abre como su propio navegador, con su huella, proxy y cookies, y puede parecer un navegador de Mac, Linux o móvil si lo necesitas.",
      points: [
        { title: "Un instalador, ningún otro navegador", text: "La app descarga sus propios motores DiceCore (Chromium) y DiceFox (Firefox) y los mantiene al día." },
        { title: "Cualquier sistema en un PC", text: "Un perfil puede presentarse como Windows, macOS, Linux, Android o iOS. DiceLogin te avisa cuando una elección es fácil de detectar." },
        { title: "Automatización que se queda en local", text: "Controla perfiles con Puppeteer, Playwright o Selenium mediante la Local API, o crea flujos sin código en la app." },
      ],
      faq: [
        { q: "¿Qué versiones de Windows son compatibles?", a: "Windows 10 y Windows 11, de 64 bits." },
        { q: "¿Necesito tener Chrome o Firefox instalado?", a: "No. DiceLogin descarga sus propios motores la primera vez que abres un perfil que los necesita." },
        {
          q: "¿Puede un perfil en Windows parecer un Mac?",
          a: "Sí. Elige macOS para el perfil y su user agent y Client Hints se ajustan. Algunos detalles —como la tarjeta gráfica— siguen viniendo de tu PC salvo que la protección extra los oculte.",
        },
      ],
    },
    mac: {
      title: "Navegador antidetect para Mac",
      intro:
        "DiceLogin es una app nativa para Mac con Apple silicon (M1 o posterior) e Intel, con macOS 12 Monterey o posterior. Ejecuta muchos perfiles a la vez, cada uno con su huella, proxy y cookies.",
      points: [
        { title: "Hecho para Apple silicon", text: "Una descarga aparte para Mac con chip M, para que la app funcione de forma nativa, sin Rosetta." },
        { title: "Perfiles Chromium y Firefox", text: "Los motores DiceCore y DiceFox los descarga y actualiza la app: nada más que instalar." },
        { title: "Todo tu equipo, cualquier sistema", text: "Comparte perfiles con personas en Windows o Linux. La sincronización en la nube lleva cookies y sesiones entre ordenadores." },
      ],
      faq: [
        { q: "¿Funciona DiceLogin en Mac con M1, M2, M3 y M4?", a: "Sí: descarga la versión para Apple silicon. Los Mac con Intel tienen su propia descarga." },
        { q: "¿Qué versiones de macOS son compatibles?", a: "macOS 12 Monterey o posterior." },
        { q: "¿Puedo abrir en mi Mac un perfil creado en Windows?", a: "Sí. Los perfiles están en tu cuenta de DiceLogin; con la sincronización en la nube activada, sus cookies y datos los acompañan a cualquier ordenador." },
      ],
    },
    linux: {
      title: "Navegador antidetect para Linux",
      intro:
        "No todos los navegadores antidetect funcionan en Linux. DiceLogin sí, como AppImage para cualquier distribución o paquete .deb para Debian y Ubuntu, con las mismas funciones que en Windows y Mac.",
      points: [
        { title: "AppImage o .deb", text: "El AppImage funciona en la mayoría de distribuciones de 64 bits y se actualiza solo; el .deb se instala como cualquier paquete de Ubuntu." },
        { title: "Servidores y automatización", text: "Ejecuta perfiles sin interfaz desde scripts con la Local API, o deja que la API en la nube abra perfiles en una máquina Linux." },
        { title: "Perfiles que no parecen Linux", text: "La mayoría de los sitios ven pocos usuarios de Linux. Asigna Windows o macOS a un perfil y DiceLogin ajusta su user agent y Client Hints." },
      ],
      faq: [
        { q: "¿Qué distribuciones son compatibles?", a: "Ubuntu 22.04, Debian 12, Fedora 39 de 64 bits o similares. El AppImage funciona en la mayoría de las demás." },
        { q: "¿Puedo ejecutar perfiles sin pantalla?", a: "Sí. Inicia perfiles en modo headless mediante la Local API: conservan su user agent, proxy y el resto de ajustes." },
        { q: "¿Le falta algo a la versión para Linux?", a: "No: la app, los motores y la automatización son iguales en los tres sistemas." },
      ],
    },
  },
};

export const GUIDE_PAGE: Record<Locale, GuideWords> = { en, ru, zh, vi, pt, es };
