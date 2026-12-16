import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { outcomeSentence, revealText } from "@/lib/outcome";
import { revealName } from "@/animations/verdict";
import { VerdictDocument } from "@/components/VerdictDocument";
import { TitleScreen } from "@/components/TitleScreen";
import { mockModelVerdict } from "@/lib/mockVerdict";
import { WINNERS, finalizeVerdict, type CaseInput, type Verdict } from "@/lib/schema";

const filed: CaseInput = {
  dispute: "Which movie to watch on Friday",
  plaintiff: { name: "Maya", argument: "We agreed to alternate picks and I picked last week, so it is my turn now." },
  defendant: { name: "Jules", argument: "It is my birthday this week, so I should choose the movie for once." },
  judge: "biscuit",
};
const verdictFor = (winner: Verdict["winner"]): Verdict => ({ ...finalizeVerdict(mockModelVerdict(filed)), winner });
const text = (html: string) => html.replace(/<[^>]+>/g, " ").replace(/\s+/g, " ");
const documentText = (winner: Verdict["winner"]) =>
  text(
    renderToStaticMarkup(
      createElement(VerdictDocument, {
        verdict: verdictFor(winner),
        filed,
        meta: { caseNumber: "TC-1", filedOn: "Dec 16, 2026" },
        variant: "live",
      }),
    ),
  );

describe("the reveal after the gavel", () => {
  it.each([
    ["plaintiff", "JULES: GUILTY"],
    ["defendant", "JULES: NOT GUILTY"],
    ["both_guilty", "BOTH GUILTY"],
  ] as const)("%s wins -> %s", (winner, name) => {
    expect(revealText(winner, "Maya", "Jules")).toEqual({ label: "THE COURT FINDS", name });
  });

  it("never calls a losing plaintiff guilty", () => {
    expect(revealText("defendant", "Maya", "Jules").name).not.toContain("MAYA");
  });

  it("names the role when both parties share a name", () => {
    expect(revealText("defendant", "Sam", "sam ").name).toBe("THE DEFENDANT: NOT GUILTY");
    expect(revealText("plaintiff", "Sam", "Sam").name).toBe("THE DEFENDANT: GUILTY");
  });

  it.each(WINNERS)("the animation uses the same words (%s)", (winner) => {
    expect(revealName(verdictFor(winner), "Maya", "Jules")).toEqual(revealText(winner, "Maya", "Jules"));
  });
});

describe("the screen-reader announcement", () => {
  it.each([
    ["plaintiff", "The defendant, Jules, is found guilty. Judgment for the plaintiff, Maya."],
    [
      "defendant",
      "The defendant, Jules, is found not guilty, and the plaintiff Maya's case is dismissed. Judgment for the defendant, Jules.",
    ],
    ["both_guilty", "Both parties, Maya and Jules, are found guilty."],
  ] as const)("%s wins: %s", (winner, sentence) => {
    expect(outcomeSentence(winner, "Maya", "Jules")).toBe(sentence);
  });
});

describe("the reveal, the announcement and the written opinion agree", () => {
  it.each([
    ["plaintiff", "JUDGMENT is entered for the Plaintiff, Maya", "Judgment for the plaintiff, Maya."],
    ["defendant", "JUDGMENT is entered for the Defendant, Jules", "Judgment for the defendant, Jules."],
    ["both_guilty", "The Court finds both parties GUILTY", "are found guilty."],
  ] as const)("%s", (winner, inDocument, inAnnouncement) => {
    expect(documentText(winner)).toContain(inDocument);
    expect(outcomeSentence(winner, "Maya", "Jules")).toContain(inAnnouncement);
  });

  it("when the defendant wins, the opinion never finds the plaintiff guilty either", () => {
    expect(documentText("defendant")).not.toMatch(/MAYA[^.]*GUILTY/i);
  });
});

describe("the how-to screen", () => {
  it("names all three outcomes, not 'someone is found guilty'", () => {
    const html = renderToStaticMarkup(
      createElement(TitleScreen, { screen: "howto", themeId: "spring", onTheme() {}, onStart() {}, onHowTo() {}, onBack() {} }),
    );
    expect(html).not.toContain("someone is found guilty");
    expect(html).toContain("the defendant is found guilty or not guilty, or both parties are found guilty.");
  });
});

describe("practice verdicts do not gender the parties", () => {
  const strings = (v: unknown): string[] =>
    typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(strings) : v && typeof v === "object" ? Object.values(v).flatMap(strings) : [];
  const cases: CaseInput[] = [
    filed,
    { ...filed, plaintiff: { ...filed.plaintiff, name: "Daniel" }, defendant: { ...filed.defendant, name: "Sophia" } },
    { ...filed, dispute: "Who ate the last slice of pizza", judge: "mittens" },
    { ...filed, dispute: "Replying k to a long text", judge: "ribbit" },
    { ...filed, plaintiff: { name: "Lena", argument: "She promised she would call me back and she never did, so I am upset." }, judge: "ribbit" },
  ];

  it.each(cases.map((c) => [`${c.plaintiff.name} v. ${c.defendant.name}, ${c.judge}`, c] as const))(
    "%s: no he/she/him/her/his/hers in the ruling",
    (_label, c) => {
      for (const s of strings(finalizeVerdict(mockModelVerdict(c)))) {
        // Quoting a party's own filing is fine; the court's own words must not gender anyone.
        const own = s.replace(/["“][^"”]*["”]/g, "");
        expect(own, s).not.toMatch(/\b(he|she|him|her|his|hers|himself|herself)\b/i);
      }
    },
  );
});
