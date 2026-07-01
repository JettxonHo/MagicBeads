import { describe, it, expect, beforeAll } from 'vitest'
import { ColorMatcher } from '../src/core/color-matcher.js'

describe('ColorMatcher', () => {
  let matcher

  beforeAll(async () => {
    matcher = new ColorMatcher()
    await matcher.loadCard('mard')
  })

  it('加载 Mard 291 色', () => {
    expect(matcher.count).toBe(291)
    expect(matcher.brandId).toBe('mard')
  })

  it('match 返回与精确 RGB 输入最接近的色卡颜色', () => {
    // 取色卡中某个真实颜色的 RGB，匹配应返回它自身
    const target = matcher.getColor(0)
    const result = matcher.match(target.rgb)
    expect(result.code).toBe(target.code)
  })

 it('match 对任意色卡颜色返回自身', () => {
    // 随机抽查多个色卡项
    for (const idx of [0, 50, 100, 200, 290]) {
      const c = matcher.getColor(idx)
      expect(matcher.match(c.rgb).code).toBe(c.code)
    }
  })

  it('matchBatch 与 match 结果一致', () => {
    const samples = [
      [250, 244, 200], [236, 72, 153], [9, 9, 11],
      [128, 128, 128], [255, 255, 255]
    ]
    const flat = new Uint8Array(samples.flat())
    const batchResult = matcher.matchBatch(flat, samples.length)

    for (let i = 0; i < samples.length; i++) {
      const single = matcher.match(samples[i])
      const batchColor = matcher.getColor(batchResult[i])
      expect(batchColor.code).toBe(single.code)
    }
  })

  it('matchBatch 索引数组长度 = 像素数', () => {
    const flat = new Uint8Array([255, 0, 0, 0, 255, 0])
    const result = matcher.matchBatch(flat, 2)
    expect(result.length).toBe(2)
    expect(result.every(i => i >= 0 && i < 291)).toBe(true)
  })
})
