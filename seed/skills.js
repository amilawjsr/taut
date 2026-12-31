// Starter skills. Each one is short on purpose: a skill is paid for every time
// it is delivered, so it only says what a capable model would not do unasked.
export const skills = [
  { id: 'small-diff', name: 'Small diff', about: 'Keeps a change to what was asked for.',
    body: 'Touch only the lines the task needs. Match the style around them. If you see something else worth fixing, note it for the final report and leave it alone. Before you finish, read your own diff and remove anything you cannot justify from the task.' },
  { id: 'show-proof', name: 'Show proof', about: 'Separates what was seen from what is assumed.',
    body: 'Back every claim with something you saw this session: a path and line, or what a command printed. Mark anything else “unverified”. If two sources disagree, trust the running code over comments and docs.' },
  { id: 'test-behaviour', name: 'Test behaviour', about: 'Writes tests that survive a rewrite.',
    body: 'Test through the public entry point, one behaviour per test, named after what the user would notice. Watch each new test fail for the right reason before you make it pass. Fake only what is slow, random or outside this repo.' },
  { id: 'cold-read', name: 'Cold read', about: 'Reviews a change as if someone else wrote it.',
    body: 'Judge the diff against the task, not against the author’s explanation. For each changed path ask: what input breaks this, who else calls it, what happens when it fails halfway? Report only problems you can describe with a concrete failing case, worst first. “No problems found” is a valid result.' },
  { id: 'read-the-error', name: 'Read the error', about: 'Stops guess-and-retry loops.',
    body: 'Before you change anything, say in one line what the failure output proves and what it rules out. Change one thing per attempt. If the same failure comes back twice, your theory is wrong: go one level closer to the source and look again.' },
];
