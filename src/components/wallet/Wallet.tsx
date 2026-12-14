import PassCard from './PassCard'
import WalletCarousel from './WalletCarousel'
import type { WalletPass } from '@/lib/wallet'

/**
 * The pass stack: one full-width card, or a swipeable carousel when there is
 * more than one. Callers pass live passes only (see orderPasses).
 */
export default function Wallet({ passes, label = 'Biletele tale' }: { passes: WalletPass[]; label?: string }) {
  if (passes.length === 0) return null
  if (passes.length === 1) {
    return (
      <div className="max-w-[26rem]">
        <PassCard pass={passes[0]} />
      </div>
    )
  }
  return (
    <WalletCarousel label={label} itemNoun="Bilet">
      {passes.map(pass => <PassCard key={pass.id} pass={pass} />)}
    </WalletCarousel>
  )
}
