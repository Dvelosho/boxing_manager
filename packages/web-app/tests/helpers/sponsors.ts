import { addMail, offerMail, type OfferMail } from "@boxing-manager/sim-core/mail";
import {
  getBrand,
  offerExpiry,
  offerReason,
  type SponsorOffer,
} from "@boxing-manager/sim-core/sponsors";
import type { ManagerBoxer } from "../../src/data/types";
import { useManagerStore } from "../../src/stores/managerStore";

/**
 * Puts an offer from `brandId` for `boxer` in today's inbox, as a drop day
 * would. The brand must have a reason to pick the boxer.
 */
export function mailOffer(brandId: string, boxer: ManagerBoxer): OfferMail {
  const s = useManagerStore.getState();
  const brand = getBrand(brandId);
  if (!brand) throw new Error(`Marca desconocida: ${brandId}`);
  const reason = offerReason(brand, {
    id: boxer.id,
    name: boxer.name,
    popularity: boxer.popularity,
    stats: { fuerza: boxer.fuerza, agilidad: boxer.agilidad, vitalidad: boxer.vitalidad },
    style: boxer.style,
    wins: boxer.wins,
    lastFightDate: boxer.lastFightDate,
  });
  if (!reason) throw new Error(`${brand.name} no tiene motivo para ${boxer.name}`);
  const gymId = s.gymId();
  const offer: SponsorOffer = {
    id: `oferta:${gymId}:${brand.id}:${s.gameDate}`,
    kind: "nueva",
    gymId,
    boxerId: boxer.id,
    boxerName: boxer.name,
    reason,
    brandId: brand.id,
    brandName: brand.name,
    tier: brand.tier,
    payPerFight: brand.pay[0],
    durationDays: brand.durationDays,
    conditions: brand.conditions,
    benefits: brand.benefits,
    arrivedOn: s.gameDate,
    expiresOn: offerExpiry(s.gameDate),
  };
  const mail = offerMail(offer);
  useManagerStore.setState({ mailbox: addMail(s.mailbox, [mail]) });
  return mail;
}
