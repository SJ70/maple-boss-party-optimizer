import { useSyncExternalStore } from 'react'
import { getToast, hideToast, subscribeToast } from '../toast.ts'

/** showToast로 띄운 알림이 나타나는 자리. 스크린 리더가 새 알림을 읽도록 알림이 없어도 자리는 남겨 둠 */
export function ToastArea() {
  const toast = useSyncExternalStore(subscribeToast, getToast)
  return (
    <div className="toast-area" role="status">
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
