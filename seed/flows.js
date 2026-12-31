// Starter flows, laid out on first launch. Commands are placeholders for the
// common case; the studio offers the ones it finds in your repository.
const step = (id, title, p) => ({ id, kind: 'step', title, where: 'here', tier: 'standard', words: 80, status: 'approved', ...p });
const check = (id, title, command, p) => ({ id, kind: 'check', title, command, timeout: 100, status: 'approved', ...p });
const gate = (id, title, show) => ({ id, kind: 'gate', title, show, status: 'approved' });
const start = { id: 'start', kind: 'start', title: 'Start', status: 'approved' };
const end = (report) => ({ id: 'finish', kind: 'end', title: 'Finish', report, status: 'approved' });
const tie = (...list) => list.map((s, i) => { const [from, out, to] = s.split(' '); return { id: `t${i + 1}`, from, out, to }; });

export const flows = [
  {
    id: 'fix', name: 'Fix', about: 'Find and fix a bug, and prove it is gone.', version: 1, tries: 3,
    nodes: [
      start,
      step('pin', 'Pin the bug down', {
        goal: 'Write one automated test that fails because of this bug, and run it to see it fail.',
        rules: ['Change no product code yet.', 'If you cannot make it fail after two honest attempts, stop and say what you tried.'],
        done: 'The test fails, and the failure message describes the bug.',
        handoff: 'the test file and name, and the failure message', words: 60, budget: 8000, skills: ['test-behaviour'],
        outcomes: [{ id: 'pinned', when: 'the test fails for the right reason' }, { id: 'not-seen', when: 'you could not make it fail' }],
      }),
      gate('ask', 'Ask for a lead', 'what you tried and what happened each time. Ask for the one detail that would help most'),
      step('cause', 'Find the cause', {
        goal: 'Explain why the failing test fails, down to the line where the wrong thing first happens.',
        rules: ['Read and run code; edit nothing.', 'Name the first wrong value or decision, not the place where it finally crashes.'],
        done: 'You can predict what changes in the output if that line is corrected.',
        handoff: 'the file and line, why it is wrong, and the smallest correction', words: 90,
        where: 'fresh', budget: 15000, skills: ['show-proof'], reads: ['pin'],
      }),
      step('mend', 'Mend it', {
        goal: 'Correct the cause so that the failing test passes.',
        rules: ['Repair the line you traced it to, not the place it crashed.', 'Leave the test as it is.'],
        done: 'The edit is in place. The tests run on their own after this step.',
        budget: 8000, skills: ['small-diff', 'read-the-error'],
      }),
      check('tests', 'All tests', 'npm test'),
      end('Tell the user the cause in one sentence, what you changed, and which test now guards it.'),
    ],
    edges: tie('start go pin', 'pin pinned cause', 'pin not-seen ask', 'ask approve pin', 'ask changes pin', 'cause done mend', 'mend done tests', 'tests pass finish', 'tests fail mend'),
  },
  {
    id: 'build', name: 'Build', about: 'Add a feature. Small ones go straight through; bigger ones get a plan and a second pair of eyes.', version: 1, tries: 3,
    nodes: [
      start,
      step('size', 'Size it up', {
        goal: 'Decide how big this change is by looking at the code it would touch.',
        rules: ['Look at no more than five files.'], budget: 5000,
        handoff: 'the files involved and the one thing most likely to go wrong', words: 50,
        outcomes: [{ id: 'small', when: 'one place, no new concept, easy to undo' }, { id: 'large', when: 'anything else' }],
      }),
      step('map', 'Map the ground', {
        goal: 'Find what this feature has to fit into: the closest existing example, the data it uses, and everything that would call it.',
        rules: ['Read only.', 'Quote paths and lines, not whole files.'],
        done: 'Someone could plan the change from your notes without opening the repository.',
        handoff: 'closest example, data shapes, callers and constraints, each with path and line', words: 160,
        where: 'fresh', budget: 20000, skills: ['show-proof'], reads: ['size'],
      }),
      step('plan', 'Plan it', {
        goal: 'Write the plan: what the user will be able to do, the files you will change in order, and how you will know it works.',
        rules: ['Pick one approach. Mention another only if the choice is hard to reverse.', 'Turn every open question into a default the user can veto.'],
        budget: 6000,
      }),
      gate('agree', 'Agree on the plan', 'the plan, in under 15 lines, with your defaults marked'),
      step('make', 'Make it', {
        goal: 'Build the feature, with tests for the behaviour it adds.',
        rules: ['Copy the closest existing pattern before you invent one.'],
        done: 'It does what was asked. The tests run on their own after this step.',
        handoff: 'what changed, file by file, and anything you decided on the way', words: 90, budget: 30000,
        skills: ['small-diff', 'test-behaviour', 'read-the-error'],
      }),
      check('tests', 'All tests', 'npm test'),
      step('review', 'Review it cold', {
        goal: 'Review the uncommitted changes in this repository against the task.',
        rules: ['Edit nothing.', 'Start from git diff, plus untracked files.'],
        handoff: 'each problem with path, line and the case that breaks, or “none”', words: 140,
        where: 'fresh', tier: 'deep', budget: 15000, skills: ['cold-read'], reads: ['make'],
        outcomes: [{ id: 'ship', when: 'nothing that needs fixing' }, { id: 'rework', when: 'at least one real problem' }],
      }),
      end('Tell the user what they can do now, how it was checked, and anything you noticed but left alone.'),
    ],
    edges: tie('start go size', 'size small make', 'size large map', 'map done plan', 'plan done agree', 'agree approve make', 'agree changes plan', 'make done tests', 'tests pass review', 'tests fail make', 'review ship finish', 'review rework make'),
  },
  {
    id: 'reshape', name: 'Reshape', about: 'Refactor without changing what the code does.', version: 1, tries: 3,
    nodes: [
      start,
      check('before', 'Green before', 'npm test'),
      step('hold', 'Hold it still', {
        goal: 'Find what the target code does that no test covers, and add tests that record it as it is today, quirks included.',
        rules: ['Change no product code.'], done: 'You would trust these tests to catch a slip in the refactor.',
        handoff: 'what is now covered, and any quirk you recorded', words: 80, budget: 15000, skills: ['test-behaviour'],
      }),
      step('move', 'Move in small steps', {
        goal: 'Restructure the code as asked, in moves small enough to undo one at a time.',
        rules: ['No behaviour changes, not even improvements.', 'If a recorded test has to change, stop: that is a behaviour change.'],
        budget: 25000, skills: ['read-the-error'],
      }),
      check('after', 'Green after', 'npm test'),
      gate('broken', 'Tests fail already', 'which tests fail before any change. Ask whether to fix them first or carry on around them'),
      end('Tell the user how the shape changed, why it is easier to work with, and any quirks you preserved.'),
    ],
    edges: tie('start go before', 'before pass hold', 'before fail broken', 'broken approve hold', 'broken changes hold', 'hold done move', 'move done after', 'after pass finish', 'after fail move'),
  },
  {
    id: 'orient', name: 'Orient', about: 'Learn an unfamiliar repository and leave a one-page guide.', version: 1, tries: 2,
    nodes: [
      start,
      step('gather', 'Gather evidence', {
        goal: 'Work out what this repository does and how it is put together: entry points, main parts, data flow, and how to run and test it.',
        rules: ['Read only. Start from manifests, entry points and tests, not from the README.', 'Run the test command if it is safe, and record what happened.'],
        done: 'You can trace one real request or command from start to end.',
        handoff: 'purpose, parts, one traced path, commands that worked, surprises; each with a path', words: 260,
        where: 'fresh', budget: 35000, skills: ['show-proof'], reads: [],
      }),
      step('write', 'Write the guide', {
        goal: 'Write ORIENT.md: one page a new teammate could start from today.',
        rules: ['Lead with how to run it.', 'Leave out anything that is obvious from the file tree.'],
        done: 'Every path and command in it exists.', budget: 5000,
      }),
      step('doubt', 'Try to break it', {
        goal: 'Check every claim in ORIENT.md against the repository, and correct the ones that are wrong.',
        rules: ['Assume the author was careless.'], handoff: 'what you corrected', words: 60,
        where: 'fresh', tier: 'light', budget: 15000, reads: [],
      }),
      end('Point the user to ORIENT.md and tell them the two most surprising things about this repository.'),
    ],
    edges: tie('start go gather', 'gather done write', 'write done doubt', 'doubt done finish'),
  },
];
