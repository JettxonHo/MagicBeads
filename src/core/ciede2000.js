/**
 * ciede2000.js — CIEDE2000 色差算法
 *
 * 实现 CIE 142-2001 (ISO 11664-6) 标准定义的 ΔE*00 色差公式。
 * 这是目前工业界最准确的人眼感知色差度量，相比 ΔE*76 (欧几里得距离)
 * 和 ΔE*94 有显著改进，尤其在：
 *   - 亮度/色度/色调交叉项的感知权重
 *   - 蓝色区域色度位移的特殊校正 (RT 项)
 *   - 低饱和度颜色的灰色感知修正
 *
 * 参考论文:
 *   Sharma, Wu, Dalal (2005) "The CIEDE2000 Color-Difference Formula"
 *   DOI: 10.1002/col.20070
 *
 * 注意: 本模块为纯数学计算，严禁引入任何框架 API
 */

// 算法参数常数 (CIE 标准推荐值)
const KL = 1.0  // 亮度权重因子
const KC = 1.0  // 色度权重因子
const KH = 1.0  // 色调权重因子

/**
 * 计算 CIEDE2000 ΔE*00 色差
 *
 * @param {number[]} lab1 - [L1*, a1*, b1*] 参考色
 * @param {number[]} lab2 - [L2*, a2*, b2*] 样本色
 * @returns {number} ΔE*00 色差值，越小表示越接近
 */
function deltaE(lab1, lab2) {
  const [L1, a1, b1] = lab1
  const [L2, a2, b2] = lab2

  // ---- Step 1: 计算 CIELAB 明度、色度、色调 ----

  // C*ab = sqrt(a*^2 + b*^2)
  const C1ab = Math.sqrt(a1 * a1 + b1 * b1)
  const C2ab = Math.sqrt(a2 * a2 + b2 * b2)

  // C*ab 的算术平均值
  const CabAvg = (C1ab + C2ab) / 2.0

  // G 因子: 色度加权函数，压缩高色度值以匹配人眼感知
  // G = 0.5 * (1 - sqrt(C^7 / (C^7 + 25^7)))
  const CabAvg7 = Math.pow(CabAvg, 7)
  const pow25_7 = 6103515625.0  // 25^7 = 6103515625
  const G = 0.5 * (1.0 - Math.sqrt(CabAvg7 / (CabAvg7 + pow25_7)))

  // 调整后的 a' 值 (含 G 因子校正)
  const a1p = a1 * (1.0 + G)
  const a2p = a2 * (1.0 + G)

  // 调整后的色度 C'
  const C1p = Math.sqrt(a1p * a1p + b1 * b1)
  const C2p = Math.sqrt(a2p * a2p + b2 * b2)

  // 调整后的色调角 h' (弧度)，归一化到 [0, 2π)
  // atan2 返回 [-π, π]，需转换为 [0, 2π) 以匹配 CIEDE2000 标准定义
  let h1p = Math.atan2(b1, a1p)
  let h2p = Math.atan2(b2, a2p)
  if (h1p < 0) h1p += 2.0 * Math.PI
  if (h2p < 0) h2p += 2.0 * Math.PI

  // ---- Step 2: 计算 ΔL', ΔC', ΔH' ----

  // ΔL' = L2 - L1
  const dLp = L2 - L1

  // ΔC' = C2' - C1'
  const dCp = C2p - C1p

  // Δh' (色调角差) — 需要特殊处理跨越 0°/360° 的情况
  let dhp
  if (C1p * C2p === 0) {
    // 任一色度为 0 (灰色)，色调差无意义
    dhp = 0
  } else if (Math.abs(h2p - h1p) <= Math.PI) {
    dhp = h2p - h1p
  } else if (h2p - h1p > Math.PI) {
    dhp = h2p - h1p - 2.0 * Math.PI
  } else {
    dhp = h2p - h1p + 2.0 * Math.PI
  }

  // ΔH' = 2 * sqrt(C1' * C2') * sin(Δh'/2)
  const dHp = 2.0 * Math.sqrt(C1p * C2p) * Math.sin(dhp / 2.0)

  // ---- Step 3: 计算 CIEDE2000 加权函数 ----

  // L', C', H' 的算术平均值
  const LpAvg = (L1 + L2) / 2.0
  const CpAvg = (C1p + C2p) / 2.0

  // h' 平均值 — 需要特殊处理跨 0°/360° 情况
  let hpAvg
  if (C1p * C2p === 0) {
    hpAvg = h1p + h2p
  } else if (Math.abs(h1p - h2p) <= Math.PI) {
    hpAvg = (h1p + h2p) / 2.0
  } else if (h1p + h2p < 2.0 * Math.PI) {
    hpAvg = (h1p + h2p + 2.0 * Math.PI) / 2.0
  } else {
    hpAvg = (h1p + h2p - 2.0 * Math.PI) / 2.0
  }

  // T 因子: 色调权重函数 (含蓝色区域校正项)
  const hpAvgDeg = hpAvg * 180.0 / Math.PI  // 转为角度
  const T = 1.0
    - 0.17 * Math.cos((hpAvgDeg - 30.0) * Math.PI / 180.0)
    + 0.24 * Math.cos(2.0 * hpAvgDeg * Math.PI / 180.0)
    + 0.32 * Math.cos((3.0 * hpAvgDeg + 6.0) * Math.PI / 180.0)
    - 0.20 * Math.cos((4.0 * hpAvgDeg - 63.0) * Math.PI / 180.0)

  // SL: 亮度权重
  const LpAvg50sq = (LpAvg - 50.0) * (LpAvg - 50.0)
  const SL = 1.0 + 0.015 * LpAvg50sq / Math.sqrt(20.0 + LpAvg50sq)

  // SC: 色度权重
  const SC = 1.0 + 0.045 * CpAvg

  // SH: 色调权重
  const SH = 1.0 + 0.015 * CpAvg * T

  // RT: 色调旋转项 — 蓝色区域特殊校正
  // 当平均色调角在 275° 附近时，人眼对色差的敏感度会变化
  const CpAvg7 = Math.pow(CpAvg, 7)
  const RC = 2.0 * Math.sqrt(CpAvg7 / (CpAvg7 + pow25_7))
  const hpAvgDegDelta = hpAvgDeg - 275.0
  const hpAvgDegDelta25 = hpAvgDegDelta * hpAvgDegDelta
  const dtheta = 30.0 * Math.exp(-hpAvgDegDelta25 / (25.0 * 25.0))
  const RCcos = Math.cos(dtheta * Math.PI / 180.0)
  const RT = -Math.sin(2.0 * dtheta * Math.PI / 180.0) * RC

  // ---- Step 4: 计算 ΔE*00 ----

  const lTerm = dLp / (KL * SL)
  const cTerm = dCp / (KC * SC)
  const hTerm = dHp / (KH * SH)

  return Math.sqrt(
    lTerm * lTerm
    + cTerm * cTerm
    + hTerm * hTerm
    + RT * cTerm * hTerm
  )
}

/**
 * 批量计算色差: 查找最接近的色卡颜色
 *
 * 性能优化:
 * - 无中间数组分配，直接在循环中比较
 * - 提前展开色卡数组，避免属性访问开销
 * - 使用预计算的 LAB 值，不重复转换
 *
 * @param {number[]} lab - [L, a, b] 目标色的 LAB 值
 * @param {number[]} labFlat - 色卡 LAB 扁平数组 [L1,a1,b1, L2,a2,b2, ...]
 * @param {number[]} cardIndex - 色卡索引数组 [0, 1, 2, ...] 与 labFlat 对应
 * @returns {number} 最接近颜色的索引
 */
function findNearest(lab, labFlat, cardIndex) {
  const [L, a, b] = lab
  const len = cardIndex.length
  let minDE = Infinity
  let minIdx = 0

  for (let i = 0, fi = 0; i < len; i++, fi += 3) {
    const dE = deltaEFlat(L, a, b, labFlat[fi], labFlat[fi + 1], labFlat[fi + 2])
    if (dE < minDE) {
      minDE = dE
      minIdx = cardIndex[i]
    }
  }

  return minIdx
}

/**
 * 内联 deltaE — 避免数组解构开销
 * 直接接收 6 个数值参数，用于高频批量匹配
 */
function deltaEFlat(L1, a1, b1, L2, a2, b2) {
  const C1ab = Math.sqrt(a1 * a1 + b1 * b1)
  const C2ab = Math.sqrt(a2 * a2 + b2 * b2)
  const CabAvg = (C1ab + C2ab) * 0.5
  const CabAvg7 = Math.pow(CabAvg, 7)
  const pow25_7 = 6103515625.0
  const G = 0.5 * (1.0 - Math.sqrt(CabAvg7 / (CabAvg7 + pow25_7)))

  const a1p = a1 * (1.0 + G)
  const a2p = a2 * (1.0 + G)
  const C1p = Math.sqrt(a1p * a1p + b1 * b1)
  const C2p = Math.sqrt(a2p * a2p + b2 * b2)

  const h1p = Math.atan2(b1, a1p)
  const h2p = Math.atan2(b2, a2p)
  const h1p_norm = h1p < 0 ? h1p + 6.283185307179586 : h1p
  const h2p_norm = h2p < 0 ? h2p + 6.283185307179586 : h2p

  const dLp = L2 - L1
  const dCp = C2p - C1p

  let dhp
  const prodC = C1p * C2p
  if (prodC === 0) {
    dhp = 0
  } else {
    const diff = h2p_norm - h1p_norm
    if (Math.abs(diff) <= Math.PI) {
      dhp = diff
    } else if (diff > Math.PI) {
      dhp = diff - 6.283185307179586
    } else {
      dhp = diff + 6.283185307179586
    }
  }

  const dHp = 2.0 * Math.sqrt(prodC) * Math.sin(dhp * 0.5)

  const LpAvg = (L1 + L2) * 0.5
  const CpAvg = (C1p + C2p) * 0.5

  let hpAvg
  if (prodC === 0) {
    hpAvg = h1p_norm + h2p_norm
  } else {
    const diff = h1p_norm - h2p_norm
    if (Math.abs(diff) <= Math.PI) {
      hpAvg = (h1p_norm + h2p_norm) * 0.5
    } else if (h1p_norm + h2p_norm < 6.283185307179586) {
      hpAvg = (h1p_norm + h2p_norm + 6.283185307179586) * 0.5
    } else {
      hpAvg = (h1p_norm + h2p_norm - 6.283185307179586) * 0.5
    }
  }

  const hpAvgDeg = hpAvg * 57.29577951308232
  const T = 1.0
    - 0.17 * Math.cos((hpAvgDeg - 30.0) * 0.017453292519943295)
    + 0.24 * Math.cos(hpAvgDeg * 0.03490658503988659)
    + 0.32 * Math.cos((3.0 * hpAvgDeg + 6.0) * 0.017453292519943295)
    - 0.20 * Math.cos((4.0 * hpAvgDeg - 63.0) * 0.017453292519943295)

  const LpAvg50sq = (LpAvg - 50.0) * (LpAvg - 50.0)
  const SL = 1.0 + 0.015 * LpAvg50sq / Math.sqrt(20.0 + LpAvg50sq)
  const SC = 1.0 + 0.045 * CpAvg
  const SH = 1.0 + 0.015 * CpAvg * T

  const CpAvg7 = Math.pow(CpAvg, 7)
  const RC = 2.0 * Math.sqrt(CpAvg7 / (CpAvg7 + pow25_7))
  const dDelta = hpAvgDeg - 275.0
  const dtheta = 30.0 * Math.exp(-(dDelta * dDelta) / 625.0)
  const RT = -0.8417203539980632 * Math.sin(2.0 * dtheta * 0.017453292519943295) * RC

  const lTerm = dLp / SL
  const cTerm = dCp / SC
  const hTerm = dHp / SH

  return Math.sqrt(lTerm * lTerm + cTerm * cTerm + hTerm * hTerm + RT * cTerm * hTerm)
}

export { deltaE, deltaEFlat, findNearest, KL, KC, KH }
