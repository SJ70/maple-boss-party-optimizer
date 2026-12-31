import { useEffect, useState } from 'react'

type Status = 'idle' | 'working' | 'done' | 'failed'

type Props = {
  labels: Record<Status, string>
  action: () => Promise<void>
}

/** 누르면 action을 실행하고 진행 상태 · 결과를 문구로 보여주는 버튼 */
export function StatusButton({ labels, action }: Props) {
  const [status, setStatus] = useState<Status>('idle')

  // 결과 문구는 잠시 뒤 원래대로
  useEffect(() => {
    if (status !== 'done' && status !== 'failed') return
    const timer = setTimeout(() => setStatus('idle'), 2000)
    return () => clearTimeout(timer)
  }, [status])

  const run = async () => {
    setStatus('working')
    try {
      await action()
      setStatus('done')
    } catch (error) {
      // 저장 위치 창을 취소한 경우
      if (error instanceof DOMException && error.name === 'AbortError') return setStatus('idle')
      console.error(error)
      setStatus('failed')
    }
  }

  return (
    <button className="card-button" onClick={run} disabled={status === 'working'} aria-live="polite">
      {labels[status]}
    </button>
  )
}
