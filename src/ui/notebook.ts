/*
 * Builds the notebook-paper view of a solution as an HTML string. It is kept to what a parent
 * needs as a reminder: the working on paper with red margin notes and the answer boxed on the last
 * line. The method (at the top of the paper), the whys, the check and the tips appear only once
 * the parent has asked for the deeper explanation. Math layout lives in
 * lib/renderMath.ts; this file only arranges steps, notes and callouts on the page. Every piece
 * of model text is escaped or rendered through renderMath, which escapes.
 */
import { escapeHtml, renderMath } from "../lib/renderMath";
import {
  statementRepeatsFirstStep,
  workingWithAnswer,
  type Problem,
  type Solution,
  type Step,
} from "../lib/solution";

function stepRow(step: Step): string {
  const m = renderMath(step.math);
  if (m.warnings.length > 0) console.warn("math markup", step.math, m.warnings);
  const note = step.note.trim() ? `<span class="note">${escapeHtml(step.note)}</span>` : "";
  const why = step.why.trim() ? `<div class="why">${escapeHtml(step.why)}</div>` : "";
  return `<div class="row${m.tall ? " tall" : ""}"><span class="math">${m.html}</span>${note}</div>${why}`;
}

function callout(kind: "tip" | "work", title: string, text: string): string {
  if (!text.trim()) return "";
  return `<aside class="callout ${kind}"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></aside>`;
}

function problemView(p: Problem): string {
  // The printed number gets its own ringed mark rather than being joined to the topic with a
  // separator, so "#3" reads as the problem's name on the page and the topic as what it is about.
  const label = p.label.trim() ? `<span class="label">${escapeHtml(p.label.trim())}</span>` : "";
  const topic = p.topic.trim() ? `<span class="topic">${escapeHtml(p.topic.trim())}</span>` : "";
  const statement = statementRepeatsFirstStep(p)
    ? ""
    : `<div class="statement">${renderMath(p.statement).html}</div>`;
  // Written at the top of the paper, the way a teacher notes the method before the working.
  const method = p.method.trim()
    ? `<div class="pp-method">How to solve: ${escapeHtml(p.method)}</div>`
    : "";
  const steps = workingWithAnswer(p).map(stepRow).join("");
  const check = p.check
    ? `<div class="h">${escapeHtml(p.check.heading || "Check:")}</div>` +
      p.check.steps.map(stepRow).join("")
    : "";
  return `
    <section class="problem">
      ${label || topic ? `<h2>${label}${topic}</h2>` : ""}
      ${statement}
      <div class="pp">${method}${steps}${check}</div>
      ${callout("work", "Your student's work", p.student_work)}
      ${callout("tip", "Tip for explaining it", p.parent_tip)}
    </section>`;
}

export function solutionView(solution: Solution): string {
  if (solution.status !== "solved") {
    const title =
      solution.status === "unreadable" ? "Couldn't read the photo" : "No math problem found";
    return `<section class="problem"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(solution.message)}</p></section>`;
  }
  return solution.problems.map(problemView).join("");
}
