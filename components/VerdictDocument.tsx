import { forwardRef, type Ref } from "react";
import { getJudge } from "@/lib/judges";
import type { CaseMeta } from "@/lib/caseMachine";
import type { CaseInput, Verdict } from "@/lib/schema";
import styles from "./VerdictDocument.module.css";

interface Props {
  verdict: Verdict;
  filed: CaseInput;
  meta: CaseMeta;
  variant: "live" | "export";
  headingRef?: Ref<HTMLHeadingElement>;
}

const COURT_NAME = "THE TINY COURT OF PETTY DISPUTES";

export const SIGNATURE_PATH =
  "M4 34 C 10 10, 22 4, 20 30 S 30 42, 38 22 S 50 6, 50 30 S 62 40, 70 20 C 74 10, 84 12, 80 30 S 94 36, 104 18 S 120 14, 124 30 S 140 28, 156 18";

function endWithPeriod(s: string) {
  return /[.!?…]$/.test(s) ? s : `${s}.`;
}

export const VerdictDocument = forwardRef<HTMLElement, Props>(function VerdictDocument(
  { verdict, filed, meta, variant, headingRef },
  ref,
) {
  const judge = getJudge(filed.judge);
  const p = filed.plaintiff.name.toUpperCase();
  const d = filed.defendant.name.toUpperCase();
  const judgment =
    verdict.winner === "plaintiff"
      ? <>JUDGMENT is entered for the Plaintiff, <span className={styles.smallCaps}>{filed.plaintiff.name}</span>.</>
      : verdict.winner === "defendant"
        ? <>JUDGMENT is entered for the Defendant, <span className={styles.smallCaps}>{filed.defendant.name}</span>.</>
        : <>The Court finds <span className={styles.smallCaps}>both parties</span> GUILTY.</>;

  return (
    <article
      ref={ref}
      className={styles.doc}
      data-variant={variant}
      data-a={variant === "live" ? "doc" : undefined}
      aria-labelledby={variant === "live" ? "verdict-heading" : undefined}
      aria-hidden={variant === "export" ? true : undefined}
    >
      <div className={styles.inner} data-fit>
        <header className={styles.masthead}>
          <p className={styles.court}>The Tiny Court of Petty Disputes</p>
          <p className={styles.division}>Division of Extremely Minor Grievances</p>
        </header>

        <div className={styles.rule} />

        <div className={styles.caption}>
          <div className={styles.parties}>
            <p>
              <span className={styles.partyName}>{p}</span>,
            </p>
            <p className={styles.role}>Plaintiff,</p>
            <p className={styles.versus}>v.</p>
            <p>
              <span className={styles.partyName}>{d}</span>,
            </p>
            <p className={styles.role}>Defendant.</p>
          </div>
          <div className={styles.docket}>
            <p>
              Case No.
              <br />
              <strong>{meta.caseNumber}</strong>
            </p>
            <p>
              Filed: {meta.filedOn}
            </p>
            <p className={styles.re}>
              Re: {filed.dispute}
            </p>
          </div>
        </div>

        <div className={styles.rule} />

        <h2
          className={styles.title}
          id={variant === "live" ? "verdict-heading" : undefined}
          ref={variant === "live" ? headingRef : undefined}
          tabIndex={variant === "live" ? -1 : undefined}
        >
          Opinion and Order
        </h2>
        <p className={styles.headline}>&ldquo;{verdict.headline}&rdquo;</p>

        {verdict.holding && (
          <p className={styles.holding}>
            <span className={styles.holdingLabel}>The Court holds:</span> {endWithPeriod(verdict.holding)}
          </p>
        )}

        {/* The saved PNG is a compact ruling card; the full opinion lives on screen. */}
        {variant === "live" && verdict.question && (
          <section>
            <h3 className={styles.section}>Question Presented</h3>
            <p className={styles.body}>{endWithPeriod(verdict.question)}</p>
          </section>
        )}

        {variant === "live" && verdict.monologue.length > 0 && (
          <section>
            <h3 className={styles.section}>Remarks from the Bench</h3>
            <blockquote className={styles.remarks}>
              {verdict.monologue.map((line, i) => (
                <p key={i}>{line}</p>
              ))}
            </blockquote>
          </section>
        )}

        {variant === "live" && (
          <section>
            <h3 className={styles.section}>Findings of Fact</h3>
            <ol className={styles.findings}>
              {verdict.findingsOfFact.map((f, i) => (
                <li key={i}>{endWithPeriod(f)}</li>
              ))}
            </ol>
          </section>
        )}

        {variant === "live" && (verdict.steelman.plaintiff || verdict.steelman.defendant) && (
          <section>
            <h3 className={styles.section}>Each Side&rsquo;s Best Argument</h3>
            <dl className={styles.steelman}>
              <dt>
                <span className={styles.favors} data-favors="plaintiff">Plaintiff</span> {filed.plaintiff.name}
              </dt>
              <dd>{endWithPeriod(verdict.steelman.plaintiff)}</dd>
              <dt>
                <span className={styles.favors} data-favors="defendant">Defendant</span> {filed.defendant.name}
              </dt>
              <dd>{endWithPeriod(verdict.steelman.defendant)}</dd>
            </dl>
          </section>
        )}

        {verdict.keyFacts.length > 0 && (
          <section>
            <h3 className={styles.section}>Key Facts the Court Relied On</h3>
            <ul className={styles.facts}>
              {verdict.keyFacts.map((k, i) => (
                <li key={i}>
                  <p className={styles.factLine}>
                    <span className={styles.favors} data-favors={k.favors}>
                      {k.favors === "neither"
                        ? "Cuts both ways"
                        : `Helps ${k.favors === "plaintiff" ? filed.plaintiff.name : filed.defendant.name}`}
                    </span>{" "}
                    <span className={styles.fact}>{k.fact}</span>
                  </p>
                  <p className={styles.factWhy}>{endWithPeriod(k.why)}</p>
                </li>
              ))}
            </ul>
          </section>
        )}

        {verdict.considerations.length > 0 && (
          <section>
            <h3 className={styles.section}>Reasoning of the Court</h3>
            <ol className={styles.reasons}>
              {verdict.considerations.map((c, i) => (
                <li key={i}>
                  <p className={styles.reasonHead}>
                    <span className={styles.reasonPoint}>{c.point.replace(/[.:]$/, "")}.</span>{" "}
                    <span className={styles.weight} data-weight={c.weight}>
                      {c.weight}
                    </span>{" "}
                    <span className={styles.favors} data-favors={c.favors}>
                      {c.favors === "neither"
                        ? "Weighs for neither"
                        : `Weighs for ${c.favors === "plaintiff" ? filed.plaintiff.name : filed.defendant.name}`}
                    </span>
                  </p>
                  {variant === "live" && <p className={styles.reasonBody}>{endWithPeriod(c.analysis)}</p>}
                </li>
              ))}
            </ol>
            {verdict.decidingFactor && (
              <p className={styles.deciding}>
                <span className={styles.decidingLabel}>The deciding factor.</span> {endWithPeriod(verdict.decidingFactor)}
              </p>
            )}
            {variant === "live" && verdict.biasDisclosure && (
              <p className={styles.disclosure}>
                <span className={styles.disclosureLabel}>Disclosure of judicial bias.</span> {endWithPeriod(verdict.biasDisclosure)}
              </p>
            )}
          </section>
        )}

        {variant === "live" && (
          <section>
            <h3 className={styles.section}>Conclusions of Law</h3>
            <p className={styles.body}>
              {endWithPeriod(verdict.conclusion)} <em>See</em> <span className={styles.cite}>{verdict.citedPrecedent.replace(/\.$/, "")}</span>.
            </p>
          </section>
        )}

        <section>
          <h3 className={styles.section}>Order</h3>
          <p className={styles.body}>{judgment}</p>
          <p className={styles.body}>
            <span className={styles.ordered}>IT IS HEREBY ORDERED</span> that {endWithPeriod(verdict.order)}{" "}
            <span className={styles.ordered}>IT IS FURTHER ORDERED</span> that sentence be carried out
            forthwith, to wit: {endWithPeriod(verdict.sentence)}
            <sup className={styles.fnMark}>*</sup>
          </p>
          {verdict.goingForward && (
            <p className={styles.body}>
              <span className={styles.ordered}>GOING FORWARD</span>, the parties shall abide by the following rule:{" "}
              {endWithPeriod(verdict.goingForward)}
            </p>
          )}
        </section>

        <div className={styles.signoff}>
          <div className={styles.sealWrap} data-a={variant === "live" ? "seal" : undefined}>
            <Seal />
          </div>
          <div className={styles.signature}>
            <svg viewBox="0 0 160 44" className={styles.sigSvg} aria-hidden="true">
              <path
                d={SIGNATURE_PATH}
                fill="none"
                stroke="#1f2a6b"
                strokeWidth={2}
                strokeLinecap="round"
                strokeLinejoin="round"
                data-a={variant === "live" ? "signature" : undefined}
              />
            </svg>
            <p className={styles.sigName}>~ {judge.name} ~</p>
            <p className={styles.sigTitle}>{judge.role}</p>
          </div>
          <div className={styles.stamp} data-a={variant === "live" ? "stamp" : undefined} aria-hidden="true">
            SO ORDERED
          </div>
        </div>

        <p className={styles.footnote}>
          <sup>*</sup> Dissenting: {verdict.dissent}
        </p>

        <div className={styles.rule} />
        <p className={styles.disclaimer}>Not a real court. Extremely binding anyway.</p>
      </div>
    </article>
  );
});

/** Gold seal: a tiny gavel and a paw print inside the court's invented name. */
export function Seal() {
  const text = `${COURT_NAME} ✦ EST. WHENEVER ✦ `;
  return (
    <svg viewBox="0 0 120 120" className={styles.seal} role="img" aria-label="Seal of the Tiny Court of Petty Disputes">
      <defs>
        <path id="sealCircle" d="M60,60 m-44,0 a44,44 0 1,1 88,0 a44,44 0 1,1 -88,0" />
      </defs>
      {/* scalloped edge */}
      {Array.from({ length: 24 }).map((_, i) => {
        const a = (i / 24) * Math.PI * 2;
        return <circle key={i} cx={60 + Math.cos(a) * 54} cy={60 + Math.sin(a) * 54} r={7} fill="#E0A82E" />;
      })}
      <circle cx="60" cy="60" r="54" fill="#FFC94A" />
      <circle cx="60" cy="60" r="50" fill="none" stroke="#A8741A" strokeWidth="1.5" />
      <circle cx="60" cy="60" r="36" fill="none" stroke="#A8741A" strokeWidth="1.5" />
      <text fontSize="7.4" fontFamily="var(--font-serif)" fontWeight="700" fill="#6B4410" letterSpacing="0.6">
        <textPath href="#sealCircle">{text}</textPath>
      </text>
      {/* paw print */}
      <g fill="#6B4410">
        <ellipse cx="60" cy="68" rx="9" ry="7.5" />
        <ellipse cx="48" cy="57" rx="3.6" ry="4.6" />
        <ellipse cx="55" cy="51" rx="3.6" ry="4.6" />
        <ellipse cx="65" cy="51" rx="3.6" ry="4.6" />
        <ellipse cx="72" cy="57" rx="3.6" ry="4.6" />
      </g>
      {/* tiny gavel */}
      <g transform="translate(69 74) rotate(-35)" fill="#6B4410">
        <rect x="-2" y="-6" width="12" height="6" rx="1" />
        <rect x="3" y="0" width="2" height="12" />
      </g>
    </svg>
  );
}
