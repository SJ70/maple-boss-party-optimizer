import { splitBoss } from './split.ts'
import type { Boss, PartySlot, Ratios } from './types.ts'

/** slots = 이 보스에 참여하는 캐릭터와 배율 */
export type SplitRequest = { boss: Boss; slots: PartySlot[] }

/** 오래 걸리는 파티 분배를 끝까지 계산해 최적 조합을 돌려주는 워커 */
addEventListener('message', ({ data: { boss, slots } }: MessageEvent<SplitRequest>) => {
  const ratios: Ratios = Object.fromEntries(slots.map((s) => [s.character.id, { [boss.id]: s.ratio }]))
  postMessage(splitBoss(boss, slots.map((s) => s.character), ratios))
})
