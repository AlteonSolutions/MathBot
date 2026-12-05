/*
 * Builds the notebook-paper view of a solution as an HTML string. It is kept to what a parent
 * needs as a reminder: the working on paper with red margin notes and the answer boxed on the last
 * line. The method (at the top of the paper), the whys, the check and the tips appear only once
 * the parent has asked for the deeper explanation. Math layout lives in
 * lib/renderMath.ts; this file only arranges steps and notes on the page. Every piece
 * of model text is escaped or rendered through renderMath, which escapes.
 */
import { escapeHtml, renderMath, renderNote } from "../lib/renderMath";
import {
  statementRepeatsFirstStep,
  workingWithAnswer,
  type Problem,
  type Solution,
  type Step,
} from "../lib/solution";

/**
 * Rows at or past `inkFrom` (counted across the whole solution) get the "ink" class, which writes
 * them in from left to right, and `--i`, their place in the sequence, which staggers them so the
 * paper is written one line after another at a steady pace.
 */
interface Ink {
  next: number;
  from: number;
}

function stepRow(step: Step, ink: Ink): string {
  const m = renderMath(step.math);
  if (m.warnings.length > 0) console.warn("math markup", step.math, m.warnings);
  const order = ink.next++ - ink.from;
  const cls = `row${m.tall ? " tall" : ""}${order >= 0 ? " ink" : ""}`;
  const style = order >= 0 ? ` style="--i:${order}"` : "";
  const note = step.note.trim() ? `<span class="note">${renderNote(step.note)}</span>` : "";
  const why = step.why.trim() ? `<div class="why">${escapeHtml(step.why)}</div>` : "";
  return `<div class="${cls}"${style}><span class="math">${m.html}</span>${note}</div>${why}`;
}

/**
 * Notes for the parent, written on the paper under the working: a heading in the teacher's red
 * pen, then the note in pencil. They used to be white cards with coloured edges, which looked
 * like any app's alert boxes and nothing like the notebook around them.
 */
function paperNote(title: string, text: string): string {
  if (!text.trim()) return "";
  return `<div class="h">${escapeHtml(title)}</div><div class="pp-text">${escapeHtml(text)}</div>`;
}

function problemView(p: Problem, ink: Ink): string {
  // The printed number gets its own ringed mark rather than being joined to the topic with a
  // separator, so "#3" reads as the problem's name on the page and the topic as what it is about.
  const label = p.label.trim() ? `<span class="label">${escapeHtml(p.label.trim())}</span>` : "";
  const topic = p.topic.trim() ? `<span class="topic">${escapeHtml(p.topic.trim())}</span>` : "";
  const statement = statementRepeatsFirstStep(p)
    ? ""
    : `<div class="statement">${renderMath(p.statement).html}</div>`;
  // Written at the top of the paper, the way a teacher notes the method before the working.
  const method = p.method.trim()
    ? `<div class="pp-text pp-method">How to solve: ${escapeHtml(p.method)}</div>`
    : "";
  const steps = workingWithAnswer(p)
    .map((s) => stepRow(s, ink))
    .join("");
  const check = p.check
    ? `<div class="h">${escapeHtml(p.check.heading || "Check:")}</div>` +
      p.check.steps.map((s) => stepRow(s, ink)).join("")
    : "";
  const notes =
    paperNote("Your student's work", p.student_work) +
    paperNote("Tip for explaining it", p.parent_tip);
  return `
    <section class="problem">
      ${label || topic ? `<h2>${label}${topic}</h2>` : ""}
      ${statement}
      <div class="pp">${method}${steps}${check}${notes}</div>
    </section>`;
}

/** `inkFrom`: rows from this index on are written in, in order. Omitted: nothing animates. */
export function solutionView(solution: Solution, inkFrom = Infinity): string {
  if (solution.status !== "solved") {
    const title =
      solution.status === "unreadable" ? "Couldn't read the photo" : "No math problem found";
    return `<section class="problem"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(solution.message)}</p></section>`;
  }
  const ink: Ink = { next: 0, from: inkFrom };
  return solution.problems.map((p) => problemView(p, ink)).join("");
}
