import { Link } from 'react-router-dom';
import { useEffect, useState } from 'react';
import { ArrowRight, Check, Globe2, ShieldCheck, Stethoscope, Leaf, BookOpen, ChartLine, Sprout, CloudSun, MessageSquare, Store, ScanLine, Bell, Scale } from 'lucide-react';
import { Logo } from '../components/Logo';
import { Button } from '../components/ui';
import { useAuth } from '../lib/auth';
import { useI18n } from '../i18n';

interface PhotoCredit { file: string; title: string; sourceUrl: string; artist: string; license: string; licenseUrl?: string }

const AM = {
  heroTitle: 'ለአሳቢ ኢትዮጵያ ብልጥ እርሻ',
};

export default function Landing() {
  const { t, lang, setLang, isAm } = useI18n(); const { user } = useAuth(); const [credits, setCredits] = useState<PhotoCredit[]>([]);

  useEffect(() => { fetch('/photos/credits.json').then((r) => r.json()).then((c: PhotoCredit[]) => setCredits(c)).catch(() => {}); }, []);

  const H = (en: string, am: string) => (isAm ? am : en);

  return (
    <div className="min-h-screen bg-[var(--color-ivory)]">
      {/* ------------------------------ Nav ------------------------------ */}
      <header className="sticky top-0 z-50 border-b border-[var(--color-line)]/70 bg-[var(--color-ivory)]/85 backdrop-blur-md">
        <nav className="mx-auto flex max-w-7xl items-center justify-between px-5 py-3.5 sm:px-8" aria-label="Main">
          <Link to="/" className="flex items-center"><Logo /></Link>
          <div className="hidden items-center gap-1 lg:flex">
            <a href="#modules" className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-sage)] hover:text-[var(--color-forest)]">{H('Platform', 'መድረክ')}</a>
            <a href="#ethiopia" className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-sage)] hover:text-[var(--color-forest)]">{H('Ethiopian agriculture', 'የኢትዮጵያ እርሻ')}</a>
            <a href="#trust" className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-sage)] hover:text-[var(--color-forest)]">{H('Scientific accuracy', 'የሳይንስ ትክክለኛነት')}</a>
            <Link to="/content" className="rounded-lg px-3 py-2 text-sm font-medium text-[var(--color-ink-muted)] hover:bg-[var(--color-sage)] hover:text-[var(--color-forest)]">{t('nav.content')}</Link>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" className="rounded-lg border border-[var(--color-line-strong)] px-3 py-1.5 text-xs font-semibold text-[var(--color-forest)] hover:bg-[var(--color-sage)]" onClick={() => setLang(lang === 'en' ? 'am' : 'en')} aria-label={t('nav.language')}>
              {lang === 'en' ? 'አማርኛ' : 'English'}
            </button>
            {user ? <Link to="/dashboard"><Button size="sm">{t('nav.dashboard')}</Button></Link> : <><Link to="/login" className="hidden px-3 py-2 text-sm font-medium sm:inline">{t('nav.signIn')}</Link><Link to="/register"><Button size="sm">{t('nav.register')}</Button></Link></>}
          </div>
        </nav>
      </header>

      {/* ------------------------------ Hero ------------------------------ */}
      <section className="relative overflow-hidden">
        <div className="absolute inset-0">
          <img src="/photos/field.jpg" alt="Ethiopian farmer in a field" className="h-full w-full object-cover" style={{ objectPosition: 'center 42%' }} fetchPriority="high" />
          <div className="absolute inset-0 bg-gradient-to-r from-[var(--color-forest-deep)]/95 via-[var(--color-forest-deep)]/75 to-[var(--color-forest-deep)]/35" />
          <div className="absolute inset-0 bg-gradient-to-t from-[var(--color-forest-deep)]/60 to-transparent" />
        </div>
        <div className="relative mx-auto max-w-7xl px-5 pb-24 pt-16 sm:px-8 lg:pt-28 lg:pb-32">
          <div className="max-w-3xl">
            <h1 className="mt-4 max-w-3xl font-display text-[clamp(2.3rem,1.4rem+3.4vw,4rem)] leading-[1.06] text-[#F6F3EA]" style={{ fontFamily: 'var(--font-display)' }} lang={isAm ? 'am' : 'en'}>
              {isAm ? AM.heroTitle + '፣' : 'Know what your field needs,'}{' '}
              <em className="not-italic text-[var(--color-accent-soft)]">{isAm ? 'ከአንድ ውሳኔ ጀምሮ' : 'from seed to harvest.'}</em>
            </h1>
            <p className="mt-5 max-w-xl text-[0.98rem] leading-[1.7] text-[#DCE3D8]">
              {H(
                'Agrimind combines AI advice, crop disease diagnosis, farm records, live weather, market intelligence and a marketplace built for Ethiopian conditions — in Amharic and English.',
                'አግሪማይንድ የAI ምክር፣ የሰብል በሽታ መለያ፣ የእርሻ መዝገቦች፣ የቀጥታ አየር ሁኔታ፣ የገበያ መረጃ እና ገበያን ለኢትዮጵያ ሁኔታ የሠራ ነው — በአማርኛ እና እንግሊዝኛ።',
              )}
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link to={user ? '/dashboard' : '/register'}><Button size="lg" className="bg-[var(--color-accent)] hover:bg-[var(--color-accent-deep)] text-white">{user ? t('nav.dashboard') : t('common.getStarted')} <ArrowRight className="h-4 w-4" /></Button></Link>
              <a href="#modules"><Button size="lg" variant="outline" className="border-white/30 text-[#F6F3EA] hover:bg-white/10 hover:border-white/50">{H('See the platform', 'መድረኩን ይመልከቱ')}</Button></a>
            </div>
            <ul className="mt-9 flex flex-wrap gap-x-6 gap-y-2 text-[0.78rem] text-[#C9D4C2]">
              <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[var(--color-accent-soft)]" />{H('No invented data', 'ምንም የተቀየረ መረጃ የለም')}</li>
              <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[var(--color-accent-soft)]" />{H('Verified vs. estimated labeling', 'የተረጋገጠ እና የተገመተ መለያ')}</li>
              <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[var(--color-accent-soft)]" />{H('Local extension-ready guidance', 'ለስፋራ አማካሪ ዝግጁ ምክር')}</li>
              <li className="flex items-center gap-1.5"><Check className="h-3.5 w-3.5 text-[var(--color-accent-soft)]" />{H('Low-bandwidth friendly', 'ለደካማ ኢንተርኔት የሚስማማ')}</li>
            </ul>
          </div>

        </div>
      </section>

      {/* --------------------------- Crop strip --------------------------- */}
      <section className="border-y border-[var(--color-line)] bg-[var(--color-paper)] py-4" aria-label="Crops">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-8 gap-y-2 px-5 text-[0.78rem] font-medium tracking-wide text-[var(--color-ink-muted)] sm:px-8">
          {['ጤፍ TEFF', 'በቆሎ MAIZE', 'ስንዴ WHEAT', 'ቡና COFFEE', 'ማሽላ SORGHUM', 'ገብስ BARLEY', 'እንሰት ENSET', 'ባቄላ PULSES'].map((c) => <span key={c} className="whitespace-nowrap" lang="am">{c}</span>)}
        </div>
      </section>

      {/* ------------------------------ Modules ------------------------------ */}
      <section id="modules" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="max-w-2xl"><p className="eyebrow">{H('Core platform', 'ዋና መድረክ')}</p><h2 className="mt-3 font-display text-3xl leading-tight text-[var(--color-forest)] sm:text-4xl">{H('Everything a farm needs, in one intelligent workspace.', 'እርሻ የሚያስፈልጋት ነገር ሁሉ፣ በአንድ ብልጥ ሥራ ቦታ።')}</h2><p className="mt-4 text-[var(--color-ink-muted)] leading-relaxed">{H('Modules are interconnected: your farm records, weather, crop health, market prices and recommendations inform each other.', 'ክፍሎች የተገናኙ ናቸው፦ የእርሻ መዝገቦችዎ፣ አየር ሁኔታ፣ የሰብል ጤና፣ የገበያ ዋጋ እና ምክሮች እርስ በእርስ ይሰማማሉ።')}</p></div>

        <div className="mt-12 grid gap-px overflow-hidden rounded-2xl border border-[var(--color-line)] bg-[var(--color-line)] lg:grid-cols-3">
          <FeatureBlock n="01" icon={<MessageSquare className="h-5 w-5" />} title={t('nav.assistant')} titleAm="AI የአርሶ አደር ረዳት" body="Crop cultivation, fertilizer, pests, irrigation, soil, seasonal advice — conversational, context-aware, with follow-ups, in Amharic or English." bodyAm="የሰብል እርሻ፣ ማዳበሪያ፣ ተባዮች፣ መስኖ፣ አፈር፣ የወቅት ምክር — አውድ የሚከተል፣ ተከታታይ ጥያቄ የሚደግፍ፣ በአማርኛ እና እንግሊዝኛ።" isAm={isAm} />
          <FeatureBlock n="02" icon={<ScanLine className="h-5 w-5" />} title={t('nav.disease')} titleAm="የሰብል በሽታ መለያ" body="Upload a photo or describe symptoms. Preliminary identification, possible causes, treatment, prevention — with explicit uncertainty when evidence is insufficient." bodyAm="ፎቶ ይስቀሉ ወይም ምልክቶችን ይግለጹ። የመጀመሪያ መለያ፣ ሊሆኑ የሚችሉ ምክንያቶች፣ ህክምና፣ መከላከያ — በቂ ማስረጃ ሲጎድል ግልጽ እርግጠኛ-አለመሆን።" isAm={isAm} />
          <FeatureBlock n="03" icon={<Sprout className="h-5 w-5" />} title={t('nav.farms')} titleAm="የእርሻ አስተዳደር" body="Multiple farms, location, size, crops, planting dates, harvests, irrigation, fertilizer, complete activity history." bodyAm="ብዙ እርሻዎች፣ ቦታ፣ መጠን፣ ሰብሎች፣ የመዝራቻ ቀናት፣ መከር፣ መስኖ፣ ማዳበሪያ፣ የተሟላ ታሪክ።" isAm={isAm} />
          <FeatureBlock n="04" icon={<CloudSun className="h-5 w-5" />} title={t('nav.weather')} titleAm="የአየር ሁኔታ መረጃ" body="Current weather, 7-day forecast, agricultural alerts, irrigation recommendations from real forecast data for your farm." bodyAm="አሁን ያለው አየር፣ የ7 ቀን ትንበያ፣ የእርሻ ማስጠንቀቂያዎች፣ ከእውነተኛ ትንበያ የመስኖ ምክር ለእርሻዎ።" isAm={isAm} />
          <FeatureBlock n="05" icon={<Store className="h-5 w-5" />} title={t('nav.marketplace')} titleAm="የእርሻ ገበያ" body="Seeds, fertilizer, equipment, produce; search, categories, filters, product details; publish listings; reach buyers; manage your listings." bodyAm="ዘር፣ ማዳበሪያ፣ መሣሪያዎች፣ ምርት፤ ፍለጋ፣ ምድቦች፣ ማጣሪያዎች፣ ዝርዝር፤ ዝርዝሮችን ያትሙ፤ ገዢዎችን ያግኙ፤ ይመንግጡ።" isAm={isAm} />
          <FeatureBlock n="06" icon={<ChartLine className="h-5 w-5" />} title={t('nav.market')} titleAm="የገበያ መረጃ" body="Crop prices, trends, history, regional comparison, product comparison — verified vs. manually entered vs. estimated, always labeled." bodyAm="የሰብል ዋጋ፣ አዝማሚያ፣ ታሪክ፣ ክልላዊ ንጽጽር፣ የምርት ንጽጽር — የተረጋገጠ፣ በእጅ የተመዘገበ፣ የተገመተ፣ ሁልጊዜ የተለየ።" isAm={isAm} />
        </div>

        {/* Supporting modules */}
        <div className="mt-8 grid gap-4 sm:grid-cols-3">
          <SmallBlock icon={<Bell className="h-5 w-5" />} label={t('nav.notifications')} body={H('Weather alerts, schedules, irrigation, crop health, recommendations, marketplace.', 'አየር፣ ሰሌዳ፣ መስኖ፣ ጤና፣ ምክር፣ ገበያ ማሳወቂያዎች።')} />
          <SmallBlock icon={<BookOpen />} label={t('nav.content')} body={H('Guides, seasonal advice, pest & disease notes, soil, extension resources.', 'መመሪያ፣ የወቅት ምክር፣ ተባይ፣ በሽታ፣ አፈር፣ የስፋራ አገልግሎት።')} />
          <SmallBlock icon={<ShieldCheck />} label={t('nav.admin')} body={H('Users, farmers, marketplace, content, analytics, configuration, AI, reports.', 'ተጠቃሚዎች፣ አርሶ አደሮች፣ ገበያ፣ ይዘት፣ ትንተና፣ ውቅር፣ AI፣ ሪፖርት።')} />
        </div>
      </section>

      {/* ------------------------------ Feature photo split ------------------------------ */}
      <section className="bg-[var(--color-sage)]/60 py-20">
        <div className="mx-auto grid max-w-7xl items-center gap-12 px-5 sm:px-8 lg:grid-cols-2">
          <div className="relative"><img src="/photos/teff.jpg" alt="Ethiopian farmers harvesting teff" loading="lazy" className="rounded-2xl shadow-[var(--shadow-pop)]" /><p className="mt-3 text-xs text-[var(--color-ink-muted)]">{H('Teff harvesting, Ethiopia.', 'በኢትዮጵያ ጤፍ መከር።')}</p></div>
          <div><p className="eyebrow">{H('Built for Ethiopian agriculture', 'ለኢትዮጵያ እርሻ የተሠራ')}</p><h2 className="mt-3 font-display text-3xl leading-tight text-[var(--color-forest)]">{H('Local crops. Regional reality. Practical next steps.', 'አካባቢያዊ ሰብሎች። ክልላዊ እውነታ። ተግባራዊ ቀጣይ እርምጃ።')}</h2>
            <p className="mt-4 leading-relaxed text-[var(--color-ink-muted)]">{H('Agrimind knows Ethiopia’s seasons — Belg, Kiremt, Bega; Meher and Belg harvests — its regions, altitudes, smallholder practices, local crops, fertilizer practice, extension system and market conditions. Recommendations are framed for what you can actually check in your field.', 'አግሪማይንድ የኢትዮጵያ ወቅቶች — በልግ፣ ቂረምት፣ በጋ፤ መከር እና በልግ መከሮችን፤ ክልሎችን፣ ከፍታን፣ የአነስተኛ አርሶ አደር ልምድ፣ አካባቢያዊ ሰብሎችን፣ የማዳበሪያ ልምድ፣ የስፋራ አገልግሎት እና የገበያ ሁኔታን ያውቃል።')}</p>
            <ul className="mt-5 grid grid-cols-2 gap-2.5 text-sm">{[H('Oromia','ኦሮሚያ'),H('Amhara','አማራ'),H('Tigray','ትግራይ'),H('Sidama','ሲዳማ'),H('Addis Ababa','አዲስ አበባ'),H('SNNPR','ደቡብ ብሔሮች'),H('Afar','አፋር'),H('Somali','ሶማሊ'),H('+ 7 more regions','+ ሌሎች 7 ክልሎች')].map((r) => <li key={r} className="flex items-center gap-2"><Check className="h-3.5 w-3.5 shrink-0 text-[var(--color-accent)]" />{r}</li>)}</ul>
          </div>
        </div>
      </section>

      {/* ------------------------------ Trust ------------------------------ */}
      <section id="trust" className="mx-auto max-w-7xl px-5 py-20 sm:px-8 lg:py-28">
        <div className="max-w-2xl"><p className="eyebrow">{H('Scientific accuracy & trust', 'የሳይንስ ትክክለኛነት እና እምነት')}</p><h2 className="mt-3 font-display text-3xl leading-tight text-[var(--color-forest)]">{H('Intelligence you can check, not output you must trust blindly.', 'ማረጋገጥ የሚችሉት መረጃ፣ እንደሆነ መቀበል ያለብዎት ውጤት አይደለም።')}</h2></div>
        <div className="mt-10 grid gap-5 md:grid-cols-2 lg:grid-cols-3">
          <TrustCard icon={<ShieldCheck className="h-5 w-5" />} title={H('No fabricated data', 'የማይፈጠር መረጃ')} body={H('Weather comes from a real forecast service. Prices are shown only when real data was recorded. No invented yields, dosages, diagnoses or market figures.', 'አየር ሁኔታ ከእውነተኛ ትንበያ አገልግሎት ይመጣል። ዋጋ እውነተኛ መረጃ ሲመዘገብ ብቻ ይታያል። የተፈጠረ ምርት፣ መጠን፣ ምርመራ ወይም የገበያ አኃዝ የለም።')} />
          <TrustCard icon={<Scale className="h-5 w-5" />} title={H('Clear verification labels', 'ግልጽ የማረጋገጫ መለያ')} body={H('Market data is tagged verified, manually entered, estimated, or reported. AI diagnosis shows confidence and what evidence is missing.', 'የገበያ መረጃ የተረጋገጠ፣ በእጅ የተመዘገበ፣ የተገመተ ወይም የተዘገበ ነው። የAI ምርመራ እምነትን እና የጎደለ ማስረጃን ያሳያል።')} />
          <TrustCard icon={<Stethoscope className="h-5 w-5" />} title={H('Verify with local experts', 'ከአካባቢያዊ ባለሙያዎች ያረጋግጡ')} body={H('Guidance supports — never replaces — local extension officers, regional Bureaus of Agriculture, ATA, research centers or qualified professionals. Check product labels; safe pesticide use.', 'ምክሩ አካባቢያዊ የስፋራ አማካሪዎችን፣ የክልል እርሻ ቢሮዎችን፣ ATA፣ የምርምር ማዕከላትን ወይም ባለሙያዎችን ይደግፋል — አይተካም።')} />
          <TrustCard icon={<Globe2 className="h-5 w-5" />} title={H('Amharic & English', 'አማርኛ እና እንግሊዝኛ')} body={H('Full bilingual interface; assistant answers in Amharic or English; proper Ethiopic typography; careful layouts for both.', 'ሙሉ ሁለት-ቋንቋ በይነገጽ፤ ረዳቱ በአማርኛ ወይም እንግሊዝኛ ይመልሳል፤ ትክክለኛ አማርኛ ፊደል፤ ለሁለቱም የተዘጋጁ አቀማመጦች።')} />
          <TrustCard icon={<Leaf className="h-5 w-5" />} title={H('Smallholder-first', 'አነስተኛ አርሶ አደር ቅድሚያ')} body={H('Low-cost, practical recommendations; offline-friendly pages; no expensive hardware; step-by-step; regional variation respected.', 'ዝቅተኛ-ወጪ፣ ተግባራዊ ምክሮች፤ ደካማ ኢንተርኔት የሚስማማ፤ ውድ መሣሪያ አያስፈልግም፤ ደረጃ-በደረጃ።')} />
          <TrustCard icon={<ChartLine className="h-5 w-5" />} title={H('Complete records', 'የተሟላ መዝገብ')} body={H('Farm, crop, irrigation, fertilizer, activity, diagnosis, conversation history — your data stays yours; exportable reports for admins.', 'እርሻ፣ ሰብል፣ መስኖ፣ ማዳበሪያ፣ እንቅስቃሴ፣ ምርመራ፣ የውይይት ታሪክ።')} />
        </div>
      </section>

      {/* ------------------------------ Final CTA ------------------------------ */}
      <section className="bg-[var(--color-forest)] px-5 py-20 text-[var(--color-ivory)]">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-2">
          <div><p className="eyebrow !text-[var(--color-accent-soft)]">{H('For farmers, businesses, professionals', 'ለአርሶ አደሮች፣ ንግዶች፣ ባለሙያዎች')}</p><h2 className="mt-3 font-display text-3xl leading-tight sm:text-4xl">{H('Start with one field. Grow with intelligence.', 'በአንድ እርሻ ይጀምሩ። በመረጃ ያድጉ።')}</h2><p className="mt-4 max-w-lg leading-relaxed text-[#DCE3D8]">{H('Register your farm, add your crops, and let Agrimind turn weather, records, science and market information into clear next steps.', 'እርሻዎን ይመዝግቡ፣ ሰብሎችዎን ያክሉ፣ አየር፣ መዝገቦች፣ ሳይንስ እና የገበያ መረጃን አግሪማይንድ ወደ ግልጽ ቀጣይ እርምጃ ይቀይር።')}</p><div className="mt-8 flex flex-wrap gap-3"><Link to="/register"><Button size="lg" variant="accent">{t('common.getStarted')} <ArrowRight className="h-4 w-4" /></Button></Link><Link to="/login"><Button size="lg" variant="outline" className="border-white/30 text-[var(--color-ivory)] hover:bg-white/10">{t('nav.signIn')}</Button></Link></div></div>
          <div className="hidden justify-end lg:flex"><img src="/photos/market.jpg" alt="Ethiopian market" loading="lazy" className="max-h-72 rounded-2xl object-cover shadow-[var(--shadow-pop)]" /></div>
        </div>
      </section>

      {/* ------------------------------ Footer ------------------------------ */}
      <footer className="border-t border-[var(--color-line)] bg-[var(--color-paper)] px-5 py-12 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-8 lg:grid-cols-4">
            <div><Logo /></div>
            <div><h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">{H('Platform', 'መድረክ')}</h3><ul className="mt-3 flex flex-col gap-2 text-sm"><li><Link to="/dashboard" className="hover:underline">{t('nav.dashboard')}</Link></li><li><Link to="/assistant" className="hover:underline">{t('nav.assistant')}</Link></li><li><Link to="/disease" className="hover:underline">{t('nav.disease')}</Link></li><li><Link to="/farms" className="hover:underline">{t('nav.farms')}</Link></li><li><Link to="/weather" className="hover:underline">{t('nav.weather')}</Link></li></ul></div>
            <div><h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">{H('Marketplace & market', 'ገበያ')}</h3><ul className="mt-3 flex flex-col gap-2 text-sm"><li><Link to="/marketplace" className="hover:underline">{t('nav.marketplace')}</Link></li><li><Link to="/market-intelligence" className="hover:underline">{t('nav.market')}</Link></li><li><Link to="/content" className="hover:underline">{t('nav.content')}</Link></li><li><Link to="/notifications" className="hover:underline">{t('nav.notifications')}</Link></li></ul></div>
            <div><h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">{H('Account', 'መለያ')}</h3><ul className="mt-3 flex flex-col gap-2 text-sm"><li><Link to="/login" className="hover:underline">{t('nav.signIn')}</Link></li><li><Link to="/register" className="hover:underline">{t('nav.register')}</Link></li><li><Link to="/profile" className="hover:underline">{t('nav.profile')}</Link></li></ul></div>
          </div>

          {credits.length > 0 ? (
            <div className="mt-10 border-t border-[var(--color-line)] pt-6"><h3 className="text-xs font-semibold uppercase tracking-wide text-[var(--color-ink-muted)]">{H('Photography credits (Wikimedia Commons)', 'የፎቶ ምንጮች (ዊኪሜዲያ ኮመንስ)')}</h3><ul className="mt-3 grid gap-1.5 text-xs leading-relaxed text-[var(--color-ink-muted)] sm:grid-cols-2">{credits.map((c) => <li key={c.file}><a href={c.sourceUrl} target="_blank" rel="noreferrer" className="underline hover:text-[var(--color-forest)]">{c.title}</a> — {c.artist} — {c.licenseUrl ? <a href={c.licenseUrl} target="_blank" rel="noreferrer" className="underline">{c.license}</a> : c.license}</li>)}</ul></div>
          ) : null}

          <p className="mt-8 border-t border-[var(--color-line)] pt-5 text-xs text-[var(--color-ink-muted)]">© {new Date().getFullYear()} Agrimind. {H('AI-assisted guidance; verify with local extension. Weather: Open-Meteo.', 'በAI የተደገፈ ምክር፤ ከአካባቢዎ አማካሪ ያረጋግጡ። አየር ሁኔታ፦ Open-Meteo።')}</p>
        </div>
      </footer>
    </div>
  );
}

function FeatureBlock({ n, icon, title, titleAm, body, bodyAm, isAm }: { n: string; icon: React.ReactNode; title: string; titleAm: string; body: string; bodyAm: string; isAm: boolean }) {
  return (
    <div className="bg-[var(--color-paper)] p-7 transition hover:bg-[var(--color-sage)]/50">
      <div className="flex items-center justify-between"><span className="text-[var(--color-accent)]">{icon}</span><span className="font-display text-sm text-[var(--color-ink-faint)]">{n}</span></div>
      <h3 className="mt-5 font-display text-xl text-[var(--color-forest)]" lang={isAm ? 'am' : 'en'}>{isAm ? titleAm : title}</h3>
      <p className="mt-3 text-sm leading-relaxed text-[var(--color-ink-muted)]" lang={isAm ? 'am' : 'en'}>{isAm ? bodyAm : body}</p>
    </div>
  );
}

function SmallBlock({ icon, label, body }: { icon: React.ReactNode; label: string; body: string }) {
  return <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-5"><div className="flex items-center gap-2 text-[var(--color-forest)]"><span className="text-[var(--color-accent)]">{icon}</span><h3 className="text-sm font-semibold">{label}</h3></div><p className="mt-2 text-xs leading-relaxed text-[var(--color-ink-muted)]">{body}</p></div>;
}

function TrustCard({ icon, title, body }: { icon: React.ReactNode; title: string; body: string }) { return <div className="rounded-xl border border-[var(--color-line)] bg-[var(--color-paper)] p-5"><span className="text-[var(--color-accent)]">{icon}</span><h3 className="mt-4 text-base font-semibold text-[var(--color-forest)]">{title}</h3><p className="mt-2 text-sm leading-relaxed text-[var(--color-ink-muted)]">{body}</p></div>; }
