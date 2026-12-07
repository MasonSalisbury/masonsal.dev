# Narration script: memory-not-context-short

Read top to bottom. Each blank line is a natural pause.

---

In modern agentic workflows, compaction works well and is everywhere. But what if we could do better? What if agents had dynamic memory instead of just a brief summary?

The idea is simple: old work shifts in and out of focus depending on what the agent is doing right now, anywhere from a one-liner all the way back to the raw output. Nothing ever gets thrown away.

Here’s how it works. A memory agent runs alongside the main one. Every time context hits 200k tokens, it rebuilds a fresh memory block from the entire raw history, so summaries never stack on top of summaries. In between, it just watches and drops in exact quotes with their sources whenever the main agent is missing something.

So instead of a context window that climbs and falls off a cliff every compaction, you get a steady, focused band.

I tested it against Claude Code, Codex, and OpenCode on two multi-million-token benchmarks. It won every single one, using a fraction of the context and costing less than both Claude Code and OpenCode.

The coolest part was watching it pull back stuff the other harnesses lost for good. It recovered 34 out of 50 numbers from files I’d deleted earlier. OpenCode only got 4.

My favorite result, though, was a total accident. On the business test, Claude Code never even hit compaction. It had every single fact sitting right there in context, and it still lost on recall. Turns out, a clean, focused context can beat a complete, messy one.

Memory, not context. The full write-up, with all the numbers, is right below.
