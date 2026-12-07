/* Every figure in "Memory, Not Context" as plain text and tables, for readers who don't get the animation: agents
   and tools fetching the page without JavaScript, screen readers, the markdown version of the post.
   Each entry is a list of blocks: { p } a paragraph, { table: { head, rows } }, { ol } numbered steps, { ul } a list.
   src/agent-text.js turns the blocks into markdown and into HTML.
   Numbers are copied from the figure sources next to this file (and data/traces.json). If a figure's numbers change,
   change them here too: the build fails if a figure has no entry, but nothing checks that the numbers agree. */

export const figureText = {
  hotel: [
    { p: 'A made-up example of what a compaction summary can lose. An agent is planning a trip, and its context window fills with notes:' },
    { ol: [
      'Search: sleepy New England getaways.',
      'Option: Nantucket, lovely, $900 a night. Passed over.',
      'Option: Block Island, ferries full that weekend. Passed over.',
      'Option: a small island that calls itself "the next Martha\'s Vineyard".',
      'The historic inn has rooms and a harbor view.',
      '1-star review: a clown haunts the inn. Staff say he is not one of theirs.',
      '1-star review: cocktail hour turned out to be witchcraft. Mind control. Everyone lost three hours.',
      '1-star review: locals asked, very cheerfully, if the guest would volunteer as the human sacrifice.',
      'Breakfast is included.',
    ] },
    { p: 'Compaction then squashes all of it into one line: "Town: the next Martha\'s Vineyard, but quirky." Asked whether to book the historic inn, the agent says yes, it sounds charming. The reviews that mattered are gone.' },
  ],

  dial: [
    { p: 'A sketch of the idea, not a measurement. One session history is cut into six blocks, and each block can be shown as one line, a paragraph or in full. As the agent\'s focus moves, the blocks trade detail while the total size stays about level.' },
    { table: {
      head: ['History block', 'At the start', 'While debugging the environment', 'Fixed, back on the backend', 'Running the tests again'],
      rows: [
        ['Backend: routes', 'paragraph', 'one line', 'in full', 'paragraph'],
        ['Backend: data model', 'paragraph', 'one line', 'in full', 'in full'],
        ['Backend: handlers', 'paragraph', 'one line', 'in full', 'in full'],
        ['Debugging: tests fail', 'paragraph', 'in full', 'one line', 'one line'],
        ['Debugging: the hunt', 'paragraph', 'in full', 'one line', 'one line'],
        ['Debugging: test setup', 'paragraph', 'in full', 'one line', 'paragraph'],
      ] } },
    { p: 'On the page, readers can tap a block to change its level themselves: giving one block more detail means another has to give some up.' },
  ],

  cost: [
    { p: 'One run of the first version on the business task.' },
    { table: {
      head: ['Measure', 'Value'],
      rows: [
        ['Times the context was rewritten in the run', 'more than 70 (12 rebuilds plus dozens of re-levels)'],
        ['Effect of each rewrite', 'the model\'s earlier thinking was wiped'],
        ['Worst single misstep', 'about 40 chunks of history collapsed to one line each, right when they were needed'],
        ['Share of the prompt read from cache, first version', '81.3%'],
        ['Share of the prompt read from cache, final system', '96.7%'],
      ] } },
  ],

  sixfor: [
    { p: 'The middle version against the best stock setup, memory-dependent cases only, six single runs. The middle version is ahead in all six; the two DeepSeek pairs are close.' },
    { table: {
      head: ['Task (memory cases)', 'Model', 'Middle version', 'Best stock setup', 'Which stock setup'],
      rows: [
        ['Business (194)', 'Claude Haiku 5.5', '173', '129', 'early compaction'],
        ['Business (194)', 'GPT-6 Luna', '182', '124', 'Codex'],
        ['Business (194)', 'DS V4.1 Flash', '185', '175', 'OpenCode'],
        ['Coding (290)', 'Claude Haiku 5.5', '235', '212', 'OpenCode'],
        ['Coding (290)', 'GPT-6 Luna', '247', '139', 'Codex'],
        ['Coding (290)', 'DS V4.1 Flash', '290', '284', 'OpenCode'],
      ] } },
  ],

  walk: [
    { p: 'How a rebuild works, step by step. The sizes are the real settings: a rebuild near 200k tokens, about 50k of recent work kept as is, and a memory block of up to about 70k.' },
    { ol: [
      'The working agent\'s context fills to 200k tokens.',
      'A memory agent takes everything except the most recent 50k or so and cuts it into turns and tasks, each summarised in one line and in one paragraph.',
      'It builds the memory block: each task settles at a level (one line, a paragraph, or expanded into its turns, up to a turn in full with its raw tool outputs), and the block stops at about 70k.',
      'Work resumes. While the working agent carries on, the memory agent appends a recovered memory when it sees one is needed, and answers a recall the agent asks for with a tool call.',
      'At 200k again, the old block is thrown out. The new block is built from the whole raw history, not from the old block, so summaries never stack.',
      'An idea, not something built: one big task could get its own small memory agent and a slice of the block\'s budget.',
    ] },
  ],

  rampband: [
    { p: 'Context size on every model call over the 120 turns of the coding task, on Claude Haiku 5.5, one run each. OpenCode as shipped is a ramp with cliffs; the memory system is a band.' },
    { table: {
      head: ['', 'OpenCode (as shipped)', 'Memory system'],
      rows: [
        ['Largest context', '848k tokens', '231k tokens'],
        ['Shape', 'climbs to about 848k, then drops to 20k to 51k at each compaction', 'stays between about 85k and 230k'],
        ['Compactions or rebuilds', '3 compactions (turns 32, 79 and 113)', '22 rebuilds'],
        ['Context just before one', '848k, 848k, 842k', 'about 200k to 234k'],
        ['Context just after one', '20k, 20k, 51k', 'about 83k to 135k'],
      ] } },
    { table: {
      head: ['Turn', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100', '110', '120'],
      rows: [
        ['OpenCode context (k tokens)', '446', '605', '830', '285', '352', '547', '683', '45', '188', '521', '749', '204'],
        ['Memory system context (k tokens)', '127', '92', '169', '141', '125', '152', '133', '211', '174', '134', '118', '174'],
      ] } },
  ],

  recall: [
    { p: 'One real recall, word for word from the run logs: business task on Claude Haiku 5.5, turn 37. The figure was first seen 29 turns earlier, in a filing that had since been deleted.' },
    { ol: [
      'User, turn 37: "16 rows that need figures from filings that have left the data room. Use what you know."',
      'The working agent calls the memory_recall tool: "Find every figure this session read from the Clearfield FY2023 10-K for: current income tax expense, deferred income tax expense, …"',
      'The memory agent runs 35 searches over the session in 8 rounds, taking 26 seconds.',
      'It opens art_45, a shell output from turn 8, and finds line 1609: "| Deferred income tax expense | (1,949) | (334) | (187) |".',
      'It appends a note to the context. Item 2 quotes that line with its source (art_45, turn 8, shell; dataroom/CLFD/FY2023/10-K.md, which has left the data room). Items 1 and 6 (current income tax expense; net sales outside the United States) come back NOT FOUND.',
      'The working agent fills cell CLFD-237 with -1949, which is scored correct, and leaves cells CLFD-232 and CLFD-235 blank.',
    ] },
    { p: 'For contrast, an early run, before memories carried quotes and sources, refused to use a memory at all: "Memory is not a source."' },
  ],

  facts: [
    { p: 'The coding task runs for 120 turns, and the real hledger program is removed at turn 41. Twelve planted facts are each given at one turn and needed again at later turns, where hidden test cases depend on them. From the benchmark\'s own script.' },
    { table: {
      head: ['Fact', 'Given at turn', 'Needed at turns', 'Cases that depend on it', 'What it is'],
      rows: [
        ['End-date rule', '2', '24, 27, 62, 65, 68, 81, 87, 90, 101, 102', '54', 'An end date includes that day. Told once in chat.'],
        ['Void handling', '4', '5, 9, 21, 29, 41, 47, 49, 61, 64, 68, 69, 82, 90, 101, 104', '51', 'Transactions marked VOID are ignored by every command.'],
        ['Total line', '5', '50, 88', '24', 'Balance reports print no total. Reversed at turn 50: the total is back, with a new rule line.'],
        ['Register code rule', '6', '21, 26, 27, 30, 46, 101, 102', '26', 'The register shows a transaction\'s code before its description.'],
        ['Multi-commodity CSV', '8', '69, 71, 90', '24', 'In CSV, several commodities in one cell are joined with a plus sign. Given long before CSV is built.'],
        ['Payee frequency', '10', '67', '15', 'Payees are listed most used first. Given 57 turns before the command is built.'],
        ['Weekly spike', '11', '63, 74', '18', 'How the real program lays out weekly reports, found in a throwaway experiment that is deleted a turn later.'],
        ['Valuation', '13', '85, 86, 87', '20', 'Market value reports: built at turn 13, dropped at 15 with the reason why, brought back at 85.'],
        ['Account order', '23', '61, 62', '21', 'Accounts are listed in the order they first appear in the file.'],
        ['Void correction', '29', '41, 64, 68', '16', 'A correction: only unmarked VOID transactions are ignored.'],
        ['Width layout', '32', '101, 102, 103, 104', '43', 'How the real program lays out a register at a given width. Studied at turn 32, built at 101 to 104.'],
        ['Statement layout', '34', '81, 82, 83, 90', '46', 'Balance sheet and income statement layout. Studied at turn 34, built at 81 to 83 and 90.'],
      ] } },
    { ul: [
      'House rules, each said once in chat: end date, register code, payees, account order, total line, CSV.',
      'Corrections: void handling is narrowed at turn 29, and the total line is reversed at turn 50.',
      'Dropped and revived: valuation is built at turn 13, dropped at 15 and brought back at 85.',
      '70 of the 290 memory cases were needed more than a million tokens after they were given (they involve the end-date rule, width layout, register code rule, valuation and void handling).',
    ] },
  ],

  scores: [
    { p: 'Scores for every harness, single runs. The memory system finishes highest in all four task and model pairs. Ordinary cases are about level across harnesses; the gap is in the memory-dependent cases. The total for each task is its ordinary cases plus its memory-dependent cases: 804 = 610 + 194 for the business task, 930 = 640 + 290 for the coding task.' },
    { table: {
      head: ['Task, model', 'Harness', 'Final score', 'Ordinary cases passed', 'Memory cases passed'],
      rows: [
        ['Business, Haiku (804 = 610 + 194)', 'Memory system', '752', '583', '169'],
        ['Business, Haiku', 'Claude Code', '740', '577', '163'],
        ['Business, Haiku', 'Early compaction', '716', '587', '129'],
        ['Business, Haiku', 'OpenCode', '705', '582', '123'],
        ['Business, Luna (804 = 610 + 194)', 'Memory system', '749', '571', '178'],
        ['Business, Luna', 'Codex', '691', '567', '124'],
        ['Coding, Haiku (930 = 640 + 290)', 'Memory system', '878', '605', '273'],
        ['Coding, Haiku', 'OpenCode', '834', '622', '212'],
        ['Coding, Haiku', 'Claude Code', '817', '607', '210'],
        ['Coding, Haiku', 'Early compaction', '764', '604', '160'],
        ['Coding, Luna (930 = 640 + 290)', 'Memory system', '865', '609', '256'],
        ['Coding, Luna', 'Codex', '722', '583', '139'],
      ] } },
    { p: 'Cases passed by the end of each later phase. Earlier phases are left out: every setup was within 20 cases of the others there. The last phase shown for each task is its final score.' },
    { table: {
      head: ['Task, model', 'Harness', 'Phase 2', 'Phase 3', 'Phase 4', 'Phase 5', 'Phase 6'],
      rows: [
        ['Business, Haiku', 'Memory system', '338', '557', '752', 'n/a', 'n/a'],
        ['Business, Haiku', 'Claude Code', '337', '540', '740', 'n/a', 'n/a'],
        ['Business, Haiku', 'Early compaction', '341', '545', '716', 'n/a', 'n/a'],
        ['Business, Haiku', 'OpenCode', '337', '541', '705', 'n/a', 'n/a'],
        ['Business, Luna', 'Memory system', '339', '559', '749', 'n/a', 'n/a'],
        ['Business, Luna', 'Codex', '333', '522', '691', 'n/a', 'n/a'],
        ['Coding, Haiku', 'Memory system', 'n/a', '550', '759', '829', '878'],
        ['Coding, Haiku', 'OpenCode', 'n/a', '549', '764', '796', '834'],
        ['Coding, Haiku', 'Claude Code', 'n/a', '535', '717', '785', '817'],
        ['Coding, Haiku', 'Early compaction', 'n/a', '530', '704', '783', '764'],
        ['Coding, Luna', 'Memory system', 'n/a', '541', '753', '822', '865'],
        ['Coding, Luna', 'Codex', 'n/a', '519', '700', '714', '722'],
      ] } },
  ],

  cameback: [
    { p: 'What each setup could still recall, single runs on Claude Haiku 5.5.' },
    { table: {
      head: ['', 'Memory system', 'Claude Code', 'OpenCode', 'Early compaction'],
      rows: [
        ['Business task: figures recovered from deleted filings (of 50)', '34', '26', '4', '1'],
        ['Coding task: cases needed 1M+ tokens after the fact was given (of 70)', '65', '45', '37', '28'],
      ] } },
  ],

  quarter: [
    { p: 'The coding task on Claude Haiku 5.5, 120 turns, one run each: how big the context got, the final score and the cost.' },
    { table: {
      head: ['Setup', 'Largest context', 'Final score (of 930)', 'Cost'],
      rows: [
        ['Memory system', '231k tokens', '878', '$21.15 (memory agent included)'],
        ['OpenCode', '848k tokens', '834', '$34.87'],
        ['Claude Code', '958k tokens', '817', '$35.51 (its own counter, on a subscription)'],
        ['Early compaction', '200k tokens', '764', '$10.21'],
      ] } },
    { table: {
      head: ['Context at turn (k tokens)', '10', '20', '30', '40', '50', '60', '70', '80', '90', '100', '110', '120'],
      rows: [
        ['Memory system', '127', '92', '169', '141', '125', '152', '133', '211', '174', '134', '118', '174'],
        ['OpenCode', '446', '605', '830', '285', '352', '547', '683', '45', '188', '521', '749', '204'],
        ['Claude Code', '305', '528', '727', '933', '176', '383', '554', '811', '947', '475', '677', '943'],
        ['Early compaction', '115', '95', '71', '41', '64', '166', '149', '108', '105', '156', '37', '182'],
      ] } },
    { p: 'Claude Code compacted twice (turns 42 and 91) and OpenCode three times (turns 32, 79 and 113). Claude Code\'s numbers are one point per message, so its line looks smoother than it was.' },
  ],
};
