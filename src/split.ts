import type { Boss, BossSplit, Character, Party, PartySlot, Ratios } from './types.ts'

/** 혼자 딱 최소컷으로 클리어하는 배율 */
export const CLEAR_THRESHOLD = 100

/** 배율은 소수점 둘째 자리까지 입력받으므로 100배 정수로 계산해 부동소수점 오차를 없앤다 */
const SCALE = 100
const toInt = (ratio: number) => Math.round(ratio * SCALE)

/** 탐색 중 기억하는 상태 수 한도 (메모리 보호용. 넘어도 결과는 같고 느려지기만 함) */
const MAX_VISITED = 1_000_000

/** nodeBudget이 있을 때 파티 후보를 나열하는 단계 수 한도 */
const MAX_LIST_STEPS = 300_000

type Player = { character: Character; ratio: number }

const toParty = (slots: PartySlot[]): Party => ({ slots, total: slots.reduce((sum, s) => sum + s.ratio, 0) })

type Plan = { parties: number[][]; optimal: boolean }

/**
 * 한 보스에 대한 파티 분배
 * - 같은 유저의 캐릭터끼리는 한 파티에 넣지 않는다
 * - 파티 인원은 목표인원(보스 최대 인원 이하) 이하. 1명이면 솔로 파티만
 * - 조합은 아래 항목을 앞에서부터 비교해 고른다
 *   1. 클리어 파티 수 ↑
 *   2. 역전 ↓: 약한 캐릭터부터 낙오시킨다. 역전 = (참여 인원만큼 센 순서로 뽑은 배율 합) - (실제 참여자 배율 합).
 *      0이면 낙오자보다 약한 참여자가 없다. 같은 유저끼리는 한 파티가 안 돼 0이 불가능하면 가장 작은 조합
 *   3. 배율 합 ↓ (목표를 넘기는 데 꼭 필요한 만큼만. 예: 목표 100, A200 B100 C20 → [A] [B], C 낙오)
 *   4. 인원 수 ↓
 *   5. 배율 제곱 합 ↓ (= 파티 간 배율 편차가 작을수록)
 * - 기본은 끝까지 탐색해 항상 최적. nodeBudget을 주면 오래 걸리는 입력에서 중간에 멈추고 optimal: false인 임시 조합을 돌려준다
 */
export function splitBoss(boss: Boss, characters: Character[], ratios: Ratios, nodeBudget = Infinity): BossSplit {
  const target = toInt(boss.targetRatio)
  const players = characters
    .map((character) => ({ character, ratio: ratios[character.id]?.[boss.id] ?? 0 }))
    .filter((p) => p.ratio > 0)
    .sort((a, b) => b.ratio - a.ratio)

  // 혼자 목표를 넘는 캐릭터는 다른 캐릭터를 더하면 배율 합만 늘고, 빼면 파티 수가 줄어드므로 항상 솔로
  const solos = players.filter((p) => toInt(p.ratio) >= target)
  const pool = players.filter((p) => toInt(p.ratio) < target)

  const maxPlayers = Math.min(boss.targetPlayers, boss.maxPlayers)
  const plan = maxPlayers >= 2 && target > 0 ? search(pool, target, maxPlayers, nodeBudget) : undefined
  const grouped = (plan?.parties ?? []).map((indexes) => indexes.map((i) => pool[i]))
  const used = new Set(grouped.flat())

  const parties = [...solos.map((p) => [p]), ...grouped].map(toParty).toSorted((a, b) => b.total - a.total)
  const unassigned = pool.filter((p) => !used.has(p))
  return { boss, parties, unassigned, optimal: plan?.optimal ?? true }
}

/**
 * players(배율 내림차순, 모두 목표 미만)를 최적으로 파티 분배. 반환값의 parties는 players 인덱스 묶음.
 *
 * 1. findParties: 만들 수 있는 가장 많은 파티 수를 찾는다
 * 2. bestLineup: 그 파티 수를 만들 수 있는 참여자 명단을 좋은 순서(역전 → 배율 합 → 인원 수)로 하나씩 꺼내 본다
 * 3. balance: 명단 전원을 빠짐없이 나누면서 파티 간 편차를 가장 작게 한다. 처음으로 성공한 명단이 최적이다
 *
 * nodeBudget은 1번의 허용치 단계마다, 그리고 2 · 3번 전체의 탐색 한도. 넘으면 그때까지 찾은 조합을 optimal: false로 돌려준다.
 */
function search(players: Player[], target: number, maxPlayers: number, nodeBudget: number): Plan {
  const userIds = [...new Set(players.map((p) => p.character.userId))]
  const items = players.map((p, index): Item => ({ index, ratio: toInt(p.ratio), user: userIds.indexOf(p.character.userId) }))
  const rule = { target, maxPlayers, users: userIds.length }
  const found = findParties(items, rule, nodeBudget)
  if (found.parties.length === 0) return found
  const best = bestLineup(items, rule, found.parties.length, nodeBudget)
  // 한도를 넘어 명단을 못 찾았으면 1번에서 찾은 조합으로
  return { parties: best.parties ?? found.parties, optimal: found.optimal && best.optimal }
}

type Item = { index: number; ratio: number; user: number }
type Rule = { target: number; maxPlayers: number; users: number }
/** members = items 안의 위치. surplus = 배율 합 - 목표 */
type Candidate = { members: number[]; surplus: number }

/**
 * 초과 배율이 min ~ max인 파티를 가장 센 캐릭터별로 나열.
 * minimal이면 아무나 빼면 목표 미달인 파티만. maxSteps를 넘으면 나열을 멈추고 complete: false
 */
function listParties(items: Item[], { target, maxPlayers }: Rule, min: number, max: number, minimal: boolean, maxSteps: number) {
  const n = items.length
  let steps = 0
  let complete = true
  const byFirst = items.map((firstItem, first) => {
    const found: Candidate[] = []
    const members = [first]
    const users = new Set([firstItem.user])
    const extend = (from: number, total: number) => {
      const slots = maxPlayers - members.length
      for (let i = from; i < n; i++) {
        const { ratio, user } = items[i]
        if (users.has(user)) continue
        // 배율 내림차순이므로 i부터 남은 자리를 모두 채워도 미달이면 이후도 불가
        if (total + ratio * slots < target + min) return
        if (++steps > maxSteps) {
          complete = false
          return
        }
        const surplus = total + ratio - target
        if (surplus > max) continue
        members.push(i)
        if (surplus >= min) found.push({ members: [...members], surplus })
        if (slots > 1 && !(minimal && surplus >= 0)) {
          users.add(user)
          extend(i + 1, total + ratio)
          users.delete(user)
        }
        members.pop()
      }
    }
    extend(first + 1, firstItem.ratio)
    return found
  })
  return { byFirst, complete }
}

/**
 * 클리어 파티 수가 최대인 조합을 아무거나 하나 찾는다.
 * 파티 수를 상한부터 하나씩 낮추고, 파티 수마다 초과 배율 합의 허용치를 0부터 넓혀 가며 깊이 우선 탐색.
 * 빼도 되는 캐릭터를 빼도 파티 수는 그대로이므로 "최소 파티"(아무나 빼면 목표 미달)만 본다.
 */
function findParties(items: Item[], rule: Rule, nodeBudget: number): Plan {
  const { target, maxPlayers } = rule
  const n = items.length
  const used = new Uint8Array(n)
  const perUser = new Int32Array(rule.users)
  let optimal = true

  /** from 이후 남은 캐릭터로 count파티를 만들 때 쓸 수 있는 최대 배율 합. 유저 한 명은 파티마다 1캐릭터이므로 count개까지만 셈 */
  const capacity = (from: number, count: number) => {
    perUser.fill(0)
    let total = 0
    let taken = 0
    for (let i = from; i < n && taken < count * maxPlayers; i++) {
      const { ratio, user } = items[i]
      if (used[i] || perUser[user] >= count) continue
      perUser[user]++
      total += ratio
      taken++
    }
    return total
  }

  /** 초과 배율 합이 limit 이하인 count개 파티 */
  const solve = (count: number, limit: number): number[][] | undefined => {
    const { byFirst, complete } = listParties(items, rule, 0, limit, true, nodeBudget === Infinity ? Infinity : MAX_LIST_STEPS)
    if (!complete) optimal = false
    for (const list of byFirst) list.sort((a, b) => a.surplus - b.surplus || a.members.length - b.members.length)
    /** i번째 이후 캐릭터가 가장 센 파티들의 최소 초과 배율 */
    const minSurplus = new Array<number>(n + 1).fill(Infinity)
    for (let i = n - 1; i >= 0; i--) minSurplus[i] = Math.min(minSurplus[i + 1], byFirst[i][0]?.surplus ?? Infinity)

    let nodes = 0
    const parties: number[][] = []
    /** (남은 캐릭터, 남은 파티 수) → 실패한 가장 낮은 초과 배율 합 */
    const failed = new Map<number | string, number>()

    const dfs = (start: number, left: number, surplus: number): boolean => {
      if (left === 0) return true
      if (nodes >= nodeBudget) {
        optimal = false
        return false
      }
      nodes++
      let first = start
      while (first < n && used[first]) first++
      if (first === n) return false
      const min = minSurplus[first]
      if (surplus + left * min > limit) return false
      const total = capacity(first, left)
      if (total < left * (target + min)) return false

      let remaining = 0
      let weakest = 0
      for (let i = first; i < n; i++) {
        if (used[i]) continue
        remaining += items[i].ratio
        weakest = items[i].ratio
      }
      // 가장 약한 캐릭터 하나만 빠져도 목표 합 미달이면 전원 참여
      const everyone = remaining - weakest < left * target
      if (everyone && (total < remaining || surplus + remaining - left * target > limit)) return false

      const key = stateKey(used, first, left)
      const seen = failed.get(key)
      if (seen !== undefined && seen <= surplus) return false

      for (const party of byFirst[first]) {
        if (surplus + party.surplus + (left - 1) * min > limit) break
        if (party.members.some((i) => used[i])) continue
        for (const i of party.members) used[i] = 1
        parties.push(party.members)
        const ok = dfs(first + 1, left - 1, surplus + party.surplus)
        for (const i of party.members) used[i] = 0
        if (ok) return true
        parties.pop()
      }
      // 가장 센 캐릭터 낙오
      if (!everyone && dfs(first + 1, left, surplus)) return true
      if (seen !== undefined || failed.size < MAX_VISITED) failed.set(key, surplus)
      return false
    }
    return dfs(0, count, 0) ? parties : undefined
  }

  let count = 0
  while ((count + 1) * 2 <= n && capacity(0, count + 1) >= (count + 1) * target) count++
  for (; count > 0; count--) {
    const maxSurplus = capacity(0, count) - count * target
    for (let step = 0; ; step = step === 0 ? 4 : step * 4) {
      // 한도를 이미 넘었으면 임시 조합만 찾으면 되므로 허용치를 바로 끝까지 넓힘
      const limit = optimal ? Math.min(step, maxSurplus) : maxSurplus
      const parties = solve(count, limit)
      if (parties) return { parties, optimal }
      if (limit === maxSurplus) break
    }
  }
  return { parties: [], optimal }
}

/** 참여자 명단. 마지막 참여자부터 prev로 거슬러 올라감. inversion = 역전 (splitBoss 참고) */
type Lineup = { last: number; prev: Lineup | undefined; inversion: number; total: number; size: number }

const compareLineup = (a: Lineup, b: Lineup) => a.inversion - b.inversion || a.total - b.total || a.size - b.size

/**
 * count파티를 만들 수 있는 가장 좋은 참여자 명단과 그 파티 구성.
 *
 * 센 캐릭터부터 한 명씩 명단에 더해 간다. j번째 참여자가 전체 j번째로 센 캐릭터보다 약한 만큼이 역전이므로,
 * 명단에 더할수록 역전 · 배율 합 · 인원 수는 줄지 않는다. 따라서 우선순위 큐에서 꺼내는 순서가 곧 좋은 순서다.
 * 같은 유저 안에서는 약한 캐릭터를 센 캐릭터로 항상 바꿀 수 있으므로, 유저마다 센 캐릭터부터 넣는다.
 */
function bestLineup(items: Item[], rule: Rule, count: number, nodeBudget: number) {
  const { target, maxPlayers, users } = rule
  const budget = { nodes: nodeBudget, steps: nodeBudget === Infinity ? Infinity : MAX_LIST_STEPS }
  const queue = createQueue(compareLineup)
  const expand = (lineup: Lineup | undefined) => {
    const size = lineup?.size ?? 0
    if (size === count * maxPlayers) return
    const inLineup = new Set<number>()
    const perUser = new Int32Array(users)
    for (let l = lineup; l; l = l.prev) {
      inLineup.add(l.last)
      perUser[items[l.last].user]++
    }
    const from = (lineup?.last ?? -1) + 1
    // 건너뛴 캐릭터의 유저는 더 넣을 수 없음
    const closed = new Set<number>()
    items.slice(0, from).forEach((item, i) => !inLineup.has(i) && closed.add(item.user))
    for (let i = from; i < items.length; i++) {
      const { ratio, user } = items[i]
      if (closed.has(user)) continue
      closed.add(user)
      if (perUser[user] >= count) continue
      const total = (lineup?.total ?? 0) + ratio
      // 뒤로 갈수록 약하므로 남은 자리를 모두 채워도 미달이면 이후도 불가
      const open = Math.min(count * maxPlayers - size, items.length - i)
      if ((lineup?.total ?? 0) + ratio * open < count * target) break
      queue.push({ last: i, prev: lineup, inversion: (lineup?.inversion ?? 0) + items[size].ratio - ratio, total, size: size + 1 })
    }
  }
  expand(undefined)

  let best: { lineup: Lineup; parties: number[][]; squares: number } | undefined
  for (let lineup = queue.pop(); lineup; lineup = queue.pop()) {
    // 명단 점수가 같은 동안만 편차가 더 작은 구성을 찾아봄
    if (best && compareLineup(lineup, best.lineup) !== 0) break
    if (--budget.nodes < 0) return { parties: best?.parties, optimal: false }
    const surplus = lineup.total - count * target
    if (surplus >= 0) {
      const members: Item[] = []
      for (let l: Lineup | undefined = lineup; l; l = l.prev) members.push(items[l.last])
      const result = balance(members.reverse(), rule, count, surplus, best?.squares ?? Infinity, budget)
      if (result) best = { lineup, ...result }
      if (budget.nodes <= 0 || budget.steps <= 0) return { parties: best?.parties, optimal: false }
      if (best && best.squares === minSquares(surplus, count)) break
    }
    expand(lineup)
  }
  return { parties: best?.parties, optimal: true }
}

/** 정수 total을 count개로 가장 고르게 나눴을 때의 제곱 합 */
const minSquares = (total: number, count: number) => {
  const low = Math.floor(total / count)
  const extra = total - low * count
  return extra * (low + 1) ** 2 + (count - extra) * low ** 2
}

/**
 * items 전원을 count파티로 빠짐없이 나누는 구성 중 초과 배율 제곱 합이 가장 작고 below보다 작은 것.
 * 배율 합이 정해져 있어 고르게 나눌수록 좋으므로, 평균과의 차이 허용치를 좁은 것부터 넓혀 간다.
 * 허용치 안에서 해를 찾으면, 허용치를 넘는 파티를 쓰는 구성은 모두 그보다 나쁘므로 그 해가 최적이다.
 */
function balance(items: Item[], rule: Rule, count: number, surplus: number, below: number, budget: { nodes: number; steps: number }) {
  const { maxPlayers } = rule
  const n = items.length
  const mean = surplus / count
  /** 제곱 합 = 평균과의 차이 제곱 합 + base */
  const base = surplus * mean
  const perUser = new Int32Array(rule.users)
  const used = new Uint8Array(n)

  const solve = (deviation: number) => {
    const min = Math.max(0, Math.ceil(mean - deviation))
    const max = Math.min(surplus, Math.floor(mean + deviation))
    const { byFirst, complete } = listParties(items, rule, min, max, false, budget.steps)
    if (budget.steps !== Infinity) budget.steps = complete ? budget.steps - byFirst.reduce((sum, l) => sum + l.length, 0) : 0
    if (!complete) return
    for (const list of byFirst) list.sort((a, b) => Math.abs(a.surplus - mean) - Math.abs(b.surplus - mean))

    let limit = Math.min(below, base + deviation * deviation + 0.5)
    let best: { parties: number[][]; squares: number } | undefined
    const parties: number[][] = []
    const visited = new Map<number | string, number>()
    const dfs = (start: number, left: number, squares: number, rest: number) => {
      if (--budget.nodes <= 0) return
      if (left === 0) {
        limit = squares
        best = { squares, parties: parties.map((p) => p.map((i) => items[i].index)) }
        return
      }
      if (rest < left * min || rest > left * max || squares + minSquares(rest, left) >= limit) return
      let first = start
      while (used[first]) first++
      perUser.fill(0)
      let remaining = 0
      for (let i = first; i < n; i++) {
        if (used[i]) continue
        remaining++
        if (++perUser[items[i].user] > left) return
      }
      if (remaining > left * maxPlayers || remaining < left * 2) return
      const key = stateKey(used, first, left)
      const seen = visited.get(key)
      if (seen !== undefined && seen <= squares) return
      if (seen !== undefined || visited.size < MAX_VISITED) visited.set(key, squares)

      for (const party of byFirst[first]) {
        const next = squares + party.surplus * party.surplus
        if (party.surplus > rest || party.members.some((i) => used[i])) continue
        if (next + (left > 1 ? minSquares(rest - party.surplus, left - 1) : 0) >= limit) continue
        for (const i of party.members) used[i] = 1
        parties.push(party.members)
        dfs(first + 1, left - 1, next, rest - party.surplus)
        parties.pop()
        for (const i of party.members) used[i] = 0
      }
    }
    dfs(0, count, 0, surplus)
    return best
  }

  for (let deviation = 1; ; deviation *= 4) {
    const best = solve(deviation)
    // 평균에서 surplus보다 더 떨어질 수는 없음
    if (best || deviation >= surplus || budget.nodes <= 0 || budget.steps <= 0) return best
  }
}

/** 최소 힙 */
function createQueue<T>(compare: (a: T, b: T) => number) {
  const heap: T[] = []
  const swap = (i: number, j: number) => ([heap[i], heap[j]] = [heap[j], heap[i]])
  return {
    push(value: T) {
      let i = heap.push(value) - 1
      while (i > 0) {
        const parent = (i - 1) >> 1
        if (compare(heap[i], heap[parent]) >= 0) break
        swap(i, parent)
        i = parent
      }
    },
    pop(): T | undefined {
      if (heap.length === 0) return undefined
      swap(0, heap.length - 1)
      const top = heap.pop()
      for (let i = 0; ; ) {
        let least = i
        for (const child of [2 * i + 1, 2 * i + 2]) if (child < heap.length && compare(heap[child], heap[least]) < 0) least = child
        if (least === i) return top
        swap(i, least)
        i = least
      }
    },
  }
}

/** 남은 캐릭터(first 이후 used가 아닌 것)와 남은 파티 수를 나타내는 키. 정수로 정확히 담기면 빠른 숫자 키 */
function stateKey(used: Uint8Array, first: number, left: number): number | string {
  if (used.length > 48) return `${left}:${first}:${used.subarray(first).join('')}`
  let low = 0
  let high = 0
  for (let i = first; i < used.length; i++) {
    if (used[i]) continue
    if (i < 26) low |= 1 << i
    else high += 2 ** (i - 26)
  }
  // 48캐릭터면 파티는 최대 24개 → 5비트 (48 + 5 = 53비트)
  return (high * 2 ** 26 + low) * 32 + left
}
