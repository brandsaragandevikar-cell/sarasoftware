import React from 'react';

interface SummaryCard {
  label: string;
  value: string | number;
  icon?: React.ReactNode;
  color?: string; // e.g. "text-success-400"
}

interface SummaryCardsProps {
  cards: SummaryCard[];
}

export function SummaryCards({ cards }: SummaryCardsProps) {
  if (!cards || cards.length === 0) return null;

  return (
    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
      {cards.map((card, idx) => (
        <div key={idx} className="bg-surface border border-fg/5 rounded-2xl p-5 shadow-lg flex items-center justify-between">
          <div>
            <p className="text-ink-400 text-sm font-medium mb-1">{card.label}</p>
            <p className={`text-2xl font-bold ${card.color || 'text-heading'}`}>
              {card.value}
            </p>
          </div>
          {card.icon && (
            <div className="text-ink-500">
              {card.icon}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
