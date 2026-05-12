/**
 * pixelate.js — 图片像素化处理
 *
 * 支持非正方形图片：最长边 = gridSize，短边按比例缩放。
 * 支持 PNG 透明度检测：alpha < 128 的像素替换为 H1。
 *
 * 依赖 uni.* Canvas API，不属于 src/core/ 纯算法层。
 */

/**
 * 像素化图片
 */
export function pixelate(imagePath, gridSize, canvas, ctx) {
  return new Promise((resolve, reject) => {
    const img = canvas.createImage()

    const timeout = setTimeout(() => {
      reject(new Error('图片加载超时'))
    }, 10000)

    img.onload = () => {
      clearTimeout(timeout)
      const origW = img.width
      const origH = img.height

      if (!origW || !origH) {
        reject(new Error('图片尺寸为0'))
        return
      }

      // 保持宽高比: 最长边 = gridSize
      let w, h
      if (origW >= origH) {
        w = gridSize
        h = Math.max(1, Math.round(gridSize * origH / origW))
      } else {
        h = gridSize
        w = Math.max(1, Math.round(gridSize * origW / origH))
      }

      canvas.width = w
      canvas.height = h

      ctx.imageSmoothingEnabled = true
      ctx.imageSmoothingQuality = 'medium'
      ctx.drawImage(img, 0, 0, w, h)

      const imageData = ctx.getImageData(0, 0, w, h)
      const pixels = imageData.data
      const pixelCount = w * h

      const rgbaFlat = new Uint8Array(pixelCount * 4)
      for (let i = 0; i < pixelCount * 4; i++) {
        rgbaFlat[i] = pixels[i]
      }

      resolve({ rgbaFlat, width: w, height: h })
    }
    img.onerror = (err) => {
      clearTimeout(timeout)
      reject(new Error('图片加载失败: ' + err))
    }
    img.src = imagePath
  })
}

/**
 * 处理流水线: 像素化 + 透明检测 + 颜色匹配
 */
export async function processImage(imagePath, gridSize, canvas, ctx, matcher) {
  const { rgbaFlat, width, height } = await pixelate(imagePath, gridSize, canvas, ctx)
  const pixelCount = width * height

  // 找 H1 索引
  const h1Index = matcher._colors.findIndex(c => c.code === 'H1')
  const h1 = h1Index === -1 ? 0 : h1Index

  // 分离透明/不透明像素
  const opaqueRgbFlat = new Uint8Array(pixelCount * 3)
  const opaqueMap = new Int32Array(pixelCount)
  let opaqueCount = 0

  for (let p = 0; p < pixelCount; p++) {
    const alpha = rgbaFlat[p * 4 + 3]
    if (alpha < 128) {
      opaqueMap[p] = -1
    } else {
      opaqueMap[p] = opaqueCount
      const off = opaqueCount * 3
      opaqueRgbFlat[off] = rgbaFlat[p * 4]
      opaqueRgbFlat[off + 1] = rgbaFlat[p * 4 + 1]
      opaqueRgbFlat[off + 2] = rgbaFlat[p * 4 + 2]
      opaqueCount++
    }
  }

  // 批量匹配不透明像素
  const opaqueIndices = opaqueCount > 0
    ? matcher.matchBatch(opaqueRgbFlat, opaqueCount)
    : new Int32Array(0)

  // 组装结果
  const indices = new Int32Array(pixelCount)
  let oi = 0
  for (let p = 0; p < pixelCount; p++) {
    if (opaqueMap[p] === -1) {
      indices[p] = h1
    } else {
      indices[p] = opaqueIndices[oi++]
    }
  }

  return { indices, width, height }
}
