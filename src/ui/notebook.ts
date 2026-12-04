/*
 * Builds the notebook-paper view of a solution as an HTML string. The answer comes straight after
 * the problem, because getting the parent to the answer first is the point of the screen. Math layout lives in
 * lib/renderMath.ts; this file only arranges steps, notes and callouts on the page. Every piece
 * of model text is escaped or rendered through renderMath, which escapes.
 */
import { escapeHtml, renderMath } from "../lib/renderMath";
import type { Problem, Solution, Step } from "../lib/solution";

function stepRow(step: Step, showWhy: boolean): string {
  const m = renderMath(step.math);
  if (m.warnings.length > 0) console.warn("math markup", step.math, m.warnings);
  const note = step.note.trim() ? `<span class="note">${escapeHtml(step.note)}</span>` : "";
  const why = showWhy && step.why.trim() ? `<div class="why">${escapeHtml(step.why)}</div>` : "";
  return `<div class="row${m.tall ? " tall" : ""}"><span class="math">${m.html}</span>${note}</div>${why}`;
}

function callout(kind: "method" | "tip" | "work", title: string, text: string): string {
  if (!text.trim()) return "";
  return `<aside class="callout ${kind}"><h3>${escapeHtml(title)}</h3><p>${escapeHtml(text)}</p></aside>`;
}

function problemView(p: Problem, showWhy: boolean): string {
  // The printed number gets its own ringed mark rather than being joined to the topic with a
  // separator, so "#3" reads as the problem's name on the page and the topic as what it is about.
  const label = p.label.trim() ? `<span class="label">${escapeHtml(p.label.trim())}</span>` : "";
  const topic = p.topic.trim() ? `<span class="topic">${escapeHtml(p.topic.trim())}</span>` : "";
  const statement = renderMath(p.statement);
  const steps = p.steps.map((s) => stepRow(s, showWhy)).join("");
  const check = p.check
    ? `<div class="h">${escapeHtml(p.check.heading || "Check:")}</div>` +
      p.check.steps.map((s) => stepRow(s, showWhy)).join("")
    : "";
  const answer = renderMath(p.answer);
  return `
    <section class="problem">
      ${label || topic ? `<h2>${label}${topic}</h2>` : ""}
      <div class="statement">${statement.html}</div>
      <p class="final"><span class="final-label">Answer</span><span class="final-math">${answer.html}</span></p>
      ${callout("method", "How to solve", p.method)}
      <div class="pp">${steps}${check}</div>
      ${callout("work", "Your student's work", p.student_work)}
      ${callout("tip", "Tip for explaining it", p.parent_tip)}
    </section>`;
}

export function solutionView(solution: Solution, showWhy: boolean): string {
  if (solution.status !== "solved") {
    const title =
      solution.status === "unreadable" ? "Couldn't read the photo" : "No math problem found";
    return `<section class="problem"><h2>${escapeHtml(title)}</h2><p>${escapeHtml(solution.message)}</p></section>`;
  }
  return solution.problems.map((p) => problemView(p, showWhy)).join("");
}
