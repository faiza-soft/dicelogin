// Text in the main process (file dialogs and a few messages) in the app's language.
// The window tells us the language when it starts (app:set-lang); English is the key.

const LANGS = ["en", "ru", "zh", "vi", "pt", "es"] as const;
type Lang = (typeof LANGS)[number];

let lang: Lang = "en";

export const setMainLang = (next: unknown) => {
  if (typeof next === "string" && (LANGS as readonly string[]).includes(next)) lang = next as Lang;
};

export const DICT: Record<Exclude<Lang, "en">, Record<string, string>> = {
  ru: {
    "Choose a folder": "Выберите папку",
    "Choose {exe}": "Выберите {exe}",
    "Choose Google Chrome (or Chromium)": "Выберите Google Chrome (или Chromium)",
    "Choose Firefox": "Выберите Firefox",
    "Applications": "Программы",
    "Choose the Chrome or Chromium program": "Выберите программу Chrome или Chromium",
    "Choose the Firefox program": "Выберите программу Firefox",
    "Import profiles": "Импорт профилей",
    "DiceLogin profiles": "Профили DiceLogin",
    "Import profiles from a spreadsheet": "Импорт профилей из таблицы",
    "Spreadsheet": "Таблица",
    "Save cookies": "Сохранить cookie",
    "The file is larger than {size} MB.": "Файл больше {size} МБ.",
    "Choose the folder with the old browser data": "Выберите папку со старыми данными браузера",
    "Import from this folder": "Импортировать из этой папки",
    "You have no profiles to import data for.": "Нет профилей, для которых можно импортировать данные.",
  },
  zh: {
    "Choose a folder": "选择文件夹",
    "Choose {exe}": "选择 {exe}",
    "Choose Google Chrome (or Chromium)": "选择 Google Chrome（或 Chromium）",
    "Choose Firefox": "选择 Firefox",
    "Applications": "应用程序",
    "Choose the Chrome or Chromium program": "选择 Chrome 或 Chromium 程序",
    "Choose the Firefox program": "选择 Firefox 程序",
    "Import profiles": "导入配置文件",
    "DiceLogin profiles": "DiceLogin 配置文件",
    "Import profiles from a spreadsheet": "从表格导入配置文件",
    "Spreadsheet": "表格",
    "Save cookies": "保存 Cookie",
    "The file is larger than {size} MB.": "文件大于 {size} MB。",
    "Choose the folder with the old browser data": "选择包含旧浏览器数据的文件夹",
    "Import from this folder": "从此文件夹导入",
    "You have no profiles to import data for.": "没有可导入数据的配置文件。",
  },
  vi: {
    "Choose a folder": "Chọn thư mục",
    "Choose {exe}": "Chọn {exe}",
    "Choose Google Chrome (or Chromium)": "Chọn Google Chrome (hoặc Chromium)",
    "Choose Firefox": "Chọn Firefox",
    "Applications": "Ứng dụng",
    "Choose the Chrome or Chromium program": "Chọn chương trình Chrome hoặc Chromium",
    "Choose the Firefox program": "Chọn chương trình Firefox",
    "Import profiles": "Nhập hồ sơ",
    "DiceLogin profiles": "Hồ sơ DiceLogin",
    "Import profiles from a spreadsheet": "Nhập hồ sơ từ bảng tính",
    "Spreadsheet": "Bảng tính",
    "Save cookies": "Lưu cookie",
    "The file is larger than {size} MB.": "Tệp lớn hơn {size} MB.",
    "Choose the folder with the old browser data": "Chọn thư mục chứa dữ liệu trình duyệt cũ",
    "Import from this folder": "Nhập từ thư mục này",
    "You have no profiles to import data for.": "Bạn không có hồ sơ nào để nhập dữ liệu.",
  },
  pt: {
    "Choose a folder": "Escolha uma pasta",
    "Choose {exe}": "Escolha o {exe}",
    "Choose Google Chrome (or Chromium)": "Escolha o Google Chrome (ou Chromium)",
    "Choose Firefox": "Escolha o Firefox",
    "Applications": "Aplicativos",
    "Choose the Chrome or Chromium program": "Escolha o programa Chrome ou Chromium",
    "Choose the Firefox program": "Escolha o programa Firefox",
    "Import profiles": "Importar perfis",
    "DiceLogin profiles": "Perfis do DiceLogin",
    "Import profiles from a spreadsheet": "Importar perfis de uma planilha",
    "Spreadsheet": "Planilha",
    "Save cookies": "Salvar cookies",
    "The file is larger than {size} MB.": "O arquivo tem mais de {size} MB.",
    "Choose the folder with the old browser data": "Escolha a pasta com os dados antigos do navegador",
    "Import from this folder": "Importar desta pasta",
    "You have no profiles to import data for.": "Você não tem perfis para importar dados.",
  },
  es: {
    "Choose a folder": "Elige una carpeta",
    "Choose {exe}": "Elige {exe}",
    "Choose Google Chrome (or Chromium)": "Elige Google Chrome (o Chromium)",
    "Choose Firefox": "Elige Firefox",
    "Applications": "Aplicaciones",
    "Choose the Chrome or Chromium program": "Elige el programa Chrome o Chromium",
    "Choose the Firefox program": "Elige el programa Firefox",
    "Import profiles": "Importar perfiles",
    "DiceLogin profiles": "Perfiles de DiceLogin",
    "Import profiles from a spreadsheet": "Importar perfiles desde una hoja de cálculo",
    "Spreadsheet": "Hoja de cálculo",
    "Save cookies": "Guardar cookies",
    "The file is larger than {size} MB.": "El archivo pesa más de {size} MB.",
    "Choose the folder with the old browser data": "Elige la carpeta con los datos antiguos del navegador",
    "Import from this folder": "Importar desde esta carpeta",
    "You have no profiles to import data for.": "No tienes perfiles para los que importar datos.",
  },
};

/** English text in the app's language, with {values} filled in */
export const mt = (en: string, vars: Record<string, string | number> = {}) => {
  const text = lang === "en" ? en : (DICT[lang][en] ?? en);
  return text.replace(/\{(\w+)\}/g, (all, k: string) => (k in vars ? String(vars[k]) : all));
};
