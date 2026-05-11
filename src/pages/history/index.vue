<template>
  <view class="container">
    <view v-if="historyList.length === 0" class="empty-state">
      <text class="empty-text">还没有生成过图纸</text>
      <text class="empty-hint">去首页上传图片开始创作吧</text>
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
</script>

<style scoped>
.container {
  padding: 30rpx;
  min-height: 100vh;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding-top: 300rpx;
}

.empty-text {
  font-size: 30rpx;
  color: #999;
}

.empty-hint {
  font-size: 24rpx;
  color: #ccc;
  margin-top: 16rpx;
}
</style>
