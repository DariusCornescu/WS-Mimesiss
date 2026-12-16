import { newBlockId, type ProjectBlock, type ProjectTemplateId } from './project-blocks'

/**
 * A filled example for every template, shown in the admin before an editor
 * picks one and usable as a starting point. Names and numbers are invented;
 * photos come from the site's own archive.
 */
export type TemplateExample = {
  title: string
  summary: string
  coverImage: string
  blocks: () => ProjectBlock[]
}

const W = '/project-stories/originals/workshops/'
const T = '/project-stories/originals/tent/'
const C = '/project-stories/originals/conference/'
const B = '/project-stories/originals/ball/'

type Draft = ProjectBlock extends infer Block ? Block extends ProjectBlock ? Omit<Block, 'id'> : never : never
const withIds = (blocks: Draft[]): ProjectBlock[] => blocks.map(block => ({ ...block, id: newBlockId(block.type) }) as ProjectBlock)

export const templateExamples: Record<ProjectTemplateId, TemplateExample> = {
  'ticketed-event': {
    title: 'Workshop de suturi',
    summary: 'Două zile de practică pe simulatoare, cu rezidenți de chirurgie, pentru studenții care vor să lucreze sigur cu acul și pensa.',
    coverImage: W + 'img-6481-heic-0490462.webp',
    blocks: () => withIds([
      { type: 'facts', title: 'Pe scurt', items: [{ label: 'Când', value: '20–21 februarie 2027' }, { label: 'Unde', value: 'Centrul de simulare, Spitalul Militar Central' }, { label: 'Pentru cine', value: 'Studenți din anii II–VI' }, { label: 'Preț', value: '120 RON, materiale incluse' }] },
      { type: 'text', title: 'Despre workshop', body: 'Învățăm pas cu pas suturile folosite cel mai des în gardă: punctul simplu, suturile continue și nodurile chirurgicale.\n\nFiecare participant lucrează la propriul simulator, cu un instructor la fiecare patru studenți.' },
      { type: 'highlights', title: 'Ce te așteaptă', items: [{ title: 'Practică, nu teorie', body: 'Peste 80% din timp lucrezi cu mâinile tale.' }, { title: 'Instructori rezidenți', body: 'Chirurgi tineri care țin minte cum e să înveți.' }, { title: 'Diplomă de participare', body: 'Primești certificatul la finalul celei de-a doua zile.' }] },
      { type: 'schedule', title: 'Program', days: [
        { label: 'Sâmbătă, 20 februarie', rows: [{ time: '09:30', title: 'Primire și materiale', note: '' }, { time: '10:00', title: 'Instrumentar și noduri', note: 'Demonstrație' }, { time: '13:30', title: 'Sutura cu puncte separate', note: 'Lucru pe simulator' }] },
        { label: 'Duminică, 21 februarie', rows: [{ time: '10:00', title: 'Suturi continue', note: '' }, { time: '12:00', title: 'Cazuri din gardă', note: 'Discuție' }, { time: '14:00', title: 'Evaluare și diplome', note: '' }] },
      ] },
      { type: 'people', title: 'Instructori', people: [{ name: 'Andrei Ionescu', role: 'Rezident chirurgie generală', image: '' }, { name: 'Ioana Marin', role: 'Rezident chirurgie plastică', image: '' }] },
      { type: 'cta', title: 'Rezervă-ți locul', body: 'Sunt 24 de locuri. Biletul apare în contul tău, cu cod QR la intrare.', label: 'Cumpără bilet', href: '/payment' },
      { type: 'faq', title: 'Întrebări frecvente', items: [{ question: 'Am nevoie de experiență?', answer: 'Nu. Pornim de la cum ții instrumentele.' }, { question: 'Ce trebuie să aduc?', answer: 'Doar halatul. Restul îl asigurăm noi.' }] },
    ]),
  },
  recurring: {
    title: 'Campania de donare de sânge',
    summary: 'De două ori pe an aducem colegii la Centrul de Transfuzie. O dimineață, o pungă de sânge, trei vieți.',
    coverImage: T + 'photo-2026-10-10-10-44-29-3-jpg-20a4e92.webp',
    blocks: () => withIds([
      { type: 'text', title: 'Despre campanie', body: 'Campania a pornit cu 30 de donatori. Anul trecut am fost peste 200.\n\nNe ocupăm de programări, transport și micul dejun de după donare.' },
      { type: 'highlights', title: 'De ce contează', items: [{ title: '3 vieți', body: 'Atât poate salva o singură donare.' }, { title: '200+ donatori', body: 'La ultima ediție, din toți anii de studiu.' }, { title: '40 de minute', body: 'Cât durează totul, de la formular la gustare.' }] },
      { type: 'gallery', title: 'Din edițiile trecute', albumId: '', photos: [{ url: T + 'photo-2026-10-10-10-44-28-2-jpg-0433dbb.webp', alt: 'Voluntari ASMM la cort' }, { url: T + 'photo-2026-10-10-10-44-30-8-jpg-4804ad2.webp', alt: 'Echipa campaniei' }, { url: T + 'photo-2026-10-10-10-44-31-7-jpg-26254a9.webp', alt: 'Participanți în așteptare' }] },
      { type: 'people', title: 'Echipa', people: [{ name: 'Elena Dumitru', role: 'Coordonator campanie', image: '' }, { name: 'Radu Popa', role: 'Logistică', image: '' }] },
      { type: 'cta', title: 'Vrei să te implici?', body: 'Avem nevoie de voluntari pentru programări și pentru ziua campaniei.', label: 'Scrie-ne', href: '/despre#implica-te' },
    ]),
  },
  announcement: {
    title: 'Căutăm voluntari pentru 2027',
    summary: 'Se deschid înscrierile în departamentele ASMM. Ai timp până pe 31 ianuarie.',
    coverImage: C + 'img-0453-jpg-869e94e.webp',
    blocks: () => withIds([
      { type: 'text', title: '', body: 'Căutăm colegi pentru evenimente, comunicare și parteneriate. Nu contează anul de studiu, contează să ai câteva ore pe săptămână.\n\nDupă înscriere te sunăm pentru o discuție scurtă, de 15 minute.' },
      { type: 'cta', title: 'Înscrie-te până pe 31 ianuarie', body: '', label: 'Completează formularul', href: '/despre#implica-te' },
    ]),
  },
  'event-recap': {
    title: 'Balul Bobocilor 2026, pe scurt',
    summary: 'O seară, peste 400 de colegi și o sală care n-a stat goală până la 3 dimineața. Iată cum a fost.',
    coverImage: B + 'img-8401-a4dda6c.webp',
    blocks: () => withIds([
      { type: 'facts', title: 'În cifre', items: [{ label: 'Participanți', value: '420' }, { label: 'Perechi în concurs', value: '12' }, { label: 'Voluntari', value: '35' }, { label: 'Ore de pregătire', value: 'peste 300' }] },
      { type: 'text', title: 'Cum a fost', body: 'Am început cu defilarea bobocilor și am încheiat cu desemnarea Miss și Mister Boboc. Între ele: momente artistice, o tombolă și mult dans.\n\nMulțumim tuturor celor care au venit și celor care au muncit din spate ca seara să iasă așa.' },
      { type: 'highlights', title: 'Momentele ediției', items: [{ title: 'Defilarea', body: 'Douăsprezece perechi, coregrafii pregătite timp de o lună.' }, { title: 'Tombola', body: 'Premii de la partenerii noștri, câștigate până la ultimul bilet.' }, { title: 'Finalul', body: 'Câștigătorii, anunțați după miezul nopții.' }] },
      { type: 'gallery', title: 'Galerie', albumId: '', photos: [{ url: B + 'img-7595-299b197.webp', alt: 'Sala de bal la începutul serii' }, { url: B + 'img-8234-b564a7e.webp', alt: 'Perechi pe scenă' }, { url: B + 'img-8563-da50c9a.webp', alt: 'Moment artistic' }, { url: B + 'img-8957-c38c6fd.webp', alt: 'Public aplaudând' }, { url: B + 'img-9112-355bf49.webp', alt: 'Anunțarea câștigătorilor' }] },
      { type: 'people', title: 'Mulțumim', people: [{ name: 'Daria Constantin', role: 'Coordonator eveniment', image: '' }, { name: 'Vlad Neagu', role: 'Coregrafie', image: '' }, { name: 'Sara Ilie', role: 'Parteneriate', image: '' }] },
      { type: 'partners', title: 'Alături de noi' },
      { type: 'cta', title: 'Ne vedem la ediția următoare', body: '', label: 'Toate proiectele', href: '/proiecte' },
    ]),
  },
  'member-story': {
    title: 'De la boboc la coordonator: povestea Ioanei',
    summary: 'A venit la primul workshop „doar să vadă cum e”. Trei ani mai târziu coordonează echipa de simulare.',
    coverImage: W + '4db1e4c6-dbf7-4d16-bcd8-cdbfa1854fd5-jpeg-5691f44.webp',
    blocks: () => withIds([
      { type: 'people', title: '', people: [{ name: 'Ioana Marin', role: 'Anul V · Coordonator simulare', image: '' }] },
      { type: 'text', title: 'Cum a început', body: '„În anul I nu știam pe nimeni. Un coleg m-a tras la un workshop de resuscitare și am rămas la cafeaua de după cu echipa.”\n\nDin anul II a ajutat la organizare, iar din anul IV conduce atelierele de simulare ale asociației.' },
      { type: 'faq', title: 'Pe scurt, în întrebări', items: [{ question: 'Ce ți-a plăcut cel mai mult?', answer: 'Momentul în care un boboc reușește prima intubație pe manechin și se uită la tine surprins.' }, { question: 'Cât timp îți ia?', answer: 'Cam cinci ore pe săptămână. În săptămâna congresului, mult mai mult.' }, { question: 'Ce ai învățat în afară de medicină?', answer: 'Să cer ajutor și să împart sarcinile.' }] },
      { type: 'text', title: 'Ce le-ar spune colegilor', body: '„Nu aștepta să te simți pregătit. Vino la o ședință, ascultă și alege ce ți se potrivește.”' },
      { type: 'cta', title: 'Vrei să fii următoarea poveste?', body: '', label: 'Implică-te', href: '/despre#implica-te' },
    ]),
  },
  'open-call': {
    title: 'Concursul de cazuri clinice 2027',
    summary: 'Trimite un caz clinic interesant din stagiu. Cele mai bune cinci sunt prezentate la MIMESISS.',
    coverImage: C + 'img-1017-jpg-0f65531.webp',
    blocks: () => withIds([
      { type: 'facts', title: 'Pe scurt', items: [{ label: 'Termen', value: '15 martie 2027' }, { label: 'Cine poate participa', value: 'Studenți la Medicină, individual sau în echipe de cel mult trei' }, { label: 'Ce primești', value: 'Prezentare la congres și diplome' }] },
      { type: 'text', title: 'Despre', body: 'Căutăm cazuri văzute în stagiu care ți-au schimbat felul în care gândești un diagnostic. Nu trebuie să fie rare, trebuie să fie bine spuse.' },
      { type: 'highlights', title: 'Cum participi', items: [{ title: 'Scrie cazul', body: 'Cel mult 500 de cuvinte, fără date care să identifice pacientul.' }, { title: 'Trimite-l', body: 'Prin formular, până pe 15 martie, ora 23:59.' }, { title: 'Prezintă-l', body: 'Cei selectați află până pe 1 aprilie și au 7 minute pe scenă.' }] },
      { type: 'faq', title: 'Întrebări frecvente', items: [{ question: 'Pot trimite mai multe cazuri?', answer: 'Da, cel mult două, pe formulare separate.' }, { question: 'Cine jurizează?', answer: 'Trei medici din comitetul științific al congresului.' }] },
      { type: 'cta', title: 'Înscrie-te', body: 'Formularul se închide pe 15 martie.', label: 'Trimite cazul', href: '/contact' },
    ]),
  },
}
