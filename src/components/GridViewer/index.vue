<template>
  <view
    class="grid-viewer"
    disable-scroll
    @touchstart="onTouchStart"
    @touchmove.stop.prevent="onTouchMove"
    @touchend="onTouchEnd"
    @touchcancel="onTouchEnd"
    catchtouchmove
  >
    <view
      class="grid-content"
      :style="transformStyle"
    >
      <canvas
        type="2d"
        :id="canvasId"
        class="grid-canvas"
        :style="canvasStyle"
      />
    </view>

    <!-- 缩放控制栏 -->
    <view class="zoom-bar">
      <view class="zoom-btn" @tap="zoomOut">
        <text class="zoom-icon">-</text>
      </view>
      <view class="zoom-track">
        <view class="zoom-fill" :style="{ width: zoomPercent + '%' }"></view>
      </view>
      <view class="zoom-btn" @tap="zoomIn">
        <text class="zoom-icon">+</text>
      </view>
      <view class="zoom-badge">
        <text class="zoom-text">{{ Math.round(scale * 100) }}%</text>
      </view>
    </view>

    <!-- 拖动提示 -->
    <view v-if="showHint" class="drag-hint">
      <text class="hint-text">双指缩放 / 单指拖动</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, nextTick, onMounted, getCurrentInstance, watch } from 'vue'

const instance = getCurrentInstance()

const props = defineProps({
  canvasId: { type: String, default: 'gridCanvas' },
  canvasWidth: { type: Number, default: 300 },
  canvasHeight: { type: Number, default: 300 }
})

const scale = ref(1)
const translateX = ref(0)
const translateY = ref(0)
const showHint = ref(true)

// Canvas 尺寸变化时自动 fit-to-screen
watch(() => [props.canvasWidth, props.canvasHeight], () => {
  // 延迟执行，避免页面生命周期冲突
  setTimeout(() => fitToScreen(), 50)
}, { immediate: false })

function getWindowSize() {
  try {
    if (typeof wx !== 'undefined' && wx.getWindowInfo) {
      const info = wx.getWindowInfo()
      return { width: info.windowWidth, height: info.windowHeight }
    }
  } catch {}
  const sysInfo = uni.getSystemInfoSync()
  return { width: sysInfo.windowWidth, height: sysInfo.windowHeight }
}

function fitToScreen() {
  const { width: viewW, height: rawH } = getWindowSize()
  const viewH = rawH - 100
  const cw = props.canvasWidth
  const ch = props.canvasHeight

  if (cw <= 0 || ch <= 0) return

  // 计算适配缩放比，留 16px 边距
  const fitScale = Math.min(
    (viewW - 32) / cw,
    (viewH - 32) / ch,
    1 // 不放大超过原始尺寸
  )

  scale.value = fitScale
  // 居中
  translateX.value = (viewW - cw * fitScale) / 2
  translateY.value = Math.max(16, (viewH - ch * fitScale) / 2)
}

const zoomPercent = computed(() => {
  return Math.round(((scale.value - 0.2) / 4.8) * 100)
})

const transformStyle = computed(() => ({
  transform: `translate(${translateX.value}px, ${translateY.value}px) scale(${scale.value})`,
  'transform-origin': '0 0'
}))

const canvasStyle = computed(() => ({
  width: props.canvasWidth + 'px',
  height: props.canvasHeight + 'px'
}))

// --- 触摸手势 ---

let touchStartDist = 0
let touchStartScale = 1
let touchStartX = 0
let touchStartY = 0
let touchStartTX = 0
let touchStartTY = 0
let isPinching = false

function getTouchDist(touches) {
  const dx = touches[0].x - touches[1].x
  const dy = touches[0].y - touches[1].y
  return Math.sqrt(dx * dx + dy * dy)
}

function getTouchCenter(touches) {
  return {
    x: (touches[0].x + touches[1].x) / 2,
    y: (touches[0].y + touches[1].y) / 2
  }
}

function onTouchStart(e) {
  showHint.value = false
  const touches = e.touches
  if (touches.length === 2) {
    isPinching = true
    touchStartDist = getTouchDist(touches)
    touchStartScale = scale.value
    const center = getTouchCenter(touches)
    touchStartX = center.x
    touchStartY = center.y
    touchStartTX = translateX.value
    touchStartTY = translateY.value
  } else if (touches.length === 1) {
    isPinching = false
    touchStartX = touches[0].x
    touchStartY = touches[0].y
    touchStartTX = translateX.value
    touchStartTY = translateY.value
  }
}

function onTouchMove(e) {
  const touches = e.touches
  if (touches.length === 2 && isPinching) {
    const dist = getTouchDist(touches)
    const newScale = Math.max(0.2, Math.min(5, touchStartScale * (dist / touchStartDist)))
    const center = getTouchCenter(touches)
    const scaleRatio = newScale / touchStartScale
    translateX.value = center.x - (center.x - touchStartTX) * scaleRatio
    translateY.value = center.y - (center.y - touchStartTY) * scaleRatio
    scale.value = newScale
  } else if (touches.length === 1 && !isPinching) {
    translateX.value = touchStartTX + (touches[0].x - touchStartX)
    translateY.value = touchStartTY + (touches[0].y - touchStartY)
  }
}

function onTouchEnd() {
  isPinching = false
}

function zoomIn() {
  animateZoom(Math.min(5, scale.value + 0.3))
}

function zoomOut() {
  animateZoom(Math.max(0.2, scale.value - 0.3))
}

function animateZoom(newScale) {
  const { width: containerW } = getWindowSize()
  const anchorX = containerW / 2
  const anchorY = 250
  const scaleRatio = newScale / scale.value
  translateX.value = anchorX - (anchorX - translateX.value) * scaleRatio
  translateY.value = anchorY - (anchorY - translateY.value) * scaleRatio
  scale.value = newScale
}

function getCanvasNode() {
  return new Promise((resolve, reject) => {
    const query = uni.createSelectorQuery().in(instance)
    query
      .select(`#${props.canvasId}`)
      .fields({ node: true, size: true })
      .exec((res) => {
        if (!res[0] || !res[0].node) {
          reject(new Error('Canvas 节点获取失败'))
          return
        }
        const canvas = res[0].node
        const ctx = canvas.getContext('2d')
        resolve({ canvas, ctx })
      })
  })
}

onMounted(() => {
  setTimeout(() => { showHint.value = false }, 3000)
})

defineExpose({ getCanvasNode })
</script>

<style scoped>
.grid-viewer {
  flex: 1;
  overflow: hidden;
  position: relative;
  background: #E8ECF0;
}

.grid-content {
  position: absolute;
  top: 0;
  left: 0;
  will-change: transform;
}

.grid-canvas {
  display: block;
}

/* === 缩放控制栏 === */
.zoom-bar {
  position: absolute;
  bottom: 24rpx;
  left: 32rpx;
  right: 32rpx;
  display: flex;
  align-items: center;
  gap: 16rpx;
  background: #FFFFFF;
  border-radius: 16rpx;
  padding: 12rpx 20rpx;
  box-shadow: 0 4rpx 16rpx rgba(0, 0, 0, 0.1);
  border: 2rpx solid #E4E4E7;
}

.zoom-btn {
  width: 56rpx;
  height: 56rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  background: #F4F4F5;
  border-radius: 8rpx;
}

.zoom-btn:active {
  background: #E4E4E7;
}

.zoom-icon {
  font-size: 28rpx;
  font-weight: 700;
  color: #52525B;
  line-height: 1;
}

.zoom-track {
  flex: 1;
  height: 8rpx;
  background: #E4E4E7;
  border-radius: 4rpx;
  position: relative;
  overflow: hidden;
}

.zoom-fill {
  position: absolute;
  left: 0;
  top: 0;
  height: 100%;
  background: #EC4899;
  border-radius: 4rpx;
  transition: width 0.15s;
}

.zoom-badge {
  min-width: 72rpx;
  text-align: center;
  background: #09090B;
  padding: 4rpx 12rpx;
  border-radius: 8rpx;
}

.zoom-text {
  font-size: 20rpx;
  font-weight: 700;
  color: #FFFFFF;
  font-variant-numeric: tabular-nums;
}

/* === 拖动提示 === */
.drag-hint {
  position: absolute;
  top: 50%;
  left: 50%;
  transform: translate(-50%, -50%);
  background: rgba(9, 9, 11, 0.7);
  padding: 16rpx 32rpx;
  border-radius: 12rpx;
}

.hint-text {
  font-size: 22rpx;
  color: #FFFFFF;
}
</style>
