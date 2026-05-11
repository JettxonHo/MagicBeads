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

  function reset() {
    sourceImage.value = ''
    gridSize.value = 20
    gridData.value = null
    materialList.value = []
    colorGridUrl.value = ''
    codeGridUrl.value = ''
  }

  return {
    sourceImage,
    gridSize,
    gridData,
    materialList,
    colorGridUrl,
    codeGridUrl,
    generating,
    setSourceImage,
    setGridSize,
    setResult,
    reset
  }
})
