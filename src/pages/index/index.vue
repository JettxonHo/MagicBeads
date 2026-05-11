<template>
  <view class="container">
    <view class="upload-area" @tap="chooseImage">
      <image v-if="imagePath" :src="imagePath" mode="aspectFit" class="preview-image" />
      <view v-else class="upload-placeholder">
        <text class="upload-icon">+</text>
        <text class="upload-text">上传图片</text>
        <text class="upload-hint">从相册选取或拍照</text>
      </view>
    </view>

    <view class="size-selector">
      <text class="label">图纸尺寸：{{ gridSize }}×{{ gridSize }}</text>
      <slider
        :value="gridSize"
        :min="10"
        :max="200"
        :step="5"
        :show-value="false"
        activeColor="#4A90D9"
        @change="onSizeChange"
      />
      <view class="size-marks">
        <text class="mark">10</text>
        <text class="mark">200</text>
      </view>
    </view>

    <button
      class="generate-btn"
      :disabled="!imagePath"
      @tap="generatePattern"
    >
      生成图纸
    </button>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { usePatternStore } from '@/store/pattern'

const patternStore = usePatternStore()
const imagePath = ref('')
const gridSize = ref(20)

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

function generatePattern() {
  if (!imagePath.value) return
  patternStore.setSourceImage(imagePath.value)
  patternStore.setGridSize(gridSize.value)
  uni.navigateTo({ url: '/pages/result/index' })
}
</script>

<style scoped>
.container {
  padding: 30rpx;
  min-height: 100vh;
}

.upload-area {
  width: 100%;
  height: 500rpx;
  background: #fff;
  border-radius: 20rpx;
  display: flex;
  align-items: center;
  justify-content: center;
  overflow: hidden;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06);
}

.preview-image {
  width: 100%;
  height: 100%;
}

.upload-placeholder {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10rpx;
}

.upload-icon {
  font-size: 80rpx;
  color: #ccc;
  line-height: 1;
}

.upload-text {
  font-size: 30rpx;
  color: #666;
}

.upload-hint {
  font-size: 24rpx;
  color: #999;
}

.size-selector {
  margin-top: 40rpx;
  background: #fff;
  padding: 30rpx;
  border-radius: 20rpx;
  box-shadow: 0 2rpx 12rpx rgba(0, 0, 0, 0.06);
}

.label {
  font-size: 28rpx;
  color: #333;
  display: block;
  margin-bottom: 20rpx;
  font-weight: 500;
}

.size-marks {
  display: flex;
  justify-content: space-between;
  margin-top: -10rpx;
}

.mark {
  font-size: 22rpx;
  color: #999;
}

.generate-btn {
  margin-top: 40rpx;
  background: #4A90D9;
  color: #fff;
  border-radius: 50rpx;
  font-size: 32rpx;
  height: 90rpx;
  line-height: 90rpx;
}

.generate-btn[disabled] {
  background: #ccc;
}
</style>
