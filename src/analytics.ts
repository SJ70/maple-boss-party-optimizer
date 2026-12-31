import { urlWithoutSettings } from './settingsLink.ts'

/** GA4 측정 ID (G-XXXXXXXXXX). 페이지에 공개되는 값이라 비밀이 아님 */
const MEASUREMENT_ID = 'G-ETXGZXVBX9'

declare global {
  interface Window {
    dataLayer?: unknown[]
  }
}

/** Google Analytics 시작. 배포 빌드에서만 동작 */
export function initAnalytics() {
  if (!import.meta.env.PROD) return

  const dataLayer = (window.dataLayer ??= [])
  // gtag.js는 배열이 아닌 arguments 객체만 명령으로 인식함
  const gtag: (...args: unknown[]) => void = function () {
    dataLayer.push(arguments)
  }
  gtag('js', new Date())
  // 공유 링크에는 유저 · 캐릭터 이름이 담겨 있으므로 설정 값을 뺀 주소만 보냄
  gtag('config', MEASUREMENT_ID, { page_location: urlWithoutSettings().href })

  const script = document.createElement('script')
  script.async = true
  script.src = `https://www.googletagmanager.com/gtag/js?id=${MEASUREMENT_ID}`
  document.head.append(script)
}
