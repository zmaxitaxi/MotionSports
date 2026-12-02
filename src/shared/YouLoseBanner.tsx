type Props = {
  title?: string
  detail?: string
  onAgain?: () => void
  onBack?: () => void
}

/** Big in-game YOU LOSE title — sits on the same stage, not a new screen. */
export function YouLoseBanner({
  title = 'YOU LOSE',
  detail,
  onAgain,
  onBack,
}: Props) {
  return (
    <div className="you-lose-banner" role="status" aria-live="assertive">
      <p className="you-lose-title">{title}</p>
      {detail && <p className="you-lose-detail">{detail}</p>}
      <div className="wii-actions you-lose-actions">
        {onAgain && (
          <button type="button" className="wii-btn wii-btn-go" onClick={onAgain}>
            Try again
          </button>
        )}
        {onBack && (
          <button type="button" className="wii-btn wii-btn-ghost" onClick={onBack}>
            ← Plaza
          </button>
        )}
      </div>
    </div>
  )
}
