import assert from 'node:assert/strict'
import { test } from 'node:test'
import { presetEul, presetRo } from './presetLabel.ts'

const josa = (label: (number: number) => string) =>
  Array.from({ length: 11 }, (_, i) => label(i + 1).split("'").at(-1)).join(' ')

test('번호를 읽은 끝소리에 맞춰 조사를 붙임 (1 ~ 11)', () => {
  assert.equal(presetEul(1), "'프리셋 1'을")
  assert.equal(presetRo(3), "'프리셋 3'으로")
  assert.equal(josa(presetEul), '을 를 을 를 를 을 을 을 를 을 을')
  assert.equal(josa(presetRo), '로 로 으로 로 로 으로 로 로 로 으로 로')
})
