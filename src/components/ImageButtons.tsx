import type { RefObject } from 'react'
import { elementToPng } from '../elementImage.ts'
import { ToastButton } from './ToastButton.tsx'

const FILE_NAME = '보스 파티 조합.png'

/** Safari는 클릭 직후에만 복사를 허용하므로, 이미지 완성을 기다리지 않고 Promise째로 넘김 */
const copyImage = (target: HTMLElement) =>
  navigator.clipboard.write([new ClipboardItem({ 'image/png': elementToPng(target) })])

/** 저장 위치를 고르는 창 (File System Access API). Chrome · Edge 데스크톱만 지원하고 TS 기본 타입에 없음 */
type SaveFilePicker = (options: {
  suggestedName: string
  types: { description: string; accept: Record<string, string[]> }[]
}) => Promise<FileSystemFileHandle>

/** 저장 위치를 골라 저장. 지원하지 않는 브라우저는 브라우저 설정에 따라 다운로드 */
async function saveImage(target: HTMLElement) {
  const png = elementToPng(target)
  const { showSaveFilePicker } = window as Window & { showSaveFilePicker?: SaveFilePicker }
  if (!showSaveFilePicker) return download(await png)
  // 창을 취소하면 png를 기다리지 않으므로, 그때의 실패가 처리 안 된 오류로 남지 않게 함
  png.catch(() => {})
  // 클릭 직후에만 열 수 있어 이미지 완성을 기다리지 않고 먼저 띄움
  const file = await showSaveFilePicker.call(window, {
    suggestedName: FILE_NAME,
    types: [{ description: 'PNG 이미지', accept: { 'image/png': ['.png'] } }],
  })
  const blob = await png
  const writable = await file.createWritable()
  await writable.write(blob)
  await writable.close()
}

function download(blob: Blob) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = FILE_NAME
  link.click()
  // 다운로드가 시작되기 전에 해제되지 않게 미룸
  setTimeout(() => URL.revokeObjectURL(url), 10_000)
}

const COPY_MESSAGES = {
  working: '이미지를 복사하는 중…',
  done: '이미지를 복사했습니다.',
  failed: '이미지를 복사하지 못했습니다.',
}
const SAVE_MESSAGES = {
  working: '이미지를 저장하는 중…',
  done: '이미지를 저장했습니다.',
  failed: '이미지를 저장하지 못했습니다.',
}

/** target을 이미지로 복사 · 저장하는 버튼. 이미지에는 버튼이 빠짐 */
export function ImageButtons({ target }: { target: RefObject<HTMLElement | null> }) {
  const run = (action: (el: HTMLElement) => Promise<void>) => async () => {
    if (target.current) await action(target.current)
  }
  return (
    <div className="card-buttons" data-share-ignore>
      <ToastButton label="이미지 복사" messages={COPY_MESSAGES} action={run(copyImage)} />
      <ToastButton label="이미지 저장" messages={SAVE_MESSAGES} action={run(saveImage)} />
    </div>
  )
}
