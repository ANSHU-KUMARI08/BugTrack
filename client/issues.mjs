export const priorities = ["High", "Medium", "Low"];

export function selectIssues(issues, status, query, priority) {
  const search = query.trim().toLowerCase();
  const matches = issues.filter(
    (issue) =>
      (status === "All issues" || issue.status === status) &&
      [issue.title, issue.description].some((value) =>
        (value || "").toLowerCase().includes(search),
      ),
  );
  // Keep the other priority counts useful while one priority is selected.
  const counts = { All: matches.length, High: 0, Medium: 0, Low: 0 };
  for (const issue of matches) counts[issue.priority]++;
  const visible =
    priority === "All"
      ? matches
      : matches.filter((issue) => issue.priority === priority);
  return { counts, visible };
}
