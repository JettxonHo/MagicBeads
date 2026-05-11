/**
 * render.js — 图纸 Canvas 渲染引擎
 *
 * 负责将匹配结果渲染为彩色网格图和色号标注图。
 * 使用离屏 Canvas 预渲染，避免主线程阻塞。
 *
 * 渲染策略:
 * - 小尺寸 (<=50): 直接在可见 Canvas 上渲染
 * - 大尺寸 (>50): 使用 OffscreenCanvas 预渲染为图片，主线程只做 drawImage
 *
 * 导出为临时文件路径供保存/分享使用。
 */

// 网格线颜色
const GRID_LINE_COLOR = '#CCCCCC'
const GRID_LINE_WIDTH = 0.5

// 色号文字配置
const CODE_FONT_COLOR = '#333333'
const CODE_FONT_RATIO = 0.45 // 字体大小 = cellSize * ratio

/**
 * 计算合适的单元格尺寸
 * @param {number} gridWidth
 * @param {number} gridHeight
 * @param {number} maxCanvasSize - Canvas 最大边长 (px)
 * @returns {number} cellSize
 */
function calcCellSize(gridWidth, gridHeight, maxCanvasSize) {
  const maxDim = Math.max(gridWidth, gridHeight)
  return Math.max(1, Math.floor(maxCanvasSize / maxDim))
}

/**
 * 渲染彩色网格
 *
 * @param {object} options
 * @param {Int32Array} options.indices - 色卡索引数组 (长度 = gridWidth * gridHeight)
 * @param {number} options.gridWidth
 * @param {number} options.gridHeight
 * @param {Array} options.colors - 色卡数据数组 (ColorItem[])
 * @param {object} options.canvas - Canvas 2D 实例
 * @param {object} options.ctx - Canvas 2D 上下文
 * @param {number} [options.cellSize] - 单元格尺寸 (默认自动计算)
 * @param {boolean} [options.showGrid=true] - 是否显示网格线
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
  const cs = cellSize || calcCellSize(gridWidth, gridHeight, 4096)
  const cw = gridWidth * cs
  const ch = gridHeight * cs

  canvas.width = cw
  canvas.height = ch

  // 填充背景白
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, cw, ch)

  // 绘制色块
  for (let row = 0; row < gridHeight; row++) {
    for (let col = 0; col < gridWidth; col++) {
      const idx = indices[row * gridWidth + col]
      const color = colors[idx]
      ctx.fillStyle = color.hex
      ctx.fillRect(col * cs, row * cs, cs, cs)
    }
  }

  // 绘制网格线
  if (showGrid && cs >= 4) {
    ctx.strokeStyle = GRID_LINE_COLOR
    ctx.lineWidth = GRID_LINE_WIDTH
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
 *
 * 每个格子中显示色号文字。格子太小时自动隐藏文字。
 *
 * @param {object} options - 同 renderColorGrid
 * @returns {{ canvasWidth: number, canvasHeight: number, cellSize: number }}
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
  const cs = cellSize || calcCellSize(gridWidth, gridHeight, 4096)
  const cw = gridWidth * cs
  const ch = gridHeight * cs

  canvas.width = cw
  canvas.height = ch

  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, cw, ch)

  const showText = cs >= 20 // 格子太小则不显示文字

  for (let row = 0; row < gridHeight; row++) {
    for (let col = 0; col < gridWidth; col++) {
      const idx = indices[row * gridWidth + col]
      const color = colors[idx]

      // 填充浅色背景 (降低饱和度以提升文字可读性)
      ctx.fillStyle = color.hex
      ctx.fillRect(col * cs, row * cs, cs, cs)

      // 叠加半透明白色让文字更清晰
      if (showText) {
        ctx.fillStyle = 'rgba(255,255,255,0.3)'
        ctx.fillRect(col * cs, row * cs, cs, cs)
      }
    }
  }

  // 绘制网格线
  if (showGrid && cs >= 4) {
    ctx.strokeStyle = GRID_LINE_COLOR
    ctx.lineWidth = GRID_LINE_WIDTH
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

  // 绘制色号文字
  if (showText) {
    const fontSize = Math.max(8, Math.floor(cs * CODE_FONT_RATIO))
    ctx.font = `bold ${fontSize}px sans-serif`
    ctx.fillStyle = CODE_FONT_COLOR
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'

    for (let row = 0; row < gridHeight; row++) {
      for (let col = 0; col < gridWidth; col++) {
        const idx = indices[row * gridWidth + col]
        const color = colors[idx]
        const cx = col * cs + cs / 2
        const cy = row * cs + cs / 2

        // 根据背景亮度选择文字颜色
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
 *
 * @param {object} canvas - Canvas 2D 实例
 * @returns {Promise<string>} 临时文件路径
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
