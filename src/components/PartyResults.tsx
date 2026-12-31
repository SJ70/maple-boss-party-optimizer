import { useRef, type CSSProperties } from 'react'
import { jobImage } from '../jobs.ts'
import type { BossSplit, Character, PartySlot, User } from '../types.ts'
import { userColors } from '../userColors.ts'
import { BossCard } from './BossLabel.tsx'
import { ImageButtons } from './ImageButtons.tsx'

const percent = (n: number) => `${n.toFixed(2)}%`
const sum = (slots: PartySlot[]) => slots.reduce((total, s) => total + s.ratio, 0)

/** 직업 초상화 (없으면 캐릭터 이름 첫 글자 + 캐릭터 id 기반 고정 배경색), 원 안쪽 테두리 = 유저 색상 */
function Avatar({ character, userColor }: { character: Character; userColor: string | undefined }) {
  const image = jobImage(character.job)
  const hue = [...character.id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 0)
  // 초상화는 배경으로 깔아야 inset 테두리가 그 위에 그려짐
  const background = image ? `url("${image}") center / cover, #ffffff` : `hsl(${hue} 55% 55%)`
  const style = { background, '--user-color': userColor } as CSSProperties
  return (
    <span className="avatar" style={style} aria-hidden>
      {!image && <span>{character.name.trim().charAt(0) || '?'}</span>}
    </span>
  )
}

type PartyCardProps = {
  title: string
  slots: PartySlot[]
  colors: Map<string, string>
  className?: string
  /** 상단에 배율 합계를 보여줄지 (낙오 카드는 안 보여줌) */
  showTotal?: boolean
}

/** 상단 파티 배율 합계, 아래로 캐릭터별 아바타 · 캐릭터 이름 · 솔플배율 · 딜점유율(솔플배율 / 합계) */
function PartyCard({ title, slots, colors, className = '', showTotal = true }: PartyCardProps) {
  const total = sum(slots)
  return (
    <div className={`result-card party ${className}`}>
      <div className="party-head">
        <span className="result-label">{title}</span>
        {showTotal && <span className="result-value">{percent(total)}</span>}
      </div>
      <ul className="party-members">
        {slots.map((s) => (
          <li key={s.character.id}>
            <Avatar character={s.character} userColor={colors.get(s.character.userId)} />
            <strong className="result-name">{s.character.name}</strong>
            <dl>
              <dt className="result-label">솔플배율</dt>
              <dd className="result-value">{percent(s.ratio)}</dd>
              <dt className="result-label">딜점유율</dt>
              <dd className="result-value">{percent(total > 0 ? (s.ratio / total) * 100 : 0)}</dd>
            </dl>
          </li>
        ))}
      </ul>
    </div>
  )
}

/** 행 = 보스, 보스 카드 오른쪽으로 해당 보스의 파티 카드들 */
export function PartyResults({ splits, users }: { splits: BossSplit[]; users: User[] }) {
  const section = useRef<HTMLElement>(null)
  const colors = userColors(users)

  return (
    <section ref={section} className="card">
      <div className="card-head">
        <h2>최적 파티 조합</h2>
        {splits.length > 0 && <ImageButtons target={section} />}
      </div>
      {splits.length === 0 ? (
        <p className="muted">보스 · 파티 배율 설정을 해주세요.</p>
      ) : (
        <div className="results">
          {splits.map(({ boss, parties, unassigned, optimal }) => (
            <div key={boss.id} className="result-row">
              <BossCard
                boss={boss}
                players={<span className="result-value">{boss.targetPlayers}명</span>}
                target={<span className="result-value">{Number(boss.targetRatio.toFixed(2))}%</span>}
              />
              <div className="result-parties">
                {parties.length === 0 && unassigned.length === 0 && (
                  <div className="result-card result-empty muted">참여 인원 없음</div>
                )}
                {!optimal && (
                  <div className="result-card result-empty muted" role="status">
                    임시 조합 · 최적 조합 계산 중…
                  </div>
                )}
                {parties.map((party, i) => (
                  <PartyCard key={i} title="파티배율" slots={party.slots} colors={colors} />
                ))}
                {unassigned.length > 0 && <PartyCard title="낙오" slots={unassigned} colors={colors} className="unassigned" showTotal={false} />}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
