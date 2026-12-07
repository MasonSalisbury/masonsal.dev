# Short version: script (about 90 seconds)

Gemini's rewrite, with the closing line changed to fit where it plays: the quick-version player on the post page itself.

| Time | Figure | Voiceover |
|---|---|---|
| 0–10s | Title card, then Fig 6's ramp | In modern agentic workflows, compaction works well and is everywhere. But what if we could do better? What if agents had dynamic memory instead of just a brief summary? |
| 10–22s | Fig 2, the dial | The idea is simple: old work shifts in and out of focus depending on what the agent is doing right now, anywhere from a one-liner all the way back to the raw output. Nothing ever gets thrown away. |
| 22–38s | Fig 5, steps 2, 4 and 5 | Here's how it works. A memory agent runs alongside the main one. Every time context hits 200k tokens, it rebuilds a fresh memory block from the entire raw history, so summaries never stack on top of summaries. In between, it just watches and drops in exact quotes with their sources whenever the main agent is missing something. |
| 38–45s | Fig 6, the band | So instead of a context window that climbs and falls off a cliff every compaction, you get a steady, focused band. |
| 45–58s | Fig 9, the scores | I tested it against Claude Code, Codex, and OpenCode on two multi-million-token benchmarks. It won every single one, using a fraction of the context and costing less than both Claude Code and OpenCode. |
| 58–68s | Fig 10, what came back | The coolest part was watching it pull back stuff the other harnesses lost for good. It recovered 34 out of 50 numbers from files I'd deleted earlier. OpenCode only got 4. |
| 68–83s | Fig 9 business panel, Claude Code highlighted | My favorite result, though, was a total accident. On the business test, Claude Code never even hit compaction. It had every single fact sitting right there in context, and it *still* lost on recall. Turns out, a clean, focused context can beat a complete, messy one. |
| 83–90s | Fig 11, all lines, then title card | Memory, not context. The full write-up, with all the numbers, is right below. |
