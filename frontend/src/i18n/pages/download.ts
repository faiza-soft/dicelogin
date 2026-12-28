import { SYSTEMS } from "@/lib/platforms";
import type { Locale } from "../config";

// The download page (/download) and its download button in every language. {name} is filled in.

const en = {
  title: "Download for Windows, macOS and Linux",
  description: "Download DiceLogin, the antidetect browser for Windows, macOS (Apple silicon and Intel) and Linux. No other browser to install.",
  eyebrow: "Download",
  heroTitle: "DiceLogin for Windows, macOS and Linux",
  heroText: "Install the app, sign in with your DiceLogin account and create your first profile.",
  imageAlt: "DiceLogin on a laptop and a desktop computer",
  steps: [
    { title: "1. Install", text: "Run the installer for your system — the steps for each are below." },
    { title: "2. Sign in", text: "Use your DiceLogin account. No account yet? Create one free." },
    { title: "3. Stay up to date", text: "DiceLogin updates itself in the background and tells you when a new version is ready." },
  ],
  allDownloads: "All downloads",
  download: "Download",
  downloadAria: "Download {system} — {file}",
  comingSoon: "Coming soon",
  requirementsTitle: "System requirements",
  requirements: [
    ["Browsers", "None to install — DiceLogin downloads its own DiceCore and DiceFox engines and keeps them up to date"],
    ["Internet", "Needed to sign in and sync profiles, and the first time a browser engine is downloaded (about 150–250 MB each)"],
    ["Memory", "4 GB RAM (8 GB or more for many open profiles)"],
    ["Disk", "500 MB for the app, plus space for your profiles"],
  ] as [string, string][],
  changelogBefore: "See what changed in each version in the ",
  changelogLink: "changelog",
  changelogAfter: ".",
  // the download button
  chooser: {
    thisComputer: "This computer",
    version: "Version {version}",
    desktopApp: "DiceLogin is a desktop app",
    desktopText: "It runs on Windows, macOS and Linux computers — there's no phone app. Open this page on your computer, or pick a download below.",
    soon: "Download available soon",
    downloadFor: "Download for {system}",
    systemSoon: "{system} version coming soon",
    otherSystems: "Other systems:",
    soonShort: "(soon)",
  },
  systems: {
    windows: {
      requirement: "Windows 10 or 11, 64-bit",
      install: "Run the installer. If Windows SmartScreen asks, choose More info → Run anyway.",
      files: { windows: { label: "Windows installer", hint: ".exe · 64-bit" } },
    },
    mac: {
      requirement: "macOS 12 Monterey or later — Apple silicon (M1 or later) or Intel",
      install:
        "Open the .dmg and drag DiceLogin to Applications. The first time, if macOS says it can't check the app, open System Settings → Privacy & Security and choose Open Anyway.",
      files: {
        macArm64: { label: "Mac with Apple silicon", hint: ".dmg · M1, M2, M3, M4" },
        macX64: { label: "Mac with Intel", hint: ".dmg · Intel processor" },
      },
    },
    linux: {
      requirement: "64-bit Ubuntu 22.04, Debian 12, Fedora 39 or similar",
      install: "AppImage: make it executable (chmod +x) and run it. Debian / Ubuntu: sudo apt install ./DiceLogin-…-amd64.deb",
      files: {
        linuxAppImage: { label: "AppImage", hint: "any distribution · updates itself" },
        linuxDeb: { label: "Debian / Ubuntu", hint: ".deb package" },
      },
    },
  } as Record<string, { requirement: string; install: string; files: Record<string, { label: string; hint: string }> }>,
};

export type DownloadWords = typeof en;
export type ChooserWords = DownloadWords["chooser"] & { download: string; comingSoon: string };

const ru: DownloadWords = {
  title: "Скачать для Windows, macOS и Linux",
  description: "Скачайте DiceLogin — антидетект-браузер для Windows, macOS (Apple silicon и Intel) и Linux. Другой браузер ставить не нужно.",
  eyebrow: "Скачать",
  heroTitle: "DiceLogin для Windows, macOS и Linux",
  heroText: "Установите приложение, войдите в аккаунт DiceLogin и создайте первый профиль.",
  imageAlt: "DiceLogin на ноутбуке и настольном компьютере",
  steps: [
    { title: "1. Установите", text: "Запустите установщик для своей системы — шаги для каждой ниже." },
    { title: "2. Войдите", text: "Используйте аккаунт DiceLogin. Ещё нет аккаунта? Создайте бесплатно." },
    { title: "3. Обновления сами", text: "DiceLogin обновляется в фоне и сообщает, когда готова новая версия." },
  ],
  allDownloads: "Все загрузки",
  download: "Скачать",
  downloadAria: "Скачать {system} — {file}",
  comingSoon: "Скоро",
  requirementsTitle: "Системные требования",
  requirements: [
    ["Браузеры", "Ставить не нужно — DiceLogin сам скачивает движки DiceCore и DiceFox и обновляет их"],
    ["Интернет", "Нужен для входа, синхронизации профилей и первой загрузки движка браузера (около 150–250 МБ каждый)"],
    ["Память", "4 ГБ ОЗУ (8 ГБ и больше для множества открытых профилей)"],
    ["Диск", "500 МБ для приложения плюс место для профилей"],
  ],
  changelogBefore: "Что изменилось в каждой версии — в разделе ",
  changelogLink: "«Что нового»",
  changelogAfter: ".",
  chooser: {
    thisComputer: "Этот компьютер",
    version: "Версия {version}",
    desktopApp: "DiceLogin — приложение для компьютера",
    desktopText: "Оно работает на компьютерах с Windows, macOS и Linux — приложения для телефона нет. Откройте эту страницу на компьютере или выберите загрузку ниже.",
    soon: "Скоро можно будет скачать",
    downloadFor: "Скачать для {system}",
    systemSoon: "Версия для {system} скоро",
    otherSystems: "Другие системы:",
    soonShort: "(скоро)",
  },
  systems: {
    windows: {
      requirement: "Windows 10 или 11, 64-бит",
      install: "Запустите установщик. Если Windows SmartScreen спросит, выберите «Подробнее» → «Выполнить в любом случае».",
      files: { windows: { label: "Установщик для Windows", hint: ".exe · 64-бит" } },
    },
    mac: {
      requirement: "macOS 12 Monterey или новее — Apple silicon (M1 и новее) или Intel",
      install:
        "Откройте .dmg и перетащите DiceLogin в «Программы». Если при первом запуске macOS скажет, что не может проверить приложение, откройте «Системные настройки» → «Конфиденциальность и безопасность» и выберите «Всё равно открыть».",
      files: {
        macArm64: { label: "Mac с Apple silicon", hint: ".dmg · M1, M2, M3, M4" },
        macX64: { label: "Mac с Intel", hint: ".dmg · процессор Intel" },
      },
    },
    linux: {
      requirement: "64-битные Ubuntu 22.04, Debian 12, Fedora 39 и подобные",
      install: "AppImage: сделайте файл исполняемым (chmod +x) и запустите. Debian / Ubuntu: sudo apt install ./DiceLogin-…-amd64.deb",
      files: {
        linuxAppImage: { label: "AppImage", hint: "любой дистрибутив · обновляется сам" },
        linuxDeb: { label: "Debian / Ubuntu", hint: "пакет .deb" },
      },
    },
  },
};

const zh: DownloadWords = {
  title: "下载 Windows、macOS 和 Linux 版",
  description: "下载 DiceLogin——适用于 Windows、macOS（Apple 芯片和 Intel）和 Linux 的指纹浏览器。无需另装浏览器。",
  eyebrow: "下载",
  heroTitle: "DiceLogin Windows、macOS 和 Linux 版",
  heroText: "安装应用，用你的 DiceLogin 账户登录，然后创建第一个配置文件。",
  imageAlt: "笔记本电脑和台式电脑上的 DiceLogin",
  steps: [
    { title: "1. 安装", text: "运行适用于你系统的安装程序——各系统的步骤见下方。" },
    { title: "2. 登录", text: "使用你的 DiceLogin 账户。还没有账户？免费注册一个。" },
    { title: "3. 自动更新", text: "DiceLogin 会在后台自动更新，新版本就绪时会提醒你。" },
  ],
  allDownloads: "全部下载",
  download: "下载",
  downloadAria: "下载 {system} — {file}",
  comingSoon: "即将推出",
  requirementsTitle: "系统要求",
  requirements: [
    ["浏览器", "无需安装——DiceLogin 会自行下载 DiceCore 和 DiceFox 引擎并保持更新"],
    ["网络", "登录、同步配置文件以及首次下载浏览器引擎时需要（每个约 150–250 MB）"],
    ["内存", "4 GB 内存（同时打开大量配置文件建议 8 GB 或以上）"],
    ["磁盘", "应用需要 500 MB，另需存放配置文件的空间"],
  ],
  changelogBefore: "每个版本的更新内容请查看",
  changelogLink: "更新日志",
  changelogAfter: "。",
  chooser: {
    thisComputer: "本机",
    version: "版本 {version}",
    desktopApp: "DiceLogin 是桌面应用",
    desktopText: "它运行在 Windows、macOS 和 Linux 电脑上——没有手机版。请在电脑上打开本页，或在下方选择下载。",
    soon: "即将开放下载",
    downloadFor: "下载 {system} 版",
    systemSoon: "{system} 版即将推出",
    otherSystems: "其他系统：",
    soonShort: "（即将推出）",
  },
  systems: {
    windows: {
      requirement: "Windows 10 或 11，64 位",
      install: "运行安装程序。如果 Windows SmartScreen 弹出提示，选择“更多信息”→“仍要运行”。",
      files: { windows: { label: "Windows 安装程序", hint: ".exe · 64 位" } },
    },
    mac: {
      requirement: "macOS 12 Monterey 或更高版本——Apple 芯片（M1 或更新）或 Intel",
      install: "打开 .dmg，把 DiceLogin 拖到“应用程序”。首次打开时，如果 macOS 提示无法验证该应用，请打开“系统设置”→“隐私与安全性”，选择“仍要打开”。",
      files: {
        macArm64: { label: "Apple 芯片的 Mac", hint: ".dmg · M1、M2、M3、M4" },
        macX64: { label: "Intel 芯片的 Mac", hint: ".dmg · Intel 处理器" },
      },
    },
    linux: {
      requirement: "64 位 Ubuntu 22.04、Debian 12、Fedora 39 或类似系统",
      install: "AppImage：添加可执行权限（chmod +x）后运行。Debian / Ubuntu：sudo apt install ./DiceLogin-…-amd64.deb",
      files: {
        linuxAppImage: { label: "AppImage", hint: "任意发行版 · 自动更新" },
        linuxDeb: { label: "Debian / Ubuntu", hint: ".deb 安装包" },
      },
    },
  },
};

const vi: DownloadWords = {
  title: "Tải xuống cho Windows, macOS và Linux",
  description: "Tải DiceLogin, trình duyệt antidetect cho Windows, macOS (Apple silicon và Intel) và Linux. Không cần cài trình duyệt khác.",
  eyebrow: "Tải xuống",
  heroTitle: "DiceLogin cho Windows, macOS và Linux",
  heroText: "Cài ứng dụng, đăng nhập bằng tài khoản DiceLogin và tạo hồ sơ đầu tiên.",
  imageAlt: "DiceLogin trên máy tính xách tay và máy tính để bàn",
  steps: [
    { title: "1. Cài đặt", text: "Chạy trình cài đặt cho hệ điều hành của bạn — các bước cho từng hệ ở bên dưới." },
    { title: "2. Đăng nhập", text: "Dùng tài khoản DiceLogin. Chưa có tài khoản? Tạo miễn phí." },
    { title: "3. Luôn được cập nhật", text: "DiceLogin tự cập nhật trong nền và báo cho bạn khi có phiên bản mới." },
  ],
  allDownloads: "Tất cả bản tải",
  download: "Tải xuống",
  downloadAria: "Tải {system} — {file}",
  comingSoon: "Sắp có",
  requirementsTitle: "Yêu cầu hệ thống",
  requirements: [
    ["Trình duyệt", "Không cần cài — DiceLogin tự tải engine DiceCore và DiceFox và luôn cập nhật chúng"],
    ["Internet", "Cần để đăng nhập, đồng bộ hồ sơ và lần đầu tải engine trình duyệt (khoảng 150–250 MB mỗi engine)"],
    ["Bộ nhớ", "RAM 4 GB (8 GB trở lên nếu mở nhiều hồ sơ)"],
    ["Ổ đĩa", "500 MB cho ứng dụng, cộng thêm dung lượng cho hồ sơ"],
  ],
  changelogBefore: "Xem thay đổi của từng phiên bản trong ",
  changelogLink: "nhật ký thay đổi",
  changelogAfter: ".",
  chooser: {
    thisComputer: "Máy này",
    version: "Phiên bản {version}",
    desktopApp: "DiceLogin là ứng dụng máy tính",
    desktopText: "Ứng dụng chạy trên máy tính Windows, macOS và Linux — không có bản cho điện thoại. Hãy mở trang này trên máy tính, hoặc chọn bản tải bên dưới.",
    soon: "Sắp có bản tải",
    downloadFor: "Tải cho {system}",
    systemSoon: "Bản {system} sắp có",
    otherSystems: "Hệ điều hành khác:",
    soonShort: "(sắp có)",
  },
  systems: {
    windows: {
      requirement: "Windows 10 hoặc 11, 64-bit",
      install: "Chạy trình cài đặt. Nếu Windows SmartScreen hỏi, chọn More info → Run anyway.",
      files: { windows: { label: "Trình cài đặt Windows", hint: ".exe · 64-bit" } },
    },
    mac: {
      requirement: "macOS 12 Monterey trở lên — Apple silicon (M1 trở lên) hoặc Intel",
      install:
        "Mở tệp .dmg và kéo DiceLogin vào Applications. Lần đầu, nếu macOS báo không kiểm tra được ứng dụng, hãy mở System Settings → Privacy & Security và chọn Open Anyway.",
      files: {
        macArm64: { label: "Mac dùng Apple silicon", hint: ".dmg · M1, M2, M3, M4" },
        macX64: { label: "Mac dùng Intel", hint: ".dmg · bộ xử lý Intel" },
      },
    },
    linux: {
      requirement: "Ubuntu 22.04, Debian 12, Fedora 39 64-bit hoặc tương tự",
      install: "AppImage: cấp quyền thực thi (chmod +x) rồi chạy. Debian / Ubuntu: sudo apt install ./DiceLogin-…-amd64.deb",
      files: {
        linuxAppImage: { label: "AppImage", hint: "mọi bản phân phối · tự cập nhật" },
        linuxDeb: { label: "Debian / Ubuntu", hint: "gói .deb" },
      },
    },
  },
};

const pt: DownloadWords = {
  title: "Baixar para Windows, macOS e Linux",
  description: "Baixe o DiceLogin, o navegador antidetect para Windows, macOS (Apple silicon e Intel) e Linux. Nenhum outro navegador para instalar.",
  eyebrow: "Baixar",
  heroTitle: "DiceLogin para Windows, macOS e Linux",
  heroText: "Instale o app, entre com sua conta DiceLogin e crie seu primeiro perfil.",
  imageAlt: "DiceLogin em um notebook e em um computador de mesa",
  steps: [
    { title: "1. Instale", text: "Execute o instalador do seu sistema — os passos de cada um estão abaixo." },
    { title: "2. Entre", text: "Use sua conta DiceLogin. Ainda não tem? Crie uma grátis." },
    { title: "3. Sempre atualizado", text: "O DiceLogin se atualiza em segundo plano e avisa quando uma nova versão está pronta." },
  ],
  allDownloads: "Todos os downloads",
  download: "Baixar",
  downloadAria: "Baixar {system} — {file}",
  comingSoon: "Em breve",
  requirementsTitle: "Requisitos do sistema",
  requirements: [
    ["Navegadores", "Nenhum para instalar — o DiceLogin baixa os próprios motores DiceCore e DiceFox e os mantém atualizados"],
    ["Internet", "Necessária para entrar, sincronizar perfis e na primeira vez que um motor de navegador é baixado (cerca de 150–250 MB cada)"],
    ["Memória", "4 GB de RAM (8 GB ou mais para muitos perfis abertos)"],
    ["Disco", "500 MB para o app, mais espaço para seus perfis"],
  ],
  changelogBefore: "Veja o que mudou em cada versão nas ",
  changelogLink: "novidades",
  changelogAfter: ".",
  chooser: {
    thisComputer: "Este computador",
    version: "Versão {version}",
    desktopApp: "O DiceLogin é um app para computador",
    desktopText: "Ele roda em computadores com Windows, macOS e Linux — não há app para celular. Abra esta página no computador ou escolha um download abaixo.",
    soon: "Download disponível em breve",
    downloadFor: "Baixar para {system}",
    systemSoon: "Versão para {system} em breve",
    otherSystems: "Outros sistemas:",
    soonShort: "(em breve)",
  },
  systems: {
    windows: {
      requirement: "Windows 10 ou 11, 64 bits",
      install: "Execute o instalador. Se o Windows SmartScreen perguntar, escolha Mais informações → Executar assim mesmo.",
      files: { windows: { label: "Instalador para Windows", hint: ".exe · 64 bits" } },
    },
    mac: {
      requirement: "macOS 12 Monterey ou mais recente — Apple silicon (M1 ou mais recente) ou Intel",
      install:
        "Abra o .dmg e arraste o DiceLogin para Aplicativos. Na primeira vez, se o macOS disser que não pode verificar o app, abra Ajustes do Sistema → Privacidade e Segurança e escolha Abrir Mesmo Assim.",
      files: {
        macArm64: { label: "Mac com Apple silicon", hint: ".dmg · M1, M2, M3, M4" },
        macX64: { label: "Mac com Intel", hint: ".dmg · processador Intel" },
      },
    },
    linux: {
      requirement: "Ubuntu 22.04, Debian 12, Fedora 39 de 64 bits ou similar",
      install: "AppImage: torne-o executável (chmod +x) e execute. Debian / Ubuntu: sudo apt install ./DiceLogin-…-amd64.deb",
      files: {
        linuxAppImage: { label: "AppImage", hint: "qualquer distribuição · atualiza sozinho" },
        linuxDeb: { label: "Debian / Ubuntu", hint: "pacote .deb" },
      },
    },
  },
};

const es: DownloadWords = {
  title: "Descargar para Windows, macOS y Linux",
  description: "Descarga DiceLogin, el navegador antidetect para Windows, macOS (Apple silicon e Intel) y Linux. Sin instalar otro navegador.",
  eyebrow: "Descargar",
  heroTitle: "DiceLogin para Windows, macOS y Linux",
  heroText: "Instala la app, inicia sesión con tu cuenta de DiceLogin y crea tu primer perfil.",
  imageAlt: "DiceLogin en un portátil y en un ordenador de sobremesa",
  steps: [
    { title: "1. Instala", text: "Ejecuta el instalador de tu sistema; abajo están los pasos de cada uno." },
    { title: "2. Inicia sesión", text: "Usa tu cuenta de DiceLogin. ¿Aún no tienes? Créala gratis." },
    { title: "3. Siempre al día", text: "DiceLogin se actualiza en segundo plano y te avisa cuando hay una versión nueva." },
  ],
  allDownloads: "Todas las descargas",
  download: "Descargar",
  downloadAria: "Descargar {system} — {file}",
  comingSoon: "Próximamente",
  requirementsTitle: "Requisitos del sistema",
  requirements: [
    ["Navegadores", "Ninguno que instalar: DiceLogin descarga sus propios motores DiceCore y DiceFox y los mantiene al día"],
    ["Internet", "Necesario para iniciar sesión, sincronizar perfiles y la primera vez que se descarga un motor (unos 150–250 MB cada uno)"],
    ["Memoria", "4 GB de RAM (8 GB o más para muchos perfiles abiertos)"],
    ["Disco", "500 MB para la app, más espacio para tus perfiles"],
  ],
  changelogBefore: "Mira qué cambió en cada versión en las ",
  changelogLink: "novedades",
  changelogAfter: ".",
  chooser: {
    thisComputer: "Este ordenador",
    version: "Versión {version}",
    desktopApp: "DiceLogin es una app de escritorio",
    desktopText: "Funciona en ordenadores con Windows, macOS y Linux; no hay app para el móvil. Abre esta página en tu ordenador o elige una descarga abajo.",
    soon: "Descarga disponible pronto",
    downloadFor: "Descargar para {system}",
    systemSoon: "Versión para {system} próximamente",
    otherSystems: "Otros sistemas:",
    soonShort: "(pronto)",
  },
  systems: {
    windows: {
      requirement: "Windows 10 u 11, 64 bits",
      install: "Ejecuta el instalador. Si Windows SmartScreen pregunta, elige Más información → Ejecutar de todas formas.",
      files: { windows: { label: "Instalador para Windows", hint: ".exe · 64 bits" } },
    },
    mac: {
      requirement: "macOS 12 Monterey o posterior: Apple silicon (M1 o posterior) o Intel",
      install:
        "Abre el .dmg y arrastra DiceLogin a Aplicaciones. La primera vez, si macOS dice que no puede comprobar la app, abre Ajustes del Sistema → Privacidad y seguridad y elige Abrir igualmente.",
      files: {
        macArm64: { label: "Mac con Apple silicon", hint: ".dmg · M1, M2, M3, M4" },
        macX64: { label: "Mac con Intel", hint: ".dmg · procesador Intel" },
      },
    },
    linux: {
      requirement: "Ubuntu 22.04, Debian 12, Fedora 39 de 64 bits o similar",
      install: "AppImage: hazlo ejecutable (chmod +x) y ábrelo. Debian / Ubuntu: sudo apt install ./DiceLogin-…-amd64.deb",
      files: {
        linuxAppImage: { label: "AppImage", hint: "cualquier distribución · se actualiza sola" },
        linuxDeb: { label: "Debian / Ubuntu", hint: "paquete .deb" },
      },
    },
  },
};

export const DOWNLOAD_PAGE: Record<Locale, DownloadWords> = { en, ru, zh, vi, pt, es };

/** The systems and their installers with this language's words (the same keys and order as SYSTEMS) */
export const systemsIn = (lang: Locale) => {
  const t = DOWNLOAD_PAGE[lang].systems;
  return SYSTEMS.map((s) => ({
    ...s,
    requirement: t[s.os]?.requirement ?? s.requirement,
    install: t[s.os]?.install ?? s.install,
    files: s.files.map((f) => ({ ...f, ...(t[s.os]?.files[f.key] ?? {}) })),
  }));
};

/** The download button's words (they go to the browser) */
export const chooserWords = (lang: Locale): ChooserWords => {
  const t = DOWNLOAD_PAGE[lang];
  return { ...t.chooser, download: t.download, comingSoon: t.comingSoon };
};
