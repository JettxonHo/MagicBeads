<template>
  <view class="page">
    <view class="header">
      <text class="header-title">我的图纸</text>
      <text v-if="historyList.length" class="header-count">{{ historyList.length }} 份</text>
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

    <scroll-view v-else scroll-y class="history-scroll" @scrolltolower="onScrollBottom">
      <view class="history-list">
        <view
          v-for="item in historyList"
          :key="item.id"
          class="history-card"
          @tap="openDetail(item)"
          @longpress="confirmDelete(item)"
        >
          <!-- 颜色条预览 -->
          <view class="card-preview">
            <view class="color-strip">
              <view
                v-for="(color, ci) in getTopColors(item)"
                :key="ci"
                class="color-dot"
                :style="{ background: color.hex }"
              ></view>
            </view>
            <view class="size-badge">
              <text class="size-text">{{ item.config.gridWidth }}×{{ item.config.gridHeight }}</text>
            </view>
          </view>

          <!-- 信息区 -->
          <view class="card-info">
            <text class="card-title">{{ item.title }}</text>
            <view class="card-meta">
              <text class="meta-item">{{ item.config.colorCount }} 色</text>
              <text class="meta-dot">·</text>
              <text class="meta-item">{{ item.config.totalCount }} 颗</text>
            </view>
            <text class="card-date">{{ formatDate(item.createTime) }}</text>
          </view>

          <!-- 箭头 -->
          <view class="card-arrow">
            <text class="arrow-text">›</text>
          </view>
        </view>
      </view>

      <view class="list-footer">
        <text class="footer-text">长按可删除图纸</text>
      </view>
    </scroll-view>
  </view>
</template>

<script setup>
import { ref } from 'vue'
import { onShow } from '@dcloudio/uni-app'
import { loadRecords, removeRecord } from '@/services/history-service'
import { usePatternStore } from '@/store/pattern'

const patternStore = usePatternStore()
const historyList = ref([])

onShow(() => {
  historyList.value = loadRecords()
})

function goHome() {
  uni.switchTab({ url: '/pages/index/index' })
}

function openDetail(item) {
  patternStore.loadFromHistory(item)
  uni.navigateTo({ url: '/pages/result/index?from=history' })
}

function confirmDelete(item) {
  uni.showModal({
    title: '删除图纸',
    content: `确定删除「${item.title}」吗？`,
    confirmColor: '#DC2626',
    success: (res) => {
      if (res.confirm) {
        removeRecord(item.id)
        historyList.value = loadRecords()
        uni.showToast({ title: '已删除', icon: 'success' })
      }
    }
  })
}

function getTopColors(item) {
  return (item.materialList || []).slice(0, 5)
}

function formatDate(ts) {
  const d = new Date(ts)
  const now = new Date()
  const diffMs = now - d
  const diffMin = Math.floor(diffMs / 60000)
  const diffHour = Math.floor(diffMs / 3600000)
  const diffDay = Math.floor(diffMs / 86400000)

  if (diffMin < 1) return '刚刚'
  if (diffMin < 60) return `${diffMin} 分钟前`
  if (diffHour < 24) return `${diffHour} 小时前`
  if (diffDay < 7) return `${diffDay} 天前`

  const month = d.getMonth() + 1
  const day = d.getDate()
  return d.getFullYear() === now.getFullYear()
    ? `${month}月${day}日`
    : `${d.getFullYear()}年${month}月${day}日`
}

function onScrollBottom() {
  // 预留：分页加载
}
</script>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  min-height: 100vh;
  background: #FAFAFA;
}

.header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 32rpx 32rpx 20rpx;
  background: #FFFFFF;
  border-bottom: 2rpx solid #E4E4E7;
}

.header-title {
  font-size: 36rpx;
  font-weight: 800;
  color: #09090B;
}

.header-count {
  font-size: 24rpx;
  color: #A1A1AA;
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

/* === 列表滚动区 === */
.history-scroll {
  flex: 1;
}

.history-list {
  padding: 16rpx 32rpx;
}

/* === 历史卡片 === */
.history-card {
  display: flex;
  align-items: center;
  background: #FFFFFF;
  padding: 24rpx;
  border-radius: 16rpx;
  border: 2rpx solid #E4E4E7;
  margin-bottom: 16rpx;
  transition: opacity 0.15s;
}

.history-card:active {
  opacity: 0.85;
}

.card-preview {
  width: 120rpx;
  height: 120rpx;
  background: #F4F4F5;
  border-radius: 12rpx;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8rpx;
  flex-shrink: 0;
}

.color-strip {
  display: flex;
  gap: 6rpx;
}

.color-dot {
  width: 16rpx;
  height: 16rpx;
  border-radius: 50%;
}

.size-badge {
  background: #09090B;
  padding: 2rpx 10rpx;
  border-radius: 6rpx;
}

.size-text {
  font-size: 18rpx;
  font-weight: 700;
  color: #FFFFFF;
}

.card-info {
  flex: 1;
  margin-left: 24rpx;
  display: flex;
  flex-direction: column;
  gap: 4rpx;
}

.card-title {
  font-size: 28rpx;
  font-weight: 600;
  color: #09090B;
}

.card-meta {
  display: flex;
  align-items: center;
  gap: 8rpx;
}

.meta-item {
  font-size: 22rpx;
  color: #71717A;
}

.meta-dot {
  font-size: 22rpx;
  color: #D4D4D8;
}

.card-date {
  font-size: 20rpx;
  color: #A1A1AA;
}

.card-arrow {
  flex-shrink: 0;
  padding-left: 12rpx;
}

.arrow-text {
  font-size: 36rpx;
  color: #D4D4D8;
  font-weight: 300;
}

/* === 列表底部 === */
.list-footer {
  padding: 24rpx 0 48rpx;
  display: flex;
  justify-content: center;
}

.footer-text {
  font-size: 22rpx;
  color: #A1A1AA;
}
</style>
