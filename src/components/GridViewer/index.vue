<template>
  <view
    class="grid-viewer"
    @touchstart.stop="onTouchStart"
    @touchmove.stop="onTouchMove"
    @touchend.stop="onTouchEnd"
    @touchcancel.stop="onTouchEnd"
  >
    <view
      class="grid-content"
      :style="transformStyle"
    >
      <image
        v-if="imageUrl"
        :src="imageUrl"
        class="grid-image"
        :style="{ width: imageWidth + 'px', height: imageHeight + 'px' }"
        @load="onImageLoad"
        @error="onImageError"
      />
    </view>

    <!-- 拖动提示 -->
    <view v-if="showHint" class="drag-hint">
      <text class="hint-text">双指缩放 / 单指拖动</text>
    </view>
  </view>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'

const props = defineProps({
  imageUrl: { type: String, default: '' },
  imageWidth: { type: Number, default: 300 },
  imageHeight: { type: Number, default: 300 }
})

const scale = ref(1)
const tx = ref(0)
const ty = ref(0)
const showHint = ref(true)

const MIN_SCALE = 0.5
const MAX_SCALE = 10

function getViewSize() {
  try {
    if (typeof wx !== 'undefined' && wx.getWindowInfo) {
      const i = wx.getWindowInfo()
      return { w: i.windowWidth, h: i.windowHeight - 100 }
    }
  } catch {}
  const s = uni.getSystemInfoSync()
  return { w: s.windowWidth, h: s.windowHeight - 100 }
}

function fitToScreen() {
  const { w, h } = getViewSize()
  const cw = props.imageWidth, ch = props.imageHeight
  if (cw <= 0 || ch <= 0) return
  const s = Math.min((w - 32) / cw, (h - 32) / ch, 1)
  scale.value = s
  tx.value = (w - cw * s) / 2
  ty.value = Math.max(16, (h - ch * s) / 2)
}

function onImageLoad() {
  fitToScreen()
}

function onImageError(e) {
  console.error('[GV] error:', JSON.stringify(e.detail))
}

onMounted(() => {
  if (props.imageUrl) setTimeout(fitToScreen, 100)
  setTimeout(() => showHint.value = false, 3000)
})

const transformStyle = computed(() => ({
  transform: `translate3d(${tx.value}px, ${ty.value}px, 0) scale(${scale.value})`,
  'transform-origin': '0 0'
}))

// ── Gesture: incremental delta ──
let lastX = 0, lastY = 0, lastDist = 0

function onTouchStart(e) {
  showHint.value = false
  const t = e.touches
  if (t.length === 2) {
    lastDist = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
  } else if (t.length === 1) {
    lastX = t[0].clientX
    lastY = t[0].clientY
    lastDist = 0
  }
}

function onTouchMove(e) {
  const t = e.touches
  if (t.length === 1 && lastDist === 0) {
    const cx = t[0].clientX, cy = t[0].clientY
    tx.value += cx - lastX
    ty.value += cy - lastY
    lastX = cx
    lastY = cy
  } else if (t.length === 2) {
    const dist = Math.hypot(t[0].clientX - t[1].clientX, t[0].clientY - t[1].clientY)
    if (lastDist > 0) {
      scale.value = Math.max(MIN_SCALE, Math.min(MAX_SCALE, scale.value * (dist / lastDist)))
    }
    lastDist = dist
  }
}

function onTouchEnd(e) {
  if (e.touches.length === 1) {
    lastX = e.touches[0].clientX
    lastY = e.touches[0].clientY
    lastDist = 0
  } else {
    lastDist = 0
  }
}
</script>

<style scoped>
.grid-viewer {
  position: absolute;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  overflow: hidden;
  background: #FAFAFA;
}

.grid-content {
  position: absolute;
  top: 0;
  left: 0;
  will-change: transform;
}

.grid-image {
  display: block;
}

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
