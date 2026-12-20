import { useState } from 'react';
import { getRolePermissionSpec } from '../config/rolePermissions';
import { useAuthStore } from '../store/authStore';
import { BillCheckPanel } from './pricing/BillCheckPanel';
import { PriceSetupPanel } from './pricing/PriceSetupPanel';
import { RulesPanel } from './pricing/RulesPanel';

export default function PricingRules() {
  const { user } = useAuthStore();
  const { canApprovePricing, canActAsSupervisor } = getRolePermissionSpec(user?.role);
  const tabs = [
    { id: 'rules', label: 'Rules', show: true },
    { id: 'setup', label: 'Price Setup Report', show: canApprovePricing },
    { id: 'bills', label: 'Bill Check', show: canApprovePricing || canActAsSupervisor },
  ].filter((t) => t.show);
  const [tab, setTab] = useState('rules');

  return (
    <div className="pb-8">
      <h2 className="text-[20px] font-semibold text-heading mb-2">Pricing Rules</h2>
      <p className="text-ink-400 text-[14px] mb-6">
        Making charge, discount and GST. A rule starts only after another person approves it.
      </p>
      <div role="tablist" className="flex flex-wrap gap-2 mb-6 border-b border-fg/10">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            aria-selected={tab === t.id}
            onClick={() => setTab(t.id)}
            className={`px-4 py-2.5 text-[14px] font-medium border-b-2 -mb-px ${
              tab === t.id ? 'border-info-500 text-info-400' : 'border-transparent text-ink-400 hover:text-heading'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {tab === 'rules' && <RulesPanel />}
      {tab === 'setup' && <PriceSetupPanel />}
      {tab === 'bills' && <BillCheckPanel />}
    </div>
  );
}
