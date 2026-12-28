import { FEATURES } from "@/content/site";
import type { Locale } from "../config";

// The features pages (/features and /features/[slug]) in every language. The
// titles and one-line summaries live in messages (features); here are the page
// words and each feature's intro and points. {title} is filled in.

type Point = { title: string; text: string };
type Item = { intro: string; points: Point[] };

const en = {
  title: "Antidetect browser features",
  description: "Separate browser profiles with their own fingerprints, a proxy per profile, team roles, automation and extensions — everything in DiceLogin.",
  eyebrow: "Features",
  heroTitle: "Everything you need to run many accounts",
  heroText: "Separate profiles, a proxy for each, safe sharing with your team and automation when you need it.",
  details: "Details",
  tryFree: "Try it free",
  inTheApp: "In the app",
  shotAlt: "{title} in the DiceLogin app",
  more: "More features",
  learnMore: "Learn more",
  items: Object.fromEntries(FEATURES.map((f) => [f.slug, { intro: f.intro, points: f.points }])) as Record<string, Item>,
};

export type FeaturesWords = typeof en;

const ru: FeaturesWords = {
  title: "Возможности антидетект-браузера",
  description: "Отдельные профили браузера со своими отпечатками, прокси для каждого профиля, роли в команде, автоматизация и расширения — всё в DiceLogin.",
  eyebrow: "Возможности",
  heroTitle: "Всё, что нужно для работы со множеством аккаунтов",
  heroText: "Отдельные профили, свой прокси для каждого, безопасный доступ для команды и автоматизация, когда она нужна.",
  details: "Подробнее",
  tryFree: "Попробовать бесплатно",
  inTheApp: "В приложении",
  shotAlt: "{title} в приложении DiceLogin",
  more: "Другие возможности",
  learnMore: "Подробнее",
  items: {
    "browser-profiles": {
      intro: "Профиль — это полноценный отдельный браузер. Откройте десять профилей рядом, и у каждого будет своё хранилище, свои входы в аккаунты и свои настройки отпечатка.",
      points: [
        { title: "Полностью отдельное хранилище", text: "Cookie, local storage, кэш, история и сохранённые сайты остаются внутри профиля." },
        { title: "Два движка браузера", text: "Выбирайте для каждого профиля: DiceCore (Chromium) или DiceFox (Firefox)." },
        { title: "User agent и язык", text: "Задайте user agent, язык браузера и политику WebRTC IP для каждого профиля." },
        { title: "Стартовые страницы и аккаунты", text: "Сохраните сайты и аккаунты, с которыми открывается профиль, — работа начинается в один клик." },
        { title: "Перенос старых данных", text: "Импортируйте в профиль cookie или данные существующего браузера." },
        { title: "Корзина и восстановление", text: "Удалённые профили ждут в корзине, так что ошибку можно отменить." },
      ],
    },
    proxies: {
      intro: "Дайте каждому профилю свой сетевой маршрут. DiceLogin сам подставляет пароли прокси, и браузер их не спрашивает.",
      points: [
        { title: "HTTP, HTTPS, SOCKS5", text: "С логином и паролем или без них." },
        { title: "Сохранённый список прокси", text: "Храните прокси в одном месте, проверяйте их и назначайте сразу многим профилям." },
        { title: "Массовый импорт", text: "Вставьте список в привычных форматах host:port:user:pass." },
        { title: "Проверка перед работой", text: "Узнайте, отвечает ли прокси и какой у него внешний IP, ещё до открытия профиля." },
        {
          title: "Часовой пояс и местоположение — по прокси",
          text: "При каждом открытии профиля DiceLogin определяет, где находится прокси, и подстраивает часовой пояс, местоположение и (по желанию) язык.",
        },
        { title: "Защита WebRTC", text: "WebRTC не покажет ваш настоящий IP рядом с прокси." },
        { title: "Шифрование при хранении", text: "Пароли прокси хранятся на наших серверах в зашифрованном виде." },
      ],
    },
    team: {
      intro: "Делитесь профилями с командой, не раскрывая паролей. Каждый входит под своим аккаунтом и видит только то, что вы разрешили.",
      points: [
        { title: "Роли", text: "Owner, Admin, Manager и Member — от полного контроля до одного лишь открытия профилей." },
        { title: "Доступ по группам", text: "Manager и Member видят только те группы профилей, которые вы им дали." },
        { title: "Один человек за раз", text: "Открытый профиль закреплён за тем, кто в нём работает, поэтому два человека никогда не столкнутся." },
        { title: "Журнал действий", text: "Видно, кто что создал, открыл, изменил или удалил — и когда." },
        { title: "Устройства со входом", text: "Все устройства, на которых выполнен вход в ваш аккаунт; незнакомые можно отключить." },
        { title: "Много команд, один вход", text: "Работайте в своём аккаунте и в командах, куда вас пригласили, и переключайтесь в один клик." },
      ],
    },
    organize: {
      intro: "Когда аккаунтов много, важен порядок. Группы и теги помогают быстро найти любой профиль.",
      points: [
        { title: "Группы", text: "Разделяйте профили по клиентам, проектам или платформам — и управляйте доступом команды по группам." },
        { title: "Теги", text: "Добавляйте сколько угодно тегов и фильтруйте по ним." },
        { title: "Поиск и фильтры", text: "Находите профиль по имени, заметке, группе или тегу." },
        { title: "Массовые действия", text: "Перемещайте, помечайте тегами, назначайте прокси или удаляйте сразу много профилей." },
      ],
    },
    automation: {
      intro: "Local API работает на вашем компьютере, пока открыт DiceLogin. Скрипт просит его запустить профиль и получает адрес отладки для подключения.",
      points: [
        { title: "Работает с вашими инструментами", text: "Puppeteer, Playwright, Selenium — всё, что понимает Chrome DevTools Protocol." },
        { title: "Только локально", text: "Слушает 127.0.0.1 и требует API-ключ, созданный в приложении." },
        { title: "Простой HTTP", text: "Список, запуск и остановка профилей обычными HTTP-запросами." },
        { title: "Те же правила, что в приложении", text: "Роли команды и блокировки профилей действуют и для скриптов." },
        { title: "Профили DiceCore", text: "Сейчас автоматизация работает с профилями Chromium (DiceCore)." },
      ],
    },
    extensions: {
      intro: "Загрузите расширение один раз и решите, каким группам профилей оно нужно. DiceLogin подключает его при каждом открытии этих профилей.",
      points: [
        { title: "Chrome и Firefox", text: "Расширения из Chrome Web Store и подписанные дополнения Firefox." },
        { title: "По группам", text: "Включите расширение для всех профилей или только для выбранных групп." },
        { title: "Сохраняет свой ID", text: "У расширения остаётся исходный ID из магазина, поэтому его настройки и входы работают." },
      ],
    },
  },
};

const zh: FeaturesWords = {
  title: "反检测浏览器功能",
  description: "独立的浏览器配置文件和各自的指纹、每个配置文件单独的代理、团队角色、自动化和扩展——DiceLogin 一应俱全。",
  eyebrow: "功能",
  heroTitle: "管理多个账号所需的一切",
  heroText: "独立的配置文件、各自的代理、安全的团队共享，以及在需要时的自动化。",
  details: "详情",
  tryFree: "免费试用",
  inTheApp: "应用内效果",
  shotAlt: "DiceLogin 应用中的{title}",
  more: "更多功能",
  learnMore: "了解更多",
  items: {
    "browser-profiles": {
      intro: "配置文件就是一个完整、独立的浏览器。并排打开十个，每个都有自己的存储、自己的登录状态和自己的身份设置。",
      points: [
        { title: "完全独立的存储", text: "Cookie、本地存储、缓存、历史记录和已保存的网站都只留在该配置文件内。" },
        { title: "两种浏览器内核", text: "按配置文件选择：DiceCore（Chromium）或 DiceFox（Firefox）。" },
        { title: "用户代理和语言", text: "为每个配置文件设置用户代理、浏览器语言和 WebRTC IP 策略。" },
        { title: "起始页和账号", text: "保存配置文件打开时要加载的网站和账号，一键开始工作。" },
        { title: "导入旧数据", text: "把 Cookie 或现有浏览器的数据导入配置文件。" },
        { title: "回收站和恢复", text: "删除的配置文件会先进入回收站，误删也能撤销。" },
      ],
    },
    proxies: {
      intro: "为每个配置文件分配独立的网络线路。DiceLogin 会替你处理代理密码，浏览器不会再弹窗询问。",
      points: [
        { title: "HTTP、HTTPS、SOCKS5", text: "可带或不带用户名和密码。" },
        { title: "已保存的代理列表", text: "集中管理代理，检测可用性，并一次分配给多个配置文件。" },
        { title: "批量导入", text: "粘贴常见的 host:port:user:pass 格式列表即可。" },
        { title: "用前先检测", text: "打开配置文件前，先查看代理是否可用以及它的出口 IP。" },
        { title: "时区和位置跟随代理", text: "每次打开配置文件时，DiceLogin 会判断代理所在地，并相应设置时区、位置以及（可选的）语言。" },
        { title: "WebRTC 防护", text: "防止 WebRTC 在代理之外暴露你的真实 IP 地址。" },
        { title: "加密存储", text: "代理密码在我们的服务器上加密保存。" },
      ],
    },
    team: {
      intro: "与团队共享配置文件，而无需共享密码。每个人用自己的账号登录，只能看到你允许的内容。",
      points: [
        { title: "角色", text: "Owner、Admin、Manager 和 Member——从完全控制到只能打开配置文件。" },
        { title: "按分组授权", text: "Manager 和 Member 只能看到你分配给他们的配置文件分组。" },
        { title: "同一时间仅一人", text: "已打开的配置文件会锁定给正在使用的人，两个人永远不会冲突。" },
        { title: "审计日志", text: "查看谁在何时创建、打开、修改或删除了什么。" },
        { title: "已登录设备", text: "查看所有登录你账号的设备，并退出你不认识的设备。" },
        { title: "多个团队，一次登录", text: "在自己的账号和受邀加入的团队之间一键切换。" },
      ],
    },
    organize: {
      intro: "管理大量账号时，秩序很重要。分组和标签让每个配置文件都容易找到。",
      points: [
        { title: "分组", text: "按客户、项目或平台为配置文件分组，并按分组控制团队访问。" },
        { title: "标签", text: "添加任意数量的标签，并按标签筛选。" },
        { title: "搜索和筛选", text: "按名称、备注、分组或标签查找配置文件。" },
        { title: "批量操作", text: "一次移动、打标签、分配代理或删除多个配置文件。" },
      ],
    },
    automation: {
      intro: "DiceLogin 打开时，本地 API 会在你的电脑上运行。你的脚本请求它启动配置文件，并获得一个可连接的调试地址。",
      points: [
        { title: "兼容你的工具", text: "Puppeteer、Playwright、Selenium——任何支持 Chrome DevTools Protocol 的工具。" },
        { title: "仅限本机", text: "监听 127.0.0.1，并需要你在应用中创建的 API 密钥。" },
        { title: "简单的 HTTP", text: "用普通 HTTP 请求列出、启动和停止配置文件。" },
        { title: "与应用相同的规则", text: "团队角色和配置文件锁同样适用于脚本。" },
        { title: "DiceCore 配置文件", text: "目前自动化支持 Chromium（DiceCore）配置文件。" },
      ],
    },
    extensions: {
      intro: "扩展只需上传一次，然后决定哪些配置文件分组使用它。每次打开这些配置文件时，DiceLogin 都会自动加载。",
      points: [
        { title: "Chrome 和 Firefox", text: "Chrome 应用商店扩展和已签名的 Firefox 附加组件。" },
        { title: "按分组启用", text: "为所有配置文件或仅为选定分组启用扩展。" },
        { title: "保留原始 ID", text: "扩展保留商店中的原始 ID，因此其设置和登录照常可用。" },
      ],
    },
  },
};

const vi: FeaturesWords = {
  title: "Tính năng trình duyệt antidetect",
  description: "Hồ sơ trình duyệt riêng biệt với vân tay riêng, proxy cho từng hồ sơ, vai trò trong nhóm, tự động hóa và tiện ích — tất cả trong DiceLogin.",
  eyebrow: "Tính năng",
  heroTitle: "Mọi thứ bạn cần để chạy nhiều tài khoản",
  heroText: "Hồ sơ riêng biệt, mỗi hồ sơ một proxy, chia sẻ an toàn với nhóm và tự động hóa khi bạn cần.",
  details: "Chi tiết",
  tryFree: "Dùng thử miễn phí",
  inTheApp: "Trong ứng dụng",
  shotAlt: "{title} trong ứng dụng DiceLogin",
  more: "Tính năng khác",
  learnMore: "Tìm hiểu thêm",
  items: {
    "browser-profiles": {
      intro: "Một hồ sơ là một trình duyệt hoàn chỉnh và riêng biệt. Mở mười hồ sơ cạnh nhau, mỗi hồ sơ có bộ nhớ, đăng nhập và cài đặt nhận dạng của riêng nó.",
      points: [
        { title: "Bộ nhớ hoàn toàn riêng", text: "Cookie, local storage, bộ nhớ đệm, lịch sử và trang đã lưu đều nằm trong hồ sơ." },
        { title: "Hai lõi trình duyệt", text: "Chọn cho từng hồ sơ: DiceCore (Chromium) hoặc DiceFox (Firefox)." },
        { title: "User agent và ngôn ngữ", text: "Đặt user agent, ngôn ngữ trình duyệt và chính sách WebRTC IP cho từng hồ sơ." },
        { title: "Trang khởi động và tài khoản", text: "Lưu các trang và tài khoản mà hồ sơ mở sẵn, để bắt đầu làm việc chỉ với một cú nhấp." },
        { title: "Mang dữ liệu cũ vào", text: "Nhập cookie hoặc dữ liệu của một trình duyệt có sẵn vào hồ sơ." },
        { title: "Thùng rác và khôi phục", text: "Hồ sơ đã xóa nằm trong thùng rác, nên có thể hoàn tác khi lỡ tay." },
      ],
    },
    proxies: {
      intro: "Cho mỗi hồ sơ một đường mạng riêng. DiceLogin tự xử lý mật khẩu proxy, nên trình duyệt không bao giờ hỏi.",
      points: [
        { title: "HTTP, HTTPS, SOCKS5", text: "Có hoặc không có tên người dùng và mật khẩu." },
        { title: "Danh sách proxy đã lưu", text: "Giữ proxy ở một chỗ, kiểm tra chúng và gán cho nhiều hồ sơ cùng lúc." },
        { title: "Nhập hàng loạt", text: "Dán danh sách theo các định dạng host:port:user:pass phổ biến." },
        { title: "Kiểm tra trước khi dùng", text: "Xem proxy có phản hồi không và IP đầu ra là gì trước khi mở hồ sơ." },
        {
          title: "Múi giờ và vị trí theo proxy",
          text: "Mỗi lần mở hồ sơ, DiceLogin xác định proxy ở đâu và đặt múi giờ, vị trí và (nếu muốn) ngôn ngữ cho khớp.",
        },
        { title: "Bảo vệ WebRTC", text: "Ngăn WebRTC để lộ IP thật của bạn bên cạnh proxy." },
        { title: "Mã hóa khi lưu trữ", text: "Mật khẩu proxy được lưu mã hóa trên máy chủ của chúng tôi." },
      ],
    },
    team: {
      intro: "Chia sẻ hồ sơ với nhóm mà không chia sẻ mật khẩu. Mỗi người đăng nhập bằng tài khoản riêng và chỉ thấy những gì bạn cho phép.",
      points: [
        { title: "Vai trò", text: "Owner, Admin, Manager và Member — từ toàn quyền đến chỉ được mở hồ sơ." },
        { title: "Quyền theo nhóm", text: "Manager và Member chỉ thấy các nhóm hồ sơ bạn giao cho họ." },
        { title: "Mỗi lúc một người", text: "Hồ sơ đang mở được khóa cho người đang dùng, nên hai người không bao giờ đụng nhau." },
        { title: "Nhật ký hoạt động", text: "Xem ai đã tạo, mở, sửa hoặc xóa gì, và vào lúc nào." },
        { title: "Thiết bị đã đăng nhập", text: "Xem mọi thiết bị đang đăng nhập tài khoản và đăng xuất những thiết bị lạ." },
        { title: "Nhiều nhóm, một lần đăng nhập", text: "Làm việc trong tài khoản của bạn và các nhóm bạn được mời, chuyển đổi chỉ bằng một cú nhấp." },
      ],
    },
    organize: {
      intro: "Khi quản lý nhiều tài khoản, sự ngăn nắp rất quan trọng. Nhóm và thẻ giúp tìm mọi hồ sơ dễ dàng.",
      points: [
        { title: "Nhóm", text: "Xếp hồ sơ vào nhóm theo khách hàng, dự án hoặc nền tảng — và phân quyền nhóm theo nhóm hồ sơ." },
        { title: "Thẻ", text: "Thêm bao nhiêu thẻ tùy thích và lọc theo chúng." },
        { title: "Tìm kiếm và bộ lọc", text: "Tìm hồ sơ theo tên, ghi chú, nhóm hoặc thẻ." },
        { title: "Thao tác hàng loạt", text: "Di chuyển, gắn thẻ, gán proxy hoặc xóa nhiều hồ sơ cùng lúc." },
      ],
    },
    automation: {
      intro: "Local API chạy trên máy tính của bạn khi DiceLogin đang mở. Script yêu cầu nó mở một hồ sơ và nhận về địa chỉ debug để kết nối.",
      points: [
        { title: "Dùng được với công cụ của bạn", text: "Puppeteer, Playwright, Selenium — bất cứ thứ gì dùng Chrome DevTools Protocol." },
        { title: "Chỉ chạy cục bộ", text: "Lắng nghe trên 127.0.0.1 và cần khóa API bạn tạo trong ứng dụng." },
        { title: "HTTP đơn giản", text: "Liệt kê, mở và đóng hồ sơ bằng các yêu cầu HTTP thông thường." },
        { title: "Cùng quy tắc như ứng dụng", text: "Vai trò trong nhóm và khóa hồ sơ cũng áp dụng cho script." },
        { title: "Hồ sơ DiceCore", text: "Hiện tự động hóa hoạt động với hồ sơ Chromium (DiceCore)." },
      ],
    },
    extensions: {
      intro: "Tải tiện ích lên một lần, rồi chọn những nhóm hồ sơ nào được dùng. DiceLogin nạp nó mỗi khi các hồ sơ đó mở.",
      points: [
        { title: "Chrome và Firefox", text: "Tiện ích Chrome Web Store và add-on Firefox đã ký." },
        { title: "Theo nhóm", text: "Bật tiện ích cho mọi hồ sơ hoặc chỉ cho các nhóm đã chọn." },
        { title: "Giữ nguyên ID", text: "Tiện ích giữ ID gốc trên cửa hàng, nên cài đặt và đăng nhập của nó vẫn hoạt động." },
      ],
    },
  },
};

const pt: FeaturesWords = {
  title: "Recursos do navegador antidetect",
  description: "Perfis de navegador separados com impressões digitais próprias, um proxy por perfil, funções de equipe, automação e extensões — tudo no DiceLogin.",
  eyebrow: "Recursos",
  heroTitle: "Tudo o que você precisa para gerenciar muitas contas",
  heroText: "Perfis separados, um proxy para cada um, compartilhamento seguro com a equipe e automação quando você precisar.",
  details: "Detalhes",
  tryFree: "Teste grátis",
  inTheApp: "No app",
  shotAlt: "{title} no app DiceLogin",
  more: "Mais recursos",
  learnMore: "Saiba mais",
  items: {
    "browser-profiles": {
      intro: "Um perfil é um navegador completo e separado. Abra dez lado a lado e cada um terá seu próprio armazenamento, seus logins e suas configurações de identidade.",
      points: [
        { title: "Armazenamento totalmente separado", text: "Cookies, local storage, cache, histórico e sites salvos ficam dentro do perfil." },
        { title: "Dois motores de navegador", text: "Escolha por perfil: DiceCore (Chromium) ou DiceFox (Firefox)." },
        { title: "User agent e idioma", text: "Defina o user agent, o idioma do navegador e a política de IP do WebRTC para cada perfil." },
        { title: "Páginas iniciais e contas", text: "Salve os sites e contas com que o perfil abre, para começar a trabalhar em um clique." },
        { title: "Traga dados antigos", text: "Importe cookies ou os dados de um navegador existente para um perfil." },
        { title: "Lixeira e restauração", text: "Perfis excluídos esperam na lixeira, então um erro pode ser desfeito." },
      ],
    },
    proxies: {
      intro: "Dê a cada perfil sua própria rota de rede. O DiceLogin cuida das senhas de proxy, então o navegador nunca pergunta.",
      points: [
        { title: "HTTP, HTTPS, SOCKS5", text: "Com ou sem usuário e senha." },
        { title: "Lista de proxies salva", text: "Mantenha seus proxies em um só lugar, verifique-os e atribua-os a vários perfis de uma vez." },
        { title: "Importação em massa", text: "Cole uma lista nos formatos comuns host:port:user:pass." },
        { title: "Verifique antes de usar", text: "Veja se um proxy responde, e qual é o IP de saída, antes de abrir um perfil." },
        {
          title: "Fuso horário e localização seguem o proxy",
          text: "Sempre que um perfil abre, o DiceLogin descobre onde está o proxy e ajusta o fuso horário, a localização e (se quiser) o idioma.",
        },
        { title: "Proteção WebRTC", text: "Impede que o WebRTC mostre seu IP real ao lado do proxy." },
        { title: "Criptografia em repouso", text: "As senhas de proxy são guardadas criptografadas em nossos servidores." },
      ],
    },
    team: {
      intro: "Compartilhe perfis com a equipe sem compartilhar senhas. Cada pessoa entra com a própria conta e vê só o que você permitir.",
      points: [
        { title: "Funções", text: "Owner, Admin, Manager e Member — do controle total a apenas abrir perfis." },
        { title: "Acesso por grupo", text: "Managers e Members só veem os grupos de perfis que você der a eles." },
        { title: "Uma pessoa por vez", text: "Um perfil aberto fica bloqueado para quem o está usando, então duas pessoas nunca se atropelam." },
        { title: "Log de auditoria", text: "Veja quem criou, abriu, alterou ou excluiu o quê, e quando." },
        { title: "Dispositivos conectados", text: "Veja todos os dispositivos conectados à sua conta e desconecte os que não reconhecer." },
        { title: "Várias equipes, um login", text: "Trabalhe na sua conta e nas equipes para as quais foi convidado, alternando com um clique." },
      ],
    },
    organize: {
      intro: "Quando você gerencia muitas contas, a ordem importa. Grupos e tags deixam cada perfil fácil de achar.",
      points: [
        { title: "Grupos", text: "Organize perfis em grupos por cliente, projeto ou plataforma — e controle o acesso da equipe por grupo." },
        { title: "Tags", text: "Adicione quantas tags quiser e filtre por elas." },
        { title: "Busca e filtros", text: "Encontre um perfil pelo nome, nota, grupo ou tag." },
        { title: "Ações em massa", text: "Mova, marque, atribua proxies ou exclua muitos perfis de uma vez." },
      ],
    },
    automation: {
      intro: "A Local API roda no seu computador enquanto o DiceLogin está aberto. Seu script pede que ela inicie um perfil e recebe um endereço de depuração para se conectar.",
      points: [
        { title: "Funciona com suas ferramentas", text: "Puppeteer, Playwright, Selenium — qualquer coisa que fale o Chrome DevTools Protocol." },
        { title: "Somente local", text: "Escuta em 127.0.0.1 e exige uma chave de API criada no app." },
        { title: "HTTP simples", text: "Liste, inicie e pare perfis com requisições HTTP comuns." },
        { title: "Mesmas regras do app", text: "Funções da equipe e bloqueios de perfil valem também para scripts." },
        { title: "Perfis DiceCore", text: "Hoje a automação funciona com perfis Chromium (DiceCore)." },
      ],
    },
    extensions: {
      intro: "Envie uma extensão uma vez e decida quais grupos de perfis a recebem. O DiceLogin a carrega sempre que esses perfis abrem.",
      points: [
        { title: "Chrome e Firefox", text: "Extensões da Chrome Web Store e complementos assinados do Firefox." },
        { title: "Por grupo", text: "Ative uma extensão para todos os perfis ou só para grupos escolhidos." },
        { title: "Mantém o ID", text: "As extensões mantêm o ID original da loja, então suas configurações e logins funcionam." },
      ],
    },
  },
};

const es: FeaturesWords = {
  title: "Funciones del navegador antidetect",
  description: "Perfiles de navegador separados con su propia huella, un proxy por perfil, roles de equipo, automatización y extensiones: todo en DiceLogin.",
  eyebrow: "Funciones",
  heroTitle: "Todo lo que necesitas para gestionar muchas cuentas",
  heroText: "Perfiles separados, un proxy para cada uno, acceso seguro para tu equipo y automatización cuando la necesites.",
  details: "Detalles",
  tryFree: "Pruébalo gratis",
  inTheApp: "En la app",
  shotAlt: "{title} en la app DiceLogin",
  more: "Más funciones",
  learnMore: "Más información",
  items: {
    "browser-profiles": {
      intro: "Un perfil es un navegador completo y separado. Abre diez uno al lado del otro y cada uno tendrá su propio almacenamiento, sus sesiones y sus ajustes de identidad.",
      points: [
        { title: "Almacenamiento totalmente separado", text: "Cookies, local storage, caché, historial y sitios guardados se quedan dentro del perfil." },
        { title: "Dos motores de navegador", text: "Elige por perfil: DiceCore (Chromium) o DiceFox (Firefox)." },
        { title: "User agent e idioma", text: "Define el user agent, el idioma del navegador y la política de IP de WebRTC de cada perfil." },
        { title: "Páginas de inicio y cuentas", text: "Guarda los sitios y cuentas con los que abre un perfil, para empezar a trabajar con un clic." },
        { title: "Trae datos antiguos", text: "Importa cookies o los datos de un navegador existente a un perfil." },
        { title: "Papelera y restauración", text: "Los perfiles eliminados esperan en la papelera, así que un error se puede deshacer." },
      ],
    },
    proxies: {
      intro: "Da a cada perfil su propia ruta de red. DiceLogin gestiona las contraseñas del proxy, así que el navegador nunca las pide.",
      points: [
        { title: "HTTP, HTTPS, SOCKS5", text: "Con o sin usuario y contraseña." },
        { title: "Lista de proxies guardada", text: "Guarda tus proxies en un solo lugar, compruébalos y asígnalos a muchos perfiles a la vez." },
        { title: "Importación en lote", text: "Pega una lista en los formatos habituales host:port:user:pass." },
        { title: "Comprueba antes de usar", text: "Mira si un proxy responde, y su IP de salida, antes de abrir un perfil." },
        {
          title: "Zona horaria y ubicación según el proxy",
          text: "Cada vez que se abre un perfil, DiceLogin averigua dónde está su proxy y ajusta la zona horaria, la ubicación y (si quieres) el idioma.",
        },
        { title: "Protección WebRTC", text: "Evita que WebRTC muestre tu IP real junto al proxy." },
        { title: "Cifrado en reposo", text: "Las contraseñas de los proxies se guardan cifradas en nuestros servidores." },
      ],
    },
    team: {
      intro: "Comparte perfiles con tu equipo sin compartir contraseñas. Cada persona entra con su propia cuenta y ve solo lo que tú permites.",
      points: [
        { title: "Roles", text: "Owner, Admin, Manager y Member: desde control total hasta solo abrir perfiles." },
        { title: "Acceso por grupo", text: "Managers y Members solo ven los grupos de perfiles que les asignes." },
        { title: "Una persona a la vez", text: "Un perfil abierto queda bloqueado para quien lo usa, así que dos personas nunca chocan." },
        { title: "Registro de actividad", text: "Mira quién creó, abrió, cambió o eliminó qué, y cuándo." },
        { title: "Dispositivos con sesión", text: "Ve todos los dispositivos con sesión en tu cuenta y cierra la de los que no reconozcas." },
        { title: "Muchos equipos, un inicio de sesión", text: "Trabaja en tu cuenta y en los equipos a los que te invitaron, y cambia con un clic." },
      ],
    },
    organize: {
      intro: "Cuando gestionas muchas cuentas, el orden importa. Los grupos y las etiquetas hacen que cada perfil sea fácil de encontrar.",
      points: [
        { title: "Grupos", text: "Agrupa perfiles por cliente, proyecto o plataforma, y controla el acceso del equipo por grupo." },
        { title: "Etiquetas", text: "Añade todas las etiquetas que quieras y filtra por ellas." },
        { title: "Búsqueda y filtros", text: "Encuentra un perfil por nombre, nota, grupo o etiqueta." },
        { title: "Acciones en lote", text: "Mueve, etiqueta, asigna proxies o elimina muchos perfiles a la vez." },
      ],
    },
    automation: {
      intro: "La Local API funciona en tu ordenador mientras DiceLogin está abierto. Tu script le pide que inicie un perfil y recibe una dirección de depuración a la que conectarse.",
      points: [
        { title: "Funciona con tus herramientas", text: "Puppeteer, Playwright, Selenium: cualquier cosa que hable Chrome DevTools Protocol." },
        { title: "Solo local", text: "Escucha en 127.0.0.1 y necesita una clave de API que creas en la app." },
        { title: "HTTP sencillo", text: "Lista, inicia y detén perfiles con peticiones HTTP normales." },
        { title: "Las mismas reglas que la app", text: "Los roles del equipo y los bloqueos de perfil también se aplican a los scripts." },
        { title: "Perfiles DiceCore", text: "Hoy la automatización funciona con perfiles Chromium (DiceCore)." },
      ],
    },
    extensions: {
      intro: "Sube una extensión una vez y decide qué grupos de perfiles la reciben. DiceLogin la carga cada vez que esos perfiles se abren.",
      points: [
        { title: "Chrome y Firefox", text: "Extensiones de Chrome Web Store y complementos firmados de Firefox." },
        { title: "Por grupo", text: "Activa una extensión para todos los perfiles o solo para los grupos elegidos." },
        { title: "Conserva su ID", text: "Las extensiones conservan su ID original de la tienda, así que sus ajustes y sesiones funcionan." },
      ],
    },
  },
};

export const FEATURES_PAGE: Record<Locale, FeaturesWords> = { en, ru, zh, vi, pt, es };
