// Categories, product types and their line icons. Shared by the app and the /api/identify prompt.

export const CATEGORIES = [
  { key: 'makeup', label: '彩妝' },
  { key: 'skincare', label: '護膚' },
  { key: 'body', label: '身體・頭髮' },
  { key: 'other', label: '其他' },
];

export const ICONS = {
  pen: 'M4 20l3-1 11-11-2-2L5 17l-1 3zM14 6l2-2 4 4-2 2',
  wand: 'M10 21V10h4v11zM12 10V3M9.5 5h5M9.5 7.5h5',
  lip: 'M9 21v-9h6v9zM10 12V6l4-3v9',
  palette: 'M4 6h16v12H4zM7 9h3v3H7zM14 9h3v3h-3zM7 15h10',
  compact: 'M12 4a8 8 0 1 0 0 16a8 8 0 1 0 0-16zM8 12h8',
  dropper: 'M10 3h4v4h-4zM9 7h6v14H9zM12 11v5',
  bottle: 'M10 3h4v3h-4zM8 6h8v15H8zM8 11h8',
  jar: 'M5 9h14v10H5zM6 5h12v4H6z',
  tube: 'M8 3h8l-1 15H9zM10 18h4v3h-4z',
  mask: 'M5 8c0-3 3-5 7-5s7 2 7 5v5c0 4-3 8-7 8s-7-4-7-8zM9 10h1M14 10h1M10 16h4',
  brush: 'M14 3l7 7-8 8-7-7zM6 11l-3 10 10-3',
  spark: 'M12 2l1.8 7.2L21 12l-7.2 1.8L12 21l-1.8-7.2L3 12l7.2-2.8z',
  nail: 'M9 10h6v11H9zM10 10V7h4v3M11 7V3h2v4',
  spray: 'M9 8h6v13H9zM10 8V5h4v3M16 4h2M17 2v4M19 5l1 1',
  heart: 'M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.5-7 10-7 10z',
};

// key, label, category, icon, search keywords.
// Never rename or remove an existing key: saved items point at it. Only add new ones.
export const TYPES = [
  // 彩妝・眼
  ['eyeliner', '眼線筆', 'makeup', 'pen', '眼線 眼線液 eyeliner liner'],
  ['brow', '眉筆', 'makeup', 'pen', '眉 眉筆 眉粉 brow pencil'],
  ['browgel', '眉膠', 'makeup', 'wand', '眉膠 眉毛膏 染眉 brow gel'],
  ['mascara', '睫毛液', 'makeup', 'wand', '睫毛 睫毛液 mascara'],
  ['lashprimer', '睫毛底膏', 'makeup', 'wand', '睫毛底膏 睫毛打底 lash primer'],
  ['falselash', '假睫毛', 'makeup', 'spark', '假睫毛 眼睫毛 false lash'],
  ['eyeshadow', '眼影盤', 'makeup', 'palette', '眼影 眼影盤 eyeshadow palette'],
  ['eyeshadow1', '單色眼影', 'makeup', 'compact', '單色眼影 眼影 液態眼影 eyeshadow'],
  ['eyeprimer', '眼部打底', 'makeup', 'tube', '眼部打底 眼影底 eye primer'],
  // 彩妝・唇
  ['lipstick', '唇膏', 'makeup', 'lip', '口紅 唇膏 lipstick 唇'],
  ['lipgloss', '唇釉', 'makeup', 'lip', '唇釉 唇彩 唇蜜 gloss tint 唇'],
  ['lipliner', '唇線筆', 'makeup', 'pen', '唇線 唇筆 lip liner 唇'],
  ['lipoil', '唇油', 'makeup', 'dropper', '唇油 lip oil 唇'],
  // 彩妝・面
  ['foundation', '粉底', 'makeup', 'bottle', '粉底 粉底液 foundation'],
  ['cushion', '氣墊粉底', 'makeup', 'compact', '氣墊 cushion 粉底'],
  ['bbcream', 'BB／CC 霜', 'makeup', 'tube', 'bb cc 霜 素顏霜 bb cream'],
  ['concealer', '遮瑕', 'makeup', 'tube', '遮瑕 concealer'],
  ['corrector', '調色修正', 'makeup', 'compact', '調色 修正 校色 color corrector'],
  ['primer', '妝前乳', 'makeup', 'tube', '妝前 primer 隔離'],
  ['powder', '碎粉', 'makeup', 'compact', '碎粉 蜜粉 散粉 loose powder'],
  ['pressedpowder', '粉餅', 'makeup', 'compact', '粉餅 pressed powder'],
  ['blush', '胭脂', 'makeup', 'compact', '胭脂 腮紅 blush'],
  ['bronzer', '修容', 'makeup', 'compact', '修容 陰影 bronzer contour'],
  ['highlighter', '高光', 'makeup', 'spark', '高光 打亮 highlighter'],
  ['setting', '定妝噴霧', 'makeup', 'spray', '定妝 setting spray'],
  // 護膚
  ['cleanser', '潔面', 'skincare', 'tube', '潔面 洗面奶 cleanser'],
  ['remover', '卸妝', 'skincare', 'bottle', '卸妝 卸妝油 卸妝水 remover'],
  ['eyeremover', '眼唇卸妝', 'skincare', 'bottle', '眼唇卸妝 eye lip remover'],
  ['exfoliant', '去角質', 'skincare', 'jar', '去角質 磨砂 酸 exfoliant peel scrub'],
  ['toner', '化妝水', 'skincare', 'bottle', '化妝水 爽膚水 toner'],
  ['tonerpad', '化妝棉片', 'skincare', 'jar', '棉片 化妝棉片 toner pad'],
  ['essence', '精華水', 'skincare', 'bottle', '精華水 essence 神仙水'],
  ['serum', '精華・安瓶', 'skincare', 'dropper', '精華 精華液 安瓶 濃縮精華 serum ampoule'],
  ['mist', '噴霧', 'skincare', 'spray', '噴霧 保濕噴霧 mist'],
  ['eyecream', '眼霜', 'skincare', 'jar', '眼霜 eye cream'],
  ['lotion', '乳液', 'skincare', 'bottle', '乳液 lotion emulsion'],
  ['moisturizer', '面霜', 'skincare', 'jar', '面霜 cream moisturizer'],
  ['faceoil', '面油', 'skincare', 'dropper', '面油 精華油 face oil'],
  ['sleepingmask', '睡眠面膜', 'skincare', 'jar', '睡眠面膜 晚安面膜 sleeping mask'],
  ['mask', '面膜', 'skincare', 'mask', '面膜 片裝面膜 sheet mask'],
  ['washmask', '塗抹面膜', 'skincare', 'jar', '泥膜 塗抹面膜 清潔面膜 clay mask'],
  ['spot', '暗瘡用品', 'skincare', 'tube', '暗瘡 痘痘 暗瘡貼 acne spot'],
  ['sunscreen', '防曬', 'skincare', 'tube', '防曬 sunscreen spf'],
  ['lipbalm', '潤唇膏', 'skincare', 'lip', '潤唇 潤唇膏 護唇 lip balm 唇'],
  ['lipmask', '唇膜', 'skincare', 'jar', '唇膜 lip mask 唇'],
  ['neckcream', '頸霜', 'skincare', 'jar', '頸霜 neck cream'],
  // 身體・頭髮
  ['bodywash', '沐浴露', 'body', 'bottle', '沐浴 沐浴露 body wash'],
  ['bodyscrub', '身體磨砂', 'body', 'jar', '身體磨砂 body scrub'],
  ['bodylotion', '身體乳', 'body', 'bottle', '身體乳 body lotion'],
  ['bodyoil', '身體油', 'body', 'dropper', '身體油 body oil'],
  ['handcream', '護手霜', 'body', 'tube', '護手 hand cream'],
  ['footcream', '護足霜', 'body', 'tube', '護足 腳 foot cream'],
  ['deodorant', '止汗劑', 'body', 'bottle', '止汗 體香 deodorant'],
  ['bodysunscreen', '身體防曬', 'body', 'spray', '身體防曬 防曬噴霧 body sunscreen'],
  ['shampoo', '洗頭水', 'body', 'bottle', '洗頭水 洗髮 shampoo'],
  ['conditioner', '護髮素', 'body', 'bottle', '護髮素 conditioner'],
  ['hairmask', '髮膜', 'body', 'jar', '髮膜 焗油 hair mask'],
  ['hairoil', '護髮油', 'body', 'dropper', '護髮油 髮油 hair oil'],
  ['styling', '造型產品', 'body', 'spray', '髮蠟 髮泥 定型 噴霧 styling'],
  ['dryshampoo', '乾洗髮', 'body', 'spray', '乾洗髮 dry shampoo'],
  ['scalp', '頭皮護理', 'body', 'dropper', '頭皮 scalp'],
  ['perfume', '香水', 'body', 'bottle', '香水 perfume'],
  ['bodymist', '香體噴霧', 'body', 'spray', '香體噴霧 body mist'],
  // 其他
  ['nailpolish', '指甲油', 'other', 'nail', '指甲油 甲油 nail polish'],
  ['nailcare', '指甲護理', 'other', 'nail', '指甲 甲底油 亮油 洗甲水 nail care'],
  ['tools', '化妝掃', 'other', 'brush', '掃 化妝掃 brush'],
  ['sponge', '粉撲・海綿', 'other', 'compact', '粉撲 海綿 美妝蛋 sponge puff'],
  ['curler', '睫毛夾', 'other', 'spark', '睫毛夾 curler'],
  ['cotton', '化妝棉', 'other', 'jar', '化妝棉 棉花 cotton pad'],
  ['other', '其他', 'other', 'spark', '其他'],
].map(([key, label, cat, icon, words]) => ({ key, label, cat, icon, words }));

export const TYPE_KEYS = TYPES.map((t) => t.key);

// Keys that were merged into another category. Saved items move over automatically.
export const MERGED = { ampoule: 'serum' };
const OTHER = TYPES[TYPES.length - 1];

// Icons a user can pick for their own category.
export const CUSTOM_ICONS = ['spark', 'lip', 'bottle', 'jar', 'tube', 'dropper', 'compact', 'palette', 'brush', 'nail', 'spray', 'heart'];

// User-made categories (doc.customTypes). The store keeps this registry in sync with the doc.
let custom = [];
export const CUSTOM_KEY = /^c_[a-z0-9]{4,12}$/;

export function setCustomTypes(list) {
  custom = (Array.isArray(list) ? list : []).filter((t) => t && !t.deleted && CUSTOM_KEY.test(t.key))
    .map((t) => ({ key: t.key, label: t.label, cat: t.cat, icon: t.icon, words: t.label, custom: true }));
}

export function customTypes() {
  return custom;
}

// Every category the user can pick, defaults first then their own; 「其他」 always last.
export function allTypes() {
  return [...TYPES.slice(0, -1), ...custom, OTHER];
}

export function typesIn(cat) {
  return allTypes().filter((t) => t.cat === cat);
}

export function typeOf(key) {
  return TYPES.find((t) => t.key === key) || custom.find((t) => t.key === key) || OTHER;
}
