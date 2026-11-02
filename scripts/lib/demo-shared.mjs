/**
 * 演示数据的共享语料与随机工具。
 *
 * 随机数由组件 id 播种后传入，这里只负责在给定 rand 下取样，
 * 保证同一份 spec 重复渲染结果一致。
 */

export const MONTHS = ['1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月']

export const PROVINCES = [
  '广东', '江苏', '浙江', '山东', '河南', '四川', '湖北', '湖南', '福建', '安徽', '河北', '陕西',
]

export const ZONES = ['华东', '华南', '华北', '华中', '西南', '西北', '东北', '海外']

export const SYSTEMS = ['订单中心', '支付网关', '用户服务', '库存服务', '消息队列', '数据同步', '报表服务', '搜索服务']

export const pick = (rand, list) => list[Math.floor(rand() * list.length)]
export const int = (rand, min, max) => Math.floor(min + rand() * (max - min + 1))

export function seriesValues(rand, count, min = 20, max = 100) {
  let v = int(rand, min, max)
  return Array.from({ length: count }, () => {
    v = Math.max(min, Math.min(max, v + int(rand, -12, 12)))
    return v
  })
}
