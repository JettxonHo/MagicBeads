<script>
export default {
  onLaunch() {
    console.log('MagicBeads App Launch')
    try {
      if (typeof wx !== 'undefined' && wx.cloud) {
        wx.cloud.init({ env: 'cloud1-d6g1vphrqe92e71df', traceUser: true })
        console.log('[Cloud] 初始化成功')
      }
    } catch (e) {
      console.warn('[Cloud] 初始化失败，使用本地存储:', e.message)
    }
  }
}
</script>

<style>
page {
  background-color: #FAFAFA;
  font-family: -apple-system, BlinkMacSystemFont, 'PingFang SC', 'Helvetica Neue', sans-serif;
  color: #09090B;
  font-size: 14px;
  line-height: 1.5;
}

/* 全局像素风格按钮重置 */
button {
  border: none;
  padding: 0;
  margin: 0;
  background: transparent;
  line-height: normal;
}

button::after {
  border: none;
}
</style>
