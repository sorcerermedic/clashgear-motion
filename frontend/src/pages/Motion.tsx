import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom'
import { AnimatePresence, MotionConfig, motion } from 'framer-motion'
import { ArrowDown, ArrowRight, Brush, Check, ChevronDown, Palette, Clapperboard, Copy, Download, Film, KeyRound, Loader, Lock, Play, ScanEye, Share2, Wand2, Upload, X, Video, Sparkles, Cpu, NotebookPen } from 'lucide-react'
import { LiquidMultimodalInput } from '@/components/ui/liquid-multimodal-input'
import { SegmentedControl } from '@/components/ui/segmented-control'
import { ProgressStepper, type Step } from '@/components/ui/progress-stepper'
import { Message, MessageBody, MessageContent, MessageTyping } from '@/components/ui/message-thread'
import { VideoPlayer, VideoPlayerControls, VideoPlayerFullscreen, VideoPlayerPlay, VideoPlayerSeek, VideoPlayerTime, VideoPlayerVideo, VideoPlayerVolume } from '@/components/ui/video-player'
import { BorderBeam } from '@/components/ui/border-beam'
import { AiAvatar } from '@/components/ui/ai-avatar'
import { InfiniteSlider } from '@/components/ui/infinite-slider'
import { VerticalTabs } from '@/components/ui/vertical-tabs'
import AnimatedGradient from '@/components/ui/animated-gradient'
import { MotionNav } from '@/components/host/MotionNav'
import { MotionChatDemo } from '@/components/motion/MotionChatDemo'
import { motionApi, type MotionAspect, type MotionInfo, type MotionJob, type MotionLog } from '@/lib/motionApi'
import { authApi } from '@/lib/authApi'
import { ApiError } from '@/lib/api'
import { cn } from '@/lib/utils'

// Motion: describe a video, an AI motion designer writes it as code under the Higgsfield motion rules, our
// sandbox renders it. Higgsfield lime on near-black; every block on the page is a 21st.dev component.
const LIME = '#D1FE17'
const EXAMPLE = {
  prompt: 'Motion için bu referanstaki gibi bir lansman videosu yap: aynı kesmeler ve yazı animasyonları, ama lime tema ve Vesper olsun.',
  reply: 'İşte videon! Yıldız Vesper’a dönüşüyor, "Bir fikrim var" yazılıyor, prompt gönderiliyor, film kodlanıp render alınıyor ve Motion kartıyla bitiyor. 53 saniye, kesmeler referansla aynı.',
  video: '/motion-examples/vesper-launch.mp4',
  poster: '/motion-examples/vesper-launch.jpg',
  ref: 'referans.mp4',
}
const STEPS: Step[] = [
  { title: 'Planlama', icon: Brush },
  { title: 'Kodlama', icon: Wand2 },
  { title: 'Kontrol', icon: ScanEye },
  { title: 'Render', icon: Clapperboard },
  { title: 'Hazır', icon: Film },
]
const stepOf = (j: MotionJob) => (j.status === 'done' ? STEPS.length : ({ queued: 0, reference: 0, assets: 0, writing: 1, checking: 2, fixing: 2, queued_render: 3, rendering: 3 } as Record<string, number>)[j.stage] ?? 0)
const stageText = (j: MotionJob) => ({
  queued: 'Sıraya alındı…', reference: 'Referans videoyu inceliyorum…', assets: 'Dosyalarını hazırlıyorum…', writing: 'Sahneleri tasarlayıp kodluyorum…',
  checking: 'Kareleri render edip kontrol ediyorum…', fixing: 'Gördüğüm sorunları düzeltiyorum…',
  queued_render: 'Render sırası bekleniyor…', rendering: `Render alınıyor… %${Math.round((j.progress || 0) * 100)}`,
} as Record<string, string>)[j.stage] || 'Çalışıyorum…'
const ERRORS: Record<string, string> = {
  quota_exceeded: 'Bugünkü video hakkın doldu (günde 1 video). Yarın tekrar gel.', service_closed: 'Motion şu an kapalı, sabah yeniden açılacak.', service_busy: 'Bugün çok yoğunuz, biraz sonra tekrar dene.',
  busy: 'Önceki videon bitmeden yenisini başlatamazsın.', captcha_required: 'Tarayıcı doğrulaması geçilemedi. Sayfayı yenileyip tekrar dene.',
  browser_required: 'Tarayıcı doğrulaması geçilemedi. Sayfayı yenileyip tekrar dene.', prompt_too_short: 'Biraz daha anlat: ne videosu, ne anlatsın?',
  prompt_too_long: 'Açıklama çok uzun.', file_too_large: 'Referans video en fazla 80 MB olabilir.', not_authenticated: 'Önce ücretsiz anahtarını al.',
  not_configured: 'Motion şu an hazırlanıyor, biraz sonra tekrar dene.',
  ref_required: 'Önce bir referans video ekle: Vesper ritmi, kesmeleri ve yazı stilini ondan örnek alır.', ref_not_video: 'Referans bir video olmalı (MP4, WebM ya da MOV).',
  upload_too_large: 'Yüklemenin toplamı en fazla 95 MB olabilir.', too_many_files: 'En fazla 8 dosya ekleyebilirsin.', bad_file_type: 'Dosyalar PNG, JPG, WebP, GIF resim ya da MP4, WebM, MOV video olmalı.',
  maintenance: 'Vesper şu an dinleniyor: Motion kısa bir bakımda. Yeni video ve düzenleme birazdan yeniden açılacak; videoların yerinde duruyor.',
  image_too_large: 'Bir resim en fazla 10 MB olabilir.', video_too_large: 'Bir video dosyası en fazla 30 MB olabilir.',
}
const MB = 1024 * 1024
const fmtMB = (b: number) => `${(b / MB).toFixed(b < 10 * MB ? 1 : 0)} MB`
const jobError = (m: string | null) => (m === 'refused' ? 'Bu isteği video olarak hazırlayamıyorum.' : m === 'budget' ? 'Bu video bütçe sınırını aştı, daha sade bir istekle tekrar dene.' : 'Video hazırlanamadı. Farklı bir anlatımla tekrar deneyebilirsin.')

function Player({ src, poster, aspect }: { src: string; poster?: string; aspect: MotionAspect }) {
  return (
    <VideoPlayer className={aspect === '9:16' ? 'mx-auto aspect-[9/16] max-h-[70vh] bg-black' : aspect === '1:1' ? 'mx-auto aspect-square max-h-[70vh] bg-black' : 'aspect-video bg-black'}>
      <VideoPlayerVideo src={src} poster={poster} />
      <VideoPlayerControls>
        <VideoPlayerPlay />
        <VideoPlayerTime mode="elapsed" />
        <VideoPlayerSeek />
        <VideoPlayerTime mode="remaining" />
        <VideoPlayerVolume />
        <VideoPlayerFullscreen />
      </VideoPlayerControls>
    </VideoPlayer>
  )
}

function Agent({ children, thinking = false }: { children: React.ReactNode; thinking?: boolean }) {
  return (
    <Message role="assistant">
      <div className="mt-0.5 shrink-0"><AiAvatar size="sm" color="vesper" label="Vesper" thinking={thinking} /></div>
      <MessageBody>{children}</MessageBody>
    </Message>
  )
}
function User({ children }: { children: React.ReactNode }) {
  return <Message role="user"><MessageBody><MessageContent>{children}</MessageContent></MessageBody></Message>
}

const rise = (i: number) => ({ initial: { opacity: 0, y: 18, filter: 'blur(8px)' }, animate: { opacity: 1, y: 0, filter: 'blur(0px)' }, transition: { type: 'spring' as const, bounce: 0, duration: 0.8, delay: 0.08 * i } })
// Higgsfield lime through near-black: the owner's AnimatedGradient, Mist-like soft edge.
const GRADIENT = { preset: 'custom' as const, color1: '#0B0B0B', color2: LIME, color3: '#0B0B0B', rotation: -12, proportion: 30, scale: 0.46, speed: 22, distortion: 5, swirl: 62, swirlIterations: 6, softness: 100, offset: -235, shape: 'Edge' as const, shapeSize: 46 }
const MAKES = ['YouTube intro', 'Logo açılışı', 'Ürün tanıtımı', 'Oyun / mod tanıtımı', 'Discord banner', 'Kinetik yazı', 'Reels & TikTok', 'Lansman videosu', 'İstatistik animasyonu', 'Uygulama demosu', 'Etkinlik duyurusu', 'Sunucu tanıtımı']
const HOW: { title: string; description: string; icon: typeof Brush; body: string; points: string[] }[] = [
  { title: 'Anlat', description: 'Ne istediğini yaz, istersen referans ekle', icon: Wand2, body: 'Beğendiğin bir videoyu referans olarak bırak, istersen logonu ve görsellerini ekle, sonra videonun ne anlatacağını yaz. Vesper referansın ritmini, geçişlerini ve tipografisini örnek alır; içeriğini kopyalamaz.', points: ['Referans video zorunlu (80 MB)', 'Logo, resim ve kısa video ekleyebilirsin', '16:9, 9:16 ve 1:1 · 6–30 saniye', 'Kalıcı kendi talimatların'] },
  { title: 'Planlama', description: 'Sahneler, renkler, yazı tipleri', icon: Brush, body: 'Motion tasarımcımız Vesper önce filmi planlar: kanca, 4–6 sahne, kapanış kartı. Renk paletini senin renginden OKLCH uzayında türetir; kontrast, vurgu oranı ve ikinci renk kurallara göre ayarlanır.', points: ['Higgsfield motion kuralları', 'Dinamik palet: 1 renkten tüm tema', 'Okunabilirlik ve kontrast kontrolü', 'Türkçe karakter destekli 22 font'] },
  { title: 'Kodlama ve kontrol', description: 'Kodla canlandırır, kendi karelerine bakar', icon: ScanEye, body: 'Her sahneyi kodla yazar: yumuşak girişler, kesmeyi hızın en yüksek anına saklayan geçişler, kamera hareketi. Sonra filmin karelerini render edip kendisi inceler; okunmayan yazı, taşan öğe ya da ucuz duran bir şey görürse düzeltir.', points: ['İğne zoom, morph, akan arka plan', 'Kare kare görsel kontrol', 'Hatalar otomatik düzeltilir', 'Hiçbir dış kaynak, stok görsel yok'] },
  { title: 'Render', description: 'Hareket bulanıklığıyla 1080p MP4', icon: Clapperboard, body: 'Film kendi render makinemizde kare kare çekilir; her kare için alt kareler alınıp gerçek kamera gibi hareket bulanıklığı eklenir. Sonuç 1080p, 30 fps H.264 MP4 olarak hazır olur.', points: ['Kare başına 4 alt kare bulanıklık', '1920×1080, 1080×1920 ya da 1080×1080', 'MP4 indir, bağlantıyla paylaş', 'Beğenmediğin yeri tek cümleyle değiştir'] },
]
const FEATURES: [string, string][] = [
  ['Kurallarla tasarlanır', 'Lansman filmlerinden çıkarılmış motion kuralları: geçiş hızları, yumuşak girişler, tek odak, 85–95 % nötr kadraj. Rastgele değil, tasarlanmış görünür.'],
  ['Senin rengin, tüm palet', 'Bir marka rengi ver; arka plan, metin, vurgu, ikinci renk ve parlamalar ondan türetilir. Renk değişince her şey uyumlu kalır.'],
  ['Konuşarak düzenle', '"Yazıyı büyüt", "rengi kırmızı yap", "sonu daha hızlı bitsin" de. Sadece söylediğin değişir, gerisi aynı kalır.'],
]
const FAQ: [string, string][] = [
  ['Gerçekten ücretsiz mi?', 'Evet. Ücretsiz anahtarla her gün sınırlı sayıda video ve düzenleme hakkın var. Anahtar tek tıkla oluşur, kayıt gerekmez.'],
  ['Bir video ne kadar sürer?', 'Çoğu video 10–25 dakikada hazır olur; her adımı canlı izlersin. Filmler sırayla, her biri render makinesinin tamamıyla çekilir; sıra varsa kaçıncı olduğunu görürsün. Sayfadan çıkabilirsin; video "Videoların" listesinde seni bekler.'],
  ['Referans video neden zorunlu?', 'Vesper en iyi sonucu örnek alacağı bir videoyla veriyor: ritmini, kesme zamanlarını, geçişlerini ve yazı stilini inceler. İçeriğini, logosunu ya da yazılarını kopyalamaz.'],
  ['Kendi logomu ya da görsellerimi kullanabilir miyim?', 'Evet. En fazla 8 dosya: PNG, JPG, WebP resim (10 MB) ya da MP4, WebM, MOV video (30 MB, ilk 6 saniyesi). Toplam yükleme 95 MB.'],
  ['Kendi talimatlarım ne işe yarar?', 'Her videonda geçerli olacak kuralları bir kez yazarsın: font, marka rengi, sonda ne yazsın. Vesper’in tasarım kurallarıyla çakışırsa yalnızca çakışan konuda senin talimatın geçerli olur.'],
  ['Videoda ses var mı?', 'Şimdilik videolar sessiz. Kendi müziğini ekleyip istediğin yerde kullanabilirsin.'],
  ['Videom başkası tarafından görülür mü?', 'Hayır, varsayılan olarak gizli. Paylaşmak istersen tek tıkla herkese açık bağlantı oluşturursun, istediğin zaman kapatırsın.'],
]

export default function Motion({ view = 'landing' }: { view?: 'landing' | 'app' | 'job' }) {
  const { id: routeId } = useParams()
  const id = view === 'job' ? routeId : undefined
  const nav = useNavigate()
  const [info, setInfo] = useState<MotionInfo | null>(null)
  const [aspect, setAspect] = useState<MotionAspect>('16:9')
  const [dur, setDur] = useState(12)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [mine, setMine] = useState<MotionJob[]>([])
  const [ref, setRef] = useState<File | null>(null)
  const refresh = useCallback(() => {
    motionApi.info().then(setInfo).catch(() => setInfo(null))
    motionApi.list().then(setMine).catch(() => setMine([]))
  }, [])
  useEffect(refresh, [refresh])
  // after a sign-in or a new key the session cookie is new: re-read info first, or the app route bounces on the stale "not signed in"
  const enter = useCallback(async () => {
    const i = await motionApi.info().catch(() => null)
    if (i) setInfo(i)
    motionApi.list().then(setMine).catch(() => setMine([]))
    if (i?.open && i.authed) { nav('/motion/app'); window.scrollTo({ top: 0 }) }
  }, [nav])
  // refresh the session once a key is signed in
  useEffect(() => { authApi.session().catch(() => {}) }, [info?.authed])
  const links = useMemo(() => (view !== 'landing' ? [] : [{ href: '#ornek', label: 'Örnek' }, { href: '#nasil', label: 'Nasıl çalışır' }, { href: '#neden', label: 'Neden Motion' }, { href: '#sss', label: 'SSS' }]), [view])

  const create = async (prompt: string, files: File[]) => {
    setErr('')
    if (!info?.authed) { setErr(ERRORS.not_authenticated); return false }
    if (!ref) { setErr(ERRORS.ref_required); return false }
    const imgs = files.filter((f) => f.type.startsWith('image/')), vids = files.filter((f) => f.type.startsWith('video/'))
    if (files.length > (info.max_assets || 8)) { setErr(ERRORS.too_many_files); return false }
    if (imgs.some((f) => f.size > (info.max_image_bytes || 10 * MB))) { setErr(ERRORS.image_too_large); return false }
    if (vids.some((f) => f.size > (info.max_video_bytes || 30 * MB))) { setErr(ERRORS.video_too_large); return false }
    if (files.reduce((a, f) => a + f.size, ref.size) > (info.max_upload_bytes || 95 * MB)) { setErr(ERRORS.upload_too_large); return false }
    setBusy(true)
    try {
      const r = await motionApi.create(info, { prompt, aspect, dur, ref, assets: files })
      setRef(null)
      nav(`/motion/v/${r.id}`)
      window.scrollTo({ top: 0 })
      refresh()
      return true
    } catch (e) {
      const code = e instanceof ApiError ? e.code || '' : ''
      setErr(code === 'vpn_blocked' ? '' : ERRORS[code] || 'Bir şeyler ters gitti, tekrar dene.')
      return false
    } finally { setBusy(false) }
  }

  const btn = 'press rounded-xl px-3.5 py-1.5 text-[13px] font-semibold text-[#131313]'
  const cta = view === 'app'
    ? <Link to="/motion" className="press rounded-xl border border-white/10 px-3.5 py-1.5 text-[13px] text-neutral-300 hover:bg-white/5">Ana sayfa</Link>
    : info?.open && info.authed
      ? <Link to="/motion/app" className={btn} style={{ background: LIME }}>Video oluştur</Link>
      : <button type="button" onClick={view === 'landing' ? focusMotionKey : () => nav('/motion')} className={btn} style={{ background: LIME }}>Giriş yap</button>

  const resting = !!info?.maintenance && !info.owner
  const composer = resting ? <Resting /> : (
    <div id="olustur" className="scroll-mt-32">
      <RefPicker file={ref} onChange={(f) => { setRef(f); setErr('') }} max={info?.max_ref_bytes || 80 * MB} />
      <LiquidMultimodalInput
        placeholder="Videonu anlat: ne anlatsın, hangi hava, sonda ne yazsın…  (logonu, görsellerini ya da kısa videolarını ekleyebilirsin)"
        accept="image/png,image/jpeg,image/webp,image/gif,video/mp4,video/webm,video/quicktime"
        maxFiles={info?.max_assets || 8}
        maxLength={info?.max_prompt || 2000}
        busy={busy}
        dropLabel="Logo, resim ya da kısa video bırak"
        onSubmit={create}
        toolbar={<>
          <SegmentedControl label="Format" value={aspect} onValueChange={(v) => setAspect(v as MotionAspect)} options={[{ value: '16:9', label: '16:9' }, { value: '9:16', label: '9:16' }, { value: '1:1', label: '1:1' }]} />
          <SegmentedControl label="Süre" value={String(dur)} onValueChange={(v) => setDur(Number(v))} options={[6, 12, 20, 30].map((d) => ({ value: String(d), label: `${d} sn` }))} />
        </>}
      />
      {err && <p role="alert" className="mt-3 text-sm text-amber-400">{err}</p>}
      <Instructions max={info?.max_instructions || 2000} />
      {info?.usage && (
        <p className="mt-3 text-xs text-neutral-500">Ücretsiz anahtarla günde 1 video. Bugün {info.usage.new_left ? 'videon hazır, kullanabilirsin' : 'video hakkın doldu'} · {Math.max(0, info.usage.total_left - info.usage.new_left)} düzeltme hakkın var.</p>
      )}
    </div>
  )

  // landing: only the way in — the key form, or the button into the app once signed in
  const access = info?.open && info.authed ? (
    <div>
      <Link to="/motion/app" className="press inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold text-[#131313]" style={{ background: LIME }}>Video oluştur <ArrowRight className="size-4" /></Link>
      {info.usage && <p className="mt-3 text-xs text-neutral-400">Bugün {info.usage.new_left ? '1 video hakkın var' : 'video hakkın doldu, yarın yenilenir'}.</p>}
    </div>
  ) : info ? <MotionKeyForm onDone={() => { void enter() }} /> : <div className="h-[104px]" />

  if (view === 'app' && info && (!info.open || !info.authed)) return <Navigate to="/motion" replace />

  const library = mine.length > 0 && (
    <section className="mx-auto max-w-6xl px-5 pt-16">
      <h2 className="mb-6 text-2xl font-semibold tracking-[-0.02em]">Videoların</h2>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
        {mine.map((j) => (
          <Link key={j.id} to={`/motion/v/${j.id}`} className="group overflow-hidden rounded-2xl border border-white/[0.06] bg-white/[0.03] hover:border-white/15">
            <div className="relative aspect-video bg-black">
              {j.has_video ? <img src={motionApi.posterUrl(j.id)} alt="" className="size-full object-cover" loading="lazy" />
                : <div className="grid size-full place-items-center text-neutral-500">{j.status === 'error' ? 'Hata' : <Loader className="size-5 animate-spin" />}</div>}
              {j.has_video && <Play className="absolute bottom-2 right-2 size-5 rounded-full p-1" style={{ background: LIME, color: '#131313' }} />}
            </div>
            <p className="truncate px-3 py-2 text-[12.5px] text-neutral-300">{j.title || j.prompt}</p>
          </Link>
        ))}
      </div>
    </section>
  )

  return (
    <MotionConfig reducedMotion="user">
      <div className="motion-dark dark min-h-[100dvh] bg-[#0B0B0B] text-white">
        <MotionNav links={links} cta={cta} product="Motion" home="/motion" productClass="font-semibold text-[#D1FE17]" />

        {id ? (
          <main className="relative mx-auto max-w-3xl px-4 pb-24 pt-24"><JobView id={id} info={info} onChange={refresh} /></main>
        ) : view === 'app' ? (
          <main className="relative isolate min-h-[100dvh] overflow-hidden pb-24 pt-28">
            <AnimatedGradient config={{ ...GRADIENT, speed: 14, proportion: 18 }} noise={{ opacity: 0.3, scale: 1 }} />
            <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[#0B0B0B]/80" />
            <section className="mx-auto max-w-3xl px-5">
              <div className="mb-6 flex items-center gap-4">
                <AiAvatar size="md" color="vesper" label="Vesper" thinking={busy} />
                <div>
                  <h1 className="text-3xl font-semibold tracking-[-0.03em]">Ne yapalım?</h1>
                  <p className="mt-1 text-sm text-neutral-400">Beğendiğin bir videoyu referans olarak bırak, istersen logonu ve görsellerini ekle, videonu anlat. Vesper gerisini halleder.</p>
                </div>
              </div>
              {composer}
            </section>
            {library}
            {info?.owner && <AdminJobs />}
          </main>
        ) : (
          <>
            <header className="relative isolate overflow-hidden">
              <AnimatedGradient config={GRADIENT} noise={{ opacity: 0.35, scale: 1 }} />
              <div aria-hidden className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(70%_60%_at_30%_40%,rgba(11,11,11,0.55),rgba(11,11,11,0.86))]" />
              <div className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-48 bg-gradient-to-b from-transparent to-[#0B0B0B]" />
              <div className="mx-auto grid min-h-[100svh] max-w-7xl items-center gap-12 px-5 pb-20 pt-28 lg:grid-cols-[0.95fr_1.05fr]">
                <div>
                  <motion.p {...rise(0)} className="inline-flex items-center gap-2 rounded-full border border-white/10 bg-black/30 px-3 py-1 text-[12px] text-neutral-200 backdrop-blur-md">
                    <span className="relative flex size-1.5"><span className="absolute inline-flex size-full animate-ping rounded-full motion-reduce:animate-none" style={{ background: LIME }} /><span className="relative inline-flex size-1.5 rounded-full" style={{ background: LIME }} /></span>
                    {info?.maintenance ? 'Bakımda · Vesper biraz dinleniyor, birazdan dönüyor' : 'Yayında · Vesper, ücretsiz yapay zekâ motion tasarımcın'}
                  </motion.p>
                  <motion.h1 {...rise(1)} className="mt-6 text-balance text-[44px] font-semibold leading-[1.02] tracking-[-0.04em] sm:text-[64px]">
                    Yaz, <span style={{ color: LIME }}>video</span> olsun.
                  </motion.h1>
                  <motion.p {...rise(2)} className="mt-6 max-w-xl text-pretty text-[15.5px] leading-relaxed text-neutral-300">
                    Tanıtım, intro, logo açılışı ya da reels: ne istediğini anlat. Vesper sahneleri planlar, kodla canlandırır, karelerini kendisi kontrol eder ve hareket bulanıklığıyla 1080p render alır.
                  </motion.p>
                  <motion.div {...rise(3)} className="mt-9">{access}</motion.div>
                  <motion.dl {...rise(4)} className="mt-10 grid max-w-lg grid-cols-4 gap-4 border-t border-white/[0.1] pt-6">
                    {[['1080p', '30 fps MP4'], ['3', 'format'], ['30 sn', 'en uzun'], ['0 ₺', 'ücret']].map(([v, l]) => (
                      <div key={l}><dt className="text-xl font-semibold tabular-nums tracking-[-0.02em] text-white">{v}</dt><dd className="mt-0.5 text-[11px] leading-tight text-neutral-400">{l}</dd></div>
                    ))}
                  </motion.dl>
                </div>
                <motion.section id="ornek" aria-label="Örnek" className="scroll-mt-28" initial={{ opacity: 0, y: 24, scale: 0.97, filter: 'blur(10px)' }} animate={{ opacity: 1, y: 0, scale: 1, filter: 'blur(0px)' }} transition={{ type: 'spring', bounce: 0, duration: 0.9, delay: 0.35 }}>
                  <MotionChatDemo demo={EXAMPLE} />
                </motion.section>
              </div>
              <a href="#nasil" className="absolute bottom-6 left-1/2 hidden -translate-x-1/2 flex-col items-center gap-1.5 text-[11px] text-neutral-400 transition-colors hover:text-white sm:flex">
                Nasıl çalışır
                <motion.span animate={{ y: [0, 4, 0] }} transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}><ArrowDown className="size-3.5" /></motion.span>
              </a>
            </header>

            <section className="border-y border-white/[0.06] py-7">
              <p className="mb-5 text-center text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-500">Neler yapabilirsin</p>
              <InfiniteSlider gap={14} duration={50} durationOnHover={120} className="[mask-image:linear-gradient(to_right,transparent,black_12%,black_88%,transparent)]">
                {MAKES.map((m) => (
                  <span key={m} className="flex shrink-0 items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.03] px-4 py-2 text-[14px] font-medium text-neutral-100">
                    <span className="size-1.5 rounded-full" style={{ background: LIME }} />{m}
                  </span>
                ))}
              </InfiniteSlider>
            </section>


            <section id="nasil" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24">
              <div className="mb-6 flex items-center gap-4">
                <AiAvatar size="lg" color="vesper" label="Vesper" />
                <div>
                  <p className="text-xl font-semibold tracking-[-0.02em]">Vesper</p>
                  <p className="mt-0.5 flex items-center gap-2 text-sm text-neutral-400"><span className="size-1.5 rounded-full" style={{ background: LIME }} /> senin motion tasarımcın</p>
                </div>
              </div>
              <div className="mb-12 max-w-2xl">
                <h2 className="text-4xl font-semibold leading-[1.08] tracking-[-0.03em]">Bir cümleden <span style={{ color: LIME }}>videoya</span></h2>
                <p className="mt-3 text-[15px] leading-relaxed text-neutral-400">Arkada bir motion tasarımcısının yaptığı her şey var: plan, renk, tipografi, geçiş, kontrol ve render. Sen sadece anlatıyorsun.</p>
              </div>
              <VerticalTabs items={HOW.map((h, i) => ({
                id: String(i + 1).padStart(2, '0'), title: h.title, description: h.description,
                panel: (
                  <div className="flex h-full min-h-[340px] flex-col p-6 sm:p-8">
                    <div className="flex items-start justify-between">
                      <div className="flex size-11 items-center justify-center rounded-xl border border-white/10 bg-white/[0.04]"><h.icon className="size-5" style={{ color: LIME }} /></div>
                      <span className="text-6xl font-semibold tabular-nums tracking-[-0.04em] text-white/[0.07]">{String(i + 1).padStart(2, '0')}</span>
                    </div>
                    <h3 className="mt-6 text-2xl font-semibold tracking-[-0.02em]">{h.title}</h3>
                    <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-neutral-300">{h.body}</p>
                    <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                      {h.points.map((pt) => <li key={pt} className="flex items-start gap-2.5 text-[13px] leading-relaxed text-neutral-400"><Check aria-hidden className="mt-[3px] size-3.5 shrink-0" style={{ color: LIME }} strokeWidth={2.5} />{pt}</li>)}
                    </ul>
                  </div>
                ),
              }))} />
            </section>

            <section className="mx-auto max-w-6xl px-5 py-12">
              <div className="mb-10 max-w-2xl">
                <h2 className="text-4xl font-semibold leading-[1.08] tracking-[-0.03em]">Beğenmediğin yeri <span style={{ color: LIME }}>söyle</span></h2>
                <p className="mt-3 text-[15px] leading-relaxed text-neutral-400">Video hazır olunca altına ne değişsin yaz. Vesper yalnızca o kısmı değiştirip yeniden render alır.</p>
              </div>
              <div className="relative space-y-5 overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.02] p-5 sm:p-7">
                <User>Yazılar biraz küçük kalmış, başlığı büyüt ve sondaki bağlantı daha uzun ekranda kalsın.</User>
                <Agent>
                  <div className="rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4"><ProgressStepper steps={STEPS} activeStep={3} /></div>
                  <MessageContent>Başlığı büyüttüm, kapanış kartını 1,5 saniye uzattım. Renkler, sahneler ve zamanlamanın geri kalanı aynı.</MessageContent>
                </Agent>
              </div>
            </section>

            <section id="neden" className="mx-auto max-w-6xl scroll-mt-24 px-5 py-24">
              <h2 className="mb-10 text-4xl font-semibold leading-[1.08] tracking-[-0.03em]">Neden Motion?</h2>
              <div className="grid gap-px overflow-hidden rounded-3xl border border-white/[0.08] bg-white/[0.06] md:grid-cols-3">
                {FEATURES.map(([h, b], i) => {
                  const Icon = [Clapperboard, Palette, Wand2][i]
                  return (
                    <div key={h} className="bg-[#0B0B0B] p-7">
                      <Icon className="size-5" style={{ color: LIME }} />
                      <h3 className="mt-5 text-[17px] font-medium tracking-[-0.01em]">{h}</h3>
                      <p className="mt-2 text-sm leading-relaxed text-neutral-400">{b}</p>
                    </div>
                  )
                })}
              </div>
            </section>

            <section id="sss" className="mx-auto max-w-3xl scroll-mt-24 px-5 pb-24">
              <h2 className="mb-8 text-4xl font-semibold leading-[1.08] tracking-[-0.03em]">Sık sorulanlar</h2>
              <div className="divide-y divide-white/[0.06] rounded-3xl border border-white/[0.08]">
                {FAQ.map(([q, a]) => (
                  <details key={q} className="group px-6 py-5 [&_summary::-webkit-details-marker]:hidden">
                    <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-[15px] font-medium">{q}<ChevronDown className="size-4 shrink-0 text-neutral-500 transition-transform group-open:rotate-180" /></summary>
                    <p className="mt-3 text-sm leading-relaxed text-neutral-400">{a}</p>
                  </details>
                ))}
              </div>
            </section>

            <section className="mx-auto max-w-6xl px-5 pb-24">
              <div className="relative isolate overflow-hidden rounded-3xl border border-white/[0.08] px-6 py-16 text-center">
                <AnimatedGradient config={{ ...GRADIENT, speed: 14, proportion: 22 }} radius="24px" />
                <div aria-hidden className="absolute inset-0 -z-10 bg-black/60" />
                <BorderBeam duration={14} delay={4} colorFrom={LIME} colorTo="rgba(209,254,23,0.12)" />
                <h2 className="text-3xl font-semibold tracking-[-0.03em]">İlk videon bir cümle uzağında</h2>
                <p className="mt-2 text-sm text-neutral-300">Ücretsiz anahtarınla hemen başla · referansını bırak, gerisini Vesper halletsin.</p>
                <button type="button" onClick={() => (info?.open && info.authed ? nav('/motion/app') : focusMotionKey())} className="press mx-auto mt-8 flex w-fit items-center gap-2 rounded-2xl px-6 py-3 text-sm font-semibold text-[#131313]" style={{ background: LIME }}>{info?.open && info.authed ? 'Video oluştur' : 'Ücretsiz başla'} <ArrowRight className="size-4" /></button>
              </div>
            </section>
          </>
        )}

        <footer className="border-t border-white/[0.06] py-8 text-center text-xs text-neutral-500">
          © Motion
        </footer>
      </div>
    </MotionConfig>
  )
}


const MOTION_KEY_INPUT = 'motion-key-input'
const focusMotionKey = () => {
  const el = document.getElementById(MOTION_KEY_INPUT) as HTMLInputElement | null
  if (!el) return
  el.scrollIntoView({ behavior: 'smooth', block: 'center' })
  window.setTimeout(() => el.focus({ preventScroll: true }), 350)
}

/** The key form, with one-click free key creation underneath. */
function MotionKeyForm({ onDone }: { onDone: (open: boolean) => void }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  // pasted keys pick up quotes/backticks and invisible characters, and mobile keyboards capitalise "Cgs_"
  const trimmed = key.replace(/[\s​-‍﻿`'"“”‘’]/g, '').replace(/^cgs_/i, 'cgs_')
  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!trimmed) return
    setErr(''); setBusy(true)
    try {
      await authApi.login(trimmed)
      const i = await motionApi.info().catch(() => null)
      if (!i?.open) setErr('Bu anahtar şu an Motion’da kullanılamıyor.')
      onDone(!!i?.open)
    } catch (e2) {
      const code = e2 instanceof ApiError ? e2.code : ''
      setErr(code === 'vpn_blocked' ? '' : code === 'invalid_key' ? 'Anahtar geçersiz.' : code === 'key_inactive' ? 'Bu anahtar artık kullanılamıyor.' : code === 'too_many_attempts' ? 'Çok fazla deneme. Biraz sonra tekrar dene.' : code === 'service_closed' ? 'Motion şu an kapalı, sabah yeniden açılacak.' : 'Giriş yapılamadı, tekrar dene.')
    } finally { setBusy(false) }
  }
  return (
    <div className="mt-5 max-w-xl">
      <form onSubmit={submit} className="glass rounded-2xl p-2 shadow-[0_20px_60px_-20px_rgba(0,0,0,0.8)]">
        <div className="flex items-center gap-2">
          <KeyRound aria-hidden className="ml-2 size-4 shrink-0 text-neutral-500" />
          <input id={MOTION_KEY_INPUT} value={key} onChange={(e) => { setKey(e.target.value); setErr('') }} placeholder="Anahtarını gir (cgs_…)"
            aria-label="Erişim anahtarı" aria-invalid={!!err} autoComplete="off" autoCapitalize="none" autoCorrect="off" spellCheck={false}
            className="h-11 min-w-0 flex-1 bg-transparent text-sm tracking-wide text-white outline-none placeholder:text-neutral-600" />
          <button type="submit" disabled={busy || !trimmed} className="press flex h-10 items-center gap-1.5 rounded-xl px-4 text-sm font-semibold text-[#131313] disabled:opacity-40" style={{ background: LIME }}>
            {busy ? <Loader className="size-4 animate-spin" /> : <>Giriş <ArrowRight className="size-4" /></>}
          </button>
        </div>
        {err && <p role="alert" className="px-3 pb-1.5 pt-1 text-xs text-red-400">{err}</p>}
      </form>
      <MotionNewKey onDone={() => onDone(true)} />
    </div>
  )
}

/** Public Motion: one click mints a free personal key (/auth/keys/new — same key, same limits), signs in and shows it once. */
function MotionNewKey({ onDone }: { onDone: () => void }) {
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [made, setMade] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const make = async () => {
    setErr(''); setBusy(true)
    try { setMade((await authApi.newKey()).key) } catch (e) {
      const code = e instanceof ApiError ? e.code : ''
      setErr(code === 'vpn_blocked' ? '' : code === 'key_limit_ip' || code === 'key_limit_day' ? 'Bu bağlantıdan bugün yeterince anahtar alındı; yarın tekrar dene.' : 'Anahtar oluşturulamadı. Sayfayı yenileyip tekrar dene.')
    } finally { setBusy(false) }
  }
  if (made) return (
    <div className="mt-4 rounded-2xl border border-white/10 bg-black/40 p-4">
      <p className="text-sm font-medium text-white">Anahtarın hazır, bir yere kaydet: tekrar girerken lazım olacak.</p>
      <div className="mt-3 flex items-center gap-2 rounded-xl border border-white/10 bg-black/50 p-1.5 pl-3">
        <code className="min-w-0 flex-1 select-all break-all font-mono text-[13px] text-white">{made}</code>
        <button type="button" onClick={() => { void navigator.clipboard.writeText(made).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500) }) }} className="press flex h-9 shrink-0 items-center gap-1.5 rounded-lg bg-white/10 px-3 text-xs font-semibold text-white hover:bg-white/15">{copied ? <><Check className="size-3.5" /> Kopyalandı</> : 'Kopyala'}</button>
      </div>
      <button type="button" onClick={onDone} className="press mt-3 inline-flex h-10 items-center gap-2 rounded-xl px-4 text-sm font-semibold text-[#131313]" style={{ background: LIME }}>Kaydettim, başla <ArrowRight className="size-4" /></button>
    </div>
  )
  return (
    <div className="mt-3">
      <p className="flex flex-wrap items-center gap-x-2 text-sm text-neutral-300">
        Anahtarın yok mu?
        <button type="button" onClick={make} disabled={busy} className="press inline-flex items-center gap-1 font-semibold text-white hover:underline disabled:opacity-50">
          {busy ? <><Loader className="size-3.5 animate-spin" /> Oluşturuluyor…</> : <><Sparkles className="size-3.5" style={{ color: LIME }} /> Tek tıkla ücretsiz al</>}
        </button>
      </p>
      {err && <p role="alert" className="mt-1.5 text-xs text-amber-400">{err}</p>}
    </div>
  )
}

/** Maintenance: Vesper is resting — shown instead of the composer (videos stay watchable). */
function Resting() {
  return (
    <div className="flex items-center gap-4 rounded-3xl border border-white/[0.08] bg-black/40 p-5">
      <AiAvatar size="md" color="vesper" label="Vesper" />
      <div>
        <p className="text-[15px] font-medium text-white">Vesper şu an dinleniyor</p>
        <p className="mt-1 text-sm leading-relaxed text-neutral-400">Motion kısa bir bakımda. Yeni video ve düzenleme birazdan yeniden açılacak; videoların yerinde duruyor, izleyip indirebilirsin.</p>
      </div>
    </div>
  )
}

/** Owner only: every user's films — prompt, key, IP, state, cost — each opens its job page (process log, files, video). */
function AdminJobs() {
  const [jobs, setJobs] = useState<MotionJob[] | null>(null)
  const [q, setQ] = useState('')
  useEffect(() => {
    let stop = false
    const tick = () => motionApi.listAll().then((j) => { if (!stop) setJobs(j) }).catch(() => {})
    tick(); const iv = window.setInterval(tick, 15000)
    return () => { stop = true; window.clearInterval(iv) }
  }, [])
  const rows = (jobs || []).filter((j) => !q || `${j.prompt} ${j.admin?.key} ${j.admin?.ip}`.toLowerCase().includes(q.toLowerCase()))
  const total = (jobs || []).reduce((a, j) => a + (j.admin?.cost || 0), 0)
  const when = (t: number) => new Date(t).toLocaleString('tr-TR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })
  return (
    <section className="mx-auto max-w-6xl px-5 pt-16">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="text-2xl font-semibold tracking-[-0.02em]">Tüm kullanıcılar</h2>
          <p className="mt-1 text-xs text-neutral-500">{jobs ? `${jobs.length} video · toplam $${total.toFixed(2)}` : 'Yükleniyor…'}</p>
        </div>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Prompt, anahtar ya da IP ara" className="h-9 w-64 rounded-xl border border-white/10 bg-black/40 px-3 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-white/25" />
      </div>
      <div className="divide-y divide-white/[0.06] overflow-hidden rounded-2xl border border-white/[0.08] bg-black/30">
        {rows.map((j) => (
          <Link key={j.id} to={`/motion/v/${j.id}`} className="grid gap-1 px-4 py-3 hover:bg-white/[0.03] sm:grid-cols-[120px_1fr_150px]">
            <div className="text-xs text-neutral-500">
              <p className="tabular-nums">{when(j.created_at)}</p>
              <p className={cn('mt-0.5 font-medium', j.status === 'done' ? 'text-emerald-400' : j.status === 'error' ? 'text-red-400' : 'text-amber-300')}>{j.status === 'running' ? j.stage : j.status}</p>
            </div>
            <div className="min-w-0">
              <p className="whitespace-pre-wrap break-words text-[13px] leading-relaxed text-neutral-200">{j.prompt}</p>
              <p className="mt-1 flex flex-wrap gap-x-3 text-[11px] text-neutral-500">
                <span>{j.aspect} · {j.dur} sn</span>{j.has_ref && <span>referans</span>}{j.assets?.length > 0 && <span>{j.assets.length} dosya</span>}{j.parent_id && <span>düzenleme</span>}{j.title && <span className="text-neutral-400">“{j.title}”</span>}
                {j.admin?.error && <span className="text-red-400/80">{j.admin.error.slice(0, 80)}</span>}
              </p>
            </div>
            <div className="text-right text-[11px] text-neutral-500">
              <p className="truncate text-neutral-300">{j.admin?.key}</p>
              <p className="truncate font-mono">{j.admin?.ip}</p>
              <p className="tabular-nums">${(j.admin?.cost || 0).toFixed(2)}</p>
            </div>
          </Link>
        ))}
        {jobs && rows.length === 0 && <p className="px-4 py-6 text-center text-sm text-neutral-500">Kayıt yok.</p>}
      </div>
    </section>
  )
}

/** The required reference video: its rhythm, cuts, transitions and type style are studied, never its content. */
function RefPicker({ file, onChange, max }: { file: File | null; onChange: (f: File | null) => void; max: number }) {
  const input = useRef<HTMLInputElement>(null)
  const [over, setOver] = useState(false)
  const [bad, setBad] = useState('')
  const take = (f?: File | null) => {
    setBad('')
    if (!f) return
    if (!/^video\/(mp4|webm|quicktime)$/.test(f.type)) { setBad('Referans bir video olmalı (MP4, WebM ya da MOV).'); return }
    if (f.size > max) { setBad(`Referans video en fazla ${fmtMB(max)} olabilir.`); return }
    onChange(f)
  }
  return (
    <div className="mb-3">
      <div onDragOver={(e) => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={(e) => { e.preventDefault(); setOver(false); take(e.dataTransfer.files?.[0]) }}
        className={cn('flex items-center gap-3 rounded-2xl border border-dashed px-4 py-3 transition-colors', file ? 'border-white/15 bg-white/[0.04]' : over ? 'border-[#D1FE17]/70 bg-[#D1FE17]/[0.06]' : 'border-white/15 bg-black/30 hover:border-white/25')}>
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-white/[0.04]"><Video className="size-5" style={{ color: LIME }} /></span>
        <div className="min-w-0 flex-1">
          {file ? <>
            <p className="truncate text-sm font-medium text-white">{file.name}</p>
            <p className="text-xs text-neutral-400">Referans video · {fmtMB(file.size)}</p>
          </> : <>
            <p className="text-sm font-medium text-white">Referans video <span className="text-xs font-normal text-amber-300">zorunlu</span></p>
            <p className="text-xs text-neutral-400">Beğendiğin bir reklam, intro ya da reels · MP4, WebM, MOV · en fazla {fmtMB(max)}. Ritmi örnek alınır, içeriği kopyalanmaz.</p>
          </>}
        </div>
        {file
          ? <button type="button" onClick={() => onChange(null)} aria-label="Referansı kaldır" className="press grid size-9 place-items-center rounded-full border border-white/10 text-neutral-300 hover:bg-white/5"><X className="size-4" /></button>
          : <button type="button" onClick={() => input.current?.click()} className="press inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#131313]" style={{ background: LIME }}><Upload className="size-4" /> Seç</button>}
        <input ref={input} type="file" accept="video/mp4,video/webm,video/quicktime" className="hidden" onChange={(e) => { take(e.target.files?.[0]); e.target.value = '' }} />
      </div>
      {bad && <p role="alert" className="mt-2 text-xs text-amber-400">{bad}</p>}
    </div>
  )
}

/** The key's standing instructions for Vesper. The house rules stay private; on a conflict only that point follows the user. */
function Instructions({ max }: { max: number }) {
  const [open, setOpen] = useState(false)
  const [text, setText] = useState('')
  const [saved, setSaved] = useState('')
  const [state, setState] = useState<'idle' | 'saving' | 'saved' | 'error'>('idle')
  useEffect(() => { motionApi.prefs().then((p) => { setText(p.instructions || ''); setSaved(p.instructions || '') }).catch(() => {}) }, [])
  const save = async () => {
    setState('saving')
    try { const p = await motionApi.savePrefs(text); setSaved(p.instructions); setText(p.instructions); setState('saved'); window.setTimeout(() => setState('idle'), 1800) } catch { setState('error') }
  }
  return (
    <div className="mt-3 rounded-2xl border border-white/[0.08] bg-black/30">
      <button type="button" onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center gap-3 px-4 py-3 text-left">
        <NotebookPen className="size-4 shrink-0" style={{ color: LIME }} />
        <span className="flex-1 text-sm font-medium text-white">Talimatların <span className="ml-1 text-xs font-normal text-neutral-500">{saved ? 'her videonda geçerli' : 'isteğe bağlı'}</span></span>
        <ChevronDown className={cn('size-4 text-neutral-500 transition-transform', open && 'rotate-180')} />
      </button>
      {open && (
        <div className="border-t border-white/[0.06] px-4 pb-4 pt-3">
          <p className="text-xs leading-relaxed text-neutral-400">Her videonda geçerli olacak kuralların: font, marka rengi, sonda ne yazsın, nasıl bir hava… Vesper’in kendi tasarım kuralları arka planda çalışır; seninkiyle çakışırsa <b className="text-neutral-200">yalnızca çakışan konuda senin talimatın</b> geçerli olur.</p>
          <textarea value={text} onChange={(e) => setText(e.target.value.slice(0, max))} rows={4} placeholder={'Örn: Her zaman Space Grotesk kullan. Marka rengim #2F6BFF. Sonda logom ve your-domain.com yazsın.'}
            className="mt-3 w-full resize-y rounded-xl border border-white/10 bg-black/40 p-3 text-sm text-white outline-none placeholder:text-neutral-600 focus:border-white/25" />
          <div className="mt-2 flex items-center gap-3">
            <button type="button" onClick={save} disabled={state === 'saving' || text === saved} className="press inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#131313] disabled:opacity-40" style={{ background: LIME }}>
              {state === 'saving' ? <Loader className="size-4 animate-spin" /> : <Check className="size-4" />} Kaydet
            </button>
            <span className="text-xs text-neutral-500">{state === 'saved' ? 'Kaydedildi' : state === 'error' ? 'Kaydedilemedi, tekrar dene' : `${text.length}/${max}`}</span>
          </div>
        </div>
      )}
    </div>
  )
}

/** The live process tree of a running film: each step with its time, the render's frame counter, ETA and queue place. */
const STEP_TEXT: Record<string, (i: any) => string> = {
  queued: () => 'İş alındı',
  reference: () => 'Referans video inceleniyor',
  reference_done: (i) => `Referans incelendi · ${i?.dur ?? '?'} sn, ${i?.cuts ?? 0} kesme`,
  assets: (i) => `Dosyaların hazırlanıyor · ${i?.n ?? 0} dosya`,
  writing: () => 'Film planlanıyor ve kodlanıyor',
  planned: (i) => `Plan hazır${i?.title ? ` · “${i.title}”` : ''}${i?.scenes ? ` · ${i.scenes} vuruş` : ''}`,
  checking: (i) => `Kareler render edilip kontrol ediliyor${i?.round > 1 ? ' (2. tur)' : ''}`,
  checked: (i) => `${i?.frames ?? 0} kare kontrol edildi${i?.problems ? ` · ${i.problems} sorun bulundu` : ''}`,
  fixing: () => 'Görülen sorunlar düzeltiliyor',
  approved: () => 'Kareler onaylandı',
  rendering: () => 'Render başladı',
  done: () => 'Video hazır',
}
function LiveProcess({ job }: { job: MotionJob }) {
  const steps = (job.log || []).filter((l: MotionLog) => STEP_TEXT[l.k])
  const d = job.detail
  const t0 = steps[0]?.t || job.created_at
  const ago = (t: number) => { const s = Math.max(0, Math.round((t - t0) / 1000)); return s < 60 ? `${s} sn` : `${Math.floor(s / 60)} dk ${s % 60} sn` }
  const rendering = job.stage === 'rendering' || job.stage === 'queued_render'
  return (
    <div className="space-y-3">
      <ol className="relative space-y-2.5 border-l border-white/10 pl-5">
        {steps.map((l, i) => {
          const last = i === steps.length - 1 && job.status === 'running'
          return (
            <li key={i} className="relative text-[13px]">
              <span className={cn('absolute -left-[26px] top-[3px] grid size-3 place-items-center rounded-full', last ? 'bg-transparent' : '')} style={last ? undefined : { background: LIME }}>
                {last && <Loader className="size-3 animate-spin" style={{ color: LIME }} />}
              </span>
              <span className={last ? 'text-white' : 'text-neutral-300'}>{STEP_TEXT[l.k](l.info)}</span>
              <span className="ml-2 font-mono text-[11px] text-neutral-600">{ago(l.t)}</span>
            </li>
          )
        })}
      </ol>
      {rendering && (
        <div className="rounded-xl border border-white/[0.08] bg-black/40 p-3">
          {d?.state === 'queued' || job.stage === 'queued_render'
            ? <p className="text-[13px] text-neutral-300">Render sırasında{d?.position ? ` · ${d.position}. sıradasın` : ''} <span className="text-neutral-500">· filmler sırayla, her biri tüm render makinesiyle çekiliyor</span></p>
            : <>
              <div className="flex items-baseline justify-between gap-3 text-[13px]">
                <span className="font-mono tabular-nums text-white">{d?.state === 'encoding' ? 'Video birleştiriliyor…' : `Kare ${d?.frames ?? 0} / ${d?.total || '…'}`}</span>
                <span className="text-xs text-neutral-400">{d?.eta != null && d.state !== 'encoding' ? `~${d.eta < 60 ? `${d.eta} sn` : `${Math.ceil(d.eta / 60)} dk`} kaldı` : ''}</span>
              </div>
              <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"><div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${Math.round((job.progress || 0) * 100)}%`, background: LIME }} /></div>
              <p className="mt-2 flex items-center gap-1.5 text-[11px] text-neutral-500"><Cpu className="size-3" /> {d?.workers ? `${d.workers} çekirdekte` : 'Render makinesinde'} · kare başına alt karelerle hareket bulanıklığı</p>
            </>}
        </div>
      )}
    </div>
  )
}

function JobView({ id, info, onChange }: { id: string; info: MotionInfo | null; onChange: () => void }) {
  const nav = useNavigate()
  const [job, setJob] = useState<MotionJob | null>(null)
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const timer = useRef<number | null>(null)
  useEffect(() => {
    let stop = false
    const tick = () => motionApi.job(id).then((j) => {
      if (stop) return
      setJob(j)
      if (j.status === 'running') timer.current = window.setTimeout(tick, 3000)
      else onChange()
    }).catch(() => { if (!stop) setMissing(true) })
    setJob(null); setMissing(false); tick()
    return () => { stop = true; if (timer.current) window.clearTimeout(timer.current) }
  }, [id, onChange])

  const revise = async (text: string) => {
    if (!job) return false
    setErr(''); setBusy(true)
    try { const r = await motionApi.revise(info, job.id, text); nav(`/motion/v/${r.id}`); onChange(); return true } catch (e) {
      const code = e instanceof ApiError ? e.code || '' : ''
      setErr(code === 'vpn_blocked' ? '' : ERRORS[code] || 'Bir şeyler ters gitti, tekrar dene.')
      return false
    } finally { setBusy(false) }
  }

  if (missing) return <p className="pt-20 text-center text-neutral-400">Bu video bulunamadı ya da paylaşıma kapalı. <Link to="/motion" className="text-white underline">Motion'a dön</Link></p>
  if (!job) return <div className="grid place-items-center pt-24"><Loader className="size-6 animate-spin text-neutral-500" /></div>

  return (
    <div className="space-y-5 pt-6">
      <Link to="/motion/app" className="text-[13px] text-neutral-500 hover:text-white">← Yeni video</Link>
      {job.parent_id && <p className="text-xs text-neutral-500">Bu bir düzenleme. <Link to={`/motion/v/${job.parent_id}`} className="underline">Önceki hali</Link></p>}
      <User>{job.prompt}{job.mine && (job.has_ref || job.assets?.length > 0) && <span className="mt-2 flex flex-wrap gap-1.5">
        {job.has_ref && <span className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5 text-[11px]"><Video className="size-3" /> referans</span>}
        {job.assets?.map((a) => <span key={a.name} className="inline-flex items-center gap-1 rounded-full bg-black/20 px-2 py-0.5 text-[11px]">{a.kind === 'video' ? <Video className="size-3" /> : <Upload className="size-3" />} {a.orig || a.name}</span>)}
      </span>}</User>
      <Agent thinking={job.status === 'running'}>
        <AnimatePresence mode="wait">
          {job.status === 'running' && (
            <motion.div key="run" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-4 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-4">
              <ProgressStepper steps={STEPS} activeStep={stepOf(job)} />
              <div className="flex items-center justify-center gap-2 text-[13px] text-neutral-400"><MessageTyping label="Vesper çalışıyor" /> {stageText(job)}</div>
              {job.mine && <LiveProcess job={job} />}
              <p className="text-center text-[11.5px] text-neutral-600">Vesper referansı kare kare inceleyip filmini birkaç tur kontrol ediyor; bir video genelde 10–25 dakika sürer. Sayfadan çıkabilirsin, video "Videoların" listesinde kalır.</p>
            </motion.div>
          )}
          {job.status === 'error' && (
            <motion.div key="err" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4 rounded-2xl border border-red-500/20 bg-red-500/[0.04] p-4">
              <ProgressStepper steps={STEPS} activeStep={Math.min(stepOf(job), STEPS.length - 1)} failed />
              <MessageContent>{jobError(job.error)}</MessageContent>
            </motion.div>
          )}
          {job.status === 'done' && (
            <motion.div key="done" initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="space-y-3">
              <MessageContent>İşte videon{job.title ? <>: <b className="text-white">{job.title}</b></> : ''}. {job.concept}</MessageContent>
              {job.has_video && <Player src={motionApi.videoUrl(job.id)} poster={motionApi.posterUrl(job.id)} aspect={job.aspect} />}
              <div className="flex flex-wrap items-center gap-2">
                <a href={motionApi.videoUrl(job.id, true)} className="press inline-flex h-9 items-center gap-1.5 rounded-full px-4 text-[13px] font-semibold text-[#131313]" style={{ background: LIME }}><Download className="size-4" /> MP4 indir</a>
                {job.mine && <ShareToggle job={job} onChange={setJob} />}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </Agent>
      {job.status === 'done' && job.mine && (
        <div className="pt-4">
          {info?.maintenance && !info.owner ? <Resting /> : <LiquidMultimodalInput
            placeholder="Bir şeyi değiştirmek ister misin? Örn: yazıyı büyüt, rengi kırmızı yap, sonu daha hızlı bitsin"
            maxFiles={0}
            busy={busy}
            onSubmit={(t) => revise(t)}
          />}
          {err && <p role="alert" className="mt-3 text-center text-sm text-amber-400">{err}</p>}
        </div>
      )}
    </div>
  )
}

function ShareToggle({ job, onChange }: { job: MotionJob; onChange: (j: MotionJob) => void }) {
  const [copied, setCopied] = useState(false)
  const flip = async () => {
    const r = await motionApi.share(job.id, !job.public).catch(() => null)
    if (r) onChange({ ...job, public: r.public })
  }
  const copy = () => { void navigator.clipboard.writeText(`${location.origin}/motion/v/${job.id}`).then(() => { setCopied(true); window.setTimeout(() => setCopied(false), 1500) }) }
  return (
    <>
      <button type="button" onClick={flip} className="press inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 px-4 text-[13px] text-white hover:bg-white/5">
        {job.public ? <Share2 className="size-4" style={{ color: LIME }} /> : <Lock className="size-4" />} {job.public ? 'Herkese açık' : 'Gizli'}
      </button>
      {job.public && <button type="button" onClick={copy} className="press inline-flex h-9 items-center gap-1.5 rounded-full border border-white/10 px-4 text-[13px] text-white hover:bg-white/5">{copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Kopyalandı' : 'Bağlantıyı kopyala'}</button>}
    </>
  )
}
