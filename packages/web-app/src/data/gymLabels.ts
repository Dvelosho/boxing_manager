import {
  shopBlockReason,
  type GymAlert,
  type LedgerKind,
  type ShopBlock,
} from "@boxing-manager/sim-core/gym";
import { formatMoney } from "./economyLabels";
import { formatGameDate } from "./trainingLabels";

export const LEDGER_LABELS: Record<LedgerKind, string> = {
  premio: "Premio",
  patrocinio: "Patrocinio",
  entrenamiento: "Entrenamiento",
  compra: "Compra",
  mantencion: "Mantención",
  sueldo: "Sueldo",
  multa: "Multa",
  comida: "Comida",
  nutricionista: "Nutricionista",
  ojeador: "Ojeador",
  transferencia: "Transferencia",
  prestamo: "Préstamo",
  historia: "Historia",
};

export function shopBlockText(block: ShopBlock): string {
  return block.kind === "dinero"
    ? `Te faltan ${formatMoney(block.missing)}`
    : shopBlockReason(block);
}

function closes(n: number): string {
  return n === 1 ? "el próximo cierre semanal" : `${n} cierres semanales`;
}

export function gymAlertTitle(alert: GymAlert): string {
  switch (alert.kind) {
    case "penalizacion":
      return "Penalizaciones por deuda";
    case "deuda":
      return "Caja en negativo";
    case "aviso-deuda":
      return "Aviso de deuda";
    case "salida":
      return alert.weeksLeft === null
        ? `${alert.boxerName} está descontento`
        : `${alert.boxerName} quiere irse`;
  }
}

export function gymAlertText(alert: GymAlert): string {
  switch (alert.kind) {
    case "penalizacion":
      return `${alert.blockPurchases ? "Compras y mejoras bloqueadas. " : ""}La popularidad del gym baja ${alert.popularityPerWeek} por semana y tus boxeadores pueden irse. Cierra una semana con saldo positivo para salir. El entrenamiento gratis sigue disponible.`;
    case "deuda":
      return `Debes ${formatMoney(alert.debt)}. ${
        alert.graceClosesLeft === 0
          ? "Esta es tu semana de gracia: si el próximo cierre sigue en negativo empiezan las penalizaciones."
          : `Te quedan ${alert.graceClosesLeft} semanas de gracia.`
      } El entrenamiento gratis sigue disponible.`;
    case "aviso-deuda":
      return `El cierre del ${formatGameDate(alert.closesOn)} cobra ${formatMoney(alert.total)} y la caja quedará en ${formatMoney(alert.cashAfter)}.`;
    case "salida": {
      const why = alert.reasons.join(". ");
      return alert.weeksLeft === null
        ? `${why}. Si sigue así, en el próximo cierre semanal pedirá irse.`
        : `${why}. Se irá en ${closes(alert.weeksLeft)} si no cambia.`;
    }
  }
}
