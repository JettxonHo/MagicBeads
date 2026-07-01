import { defineConfig } from 'vitest/config'

// 独立于 vite.config.js 的 uni() 插件，避免小程序构建逻辑干扰测试运行
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/**/*.test.js']
  }
})
