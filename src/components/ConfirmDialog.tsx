import { useId, type RefObject } from 'react'

type Props = {
  /** showModal()로 염. 다른 모달 위에 겹쳐 열 수 있음 */
  ref: RefObject<HTMLDialogElement | null>
  message: string
  /** 동작을 실행하는 버튼의 문구 */
  confirmLabel: string
  onConfirm: () => void
}

/** 되돌릴 수 없는 동작을 묻는 작은 모달. 첫 버튼인 취소에 포커스가 가서 Enter로 바로 실행되지 않음 */
export function ConfirmDialog({ ref, message, confirmLabel, onConfirm }: Props) {
  const messageId = useId()
  const close = () => ref.current?.close()

  return (
    <dialog ref={ref} className="modal confirm-modal" role="alertdialog" aria-labelledby={messageId}>
      <p id={messageId}>{message}</p>
      <div className="modal-foot">
        <button className="ghost" onClick={close}>
          취소
        </button>
        <button
          onClick={() => {
            close()
            onConfirm()
          }}
        >
          {confirmLabel}
        </button>
      </div>
    </dialog>
  )
}
