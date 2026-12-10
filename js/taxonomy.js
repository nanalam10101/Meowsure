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
};

// key, label, category, icon, search keywords
export const TYPES = [
  ['eyeliner', '眼線筆', 'makeup', 'pen', '眼線 eyeliner liner'],
  ['brow', '眉筆', 'makeup', 'pen', '眉 眉粉 眉膠 brow'],
  ['mascara', '睫毛液', 'makeup', 'wand', '睫毛 mascara'],
  ['eyeshadow', '眼影盤', 'makeup', 'palette', '眼影 eyeshadow palette'],
  ['lipstick', '唇膏', 'makeup', 'lip', '口紅 唇膏 lipstick 唇'],
  ['lipgloss', '唇釉', 'makeup', 'lip', '唇釉 唇彩 唇蜜 gloss tint 唇'],
  ['blush', '胭脂', 'makeup', 'compact', '胭脂 腮紅 blush'],
  ['foundation', '粉底', 'makeup', 'bottle', '粉底 foundation'],
  ['cushion', '氣墊粉底', 'makeup', 'compact', '氣墊 cushion 粉底'],
  ['concealer', '遮瑕', 'makeup', 'tube', '遮瑕 concealer'],
  ['powder', '碎粉', 'makeup', 'compact', '碎粉 蜜粉 粉餅 powder'],
  ['primer', '妝前乳', 'makeup', 'tube', '妝前 primer 隔離'],
  ['setting', '定妝噴霧', 'makeup', 'bottle', '定妝 setting spray'],
  ['cleanser', '潔面', 'skincare', 'tube', '潔面 洗面奶 cleanser'],
  ['remover', '卸妝', 'skincare', 'bottle', '卸妝 remover'],
  ['toner', '化妝水', 'skincare', 'bottle', '化妝水 爽膚水 toner'],
  ['serum', '精華', 'skincare', 'dropper', '精華 serum essence'],
  ['eyecream', '眼霜', 'skincare', 'jar', '眼霜 eye cream'],
  ['lotion', '乳液', 'skincare', 'bottle', '乳液 lotion emulsion'],
  ['moisturizer', '面霜', 'skincare', 'jar', '面霜 cream moisturizer'],
  ['sunscreen', '防曬', 'skincare', 'tube', '防曬 sunscreen spf'],
  ['mask', '面膜', 'skincare', 'mask', '面膜 mask'],
  ['lipbalm', '潤唇膏', 'skincare', 'lip', '潤唇 潤唇膏 護唇 lip balm 唇'],
  ['bodylotion', '身體乳', 'body', 'bottle', '身體乳 body lotion'],
  ['bodywash', '沐浴露', 'body', 'bottle', '沐浴 body wash'],
  ['handcream', '護手霜', 'body', 'tube', '護手 hand cream'],
  ['shampoo', '洗頭水', 'body', 'bottle', '洗頭水 洗髮 shampoo'],
  ['conditioner', '護髮素', 'body', 'bottle', '護髮 conditioner'],
  ['perfume', '香水', 'body', 'bottle', '香水 perfume'],
  ['tools', '化妝工具', 'other', 'brush', '掃 海綿 工具 brush sponge'],
  ['other', '其他', 'other', 'spark', '其他'],
].map(([key, label, cat, icon, words]) => ({ key, label, cat, icon, words }));

export const TYPE_KEYS = TYPES.map((t) => t.key);

export function typeOf(key) {
  return TYPES.find((t) => t.key === key) || TYPES[TYPES.length - 1];
}
