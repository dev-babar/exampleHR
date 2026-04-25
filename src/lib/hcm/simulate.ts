function envNumber(name: string, fallback: number): number {
  const raw = process.env[name];
  if (!raw) return fallback;
  const n = Number(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function batchDelayMs(): number {
  const base = envNumber('NEXT_PUBLIC_HCM_BATCH_DELAY', 800);
  return base + Math.floor(Math.random() * 100) - 50;
}

export function singleCellDelayMs(): number {
  return 80 + Math.floor(Math.random() * 70);
}

export function silentFailureRate(): number {
  return envNumber('NEXT_PUBLIC_HCM_SILENT_FAILURE_RATE', 0.03);
}

export const BATCH_FAILURE_RATE = 0.05;
export const SUBMIT_DELAY_RATE = 0.05;

export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, Math.max(0, ms)));
}

export function shouldHappen(probability: number): boolean {
  return Math.random() < probability;
}
