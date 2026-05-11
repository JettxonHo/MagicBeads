<template>
  <scroll-view scroll-y class="material-list">
    <!-- 统计卡片 -->
    <view class="stats-bar">
      <view class="stat-item">
        <text class="stat-value">{{ totalCount }}</text>
        <text class="stat-label">总颗数</text>
      </view>
      <view class="stat-divider"></view>
      <view class="stat-item">
        <text class="stat-value">{{ list.length }}</text>
        <text class="stat-label">颜色种数</text>
      </view>
    </view>

    <!-- 颜色列表 -->
    <view class="color-list">
      <view
        v-for="(item, index) in list"
        :key="item.code"
        class="color-row"
      >
        <text class="row-index">{{ index + 1 }}</text>
        <view class="color-swatch" :style="{ backgroundColor: item.hex }"></view>
        <view class="color-info">
          <text class="color-code">{{ item.code }}</text>
          <text class="color-hex">{{ item.hex }}</text>
        </view>
        <view class="color-count-badge">
          <text class="count-num">{{ item.count }}</text>
        </view>
      </view>
    </view>
  </scroll-view>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
  list: { type: Array, default: () => [] }
})

const totalCount = computed(() =>
  props.list.reduce((sum, item) => sum + item.count, 0)
)
</script>

<style scoped>
.material-list {
  flex: 1;
  background: #FAFAFA;
}

/* === 统计栏 === */
.stats-bar {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 40rpx;
  background: #FFFFFF;
  padding: 28rpx 32rpx;
  border-bottom: 2rpx solid #E4E4E7;
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4rpx;
}

.stat-value {
  font-size: 36rpx;
  font-weight: 800;
  color: #09090B;
  font-variant-numeric: tabular-nums;
}

.stat-label {
  font-size: 20rpx;
  color: #A1A1AA;
}

.stat-divider {
  width: 2rpx;
  height: 48rpx;
  background: #E4E4E7;
}

/* === 颜色列表 === */
.color-list {
  padding: 8rpx 0;
}

.color-row {
  display: flex;
  align-items: center;
  padding: 20rpx 32rpx;
  background: #FFFFFF;
  border-bottom: 2rpx solid #F4F4F5;
}

.row-index {
  width: 40rpx;
  font-size: 20rpx;
  font-weight: 600;
  color: #A1A1AA;
  text-align: center;
  flex-shrink: 0;
}

.color-swatch {
  width: 44rpx;
  height: 44rpx;
  border-radius: 8rpx;
  margin-left: 16rpx;
  border: 2rpx solid #E4E4E7;
  flex-shrink: 0;
}

.color-info {
  flex: 1;
  margin-left: 20rpx;
  display: flex;
  flex-direction: column;
  gap: 2rpx;
}

.color-code {
  font-size: 28rpx;
  font-weight: 700;
  color: #09090B;
}

.color-hex {
  font-size: 20rpx;
  color: #A1A1AA;
  font-variant-numeric: tabular-nums;
}

.color-count-badge {
  background: #F4F4F5;
  padding: 6rpx 16rpx;
  border-radius: 8rpx;
  flex-shrink: 0;
}

.count-num {
  font-size: 24rpx;
  font-weight: 700;
  color: #52525B;
  font-variant-numeric: tabular-nums;
}
</style>
