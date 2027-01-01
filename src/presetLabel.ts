/** 번호를 읽었을 때(일 · 이 · 삼 … 십) 끝소리에 따라 달라지는 조사. 마지막 자리 숫자로 정해짐 */
const endsWith = (number: number, digits: string) => digits.includes(String(number % 10))

/** '프리셋 1'을 / '프리셋 2'를 */
export const presetEul = (number: number) => `'프리셋 ${number}'${endsWith(number, '013678') ? '을' : '를'}`

/** '프리셋 1'로 / '프리셋 3'으로. ㄹ 받침(일 · 칠 · 팔)은 "로" */
export const presetRo = (number: number) => `'프리셋 ${number}'${endsWith(number, '036') ? '으로' : '로'}`
