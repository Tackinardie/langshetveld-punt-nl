/** Regels voor trainingen die de API en de coach-app delen (TAB-TRN-01). */

/** Dezelfde weekdag, elke week, van de eerste datum tot en met de laatste ("2026-10-12"). */
export function weekdata(eerste: string, tot: string): string[] {
  const uit: string[] = [];
  for (const d = new Date(`${eerste}T12:00:00Z`); d.toISOString().slice(0, 10) <= tot && uit.length < 60; d.setUTCDate(d.getUTCDate() + 7)) {
    uit.push(d.toISOString().slice(0, 10));
  }
  return uit;
}
