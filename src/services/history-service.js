/**
 * history-service.js — 图纸历史记录服务
 *
 * 双层持久化: 本地存储 (uni.setStorageSync) + 云端预留 (wx.cloud.database)
 * 对外统一 API: save / load / remove / clear
 */

const STORAGE_KEY = 'beads_history'
const MAX_RECORDS = 50

// ── 云端数据库引用 (延迟初始化) ──
let cloudDb = null

function getCloudDb() {
  if (cloudDb) return cloudDb
  try {
    if (typeof wx !== 'undefined' && wx.cloud && wx.cloud.database) {
      cloudDb = wx.cloud.database()
      return cloudDb
    }
  } catch {}
  return null
}

// ── 本地存储 CRUD ──

function loadLocal() {
  try {
    return uni.getStorageSync(STORAGE_KEY) || []
  } catch {
    return []
  }
}

function saveLocal(list) {
  try {
    uni.setStorageSync(STORAGE_KEY, list)
    return true
  } catch {
    return false
  }
}

/**
 * 保存一条历史记录
 * @param {Object} record - { title, config, indices, materialList }
 * @returns {string} 记录 ID
 */
export function saveRecord(record) {
  const id = 'local_' + Date.now()
  const item = {
    id,
    title: record.title || `${record.config.gridWidth}×${record.config.gridHeight} 拼豆图纸`,
    createTime: Date.now(),
    config: record.config,
    indices: record.indices,
    materialList: record.materialList
  }

  // 本地存储
  const list = loadLocal()
  list.unshift(item)
  if (list.length > MAX_RECORDS) list.length = MAX_RECORDS
  saveLocal(list)

  // 云端异步写入 (不阻塞)
  tryCloudSave(item)

  return id
}

/**
 * 加载全部历史记录
 * @returns {Array} 历史记录列表 (按时间倒序)
 */
export function loadRecords() {
  return loadLocal()
}

/**
 * 根据 ID 获取单条记录
 * @param {string} id
 * @returns {Object|null}
 */
export function getRecord(id) {
  const list = loadLocal()
  return list.find(item => item.id === id) || null
}

/**
 * 删除一条记录
 * @param {string} id
 */
export function removeRecord(id) {
  const list = loadLocal()
  const idx = list.findIndex(item => item.id === id)
  if (idx !== -1) {
    list.splice(idx, 1)
    saveLocal(list)
    tryCloudRemove(id)
  }
}

/**
 * 清空全部历史
 */
export function clearRecords() {
  saveLocal([])
}

// ── 云端操作 (异步, 非阻塞) ──

function tryCloudSave(item) {
  const db = getCloudDb()
  if (!db) return
  db.collection('beads_history').add({
    data: {
      title: item.title,
      createTime: item.createTime,
      config: item.config,
      indices: item.indices,
      materialList: item.materialList
    }
  }).catch(err => {
    console.warn('[Cloud] 保存失败:', err.errMsg || err.message)
  })
}

function tryCloudRemove(localId) {
  const db = getCloudDb()
  if (!db) return
  // 云端通过 createTime 匹配
  const ts = parseInt(localId.replace('local_', ''))
  if (!ts) return
  db.collection('beads_history').where({
    createTime: ts
  }).remove().catch(err => {
    console.warn('[Cloud] 删除失败:', err.errMsg || err.message)
  })
}
