import { describe, expect, it } from "vitest";
import {
  brandForProject,
  brandLabel,
  brands,
  brandSender,
  matchesBusiness,
  replySenders,
  senderBrand,
} from "@/lib/mail-brands";
import { mailStats, organize, projectFor, type RawMail } from "@/lib/mail-organize";

const senders = brands.flatMap((b) => b.senders);
const mail = (overrides: Partial<RawMail>) =>
  organize(
    [
      {
        id: "1",
        direction: "received",
        from: "customer@example.org",
        to: ["Adam <Adam@RiseSWFL.com>"],
        subject: "Question",
        created_at: "2026-09-27T10:00:00Z",
        ...overrides,
      },
    ],
    [],
  )[0];

describe("portfolio mail", () => {
  it.each([
    ["adam@riseswfl.com", "rise", "rise", "Rise SWFL"],
    ["x@proficiencyems.com", "proficiencyai", "proficiencyai", "ProficiencyAI"],
    ["x@proficiencyai.net", "proficiencyai", "proficiencyai", "ProficiencyAI"],
    ["x@mail.proviciency.com", "proficiencyai", "proficiencyai", "ProficiencyAI"],
    ["x@axtevi.com", "captivate", "axtevi", "Axtevi"],
    ["x@captivate.axtevi.com", "captivate", "axtevi", "Axtevi"],
    ["x@kynomy.axtevi.com", "kynomy", "axtevi", "Axtevi"],
    ["x@certivo.tools", "certivo", "certivo", "Certivo"],
    ["x@genisys.aroqon.com", "genisys", "genisys", "Genisys"],
  ])("maps %s to its project and business", (address, project, brand, label) => {
    expect(projectFor([address])).toBe(project);
    expect(brandForProject(project)).toBe(brand);
    expect(senderBrand(address)).toBe(brand);
    expect(brandLabel(brand)).toBe(label);
  });

  it("chooses a configured sender only within the selected business", () => {
    for (const brand of brands) {
      for (const sender of brand.senders) expect(senderBrand(sender)).toBe(brand.id);
      expect(brandSender(brand.id, senders)).toBe(brand.senders[0]);
    }
    expect(brandSender("", senders)).toBe(senders[0]);
    expect(brandSender("rise", ["info@certivo.tools"])).toBe("");
    expect(brandForProject(null)).toBe("");
    expect(senderBrand("info@notcertivo.tools")).toBe("");
    expect(brandLabel("unknown")).toBeUndefined();
    expect(senders).not.toContain("forwarding@riseswfl.com");
  });

  it("uses the actual received_for envelope, preserving the visible To header", () => {
    const item = mail({ received_for: ["Support <Support@Kynomy.Axtevi.com>"] });
    expect(item).toMatchObject({
      project: "kynomy",
      to: ["adam@riseswfl.com"],
      recipients: ["support@kynomy.axtevi.com"],
      forwarded: false,
    });
    expect(matchesBusiness(item, "axtevi")).toBe(true);
    expect(matchesBusiness(item, "rise")).toBe(false);
    expect(matchesBusiness(item, "")).toBe(true);
    expect(mail({ received_for: [] })).toMatchObject({
      project: "rise",
      recipients: ["adam@riseswfl.com"],
    });
    expect(mail({ direction: "sent", from: "info@certivo.tools" }).project).toBe("certivo");
  });

  it("files forwarding copies by original recipient without counting them as owner sends", () => {
    const copy = {
      direction: "sent",
      from: "Forwarder <forwarding@riseswfl.com>",
      subject: "[info@certivo.tools] Question",
      last_event: "bounced",
    } as const;
    const forwarded = mail(copy);
    expect(forwarded).toMatchObject({ forwarded: true, project: "certivo" });
    expect(mail({ ...copy, subject: "Question" })).toMatchObject({
      forwarded: true,
      project: null,
    });
    const actual = mail({ ...copy, from: "adam@riseswfl.com", last_event: "delivered" });
    expect(actual).toMatchObject({ forwarded: false, project: "rise" });
    expect(mail({ ...copy, direction: "received" }).forwarded).toBe(false);
    expect(mailStats([forwarded, actual])).toMatchObject({ sent: 1, deliveryProblems: 1 });
  });

  it.each([
    ["Proficiency AI payouts", "proficiencyai"],
    ["Payment for ProficiencyAI", "proficiencyai"],
    ["Kynomy subscription", "axtevi"],
    ["Captivate refunds", "axtevi"],
    ["AXTEVI charges", "axtevi"],
    ["Certivo payments", "certivo"],
  ])("shows related Rise billing in the right business for %s", (subject, brand) => {
    const item = mail({ subject });
    expect(item.category).toBe("Billing");
    expect(brands.filter((b) => matchesBusiness(item, b.id)).map((b) => b.id)).toEqual([
      "rise",
      brand,
    ]);
    expect(item).toMatchObject({ project: "rise", recipients: ["adam@riseswfl.com"] });
  });

  it("does not cross-file unrelated messages or outbound billing", () => {
    for (const item of [
      mail({ subject: "Certivo feedback" }),
      mail({ subject: "CertivoPlus payments" }),
      mail({ subject: "Certivo payouts", direction: "sent", from: "adam@riseswfl.com" }),
      mail({ subject: "Certivo payouts", to: ["support@mail.axtevi.com"] }),
    ])
      expect(matchesBusiness(item, "certivo")).toBe(false);
    expect(matchesBusiness(mail({ subject: "Certivo payouts" }), "constructor")).toBe(false);
  });

  it("prefers exact recipients and keeps replies inside the original project", () => {
    const rise = replySenders(["Info <INFO@riseswfl.com>"], senders);
    expect(rise[0]).toBe("info@riseswfl.com");
    expect(rise).toContain("adam@riseswfl.com");
    expect(new Set(rise).size).toBe(rise.length);
    expect(rise.every((s) => s.endsWith("@riseswfl.com"))).toBe(true);
    expect(replySenders(["noreply@kynomy.axtevi.com"], senders)).toEqual([
      "support@kynomy.axtevi.com",
    ]);
    expect(replySenders(["x@captivate.axtevi.com"], senders)).toEqual(["support@mail.axtevi.com"]);
    expect(replySenders(["info@example.org"], senders)).toEqual([]);
  });
});
