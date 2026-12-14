import { describe, expect, it } from "vitest";
import { stripFightReportMails, type Mailbox } from "@boxing-manager/sim-core/mail";

describe("stripFightReportMails", () => {
  it("quita correos pelea y deja el resto", () => {
    const box: Mailbox = {
      items: [
        {
          id: "pelea:g:1",
          gymId: "g",
          date: "2026-01-01",
          read: false,
          kind: "pelea",
          sender: "Corner técnico",
          subject: "Informe",
          report: {
            eventId: "e1",
            boxerId: "b1",
            boxerName: "A",
            rivalName: "B",
            summary: "Victoria",
            dealt: [],
            taken: [],
          },
        },
        {
          id: "entreno:g:1",
          gymId: "g",
          date: "2026-01-02",
          read: false,
          kind: "entreno",
          sender: "Staff",
          subject: "Entreno",
          payload: {
            body: "ok",
            localDate: "2026-01-02",
            boxers: [],
          },
        },
      ],
    };
    const next = stripFightReportMails(box);
    expect(next.items).toHaveLength(1);
    expect(next.items[0]?.kind).toBe("entreno");
  });
});
