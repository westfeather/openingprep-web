import { useTranslation } from 'react-i18next'
import { ADS_ENABLED } from '../config'

interface Props {
  /** "side" = 250×250 in the left column (200×200 on short screens), "box" = 300×250 in the right column (hidden on short screens). */
  variant: 'side' | 'box'
}

// Reserves a fixed space for an ad so the layout doesn't jump when ads load.
// Shows nothing at all while ADS_ENABLED is false; once it's true, put your ad network's snippet in here.
export default function AdSlot({ variant }: Props) {
  const { t } = useTranslation()
  if (!ADS_ENABLED) return null
  return (
    <div className={`ad ad-${variant}`} data-ad-slot={variant}>
      <span className="ad-label">{t('ad')}</span>
    </div>
  )
}
