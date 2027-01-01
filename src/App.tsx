import { useEffect, useMemo, useState } from 'react'
import { PRESETS } from './bosses.ts'
import { BossSelect } from './components/BossSelect.tsx'
import { ConfirmDialog, type Confirmation } from './components/ConfirmDialog.tsx'
import { CopyLinkButton } from './components/CopyLinkButton.tsx'
import { PartyResults } from './components/PartyResults.tsx'
import { PresetMenu } from './components/PresetMenu.tsx'
import { RatioGrid } from './components/RatioGrid.tsx'
import { SiteFooter } from './components/SiteFooter.tsx'
import { ThemeToggle } from './components/ThemeToggle.tsx'
import { ToastArea } from './components/ToastArea.tsx'
import { UserSettings } from './components/UserSettings.tsx'
import { decodeSettings, takeSettingsParam } from './settingsLink.ts'
import { CLEAR_THRESHOLD } from './split.ts'
import { showToast } from './toast.ts'
import type { AppState, Boss, Character, Ratios, StoredBoss, User } from './types.ts'
import { useBossSplits } from './useBossSplits.ts'
import { useStoredState } from './useStoredState.ts'

const EMPTY: AppState = { users: [], characters: [], bosses: [], ratios: {} }

type LegacyState = Omit<AppState, 'users' | 'characters'> & { members: { id: string; name: string }[] }

/** 플레이어(members)만 있던 이전 데이터는 플레이어마다 유저 1명 + 같은 id의 캐릭터 1개로 옮겨 배율을 유지 */
function migrate(saved: unknown): AppState {
  const state = saved as Partial<AppState & LegacyState>
  if (state.users && state.characters) return { ...EMPTY, ...state, users: state.users, characters: state.characters }
  const users: User[] = []
  const characters: Character[] = []
  for (const m of state.members ?? []) {
    const userId = crypto.randomUUID()
    users.push({ id: userId, name: m.name })
    characters.push({ id: m.id, userId, name: m.name })
  }
  return { bosses: state.bosses ?? [], ratios: state.ratios ?? {}, users, characters }
}

const withoutCharacters = (ratios: Ratios, characterIds: Set<string>): Ratios =>
  Object.fromEntries(Object.entries(ratios).filter(([characterId]) => !characterIds.has(characterId)))

export default function App() {
  const [state, setState] = useStoredState<AppState>('maple-party-split', EMPTY, migrate)
  const { users, characters, ratios } = state
  /** 불러올 때마다 바꿔서, 처음 값만 읽는 배율 입력칸을 새로 그림 */
  const [importCount, setImportCount] = useState(0)
  /** 설정 URL로 열었을 때 덮어쓸지 묻거나 오류를 알리는 모달 */
  const [linkConfirmation, setLinkConfirmation] = useState<Confirmation | null>(null)
  // 보스 목록에 없는 이전 데이터(직접 입력한 보스)는 버리고, 목표 배율·인원이 없으면 기본값으로. 배율 입력·결과 모두 보스 선택 모달과 같은 순서(어려운 보스부터)로
  const bosses = useMemo(
    () =>
      state.bosses
        .flatMap((b): Boss[] => {
          const preset = PRESETS.get(b.id)
          if (!preset) return []
          const targetPlayers = Math.min(Math.max(b.targetPlayers ?? preset.maxPlayers, 1), preset.maxPlayers)
          return [{ ...preset, targetRatio: b.targetRatio ?? CLEAR_THRESHOLD, targetPlayers }]
        })
        .toSorted((a, b) => b.order - a.order),
    [state.bosses],
  )

  const hasSettings = characters.length > 0 || bosses.length > 0
  const splits = useBossSplits(bosses, characters, ratios)

  /** 유저 설정 모달 결과로 교체. 빠진 캐릭터는 배율도 삭제 */
  const applyUsers = (users: User[], characters: Character[]) =>
    setState((s) => {
      const kept = new Set(characters.map((c) => c.id))
      const removed = new Set(s.characters.filter((c) => !kept.has(c.id)).map((c) => c.id))
      return { ...s, users, characters, ratios: withoutCharacters(s.ratios, removed) }
    })

  /** 모달에서 고른 목록으로 교체. 빠진 보스의 목표 배율·인원과 캐릭터 배율은 다시 선택할 때를 위해 남겨 둠 */
  const selectBosses = (ids: string[]) =>
    setState((s) => {
      const selected = new Set(ids)
      const known = [...s.bosses, ...(s.deselectedBosses ?? [])]
      const bosses = ids.map((id) => known.find((b) => b.id === id) ?? { id, targetRatio: CLEAR_THRESHOLD })
      return { ...s, bosses, deselectedBosses: known.filter((b) => !selected.has(b.id)) }
    })

  const changeBoss = (id: string, patch: Partial<Omit<StoredBoss, 'id'>>) =>
    setState((s) => ({ ...s, bosses: s.bosses.map((b) => (b.id === id ? { ...b, ...patch } : b)) }))

  const changeRatio = (characterId: string, bossId: string, ratio: number | null) =>
    setState((s) => {
      const { [bossId]: _old, ...rest } = s.ratios[characterId] ?? {}
      const byBoss = ratio === null ? rest : { ...rest, [bossId]: ratio }
      return { ...s, ratios: { ...s.ratios, [characterId]: byBoss } }
    })

  const loadPreset = (saved: AppState) => {
    setState(migrate(saved))
    setImportCount((n) => n + 1)
  }

  // 설정 URL로 열었으면 불러옴. 값을 꺼내면서 주소에서 지우므로 effect가 다시 실행돼도 한 번만 불러옴
  useEffect(() => {
    const encoded = takeSettingsParam()
    if (encoded === null) return
    decodeSettings(encoded).then(
      (imported) => {
        const load = () => {
          setState(imported)
          setImportCount((n) => n + 1)
          showToast('URL의 설정을 불러왔습니다.', 'done')
        }
        if (!hasSettings) return load()
        setLinkConfirmation({
          message: '현재 설정이 URL의 설정으로 덮어씌워집니다.\n계속하시겠습니까?',
          label: '불러오기',
          action: load,
        })
      },
      (error) => {
        console.error(error)
        setLinkConfirmation({
          message: '설정 URL을 불러올 수 없습니다.\nURL이 잘리지 않았는지 확인해주세요.',
          label: '확인',
        })
      },
    )
  }, [hasSettings, setState])

  return (
    <main className="app">
      <header>
        <div className="app-title">
          <img src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" />
          <h1>메이플 보스 파티 최적화</h1>
        </div>
        <div className="grid-toolbar">
          <PresetMenu state={state} hasSettings={hasSettings} onLoad={loadPreset} />
          <UserSettings users={users} characters={characters} onApply={applyUsers} />
          <BossSelect bosses={bosses} onApply={selectBosses} />
          <ThemeToggle />
        </div>
      </header>
      <RatioGrid
        key={importCount}
        users={users}
        characters={characters}
        bosses={bosses}
        ratios={ratios}
        actions={<CopyLinkButton state={state} />}
        onChangeBoss={changeBoss}
        onChangeRatio={changeRatio}
      />
      <PartyResults splits={splits} users={users} />
      <SiteFooter />
      <ToastArea />
      <ConfirmDialog confirmation={linkConfirmation} />
    </main>
  )
}
