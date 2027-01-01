import { useLayoutEffect, useRef, useSyncExternalStore } from 'react'
import { getToast, hideToast, subscribeToast } from '../toast.ts'

/** showToast로 띄운 알림이 나타나는 자리. 스크린 리더가 새 알림을 읽도록 알림이 없어도 자리는 남겨 둠 */
export function ToastArea() {
  const toast = useSyncExternalStore(subscribeToast, getToast)
  const area = useRef<HTMLDivElement>(null)
  const id = toast?.id

  // 열려 있는 모달보다 위에 보이게, 알림을 띄울 때마다 popover를 다시 열어 화면 맨 위 층으로 올림
  useLayoutEffect(() => {
    if (id === undefined) return
    area.current?.hidePopover()
    area.current?.showPopover()
  }, [id])

  return (
    <div ref={area} className="toast-area" role="status" popover="manual">
      {toast && (
        // 떠 있는 시간은 CSS 애니메이션 길이. key가 바뀌면 처음부터 다시 재생됨
        <div
          key={toast.id}
          className={`toast ${toast.kind}`}
          onAnimationEnd={() => toast.kind !== 'working' && hideToast(toast.id)}
        >
          {toast.message}
        </div>
      )}
    </div>
  )
}
