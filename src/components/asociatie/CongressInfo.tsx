import HeaderContent from '@/components/ui/HeaderContent'
import Link from 'next/link'
import { FaUserGraduate, FaFileAlt, FaCreditCard, FaInfoCircle } from 'react-icons/fa'
import { RiContractFill } from 'react-icons/ri'

type TicketSummary = { price: number }

/** Free tickets show "Gratuit" instead of a bare 0; a missing ticket shows nothing. */
function TicketPrice({ ticket, className, caption, captionClassName }: { ticket?: TicketSummary; className: string; caption: string; captionClassName: string }) {
  if (!ticket) return null
  return (
    <div className="text-center">
      <div className={className}>{ticket.price > 0 ? `${ticket.price} RON` : 'Gratuit'}</div>
      <p className={captionClassName}>{caption}</p>
    </div>
  )
}

/**
 * `salesOpen` is true only while a congress edition is active and payments are on;
 * a buy button then appears only for the participation type whose ticket is enabled.
 * Outside an edition the page is the archive of the last one.
 */
export default function CongressInfo({ salesOpen, editionTitle, activeTicket, passiveTicket }: { salesOpen: boolean; editionTitle?: string; activeTicket?: TicketSummary; passiveTicket?: TicketSummary }) {
  const canBuyPassive = salesOpen && Boolean(passiveTicket)
  const canBuyActive = salesOpen && Boolean(activeTicket)
  const canBuy = canBuyPassive || canBuyActive
  return (
    <>
      <HeaderContent kicker="Congres · Informații" title={editionTitle ? `Informații ${editionTitle}` : 'Informații MIMESISS'} />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
        {!editionTitle && <p className="archive-note">Arhivă · Informațiile de pe această pagină se referă la ediția MIMESISS 2025.</p>}
        {/* Registration Process */}
        <div className="mb-16">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-8 text-center">
            Cum să te înregistrezi
          </h2>

          <div className="mimesiss-info-grid gap-4 sm:gap-8">
            {/* Step 1 */}
            <div className="mimesiss-info-card mimesiss-border-step-1">
              <div className="text-center">
                <div className="mimesiss-info-icon">
                  <FaUserGraduate className="text-accent text-2xl" />
                </div>
                <h3 className="text-lg font-semibold text-white mb-3">1. Creează-ți un cont</h3>
                <p className="mimesiss-text-secondary text-sm">
                  Apasă pe butonul &bdquo;Creează cont&rdquo; din meniu și completează formularul cu datele tale.
                  Vei primi un e-mail de confirmare pe care trebuie să-l accesezi pentru a activa contul.
                </p>
              </div>
            </div>

            {/* Step 2 */}
            <div className="mimesiss-info-card mimesiss-border-step-2">
              <div className="text-center">
                <div className="mimesiss-info-icon">
                  <FaInfoCircle className="text-secondary text-2xl" />
                </div>
                <h3 className="text-lg font-semibold text-white mb-3">2. Alege tipul de participant</h3>
                <p className="mimesiss-text-secondary text-sm">
                  Selectează dacă dorești să fii participant activ (cu prezentare) sau pasiv
                  (doar participare la evenimente). Fiecare variantă are taxe diferite.
                </p>
              </div>
            </div>

            {/* Step 3 */}
            <div className="mimesiss-info-card mimesiss-border-step-3">
              <div className="text-center">
                <div className="mimesiss-info-icon">
                  <FaFileAlt className="text-accent text-2xl" />
                </div>
                <h3 className="text-lg font-semibold text-white mb-3">3. Trimite abstractul</h3>
                <p className="mimesiss-text-secondary text-sm">
                  Doar pentru participanții activi. Încarcă abstractul conform ghidului de redactare
                  disponibil în secțiunea de informații.
                </p>
                <Link href="/congres/ghid" className="text-accent hover:underline">Vezi ghidul de redactare</Link>
              </div>
            </div>

            {/* Step 4 */}
            <div className="mimesiss-info-card mimesiss-border-step-4">
              <div className="text-center">
                <div className="mimesiss-info-icon">
                  <RiContractFill className="text-secondary text-2xl" />
                </div>
                <h3 className="text-lg font-semibold text-white mb-3">4. Completează formularul GDPR</h3>
                <p className="mimesiss-text-secondary text-sm">
                  Descarcă și completează formularul <Link href="/docs/gdpr.pdf" className="text-accent hover:underline">GDPR</Link>, apoi trimite-l la <Link href="mailto:office.asmm@gmail.com" className="text-accent hover:underline">office.asmm@gmail.com</Link>. Înscrierea se validează după primirea formularului și confirmarea plății din platformă.
                </p>
              </div>
            </div>

            {/* Step 5 */}
            <div className="mimesiss-info-card mimesiss-border-step-4">
              <div className="text-center">
                <div className="mimesiss-info-icon">
                  <FaCreditCard className="text-accent text-2xl" />
                </div>
                <h3 className="text-lg font-semibold text-white mb-3">5. Achită taxa</h3>
                <p className="mimesiss-text-secondary text-sm">
                  Plătește taxa de înscriere direct din contul tău, prin platforma Stripe.
                  Nu trebuie să trimiți dovada plății: biletul apare în cont după confirmare.
                </p>
              </div>
            </div>
          </div>
        </div>

        {/* Participation Types */}
        <div className="mb-16">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-8 text-center">
            Tipuri de Participare
          </h2>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
            {/* Passive Participants */}
            <div className="bg-card/80 rounded-lg shadow-lg p-5 sm:p-8 border border-border/30">
              <div className="text-center mb-6">
                <div className="bg-card/60 rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-4 border border-border/40">
                  <FaUserGraduate className="text-secondary text-3xl" />
                </div>
                <h3 className="text-2xl font-bold text-white">Participanți Pasivi</h3>
              </div>

              <div className="space-y-4">
                <p className="text-gray-300">
                  Iau parte la conferințe, workshopuri și evenimentele din program, fără a prezenta lucrări.
                </p>

                <div className="bg-card/50 rounded-lg p-4 border border-border/20">
                  <h4 className="font-semibold text-white mb-2">Beneficii incluse:</h4>
                  <ul className="text-sm text-gray-300 space-y-1 list-disc list-inside">
                    <li>Acces la toate conferințele</li>
                    <li>Participare la workshopuri</li>
                    <li>Materiale de curs</li>
                    <li>Certificat de participare</li>
                    <li>Coffee break și masa de prânz</li>
                  </ul>
                </div>

                <TicketPrice ticket={passiveTicket} className="text-3xl font-bold text-secondary mb-2" caption="Taxa de participare" captionClassName="text-gray-400" />
                {canBuyPassive && (
                  <Link href="/payment" className="mimesiss-btn-primary items-center">
                    Cumpără bilet
                  </Link>
                )}
              </div>
            </div>

            {/* Active Participants */}
            <div className="bg-card/80 rounded-lg shadow-lg p-5 sm:p-8 border-2 border-primary relative">
              <div className="absolute -top-4 left-1/2 transform -translate-x-1/2">
                <span className="bg-primary text-primary-foreground px-4 py-2 rounded-full text-sm font-semibold">
                  Recomandat
                </span>
              </div>

              <div className="text-center mb-6">
                <div className="bg-card rounded-full w-20 h-20 flex items-center justify-center mx-auto mb-4 border border-border">
                  <FaFileAlt className="text-accent text-3xl" />
                </div>
                <h3 className="text-2xl font-bold text-white">Participanți Activi</h3>
              </div>

              <div className="space-y-4">
                <p className="text-gray-300">
                  Prezintă o <Link href="/congres/ghid" className="text-accent hover:underline">lucrare științifică</Link> în una dintre secțiunile disponibile.
                </p>

                <div className="bg-card/50 rounded-lg p-4 border border-border/30">
                  <h4 className="font-semibold text-white mb-2">Secțiuni disponibile:</h4>
                  <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                    <li><strong>Medical</strong> - Lucrări de medicină generală</li>
                    <li><strong>Medico-militar</strong> - Medicină militară specifică</li>
                    <li><strong>E-poster</strong> - Prezentări în format digital</li>
                  </ul>
                </div>

                <div className="bg-card/50 rounded-lg p-4 border border-border/30">
                  <h4 className="font-semibold text-white mb-2">Beneficii suplimentare:</h4>
                  <ul className="text-sm text-muted-foreground space-y-1 list-disc list-inside">
                    <li>Toate beneficiile participanților pasivi</li>
                    <li>Prezentare lucrare științifică</li>
                    <li>Feedback de la experți</li>
                    <li>Șanse de câștigare a premiilor</li>
                    <li>Networking cu specialiști</li>
                  </ul>
                </div>

                <TicketPrice ticket={activeTicket} className="text-3xl font-bold text-accent mb-2" caption="Taxa comună pentru toate secțiunile" captionClassName="text-muted-foreground" />

                {canBuyActive && (
                  <Link href="/payment" className="mimesiss-btn-primary items-center">
                    Cumpără bilet
                  </Link>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Eligibility */}
        <div className="bg-card/50 rounded-lg p-5 sm:p-8 mb-16 border border-border">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6 text-center">
            Cine poate participa?
          </h2>
          <div className="max-w-3xl mx-auto">
            <p className="text-lg text-gray-300 mb-4">
              Congresul este deschis tuturor studenților la medicină, atât militari, cât și civili,
              care doresc să se implice activ în mediul științific și academic.
            </p>
            <div className="bg-card/80 pt-4 border-t border-primary">
              <h3 className="text-xl font-semibold text-white mb-3">Cerințe de participare:</h3>
              <ul className="text-gray-300 space-y-2 list-disc list-inside">
                <li>Student la medicină (an pregătitor - anul VI)</li>
                <li>Cont valid pe platforma MIMESISS</li>
                <li>Taxa de participare achitată</li>
                <li>Pentru participanți activi: abstract conform cerințelor</li>
              </ul>
            </div>
          </div>
        </div>

        {/* CTA Section */}
        <div className="text-center">
          <h2 className="text-2xl sm:text-3xl font-bold text-white mb-6">
            {canBuy ? 'Gata să te înregistrezi?' : 'Urmărește următoarea ediție'}
          </h2>
          <p className="text-lg sm:text-xl text-gray-300 mb-8">
            {canBuy
              ? 'Alătură-te celei mai importante conferințe medico-militare pentru studenți!'
              : 'Înscrierile pentru următoarea ediție vor fi anunțate pe site.'}
          </p>
          <div className="space-y-4 sm:space-y-0 sm:space-x-4 sm:flex sm:justify-center">
            {canBuy && (
              <Link
                href="/payment"
                className="mimesiss-btn-primary inline-flex items-center"
              >
                Cumpără bilet
              </Link>
            )}
            <Link
              href="/congres/program"
              className="mimesiss-btn-secondary inline-flex items-center"
            >
              Vezi programul
            </Link>
          </div>
        </div>
      </div>
    </>
  )
}
