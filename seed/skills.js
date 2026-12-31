// Starter skills. Each one is short on purpose: a skill is paid for every time
// it is delivered, so it only says what a capable model would not do unasked.
export const skills = [
  { id: 'plan-first', name: 'Plan first', about: 'Agrees on an approach before any code changes.',
    body: 'Read the code the task touches before you propose anything. Write a plan of at most 10 lines: which files change, what each change does, and how it will be checked. Name the one choice most likely to be wrong and why you made it. Do not edit files in this step.' },
  { id: 'write-the-code', name: 'Write the code', about: 'Makes the change in the style of the project.',
    body: 'Find the closest existing example in this repo and follow its structure, naming and error handling. Reuse helpers that are already there before you add one. Handle the empty, missing and failing cases, not just the expected one. Leave no debug output, dead code or unfinished notes.' },
  { id: 'explain-it', name: 'Explain it', about: 'Sums up a change for someone who was not there.',
    body: 'Write for a teammate who has not seen the task. Start with what is different for the user, then how it works, then how it was checked. Point to the two or three places worth reading first. Say plainly what is not done or not tested. Under 150 words.' },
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
