type Props = {
  title: string
  detail?: string
  tone?: 'kick' | 'keep' | 'bat' | 'pitch' | 'neutral'
}

/** Huge on-screen role callout so players know who they are. */
export function RoleBanner({ title, detail, tone = 'neutral' }: Props) {
  return (
    <div className={`role-banner role-banner--${tone}`} role="status">
      <p className="role-banner-kicker">You are</p>
      <h2>{title}</h2>
      {detail && <p className="role-banner-detail">{detail}</p>}
    </div>
  )
}
