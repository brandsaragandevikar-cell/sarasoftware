'use client';

import React, { useState } from 'react';
import { Crown, CheckCircle2, ArrowRight } from 'lucide-react';

export default function NotifyForm() {
  const [contactInput, setContactInput] = useState('');
  const [submitted, setSubmitted] = useState(false);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactInput.trim()) return;
    setSubmitted(true);
  };

  return (
    <div className="w-full max-w-md bg-[#181513]/90 border border-[#2C2621] p-6 sm:p-7 rounded-2xl gold-border-glow mb-14">
      <h2 className="text-[20px] font-semibold text-white mb-2 flex items-center justify-center gap-2">
        <Crown className="w-5 h-5 text-[#D4AF37]" /> Be the First to Experience
      </h2>
      <p className="text-[14px] text-[#9E9484] mb-5 text-center">
        Leave your email or mobile to receive an exclusive preview invite & launch privileges.
      </p>

      {submitted ? (
        <div className="bg-emerald-950/40 border border-emerald-500/40 rounded-lg p-3.5 flex items-center gap-3 text-emerald-300 text-[14px]">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0 text-emerald-400" />
          <span>Thank you! You are now on our VIP Launch invitation list.</span>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            placeholder="Enter Email or Mobile (+91)"
            value={contactInput}
            onChange={(e) => setContactInput(e.target.value)}
            required
            className="flex-1 h-10 bg-[#0D0B0A] border border-[#2C2621] rounded-lg px-3 text-[14px] text-white placeholder-[#6E6458] focus:outline-none focus:border-[#D4AF37] transition"
          />
          <button
            type="submit"
            className="h-10 bg-gradient-to-r from-[#D4AF37] to-[#B38D1B] hover:from-[#E5C358] hover:to-[#C69C25] text-black font-semibold text-[14px] px-5 rounded-lg transition flex items-center justify-center gap-2 shadow-lg shadow-[#D4AF37]/20"
          >
            <span>Notify Me</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </form>
      )}
    </div>
  );
}
