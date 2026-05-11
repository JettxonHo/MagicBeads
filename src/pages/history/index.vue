<template>
  <view class="page">
    <view class="header">
      <text class="header-title">历史记录</text>
    </view>

    <view v-if="historyList.length === 0" class="empty-state">
      <view class="empty-icon">
        <view class="empty-grid">
          <view class="empty-cell" v-for="n in 9" :key="n"></view>
        </view>
      </view>
      <text class="empty-text">还没有生成过图纸</text>
      <text class="empty-hint">去首页上传图片开始创作吧</text>
      <button class="empty-btn" @tap="goHome">开始创作</button>
    </view>

    <view v-else class="history-list">
      <view v-for="item in historyList" :key="item.id" class="history-item">
        <text>历史记录（D9 实现）</text>
      </view>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'

const historyList = ref([])

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}
</script>

<style scoped>
.page {
  min-height: 100vh;
  background: #FAFAFA;
}

.header {
  padding: 32rpx 32rpx 20rpx;
  background: #FFFFFF;
  border-bottom: 2rpx solid #E4E4E7;
}

.header-title {
  font-size: 36rpx;
  font-weight: 800;
  color: #09090B;
}

/* === 空状态 === */
.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  padding-top: 200rpx;
}

.empty-icon {
  margin-bottom: 32rpx;
}

.empty-grid {
  display: flex;
  flex-wrap: wrap;
  width: 96rpx;
  gap: 8rpx;
  justify-content: center;
}

.empty-cell {
  width: 24rpx;
  height: 24rpx;
  background: #E4E4E7;
  border-radius: 4rpx;
}

.empty-text {
  font-size: 30rpx;
  font-weight: 600;
  color: #52525B;
}

.empty-hint {
  font-size: 24rpx;
  color: #A1A1AA;
  margin-top: 8rpx;
}

.empty-btn {
  margin-top: 40rpx;
  background: #09090B;
  color: #FFFFFF;
  padding: 0 48rpx;
  height: 80rpx;
  line-height: 80rpx;
  border-radius: 12rpx;
  font-size: 28rpx;
  font-weight: 700;
}

.empty-btn:active {
  opacity: 0.85;
}

/* === 历史列表 === */
.history-list {
  padding: 16rpx 32rpx;
}

.history-item {
  background: #FFFFFF;
  padding: 24rpx;
  border-radius: 12rpx;
  border: 2rpx solid #E4E4E7;
  margin-bottom: 16rpx;
}
</style>
