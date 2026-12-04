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

/** 省级行政区划代码；地市边界按省分片存储时用 adcode 命名文件 */
export const PROVINCE_ADCODES = {
  北京: '110000', 天津: '120000', 河北: '130000', 山西: '140000', 内蒙古: '150000',
  辽宁: '210000', 吉林: '220000', 黑龙江: '230000', 上海: '310000', 江苏: '320000',
  浙江: '330000', 安徽: '340000', 福建: '350000', 江西: '360000', 山东: '370000',
  河南: '410000', 湖北: '420000', 湖南: '430000', 广东: '440000', 广西: '450000',
  海南: '460000', 重庆: '500000', 四川: '510000', 贵州: '520000', 云南: '530000',
  西藏: '540000', 陕西: '610000', 甘肃: '620000', 青海: '630000', 宁夏: '640000',
  新疆: '650000', 台湾: '710000', 香港: '810000', 澳门: '820000',
}

export const ADCODE_PROVINCES = Object.fromEntries(
  Object.entries(PROVINCE_ADCODES).map(([short, adcode]) => [adcode, short]),
)

export function provinceAdcode(name) {
  const full = normalizeProvince(name)
  const entry = PROVINCES.find(([, fullName]) => fullName === full)
  return entry ? PROVINCE_ADCODES[entry[0]] : null
}

export function provinceShortByAdcode(adcode) {
  return ADCODE_PROVINCES[String(adcode)] || null
}

// 民族名按常见集合剥离：用「1–4 个汉字 + 族」的通配会把「西双版纳傣族」削成「西」，
// 只认已知民族名更稳。
const ETHNIC = [
  '维吾尔', '柯尔克孜', '乌孜别克', '鄂温克', '鄂伦春', '达斡尔', '哈萨克', '塔吉克',
  '俄罗斯', '朝鲜', '蒙古', '土家', '哈尼', '傈僳', '拉祜', '纳西', '景颇', '仫佬',
  '布朗', '撒拉', '毛南', '仡佬', '锡伯', '阿昌', '普米', '德昂', '保安', '裕固',
  '塔塔尔', '独龙', '赫哲', '门巴', '珞巴', '基诺', '布依', '高山', '东乡',
  '回', '藏', '苗', '彝', '壮', '满', '侗', '瑶', '白', '傣', '黎', '佤', '畲',
  '水', '土', '羌', '怒', '京',
].sort((a, b) => b.length - a.length)
const ETHNIC_RE = new RegExp(`(?:${ETHNIC.join('|')})族$`)
const ADMIN_SUFFIX_RE = /(特别行政区|自治区|自治州|自治县|自治旗|林区|地区|新区|填海区|矿区|盟|市|县|区)$/

/** 地市/区县简称：去行政后缀与民族自治部分（恩施土家族苗族自治州 → 恩施） */
export function cityShortName(full) {
  let short = String(full || '').trim().replace(ADMIN_SUFFIX_RE, '')
  while (ETHNIC_RE.test(short)) short = short.replace(ETHNIC_RE, '')
  return short || String(full || '').trim()
}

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
