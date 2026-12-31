import assert from 'node:assert/strict'
import { describe, test } from 'node:test'
import { decodeSettings, encodeSettings } from './settingsLink.ts'
import type { AppState } from './types.ts'

const STATE: AppState = {
  users: [{ id: 'u1', name: '유저 1' }, { id: 'u2', name: '유저 2' }],
  characters: [
    { id: 'c1', userId: 'u2', name: '본캐', job: '비숍' },
    { id: 'c2', userId: 'u1', name: '부캐' },
  ],
  bosses: [{ id: 'lucid-hard', targetRatio: 110, targetPlayers: 2 }, { id: 'will-hard', targetRatio: 100 }],
  // 선택 해제한 보스의 배율도 유지
  ratios: { c1: { 'lucid-hard': 52.25, 'lotus-hard': 30 }, c2: {} },
}

describe('설정 링크', () => {
  test('id만 새로 만들고 나머지는 그대로 불러온다', async () => {
    const encoded = await encodeSettings(STATE)
    assert.match(encoded, /^[\w-]+$/)
    const { users, characters, bosses, ratios } = await decodeSettings(encoded)
    const [u1, u2] = users.map((u) => u.id)
    const [c1, c2] = characters.map((c) => c.id)
    assert.deepEqual(users.map((u) => u.name), ['유저 1', '유저 2'])
    assert.deepEqual(characters, [
      { id: c1, userId: u2, name: '본캐', job: '비숍' },
      { id: c2, userId: u1, name: '부캐' },
    ])
    assert.deepEqual(bosses, STATE.bosses)
    assert.deepEqual(ratios, { [c1]: STATE.ratios.c1, [c2]: {} })
  })

  test('잘리거나 잘못된 값은 오류', async () => {
    const encoded = await encodeSettings(STATE)
    for (const value of ['', 'abc', '한글', encoded.slice(0, -10)]) await assert.rejects(decodeSettings(value))
  })

  test('캐릭터 24개 · 보스 12개도 주소가 서버 한도(보통 8000자)보다 충분히 짧다', async () => {
    const users = Array.from({ length: 6 }, (_, i) => ({ id: `u${i}`, name: `유저이름${i}` }))
    const characters = Array.from({ length: 24 }, (_, i) => ({ id: `c${i}`, userId: `u${i % 6}`, name: `캐릭터이름${i}`, job: '비숍' }))
    const bosses = Array.from({ length: 12 }, (_, i) => ({ id: `some-boss-${i}-hard`, targetRatio: 100 }))
    const ratios = Object.fromEntries(
      characters.map((c, i) => [c.id, Object.fromEntries(bosses.map((b, j) => [b.id, ((i * 7919 + j * 104729) % 15000) / 100 + 1]))]),
    )
    const { length } = await encodeSettings({ users, characters, bosses, ratios })
    assert.ok(length < 4000, `${length}자`)
  })
})
