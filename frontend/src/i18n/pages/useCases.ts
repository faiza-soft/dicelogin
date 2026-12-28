import { USE_CASES } from "@/content/site";
import type { Locale } from "../config";

// The use-case pages (/use-cases and /use-cases/[slug]) in every language. The
// titles and one-line summaries live in messages (useCases); here are the page
// words and each use case's page title, intro and list.

type Item = { metaTitle: string; intro: string; how: string[] };

const en = {
  title: "Multi-accounting use cases",
  description: "How sellers, social media teams, ad operations, affiliates and agencies run many accounts safely with DiceLogin.",
  eyebrow: "Use cases",
  heroTitle: "Built for people who manage many accounts",
  heroText: "See how different teams keep their accounts separate and organised.",
  readMore: "Read more",
  startFree: "Start free",
  howTitle: "How it helps",
  rulesBefore: "Follow the rules of every site you use. DiceLogin must not be used for fraud, spam or to get around a ban — see the ",
  rulesLink: "Acceptable Use Policy",
  rulesAfter: ".",
  items: Object.fromEntries(USE_CASES.map((u) => [u.slug, { metaTitle: `DiceLogin for ${u.title.toLowerCase()}`, intro: u.intro, how: u.how }])) as Record<
    string,
    Item
  >,
};

export type UseCasesWords = typeof en;

const ru: UseCasesWords = {
  title: "Сценарии мультиаккаунтинга",
  description: "Как продавцы, SMM-команды, специалисты по рекламе, арбитражники и агентства безопасно ведут множество аккаунтов в DiceLogin.",
  eyebrow: "Сценарии",
  heroTitle: "Для тех, кто ведёт много аккаунтов",
  heroText: "Посмотрите, как разные команды держат аккаунты раздельно и в порядке.",
  readMore: "Читать дальше",
  startFree: "Начать бесплатно",
  howTitle: "Чем помогает",
  rulesBefore: "Соблюдайте правила каждого сайта, которым пользуетесь. DiceLogin нельзя использовать для мошенничества, спама или обхода блокировок — см. ",
  rulesLink: "Правила допустимого использования (англ.)",
  rulesAfter: ".",
  items: {
    "e-commerce": {
      metaTitle: "DiceLogin для продавцов на маркетплейсах",
      intro: "Держите каждый магазин, регион и аккаунт маркетплейса в отдельном профиле со своим прокси и входами.",
      how: [
        "Один профиль на магазин или регион, у каждого — прокси из этого региона",
        "Сотрудники получают доступ только к своим магазинам, а не ко всем",
        "Блокировка профиля не даст двум людям одновременно работать в одном аккаунте",
      ],
    },
    "social-media": {
      metaTitle: "DiceLogin для SMM-команд",
      intro: "Каждый аккаунт бренда остаётся с выполненным входом в своём профиле. Команда открывает нужный аккаунт и сразу работает.",
      how: ["Один профиль на аккаунт клиента, с группировкой по клиентам", "Менеджеры видят только группы своих клиентов", "Журнал действий показывает, кто какой аккаунт открывал"],
    },
    ads: {
      metaTitle: "DiceLogin для работы с рекламой",
      intro: "Рекламные кабинеты часто принадлежат разным компаниям. Профили держат их входы и настройки раздельно.",
      how: [
        "Отдельные профили для рекламных и платёжных аккаунтов каждой компании",
        "Передайте профиль коллеге, не сообщая пароль",
        "Запускайте профили из скриптов, чтобы собирать отчёты автоматически",
      ],
    },
    affiliate: {
      metaTitle: "DiceLogin для арбитража трафика",
      intro: "Смотрите свои страницы так, как их видят посетители из других стран, и держите аккаунт каждой сети в своём профиле.",
      how: ["Свой прокси для каждого профиля, чтобы смотреть страницы из другого региона", "Язык и user agent задаются для каждого профиля", "Группы по сетям или кампаниям"],
    },
    agencies: {
      metaTitle: "DiceLogin для агентств",
      intro: "Агентства работают со множеством клиентов и людей. DiceLogin держит в порядке и тех, и других.",
      how: ["Группа на каждого клиента, доступ команды по группам", "Роли для владельцев, руководителей и сотрудников", "Устройства со входом и журнал действий — для спокойствия"],
    },
  },
};

const zh: UseCasesWords = {
  title: "多账号使用场景",
  description: "卖家、社交媒体团队、广告投放、联盟营销和代理机构如何用 DiceLogin 安全地管理多个账号。",
  eyebrow: "使用场景",
  heroTitle: "为管理多个账号的人而打造",
  heroText: "看看不同的团队如何让账号彼此隔离、井然有序。",
  readMore: "阅读更多",
  startFree: "免费开始",
  howTitle: "能帮你做什么",
  rulesBefore: "请遵守你使用的每个网站的规则。DiceLogin 不得用于欺诈、垃圾信息或规避封禁——请参阅",
  rulesLink: "《可接受使用政策》（英文）",
  rulesAfter: "。",
  items: {
    "e-commerce": {
      metaTitle: "面向电商卖家的 DiceLogin",
      intro: "每个店铺、地区和平台账号都放在独立的配置文件中，各有自己的代理和登录状态。",
      how: ["每个店铺或地区一个配置文件，各配一个该地区的代理", "员工只能访问自己负责的店铺，而不是全部", "配置文件锁可防止两个人同时操作同一个账号"],
    },
    "social-media": {
      metaTitle: "面向社交媒体团队的 DiceLogin",
      intro: "每个品牌账号都在自己的配置文件中保持登录。团队成员打开需要的账号即可开始工作。",
      how: ["每个客户账号一个配置文件，按客户分组", "经理只能看到自己客户的分组", "审计日志显示谁打开了哪个账号"],
    },
    ads: {
      metaTitle: "面向广告投放的 DiceLogin",
      intro: "广告账户往往属于不同的企业。配置文件让它们的登录和设置彼此分开。",
      how: ["为每家企业的广告和付款账户分别建立配置文件", "把配置文件交给同事，无需告诉密码", "用脚本启动配置文件，自动收集报表"],
    },
    affiliate: {
      metaTitle: "面向联盟营销的 DiceLogin",
      intro: "以其他国家访客的视角查看你的页面，并把每个联盟网络的账号放在各自的配置文件中。",
      how: ["每个配置文件一个代理，从其他地区查看页面", "为每个配置文件设置语言和用户代理", "按联盟网络或推广活动分组"],
    },
    agencies: {
      metaTitle: "面向代理机构的 DiceLogin",
      intro: "代理机构要同时应对众多客户和众多成员。DiceLogin 让两者都井井有条。",
      how: ["每个客户一个分组，按分组授予团队访问权限", "为所有者、团队负责人和员工设置角色", "已登录设备和审计日志，让你更安心"],
    },
  },
};

const vi: UseCasesWords = {
  title: "Trường hợp sử dụng đa tài khoản",
  description: "Cách người bán, đội mạng xã hội, vận hành quảng cáo, tiếp thị liên kết và agency chạy nhiều tài khoản an toàn với DiceLogin.",
  eyebrow: "Trường hợp sử dụng",
  heroTitle: "Dành cho người quản lý nhiều tài khoản",
  heroText: "Xem các đội khác nhau giữ tài khoản riêng biệt và ngăn nắp như thế nào.",
  readMore: "Đọc thêm",
  startFree: "Bắt đầu miễn phí",
  howTitle: "DiceLogin giúp gì",
  rulesBefore: "Hãy tuân thủ quy định của mọi trang bạn dùng. Không được dùng DiceLogin để lừa đảo, spam hay lách lệnh cấm — xem ",
  rulesLink: "Chính sách sử dụng chấp nhận được (tiếng Anh)",
  rulesAfter: ".",
  items: {
    "e-commerce": {
      metaTitle: "DiceLogin cho người bán thương mại điện tử",
      intro: "Giữ mỗi cửa hàng, khu vực và tài khoản sàn trong một hồ sơ riêng với proxy và đăng nhập riêng.",
      how: [
        "Mỗi cửa hàng hoặc khu vực một hồ sơ, mỗi hồ sơ một proxy ở khu vực đó",
        "Nhân viên chỉ được truy cập cửa hàng họ phụ trách — không phải tất cả",
        "Khóa hồ sơ ngăn hai người cùng làm trong một tài khoản",
      ],
    },
    "social-media": {
      metaTitle: "DiceLogin cho đội mạng xã hội",
      intro: "Mỗi tài khoản thương hiệu luôn đăng nhập sẵn trong hồ sơ riêng. Nhóm của bạn mở tài khoản cần dùng và bắt tay vào việc.",
      how: ["Mỗi tài khoản khách hàng một hồ sơ, nhóm theo khách hàng", "Manager chỉ thấy nhóm của khách hàng mình", "Nhật ký hoạt động cho biết ai đã mở tài khoản nào"],
    },
    ads: {
      metaTitle: "DiceLogin cho vận hành quảng cáo",
      intro: "Tài khoản quảng cáo thường thuộc về nhiều doanh nghiệp khác nhau. Hồ sơ giữ đăng nhập và cài đặt của chúng tách biệt.",
      how: [
        "Hồ sơ riêng cho tài khoản quảng cáo và thanh toán của từng doanh nghiệp",
        "Giao hồ sơ cho đồng nghiệp mà không cần chia sẻ mật khẩu",
        "Mở hồ sơ bằng script để tự động thu thập báo cáo",
      ],
    },
    affiliate: {
      metaTitle: "DiceLogin cho tiếp thị liên kết",
      intro: "Xem trang của bạn như khách truy cập ở nước khác, và giữ tài khoản mỗi mạng trong một hồ sơ riêng.",
      how: ["Mỗi hồ sơ một proxy để xem trang từ khu vực khác", "Ngôn ngữ và user agent đặt riêng cho từng hồ sơ", "Nhóm theo mạng hoặc chiến dịch"],
    },
    agencies: {
      metaTitle: "DiceLogin cho agency",
      intro: "Agency phải xoay xở với nhiều khách hàng và nhiều nhân sự. DiceLogin giữ cả hai ngăn nắp.",
      how: ["Mỗi khách hàng một nhóm, phân quyền theo nhóm", "Vai trò cho chủ sở hữu, trưởng nhóm và nhân viên", "Thiết bị đã đăng nhập và nhật ký hoạt động để bạn yên tâm"],
    },
  },
};

const pt: UseCasesWords = {
  title: "Casos de uso de multicontas",
  description: "Como vendedores, equipes de redes sociais, operações de anúncios, afiliados e agências gerenciam muitas contas com segurança no DiceLogin.",
  eyebrow: "Casos de uso",
  heroTitle: "Feito para quem gerencia muitas contas",
  heroText: "Veja como equipes diferentes mantêm suas contas separadas e organizadas.",
  readMore: "Leia mais",
  startFree: "Comece grátis",
  howTitle: "Como ajuda",
  rulesBefore: "Siga as regras de cada site que você usa. O DiceLogin não pode ser usado para fraude, spam ou para contornar um banimento — veja a ",
  rulesLink: "Política de Uso Aceitável (em inglês)",
  rulesAfter: ".",
  items: {
    "e-commerce": {
      metaTitle: "DiceLogin para vendedores de e-commerce",
      intro: "Mantenha cada loja, região e conta de marketplace em um perfil próprio, com proxy e logins próprios.",
      how: [
        "Um perfil por loja ou região, cada um com um proxy daquela região",
        "Dê à equipe acesso às lojas que cada um cuida — não a todas",
        "O bloqueio de perfil impede que duas pessoas trabalhem na mesma conta ao mesmo tempo",
      ],
    },
    "social-media": {
      metaTitle: "DiceLogin para equipes de redes sociais",
      intro: "Cada conta de marca fica conectada no seu próprio perfil. Sua equipe abre a conta de que precisa e começa a trabalhar.",
      how: ["Um perfil por conta de cliente, agrupado por cliente", "Managers veem só os grupos dos seus clientes", "O log de auditoria mostra quem abriu cada conta"],
    },
    ads: {
      metaTitle: "DiceLogin para operações de anúncios",
      intro: "Contas de anúncios muitas vezes pertencem a empresas diferentes. Os perfis mantêm seus logins e configurações separados.",
      how: [
        "Perfis separados para as contas de anúncios e de cobrança de cada empresa",
        "Passe um perfil a um colega sem compartilhar a senha",
        "Inicie perfis a partir de scripts para coletar relatórios automaticamente",
      ],
    },
    affiliate: {
      metaTitle: "DiceLogin para afiliados",
      intro: "Veja suas páginas como os visitantes de outros países as veem e mantenha a conta de cada rede em seu próprio perfil.",
      how: ["Um proxy por perfil para ver páginas de outra região", "Idioma e user agent definidos por perfil", "Grupos por rede ou campanha"],
    },
    agencies: {
      metaTitle: "DiceLogin para agências",
      intro: "Agências lidam com muitos clientes e muitas pessoas. O DiceLogin mantém ambos organizados.",
      how: ["Um grupo por cliente, com acesso da equipe por grupo", "Funções para donos, líderes de equipe e colaboradores", "Dispositivos conectados e log de auditoria para sua tranquilidade"],
    },
  },
};

const es: UseCasesWords = {
  title: "Casos de uso de multicuentas",
  description: "Cómo vendedores, equipos de redes sociales, operaciones de anuncios, afiliados y agencias gestionan muchas cuentas de forma segura con DiceLogin.",
  eyebrow: "Casos de uso",
  heroTitle: "Hecho para quienes gestionan muchas cuentas",
  heroText: "Mira cómo distintos equipos mantienen sus cuentas separadas y en orden.",
  readMore: "Leer más",
  startFree: "Empieza gratis",
  howTitle: "Cómo ayuda",
  rulesBefore: "Respeta las reglas de cada sitio que uses. DiceLogin no debe usarse para fraude, spam ni para saltarse un bloqueo; consulta la ",
  rulesLink: "Política de uso aceptable (en inglés)",
  rulesAfter: ".",
  items: {
    "e-commerce": {
      metaTitle: "DiceLogin para vendedores de e-commerce",
      intro: "Mantén cada tienda, región y cuenta de marketplace en su propio perfil, con su proxy y sus sesiones.",
      how: [
        "Un perfil por tienda o región, cada uno con un proxy de esa región",
        "Da al personal acceso solo a las tiendas que gestiona, no a todas",
        "El bloqueo de perfiles evita que dos personas trabajen a la vez en la misma cuenta",
      ],
    },
    "social-media": {
      metaTitle: "DiceLogin para equipos de redes sociales",
      intro: "Cada cuenta de marca sigue con la sesión iniciada en su propio perfil. Tu equipo abre la cuenta que necesita y se pone a trabajar.",
      how: ["Un perfil por cuenta de cliente, agrupado por cliente", "Los Managers solo ven los grupos de sus clientes", "El registro de actividad muestra quién abrió cada cuenta"],
    },
    ads: {
      metaTitle: "DiceLogin para operaciones de anuncios",
      intro: "Las cuentas publicitarias suelen pertenecer a empresas distintas. Los perfiles mantienen separados sus accesos y ajustes.",
      how: [
        "Perfiles separados para las cuentas publicitarias y de facturación de cada empresa",
        "Pasa un perfil a un compañero sin compartir la contraseña",
        "Inicia perfiles desde scripts para recopilar informes automáticamente",
      ],
    },
    affiliate: {
      metaTitle: "DiceLogin para marketing de afiliados",
      intro: "Ve tus páginas como las ven los visitantes de otros países y mantén la cuenta de cada red en su propio perfil.",
      how: ["Un proxy por perfil para ver páginas desde otra región", "Idioma y user agent definidos por perfil", "Grupos por red o campaña"],
    },
    agencies: {
      metaTitle: "DiceLogin para agencias",
      intro: "Las agencias manejan muchos clientes y muchas personas. DiceLogin mantiene ambos en orden.",
      how: ["Un grupo por cliente, con acceso del equipo por grupo", "Roles para propietarios, jefes de equipo y personal", "Dispositivos con sesión y registro de actividad para tu tranquilidad"],
    },
  },
};

export const USE_CASES_PAGE: Record<Locale, UseCasesWords> = { en, ru, zh, vi, pt, es };
