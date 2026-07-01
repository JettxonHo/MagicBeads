/**
 * history-service.js — 图纸历史记录服务
 *
 * 双层持久化: 本地存储 (uni.setStorageSync) + 云端 (wx.cloud.database + cloud storage)
 * 对外统一 API: save / load / remove / clear / getSharedPattern / ensureCloudId / uploadPreview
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
    cloudId: '',
    previewId: '',
    title: record.title || `${record.config.gridWidth}×${record.config.gridHeight} 拼豆图纸`,
    createTime: Date.now(),
    config: record.config,
    indices: record.indices,
    materialList: record.materialList
  }

  const list = loadLocal()
  list.unshift(item)
  if (list.length > MAX_RECORDS) list.length = MAX_RECORDS
  saveLocal(list)

  tryCloudSave(item)

  return id
}

export function loadRecords() {
  return loadLocal()
}

export function getRecord(id) {
  const list = loadLocal()
  return list.find(item => item.id === id) || null
}

export function removeRecord(id) {
  const list = loadLocal()
  const idx = list.findIndex(item => item.id === id)
  if (idx !== -1) {
    const item = list[idx]
    list.splice(idx, 1)
    saveLocal(list)
    tryCloudRemove(item.cloudId, item.createTime)
  }
}

export function clearRecords() {
  saveLocal([])
}

/**
 * 通过云函数获取分享的图纸（admin 权限读取）
 */
export function getSharedPattern(cloudId) {
  return new Promise((resolve) => {
    wx.cloud.callFunction({
      name: 'pattern-service',
      data: { action: 'getPattern', data: { id: cloudId } },
      success: (res) => {
        if (res.result && res.result.code === 0) {
          resolve(res.result.data)
        } else {
          resolve(null)
        }
      },
      fail: () => resolve(null)
    })
  })
}

/**
 * 确保本地记录有 cloudId（幂等）
 * 先查云端是否已有该 createTime 的记录，有则直接拿 _id
 * 没有则通过云函数 saveAndGetId 创建
 */
export function ensureCloudId(localId) {
  return new Promise((resolve) => {
    const list = loadLocal()
    const item = list.find(i => i.id === localId)
    if (!item) return resolve(null)
    if (item.cloudId) return resolve(item.cloudId)

    const db = getCloudDb()
    if (!db) return resolve(null)

    // 幂等: 先按 createTime 查询
    db.collection('beads_history').where({ createTime: item.createTime }).get().then(res => {
      if (res.data && res.data.length > 0) {
        const cloudId = res.data[0]._id
        item.cloudId = cloudId
        // 也拿回 previewId
        if (res.data[0].previewId) {
          item.previewId = res.data[0].previewId
        }
        saveLocal(list)
        resolve(cloudId)
      } else {
        // 云端不存在，通过云函数创建
        createViaFunction(item, list, resolve)
      }
    }).catch(() => {
      createViaFunction(item, list, resolve)
    })
  })
}

function createViaFunction(item, list, resolve) {
  wx.cloud.callFunction({
    name: 'pattern-service',
    data: {
      action: 'saveAndGetId',
      data: {
        record: {
          title: item.title,
          createTime: item.createTime,
          config: item.config,
          indices: item.indices,
          materialList: item.materialList
        }
      }
    },
    success: (res) => {
      if (res.result && res.result.code === 0) {
        const cloudId = res.result.data._id
        item.cloudId = cloudId
        saveLocal(list)
        resolve(cloudId)
      } else {
        resolve(null)
      }
    },
    fail: () => resolve(null)
  })
}

/**
 * 上传预览图到云存储
 * @param {string} localId - 本地记录 ID
 * @param {string} tempFilePath - 临时图片路径
 * @returns {Promise<string|null>} fileID
 */
export function uploadPreview(localId, tempFilePath) {
  return new Promise((resolve) => {
    const list = loadLocal()
    const item = list.find(i => i.id === localId)
    if (!item) return resolve(null)

    // 已有 previewId 直接返回
    if (item.previewId) return resolve(item.previewId)
    // 没有 cloudId 无法确定文件名
    if (!item.cloudId) return resolve(null)

    const cloudPath = `previews/${item.cloudId}.png`
    wx.cloud.uploadFile({
      cloudPath,
      filePath: tempFilePath,
      success: (res) => {
        const fileID = res.fileID
        item.previewId = fileID
        saveLocal(list)
        // 同步更新云端记录的 previewId
        updateCloudPreviewId(item.cloudId, fileID)
        resolve(fileID)
      },
      fail: (err) => {
        console.warn('[Cloud] 上传预览图失败:', err.errMsg || err.message)
        resolve(null)
      }
    })
  })
}

function updateCloudPreviewId(cloudId, previewId) {
  const db = getCloudDb()
  if (!db) return
  db.collection('beads_history').doc(cloudId).update({
    data: { previewId }
  }).catch(err => {
    console.warn('[Cloud] 更新 previewId 失败:', err.errMsg || err.message)
  })
}

/**
 * 获取本地记录的 previewId
 */
export function getPreviewId(localId) {
  const list = loadLocal()
  const item = list.find(i => i.id === localId)
  return item ? item.previewId : null
}

// ── 云端操作 (异步, 非阻塞) ──

function tryCloudSave(item) {
  const db = getCloudDb()
  if (!db) return

  // 幂等: 先查再写
  db.collection('beads_history').where({ createTime: item.createTime }).count().then(res => {
    if (res.total > 0) {
      // 已存在，拿回 _id
      db.collection('beads_history').where({ createTime: item.createTime }).get().then(qRes => {
        if (qRes.data && qRes.data.length > 0) {
          backfillCloudId(item.id, qRes.data[0]._id, qRes.data[0].previewId || '')
        }
      })
    } else {
      // 不存在，创建
      db.collection('beads_history').add({
        data: {
          title: item.title,
          createTime: item.createTime,
          config: item.config,
          indices: item.indices,
          materialList: item.materialList
        }
      }).then(addRes => {
        if (addRes._id) {
          backfillCloudId(item.id, addRes._id, '')
        }
      }).catch(err => {
        console.warn('[Cloud] 保存失败:', err.errMsg || err.message)
      })
    }
  }).catch(() => {
    // 查询失败，直接尝试 add
    db.collection('beads_history').add({
      data: {
        title: item.title,
        createTime: item.createTime,
        config: item.config,
        indices: item.indices,
        materialList: item.materialList
      }
    }).then(addRes => {
      if (addRes._id) {
        backfillCloudId(item.id, addRes._id, '')
      }
    }).catch(err => {
      console.warn('[Cloud] 保存失败:', err.errMsg || err.message)
    })
  })
}

function backfillCloudId(localId, cloudId, previewId) {
  const list = loadLocal()
  const found = list.find(i => i.id === localId)
  if (found) {
    found.cloudId = cloudId
    if (previewId) found.previewId = previewId
    saveLocal(list)
  }
}

function tryCloudRemove(cloudId, createTime) {
  const db = getCloudDb()
  if (!db) return

  if (cloudId) {
    db.collection('beads_history').doc(cloudId).remove().catch(err => {
      console.warn('[Cloud] 删除失败:', err.errMsg || err.message)
    })
  } else if (createTime) {
    db.collection('beads_history').where({ createTime }).remove().catch(err => {
      console.warn('[Cloud] 删除失败:', err.errMsg || err.message)
    })
  }
}
