import { useEffect, useRef, useState, type CSSProperties } from 'react'
import { PRESETS } from '../bosses.ts'
import { collapse, expand } from '../heightMotion.ts'
import { presetEul, presetRo } from '../presetLabel.ts'
import { showToast } from '../toast.ts'
import type { AppState, Preset } from '../types.ts'
import { userColors } from '../userColors.ts'
import { useStoredState } from '../useStoredState.ts'
import { BossImage, DifficultyBadge } from './BossLabel.tsx'
import { ConfirmDialog } from './ConfirmDialog.tsx'
import { JobPortrait } from './JobPortrait.tsx'

const STORAGE_KEY = 'maple-party-split:presets'
const NO_PRESETS: Preset[] = []

/** 프리셋 내용을 알아볼 수 있게 캐릭터(유저 순, 왼쪽에 유저 색 띠)와 보스(어려운 보스부터)를 나열 */
function PresetSummary({ state: { users, characters, bosses } }: { state: AppState }) {
  const colors = userColors(users)
  const ordered = users.flatMap((u) => characters.filter((c) => c.userId === u.id))
  const known = bosses.flatMap((b) => PRESETS.get(b.id) ?? []).toSorted((a, b) => b.order - a.order)
  return (
    <div className="preset-summary">
      {ordered.length > 0 && (
        <div className="preset-characters">
          {ordered.map((c) => (
            <span
              key={c.id}
              className="character-label"
              style={{ '--user-color': colors.get(c.userId) } as CSSProperties}
              title={c.name}
            >
              <JobPortrait job={c.job} />
              <span className="character-name">{c.name}</span>
            </span>
          ))}
        </div>
      )}
      {known.length > 0 && (
        <div className="preset-bosses">
          {known.map((b) => (
            <span key={b.id} className="preset-boss" title={b.name}>
              <BossImage src={b.image} alt={b.name} />
              <DifficultyBadge difficulty={b.difficulty} />
            </span>
          ))}
        </div>
      )}
    </div>
  )
}

/** 확인 모달에 띄울 문구와, 확인했을 때 실행할 동작 */
type Confirmation = { message: string; label: string; action: () => void }

type Props = {
  state: AppState
  /** 현재 설정이 비어 있지 않은지. 비어 있으면 저장할 수 없음 */
  hasSettings: boolean
  onLoad: (state: AppState) => void
}

/** "프리셋" 버튼과 현재 설정 전체를 저장 · 불러오는 모달. 이 브라우저에만 저장 */
export function PresetMenu({ state, hasSettings, onLoad }: Props) {
  const dialog = useRef<HTMLDialogElement>(null)
  const [presets, setPresets] = useStoredState(STORAGE_KEY, NO_PRESETS)
  const confirmDialog = useRef<HTMLDialogElement>(null)
  /** 모달이 사라지는 동안 문구가 남게 닫아도 비우지 않음 */
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  /** 삭제 애니메이션 중인 프리셋 id. 끝나면 목록에서 뺌 */
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set())
  /** 방금 저장해서 펼침 애니메이션을 줄 프리셋 id */
  const entering = useRef(new Set<string>())
  const isEmpty = presets.every((p) => leaving.has(p.id))

  // 다른 탭에서 바꾼 목록을 따라감 (이 탭의 이전 목록으로 덮어써 프리셋이 사라지지 않게)
  useEffect(() => {
    const sync = (e: StorageEvent) => {
      if (e.key === STORAGE_KEY) setPresets(e.newValue ? JSON.parse(e.newValue) : NO_PRESETS)
    }
    addEventListener('storage', sync)
    return () => removeEventListener('storage', sync)
  }, [setPresets])

  const open = () => {
    dialog.current?.showModal()
  }
  const close = () => dialog.current?.close()

  const ask = (confirmation: Confirmation) => {
    setConfirmation(confirmation)
    confirmDialog.current?.showModal()
  }

  const save = () => {
    const id = crypto.randomUUID()
    entering.current.add(id)
    setPresets((list) => [...list, { id, state }])
  }

  const load = (preset: Preset, number: number) => {
    onLoad(preset.state)
    close()
    showToast(`${presetEul(number)} 불러왔습니다.`, 'done')
  }

  const askLoad = (preset: Preset, number: number) => {
    // 현재 설정이 프리셋으로 저장돼 있으면 잃을 내용이 없으므로 묻지 않음
    const current = JSON.stringify(state)
    const saved = presets.some((p) => JSON.stringify(p.state) === current)
    if (!hasSettings || saved) return load(preset, number)
    ask({
      message: `현재 설정이 ${presetRo(number)} 덮어씌워집니다.\n계속하시겠습니까?`,
      label: '불러오기',
      action: () => load(preset, number),
    })
  }

  const overwrite = (preset: Preset, number: number) => {
    setPresets((list) => list.map((p) => (p.id === preset.id ? { ...p, state } : p)))
    showToast(`${presetEul(number)} 덮어썼습니다.`, 'done')
  }

  const askOverwrite = (preset: Preset, number: number) =>
    ask({
      message: `${presetEul(number)} 현재 설정으로 덮어쓰시겠습니까?`,
      label: '덮어쓰기',
      action: () => overwrite(preset, number),
    })

  const remove = (preset: Preset, el: HTMLElement | null) => {
    const removeItem = () => setPresets((list) => list.filter((p) => p.id !== preset.id))
    const animation = el && collapse(el)
    if (!animation) return removeItem()
    setLeaving((s) => new Set(s).add(preset.id))
    animation.addEventListener('finish', removeItem)
  }

  const askRemove = (preset: Preset, number: number, el: HTMLElement | null) =>
    ask({
      message: `${presetEul(number)} 삭제하시겠습니까?`,
      label: '삭제',
      action: () => remove(preset, el),
    })

  return (
    <>
      <button onClick={open}>프리셋</button>
      <dialog ref={dialog} className="modal preset-modal" aria-labelledby="preset-modal-title">
        <div className="modal-head">
          <h2 id="preset-modal-title">프리셋</h2>
          <button className="ghost" onClick={close} aria-label="닫기">
            ✕
          </button>
        </div>
        <div className="preset-save">
          <button onClick={save} disabled={!hasSettings}>
            현재 설정 저장
          </button>
        </div>
        <div className={`preset-empty${isEmpty ? '' : ' hidden'}`}>
          <p className="muted">저장한 프리셋이 없습니다.</p>
        </div>
        <ul className="preset-list">
          {presets.map((p, i) => (
            <li
              key={p.id}
              ref={(el) => {
                if (el && entering.current.delete(p.id)) expand(el)
              }}
            >
              <div className="preset-head">
                {/* 번호는 저장하지 않고 목록 순서대로. 앞의 프리셋을 삭제하면 당겨짐 */}
                <h3>프리셋 {i + 1}</h3>
                <button className="card-button" onClick={() => askLoad(p, i + 1)} aria-label={`${i + 1}번 프리셋 불러오기`}>
                  불러오기
                </button>
                <button
                  className="card-button"
                  onClick={() => askOverwrite(p, i + 1)}
                  disabled={!hasSettings}
                  aria-label={`${i + 1}번 프리셋 덮어쓰기`}
                >
                  덮어쓰기
                </button>
                <button
                  className="ghost"
                  onClick={(e) => askRemove(p, i + 1, e.currentTarget.closest('li'))}
                  aria-label={`${i + 1}번 프리셋 삭제`}
                >
                  ✕
                </button>
              </div>
              <PresetSummary state={p.state} />
            </li>
          ))}
        </ul>
      </dialog>
      <ConfirmDialog
        ref={confirmDialog}
        message={confirmation?.message ?? ''}
        confirmLabel={confirmation?.label ?? ''}
        onConfirm={() => confirmation?.action()}
      />
    </>
  )
}
