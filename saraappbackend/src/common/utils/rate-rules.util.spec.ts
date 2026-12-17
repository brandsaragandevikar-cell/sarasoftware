import { describe, expect, it } from 'vitest';
import { goldPurityFromText, rateLabel, rateMustBeSet, setPriceFirstMessage } from './rate-rules.util';

describe('rate rules', () => {
  it('needs a price for 24K, 22K, 18K, silver and platinum', () => {
    for (const [m, p] of [['GOLD', '24K'], ['gold', '22k'], ['GOLD', '18K'], ['SILVER', '92.5'], ['SILVER', '999'], ['PLATINUM', '950']]) {
      expect(rateMustBeSet(m, p)).toBe(true);
    }
  });

  it('lets 20K, 14K, 9K and diamond be 0', () => {
    for (const [m, p] of [['GOLD', '20K'], ['GOLD', '14K'], ['GOLD', '9K'], ['DIAMOND', 'VVS-EF']]) {
      expect(rateMustBeSet(m, p)).toBe(false);
    }
  });

  it('names rates the way the CMS does', () => {
    expect(rateLabel('GOLD', '20K')).toBe('Gold 20K');
    expect(rateLabel('SILVER', '92.5')).toBe('Silver Ornaments');
    expect(rateLabel('SILVER', '999')).toBe('Silver Bar');
    expect(setPriceFirstMessage('GOLD', '9K')).toContain('Gold 9K price is not set. Please set the price first');
  });

  it('reads the purity of an imported product from its text', () => {
    expect(goldPurityFromText({ name: 'Bangles', description: 'Made in 22 Karat gold' })).toBe('22K');
    expect(goldPurityFromText({ name: '14KT Ring' })).toBe('14K');
    expect(goldPurityFromText({ name: 'Ring', metadata: { 'Cntr Name': '18CT COUNTER' } })).toBe('18K');
    expect(goldPurityFromText({ name: '9K Chain', description: 'lighter than 22K' })).toBe('9K');
  });

  it('does not take weights or diamond carats for a purity', () => {
    expect(goldPurityFromText({ name: 'Ring', description: '0.9 ct diamond, 9 kg box, 114K views, 14 ct stones' })).toBeNull();
    expect(goldPurityFromText({ name: 'Silver Necklace' })).toBeNull();
  });
});
