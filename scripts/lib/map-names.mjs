/**
 * 中国省级行政区名称归一。
 *
 * 离线包里的 china.json 使用全称（北京市 / 内蒙古自治区 / 香港特别行政区），
 * 模型和用户通常写简称（北京 / 内蒙古 / 香港）。这里双向都可解析，
 * 保证 map 组件的 region 名称一定能落到 GeoJSON 的 feature 上。
 */

const PROVINCES = [
  ['北京', '北京市'],
  ['天津', '天津市'],
  ['河北', '河北省'],
  ['山西', '山西省'],
  ['内蒙古', '内蒙古自治区'],
  ['辽宁', '辽宁省'],
  ['吉林', '吉林省'],
  ['黑龙江', '黑龙江省'],
  ['上海', '上海市'],
  ['江苏', '江苏省'],
  ['浙江', '浙江省'],
  ['安徽', '安徽省'],
  ['福建', '福建省'],
  ['江西', '江西省'],
  ['山东', '山东省'],
  ['河南', '河南省'],
  ['湖北', '湖北省'],
  ['湖南', '湖南省'],
  ['广东', '广东省'],
  ['广西', '广西壮族自治区'],
  ['海南', '海南省'],
  ['重庆', '重庆市'],
  ['四川', '四川省'],
  ['贵州', '贵州省'],
  ['云南', '云南省'],
  ['西藏', '西藏自治区'],
  ['陕西', '陕西省'],
  ['甘肃', '甘肃省'],
  ['青海', '青海省'],
  ['宁夏', '宁夏回族自治区'],
  ['新疆', '新疆维吾尔自治区'],
  ['台湾', '台湾省'],
  ['香港', '香港特别行政区'],
  ['澳门', '澳门特别行政区'],
]

export const PROVINCE_FULL_NAMES = PROVINCES.map(([, full]) => full)

const ALIAS = new Map()
for (const [short, full] of PROVINCES) {
  ALIAS.set(short, full)
  ALIAS.set(full, full)
  // 内蒙古自治区 → 内蒙古自治区，同时接受「内蒙」
  if (short === '内蒙古') ALIAS.set('内蒙', full)
  // 常见带「省/市」但写法不规范的输入
  ALIAS.set(`${short}省`, full)
  ALIAS.set(`${short}市`, full)
}

export function normalizeProvince(name) {
  if (!name) return ''
  const raw = String(name).trim()
  return ALIAS.get(raw) || raw
}

export function isProvince(name) {
  return PROVINCE_FULL_NAMES.includes(normalizeProvince(name))
}
