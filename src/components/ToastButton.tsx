import { useState } from 'react'
import { hideToast, showToast } from '../toast.ts'

/** 금방 끝나면 진행 중 토스트가 깜빡이지 않게, 이 시간(ms)을 넘길 때만 띄움 */
const WORKING_DELAY = 300

type Props = {
  label: string
  /** 진행 상태 · 결과에 따라 토스트로 띄울 문구 */
  messages: { working: string; done: string; failed: string }
  action: () => Promise<void>
}

/** 누르면 action을 실행하고 진행 상태 · 결과를 토스트로 알리는 버튼. 실행 중에는 다시 누를 수 없음 */
export function ToastButton({ label, messages, action }: Props) {
  const [working, setWorking] = useState(false)

  const run = async () => {
    setWorking(true)
    let workingToast: number | undefined
    const timer = setTimeout(() => {
      workingToast = showToast(messages.working, 'working')
    }, WORKING_DELAY)
    try {
      await action()
      showToast(messages.done, 'done')
    } catch (error) {
      // 저장 위치 창을 취소한 경우는 알리지 않음
      if (error instanceof DOMException && error.name === 'AbortError') return
      console.error(error)
      showToast(messages.failed, 'failed')
    } finally {
      clearTimeout(timer)
      if (workingToast !== undefined) hideToast(workingToast)
      setWorking(false)
    }
  }

  return (
    <button className="card-button" onClick={run} disabled={working}>
      {label}
    </button>
  )
}
