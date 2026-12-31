import { settingsUrl } from '../settingsLink.ts'
import type { AppState } from '../types.ts'
import { ToastButton } from './ToastButton.tsx'

const MESSAGES = { working: 'URL을 복사하는 중…', done: 'URL을 복사했습니다.', failed: 'URL을 복사하지 못했습니다.' }

/** Safari는 클릭 직후에만 복사를 허용하므로, 주소 완성을 기다리지 않고 Promise째로 넘김 */
const copyLink = (state: AppState) => {
  const text = settingsUrl(state).then((url) => new Blob([url], { type: 'text/plain' }))
  return navigator.clipboard.write([new ClipboardItem({ 'text/plain': text })])
}

/** 유저 · 캐릭터 · 보스 · 배율 전체를 담은 주소를 복사. 주소를 열면 App이 불러옴 */
export function CopyLinkButton({ state }: { state: AppState }) {
  return <ToastButton label="URL 복사" messages={MESSAGES} action={() => copyLink(state)} />
}
