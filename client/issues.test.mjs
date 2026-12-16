import test from "node:test";
import assert from "node:assert/strict";
import { selectIssues } from "./issues.mjs";

const issues = [
  { title: "Login fails", status: "Open", priority: "High" },
  {
    title: "Layout",
    description: "Login page",
    status: "Open",
    priority: "Low",
  },
  { title: "Login delay", status: "Resolved", priority: "High" },
];

test("priority counts follow status and search, including description matches", () => {
  const result = selectIssues(issues, "Open", " LOGIN ", "Low");
  assert.deepEqual(result.visible, [issues[1]]);
  assert.deepEqual(result.counts, { All: 2, High: 1, Medium: 0, Low: 1 });
});

test("empty priority and clearing filters preserve the original list", () => {
  assert.deepEqual(selectIssues(issues, "Resolved", "", "Low").visible, []);
  assert.deepEqual(
    selectIssues(issues, "All issues", "", "All").visible,
    issues,
  );
});
