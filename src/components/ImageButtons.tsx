import { useEffect, useState, type RefObject } from 'react'
import { elementToPng } from '../elementImage.ts'

type Status = 'idle' | 'working' | 'done' | 'failed'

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

type ImageButtonProps = {
  target: RefObject<HTMLElement | null>
  labels: Record<Status, string>
  action: (target: HTMLElement) => Promise<void>
}

function ImageButton({ target, labels, action }: ImageButtonProps) {
  const [status, setStatus] = useState<Status>('idle')

  // 결과 문구는 잠시 뒤 원래대로
  useEffect(() => {
    if (status !== 'done' && status !== 'failed') return
    const timer = setTimeout(() => setStatus('idle'), 2000)
    return () => clearTimeout(timer)
  }, [status])

  const run = async () => {
    if (!target.current) return
    setStatus('working')
    try {
      await action(target.current)
      setStatus('done')
    } catch (error) {
      // 저장 위치 창을 취소한 경우
      if (error instanceof DOMException && error.name === 'AbortError') return setStatus('idle')
      console.error(error)
      setStatus('failed')
    }
  }

  return (
    <button className="image-button" onClick={run} disabled={status === 'working'} aria-live="polite">
      {labels[status]}
    </button>
  )
}

const COPY_LABELS = { idle: '이미지 복사', working: '복사 중…', done: '복사됨', failed: '복사 실패' }
const SAVE_LABELS = { idle: '이미지 저장', working: '저장 중…', done: '저장됨', failed: '저장 실패' }

/** target을 이미지로 복사 · 저장하는 버튼. 이미지에는 버튼이 빠짐 */
export function ImageButtons({ target }: { target: RefObject<HTMLElement | null> }) {
  return (
    <div className="image-buttons" data-share-ignore>
      <ImageButton target={target} labels={COPY_LABELS} action={copyImage} />
      <ImageButton target={target} labels={SAVE_LABELS} action={saveImage} />
    </div>
  )
}
