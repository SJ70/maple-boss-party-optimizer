import { useRef, useState } from 'react'
import { PRESETS } from '../bosses.ts'
import type { Boss } from '../types.ts'
import { BossImage, DifficultyBadge } from './BossLabel.tsx'

/** 어려운 보스부터 */
const OPTIONS = [...PRESETS.values()].reverse()

type Props = {
  bosses: Boss[]
  onApply: (ids: string[]) => void
}

/** "보스 선택" 버튼과 보스를 눌러서 켜고 끄는 모달 */
export function BossSelect({ bosses, onApply }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [checked, setChecked] = useState<Set<string>>(new Set())

  const open = () => {
    setChecked(new Set(bosses.map((b) => b.id)))
    dialog.current?.showModal()
  }
  const close = () => dialog.current?.close()

  const toggle = (id: string) =>
    setChecked((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })

  const apply = () => {
    onApply(OPTIONS.map((b) => b.id).filter((id) => checked.has(id)))
    close()
  }

  return (
    <>
      <button onClick={open}>
        보스 선택
      </button>
      <dialog
        ref={dialog}
        className="modal"
        aria-labelledby="boss-modal-title"
      >
        <div className="modal-head">
          <h2 id="boss-modal-title">보스 선택</h2>
          <button className="ghost" onClick={close} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="boss-modal-grid">
          {OPTIONS.map((b) => (
            <button
              key={b.id}
              type="button"
              className="boss-option"
              aria-pressed={checked.has(b.id)}
              aria-label={b.name}
              title={b.name}
              onClick={() => toggle(b.id)}
            >
              <BossImage src={b.image} />
              <DifficultyBadge difficulty={b.difficulty} />
            </button>
          ))}
        </div>
        <div className="modal-foot">
          <span className="muted">{checked.size}개 선택</span>
          <button className="ghost" onClick={close}>
            취소
          </button>
          <button onClick={apply}>적용</button>
        </div>
      </dialog>
    </>
  )
}
