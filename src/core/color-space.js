/**
 * color-space.js — CIE 色彩空间转换
 *
 * 转换链: sRGB → Linear RGB → CIE XYZ (D65) → CIE L*a*b*
 *
 * 所有公式严格遵循 CIE 标准定义:
 * - sRGB gamma 校正: IEC 61966-2-1
 * - XYZ 转换矩阵: sRGB D65 参考白
 * - L*a*b* 定义: CIE 15.3 (2004)
 *
 * ⚠️ 本模块为纯数学计算，严禁引入任何框架 API (uni.*/wx.*/window.*)
 */

// CIE D65 标准白点
const D65 = { Xn: 0.95047, Yn: 1.00000, Zn: 1.08883 }

// sRGB gamma 解码: IEC 61966-2-1
// sRGB 使用分段 gamma: 线性段 + 幂函数段
function srgbToLinear(c) {
  // c 范围 [0, 1]
  return c <= 0.04045
    ? c / 12.92
    : Math.pow((c + 0.055) / 1.055, 2.4)
}

// sRGB gamma 编码 (LAB→RGB 时需要反向转换)
function linearToSrgb(c) {
  return c <= 0.0031308
    ? 12.92 * c
    : 1.055 * Math.pow(c, 1.0 / 2.4) - 0.055
}

/**
 * sRGB → Linear RGB
 * @param {number[]} rgb - [R, G, B] 范围 [0, 255]
 * @returns {number[]} [R, G, B] 范围 [0, 1] (linear)
 */
function rgbToLinear([r, g, b]) {
  return [
    srgbToLinear(r / 255),
    srgbToLinear(g / 255),
    srgbToLinear(b / 255),
  ]
}

/**
 * Linear RGB → CIE XYZ (D65)
 *
 * 矩阵来源: sRGB 规范 (IEC 61966-2-1) D65 参考白
 *
 * | X |   | 0.4124564  0.3575761  0.1804375 | | R |
 * | Y | = | 0.2126729  0.7151522  0.0721750 | | G |
 * | Z |   | 0.0193339  0.1191920  0.9503041 | | B |
 *
 * @param {number[]} linear - [R, G, B] linear 范围 [0, 1]
 * @returns {number[]} [X, Y, Z]
 */
function linearToXYZ([r, g, b]) {
  return [
    0.4124564 * r + 0.3575761 * g + 0.1804375 * b,
    0.2126729 * r + 0.7151522 * g + 0.0721750 * b,
    0.0193339 * r + 0.1191920 * g + 0.9503041 * b,
  ]
}

/**
 * CIE XYZ → CIE L*a*b*
 *
 * L* = 116 · f(Y/Yn) - 16
 * a* = 500 · (f(X/Xn) - f(Y/Yn))
 * b* = 200 · (f(Y/Yn) - f(Z/Zn))
 *
 * 其中 f(t) = t^(1/3)          当 t > (6/29)^3 ≈ 0.008856
 *            = t/(3·(6/29)^2) + 4/29   当 t ≤ (6/29)^3
 *
 * L* 范围 [0, 100]，a* 和 b* 理论范围约 [-128, 127]
 *
 * @param {number[]} xyz - [X, Y, Z]
 * @returns {number[]} [L, a, b] CIE L*a*b*
 */
function xyzToLab([x, y, z]) {
  // 相对于 D65 白点归一化
  const xr = x / D65.Xn
  const yr = y / D65.Yn
  const zr = z / D65.Zn

  const epsilon = 216 / 24389   // (6/29)^3 = 0.008856...
  const kappa = 24389 / 27      // 116 · (29/6)^2 / 8 = 903.3...

  function f(t) {
    return t > epsilon
      ? Math.cbrt(t)
      : (kappa * t + 16) / 116
  }

  const fx = f(xr)
  const fy = f(yr)
  const fz = f(zr)

  return [
    116 * fy - 16,        // L*
    500 * (fx - fy),      // a*
    200 * (fy - fz),      // b*
  ]
}

/**
 * sRGB → CIE L*a*b* (完整转换链)
 * @param {number[]} rgb - [R, G, B] 范围 [0, 255]
 * @returns {number[]} [L, a, b]
 */
function rgbToLab(rgb) {
  return xyzToLab(linearToXYZ(rgbToLinear(rgb)))
}

/**
 * HEX → RGB
 * @param {string} hex - 如 '#FAF4C8'
 * @returns {number[]} [R, G, B]
 */
function hexToRgb(hex) {
  const h = hex.replace('#', '')
  return [
    parseInt(h.substring(0, 2), 16),
    parseInt(h.substring(2, 4), 16),
    parseInt(h.substring(4, 6), 16),
  ]
}

/**
 * RGB → HEX
 * @param {number[]} rgb - [R, G, B] 范围 [0, 255]
 * @returns {string} 如 '#FAF4C8'
 */
function rgbToHex([r, g, b]) {
  return '#' + [r, g, b].map(v => Math.round(v).toString(16).padStart(2, '0').toUpperCase()).join('')
}

/**
 * 批量 RGB → LAB（用于色卡预计算）
 * @param {number[][]} rgbArray - [[R,G,B], ...]
 * @returns {number[][]} [[L,a,b], ...]
 */
function batchRgbToLab(rgbArray) {
  return rgbArray.map(rgb => rgbToLab(rgb))
}

// --- 反向转换 (用于 render.js 渲染时可能需要) ---

/**
 * CIE L*a*b* → CIE XYZ
 * @param {number[]} lab - [L, a, b]
 * @returns {number[]} [X, Y, Z]
 */
function labToXYZ([l, a, b]) {
  const fy = (l + 16) / 116
  const fx = a / 500 + fy
  const fz = fy - b / 200

  const epsilon = 216 / 24389
  const kappa = 24389 / 27

  function finv(t) {
    const t3 = t * t * t
    return t3 > epsilon ? t3 : (116 * t - 16) / kappa
  }

  return [
    finv(fx) * D65.Xn,
    finv(fy) * D65.Yn,
    finv(fz) * D65.Zn,
  ]
}

/**
 * CIE XYZ → Linear RGB
 * sRGB D65 逆矩阵
 */
function xyzToLinear([x, y, z]) {
  return [
    +3.2404542 * x - 1.5371385 * y - 0.4985314 * z,
    -0.9692660 * x + 1.8760108 * y + 0.0415560 * z,
    +0.0556434 * x - 0.2040259 * y + 1.0572252 * z,
  ]
}

/**
 * CIE L*a*b* → sRGB
 * @param {number[]} lab - [L, a, b]
 * @returns {number[]} [R, G, B] 范围 [0, 255]，clamp 到合法范围
 */
function labToRgb(lab) {
  const linear = xyzToLinear(labToXYZ(lab))
  return linear
    .map(c => linearToSrgb(Math.max(0, Math.min(1, c))))
    .map(c => Math.round(c * 255))
}

export {
  rgbToLab,
  rgbToLinear,
  linearToXYZ,
  xyzToLab,
  labToXYZ,
  xyzToLinear,
  labToRgb,
  hexToRgb,
  rgbToHex,
  batchRgbToLab,
  srgbToLinear,
  linearToSrgb,
  D65,
}
