import React from 'react';
import {
  Sparkles,
  Crown,
  Gem,
  Clock,
  ShieldCheck,
  MapPin,
  Phone,
  Mail,
  TrendingUp,
} from 'lucide-react';
import NotifyForm from '@/components/NotifyForm';

interface BullionRateItem {
  material: string;
  purity: string;
  rate: number;
  unit?: string;
}

function normalizeRatePerGram(item: BullionRateItem): number {
  const unitUpper = (item.unit || '').toUpperCase();
  if (unitUpper.includes('10G') || (!unitUpper && item.rate > 25000)) {
    return Number((item.rate / 10).toFixed(2));
  }
  return item.rate;
}

async function fetchLiveBullionRates() {
  const defaults = {
    gold24k: 7850,
    gold22k: 7195,
    gold18k: 5890,
    silver999: 94.5,
  };
  try {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000/api';
    const res = await fetch(`${apiBase}/rates`, {
      next: { revalidate: 60 },
      signal: AbortSignal.timeout(1500),
    });
    if (!res.ok) return defaults;
    const payload = await res.json();
    const list: BullionRateItem[] = Array.isArray(payload)
      ? payload
      : Array.isArray(payload?.data)
        ? payload.data
        : [];
    if (list.length === 0) return defaults;

    const findRate = (material: string, purityIncludes: string) => {
      const found = list.find(
        (r) =>
          r.material?.toUpperCase() === material &&
          r.purity?.toUpperCase().includes(purityIncludes),
      );
      return found ? normalizeRatePerGram(found) : null;
    };

    return {
      gold24k: findRate('GOLD', '24K') ?? defaults.gold24k,
      gold22k: findRate('GOLD', '22K') ?? defaults.gold22k,
      gold18k: findRate('GOLD', '18K') ?? defaults.gold18k,
      silver999:
        findRate('SILVER', '999') ??
        findRate('SILVER', '92') ??
        defaults.silver999,
    };
  } catch {
    return defaults;
  }
}

export default async function HomePage() {
  const liveRates = await fetchLiveBullionRates();
  const jsonLd = {
    '@context': 'https://schema.org',
    '@type': 'JewelryStore',
    name: 'SARA Royal Heritage Jewellery',
    image: 'https://sarajewels.com/og-image.jpg',
    description:
      'Premier luxury jeweller specializing in 22K/18K Hallmark Gold, certified natural diamonds, and antique royal wedding jewellery.',
    address: {
      '@type': 'PostalAddress',
      streetAddress: 'Alkapuri Main Road',
      addressLocality: 'Vadodara',
      addressRegion: 'Gujarat',
      postalCode: '390007',
      addressCountry: 'IN',
    },
    telephone: '+919898045120',
    priceRange: '₹₹₹₹',
    openingHours: 'Mo,Tu,We,Th,Fr,Sa,Su 10:30-20:30',
  };

  return (
    <>
      {/* Structured SEO Schema (JSON-LD) */}
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
      />

      <div className="min-h-screen bg-[#0D0B0A] text-[#EAE5D9] flex flex-col justify-between relative overflow-x-hidden">
        {/* Background Ambient Glows */}
        <div className="absolute top-[-10%] left-1/2 -translate-x-1/2 w-[700px] h-[500px] bg-[#D4AF37]/10 rounded-full blur-[140px] pointer-events-none" />
        <div className="absolute bottom-[-10%] right-[-5%] w-[450px] h-[450px] bg-[#997B20]/10 rounded-full blur-[120px] pointer-events-none" />

        {/* Top Royal Header */}
        <header className="border-b border-[#2C2621]/60 backdrop-blur-md sticky top-0 z-50 bg-[#0D0B0A]/80">
          <div className="max-w-7xl mx-auto px-6 py-4 flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-[#997B20] via-[#D4AF37] to-[#F3E5AB] p-[1px] flex items-center justify-center">
                <div className="w-full h-full bg-[#0D0B0A] rounded-full flex items-center justify-center">
                  <Crown className="w-5 h-5 text-[#D4AF37]" />
                </div>
              </div>
              <div>
                <span className="tracking-[0.2em] text-[20px] font-bold text-white block">
                  SARA
                </span>
                <span className="text-[11px] tracking-[0.25em] text-[#D4AF37] uppercase font-semibold block -mt-0.5">
                  Royal Heritage Jewellery
                </span>
              </div>
            </div>

            <div className="flex items-center gap-4 text-[14px]">
              <span className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#181513] border border-[#2C2621] text-[#D4AF37] text-[13px]">
                <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                Live Showrooms Open in Vadodara
              </span>
            </div>
          </div>

          {/* Live Bullion Rates Ticker Bar */}
          <div className="bg-[#181513] border-t border-b border-[#2C2621]/80 py-2 px-6">
            <div className="max-w-7xl mx-auto flex items-center justify-between text-[14px] overflow-x-auto whitespace-nowrap gap-6 scrollbar-none">
              <div className="flex items-center gap-2 text-[#D4AF37] font-semibold">
                <TrendingUp className="w-4 h-4" />
                <span>TODAY&apos;S BULLION RATES:</span>
              </div>
              <div className="flex items-center gap-6 text-[#C4B8A5]">
                <span>
                  Gold 24K:{' '}
                  <strong className="text-white">
                    ₹{liveRates.gold24k.toLocaleString('en-IN')}/gm
                  </strong>
                </span>
                <span className="text-[#3A322C]">•</span>
                <span>
                  Gold 22K (916):{' '}
                  <strong className="text-white">
                    ₹{liveRates.gold22k.toLocaleString('en-IN')}/gm
                  </strong>
                </span>
                <span className="text-[#3A322C]">•</span>
                <span>
                  Gold 18K (750):{' '}
                  <strong className="text-white">
                    ₹{liveRates.gold18k.toLocaleString('en-IN')}/gm
                  </strong>
                </span>
                <span className="text-[#3A322C]">•</span>
                <span>
                  Silver (999):{' '}
                  <strong className="text-white">
                    ₹{liveRates.silver999.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}/gm
                  </strong>
                </span>
              </div>
            </div>
          </div>
        </header>

        {/* Main Hero Section */}
        <main className="flex-1 max-w-5xl mx-auto px-6 py-16 sm:py-24 flex flex-col items-center text-center relative z-10">
          {/* Monogram / Royal Seal */}
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full border border-[#D4AF37]/30 bg-[#181513] mb-8">
            <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            <span className="text-[12px] uppercase tracking-[0.2em] font-semibold text-[#D4AF37]">
              Online Boutique Launching Soon
            </span>
          </div>

          {/* Title */}
          <h1 className="text-[20px] font-bold tracking-tight text-white leading-[1.35] mb-5">
            Something <span className="gold-gradient-text">Timeless</span>{' '}
            is in the Making.
          </h1>

          <p className="max-w-2xl text-[14px] text-[#BDB5A7] font-normal leading-relaxed mb-10">
            We are preparing an exclusive digital flagship experience for SARA
            Royal Heritage Jewellery. Immerse yourself in centuries of royal
            craftsmanship, certified natural diamonds, and antique gold
            artistry from the comfort of your home.
          </p>

          {/* Interactive Client Component for VIP Invite */}
          <NotifyForm />

          {/* Feature Highlights Grid */}
          <section
            aria-label="Features and Services"
            className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 w-full text-left"
          >
            <div className="bg-[#181513]/60 border border-[#2C2621] p-5 rounded-xl hover:border-[#D4AF37]/40 transition">
              <div className="w-9 h-9 rounded-lg bg-[#241F1B] flex items-center justify-center mb-3">
                <Crown className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <h2 className="text-[20px] font-semibold text-white mb-1.5">
                Heritage Artistry
              </h2>
              <p className="text-[14px] text-[#9E9484]">
                Handcrafted 22K &amp; 18K hallmark gold made by master karigars.
              </p>
            </div>

            <div className="bg-[#181513]/60 border border-[#2C2621] p-5 rounded-xl hover:border-[#D4AF37]/40 transition">
              <div className="w-9 h-9 rounded-lg bg-[#241F1B] flex items-center justify-center mb-3">
                <Gem className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <h2 className="text-[20px] font-semibold text-white mb-1.5">
                Certified Diamonds
              </h2>
              <p className="text-[14px] text-[#9E9484]">
                100% natural, conflict-free solitaire and polki jewels.
              </p>
            </div>

            <div className="bg-[#181513]/60 border border-[#2C2621] p-5 rounded-xl hover:border-[#D4AF37]/40 transition">
              <div className="w-9 h-9 rounded-lg bg-[#241F1B] flex items-center justify-center mb-3">
                <ShieldCheck className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <h2 className="text-[20px] font-semibold text-white mb-1.5">
                Transparent Pricing
              </h2>
              <p className="text-[14px] text-[#9E9484]">
                Real-time live bullion rates with zero hidden making margins.
              </p>
            </div>

            <div className="bg-[#181513]/60 border border-[#2C2621] p-5 rounded-xl hover:border-[#D4AF37]/40 transition">
              <div className="w-9 h-9 rounded-lg bg-[#241F1B] flex items-center justify-center mb-3">
                <Clock className="w-5 h-5 text-[#D4AF37]" />
              </div>
              <h2 className="text-[20px] font-semibold text-white mb-1.5">
                Gold SIP &amp; Schemes
              </h2>
              <p className="text-[14px] text-[#9E9484]">
                Suvarna Samruddhi &amp; flexible rate booking investment schemes.
              </p>
            </div>
          </section>
        </main>

        {/* Footer / Store Visit Info */}
        <footer className="border-t border-[#2C2621] bg-[#120F0D] py-8 px-6">
          <div className="max-w-7xl mx-auto flex flex-col md:flex-row items-center justify-between gap-6 text-[14px] text-[#8E8577]">
            <div className="flex items-center gap-3">
              <MapPin className="w-4 h-4 text-[#D4AF37] flex-shrink-0" />
              <span>SARA Royal Showroom: Alkapuri, Vadodara, Gujarat, India</span>
            </div>

            <div className="flex flex-wrap items-center gap-6">
              <a
                href="tel:+919898045120"
                className="flex items-center gap-1.5 hover:text-[#D4AF37] transition"
              >
                <Phone className="w-4 h-4" />
                <span>+91 98980 45120</span>
              </a>
              <a
                href="mailto:care@sarajewels.com"
                className="flex items-center gap-1.5 hover:text-[#D4AF37] transition"
              >
                <Mail className="w-4 h-4" />
                <span>care@sarajewels.com</span>
              </a>
            </div>

            <p>
              © {new Date().getFullYear()} SARA Royal Heritage Jewellery. All
              rights reserved.
            </p>
          </div>
        </footer>
      </div>
    </>
  );
}
