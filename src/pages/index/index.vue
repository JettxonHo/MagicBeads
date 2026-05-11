<template>
  <view class="page">
    <!-- 顶部品牌区 -->
    <view class="header">
      <view class="brand-badge">PIXEL</view>
      <text class="title">MagicBeads</text>
      <text class="subtitle">拼豆图纸生成器</text>
    </view>

    <!-- 上传区域 -->
    <view class="upload-card" @tap="chooseImage">
      <image v-if="imagePath" :src="imagePath" mode="aspectFit" class="preview-image" />
      <view v-else class="upload-placeholder">
        <view class="upload-icon-wrap">
          <view class="pixel-grid">
            <view class="pixel-dot" v-for="n in 9" :key="n"></view>
          </view>
        </view>
        <text class="upload-text">上传图片</text>
        <text class="upload-hint">从相册选取或拍照</text>
      </view>
    </view>

    <!-- 尺寸选择器 -->
    <view class="size-card">
      <view class="size-header">
        <text class="size-label">图纸尺寸</text>
        <view class="size-value-badge">
          <text class="size-value">{{ gridSize }}</text>
          <text class="size-unit">x{{ gridSize }}</text>
        </view>
      </view>
      <slider
        :value="gridSize"
        :min="10"
        :max="200"
        :step="5"
        :show-value="false"
        activeColor="#EC4899"
        backgroundColor="#E4E4E7"
        block-size="20"
        @change="onSizeChange"
      />
      <view class="size-presets">
        <view
          v-for="preset in presets"
          :key="preset"
          :class="['preset-chip', { active: gridSize === preset }]"
          @tap="gridSize = preset"
        >
          <text class="preset-text">{{ preset }}</text>
        </view>
      </view>
    </view>

    <!-- 生成按钮 -->
    <view class="action-area">
      <button
        class="generate-btn"
        :class="{ loading: generating }"
        :disabled="!imagePath || generating"
        @tap="generatePattern"
      >
        <view v-if="generating" class="btn-loader"></view>
        <text>{{ generating ? '生成中...' : '生成图纸' }}</text>
      </button>
      <text v-if="imagePath" class="tip-text">点击生成后将自动匹配 291 色 Mard 色卡</text>
    </view>

    <!-- 离屏 Canvas -->
    <canvas type="2d" id="pixelCanvas" style="position:fixed;left:-9999px;width:1px;height:1px;"></canvas>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { usePatternStore } from '@/store/pattern'
import { processImage } from '@/core/pixelate'
import { ColorMatcher } from '@/core/color-matcher'

const patternStore = usePatternStore()
const imagePath = ref('')
const gridSize = ref(20)
const generating = ref(false)
const presets = [10, 20, 30, 50, 100]

const matcher = new ColorMatcher()

function chooseImage() {
  uni.chooseImage({
    count: 1,
    sizeType: ['compressed'],
    sourceType: ['album', 'camera'],
    success: (res) => {
      imagePath.value = res.tempFilePaths[0]
    }
  })
}

function onSizeChange(e) {
  gridSize.value = e.detail.value
}

async function generatePattern() {
  if (!imagePath.value || generating.value) return
  generating.value = true

  try {
    await matcher.loadCard('mard')
    const { canvas, ctx } = await getOffscreenCanvas()
    const { indices, width, height } = await processImage(
      imagePath.value,
      gridSize.value,
      canvas,
      ctx,
      matcher
    )

    const materialList = buildMaterialList(indices, matcher)

    patternStore.setSourceImage(imagePath.value)
    patternStore.setGridSize(gridSize.value)
    patternStore.setResult({
      grid: { indices, width, height },
      materialList,
      colorGridUrl: '',
      codeGridUrl: ''
    })

    uni.navigateTo({ url: '/pages/result/index' })
  } catch (err) {
    console.error('生成图纸失败:', err)
    uni.showToast({ title: '生成失败，请重试', icon: 'none' })
  } finally {
    generating.value = false
  }
}

function getOffscreenCanvas() {
  return new Promise((resolve, reject) => {
    const query = uni.createSelectorQuery()
    query
      .select('#pixelCanvas')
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

function buildMaterialList(indices, matcher) {
  const countMap = {}
  for (let i = 0; i < indices.length; i++) {
    const idx = indices[i]
    countMap[idx] = (countMap[idx] || 0) + 1
  }

  const list = []
  for (const idx in countMap) {
    const color = matcher.getColor(Number(idx))
    list.push({
      code: color.code,
      hex: color.hex,
      count: countMap[idx]
    })
  }

  list.sort((a, b) => b.count - a.count)
  return list
}
</script>

<style scoped>
.page {
  padding: 0 32rpx 32rpx;
  min-height: 100vh;
  background: #FAFAFA;
}

/* === 品牌头部 === */
.header {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding: 48rpx 0 32rpx;
}

.brand-badge {
  font-size: 18rpx;
  font-weight: 700;
  color: #EC4899;
  background: #FDF2F8;
  padding: 4rpx 16rpx;
  border: 2rpx solid #EC4899;
  letter-spacing: 4rpx;
  margin-bottom: 12rpx;
}

.title {
  font-size: 44rpx;
  font-weight: 800;
  color: #09090B;
  letter-spacing: 2rpx;
}

.subtitle {
  font-size: 24rpx;
  color: #A1A1AA;
  margin-top: 4rpx;
}

/* === 上传卡片 === */
.upload-card {
  width: 100%;
  height: 480rpx;
  background: #FFFFFF;
  border: 4rpx dashed #E4E4E7;
  border-radius: 16rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  transition: border-color 0.2s;
}

.upload-card:active {
  border-color: #EC4899;
}

.preview-image {
  width: 100%;
  height: 100%;
}

.upload-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12rpx;
}

/* 像素风格图标: 3x3 点阵 */
.upload-icon-wrap {
  padding: 20rpx;
}

.pixel-grid {
  display: flex;
  flex-wrap: wrap;
  width: 72rpx;
  gap: 6rpx;
  justify-content: center;
}

.pixel-dot {
  width: 18rpx;
  height: 18rpx;
  background: #E4E4E7;
}

.pixel-dot:nth-child(5) {
  background: #EC4899;
}

.upload-text {
  font-size: 30rpx;
  font-weight: 600;
  color: #52525B;
}

.upload-hint {
  font-size: 22rpx;
  color: #A1A1AA;
}

/* === 尺寸选择器 === */
.size-card {
  margin-top: 32rpx;
  background: #FFFFFF;
  padding: 28rpx 32rpx;
  border-radius: 16rpx;
  border: 2rpx solid #E4E4E7;
}

.size-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 16rpx;
}

.size-label {
  font-size: 28rpx;
  font-weight: 600;
  color: #09090B;
}

.size-value-badge {
  display: flex;
  align-items: baseline;
  background: #09090B;
  padding: 4rpx 16rpx;
  border-radius: 8rpx;
}

.size-value {
  font-size: 28rpx;
  font-weight: 700;
  color: #FFFFFF;
  font-variant-numeric: tabular-nums;
}

.size-unit {
  font-size: 20rpx;
  color: #A1A1AA;
  margin-left: 2rpx;
}

/* 快捷预设 */
.size-presets {
  display: flex;
  gap: 12rpx;
  margin-top: 16rpx;
}

.preset-chip {
  flex: 1;
  text-align: center;
  padding: 10rpx 0;
  background: #F4F4F5;
  border-radius: 8rpx;
  border: 2rpx solid transparent;
  transition: all 0.15s;
}

.preset-chip.active {
  background: #FDF2F8;
  border-color: #EC4899;
}

.preset-text {
  font-size: 22rpx;
  font-weight: 500;
  color: #52525B;
}

.preset-chip.active .preset-text {
  color: #EC4899;
  font-weight: 700;
}

/* === 生成按钮 === */
.action-area {
  margin-top: 40rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
}

.generate-btn {
  width: 100%;
  height: 96rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12rpx;
  background: #09090B;
  color: #FFFFFF;
  border-radius: 16rpx;
  font-size: 32rpx;
  font-weight: 700;
  letter-spacing: 2rpx;
  transition: opacity 0.15s;
}

.generate-btn:active:not([disabled]) {
  opacity: 0.85;
}

.generate-btn[disabled] {
  background: #D4D4D8;
  color: #FFFFFF;
}

.generate-btn.loading {
  background: #52525B;
}

/* 加载动画: 像素风格旋转方块 */
.btn-loader {
  width: 24rpx;
  height: 24rpx;
  background: #EC4899;
  animation: pixel-spin 0.6s steps(4) infinite;
}

@keyframes pixel-spin {
  0% { transform: rotate(0deg); }
  100% { transform: rotate(360deg); }
}

.tip-text {
  font-size: 20rpx;
  color: #A1A1AA;
  margin-top: 16rpx;
}
</style>
