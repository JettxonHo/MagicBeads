<template>
  <view class="container">
    <view class="tabs">
      <view
        v-for="tab in tabs"
        :key="tab.key"
        :class="['tab', { active: activeTab === tab.key }]"
        @tap="activeTab = tab.key"
      >
        {{ tab.label }}
      </view>
    </view>

    <view class="content">
      <view v-if="activeTab === 'color'" class="grid-view">
        <text class="placeholder-text">彩色网格图（D5 实现）</text>
      </view>
      <view v-if="activeTab === 'code'" class="grid-view">
        <text class="placeholder-text">色号网格图（D5 实现）</text>
      </view>
      <view v-if="activeTab === 'material'" class="material-view">
        <text class="placeholder-text">材料清单（D6 实现）</text>
      </view>
    </view>

    <view class="bottom-bar">
      <button class="action-btn save-btn" @tap="saveToAlbum">保存到相册</button>
      <button class="action-btn share-btn" open-type="share">分享</button>
    </view>
  </view>
</template>

<script setup>
import { ref } from 'vue'

const tabs = [
  { key: 'color', label: '彩色网格' },
  { key: 'code', label: '色号网格' },
  { key: 'material', label: '材料清单' }
]
const activeTab = ref('color')

function saveToAlbum() {
  // D7 实现
  uni.showToast({ title: '开发中...', icon: 'none' })
}
</script>

<style scoped>
.container {
  min-height: 100vh;
  display: flex;
  flex-direction: column;
}

.tabs {
  display: flex;
  background: #fff;
  border-bottom: 1rpx solid #e5e5e5;
}

.tab {
  flex: 1;
  text-align: center;
  padding: 24rpx 0;
  font-size: 28rpx;
  color: #666;
  position: relative;
}

.tab.active {
  color: #4A90D9;
  font-weight: 500;
}

.tab.active::after {
  content: '';
  position: absolute;
  bottom: 0;
  left: 50%;
  transform: translateX(-50%);
  width: 60rpx;
  height: 4rpx;
  background: #4A90D9;
  border-radius: 2rpx;
}

.content {
  flex: 1;
  display: flex;
  align-items: center;
  justify-content: center;
}

.placeholder-text {
  color: #999;
  font-size: 28rpx;
}

.bottom-bar {
  display: flex;
  gap: 20rpx;
  padding: 20rpx 30rpx;
  padding-bottom: calc(20rpx + env(safe-area-inset-bottom));
  background: #fff;
  box-shadow: 0 -2rpx 12rpx rgba(0, 0, 0, 0.06);
}

.action-btn {
  flex: 1;
  height: 80rpx;
  line-height: 80rpx;
  border-radius: 40rpx;
  font-size: 28rpx;
}

.save-btn {
  background: #4A90D9;
  color: #fff;
}

.share-btn {
  background: #f5f5f5;
  color: #333;
}
</style>
