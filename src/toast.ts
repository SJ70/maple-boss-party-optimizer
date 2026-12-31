/** working은 다른 알림으로 바뀌거나 hideToast할 때까지 떠 있고, 나머지는 잠시 뒤 사라짐 */
type ToastKind = 'working' | 'done' | 'failed'

export type Toast = { id: number; message: string; kind: ToastKind }

let current: Toast | null = null
let nextId = 0
const listeners = new Set<() => void>()

function update(toast: Toast | null) {
  current = toast
  listeners.forEach((listener) => listener())
}

/** 화면 아래에 알림을 띄우고 id를 돌려줌. 떠 있던 알림은 새 알림으로 바뀜 */
export function showToast(message: string, kind: ToastKind) {
  const id = nextId++
  update({ id, message, kind })
  return id
}

/** 그사이 다른 알림으로 바뀌었으면 그대로 둠 */
export function hideToast(id: number) {
  if (current?.id === id) update(null)
}

export const getToast = () => current

export function subscribeToast(listener: () => void) {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}
