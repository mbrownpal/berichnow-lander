/**
 * Escape Velocity math shared by /resources/calculator and /magnets/escape-velocity.
 *
 * Target = multiple × annual ideal spend (default multiple 33).
 * Freedom capital = liquid + retirement + monthly asset cash flow × 12 × multiple.
 * Cash flow keeps its sign: positive cash flow counts toward the target, negative
 * cash flow reduces freedom capital and increases the gap. Zero cash flow adds nothing.
 *
 * Time to the target compounds freedom capital monthly at the effective rate that
 * realizes the annual growth rate, then adds that month's surplus (ordinary annuity).
 * An explicit growth rate of 0 is linear — years = gap / annual surplus — and must
 * not be replaced with the 8% default. Only a blank growth field uses 8%.
 */

export const DEFAULT_MULTIPLE = 33;
export const DEFAULT_ANNUAL_GROWTH_RATE = 0.08;
export const MAX_MONTHS = 720;

export type EscapeVelocityInputs = {
  idealMonthlySpend: number;
  multiple: number;
  liquid: number;
  retirement: number;
  /** Signed. Negative works against the user. */
  monthlyCashFlow: number;
  business: number;
  realEstate: number;
  otherIlliquid: number;
  monthlyIncome: number;
  monthlySpending: number;
  /** Decimal annual rate. 0 is no growth, not "missing". */
  annualGrowthRate: number;
};

export type EscapeVelocityResult = {
  idealMonthlySpend: number;
  multiple: number;
  annualSpend: number;
  target: number;
  liquid: number;
  retirement: number;
  monthlyCashFlow: number;
  capitalizedCashFlow: number;
  freedomCapital: number;
  convertibleCapital: number;
  gap: number;
  monthlyIncome: number;
  monthlySpending: number;
  monthlySurplus: number;
  annualGrowthRate: number;
  /** 0 when already there. Infinity when the target is not reached within 60 years. */
  years: number;
  /** 0–100. Negative freedom capital is shown as no progress. */
  freedomShare: number;
  convertibleShare: number;
};

function finite(value: number): number {
  return Number.isFinite(value) ? value : 0;
}

function clamp(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  return Math.min(max, Math.max(min, value));
}

/**
 * Parse a money or multiple field. Unsigned parsing drops a leading minus so
 * asset and spend fields keep their previous behavior. Cash flow passes
 * `signed: true` so "-1000" stays negative.
 */
export function parseAmount(raw: string, options?: { signed?: boolean }): number {
  const text = String(raw ?? '');
  const negative = options?.signed === true && /^\s*-/.test(text);
  const digits = text.replace(/[^0-9.]/g, '');
  if (digits === '' || digits === '.') return 0;
  const value = parseFloat(digits);
  if (!Number.isFinite(value) || value === 0) return 0;
  return negative ? -value : value;
}

/**
 * Growth field, as a decimal rate. "0" is 0. A blank field is the 8% default.
 * Do not combine this with `|| 0.08`: that expression treats 0% as 8%.
 */
export function parseAnnualGrowthRate(raw: string): number {
  const digits = String(raw ?? '').replace(/[^0-9.]/g, '');
  if (digits === '' || digits === '.') return DEFAULT_ANNUAL_GROWTH_RATE;
  const percent = parseFloat(digits);
  if (!Number.isFinite(percent)) return DEFAULT_ANNUAL_GROWTH_RATE;
  return percent / 100;
}

function parseMultiple(raw: string): number {
  const value = parseAmount(raw);
  return value > 0 ? value : DEFAULT_MULTIPLE;
}

/** Read the calculator inputs. Cash flow is the only signed money field. */
export function readEscapeVelocityInputs(valueOf: (id: string) => string): EscapeVelocityInputs {
  const read = (id: string) => valueOf(id) ?? '';
  return {
    idealMonthlySpend: parseAmount(read('burn')),
    multiple: parseMultiple(read('mult')),
    liquid: parseAmount(read('liquid')),
    retirement: parseAmount(read('retire')),
    monthlyCashFlow: parseAmount(read('cashflow'), { signed: true }),
    business: parseAmount(read('biz')),
    realEstate: parseAmount(read('re')),
    otherIlliquid: parseAmount(read('other')),
    monthlyIncome: parseAmount(read('income')),
    monthlySpending: parseAmount(read('spend')),
    annualGrowthRate: parseAnnualGrowthRate(read('growth')),
  };
}

/**
 * Years until `presentValue` reaches `target`, adding `monthlyContribution`
 * at each month-end. Monthly rate is the 12th root of (1 + annual rate), so
 * a year with no contributions grows by exactly the annual rate.
 * At 0% this is (target - presentValue) / monthlyContribution / 12.
 */
export function yearsToTarget(
  presentValue: number,
  monthlyContribution: number,
  target: number,
  annualGrowthRate: number,
): number {
  if (presentValue >= target) return 0;
  const monthlyRate =
    annualGrowthRate === 0 ? 0 : (1 + annualGrowthRate) ** (1 / 12) - 1;
  let balance = presentValue;
  for (let month = 1; month <= MAX_MONTHS; month++) {
    balance = balance * (1 + monthlyRate) + monthlyContribution;
    if (balance >= target) return month / 12;
  }
  return Infinity;
}

export function calculateEscapeVelocity(inputs: EscapeVelocityInputs): EscapeVelocityResult {
  const idealMonthlySpend = finite(inputs.idealMonthlySpend);
  const multiple =
    Number.isFinite(inputs.multiple) && inputs.multiple > 0 ? inputs.multiple : DEFAULT_MULTIPLE;
  const liquid = finite(inputs.liquid);
  const retirement = finite(inputs.retirement);
  const monthlyCashFlow = finite(inputs.monthlyCashFlow);
  const business = finite(inputs.business);
  const realEstate = finite(inputs.realEstate);
  const otherIlliquid = finite(inputs.otherIlliquid);
  const monthlyIncome = finite(inputs.monthlyIncome);
  const monthlySpending = finite(inputs.monthlySpending);
  const annualGrowthRate = Number.isFinite(inputs.annualGrowthRate)
    ? inputs.annualGrowthRate
    : DEFAULT_ANNUAL_GROWTH_RATE;

  const annualSpend = idealMonthlySpend * 12;
  const target = annualSpend * multiple;
  const capitalizedCashFlow = monthlyCashFlow * 12 * multiple;
  const freedomCapital = liquid + retirement + capitalizedCashFlow;
  const convertibleCapital = business + realEstate + otherIlliquid;
  const gap = Math.max(0, target - freedomCapital);
  const monthlySurplus = monthlyIncome - monthlySpending;

  const dormant = idealMonthlySpend <= 0;
  const years = dormant
    ? Infinity
    : yearsToTarget(freedomCapital, monthlySurplus, target, annualGrowthRate);

  const freedomShare = dormant ? 0 : clamp((freedomCapital / target) * 100, 0, 100);
  const convertibleShare = dormant
    ? 0
    : clamp(Math.min(100 - freedomShare, (convertibleCapital / target) * 100), 0, 100);

  return {
    idealMonthlySpend,
    multiple,
    annualSpend,
    target,
    liquid,
    retirement,
    monthlyCashFlow,
    capitalizedCashFlow,
    freedomCapital,
    convertibleCapital,
    gap,
    monthlyIncome,
    monthlySpending,
    monthlySurplus,
    annualGrowthRate,
    years,
    freedomShare,
    convertibleShare,
  };
}
