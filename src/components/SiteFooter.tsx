import { useRef } from 'react'

/** 화면 맨 아래의 이미지 출처와 "개인정보처리방침" 버튼 · 모달. 모달 내용은 Google Analytics 약관이 요구하는 고지 */
export function SiteFooter() {
  const dialog = useRef<HTMLDialogElement>(null)

  return (
    <footer className="site-footer">
      Fan-made · MapleStory © NEXON ·{' '}
      <button type="button" className="privacy-link" onClick={() => dialog.current?.showModal()}>
        개인정보처리방침
      </button>
      <dialog ref={dialog} className="modal" aria-labelledby="privacy-modal-title">
        <div className="modal-head">
          <h2 id="privacy-modal-title">개인정보처리방침</h2>
          <button className="ghost" onClick={() => dialog.current?.close()} aria-label="닫기">
            ✕
          </button>
        </div>
        <p className="privacy-body">
          방문 통계를 위해 Google Analytics와 쿠키를 사용합니다.
          <a href="https://policies.google.com/technologies/partner-sites?hl=ko" target="_blank" rel="noreferrer">
            Google의 데이터 사용 방식
          </a>
        </p>
      </dialog>
    </footer>
  )
}
