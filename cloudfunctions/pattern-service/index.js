// cloudfunctions/pattern-service/index.js
const cloud = require('wx-server-sdk')
cloud.init({ env: cloud.DYNAMIC_CURRENT_ENV })
const db = cloud.database()

exports.main = async (event) => {
  const { action, data } = event
  try {
    switch (action) {
      case 'getPattern': {
        if (!data || typeof data.id !== 'string' || !data.id.trim()) {
          return { code: -1, message: '参数 id 缺失或非法' }
        }
        const res = await db.collection('beads_history').doc(data.id).get()
        return { code: 0, data: res.data }
      }

      case 'saveAndGetId': {
        if (!data || !data.record || typeof data.record !== 'object') {
          return { code: -1, message: '参数 record 缺失或非法' }
        }
        // 字段白名单，防止注入非法字段
        const rec = data.record
        const safeRecord = {
          title: typeof rec.title === 'string' ? rec.title : '',
          createTime: typeof rec.createTime === 'number' ? rec.createTime : Date.now(),
          config: rec.config && typeof rec.config === 'object' ? rec.config : {},
          indices: Array.isArray(rec.indices) ? rec.indices : [],
          materialList: Array.isArray(rec.materialList) ? rec.materialList : []
        }
        const res = await db.collection('beads_history').add({ data: safeRecord })
        return { code: 0, data: { _id: res._id } }
      }

      default:
        return { code: -1, message: 'unknown action' }
    }
  } catch (err) {
    // 统一异常返回，避免泄露堆栈给客户端
    console.error('[pattern-service] error:', action, err)
    return { code: -1, message: err.errMsg || err.message || '服务异常' }
  }
}
