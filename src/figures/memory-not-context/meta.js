/* Figure metadata for "Memory, Not Context". Importable at build time (no DOM).
   tag: 'real' (drawn from run logs or scores), 'illustrative' (a made-up example), 'idea' (described, not built).
   cues: [phrase, name]. When the sentence being read contains the phrase, the figure gets cue(name). Phrases must
   match the post text exactly (straight or curly quotes both work). */
export const figures = {
  hotel: {
    title: 'the review it forgot', tag: 'illustrative',
    label: 'A made-up example: an agent planning a trip reads alarming reviews, compaction squashes them into one line, and it recommends the inn anyway',
    caption: 'A made-up example. The reviews are invented, and so is the town.',
    cues: [['sits in context until compaction', 'fill'], ["it's a toss-up", 'compact'], ['minus the details of why it was dropped', 'ask'], ['subagents', 'ask']],
  },
  dial: {
    title: 'one history, three moments', tag: 'illustrative',
    label: 'A strip of history blocks, backend work and environment debugging, each shown as one line, a paragraph or in full as the agent’s focus moves',
    caption: 'A sketch of the idea, not a recording. Tap a block to change its level yourself.',
    cues: [['hits an environment problem', 'debug'], ["While it's debugging", 'debug'], ['Once the environment is fixed', 'fixed']],
  },
  cost: {
    title: 'what the pure version cost', tag: 'real',
    label: 'The first version rewrote the context more than 70 times in one run; each rewrite wiped the model’s earlier reasoning',
    caption: 'One run of the first version on the business task: 12 rebuilds plus dozens of re-levels. Share of the prompt read from cache: 81.3%, against 96.7% for the final system.',
    cues: [['more than 70 times', 'count'], ["threw away the model's earlier thinking", 'wipe'], ['ARC-AGI-3', 'wipe'], ['collapsed about 40 chunks', 'collapse']],
  },
  sixfor: {
    title: 'six for six', tag: 'real',
    label: 'The middle version against the best stock setup on memory-dependent cases, in six runs across two tasks and three models; the memory version is ahead in all six',
    caption: 'Memory-dependent cases only, single runs. The two DeepSeek pairs are close.',
    cues: [['all six runs', 'all'], ['three models', 'models']],
  },
  walk: {
    title: 'walking through a rebuild', tag: 'illustrative',
    label: 'Step by step: the context fills to 200k, the memory agent sorts history into turns and tasks, builds the memory block, appends recovered memories, and rebuilds from the whole history next time',
    caption: 'Sizes are the real settings: rebuild near 200k, about 50k of recent work kept as is, a memory block of up to about 70k. The last step is an idea, not something built.',
    cues: [['hitting 200k tokens for the first time', 's1'], ['breaks that history into turns', 's2'], ['builds the memory block', 's3'], ['picks back up', 's3'], ['appends the recovered memory', 's4'], ['ask for a memory itself', 's4'], ["these don't stack", 's5'], ['never gets compacted again', 's5'], ['from the entire history', 's5'], ['make the system recursive', 's6']],
  },
  rampband: {
    title: 'ramp vs band', tag: 'real',
    label: 'Context size over the coding task: OpenCode climbs to about 848k tokens and drops at each of three compactions; the memory system stays in a band between about 85k and 230k',
    caption: 'Context size on every model call, coding task on Haiku, one run each. OpenCode compacted three times. The memory system rebuilt 22 times.',
    cues: [['a long ramp that drops off a cliff', 'ramp'], ['This one is a band', 'band'], ['gets expanded again', 'band']],
  },
  recall: {
    title: 'one recall, replayed', tag: 'real',
    label: 'A real recall from the business task: the agent asks memory for a figure from a deleted filing, the memory agent searches the session and returns the quoted line and its source',
    caption: 'Word for word from the run logs: business task on Haiku, turn 37. The figure was first seen 29 turns earlier, in a filing that had since been deleted.',
    cues: [['exact quotes and sources', 'quote'], ['flat-out refused', 'refuse'], ['Memory is not a source', 'refuse'], ['prompt injection', 'refuse'], ['Quoting the original lines', 'quote']],
  },
  facts: {
    title: 'how long a fact has to survive', tag: 'real',
    label: 'The coding task’s 120 turns, with twelve facts drawn as arcs from the turn each is given to the turns it is needed',
    caption: 'From the benchmark’s own script. The real program is removed at turn 41.',
    cues: [['house rules', 'rules'], ['corrections', 'corrections'], ['dropped and later revived', 'revived'], ['more than a million tokens later', 'far']],
  },
  scores: {
    title: 'the scores', tag: 'real',
    label: 'Scores at the end of each later phase for every harness, on both tasks and both models; the memory system finishes highest in all four',
    caption: 'Single runs. Earlier phases are left out: every setup was within 20 cases of the others there.',
    cues: [['best score in all four', 'lines'], ['about even', 'split'], ['information recall and memory', 'split'], ['273 of the 290', 'coding']],
  },
  cameback: {
    title: 'what came back', tag: 'real',
    label: 'Figures recovered from deleted filings, out of 50: memory system 34, Claude Code 26, OpenCode 4, early compaction 1. Facts needed over a million tokens later: memory system 65 of 70',
    caption: 'Single runs on Haiku. Top: the business task’s 50 figures from deleted filings. Bottom: coding-task cases needed more than a million tokens after they were given.',
    cues: [['34 of 50', 'filings'], ['4 and 1', 'filings'], ['65 of 70', 'far'], ["don't ever have to forget", 'far']],
  },
  quarter: {
    title: 'a quarter of the context', tag: 'real',
    label: 'Context size over the coding task for four setups, with final score and cost: memory system 878 for about $21; OpenCode 834 and Claude Code 817 for about $35 each',
    caption: 'Coding task on Haiku. Largest context: 231k for the memory system, 848k for OpenCode, 958k for Claude Code. Claude Code’s line has one point per message, so it looks smoother than it was, and its cost is its own counter on a subscription.',
    cues: [['far less context to work with', 'area'], ['at a much lower cost', 'cost'], ["can't believe it beat", 'area']],
  },
};
