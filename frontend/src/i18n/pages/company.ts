import type { Locale } from "../config";

// The about (/about) and contact (/contact) pages in every language, with the
// Custom plan form. {email} is filled in.

const en = {
  about: {
    title: "About",
    description: "Why we build DiceLogin.",
    eyebrow: "About",
    heroTitle: "Built for people who live in many accounts",
    heroText:
      "Sellers, marketers, agencies and support teams sign in to dozens of accounts every day. DiceLogin keeps each one in its own clean browser and makes sharing them with a team safe.",
    imageAlt: "The DiceLogin team at work",
    values: [
      { title: "Honest software", text: "We describe what DiceLogin does today — no promises it can't keep." },
      { title: "Your data is yours", text: "Passwords, cookies and proxy passwords are stored encrypted. We never sell your data." },
      { title: "Used responsibly", text: "DiceLogin is for managing accounts you're allowed to manage. We close accounts used for fraud or abuse." },
    ],
  },
  contact: {
    title: "Contact",
    description: "Get help or talk to the DiceLogin team.",
    eyebrow: "Contact",
    heroTitle: "We're here to help",
    heroText: "Questions about DiceLogin, your plan or your team — get in touch.",
    emailTitle: "Email us",
    emailNote: "We usually answer within one business day.",
    ticketTitle: "Support ticket",
    ticketText: "Signed in? Open a ticket from your account and follow the answer there.",
    docsTitle: "Documentation",
    docsText: "Guides for profiles, proxies, teams and the Local API.",
    customTitle: "Need a Custom plan?",
    customText:
      "More profiles or team members than our plans go to? Tell us your size and we'll send you a price made for it — with storage, API limits and payment terms to suit you.",
    abuseBefore: "Seen DiceLogin used for fraud, spam or to harm someone? ",
    abuseLink: "Report abuse",
    abuseAfter: ".",
  },
  form: {
    thanks: "Thank you — we'll be in touch",
    thanksText: "We usually answer within one business day with a price made for your size.",
    email: "Your email",
    emailHint: "The one you use (or will use) for DiceLogin.",
    name: "Your name",
    company: "Company (optional)",
    profiles: "Profiles you need",
    members: "Team members",
    message: "Anything else? (optional)",
    messagePlaceholder: "What you use DiceLogin for, storage or API needs, how you'd like to pay.",
    submit: "Ask for a price",
  },
};

export type CompanyWords = typeof en;
export type CustomPlanWords = CompanyWords["form"];

const ru: CompanyWords = {
  about: {
    title: "О нас",
    description: "Зачем мы делаем DiceLogin.",
    eyebrow: "О нас",
    heroTitle: "Для тех, кто живёт во множестве аккаунтов",
    heroText:
      "Продавцы, маркетологи, агентства и службы поддержки каждый день входят в десятки аккаунтов. DiceLogin держит каждый в своём чистом браузере и делает работу с командой безопасной.",
    imageAlt: "Команда DiceLogin за работой",
    values: [
      { title: "Честный софт", text: "Мы описываем то, что DiceLogin умеет сегодня, — без обещаний, которые он не сдержит." },
      { title: "Ваши данные — ваши", text: "Пароли, cookie и пароли прокси хранятся в зашифрованном виде. Мы никогда не продаём ваши данные." },
      { title: "Ответственное использование", text: "DiceLogin — для управления аккаунтами, которыми вам разрешено управлять. Аккаунты, используемые для мошенничества или злоупотреблений, мы закрываем." },
    ],
  },
  contact: {
    title: "Контакты",
    description: "Получите помощь или свяжитесь с командой DiceLogin.",
    eyebrow: "Контакты",
    heroTitle: "Мы готовы помочь",
    heroText: "Вопросы о DiceLogin, вашем тарифе или команде — напишите нам.",
    emailTitle: "Напишите нам",
    emailNote: "Обычно мы отвечаем в течение одного рабочего дня.",
    ticketTitle: "Обращение в поддержку",
    ticketText: "Вы вошли в аккаунт? Создайте обращение в личном кабинете и следите за ответом там.",
    docsTitle: "Документация",
    docsText: "Руководства по профилям, прокси, командам и Local API (на английском).",
    customTitle: "Нужен индивидуальный тариф?",
    customText:
      "Нужно больше профилей или участников, чем в наших тарифах? Расскажите о своём масштабе, и мы пришлём цену именно для вас — с подходящим хранилищем, лимитами API и условиями оплаты.",
    abuseBefore: "Видели, как DiceLogin используют для мошенничества, спама или чтобы навредить кому-то? ",
    abuseLink: "Сообщите о нарушении",
    abuseAfter: ".",
  },
  form: {
    thanks: "Спасибо — мы свяжемся с вами",
    thanksText: "Обычно мы отвечаем в течение одного рабочего дня и присылаем цену под ваш масштаб.",
    email: "Ваш email",
    emailHint: "Тот, который вы используете (или будете использовать) в DiceLogin.",
    name: "Ваше имя",
    company: "Компания (необязательно)",
    profiles: "Сколько нужно профилей",
    members: "Участники команды",
    message: "Что-то ещё? (необязательно)",
    messagePlaceholder: "Для чего вы используете DiceLogin, нужны ли хранилище или API, как вам удобно платить.",
    submit: "Запросить цену",
  },
};

const zh: CompanyWords = {
  about: {
    title: "关于我们",
    description: "我们为什么打造 DiceLogin。",
    eyebrow: "关于我们",
    heroTitle: "为每天穿梭于多个账号的人而打造",
    heroText: "卖家、营销人员、代理机构和客服团队每天都要登录几十个账号。DiceLogin 让每个账号都在独立、干净的浏览器中运行，并让团队共享变得安全。",
    imageAlt: "工作中的 DiceLogin 团队",
    values: [
      { title: "诚实的软件", text: "我们只介绍 DiceLogin 现在能做到的事——不做无法兑现的承诺。" },
      { title: "你的数据属于你", text: "密码、Cookie 和代理密码均加密存储。我们绝不出售你的数据。" },
      { title: "负责任地使用", text: "DiceLogin 用于管理你有权管理的账号。用于欺诈或滥用的账号会被我们关闭。" },
    ],
  },
  contact: {
    title: "联系我们",
    description: "获取帮助，或与 DiceLogin 团队交流。",
    eyebrow: "联系我们",
    heroTitle: "我们随时为你提供帮助",
    heroText: "关于 DiceLogin、你的套餐或团队的问题——欢迎联系我们。",
    emailTitle: "发送邮件",
    emailNote: "我们通常会在一个工作日内回复。",
    ticketTitle: "支持工单",
    ticketText: "已登录？在你的账户中提交工单，并在那里查看回复。",
    docsTitle: "文档",
    docsText: "关于配置文件、代理、团队和本地 API 的指南（英文）。",
    customTitle: "需要定制套餐？",
    customText: "需要的配置文件或团队成员超出了我们的套餐？告诉我们你的规模，我们会为你单独报价——存储、API 限额和付款方式都可按需调整。",
    abuseBefore: "发现有人用 DiceLogin 进行欺诈、发送垃圾信息或伤害他人？",
    abuseLink: "举报滥用",
    abuseAfter: "。",
  },
  form: {
    thanks: "谢谢——我们会尽快联系你",
    thanksText: "我们通常会在一个工作日内回复，并给出适合你规模的报价。",
    email: "你的邮箱",
    emailHint: "你在 DiceLogin 使用（或将要使用）的邮箱。",
    name: "你的名字",
    company: "公司（可选）",
    profiles: "需要的配置文件数",
    members: "团队成员数",
    message: "还有其他需求吗？（可选）",
    messagePlaceholder: "你用 DiceLogin 做什么、对存储或 API 的需求、希望的付款方式。",
    submit: "获取报价",
  },
};

const vi: CompanyWords = {
  about: {
    title: "Giới thiệu",
    description: "Vì sao chúng tôi xây dựng DiceLogin.",
    eyebrow: "Giới thiệu",
    heroTitle: "Dành cho những người sống giữa nhiều tài khoản",
    heroText:
      "Người bán, marketer, agency và đội hỗ trợ đăng nhập hàng chục tài khoản mỗi ngày. DiceLogin giữ mỗi tài khoản trong một trình duyệt sạch riêng và giúp chia sẻ với nhóm một cách an toàn.",
    imageAlt: "Đội ngũ DiceLogin đang làm việc",
    values: [
      { title: "Phần mềm trung thực", text: "Chúng tôi mô tả những gì DiceLogin làm được hôm nay — không hứa điều không giữ được." },
      { title: "Dữ liệu là của bạn", text: "Mật khẩu, cookie và mật khẩu proxy được lưu mã hóa. Chúng tôi không bao giờ bán dữ liệu của bạn." },
      { title: "Sử dụng có trách nhiệm", text: "DiceLogin dùng để quản lý những tài khoản bạn được phép quản lý. Chúng tôi đóng các tài khoản dùng để lừa đảo hoặc lạm dụng." },
    ],
  },
  contact: {
    title: "Liên hệ",
    description: "Nhận hỗ trợ hoặc trao đổi với đội ngũ DiceLogin.",
    eyebrow: "Liên hệ",
    heroTitle: "Chúng tôi luôn sẵn sàng hỗ trợ",
    heroText: "Có câu hỏi về DiceLogin, gói của bạn hay nhóm của bạn — hãy liên hệ với chúng tôi.",
    emailTitle: "Gửi email",
    emailNote: "Chúng tôi thường trả lời trong vòng một ngày làm việc.",
    ticketTitle: "Yêu cầu hỗ trợ",
    ticketText: "Đã đăng nhập? Mở yêu cầu từ tài khoản của bạn và theo dõi câu trả lời ở đó.",
    docsTitle: "Tài liệu",
    docsText: "Hướng dẫn về hồ sơ, proxy, nhóm và Local API (tiếng Anh).",
    customTitle: "Cần gói Custom?",
    customText:
      "Cần nhiều hồ sơ hoặc thành viên hơn các gói của chúng tôi? Cho chúng tôi biết quy mô của bạn và chúng tôi sẽ gửi mức giá dành riêng cho bạn — với dung lượng, giới hạn API và điều khoản thanh toán phù hợp.",
    abuseBefore: "Thấy DiceLogin bị dùng để lừa đảo, spam hoặc gây hại cho ai đó? ",
    abuseLink: "Báo cáo lạm dụng",
    abuseAfter: ".",
  },
  form: {
    thanks: "Cảm ơn bạn — chúng tôi sẽ sớm liên hệ",
    thanksText: "Chúng tôi thường trả lời trong vòng một ngày làm việc với mức giá phù hợp quy mô của bạn.",
    email: "Email của bạn",
    emailHint: "Email bạn dùng (hoặc sẽ dùng) cho DiceLogin.",
    name: "Tên của bạn",
    company: "Công ty (không bắt buộc)",
    profiles: "Số hồ sơ bạn cần",
    members: "Thành viên nhóm",
    message: "Còn gì khác không? (không bắt buộc)",
    messagePlaceholder: "Bạn dùng DiceLogin để làm gì, nhu cầu dung lượng hoặc API, bạn muốn thanh toán thế nào.",
    submit: "Yêu cầu báo giá",
  },
};

const pt: CompanyWords = {
  about: {
    title: "Sobre",
    description: "Por que criamos o DiceLogin.",
    eyebrow: "Sobre",
    heroTitle: "Feito para quem vive em muitas contas",
    heroText:
      "Vendedores, profissionais de marketing, agências e equipes de suporte entram em dezenas de contas todos os dias. O DiceLogin mantém cada uma em seu próprio navegador limpo e torna seguro compartilhá-las com a equipe.",
    imageAlt: "A equipe do DiceLogin trabalhando",
    values: [
      { title: "Software honesto", text: "Descrevemos o que o DiceLogin faz hoje — sem promessas que ele não pode cumprir." },
      { title: "Seus dados são seus", text: "Senhas, cookies e senhas de proxy são guardados criptografados. Nunca vendemos seus dados." },
      { title: "Uso responsável", text: "O DiceLogin serve para gerenciar contas que você tem permissão para gerenciar. Encerramos contas usadas para fraude ou abuso." },
    ],
  },
  contact: {
    title: "Contato",
    description: "Peça ajuda ou fale com a equipe do DiceLogin.",
    eyebrow: "Contato",
    heroTitle: "Estamos aqui para ajudar",
    heroText: "Dúvidas sobre o DiceLogin, seu plano ou sua equipe — fale com a gente.",
    emailTitle: "Envie um e-mail",
    emailNote: "Costumamos responder em até um dia útil.",
    ticketTitle: "Chamado de suporte",
    ticketText: "Já entrou na conta? Abra um chamado pela sua conta e acompanhe a resposta lá.",
    docsTitle: "Documentação",
    docsText: "Guias sobre perfis, proxies, equipes e a Local API (em inglês).",
    customTitle: "Precisa de um plano Custom?",
    customText:
      "Precisa de mais perfis ou membros do que nossos planos oferecem? Conte o tamanho da sua operação e enviaremos um preço feito para você — com armazenamento, limites de API e condições de pagamento sob medida.",
    abuseBefore: "Viu o DiceLogin sendo usado para fraude, spam ou para prejudicar alguém? ",
    abuseLink: "Denuncie abuso",
    abuseAfter: ".",
  },
  form: {
    thanks: "Obrigado — entraremos em contato",
    thanksText: "Costumamos responder em até um dia útil com um preço feito para o seu tamanho.",
    email: "Seu e-mail",
    emailHint: "O que você usa (ou vai usar) no DiceLogin.",
    name: "Seu nome",
    company: "Empresa (opcional)",
    profiles: "Perfis de que você precisa",
    members: "Membros da equipe",
    message: "Algo mais? (opcional)",
    messagePlaceholder: "Para que você usa o DiceLogin, necessidades de armazenamento ou API, como prefere pagar.",
    submit: "Pedir um preço",
  },
};

const es: CompanyWords = {
  about: {
    title: "Sobre nosotros",
    description: "Por qué creamos DiceLogin.",
    eyebrow: "Sobre nosotros",
    heroTitle: "Hecho para quienes viven entre muchas cuentas",
    heroText:
      "Vendedores, profesionales del marketing, agencias y equipos de soporte inician sesión en decenas de cuentas cada día. DiceLogin mantiene cada una en su propio navegador limpio y hace que compartirlas con un equipo sea seguro.",
    imageAlt: "El equipo de DiceLogin trabajando",
    values: [
      { title: "Software honesto", text: "Describimos lo que DiceLogin hace hoy, sin promesas que no pueda cumplir." },
      { title: "Tus datos son tuyos", text: "Las contraseñas, las cookies y las contraseñas de los proxies se guardan cifradas. Nunca vendemos tus datos." },
      { title: "Uso responsable", text: "DiceLogin sirve para gestionar cuentas que tienes permiso para gestionar. Cerramos las cuentas usadas para fraude o abuso." },
    ],
  },
  contact: {
    title: "Contacto",
    description: "Pide ayuda o habla con el equipo de DiceLogin.",
    eyebrow: "Contacto",
    heroTitle: "Estamos aquí para ayudarte",
    heroText: "Preguntas sobre DiceLogin, tu plan o tu equipo: escríbenos.",
    emailTitle: "Escríbenos",
    emailNote: "Solemos responder en un día hábil.",
    ticketTitle: "Ticket de soporte",
    ticketText: "¿Has iniciado sesión? Abre un ticket desde tu cuenta y sigue la respuesta allí.",
    docsTitle: "Documentación",
    docsText: "Guías sobre perfiles, proxies, equipos y la Local API (en inglés).",
    customTitle: "¿Necesitas un plan Custom?",
    customText:
      "¿Necesitas más perfiles o miembros de los que incluyen nuestros planes? Cuéntanos tu tamaño y te enviaremos un precio hecho a tu medida, con almacenamiento, límites de API y condiciones de pago que te convengan.",
    abuseBefore: "¿Has visto DiceLogin usado para fraude, spam o para dañar a alguien? ",
    abuseLink: "Denuncia un abuso",
    abuseAfter: ".",
  },
  form: {
    thanks: "Gracias, nos pondremos en contacto",
    thanksText: "Solemos responder en un día hábil con un precio hecho para tu tamaño.",
    email: "Tu email",
    emailHint: "El que usas (o usarás) en DiceLogin.",
    name: "Tu nombre",
    company: "Empresa (opcional)",
    profiles: "Perfiles que necesitas",
    members: "Miembros del equipo",
    message: "¿Algo más? (opcional)",
    messagePlaceholder: "Para qué usas DiceLogin, necesidades de almacenamiento o API, cómo prefieres pagar.",
    submit: "Pedir un precio",
  },
};

export const COMPANY_PAGES: Record<Locale, CompanyWords> = { en, ru, zh, vi, pt, es };
