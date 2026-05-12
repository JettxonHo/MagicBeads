<template>
  <view class="page" disable-scroll>
    <!-- Tab 栏 -->
    <view class="tab-bar">
      <view
        v-for="tab in tabs"
        :key="tab.key"
        :class="['tab-item', { active: activeTab === tab.key }]"
        @tap="switchTab(tab.key)"
      >
        <text class="tab-label">{{ tab.label }}</text>
        <view v-if="activeTab === tab.key" class="tab-indicator"></view>
      </view>
    </view>

    <!-- 彩色网格 -->
    <GridViewer
      v-if="activeTab !== 'material'"
      ref="viewerRef"
      :canvas-id="canvasId"
      :canvas-width="canvasWidth"
      :canvas-height="canvasHeight"
    />

    <!-- 材料清单 -->
    <MaterialList
      v-if="activeTab === 'material'"
      :list="patternStore.materialList"
    />

    <!-- 底部操作栏 -->
    <view class="bottom-bar">
      <button class="bar-btn primary" @tap="saveToAlbum" :disabled="saving">
        <text class="bar-btn-text">{{ saving ? '生成中...' : '保存到相册' }}</text>
      </button>
      <button class="bar-btn secondary" open-type="share">
        <text class="bar-btn-text dark">分享</text>
      </button>
    </view>

    <!-- 离屏 Canvas 用于完整图纸导出 -->
    <canvas type="2d" id="exportCanvas" style="position:fixed;left:-9999px;width:1px;height:1px;"></canvas>
  </view>
</template>

<script setup>
import { ref, onMounted, nextTick, getCurrentInstance } from 'vue'
import { usePatternStore } from '@/store/pattern'
import { ColorMatcher } from '@/core/color-matcher'
import { renderColorGrid, renderCodeGrid, renderFullPattern, canvasToTempFile } from '@/core/render'
import GridViewer from '@/components/GridViewer/index.vue'
import MaterialList from '@/components/MaterialList/index.vue'

const instance = getCurrentInstance()
const patternStore = usePatternStore()

const tabs = [
  { key: 'color', label: '彩色' },
  { key: 'code', label: '色号' },
  { key: 'material', label: '清单' }
]

const activeTab = ref('color')
const viewerRef = ref(null)
const canvasWidth = ref(300)
const canvasHeight = ref(300)
const saving = ref(false)

const matcher = new ColorMatcher()
const canvasId = ref('colorCanvas')

function switchTab(key) {
  activeTab.value = key
  if (key === 'material') return

  canvasId.value = key === 'color' ? 'colorCanvas' : 'codeCanvas'

  nextTick(() => {
    renderCurrentGrid()
  })
}

async function renderCurrentGrid() {
  if (!viewerRef.value) return
  const { canvas, ctx } = await viewerRef.value.getCanvasNode()
  const grid = patternStore.gridData
  if (!grid) return

  const { indices, width, height } = grid
  const colors = matcher._colors
  if (!colors.length) return

  const renderFn = activeTab.value === 'color' ? renderColorGrid : renderCodeGrid
  const result = renderFn({
    indices,
    gridWidth: width,
    gridHeight: height,
    colors,
    canvas,
    ctx
  })

  canvasWidth.value = result.canvasWidth
  canvasHeight.value = result.canvasHeight
}

async function saveToAlbum() {
  if (saving.value) return
  saving.value = true

  try {
    const authResult = await checkAlbumAuth()
    if (!authResult) return

    const grid = patternStore.gridData
    if (!grid) return

    const { indices, width, height } = grid
    const colors = matcher._colors
    if (!colors.length) return

    // 获取离屏 Canvas 用于导出
    const { canvas, ctx } = await getExportCanvas()

    renderFullPattern({
      indices,
      gridWidth: width,
      gridHeight: height,
      colors,
      materialList: patternStore.materialList,
      totalCount: patternStore.materialList.reduce((s, m) => s + m.count, 0),
      canvas,
      ctx
    })

    const filePath = await canvasToTempFile(canvas)

    await new Promise((resolve, reject) => {
      uni.saveImageToPhotosAlbum({
        filePath,
        success: resolve,
        fail: reject
      })
    })

    uni.showToast({ title: '已保存到相册', icon: 'success' })
  } catch (err) {
    console.error('保存失败:', err)
    if (isAuthDeny(err)) {
      showAuthGuide()
    } else {
      uni.showToast({ title: '保存失败，请重试', icon: 'none' })
    }
  } finally {
    saving.value = false
  }
}

function getExportCanvas() {
  return new Promise((resolve, reject) => {
    const query = uni.createSelectorQuery().in(instance.proxy || instance)
    query
      .select('#exportCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) {
          reject(new Error('导出 Canvas 节点获取失败'))
          return
        }
        const canvas = res[0].node
        const ctx = canvas.getContext('2d')
        resolve({ canvas, ctx })
      })
  })
}

function checkAlbumAuth() {
  return new Promise((resolve) => {
    uni.getSetting({
      success: (res) => {
        if (res.authSetting['scope.writePhotosAlbum'] === false) {
          showAuthGuide()
          resolve(false)
        } else {
          resolve(true)
        }
      },
      fail: () => resolve(true)
    })
  })
}

function isAuthDeny(err) {
  const msg = (err.errMsg || err.message || '').toLowerCase()
  return msg.includes('auth deny') || msg.includes('authorize')
}

function showAuthGuide() {
  uni.showModal({
    title: '需要相册权限',
    content: '请在设置中开启「保存到相册」权限，才能保存图纸',
    confirmText: '去设置',
    success: (res) => {
      if (res.confirm) uni.openSetting()
    }
  })
}

const pageReady = ref(false)

onMounted(async () => {
  await matcher.loadCard('mard')
  pageReady.value = true
  // 延迟渲染，等待页面生命周期完成
  setTimeout(() => {
    renderCurrentGrid()
  }, 100)
})
</script>

<style scoped>
.page {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
  background: #FAFAFA;
}

/* === Tab 栏 === */
.tab-bar {
  display: flex;
  background: #FFFFFF;
  border-bottom: 2rpx solid #E4E4E7;
  padding: 0 16rpx;
}

.tab-item {
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 24rpx 0 20rpx;
  position: relative;
}

.tab-label {
  font-size: 28rpx;
  font-weight: 500;
  color: #A1A1AA;
}

.tab-item.active .tab-label {
  color: #09090B;
  font-weight: 700;
}

.tab-indicator {
  position: absolute;
  bottom: 0;
  width: 48rpx;
  height: 6rpx;
  background: #EC4899;
  border-radius: 3rpx;
}

/* === 底部操作栏 === */
.bottom-bar {
  display: flex;
  gap: 16rpx;
  padding: 20rpx 32rpx;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  background: #FFFFFF;
  border-top: 2rpx solid #E4E4E7;
}

.bar-btn {
  flex: 1;
  height: 88rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: 12rpx;
}

.bar-btn.primary {
  background: #09090B;
}

.bar-btn.primary[disabled] {
  background: #52525B;
}

.bar-btn.secondary {
  background: #F4F4F5;
  border: 2rpx solid #E4E4E7;
}

.bar-btn:active:not([disabled]) {
  opacity: 0.85;
}

.bar-btn-text {
  font-size: 28rpx;
  font-weight: 700;
  color: #FFFFFF;
}

.bar-btn-text.dark {
  color: #52525B;
}
</style>
