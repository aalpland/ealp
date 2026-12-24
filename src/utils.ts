import { Citizen } from './types';

export function nowStamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function todayISO(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addYearsISO(years: number): string {
  const d = new Date();
  d.setFullYear(d.getFullYear() + (Number(years) || 10));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function generateRef(prefix: string): string {
  const year = new Date().getFullYear();
  const num = Math.floor(1000 + Math.random() * 8999);
  return `${prefix}-${year}-${num}`;
}

export function generateACKN(existingCitizens: Citizen[]): string {
  const existing = new Set(existingCitizens.map((c) => c.ackn));
  let candidate = '';
  do {
    const first = String(Math.floor(1 + Math.random() * 8));
    const rest = String(Math.floor(1000000000 + Math.random() * 8999999999));
    candidate = first + rest;
  } while (existing.has(candidate));
  return candidate;
}

export function generateSerial(): string {
  const batch = Math.floor(10 + Math.random() * 89);
  const num = Math.floor(10000 + Math.random() * 89999);
  return `ID${batch}-${num}`;
}

export function generateId(): string {
  return `${Date.now()}-${Math.floor(Math.random() * 10000)}`;
}

export function generateOneTimePassword(): string {
  return String(Math.floor(100000 + Math.random() * 900000));
}
