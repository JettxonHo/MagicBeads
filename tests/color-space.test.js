import { describe, it, expect } from 'vitest'
import { rgbToLab, labToRgb, hexToRgb, rgbToHex } from '../src/core/color-space.js'

describe('sRGB → LAB — 基准值断言', () => {
  it('黑色 RGB(0,0,0) → LAB(0,0,0)', () => {
    const [L, a, b] = rgbToLab([0, 0, 0])
    expect(L).toBeCloseTo(0, 2)
    expect(a).toBeCloseTo(0, 2)
    expect(b).toBeCloseTo(0, 2)
  })

  it('白色 RGB(255,255,255) → LAB(100,0,0)', () => {
    const [L, a, b] = rgbToLab([255, 255, 255])
    expect(L).toBeCloseTo(100, 2)
    expect(a).toBeCloseTo(0, 1)
    expect(b).toBeCloseTo(0, 1)
  })

  it('中灰 RGB(128,128,128) → L≈53.6, a≈0, b≈0', () => {
    const [L, a, b] = rgbToLab([128, 128, 128])
    expect(L).toBeCloseTo(53.59, 1)
    expect(Math.abs(a)).toBeLessThan(0.5)
    expect(Math.abs(b)).toBeLessThan(0.5)
  })
})

describe('sRGB ↔ LAB 往返一致性', () => {
  const samples = [
    [10, 20, 30], [128, 64, 200], [255, 0, 128],
    [200, 200, 50], [1, 1, 1], [123, 45, 67]
  ]

  for (const rgb of samples) {
    it(`rgbToLab→labToRgb 往返 RGB(${rgb}) 误差 < 1`, () => {
      const back = labToRgb(rgbToLab(rgb))
      expect(back[0]).toBeCloseTo(rgb[0], 0)
      expect(back[1]).toBeCloseTo(rgb[1], 0)
      expect(back[2]).toBeCloseTo(rgb[2], 0)
    })
  }
})

describe('HEX ↔ RGB 转换', () => {
  it('hexToRgb 解析正确', () => {
    expect(hexToRgb('#FFFFFF')).toEqual([255, 255, 255])
    expect(hexToRgb('#000000')).toEqual([0, 0, 0])
    expect(hexToRgb('#FAF4C8')).toEqual([250, 244, 200])
  })

  it('rgbToHex 格式正确且可往返', () => {
    expect(rgbToHex([255, 255, 255])).toBe('#FFFFFF')
    expect(rgbToHex([0, 0, 0])).toBe('#000000')
  })

  it('hexToRgb ∘ rgbToHex 恒等 (Mard 实色)', () => {
    const mardSamples = ['#FAF4C8', '#EC4899', '#18181B', '#22C55E']
    for (const hex of mardSamples) {
      const back = rgbToHex(hexToRgb(hex))
      expect(back).toBe(hex)
    }
  })
})
