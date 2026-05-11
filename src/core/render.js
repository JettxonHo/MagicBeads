/**
 * render.js — 图纸 Canvas 渲染引擎
 *
 * 负责将匹配结果渲染为彩色网格图和色号标注图。
 * 支持高清屏 DPR 适配，避免网格线过细或文字模糊。
 *
 * 导出为临时文件路径供保存/分享使用。
 */

const GRID_LINE_COLOR = '#CCCCCC'
const CODE_FONT_RATIO = 0.45

/**
 * 获取设备像素比
 * 小程序中通过 uni.getSystemInfoSync 获取
 */
function getDpr() {
  try {
    return uni.getSystemInfoSync().pixelRatio || 1
  } catch {
    return 1
  }
}

/**
 * 计算合适的单元格尺寸 (CSS 像素)
 * @param {number} gridWidth
 * @param {number} gridHeight
 * @param {number} maxCanvasSize - Canvas 最大 CSS 边长 (px)
 * @returns {number} cellSize (CSS px)
 */
function calcCellSize(gridWidth, gridHeight, maxCanvasSize) {
  const maxDim = Math.max(gridWidth, gridHeight)
  return Math.max(1, Math.floor(maxCanvasSize / maxDim))
}

/**
 * 渲染彩色网格
 *
 * @param {object} options
 * @param {Int32Array} options.indices
 * @param {number} options.gridWidth
 * @param {number} options.gridHeight
 * @param {Array} options.colors
 * @param {object} options.canvas
 * @param {object} options.ctx
 * @param {number} [options.cellSize]
 * @param {boolean} [options.showGrid=true]
 * @returns {{ canvasWidth: number, canvasHeight: number, cellSize: number }}
 */
export function renderColorGrid({
  indices,
  gridWidth,
  gridHeight,
  colors,
  canvas,
  ctx,
  cellSize,
  showGrid = true
}) {
  const dpr = getDpr()
  const cs = cellSize || calcCellSize(gridWidth, gridHeight, 4096 / dpr)
  const cw = gridWidth * cs
  const ch = gridHeight * cs

  // Canvas 物理像素 = CSS 像素 × dpr
  canvas.width = cw * dpr
  canvas.height = ch * dpr

  // 缩放上下文以匹配 DPR
  ctx.scale(dpr, dpr)

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, cw, ch)

  for (let row = 0; row < gridHeight; row++) {
    for (let col = 0; col < gridWidth; col++) {
      const idx = indices[row * gridWidth + col]
      ctx.fillStyle = colors[idx].hex
      ctx.fillRect(col * cs, row * cs, cs, cs)
    }
  }

  if (showGrid && cs >= 4) {
    ctx.strokeStyle = GRID_LINE_COLOR
    ctx.lineWidth = 1 / dpr // 1 物理像素宽的线
    ctx.beginPath()
    for (let x = 0; x <= cw; x += cs) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, ch)
    }
    for (let y = 0; y <= ch; y += cs) {
      ctx.moveTo(0, y)
      ctx.lineTo(cw, y)
    }
    ctx.stroke()
  }

  return { canvasWidth: cw, canvasHeight: ch, cellSize: cs }
}

/**
 * 渲染色号标注网格
 */
export function renderCodeGrid({
  indices,
  gridWidth,
  gridHeight,
  colors,
  canvas,
  ctx,
  cellSize,
  showGrid = true
}) {
  const dpr = getDpr()
  const cs = cellSize || calcCellSize(gridWidth, gridHeight, 4096 / dpr)
  const cw = gridWidth * cs
  const ch = gridHeight * cs

  canvas.width = cw * dpr
  canvas.height = ch * dpr
  ctx.scale(dpr, dpr)

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, cw, ch)

  const showText = cs >= 20

  for (let row = 0; row < gridHeight; row++) {
    for (let col = 0; col < gridWidth; col++) {
      const idx = indices[row * gridWidth + col]
      const color = colors[idx]

      ctx.fillStyle = color.hex
      ctx.fillRect(col * cs, row * cs, cs, cs)

      if (showText) {
        ctx.fillStyle = 'rgba(255,255,255,0.3)'
        ctx.fillRect(col * cs, row * cs, cs, cs)
      }
    }
  }

  if (showGrid && cs >= 4) {
    ctx.strokeStyle = GRID_LINE_COLOR
    ctx.lineWidth = 1 / dpr
    ctx.beginPath()
    for (let x = 0; x <= cw; x += cs) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, ch)
    }
    for (let y = 0; y <= ch; y += cs) {
      ctx.moveTo(0, y)
      ctx.lineTo(cw, y)
    }
    ctx.stroke()
  }

  if (showText) {
    const fontSize = Math.max(8, Math.floor(cs * CODE_FONT_RATIO))
    ctx.font = `bold ${fontSize}px sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    for (let row = 0; row < gridHeight; row++) {
      for (let col = 0; col < gridWidth; col++) {
        const idx = indices[row * gridWidth + col]
        const color = colors[idx]
        const cx = col * cs + cs / 2
        const cy = row * cs + cs / 2

        const [r, g, b] = color.rgb
        const lum = 0.299 * r + 0.587 * g + 0.114 * b
        ctx.fillStyle = lum < 128 ? '#FFFFFF' : '#333333'

        ctx.fillText(color.code, cx, cy)
      }
    }
  }

  return { canvasWidth: cw, canvasHeight: ch, cellSize: cs }
}

/**
 * 将 Canvas 导出为临时图片路径
 * @param {object} canvas
 * @returns {Promise<string>}
 */
export function canvasToTempFile(canvas) {
  return new Promise((resolve, reject) => {
    uni.canvasToTempFilePath({
      canvas,
      success: (res) => resolve(res.tempFilePath),
      fail: (err) => reject(new Error('Canvas 导出失败: ' + JSON.stringify(err)))
    })
  })
}
