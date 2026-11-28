import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  calculateEscapeVelocity,
  parseAmount,
  parseAnnualGrowthRate,
  readEscapeVelocityInputs,
  yearsToTarget,
  type EscapeVelocityInputs,
} from './escape-velocity';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function base(overrides: Partial<EscapeVelocityInputs> = {}): EscapeVelocityInputs {
  return {
    idealMonthlySpend: 10_000,
    multiple: 33,
    liquid: 0,
    retirement: 0,
    monthlyCashFlow: 0,
    business: 0,
    realEstate: 0,
    otherIlliquid: 0,
    monthlyIncome: 20_000,
    monthlySpending: 10_000,
    annualGrowthRate: 0,
    ...overrides,
  };
}

/**
 * Ordinary annuity (payment at month-end). Monthly rate compounds to the
 * annual effective rate: (1 + r) ^ 12 - 1 = annualGrowthRate.
 * Returns the first month the balance reaches `target`, or Infinity past 60 years.
 */
function ordinaryAnnuityMonths(
  presentValue: number,
  monthlyPayment: number,
  target: number,
  annualGrowthRate: number,
): number {
  if (presentValue >= target) return 0;
  const maxMonths = 720;
  const monthlyRate = annualGrowthRate === 0 ? 0 : (1 + annualGrowthRate) ** (1 / 12) - 1;
  const futureValue = (months: number) => {
    if (monthlyRate === 0) return presentValue + monthlyPayment * months;
    const growth = (1 + monthlyRate) ** months;
    return presentValue * growth + (monthlyPayment * (growth - 1)) / monthlyRate;
  };

  let estimate: number;
  if (monthlyRate === 0) {
    if (monthlyPayment <= 0) return Infinity;
    estimate = (target - presentValue) / monthlyPayment;
  } else if (monthlyPayment === 0) {
    if (presentValue <= 0 || annualGrowthRate <= 0) return Infinity;
    estimate = Math.log(target / presentValue) / Math.log(1 + monthlyRate);
  } else {
    const denominator = presentValue + monthlyPayment / monthlyRate;
    if (denominator <= 0) return Infinity;
    const ratio = (target + monthlyPayment / monthlyRate) / denominator;
    if (!(ratio > 0)) return Infinity;
    estimate = Math.log(ratio) / Math.log(1 + monthlyRate);
  }

  if (!Number.isFinite(estimate)) return Infinity;
  let months = Math.max(1, Math.ceil(estimate - 1e-9));
  while (months <= maxMonths && futureValue(months) < target) months += 1;
  while (months > 1 && futureValue(months - 1) >= target) months -= 1;
  return months > maxMonths ? Infinity : months;
}

function expectAnnuity(
  presentValue: number,
  monthlyPayment: number,
  target: number,
  annualGrowthRate: number,
) {
  const years = yearsToTarget(presentValue, monthlyPayment, target, annualGrowthRate);
  const months = ordinaryAnnuityMonths(presentValue, monthlyPayment, target, annualGrowthRate);
  expect(months).not.toBe(Infinity);
  expect(years * 12).toBeCloseTo(months, 6);
}

describe('zero growth', () => {
  it('takes 33 years to save 33x spending with no growth and no starting capital', () => {
    const result = calculateEscapeVelocity(base());

    expect(result.target).toBe(3_960_000);
    expect(result.annualSpend).toBe(120_000);
    expect(result.freedomCapital).toBe(0);
    expect(result.gap).toBe(3_960_000);
    expect(result.monthlySurplus).toBe(10_000);
    expect(result.annualGrowthRate).toBe(0);
    expect(result.years).toBe(33);
  });

  it('honors a typed growth rate of 0 instead of substituting 8%', () => {
    const inputs = readEscapeVelocityInputs((id) => {
      const fields: Record<string, string> = {
        burn: '10000',
        income: '20,000',
        spend: '10000',
        liquid: '0',
        retire: '',
        cashflow: '0',
        biz: '',
        re: '',
        other: '',
        mult: '33',
        growth: '0',
      };
      return fields[id] ?? '';
    });

    expect(inputs.annualGrowthRate).toBe(0);
    expect(calculateEscapeVelocity(inputs).years).toBe(33);
    expect(parseAnnualGrowthRate('0')).toBe(0);
    expect(parseAnnualGrowthRate('0.0')).toBe(0);
    expect(parseAnnualGrowthRate('')).toBe(0.08);
    expect(parseAnnualGrowthRate('8')).toBe(0.08);
  });
});

describe('asset cash flow sign', () => {
  it('credits positive cash flow, debits negative cash flow, and ignores zero', () => {
    const positive = calculateEscapeVelocity(base({ monthlyCashFlow: 1000 }));
    const negative = calculateEscapeVelocity(base({ monthlyCashFlow: -1000 }));
    const zero = calculateEscapeVelocity(base({ monthlyCashFlow: 0 }));
    const omitted = calculateEscapeVelocity(base());

    expect(positive.capitalizedCashFlow).toBe(396_000);
    expect(positive.freedomCapital).toBe(396_000);
    expect(negative.capitalizedCashFlow).toBe(-396_000);
    expect(negative.freedomCapital).toBe(-396_000);
    expect(zero.capitalizedCashFlow).toBe(0);
    expect(zero.freedomCapital).toBe(0);
    expect(zero.years).toBe(omitted.years);
    expect(zero.gap).toBe(omitted.gap);

    expect(negative.freedomCapital).toBeLessThan(zero.freedomCapital);
    expect(zero.freedomCapital).toBeLessThan(positive.freedomCapital);
    expect(negative.gap).toBeGreaterThan(zero.gap);
    expect(positive.gap).toBeLessThan(zero.gap);
    expect(negative.years).toBeGreaterThan(zero.years);
    expect(positive.years).toBeLessThan(zero.years);
    expect(positive.years).toBe(357 / 12);
    expect(negative.years).toBe(436 / 12);
  });

  it('parses a leading minus on cash flow and treats 0 as zero', () => {
    expect(parseAmount('-1000', { signed: true })).toBe(-1000);
    expect(parseAmount('-$1,000', { signed: true })).toBe(-1000);
    expect(parseAmount('-1,000', { signed: true })).toBe(-1000);
    expect(parseAmount('1000', { signed: true })).toBe(1000);
    expect(parseAmount('1,000', { signed: true })).toBe(1000);
    expect(parseAmount('0', { signed: true })).toBe(0);
    expect(parseAmount('-0', { signed: true })).toBe(0);
    expect(parseAmount('', { signed: true })).toBe(0);
    // Other fields stay unsigned, matching the previous input behavior.
    expect(parseAmount('-1000')).toBe(1000);

    const negative = readEscapeVelocityInputs((id) => (id === 'cashflow' ? '-1000' : id === 'burn' ? '10000' : '0'));
    const positive = readEscapeVelocityInputs((id) => (id === 'cashflow' ? '1000' : id === 'burn' ? '10000' : '0'));
    const zero = readEscapeVelocityInputs((id) => (id === 'cashflow' ? '0' : id === 'burn' ? '10000' : '0'));

    expect(negative.monthlyCashFlow).toBe(-1000);
    expect(positive.monthlyCashFlow).toBe(1000);
    expect(zero.monthlyCashFlow).toBe(0);
    expect(calculateEscapeVelocity(negative).freedomCapital).toBe(-396_000);
    expect(calculateEscapeVelocity(positive).freedomCapital).toBe(396_000);
    expect(calculateEscapeVelocity(zero).capitalizedCashFlow).toBe(0);
  });

  it('lets negative cash flow push a funded target back below the line', () => {
    const funded = calculateEscapeVelocity(
      base({ liquid: 3_960_000, monthlyIncome: 0, monthlySpending: 0, monthlyCashFlow: 1000 }),
    );
    const shortfall = calculateEscapeVelocity(
      base({ liquid: 3_960_000, monthlyIncome: 0, monthlySpending: 0, monthlyCashFlow: -1000 }),
    );

    expect(funded.years).toBe(0);
    expect(funded.freedomCapital).toBe(3_960_000 + 396_000);
    expect(shortfall.freedomCapital).toBe(3_960_000 - 396_000);
    expect(shortfall.gap).toBe(396_000);
    expect(shortfall.years).toBeGreaterThan(0);
    expect(shortfall.freedomShare).toBeGreaterThan(0);
    expect(shortfall.freedomShare).toBeLessThan(funded.freedomShare);
  });
});

describe('non-zero growth matches the future value of an annuity', () => {
  it('matches 8% with no starting capital (the rate 0% used to be coerced into)', () => {
    const result = calculateEscapeVelocity(base({ annualGrowthRate: 0.08 }));
    expect(result.years).toBe(16.5);
    expectAnnuity(0, 10_000, 3_960_000, 0.08);
  });

  it('matches 4%, 7%, and 10% with starting capital', () => {
    const cases = [
      { rate: 0.04, liquid: 250_000, income: 8_000, spend: 3_000, burn: 12_000 },
      { rate: 0.07, liquid: 100_000, income: 5_000, spend: 2_500, burn: 9_000 },
      { rate: 0.1, liquid: 50_000, income: 4_000, spend: 1_500, burn: 6_000 },
    ];

    for (const sample of cases) {
      const result = calculateEscapeVelocity(
        base({
          annualGrowthRate: sample.rate,
          liquid: sample.liquid,
          monthlyIncome: sample.income,
          monthlySpending: sample.spend,
          idealMonthlySpend: sample.burn,
        }),
      );
      expectAnnuity(
        sample.liquid,
        sample.income - sample.spend,
        sample.burn * 12 * 33,
        sample.rate,
      );
      expect(result.years).toBeGreaterThan(0);
      expect(result.years).toBeLessThan(60);
    }
  });

  it('matches a 6.5% rate when contributions are zero and capital only compounds', () => {
    const presentValue = 200_000;
    const target = 400_000;
    expectAnnuity(presentValue, 0, target, 0.065);
    const years = yearsToTarget(presentValue, 0, target, 0.065);
    const exact = Math.log(target / presentValue) / Math.log(1.065);
    expect(years).toBeGreaterThanOrEqual(exact - 1e-9);
    expect(years).toBeLessThan(exact + 1 / 12);
  });
});

describe('both calculators share this function', () => {
  it('imports the shared calculation and no longer treats 0% as 8% or strips the cash-flow sign', () => {
    const pages = [
      'app/resources/calculator/page.tsx',
      'app/magnets/escape-velocity/page.tsx',
    ];

    for (const file of pages) {
      const source = readFileSync(path.join(root, file), 'utf8');
      expect(source).toContain('calculateEscapeVelocity');
      expect(source).toContain('readEscapeVelocityInputs');
      expect(source).not.toContain('|| 0.08');
      expect(source).not.toContain('[^0-9.]');
    }
  });
});
