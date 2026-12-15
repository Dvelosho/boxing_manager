import { Link } from "react-router-dom";
import { daysToAnswer } from "@boxing-manager/sim-core/sponsors";
import type { MailItem } from "@boxing-manager/sim-core/mail";
import { daysLeftText } from "../../data/economyLabels";
import {
  mailPath,
  mailPreview,
  mailSender,
  mailSubject,
} from "../../data/mailLabels";
import { formatGameDate } from "../../data/trainingLabels";
import { useManagerStore } from "../../stores/managerStore";
import { VeladaRewardsPanel } from "./VeladaRewardsPanel";

function StatusChip({ mail, gameDate }: { mail: MailItem; gameDate: string }) {
  if (mail.kind === "ojeador") {
    if (mail.status === "abierto") {
      return (
        <span
          className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-200"
          data-testid="mail-deadline"
        >
          Por fichar
        </span>
      );
    }
    return (
      <span
        className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
          mail.status === "fichado"
            ? "bg-green-500/15 text-green-300"
            : "bg-white/10 text-white/70"
        }`}
      >
        {mail.status === "fichado"
          ? "Fichado"
          : mail.status === "descartado"
            ? "Descartado"
            : "Perdido"}
      </span>
    );
  }
  if (mail.kind === "tutorial") {
    if (mail.status === "pendiente") {
      return (
        <span
          className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-200"
          data-testid="mail-deadline"
        >
          Tutorial
        </span>
      );
    }
    return (
      <span className="rounded-full bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase text-white/70">
        {mail.status === "aceptada" ? "Aceptada" : "Saltada"}
      </span>
    );
  }
  if (mail.kind !== "oferta") return null;
  if (mail.status === "pendiente") {
    return (
      <span
        className="rounded-full bg-amber-400/15 px-2 py-0.5 text-[10px] font-semibold uppercase text-amber-200"
        data-testid="mail-deadline"
      >
        {daysLeftText(daysToAnswer(mail.offer.expiresOn, gameDate))}
      </span>
    );
  }
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
        mail.status === "aceptada"
          ? "bg-green-500/15 text-green-300"
          : "bg-white/10 text-white/70"
      }`}
    >
      {mail.status === "aceptada" ? "Aceptada" : "Rechazada"}
    </span>
  );
}

export function MailPage() {
  const mailbox = useManagerStore((s) => s.mailbox);
  const gymId = useManagerStore((s) => s.gymId());
  const gameDate = useManagerStore((s) => s.gameDate);
  const items = mailbox.items.filter((m) => m.gymId === gymId);
  const unread = items.filter((m) => !m.read).length;

  return (
    <section className="flex flex-col gap-4 pb-8" data-testid="mail-page">
      <header>
        <h1 className="font-display text-2xl">Correo</h1>
        <p className="mt-1 text-sm text-[var(--color-muted)]">
          {unread > 0 ? `${unread} sin leer · ` : ""}Ofertas de patrocinio,
          informes semanales, informes del ojeador y avisos del gym. Las ofertas sin responder se
          borran al vencer.
        </p>
      </header>

      <VeladaRewardsPanel />

      {items.length === 0 ? (
        <p
          className="text-sm text-[var(--color-muted)]"
          data-testid="mail-empty"
        >
          No hay correos todavía. Las marcas escriben cada pocos días de juego
          cuando tienes boxeadores.
        </p>
      ) : (
        <ul className="flex flex-col gap-2" data-testid="mail-list">
          {items.map((m) => (
            <li key={m.id}>
              <Link
                to={mailPath(m.id)}
                className={`flex min-h-[64px] gap-3 rounded-md border p-3 ${
                  m.read
                    ? "border-white/10 bg-white/[0.03]"
                    : "border-brand/50 bg-brand/10"
                }`}
                data-testid={`mail-item-${m.kind}`}
                data-unread={!m.read}
              >
                <span
                  className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${m.read ? "bg-transparent" : "bg-brand"}`}
                  aria-hidden
                />
                <span className="min-w-0 flex-1">
                  <span className="flex items-baseline justify-between gap-2">
                    <span className="truncate text-xs text-[var(--color-muted)]">
                      {mailSender(m)}
                    </span>
                    <span className="shrink-0 text-[10px] text-[var(--color-muted)]">
                      {formatGameDate(m.date)}
                    </span>
                  </span>
                  <span
                    className={`block truncate text-sm ${m.read ? "" : "font-semibold"}`}
                  >
                    {mailSubject(m)}
                  </span>
                  <span className="mt-0.5 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-[var(--color-muted)]">
                      {mailPreview(m)}
                    </span>
                    <StatusChip mail={m} gameDate={gameDate} />
                  </span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
