import { useId, useLayoutEffect, useRef } from 'react'

export type Confirmation = {
  message: string
  /** 확인 버튼의 문구 */
  label: string
  /** 확인했을 때 실행할 동작. 없으면 취소 버튼 없이 알리기만 함 */
  action?: () => void
}

/**
 * 계속할지 묻거나 알리는 작은 모달. 새 confirmation을 넘기면 열림 (다른 모달 위에 겹쳐 열 수 있음).
 * 모달이 사라지는 동안 문구가 남게, 닫힌 뒤에도 confirmation은 비우지 않아도 됨
 */
export function ConfirmDialog({ confirmation }: { confirmation: Confirmation | null }) {
  const dialog = useRef<HTMLDialogElement>(null)
  const messageId = useId()
  const close = () => dialog.current?.close()

  // 버튼이 그려진 뒤에 열어야 첫 버튼에 포커스가 감. 물을 때는 취소가 첫 버튼이라 Enter로 바로 실행되지 않음
  useLayoutEffect(() => {
    if (confirmation) dialog.current?.showModal()
  }, [confirmation])

  return (
    <dialog ref={dialog} className="modal confirm-modal" role="alertdialog" aria-labelledby={messageId}>
      <p id={messageId}>{confirmation?.message}</p>
      <div className="modal-foot">
        {confirmation?.action && (
          <button className="ghost" onClick={close}>
            취소
          </button>
        )}
        <button
          onClick={() => {
            close()
            confirmation?.action?.()
          }}
        >
          {confirmation?.label}
        </button>
      </div>
    </dialog>
  )
}
