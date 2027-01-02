import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { animate, motion, useInView, useMotionValue, useTransform } from 'framer-motion';
import { ArrowRight, Briefcase, Building2, ChevronDown, Globe, GraduationCap, MapPin, Plane, Sparkles, Swords, Target } from 'lucide-react';
import Button from '../components/common/Button';
import { handleImgError } from '../utils/image';
import aboutHeroBg from '../images/about/about_hero_bg.png';
import ourStoryImage from '../images/about/Our_Story.png';
import founderImage from '../images/about/karthick.png';
import visionImage from '../images/hero_banner/shop.png';
import martialImage from '../images/Category/Silambam & Martial Arts Accessories.png';
import { businessAddress } from '../data/siteData';

const ease = [0.22, 1, 0.36, 1];
const fadeUp = {
  hidden: { opacity: 0, y: 28 },
  visible: (i = 0) => ({ opacity: 1, y: 0, transition: { duration: 0.7, delay: i * 0.1, ease } }),
};

function Reveal({ children, className = '', delay = 0 }) {
  return (
    <motion.div className={className} variants={fadeUp} initial="hidden" whileInView="visible" viewport={{ once: true, amount: 0.2 }} custom={delay}>
      {children}
    </motion.div>
  );
}

function AnimatedStatValue({ value }) {
  const ref = useRef(null);
  const inView = useInView(ref, { once: true, amount: 0.6 });
  const match = String(value).match(/^([\d.]+)(.*)$/);
  const target = match ? parseFloat(match[1]) : 0;
  const suffix = match ? match[2] : '';
  const decimals = String(match?.[1] || '').includes('.') ? String(match[1]).split('.')[1].length : 0;
  const motionVal = useMotionValue(0);
  const rounded = useTransform(motionVal, (v) => (decimals ? v.toFixed(decimals) : String(Math.round(v))));
  const [display, setDisplay] = useState(decimals ? (0).toFixed(decimals) : '0');

  useEffect(() => {
    if (!inView) return;
    const controls = animate(motionVal, target, { duration: 1.8, ease: 'easeOut' });
    const unsub = rounded.on('change', (v) => setDisplay(v));
    return () => { controls.stop(); unsub(); };
  }, [inView, motionVal, rounded, target]);

  return <span ref={ref}>{display}{suffix}</span>;
}

const stats = [
  { icon: GraduationCap, value: '1', label: 'Engineering Degree' },
  { icon: Plane, value: '3+', label: 'Years in Aviation' },
  { icon: Briefcase, value: '3+', label: 'Years in Corporate' },
  { icon: Building2, value: '1', label: 'Vision-Driven Brand' },
];

const journey = [
  { icon: GraduationCap, title: 'B.E. Aeronautical Engineering', text: 'Built a strong technical foundation through a Bachelor of Engineering in Aeronautical Engineering.' },
  { icon: Plane, title: 'Airport / Aviation Industry', text: '3 years of professional experience in the airport and aviation industry, learning precision, safety, and service excellence.' },
  { icon: Briefcase, title: 'Corporate Sector', text: '3 years of experience in the corporate sector, shaping business understanding, operations, and customer-focused thinking.' },
];

const values = [
  { icon: Globe, title: 'Global Discovery', text: 'We search for unique products, creative gifts, and exciting finds from around the world.' },
  { icon: Sparkles, title: 'Something Different', text: 'Every collection is chosen to bring freshness, originality, and a memorable shopping experience.' },
  { icon: Target, title: 'Customer Happiness', text: 'Our goal is to make every purchase feel special, thoughtful, and worth coming back for.' },
  { icon: Building2, title: 'Trusted Growth', text: 'We are building Dkarts.online into a reliable destination for unique products in India.' },
];

const faqs = [
  { question: 'What is Dkarts.online?', answer: 'Dkarts.online is a brand by DKS Enterprises created to bring unique, innovative, imported, and hard-to-find products closer to customers in India.' },
  { question: 'What kind of products can I find here?', answer: 'You can discover creative gifts, toys, accessories, collectibles, and exciting finds curated to offer something different every time you shop.' },
  { question: 'What is the vision behind Dkarts.online?', answer: 'The vision is simple: products available in different parts of the world should also be accessible to people here in India.' },
  { question: 'Who founded Dkarts.online?', answer: 'Dkarts.online was founded by Karthick Saran, Founder of DKS Enterprises & Dkarts.online.' },
  { question: 'Does the founder have a martial arts background?', answer: 'Yes. Karthick Saran is a Silambam Master, Fencing Master, and Founder/Master of AGASTYA SILAMBAM ACADEMY.' },
];

export default function AboutPage() {
  return (
    <div className="bg-white">
      <section className="relative overflow-hidden bg-[#790D36] text-white">
        <div className="absolute inset-0">
          <img src={aboutHeroBg} alt="" className="h-full w-full object-cover object-center opacity-95" onError={handleImgError} />
          <div className="absolute inset-0 bg-[linear-gradient(105deg,rgba(39,5,19,0.16)_0%,rgba(89,8,38,0.06)_48%,rgba(50,14,29,0.16)_100%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_78%_20%,rgba(214,173,88,0.26),transparent_38%)]" />
          <div className="absolute inset-x-5 inset-y-3 rounded-[1.5rem] border border-[#D6AD58]/15 sm:inset-x-8 sm:inset-y-4 sm:rounded-[2rem]" />
          <div className="absolute -right-20 -top-24 h-64 w-64 rounded-full border border-[#D6AD58]/20 sm:-right-12 sm:-top-36 sm:h-96 sm:w-96" />
          <div className="absolute -bottom-32 -left-20 h-64 w-64 rounded-full border border-white/10 sm:-bottom-40 sm:-left-12 sm:h-96 sm:w-96" />
        </div>
        <div className="container-premium relative flex min-h-[14vh] items-center justify-center py-5 text-center sm:py-6">
          <motion.div initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.8, ease }} className="max-w-4xl">
            <p className="eyebrow !text-[#E6C57B]">About D-KartS</p>
            <h1 className="mt-5 font-heading text-4xl font-semibold leading-[1.05] [text-shadow:0_5px_28px_rgba(0,0,0,0.3)] sm:text-6xl lg:text-7xl">
              Gifting, crafted with <span className="text-[#E6C57B]">grace</span>.
            </h1>
            <p className="mx-auto mt-6 max-w-2xl text-sm leading-7 text-white/85 sm:mt-7 sm:text-lg sm:leading-8">
              D-KartS is a premium gifting destination where thoughtful curation, elegant presentation, and heartfelt detail come together for life's most meaningful moments.
            </p>
            <div className="mt-8 flex flex-col justify-center gap-3 sm:mt-10 sm:flex-row sm:flex-wrap sm:gap-4">
              <Button as={Link} to="/shop" className="w-full !bg-[#D6AD58] !text-[#30201C] hover:!bg-white sm:w-auto">Explore Collection <ArrowRight size={16} /></Button>
              <Button as={Link} to="/bulk-orders" variant="secondary" className="w-full border-[#E6C57B]/60 bg-white/5 text-white hover:bg-white hover:text-[#30201C] sm:w-auto">Request Bulk Order</Button>
            </div>
          </motion.div>
        </div>
      </section>


      <section className="section-space">
        <div className="container-premium grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <div className="relative">
              <div className="absolute -left-5 -top-5 h-28 w-28 rounded-full border border-accent/30" />
              <div className="absolute -bottom-6 -left-6 hidden h-32 w-32 rounded-[2rem] bg-accent/10 sm:block" />
              <img src={ourStoryImage} alt="Premium gifting details" className="relative h-[400px] w-full rounded-[2rem] object-cover shadow-[0_25px_60px_rgba(23,20,17,0.16)] sm:h-[500px]" onError={handleImgError} />
              <div className="relative mt-4 rounded-2xl border border-accent/20 bg-ink px-5 py-5 text-white shadow-soft sm:absolute sm:-bottom-6 sm:right-8 sm:mt-0 sm:px-7">
                <p className="text-xs uppercase tracking-[0.24em] text-accent">Our Philosophy</p>
                <p className="mt-2 font-heading text-xl sm:text-2xl">Every detail matters.</p>
              </div>
            </div>
          </Reveal>
          <Reveal delay={1}>
            <p className="eyebrow">Our Story</p>
            <h2 className="mt-3 font-heading text-4xl font-semibold leading-tight text-ink sm:text-5xl">Gifting, made <span className="text-accent">meaningful</span>.</h2>
            <p className="mt-6 text-base leading-8 text-muted sm:text-lg">
              We believe the finest gifts are more than beautiful objects. They are expressions of care, connection, and intention. D-KartS brings together curated collections, personalization, and reliable service so every gesture feels effortless and extraordinary.
            </p>
            <p className="mt-5 border-l-2 border-accent/40 pl-4 text-base leading-8 text-muted">
              From intimate celebrations to grand milestones, we obsess over quality, presentation, and the feeling a gift creates the moment it is opened.
            </p>
            <div className="mt-8 grid gap-4 sm:grid-cols-2">
              {['Curated with intention', 'Delivered with care', 'Crafted to be remembered', 'Support you can trust'].map((item) => (
                <div key={item} className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-4 shadow-card transition hover:border-accent/30 hover:shadow-soft">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent/15 text-accent"><Sparkles size={14} /></span>
                  <span className="text-sm font-medium text-ink">{item}</span>
                </div>
              ))}
            </div>
          </Reveal>
        </div>
      </section>
      <section className="section-space">
        <div className="container-premium">
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className="eyebrow">Entrepreneurial Journey</p>
            <h2 className="mt-3 font-heading text-4xl font-semibold leading-tight text-ink sm:text-5xl">From Professional Career to <span className="text-accent">Entrepreneurship</span></h2>
            <p className="mt-6 text-base leading-8 text-muted sm:text-lg">
              After gaining six years of professional experience across the aviation and corporate sectors, I decided to pursue my entrepreneurial vision.
            </p>
            <p className="mt-5 border-l-2 border-accent/40 pl-4 text-left text-base leading-8 text-muted sm:mx-auto sm:max-w-2xl">
              I wanted to build a business that offered something different &ndash; unique, innovative, imported, and hard-to-find products.
            </p>
            <p className="mt-5 text-base leading-8 text-muted">
              This vision led to the establishment of DKS Enterprises.
            </p>
          </Reveal>
          <div className="mx-auto mt-8 grid max-w-4xl gap-4 sm:grid-cols-2">
            {['Unique products', 'Innovative finds', 'Imported selections', 'Hard-to-find collections'].map((item) => (
              <Reveal key={item}>
                <div className="flex items-center gap-3 rounded-xl border border-line bg-white px-4 py-4 shadow-card transition hover:border-accent/30 hover:shadow-soft">
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-accent/15 text-accent"><Sparkles size={14} /></span>
                  <span className="text-sm font-medium text-ink">{item}</span>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="section-space">
        <div className="container-premium grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <Reveal>
            <div className="relative mx-auto w-full max-w-md">
              <div className="absolute -inset-3 rounded-[2rem] border border-accent/25" />
              <div className="absolute -bottom-5 -left-5 h-28 w-28 rounded-full bg-accent/10 blur-2xl" />
              <div className="relative overflow-hidden rounded-[2rem] border border-line bg-white shadow-[0_25px_60px_rgba(23,20,17,0.14)]">
                <img src={founderImage} alt="Karthick Saran, Founder of DKS Enterprises and Dkarts.online" className="h-[420px] w-full object-cover object-top sm:h-[520px]" onError={handleImgError} />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-[#2b0817]/90 via-[#2b0817]/30 to-transparent p-6">
                  <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#E6C57B]">Founder Portrait</p>
                  <p className="mt-2 font-heading text-2xl text-white">Karthick Saran</p>
                </div>
              </div>
            </div>
          </Reveal>
          <Reveal delay={1}>
            <p className="eyebrow">The Person Behind the Brand</p>
            <h2 className="mt-3 font-heading text-4xl font-semibold leading-tight text-ink sm:text-5xl">Karthick <span className="text-accent">Saran</span></h2>
            <p className="mt-4 text-base font-medium text-ink/80 sm:text-lg">Founder &ndash; DKS Enterprises &amp; Dkarts.online</p>
            <p className="mt-6 border-l-2 border-accent/40 pl-4 font-heading text-2xl leading-snug text-ink sm:text-3xl">
              From Engineering to Entrepreneurship &ndash; Driven by Passion, Inspired by Innovation.
            </p>
            <p className="mt-6 text-base leading-8 text-muted">
              The vision behind Dkarts.online is shaped by real-world experience, discipline, and a passion for bringing something different to every customer.
            </p>
          </Reveal>
        </div>
      </section>
      <section className="section-space">
        <div className="container-premium">
          <Reveal className="mx-auto max-w-3xl text-center">
            <p className="eyebrow">Education &amp; Professional Journey</p>
            <h2 className="mt-3 font-heading text-4xl font-semibold leading-tight text-ink sm:text-5xl">The Foundation of <span className="text-accent">My Journey</span></h2>
            <p className="mt-5 text-base leading-8 text-muted">A journey shaped by engineering discipline, aviation experience, and corporate learning &mdash; built step by step before entrepreneurship.</p>
          </Reveal>
          <div className="relative mt-12">
            <div className="absolute left-6 top-0 hidden h-full w-px bg-gradient-to-b from-accent/50 via-accent/25 to-transparent md:left-1/2 md:block md:-translate-x-1/2" />
            <div className="grid gap-6 md:gap-8">
              {journey.map((item, i) => {
                const Icon = item.icon;
                const right = i % 2 === 1;
                return (
                  <Reveal key={item.title} delay={i * 0.08}>
                    <div className={`relative md:flex md:items-center ${right ? 'md:justify-end' : 'md:justify-start'}`}>
                      <div className="absolute left-6 top-8 hidden h-4 w-4 -translate-x-1/2 rounded-full border-4 border-white bg-accent shadow md:left-1/2 md:block" />
                      <div className={`group rounded-[1.75rem] border border-line bg-white p-7 shadow-card transition duration-300 hover:-translate-y-1 hover:border-accent/30 hover:shadow-soft md:w-[calc(50%-2rem)] ${right ? 'md:ml-auto' : ''}`}>
                        <div className="flex items-start gap-4">
                          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-accent/10 text-accent transition duration-300 group-hover:bg-accent group-hover:text-ink"><Icon size={22} /></span>
                          <div>
                            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Milestone {i + 1}</p>
                            <h3 className="mt-2 font-heading text-2xl text-ink">{item.title}</h3>
                            <p className="mt-3 text-sm leading-7 text-muted">{item.text}</p>
                          </div>
                        </div>
                      </div>
                    </div>
                  </Reveal>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      <section className="relative z-10 mt-4 sm:mt-8">
        <div className="container-premium">
          <div className="relative overflow-hidden rounded-[2rem] border border-[#D6AD58]/50 bg-[linear-gradient(125deg,#3B091D_0%,#790D36_52%,#4B0A25_100%)] p-3 shadow-[0_24px_70px_rgba(64,8,32,0.22)] sm:p-5 lg:p-6">
            <div className="pointer-events-none absolute -right-16 -top-28 h-64 w-64 rounded-full border border-[#E6C57B]/20" />
            <div className="pointer-events-none absolute -bottom-32 left-[24%] h-64 w-64 rounded-full bg-[#D6AD58]/[0.07] blur-3xl" />
            <div className="relative mb-1 flex items-center justify-center gap-3 pb-2 pt-2 sm:mb-2 sm:pb-3">
              <span className="h-px w-8 bg-[#D6AD58]/70" /><p className="text-[9px] font-semibold uppercase tracking-[0.28em] text-[#E6C57B] sm:text-[10px]">Experience at a Glance</p><span className="h-px w-8 bg-[#D6AD58]/70" />
            </div>
            <div className="relative grid grid-cols-2 lg:grid-cols-4">
              {stats.map((s, i) => { const Icon = s.icon; return (
                <Reveal key={s.label} delay={i * 0.08} className={`relative ${i % 2 === 0 ? 'border-r border-[#E6C57B]/20' : ''} ${i < 2 ? 'border-b border-[#E6C57B]/20 lg:border-b-0' : ''} ${i === 2 || i === 1 ? 'lg:border-r' : ''} ${i === 3 ? 'border-r-0' : ''}`}>
                  <motion.div whileHover={{ y: -4 }} transition={{ type: 'spring', stiffness: 260, damping: 20 }} className="group rounded-2xl px-2 py-5 text-center sm:px-4 sm:py-7 lg:px-5">
                    <motion.div initial={{ scale: 0.75, opacity: 0 }} whileInView={{ scale: 1, opacity: 1 }} viewport={{ once: true, amount: 0.6 }} transition={{ duration: 0.45, delay: i * 0.08, ease }} className="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-full border border-[#E6C57B]/40 bg-white/[0.06] text-[#E6C57B] shadow-[0_0_24px_rgba(214,173,88,0.12)] transition group-hover:bg-[#D6AD58] group-hover:text-[#3B091D] sm:mb-4 sm:h-12 sm:w-12"><Icon size={19} strokeWidth={1.6} /></motion.div>
                    <p className="font-heading text-3xl font-semibold leading-none tracking-[-0.03em] text-[#F2DDAA] sm:text-4xl lg:text-[2.65rem]"><AnimatedStatValue value={s.value} /></p>
                    <p className="mx-auto mt-2 max-w-[150px] text-[9px] font-medium uppercase leading-4 tracking-[0.14em] text-white/75 sm:mt-3 sm:text-[10px] sm:tracking-[0.19em]">{s.label}</p>
                    <span className="mx-auto mt-3 block h-px w-6 bg-[#D6AD58]/50 transition-all duration-500 group-hover:w-12 group-hover:bg-[#E6C57B] sm:mt-4" />
                  </motion.div>
                </Reveal>
              ); })}
            </div>
          </div>
        </div>
      </section>

      <section className="section-space relative overflow-hidden bg-[#fbf7ef] text-ink">
        <div className="pointer-events-none absolute -right-24 top-0 h-80 w-80 rounded-full bg-accent/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -left-20 h-80 w-80 rounded-full bg-[#790D36]/[0.06] blur-3xl" />
        <div className="container-premium relative grid gap-12 lg:grid-cols-[.95fr_1.05fr] lg:items-center">
          <Reveal>
            <p className="eyebrow">The Vision Behind DKARTS</p>
            <h2 className="mt-3 font-heading text-4xl font-semibold sm:text-5xl">Bringing the World <span className="text-accent">Closer to You</span></h2>
            <p className="mt-6 max-w-xl text-base leading-8 text-muted">My vision is simple:</p>
            <p className="mt-4 border-l-2 border-accent/50 pl-4 font-heading text-2xl leading-snug text-ink sm:text-3xl">
              &ldquo;Products available in different parts of the world should also be accessible to people here in India.&rdquo;
            </p>
            <p className="mt-6 max-w-xl text-base leading-8 text-muted">
              Dkarts.online was created with the goal of discovering and bringing unique products, creative gifts, toys, accessories, and exciting finds closer to Indian customers.
            </p>
            <p className="mt-4 max-w-xl text-base leading-8 text-muted">
              We want customers to experience something different every time they shop with us.
            </p>
            <div className="mt-8 inline-flex items-center gap-3 rounded-full border border-accent/25 bg-white px-5 py-3 shadow-card">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-accent/15 text-accent"><Globe size={16} /></span>
              <span className="text-sm font-semibold tracking-wide text-ink">Discover Different. Experience Unique.</span>
            </div>
          </Reveal>
          <Reveal delay={1}>
            <div className="relative">
              <div className="absolute -right-4 -top-4 h-24 w-24 rounded-full border border-accent/30" />
              <img src={visionImage} alt="A premium product discovery and global shopping inspired visual" className="h-[420px] w-full rounded-[2rem] object-cover shadow-[0_25px_60px_rgba(23,20,17,0.16)] sm:h-[520px]" onError={handleImgError} />
              <div className="absolute bottom-5 left-5 right-5 rounded-2xl border border-white/30 bg-white/90 p-5 backdrop-blur">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-accent">Dkarts.online</p>
                <p className="mt-2 text-sm leading-7 text-muted">Unique gifts, toys, accessories, and exciting finds &mdash; curated for Indian customers.</p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section-space">
        <div className="container-premium grid items-center gap-12 lg:grid-cols-2 lg:gap-16">
          <Reveal className="order-2 lg:order-1">
            <p className="eyebrow">Beyond Business &ndash; Martial Arts</p>
            <h2 className="mt-3 font-heading text-4xl font-semibold leading-tight text-ink sm:text-5xl">Discipline Beyond <span className="text-accent">Business</span></h2>
            <p className="mt-6 text-base leading-8 text-muted sm:text-lg">
              Apart from entrepreneurship, I am passionate about martial arts.
            </p>
            <div className="mt-8 space-y-4">
              {[
                { icon: Swords, title: 'Silambam Master', text: 'Practicing and teaching the traditional martial art of Silambam with dedication and respect for its heritage.' },
                { icon: Target, title: 'Fencing Master', text: 'Bringing focus, precision, and competitive spirit through the art of fencing.' },
                { icon: Building2, title: 'Founder / Master – AGASTYA SILAMBAM ACADEMY', text: 'Leading AGASTYA SILAMBAM ACADEMY to nurture confidence, discipline, and personal development.' },
              ].map((item) => {
                const Icon = item.icon;
                return (
                  <div key={item.title} className="flex items-start gap-4 rounded-2xl border border-line bg-white p-5 shadow-card transition hover:border-accent/30 hover:shadow-soft">
                    <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-accent/10 text-accent"><Icon size={20} /></span>
                    <div>
                      <h3 className="font-heading text-xl text-ink">{item.title}</h3>
                      <p className="mt-2 text-sm leading-7 text-muted">{item.text}</p>
                    </div>
                  </div>
                );
              })}
            </div>
            <p className="mt-7 border-l-2 border-accent/40 pl-4 text-sm leading-7 text-muted sm:text-base">
              My involvement in martial arts reflects my commitment to discipline, confidence, dedication, traditional knowledge, and personal development.
            </p>
          </Reveal>
          <Reveal delay={1} className="order-1 lg:order-2">
            <div className="relative">
              <div className="absolute -left-5 -top-5 h-28 w-28 rounded-full border border-accent/30" />
              <div className="overflow-hidden rounded-[2rem] border border-line bg-white shadow-[0_25px_60px_rgba(23,20,17,0.16)]">
                <img src={martialImage} alt="Silambam and martial arts training" className="h-[420px] w-full object-cover object-center sm:h-[560px]" onError={handleImgError} />
              </div>
              <div className="absolute -bottom-5 -right-2 rounded-2xl border border-accent/20 bg-[#3B091D] px-5 py-4 text-white shadow-soft sm:-right-5 sm:px-6">
                <p className="text-[10px] font-semibold uppercase tracking-[0.22em] text-[#E6C57B]">AGASTYA SILAMBAM ACADEMY</p>
                <p className="mt-2 font-heading text-lg sm:text-xl">Discipline. Confidence. Tradition.</p>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section-space bg-surface/30">
        <div className="container-premium">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">What Drives Dkarts</p>
            <h2 className="mt-3 font-heading text-4xl font-semibold text-ink sm:text-5xl">Built to bring something new.</h2>
            <p className="mt-5 text-base leading-8 text-muted">The values behind the products we discover and the experience we create for every customer.</p>
          </Reveal>
          <div className="mt-12 grid gap-6 sm:grid-cols-2 xl:grid-cols-4">
            {values.map((v, i) => {
              const Icon = v.icon;
              return (
                <Reveal key={v.title} delay={i * 0.06}>
                  <motion.div whileHover={{ y: -8 }} transition={{ type: 'spring', stiffness: 260, damping: 22 }} className="group h-full rounded-[1.75rem] border border-line bg-white p-7 shadow-card transition duration-300 hover:border-accent/30 hover:shadow-soft">
                    <div className="inline-flex rounded-2xl bg-accent/10 p-3.5 text-accent transition duration-300 group-hover:bg-accent group-hover:text-ink">
                      <Icon size={22} />
                    </div>
                    <h3 className="mt-6 font-heading text-2xl text-ink">{v.title}</h3>
                    <p className="mt-3 text-sm leading-7 text-muted">{v.text}</p>
                    <div className="mt-6 h-px w-12 bg-accent/40 transition-all duration-500 group-hover:w-20 group-hover:bg-accent" />
                  </motion.div>
                </Reveal>
              );
            })}
          </div>
        </div>
      </section>

      <section className="section-space">
        <div className="container-premium">
          <Reveal>
            <div className="relative mx-auto max-w-5xl overflow-hidden rounded-[2rem] border border-[#D6AD58]/45 bg-[linear-gradient(120deg,#3B091D_0%,#790D36_54%,#4B0A25_100%)] px-6 py-10 text-center text-white shadow-[0_24px_70px_rgba(64,8,32,0.18)] sm:px-10 sm:py-14">
              <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_50%_0%,rgba(230,197,123,0.24),transparent_55%)]" />
              <div className="absolute -left-20 top-1/2 h-56 w-56 -translate-y-1/2 rounded-full border border-[#E6C57B]/20" />
              <div className="absolute -right-20 top-1/2 h-56 w-56 -translate-y-1/2 rounded-full border border-[#E6C57B]/20" />
              <div className="absolute left-1/2 top-0 h-px w-2/3 -translate-x-1/2 bg-gradient-to-r from-transparent via-[#E6C57B]/70 to-transparent" />
              <div className="relative mx-auto max-w-3xl">
                <p className="eyebrow !text-[#E6C57B]">Future Vision</p>
                <h2 className="mt-4 font-heading text-3xl font-semibold leading-tight sm:text-4xl lg:text-5xl">Building Something <span className="text-[#E6C57B]">Beyond Ordinary</span></h2>
                <p className="mx-auto mt-5 max-w-2xl text-sm leading-7 text-white/82 sm:text-base sm:leading-8">
                  My goal is to develop Dkarts.online into a trusted destination for unique and exciting products from around the world.
                </p>
                <p className="mx-auto mt-4 max-w-2xl text-sm leading-7 text-white/82 sm:text-base sm:leading-8">
                  I believe in continuous innovation, exploring new opportunities, and creating a shopping experience that brings happiness to customers.
                </p>
                <div className="mx-auto mt-8 max-w-2xl rounded-2xl border border-[#E6C57B]/25 bg-white/[0.06] px-6 py-6">
                  <p className="font-heading text-xl leading-relaxed text-white sm:text-2xl">&ldquo;This is not just about selling products. It&rsquo;s about bringing the world a little closer to home.&rdquo;</p>
                  <div className="mt-5 h-px w-16 bg-[#D6AD58]/60 mx-auto" />
                  <p className="mt-4 text-sm font-semibold tracking-wide text-[#E6C57B]">Karthick Saran</p>
                  <p className="mt-1 text-xs uppercase tracking-[0.18em] text-white/70">Founder &ndash; DKS Enterprises &amp; Dkarts.online</p>
                </div>
                <div className="mt-7 flex flex-col justify-center gap-3 sm:flex-row sm:flex-wrap sm:gap-4">
                  <Button as={Link} to="/shop" className="w-full !bg-[#E6C57B] !text-[#30201C] hover:!bg-white sm:w-auto">Explore the Collection <ArrowRight size={16} /></Button>
                  <Button as={Link} to="/contact" variant="secondary" className="w-full border-[#E6C57B]/50 bg-white/[0.06] text-white hover:bg-white hover:text-ink sm:w-auto">Get in Touch</Button>
                </div>
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="section-space bg-[#fbf7ef]">
        <div className="container-premium">
          <Reveal className="mx-auto max-w-2xl text-center">
            <p className="eyebrow">FAQs</p>
            <h2 className="mt-3 font-heading text-4xl font-semibold text-ink sm:text-5xl">A few helpful answers.</h2>
            <p className="mt-4 text-sm leading-7 text-muted sm:text-base">Quick details about Dkarts.online, our vision, and the founder behind the brand.</p>
          </Reveal>
          <div className="mx-auto mt-9 max-w-3xl space-y-3">
            {faqs.map((faq) => (
              <details key={faq.question} className="group rounded-2xl border border-line bg-white px-5 py-4 shadow-card open:border-accent/35 sm:px-6">
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 font-medium text-ink [&::-webkit-details-marker]:hidden">
                  {faq.question}
                  <ChevronDown size={18} className="shrink-0 text-accent transition-transform group-open:rotate-180" />
                </summary>
                <p className="mt-3 pr-7 text-sm leading-6 text-muted">{faq.answer}</p>
              </details>
            ))}
          </div>
        </div>
      </section>


      <section className="section-space">
        <div className="container-premium grid gap-6 md:grid-cols-[0.8fr_1.2fr] md:items-center">
          <div>
            <p className="eyebrow">Find Us</p>
            <h2 className="mt-3 font-heading text-3xl font-semibold text-ink sm:text-4xl">Visit D-KartS.</h2>
            <p className="mt-3 max-w-md text-sm leading-7 text-muted">We're based in Chennai, Tamil Nadu. View our location and get directions.</p>
          </div>
          <a href={`https://maps.google.com/?q=${encodeURIComponent(businessAddress)}`} target="_blank" rel="noreferrer" className="group flex items-start gap-4 rounded-2xl border border-accent/25 bg-white p-5 shadow-card transition hover:border-accent/50 hover:shadow-soft sm:p-6">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-accent"><MapPin size={22} /></span>
            <span><span className="block text-xs font-semibold uppercase tracking-[0.18em] text-accent">D-KartS Address</span><span className="mt-2 block text-sm leading-6 text-ink sm:text-base">{businessAddress}</span><span className="mt-3 inline-flex items-center gap-2 text-sm font-medium text-accent">Get directions <ArrowRight size={15} className="transition group-hover:translate-x-1" /></span></span>
          </a>
        </div>
      </section>
    </div>
  );
}
