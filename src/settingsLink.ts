import type { AppState, Character, Ratios, StoredBoss, User } from './types.ts'

const PARAM = 's'
const VERSION = 1

/**
 * 주소에 담는 형태. 길이를 줄이려고 긴 id를 빼고 배열로 묶음 (불러올 때 id를 새로 만듦)
 * u = 유저 이름, c = [유저 순번, 이름, 직업(없으면 ''), 보스별 배율], b = [보스 id, 목표배율, 목표인원(없으면 0)]
 */
type Packed = {
  v: typeof VERSION
  u: string[]
  c: [number, string, string, Record<string, number>][]
  b: [string, number, number][]
}

const pipe = async (data: Blob, transform: CompressionStream | DecompressionStream) =>
  new Response(data.stream().pipeThrough(transform)).arrayBuffer()

/** 설정 전체 → 주소에 넣을 수 있는 문자열 (JSON → 압축 → base64url) */
export async function encodeSettings({ users, characters, bosses, ratios }: AppState): Promise<string> {
  const userIndex = new Map(users.map((u, i) => [u.id, i]))
  const packed: Packed = {
    v: VERSION,
    u: users.map((u) => u.name),
    c: characters.map((c) => [userIndex.get(c.userId) ?? -1, c.name, c.job ?? '', ratios[c.id] ?? {}]),
    b: bosses.map((b) => [b.id, b.targetRatio, b.targetPlayers ?? 0]),
  }
  const bytes = new Uint8Array(await pipe(new Blob([JSON.stringify(packed)]), new CompressionStream('deflate-raw')))
  const binary = Array.from(bytes, (b) => String.fromCharCode(b)).join('')
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

const isPositive = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && v > 0

function check(ok: boolean): asserts ok {
  if (!ok) throw new Error('잘못된 설정 링크')
}

/** encodeSettings 결과 → 설정. 값이 잘렸거나 형식이 다르면 오류 */
export async function decodeSettings(encoded: string): Promise<AppState> {
  const binary = atob(encoded.replaceAll('-', '+').replaceAll('_', '/'))
  const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0))
  const json = new TextDecoder().decode(await pipe(new Blob([bytes]), new DecompressionStream('deflate-raw')))
  const packed = JSON.parse(json) as Partial<Packed> | null
  check(packed?.v === VERSION && Array.isArray(packed.u) && Array.isArray(packed.c) && Array.isArray(packed.b))

  const users = packed.u.map((name): User => {
    check(typeof name === 'string')
    return { id: crypto.randomUUID(), name }
  })
  const ratios: Ratios = {}
  const characters = packed.c.map((item): Character => {
    check(Array.isArray(item))
    const [userIndex, name, job, byBoss] = item
    const user = users[userIndex]
    check(user !== undefined && typeof name === 'string' && typeof byBoss === 'object' && byBoss !== null)
    const id = crypto.randomUUID()
    ratios[id] = Object.fromEntries(Object.entries(byBoss).filter(([, ratio]) => isPositive(ratio)))
    return { id, userId: user.id, name, ...(job && typeof job === 'string' ? { job } : {}) }
  })
  const bosses = packed.b.map((item): StoredBoss => {
    check(Array.isArray(item))
    const [id, targetRatio, targetPlayers] = item
    check(typeof id === 'string' && isPositive(targetRatio))
    return { id, targetRatio, ...(Number.isInteger(targetPlayers) && targetPlayers > 0 ? { targetPlayers } : {}) }
  })
  check(new Set(bosses.map((b) => b.id)).size === bosses.length)
  return { users, characters, bosses, ratios }
}

/** 열면 이 설정을 불러오는 주소 */
export const settingsUrl = async (state: AppState) =>
  `${location.origin}${location.pathname}?${PARAM}=${await encodeSettings(state)}`

/** 현재 주소에서 설정 값만 뺀 주소 */
export function urlWithoutSettings(): URL {
  const url = new URL(location.href)
  url.searchParams.delete(PARAM)
  return url
}

/** 주소에 담긴 설정 값을 꺼내고 주소에서는 지움 (새로고침할 때 다시 불러와 수정한 내용을 덮어쓰지 않게) */
export function takeSettingsParam(): string | null {
  const encoded = new URL(location.href).searchParams.get(PARAM)
  if (encoded === null) return null
  history.replaceState(history.state, '', urlWithoutSettings())
  return encoded
}
