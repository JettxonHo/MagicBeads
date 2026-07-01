<template>
  <view class="page" disable-scroll :style="{ height: pageHeight }">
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

    <!-- 加载状态 -->
    <view v-if="generating" class="loading-area">
      <text class="loading-text">正在生成专业图纸...</text>
    </view>

    <!-- 彩色/色号预览: 用原生 view 包裹解决自定义组件 flex 隔离问题 -->
    <view
      v-if="activeTab !== 'material' && !generating && currentPreviewInfo.url"
      class="viewer-wrap"
    >
      <GridViewer
        :key="currentPreviewInfo.url"
        :image-url="currentPreviewInfo.url"
        :image-width="currentPreviewInfo.width"
        :image-height="currentPreviewInfo.height"
      />
    </view>

    <!-- 材料清单 -->
    <MaterialList
      v-if="activeTab === 'material'"
      :list="patternStore.materialList"
    />

    <!-- 底部操作栏 -->
    <view class="bottom-bar">
      <button
        v-if="isShareView"
        class="bar-btn primary"
        @tap="goCreate"
      >
        <text class="bar-btn-text">我也要做</text>
      </button>
      <button
        v-else
        class="bar-btn primary"
        @tap="saveToAlbum"
        :disabled="saving"
      >
        <text class="bar-btn-text">{{ saving ? '保存中...' : '保存到相册' }}</text>
      </button>
      <button
        v-if="!isShareView"
        class="bar-btn secondary"
        open-type="share"
      >
        <text class="bar-btn-text dark">分享</text>
      </button>
    </view>

    <!-- 离屏 Canvas -->
    <view class="offscreen-wrapper">
      <canvas type="2d" id="offscreenCanvas"></canvas>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted, getCurrentInstance } from 'vue'
import { onReady, onLoad, onShareAppMessage } from '@dcloudio/uni-app'
import { usePatternStore } from '@/store/pattern'
import { ColorMatcher } from '@/core/color-matcher'
import { renderColorGrid, renderFullPattern, canvasToTempFile } from '@/core/render'
import { saveRecord, ensureCloudId, getSharedPattern, uploadPreview, getPreviewId } from '@/services/history-service'
import GridViewer from '@/components/GridViewer/index.vue'
import MaterialList from '@/components/MaterialList/index.vue'

const instance = getCurrentInstance()
const patternStore = usePatternStore()

// 用 JS 获取确定高度，解决 flex:1 坍塌
const pageHeight = ref('100vh')
try {
  if (typeof wx !== 'undefined' && wx.getWindowInfo) {
    pageHeight.value = wx.getWindowInfo().windowHeight + 'px'
  } else if (typeof uni !== 'undefined' && uni.getSystemInfoSync) {
    pageHeight.value = uni.getSystemInfoSync().windowHeight + 'px'
  }
} catch {}

const tabs = [
  { key: 'color', label: '彩色' },
  { key: 'code', label: '色号' },
  { key: 'material', label: '清单' }
]

const activeTab = ref('color')
const saving = ref(false)
const generating = ref(true)
const isShareView = ref(false)

const colorPreviewInfo = ref({ url: '', width: 300, height: 300 })
const codePreviewInfo = ref({ url: '', width: 300, height: 300 })

const currentPreviewInfo = computed(() => {
  return activeTab.value === 'code' ? codePreviewInfo.value : colorPreviewInfo.value
})

const matcher = new ColorMatcher()
const lastSavedLocalId = ref('')

onMounted(async () => {
  await matcher.loadCard('mard')
})

// ── 分享入口: 从分享链接加载 ──
onLoad(async (query) => {
  if (query && query.shareId) {
    isShareView.value = true
    generating.value = true
    const data = await getSharedPattern(query.shareId)
    if (data) {
      patternStore.loadFromHistory({
        config: data.config,
        indices: data.indices,
        materialList: data.materialList
      })
      patternStore.fromHistory = true
    } else {
      uni.showToast({ title: '图纸不存在或已被删除', icon: 'none' })
      setTimeout(() => uni.switchTab({ url: '/pages/index/index' }), 1500)
    }
  }
})

onReady(() => {
  setTimeout(() => generatePreviews(), 300)
})

// ── 分享给好友 ──
onShareAppMessage(async () => {
  const grid = patternStore.gridData
  if (!grid) {
    return { title: 'MagicBeads 拼豆图纸', path: '/pages/index/index' }
  }

  const title = `这张 ${grid.width}×${grid.height} 的图纸太赞了，送给你！`

  let sharePath = '/pages/index/index'
  let imageUrl = colorPreviewInfo.value.url || ''

  if (lastSavedLocalId.value) {
    const cloudId = await ensureCloudId(lastSavedLocalId.value)
    if (cloudId) {
      sharePath = `/pages/result/index?shareId=${cloudId}`

      // 优先用云存储 fileID (永久)，没有则上传
      const existingPreview = getPreviewId(lastSavedLocalId.value)
      if (existingPreview) {
        imageUrl = existingPreview
      } else if (colorPreviewInfo.value.url) {
        const fileID = await uploadPreview(lastSavedLocalId.value, colorPreviewInfo.value.url)
        if (fileID) imageUrl = fileID
      }
    }
  }

  return { title, path: sharePath, imageUrl }
})

function getOffscreenCanvas() {
  return new Promise((resolve, reject) => {
    const query = uni.createSelectorQuery().in(instance.proxy || instance)
    query
      .select('#offscreenCanvas')
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res || !res[0] || !res[0].node) {
          reject(new Error('Canvas 节点获取失败'))
          return
        }
        const canvas = res[0].node
        const ctx = canvas.getContext('2d')
        resolve({ canvas, ctx })
      })
  })
}

function waitForRender() {
  return new Promise((resolve) => setTimeout(resolve, 80))
}

async function renderAndExport(renderFn) {
  const { canvas, ctx } = await getOffscreenCanvas()
  const result = renderFn(canvas, ctx)
  await waitForRender()
  const url = await canvasToTempFile(canvas)
  return { result, url }
}

async function generatePreviews() {
  const grid = patternStore.gridData
  if (!grid) return

  const { indices, width, height } = grid
  const colors = matcher._colors
  if (!colors.length) return

  try {
    generating.value = true

    const colorOut = await renderAndExport((canvas, ctx) =>
      renderColorGrid({ indices, gridWidth: width, gridHeight: height, colors, canvas, ctx })
    )

    const totalCount = patternStore.materialList.reduce((s, m) => s + m.count, 0)
    const codeOut = await renderAndExport((canvas, ctx) =>
      renderFullPattern({
        indices, gridWidth: width, gridHeight: height, colors,
        materialList: patternStore.materialList, totalCount,
        canvas, ctx, cellSize: 20
      })
    )

    // 一次性赋值，各自独立宽高
    colorPreviewInfo.value = {
      url: colorOut.url,
      width: colorOut.result.canvasWidth,
      height: colorOut.result.canvasHeight
    }
    codePreviewInfo.value = {
      url: codeOut.url,
      width: codeOut.result.canvasWidth,
      height: codeOut.result.canvasHeight
    }

    generating.value = false

    // 自动存档到历史记录 (仅新生成的图纸)
    if (!patternStore.fromHistory) {
      autoSaveHistory(indices, width, height)
    }
  } catch (err) {
    console.error('预览生成失败:', err)
    generating.value = false
    uni.showToast({ title: '预览生成失败', icon: 'none' })
  }
}

function switchTab(key) {
  activeTab.value = key
}

function autoSaveHistory(indices, gridWidth, gridHeight) {
  const totalCount = patternStore.materialList.reduce((s, m) => s + m.count, 0)
  const colorCount = patternStore.materialList.length
  const id = saveRecord({
    title: `${gridWidth}×${gridHeight} 拼豆图纸`,
    config: { gridWidth, gridHeight, colorCount, totalCount },
    indices: Array.from(indices),
    materialList: patternStore.materialList
  })
  lastSavedLocalId.value = id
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

    const { canvas, ctx } = await getOffscreenCanvas()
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
    await waitForRender()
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

function goCreate() {
  const grid = patternStore.gridData
  if (grid) {
    const id = saveRecord({
      title: `${grid.width}×${grid.height} 拼豆图纸`,
      config: {
        gridWidth: grid.width,
        gridHeight: grid.height,
        colorCount: patternStore.materialList.length,
        totalCount: patternStore.materialList.reduce((s, m) => s + m.count, 0)
      },
      indices: Array.from(grid.indices),
      materialList: patternStore.materialList
    })
    lastSavedLocalId.value = id
  }
  isShareView.value = false
  uni.showToast({ title: '已收藏到我的图纸', icon: 'success' })
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  background: #FAFAFA;
  overflow: hidden;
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

/* === 加载状态 === */
.loading-area {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.loading-text {
  font-size: 28rpx;
  color: #71717A;
}

/* === 关键: 原生 view 包裹，flex:1 直接生效 === */
.viewer-wrap {
  flex: 1;
  position: relative;
  overflow: hidden;
}

/* === 离屏 Canvas === */
.offscreen-wrapper {
  position: fixed;
  left: -9999px;
  top: 0;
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
