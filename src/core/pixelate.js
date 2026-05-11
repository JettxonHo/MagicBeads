/**
 * pixelate.js — 图片像素化处理
 *
 * 将图片缩放到 N×N 网格并提取每个像素的 RGB 值。
 * 输出扁平数组 [R1,G1,B1, R2,G2,B2, ...] 供 ColorMatcher.matchBatch 消费。
 *
 * 在微信小程序中使用 uni.canvasToTempFilePath + Canvas 2D API。
 * 注意: 本模块依赖 uni.* API，不属于 src/core/ 纯算法层。
 * 但为了保持调用链简洁，将 Canvas 像素提取逻辑集中在此。
 */

/**
 * 像素化图片
 *
 * 流程:
 * 1. 获取图片原始尺寸
 * 2. 创建离屏 Canvas，绘制为 N×N
 * 3. 提取每个像素 RGB
 * 4. 返回扁平 RGB 数组 + 宽高
 *
 * @param {string} imagePath - 图片临时路径
 * @param {number} gridSize - 目标网格尺寸 (N×N)
 * @param {object} canvas - Canvas 实例 (通过 uni.createOffscreenCanvas 或模板 ref)
 * @param {object} ctx - Canvas 2D 上下文
 * @returns {Promise<{rgbFlat: Uint8Array, width: number, height: number}>}
 */
export function pixelate(imagePath, gridSize, canvas, ctx) {
  return new Promise((resolve, reject) => {
    const img = canvas.createImage()
    img.onload = () => {
      const w = gridSize
      const h = gridSize

      canvas.width = w
      canvas.height = h

      // 关闭抗锯齿以获得精确像素采样
      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'medium'
      ctx.drawImage(img, 0, 0, w, h)

      const imageData = ctx.getImageData(0, 0, w, h)
      const pixels = imageData.data // Uint8ClampedArray [R,G,B,A, R,G,B,A, ...]
      const pixelCount = w * h

      // 提取 RGB (跳过 Alpha 通道) 为扁平数组
      const rgbFlat = new Uint8Array(pixelCount * 3)
      for (let i = 0, j = 0; i < pixelCount; i++) {
        const offset = i * 4
        rgbFlat[j++] = pixels[offset]     // R
        rgbFlat[j++] = pixels[offset + 1] // G
        rgbFlat[j++] = pixels[offset + 2] // B
      }

      resolve({ rgbFlat, width: w, height: h })
    }
    img.onerror = (err) => reject(new Error('图片加载失败: ' + err))
    img.src = imagePath
  })
}

/**
 * 处理流水线: 像素化 + 颜色匹配
 *
 * @param {string} imagePath - 图片路径
 * @param {number} gridSize - 网格尺寸
 * @param {object} canvas - Canvas 实例
 * @param {object} ctx - Canvas 上下文
 * @param {import('./color-matcher.js').ColorMatcher} matcher - 已加载的匹配器
 * @returns {Promise<{indices: Int32Array, width: number, height: number}>}
 */
export async function processImage(imagePath, gridSize, canvas, ctx, matcher) {
  const { rgbFlat, width, height } = await pixelate(imagePath, gridSize, canvas, ctx)
  const pixelCount = width * height
  const indices = matcher.matchBatch(rgbFlat, pixelCount)
  return { indices, width, height }
}
