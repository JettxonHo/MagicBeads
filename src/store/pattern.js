import { defineStore } from 'pinia'
import { ref } from 'vue'

export const usePatternStore = defineStore('pattern', () => {
  const sourceImage = ref('')
  const gridSize = ref(20)
  const gridData = ref(null)
  const materialList = ref([])
  const colorGridUrl = ref('')
  const codeGridUrl = ref('')
  const generating = ref(false)
  const fromHistory = ref(false)

  function setSourceImage(path) {
    sourceImage.value = path
  }

  function setGridSize(size) {
    gridSize.value = size
  }

  function setResult(data) {
    gridData.value = data.grid
    materialList.value = data.materialList
    colorGridUrl.value = data.colorGridUrl
    codeGridUrl.value = data.codeGridUrl
  }

  function loadFromHistory(record) {
    sourceImage.value = ''
    gridSize.value = record.config.gridWidth
    gridData.value = {
      indices: record.indices,
      width: record.config.gridWidth,
      height: record.config.gridHeight
    }
    materialList.value = record.materialList
    colorGridUrl.value = ''
    codeGridUrl.value = ''
    fromHistory.value = true
  }

  function reset() {
    sourceImage.value = ''
    gridSize.value = 20
    gridData.value = null
    materialList.value = []
    colorGridUrl.value = ''
    codeGridUrl.value = ''
    fromHistory.value = false
  }

  return {
    sourceImage,
    gridSize,
    gridData,
    materialList,
    colorGridUrl,
    codeGridUrl,
    generating,
    fromHistory,
    setSourceImage,
    setGridSize,
    setResult,
    loadFromHistory,
    reset
  }
})
