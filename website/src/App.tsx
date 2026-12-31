import React, { useEffect, useState } from 'react';
import {
  ShieldCheck,
  Cpu,
  Lock,
  Download,
  ArrowRight,
  FileText,
  Layers,
  Database,
  Sparkles,
  CheckCircle2,
  ChevronDown,
  Mail,
  Phone,
  Instagram,
  Github,
  Monitor,
  Server,
  X,
  Activity,
  MessageSquare,
  Sliders,
  HardDrive,
  AlertCircle,
  Send,
} from 'lucide-react';

const GDRIVE_FILE_ID = '1XSjSwlexNSCtk4SECmIWyweIKvd_jA93';
const DIRECT_DOWNLOAD_URL = `https://drive.usercontent.google.com/download?id=${GDRIVE_FILE_ID}&export=download&confirm=t`;

const PIPELINE_CARDS = [
  {
    num: '01',
    icon: FileText,
    title: 'Multi-Format Document Ingestion',
    desc: 'Import PDF, DOCX, TXT, and Markdown files. Repeating headers, footers, and noise are stripped while keeping page numbers and clause hierarchy.',
  },
  {
    num: '02',
    icon: Layers,
    title: 'Adaptive Knowledge Extraction',
    desc: 'Instead of blind character splitting, Tuner.ai identifies definitions, policies, procedures, exceptions, and numerical limits before generating JSONL.',
  },
  {
    num: '03',
    icon: Database,
    title: 'Verified Training Dataset',
    desc: 'Generates multi-task chat examples (factual, procedural, conditional, abstention) and scores grounding against your source text before approval.',
  },
  {
    num: '04',
    icon: Activity,
    title: 'Hardware Check & VRAM Control',
    desc: 'Inspects CUDA GPU memory, system RAM, and disk space. Includes a one-click Free VRAM button so training never collides with chat inference.',
  },
  {
    num: '05',
    icon: Cpu,
    title: 'Background QLoRA Fine-Tuning',
    desc: 'Trains 4-bit QLoRA adapters in a supervised local worker with live loss charts, checkpoints, and optional lid-closed background execution.',
  },
  {
    num: '06',
    icon: MessageSquare,
    title: 'Adapter-Pinned Chat Workspace',
    desc: 'Chat with your fine-tuned adapter or compare against the base model, complete with persistent chat history, Edit, Rerun, and Copy controls.',
  },
];

const FAQS = [
  {
    q: 'Do I need Python, Conda, or Node.js installed to run Tuner.ai?',
    a: 'No. Tuner.ai-Setup.exe is a self-contained Windows 10/11 x64 installer. It bundles the frozen Python backend, PyTorch runtime, and native PyWebView desktop window in one package.',
  },
  {
    q: 'Does clicking Download open another website or upload my data?',
    a: 'Clicking Download starts downloading Tuner.ai-Setup.exe directly in your current browser tab. Once installed, all document parsing, dataset generation, fine-tuning, and chat inference run 100% offline on your machine.',
  },
  {
    q: 'Why does Tuner.ai extract Knowledge Units before creating JSONL?',
    a: 'Naive chunk-to-template conversion repeats the same answer across formats and causes models to memorize boilerplate. Extracting structured rules, conditions, and procedures first produces diverse, non-repetitive, source-grounded training pairs.',
  },
  {
    q: 'Can I train models on a 4 GB or 6 GB laptop GPU?',
    a: 'Yes. Tuner.ai automatically detects your GPU VRAM (e.g., RTX 3050 6 GB), recommends safe 4-bit QLoRA settings, lets you free chat VRAM with one click, and supports supervised background training even when the laptop lid is closed.',
  },
];

function useScrollReveal(dep: string) {
  useEffect(() => {
    const els = document.querySelectorAll('.reveal');
    const obs = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            entry.target.classList.add('is-visible');
            obs.unobserve(entry.target);
          }
        });
      },
      { threshold: 0.1 },
    );
    els.forEach((el) => obs.observe(el));
    return () => obs.disconnect();
  }, [dep]);
}

export default function App() {
  const [page, setPage] = useState<'home' | 'contact'>(() =>
    window.location.pathname === '/contact' ? 'contact' : 'home',
  );
  const [openFaq, setOpenFaq] = useState<number>(0);
  const [downloading, setDownloading] = useState<boolean>(false);
  const [formName, setFormName] = useState<string>('');
  const [formEmail, setFormEmail] = useState<string>('');
  const [formSubject, setFormSubject] = useState<string>('');
  const [formMessage, setFormMessage] = useState<string>('');

  useScrollReveal(page);

  useEffect(() => {
    const onPopState = () => {
      setPage(window.location.pathname === '/contact' ? 'contact' : 'home');
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigateHomeSection = (e: React.MouseEvent, sectionId: string) => {
    if (page !== 'home') {
      e.preventDefault();
      window.history.pushState({}, '', `/#${sectionId}`);
      setPage('home');
      window.setTimeout(() => {
        document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth' });
      }, 60);
    }
  };

  const openContact = (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    if (window.location.pathname !== '/contact') {
      window.history.pushState({}, '', '/contact');
    }
    setPage('contact');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSendInquiry = (e: React.FormEvent) => {
    e.preventDefault();
    const subject = encodeURIComponent(
      formSubject.trim() || 'Tuner.ai Deployment Question',
    );
    const body = encodeURIComponent(
      `Name: ${formName.trim() || 'N/A'}\nEmail: ${formEmail.trim() || 'N/A'}\n\n${formMessage.trim()}`,
    );
    window.location.href = `mailto:info.logivaultai@gmail.com?subject=${subject}&body=${body}`;
  };

  const handleDirectDownload = (e: React.MouseEvent<HTMLAnchorElement | HTMLButtonElement>) => {
    e.preventDefault();
    setDownloading(true);
    window.location.href = DIRECT_DOWNLOAD_URL;
  };

  return (
    <div className="dot-grid-canvas min-h-screen flex flex-col">
      {/* Floating Glass Navbar */}
      <div className="sticky top-3 z-40 px-4 sm:px-6 pt-2">
        <header className="glass-nav max-w-6xl mx-auto rounded-2xl px-4 sm:px-5 py-2.5 flex items-center justify-between gap-4">
          <a
            href="#overview"
            onClick={(e) => navigateHomeSection(e, 'overview')}
            className="flex items-center gap-2.5 shrink-0"
          >
            <img
              src="/Tuner.ai-logo.png"
              alt="Tuner.ai"
              className="h-8 w-8 rounded-lg object-cover shadow-xs"
            />
            <span className="text-[17px] font-bold tracking-tight text-slate-900">
              Tuner.ai
            </span>
          </a>

          <nav className="hidden md:flex items-center gap-7 text-[13.5px] font-medium text-slate-600">
            <a
              href="#overview"
              onClick={(e) => navigateHomeSection(e, 'overview')}
              className="hover:text-slate-950 transition-colors"
            >
              Studio
            </a>
            <a
              href="#dataset-engine"
              onClick={(e) => navigateHomeSection(e, 'dataset-engine')}
              className="hover:text-slate-950 transition-colors"
            >
              Dataset Engine
            </a>
            <a
              href="#pipeline"
              onClick={(e) => navigateHomeSection(e, 'pipeline')}
              className="hover:text-slate-950 transition-colors"
            >
              Pipeline
            </a>
            <a
              href="#architecture"
              onClick={(e) => navigateHomeSection(e, 'architecture')}
              className="hover:text-slate-950 transition-colors"
            >
              Architecture
            </a>
            <a
              href="#faq"
              onClick={(e) => navigateHomeSection(e, 'faq')}
              className="hover:text-slate-950 transition-colors"
            >
              FAQ
            </a>
            <button
              type="button"
              onClick={openContact}
              className={`transition-colors cursor-pointer ${
                page === 'contact'
                  ? 'text-[#0b57d0] font-semibold border-b-2 border-[#0b57d0] pb-0.5'
                  : 'hover:text-slate-950'
              }`}
            >
              Contact
            </button>
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <span className="hidden lg:inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1 text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              Windows x64
            </span>
            <button
              type="button"
              onClick={handleDirectDownload}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0b57d0] hover:bg-[#0947ad] text-white text-[13px] font-semibold px-4 py-2 shadow-sm transition-all cursor-pointer active:scale-[0.98]"
            >
              <Download className="w-3.5 h-3.5" />
              {downloading ? 'Starting…' : 'Download'}
            </button>
          </div>
        </header>
      </div>

      {/* Same-tab Download Toast */}
      {downloading && (
        <div className="fixed bottom-5 right-5 z-50 max-w-sm glass-card rounded-2xl p-4 border-blue-200/90 shadow-lg">
          <div className="flex items-start gap-3">
            <div className="h-8 w-8 rounded-xl bg-blue-50 text-[#0b57d0] flex items-center justify-center shrink-0">
              <Download className="w-4 h-4 animate-bounce" />
            </div>
            <div className="text-[12.5px] leading-relaxed text-slate-700">
              <p className="font-semibold text-slate-900">
                Downloading Tuner.ai-Setup.exe
              </p>
              <p className="text-slate-500 mt-0.5">
                Transferring directly in this browser session (2.62 GB). If it doesn&apos;t start within a few seconds,{' '}
                <a
                  href={DIRECT_DOWNLOAD_URL}
                  download="Tuner.ai-Setup.exe"
                  className="text-[#0b57d0] font-semibold underline"
                >
                  click here
                </a>
                .
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDownloading(false)}
              className="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
              aria-label="Dismiss download notice"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {page === 'contact' ? (
        <main className="flex-1 max-w-5xl w-full mx-auto px-4 sm:px-6 pt-12 pb-20">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50/75 px-3.5 py-1 text-[11px] font-bold tracking-wider text-[#0b57d0] uppercase">
              GET IN TOUCH
            </span>
            <h1 className="mt-4 text-4xl sm:text-[44px] font-extrabold tracking-tight text-slate-950">
              Contact LogiVault AI
            </h1>
            <p className="mt-3 text-[15px] text-slate-600 leading-relaxed">
              Have questions regarding Tuner.ai offline fine-tuning, hardware requirements,
              or enterprise local integrations? Send us an inquiry below.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* Left Column: Direct Channels + Enterprise Card */}
            <div className="lg:col-span-5 space-y-6">
              <div className="glass-card rounded-3xl p-6">
                <h2 className="text-[18px] font-bold text-slate-950">Direct Channels</h2>

                <div className="mt-5 space-y-4">
                  <div className="flex items-center gap-3.5">
                    <div className="h-10 w-10 rounded-xl bg-blue-50 text-[#0b57d0] flex items-center justify-center shrink-0">
                      <Mail className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-[10.5px] font-bold tracking-wider text-slate-400 uppercase">
                        PRIMARY EMAIL
                      </div>
                      <a
                        href="mailto:info.logivaultai@gmail.com"
                        className="text-[14px] font-semibold text-slate-900 hover:text-[#0b57d0] transition-colors"
                      >
                        info.logivaultai@gmail.com
                      </a>
                    </div>
                  </div>

                  <div className="flex items-center gap-3.5">
                    <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                      <Phone className="w-4 h-4" />
                    </div>
                    <div>
                      <div className="text-[10.5px] font-bold tracking-wider text-slate-400 uppercase">
                        DIRECT PHONE
                      </div>
                      <a
                        href="tel:+918220122805"
                        className="text-[14px] font-semibold text-slate-900 hover:text-[#0b57d0] transition-colors"
                      >
                        +91 8220122805
                      </a>
                    </div>
                  </div>
                </div>

                <a
                  href="mailto:info.logivaultai@gmail.com"
                  className="mt-6 w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ad] text-white text-[12.5px] font-bold tracking-wide uppercase py-3 shadow-sm transition-all"
                >
                  <Mail className="w-4 h-4" />
                  MAIL US DIRECTLY
                </a>
              </div>

              <div className="glass-card rounded-3xl p-6">
                <div className="text-[10.5px] font-bold tracking-wider text-emerald-700 uppercase">
                  ENTERPRISE &amp; EMBEDDED
                </div>
                <h3 className="mt-1.5 text-[16.5px] font-bold text-slate-950">
                  Custom Offline AI Integrations
                </h3>
                <p className="mt-2 text-[13.5px] text-slate-600 leading-relaxed">
                  Interested in custom quantized local models, proprietary air-gapped QLoRA
                  pipelines, or multi-seat on-premise fine-tuning deployments for your
                  organization? Mention your use case in your message.
                </p>
              </div>
            </div>

            {/* Right Column: Send a Message Form */}
            <div className="lg:col-span-7">
              <form onSubmit={handleSendInquiry} className="glass-card rounded-3xl p-6 sm:p-8">
                <h2 className="text-[19px] font-bold text-slate-950">Send a Message</h2>

                <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label className="block text-[10.5px] font-bold tracking-wider text-slate-500 uppercase mb-1.5">
                      YOUR NAME
                    </label>
                    <input
                      type="text"
                      value={formName}
                      onChange={(e) => setFormName(e.target.value)}
                      placeholder="Alex Morgan"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0b57d0] focus:bg-white transition-colors"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-bold tracking-wider text-slate-500 uppercase mb-1.5">
                      EMAIL ADDRESS
                    </label>
                    <input
                      type="email"
                      value={formEmail}
                      onChange={(e) => setFormEmail(e.target.value)}
                      placeholder="alex@example.com"
                      className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0b57d0] focus:bg-white transition-colors"
                    />
                  </div>
                </div>

                <div className="mt-4">
                  <label className="block text-[10.5px] font-bold tracking-wider text-slate-500 uppercase mb-1.5">
                    SUBJECT
                  </label>
                  <input
                    type="text"
                    value={formSubject}
                    onChange={(e) => setFormSubject(e.target.value)}
                    placeholder="Tuner.ai Deployment Question"
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0b57d0] focus:bg-white transition-colors"
                  />
                </div>

                <div className="mt-4">
                  <label className="block text-[10.5px] font-bold tracking-wider text-slate-500 uppercase mb-1.5">
                    MESSAGE
                  </label>
                  <textarea
                    rows={4}
                    value={formMessage}
                    onChange={(e) => setFormMessage(e.target.value)}
                    placeholder="How does Tuner.ai handle local QLoRA fine-tuning and VRAM management..."
                    className="w-full rounded-xl border border-slate-200 bg-slate-50/70 px-3.5 py-2.5 text-[13.5px] text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0b57d0] focus:bg-white transition-colors resize-y"
                  />
                </div>

                <button
                  type="submit"
                  className="mt-5 inline-flex items-center justify-center gap-2 rounded-xl bg-[#0b57d0] hover:bg-[#0947ad] text-white text-[12.5px] font-bold tracking-wide uppercase px-6 py-3 shadow-sm transition-all cursor-pointer active:scale-[0.98]"
                >
                  <Send className="w-3.5 h-3.5" />
                  SEND INQUIRY VIA EMAIL
                </button>
              </form>
            </div>
          </div>
        </main>
      ) : (
        <main className="flex-1">
        {/* Hero */}
        <section id="overview" className="max-w-4xl mx-auto px-4 sm:px-6 pt-14 pb-16 sm:pt-20 sm:pb-20 text-center">
          <div className="inline-flex items-center gap-2 rounded-full border border-blue-200/80 bg-white/85 px-3.5 py-1 text-[11.5px] font-semibold text-[#0b57d0] shadow-2xs mb-6">
            <ShieldCheck className="w-3.5 h-3.5" />
            100% Local-First · Zero Cloud APIs
          </div>

          <h1 className="text-4xl sm:text-[54px] font-extrabold tracking-tight text-slate-950 leading-[1.08]">
            Fine-Tune Local LLMs on{' '}
            <span className="text-[#0b57d0]">Your Own Documents.</span>
          </h1>

          <p className="mt-5 text-[16px] sm:text-[17px] text-slate-600 leading-relaxed max-w-2xl mx-auto">
            Tuner.ai turns internal manuals, policies, and technical PDFs into verified
            training datasets, runs 4-bit QLoRA fine-tuning on your Windows workstation,
            and gives you a private, citation-grounded chat studio.
          </p>

          <div className="mt-8 flex flex-wrap items-center justify-center gap-3.5">
            <button
              type="button"
              onClick={handleDirectDownload}
              className="inline-flex items-center gap-2 rounded-full bg-[#0b57d0] hover:bg-[#0947ad] text-white text-[14.5px] font-semibold px-6 py-3 shadow-md shadow-blue-600/15 transition-all cursor-pointer active:scale-[0.98]"
            >
              <Download className="w-4 h-4" />
              Download Tuner.ai-Setup.exe
            </button>
            <a
              href="#pipeline"
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white/90 hover:bg-white text-slate-800 text-[14.5px] font-semibold px-5 py-3 shadow-2xs transition-all"
            >
              See 6-Step Workflow
              <ArrowRight className="w-4 h-4" />
            </a>
          </div>

          <div className="mt-9 max-w-xl mx-auto grid grid-cols-3 gap-4 pt-6 border-t border-slate-200/80">
            <div>
              <div className="text-[13px] font-bold text-slate-900">2.62 GB</div>
              <div className="text-[12px] text-slate-500">Standalone Installer</div>
            </div>
            <div>
              <div className="text-[13px] font-bold text-slate-900">Zero Python</div>
              <div className="text-[12px] text-slate-500">Bundled Runtime</div>
            </div>
            <div>
              <div className="text-[13px] font-bold text-slate-900">CUDA + CPU</div>
              <div className="text-[12px] text-slate-500">RTX 4 GB+ Friendly</div>
            </div>
          </div>
        </section>

        {/* Dataset Intelligence Comparison */}
        <section id="dataset-engine" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 reveal">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50/70 px-3 py-1 text-[11px] font-bold tracking-wider text-[#0b57d0] uppercase">
              Dataset Intelligence
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
              Why Fine-Tuned Models Stop Hallucinating
            </h2>
            <p className="mt-2.5 text-[15px] text-slate-600">
              Most tools blindly slice PDFs every 850 characters and repeat the same answer
              across four templates. Tuner.ai understands your document structure first.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Naive approach */}
            <div className="rounded-2xl border border-slate-200/90 bg-white/75 p-6">
              <div className="inline-flex items-center gap-2 text-[12px] font-bold text-slate-500 uppercase tracking-wider">
                <AlertCircle className="w-4 h-4 text-amber-500" />
                Traditional Fixed Chunking
              </div>
              <h3 className="mt-2 text-[18px] font-bold text-slate-900">
                Repetitive text slices with lost context
              </h3>
              <ul className="mt-4 space-y-2.5 text-[13.5px] text-slate-600">
                <li className="flex items-start gap-2.5">
                  <span className="text-slate-400 font-bold">×</span>
                  Fixed character limits split sentences, clauses, and tables mid-rule.
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-slate-400 font-bold">×</span>
                  Generates 4 near-identical records per chunk, causing overfitting.
                </li>
                <li className="flex items-start gap-2.5">
                  <span className="text-slate-400 font-bold">×</span>
                  No abstention training—models guess answers when policies are absent.
                </li>
              </ul>
            </div>

            {/* Tuner.ai approach */}
            <div className="glass-card rounded-2xl p-6 border-blue-200/90">
              <div className="inline-flex items-center gap-2 text-[12px] font-bold text-[#0b57d0] uppercase tracking-wider">
                <Sparkles className="w-4 h-4" />
                Tuner.ai 7-Stage Adaptive Pipeline
              </div>
              <h3 className="mt-2 text-[18px] font-bold text-slate-950">
                Knowledge-unit extraction &amp; grounded verification
              </h3>
              <ul className="mt-4 space-y-2.5 text-[13.5px] text-slate-700">
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  Token-aware hierarchical chunks preserve sections, conditions, and tables.
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  Extracts facts, procedures, exceptions, and roles into diverse chat tasks.
                </li>
                <li className="flex items-start gap-2.5">
                  <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  Verifies every answer against source citations before QLoRA training.
                </li>
              </ul>
            </div>
          </div>
        </section>

        {/* 6-Step Fine-Tuning Pipeline */}
        <section id="pipeline" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 reveal">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50/70 px-3 py-1 text-[11px] font-bold tracking-wider text-[#0b57d0] uppercase">
              End-to-End Workflow
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
              Six Guided Steps From Raw Files to Private AI
            </h2>
            <p className="mt-2.5 text-[15px] text-slate-600">
              Every stage in the Tuner.ai desktop workspace is connected to a single local
              SQLite &amp; JSONL contract for reproducible fine-tuning.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {PIPELINE_CARDS.map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="glass-card rounded-2xl p-6 flex flex-col justify-between">
                  <div>
                    <div className="flex items-center justify-between">
                      <span className="text-2xl font-extrabold tracking-tight text-slate-300">
                        {step.num}
                      </span>
                      <span className="h-9 w-9 rounded-xl bg-blue-50 border border-blue-100 flex items-center justify-center text-[#0b57d0]">
                        <Icon className="w-4 h-4" />
                      </span>
                    </div>
                    <h3 className="mt-5 text-[16.5px] font-bold text-slate-900">
                      {step.title}
                    </h3>
                    <p className="mt-2 text-[13.5px] text-slate-600 leading-relaxed">
                      {step.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </section>

        {/* Local-First Desktop Architecture */}
        <section id="architecture" className="max-w-6xl mx-auto px-4 sm:px-6 py-14 reveal">
          <div className="text-center max-w-2xl mx-auto">
            <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50/70 px-3 py-1 text-[11px] font-bold tracking-wider text-[#0b57d0] uppercase">
              System Architecture
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
              Built for Enterprise Privacy &amp; Laptop GPUs
            </h2>
            <p className="mt-2.5 text-[15px] text-slate-600">
              A self-contained Windows application engineered to run smoothly without
              exposing documents, prompts, or adapter weights to external servers.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
            {/* Three Tiers */}
            <div className="lg:col-span-7 flex flex-col gap-4 justify-between">
              <div className="glass-card rounded-2xl p-5 flex items-start gap-4">
                <div className="h-10 w-10 rounded-xl bg-blue-50 text-[#0b57d0] flex items-center justify-center shrink-0">
                  <Monitor className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[15.5px] font-bold text-slate-900">
                    Native Desktop Shell (React 18 + PyWebView)
                  </h3>
                  <p className="mt-1 text-[13.5px] text-slate-600">
                    Minimalist glassmorphic UI with project sidebar, live training telemetry,
                    and dedicated adapter-pinned Chat Workspace.
                  </p>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 flex items-start gap-4">
                <div className="h-10 w-10 rounded-xl bg-indigo-50 text-indigo-700 flex items-center justify-center shrink-0">
                  <Sliders className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[15.5px] font-bold text-slate-900">
                    Supervised Training &amp; Power Supervisor
                  </h3>
                  <p className="mt-1 text-[13.5px] text-slate-600">
                    Runs QLoRA training jobs in an isolated worker with Windows power-state
                    flags so fine-tuning completes safely even with the laptop lid closed.
                  </p>
                </div>
              </div>

              <div className="glass-card rounded-2xl p-5 flex items-start gap-4">
                <div className="h-10 w-10 rounded-xl bg-emerald-50 text-emerald-700 flex items-center justify-center shrink-0">
                  <Server className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-[15.5px] font-bold text-slate-900">
                    Frozen FastAPI + PyTorch QLoRA Engine
                  </h3>
                  <p className="mt-1 text-[13.5px] text-slate-600">
                    Bundled Python backend handling PDF/DOCX extraction, dataset verification,
                    4-bit QLoRA training, and grounded local LLM chat over 127.0.0.1.
                  </p>
                </div>
              </div>
            </div>

            {/* Workstation Requirements & Security Card */}
            <div className="lg:col-span-5 glass-card rounded-2xl p-6 flex flex-col justify-between bg-white/95">
              <div>
                <div className="flex items-center gap-2 text-[12px] font-bold text-[#0b57d0] uppercase tracking-wider">
                  <HardDrive className="w-4 h-4" />
                  Workstation Profile
                </div>
                <h3 className="mt-2 text-[18px] font-bold text-slate-950">
                  Recommended Windows Setup
                </h3>

                <dl className="mt-5 space-y-3 text-[13.5px]">
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <dt className="text-slate-500">Operating System</dt>
                    <dd className="font-semibold text-slate-900">Windows 10 / 11 (64-bit)</dd>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <dt className="text-slate-500">GPU (Recommended)</dt>
                    <dd className="font-semibold text-slate-900">NVIDIA CUDA 4–6 GB+ VRAM</dd>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <dt className="text-slate-500">System Memory</dt>
                    <dd className="font-semibold text-slate-900">8 GB min · 16 GB ideal</dd>
                  </div>
                  <div className="flex justify-between py-2 border-b border-slate-100">
                    <dt className="text-slate-500">Network Policy</dt>
                    <dd className="font-semibold text-emerald-700">Loopback 127.0.0.1 Only</dd>
                  </div>
                  <div className="flex justify-between py-2">
                    <dt className="text-slate-500">Installer Size</dt>
                    <dd className="font-semibold text-slate-900">2.62 GB (Tuner.ai-Setup.exe)</dd>
                  </div>
                </dl>
              </div>

              <div className="mt-6 pt-4 border-t border-slate-100 flex items-center justify-between text-[12px] text-slate-500">
                <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                  <Lock className="w-3.5 h-3.5" />
                  Projects &amp; models preserved on update
                </span>
              </div>
            </div>
          </div>
        </section>

        {/* FAQ */}
        <section id="faq" className="max-w-3xl mx-auto px-4 sm:px-6 py-14 reveal">
          <div className="text-center">
            <span className="inline-flex items-center rounded-full border border-blue-200/80 bg-blue-50/70 px-3 py-1 text-[11px] font-bold tracking-wider text-[#0b57d0] uppercase">
              Questions &amp; Answers
            </span>
            <h2 className="mt-3 text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-950">
              Frequently Asked Questions
            </h2>
          </div>

          <div className="mt-9 space-y-3">
            {FAQS.map((item, idx) => {
              const isOpen = openFaq === idx;
              return (
                <div key={item.q} className="glass-card rounded-2xl overflow-hidden">
                  <button
                    type="button"
                    onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    className="w-full px-6 py-4.5 text-left flex items-center justify-between gap-4 cursor-pointer"
                  >
                    <span className="text-[14.5px] font-semibold text-slate-900">
                      {item.q}
                    </span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-500 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {isOpen && (
                    <div className="px-6 pb-5 text-[13.5px] text-slate-600 leading-relaxed border-t border-slate-100/80 pt-3">
                      {item.a}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* Final Download Banner */}
        <section className="max-w-5xl mx-auto px-4 sm:px-6 pt-4 pb-20 reveal">
          <div className="rounded-3xl bg-gradient-to-br from-[#0b132b] via-[#101c3a] to-[#0f172a] text-white px-6 py-12 sm:px-12 text-center shadow-xl border border-slate-800">
            <h2 className="text-2xl sm:text-3xl font-extrabold tracking-tight">
              Deploy Private Fine-Tuning on Your Workstation
            </h2>
            <p className="mt-2.5 text-[14.5px] text-slate-300 max-w-xl mx-auto">
              Download the standalone Windows installer to turn your company documents into a
              grounded, locally hosted LLM assistant.
            </p>
            <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={handleDirectDownload}
                className="inline-flex items-center gap-2 rounded-full bg-white hover:bg-slate-100 text-slate-950 text-[14px] font-bold px-7 py-3 shadow-md transition-all cursor-pointer active:scale-[0.98]"
              >
                <Download className="w-4 h-4" />
                {downloading ? 'Starting Download…' : 'Download Tuner.ai-Setup.exe'}
              </button>
            </div>
            <p className="mt-3 text-[12px] text-slate-400">
              Direct download starts in this browser window · Windows 10/11 x64
            </p>
          </div>
        </section>
      </main>
      )}

      {/* Footer — Preserving LogiVault AI details */}
      <footer className="border-t border-slate-200/80 bg-white/75 backdrop-blur-md">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 py-12 grid grid-cols-1 md:grid-cols-12 gap-10">
          <div className="md:col-span-5">
            <div className="flex items-center gap-2.5">
              <img
                src="/Tuner.ai-logo.png"
                alt="Tuner.ai"
                className="h-8 w-8 rounded-lg object-cover"
              />
              <span className="text-[17px] font-bold text-slate-950">Tuner.ai</span>
            </div>
            <p className="mt-3 text-[13.5px] text-slate-600 leading-relaxed max-w-sm">
              Local-first LLM fine-tuning platform for Windows. Convert enterprise documents
              into verified training datasets and grounded local AI models with zero cloud
              leakage.
            </p>
            <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-[11px] font-semibold tracking-wider text-slate-600 uppercase">
              <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
              LOCAL-FIRST ARCHITECTURE
            </span>
          </div>

          <div className="md:col-span-3">
            <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-3">
              Navigation
            </div>
            <ul className="space-y-2 text-[13.5px] text-slate-600">
              <li>
                <a href="#overview" className="hover:text-slate-950 transition-colors">
                  Studio Overview
                </a>
              </li>
              <li>
                <a href="#dataset-engine" className="hover:text-slate-950 transition-colors">
                  Dataset Engine
                </a>
              </li>
              <li>
                <a href="#pipeline" className="hover:text-slate-950 transition-colors">
                  6-Step Pipeline
                </a>
              </li>
              <li>
                <a href="#architecture" className="hover:text-slate-950 transition-colors">
                  Architecture
                </a>
              </li>
              <li>
                <a href="#faq" className="hover:text-slate-950 transition-colors">
                  FAQ
                </a>
              </li>
              <li>
                <button
                  type="button"
                  onClick={handleDirectDownload}
                  className="hover:text-slate-950 transition-colors cursor-pointer"
                >
                  Download Setup.exe
                </button>
              </li>
              <li>
                <button
                  type="button"
                  onClick={openContact}
                  className="hover:text-slate-950 transition-colors cursor-pointer"
                >
                  Contact Us
                </button>
              </li>
            </ul>
          </div>

          <div className="md:col-span-4">
            <div className="text-[11px] font-bold tracking-wider text-slate-400 uppercase mb-3">
              Support &amp; Inquiries
            </div>
            <p className="text-[13.5px] text-slate-600 leading-relaxed">
              Tuner.ai is powered by{' '}
              <a
                href="https://logivault-ai.netlify.app/"
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-[#0b57d0] hover:underline"
              >
                LogiVault AI
              </a>
              . Private, hardware-native desktop AI &amp; document knowledge architectures.
            </p>
            <ul className="mt-4 space-y-2 text-[13.5px] text-slate-700">
              <li>
                <a
                  href="mailto:info.logivaultai@gmail.com"
                  className="inline-flex items-center gap-2 hover:text-[#0b57d0] transition-colors"
                >
                  <Mail className="w-4 h-4 text-slate-400" />
                  info.logivaultai@gmail.com
                </a>
              </li>
              <li>
                <a
                  href="tel:+918220122805"
                  className="inline-flex items-center gap-2 hover:text-[#0b57d0] transition-colors"
                >
                  <Phone className="w-4 h-4 text-slate-400" />
                  +91 8220122805
                </a>
              </li>
              <li>
                <a
                  href="https://instagram.com/logivault.ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-[#0b57d0] transition-colors"
                >
                  <Instagram className="w-4 h-4 text-slate-400" />
                  @logivault.ai
                </a>
              </li>
              <li>
                <a
                  href="https://github.com/Sriramkannan1/Tuner.ai"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 hover:text-[#0b57d0] transition-colors"
                >
                  <Github className="w-4 h-4 text-slate-400" />
                  github.com/Sriramkannan1/Tuner.ai
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="border-t border-slate-200/70">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-4 flex flex-col sm:flex-row items-center justify-between gap-2 text-[12px] text-slate-500">
            <span>
              © 2026 LogiVault AI. All rights reserved. Built with pride for local-first intelligence.
            </span>
            <span>Tuner.ai Desktop Fine-Tuning Platform</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
