/**
 * color-matcher.js — 通配色号匹配器
 *
 * 品牌无关的颜色匹配接口。核心算法只负责 "RGB → 最近色"，
 * 不关心具体品牌。换品牌 = 换数据源。
 *
 * 架构约束:
 * - 本模块属于 src/core/，严禁引用框架专属 API
 * - 色卡数据通过 loadCard() 异步加载，不硬编码
 *
 * 性能设计:
 * - loadCard 时将色卡数据预处理为扁平 TypedArray (Float64Array)
 * - matchBatch 使用内联 deltaEFlat 避免函数调用和数组解构开销
 * - 无 GC 压力: 匹配过程零中间对象分配
 */

import { rgbToLab } from './color-space.js'
import { deltaEFlat } from './ciede2000.js'

/**
 * @typedef {Object} ColorItem
 * @property {string} code  - 色号 (如 'A1', 'B12')
 * @property {string} hex   - HEX 值 (如 '#FAF4C8')
 * @property {number[]} rgb - [R, G, B] 范围 [0-255]
 * @property {number[]} lab - [L, a, b] 预计算 CIE LAB
 * @property {string} series - 系列 (如 'A', 'B')
 */

class ColorMatcher {
  constructor() {
    /** @type {ColorItem[]} 原始色卡数据 */
    this._colors = []

    /** @type {Float64Array} 扁平 LAB 数组 [L1,a1,b1, L2,a2,b2, ...] */
    this._labFlat = null

    /** @type {number} 色卡颜色数量 */
    this._count = 0

    /** @type {string} 当前加载的品牌 ID */
    this._brandId = null
  }

  /**
   * 加载色卡数据并预处理
   *
   * 数据源可以是:
   *   - 本地 JSON 文件 (import/require)
   *   - 微信云数据库查询结果
   *   - 任何返回 ColorItem[] 的异步数据源
   *
   * @param {string} brandId - 品牌标识 ('mard', 'perler', etc.)
   * @param {ColorItem[]} [colorData] - 可选: 直接传入色卡数据。不传则使用内置数据。
   * @returns {Promise<void>}
   */
  async loadCard(brandId, colorData) {
    this._brandId = brandId

    if (colorData) {
      this._colors = colorData
    } else {
      // 默认从内置 JSON 加载
      // UniApp/webpack 会将 JSON 作为模块打包
      const data = await this._loadBuiltin(brandId)
      this._colors = data
    }

    this._count = this._colors.length

    // 预处理: 将 LAB 值扁平化为连续数组
    // 用 Float64Array 比 JS Array 更省内存且访问更快
    this._labFlat = new Float64Array(this._count * 3)
    for (let i = 0; i < this._count; i++) {
      const lab = this._colors[i].lab
      const offset = i * 3
      this._labFlat[offset] = lab[0]
      this._labFlat[offset + 1] = lab[1]
      this._labFlat[offset + 2] = lab[2]
    }
  }

  /**
   * 内置色卡加载（子类或未来版本可覆盖此方法从云数据库加载）
   * @param {string} brandId
   * @returns {Promise<ColorItem[]>}
   */
  async _loadBuiltin(brandId) {
    // UniApp 支持 import 动态 JSON
    const mardColors = require('../data/mard-colors.json')
    if (brandId === 'mard') {
      return mardColors
    }
    throw new Error(`Unknown color card: ${brandId}. Available: mard`)
  }

  /**
   * 单色匹配: 找到与输入 RGB 最接近的色卡颜色
   *
   * @param {number[]} rgb - [R, G, B] 范围 [0-255]
   * @returns {ColorItem} 最接近的色卡颜色
   */
  match(rgb) {
    const lab = rgbToLab(rgb)
    const idx = this._findNearestIndex(lab[0], lab[1], lab[2])
    return this._colors[idx]
  }

  /**
   * 批量匹配: 对多个 RGB 值同时匹配
   *
   * 用于 pixelate.js 处理 N×N 像素网格时的高频调用。
   * 直接接收扁平 RGB 数组以减少中间数组分配。
   *
   * @param {number[]|Uint8Array} rgbFlat - 扁平 RGB 数组 [R1,G1,B1, R2,G2,B2, ...]
   * @param {number} pixelCount - 像素数量
   * @returns {Int32Array} 每个像素匹配到的色卡索引数组
   */
  matchBatch(rgbFlat, pixelCount) {
    const result = new Int32Array(pixelCount)
    const labFlat = this._labFlat
    const count = this._count

    for (let p = 0; p < pixelCount; p++) {
      const r = rgbFlat[p * 3]
      const g = rgbFlat[p * 3 + 1]
      const b = rgbFlat[p * 3 + 2]

      // 内联 rgbToLab 避免函数调用开销
      // sRGB gamma decode
      const lr = (r / 255) <= 0.04045 ? (r / 255) / 12.92 : Math.pow(((r / 255) + 0.055) / 1.055, 2.4)
      const lg = (g / 255) <= 0.04045 ? (g / 255) / 12.92 : Math.pow(((g / 255) + 0.055) / 1.055, 2.4)
      const lb = (b / 255) <= 0.04045 ? (b / 255) / 12.92 : Math.pow(((b / 255) + 0.055) / 1.055, 2.4)

      // Linear RGB → XYZ (D65)
      const X = 0.4124564 * lr + 0.3575761 * lg + 0.1804375 * lb
      const Y = 0.2126729 * lr + 0.7151522 * lg + 0.0721750 * lb
      const Z = 0.0193339 * lr + 0.1191920 * lg + 0.9503041 * lb

      // XYZ → L*a*b*
      const xr = X / 0.95047
      const yr = Y / 1.0
      const zr = Z / 1.08883
      const eps = 0.008856451679035631  // (6/29)^3
      const kap = 903.2962962962963      // 24389/27
      const fx = xr > eps ? Math.cbrt(xr) : (kap * xr + 16) / 116
      const fy = yr > eps ? Math.cbrt(yr) : (kap * yr + 16) / 116
      const fz = zr > eps ? Math.cbrt(zr) : (kap * zr + 16) / 116
      const L = 116 * fy - 16
      const A = 500 * (fx - fy)
      const B = 200 * (fy - fz)

      // 在色卡中查找最近色
      let minDE = Infinity
      let minIdx = 0
      for (let i = 0, fi = 0; i < count; i++, fi += 3) {
        const dE = deltaEFlat(L, A, B, labFlat[fi], labFlat[fi + 1], labFlat[fi + 2])
        if (dE < minDE) {
          minDE = dE
          minIdx = i
        }
      }

      result[p] = minIdx
    }

    return result
  }

  /**
   * 获取色卡颜色项（通过索引）
   * @param {number} index
   * @returns {ColorItem}
   */
  getColor(index) {
    return this._colors[index]
  }

  /**
   * 获取当前色卡颜色数量
   * @returns {number}
   */
  get count() {
    return this._count
  }

  /**
   * 获取当前品牌 ID
   * @returns {string}
   */
  get brandId() {
    return this._brandId
  }

  /**
   * 内部: 查找最近色索引
   */
  _findNearestIndex(L, a, b) {
    const labFlat = this._labFlat
    const count = this._count
    let minDE = Infinity
    let minIdx = 0

    for (let i = 0, fi = 0; i < count; i++, fi += 3) {
      const dE = deltaEFlat(L, a, b, labFlat[fi], labFlat[fi + 1], labFlat[fi + 2])
      if (dE < minDE) {
        minDE = dE
        minIdx = i
      }
    }

    return minIdx
  }
}

// 导出单例和类（单例用于简单场景，类用于多品牌场景）
const matcher = new ColorMatcher()
export { ColorMatcher, matcher }
export default matcher
