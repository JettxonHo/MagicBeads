/**
 * render.js — 图纸 Canvas 渲染引擎
 *
 * 三种渲染模式:
 * 1. renderColorGrid — App 内彩色预览 (轻量)
 * 2. renderCodeGrid   — App 内色号网格 (色块 + 色号文字)
 * 3. renderFullPattern — 完整图纸导出 (标题 + 标尺 + 网格 + 材料清单)
 *
 * 支持 DPR 适配，保证高清屏网格线/文字清晰。
 */

const GRID_LINE_COLOR = '#CCCCCC'
const CODE_FONT_RATIO = 0.38

function getDpr() {
  try {
    if (typeof wx !== 'undefined' && wx.getWindowInfo) {
      return wx.getWindowInfo().pixelRatio || 1
    }
    if (typeof uni !== 'undefined' && uni.getWindowInfo) {
      return uni.getWindowInfo().pixelRatio || 1
    }
    return 1
  } catch {
    return 1
  }
}

function calcCellSize(gridWidth, gridHeight, maxCanvasSize) {
  const maxDim = Math.max(gridWidth, gridHeight)
  return Math.max(1, Math.floor(maxCanvasSize / maxDim))
}

function hexLuminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16)
  const g = parseInt(hex.slice(3, 5), 16)
  const b = parseInt(hex.slice(5, 7), 16)
  return 0.299 * r + 0.587 * g + 0.114 * b
}

/**
 * 渲染彩色网格 (App 内轻量预览)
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

  canvas.width = cw * dpr
  canvas.height = ch * dpr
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
    ctx.lineWidth = 1 / dpr
    ctx.beginPath()
    for (let x = 0; x <= cw; x += cs) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); }
    for (let y = 0; y <= ch; y += cs) { ctx.moveTo(0, y); ctx.lineTo(cw, y); }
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
    for (let x = 0; x <= cw; x += cs) { ctx.moveTo(x, 0); ctx.lineTo(x, ch); }
    for (let y = 0; y <= ch; y += cs) { ctx.moveTo(0, y); ctx.lineTo(cw, y); }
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
 * 渲染完整图纸 (保存导出用)
 *
 * 布局: 标题 → 四周连续标尺(1,2,3...) → 网格(色块+色号+10格加粗线) → 底部材料清单(矩阵)
 *
 * 自适应策略:
 * - cellSize 默认 30px, 大网格自动缩小
 * - dpr=2, 超过 4096px 降为 1
 * - 材料清单动态高度, 每行 10 项
 * - 底部 100px 安全边距
 */
export function renderFullPattern({
  indices,
  gridWidth,
  gridHeight,
  colors,
  materialList,
  totalCount,
  canvas,
  ctx,
  cellSize
}) {
  const MAX_DIM = 4096
  const RULER = 32
  const PAD = 28
  const TITLE_H = 60
  const SAFE_BOTTOM = 160

  // ── 自适应 cellSize ──
  const extraH = PAD + TITLE_H + RULER * 2 + SAFE_BOTTOM + 200 // 200 = 分割线+标题+估算图例头
  const extraW = PAD * 2 + RULER * 2
  const maxCsByW = Math.floor((MAX_DIM - extraW) / gridWidth)
  const maxCsByH = Math.floor((MAX_DIM - extraH) / gridHeight)

  let cs = cellSize || 30
  cs = Math.min(cs, maxCsByW, maxCsByH)
  cs = Math.max(cs, 10)

  const gpW = gridWidth * cs
  const gpH = gridHeight * cs

  // ── 总宽度 (不含清单影响) ──
  const W = PAD + RULER + gpW + RULER + PAD

  // ── 材料清单动态计算: min 140px 单元格，均分撑满宽度 ──
  const LEGEND_MIN_CELL_W = 140
  const legendAvailW = W - 2 * PAD
  const lCols = Math.max(1, Math.floor(legendAvailW / LEGEND_MIN_CELL_W))
  const lCellW = Math.floor(legendAvailW / lCols)
  const lCellH = 40
  const lRows = Math.ceil(materialList.length / lCols)
  const lTitleH = 40
  const lH = lTitleH + lRows * lCellH

  const H = PAD + TITLE_H + RULER + gpH + RULER + 20 + lH + SAFE_BOTTOM

  // dpr: 超限降为 1
  const dpr = (W * 2 <= MAX_DIM && H * 2 <= MAX_DIM) ? 2 : 1

  canvas.width = W * dpr
  canvas.height = H * dpr
  ctx.scale(dpr, dpr)

  // 白底
  ctx.fillStyle = '#FFFFFF'
  ctx.fillRect(0, 0, W, H)

  // 关键坐标
  const gL = PAD + RULER
  const gT = PAD + TITLE_H + RULER
  const gR = gL + gpW
  const gB = gT + gpH

  // ══════════ 标题区 ══════════
  ctx.fillStyle = '#09090B'
  ctx.font = 'bold 18px sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('MagicBeads 拼豆图纸', PAD, PAD)

  ctx.fillStyle = '#71717A'
  ctx.font = '13px sans-serif'
  ctx.fillText(
    `${gridWidth} × ${gridHeight}  |  ${materialList.length} 色  |  ${totalCount} 颗拼豆`,
    PAD, PAD + 26
  )

  ctx.strokeStyle = '#D4D4D8'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, PAD + TITLE_H - 6)
  ctx.lineTo(W - PAD, PAD + TITLE_H - 6)
  ctx.stroke()

  // ══════════ 标尺区 ══════════
  ctx.fillStyle = '#F8F8FA'
  ctx.fillRect(gL, gT - RULER, gpW, RULER) // 上
  ctx.fillRect(gL, gB, gpW, RULER)          // 下
  ctx.fillRect(gL - RULER, gT, RULER, gpH)  // 左
  ctx.fillRect(gR, gT, RULER, gpH)           // 右

  // 标尺数字 — 从 1 开始连续标注
  const rulerFontSize = cs >= 20 ? 9 : 7
  ctx.fillStyle = '#3F3F46'
  ctx.font = `${rulerFontSize}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (let x = 0; x < gridWidth; x++) {
    const n = x + 1
    const cx = gL + x * cs + cs / 2
    ctx.fillText(n, cx, gT - RULER / 2)  // 上
    ctx.fillText(n, cx, gB + RULER / 2)  // 下
  }
  for (let y = 0; y < gridHeight; y++) {
    const n = y + 1
    const cy = gT + y * cs + cs / 2
    ctx.fillText(n, gL - RULER / 2, cy)  // 左
    ctx.fillText(n, gR + RULER / 2, cy)  // 右
  }

  // 标尺刻度线
  ctx.strokeStyle = '#A1A1AA'
  for (let x = 0; x <= gridWidth; x++) {
    const bold = x % 10 === 0
    ctx.lineWidth = bold ? 1 : 0.5
    const tl = bold ? 10 : 4
    ctx.beginPath(); ctx.moveTo(gL + x * cs, gT - 2); ctx.lineTo(gL + x * cs, gT - 2 - tl); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(gL + x * cs, gB + 2); ctx.lineTo(gL + x * cs, gB + 2 + tl); ctx.stroke()
  }
  for (let y = 0; y <= gridHeight; y++) {
    const bold = y % 10 === 0
    ctx.lineWidth = bold ? 1 : 0.5
    const tl = bold ? 10 : 4
    ctx.beginPath(); ctx.moveTo(gL - 2, gT + y * cs); ctx.lineTo(gL - 2 - tl, gT + y * cs); ctx.stroke()
    ctx.beginPath(); ctx.moveTo(gR + 2, gT + y * cs); ctx.lineTo(gR + 2 + tl, gT + y * cs); ctx.stroke()
  }

  // ══════════ 网格区: 色块 + 色号 ══════════
  const codeFontSize = Math.max(8, Math.floor(cs * CODE_FONT_RATIO))
  ctx.font = `bold ${codeFontSize}px sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'

  for (let y = 0; y < gridHeight; y++) {
    for (let x = 0; x < gridWidth; x++) {
      const idx = indices[y * gridWidth + x]
      const cx = gL + x * cs
      const cy = gT + y * cs

      // 色块
      ctx.fillStyle = colors[idx].hex
      ctx.fillRect(cx, cy, cs, cs)

      // 色号文字 (深底白字, 浅底黑字)
      const lum = hexLuminance(colors[idx].hex)
      ctx.fillStyle = lum < 128 ? 'rgba(255,255,255,0.9)' : 'rgba(0,0,0,0.55)'
      ctx.fillText(colors[idx].code, cx + cs / 2, cy + cs / 2)
    }
  }

  // ══════════ 网格线: 普通 + 每10格加粗 ══════════
  for (let x = 0; x <= gridWidth; x++) {
    const bold = x % 10 === 0
    ctx.strokeStyle = bold ? '#52525B' : '#C4C4C8'
    ctx.lineWidth = bold ? 1.8 : 0.5
    ctx.beginPath()
    ctx.moveTo(gL + x * cs, gT)
    ctx.lineTo(gL + x * cs, gB)
    ctx.stroke()
  }
  for (let y = 0; y <= gridHeight; y++) {
    const bold = y % 10 === 0
    ctx.strokeStyle = bold ? '#52525B' : '#C4C4C8'
    ctx.lineWidth = bold ? 1.8 : 0.5
    ctx.beginPath()
    ctx.moveTo(gL, gT + y * cs)
    ctx.lineTo(gR, gT + y * cs)
    ctx.stroke()
  }

  // 外边框
  ctx.strokeStyle = '#3F3F46'
  ctx.lineWidth = 2
  ctx.strokeRect(gL, gT, gpW, gpH)

  // ══════════ 底部材料清单 (动态栅格, min 140px 单元格均分) ══════════
  const lsY = gB + RULER + 18
  ctx.strokeStyle = '#D4D4D8'
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(PAD, lsY)
  ctx.lineTo(W - PAD, lsY)
  ctx.stroke()

  ctx.fillStyle = '#3F3F46'
  ctx.font = 'bold 13px sans-serif'
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  ctx.fillText('材料清单', PAD, lsY + 10)

  const loY = lsY + lTitleH
  const loX = (W - lCols * lCellW) / 2

  materialList.forEach((item, i) => {
    const col = i % lCols
    const row = Math.floor(i / lCols)
    const lx = loX + col * lCellW
    const ly = loY + row * lCellH

    // 色块 32×32, 垂直居中于 40px 行高 (DPR=2 下 64 物理像素)
    ctx.fillStyle = item.hex
    ctx.fillRect(lx + 4, ly + 4, 32, 32)
    ctx.strokeStyle = '#D4D4D8'
    ctx.lineWidth = 0.5
    ctx.strokeRect(lx + 4, ly + 4, 32, 32)

    // 色号 (加粗, 垂直居中于行高中线)
    ctx.fillStyle = '#09090B'
    ctx.textAlign = 'left'
    ctx.textBaseline = 'middle'
    ctx.font = 'bold 13px sans-serif'
    ctx.fillText(item.code, lx + 42, ly + 20)

    // 数量 (色号右侧, 紧随)
    const codeWidth = ctx.measureText(item.code).width
    ctx.fillStyle = '#71717A'
    ctx.font = '12px sans-serif'
    ctx.fillText('×' + item.count, lx + 42 + codeWidth + 6, ly + 20)
  })

  return { canvasWidth: W, canvasHeight: H }
}

/**
 * 将 Canvas 导出为临时图片路径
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
