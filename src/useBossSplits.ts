import { useEffect, useMemo, useState } from 'react'
import { splitBoss } from './split.ts'
import type { SplitRequest } from './split.worker.ts'
import type { Boss, BossSplit, Character, Ratios } from './types.ts'

/** 화면에서 바로 계산하는 탐색 한도. 넘는 입력은 워커가 끝까지 계산 (입력할 때마다 다시 계산하므로 UI가 멈추지 않게) */
const NODE_BUDGET = 30_000

type Entry = { characters: Character[]; targetRatio: number; targetPlayers: number; ratioKey: string; split: BossSplit }

/**
 * 보스별 결과 캐시. 보스마다 입력(캐릭터 목록, 목표 배율·인원, 그 보스의 배율들)이 그대로면 이전 결과를 재사용한다.
 * splitBoss는 순수 함수라 같은 입력에 같은 결과이므로, 렌더 중에 캐시를 갱신해도 안전하다.
 */
function createSplitCache() {
  let cache = new Map<string, Entry>()
  return (bosses: Boss[], characters: Character[], ratios: Ratios): BossSplit[] => {
    const next = new Map<string, Entry>()
    const splits = bosses.map((boss) => {
      const ratioKey = characters.map((c) => ratios[c.id]?.[boss.id] ?? 0).join(',')
      const prev = cache.get(boss.id)
      const entry =
        prev &&
        prev.characters === characters &&
        prev.targetRatio === boss.targetRatio &&
        prev.targetPlayers === boss.targetPlayers &&
        prev.ratioKey === ratioKey
          ? prev
          : {
              characters,
              targetRatio: boss.targetRatio,
              targetPlayers: boss.targetPlayers,
              ratioKey,
              split: splitBoss(boss, characters, ratios, NODE_BUDGET),
            }
      next.set(boss.id, entry)
      return entry.split
    })
    // 빠진 보스는 캐시에서도 제거
    cache = next
    return splits
  }
}

/**
 * 보스별 파티 분배. 배율 하나를 고치면 그 보스만 다시 계산한다.
 * 바로 끝나지 않는 보스는 임시 조합을 먼저 보여주고, 워커에서 하나씩 끝까지 계산해 최적 조합으로 바꾼다.
 */
export function useBossSplits(bosses: Boss[], characters: Character[], ratios: Ratios): BossSplit[] {
  const [split] = useState(createSplitCache)
  /** 임시 조합 → 최적 조합. 입력이 그대로면 임시 조합 객체도 그대로라 키로 쓸 수 있음 */
  const [refined, setRefined] = useState<ReadonlyMap<BossSplit, BossSplit>>(new Map())
  const splits = useMemo(() => split(bosses, characters, ratios), [split, bosses, characters, ratios])
  const pending = splits.find((s) => !s.optimal && !refined.has(s))

  // 입력이 바뀌어 pending이 달라지면 계산하던 워커는 버림
  useEffect(() => {
    if (!pending) return
    const worker = new Worker(new URL('./split.worker.ts', import.meta.url), { type: 'module' })
    const finish = (result: BossSplit) => setRefined((prev) => new Map(prev).set(pending, result))
    worker.onmessage = (e: MessageEvent<BossSplit>) => finish(e.data)
    worker.onerror = (e) => {
      console.error(e)
      // 다음 보스로 넘어가고, 이 보스는 임시 조합을 유지
      finish(pending)
    }
    const slots = [...pending.parties.flatMap((p) => p.slots), ...pending.unassigned]
    worker.postMessage({ boss: pending.boss, slots } satisfies SplitRequest)
    return () => worker.terminate()
  }, [pending])

  return useMemo(() => splits.map((s) => refined.get(s) ?? s), [splits, refined])
}
