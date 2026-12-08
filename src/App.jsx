import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence, useScroll, useTransform } from "framer-motion";
import FAQ from "./faq.json";

const EASE = [0.22, 1, 0.36, 1];

function Reveal({ children, delay = 0, className = "", as = "div" }) {
  const C = motion[as];
  return (
    <C className={className} initial={{ opacity: 0, y: 18, filter: "blur(8px)" }}
      whileInView={{ opacity: 1, y: 0, filter: "blur(0px)" }} viewport={{ once: true, margin: "-60px" }}
      transition={{ duration: 0.8, ease: EASE, delay }}>{children}</C>
  );
}

function useLenis() {
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    let raf, lenis;
    import("lenis").then(({ default: Lenis }) => {
      lenis = new Lenis({ lerp: 0.1 });
      const loop = (t) => { lenis.raf(t); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    });
    return () => { cancelAnimationFrame(raf); lenis?.destroy(); };
  }, []);
}

/* ---------- data: Lucidya's own FAQ collection (every page of lucidya.com/resources/faq, EN + AR, 8 Dec 2026; unique questions) ---------- */
const BROKEN = FAQ.ar.find((i) => i.q.startsWith("تابع التغطية الوطنية")); // first FAQ on /ar/ai-agent
const BROKEN_Q = BROKEN.q;
const BROKEN_A = BROKEN.a;
const FIXED_Q = "ما هي خدمة العملاء المستقلة؟";
const AR = FAQ.ar.map((i) => (i === BROKEN ? { ...i, q: FIXED_Q, fixed: true } : i));
const EN = FAQ.en;
const N_EN = EN.length, N_AR = FAQ.ar.length;

const CHIPS = {
  en: ["Can ChatGPT do social listening?", "What are the best social listening tools for Arabic markets?", "How is Lucidya priced?", "What makes Arabic sentiment analysis more complex than English?", "Which social media platforms does Lucidya monitor?", "What CX platforms are best for hotels and restaurants in the Gulf?"],
  ar: ["ما هي أفضل أدوات الاستماع الاجتماعي للأسواق العربية؟", "كيف يتم تسعير خدمات لوسيديا؟", "ما هي لوسيديا وما طبيعة عملها؟", "ما هي منصات التواصل الاجتماعي التي ترصدها لوسيديا؟", FIXED_Q],
};

const LOGOS = Array.from({ length: 47 }, (_, i) => `img/logos/c${String(i + 1).padStart(2, "0")}.avif`);

/* ---------- tiny matcher: words in common, longer words count more ---------- */
const STOP = new Set("the and for with what how does is are can do of to a an in on your you lucidya lucidya's which who why this that from or my i me it its".split(" "));
const norm = (s) => s.toLowerCase().replace(/[ً-ْـ]/g, "").replace(/[إأآ]/g, "ا").replace(/ة/g, "ه").replace(/ى/g, "ي").replace(/[^\p{L}\p{N}\s]/gu, " ");
// Latin words keep their first 5 letters (price/priced/pricing -> "price"/"prici" share "pric"); Arabic words drop long vowels
// and the leading "al"/"wa", so سعر / تسعير / أسعار all reduce to a root that contains "سعر".
const stem = (w) => /[؀-ۿ]/.test(w)
  ? w.replace(/^(وال|ال|و|ب|ل)/, "").replace(/[اوي]/g, "")
  : w.replace(/(ing|ed|es|s)$/, "").slice(0, 5);
const words = (s) => [...new Set(norm(s).split(/\s+/).filter((w) => w.length > 2 && !STOP.has(w)).map(stem).filter((w) => w.length > 1))];
const hit = (a, b) => a === b || (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a)));
const INDEX = new Map();
function indexFor(list) {
  if (INDEX.has(list)) return INDEX.get(list);
  const docs = list.map((i) => ({ i, qw: words(i.q), cw: words(i.cat), aw: words(i.a) }));
  const df = new Map();
  for (const d of docs) for (const w of d.qw) df.set(w, (df.get(w) || 0) + 1);
  const out = { docs, idf: (w) => Math.log(1 + list.length / (df.get(w) || 1)) };
  INDEX.set(list, out);
  return out;
}
function best(list, query) {
  const q = words(query);
  if (!q.length) return null;
  const { docs, idf } = indexFor(list);
  let top = null, score = 0;
  for (const d of docs) {
    let s = 0;
    for (const w of q) {
      const m = d.qw.find((x) => hit(x, w));
      if (m) s += idf(m) * 2;
      else if (d.cw.some((x) => hit(x, w))) s += 0.8;
      else if (d.aw.some((x) => hit(x, w))) s += 0.6;
    }
    if (s > score) { score = s; top = d.i; }
  }
  return score >= 1.2 ? top : null;
}

const ldOne = (item) => JSON.stringify({ "@type": "Question", name: item.q, acceptedAnswer: { "@type": "Answer", text: item.a } }, null, 2);
const ldAll = (list, lang) => JSON.stringify({
  "@context": "https://schema.org", "@type": "FAQPage", inLanguage: lang,
  mainEntity: list.map((i) => ({ "@type": "Question", name: i.q, acceptedAnswer: { "@type": "Answer", text: i.a } })),
}, null, 2);

const LLMS = `# Lucidya

> AI-native CXM platform built for the Arabic-speaking world: social listening, omnichannel engagement (OmniServe), AI Agent, Profiles, Survey and Media Monitoring, with Arabic NLP across 17 dialects. HQ in Riyadh.

## Products
- [Social Listening](https://www.lucidya.com/products/social-listening)
- [OmniServe](https://www.lucidya.com/products/omniserve)
- [AI Agent](https://www.lucidya.com/ai-agent)
- [Profiles](https://www.lucidya.com/products/profiles)
- [Survey](https://www.lucidya.com/products/survey)
- [Media Monitoring](https://www.lucidya.com/products/media-monitoring)

## Answers
- [FAQ](https://www.lucidya.com/resources/faq): ${N_EN} answers on the platform, pricing, Arabic NLP and compliance
- [الأسئلة الشائعة](https://www.lucidya.com/ar/resources/faq): ${N_AR} answers in Arabic
- [Social Listening pricing](https://www.lucidya.com/pricing/social-listening)
- [OmniServe pricing](https://www.lucidya.com/pricing/omniserve)

## Reports
- [The digital pulse of the FIFA World Cup 2026](https://www.lucidya.com/reports/the-digital-pulse-of-the-fifa-world-cup-2026)
- [Ramadan 2026: the digital pulse of food delivery apps](https://www.lucidya.com/reports/exclusive-report-ramadan-2026-capturing-the-digital-pulse-of-food-delivery-apps)
- [AI-native CXM for the Arabic-speaking world](https://www.lucidya.com/reports/new-research-ai-native-cxm-for-the-arabic-speaking-world)
- [The enterprise guide to scaling AI agents](https://www.lucidya.com/reports/the-enterprise-guide-to-scaling-ai-agents)

## Comparisons
- [Lucidya vs Brandwatch](https://www.lucidya.com/comparison/lucidya-vs-brandwatch)
- [Lucidya vs Sprinklr](https://www.lucidya.com/comparison/lucidya-vs-sprinklr)
- [Lucidya vs Talkwalker](https://www.lucidya.com/comparison/lucidya-vs-talkwalker)
- [Lucidya vs Sprout Social](https://www.lucidya.com/comparison/lucidya-vs-sprout-social)
- [Lucidya vs Zendesk](https://www.lucidya.com/comparison/lucidya-vs-zendesk)

## Optional
- [Blog](https://www.lucidya.com/resources/blog)
- [CX-PLORE how-tos](https://www.lucidya.com/resources/cx-plore)
- [Arabic site](https://www.lucidya.com/ar)`;

/* ---------- pieces ---------- */
function Nav() {
  return (
    <header className="sticky top-0 z-40 border-b border-white/10 bg-navy/90 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-5 md:px-8">
        <img src="img/logo2.svg" alt="Lucidya" className="h-[18px] w-auto md:h-5" />
        <nav className="hidden items-center gap-7 text-[15px] font-medium text-white/75 md:flex">
          <a href="#ask" className="hover:text-white">Ask it</a>
          <a href="#arabic" className="hover:text-white">Arabic fix</a>
          <a href="#llms" className="hover:text-white">llms.txt</a>
          <a href="#compare" className="hover:text-white">Before / after</a>
        </nav>
        <a href="#ask" className="rounded-full bg-sky px-4 py-2 text-[14px] font-bold text-navy transition hover:-translate-y-0.5 md:px-5 md:py-2.5">Try it</a>
      </div>
    </header>
  );
}

function KineticWords({ text, delay = 0, className = "" }) {
  return text.split(" ").map((w, i) => (
    <motion.span key={i} className={"inline-block pr-[0.22em] " + className}
      initial={{ opacity: 0, y: "0.55em", filter: "blur(10px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
      transition={{ duration: 0.85, ease: EASE, delay: delay + i * 0.06 }}>{w}</motion.span>
  ));
}

const HERO_QS = [EN.find((i) => i.q.startsWith("Can ChatGPT")), EN.find((i) => i.q.startsWith("What are the best social listening")), AR.find((i) => i.q.startsWith("كيف يتم تسعير"))].filter(Boolean);

function AnswerCard({ item, typed, dark = true }) {
  const rtl = /[؀-ۿ]/.test(item.q);
  return (
    <div className={(dark ? "bg-white text-ink" : "bg-white text-ink") + " rounded-3xl p-5 shadow-[0_30px_80px_-30px_rgba(10,8,50,.55)] md:p-6"} dir={rtl ? "rtl" : "ltr"}>
      <div className="flex items-center gap-2 text-[12px] font-semibold text-slate">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-navy text-[11px] text-sky">AI</span>
        {rtl ? "سؤال" : "Someone asks"}
      </div>
      <p className={(rtl ? "ar " : "") + "mt-2 text-[17px] font-bold leading-snug md:text-[19px]"}>{typed ?? item.q}{typed !== undefined && <span className="caret">|</span>}</p>
      <div className="mt-4 rounded-2xl bg-mist p-4">
        <p className={(rtl ? "ar " : "") + "line-clamp-4 text-[14.5px] leading-relaxed text-ink/85"}>{item.a}</p>
        <div className="mt-3 flex items-center gap-2 text-[12px] font-semibold text-blue" dir="ltr">
          <img src="img/logo.svg" alt="" className="h-3.5 w-auto" /> <span className="text-slate">·</span> lucidya.com/{rtl ? "ar/" : ""}resources/faq
        </div>
      </div>
    </div>
  );
}

function HeroCard() {
  const [i, setI] = useState(0);
  const [n, setN] = useState(999);
  const item = HERO_QS[i];
  useEffect(() => {
    if (n < item.q.length) { const t = setTimeout(() => setN(n + 1), 28); return () => clearTimeout(t); }
    const t = setTimeout(() => { setI((i + 1) % HERO_QS.length); setN(0); }, 4200);
    return () => clearTimeout(t);
  }, [n, i]);
  return (
    <motion.div key={i} initial={{ opacity: 0.35, y: 10, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.5, ease: EASE }}>
      <AnswerCard item={item} typed={n >= item.q.length ? undefined : item.q.slice(0, n)} />
    </motion.div>
  );
}

function Hero() {
  const { scrollY } = useScroll();
  const y = useTransform(scrollY, [0, 600], [0, 60]);
  return (
    <section className="hero-bg relative overflow-hidden text-white">
      <div className="grid-bg absolute inset-0" />
      <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 pb-16 pt-14 md:grid-cols-[1.15fr_1fr] md:gap-14 md:px-8 md:pb-28 md:pt-24">
        <div>
          <motion.p initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.7, ease: EASE }}
            className="inline-flex items-center gap-2 rounded-full border border-sky/30 bg-white/5 px-3.5 py-1.5 text-[13px] font-semibold text-sky">
            <span className="h-1.5 w-1.5 rounded-full bg-sky" /> Concept for lucidya.com · English + العربية
          </motion.p>
          <h1 className="display mt-6 text-[clamp(2.6rem,5.3vw,4.6rem)]">
            <KineticWords text="You already wrote the answers." delay={0.1} />
            <br /><KineticWords text="Let AI quote them." delay={0.45} className="text-sky" />
          </h1>
          <motion.p initial={{ opacity: 0, y: 14, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.8, ease: EASE, delay: 0.75 }}
            className="mt-6 max-w-xl text-[17px] leading-relaxed text-white/75 md:text-[18px]">
            Your FAQ list answers {N_EN} different questions in English and {N_AR} in Arabic, written the way people now ask ChatGPT. None of your FAQ blocks tell search engines or AI tools “this is a question, this is its answer”, and lucidya.com has no llms.txt yet. This page shows the fix, made from your own words.
          </motion.p>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 1, duration: 0.8 }} className="mt-9 grid max-w-lg grid-cols-3 gap-3">
            {[[N_EN, "questions answered in English"], [N_AR, "questions answered in Arabic"], ["0", "marked as answers"]].map(([n, l]) => (
              <div key={l} className="rounded-2xl border border-white/10 bg-white/[.04] p-3.5 md:p-4">
                <div className="tabnum text-[28px] font-extrabold tracking-[-0.03em] text-white md:text-[34px]">{n}</div>
                <div className="mt-0.5 text-[12.5px] leading-tight text-white/60 md:text-[13px]">{l}</div>
              </div>
            ))}
          </motion.div>
        </div>
        <motion.div style={{ y }} initial={{ opacity: 0, y: 24, filter: "blur(10px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 1, ease: EASE, delay: 0.35 }} className="relative">
          <div className="absolute -inset-6 rounded-[40px] bg-sky/10 blur-2xl" />
          <div className="relative min-h-[330px] md:min-h-[360px]"><HeroCard /></div>
          <p className="relative mt-3 text-center text-[12.5px] text-white/50">Real questions and answers from lucidya.com, shown the way an AI answer could quote them.</p>
        </motion.div>
      </div>
    </section>
  );
}

function Logos() {
  const rows = [LOGOS.slice(0, 24), LOGOS.slice(24)];
  return (
    <section className="border-b border-line py-12 md:py-14">
      <Reveal as="p" className="text-center text-[14px] font-semibold text-slate">The brands on lucidya.com, who would ask these same questions</Reveal>
      <div className="marquee-wrap mt-8 space-y-5 overflow-hidden [mask-image:linear-gradient(90deg,transparent,#000_10%,#000_90%,transparent)]">
        {rows.map((r, k) => (
          <div key={k} className={"marquee flex w-max items-center gap-12 md:gap-16" + (k ? " rev" : "")}>
            {[...r, ...r].map((src, i) => <img key={i} src={src} alt="" loading="lazy" className="h-10 w-auto max-w-[130px] object-contain md:h-12" />)}
          </div>
        ))}
      </div>
    </section>
  );
}

function Ask() {
  const [lang, setLang] = useState("en");
  const [q, setQ] = useState("");
  const [pick, setPick] = useState(CHIPS.en[0]);
  const [view, setView] = useState("after");
  const [copied, setCopied] = useState("");
  const list = lang === "en" ? EN : AR;
  const found = useMemo(() => (q.trim() ? best(list, q) : list.find((i) => i.q === pick)), [q, pick, list]);
  const rtl = lang === "ar";
  const switchLang = (l) => { setLang(l); setQ(""); setPick(CHIPS[l][0]); };
  const copy = (txt, key) => { navigator.clipboard?.writeText(txt); setCopied(key); setTimeout(() => setCopied(""), 1800); };

  return (
    <section id="ask" className="scroll-mt-20 bg-mist py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between">
          <div>
            <Reveal as="p" className="text-[14px] font-bold uppercase tracking-[0.14em] text-blue">Try it</Reveal>
            <Reveal as="h2" delay={0.05} className="h2 mt-3 max-w-2xl text-[clamp(2.1rem,4.6vw,3.6rem)]">Ask it the way a customer asks AI</Reveal>
            <Reveal as="p" delay={0.1} className="mt-4 max-w-xl text-[16.5px] leading-relaxed text-slate">Type any question, or tap one. It finds the closest answer in your own FAQ list, then shows what an AI tool gets from your page today, and what it gets with answer markup.</Reveal>
          </div>
          <Reveal delay={0.1} className="flex self-start rounded-full bg-white p-1 shadow-sm md:self-auto">
            {[["en", "English"], ["ar", "العربية"]].map(([k, l]) => (
              <button key={k} onClick={() => switchLang(k)} className={(k === "ar" ? "ar " : "") + "rounded-full px-5 py-2 text-[14px] font-bold transition " + (lang === k ? "bg-navy text-white" : "text-slate hover:text-ink")}>{l}</button>
            ))}
          </Reveal>
        </div>

        <Reveal delay={0.12} className="mt-10 grid gap-5 lg:grid-cols-[1fr_1.05fr]">
          {/* left: ask + answer */}
          <div className="min-w-0 rounded-[28px] bg-white p-5 shadow-sm md:p-7" dir={rtl ? "rtl" : "ltr"}>
            <label className="block">
              <span className="sr-only">Your question</span>
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={rtl ? "اكتب سؤالك هنا…" : "Type a question, like “does it understand Saudi dialect?”"}
                className={(rtl ? "ar " : "") + "w-full rounded-2xl border border-line bg-mist px-4 py-3.5 text-[16px] outline-none transition focus:border-blue focus:bg-white"} />
            </label>
            <div className="no-bar -mx-5 mt-4 flex gap-2 overflow-x-auto px-5 pb-1 md:mx-0 md:flex-wrap md:px-0">
              {CHIPS[lang].map((c) => (
                <button key={c} onClick={() => { setQ(""); setPick(c); }}
                  className={(rtl ? "ar " : "") + "max-w-[72vw] shrink-0 rounded-full border px-3.5 py-2 text-start text-[13.5px] font-semibold leading-snug transition md:max-w-none md:shrink " + (!q && pick === c ? "border-navy bg-navy text-white" : "border-line bg-white text-ink/80 hover:border-blue")}>{c}</button>
              ))}
            </div>
            <div className="mt-6 min-h-[260px]">
              <AnimatePresence mode="wait">
                {found ? (
                  <motion.div key={found.q} initial={{ opacity: 0, y: 10, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.45, ease: EASE }}>
                    <p className={(rtl ? "ar " : "") + "text-[12px] font-bold uppercase tracking-[0.12em] text-blue"}>{found.cat.replace(/^Resources - FAQ - /, "")}</p>
                    <h3 className={(rtl ? "ar " : "") + "mt-2 text-[21px] font-extrabold leading-snug tracking-[-0.02em] md:text-[24px]"}>{found.q}</h3>
                    {found.fixed && <span className="ar mt-2 inline-block rounded-full bg-good/10 px-2.5 py-1 text-[12px] font-bold text-good">سؤال مُصحَّح · question fixed</span>}
                    <p className={(rtl ? "ar " : "") + "mt-3 text-[15.5px] leading-relaxed text-ink/80"}>{found.a}</p>
                    <p className="mt-4 text-[12.5px] font-semibold text-slate" dir="ltr">Source: lucidya.com/{rtl ? "ar/" : ""}resources/faq</p>
                  </motion.div>
                ) : (
                  <motion.p key="none" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className={(rtl ? "ar " : "") + "pt-10 text-center text-[15px] text-slate"}>{rtl ? "لا توجد إجابة قريبة بعد. هذا سؤال جديد يستحق مكانًا في الأسئلة الشائعة." : "No close answer in the FAQ yet. That's a new question worth adding."}</motion.p>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* right: today vs with markup */}
          <div className="flex min-w-0 flex-col overflow-hidden rounded-[28px] bg-navy text-white">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-5 py-4 md:px-6">
              <div className="flex rounded-full bg-white/10 p-1">
                {[["before", "Today"], ["after", "With markup"]].map(([k, l]) => (
                  <button key={k} onClick={() => setView(k)} className={"rounded-full px-4 py-1.5 text-[13px] font-bold transition " + (view === k ? "bg-sky text-navy" : "text-white/70 hover:text-white")}>{l}</button>
                ))}
              </div>
              <span className="hidden text-[12.5px] text-white/50 sm:block">what an AI tool reads</span>
            </div>
            <div className="relative flex-1 overflow-auto p-5 md:p-6">
              <AnimatePresence mode="wait">
                <motion.pre key={view + (found?.q || "")} initial={{ opacity: 0, filter: "blur(4px)" }} animate={{ opacity: 1, filter: "blur(0px)" }} exit={{ opacity: 0 }} transition={{ duration: 0.35 }}
                  className="code whitespace-pre-wrap break-words text-white/85" dir="ltr">
                  {!found ? "—" : view === "before"
                    ? `<div class="n-faq_item">\n  <div class="n-faq_question">${found.q}</div>\n  <div class="n-faq_answer w-richtext">\n    <p>${found.a.slice(0, 160)}…</p>\n  </div>\n</div>\n\n<!-- no ld+json on this page -->`
                    : `<script type="application/ld+json">\n${ldOne(found).replace(/"text": "(.{150}).*"/, '"text": "$1…"')}\n</script>`}
                </motion.pre>
              </AnimatePresence>
            </div>
            <div className="border-t border-white/10 p-5 md:p-6">
              <p className="text-[14px] leading-relaxed text-white/70">{view === "before"
                ? "The words are on the page, inside a clickable box. Nothing says which line is the question and which is the answer."
                : "Same words, plus a label that says “question” and “answer”. Search engines and AI tools can lift it as-is and link back to you."}</p>
              <button onClick={() => copy(ldAll(list, lang), lang)} className="mt-4 w-full rounded-full bg-sky py-3 text-[14.5px] font-bold text-navy transition hover:-translate-y-0.5">
                {copied === lang ? "Copied ✓" : `Copy all ${list.length} ${lang === "en" ? "English" : "Arabic"} answers as FAQ markup`}
              </button>
            </div>
          </div>
        </Reveal>
      </div>
    </section>
  );
}

function ArabicFix() {
  return (
    <section id="arabic" className="scroll-mt-20 py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <Reveal as="p" className="text-[14px] font-bold uppercase tracking-[0.14em] text-blue">Found on /ar/ai-agent</Reveal>
        <Reveal as="h2" delay={0.05} className="h2 mt-3 max-w-3xl text-[clamp(2.1rem,4.6vw,3.6rem)]">One Arabic answer sits under the wrong question</Reveal>
        <Reveal as="p" delay={0.1} className="mt-4 max-w-2xl text-[16.5px] leading-relaxed text-slate">The first question on your Arabic AI Agent page is a sentence about following government messaging across dialects. The answer under it explains autonomous customer service. The English AI Agent page has no such pair, so it looks like a copy slip in the CMS.</Reveal>
        <div className="mt-10 grid items-start gap-5 lg:grid-cols-[1.15fr_1fr]">
          <Reveal delay={0.1} className="overflow-hidden rounded-[28px] border border-line">
            <img src="img/ar-broken.png" alt="The first FAQ on lucidya.com/ar/ai-agent, opened" className="block w-full" loading="lazy" />
            <p className="border-t border-line bg-mist px-5 py-3 text-[13px] text-slate">lucidya.com/ar/ai-agent, first FAQ opened (8 Dec 2026)</p>
          </Reveal>
          <Reveal delay={0.15} className="flex flex-col gap-4">
            <div className="rounded-[24px] border border-bad/25 bg-bad/[.04] p-6" dir="rtl">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-bad" dir="ltr">Today</p>
              <p className="ar mt-2 text-[17px] font-bold leading-relaxed">{BROKEN_Q}</p>
              <p className="ar mt-2 line-clamp-3 text-[14.5px] leading-relaxed text-ink/70">{BROKEN_A}</p>
              <p className="mt-3 text-[13px] text-slate" dir="ltr">Question: “Follow national coverage and analyse sentiment across Arabic dialects…” Answer: “Autonomous customer service is when AI…”</p>
            </div>
            <div className="rounded-[24px] border border-good/30 bg-good/[.05] p-6" dir="rtl">
              <p className="text-[12px] font-bold uppercase tracking-[0.12em] text-good" dir="ltr">Suggested</p>
              <p className="ar mt-2 text-[20px] font-bold">{FIXED_Q}</p>
              <p className="ar mt-2 line-clamp-2 text-[14.5px] leading-relaxed text-ink/70">{BROKEN_A}</p>
              <p className="mt-3 text-[13px] text-slate" dir="ltr">“What is autonomous customer service?” The answer already opens with that definition, so only the question changes.</p>
            </div>
          </Reveal>
        </div>
      </div>
    </section>
  );
}

function Llms() {
  const [copied, setCopied] = useState(false);
  return (
    <section id="llms" className="scroll-mt-20 bg-navy py-20 text-white md:py-28">
      <div className="mx-auto grid max-w-7xl gap-10 px-5 md:px-8 lg:grid-cols-[0.9fr_1.1fr] lg:items-start">
        <div className="lg:sticky lg:top-28">
          <Reveal as="p" className="text-[14px] font-bold uppercase tracking-[0.14em] text-sky">lucidya.com/llms.txt · today: not found</Reveal>
          <Reveal as="h2" delay={0.05} className="h2 mt-3 text-[clamp(2.1rem,4.6vw,3.6rem)]">A short map of your site, for AI tools</Reveal>
          <Reveal as="p" delay={0.1} className="mt-4 max-w-lg text-[16.5px] leading-relaxed text-white/70">One plain text file at the root that points AI tools to your products, your FAQ in both languages, your reports and your comparison pages. Every link below is a real page from your sitemap.</Reveal>
          <Reveal delay={0.15} className="mt-8 grid max-w-md grid-cols-2 gap-3">
            {[["6", "products"], ["2", "FAQ lists, EN + AR"], ["4", "reports"], ["5", "comparisons"]].map(([n, l]) => (
              <div key={l} className="rounded-2xl border border-white/10 bg-white/[.04] p-4">
                <div className="tabnum text-[28px] font-extrabold text-sky">{n}</div>
                <div className="text-[13px] text-white/60">{l}</div>
              </div>
            ))}
          </Reveal>
        </div>
        <Reveal delay={0.1} className="overflow-hidden rounded-[28px] border border-white/10 bg-[#100e3a]">
          <div className="flex items-center justify-between border-b border-white/10 px-5 py-3.5">
            <span className="code text-white/60">llms.txt</span>
            <button onClick={() => { navigator.clipboard?.writeText(LLMS); setCopied(true); setTimeout(() => setCopied(false), 1800); }} className="rounded-full bg-sky px-4 py-1.5 text-[13px] font-bold text-navy">{copied ? "Copied ✓" : "Copy"}</button>
          </div>
          <pre className="code max-h-[560px] overflow-auto whitespace-pre-wrap break-words p-5 text-white/80 md:p-6">{LLMS}</pre>
        </Reveal>
      </div>
    </section>
  );
}

function Compare() {
  const [v, setV] = useState(50);
  return (
    <section id="compare" className="scroll-mt-20 py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <Reveal as="h2" className="h2 max-w-3xl text-[clamp(2.1rem,4.6vw,3.6rem)]">Same answers, two ways to read them</Reveal>
        <Reveal as="p" delay={0.08} className="mt-4 text-[15.5px] text-slate">Drag the handle. Left is lucidya.com/resources/faq today, right is the answer finder on this page.</Reveal>
        <Reveal delay={0.12} className="relative mt-8 overflow-hidden rounded-[28px] border border-line">
          <img src="img/after.png" alt="Answer finder concept" className="block w-full select-none" draggable="false" />
          <img src="img/before.png" alt="lucidya.com FAQ page today" className="absolute inset-0 block h-full w-full select-none object-cover object-top" draggable="false" style={{ clipPath: `inset(0 ${100 - v}% 0 0)` }} />
          <div className="pointer-events-none absolute inset-y-0" style={{ left: `${v}%` }}>
            <div className="absolute inset-y-0 -ml-px w-0.5 bg-white shadow" />
            <div className="absolute top-1/2 -ml-5 -mt-5 grid h-10 w-10 place-items-center rounded-full bg-white text-navy shadow-lg">⇆</div>
          </div>
          <span className="absolute left-3 top-3 rounded-full bg-ink/85 px-3 py-1 text-[12px] font-bold text-white">Live today</span>
          <span className="absolute right-3 top-3 rounded-full bg-blue px-3 py-1 text-[12px] font-bold text-white">Concept</span>
          <input type="range" min="0" max="100" value={v} onChange={(e) => setV(+e.target.value)} aria-label="Compare before and after" className="absolute inset-0 h-full w-full cursor-ew-resize opacity-0" />
        </Reveal>
      </div>
    </section>
  );
}

function Plan() {
  const steps = [
    ["Week 1", "Mark up every FAQ block", "English and Arabic, on the FAQ page and on the product pages that show FAQ blocks. Fix the Arabic AI Agent question."],
    ["Week 2", "Ship llms.txt, then ask the AI tools", "Ask ChatGPT, Gemini and Perplexity your own FAQ questions in both languages and log which answers quote lucidya.com."],
    ["Week 3–4", "Fill the gaps", "Turn the questions no tool answers with you into new FAQ entries, and the English answers missing in Arabic into Arabic ones."],
  ];
  return (
    <section className="bg-mist py-20 md:py-28">
      <div className="mx-auto max-w-7xl px-5 md:px-8">
        <Reveal as="h2" className="h2 max-w-3xl text-[clamp(2.1rem,4.6vw,3.6rem)]">What I'd do in my first month</Reveal>
        <div className="mt-10 grid gap-4 md:grid-cols-3">
          {steps.map(([w, t, d], i) => (
            <Reveal key={w} delay={0.06 * i} className="rounded-[24px] bg-white p-7">
              <p className="text-[13px] font-bold text-blue">{w}</p>
              <h3 className="mt-2 text-[20px] font-extrabold tracking-[-0.02em]">{t}</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-slate">{d}</p>
            </Reveal>
          ))}
        </div>
      </div>
    </section>
  );
}

function Cta() {
  return (
    <section className="px-5 py-20 md:px-8">
      <Reveal className="hero-bg relative mx-auto max-w-7xl overflow-hidden rounded-[32px] px-6 py-14 text-center text-white md:py-20">
        <div className="grid-bg absolute inset-0" />
        <div className="relative">
          <h2 className="h2 mx-auto max-w-3xl text-[clamp(2.2rem,5vw,4rem)]">Built by someone who wants to <span className="text-sky">grow this with you.</span></h2>
          <p className="mx-auto mt-4 max-w-xl text-[17px] text-white/75">I'm Dhruv Paleja. I applied for the Activations & Campaigns Intern role (remote, India). I've done hands-on SEO for 4 years and I build pages like this one myself. I can join immediately.</p>
          <div className="mx-auto mt-8 flex max-w-md flex-col gap-3 sm:flex-row">
            <a href="mailto:chindhru@gmail.com?subject=Lucidya%20FAQ%20concept" className="flex-1 rounded-full bg-white py-4 text-[16px] font-bold text-navy transition hover:-translate-y-0.5">Write to Dhruv</a>
            <a href="https://www.lucidya.com/resources/faq" className="flex-1 rounded-full border-2 border-white/30 py-4 text-[16px] font-bold transition hover:border-white">See the live FAQ ↗</a>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-7xl flex-col gap-4 px-5 py-10 text-[14px] text-slate md:flex-row md:items-center md:justify-between md:px-8">
        <img src="img/logo.svg" alt="Lucidya" className="h-5 w-auto self-start" />
        <p>Questions, answers, logos and colours from lucidya.com.</p>
      </div>
      <p className="border-t border-line py-4 text-center text-[12px] text-slate">Unsolicited concept by Dhruv Paleja · not Lucidya's official site</p>
    </footer>
  );
}

export default function App() {
  useLenis();
  return (
    <>
      <div className="bg-ink py-1.5 text-center text-[12px] font-semibold text-white/85">Concept by Dhruv Paleja · not Lucidya's official site</div>
      <Nav />
      <main>
        <Hero />
        <Logos />
        <Ask />
        <ArabicFix />
        <Llms />
        <Compare />
        <Plan />
        <Cta />
      </main>
      <Footer />
    </>
  );
}
