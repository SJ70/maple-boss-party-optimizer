const SVG_NS = 'http://www.w3.org/2000/svg'

/** 선명하게 보이도록 화면 크기의 2배로 그림 */
const SCALE = 2
/** 캔버스 크기 한도 (iOS Safari 넓이, 데스크톱 브라우저 변 길이). 넘으면 배율을 낮춤 */
const MAX_AREA = 16_777_216
const MAX_SIDE = 16_384

async function toDataUrl(url: string): Promise<string> {
  const response = await fetch(url)
  if (!response.ok) throw new Error(`이미지를 불러오지 못함: ${url}`)
  const blob = await response.blob()
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = () => resolve(reader.result as string)
    reader.onerror = () => reject(reader.error)
    reader.readAsDataURL(blob)
  })
}

/** SVG 이미지 안에서는 외부 파일을 못 불러오므로 img와 인라인 배경 이미지를 data URL로 바꿈 */
async function inlineImages(root: HTMLElement) {
  const cache = new Map<string, Promise<string>>()
  const load = (url: string) => {
    if (url.startsWith('data:')) return url
    const loading = cache.get(url) ?? toDataUrl(url)
    cache.set(url, loading)
    return loading
  }
  await Promise.all([
    ...[...root.querySelectorAll('img')].map(async (img) => {
      img.src = await load(img.src)
    }),
    ...[...root.querySelectorAll<HTMLElement>('[style*="url("]')].map(async (el) => {
      const url = /url\("([^"]*)"\)/.exec(el.style.backgroundImage)?.[1]
      if (url) el.style.backgroundImage = `url("${await load(url)}")`
    }),
  ])
}

/** 다른 출처의 스타일시트(브라우저 확장이 넣은 것 등)는 읽으면 SecurityError가 나므로 건너뜀 */
function readRules(sheet: CSSStyleSheet): CSSRule[] {
  try {
    return [...sheet.cssRules]
  } catch {
    return []
  }
}

const pageCss = () =>
  [...document.styleSheets].flatMap((sheet) => readRules(sheet).map((rule) => rule.cssText)).join('\n')

/**
 * 화면의 요소를 PNG로 그림. 가로 스크롤로 가려진 부분까지 모두 펼쳐서 담는다 (index.css의 .share-image).
 * data-share-ignore 요소는 뺀다.
 *
 * 복제본을 페이지 스타일과 함께 SVG foreignObject에 넣고 캔버스에 그리는 방식.
 * SVG의 최상위 요소가 :root가 되므로 테마 색 변수도 그대로 적용된다.
 */
export async function elementToPng(element: HTMLElement): Promise<Blob> {
  const frame = document.createElement('div')
  frame.className = 'share-image'
  frame.append(element.cloneNode(true))
  frame.querySelectorAll('[data-share-ignore]').forEach((el) => el.remove())

  // 펼친 크기를 재려고 화면 밖에 잠깐 붙임
  const holder = document.createElement('div')
  holder.style.cssText = 'position: fixed; top: 0; left: -99999px; visibility: hidden'
  holder.append(frame)
  document.body.append(holder)
  const rect = frame.getBoundingClientRect()
  holder.remove()
  const width = Math.ceil(rect.width)
  const height = Math.ceil(rect.height)
  frame.style.width = `${width}px`

  await inlineImages(frame)

  const scale = Math.min(SCALE, Math.sqrt(MAX_AREA / (width * height)), MAX_SIDE / Math.max(width, height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.floor(width * scale)
  canvas.height = Math.floor(height * scale)

  const svg = document.createElementNS(SVG_NS, 'svg')
  svg.setAttribute('width', String(canvas.width))
  svg.setAttribute('height', String(canvas.height))
  svg.setAttribute('viewBox', `0 0 ${width} ${height}`)
  svg.setAttribute('data-theme', document.documentElement.dataset.theme ?? 'light')
  const style = document.createElementNS(SVG_NS, 'style')
  style.textContent = pageCss()
  const content = document.createElementNS(SVG_NS, 'foreignObject')
  content.setAttribute('width', String(width))
  content.setAttribute('height', String(height))
  content.append(frame)
  svg.append(style, content)

  const image = new Image()
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(svg))}`
  await image.decode()

  const context = canvas.getContext('2d')
  if (!context) throw new Error('캔버스를 쓸 수 없음')
  context.drawImage(image, 0, 0, canvas.width, canvas.height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('PNG 변환 실패'))), 'image/png'),
  )
}
