import { useManagerStore } from "../../src/stores/managerStore";

/** Food paid by the gym in the current ledger (the ledger is emptied at each weekly close). */
export function foodSpent(): number {
  return useManagerStore
    .getState()
    .gymState.ledger.filter((l) => l.kind === "comida")
    .reduce((n, l) => n + Math.abs(l.amount), 0);
}

/** Food paid for the days of a `trainBoxer` run. */
export function foodOf(res: { food: { cost: number }[] }): number {
  return res.food.reduce((n, f) => n + f.cost, 0);
}
