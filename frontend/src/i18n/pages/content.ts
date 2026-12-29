import type { Locale } from "../config";

// The docs (/docs) and blog (/blog) pages around the articles, in every language.
// The articles themselves are Markdown files: content/docs/<lang>/<slug>.md and content/blog/<lang>/<slug>.md.

const en = {
  docsTitle: "Documentation",
  docsDescription: "Guides for DiceLogin profiles, proxies, teams and the Local API.",
  docsIntro: "Everything you need to set up DiceLogin and get the most out of it.",
  docsCrumb: "Docs",
  guides: "Guides",
  read: "Read",
  blogTitle: "Blog",
  blogDescription: "Guides and news from the DiceLogin team.",
  blogHeroTitle: "Guides and news",
  blogHeroText: "Practical tips for working with many accounts, and what's new in DiceLogin.",
};

export type ContentWords = typeof en;

export const CONTENT_PAGE: Record<Locale, ContentWords> = {
  en,
  ru: {
    docsTitle: "Документация",
    docsDescription: "Руководства по профилям, прокси, командам и Local API в DiceLogin.",
    docsIntro: "Всё, что нужно, чтобы настроить DiceLogin и использовать его по максимуму.",
    docsCrumb: "Документация",
    guides: "Руководства",
    read: "Читать",
    blogTitle: "Блог",
    blogDescription: "Руководства и новости от команды DiceLogin.",
    blogHeroTitle: "Руководства и новости",
    blogHeroText: "Практические советы по работе со многими аккаунтами и новое в DiceLogin.",
  },
  zh: {
    docsTitle: "文档",
    docsDescription: "DiceLogin 配置文件、代理、团队和本地 API 的使用指南。",
    docsIntro: "设置 DiceLogin 并充分利用它所需的一切。",
    docsCrumb: "文档",
    guides: "指南",
    read: "阅读",
    blogTitle: "博客",
    blogDescription: "来自 DiceLogin 团队的指南和新闻。",
    blogHeroTitle: "指南和新闻",
    blogHeroText: "管理多个账号的实用技巧，以及 DiceLogin 的新功能。",
  },
  vi: {
    docsTitle: "Tài liệu",
    docsDescription: "Hướng dẫn về hồ sơ, proxy, đội nhóm và Local API của DiceLogin.",
    docsIntro: "Mọi thứ bạn cần để thiết lập DiceLogin và tận dụng tối đa nó.",
    docsCrumb: "Tài liệu",
    guides: "Hướng dẫn",
    read: "Đọc",
    blogTitle: "Blog",
    blogDescription: "Hướng dẫn và tin tức từ đội ngũ DiceLogin.",
    blogHeroTitle: "Hướng dẫn và tin tức",
    blogHeroText: "Mẹo thực tế khi làm việc với nhiều tài khoản, và những điểm mới trong DiceLogin.",
  },
  pt: {
    docsTitle: "Documentação",
    docsDescription: "Guias sobre perfis, proxies, equipes e a Local API do DiceLogin.",
    docsIntro: "Tudo o que você precisa para configurar o DiceLogin e aproveitá-lo ao máximo.",
    docsCrumb: "Documentação",
    guides: "Guias",
    read: "Ler",
    blogTitle: "Blog",
    blogDescription: "Guias e novidades da equipe DiceLogin.",
    blogHeroTitle: "Guias e novidades",
    blogHeroText: "Dicas práticas para trabalhar com muitas contas, e o que há de novo no DiceLogin.",
  },
  es: {
    docsTitle: "Documentación",
    docsDescription: "Guías sobre perfiles, proxies, equipos y la Local API de DiceLogin.",
    docsIntro: "Todo lo que necesitas para configurar DiceLogin y sacarle el máximo partido.",
    docsCrumb: "Documentación",
    guides: "Guías",
    read: "Leer",
    blogTitle: "Blog",
    blogDescription: "Guías y novedades del equipo de DiceLogin.",
    blogHeroTitle: "Guías y novedades",
    blogHeroText: "Consejos prácticos para trabajar con muchas cuentas, y lo nuevo en DiceLogin.",
  },
};
