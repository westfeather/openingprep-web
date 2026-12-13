import { useTranslation } from 'react-i18next'
import { ADS_ENABLED } from '../config'

interface Props {
  /** "side" = 250×250 in the left column (200×200 on short screens), "box" = 300×250 in the right column (hidden on short screens). */
  variant: 'side' | 'box'
}

// Reserves a fixed space for an ad so the layout doesn't jump when ads load.
// When ADS_ENABLED is true, replace the placeholder with your ad network's snippet.
export default function AdSlot({ variant }: Props) {
  const { t } = useTranslation()
  return (
    <div className={`ad ad-${variant}`} data-ad-slot={variant}>
      {!ADS_ENABLED && <span>{t('ad')}</span>}
    </div>
  )
}
